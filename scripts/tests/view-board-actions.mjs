// 视图测试共享助手：把真实前端 action 源码（web/actions/*.mjs）注入 app.js 视图沙箱，
// 挂载 window.ATBActions 各域。背景：View 已无条件委托 action（app.js 降级实现已全部删除），
// 视图用例沙箱不再享有 View 内置降级，必须自带桥——这里加载生产源码而非行为桩，保证测试
// 口径与 action 单一事实源一致（完整生产代码 + 假环境边界）。
// 用法：vm.createContext(sandbox) 之后、加载 app.js 源码之前调用 installViewActions(sandbox)
// （或仍用兼容口 installBoardActions 只注入 board 域）。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const actionsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'actions');

// View 委托涉及的 action 域（bridge.mjs 挂载口径一致；release 域为纯薄壳通道，视图测试按需再扩）。
const VIEW_ACTION_DOMAINS = ['items', 'board', 'holds', 'tasks', 'confirms', 'settings', 'git', 'project'];

// ESM → 沙箱 IIFE：剥掉 import 声明与 export 关键字，包进立即执行函数——各域模块的顶层
// 助手（call/post 等）留在 IIFE 作用域内互不冲突，导出名经 return 收敛为域对象。
// 仅支持「同目录相对导入 + 顶层 export const/function」形态；action 模块新增其他依赖导入时，
// 对应符号在 IIFE 内未定义会显式报错（不会静默错口径）。
function toSandboxModule(file) {
  const source = fs.readFileSync(path.join(actionsDir, file), 'utf8');
  const names = [];
  const inner = source
    .replace(/^import\s[^;]*?from\s*['"][^'"]*['"];\s*$/gm, '')
    .replace(/^export\s+(async\s+function|const|function|let|var)\s+([A-Za-z_$][\w$]*)/gm, (_, kind, name) => {
      names.push(name);
      return `${kind} ${name}`;
    });
  const body = `(function(){\n${inner}\nreturn { ${names.join(', ')} };\n})()`;
  return { body, names };
}

// 注入真实 action：http.mjs（fetchApi 通道）先落沙箱全局（fetch 取沙箱替身），各域模块以
// IIFE 隔离求值后挂到 window.ATBActions（保留沙箱已注入的其他域）。无 window 的沙箱
//（非 app.js 视图世界）跳过，调用方无须区分上下文用途。
export function installViewActions(sandbox, domains = VIEW_ACTION_DOMAINS) {
  if (!sandbox?.window) return null;
  // http 通道落沙箱全局（fetchApi 等被各域 IIFE 内自由引用，须全局可见）
  const http = toSandboxModule('http.mjs');
  vm.runInContext(`Object.assign(globalThis, ${http.body})`, sandbox, { filename: 'actions/http.mjs' });
  const mounted = { ...sandbox.window.ATBActions };
  for (const domain of domains) {
    const mod = toSandboxModule(`${domain}.mjs`);
    mounted[domain] = vm.runInContext(mod.body, sandbox, { filename: `actions/${domain}.mjs` });
  }
  sandbox.window.ATBActions = mounted;
  // 与 app.js 同名的域访问口工厂：源码片段测试只截取函数区段（不含 app.js 顶部工厂定义），
  // 这里补齐同名工厂（转接 window.ATBActions），整源加载场景重复声明无害且口径一致。
  const factories = Object.keys(mounted)
    .map((d) => `function ${d}Actions(){ return window.ATBActions.${d}; }`)
    .join('\n');
  // 组件工厂兜底：片段同样可能引用 confirmComponents / taskComponents 等（真定义在 app.js
  // 顶部）。整源场景 var || 声明保留函数声明（提升的真工厂优先）；片段场景落到 no-op 回调 +
  // 沙箱 state 的最小组件，数据与回调断言仍可表达。
  const compDefaults = ['confirmComponents', 'taskComponents', 'holdComponents', 'batchComponents', 'projectComponents']
    .map((n) => `var ${n} = typeof ${n} !== 'undefined' && ${n} ? ${n} : function(){ return { state: (typeof state === 'undefined' ? {} : state), renderConfirmArea: () => {}, renderBatchDrawer: () => {}, renderHolds: () => {}, renderBoard: () => {}, poll: () => {} }; };`)
    .join('\n');
  vm.runInContext(`${factories}\n${compDefaults}`, sandbox, { filename: 'actions/bridge-factories.js' });
  return mounted;
}

// 兼容口：只注入 board 域（早期 board 迁移轮的接入口径；新用例请用 installViewActions）。
export function installBoardActions(sandbox) {
  return installViewActions(sandbox, ['board']);
}
