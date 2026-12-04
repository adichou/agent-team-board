// REQ-20260908-024 AI 测试收口：合回成功才算完成；定时测试运行中延后合回、结束后自动补做——浏览器黑盒用例
// （lite 链：真实页面 + 生产前后端）。环境边界经 litenvi-node：ESLint 与 node --test 的命令边界、npm 用户命令
// 替身（与命令行用例同一套装配，见 tests/lib/qa-loop-world.mjs）；「定时测试正在运行」经 cron 账本
// （runtime/cron/runs.json）播种 running 记录、结束后改写终态（账本是跨进程事实来源，播种属环境边界状态
// 控制，不替换业务逻辑）。领取、补用例、回执经真实 atb CLI；空闲补做由看板轮询接口 /api/board 触发
// （与页面每 2 秒的轮询同一服务端入口）。
// 覆盖条目 test-cases.md 规格 6 的 6.2（合回成功才算完成）与 6.4（定时测试运行中延后合回）。
// 用例注释格式：用例上方「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_qaAddCase, i_qaBoardWorld, i_qaCli, i_qaDir, i_qaSample } from '../../lib/qa-loop-world.mjs';

const f_SUMMARY = '补了 1 条用例：帮助命令退出码';
const f_CRON_RUN = 'cr-seeded-qa-test';
const f_CASE_NAME = '新增用例 1：帮助命令退出码为 0';

// 私有：定时测试账本（running = 定时测试正在运行；ok = 已结束）。
function f_writeCronLedger(fixture, status) {
  const startedAt = '2026-12-04T02:00:00.000Z';
  const run = {
    id: f_CRON_RUN, taskId: 'task-seeded', taskName: '夜间全量测试', triggerAt: startedAt, startedAt,
    status, exitCode: status === 'ok' ? 0 : null, durationMs: status === 'ok' ? 60_000 : null,
    lint: null, test: null, summary: '', failures: [], excludedCount: 0, bugIds: [],
    rerun: { rounds: 0, passedOnRerun: [], output: '' },
  };
  if (status === 'ok') run.finishedAt = '2026-12-04T02:01:00.000Z';
  fixture.open.environment.fs.writeTextFile(`${fixture.board}/runtime/cron/runs.json`, JSON.stringify({
    version: 1, runs: [run], deferrals: [], skipped: [], trimmed: { runs: 0, deferrals: 0, lastTrimmedAt: null },
  }));
}

// 私有：触发一次看板轮询（服务端在回包后做一次空闲检查：定时测试不在运行时补做延后的合回）。
// 等一轮事件循环，确保回包后排入的空闲检查已执行完再返回。
async function f_idleCheck(fixture) {
  const response = await fixture.open.environment.http.request('GET', `/api/board?project=${encodeURIComponent(fixture.root)}`);
  assert.equal(response.status, 200, `看板轮询接口应正常：HTTP ${response.status}`);
  await new Promise((resolve) => setImmediate(resolve));
}

// 私有：装配世界并经真实 CLI 领取一项，在工作区里追加一条新用例（red 为 true 时这条用例是红灯）。
async function f_claimWithCase(t, { red = false } = {}) {
  const w = await i_qaBoardWorld(t);
  const claimed = await i_qaCli(w.root, ['test', 'next', '--by', 'qa-1', '--json']);
  assert.equal(claimed.code, 0, `领取应成功：${claimed.stdout} ${claimed.stderr}`);
  const receipt = JSON.parse(claimed.stdout);
  assert.ok(receipt.worktree?.path, `Git 项目领取应带回工作区：${claimed.stdout.slice(0, 300)}`);
  const sample = i_qaSample(w, {
    itemId: receipt.itemId, file: `${i_qaDir}/added-${receipt.itemId.toLowerCase()}.test.mjs`,
    methodName: 'testAddedCase', caseName: f_CASE_NAME,
  });
  if (red) w.red.add(f_CASE_NAME);
  i_qaAddCase(w, { root: receipt.worktree.path, itemId: receipt.itemId, sample, number: '1.2', title: '帮助命令退出码为 0' });
  return { w, receipt, sample };
}

// 私有：dev 分支头。
function f_devHead(w) {
  return String(w.gitAt(w.root, ['rev-parse', 'dev']).stdout).trim();
}

// 私有：调度核对结果（atb test check --json）。
async function f_check(w) {
  const result = await i_qaCli(w.root, ['test', 'check', '--json']);
  assert.equal(result.code, 0, `调度核对应成功：${result.stdout} ${result.stderr}`);
  return JSON.parse(result.stdout.slice(result.stdout.indexOf('{')));
}

/**
 * 场景：一个 AI 测试运行已回执 done、但合回被延后（定时测试运行中）——合回成功前运行不算完成；空闲检查补做合回成功后才标记完成。
 * 输入：【命令】真实 CLI 领取 → 工作区追加一条新用例 → 播种运行中的定时测试 → 真实 CLI atb test done；
 * 【账本】定时测试落终态；【接口】GET /api/board 触发空闲检查。
 * 预期 1：回执受理（新用例已核验）但运行不记完成，调度核对仍要求等待（合回待补做）而不是结束；
 * 预期 2：补做合回成功后运行才标记完成，调度核对不再停在合回待补做。
 * 单号：REQ-20260908-024（test-cases.md 6.2）。
 */
test('6.2 合回成功才算完成', async function test_6_2_合回成功才算完成(t) {
  // 输入：领取、补用例、定时测试运行中回执
  const { w, receipt } = await f_claimWithCase(t);
  f_writeCronLedger(w, 'running');
  const done = await i_qaCli(w.root, ['test', 'done', receipt.runId, '--summary', f_SUMMARY, '--json']);
  assert.equal(done.code, 0, `定时测试运行中回执应照常受理：${done.stdout} ${done.stderr}`);
  // 预期 1：合回成功前不算完成
  const before = w.run(receipt.runId);
  assert.equal(before.phase, 'done', '新用例核验通过，回执应已受理');
  assert.deepEqual(before.counts, { green: 1, red: 0 }, '新用例的绿红结论应已落盘');
  assert.equal(before.completedAt, null, '尚未合回：运行不得记完成');
  assert.equal(before.merge.status, 'deferred', '尚未合回：合回应处于延后状态');
  const checkBefore = await f_check(w);
  assert.equal(checkBefore.nextAction, 'continue', `合回待补做时调度核对应要求等待，不是结束：${JSON.stringify(checkBefore)}`);
  assert.equal(checkBefore.status, 'merging', `合回待补做时运行状态应是合回中：${JSON.stringify(checkBefore)}`);
  // 输入：定时测试结束，看板轮询触发空闲检查
  f_writeCronLedger(w, 'ok');
  await f_idleCheck(w);
  await expect.poll(() => w.open.environment.fs.exists(w.worktreeRecordPath(receipt.itemId)), { timeout: 15_000, message: '空闲检查应补做合回并清理工作区' }).toBe(false);
  // 预期 2：合回成功后才标记完成
  const after = w.run(receipt.runId);
  assert.equal(after.merge.status, 'committed', `补做后合回应成功：${JSON.stringify(after.merge)}`);
  assert.equal(typeof after.completedAt, 'string', '合回成功后才标记完成');
  const checkAfter = await f_check(w);
  assert.notEqual(checkAfter.status, 'merging', `合回完成后调度核对不应仍停在合回中：${JSON.stringify(checkAfter)}`);
  assert.notEqual(checkAfter.nextAction, 'continue', `合回完成后调度核对不应仍要求等待：${JSON.stringify(checkAfter)}`);
});

/**
 * 场景：收口时项目定时测试正在运行——不合回、留下延后标记；定时测试结束后的空闲检查自动补做合回，不与定时运行重叠。
 * 输入：【命令】真实 CLI 领取 → 工作区追加一条新用例 → 播种运行中的定时测试 → 真实 CLI atb test done；
 * 【接口】定时测试仍在运行时 GET /api/board；【账本】定时测试落终态；【接口】再 GET /api/board。
 * 预期 1：不合回——dev 不前进、工作区与认领锁保留，回执输出写明与定时测试有关的延后原因；
 * 预期 2：留下延后标记（merge.status = deferred、mergeBackDeferred）；预期 3：定时测试仍在运行时触发空闲检查不补做（不重叠）；
 * 预期 4：定时测试结束后空闲检查自动补做——dev 前进并包含新用例、工作区清理、认领锁释放、延后标记清除；全程不新增定时运行。
 * 单号：REQ-20260908-024（test-cases.md 6.4）。
 */
test('6.4 定时测试运行中延后合回结束后自动补做', async function test_6_4_定时测试运行中延后合回结束后自动补做(t) {
  // 输入：领取、补用例
  const { w, receipt, sample } = await f_claimWithCase(t);
  const item = receipt.itemId;
  const devBefore = f_devHead(w);
  // 输入：定时测试运行中回执
  f_writeCronLedger(w, 'running');
  const done = await i_qaCli(w.root, ['test', 'done', receipt.runId, '--summary', f_SUMMARY, '--json']);
  assert.equal(done.code, 0, `定时测试运行中回执应照常受理：${done.stdout} ${done.stderr}`);
  // 预期 1：不合回
  assert.equal(f_devHead(w), devBefore, '定时测试运行中不得合回 dev（分支头应保持不变）');
  assert.equal(w.open.environment.fs.exists(w.worktreeRecordPath(item)), true, '合回延后时工作区登记应保留');
  assert.equal(w.open.environment.fs.exists(w.lockPath(item)), true, '合回延后时认领锁应保留给待合回的现场');
  assert.match(done.stdout, /定时测试/, `回执输出应写明延后与定时测试有关：${done.stdout.slice(0, 500)}`);
  assert.match(done.stdout, /延后/, `回执输出应写明合回延后：${done.stdout.slice(0, 500)}`);
  // 预期 2：延后标记
  const run = w.run(receipt.runId);
  assert.equal(run.merge.status, 'deferred', '运行记录应写明合回延后');
  assert.ok(run.mergeBackDeferred && run.mergeBackDeferred.cronRunId === f_CRON_RUN, `运行记录应留下延后标记并关联定时运行：${JSON.stringify(run.mergeBackDeferred)}`);
  assert.equal(run.completedAt, null, '延后期间运行不记完成');
  // 预期 3：定时测试仍在运行时触发空闲检查——不补做（不与定时运行重叠）
  await f_idleCheck(w);
  assert.equal(f_devHead(w), devBefore, '定时测试仍在运行时，空闲检查不得补做合回');
  assert.equal(w.open.environment.fs.exists(w.worktreeRecordPath(item)), true, '定时测试仍在运行时工作区应保留');
  // 输入：定时测试结束，看板轮询触发空闲检查
  f_writeCronLedger(w, 'ok');
  await f_idleCheck(w);
  // 预期 4：自动补做合回
  await expect.poll(() => w.open.environment.fs.exists(w.worktreeRecordPath(item)), { timeout: 15_000, message: '定时测试结束后应自动补做合回并清理工作区登记' }).toBe(false);
  assert.notEqual(f_devHead(w), devBefore, '补做合回后 dev 应前进');
  assert.match(String(w.gitAt(w.root, ['show', `dev:${sample.path}`]).stdout), /帮助命令的退出码应与登记的期望一致/, '补做合回后 dev 应包含新用例');
  assert.equal(w.open.environment.fs.exists(w.lockPath(item)), false, '补做合回后认领锁应释放');
  const merged = w.run(receipt.runId);
  assert.equal(merged.merge.status, 'committed', `补做后合回应成功：${JSON.stringify(merged.merge)}`);
  assert.equal(merged.mergeBackDeferred, null, '补做后延后标记应清除');
  assert.equal(typeof merged.completedAt, 'string', '补做合回成功后才标记完成');
  assert.equal(w.status(item).status, 'in-progress', '新用例全绿：补做合回不改变条目状态（仍待人工确认完成）');
  const ledger = JSON.parse(w.open.environment.fs.readTextFile(`${w.board}/runtime/cron/runs.json`));
  assert.deepEqual(ledger.runs.map((row) => row.id), [f_CRON_RUN], '延后与补做全程不新增定时运行');
});
