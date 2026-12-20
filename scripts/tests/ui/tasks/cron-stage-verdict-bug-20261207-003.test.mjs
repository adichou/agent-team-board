// BUG-20261207-003 定时测试进度块第四行改为结论行「本轮结论」：浏览器黑盒用例（lite 链：真实页面 + 生产前后端）。
// 问题：阶段块第四行曾用与步骤相同的行样式与行名显示「✕ 汇总结果 失败」，实际它是整轮最终结论，
// 被读成「汇总步骤自身出错」。统一口径（与 REQ-20261204-001 2026-12-07 修订开发轮落地的实现一致，
// 提交 a34dee92）：第四行行名「本轮结论」/ EN 'Final result'，结论词与头部结果徽标同口径
// （passed 通过 / failed 失败 / aborted 已终止 / not-run 未执行），上方 1px 分隔线与三个阶段行区分。
// 环境边界经 litenvi-node：真实链路用例的 npm 用户命令替身可挂起并分段交付输出，失败重跑的 node
// 测试进程经 t_onRun 闸门逐次放行（不替换调度、执行、落账逻辑）；时钟边界：scripts/lib/cron-tasks.mjs 显式从 litenvi-node/lite-timer.mjs 导入时间绑定（未 t_mock 时透传原生）；已结束运行的展示用例直接种子账本 runs.json（真实后端读真实账本下发，页面渲染同一份 f_cronStagesHtml）。页面周期定时挂起， 经 i_runPollCycle 推进并等刷新落定（REQ-20261208-006）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_openBoard, i_runPollCycle } from '../../lib/lite-board.mjs';

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_TASK_NAME = '每天自动化测试';
const f_T0 = '2026-12-07T00:30:05.000Z'; // 种子运行开始的基准时刻
const f_T = (offsetMs) => new Date(Date.parse(f_T0) + offsetMs).toISOString();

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
// 阶段块与阶段行的定位钩子（README 界面设计列出的 data-* 标记）
const f_runsStages = (f) => f.page.locator('#runsView [data-cron-stages]');
const f_cardStages = (f) => f.page.locator('#cronResultsRegion [data-cron-latest] [data-cron-stages]');
const f_detailStages = (f, id) => f.page.locator(`#cronResultsRegion .cron-run-row[data-run-id="${id}"] .cron-run-detail [data-cron-stages]`);
const f_row = (block, stage) => block.locator(`[data-stage="${stage}"]`);
const f_stageRowText = async (block, stage) => f_text(f_row(block, stage));
// 读行的计算样式上边框（「宽度 样式」，如 '1px solid'）——结论行分隔线的观测点
const f_borderTop = (loc) => loc.evaluate((el) => { const s = getComputedStyle(el); return `${s.borderTopWidth} ${s.borderTopStyle}`; });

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
    tasks: [{ id: 'ct-verdict-1', name: f_TASK_NAME, cron: '0 3 1 1 *', enabled: true, createdAt: f_T0, updatedAt: f_T0, activatedAt: f_T0, lastHandledAt: null }],
  }));
}
// 种子：已结束的运行记录（真实账本形态，含 REQ-20261204-001 落账的 stages 字段）
function f_seedRuns(fs, runs) {
  fs.writeFileSync(f_RUNS_FILE, JSON.stringify({ version: 1, runs, deferrals: [], skipped: [], trimmed: { runs: 0, deferrals: 0, lastTrimmedAt: null } }));
}
function f_okRun(id, triggerAt) {
  return {
    id, taskId: 'ct-verdict-1', taskName: f_TASK_NAME, triggerAt, startedAt: triggerAt,
    finishedAt: f_T(2_999_000), status: 'ok', exitCode: 0, durationMs: 2_999_000,
    lint: { ok: true, error: '' },
    test: { ran: true, pass: 42, fail: 0, output: 'TAP version 13\n# tests 42\n# pass 42\n# fail 0\n' },
    summary: '覆盖率测试通过（通过 42 · 失败 0）',
    failures: [], excludedCount: 0, bugIds: [],
    rerun: { rounds: 0, passedOnRerun: [], output: '' },
    coverage: null, slowCases: [],
    stages: {
      lint: { status: 'passed', startedAt: f_T(0), finishedAt: f_T(38_000), durationMs: 38_000 },
      test: { status: 'passed', startedAt: f_T(38_000), finishedAt: f_T(2_998_000), durationMs: 2_960_000 },
      rerun: { status: 'not-needed', startedAt: null, finishedAt: null, durationMs: null },
      summary: { status: 'passed', startedAt: f_T(2_998_000), finishedAt: f_T(2_999_000), durationMs: 1_000 },
    },
  };
}
function f_failedRun(id, triggerAt) {
  return {
    id, taskId: 'ct-verdict-1', taskName: f_TASK_NAME, triggerAt, startedAt: triggerAt,
    finishedAt: f_T(302_000), status: 'failed', exitCode: 1, durationMs: 302_000,
    lint: { ok: true, error: '' },
    test: { ran: true, pass: 41, fail: 1, output: 'TAP version 13\n# tests 42\n# pass 41\n# fail 1\n' },
    summary: '覆盖率测试失败（保留 1 条失败用例 · 排除 0 条预期红灯）',
    failures: [{ name: 'BUG-003 仍失败用例', file: '/mock/project/scripts/tests/verdict-a.test.mjs', excluded: false }],
    excludedCount: 0, bugIds: [],
    rerun: { rounds: 2, passedOnRerun: [], output: '重跑 2 轮后仍有 1 条失败用例。' },
    coverage: null, slowCases: [],
    stages: {
      lint: { status: 'passed', startedAt: f_T(0), finishedAt: f_T(38_000), durationMs: 38_000 },
      test: { status: 'had-failures', startedAt: f_T(38_000), finishedAt: f_T(224_000), durationMs: 186_000 },
      rerun: { status: 'failures-remain', round: 2, startedAt: f_T(224_000), finishedAt: f_T(301_000), durationMs: 77_000 },
      summary: { status: 'failed', startedAt: f_T(301_000), finishedAt: f_T(302_000), durationMs: 1_000 },
    },
  };
}
function f_abortLateRun(id, triggerAt) {
  // 汇总阶段被人工终止：lint / test / rerun 已出结论，summary 记 aborted
  return {
    id, taskId: 'ct-verdict-1', taskName: f_TASK_NAME, triggerAt, startedAt: triggerAt,
    finishedAt: f_T(302_000), status: 'aborted', exitCode: null, durationMs: 302_000,
    lint: { ok: true, error: '' },
    test: { ran: true, pass: 41, fail: 1, output: 'TAP version 13\n# tests 42\n# pass 41\n# fail 1\n' },
    summary: '已人工终止：覆盖率测试失败（保留 1 条失败用例）',
    failures: [], excludedCount: 0, bugIds: [],
    rerun: { rounds: 1, passedOnRerun: [], output: '' },
    coverage: null, slowCases: [],
    stages: {
      lint: { status: 'passed', startedAt: f_T(0), finishedAt: f_T(38_000), durationMs: 38_000 },
      test: { status: 'had-failures', startedAt: f_T(38_000), finishedAt: f_T(224_000), durationMs: 186_000 },
      rerun: { status: 'failures-remain', round: 1, startedAt: f_T(224_000), finishedAt: f_T(301_000), durationMs: 77_000 },
      summary: { status: 'aborted', startedAt: f_T(301_000), finishedAt: f_T(302_000), durationMs: 1_000 },
    },
  };
}
function f_abortEarlyRun(id, triggerAt) {
  // 全量测试阶段被人工终止：rerun 与 summary 尚未开始，记 not-run
  return {
    id, taskId: 'ct-verdict-1', taskName: f_TASK_NAME, triggerAt, startedAt: triggerAt,
    finishedAt: f_T(43_000), status: 'aborted', exitCode: null, durationMs: 43_000,
    lint: { ok: true, error: '' },
    test: { ran: false, pass: null, fail: null, output: '' },
    summary: '已人工终止：定时测试被人工终止，未等待其自然结束',
    failures: [], excludedCount: 0, bugIds: [],
    rerun: { rounds: 0, passedOnRerun: [], output: '' },
    coverage: null, slowCases: [],
    stages: {
      lint: { status: 'passed', startedAt: f_T(0), finishedAt: f_T(38_000), durationMs: 38_000 },
      test: { status: 'aborted', startedAt: f_T(38_000), finishedAt: f_T(43_000), durationMs: 5_000 },
      rerun: { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null },
      summary: { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null },
    },
  };
}

// 推进一轮页面轮询并等刷新结束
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

// 打开全局面板，等最近一次摘要卡渲染完成
async function f_openGlobal(f) {
  await f.page.locator('#btnGlobal').click();
  await f.page.locator('#cronResultsRegion .cron-summary-card').first().waitFor({ state: 'visible', timeout: 10_000 });
  await f.page.clock.runFor(50); // REQ-20261208-006 陷阱 2：弹窗渲染挂起的 i18n 重翻译（setTimeout(0)）在暂停时钟下需推进冲刷
}
// 关闭全局面板（面板会遮挡顶栏按钮，切换语言等顶栏操作须先关闭）
async function f_closeGlobal(f) {
  await f.page.locator('#globalPanelClose').click();
  await f.page.locator('#globalPanel.hidden').waitFor({ state: 'attached', timeout: 10_000 });
}

/**
 * 场景：跑一轮有保留失败的运行（首轮 1 条失败用例、两轮重跑都仍失败），结束后在任务模块最近一次卡
 * 与全局摘要卡看阶段进度块第四行。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身退出码 1、含一条失败的 TAP；重跑闸门逐次放行
 * 为仍失败的 TAP（第 1、2 轮各一次）；【界面】任务行「立即运行」→ 刷新 → 顶栏「全局」。
 * 预期：全量命令按 REQ-20261209-001 两段编排先 npm run lint 通过再 npm run test:coverage（不再执行
 * npm test）；账本 stages.summary 仍记 failed（数据口径不变）、仍自动提一条 Bug；界面第四行行名是
 * 「本轮结论」、结论词「失败」（与头部结果徽标同口径、红色 warn 结论色），行上方有 1px 实线分隔线
 * 与三个阶段行区分，行内不再出现旧行名「汇总结果」；失败重跑行如实显示「仍有失败」，与结论行
 * 读起来一致；两个入口的结论行文字一致。
 * 单号：BUG-20261207-003（EXPECT-01）。
 * 当前结果：统一口径已随 REQ-20261204-001 修订开发轮落在 dev（a34dee92），本用例对当前实现为
 * 绿灯（2026-12-07 实测）；停放工作区基点早于该提交时同断言为红灯。 */
test('SC-01 失败运行的第四行呈现整轮结论而不是步骤失败', async function testFailedRunVerdictRowReadsAsRoundConclusion(t) {
  await f_mockClock(t);
  const calls = [];
  const file = '/mock/project/scripts/tests/verdict-a.test.mjs';
  const name = 'SC-01 重跑仍失败用例';
  const stillFail = { status: 1, stdout: ['TAP version 13', ...f_failBlock(name, '重跑后仍失败', file), '# tests 1', '# pass 0', '# fail 1', ''].join('\n'), stderr: '' };
  let rerun = null;
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupStackCommands({ fs, calls, exitCode: 1, stdout: ['TAP version 13', 'ok 1 - SC-01 通过用例', ...f_failBlock(name, '首轮失败', file), '# tests 2', '# pass 1', '# fail 1', ''].join('\n') });
    rerun = f_setupRerunGates(t); // setup 晚于卷装配：node 命令此时才在命令登记表里
  } });
  // 基线：无运行记录、无自动登记的 Bug
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  assert.equal(f_bugCount(f), 0, '操作前不应有自动登记的 Bug');
  // 输入：跑一轮保留失败 > 0 的运行（首轮失败 → 两轮重跑仍失败）
  await f_openCronTab(f);
  await f_startRun(f);
  await expect.poll(() => rerun.calls.length, { message: '等待第一次重跑调用（装配等待）' }).toBe(1);
  rerun.gates[0].resolve(stillFail);
  await expect.poll(() => rerun.calls.length, { message: '等待第二次重跑调用（装配等待）' }).toBe(2);
  rerun.gates[1].resolve(stillFail);
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行结束（装配等待）' }).toBe('failed');
  // 独立最终事实：账本 stages.summary 与整轮结果一致记 failed，自动提 Bug 的既有行为不变
  assert.equal(f_stage(f, 'summary')?.status, 'failed', '账本 stages.summary 应与整轮结果一致记 failed（数据口径不变）');
  assert.equal(f_bugCount(f), 1, '既有行为不变：保留失败仍自动提一条 Bug');
  f_assertTwoSegmentCalls(calls, '两段编排：先 npm run lint 通过，再 npm run test:coverage（REQ-20261209-001 修订，不再执行 npm test）');
  await f_refresh(f);
  // 预期 1：任务模块最近一次卡的第四行是「本轮结论 · 失败」的结论行，上方有分隔线
  const runsRow = await f_stageRowText(f_runsStages(f), 'summary');
  assert.ok(runsRow && runsRow.includes('本轮结论') && runsRow.includes('失败'), `任务模块第四行应显示「本轮结论 失败」：${runsRow}`);
  assert.ok(!runsRow.includes('汇总结果'), `第四行不应再出现旧行名「汇总结果」：${runsRow}`);
  assert.equal(await f_runsStages(f).locator('[data-stage="summary"].warn').count(), 1, '失败整轮的结论行应为红色（warn）结论色');
  assert.equal(await f_borderTop(f_row(f_runsStages(f), 'summary')), '1px solid', '结论行上方应有 1px 实线分隔线与阶段行区分');
  assert.equal(await f_borderTop(f_row(f_runsStages(f), 'lint')), '0px none', '静态检查行不应有分隔线（分隔线只落在结论行）');
  assert.ok((await f_stageRowText(f_runsStages(f), 'rerun')).includes('仍有失败'), '失败重跑行应如实显示仍有失败，与结论行读起来一致');
  // 输入：打开全局弹窗
  await f_openGlobal(f);
  // 预期 2：全局摘要卡呈现同一份结论行，两处文字一致
  const cardRow = await f_stageRowText(f_cardStages(f), 'summary');
  assert.ok(cardRow && cardRow.includes('本轮结论') && cardRow.includes('失败'), `全局摘要卡第四行应显示「本轮结论 失败」：${cardRow}`);
  assert.equal(await f_cardStages(f).locator('[data-stage="summary"].warn').count(), 1, '全局摘要卡的失败整轮结论行也应为红色（warn）');
  assert.equal(await f_borderTop(f_row(f_cardStages(f), 'summary')), '1px solid', '全局摘要卡的结论行上方也应有分隔线');
  assert.equal(cardRow, runsRow, '两个入口的结论行文字应一致');
});

/**
 * 场景：账本里有两轮已结束运行（最新一轮全部通过、更早一轮重跑后仍有失败），打开全局弹窗查看
 * 最近一次摘要卡，再展开更早一轮的「查看输出」。
 * 输入：【文件】一条启用的定时任务、两条含 stages 字段的已结束运行记录（真实账本形态）；
 * 【界面】顶栏「全局」→ 历史运行「查看输出」。
 * 预期：通过运行的摘要卡第四行显示「本轮结论 通过」（绿色 ok 结论色），失败重跑行「无需重跑」；
 * 历史展开里失败运行的第四行显示「本轮结论 失败」（红色 warn）；两处都不再出现旧行名「汇总结果」。
 * 单号：BUG-20261207-003（EXPECT-02 主分组；同时验证 EXPECT-01 的历史展开处呈现）。
 * 当前结果：统一口径已随 REQ-20261204-001 修订开发轮落在 dev（a34dee92），本用例对当前实现为
 * 绿灯（2026-12-07 实测）；停放工作区基点早于该提交时同断言为红灯。 */
test('SC-02 通过与失败的已结束运行在摘要卡与历史展开里呈现整轮结论', async function testPassedRunVerdictRowAndHistoryExpansion(t) {
  const f = await i_openBoard(t, { pageClock: true, seed(fs) {
    f_seedTask(fs);
    f_seedRuns(fs, [f_okRun('cr-verdict-ok', f_T(3_600_000)), f_failedRun('cr-verdict-fail', f_T(0))]);
  } });
  // 基线：账本两轮运行，最新通过、更早失败
  assert.equal(f_runs(f).length, 2, '操作前账本应有两轮运行记录');
  // 输入：打开全局弹窗
  await f_openGlobal(f);
  // 预期 1：最新（通过）运行的摘要卡第四行是「本轮结论 · 通过」
  const okRow = await f_stageRowText(f_cardStages(f), 'summary');
  assert.ok(okRow && okRow.includes('本轮结论') && okRow.includes('通过'), `通过运行的结论行应显示「本轮结论 通过」：${okRow}`);
  assert.equal(await f_cardStages(f).locator('[data-stage="summary"].ok').count(), 1, '通过整轮的结论行应为绿色（ok）结论色');
  assert.ok(!okRow.includes('汇总结果'), `通过运行的结论行不应再出现旧行名「汇总结果」：${okRow}`);
  assert.ok((await f_stageRowText(f_cardStages(f), 'rerun')).includes('无需重跑'), '失败重跑行应如实显示无需重跑');
  // 输入：展开更早的失败运行「查看输出」
  await f.page.locator('#cronResultsRegion [data-cron-expand="cr-verdict-fail"]').click();
  const detail = f.page.locator('#cronResultsRegion .cron-run-row[data-run-id="cr-verdict-fail"] .cron-run-detail');
  await detail.waitFor({ state: 'visible', timeout: 10_000 });
  // 预期 2：历史展开里同样呈现「本轮结论 · 失败」
  const failRow = await f_stageRowText(f_detailStages(f, 'cr-verdict-fail'), 'summary');
  assert.ok(failRow && failRow.includes('本轮结论') && failRow.includes('失败'), `历史展开的结论行应显示「本轮结论 失败」：${failRow}`);
  assert.equal(await f_detailStages(f, 'cr-verdict-fail').locator('[data-stage="summary"].warn').count(), 1, '历史展开的失败整轮结论行应为红色（warn）结论色');
  assert.ok(!failRow.includes('汇总结果'), `历史展开的结论行不应再出现旧行名「汇总结果」：${failRow}`);
});

/**
 * 场景：跑一轮偶发失败用例重跑后全部转通过的运行（整轮按通过收尾），在全局摘要卡看第四行与
 * 失败重跑行。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身退出码 1、含一条失败的 TAP；重跑闸门放行为
 * 通过的 TAP；【界面】任务行「立即运行」→ 刷新 → 顶栏「全局」。
 * 预期：账本 rerun 记 passed-after-rerun、summary 记 passed（口径不变），REQ-20261215-001 起整轮
 * 按通过收尾时自动登记 1 条转通过 Bug（BUG-20261216-006 修订，原「不提 Bug」断言随该单实现转绿）；
 * 界面失败重跑行「重跑后通过」、第四行「本轮结论 通过」（绿色），结论与重跑结果读起来一致，不得出现
 * 「失败」等矛盾结论。
 * 单号：BUG-20261207-003（EXPECT-03）；BUG-20261216-006（登记口径修订）。
 * 当前结果：统一口径已随 REQ-20261204-001 修订开发轮落在 dev（a34dee92），本用例对当前实现为
 * 绿灯（2026-12-07 实测）；停放工作区基点早于该提交时同断言为红灯。 */
test('SC-03 重跑后通过时结论行与重跑结果读起来一致', async function testRerunPassedVerdictStaysConsistent(t) {
  await f_mockClock(t);
  const calls = [];
  let rerun = null;
  const file = '/mock/project/scripts/tests/verdict-b.test.mjs';
  const name = 'SC-03 偶发失败用例';
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupStackCommands({ fs, calls, exitCode: 1, stdout: ['TAP version 13', 'ok 1 - SC-03 通过用例', ...f_failBlock(name, '偶发失败', file), '# tests 2', '# pass 1', '# fail 1', ''].join('\n') });
    rerun = f_setupRerunGates(t);
  } });
  // 基线：无运行记录、无自动登记的 Bug
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  assert.equal(f_bugCount(f), 0, '操作前不应有自动登记的 Bug');
  // 输入：跑一轮重跑后全部转通过的运行
  await f_openCronTab(f);
  await f_startRun(f);
  await expect.poll(() => rerun.calls.length, { message: '等待重跑调用（装配等待）' }).toBe(1);
  rerun.gates[0].resolve({ status: 0, stdout: ['TAP version 13', `ok 1 - ${name}`, '# tests 1', '# pass 1', '# fail 0', ''].join('\n'), stderr: '' });
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行结束（装配等待）' }).toBe('ok');
  // 独立最终事实：账本口径不变——重跑后通过、整轮通过；REQ-20261215-001 起转通过自动登记 1 条
  // 待接受 Bug（BUG-20261216-006 修订：原「重跑后通过不提 Bug」断言与该单 SPEC-01 冲突，随其实现转绿）
  assert.equal(f_stage(f, 'rerun')?.status, 'passed-after-rerun', '失败重跑应记重跑后通过（账本口径不变）');
  assert.equal(f_stage(f, 'summary')?.status, 'passed', '整轮通过应记 stages.summary 为 passed（账本口径不变）');
  const rerunPassBugs = f.environment.fs.listDir(`${i_BOARD_ROOT}/data/bugs`).filter((n) => n.startsWith('BUG-'));
  assert.equal(rerunPassBugs.length, 1, `重跑转通过后应自动登记 1 条 Bug（REQ-20261215-001）：${rerunPassBugs.join(',')}`);
  assert.match(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/data/bugs/${rerunPassBugs[0]}/README.md`), /- 转通过用例：SC-03 偶发失败用例/, 'Bug 正文应有「- 转通过用例」登记行记录转通过用例名');
  await f_refresh(f);
  await f_openGlobal(f);
  // 预期：失败重跑行「重跑后通过」，第四行「本轮结论 · 通过」，两行读起来一致
  assert.ok((await f_stageRowText(f_cardStages(f), 'rerun')).includes('重跑后通过'), '失败重跑行应如实显示重跑后通过');
  const verdict = await f_stageRowText(f_cardStages(f), 'summary');
  assert.ok(verdict && verdict.includes('本轮结论') && verdict.includes('通过'), `结论行应显示「本轮结论 通过」，与重跑后通过一致：${verdict}`);
  assert.equal(await f_cardStages(f).locator('[data-stage="summary"].ok').count(), 1, '重跑后通过的整轮结论行应为绿色（ok）结论色');
  assert.ok(!verdict.includes('失败') && !verdict.includes('汇总结果'), `重跑后通过时结论行不得与重跑结果矛盾（无 失败 / 汇总结果）：${verdict}`);
});

/**
 * 场景：账本里有一轮已结束的失败运行，把界面切到英文查看全局摘要卡，再切回中文。
 * 输入：【文件】一条启用的定时任务、一条含 stages 字段的失败运行记录；【界面】顶栏语言按钮切
 * 英文 → 刷新 → 顶栏「全局」→ 关闭面板 → 切回中文 → 刷新 → 「全局」。
 * 预期：英文下第四行显示 Final result · Failed，行内没有汉字、也不再出现旧名 Summary；
 * 失败重跑行仍是 Failures remain；切回中文恢复「本轮结论 失败」。
 * 单号：BUG-20261207-003（EXPECT-04）。
 * 当前结果：统一口径已随 REQ-20261204-001 修订开发轮落在 dev（a34dee92，词典词条
 * 「本轮结论 → Final result」替换旧词条「汇总结果 → Summary」），本用例对当前实现为绿灯
 * （2026-12-07 实测）；停放工作区基点早于该提交时同断言为红灯。 */
test('SC-04 英文界面结论行显示英文且切回中文恢复', async function testVerdictRowInEnglish(t) {
  const f = await i_openBoard(t, { pageClock: true, seed(fs) {
    f_seedTask(fs);
    f_seedRuns(fs, [f_failedRun('cr-verdict-en', f_T(0))]);
  } });
  // 基线：账本一轮失败运行
  assert.equal(f_runs(f).length, 1, '操作前账本应有一轮运行记录');
  // 输入：切到英文并刷新，再打开全局弹窗
  await f.page.locator('#btnLang').click();
  await f_refresh(f);
  await f_openGlobal(f);
  // 预期 1：英文结论行 Final result · Failed，无汉字、无旧名 Summary
  const en = await f_stageRowText(f_cardStages(f), 'summary');
  assert.ok(en && en.includes('Final result') && en.includes('Failed'), `英文结论行应显示 Final result · Failed：${en}`);
  assert.equal(/[\u4e00-\u9fff]/.test(en), false, `英文结论行不应残留汉字：${en}`);
  assert.ok(!en.includes('Summary'), `英文结论行不应再出现旧名 Summary：${en}`);
  assert.ok((await f_stageRowText(f_cardStages(f), 'rerun')).includes('Failures remain'), '英文失败重跑行应显示 Failures remain');
  // 输入：关闭面板，切回中文并刷新，再打开全局弹窗
  await f_closeGlobal(f);
  await f.page.locator('#btnLang').click();
  await f_refresh(f);
  await f_openGlobal(f);
  // 预期 2：恢复中文「本轮结论 · 失败」
  const zh = await f_stageRowText(f_cardStages(f), 'summary');
  assert.ok(zh && zh.includes('本轮结论') && zh.includes('失败'), `切回中文后应恢复「本轮结论 失败」：${zh}`);
});

/**
 * 场景：账本里有两轮已人工终止的运行（最新一轮终止发生在汇总阶段、更早一轮终止发生在全量测试
 * 阶段），打开全局弹窗查看摘要卡并展开更早一轮。
 * 输入：【文件】一条启用的定时任务、两条含 stages 字段的已终止运行记录（真实账本形态）；
 * 【界面】顶栏「全局」→ 历史运行「查看输出」。
 * 预期：按统一口径的数据表，汇总阶段终止（summary aborted）的运行第四行显示「本轮结论 已终止」
 * （灰色 muted）；更早终止（汇总未开始，summary not-run）的运行第四行显示「本轮结论 未执行」
 * （灰色），不出现旧规格词「未得出结论」；两处都不再出现旧行名「汇总结果」。
 * 单号：BUG-20261207-003（EXPECT-05）。
 * 当前结果：统一口径已随 REQ-20261204-001 修订开发轮落在 dev（a34dee92），本用例对当前实现为
 * 绿灯（2026-12-07 实测）；停放工作区基点早于该提交时同断言为红灯。 */
test('SC-05 已终止与未得出结论的结论行呈现', async function testAbortedVerdictRowPresentations(t) {
  const f = await i_openBoard(t, { pageClock: true, seed(fs) {
    f_seedTask(fs);
    f_seedRuns(fs, [f_abortLateRun('cr-verdict-abort-late', f_T(3_600_000)), f_abortEarlyRun('cr-verdict-abort-early', f_T(0))]);
  } });
  // 基线：账本两轮已终止的运行
  assert.equal(f_runs(f).length, 2, '操作前账本应有两轮已终止的运行记录');
  // 输入：打开全局弹窗
  await f_openGlobal(f);
  // 预期 1：汇总阶段终止的运行——「本轮结论 · 已终止」，灰色（muted）
  const late = await f_stageRowText(f_cardStages(f), 'summary');
  assert.ok(late && late.includes('本轮结论') && late.includes('已终止'), `汇总阶段终止的结论行应显示「本轮结论 已终止」：${late}`);
  assert.equal(await f_cardStages(f).locator('[data-stage="summary"].muted').count(), 1, '已终止的结论行应为灰色（muted）中性结论色');
  assert.ok(!late.includes('汇总结果'), `已终止的结论行不应再出现旧行名「汇总结果」：${late}`);
  // 输入：展开更早的运行（终止发生在全量测试阶段，汇总未开始）
  await f.page.locator('#cronResultsRegion [data-cron-expand="cr-verdict-abort-early"]').click();
  const detail = f.page.locator('#cronResultsRegion .cron-run-row[data-run-id="cr-verdict-abort-early"] .cron-run-detail');
  await detail.waitFor({ state: 'visible', timeout: 10_000 });
  // 预期 2：更早终止的运行——按统一口径数据表显示「本轮结论 · 未执行」
  const early = await f_stageRowText(f_detailStages(f, 'cr-verdict-abort-early'), 'summary');
  assert.ok(early && early.includes('本轮结论') && early.includes('未执行'), `更早终止的结论行应显示「本轮结论 未执行」：${early}`);
  assert.ok(!early.includes('未得出结论') && !early.includes('汇总结果'), `更早终止的结论行不应出现旧规格词「未得出结论」或旧行名「汇总结果」：${early}`);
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
