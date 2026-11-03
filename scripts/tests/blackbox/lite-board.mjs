// lite 黑盒骨架：提供页面测试入口（openBoard / fixture.page /
// fixture.environment.fs / fixture.environment.http.injectFault / fixture.requests /
// fixture.environment.signals（页面信号 mock 透传）/ BOARD_ROOT），底层引擎换 initBoard 口径
// ——lite 四门面内存卷 + 进程内 serveCmd + liteBrowser 共享页。差异：浏览器与 socket 服务为
// 进程级共享（原为每用例独立环境），用例间隔离改为「卷复位 + localStorage 清空 + 重新 goto」
// ——数据面与页面态逐例全新。
// 浏览器经真实 loopback socket 访问服务（lite-server socket 前端回灌进程内故障/观测管线，
// 观测账本 fixture.requests / environment.http.requests 由 lite-server 供数）；端口动态：
// 预检空闲口写入 ATB_PORT（server.mjs 模块加载期读取），serveCmd 引导后取实际绑定值。
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { after } from 'node:test';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import 'litenvi-node/lite-cmd-git.mjs'; // git 命令集显式导入加载（mgr 登记-mini-git）
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';

import { liteProcess } from 'litenvi-node/lite-process.mjs';

import liteFs from 'litenvi-node/lite-fs.mjs';
import { GIT_HASH as GIT_HASH_LIB, commitHashOf as GIT_COMMIT_HASH_OF, gitLedger, installGitScript } from '../lib/lite-git-script.mjs';

import browser from 'litenvi-node/lite-browser.mjs';
import * as signals from './browser-signals.mjs';
import { fileURLToPath } from 'node:url';

// 夹具保留原调用入口，信号控制改为显式导入页面门面；浏览器承载仍由 lite-browser 提供。
const liteBrowser = { ...browser, ...signals };

// lite 口径项目根 = 虚拟假根（对齐旧链 VM 的 /mock/project）：整棵项目树落内存卷，根级发布
// 文档/工作区文件与真实仓库天然隔离，杜绝越界写穿透真实磁盘。真实仓库根仅作黑名单排除——
// 页面壳静态资源（scripts/web）与代码 mtime 探测走真实盘，其余全卷内。
const REAL_ROOT = path.resolve(fileURLToPath(new URL('../../../', import.meta.url))); // scripts/tests/blackbox/ → 真实仓库根
const PROJECT_ROOT = '/mock/project';
export { PROJECT_ROOT };
export const BOARD_ROOT = path.join(PROJECT_ROOT, 'agent-team-board');
// 动态端口：ensureServer 预检空闲口写入 ATB_PORT（server.mjs 在模块加载期读端口，须先于
// import atb.mjs），lite-server socket 前端据此真实绑定；引导后回填实际绑定值——所有用点
// 均在 openBoard（已 await ensureServer）之后
let PORT = 0;
let ORIGIN = null;
// 用例第二项目等数据的落点（卷内任意路径皆可）；注册表同口径导出
export const SCRATCH_ROOT = path.join(os.tmpdir(), 'atb-lite-projects');
export const REGISTRY_FILE = path.join(os.homedir(), '.agent-team-board', 'projects.json');

let booted = false;
const faultRemovers = []; // 已注入故障的移除函数——每用例开始统一清障（跨用例不泄漏）
let caseGitStatus = null; // 逐例 porcelain 脚刻（openBoard 的 gitStatus 选项）：null = 默认回包
// 内存 Git 提交号模型与脚本化回包已抽至共享模块（web-actions lite 装配同源消费）
const GIT_HASH = GIT_HASH_LIB;
const commitHashOf = GIT_COMMIT_HASH_OF;

// 进程级收尾：共享浏览器与 lite-server 真实 socket 是事件循环的两个常驻句柄，双关才退——
// 不关则用例跑完进程不退、被聚合入口按文件预算强杀判失败——随骨架注册根级 after，导入即收口
//（unmock 即真实关停 socket，浏览器先关避免半开连接拖住 close）
after(async () => { await liteBrowser.close(); liteServer.unmock(); });
const excludeRoots = () => [REAL_ROOT, path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-browser-timer.mjs')))]; // 系统源码与浏览器依赖走真实盘，业务数据留在内存卷。

// 预检一个空闲端口（绑后即放）：动态端口世界，避免与开发态 8888 常驻服务撞口
function reservePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function ensureServer() {
  if (booted) return;
  // 端口先于一切：server.mjs 在模块加载期读 ATB_PORT 绑真实 socket——须在 import atb.mjs
  // 之前落 env；引导后从 lite-server 取实际绑定端口推 ORIGIN（显式口即预检值，动态口为真实值）
  process.env.ATB_PORT = String(await reservePort());
  // 不设 ATB_DIR：dataDirFrom 对它无条件短路（core.mjs），会令所有项目恒解析到同一板根、
  // initialized 恒真——留空才能按「项目根向上找 agent-team-board/data」的真实口径逐项目解析
  liteHttp.mock();
  liteServer.mock(); // 服务端面独立门面：createServer 登记与响应阶段故障归它
  liteChildProcess.mock(); // spawn/spawnSync 统一门面：命令分派给 lite-cmd 命令集
  liteFs.mock({ exclude: excludeRoots() });
  liteFs.mkdirSync('/tmp', { recursive: true }); // 卷内预置：serveCmd 守护日志 openSync('/tmp/...','a') 需父目录存在
  // 进程环境面假世界：虚拟 cwd=/mock/project + 假根看板骨架（boot 期 atb/server 的 dataDirFrom
  // 向上查找据此命中假根——先于首个 resetVolume，未初始化卷不能预建骨架，骨架由世界装配层（见 ensureServer）
  // 保证）；不设则 serveCmd 引导横幅与开机空表回播以真实仓库根为默认项目
  liteProcess.mock({ cwd: PROJECT_ROOT }); // 虚拟 cwd = 假项目根（当前目录语义，chdir 后可变）
  // 假根看板骨架：boot 期 dataDirFrom 向上查找 `<dir>/agent-team-board/data` 须命中——业务
  // 口径由世界装配层自建（通用 lite 层不掺业务路径），先于首个 resetVolume（卷复位会抹掉）
  liteFs.mkdirSync(path.join(PROJECT_ROOT, 'agent-team-board', 'data'), { recursive: true });
  // 内存 Git 语义：脚本化回包抽至共享模块 scripts/tests/lib/lite-git-script.mjs（web-actions
  // lite 装配同源消费，消除两份漂移风险）；status 脚刻钩子接 openBoard 的 gitStatus 逐例选项
  //（null = 默认回包）。提交时间戳保持既有固定常量、缺省分支 dev——既有用例断言口径不变。
  installGitScript({ mgr, liteFs, projectRoot: PROJECT_ROOT, getStatusLines: () => caseGitStatus });
  const atb = await import('../../atb.mjs');
  await atb.serveCmd([]);
  PORT = liteServer.port(); // 实际绑定端口（serveCmd 已引导，server.mjs 经 socket 前端真实监听）
  ORIGIN = `http://127.0.0.1:${PORT}`;
  await liteBrowser.open({ locale: 'zh-CN', permissions: ['clipboard-read', 'clipboard-write'] }); // 纯浏览器承载：不再感知服务端口，页面导航由骨架 goto ORIGIN
  booted = true;
}

// 卷复位：unmock 重建内存卷（数据面全新；/mock-cmd 命令系统卷是 lite-fs 持久根，跨复位存活
// ——命令文件无须重装，spawn 派遣路径自动可用）；内存路由服务与 handler 不动——handler 逐请求读 fs 门面，自动切到新卷
function resetVolume(uninitialized = false) {
  liteFs.unmock();
  liteFs.mock({ exclude: excludeRoots() });
  liteFs.mkdirSync('/tmp', { recursive: true });
  liteFs.mkdirSync(PROJECT_ROOT, { recursive: true }); // 假根目录本体：未初始化世界也要存在（resolveProjectPath statSync 校验）
  if (uninitialized) return; // 未初始化口径：空项目目录、无看板骨架——init 流路用例从零开始
  // 看板骨架目录 + 计数器（对齐旧链 initialAtbBoardData 产物）：listDir 目标必须存在；
  // 计数器日期固定 20261008——单号确定性（REQ-20261008-001 起）是既有用例的断言口径
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status']) {
    liteFs.mkdirSync(path.join(BOARD_ROOT, dir), { recursive: true });
  }
  liteFs.writeFileSync(path.join(BOARD_ROOT, 'runtime/config.json'),
    JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
  // 注册表播种（对齐旧链 initialAtbBoardData：项目面板/切换器的已知项目列表从注册表来，
  // 缺席则面板恒「加载中」）；removed 预标真实仓库根——服务端 defaultProjectRoot 空表回播
  // 用的是测试进程 cwd（真实根），旧链 cwd 即假根天然命中移出闸门，假根世界须显式预标才能
  // 让「移出唯一项目 → 无项目空态」口径成立；多项目用例在自己的 seed 里整表覆写
  liteFs.mkdirSync(path.dirname(REGISTRY_FILE), { recursive: true });
  liteFs.writeFileSync(REGISTRY_FILE, JSON.stringify({ version: 1, projects: [PROJECT_ROOT], removed: [REAL_ROOT] }));
}

// 种子写入适配：node:fs 风格（baord-data.seedItems 的既有口径）；读接口供种子读改写既有账本
function seedApi() {
  return {
    mkdirSync: (p) => liteFs.mkdirSync(p, { recursive: true }),
    writeFileSync: (p, data) => { liteFs.mkdirSync(path.dirname(p), { recursive: true }); liteFs.writeFileSync(p, data); },
    readTextFile: (p) => liteFs.readFileSync(p, 'utf8'),
  };
}

// 用例面 fs 适配：memfs 风格（原 fixture.environment.fs 的既有口径，readItems 等使用）
function envFs() {
  return {
    listDir: (p) => liteFs.readdirSync(p),
    readTextFile: (p) => liteFs.readFileSync(p, 'utf8'),
    writeTextFile: (p, text) => { liteFs.mkdirSync(path.dirname(p), { recursive: true }); liteFs.writeFileSync(p, text); },
    exists: (p) => { try { liteFs.statSync(p); return true; } catch { return false; } },
  };
}

// 直调请求面（原 environment.http.request 契约）：装配期经生产接口操作世界，JSON 回包解析。
// 第 4 参 headers 透传自定义请求头（跨站 Origin 等）与回包响应头（content-type 断言）；
// 无条件展开保持零分支，缺省 undefined 展开为空对象。
function httpRequest(method, pathname, body, headers) {
  return new Promise((resolve, reject) => {
    const req = liteHttp.request({
      hostname: '127.0.0.1', port: PORT, path: pathname, method,
      headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers },
    }, (res) => {
      let text = '';
      res.on('data', (c) => { text += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(text); } catch { /* 非 JSON 回包保留原文 */ }
        resolve({ status: res.statusCode, json, headers: res.headers, ...(json === null ? { text } : {}) });
      });
    });
    req.on('error', reject);
    if (body !== undefined) req.write(typeof body === 'string' ? body : JSON.stringify(body));
    req.end();
  });
}

// 故障注入按阶段分派：response（handler 已执行、回包被挂起/替换）属服务端，经 lite-server；
// 其余（请求未达服务端的传输层拦截）经 lite-http。phase 字段由本面消费，两门面本身不接受
function injectFault(fault) {
  const { phase, ...transport } = fault;
  const rm = phase === 'response' ? liteServer.inject(transport) : liteHttp.inject(fault);
  faultRemovers.push(rm);
  return rm;
}

function envHttpFace() {
  return {
    injectFault,
    request: httpRequest,
  };
}

function envGit() {
  return {
    // 直接执行面（原 environment.git.run 口径）：入账 + 按脚本回包，结果对象原样返回
    run: (argv) => liteChildProcess.spawnSync('git', [...argv], { cwd: PROJECT_ROOT, encoding: 'utf8' }),
    // 提交观测：按 argv 还原 subject/paths/hash（对齐原 environment.git.log 的用例口径；
    // hash 与服务端回包同源——序号即该提交在提交序列中的序）
    log: () => gitLedger()
      .map((r) => r.args)
      .filter((a) => a[0] === 'commit')
      .map((argv, i) => {
        const at = argv.indexOf('--');
        const subject = argv[argv.indexOf('-m') + 1] || '';
        return { subject, paths: at === -1 ? [] : argv.slice(at + 1), hash: commitHashOf(subject, i) };
      }),
    // 纳入判定：以已发生的 add/commit 调用 pathspec 覆盖为准（原 VM 内存 git 的等价观测）
    isCommitted: (p) => gitLedger().some((r) => {
      const argv = r.args;
      if (argv[0] !== 'add' && argv[0] !== 'commit') return false;
      const at = argv.indexOf('--');
      return at !== -1 && argv.slice(at + 1).some((s) => p === s || p.startsWith(`${s}/`));
    }),
  };
}

export async function openBoard(t, provided = {}) {
  // backend/timeoutMs 为旧 utils 契约键：lite 口径恒为进程内后端与真实时钟，静默忽略
  const options = { seed: () => {}, faults: [], setup: null, uninitializedBoard: false, viewport: null, gitStatus: null, signalMock: null, ...provided };
  await ensureServer();
  for (const rm of faultRemovers.splice(0)) rm(); // 上一用例注入的故障统一清除
  caseGitStatus = options.gitStatus; // git 回包脚刻逐例生效、逐例复位（null 回默认口径）
  // git 脚本逐例重装（幂等覆写）：个别用例会在 setup 里 onRun(null) 卸载 lite 脚本层回退基础
  // mini-git 命令集，不重装则同文件后续用例的 git 脚本面（分支账本 / 提交合成 / status 脚刻）全部失效
  installGitScript({ mgr, liteFs, projectRoot: PROJECT_ROOT, getStatusLines: () => caseGitStatus });
  liteChildProcess.reset(); // 调用账本逐例清零（命令配置与回包脚本保留）：绝对计数断言不受前例污染
  resetVolume(options.uninitializedBoard);
  options.seed(seedApi());
  if (options.setup) await options.setup({ fs: envFs(), http: { ...envHttpFace(), get requests() { return liteServer.requests(); } }, git: envGit() }); // 旧契约：setup 先于故障注入（快照 getter——每次访问重取，poll 轮询语义等价活账本）
  const page = liteBrowser.page();
  // 共享页上例结束已在源上，原地清存储省一次完整 SPA 装载（~60ms/例）；首个用例页面
  // 初始在 about:blank（或中途被用例导航离开源）时 page.url() 不以 ORIGIN 开头，仍走 goto
  if (!page.url().startsWith(ORIGIN)) await page.goto(ORIGIN);
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); // 视图等 SPA 状态可能落任一存储，双清才回到默认视图
  await page.goto('about:blank'); // 停掉首段装载页的轮询定时器：其 2s 轮询会在故障注入后、真实装载前消耗 once 故障
  // 视口逐例复位再按需收窄：共享页的视口是跨用例残留态，不复位会毒化后续用例（窄屏布局改变点击目标）
  await page.setViewportSize(options.viewport ?? { width: 1440, height: 1000 });
  for (const fault of options.faults) injectFault(fault);
  await page.goto(`${ORIGIN}/?project=${encodeURIComponent(PROJECT_ROOT)}`);
  await page.locator('#reqView').waitFor({ timeout: 10_000 });
  // 引导完成信号：首轮轮询落定——pollState 标题离开初始「连接中…」（成功/失败都算：故障注入
  // 用例的 off 瞬态必须留在放行点之后可观察；等 chips 会把放行推迟到故障恢复之后）。轮询走通
  // 即事件绑定完成，点击目标由 locator 自动等待就位，不再叠加 chips 等待
  await page.waitForFunction(() => {
    const el = document.querySelector('#pollState');
    return !!el && el.getAttribute('title') !== '连接中…';
  }, null, { timeout: 10_000 });
  if (options.uninitializedBoard) {
    await page.locator('#initCard').waitFor({ timeout: 10_000 }); // 未初始化：等初始化卡（看板隐藏）
  }
  liteServer.resetRequests(); // 用例观测从页面就绪后起算
  // 信号 mock 逐例生效：页面就绪后设置（状态存页面模块，导航即失效——本函数每次至少两次
  // goto，上一用例的 mock 天然清零，无须显式复位）；仅当用例显式请求时才付一次 evaluate 往返
  if (options.signalMock) await liteBrowser.setSignalMock(options.signalMock);
  const fixture = {
    page,
    context: liteBrowser.context(), // 弹层用例（waitForEvent('page') 等）沿用共享上下文
    environment: {
      fs: envFs(),
      http: {
        ...envHttpFace(),
        get requests() { return liteServer.requests(); }, // 快照 getter（旧 environment.http.requests 契约：访问即重取——poll 轮询与活账本等价）
      },
      git: envGit(),
      signals: { // 页面信号门面控制（普通模块导入，不注入初始化脚本）。
        setSignalMock: (mock) => liteBrowser.setSignalMock(mock),
        triggerSignalTimeout: () => liteBrowser.triggerSignalTimeout(),
      },
    },
    requests: (method, target) => liteServer.requests().filter((r) =>
      r.method === method && (typeof target === 'string' ? r.path === target : target.test(r.path))),
    dispose: () => {}, // 共享引擎：隔离由下一用例的卷复位承接；钩子保留兼容原用例写法
  };
  t.after(fixture.dispose);
  return fixture;
}

// 条目目录（真实根口径——req-util 的 itemDirectory 绑定旧 VM 假根 /mock/project）
export function itemDirectory(it) {
  const folder = it.type === 'bug' ? 'bugs' : 'requirements';
  return `${BOARD_ROOT}/data/${folder}/${it.id}`;
}

// 剪贴板读取（原 utils.clipboard 契约）
export const clipboard = (fixture) => fixture.page.evaluate('navigator.clipboard.readText()');

// 读全部条目状态（真实根口径，对齐 req-util.readItems 签名）
export function readItems(fixture) {
  return fixture.environment.fs.listDir(`${BOARD_ROOT}/runtime/status`)
    .map((name) => JSON.parse(fixture.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/status/${name}`)));
}

// 读单条条目状态（真实根口径，对齐 req-util.readState 签名）
export function readState(fixture, id) {
  return JSON.parse(fixture.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/status/${id}.json`));
}

// requirements 用例统一入口（对齐原 req-util.openReqBoard 签名）
export async function openReqBoard(t, provided = {}) {
  return openBoard(t, provided);
}

// ---------- 播种助手（原 baord-data 同构，真实根口径——与旧链共享模块会互相污染根路径） ----------

const NOW = '2026-10-01T08:00:00.000Z';

export function item(number, overrides = {}) {
  return {
    id: `REQ-20261001-${String(number).padStart(3, '0')}`, type: 'requirement',
    title: `需求 ${number}`, status: 'submitted', description: `需求 ${number} 的原始描述。`,
    parent: null, owner: null, createdAt: NOW, updatedAt: NOW,
    agentCompletedAt: null, lastReport: null, history: [], docs: {}, ...overrides,
  };
}

function seedItems(filesystem, items) {
  for (const it of items) {
    const directory = itemDirectory(it);
    filesystem.mkdirSync(directory, { recursive: true });
    const heading = it.type === 'bug' ? '现象' : '描述';
    const docs = {
      'README.md': `# ${it.id} ${it.title}\n\n## ${heading}\n\n${it.description}\n\n## 验收标准\n\n- 页面操作符合预期。\n`,
      ...it.docs,
    };
    for (const [name, content] of Object.entries(docs)) filesystem.writeFileSync(`${directory}/${name}`, content);
    filesystem.writeFileSync(`${BOARD_ROOT}/runtime/status/${it.id}.json`, JSON.stringify(it));
  }
}

// 先初始化公共条目，再执行用例自己的补充数据播种（原 baord-data.boardData 签名）
export function boardData(provided = {}) {
  const { items = [], seed = () => {}, ...options } = provided;
  return {
    ...options,
    seed(filesystem) {
      seedItems(filesystem, items);
      seed(filesystem);
    },
  };
}

// 官网发布配置三件套（原 baord-data 同构）：配置文件路径与生产解析同源——build-publish-store
// 读 ATB_BUILD_PUBLISH_CONFIG || os.homedir()/.agent-team-board/build-publish.json，lite 卷内
// 即真实主目录路径串（与 REGISTRY_FILE 同模式；旧链的 /mock/home 口径随 HOME 假世界退役）。
export const CONFIG_FILE = path.join(os.homedir(), '.agent-team-board', 'build-publish.json');
export const UPDATED_ROOT = '/mock/homepage-after';
export const INITIAL_CONFIG = {
  homepageRepoRoot: '/mock/homepage-before', revision: 3,
  productIds: { project: 'before-product', other: 'other-product' },
  releaseTargets: { project: 'none', other: 'app-store' },
};

// 官网数据播种：全局配置文件 + 两个内存 Git 仓库引用（各一条 main 引用，validateRepo 校验用）
export function seedHomepageData(filesystem) {
  filesystem.mkdirSync('/mock/home/.agent-team-board', { recursive: true });
  filesystem.writeFileSync(CONFIG_FILE, JSON.stringify(INITIAL_CONFIG));
  for (const root of [INITIAL_CONFIG.homepageRepoRoot, UPDATED_ROOT]) {
    filesystem.mkdirSync(`${root}/.git/refs/heads`, { recursive: true });
    filesystem.writeFileSync(`${root}/.git/refs/heads/main`, `${'a'.repeat(40)}\n`);
  }
}

// 初始世界表示 Agent 已声明受阻；作答和复工仍必须由浏览器触发生产接口。
export function seedHold(filesystem, id) {
  filesystem.mkdirSync(`${BOARD_ROOT}/runtime/holds`, { recursive: true });
  filesystem.writeFileSync(`${BOARD_ROOT}/runtime/holds/holds.json`, JSON.stringify({
    version: 1, archived: {}, items: { [id]: {
      itemId: id, state: 'holding', round: 1, declaredAt: NOW, declaredBy: 'codex',
      runId: null, reason: '等待产品决策',
      questions: [
        { id: 'q1', text: '接口采用哪种鉴权？', answer: null, note: null },
        { id: 'q2', text: '是否兼容历史数据？', answer: null, note: null },
      ],
      events: [{ at: NOW, kind: 'declared', by: 'codex', note: '等待产品决策' }],
    } },
  }));
}
