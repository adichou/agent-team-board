#!/usr/bin/env node
// e2e：initBoard —— 最简口径：直调 atb serveCmd 起服务，HTTP 验证看板初始化。
// 运行：node scripts/tests/e2etest/initBoard.test.mjs（独立套件，run-all 不递归子目录，不随 npm test 执行）
// 起服：测试不自行 spawn——调用 atb.mjs 导出的 serveCmd（后台守护、探活、健康轮询全由它负责，
//       冷启动失败会 process.exit(1) 直接终结测试进程并提示日志路径）；注册表目录（~/.agent-team-board/）
//       随看板数据根一并声明进 liteFs roots——注册表读写与首启播种（realpath(cwd)）全部落内存卷，
//       真实注册表与看板数据零触碰；结束按端口 kill 守护进程并清理临时目录。
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { parse } from 'node-html-parser';
import liteHttp from '../../lib/lite-http.mjs';
import liteProcess from '../../lib/lite-process.mjs';
import liteFs from '../../lib/lite-fs.mjs';
import liteGit from '../../lib/lite-git.mjs';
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
  const shell = await fetchPage(8888, '/');
  const dom = parse(shell.body);
  const tab = dom.querySelectorAll('.view-tab').find((el) => el.text.trim() === '需求');
  assert.ok(tab, '页面应存在「需求」页签');
  assert.ok(tab.getAttribute('data-view'), '需求页签应带 data-view 视图名');
  const boardSrc = await discoverActionModule('board');
  const templates = [...boardSrc.matchAll(/`(\/api\/board)[^`]*`/g)].map((m) => m[1]);
  assert.equal(templates.length, 1, 'board.mjs 中 /api/board 地址模板应唯一');
  return templates[0];
}

// JSON POST：与前端 fetchApi 同形态（Content-Type application/json，回包解析为 JSON）
function postJson(port, pathname, payload) {
  return new Promise((resolve, reject) => {
    let body = '';
    const req = liteHttp.request({ hostname: '127.0.0.1', port, path: pathname, method: 'POST', headers: { 'content-type': 'application/json' } }, (res) => {
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        try { resolve({ status: res.statusCode, json: JSON.parse(body) }); }
        catch (error) { reject(error); }
      });
    });
    req.on('error', reject);
    req.write(JSON.stringify(payload));
    req.end();
  });
}

// 页面装配自发现公共段：页面壳 → actions/bridge.mjs（页面加载的 action 装配模块）→
// 目标 action 模块源文本。前端改模块组织，本套件自动跟随或当场变红。
async function discoverActionModule(modName) {
  const shell = await fetchPage(8888, '/');
  const dom = parse(shell.body);
  const bridgeSrc = dom.querySelector('script[type="module"][src*="bridge"]')?.getAttribute('src');
  assert.ok(bridgeSrc, '页面应加载 actions/bridge.mjs 模块');
  const bridge = await fetchText(8888, bridgeSrc);
  assert.match(bridge, new RegExp(`['"]\\./${modName}\\.mjs['"]`), `bridge 应引入 ${modName}.mjs`);
  return fetchText(8888, bridgeSrc.replace(/[^/]*$/, `${modName}.mjs`));
}

// 创建打点地址自发现：items.mjs「本域唯一创建打点」/api/new（引号字面量唯一；注释中的裸写不匹配）
async function discoverNewApi() {
  const itemsSrc = await discoverActionModule('items');
  const hits = [...itemsSrc.matchAll(/['"`](\/api\/new)['"`]/g)].map((m) => m[1]);
  assert.equal(hits.length, 1, 'items.mjs 中 /api/new 打点应唯一');
  return hits[0];
}

// 创建需求：按前端装配自发现创建打点并 POST——与界面「＋ 新建」同一入口
async function createRequirement(payload) {
  return postJson(8888, await discoverNewApi(), payload);
}

// 访问需求页签：按页面装配自发现看板数据地址并拉取看板载荷——
// 「找页签对应地址 + 发起请求」一步完成，需求浏览用例统一入口。
async function visitRequirmentTab() {
  return fetchJson(8888, await discoverBoardApi());
}

// ---- 环境准备（用例外，模块顶层）：env 与三门面 mock 先行，再动态导入 atb——
// env 必须先于 atb/server 模块求值（server.mjs 的 REGISTRY_PATH 等在模块加载期读取）----
const registryDir = path.join(os.homedir(), '.agent-team-board');
const registryPath = path.join(registryDir, 'projects.json');
process.env.ATB_DIR = "/Users/adichou/Documents/src/agent-team-board/agent-team-board";
liteHttp.mock();
liteProcess.mock();
liteFs.mock({ roots: [process.env.ATB_DIR, registryDir] });
liteGit.mock();
const atb = await import('../../atb.mjs');

test('启动看板服务', async () => {
  await atb.serveCmd([]);
  // 心跳断言：经 lite-http 内存路由请求真实路由代码（与 serveCmd 探活同一通道、同一端口）
  const health = await fetchJson(8888, '/api/health');
  assert.equal(health.status, 200, '心跳接口应答 200');
  assert.equal(health.json.ok, true, '心跳应为健康');
  assert.equal(health.json.port, 8888, '回包端口应为服务端口');
  assert.ok(Number.isInteger(health.json.pid), '心跳应带 pid（serve 过旧重启定位依赖）');
  assert.ok(Number.isFinite(Date.parse(health.json.startedAt)), '心跳应带启动时间（serve 过旧检测依赖）');
});

test('获取项目列表', async () => {
  // 同文件顺序执行：复用上一用例拉起的内存服务（mock 与内存 server 均为模块级状态）。
  // 项目清单随 /api/health 下发（projects 无独立 GET 端点，前端同口径从 health 取）。
  // 内存卷内无注册表 → defaultProjectRoot 首启播种 realpath(cwd)；本套件从仓库根运行，恰为 dirname(ATB_DIR)。
  const health = await fetchJson(8888, '/api/health');
  const projectRoot = path.dirname(process.env.ATB_DIR);
  assert.equal(health.status, 200, '心跳接口应答 200');
  assert.ok(Array.isArray(health.json.projects), '项目清单应为数组');
  assert.deepEqual(health.json.projects, [projectRoot], '首启播种后清单应恰为当前项目');
  assert.equal(health.json.defaultProject, projectRoot, '默认项目应为当前项目根');
});

test('注册表文件内容与接口清单一致', async () => {
  // 不止看 HTTP：经 liteFs 门面直读内存卷内注册表文件（server.mjs saveRegistry 的写入产物），
  // 断言卷内文件与 /api/health 下发的 projects 是同一份数据——接口与落盘不允许各说各话。
  const health = await fetchJson(8888, '/api/health');
  const projectRoot = path.dirname(process.env.ATB_DIR);
  const reg = JSON.parse(liteFs.readFileSync(registryPath, 'utf8'));
  assert.equal(reg.version, 1, '注册表版本号应为 1');
  assert.deepEqual(reg.projects, [projectRoot], '注册表文件应恰含首启播种的当前项目');
  assert.deepEqual(reg.projects, health.json.projects, '注册表文件内容应与 health 下发清单一致');
  assert.equal(reg.removed, undefined, '首启注册表不应有 removed 记录');
});

test('页面返回 SPA 壳', async () => {
  // 页面壳经静态服务从真实磁盘读（scripts/web/index.html 在 roots 外，系统本体文件）；
  // 经 node-html-parser 解析后按「选择器定位 + 恰一次 + 属性/文本值」断言，不拼接 HTML 字符串。
  // doctype 是声明非元素、解析器不接管——保留首行字符串比对。
  const page = await fetchPage(8888, '/');
  assert.equal(page.status, 200, '根路径应答 200');
  assert.ok(page.contentType.includes('text/html'), 'Content-Type 应为 text/html');
  assert.equal(page.body.split('\n')[0], '<!doctype html>', '首行应为 doctype');
  const dom = parse(page.body);
  assert.equal(dom.querySelector('html')?.getAttribute('lang'), 'zh-CN', 'html 根元素应为 zh-CN 文档');
  const titles = dom.querySelectorAll('title');
  assert.equal(titles.length, 1, 'title 应恰出现一次');
  assert.equal(titles[0]?.text, '智能体团队看板', '标题应为产品名');
  const h1s = dom.querySelectorAll('h1');
  assert.equal(h1s.length, 1, '品牌标题应为唯一 h1');
  assert.equal(h1s[0]?.text, '智能体团队看板', '品牌标题文案');
  const polls = dom.querySelectorAll('#pollState');
  assert.equal(polls.length, 1, '在线状态标志应恰出现一次');
  assert.equal(polls[0]?.getAttribute('class'), 'poll', '状态标志类名');
  assert.equal(polls[0]?.getAttribute('title'), '连接中…', '状态标志初始态');
  assert.equal(polls[0]?.text, '●', '状态指示符');
});

test('需求浏览：首启空态统计', async () => {
  // 首启口径：卷内无任何条目 → 列表为空，界面五档统计应全为 0——这是用户首见状态，
  // 空态本身就是要锁定的行为（统计口径与界面同源，仍走 laneCounts）。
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
  assert.deepEqual(chips.filter((c) => c.active).map((c) => c.key), ['submitted'], '当前档选中态应随 reqFilter');
});

test('创建需求', async (t) => {
  // 人工网页入口创建（状态铁律：网页是人工入口）——POST /api/new 与前端 items.mjs 同一打点。
  // 四层断言：接口 201 + 初始 submitted；落盘（条目目录 + 状态文件）；列表与五档统计联动；
  // 清理后回到空态。git 留痕经 liteGit 门面：内存默认空回包→非仓库→留痕跳过（不阻断创建）。
  const created = await createRequirement({ type: 'req', title: 'e2e 创建需求', description: '创建需求用例' });
  assert.equal(created.status, 201, '创建应答 201');
  const item = created.json;
  assert.match(item.id, /^REQ-\d{8}-\d{3}$/, '单号应为 REQ-日期-序号形态');
  assert.equal(item.type, 'requirement', '类型应为需求');
  assert.equal(item.title, 'e2e 创建需求', '标题应回显');
  assert.equal(item.status, 'submitted', '初始状态应为待人工接受');
  assert.ok(item.gitCommit && typeof item.gitCommit.status === 'string', '回包应带创建留痕字段');
  assert.ok(liteGit.runs().length >= 1, '创建留痕应经 lite-git 门面探询 git（真实 git 零执行）');
  // 落盘一致：条目目录与状态文件都落在内存卷
  const dir = path.join(process.env.ATB_DIR, 'data', 'requirements', item.id);
  let dirExists = false;
  try { liteFs.statSync(dir); dirExists = true; } catch {}
  assert.ok(dirExists, '条目目录应已落盘');
  const st = JSON.parse(liteFs.readFileSync(path.join(process.env.ATB_DIR, 'runtime', 'status', `${item.id}.json`), 'utf8'));
  assert.equal(st.status, 'submitted', '状态文件应为 submitted');
  assert.equal(st.title, 'e2e 创建需求', '状态文件应带标题');
  // 列表联动：页签取数可见新需求，五档统计 submitted=1 其余 0（前置用例均已清理）
  const board = await visitRequirmentTab();
  const hit = board.json.items.find((it) => it.id === item.id);
  assert.ok(hit, '新需求应出现在列表');
  assert.equal(hit.status, 'submitted', '列表状态应为 submitted');
  const chips = laneCounts({ state: { reqFilter: 'submitted' } }, board.json.items);
  assert.deepEqual(
    chips.map(({ key, count }) => [key, count]),
    [['submitted', 1], ['accepted', 0], ['planned', 0], ['developing', 0], ['confirming', 0], ['done', 0]],
    '创建后五档统计应为 submitted=1 其余 0',
  );
  t.after(async () => {
    liteFs.rmSync(dir, { recursive: true, force: true });
    liteFs.rmSync(path.join(process.env.ATB_DIR, 'runtime', 'status', `${item.id}.json`), { force: true });
    const after = await visitRequirmentTab();
    assert.deepEqual(after.json.items, [], '清理后列表应回到空态');
  });
});
