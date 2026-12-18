// REQ-20261204-001 定时测试运行进度（运行链路）：浏览器黑盒用例（lite 链：真实页面 + 生产前后端）。
// 环境边界经 litenvi-node：npm 用户命令替身以闸门挂起并分段交付输出（命令边界，不替换调度、
// 执行、落账逻辑）；失败重跑的 node 测试进程经 t_onRun 闸门逐次放行；时钟边界：scripts/lib/cron-tasks.mjs 显式从 litenvi-node/lite-timer.mjs 导入时间绑定（未 t_mock 时透传原生）（与 cron-run-trigger 同型 装配）。页面周期定时挂起，经 i_runPollCycle 推进并等刷新落定（REQ-20261208-006）。 覆盖面：运行中显示当前阶段与已用时间并随执行推进（SPEC-01/02/03/04）、失败重跑的轮次与文件 进度与阶段结论（SPEC-01/05）、lint 失败后后续阶段未执行（SPEC-06）、人工终止（SPEC-07）、
// 输出被截断无法判断时的阶段结论（SPEC-05）。
// 历史兼容 / 英文 / 刷新不重建 / 历史展开回看与阶段起点判定见 cron-stage-view /
// cron-stage-marker 文件。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard, i_runPollCycle } from '../../lib/lite-board.mjs';

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_TASK_NAME = '每天自动化测试';
const f_T0 = '2026-12-04T09:30:05.000Z'; // 本轮运行开始的虚拟时刻
const f_AT = (ms, from = f_T0) => new Date(Date.parse(from) + ms).toISOString(); // 缺省自冻结纪元起算；BUG-20261211-010 起首例受理锚点可传入
const f_TAP_OK = ['TAP version 13', 'ok 1 - a', 'ok 2 - b', '# tests 2', '# pass 2', '# fail 0', ''].join('\n');
// npm 为 test 脚本打印的标题行（进入全量测试阶段的判定标志之一）
const f_TEST_BANNER = '\n> demo-project@1.0.0 test\n> node --test\n\n';
// lint 失败输出：npm test 的 pretest 阶段非零退出，测试阶段不会执行
const f_LINT_FAIL = [
  '/mock/project/scripts/web/app.js',
  "  128:7  error  'unusedVar' is assigned a value but never used  no-unused-vars",
  '',
  '✖ 1 problem (1 error, 0 warnings)',
  '',
].join('\n');
// 超过保存上限的 lint 报错输出：没有任何用例行、TAP 汇总与 test 脚本标题行——既有判定记
// 「无法判断 lint 与测试是否执行」的那一支（BUG-20261201-003）
const f_OUTPUT_MAX_CHARS = 120_000; // scripts/lib/cron-tasks.mjs 的 OUTPUT_MAX_CHARS：样例输出必须超过它
const f_longLintOutput = () => {
  const lines = ['/mock/project/scripts/web/app.js'];
  for (let i = 0; lines.join('\n').length <= f_OUTPUT_MAX_CHARS; i += 1) lines.push(`  ${100 + i}:7  error  'unusedVar${i}' is assigned a value but never used  no-unused-vars`, '');
  return `${lines.join('\n')}\n✖ ${lines.length - 1} problems\n`;
};

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);
// 本轮运行某个阶段的账本记录（stages.<阶段>）；没有记录时为 null
const f_stage = (f, stage) => f_runs(f)[0]?.stages?.[stage] ?? null;
// 自动登记的 Bug 目录数（既有行为：保留失败自动提一条待接受的 Bug）
const f_bugCount = (f) => f.environment.fs.listDir(`${i_BOARD_ROOT}/data/bugs`).filter((name) => name.startsWith('BUG-')).length;

// 读定位钩子的文字（空白归一）；钩子不存在返回 null，由用例断言——读取处不等待、不判定
async function f_text(locator) {
  if (await locator.count() !== 1) return null;
  return (await locator.textContent()).replace(/\s+/g, ' ').trim();
}
// 阶段块与阶段行的定位钩子（README 界面设计列出的 data-* 标记）：全局弹窗与任务模块各一份
const f_globalStages = (f) => f.page.locator('#cronResultsRegion [data-cron-stages]');
const f_runsStages = (f) => f.page.locator('#runsView [data-cron-stages]');
const f_row = (block, stage) => block.locator(`[data-stage="${stage}"]`);
// 读一份阶段块及其四行文字（lint / test / rerun / summary 与整块 whole）；任一钩子不存在时对应值为 null
async function f_stageTexts(block) {
  const [whole, lint, test, rerun, summary] = await Promise.all([f_text(block), ...['lint', 'test', 'rerun', 'summary'].map((stage) => f_text(f_row(block, stage)))]);
  return { whole, lint, test, rerun, summary };
}
// 读某个时刻在页面上的「时:分:秒」显示（页面本地时区的纯格式化，不涉及被测业务）
const f_clockText = (f, iso) => f.page.evaluate((value) => {
  const d = new Date(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}, iso);

// 栈命令替身（REQ-20261218-006 SPEC-03 两段命令形态）：eslint 替身回应静态检查段（清单声明的
// lint 脚本步骤），node 替身回应覆盖率测试段（栈目录覆盖率命令）；gate 非空时挂起进程不退出，
// 由用例分段写入输出后释放（两段按到达序共用一份 gate）。calls 记录每次 [命令, ...argv] 供命令断言。
function f_setupStackCommands(options) {
  let f_nodeSeq = 0;
  // 内置 node 实现（REQ-20261218-006：node 替身只拦覆盖率测试段形态；CLI 经 node 直拉
  //（spawn node <…>/atb.mjs …）回落内置实现真实执行，不进替身）
  const f_builtinNode = mgr.command('node').t_impl?.() ?? null;
  options.fs.writeTextFile('/mock/project/package.json', JSON.stringify({
    name: 'demo-project', version: '1.0.0',
    scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' },
  }));
    mgr.t_defineUserCommand('eslint', {
    i_runSync: () => ({ status: options.lint?.exitCode ?? 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      options.calls?.push(['eslint', ...argv]);
      if (options.spawnError) { queueMicrotask(() => proc.emit('error', options.spawnError)); return; } // 启动失败模拟（REQ-20261208-006：延后一个微任务派发 error 事件）
      const lint = options.lint ?? {};
      if (lint.stdout) proc.stdout.write(lint.stdout);
      if (options.gateLint ?? options.gate) { (options.gateLint ?? options.gate).push(proc); return; }
      proc.emit('exit', lint.exitCode ?? 0, null);
      proc.emit('close', lint.exitCode ?? 0, null);
    },
  });
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: options.test?.exitCode ?? options.exitCode ?? 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (f_builtinNode && String(argv[0] ?? '').endsWith('atb.mjs')) return f_builtinNode.i_run(argv, ctx, proc); // CLI 直拉回落内置 node
      options.calls?.push(['node', ...argv]);
      if (options.spawnError) { queueMicrotask(() => proc.emit('error', options.spawnError)); return; } // 启动失败模拟（REQ-20261208-006：延后一个微任务派发 error 事件）
      f_nodeSeq += 1; // 覆盖率测试段到达序（函数型 stdout / exitCode 的入参）
      const f_unwrap = (v) => (typeof v === 'function' ? v(f_nodeSeq) : v);
      const conf = options.test ?? {};
      const out = f_unwrap(conf.stdout ?? options.stdout);
      if (out) proc.stdout.write(out);
      if (options.gateTest ?? options.gate) { (options.gateTest ?? options.gate).push(proc); return; }
      proc.emit('exit', f_unwrap(conf.exitCode ?? options.exitCode) ?? 0, null);
      proc.emit('close', f_unwrap(conf.exitCode ?? options.exitCode) ?? 0, null);
    },
  });
}
// 释放挂起的 npm 进程：补写剩余输出并按退出码结束
function f_finishStack(proc, text, code = 0) {
  if (text) proc.stdout.write(text);
  proc.emit('exit', code, null);
  proc.emit('close', code, null);
}

// TAP 里一条失败用例的 not ok 块（名称 / 错误信息 / 所在文件）
const f_failBlock = (name, message, file) => [`not ok 2 - ${name}`, '  ---', "    code: 'ERR_ASSERTION'", `    message: ${message}`, `    at: Test.<anonymous> (${file}:8:3)`, '  ...'];
// 失败重跑闸门：每次 node --test 重跑调用入队并挂起，由用例逐次放行（服务启动的 node 命令不受影响）
function f_setupRerunGates(t) {
  const calls = [];
  const gates = [];
  const node = mgr.command('node');
  node.t_onRun((call) => {
    if (!call.argv.includes('--test') || call.argv.includes('--experimental-test-coverage')) return undefined; // 覆盖率段（栈命令，REQ-20261218-006 SPEC-03）不进重跑闸门，交回命令替身
    calls.push([...call.argv]);
    const gate = Promise.withResolvers();
    gates.push(gate);
    return gate.promise;
  });
  t.after(() => {
    for (const gate of gates) gate.resolve({ status: 1, stdout: '', stderr: '' });
    node.t_onRun(null);
  });
  return { calls, gates };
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

// 关闭全局面板（面板会遮挡顶栏按钮，切换语言等顶栏操作须先关闭）
async function f_closeGlobal(f) {
  await f.page.locator('#globalPanelClose').click();
  await f.page.locator('#globalPanel.hidden').waitFor({ state: 'attached', timeout: 10_000 });
}

// 推进一轮页面轮询并等刷新结束（页签数据与已用时间都随轮询更新）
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
  await f.page.clock.runFor(50); // REQ-20261208-006 陷阱 2：弹窗渲染挂起的 i18n 重翻译（setTimeout(0)）在暂停时钟下需推进冲刷
}

/**
 * 场景：从任务模块「定时任务」页签点「立即运行」后，定时测试经历静态检查 → 全量测试并成功结束；
 * 运行中在全局弹窗与任务模块查看阶段进度，结束后在全局弹窗回看各阶段耗时。
 * 输入：【文件】一条启用的定时任务、无运行记录；【命令】npm 替身挂起不输出，先写入 test 脚本
 * 标题行（进入全量测试），再释放为通过的 TAP（退出码 0）；【界面】任务行「立即运行」→ 顶栏
 * 「全局」；【时钟】开始后推进 38 秒，进入全量测试后再推进 1 小时 02 分 50 秒。
 * 预期：运行一开始账本即记静态检查进行中；标题行出现后记静态检查通过（38 秒）、全量测试进行中；
 * 结束后四个阶段的结论与耗时齐全，npm 仍只执行一条 test；两个入口同一时刻的四行阶段进度文字
 * 一致，已用时间随时钟推进递增（秒 → 小时级），结束后「开始 · 已用」一行消失、各阶段可回看。
 * 单号：REQ-20261204-001（SPEC-01 / SPEC-02 / SPEC-03 / SPEC-04 / SPEC-05）。
 * BUG-20261211-010 修订：BUG-20261211-008 修复使开板装配在冻结时钟下按驱动预算推进共享虚拟
 * 时钟，本文件首个开板用例的受理时刻不再是 f_T0；绝对时刻断言改为「受理锚点 + 受控推进量」
 * 口径（锚点取账本受理时刻，推进量仍为测试控制的推进值），阶段窗口与界面回看语义不变。 */
test('SC-01 运行中显示当前阶段与已用时间并随执行推进', async function testRunningStageProgressInBothEntries(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => { for (const proc of gate.splice(0)) f_finishStack(proc, f_TAP_OK); });
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) { f_setupStackCommands({ fs, calls, gate }); } });
  // 基线：无运行记录、未调用 npm、任务模块没有阶段列表
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  assert.equal(calls.length, 0, '操作前不应调用 npm');
  await f_openCronTab(f);
  assert.equal(await f_text(f_runsStages(f)), null, '没有运行时任务模块不应出现阶段列表');
  // 输入：任务行点「立即运行」
  await f_startRun(f);
  assert.deepEqual(calls, [['eslint', '.']], 'lint 进程应先行且测试进程未启动（REQ-20261209-001 两段编排）');
  // 受理时刻锚点（BUG-20261211-010 修订）：开板装配推进共享虚拟时钟后受理时刻不早于冻结纪元，
  // 阶段起止以此为基准按受控推进量推算
  const runStart = f_runs(f)[0].startedAt;
  assert.ok(Date.parse(runStart) >= Date.parse(f_T0), `受理时刻应不早于冻结纪元：${runStart}`);
  // 预期 1：运行一开始账本即记静态检查进行中，其余三个阶段等待中
  assert.equal(f_stage(f, 'lint')?.status, 'running', `运行开始账本应记静态检查进行中：${JSON.stringify(f_runs(f)[0].stages)}`);
  assert.equal(f_stage(f, 'lint')?.startedAt, runStart, '静态检查开始时间应为本轮受理时刻');
  assert.equal(f_stage(f, 'test')?.status, 'pending', '全量测试尚未开始应记等待中');
  assert.equal(f_stage(f, 'rerun')?.status, 'pending', '失败重跑尚未开始应记等待中');
  assert.equal(f_stage(f, 'summary')?.status, 'pending', '汇总结果尚未开始应记等待中');
  // 预期 2：任务模块运行结果区显示阶段列表——静态检查进行中，其余等待中，上方一行开始时间与累计已用
  const startText = await f_clockText(f, runStart);
  assert.notEqual(await f_text(f_runsStages(f)), null, '运行中任务模块应显示阶段列表');
  assert.equal(await f.page.locator('#runsView [data-cron-stages] [data-stage]').count(), 4, '阶段列表应固定四行');
  let runs = await f_stageTexts(f_runsStages(f));
  assert.ok(runs.whole && runs.lint && runs.test && runs.rerun && runs.summary, `运行中任务模块应显示完整四行的阶段列表：${JSON.stringify(runs)}`);
  assert.equal(await f.page.locator('#runsView [data-cron-stages] [data-stage]').count(), 4, '阶段列表应固定四行');
  assert.ok(runs.lint.includes('静态检查（lint）') && runs.lint.includes('进行中'), `静态检查行应显示进行中：${runs.lint}`);
  assert.ok(runs.lint.includes('不足 1 秒'), `刚开始的已用时间应显示不足 1 秒：${runs.lint}`);
  assert.ok(runs.test.includes('全量测试') && runs.test.includes('等待中'), `全量测试行应显示等待中：${runs.test}`);
  assert.ok(runs.whole.includes(`开始 ${startText}`) && runs.whole.includes('已用 不足 1 秒'), `阶段列表上方应显示本轮开始时间与累计已用：${runs.whole}`);
  // 输入：推进 38 秒并刷新
  await liteTimer.t_advanceMs(38_000);
  await f_refresh(f);
  // 预期 3：已用时间随时钟推进递增
  runs = await f_stageTexts(f_runsStages(f));
  assert.ok(runs.whole && runs.lint, `推进后任务模块仍应显示阶段列表：${JSON.stringify(runs)}`);
  assert.ok(runs.lint.includes('已用 38 秒'), `推进 38 秒后静态检查已用应递增为 38 秒：${runs.lint}`);
  assert.ok(runs.whole.includes(`开始 ${startText}`) && runs.whole.includes('已用 38 秒'), `累计已用应同步递增：${runs.whole}`);
  // 输入：打开全局面板
  await f_openGlobal(f);
  // 预期 4：全局弹窗的最近一次摘要卡显示与任务模块一致的阶段进度
  const global = await f_stageTexts(f_globalStages(f));
  assert.ok(global.whole && global.lint && global.test && global.rerun && global.summary, `运行中全局弹窗的最近一次摘要卡应显示完整四行的阶段列表：${JSON.stringify(global)}`);
  assert.deepEqual([global.lint, global.test, global.rerun, global.summary], [runs.lint, runs.test, runs.rerun, runs.summary], '两个入口同一时刻的四行阶段进度文字应一致');
  assert.ok(global.whole.includes(`开始 ${startText}`), `全局弹窗也应显示本轮开始时间：${global.whole}`);
  // 输入：全量测试开始——释放 lint 进程（退出码 0），lint 进程结束即静态检查结束点，测试进程随即启动
  f_finishStack(gate.shift(), '', 0);
  await expect.poll(() => calls.length, { timeout: 10_000, message: '等待 test:coverage 进程启动（装配等待）' }).toBe(2);
  await expect.poll(() => f_stage(f, 'test')?.status, { message: '等待全量测试阶段开始（装配等待）' }).toBe('running');
  // 预期 5：静态检查结束记通过、耗时 38 秒；全量测试记进行中，开始于第 38 秒
  assert.equal(f_stage(f, 'lint')?.status, 'passed', `标题行出现后静态检查应记通过：${JSON.stringify(f_stage(f, 'lint'))}`);
  assert.equal(f_stage(f, 'lint')?.durationMs, 38_000, '静态检查耗时应为进入全量测试前的 38 秒');
  assert.equal(f_stage(f, 'lint')?.finishedAt, f_AT(38_000, runStart), '静态检查结束时间应为受理后第 38 秒（lint 进程结束时刻）');
  assert.equal(f_stage(f, 'test')?.startedAt, f_AT(38_000, runStart), '全量测试开始时间应为测试进程启动时刻（lint 进程边界）');
  // 输入：推进 1 小时 02 分 50 秒并刷新
  await liteTimer.t_advanceMs(3_770_000);
  await f_refresh(f);
  // 预期 6：两个入口都显示静态检查通过（38 秒）、全量测试进行中（已用 1 小时 02 分），累计已用 1 小时 03 分
  const testStartText = await f_clockText(f, f_AT(38_000, runStart));
  for (const [entry, block] of [['全局弹窗', f_globalStages(f)], ['任务模块', f_runsStages(f)]]) {
    const view = await f_stageTexts(block);
    assert.ok(view.whole && view.lint && view.test && view.rerun, `${entry}：应显示完整四行的阶段列表：${JSON.stringify(view)}`);
    assert.ok(view.lint.includes('通过') && view.lint.includes('38 秒') && !view.lint.includes('已用'), `${entry}：静态检查行应显示通过与耗时 38 秒：${view.lint}`);
    assert.ok(view.test.includes('进行中') && view.test.includes('已用 1 小时 02 分') && view.test.includes(testStartText), `${entry}：全量测试行应显示进行中与已用 1 小时 02 分：${view.test}`);
    assert.ok(view.rerun.includes('等待中'), `${entry}：失败重跑尚未开始应显示等待中：${view.rerun}`);
    assert.ok(view.whole.includes(`开始 ${startText} · 已用 1 小时 03 分`), `${entry}：累计已用应为 1 小时 03 分：${view.whole}`);
  }
  // 输入：释放闸门——npm test 以通过的 TAP 结束
  f_finishStack(gate.shift(), f_TAP_OK);
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行结束（装配等待）' }).toBe('ok');
  // 预期 7：结束后账本保留四个阶段的结论与耗时，可回看
  assert.equal(f_stage(f, 'lint')?.status, 'passed', '结束后静态检查应记通过');
  assert.equal(f_stage(f, 'lint')?.durationMs, 38_000, '结束后静态检查耗时保留为 38 秒');
  assert.equal(f_stage(f, 'test')?.status, 'passed', '全量测试成功应记通过');
  assert.equal(f_stage(f, 'test')?.finishedAt, f_AT(3_808_000, runStart), '全量测试结束时间应为受理后第 38 秒 + 1 小时 02 分 50 秒（测试进程释放时刻）');
  assert.equal(f_stage(f, 'test')?.durationMs, 3_770_000, '全量测试耗时应为 1 小时 02 分 50 秒');
  assert.equal(f_stage(f, 'rerun')?.status, 'not-needed', '没有需要重跑的失败用例时失败重跑记无需重跑');
  assert.equal(f_stage(f, 'summary')?.status, 'passed', '汇总结果应与运行结果一致记通过');
  assert.equal(f_runs(f).length, 1, '一次运行只产生一条运行记录');
  // 预期 8：刷新后全局弹窗可回看，不再有进行中与「开始 · 已用」一行
  await f_refresh(f);
  const view = await f_stageTexts(f_globalStages(f));
  assert.ok(view.whole && view.lint && view.test && view.rerun && view.summary, `结束后全局弹窗应显示完整四行的阶段列表：${JSON.stringify(view)}`);
  assert.ok(view.lint.includes('静态检查（lint）') && view.lint.includes('通过') && view.lint.includes('38 秒'), `结束后静态检查行应显示通过与 38 秒：${view.lint}`);
  assert.ok(view.test.includes('全量测试') && view.test.includes('通过') && view.test.includes('1 小时 02 分'), `结束后全量测试行应显示通过与 1 小时 02 分：${view.test}`);
  assert.ok(view.rerun.includes('失败重跑') && view.rerun.includes('无需重跑'), `失败重跑行应显示无需重跑：${view.rerun}`);
  assert.ok(view.summary.includes('本轮结论') && view.summary.includes('通过'), `第四行（本轮结论）应显示通过：${view.summary}`);
  assert.ok(!view.whole.includes('进行中') && !view.whole.includes('已用'), `运行结束后不应再有进行中与已用：${view.whole}`);
});

/**
 * 场景：全量测试有两个文件各一条无法归属的失败用例，两轮重跑都仍失败；运行中查看失败重跑的
 * 轮次与文件进度，结束后在全局弹窗查看各阶段结论。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身退出码 1、含两条失败的 TAP；重跑闸门逐次
 * 放行为仍失败的 TAP（共四次：第 1 轮两个文件、第 2 轮两个文件）；【界面】任务行「立即运行」→
 * 顶栏「全局」→ 关闭面板 → 语言按钮切英文 → 切回中文 → 顶栏「全局」；【时钟】不推进。
 * 预期：进入重跑后账本记失败重跑进行中（第 1 轮 · 第 1 / 2 个文件）、静态检查通过、全量测试有
 * 失败；逐次放行后文件序号与轮次依次推进并刷新到界面，英文下轮次与文件进度显示英文；结束后
 * 失败重跑记仍有失败、汇总记失败，重跑命令恰四次、npm 仍只执行一条 test、仍按既有行为自动提
 * 一条 Bug。
 * 单号：REQ-20261204-001（SPEC-05 / SPEC-01 / SPEC-09）。
 * 当前红灯原因：账本没有 stages 字段，失败重跑的轮次与文件进度无处记录、界面也无显示。 */
test('SC-02 失败重跑显示轮次与文件进度并落到阶段结论', async function testRerunStageShowsRoundAndFileProgress(t) {
  await f_mockClock(t);
  const calls = [];
  let rerun = null;
  const fileA = '/mock/project/scripts/tests/stage-a.test.mjs';
  const fileB = '/mock/project/scripts/tests/stage-b.test.mjs';
  const nameA = 'SC-02 重跑失败用例甲';
  const nameB = 'SC-02 重跑失败用例乙';
  const stillFail = (name, message, file) => ({ status: 1, stdout: ['TAP version 13', ...f_failBlock(name, message, file), '# tests 1', '# pass 0', '# fail 1', ''].join('\n'), stderr: '' });
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupStackCommands({ fs, calls, exitCode: 1, stdout: [
      'TAP version 13', 'ok 1 - SC-02 通过用例',
      ...f_failBlock(nameA, '甲文件失败', fileA), ...f_failBlock(nameB, '乙文件失败', fileB),
      '# tests 3', '# pass 1', '# fail 2', '',
    ].join('\n') });
    rerun = f_setupRerunGates(t); // setup 晚于卷装配：node 命令此时才在命令登记表里
  } });
  // 基线：无运行记录、无自动登记的 Bug
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  assert.equal(f_bugCount(f), 0, '操作前不应有自动登记的 Bug');
  // 输入：任务行点「立即运行」——首轮全量失败后进入第 1 轮重跑的第 1 个文件并被闸门挂住
  await f_openCronTab(f);
  await f_startRun(f);
  await expect.poll(() => rerun.calls.length, { message: '等待第一次重跑调用（装配等待）' }).toBe(1);
  // 预期 1：账本记失败重跑进行中（第 1 轮 · 第 1 / 2 个文件），前两个阶段已出结论
  assert.equal(f_stage(f, 'rerun')?.status, 'running', `进入重跑后账本应记失败重跑进行中：${JSON.stringify(f_runs(f)[0].stages)}`);
  assert.equal(f_stage(f, 'rerun')?.round, 1, '首次进入重跑应为第 1 轮');
  assert.equal(f_stage(f, 'rerun')?.fileIndex, 1, '首次进入重跑应为第 1 个文件');
  assert.equal(f_stage(f, 'rerun')?.fileCount, 2, '待重跑文件共 2 个');
  assert.equal(f_stage(f, 'lint')?.status, 'passed', '全量测试已开始说明静态检查通过');
  assert.equal(f_stage(f, 'test')?.status, 'had-failures', 'npm test 非零退出且测试已开始，全量测试记有失败');
  assert.equal(f_stage(f, 'summary')?.status, 'pending', '重跑尚未结束，汇总结果等待中');
  // 预期 2：全局弹窗显示重跑进度
  await f_openGlobal(f);
  let view = await f_stageTexts(f_globalStages(f));
  assert.ok(view.rerun && view.test, `全局弹窗应显示阶段列表：${JSON.stringify(view)}`);
  assert.ok(view.rerun.includes('失败重跑') && view.rerun.includes('进行中') && view.rerun.includes('第 1 轮 · 第 1 / 2 个文件'), `失败重跑行应显示第 1 轮 · 第 1 / 2 个文件：${view.rerun}`);
  assert.ok(view.test.includes('有失败'), `全量测试行应显示有失败：${view.test}`);
  // 输入：放行第 1 轮第 1 个文件（仍失败）→ 进入第 2 个文件
  rerun.gates[0].resolve(stillFail(nameA, '甲文件重跑仍失败', fileA));
  await expect.poll(() => rerun.calls.length, { message: '等待第二次重跑调用（装配等待）' }).toBe(2);
  // 预期 3：账本与界面推进到第 1 轮 · 第 2 / 2 个文件
  assert.equal(f_stage(f, 'rerun')?.round, 1, '仍在第 1 轮');
  assert.equal(f_stage(f, 'rerun')?.fileIndex, 2, '应推进到第 2 个文件');
  await f_refresh(f);
  view = await f_stageTexts(f_globalStages(f));
  assert.ok(view.rerun, `刷新后全局弹窗仍应显示阶段列表：${JSON.stringify(view)}`);
  assert.ok(view.rerun.includes('第 1 轮 · 第 2 / 2 个文件'), `刷新后失败重跑行应显示第 1 轮 · 第 2 / 2 个文件：${view.rerun}`);
  // 输入：放行第 1 轮第 2 个文件（仍失败）→ 进入第 2 轮第 1 个文件
  rerun.gates[1].resolve(stillFail(nameB, '乙文件重跑仍失败', fileB));
  await expect.poll(() => rerun.calls.length, { message: '等待第三次重跑调用（装配等待）' }).toBe(3);
  // 预期 4：轮次推进到第 2 轮 · 第 1 / 2 个文件，任务模块同步显示
  assert.equal(f_stage(f, 'rerun')?.round, 2, '两文件都仍失败后应进入第 2 轮');
  assert.equal(f_stage(f, 'rerun')?.fileIndex, 1, '第 2 轮从第 1 个文件开始');
  await f_refresh(f);
  const taskView = await f_stageTexts(f_runsStages(f));
  assert.ok(taskView.rerun, `任务模块应显示阶段列表：${JSON.stringify(taskView)}`);
  assert.ok(taskView.rerun.includes('第 2 轮 · 第 1 / 2 个文件'), `任务模块失败重跑行应显示第 2 轮 · 第 1 / 2 个文件：${taskView.rerun}`);
  // 输入：关闭全局面板，切到英文并刷新
  await f_closeGlobal(f);
  await f.page.locator('#btnLang').click();
  await f_refresh(f);
  // 预期 5：英文下重跑的轮次与文件进度同样显示英文
  const english = await f_stageTexts(f_runsStages(f));
  assert.ok(english.rerun, `英文下任务模块应显示阶段列表：${JSON.stringify(english)}`);
  assert.ok(english.rerun.includes('Failure rerun') && english.rerun.includes('In progress') && english.rerun.includes('Round 2 · file 1 of 2'), `英文下失败重跑行应显示 Round 2 · file 1 of 2：${english.rerun}`);
  // 输入：切回中文，放行第 2 轮两个文件（仍失败）→ 运行结束
  await f.page.locator('#btnLang').click();
  rerun.gates[2].resolve(stillFail(nameA, '甲文件第二轮仍失败', fileA));
  await expect.poll(() => rerun.calls.length, { message: '等待第四次重跑调用（装配等待）' }).toBe(4);
  rerun.gates[3].resolve(stillFail(nameB, '乙文件第二轮仍失败', fileB));
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行结束（装配等待）' }).toBe('failed');
  // 预期 5：阶段结论——失败重跑仍有失败、汇总失败；既有行为不变
  assert.equal(f_stage(f, 'rerun')?.status, 'failures-remain', `两轮仍失败后失败重跑应记仍有失败：${JSON.stringify(f_stage(f, 'rerun'))}`);
  assert.equal(f_stage(f, 'rerun')?.round, 2, '结束时记录实际执行了 2 轮');
  assert.equal(f_stage(f, 'summary')?.status, 'failed', '汇总结果应与运行结果一致记失败');
  assert.equal(rerun.calls.length, 4, '两轮各两个文件，重跑命令恰四次');
  f_assertTwoSegmentCalls(calls, '两段编排先 lint 后 test:coverage 各一次（REQ-20261209-001 修订，不再执行 npm test）');
  assert.equal(f_bugCount(f), 1, '既有行为不变：保留失败仍自动提一条 Bug');
  // 预期 6：重新打开全局面板，显示阶段结论。面板打开即异步拉取最新数据（f_showGlobalPanel →
  // f_refreshCronTasks），拉取完成前 DOM 保留上次打开时的旧渲染（面板关闭期间轮询不拉全局数据，
  // 这里保留的还是「进行中 第 2 轮 · 第 1 / 2 个文件」）；零等待读文字是与装配时序不适配的读法，
  // 不是行为缺陷——等一轮刷新拿到最新数据再断言，断言本身不变（2026-12-07 修订轮）。
  await f_openGlobal(f);
  await f_refresh(f);
  view = await f_stageTexts(f_globalStages(f));
  assert.ok(view.rerun && view.summary, `结束后全局弹窗应显示阶段列表：${JSON.stringify(view)}`);
  assert.ok(view.rerun.includes('仍有失败') && !view.rerun.includes('进行中'), `结束后失败重跑行应显示仍有失败：${view.rerun}`);
  assert.ok(view.summary.includes('失败'), `结束后汇总结果行应显示失败：${view.summary}`);
});

/**
 * 场景：npm test 在 lint 阶段非零退出、测试没有开始，运行按失败结束；在全局弹窗查看阶段列表的结论。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身退出码 1、ESLint 风格输出（无 TAP 汇总）；
 * 【界面】任务行「立即运行」→ 顶栏「全局」；【时钟】不推进。
 * 预期：账本记静态检查失败（有开始时间与耗时），全量测试、失败重跑未执行（无开始时间），汇总失败；
 * 全局弹窗的静态检查行显示失败，全量测试与失败重跑行显示未执行而不是等待中，没有进行中。
 * 单号：REQ-20261204-001（SPEC-06）。
 * 当前红灯原因：账本没有 stages 字段，界面没有阶段列表。 */
test('SC-03 lint失败后后续阶段显示未执行', async function testLintFailureMarksLaterStagesNotRun(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) { f_setupStackCommands({ fs, calls, exitCode: 1, stdout: f_LINT_FAIL, lint: { exitCode: 1, stdout: f_LINT_FAIL } }); } });
  // 基线：无运行记录
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  // 输入：任务行点「立即运行」
  await f_openCronTab(f);
  await f.page.locator('#runsView [data-task-id]').getByRole('button', { name: `立即运行：${f_TASK_NAME}`, exact: true }).click();
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行结束（装配等待）' }).toBe('failed');
  await f_refresh(f);
  // 预期 1：静态检查失败并保留开始时间与耗时；后续两个阶段未执行
  assert.equal(f_stage(f, 'lint')?.status, 'failed', `lint 非零退出应记静态检查失败：${JSON.stringify(f_runs(f)[0].stages)}`);
  assert.equal(f_stage(f, 'lint')?.startedAt, f_T0, '静态检查应保留开始时间');
  assert.equal(f_stage(f, 'lint')?.durationMs, 0, '时钟未推进时静态检查耗时为 0');
  assert.equal(f_stage(f, 'test')?.status, 'not-run', 'lint 失败时全量测试未执行');
  assert.equal(f_stage(f, 'test')?.startedAt ?? null, null, '未执行的全量测试不应有开始时间');
  assert.equal(f_stage(f, 'rerun')?.status, 'not-run', 'lint 失败时不重跑');
  assert.equal(f_stage(f, 'summary')?.status, 'failed', '汇总结果应与运行结果一致记失败');
  assert.deepEqual(calls, [['eslint', '.']], 'lint 失败时只执行 lint 一段，测试不启动（REQ-20261209-001 两段编排）');
  // 预期 2：全局弹窗的阶段列表——失败 / 未执行 / 未执行 / 失败，没有等待中与进行中
  await f_openGlobal(f);
  const view = await f_stageTexts(f_globalStages(f));
  assert.ok(view.whole && view.lint && view.test && view.rerun && view.summary, `lint 失败结束后全局弹窗应显示完整四行的阶段列表：${JSON.stringify(view)}`);
  assert.ok(view.lint.includes('静态检查（lint）') && view.lint.includes('失败'), `静态检查行应显示失败：${view.lint}`);
  assert.ok(view.test.includes('全量测试') && view.test.includes('未执行'), `全量测试行应显示未执行：${view.test}`);
  assert.ok(view.rerun.includes('失败重跑') && view.rerun.includes('未执行'), `失败重跑行应显示未执行：${view.rerun}`);
  assert.ok(view.summary.includes('本轮结论') && view.summary.includes('失败'), `第四行（本轮结论）应显示失败：${view.summary}`);
  assert.ok(!view.whole.includes('等待中') && !view.whole.includes('进行中'), `运行结束后不应有等待中或进行中：${view.whole}`);
});

/**
 * 场景：定时测试运行中（静态检查阶段已用 65 秒）在任务行点「终止」并二次确认，之后界面继续刷新。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身挂起不输出；【界面】任务行「立即运行」→
 * 推进时钟并刷新 → 任务行「终止」→ 确认框「终止」→ 推进时钟并刷新 → 顶栏「全局」→ 释放挂起
 * 的 npm 进程（迟到结果）；【时钟】终止前推进 65 秒，终止后再推进 10 分钟。
 * 预期：终止前任务模块显示静态检查进行中、已用 1 分 05 秒；终止后账本记静态检查已终止（耗时停在
 * 65 秒，界面显示 1 分 05 秒），其后三个阶段未执行；全局弹窗显示已终止与 1 分 05 秒，不再有
 * 进行中与已用，终止后再推进时钟数值也不再变化；之后迟到的成功结果不改写这些阶段记录。
 * 单号：REQ-20261204-001（SPEC-07）。
 * 当前红灯原因：账本没有 stages 字段，界面没有阶段列表。 */
test('SC-04 人工终止时当前阶段记为已终止', async function testAbortMarksCurrentStageAborted(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => { for (const proc of gate.splice(0)) f_finishStack(proc, f_TAP_OK); });
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) { f_setupStackCommands({ fs, calls, gate }); } });
  // 基线：无运行记录
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  // 输入：任务行点「立即运行」，推进 65 秒并刷新
  await f_openCronTab(f);
  const row = await f_startRun(f);
  await liteTimer.t_advanceMs(65_000);
  await f_refresh(f);
  // 预期 1：终止前任务模块显示静态检查进行中、已用 1 分 05 秒
  const before = await f_stageTexts(f_runsStages(f));
  assert.ok(before.lint, `终止前任务模块应显示阶段列表：${JSON.stringify(before)}`);
  assert.ok(before.lint.includes('静态检查（lint）') && before.lint.includes('进行中') && before.lint.includes('已用 1 分 05 秒'), `终止前任务模块应显示静态检查进行中、已用 1 分 05 秒：${before.lint}`);
  // 输入：任务行「终止」→ 二次确认
  await row.getByRole('button', { name: '终止', exact: true }).click();
  await f.page.getByRole('dialog').getByRole('button', { name: '终止', exact: true }).click();
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待终止落账（装配等待）' }).toBe('aborted');
  // 预期 2：静态检查记已终止、耗时停在终止时刻；其后阶段未执行
  assert.equal(f_stage(f, 'lint')?.status, 'aborted', `人工终止后当前阶段应记已终止：${JSON.stringify(f_runs(f)[0].stages)}`);
  assert.equal(f_stage(f, 'lint')?.durationMs, 65_000, '已用时间应停止在终止时刻（65 秒）');
  assert.equal(f_stage(f, 'lint')?.finishedAt, f_AT(65_000), '结束时间应为终止时刻');
  assert.equal(f_stage(f, 'test')?.status, 'not-run', '终止后全量测试未执行');
  assert.equal(f_stage(f, 'rerun')?.status, 'not-run', '终止后失败重跑未执行');
  assert.equal(f_stage(f, 'summary')?.status, 'not-run', '终止后汇总结果未执行');
  // 输入：再推进 10 分钟，刷新后打开全局面板
  await liteTimer.t_advanceMs(600_000);
  await f_refresh(f);
  await f_openGlobal(f);
  // 预期 3：全局弹窗显示已终止与 1 分 05 秒，不随时间变化，没有进行中与已用
  const after = await f_stageTexts(f_globalStages(f));
  assert.ok(after.whole && after.lint, `终止后全局弹窗应显示阶段列表：${JSON.stringify(after)}`);
  assert.ok(after.lint.includes('已终止') && after.lint.includes('1 分 05 秒') && !after.lint.includes('已用'), `终止后静态检查行应显示已终止与 1 分 05 秒：${after.lint}`);
  assert.ok(!after.whole.includes('进行中') && !after.whole.includes('已用'), `终止后不应再有进行中与已用：${after.whole}`);
  // 输入：释放挂起的 npm 进程——迟到的成功结果到达；一次接口往返确保迟到回调已处理完
  f_finishStack(gate.shift(), `${f_TEST_BANNER}${f_TAP_OK}`);
  await f.environment.http.request('GET', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  // 预期 4：迟到的结果不改写终止后的阶段记录
  assert.equal(f_runs(f)[0]?.status, 'aborted', '迟到的结果不得改写已人工终止的运行状态');
  assert.equal(f_stage(f, 'lint')?.status, 'aborted', '迟到的结果不得改写已终止的静态检查');
  assert.equal(f_stage(f, 'lint')?.durationMs, 65_000, '已终止阶段的耗时保持在终止时刻');
  assert.equal(f_stage(f, 'test')?.status, 'not-run', '迟到的结果不得把未执行的全量测试改为已执行');
  assert.equal(f_stage(f, 'summary')?.status, 'not-run', '迟到的结果不得改写未执行的汇总结果');
  assert.equal(calls.length, 1, '终止时只执行到 lint 一段（REQ-20261209-001 两段编排，测试进程未启动）');
});

/**
 * 场景：全量测试有一条无法归属的偶发失败用例，第一轮重跑即转通过，运行记通过；查看阶段结论。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身退出码 1、含一条失败的 TAP；重跑闸门放行为
 * 通过的 TAP；【界面】任务行「立即运行」→ 顶栏「全局」；【时钟】不推进。
 * 预期：进入重跑时账本记失败重跑进行中（第 1 轮 · 第 1 / 1 个文件）；放行后失败重跑记重跑后通过、
 * 汇总记通过；界面显示同样的结论（全量测试有失败、失败重跑重跑后通过）；REQ-20261215-001 起整轮
 * 按通过收尾时自动登记 1 条转通过 Bug（BUG-20261216-006 修订，原「不提 Bug」断言随该单实现转绿）。
 * 单号：REQ-20261204-001（SPEC-05）；BUG-20261216-006（登记口径修订）。
 * 当前红灯原因：账本没有 stages 字段，失败重跑状态断言失败。 */
test('SC-11 重跑后通过时失败重跑记重跑后通过', async function testRerunPassedStageConclusion(t) {
  await f_mockClock(t);
  const calls = [];
  let rerun = null;
  const file = '/mock/project/scripts/tests/stage-c.test.mjs';
  const name = 'SC-11 偶发失败用例';
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupStackCommands({ fs, calls, exitCode: 1, stdout: ['TAP version 13', 'ok 1 - SC-11 通过用例', ...f_failBlock(name, '偶发失败', file), '# tests 2', '# pass 1', '# fail 1', ''].join('\n') });
    rerun = f_setupRerunGates(t); // setup 晚于卷装配：node 命令此时才在命令登记表里
  } });
  // 基线：无运行记录、无自动登记的 Bug
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  assert.equal(f_bugCount(f), 0, '操作前不应有自动登记的 Bug');
  // 输入：任务行点「立即运行」——首轮失败后进入第 1 轮重跑并被闸门挂住
  await f_openCronTab(f);
  await f_startRun(f);
  await expect.poll(() => rerun.calls.length, { message: '等待重跑调用（装配等待）' }).toBe(1);
  assert.equal(f_stage(f, 'rerun')?.status, 'running', `进入重跑后账本应记失败重跑进行中：${JSON.stringify(f_runs(f)[0].stages)}`);
  assert.equal(f_stage(f, 'rerun')?.fileCount, 1, '待重跑文件共 1 个');
  // 输入：放行重跑——转通过
  rerun.gates[0].resolve({ status: 0, stdout: ['TAP version 13', `ok 1 - ${name}`, '# tests 1', '# pass 1', '# fail 0', ''].join('\n'), stderr: '' });
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行结束（装配等待）' }).toBe('ok');
  // 预期 1：失败重跑记重跑后通过、汇总记通过；REQ-20261215-001 起转通过自动登记 1 条待接受 Bug
  //（BUG-20261216-006 修订：原「重跑后通过不提 Bug」断言与该单 SPEC-01 冲突，随其实现转绿）
  assert.equal(f_stage(f, 'rerun')?.status, 'passed-after-rerun', `重跑转通过后失败重跑应记重跑后通过：${JSON.stringify(f_stage(f, 'rerun'))}`);
  assert.equal(f_stage(f, 'summary')?.status, 'passed', '汇总结果应与运行结果一致记通过');
  const rerunPassBugs = f.environment.fs.listDir(`${i_BOARD_ROOT}/data/bugs`).filter((n) => n.startsWith('BUG-'));
  assert.equal(rerunPassBugs.length, 1, `重跑转通过后应自动登记 1 条 Bug（REQ-20261215-001）：${rerunPassBugs.join(',')}`);
  assert.match(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/data/bugs/${rerunPassBugs[0]}/README.md`), /- 转通过用例：SC-11 偶发失败用例/, 'Bug 正文应有「- 转通过用例」登记行记录转通过用例名');
  // 预期 2：全局弹窗显示同样的结论
  await f_openGlobal(f);
  const view = await f_stageTexts(f_globalStages(f));
  assert.ok(view.whole && view.lint && view.test && view.rerun && view.summary, `结束后全局弹窗应显示完整四行的阶段列表：${JSON.stringify(view)}`);
  assert.ok(view.lint.includes('通过'), `静态检查行应显示通过：${view.lint}`);
  assert.ok(view.test.includes('有失败'), `首轮有失败用例，全量测试行应显示有失败：${view.test}`);
  assert.ok(view.rerun.includes('重跑后通过') && !view.rerun.includes('进行中'), `失败重跑行应显示重跑后通过：${view.rerun}`);
  assert.ok(view.summary.includes('通过'), `汇总结果行应显示通过：${view.summary}`);
});

/**
 * 场景：lint 进程退出码 1，报错极多把输出撑过保存上限——保存范围内没有任何用例结果。REQ-20261209-001
 * 两段编排后 lint 是独立进程，退出码非 0 即静态检查失败，截断不再造成「lint 与测试无法判断」
 *（BUG-20261201-003 的单流歧义随编排修订消失，按 REQ-20261209-001 SPEC-02 归因）。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身 lint 段退出码 1、输出超过 12 万字符的 lint 报错
 *（没有用例行与 TAP 汇总）；【界面】任务行「立即运行」→ 顶栏「全局」；【时钟】不推进。
 * 预期：运行记失败；lint.ok=false、test.ran=false；摘要说明「lint 失败，测试未运行」；账本静态检查
 * 记失败、全量测试与失败重跑未执行，汇总失败；全局弹窗静态检查行显示失败、全量测试与失败重跑行
 * 显示未执行。
 * 单号：REQ-20261204-001（SPEC-05）；修订依据 REQ-20261209-001（SPEC-01 / SPEC-02）。
 * 当前红灯原因：账本没有 stages 字段，界面没有阶段列表。 */
test('SC-12 lint 输出超上限非零退出时按两段编排确定性归因', async function testTruncatedLintFailureAttributedToLint(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) { f_setupStackCommands({ fs, calls, exitCode: 1, stdout: f_longLintOutput(), lint: { exitCode: 1, stdout: f_longLintOutput() } }); } });
  // 基线：无运行记录
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  // 输入：任务行点「立即运行」
  await f_openCronTab(f);
  await f.page.locator('#runsView [data-task-id]').getByRole('button', { name: `立即运行：${f_TASK_NAME}`, exact: true }).click();
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行结束（装配等待）' }).toBe('failed');
  await f_refresh(f);
  // 预期 1：lint 段失败确定性归因——lint.ok=false、测试未运行、摘要说明 lint 失败（截断只影响保存）
  const run = f_runs(f)[0];
  assert.equal(run.lint?.ok, false, `lint 进程非零退出应记静态检查失败：${JSON.stringify(run.lint)}`);
  assert.equal(run.test?.ran, false, `lint 失败时测试段应记未运行：${JSON.stringify(run.test)}`);
  assert.match(run.summary, /lint 失败，测试未运行/, `摘要应说明 lint 失败测试未运行：${run.summary}`);
  // 预期 2：静态检查记失败，全量测试与失败重跑未执行；汇总失败
  assert.equal(f_stage(f, 'lint')?.status, 'failed', `lint 失败时静态检查应记失败：${JSON.stringify(f_runs(f)[0].stages)}`);
  assert.equal(f_stage(f, 'test')?.status, 'not-run', 'lint 失败时全量测试应记未执行');
  assert.equal(f_stage(f, 'rerun')?.status, 'not-run', 'lint 失败时不重跑，失败重跑未执行');
  assert.equal(f_stage(f, 'summary')?.status, 'failed', '汇总结果应与运行结果一致记失败');
  // 预期 3：全局弹窗的阶段列表——失败 / 未执行 / 未执行 / 失败
  await f_openGlobal(f);
  const view = await f_stageTexts(f_globalStages(f));
  assert.ok(view.whole && view.lint && view.test && view.rerun && view.summary, `lint 失败的运行结束后全局弹窗应显示完整四行的阶段列表：${JSON.stringify(view)}`);
  assert.ok(view.lint.includes('静态检查（lint）') && view.lint.includes('失败') && !view.lint.includes('无法判断'), `静态检查行应显示失败：${view.lint}`);
  assert.ok(view.test.includes('全量测试') && view.test.includes('未执行'), `全量测试行应显示未执行：${view.test}`);
  assert.ok(view.rerun.includes('失败重跑') && view.rerun.includes('未执行'), `失败重跑行应显示未执行：${view.rerun}`);
  assert.ok(view.summary.includes('本轮结论') && view.summary.includes('失败'), `第四行（本轮结论）应显示失败：${view.summary}`);
  assert.ok(!view.whole.includes('等待中') && !view.whole.includes('进行中'), `运行结束后不应有等待中或进行中：${view.whole}`);
});

// REQ-20261211-004 SPEC-01 影响修订：test:coverage 段经 npm `--` 附加一路 node:test sidecar
// reporter（tap→stdout 保留，stdout 输出与既有口径一致），所以本文件对 npm 替身 calls 的
// 两段编排断言改为结构化形态：段序列（lint / test:coverage 交替）与段名钉死不变；附加的
// 4 个参数按形态断言——前两个固定（tap→stdout），reporter 模块与事件文件是运行产物
//（runtime/cron 下，文件名含运行 id），按「目录 + 文件名形态」断言，不做完整路径精确相等
//（路径含运行 id 与绝对数据目录，不是用例可预知的稳定契约）。
function f_assertTwoSegmentCalls(calls, message) {
  assert.equal(calls.length % 2, 0, `${message}（段数应为偶数：静态检查与覆盖率测试成对）`);
  const expectedCommands = [];
  for (let i = 0; i < calls.length / 2; i++) expectedCommands.push(['eslint'], ['node']);
  assert.deepEqual(calls.map((argv) => argv.slice(0, 1)), expectedCommands, message);
  for (const testArgv of calls.filter((argv) => argv[0] === 'node')) {
    assert.deepEqual(testArgv.slice(1, 3), ['--test', '--experimental-test-coverage'], '覆盖率段为栈目录命令（node --test --experimental-test-coverage，REQ-20261218-006 SPEC-03）');
    assert.match(String(testArgv[3]), /^--test-coverage-exclude=/, '栈命令自带覆盖率统计范围排除旗标（REQ-20261218-006 SPEC-03）');
    const sidecar = testArgv.slice(-4);
    assert.deepEqual(sidecar.slice(0, 2), ['--test-reporter=tap', '--test-reporter-destination=stdout'], 'sidecar 先保留 tap→stdout（REQ-20261211-004 SPEC-01）');
    assert.match(String(sidecar[2]), /^--test-reporter=.+\/runtime\/cron\/slow-case-reporter\.mjs$/, '附加 reporter 模块在 runtime/cron 运行产物目录（REQ-20261211-004 SPEC-01）');
    assert.match(String(sidecar[3]), /^--test-reporter-destination=.+\/runtime\/cron\/tmp-case-events-.+\.jsonl$/, '附加事件文件在 runtime/cron 运行产物目录（REQ-20261211-004 SPEC-01）');
  }
}
