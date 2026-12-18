// REQ-20261204-001 定时测试运行进度（AI 测试补充用例）：浏览器黑盒用例（lite 链：真实页面 +
// 生产前后端），只补用例、不改业务实现。装配口径与 cron-stage-run / view / marker 三个文件相同：
// 环境边界经 litenvi-node——npm 用户命令替身以闸门挂起并分段交付输出（命令边界），失败重跑的
// node 测试进程经 t_onRun 闸门逐次放行，时钟边界：scripts/lib/cron-tasks.mjs 显式从 litenvi-node/lite-timer.mjs 导入时间绑定（未 t_mock 时透传原生）；页面周期定时由预装暂停的页面时钟驱动 （REQ-20261208-006），经 i_runPollCycle 推进并等刷新落定 手动推进轮询。 覆盖面（SC-13 起）：时长文字分界（SPEC-02）、标题行跨数据块被切开（SPEC-10）、pretest / lint
// 标题行不误判为全量测试起点（SPEC-06 / 10）、退出码非 0 但没有保留失败（SPEC-05）、全量测试
// 与失败重跑阶段的人工终止（SPEC-07）、重跑阶段的已用与耗时（SPEC-02）、服务重启后遗留的
// 运行中记录照常显示（SPEC-04）、英文下的阶段结论 / 小时级已用与刷新（SPEC-09）、npm 启动失败（SPEC-05）。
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
const f_AT = (ms, from = f_T0) => new Date(Date.parse(from) + ms).toISOString(); // 缺省自冻结纪元起算；受理锚点可传入（BUG-20261217-009 修订）
const f_TAP_OK = ['TAP version 13', 'ok 1 - a', 'ok 2 - b', '# tests 2', '# pass 2', '# fail 0', ''].join('\n');
// pretest（lint）阶段 npm 打印的标题行：脚本名是 pretest / lint，不是 test
const f_PRETEST_BANNERS = '\n> demo-project@1.0.0 pretest\n> demo-project@1.0.0 lint\n\n';
// 没有起点标志的成功输出（非 TAP 测试运行器形态）
const f_PLAIN_OK = 'Start running tests\n1 passing\nDone\n';
const f_HAN = /[\u4e00-\u9fff]/;

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);
// 本轮运行某个阶段的账本记录（stages.<阶段>）；没有记录时为 null
const f_stage = (f, stage) => f_runs(f)[0]?.stages?.[stage] ?? null;
// 自动登记的 Bug 目录数
const f_bugCount = (f) => f.environment.fs.listDir(`${i_BOARD_ROOT}/data/bugs`).filter((name) => name.startsWith('BUG-')).length;

// 读定位钩子的文字（空白归一）；钩子不存在返回 null，由用例断言——读取处不等待、不判定
async function f_text(locator) {
  if (await locator.count() !== 1) return null;
  return (await locator.textContent()).replace(/\s+/g, ' ').trim();
}
// 阶段块与阶段行的定位钩子：全局弹窗与任务模块各一份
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
  options.fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // REQ-20261209-001 两段编排：启动前检查脚本配置
    mgr.t_defineUserCommand('eslint', {
    i_runSync: () => ({ status: options.lint?.exitCode ?? 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      options.calls?.push(['eslint', ...argv]);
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

// TAP 里一条失败用例的 not ok 块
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
// 一条「首轮失败、重跑转通过」的全量输出（一条无法归属的偶发失败用例）
const f_tapOneFlaky = (name, file) => ['TAP version 13', 'ok 1 - 通过用例', ...f_failBlock(name, '偶发失败', file), '# tests 2', '# pass 1', '# fail 1', ''].join('\n');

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
// 种子：定时任务 + 一条遗留的运行中记录（服务重启前写入的阶段记录：静态检查已通过、全量测试进行中）
function f_seedOrphanRunning(fs) {
  f_seedTask(fs);
  fs.writeFileSync(f_RUNS_FILE, JSON.stringify({
    version: 1,
    runs: [{
      id: 'cr-orphan-1', taskId: 'ct-stage-1', taskName: f_TASK_NAME, trigger: 'manual', triggerAt: f_AT(-3_770_000), startedAt: f_AT(-3_770_000),
      status: 'running', exitCode: null, durationMs: null, lint: null, test: null, summary: '', failures: [], excludedCount: 0, bugIds: [],
      rerun: { rounds: 0, passedOnRerun: [], output: '' },
      stages: {
        lint: { status: 'passed', startedAt: f_AT(-3_770_000), finishedAt: f_AT(-3_765_000), durationMs: 5_000 },
        test: { status: 'running', startedAt: f_AT(-3_765_000), finishedAt: null, durationMs: null },
        rerun: { status: 'pending', startedAt: null, finishedAt: null, durationMs: null },
        summary: { status: 'pending', startedAt: null, finishedAt: null, durationMs: null },
      },
    }],
    deferrals: [], skipped: [], trimmed: { runs: 0, deferrals: 0, lastTrimmedAt: null },
  }));
}

// 推进一轮页面轮询并等刷新结束
const f_refresh = (f) => i_runPollCycle(f); // REQ-20261208-006：推进一个页面时钟轮询周期并等刷新落定

// 任务模块 →「定时任务」页签，等任务行出现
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

// 打开全局面板，等最近一次摘要卡渲染完成
async function f_openGlobal(f) {
  await f.page.locator('#btnGlobal').click();
  await f.page.locator('#cronResultsRegion .cron-summary-card').first().waitFor({ state: 'visible', timeout: 10_000 });
  await f.page.clock.runFor(50); // REQ-20261208-006 陷阱 2：弹窗渲染挂起的 i18n 重翻译（setTimeout(0)）在暂停时钟下需推进冲刷
}

/**
 * 场景：定时测试停在静态检查阶段（REQ-20261209-001 两段编排：挂起的是首段 lint 进程），时钟依次
 * 推进到 999 毫秒、1 秒、59 秒、1 分钟、59 分 59 秒、1 小时，每一步刷新页面查看已用时间文字。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身把 lint 段挂起（不输出、全程不释放）；【界面】任务行「立即运行」→ 顶栏
 * 「全局」→ 每步推进时钟并刷新；【时钟】累计 999 毫秒 → 1 秒 → 59 秒 → 60 秒 → 59 分 59 秒 → 1 小时。
 * 预期：已用文字按 README 时长规则落在正确一侧——999 毫秒「不足 1 秒」、1 秒与 59 秒「N 秒」、
 * 60 秒「1 分 00 秒」、59 分 59 秒「59 分 59 秒」、1 小时「1 小时 00 分」；本轮累计已用同步，
 * 且每次都带「已用」。
 * 单号：REQ-20261204-001（SPEC-02）。
 */
test('SC-13 时长文字在秒、分、时的分界上落在正确一侧', async function testStageDurationTextBoundaries(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => { for (const proc of gate.splice(0)) f_finishStack(proc, f_TAP_OK); });
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) { f_setupStackCommands({ fs, calls, gate }); } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  await f_openCronTab(f);
  await f_startRun(f);
  await f_openGlobal(f);
  const steps = [
    [999, '不足 1 秒', '不足 1 秒'],
    [1, '1 秒', '1 秒'],
    [58_000, '59 秒', '59 秒'],
    [1_000, '1 分 00 秒', '1 分 00 秒'],
    [3_539_000, '59 分 59 秒', '59 分 59 秒'],
    [1_000, '1 小时 00 分', '1 小时 00 分'],
  ];
  for (const [advanceMs, lintText, headText] of steps) {
    await liteTimer.t_advanceMs(advanceMs);
    await f_refresh(f);
    for (const [entry, block] of [['全局弹窗', f_globalStages(f)], ['任务模块', f_runsStages(f)]]) {
      const view = await f_stageTexts(block);
      assert.ok(view.lint && view.whole, `${entry}：运行中应显示阶段列表：${JSON.stringify(view)}`);
      assert.ok(view.lint.includes('进行中'), `${entry}：静态检查应仍进行中：${view.lint}`);
      assert.equal(view.lint.slice(view.lint.indexOf('已用')), `已用 ${lintText}`, `${entry}：推进 ${advanceMs} 毫秒后静态检查已用文字应为「已用 ${lintText}」：${view.lint}`);
      assert.ok(view.whole.includes(`· 已用 ${headText}`), `${entry}：累计已用应为「已用 ${headText}」：${view.whole}`);
    }
  }
  assert.equal(f_stage(f, 'lint')?.durationMs ?? null, null, '阶段未结束时账本不提前写耗时');
  assert.deepEqual(calls, [['eslint', '.']], '闸门首段（lint 进程）全程挂起未释放，lint 通过前测试进程不得启动（REQ-20261209-001 SPEC-01：先 lint 通过后再跑测试）');
});

/**
 * 场景：npm 的 test 脚本标题行被切在两个输出数据块之间（前半块「> demo-pro」，隔 5 秒才到后半块
 * 「ject@1.0.0 test」），中间夹着时钟推进。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身挂起，分两块写入被切开的标题行，再释放为
 * 通过的 TAP；【界面】任务行「立即运行」→ 顶栏「全局」；【时钟】开始后推进 20 秒写前半块，再推进
 * 5 秒写后半块。
 * 预期：前半块到达后仍是静态检查进行中（半行不算起点标志）；后半块补齐完整标题行的那一刻才判定
 * 进入全量测试——静态检查通过、耗时 25 秒，全量测试开始于第 25 秒；界面显示静态检查通过 25 秒。
 * 单号：REQ-20261204-001（SPEC-10）。
 * BUG-20261217-009 修订：前一例开板装配失败时本例会重新驱动共享虚拟时钟（BUG-20261211-008
 * 机制），冻结纪元不再是运行开始时刻；绝对时刻断言改为「受理锚点（本轮 startedAt）+ 受控推进量」
 * 口径（沿用 BUG-20261211-010 已人工确认的锚点口径），进程窗口语义与推进量断言不变。
 */
test('SC-14 lint进程结束时判定全量测试开始（进程边界）', async function testLintProcessCloseStartsTestStage(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => { for (const proc of gate.splice(0)) f_finishStack(proc, f_TAP_OK); });
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) { f_setupStackCommands({ fs, calls, gate }); } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  await f_openCronTab(f);
  await f_startRun(f);
  // 受理时刻锚点（BUG-20261217-009 修订）：开板装配推进共享虚拟时钟后运行开始时刻不早于冻结纪元，
  // 阶段起止以此为基准按受控推进量推算
  const runStart = f_runs(f)[0].startedAt;
  assert.ok(Date.parse(runStart) >= Date.parse(f_T0), `受理时刻应不早于冻结纪元：${runStart}`);
  // 输入：推进 20 秒（REQ-20261209-001 修订：阶段分界改按进程边界，输出标志口径取消）
  await liteTimer.t_advanceMs(20_000);
  await f.environment.http.request('GET', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  // 预期 1：lint 进程运行期间全量测试仍等待中
  assert.equal(f_stage(f, 'lint')?.status, 'running', `lint 进程运行期间静态检查应记进行中：${JSON.stringify(f_runs(f)[0].stages)}`);
  assert.equal(f_stage(f, 'test')?.status, 'pending', '测试进程启动前全量测试仍等待中');
  // 输入：释放 lint 进程（退出码 0）——测试进程随即启动
  f_finishStack(gate.shift(), '', 0);
  await expect.poll(() => calls.length, { timeout: 10_000, message: '等待 test:coverage 进程启动（装配等待）' }).toBe(2);
  await expect.poll(() => f_stage(f, 'test')?.status, { message: '等待全量测试阶段开始（装配等待）' }).toBe('running');
  // 预期 2：以 lint 进程结束的时刻为界
  assert.equal(f_stage(f, 'lint')?.status, 'passed', 'lint 退出码 0 后静态检查应记通过');
  assert.equal(f_stage(f, 'lint')?.durationMs, 20_000, '静态检查耗时应算到 lint 进程结束的第 20 秒');
  assert.equal(f_stage(f, 'lint')?.finishedAt, f_AT(20_000, runStart), '静态检查结束时间应为受理后第 20 秒（lint 进程结束时刻）');
  assert.equal(f_stage(f, 'test')?.startedAt, f_AT(20_000, runStart), '全量测试开始时间应为测试进程启动时刻');
  await f_openGlobal(f);
  const running = await f_stageTexts(f_globalStages(f));
  assert.ok(running.lint && running.test, `运行中全局弹窗应显示阶段列表：${JSON.stringify(running)}`);
  assert.ok(running.lint.includes('通过') && running.lint.includes('20 秒'), `静态检查行应显示通过与 20 秒：${running.lint}`);
  // 输入：释放测试进程
  f_finishStack(gate.shift(), f_TAP_OK);
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行结束（装配等待）' }).toBe('ok');
  assert.equal(f_stage(f, 'test')?.status, 'passed', '全量测试成功应记通过');
  assert.equal(f_stage(f, 'lint')?.durationMs, 20_000, '结束后静态检查耗时保留为 20 秒');
  f_assertTwoSegmentCalls(calls, '两段编排先 lint 后 test:coverage 各一次（REQ-20261209-001 修订，不再执行 npm test）');
});

/**
 * 场景：npm 先为 pretest 与 lint 两个脚本打印标题行（脚本名不是 test），随后 lint 报错、lint 进程
 * 非零退出（REQ-20261209-001 两段编排：退出码 1 落 SPEC-02 lint 失败分支），测试没有开始。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身先挂起并输出 pretest / lint 标题行，12 秒后
 * 释放为退出码 1 的 lint 报错；【界面】任务行「立即运行」→ 推进时钟并刷新 → 顶栏「全局」；【时钟】
 * 释放前推进 12 秒。
 * 预期：pretest / lint 标题行不会被当成全量测试起点——期间账本仍是静态检查进行中、全量测试等待中，
 * 界面静态检查行显示「已用 12 秒」；结束后静态检查记失败（耗时 12 秒、有开始时间），全量测试与
 * 失败重跑未执行（无开始时间与耗时），汇总失败；界面后两行显示未执行，没有等待中。
 * 单号：REQ-20261204-001（SPEC-06 / SPEC-10）。
 */
test('SC-15 lint段报错非零退出时测试不启动', async function testLintFailureKeepsTestStagePending(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => { for (const proc of gate.splice(0)) f_finishStack(proc, ''); });
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) { f_setupStackCommands({ fs, calls, gate }); } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  await f_openCronTab(f);
  await f_startRun(f);
  // 受理时刻锚点（BUG-20261217-009 修订）：前一例装配失败时本例开板会重新驱动共享虚拟时钟，
  // 静态检查开始时间按本轮受理锚点断言，不再对冻结纪元做精确相等
  const runStart = f_runs(f)[0].startedAt;
  assert.ok(Date.parse(runStart) >= Date.parse(f_T0), `受理时刻应不早于冻结纪元：${runStart}`);
  // 输入：npm 输出 pretest / lint 标题行
  gate[0].stdout.write(f_PRETEST_BANNERS);
  await liteTimer.t_advanceMs(12_000);
  await f.environment.http.request('GET', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  await f_refresh(f);
  // 预期 1：仍在静态检查阶段
  assert.equal(f_stage(f, 'test')?.status, 'pending', `pretest / lint 标题行不应让全量测试开始：${JSON.stringify(f_runs(f)[0].stages)}`);
  assert.equal(f_stage(f, 'lint')?.status, 'running', 'pretest / lint 标题行之后静态检查仍进行中');
  const running = await f_stageTexts(f_runsStages(f));
  assert.ok(running.lint, `运行中任务模块应显示阶段列表：${JSON.stringify(running)}`);
  assert.ok(running.lint.includes('进行中') && running.lint.includes('已用 12 秒'), `静态检查行应显示进行中、已用 12 秒：${running.lint}`);
  // 输入：lint 报错、非零退出
  f_finishStack(gate.shift(), '✖ 1 problem (1 error, 0 warnings)\n', 1);
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行结束（装配等待）' }).toBe('failed');
  await f_refresh(f);
  await f_openGlobal(f);
  // 预期 2：静态检查失败且保留开始时间与耗时；后两个阶段未执行
  assert.equal(f_runs(f)[0].lint?.ok, false, `既有判定不变：这是 lint 失败：${JSON.stringify(f_runs(f)[0].lint)}`);
  assert.equal(f_stage(f, 'lint')?.status, 'failed', `lint 失败后静态检查应记失败：${JSON.stringify(f_runs(f)[0].stages)}`);
  assert.equal(f_stage(f, 'lint')?.startedAt, runStart, '静态检查应保留开始时间（等于本轮受理锚点）');
  assert.equal(f_stage(f, 'lint')?.durationMs, 12_000, '静态检查耗时应为 12 秒');
  assert.equal(f_stage(f, 'test')?.status, 'not-run', '全量测试未执行');
  assert.equal(f_stage(f, 'test')?.startedAt ?? null, null, '未执行的全量测试不应有开始时间');
  assert.equal(f_stage(f, 'test')?.durationMs ?? null, null, '未执行的全量测试不应有耗时');
  assert.equal(f_stage(f, 'rerun')?.status, 'not-run', '失败重跑未执行');
  assert.equal(f_stage(f, 'rerun')?.durationMs ?? null, null, '未执行的失败重跑不应有耗时');
  assert.equal(f_stage(f, 'summary')?.status, 'failed', '汇总结果应记失败');
  const view = await f_stageTexts(f_globalStages(f));
  assert.ok(view.whole && view.lint && view.test && view.rerun && view.summary, `结束后全局弹窗应显示完整四行的阶段列表：${JSON.stringify(view)}`);
  assert.ok(view.lint.includes('失败') && view.lint.includes('12 秒'), `静态检查行应显示失败与 12 秒：${view.lint}`);
  assert.ok(view.test.includes('未执行') && !view.test.includes('等待中'), `全量测试行应显示未执行：${view.test}`);
  assert.ok(view.rerun.includes('未执行') && !view.rerun.includes('等待中'), `失败重跑行应显示未执行：${view.rerun}`);
  assert.ok(view.summary.includes('失败'), `汇总结果行应显示失败：${view.summary}`);
  assert.deepEqual(calls, [['eslint', '.']], 'lint 段非零退出即失败收尾，测试进程不得启动（REQ-20261209-001 SPEC-02：lint 失败时不跑测试，无失败重跑）');
});

/**
 * 场景：测试段退出码为 1，但输出里没有任何失败用例、TAP 汇总是「失败 0」（没有需要重跑的保留失败）。
 * 输入：【文件】一条启用的定时任务、无运行记录；【命令】npm 替身退出码 1、输出全部通过的 TAP；
 * 【界面】任务行「立即运行」→ 顶栏「全局」；【时钟】不推进。
 * 预期：全量测试记有失败（退出码非 0 且测试已开始）；失败重跑记无需重跑（没有保留失败，不发起
 * 重跑）；汇总结果与本次运行结果一致记通过；界面显示有失败 / 无需重跑 / 通过；既有行为不变——
 * 不自动提 Bug、两段编排照常先 lint 后 test:coverage 各一次（REQ-20261209-001）。
 * 单号：REQ-20261204-001（SPEC-05）。
 */
test('SC-16 退出码非0但无保留失败时重跑记无需重跑且汇总通过', async function testNoKeptFailureMarksRerunNotNeeded(t) {
  await f_mockClock(t);
  const calls = [];
  let rerun = null;
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupStackCommands({ fs, calls, exitCode: 1, stdout: f_TAP_OK });
    rerun = f_setupRerunGates(t); // setup 晚于卷装配：node 命令此时才在命令登记表里
  } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  assert.equal(f_bugCount(f), 0, '操作前不应有自动登记的 Bug');
  // 输入：任务行点「立即运行」（运行瞬间结束，不等运行中指示）
  await f_openCronTab(f);
  await f.page.locator('#runsView [data-task-id]').getByRole('button', { name: `立即运行：${f_TASK_NAME}`, exact: true }).click();
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行结束（装配等待）' }).not.toBe('running');
  await f_refresh(f);
  await f_openGlobal(f);
  // 预期 1：账本
  assert.equal(f_runs(f)[0].status, 'ok', `没有保留失败时运行应记通过：${JSON.stringify(f_runs(f)[0].summary)}`);
  assert.equal(f_stage(f, 'test')?.status, 'had-failures', `退出码非 0 且测试已开始，全量测试应记有失败：${JSON.stringify(f_runs(f)[0].stages)}`);
  assert.equal(f_stage(f, 'rerun')?.status, 'not-needed', '没有需要重跑的保留失败时失败重跑应记无需重跑');
  assert.equal(f_stage(f, 'rerun')?.startedAt ?? null, null, '无需重跑的阶段不应有开始时间');
  assert.equal(f_stage(f, 'summary')?.status, 'passed', '汇总结果应与运行结果一致记通过');
  assert.equal(rerun.calls.length, 0, '没有保留失败时不发起重跑');
  // 预期 2：界面
  const view = await f_stageTexts(f_globalStages(f));
  assert.ok(view.whole && view.test && view.rerun && view.summary, `结束后全局弹窗应显示完整四行的阶段列表：${JSON.stringify(view)}`);
  assert.ok(view.test.includes('有失败'), `全量测试行应显示有失败：${view.test}`);
  assert.ok(view.rerun.includes('无需重跑') && !view.rerun.includes('未执行'), `失败重跑行应显示无需重跑：${view.rerun}`);
  assert.ok(view.summary.includes('通过'), `汇总结果行应显示通过：${view.summary}`);
  // 不变：既有行为
  assert.equal(f_bugCount(f), 0, '既有行为不变：没有保留失败不自动提 Bug');
  f_assertTwoSegmentCalls(calls, '两段编排先 lint 后 test:coverage 各一次（REQ-20261209-001 修订，不再执行 npm test）');
});

/**
 * 场景：定时测试已进入全量测试阶段（静态检查 30 秒后进入），全量测试进行到第 20 秒时在任务行点
 * 「终止」并二次确认，之后释放挂起的 npm 进程（迟到的成功结果）。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身两段共用闸门（REQ-20261209-001：先释放 lint
 * 进程进入全量测试，测试段挂起）；【界面】任务行
 * 「立即运行」→ 任务行「终止」→ 确认框「终止」→ 顶栏「全局」→ 释放 npm；【时钟】进入全量测试前
 * 推进 30 秒，终止前再推进 20 秒。
 * 预期：终止后全量测试记已终止，耗时停在 20 秒；静态检查保持通过 30 秒不被改写；失败重跑与汇总
 * 结果未执行；界面全量测试行显示已终止与 20 秒、静态检查行显示通过与 30 秒，没有进行中与已用；
 * 迟到的成功结果不改写任何阶段记录。
 * 单号：REQ-20261204-001（SPEC-07）。
 */
test('SC-17 全量测试阶段人工终止时该阶段记为已终止', async function testAbortDuringTestStageKeepsEarlierStage(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => { for (const proc of gate.splice(0)) f_finishStack(proc, f_TAP_OK); });
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) { f_setupStackCommands({ fs, calls, gate }); } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  const row = await (async () => { await f_openCronTab(f); return f_startRun(f); })();
  // 受理时刻锚点（BUG-20261217-009 修订）：前一例装配失败时本例开板会重新驱动共享虚拟时钟，
  // 阶段结束时间按本轮受理锚点 + 受控推进量断言
  const runStart = f_runs(f)[0].startedAt;
  assert.ok(Date.parse(runStart) >= Date.parse(f_T0), `受理时刻应不早于冻结纪元：${runStart}`);
  // 输入：进入全量测试（REQ-20261209-001 修订：释放 lint 进程即进入全量测试）
  await liteTimer.t_advanceMs(30_000);
  f_finishStack(gate.shift(), '', 0);
  await expect.poll(() => calls.length, { timeout: 10_000, message: '等待 test:coverage 进程启动（装配等待）' }).toBe(2);
  await expect.poll(() => f_stage(f, 'test')?.status, { message: '等待全量测试阶段开始（装配等待）' }).toBe('running');
  await liteTimer.t_advanceMs(20_000);
  await f_refresh(f);
  const before = await f_stageTexts(f_runsStages(f));
  assert.ok(before.test, `终止前任务模块应显示阶段列表：${JSON.stringify(before)}`);
  assert.ok(before.test.includes('进行中') && before.test.includes('已用 20 秒'), `终止前全量测试行应显示进行中、已用 20 秒：${before.test}`);
  // 输入：任务行「终止」→ 二次确认
  await row.getByRole('button', { name: '终止', exact: true }).click();
  await f.page.getByRole('dialog').getByRole('button', { name: '终止', exact: true }).click();
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待终止落账（装配等待）' }).toBe('aborted');
  // 预期 1：账本
  assert.equal(f_stage(f, 'test')?.status, 'aborted', `人工终止后全量测试应记已终止：${JSON.stringify(f_runs(f)[0].stages)}`);
  assert.equal(f_stage(f, 'test')?.durationMs, 20_000, '全量测试耗时应停在终止时刻的 20 秒');
  assert.equal(f_stage(f, 'test')?.finishedAt, f_AT(50_000, runStart), '全量测试结束时间应为终止时刻');
  assert.equal(f_stage(f, 'lint')?.status, 'passed', '已出结论的静态检查不应被终止改写');
  assert.equal(f_stage(f, 'lint')?.durationMs, 30_000, '静态检查耗时应保持 30 秒');
  assert.equal(f_stage(f, 'rerun')?.status, 'not-run', '终止后失败重跑未执行');
  assert.equal(f_stage(f, 'summary')?.status, 'not-run', '终止后汇总结果未执行');
  await liteTimer.t_advanceMs(600_000);
  await f_refresh(f);
  await f_openGlobal(f);
  // 预期 2：界面
  const after = await f_stageTexts(f_globalStages(f));
  assert.ok(after.whole && after.lint && after.test, `终止后全局弹窗应显示阶段列表：${JSON.stringify(after)}`);
  assert.ok(after.test.includes('已终止') && after.test.includes('20 秒') && !after.test.includes('已用'), `终止后全量测试行应显示已终止与 20 秒：${after.test}`);
  assert.ok(after.lint.includes('通过') && after.lint.includes('30 秒'), `终止后静态检查行应保持通过与 30 秒：${after.lint}`);
  assert.ok(!after.whole.includes('进行中') && !after.whole.includes('已用'), `终止后不应再有进行中与已用：${after.whole}`);
  // 输入：释放挂起的 npm 进程——迟到的成功结果到达；一次接口往返确保迟到回调已处理完
  f_finishStack(gate.shift(), f_TAP_OK);
  await f.environment.http.request('GET', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  // 预期 3：迟到的结果不改写阶段记录
  assert.equal(f_runs(f)[0]?.status, 'aborted', '迟到的结果不得改写已人工终止的运行状态');
  assert.equal(f_stage(f, 'test')?.status, 'aborted', '迟到的成功结果不得把已终止的全量测试改为通过');
  assert.equal(f_stage(f, 'test')?.durationMs, 20_000, '已终止阶段的耗时保持在终止时刻');
  assert.equal(f_stage(f, 'summary')?.status, 'not-run', '迟到的结果不得把未执行的汇总结果改为通过');
  f_assertTwoSegmentCalls(calls, '终止发生在测试段进行中，两段进程均已启动；终止后不得再派生新进程（REQ-20261209-001 两段编排修订）');
});

/**
 * 场景：全量测试有一条偶发失败用例，进入第 1 轮重跑的第 1 个文件后被闸门挂住；重跑进行到 70 秒时
 * 查看界面，随后放行为通过。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身退出码 1、含一条失败的 TAP；重跑闸门放行为
 * 通过的 TAP；【界面】任务行「立即运行」→ 顶栏「全局」；【时钟】重跑挂起期间推进 70 秒。
 * 预期：重跑进行中该行显示轮次与文件进度以及「已用 1 分 10 秒」，上方累计已用同为 1 分 10 秒；
 * 放行后失败重跑的耗时固定为 70 秒（开始时间为进入重跑的时刻、结束时间为放行时刻），界面显示
 * 「1 分 10 秒」且不再带「已用」；重跑后通过、汇总通过。
 * 单号：REQ-20261204-001（SPEC-02 / SPEC-04）。
 */
test('SC-18 失败重跑阶段显示已用并在结束后保留耗时', async function testRerunStageElapsedAndFixedDuration(t) {
  await f_mockClock(t);
  const calls = [];
  let rerun = null;
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupStackCommands({ fs, calls, exitCode: 1, stdout: f_tapOneFlaky('SC-18 偶发失败用例', '/mock/project/scripts/tests/stage-flaky.test.mjs') });
    rerun = f_setupRerunGates(t); // setup 晚于卷装配：node 命令此时才在命令登记表里
  } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  await f_openCronTab(f);
  await f_startRun(f);
  // 受理时刻锚点（BUG-20261217-009 修订）：前一例装配失败时本例开板会重新驱动共享虚拟时钟，
  // 重跑开始与结束时间按本轮受理锚点 + 受控推进量断言
  const runStart = f_runs(f)[0].startedAt;
  assert.ok(Date.parse(runStart) >= Date.parse(f_T0), `受理时刻应不早于冻结纪元：${runStart}`);
  await expect.poll(() => rerun.calls.length, { message: '等待重跑调用（装配等待）' }).toBe(1);
  // 输入：重跑挂起期间推进 70 秒
  await liteTimer.t_advanceMs(70_000);
  await f_refresh(f);
  await f_openGlobal(f);
  // 预期 1：进行中的重跑显示轮次、文件进度与已用时间
  assert.equal(f_stage(f, 'rerun')?.status, 'running', `账本应记失败重跑进行中：${JSON.stringify(f_runs(f)[0].stages)}`);
  assert.equal(f_stage(f, 'rerun')?.startedAt, runStart, '首轮失败即进入重跑、时钟未推进，重跑开始时间应为运行开始时刻');
  const running = await f_stageTexts(f_globalStages(f));
  assert.ok(running.rerun && running.whole, `运行中全局弹窗应显示阶段列表：${JSON.stringify(running)}`);
  assert.ok(running.rerun.includes('进行中') && running.rerun.includes('第 1 轮 · 第 1 / 1 个文件'), `失败重跑行应显示进行中与第 1 轮 · 第 1 / 1 个文件：${running.rerun}`);
  assert.equal(running.rerun.slice(running.rerun.indexOf('已用')), '已用 1 分 10 秒', `失败重跑行的已用应为 1 分 10 秒：${running.rerun}`);
  assert.ok(running.whole.includes('· 已用 1 分 10 秒'), `累计已用应为 1 分 10 秒：${running.whole}`);
  // 输入：放行重跑——转通过
  rerun.gates[0].resolve({ status: 0, stdout: ['TAP version 13', 'ok 1 - SC-18 偶发失败用例', '# tests 1', '# pass 1', '# fail 0', ''].join('\n'), stderr: '' });
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行结束（装配等待）' }).toBe('ok');
  await f_refresh(f);
  // 预期 2：重跑耗时固定
  assert.equal(f_stage(f, 'rerun')?.status, 'passed-after-rerun', `重跑转通过后失败重跑应记重跑后通过：${JSON.stringify(f_stage(f, 'rerun'))}`);
  assert.equal(f_stage(f, 'rerun')?.durationMs, 70_000, '失败重跑耗时应固定为 70 秒');
  assert.equal(f_stage(f, 'rerun')?.finishedAt, f_AT(70_000, runStart), '失败重跑结束时间应为放行时刻');
  const done = await f_stageTexts(f_globalStages(f));
  assert.ok(done.rerun && done.summary, `结束后全局弹窗应显示阶段列表：${JSON.stringify(done)}`);
  assert.ok(done.rerun.includes('重跑后通过') && done.rerun.includes('1 分 10 秒') && !done.rerun.includes('已用') && !done.rerun.includes('轮'), `结束后失败重跑行应显示重跑后通过与 1 分 10 秒：${done.rerun}`);
  assert.ok(done.summary.includes('通过'), `汇总结果行应显示通过：${done.summary}`);
  assert.equal(rerun.calls.length, 1, '重跑命令恰一次');
  f_assertTwoSegmentCalls(calls, '两段编排先 lint 后 test:coverage 各一次（REQ-20261209-001 修订，不再执行 npm test）');
});

/**
 * 场景：定时测试已进入失败重跑（第 1 轮 · 第 1 / 1 个文件），重跑进行到第 70 秒时在任务行点「终止」
 * 并二次确认；之后放行被挂住的重跑进程（迟到的转通过结果）。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身退出码 1、含一条失败的 TAP；重跑闸门挂起，
 * 终止后放行为通过；【界面】任务行「立即运行」→ 任务行「终止」→ 确认框「终止」→ 顶栏「全局」；
 * 【时钟】终止前推进 70 秒。
 * 预期：终止后失败重跑记已终止，耗时停在 70 秒，轮次与文件进度保留；静态检查通过、全量测试有失败
 * 不被改写；汇总结果未执行；界面失败重跑行显示已终止与 1 分 10 秒，没有进行中与已用；迟到的转通过
 * 结果不改写阶段记录，也不把运行改成通过、不自动提 Bug。
 * 单号：REQ-20261204-001（SPEC-07）。
 */
test('SC-19 失败重跑阶段人工终止时重跑记为已终止', async function testAbortDuringRerunStageMarksRerunAborted(t) {
  await f_mockClock(t);
  const calls = [];
  let rerun = null;
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupStackCommands({ fs, calls, exitCode: 1, stdout: f_tapOneFlaky('SC-19 偶发失败用例', '/mock/project/scripts/tests/stage-flaky2.test.mjs') });
    rerun = f_setupRerunGates(t); // setup 晚于卷装配：node 命令此时才在命令登记表里
  } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  assert.equal(f_bugCount(f), 0, '操作前不应有自动登记的 Bug');
  const row = await (async () => { await f_openCronTab(f); return f_startRun(f); })();
  // 受理时刻锚点（BUG-20261217-009 修订）：前一例装配失败时本例开板会重新驱动共享虚拟时钟，
  // 重跑结束时间按本轮受理锚点 + 受控推进量断言
  const runStart = f_runs(f)[0].startedAt;
  assert.ok(Date.parse(runStart) >= Date.parse(f_T0), `受理时刻应不早于冻结纪元：${runStart}`);
  await expect.poll(() => rerun.calls.length, { message: '等待重跑调用（装配等待）' }).toBe(1);
  await liteTimer.t_advanceMs(70_000);
  await f_refresh(f);
  const before = await f_stageTexts(f_runsStages(f));
  assert.ok(before.rerun, `终止前任务模块应显示阶段列表：${JSON.stringify(before)}`);
  assert.ok(before.rerun.includes('进行中') && before.rerun.includes('第 1 轮 · 第 1 / 1 个文件'), `终止前失败重跑行应显示进行中与轮次进度：${before.rerun}`);
  // 输入：任务行「终止」→ 二次确认
  await row.getByRole('button', { name: '终止', exact: true }).click();
  await f.page.getByRole('dialog').getByRole('button', { name: '终止', exact: true }).click();
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待终止落账（装配等待）' }).toBe('aborted');
  // 预期 1：账本
  assert.equal(f_stage(f, 'rerun')?.status, 'aborted', `人工终止后失败重跑应记已终止：${JSON.stringify(f_runs(f)[0].stages)}`);
  assert.equal(f_stage(f, 'rerun')?.durationMs, 70_000, '失败重跑耗时应停在终止时刻的 70 秒');
  assert.equal(f_stage(f, 'rerun')?.finishedAt, f_AT(70_000, runStart), '失败重跑结束时间应为终止时刻');
  assert.equal(f_stage(f, 'rerun')?.round, 1, '终止后保留当时的轮次');
  assert.equal(f_stage(f, 'rerun')?.fileIndex, 1, '终止后保留当时的文件序号');
  assert.equal(f_stage(f, 'lint')?.status, 'passed', '已出结论的静态检查不应被终止改写');
  assert.equal(f_stage(f, 'test')?.status, 'had-failures', '已出结论的全量测试不应被终止改写');
  assert.equal(f_stage(f, 'summary')?.status, 'not-run', '终止后汇总结果未执行');
  // 预期 2：界面
  await f_openGlobal(f);
  const after = await f_stageTexts(f_globalStages(f));
  assert.ok(after.whole && after.rerun, `终止后全局弹窗应显示阶段列表：${JSON.stringify(after)}`);
  assert.ok(after.rerun.includes('已终止') && after.rerun.includes('1 分 10 秒') && !after.rerun.includes('已用'), `终止后失败重跑行应显示已终止与 1 分 10 秒：${after.rerun}`);
  assert.ok(after.test.includes('有失败'), `全量测试行应保持有失败：${after.test}`);
  assert.ok(!after.whole.includes('进行中') && !after.whole.includes('已用'), `终止后不应再有进行中与已用：${after.whole}`);
  // 输入：放行被挂住的重跑进程——迟到的转通过结果到达；一次接口往返确保迟到回调已处理完
  rerun.gates[0].resolve({ status: 0, stdout: ['TAP version 13', 'ok 1 - SC-19 偶发失败用例', '# tests 1', '# pass 1', '# fail 0', ''].join('\n'), stderr: '' });
  await f.environment.http.request('GET', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  // 预期 3：迟到的结果不改写
  assert.equal(f_runs(f)[0]?.status, 'aborted', '迟到的转通过结果不得改写已人工终止的运行状态');
  assert.equal(f_stage(f, 'rerun')?.status, 'aborted', '迟到的转通过结果不得把已终止的重跑改为重跑后通过');
  assert.equal(f_stage(f, 'rerun')?.durationMs, 70_000, '已终止阶段的耗时保持在终止时刻');
  assert.equal(f_stage(f, 'summary')?.status, 'not-run', '迟到的结果不得把未执行的汇总结果改为通过');
  assert.equal(f_bugCount(f), 0, '终止后不自动提 Bug');
  assert.equal(rerun.calls.length, 1, '终止后不再发起新的重跑');
});

/**
 * 场景：看板服务重启后，账本里留着一条「运行中」的记录——重启前已写入阶段记录（静态检查 5 秒通过，
 * 全量测试从 1 小时 02 分 45 秒前开始、仍在进行），本轮开始于 1 小时 02 分 50 秒之前。
 * 输入：【文件】一条启用的定时任务 + 一条带阶段记录的运行中运行记录（没有对应的在途进程）；
 * 【界面】任务模块「定时任务」页签 → 顶栏「全局」→ 推进 38 秒再刷新。
 * 预期：两个入口照常显示该阶段与已用时间——静态检查通过 5 秒、全量测试进行中、已用 1 小时 02 分，
 * 上方「开始 <时刻> · 已用 1 小时 02 分」；推进 38 秒后两个已用都递增到 1 小时 03 分，已结束的
 * 静态检查保持 5 秒不变；不出现报错或「未记录」占位。
 * 单号：REQ-20261204-001（SPEC-04）。
 */
test('SC-20 服务重启后遗留的运行中记录照常显示阶段与已用时间', async function testOrphanRunningRecordAfterRestartStillShowsStage(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedOrphanRunning, setup({ fs }) { f_setupStackCommands({ fs, calls }); } });
  assert.deepEqual(f_runs(f)[0]?.id, 'cr-orphan-1', '基线：账本里有一条带阶段记录的运行中记录');
  assert.equal(f_runs(f)[0].status, 'running', '基线：该记录仍是运行中');
  await f_openCronTab(f);
  const startText = await f_clockText(f, f_AT(-3_770_000));
  const testStartText = await f_clockText(f, f_AT(-3_765_000));
  // 预期 1：任务模块照常显示阶段与已用时间
  const runs = await f_stageTexts(f_runsStages(f));
  assert.ok(runs.whole && runs.lint && runs.test && runs.rerun && runs.summary, `任务模块应显示完整四行的阶段列表：${JSON.stringify(runs)}`);
  assert.ok(runs.lint.includes('通过') && runs.lint.includes('5 秒') && runs.lint.includes(startText), `静态检查行应显示通过 5 秒：${runs.lint}`);
  assert.ok(runs.test.includes('进行中') && runs.test.includes(`已用 1 小时 02 分`) && runs.test.includes(testStartText), `全量测试行应显示进行中、已用 1 小时 02 分：${runs.test}`);
  assert.ok(runs.rerun.includes('等待中') && runs.summary.includes('等待中'), `后续阶段应显示等待中：${JSON.stringify(runs)}`);
  assert.ok(runs.whole.includes(`开始 ${startText} · 已用 1 小时 02 分`), `上方应显示本轮开始时间与累计已用：${runs.whole}`);
  // 输入：打开全局面板，推进 38 秒并刷新
  await f_openGlobal(f);
  await liteTimer.t_advanceMs(38_000);
  await f_refresh(f);
  // 预期 2：全局弹窗一致，已用时间随服务端时钟继续走
  const global = await f_stageTexts(f_globalStages(f));
  assert.ok(global.whole && global.lint && global.test, `全局弹窗应显示阶段列表：${JSON.stringify(global)}`);
  assert.ok(global.lint.includes('5 秒') && !global.lint.includes('已用'), `静态检查行应保持通过 5 秒：${global.lint}`);
  assert.ok(global.test.includes('进行中') && global.test.includes('已用 1 小时 03 分'), `推进 38 秒后全量测试已用应为 1 小时 03 分：${global.test}`);
  assert.ok(global.whole.includes(`开始 ${startText} · 已用 1 小时 03 分`), `推进 38 秒后累计已用应为 1 小时 03 分：${global.whole}`);
  assert.ok(!global.whole.includes('未记录') && !global.whole.includes('读取失败'), `不应出现未记录占位或读取失败：${global.whole}`);
  assert.equal(calls.length, 0, '查看遗留记录不触发新的 npm test');
});

/**
 * 场景：两段编排下输出里没有任何 TAP / 标题行标志的成功运行结束后（REQ-20261209-001：阶段分界改按
 * 进程边界，输出不再参与判定，「分界未识别 → 耗时未记录」态取消，同族 cron-stage-marker SC-09 口径），
 * 切到英文在全局弹窗回看阶段列表。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身 lint 段即时通过，测试段以退出码 0 输出非 TAP
 * 的成功文字；【界面】任务行「立即运行」→ 顶栏语言按钮切英文 → 顶栏「全局」。
 * 预期：英文下四个阶段名与结论完整显示英文——Lint / Passed / Under 1s、Full test run / Passed /
 * Under 1s（两段耗时取自各自进程窗口，不再出现 Not recorded 占位）、Failure rerun / Not needed、
 * Final result / Passed，阶段列表里不残留汉字。
 * 单号：REQ-20261204-001（SPEC-09）；修订依据 REQ-20261209-001（SPEC-01）。
 */
test('SC-21 英文下阶段结论与未记录占位完整显示英文', async function testEnglishStageConclusionAndNotRecorded(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) { f_setupStackCommands({ fs, calls, stdout: f_PLAIN_OK }); } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  await f_openCronTab(f);
  await f.page.locator('#runsView [data-task-id]').getByRole('button', { name: `立即运行：${f_TASK_NAME}`, exact: true }).click();
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行结束（装配等待）' }).toBe('ok');
  // 输入：切到英文后打开全局面板
  await f.page.locator('#btnLang').click();
  await f_refresh(f);
  await f_openGlobal(f);
  const view = await f_stageTexts(f_globalStages(f));
  assert.ok(view.whole && view.lint && view.test && view.rerun && view.summary, `英文下全局弹窗应显示完整四行的阶段列表：${JSON.stringify(view)}`);
  assert.ok(view.lint.includes('Lint') && view.lint.includes('Passed') && view.lint.includes('Under 1s') && !view.lint.includes('Not recorded'), `英文静态检查行应为 Lint / Passed / Under 1s（进程窗口耗时，无未记录占位）：${view.lint}`);
  assert.ok(view.test.includes('Full test run') && view.test.includes('Passed') && view.test.includes('Under 1s') && !view.test.includes('Not recorded'), `英文全量测试行应为 Full test run / Passed / Under 1s（进程窗口耗时，无未记录占位）：${view.test}`);
  assert.ok(view.rerun.includes('Failure rerun') && view.rerun.includes('Not needed'), `英文失败重跑行应为 Failure rerun / Not needed：${view.rerun}`);
  assert.ok(view.summary.includes('Final result') && view.summary.includes('Passed'), `英文第四行（本轮结论）应为 Final result / Passed：${view.summary}`);
  assert.ok(!view.whole.includes('Not recorded'), `阶段分界改按进程边界后不应再出现未记录占位（REQ-20261209-001）：${view.whole}`);
  assert.ok(!f_HAN.test(view.whole), `英文下阶段列表不应残留汉字：${view.whole}`);
});

/**
 * 场景：定时测试运行中（静态检查 38 秒通过、全量测试已用 1 小时 02 分）先切到英文，之后时钟继续
 * 走 1 分钟并刷新页面。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身挂起，写入 test 脚本标题行；【界面】任务行
 * 「立即运行」→ 顶栏语言按钮切英文 → 推进时钟并刷新 → 顶栏「全局」；【时钟】进入全量测试前推进
 * 38 秒，进入后推进 1 小时 02 分 50 秒，切英文后再推进 1 分钟。
 * 预期：英文下已用文字是英文的小时级写法（Elapsed 1h 03m），刷新后仍为英文并递增——累计
 * 「Elapsed 1h 04m」、全量测试「Elapsed 1h 03m」、静态检查「38s」，阶段列表里不残留汉字；
 * 全局弹窗与任务模块一致。
 * 单号：REQ-20261204-001（SPEC-09 / SPEC-02）。
 */
test('SC-22 英文下小时级已用时间随刷新更新且不残留汉字', async function testEnglishHourLevelElapsedSurvivesRefresh(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => { for (const proc of gate.splice(0)) f_finishStack(proc, f_TAP_OK); });
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) { f_setupStackCommands({ fs, calls, gate }); } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  await f_openCronTab(f);
  await f_startRun(f);
  await liteTimer.t_advanceMs(38_000);
  f_finishStack(gate.shift(), '', 0);
  await expect.poll(() => calls.length, { timeout: 10_000, message: '等待 test:coverage 进程启动（装配等待）' }).toBe(2);
  await expect.poll(() => f_stage(f, 'test')?.status, { message: '等待全量测试阶段开始（装配等待）' }).toBe('running');
  await liteTimer.t_advanceMs(3_770_000);
  await f_refresh(f);
  // 输入：切到英文并刷新
  await f.page.locator('#btnLang').click();
  await f_refresh(f);
  const startText = await f_clockText(f, f_T0);
  const englishRuns = await f_stageTexts(f_runsStages(f));
  assert.ok(englishRuns.whole && englishRuns.lint && englishRuns.test, `英文下任务模块应显示阶段列表：${JSON.stringify(englishRuns)}`);
  assert.ok(englishRuns.whole.includes(`Started ${startText} · Elapsed 1h 03m`), `英文累计已用应为小时级写法 Elapsed 1h 03m：${englishRuns.whole}`);
  assert.ok(englishRuns.lint.includes('Passed') && englishRuns.lint.includes('38s'), `英文静态检查行应为 Passed / 38s：${englishRuns.lint}`);
  assert.ok(englishRuns.test.includes('In progress') && englishRuns.test.includes('Elapsed 1h 02m'), `英文全量测试行应为 In progress / Elapsed 1h 02m：${englishRuns.test}`);
  assert.ok(!f_HAN.test(englishRuns.whole), `英文下阶段列表不应残留汉字：${englishRuns.whole}`);
  // 输入：时钟再走 1 分钟并刷新
  await liteTimer.t_advanceMs(60_000);
  await f_refresh(f);
  const later = await f_stageTexts(f_runsStages(f));
  assert.ok(later.whole && later.test, `刷新后任务模块应仍显示阶段列表：${JSON.stringify(later)}`);
  assert.ok(later.whole.includes('Started') && later.whole.includes('Elapsed 1h 04m'), `刷新后英文累计已用应递增为 Elapsed 1h 04m：${later.whole}`);
  assert.ok(later.test.includes('In progress') && later.test.includes('Elapsed 1h 03m'), `刷新后英文全量测试已用应为 Elapsed 1h 03m：${later.test}`);
  assert.ok(later.lint.includes('Passed') && later.lint.includes('38s') && !later.lint.includes('Elapsed'), `刷新后英文静态检查行应保持 Passed / 38s：${later.lint}`);
  assert.ok(!f_HAN.test(later.whole), `刷新后英文阶段列表不应残留汉字：${later.whole}`);
  // 预期：全局面板一致
  await f_openGlobal(f);
  const global = await f_stageTexts(f_globalStages(f));
  assert.ok(global.whole && global.test, `英文下全局弹窗应显示阶段列表：${JSON.stringify(global)}`);
  assert.equal(global.whole, later.whole, '英文下两个入口的阶段进度文字应一致');
  f_assertTwoSegmentCalls(calls, '两段编排先 lint 后 test:coverage 各一次（REQ-20261209-001 修订，不再执行 npm test）');
});

/**
 * 场景：定时任务要启动 npm test 时进程启动失败（如环境里找不到 npm）。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身向子进程派发 error 事件（启动失败）；【界面】
 * 任务行「立即运行」→ 顶栏「全局」；【时钟】不推进。
 * 预期：按「未进入全量测试」处理——静态检查记失败（有开始时间与耗时 0），全量测试与失败重跑未执行，
 * 汇总失败；运行摘要说明启动失败；界面显示失败 / 未执行 / 未执行 / 失败，没有等待中与进行中。
 * 单号：REQ-20261204-001（SPEC-05）。
 */
test('SC-23 npm启动失败时按未进入全量测试记阶段结论', async function testNpmSpawnFailureMarksLintFailedAndRestNotRun(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) { f_setupStackCommands({ fs, calls, spawnError: new Error('spawn npm ENOENT') }); } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  await f_openCronTab(f);
  await f.page.locator('#runsView [data-task-id]').getByRole('button', { name: `立即运行：${f_TASK_NAME}`, exact: true }).click();
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行结束（装配等待）' }).not.toBe('running');
  // 受理时刻锚点（BUG-20261217-009 修订）：前一例装配失败时本例开板会重新驱动共享虚拟时钟，
  // 静态检查开始时间按本轮受理锚点断言，不再对冻结纪元做精确相等
  const runStart = f_runs(f)[0].startedAt;
  assert.ok(Date.parse(runStart) >= Date.parse(f_T0), `受理时刻应不早于冻结纪元：${runStart}`);
  await f_refresh(f);
  await f_openGlobal(f);
  // 独立事实：确实落在「启动失败」这一支
  assert.match(String(f_runs(f)[0].summary), /启动失败/, `运行摘要应说明启动失败：${f_runs(f)[0].summary}`);
  // 预期 1：账本
  assert.equal(f_runs(f)[0].status, 'failed', '启动失败的运行记失败');
  assert.equal(f_stage(f, 'lint')?.status, 'failed', `启动失败应按未进入全量测试处理、静态检查记失败：${JSON.stringify(f_runs(f)[0].stages)}`);
  assert.equal(f_stage(f, 'lint')?.startedAt, runStart, '静态检查应保留开始时间（等于本轮受理锚点）');
  assert.equal(f_stage(f, 'lint')?.durationMs, 0, '时钟未推进时静态检查耗时为 0');
  assert.equal(f_stage(f, 'test')?.status, 'not-run', '全量测试未执行');
  assert.equal(f_stage(f, 'test')?.startedAt ?? null, null, '未执行的全量测试不应有开始时间');
  assert.equal(f_stage(f, 'rerun')?.status, 'not-run', '失败重跑未执行');
  assert.equal(f_stage(f, 'summary')?.status, 'failed', '汇总结果应记失败');
  // 预期 2：界面
  const view = await f_stageTexts(f_globalStages(f));
  assert.ok(view.whole && view.lint && view.test && view.rerun && view.summary, `结束后全局弹窗应显示完整四行的阶段列表：${JSON.stringify(view)}`);
  assert.ok(view.lint.includes('失败') && view.lint.includes('不足 1 秒'), `静态检查行应显示失败与不足 1 秒（耗时 0 的文字规则）：${view.lint}`);
  assert.ok(view.test.includes('未执行') && view.rerun.includes('未执行'), `全量测试与失败重跑行应显示未执行：${JSON.stringify(view)}`);
  assert.ok(view.summary.includes('失败'), `汇总结果行应显示失败：${view.summary}`);
  assert.ok(!view.whole.includes('等待中') && !view.whole.includes('进行中'), `运行结束后不应有等待中或进行中：${view.whole}`);
  f_assertTwoSegmentCalls(calls, '两段编排先 lint 后 test:coverage 各一次（REQ-20261209-001 修订）');
});

/**
 * 场景：全量测试有一条无法归属的失败用例，两轮重跑后仍失败——对应线上实例 cr-mxch5gpp-of65 的
 * 形态（静态检查通过、全量测试有失败、失败重跑仍有失败、整轮失败，BUG-20261207-003）。结束后在
 * 全局弹窗与任务模块查看第四行的行名与样式。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身两段共用闸门（REQ-20261209-001 修订）：先释放
 * lint 进程（退出码 0，静态检查通过），测试段挂起后释放为含一条失败用例的 TAP（退出码 1），重跑闸门
 * 两轮都放行为仍失败的 TAP；【界面】任务行「立即运行」→ 顶栏「全局」；【时钟】不推进。
 * 预期：第四行行名是「本轮结论」而不是「汇总结果」——它显示整轮的最终结论（失败），上方有 1px
 * 实线分隔线与三个阶段行区分，静态检查行没有分隔线；三个阶段行的行名与结论不变；账本 stages.summary
 * 仍记 failed；既有行为不变——自动提一条 Bug、重跑恰两次、两段编排先 lint 后 test:coverage 各一次
 *（REQ-20261209-001）。
 * 单号：REQ-20261204-001（SPEC-05；修订依据 BUG-20261207-003）。
 * 当前红灯原因：实现仍把第四行渲染为「汇总结果 / Summary」，行名与分隔线尚未按修订落地。 */
test('SC-24 结束态第四行显示本轮结论并以分隔线区别于阶段行', async function testSummaryRowReadsAsFinalConclusion(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  const fileA = '/mock/project/scripts/tests/stage-a.test.mjs';
  const nameA = 'SC-24 重跑失败用例甲';
  const stillFail = { status: 1, stdout: ['TAP version 13', ...f_failBlock(nameA, '重跑仍失败', fileA), '# tests 1', '# pass 0', '# fail 1', ''].join('\n'), stderr: '' };
  let rerun = null;
  t.after(() => { for (const proc of gate.splice(0)) f_finishStack(proc, f_TAP_OK); });
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupStackCommands({ fs, calls, gate });
    rerun = f_setupRerunGates(t); // setup 晚于卷装配：node 命令此时才在命令登记表里
  } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  assert.equal(f_bugCount(f), 0, '操作前不应有自动登记的 Bug');
  await f_openCronTab(f);
  await f_startRun(f);
  // 输入：释放 lint 进程（退出码 0）——测试段随即启动并挂起（REQ-20261209-001 两段编排修订）
  f_finishStack(gate.shift(), '', 0);
  await expect.poll(() => calls.length, { timeout: 10_000, message: '等待 test:coverage 进程启动（装配等待）' }).toBe(2);
  await expect.poll(() => f_stage(f, 'test')?.status, { message: '等待全量测试阶段开始（装配等待）' }).toBe('running');
  // 输入：首轮全量失败（一条无法归属的失败用例）→ 进入第 1 轮重跑
  f_finishStack(gate.shift(), f_tapOneFlaky(nameA, fileA), 1);
  await expect.poll(() => rerun.calls.length, { message: '等待第一次重跑调用（装配等待）' }).toBe(1);
  // 输入：两轮重跑都仍失败 → 运行以失败结束
  rerun.gates[0].resolve(stillFail);
  await expect.poll(() => rerun.calls.length, { message: '等待第二次重跑调用（装配等待）' }).toBe(2);
  rerun.gates[1].resolve(stillFail);
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行结束（装配等待）' }).toBe('failed');
  await f_refresh(f);
  // 独立事实：账本 summary 字段仍记整轮失败，既有行为不变
  assert.equal(f_stage(f, 'summary')?.status, 'failed', `本轮结论应与运行结果一致记失败：${JSON.stringify(f_runs(f)[0].stages)}`);
  assert.equal(f_bugCount(f), 1, '既有行为不变：保留失败仍自动提一条 Bug');
  assert.equal(rerun.calls.length, 2, '一个文件两轮重跑，重跑命令恰两次');
  f_assertTwoSegmentCalls(calls, '两段编排先 lint 后 test:coverage 各一次（REQ-20261209-001 修订，不再执行 npm test）');
  // 预期 1：全局弹窗第四行行名为「本轮结论」，不再是「汇总结果」
  await f_openGlobal(f);
  const view = await f_stageTexts(f_globalStages(f));
  assert.ok(view.whole && view.lint && view.test && view.rerun && view.summary, `结束后全局弹窗应显示完整四行的阶段列表：${JSON.stringify(view)}`);
  assert.ok(view.summary.includes('本轮结论') && view.summary.includes('失败'), `第四行应显示「本轮结论 · 失败」：${view.summary}`);
  assert.ok(!view.summary.includes('汇总结果'), `第四行行名不应再是「汇总结果」：${view.summary}`);
  assert.ok(view.lint.includes('静态检查（lint）') && view.test.includes('全量测试') && view.rerun.includes('失败重跑') && view.rerun.includes('仍有失败'), `三个阶段行的行名与结论不变：${JSON.stringify(view)}`);
  // 预期 2：第四行上方有 1px 实线分隔线，与三个阶段行在视觉上区分
  const summaryBorder = await f_row(f_globalStages(f), 'summary').evaluate((el) => {
    const s = getComputedStyle(el);
    return { width: s.borderTopWidth, style: s.borderTopStyle };
  });
  assert.equal(summaryBorder.width, '1px', `本轮结论行上方应有 1px 分隔线：${JSON.stringify(summaryBorder)}`);
  assert.equal(summaryBorder.style, 'solid', `分隔线应为实线：${JSON.stringify(summaryBorder)}`);
  const lintBorder = await f_row(f_globalStages(f), 'lint').evaluate((el) => getComputedStyle(el).borderTopWidth);
  assert.equal(lintBorder, '0px', '静态检查行（阶段行）不应带分隔线');
  // 预期 3：任务模块同一口径
  const taskView = await f_stageTexts(f_runsStages(f));
  assert.ok(taskView.summary && taskView.summary.includes('本轮结论') && taskView.summary.includes('失败'), `任务模块第四行应同样显示「本轮结论 · 失败」：${taskView.summary}`);
  assert.ok(!taskView.whole.includes('汇总结果'), `任务模块不应再出现「汇总结果」：${taskView.whole}`);
});

/**
 * 场景：运行通过结束后切换语言查看第四行，再切回中文。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身直接返回通过的 TAP（运行瞬间结束）；【界面】
 * 任务行「立即运行」→ 语言按钮切英文 → 顶栏「全局」→ 关闭面板 → 切回中文 → 顶栏「全局」；【时钟】
 * 不推进。
 * 预期：英文下第四行行名显示 Final result（不再是 Summary）、状态显示 Passed，阶段列表里没有汉字，
 * 三个阶段行英文照旧（Lint / Full test run / Failure rerun / Not needed）；切回中文后恢复
 * 「本轮结论 · 通过」，不残留英文行名。
 * 单号：REQ-20261204-001（SPEC-09；修订依据 BUG-20261207-003）。
 * 当前红灯原因：实现仍把第四行渲染为「汇总结果 / Summary」，英文行名尚未改。 */
test('SC-25 英文下第四行为Final result切回中文恢复本轮结论', async function testSummaryRowEnglishShowsFinalResultAndRestores(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) { f_setupStackCommands({ fs, calls, exitCode: 0, stdout: f_TAP_OK }); } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  await f_openCronTab(f);
  // 输入：运行瞬间结束（无需重跑，本轮结论记通过）
  await f.page.locator('#runsView [data-task-id]').getByRole('button', { name: `立即运行：${f_TASK_NAME}`, exact: true }).click();
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行结束（装配等待）' }).toBe('ok');
  assert.equal(f_stage(f, 'summary')?.status, 'passed', '本轮结论应与运行结果一致记通过');
  await f_refresh(f);
  // 输入：切到英文再打开全局面板（面板会遮挡语言按钮，切换要在面板外完成）
  await f.page.locator('#btnLang').click();
  await f_refresh(f);
  await f_openGlobal(f);
  const english = await f_stageTexts(f_globalStages(f));
  assert.ok(english.whole && english.summary, `英文下全局弹窗应显示阶段列表：${JSON.stringify(english)}`);
  assert.ok(english.summary.includes('Final result') && english.summary.includes('Passed'), `英文第四行应显示 Final result / Passed：${english.summary}`);
  assert.ok(!english.summary.includes('Summary'), `英文第四行行名不应再是 Summary：${english.summary}`);
  assert.ok(english.lint.includes('Lint') && english.test.includes('Full test run') && english.rerun.includes('Failure rerun') && english.rerun.includes('Not needed'), `三个阶段行英文照旧：${JSON.stringify(english)}`);
  assert.ok(!f_HAN.test(english.whole), `英文下阶段列表不应残留汉字：${english.whole}`);
  // 输入：关闭面板切回中文，再打开全局面板
  await f.page.locator('#globalPanelClose').click();
  await f.page.locator('#globalPanel.hidden').waitFor({ state: 'attached', timeout: 10_000 });
  await f.page.locator('#btnLang').click();
  await f_refresh(f);
  await f_openGlobal(f);
  const chinese = await f_stageTexts(f_globalStages(f));
  assert.ok(chinese.summary && chinese.summary.includes('本轮结论') && chinese.summary.includes('通过'), `切回中文后第四行应恢复「本轮结论 · 通过」：${chinese.summary}`);
  assert.ok(!chinese.whole.includes('Final result'), `切回中文后不应残留英文行名：${chinese.whole}`);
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
