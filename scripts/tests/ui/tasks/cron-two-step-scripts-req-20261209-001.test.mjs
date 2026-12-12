// REQ-20261209-001 定时测试分步编排（脚本矩阵）：浏览器黑盒用例（lite 链：真实页面 + 生产前后端）。
// 环境边界经 litenvi-node：npm 用户命令替身按 argv 两段分支回应（命令边界，不替换脚本检查、编排、
// 落账逻辑），世界内的 /mock/project/package.json 脚本种子逐例配置（齐全 / 缺 lint / 缺
// test:coverage / 全缺）；时钟边界经 node:module register hook 向 scripts/lib/cron-tasks.mjs 注入
// lite-timer 遮蔽绑定（与 cron-stage-run 同型装配）。页面周期定时由预装暂停的页面时钟驱动
// （REQ-20261208-006），经 i_runPollCycle 推进并等刷新落定。
// 覆盖面：从 test:coverage 输出恢复分支覆盖率采集并恢复界面显示（SPEC-03）、输出无覆盖率报告时
// 如实记未采集（SPEC-03）、缺 lint 脚本（SPEC-04）、缺 test:coverage 脚本不回退（SPEC-05）、
// 两脚本全缺时两个提示与单一 Bug（SPEC-04 / SPEC-05）。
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

// npm 用户命令替身（两段分支）：argv 为 ['run','lint'] 时按 options.lint 回应（缺省通过、无输出），
// 其余 argv（['run','test:coverage'] 等）按 options.test 回应；段配置 gate 数组非空时挂起进程不退出。
// calls 记录每次 argv 供命令断言。
function f_setupNpm(options) {
  f_writeScripts(options.fs, options.scripts ?? f_BOTH_SCRIPTS);
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      options.calls?.push([...argv]);
      const lint = argv[0] === 'run' && argv[1] === 'lint';
      const conf = lint ? (options.lint ?? { exitCode: 0, stdout: '' }) : (options.test ?? { exitCode: 0, stdout: '' });
      if (conf.stdout) proc.stdout.write(conf.stdout);
      const gate = lint ? options.gateLint : options.gateTest;
      if (gate) { gate.push(proc); return; }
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
 * 场景：两脚本齐全，test:coverage 输出末尾带真实格式的覆盖率报告（per-file 行 90.00、all files 行
 * 76.25），恢复分支覆盖率采集并在界面显示。
 * 输入：【文件】一条启用的定时任务、package.json 带 lint 与 test:coverage；【命令】npm 替身 lint 段
 * 通过，test:coverage 段通过并交付含「all files」行的覆盖率表；【界面】任务行「立即运行」→ 顶栏
 * 「全局」；【时钟】不推进。
 * 预期：实际执行的是 npm run lint 与 npm run test:coverage（不是 npm test）；运行记录 coverage.branch
 * 等于 all files 行的 76.25（保留两位小数，不取 per-file 行的 90.00）；摘要含「分支覆盖率 76.25%
 * （暂无比较基准）」（无历史成功运行）；「定时测试结果」卡重新显示这句覆盖率文案。
 * 单号：REQ-20261209-001（SPEC-01 / SPEC-03）。
 * 当前红灯原因：定时任务仍执行单条 npm test，命令断言失败；覆盖率采集前提未恢复。 */
test('SC-2S-03 从 test:coverage 输出采集 all files 分支覆盖率并恢复界面显示', async function testCoverageCollectedFromCoverageScript(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupNpm({ fs, calls, test: { exitCode: 0, stdout: f_TAP_WITH_COVERAGE } });
  } });
  // 基线：无运行记录（也没有历史成功运行可作比较基准）
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  // 输入：任务行点「立即运行」
  await f_clickRunNow(f);
  await expect.poll(() => f_latestRun(f)?.status, { timeout: 10_000, message: '等待运行结束（装配等待）' }).toBe('ok');
  // 预期 1：实际执行的是两段脚本命令，不是 npm test
  f_assertTwoSegmentCalls(calls, `应按序执行 lint 与 test:coverage：${JSON.stringify(calls)}`);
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
 * 场景：test:coverage 脚本存在但输出末尾没有覆盖率报告（如脚本漏了覆盖率参数），摘要如实写
 * 「本次未采集到分支覆盖率」。
 * 输入：【文件】同上一例；【命令】npm 替身 test:coverage 段通过但只交付不带覆盖率表的 TAP；
 * 【界面】任务行「立即运行」→ 顶栏「全局」；【时钟】不推进。
 * 预期：命令仍是两段脚本命令；运行通过但 coverage 为空；摘要含「本次未采集到分支覆盖率」且不出现
 * 臆造的覆盖率数值；界面显示同一句而不是覆盖率数值。
 * 单号：REQ-20261209-001（SPEC-01 / SPEC-03）。
 * 当前红灯原因：定时任务仍执行单条 npm test，命令断言失败。 */
test('SC-2S-04 输出没有覆盖率报告时摘要如实写未采集', async function testMissingCoverageReportStaysHonest(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupNpm({ fs, calls, test: { exitCode: 0, stdout: f_TAP_OK } });
  } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  await f_clickRunNow(f);
  await expect.poll(() => f_latestRun(f)?.status, { timeout: 10_000, message: '等待运行结束（装配等待）' }).toBe('ok');
  // 预期 1：命令是两段脚本命令；测试通过了，但覆盖率未采集
  f_assertTwoSegmentCalls(calls, `应按序执行 lint 与 test:coverage：${JSON.stringify(calls)}`);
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
 * 场景：package.json 有 test:coverage 但没有 lint 脚本，运行记失败并提 Bug；配好 lint 后下一轮正常。
 * 输入：【文件】一条启用的定时任务、package.json 只有 test:coverage；【命令】npm 替身两段分支
 * （齐全后测试段返回通过的 TAP）；【界面】任务行「立即运行」共三次（前两次脚本缺失，第三次补齐
 * lint 后）；【时钟】不推进。
 * 预期：第一轮不执行任何 npm 调用（检查与测试都不执行），摘要写明「项目未配置 lint 脚本，无法执行
 * 静态检查」，三个阶段（静态检查/全量测试/失败重跑）都未执行，自动提 1 条 Bug；第二轮同一问题不重复
 * 提单（仍 1 条）；补上 lint 脚本后第三轮按两段顺序正常执行并通过。
 * 单号：REQ-20261209-001（SPEC-04 / SPEC-01）。
 * 当前红灯原因：定时任务不检查 package.json 脚本、仍执行单条 npm test，缺脚本场景命令断言与摘要断言失败。 */
test('SC-2S-05 没有 lint 脚本时记失败提 Bug 且补齐后恢复', async function testMissingLintScriptFailsWithoutRunning(t) {
  await f_mockClock(t);
  const calls = [];
  let envFs = null;
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    envFs = fs;
    f_setupNpm({ fs, calls, scripts: { lint: null, 'test:coverage': f_BOTH_SCRIPTS['test:coverage'] }, test: { exitCode: 0, stdout: f_TAP_OK } });
  } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  assert.equal(f_bugCount(f), 0, '操作前不应有自动登记的 Bug');
  // 第一轮：缺 lint 脚本
  await f_clickRunNow(f);
  await expect.poll(() => f_latestRun(f)?.status, { timeout: 10_000, message: '等待第一轮落终态（装配等待）' }).toMatch(/^(ok|failed)$/);
  // 预期 0：运行应按失败收尾（旧实现会把这次运行记为通过，先断言成败再断言其余口径）
  assert.equal(f_latestRun(f)?.status, 'failed', `缺 lint 脚本时运行应记失败：${f_latestRun(f)?.status}`);
  // 预期 1：不执行任何检查或测试（npm 一次都不被调用）
  assert.deepEqual(calls, [], `缺 lint 脚本时不应执行任何命令：${JSON.stringify(calls)}`);
  // 预期 2：失败落账与摘要提示；三个阶段都未执行
  let run = f_latestRun(f);
  assert.match(run.summary, /项目未配置 lint 脚本，无法执行静态检查/, `摘要应写明 lint 脚本未配置：${run.summary}`);
  assert.equal(f_stage(f, 'lint')?.status, 'not-run', `缺 lint 脚本时静态检查应记未执行：${JSON.stringify(run.stages)}`);
  assert.equal(f_stage(f, 'test')?.status, 'not-run', '缺 lint 脚本时全量测试应记未执行');
  assert.equal(f_stage(f, 'rerun')?.status, 'not-run', '缺 lint 脚本时失败重跑应记未执行');
  // 预期 3：自动提 1 条 Bug；同一问题第二轮不重复提单
  assert.equal(f_bugCount(f), 1, `缺 lint 脚本应自动提 1 条 Bug：${f_bugCount(f)}`);
  await f_clickRunNow(f);
  await expect.poll(() => f_runs(f).length, { timeout: 10_000, message: '等待第二轮产生新记录（装配等待）' }).toBe(2);
  await expect.poll(() => f_latestRun(f)?.status, { timeout: 10_000, message: '等待第二轮落终态（装配等待）' }).toMatch(/^(ok|failed)$/);
  assert.equal(f_latestRun(f)?.status, 'failed', `第二轮缺 lint 脚本仍应记失败：${f_latestRun(f)?.status}`);
  assert.equal(f_bugCount(f), 1, `同一问题不重复提单：${f_bugCount(f)}`);
  assert.match(f_latestRun(f).summary, /项目未配置 lint 脚本，无法执行静态检查/, '第二轮摘要提示不变');
  // 输入：补上 lint 脚本，第三轮
  f_writeScripts(envFs, f_BOTH_SCRIPTS);
  await f_clickRunNow(f);
  await expect.poll(() => f_runs(f).length, { timeout: 10_000, message: '等待第三轮产生新记录（装配等待）' }).toBe(3);
  await expect.poll(() => f_latestRun(f)?.status, { timeout: 10_000, message: '等待第三轮落终态（装配等待）' }).toBe('ok');
  // 预期 4：下一轮按两段顺序正常执行并通过；不再提示未配置
  f_assertTwoSegmentCalls(calls, `补齐脚本后应按两段顺序执行：${JSON.stringify(calls)}`);
  assert.doesNotMatch(f_latestRun(f).summary, /未配置/, `补齐脚本后不应再提示未配置：${f_latestRun(f).summary}`);
});

/**
 * 场景：package.json 有 lint 但没有 test:coverage 脚本，lint 照常先执行且通过，测试不执行且不回退
 * 到 npm test。
 * 输入：【文件】一条启用的定时任务、package.json 只有 lint；【命令】npm 替身 lint 段通过；测试段
 * 配置为通过的 TAP（若被调用即证明违反规格——回退或误执行都会在这里显形）；【界面】任务行
 * 「立即运行」；【时钟】不推进。
 * 预期：命令恰一次且为 npm run lint；静态检查阶段通过；运行失败，摘要写明「项目未配置 test:coverage
 * 脚本，无法采集分支覆盖率」；「全量测试」「失败重跑」未执行；自动提 1 条 Bug。
 * 单号：REQ-20261209-001（SPEC-05）。
 * 当前红灯原因：定时任务仍执行单条 npm test，命令断言与摘要断言失败。 */
test('SC-2S-07 没有 test:coverage 脚本时 lint 照常执行且不回退 npm test', async function testMissingCoverageScriptRunsLintOnly(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupNpm({ fs, calls, scripts: { lint: f_BOTH_SCRIPTS.lint, 'test:coverage': null }, lint: { exitCode: 0, stdout: '' }, test: { exitCode: 0, stdout: f_TAP_OK } });
  } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  assert.equal(f_bugCount(f), 0, '操作前不应有自动登记的 Bug');
  await f_clickRunNow(f);
  await expect.poll(() => f_latestRun(f)?.status, { timeout: 10_000, message: '等待运行落终态（装配等待）' }).toMatch(/^(ok|failed)$/);
  // 预期 0：运行应按失败收尾（旧实现会把这次运行记为通过，先断言成败再断言其余口径）
  assert.equal(f_latestRun(f)?.status, 'failed', `缺 test:coverage 时运行应记失败：${f_latestRun(f)?.status}`);
  // 预期 1：lint 照常先执行且只执行这一个进程（不回退 npm test、不执行测试段）
  assert.deepEqual(calls, [['run', 'lint']], `只应执行 npm run lint，不回退 npm test：${JSON.stringify(calls)}`);
  assert.equal(f_stage(f, 'lint')?.status, 'passed', 'lint 通过时静态检查应记通过');
  // 预期 2：失败落账——摘要提示 test:coverage 未配置；测试与重跑未执行
  const run = f_latestRun(f);
  assert.match(run.summary, /项目未配置 test:coverage 脚本，无法采集分支覆盖率/, `摘要应写明 test:coverage 未配置：${run.summary}`);
  assert.equal(run.test?.ran, false, '测试段应记为未运行');
  assert.equal(f_stage(f, 'test')?.status, 'not-run', '缺 test:coverage 时全量测试应记未执行');
  assert.equal(f_stage(f, 'rerun')?.status, 'not-run', '缺 test:coverage 时失败重跑应记未执行');
  // 预期 3：自动提 1 条 Bug
  assert.equal(f_bugCount(f), 1, `缺 test:coverage 应自动提 1 条 Bug：${f_bugCount(f)}`);
});

/**
 * 场景：package.json 两个脚本都没有，两个提示都出现，且只提一个 Bug。
 * 输入：【文件】一条启用的定时任务、package.json 的 scripts 为空；【命令】npm 替身（两段分支，若被
 * 调用即违反规格）；【界面】任务行「立即运行」；【时钟】不推进。
 * 预期：不执行任何 npm 调用；运行失败，摘要同时含「项目未配置 lint 脚本，无法执行静态检查」与
 * 「项目未配置 test:coverage 脚本，无法采集分支覆盖率」；自动提的 Bug 恰 1 条（同一规则不拆两条）。
 * 单号：REQ-20261209-001（SPEC-04 / SPEC-05）。
 * 当前红灯原因：定时任务不检查 package.json 脚本、仍执行单条 npm test，摘要不会出现两个提示。 */
test('SC-2S-08 两个脚本都缺失时两个提示都出现且只提一个 Bug', async function testBothScriptsMissingSingleBug(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupNpm({ fs, calls, scripts: { lint: null, 'test:coverage': null } });
  } });
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  assert.equal(f_bugCount(f), 0, '操作前不应有自动登记的 Bug');
  await f_clickRunNow(f);
  await expect.poll(() => f_latestRun(f)?.status, { timeout: 10_000, message: '等待运行落终态（装配等待）' }).toMatch(/^(ok|failed)$/);
  // 预期 0：运行应按失败收尾（旧实现会把这次运行记为通过，先断言成败再断言其余口径）
  assert.equal(f_latestRun(f)?.status, 'failed', `两脚本都缺失时运行应记失败：${f_latestRun(f)?.status}`);
  // 预期 1：不执行任何命令
  assert.deepEqual(calls, [], `两脚本都缺失时不应执行任何命令：${JSON.stringify(calls)}`);
  // 预期 2：两个提示都出现在摘要里
  const run = f_latestRun(f);
  assert.match(run.summary, /项目未配置 lint 脚本，无法执行静态检查/, `摘要应含 lint 未配置提示：${run.summary}`);
  assert.match(run.summary, /项目未配置 test:coverage 脚本，无法采集分支覆盖率/, `摘要应含 test:coverage 未配置提示：${run.summary}`);
  // 预期 3：只提一个 Bug
  assert.equal(f_bugCount(f), 1, `两脚本缺失只应提 1 条 Bug：${f_bugCount(f)}`);
  assert.deepEqual(run.bugIds ?? [], f.environment.fs.listDir(`${i_BOARD_ROOT}/data/bugs`).filter((name) => name.startsWith('BUG-')), '账本应关联这唯一的自动 Bug');
});

// REQ-20261211-004 SPEC-01 影响修订：test:coverage 段经 npm `--` 附加一路 node:test sidecar
// reporter（tap→stdout 保留，stdout 输出与既有口径一致），所以本文件对 npm 替身 calls 的
// 两段编排断言改为结构化形态：段序列（lint / test:coverage 交替）与段名钉死不变；附加的
// 4 个参数按形态断言——前两个固定（tap→stdout），reporter 模块与事件文件是运行产物
//（runtime/cron 下，文件名含运行 id），按「目录 + 文件名形态」断言，不做完整路径精确相等
//（路径含运行 id 与绝对数据目录，不是用例可预知的稳定契约）。
function f_assertTwoSegmentCalls(calls, message) {
  assert.equal(calls.length % 2, 0, `${message}（段数应为偶数：lint 与 test:coverage 成对）`);
  const expectedPairs = [];
  for (let i = 0; i < calls.length / 2; i++) expectedPairs.push(['run', 'lint'], ['run', 'test:coverage']);
  assert.deepEqual(calls.map((argv) => argv.slice(0, 2)), expectedPairs, message);
  for (const testArgv of calls.filter((argv) => argv[1] === 'test:coverage')) {
    assert.equal(testArgv.length, 7, 'test:coverage 段经 -- 恰附加 4 个 sidecar reporter 参数（REQ-20261211-004 SPEC-01）');
    assert.deepEqual(testArgv.slice(2, 5), ['--', '--test-reporter=tap', '--test-reporter-destination=stdout'], 'test:coverage 段经 -- 先保留 tap→stdout（REQ-20261211-004 SPEC-01）');
    assert.match(String(testArgv[5]), /^--test-reporter=.+\/runtime\/cron\/slow-case-reporter\.mjs$/, '附加 reporter 模块在 runtime/cron 运行产物目录（REQ-20261211-004 SPEC-01）');
    assert.match(String(testArgv[6]), /^--test-reporter-destination=.+\/runtime\/cron\/tmp-case-events-.+\.jsonl$/, '附加事件文件在 runtime/cron 运行产物目录（REQ-20261211-004 SPEC-01）');
  }
}
