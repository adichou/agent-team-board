// ATB 专属装配：服务器、传输、时钟、存储和 VM 均由 litenvi-node 提供。
// 成功结果来自真实 server/core；只允许声明传输故障，不允许替换成功回包。
// 单独运行用例同样封锁原生网络；请求只进入库的内存 mock。
import 'litenvi-node/network-guard.cjs';
import { fileURLToPath } from 'node:url';
import { buildMockEnvironment } from 'litenvi-node/environment.mjs';
const serverFile = fileURLToPath(new URL('../../server.mjs', import.meta.url));
const domains = ['http', 'app', 'application', 'files', 'board', 'project', 'items', 'holds', 'confirms', 'tasks', 'git', 'settings', 'dispatch', 'build', 'marketing', 'release', 'commands', 'discussion', 'reqDiscussion', 'testing'];
export const plain = value => JSON.parse(JSON.stringify(value));
export function deferred() {
    let resolve, reject;
    const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
    return { promise, resolve, reject };
}
// 旧故障用例的临时接口：仅错误状态可转换为传输故障；成功脚本立即拒绝。
export function reply(body, status = 200) {
    if (status < 400 || status > 599) {
        throw new Error('成功回包必须由真实 server/core 产生，请使用服务器初始数据或实际 API 操作');
    }
    return { status, body };
}
export async function actionFixture({ domain, factory, state = {}, components = {}, routes = {}, now = '2026-10-08T04:00:00Z', views = {}, seed, setup, failWrite, initialized = true, storage: initialStorage } = {}) {
    const projectRoot = components.state?.project || state.project || '/p';
    const serverModules = ['core', 'batch', 'product-release-store', 'build-store', 'marketing-store', 'refine-store', 'dispatch-store', 'hold-store', 'confirm-store', 'release-store', 'oncall-store', 'req-disc-store', 'docs-check-store'];
    const environment = await buildMockEnvironment({ srcRoot: serverFile, projectRoot, now, failWrite, initialStorage: initialStorage === null ? { local: null } : initialStorage?.getItem ? { local: Object.fromEntries(Array.from({ length: initialStorage.length }, (_, i) => { const key = initialStorage.key(i); return [key, initialStorage.getItem(key)]; })) } : initialStorage || {}, env: { ATB_HOST: '127.0.0.1', ATB_PORT: '8888', ATB_REGISTRY: '/mock/registry.json' },
        initialData: fs => {
            fs.mkdirSync(projectRoot, { recursive: true });
            if (initialized) {
                fs.mkdirSync(`${projectRoot}/agent-team-board/data/requirements`, { recursive: true });
                fs.mkdirSync(`${projectRoot}/agent-team-board/data/bugs`, { recursive: true });
                fs.mkdirSync(`${projectRoot}/agent-team-board/runtime/status`, { recursive: true });
                fs.writeFileSync('/mock/registry.json', JSON.stringify({ version: 1, projects: [projectRoot] }));
                fs.writeFileSync(`${projectRoot}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
            }
            fs.writeFileSync(`${projectRoot}/.gitignore`, 'agent-team-board/runtime/\n');
            seed?.(fs, projectRoot);
        }, sideEntries: domains.map(key => ({ key, file: fileURLToPath(new URL(`../../web/actions/${key}.mjs`, import.meta.url)) })).concat(serverModules.map(key => ({ key, file: fileURLToPath(new URL(`../../lib/${key}.mjs`, import.meta.url)) }))) });
    const exports = environment.exports, clock = environment.clock, events = [];
    const removes = new Map();
    // 旧用例的声明语法仅委托库的故障接口，不实现 HTTP 调度或回包。
    const faults = new Proxy({}, {
        set(target, key, value) {
            removes.get(key)?.();
            delete target[key];
            if (value == null) {
                removes.delete(key);
                return true;
            }
            if (typeof value === 'function') {
                throw new Error('不再提供脚本化 HTTP 回包，请改用显式传输故障');
            }
            const [method, ...parts] = key.split(' ');
            removes.set(key, environment.http.injectFault({ method, path: parts.join(' '), ...value }));
            target[key] = value;
            return true;
        },
        deleteProperty(target, key) {
            removes.get(key)?.();
            removes.delete(key);
            delete target[key];
            return true;
        },
    });
    try {
        environment.expose({ ATBActions: exports, state, ...views });
        if (setup) await setup(environment, exports, projectRoot);
        for (const [key, value] of Object.entries(routes))
            faults[key] = value;
        const record = name => (...args) => events.push({ name, args });
        const viewCallbacks = ['renderConfirmResumeCard', 'setResumeBusy', 'render', 'toast', 'focusPlanError', 'focusPlanEditor', 'focusFirstError', 'focusBoardError',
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
        environment.expose({ ...exports[domain] });
        environment.expose(action);
        return { action, exports, state, events, clock, environment, server: environment, http: environment.http, routes: faults,
            get requests() { return environment.http.requests.filter(r => r.source === 'fetch').map(r => ({ ...r, query: Object.fromEntries(new URLSearchParams(r.query)), body: r.body ?? null })); },
            localStorage: environment.localStorage, sessionStorage: environment.sessionStorage,
            globals: new Proxy({}, { get: (_target, name) => environment.global(name) }), evaluate: environment.evaluate, until: environment.until,
            dispose: environment.dispose,
        };
    }
    catch (error) {
        await environment.dispose();
        throw error;
    }
}
