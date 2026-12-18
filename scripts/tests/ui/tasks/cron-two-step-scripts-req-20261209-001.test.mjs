// REQ-20261209-001 定时测试分步编排（脚本矩阵）：浏览器黑盒用例（lite 链：真实页面 + 生产前后端）。
// REQ-20261218-006 SPEC-03 / SPEC-07 修订：两段命令改取语言路由栈对象——静态检查段执行栈对象
// lint 方法返回的脚本步骤（清单声明 lint 时为 eslint 形态、不经 npm 包一层），覆盖率测试段执行
// 栈对象覆盖率运行方法（node --test --experimental-test-coverage + 统计范围排除旗标，单栈时按
// REQ-20261211-004 附加 sidecar reporter 采集耗时）；缺 npm 脚本不再失败提 Bug——清单未声明
// lint 时静态检查段记未执行、未声明 test:coverage 时覆盖率段照常走栈命令（修订依据见各用例）。
// 环境边界经 litenvi-node：栈命令替身按段分支回应（命令边界，不替换编排、落账逻辑），世界内的
// /mock/project/package.json 脚本种子逐例配置（齐全 / 缺 lint / 缺 test:coverage / 全缺）；时钟
// 边界：scripts/lib/cron-tasks.mjs 显式从 litenvi-node/lite-timer.mjs 导入时间绑定（未 t_mock 时
// 透传原生）（与 cron-stage-run 同型装配）。页面周期定时由预装暂停的页面时钟驱动
//（REQ-20261208-006），经 i_runPollCycle 推进并等刷新落定。覆盖面：从栈命令输出恢复分支覆盖率
// 采集并恢复界面显示（SPEC-03）、输出无覆盖率报告时如实记未采集（SPEC-03）、缺 lint 脚本时
// 静态检查段不执行且覆盖率照常（REQ-20261218-006 SPEC-07）、缺 test:coverage 脚本照常走栈命令
//（REQ-20261218-006 SPEC-07）、两脚本全缺时两段按栈口径执行且不提 Bug（REQ-20261218-006 SPEC-07）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_openBoard, i_runPollCycle } from '../../lib/lite-board.mjs';

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_TASK_NAME = '每天自动化测试';
const f_T0 = '2026-12-09T09:30:05.000Z';

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);
// 最近一条运行记录（账本按触发顺序追加，最新在末尾）
const f_latestRun = (f) => f_runs(f).at(-1) ?? null;
const f_stage = (f, stage) => f_latestRun(f)?.stages?.[stage] ?? null;
const f_bugCount = (f) => f.environment.fs.listDir(`${i_BOARD_ROOT}/data/bugs`).filter((name) => name.startsWith('BUG-')).length;

// 通过的 TAP 与覆盖率报告（分支列在 per-file 行与 all files 行取不同值，钉「取 all files 行」）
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

// 项目脚本种子：world 卷里的 /mock/project/package.json；scripts 里传 null 的键不写入
function f_writeScripts(fs, scripts) {
  const picked = {};
  for (const [key, value] of Object.entries(scripts)) if (value) picked[key] = value;
  fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: picked }));
}
const f_BOTH_SCRIPTS = { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' };

// 栈命令替身（REQ-20261218-006 SPEC-03 两段命令形态）：eslint 替身回应静态检查段（清单声明
// 的 lint 脚本步骤），node 替身回应覆盖率测试段（栈目录覆盖率命令）；段配置 gate 数组非空时
// 挂起进程不退出。calls 记录每次 [命令, ...argv] 供命令断言。
function f_setupStackCommands(options) {
  f_writeScripts(options.fs, options.scripts ?? f_BOTH_SCRIPTS);
  mgr.t_defineUserCommand('eslint', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      options.calls.push(['eslint', ...argv]);
      const conf = options.lint ?? { exitCode: 0, stdout: '' };
      if (conf.stdout) proc.stdout.write(conf.stdout);
      if (options.gateLint) { options.gateLint.push(proc); return; }
      proc.emit('exit', conf.exitCode ?? 0, null);
      proc.emit('close', conf.exitCode ?? 0, null);
    },
  });
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      options.calls.push(['node', ...argv]);
      const conf = options.test ?? { exitCode: 0, stdout: '' };
      if (conf.stdout) proc.stdout.write(conf.stdout);
      if (options.gateTest) { options.gateTest.push(proc); return; }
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
    tasks: [{ id: 'ct-two-step-2', name: f_TASK_NAME, cron: '0 3 1 1 *', enabled: true, createdAt: f_T0, updatedAt: f_T0, activatedAt: f_T0, lastHandledAt: null }],
  }));
}

// 推进一轮页面轮询并等刷新结束（REQ-20261208-006 统一口径）
const f_refresh = (f) => i_runPollCycle(f);

// 任务模块 →「定时任务」页签，等任务行出现；运行可能很快结束（脚本缺失即时失败），不等待运行中指示
async function f_openCronTab(f) {
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#runsView [data-bmode="cron"]').click();
  await f_refresh(f);
  const row = f.page.locator('#runsView [data-task-id]').filter({ hasText: f_TASK_NAME });
  await row.waitFor({ state: 'visible', timeout: 10_000 });
  return row;
}
const f_clickRunNow = async (f) => f_openCronTab(f).then((row) => row.getByRole('button', { name: `立即运行：${f_TASK_NAME}`, exact: true }).click());

// 打开全局面板并等「定时测试结果」区渲染（摘要卡先于其余内容存在的既有元素）
async function f_openGlobal(f) {
  await f.page.locator('#btnGlobal').click();
  await f.page.locator('#cronResultsRegion .cron-summary-card').first().waitFor({ state: 'visible', timeout: 10_000 });
  await f.page.clock.runFor(50); // REQ-20261208-006 陷阱 2：弹窗渲染挂起的 i18n 重翻译（setTimeout(0)）在暂停时钟下需推进冲刷
}
const f_globalSummary = (f) => f.page.locator('[aria-label="定时测试结果"] .cron-run-summary-text');

/**
 * 场景：清单声明 lint 与 test:coverage 脚本，覆盖率输出末尾带真实格式的覆盖率报告（per-file 行
 * 90.00、all files 行 76.25），恢复分支覆盖率采集并在界面显示。
 * 输入：【文件】一条启用的定时任务、package.json 带 lint 与 test:coverage；【命令】栈命令替身——
 * 静态检查段（eslint）通过，覆盖率测试段（node）通过并交付含「all files」行的覆盖率表；【界面】
 * 任务行「立即运行」→ 顶栏「全局」；【时钟】不推进。
 * 预期：实际执行的是栈目录两段命令（eslint 脚本步骤 + node --test --experimental-test-coverage，
 * 不是 npm run）；运行记录 coverage.branch 等于 all files 行的 76.25（保留两位小数，不取 per-file
 * 行的 90.00）；摘要含「分支覆盖率 76.25%（暂无比较基准）」（无历史成功运行）；「定时测试结果」
 * 卡重新显示这句覆盖率文案。
 * 单号：REQ-20261209-001（SPEC-01 / SPEC-03）；REQ-20261218-006 SPEC-03 修订命令形态（修订依据见文件头）。 */
test('SC-2S-03 从覆盖率输出采集 all files 分支覆盖率并恢复界面显示', async function testCoverageCollectedFromStackCommand(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupStackCommands({ fs, calls, test: { exitCode: 0, stdout: f_TAP_WITH_COVERAGE } });
  } });
  // 基线：无运行记录（也没有历史成功运行可作比较基准）
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  // 输入：任务行点「立即运行」
  await f_clickRunNow(f);
  await expect.poll(() => f_latestRun(f)?.status, { timeout: 10_000, message: '等待运行结束（装配等待）' }).toBe('ok');
  // 预期 1：实际执行的是栈目录两段命令，不是 npm run
  f_assertTwoSegmentCalls(calls, `应按序执行静态检查与覆盖率测试：${JSON.stringify(calls)}`);
  // 预期 2：coverage.branch 取「all files」行的分支列 76.25，保留两位小数
  const run = f_latestRun(f);
  assert.equal(run.coverage?.branch, 76.25, `分支覆盖率应取 all files 行的 76.25：${JSON.stringify(run.coverage)}`);
  assert.equal(run.coverage?.baseline ?? null, null, '没有历史成功运行时没有比较基准');
  assert.equal(run.coverage?.alert, false, '没有比较基准不判下降告警');
  assert.match(run.summary, /分支覆盖率 76\.25%（暂无比较基准）/, `摘要应显示覆盖率与暂无比较基准：${run.summary}`);
  // 预期 3：「定时测试结果」卡重新显示覆盖率行
  await f_openGlobal(f);
  await expect(f_globalSummary(f), '界面应重新显示分支覆盖率一行').toContainText('分支覆盖率 76.25%（暂无比较基准）');
});

/**
 * 场景：覆盖率命令输出末尾没有覆盖率报告（如栈命令没带覆盖率参数），摘要如实写「本次未采集到
 * 分支覆盖率」。
 * 输入：【文件】同上一例；【命令】栈命令替身覆盖率段通过但只交付不带覆盖率表的 TAP；【界面】
 * 任务行「立即运行」→ 顶栏「全局」；【时钟】不推进。
 * 预期：命令仍是栈目录两段命令；运行通过但 coverage 为空；摘要含「本次未采集到分支覆盖率」且
 * 不出现臆造的覆盖率数值；界面显示同一句而不是覆盖率数值。
 * 单号：REQ-20261209-001（SPEC-01 / SPEC-03）；REQ-20261218-006 SPEC-03 修订命令形态（修订依据见文件头）。 */
test('SC-2S-04 输出没有覆盖率报告时摘要如实写未采集', async function testMissingCoverageReportStaysHonest(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupStackCommands({ fs, calls, test: { exitCode: 0, stdout: f_TAP_OK } });
  } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  await f_clickRunNow(f);
  await expect.poll(() => f_latestRun(f)?.status, { timeout: 10_000, message: '等待运行结束（装配等待）' }).toBe('ok');
  // 预期 1：命令是栈目录两段命令；测试通过了，但覆盖率未采集
  f_assertTwoSegmentCalls(calls, `应按序执行静态检查与覆盖率测试：${JSON.stringify(calls)}`);
  const run = f_latestRun(f);
  assert.equal(run.coverage ?? null, null, `输出没有覆盖率报告时不得编造覆盖率：${JSON.stringify(run.coverage)}`);
  // 预期 2：摘要如实写「本次未采集到分支覆盖率」
  assert.match(run.summary, /本次未采集到分支覆盖率/, `摘要应如实写未采集：${run.summary}`);
  assert.doesNotMatch(run.summary, /分支覆盖率 \d/, `摘要不得出现臆造的覆盖率数值：${run.summary}`);
  // 预期 3：界面显示同一句
  await f_openGlobal(f);
  await expect(f_globalSummary(f), '界面应显示未采集说明').toContainText('本次未采集到分支覆盖率');
});

/**
 * 场景：清单没声明 lint 脚本——静态检查段记未执行、不判失败，覆盖率测试照常走栈命令并通过，
 * 不自动提 Bug；补上 lint 脚本后下一轮静态检查段照常执行（REQ-20261218-006 SPEC-07：缺 npm
 * 脚本不再失败提 Bug）。
 * 输入：【文件】一条启用的定时任务、package.json 只有 test:coverage；【命令】栈命令替身两段分支
 * （补齐 lint 前后覆盖率段都返回通过的 TAP）；【界面】任务行「立即运行」共两次（补齐 lint 前后
 * 各一次）；【时钟】不推进。
 * 预期：第一轮运行通过、静态检查段记 not-run、覆盖率段照常执行、不提 Bug；补上 lint 脚本后第二
 * 轮静态检查段记 passed、摘要不再有未配置类提示。
 * 单号：REQ-20261209-001（SPEC-04）；REQ-20261218-006 SPEC-07 修订（修订依据见文件头）。
 * 修订前场景：缺 lint 脚本时记失败并提 Bug、补齐后恢复。 */
test('SC-2S-05 没有 lint 脚本时静态检查不执行且覆盖率照常', async function testMissingLintSkipsLintStage(t) {
  await f_mockClock(t);
  const calls = [];
  let envFs = null;
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    envFs = fs;
    f_setupStackCommands({ fs, calls, scripts: { lint: null, 'test:coverage': f_BOTH_SCRIPTS['test:coverage'] }, test: { exitCode: 0, stdout: f_TAP_OK } });
  } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  assert.equal(f_bugCount(f), 0, '操作前不应有自动登记的 Bug');
  // 第一轮：缺 lint 脚本
  await f_clickRunNow(f);
  await expect.poll(() => f_latestRun(f)?.status, { timeout: 10_000, message: '等待第一轮落终态（装配等待）' }).toBe('ok');
  // 预期 1：运行通过、不提 Bug（REQ-20261218-006 SPEC-07）
  assert.equal(f_bugCount(f), 0, `缺 lint 脚本不再自动提 Bug：${f_bugCount(f)}`);
  // 预期 2：静态检查段记未执行；只有覆盖率段一次栈命令调用
  assert.equal(f_stage(f, 'lint')?.status, 'not-run', `缺 lint 脚本时静态检查应记未执行：${JSON.stringify(f_latestRun(f).stages)}`);
  assert.equal(calls.filter((argv) => argv[0] === 'eslint').length, 0, '未声明 lint 脚本时不应执行静态检查');
  assert.equal(calls.filter((argv) => argv[0] === 'node').length, 1, '覆盖率测试应执行一次栈命令');
  assert.equal(f_stage(f, 'test')?.status, 'passed', '覆盖率测试段应记通过');
  assert.match(f_latestRun(f).summary, /覆盖率测试通过/, `摘要应为覆盖率测试通过：${f_latestRun(f).summary}`);
  // 输入：补上 lint 脚本，第二轮
  f_writeScripts(envFs, f_BOTH_SCRIPTS);
  await f_clickRunNow(f);
  await expect.poll(() => f_runs(f).length, { timeout: 10_000, message: '等待第二轮产生新记录（装配等待）' }).toBe(2);
  await expect.poll(() => f_latestRun(f)?.status, { timeout: 10_000, message: '等待第二轮落终态（装配等待）' }).toBe('ok');
  // 预期 3：静态检查段照常执行并通过；摘要无未配置类提示
  assert.equal(f_stage(f, 'lint')?.status, 'passed', '补齐 lint 后静态检查应记通过');
  assert.equal(calls.filter((argv) => argv[0] === 'eslint').length, 1, '补齐 lint 后应执行一次静态检查');
  assert.doesNotMatch(f_latestRun(f).summary, /未配置/, `补齐脚本后不应再提示未配置：${f_latestRun(f).summary}`);
});

/**
 * 场景：清单声明 lint 但没有 test:coverage 脚本——静态检查照常执行，覆盖率测试段走栈目录命令
 *（不再依赖清单脚本），运行通过并采集覆盖率（REQ-20261218-006 SPEC-07：缺 test:coverage 脚本
 * 不再失败提 Bug、不存在「回退 npm test」形态）。
 * 输入：【文件】一条启用的定时任务、package.json 只有 lint；【命令】栈命令替身两段通过（覆盖率
 * 段交付通过的 TAP）；【界面】任务行「立即运行」；【时钟】不推进。
 * 预期：静态检查执行一次；覆盖率段执行栈命令一次；运行通过；无自动提 Bug。
 * 单号：REQ-20261209-001（SPEC-05）；REQ-20261218-006 SPEC-07 修订（修订依据见文件头）。
 * 修订前场景：缺 test:coverage 脚本时 lint 照常执行、测试不执行且提 Bug。 */
test('SC-2S-07 没有 test:coverage 脚本时照常走栈命令采集覆盖率', async function testMissingCoverageScriptRunsStackCommand(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupStackCommands({ fs, calls, scripts: { lint: f_BOTH_SCRIPTS.lint, 'test:coverage': null }, lint: { exitCode: 0, stdout: '' }, test: { exitCode: 0, stdout: f_TAP_WITH_COVERAGE } });
  } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  assert.equal(f_bugCount(f), 0, '操作前不应有自动登记的 Bug');
  await f_clickRunNow(f);
  await expect.poll(() => f_latestRun(f)?.status, { timeout: 10_000, message: '等待运行落终态（装配等待）' }).toBe('ok');
  // 预期 1：运行通过、不提 Bug（REQ-20261218-006 SPEC-07）
  assert.equal(f_bugCount(f), 0, `缺 test:coverage 脚本不再自动提 Bug：${f_bugCount(f)}`);
  // 预期 2：两段照常执行（静态检查一次 + 栈目录覆盖率命令一次）
  assert.equal(calls.filter((argv) => argv[0] === 'eslint').length, 1, '静态检查应执行一次');
  assert.equal(calls.filter((argv) => argv[0] === 'node').length, 1, '覆盖率测试应执行一次栈命令');
  assert.equal(f_stage(f, 'lint')?.status, 'passed', '静态检查应记通过');
  assert.equal(f_stage(f, 'test')?.status, 'passed', '覆盖率测试段应记通过');
  assert.equal(f_latestRun(f).coverage?.branch, 76.25, `栈命令输出照常采集覆盖率：${JSON.stringify(f_latestRun(f).coverage)}`);
});

/**
 * 场景：清单两个脚本都没有——静态检查段记未执行、覆盖率段走栈命令，运行通过且不提 Bug
 *（REQ-20261218-006 SPEC-07）。
 * 输入：【文件】一条启用的定时任务、package.json 的 scripts 为空；【命令】栈命令替身（若静态
 * 检查被调用即违反规格）；【界面】任务行「立即运行」；【时钟】不推进。
 * 预期：静态检查不执行；覆盖率段执行栈命令一次；运行通过；不提 Bug；摘要为覆盖率测试通过。
 * 单号：REQ-20261209-001（SPEC-04 / SPEC-05）；REQ-20261218-006 SPEC-07 修订（修订依据见文件头）。
 * 修订前场景：两脚本都缺失时失败落账并提一条 Bug。 */
test('SC-2S-08 两个脚本都缺失时按栈口径执行且不提 Bug', async function testBothScriptsMissingRunsStackCommand(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupStackCommands({ fs, calls, scripts: { lint: null, 'test:coverage': null }, test: { exitCode: 0, stdout: f_TAP_OK } });
  } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  assert.equal(f_bugCount(f), 0, '操作前不应有自动登记的 Bug');
  await f_clickRunNow(f);
  await expect.poll(() => f_latestRun(f)?.status, { timeout: 10_000, message: '等待运行落终态（装配等待）' }).toBe('ok');
  // 预期 1：运行通过、不提 Bug
  assert.equal(f_bugCount(f), 0, `两脚本都缺失不再自动提 Bug：${f_bugCount(f)}`);
  // 预期 2：静态检查未执行，覆盖率段走栈命令
  assert.equal(f_stage(f, 'lint')?.status, 'not-run', `未声明 lint 时静态检查应记未执行：${JSON.stringify(f_latestRun(f).stages)}`);
  assert.equal(calls.filter((argv) => argv[0] === 'eslint').length, 0, '未声明 lint 脚本时不应执行静态检查');
  assert.equal(calls.filter((argv) => argv[0] === 'node').length, 1, '覆盖率测试应执行一次栈命令');
  assert.match(f_latestRun(f).summary, /覆盖率测试通过/, `摘要应为覆盖率测试通过：${f_latestRun(f).summary}`);
  assert.deepEqual(f_latestRun(f).bugIds ?? [], [], '不应关联任何自动 Bug');
});

// REQ-20261211-004 SPEC-01 影响修订 + REQ-20261218-006 SPEC-03 命令形态修订：覆盖率段为栈目录
// 命令（node --test --experimental-test-coverage，单栈时附加 sidecar reporter 参数）——本文件对
// calls 的两段编排断言改为结构化形态：段序列（eslint / node 交替）钉死；栈命令形态断言——前两
// 个实参固定（--test + 覆盖率参数）与覆盖率排除旗标；附加的 4 个 sidecar 参数按形态断言——前两
// 个固定（tap→stdout），reporter 模块与事件文件是运行产物（runtime/cron 下，文件名含运行 id），
// 按「目录 + 文件名形态」断言，不做完整路径精确相等（路径含运行 id 与绝对数据目录，不是用例可
// 预知的稳定契约）。
function f_assertTwoSegmentCalls(calls, message) {
  assert.equal(calls.length % 2, 0, `${message}（段数应为偶数：静态检查与覆盖率测试成对）`);
  const expectedCommands = [];
  for (let i = 0; i < calls.length / 2; i++) expectedCommands.push(['eslint'], ['node']);
  assert.deepEqual(calls.map((argv) => argv.slice(0, 1)), expectedCommands, message);
  for (const lintArgv of calls.filter((argv) => argv[0] === 'eslint')) {
    assert.deepEqual(lintArgv, ['eslint', '.'], '静态检查段执行清单声明的 lint 脚本步骤（不经 npm 包一层，REQ-20261218-006 SPEC-03）');
  }
  for (const testArgv of calls.filter((argv) => argv[0] === 'node')) {
    assert.deepEqual(testArgv.slice(1, 3), ['--test', '--experimental-test-coverage'], '覆盖率段为栈目录命令（node --test --experimental-test-coverage，REQ-20261218-006 SPEC-03）');
    assert.match(String(testArgv[3]), /^--test-coverage-exclude=/, '栈命令自带覆盖率统计范围排除旗标（REQ-20261218-006 SPEC-03）');
    const sidecar = testArgv.slice(-4);
    assert.deepEqual(sidecar.slice(0, 2), ['--test-reporter=tap', '--test-reporter-destination=stdout'], 'sidecar 先保留 tap→stdout（REQ-20261211-004 SPEC-01）');
    assert.match(String(sidecar[2]), /^--test-reporter=.+\/runtime\/cron\/slow-case-reporter\.mjs$/, '附加 reporter 模块在 runtime/cron 运行产物目录（REQ-20261211-004 SPEC-01）');
    assert.match(String(sidecar[3]), /^--test-reporter-destination=.+\/runtime\/cron\/tmp-case-events-.+\.jsonl$/, '附加事件文件在 runtime/cron 运行产物目录（REQ-20261211-004 SPEC-01）');
  }
}
