// REQ-20261209-001 定时测试分步编排（先 lint 后 test:coverage）：浏览器黑盒用例（lite 链：真实页面 +
// 生产前后端）。环境边界经 litenvi-node：npm 用户命令替身按 argv 两段分支回应（['run','lint'] 段 /
// ['run','test:coverage'] 段，命令边界，不替换编排、落账、阶段推进逻辑），世界内补
// /mock/project/package.json 脚本种子；时钟边界经 node:module register hook 向
// scripts/lib/cron-tasks.mjs 注入 lite-timer 遮蔽绑定（与 cron-stage-run 同型装配）。
// 页面周期定时由预装暂停的页面时钟驱动（REQ-20261208-006），经 i_runPollCycle 推进并等刷新落定。
// 覆盖面：两进程按序各执行一次且不再执行 npm test、阶段起止取自两个进程（SPEC-01）、lint 失败
// 不跑测试并按失败落账提 Bug（SPEC-02）、运行中阶段进度随两个进程切换（SPEC-06）。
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
const f_T0 = '2026-12-09T09:30:05.000Z'; // 本轮运行开始的虚拟时刻
const f_AT = (ms, from = f_T0) => new Date(Date.parse(from) + ms).toISOString(); // 缺省自冻结纪元起算；BUG-20261211-010 起首例受理锚点可传入
const f_TAP_OK = ['TAP version 13', 'ok 1 - a', 'ok 2 - b', '# tests 2', '# pass 2', '# fail 0', ''].join('\n');
// ESLint 风格的 lint 失败输出：含 error 行（错误摘要的取材），无 TAP 用例行
const f_LINT_FAIL = [
  '/mock/project/scripts/web/app.js',
  "  128:7  error  'unusedVar' is assigned a value but never used  no-unused-vars",
  '',
  '✖ 1 problem (1 error, 0 warnings)',
  '',
].join('\n');

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);
// 本轮运行某个阶段的账本记录（stages.<阶段>）；没有记录时为 null
const f_stage = (f, stage) => f_runs(f)[0]?.stages?.[stage] ?? null;
// 自动登记的 Bug 目录数（既有行为：运行失败自动提一条待接受的 Bug）
const f_bugCount = (f) => f.environment.fs.listDir(`${i_BOARD_ROOT}/data/bugs`).filter((name) => name.startsWith('BUG-')).length;

// 项目脚本种子：world 卷里的 /mock/project/package.json；scripts 里传 null 的键不写入
function f_writeScripts(fs, scripts) {
  const picked = {};
  for (const [key, value] of Object.entries(scripts)) if (value) picked[key] = value;
  fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: picked }));
}
const f_BOTH_SCRIPTS = { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' };

// npm 用户命令替身（两段分支）：argv 为 ['run','lint'] 时按 options.lint 回应（缺省通过、无输出），
// 其余 argv（['run','test:coverage'] 等）按 options.test 回应；对应段 gate 数组非空时挂起进程
// 不退出，由用例写入输出后释放。calls 记录每次 argv 供命令断言。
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
// 释放挂起的进程：补写剩余输出并按给定退出码结束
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
    tasks: [{ id: 'ct-two-step-1', name: f_TASK_NAME, cron: '0 3 1 1 *', enabled: true, createdAt: f_T0, updatedAt: f_T0, activatedAt: f_T0, lastHandledAt: null }],
  }));
}

// 推进一轮页面轮询并等刷新结束（页签数据与已用时间都随轮询更新；REQ-20261208-006 统一口径）
const f_refresh = (f) => i_runPollCycle(f);

// 任务模块 →「定时任务」页签，等任务行出现
async function f_openCronTab(f) {
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#runsView [data-bmode="cron"]').click();
  await f_refresh(f);
  const row = f.page.locator('#runsView [data-task-id]').filter({ hasText: f_TASK_NAME });
  await row.waitFor({ state: 'visible', timeout: 10_000 });
  return row;
}
// 点「立即运行」不等运行中指示：快速结束的运行（lint 失败）行内不出现「终止」按钮，等它会超时
async function f_clickRunNow(f) {
  const row = await f_openCronTab(f);
  await row.getByRole('button', { name: `立即运行：${f_TASK_NAME}`, exact: true }).click();
  return row;
}
// 点「立即运行」并等运行中指示（行内「终止」按钮）出现：闸门挂起场景运行会停在运行中
async function f_clickRunNowGated(f) {
  const row = await f_openCronTab(f);
  await row.getByRole('button', { name: `立即运行：${f_TASK_NAME}`, exact: true }).click();
  await row.getByRole('button', { name: '终止', exact: true }).waitFor({ state: 'visible', timeout: 10_000 });
  return row;
}

// 读定位钩子的文字（空白归一）；钩子不存在返回 null，由用例断言——读取处不等待、不判定
async function f_text(locator) {
  if (await locator.count() !== 1) return null;
  return (await locator.textContent()).replace(/\s+/g, ' ').trim();
}
const f_runsStages = (f) => f.page.locator('#runsView [data-cron-stages]');
const f_row = (block, stage) => block.locator(`[data-stage="${stage}"]`);

/**
 * 场景：项目有 lint 与 test:coverage 脚本，任务行点「立即运行」后定时测试分两步执行；从运行账本
 * 核对两个进程的执行顺序、次数与各阶段起止。
 * 输入：【文件】一条启用的定时任务、package.json 带 lint 与 test:coverage；【命令】npm 替身两段
 * 分支，lint 段挂起 5 秒后释放（退出码 0、无输出），test:coverage 段挂起，再推进 7 秒后以通过的
 * TAP（2 通过 0 失败）释放；【界面】任务行「立即运行」；【时钟】开始后推进 5 秒释放 lint，再推进
 * 7 秒释放测试进程。
 * 预期：先执行 ['run','lint'] 且只执行一次，lint 退出码 0 后才执行 ['run','test:coverage']，全程
 * 恰两次调用、不含 npm test；「静态检查」阶段起止取自 lint 进程（耗时 5 秒），「全量测试」阶段起止
 * 取自测试进程（耗时 7 秒）；测试输出进入账本（通过 2 失败 0），运行记通过。
 * 单号：REQ-20261209-001（SPEC-01）。
 * BUG-20261211-010 修订：BUG-20261211-008 修复使开板装配在冻结时钟下按驱动预算推进共享虚拟
 * 时钟，本文件首个开板用例的受理时刻不再是 f_T0；绝对时刻断言改为「受理锚点 + 受控推进量」
 * 口径（锚点取账本受理时刻，推进量仍为测试控制的 5 秒 / 7 秒），两进程窗口语义不变。 */
test('SC-2S-01 先执行 npm run lint 通过后再执行 npm run test:coverage', async function testTwoStepRunsLintThenCoverage(t) {
  await f_mockClock(t);
  const calls = [];
  const gateLint = [];
  const gateTest = [];
  t.after(() => { for (const proc of gateLint.splice(0)) f_finishNpm(proc, '', 0); for (const proc of gateTest.splice(0)) f_finishNpm(proc, f_TAP_OK, 0); });
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) { f_setupNpm({ fs, calls, gateLint, gateTest }); } });
  // 基线：无运行记录、未调用 npm
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  // 输入：任务行点「立即运行」——lint 进程被闸门挂住
  await f_clickRunNowGated(f);
  await expect.poll(() => calls.length, { timeout: 10_000, message: '等待第一个 npm 调用（装配等待）' }).toBe(1);
  // 受理时刻锚点（BUG-20261211-010 修订）：开板装配推进共享虚拟时钟后受理时刻不早于冻结纪元，
  // 阶段起止以此为基准按受控推进量推算
  const runStart = f_runs(f)[0].startedAt;
  assert.ok(Date.parse(runStart) >= Date.parse(f_T0), `受理时刻应不早于冻结纪元：${runStart}`);
  // 预期 1：第一个进程是 npm run lint，且阶段账本记静态检查进行中、其余三段等待中
  assert.deepEqual(calls, [['run', 'lint']], `第一个进程应为 npm run lint：${JSON.stringify(calls)}`);
  assert.equal(f_stage(f, 'lint')?.status, 'running', `lint 进程运行期间静态检查应记进行中：${JSON.stringify(f_runs(f)[0].stages)}`);
  assert.equal(f_stage(f, 'lint')?.startedAt, runStart, '静态检查开始时间应为本轮受理时刻');
  assert.equal(f_stage(f, 'test')?.status, 'pending', '测试进程未启动前全量测试应记等待中');
  // 输入：推进 5 秒释放 lint（退出码 0）——test:coverage 进程被闸门挂住
  await liteTimer.t_advanceMs(5_000);
  f_finishNpm(gateLint.shift(), '', 0);
  await expect.poll(() => calls.length, { timeout: 10_000, message: '等待第二个 npm 调用（装配等待）' }).toBe(2);
  // 预期 2：lint 通过后才开始 npm run test:coverage；静态检查阶段起止取自 lint 进程（5 秒）
  f_assertTwoSegmentCalls(calls, `两进程应按序各执行一次且不含 npm test：${JSON.stringify(calls)}`);
  await expect.poll(() => f_stage(f, 'test')?.status, { timeout: 10_000, message: '等待全量测试阶段开始（装配等待）' }).toBe('running');
  assert.equal(f_stage(f, 'lint')?.status, 'passed', 'lint 退出码 0 后静态检查应记通过');
  assert.equal(f_stage(f, 'lint')?.finishedAt, f_AT(5_000, runStart), '静态检查结束时间应为受理后第 5 秒（lint 进程结束时刻）');
  assert.equal(f_stage(f, 'lint')?.durationMs, 5_000, '静态检查耗时取自 lint 进程窗口（5 秒）');
  assert.equal(f_stage(f, 'test')?.startedAt, f_AT(5_000, runStart), '全量测试开始时间应为测试进程启动时刻（lint 进程边界）');
  // 输入：再推进 7 秒，以通过的 TAP 释放测试进程
  await liteTimer.t_advanceMs(7_000);
  f_finishNpm(gateTest.shift(), f_TAP_OK, 0);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 10_000, message: '等待运行结束（装配等待）' }).toBe('ok');
  // 预期 3：全量测试阶段起止取自测试进程（7 秒）；测试输出进入账本；全程恰两次调用
  assert.equal(f_stage(f, 'test')?.status, 'passed', '测试进程退出码 0 后全量测试应记通过');
  assert.equal(f_stage(f, 'test')?.finishedAt, f_AT(12_000, runStart), '全量测试结束时间应为受理后第 12 秒（测试进程结束时刻）');
  assert.equal(f_stage(f, 'test')?.durationMs, 7_000, '全量测试耗时取自测试进程窗口（7 秒）');
  assert.equal(f_runs(f)[0].test?.ran, true, '测试段应记为已运行');
  assert.equal(f_runs(f)[0].test?.pass, 2, '通过数应取自测试进程的 TAP 输出');
  assert.equal(f_runs(f)[0].test?.fail, 0, '失败数应取自测试进程的 TAP 输出');
  assert.equal(calls.length, 2, '全程应恰执行两个进程，不再执行 npm test');
});

/**
 * 场景：lint 进程退出码 1（ESLint 风格错误输出），运行按失败收尾并自动提 Bug。
 * 输入：【文件】一条启用的定时任务、package.json 带 lint 与 test:coverage；【命令】npm 替身 lint 段
 * 退出码 1 并交付含 error 行的 ESLint 输出，test:coverage 段配置为通过的 TAP（若被调用即证明违反
 * 规格）；【界面】任务行「立即运行」；【时钟】不推进。
 * 预期：测试进程不被启动（命令恰一次且为 lint）；运行记失败；lint.ok=false、test.ran=false；摘要为
 * 「lint 失败，测试未运行」并带出输出里的错误摘要；「全量测试」「失败重跑」两阶段未执行、汇总失败；
 * 自动提 1 条 Bug。
 * 单号：REQ-20261209-001（SPEC-02）。
 * 当前红灯原因：定时任务仍执行单条 npm test（替身测试段返回通过 TAP），运行记通过且命令序列断言失败。 */
test('SC-2S-02 lint 失败时测试不执行并按失败落账提 Bug', async function testLintFailureStopsBeforeTests(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    f_setupNpm({ fs, calls, lint: { exitCode: 1, stdout: f_LINT_FAIL }, test: { exitCode: 0, stdout: f_TAP_OK } });
  } });
  // 基线：无运行记录、无自动登记的 Bug
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  assert.equal(f_bugCount(f), 0, '操作前不应有自动登记的 Bug');
  // 输入：任务行点「立即运行」
  await f_clickRunNow(f);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 10_000, message: '等待运行落终态（装配等待）' }).toMatch(/^(ok|failed)$/);
  // 预期 0：运行应按失败收尾（旧实现会把这次运行记为通过，先断言成败再断言其余口径）
  assert.equal(f_runs(f)[0]?.status, 'failed', `lint 失败后运行应记失败：${f_runs(f)[0]?.status}`);
  // 预期 1：测试进程未被启动，命令恰一次且为 npm run lint
  assert.deepEqual(calls, [['run', 'lint']], `lint 失败后不得再执行测试进程（也不得回退 npm test）：${JSON.stringify(calls)}`);
  const run = f_runs(f)[0];
  // 预期 2：失败落账——lint 失败、测试未运行、摘要带 lint 错误摘要
  assert.equal(run.lint?.ok, false, `lint 段应记失败：${JSON.stringify(run.lint)}`);
  assert.ok(String(run.lint?.error || '').includes('no-unused-vars'), `lint 错误摘要应带出输出里的 error 行：${JSON.stringify(run.lint)}`);
  assert.equal(run.test?.ran, false, '测试段应记为未运行');
  assert.match(run.summary, /lint 失败，测试未运行/, `摘要应说明 lint 失败测试未运行：${run.summary}`);
  assert.ok(run.summary.includes('no-unused-vars'), `摘要应带出 lint 的错误摘要：${run.summary}`);
  // 预期 3：阶段结论——静态检查失败，全量测试与失败重跑未执行，汇总失败
  assert.equal(f_stage(f, 'lint')?.status, 'failed', 'lint 失败时静态检查应记失败');
  assert.equal(f_stage(f, 'test')?.status, 'not-run', 'lint 失败时全量测试应记未执行');
  assert.equal(f_stage(f, 'rerun')?.status, 'not-run', 'lint 失败时失败重跑应记未执行');
  assert.equal(f_stage(f, 'summary')?.status, 'failed', '汇总结果应与运行结果一致记失败');
  // 预期 4：按既有规则自动提 Bug
  assert.equal(f_bugCount(f), 1, `lint 失败应自动提 1 条 Bug：${f_bugCount(f)}`);
});

/**
 * 场景：运行中在任务模块查看阶段列表，进度随两个进程切换（lint 进行中 → 通过 + 全量测试进行中）。
 * 输入：【文件】一条启用的定时任务、package.json 带 lint 与 test:coverage；【命令】npm 替身 lint 段
 * 挂起、释放（退出码 0）后 test:coverage 段挂起、以通过 TAP 释放；【界面】任务行「立即运行」后读
 * 任务模块阶段列表，每次命令推进后手动推进一轮页面轮询；【时钟】lint 释放前推进 8 秒。
 * 预期：lint 进程运行期间「静态检查」行显示进行中且已用随时钟递增（8 秒）、「全量测试」等待中；lint
 * 释放、测试进程启动后「静态检查」显示通过（8 秒）、「全量测试」显示进行中；测试释放后两行都显示通过。
 * 单号：REQ-20261209-001（SPEC-06）。
 * 当前红灯原因：定时任务仍执行单条 npm test，首段命令断言失败，进度无从按两个进程切换。 */
test('SC-2S-06 运行中阶段进度跟随两个进程切换', async function testStageProgressFollowsTwoProcesses(t) {
  await f_mockClock(t);
  const calls = [];
  const gateLint = [];
  const gateTest = [];
  t.after(() => { for (const proc of gateLint.splice(0)) f_finishNpm(proc, '', 0); for (const proc of gateTest.splice(0)) f_finishNpm(proc, f_TAP_OK, 0); });
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) { f_setupNpm({ fs, calls, gateLint, gateTest }); } });
  // 基线：没有运行时任务模块不显示阶段列表
  await f_clickRunNowGated(f);
  await expect.poll(() => calls.length, { timeout: 10_000, message: '等待第一个 npm 调用（装配等待）' }).toBe(1);
  assert.deepEqual(calls, [['run', 'lint']], `lint 进程应先行：${JSON.stringify(calls)}`);
  // 输入：推进 8 秒并刷新一轮页面轮询
  await liteTimer.t_advanceMs(8_000);
  await f_refresh(f);
  // 预期 1：lint 进程运行期间——静态检查进行中（已用 8 秒），全量测试等待中
  let lintText = await f_text(f_row(f_runsStages(f), 'lint'));
  let testText = await f_text(f_row(f_runsStages(f), 'test'));
  assert.ok(lintText, `运行中任务模块应显示静态检查行：${JSON.stringify(lintText)}`);
  assert.ok(lintText.includes('静态检查（lint）') && lintText.includes('进行中') && lintText.includes('已用 8 秒'), `lint 进程运行期间静态检查行应显示进行中与已用 8 秒：${lintText}`);
  assert.ok(testText === null || testText.includes('等待中'), `测试进程未启动前全量测试行应显示等待中：${testText}`);
  // 输入：释放 lint——测试进程启动并被闸门挂住；刷新后重读
  f_finishNpm(gateLint.shift(), '', 0);
  await expect.poll(() => calls.length, { timeout: 10_000, message: '等待第二个 npm 调用（装配等待）' }).toBe(2);
  f_assertTwoSegmentCalls(calls, `lint 通过后应启动测试进程：${JSON.stringify(calls)}`);
  await expect.poll(() => f_stage(f, 'test')?.status, { timeout: 10_000, message: '等待全量测试阶段开始（装配等待）' }).toBe('running');
  await f_refresh(f);
  // 预期 2：测试进程运行期间——静态检查通过（8 秒），全量测试进行中
  lintText = await f_text(f_row(f_runsStages(f), 'lint'));
  testText = await f_text(f_row(f_runsStages(f), 'test'));
  assert.ok(lintText && lintText.includes('通过') && lintText.includes('8 秒') && !lintText.includes('已用'), `lint 结束后静态检查行应显示通过与耗时 8 秒：${lintText}`);
  assert.ok(testText && testText.includes('全量测试') && testText.includes('进行中'), `测试进程运行期间全量测试行应显示进行中：${testText}`);
  // 输入：以通过的 TAP 释放测试进程
  f_finishNpm(gateTest.shift(), f_TAP_OK, 0);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 10_000, message: '等待运行结束（装配等待）' }).toBe('ok');
  await f_refresh(f);
  // 预期 3：结束后静态检查与全量测试都显示通过
  lintText = await f_text(f_row(f_runsStages(f), 'lint'));
  testText = await f_text(f_row(f_runsStages(f), 'test'));
  assert.ok(lintText && lintText.includes('通过'), `结束后静态检查行应显示通过：${lintText}`);
  assert.ok(testText && testText.includes('全量测试') && testText.includes('通过'), `结束后全量测试行应显示通过：${testText}`);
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
