// 模拟 Agent（双边界，lite 虚拟子进程驱动真实脚本）：
// ① 命令行边界：run/call/json —— Agent 经宿主终端工具（ZCode 的 Bash、Codex 的 exec_command）
//    执行完整 atb 命令，命令执行前自动经过宿主 PreToolUse 钩子（看板守卫）。消费方看到的
//    { code, signal, out, err } 是本文件的便捷返回值，不是宿主工具的原样返回值。
// ② 文件与补丁边界：write/edit/read/bash/execCommand/applyPatch —— 经 lite-ai-agent 的
//    initAdapter 创建的宿主实例发起真实工具调用：钩子放行后才施加工具效果。
// 宿主在首次使用工具时创建，钩子配置按宿主在初始化时传入（缺省读仓库 hooks/ 下的宿主配置）。
// 宿主协议本夹具不校验：未登记的协议由 litenvi-node 的 initAdapter 报错（REQ-20261130-004）。
// 人工在终端的操作不属于 Agent 行为，不经宿主工具与钩子：用 i_createHumanTerminal。
import { i_dependencyExcludeRoots, i_dependencyRoot, i_installedAtbEnv } from './installed-atb.mjs';
import assert from 'node:assert/strict';
import { after } from 'node:test';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initAdapter } from 'litenvi-node/lite-ai-agent.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
// 虚拟 node 命令集（工具调用边界用）：显式安装——导入不登记，mgr 不自动加载命令集
t_installNodeCommands();

const f_HERE = path.dirname(fileURLToPath(import.meta.url)); // scripts/tests/lib
const f_REPO_ROOT = path.resolve(f_HERE, '..', '..', '..');
const f_LITENVI_ROOT = path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_HOOK_CONFIG_FILES = new Map([['zcode', 'hooks.json'], ['codex', 'codex.json']]);
const f_HOOK_BLOCKED = 'HOOK_BLOCKED'; // lite-ai-agent：钩子拒绝时工具抛出的错误码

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
  // 虚拟子进程门面由 f_ensureHookFixture / i_resetHookWorld 装配，同样在文件级交还——卸载幂等，
  // 用例自行复位过也无妨；不交还会把进程级虚拟命令泄漏给同进程后续文件。
  liteChildProcess.t_unmock();
});

function f_ensureHookFixture() {
  if (f_hookFixture) return f_hookFixture;
  if (liteFs.isMocked()) throw new Error('宿主钩子源码夹具须在文件卷 mock 前通过 i_hookPluginRoot 准备');
  liteChildProcess.t_mock(); // 工具调用边界的守卫经虚拟 node 子进程执行（零真实 OS 进程）
  const tmpRoot = liteFs.mkdtempSync(path.join(liteFs.realpathSync(os.tmpdir()), 'atb-mock-agent-hooks-'));
  const pluginRoot = path.join(tmpRoot, 'plugin');
  // 守卫 import 闭包：state-guard → lib/commit-store（lite 门面 + task-settings/core-base）
  // + lib/publish-flow（node:crypto），裸 specifier 经临时根挂依赖所在的那份 node_modules 符号链
  // 解析（i_dependencyRoot：自源码根逐级向上命中装有声明依赖的那份——主仓布局源码根内、工作区
  // 布局存放根链接那份，BUG-20261221-012 / BUG-20261224-005）。
  // 副本清单须跟守卫的传递 import 链同步维护：副本缺失时钩子进程启动即失败，宿主按「钩子
  // 运行失败」放行，拦截类用例会整体失真（BUG-20261204-001 修复记录；BUG-20261222-011 复发
  // 记录：swift/lintest-info 相对导入 ../../code-scan.mjs 进入闭包，清单漏拷致 26 例失真）。
  const MODULE_COPIES = [
    'scripts/state-guard.mjs',
    'scripts/lib/commit-store.mjs',
    'scripts/lib/task-settings.mjs',
    'scripts/lib/core-base.mjs',
    'scripts/lib/publish-flow.mjs',
    // commit-store 的 stack-support 单一事实源导入（BUG-20261217-019）及其间接依赖：
    // js/lintest-info 内部再相对导入 ./package-info.mjs，三项都要拷贝。
    'scripts/lib/stack-support/js/lintest-info.mjs',
    'scripts/lib/stack-support/swift/lintest-info.mjs',
    'scripts/lib/stack-support/js/package-info.mjs',
    // swift/lintest-info 再相对导入 ../../code-scan.mjs（BUG-20261221-011 引入）；该模块
    // 自身无任何导入是叶子，补一项即闭合闭包（BUG-20261222-001 / BUG-20261222-006 / BUG-20261222-011）。
    'scripts/lib/code-scan.mjs',
    // commit-store 再相对导入 ./project-dirs-store.mjs（REQ-20261221-004 提交 4a31c4a9b 引入）；
    // 该模块内部再相对导入 ./config-scope.mjs 叶子与清单内已有的 core-base、js/lintest-info，
    // 补两项即闭合闭包（BUG-20261225-005 复发记录：清单漏拷致 bin/agent 29 例拦截类用例失真）。
    'scripts/lib/project-dirs-store.mjs',
    'scripts/lib/config-scope.mjs',
  ];
  for (const rel of MODULE_COPIES) {
    const dest = path.join(pluginRoot, rel);
    liteFs.mkdirSync(path.dirname(dest), { recursive: true });
    liteFs.copyFileSync(path.join(f_REPO_ROOT, rel), dest);
  }
  try {
    liteFs.symlinkSync(i_dependencyRoot(), path.join(tmpRoot, 'node_modules'), 'dir');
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

// 命令行边界现在也经过守卫，任何用到本装配的测试都需要钩子夹具：尽量在导入时（文件卷通常
// 尚未 mock）准备好；导入时文件卷已被 mock 的测试建不了夹具，退回真实仓库根（见 f_hostPluginRoot）。
try {
  i_hookPluginRoot();
} catch (error) {
  if (!(error instanceof Error) || !error.message.includes('文件卷 mock 前')) throw error;
}

// 私有：宿主初始化用的插件根。工具调用边界的世界（i_resetHookWorld）把临时夹具根排除在 mock 外，
// 守卫从夹具副本运行；其他测试世界各自声明排除目录，看不到临时根（或夹具未建），此时退回真实
// 仓库根（这类世界都把仓库根排除在 mock 外以读取源码），守卫从仓库里的同一份源码运行。
function f_hostPluginRoot() {
  if (!f_hookFixture) return f_REPO_ROOT;
  const guard = path.join(i_hookPluginRoot(), 'scripts', 'state-guard.mjs');
  return liteFs.existsSync(guard) ? i_hookPluginRoot() : f_REPO_ROOT;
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
// 与夹具同一落点（临时根 mkdtemp 私有，suite 结束清理）。工作区布局另排除存放根依赖链接
//（i_dependencyExcludeRoots，BUG-20261221-012）：npm 依赖检查沿源码根逐级向上，链接被
// 内存卷遮住会把已装依赖误判成缺失。
export function i_resetHookWorld(projectRoot = i_MOCK_PROJECT_ROOT) {
  // 临时源码夹具可复用，但调用方上一例可能已 unmock；每次复位都重新确保进程门面可用。
  liteChildProcess.t_mock();
  liteFs.t_unmock();
  liteFs.t_mock({ exclude: [f_REPO_ROOT, f_LITENVI_ROOT, f_ensureHookFixture().tmpRoot, ...i_dependencyExcludeRoots()] });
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

// ---------- 终端边界共用 ----------
// 私有：把单个参数包成 shell 单引号字面量（内部单引号按 '\'' 断开重开），供命令串拼接。
function f_shellArg(value) {
  return `'${String(value).replaceAll("'", "'\\''")}'`;
}

// 私有：缺省的 atb 命令串——完整 CLI，指定项目目录。首个命令词写成字面量，测试入口的静态核验
//（atb/no-undeclared-entry-in-test）据此认出这是 package.json 声明的 bin 命令；动态参数只出现在其后。
function f_atbCommand(args, projectRoot) {
  return `atb ${[...args, '--dir', projectRoot].map(f_shellArg).join(' ')}`;
}

// 私有：Agent 的便捷返回值统一为 { code, signal, out, err }；被钩子拦截时 code 为 null 并带 blocked 与原因。
function f_terminalResult({ code, signal, out, err }) {
  return { blocked: false, code, signal, out, err };
}

// 私有：命令行边界的 run/call/json——tool(args) 给出宿主侧结果，这里统一断言与 JSON 解析。
function f_cliBoundary(run) {
  async function call(args) {
    const result = await run(args);
    assert.equal(result.code, 0, `模拟终端 ${args.join(' ')} 应成功：${result.err || result.out}`);
    return result.out.trim();
  }
  async function json(args) {
    return JSON.parse(await call([...args, '--json']));
  }
  return { run, call, json };
}

// 私有：钩子拒绝变成便捷返回值，其他错误（工具自身失败、装配故障）原样抛出。
async function f_toolResult(invoke) {
  try {
    return { blocked: false, result: await invoke() };
  } catch (error) {
    if (error.code === f_HOOK_BLOCKED) return { blocked: true, reason: error.message };
    throw error;
  }
}

// 私有：确保本次内存卷里装有 atb，返回含安装目录的 PATH。测试世界每个用例会重建内存卷，上一次的
// 安装随卷清掉，所以每次执行命令前都要确认（已装时只做一次存在性检查）。
function f_installedPath(cliSource) {
  return i_installedAtbEnv(process.env, cliSource).PATH;
}

// ---------- 人工终端（不经宿主工具与钩子） ----------
// 人工在终端执行完整 atb（直接启动命令）：用于接受、置计划、确认完成等人工专属操作。
export function i_createHumanTerminal({ projectRoot, cliSource } = {}) {
  if (typeof projectRoot !== 'string' || !path.isAbsolute(projectRoot)) {
    throw new TypeError('人工终端的 projectRoot 必须是绝对路径');
  }
  async function run(args) {
    if (!liteFs.isMocked()) throw new Error('人工终端需要先启用内存文件系统 mock');
    const child = liteChildProcess.spawn('atb', [...args, '--dir', projectRoot], { cwd: projectRoot, env: { ...process.env, PATH: f_installedPath(cliSource) } });
    let out = '', err = '';
    child.stdout.on('data', chunk => { out += chunk; });
    child.stderr.on('data', chunk => { err += chunk; });
    const { code, signal } = await liteChildProcess.waitForClose(child);
    return f_terminalResult({ code, signal, out, err });
  }
  return Object.freeze({ projectRoot, ...f_cliBoundary(run) });
}

// ---------- Agent 工厂 ----------
export function i_createMockAgent({ projectRoot, cliSource, protocol = 'zcode', hooks, env = {} } = {}) {
  if (typeof projectRoot !== 'string' || !path.isAbsolute(projectRoot)) {
    throw new TypeError('模拟 Agent 的 projectRoot 必须是绝对路径');
  }
  // 宿主协议（zcode / codex）在这里不校验：未登记的协议原样交给 initAdapter，由 litenvi-node 在创建宿主时
  // 报「未支持宿主协议」。宿主是首次使用工具时才创建的，所以这个错误在第一次用工具时才会出现。
  if (typeof env !== 'object' || env === null || Array.isArray(env) || Object.values(env).some((value) => typeof value !== 'string')) {
    throw new TypeError('模拟 Agent 的 env 须为字符串值的对象');
  }

  // ---- 命令行边界：Agent 经宿主终端工具执行完整 atb，执行前自动经过守卫 ----
  // 宿主终端调用直接写在本函数体里：测试入口的静态核验沿「调用 → 取宿主实例 → 终端工具」追到入口，
  // 包在通用包装函数后面会看不到。
  async function run(args) {
    if (!liteFs.isMocked()) throw new Error('模拟 Agent 需要先启用内存文件系统 mock');
    const command = f_atbCommand(args, projectRoot);
    const adapter = f_adapter(f_installedPath(cliSource));
    let raw;
    try {
      if (protocol === 'codex') {
        // Codex 终端在命令未结束时返回会话号，需轮询到会话结束；宿主按 outputRead 游标增量返回
        // 输出，轮询必须逐轮累积——覆盖式取末轮会在负载下丢掉先前增量（命令输出落在首轮窗口、
        // 进程退出拖过首轮时末轮增量恰为空，BUG-20261222-011 EXPECT-08）。
        raw = await adapter.exec_command({ cmd: command, workdir: projectRoot });
        let output = raw.output ?? '';
        for (let polls = 0; raw.session_id !== undefined && polls < 1000; polls++) {
          raw = await adapter.write_stdin({ session_id: raw.session_id, chars: '', yield_time_ms: 1000 });
          output += raw.output ?? '';
        }
        if (raw.session_id !== undefined) throw new Error('Codex 执行会话在轮询上限内未结束');
        raw = { ...raw, output };
      } else {
        raw = await adapter.Bash({ command });
      }
    } catch (error) {
      // 守卫拒绝：命令没有执行，便捷返回值标明拦截与原因，退出码为空。
      if (error.code === f_HOOK_BLOCKED) return { blocked: true, reason: error.message, code: null, signal: null, out: '', err: error.message };
      throw error;
    }
    return protocol === 'codex'
      ? f_terminalResult({ code: raw.exit_code, signal: null, out: raw.output, err: '' })
      : f_terminalResult({ code: raw.exitCode ?? null, signal: raw.signal ?? null, out: raw.stdout, err: raw.stderr });
  }

  // ---- 文件与补丁边界：经宿主实例发起真实工具调用，钩子放行才施加效果 ----
  // 私有：宿主实例懒创建——钩子配置、插件根、项目目录与安装环境在初始化时一次传入。
  // 安装目录的 PATH 在每次命令前确认（卷复位会清掉安装），值不变所以只需初始化时传一次。
  let f_hostAdapter;
  function f_adapter(installedPath = f_installedPath(cliSource)) {
    f_hostAdapter ??= initAdapter({
      protocol,
      hooks: hooks ?? path.join(f_REPO_ROOT, 'hooks', f_HOOK_CONFIG_FILES.get(protocol)),
      pluginRoot: f_hostPluginRoot(),
      cwd: projectRoot,
      env: { PATH: installedPath, ...env },
    });
    return f_hostAdapter;
  }
  const write = (filePath, content) => f_toolResult(() => f_adapter().Write({ file_path: filePath, content }));
  const edit = async (filePath, oldString, newString) => {
    const outcome = await f_toolResult(() => f_adapter().Edit({ file_path: filePath, old_string: oldString, new_string: newString }));
    return outcome.blocked ? outcome : { ...outcome, replaced: true };
  };
  // Codex 补丁工具接收补丁字符串；ZCode 接收 { patch_text }。
  const applyPatch = (patchText) => f_toolResult(() => (protocol === 'codex'
    ? f_adapter().apply_patch(patchText)
    : f_adapter().apply_patch({ patch_text: patchText })));
  // exec_command 是 Codex 宿主的终端工具；ZCode 宿主只有 Bash。
  const execCommand = (command) => f_toolResult(async () => {
    if (protocol !== 'codex') throw new TypeError('ZCode 宿主没有 exec_command 工具，可用：Bash');
    const adapter = f_adapter(f_installedPath(cliSource));
    // 与 run 的 codex 分支同口径：宿主按游标增量返回输出，轮询逐轮累积（BUG-20261222-011 EXPECT-08）。
    let raw = await adapter.exec_command({ cmd: command, workdir: projectRoot });
    let output = raw.output ?? '';
    for (let polls = 0; raw.session_id !== undefined && polls < 1000; polls++) {
      raw = await adapter.write_stdin({ session_id: raw.session_id, chars: '', yield_time_ms: 1000 });
      output += raw.output ?? '';
    }
    if (raw.session_id !== undefined) throw new Error('Codex 执行会话在轮询上限内未结束');
    return { ...raw, output };
  });
  const read = async (filePath) => {
    const outcome = await f_toolResult(() => f_adapter().Read({ file_path: filePath }));
    return outcome.blocked ? outcome : { ...outcome, content: outcome.result.content };
  };

  return Object.freeze({
    projectRoot,
    protocol,
    run,
    ...f_cliBoundary(run),
    write,
    edit,
    applyPatch,
    read,
    bash: (command, options = {}) => f_toolResult(() => f_adapter().Bash({ command, ...options })),
    execCommand,
    // 宿主实例本身：需要工具原样返回值（与上面的便捷返回值区分）或会话级操作时使用。
    get adapter() { return f_adapter(); },
  });
}
