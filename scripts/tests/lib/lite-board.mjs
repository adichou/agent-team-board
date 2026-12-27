// lite 黑盒骨架：提供页面测试入口（openBoard / fixture.page /
// fixture.environment.fs / fixture.environment.http.injectFault / fixture.requests /
// BOARD_ROOT），底层引擎换 initBoard 口径
// ——lite 四门面内存卷 + CLI 装配（spawn `atb serve`）+ liteBrowser 共享页。
// 差异：浏览器与 socket 服务为进程级共享（原为每用例独立环境），用例间隔离改为「卷复位 +
// localStorage 清空 + 重新 goto」——数据面与页面态逐例全新。
// 浏览器经真实 loopback socket 访问服务（lite-server socket 前端回灌进程内故障/观测管线，
// 观测账本 fixture.requests / environment.http.requests 由 lite-server 供数）；端口动态：
// 预检空闲口写入 ATB_PORT（server.mjs 模块加载期读取），serve 引导后取实际绑定值。
// 装配边界：与 Agent 用例同经 CLI 入口（atb.mjs）驱动业务——不进程内 import 生产入口，
// serve 子命令探活后守护 spawn server.mjs（同为内存执行），健康检查通过即退出。
import { i_dependencyExcludeRoots, i_installedAtbEnv } from './installed-atb.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import { after } from 'node:test';
import { expect } from '@playwright/test';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';

import { liteProcess } from 'litenvi-node/lite-process.mjs';

import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_gitFace, i_seedGitRepository } from './atb-git-proxy.mjs';

import browser from 'litenvi-node/lite-browser.mjs';
import { fileURLToPath } from 'node:url';

// 浏览器承载仍由 lite-browser 提供。REQ-20261102-001：信号触发插桩随确认超时改 page.clock 口径退役。
// REQ-20261208-005：lite-browser 承载接口改名 t_open/t_page/t_context/t_close（旧名移除）。
// REQ-20261208-006：lite-browser-timer 页面门面退役——看板轮询改回原生 setInterval，界面测试
// 的时间统一由 page.clock 控制（pageClock 统一入口 / i_pausePageClock），周期 gate 装配随之删除。
const f_liteBrowser = browser;

// lite 口径项目根 = 虚拟假根（对齐旧链 VM 的 /mock/project）：整棵项目树落内存卷，根级发布
// 文档/工作区文件与真实仓库天然隔离，杜绝越界写穿透真实磁盘。真实仓库根仅作黑名单排除——
// 页面壳静态资源（scripts/web）与代码 mtime 探测走真实盘，其余全卷内。
const f_REAL_ROOT = path.resolve(fileURLToPath(new URL('../../../', import.meta.url))); // scripts/tests/ → 真实仓库根
// 源码启动 serve 装配中继（REQ-20261219-004，f_bootServe 的 ATB_MODE 分支经它转启真实 atb.mjs；
// 位于 scripts/tests/ 内——bin 分区用例共享本装配，驱动目标直指 scripts/atb.mjs 会被入口检查报错）
const f_SOURCE_SERVE_RELAY = path.join(f_REAL_ROOT, 'scripts', 'tests', 'lib', 'serve-source-relay.mjs');
const i_PROJECT_ROOT = '/mock/project';
export { i_PROJECT_ROOT };
export const i_BOARD_ROOT = path.join(i_PROJECT_ROOT, 'agent-team-board');
// CLI 入口（真实仓库根，exclude 白名单内真实盘）：装配与 Agent 用例同一边界
// 动态端口：ensureServer 预检空闲口，spawn 装配时经 env 链传给 serve 与守护 server.mjs
//（模块加载期读取），lite-server socket 前端据此真实绑定；引导后回填实际绑定值——所有用点
// 均在 openBoard（已 await ensureServer）之后
let f_PORT = 0;
let f_ORIGIN = null;
// 用例第二项目等数据的落点（卷内任意路径皆可）；注册表同口径导出
export const i_SCRATCH_ROOT = path.join(os.tmpdir(), 'atb-lite-projects');
export const i_REGISTRY_FILE = path.join(os.homedir(), '.agent-team-board', 'projects.json');

// 「只启动一次」标记按项目根区分（REQ-20261217-008）：页面用例用 i_PROJECT_ROOT，独立临时项目根
// 的命令行用例（deferred-mergeback-server-timer-req-20261211-009）用自己的夹具根，互不干扰。
const f_bootedByRoot = new Map();
const f_faultRemovers = []; // 已注入故障的移除函数——每用例开始统一清障（跨用例不泄漏）
let f_gitBaseline = null;

// 进程级收尾：共享浏览器与 lite-server 真实 socket 是事件循环的两个常驻句柄，双关才退——
// 不关则用例跑完进程不退、被聚合入口按文件预算强杀判失败——随骨架注册根级 after，导入即收口
//（unmock 即真实关停 socket，浏览器先关避免半开连接拖住 close）
// 共享装配的四个进程级单例（lite-http / lite-child_process / lite-process / lite-fs，见 f_ensureServer）随同一文件级
// after 交还原生实现：排在浏览器关闭与 lite-server 复位之后——此时已无在途连接与虚拟命令，内存卷
// 也不再被读取；不交还则会整卷、虚拟命令与虚拟网络泄漏给同进程后续文件。卸载幂等，用例自行复位过也无妨。
after(async () => {
  try {
    await f_liteBrowser.t_close();
  } finally {
    liteServer.t_unmock();
    liteHttp.t_unmock();
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
    liteTimer.t_unmock(); // 冻结时钟文件收尾兜底（幂等；正常由各例 t.after 自行还原）
  }
});
const f_excludeRoots = () => [f_REAL_ROOT, path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-browser.mjs'))), ...i_dependencyExcludeRoots()]; // 系统源码与浏览器依赖走真实盘（工作区布局另排除存放根依赖链接，BUG-20261221-012），业务数据留在内存卷。

// 预检一个空闲端口（绑后即放）：动态端口世界，避免与开发态 8888 常驻服务撞口
function f_reservePort() {
  return new Promise((resolve, reject) => {
    const probe = liteServer.createServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

// REQ-20261217-008：装配等待改为「真实时钟下启动看板，启动后再冻结时钟」。用例先冻结时钟再开板
// （cron 系页面用例的既有装配顺序，59 个冻结时钟文件零改动的口径面）时，f_ensureServer 在 spawn
// 前记下用例设定的虚拟时刻并解冻，在真实时钟下 spawn `atb serve` 并纯等退出（serve 的 200ms 轮询
// 定时器落在原生透传上自然走完），服务就绪后把时钟冻结回记下的时刻——拨动循环（排空 → 拨 200ms
// → 再排空）与「真实预算 + 放弃竞速」（BUG-20261217-005）一并退役：等待不设预算，装配失败只由
// 退出码非 0 判定（口径不变）；「等待放弃时在途 serve 外溢」的路径从机制上消失。解冻窗口内只有
// 服务启动、没有用例业务（见 serve-clock 文件头的时序约束：解冻先于 spawn，否则 serve 排下的
// 定时器会被 t_unmock 丢弃）；三点核实结论见本条 design.md。
async function f_ensureServer(projectRoot, { env = {}, setup = null } = {}) {
  if (f_bootedByRoot.get(projectRoot)) return { port: f_PORT };
  // 冻结管理先于门面装配：用例设定的起点在触碰任何门面前记下；解冻先于 spawn（时序约束）。
  // 冻结探测：未 t_mock 时 t_advanceMs 以拒绝收场——原生透传，无可推进时钟。经 Promise 链
  // 归结成布尔（拒绝回调返回 false），不用 try/catch 分支变量：两态对静态分析保持未知，
  // 「未冻结 → 不重冻结」与「冻结 → 记起点 + 重冻结」两条路径都可达。
  const frozen = await liteTimer.t_advanceMs(0).then(() => true, () => false);
  const savedNow = liteTimer.now();
  if (frozen) liteTimer.t_unmock();
  // 引导本体抽成独立函数，装配失败（抛错）也先把时钟冻结回起点再如实上抛——重冻结不用
  // finally：装配纪律的静态检查（atb/no-unmocked-litenvi-in-test）把 finally 段的调用计为
  // 清理而非装配，lite-timer 的 t_mock 放进 finally 会让所有走本链的用例报「缺少 t_mock」。
  let booted = null;
  let bootError = null;
  try {
    booted = await f_bootServe(projectRoot, { env, setup });
  } catch (error) {
    bootError = error;
  }
  // 服务就绪（或装配失败）后按记下的时刻重新冻结：用例业务全部发生在重冻结之后，看到的仍是
  // 自己设定的时间。未冻结用例不重冻结（保持原生透传，既有不冻结路径行为不变）；重冻结按
  // 记下的时刻建立纪元，解冻窗口内 serve 的定时器已走原生句柄、不落入这里。
  if (frozen) liteTimer.t_mock({ now: savedNow });
  if (bootError) throw bootError;
  return booted;
}

// 文件私有：装配内存世界并在真实时钟下 spawn `atb serve` 等到退出（不设预算，退出码非 0 抛
// 装配失败）。冻结管理（解冻/重冻结）在调用方 f_ensureServer，本函数只做世界装配与启动等待。
async function f_bootServe(projectRoot, { env = {}, setup = null } = {}) {
  // 端口先于一切：预检空闲口落 env——CLI 装配 spawn 时显式携带（serve 读 ATB_PORT 起守护，
  // server.mjs 模块加载期读取绑定）；引导后从 lite-server 取实际绑定端口推 ORIGIN
  const port = await f_reservePort();
  // 不设 ATB_DIR：dataDirFrom 对它无条件短路（core.mjs），会令所有项目恒解析到同一板根、
  // initialized 恒真——留空才能按「项目根向上找 agent-team-board/data」的真实口径逐项目解析
  liteHttp.t_mock();
  liteServer.t_mock(); // 服务端面独立门面：createServer 登记与响应阶段故障归它
  liteChildProcess.t_mock(); // spawn/spawnSync 统一门面：命令分派给 lite-cmd 命令集
  liteFs.t_mock({ exclude: f_excludeRoots() });
  t_installGit();
  // 系统命令集显式安装（mgr 不自动加载命令集，导入不登记）：node 供 CLI/agent 的虚拟子进程，
  // os 供 liteProcess 假世界的 chdir/exit/kill 转调（cd/exit/kill 命令实现）
  t_installNodeCommands();
  t_installOsCommands();
  liteFs.mkdirSync('/tmp', { recursive: true }); // 卷内预置：serve 守护日志 openSync('/tmp/...','a') 需父目录存在
  // 进程环境面假世界：虚拟 cwd=项目根（liteProcess 门面消费方——lib 代码进程内 import 时读
  // cwd 的口径）；spawn 的子进程 cwd 由 spawn options 显式携带，不经此门面
  liteProcess.t_mock({ cwd: projectRoot });
  // 假根看板骨架：boot 期 dataDirFrom 向上查找 `<dir>/agent-team-board/data` 须命中——业务
  // 口径由世界装配层自建（通用 lite 层不掺业务路径），先于首个 resetVolume（卷复位会抹掉）
  liteFs.mkdirSync(path.join(projectRoot, 'agent-team-board', 'data'), { recursive: true });
  // 独立项目根的特有夹具播种（条目、注册表、内存 Git 等）在门面 t_mock 之后、spawn 之前执行：
  // 写入落在内存卷里，spawn 后的 serve 读到的就是播种好的世界
  if (setup) setup();
  // CLI 装配：spawn `atb serve`（裸名 node 经 mgr 解析到虚拟 node 命令集，
  // 不依赖宿主 node 安装路径）；serve 探活后守护 spawn server.mjs（同为内存执行，端口经 env
  // 链传递），健康检查通过即退出——退出码非 0 即装配失败，携 stderr 定位。真实时钟窗口内
  // 纯等退出（不设预算），退出码非 0 即装配失败。
  // REQ-20261219-004：env 注入 ATB_MODE 时按「源码启动」形态装配——经源码启动中继
  // scripts/tests/lib/serve-source-relay.mjs 在世界内转启真实仓库根的 atb.mjs serve（真实盘
  // exclude 白名单内），不经安装包装器：bin/atb 会在参数首位注入 `--via-wrapper`，serve 的模式
  // 判定（lib/launch-mode.mjs 口径②）见到该标记即判 default 并把 ATB_MODE 覆写回传守护进程，
  // env 注入的 beta 永远到不了 /api/health；源码入口物理路径不在 node_modules 内、无包装器标记，
  // serve 自行判得 beta（与 bin/tasks 级 beta 用例同一入口口径）。中继脚本位于 scripts/tests/ 内
  // ——bin 分区用例（经 i_openBoard / i_ensureServer 共享本装配）的驱动目标若直指 scripts/atb.mjs，
  // 会被入口检查（atb/no-undeclared-entry-in-test）按「不在 bin 声明块」报错；测试装配目标在该
  // 口径下放行，生产源码仍由中继在世界内真实执行。未注入 ATB_MODE 的装配维持安装包装器形态
  // （标准模式，既有用例零改动）。
  const child = env.ATB_MODE != null
    ? liteChildProcess.spawn('node', [f_SOURCE_SERVE_RELAY], {
      cwd: projectRoot,
      env: { ...process.env, ATB_PORT: String(port), ...env },
    })
    : liteChildProcess.spawn('atb', ['serve'], {
      cwd: projectRoot,
      env: i_installedAtbEnv({ ...process.env, ATB_PORT: String(port), ...env }),
    });
  let stderrText = '';
  child.stderr.on('data', (chunk) => { stderrText += chunk; });
  const closed = await liteChildProcess.waitForClose(child);
  if (closed.code !== 0) {
    throw new Error(`看板 CLI 装配失败（atb serve 退出码 ${closed.code}）：${stderrText.slice(0, 2000)}`);
  }
  f_PORT = liteServer.t_port(); // 实际绑定端口（serve 已引导，server.mjs 经 socket 前端真实监听）
  f_ORIGIN = `http://127.0.0.1:${f_PORT}`;
  f_bootedByRoot.set(projectRoot, true);
  return { port: f_PORT };
}

// 共享装配入口（REQ-20261217-008 导出）：页面用例经 i_openBoard 使用；独立临时项目根的命令行
// 用例（deferred-mergeback-server-timer-req-20261211-009，不开页面）直接调它完成「世界装配 +
// 真实时钟 spawn serve + 等待退出 + 冻结管理」。projectRoot 决定 spawn cwd、看板骨架位置与
// 「只启动一次」标记；env 并入 spawn 环境（如 ATB_REGISTRY）；setup 在门面 t_mock 之后、spawn
// 之前播种特有夹具。返回实际绑定端口供调用方观测。本函数不开浏览器页面（页面由 i_openBoard 打开）。
export async function i_ensureServer(t, provided = {}) {
  const { projectRoot = i_PROJECT_ROOT, env = {}, setup = null } = provided;
  void t; // 预留用例上下文形参（与 i_openBoard 签名同构；当前装配无需登记逐例收尾）
  return f_ensureServer(projectRoot, { env, setup });
}

// 卷复位：unmock 重建内存卷（数据面全新；/mock-cmd 命令系统卷是 lite-fs 持久根，跨复位存活
// ——命令文件无须重装，spawn 派遣路径自动可用）；内存路由服务与 handler 不动——handler 逐请求读 fs 门面，自动切到新卷
function f_resetVolume(uninitialized = false, projectRoot = i_PROJECT_ROOT, sourceDirectories = []) {
  const boardRoot = path.join(projectRoot, 'agent-team-board');
  liteFs.t_unmock();
  liteFs.t_mock({ exclude: [...f_excludeRoots(), ...sourceDirectories] });
  liteFs.mkdirSync('/tmp', { recursive: true });
  liteFs.mkdirSync(projectRoot, { recursive: true }); // 假根目录本体：未初始化世界也要存在（resolveProjectPath statSync 校验）
  if (uninitialized) return; // 未初始化口径：空项目目录、无看板骨架——init 流路用例从零开始
  // 看板骨架目录 + 计数器（对齐旧链 initialAtbBoardData 产物）：listDir 目标必须存在；
  // 计数器日期固定 20261008——单号确定性（REQ-20261008-001 起）是既有用例的断言口径
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status']) {
    liteFs.mkdirSync(path.join(boardRoot, dir), { recursive: true });
  }
  liteFs.writeFileSync(path.join(boardRoot, 'runtime/config.json'),
    JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
  // 注册表播种（对齐旧链 initialAtbBoardData：项目面板/切换器的已知项目列表从注册表来，
  // 缺席则面板恒「加载中」）；removed 预标真实仓库根——服务端 defaultProjectRoot 空表回播
  // 用的是测试进程 cwd（真实根），旧链 cwd 即假根天然命中移出闸门，假根世界须显式预标才能
  // 让「移出唯一项目 → 无项目空态」口径成立；多项目用例在自己的 seed 里整表覆写
  liteFs.mkdirSync(path.dirname(i_REGISTRY_FILE), { recursive: true });
  liteFs.writeFileSync(i_REGISTRY_FILE, JSON.stringify({ version: 1, projects: [projectRoot], removed: [f_REAL_ROOT] }));
}

// 种子写入适配：node:fs 风格（baord-data.seedItems 的既有口径）；读接口供种子读改写既有账本
function f_seedApi() {
  return {
    mkdirSync: (p) => liteFs.mkdirSync(p, { recursive: true }),
    writeFileSync: (p, data) => { liteFs.mkdirSync(path.dirname(p), { recursive: true }); liteFs.writeFileSync(p, data); },
    readTextFile: (p) => liteFs.readFileSync(p, 'utf8'),
  };
}

// 用例面 fs 适配：memfs 风格（原 fixture.environment.fs 的既有口径，readItems 等使用）；
// readdirSync 透传 options（含 recursive，REQ-20261211-010 技能目录整体读取用）。
function f_envFs() {
  return {
    listDir: (p) => liteFs.readdirSync(p),
    readdirSync: (p, options) => liteFs.readdirSync(p, options),
    readTextFile: (p) => liteFs.readFileSync(p, 'utf8'),
    writeTextFile: (p, text) => { liteFs.mkdirSync(path.dirname(p), { recursive: true }); liteFs.writeFileSync(p, text); },
    exists: (p) => { try { liteFs.statSync(p); return true; } catch { return false; } },
  };
}

// 直调请求面（原 environment.http.request 契约）：装配期经生产接口操作世界，JSON 回包解析。
// 第 4 参 headers 透传自定义请求头（跨站 Origin 等）与回包响应头（content-type 断言）；
// 无条件展开保持零分支，缺省 undefined 展开为空对象。
function f_httpRequest(method, pathname, body, headers) {
  return new Promise((resolve, reject) => {
    const req = liteHttp.request({
      hostname: '127.0.0.1', port: f_PORT, path: pathname, method,
      headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers },
    }, (res) => {
      let text = '';
      res.on('data', (c) => { text += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(text); } catch { json = null; /* 非 JSON 回包保留原文 */ }
        resolve({ status: res.statusCode, json, headers: res.headers, ...(json === null ? { text } : {}) });
      });
    });
    req.on('error', reject);
    if (body !== undefined) req.write(typeof body === 'string' ? body : JSON.stringify(body));
    req.end();
  });
}

// 故障注入按阶段分派：response（handler 已执行、回包被挂起/替换）属服务端，经 lite-server；
// 其余（请求未达服务端的传输层拦截）经 lite-http。phase 字段由本面消费，两门面本身不接受。
// 卸载随例登记：每个门面的移除函数在各自作用域里直接交给用例的 t.after（同例清理），
// f_faultRemovers 仅作兜底（上一例异常退出未走到 after 时，下一例开头统一清障）。
function f_injectTransportFault(t, fault) {
  const rm = liteHttp.t_inject(fault);
  t.after(rm);
  return rm;
}

function f_injectResponseFault(t, transport) {
  const rm = liteServer.t_inject(transport);
  t.after(rm);
  return rm;
}

function f_injectFault(t, fault) {
  const { phase, ...transport } = fault;
  const rm = phase === 'response' ? f_injectResponseFault(t, transport) : f_injectTransportFault(t, fault);
  f_faultRemovers.push(rm);
  return rm;
}

function f_envHttpFace(t) {
  return {
    injectFault: (fault) => f_injectFault(t, fault),
    request: f_httpRequest,
  };
}


function f_envGit(projectRoot = i_PROJECT_ROOT) {
  return i_gitFace(projectRoot, f_gitBaseline);
}

// 模块级 storageSeed 缺省（REQ-20261221-004 随合并同步增设）：单个测试文件可在模块顶层声明本
// 文件全部用例共用的 localStorage 缺省种子（调用方显式传入 storageSeed 时以调用方为准）。
// node:test 每个测试文件独立进程，缺省只影响声明它的文件；不传即无缺省，全局行为不变。
const f_defaultStorageSeeds = [];
export function i_setDefaultStorageSeed(seed) {
  f_defaultStorageSeeds.push({ ...seed });
}

export async function i_openBoard(t, provided = {}) {
  // backend/timeoutMs 为旧 utils 契约键：lite 口径恒为进程内后端与真实时钟，静默忽略
  // pageClock：打开看板前先安装并暂停页面时钟（REQ-20261208-006 的统一入口）。时钟必须在页面
  // 加载之前装好才能管住加载期创建的定时器；暂停时刻取安装时刻之后一小时——传入不晚于安装
  // 时刻的时刻会报 Cannot fast-forward to the past（安装与暂停同刻的竞态，见该条目 README 陷阱 1）。
  // storageSeed（REQ-20261219-004）：页面加载前注入的 localStorage 种子（键 → 字符串值）——
  // 模块特性开关等界面偏好需要在应用脚本启动前就位才能影响首帧渲染；在存储清理之后、
  // 打开看板页之前逐键写入。调用方未显式传入时套用 i_setDefaultStorageSeed 声明的文件级缺省。
  const options = { seed: () => {}, faults: [], setup: null, uninitializedBoard: false, viewport: null, gitChanges: [], pageClock: false, projectRoot: i_PROJECT_ROOT, sourceDirectories: [], storageSeed: null, env: {}, ...provided };
  if (options.storageSeed == null && f_defaultStorageSeeds.length > 0) {
    options.storageSeed = Object.assign({}, ...f_defaultStorageSeeds);
  }
  await f_ensureServer(options.projectRoot, { env: options.env }); // 真实时钟窗口内启动服务（REQ-20261217-008）；浏览器打开在下方共享装配处（env 透传 serve 环境，如 ATB_MODE——REQ-20261219-004）
  for (const rm of f_faultRemovers.splice(0)) rm(); // 上一用例注入的故障统一清除
  // 共享浏览器幂等复用（同模式重复 t_open 返回既有实例）；页面句柄按「成员名即契约」从
  // t_open 返回的共享对象上取（REQ-20261208-005：lite-browser 承载接口改名 t_ 前缀）。
  const shared = await f_liteBrowser.t_open({ locale: 'zh-CN', permissions: ['clipboard-read', 'clipboard-write'] });
  const page = shared.page;
  // 先退出旧应用，再清理存储和数据卷：旧文档的异步回调或退出事件可能补写浏览快照。
  // 同源健康接口没有应用脚本，可安全访问存储，且不会启动轮询消耗下一例的故障。
  await page.goto(`${f_ORIGIN}/api/health`);
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  if (options.storageSeed) {
    await page.evaluate((seed) => { for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, String(value)); }, options.storageSeed);
  }
  mgr.command('git').t_onRun(null);
  liteChildProcess.t_reset(); // 调用账本逐例清零（命令配置与回包脚本保留）：绝对计数断言不受前例污染
  f_resetVolume(options.uninitializedBoard, options.projectRoot, options.sourceDirectories);
  options.seed(f_seedApi());
  f_gitBaseline = options.uninitializedBoard || options.git === false ? null : i_seedGitRepository(options.projectRoot, options.gitChanges);
  liteChildProcess.t_reset();
  if (options.setup) await options.setup({ fs: f_envFs(), http: { ...f_envHttpFace(t), get requests() { return liteServer.t_requests(); } }, git: f_envGit(options.projectRoot) }); // 旧契约：setup 先于故障注入（快照 getter——每次访问重取，poll 轮询语义等价活账本）
  // 视口逐例复位再按需收窄：共享页的视口是跨用例残留态，不复位会毒化后续用例（窄屏布局改变点击目标）
  await page.setViewportSize(options.viewport ?? { width: 1440, height: 1000 });
  for (const fault of options.faults) f_injectFault(t, fault);
  if (options.pageClock) {
    const installedAt = new Date('2026-10-08T04:00:00Z');
    await page.clock.install({ time: installedAt });
    await page.clock.pauseAt(new Date(installedAt.getTime() + 3_600_000));
    t.after(() => page.clock.resume()); // 暂停配恢复：不恢复会让共享页后续用例的时间全部停住
  }
  await page.goto(`${f_ORIGIN}/?project=${encodeURIComponent(options.projectRoot)}`);
  if (options.pageClock) {
    // 轮询已改原生 setInterval（REQ-20261208-006）：预装的暂停时钟管住它，首屏轮询要推进一个
    // 轮询周期才触发——统一入口在这里代推一次，保证「看板就绪含首轮轮询」的既有语义不变。
    await page.clock.runFor(2000);
  }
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
  liteServer.t_resetRequests(); // 用例观测从页面就绪后起算
  const fixture = {
    page,
    context: shared.context, // 弹层用例（waitForEvent('page') 等）沿用共享上下文
    environment: {
      fs: f_envFs(),
      http: {
        ...f_envHttpFace(t),
        get requests() { return liteServer.t_requests(); }, // 快照 getter（旧 environment.http.requests 契约：访问即重取——poll 轮询与活账本等价）
      },
      git: f_envGit(options.projectRoot),
    },
    // 观测账目：target 缺省匹配全部（REQ-20261203-004 用例按方法全量清点写请求）；
    // 条目补 url = path + query（lite-server 账本只有 path/query，用例按 url 过滤 answers-file 通道）。
    requests: (method, target) => liteServer.t_requests()
      .map((r) => ({ ...r, url: r.url ?? `${r.path}${r.query ? `?${r.query}` : ''}` }))
      .filter((r) =>
        r.method === method && (target == null || (typeof target === 'string' ? r.path === target : target.test(r.path)))),
    dispose: () => {}, // 共享引擎：隔离由下一用例的卷复位承接；钩子保留兼容原用例写法
  };
  t.after(fixture.dispose);
  return fixture;
}

// 条目目录（真实根口径——req-util 的 itemDirectory 绑定旧 VM 假根 /mock/project）
export function i_itemDirectory(it, projectRoot = i_PROJECT_ROOT) {
  const folder = it.type === 'bug' ? 'bugs' : 'requirements';
  return `${projectRoot}/agent-team-board/data/${folder}/${it.id}`;
}

// ---------- 轮询推进统一口径（REQ-20261208-006：lite-browser-timer 门面退役） ----------
// 旧门面 i_tickIntervals 的契约是「推进一轮周期并等待回调中的异步刷新完成」；页面时钟接管后
// runFor 只拨时刻、不等异步回调——请求落账与回包渲染需要真实毫秒级窗口。下面两个入口复刻
// 「推进 + 等刷新完成」的可观察口径：落账以 lite-server 请求账本为准（响应记录在回包送达后）。

// 内部：推进一个轮询周期并等待本轮轮询链落定。落定口径：链尾请求 /api/dispatch/pending
// （每轮轮询在 fetchBoard 之后无条件发出，链路离线中断时它不出现——那类场景用 i_waitPollSettled）
// 出现新回包。读值即时、无重试，迁移用例的断言顺序与旧门面口径一致。落定后再小幅推进一次，
// 冲刷轮询重渲染挂起的 0 毫秒兜底定时器（i18n 观察器重翻译走 setTimeout(0)，暂停时钟下不
// 自动到期——REQ-20261208-006 陷阱 2；旧门面口径里它在真实时间内先于断言完成）。
export async function i_runPollCycle(f) {
  const chainTailSettled = () => liteServer.t_requests()
    .filter((r) => r.method === 'GET' && r.path === '/api/dispatch/pending' && (r.response !== undefined || r.finished || r.aborted)).length;
  const before = chainTailSettled();
  await f.page.clock.runFor(2_000);
  await expect.poll(chainTailSettled, { timeout: 10_000, message: '推进后轮询链应落定（/api/dispatch/pending 出现新回包）' }).toBeGreaterThan(before);
  await f.page.clock.runFor(50);
}

// 内部：等待当前在途请求全部落定（账本里不再有未完成的请求）——闸门放行后观察被扣住的
// 轮询链收尾，或离线故障下替代 i_runPollCycle 的落定观察。账本记录的 settled 形态：
// 有响应回包（response）、响应已写完（finished）或客户端弃连（aborted）。
export async function i_waitPollSettled(f) {
  await expect.poll(() => liteServer.t_requests()
    .every((r) => r.response !== undefined || r.finished || r.aborted), { timeout: 10_000, message: '在途请求应全部落定' }).toBe(true);
}

// 内部：推进页面时钟，直到给定的可观察事实出现（BUG-20261210-003）。runFor 只拨时刻、不等异步
// 回调：上一拍的轮询处理在真实时间里还没收尾时，轮询的在途保护会跳过这一拍，且这一拍不会补发
//——只推进一次再等，高负载下会一直等到超时（实测发布前全量测试连续两轮复现）。这里每轮推进后
// 给一个真实时间的落账窗口，没观察到就再推进一拍。被跳过的拍不产生请求，调用方按请求计数做的
// 断言不受影响。最多推进 maxRounds 拍，仍没观察到时抛出最后一次的等待错误。
export async function i_advancePollUntil(f, happened, { message = '推进后应观察到预期的轮询事实', maxRounds = 5 } = {}) {
  let lastError = null;
  for (let round = 0; round < maxRounds; round += 1) {
    await f.page.clock.runFor(2_000);
    try {
      await expect.poll(happened, { timeout: 2_000, message }).toBe(true);
      return;
    } catch (error) { lastError = error; }
  }
  throw lastError;
}

// 剪贴板读取（原 utils.clipboard 契约）：REQ-20261208-005 起读写统一经 lite-browser 剪贴板门面——
// 门面默认透传浏览器原生剪贴板（页面生产代码同样经门面写入），t_mock 后读内存实现。
export const i_clipboard = () => browser.t_clipboard.t_readText();

// 读全部条目状态（真实根口径，对齐 req-util.readItems 签名）
export function i_readItems(fixture) {
  return fixture.environment.fs.listDir(`${i_BOARD_ROOT}/runtime/status`)
    .map((name) => JSON.parse(fixture.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${name}`)));
}

// 读单条条目状态（真实根口径，对齐 req-util.readState 签名）
export function i_readState(fixture, id) {
  return JSON.parse(fixture.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${id}.json`));
}

// requirements 用例统一入口（对齐原 req-util.openReqBoard 签名）
export async function i_openReqBoard(t, provided = {}) {
  return i_openBoard(t, provided);
}

// ---------- 播种助手（原 baord-data 同构，真实根口径——与旧链共享模块会互相污染根路径） ----------

const f_NOW = '2026-10-01T08:00:00.000Z';

export function i_item(number, overrides = {}) {
  return {
    id: `REQ-20261001-${String(number).padStart(3, '0')}`, type: 'requirement',
    title: `需求 ${number}`, status: 'submitted', description: `需求 ${number} 的原始描述。`,
    parent: null, owner: null, createdAt: f_NOW, updatedAt: f_NOW,
    agentCompletedAt: null, lastReport: null, history: [], docs: {}, ...overrides,
  };
}

function f_seedItems(filesystem, items, projectRoot = i_PROJECT_ROOT) {
  for (const it of items) {
    const directory = i_itemDirectory(it, projectRoot);
    filesystem.mkdirSync(directory, { recursive: true });
    const heading = it.type === 'bug' ? '现象' : '描述';
    const docs = {
      'README.md': `# ${it.id} ${it.title}\n\n## ${heading}\n\n${it.description}\n\n## 验收标准\n\n- 页面操作符合预期。\n`,
      ...it.docs,
    };
    for (const [name, content] of Object.entries(docs)) filesystem.writeFileSync(`${directory}/${name}`, content);
    filesystem.writeFileSync(`${projectRoot}/agent-team-board/runtime/status/${it.id}.json`, JSON.stringify(it));
  }
}

// 先初始化公共条目，再执行用例自己的补充数据播种（原 baord-data.boardData 签名）
export function i_boardData(provided = {}) {
  const { items = [], seed = () => {}, projectRoot = i_PROJECT_ROOT, ...options } = provided;
  return {
    ...options,
    projectRoot,
    seed(filesystem) {
      f_seedItems(filesystem, items, projectRoot);
      seed(filesystem);
    },
  };
}

// 官网发布配置三件套（原 baord-data 同构）：配置文件路径与生产解析同源——build-publish-store
// 读 ATB_BUILD_PUBLISH_CONFIG || os.homedir()/.agent-team-board/build-publish.json，lite 卷内
// 即真实主目录路径串（与 REGISTRY_FILE 同模式；旧链的 /mock/home 口径随 HOME 假世界退役）。
export const i_CONFIG_FILE = path.join(os.homedir(), '.agent-team-board', 'build-publish.json');
export const i_UPDATED_ROOT = '/mock/homepage-after';
export const i_INITIAL_CONFIG = {
  homepageRepoRoot: '/mock/homepage-before', revision: 3,
  productIds: { project: 'before-product', other: 'other-product' },
  releaseTargets: { project: 'none', other: 'app-store' },
};

// 官网数据播种：全局配置文件 + 两个内存 Git 仓库引用（各一条 main 引用，validateRepo 校验用）
export function i_seedHomepageData(filesystem) {
  filesystem.mkdirSync('/mock/home/.agent-team-board', { recursive: true });
  filesystem.writeFileSync(i_CONFIG_FILE, JSON.stringify(i_INITIAL_CONFIG));
  for (const root of [i_INITIAL_CONFIG.homepageRepoRoot, i_UPDATED_ROOT]) {
    i_seedGitRepository(root);
  }
}

// 初始世界表示 Agent 已声明受阻；作答和复工仍必须由浏览器触发生产接口。
export function i_seedHold(filesystem, id) {
  filesystem.mkdirSync(`${i_BOARD_ROOT}/runtime/holds`, { recursive: true });
  filesystem.writeFileSync(`${i_BOARD_ROOT}/runtime/holds/holds.json`, JSON.stringify({
    version: 1, archived: {}, items: { [id]: {
      itemId: id, state: 'holding', round: 1, declaredAt: f_NOW, declaredBy: 'codex',
      runId: null, reason: '等待产品决策',
      questions: [
        { id: 'q1', text: '接口采用哪种鉴权？', answer: null, note: null },
        { id: 'q2', text: '是否兼容历史数据？', answer: null, note: null },
      ],
      events: [{ at: f_NOW, kind: 'declared', by: 'codex', note: '等待产品决策' }],
    } },
  }));
}
