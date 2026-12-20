// BUG-20261220-007 定时任务覆盖率段：无显式语言声明的 js + ts 多栈项目（清单声明 typescript 依赖、
// 未声明 tsx），覆盖率段被 REQ-20261218-014 的「任一栈构成不出命令就一个都不跑」整体拦下——JS 栈
// 的覆盖率命令不再发起，既有用例 cron-lint-npm-run-bug-20261219-016 的 SC-LN-02 随之红灯。本单
// 期望（按 014 自己登记的护栏口径：无声明项目行为不变、定时任务仍按自动识别的栈逐栈跑）恢复
// 逐栈执行：JS 栈覆盖率命令照常发起一次，随后 TS 栈构成不出命令仍按「覆盖率测试未运行」失败收尾。
// 浏览器黑盒用例（lite 链：真实页面 + 生产前后端），装配沿用 cron-lint-npm-run-bug-20261219-016
// 与 manifest-language-cron-req-20261218-014：项目文件落 lite 内存卷、npm / node 在命令边界打桩、
// 时钟冻结不推进；用户命令替身没有逐例卸载的公开接口，定时任务用例单独成文件，不与其他替身需求
// 的文件混放。护栏（显式声明 js 只跑 JS 栈 = 014 SC-13、显式声明 ts 一个都不跑 = 014 SC-14、
// 多栈 lint 去重 = BUG-20261219-016 SC-LN-02）由各源单既有用例守护，本文件不重复登记。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_openBoard, i_runPollCycle } from '../../lib/lite-board.mjs';

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_TASK_NAME = '每天自动化测试';
const f_T0 = '2026-12-20T10:00:05.000Z';

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);
// 最近一条运行记录（账本按触发顺序追加，最新在末尾）
const f_latestRun = (f) => f_runs(f).at(-1) ?? null;
const f_stage = (f, stage) => f_latestRun(f)?.stages?.[stage] ?? null;

// 通过的 TAP 与覆盖率表（本单不核对覆盖率数值，给真实格式的末段覆盖率表即可）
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

// 与本体仓库一致的脚本行（真实形状：带旗标，不是干净短语）
const f_LINT_SCRIPT = 'eslint . --max-warnings 0';
const f_COVERAGE_SCRIPT = 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"';

// 命令替身（命令边界，不替换编排、落账逻辑）：npm 替身回应静态检查段（npm run lint）；node
// 替身回应覆盖率测试段（JS 栈）。calls 记录每次 [命令, ...argv] 供命令断言。刻意不注册 eslint
// 与 tsx——真实项目 eslint 只在 node_modules/.bin，tsx 未声明，PATH 上都没有。
function f_setupCommands(options) {
  options.fs.writeTextFile('/mock/project/package.json', JSON.stringify({
    name: 'demo-project',
    version: '1.0.0',
    scripts: { lint: f_LINT_SCRIPT, 'test:coverage': f_COVERAGE_SCRIPT },
    ...options.extra,
  }));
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

// 冻结时钟（lite-timer）：页面轮询与到期检查同一条时钟线，用例内不推进，不会触发到期运行
async function f_mockClock(t) {
  liteTimer.t_mock({ now: Date.parse(f_T0) });
  t.after(() => { liteTimer.t_unmock(); });
}

// 种子：一条启用的定时任务（cron 取极少命中的时刻）
function f_seedTask(fs) {
  fs.writeFileSync(f_TASKS_FILE, JSON.stringify({
    version: 1,
    tasks: [{ id: 'ct-cov-multistack', name: f_TASK_NAME, cron: '0 3 1 1 *', enabled: true, createdAt: f_T0, updatedAt: f_T0, activatedAt: f_T0, lastHandledAt: null }],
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

/**
 * 场景：无显式语言声明的 js + ts 多栈项目（清单 devDependencies 声明 typescript、未声明 tsx、
 * 没有 atb 字段），从任务页点「立即运行」，等运行落终态。
 * 输入：【文件】一条启用的定时任务、package.json 带 lint 与 test:coverage 脚本、devDependencies
 * 声明 typescript、无 atb 声明、未声明 tsx；【命令】npm 替身与 node 替身均回应通过；【界面】
 * 任务行「立即运行」；【时钟】不推进。
 * 预期：覆盖率段维持逐栈执行——JS 栈覆盖率命令照常发起恰好一次（红灯断言：014 整体拦下后为 0 次）；
 * 静态检查段 npm run lint 恰一次；静态检查段记通过；TS 栈构成不出命令仍按「覆盖率测试未运行」
 * 失败收尾且不自动提 Bug。
 * 单号：BUG-20261220-007（EXPECT-01）。
 */
test('SC-01 无声明的多栈项目 JS 栈覆盖率命令照常发起一次', async function testUndeclaredMultiStackCoverageRunsJsStackOnce(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupCommands({ fs, calls, extra: { devDependencies: { typescript: '^5.0.0' } } });
  } });
  // 基线：无运行记录
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  // 输入：任务行点「立即运行」
  await f_clickRunNow(f);
  // 等运行落终态（ok / failed 均为终态；红绿结论由下方断言给出，不在装配等待里判定）
  await expect.poll(() => f_latestRun(f)?.status, { timeout: 10_000, message: '等待运行落终态（装配等待）' }).toMatch(/^(ok|failed)$/);
  // 预期 1：静态检查段 npm run lint 恰一次，无直启 eslint
  const npmCalls = calls.filter((argv) => argv[0] === 'npm');
  assert.deepEqual(npmCalls, [['npm', 'run', 'lint']], `静态检查段应恰一次 npm run lint：${JSON.stringify(calls)}`);
  assert.equal(calls.filter((argv) => argv[0] === 'eslint').length, 0, `静态检查段不得直启 eslint：${JSON.stringify(calls)}`);
  // 预期 2（红灯断言）：JS 栈覆盖率命令照常发起恰好一次（现状被 014 整体拦下，一次都不跑）
  const nodeCalls = calls.filter((argv) => argv[0] === 'node');
  assert.equal(nodeCalls.length, 1, `无声明多栈项目覆盖率段应逐栈执行、JS 栈命令恰发起一次：${JSON.stringify(calls)}`);
  // 预期 3：静态检查段记通过；TS 栈构成不出命令仍按「覆盖率测试未运行」失败收尾
  assert.equal(f_stage(f, 'lint')?.status, 'passed', `静态检查段应记通过：${JSON.stringify(f_latestRun(f).stages)}`);
  assert.equal(f_latestRun(f).status, 'failed', `TS 栈缺 tsx 时运行应按失败收尾：${JSON.stringify(f_latestRun(f).summary)}`);
  assert.match(f_latestRun(f).summary, /覆盖率测试未运行/, `摘要应如实记「覆盖率测试未运行」：${f_latestRun(f).summary}`);
  assert.match(f_latestRun(f).summary, /tsx/, `摘要应点名缺少的 tsx：${f_latestRun(f).summary}`);
  // 预期 4：项目配置问题不自动提 Bug
  assert.deepEqual((f_latestRun(f).bugIds ?? []), [], `项目配置问题不自动提 Bug：${JSON.stringify(f_latestRun(f).bugIds)}`);
});
