// BUG-20261201-003 定时测试输出过长被误报为「lint 失败、测试未运行」：浏览器黑盒用例（lite 链：
// 真实页面 + 生产前后端）。环境边界经 litenvi-node：npm 用户命令替身返回超过保存上限（12 万字符）
// 的受控输出与退出码（命令边界，不替换解析、归属、提 Bug 编排）；时钟边界经
// scripts/lib/cron-tasks.mjs 显式从 litenvi-node/lite-timer.mjs 导入时间绑定（未 t_mock 时透传原生）（与 cron-run-failure 同型装配）；ATB_CRON_TICK_MS=100 加速到期检查。 覆盖面：输出被截断且含失败用例（EXPECT-01 正常流程）、输出被截断且全部通过（EXPECT-01）、 lint 段失败且 lint 输出被截断（EXPECT-01 异常流程；REQ-20261209-001 两段编排修订：进程边界即 结论，截断只影响保存与展示，不再有「无法判断」形态）。真正的 lint 失败仍由
// cron-run-failure-req-20261030-001 的 SC-CR-05 验证，本文件不重复。
// BUG-20261211-001 分析轮修订：通过/失败计数改为按完整输出的 TAP 汇总解析（截断只影响保存与展示），
// SC-TR-01 / SC-TR-02 的计数断言由「记 null」修订为「记真实值」——BUG-20261201-008 修复（e24a2550）
// 曾把两处匹配改到 countSource，REQ-20261203-003 提交（f4de343d）重构时回退成 outputText 引入本 Bug；
// 修订依据见 BUG-20261211-001 的 test-cases.md 影响表。SC-TR-03（lint 段失败路径）不受影响。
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
const f_EPOCH = Date.parse('2026-12-01T10:00:30.000Z');
// 定时任务保存输出的上限（scripts/lib/cron-tasks.mjs 的 OUTPUT_MAX_CHARS）：样例输出必须超过它，
// 汇总行才会被截掉。
const f_OUTPUT_MAX_CHARS = 120_000;
const f_CASES_FILE = '/mock/project/scripts/tests/orphan-case.test.mjs';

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
  options.fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // REQ-20261209-001 两段编排：启动前检查脚本配置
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

function f_failureBlock(number, name, message) {
  return [
    `not ok ${number} - ${name}`,
    '  ---',
    "    code: 'ERR_ASSERTION'",
    `    message: ${message}`,
    `    at: Test.<anonymous> (${f_CASES_FILE}:8:3)`,
    '  ...',
  ];
}

// 两条失败用例的 TAP 头段（在保存上限内，能被解析到）
const f_TAP_HEAD = [
  'TAP version 13',
  ...f_failureBlock(1, 'SC-B-01 截断输出里的第一条失败', '期望按更新时间倒序，实际按创建顺序'),
  ...f_failureBlock(2, 'SC-B-02 截断输出里的第二条失败', '期望保存后有记录，实际为空'),
];
// 超过保存上限的填充：每行都是 YAML 续行，不以 ok / not ok / # 开头，不影响失败块解析
const f_padding = (chars) => {
  const line = `    detail: ${'x'.repeat(997)}`;
  return Array.from({ length: Math.ceil(chars / line.length) }, () => line);
};
// 完整输出 = 头段 + 填充 + 汇总行；定时任务只保存前 12 万字符，汇总行一定在保存范围之外
function f_longOutput({ head, summary }) {
  const text = [...head, ...f_padding(f_OUTPUT_MAX_CHARS), ...summary, ''].join('\n');
  assert.ok(text.length > f_OUTPUT_MAX_CHARS, `样例输出应超过保存上限：${text.length}`);
  const kept = text.slice(0, f_OUTPUT_MAX_CHARS);
  assert.doesNotMatch(kept, /^\s*#\s*(pass|fail)\s+\d+/m, '保存范围内的输出不含 TAP 汇总行');
  return text;
}
const f_FAIL_SUMMARY = ['# tests 2', '# pass 0', '# fail 2'];
const f_PASS_SUMMARY = ['# tests 40', '# pass 40', '# fail 0'];
const f_PASS_HEAD = ['TAP version 13', ...Array.from({ length: 40 }, (_, i) => `ok ${i + 1} - SC-OK-${String(i + 1).padStart(2, '0')} 通过用例`)];
// ESLint 风格的长输出（pretest 阶段失败且报错极多）：没有任何 TAP 用例行
const f_LINT_HEAD = ['/mock/project/scripts/web/app.js', "  128:7  error  'unusedVar' is assigned a value but never used  no-unused-vars"];

// 重跑仍失败 / 仍通过的受控 TAP（短输出，含汇总）
const f_rerunFailTap = ['TAP version 13', ...f_failureBlock(1, 'SC-B-01 截断输出里的第一条失败', '重跑仍失败'), ...f_failureBlock(2, 'SC-B-02 截断输出里的第二条失败', '重跑仍为空'), ...f_FAIL_SUMMARY, ''].join('\n');

/**
 * 场景：全量测试输出超过保存上限，保存范围内有两条失败用例但没有 TAP 汇总行，退出码 1。
 * 输入：【命令】npm 替身退出码 1、超过 12 万字符的输出；重跑仍失败；【时钟】推进到触发分钟。
 * 预期：账本如实记 lint 通过、测试已运行；通过/失败计数取完整输出的 TAP 汇总（样例完整输出汇总
 * # pass 0 / # fail 2，BUG-20261211-001：截断只影响保存与展示，计数不得落空成 null）；摘要点明
 * 「输出过长已截断」并列出保留失败数，不写「lint 失败」「测试未运行」；两条失败进入明细并重跑两轮；
 * 自动提的是测试失败 Bug（含失败用例名、不含「测试未运行」）；界面卡片显示真实计数「0 通过 / 2 失败」
 * 且不显示 lint 失败提示。
 * 单号 BUG-20261201-003（EXPECT-01）；计数断言依据 BUG-20261211-001（EXPECT-01/EXPECT-04）修订。
 * 当前红灯原因：代码从截断后的 outputText 匹配汇总行（BUG-20261201-008 修复被 REQ-20261203-003
 * 提交 f4de343d 回退），计数落空成 null、界面不显示计数，与修订后的计数断言冲突。
 * 单号：BUG-20261211-001；BUG-20261201-003；BUG-20261201-008；REQ-20261203-003。 */
test('SC-TR-01 输出截断且有失败用例时如实报告测试失败', async function testTruncatedOutputWithFailures(t) {
  await f_mockClock(t);
  const reruns = [];
  const calls = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', title: '单号归属条目', status: 'planned' })],
    setup({ fs }) {
      f_setupStackCommands({ fs, exitCode: 1, stdout: f_longOutput({ head: f_TAP_HEAD, summary: f_FAIL_SUMMARY }), calls });
      f_setupRerun(t, reruns, () => ({ status: 1, stdout: f_rerunFailTap, stderr: '' }));
    },
  }));
  assert.equal(f_bugDirs(f).length, 0, '触发前无任何 Bug');
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '重跑与后续阶段结束后应落入终态' }).toMatch(/^(ok|failed)$/);
  const run = f_runs(f)[0];
  f_assertTwoSegmentCalls(calls, '两段编排先 lint 后 test:coverage 各一次（REQ-20261209-001 修订）');
  assert.equal(run.status, 'failed', `有保留失败应记 failed：${JSON.stringify(run).slice(0, 300)}`);
  assert.equal(run.exitCode, 1, '退出码如实记录');
  // lint 与测试段如实记录：lint 是 npm test 的前置步骤，测试用例已经执行说明 lint 已通过
  assert.equal(run.lint.ok, true, `lint 实际通过，不得记为失败：${JSON.stringify(run.lint)}`);
  assert.equal(run.lint.error, '', 'lint 通过时不应附带所谓的 lint 错误原因');
  assert.equal(run.test.ran, true, '测试用例已执行，必须记为已运行');
  // BUG-20261211-001：计数从完整输出的 TAP 汇总行解析（样例完整输出汇总 # pass 0 / # fail 2），
  // 截断只影响保存与展示——不得因汇总行被截掉而落空成 null，也不得臆造成 0
  assert.deepEqual([run.test.pass, run.test.fail], [0, 2], '通过/失败计数应取完整输出的 TAP 汇总（BUG-20261211-001），不得因截断落空');
  // 失败明细：两条都无法归属，保留并各重跑两轮
  assert.deepEqual(run.failures.map((x) => [x.name, x.excluded, x.rerunRounds]), [
    ['SC-B-01 截断输出里的第一条失败', false, 2],
    ['SC-B-02 截断输出里的第二条失败', false, 2],
  ], `保存范围内的失败用例应逐条进入明细并重跑：${JSON.stringify(run.failures).slice(0, 300)}`);
  assert.equal(reruns.length, 2, '持续失败最多重跑两轮');
  assert.equal(run.rerun.rounds, 2, '账本记录两轮重跑');
  assert.equal(run.failures[0].message, '重跑仍失败', '保留最后一次重跑的错误信息');
  // 摘要：说清截断、说清保留失败数，不猜成 lint 失败
  assert.match(run.summary, /输出过长[^\n]*截断/, `摘要应说明输出过长已截断：${run.summary}`);
  assert.match(run.summary, /保留\s*2\s*条失败用例/, `摘要应列出保留失败数：${run.summary}`);
  assert.doesNotMatch(run.summary, /lint\s*失败/, `摘要不得写 lint 失败：${run.summary}`);
  assert.doesNotMatch(run.summary, /测试未运行/, `摘要不得写测试未运行：${run.summary}`);
  // REQ-20261203-003 SPEC-01：定时任务不再执行变异测试，摘要与账本都不再有变异测试内容
  assert.doesNotMatch(run.summary, /变异测试/, `去掉变异测试后摘要不应再出现变异测试：${run.summary}`);
  assert.equal(run.mutation ?? null, null, `去掉变异测试后账本不应再有 mutation 记录：${JSON.stringify(run.mutation)}`);
  // 自动提 Bug：按测试失败提单
  const bugs = f_bugDirs(f);
  assert.equal(bugs.length, 1, `保留失败应恰自动创建 1 条 Bug：${bugs.join(',')}`);
  const bugState = f_readJson(f, `${i_BOARD_ROOT}/runtime/status/${bugs[0]}.json`);
  assert.equal(bugState.status, 'submitted', '自动 Bug 应处于待接受');
  assert.doesNotMatch(bugState.title, /lint/, `Bug 标题不得写成 lint 失败：${bugState.title}`);
  assert.match(bugState.title, /截断输出里的第一条失败/, 'Bug 标题应引用第一条失败用例');
  const readme = f.environment.fs.readTextFile(`${f_BUGS_DIR}/${bugs[0]}/README.md`);
  assert.match(readme, /SC-B-02 截断输出里的第二条失败/, 'Bug 应记录第二条失败用例');
  assert.doesNotMatch(readme, /测试未运行/, 'Bug 不得写「测试未运行」');
  assert.deepEqual(run.bugIds, [bugs[0]], '账本应关联自动 Bug 单号');
  // 界面：全局面板的「定时测试结果」卡片
  await f.page.locator('#btnGlobal').click();
  const region = f.page.locator('[aria-label="定时测试结果"]');
  const summary = region.locator('.cron-run-summary-text');
  await expect(summary, '界面摘要应说明输出过长已截断').toContainText(/输出过长[\s\S]*截断/);
  await expect(summary, '界面摘要不得写 lint 失败').not.toContainText(/lint\s*失败/);
  await expect(region.locator('.cron-lint-note'), 'lint 实际通过时卡片不显示 lint 失败提示').toHaveCount(0);
  await expect(region.locator('.cron-kept-failures'), '卡片列出保留的失败用例').toContainText('SC-B-01 截断输出里的第一条失败');
  await expect(region.locator('.cron-kept-failures'), '卡片列出保留的失败用例').toContainText('SC-B-02 截断输出里的第二条失败');
  await expect(region.locator('.cron-counts'), '界面应显示完整输出解析出的真实计数（BUG-20261211-001）').toContainText('0 通过 / 2 失败');
});

/**
 * 场景：全量测试全部通过，但输出超过保存上限，退出码 0。
 * 输入：【命令】npm 替身退出码 0、超过 12 万字符的输出（汇总行在保存范围外）；【时钟】推进到触发分钟。
 * 预期：运行记 ok，lint 通过、测试已运行；通过/失败计数取完整输出的 TAP 汇总（40 / 0，
 * BUG-20261211-001：不得落空成 null）；保存输出仍按上限截断为 120000 字符、摘要说明「输出过长已
 * 截断」（BUG-20261211-001 EXPECT-03：截断只影响保存与展示）；不提 Bug；界面卡片显示真实计数
 * 「40 通过 / 0 失败」与截断说明，不显示 lint 失败提示。
 * 单号 BUG-20261201-003（EXPECT-01）；计数与保存截断断言依据 BUG-20261211-001（EXPECT-01/03）修订。
 * 当前红灯原因：计数从截断后的 outputText 匹配落空成 null、界面不显示计数，与修订后的断言冲突。
 * 单号：BUG-20261211-001；BUG-20261201-003。 */
test('SC-TR-02 输出截断但全部通过时仍说明已截断', async function testTruncatedOutputAllPass(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { setup({ fs }) { f_setupStackCommands({ fs, exitCode: 0, stdout: f_longOutput({ head: f_PASS_HEAD, summary: f_PASS_SUMMARY }), calls }); } });
  assert.deepEqual(f_runs(f), [], '触发前没有运行记录');
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '全部通过应落入通过终态' }).toBe('ok');
  const run = f_runs(f)[0];
  f_assertTwoSegmentCalls(calls, '两段编排先 lint 后 test:coverage 各一次（REQ-20261209-001 修订）');
  assert.equal(run.exitCode, 0, '退出码如实记录');
  assert.equal(run.lint.ok, true, 'lint 通过');
  assert.equal(run.test.ran, true, '测试已运行');
  // BUG-20261211-001：计数取完整输出的 TAP 汇总（# pass 40 / # fail 0），不得因截断落空成 null；
  // 保存输出仍按上限截断（截断只影响保存与展示，不改变保存口径）
  assert.deepEqual([run.test.pass, run.test.fail], [40, 0], '通过/失败计数应取完整输出的 TAP 汇总（BUG-20261211-001），不得因截断落空');
  assert.equal(run.test.output.length, 120_000, '保存输出仍按保存上限截断（BUG-20261211-001 EXPECT-03：解析改用完整输出不改保存口径）');
  assert.match(run.summary, /输出过长[^\n]*截断/, `摘要应说明输出过长已截断：${run.summary}`);
  assert.doesNotMatch(run.summary, /lint\s*失败|测试未运行/, `摘要不得写 lint 失败或测试未运行：${run.summary}`);
  assert.equal(f_bugDirs(f).length, 0, '全部通过不提 Bug');
  await f.page.locator('#btnGlobal').click();
  const region = f.page.locator('[aria-label="定时测试结果"]');
  await expect(region.locator('.cron-run-summary-text'), '界面摘要应说明输出过长已截断').toContainText(/输出过长[\s\S]*截断/);
  await expect(region.locator('.cron-lint-note'), 'lint 实际通过时卡片不显示 lint 失败提示').toHaveCount(0);
  await expect(region.locator('.cron-counts'), '界面应显示完整输出解析出的真实计数（BUG-20261211-001）').toContainText('40 通过 / 0 失败');
});

/**
 * 场景：lint 段非零退出且 lint 输出超过保存上限（报错极多），保存范围内没有任何用例结果行——两段编排
 * 下进程边界即结论（REQ-20261209-001 SPEC-02 修订）：静态检查失败、测试段未启动，截断只影响保存与
 * 展示，不再有「无法判断」形态（测试段截断且无用例结果的分支由实现保留，形态已不可达 lint 混流）。
 * 输入：【命令】npm 替身 lint 段退出码 1、ESLint 风格的长输出；【时钟】推进到触发分钟。
 * 预期：运行记失败；摘要说明「lint 失败，测试未运行」并点明「输出过长已截断」；自动提 1 条 Bug，正文
 * 说明截断并随运行摘要如实带出「测试未运行」的确定性归因（lint 报错摘要取自保存范围内的前段输出）；
 * 不启动重跑；界面按既有 lint 失败方式显示提示（REQ-20261209-001 界面设计：反馈与既有 lint 失败一致）。
 * 单号 BUG-20261201-003（EXPECT-01 异常流程）；修订依据 REQ-20261209-001（SPEC-02）。
 * 单号：REQ-20261209-001；BUG-20261201-003。 */
test('SC-TR-03 输出截断且看不到用例结果时说明无法判断', async function testTruncatedOutputNoCaseResults(t) {
  await f_mockClock(t);
  const reruns = [];
  const calls = [];
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupStackCommands({ fs, exitCode: 1, stdout: f_longOutput({ head: f_LINT_HEAD, summary: [] }), lint: { exitCode: 1, stdout: f_longOutput({ head: f_LINT_HEAD, summary: [] }) }, calls });
    f_setupRerun(t, reruns, () => ({ status: 1, stdout: '', stderr: '' }));
  } });
  assert.equal(f_bugDirs(f).length, 0, '触发前无任何 Bug');
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '无法判断的运行应按失败收尾' }).toBe('failed');
  const run = f_runs(f)[0];
  assert.deepEqual(calls, [['eslint', '.']], 'lint 段失败即止，测试进程不启动（REQ-20261209-001 修订：进程边界确定性归因）');
  assert.equal(reruns.length, 0, '没有失败用例明细时不启动重跑');
  assert.equal(run.exitCode, 1, '退出码如实记录');
  assert.equal(run.lint?.ok, false, `lint 进程非零退出应记静态检查失败（REQ-20261209-001 两段编排，进程边界确定性归因）：${JSON.stringify(run.lint)}`);
  assert.equal(run.test.ran, false, '测试段不记为已运行');
  assert.match(run.summary, /lint 失败，测试未运行/, `摘要应说明 lint 失败测试未运行：${run.summary}`);
  const bugs = f_bugDirs(f);
  assert.equal(bugs.length, 1, `运行失败应自动创建 1 条 Bug：${bugs.join(',')}`);
  const readme = f.environment.fs.readTextFile(`${f_BUGS_DIR}/${bugs[0]}/README.md`);
  assert.match(readme, /截断/, 'Bug 应说明输出被截断');
  assert.match(readme, /测试未运行/, 'Bug 正文随运行摘要如实记「lint 失败，测试未运行」（REQ-20261209-001 SPEC-02 进程边界确定性归因）');
  assert.doesNotMatch(readme, /lint 错误原因：error:/, 'Bug 不得把测试报错片段当作 lint 错误原因');
  assert.deepEqual(run.bugIds, [bugs[0]], '账本应关联自动 Bug 单号');
  await f.page.locator('#btnGlobal').click();
  const region = f.page.locator('[aria-label="定时测试结果"]');
  await expect(region.locator('.cron-run-summary-text'), '界面摘要应说明输出过长已截断').toContainText(/输出过长[\s\S]*截断/);
  const lintNote = region.locator('.cron-lint-note');
  await expect(lintNote, 'lint 段失败时卡片按既有 lint 失败方式显示提示（REQ-20261209-001 界面设计）').toBeVisible();
  await expect(lintNote, '提示应写明 lint 失败').toContainText('lint 失败');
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
