import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

// 复用既有环境库的时钟依赖，不安装新包、不修改宿主全局。
// import.meta.resolve 需 Node 20.6+（旧版仅在实验开关下可用）：改经 createRequire 标准 CJS
// 解析定位 litenvi-node 入口（file: 依赖同样命中），再以该入口为锚解析其自身依赖。
const dependencyRequire = createRequire(createRequire(import.meta.url).resolve('litenvi-node/environment.mjs'));
const FakeTimers = dependencyRequire('@sinonjs/fake-timers');
const actionsRoot = path.resolve(fileURLToPath(new URL('../../web/actions/', import.meta.url)));
const domains = ['http', 'board', 'project', 'items', 'holds', 'confirms', 'tasks', 'git', 'settings', 'dispatch', 'build', 'marketing', 'release', 'commands', 'discussion', 'reqDiscussion'];

// Node 17 默认无全局 Headers（--experimental-fetch 时代默认关闭；Node 18+ 才内置）：
// fixture 与 action 通道只消费「构造 + 展开为普通对象」（http.mjs 的 { ...res.headers }），
// 最小同构替身即可，不引入依赖；宿主已提供全局 Headers（Node 18+）时直接用真实现。
const HeadersShim = typeof Headers === 'undefined'
  ? class Headers { constructor(init = {}) { Object.assign(this, init ?? {}); } }
  : Headers;

export const plain = (value) => JSON.parse(JSON.stringify(value));
export function deferred() {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}
export const reply = (body, status = 200) => ({ body, status });

// 完整 ESM action + 隔离浏览器环境。只替换 HTTP、时钟、存储和 View 的输入/展示能力。
// 旧 UI 用例本身使用脚本化 HTTP，因此这里保留其响应口径，不宣称服务端端到端覆盖。
export async function actionFixture({ domain, factory, state = {}, components = {}, routes = {}, now = '2026-10-08T04:00:00Z', views = {}, storage: persistentStorage } = {}) {
  if (!vm.SourceTextModule) throw new Error('action 用例需通过 action.test.mjs 或 --experimental-vm-modules 运行');
  const clock = FakeTimers.createClock(Date.parse(now));
  const requests = [], unexpected = [], events = [];
  const storage = () => {
    const entries = new Map();
    return { getItem: (key) => entries.get(String(key)) ?? null, setItem: (key, value) => entries.set(String(key), String(value)), removeItem: (key) => entries.delete(String(key)), entries };
  };
  const localStorage = persistentStorage === undefined ? storage() : persistentStorage, sessionStorage = storage();
  const context = vm.createContext({ URL, URLSearchParams, Buffer, Headers: HeadersShim, console,
    Date: clock.Date, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
    setInterval: clock.setInterval, clearInterval: clock.clearInterval, localStorage, sessionStorage,
    AbortController,
    AbortSignal: { timeout(ms) {
      const controller = new AbortController();
      clock.setTimeout(() => controller.abort(new DOMException('请求超时', 'TimeoutError')), ms);
      return controller.signal;
    } },
  });
  context.window = context;
  Object.assign(context, views);
  context.fetch = async (rawUrl, options = {}) => {
    const url = new URL(rawUrl, 'http://board.test');
    const request = { url: String(rawUrl), path: url.pathname, query: Object.fromEntries(url.searchParams), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null, signal: options.signal };
    requests.push(request);
    const key = `${request.method} ${request.path}`;
    if (url.origin !== 'http://board.test' || !Object.hasOwn(routes, key)) {
      unexpected.push(key);
      throw new Error(`未声明 HTTP 调用：${key}`);
    }
    const route = typeof routes[key] === 'function' ? routes[key](request) : routes[key];
    const result = await new Promise((resolve, reject) => {
      const abort = () => reject(options.signal.reason);
      if (options.signal?.aborted) { abort(); return; }
      options.signal?.addEventListener('abort', abort, { once: true });
      Promise.resolve(route).then(resolve, reject).finally(() => options.signal?.removeEventListener('abort', abort));
    });
    assert.ok(result && Number.isInteger(result.status), `HTTP 脚本必须声明状态码：${key}`);
    return { ok: result.status >= 200 && result.status < 300, status: result.status, statusText: '',
      headers: new HeadersShim({ 'content-type': 'application/json' }), json: async () => plain(result.body ?? {}) };
  };
  const modules = new Map();
  async function load(identifier) {
    if (modules.has(identifier)) return modules.get(identifier);
    const file = fileURLToPath(identifier);
    if (!file.startsWith(`${actionsRoot}${path.sep}`)) throw new Error(`越出 action 源码加载边界：${file}`);
    const module = new vm.SourceTextModule(fs.readFileSync(file, 'utf8'), { context, identifier });
    modules.set(identifier, module);
    await module.link((specifier, parent) => load(new URL(specifier, parent.identifier).href));
    return module;
  }
  const exports = {};
  for (const name of domains) {
    const module = await load(pathToFileURL(path.join(actionsRoot, `${name}.mjs`)).href);
    if (module.status === 'linked') await module.evaluate();
    exports[name] = module.namespace;
  }
  context.ATBActions = exports;
  const record = (name) => (...args) => { events.push({ name, args }); };
  const viewCallbacks = ['render', 'toast', 'focusPlanError', 'focusPlanEditor', 'focusFirstError', 'focusBoardError',
    'renderDetail', 'renderDetailNoticeOnly', 'renderList', 'renderView', 'renderRecent', 'renderHistory', 'renderOutput',
    'syncButtons', 'showInitBusy', 'setSwitchSaving', 'showSwitchSaveError', 'notifyState', 'closeSwitchDialog',
    'showToast', 'showToastGrowth', 'setDetailFeedback', 'emitState', 'openPrompt', 'setDetailOpen',
    'clearSearchInput', 'applyTab', 'showSwitchDialog', 'setBusy', 'closeModal', 'setView', 'revealDiscussion', 'closeDrawer', 'closeEditPanel', 'setEditBusy', 'editMsg',
    'restoreEditFocus', 'focusEditTitle', 'renderBoard', 'renderBatchDrawer', 'renderConfirmArea', 'beginConfirmContinue',
    'endConfirmContinue', 'confirmPanelMsg', 'setConfirmButtonsDisabled', 'markConnection', 'setSearchLoading', 'syncSearchClearBtn', 'renderSearchHits'];
  const boundary = { state, ...Object.fromEntries(viewCallbacks.map((name) => [name, record(name)])), ...components };
  const factoryName = factory || { board: 'createBoardInteractionActions', items: 'createItemInteractionActions', confirms: 'createConfirmInteractionActions' }[domain]
    || `create${domain[0].toUpperCase()}${domain.slice(1)}Actions`;
  const action = exports[domain][factoryName](boundary);
  // 兼容旧纯规则用例的参数表达式；绑定完整生产方法，不求值任何被截取的业务源码。
  Object.assign(context, exports[domain], action);
  let disposed = false;
  return { action, exports, state, requests, events, localStorage, sessionStorage, clock, routes,
    globals: context,
    evaluate: (expression) => vm.runInContext(expression, context),
    async until(predicate, label = 'action 收敛') {
      for (let i = 0; i < 50 && !predicate(); i++) await clock.tickAsync(0);
      assert.ok(predicate(), `未完成：${label}`);
    },
    async dispose() {
      if (disposed) return;
      disposed = true;
      clock.reset();
      assert.equal(clock.countTimers(), 0, 'action 环境清理后不得遗留计时器');
      assert.deepEqual(unexpected, [], '不得吞掉未声明的 HTTP 调用');
    },
  };
}
