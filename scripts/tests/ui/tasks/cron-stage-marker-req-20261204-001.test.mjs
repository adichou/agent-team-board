// REQ-20261204-001 定时测试运行进度（全量测试阶段的起点判定）：浏览器黑盒用例（lite 链：真实页面
// + 生产前后端）。环境边界经 litenvi-node：npm 用户命令替身以闸门挂起并分段交付输出（命令边界，
// 不替换调度、执行、落账逻辑）；时钟边界：scripts/lib/cron-tasks.mjs 显式从 litenvi-node/lite-timer.mjs 导入时间绑定（未 t_mock 时透传原生）（与 cron-run-trigger 同型装配）。页面周期定时由预装暂停的页面时钟 驱动（REQ-20261208-006），经 i_runPollCycle 推进并等刷新落定。 覆盖面（REQ-20261209-001 两段编排修订后：阶段分界改按进程边界，npm 输出不再参与分界判定）： lint 进程结束后全量测试开始、npm 静默无输出不影响判定（SPEC-10；修订依据 REQ-20261209-001 SPEC-01）、
// 两段输出都没有阶段标志时两段耗时取自各自进程窗口（SPEC-10；修订依据 REQ-20261209-001 SPEC-01）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_openBoard, i_runPollCycle } from '../../lib/lite-board.mjs';

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_TASK_NAME = '每天自动化测试';
const f_T0 = '2026-12-04T09:30:05.000Z'; // 本轮运行开始的虚拟时刻
const f_AT = (ms, from = f_T0) => new Date(Date.parse(from) + ms).toISOString(); // 缺省自冻结纪元起算；BUG-20261211-010 起首例受理锚点可传入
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
 * 场景：npm 全程静默不输出任何文字（REQ-20261209-001 两段编排修订后阶段分界改按进程边界，输出
 * 标志口径取消，npm 静默与否不影响判定）。lint 进程是第一个进程，其结束即全量测试开始。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身挂起 lint 段且不输出，推进 12 秒后释放为
 * 退出码 0（测试段随即启动并挂起）；【界面】任务行「立即运行」→ 顶栏「全局」；【时钟】释放
 * lint 前推进 12 秒。
 * 预期：lint 进程结束前账本记静态检查进行中；lint 进程结束后记静态检查通过（12 秒）、全量测试
 * 进行中（开始于第 12 秒）；界面显示静态检查通过 12 秒、全量测试进行中；结束后全量测试记通过。
 * 单号：REQ-20261204-001（SPEC-10）；修订依据 REQ-20261209-001（SPEC-01）。
 * BUG-20261211-010 修订：BUG-20261211-008 修复使开板装配在冻结时钟下按驱动预算推进共享虚拟
 * 时钟，本文件首个开板用例的受理时刻不再是 f_T0；绝对时刻断言改为「受理锚点 + 受控推进量」
 * 口径（锚点取账本受理时刻，推进量仍为测试控制的 12 秒），进程窗口语义不变。 */
test('SC-08 npm静默时全量测试在lint进程结束后开始（进程边界）', async function testSilentNpmStartsTestStageOnProcessBoundary(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => { for (const proc of gate.splice(0)) f_finishStack(proc, f_TAP_REST); });
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) { f_setupStackCommands({ fs, calls, gate }); } });
  // 基线：无运行记录
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  // 输入：任务行点「立即运行」，推进 12 秒
  await f_openCronTab(f);
  await f_startRun(f);
  // 受理时刻锚点（BUG-20261211-010 修订）：开板装配推进共享虚拟时钟后受理时刻不早于冻结纪元，
  // 阶段起止以此为基准按受控推进量推算
  const runStart = f_runs(f)[0].startedAt;
  assert.ok(Date.parse(runStart) >= Date.parse(f_T0), `受理时刻应不早于冻结纪元：${runStart}`);
  assert.deepEqual(calls, [['eslint', '.']], 'lint 进程应先行且测试进程未启动（REQ-20261209-001 两段编排）');
  await liteTimer.t_advanceMs(12_000);
  assert.equal(f_stage(f, 'lint')?.status, 'running', `lint 进程结束前应处于静态检查进行中：${JSON.stringify(f_runs(f)[0].stages)}`);
  // 输入：释放 lint 进程（REQ-20261209-001 修订：阶段分界改按进程边界，输出标志判定取消）——测试进程随即启动
  f_finishStack(gate.shift(), '', 0);
  await expect.poll(() => calls.length, { timeout: 10_000, message: '等待 test:coverage 进程启动（装配等待）' }).toBe(2);
  await expect.poll(() => f_stage(f, 'test')?.status, { message: '等待全量测试阶段开始（装配等待）' }).toBe('running');
  // 预期 1：静态检查通过、耗时 12 秒；全量测试进行中，开始于第 12 秒
  assert.equal(f_stage(f, 'lint')?.status, 'passed', `lint 进程结束后静态检查应记通过：${JSON.stringify(f_stage(f, 'lint'))}`);
  assert.equal(f_stage(f, 'lint')?.durationMs, 12_000, '静态检查耗时应为 lint 进程结束前的 12 秒');
  assert.equal(f_stage(f, 'lint')?.finishedAt, f_AT(12_000, runStart), '静态检查结束时间应为受理后第 12 秒（lint 进程结束时刻）');
  assert.equal(f_stage(f, 'test')?.startedAt, f_AT(12_000, runStart), '全量测试开始时间应为测试进程启动时刻（lint 进程边界）');
  // 预期 2：界面同步显示
  await f_openGlobal(f);
  const running = await f_stageTexts(f_globalStages(f));
  assert.ok(running.lint && running.test, `运行中全局弹窗应显示阶段列表：${JSON.stringify(running)}`);
  assert.ok(running.lint.includes('通过') && running.lint.includes('12 秒'), `静态检查行应显示通过与 12 秒：${running.lint}`);
  assert.ok(running.test.includes('进行中') && running.test.includes('已用 不足 1 秒'), `全量测试行应显示进行中：${running.test}`);
  // 输入：释放测试进程——以通过的 TAP 结束
  f_finishStack(gate.shift(), f_TAP_REST);
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行结束（装配等待）' }).toBe('ok');
  // 预期 3：全量测试记通过
  assert.equal(f_stage(f, 'test')?.status, 'passed', '全量测试成功应记通过');
  assert.equal(f_stage(f, 'rerun')?.status, 'not-needed', '没有需要重跑的失败用例时失败重跑记无需重跑');
  f_assertTwoSegmentCalls(calls, '两段编排先 lint 后 test:coverage 各一次（REQ-20261209-001 修订，不再执行 npm test）');
});

/**
 * 场景：两段编排下两段进程的输出都没有任何阶段标志——lint 段静默、测试段输出一段非 TAP 的成功
 * 文字（REQ-20261209-001 两段编排修订后阶段分界改按进程边界，输出不再参与判定，REQ-20261204-001
 * 的「分界未识别 → 耗时未记录」状态随之取消，两段耗时都取自各自进程的起止窗口）。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身挂起 lint 段（无输出），推进 12 秒后释放为
 * 退出码 0；挂起测试段，推进 5 秒后释放为非 TAP 的成功文字（退出码 0）；【界面】任务行「立即运行」
 * → 顶栏「全局」；【时钟】lint 段内推进 12 秒，测试段内推进 5 秒。
 * 预期：运行照常记通过；账本里静态检查与全量测试都记通过，耗时分别取自两个进程窗口（12 秒与
 * 5 秒，开始与结束时间齐全）；全局弹窗的两个阶段行显示通过与各自耗时、不出现「未记录」，失败
 * 重跑无需重跑、汇总通过。
 * 单号：REQ-20261204-001（SPEC-10）；修订依据 REQ-20261209-001（SPEC-01）。
 * BUG-20261217-009 修订：前一例开板装配失败时本例会重新驱动共享虚拟时钟（BUG-20261211-008
 * 机制），冻结纪元不再是运行开始时刻；绝对时刻断言改为「受理锚点（本轮 startedAt）+ 受控推进量」
 * 口径（沿用 BUG-20261211-010 已人工确认的锚点口径），进程窗口语义与推进量断言不变。 */
test('SC-09 输出无阶段标志时两段耗时取自各自进程窗口', async function testMarkerlessDurationsFromProcessWindows(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => { for (const proc of gate.splice(0)) f_finishStack(proc, f_PLAIN_OK); });
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) { f_setupStackCommands({ fs, calls, gate }); } });
  // 基线：无运行记录
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  // 输入：任务行点「立即运行」，lint 段内推进 12 秒后释放
  await f_openCronTab(f);
  await f_startRun(f);
  // 受理时刻锚点（BUG-20261217-009 修订）：开板装配推进共享虚拟时钟后运行开始时刻不早于冻结纪元，
  // 阶段起止以此为基准按受控推进量推算
  const runStart = f_runs(f)[0].startedAt;
  assert.ok(Date.parse(runStart) >= Date.parse(f_T0), `受理时刻应不早于冻结纪元：${runStart}`);
  assert.deepEqual(calls, [['eslint', '.']], 'lint 进程应先行且测试进程未启动（REQ-20261209-001 两段编排）');
  await liteTimer.t_advanceMs(12_000);
  assert.equal(f_stage(f, 'lint')?.status, 'running', `lint 进程结束前应处于静态检查进行中：${JSON.stringify(f_runs(f)[0].stages)}`);
  f_finishStack(gate.shift(), '', 0);
  await expect.poll(() => calls.length, { timeout: 10_000, message: '等待 test:coverage 进程启动（装配等待）' }).toBe(2);
  await expect.poll(() => f_stage(f, 'test')?.status, { message: '等待全量测试阶段开始（装配等待）' }).toBe('running');
  // 输入：测试段内推进 5 秒后释放为非 TAP 的成功文字
  await liteTimer.t_advanceMs(5_000);
  f_finishStack(gate.shift(), f_PLAIN_OK);
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行结束（装配等待）' }).toBe('ok');
  await f_refresh(f);
  // 预期 1：两段都记通过，耗时取自各自进程窗口
  assert.equal(f_stage(f, 'lint')?.status, 'passed', `运行成功时静态检查应记通过：${JSON.stringify(f_runs(f)[0].stages)}`);
  assert.equal(f_stage(f, 'lint')?.startedAt, runStart, '静态检查开始于运行开始时刻');
  assert.equal(f_stage(f, 'lint')?.finishedAt, f_AT(12_000, runStart), '静态检查结束于 lint 进程结束时刻');
  assert.equal(f_stage(f, 'lint')?.durationMs, 12_000, '静态检查耗时取自 lint 进程窗口（12 秒）');
  assert.equal(f_stage(f, 'test')?.status, 'passed', '全量测试记通过');
  assert.equal(f_stage(f, 'test')?.startedAt, f_AT(12_000, runStart), '全量测试开始于测试进程启动时刻');
  assert.equal(f_stage(f, 'test')?.finishedAt, f_AT(17_000, runStart), '全量测试结束于测试进程结束时刻');
  assert.equal(f_stage(f, 'test')?.durationMs, 5_000, '全量测试耗时取自测试进程窗口（5 秒）');
  assert.equal(f_stage(f, 'rerun')?.status, 'not-needed', '失败重跑无需重跑');
  assert.equal(f_stage(f, 'summary')?.status, 'passed', '汇总结果记通过');
  // 预期 2：全局弹窗的两个阶段行都显示通过与各自耗时，不出现「未记录」
  await f_openGlobal(f);
  const view = await f_stageTexts(f_globalStages(f));
  assert.ok(view.whole && view.lint && view.test, `运行结束后全局弹窗应显示阶段列表：${JSON.stringify(view)}`);
  assert.ok(view.lint.includes('静态检查（lint）') && view.lint.includes('通过') && view.lint.includes('12 秒') && !view.lint.includes('未记录'), `静态检查行应显示通过与 12 秒：${view.lint}`);
  assert.ok(view.test.includes('全量测试') && view.test.includes('通过') && view.test.includes('5 秒') && !view.test.includes('未记录'), `全量测试行应显示通过与 5 秒：${view.test}`);
  f_assertTwoSegmentCalls(calls, '两段编排先 lint 后 test:coverage 各一次（REQ-20261209-001 修订，不再执行 npm test）');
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
