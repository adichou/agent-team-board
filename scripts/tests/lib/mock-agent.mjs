// 模拟 Agent（双边界，lite 虚拟子进程驱动真实脚本）：
// ① CLI 边界（原有）：run/call/json —— Agent 从终端执行完整 atb.mjs，进程与数据操作均在已装配
//    的内存环境（消费方：blackbox/batch、tasks、commands、build 等）。
// ② 工具调用边界（宿主 PreToolUse 管线）：write/edit/bash/execCommand/applyPatch/read ——
//    lite-ai-agent 按 ZCode 或 Codex 的真实配置运行守卫并返回判定。仅首次调用工具时装配宿主。
import { i_installedAtbEnv } from './installed-atb.mjs';
import assert from 'node:assert/strict';
import { after } from 'node:test';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHost, getAdapter } from 'litenvi-node/lite-ai-agent.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
// 虚拟 node 命令集（工具调用边界用）：显式安装——导入不登记，mgr 不自动加载命令集
t_installNodeCommands();

const f_HERE = path.dirname(fileURLToPath(import.meta.url)); // scripts/tests/lib
const f_REPO_ROOT = path.resolve(f_HERE, '..', '..', '..');
const f_LITENVI_ROOT = path.dirname(fileURLToPath(new URL(import.meta.resolve('litenvi-node/lite-fs.mjs'))));
const f_HOOK_CONFIG_FILES = new Map([['zcode', 'hooks.json'], ['codex', 'codex.json']]);

// 工具调用边界的缺省项目根（虚拟假根，对齐 lite 世界惯例）；CLI 边界仍由消费方显式传入。
export const i_MOCK_PROJECT_ROOT = '/mock/project';

// ---------- 钩子夹具（懒装配）：真盘临时插件根 + 守卫模块副本 + node_modules 符号链 ----------
// 临时根刻意非 Git 工作区：源码保护判定不受真实仓库当前分支影响（分支豁免用例显式播种 .git）。
let f_hookFixture = null;

// 测试全部结束后再退出卷，真实临时源码通过同一文件门面清理。
after(() => {
  if (!f_hookFixture) return;
  liteFs.t_unmock();
  liteFs.rmSync(f_hookFixture.tmpRoot, { recursive: true, force: true });
  f_hookFixture = null;
});

function f_ensureHookFixture() {
  if (f_hookFixture) return f_hookFixture;
  if (liteFs.isMocked()) throw new Error('宿主钩子源码夹具须在文件卷 mock 前通过 i_hookPluginRoot 准备');
  liteChildProcess.t_mock(); // 工具调用边界的守卫经虚拟 node 子进程执行（零真实 OS 进程）
  const tmpRoot = liteFs.mkdtempSync(path.join(liteFs.realpathSync(os.tmpdir()), 'atb-mock-agent-hooks-'));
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
    liteFs.mkdirSync(path.dirname(dest), { recursive: true });
    liteFs.copyFileSync(path.join(f_REPO_ROOT, rel), dest);
  }
  try {
    liteFs.symlinkSync(path.join(f_REPO_ROOT, 'node_modules'), path.join(tmpRoot, 'node_modules'), 'dir');
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  f_hookFixture = { tmpRoot, pluginRoot };
  return f_hookFixture;
}

// 临时插件根：首次调用须先于文件卷 mock，后续复用真实源码夹具。
export function i_hookPluginRoot() {
  return f_ensureHookFixture().pluginRoot;
}

// ---------- 钩子世界（lite 内存卷播种 / 逐例复位） ----------
function f_seedWorldSkeleton(projectRoot) {
  for (const base of [i_hookPluginRoot(), projectRoot]) {
    for (const rel of ['agent-team-board/data/requirements', 'agent-team-board/data/bugs', 'agent-team-board/runtime/.locks', 'agent-team-board/runtime/status']) {
      liteFs.mkdirSync(path.join(base, rel), { recursive: true });
    }
  }
  // 受保护源码样本（插件 scripts 链的卷内落点）
  liteFs.mkdirSync(path.join(i_hookPluginRoot(), 'scripts', 'web'), { recursive: true });
  liteFs.writeFileSync(path.join(i_hookPluginRoot(), 'scripts', 'web', 'app.js'), '// plugin source sample\n');
}

// 工具调用边界逐例复位：卷重建 + 守卫调用账本清零（子进程 mock 保持在位）。
// 排除清单含钩子夹具临时插件根：守卫走 lite-fs 门面后，其自身模块副本、PLUGIN_ROOT
// realpath 与夹具卷外播种样本（scripts/web 样本、根发布文档、.git/HEAD）须经真实盘解析，
// 与夹具同一落点（临时根 mkdtemp 私有，suite 结束清理）。
export function i_resetHookWorld(projectRoot = i_MOCK_PROJECT_ROOT) {
  // 临时源码夹具可复用，但调用方上一例可能已 unmock；每次复位都重新确保进程门面可用。
  liteChildProcess.t_mock();
  liteFs.t_unmock();
  liteFs.t_mock({ exclude: [f_REPO_ROOT, f_LITENVI_ROOT, f_ensureHookFixture().tmpRoot] });
  liteChildProcess.t_reset();
  f_seedWorldSkeleton(projectRoot);
}

// 播种助手（卷内；写入即新鲜 mtime，过期形态由用例自行 utimes 回写）
export function i_seedLock(id, { projectRoot = i_MOCK_PROJECT_ROOT } = {}) {
  liteFs.writeFileSync(path.join(projectRoot, 'agent-team-board', 'runtime', '.locks', `${id}.lock`), id);
}

export function i_seedGitBranch(branch) {
  const dotGit = path.join(i_hookPluginRoot(), '.git');
  liteFs.mkdirSync(dotGit, { recursive: true });
  liteFs.writeFileSync(path.join(dotGit, 'HEAD'), `ref: refs/heads/${branch}\n`);
}
export function i_seedRootDoc(name) {
  liteFs.writeFileSync(path.join(i_hookPluginRoot(), name), '# 发布文档\n');
}
export function i_seedStatusFile(name, content, { projectRoot = i_MOCK_PROJECT_ROOT } = {}) {
  liteFs.writeFileSync(path.join(projectRoot, 'agent-team-board', 'runtime', 'status', name), content);
}

// ---------- Agent 工厂 ----------
export function i_createMockAgent({ projectRoot, cliSource, protocol = 'zcode' }) {
  if (typeof projectRoot !== 'string' || !path.isAbsolute(projectRoot)) {
    throw new TypeError('模拟 Agent 的 projectRoot 必须是绝对路径');
  }

  getAdapter(protocol);

  // ---- CLI 边界：Agent 从终端执行完整 atb（原有形态，消费方契约不变） ----
  async function run(args) {
    if (!liteFs.isMocked()) throw new Error('模拟 Agent 需要先启用内存文件系统 mock');
    liteChildProcess.t_calls();
    const child = liteChildProcess.spawn('atb', [...args, '--dir', projectRoot], { cwd: projectRoot, env: i_installedAtbEnv(process.env, cliSource) });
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
  let f_host;
  async function dispatchTool(toolName, toolInput) {
    const configFile = f_HOOK_CONFIG_FILES.get(protocol);
    f_host ??= createHost({
      protocol,
      config: configFile && path.join(f_REPO_ROOT, 'hooks', configFile),
      pluginRoot: i_hookPluginRoot(),
      cwd: projectRoot,
    });
    const verdict = await f_host.dispatchToolCall(toolName, toolInput);
    const failedRun = verdict.runs.find((run) => run.failed);
    if (failedRun) {
      const { code, signal, stderr, timedOut } = failedRun;
      throw new Error(`守卫执行异常（code=${code}，signal=${signal}，timedOut=${timedOut}）：${stderr}`);
    }
    return verdict;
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

  return Object.freeze({ projectRoot, protocol, run, call, json, write, edit, bash, execCommand, applyPatch, read, dispatchTool });
}
