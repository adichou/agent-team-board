// 领取时「已有引用块清单」的回退口径：条目上一轮分析成功完成后只留下旧格式（没有清单字段）的失败或中断记录，
// 再次领取不能把清单当成空的、把既有登记误算成本轮新增。经 Agent CLI 驱动完整 atb 逻辑，环境数据仅落 lite 内存卷；
// 外部 Node 测试运行器与 ESLint 命令在命令边界承接。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import os from 'litenvi-node/lite-os.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import path from 'node:path';
import { Linter } from 'eslint';
import { createConfig } from '../../../../eslint.config.mjs';
import { i_createHumanTerminal, i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-refine-existing-refs-')));
const f_ROOT = path.join(f_TEMP, 'project');
// Node 的真实依赖解析同时服务内存项目和与其同级的条目工作区。
fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP, 'node_modules'), 'dir');
after(() => { fs.t_unmock(); fs.rmSync(f_TEMP, { recursive: true, force: true }); });
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'BUG-20261128-008';
const f_DOC = `${f_BOARD}/data/bugs/${f_ID}`;
const f_STATUS = `${f_BOARD}/runtime/status/${f_ID}.json`;
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_FILE = 'scripts/tests/bin/tasks/sample.test.mjs';
const f_ACCEPTED_HISTORY = [{ from: 'planned', to: 'accepted', at: '2026-11-28T01:00:00Z', by: 'human' }];

// 样本测试文件的导入区：每个样本用例经真实 CLI 帮助命令取得退出码后断言。
const f_SAMPLE_HEAD = `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import child from 'litenvi-node/lite-child_process.mjs';
import { t_install } from 'litenvi-node/lite-cmd-node.mjs';
`;
// 样本用例目录：title 为用例名，name 为回调方法名。
const f_IMPLEMENTED_CASE = { title: '早先登记的已实现用例', name: 'testImplementedCase', scene: '早先一轮分析登记、修复后已经通过的用例' };
const f_FIRST_ROUND_CASE = { title: '上一轮分析新增用例', name: 'testFirstRoundCase', scene: '上一轮成功完成的分析新增、随修复实现后已通过的用例' };
const f_UNVERIFIED_CASE = { title: '中断轮次写入的用例', name: 'testUnverifiedCase', scene: '被中断的那一轮写进文档、还没有通过核验的用例' };
const f_FOLLOWUP_CASE = { title: '交回后补充用例', name: 'testFollowupCase', scene: '开发交回分析后本轮补充的新行为，功能未实现时为红灯' };

// Bug 说明样本：三段式正文，不含页面内容。
const f_README = '# 领取清单回退\n\n## 问题现象\n旧格式失败记录让既有登记被要求红灯。\n\n## 复现步骤\n领取、交回执。\n\n## 预期行为\n既有登记不再要求红灯。\n';

// 私有：样本用例正文——回调具名，经真实 CLI 帮助命令取得退出码后断言；expected 为断言期望的退出码。
function f_sampleCase({ title, name, scene, expected = 1 }) {
  return `/** 场景：${scene}
 * 单号：BUG-20261128-008。
 */
test('${title}', async function ${name}(t) {
  child.t_mock();
  t_install();
  t.after(() => child.t_unmock());
  const task = child.spawn('node', [fileURLToPath(new URL('../../../atb.mjs', import.meta.url)), '--help']);
  const closed = await child.waitForClose(task);
  assert.equal(closed.code, ${expected}, '样本断言：帮助命令的退出码应等于用例期望');
});
`;
}

// 私有：外部 Node 测试运行器的输出是环境输入——按名称模式逐个给出样本用例的结果；只有「交回后补充用例」
// 回答断言失败（红灯输入），其余样本都已被实现、回答通过。greenFollowup 为真时连补充用例也回答通过（绿用例输入）。
function f_runnerOutput(argv, greenFollowup = false) {
  const at = argv.indexOf('--test-name-pattern');
  const names = at === -1 ? [] : argv[at + 1].replace(/^\^\(\?:/, '').replace(/\)\$$/, '').split('|').filter(Boolean);
  // 修复在上一轮成功完成后落地：标记文件存在期间（第一轮），上一轮新增用例还是红灯输入。
  const red = greenFollowup ? new Set()
    : new Set([f_FOLLOWUP_CASE.title, ...(fs.existsSync(`${f_ROOT}/.first-round`) ? [f_FIRST_ROUND_CASE.title, f_UNVERIFIED_CASE.title] : [])]);
  const rows = names.map((name, index) => (red.has(name)
    ? `not ok ${index + 1} - ${name}\n  ---\n  code: 'ERR_ASSERTION'\n  ...\n`
    : `ok ${index + 1} - ${name}\n`));
  const failed = names.filter(name => red.has(name)).length;
  return { status: failed ? 1 : 0, stdout: `TAP version 13\n${rows.join('')}1..${names.length}\n`, stderr: '' };
}

// 私有：外部命令边界。Node 测试运行器的输出按样本用例给出；ESLint 用仓库真实配置和官方 Linter 检查目标文件；其余调用回落内置实现。
function f_boundaryCommand(call) {
  if (call.argv.includes('--test')) return f_runnerOutput(call.argv, fs.existsSync(`${f_ROOT}/.green-followup`));
  if (!call.argv[0]?.includes('eslint')) return undefined;
  const cwd = call.options.cwd;
  const files = call.argv.filter(arg => arg.endsWith('.mjs') && !arg.includes('eslint'));
  const results = files.map(file => {
    const filename = path.resolve(cwd, file);
    const messages = new Linter({ cwd }).verify(fs.readFileSync(filename, 'utf8'), createConfig(), { filename });
    return { filePath: filename, messages, errorCount: messages.filter(m => m.severity === 2).length, warningCount: messages.filter(m => m.severity === 1).length };
  });
  return { status: results.some(r => r.errorCount || r.warningCount) ? 1 : 0, stdout: JSON.stringify(results), stderr: '' };
}

const f_refBody = (method) => JSON.stringify({ path: f_FILE, method }) + '\n';
const f_ref = (method) => '```code-ref-js\n' + f_refBody(method) + '```';
// 私有：工作区里该条目的条目目录——再次领取后的文档改动写在这里。
// 私有：读回条目状态文件的原文。
const f_statusText = () => fs.readFileSync(f_STATUS, 'utf8');
// 私有：该条目在完善运行账本里的全部记录，按创建时间升序。
function f_itemRuns() {
  const dir = `${f_BOARD}/runtime/refine/runs`;
  return fs.readdirSync(dir)
    .map(name => JSON.parse(fs.readFileSync(`${dir}/${name}/run.json`, 'utf8')))
    .filter(run => run.itemId === f_ID)
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || String(a.runId).localeCompare(String(b.runId)));
}
const f_runFile = (runId) => `${f_BOARD}/runtime/refine/runs/${runId}/run.json`;
// 私有：读回一条运行记录。
const f_run = (runId) => JSON.parse(fs.readFileSync(f_runFile(runId), 'utf8'));

// 私有：装配独立项目并返回 Agent 句柄。lint 配置原样取自仓库；tests 为进入基线提交的样本用例清单；refs 为条目用例文档里已有的登记。
function f_world(t, { tests, refs }) {
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  mgr.command('node').t_onRun(f_boundaryCommand);
  mgr.t_defineUserCommand('npm', {
    i_runSync() { return { status: 1, stdout: '', stderr: '样例世界没有装配 npm 命令\n' }; },
  });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(f_DOC, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/tasks`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), bin: { atb: 'scripts/atb.mjs' } }, null, 2) + '\n');
  fs.writeFileSync(`${f_ROOT}/eslint.config.mjs`, fs.readFileSync(`${f_REPOSITORY}eslint.config.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/${f_FILE}`, f_SAMPLE_HEAD + tests.map(f_sampleCase).join('\n'));
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(f_STATUS, JSON.stringify({ id: f_ID, status: 'accepted', title: '领取清单回退', createdAt: '2026-11-28T00:00:00Z', history: f_ACCEPTED_HISTORY }));
  fs.writeFileSync(`${f_DOC}/README.md`, f_README);
  fs.writeFileSync(`${f_DOC}/test-cases.md`, `# 测试用例 — ${f_ID}\n\n## 具体用例\n\n### EXPECT 样本\n\n#### SC 样本用例\n\n样本说明。\n\n${refs}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'eslint.config.mjs', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data', f_FILE]);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return i_createMockAgent({ projectRoot: f_ROOT });
}

// 私有：走完一轮会成功完成的分析——领取后登记一个红灯用例并交回执；返回该轮运行编号与工作区条目目录。
async function f_completedRound(agent, owner, spec) {
  const created = await agent.run(['refine', 'create', '--json']);
  assert.equal(created.code, 0, `创建完善任务应成功：${created.err}`);
  const next = await agent.run(['refine', 'next', '--by', owner, '--json']);
  assert.equal(next.code, 0, `领取完善任务应成功：${next.err}`);
  const run = JSON.parse(next.out);
  assert.equal(typeof run.worktree?.path, 'string', '领取应返回可读写的条目工作区');
  fs.writeFileSync(`${f_ROOT}/.first-round`, '');
  fs.appendFileSync(`${run.worktree.path}/${f_FILE}`, f_sampleCase(spec));
  fs.appendFileSync(`${run.itemDir}/test-cases.md`, `\n#### SC ${spec.title}\n\n${spec.scene}。\n\n${f_ref(spec.name)}\n`);
  const done = await agent.run(['refine', 'done', run.runId, '--summary', `补充${spec.title}`, '--json']);
  assert.equal(done.code, 0, `前置：上一轮分析应成功完成：${done.err}`);
  fs.rmSync(`${f_ROOT}/.first-round`, { force: true });
  return { runId: run.runId, itemDir: run.itemDir };
}

// 私有：模拟人工把条目退回分析——回执成功后条目自动进了计划，这里经真实 CLI 把条目移回已接受（人工操作）。
async function f_backToAccepted() {
  const moved = await i_createHumanTerminal({ projectRoot: f_ROOT }).run(['status', f_ID, 'accepted']);
  assert.equal(moved.code, 0, `前置：人工应能把条目移回已接受：${moved.err}`);
  assert.equal(JSON.parse(f_statusText()).status, 'accepted', '前置：条目应回到已接受');
}

// 私有：在运行账本里补一条旧格式记录——没有 existingCaseRefs 字段（清单功能之前的运行记录形态）。
// 以该条目最近一次真实运行的记录为底，改运行编号、批次、阶段和时间；worktree 沿用同一条目工作区。
// 时间取「底记录创建时间之后一秒」，而不是写死的日期：系统按创建时间挑「最近一次领取」，补的记录必须晚于
// 底记录、又早于之后真实发生的再次领取，用例才在任何日期运行都成立。
function f_seedLegacyRun(phase, batchTag) {
  const base = f_itemRuns().at(-1);
  const at = new Date(Date.parse(base.createdAt) + 1000);
  const p = (n) => String(n).padStart(2, '0');
  const stamp = `${at.getUTCFullYear()}${p(at.getUTCMonth() + 1)}${p(at.getUTCDate())}-${p(at.getUTCHours())}${p(at.getUTCMinutes())}${p(at.getUTCSeconds())}`;
  const runId = `run-${stamp}-000${batchTag}`;
  const legacy = {
    ...base,
    runId,
    batchId: `RFB-20261128-1${batchTag}`,
    phase,
    createdAt: at.toISOString(),
    finishedAt: new Date(at.getTime() + 30000).toISOString(),
    summary: null,
    reason: phase === 'failed' ? '回执核验未通过' : '人工终止任务',
  };
  delete legacy.existingCaseRefs;
  delete legacy.analysisTests;
  delete legacy.autoPlan;
  delete legacy.analysisCommit;
  fs.mkdirSync(path.dirname(f_runFile(runId)), { recursive: true });
  fs.writeFileSync(f_runFile(runId), JSON.stringify(legacy, null, 2));
  return runId;
}

// 私有：再次领取并登记本轮补充的红灯用例；返回新运行编号与工作区条目目录。
async function f_reclaimWithFollowup(agent, owner) {
  const created = await agent.run(['refine', 'create', '--json']);
  assert.equal(created.code, 0, `再次创建完善任务应成功：${created.err}`);
  const next = await agent.run(['refine', 'next', '--by', owner, '--json']);
  assert.equal(next.code, 0, `再次领取应成功：${next.err}${next.out}`);
  const run = JSON.parse(next.out);
  assert.equal(typeof run.worktree?.path, 'string', '再次领取应返回可读写的条目工作区');
  fs.appendFileSync(`${run.worktree.path}/${f_FILE}`, f_sampleCase(f_FOLLOWUP_CASE));
  fs.appendFileSync(`${run.itemDir}/test-cases.md`, `\n#### SC ${f_FOLLOWUP_CASE.title}\n\n${f_FOLLOWUP_CASE.scene}。\n\n${f_ref(f_FOLLOWUP_CASE.name)}\n`);
  fs.appendFileSync(`${run.itemDir}/README.md`, '\n交回分析后补充说明。\n');
  return run;
}
// 私有：完善回执实际执行的测试运行器调用（以 node 启动、带 --test 参数）。
const f_executions = () => child.t_calls().filter(call => call.command === 'node' && call.args.includes('--test'));

/**
 * 场景：SC-01 成功完成之后只留下旧格式失败记录时，再次领取按当时的文档认定已有登记，交回执只核验本轮新增用例。
 * 输入：【Git】已接受条目，用例文档登记着一个已实现用例；【命令】完成一轮分析（登记第二个用例并回执成功）；人工退回后在账本补一条没有清单字段的失败记录；再次创建、领取，登记第三个红灯用例并交回执。
 * 预期：新运行记录的已有引用块清单包含领取时文档里的两个登记；回执成功并自动转入计划；只真实执行本轮新增的红灯用例一次，不执行既有登记。
 * 单号：BUG-20261128-008。
 */
test('SC-01 成功完成之后只留下旧格式失败记录时既有登记不再被要求红灯', async function testLegacyFailedRunFallsBackToDoneBaseline(t) {
  // 输入：EXPECT-01，早先登记的已实现用例；上一轮成功完成的分析又登记了一个用例。
  const agent = f_world(t, { tests: [f_IMPLEMENTED_CASE], refs: f_ref(f_IMPLEMENTED_CASE.name) });
  const first = await f_completedRound(agent, 'refine-first', f_FIRST_ROUND_CASE);
  assert.equal(f_run(first.runId).phase, 'done', '前置：上一轮运行应是成功完成');
  assert.ok(Array.isArray(f_run(first.runId).existingCaseRefs), '前置：成功完成的运行记有领取时的清单');
  await f_backToAccepted();
  f_seedLegacyRun('failed', '1');
  const legacy = f_itemRuns().at(-1);
  assert.equal(legacy.phase, 'failed', '前置：账本最后一条应是失败记录');
  assert.ok(!Object.hasOwn(legacy, 'existingCaseRefs'), '前置：旧格式失败记录没有清单字段');
  child.t_reset();
  const run = await f_reclaimWithFollowup(agent, 'refine-second');
  assert.equal(run.itemDir, first.itemDir, '再次领取应复用该条目的工作区');

  // 预期 1：领取时算出的已有引用块清单如实包含文档里的两个既有登记（独立落盘事实）。
  const claimed = f_run(run.runId).existingCaseRefs;
  assert.ok(Array.isArray(claimed), '新运行记录应带已有引用块清单');
  assert.deepEqual(claimed, [f_refBody(f_IMPLEMENTED_CASE.name), f_refBody(f_FIRST_ROUND_CASE.name)], '旧格式失败记录不应把已有清单当成空的');

  // 预期 2：回执成功，既有登记不再被要求红灯。
  const done = await agent.run(['refine', 'done', run.runId, '--summary', '交回后补充新行为', '--json']);
  assert.equal(done.code, 0, `既有登记不应再卡住完善回执：${done.err}`);
  const executions = f_executions();
  assert.equal(executions.length, 1, '本轮新增的红灯用例应真实执行一次');
  assert.ok(executions[0].args.some(arg => arg.includes(f_FOLLOWUP_CASE.title)), '执行范围应包含本轮新增的红灯用例');
  assert.ok(executions[0].args.every(arg => !arg.includes(f_IMPLEMENTED_CASE.title) && !arg.includes(f_FIRST_ROUND_CASE.title)), '执行范围不应包含领取前已登记的用例');

  // 预期 3：回执完成并自动转入计划（独立落盘事实）。
  assert.equal(f_run(run.runId).phase, 'done', '核验通过后运行才记完成');
  assert.equal(JSON.parse(f_statusText()).status, 'planned', '开启自动计划时有效回执应转入 planned');
});

/**
 * 场景：SC-02 从未记过清单、只有旧格式记录时，再次领取以领取时的文档为准。
 * 输入：【Git】已接受条目，用例文档登记着一个已实现用例，账本里只有一条没有清单字段的中断记录；【命令】创建、领取，登记一个红灯用例并交回执。
 * 预期：新运行的已有引用块清单等于领取时文档里的登记；回执成功；只真实执行本轮新增的红灯用例。
 * 单号：BUG-20261128-008。
 */
test('SC-02 从未记过清单时旧格式记录不作为续接基准', async function testOnlyLegacyRunsReadsCurrentDocument(t) {
  // 输入：EXPECT-01，账本里没有任何带清单字段的运行，只有一条旧格式的中断记录。
  const agent = f_world(t, { tests: [f_IMPLEMENTED_CASE], refs: f_ref(f_IMPLEMENTED_CASE.name) });
  const legacyRunId = 'run-20261128-0305-0001';
  fs.mkdirSync(path.dirname(f_runFile(legacyRunId)), { recursive: true });
  fs.writeFileSync(f_runFile(legacyRunId), JSON.stringify({
    version: 1, runId: legacyRunId, batchId: 'RFB-20261128-101', itemId: f_ID, owner: 'refine-old', mode: 'subagent', phase: 'interrupted',
    createdAt: '2026-11-28T03:05:00.000Z', finishedAt: '2026-11-28T03:05:30.000Z', reason: '人工终止任务', attempts: [],
  }, null, 2));
  assert.ok(!Object.hasOwn(f_itemRuns()[0], 'existingCaseRefs'), '前置：唯一的旧记录没有清单字段');
  const run = await f_reclaimWithFollowup(agent, 'refine-test');

  // 预期 1：没有可续接的清单时按领取时的文档认定已有登记。
  assert.deepEqual(f_run(run.runId).existingCaseRefs, [f_refBody(f_IMPLEMENTED_CASE.name)], '旧格式记录不应把清单当成空的');

  // 预期 2：回执成功，只执行本轮新增的红灯用例。
  const done = await agent.run(['refine', 'done', run.runId, '--summary', '补充新行为', '--json']);
  assert.equal(done.code, 0, `领取前已登记的用例不应被要求红灯：${done.err}`);
  const executions = f_executions();
  assert.equal(executions.length, 1, '本轮新增的红灯用例应真实执行一次');
  assert.ok(executions[0].args.some(arg => arg.includes(f_FOLLOWUP_CASE.title)), '执行范围应包含本轮新增的红灯用例');
  assert.equal(f_run(run.runId).phase, 'done', '核验通过后运行才记完成');
});

/**
 * 场景：SC-03 旧格式记录盖不过更早那轮带清单的未完成运行，那一轮写入但未核验的登记仍要核验。
 * 输入：【Git】已接受条目，用例文档登记着一个已实现用例；【命令】第一次领取后登记一个红灯用例但不回执，批次终止（运行记为中断、带清单）；人工退回后补一条没有清单字段的失败记录；再次创建、领取，只补写说明后交回执。
 * 预期：新运行沿用被中断那一轮的清单（只有最早的已实现用例）；中断轮次写入的红灯用例被真实执行一次，最早的已实现用例不执行；回执成功。
 * 单号：BUG-20261128-008。
 */
test('SC-03 旧格式记录不盖过更早那轮带清单的未完成运行', async function testLegacyRunDoesNotOverrideRecordedBaseline(t) {
  // 输入：EXPECT-02，带清单的中断轮次写入了新登记，之后才出现旧格式失败记录。
  const agent = f_world(t, { tests: [f_IMPLEMENTED_CASE], refs: f_ref(f_IMPLEMENTED_CASE.name) });
  const created = await agent.run(['refine', 'create', '--json']);
  assert.equal(created.code, 0, `创建完善任务应成功：${created.err}`);
  const next = await agent.run(['refine', 'next', '--by', 'refine-first', '--json']);
  assert.equal(next.code, 0, `领取完善任务应成功：${next.err}`);
  const first = JSON.parse(next.out);
  fs.writeFileSync(`${f_ROOT}/.first-round`, '');
  fs.appendFileSync(`${first.worktree.path}/${f_FILE}`, f_sampleCase(f_UNVERIFIED_CASE));
  fs.appendFileSync(`${first.itemDir}/test-cases.md`, `\n#### SC ${f_UNVERIFIED_CASE.title}\n\n${f_UNVERIFIED_CASE.scene}。\n\n${f_ref(f_UNVERIFIED_CASE.name)}\n`);
  const aborted = await agent.run(['refine', 'abort', '--batch', JSON.parse(created.out).batchId, '--json']);
  assert.equal(aborted.code, 0, `终止完善任务应成功：${aborted.err}`);
  const interrupted = f_itemRuns().find(item => item.runId === first.runId);
  assert.equal(interrupted.phase, 'interrupted', '前置：在途运行应随批次终止被标为中断');
  assert.deepEqual(interrupted.existingCaseRefs, [f_refBody(f_IMPLEMENTED_CASE.name)], '前置：中断的运行记有领取时的清单');
  f_seedLegacyRun('failed', '2');
  child.t_reset();
  const recreated = await agent.run(['refine', 'create', '--json']);
  assert.equal(recreated.code, 0, `失败记录之后应能重新创建完善任务：${recreated.err}`);
  const nextAgain = await agent.run(['refine', 'next', '--by', 'refine-second', '--json']);
  assert.equal(nextAgain.code, 0, `再次领取应成功：${nextAgain.err}`);
  const run = JSON.parse(nextAgain.out);
  assert.equal(run.itemDir, first.itemDir, '再次领取应复用被中断那一轮的条目工作区');
  assert.match(fs.readFileSync(`${run.itemDir}/test-cases.md`, 'utf8'), /testUnverifiedCase/, '前置：中断那一轮写入的登记应留在工作区');
  fs.appendFileSync(`${run.itemDir}/README.md`, '\n续接后补齐说明。\n');
  const done = await agent.run(['refine', 'done', run.runId, '--summary', '续接并补齐说明', '--json']);

  // 预期 1：旧格式记录不改变续接基准——沿用被中断那一轮的清单，未核验的登记仍算本轮新增。
  assert.equal(done.code, 0, `中断轮次写入的红灯用例应能通过核验：${done.err}`);
  assert.deepEqual(f_run(run.runId).existingCaseRefs, [f_refBody(f_IMPLEMENTED_CASE.name)], '应沿用被中断那一轮领取时的清单');
  const executions = f_executions();
  assert.equal(executions.length, 1, '中断那一轮写入、尚未核验的红灯用例应真实执行一次');
  assert.ok(executions[0].args.some(arg => arg.includes(f_UNVERIFIED_CASE.title)), '执行范围必须含中断那一轮新增但尚未核验的用例');
  assert.ok(executions[0].args.every(arg => !arg.includes(f_IMPLEMENTED_CASE.title)), '执行范围应排除更早领取时就有的已实现用例');

  // 预期 2：回执完成并自动转入计划（独立落盘事实）。
  assert.equal(f_run(run.runId).phase, 'done', '核验通过后运行才记完成');
  assert.equal(JSON.parse(f_statusText()).status, 'planned', '开启自动计划时有效回执应转入 planned');
});

/**
 * 场景：SC-04 回退之后本轮新登记的绿用例仍被拒绝。
 * 输入：【Git】已接受条目，用例文档登记着一个已实现用例，账本里只有一条没有清单字段的失败记录；【命令】创建、领取，登记一个用例（测试运行器回答通过）并交回执。
 * 预期：回执非零退出并指出该用例为绿灯；运行不记完成；条目仍是已接受；不转入计划。
 * 单号：BUG-20261128-008。
 */
test('SC-04 回退之后本轮新登记的绿用例仍被拒绝', async function testNewGreenRegistrationStillRejectedAfterFallback(t) {
  // 输入：EXPECT-02，本轮新登记的用例由测试运行器回答通过。
  const agent = f_world(t, { tests: [f_IMPLEMENTED_CASE], refs: f_ref(f_IMPLEMENTED_CASE.name) });
  const legacyRunId = 'run-20261128-0330-0001';
  fs.mkdirSync(path.dirname(f_runFile(legacyRunId)), { recursive: true });
  fs.writeFileSync(f_runFile(legacyRunId), JSON.stringify({
    version: 1, runId: legacyRunId, batchId: 'RFB-20261128-102', itemId: f_ID, owner: 'refine-old', mode: 'subagent', phase: 'failed',
    createdAt: '2026-11-28T03:30:00.000Z', finishedAt: '2026-11-28T03:30:30.000Z', reason: '回执核验未通过', attempts: [],
  }, null, 2));
  fs.writeFileSync(`${f_ROOT}/.green-followup`, '');
  const run = await f_reclaimWithFollowup(agent, 'refine-test');
  assert.deepEqual(f_run(run.runId).existingCaseRefs, [f_refBody(f_IMPLEMENTED_CASE.name)], '回退后的已有清单应等于领取时文档里的登记');
  const done = await agent.run(['refine', 'done', run.runId, '--summary', '登记了一个绿用例', '--json']);

  // 预期 1：回执被拒并定位到本轮新登记的用例名称。
  assert.notEqual(done.code, 0, '本轮新登记的绿用例应被拒绝');
  const rejection = `${done.err}${done.out}`;
  assert.match(rejection, /绿灯/, `拒绝原因应说明是绿灯：${rejection}`);
  assert.ok(rejection.includes(`「${f_FOLLOWUP_CASE.title}」`), `拒绝原因应点出本轮新登记的用例名称：${rejection}`);

  // 预期 2：运行不记完成，条目保持已接受。
  assert.notEqual(f_run(run.runId).phase, 'done', '被拒绝的回执不得把运行记完成');
  assert.equal(JSON.parse(f_statusText()).status, 'accepted', '被拒绝的回执不得把条目转入计划');
});
