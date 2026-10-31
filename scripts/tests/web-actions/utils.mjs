// ATB 项目专属测试助手（web-actions lite 链）：用例面与 VM 版 utils 契约同构（bootAtb*
// / environment.exports.<域> / fs / git.log / http.requests / clock / expose / until），
// 底层引擎换 lite 口径——lite 门面内存卷 + 进程内 serveCmd + 真实 loopback socket，
// action 模块经宿主真实 import 加载（不再进 VM realm）。共享引擎进程级单例：每环境
// 「卷复位 + 全局边界互换（fetch/Date/定时器/存储/failWrite）+ 账本清零」实现隔离，
// dispose 还原边界。View–Action 口径不变：用例从 action 层进入，DOM 不进测试范围。
// 单独运行用例与整跑同构：外呼仅真实 loopback（lite-server 承载）；VM 时代的 network-guard
// 不再挂载——lite 语义本身即真实 loopback socket（与 blackbox lite 骨架同口径）。
import assert from 'node:assert/strict';
import http from 'node:http';
import { setTimeout as realSleep, clearTimeout as realClearTimeout } from 'node:timers';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import 'litenvi-node/lite-cmd-git.mjs'; // git 命令集显式导入加载（mgr 登记——共享 git 脚本的宿主）
import 'litenvi-node/lite-cmd-os.mjs'; // os 命令集（cd/exit/kill——liteProcess 门面转调依赖）
import net from 'node:net';
import { installGitScript, gitLedger, commitHashOf } from '../lib/lite-git-script.mjs';

// Mock 世界常量：ATB 用例的缺省虚拟项目根（个别夹具可经 options.projectRoot 覆盖——
// 服务端按请求参数逐请求解析项目，无须世界级固定）。
export const PROJECT_ROOT = '/mock/project';

const boardRootOf = (root = PROJECT_ROOT) => `${root}/agent-team-board`;

// ---------- ATB 装配：生产入口、进程环境与看板初始数据 ----------
// 引擎入口 = atb.mjs 的 serveCmd（进程内启动看板服务，lite-board 同款）；server.mjs 是被
// serveCmd 引导的服务本体，模块加载期读取 ATB_PORT / ATB_REGISTRY。
const atbServerFile = fileURLToPath(new URL('../../atb.mjs', import.meta.url));

// 写入失败注入谓词：命中看板状态文件的写入按 EIO 失败（状态容错用例经 options.failWrite 启用）。
export const failOnStatusWrite = (target) => typeof target === 'string' && target.includes('/runtime/status/');

// 看板初始数据（lite 口径同 VM 版）：registry 经 ATB_REGISTRY 指向 /mock/registry.json，
// 项目根可变（actionFixture 的 /p、/p/a 等多项目口径），骨架 + 计数器 + .gitignore 同构。
function initialAtbBoardData(filesystem, projectRoot, uninitializedBoard) {
  if (uninitializedBoard) {
    filesystem.mkdirSync(projectRoot, { recursive: true });
    return;
  }
  const boardRoot = boardRootOf(projectRoot);
  for (const relative of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) {
    filesystem.mkdirSync(`${boardRoot}/${relative}`, { recursive: true });
  }
  filesystem.mkdirSync('/mock', { recursive: true }); // registry 宿主目录（ATB_REGISTRY 指向卷内 /mock/registry.json）
  filesystem.writeFileSync('/mock/registry.json', JSON.stringify({ version: 1, projects: [projectRoot] }));
  filesystem.writeFileSync(`${boardRoot}/runtime/config.json`, JSON.stringify({
    version: 1, date: '20261008', counters: { requirement: 0, bug: 0 },
  }));
  filesystem.writeFileSync(`${projectRoot}/.gitignore`, 'agent-team-board/runtime/\n');
}

// ---------- 共享 lite 引擎（进程级单例）：mock 门面 → git/npm 脚本 → serveCmd ----------
const REAL_ROOT = path.resolve(fileURLToPath(new URL('../../../', import.meta.url)));
let engine = null;
let activeEnvironments = 0;

async function ensureEngine() {
  if (engine) return engine;
  // 端口先于一切：server.mjs 在模块加载期读 ATB_PORT / ATB_REGISTRY（lite-server 据此真实绑定）
  process.env.ATB_PORT = String(await new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
  }));
  process.env.ATB_REGISTRY = '/mock/registry.json';
  liteHttp.mock();
  liteServer.mock();
  liteChildProcess.mock();
  liteFs.mock({ exclude: [REAL_ROOT] }); // 真实仓库根排除（服务静态资源走真实盘），其余全卷内
  liteFs.mkdirSync('/tmp', { recursive: true });
  liteProcess.mock({ cwd: PROJECT_ROOT });
  // 假根看板骨架：boot 期 dataDirFrom 向上查找 `<dir>/agent-team-board/data` 须命中、serveCmd
  // 的守护 spawn 以 cwd=projectRoot 落地（liteFs 卷内校验存在性）——先于首个卷复位
  liteFs.mkdirSync(path.join(PROJECT_ROOT, 'agent-team-board', 'data'), { recursive: true });
  // git 脚本共享（blackbox lite 骨架同源）；提交时间取冻结时钟（VM 沙盒口径：提交时间即
  // Mock 时钟）、缺省分支 main（对齐 VM 沙盒「默认分支 main」）；status 脚刻按环境取值
  installGitScript({
    mgr, liteFs, projectRoot: PROJECT_ROOT,
    getNow: () => new Date().toISOString(),
    defaultBranch: 'main',
    initialBranches: ['main'],
    verifyRequiresBirth: true,
    // 确定性提交号（VM cryptoMock 口径）：第 n 条提交 = 序号字节重复 20 次（'0101…'、'0202…'）
    hashOf: (subject, index) => String((index + 1) % 256).padStart(2, '0').repeat(20),
    getStatusLines: () => engine?.statusLines ?? null,
  });
  // npm 命令脚本（setCommandExitCode 语义）：任何 npm 调用按当前环境登记的退出码回包
  const npmExit = new Map();
  mgr.command('npm').onRun((call) => {
    const code = npmExit.get(call.argv.join(' ')) ?? npmExit.get('*') ?? 0;
    return { status: code, stdout: '', stderr: code ? `npm 注入失败（退出码 ${code}）\n` : '' };
  });
  // 前端 action 模块与服务端 store 模块：宿主真实 import（模块缓存进程级共享；
  // 模块自身无状态，状态全经 components/state 容器与卷内文件承载）
  const actionModule = (name) => import(`../../web/actions/${name}.mjs`);
  const storeModule = (name) => import(`../../lib/${name}.mjs`);
  const atb = await import(atbServerFile);
  await atb.serveCmd([]);
  const port = liteServer.port();
  engine = { port, npmExit, statusLines: null, actionModule, storeModule };
  return engine;
}

// ---------- 存储 / 时钟 / fetch 边界（每环境安装、dispose 还原） ----------
function createStorageMock() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(String(key)) ? map.get(String(key)) : null),
    setItem: (key, value) => { map.set(String(key), String(value)); },
    removeItem: (key) => { map.delete(String(key)); },
    clear: () => { map.clear(); },
    key: (index) => [...map.keys()][Number(index)] ?? null,
    get length() { return map.size; },
  };
}

// 只读视图（断言面）：与 VM 版同口径——写通道仅被测业务自身
function storageView(mock) {
  return { getItem: mock.getItem, key: mock.key, length: mock.length };
}

// 最小假时钟（VM 版 @sinonjs/fake-timers 的用例面子集）：Date/定时器冻结在装配时刻，
// tick/tickAsync 确定性推进（tickAsync 在逐计时器触发间让出微任务，异步续链可再排程）；
// countTimers 供悬挂断言。不引第三方依赖——用例面只用 Date/setTimeout/setInterval/clear*/
// tick/tickAsync/countTimers，语义与既有用例断言对齐。
const RealDate = Date;
function createFakeClock(nowMs) {
  let now = nowMs, seq = 0;
  const timers = new Map(); // id -> { at, fn, interval|null }
  const RealSetTimeout = globalThis.setTimeout;
  const schedule = (fn, delay, interval) => {
    const id = ++seq;
    timers.set(id, { at: now + Math.max(0, Number(delay) || 0), fn, interval: interval == null ? null : Math.max(0, Number(interval) || 0) });
    return id;
  };
  const cancel = (id) => { timers.delete(Number(id)); };
  // 推进一档：取 at 最小的到期计时器，推进 now 并触发（interval 重排）；无到期返回 false
  const step = (target) => {
    const due = [...timers.entries()].filter(([, t]) => t.at <= target).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
    if (!due) return false;
    const [id, t] = due;
    now = Math.max(now, t.at);
    if (t.interval == null) timers.delete(id); else t.at = now + t.interval;
    t.fn();
    return true;
  };
  const tick = (ms = 0) => { const target = now + (Number(ms) || 0); while (step(target)); now = target; };
  const tickAsync = async (ms = 0) => {
    const target = now + (Number(ms) || 0);
    while (step(target)) {
      // 真实宏任务让出：lite 世界里被测动作的 fetch 走真实 loopback I/O，定时器触发的
      // 请求-回包链需事件循环泵送才能继续排程下一轮（VM 内存传输是微任务可达的，此处等价让渡）
      await new Promise((r) => realSleep(r, 0));
      await Promise.resolve();
    }
    now = target;
    await Promise.resolve();
  };
  class FakeDate extends RealDate {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  return {
    now,
    Date: FakeDate,
    setTimeout: (fn, delay, ...rest) => schedule(fn, delay, null),
    setInterval: (fn, delay, ...rest) => schedule(fn, delay, delay),
    clearTimeout: cancel,
    clearInterval: cancel,
    tick,
    tickAsync,
    countTimers: () => timers.size,
  };
}

// fetch 替身：同源相对路径直达真实 loopback（lite-server）；故障按 VM transport 语义
//（request/response 两阶段、wait 闸门、delayMs、once、status 替换、query 匹配）由本面实现；
// 账本 record 与 VM 版同形：{ method, path, query, body, source, dispatched, response, serverResponse }。
function createHttpFace(port) {
  const requests = [];
  const faults = [];
  function injectFault(config) {
    if (config.status != null && (!Number.isInteger(config.status) || config.status < 400 || config.status > 599))
      throw new Error('HTTP 故障仅允许错误状态 400–599');
    if (config.body != null && config.status == null)
      throw new Error('响应错误正文必须指定错误状态');
    const fault = { phase: 'request', ...config, active: true };
    faults.push(fault);
    return () => { fault.active = false; };
  }
  function matching(record) {
    return faults.filter((f) => f.active
      && (!f.method || f.method.toUpperCase() === record.method)
      && (!f.path || (f.path instanceof RegExp ? f.path.test(record.path) : f.path === record.path))
      && (!f.query || Object.entries(f.query).every(([key, value]) => new URLSearchParams(record.query).get(key) === String(value))));
  }
  const errorResponse = (fault) => ({ status: fault.status, json: fault.body ?? { error: fault.error || '注入的 HTTP 错误' }, headers: { 'content-type': 'application/json' }, text: undefined });
  // 真实 loopback 派发（node:http 原生客户端；lite-server socket 前端供数）
  function dispatch(method, fullPath, bodyText) {
    return new Promise((resolve, reject) => {
      const req = http.request({ hostname: '127.0.0.1', port, path: fullPath, method,
        headers: bodyText === undefined ? {} : { 'content-type': 'application/json' } }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try { json = JSON.parse(text); } catch { /* 非 JSON 回包保留原文 */ }
          resolve({ status: res.statusCode, json, headers: res.headers, text: json === null ? text : undefined });
        });
      });
      req.on('error', reject);
      if (bodyText !== undefined) req.write(bodyText);
      req.end();
    });
  }
  async function request(method, pathname, body, options = {}) {
    const url = new URL(pathname, 'http://mock-environment.local');
    const record = { method: String(method).toUpperCase(), path: url.pathname, query: url.search, body, source: options.source || 'request', dispatched: false };
    requests.push(record);
    const selected = matching(record);
    for (const fault of selected) if (fault.once) fault.active = false;
    const wait = async (fault) => {
      if (fault.delayMs) await new Promise((r) => { const t = realSleep(r, fault.delayMs); });
      if (fault.wait) await fault.wait;
      if (fault.error && !fault.status) throw fault.error instanceof Error ? fault.error : new Error(String(fault.error));
      return true;
    };
    const settle = async () => {
      for (const fault of selected.filter((f) => f.phase === 'request')) {
        await wait(fault);
        if (fault.status) { record.response = errorResponse(fault); return record.response; }
      }
      record.dispatched = true;
      let response = await dispatch(record.method, `${url.pathname}${url.search}`, body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)));
      record.serverResponse = response;
      for (const fault of selected.filter((f) => f.phase === 'response')) {
        await wait(fault);
        if (fault.status) response = errorResponse(fault);
      }
      record.response = response;
      return response;
    };
    // 请求超时（对齐 VM 默认 5s；signal 挂起时不超时）：真实定时器（clock 冻结不影响 I/O 超时）
    return await new Promise((resolve, reject) => {
      let settled = false, timeout = null, onAbort = null;
      const finish = (fn, value) => { if (settled) return; settled = true; if (timeout) realClearTimeout(timeout); if (onAbort) options.signal?.removeEventListener('abort', onAbort); fn(value); };
      if (options.signal) {
        if (options.signal.aborted) { finish(reject, options.signal.reason || Object.assign(new Error('请求取消'), { name: 'AbortError' })); return; }
        onAbort = () => finish(reject, options.signal.reason || Object.assign(new Error('请求取消'), { name: 'AbortError' }));
        options.signal.addEventListener('abort', onAbort, { once: true });
      }
      if (!options.signal) {
        timeout = realSleep(() => finish(reject, Object.assign(new Error('Mock 环境请求超时'), { name: 'TimeoutError' })), 5000);
      }
      settle().then((v) => finish(resolve, v), (e) => finish(reject, e));
    });
  }
  function fetchMock(input, init = {}) {
    const url = String(input);
    if (!url.startsWith('/')) throw new Error(`fetch 同源外地址被拒绝：${url}`);
    const method = String(init.method || 'GET').toUpperCase();
    let body = init.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { /* 非 JSON 载荷原样 */ }
    }
    return request(method, url, body, { signal: init.signal, source: 'fetch' }).then((response) => ({
      ok: response.status >= 200 && response.status < 300,
      status: response.status,
      statusText: response.status === 404 ? 'Not Found' : '',
      // 原生 Headers：可迭代（fetchApiResponse 的 Object.fromEntries 消费）+ get/has 检查面
      headers: new Headers(response.headers),
      json: async () => { if (response.json !== null) return response.json; throw new SyntaxError(`Unexpected token in JSON（非 JSON 响应：${String(response.text).slice(0, 40)}）`); },
      text: async () => response.text !== undefined ? response.text : JSON.stringify(response.json),
    }));
  }
  return { request, fetchMock, injectFault, requests };
}

// ---------- 环境装配 ----------
function atbEnvironmentOptions(options) {
  const { seed, uninitializedBoard = false, projectRoot = PROJECT_ROOT, ...rest } = options;
  return { seed, uninitializedBoard, projectRoot, ...rest };
}

async function bootLiteEnvironment(options = {}) {
  const { seed, uninitializedBoard, projectRoot, failWrite, now = '2026-10-08T04:00:00.000Z', sideEntries = [], initialStorage = {} } = options;
  const eng = await ensureEngine();
  activeEnvironments += 1;
  // 卷复位 + 看板骨架 + 用例播种（liteFs 门面语义 = node:fs，种子回调零适配）
  liteFs.unmock();
  liteFs.mock({ exclude: [REAL_ROOT] });
  liteFs.mkdirSync('/tmp', { recursive: true });
  initialAtbBoardData(liteFs, projectRoot, uninitializedBoard);
  if (seed) seed(liteFs);
  liteChildProcess.reset(); // 命令调用账本逐环境清零（git 观测面同源）
  eng.statusLines = null;
  eng.npmExit.clear();
  // 边界互换登记：dispose 按 LIFO 还原
  const restore = [];
  const swap = (owner, key, value) => {
    const original = Object.getOwnPropertyDescriptor(owner, key);
    Object.defineProperty(owner, key, { configurable: true, writable: true, value });
    restore.push(() => {
      if (original) Object.defineProperty(owner, key, original);
      else delete owner[key];
    });
    return value;
  };
  // 时钟：最小假时钟冻结 Date/定时器（tickAsync/tick/countTimers 语义与 VM 版一致）；
  // AbortSignal.timeout 接假时钟（60 秒级请求超时可 tick 驱动，不真实等待）
  const clock = createFakeClock(Date.parse(now));
  swap(globalThis, 'Date', clock.Date);
  swap(globalThis, 'setTimeout', clock.setTimeout);
  swap(globalThis, 'clearTimeout', clock.clearTimeout);
  swap(globalThis, 'setInterval', clock.setInterval);
  swap(globalThis, 'clearInterval', clock.clearInterval);
  swap(globalThis, 'AbortSignal', { timeout: (ms) => { const controller = new AbortController(); clock.setTimeout(() => controller.abort(Object.assign(new Error('请求超时'), { name: 'TimeoutError' })), ms); return controller.signal; } });
  // 存储替身：两通道独立实例；initialStorage 支持 {local,session} 预置或既有存储实例迁移
  const localMock = createStorageMock(), sessionMock = createStorageMock();
  const initial = initialStorage?.getItem ? { local: Object.fromEntries(Array.from({ length: initialStorage.length }, (_, i) => [initialStorage.key(i), initialStorage.getItem(i === undefined ? 0 : i)])) } : initialStorage;
  for (const [key, value] of Object.entries(initial.local || {})) localMock.setItem(key, value);
  for (const [key, value] of Object.entries(initial.session || {})) sessionMock.setItem(key, value);
  swap(globalThis, 'localStorage', initial.local === null ? undefined : localMock);
  swap(globalThis, 'sessionStorage', initial.session === null ? undefined : sessionMock);
  // fetch 替身 + 写入失败注入（failWrite）：lite-fs 门面只读代理不认可属性包装，改用其
  // inject 面的谓词形态（matches(target)——VM 版 writeFileSync 包装的等价口径，原子写
  // tmp 与 rename 全程按谓词判定，动态故障名单用例可中途增删）
  const http = createHttpFace(eng.port);
  swap(globalThis, 'fetch', http.fetchMock);
  if (failWrite) {
    // error 实例对齐 VM 版包装文案（'注入的文件写入失败'——服务端错误透传断言依赖该口径）
    restore.push(liteFs.inject({
      op: 'writeFileSync',
      matches: (target) => typeof target === 'string' && failWrite(target),
      error: Object.assign(new Error('注入的文件写入失败'), { code: 'EIO' }),
    }));
  }
  // window/全局挂载：window 即全局（action 互调经 window.ATBActions），expose 记录可清理键
  if (!globalThis.window) swap(globalThis, 'window', globalThis);
  const exposed = new Set();
  const expose = (values) => {
    for (const name of Reflect.ownKeys(values)) {
      if (!exposed.has(name)) { exposed.add(name); swap(globalThis, name, values[name]); }
      else globalThis[name] = values[name];
    }
  };
  // 用例面 fs 适配：memfs 风格（VM 版 environment.fs 的既有口径；node:fs 风格面供种子直用 liteFs）
  const fsFace = {
    listDir: (p) => liteFs.readdirSync(p),
    readTextFile: (p) => liteFs.readFileSync(p, 'utf8'),
    writeTextFile: (p, text) => { liteFs.mkdirSync(path.dirname(p), { recursive: true }); liteFs.writeFileSync(p, text); },
    exists: (p) => { try { liteFs.statSync(p); return true; } catch { return false; } },
  };
  const exports = {};
  // sideEntries 双形态：{key, loader}（域内装配）与 {key, file}（交付用例按文件路径
  // 挂载，如 homepage-controller 的官网/设置模块）——file 形态经真实 import 装载（lite 链
  // 与既有 loader 同为宿主执行），不得静默丢失交付契约。
  for (const item of sideEntries) exports[item.key] = await (item.loader ? item.loader() : import(pathToFileURL(item.file).href));
  const environment = {
    projectRoot,
    now,
    clock,
    exports,
    expose,
    global: (name) => globalThis[name],
    evaluate: (expression) => (0, eval)(expression),
    until: async (predicate, label = '环境收敛') => {
      for (let i = 0; i < 100 && !predicate(); i++) await clock.tickAsync(0);
      assert.ok(predicate(), `未完成：${label}`);
    },
    fs: fsFace,
    git: {
      run: (argv) => liteChildProcess.spawnSync('git', [...argv], { cwd: projectRoot, encoding: 'utf8' }),
      // 提交观测（VM 沙盒口径）：按已入账 commit 调用还原 subject/paths/hash，hash 与
      // 服务端回包同源（共享 lite-git-script 的派生）
      log: () => gitLedger()
        .map((r) => r.args)
        .filter((a) => a[0] === 'commit')
        .map((argv, i) => {
          const at = argv.indexOf('--');
          const subject = argv[argv.indexOf('-m') + 1] || '';
          return { subject, paths: at === -1 ? [] : argv.slice(at + 1), hash: commitHashOf(subject, i) };
        }),
    },
    http: Object.freeze({ request: (method, p, body) => http.request(method, p, body), requests: http.requests, injectFault: http.injectFault }),
    localStorage: storageView(localMock),
    sessionStorage: storageView(sessionMock),
    setCommandExitCode: (key, code) => { eng.npmExit.set(key, code); },
    async dispose() {
      for (const fn of restore.reverse()) fn();
      eng.statusLines = null;
      eng.npmExit.clear();
      activeEnvironments -= 1;
    },
  };
  return environment;
}

// 进程级收尾（runCases 末尾调用）：关停 lite-server socket，事件循环清空后进程自然退出。
function finalizeEngine() {
  if (engine) {
    liteServer.unmock();
  }
}

// git 观测面与回包脚本同源（共享 lite-git-script 模块）

export function bootAtbEnvironment(options = {}) {
  return bootLiteEnvironment(atbEnvironmentOptions(options));
}

// lite 口径无进程变体：保留导出名兼容既有导入（装配同一条 lite 引擎）。
export function bootAtbProcessEnvironment(options = {}) {
  return bootLiteEnvironment(atbEnvironmentOptions(options));
}

// 前端 action 模块清单（随环境附加入口加载，经 environment.exports.<key> 取用）。
const ACTION_MODULES = [
  'board', 'items', 'git', 'project', 'settings', 'tasks', 'holds', 'confirms', 'release', 'marketing', 'dispatch',
].map((key) => ({ key, loader: async () => (await import(`../../web/actions/${key}.mjs`)) }));

// 装配带 action 附加入口的看板环境：服务端主入口不变，全部 action 模块宿主内加载。
export function bootBoardActionEnvironment(options = {}) {
  const { seed, uninitializedBoard, projectRoot, failWrite, now, initialStorage } = atbEnvironmentOptions(options);
  return bootLiteEnvironment({ seed, uninitializedBoard, projectRoot, failWrite, now, initialStorage, sideEntries: ACTION_MODULES });
}

// ATB API 公共参数：看板所有请求都携带项目根（action 链路之外的基础观测通道）。
export function request(environment, method, pathname, body) {
  const url = new URL(pathname, 'http://mock-environment.local');
  url.searchParams.set('project', environment.projectRoot ?? PROJECT_ROOT);
  return environment.http.request(method, `${url.pathname}${url.search}`, body);
}

export function readRequirements(environment) {
  const statusDir = `${boardRootOf(environment.projectRoot)}/runtime/status`;
  return environment.fs.listDir(statusDir).sort()
    .map((name) => JSON.parse(environment.fs.readTextFile(`${statusDir}/${name}`)))
    .filter((item) => item.type === 'requirement');
}

export function readDescription(environment, id) {
  return environment.fs.readTextFile(`${boardRootOf(environment.projectRoot)}/data/requirements/${id}/README.md`);
}

export function readDocuments(environment, id) {
  return environment.fs.listDir(`${boardRootOf(environment.projectRoot)}/data/requirements/${id}`).sort();
}

export function creationRequests(environment) {
  return environment.http.requests.filter((req) => req.method === 'POST' && req.path === '/api/new');
}

// 界面组件引用替身（action 口径最小形态）：数据 action 只依赖状态容器；需要元素/回调的
// 用例按需补充（见 createBoardComponents）。
export function createComponents(overrides = {}) {
  return Object.assign({ state: { project: PROJECT_ROOT } }, overrides);
}

// 看板拉取用组件引用替身：状态容器 + 替身元素 + 渲染回调计数。action 对组件的全部作用
// （状态写入、元素标记、回调驱动）在此可见、可断言；overrides 可按用例覆盖顶层键。
export function createBoardComponents(overrides = {}) {
  const state = { project: PROJECT_ROOT, reqSort: 'updated-desc', board: null, boardJson: '', drawer: {} };
  const calls = { renderBoard: 0, onNewItem: 0, refreshDrawer: 0 };
  const components = {
    state,
    pollState: { textContent: '', title: '', classList: { toggle() {}, contains: () => false } },
    onConnection(online) {
      this.pollState.textContent = online ? '●' : '○';
      this.pollState.title = online ? '实时连接：每 2 秒自动刷新' : '服务离线：数据停止刷新';
      this.pollState.classList.toggle('off', !online);
    },
    renderBoard: () => { calls.renderBoard += 1; },
    onNewItem: () => { calls.onNewItem += 1; },
    refreshDrawer: () => { calls.refreshDrawer += 1; },
    calls,
  };
  return Object.assign(components, overrides);
}

// 用例集统一运行器：顺序执行、单例失败不中断其余用例、最后汇总；有失败以非零退出（shell 契约）。
// 末尾输出 CASES_SUMMARY 机器可读行，供聚合入口（action.test.mjs）汇总跨文件用例统计，
// failedNames 携带失败用例名清单（聚合入口据此在结尾统一展示全部失败用例）。
export async function runCases(cases) {
  let failed = 0;
  const failedNames = [];
  try {
    for (const run of cases) {
      try {
        await run();
      } catch (error) {
        failed += 1;
        failedNames.push(run.name);
        console.error(`✗ ${run.name}：${error.message}`);
        if (process.env.ATB_CASE_STACK) console.error(error.stack); // 定位深堆栈时启用
      }
    }
  } finally {
    try { finalizeEngine(); } catch { /* 收尾尽力而为：失败以用例统计为准 */ }
  }
  console.log(`CASES_SUMMARY ${JSON.stringify({ total: cases.length, failed, failedNames })}`);
  if (failed) {
    console.error(`共 ${cases.length} 个用例，失败 ${failed}`);
    process.exit(1);
  }
  console.log(`共 ${cases.length} 个用例，全部通过`);
}
