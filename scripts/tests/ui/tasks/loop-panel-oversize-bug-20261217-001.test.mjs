// BUG-20261217-001 loop 核对响应超过 2048 字节时看板通道整体报错的浏览器 / HTTP 用例。
// 面板读取（/api/batch/current）、开新一轮（/api/batch/create，i_loopStart）、全局简报
// （/api/batch/global，i_loopBrief）都先调 i_checkLoop 拿状态，字节超限抛错把三条看板通道
// 一起拦下。账本现场按 lib/batch.mjs 消费的字段形状种入（phase=reported + merge.state /
// merge.reason，运行账本种子属夹具装配，真实现场会随全量测试归档消失）。
// 断言经真实 HTTP 接口回包与真实页面渲染，不读产品源码、不替换业务函数。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_boardData, i_item, i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

// 私有：构造贴近真实形态的合回失败原因（冲突文件清单 + 未通过用例清单，长度在 200 字上限内，
// 与 lib/batch.mjs f_REASON_MAX_CHARS 留痕的实际形状一致）。
function f_failedReason(index) {
  const files = ['scripts/lib/batch.mjs', 'scripts/atb.mjs', 'scripts/web/app.js'];
  return `合回失败：工作区与 dev 冲突——冲突文件 ${files[index % files.length]}、scripts/state-guard.mjs；`
    + `未通过用例 SC-${10 + index} 串行合回失败不阻塞（期望提交推进 dev，实测工作区冲突留痕）、`
    + `SC-${20 + index} 全量测试留痕（ERR_ASSERTION：counts.pendingMerge 应为 0，实测 ${index + 1}）；`
    + `请先同步 dev（基线 b159940df）解决冲突后重新上报`;
}

// 私有：种满 22 条未 closed 的 merge 运行（15 条 pending + 7 条带长原因的 failed，队列视图
// 上限 20 条）——与真实事故的账本形状一致（运行记录不带批次编号）。
function f_seedOversizeQueue(fsApi) {
  const dir = `${i_BOARD_ROOT}/runtime/dispatch/runs`;
  fsApi.mkdirSync(dir);
  for (let n = 1; n <= 22; n++) {
    const failed = n <= 7;
    const runId = `run-20261217-090000-${String(n).padStart(4, '0')}`;
    fsApi.mkdirSync(`${dir}/${runId}`);
    fsApi.writeFileSync(`${dir}/${runId}/run.json`, JSON.stringify({
      version: 1,
      runId,
      itemId: `REQ-20261217-${String(100 + n)}`,
      owner: `w${n}`,
      executor: 'subagent',
      createdAt: `2026-12-17T09:00:${String(n).padStart(2, '0')}.000Z`,
      startedAt: `2026-12-17T09:00:${String(n).padStart(2, '0')}.050Z`,
      phase: 'reported',
      attempts: 1,
      cancelRequested: false,
      reason: null,
      reportRef: 'test-report.md',
      finishedAt: `2026-12-17T09:01:${String(n).padStart(2, '0')}.000Z`,
      merge: failed
        ? { state: 'failed', reason: f_failedReason(n), failedAt: `2026-12-17T09:02:${String(n).padStart(2, '0')}.000Z` }
        : { state: 'pending', deferredAt: `2026-12-17T09:01:${String(n).padStart(2, '0')}.000Z` },
    }));
  }
}

// 私有：打开任务页签的 AI 开发分区并等首轮读取落定（「读取中…」消失，落成失败提示或正常面板）。
async function f_openDevelopSettled(t, options = {}) {
  const f = await i_openBoard(t, i_boardData(options));
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('[data-bmode="develop"]').click();
  const drawer = f.page.locator('#batchDrawer');
  await expect(drawer, 'AI 开发分区应打开').toBeVisible();
  await expect.poll(async () => ((await drawer.innerText()).includes('读取中…') ? 'loading' : 'settled'), {
    timeout: 20_000,
    message: 'AI 开发面板应完成首轮读取（落成失败提示或正常面板）',
  }).toBe('settled');
  return { f, drawer };
}

/**
 * 场景：SC-03 合回清单积压 22 条且多条带长原因时，面板读取返回 200 与完整状态，页签不再显示读取失败。
 * 输入：【账本】22 条未 closed 的 merge 运行（15 条 pending、7 条 failed 且 merge.reason 各约 200 字）；
 *       【页面】打开任务页「AI 开发」；【请求】GET /api/batch/current。
 * 预期：接口 200，返回 nextAction=mergeback、counts（pendingMerge=15、mergeFailed=7）与 notice；
 *       页签不再出现「读取失败：核对响应超过…」，能显示当前轮状态（AI 开发 loop 标题在位）。
 * 单号：BUG-20261217-001。
 */
test('SC-03 超限时面板读取恢复完整状态', async function testPanelReadsCurrentRoundWithOversizeMergeQueue(t) {
  // 输入：超限账本现场 + 一条已计划条目（面板轮询读取当前轮）
  const { f, drawer } = await f_openDevelopSettled(t, { items: [i_item(1, { status: 'planned' })], seed: f_seedOversizeQueue });
  // 预期 1：接口返回 200 与完整当前轮状态（现状实测 400「核对响应超过 2048 字节」）
  const current = await f.environment.http.request('GET', `/api/batch/current?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  assert.equal(current.status, 200, `面板读取应返回 200：${JSON.stringify(current.json)}`);
  assert.equal(current.json?.counts?.pendingMerge, 15, `待合回计数应如实下发：${JSON.stringify(current.json?.counts)}`);
  assert.equal(current.json?.counts?.mergeFailed, 7, `合回失败计数应如实下发：${JSON.stringify(current.json?.counts)}`);
  assert.equal(current.json?.nextAction, 'mergeback', `nextAction 应如实下发：${current.json?.nextAction}`);
  assert.equal(typeof current.json?.notice, 'string', 'notice 应正常下发（状态说明不随体积丢失）');
  // 预期 2：页签不再显示「读取失败」，能显示当前轮状态
  const text = await drawer.innerText();
  assert.doesNotMatch(text, /读取失败/, `面板不应显示读取失败：${text.slice(0, 200)}`);
  assert.match(text, /AI 开发 loop/, '面板应显示 AI 开发 loop 标题');
});

/**
 * 场景：SC-04 同一超限现场下，开新一轮按业务规则判定：未终止且有可领条目被业务拒绝，人工终止后可开。
 * 输入：【账本】同 SC-03，loop.json 已写 startedAt（本轮已开始）；【请求】POST /api/batch/create →
 *       POST /api/batch/abort（面板「终止本轮」同款）→ 再次 POST /api/batch/create。
 * 预期：第一次 create 被拒且原因是业务规则「已有进行中的任务」，不再是字节超限报错；终止后
 *       再次 create 返回 200（ok/created/prompt），loop.json 终止标记被清除。
 * 单号：BUG-20261217-001。
 */
test('SC-04 超限时开新一轮按业务规则判定不再被字节错误挡住', async function testLoopStartFollowsBusinessRulesUnderOversizeQueue(t) {
  // 输入：超限账本现场 + 本轮已开始（startedAt）+ 一条可领条目
  const { f } = await f_openDevelopSettled(t, { items: [i_item(1, { status: 'planned' })], seed: (fsApi) => { f_seedOversizeQueue(fsApi); fsApi.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/loop.json`, JSON.stringify({ version: 1, startedAt: '2026-12-17T09:00:00.000Z', aborted: false })); } });
  // 预期 1：未终止时被拒——拒绝原因是业务规则（同一时间只有一轮执行），不是字节超限
  const rejected = await f.environment.http.request('POST', `/api/batch/create?project=${encodeURIComponent(i_PROJECT_ROOT)}`, {});
  assert.equal(rejected.status, 400, '未终止时开新一轮应被业务规则拒绝');
  assert.match(String(rejected.json?.error || ''), /已有进行中的任务/, `拒绝原因应是业务规则：${JSON.stringify(rejected.json)}`);
  assert.doesNotMatch(String(rejected.json?.error || ''), /核对响应超过/, '拒绝原因不应再是字节超限报错');
  // 输入：人工终止本轮（面板「终止本轮」同一入口），再点开始
  const aborted = await f.environment.http.request('POST', `/api/batch/abort?project=${encodeURIComponent(i_PROJECT_ROOT)}`, {});
  assert.equal(aborted.status, 200, `终止本轮应成功（装配前置）：${JSON.stringify(aborted.json)}`);
  // 预期 2：终止后开新一轮返回 200，终止标记被清除，新一轮真实可开
  const started = await f.environment.http.request('POST', `/api/batch/create?project=${encodeURIComponent(i_PROJECT_ROOT)}`, {});
  assert.equal(started.status, 200, `终止后开新一轮应成功：${JSON.stringify(started.json)}`);
  assert.equal(started.json?.ok, true, '开新一轮应返回 ok');
  assert.equal(started.json?.created, true, '开新一轮应返回 created');
  assert.ok(started.json?.prompt, '开新一轮应带调度提示词');
  const loopState = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/loop.json`));
  assert.equal(loopState.aborted, false, `开新一轮后终止标记应被清除：${JSON.stringify(loopState)}`);
});

/**
 * 场景：SC-05 同一超限现场下，全局简报恢复：项目任务行不降级为错误，AI 开发运行中简报正常出现。
 * 输入：【账本】同 SC-03，另有 1 条在途运行（phase=running，已认领条目）；【请求】GET /api/batch/global。
 * 预期：本项目聚合行 status='ok'（不再出现「读取失败：核对响应超过…」错误行），tasks 含
 *       kind='develop' 的运行中简报，计数如实带待合回 15 / 合回失败 7。
 * 单号：BUG-20261217-001。
 */
test('SC-05 超限时全局简报行不再降级为错误', async function testGlobalBriefSurvivesOversizeMergeQueue(t) {
  // 输入：超限账本现场 + 一条在途运行（简报行的数据来源）
  const liveItemId = i_item(1, { status: 'in-progress' }).id;
  const { f } = await f_openDevelopSettled(t, { items: [i_item(1, { status: 'in-progress' })], seed: (fsApi) => { f_seedOversizeQueue(fsApi); fsApi.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch/runs/run-20261217-090100-0001`); fsApi.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/runs/run-20261217-090100-0001/run.json`, JSON.stringify({ version: 1, runId: 'run-20261217-090100-0001', itemId: liveItemId, owner: 'w-live', executor: 'subagent', createdAt: '2026-12-17T09:10:00.000Z', startedAt: '2026-12-17T09:10:05.000Z', phase: 'running', attempts: 1, cancelRequested: false, reason: null, reportRef: null })); } });
  // 预期：项目行不降级、AI 开发简报在位、计数如实
  const global = await f.environment.http.request('GET', '/api/batch/global');
  assert.equal(global.status, 200, `全局简报接口应成功：${JSON.stringify(global.json).slice(0, 200)}`);
  const row = (global.json?.projects ?? []).find((p) => p.root === i_PROJECT_ROOT);
  assert.ok(row, '应能找到本项目聚合行');
  assert.equal(row.status, 'ok', `项目行不应降级为错误（现状实测「读取失败：核对响应超过…」）：${JSON.stringify(row)}`);
  const brief = (row.tasks ?? []).find((task) => task.kind === 'develop');
  assert.ok(brief, `项目任务行应含 AI 开发运行中简报：${JSON.stringify(row.tasks)}`);
  assert.equal(brief.counts?.pendingMerge, 15, `简报计数应如实带待合回：${JSON.stringify(brief.counts)}`);
  assert.equal(brief.counts?.mergeFailed, 7, `简报计数应如实带合回失败：${JSON.stringify(brief.counts)}`);
});
