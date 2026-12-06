// BUG-20261205-002 派发面板打开后首轮轮询整抽屉重建，未保存草稿被清空：
// 浏览器黑盒用例（lite 链：真实页面 + 生产前后端，环境边界经 litenvi-node 门面控制）。
// 入口：会话快照（view=runs + batchMode=codex）+ 刷新恢复——存量深链派发面板的现行真实入口
//（REQ-20260910-001 刷新恢复机制；页签行无派发入口，面板经快照 batchMode='codex' 恢复打开）。
// 时钟边界：页面周期定时经 litenvi-node lite-browser-timer 接管，i_tickIntervals 手动推进主轮询，
// 不靠真实睡眠；故障边界经环境 http 门面注入，不 Mock 自研业务步骤。
// 覆盖面：README EXPECT-01——打开派发面板后的轮询（首轮、拉取失败与恢复）不清未保存草稿、不整抽屉重建。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_T0 = '2026-11-20T08:00:00.000Z';
// 会话快照键（scripts/web/actions/board.mjs f_viewSnapshotStorageKey：按项目根隔离）
const f_SNAPSHOT_KEY = `atb.viewstate:${i_PROJECT_ROOT}`;

// 种子：一条启用的定时任务（cron 取极少命中的时刻，用例内推进不会触发到期运行）。
// 任务空闲时 /api/cron-tasks 载荷在轮询间逐字稳定（无运行中 elapsedMs），
// 即 README「定时任务载荷逐字未变」的复现前提。
function f_seedOneTask(fs) {
  fs.writeFileSync(f_TASKS_FILE, JSON.stringify({
    version: 1,
    tasks: [{ id: 'ct-draft-1', name: '夜间全量测试', cron: '0 3 1 1 *', enabled: true, createdAt: f_T0, updatedAt: f_T0, lastHandledAt: null }],
  }));
}

// 打开派发（Codex）面板：写入会话快照后刷新页面——boot 经 applyViewSnapshot 恢复 view=runs +
// batchMode=codex，与「上次会话停在派发面板时按 Cmd+R 刷新」的真实恢复入口一致。
// 刷新会重置页面模块态（含计时替身），落定后立即重新接管定时器：主轮询只在手动推进时发生。
// 等待 #cxTimeout 可见 = 派发状态已拉回并渲染（打开时装载，发生在用户输入之前）。
async function f_openCodexPanel(f) {
  await f.page.evaluate((key) => sessionStorage.setItem(key, JSON.stringify({ v: 1, view: 'runs', batchMode: 'codex' })), f_SNAPSHOT_KEY);
  await f.page.reload();
  await f.environment.timers.i_setTimerMock(true);
  const input = f.page.locator('#cxTimeout');
  await input.waitFor({ state: 'visible', timeout: 10_000 });
  return input;
}

// 输入草稿并给输入节点打代号（重建即丢代号）——黑盒观测「整抽屉重建」的同口径手段：
// 与 README 界面展示（ui-demo.html 的 data-probe 观测）一致
async function f_typeDraft(input, value, probe) {
  await input.fill(value);
  await input.evaluate((el, mark) => { el.dataset.probe = mark; }, probe);
}

// 推进一拍轮询后直读输入框当前值（i_tickIntervals 已等本轮异步刷新结束，读值即时、无重试）
const f_valueOf = (input) => input.inputValue();

/**
 * 场景：派发面板打开后首轮主轮询拉回的定时任务载荷与界面已呈现内容一致（种子任务空闲、逐字稳定），
 * 用户在「单项时限」输入 33 且未点保存。
 * 输入：【文件】一条启用的空闲定时任务；【界面】会话快照恢复打开派发面板 → 填 33；【时钟】手动推进两拍轮询。
 * 预期：两拍轮询后输入框仍为 33，输入节点未被整抽屉重建（data-probe 代号保持）；第二拍（稳定态）继续保留。
 * 单号 BUG-20261205-002（EXPECT-01 正常流程）。
 * 当前红灯原因：首轮定时任务签名无基线（scripts/web/app.js cronTasksSig 初始空串），首个载荷必判
 * 「有变化」驱动 f_renderBatchDrawer 整抽屉重建，#cxTimeout 按已保存配置回填，期望 33 实际回到 60。 */
test('SC-01 打开派发面板后首轮轮询不清未保存草稿', async function test_SC_01_first_poll_keeps_dispatch_draft(t) {
  const f = await i_openBoard(t, { seed: f_seedOneTask });
  const input = await f_openCodexPanel(f);
  // 基线：面板按已保存配置回显（服务端默认单项时限 60，scripts/lib/dispatch-store.mjs）
  assert.equal(await f_valueOf(input), '60', '打开面板后应按已保存配置回显单项时限 60');
  // 真实入口操作：填 33，不点「保存配置」
  await f_typeDraft(input, '33', 'sc1');
  // 前置基线：此刻首轮定时任务轮询尚未发生（启动前导 poll 在需求页跑完，不拉该接口）
  assert.equal(f.requests('GET', '/api/cron-tasks').length, 0,
    '输入时首轮定时任务轮询不应已发生（若非 0 说明环境过慢、时序前提被破坏，先排查装配再判定）');
  // 推进首轮主轮询：定时任务载荷与已呈现内容逐字一致
  await f.environment.timers.i_tickIntervals();
  // 预期 1：草稿保留
  assert.equal(await f_valueOf(input), '33', '首轮轮询后未保存草稿应保留（当前缺陷：首轮签名无基线判变化，整抽屉重建回填已保存值 60）');
  // 预期 2：抽屉未整抽屉重建（输入节点保持原节点）
  assert.equal(await input.evaluate((el) => el.dataset.probe === 'sc1'), true,
    '首轮轮询不应整抽屉重建（#cxTimeout 应保持原输入节点）');
  // 推进第二拍（稳定态）：载荷仍未变，草稿继续保留
  await f.environment.timers.i_tickIntervals();
  assert.equal(await f_valueOf(input), '33', '后续轮询（载荷未变）草稿应继续保留');
});

/**
 * 场景：派发面板打开后定时任务接口拉取失败（服务 5xx），故障解除后下一轮恢复。
 * 输入：【文件】一条启用的空闲定时任务；【界面】会话快照恢复打开派发面板 → 填 33；
 * 【服务端】GET /api/cron-tasks 注入一次 503；【时钟】手动推进两拍轮询。
 * 预期：失败的一拍不清草稿、不重建；故障解除后的一拍（首次成功拉取）同样不清草稿、不补重建。
 * 单号 BUG-20261205-002（EXPECT-01 异常流程 / EXPECT-02）。
 * 当前红灯原因：失败载荷 {error:…} 的签名同样与初始空串必不等，首轮失败也判「有变化」整抽屉重建；
 * 恢复拍首次成功拉取亦复用同一首轮误判，再次重建。 */
test('SC-02 定时任务拉取失败与恢复均不清草稿', async function test_SC_02_failed_cron_poll_keeps_draft(t) {
  const f = await i_openBoard(t, { seed: f_seedOneTask });
  const input = await f_openCodexPanel(f);
  assert.equal(await f_valueOf(input), '60', '打开面板后应按已保存配置回显单项时限 60');
  await f_typeDraft(input, '33', 'sc2');
  assert.equal(f.requests('GET', '/api/cron-tasks').length, 0,
    '输入时首轮定时任务轮询不应已发生（若非 0 说明环境过慢、时序前提被破坏，先排查装配再判定）');
  // 注入一次传输层失败（请求经环境门面收到 503，业务代码路径与真实 5xx 一致）
  f.environment.http.injectFault({ method: 'GET', path: '/api/cron-tasks', status: 503, body: { error: '定时任务读取失败' }, once: true });
  // 失败的一拍
  await f.environment.timers.i_tickIntervals();
  assert.equal(await f_valueOf(input), '33', '拉取失败的一拍不清未保存草稿（当前缺陷：失败载荷签名与首轮空串必不等，整抽屉重建回填 60）');
  assert.equal(await input.evaluate((el) => el.dataset.probe === 'sc2'), true,
    '拉取失败不应整抽屉重建（#cxTimeout 应保持原输入节点）');
  // 恢复的一拍：故障已按 once 消费，本轮首次成功拉取
  await f.environment.timers.i_tickIntervals();
  assert.equal(await f_valueOf(input), '33', '故障恢复后草稿应保留');
  assert.equal(await input.evaluate((el) => el.dataset.probe === 'sc2'), true,
    '恢复后首次成功拉取不应补一次整抽屉重建（#cxTimeout 应保持原输入节点）');
});
