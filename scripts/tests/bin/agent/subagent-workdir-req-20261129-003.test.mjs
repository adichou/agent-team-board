// REQ-20261129-003 子代理模式的工作目录落实（SPEC-01）：开发与分析的派发提示词开头写明「以条目工作区为工作目录」的规则，
// 领取回执（atb batch next / atb refine next）给出工作区绝对路径并要求先进入该目录、文件操作用绝对路径、命令显式指定工作目录。
// atb 经 lite 虚拟 node 子进程执行真实入口，Git 走内存 Git（支持 worktree），项目数据只落 lite 内存卷；
// 工作区路径一律取自产品接口（atb show --json 的 worktree 字段），不写死目录约定。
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
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-worktree-workdir-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID_DEV = 'REQ-20261129-003';
const f_ID_REFINE = 'REQ-20261129-004';
const f_WORKTREE_HINT = '认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）';
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：条目在仓库里的相对目录（看板数据区）。
const f_itemRel = (id) => `agent-team-board/data/requirements/${id}`;

// 私有：在某个目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：装配一个独立项目：内存卷里的看板目录、一条已计划条目（开发用）与一条已接受条目（分析用）、dev 上的一笔基线提交。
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
  for (const [id, status] of [[f_ID_DEV, 'planned'], [f_ID_REFINE, 'accepted']]) {
    f_write(f_ROOT, `${f_itemRel(id)}/README.md`, `# ${id} 工作目录示例\n\n## 背景\n\n这是一条用于验证派发提示词的示例需求，说明文字足够长。\n`);
    f_write(f_ROOT, `${f_itemRel(id)}/design.md`, `# 设计 — ${id}\n\n示例设计说明。\n`);
    f_write(f_ROOT, `${f_itemRel(id)}/test-cases.md`, `# 测试用例 — ${id}\n\n## 用例统计\n\n示例：暂无可执行用例。\n`);
    fs.writeFileSync(`${f_BOARD}/runtime/status/${id}.json`, JSON.stringify({
      id, type: 'requirement', title: `工作目录示例 ${id}`, status, parent: null, owner: null,
      createdAt: '2026-11-29T00:00:00.000Z', updatedAt: '2026-11-29T00:00:00.000Z',
      agentCompletedAt: null, lastReport: null, history: [],
    }));
  }
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const gitFace = i_gitFace(f_ROOT);
  gitFace.i_run(['init', '-b', 'dev']);
  gitFace.i_run(['add', '-A', '--', '.']);
  gitFace.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git: gitFace };
}

// 私有：提示词的开头段（第一个空行之前的全部行）。
function f_openingOf(prompt) {
  return String(prompt).split('\n\n')[0];
}

/**
 * 场景：SC-06 开发派发提示词的开头写明以条目工作区为工作目录。
 * 输入：【命令】atb batch create --json（一条已计划条目）。
 * 预期：提示词开头段出现工作区规则：先进入工作区（cd）、文件操作用工作区下的绝对路径、Git 与测试命令显式指定工作目录。
 * 单号：REQ-20261129-003。
 */
test('SC-06 开发派发提示词开头写明以条目工作区为工作目录', async function testBatchDispatchPromptStartsWithWorkdirRule(t) {
  const { agent } = f_world(t);
  // 输入：生成开发派发提示词
  const created = JSON.parse((await agent.run(['batch', 'create', '--json'])).out);
  assert.equal(typeof created.prompt, 'string', 'atb batch create --json 应返回提示词');
  const opening = f_openingOf(created.prompt);
  // 预期：开头段含工作目录规则的三要素
  assert.ok(opening.includes('工作区'), `提示词开头应说明以条目工作区为工作目录：\n${opening}`);
  assert.ok(/cd /.test(opening), `提示词开头应要求先进入工作目录（cd）：\n${opening}`);
  assert.ok(opening.includes('绝对路径'), `提示词开头应要求文件操作用工作区下的绝对路径：\n${opening}`);
  assert.ok(opening.includes('显式'), `提示词开头应要求 Git、测试等命令显式指定工作目录：\n${opening}`);
});

/**
 * 场景：SC-07 开发领取回执给出工作区绝对路径与进入工作目录的操作要求。
 * 输入：【命令】atb batch create；atb batch next（文本回执）；同一 owner 认领后 atb show --json 取工作区路径。
 * 预期：领取回执含一行「cd <工作区绝对路径>」，并说明文件操作用该工作区下的绝对路径、命令显式指定工作目录。
 * 单号：REQ-20261129-003。
 */
test('SC-07 开发领取回执给出工作区绝对路径与进入工作目录的要求', async function testBatchNextReceiptGivesWorkdirInstruction(t) {
  const { agent } = f_world(t);
  // 输入：建批次后以文本回执领取
  await agent.call(['batch', 'create']);
  const next = await agent.run(['batch', 'next', '--by', 'w1']);
  assert.equal(next.code, 0, `领取应成功：${next.err || next.out}`);
  // 输入：同一 owner 认领，取产品给出的工作区路径
  await agent.call(['claim', f_ID_DEV, '--by', 'w1']);
  const worktree = (await agent.json(['show', f_ID_DEV])).worktree;
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  // 预期：回执含进入工作区的命令行与两条操作要求
  assert.ok(next.out.includes(`cd ${worktree.path}`), `领取回执应给出进入工作区的命令 cd <工作区绝对路径>：\n${next.out}`);
  assert.ok(next.out.includes('绝对路径'), `领取回执应说明文件操作用工作区下的绝对路径：\n${next.out}`);
  assert.ok(next.out.includes('显式'), `领取回执应说明 Git、测试等命令显式指定工作目录：\n${next.out}`);
});

// 私有：把用例项目的清单标成「已引入 litenvi」。产品只在项目已引入 litenvi、或条目已有工作区记录时才为分析
// 领取创建工作区（scripts/lib/refine-store.mjs 的 i_nextRefineItem），未引入 litenvi 的 Git 项目分析领取没有工作区。
function f_enableLitenvi() {
  const manifestFile = `${f_ROOT}/package.json`;
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  manifest.dependencies = { 'litenvi-node': '0.1.0' };
  fs.writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
}

/**
 * 场景：SC-08 分析派发提示词开头与领取回执同样写明工作目录规则。
 * 输入：【命令】atb refine create --json（一条已接受条目，项目为 Git 且已引入 litenvi——分析领取只在
 *       这种项目里创建工作区）；atb refine next。
 * 预期：提示词开头段含工作目录规则三要素；领取回执含「cd <工作区绝对路径>」与绝对路径、显式指定工作目录的要求。
 * 单号：REQ-20261129-003。
 */
test('SC-08 分析派发提示词开头与领取回执写明工作目录规则', async function testRefinePromptAndReceiptStateWorkdirRule(t) {
  const { agent } = f_world(t);
  // 输入：项目已引入 litenvi（分析领取创建工作区的前提），再生成分析派发提示词并领取
  f_enableLitenvi();
  const created = JSON.parse((await agent.run(['refine', 'create', '--ids', f_ID_REFINE, '--json'])).out);
  const next = await agent.run(['refine', 'next', '--by', 'refine-1']);
  assert.equal(next.code, 0, `领取应成功：${next.err || next.out}`);
  const worktree = (await agent.json(['show', f_ID_REFINE])).worktree;
  // 预期 1：提示词开头段含三要素
  const opening = f_openingOf(created.prompt);
  assert.ok(/cd /.test(opening) && opening.includes('绝对路径') && opening.includes('显式'), `分析提示词开头应写明工作目录规则：\n${opening}`);
  // 预期 2：领取回执含进入工作区的命令与操作要求
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  assert.ok(next.out.includes(`cd ${worktree.path}`), `分析领取回执应给出 cd <工作区绝对路径>：\n${next.out}`);
  assert.ok(next.out.includes('绝对路径') && next.out.includes('显式'), `分析领取回执应说明绝对路径与显式指定工作目录：\n${next.out}`);
});
