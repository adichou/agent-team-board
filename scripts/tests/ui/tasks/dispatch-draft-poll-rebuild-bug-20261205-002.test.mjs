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

// =====================================================================================
// QA 补充用例（AI 测试轮，BUG-20261205-002）：对照 README EXPECT-01～04 补漏，并对 SC-01 / SC-02
// 做路径分支头脑风暴（焦点、多字段、空载荷、连续失败、请求挂起、真实变化、cron 页签分区别名与交互重绑、
// cron 页签表单草稿）。只增用例，不改上方既有用例。

// QA：无种子（空任务列表）——/api/cron-tasks 首轮载荷 tasks 为空数组，仍是「到达但与界面无真实关系」的数据
function f_seedNoTask() {}

// QA：打开定时任务页签（任务页页签行 → 「定时任务」，与 cron-tasks-ui 用例同一入口），等「新建定时任务」入口出现
async function f_openCronPanel(f) {
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  const cronTab = f.page.locator('#runsView [data-bmode="cron"]');
  await cronTab.waitFor({ state: 'visible', timeout: 10_000 });
  await f.environment.timers.i_setTimerMock(true);
  await cronTab.click();
  const create = f.page.locator('#cronCreate');
  await create.waitFor({ state: 'visible', timeout: 10_000 });
  return create;
}

// QA：等待账本出现指定方法与路径的请求记录（请求已抵达服务端；按条件落定——每轮事件循环复查，
// 不按睡眠时长推断结果；5 秒仍未出现即断言失败）
async function f_waitLedger(f, method, pathname) {
  const deadline = Date.now() + 5_000;
  while (!f.requests(method, pathname).length) {
    if (Date.now() > deadline) assert.fail(`账本应出现 ${method} ${pathname} 请求记录`);
    await new Promise((resolve) => setImmediate(resolve));
  }
  return f.requests(method, pathname)[0];
}


// QA：当前焦点是否落在指定 id 的控件上（用户可见事实：输入焦点不丢）
const f_focusedId = (page) => page.evaluate(() => document.activeElement?.id ?? null);

// QA：派发抽屉内与定时任务相关的失败提示条数（派发面板不应出现错误刷屏）
const f_cronErrorNotices = (page) => page.locator('#batchDrawer .notice.warn', { hasText: '定时任务读取失败' }).count();

/**
 * 场景：用户正在「单项时限」里逐键输入（键盘真实输入、焦点在输入框上），此时首轮主轮询到达。
 * 输入：【文件】一条启用的空闲定时任务；【界面】打开派发面板 → 选中输入框逐键输入 33 不保存；
 * 【时钟】手动推进一拍轮询。
 * 预期：输入框值 33、输入节点未被替换、焦点仍在 #cxTimeout 上（README EXPECT-01「抽屉未重建（输入焦点不丢）」）。
 * 单号 BUG-20261205-002（EXPECT-01 焦点面）。 */
test('SC-03 首轮轮询不丢输入焦点', async function test_SC_03_first_poll_keeps_focus(t) {
  const f = await i_openBoard(t, { seed: f_seedOneTask });
  const input = await f_openCodexPanel(f);
  await input.evaluate((el) => { el.focus(); el.select(); });
  await f.page.keyboard.type('33');
  await input.evaluate((el) => { el.dataset.probe = 'sc3'; });
  assert.equal(await f_valueOf(input), '33', '逐键输入后输入框应显示 33');
  assert.equal(await f_focusedId(f.page), 'cxTimeout', '输入时焦点应在单项时限输入框');
  assert.equal(f.requests('GET', '/api/cron-tasks').length, 0, '输入时首轮定时任务轮询不应已发生');
  await f.environment.timers.i_tickIntervals();
  assert.equal(await f_valueOf(input), '33', '首轮轮询后逐键输入的草稿应保留');
  assert.equal(await input.evaluate((el) => el.dataset.probe === 'sc3'), true, '首轮轮询不应整抽屉重建');
  assert.equal(await f_focusedId(f.page), 'cxTimeout', '首轮轮询后焦点应仍在单项时限输入框（不丢焦点）');
});

/**
 * 场景：派发面板「运行配置」区多个控件同时有未保存修改（CLI 路径、网络重试、重启后自动继续），首轮轮询到达。
 * 输入：【文件】一条启用的空闲定时任务；【界面】改时限 33、CLI 路径、重试 3、勾选「重启后自动继续」，都不保存；
 * 【时钟】手动推进两拍轮询。
 * 预期：每个控件的草稿值与勾选状态都保留，节点未被替换（README 影响面：时限 / 路径 / 重试次数都无草稿暂存）。
 * 单号 BUG-20261205-002（EXPECT-01 多字段面）。 */
test('SC-04 首轮轮询保留运行配置区全部未保存草稿', async function test_SC_04_first_poll_keeps_all_config_drafts(t) {
  const f = await i_openBoard(t, { seed: f_seedOneTask });
  const timeout = await f_openCodexPanel(f);
  const cliPath = f.page.locator('#cxCliPath');
  const retries = f.page.locator('#cxRetries');
  const resume = f.page.locator('#cxResumeRestart');
  await timeout.fill('33');
  await cliPath.fill('/mock/codex-cli');
  await retries.fill('3');
  await resume.check();
  for (const [locator, mark] of [[timeout, 'a'], [cliPath, 'b'], [retries, 'c'], [resume, 'd']]) {
    await locator.evaluate((el, m) => { el.dataset.probe = m; }, mark);
  }
  assert.equal(f.requests('GET', '/api/cron-tasks').length, 0, '输入时首轮定时任务轮询不应已发生');
  await f.environment.timers.i_tickIntervals();
  await f.environment.timers.i_tickIntervals();
  assert.equal(await f_valueOf(timeout), '33', '两拍轮询后单项时限草稿应保留');
  assert.equal(await f_valueOf(cliPath), '/mock/codex-cli', '两拍轮询后 CLI 路径草稿应保留');
  assert.equal(await f_valueOf(retries), '3', '两拍轮询后网络重试次数草稿应保留');
  assert.equal(await resume.isChecked(), true, '两拍轮询后「重启后自动继续」草稿勾选应保留');
  for (const [locator, name] of [[timeout, '单项时限'], [cliPath, 'CLI 路径'], [retries, '网络重试'], [resume, '重启后自动继续']]) {
    assert.equal(await locator.evaluate((el) => el.dataset.probe !== undefined), true, `${name}控件不应被整抽屉重建替换`);
  }
});

/**
 * 场景：项目没有任何定时任务（空值边界），首轮 /api/cron-tasks 载荷 tasks 为空数组；用户已输入草稿。
 * 输入：【文件】不种定时任务；【界面】打开派发面板 → 填 33 不保存；【时钟】手动推进两拍轮询。
 * 预期：空任务列表的首轮到达同样只算「数据到达」，不整抽屉重建，草稿保留。
 * 单号 BUG-20261205-002（EXPECT-01 空载荷边界）。 */
test('SC-05 无定时任务时首轮轮询不清草稿', async function test_SC_05_empty_tasks_first_poll_keeps_draft(t) {
  const f = await i_openBoard(t, { seed: f_seedNoTask });
  const input = await f_openCodexPanel(f);
  await f_typeDraft(input, '33', 'sc5');
  assert.equal(f.requests('GET', '/api/cron-tasks').length, 0, '输入时首轮定时任务轮询不应已发生');
  await f.environment.timers.i_tickIntervals();
  assert.equal(await f_valueOf(input), '33', '空任务列表首轮到达后草稿应保留');
  assert.equal(await input.evaluate((el) => el.dataset.probe === 'sc5'), true, '空任务列表首轮到达不应整抽屉重建');
  await f.environment.timers.i_tickIntervals();
  assert.equal(await f_valueOf(input), '33', '稳定态轮询草稿应继续保留');
});

/**
 * 场景：定时任务接口连续两拍失败后恢复（持续性故障，不是只失败一次）；派发面板不得出现错误刷屏。
 * 输入：【文件】一条启用的空闲定时任务；【界面】打开派发面板 → 填 33 不保存；
 * 【服务端】GET /api/cron-tasks 持续注入 503（两拍后解除）；【时钟】手动推进三拍轮询。
 * 预期：两拍失败期间与恢复拍草稿都在、节点不换；派发面板内始终不出现「定时任务读取失败」提示（EXPECT-02：失败提示只在定时任务分区）。
 * 单号 BUG-20261205-002（EXPECT-02 连续失败面）。 */
test('SC-06 定时任务连续两拍失败后恢复均不清草稿且派发面板无错误提示', async function test_SC_06_repeated_failures_keep_draft(t) {
  const f = await i_openBoard(t, { seed: f_seedOneTask });
  const input = await f_openCodexPanel(f);
  await f_typeDraft(input, '33', 'sc6');
  assert.equal(f.requests('GET', '/api/cron-tasks').length, 0, '输入时首轮定时任务轮询不应已发生');
  const errorsBefore = await f_cronErrorNotices(f.page);
  const removeFault = f.environment.http.injectFault({ method: 'GET', path: '/api/cron-tasks', status: 503, body: { error: '定时任务读取失败' } });
  t.after(removeFault);
  try {
    // 失败第一拍
    await f.environment.timers.i_tickIntervals();
    assert.equal(await f_valueOf(input), '33', '连续失败第一拍草稿应保留');
    assert.equal(await input.evaluate((el) => el.dataset.probe === 'sc6'), true, '连续失败第一拍不应整抽屉重建');
    // 失败第二拍（错误签名与第一拍相同，走「签名未变」分支）
    await f.environment.timers.i_tickIntervals();
    assert.equal(await f_valueOf(input), '33', '连续失败第二拍草稿应保留');
    assert.equal(await input.evaluate((el) => el.dataset.probe === 'sc6'), true, '连续失败第二拍不应整抽屉重建');
  } finally {
    removeFault();
  }
  // 恢复拍
  await f.environment.timers.i_tickIntervals();
  assert.equal(await f_valueOf(input), '33', '持续故障解除后的恢复拍草稿应保留');
  assert.equal(await input.evaluate((el) => el.dataset.probe === 'sc6'), true, '恢复拍不应补一次整抽屉重建');
  assert.equal(await f_cronErrorNotices(f.page), errorsBefore, '派发面板不应出现定时任务失败提示（失败提示只归定时任务分区）');
});

/**
 * 场景：首轮定时任务请求发出后迟迟不返回（慢响应 / 挂起），用户已有草稿；请求随后放行成功。
 * 输入：【文件】一条启用的空闲定时任务；【界面】打开派发面板 → 填 33 不保存；
 * 【网络】GET /api/cron-tasks 经环境 http 门面挂起（放行后继续真实处理）；【时钟】推进一拍，先观察挂起中，再放行。
 * 预期：挂起期间草稿在、节点不换、界面可继续操作；放行后首次成功到达不重建、不清草稿。
 * 单号 BUG-20261205-002（EXPECT-01 / EXPECT-02 慢响应面）。 */
test('SC-07 首轮定时任务请求挂起时不清草稿', async function test_SC_07_hung_first_poll_keeps_draft(t) {
  const f = await i_openBoard(t, { seed: f_seedOneTask });
  const input = await f_openCodexPanel(f);
  await f_typeDraft(input, '33', 'sc7');
  assert.equal(f.requests('GET', '/api/cron-tasks').length, 0, '输入时首轮定时任务轮询不应已发生');
  let release = () => {};
  const gate = new Promise((resolve) => { release = resolve; });
  const removeFault = f.environment.http.injectFault({ method: 'GET', path: '/api/cron-tasks', wait: gate, once: true });
  t.after(() => { release(); removeFault(); });
  // 发起一拍但不等它结束（本轮刷新会卡在挂起的请求上）
  await f.page.evaluate(() => {
    window.__atbQaTick = import('litenvi-node/lite-browser-timer.mjs').then(({ default: timer }) => timer.t_tickIntervals());
  });
  const held = await f_waitLedger(f, 'GET', '/api/cron-tasks');
  assert.equal(held.finished, false, '时序前提：放行前首轮定时任务请求应确实被闸门挂起（账本记录未完成）');
  assert.equal(await f_valueOf(input), '33', '请求挂起期间草稿应保留');
  assert.equal(await input.evaluate((el) => el.dataset.probe === 'sc7'), true, '请求挂起期间不应整抽屉重建');
  release();
  await f.page.evaluate(() => window.__atbQaTick);
  assert.equal(f.requests('GET', '/api/cron-tasks')[0].finished, true, '放行后挂起的请求应完成');
  assert.equal(f.requests('GET', '/api/cron-tasks')[0].status, 200, '放行后首轮定时任务请求应成功返回（首次成功到达）');
  assert.equal(await f_valueOf(input), '33', '挂起请求放行后草稿应保留');
  assert.equal(await input.evaluate((el) => el.dataset.probe === 'sc7'), true, '挂起请求放行后不应整抽屉重建');
});

/**
 * 场景：首轮之后定时任务数据发生真实变化（别的入口把任务停用），此时派发面板有未保存草稿。
 * 输入：【文件】一条启用的空闲定时任务；【界面】打开派发面板 → 填 33 不保存 → 推进首轮；
 * 【接口】经真实接口 PUT /api/cron-tasks/:id 把任务停用；【时钟】再推进一拍。
 * 预期：真实变化只更新消费区域，派发面板草稿保留、节点不换（EXPECT-01 与 EXPECT-03 同时成立）。
 * 单号 BUG-20261205-002（EXPECT-03 真实变化不波及派发面板）。 */
test('SC-08 定时任务真实变化时派发面板草稿仍保留', async function test_SC_08_real_cron_change_keeps_dispatch_draft(t) {
  const f = await i_openBoard(t, { seed: f_seedOneTask });
  const input = await f_openCodexPanel(f);
  await f_typeDraft(input, '33', 'sc8');
  await f.environment.timers.i_tickIntervals();
  assert.equal(await f_valueOf(input), '33', '首轮轮询后草稿应保留');
  const res = await f.environment.http.request('PUT', '/api/cron-tasks/ct-draft-1', { enabled: false });
  assert.equal(res.status, 200, `停用定时任务的真实接口应成功（实际 ${res.status}：${JSON.stringify(res.json)}）`);
  await f.environment.timers.i_tickIntervals();
  assert.equal(await f_valueOf(input), '33', '定时任务真实变化的一拍派发面板草稿应保留');
  assert.equal(await input.evaluate((el) => el.dataset.probe === 'sc8'), true, '定时任务真实变化不应整抽屉重建派发面板');
});

/**
 * 场景：停在定时任务页签时首轮定时任务数据到达——数据要显示出来，但只重绘定时任务分区；
 * 分区重绘后其中的「启停」开关必须仍可点（事件重绑），点了要真的改任务状态。
 * 输入：【文件】一条启用的空闲定时任务；【界面】点「任务」→「定时任务」页签 → 推进首轮 → 点任务的启停开关；
 * 【时钟】再推进一拍。
 * 预期：首轮后任务名出现在分区里；页签行节点未被替换（抽屉未整建）；点开关后发出真实 PUT 请求，下一拍开关变为关。
 * 单号 BUG-20261205-002（EXPECT-03 定时任务页签首次到达 + 分区交互不失效）。 */
test('SC-09 定时任务页签首轮到达只重绘分区且启停开关仍可用', async function test_SC_09_cron_tab_region_rerender_keeps_controls(t) {
  const f = await i_openBoard(t, { seed: f_seedOneTask });
  await f_openCronPanel(f);
  const tabButton = f.page.locator('#runsView [data-bmode="cron"]');
  await tabButton.evaluate((el) => { el.dataset.probe = 'tab'; });
  assert.equal(f.requests('GET', '/api/cron-tasks').length, 0, '打开定时任务页签时首轮轮询不应已发生');
  await f.environment.timers.i_tickIntervals();
  assert.equal(await f.page.locator('#runsView .cron-task-name', { hasText: '夜间全量测试' }).count(), 1,
    '首轮到达后定时任务分区的任务列表应显示种子任务');
  assert.equal(await tabButton.evaluate((el) => el.dataset.probe === 'tab'), true, '首轮到达不应整抽屉重建（页签行节点应保持）');
  const toggle = f.page.locator('#runsView [data-cron-toggle="ct-draft-1"]');
  assert.equal(await toggle.getAttribute('aria-checked'), 'true', '分区重绘后种子任务开关应为开');
  await toggle.click();
  await f_waitLedger(f, 'PUT', '/api/cron-tasks/ct-draft-1');
  assert.equal(f.requests('PUT', '/api/cron-tasks/ct-draft-1').length, 1, '点击分区重绘后的启停开关应发出真实停用请求');
  await f.page.waitForFunction(() => document.querySelector('#runsView [data-cron-toggle="ct-draft-1"]')?.getAttribute('aria-checked') === 'false',
    null, { timeout: 5_000 });
  const stored = JSON.parse(f.environment.fs.readTextFile(f_TASKS_FILE));
  assert.equal(stored.tasks[0].enabled, false, '点击开关应真实写入定时任务配置文件');
});

/**
 * 场景：停在定时任务页签，用户点「新建定时任务」并已输入任务名称（未保存），此时一轮轮询拉取失败。
 * 输入：【文件】一条启用的空闲定时任务；【界面】打开定时任务页签 → 推进首轮 → 点「新建定时任务」→ 任务名称输入「草稿任务」不保存；
 * 【服务端】GET /api/cron-tasks 注入一次 503；【时钟】推进一拍。
 * 预期：失败拍后新建表单仍在、任务名称仍是「草稿任务」，分区里出现失败提示（EXPECT-02「不得清草稿」在定时任务页签的面）。
 * 单号 BUG-20261205-002（EXPECT-02 定时任务页签表单草稿面）。 */
test('SC-10 定时任务页签新建表单草稿不因拉取失败被清空', async function test_SC_10_cron_form_draft_survives_failed_poll(t) {
  const f = await i_openBoard(t, { seed: f_seedOneTask });
  await f_openCronPanel(f);
  await f.environment.timers.i_tickIntervals();
  await f.page.locator('#cronCreate').click();
  const name = f.page.locator('#cronFormName');
  await name.waitFor({ state: 'visible', timeout: 5_000 });
  await name.fill('草稿任务');
  f.environment.http.injectFault({ method: 'GET', path: '/api/cron-tasks', status: 503, body: { error: '定时任务读取失败' }, once: true });
  await f.environment.timers.i_tickIntervals();
  assert.equal(await f.page.locator('#runsView .notice.warn', { hasText: '定时任务读取失败' }).count(), 1,
    '失败拍应在定时任务分区呈现失败提示（同时证明故障注入已触达）');
  assert.equal(await name.count(), 1, '拉取失败的一拍不应关闭正在填写的新建表单');
  assert.equal(await f_valueOf(name), '草稿任务', '拉取失败的一拍不应清空新建表单里未保存的任务名称');
});
