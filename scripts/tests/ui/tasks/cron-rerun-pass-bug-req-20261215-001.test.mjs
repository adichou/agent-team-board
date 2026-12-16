// REQ-20261215-001 定时测试重跑转通过的用例自动提 Bug：浏览器黑盒用例（lite 链：真实页面 + 生产
// 前后端，装配与 cron-run-failure / cron-auto-bug-dedup 同型）。环境边界经 litenvi-node：npm 用户
// 命令替身返回受控 TAP（命令边界，不替换解析、归属、提 Bug 逻辑）；重跑只截获 Node 测试进程；
// 时钟边界经 node:module register hook 向 scripts/lib/cron-tasks.mjs 注入 lite-timer 遮蔽绑定；
// ATB_CRON_TICK_MS=100 加速到期检查。建单写盘失败经 lite-fs t_inject 注入 EACCES（环境边界故障，
// 不替换提 Bug 逻辑）。提 Bug 行为断言以 data/bugs/ 目录、条目状态文件与运行账本为独立观测面。
// 覆盖面（本单新行为）：SC-01 重跑转通过自动登记待接受 Bug（SPEC-01 / SPEC-03 / SPEC-05）；
// SC-09 / SC-10 已有未关闭转通过 Bug 时追加不新建（SPEC-06）；SC-07 建单失败
// 不改判并写明原因（SPEC-04）；SC-02 首轮全过不建单（SPEC-01 反向护栏，不登记）。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（仅 cron-tasks.mjs；模块尚未创建时钩子静默不生效，红灯不受影响）
const f_CRON_MODULE = new URL('../../../lib/cron-tasks.mjs', import.meta.url).href;
const f_timerPrepend = `import { setTimeout, clearTimeout, setInterval, clearInterval, Date } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-timer.mjs'))};\n`;
register('data:text/javascript,' + encodeURIComponent(`
export async function load(url, context, next) {
  const result = await next(url, context);
  if (url === ${JSON.stringify(f_CRON_MODULE)}) return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });

const f_originalTick = process.env.ATB_CRON_TICK_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_originalTick;
});
process.env.ATB_CRON_TICK_MS = '100';

const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_BUGS_DIR = `${i_BOARD_ROOT}/data/bugs`;
const f_EPOCH = Date.parse('2026-12-15T10:00:30.000Z');

// 转通过类自动 Bug 的统一标记行与登记行（与 README SPEC-06 同一行文字；去重识别判据）
const f_MARKER = '- 来源：全量测试重跑转通过自动登记（REQ-20261215-001）';

// 偶发失败用例现场：首轮失败、重跑一轮转通过（用例名不带正则特殊字符）
const f_CASE = 'SC-RP-01 偶发失败用例';
const f_FILE = '/mock/project/scripts/tests/flaky-case.test.mjs';
const f_MSG = '期望列表按更新时间倒序，首轮偶发为空';

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);
const f_bugDirs = (f) => f.environment.fs.listDir(f_BUGS_DIR).filter((n) => n.startsWith('BUG-')).sort();
const f_bugStateOf = (f, id) => f_readJson(f, `${i_BOARD_ROOT}/runtime/status/${id}.json`);
const f_readBugReadme = (f, id) => f.environment.fs.readTextFile(`${f_BUGS_DIR}/${id}/README.md`);
const f_re = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// npm 用户命令替身：lint 段缺省即时通过，测试段返回受控输出与退出码（命令边界替身，不替换
// 解析、归属、提 Bug 逻辑）
function f_setupNpm(options) {
  options.fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } }));
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (argv[0] === 'run' && argv[1] === 'lint') {
        proc.emit('exit', 0, null);
        proc.emit('close', 0, null);
        return;
      }
      if (options.stdout) proc.stdout.write(options.stdout);
      proc.emit('exit', options.exitCode, null);
      proc.emit('close', options.exitCode, null);
    },
  });
}

// 重跑只截获 Node 测试进程；服务启动与 ATB CLI 继续真实执行。
function f_setupRerun(t, calls, response) {
  const node = mgr.command('node');
  node.t_onRun(call => {
    if (!call.argv.includes('--test')) return undefined;
    calls.push([...call.argv]);
    return response(calls.length);
  });
  t.after(() => node.t_onRun(null));
}

async function f_mockClock(t) {
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
}

const f_createTask = (f, body = { name: '夜间全量测试', cron: '* * * * *', enabled: true }) =>
  f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, body);

// 首轮 TAP：一条无法归属的失败用例（文件名不带单号、未在任何条目文档登记，不落入预期红灯排除；
// 真实形状：带 location 与 error 的 TAP 失败块）
const f_TAP_FIRST_FAIL = [
  'TAP version 13',
  `not ok 1 - ${f_CASE}`,
  '  ---',
  "    code: 'ERR_ASSERTION'",
  `    message: ${f_MSG}`,
  `    at: Test.<anonymous> (${f_FILE}:8:3)`,
  '  ...',
  '# tests 1',
  '# pass 0',
  '# fail 1',
  '',
].join('\n');

// 重跑 TAP：该用例转通过
const f_TAP_RERUN_OK = [
  'TAP version 13',
  `ok 1 - ${f_CASE}`,
  '1..1',
  '# tests 1',
  '# pass 1',
  '# fail 0',
].join('\n');

// 首轮全过 TAP（反向护栏输入：没有任何失败用例）
const f_TAP_ALL_PASS = [
  'TAP version 13',
  'ok 1 - SC-OK-01 稳定用例',
  '# tests 1',
  '# pass 1',
  '# fail 0',
  '',
].join('\n');

// 播种一条既有转通过自动 Bug 的正文（统一标记行 + 转通过用例登记行 + 上一次运行记录）。
// 只写初始条件：登记行与现场文件；追加之后的变化全部由真实定时任务运行产生。
function f_seedReadme(bugId) {
  return [
    `# ${bugId} 全量测试重跑转通过：${f_CASE}`,
    '',
    f_MARKER,
    '看板定时任务「夜间全量测试」在 2026-12-15T01:30:00.000Z 结束的全量测试中，该用例首轮失败、重跑转通过，由看板自动登记。',
    '',
    `- 转通过用例：${f_CASE}`,
    `- 所在测试文件：${f_FILE}`,
    '- 转通过轮次：第 1 轮',
    `- 首轮错误：${f_MSG}`,
    '',
    '- 当次运行：run-20261215-013000-seed · 触发 2026-12-15T01:30:00.000Z',
    '',
    '重跑转通过，属偶发失败；现象只陈述、原因待排查（引入来源未定位，排查过程见当次运行记录）。',
  ].join('\n');
}

/**
 * 场景：定时测试首轮 1 条失败用例、重跑一轮转通过——整轮按通过处理的同时，为该用例自动登记一条
 * 待接受 Bug（REQ-20261215-001 SPEC-01 正常流程）。
 * 输入：【命令】npm 替身退出码 1、首轮失败 TAP；重跑替身返回该用例通过；【时钟】推进到触发分钟。
 * 预期：运行仍为 ok；恰新建 1 条待接受 Bug，正文含统一标记行、「- 转通过用例：」登记行、所在文件、
 * 转通过轮次、首轮错误首行、当次运行编号与输出位置（运行记录）、被测提交、「重跑转通过，属偶发失败」
 * 与「未定位」来源；运行账本关联 Bug 单号、无失败原因。
 * 单号：REQ-20261215-001（SPEC-01 / SPEC-03 / SPEC-05）。
 * 当前红灯原因：转通过提单行为未实现——收尾走 ok=true 的空关联分支，不建任何 Bug。 */
test('SC-01 重跑转通过自动登记待接受Bug', async function test_SC_01_重跑转通过自动登记待接受Bug(t) {
  await f_mockClock(t);
  const reruns = [];
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupNpm({ fs, exitCode: 1, stdout: f_TAP_FIRST_FAIL });
    f_setupRerun(t, reruns, () => ({ status: 0, stdout: f_TAP_RERUN_OK, stderr: '' }));
  } });
  assert.deepEqual(f_bugDirs(f), [], '触发前无任何 Bug');
  const head = f.environment.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  assert.match(head, /^[0-9a-f]{40}$/, '基线：项目根应有 HEAD 提交可作被测提交');
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '重跑转通过应进入通过终态（既有重跑机制）' }).toBe('ok');
  const run = f_runs(f)[0];
  assert.equal(run.rerun.rounds, 1, '基线：重跑一轮转通过');
  assert.equal(run.rerun.passedOnRerun.length, 1, '基线：转通过名单一条');
  // 预期 1（本单新行为，红灯点）：为转通过用例自动登记恰一条待接受 Bug
  const bugs = f_bugDirs(f);
  assert.equal(bugs.length, 1, `重跑转通过的用例应自动登记 1 条 Bug（REQ-20261215-001 SPEC-01）：${bugs.join(',')}`);
  const bugId = bugs[0];
  assert.equal(f_bugStateOf(f, bugId).status, 'submitted', '自动 Bug 应处于待接受');
  // 预期 2：Bug 内容可直接照着复现（SPEC-03）
  const readme = f_readBugReadme(f, bugId);
  assert.match(readme, new RegExp(f_re(f_MARKER)), '正文应有统一识别标记行（去重判据）');
  assert.match(readme, new RegExp(`- 转通过用例：${f_re(f_CASE)}`), '正文应有「- 转通过用例：」登记行（去重匹配键）');
  assert.match(readme, new RegExp(f_re('flaky-case.test.mjs')), '正文应记录所在测试文件');
  assert.match(readme, /第 1 轮/, '正文应记录转通过轮次');
  assert.match(readme, new RegExp(f_re(f_MSG)), '正文应记录首轮错误信息首行');
  assert.match(readme, new RegExp(f_re(run.id)), '正文应记录当次运行记录编号');
  assert.match(readme, /运行记录/, '正文应写明输出位置在运行记录（定时测试口径）');
  assert.match(readme, new RegExp(f_re(head)), '正文应记录被测提交（发起全量测试时的 HEAD）');
  assert.match(readme, /重跑转通过，属偶发失败/, '现象段应写明「重跑转通过，属偶发失败」且不预判原因');
  assert.match(readme, /未定位/, '引入来源应写「未定位」');
  // 预期 3：运行留痕与结论不受影响（SPEC-04 / SPEC-05）
  assert.deepEqual(run.bugIds, [bugId], `运行记录应关联自动 Bug 单号：${JSON.stringify(run.bugIds)}`);
  assert.equal(run.bugError ?? null, null, '登记成功时运行记录不应写失败原因');
});

/**
 * 场景（护栏，不登记进条目用例）：定时测试首轮全部通过——没有任何转通过用例，不得空建单
 *（REQ-20261215-001 SPEC-01 反向）。
 * 输入：【命令】npm 替身退出码 0、全部通过 TAP；【时钟】推进到触发分钟。
 * 预期：运行 ok、无重跑；不产生任何 Bug。 */
test('SC-02 首轮全过不产生任何Bug', async function test_SC_02_首轮全过不产生任何Bug(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupNpm({ fs, exitCode: 0, stdout: f_TAP_ALL_PASS });
  } });
  assert.deepEqual(f_bugDirs(f), [], '触发前无任何 Bug');
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '首轮全过应进入通过终态' }).toBe('ok');
  const run = f_runs(f)[0];
  assert.equal(run.rerun.rounds, 0, '首轮全过不重跑');
  assert.deepEqual(run.rerun.passedOnRerun, [], '无转通过名单');
  assert.deepEqual(f_bugDirs(f), [], '正常通过轮次不得空建单（SPEC-01 反向）');
});

/**
 * 场景：同一用例再次「首轮失败、重跑转通过」，看板已有其待接受的转通过自动 Bug——不重复新建，
 * 在既有 Bug 正文追加一次出现记录（REQ-20261215-001 SPEC-06，人工答复 2026-12-15）。
 * 输入：播种待接受转通过 Bug（统一标记行 + 「- 转通过用例：」登记行 + 上一次运行记录）；npm 替身
 * 返回同用例失败 TAP，重跑替身返回转通过。
 * 预期：不新建 Bug；本轮运行账本关联既有单号；既有单 README 追加出现记录（当次运行编号、转通过
 * 轮次、当次首轮错误首行）；待接受状态保持不变。
 * 单号：REQ-20261215-001（SPEC-06）。
 * 当前红灯原因：转通过提单与去重追加行为未实现——本轮运行不关联任何 Bug、既有单正文无追加记录。 */
test('SC-09 已有待接受转通过Bug追加不新建', async function test_SC_09_已有待接受转通过Bug追加不新建(t) {
  await f_mockClock(t);
  const reruns = [];
  const f_OLD_ID = 'BUG-20261215-901';
  const f_seed = f_seedReadme(f_OLD_ID);
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(1, { id: f_OLD_ID, type: 'bug', title: `全量测试重跑转通过：${f_CASE}`, status: 'submitted', docs: { 'README.md': f_seed } })],
    setup({ fs }) {
      f_setupNpm({ fs, exitCode: 1, stdout: f_TAP_FIRST_FAIL });
      f_setupRerun(t, reruns, () => ({ status: 0, stdout: f_TAP_RERUN_OK, stderr: '' }));
    },
  }));
  assert.deepEqual(f_bugDirs(f), [f_OLD_ID], '基线：只有播种的既有单');
  assert.equal(f_bugStateOf(f, f_OLD_ID).status, 'submitted', '基线：既有单处于待接受');
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '本轮应重跑转通过并按通过终态收尾' }).toBe('ok');
  const run = f_runs(f)[0];
  // 预期 1（红灯点）：不重复新建，本轮运行关联既有单
  assert.deepEqual(f_bugDirs(f), [f_OLD_ID], `不得新建 Bug：${f_bugDirs(f).join(',')}`);
  assert.deepEqual(run.bugIds, [f_OLD_ID], `本轮运行应关联既有转通过 Bug（SPEC-06）：${JSON.stringify(run.bugIds)}`);
  // 预期 2：既有单正文追加出现记录（当次运行编号、轮次、当次首轮错误首行）
  const after = f_readBugReadme(f, f_OLD_ID);
  assert.notEqual(after, f_seed, '既有单正文应追加出现记录');
  assert.match(after, new RegExp(f_re(run.id)), '追加记录应写明当次运行编号');
  assert.match(after, /第 1 轮/, '追加记录应写明转通过轮次');
  assert.match(after, new RegExp(f_re(f_MSG)), '追加记录应含该用例当次的首轮错误首行');
  // 预期 3：待接受状态保持不变（不替人把待接受点成已接受，也不产生重复流转）
  assert.equal(f_bugStateOf(f, f_OLD_ID).status, 'submitted', '待接受单状态应保持不变');
});

/**
 * 场景：同一用例再次转通过且既有转通过自动 Bug 处于已计划——追加出现记录后按既有规则把该单
 * 自动退回已接受（REQ-20261215-001 SPEC-06；退回流转与 REQ-20261207-001 失败类同口径）。
 * 输入：播种已计划转通过 Bug（统一标记行 + 「- 转通过用例：」登记行）；npm 替身返回同用例失败
 * TAP，重跑替身返回转通过。
 * 预期：不新建 Bug；既有单 README 追加出现记录；既有单状态退回已接受；本轮运行关联既有单号。
 * 单号：REQ-20261215-001（SPEC-06）。
 * 当前红灯原因：转通过提单与去重追加、退回已接受行为未实现——既有单状态停在已计划。 */
test('SC-10 已计划转通过Bug追加后退回已接受', async function test_SC_10_已计划转通过Bug追加后退回已接受(t) {
  await f_mockClock(t);
  const reruns = [];
  const f_OLD_ID = 'BUG-20261215-902';
  const f_seed = f_seedReadme(f_OLD_ID);
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(2, { id: f_OLD_ID, type: 'bug', title: `全量测试重跑转通过：${f_CASE}`, status: 'planned', docs: { 'README.md': f_seed } })],
    setup({ fs }) {
      f_setupNpm({ fs, exitCode: 1, stdout: f_TAP_FIRST_FAIL });
      f_setupRerun(t, reruns, () => ({ status: 0, stdout: f_TAP_RERUN_OK, stderr: '' }));
    },
  }));
  assert.deepEqual(f_bugDirs(f), [f_OLD_ID], '基线：只有播种的既有单');
  assert.equal(f_bugStateOf(f, f_OLD_ID).status, 'planned', '基线：既有单处于已计划');
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '本轮应重跑转通过并按通过终态收尾' }).toBe('ok');
  const run = f_runs(f)[0];
  // 预期 1（红灯点）：追加承接并退回已接受
  assert.deepEqual(f_bugDirs(f), [f_OLD_ID], `不得新建 Bug：${f_bugDirs(f).join(',')}`);
  assert.deepEqual(run.bugIds, [f_OLD_ID], `本轮运行应关联既有转通过 Bug（SPEC-06）：${JSON.stringify(run.bugIds)}`);
  const after = f_readBugReadme(f, f_OLD_ID);
  assert.notEqual(after, f_seed, '既有单正文应追加出现记录');
  assert.match(after, new RegExp(f_re(run.id)), '追加记录应写明当次运行编号');
  assert.equal(f_bugStateOf(f, f_OLD_ID).status, 'accepted', '已计划的既有单追加后应自动退回已接受');
});

/**
 * 场景：重跑转通过的登记动作失败（建单写盘注入 EACCES）——整轮结论不改判，失败原因如实写进
 * 运行记录，人工可据此手工补登（REQ-20261215-001 SPEC-04 / SPEC-05）。
 * 输入：【命令】npm 替身首轮失败 TAP、重跑转通过；【故障】lite-fs 对 data/bugs 路径的
 * writeFileSync 注入 EACCES（建单写 README 即失败）；【时钟】推进到触发分钟。
 * 预期：运行仍为 ok（真实结果不改判）；运行账本 bugIds 为空且写明登记失败原因；不留下可读的
 * Bug 正文。
 * 单号：REQ-20261215-001（SPEC-04 / SPEC-05）。
 * 当前红灯原因：转通过提单行为未实现——没有登记动作也就没有失败原因留痕（bugError 为空）。 */
test('SC-07 建单失败不改判并写明原因', async function test_SC_07_建单失败不改判并写明原因(t) {
  await f_mockClock(t);
  const reruns = [];
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupNpm({ fs, exitCode: 1, stdout: f_TAP_FIRST_FAIL });
    f_setupRerun(t, reruns, () => ({ status: 0, stdout: f_TAP_RERUN_OK, stderr: '' }));
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务应成功：HTTP ${created.status}`);
  // 输入：对 data/bugs 路径的写盘注入 EACCES（环境边界故障注入，读不拦）
  const rmSyncWrite = liteFs.t_inject({ op: 'writeFileSync', code: 'EACCES', matches: (target) => String(target).includes('/data/bugs/') });
  t.after(() => rmSyncWrite());
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '登记失败不改判，运行应仍按通过终态收尾' }).toBe('ok');
  const run = f_runs(f)[0];
  assert.equal(run.status, 'ok', '建单失败不改判：整轮仍按真实结果（通过）留痕');
  // 预期（红灯点）：失败原因写进运行记录
  assert.ok(run.bugError, `登记失败时运行记录应写明失败原因（SPEC-04）：${JSON.stringify(run.bugError)}`);
  assert.deepEqual(run.bugIds ?? [], [], '登记失败不产生关联单号');
  const readmes = f_bugDirs(f).filter((id) => f_exists(f, `${f_BUGS_DIR}/${id}/README.md`));
  assert.deepEqual(readmes, [], '登记失败不得留下可读的 Bug 正文（人工可按原因手工补登）');
});
