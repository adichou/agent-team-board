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

// View 委托涉及的 action 域（bridge.mjs 挂载口径一致）。
const VIEW_ACTION_DOMAINS = ['items', 'board', 'holds', 'tasks', 'confirms', 'settings', 'git', 'project', 'dispatch', 'release', 'marketing', 'build', 'commands', 'discussion', 'reqDiscussion'];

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
  vm.runInContext(fs.readFileSync(path.join(actionsDir, "..", "doc-view.js"), "utf8"), sandbox, { filename: "doc-view.js" });
  // 组件工厂兜底：片段可能引用 confirmComponents / taskComponents 等（真定义在 app.js 顶部）。
  // 整源场景 var || 声明保留函数声明（提升的真工厂优先）；片段场景落到 no-op 回调 + 沙箱
  // state 的最小组件，数据与回调断言仍可表达。
  const compDefaults = ['confirmComponents', 'taskComponents', 'holdComponents', 'batchComponents', 'projectComponents']
    .map((n) => `var ${n} = typeof ${n} !== 'undefined' && ${n} ? ${n} : function(){ return { state: (typeof state === 'undefined' ? {} : state), renderConfirmArea: () => {}, renderBatchDrawer: () => {}, renderHolds: () => {}, renderBoard: () => {}, poll: () => {} }; };`)
    .join('\n');
  vm.runInContext(compDefaults, sandbox, { filename: 'actions/bridge-factories.js' });
  // 片段夹具仍通过生产工厂执行业务，未使用的界面能力可以缺省。
  const appSource = fs.readFileSync(path.join(actionsDir, '..', 'app.js'), 'utf8');
  for (const name of ['clearSearchInput', 'beginConfirmContinue', 'endConfirmContinue', 'readConfirmNote', 'readSearchQuery', 'setSearchLoading', 'readEditInput', 'focusEditTitle', 'markConnection']) {
    const start = appSource.indexOf(`function ${name}(`);
    if (start < 0) throw new Error(`缺少 View 展示回调：${name}`);
    const line = appSource.slice(start, appSource.indexOf('\n', start));
    // 兼容单行和多行的纯 UI 回调，避免只取声明首行形成不完整函数。
    const fn = line.trimEnd().endsWith('}') ? line : appSource.slice(start, appSource.indexOf('\n}', start) + 2);
    vm.runInContext(`var ${name} = typeof ${name} !== 'undefined' ? ${name} : ${fn};`, sandbox);
  }
  const busySetter = appSource.match(/function setNewFormBusy\(busy\) \{[\s\S]*?\n}/)[0];
  vm.runInContext(`var setNewFormBusy = typeof setNewFormBusy !== 'undefined' ? setNewFormBusy : ${busySetter};
    var newFormActions = typeof newFormActions !== 'undefined' ? newFormActions : function() {
      if (!newFormActions.instance) newFormActions.instance = window.ATBActions.items.createNewFormActions({
        state, toast, closeModal, setView, poll, setBusy: setNewFormBusy,
        revealDiscussion: (id) => window.ATBOncall?.reveal(id),
      });
      return newFormActions.instance;
    };`, sandbox);
  for (const name of ['itemInteractionActions', 'confirmInteractionActions', 'boardInteractionActions']) {
    const match = appSource.match(new RegExp(`function ${name}\\(\\) \\{[\\s\\S]*?\\n}`));
    if (!match) throw new Error(`缺少生产工厂装配：${name}`);
    const call = match[0].match(/window\.ATBActions\.(\w+)\.(\w+)\(\{([\s\S]*?)\}\)/);
    const fields = call[3].split(/,\s*/).map((field) => field.split(':')[0].trim()).map((key) => `${key}: typeof ${key} === 'undefined' ? undefined : ${key}`).join(', ');
    vm.runInContext(`var ${name} = typeof ${name} !== 'undefined' ? ${name} : function() { return window.ATBActions.${call[1]}.${call[2]}({ ${fields} }); };`, sandbox);
  }
  return mounted;
}

// 兼容口：只注入 board 域（早期 board 迁移轮的接入口径；新用例请用 installViewActions）。
export function installBoardActions(sandbox) {
  return installViewActions(sandbox, ['board']);
}
