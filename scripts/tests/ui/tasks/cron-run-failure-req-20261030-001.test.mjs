// REQ-20261030-001 定时任务失败处理：浏览器黑盒用例（lite 链：真实页面 + 生产前后端）。
// 环境边界经 litenvi-node：npm 用户命令替身返回受控 TAP / lint 输出与退出码（命令边界，不替换
// 解析、归属、提 Bug 逻辑）；时钟边界：scripts/lib/cron-tasks.mjs 显式从 litenvi-node/lite-timer.mjs 导入时间绑定（未 t_mock 时透传原生）（与 cron-run-trigger 同型装配）；ATB_CRON_TICK_MS=100 加速到期检查。 覆盖面：失败用例归属判定与预期红灯排除（文件名单号 → 计划内条目排除；无法归属保留）+ 自动提 Bug 与创建留痕提交（SPEC-06 / SPEC-09）；lint 失败时测试未运行标注与提 Bug（SPEC-09）；同一条 用例再次失败不重复提单、追加到未完成 Bug（SPEC-09 去重）。
// 界面 CRUD 与触发/延后/终止分别在 cron-tasks-ui / cron-run-trigger 文件。
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

const f_originalTick = process.env.ATB_CRON_TICK_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_originalTick;
});
process.env.ATB_CRON_TICK_MS = '100';

const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_BUGS_DIR = `${i_BOARD_ROOT}/data/bugs`;
const f_EPOCH = Date.parse('2026-11-25T10:00:30.000Z');

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);
const f_bugDirs = (f) => f.environment.fs.listDir(f_BUGS_DIR).filter((n) => n.startsWith('BUG-')).sort();

// 栈命令替身（REQ-20261218-006 SPEC-03 两段命令形态）：eslint 替身回应静态检查段（清单声明的
// lint 脚本步骤），node 替身回应覆盖率测试段（栈目录覆盖率命令）；gate 非空时挂起进程不退出，
// 由用例分段写入输出后释放（两段按到达序共用一份 gate）。calls 记录每次 [命令, ...argv] 供命令断言。
function f_setupStackCommands(options) {
  let f_nodeSeq = 0;
  // 内置 node 实现（REQ-20261218-006：node 替身只拦覆盖率测试段形态；CLI 经 node 直拉
  //（spawn node <…>/atb.mjs …）回落内置实现真实执行，不进替身）
  const f_builtinNode = mgr.command('node').t_impl?.() ?? null;
  let seq = 0;
  options.fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // REQ-20261209-001 两段编排：启动前检查 lint 与 test:coverage 脚本配置
    mgr.t_defineUserCommand('eslint', {
    i_runSync: () => ({ status: options.lint?.exitCode ?? 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      options.calls?.push(['eslint', ...argv]);
      if (options.spawnError) { queueMicrotask(() => proc.emit('error', options.spawnError)); return; } // 启动失败模拟（REQ-20261208-006：延后一个微任务派发 error 事件）
      const lint = options.lint ?? {};
      if (lint.stdout) proc.stdout.write(lint.stdout);
      proc.emit('exit', lint.exitCode ?? 0, null); // 静态检查段即时通过（原语义：闸门只挂覆盖率测试段）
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

// 重跑只截获 Node 测试进程；服务启动与 ATB CLI 继续真实执行。
function f_setupRerun(t, calls, response) {
  const node = mgr.command('node');
  node.t_onRun(call => {
    if (!call.argv.includes('--test') || call.argv.includes('--experimental-test-coverage')) return undefined; // 覆盖率段（栈命令，REQ-20261218-006 SPEC-03）不进重跑闸门，交回命令替身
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

// 两轮失败 TAP：同一条无法归属的失败用例（SC-B-01），错误信息不同（模拟两次运行的现场差异）
const f_tapRound = (message) => [
  'TAP version 13',
  'not ok 1 - SC-B-01 无主失败用例',
  '  ---',
  "    code: 'ERR_ASSERTION'",
  `    message: ${message}`,
  '    at: Test.<anonymous> (/mock/project/scripts/tests/orphan-case.test.mjs:8:3)',
  '  ...',
  '# tests 1',
  '# pass 0',
  '# fail 1',
  '',
].join('\n');
const f_MSG_1 = '期望按更新时间倒序，实际按创建顺序';
const f_MSG_2 = '期望按更新时间倒序，实际仍为创建顺序（第二轮复现）';

// 混合失败 TAP：文件名带单号（REQ-20261101-003，计划内条目 → 预期红灯排除）+ 无法归属一条
const f_TAP_MIX = [
  'TAP version 13',
  'ok 1 - SC-OK-01 通过用例',
  'not ok 2 - SC-A-01 预期红灯用例',
  '  ---',
  "    code: 'ERR_ASSERTION'",
  '    message: 红灯（分析阶段未实现）',
  '    at: Test.<anonymous> (/mock/project/scripts/tests/req-20261101-003.test.mjs:12:5)',
  '  ...',
  'not ok 3 - SC-B-01 无主失败用例',
  '  ---',
  "    code: 'ERR_ASSERTION'",
  `    message: ${f_MSG_1}`,
  '    at: Test.<anonymous> (/mock/project/scripts/tests/orphan-case.test.mjs:8:3)',
  '  ...',
  '# tests 3',
  '# pass 1',
  '# fail 2',
  '',
].join('\n');

// lint 失败输出（npm test 的 pretest 阶段失败，测试阶段不会执行）
const f_LINT_FAIL = [
  '/mock/project/scripts/web/app.js',
  "  128:7  error  'unusedVar' is assigned a value but never used  no-unused-vars",
  '',
  '✖ 1 problem (1 error, 0 warnings)',
  '',
].join('\n');

/**
 * 场景：运行失败含两条失败用例——文件名单号命中的「已计划」条目失败被排除（预期红灯），无法归属
 * 的失败保留并自动提 Bug（待接受 + 创建留痕提交 + 记录用例/文件/错误/运行信息/未定位来源）。
 * 输入：【文件】种子已计划条目 REQ-20261101-003；【命令】npm 替身退出码 1、混合 TAP；
 * 【时钟】推进到触发分钟。
 * 预期：账本 failed、failures 两条（排除标记与归属字段正确、excludedCount=1）；恰创建 1 条 Bug、
 * 内容含保留用例信息不含被排除用例；git 有 Bug 留痕提交；账本 bugIds 关联。
 * 单号 REQ-20261030-001（SPEC-06 / SPEC-09）。
 * 当前红灯原因：POST /api/cron-tasks 尚不存在（失败处理链路依赖定时任务能力），创建状态码断言失败。
 * 单号：REQ-20261101-003；REQ-20261030-001。 */
test('SC-CR-04 失败归属排除并自动提Bug', async function test_SC_CR_04_失败归属排除并自动提Bug(t) {
  await f_mockClock(t);
  const reruns = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', title: '单号归属条目', status: 'planned' })],
    setup({ fs }) { f_setupStackCommands({ fs, exitCode: 1, stdout: f_TAP_MIX }); f_setupRerun(t, reruns, () => ({ status: 1, stdout: f_tapRound(f_MSG_1), stderr: '' })); }, // setup 晚于卷装配：命令替身落内存卷
  }));
  assert.equal(f_bugDirs(f).length, 0, '触发前无任何 Bug');
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201,
    `创建定时任务接口应可用（SPEC-06/09 未实现）：HTTP ${created.status} ${JSON.stringify(created.json ?? created.text ?? '').slice(0, 200)}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f).length, { timeout: 15_000, message: '到期应启动运行并落账本' }).toBe(1);
  // REQ-20261208-006 调度压缩后终态晚于账本行一个事件轮：改为对状态本身轮询等待（预期值不变，
  // REQ-20261209-001 第 2 次交回分析适配；下同）
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '失败运行应记 failed（轮询等待终态）' }).toBe('failed');
  const run = f_runs(f)[0];
  assert.equal(run.status, 'failed', `失败运行应记 failed：${JSON.stringify(run).slice(0, 300)}`);
  assert.equal(run.exitCode, 1, '退出码应如实记录');
  assert.equal(run.test.ran, true, '测试段应标记已运行');
  assert.equal(run.test.pass, 1, '原始 TAP 计数（# pass）');
  assert.equal(run.test.fail, 2, '原始 TAP 计数（# fail）');
  // 归属与排除（独立事实：账本 failures 明细）
  assert.equal(run.failures.length, 2, '失败明细应逐条登记（含被排除的）');
  const excluded = run.failures.find((x) => x.name.includes('SC-A-01'));
  const kept = run.failures.find((x) => x.name.includes('SC-B-01'));
  assert.ok(excluded && kept, `两条失败都应在明细中：${JSON.stringify(run.failures).slice(0, 300)}`);
  assert.equal(excluded.excluded, true, '计划内条目的失败应被排除');
  assert.equal(excluded.itemId, 'REQ-20261101-003', '排除项应登记归属条目');
  assert.equal(excluded.itemStatus, 'planned', '排除项应登记条目状态');
  assert.equal(kept.excluded, false, '无法归属的失败不得被排除');
  assert.equal(kept.rerunRounds, 2, '保留的失败应重跑两轮');
  assert.equal(reruns.length, 2, '两轮仍失败后停止重跑');
  assert.equal(kept.itemId ?? null, null, '无法归属的失败 itemId 为空');
  assert.equal(run.excludedCount, 1, '排除计数汇总');
  // 自动提 Bug（独立事实：目录 + 状态 + 内容 + 账本关联 + 留痕提交）
  const bugs = f_bugDirs(f);
  assert.equal(bugs.length, 1, `未被排除的失败应恰自动创建 1 条 Bug：${bugs.join(',')}`);
  const bugId = bugs[0];
  const bugState = f_readJson(f, `${i_BOARD_ROOT}/runtime/status/${bugId}.json`);
  assert.equal(bugState.status, 'submitted', '自动 Bug 应处于待接受');
  const readme = f.environment.fs.readTextFile(`${f_BUGS_DIR}/${bugId}/README.md`);
  assert.match(readme, /SC-B-01/, 'Bug 应记录失败用例名');
  assert.match(readme, /orphan-case\.test\.mjs/, 'Bug 应记录所在测试文件');
  assert.match(readme, new RegExp(kept.message.slice(0, 12)), 'Bug 应记录错误信息');
  assert.match(readme, /未定位/, '引入来源应写「未定位」');
  assert.doesNotMatch(readme, /SC-A-01/, '被排除的预期红灯不得写入 Bug');
  assert.deepEqual(run.bugIds, [bugId], `账本应关联自动 Bug 单号：${JSON.stringify(run.bugIds)}`);
  const log = f.environment.git.i_log();
  const trace = log.at(-1);
  assert.ok(trace, '应有创建留痕提交');
  assert.match(trace.subject, new RegExp(bugId), `留痕提交主题应含 Bug 单号：${trace.subject}`);
});

/**
 * 场景：lint 静态扫描失败（npm test 的 pretest 阶段非零退出）——运行按失败处理，测试未运行，
 * 结果明确标注「测试未运行」，并自动创建待接受 Bug 记录 lint 错误原因与当次运行信息。
 * 输入：【命令】npm 替身退出码 1、ESLint 风格输出（无 TAP 汇总）；【时钟】推进到触发分钟。
 * 预期：账本 lint.ok=false、test.ran=false、summary 含「测试未运行」；恰创建 1 条 Bug 记录 lint 原因。
 * 单号 REQ-20261030-001（SPEC-09）。
 * 当前红灯原因：POST /api/cron-tasks 尚不存在（lint 失败处理依赖定时任务能力），创建状态码断言失败。
 * 单号：REQ-20261030-001。 */
test('SC-CR-05 lint失败测试未运行并提Bug', async function test_SC_CR_05_lint失败测试未运行并提Bug(t) {
  await f_mockClock(t);
  const calls = [];
  const reruns = [];
  const f = await i_openBoard(t, {
    setup({ fs }) { f_setupStackCommands({ fs, exitCode: 1, stdout: f_LINT_FAIL, lint: { exitCode: 1, stdout: f_LINT_FAIL }, calls }); f_setupRerun(t, reruns, () => ({ status: 1, stdout: f_LINT_FAIL, stderr: '' })); },
  });
  assert.equal(f_bugDirs(f).length, 0, '触发前无任何 Bug');
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201,
    `创建定时任务接口应可用（SPEC-09 未实现）：HTTP ${created.status} ${JSON.stringify(created.json ?? created.text ?? '').slice(0, 200)}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f).length, { timeout: 15_000, message: '到期应启动运行并落账本' }).toBe(1);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: 'lint 失败应按失败处理（轮询等待终态）' }).toBe('failed');
  const run = f_runs(f)[0];
  assert.equal(run.status, 'failed', `lint 失败应按失败处理：${JSON.stringify(run).slice(0, 300)}`);
  assert.equal(run.rerun.rounds, 0, 'lint 失败不重跑');
  assert.equal(reruns.length, 0, 'lint 失败不得启动 node --test 重跑');
  assert.deepEqual(calls, [['eslint', '.']], 'lint 失败只调用一次 npm run lint，测试段不启动（REQ-20261209-001 修订）');
  assert.equal(run.lint.ok, false, 'lint 段应标记失败');
  assert.match(String(run.lint.error || ''), /no-unused-vars/, 'lint 错误原因应入账');
  assert.equal(run.test.ran, false, 'lint 失败时测试未运行');
  assert.match(String(run.summary || '') + JSON.stringify(run), /测试未运行/, '结果应明确写出「测试未运行」，不得显示为全部通过');
  assert.equal(run.failures.length, 0, '归属排除不适用于 lint：无失败用例明细');
  const bugs = f_bugDirs(f);
  assert.equal(bugs.length, 1, `lint 失败应自动创建 1 条 Bug：${bugs.join(',')}`);
  const readme = f.environment.fs.readTextFile(`${f_BUGS_DIR}/${bugs[0]}/README.md`);
  assert.match(readme, /no-unused-vars/, 'Bug 应记录 lint 错误原因');
  assert.match(readme, /测试未运行/, 'Bug 应记录测试未运行事实');
});

/**
 * 场景：同一条无法归属的失败用例两轮触发都失败——第一轮自动提 Bug；第二轮不重复提单，
 * 新失败记录追加到那条尚未完成的 Bug，账本两轮运行关联同一单号。
 * 输入：【命令】npm 替身两轮分别返回不同错误信息的失败 TAP；【时钟】两次推进各跨一个触发分钟。
 * 预期：两轮后 Bug 目录仍只有 1 条；两轮账本 bugIds 同单号；Bug 文档同时含两轮错误记录。
 * 单号 REQ-20261030-001（SPEC-09 去重）。
 * 当前红灯原因：POST /api/cron-tasks 尚不存在（去重链路依赖定时任务能力），创建状态码断言失败。
 * 单号：REQ-20261030-001。 */
test('SC-CR-06 同一用例再次失败追加不重复提单', async function test_SC_CR_06_同一用例再次失败追加不重复提单(t) {
  await f_mockClock(t);
  const reruns = [];
  const f = await i_openBoard(t, {
    setup({ fs }) {
      f_setupStackCommands({
        fs,
        exitCode: 1,
        stdout: (seq) => f_tapRound(seq === 1 ? f_MSG_1 : f_MSG_2),
      })
      f_setupRerun(t, reruns, seq => ({ status: 1, stdout: f_tapRound(seq <= 2 ? f_MSG_1 : f_MSG_2), stderr: '' })); // 先注册栈命令替身，再注册重跑钩子（REQ-20261218-006 SPEC-03：node 命令由栈替身定义，重跑钩子须晚于其注册）
;
    },
  });
  assert.equal(f_bugDirs(f).length, 0, '触发前无任何 Bug');
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201,
    `创建定时任务接口应可用（SPEC-09 未实现）：HTTP ${created.status} ${JSON.stringify(created.json ?? created.text ?? '').slice(0, 200)}`);
  // 第一轮：失败 → 提 Bug
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f).length, { timeout: 15_000, message: '第一轮应落账本' }).toBe(1);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '第一轮应失败（轮询等待终态）' }).toBe('failed');
  const bugsAfterRound1 = f_bugDirs(f);
  assert.equal(bugsAfterRound1.length, 1, `第一轮失败应提 1 条 Bug：${bugsAfterRound1.join(',')}`);
  const bugId = bugsAfterRound1[0];
  const bugState = f_readJson(f, `${i_BOARD_ROOT}/runtime/status/${bugId}.json`);
  assert.notEqual(bugState.status, 'done', 'Bug 未完成（未 done）才承接追加');
  // 第二轮：同一用例再次失败 → 不重复提单，追加记录
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f).length, { timeout: 15_000, message: '第二轮应落账本' }).toBe(2);
  assert.equal(f_bugDirs(f).length, 1, `同一用例再次失败不得重复提单：${f_bugDirs(f).join(',')}`);
  await expect.poll(() => f_runs(f)[1]?.status, { timeout: 15_000, message: '第二轮仍为失败（轮询等待终态）' }).toBe('failed');
  const run2 = f_runs(f)[1];
  assert.equal(run2.status, 'failed', '第二轮仍为失败');
  assert.equal(reruns.length, 4, '两次触发各重跑两轮');
  assert.equal(run2.failures[0].rerunRounds, 2, '第二次触发最终失败记录两轮重跑');
  assert.deepEqual(run2.bugIds, [bugId], `第二轮账本应关联同一 Bug 单号：${JSON.stringify(run2.bugIds)}`);
  const readme = f.environment.fs.readTextFile(`${f_BUGS_DIR}/${bugId}/README.md`);
  assert.match(readme, new RegExp(f_MSG_1.slice(0, 12)), '第一轮失败记录应在 Bug 中');
  assert.match(readme, new RegExp(f_MSG_2.slice(0, 12)), '第二轮失败记录应追加到同一 Bug');
});

/** 场景：SC-CR-08 首轮失败第一次重跑通过、不再重跑（REQ-20261215-001 修订：自动登记 1 条转通过 Bug，原「无 Bug」口径随该单规格废止）。
 * 输入：【命令】全量含 lint 首轮失败 TAP（1 条未知失败用例），重跑替身返回同用例通过的 TAP。
 * 预期：同次运行按通过处理（保留首轮真实退出码、恰一轮重跑、转通过用例留痕且不在最终失败中）；
 * 自动登记 1 条转通过 Bug（README 记录用例名）；重跑限定用例名与实际失败文件；两段编排只执行一轮。
 * 单号：REQ-20261030-001 */
test('SC-CR-08 首轮失败重跑后通过算通过', async function test_SC_CR_08_首轮失败重跑后通过算通过(t) {
  await f_mockClock(t);
  const reruns = [];
  const calls = [];
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupStackCommands({ fs, exitCode: 1, stdout: f_tapRound(f_MSG_1), calls });
    f_setupRerun(t, reruns, () => ({ status: 0, stdout: 'TAP version 13\nok 1 - SC-B-01 无主失败用例\n# tests 1\n# pass 1\n# fail 0\n', stderr: '' }));
  } });
  assert.equal(f_bugDirs(f).length, 0, '运行前没有 Bug');
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建接口应成功：${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { message: '重跑后应进入通过终态' }).toBe('ok');
  const run = f_runs(f)[0];
  assert.equal(run.exitCode, 1, '保留首轮真实退出码');
  assert.equal(run.rerun.rounds, 1, '第一次重跑通过即停止');
  assert.equal(run.rerun.passedOnRerun[0].name, 'SC-B-01 无主失败用例', '记录转通过的用例');
  assert.equal(run.rerun.passedOnRerun[0].round, 1, '记录通过轮次');
  assert.equal(run.rerun.passedOnRerun[0].firstMessage, f_MSG_1, '保留首轮失败原因');
  assert.equal(run.failures.length, 0, '转通过的用例不留在最终失败中');
  // REQ-20261215-001 修订：重跑转通过也是真实偶发失败，整轮按通过处理的同时自动登记待接受 Bug
  //（原断言「转通过后不提 Bug」与该单 SPEC-01 冲突，随其实现转绿）
  const rerunPassBugs = f_bugDirs(f);
  assert.equal(rerunPassBugs.length, 1, `重跑转通过后应自动登记 1 条 Bug（REQ-20261215-001）：${rerunPassBugs.join(',')}`);
  assert.match(f.environment.fs.readTextFile(`${f_BUGS_DIR}/${rerunPassBugs[0]}/README.md`), /SC-B-01/, 'Bug 应记录转通过的用例名');
  assert.equal(reruns.length, 1, '恰执行一次重跑');
  f_assertTwoSegmentCalls(calls, '全量含 lint 只执行一轮两段编排（REQ-20261209-001 修订）');
  assert.ok(reruns[0].includes('--test-name-pattern') && reruns[0].includes('/mock/project/scripts/tests/orphan-case.test.mjs'), '重跑限定用例名和实际失败文件');
  await f.page.locator('#btnGlobal').click();
  await expect(f.page.locator('[aria-label="定时测试结果"]').getByText(/1 通过 \/ 0 失败/), '展示按重跑折算的计数').toBeVisible();
});

/** 场景：SC-CR-09 首轮与两轮重跑均失败——两轮后停止、只提一单并保留最后错误。
 * 输入：【命令】全量首轮失败 TAP，重跑替身恒返回同用例失败的 TAP。
 * 预期：最多重跑两次后落失败终态；同一次触发记录两轮重跑；最终失败保留参与轮次与最后一次错误
 * 信息；持续失败不计通过、重跑不另算触发、仅创建一条 Bug。
 * 单号：REQ-20261030-001 */
test('SC-CR-09 重跑两次仍失败才算失败', async function test_SC_CR_09_重跑两次仍失败才算失败(t) {
  await f_mockClock(t);
  const reruns = [];
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupStackCommands({ fs, exitCode: 1, stdout: f_tapRound(f_MSG_1) });
    f_setupRerun(t, reruns, () => ({ status: 1, stdout: f_tapRound(f_MSG_2), stderr: '' }));
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建接口应成功：${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { message: '两轮重跑失败应落终态' }).toBe('failed');
  const run = f_runs(f)[0];
  assert.equal(reruns.length, 2, '最多重跑两次');
  assert.equal(run.rerun.rounds, 2, '同一次触发记录两轮重跑');
  assert.equal(run.failures[0].rerunRounds, 2, '最终失败记录参与轮次');
  assert.equal(run.failures[0].message, f_MSG_2, '使用最后一次的错误信息');
  assert.equal(run.rerun.passedOnRerun.length, 0, '持续失败不计通过');
  assert.equal(f_runs(f).length, 1, '重跑不另算触发');
  assert.equal(f_bugDirs(f).length, 1, '最终失败仅创建一条 Bug');
});

/** 场景：SC-CR-10 首轮含预期红灯和未知失败——只重跑未知失败、预期红灯零轮次且不提单。
 * 输入：【数据】一个已计划条目（预期红灯归属）；【命令】全量首轮混合 TAP（预期红灯 + 未知失败），
 * 重跑替身恒失败。
 * 预期：未知失败持续失败重跑两轮且重跑实参只含未知失败文件；预期红灯零重跑轮次、保留排除
 * 计数；只为未知失败提 Bug。
 * 单号：REQ-20261030-001 */
test('SC-CR-10 预期红灯不重跑', async function test_SC_CR_10_预期红灯不重跑(t) {
  await f_mockClock(t);
  const reruns = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', status: 'planned' })],
    setup({ fs }) {
      f_setupStackCommands({ fs, exitCode: 1, stdout: f_TAP_MIX });
      f_setupRerun(t, reruns, () => ({ status: 1, stdout: f_tapRound(f_MSG_1), stderr: '' }));
    },
  }));
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建接口应成功：${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { message: '过滤与重跑应完成' }).toBe('failed');
  assert.equal(reruns.length, 2, '未知失败持续失败应重跑两轮');
  for (const argv of reruns) {
    assert.ok(argv.includes('/mock/project/scripts/tests/orphan-case.test.mjs'), '重跑包含未知失败文件');
    assert.equal(argv.some(arg => arg.includes('req-20261101-003')), false, '预期红灯文件不进入重跑');
  }
  const run = f_runs(f)[0];
  assert.equal(run.failures.find(row => row.name.includes('SC-A-01')).rerunRounds, 0, '预期红灯没有重跑');
  assert.equal(run.excludedCount, 1, '预期红灯仍保留排除计数');
  assert.equal(f_bugDirs(f).length, 1, '只为未知失败提 Bug');
});

/** 场景：SC-CR-12 所有失败都属于未开发条目——通过、零重跑、零 Bug、显示排除汇总。
 * 输入：【数据】一个已计划条目（唯一失败用例的预期红灯归属）；【命令】全量首轮只有预期红灯
 * 失败的 TAP，重跑替身恒失败（不应被调用）。
 * 预期：运行判通过（原始退出码不改写、全部失败排除、零重跑）；不提 Bug；结果徽标为通过且
 * 展示排除汇总。
 * 单号：REQ-20261030-001 */
test('SC-CR-12 失败用例全是预期红灯时算通过', async function test_SC_CR_12_失败用例全是预期红灯时算通过(t) {
  await f_mockClock(t);
  const reruns = [];
  const tap = f_tapRound(f_MSG_1).replace('orphan-case.test.mjs', 'req-20261101-003.test.mjs');
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', status: 'planned' })],
    setup({ fs }) {
      f_setupStackCommands({ fs, exitCode: 1, stdout: tap });
      f_setupRerun(t, reruns, () => ({ status: 1, stdout: tap, stderr: '' }));
    },
  }));
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建接口应成功：${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { message: '全为预期红灯应完成并判通过' }).toBe('ok');
  const run = f_runs(f)[0];
  assert.equal(run.exitCode, 1, '原始退出码不改写');
  assert.equal(run.excludedCount, 1, '全部失败均被排除');
  assert.equal(run.rerun.rounds, 0, '预期红灯不重跑');
  assert.equal(reruns.length, 0, '不启动重跑命令');
  assert.equal(f_bugDirs(f).length, 0, '预期红灯不提 Bug');
  await f.page.locator('#btnGlobal').click();
  const region = f.page.locator('[aria-label="定时测试结果"]');
  // REQ-20261204-001：摘要卡新增阶段列表后，「通过」也会出现在阶段行上——结果徽标按徽标定位，不再整区按文字查找
  await expect(region.locator('.cron-summary-card .cron-summary-head .cron-badge').first(), '结果徽标为通过').toHaveText('通过');
  await expect(region.getByText(/已排除 1 条/), '通过时也展示排除汇总').toBeVisible();
});

const f_CASES_FILE = '/mock/project/scripts/tests/shared-case.test.mjs';
const f_RECOVERED = '读取空列表';
const f_PERSISTENT = '保存后重开';

function f_sharedFileFailure(number, name, message) {
  return [
    `not ok ${number} - ${name}`,
    '  ---',
    "    code: 'ERR_ASSERTION'",
    `    message: ${message}`,
    `    at: Test.<anonymous> (${f_CASES_FILE}:8:3)`,
    '  ...',
  ];
}

/**
 * 场景：同一文件中的两个失败用例，只有一例在第一轮重跑恢复。
 * 输入：首轮两个失败；重跑一轮后读取通过、保存失败；第二轮保存仍失败。
 * 预期：第二轮只执行保存用例，界面与账本按每例分别统计，Bug 只含保存用例。
 * 单号：REQ-20261030-001（SPEC-10）。
 */
test('SC-CR-13 同文件已转通过的用例不进入第二轮', async function testRerunOnlyRemainingFailures(t) {
  await f_mockClock(t);
  const reruns = [];
  const calls = [];
  const initial = [
    'TAP version 13', ...f_sharedFileFailure(1, f_RECOVERED, '空列表读取失败'),
    ...f_sharedFileFailure(2, f_PERSISTENT, '保存后找不到记录'),
    '# tests 2', '# pass 0', '# fail 2', '',
  ].join('\n');
  const firstRerun = [
    'TAP version 13', `ok 1 - ${f_RECOVERED}`,
    ...f_sharedFileFailure(2, f_PERSISTENT, '重开后仍缺记录'),
    '# tests 2', '# pass 1', '# fail 1', '',
  ].join('\n');
  const finalRerun = [
    'TAP version 13', ...f_sharedFileFailure(1, f_PERSISTENT, '再次重开仍缺记录'),
    '# tests 1', '# pass 0', '# fail 1', '',
  ].join('\n');
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupStackCommands({ fs, exitCode: 1, stdout: initial, calls });
    f_setupRerun(t, reruns, round => ({ status: 1, stdout: round === 1 ? firstRerun : finalRerun, stderr: '' }));
  } });
  assert.deepEqual(f_runs(f), [], '触发前没有运行记录');
  assert.deepEqual(f_bugDirs(f), [], '触发前没有自动登记的 Bug');
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建任务应成功：${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { message: '重跑完成后保存用例仍失败，应落入失败终态' }).toBe('failed');

  f_assertTwoSegmentCalls(calls, '全量只执行一轮两段编排（REQ-20261209-001 修订）');
  assert.equal(reruns.length, 2, '持续失败的用例共有两轮重跑机会');
  const firstPattern = new RegExp(reruns[0][reruns[0].indexOf('--test-name-pattern') + 1]);
  assert.equal(firstPattern.test(f_RECOVERED) && firstPattern.test(f_PERSISTENT), true, '第一轮包含同文件的两条失败用例');
  const secondPattern = new RegExp(reruns[1][reruns[1].indexOf('--test-name-pattern') + 1]);
  assert.equal(secondPattern.test(f_RECOVERED), false, '读取用例第一轮已经转通过，第二轮不应再选中它');
  assert.equal(secondPattern.test(f_PERSISTENT), true, '保存用例第一轮仍失败，第二轮应选中它');

  const run = f_runs(f)[0];
  assert.deepEqual([run.test.pass, run.test.fail], [0, 2], '账本保留首轮原始计数');
  assert.deepEqual(run.rerun.passedOnRerun.map(row => [row.name, row.round]), [[f_RECOVERED, 1]], '账本应记录读取用例在第一轮转通过');
  assert.deepEqual(run.failures.map(row => [row.name, row.message]), [[f_PERSISTENT, '再次重开仍缺记录']], '最终失败只包含保存用例的末轮错误');
  const bugs = f_bugDirs(f);
  assert.equal(bugs.length, 1, '只为最终仍失败的保存用例登记 Bug');
  const bugReadme = f.environment.fs.readTextFile(`${f_BUGS_DIR}/${bugs[0]}/README.md`);
  assert.ok(bugReadme.includes(f_PERSISTENT) && !bugReadme.includes(f_RECOVERED), 'Bug 文档只应记录保存用例');
  await f.page.locator('#btnGlobal').click();
  await expect(f.page.locator('[aria-label="定时测试结果"]').getByText(/1 通过 \/ 1 失败/), '界面按两条用例的最终结果展示计数').toBeVisible();
});

/**
 * 场景：两轮重跑都在执行用例前异常退出。
 * 输入：首轮有一条失败，随后 Node 重跑非零退出，只有环境错误，没有用例结果。
 * 预期：原失败保留，两轮没有结果的事实同时进入账本和用户能看到的输出。
 * 单号：REQ-20261030-001（SPEC-10）。
 */
test('SC-CR-14 重跑命令退出却未返回用例结果', async function testRerunWithoutCaseResults(t) {
  await f_mockClock(t);
  const reruns = [];
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupStackCommands({ fs, exitCode: 1, stdout: f_tapRound(f_MSG_1) });
    f_setupRerun(t, reruns, () => ({ status: 1, stdout: '', stderr: 'node: 测试环境初始化失败' }));
  } });
  assert.deepEqual(f_runs(f), [], '触发前没有运行记录');
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建任务应成功：${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { message: '两轮无法取得结果应按仍失败收尾' }).toBe('failed');

  const [run] = f_runs(f);
  assert.equal(reruns.length, 2, '两轮重跑命令均已尝试执行');
  assert.equal(run.failures[0].message, f_MSG_1, '未取得新用例结果时保留首轮错误');
  assert.deepEqual(run.rerun.passedOnRerun, [], '环境错误不能将用例计为通过');
  assert.match(run.summary, /第\s*1\s*轮.*重跑.*(?:未能执行|未取得结果|没有结果)/, '账本摘要应明确第一轮重跑没有取得结果');
  assert.match(run.summary, /第\s*2\s*轮.*重跑.*(?:未能执行|未取得结果|没有结果)/, '账本摘要应明确第二轮重跑没有取得结果');

  await f.page.locator('#btnGlobal').click();
  const region = f.page.locator('[aria-label="定时测试结果"]');
  const summary = region.locator('.cron-run-summary-text');
  await expect(summary, '用户应能在最新结果摘要中区分第 1、2 轮都没有取得结果').toContainText(/第\s*1\s*轮[\s\S]*第\s*2\s*轮/);
});

/**
 * 场景：定时测试停在第一轮重跑，用户确认终止，随后子进程迟到返回失败。
 * 输入：首轮失败，重跑结果由环境闸门暂扣；从定时任务页签点击「终止」并二次确认。
 * 预期：保留已人工终止状态和界面反馈，迟到失败不能触发第二轮或登记 Bug。
 * 单号：REQ-20261030-001（SPEC-08 / SPEC-10）。
 * 修订（REQ-20261204-002）：任务卡片下方新增的运行结果区也会显示本次运行的「已人工终止」徽标，页面级精确文本不再唯一；
 * 本例断言的对象本来就是任务行，定位收窄到任务行（#runsView [data-task-id]），断言强度不变。
 */
test('SC-CR-15 重跑期间终止后丢弃迟到结果', async function testAbortDuringRerun(t) {
  await f_mockClock(t);
  const reruns = [];
  const gate = Promise.withResolvers();
  const failed = { status: 1, stdout: f_tapRound(f_MSG_2), stderr: '' };
  t.after(() => gate.resolve(failed));
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupStackCommands({ fs, exitCode: 1, stdout: f_tapRound(f_MSG_1) });
    f_setupRerun(t, reruns, round => round === 1 ? gate.promise : failed);
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建任务应成功：${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => reruns.length, { message: '应在全量退出后启动第一轮重跑' }).toBe(1);
  assert.equal(f_runs(f)[0].status, 'running', '第一轮重跑等待时应仍属于同一次运行');
  assert.deepEqual(f_bugDirs(f), [], '重跑尚无结果时没有登记 Bug');

  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#runsView [data-bmode="cron"]').click();
  await f.page.getByRole('button', { name: '终止', exact: true }).click();
  await f.page.getByRole('dialog').getByRole('button', { name: '终止', exact: true }).click();
  await expect.poll(() => f_runs(f)[0]?.status, { message: '用户确认后应写入已人工终止' }).toBe('aborted');

  gate.resolve(failed);
  await liteTimer.t_advanceMs(100);
  assert.equal(reruns.length, 1, '丢弃迟到失败后不能再派发第二轮重跑');
  assert.deepEqual(f_runs(f).map(run => run.status), ['aborted'], '迟到结果不能覆写终止记录或产生新运行');
  assert.deepEqual(f_bugDirs(f), [], '被人工终止的测试不能按迟到的失败结果提 Bug');
  // REQ-20261204-002：页面级精确文本会同时命中任务行与运行结果区，这里只核对任务行
  await expect(f.page.locator('#runsView [data-task-id]').getByText('已人工终止', { exact: true }), '任务行应继续显示本次运行已人工终止').toBeVisible();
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
