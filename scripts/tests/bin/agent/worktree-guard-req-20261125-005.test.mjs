// REQ-20261125-005 守卫钩子（hooks/hooks.json 声明的 scripts/state-guard.mjs）：在工作区（git worktree）里
// 写源码须持该条目的认领锁（SPEC-08）。守卫由虚拟 node 子进程按 hooks.json 的声明调起：stdin 喂宿主协议
// 输入，退出码 2 即拦截（stderr 原因回给 Agent），0 即放行。
// 世界说明：守卫以自身所在位置解析「插件根」，并且要经原生模块加载器加载，所以它的副本必须落在真实磁盘——
// 本文件把「看板目录就是插件根」的整个世界放在真盘临时目录（列入文件门面的排除清单，套件结束整目录清理），
// Git 仍走内存 Git 的 worktree。工作区由真实 CLI 的 claim 创建（产品自己决定工作区放在哪里、怎么识别），
// 用例只断言守卫对工作区里源码写入的判定。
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
const f_WORLD = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'atb-worktree-guard-'));
const f_PROJECT = path.join(f_WORLD, 'board');
const f_ID = 'REQ-20261008-001';
const f_ID_OTHER = 'REQ-20261008-002';
const f_SOURCE = 'scripts/web/app.js';
const f_ORIGINAL = '// original\n';
const f_WORKTREE_HINT = '认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）';
after(() => { fs.t_unmock(); fs.rmSync(f_WORLD, { recursive: true, force: true }); });

// 私有：认领锁目录与单个条目的认领锁文件（运行数据始终在看板目录）。
const f_locksDir = path.join(f_PROJECT, 'agent-team-board', 'runtime', '.locks');
const f_lockFile = (id) => path.join(f_locksDir, `${id}.lock`);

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
// 的模式参数，stdin 喂宿主协议输入。返回 { blocked, code, reason }。
async function f_guard(toolName, toolInput, cwd, pluginRoot = f_PROJECT) {
  const hooks = JSON.parse(fs.readFileSync(new URL('../../../../hooks/hooks.json', import.meta.url), 'utf8')).hooks.PreToolUse;
  const entry = hooks.find((candidate) => new RegExp(`^(?:${candidate.matcher})$`).test(toolName));
  const mode = entry.hooks[0].args[1];
  const guardProcess = child.spawn('node', [path.join(pluginRoot, 'scripts/state-guard.mjs'), mode], {
    cwd,
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: toolName, cwd, tool_input: toolInput }),
  });
  let reason = '';
  guardProcess.stderr.on('data', (chunk) => { reason += chunk; });
  const closed = await child.waitForClose(guardProcess);
  return { blocked: closed.code === 2, code: closed.code, reason: reason.trim() };
}

// 私有：清空锁目录里的全部锁（认领锁与实施占用），模拟该条目的认领已释放。
function f_clearLocks() {
  for (const name of fs.readdirSync(f_locksDir)) fs.rmSync(path.join(f_locksDir, name), { force: true });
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
  // 守卫副本里的裸说明符（litenvi-node）向上解析到世界根下的 node_modules 链接（依赖实际所在的那份，
  // i_dependencyRoot——写死仓库根在工作区布局悬空，BUG-20261222-007）。链接放在
  // 项目之外：放在项目里的话，内存 Git 每次扫描工作树都会遍历整棵依赖树，单条命令要等好几秒。
  fs.symlinkSync(i_dependencyRoot(), path.join(f_WORLD, 'node_modules'), 'dir');
  fs.writeFileSync(path.join(f_PROJECT, f_SOURCE), f_ORIGINAL);
  fs.writeFileSync(path.join(f_PROJECT, '.gitignore'), 'agent-team-board/runtime/\nnode_modules/\n');
  for (const id of [f_ID, f_ID_OTHER]) {
    fs.mkdirSync(path.join(f_PROJECT, `agent-team-board/data/requirements/${id}`), { recursive: true });
    fs.writeFileSync(path.join(f_PROJECT, `agent-team-board/data/requirements/${id}/README.md`), `# ${id}\n`);
    fs.writeFileSync(path.join(f_PROJECT, `agent-team-board/runtime/status/${id}.json`), JSON.stringify({
      id, type: 'requirement', title: `守卫示例 ${id}`, status: 'planned', parent: null, owner: null,
      createdAt: '2026-11-26T00:00:00.000Z', updatedAt: '2026-11-26T00:00:00.000Z', history: [],
    }));
  }
  const git = (argv) => child.spawnSync('git', argv, { cwd: f_PROJECT, encoding: 'utf8' });
  for (const argv of [['init', '-b', 'main'], ['add', '-A', '--', '.'], ['commit', '-m', 'chore: 测试基线'], ['branch', 'dev'], ['switch', 'dev']]) {
    assert.equal(git(argv).status, 0, `装配世界用的 Git 命令应成功：${argv.join(' ')}`);
  }
  return { agent: i_createMockAgent({ projectRoot: f_PROJECT }) };
}

/**
 * 场景：SC-27 持有该条目的认领锁时，工作区里的源码写入放行。
 * 输入：【命令】真实 CLI 认领（产品创建工作区，认领锁在）；【宿主】以 Write 工具写工作区里的 scripts/web/app.js。
 * 预期：没有被拦截；放行后文件是写入的新内容。
 * 单号：REQ-20261125-005。
 */
test('SC-27 持有该条目的认领锁时，工作区里的源码写入放行', async function testWorktreeWriteWithItemLockAllowed(t) {
  const { agent } = f_world(t);
  // 输入：真实 CLI 认领
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = (await agent.json(['show', f_ID])).worktree;
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  assert.equal(fs.existsSync(f_lockFile(f_ID)), true, '前置：认领后持有该条目的认领锁');
  const content = '// written with lock\n';
  const target = path.join(worktree.path, f_SOURCE);
  const verdict = await f_guard('Write', { file_path: target, content }, f_PROJECT);
  // 预期：守卫放行；宿主施加工具效果后文件是写入的新内容
  assert.equal(verdict.blocked, false, `持有该条目的认领锁时，工作区里的源码写入应放行：${verdict.reason}`);
  assert.equal(verdict.code, 0, `守卫应正常放行：${verdict.reason}`);
  fs.writeFileSync(target, content);
  assert.equal(fs.readFileSync(target, 'utf8'), content, '放行后文件应是写入的新内容');
});

/**
 * 场景：SC-25 工作区里没有该条目的认领锁时，写源码被拦截。
 * 输入：【命令】真实 CLI 认领；【文件】清掉锁目录里的全部锁（模拟认领已释放）；【宿主】以 Write、Edit 工具改工作区里的 scripts/web/app.js；再放入一个 48 小时前的过期认领锁重试。
 * 预期：都被拦截，文件不变，拦截原因说明需要该条目的认领锁。
 * 单号：REQ-20261125-005。
 */
test('SC-25 工作区里没有该条目的认领锁时，写源码被拦截', async function testWorktreeWriteWithoutItemLockDenied(t) {
  const { agent } = f_world(t);
  // 输入：真实 CLI 认领后清掉全部锁。装配有效性断言（BUG-20261222-007）：自建夹具的依赖链接与
  // 排除清单失效时，经模拟 Agent 的首个交互以断言失败呈现，不静默抛装配错误。
  await assert.doesNotReject(async () => {
    await agent.call(['claim', f_ID, '--by', 'w1']);
  }, '装配有效性：模拟安装与认领应能解析依赖（自建夹具的依赖链接与排除清单）');
  const worktree = (await agent.json(['show', f_ID])).worktree;
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_clearLocks();
  assert.deepEqual(fs.readdirSync(f_locksDir), [], '前置：锁目录里没有任何锁');
  const target = path.join(worktree.path, f_SOURCE);
  // 前置（对照）：同样的写入落在看板目录的源码上会被拦截，说明守卫认得这类改写
  const control = await f_guard('Write', { file_path: path.join(f_PROJECT, f_SOURCE), content: '// tampered\n' }, f_PROJECT);
  assert.equal(control.blocked, true, `对照：无锁改写看板目录的源码应被拦截：${control.reason}`);
  const write = await f_guard('Write', { file_path: target, content: '// tampered\n' }, f_PROJECT);
  const edit = await f_guard('Edit', { file_path: target, old_string: 'original', new_string: 'tampered' }, f_PROJECT);
  // 预期 1：两次都被拦截，文件不变，原因说明需要该条目的认领锁
  assert.equal(write.blocked, true, '工作区里没有该条目的认领锁时，Write 源码应被拦截');
  assert.equal(edit.blocked, true, '工作区里没有该条目的认领锁时，Edit 源码应被拦截');
  assert.equal(fs.readFileSync(target, 'utf8'), f_ORIGINAL, '被拦截的写入不得改动文件');
  assert.match(`${write.reason}\n${edit.reason}`, /认领锁/, '拦截原因应说明需要该条目的认领锁');
  // 输入：该条目的认领锁已过期（48 小时前）
  fs.writeFileSync(f_lockFile(f_ID), JSON.stringify({ owner: 'w1', at: '2026-11-24T00:00:00.000Z' }));
  const stale = new Date(Date.now() - 48 * 3600 * 1000);
  fs.utimesSync(f_lockFile(f_ID), stale, stale);
  const expired = await f_guard('Write', { file_path: target, content: '// tampered\n' }, f_PROJECT);
  // 预期 2：过期的认领锁不算数，仍然拦截
  assert.equal(expired.blocked, true, '认领锁已过期时，工作区里的源码写入仍应被拦截');
  assert.equal(fs.readFileSync(target, 'utf8'), f_ORIGINAL, '被拦截的写入不得改动文件');
});

/**
 * 场景：SC-26 工作区的分支不是 dev/main，也不豁免。
 * 输入：【命令】真实 CLI 认领后清掉全部锁；在工作区里 git switch -c codex/tdd-mock；【宿主】以 Write 工具改工作区里的源码（宿主当前目录就是工作区）。
 * 预期：被拦截，文件不变。
 * 单号：REQ-20261125-005。
 */
test('SC-26 工作区的分支不是 dev/main，也不豁免', async function testWorktreeBranchExemptionDoesNotApply(t) {
  const { agent } = f_world(t);
  // 输入：认领、清锁，并在工作区里切到一条特性分支
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = (await agent.json(['show', f_ID])).worktree;
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_clearLocks();
  assert.deepEqual(fs.readdirSync(f_locksDir), [], '前置：锁目录里没有任何锁');
  const switched = child.spawnSync('git', ['switch', '-c', 'codex/tdd-mock'], { cwd: worktree.path, encoding: 'utf8' });
  assert.equal(switched.status, 0, `前置：工作区里应能切到特性分支：${switched.stderr}`);
  assert.equal(child.spawnSync('git', ['branch', '--show-current'], { cwd: worktree.path, encoding: 'utf8' }).stdout.trim(), 'codex/tdd-mock', '前置：工作区应已停在特性分支上');
  const target = path.join(worktree.path, f_SOURCE);
  const verdict = await f_guard('Write', { file_path: target, content: '// tampered\n' }, worktree.path);
  // 预期：工作区的分支名不带来豁免
  assert.equal(verdict.blocked, true, `工作区的分支不是 dev/main 时也不得豁免认领锁：${verdict.reason}`);
  assert.equal(fs.readFileSync(target, 'utf8'), f_ORIGINAL, '被拦截的写入不得改动文件');
});

/**
 * 场景：SC-28 只有别的条目的认领锁时，仍然拦截。
 * 输入：【命令】真实 CLI 认领后清掉全部锁；【文件】锁目录里只放一个别的条目的新鲜认领锁；【宿主】以 Write 工具改工作区里的源码（宿主当前目录是看板目录）。
 * 预期：被拦截，文件不变，拦截原因说明需要该条目的认领锁。
 * 单号：REQ-20261125-005。
 */
test('SC-28 只有别的条目的认领锁时，仍然拦截', async function testOtherItemLockDoesNotAllowWorktreeWrite(t) {
  const { agent } = f_world(t);
  // 输入：认领、清锁，再放一个别的条目的新鲜认领锁
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = (await agent.json(['show', f_ID])).worktree;
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_clearLocks();
  fs.writeFileSync(f_lockFile(f_ID_OTHER), JSON.stringify({ owner: 'other', at: new Date().toISOString() }));
  assert.deepEqual(fs.readdirSync(f_locksDir), [`${f_ID_OTHER}.lock`], '前置：锁目录里只有别的条目的认领锁');
  const target = path.join(worktree.path, f_SOURCE);
  const verdict = await f_guard('Write', { file_path: target, content: '// tampered\n' }, f_PROJECT);
  // 预期：别的条目的锁不算数
  assert.equal(verdict.blocked, true, `只有别的条目的认领锁时，工作区里的源码写入仍应被拦截：${verdict.reason}`);
  assert.equal(fs.readFileSync(target, 'utf8'), f_ORIGINAL, '被拦截的写入不得改动文件');
  assert.match(verdict.reason, /认领锁/, '拦截原因应说明需要该条目的认领锁');
});

/**
 * 场景：SC-29 用 Bash 改写工作区里的源码，同样拦截。
 * 输入：【命令】真实 CLI 认领后清掉全部锁；【宿主】以 Bash 工具执行 echo x > scripts/web/app.js，再以 apply_patch 工具提交改写同一文件的补丁（宿主当前目录就是工作区）。
 * 预期：两次都被拦截，文件不变。
 * 单号：REQ-20261125-005。
 */
test('SC-29 用 Bash 改写工作区里的源码，同样拦截', async function testBashRewriteInWorktreeDenied(t) {
  const { agent } = f_world(t);
  // 输入：认领并清锁
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = (await agent.json(['show', f_ID])).worktree;
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_clearLocks();
  assert.deepEqual(fs.readdirSync(f_locksDir), [], '前置：锁目录里没有任何锁');
  const command = `echo x > ${f_SOURCE}`;
  const patch = `*** Begin Patch\n*** Update File: ${f_SOURCE}\n@@\n-// original\n+// patched\n*** End Patch`;
  // 前置（对照）：同样的命令与补丁落在看板目录的源码上会被拦截，说明守卫认得这两类改写
  const controlBash = await f_guard('Bash', { command }, f_PROJECT);
  const controlPatch = await f_guard('apply_patch', { command: patch }, f_PROJECT);
  assert.equal(controlBash.blocked, true, `对照：无锁用 Bash 改写看板目录的源码应被拦截：${controlBash.reason}`);
  assert.equal(controlPatch.blocked, true, `对照：无锁用 apply_patch 改写看板目录的源码应被拦截：${controlPatch.reason}`);
  const bash = await f_guard('Bash', { command }, worktree.path);
  const apply = await f_guard('apply_patch', { command: patch }, worktree.path);
  // 预期：Bash 与 apply_patch 和 Write、Edit 同一口径
  assert.equal(bash.blocked, true, `用 Bash 重定向改写工作区里的源码应被拦截：${bash.reason}`);
  assert.equal(apply.blocked, true, `用 apply_patch 改写工作区里的源码应被拦截：${apply.reason}`);
  assert.equal(fs.readFileSync(path.join(worktree.path, f_SOURCE), 'utf8'), f_ORIGINAL, '被拦截的改写不得改动文件');
});

/**
 * 场景：SC-50 从安装目录运行守卫，按目标 worktree 所属仓库查认领锁。
 * 输入：【宿主】从项目外的插件副本执行补丁和 Shell 写入，分别有锁和无锁。
 * 预期：有本条目锁时放行，无锁时两种入口均拦截。
 * 单号：REQ-20261125-005。
 */
test('SC-50 安装版守卫保护源码仓库的条目工作区', async function testInstalledGuardFindsWorktreeLock(t) {
  const { agent } = f_world(t);
  const installed = path.join(f_WORLD, 'installed');
  fs.mkdirSync(path.join(installed, 'scripts'), { recursive: true });
  fs.copyFileSync(path.join(f_REPOSITORY, 'scripts/state-guard.mjs'), path.join(installed, 'scripts/state-guard.mjs'));
  f_copyRelativeImports('scripts/state-guard.mjs', installed);
  fs.writeFileSync(path.join(f_PROJECT, 'package.json'), JSON.stringify({ name: 'agent-team-board' }));
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = (await agent.json(['show', f_ID])).worktree;
  assert.ok(worktree?.path, f_WORKTREE_HINT);
  const patch = '*** Begin Patch\n*** Add File: scripts/probe.mjs\n+// 探针\n*** End Patch';
  const command = 'echo x > scripts/probe.mjs';
  for (const [tool, input] of [['apply_patch', { patch }], ['Bash', { command }]]) {
    const allowed = await f_guard(tool, input, worktree.path, installed);
    assert.equal(allowed.code, 0, `持有本条目锁时应放行 ${tool}：${allowed.reason}`);
  }
  f_clearLocks();
  for (const [tool, input] of [['apply_patch', { patch }], ['Bash', { command }]]) {
    const blocked = await f_guard(tool, input, worktree.path, installed);
    assert.equal(blocked.code, 2, `安装版守卫应拦截无锁 ${tool}：${blocked.reason}`);
    assert.ok(blocked.reason.includes(f_lockFile(f_ID)), '应检查源码仓库的条目锁路径');
  }
});
