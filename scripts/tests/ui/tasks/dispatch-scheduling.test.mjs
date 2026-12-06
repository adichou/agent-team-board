// Codex 自动派发调度行为（选单 / 空队列 / 连续多项 / 续跑 / 上限 / 开关 / 停止确认）浏览器功能用例：
// 真实页面与生产前后端（调度全文加载，调度与执行逻辑不替换），环境边界使用 litenvi-node（lite 链）。
// 每用例独立项目根：schedulerFor 按根懒建，根独立即调度器实例独立，用例间零级联。worker 假 CLI 在
// 命令边界执行；同进程内直接调 core.claim/report 等价于原链真实 worker 的 atb claim/report 入口
// （微任务延迟对齐真实子进程事件时序）。承接 scripts/tests/scheduler.test.mjs D1-D7。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { expect } from '@playwright/test';
import { i_REGISTRY_FILE, i_openBoard } from '../../lib/lite-board.mjs';
import {
  i_installDispatchHook, i_newDispatchRoot, i_dataDirOf, i_runsRootOf,
  i_seedLedgerItem, i_seedDispatchSettings, i_seedPolicies, i_defineWorker, i_releaseHangs,
} from '../../lib/dispatch-world.mjs';
import { i_lane, i_openBatchMenu } from '../../lib/req-selectors.mjs';

i_installDispatchHook();

// 调度节奏加速：server.mjs 原生环境旋钮（schedulerFor 创建期读取）——真实时钟的 4s tick /
// 1.5s settle 会把七例拖近 30s 单文件预算；300ms 档只压缩等待、行为语义不变
const f_originalTick = process.env.ATB_TICK_MS;
const f_originalSettle = process.env.ATB_SETTLE_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_TICK_MS; else process.env.ATB_TICK_MS = f_originalTick;
  if (f_originalSettle === undefined) delete process.env.ATB_SETTLE_MS; else process.env.ATB_SETTLE_MS = f_originalSettle;
});
process.env.ATB_TICK_MS = '300';
process.env.ATB_SETTLE_MS = '300';

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
// 只数 codex 派发 run（runId run- 前缀）；runs/ 下同存的 manual-<单号> 手工归因记录
//（executor manual，认领周期常驻 reserved，captureManualTreeSnapshot 写入）不是派发运行
const f_runsOf = (f, root) => {
  try {
    return f.environment.fs.listDir(i_runsRootOf(root))
      .filter(id => id.startsWith('run-'))
      .map(id => f_readJson(f, `${i_runsRootOf(root)}/${id}/run.json`))
      .sort((a, b) => a.seq - b.seq || a.runId.localeCompare(b.runId));
  } catch { return []; }
};
const f_statusApi = async (f, root) => (await f.environment.http.request('GET', `/api/dispatch/status?project=${encodeURIComponent(root)}`)).json;
const f_itemStatus = (f, root, id) => JSON.parse(f.environment.fs.readTextFile(`${i_dataDirOf(root)}/runtime/status/${id}.json`));

// 打开指定项目根的派发视图（runs/codex 抽屉）；worker 假 CLI 在 setup 期注册（须先于页面装载，
// lite-fs mock 之后）；开关归零（跨用例进程内状态以 API 权威判定）
async function f_openDispatch(t, { root, worker, seed, setup }) {
  const f = await i_openBoard(t, {
    seed(fs) {
      if (seed) seed(fs);
      const reg = JSON.parse(fs.readTextFile(i_REGISTRY_FILE));
      if (!reg.projects.includes(root)) { reg.projects.push(root); fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify(reg)); }
    },
    setup() {
      if (worker) i_defineWorker(worker.name, root, worker.decide);
      if (setup) setup();
    },
  });
  const st = await f.environment.http.request('GET', `/api/dispatch/status?project=${encodeURIComponent(root)}`);
  if (st.json.enabled) await f.environment.http.request('POST', `/api/dispatch/codex/toggle?project=${encodeURIComponent(root)}`, {});
  await f.page.evaluate(([key, value]) => sessionStorage.setItem(key, JSON.stringify(value)), [`atb.viewstate:${root}`, { v: 1, view: 'runs', batchMode: 'codex' }]);
  const url = new URL(f.page.url());
  url.searchParams.set('project', root);
  url.searchParams.set('view', 'runs');
  await f.page.goto(url.href);
  await f.page.locator('#cxToggle').waitFor({ state: 'visible', timeout: 15_000 });
  return f;
}

async function f_enable(f, root) {
  await f.page.locator('#cxToggle').check();
  await expect.poll(() => f_statusApi(f, root).then(s => s.enabled), { timeout: 10_000 , message: "检查当前操作结果：() => f_statusApi(f, root).then(s => s.enabled)"}).toBe(true);
}

async function f_disable(f, root) {
  const settingsFile = `${root}/agent-team-board/runtime/dispatch/settings.json`;
  try {
    await f.page.getByRole('button', { name: '任务', exact: true }).click();
    const toggle = f.page.locator('#cxToggle');
    await toggle.waitFor({ state: 'visible', timeout: 5_000 });
    if (await toggle.isChecked()) await toggle.uncheck();
  } catch (error) { void error; /* 视图形态变化时经同一开关 API 兜底 */ }
  if (f_readJson(f, settingsFile).codex.enabled !== false) {
    await f.environment.http.request('POST', `/api/dispatch/codex/toggle?project=${encodeURIComponent(root)}`, {});
  }
  await expect.poll(() => f_readJson(f, settingsFile).codex.enabled, { timeout: 10_000 , message: "检查当前操作结果：() => f_readJson(f, settingsFile).codex.enabled"}).toBe(false);
}


const f_waitDone = (f, root, expect_ = {}) => expect.poll(() => {
  const runs = f_runsOf(f, root);
  return runs.every(r => expect_.phase ? r.phase === expect_.phase : ['reported', 'blocked', 'interrupted', 'failed'].includes(r.phase));
}, { timeout: 25_000 , message: "检查当前操作结果：() => { const runs = f_runsOf(f, root); return runs.every(r => expect_.phase ? r.phase === expect_.phase : ['r"}).toBe(true);

/** 场景：选单最旧优先（纯创建时间序）；存量 policies.json 里的依赖不再排除已计划条目，submitted 仍不进候选。
 * 输入：【文件】独立根内最旧 Bug、需求、旧策略标记「依赖未满足」的需求、submitted 各一条；
 * 【命令】worker 认领并上报；【界面】开启派发等三项跑完。
 * 预期：- 首个 run 为最旧 Bug，三条 planned 按最旧序各得一 run
 *       - submitted 零 run；三项完成后等待原因为队列已空，不再出现「依赖阻塞」
 * 单号：REQ-20260906-003（来源 scheduler.test.mjs D1）；REQ-20260908-010；REQ-20261124-004（SPEC-05-1）。 */
test('SC-DISPATCH-21 选单最旧优先且存量依赖不再排除条目', async function test_SC_DISPATCH_21_选单最旧优先与依赖排除(t) {
  // 输入：【文件】独立根内最旧 Bug、需求、旧策略标记依赖的需求、submitted 各一条；【命令】worker 认领并上报；【界面】开启派发等三项跑完。
  i_installDispatchHook();
  const root = i_newDispatchRoot();
  const cli = `codex-w-${root.slice(-2)}`;
  const f = await f_openDispatch(t, { root, worker: { name: cli, decide: () => ({ report: true }) }, seed(fs) {
    i_seedLedgerItem(root, { id: 'BUG-20260901-001', type: 'bug', title: '最旧 Bug', createdAt: '2026-09-01T00:00:00.000Z' });
    i_seedLedgerItem(root, { id: 'REQ-20260902-002', title: '需求乙', createdAt: '2026-09-02T00:00:00.000Z' });
    i_seedLedgerItem(root, { id: 'REQ-20260903-003', title: '旧策略标记依赖', createdAt: '2026-09-03T00:00:00.000Z' });
    i_seedLedgerItem(root, { id: 'REQ-20260904-004', title: '未接受', status: 'submitted', createdAt: '2026-09-04T00:00:00.000Z' });
    i_seedDispatchSettings(root, cli);
    i_seedPolicies(root, { 'REQ-20260903-003': { dependsOn: ['BUG-20260901-001'] } });
  } });
  try {
    await f_enable(f, root);
    // 预期 1：首个 run 为创建最早的 Bug
    await expect.poll(() => f_runsOf(f, root).length, { timeout: 15_000 , message: "首个 run 为创建最早的 Bug：() => f_runsOf(f, root).length"}).toBeGreaterThanOrEqual(1);
    assert.equal(f_runsOf(f, root)[0].itemId, 'BUG-20260901-001', '创建最早的 Bug 应最先被处理');
    // 等到调度器进入等待（无可派发项时才给出等待原因），再核对派发结果
    await expect.poll(() => f_statusApi(f, root).then(s => s.waiting !== null), { timeout: 40_000 , message: "调度器应进入等待：() => f_statusApi(f, root).then(s => s.waiting !== null)"}).toBe(true);
    await f_waitDone(f, root);
    // 预期 2：三条 planned 依次各得一 run（旧策略里的依赖不再跳过条目）
    assert.deepEqual(f_runsOf(f, root).map(r => r.itemId), ['BUG-20260901-001', 'REQ-20260902-002', 'REQ-20260903-003'], '应按最旧序派发三条 planned，旧策略里的依赖不再跳过条目');
    // 预期 3：等待原因为队列已空，不再是依赖阻塞
    assert.equal((await f_statusApi(f, root)).waiting.kind, 'empty', '三项派完后的等待原因应是队列已空');
    assert.equal(f_runsOf(f, root).some(r => r.itemId === 'REQ-20260904-004'), false, 'submitted 条目仍不应被派发');
  } finally {
    i_releaseHangs();
    await f_disable(f, root);
  }
});

/** 场景：存量 policies.json 给条目指定了本项模型，自动派发的运行模型只取项目设置。
 * 输入：【文件】一条已计划条目，旧策略文件给它指定 fake-mini；项目设置显式 test-model / high；
 * 【命令】worker 认领并上报；【界面】开启派发等跑完。
 * 预期：条目被派发并上报完成；运行记录的模型快照为 test-model / high，来源是项目设置，而不是本项指定。
 * 单号：REQ-20261124-004（SPEC-05-2）。 */
test('SC-11 存量本项模型不生效运行模型只取项目设置', async function testLegacyItemModelIgnoredByDispatch(t) {
  // 输入：已计划条目 + 旧策略文件里的本项模型 + 项目设置显式模型
  i_installDispatchHook();
  const root = i_newDispatchRoot();
  const cli = `codex-w-${root.slice(-2)}`;
  const f = await f_openDispatch(t, { root, worker: { name: cli, decide: () => ({ report: true }) }, seed(fs) {
    i_seedLedgerItem(root, { id: 'REQ-20260901-001', title: '旧本项模型', createdAt: '2026-09-01T00:00:00.000Z' });
    i_seedDispatchSettings(root, cli);
    i_seedPolicies(root, { 'REQ-20260901-001': { modelSelection: { mode: 'explicit', modelId: 'fake-mini', reasoningEffort: 'medium' } } });
  } });
  try {
    await f_enable(f, root);
    // 预期 1：条目照常被派发并上报完成，没有因旧本项模型停住
    await expect.poll(() => f_runsOf(f, root).length, { timeout: 15_000 , message: "条目应被派发：() => f_runsOf(f, root).length"}).toBe(1);
    await f_waitDone(f, root);
    assert.equal(f_itemStatus(f, root, 'REQ-20260901-001').status, 'in-progress', '条目应已被认领进入实施');
    // 预期 2：运行模型取项目设置，不取旧策略里的本项指定
    const snapshot = f_runsOf(f, root)[0].modelSnapshot;
    assert.deepEqual([snapshot.modelId, snapshot.reasoningEffort, snapshot.source], ['test-model', 'high', 'project-explicit'], '运行模型应只取项目设置');
  } finally {
    i_releaseHangs();
    await f_disable(f, root);
  }
});
/** 场景：空队列不调用模型（waiting=empty）；accepted 条目被移入计划后实时领取执行。
 * 输入：【文件】accepted 条目（未计划）；【命令】worker 认领并上报；【界面】开启派发观察等待，
 * 切需求视图勾选条目移入计划。预期：空队列期间零运行记录；置计划后 run 创建并上报成功。
 * 单号：REQ-20260906-003（来源 scheduler.test.mjs D2）；REQ-20260908-010。 */
test('SC-DISPATCH-22 空队列不调模型与后置计划实时领取', async function test_SC_DISPATCH_22_空队列不调模型与后置计划实时领取(t) {
  i_installDispatchHook();
  const root = i_newDispatchRoot();
  const cli = `codex-w-${root.slice(-2)}`;
  const f = await f_openDispatch(t, { root, worker: { name: cli, decide: () => ({ report: true }) }, seed(fs) {
    i_seedLedgerItem(root, { id: 'REQ-20260901-001', title: '后置计划', status: 'accepted' });
    i_seedDispatchSettings(root, cli);
  } });
  try {
    await f.page.locator('#cxToggle').check();
    await expect.poll(() => f_statusApi(f, root).then(s => s.enabled), { timeout: 10_000 , message: "SC-DISPATCH-22 空队列不调模型与后置计划实时领取：() => f_statusApi(f, root).then(s => s.enabled)"}).toBe(true);
    // 预期 1：调度器可观察地报告空队列等待后，仍零运行记录
    await expect.poll(() => f_statusApi(f, root).then(s => s.waiting?.kind), { timeout: 10_000 , message: "调度器可观察地报告空队列等待后，仍零运行记录：() => f_statusApi(f, root).then(s => s.waiting?.kind)"}).toBe('empty');
    assert.equal(f.environment.fs.exists(i_runsRootOf(root)), false, '空队列不得生成运行记录');
    // 输入：切需求视图，已接受档勾选条目移入计划
    await f.page.getByRole('button', { name: '需求', exact: true }).click();
    await i_lane(f, 'accepted');
    await f.page.locator('#reqList .req-row input[type="checkbox"]').first().check();
    await i_openBatchMenu(f); // BUG-20261206-001：移入计划入口改经批量操作二级菜单
    await f.page.locator('#planAdd').click();
    // 预期 2：置计划后实时领取并上报成功
    await expect.poll(() => f_runsOf(f, root).length, { timeout: 15_000 , message: "置计划后实时领取并上报成功：() => f_runsOf(f, root).length"}).toBe(1);
    await expect.poll(() => f_runsOf(f, root)[0]?.phase, { timeout: 15_000 , message: "置计划后实时领取并上报成功：() => f_runsOf(f, root)[0]?.phase"}).toBe('reported');
    await expect.poll(() => f_statusApi(f, root).then(s => s.waiting?.kind), { timeout: 10_000 , message: "置计划后实时领取并上报成功：() => f_statusApi(f, root).then(s => s.waiting?.kind)"}).toBe('empty');
  } finally {
    i_releaseHangs();
    await f_disable(f, root);
  }
});

/** 场景：连续多项各自独立会话 ID，上报后释放项目锁并继续下一项；条目获得认领与新上报标记。
 * 输入：【文件】两条已计划；【命令】worker 认领并上报；【界面】开启派发等两项完成。
 * 预期：两 run reported 且 threadId 互异；条目 in-progress + owner=单号 + agentCompletedAt；
 * 项目锁不留存。
 * 单号：REQ-20260906-003（来源 scheduler.test.mjs D3）。 */
test('SC-DISPATCH-23 连续多项独立会话与上报释放锁', async function test_SC_DISPATCH_23_连续多项独立会话与上报释放锁(t) {
  // 输入：【文件】两条已计划；【命令】worker 认领并上报；【界面】开启派发等两项完成。
  i_installDispatchHook();
  const root = i_newDispatchRoot();
  const cli = `codex-w-${root.slice(-2)}`;
  const f = await f_openDispatch(t, { root, worker: { name: cli, decide: () => ({ report: true }) }, seed(fs) {
    i_seedLedgerItem(root, { id: 'REQ-20260901-001', title: '一项' });
    i_seedLedgerItem(root, { id: 'REQ-20260901-002', title: '二项' });
    i_seedDispatchSettings(root, cli);
  } });
  try {
    await f_enable(f, root);
    await expect.poll(() => f_runsOf(f, root).length, { timeout: 25_000 , message: "SC-DISPATCH-23 连续多项独立会话与上报释放锁：() => f_runsOf(f, root).length"}).toBe(2);
    await expect.poll(() => f_runsOf(f, root).every(r => r.phase === 'reported'), { timeout: 15_000 , message: "SC-DISPATCH-23 连续多项独立会话与上报释放锁：() => f_runsOf(f, root).every(r => r.phase === 'reported')"}).toBe(true);
    const runs = f_runsOf(f, root);
    assert.ok(runs[0].threadId && runs[1].threadId, '两 run 都应有会话 ID');
    assert.notEqual(runs[0].threadId, runs[1].threadId, '各项必须是不同会话');
    for (const id of ['REQ-20260901-001', 'REQ-20260901-002']) {
      const st = f_itemStatus(f, root, id);
      assert.equal(st.status, 'in-progress', `${id} 应在办`);
      assert.equal(st.owner, id, `${id} owner 应为单号`);
      assert.ok(st.agentCompletedAt, `${id} 应有上报标记`);
    }
    assert.equal(f.environment.fs.exists(`${root}/agent-team-board/runtime/dispatch/impl.lock`), false, '上报后项目锁应释放');
  } finally {
    i_releaseHangs();
    await f_disable(f, root);
  }
});

/** 场景：一轮未上报按确切 threadId 续跑，第二轮上报成功——attempts 记 new+resume 且
 * resumeThreadId 等于已记录会话 ID。输入：【命令】worker 首轮不认领只退出，续跑轮认领上报。
 * 预期：run=reported、attempts 两轮、第二轮 kind=resume 且绑定原会话、条目有上报标记。
 * 单号：REQ-20260906-003（来源 scheduler.test.mjs D4）。 */
test('SC-DISPATCH-24 未上报续跑绑定原会话后上报', async function test_SC_DISPATCH_24_未上报续跑绑定原会话后上报(t) {
  // 输入：【命令】worker 首轮不认领只退出，续跑轮认领上报。
  i_installDispatchHook();
  const root = i_newDispatchRoot();
  const cli = `codex-w-${root.slice(-2)}`;
  const f = await f_openDispatch(t, { root, worker: { name: cli, decide: (run, kind) => kind === 'new' ? {} : { report: true } }, seed(fs) {
    i_seedLedgerItem(root, { id: 'REQ-20260901-001', title: '迟到上报' });
    i_seedDispatchSettings(root, cli);
  } });
  try {
    await f_enable(f, root);
    await expect.poll(() => f_runsOf(f, root)[0]?.phase, { timeout: 25_000 , message: "SC-DISPATCH-24 未上报续跑绑定原会话后上报：() => f_runsOf(f, root)[0]?.phase"}).toBe('reported');
    const run = f_runsOf(f, root)[0];
    assert.equal(run.attempts.length, 2, '初始 + 续跑共两次尝试');
    assert.equal(run.attempts[1].kind, 'resume', '第二轮应为续跑');
    assert.equal(run.attempts[1].resumeThreadId, run.threadId, '续跑必须绑定已记录会话 ID');
    assert.ok(f_itemStatus(f, root, 'REQ-20260901-001').agentCompletedAt, '续跑上报应有新标记');
  } finally {
    i_releaseHangs();
    await f_disable(f, root);
  }
});

/** 场景：续跑上限默认 2 轮——三轮尝试后转 blocked（unfinished-after-continuation），
 * 同条目不得重复派发新 run。输入：【命令】worker 恒不认领只退出。
 * 预期：attempts=3、blocked、原因口径、等待后 run 总数仍 1。
 * 单号：REQ-20260906-003（来源 scheduler.test.mjs D5）。 */
test('SC-DISPATCH-25 续跑上限转 blocked', async function test_SC_DISPATCH_25_续跑上限转_blocked(t) {
  // 输入：【命令】worker 恒不认领只退出。
  i_installDispatchHook();
  const root = i_newDispatchRoot();
  const cli = `codex-w-${root.slice(-2)}`;
  const f = await f_openDispatch(t, { root, worker: { name: cli, decide: () => ({}) }, seed(fs) {
    i_seedLedgerItem(root, { id: 'REQ-20260901-001', title: '卡住' });
    i_seedDispatchSettings(root, cli);
  } });
  try {
    await f_enable(f, root);
    await expect.poll(() => f_runsOf(f, root)[0]?.phase, { timeout: 25_000 , message: "SC-DISPATCH-25 续跑上限转 blocked：() => f_runsOf(f, root)[0]?.phase"}).toBe('blocked');
    const run = f_runsOf(f, root)[0];
    assert.equal(run.attempts.length, 3, '1 次初始 + 2 次续跑');
    assert.equal(run.result.reason, 'unfinished-after-continuation', '超限原因口径');
    await expect.poll(() => f_statusApi(f, root).then(s => s.waiting?.kind), { timeout: 10_000 , message: "SC-DISPATCH-25 续跑上限转 blocked：() => f_statusApi(f, root).then(s => s.waiting?.kind)"}).toBe('empty');
    assert.equal(f_runsOf(f, root).length, 1, '同条目不得重复派发新 run');
  } finally {
    i_releaseHangs();
    await f_disable(f, root);
  }
});

/** 场景：关闭开关只停止领取新项，当前项默认继续完成。
 * 输入：【文件】两条已计划；【命令】worker 挂起至放行后认领上报；【界面】当前执行在途时关闭
 * 开关再放行。预期：当前 run 上报收尾；第二条不得被领取（run 总数 1、第二条保持已计划）。
 * 单号：REQ-20260906-003（来源 scheduler.test.mjs D6）。 */
test('SC-DISPATCH-26 关闭开关只停领取当前继续', async function test_SC_DISPATCH_26_关闭开关只停领取当前继续(t) {
  i_installDispatchHook();
  const root = i_newDispatchRoot();
  const cli = `codex-w-${root.slice(-2)}`;
  const f = await f_openDispatch(t, { root, worker: { name: cli, decide: () => ({ report: true, hang: true }) }, seed(fs) {
    i_seedLedgerItem(root, { id: 'REQ-20260901-001', title: '慢活' });
    i_seedLedgerItem(root, { id: 'REQ-20260901-002', title: '下一项' });
    i_seedDispatchSettings(root, cli);
  } });
  try {
    await f_enable(f, root);
    await f_disable(f, root);
    i_releaseHangs(); // 输入：放行当前执行收尾
    await expect.poll(() => f_runsOf(f, root)[0]?.phase, { timeout: 25_000 , message: "SC-DISPATCH-26 关闭开关只停领取当前继续：() => f_runsOf(f, root)[0]?.phase"}).toBe('reported');
    assert.equal((await f_statusApi(f, root)).enabled, false, '关闭后调度器应为停用态');
    assert.equal(f_runsOf(f, root).length, 1, '关闭后不得再领取新条目');
    assert.equal(f_itemStatus(f, root, 'REQ-20260901-002').status, 'planned', '第二条应保持已计划');
  } finally {
    i_releaseHangs();
    await f_disable(f, root);
  }
});

/** 场景：停止当前执行——先持久化停止请求，确认后中断收尾（user-stop）、释放占用、
 * 进程按 SIGINT 回收且 PID 有账。输入：【命令】worker 挂起；【界面】停止当前执行并确认。
 * 预期：- cancelRequested 落账 → interrupted/user-stop → 锁释放
 *       - attempt 记 pid 与 SIGINT；同条目不得复活新 run
 * 单号：REQ-20260906-003（来源 scheduler.test.mjs D7）。 */
test('SC-DISPATCH-27 停止当前确认回收', async function test_SC_DISPATCH_27_停止当前确认回收(t) {
  i_installDispatchHook();
  const root = i_newDispatchRoot();
  const cli = `codex-w-${root.slice(-2)}`;
  const f = await f_openDispatch(t, { root, worker: { name: cli, decide: () => ({ hang: true }) }, seed(fs) {
    i_seedLedgerItem(root, { id: 'REQ-20260901-001', title: '挂死活' });
    i_seedDispatchSettings(root, cli);
  } });
  try {
    await f_enable(f, root);
    const runId = (await f_statusApi(f, root)).current.runId;
    const runFile = `${i_runsRootOf(root)}/${runId}/run.json`;
    // 输入：停止当前执行并确认
    await f.page.locator('#cxStopCurrent').click();
    await f.page.locator('.confirm-wrap').getByRole('button', { name: '停止', exact: true }).click();
    // 预期 1：停止请求已持久化
    await expect.poll(() => { try { return f_readJson(f, runFile).cancelRequested; } catch { return false; } }, { timeout: 10_000 , message: "停止请求已持久化：() => { try { return f_readJson(f, runFile).cancelRequested; } catch { return false; } }"}).toBe(true);
    // 预期 2：确认回收后 interrupted/user-stop、项目锁释放
    await expect.poll(() => { try { return f_readJson(f, runFile).phase; } catch { return ''; } }, { timeout: 20_000 , message: "确认回收后 interrupted/user-stop、项目锁释放：() => { try { return f_readJson(f, runFile).phase; } catch { return ''; } }"}).toBe('interrupted');
    assert.equal(f_readJson(f, runFile).result.reason, 'user-stop', '停止原因口径');
    assert.equal(f.environment.fs.exists(`${root}/agent-team-board/runtime/dispatch/impl.lock`), false, '结束后应释放实施占用');
    // 预期 3：attempt 记录受管进程 pid 与 SIGINT 回收，同条目不复活
    const attempt = f_readJson(f, runFile).attempts[0];
    assert.ok(attempt.pid, '应记录受管进程 PID');
    assert.equal(attempt.signal, 'SIGINT', '受管进程应以 SIGINT 回收');
    await expect.poll(() => f_statusApi(f, root).then(s => s.waiting?.kind), { timeout: 10_000 , message: "attempt 记录受管进程 pid 与 SIGINT 回收，同条目不复活：() => f_statusApi(f, root).then(s => s.waiting?.kind)"}).toBe('empty');
    assert.equal(f_runsOf(f, root).length, 1, '停止后不得复活同条目');
  } finally {
    i_releaseHangs();
    await f_disable(f, root);
  }
});
