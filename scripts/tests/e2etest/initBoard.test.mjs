#!/usr/bin/env node
// e2e：initBoard —— 最简口径：直调 atb serveCmd 起服务，HTTP 与无头浏览器验证看板初始化。
// 运行：node scripts/tests/e2etest/initBoard.test.mjs（独立套件，run-all 不递归子目录，不随 npm test 执行）
// 起服：测试不自行 spawn——调用 atb.mjs 导出的 serveCmd（后台守护、探活、健康轮询全由它负责，
//       冷启动失败会 process.exit(1) 直接终结测试进程并提示日志路径）；注册表目录（~/.agent-team-board/）
//       随 liteFs 黑名单一并隔离——排除目录仅 scripts/（页面壳静态资源与代码 mtime 探测走
//       真实盘），注册表与看板数据根全部落内存卷，真实注册表与看板数据零触碰。
import assert from 'node:assert/strict';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, after } from 'node:test';
import { parse } from 'node-html-parser';
import liteBrowser from '../../lib/lite-browser.mjs';
import liteHttp from '../../lib/lite-http.mjs';
import liteServer from '../../lib/lite-server.mjs';
import liteChildProcess from '../../lib/lite-child_process.mjs';
import liteCommandGit from '../../lib/lite-command-git.mjs';
import '../../lib/lite-command-node.mjs'; // 导入即注册：node 入口进程内执行（serveCmd 守护依赖）
import { liteProcess } from '../../lib/lite-process.mjs';
import '../../lib/lite-command-os.mjs'; // 导入即注册（open 等命令）
import '../../lib/lite-command-git.mjs';

import liteFs from '../../lib/lite-fs.mjs';

import { laneCounts } from '../../web/actions/board.mjs';

// 经 lite-http 内存路由请求真实路由代码（与 serveCmd 探活同一通道；须先 mock 且服务已监听）
function fetchJson(port, pathname) {
  return new Promise((resolve, reject) => {
    let body = '';
    liteHttp.request({ hostname: '127.0.0.1', port, path: pathname, method: 'GET' }, (res) => {
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        try { resolve({ status: res.statusCode, json: JSON.parse(body) }); }
        catch (error) { reject(error); }
      });
    }).on('error', reject).end();
  });
}

// 页面壳请求：内存路由暂不透传自定义请求头（serverReq.headers 仅 host/content-type/content-length），
// 无 Accept 的 GET '/' 即走静态回退回页面壳；Accept 字段保留以固化意图，待 lite-http 支持请求头
// 透传后即真实覆盖 BUG-20260909-005 的浏览器导航形态分支。响应头名不归一（writeHead 保留原样、
// setHeader 才小写，与真实 node 收端恒小写不同）——取头用大小写无关口径。
function fetchPage(port, pathname) {
  return new Promise((resolve, reject) => {
    let body = '';
    liteHttp.request({ hostname: '127.0.0.1', port, path: pathname, method: 'GET', headers: { Accept: 'text/html' } }, (res) => {
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        const contentType = Object.entries(res.headers || {}).find(([name]) => name.toLowerCase() === 'content-type')?.[1] || '';
        resolve({ status: res.statusCode, contentType, body });
      });
    }).on('error', reject).end();
  });
}

// 纯文本 GET（脚本等非 JSON 资源）：非 200 直接抛错
function fetchText(port, pathname) {
  return new Promise((resolve, reject) => {
    let body = '';
    liteHttp.request({ hostname: '127.0.0.1', port, path: pathname, method: 'GET' }, (res) => {
      res.on('data', (c) => { body += c; });
      res.on('end', () => { (res.statusCode === 200) ? resolve(body) : reject(new Error(`GET ${pathname} -> ${res.statusCode}`)); });
    }).on('error', reject).end();
  });
}

// 需求模块数据地址自发现（用例不硬编码 URL）：
// 页面壳 →「需求」页签（.view-tab，data-view）→ 页面加载的 actions/bridge.mjs → 其引入的
// board.mjs（需求看板数据模块）→ 提取「看板纯读」地址模板的路径前缀（唯一字面量）。
// 前端改地址、改页签、改模块组织，本套件自动跟随或当场变红，杜绝接口与用例悄悄漂移。
async function discoverBoardApi() {
  const shell = await fetchPage(PORT, '/');
  const dom = parse(shell.body);
  const tab = dom.querySelectorAll('.view-tab').find((el) => el.text.trim() === '需求');
  assert.ok(tab, '页面应存在「需求」页签');
  assert.ok(tab.getAttribute('data-view'), '需求页签应带 data-view 视图名');
  const boardSrc = await discoverActionModule('board');
  const templates = [...boardSrc.matchAll(/`(\/api\/board)[^`]*`/g)].map((m) => m[1]);
  assert.equal(templates.length, 1, 'board.mjs 中 /api/board 地址模板应唯一');
  return templates[0];
}

// 页面装配自发现公共段：页面壳 → actions/bridge.mjs（页面加载的 action 装配模块）→
// 目标 action 模块源文本。前端改模块组织，本套件自动跟随或当场变红。
async function discoverActionModule(modName) {
  const shell = await fetchPage(PORT, '/');
  const dom = parse(shell.body);
  const bridgeSrc = dom.querySelector('script[type="module"][src*="bridge"]')?.getAttribute('src');
  assert.ok(bridgeSrc, '页面应加载 actions/bridge.mjs 模块');
  const bridge = await fetchText(PORT, bridgeSrc);
  assert.match(bridge, new RegExp(`['"]\\./${modName}\\.mjs['"]`), `bridge 应引入 ${modName}.mjs`);
  return fetchText(PORT, bridgeSrc.replace(/[^/]*$/, `${modName}.mjs`));
}

// 读取界面五档 chips 渲染文本（空白归一：label + count）
async function readFilterChips(page) {
  return (await page.locator('#filterBar .filter-chip').allTextContents()).map((t) => t.replace(/\s+/g, ' ').trim());
}

// 访问需求页签：按页面装配自发现看板数据地址并拉取看板载荷——
// 「找页签对应地址 + 发起请求」一步完成，需求浏览用例统一入口。
async function visitRequirmentTab() {
  return fetchJson(PORT, await discoverBoardApi());
}

// ---- 环境准备（用例外，模块顶层）：env 与三门面 mock 先行，再动态导入 atb——
// env 必须先于 atb/server 模块求值（server.mjs 的 REGISTRY_PATH 等在模块加载期读取）----
const registryDir = path.join(os.homedir(), '.agent-team-board');
const registryPath = path.join(registryDir, 'projects.json');
process.env.ATB_DIR = "/Users/adichou/Documents/src/agent-team-board/agent-team-board";
liteHttp.mock();
liteServer.mock(); // 服务端面独立门面（createServer 登记归 lite-server）
liteChildProcess.mock();
liteFs.mock({ exclude: [fileURLToPath(new URL('../../', import.meta.url))] }); // 仅排除 scripts/：静态资源真实，其余全卷内
liteFs.mkdirSync('/tmp', { recursive: true }); // 卷内预置：serveCmd 守护日志 openSync('/tmp/...','a') 需父目录存在
liteFs.mkdirSync(path.dirname(process.env.ATB_DIR), { recursive: true }); // 卷内预置项目根：resolveProject 的目录存在性校验（scripts/ 子树仍走真实盘）
// 进程环境面假世界：虚拟 cwd = dirname(ATB_DIR)，与「默认项目 = dirname(ATB_DIR)」的断言链
// 自洽——不再依赖测试进程恰从仓库根运行；ATB_DIR 已设置时 dataDirFrom 走 env 短路，虚拟 cwd
// 只接管 defaultProjectRoot 的启动目录播种与 serveCmd 的项目根回退
liteProcess.mock(path.dirname(process.env.ATB_DIR));

// 动态端口：net 预检空闲口先落 ATB_PORT——server.mjs 在模块加载期读端口（须先于 import atb），
// lite-server socket 前端据此真实绑定；引导后取实际绑定值（与黑盒骨架同口径）
const reservedPort = await new Promise((resolve, reject) => {
  const probe = net.createServer();
  probe.on('error', reject);
  probe.listen(0, '127.0.0.1', () => {
    const { port } = probe.address();
    probe.close(() => resolve(port));
  });
});
process.env.ATB_PORT = String(reservedPort);
let PORT = 0; // 实际绑定端口：首个用例 serveCmd 引导后从 lite-server 回填
const ORIGIN = () => `http://127.0.0.1:${PORT}`;

const atb = await import('../../atb.mjs');

test('启动看板服务', async () => {
  await atb.serveCmd([]);
  PORT = liteServer.port(); // 实际绑定端口（显式即预检值）：后续请求与页面导航统一取源
  assert.ok(Number.isInteger(PORT) && PORT > 0, 'lite-server 应暴露实际绑定端口');
  // 心跳断言：经 lite-http 内存路由请求真实路由代码（与 serveCmd 探活同一通道、同一端口）
  const health = await fetchJson(PORT, '/api/health');
  assert.equal(health.status, 200, '心跳接口应答 200');
  assert.equal(health.json.ok, true, '心跳应为健康');
  assert.equal(health.json.port, PORT, '回包端口应为服务端口');
  assert.ok(Number.isInteger(health.json.pid), '心跳应带 pid（serve 过旧重启定位依赖）');
  assert.ok(Number.isFinite(Date.parse(health.json.startedAt)), '心跳应带启动时间（serve 过旧检测依赖）');
});

test('获取项目列表', async () => {
  // 同文件顺序执行：复用上一用例拉起的内存服务（mock 与内存 server 均为模块级状态）。
  // 项目清单随 /api/health 下发（projects 无独立 GET 端点，前端同口径从 health 取）。
  // 内存卷内无注册表 → defaultProjectRoot 首启播种 realpath(cwd)；进程环境面已 liteProcess.mock 到
  // dirname(ATB_DIR)，虚拟 cwd 即默认项目根——与下方断言自洽，不依赖测试进程的真实运行目录。
  const health = await fetchJson(PORT, '/api/health');
  const projectRoot = path.dirname(process.env.ATB_DIR);
  assert.equal(health.status, 200, '心跳接口应答 200');
  assert.ok(Array.isArray(health.json.projects), '项目清单应为数组');
  assert.deepEqual(health.json.projects, [projectRoot], '首启播种后清单应恰为当前项目');
  assert.equal(health.json.defaultProject, projectRoot, '默认项目应为当前项目根');
});

test('注册表文件内容与接口清单一致', async () => {
  // 不止看 HTTP：经 liteFs 门面直读内存卷内注册表文件（server.mjs saveRegistry 的写入产物），
  // 断言卷内文件与 /api/health 下发的 projects 是同一份数据——接口与落盘不允许各说各话。
  const health = await fetchJson(PORT, '/api/health');
  const projectRoot = path.dirname(process.env.ATB_DIR);
  const reg = JSON.parse(liteFs.readFileSync(registryPath, 'utf8'));
  assert.equal(reg.version, 1, '注册表版本号应为 1');
  assert.deepEqual(reg.projects, [projectRoot], '注册表文件应恰含首启播种的当前项目');
  assert.deepEqual(reg.projects, health.json.projects, '注册表文件内容应与 health 下发清单一致');
  assert.equal(reg.removed, undefined, '首启注册表不应有 removed 记录');
});

test('页面返回 SPA 壳', async () => {
  // 前端承载：lite-browser 共享无头页（进程级单例，纯浏览器承载——不再感知服务端口）。
  // 浏览器经真实 loopback socket 访问服务（lite-server socket 前端回灌进程内管线，回包即
  // 真实路由代码产物）；每例先导航回首页复位 DOM 起点。
  await liteBrowser.open({ locale: 'zh-CN' });
  const page = liteBrowser.page();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto(ORIGIN());
  assert.equal(await page.title(), '智能体团队看板', '页面标题应为产品名');
  assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN', 'html 根元素应为 zh-CN 文档');
  assert.equal(await page.locator('h1').count(), 1, '品牌标题应为唯一 h1');
  assert.equal(await page.locator('h1').textContent(), '智能体团队看板', '品牌标题文案');
  // 在线状态标志：SPA 轮询 /api/health（真实 socket→前端回灌内存路由）成功后由「连接中…」转在线态
  await page.waitForFunction(() => document.querySelector('#pollState')?.title === '实时连接：每 2 秒自动刷新', null, { timeout: 6000 });
  assert.equal(await page.locator('#pollState').textContent(), '●', '在线指示符');
  assert.equal(await page.locator('#pollState').getAttribute('class'), 'poll', '在线态不应带 off 类');
  assert.deepEqual(pageErrors, [], 'SPA 启动不应有未捕获异常');
});

after(async () => {
  await liteBrowser.close();
  liteServer.unmock(); // 真实关停 socket 前端：独立套件进程须自然退出
});

test('需求浏览：首启空态统计', async () => {
  // 双层断言：API 数据锚（items 空 + laneCounts 同源统计全 0）与共享页渲染锚
  // （五档 chips 实渲染全 0 + 空态引导文案）——空态是用户首见状态，本身要锁定。
  const board = await visitRequirmentTab();
  assert.equal(board.status, 200, '看板接口应答 200');
  assert.equal(board.json.initialized, true, '项目应已初始化');
  assert.deepEqual(board.json.items, [], '首启需求列表应为空');
  const chips = laneCounts({ state: { reqFilter: 'submitted' } }, board.json.items);
  assert.deepEqual(
    chips.map(({ key, count }) => [key, count]),
    [['submitted', 0], ['accepted', 0], ['planned', 0], ['developing', 0], ['confirming', 0], ['done', 0]],
    '首启五档统计应全为 0',
  );
  const page = liteBrowser.page();
  await page.goto(ORIGIN());
  await page.waitForSelector('#filterBar .filter-chip', { timeout: 6000 });
  assert.deepEqual(await readFilterChips(page), ['待接受 0', '已接受 0', '已计划 0', '开发中 0', '待测试 0', '已完成 0'], '界面五档 chips 应全为 0');
  const emptyNotice = (await page.locator('.notice.req-empty').textContent()).trim();
  assert.equal(emptyNotice, '暂无需求或 Bug：点击右上「＋ 新建」创建第一条。', '空态文案应引导创建');
});

test('需求浏览：播种后五档统计', async (t) => {
  // 播种五档需求到内存卷（条目目录 README + runtime/status/<ID>.json——readStatus 要求
  // id/status 非空才上列表；in-progress 无 agentCompletedAt，laneOf 应归入开发中档）。
  // 统计断言与界面 renderFilterBar 同源：直接 import web/actions/board.mjs 的 laneCounts
  // （纯函数、无 DOM 依赖），用 /api/board 的 items 跑出 chips，不在测试侧复制统计口径。
  const seeds = [
    ['REQ-20990101-001', '待接受需求', 'submitted'],
    ['REQ-20990101-002', '已接受需求', 'accepted'],
    ['REQ-20990101-003', '已计划需求', 'planned'],
    ['REQ-20990101-004', '开发中需求', 'in-progress'],
    ['REQ-20990101-005', '已完成需求', 'done'],
  ];
  const iso = (n) => `2099-01-0${n}T00:00:00.000Z`;
  // 夹具清理：用例结束（含断言失败路径）即从内存卷移除播种数据，不向后续用例泄漏；
  // 清理后重拉看板断言回到空态——清理效果自证，rmSync 静默失效会让本用例变红。
  t.after(async () => {
    for (const [id] of seeds) {
      liteFs.rmSync(path.join(process.env.ATB_DIR, 'data', 'requirements', id), { recursive: true, force: true });
      liteFs.rmSync(path.join(process.env.ATB_DIR, 'runtime', 'status', `${id}.json`), { force: true });
    }
    const after = await visitRequirmentTab();
    assert.deepEqual(after.json.items, [], '清理后列表应回到空态（夹具不泄漏）');
  });
  liteFs.mkdirSync(path.join(process.env.ATB_DIR, 'runtime', 'status'), { recursive: true });
  seeds.forEach(([id, title, status], i) => {
    const dir = path.join(process.env.ATB_DIR, 'data', 'requirements', id);
    liteFs.mkdirSync(dir, { recursive: true });
    liteFs.writeFileSync(path.join(dir, 'README.md'), `# ${id} ${title}\n`);
    liteFs.writeFileSync(
      path.join(process.env.ATB_DIR, 'runtime', 'status', `${id}.json`),
      JSON.stringify({ id, type: 'requirement', title, status, createdAt: iso(i + 1), updatedAt: iso(i + 1) }),
    );
  });
  const board = await visitRequirmentTab();
  assert.equal(board.status, 200, '看板接口应答 200');
  assert.equal(board.json.initialized, true, '项目应已初始化');
  assert.deepEqual(
    board.json.items.map((it) => [it.id, it.status]),
    seeds.map(([id, , status]) => [id, status]),
    '列表应按播种 createdAt 顺序返回五条需求',
  );
  const chips = laneCounts({ state: { reqFilter: 'submitted' } }, board.json.items);
  assert.deepEqual(
    chips.map(({ key, count }) => [key, count]),
    [['submitted', 1], ['accepted', 1], ['planned', 1], ['developing', 1], ['confirming', 0], ['done', 1]],
    '五档统计应为 1/1/1/1/0/1（in-progress 归开发中）',
  );
  // 界面层：默认停在「待接受」档（列表只渲染当前档）；chips 为全量计数，逐档点选验证筛选联动
  const page = liteBrowser.page();
  await page.goto(ORIGIN());
  await page.waitForSelector('#reqList .req-row', { timeout: 6000 });
  assert.equal(await page.locator('#reqList .req-row').count(), 1, '默认待接受档应只渲染本档 1 行');
  assert.equal(await page.locator('#reqList .req-row').first().getAttribute('data-id'), 'REQ-20990101-001', '默认档应渲染 submitted 播种条目');
  for (const [key, rows] of [['submitted', 1], ['accepted', 1], ['planned', 1], ['developing', 1], ['confirming', 0], ['done', 1]]) {
    await page.locator(`#filterBar .filter-chip[data-filter="${key}"]`).click();
    await page.waitForFunction((n) => document.querySelectorAll('#reqList .req-row').length === n, rows, { timeout: 4000 });
  }
  // 复位回默认档：筛选态经 localStorage 跨用例持久（同源共享上下文），结束不留痕
  await page.locator('#filterBar .filter-chip[data-filter="submitted"]').click();
  await page.waitForFunction(() => document.querySelectorAll('#reqList .req-row').length === 1, null, { timeout: 4000 });
  assert.deepEqual(await readFilterChips(page), ['待接受 1', '已接受 1', '已计划 1', '开发中 1', '待测试 0', '已完成 1'], '界面五档 chips 应为 1/1/1/1/0/1');
  assert.deepEqual(chips.filter((c) => c.active).map((c) => c.key), ['submitted'], '当前档选中态应随 reqFilter');
});

test('创建需求', async (t) => {
  // 人工网页入口（状态铁律）：真实 UI 流——「＋ 新建」侧拉面板填表提交（app.js submitNew
  // → /api/new），与人工操作同一路径。git 留痕经 lite-child_process→lite-command-git 命令集：内存默认空回包→非仓库→跳过。
  const page = liteBrowser.page();
  await page.goto(ORIGIN());
  await page.waitForSelector('#filterBar .filter-chip', { timeout: 6000 });
  await page.locator('#filterBar .filter-chip[data-filter="submitted"]').click(); // 防御：复位到 submitted 档（新单落此档）
  await page.locator('#btnNew').click();
  await page.locator('#fTitle').waitFor({ timeout: 3000 });
  if ((await page.locator('#fType').inputValue()) !== 'req') {
    await page.locator('#fType').selectOption('req');
  }
  await page.locator('#fTitle').fill('e2e 创建需求');
  await page.locator('#fDesc').fill('创建需求用例');
  await page.locator('#fSubmit').click();
  await page.waitForFunction(() => document.querySelectorAll('#reqList .req-row').length === 1, null, { timeout: 6000 });
  const itemId = await page.locator('#reqList .req-row').first().getAttribute('data-id');
  assert.match(itemId, /^REQ-\d{8}-\d{3}$/, 'UI 创建单号应为 REQ-日期-序号形态');
  // 详情接口交叉核对（响应契约层：type/title/status）
  const detail = await fetchJson(PORT, `/api/item/${encodeURIComponent(itemId)}`);
  assert.equal(detail.status, 200, '详情接口应答 200');
  assert.equal(detail.json.type, 'requirement', '类型应为需求');
  assert.equal(detail.json.title, 'e2e 创建需求', '标题应回显');
  assert.equal(detail.json.status, 'submitted', '初始状态应为待人工接受');
  assert.ok(liteCommandGit.runs().length >= 1, '创建留痕应经 lite-command-git 命令集探询 git（真实 git 零执行）');
  // 落盘一致：条目目录与状态文件都落在内存卷
  const dir = path.join(process.env.ATB_DIR, 'data', 'requirements', itemId);
  let dirExists = false;
  try { liteFs.statSync(dir); dirExists = true; } catch {}
  assert.ok(dirExists, '条目目录应已落盘');
  const st = JSON.parse(liteFs.readFileSync(path.join(process.env.ATB_DIR, 'runtime', 'status', `${itemId}.json`), 'utf8'));
  assert.equal(st.status, 'submitted', '状态文件应为 submitted');
  assert.equal(st.title, 'e2e 创建需求', '状态文件应带标题');
  // 界面统计联动：submitted 档 +1
  assert.deepEqual(await readFilterChips(page), ['待接受 1', '已接受 0', '已计划 0', '开发中 0', '待测试 0', '已完成 0'], '创建后界面五档统计应为 submitted=1 其余 0');
  t.after(async () => {
    liteFs.rmSync(dir, { recursive: true, force: true });
    liteFs.rmSync(path.join(process.env.ATB_DIR, 'runtime', 'status', `${itemId}.json`), { force: true });
    const after = await visitRequirmentTab();
    assert.deepEqual(after.json.items, [], '清理后列表应回到空态（夹具不泄漏）');
  });
});
