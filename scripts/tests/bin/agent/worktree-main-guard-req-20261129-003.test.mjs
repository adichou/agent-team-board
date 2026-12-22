// REQ-20261129-003 守卫钩子（hooks/hooks.json 声明的 scripts/state-guard.mjs）：有「带独立工作区且认领锁
// 未过期」的在途条目时，往主仓写受保护源码被当场拦下，提示里给出应写入的工作区绝对路径（SPEC-02）。
// 世界与 REQ-20261125-005 的守卫用例同形：守卫副本必须落在真实磁盘才能被原生模块加载器加载，所以把
// 「看板目录就是插件根」的整个世界放在真盘临时目录，Git 走内存 Git 的 worktree；工作区由真实 CLI 的
// claim 创建，用例只断言守卫对主仓源码写入的判定。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import child from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installNode } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_dependencyExcludeRoots, i_dependencyRoot } from '../../lib/installed-atb.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
// 私有：真盘临时世界（文件门面 mock 之前创建，父目录先取真实路径，避免 macOS 临时目录的 /var 软链）；
// 项目根既是看板目录也是插件根。
const f_WORLD = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'atb-worktree-main-guard-'));
const f_PROJECT = path.join(f_WORLD, 'board');
const f_ID = 'REQ-20261129-003';
const f_ID_SECOND = 'REQ-20261129-004';
const f_ID_NO_WORKTREE = 'REQ-20261129-005';
const f_SOURCE = 'scripts/web/app.js';
const f_ORIGINAL = '// original\n';
const f_WORKTREE_HINT = '认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）';
after(() => { fs.t_unmock(); fs.rmSync(f_WORLD, { recursive: true, force: true }); });

// 私有：认领锁目录、单个条目的认领锁文件与工作区记录（运行数据始终在看板目录）。
const f_runtimeDir = path.join(f_PROJECT, 'agent-team-board', 'runtime');
const f_locksDir = path.join(f_runtimeDir, '.locks');
const f_lockFile = (id) => path.join(f_locksDir, `${id}.lock`);
const f_worktreeRecord = (id) => path.join(f_runtimeDir, 'workspaces', `${id}.json`);

// 私有：把守卫的某个脚本副本所相对导入的仓库文件也复制进世界（逐层跟进，实现给守卫新增依赖时用例不用改）。
function f_copyRelativeImports(rel, pluginRoot = f_PROJECT) {
  const source = path.join(f_REPOSITORY, rel);
  for (const match of fs.readFileSync(source, 'utf8').matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
    const target = path.relative(f_REPOSITORY, path.resolve(path.dirname(source), match[1]));
    const destination = path.join(pluginRoot, target);
    if (!fs.existsSync(destination)) {
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.copyFileSync(path.join(f_REPOSITORY, target), destination);
      f_copyRelativeImports(target, pluginRoot);
    }
  }
}

// 私有：模拟宿主按 hooks.json 的声明调起世界里的守卫副本——按工具名匹配 matcher，取其 process 型 handler
// 的模式参数，stdin 喂宿主协议输入（宿主工作目录在主仓）。返回 { blocked, code, reason }。
async function f_guard(toolName, toolInput, cwd = f_PROJECT) {
  const hooks = JSON.parse(fs.readFileSync(new URL('../../../../hooks/hooks.json', import.meta.url), 'utf8')).hooks.PreToolUse;
  const entry = hooks.find((candidate) => new RegExp(`^(?:${candidate.matcher})$`).test(toolName));
  const mode = entry.hooks[0].args[1];
  const guardProcess = child.spawn('node', [path.join(f_PROJECT, 'scripts/state-guard.mjs'), mode], {
    cwd,
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: toolName, cwd, tool_input: toolInput }),
  });
  let reason = '';
  guardProcess.stderr.on('data', (chunk) => { reason += chunk; });
  const closed = await child.waitForClose(guardProcess);
  return { blocked: closed.code === 2, code: closed.code, reason: reason.trim() };
}

// 私有：逐例重建世界——世界在真盘、跨例保留，所以先清掉上一例留下的全部内容再重新装配。
function f_world(t) {
  child.t_mock();
  fs.t_unmock();
  // 排除清单补存放根依赖链接（i_dependencyExcludeRoots，BUG-20261222-007）：模拟安装的依赖检查沿
  // 源码根逐级向上找依赖，工作区布局的依赖链接不在清单内会被内存卷遮住，已装依赖被误判缺失。
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT, f_WORLD, ...i_dependencyExcludeRoots()] });
  t_installNode();
  t_installGit();
  t_installOs();
  child.t_reset();
  t.after(() => { child.t_unmock(); fs.t_unmock(); });
  for (const name of fs.readdirSync(f_WORLD)) fs.rmSync(path.join(f_WORLD, name), { recursive: true, force: true });
  for (const dir of ['agent-team-board/data/requirements', 'agent-team-board/data/bugs', 'agent-team-board/runtime/status', 'agent-team-board/runtime/.locks', 'scripts/web']) {
    fs.mkdirSync(path.join(f_PROJECT, dir), { recursive: true });
  }
  // 守卫副本来源可追踪：从仓库的 hooksDir 声明入口原样复制，插件根即世界里的项目根。
  fs.copyFileSync(path.join(f_REPOSITORY, 'scripts/state-guard.mjs'), path.join(f_PROJECT, 'scripts/state-guard.mjs'));
  f_copyRelativeImports('scripts/state-guard.mjs');
  // 世界根依赖链接指向依赖实际所在的那份 node_modules（i_dependencyRoot；写死仓库根在工作区布局
  // 悬空、守卫副本裸说明符解析失败 fail-open，BUG-20261222-007）。
  fs.symlinkSync(i_dependencyRoot(), path.join(f_WORLD, 'node_modules'), 'dir');
  fs.writeFileSync(path.join(f_PROJECT, f_SOURCE), f_ORIGINAL);
  fs.writeFileSync(path.join(f_PROJECT, '.gitignore'), 'agent-team-board/runtime/\nnode_modules/\n');
  for (const id of [f_ID, f_ID_SECOND, f_ID_NO_WORKTREE]) {
    fs.mkdirSync(path.join(f_PROJECT, `agent-team-board/data/requirements/${id}`), { recursive: true });
    fs.writeFileSync(path.join(f_PROJECT, `agent-team-board/data/requirements/${id}/README.md`), `# ${id}\n`);
    fs.writeFileSync(path.join(f_PROJECT, `agent-team-board/runtime/status/${id}.json`), JSON.stringify({
      id, type: 'requirement', title: `主仓守卫示例 ${id}`, status: 'planned', parent: null, owner: null,
      createdAt: '2026-11-29T00:00:00.000Z', updatedAt: '2026-11-29T00:00:00.000Z', history: [],
    }));
  }
  const git = (argv) => child.spawnSync('git', argv, { cwd: f_PROJECT, encoding: 'utf8' });
  for (const argv of [['init', '-b', 'main'], ['add', '-A', '--', '.'], ['commit', '-m', 'chore: 测试基线'], ['branch', 'dev'], ['switch', 'dev']]) {
    assert.equal(git(argv).status, 0, `装配世界用的 Git 命令应成功：${argv.join(' ')}`);
  }
  return { agent: i_createMockAgent({ projectRoot: f_PROJECT }) };
}

// 私有：真实 CLI 认领一个条目并返回它的工作区绝对路径（认领同时产生工作区与新鲜认领锁）。
// 私有：播种第二个「带独立工作区的在途条目」——真实认领受项目实施互斥限制（同一时间只能认领一项），
// 所以用 Git 建工作区、按产品落盘形态写入工作区记录与新鲜认领锁，只作环境前置，不含被测判定。
function f_seedWorktreeItem(id, worktreePath) {
  const seeded = (argv) => child.spawnSync('git', argv, { cwd: f_PROJECT, encoding: 'utf8' });
  const added = seeded(['branch', `atb/${id}`, 'dev']);
  const worktree = seeded(['worktree', 'add', worktreePath, `atb/${id}`]);
  assert.equal(worktree.status, 0, `前置：应能建出 ${id} 的工作区：${added.stderr}${worktree.stderr}`);
  fs.mkdirSync(path.dirname(f_worktreeRecord(id)), { recursive: true });
  fs.writeFileSync(f_worktreeRecord(id), JSON.stringify({
    version: 1, itemId: id, path: worktreePath, branch: `atb/${id}`, state: 'active', targetBranch: 'dev',
  }));
  fs.writeFileSync(f_lockFile(id), JSON.stringify({ owner: 'w2', at: new Date().toISOString() }));
}

async function f_claimWithWorktree(agent, id) {
  await agent.call(['claim', id, '--by', 'w1']);
  const worktree = (await agent.json(['show', id])).worktree;
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  assert.equal(fs.existsSync(f_lockFile(id)), true, `前置：认领后应持有 ${id} 的认领锁`);
  return worktree.path;
}

/**
 * 场景：SC-01 有带独立工作区的在途条目时，往主仓写源码被拦下，提示给出应写入的工作区。
 * 输入：【命令】真实 CLI 认领 REQ-20261129-003（工作区与认领锁都在）；【宿主】工作目录在主仓，以 Write 工具改主仓的 scripts/web/app.js。
 * 预期：守卫退出码 2 拦截；提示里出现该条目编号和工作区绝对路径；主仓文件保持基线内容。
 * 单号：REQ-20261129-003。
 */
test('SC-01 有带独立工作区的在途条目时，往主仓写源码被拦下并给出工作区路径', async function testMainRepoWriteDeniedWhenWorktreeItemInFlight(t) {
  const { agent } = f_world(t);
  // 输入：真实 CLI 认领。装配有效性断言（BUG-20261222-007）：自建夹具的依赖链接与排除清单失效
  // 时，经模拟 Agent 的首个交互以断言失败呈现，不静默抛装配错误。
  let worktreePath;
  await assert.doesNotReject(async () => {
    worktreePath = await f_claimWithWorktree(agent, f_ID);
  }, '装配有效性：模拟安装与认领应能解析依赖（自建夹具的依赖链接与排除清单）');
  const target = path.join(f_PROJECT, f_SOURCE);
  const verdict = await f_guard('Write', { file_path: target, content: '// stray draft\n' });
  // 预期：拦截，提示带条目编号与工作区绝对路径，文件不变
  assert.equal(verdict.code, 2, `有带工作区的在途条目时，主仓源码写入应以退出码 2 拦截：${verdict.reason}`);
  assert.equal(verdict.blocked, true, `主仓源码写入应被拦下：${verdict.reason}`);
  assert.ok(verdict.reason.includes(f_ID), `拦截提示应列出触发拦截的条目编号 ${f_ID}：${verdict.reason}`);
  assert.ok(verdict.reason.includes(worktreePath), `拦截提示应给出应写入的工作区绝对路径：${verdict.reason}`);
  assert.equal(fs.readFileSync(target, 'utf8'), f_ORIGINAL, '被拦截的写入不得改动主仓文件');
});

/**
 * 场景：SC-02 多个带独立工作区的在途条目同时存在时，提示列出全部条目编号与工作区路径。
 * 输入：【命令】真实 CLI 认领一个条目；【环境】再播种另一个带工作区与新鲜认领锁的在途条目；【宿主】以 Edit 工具改主仓的 scripts/web/app.js。
 * 预期：拦截；提示同时包含两个条目编号和两个工作区绝对路径；主仓文件不变。
 * 单号：REQ-20261129-003。
 */
test('SC-02 多个带工作区的在途条目并存时，拦截提示列出全部条目与工作区路径', async function testMainRepoWriteDeniedListsEveryWorktreeItem(t) {
  const { agent } = f_world(t);
  // 输入：两个条目各有工作区与新鲜认领锁
  const firstPath = await f_claimWithWorktree(agent, f_ID);
  const secondPath = path.join(path.dirname(firstPath), f_ID_SECOND);
  f_seedWorktreeItem(f_ID_SECOND, secondPath);
  const target = path.join(f_PROJECT, f_SOURCE);
  const verdict = await f_guard('Edit', { file_path: target, old_string: 'original', new_string: 'tampered' });
  // 预期：拦截，提示里两个条目编号与两个工作区路径都在
  assert.equal(verdict.code, 2, `多个带工作区的在途条目并存时，主仓源码写入应被拦截：${verdict.reason}`);
  for (const [id, worktreePath] of [[f_ID, firstPath], [f_ID_SECOND, secondPath]]) {
    assert.ok(verdict.reason.includes(id), `拦截提示应列出条目编号 ${id}：${verdict.reason}`);
    assert.ok(verdict.reason.includes(worktreePath), `拦截提示应列出工作区绝对路径 ${worktreePath}：${verdict.reason}`);
  }
  assert.equal(fs.readFileSync(target, 'utf8'), f_ORIGINAL, '被拦截的改写不得改动主仓文件');
});

/**
 * 场景：SC-03 用 Bash 重定向往主仓写源码，同样被拦下。
 * 输入：【命令】真实 CLI 认领一个条目；【宿主】工作目录在主仓，以 Bash 工具执行 `echo x > scripts/web/app.js`，再以绝对路径重定向重试。
 * 预期：两次都被拦截；提示带条目编号与工作区绝对路径；主仓文件不变。
 * 单号：REQ-20261129-003。
 */
test('SC-03 有带独立工作区的在途条目时，用 Bash 往主仓写源码同样被拦下', async function testMainRepoBashRewriteDeniedWhenWorktreeItemInFlight(t) {
  const { agent } = f_world(t);
  // 输入：真实 CLI 认领
  const worktreePath = await f_claimWithWorktree(agent, f_ID);
  const target = path.join(f_PROJECT, f_SOURCE);
  const relative = await f_guard('Bash', { command: `echo x > ${f_SOURCE}` });
  const absolute = await f_guard('Bash', { command: `echo x > ${target}` });
  // 预期：相对路径与绝对路径两种写法都拦截，提示带条目编号与工作区路径
  for (const verdict of [relative, absolute]) {
    assert.equal(verdict.code, 2, `Bash 往主仓写源码应被拦截：${verdict.reason}`);
    assert.ok(verdict.reason.includes(f_ID), `拦截提示应列出条目编号 ${f_ID}：${verdict.reason}`);
    assert.ok(verdict.reason.includes(worktreePath), `拦截提示应给出应写入的工作区绝对路径：${verdict.reason}`);
  }
  assert.equal(fs.readFileSync(target, 'utf8'), f_ORIGINAL, '被拦截的改写不得改动主仓文件');
});

// ---------- 以下为护栏（既有行为不得被 SPEC-02 改变，不登记为条目用例） ----------

/**
 * 场景：护栏——工作区记录不是在途（停放）或认领锁已过期时不触发主仓拦截；看板数据与根发布文档仍可写；工作区内写入规则不变。
 * 输入：【命令】真实 CLI 认领；【文件】把认领锁改成 48 小时前、或把工作区记录状态改成 parked；锁目录里另有没工作区的条目的新鲜锁。
 * 预期：这些情形下主仓源码写入放行；在途条目存在时主仓看板目录文件、根 README.md 与本条目工作区里的源码仍可写。
 * 单号：REQ-20261129-003。
 */
test('护栏：非在途工作区不触发主仓拦截，看板数据、根发布文档与工作区写入不受影响', async function testMainRepoGuardKeepsExistingBehavior(t) {
  const { agent } = f_world(t);
  const target = path.join(f_PROJECT, f_SOURCE);
  // 输入：在途条目存在时，看板数据、根发布文档、本条目工作区源码三种写入
  const worktreePath = await f_claimWithWorktree(agent, f_ID);
  for (const [tool, input] of [
    ['Write', { file_path: path.join(f_PROJECT, `agent-team-board/data/requirements/${f_ID}/notes.md`), content: '看板数据\n' }],
    ['Write', { file_path: path.join(f_PROJECT, 'README.md'), content: '# 根发布文档\n' }],
    ['Write', { file_path: path.join(worktreePath, f_SOURCE), content: '// in worktree\n' }],
  ]) {
    const verdict = await f_guard(tool, input);
    assert.equal(verdict.code, 0, `${tool} 写看板数据、根发布文档或工作区源码应放行：${verdict.reason}`);
  }
  // 输入：认领锁过期（48 小时前），另有没工作区的条目的新鲜锁
  const stale = new Date(Date.now() - 48 * 3600 * 1000);
  fs.utimesSync(f_lockFile(f_ID), stale, stale);
  fs.writeFileSync(f_lockFile(f_ID_NO_WORKTREE), JSON.stringify({ owner: 'other', at: new Date().toISOString() }));
  const expired = await f_guard('Write', { file_path: target, content: '// x\n' });
  assert.equal(expired.code, 0, `工作区条目的认领锁已过期时不应因它拦截主仓写入：${expired.reason}`);
  // 输入：认领锁恢复新鲜，但工作区记录已停放
  const fresh = new Date();
  fs.utimesSync(f_lockFile(f_ID), fresh, fresh);
  const record = JSON.parse(fs.readFileSync(f_worktreeRecord(f_ID), 'utf8'));
  fs.writeFileSync(f_worktreeRecord(f_ID), JSON.stringify({ ...record, state: 'parked' }));
  const parked = await f_guard('Write', { file_path: target, content: '// x\n' });
  assert.equal(parked.code, 0, `工作区记录已停放时不应因它拦截主仓写入：${parked.reason}`);
});
