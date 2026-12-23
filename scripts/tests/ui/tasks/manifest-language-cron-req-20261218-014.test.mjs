// REQ-20261218-014 支持在 package.json 显式声明 ATB 项目语言：SPEC-09 定时任务随语言路由结果变化，
// 本文件 2 个关联用例（新行为红灯用例——实现前定时任务仍按「清单声明 typescript 依赖」决定跑不跑
// TS 栈，声明不生效，断言失败 ERR_ASSERTION）。装配与写法沿用
// cron-lint-npm-run-bug-20261219-016.test.mjs；用户命令替身（t_defineUserCommand）没有逐例卸载的
// 公开接口，为不干扰同进程的其他用例，定时任务用例单独成文件，不与覆盖率 / 发布用例混放。
// 业务真实执行：真实页面 + 生产前后端（i_openBoard 经 atb serve 入口与 lite-browser）；项目文件落
// lite 内存卷；时钟边界（lite-timer）与页面周期定时（暂停时钟）同 cron-two-step-scripts-req-20261209-001；
// 外部 npm / node 命令在命令边界打桩，命令账本作观测面。
// 说明：本文件扩展名为 .test.ts（项目当前被识别为 TypeScript，分析回执拒绝新登记的 .mjs 用例），
// 内容按 tech/node.md 既有 node:test 形态书写，仅使用 JavaScript 语法。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_openBoard, i_runPollCycle } from '../../lib/lite-board.mjs';

// ---------- SPEC-09 定时任务 ----------

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_TASK_NAME = '每天自动化测试';
const f_T0 = '2026-12-20T10:00:05.000Z';
// 与本体仓库一致的 lint 脚本行（真实形状：带旗标，不是干净短语）
const f_LINT_SCRIPT = 'eslint . --max-warnings 0';
const f_TAP_WITH_COVERAGE = ['TAP version 13', 'ok 1 - a', 'ok 2 - b', '# tests 2', '# pass 2', '# fail 0', '# start of coverage report',
  '# all files    | 100.00 |    76.25 |  100.00  | ', '# end of coverage report', ''].join('\n');

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);
// 最近一条运行记录（账本按触发顺序追加，最新在末尾）
const f_latestRun = (f) => f_runs(f).at(-1) ?? null;
const f_stage = (f, stage) => f_latestRun(f)?.stages?.[stage] ?? null;

// 声明语言的 Node 项目清单：extra 并入清单顶层（atb 声明、devDependencies.typescript 等）；
// 刻意不声明 tsx、也不配置任务设置的 TypeScript 测试命令——TS 栈在定时任务里构成不出覆盖率命令。
function f_writeManifest(fs, extra = {}) {
  fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: f_LINT_SCRIPT }, ...extra }));
}

// 命令替身（命令边界，不替换编排、落账逻辑）：npm 替身回应静态检查段（npm run lint）；
// node 替身回应覆盖率测试段。calls 记录每次 [命令, ...argv] 供命令断言。
function f_setupCommands(options) {
  f_writeManifest(options.fs, options.extra);
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      options.calls.push(['npm', ...argv]);
      proc.emit('exit', 0, null);
      proc.emit('close', 0, null);
    },
  });
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      options.calls.push(['node', ...argv]);
      proc.stdout.write(f_TAP_WITH_COVERAGE);
      proc.emit('exit', 0, null);
      proc.emit('close', 0, null);
    },
  });
}

async function f_mockClock(t) {
  liteTimer.t_mock({ now: Date.parse(f_T0) });
  t.after(() => { liteTimer.t_unmock(); });
}

// 种子：一条启用的定时任务（cron 取极少命中的时刻，用例内的时钟推进不会触发到期运行）
function f_seedTask(fs) {
  fs.writeFileSync(f_TASKS_FILE, JSON.stringify({
    version: 1,
    tasks: [{ id: 'ct-manifest-language', name: f_TASK_NAME, cron: '0 3 1 1 *', enabled: true, createdAt: f_T0, updatedAt: f_T0, activatedAt: f_T0, lastHandledAt: null }],
  }));
}

const f_refresh = (f) => i_runPollCycle(f);

// 任务模块 →「定时任务」页签，等任务行出现；运行可能很快结束，不等待运行中指示
async function f_openCronTab(f) {
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#runsView [data-bmode="cron"]').click();
  await f_refresh(f);
  const row = f.page.locator('#runsView [data-task-id]').filter({ hasText: f_TASK_NAME });
  await row.waitFor({ state: 'visible', timeout: 10_000 });
  return row;
}
const f_clickRunNow = async (f) => f_openCronTab(f).then((row) => row.getByRole('button', { name: `立即运行：${f_TASK_NAME}`, exact: true }).click());

// 等运行落终态（ok / failed 均为终态；红绿结论由断言给出，不在装配等待里判定）
async function f_waitRunSettled(f) {
  await expect.poll(() => f_latestRun(f)?.status, { timeout: 10_000, message: '等待运行落终态（装配等待）' }).toMatch(/^(ok|failed)$/);
  return f_latestRun(f);
}

/**
 * 场景：SC-13 清单显式声明 js 但仍保留 typescript 依赖（未声明 tsx）的项目，从任务页点「立即运行」。
 * 输入：【文件】一条启用的定时任务、package.json 带 lint 脚本、devDependencies 声明 typescript、
 * atb.language 为 "js"；【命令】npm 替身与 node 替身均回应通过；【界面】任务行「立即运行」；【时钟】不推进。
 * 预期：SC-13 显式 js 时定时任务只按 JS 栈跑覆盖率（下列各项逐条成立）。
 * 预期 1（红灯断言）：运行整体成功（现状把项目识别成 js + ts 两栈，TS 栈缺 tsx 构成不出覆盖率命令，运行失败）。
 * 预期 2：摘要不出现「覆盖率测试未运行」。
 * 预期 3：覆盖率测试段恰一次 node 调用，且不带 --import tsx（只按 JS 栈跑一次）。
 * 单号：REQ-20261218-014（SPEC-09）。
 */
test('SC-13 显式 js 时定时任务只按 JS 栈跑覆盖率', async function testCronExplicitJsRunsJsStackOnly(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupCommands({ fs, calls, extra: { devDependencies: { typescript: '^5.0.0' }, atb: { language: 'js' } } });
  } });
  // 基线：无运行记录
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  // 输入：任务行点「立即运行」
  await f_clickRunNow(f);
  const run = await f_waitRunSettled(f);
  // 预期 1：显式 js 时不再跑 TS 栈，运行应整体成功
  assert.equal(run.status, 'ok', `显式声明 js 时运行应整体成功，实际摘要：${run.summary}`);
  // 预期 2：摘要不应出现 TS 栈构成不出覆盖率命令的收尾
  assert.doesNotMatch(run.summary, /覆盖率测试未运行/, `显式声明 js 时不应因 TS 栈缺 tsx 而「覆盖率测试未运行」：${run.summary}`);
  // 预期 3：覆盖率测试段恰一次 node 调用且不经 tsx
  const nodeCalls = calls.filter((argv) => argv[0] === 'node');
  assert.equal(nodeCalls.length, 1, `显式声明 js 时覆盖率测试段应只执行一次 node 栈命令：${JSON.stringify(calls)}`);
  assert.equal(nodeCalls[0].includes('tsx'), false, `显式声明 js 时覆盖率命令不应带 tsx：${JSON.stringify(nodeCalls[0])}`);
  assert.equal(f_stage(f, 'test')?.status, 'passed', `覆盖率测试段应记通过：${JSON.stringify(run.stages)}`);
});

/**
 * 场景：SC-14 清单显式声明 ts 且没有 typescript 依赖（也未声明 tsx、未配置 TypeScript 测试命令）的项目，
 * 从任务页点「立即运行」。
 * 输入：【文件】一条启用的定时任务、package.json 带 lint 脚本、无 typescript 依赖、atb.language 为 "ts"；
 * 【命令】npm 替身与 node 替身均回应通过；【界面】任务行「立即运行」；【时钟】不推进。
 * 预期：SC-14 显式 ts 时定时任务按 TS 栈跑覆盖率并如实报缺 tsx（下列各项逐条成立）。
 * 预期 1（红灯断言）：运行失败（现状因清单没有 typescript 依赖只识别出 js 一栈，运行成功，声明不生效）。
 * 预期 2：摘要为「覆盖率测试未运行」并点名 tsx——如实记项目配置问题，不空转通过、不自动提 Bug。
 * 预期 3：覆盖率测试段未发起任何 node 调用（TS 栈构成不出命令时不拿 JS 栈顶替）。
 * 单号：REQ-20261218-014（SPEC-09）。
 */
test('SC-14 显式 ts 时定时任务按 TS 栈跑覆盖率并如实报缺 tsx', async function testCronExplicitTsRunsTsStack(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupCommands({ fs, calls, extra: { devDependencies: {}, atb: { language: 'ts' } } });
  } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  // 输入：任务行点「立即运行」
  await f_clickRunNow(f);
  const run = await f_waitRunSettled(f);
  // 预期 1：显式声明 ts 时应按 TS 栈要求运行器，运行应失败
  assert.equal(run.status, 'failed', `显式声明 ts 且缺 tsx 时运行应失败，实际摘要：${run.summary}`);
  // 预期 2：摘要如实写「覆盖率测试未运行」并点名 tsx
  assert.match(run.summary, /覆盖率测试未运行/, `显式声明 ts 且缺 tsx 时摘要应写「覆盖率测试未运行」：${run.summary}`);
  assert.match(run.summary, /tsx/, `摘要应点名缺少的 tsx：${run.summary}`);
  // 预期 3：TS 栈构成不出覆盖率命令时不发起 node 调用
  assert.equal(calls.filter((argv) => argv[0] === 'node').length, 0, `TS 栈构成不出覆盖率命令时不应发起 node 调用：${JSON.stringify(calls)}`);
  assert.deepEqual((run.bugIds ?? []), [], `项目配置问题不自动提 Bug：${JSON.stringify(run.bugIds)}`);
});

