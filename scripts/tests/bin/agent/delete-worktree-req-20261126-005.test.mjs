// REQ-20261126-005 删除待接受条目时同步清理关联工作区（git worktree）的命令行黑盒用例。
// 条目经真实批量完善领取（refine next）取得工作区，再由人工驳回回待接受——对应人工确认的复现线索
// 「批量完善后退回待接受」。覆盖：干净工作区随条目一并清理；工作区有未提交改动、有未合入目标分支的
// 独有提交、Git 拒绝清理、目录无效时阻止删除并保留条目与现场；人工处理后从同一入口重试成功；
// 已合回待清理的遗留记录随条目清掉。atb 经 lite 虚拟 node 子进程执行真实入口，Git 走内存 Git，
// 项目数据只落 lite 内存卷；工作区路径取自 atb show --json 的 worktree 字段，不写死目录约定。
// REQ-20261210-002 修订（夹具构造口径）：SC-06 的上报收口真实合回 dev 后条目已合入，人工确认完成
// 与已合入条目的人工退回都被新规格拦截（决定①⑤⑥，SC-2 / SC-4）——「条目回到待接受」改由夹具
// 按人工流转的清理口径直接构造，被验证的删除清理行为不变。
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
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-delete-worktree-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261008-001';
const f_BUG_ID = 'BUG-20261008-001';
const f_CHILD_BUG_ID = 'BUG-20261008-002';
const f_TITLE = '删除时清理工作区示例';
// 私有：声明了 litenvi 依赖的清单——首次批量完善领取就会为已接受条目创建工作区。
const f_MANIFEST = JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', devDependencies: { 'litenvi-node': '0.1.0' } }, null, 2);
const f_WORKTREE_HINT = '批量完善领取已接受条目时应创建工作区并在返回里给出路径（REQ-20261125-005 SPEC-01）';
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：条目编号对应的类型目录名与条目在仓库里的相对目录（看板数据区）。
const f_typeOf = (id) => (id.startsWith('BUG') ? 'bugs' : 'requirements');
const f_itemRel = (id) => `agent-team-board/data/${f_typeOf(id)}/${id}`;
// 私有：条目状态文件与工作区记录文件（运行数据始终在看板目录，不进工作区）。
const f_statusFile = (id) => `${f_BOARD}/runtime/status/${id}.json`;
const f_recordFile = (id) => `${f_BOARD}/runtime/workspaces/${id}.json`;
// 私有：条目的工作分支与停放书签分支的引用名。
const f_workRef = (id) => `refs/heads/atb/${id}`;
const f_bookmarkRef = (id) => `refs/heads/atb/parked/${id}`;

// 私有：读工作区记录（没有记录时为 null）。
function f_record(id) {
  try {
    return JSON.parse(fs.readFileSync(f_recordFile(id), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

// 私有：分支引用是否存在——返回 rev-parse --verify --quiet 的退出码（1 表示引用不存在）。
function f_refStatus(git, ref) {
  return git.i_run(['rev-parse', '--verify', '--quiet', ref]).status;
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

// 私有：目录内容快照（相对路径 → 文本内容，链接记为 <link>），只读，用于核对文件没有被改动。
function f_tree(dir) {
  const out = {};
  const walk = (rel) => {
    for (const entry of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const child = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) out[child] = '<link>';
      else if (entry.isDirectory()) walk(child);
      else out[child] = fs.readFileSync(path.join(dir, child), 'utf8');
    }
  };
  walk('');
  return out;
}

// 私有：写一条条目的文档与状态文件（需求三份文档，Bug 两份；文案不含界面关键词）。
function f_seedItem(id, status) {
  const title = `${f_TITLE} ${id}`;
  const readme = id.startsWith('BUG')
    ? `# ${id} ${title}\n\n## 现象\n\n这是一条用于验证删除时清理工作区的示例缺陷，说明文字足够长。\n\n## 复现步骤\n\n1. 准备一条已创建工作区的缺陷。\n\n## 预期行为\n\n删除后工作区一并清理，说明文字足够长。\n`
    : `# ${id} ${title}\n\n## 背景\n\n这是一条用于验证删除时清理工作区的示例需求，说明文字足够长。\n\n## 痛点\n\n现有流程删除条目后工作区目录还留在磁盘上，说明文字足够长。\n\n## 规格\n\n删除待接受条目时一并清理它的工作区，说明文字足够长。\n`;
  f_write(f_ROOT, `${f_itemRel(id)}/README.md`, readme);
  f_write(f_ROOT, `${f_itemRel(id)}/design.md`, `# 设计 — ${id}\n\n示例设计说明。\n`);
  if (!id.startsWith('BUG')) {
    f_write(f_ROOT, `${f_itemRel(id)}/test-cases.md`, `# 测试用例 — ${id}\n\n## 用例统计\n\n示例：暂无可执行用例。\n`);
  }
  fs.writeFileSync(f_statusFile(id), JSON.stringify({
    id, type: id.startsWith('BUG') ? 'bug' : 'requirement', title, status, parent: null, owner: null,
    createdAt: '2026-11-26T00:00:00.000Z', updatedAt: '2026-11-26T00:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [],
  }));
}

// 私有：装配一个独立项目：内存卷里的看板目录、一条条目、声明了 litenvi 的清单，以及 dev 上的一笔基线提交。
// childBug 为真时在需求下挂一条待接受的下属 Bug（删除需求的既有守卫用）。
function f_world(t, { id = f_ID, status = 'accepted', childBug = false } = {}) {
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  child.t_mock();
  t_installOs();
  t_installGit();
  t.after(() => { mgr.command('git').t_onRun(null); child.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.writeFileSync(`${f_ROOT}/package.json`, `${f_MANIFEST}\n`);
  f_write(f_ROOT, 'node_modules/.keep', '');
  f_seedItem(id, status);
  if (childBug) {
    f_write(f_ROOT, `${f_itemRel(id)}/bugs/${f_CHILD_BUG_ID}/README.md`, `# ${f_CHILD_BUG_ID} 下属缺陷\n\n## 现象\n\n挂在需求下的示例缺陷，说明文字足够长。\n`);
    fs.writeFileSync(f_statusFile(f_CHILD_BUG_ID), JSON.stringify({
      id: f_CHILD_BUG_ID, type: 'bug', title: '下属缺陷', status: 'submitted', parent: id, owner: null,
      createdAt: '2026-11-26T00:00:00.000Z', updatedAt: '2026-11-26T00:00:00.000Z',
      agentCompletedAt: null, lastReport: null, history: [],
    }));
  }
  const gitFace = i_gitFace(f_ROOT);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  gitFace.i_run(['init', '-b', 'dev']);
  gitFace.i_run(['add', '-A', '--', '.']);
  gitFace.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git: gitFace };
}

// 私有：让一条已接受条目带上工作区并回到待接受——批量完善领取（创建工作区）、按 finish 收尾
//（release 释放运行；done 交无红灯回执），再由人工驳回回待接受。parkFault 为真时释放运行的
// 停放提交被 Git 拒绝，工作区里的改动保持未提交形态。返回 atb show --json 给出的工作区信息。
async function f_rejectedWithWorktree(agent, id, { edit = null, finish = 'release', parkFault = false } = {}) {
  // REQ-20261201-012：loop 世界领取即开新一轮，不再有 refine create。
  const run = await agent.json(['refine', 'next', '--by', 'r1', '--json']);
  const worktreePath = run.worktree?.path;
  if (edit) edit(worktreePath);
  if (finish === 'done') {
    await agent.call(['refine', 'done', run.runId, '--summary', '完善验证口径', '--no-red-tests', '--reason', '该夹具仅验证文件交接']);
  } else {
    // 装配：按开关直接取得注入的移除函数，finally 里调用（三元写法规则认不出移除关系）
    let undoParkFault = null;
    if (parkFault) undoParkFault = mgr.command('git').t_inject({ subcommand: 'commit', exit: 1, stderr: 'fatal: fixture: 停放提交被拒绝\n' });
    try {
      await agent.call(['refine', 'release', run.runId, '--reason', '换人重做']);
    } finally {
      if (undoParkFault) undoParkFault();
    }
  }
  await agent.call(['status', id, 'submitted']);
  return (await agent.json(['show', id])).worktree;
}

/**
 * 场景：SC-01 关联工作区干净且没有独有提交时，删除条目一并清理工作区。
 * 输入：【命令】批量完善领取已接受条目（创建工作区）后释放运行，人工驳回回待接受；atb delete。
 * 预期：删除成功；工作区目录、工作分支、书签分支、工作区记录与条目目录、状态文件一并消失；dev 只新增一条删除留痕提交，输出说明已清理工作区并给出路径。
 * 单号：REQ-20261126-005。
 */
test('SC-01 关联工作区干净且没有独有提交时，删除条目一并清理工作区', async function testDeleteCleansCleanWorktree(t) {
  const { agent, git } = f_world(t);
  const worktree = await f_rejectedWithWorktree(agent, f_ID);
  // 基线：条目在待接受，工作区、工作分支、书签分支与记录都在，书签指向 dev 最新提交
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  assert.equal(JSON.parse(fs.readFileSync(f_statusFile(f_ID), 'utf8')).status, 'submitted', '基线：条目应已回到待接受');
  assert.equal(fs.existsSync(worktree.path), true, '基线：工作区目录应存在');
  assert.equal(f_refStatus(git, f_workRef(f_ID)), 0, '基线：工作分支应存在');
  assert.equal(f_refStatus(git, f_bookmarkRef(f_ID)), 0, '基线：书签分支应存在');
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：从命令行删除这条待接受条目
  const result = await agent.run(['delete', f_ID]);
  // 预期 1：删除成功
  assert.equal(result.code, 0, `删除应成功：${result.err || result.out}`);
  // 预期 2：工作区目录、工作分支、书签分支与工作区记录一并清理
  assert.equal(fs.existsSync(worktree.path), false, '工作区目录应随条目一并删除');
  assert.equal(f_record(f_ID), null, '工作区记录应删除');
  assert.equal(f_refStatus(git, f_workRef(f_ID)), 1, '工作分支应删除');
  assert.equal(f_refStatus(git, f_bookmarkRef(f_ID)), 1, '书签分支应删除');
  // 预期 3：条目目录与状态文件删除（原有行为不变）
  assert.equal(fs.existsSync(`${f_ROOT}/${f_itemRel(f_ID)}`), false, '条目目录应删除');
  assert.equal(fs.existsSync(f_statusFile(f_ID)), false, '状态文件应删除');
  // 预期 4：输出说明工作区已清理并给出工作区路径
  assert.match(result.out, /已清理[^\n]*工作区/, `输出应说明已清理工作区：${result.out}`);
  assert.ok(result.out.includes(worktree.path), `输出应给出被清理的工作区路径：${result.out}`);
  // 预期 5：dev 只新增一条删除留痕提交，工作区清理不产生别的提交
  const commits = git.i_log();
  assert.equal(commits.at(-1).subject, `doc: 删除待接受条目 ${f_ID}`, 'dev 最新提交应是删除留痕');
  assert.equal(commits.filter((commit) => commit.hash !== devBefore).length, 1, 'dev 应只新增这一条提交');
});

/**
 * 场景：SC-02 工作区有未提交改动时阻止删除，人工丢弃改动后可以从原入口重试。
 * 输入：【命令】批量完善领取后在工作区改一份已跟踪文档、留一个未跟踪文件，释放运行时停放提交被 Git 拒绝，人工驳回；atb delete。【文件】人工还原文档、删掉未跟踪文件；再次 atb delete。
 * 预期：第一次删除失败并说明有未提交改动、给出工作区路径与重试指引；条目文档、状态、工作区里的文件、工作区记录、dev 全部不变，没有删除留痕提交。处理后重试成功，工作区与条目一并清理。
 * 单号：REQ-20261126-005。
 */
test('SC-02 工作区有未提交改动时阻止删除，人工丢弃改动后可重试', async function testUncommittedChangesBlockDelete(t) {
  const { agent, git } = f_world(t);
  const readmeRel = `${f_itemRel(f_ID)}/README.md`;
  const readmeBefore = fs.readFileSync(`${f_ROOT}/${readmeRel}`, 'utf8');
  const worktree = await f_rejectedWithWorktree(agent, f_ID, {
    parkFault: true,
    edit: (wt) => {
      f_write(wt, 'notes.txt', '工作区里没提交的草稿\n');
      fs.appendFileSync(path.join(wt, readmeRel), '\n工作区里没提交的补充。\n');
    },
  });
  // 基线：工作区里有一处修改和一个未跟踪文件
  const dirty = f_gitAt(worktree.path, ['status', '--porcelain']).stdout;
  assert.match(dirty, /^\?\? notes\.txt$/m, '基线：工作区里应有未跟踪文件');
  assert.match(dirty, /^ M agent-team-board\/data\/requirements\/REQ-20261008-001\/README\.md$/m, '基线：工作区里应有已跟踪文档的修改');
  const treeBefore = f_tree(worktree.path);
  const statusBefore = fs.readFileSync(f_statusFile(f_ID), 'utf8');
  const recordBefore = f_record(f_ID);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：从命令行删除
  const blocked = await agent.run(['delete', f_ID]);
  const text = blocked.out + blocked.err;
  // 预期 1：删除失败，说明未提交改动、工作区路径，并提示已保留、可重试
  assert.notEqual(blocked.code, 0, '工作区有未提交改动时删除应被阻止');
  assert.match(text, /未提交改动/, `应说明工作区有未提交改动：${text}`);
  assert.ok(text.includes(worktree.path), `应给出工作区路径：${text}`);
  assert.match(text, /保留/, `应说明条目与工作区已保留：${text}`);
  assert.match(text, /重试/, `应提示处理后可重试：${text}`);
  // 预期 2：条目文档与状态原样
  assert.equal(fs.readFileSync(`${f_ROOT}/${readmeRel}`, 'utf8'), readmeBefore, '被阻止的删除不得改动条目文档');
  assert.equal(fs.readFileSync(f_statusFile(f_ID), 'utf8'), statusBefore, '被阻止的删除不得改写条目状态文件');
  // 预期 3：工作区里的文件一个不少、内容不变
  assert.deepEqual(f_tree(worktree.path), treeBefore, '被阻止的删除不得改动工作区里的任何文件');
  // 预期 4：工作区记录还在，位置、分支、状态不变
  const recordAfter = f_record(f_ID);
  assert.equal(recordAfter?.path, recordBefore.path, '被阻止的删除不得删除工作区记录或改变工作区位置');
  assert.equal(recordAfter?.branch, recordBefore.branch, '被阻止的删除不得改变工作分支');
  assert.equal(recordAfter?.state, recordBefore.state, '被阻止的删除不得改变工作区状态');
  // 预期 5：dev 不变，没有删除留痕提交
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '被阻止的删除不得改变 dev');
  assert.equal(git.i_log().some((commit) => commit.subject.includes('删除待接受条目')), false, '被阻止的删除不得产生删除留痕提交');
  // 输入：人工丢弃改动（还原文档、删掉未跟踪文件）后，从同一入口重试
  fs.writeFileSync(path.join(worktree.path, readmeRel), readmeBefore);
  fs.unlinkSync(path.join(worktree.path, 'notes.txt'));
  assert.equal(f_gitAt(worktree.path, ['status', '--porcelain']).stdout, '', '前置：人工丢弃改动后工作区应干净');
  const retried = await agent.run(['delete', f_ID]);
  // 预期 6：重试成功，条目与工作区一并清理
  assert.equal(retried.code, 0, `处理后的重试应成功：${retried.err || retried.out}`);
  assert.equal(fs.existsSync(`${f_ROOT}/${f_itemRel(f_ID)}`), false, '重试成功后条目目录应删除');
  assert.equal(fs.existsSync(worktree.path), false, '重试成功后工作区目录应删除');
  assert.equal(f_record(f_ID), null, '重试成功后工作区记录应删除');
  assert.equal(f_refStatus(git, f_workRef(f_ID)), 1, '重试成功后工作分支应删除');
});

/**
 * 场景：SC-03 工作区有尚未合入目标分支的独有提交时阻止删除，并指出是哪些分支。
 * 输入：【命令】批量完善领取后在工作区写一份用例、补充条目说明，交无红灯回执（改动被停放提交到工作分支与书签分支），人工驳回；atb delete。【Git】人工把工作分支重置到 dev 并删除书签分支；再次 atb delete。
 * 预期：第一次删除失败并说明有独有提交、列出书签分支、给出工作区路径；工作区干净且文件原样，条目、状态、记录、分支、dev 都不变。处理后重试成功。
 * 单号：REQ-20261126-005。
 */
test('SC-03 工作区有未合入目标分支的独有提交时阻止删除', async function testUniqueCommitsBlockDelete(t) {
  const { agent, git } = f_world(t);
  const readmeRel = `${f_itemRel(f_ID)}/README.md`;
  const worktree = await f_rejectedWithWorktree(agent, f_ID, {
    finish: 'done',
    edit: (wt) => {
      f_write(wt, 'scripts/tests/analysis.fixture.mjs', '// 本单的分析用例。\n');
      fs.appendFileSync(path.join(wt, readmeRel), '\n分析补充了验证口径。\n');
    },
  });
  // 基线：工作区干净，书签分支指向一个不在 dev 上的提交
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  assert.equal(f_gitAt(worktree.path, ['status', '--porcelain']).stdout, '', '基线：停放后工作区应是干净的');
  const bookmark = worktree.bookmark;
  assert.equal(typeof bookmark, 'string', '基线：停放后应有书签分支');
  assert.notEqual(git.i_run(['merge-base', '--is-ancestor', bookmark, 'dev']).status, 0, '基线：书签分支应有未合入 dev 的提交');
  const readmeBoardBefore = fs.readFileSync(`${f_ROOT}/${readmeRel}`, 'utf8');
  const treeBefore = f_tree(worktree.path);
  const statusBefore = fs.readFileSync(f_statusFile(f_ID), 'utf8');
  const recordBefore = f_record(f_ID);
  const workTipBefore = git.i_run(['rev-parse', f_workRef(f_ID)]).stdout;
  const bookmarkTipBefore = git.i_run(['rev-parse', bookmark]).stdout;
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：从命令行删除
  const blocked = await agent.run(['delete', f_ID]);
  const text = blocked.out + blocked.err;
  // 预期 1：删除失败，说明有独有提交、指出书签分支、给出工作区路径与重试指引
  assert.notEqual(blocked.code, 0, '工作区有独有提交时删除应被阻止');
  assert.match(text, /独有提交/, `应说明工作区有未合入的独有提交：${text}`);
  assert.ok(text.includes(bookmark), `应指出有独有提交的分支：${text}`);
  assert.ok(text.includes(worktree.path), `应给出工作区路径：${text}`);
  assert.match(text, /重试/, `应提示处理后可重试：${text}`);
  // 预期 2：条目文档、状态与工作区里的分析产出原样
  assert.equal(fs.readFileSync(`${f_ROOT}/${readmeRel}`, 'utf8'), readmeBoardBefore, '被阻止的删除不得改动看板目录里的条目说明');
  assert.equal(fs.readFileSync(f_statusFile(f_ID), 'utf8'), statusBefore, '被阻止的删除不得改写条目状态文件');
  assert.equal(fs.readFileSync(path.join(worktree.path, 'scripts/tests/analysis.fixture.mjs'), 'utf8'), '// 本单的分析用例。\n', '被阻止的删除不得删除工作区里的分析产出');
  assert.deepEqual(f_tree(worktree.path), treeBefore, '被阻止的删除不得改动工作区里的任何文件');
  // 预期 3：记录、工作分支与书签分支的指向都不变
  assert.equal(f_record(f_ID)?.bookmark, recordBefore.bookmark, '被阻止的删除不得改变工作区记录的书签');
  assert.equal(git.i_run(['rev-parse', f_workRef(f_ID)]).stdout, workTipBefore, '被阻止的删除不得移动或删除工作分支');
  assert.equal(git.i_run(['rev-parse', bookmark]).stdout, bookmarkTipBefore, '被阻止的删除不得移动或删除书签分支');
  // 预期 4：dev 不变，没有删除留痕提交
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '被阻止的删除不得改变 dev');
  assert.equal(git.i_log().some((commit) => commit.subject.includes('删除待接受条目')), false, '被阻止的删除不得产生删除留痕提交');
  // 输入：人工放弃这份分析产出（工作分支重置到 dev、删除书签分支）后，从同一入口重试
  assert.equal(f_gitAt(worktree.path, ['reset', '--hard', 'dev']).status, 0, '前置：工作分支应能重置到 dev');
  assert.equal(git.i_run(['update-ref', '-d', `refs/heads/${bookmark}`, bookmarkTipBefore.trim()]).status, 0, '前置：书签分支应能删除');
  const retried = await agent.run(['delete', f_ID]);
  // 预期 5：重试成功，条目与工作区一并清理
  assert.equal(retried.code, 0, `处理后的重试应成功：${retried.err || retried.out}`);
  assert.equal(fs.existsSync(`${f_ROOT}/${f_itemRel(f_ID)}`), false, '重试成功后条目目录应删除');
  assert.equal(fs.existsSync(worktree.path), false, '重试成功后工作区目录应删除');
  assert.equal(f_record(f_ID), null, '重试成功后工作区记录应删除');
  assert.equal(f_refStatus(git, f_workRef(f_ID)), 1, '重试成功后工作分支应删除');
});

/**
 * 场景：SC-04 Git 拒绝清理工作区时阻止删除，故障排除后可重试。
 * 输入：【命令】按 SC-01 让条目带上干净的工作区并回到待接受；注入 Git worktree 命令失败后 atb delete；撤销故障后再次 atb delete。
 * 预期：第一次删除失败并带回 Git 的错误信息与工作区路径；条目、状态、工作区目录与记录都不变，dev 不变。撤销故障后重试成功，条目与工作区一并清理。
 * 单号：REQ-20261126-005。
 */
test('SC-04 Git 拒绝清理工作区时阻止删除，故障排除后可重试', async function testGitRefusalBlocksDelete(t) {
  const { agent, git } = f_world(t);
  const worktree = await f_rejectedWithWorktree(agent, f_ID);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  const treeBefore = f_tree(worktree.path);
  const statusBefore = fs.readFileSync(f_statusFile(f_ID), 'utf8');
  const recordBefore = f_record(f_ID);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：Git 的 worktree 命令全部失败时删除
  const undoFault = mgr.command('git').t_inject({ subcommand: 'worktree', exit: 128, stderr: 'fatal: fixture: worktree remove denied\n' });
  let blocked;
  try {
    blocked = await agent.run(['delete', f_ID]);
  } finally { undoFault(); }
  const text = blocked.out + blocked.err;
  // 预期 1：删除失败，带回 Git 的错误信息与工作区路径
  assert.notEqual(blocked.code, 0, 'Git 拒绝清理时删除应被阻止');
  assert.ok(text.includes('worktree remove denied'), `应带回 Git 的错误信息：${text}`);
  assert.ok(text.includes(worktree.path), `应给出工作区路径：${text}`);
  assert.match(text, /重试/, `应提示处理后可重试：${text}`);
  // 预期 2：条目、状态、工作区目录里的文件与记录都不变
  assert.equal(fs.existsSync(`${f_ROOT}/${f_itemRel(f_ID)}`), true, '被阻止的删除不得移除条目目录');
  assert.equal(fs.readFileSync(f_statusFile(f_ID), 'utf8'), statusBefore, '被阻止的删除不得改写条目状态文件');
  assert.deepEqual(f_tree(worktree.path), treeBefore, '被阻止的删除不得改动工作区里的任何文件');
  assert.equal(f_record(f_ID)?.path, recordBefore.path, '被阻止的删除不得删除工作区记录');
  assert.equal(f_refStatus(git, f_workRef(f_ID)), 0, '被阻止的删除不得删除工作分支');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '被阻止的删除不得改变 dev');
  // 输入：撤销故障后从同一入口重试
  const retried = await agent.run(['delete', f_ID]);
  // 预期 3：重试成功，条目与工作区一并清理
  assert.equal(retried.code, 0, `故障排除后的重试应成功：${retried.err || retried.out}`);
  assert.equal(fs.existsSync(`${f_ROOT}/${f_itemRel(f_ID)}`), false, '重试成功后条目目录应删除');
  assert.equal(fs.existsSync(worktree.path), false, '重试成功后工作区目录应删除');
  assert.equal(f_record(f_ID), null, '重试成功后工作区记录应删除');
  assert.equal(f_refStatus(git, f_workRef(f_ID)), 1, '重试成功后工作分支应删除');
});

/**
 * 场景：SC-05 工作区目录无效时阻止删除，人工清走目录后可重试。
 * 输入：【命令】按 SC-01 让条目带上干净的工作区并回到待接受；【文件】删掉工作区里的 Git 指针文件、留一个别的文件（目录还在但不再是工作区）；atb delete；人工删掉整个目录后再次 atb delete。
 * 预期：第一次删除失败并提示工作区目录无效、给出路径；条目、状态、残留文件与记录都不变。人工删掉目录后重试成功：遗留的分支与记录一并清掉，条目删除。
 * 单号：REQ-20261126-005。
 */
test('SC-05 工作区目录无效时阻止删除，人工清走目录后可重试', async function testInvalidWorktreeDirBlocksDelete(t) {
  const { agent, git } = f_world(t);
  const worktree = await f_rejectedWithWorktree(agent, f_ID);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  fs.rmSync(path.join(worktree.path, '.git'));
  fs.writeFileSync(path.join(worktree.path, 'leftover.txt'), '不是工作区的残留内容\n');
  const statusBefore = fs.readFileSync(f_statusFile(f_ID), 'utf8');
  const recordBefore = f_record(f_ID);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：目录已不是有效工作区时删除
  const blocked = await agent.run(['delete', f_ID]);
  const text = blocked.out + blocked.err;
  // 预期 1：删除失败，提示工作区目录无效并给出路径
  assert.notEqual(blocked.code, 0, '工作区目录无效时删除应被阻止');
  assert.match(text, /工作区目录无效/, `应提示工作区目录无效：${text}`);
  assert.ok(text.includes(worktree.path), `应给出工作区路径：${text}`);
  // 预期 2：条目、状态、残留文件与记录都不变
  assert.equal(fs.existsSync(`${f_ROOT}/${f_itemRel(f_ID)}`), true, '被阻止的删除不得移除条目目录');
  assert.equal(fs.readFileSync(f_statusFile(f_ID), 'utf8'), statusBefore, '被阻止的删除不得改写条目状态文件');
  assert.equal(fs.readFileSync(path.join(worktree.path, 'leftover.txt'), 'utf8'), '不是工作区的残留内容\n', '被阻止的删除不得动目录里的残留文件');
  assert.equal(f_record(f_ID)?.path, recordBefore.path, '被阻止的删除不得删除工作区记录');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '被阻止的删除不得改变 dev');
  // 输入：人工删掉整个无效目录后，从同一入口重试
  fs.rmSync(worktree.path, { recursive: true, force: true });
  const retried = await agent.run(['delete', f_ID]);
  // 预期 3：重试成功——遗留的分支与记录一并清掉，条目删除
  assert.equal(retried.code, 0, `人工清走目录后的重试应成功：${retried.err || retried.out}`);
  assert.equal(fs.existsSync(`${f_ROOT}/${f_itemRel(f_ID)}`), false, '重试成功后条目目录应删除');
  assert.equal(f_record(f_ID), null, '目录已不在时，重试应把遗留的工作区记录一并删除');
  assert.equal(f_refStatus(git, f_workRef(f_ID)), 1, '目录已不在时，重试应把遗留的工作分支一并删除');
  assert.equal(f_refStatus(git, f_bookmarkRef(f_ID)), 1, '目录已不在时，重试应把遗留的书签分支一并删除');
});

// 私有：把条目构造回待接受现场，代替「人工依次流转 done → … → submitted」（REQ-20261210-002 修订）。
// SC-06 的上报收口已真实合回 dev 并留下 phase=committed 合回账本，人工确认完成（决定⑤⑥，SC-4）
// 与已合入条目的人工退回（决定①，SC-2）都被新规格拦截；被验证的删除清理行为不依赖这些流转本身，
// 条目回到待接受的现场由夹具按人工流转后的清理口径直接构造：状态流转留痕、清空认领人、上报标记、
// 上次上报摘要并删除认领锁（对齐退回已计划与移出计划的合并清理口径）。
function f_seedSubmitted() {
  const file = f_statusFile(f_ID);
  const st = JSON.parse(fs.readFileSync(file, 'utf8'));
  const history = Array.isArray(st.history) ? st.history : [];
  history.push({
    at: new Date().toISOString(),
    from: 'in-progress',
    to: 'submitted',
    by: 'fixture',
    note: '夹具构造条目回到待接受的现场（新规格下人工完成与已合入退回被拦截，REQ-20261210-002）',
  });
  fs.writeFileSync(file, JSON.stringify({
    ...st,
    status: 'submitted',
    owner: null,
    agentCompletedAt: null,
    lastReport: null,
    updatedAt: new Date().toISOString(),
    history,
  }, null, 2));
  fs.rmSync(`${f_BOARD}/runtime/.locks/${f_ID}.lock`, { force: true });
}

/**
 * 场景：SC-06 已合回但清理待处理的遗留记录随条目删除一并清掉。
 * 输入：【命令】认领已计划条目并在工作区写实现，上报时 Git 拒绝删除分支引用（代码已合回 dev，工作区目录已删除，记录停在「清理待处理」）；条目回到待接受（原人工依次流转被 REQ-20261210-002 拦截，由夹具构造）；atb delete。
 * 预期：删除成功；遗留的工作区记录与工作分支清掉，条目目录与状态文件删除；dev 除删除留痕外没有新增提交，合回的三组提交原样保留。
 * 单号：REQ-20261126-005。
 */
test('SC-06 已合回但清理待处理的遗留记录随条目删除一并清掉', async function testCleanupPendingLeftoverRemovedWithItem(t) {
  const { agent, git } = f_world(t, { status: 'planned' });
  // 输入：认领、写实现；上报时让删除分支引用的 Git 命令失败
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = (await agent.json(['show', f_ID])).worktree;
  assert.equal(typeof worktree?.path, 'string', '认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）');
  f_write(worktree.path, 'src/fix.js', 'export const fix = 1;\n');
  const undoFault = mgr.command('git').t_inject({ subcommand: 'update-ref', exit: 1, stderr: 'fatal: fixture: 引用被占用\n' });
  let report;
  try {
    report = await agent.run(['report', f_ID, '--summary', '完成', '--by', 'w1']);
  } finally { undoFault(); }
  assert.equal(report.code, 0, `上报本身应完成：${report.err || report.out}`);
  // 基线：代码已合回 dev，工作区目录已删除，记录停在清理待处理，工作分支还在
  assert.equal(fs.existsSync(worktree.path), false, '基线：合回后工作区目录应已删除');
  assert.equal(f_record(f_ID)?.state, 'cleanup-pending', '基线：工作区记录应停在清理待处理');
  assert.equal(f_refStatus(git, f_workRef(f_ID)), 0, '基线：被 Git 拒绝删除的工作分支应还在');
  assert.equal(git.i_run(['show', 'HEAD:src/fix.js']).stdout, 'export const fix = 1;\n', '基线：实现应已合回 dev');
  const mergedCommits = git.i_log();
  // 输入：条目回到待接受的现场（原「人工依次确认完成 → 驳回完成 → 退回已计划 → 移出计划 →
  // 驳回接受」被 REQ-20261210-002 拦截，驳回完成入口又随 REQ-20261210-012 取消，
  // 由夹具按人工流转后的清理口径构造）
  f_seedSubmitted();
  assert.equal(JSON.parse(fs.readFileSync(f_statusFile(f_ID), 'utf8')).status, 'submitted', '前置：条目应已回到待接受');
  // 输入：从命令行删除
  const result = await agent.run(['delete', f_ID]);
  // 预期 1：删除成功，条目目录与状态文件删除
  assert.equal(result.code, 0, `删除应成功：${result.err || result.out}`);
  assert.equal(fs.existsSync(`${f_ROOT}/${f_itemRel(f_ID)}`), false, '条目目录应删除');
  assert.equal(fs.existsSync(f_statusFile(f_ID)), false, '状态文件应删除');
  // 预期 2：遗留的工作区记录与工作分支一并清掉
  assert.equal(f_record(f_ID), null, '遗留的工作区记录应随条目删除一并清掉');
  assert.equal(f_refStatus(git, f_workRef(f_ID)), 1, '遗留的工作分支应随条目删除一并清掉');
  // 预期 3：dev 上合回的提交原样保留，只新增一条删除留痕
  const commits = git.i_log();
  assert.deepEqual(commits.slice(0, mergedCommits.length).map((commit) => commit.hash), mergedCommits.map((commit) => commit.hash), '合回的提交不得被改写');
  assert.equal(commits.length, mergedCommits.length + 1, 'dev 应只新增删除留痕这一条提交');
  assert.equal(commits.at(-1).subject, `doc: 删除待接受条目 ${f_ID}`, 'dev 最新提交应是删除留痕');
});

/**
 * 场景：SC-07 Bug 条目与需求同口径：删除时一并清理关联工作区。
 * 输入：【命令】对一条已接受的独立 Bug 走与 SC-01 相同的流程后 atb delete。
 * 预期：删除成功；Bug 条目目录与状态文件删除，工作区目录、工作分支、书签分支与记录一并清理，dev 只新增一条删除留痕提交。
 * 单号：REQ-20261126-005。
 */
test('SC-07 Bug 条目删除时一并清理关联工作区', async function testBugDeleteCleansWorktree(t) {
  const { agent, git } = f_world(t, { id: f_BUG_ID });
  const worktree = await f_rejectedWithWorktree(agent, f_BUG_ID);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  assert.equal(JSON.parse(fs.readFileSync(f_statusFile(f_BUG_ID), 'utf8')).status, 'submitted', '基线：Bug 应已回到待接受');
  assert.equal(f_refStatus(git, f_bookmarkRef(f_BUG_ID)), 0, '基线：书签分支应存在');
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：从命令行删除这条待接受的 Bug
  const result = await agent.run(['delete', f_BUG_ID]);
  // 预期 1：删除成功
  assert.equal(result.code, 0, `删除应成功：${result.err || result.out}`);
  // 预期 2：工作区目录、工作分支、书签分支与记录一并清理
  assert.equal(fs.existsSync(worktree.path), false, '工作区目录应随条目一并删除');
  assert.equal(f_record(f_BUG_ID), null, '工作区记录应删除');
  assert.equal(f_refStatus(git, f_workRef(f_BUG_ID)), 1, '工作分支应删除');
  assert.equal(f_refStatus(git, f_bookmarkRef(f_BUG_ID)), 1, '书签分支应删除');
  // 预期 3：Bug 条目目录与状态文件删除
  assert.equal(fs.existsSync(`${f_ROOT}/${f_itemRel(f_BUG_ID)}`), false, 'Bug 条目目录应删除');
  assert.equal(fs.existsSync(f_statusFile(f_BUG_ID)), false, 'Bug 状态文件应删除');
  // 预期 4：输出说明工作区已清理
  assert.match(result.out, /已清理[^\n]*工作区/, `输出应说明已清理工作区：${result.out}`);
  // 预期 5：dev 只新增一条删除留痕提交
  const commits = git.i_log();
  assert.equal(commits.at(-1).subject, `doc: 删除待接受条目 ${f_BUG_ID}`, 'dev 最新提交应是删除留痕');
  assert.equal(commits.filter((commit) => commit.hash !== devBefore).length, 1, 'dev 应只新增这一条提交');
});

/**
 * 场景：护栏（不登记为条目用例）需求还有下属 Bug 时删除被拒，条目与工作区都原样。
 * 输入：【命令】按 SC-01 让带下属 Bug 的需求带上干净的工作区并回到待接受；atb delete。
 * 预期：删除失败并说明还有下属 Bug（既有的删除守卫先于工作区清理生效）；条目目录、状态文件、工作区目录、工作分支与记录都原样，dev 不变。
 * 单号：REQ-20261126-005。
 */
test('护栏 需求还有下属 Bug 时删除被拒且不动工作区', async function testChildBugGuardKeepsWorktree(t) {
  const { agent, git } = f_world(t, { childBug: true });
  const worktree = await f_rejectedWithWorktree(agent, f_ID);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  const statusBefore = fs.readFileSync(f_statusFile(f_ID), 'utf8');
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：从命令行删除这条还有下属 Bug 的需求
  const refused = await agent.run(['delete', f_ID]);
  // 预期：删除被拒并说明原因；条目与工作区都原样
  assert.notEqual(refused.code, 0, '还有下属 Bug 的需求不能删除');
  assert.match(refused.out + refused.err, /下属 Bug/, '应说明还有下属 Bug');
  assert.equal(fs.existsSync(`${f_ROOT}/${f_itemRel(f_ID)}`), true, '被拒的删除不得移除条目目录');
  assert.equal(fs.readFileSync(f_statusFile(f_ID), 'utf8'), statusBefore, '被拒的删除不得改写条目状态文件');
  assert.equal(fs.existsSync(worktree.path), true, '被拒的删除不得清理工作区目录');
  assert.equal(f_refStatus(git, f_workRef(f_ID)), 0, '被拒的删除不得删除工作分支');
  assert.equal(f_record(f_ID)?.path, worktree.path, '被拒的删除不得删除工作区记录');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '被拒的删除不得改变 dev');
});
