// BUG-20261128-005 收口验证失败原因的命令行黑盒用例：关联用例红灯时，失败原因要先说清哪条用例失败、
// 期望与实际各是什么，而不是被 Node 警告占满。atb 经 lite 虚拟 node 子进程执行真实入口（package.json
// 的 bin 声明），Git 走内存 Git，项目数据只落 lite 内存卷；测试进程只在「子进程」这一环境边界打桩
// （返回真实的 TAP 输出与 stderr），收口判定、原因提取、截断、报告与记录全部走生产逻辑。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

// 私有：内存卷里的项目根（真盘临时目录只借一个路径，数据全部落卷，结束时清理）。
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-closeout-reason-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'BUG-20261128-001';
const f_REL = 'scripts/tests/bin/example.test.mjs';
const f_WARNING = '(node:93196) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency (Use `node --trace-warnings ...` to show where the warning was created)';
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：条目在仓库里的相对目录（看板数据区）。
const f_itemRel = `agent-team-board/data/bugs/${f_ID}`;
// 私有：工作区记录文件（失败原因与完整原因都登记在这里）。
const f_recordFile = () => `${f_BOARD}/runtime/workspaces/${f_ID}.json`;

function f_write(rel, text) {
  f_writeAt(path.join(f_ROOT, rel), text);
}

// 私有：按绝对路径写一个文件（工作区在看板目录之外，按产品接口返回的路径写入）。
function f_writeAt(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

// 私有：TAP（Node 测试运行器输出的标准格式）里一条失败用例的记录：not ok 行 + 期望/实际值。
function f_tapFailure(index, name, expected, actual) {
  return [
    `# Subtest: ${name}`,
    `not ok ${index} - ${name}`,
    '  ---',
    '  duration_ms: 37.198333',
    `  location: '${f_ROOT}/${f_REL}:1699:1'`,
    "  failureType: 'testCodeFailure",
    '  error: |-',
    `    重试应完成收口：${actual}`,
    '    + actual - expected',
    '    ',
    `    + '${actual}'`,
    `    - '${expected}'`,
    '  code: \'ERR_ASSERTION\'',
    '  name: \'AssertionError\'',
    `  expected: '${expected}'`,
    `  actual: '${actual}'`,
    "  operator: 'strictEqual'",
    '  ...',
  ].join('\n');
}

// 私有：装配一个走独立工作区流程的项目：dev 上一笔基线提交、一条已计划条目，认领后在工作区登记
// 一条关联用例（条目用例文档里的 code-ref-js 引用块）。
function f_world(t) {
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  child.t_mock();
  t_installOs();
  t_installGit();
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  f_write('node_modules/.keep', '');
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  f_write(`${f_itemRel}/README.md`, `# ${f_ID} 示例缺陷\n\n## 问题现象\n\n这是一条用于验证收口失败原因的示例缺陷，说明文字足够长。\n`);
  f_write(`${f_itemRel}/design.md`, `# 设计 — ${f_ID}\n\n示例设计说明。\n`);
  f_write(`${f_itemRel}/test-cases.md`, `# 测试用例 — ${f_ID}\n\n## 用例统计\n\n示例：暂无可执行用例。\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({
    id: f_ID, type: 'bug', title: '示例缺陷', status: 'planned', parent: null, owner: null,
    createdAt: '2026-11-26T00:00:00.000Z', updatedAt: '2026-11-26T00:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [],
  }));
  const gitFace = i_gitFace(f_ROOT);
  gitFace.i_run(['init', '-b', 'dev']);
  gitFace.i_run(['add', '-A', '--', '.']);
  gitFace.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git: gitFace };
}

// 私有：让关联测试进程在环境边界返回给定的 TAP 输出与 stderr，并记录调用目录。
function f_fakeTestProcess(t, { stdout, stderr = '' }) {
  const cwd = [];
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun(call => {
    if (!call.argv.includes('--test') || !call.argv.some(arg => arg.endsWith(f_REL))) return undefined;
    cwd.push(call.options.cwd);
    return { status: 1, stdout: `TAP version 13\n${stdout}\n# fail 1\n`, stderr };
  });
  return cwd;
}

// 私有：认领条目并在工作区登记关联用例（文件内容只是让引用可解析，不会真正执行）。
async function f_claimWithCase(agent) {
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = (await agent.json(['show', f_ID])).worktree;
  const ref = JSON.stringify({ path: f_REL, method: 'testExample' });
  f_writeAt(`${worktree.path}/${f_itemRel}/test-cases.md`, '# 测试用例\n\n```code-ref-js\n' + ref + '\n```\n');
  f_writeAt(`${worktree.path}/${f_REL}`, "import { test } from 'node:test';\ntest('验证示例', function testExample() {});\n");
  return worktree;
}

/**
 * 场景：SC-01 单条关联用例红灯时，原因先写用例名、期望与实际，Node 警告不再占位。
 * 输入：【命令】认领后登记关联用例，执行 atb report；测试进程（环境边界）退出码 1，stdout 是带一条
 *        not ok 记录的 TAP，stderr 是 Node 的 inspector 警告（与 BUG-20261128-001 现场一致）。
 * 预期：上报失败且不合回；工作区记录的 reason 不超过 200 字、以「关联用例未通过」开头并给出用例名、
 *        期望 'committed' 与实际 'failed'，不含 Node 警告；完整原因保留警告作附加信息；
 *        条目报告「合回前验证」段列出失败用例行；运行记录保存完整原始输出。
 * 单号：BUG-20261128-005。
 */
test('SC-01 单条用例红灯时原因写明用例名、期望与实际', async function testReasonNamesFailedCaseBeforeWarning(t) {
  const { agent, git } = f_world(t);
  const worktree = await f_claimWithCase(agent);
  const name = 'SC-POST-REPORT-05 测试报告提交失败后人工补提交，重试不重复提交';
  const cwd = f_fakeTestProcess(t, { stdout: f_tapFailure(2, name, 'committed', 'failed'), stderr: `${f_WARNING}\n` });
  const before = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 命令回显：几行提示之后是条目详情 JSON（含 closeout.autoCommit.errorFull 完整原因）
  const shown = await agent.run(['report', f_ID, '--summary', '开发自测通过', '--by', 'w1', '--json']);
  const result = JSON.parse(shown.out.slice(shown.out.indexOf('\n{') + 1));
  const record = JSON.parse(fs.readFileSync(f_recordFile(), 'utf8'));

  // 预期 1：验证判定不变——仍然失败、不快进、工作区保留。
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), before, '关联用例失败必须阻止 dev 快进');
  assert.deepEqual(cwd, [worktree.path], '只应在条目工作区运行一次关联用例');
  assert.equal(record.state, 'merge-failed', '工作区应停在合回失败状态');
  // 预期 1b：命令回显的挂起原因同样以失败用例开头（面板归类依据同一句文字）。
  assert.match(String(result.closeout?.suspended?.reason || ''), /^自动提交失败：合回前验证失败：关联用例未通过（1 条）：/, `回显的挂起原因应带出失败用例，实际：${result.closeout?.suspended?.reason}`);
  // 预期 2：短原因先写失败用例与期望/实际，不显示 Node 警告，且不超过 200 字。
  const reason = String(record.reason);
  assert.ok(reason.startsWith(`合回前验证失败：关联用例未通过（1 条）：${name}`), `原因应以失败用例名开头，实际：${reason}`);
  assert.ok(reason.includes("期望 'committed'") && reason.includes("实际 'failed'"), `原因应给出期望与实际值，实际：${reason}`);
  assert.doesNotMatch(reason, /Using the inspector/, `Node 警告不得占用主要原因，实际：${reason}`);
  assert.ok([...reason].length <= 200, `短原因不得超过 200 字，实际 ${[...reason].length} 字`);
  // 预期 3：完整原因保留全部信息（用例名 + 警告原文），没有被 200 字上限截掉。
  const full = String(result.closeout?.autoCommit?.errorFull ?? '');
  assert.ok(full.includes(name) && full.includes(f_WARNING), `完整原因应同时保留用例名与警告原文，实际：${full}`);
  // 预期 4：条目报告的「合回前验证」段列出失败用例行，而不是只有警告。
  const report = fs.readFileSync(path.join(worktree.path, f_itemRel, 'test-report.md'), 'utf8');
  const stage = report.slice(report.indexOf('## 合回前验证'));
  assert.ok(stage.includes(`not ok 2 - ${name}`), `报告应列出失败用例行，实际：${stage}`);
  // 预期 5：运行记录保存完整原始 stdout / stderr。
  const logDir = fs.readdirSync(`${f_BOARD}/runtime/commits/verification/${f_ID}`).sort().at(-1);
  const logFile = `${f_BOARD}/runtime/commits/verification/${f_ID}/${logDir}`;
  const entries = fs.readdirSync(logFile).sort().map(file => JSON.parse(fs.readFileSync(`${logFile}/${file}`, 'utf8')));
  const testEntry = entries.find(entry => entry.args?.includes('--test'));
  assert.ok(testEntry, '应保存关联用例进程的运行记录');
  assert.equal(testEntry.stderr, `${f_WARNING}\n`, '运行记录应保留完整 stderr');
  assert.ok(testEntry.stdout.includes(`not ok 2 - ${name}`) && testEntry.stdout.includes("expected: 'committed'"), '运行记录应保留完整 TAP 输出');
});

/**
 * 场景：SC-02 多条关联用例红灯时，原因按顺序列出全部失败用例名，并给出「N 条」。
 * 输入：【命令】测试进程（环境边界）返回三条 not ok 记录；第一条没有期望/实际值（用例代码抛错，
 *        只有错误文字），后两条带期望/实际值。
 * 预期：原因以「关联用例未通过（3 条）：」开头并按输出顺序列出三个用例名，附第一条失败的错误文字；
 *        Node 警告不占位；仍不快进。
 * 单号：BUG-20261128-005。
 */
test('SC-02 多条用例红灯时原因按顺序列出全部失败用例', async function testReasonListsEveryFailedCase(t) {
  const { agent, git } = f_world(t);
  const worktree = await f_claimWithCase(agent);
  const names = ['SC-A 合回复验后报告写入目标提交', 'SC-B 测试报告提交失败后人工补提交', 'SC-C 检视报告提交失败后重试不重复'];
  const thrown = [
    `# Subtest: ${names[0]}`,
    'not ok 1 - ' + names[0],
    '  ---',
    '  duration_ms: 12.5',
    "  failureType: 'testCodeFailure'",
    '  error: 等待合回锁超时',
    "  code: 'ERR_TEST_FAILURE'",
    "  name: 'Error'",
    '  ...',
  ].join('\n');
  const tap = [thrown, f_tapFailure(2, names[1], 'committed', 'failed'), f_tapFailure(3, names[2], 'generated', 'pending')].join('\n');
  const before = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  f_fakeTestProcess(t, { stdout: tap, stderr: `${f_WARNING}\n` });
  await agent.run(['report', f_ID, '--summary', '开发自测通过', '--by', 'w1', '--json']);
  const reason = String(JSON.parse(fs.readFileSync(f_recordFile(), 'utf8')).reason);

  // 预期 1：判定不变——不快进。
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), before, '多条用例失败同样必须阻止 dev 快进');
  // 预期 2：原因按顺序列出全部失败用例名与总条数。
  const head = `合回前验证失败：关联用例未通过（3 条）：${names.join('；')}`;
  assert.ok(reason.startsWith(head), `原因应以总条数和按顺序的用例名开头，实际：${reason}`);
  assert.ok(reason.includes('等待合回锁超时'), `没有期望/实际值的失败应给出错误文字，实际：${reason}`);
  assert.doesNotMatch(reason, /Using the inspector/, `Node 警告不得占用主要原因，实际：${reason}`);
  assert.ok([...reason].length <= 200, `短原因不得超过 200 字，实际 ${[...reason].length} 字`);
});

/**
 * 场景：SC-03 失败用例名很长、放不下时，原因仍保留「失败 N 条」与前几条用例名，并写明还有几条。
 * 输入：【命令】测试进程（环境边界）返回五条 not ok 记录，每条用例名约 60 字。
 * 预期：原因以「关联用例未通过（5 条）：」开头，从第一条起尽量多列用例名，末尾写「另 M 条」且
 *        列出条数加 M 等于 5；不超过 200 字；Node 警告不占位。
 * 单号：BUG-20261128-005。
 */
test('SC-03 用例名过长时原因保留条数、前几条与剩余条数', async function testReasonKeepsCountAndLeadingNamesWhenTooLong(t) {
  const { agent } = f_world(t);
  await f_claimWithCase(agent);
  const names = Array.from({ length: 5 }, (_, index) => `SC-LONG-0${index + 1} ${'很长的用例名称用于验证截断不会把失败用例挤掉'.repeat(4)}`);
  const tap = names.map((name, index) => f_tapFailure(index + 1, name, 'committed', 'failed')).join('\n');
  f_fakeTestProcess(t, { stdout: tap, stderr: `${f_WARNING}\n` });
  await agent.run(['report', f_ID, '--summary', '开发自测通过', '--by', 'w1', '--json']);
  const reason = String(JSON.parse(fs.readFileSync(f_recordFile(), 'utf8')).reason);

  // 预期 1：总条数、第一条用例名与剩余条数都在，长度不超过 200 字。
  assert.ok(reason.startsWith('合回前验证失败：关联用例未通过（5 条）：'), `原因应写明失败总条数，实际：${reason}`);
  assert.ok(reason.includes(names[0]), `第一条失败用例名必须保留，实际：${reason}`);
  const listed = names.filter(name => reason.includes(name)).length;
  const rest = reason.match(/另 (\d+) 条/);
  assert.ok(rest, `放不下时应写明还有几条，实际：${reason}`);
  assert.equal(listed + Number(rest[1]), 5, `列出条数加剩余条数应等于失败总数（列出 ${listed} 条），实际：${reason}`);
  assert.ok(listed >= 1 && listed < 5, `应尽量多列且不应谎称全部列出，实际：${reason}`);
  assert.doesNotMatch(reason, /Using the inspector/, `Node 警告不得占用主要原因，实际：${reason}`);
  assert.ok([...reason].length <= 200, `短原因不得超过 200 字，实际 ${[...reason].length} 字`);
});

/**
 * 场景：SC-05 合回后主工作区复验红灯时，失败原因与合回前同口径（先写失败用例，不写 Node 警告）。
 * 输入：【命令】工作区测试通过，主工作区（看板目录）复验时测试进程（环境边界）退出码 1，stdout 是带
 *        一条 not ok 记录的 TAP，stderr 是 Node 的 inspector 警告。
 * 预期：已合回（dev 前进）；命令回显写明「已合回，复验失败」并带出失败用例名、期望与实际；
 *        回显里不出现被截断的 Node 警告。
 * 单号：BUG-20261128-005。
 */
test('SC-05 合回后复验失败的原因同口径', async function testRecheckReasonNamesFailedCase(t) {
  const { agent, git } = f_world(t);
  await f_claimWithCase(agent);
  const name = 'SC-POST-REPORT-05 测试报告提交失败后人工补提交，重试不重复提交';
  const before = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun(call => {
    if (!call.argv.includes('--test') || !call.argv.some(arg => arg.endsWith(f_REL))) return undefined;
    const failed = call.options.cwd === f_ROOT;
    return { status: failed ? 1 : 0, stdout: `TAP version 13\n${failed ? f_tapFailure(2, name, 'committed', 'failed') : 'ok 1 - 验证示例'}\n`, stderr: failed ? `${f_WARNING}\n` : '' };
  });
  const result = await agent.run(['report', f_ID, '--summary', '开发自测通过', '--by', 'w1']);

  // 预期 1：合回前通过所以已快进（判定口径不变）。
  assert.notEqual(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), before, '合回前验证通过应更新 dev');
  // 预期 2：复验失败的原因先写失败用例、期望与实际。
  const shown = result.out + result.err;
  assert.match(shown, new RegExp(`已合回，复验失败：关联用例未通过（1 条）：${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^\\n]*期望 'committed'[^\\n]*实际 'failed'`), `复验失败原因应带出失败用例、期望与实际，实际：${shown}`);
  assert.doesNotMatch(shown, /复验[^\\n]*Using the inspector/, `复验失败原因不得被 Node 警告占用，实际：${shown}`);
});
