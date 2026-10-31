// 视图测试共享助手：把真实前端 action 源码（web/actions/*.mjs）注入 app.js 视图沙箱，
// 挂载 window.ATBActions 各域。背景：View 已无条件委托 action（app.js 降级实现已全部删除），
// 视图用例沙箱不再享有 View 内置降级，必须自带桥——这里加载生产源码而非行为桩，保证测试
// 口径与 action 单一事实源一致（完整生产代码 + 假环境边界）。
// 用法：vm.createContext(sandbox) 之后、加载 app.js 源码之前调用 installViewActions(sandbox)
// （或仍用兼容口 installBoardActions 只注入 board 域）。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const ts = createRequire(import.meta.url)('typescript');
const legacyRoutes = JSON.parse(fs.readFileSync(new URL('./lib/view-action-routes.json', import.meta.url), 'utf8'));
import { fileURLToPath } from 'node:url';

const actionsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'actions');

// View 委托涉及的 action 域（bridge.mjs 挂载口径一致）。
const VIEW_ACTION_DOMAINS = ['application', 'app', 'files', 'items', 'board', 'holds', 'tasks', 'confirms', 'homepageRepo', 'settings', 'git', 'project', 'dispatch', 'release', 'marketing', 'build', 'commands', 'discussion', 'reqDiscussion'];

// ESM → 沙箱 IIFE：剥掉 import 声明与 export 关键字，包进立即执行函数——各域模块的顶层
// 助手（call/post 等）留在 IIFE 作用域内互不冲突，导出名经 return 收敛为域对象。
// 同目录具名导入接到真实域模块；http 通道通过沙箱全局使用。顶层导出保持域隔离。
function toSandboxModule(file) {
  const source = fs.readFileSync(path.join(actionsDir, file), 'utf8');
  const names = [];
  const inner = source
    // 旧 View 沙箱以自身 AbortSignal 作为环境边界，与其 fetch 通道一致；保留完整 action 逻辑。
    .replace(/^import\s*\{\s*AbortSignal\s*\}\s*from\s*['"]litenvi-node\/lite-browser-timer\.mjs['"];\s*$/gm, '')
    .replace(/^import\s*\{([^}]+)\}\s*from\s*['"]\.\/(\w+)\.mjs['"];\s*$/gm, (_, imported, domain) => domain === 'http' ? '' : imported.split(',').map(name => `const ${name.trim()} = (...args) => window.ATBActions.${domain}.${name.trim()}(...args);`).join('\n'))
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
  if (!sandbox) return null;
  sandbox.window ||= {};
  // http 通道落沙箱全局（fetchApi 等被各域 IIFE 内自由引用，须全局可见）
  const http = toSandboxModule('http.mjs');
  vm.runInContext(`Object.assign(globalThis, ${http.body})`, sandbox, { filename: 'actions/http.mjs' });
  const mounted = { ...sandbox.window.ATBActions };
  for (const domain of [...new Set([...VIEW_ACTION_DOMAINS, ...domains])]) {
    const mod = toSandboxModule(`${domain}.mjs`);
    mounted[domain] = vm.runInContext(mod.body, sandbox, { filename: `actions/${domain}.mjs` });
  }
  sandbox.window.ATBActions = mounted;
  sandbox.ATBActions = mounted;
  // 部分经典脚本夹具先求值 View，桥就绪后由生产初始化补齐空状态。
  vm.runInContext(`if (typeof state !== 'undefined' && Object.keys(state).length === 0) window.ATBActions.app.createAppActions({ state }).initialize();`, sandbox);
  vm.runInContext(fs.readFileSync(path.join(actionsDir, "..", "doc-view.js"), "utf8"), sandbox, { filename: "doc-view.js" });
  const appSource = fs.readFileSync(path.join(actionsDir, '..', 'app.js'), 'utf8');
  const source = ts.createSourceFile('app.js', appSource, ts.ScriptTarget.Latest, true);
  const functions = new Map(source.statements.filter(ts.isFunctionDeclaration).map(fn => [fn.name.text, fn.getText(source)]));
  // 片段夹具只装配真实 UI 能力；业务从完整 application action 入口执行。
  const actualUi = ["confirmPanelMsg", "confirmClassifyBarHtml", "confirmReasonLayeredHtml", "confirmTaskHtml", "hideProjectManagementPanel", "restoreProjectManagementFocus", "showGlobalPanel", "hideGlobalPanel", "showDispatchBadge", "showProjPanel", "rememberNavigation", "showProjTarget", "focusProjPath", "showConfirmReadError", "showDrawerLoading", "hideDrawer", "showEditPanel", "hideEditPanel", "showHoldPanel", "hideHoldPanel", "openConfirmPanel", "openHoldPanel", "openEditPanel", "showConfirmPanel", "hideConfirmPanel", "paintView", "showProjBatchConfirm", "hideProjBatchConfirm", "showProjRemoveConfirm", "hideProjRemoveConfirm", "paintItemPolicy", "showItemPolicy", "showPolicyError", "showModelError", "paintRunLog", "paintProbeBusy", "requestSessionOpen", "setQuickEntryBusy", "prepareEditRead", "fillEditForm", "editReadError", "showDocPlaceholder", "renderItemDoc", "renderHoldQuestions", "collectHoldAnswers", "setHoldSaveBusy", "showFile", "scrollLastLayer", "restoreSearchInput", "restoreGlobalSearchInput", "clearSearchInput", "beginConfirmContinue", "endConfirmContinue", "readConfirmNote", "readSearchQuery", "setSearchLoading", "readEditInput", "focusEditTitle", "markConnection", "setNewFormBusy"];
  for (const name of actualUi) if (functions.has(name)) vm.runInContext(`var ${name} = typeof ${name} !== 'undefined' ? ${name} : ${functions.get(name)};`, sandbox);
  const configNames = ['VIEWS', 'HIDDEN_VIEWS', 'HIDDEN_VIEW_LABEL', 'TASK_PANES'];
  const configDefaults = new Map();
  for (const stmt of source.statements) if (ts.isVariableStatement(stmt)) for (const decl of stmt.declarationList.declarations) {
    const name = decl.name.getText(source);
    if (configNames.includes(name)) configDefaults.set(name, decl.initializer.getText(source));
  }
  const getter = source.statements.find(fn => ts.isFunctionDeclaration(fn) && fn.name.text === 'applicationActions');
  let config;
  function findConfig(node) { if (ts.isCallExpression(node) && node.expression.getText(source).endsWith('.createApplicationActions')) config = node.arguments[0]; ts.forEachChild(node, findConfig); }
  findConfig(getter);
  const fields = config.properties.map(prop => {
    const key = prop.name.getText(source);
    if (ts.isShorthandPropertyAssignment(prop)) return `${key}: typeof ${key} === 'undefined' ? ${key === 'state' ? 'window.ATBActions.app.createState()' : configNames.includes(key) ? configDefaults.get(key) : '{}'} : ${key}`;
    if (/\$\(/.test(prop.initializer.getText(source))) return prop.getText(source);
    const fn = functions.has(key) ? key : null;
    return fn ? `${key}: (...args) => typeof ${fn} === 'undefined' ? undefined : ${fn}(...args)` : prop.getText(source);
  }).join(',\n');
  vm.runInContext(`var applicationActions = typeof applicationActions !== 'undefined' ? applicationActions : (() => { let instance; return function() { return instance ||= window.ATBActions.application.createApplicationActions({ ${fields} }); }; })();`, sandbox);
  const getters = { appActions: 'app', fileInteractionActions: 'files', settingsInteractionActions: 'settings', holdInteractionActions: 'holds', taskInteractionActions: 'tasks', newFormActions: 'newForm', itemInteractionActions: 'items', confirmInteractionActions: 'confirms', boardInteractionActions: 'board' };
  for (const [name, key] of Object.entries(getters)) vm.runInContext(`var ${name} = typeof ${name} !== 'undefined' ? ${name} : function() { return applicationActions().${key}; };`, sandbox);
  // 旧用例的入口别名只转向生产 action；不重建或替换业务实现。
  for (const [name, route] of Object.entries(legacyRoutes)) vm.runInContext(`var ${name} = typeof ${name} !== 'undefined' ? ${name} : function(...args) { return ${route.target}(...args); };`, sandbox);
  installModuleActions(sandbox);
  return mounted;
}

// 兼容口：只注入 board 域（早期 board 迁移轮的接入口径；新用例请用 installViewActions）。
export function installBoardActions(sandbox) {
  return installViewActions(sandbox, ['board']);
}

// 装配测试需要完整声明；跳过顶层事件绑定与 boot，不截断后半段 UI 和状态容器。
export function viewDefinitions(text) {
  const source = ts.createSourceFile('app.js', text, ts.ScriptTarget.Latest, true);
  return "'use strict';\n" + source.statements.filter(node => ts.isFunctionDeclaration(node) || ts.isVariableStatement(node)).map(node => node.getText(source)).join('\n');
}

// 仅为原来抑制轮询的 UI 夹具声明读取回包；业务 poll 保持真实执行。
// 写请求继续交给用例 HTTP 脚本，读取请求单独留痕，不混入原操作次数断言。
export function scriptBoardReads(sandbox) {
  const reads = [];
  let writeScript = sandbox.fetch;
  const read = async (url, options = {}) => {
    const path = new URL(String(url), 'http://board.test').pathname;
    const method = options.method || 'GET';
    const declared = method === 'GET' && (['/api/board', '/api/holds', '/api/commit/item-status', '/api/dispatch/pending'].includes(path) || /^\/api\/item\/[^/]+$/.test(path));
    if (!declared) return writeScript(url, options);
    reads.push({ url, options });
    const state = vm.runInContext('state', sandbox);
    const value = path === '/api/board' ? state.board
      : /^\/api\/item\/[^/]+$/.test(path) ? state.drawer?.item || state.board?.items?.find(item => item.id === decodeURIComponent(path.split('/').at(-1)))
      : path === '/api/commit/item-status' ? { rows: [] }
      : { items: [], count: 0 };
    if (value == null) return writeScript(url, options);
    return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(value)) };
  };
  Object.defineProperty(sandbox, 'fetch', { configurable: true, get: () => read, set: next => { writeScript = next; } });
  reads.release = () => Object.defineProperty(sandbox, 'fetch', { configurable: true, writable: true, value: writeScript });
  return reads;
}

export function loadViewFunctions(sandbox, names) {
  const text = fs.readFileSync(path.join(actionsDir, '..', 'app.js'), 'utf8');
  const source = ts.createSourceFile('app.js', text, ts.ScriptTarget.Latest, true);
  const functions = new Map(source.statements.filter(ts.isFunctionDeclaration).map(fn => [fn.name.text, fn.getText(source)]));
  for (const name of names) if (functions.has(name)) vm.runInContext(functions.get(name), sandbox, { filename: `view/${name}.js` });
}

// 模块片段夹具接入真实领域工厂；只为未声明的界面显示能力提供空回调。
function installModuleActions(sandbox) {
  for (const domain of ['build', 'release', 'commands']) {
    const text = fs.readFileSync(path.join(actionsDir, '..', `${domain}.js`), 'utf8');
    const source = ts.createSourceFile(`${domain}.js`, text, ts.ScriptTarget.Latest, true);
    let getter, config;
    const name = `${domain}Actions`;
    function find(node) { if (ts.isFunctionDeclaration(node) && node.name?.text === name) getter = node; ts.forEachChild(node, find); }
    find(source);
    function findConfig(node) {if(ts.isCallExpression(node)&&node.expression.getText(source).endsWith(`.create${domain[0].toUpperCase()}${domain.slice(1)}Actions`))config=node.arguments[0];ts.forEachChild(node,findConfig);}
    findConfig(getter);
    vm.runInContext(`var moduleFixtureState = typeof moduleFixtureState !== 'undefined' ? moduleFixtureState : function(domain) {
      const value = typeof state === 'undefined' ? window.ATBActions[domain]['create' + domain[0].toUpperCase() + domain.slice(1) + 'State']() : state;
      if (domain === 'build' && !value.data) {
        const selected = typeof selVersion === 'function' ? selVersion() : null;
        const id = selected?.id || value.pf?.verId;
        if (id) { value.data = {versions: [selected || {id}]}; value.selVerId = id; if (value.pf && value.pf.verId == null) value.pf.verId = id; }
      }
      return value;
    };`, sandbox);
    const fields = config.properties.map(prop => {
      const key = prop.name.getText(source);
      if (ts.isShorthandPropertyAssignment(prop)) return `${key}: typeof ${key} === 'undefined' ? ${key === 'state' ? `moduleFixtureState('${domain}')` : 'undefined'} : ${key === 'state' ? `moduleFixtureState('${domain}')` : key}`;
      if (key === 'requestSessionOpen') return `${key}: (url) => { if (typeof location !== 'undefined') location.href = url; }`;
      if (key === 'removeEditDialog' || key === 'removeReviewDialog') return `${key}: () => { if (typeof $ !== 'undefined') ${prop.initializer.body.getText(source)}; }`;
      return `${key}: (...args) => typeof ${key} === 'undefined' ? undefined : ${key}(...args)`;
    }).join(',\n');
    vm.runInContext(`var ${name} = typeof ${name} !== 'undefined' ? ${name} : (() => {let instance;return function() {return instance ||= window.ATBActions.${domain}.create${domain[0].toUpperCase()}${domain.slice(1)}Actions({${fields}});};})();`, sandbox);
  }
}
