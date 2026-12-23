// REQ-20261204-005 待测试条目人工直退已接受时「有工作区」的停放分支（命令行黑盒，AI 测试补路径）。
// README SPEC-03 只被既有 SC-03 覆盖了「无工作区」分支，这里补上：工作区带未提交改动时退回，
// 改动应提交到书签分支并记为已停放；书签提交失败时退回仍完成、现场原样保留；退回后条目能被
// 下一轮批量完善（atb refine next）在工作区里重新领取（SPEC-02）。
// 装配与 scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs 同口径：内存卷 +
// 内存 Git（支持 worktree）+ 虚拟子进程执行真实 atb 入口（package.json 的 bin 声明）；
// Git 命令集显式安装，故障经 lite-cmd-mgr 的 t_inject / t_onRun 可控注入，不靠真实磁盘与 Git。
// 「待测试」现场只播种初始条件（上报标记 + 上次上报摘要）；退回之后的全部变化由真实命令产生。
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
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-return-accepted-wt-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID_A = 'REQ-20261008-001';
const f_WIP = 'export const wip = 1;\n';
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：条目在仓库里的相对目录、状态文件、认领锁文件。
const f_itemRel = (id) => `agent-team-board/data/requirements/${id}`;
const f_statusFile = (id) => `${f_BOARD}/runtime/status/${id}.json`;
const f_lockFile = (id) => `${f_BOARD}/runtime/.locks/${id}.lock`;

function f_readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// 私有：条目夹具——三份文档由装配写入。
function f_item(id) {
  const title = `直退已接受示例 ${id}`;
  return {
    id,
    title,
    readme: `# ${id} ${title}\n\n## 背景\n\n这是一条用于验证待测试条目直接退回已接受的示例需求，说明文字足够长。\n\n## 痛点\n\n现有流程要绕两步才能交回分析，说明文字足够长。\n\n## 规格\n\n待测试条目可一步退回已接受，说明文字足够长。\n`,
  };
}

// 私有：在某个目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：装配一个独立项目：内存卷里的看板目录、一条已计划条目、dev 上的一笔基线提交。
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
  const it = f_item(f_ID_A);
  f_write(f_ROOT, `${f_itemRel(it.id)}/README.md`, it.readme);
  f_write(f_ROOT, `${f_itemRel(it.id)}/design.md`, `# 设计 — ${it.id}\n\n示例设计说明。\n`);
  f_write(f_ROOT, `${f_itemRel(it.id)}/test-cases.md`, `# 测试用例 — ${it.id}\n\n## 用例统计\n\n示例：暂无可执行用例。\n`);
  fs.writeFileSync(f_statusFile(it.id), JSON.stringify({
    id: it.id, type: 'requirement', title: it.title, status: 'planned', parent: null, owner: null,
    createdAt: '2026-12-04T00:00:00.000Z', updatedAt: '2026-12-04T00:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [],
  }));
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return {
    agent: i_createMockAgent({ projectRoot: f_ROOT }),
    human: i_createHumanTerminal({ projectRoot: f_ROOT }),
    git,
  };
}

// 私有：认领条目得到工作区，并把条目播种成「待测试」（只写上报标记与上次上报摘要两个初始条件）。
async function f_claimedReported(agent) {
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const file = f_statusFile(f_ID_A);
  const st = f_readJson(file);
  st.agentCompletedAt = '2026-12-04T10:00:00.000Z';
  st.lastReport = { at: '2026-12-04T10:00:00.000Z', coverage: null, framework: 'node:test', summary: '本单用例全绿', runId: null };
  fs.writeFileSync(file, JSON.stringify(st, null, 2) + '\n');
  return (await agent.json(['show', f_ID_A])).worktree;
}

// 私有：读条目详情里的工作区信息（atb show --json 的 worktree 字段）。
async function f_worktreeOf(agent) {
  return (await agent.json(['show', f_ID_A])).worktree;
}

/**
 * 场景：SC-19 有工作区的待测试条目退回已接受：改动提交到书签分支并记为已停放，可被重新分析领取。
 * 输入：【命令】认领后在工作区写一个文件，条目置为待测试；人工执行 atb status accepted；atb refine next。
 * 预期：退出 0 并提示工作区已停放；条目回已接受、认领锁释放；工作区保留且记为已停放，停放原因写明
 * 交回分析；书签分支里有改动、工作区没有未提交改动、dev 上没有这些改动；refine next 能领到它，
 * 条目目录在停放的工作区里。
 * 单号 REQ-20261204-005（SPEC-03 有工作区分支；SPEC-02 重新领取）。
 * 单号：REQ-20261204-005。 */
test('SC-19 有工作区的待测试条目退回已接受并停放', async function testReturnParksDirtyWorktreeAndRefineReclaims(t) {
  const { agent, human, git } = f_world(t);
  const worktree = await f_claimedReported(agent);
  assert.equal(typeof worktree?.path, 'string', 'atb show --json 应给出工作区路径');
  f_write(worktree.path, 'src/wip.js', f_WIP);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();

  const returned = await human.run(['status', f_ID_A, 'accepted']);

  // 预期 1：退回成功并如实提示停放结果
  assert.equal(returned.code, 0, `退回已接受应成功：${returned.err || returned.out}`);
  assert.match(returned.out, /工作区已停放/, `退回输出应说明工作区已停放：${returned.out}`);
  const state = f_readJson(f_statusFile(f_ID_A));
  assert.equal(state.status, 'accepted', '退回后条目应为已接受');
  assert.equal(state.owner, null, '退回后认领者应清空');
  assert.equal(fs.existsSync(f_lockFile(f_ID_A)), false, '退回后认领锁应释放');
  // 预期 2：工作区保留、记为已停放，原因写明交回分析
  const shown = await f_worktreeOf(agent);
  assert.equal(path.resolve(shown?.path ?? ''), path.resolve(worktree.path), '退回不应改变工作区位置');
  assert.equal(shown?.state, 'parked', `退回后工作区应记为已停放：${JSON.stringify(shown)}`);
  assert.match(String(shown?.reason ?? ''), /交回分析/, `停放原因应写明交回分析：${shown?.reason}`);
  // 预期 3：改动进了书签分支；工作区干净；dev 不变
  assert.equal(git.i_run(['show', `${shown?.bookmark}:src/wip.js`]).stdout, f_WIP, '书签分支应包含退回时的改动');
  assert.equal(String(child.spawnSync('git', ['status', '--porcelain'], { cwd: worktree.path, encoding: 'utf8' }).stdout).trim(), '', '停放后工作区不应有未提交改动');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '退回停放不得改变 dev');
  assert.ok(!git.i_log().some((commit) => commit.paths.includes('src/wip.js')), '停放改动不得进入 dev');
  // 预期 4：下一轮批量完善能在停放的工作区里重新领取
  const refine = await agent.json(['refine', 'next', '--by', 'r1', '--json']);
  assert.equal(refine.itemId, f_ID_A, `退回后的条目应能被批量完善重新领取：${JSON.stringify(refine)}`);
  assert.ok(path.resolve(refine.itemDir).startsWith(`${path.resolve(worktree.path)}${path.sep}`), '重新分析的条目目录应在停放的工作区里');
});

/**
 * 场景：SC-20 书签提交失败时退回仍完成，工作区与改动原样保留。
 * 输入：【Git 注入】工作区有未提交改动；停放提交（git commit）被注入失败；人工执行 atb status accepted。
 * 预期：退回成功（条目已接受、认领锁释放），输出如实说明书签未建立；工作区目录保留，改动仍是
 * 未提交文件、内容原样；dev 不变；可排除故障后重试（再次执行同一命令不报错、条目仍为已接受）。
 * 单号 REQ-20261204-005（SPEC-03 停放失败不阻断退回）。
 * 单号：REQ-20261204-005。 */
test('SC-20 书签提交失败时退回仍完成且现场保留', async function testBookmarkCommitFailureKeepsWorktreeOnReturn(t) {
  const { agent, human, git } = f_world(t);
  const worktree = await f_claimedReported(agent);
  assert.equal(typeof worktree?.path, 'string', 'atb show --json 应给出工作区路径');
  f_write(worktree.path, 'src/wip.js', f_WIP);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const removeFault = mgr.command('git').t_inject({ subcommand: 'commit', exit: 1, stderr: 'fatal: fixture: bookmark commit denied\n' });
  let returned;
  try {
    returned = await human.run(['status', f_ID_A, 'accepted']);
  } finally { removeFault(); }

  // 预期 1：停放失败不阻断退回，输出如实说明书签未建立
  assert.equal(returned.code, 0, `书签提交失败不应阻断退回：${returned.err || returned.out}`);
  assert.match(returned.out + returned.err, /书签未建立/, `应如实提示书签未建立：${returned.out}${returned.err}`);
  const state = f_readJson(f_statusFile(f_ID_A));
  assert.equal(state.status, 'accepted', '停放失败时条目仍应退回已接受');
  assert.equal(fs.existsSync(f_lockFile(f_ID_A)), false, '停放失败时认领锁仍应释放');
  // 预期 2：现场原样保留——工作区在、改动未丢且仍是未提交文件；dev 不变
  assert.equal(fs.existsSync(worktree.path), true, '书签提交失败时工作区应保留');
  assert.equal(fs.readFileSync(path.join(worktree.path, 'src/wip.js'), 'utf8'), f_WIP, '改动内容应原样留在工作区');
  assert.match(String(child.spawnSync('git', ['status', '--porcelain'], { cwd: worktree.path, encoding: 'utf8' }).stdout), /\?\? src\/wip\.js/, '改动应仍是工作区里的未提交文件');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '书签提交失败时 dev 不应变化');
  assert.notEqual((await f_worktreeOf(agent))?.state, 'parked', '书签未建立时工作区不应记为已停放');
  // 预期 3：操作可重试——排除故障后同一命令仍成功，条目保持已接受
  const again = await human.run(['status', f_ID_A, 'accepted']);
  assert.equal(again.code, 0, `重复退回应可重试：${again.err || again.out}`);
  assert.equal(f_readJson(f_statusFile(f_ID_A)).status, 'accepted', '重试后条目应保持已接受');
});
