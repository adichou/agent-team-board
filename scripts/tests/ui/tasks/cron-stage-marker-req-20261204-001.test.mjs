// REQ-20261204-001 定时测试运行进度（全量测试阶段的起点判定）：浏览器黑盒用例（lite 链：真实页面
// + 生产前后端）。环境边界经 litenvi-node：npm 用户命令替身以闸门挂起并分段交付输出（命令边界，
// 不替换调度、执行、落账逻辑）；时钟边界经 node:module register hook 向 scripts/lib/cron-tasks.mjs
// 注入 lite-timer 遮蔽绑定（与 cron-run-trigger 同型装配）。页面周期定时由预装暂停的页面时钟
// 驱动（REQ-20261208-006），经 i_runPollCycle 推进并等刷新落定。
// 覆盖面：npm 不打印脚本标题行时以 TAP 起始行判定全量测试开始（SPEC-10）、输出里没有任何起点
// 标志时耗时记为未记录（SPEC-10）。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_openBoard, i_runPollCycle } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（仅 cron-tasks.mjs；模块尚未创建时钩子静默不生效，红灯不受影响）
const f_CRON_MODULE = new URL('../../../lib/cron-tasks.mjs', import.meta.url).href;
const f_timerPrepend = `import { setTimeout, clearTimeout, setInterval, clearInterval, Date } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-timer.mjs'))};\n`;
register('data:text/javascript,' + encodeURIComponent(`
export async function load(url, context, next) {
  const result = await next(url, context);
  if (url === ${JSON.stringify(f_CRON_MODULE)}) return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_TASK_NAME = '每天自动化测试';
const f_T0 = '2026-12-04T09:30:05.000Z'; // 本轮运行开始的虚拟时刻
const f_AT = (ms) => new Date(Date.parse(f_T0) + ms).toISOString();
const f_TAP_REST = ['ok 1 - a', '# tests 1', '# pass 1', '# fail 0', ''].join('\n');
// 没有 npm 脚本标题行、也没有 TAP 起始行的成功输出（非 TAP 测试运行器的形态）
const f_PLAIN_OK = 'Start running tests\n1 passing\nDone\n';

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);
// 本轮运行某个阶段的账本记录（stages.<阶段>）；没有记录时为 null
const f_stage = (f, stage) => f_runs(f)[0]?.stages?.[stage] ?? null;

// 读定位钩子的文字（空白归一）；钩子不存在返回 null，由用例断言——读取处不等待、不判定
async function f_text(locator) {
  if (await locator.count() !== 1) return null;
  return (await locator.textContent()).replace(/\s+/g, ' ').trim();
}
// 阶段块与阶段行的定位钩子（README 界面设计列出的 data-* 标记）：全局弹窗一份
const f_globalStages = (f) => f.page.locator('#cronResultsRegion [data-cron-stages]');
const f_row = (block, stage) => block.locator(`[data-stage="${stage}"]`);
// 读一份阶段块及其四行文字（lint / test / rerun / summary 与整块 whole）；任一钩子不存在时对应值为 null
async function f_stageTexts(block) {
  const [whole, lint, test, rerun, summary] = await Promise.all([f_text(block), ...['lint', 'test', 'rerun', 'summary'].map((stage) => f_text(f_row(block, stage)))]);
  return { whole, lint, test, rerun, summary };
}

// npm 用户命令替身：记录 argv；gate 非空时挂起（不退出），由用例分段写入 stdout 并释放
function f_setupNpm(options) {
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: options.exitCode ?? 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      options.calls.push([...argv]);
      if (options.stdout) proc.stdout.write(options.stdout);
      if (options.gate) { options.gate.push(proc); return; }
      proc.emit('exit', options.exitCode ?? 0, null);
      proc.emit('close', options.exitCode ?? 0, null);
    },
  });
}
// 释放挂起的 npm 进程：补写剩余输出并按退出码结束
function f_finishNpm(proc, text, code = 0) {
  if (text) proc.stdout.write(text);
  proc.emit('exit', code, null);
  proc.emit('close', code, null);
}

async function f_mockClock(t) {
  liteTimer.t_mock({ now: Date.parse(f_T0) });
  t.after(() => { liteTimer.t_unmock(); });
}

// 种子：一条启用的定时任务（cron 取极少命中的时刻，用例内的时钟推进不会触发到期运行）
function f_seedTask(fs) {
  fs.writeFileSync(f_TASKS_FILE, JSON.stringify({
    version: 1,
    tasks: [{ id: 'ct-stage-1', name: f_TASK_NAME, cron: '0 3 1 1 *', enabled: true, createdAt: f_T0, updatedAt: f_T0, activatedAt: f_T0, lastHandledAt: null }],
  }));
}

// 推进一轮页面轮询并等刷新结束（页签数据随轮询更新）
const f_refresh = (f) => i_runPollCycle(f); // REQ-20261208-006：推进一个页面时钟轮询周期并等刷新落定

// 任务模块 →「定时任务」页签：页签数据只随主轮询拉取，挂起页面定时后须手动推进一轮，
// 再等任务行（既有元素）出现
async function f_openCronTab(f) {
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#runsView [data-bmode="cron"]').click();
  await f_refresh(f);
  await f.page.locator('#runsView [data-task-id]').filter({ hasText: f_TASK_NAME }).waitFor({ state: 'visible', timeout: 10_000 });
}

// 任务行点「立即运行」，等运行中指示（行内「终止」按钮）出现后返回任务行
async function f_startRun(f) {
  const row = f.page.locator('#runsView [data-task-id]').filter({ hasText: f_TASK_NAME });
  await row.getByRole('button', { name: `立即运行：${f_TASK_NAME}`, exact: true }).click();
  await row.getByRole('button', { name: '终止', exact: true }).waitFor({ state: 'visible', timeout: 10_000 });
  return row;
}

// 打开全局面板，等最近一次摘要卡渲染完成（摘要卡先于阶段列表存在的既有元素）
async function f_openGlobal(f) {
  await f.page.locator('#btnGlobal').click();
  await f.page.locator('#cronResultsRegion .cron-summary-card').first().waitFor({ state: 'visible', timeout: 10_000 });
}

/**
 * 场景：npm 没有打印 test 脚本标题行（如 npm 配置为静默），输出里直接出现 node 测试的 TAP 起始行。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身挂起不输出，先只写入「TAP version 13」，
 * 再释放为通过的 TAP（退出码 0）；【界面】任务行「立即运行」→ 顶栏「全局」；【时钟】写入起始行前
 * 推进 12 秒。
 * 预期：TAP 起始行出现后账本记静态检查通过（12 秒）、全量测试进行中（开始于第 12 秒）；界面显示
 * 静态检查通过 12 秒、全量测试进行中；结束后全量测试记通过。
 * 单号：REQ-20261204-001（SPEC-10）。
 * 当前红灯原因：账本没有 stages 字段，运行开始的静态检查状态断言失败。 */
test('SC-08 npm静默时以TAP起始行判定全量测试开始', async function testTapHeaderStartsFullTestStage(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => { for (const proc of gate.splice(0)) f_finishNpm(proc, f_TAP_REST); });
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup() { f_setupNpm({ calls, gate }); } });
  // 基线：无运行记录
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  // 输入：任务行点「立即运行」，推进 12 秒
  await f_openCronTab(f);
  await f_startRun(f);
  await liteTimer.t_advanceMs(12_000);
  assert.equal(f_stage(f, 'lint')?.status, 'running', `输出尚无起点标志时应处于静态检查进行中：${JSON.stringify(f_runs(f)[0].stages)}`);
  // 输入：输出 TAP 起始行
  gate[0].stdout.write('TAP version 13\n');
  await expect.poll(() => f_stage(f, 'test')?.status, { message: '等待全量测试阶段开始（装配等待）' }).toBe('running');
  // 预期 1：静态检查通过、耗时 12 秒；全量测试进行中，开始于第 12 秒
  assert.equal(f_stage(f, 'lint')?.status, 'passed', `TAP 起始行出现后静态检查应记通过：${JSON.stringify(f_stage(f, 'lint'))}`);
  assert.equal(f_stage(f, 'lint')?.durationMs, 12_000, '静态检查耗时应为 TAP 起始行出现前的 12 秒');
  assert.equal(f_stage(f, 'test')?.startedAt, f_AT(12_000), '全量测试开始时间应为 TAP 起始行出现的时刻');
  // 预期 2：界面同步显示
  await f_openGlobal(f);
  const running = await f_stageTexts(f_globalStages(f));
  assert.ok(running.lint && running.test, `运行中全局弹窗应显示阶段列表：${JSON.stringify(running)}`);
  assert.ok(running.lint.includes('通过') && running.lint.includes('12 秒'), `静态检查行应显示通过与 12 秒：${running.lint}`);
  assert.ok(running.test.includes('进行中') && running.test.includes('已用 不足 1 秒'), `全量测试行应显示进行中：${running.test}`);
  // 输入：释放闸门——以通过的 TAP 结束
  f_finishNpm(gate.shift(), f_TAP_REST);
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行结束（装配等待）' }).toBe('ok');
  // 预期 3：全量测试记通过
  assert.equal(f_stage(f, 'test')?.status, 'passed', '全量测试成功应记通过');
  assert.equal(f_stage(f, 'rerun')?.status, 'not-needed', '没有需要重跑的失败用例时失败重跑记无需重跑');
  assert.deepEqual(calls, [['test']], 'npm 仍只执行一条 test');
});

/**
 * 场景：npm test 成功结束，但输出里既没有 npm 的 test 脚本标题行，也没有 TAP 起始行，无法识别
 * 静态检查与全量测试的分界。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身退出码 0、输出一段非 TAP 的成功文字；
 * 【界面】任务行「立即运行」→ 顶栏「全局」；【时钟】不推进。
 * 预期：运行照常记通过；账本里静态检查与全量测试都记通过、耗时为空（静态检查只有开始时间，
 * 全量测试只有结束时间）；全局弹窗的两个阶段行显示「未记录」，失败重跑无需重跑、汇总通过。
 * 单号：REQ-20261204-001（SPEC-10）。
 * 当前红灯原因：账本没有 stages 字段，阶段结论断言失败。 */
test('SC-09 输出无阶段标志时耗时记为未记录', async function testUnrecognizedBoundaryRecordsUnknownDuration(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup() { f_setupNpm({ calls, stdout: f_PLAIN_OK }); } });
  // 基线：无运行记录
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  // 输入：任务行点「立即运行」
  await f_openCronTab(f);
  await f.page.locator('#runsView [data-task-id]').getByRole('button', { name: `立即运行：${f_TASK_NAME}`, exact: true }).click();
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行结束（装配等待）' }).toBe('ok');
  await f_refresh(f);
  // 预期 1：两个阶段都记通过、耗时为空
  assert.equal(f_stage(f, 'lint')?.status, 'passed', `运行成功时分界未识别也应记静态检查通过：${JSON.stringify(f_runs(f)[0].stages)}`);
  assert.equal(f_stage(f, 'lint')?.durationMs ?? null, null, '分界未识别时静态检查耗时记为空');
  assert.equal(f_stage(f, 'lint')?.startedAt, f_T0, '静态检查仍有开始时间');
  assert.equal(f_stage(f, 'test')?.status, 'passed', '全量测试记通过');
  assert.equal(f_stage(f, 'test')?.durationMs ?? null, null, '分界未识别时全量测试耗时记为空');
  assert.equal(f_stage(f, 'test')?.finishedAt, f_T0, '全量测试仍有结束时间');
  assert.equal(f_stage(f, 'rerun')?.status, 'not-needed', '失败重跑无需重跑');
  assert.equal(f_stage(f, 'summary')?.status, 'passed', '汇总结果记通过');
  // 预期 2：全局弹窗的两个阶段行都显示「未记录」
  await f_openGlobal(f);
  const view = await f_stageTexts(f_globalStages(f));
  assert.ok(view.whole && view.lint && view.test, `分界未识别的运行结束后全局弹窗应显示阶段列表：${JSON.stringify(view)}`);
  assert.ok(view.lint.includes('静态检查（lint）') && view.lint.includes('通过') && view.lint.includes('未记录'), `静态检查行应显示通过与未记录：${view.lint}`);
  assert.ok(view.test.includes('全量测试') && view.test.includes('通过') && view.test.includes('未记录'), `全量测试行应显示通过与未记录：${view.test}`);
  assert.deepEqual(calls, [['test']], 'npm 仍只执行一条 test');
});
