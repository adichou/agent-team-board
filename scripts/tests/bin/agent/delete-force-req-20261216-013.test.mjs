// REQ-20261216-013 强制删除有条目工作区的条目（atb delete --force）的命令行黑盒用例。
// 场景承接 REQ-20261126-005：待接受条目带工作区时删除被四种核对拦截（未提交改动 / 未合入独有提交 /
// 目录无效 / Git 失败），本单给前三类加显式强制放行。条目经真实批量完善领取（refine next）取得工作区，
// 再由人工驳回回待接受；覆盖：三种被拦现场 --force 一次删净、Bug 条目同口径；强制不放宽其余守卫
//（非待接受、下属 Bug、Git 硬故障照旧拦截）与无工作区时等价普通删除（护栏，不登记）。atb 经 lite
// 虚拟 node 子进程执行真实入口，Git 走内存 Git，项目数据只落 lite 内存卷；工作区路径取自
// atb show --json 的 worktree 字段，不写死目录约定。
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
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-delete-force-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261008-001';
const f_BUG_ID = 'BUG-20261008-001';
const f_CHILD_BUG_ID = 'BUG-20261008-002';
const f_TITLE = '强制删除带工作区示例';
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

// 私有：目录内容快照（相对路径 → 文本内容），只读，用于核对文件没有被改动。
function f_tree(dir) {
  const out = {};
  const walk = (rel) => {
    for (const entry of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(childRel);
      else out[childRel] = fs.readFileSync(path.join(dir, childRel), 'utf8');
    }
  };
  walk('');
  return out;
}

// 私有：写一条条目的文档与状态文件（需求三份文档，Bug 两份；文案不含界面关键词）。
function f_seedItem(id, status) {
  const title = `${f_TITLE} ${id}`;
  const readme = id.startsWith('BUG')
    ? `# ${id} ${title}\n\n## 现象\n\n这是一条用于验证强制删除带工作区条目的示例缺陷，说明文字足够长。\n\n## 复现步骤\n\n1. 准备一条已创建工作区的缺陷。\n\n## 预期行为\n\n强制删除后条目与工作区一并清理，说明文字足够长。\n`
    : `# ${id} ${title}\n\n## 背景\n\n这是一条用于验证强制删除带工作区条目的示例需求，说明文字足够长。\n\n## 痛点\n\n工作区有未交付内容时删除被拦，手工清场繁琐，说明文字足够长。\n\n## 规格\n\n提供显式强制删除入口一次删净条目与工作区，说明文字足够长。\n`;
  f_write(f_ROOT, `${f_itemRel(id)}/README.md`, readme);
  f_write(f_ROOT, `${f_itemRel(id)}/design.md`, `# 设计 — ${id}\n\n示例设计说明。\n`);
  if (!id.startsWith('BUG')) {
    f_write(f_ROOT, `${f_itemRel(id)}/test-cases.md`, `# 测试用例 — ${id}\n\n## 用例统计\n\n示例：暂无可执行用例。\n`);
  }
  fs.writeFileSync(f_statusFile(id), JSON.stringify({
    id, type: id.startsWith('BUG') ? 'bug' : 'requirement', title, status, parent: null, owner: null,
    createdAt: '2026-12-16T00:00:00.000Z', updatedAt: '2026-12-16T00:00:00.000Z',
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
      createdAt: '2026-12-16T00:00:00.000Z', updatedAt: '2026-12-16T00:00:00.000Z',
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
//（release 释放运行；done 交无红灯回执，改动被停放提交），再由人工驳回回待接受。parkFault 为真时
// 释放运行的停放提交被 Git 拒绝，工作区里的改动保持未提交形态。返回 atb show --json 给出的工作区信息。
async function f_rejectedWithWorktree(agent, id, { edit = null, finish = 'release', parkFault = false } = {}) {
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

// 私有：强制删除成功的共同核对——条目、工作区四样全清，dev 只新增一条删除留痕，输出标明强制并给出路径。
function f_assertForceDeleted({ result, git, worktree, devBefore, id }) {
  // 预期：删除成功，输出标明强制删除并给出被清理的工作区路径
  assert.equal(result.code, 0, `--force 应跳过内容级核对完成删除：${result.err || result.out}`);
  assert.match(result.out, /已强制删除/, `输出应标明是强制删除：${result.out}`);
  assert.ok(result.out.includes(worktree.path), `输出应给出被清理的工作区路径：${result.out}`);
  // 预期：工作区目录、工作分支、书签分支与工作区记录一并清理
  assert.equal(fs.existsSync(worktree.path), false, '工作区目录应随条目一并删除');
  assert.equal(f_record(id), null, '工作区记录应删除');
  assert.equal(f_refStatus(git, f_workRef(id)), 1, '工作分支应删除');
  assert.equal(f_refStatus(git, f_bookmarkRef(id)), 1, '书签分支应删除');
  // 预期：条目目录与状态文件删除（原有行为不变）
  assert.equal(fs.existsSync(`${f_ROOT}/${f_itemRel(id)}`), false, '条目目录应删除');
  assert.equal(fs.existsSync(f_statusFile(id)), false, '状态文件应删除');
  // 预期：dev 只新增一条删除留痕提交
  const commits = git.i_log();
  assert.equal(commits.at(-1).subject, `doc: 删除待接受条目 ${id}`, 'dev 最新提交应是删除留痕');
  assert.equal(commits.filter((commit) => commit.hash !== devBefore).length, 1, 'dev 应只新增这一条提交');
}

/**
 * 场景：SC-01 工作区有未提交改动时，atb delete --force 放弃改动一次删净条目与工作区。
 * 输入：【命令】批量完善领取已接受条目（创建工作区）后，在工作区改一份已跟踪文档、留一个未跟踪文件，释放运行时停放提交被 Git 拒绝（改动保持未提交），人工驳回回待接受；atb delete --force。
 * 预期：删除成功；输出标明强制删除并给出工作区路径；工作区目录（含未提交内容）、工作分支、书签分支、工作区记录、条目目录与状态文件全部消失；dev 只新增一条删除留痕提交。
 * 单号：REQ-20261216-013。
 */
test('SC-01 未提交改动的条目 --force 一次删净', async function testForceDeletesDirtyWorktree(t) {
  const { agent, git } = f_world(t);
  const readmeRel = `${f_itemRel(f_ID)}/README.md`;
  const worktree = await f_rejectedWithWorktree(agent, f_ID, {
    parkFault: true,
    edit: (wt) => {
      f_write(wt, 'notes.txt', '工作区里没提交的草稿\n');
      fs.appendFileSync(path.join(wt, readmeRel), '\n工作区里没提交的补充。\n');
    },
  });
  // 基线：条目在待接受，工作区里有一处修改和一个未跟踪文件
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  assert.equal(JSON.parse(fs.readFileSync(f_statusFile(f_ID), 'utf8')).status, 'submitted', '基线：条目应已回到待接受');
  assert.match(f_gitAt(worktree.path, ['status', '--porcelain']).stdout, /^\?\? notes\.txt$/m, '基线：工作区里应有未跟踪文件');
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：从命令行强制删除
  const result = await agent.run(['delete', f_ID, '--force']);
  // 预期：一次删净（共同核对见 helper）
  f_assertForceDeleted({ result, git, worktree, devBefore, id: f_ID });
});

/**
 * 场景：SC-02 工作分支与书签分支有未合入目标分支的独有提交时，--force 放弃提交一次删净。
 * 输入：【命令】批量完善领取后在工作区写一份分析用例、补充条目说明，交无红灯回执（改动被停放提交到工作分支与书签分支），人工驳回回待接受；atb delete --force。
 * 预期：删除成功；书签分支上的独有提交随分支一并消失；工作区目录、两条分支、记录、条目目录与状态文件全部消失；dev 只新增一条删除留痕提交；输出标明强制删除并给出路径。
 * 单号：REQ-20261216-013。
 */
test('SC-02 有未合入独有提交的条目 --force 一次删净', async function testForceDeletesUniqueCommits(t) {
  const { agent, git } = f_world(t);
  const readmeRel = `${f_itemRel(f_ID)}/README.md`;
  const worktree = await f_rejectedWithWorktree(agent, f_ID, {
    finish: 'done',
    edit: (wt) => {
      f_write(wt, 'scripts/tests/analysis.fixture.mjs', '// 本单的分析用例。\n');
      fs.appendFileSync(path.join(wt, readmeRel), '\n分析补充了验证口径。\n');
    },
  });
  // 基线：条目在待接受，工作区干净，书签分支指向一个不在 dev 上的提交
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  assert.equal(f_gitAt(worktree.path, ['status', '--porcelain']).stdout, '', '基线：停放后工作区应是干净的');
  const bookmark = worktree.bookmark;
  assert.equal(typeof bookmark, 'string', '基线：停放后应有书签分支');
  assert.notEqual(git.i_run(['merge-base', '--is-ancestor', bookmark, 'dev']).status, 0, '基线：书签分支应有未合入 dev 的提交');
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：从命令行强制删除
  const result = await agent.run(['delete', f_ID, '--force']);
  // 预期：一次删净（含书签分支上的独有提交——分支删除即放弃，不要求合入）
  f_assertForceDeleted({ result, git, worktree, devBefore, id: f_ID });
});

/**
 * 场景：SC-03 工作区目录无效（.git 指针失效、目录里留有别的文件）时，--force 连同残留内容一起删净。
 * 输入：【命令】按干净流程让条目带上工作区并回到待接受；【文件】删掉工作区的 .git 指针文件、留一个别的文件；atb delete --force。
 * 预期：删除成功；残留目录连同其中的文件一起消失，遗留的工作分支、书签分支与工作区记录一并清掉；条目目录与状态文件删除；dev 只新增一条删除留痕提交；输出标明强制删除并给出路径。
 * 单号：REQ-20261216-013。
 */
test('SC-03 目录无效的条目 --force 连残留一起删净', async function testForceDeletesInvalidWorktreeDir(t) {
  const { agent, git } = f_world(t);
  const worktree = await f_rejectedWithWorktree(agent, f_ID);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  fs.rmSync(path.join(worktree.path, '.git'));
  fs.writeFileSync(path.join(worktree.path, 'leftover.txt'), '不是工作区的残留内容\n');
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：从命令行强制删除
  const result = await agent.run(['delete', f_ID, '--force']);
  // 预期：一次删净，残留文件不落盘
  f_assertForceDeleted({ result, git, worktree, devBefore, id: f_ID });
  assert.equal(fs.existsSync(path.join(worktree.path, 'leftover.txt')), false, '无效目录里的残留文件应一并删除');
});

/**
 * 场景：SC-04 独立 Bug 条目与需求同口径：工作区有未提交改动时 --force 一次删净。
 * 输入：【命令】对一条已接受的独立 Bug 走与 SC-01 相同的领取—留改动—驳回流程；atb delete --force。
 * 预期：删除成功；Bug 条目目录与状态文件删除，工作区目录（含未提交内容）、两条分支与记录一并清理；dev 只新增一条删除留痕提交；输出标明强制删除并给出路径。
 * 单号：REQ-20261216-013。
 */
test('SC-04 Bug 条目 --force 一次删净', async function testBugForceDeletesDirtyWorktree(t) {
  const { agent, git } = f_world(t, { id: f_BUG_ID });
  const readmeRel = `${f_itemRel(f_BUG_ID)}/README.md`;
  const worktree = await f_rejectedWithWorktree(agent, f_BUG_ID, {
    parkFault: true,
    edit: (wt) => {
      f_write(wt, 'notes.txt', '工作区里没提交的草稿\n');
      fs.appendFileSync(path.join(wt, readmeRel), '\n工作区里没提交的补充。\n');
    },
  });
  // 基线：Bug 在待接受，工作区里有未跟踪文件
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  assert.equal(JSON.parse(fs.readFileSync(f_statusFile(f_BUG_ID), 'utf8')).status, 'submitted', '基线：Bug 应已回到待接受');
  assert.match(f_gitAt(worktree.path, ['status', '--porcelain']).stdout, /^\?\? notes\.txt$/m, '基线：工作区里应有未跟踪文件');
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：从命令行强制删除这条 Bug
  const result = await agent.run(['delete', f_BUG_ID, '--force']);
  // 预期：一次删净（共同核对见 helper）
  f_assertForceDeleted({ result, git, worktree, devBefore, id: f_BUG_ID });
});

/**
 * 场景：护栏（不登记为条目用例）非待接受条目加 --force 仍被状态守卫拒绝，现场原样。
 * 输入：【命令】已计划条目认领（创建工作区、进入开发中）后 atb delete --force。
 * 预期：删除失败并说明仅待接受可删；条目目录、状态文件、工作区目录、工作分支与记录都原样，dev 不变。
 * 单号：REQ-20261216-013。
 */
test('护栏 非待接受条目 --force 仍被拒绝且不动现场', async function testForceDoesNotBypassStatusGuard(t) {
  const { agent, git } = f_world(t, { status: 'planned' });
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = (await agent.json(['show', f_ID])).worktree;
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  const statusBefore = fs.readFileSync(f_statusFile(f_ID), 'utf8');
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：开发中的条目强制删除
  const refused = await agent.run(['delete', f_ID, '--force']);
  // 预期：拒绝；条目与工作区都原样
  assert.notEqual(refused.code, 0, '非待接受条目加 --force 也不能删除');
  assert.match(refused.out + refused.err, /仅待接受可删/, `应说明仅待接受可删：${refused.out + refused.err}`);
  assert.equal(fs.existsSync(`${f_ROOT}/${f_itemRel(f_ID)}`), true, '被拒的删除不得移除条目目录');
  assert.equal(fs.readFileSync(f_statusFile(f_ID), 'utf8'), statusBefore, '被拒的删除不得改写条目状态文件');
  assert.equal(fs.existsSync(worktree.path), true, '被拒的删除不得清理工作区目录');
  assert.equal(f_record(f_ID)?.path, worktree.path, '被拒的删除不得删除工作区记录');
  assert.equal(f_refStatus(git, f_workRef(f_ID)), 0, '被拒的删除不得删除工作分支');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '被拒的删除不得改变 dev');
});

/**
 * 场景：护栏（不登记为条目用例）需求还有下属 Bug 时 --force 仍被既有守卫拒绝，工作区原样。
 * 输入：【命令】按干净流程让带下属 Bug 的需求带上工作区并回到待接受；atb delete --force。
 * 预期：删除失败并说明还有下属 Bug；条目目录、状态文件、工作区目录、工作分支与记录都原样，dev 不变。
 * 单号：REQ-20261216-013。
 */
test('护栏 有下属 Bug 时 --force 仍被拒绝且不动工作区', async function testForceDoesNotBypassChildBugGuard(t) {
  const { agent, git } = f_world(t, { childBug: true });
  const worktree = await f_rejectedWithWorktree(agent, f_ID);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  const statusBefore = fs.readFileSync(f_statusFile(f_ID), 'utf8');
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：带下属 Bug 的需求强制删除
  const refused = await agent.run(['delete', f_ID, '--force']);
  // 预期：拒绝；条目与工作区都原样
  assert.notEqual(refused.code, 0, '还有下属 Bug 的需求加 --force 也不能删除');
  assert.match(refused.out + refused.err, /下属 Bug/, `应说明还有下属 Bug：${refused.out + refused.err}`);
  assert.equal(fs.existsSync(`${f_ROOT}/${f_itemRel(f_ID)}`), true, '被拒的删除不得移除条目目录');
  assert.equal(fs.readFileSync(f_statusFile(f_ID), 'utf8'), statusBefore, '被拒的删除不得改写条目状态文件');
  assert.equal(fs.existsSync(worktree.path), true, '被拒的删除不得清理工作区目录');
  assert.equal(f_refStatus(git, f_workRef(f_ID)), 0, '被拒的删除不得删除工作分支');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '被拒的删除不得改变 dev');
});

/**
 * 场景：护栏（不登记为条目用例）Git 拒绝清理工作区时 --force 仍然阻止（强制不绕过 Git 硬故障）。
 * 输入：【命令】按干净流程让条目带上工作区并回到待接受；注入 Git worktree 命令失败后 atb delete --force。
 * 预期：删除失败并带回 Git 的错误信息与工作区路径；条目、状态、工作区目录与记录都不变，dev 不变。
 * 单号：REQ-20261216-013。
 */
test('护栏 Git 拒绝清理时 --force 仍被阻止', async function testForceStillBlocksOnGitFailure(t) {
  const { agent, git } = f_world(t);
  const worktree = await f_rejectedWithWorktree(agent, f_ID);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  const treeBefore = f_tree(worktree.path);
  const statusBefore = fs.readFileSync(f_statusFile(f_ID), 'utf8');
  const recordBefore = f_record(f_ID);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：Git 的 worktree 命令全部失败时强制删除
  const undoFault = mgr.command('git').t_inject({ subcommand: 'worktree', exit: 128, stderr: 'fatal: fixture: worktree remove denied\n' });
  let blocked;
  try {
    blocked = await agent.run(['delete', f_ID, '--force']);
  } finally { undoFault(); }
  const text = blocked.out + blocked.err;
  // 预期：仍被阻止，带回 Git 错误信息与路径；现场原样
  assert.notEqual(blocked.code, 0, 'Git 拒绝清理时 --force 也应被阻止');
  assert.ok(text.includes('worktree remove denied'), `应带回 Git 的错误信息：${text}`);
  assert.ok(text.includes(worktree.path), `应给出工作区路径：${text}`);
  assert.equal(fs.existsSync(`${f_ROOT}/${f_itemRel(f_ID)}`), true, '被阻止的删除不得移除条目目录');
  assert.equal(fs.readFileSync(f_statusFile(f_ID), 'utf8'), statusBefore, '被阻止的删除不得改写条目状态文件');
  assert.deepEqual(f_tree(worktree.path), treeBefore, '被阻止的删除不得改动工作区里的任何文件');
  assert.equal(f_record(f_ID)?.path, recordBefore.path, '被阻止的删除不得删除工作区记录');
  assert.equal(f_refStatus(git, f_workRef(f_ID)), 0, '被阻止的删除不得删除工作分支');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '被阻止的删除不得改变 dev');
});

/**
 * 场景：护栏（不登记为条目用例）没有工作区记录的条目加 --force 等价普通删除。
 * 输入：【命令】一条从未领取过（无工作区）的待接受条目 atb delete --force。
 * 预期：删除成功；条目目录与状态文件删除；dev 只新增一条删除留痕提交。
 * 单号：REQ-20261216-013。
 */
test('护栏 无工作区条目 --force 等价普通删除', async function testForceWithoutWorktreeDeletesNormally(t) {
  const { agent, git } = f_world(t, { status: 'submitted' });
  assert.equal(JSON.parse(fs.readFileSync(f_statusFile(f_ID), 'utf8')).status, 'submitted', '基线：条目应在待接受');
  assert.equal(f_record(f_ID), null, '基线：条目不应有工作区记录');
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：从命令行强制删除（无工作区可清理）
  const result = await agent.run(['delete', f_ID, '--force']);
  // 预期：删除成功，条目目录与状态文件删除，dev 只新增一条删除留痕
  assert.equal(result.code, 0, `删除应成功：${result.err || result.out}`);
  assert.equal(fs.existsSync(`${f_ROOT}/${f_itemRel(f_ID)}`), false, '条目目录应删除');
  assert.equal(fs.existsSync(f_statusFile(f_ID)), false, '状态文件应删除');
  const commits = git.i_log();
  assert.equal(commits.at(-1).subject, `doc: 删除待接受条目 ${f_ID}`, 'dev 最新提交应是删除留痕');
  assert.equal(commits.filter((commit) => commit.hash !== devBefore).length, 1, 'dev 应只新增这一条提交');
});
