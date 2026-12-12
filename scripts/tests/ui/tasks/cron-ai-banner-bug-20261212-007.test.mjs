// BUG-20261212-007 AI 分析 / AI 开发页签「定时测试运行中」横幅黑盒用例（分析阶段红灯：功能未实现）。
// 人工口径：恢复这两个页签的横幅与「终止测试」按钮（延续 REQ-20261030-001 SPEC-07）；横幅数据随现有
// 轻量刷新取自 /api/batch/current 与 /api/refine/current 的响应，不新增定时任务接口请求
//（BUG-20261212-006 SC-06 / SC-07 的「定时任务接口零新增」不改）。
// 装配与 cron-run-trigger-req-20261030-001 同型：真实页面 + 生产前后端；npm 用户命令替身在命令边界
// 控制 lint 段即时通过、test:coverage 段挂起（gate 不退出，模拟长跑的定时测试）；服务端到期检查的时钟
// 经 node:module register hook 落在 lite-timer 门面；到期节奏经 ATB_CRON_TICK_MS 加速（只压缩等待）。
// 页面用真实时钟：停在任务模块时每 2 秒一拍轻量刷新。等待一律取「是否等到」的布尔值，由用例内断言判定。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入：仅 cron-tasks.mjs 的时间绑定落在 lite-timer 门面（进程级幂等注册，须先于服务端
// 动态导入链执行）。模块尚未创建时钩子静默不生效。
const f_CRON_MODULE = new URL('../../../lib/cron-tasks.mjs', import.meta.url).href;
const f_timerPrepend = `import { setTimeout, clearTimeout, setInterval, clearInterval, Date } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-timer.mjs'))};\n`;
register('data:text/javascript,' + encodeURIComponent(`
export async function load(url, context, next) {
  const result = await next(url, context);
  if (url === ${JSON.stringify(f_CRON_MODULE)}) return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });

// 到期节奏加速：真实时钟的 30 秒 tick 会拖垮用例预算；100ms 档只压缩等待、行为语义不变。
const f_originalTick = process.env.ATB_CRON_TICK_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_originalTick;
});
process.env.ATB_CRON_TICK_MS = '100';

const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_EPOCH = Date.parse('2026-11-25T10:00:30.000Z'); // 创建任务时刻 10:00:30（所在分钟不回溯触发）
const f_TAP_OK = ['TAP version 13', 'ok 1 - a', '# tests 1', '# pass 1', '# fail 0', ''].join('\n');
const f_TASK_NAME = '夜间全量测试';
const f_RUNS_TAB = 'button.view-tab[data-view="runs"]';
const f_REFINE_TAB = '#runsView [data-bmode="refine"]';
const f_DEVELOP_TAB = '#runsView [data-bmode="develop"]';
const f_CRON_TAB = '#runsView [data-bmode="cron"]';
const f_BANNER = '#runsView .cron-run-banner';
const f_ABORT_BTN = '#runsView .cron-run-banner #cronAbortTest';
const f_CRON_PATH = '/api/cron-tasks';
const f_WAIT_MS = 5_000;

// 纯读取：运行账本（runtime/cron/runs.json）里的运行记录；账本还没落盘时为空数组
function f_runs(f) {
  return f.environment.fs.exists(f_RUNS_FILE) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS_FILE)).runs : [];
}

// 纯读取：定时任务接口当前的 GET 请求数
function f_cronGets(f) {
  return f.requests('GET', f_CRON_PATH).length;
}

// npm 用户命令替身：lint 段即时通过；test:coverage 段写出一行 TAP 后挂起（不退出）等闸门释放——
// 模拟长跑的定时测试。命令边界替身，不替换业务逻辑。
function f_setupNpm(options) {
  options.fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } }));
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (argv[0] === 'run' && argv[1] === 'lint') {
        proc.emit('exit', 0, null);
        proc.emit('close', 0, null);
        return;
      }
      proc.stdout.write(f_TAP_OK);
      options.gate.push(proc);
    },
  });
}

// 纯操作：释放闸门，挂起的测试段以成功退出
function f_release(gate) {
  for (const proc of gate.splice(0)) { proc.emit('exit', 0, null); proc.emit('close', 0, null); }
}

// 纯操作：冻结服务端时钟，并让每条用例结束时撤销时钟遮罩
async function f_mockClock(t) {
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
}

// 纯等待：限时等账本里最新一轮运行进入指定状态，返回是否等到（不判定）
function f_waitRunStatus(f, status) {
  return expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: `等待运行进入 ${status}` }).toBe(status).then(() => true, () => false);
}

// 纯等待：限时等账本里出现一轮运行，返回是否等到（不判定）
function f_waitRunStarted(f) {
  return expect.poll(() => f_runs(f).length, { timeout: 15_000, message: '等待定时测试到点启动' }).toBeGreaterThanOrEqual(1).then(() => true, () => false);
}

// 纯等待：限时等横幅可见，返回是否等到（不判定）
function f_waitBannerShown(f) {
  return f.page.locator(f_BANNER).waitFor({ state: 'visible', timeout: f_WAIT_MS }).then(() => true, () => false);
}

// 纯等待：限时等横幅从页面移除，返回是否等到（不判定）
function f_waitBannerGone(f) {
  return f.page.locator(f_BANNER).waitFor({ state: 'detached', timeout: f_WAIT_MS }).then(() => true, () => false);
}

// 纯操作：创建每分钟触发的定时任务并推进到下一触发分钟（POST 公开接口，REQ-20261030-001 SPEC-03 契约）
async function f_createTaskAndReachDue(f) {
  const created = await f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { name: f_TASK_NAME, cron: '* * * * *', enabled: true });
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功（装配前提）：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
}

/**
 * 场景：定时测试运行中，从需求模块进入任务模块的「AI 分析」页签，面板顶部显示等待提示与终止入口。
 * 输入：【命令】npm 替身 test:coverage 段挂起；【时钟】推进到触发分钟；【界面】点顶栏「任务」、点「AI 分析」页签。
 * 预期：横幅出现，写明任务名与「等待定时测试结束」；「终止测试」按钮可见；停留期间定时任务接口请求数不变；
 *       AI 分析页签自己的接口 /api/refine/current 响应里带运行状态。
 * 单号：BUG-20261212-007（SC-01）。
 */
test('SC-01 运行中进入 AI 分析页签时显示定时测试等待提示', async function testRefineTabShowsBannerWhileCronRunning(t) {
  await f_mockClock(t);
  const gate = [];
  t.after(() => f_release(gate));
  const f = await i_openBoard(t, { setup({ fs }) { f_setupNpm({ fs, gate }); } });
  await f_createTaskAndReachDue(f);
  assert.equal(await f_waitRunStarted(f), true, '装配前提：定时测试应已到点启动');
  assert.equal(f_runs(f)[0].status, 'running', '装配前提：运行应处于 running');

  // 输入：运行期间进入任务模块的「AI 分析」页签
  const cronBefore = f_cronGets(f);
  await f.page.locator(f_RUNS_TAB).click();
  await f.page.locator(f_REFINE_TAB).click();
  const shown = await f_waitBannerShown(f);

  // 预期 1：横幅出现并写明等待
  assert.equal(shown, true, '定时测试运行中进入 AI 分析页签应显示「定时测试运行中」横幅');
  const banner = f.page.locator(f_BANNER);
  await expect(banner, '横幅应写明运行中的任务名').toContainText(f_TASK_NAME);
  await expect(banner, '横幅应写明等待定时测试结束').toContainText('等待定时测试结束');
  await expect(f.page.locator(f_ABORT_BTN), '横幅应提供「终止测试」按钮').toBeVisible();
  // 预期 2：横幅数据不靠新增定时任务接口请求
  assert.equal(f_cronGets(f), cronBefore, '停在 AI 分析页签期间不应新增定时任务接口请求');
  // 预期 3：AI 分析页签自己的接口响应携带定时测试运行状态
  const res = await f.environment.http.request('GET', `/api/refine/current?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  assert.equal(res.json?.cronRun?.status, 'running', `/api/refine/current 响应的 cronRun 应为运行中：${JSON.stringify(res.json ?? res.text ?? '').slice(0, 200)}`);
  assert.equal(res.json?.cronRun?.taskName, f_TASK_NAME, '/api/refine/current 响应的 cronRun 应写明任务名');
});

/**
 * 场景：定时测试运行中，切到任务模块的「AI 开发」页签，面板顶部同样显示等待提示与终止入口。
 * 输入：【命令】npm 替身 test:coverage 段挂起；【时钟】推进到触发分钟；【界面】点顶栏「任务」、点「AI 开发」页签。
 * 预期：横幅出现；「终止测试」按钮可见；停留期间定时任务接口请求数不变；
 *       AI 开发页签自己的接口 /api/batch/current 响应里带运行状态。
 * 单号：BUG-20261212-007（SC-02）。
 */
test('SC-02 运行中进入 AI 开发页签时显示定时测试等待提示', async function testDevelopTabShowsBannerWhileCronRunning(t) {
  await f_mockClock(t);
  const gate = [];
  t.after(() => f_release(gate));
  const f = await i_openBoard(t, { setup({ fs }) { f_setupNpm({ fs, gate }); } });
  await f_createTaskAndReachDue(f);
  assert.equal(await f_waitRunStarted(f), true, '装配前提：定时测试应已到点启动');

  // 输入：运行期间进入任务模块的「AI 开发」页签
  const cronBefore = f_cronGets(f);
  await f.page.locator(f_RUNS_TAB).click();
  await f.page.locator(f_DEVELOP_TAB).click();
  const shown = await f_waitBannerShown(f);

  // 预期 1：横幅出现并带终止入口
  assert.equal(shown, true, '定时测试运行中进入 AI 开发页签应显示「定时测试运行中」横幅');
  await expect(f.page.locator(f_BANNER), '横幅应写明等待定时测试结束').toContainText('等待定时测试结束');
  await expect(f.page.locator(f_ABORT_BTN), '横幅应提供「终止测试」按钮').toBeVisible();
  // 预期 2：横幅数据不靠新增定时任务接口请求
  assert.equal(f_cronGets(f), cronBefore, '停在 AI 开发页签期间不应新增定时任务接口请求');
  // 预期 3：AI 开发页签自己的接口响应携带定时测试运行状态
  const res = await f.environment.http.request('GET', `/api/batch/current?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  assert.equal(res.json?.cronRun?.status, 'running', `/api/batch/current 响应的 cronRun 应为运行中：${JSON.stringify(res.json ?? res.text ?? '').slice(0, 200)}`);
  assert.equal(res.json?.cronRun?.taskName, f_TASK_NAME, '/api/batch/current 响应的 cronRun 应写明任务名');
});

/**
 * 场景：用户先停在「AI 分析」页签不动，定时测试到点开始运行，横幅随后自动出现。
 * 输入：【界面】定时测试到点前进入任务模块「AI 分析」页签；【时钟】停留期间推进到触发分钟；【命令】测试段挂起。
 * 预期：运行开始前没有横幅；运行开始后不做任何操作，横幅在轻量刷新内出现。
 * 单号：BUG-20261212-007（SC-03）。
 */
test('SC-03 停留在 AI 分析页签期间定时测试开始时横幅自动出现', async function testBannerAppearsWhenCronStartsWhileStaying(t) {
  await f_mockClock(t);
  const gate = [];
  t.after(() => f_release(gate));
  const f = await i_openBoard(t, { setup({ fs }) { f_setupNpm({ fs, gate }); } });
  const created = await f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { name: f_TASK_NAME, cron: '* * * * *', enabled: true });
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功（装配前提）：HTTP ${created.status}`);

  // 输入：到点前停在「AI 分析」页签
  await f.page.locator(f_RUNS_TAB).click();
  await f.page.locator(f_REFINE_TAB).click();
  assert.equal(f_runs(f).length, 0, '基线：到点前没有定时测试运行');
  assert.equal(await f.page.locator(f_BANNER).count(), 0, '基线：没有运行时不应显示横幅');

  // 输入：不做任何页面操作，定时测试到点开始
  await liteTimer.t_advanceMs(61_000);
  assert.equal(await f_waitRunStarted(f), true, '装配前提：定时测试应已到点启动');
  const shown = await f_waitBannerShown(f);

  // 预期：停在 AI 分析页签不动，运行开始后横幅自动出现
  assert.equal(shown, true, '停留在 AI 分析页签期间定时测试开始，横幅应随轻量刷新自动出现');
  await expect(f.page.locator(f_BANNER), '自动出现的横幅应写明运行中的任务名').toContainText(f_TASK_NAME);
});

/**
 * 场景：停在「AI 分析」页签不动，定时测试跑完，横幅自动消失。
 * 输入：【界面】运行中停在「AI 分析」页签并看到横幅；【命令】释放闸门让测试段成功退出。
 * 预期：账本记 ok；横幅移除、「终止测试」入口消失；全程不切页签，定时任务接口请求数不变。
 * 单号：BUG-20261212-007（SC-04）。
 */
test('SC-04 停留在 AI 分析页签期间定时测试结束后横幅自动消失', async function testBannerClearsWhenCronEndsWhileStaying(t) {
  await f_mockClock(t);
  const gate = [];
  const f = await i_openBoard(t, { setup({ fs }) { f_setupNpm({ fs, gate }); } });
  await f_createTaskAndReachDue(f);
  assert.equal(await f_waitRunStarted(f), true, '装配前提：定时测试应已到点启动');
  await f.page.locator(f_RUNS_TAB).click();
  await f.page.locator(f_REFINE_TAB).click();
  assert.equal(await f_waitBannerShown(f), true, '前提：运行期间 AI 分析页签应显示横幅（SC-01）');
  const cronBefore = f_cronGets(f);

  // 输入：不切页签，释放闸门让定时测试跑完
  f_release(gate);
  assert.equal(await f_waitRunStatus(f, 'ok'), true, '释放后运行应正常完成并记 ok');
  const gone = await f_waitBannerGone(f);

  // 预期 1：横幅与终止入口随运行结束消失
  assert.equal(gone, true, '运行结束后横幅应随轻量刷新自动消失');
  assert.equal(await f.page.locator(f_ABORT_BTN).count(), 0, '运行结束后不应残留「终止测试」入口');
  // 预期 2：横幅的消失不靠请求定时任务接口
  assert.equal(f_cronGets(f), cronBefore, '停在 AI 分析页签期间不应新增定时任务接口请求');
});

/**
 * 场景：先停在「定时任务」页签看到运行中，再切到「AI 开发」页签；运行结束后不切页签，横幅应消失。
 * 输入：【界面】运行中进入「定时任务」页签，再点「AI 开发」页签；【命令】释放闸门让测试段成功退出。
 * 预期：AI 开发页签显示横幅；运行结束后横幅移除、终止入口消失；离开「定时任务」页签后定时任务接口请求数不再增加。
 * 单号：BUG-20261212-007（SC-05，人工 q4 答复「本单修」的过期横幅通道）。
 */
test('SC-05 从定时任务页签切到 AI 开发页签后运行结束横幅会消失', async function testStaleBannerFromCronTabClearsAfterRunEnds(t) {
  await f_mockClock(t);
  const gate = [];
  t.after(() => f_release(gate));
  const f = await i_openBoard(t, { setup({ fs }) { f_setupNpm({ fs, gate }); } });
  await f_createTaskAndReachDue(f);
  assert.equal(await f_waitRunStarted(f), true, '装配前提：定时测试应已到点启动');

  // 输入：先在「定时任务」页签看到运行中，再切到「AI 开发」
  await f.page.locator(f_RUNS_TAB).click();
  await f.page.locator(f_CRON_TAB).click();
  await expect(f.page.getByText('运行中').first(), '装配前提：定时任务页签应显示运行中').toBeVisible({ timeout: 15_000 });
  await f.page.locator(f_DEVELOP_TAB).click();
  assert.equal(await f_waitBannerShown(f), true, '从定时任务页签切到 AI 开发页签，运行中应显示横幅');
  const cronBefore = f_cronGets(f);

  // 输入：停在「AI 开发」页签不动，释放闸门让定时测试跑完
  f_release(gate);
  assert.equal(await f_waitRunStatus(f, 'ok'), true, '释放后运行应正常完成并记 ok');
  const gone = await f_waitBannerGone(f);

  // 预期 1：运行结束后过期的「运行中」横幅随轻量刷新消失
  assert.equal(gone, true, '从定时任务页签切入 AI 开发页签后，运行结束横幅应自动消失（不得显示过期的运行中）');
  assert.equal(await f.page.locator(f_ABORT_BTN).count(), 0, '运行结束后不应残留「终止测试」入口');
  // 预期 2：横幅的消失不靠请求定时任务接口
  assert.equal(f_cronGets(f), cronBefore, '离开定时任务页签后不应再请求定时任务接口');
});

/**
 * 场景：在 AI 分析页签的横幅上点「终止测试」并确认，本次运行记为已人工终止，横幅消失。
 * 输入：【界面】运行中停在「AI 分析」页签，点横幅上的「终止测试」，在确认对话框点「终止」。
 * 预期：弹出二次确认；账本记 aborted 且留「已人工终止」；横幅移除、终止入口消失。
 * 单号：BUG-20261212-007（SC-06）。
 */
test('SC-06 在 AI 分析页签横幅终止测试后横幅消失', async function testAbortFromBannerClearsIt(t) {
  await f_mockClock(t);
  const gate = [];
  t.after(() => f_release(gate));
  const f = await i_openBoard(t, { setup({ fs }) { f_setupNpm({ fs, gate }); } });
  await f_createTaskAndReachDue(f);
  assert.equal(await f_waitRunStarted(f), true, '装配前提：定时测试应已到点启动');
  await f.page.locator(f_RUNS_TAB).click();
  await f.page.locator(f_REFINE_TAB).click();
  assert.equal(await f_waitBannerShown(f), true, '前提：运行期间 AI 分析页签应显示横幅（SC-01）');

  // 输入：点横幅上的「终止测试」，在对话框里确认
  await f.page.locator(f_ABORT_BTN).click();
  const dialog = f.page.getByRole('dialog');
  await expect(dialog, '点「终止测试」应弹出二次确认').toBeVisible();
  await dialog.getByRole('button', { name: '终止', exact: true }).click();
  assert.equal(await f_waitRunStatus(f, 'aborted'), true, '确认终止后账本应落 aborted 终态');
  const gone = await f_waitBannerGone(f);

  // 预期 1：终止留痕
  const run = f_runs(f)[0];
  assert.match(JSON.stringify(run), /已人工终止/, `账本应留「已人工终止」标注：${JSON.stringify(run).slice(0, 300)}`);
  // 预期 2：横幅与终止入口消失
  assert.equal(gone, true, '终止后横幅应消失');
  assert.equal(await f.page.locator(f_ABORT_BTN).count(), 0, '终止后不应残留「终止测试」入口');
});

/**
 * 场景：停在「AI 分析」页签时当前轮接口读取失败，横幅保留上一次的内容；接口恢复、运行结束后横幅消失。
 * 输入：【故障】/api/refine/current 返回 500（响应层注入）；【界面】停在 AI 分析页签；随后撤销故障并释放闸门。
 * 预期：失败按既有方式在面板内提示（warn notice 含失败原因，不经 toast），期间横幅仍可见且只有一条、
 *       仍写明等待；接口恢复且运行结束后横幅移除。
 * 单号：BUG-20261212-007（SC-07）。
 */
test('SC-07 当前轮接口读取失败期间横幅保留并在恢复后更新', async function testBannerSurvivesCurrentApiFailureThenRecovers(t) {
  await f_mockClock(t);
  const gate = [];
  t.after(() => f_release(gate));
  const f = await i_openBoard(t, { setup({ fs }) { f_setupNpm({ fs, gate }); } });
  await f_createTaskAndReachDue(f);
  assert.equal(await f_waitRunStarted(f), true, '装配前提：定时测试应已到点启动');
  await f.page.locator(f_RUNS_TAB).click();
  await f.page.locator(f_REFINE_TAB).click();
  assert.equal(await f_waitBannerShown(f), true, '前提：运行期间 AI 分析页签应显示横幅（SC-01）');

  // 输入：停在 AI 分析页签，当前轮接口读取失败
  const f_REJECTED = '当前轮读取失败（注入）';
  const remove = f.environment.http.injectFault({ method: 'GET', path: '/api/refine/current', status: 500, body: { error: f_REJECTED } });
  // 完成点＝面板按既有方式提示失败（REQ-20261201-012 SC-38 口径：面板内 warn notice「读取失败：原因」，
  // 不经 toast；BUG-20261212-006 注释与 README EXPECT-04「按既有方式提示」同此义）。等含注入原因的
  // 面板 notice 出现，等到了才说明失败确已呈现，再核对横幅保留。
  const failedShown = await f.page.locator('#runsView .notice.warn').filter({ hasText: f_REJECTED }).first().waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false);
  remove();
  assert.equal(failedShown, true, '装配前提：注入的读取失败应按既有方式在面板内提示（失败确已发生）');

  // 预期 1：读取失败期间横幅保留上一次的内容，不消失也不重复
  assert.equal(await f.page.locator(f_BANNER).count(), 1, '当前轮接口读取失败时横幅应保留上一次的内容（恰好一条）');
  await expect(f.page.locator(f_BANNER), '读取失败期间横幅仍写明等待定时测试结束').toContainText('等待定时测试结束');

  // 输入：接口已恢复，释放闸门让定时测试跑完
  f_release(gate);
  assert.equal(await f_waitRunStatus(f, 'ok'), true, '释放后运行应正常完成并记 ok');
  const gone = await f_waitBannerGone(f);

  // 预期 2：恢复后横幅随运行结束移除
  assert.equal(gone, true, '接口恢复且运行结束后横幅应自动消失');
  assert.equal(await f.page.locator(f_ABORT_BTN).count(), 0, '运行结束后不应残留「终止测试」入口');
});
