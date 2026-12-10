// 派发装配共享辅助：bin/agent 各组 Agent 流程用例与保留的提示词用例（BUG-20261129-006 SC-06）
// 经此共享「进程级调度模块钩子」与「最小条目账本播种」两件装配。这里曾是 Codex 后台自动派发
// 用例的完整共享世界（独立项目根、worker 假 CLI、派发设置播种、运行记录读取等）；那批用例以
// Codex 后台自动派发为被测对象，已随 REQ-20261209-003 淘汰删除，失去消费方的装配随之移除，
// 现役子代理模式的 Agent 流程用例（scripts/tests/bin/agent/）继续使用本文件的保留面。
// 注册时机：i_installDispatchHook 的 register() 在测试文件模块体执行（先于 ensureServer 的
// atb 动态导入）。
import { register } from 'node:module';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';

// node 命令集（lite 进程内 spawn 链执行载体，bin/agent 用例的 atb spawn 依赖它）：显式安装
// ——导入不登记，mgr 不自动加载命令集；幂等，多测试文件共享进程时重复调用无副作用
t_installNodeCommands();


let f_hookInstalled = false;
const f_modules = ['scheduler', 'codex-adapter', 'codex-preflight'].map(name => new URL(`../../lib/${name}.mjs`, import.meta.url).href);
const f_child = 'data:text/javascript,' + encodeURIComponent(`import cp from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-child_process.mjs'))}; export const spawn = cp.spawn, spawnSync = cp.spawnSync, execFileSync = cp.execFileSync;`);
const f_timerPrepend = `import { liteProcess as process } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-process.mjs'))};\nimport { setTimeout, clearTimeout, setInterval, clearInterval, Date } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-timer.mjs'))};\n`;

// 进程级装配（幂等）：重绑调度/适配模块的子进程与进程面，并注入 lite-timer 遮蔽绑定——
// 用例不需要虚拟时钟时 lite-timer 处于透传态，行为与原生一致。
export function i_installDispatchHook() {
  if (f_hookInstalled) return;
  f_hookInstalled = true;
  register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(specifier, context, next) {
  if (specifier === 'node:child_process' && ${JSON.stringify(f_modules)}.includes(context.parentURL)) return { url: ${JSON.stringify(f_child)}, shortCircuit: true };
  return next(specifier, context);
}
export async function load(url, context, next) {
  const result = await next(url, context);
  if (${JSON.stringify(f_modules.slice(0, 2))}.includes(url)) return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });
}

// ---------- 最小条目账本 ----------

// 板根（产品 dataDir 语义：含 data/ 与 runtime/ 的 agent-team-board 目录）
const f_dataDirOf = (root) => `${root}/agent-team-board`;
const f_runtimeOf = (root) => `${root}/agent-team-board/runtime`;

// 最小条目账本：listItems 只需 data/<类型>/<单号>/ 目录与 runtime/status/<单号>.json
export function i_seedLedgerItem(root, { id, type = 'requirement', title = '派发条目', status = 'planned', owner = null, createdAt = null }) {
  const dir = `${f_dataDirOf(root)}/data/${type === 'bug' ? 'bugs' : 'requirements'}/${id}`;
  liteFs.mkdirSync(dir, { recursive: true });
  liteFs.writeFileSync(`${dir}/README.md`, `# ${id} ${title}\n`);
  liteFs.mkdirSync(`${f_runtimeOf(root)}/status`, { recursive: true });
  const now = createdAt || '2026-10-01T08:00:00.000Z';
  liteFs.writeFileSync(`${f_runtimeOf(root)}/status/${id}.json`, JSON.stringify({
    id, type, title, status, parent: null, owner, createdAt: now, updatedAt: now,
    agentCompletedAt: null, lastReport: null, history: [], docs: {},
  }));
}
