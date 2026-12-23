// 完善回执 CLI 的引用、执行与声明门槛；业务真实执行，环境数据仅落 lite 内存卷。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import timer from 'litenvi-node/lite-timer.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import os from 'litenvi-node/lite-os.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import path from 'node:path';
import { Linter } from 'eslint';
import { createConfig } from '../../../../eslint.config.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-refine-verification-')));
const f_SOURCE_ROOT = `${f_ROOT}/scripts`;
fs.mkdirSync(`${f_SOURCE_ROOT}/tests/bin/tasks`, { recursive: true });
fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), `${f_ROOT}/node_modules`, 'dir');
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261008-001';
const f_DOC = `${f_BOARD}/data/requirements/${f_ID}`;
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
// REQ-20261211-010 技能重组：分析技能改名为 atb-refine 并按 SKILL/core/v1/v2/tech 分文件，核验合同
// 分散在多份文档——按技能目录整体拼接核对（真源随插件分发，进包由 pack 用例验证）。
function f_packSkillText(dirName) {
  let names = [];
  try {
    names = fs.readdirSync(path.join(f_REPOSITORY, 'skills', dirName), { recursive: true });
  } catch {
    return '';
  }
  return names
    .map((name) => String(name).split(path.sep).join('/'))
    .filter((name) => name.toLowerCase().endsWith('.md'))
    .sort()
    .map((name) => {
      try { return fs.readFileSync(path.join(f_REPOSITORY, 'skills', dirName, name), 'utf8'); } catch { return ''; }
    })
    .join('\n');
}
const f_FILE = 'scripts/tests/bin/tasks/sample.test.mjs';
const f_SOURCE = `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import child from 'litenvi-node/lite-child_process.mjs';
import fs from 'litenvi-node/lite-fs.mjs';
import { t_install } from 'litenvi-node/lite-cmd-node.mjs';
/** 场景：给核验器提供真实断言失败输入，真实帮助命令成功但样本期望退出码 1。 输入：样本 CLI 的 --help 命令，经 mock agent 命令通道真实执行。 预期：退出码 1，样本期望与实际不符（红灯输入）。 单号：REQ-20261008-001 */
test('新行为', async function testNewBehavior(t) {
  fs.t_mock({ exclude: [${JSON.stringify(f_REPOSITORY)}, ${JSON.stringify(f_SOURCE_ROOT)}] });
  child.t_mock();
  t_install();
  t.after(() => { child.t_unmock(); fs.t_unmock(); });
  const task = child.spawn('node', [fileURLToPath(new URL('../../../atb.mjs', import.meta.url)), '--help']);
  const closed = await child.waitForClose(task);
  assert.equal(closed.code, 1, '红灯输入：帮助命令成功时，期望退出码 1 应产生断言失败');
});
`;
// 私有：仅承接外部 ESLint 命令，实际文件、配置和规则均真实检查。
function f_lintCommand(call) {
  if (!call.argv[0]?.includes('eslint') || call.options.cwd !== f_ROOT) return undefined;
  const files = call.argv.filter(arg => arg.endsWith('.mjs') && !arg.includes('eslint'));
  const results = files.map(file => {
    const filename = path.resolve(f_ROOT, file);
    const messages = new Linter({ cwd: f_ROOT }).verify(fs.readFileSync(filename, 'utf8'), createConfig(), { filename });
    return { filePath: filename, messages, errorCount: messages.filter(m => m.severity === 2).length, warningCount: messages.filter(m => m.severity === 1).length };
  });
  return { status: results.some(r => r.errorCount || r.warningCount) ? 1 : 0, stdout: JSON.stringify(results), stderr: '' };
}
const f_ref = (method = 'testNewBehavior', path = f_FILE) => '```code-ref-js\n' + JSON.stringify({ path, method }) + '\n```';
// 私有：样例项目的清单——依赖等字段取自仓库清单，命令入口声明样例自己的桩入口 scripts/atb.mjs（样例用例驱动的正是它）。
function f_sampleManifest() {
  return JSON.stringify({ ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), bin: { atb: 'scripts/atb.mjs' } }, null, 2) + '\n';
}

async function f_setup(t, { refs = f_ref(), source = f_SOURCE } = {}) {
  fs.t_mock({ exclude: [f_SOURCE_ROOT, fileURLToPath(new URL('../../../../', import.meta.url)), fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installOs();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  mgr.command('node').t_onRun(f_lintCommand);
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(f_DOC, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/tasks`, { recursive: true });
  // 私有装配：ESLint 配置原样来自仓库，不另造规则；清单的依赖声明取自仓库，命令入口声明样例自己的桩入口。
  for (const name of ['package.json', 'eslint.config.mjs']) {
    fs.writeFileSync(`${f_ROOT}/${name}`, name === 'package.json' ? f_sampleManifest() : fs.readFileSync(`${f_REPOSITORY}${name}`, 'utf8'));
  }
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/${f_FILE}`, source);
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, status: 'accepted', title: 'CLI 回执核验', createdAt: '2026-10-08T00:00:00Z', history: [] }));
  fs.writeFileSync(`${f_DOC}/README.md`, '# CLI 回执核验\n\n待补充\n');
  const agent = i_createMockAgent({ projectRoot: f_ROOT });
  // REQ-20261201-012：loop 世界领取即开新一轮，不再有 refine create。
  const next = await agent.run(['refine', 'next', '--by', 'refine-test', '--json']);
  const run = JSON.parse(next.out);
  fs.writeFileSync(`${f_DOC}/README.md`, '# CLI 回执核验\n\n## 背景\n分析执行者提交回执。\n## 痛点\n缺机器检查。\n## 规格\n通过后才完成。\n');
  fs.writeFileSync(`${f_DOC}/test-cases.md`, '# 用例\n\n' + refs + '\n');
  return { agent, run };
}
function f_state() { return JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, 'utf8')); }
function f_ledger(runId) { return JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/refine/runs/${runId}/run.json`, 'utf8')); }

/**
 * 场景：SC-01 无引用块拒绝并给写法示例，从 Agent CLI 交完善回执。
 * 输入：【文件】accepted 条目、独立项目配置与该场景测试源码；【命令】refine done。
 * 预期：未登记引用的条目不能自动完成，条目和运行均不记完成。
 * 单号：REQ-20261124-002。
 */
test('SC-01 无引用块拒绝并给写法示例', async function testMissingReferences(t) {
  // 输入：SPEC-01，按本例设置准备项目和引用。
  const { agent, run } = await f_setup(t, { refs: '' });
  // 预期 1：领取基线是 accepted 且运行在途。
  assert.equal(f_state().status, 'accepted', '交回执前条目应保持 accepted');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '初始运行不得已有完成痕迹');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全核验规格']);
  // 预期 2：拒绝反馈可直接定位问题。
  assert.notEqual(result.code, 0, '未登记引用的条目不能自动完成');
  assert.match(result.err + result.out, /code-ref-js/, '错误应指出本例核验问题');
  // 预期 3：拒绝不留下已完善或已计划副作用。
  assert.equal(f_state().status, 'accepted', '核验失败不得自动转入计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '核验失败不得留下完成运行');
});

/**
 * 场景：SC-02 引用 JSON 无效逐条报错，从 Agent CLI 交完善回执。
 * 输入：【文件】accepted 条目、独立项目配置与该场景测试源码；【命令】refine done。
 * 预期：无效引用必须拒绝，条目和运行均不记完成。
 * 单号：REQ-20261124-002。
 */
test('SC-02 引用 JSON 无效逐条报错', async function testInvalidJson(t) {
  // 输入：SPEC-01，按本例设置准备项目和引用。
  const { agent, run } = await f_setup(t, { refs: '```code-ref-js\n{broken\n```' });
  // 预期 1：领取基线是 accepted 且运行在途。
  assert.equal(f_state().status, 'accepted', '交回执前条目应保持 accepted');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '初始运行不得已有完成痕迹');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全核验规格']);
  // 预期 2：拒绝反馈可直接定位问题。
  assert.notEqual(result.code, 0, '无效引用必须拒绝');
  assert.match(result.err + result.out, /JSON|解析|引用/, '错误应指出本例核验问题');
  // 预期 3：拒绝不留下已完善或已计划副作用。
  assert.equal(f_state().status, 'accepted', '核验失败不得自动转入计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '核验失败不得留下完成运行');
});

/**
 * 场景：SC-03 引用文件缺失拒绝，从 Agent CLI 交完善回执。
 * 输入：【文件】accepted 条目、独立项目配置与该场景测试源码；【命令】refine done。
 * 预期：缺失文件必须报告文件名，条目和运行均不记完成。
 * 单号：REQ-20261124-002。
 */
test('SC-03 引用文件缺失拒绝', async function testMissingFile(t) {
  // 输入：SPEC-01，按本例设置准备项目和引用。
  const { agent, run } = await f_setup(t, { refs: f_ref('testNewBehavior', 'scripts/tests/missing.test.mjs') });
  // 预期 1：领取基线是 accepted 且运行在途。
  assert.equal(f_state().status, 'accepted', '交回执前条目应保持 accepted');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '初始运行不得已有完成痕迹');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全核验规格']);
  // 预期 2：拒绝反馈可直接定位问题。
  assert.notEqual(result.code, 0, '缺失文件必须报告文件名');
  assert.match(result.err + result.out, /missing\.test\.mjs/, '错误应指出本例核验问题');
  // 预期 3：拒绝不留下已完善或已计划副作用。
  assert.equal(f_state().status, 'accepted', '核验失败不得自动转入计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '核验失败不得留下完成运行');
});

/**
 * 场景：SC-04 引用方法不存在拒绝，从 Agent CLI 交完善回执。
 * 输入：【文件】accepted 条目、独立项目配置与该场景测试源码；【命令】refine done。
 * 预期：缺失方法必须报告方法名，条目和运行均不记完成。
 * 单号：REQ-20261124-002。
 */
test('SC-04 引用方法不存在拒绝', async function testMissingMethod(t) {
  // 输入：SPEC-01，按本例设置准备项目和引用。
  const { agent, run } = await f_setup(t, { refs: f_ref('testAbsent') });
  // 预期 1：领取基线是 accepted 且运行在途。
  assert.equal(f_state().status, 'accepted', '交回执前条目应保持 accepted');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '初始运行不得已有完成痕迹');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全核验规格']);
  // 预期 2：拒绝反馈可直接定位问题。
  assert.notEqual(result.code, 0, '缺失方法必须报告方法名');
  assert.match(result.err + result.out, /testAbsent/, '错误应指出本例核验问题');
  // 预期 3：拒绝不留下已完善或已计划副作用。
  assert.equal(f_state().status, 'accepted', '核验失败不得自动转入计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '核验失败不得留下完成运行');
});

/**
 * 场景：SC-05 引用越出项目拒绝，从 Agent CLI 交完善回执。
 * 输入：【文件】accepted 条目、独立项目配置与该场景测试源码；【命令】refine done。
 * 预期：越界引用不得读取执行，条目和运行均不记完成。
 * 单号：REQ-20261124-002。
 */
test('SC-05 引用越出项目拒绝', async function testOutsideRoot(t) {
  // 输入：SPEC-01，按本例设置准备项目和引用。
  const { agent, run } = await f_setup(t, { refs: f_ref('testNewBehavior', '../outside.test.mjs') });
  // 预期 1：领取基线是 accepted 且运行在途。
  assert.equal(f_state().status, 'accepted', '交回执前条目应保持 accepted');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '初始运行不得已有完成痕迹');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全核验规格']);
  // 预期 2：拒绝反馈可直接定位问题。
  assert.notEqual(result.code, 0, '越界引用不得读取执行');
  assert.match(result.err + result.out, /越|项目|路径/, '错误应指出本例核验问题');
  // 预期 3：拒绝不留下已完善或已计划副作用。
  assert.equal(f_state().status, 'accepted', '核验失败不得自动转入计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '核验失败不得留下完成运行');
});

/**
 * 场景：SC-06 普通函数不能冒充测试，从 Agent CLI 交完善回执。
 * 输入：【文件】accepted 条目、独立项目配置与该场景测试源码；【命令】refine done。
 * 预期：普通函数不得当可执行测试，条目和运行均不记完成。
 * 单号：REQ-20261124-002。
 */
test('SC-06 普通函数不能冒充测试', async function testNotRunnable(t) {
  // 输入：SPEC-01，按本例设置准备项目和引用。
  const { agent, run } = await f_setup(t, { source: 'function testNewBehavior() {}\n' });
  // 预期 1：领取基线是 accepted 且运行在途。
  assert.equal(f_state().status, 'accepted', '交回执前条目应保持 accepted');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '初始运行不得已有完成痕迹');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全核验规格']);
  // 预期 2：拒绝反馈可直接定位问题。
  assert.notEqual(result.code, 0, '普通函数不得当可执行测试');
  assert.match(result.err + result.out, /具名|测试|运行/, '错误应指出本例核验问题');
  // 预期 3：拒绝不留下已完善或已计划副作用。
  assert.equal(f_state().status, 'accepted', '核验失败不得自动转入计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '核验失败不得留下完成运行');
});

/**
 * 场景：SC-07 歧义方法引用拒绝，从 Agent CLI 交完善回执。
 * 输入：【文件】accepted 条目、独立项目配置与该场景测试源码；【命令】refine done。
 * 预期：同名方法不能任取其一，条目和运行均不记完成。
 * 单号：REQ-20261124-002。
 */
test('SC-07 歧义方法引用拒绝', async function testAmbiguousMethod(t) {
  // 输入：SPEC-01，按本例设置准备项目和引用。
  const { agent, run } = await f_setup(t, { source: "const a = { testNewBehavior() {} }; const b = { testNewBehavior() {} };\n" });
  // 预期 1：领取基线是 accepted 且运行在途。
  assert.equal(f_state().status, 'accepted', '交回执前条目应保持 accepted');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '初始运行不得已有完成痕迹');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全核验规格']);
  // 预期 2：拒绝反馈可直接定位问题。
  assert.notEqual(result.code, 0, '同名方法不能任取其一');
  assert.match(result.err + result.out, /唯一|多|歧义/, '错误应指出本例核验问题');
  // 预期 3：拒绝不留下已完善或已计划副作用。
  assert.equal(f_state().status, 'accepted', '核验失败不得自动转入计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '核验失败不得留下完成运行');
});

/**
 * 场景：SC-08 lint 错误拒绝并带诊断，从 Agent CLI 交完善回执。
 * 输入：【文件】accepted 条目、独立项目配置与该场景测试源码；【命令】refine done。
 * 预期：lint 错误必须阻止完成，条目和运行均不记完成。
 * 单号：REQ-20261124-002。
 */
test('SC-08 lint 错误拒绝并带诊断', async function testLintError(t) {
  // 输入：SPEC-01，按本例设置准备项目和引用。
  const { agent, run } = await f_setup(t, { source: f_SOURCE + 'const f_unusedValue = 1;\n' });
  // 预期 1：领取基线是 accepted 且运行在途。
  assert.equal(f_state().status, 'accepted', '交回执前条目应保持 accepted');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '初始运行不得已有完成痕迹');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全核验规格']);
  // 预期 2：拒绝反馈可直接定位问题。
  assert.notEqual(result.code, 0, 'lint 错误必须阻止完成');
  assert.match(result.err + result.out, /atb\/no-unused-file-private-codes/, '错误应指出仓库实际启用的未使用代码规则');
  // 预期 3：拒绝不留下已完善或已计划副作用。
  assert.equal(f_state().status, 'accepted', '核验失败不得自动转入计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '核验失败不得留下完成运行');
});

/**
 * 场景：SC-09 lint 警告同样拒绝，从 Agent CLI 交完善回执。
 * 输入：【文件】仓库原样配置与合法引用；【命令】ESLint 命令边界返回 warning。
 * 预期：消费到的 lint 警告不能当通过，条目和运行均不记完成。
 * 单号：REQ-20261124-002。
 */
test('SC-09 lint 警告同样拒绝', async function testLintWarning(t) {
  // 输入：SPEC-01，按本例设置准备项目和引用。
  const { agent, run } = await f_setup(t);
  // 仓库没有 warning 级规则；仅模拟外部 ESLint 命令的警告结果，不更改配置。
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun(call => call.argv.some(arg => /eslint/.test(arg))
    ? { status: 0, stdout: JSON.stringify([{ filePath: `${f_ROOT}/${f_FILE}`, messages: [{ ruleId: 'external-warning', severity: 1, message: '外部 lint 警告', line: 1, column: 1 }], errorCount: 0, warningCount: 1 }]), stderr: '' }
    : f_lintCommand(call));
  // 预期 1：领取基线是 accepted 且运行在途。
  assert.equal(f_state().status, 'accepted', '交回执前条目应保持 accepted');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '初始运行不得已有完成痕迹');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全核验规格']);
  // 预期 2：拒绝反馈可直接定位问题。
  assert.notEqual(result.code, 0, 'lint 警告不能当通过');
  assert.match(result.err + result.out, /external-warning|外部 lint 警告/, '错误应保留命令边界输入的警告诊断');
  // 预期 3：拒绝不留下已完善或已计划副作用。
  assert.equal(f_state().status, 'accepted', '核验失败不得自动转入计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '核验失败不得留下完成运行');
});

/**
 * 场景：SC-10 绿灯用例拒绝并定位名称，从 Agent CLI 交完善回执。
 * 输入：【文件】accepted 条目、独立项目配置与该场景测试源码；【命令】refine done。
 * 预期：登记绿灯必须拒绝并指出名称，条目和运行均不记完成。
 * 单号：REQ-20261124-002。
 */
test('SC-10 绿灯用例拒绝并定位名称', async function testGreenRejected(t) {
  // 输入：SPEC-02，按本例设置准备项目和引用。
  const { agent, run } = await f_setup(t, { source: f_SOURCE.replace('closed.code, 1', 'closed.code, 0') });
  // 预期 1：领取基线是 accepted 且运行在途。
  assert.equal(f_state().status, 'accepted', '交回执前条目应保持 accepted');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '初始运行不得已有完成痕迹');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全核验规格']);
  // 预期 2：拒绝反馈可直接定位问题。
  assert.notEqual(result.code, 0, '登记绿灯必须拒绝并指出名称');
  assert.match(result.err + result.out, /新行为/, '错误应指出本例核验问题');
  // 预期 3：拒绝不留下已完善或已计划副作用。
  assert.equal(f_state().status, 'accepted', '核验失败不得自动转入计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '核验失败不得留下完成运行');
});

/**
 * 场景：SC-11 被跳过测试不算红灯，从 Agent CLI 交完善回执。
 * 输入：【文件】accepted 条目、独立项目配置与该场景测试源码；【命令】refine done。
 * 预期：skip 不得算有效失败，条目和运行均不记完成。
 * 单号：REQ-20261124-002。
 */
test('SC-11 被跳过测试在 lint 阶段拒绝', async function testSkippedRejected(t) {
  // 输入：SPEC-04，按本例设置准备项目和引用。
  const { agent, run } = await f_setup(t, { source: f_SOURCE.replace("test('新行为'", "test.skip('新行为'") });
  // 预期 1：领取基线是 accepted 且运行在途。
  assert.equal(f_state().status, 'accepted', '交回执前条目应保持 accepted');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '初始运行不得已有完成痕迹');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全核验规格']);
  // 预期 2：拒绝反馈可直接定位问题。
  assert.notEqual(result.code, 0, 'skip 不得算有效失败');
  assert.match(result.err + result.out, /atb\/no-skip-test-exectution/, 'skip 应被仓库的真实 lint 规则拒绝');
  assert.equal(child.t_calls().filter(call => call.args.includes('--test')).length, 0, 'skip 未通过 lint，不得启动测试');
  // 预期 3：拒绝不留下已完善或已计划副作用。
  assert.equal(f_state().status, 'accepted', '核验失败不得自动转入计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '核验失败不得留下完成运行');
});

/**
 * 场景：SC-12 模块加载失败不算红灯，从 Agent CLI 交完善回执。
 * 输入：【文件】accepted 条目、独立项目配置与该场景测试源码；【命令】refine done。
 * 预期：模块错误不能当功能红灯，条目和运行均不记完成。
 * 单号：REQ-20261124-002。
 */
test('SC-12 模块加载失败不算红灯', async function testLoadFailureRejected(t) {
  // 输入：SPEC-04，按本例设置准备项目和引用。
  const { agent, run } = await f_setup(t);
  // 使用合法样本通过静态检查，仅在 Node 测试命令边界注入模块加载失败。
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun(call => call.argv.includes('--test')
    ? { status: 1, stdout: 'TAP version 13\nnot ok 1 - scripts/tests/bin/tasks/sample.test.mjs\n1..1\n', stderr: 'Error [ERR_MODULE_NOT_FOUND]: Cannot find module at runtime' }
    : f_lintCommand(call));
  // 预期 1：领取基线是 accepted 且运行在途。
  assert.equal(f_state().status, 'accepted', '交回执前条目应保持 accepted');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '初始运行不得已有完成痕迹');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全核验规格']);
  // 预期 2：拒绝反馈可直接定位问题。
  assert.notEqual(result.code, 0, '模块错误不能当功能红灯');
  assert.match(result.err + result.out, /加载|模块|无法核验/, '错误应指出本例核验问题');
  // 预期 3：拒绝不留下已完善或已计划副作用。
  assert.equal(f_state().status, 'accepted', '核验失败不得自动转入计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '核验失败不得留下完成运行');
});

/**
 * 场景：SC-13 无红灯声明缺原因拒绝，从 Agent CLI 交完善回执。
 * 输入：【文件】accepted 条目、独立项目配置与该场景测试源码；【命令】refine done。
 * 预期：无原因声明必须拒绝，条目和运行均不记完成。
 * 单号：REQ-20261124-002。
 */
test('SC-13 无红灯声明缺原因拒绝', async function testDeclarationNeedsReason(t) {
  // 输入：SPEC-03，按本例设置准备项目和引用。
  const { agent, run } = await f_setup(t, { refs: '' });
  // 预期 1：领取基线是 accepted 且运行在途。
  assert.equal(f_state().status, 'accepted', '交回执前条目应保持 accepted');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '初始运行不得已有完成痕迹');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全核验规格', '--no-red-tests']);
  // 预期 2：拒绝反馈可直接定位问题。
  assert.notEqual(result.code, 0, '无原因声明必须拒绝');
  assert.match(result.err + result.out, /原因|reason/, '错误应指出本例核验问题');
  // 预期 3：拒绝不留下已完善或已计划副作用。
  assert.equal(f_state().status, 'accepted', '核验失败不得自动转入计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '核验失败不得留下完成运行');
});

/**
 * 场景：SC-14 无红灯声明与引用冲突拒绝，从 Agent CLI 交完善回执。
 * 输入：【文件】accepted 条目、独立项目配置与该场景测试源码；【命令】refine done。
 * 预期：声明不能绕过已登记用例，条目和运行均不记完成。
 * 单号：REQ-20261124-002。
 */
test('SC-14 无红灯声明与引用冲突拒绝', async function testDeclarationConflict(t) {
  // 输入：SPEC-03，按本例设置准备项目和引用。
  const { agent, run } = await f_setup(t, {  });
  // 预期 1：领取基线是 accepted 且运行在途。
  assert.equal(f_state().status, 'accepted', '交回执前条目应保持 accepted');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '初始运行不得已有完成痕迹');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全核验规格', '--no-red-tests', '--reason', '只改测试装配']);
  // 预期 2：拒绝反馈可直接定位问题。
  assert.notEqual(result.code, 0, '声明不能绕过已登记用例');
  assert.match(result.err + result.out, /引用|声明/, '错误应指出本例核验问题');
  // 预期 3：拒绝不留下已完善或已计划副作用。
  assert.equal(f_state().status, 'accepted', '核验失败不得自动转入计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '核验失败不得留下完成运行');
});

/**
 * 场景：SC-15 真实红灯验收完成前必须执行对应测试。
 * 输入：【文件】具名断言失败测试及重复引用；【命令】refine done。
 * 预期：完成且自动计划，命令账本证明运行了被引用文件。
 * 单号：REQ-20261124-002。
 */
test('SC-15 有效红灯实际执行后完成', async function testValidRedExecutes(t) {
  // 输入：同一方法重复登记，执行范围仍限定一份文件。
  const { agent, run } = await f_setup(t, { refs: f_ref() + '\n' + f_ref() });
  assert.equal(f_state().status, 'accepted', '完成前应是 accepted');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '登记真实红灯', '--json']);
  // 预期 1：机器实际启动测试，不能仅因文档变更通过。
  const executions = child.t_calls().filter(call => call.command === 'node' && call.args.includes('--test'));
  assert.equal(executions.length, 1, '重复引用同文件应去重且真实执行一次 node --test');
  assert.ok(executions[0].args.some(arg => arg.endsWith(f_FILE)), '必须执行引用的 sample.test.mjs');
  // 预期 2：通过后落完成记录及 planned，重复核对无副作用（REQ-20261201-012 后核对入口是 refine check）。
  assert.equal(result.code, 0, `有效红灯应允许完成：${result.err}`);
  assert.equal(f_ledger(run.runId).phase, 'done', '有效红灯核验后运行才完成');
  assert.equal(f_state().status, 'planned', '开启自动计划时有效回执应转 planned');
  const first = await agent.run(['refine', 'check', '--json']);
  const second = await agent.run(['refine', 'check', '--json']);
  assert.equal(first.code, 0, '核对入口应可用');
  assert.deepEqual(JSON.parse(second.out), JSON.parse(first.out), '两次核对的输出应一致（只读）');
});
/**
 * 场景：SC-16 整单无红灯显式说明，完成但等待人工移计划。
 * 输入：【文件】零引用；【命令】声明无红灯及原因。
 * 预期：声明持久化（回执与运行账本可见），核对入口可用且只读，条目仍 accepted。
 * 单号：REQ-20261124-002（check 最小化口径见 REQ-20261201-012：核对不再回显声明原因）。
 */
test('SC-16 无红灯声明保留人工计划决策', async function testNoRedDeclaration(t) {
  // 输入：真实 CLI 声明无红灯原因。
  const { agent, run } = await f_setup(t, { refs: '' });
  assert.equal(f_state().status, 'accepted', '声明前应为 accepted');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全装配说明', '--no-red-tests', '--reason', '仅修测试装配，没有生产行为变化', '--json']);
  // 预期 1：明确声明才允许完成，保留可审阅原因。
  assert.equal(result.code, 0, `无红灯声明应可回执：${result.err}`);
  const receipt = JSON.parse(result.out);
  assert.equal(receipt.noRedTests, true, '回执应持久记录无红灯声明');
  assert.equal(receipt.reason, '仅修测试装配，没有生产行为变化', '回执原因应与输入一致');
  assert.equal(f_state().status, 'accepted', '无红灯声明不得自动计划');
  assert.equal(f_ledger(run.runId).phase, 'done', '声明通过仍记完善完成');
  // 预期 2：声明与原因独立落盘可审阅（运行账本），调度员核对入口可用且重复读取一致。
  assert.equal(f_ledger(run.runId).noRedTests, true, '运行账本应保存无红灯声明');
  assert.equal(f_ledger(run.runId).reason, '仅修测试装配，没有生产行为变化', '运行账本应保存声明原因');
  const check = await agent.run(['refine', 'check', '--json']);
  const again = await agent.run(['refine', 'check', '--json']);
  assert.equal(check.code, 0, '核对入口应可用');
  assert.deepEqual(JSON.parse(again.out), JSON.parse(check.out), '核对输出应只读且稳定');
});

/**
 * 场景：SC-30 无红灯文本回执提示待人工核对，经真实 CLI 提交且不带 --json。
 * 输入：【文件】零引用、accepted 条目、开启自动计划；【命令】无红灯声明及具体原因。
 * 预期：终端明确提示未自动计划与待人工核对，回执和运行留存声明，条目仍为 accepted。
 * 单号：REQ-20261124-002。
 */
test('SC-30 无红灯文本回执提示待人工核对', async function testNoRedTextReceipt(t) {
  // 输入：无引用的在途运行，经文本模式提交声明。
  const { agent, run } = await f_setup(t, { refs: '' });
  const reason = '仅修测试装配，没有生产行为变化';
  assert.equal(f_state().status, 'accepted', '回执前条目应为 accepted');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '提交前运行尚未完成');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '文本模式无红灯声明', '--no-red-tests', '--reason', reason]);

  // 预期 1：终端文字明确说明人工核对要求，最后一行仍是可追溯回执。
  assert.equal(result.code, 0, `文本模式无红灯回执应成功：${result.err}`);
  assert.match(result.out, /^\s*未自动转入计划，待人工核对（本单声明没有红灯用例）$/m, '终端应完整显示无红灯声明的未计划与待人工核对提示');
  const receipt = JSON.parse(result.out.trim().split('\n').at(-1));
  assert.equal(receipt.itemId, f_ID, '文本回执末行应保留本条目编号');
  assert.equal(receipt.noRedTests, true, '文本回执末行应保留无红灯声明');
  assert.equal(receipt.reason, reason, '文本回执末行应保留原始原因');

  // 预期 2：独立落盘事实与文本一致，声明不能触发自动计划。
  const persisted = f_ledger(run.runId);
  assert.equal(persisted.phase, 'done', '文本回执通过后运行应记为 done');
  assert.equal(persisted.noRedTests, true, '运行账本应保存无红灯声明');
  assert.equal(persisted.reason, reason, '运行账本应保存具体声明原因');
  assert.equal(persisted.autoPlan.transitioned, false, '无红灯声明不得自动流转到计划');
  assert.equal(f_state().status, 'accepted', '文本回执后条目仍应为 accepted');
});

/**
 * 场景：SC-31 无红灯文本核对只读稳定，经真实 CLI 核对且不带 --json。
 * 输入：【文件】已有真实无红灯回执的运行；【命令】连续两次 refine check。
 * 预期：核对成功且两次输出一致；声明与原因保留在回执与账本（REQ-20261201-012 后核对最小化，
 * 不再回显逐条声明原因）；重复核对不修改运行与条目状态。
 * 单号：REQ-20261124-002。
 */
test('SC-31 无红灯文本核对显示原因且只读', async function testNoRedTextCheck(t) {
  // 输入：先经真实回执建立声明，保存独立状态基线。
  const { agent, run } = await f_setup(t, { refs: '' });
  const reason = '仅修测试装配，没有生产行为变化';
  assert.equal(f_state().status, 'accepted', '声明回执前条目应为 accepted');
  const completed = await agent.run(['refine', 'done', run.runId, '--summary', '准备文本核对', '--no-red-tests', '--reason', reason]);
  assert.equal(completed.code, 0, `准备无红灯回执应成功：${completed.err}`);
  assert.match(completed.out, /未自动转入计划，待人工核对/, '回执文本应保留待人工核对提示');
  const beforeRun = f_ledger(run.runId);
  const beforeState = f_state();
  assert.equal(beforeRun.phase, 'done', '文本核对基线必须是真实完成的运行');
  assert.equal(beforeRun.reason, reason, '声明原因应已在账本可审阅');
  assert.equal(beforeState.status, 'accepted', '文本核对前条目应停留在 accepted');

  const first = await agent.run(['refine', 'check']);
  const second = await agent.run(['refine', 'check']);

  // 预期 1：文本核对成功且两次结果一致（只读）。
  assert.equal(first.code, 0, `第一次文本核对应成功：${first.err}`);
  assert.equal(second.code, 0, `第二次文本核对应成功：${second.err}`);
  assert.equal(second.out, first.out, '重复文本核对的输出应一致');

  // 预期 2：查询没有修改运行账本、条目状态或触发自动计划。
  assert.deepEqual(f_ledger(run.runId), beforeRun, '两次文本核对不得改写运行账本');
  assert.deepEqual(f_state(), beforeState, '两次文本核对不得改写条目状态文件');
});
/**
 * 场景：SC-17 领取指引同步机器核验合同（REQ-20261201-012 后分析是实时 loop，核验合同随领取输出带出）。
 * 输入：【文件】有 litenvi 的 accepted 条目；【命令】refine next。
 * 预期：领取回执的测试指引含红灯、引用块、无红灯声明与技能行为测试要求。
 * 单号：REQ-20261124-002。
 */
test('SC-17 主调度提示词同步机器核验合同', async function testPromptContract(t) {
  // 输入：真实领取返回的 testingInstructions（loop 世界调度提示词合同随领取带出），不读取实现源码。
  const { run } = await f_setup(t);
  assert.equal(typeof run.testingInstructions, 'string', 'litenvi 项目的领取回执应带测试指引');
  assert.match(run.testingInstructions, /code-ref-js/, '领取指引必须给出引用块格式');
  assert.match(run.testingInstructions, /护栏.*不.*登记|不.*登记.*护栏/, '领取指引必须排除护栏登记');
  assert.match(run.testingInstructions, /--no-red-tests/, '领取指引应告诉执行者如何声明无红灯');
  assert.match(run.testingInstructions, /skills.*commands.*hooks/, '技能命令钩子改动也应要求行为测试');
});

/**
 * 场景：SC-18 红绿混合必须拒绝，从 Agent CLI 提交。
 * 输入：【文件】本例源码与引用；【命令】done 回执。
 * 预期：拒绝并保留 accepted 与未完成运行。
 * 单号：REQ-20261124-002。
 */
test('SC-18 红绿混合必须拒绝', async function testMixedRejected(t) {
  // 输入：SPEC-02 的异常输入。
  const existing = f_SOURCE.slice(f_SOURCE.indexOf('/**')).replace("'新行为'", "'已有行为'").replace('testNewBehavior', 'testExistingBehavior').replace('closed.code, 1', 'closed.code, 0');
  const { agent, run } = await f_setup(t, { source: f_SOURCE + existing, refs: f_ref() + '\n' + f_ref('testExistingBehavior') });
  assert.equal(f_state().status, 'accepted', '异常回执前应为 accepted');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '异常核验']);
  // 预期 1：不能把无效输入当有效红灯。
  assert.notEqual(result.code, 0, '红绿混合必须拒绝');
  assert.match(result.err + result.out, /已有行为/, '错误应说明本例被拒原因');
  // 预期 2：没有完成与计划副作用。
  assert.equal(f_state().status, 'accepted', '拒绝后仍应为 accepted');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '拒绝后运行不能完成');
});

/**
 * 场景：SC-19 待办测试不能冒充红灯，从 Agent CLI 提交。
 * 输入：【文件】本例源码与引用；【命令】done 回执。
 * 预期：拒绝并保留 accepted 与未完成运行。
 * 单号：REQ-20261124-002。
 */
test('SC-19 待办测试在 lint 阶段拒绝', async function testTodoRejected(t) {
  // 输入：SPEC-04 的异常输入。
  const { agent, run } = await f_setup(t, { source: f_SOURCE.replace("test('新行为'", "test.todo('新行为'") });
  assert.equal(f_state().status, 'accepted', '异常回执前应为 accepted');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '异常核验']);
  // 预期 1：不能把无效输入当有效红灯。
  assert.notEqual(result.code, 0, '待办测试不能冒充红灯');
  assert.match(result.err + result.out, /atb\/no-skip-test-exectution/, 'todo 应被仓库的真实 lint 规则拒绝');
  assert.equal(child.t_calls().filter(call => call.args.includes('--test')).length, 0, 'todo 未通过 lint，不得启动测试');
  // 预期 2：没有完成与计划副作用。
  assert.equal(f_state().status, 'accepted', '拒绝后仍应为 accepted');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '拒绝后运行不能完成');
});

/**
 * 场景：SC-20 空悬异步被取消不算红灯，从 Agent CLI 提交。
 * 输入：【文件】本例源码与引用；【命令】done 回执。
 * 预期：拒绝并保留 accepted 与未完成运行。
 * 单号：REQ-20261124-002。
 */
test('SC-20 空悬异步被取消不算红灯', async function testCancelledRejected(t) {
  // 输入：SPEC-04 的异常输入。
  const { agent, run } = await f_setup(t);
  // 不构造缺少业务入口或断言的假测试；仅控制 Node 命令的取消结果。
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun(call => call.argv.includes('--test')
    ? { status: 1, stdout: 'TAP version 13\nnot ok 1 - 新行为\n  ---\n  failureType: cancelledByParent\n  error: Promise resolution is still pending but the event loop has already resolved\n  code: ERR_TEST_FAILURE\n  ...\n1..1\n', stderr: '' }
    : f_lintCommand(call));
  assert.equal(f_state().status, 'accepted', '异常回执前应为 accepted');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '异常核验']);
  // 预期 1：不能把无效输入当有效红灯。
  assert.notEqual(result.code, 0, '空悬异步被取消不算红灯');
  assert.match(result.err + result.out, /取消|cancel|挂起|执行/, '错误应说明本例被拒原因');
  // 预期 2：没有完成与计划副作用。
  assert.equal(f_state().status, 'accepted', '拒绝后仍应为 accepted');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '拒绝后运行不能完成');
});

/**
 * 场景：SC-21 声明原因空白拒绝，从 Agent CLI 提交。
 * 输入：【文件】本例源码与引用；【命令】done 回执。
 * 预期：拒绝并保留 accepted 与未完成运行。
 * 单号：REQ-20261124-002。
 */
test('SC-21 声明原因空白拒绝', async function testBlankReason(t) {
  // 输入：SPEC-04 的异常输入。
  const { agent, run } = await f_setup(t, { refs: '' });
  assert.equal(f_state().status, 'accepted', '异常回执前应为 accepted');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '异常核验', '--no-red-tests', '--reason', '   ']);
  // 预期 1：不能把无效输入当有效红灯。
  assert.notEqual(result.code, 0, '声明原因空白拒绝');
  assert.match(result.err + result.out, /原因|reason/, '错误应说明本例被拒原因');
  // 预期 2：没有完成与计划副作用。
  assert.equal(f_state().status, 'accepted', '拒绝后仍应为 accepted');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '拒绝后运行不能完成');
});

/**
 * 场景：SC-22 测试命令启动失败必须如实拒绝。
 * 输入：【文件】合法引用；【命令】node --test 边界返回启动失败。
 * 预期：报告无法核验，不自动计划。
 * 单号：REQ-20261124-002。
 */
test('SC-22 工具启动失败不当通过', async function testToolFailure(t) {
  // 输入：只拦截测试命令，其余 CLI 和 lint 不受影响。
  const { agent, run } = await f_setup(t);
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun(call => call.argv.includes('--test') ? { status: 127, stdout: '', stderr: 'spawn node EACCES' } : f_lintCommand(call));
  assert.equal(f_state().status, 'accepted', '工具失败前保持 accepted');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '工具失败核验']);
  // 预期：无法执行的工具必须拒绝并留下可诊断原因。
  assert.notEqual(result.code, 0, '无法执行测试命令必须拒绝');
  assert.match(result.err + result.out, /无法核验|EACCES|启动/, '必须说明工具无法核验');
  assert.equal(f_state().status, 'accepted', '工具失败不得自动计划');
});
/**
 * 场景：SC-23 同一 RUN-ID 修正缺失引用后可重新回执。
 * 输入：【文件】先引用不存在的方法，随后改为真实具名红灯方法。
 * 预期：首次拒绝无完成痕迹，修正后真实执行并完成。
 * 单号：REQ-20261124-002。
 */
test('SC-23 核验拒绝后原运行可重试', async function testRetrySameRun(t) {
  // 输入：先保留缺失方法引用。
  const { agent, run } = await f_setup(t, { refs: f_ref('missingMethod') });
  assert.equal(f_state().status, 'accepted', '重试前保持 accepted');
  const rejected = await agent.run(['refine', 'done', run.runId, '--summary', '首次回执']);
  // 预期 1：拒绝后运行不结算。
  assert.notEqual(rejected.code, 0, '缺失方法引用必须拒绝');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '拒绝不能提前完成');
  fs.writeFileSync(`${f_DOC}/test-cases.md`, '# 用例\n' + f_ref());
  const retried = await agent.run(['refine', 'done', run.runId, '--summary', '修正引用后重试']);
  // 预期 2：同一运行恢复且只完成一次。
  assert.equal(retried.code, 0, `修正后原运行应可完成：${retried.err}`);
  assert.equal(f_ledger(run.runId).phase, 'done', '重试后原运行应完成');
  assert.equal(f_state().status, 'planned', '重试通过才能计划');
});
/**
 * 场景：SC-24 分发技能同步核验合同。
 * 输入：【文件】仓库内随插件分发的 skills/atb-refine/ 目录（原 skills/litenvi-refine/SKILL.md，
 * REQ-20261211-010 技能重组后改名并分文件，按目录整体核对；atb pack 已随 REQ-20261126-001
 * SPEC-05 删除，分发改由 npm 包收录 skills/ 目录）；真实 CLI 领取一次完善运行作为入口。
 * 预期：交付的 atb-refine 技能包含只登记红灯、声明参数和技能行为要求。
 * 单号：REQ-20261124-002；改写依据 BUG-20261201-003；修订依据 REQ-20261211-010 SPEC-01/SPEC-10。
 */
test('SC-24 分发技能同步核验合同', async function testPackedSkillContract(t) {
  // 输入：真实 CLI 领取一次完善运行（入口），再读取仓库内随插件分发的技能说明。
  await f_setup(t);
  const skill = f_packSkillText('atb-refine');
  // 预期：用户实际获得的技能说明完整。
  assert.match(skill, /code-ref-js/, '分发技能必须规定引用块');
  assert.match(skill, /--no-red-tests/, '分发技能应说明无红灯声明参数');
  assert.match(skill, /护栏.*不.*登记|不.*登记.*护栏/, '分发技能应排除护栏登记');
  assert.match(skill, /skills.*commands.*hooks/, '分发技能应说明技能命令钩子也要测行为');
});
/**
 * 场景：SC-25 文件运行超时终止且迟到回包不能复活完成。
 * 输入：【文件】正常引用；【命令】测试命令等待闸门；【时钟】推进六十秒。
 * 预期：超时拒绝，迟到的失败 TAP 不改变终态。
 * 单号：REQ-20261124-002。
 */
test('SC-25 运行超时与迟到回包不会完成', { timeout: 10_000 }, async function testTimeoutAndLateResult(t) {
  // 输入：以公开环境门面控制命令等待与虚拟时钟，不做真实睡眠。
  const { agent, run } = await f_setup(t);
  let start, release;
  const started = new Promise(resolve => { start = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  timer.t_mock();
  t.after(() => { release(); mgr.command('node').t_onRun(null); timer.t_unmock(); });
  mgr.command('node').t_onRun(call => {
    if (!call.argv.includes('--test')) return f_lintCommand(call);
    start(true);
    return gate.then(() => ({ status: 1, stdout: 'TAP version 13\nnot ok 1 - 新行为\n1..1\n', stderr: '' }));
  });
  const pending = agent.run(['refine', 'done', run.runId, '--summary', '超时验收']);
  const didStart = await Promise.race([started, pending.then(() => false)]);
  // 预期 1：必须实际启动测试，不能跳过核验。
  assert.equal(didStart, true, 'done 必须启动引用测试才可进入在途核验');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '在途核验不得提前完成');
  await timer.t_advanceMs(60_000);
  const result = await pending;
  // 预期 2：超时拒绝且保留原状态。
  assert.notEqual(result.code, 0, '六十秒文件超时必须拒绝');
  assert.match(result.err + result.out, /超时.*sample|sample.*超时/s, '超时应说明文件');
  assert.equal(f_state().status, 'accepted', '超时后不得计划');
  release();
  await gate;
  await timer.t_advanceMs(1);
  // 预期 3：迟到结果不能恢复完成。
  assert.notEqual(f_ledger(run.runId).phase, 'done', '迟到回包不得把超时运行改成完成');
});

/**
 * 场景：SC-26 多个无效引用必须逐条列出。
 * 输入：【文件】两个引用各缺不同方法；【命令】done。
 * 预期：一次拒绝列出两个方法，无完成副作用。
 * 单号：REQ-20261124-002。
 */
test('SC-26 引用错误逐条汇总', async function testMultipleReferenceErrors(t) {
  // 输入：两个错误引用，不能只报告第一个。
  const { agent, run } = await f_setup(t, { refs: f_ref('missingFirst') + '\n' + f_ref('missingSecond') });
  assert.equal(f_state().status, 'accepted', '回执前应保持 accepted');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '汇总引用错误']);
  // 预期：两处错误均可定位。
  assert.notEqual(result.code, 0, '多个无效引用应拒绝');
  assert.match(result.err + result.out, /missingFirst/, '必须报告第一处错误');
  assert.match(result.err + result.out, /missingSecond/, '必须报告第二处错误');
  assert.equal(f_state().status, 'accepted', '引用错误不得计划');
});
/**
 * 场景：SC-27 lint 工具启动失败不得静默跳过。
 * 输入：【文件】合法测试引用；【命令】eslint 的 node 启动边界 EACCES。
 * 预期：如实报告无法核验且不完成。
 * 单号：REQ-20261124-002。
 */
test('SC-27 lint 无法启动拒绝', async function testLintToolUnavailable(t) {
  // 输入：只对 eslint 命令注入失败，不伪造 lint 成功。
  const { agent, run } = await f_setup(t);
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun(call => call.argv.some(arg => /eslint/.test(arg)) ? { status: 127, stdout: '', stderr: 'eslint EACCES' } : f_lintCommand(call));
  assert.equal(f_state().status, 'accepted', 'lint 启动前保持 accepted');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', 'lint 无法启动']);
  // 预期：工具失败不当通过，也不自动计划。
  assert.notEqual(result.code, 0, 'lint 工具无法启动必须拒绝');
  assert.match(result.err + result.out, /无法核验|EACCES|启动/, '应明确工具核验失败');
  assert.notEqual(f_ledger(run.runId).phase, 'done', 'lint 不可用时不得完成');
});
/**
 * 场景：SC-28 语法错误不能当作功能红灯。
 * 输入：【文件】含不完整函数的测试源码；【命令】done。
 * 预期：拒绝并说明语法/解析问题。
 * 单号：REQ-20261124-002。
 */
test('SC-28 语法错误不算红灯', async function testSyntaxErrorRejected(t) {
  // 输入：具名方法所在文件无法解析。
  const { agent, run } = await f_setup(t, { source: f_SOURCE + '\nfunction broken( {' });
  assert.equal(f_state().status, 'accepted', '语法核验前保持 accepted');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '语法错误核验']);
  // 预期：语法错误不是验收失败。
  assert.notEqual(result.code, 0, '语法错误文件不得当有效红灯');
  assert.match(result.err + result.out, /语法|解析|syntax/i, '应指出语法或解析错误');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '语法错误不得记完成');
});
/**
 * 场景：SC-29 runner 没有目标名称不能当用例已执行。
 * 输入：【文件】合法具名引用；【命令】node --test 仅输出文件级结果。
 * 预期：拒绝并说明未执行到引用用例。
 * 单号：REQ-20261124-002。
 */
test('SC-29 目标名称未执行拒绝', async function testUnmatchedNameRejected(t) {
  // 输入：测试命令边界返回只有文件名的 TAP；不替代 ATB 的结果解析。
  const { agent, run } = await f_setup(t);
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun(call => call.argv.includes('--test') ? { status: 1, stdout: 'TAP version 13\nnot ok 1 - scripts/tests/sample.test.mjs\n1..1\n', stderr: '' } : f_lintCommand(call));
  assert.equal(f_state().status, 'accepted', '名称核验前保持 accepted');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '未匹配名称核验']);
  // 预期：文件失败不是目标用例失败。
  assert.notEqual(result.code, 0, '未执行到目标用例不得完成');
  assert.match(result.err + result.out, /新行为|执行|匹配/, '应说明目标用例未执行');
  assert.equal(f_state().status, 'accepted', '未匹配用例不得计划');
});
