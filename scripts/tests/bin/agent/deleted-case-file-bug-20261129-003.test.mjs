// BUG-20261129-003 登记用例所在文件被 dev 删除后，收口合回的命令行黑盒用例。atb 经 lite 虚拟 node 子进程
// 执行真实入口（package.json 的 bin 声明），Git 走内存 Git，「别的条目在 dev 上删除测试文件」用真实 Git
// 命令在内存仓库的 dev 上提交；项目数据只落 lite 内存卷。测试进程只在「子进程」这一环境边界打桩
// （关联用例一律返回通过的 TAP），登记用例的解析、Git 证据核对、拦截判定、原因与记录全部走生产逻辑。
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
import { i_createHumanTerminal, i_createMockAgent } from '../../lib/mock-agent.mjs';

// 私有：内存卷里的项目根（真盘临时目录只借一个路径，数据全部落卷，结束时清理）。
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-deleted-case-file-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'BUG-20261129-001';
const f_itemRel = `agent-team-board/data/bugs/${f_ID}`;
const f_DIR = 'scripts/tests/bin/agent';
// 私有：三条登记用例所在的文件。A 始终保留；B、C 用来模拟「被别的条目在 dev 上删除」。
const f_A = `${f_DIR}/kept.test.mjs`;
const f_B = `${f_DIR}/removed.test.mjs`;
const f_C = `${f_DIR}/removed-too.test.mjs`;
const f_IMPORTS = "import { test } from 'node:test';\n";
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：工作区记录文件（合回结果的状态与原因都登记在这里）。
const f_recordFile = () => `${f_BOARD}/runtime/workspaces/${f_ID}.json`;

function f_write(rel, text) {
  f_writeAt(path.join(f_ROOT, rel), text);
}

// 私有：按绝对路径写一个文件（工作区在看板目录之外，按产品接口返回的路径写入）。
function f_writeAt(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

// 私有：条目用例文档里的一条登记（code-ref-js 引用块）。
function f_ref(file, method) {
  return '```code-ref-js\n' + JSON.stringify({ path: file, method }) + '\n```\n';
}

// 私有：登记三条关联用例的用例文档。
function f_casesDoc(...refs) {
  return `# 测试用例 — ${f_ID}\n\n## 用例统计\n\n共 ${refs.length} 条。\n\n## 具体用例\n\n${refs.join('')}`;
}

// 私有：装配一个走独立工作区流程的项目：dev 上一笔基线提交（含 A、B、C 三个测试文件与登记了
// 三条用例的用例文档）、一条已计划条目。
function f_world(t) {
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  child.t_mock();
  t_installOs();
  t_installGit();
  t.after(() => { mgr.command('node').t_onRun(null); child.t_unmock(); fs.t_unmock(); });
  // 关联用例进程（环境边界）：一律返回通过的 TAP，本文件只验证「登记的文件还在不在」这一步的判定。
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun(call => {
    if (!call.argv.includes('--test')) return undefined;
    return { status: 0, stdout: 'TAP version 13\nok 1 - 示例用例\n', stderr: '' };
  });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  f_write('node_modules/.keep', '');
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  f_write(`${f_itemRel}/README.md`, `# ${f_ID} 示例缺陷\n\n## 问题现象\n\n这是一条用于验证收口判定的示例缺陷，说明文字足够长。\n`);
  f_write(`${f_itemRel}/design.md`, `# 设计 — ${f_ID}\n\n示例设计说明。\n`);
  f_write(`${f_itemRel}/test-cases.md`, f_casesDoc(f_ref(f_A, 'testKept'), f_ref(f_B, 'testRemoved'), f_ref(f_C, 'testRemovedToo')));
  for (const [file, method, name] of [[f_A, 'testKept', '保留用例'], [f_B, 'testRemoved', '被删用例'], [f_C, 'testRemovedToo', '第二个被删用例']]) {
    f_write(file, `${f_IMPORTS}test('${name}', function ${method}() {});\n`);
  }
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({
    id: f_ID, type: 'bug', title: '示例缺陷', status: 'planned', parent: null, owner: null,
    createdAt: '2026-11-29T00:00:00.000Z', updatedAt: '2026-11-29T00:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [],
  }));
  const gitFace = i_gitFace(f_ROOT);
  gitFace.i_run(['init', '-b', 'dev']);
  gitFace.i_run(['add', '-A', '--', '.']);
  gitFace.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git: gitFace };
}

// 私有：模拟「别的条目在 dev 上删除测试文件并提交」，返回这笔删除提交的完整提交号。
function f_deleteOnDev(git, file) {
  const removed = git.i_run(['rm', '--', file]);
  assert.equal(removed.status, 0, `夹具删除文件失败：${removed.stderr}`);
  const committed = git.i_run(['commit', '-m', 'test: 别的条目删除用例 BUG-20261129-009']);
  assert.equal(committed.status, 0, `夹具提交失败：${committed.stderr}`);
  return git.i_run(['rev-parse', 'HEAD']).stdout.trim();
}

// 私有：公开详情返回的工作区路径。
async function f_path(agent) {
  return (await agent.json(['show', f_ID])).worktree?.path;
}

// 私有：按 BUG-20261129-003 的复现步骤走到「重新认领」——第一次认领、退回已计划、在 dev 上删除
// 指定文件并提交、重新认领。返回工作区路径与每笔删除提交号。
async function f_requeueAfterDevDeletion(agent, git, files) {
  await agent.call(['claim', f_ID, '--by', 'w1']);
  await i_createHumanTerminal({ projectRoot: f_ROOT }).call(['status', f_ID, 'planned']);
  const deletions = new Map(files.map(file => [file, f_deleteOnDev(git, file)]));
  await agent.call(['claim', f_ID, '--by', 'w1']);
  // devTip：删除提交之后、上报之前的 dev 最新提交（本用例的「操作前基线」）。
  const devTip = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  return { worktree: await f_path(agent), deletions, devTip };
}

// 私有：执行上报并读取工作区记录。
async function f_report(agent) {
  const reported = await agent.run(['report', f_ID, '--summary', '开发自测通过', '--by', 'w1']);
  return { reported, record: JSON.parse(fs.readFileSync(f_recordFile(), 'utf8')) };
}

/**
 * 场景：SC-01 别的条目在 dev 上删掉了本单登记过的一条用例所在文件，重新认领后上报。
 * 输入：【命令】认领、退回已计划；【Git】别的条目在 dev 上 git rm B 并提交；【命令】重新认领、atb report。
 * 预期：仍然不合回（dev 不前进、工作区保留并记为合回失败），但原因说清是哪个文件、哪条登记、
 *        因哪笔提交删除，并提示执行 atb return-analysis <单号>；不再是笼统的「无法运行关联用例」；
 *        上报本身仍完成（条目进入待测试），命令回显带出同一指引。
 * 单号：BUG-20261129-003。
 */
test('SC-01 登记文件被 dev 删除时拦下合回并给出交回分析的指引', async function testDeletedOnDevBlocksMergeWithGuidance(t) {
  const { agent, git } = f_world(t);
  const { worktree, deletions, devTip: before } = await f_requeueAfterDevDeletion(agent, git, [f_B]);
  assert.equal(fs.existsSync(`${worktree}/${f_B}`), false, '输入前置：重新认领后工作区里应已没有 B');
  assert.equal(fs.existsSync(`${worktree}/${f_A}`), true, '输入前置：仍在 dev 上的 A 应还在工作区里');
  const { reported, record } = await f_report(agent);
  const reason = String(record.reason);
  const full = String(record.errorFull ?? '');

  // 预期 1：判定仍是拦截——dev 不前进，工作区原样保留并记为合回失败。
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), before, '登记文件被 dev 删除时不得合回，dev 不应前进');
  assert.equal(record.state, 'merge-failed', `工作区应记为合回失败，实际：${record.state}`);
  assert.equal(fs.existsSync(worktree), true, '工作区应保留，等人工交回分析');
  // 预期 2：原因点名被删文件、登记的方法与删除提交。
  assert.ok(reason.includes(f_B), `原因应写出被删除的文件路径，实际：${reason}`);
  assert.ok(reason.includes('testRemoved'), `原因应写出该文件里登记的方法，实际：${reason}`);
  assert.ok(reason.includes(deletions.get(f_B).slice(0, 7)), `原因应给出删除该文件的提交号（至少前 7 位），实际：${reason}`);
  // 预期 3：原因给出下一步——执行 atb return-analysis <单号>；不再是笼统的「无法运行关联用例」。
  assert.ok(reason.includes(`atb return-analysis ${f_ID}`), `原因应提示交回分析的命令，实际：${reason}`);
  assert.doesNotMatch(reason, /无法运行关联用例/, `被 dev 删除不应再报成笼统的无法运行关联用例，实际：${reason}`);
  assert.ok([...reason].length <= 200, `短原因不得超过 200 字，实际 ${[...reason].length} 字`);
  // 预期 4：完整原因保留同样的文件、方法与提交号。
  for (const piece of [f_B, 'testRemoved', deletions.get(f_B).slice(0, 7), `atb return-analysis ${f_ID}`]) {
    assert.ok(full.includes(piece), `完整原因应包含「${piece}」，实际：${full}`);
  }
  // 预期 5：上报本身不受影响——命令成功、条目进入待测试，回显带出同一指引。
  assert.equal(reported.code, 0, `上报本身应成功，实际输出：${reported.out}${reported.err}`);
  assert.equal(typeof JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, 'utf8')).agentCompletedAt, 'string', '上报完成后条目应进入待测试');
  assert.ok(reported.out.includes(`atb return-analysis ${f_ID}`), `命令回显应带出交回分析的指引，实际：${reported.out}${reported.err}`);
});

/**
 * 场景：SC-02 两个登记文件分别被别的条目在 dev 上删除（两笔提交），重新认领后上报。
 * 输入：【命令】认领、退回已计划；【Git】别的条目在 dev 上先后 git rm B、git rm C 并各提交一笔；
 *        【命令】重新认领、atb report。
 * 预期：仍然不合回；短原因不超过 200 字，按登记顺序先列出 B 的路径、方法与删除提交，放不下的写明
 *        「另 N 条」；完整原因把 B、C 两者的路径、方法和各自的删除提交号都列全。
 * 单号：BUG-20261129-003。
 */
test('SC-02 多个登记文件被 dev 删除时短原因列得下的逐条列出、完整原因列全', async function testMultipleDeletedFilesListedInFullReason(t) {
  const { agent, git } = f_world(t);
  const { deletions, devTip: before } = await f_requeueAfterDevDeletion(agent, git, [f_B, f_C]);
  assert.notEqual(deletions.get(f_B), deletions.get(f_C), '输入前置：两个文件应由两笔不同提交删除');
  const { record } = await f_report(agent);
  const reason = String(record.reason);
  const full = String(record.errorFull ?? '');

  // 预期 1：仍然拦截，dev 不前进。
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), before, '多个登记文件被删除时同样不得合回');
  assert.equal(record.state, 'merge-failed', `工作区应记为合回失败，实际：${record.state}`);
  // 预期 2：短原因不超过 200 字，第一条按登记顺序列出；没列到的写明还有几条。
  assert.ok([...reason].length <= 200, `短原因不得超过 200 字，实际 ${[...reason].length} 字`);
  assert.ok(reason.includes(f_B) && reason.includes('testRemoved') && reason.includes(deletions.get(f_B).slice(0, 7)), `短原因应先列出第一条被删登记（B 的路径、方法、删除提交），实际：${reason}`);
  const listsC = reason.includes(f_C) && reason.includes(deletions.get(f_C).slice(0, 7));
  assert.ok(listsC || /另 ?1 ?条/.test(reason), `短原因放不下 C 时应写明「另 1 条」，实际：${reason}`);
  assert.ok(reason.includes(`atb return-analysis ${f_ID}`), `短原因应保留交回分析的指引，实际：${reason}`);
  // 预期 3：完整原因把两条被删登记都列全，各自对应自己的删除提交。
  for (const file of [f_B, f_C]) {
    assert.ok(full.includes(file) && full.includes(deletions.get(file).slice(0, 7)), `完整原因应列出 ${file} 与它的删除提交，实际：${full}`);
  }
  assert.ok(full.includes('testRemoved') && full.includes('testRemovedToo'), `完整原因应列出两个登记的方法，实际：${full}`);
  assert.ok(!full.includes('testKept'), `仍在 dev 上的登记不应被列成被删，实际：${full}`);
});

// ---------- 以下为护栏用例（现有行为不变，不登记进条目用例） ----------

/**
 * 场景：护栏——登记文件在 dev 上仍然存在，只是本单自己在工作区里删掉了它。
 * 输入：【命令】认领后在工作区删除 B（未提交）；【命令】atb report。
 * 预期：沿用现有行为——上报在更早的「用例保护检查」就被拦下（已确认用例被删除），不进入合回；
 *        反馈里不出现交回分析本单的指引；dev 不前进，工作区仍是认领时的活动状态。
 * 单号：BUG-20261129-003。
 */
test('护栏 本单自己删掉登记文件时沿用现有的用例保护拦截', async function testGuardSelfDeletedFileKeepsPlainError(t) {
  const { agent, git } = f_world(t);
  const before = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = await f_path(agent);
  fs.rmSync(`${worktree}/${f_B}`);
  const { reported, record } = await f_report(agent);
  const feedback = reported.out + reported.err;

  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), before, '本单自己删除登记文件时不得合回');
  assert.notEqual(reported.code, 0, '本单自己删除已确认用例应被拦下上报');
  assert.match(feedback, /用例保护检查未通过/, `应沿用现有的用例保护拦截，实际：${feedback}`);
  assert.match(feedback, /已删除的用例/, `反馈应指出是本单删除了用例，实际：${feedback}`);
  assert.doesNotMatch(feedback, /atb return-analysis/, `本单自己删除的文件不应得到本单的交回分析指引，实际：${feedback}`);
  assert.equal(record.state, 'active', `未进入合回，工作区应仍是活动状态，实际：${record.state}`);
});

/**
 * 场景：护栏——登记的路径在 dev 上从来没有存在过（路径写错）。
 * 输入：【命令】认领后在工作区的用例文档里追加一条指向不存在文件的登记；【命令】atb report。
 * 预期：沿用现有报错「未找到文件」，不给交回分析的指引；dev 不前进。
 * 单号：BUG-20261129-003。
 */
test('护栏 登记路径在 dev 历史上从未存在时沿用现有报错', async function testGuardNeverExistedPathKeepsPlainError(t) {
  const { agent, git } = f_world(t);
  const before = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = await f_path(agent);
  f_writeAt(`${worktree}/${f_itemRel}/test-cases.md`, f_casesDoc(f_ref(f_A, 'testKept'), f_ref(`${f_DIR}/typo.test.mjs`, 'testTypo')));
  const { record } = await f_report(agent);
  const reason = String(record.reason);

  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), before, '登记路径不存在时不得合回');
  assert.ok(reason.startsWith(`合回失败：无法运行关联用例 ${f_DIR}/typo.test.mjs / testTypo：未找到文件`), `应沿用现有的未找到文件报错，实际：${reason}`);
  assert.doesNotMatch(reason, /return-analysis/, `路径写错不应得到交回分析的指引，实际：${reason}`);
});

/**
 * 场景：护栏——登记文件还在，只是登记的方法名在文件里找不到（方法被改名）。
 * 输入：【命令】认领后在工作区的用例文档里追加一条登记 A / testRenamed（A 里没有这个方法）；
 *        【命令】atb report。
 * 预期：沿用现有报错「未找到方法」，不给交回分析的指引；dev 不前进。
 * 单号：BUG-20261129-003。
 */
test('护栏 登记方法被改名时沿用现有报错', async function testGuardRenamedMethodKeepsPlainError(t) {
  const { agent, git } = f_world(t);
  const before = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = await f_path(agent);
  f_writeAt(`${worktree}/${f_itemRel}/test-cases.md`, f_casesDoc(f_ref(f_A, 'testKept'), f_ref(f_A, 'testRenamed')));
  const { record } = await f_report(agent);
  const reason = String(record.reason);

  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), before, '登记方法找不到时不得合回');
  assert.ok(reason.startsWith(`合回失败：无法运行关联用例 ${f_A} / testRenamed：未找到方法`), `应沿用现有的未找到方法报错，实际：${reason}`);
  assert.doesNotMatch(reason, /return-analysis/, `方法改名不应得到交回分析的指引，实际：${reason}`);
});
