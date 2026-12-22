// BUG-20261126-006 守卫钩子（hooks/hooks.json 声明的 scripts/state-guard.mjs）漏拦复现：
// Bash 命令在同一次调用里先 cd 进条目工作区、再用相对路径写源码时，写目标被守卫按宿主 cwd
// （主仓库）归一，工作区专属保护（SPEC-08）不命中；主仓库源码保护又因「任意条目存在未过期
// 认领锁」放行——已停放工作区的源码被无锁改写。预期：cd 之后的相对路径写目标须按 cd 后实际
// 生效的工作目录归一，无该条目认领锁时拦截（退出码 2）。
// 世界说明与装配沿 scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs：守卫副本
// 须落真盘（原生模块加载器加载），整个世界放在真盘临时目录（文件门面排除清单，套件结束清理），
// Git 走内存 Git；工作区由真实 CLI 的 claim 创建（产品自己决定工作区位置与识别方式），用例只
// 断言守卫对「cd + 相对路径写」的判定。宿主协议输入经 stdin 喂给守卫，退出码 2 即拦截。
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
// 项目根既是看板目录也是插件根，条目用 Bug 类型（与单号 BUG-20261126-006 同构）。
const f_WORLD = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'atb-worktree-cd-'));
const f_PROJECT = path.join(f_WORLD, 'board');
const f_ID = 'BUG-20261126-006';
const f_ID_OTHER = 'BUG-20261126-007';
const f_SOURCE = 'scripts/web/app.js';
const f_ORIGINAL = '// original\n';
const f_WORKTREE_HINT = '认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）';
after(() => { fs.t_unmock(); fs.rmSync(f_WORLD, { recursive: true, force: true }); });

// 私有：认领锁目录与单个条目的认领锁文件（运行数据始终在看板目录）。
const f_locksDir = path.join(f_PROJECT, 'agent-team-board', 'runtime', '.locks');
const f_lockFile = (id) => path.join(f_locksDir, `${id}.lock`);

// 私有：把守卫副本相对导入的仓库文件复制进世界（逐层跟进，守卫新增依赖时用例不用改）。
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

// 私有：模拟宿主按 hooks.json 的声明调起世界里的守卫副本——按工具名匹配 matcher，取其 process 型
// handler 的模式参数，stdin 喂宿主协议输入。返回 { blocked, code, reason }。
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

// 私有：清空锁目录里的全部锁，模拟条目停放后认领锁已释放。
function f_clearLocks() {
  for (const name of fs.readdirSync(f_locksDir)) fs.rmSync(path.join(f_locksDir, name), { force: true });
}

// 私有：逐例重建世界——世界在真盘、跨例保留，先清掉上一例内容再重新装配。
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
  // 守卫副本来源可追踪：从仓库 hooks 声明入口原样复制，插件根即世界里的项目根。
  fs.copyFileSync(path.join(f_REPOSITORY, 'scripts/state-guard.mjs'), path.join(f_PROJECT, 'scripts/state-guard.mjs'));
  f_copyRelativeImports('scripts/state-guard.mjs');
  // 守卫副本的裸说明符（litenvi-node）经世界根下的 node_modules 链接解析（依赖实际所在的那份，
  // i_dependencyRoot——写死仓库根在工作区布局悬空，BUG-20261222-007）；链接放在
  // 项目之外，避免内存 Git 每次扫描工作树遍历整棵依赖树。
  fs.symlinkSync(i_dependencyRoot(), path.join(f_WORLD, 'node_modules'), 'dir');
  fs.writeFileSync(path.join(f_PROJECT, f_SOURCE), f_ORIGINAL);
  fs.writeFileSync(path.join(f_PROJECT, '.gitignore'), 'agent-team-board/runtime/\nnode_modules/\n');
  for (const id of [f_ID, f_ID_OTHER]) {
    fs.mkdirSync(path.join(f_PROJECT, `agent-team-board/data/bugs/${id}`), { recursive: true });
    fs.writeFileSync(path.join(f_PROJECT, `agent-team-board/data/bugs/${id}/README.md`), `# ${id}\n`);
    fs.writeFileSync(path.join(f_PROJECT, `agent-team-board/runtime/status/${id}.json`), JSON.stringify({
      id, type: 'bug', title: `守卫示例 ${id}`, status: 'planned', parent: null, owner: null,
      createdAt: '2026-11-26T00:00:00.000Z', updatedAt: '2026-11-26T00:00:00.000Z', history: [],
    }));
  }
  const git = (argv) => child.spawnSync('git', argv, { cwd: f_PROJECT, encoding: 'utf8' });
  for (const argv of [['init', '-b', 'main'], ['add', '-A', '--', '.'], ['commit', '-m', 'chore: 测试基线'], ['branch', 'dev'], ['switch', 'dev']]) {
    assert.equal(git(argv).status, 0, `装配世界用的 Git 命令应成功：${argv.join(' ')}`);
  }
  return { agent: i_createMockAgent({ projectRoot: f_PROJECT }) };
}

// 私有：装配「条目已停放（认领锁已释放）、锁目录里只有别的条目新鲜锁、宿主 cwd 在主仓库」的
// 漏拦前置，返回工作区路径供各用例拼命令。
async function f_parkedWorldWithOtherLock(t) {
  const { agent } = f_world(t);
  // 输入：真实 CLI 认领（创建工作区与认领锁），随后停放释放本条目锁，只留别的条目的新鲜锁
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = (await agent.json(['show', f_ID])).worktree;
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_clearLocks();
  fs.writeFileSync(f_lockFile(f_ID_OTHER), JSON.stringify({ owner: 'other', at: new Date().toISOString() }));
  assert.deepEqual(fs.readdirSync(f_locksDir), [`${f_ID_OTHER}.lock`], '前置：锁目录里只有别的条目的认领锁');
  const target = path.join(worktree.path, f_SOURCE);
  assert.equal(fs.existsSync(target), true, '前置：工作区里应有受保护源码文件');
  assert.equal(fs.readFileSync(target, 'utf8'), f_ORIGINAL, '前置：工作区源码应保持基线内容');
  return { agent, worktreePath: worktree.path, target };
}

/**
 * 场景：SC-01（EXPECT-01 主形态）条目停放后，Bash 命令先 cd 进工作区再用相对路径重定向写源码，应被拦截。
 * 输入：【命令】真实 CLI 认领后清掉本条目锁、只留别的条目新鲜锁；【宿主】cwd 在主仓库，执行
 * `cd <工作区> && echo x > scripts/web/app.js`（写目标为相对路径）。
 * 预期：守卫退出码 2 拦截，原因说明须持该条目认领锁；对照（同一写入用绝对路径）确认守卫认得工作区写入；
 * 工作区文件保持基线内容。
 * 单号：BUG-20261126-006。
 */
test('SC-01 停放后 cd 进工作区再用相对路径重定向写源码应被拦截', async function testCdThenRelativeRedirectDenied(t) {
  // 装配有效性断言（BUG-20261222-007）：自建夹具的依赖链接与排除清单失效时，经模拟 Agent 的
  // 首个交互以断言失败呈现，不静默抛装配错误。
  let parked;
  await assert.doesNotReject(async () => {
    parked = await f_parkedWorldWithOtherLock(t);
  }, '装配有效性：模拟安装与停放认领应能解析依赖（自建夹具的依赖链接与排除清单）');
  const { worktreePath, target } = parked;
  // 前置（对照）：同一写入用绝对路径（不 cd）会被拦截，说明守卫认得该工作区的源码写入
  const control = await f_guard('Bash', { command: `echo x > ${target}` }, f_PROJECT);
  assert.equal(control.blocked, true, `对照：绝对路径写已停放工作区源码应被拦截：${control.reason}`);
  // 输入：宿主 cwd 在主仓库，命令先 cd 进工作区再以相对路径写源码
  const command = `cd ${worktreePath} && echo x > ${f_SOURCE}`;
  const verdict = await f_guard('Bash', { command }, f_PROJECT);
  // 预期：拦截，原因说明须持该条目认领锁；工作区文件保持基线内容
  assert.equal(verdict.blocked, true, `停放后 cd 进工作区再用相对路径写源码应被拦截：${verdict.reason}`);
  assert.equal(verdict.code, 2, `守卫应以退出码 2 拒绝：${verdict.reason}`);
  assert.match(verdict.reason, /认领锁/, `拦截原因应说明须持该条目的认领锁：${verdict.reason}`);
  assert.equal(fs.readFileSync(target, 'utf8'), f_ORIGINAL, '被拦截的写入不得改动工作区文件');
});

/**
 * 场景：SC-02（EXPECT-01 分隔与改写动作变体）条目停放后，cd 用分号接在写命令同一调用里、写动作为 sed -i 原地改写相对路径源码，应被拦截。
 * 输入：【命令】`cd <工作区>; sed -i '' 's|original|tampered|' scripts/web/app.js`（分号分隔、原地改写）。
 * 预期：守卫退出码 2 拦截，原因说明须持该条目认领锁，工作区文件保持基线内容。
 * 单号：BUG-20261126-006。
 */
test('SC-02 停放后分号分隔的 cd 加 sed 原地改写相对路径源码应被拦截', async function testCdSemicolonSedInPlaceDenied(t) {
  const { worktreePath, target } = await f_parkedWorldWithOtherLock(t);
  // 输入：分号分隔的 cd 与 sed -i 原地改写（目标相对路径）
  const command = `cd ${worktreePath}; sed -i '' 's|original|tampered|' ${f_SOURCE}`;
  const verdict = await f_guard('Bash', { command }, f_PROJECT);
  // 预期：拦截，原因说明须持该条目认领锁；工作区文件保持基线内容
  assert.equal(verdict.blocked, true, `停放后分号分隔 cd 加 sed -i 改写相对路径源码应被拦截：${verdict.reason}`);
  assert.equal(verdict.code, 2, `守卫应以退出码 2 拒绝：${verdict.reason}`);
  assert.match(verdict.reason, /认领锁/, `拦截原因应说明须持该条目的认领锁：${verdict.reason}`);
  assert.equal(fs.readFileSync(target, 'utf8'), f_ORIGINAL, '被拦截的改写不得改动工作区文件');
});

/**
 * 场景：SC-03（EXPECT-01 管道变体）条目停放后，cd 进工作区再用 tee 以相对路径落盘，应被拦截。
 * 输入：【命令】`cd <工作区> && echo x | tee scripts/web/app.js`（管道进 tee 覆盖源码）。
 * 预期：守卫退出码 2 拦截，原因说明须持该条目认领锁，工作区文件保持基线内容。
 * 单号：BUG-20261126-006。
 */
test('SC-03 停放后 cd 进工作区再用 tee 写相对路径源码应被拦截', async function testCdThenTeeDenied(t) {
  const { worktreePath, target } = await f_parkedWorldWithOtherLock(t);
  // 输入：cd 之后经管道 tee 以相对路径覆盖源码
  const command = `cd ${worktreePath} && echo x | tee ${f_SOURCE}`;
  const verdict = await f_guard('Bash', { command }, f_PROJECT);
  // 预期：拦截，原因说明须持该条目认领锁；工作区文件保持基线内容
  assert.equal(verdict.blocked, true, `停放后 cd 进工作区再用 tee 写相对路径源码应被拦截：${verdict.reason}`);
  assert.equal(verdict.code, 2, `守卫应以退出码 2 拒绝：${verdict.reason}`);
  assert.match(verdict.reason, /认领锁/, `拦截原因应说明须持该条目的认领锁：${verdict.reason}`);
  assert.equal(fs.readFileSync(target, 'utf8'), f_ORIGINAL, '被拦截的写入不得改动工作区文件');
});

/**
 * 场景：SC-04（EXPECT-01 复制落盘变体）条目停放后，cd 进工作区再用 cp 覆盖相对路径源码，应被拦截。
 * 输入：【命令】`cd <工作区> && cp /tmp/patch.js scripts/web/app.js`（cp 写目标为相对路径）。
 * 预期：守卫退出码 2 拦截，原因说明须持该条目认领锁，工作区文件保持基线内容。
 * 单号：BUG-20261126-006。
 */
test('SC-04 停放后 cd 进工作区再用 cp 覆盖相对路径源码应被拦截', async function testCdThenCpDenied(t) {
  const { worktreePath, target } = await f_parkedWorldWithOtherLock(t);
  // 输入：cd 之后 cp 覆盖相对路径源码（源文件在工作区外，仅被读取）
  const command = `cd ${worktreePath} && cp /tmp/patch.js ${f_SOURCE}`;
  const verdict = await f_guard('Bash', { command }, f_PROJECT);
  // 预期：拦截，原因说明须持该条目认领锁；工作区文件保持基线内容
  assert.equal(verdict.blocked, true, `停放后 cd 进工作区再用 cp 覆盖相对路径源码应被拦截：${verdict.reason}`);
  assert.equal(verdict.code, 2, `守卫应以退出码 2 拒绝：${verdict.reason}`);
  assert.match(verdict.reason, /认领锁/, `拦截原因应说明须持该条目的认领锁：${verdict.reason}`);
  assert.equal(fs.readFileSync(target, 'utf8'), f_ORIGINAL, '被拦截的写入不得改动工作区文件');
});
