// BUG-20261219-016 定时任务静态检查段直启 eslint 报 spawn eslint ENOENT：lint 步骤应改回经
// npm run 执行。浏览器黑盒用例（lite 链：真实页面 + 生产前后端）。
// 真实形态（步骤三：测试数据用真实形状）：agent-team-board 本体这类项目 eslint 只装在项目本地
//（node_modules/.bin/eslint），全局 PATH 没有 eslint——用例不注册 eslint 替身，静态检查段直接
// spawn eslint 必然 ENOENT（缺陷现场）；修复后静态检查段应 spawn npm run lint，npm 替身回应
// 通过。世界内 /mock/project/package.json 脚本种子逐例配置；时钟边界（lite-timer）与页面周期
// 定时（暂停时钟）同 cron-two-step-scripts-req-20261209-001 装配。覆盖面：单栈（js）项目静态
// 检查段经 npm run lint 执行且不直启 eslint（EXPECT-01）、js + ts 多栈命中同一 lint 脚本时
// npm run lint 去重只执行一次（EXPECT-04）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_openBoard, i_runPollCycle } from '../../lib/lite-board.mjs';

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_TASK_NAME = '每天自动化测试';
const f_T0 = '2026-12-19T10:00:05.000Z';

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);
// 最近一条运行记录（账本按触发顺序追加，最新在末尾）
const f_latestRun = (f) => f_runs(f).at(-1) ?? null;
const f_stage = (f, stage) => f_latestRun(f)?.stages?.[stage] ?? null;

// 通过的 TAP 与覆盖率报告（本单不核对覆盖率数值，交付真实格式的末段覆盖率表即可）
const f_TAP_OK = ['TAP version 13', 'ok 1 - a', 'ok 2 - b', '# tests 2', '# pass 2', '# fail 0'].join('\n');
const f_COVERAGE_TABLE = [
  '# start of coverage report',
  '# -------------------------------------------------------------',
  '# file         | line % | branch % | funcs % | uncovered lines',
  '# -------------------------------------------------------------',
  '# one.test.mjs | 100.00 |    90.00 |  100.00 | ',
  '# -------------------------------------------------------------',
  '# all files    | 100.00 |    76.25 |  100.00 | ',
  '# -------------------------------------------------------------',
  '# end of coverage report',
  '',
].join('\n');
const f_TAP_WITH_COVERAGE = `${f_TAP_OK}\n${f_COVERAGE_TABLE}`;

// 与本体仓库一致的 lint 脚本行（真实形状：带旗标，不是干净短语）
const f_LINT_SCRIPT = 'eslint . --max-warnings 0';
const f_COVERAGE_SCRIPT = 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"';

// 项目脚本种子：world 卷里的 /mock/project/package.json；extra 并入清单顶层（多栈识别用
// devDependencies 声明 typescript）；scripts 里传 null 的键不写入
function f_writeScripts(fs, scripts, extra = {}) {
  const picked = {};
  for (const [key, value] of Object.entries(scripts)) if (value) picked[key] = value;
  fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: picked, ...extra }));
}

// 命令替身（命令边界，不替换编排、落账逻辑）：npm 替身回应静态检查段（修复后 lint 步骤为
// npm run lint）；node 替身回应覆盖率测试段。刻意不注册 eslint 替身——真实项目 eslint 只在
// node_modules/.bin，PATH 上没有；静态检查段若仍直启 eslint 即 spawn ENOENT（缺陷现场）。
// calls 记录每次 [命令, ...argv] 供命令断言。
function f_setupCommands(options) {
  f_writeScripts(options.fs, options.scripts, options.extra);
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
      const conf = options.test ?? { exitCode: 0, stdout: f_TAP_WITH_COVERAGE };
      if (conf.stdout) proc.stdout.write(conf.stdout);
      proc.emit('exit', conf.exitCode ?? 0, null);
      proc.emit('close', conf.exitCode ?? 0, null);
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
    tasks: [{ id: 'ct-lint-npm', name: f_TASK_NAME, cron: '0 3 1 1 *', enabled: true, createdAt: f_T0, updatedAt: f_T0, activatedAt: f_T0, lastHandledAt: null }],
  }));
}

// 推进一轮页面轮询并等刷新结束（REQ-20261208-006 统一口径）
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

// 命令账本断言：静态检查段恰一次 npm run lint（实参精确 ['run', '<脚本名>']），全程无直启
// eslint 的调用记录；覆盖率段恰一次 node 调用。calls 为空或形态不符时诊断带完整账本。
function f_assertNpmRunLintCalls(calls, lintScriptName, message) {
  const npmCalls = calls.filter((argv) => argv[0] === 'npm');
  assert.deepEqual(npmCalls, [['npm', 'run', lintScriptName]], `${message}：实际命令账本 ${JSON.stringify(calls)}`);
  assert.equal(calls.filter((argv) => argv[0] === 'eslint').length, 0, `静态检查段不得直启 eslint（eslint 只在项目本地，PATH 上没有）：${JSON.stringify(calls)}`);
  assert.equal(calls.filter((argv) => argv[0] === 'node').length, 1, `覆盖率测试段应执行一次 node 栈命令：${JSON.stringify(calls)}`);
}

/**
 * 场景：单栈（js）项目、eslint 只装在项目本地（不注册 eslint 替身模拟 PATH 上没有 eslint），
 * 清单声明 lint 与 test:coverage 脚本，从任务页点「立即运行」。
 * 输入：【文件】一条启用的定时任务、package.json 带 lint（eslint . --max-warnings 0）与
 * test:coverage；【命令】npm 替身与 node 替身均回应通过；【界面】任务行「立即运行」；【时钟】不推进。
 * 预期：静态检查段实际执行 npm run lint 恰一次且不直启 eslint（eslint ENOENT 不再发生）；静态
 * 检查段与覆盖率段均记通过；运行整体 ok，摘要为覆盖率测试通过。
 * 单号：BUG-20261219-016（EXPECT-01，关联 EXPECT-02）。
 */
test('SC-LN-01 eslint 只装在项目本地时静态检查段经 npm run lint 执行', async function testCronLintRunsViaNpmRun(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupCommands({ fs, calls, scripts: { lint: f_LINT_SCRIPT, 'test:coverage': f_COVERAGE_SCRIPT }, test: { exitCode: 0, stdout: f_TAP_WITH_COVERAGE } });
  } });
  // 基线：无运行记录
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  // 输入：任务行点「立即运行」
  await f_clickRunNow(f);
  // 等运行落终态（ok / failed 均为终态；红绿结论由下方断言给出，不在装配等待里判定）
  await expect.poll(() => f_latestRun(f)?.status, { timeout: 10_000, message: '等待运行落终态（装配等待）' }).toMatch(/^(ok|failed)$/);
  // 预期 1：静态检查段实际执行 npm run lint 恰一次，且无直启 eslint 的调用
  f_assertNpmRunLintCalls(calls, 'lint', '静态检查段应经 npm run lint 执行');
  // 预期 2：静态检查段与覆盖率段均记通过
  assert.equal(f_stage(f, 'lint')?.status, 'passed', `静态检查段应记通过：${JSON.stringify(f_latestRun(f).stages)}`);
  assert.equal(f_stage(f, 'test')?.status, 'passed', `覆盖率测试段应记通过：${JSON.stringify(f_latestRun(f).stages)}`);
  // 预期 3：运行整体成功，摘要无启动失败类文案
  assert.equal(f_latestRun(f).status, 'ok', `运行应整体成功：${JSON.stringify(f_latestRun(f).summary)}`);
  assert.doesNotMatch(f_latestRun(f).summary, /启动失败/, `摘要不应出现启动失败：${f_latestRun(f).summary}`);
});

/**
 * 场景：js + ts 多栈项目（清单 devDependencies 声明 typescript），两个栈命中同一 lint 脚本，
 * eslint 只装在项目本地（不注册 eslint 替身），从任务页点「立即运行」。
 * 输入：【文件】一条启用的定时任务、package.json 带 lint 与 test:coverage 且声明 typescript
 * 依赖；【命令】npm 替身与 node 替身均回应通过；【界面】任务行「立即运行」；【时钟】不推进。
 * 预期：同一 npm run lint 去重后只执行一次；覆盖率段照常执行一次；静态检查段通过、运行整体 ok。
 * 单号：BUG-20261219-016（EXPECT-04）。
 */
test('SC-LN-02 多栈命中同一 lint 脚本时 npm run lint 只执行一次', async function testMultiStackLintDedupedToSingleNpmRun(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupCommands({ fs, calls, scripts: { lint: f_LINT_SCRIPT, 'test:coverage': f_COVERAGE_SCRIPT }, extra: { devDependencies: { typescript: '^5.0.0' } }, test: { exitCode: 0, stdout: f_TAP_WITH_COVERAGE } });
  } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  await f_clickRunNow(f);
  await expect.poll(() => f_latestRun(f)?.status, { timeout: 10_000, message: '等待运行落终态（装配等待）' }).toMatch(/^(ok|failed)$/);
  // 预期 1：同一 lint 脚本去重后 npm run lint 只执行一次，无直启 eslint
  const npmCalls = calls.filter((argv) => argv[0] === 'npm');
  assert.deepEqual(npmCalls, [['npm', 'run', 'lint']], `多栈命中同一 lint 脚本应去重只执行一次：${JSON.stringify(calls)}`);
  assert.equal(calls.filter((argv) => argv[0] === 'eslint').length, 0, `静态检查段不得直启 eslint：${JSON.stringify(calls)}`);
  // 预期 2：覆盖率段照常执行一次；静态检查段通过
  assert.equal(calls.filter((argv) => argv[0] === 'node').length, 1, `覆盖率测试段应执行一次：${JSON.stringify(calls)}`);
  assert.equal(f_stage(f, 'lint')?.status, 'passed', `静态检查段应记通过：${JSON.stringify(f_latestRun(f).stages)}`);
});
