// REQ-20261214-016 开发启动（atb claim）先把看板条目文档提交到 dev 再准备独立工作区的命令行黑盒用例：
// 首认先落盘再建工作区（SC-1）、已有工作区复用时最新文档经同步进入且已有成果保留（SC-2）、
// 文档提交失败停止认领并保留现场可重试（SC-3）、续认同样先落盘（SC-4）；文档无差异不产生空提交
// 为护栏用例（不登记）。atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的 bin 声明），
// Git 走内存 Git（支持 worktree），项目数据只落 lite 内存卷；被测项目用不含 litenvi 的最小清单，
// 说明落盘行为与依赖无关。工作区路径一律取自产品接口（atb show --json 的 worktree 字段）。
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
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-claim-docs-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
// 本文件随条目工作区检出时，依赖经工作区上一级的 node_modules 链接解析（生产装配即在该处建链接）：
// 把检出位置的上一级一并划为真实区，lite npm 的依赖准备检查才能沿真实链接读到依赖；主仓检出时
// 该目录是仓库所在目录，划为真实区同样无害（夹具数据都在临时目录）。
const f_HOST_ROOT = path.dirname(f_REPOSITORY);
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261201-099';
const f_OTHER_ID = 'REQ-20261201-098';
const f_ITEM_REL = `agent-team-board/data/requirements/${f_ID}`;
const f_OTHER_REL = `agent-team-board/data/requirements/${f_OTHER_ID}`;
const f_DOC = `${f_ROOT}/${f_ITEM_REL}`;
const f_UNRELATED = 'notes-unrelated.txt';
const f_TITLE = '开发启动前先把条目文档提交到 dev';
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 基线版本（已入库）：人工「移入计划」落盘闸提交过的文档形态。
const f_TEMPLATE_README = `# ${f_ID} ${f_TITLE}\n\n## 背景\n\n模板稿：说明开发工作区的起点来自 dev。\n`;
const f_TEMPLATE_DESIGN = `# 设计 — ${f_ID}\n\n模板稿：方案待开发阶段补充。\n`;
// 看板最新稿（未提交）：条目移入计划后人工继续修订、未提交的文档形态。
const f_DRAFT_README = `# ${f_ID} ${f_TITLE}\n\n## 背景\n\n登记稿：开发启动前应先提交看板里的最新文档。\n`;
const f_DRAFT_DESIGN = `# 设计 — ${f_ID}\n\n登记稿：设计在启动前修订过且未提交。\n`;
// 上一轮分析留在工作区里的成果（已提交到工作分支）：已停放分析工作区的形态。
const f_ANALYSIS_CASES = `# 测试用例 — ${f_ID}\n\n## 用例统计\n\n分析稿：上一轮分析登记的用例说明。\n`;

// 私有：读条目状态（独立于命令回显的落盘事实）。
function f_state() {
  return JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, 'utf8'));
}

// 私有：在某个目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：在指定 Git 工作目录（看板目录或工作区）里执行 Git 命令，返回原始结果。
function f_gitAt(cwd, argv) {
  return child.spawnSync('git', argv, { cwd, encoding: 'utf8' });
}

// 私有：某个 Git 工作目录的 HEAD 提交。
function f_headAt(cwd) {
  return f_gitAt(cwd, ['rev-parse', 'HEAD']).stdout.trim();
}

// 私有：dev 上主题带该单号的文档提交（主题以 doc: 开头），按时间升序。
function f_docCommitsOf(git) {
  return git.i_log().filter((commit) => commit.subject.startsWith('doc:') && commit.subject.includes(f_ID));
}

// 私有：主工作区里条目目录的未提交状态原文（空串表示已全部入库）。
function f_dirtyOfItem(git, rel = f_ITEM_REL) {
  return git.i_run(['status', '--porcelain', '-uall', '--', rel]).stdout.trim();
}

// 私有：条目工作区的确定路径（目录名即条目编号，位于看板目录的存放根下；装配已停放工作区时用）。
function f_worktreePathOf() {
  return path.join(path.dirname(f_ROOT), `${path.basename(f_ROOT)}-worktrees`, f_ID);
}

// 私有：读条目详情里的工作区信息（atb show --json 的 worktree 字段；没有工作区时为 null）。
async function f_worktreeOf(agent) {
  return (await agent.json(['show', f_ID])).worktree;
}

// 私有：装配独立项目并返回 Agent 与 Git 观测句柄。draft 为 true 时人工在看板条目目录补写登记稿
// 且不提交（另留一份条目目录外的无关改动与另一条目的未提交文档）；reuse 为 true 时先装配一个
// 已停放的分析工作区（工作分支含已提交的分析稿、书签分支与工作区记录齐备）。
function f_world(t, { draft = true, reuse = false } = {}) {
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT, f_HOST_ROOT] });
  child.t_mock();
  t_installOs();
  t_installGit();
  t.after(() => { mgr.command('git').t_onRun(null); child.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/workspaces', 'runtime/tasks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  // 最小样例清单：bin 声明 atb 命令；不含 litenvi 依赖，说明落盘行为与依赖无关。
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  f_write(f_ROOT, 'node_modules/.keep', '');
  f_write(f_DOC, 'README.md', f_TEMPLATE_README);
  f_write(f_DOC, 'design.md', f_TEMPLATE_DESIGN);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({
    id: f_ID, type: 'requirement', title: f_TITLE, status: 'planned', parent: null, owner: null,
    createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [],
  }));
  const git = i_gitFace(f_ROOT);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  if (reuse) {
    // 上一轮分析留下的已停放工作区：工作分支含已提交的分析稿，书签分支与工作区记录齐备，
    // 与「分析完成停放待开发」的真实形态一致（工作区路径取确定路径约定）。
    const wtPath = f_worktreePathOf();
    const devTip = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
    git.i_run(['branch', `atb/${f_ID}`, devTip]);
    git.i_run(['worktree', 'add', wtPath, `atb/${f_ID}`]);
    f_write(wtPath, `${f_ITEM_REL}/test-cases.md`, f_ANALYSIS_CASES);
    f_gitAt(wtPath, ['add', '--', `${f_ITEM_REL}/test-cases.md`]);
    const committed = f_gitAt(wtPath, ['commit', '-m', `doc: ${f_TITLE} 分析稿 ${f_ID}`]);
    assert.equal(committed.status, 0, `装配分析稿提交应成功：${committed.stderr || committed.stdout}`);
    const wtHead = f_headAt(wtPath);
    git.i_run(['branch', `atb/parked/${f_ID}`, wtHead]);
    fs.writeFileSync(`${f_BOARD}/runtime/workspaces/${f_ID}.json`, JSON.stringify({
      version: 1, itemId: f_ID, path: wtPath, branch: `atb/${f_ID}`, bookmark: `atb/parked/${f_ID}`,
      bookmarkCommit: wtHead, state: 'parked', reason: '分析完成停放', targetBranch: 'dev',
      baseCommit: devTip, createdAt: '2026-12-01T00:00:00.000Z',
    }));
  }
  if (draft) {
    fs.writeFileSync(`${f_DOC}/README.md`, f_DRAFT_README);
    fs.writeFileSync(`${f_DOC}/design.md`, f_DRAFT_DESIGN);
    fs.writeFileSync(`${f_ROOT}/${f_UNRELATED}`, '另一条目未提交的内容\n');
    // 另一条目的未提交文档必须写在基线提交之后：它要的就是「认领前未提交」这个前置事实，
    // 写在基线前会随基线入库、断言「认领后仍未提交」永不可满足（夹具缺陷交回分析修订）。
    f_write(f_ROOT, `${f_OTHER_REL}/notes.md`, `# ${f_OTHER_ID} 另一条目\n\n另一条目的未提交文档。\n`);
  }
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git };
}

// 私有：让主工作区里下一次 Git 提交返回给定错误，模拟条目文档提交被 Git 拒绝。
function f_failCommit(t, stderr) {
  t.after(() => mgr.command('git').t_onRun(null));
  mgr.command('git').t_onRun((call) => (call.options.cwd === f_ROOT && call.argv[0] === 'commit' ? { status: 1, stdout: '', stderr } : undefined));
}

/**
 * 场景：SC-1 开发启动（首认）先把看板条目文档提交到 dev，再创建工作区。
 * 输入：【Git】dev 基线里是模板稿；【文件】人工补写的登记稿（README.md、design.md）未提交，
 * 条目目录外另有一份无关改动，另有一条目的未提交文档；【命令】atb claim。
 * 预期：dev 上出现主题带单号的 doc 提交且只含本条目目录内的两份文档；无关改动与另一条目的
 * 文档不被卷入；工作区起点是该提交，工作区里的条目文档就是登记稿；条目进入开发中。
 * 单号：REQ-20261214-016。
 */
test('SC-1 首认先把条目文档提交到 dev 再创建工作区', async function testClaimCommitsItemDocsBeforeCreatingWorktree(t) {
  const { agent, git } = f_world(t);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  assert.notEqual(f_dirtyOfItem(git), '', '前置：登记稿在认领前是未提交状态');
  const claim = await agent.run(['claim', f_ID, '--by', 'w1']);
  assert.equal(claim.code, 0, `认领应成功：${claim.err || claim.out}`);
  // 预期 1：登记稿以带单号的 doc 提交入库，只收本条目目录内的两份文档
  const docs = f_docCommitsOf(git);
  assert.equal(docs.length, 1, '认领时应恰好产生一份条目文档提交');
  assert.deepEqual(docs[0].paths.map((p) => p.replace(`${f_ITEM_REL}/`, '')).sort(), ['README.md', 'design.md'], '文档提交应只包含本条目目录内的两份文档');
  assert.equal(git.i_run(['show', `${docs[0].hash}:${f_ITEM_REL}/README.md`]).stdout, f_DRAFT_README, '入库的 README 应是看板登记稿原文');
  assert.equal(git.i_run(['show', `${docs[0].hash}:${f_ITEM_REL}/design.md`]).stdout, f_DRAFT_DESIGN, '入库的设计应与看板登记稿逐字相同');
  // 预期 2：主工作区条目目录干净；目录外的无关改动与另一条目的文档不被卷入
  assert.equal(f_dirtyOfItem(git), '', '认领后主工作区的条目目录不应再有未提交文档');
  assert.equal(git.i_isCommitted(f_UNRELATED), false, '条目目录外的无关改动不得被卷入文档提交');
  assert.notEqual(f_dirtyOfItem(git, f_OTHER_REL), '', '另一条目的未提交文档不得被卷入本单提交');
  // 预期 3：工作区基于登记稿提交创建，工作区里就是登记稿
  const worktree = await f_worktreeOf(agent);
  assert.equal(typeof worktree?.path, 'string', '认领应创建工作区并在详情给出路径');
  assert.notEqual(docs[0].hash, devBefore, '登记稿提交应是在基线之后的新提交');
  assert.equal(f_headAt(worktree.path), docs[0].hash, '工作区起点应是登记稿提交（先提交、再创建工作区）');
  assert.equal(fs.readFileSync(path.join(worktree.path, f_ITEM_REL, 'README.md'), 'utf8'), f_DRAFT_README, '工作区里的条目文档应以登记稿为起点');
  // 预期 4：条目进入开发中
  assert.equal(f_state().status, 'in-progress', '认领成功后条目应进入开发中');
});

/**
 * 场景：SC-2 已有工作区复用时，最新文档经同步进入且已有成果保留。
 * 输入：【Git】dev 基线里是模板稿；【文件】上一轮分析留下的已停放工作区（工作分支含已提交的
 * 分析稿 test-cases.md），看板条目目录人工补写的登记稿未提交；【命令】atb claim。
 * 预期：dev 上出现带单号的 doc 提交；认领复用同一工作区，工作区里已有分析稿保留，README 与
 * 设计经现有同步机制更新为登记稿；条目进入开发中。
 * 单号：REQ-20261214-016。
 */
test('SC-2 复用工作区时同步最新文档并保留已有成果', async function testClaimReuseKeepsWorkAndSyncsLatestDocs(t) {
  const { agent, git } = f_world(t, { reuse: true });
  const wtPath = f_worktreePathOf();
  assert.equal(fs.readFileSync(path.join(wtPath, f_ITEM_REL, 'README.md'), 'utf8'), f_TEMPLATE_README, '前置：已有工作区还是模板稿');
  assert.notEqual(f_dirtyOfItem(git), '', '前置：看板条目目录有未提交的登记稿');
  const claim = await agent.run(['claim', f_ID, '--by', 'w1']);
  assert.equal(claim.code, 0, `认领应成功：${claim.err || claim.out}`);
  // 预期 1：登记稿先提交入库
  const docs = f_docCommitsOf(git);
  assert.equal(docs.length, 1, '认领时应恰好产生一份条目文档提交');
  // 预期 2：复用同一工作区，已有分析成果保留
  assert.equal(fs.existsSync(wtPath), true, '已有工作区应被复用而不是重建');
  assert.equal(fs.readFileSync(path.join(wtPath, f_ITEM_REL, 'test-cases.md'), 'utf8'), f_ANALYSIS_CASES, '工作区里已有的分析成果应保留');
  // 预期 3：最新文档经现有同步机制进入工作区
  assert.equal(fs.readFileSync(path.join(wtPath, f_ITEM_REL, 'README.md'), 'utf8'), f_DRAFT_README, '工作区里的 README 应同步为看板登记稿');
  assert.equal(fs.readFileSync(path.join(wtPath, f_ITEM_REL, 'design.md'), 'utf8'), f_DRAFT_DESIGN, '工作区里的设计应同步为看板登记稿');
  // 预期 4：条目进入开发中
  assert.equal(f_state().status, 'in-progress', '认领成功后条目应进入开发中');
});

/**
 * 场景：SC-3 文档提交失败时停止认领，明确提示原因并保留现场，可重试。
 * 输入：【Git】dev 基线里是模板稿；【文件】登记稿未提交；【命令】首次 atb claim 时 Git 提交
 * 被拒绝，撤销故障后重新认领。
 * 预期：首次认领非零退出并显示具体的 Git 错误；条目保持已计划，登记稿原样保留，不创建工作区；
 * 解除故障后重新认领成功，文档提交恰好一份，条目进入开发中。
 * 单号：REQ-20261214-016。
 */
test('SC-3 文档提交失败停止认领并保留现场可重试', async function testClaimStopsWhenDocCommitFails(t) {
  const { agent, git } = f_world(t);
  // 输入：条目文档的 Git 提交被拒绝
  f_failCommit(t, 'fixture commit denied');
  const failed = await agent.run(['claim', f_ID, '--by', 'w1']);
  mgr.command('git').t_onRun(null);
  // 预期 1：认领失败并带出具体的 Git 错误
  assert.notEqual(failed.code, 0, '条目文档提交失败时认领不得报成功');
  assert.match(failed.out + failed.err, /fixture commit denied/, '失败输出应显示具体的 Git 错误');
  // 预期 2：条目保持已计划，登记稿原样保留，不留文档提交
  assert.equal(f_state().status, 'planned', '提交失败时条目应保持已计划');
  assert.equal(f_docCommitsOf(git).length, 0, '提交失败不得留下条目文档提交');
  assert.equal(fs.readFileSync(`${f_DOC}/README.md`, 'utf8'), f_DRAFT_README, '看板目录里的待提交文档应原样保留');
  // 预期 3：不创建工作区
  const worktree = await f_worktreeOf(agent);
  assert.equal(worktree, null, '文档提交失败时不得创建工作区');
  // 输入：故障解除后重新认领
  const retry = await agent.run(['claim', f_ID, '--by', 'w2']);
  // 预期 4：重试成功——落盘、建工作区、进入开发中
  assert.equal(retry.code, 0, `故障解除后重新认领应成功：${retry.err || retry.out}`);
  assert.equal(f_docCommitsOf(git).length, 1, '重试应补上条目文档提交且恰好一份');
  assert.equal(f_state().status, 'in-progress', '重试成功后条目应进入开发中');
});

/**
 * 场景：SC-4 续认（同 owner 再次认领）同样先把看板条目文档提交到 dev。
 * 输入：【Git】dev 基线里是模板稿、条目目录无差异；【命令】atb claim 首认（不产生文档提交），
 * 人工在看板条目目录补写登记稿且不提交，同 owner 再次 atb claim 续认。
 * 预期：续认时 dev 上出现带单号的 doc 提交，工作区经同步拿到登记稿，条目保持开发中。
 * 单号：REQ-20261214-016。
 */
test('SC-4 续认同样先把条目文档提交到 dev', async function testClaimReentryAlsoCommitsPendingDocs(t) {
  const { agent, git } = f_world(t, { draft: false });
  const claim = await agent.run(['claim', f_ID, '--by', 'w1']);
  assert.equal(claim.code, 0, `首认应成功：${claim.err || claim.out}`);
  assert.equal(f_docCommitsOf(git).length, 0, '前置：首认时条目目录无差异，没有文档提交');
  const worktree = await f_worktreeOf(agent);
  assert.equal(typeof worktree?.path, 'string', '前置：首认应创建工作区');
  // 输入：首认后人工在看板条目目录补写登记稿且不提交，同 owner 续认
  fs.writeFileSync(`${f_DOC}/README.md`, f_DRAFT_README);
  fs.writeFileSync(`${f_DOC}/design.md`, f_DRAFT_DESIGN);
  assert.notEqual(f_dirtyOfItem(git), '', '前置：续认前登记稿是未提交状态');
  const reentry = await agent.run(['claim', f_ID, '--by', 'w1']);
  assert.equal(reentry.code, 0, `续认应成功：${reentry.err || reentry.out}`);
  // 预期 1：续认时登记稿先提交入库
  const docs = f_docCommitsOf(git);
  assert.equal(docs.length, 1, '续认时应恰好产生一份条目文档提交');
  assert.equal(git.i_run(['show', `${docs[0].hash}:${f_ITEM_REL}/README.md`]).stdout, f_DRAFT_README, '入库的 README 应是看板登记稿原文');
  // 预期 2：工作区经同步拿到登记稿
  assert.equal(fs.readFileSync(path.join(worktree.path, f_ITEM_REL, 'README.md'), 'utf8'), f_DRAFT_README, '工作区里的 README 应同步为看板登记稿');
  // 预期 3：条目保持开发中
  assert.equal(f_state().status, 'in-progress', '续认后条目应保持开发中');
});

/**
 * 场景：护栏——条目文档无差异时认领不产生空提交、照常启动。
 * 输入：【Git】登记稿已随基线入库，条目目录无差异；【命令】atb claim。
 * 预期：dev 没有新提交，认领照常创建工作区并进入开发中（护栏用例，不登记红灯）。
 * 单号：REQ-20261214-016。
 */
test('护栏：文档无差异时认领不产生空提交', async function testClaimSkipsCommitWhenDocsClean(t) {
  const { agent, git } = f_world(t, { draft: false });
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const claim = await agent.run(['claim', f_ID, '--by', 'w1']);
  assert.equal(claim.code, 0, `认领应成功：${claim.err || claim.out}`);
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '条目目录无差异时认领不得向 dev 提交');
  const worktree = await f_worktreeOf(agent);
  assert.equal(typeof worktree?.path, 'string', '认领应照常创建工作区');
  assert.equal(f_headAt(worktree.path), devBefore, '工作区起点应是 dev 最新提交');
  assert.equal(f_state().status, 'in-progress', '认领成功后条目应进入开发中');
});
