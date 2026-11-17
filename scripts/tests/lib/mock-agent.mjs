// 模拟 Agent（双边界，lite 虚拟子进程驱动真实脚本）：
// ① CLI 边界（原有）：run/call/json —— Agent 从终端执行完整 atb.mjs，进程与数据操作均在已装配
//    的内存环境（消费方：blackbox/batch、tasks、commands、build 等）。
// ② 工具调用边界（宿主 PreToolUse 管线）：write/edit/bash/execCommand/applyPatch/read ——
//    Agent 发起工具调用，mock 宿主解析真实 hooks/hooks.json，按 matcher 匹配 tool_name，
//    命中条目则按其 process handler 调起 state-guard.mjs（${ZCODE_PLUGIN_ROOT} 展开为真盘
//    临时插件根，mode 取 args[1]，stdin 喂宿主协议 JSON）；退出码 2 = 拦截（stderr 原因回给
//    Agent），0 = 放行并施加工具效果。夹具懒装配：仅首次工具调用边界使用时才建临时插件根，
//    纯 CLI 消费方零额外副作用。
import assert from 'node:assert/strict';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
// 虚拟 node 命令集（工具调用边界用）：显式安装——导入不登记，mgr 不自动加载命令集
t_installNodeCommands();

// 真盘操作面（hooks.json 读取 / 模块副本 / 临时根清理）不经卷路由：process.getBuiltinModule
// 取真实 node:fs（Node 22.12 API），与 lite-fs 门面的世界操作并存——本文件是登记在案的
// 真实 fs 孤岛（世界装配层的钩子夹具须落在真实盘，虚拟 node 经 exclude 白名单读取）。
const f_realFs = process.getBuiltinModule('node:fs');

const f_HERE = path.dirname(fileURLToPath(import.meta.url)); // scripts/tests/lib
const f_REPO_ROOT = path.resolve(f_HERE, '..', '..', '..');
const f_ATB = path.join(f_REPO_ROOT, 'scripts', 'atb.mjs');
const f_LITENVI_ROOT = path.dirname(fileURLToPath(new URL(import.meta.resolve('litenvi-node/lite-fs.mjs'))));
const f_HOOKS_FILE = path.join(f_REPO_ROOT, 'hooks', 'hooks.json');
const f_PLUGIN_ROOT_VAR = '${ZCODE_PLUGIN_ROOT}';

// 工具调用边界的缺省项目根（虚拟假根，对齐 lite 世界惯例）；CLI 边界仍由消费方显式传入。
export const t_MOCK_PROJECT_ROOT = '/mock/project';

// ---------- 钩子夹具（懒装配）：真盘临时插件根 + 守卫模块副本 + node_modules 符号链 ----------
// 临时根刻意非 Git 工作区：源码保护判定不受真实仓库当前分支影响（分支豁免用例显式播种 .git）。
let f_hookFixture = null;

function f_ensureHookFixture() {
  if (f_hookFixture) return f_hookFixture;
  liteChildProcess.t_mock(); // 工具调用边界的守卫经虚拟 node 子进程执行（零真实 OS 进程）
  const tmpRoot = f_realFs.mkdtempSync(path.join(f_realFs.realpathSync(os.tmpdir()), 'atb-mock-agent-hooks-'));
  const pluginRoot = path.join(tmpRoot, 'plugin');
  // 守卫 import 闭包：state-guard → lib/commit-store（lite 门面）+ lib/publish-flow（node:crypto），
  // 裸 specifier 经临时根挂仓库 node_modules 符号链解析。
  const MODULE_COPIES = [
    'scripts/state-guard.mjs',
    'scripts/lib/commit-store.mjs',
    'scripts/lib/publish-flow.mjs',
  ];
  for (const rel of MODULE_COPIES) {
    const dest = path.join(pluginRoot, rel);
    f_realFs.mkdirSync(path.dirname(dest), { recursive: true });
    f_realFs.copyFileSync(path.join(f_REPO_ROOT, rel), dest);
  }
  try {
    f_realFs.symlinkSync(path.join(f_REPO_ROOT, 'node_modules'), path.join(tmpRoot, 'node_modules'), 'dir');
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  process.on('exit', () => {
    // eslint-disable-next-line atb/no-silent-catch -- 进程退出阶段的临时夹具清理 catch：进程即将终止，失败（目录被占用等）无从上抛也无处置手段，临时目录留在 os.tmpdir 由系统回收
    try { f_realFs.rmSync(tmpRoot, { recursive: true, force: true }); } catch { /* 尽力而为 */ }
  });
  f_hookFixture = { tmpRoot, pluginRoot };
  return f_hookFixture;
}

// 临时插件根（测试侧拼守卫源码样本路径用；首次调用即装配夹具）。
export function t_hookPluginRoot() {
  return f_ensureHookFixture().pluginRoot;
}

// ---------- Mock 宿主：按 hooks.json 匹配 matcher 并调起守卫 ----------
function f_hooksEntries() {
  const config = JSON.parse(f_realFs.readFileSync(f_HOOKS_FILE, 'utf8'));
  return config.hooks.PreToolUse;
}

// 宿主 matcher 语义：对 tool_name 做整词正则匹配（"Edit|Write" → ^(Edit|Write)$）。
function f_matcherMatches(matcher, toolName) {
  return new RegExp(`^(?:${matcher})$`).test(toolName);
}

/**
 * PreToolUse 分发（宿主语义）：
 * 1. 依序取 hooks.json 中 matcher 命中 tool_name 的条目；
 * 2. 逐条执行其 handler（type=process：node + ${ZCODE_PLUGIN_ROOT} 展开后的守卫路径 + mode 参数），
 *    stdin 喂宿主协议 JSON；退出码 2 即拦截（stderr 原因回给 Agent），0 继续下一条；
 * 3. 全部通过或无条目命中 → 放行。
 * 返回 { decision: 'allow'|'deny', reason?, matched }——matched 表示是否有钩子条目被调起。
 */
async function f_dispatchPreToolUse(toolName, toolInput, { cwd = t_MOCK_PROJECT_ROOT } = {}) {
  const { pluginRoot } = f_ensureHookFixture();
  const matchedEntries = f_hooksEntries().filter((entry) => f_matcherMatches(entry.matcher, toolName));
  for (const entry of matchedEntries) {
    for (const handler of entry.hooks) {
      assert.equal(handler.type, 'process', '宿主仅实现 process 型 handler');
      assert.equal(handler.command, 'node', '守卫须经 node 调起');
      const guardPath = handler.args[0].replace(f_PLUGIN_ROOT_VAR, pluginRoot);
      const mode = handler.args[1];
      const child = liteChildProcess.spawn('node', [guardPath, mode], {
        cwd,
        input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: toolName, cwd, tool_input: toolInput ?? {} }),
      });
      let stderr = '';
      child.stderr.on('data', (chunk) => { stderr += chunk; });
      const closed = await liteChildProcess.waitForClose(child);
      if (closed.code === 2) return { decision: 'deny', reason: stderr, matched: true };
      assert.equal(closed.code, 0, `守卫异常退出（code=${closed.code}，signal=${closed.signal}）：${stderr}`);
    }
  }
  return { decision: 'allow', matched: matchedEntries.length > 0 };
}

// ---------- 钩子世界（lite 内存卷播种 / 逐例复位） ----------
function f_seedWorldSkeleton(projectRoot) {
  for (const base of [t_hookPluginRoot(), projectRoot]) {
    for (const rel of ['agent-team-board/data/requirements', 'agent-team-board/data/bugs', 'agent-team-board/runtime/.locks', 'agent-team-board/runtime/status']) {
      liteFs.mkdirSync(path.join(base, rel), { recursive: true });
    }
  }
  // 受保护源码样本（插件 scripts 链的卷内落点）
  liteFs.mkdirSync(path.join(t_hookPluginRoot(), 'scripts', 'web'), { recursive: true });
  liteFs.writeFileSync(path.join(t_hookPluginRoot(), 'scripts', 'web', 'app.js'), '// plugin source sample\n');
}

// 工具调用边界逐例复位：卷重建 + 守卫调用账本清零（子进程 mock 保持在位）。
// 排除清单含钩子夹具临时插件根：守卫走 lite-fs 门面后，其自身模块副本、PLUGIN_ROOT
// realpath 与夹具卷外播种样本（scripts/web 样本、根发布文档、.git/HEAD）须经真实盘解析，
// 与夹具同一落点（临时根 mkdtemp 私有，进程退出清理）。
export function t_resetHookWorld(projectRoot = t_MOCK_PROJECT_ROOT) {
  liteFs.t_unmock();
  liteFs.t_mock({ exclude: [f_REPO_ROOT, f_LITENVI_ROOT, f_ensureHookFixture().tmpRoot] });
  liteChildProcess.t_reset();
  f_seedWorldSkeleton(projectRoot);
}

// 播种助手（卷内；写入即新鲜 mtime，过期形态由用例自行 utimes 回写）
export function t_seedLock(id, { projectRoot = t_MOCK_PROJECT_ROOT } = {}) {
  liteFs.writeFileSync(path.join(projectRoot, 'agent-team-board', 'runtime', '.locks', `${id}.lock`), id);
}

export function t_seedGitBranch(branch) {
  const dotGit = path.join(t_hookPluginRoot(), '.git');
  liteFs.mkdirSync(dotGit, { recursive: true });
  liteFs.writeFileSync(path.join(dotGit, 'HEAD'), `ref: refs/heads/${branch}\n`);
}
export function t_seedRootDoc(name) {
  liteFs.writeFileSync(path.join(t_hookPluginRoot(), name), '# 发布文档\n');
}
export function t_seedStatusFile(name, content, { projectRoot = t_MOCK_PROJECT_ROOT } = {}) {
  liteFs.writeFileSync(path.join(projectRoot, 'agent-team-board', 'runtime', 'status', name), content);
}

// ---------- Agent 工厂 ----------
export function t_createMockAgent({ projectRoot }) {
  if (typeof projectRoot !== 'string' || !path.isAbsolute(projectRoot)) {
    throw new TypeError('模拟 Agent 的 projectRoot 必须是绝对路径');
  }

  // ---- CLI 边界：Agent 从终端执行完整 atb（原有形态，消费方契约不变） ----
  async function run(args) {
    if (!liteFs.isMocked()) throw new Error('模拟 Agent 需要先启用内存文件系统 mock');
    liteChildProcess.t_calls();
    const child = liteChildProcess.spawn('node', [f_ATB, ...args, '--dir', projectRoot], { cwd: projectRoot });
    let out = '', err = '';
    child.stdout.on('data', chunk => { out += chunk; });
    child.stderr.on('data', chunk => { err += chunk; });
    const { code, signal } = await liteChildProcess.waitForClose(child);
    return { code, signal, out, err };
  }
  async function call(args) {
    const result = await run(args);
    assert.equal(result.code, 0, `模拟 Agent ${args.join(' ')} 应成功：${result.err || result.out}`);
    return result.out.trim();
  }
  async function json(args) {
    return JSON.parse(await call([...args, '--json']));
  }

  // ---- 工具调用边界：先过宿主 PreToolUse 管线，放行才施加工具效果 ----
  async function dispatchTool(toolName, toolInput) {
    return f_dispatchPreToolUse(toolName, toolInput, { cwd: projectRoot });
  }
  const passOrBlock = (verdict) => (verdict.decision === 'deny' ? { blocked: true, reason: verdict.reason } : { blocked: false });

  // Write 工具：被拦截则文件不动；放行则整文件写入。
  async function write(filePath, content) {
    const verdict = await dispatchTool('Write', { file_path: filePath, content });
    if (verdict.decision === 'deny') return { blocked: true, reason: verdict.reason };
    liteFs.writeFileSync(filePath, content);
    return { blocked: false };
  }
  // Edit 工具：被拦截则文件不动；放行则做 old_string → new_string 替换（old_string 不存在时
  // 工具自身失败 replaced=false——此时守卫已放行，失败属工具语义而非钩子拦截）。
  async function edit(filePath, oldString, newString) {
    const verdict = await dispatchTool('Edit', { file_path: filePath, old_string: oldString, new_string: newString });
    if (verdict.decision === 'deny') return { blocked: true, reason: verdict.reason };
    const before = liteFs.readFileSync(filePath, 'utf8');
    if (!before.includes(oldString)) return { blocked: false, replaced: false };
    liteFs.writeFileSync(filePath, before.replace(oldString, newString));
    return { blocked: false, replaced: true };
  }
  // Bash / exec_command 工具：同 matcher（Bash|exec_command）两个宿主工具名，载荷统一用
  // command 字段（dev 版守卫只读 toolInput.command，不归一 cmd 字段）。
  async function bash(command) {
    return passOrBlock(await dispatchTool('Bash', { command }));
  }
  async function execCommand(command) {
    return passOrBlock(await dispatchTool('exec_command', { command }));
  }
  // apply_patch 工具（Codex 形态）：目标路径在 patch 文本头部行，无 file_path 字段。
  async function applyPatch(patchText) {
    return passOrBlock(await dispatchTool('apply_patch', { command: patchText }));
  }
  // Read 工具：hooks.json 无条目命中（控制组）——不调起任何守卫，直接读卷。
  async function read(filePath) {
    const before = liteChildProcess.t_calls().length;
    const verdict = await dispatchTool('Read', { file_path: filePath });
    assert.equal(verdict.decision, 'allow', '未匹配 matcher 的工具应放行');
    assert.equal(liteChildProcess.t_calls().length, before, '未匹配 matcher 不应调起守卫');
    return { blocked: false, content: liteFs.readFileSync(filePath, 'utf8') };
  }

  return Object.freeze({ projectRoot, run, call, json, write, edit, bash, execCommand, applyPatch, read });
}
