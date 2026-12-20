// REQ-20261215-003 「已合入」成为独立状态：已合入条目的详情操作与状态接口（浏览器黑盒，lite 链：
// 真实页面 + 生产前后端；环境边界经 litenvi-node 内存卷 / socket 服务）。覆盖 README 规格：
// SPEC-12（已合入条目保留上报信息）、SPEC-13（已合入条目只留取消合入类入口）、SPEC-02/16
//（状态接口拒绝把条目置为已合入）。看板分栏与启动迁移面另见 merged-status-board-req-20261215
// -003.test.mjs。已合入现场按合回账本形状播种（runtime/commits/runs/<runId>/run.json，
// phase=committed，只写初始条件）；行为未实现时给出的是断言红灯（ERR_ASSERTION）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_item, i_openReqBoard, i_readState } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem, i_row } from '../../lib/req-selectors.mjs';

const f_T0 = '2026-12-15T09:00:00.000Z';

// 私有：等待一条页面事实成立（最多 3 秒），返回是否成立。登记用例据此用 node:assert 断言，
// 行为尚未实现时得到的是断言红灯（ERR_ASSERTION）而不是等待超时；实现后事实立即成立，不受
// 等待上限影响。
async function f_eventually(check) {
  return expect.poll(check, { message: '等待页面事实成立（最多 3 秒，结果交回用例断言）', timeout: 3_000 }).toBe(true).then(() => true, () => false);
}

// 私有：播种一条「合回成功」留痕（形状与合回账本 run.json 一致：phase=committed + 归属条目 +
// 提交清单），模拟该条目曾真实合回 dev——只写初始条件，页面与接口的后续变化全部由生产代码产生。
function f_seedMergeLedger(fs, id, title) {
  const dir = `${i_BOARD_ROOT}/runtime/commits/runs/run-20261215-090001-bb`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/run.json`, JSON.stringify({
    version: 1,
    runId: 'run-20261215-090001-bb',
    batchId: 'auto:worktree-merge',
    itemId: id,
    itemTitle: title,
    owner: 'auto-commit',
    phase: 'committed',
    createdAt: f_T0,
    finishedAt: f_T0,
    reason: null,
    summary: '独立工作区收口合回来源分支（REQ-20261125-005）',
    commits: [{ hash: 'b2c3d4e5f60718293a4b5c6d7e8f9012345678a1', subject: `feat: ${title} ${id}` }],
    autoForRun: null,
  }, null, 2) + '\n');
}

// 私有：播种一条「已合回，清理待处理」的工作区登记记录（形状与 runtime/workspaces/<ID>.json
// 一致：itemId + path + cleanup 清理记录 + 原因 / 目标分支）。看板的工作区视图（列表摘要与详情
// i_worktreeView）只读这份登记记录——条目状态文件里的 worktree 字段是服务端派生输出，不作为
// 输入；种子按同一初始条件（带上报信息的已合入条目 + 工作区清理记录）等价构造。
function f_seedCleanupWorktree(fs, id, worktree) {
  const dir = `${i_BOARD_ROOT}/runtime/workspaces`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/${id}.json`, JSON.stringify({
    itemId: id,
    path: String(worktree?.path || '/mock/project/wt'),
    targetBranch: String(worktree?.targetBranch || 'dev'),
    state: 'parked',
    reason: String(worktree?.reason || '复验失败：lint 未通过'),
    cleanup: { target: String(worktree?.targetBranch || 'dev'), mergedTip: 'b2c3d4e5f60718293a4b5c6d7e8f9012345678a1', workTip: 'b2c3d4e5f60718293a4b5c6d7e8f9012345678a1', commits: [], files: [] },
  }, null, 2) + '\n');
}

// 私有：装配一条已合入条目并打开它所在档的详情抽屉（本文件用例的公共前置）——新分栏上线后点
// merged 档；上线前旧分栏里这类条目在 confirming（待测试）档，点它。两态都只点存在的档位，
// 避免对缺失元素的无等待点击。
async function f_openMergedDrawer(t, overrides = {}) {
  const merged = i_item(1, { title: '已合入示例', status: 'merged', agentCompletedAt: f_T0, owner: 'worker-a', ...overrides });
  const f = await i_openReqBoard(t, i_boardData({
    items: [merged],
    seed: (fs) => {
      f_seedMergeLedger(fs, merged.id, merged.title);
      if (overrides.worktree) f_seedCleanupWorktree(fs, merged.id, overrides.worktree);
    },
  }));
  if (await f.page.locator('#filterBar [data-filter="merged"]').count() === 1) await i_lane(f, 'merged');
  else await i_lane(f, 'confirming');
  assert.equal(
    await f_eventually(async () => (await i_row(f, merged.id).count()) === 1),
    true,
    '前置：已合入条目应出现在当前档列表（REQ-20261215-003 SPEC-09）',
  );
  await i_openItem(f, merged.id);
  return { f, merged };
}

/**
 * 场景：SPEC-12 已合入条目保留上报信息——详情保留测试报告（代码检视）入口、提交状态入口与
 * 最近报告记录；带工作区清理记录时仍显示收口待处理提示与解除入口。
 * 输入：【文件】一条已合入条目（带上报时间 / 上次报告 / 工作区清理记录）；【界面】已合入档
 * 详情抽屉。
 * 预期：详情有「代码检视」按钮（data-report-gen）、有「提交状态」入口（data-commit-toggle）、
 * 有「最近报告」字段、有解除清理记录入口（data-wt-release）。
 * 单号：REQ-20261215-003。
 */
test('SPEC-12-01 已合入条目详情保留上报信息与清理解除入口', async function testMergedDrawerKeepsReportInfo(t) {
  const { f } = await f_openMergedDrawer(t, {
    title: '已合入带报告示例',
    lastReport: { at: f_T0, coverage: null, framework: 'node:test', summary: '本单用例全绿', runId: null },
    worktree: { path: '/mock/project/wt', valid: false, state: 'cleanup-pending', reason: '复验失败：lint 未通过', targetBranch: 'dev' },
  });

  // 预期 1：详情保留测试报告（代码检视）入口（行为未实现时这里断言红灯：入口只认开发中条目）
  assert.equal(
    await f_eventually(async () => (await f.page.locator('#drawer [data-report-gen]').count()) === 1),
    true,
    '已合入条目详情应保留代码检视（测试报告）入口（REQ-20261215-003 SPEC-12）',
  );

  // 预期 2：详情保留提交状态入口与最近报告记录
  assert.equal(
    await f_eventually(async () => (await f.page.locator('#drawer [data-commit-toggle]').count()) === 1),
    true,
    '已合入条目详情应保留提交状态入口（REQ-20261215-003 SPEC-12）',
  );
  const drawerText = String(await f.page.locator('#drawer .meta-grid').first().innerText());
  assert.ok(drawerText.includes('最近报告'), `详情应保留最近报告字段：${drawerText.slice(0, 300)}`);

  // 预期 3：工作区清理记录的收口待处理提示与解除入口保留
  assert.equal(
    await f_eventually(async () => (await f.page.locator('#drawer [data-wt-release]').count()) === 1),
    true,
    '已合入条目应保留解除清理记录入口（REQ-20261215-003 SPEC-12）',
  );
});

/**
 * 场景：SPEC-13 已合入条目的操作入口随状态归位——不再出现退回已计划 / 退回已接受（交回分析）/
 * 确认完成等开发中操作；保留「取消合入」入口。
 * 输入：【文件】一条已合入条目；【界面】已合入档详情抽屉操作区。
 * 预期：操作区没有 data-act="planned" / "accepted" / "done" 按钮；有 data-cancel-merge 按钮。
 * 单号：REQ-20261215-003。
 */
test('SPEC-13-01 已合入条目详情只留取消合入类操作', async function testMergedDrawerKeepsOnlyCancelMergeActions(t) {
  const { f } = await f_openMergedDrawer(t);

  // 预期 1：开发中专属操作不再出现（退回已计划 / 退回已接受 / 确认完成）
  assert.equal(await f.page.locator('#drawer [data-act="planned"]').count(), 0, '已合入条目不应有退回已计划按钮（REQ-20261215-003 SPEC-13）');
  assert.equal(await f.page.locator('#drawer [data-act="accepted"]').count(), 0, '已合入条目不应有退回已接受（交回分析）按钮（REQ-20261215-003 SPEC-13）');
  assert.equal(await f.page.locator('#drawer [data-act="done"]').count(), 0, '已合入条目不应有确认完成按钮（REQ-20261215-003 SPEC-13）');

  // 预期 2：取消合入入口保留（行为未实现时这里断言红灯：merged 形态暂无操作按钮）
  assert.equal(
    await f_eventually(async () => (await f.page.locator('#drawer [data-cancel-merge]').count()) === 1),
    true,
    '已合入条目应保留取消合入入口（REQ-20261215-003 SPEC-13）',
  );
});

/**
 * 场景：SPEC-02 + SPEC-16 看板状态接口拒绝把条目置为已合入（已合入是系统专属状态，只有系统能
 * 置）；被拒后条目状态零变化。
 * 输入：【文件】一条已接受条目与一条开发中条目；【接口】POST /api/item/<ID>/status {to:"merged"}。
 * 预期：两个流转都返回非 200，错误说明已合入由系统自动处置（合回落账 / 存量迁移）、人工与
 * Agent 均不能直接置；条目状态文件保持原状。
 * 单号：REQ-20261215-003。
 */
test('SPEC-02-01 状态接口拒绝把条目置为已合入', async function testStatusApiRejectsSettingMergedStatus(t) {
  const accepted = i_item(4, { title: '已接受示例', status: 'accepted' });
  const developing = i_item(5, { title: '开发中示例', status: 'in-progress', owner: 'worker-c' });
  const f = await i_openReqBoard(t, i_boardData({ items: [accepted, developing] }));

  // 输入：经状态接口直接提交两个置为已合入的流转
  const postMerged = async (id) => {
    const response = await f.page.request.post(new URL(`/api/item/${id}/status`, f.page.url()).href, { data: { to: 'merged' } });
    return { status: response.status(), body: await response.json().catch(() => ({})) };
  };
  const rAccepted = await postMerged(accepted.id);
  const rDeveloping = await postMerged(developing.id);

  // 预期 1：两个流转都被拒绝（当前实现按非法状态拒绝，但文案没有说明已合入是系统专属，这里断言红灯）
  assert.notEqual(rAccepted.status, 200, `已接受条目置为已合入应被拒绝：${JSON.stringify(rAccepted)}`);
  assert.notEqual(rDeveloping.status, 200, `开发中条目置为已合入应被拒绝：${JSON.stringify(rDeveloping)}`);

  // 预期 2：错误文案说明已合入是系统专属状态（合回落账 / 存量迁移自动处置）
  for (const [label, r] of [['已接受', rAccepted], ['开发中', rDeveloping]]) {
    const message = String(r.body?.error ?? '');
    assert.match(message, /已合入/, `${label}条目的拒绝文案应说明已合入：${message}`);
    assert.match(message, /系统|自动/, `${label}条目的拒绝文案应说明只有系统能置已合入：${message}`);
  }

  // 预期 3：被拒后条目原状（独立观测：runtime 状态文件）
  assert.equal(i_readState(f, accepted.id).status, 'accepted', '被拒后已接受条目应保持原状态');
  assert.equal(i_readState(f, developing.id).status, 'in-progress', '被拒后开发中条目应保持原状态');
});
