// BUG-20261129-004 完善完成后自动转入计划时的条目文档落盘：领取分析先把登记稿提交到 dev 再创建工作区、
// 自动转入计划复用人工移入计划的提交检查、提交失败保持已接受并可用原运行重试、开发收口合回不再因
// 登记稿与分析稿冲突而挂起。atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的 bin 声明），
// Git 走内存 Git（支持 worktree），项目数据只落 lite 内存卷；外部 Node 测试运行器与 ESLint 命令在命令边界承接。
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
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-autoplan-doc-commit-')));
const f_ROOT = path.join(f_TEMP, 'project');
// Node 的真实依赖解析同时服务内存项目和与其同级的条目工作区。
fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP, 'node_modules'), 'dir');
after(() => { fs.t_unmock(); fs.rmSync(f_TEMP, { recursive: true, force: true }); });
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'BUG-20261008-001';
const f_ITEM_REL = `agent-team-board/data/bugs/${f_ID}`;
const f_DOC = `${f_ROOT}/${f_ITEM_REL}`;
const f_STATUS = `${f_BOARD}/runtime/status/${f_ID}.json`;
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_FILE = 'scripts/tests/bin/tasks/sample-bug-20261008-001.test.mjs';
const f_UNRELATED = 'notes-unrelated.txt';
const f_ANALYSIS_MARK = '分析阶段改写的预期行为';
const f_TITLE = '自动转入计划时登记稿未入库';

// 条目目录的模板稿（登记时系统自动提交的版本）与人工登记稿（登记后补写、未提交）。
const f_TEMPLATE_README = `# ${f_ID} ${f_TITLE}\n\n## 问题现象\n\n待补充\n\n## 复现步骤\n\n待补充\n\n## 预期行为\n\n待补充\n`;
const f_TEMPLATE_DESIGN = `# 设计 — ${f_ID}\n\n## 根因分析\n\n待补充\n`;
const f_DRAFT_README = `# ${f_ID} ${f_TITLE}\n\n## 问题现象\n\n登记稿：自动转入计划后，看板目录里的条目文档仍是未提交状态。\n\n## 复现步骤\n\n登记稿：登记条目后补写文档，不提交，再走一轮完善。\n\n## 预期行为\n\n登记稿：登记稿应先入库。\n`;
const f_DRAFT_DESIGN = `# 设计 — ${f_ID}\n\n## 根因分析\n\n登记稿：自动转入计划绕过了人工路径的提交。\n`;
// 分析稿：在工作区里改写模板稿与登记稿都改过的同一段（预期行为 / 根因分析）。
const f_ANALYSIS_README = `# ${f_ID} ${f_TITLE}\n\n## 问题现象\n\n登记稿：自动转入计划后，看板目录里的条目文档仍是未提交状态。\n\n## 复现步骤\n\n登记稿：登记条目后补写文档，不提交，再走一轮完善。\n\n## 预期行为\n\n${f_ANALYSIS_MARK}：先提交登记稿再创建工作区，自动转入计划前检查文档已入库。\n`;
const f_ANALYSIS_DESIGN = `# 设计 — ${f_ID}\n\n## 根因分析\n\n分析阶段改写的根因：领取时提交登记稿，自动转入计划复用人工路径。\n`;
const f_CASES = `# 测试用例 — ${f_ID}\n\n## 具体用例\n\n### EXPECT 样本\n\n#### SC 样本用例\n\n样本说明。\n\n\`\`\`code-ref-js\n${JSON.stringify({ path: f_FILE, method: 'testAnalysisCase' })}\n\`\`\`\n`;

// 样本测试文件：回调具名，经真实 CLI 帮助命令取得退出码后断言；帮助命令实际退出码为 0，期望 1 是红灯输入。
const f_SAMPLE = `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import child from 'litenvi-node/lite-child_process.mjs';
import { t_install } from 'litenvi-node/lite-cmd-node.mjs';
/**
 * 场景：分析阶段登记的新行为，功能未实现时为红灯。
 * 输入：样本 CLI 的 --help 命令，经 mock agent 命令通道真实执行。
 * 预期：退出码 1，样本期望与实际不符（红灯输入）。
 * 单号：BUG-20261008-001。
 */
test('分析登记用例', async function testAnalysisCase(t) {
  child.t_mock();
  t_install();
  t.after(() => child.t_unmock());
  const task = child.spawn('node', [fileURLToPath(new URL('../../../atb.mjs', import.meta.url)), '--help']);
  const closed = await child.waitForClose(task);
  assert.equal(closed.code, 1, '样本断言：帮助命令的退出码应等于用例期望');
});
`;

// 私有：外部 Node 测试运行器的输出是环境输入——按名称模式逐个给出样本用例的结果。完善回执的红灯核验
// （异步 spawn，options 无 timeout）把样本用例报为断言失败（红灯输入）；收口合回验证（spawnSync，带 timeout）
// 在开发完成阶段重跑已登记用例，此时回答通过。
function f_runnerOutput(argv, options = {}) {
  const at = argv.indexOf('--test-name-pattern');
  const names = at === -1 ? [] : argv[at + 1].replace(/^\^\(\?:/, '').replace(/\)\$$/, '').split('|').filter(Boolean);
  const red = Number(options.timeout) > 0 ? new Set() : new Set(['分析登记用例']);
  const rows = names.map((name, index) => (red.has(name)
    ? `not ok ${index + 1} - ${name}\n  ---\n  code: 'ERR_ASSERTION'\n  ...\n`
    : `ok ${index + 1} - ${name}\n`));
  const failed = names.filter(name => red.has(name)).length;
  return { status: failed ? 1 : 0, stdout: `TAP version 13\n${rows.join('')}1..${names.length}\n`, stderr: '' };
}

// 私有：外部命令边界。Node 测试运行器的输出按样本用例给出；ESLint 用仓库真实配置和官方 Linter 检查目标文件
// （工作区里的文件按命令的 cwd 解析）；其余调用回落内置实现。
function f_boundaryCommand(call) {
  if (call.argv.includes('--test')) return f_runnerOutput(call.argv, call.options);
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

// 私有：读条目状态（独立于命令回显的落盘事实）。
function f_state() { return JSON.parse(fs.readFileSync(f_STATUS, 'utf8')); }
// 私有：dev 上主题带该单号的文档提交（主题以 doc: 开头），按时间升序。
function f_docCommitsOf(git) { return git.i_log().filter(commit => commit.subject.startsWith('doc:') && commit.subject.includes(f_ID)); }
// 私有：主工作区里条目目录的未提交状态原文（空串表示已全部入库）。
function f_dirtyOfItem(git) { return git.i_run(['status', '--porcelain', '--uall', '--', f_ITEM_REL]).stdout.trim(); }
// 私有：让主工作区里下一次 Git 提交返回给定错误。
function f_failCommit(t, stderr) {
  t.after(() => mgr.command('git').t_onRun(null));
  mgr.command('git').t_onRun(call => call.options.cwd === f_ROOT && call.argv[0] === 'commit' ? { status: 1, stdout: '', stderr } : undefined);
}

// 私有：装配独立项目并返回 Agent 与 Git 观测句柄。draft 为 true 时人工在基线提交之后补写登记稿且不提交
// （并留一份条目目录外的无关改动）；为 false 时登记稿已随基线入库。
function f_world(t, { draft = true } = {}) {
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  mgr.command('node').t_onRun(f_boundaryCommand);
  // 样例世界的 npm 边界：收口合回验证（worktree-verification）按项目清单的 lint 入口执行「npm run lint」。
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv) {
      if (argv[0] === 'run' && argv[1] === 'lint') return { status: 0, stdout: '', stderr: '' };
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm run lint\n' };
    },
  });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(f_DOC, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/tasks`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  // 样例清单：依赖等字段取自仓库清单（已引入 litenvi-node，领取分析即创建工作区），命令入口声明样例自己的桩入口。
  // name 覆盖为非 ATB 名字（BUG-20261218-018 适配）：避免被构建同源校验判成 ATB 构建本体、合回被拒。
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), name: 'fixture-autoplan-project', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/eslint.config.mjs`, fs.readFileSync(`${f_REPOSITORY}eslint.config.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(f_STATUS, JSON.stringify({ id: f_ID, type: 'bug', status: 'accepted', title: f_TITLE, createdAt: '2026-11-29T00:00:00Z', history: [] }));
  const committed = draft ? { 'README.md': f_TEMPLATE_README, 'design.md': f_TEMPLATE_DESIGN } : { 'README.md': f_DRAFT_README, 'design.md': f_DRAFT_DESIGN };
  for (const [name, text] of Object.entries(committed)) fs.writeFileSync(`${f_DOC}/${name}`, text);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'eslint.config.mjs', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data']);
  git.i_run(['commit', '-m', `chore: 测试基线 ${f_ID}`]);
  if (draft) {
    fs.writeFileSync(`${f_DOC}/README.md`, f_DRAFT_README);
    fs.writeFileSync(`${f_DOC}/design.md`, f_DRAFT_DESIGN);
    fs.writeFileSync(`${f_ROOT}/${f_UNRELATED}`, '另一条目未提交的内容\n');
  }
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git };
}

// 私有：领取本条目的分析运行（REQ-20261201-012 loop 世界领取即开一轮，不再有 refine create；
// 世界内只有本条目可领），返回领取结果（含工作区路径与条目目录）。
async function f_claimAnalysis(agent, owner = 'r1') {
  return agent.json(['refine', 'next', '--by', owner, '--json']);
}

// 私有：模拟分析执行者——在返回的条目目录里改写文档、登记红灯用例并写下用例文件。
function f_analyseInWorktree(refine) {
  fs.writeFileSync(path.join(refine.itemDir, 'README.md'), f_ANALYSIS_README);
  fs.writeFileSync(path.join(refine.itemDir, 'design.md'), f_ANALYSIS_DESIGN);
  fs.writeFileSync(path.join(refine.itemDir, 'test-cases.md'), f_CASES);
  fs.mkdirSync(path.join(refine.worktree.path, path.dirname(f_FILE)), { recursive: true });
  fs.writeFileSync(path.join(refine.worktree.path, f_FILE), f_SAMPLE);
}

/**
 * 场景：SC-01 领取分析先把登记稿提交到 dev，再创建工作区。
 * 输入：【Git】dev 基线里是模板稿；【文件】人工补写的登记稿（README.md、design.md）未提交，条目目录外另有一份无关改动；【命令】atb refine create、atb refine next。
 * 预期：dev 上出现主题带单号的 doc 提交且只含这两份登记稿；主工作区条目目录无未提交改动，无关改动不被卷入；工作区起点是该提交，工作区里的条目文档就是登记稿。
 * 单号：BUG-20261129-004。
 */
test('SC-01 领取分析先把登记稿提交到 dev 再创建工作区', async function testClaimCommitsRegistrationDraftBeforeWorktree(t) {
  const { agent, git } = f_world(t);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  assert.notEqual(f_dirtyOfItem(git), '', '前置：登记稿在领取前是未提交状态');
  const refine = await f_claimAnalysis(agent);
  assert.equal(refine.itemId, f_ID, '完善任务应领到本条目');
  assert.ok(refine.worktree?.path, '前置：领取应创建分析工作区');
  // 预期 1：登记稿以带单号的 doc 提交入库，只收条目目录内的两份文档
  const docs = f_docCommitsOf(git);
  assert.equal(docs.length, 1, '领取时应恰好产生一份登记稿提交');
  assert.deepEqual(docs[0].paths.map(p => p.replace(`${f_ITEM_REL}/`, '')).sort(), ['README.md', 'design.md'], '登记稿提交应只包含条目目录内的两份文档');
  assert.equal(git.i_run(['show', `${docs[0].hash}:${f_ITEM_REL}/README.md`]).stdout, f_DRAFT_README, '入库的 README 应是人工登记稿原文');
  assert.equal(git.i_run(['show', `${docs[0].hash}:${f_ITEM_REL}/design.md`]).stdout, f_DRAFT_DESIGN, '入库的设计应与人工登记稿逐字相同');
  // 预期 2：主工作区条目目录干净，目录外的无关改动不被卷入
  assert.equal(f_dirtyOfItem(git), '', '领取后主工作区的条目目录不应再有未提交文档');
  assert.equal(git.i_isCommitted(f_UNRELATED), false, '条目目录外的无关改动不得被卷入登记稿提交');
  // 预期 3：工作区基于登记稿提交创建，起点即该提交
  const head = f_gitHeadAt(refine.worktree.path);
  assert.notEqual(docs[0].hash, devBefore, '登记稿提交应是在基线之后的新提交');
  assert.equal(head, docs[0].hash, '工作区起点应是登记稿提交（先提交、再创建工作区）');
  assert.equal(fs.readFileSync(path.join(refine.itemDir, 'README.md'), 'utf8'), f_DRAFT_README, '工作区里的条目文档应以登记稿为起点');
  assert.equal(f_state().status, 'accepted', '领取分析不改变条目的已接受状态');
});

// 私有：某个 Git 工作目录（看板目录或条目工作区）的 HEAD 提交。
function f_gitHeadAt(cwd) {
  return child.spawnSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' }).stdout.trim();
}

/**
 * 场景：SC-02 登记稿已入库时领取不重复提交。
 * 输入：【Git】登记稿已随基线提交，条目目录无差异；【命令】atb refine create、atb refine next。
 * 预期：SC-02 登记稿已入库时领取不重复提交（下列各项逐条成立）。
 * 预期（护栏）：dev 没有新提交，领取照常创建工作区。
 * 单号：BUG-20261129-004。
 */
test('SC-02 登记稿已入库时领取不重复提交', async function testClaimSkipsCommitWhenDraftAlreadyCommitted(t) {
  const { agent, git } = f_world(t, { draft: false });
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const refine = await f_claimAnalysis(agent);
  assert.ok(refine.worktree?.path, '前置：领取应创建分析工作区');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '条目目录无差异时领取不得向 dev 提交');
  assert.equal(f_gitHeadAt(refine.worktree.path), devBefore, '工作区起点应是 dev 最新提交');
});

/**
 * 场景：SC-03 自动转入计划前先把条目目录的新改动提交入库。
 * 输入：【Git】登记稿已入库；【文件】领取后人工又在主工作区条目目录的 README 末尾补一段；【命令】在工作区完成分析后 atb refine done。
 * 预期：dev 上出现带单号的 doc 提交且内容是人工补写后的 README；主工作区条目目录无未提交改动；条目进入已计划。
 * 单号：BUG-20261129-004。
 */
test('SC-03 自动转入计划前先把条目目录的新改动提交入库', async function testAutoPlanCommitsPendingItemDocs(t) {
  const { agent, git } = f_world(t, { draft: false });
  const refine = await f_claimAnalysis(agent);
  assert.equal(f_docCommitsOf(git).length, 0, '前置：领取时条目目录无差异，没有登记稿提交');
  f_analyseInWorktree(refine);
  const humanNote = '\n人工在领取后补充的说明。\n';
  fs.appendFileSync(`${f_DOC}/README.md`, humanNote);
  assert.notEqual(f_dirtyOfItem(git), '', '前置：领取后主工作区的条目文档有未提交改动');
  const done = await agent.run(['refine', 'done', refine.runId, '--summary', '补全本单分析']);
  assert.equal(done.code, 0, `完善应成功：${done.err || done.out}`);
  const docs = f_docCommitsOf(git);
  assert.equal(docs.length, 1, '自动转入计划前应恰好提交一次条目目录的新改动');
  assert.deepEqual(docs[0].paths, [`${f_ITEM_REL}/README.md`], '提交应只包含条目目录内有差异的文档');
  assert.equal(git.i_run(['show', `${docs[0].hash}:${f_ITEM_REL}/README.md`]).stdout, f_DRAFT_README + humanNote, '入库内容应是人工补写后的 README 原文');
  assert.equal(f_dirtyOfItem(git), '', '自动转入计划后主工作区的条目目录不应留有未提交文档');
  assert.equal(f_state().status, 'planned', '条目文档入库后才转入已计划');
  assert.match(done.out + done.err, /已自动转入计划/, '回执沿用现有的自动转入计划说明');
});

/**
 * 场景：SC-04 自动转入计划时提交失败，保持已接受并可用原运行重试。
 * 输入：【Git】登记稿已入库；【文件】领取后人工又在主工作区补写条目 README；【命令】首次 atb refine done 时 Git 提交被拒绝，撤销故障后用原 RUN-ID 重试。
 * 预期：首次回执非零退出并标明「自动转入计划失败」及 Git 错误；条目保持已接受，主工作区待提交文档与工作区分析稿都原样保留；重试成功转入已计划，登记稿提交只有一份，分析稿未被重写。
 * 单号：BUG-20261129-004。
 */
test('SC-04 自动转入计划提交失败保持已接受并可用原运行重试', async function testAutoPlanCommitFailureKeepsAcceptedAndRetries(t) {
  const { agent, git } = f_world(t, { draft: false });
  const refine = await f_claimAnalysis(agent);
  f_analyseInWorktree(refine);
  const humanNote = '\n人工在领取后补充的说明。\n';
  fs.appendFileSync(`${f_DOC}/README.md`, humanNote);
  // 输入：自动转入计划的提交被 Git 拒绝
  f_failCommit(t, 'fixture commit denied');
  const failed = await agent.run(['refine', 'done', refine.runId, '--summary', '首次回执']);
  f_failCommitClear();
  // 预期 1：回执明确标为自动转入计划失败并带出 Git 错误
  assert.notEqual(failed.code, 0, '自动转入计划的提交失败时回执不得报成功');
  const text = failed.out + failed.err;
  assert.match(text, /自动转入计划失败/, '失败回执应明确标为「自动转入计划失败」');
  assert.match(text, /fixture commit denied/, '失败回执应显示具体的 Git 错误');
  // 预期 2：条目保持已接受；待提交文档与分析稿原样保留
  assert.equal(f_state().status, 'accepted', '提交失败时条目应保持已接受');
  assert.equal(f_docCommitsOf(git).length, 0, '提交失败不得留下条目文档提交');
  assert.equal(fs.readFileSync(`${f_DOC}/README.md`, 'utf8'), f_DRAFT_README + humanNote, '主工作区的待提交文档应原样保留');
  assert.equal(fs.readFileSync(path.join(refine.worktree.path, f_ITEM_REL, 'README.md'), 'utf8'), f_ANALYSIS_README, '工作区里的分析稿应原样保留');
  // 输入：故障解除后用原 RUN-ID 重试
  const retry = await agent.run(['refine', 'done', refine.runId, '--summary', '故障解除后重试']);
  // 预期 3：重试只补转计划这一步——入库、转计划，且不重写分析稿
  assert.equal(retry.code, 0, `故障解除后原运行应能重试：${retry.err || retry.out}`);
  const docs = f_docCommitsOf(git);
  assert.equal(docs.length, 1, '重试后条目文档提交应恰好一份');
  assert.equal(git.i_run(['show', `${docs[0].hash}:${f_ITEM_REL}/README.md`]).stdout, f_DRAFT_README + humanNote, '重试入库的应是主工作区里待提交的文档');
  assert.equal(f_dirtyOfItem(git), '', '重试后主工作区的条目目录不应留有未提交文档');
  assert.equal(f_state().status, 'planned', '重试成功后条目应转入已计划');
  assert.equal(fs.readFileSync(path.join(refine.worktree.path, f_ITEM_REL, 'README.md'), 'utf8'), f_ANALYSIS_README, '重试不得重写工作区里的分析稿');
});

// 私有：撤销主工作区 Git 提交的故障注入，恢复真实内存 Git。
function f_failCommitClear() { mgr.command('git').t_onRun(null); }

/**
 * 场景：SC-05 登记稿未提交时走完完善与开发收口，合回不再因文档冲突挂起。
 * 输入：【Git】dev 基线里是模板稿；【文件】人工登记稿未提交；【命令】atb refine next；在工作区把登记稿改过的同一段改写成分析稿；atb refine done、atb claim、atb report。
 * 预期：完善后条目进入已计划且主工作区条目目录无未提交文档；上报合回成功，dev 上是工作区里的分析稿，没有待人工确认的提交挂起，工作区已删除。
 * 单号：BUG-20261129-004。
 */
test('SC-05 登记稿未提交时完善后开发收口合回不再冲突', async function testDevCloseoutMergesCleanlyAfterUncommittedDraft(t) {
  const { agent, git } = f_world(t);
  const refine = await f_claimAnalysis(agent);
  assert.ok(refine.worktree?.path, '前置：领取应创建分析工作区');
  f_analyseInWorktree(refine);
  const done = await agent.run(['refine', 'done', refine.runId, '--summary', '补全本单分析']);
  assert.equal(done.code, 0, `完善应成功：${done.err || done.out}`);
  assert.equal(f_state().status, 'planned', '开启自动转入计划时完善完成后应进入已计划');
  assert.equal(f_dirtyOfItem(git), '', '自动转入计划后主工作区的条目目录不应留有未提交文档');
  // 输入：开发完成并上报
  const claimed = await agent.run(['claim', f_ID, '--by', 'd1']);
  assert.equal(claimed.code, 0, `认领应成功：${claimed.err || claimed.out}`);
  const report = await agent.run(['report', f_ID, '--summary', '开发收口']);
  // 预期：合回成功，dev 上是分析稿，没有提交挂起，工作区删除
  assert.equal(report.code, 0, `上报合回应成功、不再因文档冲突挂起：${report.err || report.out}`);
  assert.doesNotMatch(report.out + report.err, /合回失败|冲突/, '合回回执不应出现合回失败或冲突');
  assert.equal(git.i_run(['show', `HEAD:${f_ITEM_REL}/README.md`]).stdout, f_ANALYSIS_README, '合回后 dev 上的 README 应是工作区里的分析稿');
  assert.equal(git.i_run(['show', `HEAD:${f_ITEM_REL}/design.md`]).stdout, f_ANALYSIS_DESIGN, '合回后 dev 上的设计应是工作区里的分析稿');
  assert.equal(git.i_run(['status', '--porcelain', '--', f_ITEM_REL]).stdout.trim(), '', '合回后主工作区的条目目录应无未提交文档');
  // 私有：没有待人工确认的提交挂起时确认账本文件可能尚不存在。
  const confirmsFile = `${f_BOARD}/runtime/confirms/confirms.json`;
  const confirms = fs.existsSync(confirmsFile) ? JSON.parse(fs.readFileSync(confirmsFile, 'utf8')).items : {};
  assert.equal(Object.values(confirms).some(rec => rec.itemId === f_ID && rec.state === 'waiting'), false, '合回不应留下待人工确认的提交挂起');
  assert.equal(fs.existsSync(refine.worktree.path), false, '合回后工作区应删除');
});

/**
 * 场景：SC-06 领取后人工在 dev 上改了与分析稿相同的段落且无法自动合并时，合回挂起交人工核对。
 * 输入：【Git】登记稿已随基线入库；【命令】atb refine next；分析在工作区改写「预期行为」段；人工在主工作区把同一段改成另一种写法并自行提交到 dev；atb refine done、atb claim、atb report。
 * 预期：SC-06 领取后人工在 dev 上改了与分析稿相同的段落时合回挂起交人工核对（下列各项逐条成立）。
 * 预期（护栏）：完善与自动转入计划照常完成（条目目录无差异，不产生新提交）；合回因同一段无法自动合并而失败并提示冲突，交人工核对；工作区与分析稿保留，dev 上人工的版本不被静默覆盖。
 * 单号：BUG-20261129-004。
 */
test('SC-06 领取后人工在 dev 上改了与分析稿相同的段落时合回挂起交人工核对', async function testParallelSameParagraphEditIsHeldForHuman(t) {
  const { agent, git } = f_world(t, { draft: false });
  const refine = await f_claimAnalysis(agent);
  f_analyseInWorktree(refine);
  // 输入：人工在主工作区把「预期行为」段改成另一种写法，并在终端自行提交到 dev
  const humanReadme = f_DRAFT_README.replace('登记稿：登记稿应先入库。', '人工在领取后改写的预期行为。');
  fs.writeFileSync(`${f_DOC}/README.md`, humanReadme);
  git.i_run(['add', '--', f_ITEM_REL]);
  git.i_run(['commit', '-m', `doc: 人工领取后修改 ${f_ID}`]);
  const devAfterHuman = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const done = await agent.run(['refine', 'done', refine.runId, '--summary', '补全本单分析']);
  // 预期 1：条目目录无差异时自动转入计划不产生新提交，照常流转
  assert.equal(done.code, 0, `完善应成功：${done.err || done.out}`);
  assert.equal(f_state().status, 'planned', '完善完成后应进入已计划');
  assert.equal(f_docCommitsOf(git).length, 1, '条目目录无差异时自动转入计划不得再产生条目文档提交（人工的那一份之外）');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devAfterHuman, '自动转入计划不得改变 dev 最新提交');
  // 输入：开发完成并上报
  await agent.call(['claim', f_ID, '--by', 'd1']);
  const report = await agent.run(['report', f_ID, '--summary', '开发收口']);
  // 预期 2：合回失败并提示冲突，交人工核对；两边内容都保留
  assert.notEqual(report.code, 0, '同一段无法自动合并时合回不得静默成功');
  assert.match(report.out + report.err, /冲突/, '合回失败应说明是文档冲突');
  assert.equal(git.i_run(['show', `HEAD:${f_ITEM_REL}/README.md`]).stdout, humanReadme, 'dev 上人工的版本不应被静默覆盖');
  assert.equal(fs.existsSync(refine.worktree.path), true, '合回失败时工作区应保留供人工核对');
  assert.equal(fs.readFileSync(path.join(refine.worktree.path, f_ITEM_REL, 'README.md'), 'utf8'), f_ANALYSIS_README, '工作区里的分析稿不应被静默覆盖');
});
