// 独立工作区收口对改名的处理（BUG-20261202-006）命令行黑盒用例：Agent 经宿主终端执行完整 atb 命令
//（claim、report、show），环境边界全部经 litenvi-node 门面——文件走 lite-fs 内存卷，Git 走 lite 版 git，
// 子进程走 lite-child_process 虚拟命令集。项目数据一律经装配写进内存卷，不 Mock 任何自研业务函数。
// 测试环境与真实环境的差异：lite 版 git 不做改名识别——status 把改名显示成「已暂存删除 + 已暂存新增」
// 两行，log --name-only 把改名提交列成新旧两个路径；真实 git 分别显示成一行「R  旧 -> 新」、日志里只列
// 新路径。要复现本单问题，必须在 git 命令边界（mgr.command('git').t_onRun）把这两种输出改写成真实 git
// 的格式；被测的取路径、分组与提交逻辑照常真实执行。
import assert from 'node:assert/strict';
import { test } from 'node:test';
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

const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-worktree-rename-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261008-001';
// 被改名的已跟踪文件：旧路径在基线提交里；改名后在新文件末尾追加一行，改动很小，真实 git 会识别为改名。
const f_OLD = 'src/legacy.js';
const f_NEW = 'src/renamed.js';
const f_OLD_TEXT = 'export const legacy = 1;\n';
const f_RENAME_TAIL = 'export const renamed = true;\n';
const f_NEW_TEXT = `${f_OLD_TEXT}${f_RENAME_TAIL}`;
const f_LOCAL_EDIT = 'export const legacy = 1; // 主仓里未提交的改动\n';
const f_WORKTREE_HINT = '认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）';
const f_itemRel = `agent-team-board/data/requirements/${f_ID}`;
const f_statusFile = `${f_BOARD}/runtime/status/${f_ID}.json`;

// 私有：读条目状态（独立于命令回显的落盘事实）。
function f_state() {
  return JSON.parse(fs.readFileSync(f_statusFile, 'utf8'));
}

// 私有：在某个目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：在指定 Git 工作目录里执行 Git 命令，返回原始结果。
function f_gitAt(cwd, argv) {
  return child.spawnSync('git', argv, { cwd, encoding: 'utf8' });
}

// 私有：读条目详情里的工作区信息（atb show --json 的 worktree 字段；没有工作区时为 null）。
async function f_worktreeOf(agent) {
  return (await agent.json(['show', f_ID])).worktree;
}

// 私有：dev 上本单的业务组提交（主题恰为「feat: 标题 单号」）；没有时为 undefined。
function f_featCommitOf(git, title) {
  return git.i_log().find((commit) => commit.subject === `feat: ${title} ${f_ID}`);
}

// 私有：在工作区里把已跟踪的旧文件改名为新文件、追加一行并整体暂存，返回暂存后的状态输出。
function f_stageRename(worktreePath) {
  fs.renameSync(path.join(worktreePath, f_OLD), path.join(worktreePath, f_NEW));
  fs.appendFileSync(path.join(worktreePath, f_NEW), f_RENAME_TAIL);
  f_gitAt(worktreePath, ['add', '-A', '--', '.']);
  return String(f_gitAt(worktreePath, ['status', '--porcelain']).stdout || '');
}

// 私有：把「已暂存删除 + 已暂存新增」改写成真实 git 的一行改名。lite 版 git 输出「D  旧路径」与
//「A  新路径」两行，真实 git 输出「R  旧路径 -> 新路径」。只在两行同时出现时改写。
function f_asRealGitRename(stdout) {
  const lines = String(stdout || '').split('\n').filter(Boolean);
  if (!lines.includes(`D  ${f_OLD}`) || !lines.includes(`A  ${f_NEW}`)) return stdout;
  const rewritten = lines.filter((line) => line !== `D  ${f_OLD}` && line !== `A  ${f_NEW}`);
  rewritten.push(`R  ${f_OLD} -> ${f_NEW}`);
  return `${rewritten.join('\n')}\n`;
}

// 私有：把「列出提交改过的文件」的输出改写成真实 git 的格式。真实 git 对改名提交只列新路径，命令带
// --no-renames 时才新旧都列；lite 版 git 两种情况都列新旧两个路径。只在输出同时含新旧路径、且命令
// 没带 --no-renames 时去掉旧路径那一行。
function f_asRealGitNameOnly(argv, stdout) {
  const lines = String(stdout || '').split('\n');
  if (argv.includes('--no-renames') || !lines.includes(f_NEW)) return stdout;
  return lines.filter((line) => line !== f_OLD).join('\n');
}

// 私有：让 git 命令的输出采用真实 git 对改名的格式（状态行与列提交文件两处），其余原样交回内置实现。
function f_hookGitLikeRealGit() {
  mgr.command('git').t_onRun((call, runBuiltin) => {
    const out = runBuiltin();
    if (out.status !== 0) return out;
    if (call.argv.includes('status') && call.argv.includes('--porcelain')) return { ...out, stdout: f_asRealGitRename(out.stdout) };
    if (call.argv.includes('log') && call.argv.includes('--name-only')) return { ...out, stdout: f_asRealGitNameOnly(call.argv, out.stdout) };
    return out;
  });
}

// 私有：在真实 git 格式的基础上，再让工作区里「上报前保存现场」的提交被 Git 拒绝一次、紧随其后的
// 退暂存（不带参数的 reset）也失败一次——现场保存整体失败，已暂存的改名原样留在暂存区。整理提交
// 阶段的软重置与第二次不带参数的 reset 不受影响。
function f_hookGitLikeRealGitWithSceneSaveFailure(worktreePath) {
  let failSceneCommit = true;
  let failBareReset = true;
  mgr.command('git').t_onRun((call, runBuiltin) => {
    const inWorktree = call.options?.cwd === worktreePath;
    if (inWorktree && failSceneCommit && call.argv.includes('commit') && call.argv.some((arg) => arg.startsWith('chore: 上报前保存现场'))) {
      failSceneCommit = false;
      return { status: 128, stdout: '', stderr: 'fatal: 模拟的现场保存提交失败\n' };
    }
    const bare = call.argv.filter((arg) => !arg.startsWith('-'));
    if (inWorktree && failBareReset && bare.length === 1 && bare[0] === 'reset') {
      failBareReset = false;
      return { status: 128, stdout: '', stderr: 'fatal: 模拟的退暂存失败\n' };
    }
    const out = runBuiltin();
    if (out.status !== 0) return out;
    if (call.argv.includes('status') && call.argv.includes('--porcelain')) return { ...out, stdout: f_asRealGitRename(out.stdout) };
    if (call.argv.includes('log') && call.argv.includes('--name-only')) return { ...out, stdout: f_asRealGitNameOnly(call.argv, out.stdout) };
    return out;
  });
}

// 私有：装配一个独立项目——内存卷里的看板目录、一条已计划条目、基线文件 src/legacy.js，以及 dev 上的
// 一笔基线提交；返回模拟 Agent 与看板目录的 Git 面。
function f_world(t) {
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  child.t_mock();
  t_installOs();
  t_installGit();
  t.after(() => { mgr.command('git').t_onRun(null); child.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  f_write(f_ROOT, 'node_modules/.keep', '');
  const title = `独立工作区示例 ${f_ID}`;
  f_write(f_ROOT, `${f_itemRel}/README.md`, `# ${f_ID} ${title}\n\n## 背景\n\n这是一条用于验证独立工作区流程的示例需求，说明文字足够长。\n\n## 痛点\n\n现有流程把所有改动混在同一份目录里，说明文字足够长。\n\n## 规格\n\n认领后在独立工作区里开发，收口后合回主开发分支，说明文字足够长。\n`);
  f_write(f_ROOT, `${f_itemRel}/design.md`, `# 设计 — ${f_ID}\n\n示例设计说明。\n`);
  f_write(f_ROOT, `${f_itemRel}/test-cases.md`, `# 测试用例 — ${f_ID}\n\n## 用例统计\n\n示例：暂无可执行用例。\n`);
  fs.writeFileSync(f_statusFile, JSON.stringify({
    id: f_ID, type: 'requirement', title, status: 'planned', parent: null, owner: null,
    createdAt: '2026-11-26T00:00:00.000Z', updatedAt: '2026-11-26T00:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [],
  }));
  f_write(f_ROOT, f_OLD, f_OLD_TEXT);
  const git = i_gitFace(f_ROOT);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git };
}

/**
 * 场景：SC-BUG-20261202-006-01 正常上报：工作区里把已跟踪文件改名并修改新文件，改名随「保存现场」提交进工作分支后，收口提交同时含新旧两个路径，工作区清理完成。
 * 输入：【Git】dev 基线含 src/legacy.js；【命令】atb claim；在工作区把 src/legacy.js 改名为 src/renamed.js、追加一行并暂存；git 命令边界按真实 git 的格式输出（列提交文件时对改名只列新路径，除非带 --no-renames）；atb report。
 * 预期：上报成功；dev 上业务组提交同时包含 src/renamed.js（新增）与 src/legacy.js（删除）；dev 上旧文件不存在、新文件内容是工作区里写的；dev 只快进且提交为单亲；工作区目录与工作分支删除、atb show 不再有工作区记录；条目待测试。
 * 单号：BUG-20261202-006。
 */
test('SC-BUG-20261202-006-01 改名随保存现场提交后收口同时提交新旧两个路径', async function testRenamedPathsSurviveSceneCommitCloseout(t) {
  const { agent, git } = f_world(t);
  const { title } = f_state();
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：认领后在工作区里改名、追加一行并暂存
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  const staged = f_stageRename(worktree.path);
  f_hookGitLikeRealGit();
  // 装配自检：改名确已暂存（lite 版 git 显示成一删一增两行，真实 git 显示成一行改名）
  assert.ok(staged.includes(`D  ${f_OLD}`) && staged.includes(`A  ${f_NEW}`), `装配自检：改名应已暂存（实际状态输出：${JSON.stringify(staged)}）`);
  // 基线：上报前 dev 上旧文件还在、新文件不存在
  assert.equal(git.i_run(['show', `HEAD:${f_OLD}`]).stdout, f_OLD_TEXT, '基线：上报前 dev 上应有旧文件');
  assert.notEqual(git.i_run(['show', `HEAD:${f_NEW}`]).status, 0, '基线：上报前 dev 上不应有新文件');
  const report = await agent.run(['report', f_ID, '--summary', '完成', '--by', 'w1']);
  const shown = await f_worktreeOf(agent);
  // 预期 1：上报命令成功结束
  assert.equal(report.code, 0, `上报应成功：${report.err || report.out}`);
  // 预期 2：dev 上的业务组提交同时包含新路径与旧路径
  const feat = f_featCommitOf(git, title);
  assert.equal(typeof feat?.hash, 'string', `dev 上应有本单的业务组提交：${JSON.stringify(git.i_log().map((commit) => commit.subject))}`);
  assert.deepEqual([...feat.paths].sort(), [f_NEW, f_OLD].sort(), '业务组提交应同时包含新路径与旧路径');
  // 预期 3：dev 上旧文件不存在，新文件内容是在工作区里写的
  assert.notEqual(git.i_run(['show', `HEAD:${f_OLD}`]).status, 0, '合回后 dev 上不应再有旧文件');
  assert.equal(git.i_run(['show', `HEAD:${f_NEW}`]).stdout, f_NEW_TEXT, 'dev 上的新文件应是在工作区里写的内容');
  // 预期 4：dev 只快进，业务组提交是单亲提交
  assert.equal(git.i_run(['log', '-1', '--format=%P', feat.hash]).stdout.trim().split(/\s+/).filter(Boolean).length, 1, '业务组提交应是单亲提交');
  assert.equal(git.i_run(['merge-base', '--is-ancestor', devBefore, 'HEAD']).status, 0, 'dev 应只快进，不出现合并提交');
  // 预期 5：工作区目录与工作分支已删除，详情里不再有工作区记录（没有留在「清理待处理」）
  assert.equal(fs.existsSync(worktree.path), false, '合回后工作区目录应删除');
  assert.equal(shown, null, `收口完成后不应再有工作区记录：${JSON.stringify(shown)}`);
  assert.equal(git.i_run(['rev-parse', '--verify', '--quiet', `refs/heads/${worktree.branch}`]).status, 1, '收口应删除条目工作分支');
  // 预期 6：条目仍是开发中并已标记待测试
  const state = f_state();
  assert.equal(state.status, 'merged', '上报收口合回落账后条目自动置为已合入（REQ-20261215-003）');
  assert.equal(typeof state.agentCompletedAt, 'string', '上报后应写入 agentCompletedAt');
});

/**
 * 场景：SC-BUG-20261202-006-02 「保存现场」的提交被 Git 拒绝、退暂存也失败，改名仍留在暂存区时，分组提交同样同时含新旧两个路径。
 * 输入：【Git】dev 基线含 src/legacy.js；【命令】atb claim；在工作区把 src/legacy.js 改名为 src/renamed.js、追加一行并暂存；git 命令边界按真实 git 的格式输出（状态里的改名为一行「R  旧 -> 新」），并让工作区里的现场保存提交与随后的退暂存各失败一次；atb report。
 * 预期：上报成功；业务组提交同时包含 src/renamed.js 与 src/legacy.js；dev 上旧文件不存在；dev 只快进；工作区目录删除、atb show 不再有工作区记录；条目待测试。
 * 单号：BUG-20261202-006。
 */
test('SC-BUG-20261202-006-02 现场保存失败改名留在暂存区时收口仍提交新旧两个路径', async function testRenamedPathsSurviveWhenSceneSaveFails(t) {
  const { agent, git } = f_world(t);
  const { title } = f_state();
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：认领后在工作区里改名、追加一行并暂存
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  const staged = f_stageRename(worktree.path);
  f_hookGitLikeRealGitWithSceneSaveFailure(worktree.path);
  // 装配自检：改名确已暂存
  assert.ok(staged.includes(`D  ${f_OLD}`) && staged.includes(`A  ${f_NEW}`), `装配自检：改名应已暂存（实际状态输出：${JSON.stringify(staged)}）`);
  // 基线：上报前 dev 上旧文件还在
  assert.equal(git.i_run(['show', `HEAD:${f_OLD}`]).stdout, f_OLD_TEXT, '基线：上报前 dev 上应有旧文件');
  const report = await agent.run(['report', f_ID, '--summary', '完成', '--by', 'w1']);
  const shown = await f_worktreeOf(agent);
  // 预期 1：上报命令成功结束
  assert.equal(report.code, 0, `上报应成功：${report.err || report.out}`);
  // 预期 2：业务组提交同时包含新路径与旧路径，dev 上旧文件不存在
  const feat = f_featCommitOf(git, title);
  assert.equal(typeof feat?.hash, 'string', `dev 上应有本单的业务组提交：${JSON.stringify(git.i_log().map((commit) => commit.subject))}`);
  assert.deepEqual([...feat.paths].sort(), [f_NEW, f_OLD].sort(), '业务组提交应同时包含新路径与旧路径');
  assert.notEqual(git.i_run(['show', `HEAD:${f_OLD}`]).status, 0, '合回后 dev 上不应再有旧文件');
  assert.equal(git.i_run(['show', `HEAD:${f_NEW}`]).stdout, f_NEW_TEXT, 'dev 上的新文件应是在工作区里写的内容');
  // 预期 3：dev 只快进
  assert.equal(git.i_run(['merge-base', '--is-ancestor', devBefore, 'HEAD']).status, 0, 'dev 应只快进，不出现合并提交');
  // 预期 4：工作区目录删除，详情里不再有工作区记录
  assert.equal(fs.existsSync(worktree.path), false, '合回后工作区目录应删除');
  assert.equal(shown, null, `收口完成后不应再有工作区记录：${JSON.stringify(shown)}`);
  // 预期 5：条目仍是开发中并已标记待测试
  const state = f_state();
  assert.equal(state.status, 'merged', '上报收口合回落账后条目自动置为已合入（REQ-20261215-003）');
  assert.equal(typeof state.agentCompletedAt, 'string', '上报后应写入 agentCompletedAt');
});

/**
 * 场景：SC-BUG-20261202-006-03 主仓对被改名的旧路径有未提交改动时，合回在冲突检查处失败并点名旧路径。
 * 输入：【Git】dev 基线含 src/legacy.js；【命令】atb claim；在工作区把 src/legacy.js 改名为 src/renamed.js、追加一行并暂存；git 命令边界按真实 git 的格式输出（列提交文件时对改名只列新路径，除非带 --no-renames）；【文件】主仓里改写 src/legacy.js 不提交；atb report。
 * 预期：上报命令正常结束，输出说明合回因「会冲突的未提交改动」失败并点名 src/legacy.js；主仓里的改动原样保留；dev 不变；工作区保留并标注合回失败。
 * 单号：BUG-20261202-006。
 */
test('SC-BUG-20261202-006-03 主仓对被改名的旧路径有未提交改动时合回失败并点名旧路径', async function testRenameOldPathConflictIsDetectedBeforeMerge(t) {
  const { agent, git } = f_world(t);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：认领后在工作区里改名、追加一行并暂存
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  const staged = f_stageRename(worktree.path);
  f_hookGitLikeRealGit();
  // 装配自检：改名确已暂存
  assert.ok(staged.includes(`D  ${f_OLD}`) && staged.includes(`A  ${f_NEW}`), `装配自检：改名应已暂存（实际状态输出：${JSON.stringify(staged)}）`);
  // 输入：主仓里对旧路径做一处不提交的改动
  f_write(f_ROOT, f_OLD, f_LOCAL_EDIT);
  const report = await agent.run(['report', f_ID, '--summary', '完成', '--by', 'w1']);
  const shown = await f_worktreeOf(agent);
  const text = report.out + report.err;
  // 预期 1：上报命令正常结束，输出说明合回因冲突失败，并点名被改名的旧路径
  assert.equal(report.code, 0, `上报命令应正常结束：${report.err || report.out}`);
  assert.match(text, /会冲突的未提交改动/, `输出应说明合回因主仓有会冲突的未提交改动而失败：${text}`);
  assert.ok(text.includes(f_OLD), `输出应点名冲突的旧路径 ${f_OLD}：${text}`);
  // 预期 2：主仓里的改动原样保留，dev 不变
  assert.equal(fs.readFileSync(path.join(f_ROOT, f_OLD), 'utf8'), f_LOCAL_EDIT, '主仓里对旧路径的未提交改动不应被覆盖');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '合回失败时 dev 不应变化');
  // 预期 3：工作区保留并标注为合回失败
  assert.equal(fs.existsSync(worktree.path), true, '合回失败时工作区应保留');
  assert.equal(shown?.state, 'merge-failed', `工作区状态应是合回失败：${JSON.stringify(shown)}`);
});
