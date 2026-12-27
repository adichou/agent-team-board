// REQ-20261107-003 界面演示内嵌路由 HTTP 面用例：demo-embed 端点合同（守卫链、错误双形态、
// CSP 沙箱头、滚动条主题注入）与 ui-demo 判定的路由可观测面。经 lite-board 真实服务回环验证
//（fixture.environment.http.request 打真挂载点 server.mjs），不再直驱路由函数内部接口。
// 注册表路径逐请求读取（f_REGISTRY_PATH）：形态切换经 process.env.ATB_REGISTRY 进程内切换、
// HOME 回退经 lite-os homedir 覆盖；夹具全部落内存卷，?project 指向假根。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test, after } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteOs from 'litenvi-node/lite-os.mjs';
import { i_openBoard, i_BOARD_ROOT } from '../../lib/lite-board.mjs';

const f_DEMO_BODY = '<!doctype html><html><body><h1>界面演示正文</h1></body></html>';
const f_ITEM = 'REQ-20261107-003';
const f_URL = `/api/item/${f_ITEM}/demo-embed/ui-demo.html`;
const f_THEME_MARKER = '<style data-atb-demo-theme>';

const f_originalRegistry = process.env.ATB_REGISTRY;
after(() => {
  if (f_originalRegistry === undefined) delete process.env.ATB_REGISTRY; else process.env.ATB_REGISTRY = f_originalRegistry;
});

// 注册表形态切换（逐请求读取；finally 清理本例输入，文件结束后恢复宿主原值）
function f_setRegistry(content, file = '/mock/registry.json') {
  liteFs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
  process.env.ATB_REGISTRY = file;
}
function f_clearRegistry() { delete process.env.ATB_REGISTRY; }

// 条目夹具：条目目录 + 状态文件（对齐账本条目形态），可选演示文件
function f_seedItem(seed, { id = f_ITEM, type = 'requirements', demo = true, content = f_DEMO_BODY } = {}) {
  const dir = `${i_BOARD_ROOT}/data/${type}/${id}`;
  seed.mkdirSync(dir);
  seed.writeFileSync(`${dir}/README.md`, `# ${id} 条目\n`);
  seed.writeFileSync(`${i_BOARD_ROOT}/runtime/status/${id}.json`, JSON.stringify({
    id, type: type === 'bugs' ? 'bug' : 'requirement', title: id, status: 'planned',
    parent: null, owner: null, createdAt: '2026-10-01T08:00:00.000Z', updatedAt: '2026-10-01T08:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [], docs: {},
  }));
  if (demo) seed.writeFileSync(`${dir}/ui-demo.html`, content);
}

// HTTP 请求面：默认 fetch 预检形态（Accept */*）；accept: null 表示不带 Accept 头
async function f_get(f, pathname, { accept = '*/*', method = 'GET', headers, ...rest } = {}) {
  // project 须区分「未提供」（缺参守卫用例）与显式传入——解构默认值会吞掉显式 undefined
  const project = 'project' in rest ? rest.project : '/mock/project';
  const h = { ...(headers || {}) };
  if (accept !== null) h.accept = accept;
  const query = project !== undefined && project !== null ? `?project=${encodeURIComponent(project)}` : '';
  return f.environment.http.request(method, `${pathname}${query}`, undefined, h);
}

// 注入契约的统一核验：移除注入的主题样式块后正文应精确还原为文件原文（纯增量插入，
// 不改动原文字节）；注入块至多一个。中间注入会打断原文连续性，不能用 includes(全文) 断言。
const f_stripThemeStyle = (s) => s.replace(/<style data-atb-demo-theme>[\s\S]*?<\/style>/, '').replace(/<script data-atb-demo-mark>[\s\S]*?<\/script>/, '');
const f_assertInjectsInto = (body, original, message) => {
  assert.equal((body.match(/<style data-atb-demo-theme>/g) || []).length, 1, `${message}：注入块应恰一个`);
  assert.equal(f_stripThemeStyle(body), original, `${message}：移除注入块后应精确还原原文`);
};

// ---------- 路由合同 ----------
/** 场景：路由匹配与放行——未匹配路径与非 GET 放行既有 handleApi（未知接口 JSON 404 契约），
 * demo-embed 命中则回 HTML 演示（对照）。
 * 输入：【接口】未匹配路径、demo-embed 子目录形态、demo-embed 路径上的 POST；对照为命中的 GET。
 * 预期：未匹配 / 子目录 / 非 GET 都放行既有 handleApi（未知接口 JSON 404）；命中的 GET 回 HTML
 * 演示。
 * 单号：REQ-20261107-003。 */
test('demo-embed 路由匹配与放行', async function test_demo_embed_路由匹配与放行(t) {
  // 输入：未匹配路径 / demo-embed 子目录形态 / demo-embed 路径上的 POST；对照为命中的 GET
  const f = await i_openBoard(t, { seed: (seed) => f_seedItem(seed) });
  // 预期 1：未匹配路径放行既有 handleApi（未知接口 JSON 404），不回演示 HTML
  const miss = await f_get(f, `/api/item/${f_ITEM}/not-a-route/README.md`);
  assert.equal(miss.status, 404, '未匹配路径应放行既有接口契约');
  assert.match(String(miss.json?.error || miss.text), /未知接口/, '放行后应落未知接口 JSON 契约');
  // 预期 2：demo-embed 子目录形态不匹配严格正则，同样放行
  const sub = await f_get(f, `/api/item/${f_ITEM}/demo-embed/sub/a.html`);
  assert.equal(sub.status, 404, '子目录形态应放行');
  assert.match(String(sub.json?.error || sub.text), /未知接口/, '子目录形态应落未知接口契约');
  // 预期 3：非 GET 放行（未知接口 JSON 契约不变）
  const post = await f_get(f, f_URL, { method: 'POST' });
  assert.equal(post.status, 404, '非 GET 应放行');
  assert.match(String(post.json?.error || post.text), /未知接口/, '非 GET 应落未知接口契约');
  // 预期 4：对照——命中路由的 GET 回演示 HTML（非 JSON 未知接口）
  const hit = await f_get(f, f_URL);
  assert.equal(hit.status, 200, '命中的 GET 应回演示');
  assert.match(hit.headers['content-type'] || '', /text\/html/, '命中路由应按 HTML 回包');
});

/** 场景：项目解析守卫——缺 project / 未注册项目 / 注册表不可读 / 注册表缺 projects 数组 /
 * 项目无看板数据，全部 JSON 400。
 * 输入：【接口】依次请求缺 project、未注册项目、注册表不可读、注册表缺 projects 数组、项目无
 * 看板数据五种形态。
 * 预期：五种形态全部 JSON 400 并带可理解错误。
 * 单号：REQ-20261107-003。 */
test('demo-embed 项目解析守卫', async function test_demo_embed_项目解析守卫(t) {
  // 输入：注册表与数据目录各形态（缺参 / 未注册 / 注册表不可读 / 缺 projects 数组 / 无看板数据）
  const f = await i_openBoard(t, { seed: (seed) => f_seedItem(seed) });
  // 本例多次改写 ATB_REGISTRY：开头存原值，用例收尾等价还原（finally 的删除只清本例输入，不还原宿主值）
  const savedRegistry = process.env.ATB_REGISTRY;
  t.after(() => {
    if (savedRegistry === undefined) delete process.env.ATB_REGISTRY; else process.env.ATB_REGISTRY = savedRegistry;
  });
  try {
    // 预期 1：缺 project 参数 400
    const missing = await f_get(f, f_URL, { project: undefined });
    assert.equal(missing.status, 400, '缺 project 应 400');
    assert.match(missing.json.error, /project/, '缺参错误应指明参数');
    // 预期 2：未注册项目 400（默认注册表仅登记假根）
    const unregistered = await f_get(f, f_URL, { project: '/no/such/root' });
    assert.equal(unregistered.status, 400, '未注册项目应 400');
    assert.match(unregistered.json.error, /未注册/, '未注册错误应可理解');
    // 预期 3：注册表不可读 400
    f_setRegistry('{broken', '/mock/registry-broken.json');
    const brokenRes = await f_get(f, f_URL);
    assert.equal(brokenRes.status, 400, '注册表不可读应 400');
    assert.match(brokenRes.json.error, /注册表不可读/, '注册表错误应可理解');
    // 预期 4：注册表缺 projects 数组按未注册拒绝
    f_setRegistry({ version: 1 });
    const noProjects = await f_get(f, f_URL);
    assert.equal(noProjects.status, 400, '缺 projects 数组应按未注册拒绝');
    assert.match(noProjects.json.error, /未注册/, '缺 projects 数组错误应可理解');
    // 预期 5：项目无看板数据（未初始化）400——自定义注册表登记无板骨架的第二项目（根存在）
    liteFs.mkdirSync('/mock/noboard', { recursive: true });
    f_setRegistry({ projects: ['/mock/project', '/mock/noboard'], removed: [] });
    const noBoard = await f_get(f, f_URL, { project: '/mock/noboard' });
    assert.equal(noBoard.status, 400, '无看板数据应 400');
    assert.match(noBoard.json.error, /agent-team-board\/data/, '未初始化错误应指明数据目录');
  } finally {
    f_clearRegistry();
  }
});

/** 场景：未设 ATB_REGISTRY 时按 HOME 下默认注册表路径解析（REGISTRY_PATH 回退分支）。
 * 输入：【数据】未设 ATB_REGISTRY，HOME 指向播种的内存主目录注册表（含已注册项目）。
 * 预期：默认注册表路径命中已注册项目，演示文件正常回包并注入主题样式。
 * 单号：REQ-20261107-003。 */
test('demo-embed 默认注册表路径回退', async function test_demo_embed_默认注册表路径回退(t) {
  // 输入：未设 ATB_REGISTRY，lite-os homedir 覆盖指向播种的内存主目录注册表
  const f = await i_openBoard(t, { seed: (seed) => f_seedItem(seed) });
  const fakeHome = '/mock/home';
  liteFs.mkdirSync(path.join(fakeHome, '.agent-team-board'), { recursive: true });
  liteFs.writeFileSync(path.join(fakeHome, '.agent-team-board', 'projects.json'),
    JSON.stringify({ projects: ['/mock/project'], removed: [] }));
  const savedHome = process.env.HOME;
  delete process.env.ATB_REGISTRY;
  delete process.env.HOME;
  liteOs.t_mock({ homedir: fakeHome });
  try {
    // 预期 1：默认注册表路径命中已注册项目，演示文件正常回包
    const r = await f_get(f, f_URL);
    assert.equal(r.status, 200, '默认注册表路径应命中已注册项目');
    assert.match(r.text, /data-atb-demo-theme/, '回包应注入滚动条主题样式');
    f_assertInjectsInto(r.text, f_DEMO_BODY, '默认注册表路径回包');
  } finally {
    if (savedHome !== undefined) process.env.HOME = savedHome;
    liteOs.t_unmock();
    f_clearRegistry();
  }
});

/** 场景：演示文件守卫链——条目缺失 / 文件名白名单 / 文件缺失 / 越出条目目录 / 指向条目目录
 * 自身的符号链接 / 同名目录 / 超上限，fetch 预检形态全部 JSON 错误；错误码与文案对齐既有
 * /demo/ 端点口径；Bug 条目同规则。
 * 输入：【接口】条目目录内演示文件各形态（条目缺失 / 非法名 / 缺失 / 越界符号链接 / 自指链接 /
 * 同名目录 / 超限）与 Bug 条目演示。
 * 预期：各形态按既有 /demo/ 口径返回对应 JSON 错误码与文案；Bug 条目同规则可内嵌。
 * 单号：REQ-20261107-003。 */
test('demo-embed 演示文件守卫链（JSON 形态）', async function test_demo_embed_演示文件守卫链_JSON_形态(t) {
  // 输入：条目目录内演示文件各形态（非法名 / 缺失 / 越界符号链接 / 自指链接 / 同名目录 / 超限）与 Bug 条目
  const f = await i_openBoard(t, { seed: (seed) => f_seedItem(seed) });
  try {
    const itemDir = `${i_BOARD_ROOT}/data/requirements/${f_ITEM}`;
    // 预期 1：条目不存在 404
    const gone = await f_get(f, '/api/item/REQ-20990101-999/demo-embed/ui-demo.html');
    assert.equal(gone.status, 404, '条目不存在应 404');
    assert.match(gone.json.error, /不存在（或已删除）/, '条目缺失文案应对齐既有口径');
    // 预期 2：文件名白名单（前导点 / 非 html 后缀）400
    for (const name of ['..hidden.html', 'demo.txt']) {
      const bad = await f_get(f, `/api/item/${f_ITEM}/demo-embed/${name}`);
      assert.equal(bad.status, 400, `${name} 应 400`);
      assert.match(bad.json.error, /演示路径非法/, '文件名白名单文案应对齐既有口径');
    }
    // 预期 3：演示文件缺失 404
    const missing = await f_get(f, `/api/item/${f_ITEM}/demo-embed/missing-demo.html`);
    assert.equal(missing.status, 404, '文件缺失应 404');
    assert.match(missing.json.error, /演示文件不存在/, '文件缺失文案应对齐既有口径');
    // 预期 4：realpath 越出条目目录 400（符号链接指向条目外）
    const outside = path.join(path.dirname(itemDir), 'outside.html');
    liteFs.writeFileSync(outside, '<h1>越权内容</h1>');
    liteFs.symlinkSync(outside, path.join(itemDir, 'escape.html'));
    const escape = await f_get(f, `/api/item/${f_ITEM}/demo-embed/escape.html`);
    assert.equal(escape.status, 400, '越出条目目录应 400');
    assert.match(escape.json.error, /越出条目目录/, '越界文案应对齐既有口径');
    // 预期 5：符号链接指向条目目录自身（real === realDir，不判越界）→ 落非普通文件 400
    liteFs.symlinkSync(itemDir, path.join(itemDir, 'self.html'));
    const self = await f_get(f, `/api/item/${f_ITEM}/demo-embed/self.html`);
    assert.equal(self.status, 400, '指向条目目录自身的链接应按非普通文件 400');
    assert.match(self.json.error, /不是可打开的演示文件/, '目录形态文案应对齐既有口径');
    liteFs.rmSync(path.join(itemDir, 'self.html'));
    // 预期 6：同名目录（非普通文件）400
    liteFs.rmSync(path.join(itemDir, 'ui-demo.html'));
    liteFs.mkdirSync(path.join(itemDir, 'ui-demo.html'));
    const dir = await f_get(f, f_URL);
    assert.equal(dir.status, 400, '同名目录应 400');
    assert.match(dir.json.error, /不是可打开的演示文件/, '非文件文案应对齐既有口径');
    liteFs.rmSync(path.join(itemDir, 'ui-demo.html'), { recursive: true, force: true });
    // 预期 7：超过 2MB 上限 400
    liteFs.writeFileSync(path.join(itemDir, 'ui-demo.html'), `x${'a'.repeat(2 * 1024 * 1024)}`);
    const big = await f_get(f, f_URL);
    assert.equal(big.status, 400, '超上限应 400');
    assert.match(big.json.error, /超过 2MB 上限/, '超限文案应对齐既有口径');
    // 预期 8：Bug 条目同规则（独立 Bug 目录）
    const bugDir = `${i_BOARD_ROOT}/data/bugs/BUG-20261107-003`;
    liteFs.mkdirSync(bugDir, { recursive: true });
    liteFs.writeFileSync(path.join(bugDir, 'ui-demo.html'), f_DEMO_BODY);
    const bug = await f_get(f, '/api/item/BUG-20261107-003/demo-embed/ui-demo.html');
    assert.equal(bug.status, 200, 'Bug 条目演示应可内嵌');
  } finally {
    f_clearRegistry();
  }
});

/** 场景：成功响应与安全头——200、CSP 沙箱（frame-ancestors 放行同源）、nosniff、no-store、
 * Content-Length 与正文一致；iframe 导航形态（Accept 含 text/html）成功同响应。
 * 输入：【接口】演示文件存在的条目，分别以 fetch 预检与 iframe 导航两种 Accept 形态请求。
 * 预期：200 + 演示正文（含注入主题样式、原文完整）、沙箱 CSP（frame-ancestors 同源）、nosniff、
 * no-store、Content-Length 一致；两形态同响应。
 * 单号：REQ-20261107-003。 */
test('demo-embed 成功响应与安全头', async function test_demo_embed_成功响应与安全头(t) {
  // 输入：演示文件存在的条目，分别以 fetch 预检与 iframe 导航两种 Accept 形态请求
  const f = await i_openBoard(t, { seed: (seed) => f_seedItem(seed) });
  for (const accept of ['*/*', 'text/html,application/xhtml+xml']) {
    const r = await f_get(f, f_URL, { accept });
    // 预期 1：200 + 演示正文（含注入的主题样式，原文完整保留）
    assert.equal(r.status, 200, '演示文件存在应 200');
    assert.match(r.text, /data-atb-demo-theme/, '正文应含注入的滚动条主题样式');
    f_assertInjectsInto(r.text, f_DEMO_BODY, '成功回包');
    assert.equal(Number(r.headers['content-length']), Buffer.byteLength(r.text), '长度应与实际正文一致');
    // 预期 2：沙箱 CSP（frame-ancestors 放行同源，其余与既有 /demo/ 收敛口径一致）
    const csp = String(r.headers['content-security-policy']);
    assert.match(csp, /default-src 'none'/, 'CSP 应收敛默认源');
    assert.match(csp, /script-src 'unsafe-inline'/, 'CSP 应放行内联脚本（单文件演示约定）');
    assert.match(csp, /frame-ancestors 'self'/, 'CSP 应放行看板同源内嵌');
    assert.doesNotMatch(csp, /frame-ancestors 'none'/, 'CSP 不得再禁内嵌');
    // 预期 3：nosniff + no-store + 类型与长度
    assert.equal(r.headers['x-content-type-options'], 'nosniff', '应带 nosniff');
    assert.equal(r.headers['cache-control'], 'no-store', '应禁缓存（文件增删后刷新即生效）');
    assert.equal(r.headers['content-type'], 'text/html; charset=utf-8', '应按 HTML 回包');
  }
});

/** 场景：错误响应双形态——iframe 直接导航（Accept 含 text/html）给人读 HTML 错误页，
 * fetch 预检形态给 JSON {error}；两形态状态码一致；无 Accept 头按 JSON 形态。
 * 输入：【接口】条目缺失 + 文件缺失两种错误，各以两种 Accept 形态请求；另有无 Accept 头请求。
 * 预期：HTML 形态给人读错误页（收敛 CSP、nosniff、页内含原因、无脚本）；JSON 形态给 {error}；
 * 两形态状态码一致；无 Accept 头按 JSON 形态。
 * 单号：REQ-20261107-003。 */
test('demo-embed 错误响应双形态', async function test_demo_embed_错误响应双形态(t) {
  const f = await i_openBoard(t, { seed: (seed) => f_seedItem(seed) });
  try {
    // 输入：条目缺失 + 文件缺失两种错误，分别以两种 Accept 形态请求
    for (const pathname of ['/api/item/REQ-20990101-999/demo-embed/ui-demo.html', `/api/item/${f_ITEM}/demo-embed/gone.html`]) {
      const asJson = await f_get(f, pathname);
      const asHtml = await f_get(f, pathname, { accept: 'text/html,application/xhtml+xml' });
      // 预期 1：状态码一致；JSON 形态带 error 文案
      assert.equal(asJson.status, asHtml.status, '两形态状态码应一致');
      assert.match(String(asJson.json.error), /不存在|未找到/, 'JSON 形态应带可理解原因');
      // 预期 2：HTML 形态为人读错误页（收敛 CSP、nosniff、页内含原因）
      assert.equal(asHtml.headers['content-type'], 'text/html; charset=utf-8', 'HTML 形态应为人读页');
      assert.match(String(asHtml.headers['content-security-policy']), /default-src 'none'/, '错误页 CSP 应收敛');
      assert.equal(asHtml.headers['x-content-type-options'], 'nosniff', '错误页应带 nosniff');
      assert.match(asHtml.text, /交互演示打开失败/, '错误页应含标题');
      assert.match(asHtml.text, /不存在|未找到/, '错误页应含原因');
      assert.doesNotMatch(asHtml.text, /<script/, '错误页不得含可执行脚本');
    }
    // 预期 3：无 Accept 头按 fetch 预检 JSON 形态回包
    const noAccept = await f_get(f, '/api/item/REQ-20990101-999/demo-embed/ui-demo.html', { accept: null });
    assert.equal(noAccept.status, 404, '无 Accept 头仍应命中守卫链');
    assert.match(String(noAccept.json.error), /不存在|未找到/, '无 Accept 头应给 JSON 原因');
  } finally {
    f_clearRegistry();
  }
});

// ---------- 回包滚动条主题注入 ----------
/** 场景：回包滚动条主题注入（对齐站点 style.css 滚动条主题，BUG-20260903-003 同款色值）——
 * webkit 自定义通道为主通道（sandbox iframe 中标准 scrollbar-color 渲染被 Chromium 强制
 * 浅色白轨道且禁用 webkit 兜底，标准属性须收敛进 @supports 包裹给 Firefox 等引擎）；
 * 深浅色随系统与演示页 data-theme 开关切换；显式 head 注入 `<head>` 开标签后；隐式 head
 * （无 head 标签）注入 `<html>` 开标签后；`<header>` 等相似标签不误配；无 html/head 结构
 * 的片段不注入原样回包；注入后 Content-Length 与实际正文一致；注入块纯 ASCII。
 * 输入：【数据】条目目录内四种演示文档形态（显式 head / 隐式 head 直挂 html / 含 <header> 相似
 * 标签 / 无 html-head 片段）。
 * 预期：注入落点正确（显式 head 紧随其后 / 隐式 head 紧随 html / 不误配 header / 片段不注入）；
 * webkit 主通道在顶层、标准属性收敛进 @supports 包裹，深浅色随系统与演示页开关切换；长度与
 * 正文一致。
 * 单号：REQ-20261107-003。 */
test('demo-embed 回包注入滚动条主题样式', async function test_demo_embed_回包注入滚动条主题样式(t) {
  // 输入：条目目录内四种演示文档形态（显式 head / 隐式 head 直挂 html / 含 <header> 相似标签 / 无 html-head 片段）
  const f = await i_openBoard(t, { seed: (seed) => f_seedItem(seed, { demo: false }) });
  const itemDir = `${i_BOARD_ROOT}/data/requirements/${f_ITEM}`;
  try {
    // 预期 1：显式 head 形态——注入紧随 `<head>` 开标签之后，演示页自身样式仍可覆盖注入默认值
    const explicit = '<!doctype html><html><head><meta charset="utf-8"><title>t</title><style>body{color:#333}</style></head><body><h1>演示</h1></body></html>';
    liteFs.writeFileSync(path.join(itemDir, 'ui-demo.html'), explicit);
    let r = await f_get(f, f_URL);
    let body = r.text;
    assert.equal(r.status, 200, '显式 head 演示应 200');
    assert.ok(body.startsWith('<!doctype html><html><head>' + f_THEME_MARKER), '注入块应紧随 <head> 开标签后');
    f_assertInjectsInto(body, explicit, '显式 head 回包');
    // 关键回归点（滚动条白条修复）：sandbox（opaque origin）iframe 的标准 scrollbar-color
    // 渲染路径被 Chromium 强制为浅色白轨道且色值失效；而标准属性存在又会按规范禁用
    // ::-webkit-* 自定义兜底——因此标准属性必须收敛进 @supports not selector() 包裹，
    // 顶层只保留 webkit 通道（Chrome/Edge/Safari 主通道）。
    assert.match(body, /@supports not selector\(::-webkit-scrollbar\)\{html\{scrollbar-width:thin;scrollbar-color:var\(--atb-sb\) transparent\}\}/, '标准属性应收敛在无 webkit 通道引擎专用包裹内');
    assert.equal((body.match(/scrollbar-color/g) || []).length, 1, '标准 scrollbar-color 仅允许出现在包裹内一次');
    assert.match(body, /::-webkit-scrollbar\{width:8px;height:8px\}/, 'webkit 自定义通道应为主通道');
    assert.match(body, /--atb-sb:rgba\(102,116,140,\.35\)/, '浅色 thumb 应对齐站点浅色主题变量值');
    assert.match(body, /--atb-sb:rgba\(139,152,173,\.30\)/, '深色 thumb 应对齐站点深色主题变量值');
    assert.match(body, /prefers-color-scheme: dark/, '注入样式应随系统深色切换');
    assert.match(body, /:root\[data-theme="dark"\]/, '注入样式应支持演示页深色开关');
    assert.equal(Number(r.headers['content-length']), Buffer.byteLength(body), '注入后长度应与正文一致');

    // 预期 2：隐式 head 形态（无 head 标签，meta/title/style 直挂 html）——注入紧随 `<html …>` 开标签后
    const implicit = '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>x</title><style>*{box-sizing:border-box}</style><body><p>演示</p>';
    liteFs.writeFileSync(path.join(itemDir, 'ui-demo.html'), implicit);
    r = await f_get(f, f_URL, { accept: 'text/html,application/xhtml+xml' });
    body = r.text;
    assert.equal(r.status, 200, '隐式 head 演示应 200');
    assert.ok(body.startsWith('<!doctype html><html lang="zh-CN">' + f_THEME_MARKER), '注入块应紧随 <html> 开标签后（隐式 head 回退）');
    f_assertInjectsInto(body, implicit, '隐式 head 回包');
    assert.ok(body.indexOf('<meta charset="utf-8"') > body.indexOf(f_THEME_MARKER), 'charset meta 仍在注入块之后可被解析');

    // 预期 3：`<header>` 不被 `<head` 前缀误配——无 head 标签但有 `<header>` 时仍走 `<html>` 回退
    const withHeader = '<!doctype html><html><header class="top">顶栏</header><body><p>演示</p></body></html>';
    liteFs.writeFileSync(path.join(itemDir, 'ui-demo.html'), withHeader);
    r = await f_get(f, f_URL);
    body = r.text;
    assert.ok(body.startsWith('<!doctype html><html>' + f_THEME_MARKER), '注入应紧随 <html> 而非插进 <header> 内');
    f_assertInjectsInto(body, withHeader, '<header> 共存回包');

    // 预期 4：无 html/head 结构的片段文档不注入，正文原样（不猜锚点、不破坏原文件）
    const fragment = '<div class="demo">片段演示</div>';
    liteFs.writeFileSync(path.join(itemDir, 'ui-demo.html'), fragment);
    r = await f_get(f, f_URL);
    body = r.text;
    assert.equal(r.status, 200, '片段演示应 200');
    assert.doesNotMatch(body, /data-atb-demo-theme/, '片段文档不应注入');
    assert.equal(body, fragment, '片段正文应原样回包');
  } finally {
    f_clearRegistry();
  }
});

// ---------- ui-demo 判定（路由可观测面） ----------
/** 场景：ui-demo.html 存在性判定经路由观测——演示文件存在 200；条目目录缺失 404；
 * 同名目录 400；仅其他 .md 文档（无演示文件）404 演示文件不存在。
 * 输入：【数据】条目目录多种形态（缺目录 / 有演示 / 同名目录 / 仅其他文档）。
 * 预期：缺目录 404；有演示 200；同名目录 400；仅其他文档 404 演示文件不存在。
 * 单号：REQ-20261107-003。 */
test('ui-demo 判定的路由观测面', async function test_ui_demo_判定的路由观测面(t) {
  // 输入：条目目录多种形态（缺目录 / 有演示 / 同名目录 / 仅其他文档）
  const f = await i_openBoard(t, { seed: (seed) => f_seedItem(seed) });
  const itemDir = `${i_BOARD_ROOT}/data/requirements/${f_ITEM}`;
  const otherDir = `${i_BOARD_ROOT}/data/requirements/REQ-20261107-004`;
  try {
    // 预期 1：条目目录缺失 → 路由 404（判定 false 的观测面）
    const other = await f_get(f, `/api/item/REQ-20261107-004/demo-embed/ui-demo.html`);
    assert.equal(other.status, 404, '条目目录缺失应 404');
    // 预期 2：演示文件存在 → 200（判定 true 的观测面）
    const present = await f_get(f, f_URL);
    assert.equal(present.status, 200, '演示文件存在应 200');
    // 预期 3：同名目录（非普通文件）→ 400
    liteFs.rmSync(path.join(itemDir, 'ui-demo.html'));
    liteFs.mkdirSync(path.join(itemDir, 'ui-demo.html'));
    const dirShaped = await f_get(f, f_URL);
    assert.equal(dirShaped.status, 400, '同名目录应 400');
    // 预期 4：其他 .md 文档不影响判定（无演示文件）→ 404 演示文件不存在
    liteFs.rmSync(path.join(itemDir, 'ui-demo.html'), { recursive: true, force: true });
    liteFs.writeFileSync(path.join(itemDir, 'README.md'), '# 条目\n');
    const readmeOnly = await f_get(f, f_URL);
    assert.equal(readmeOnly.status, 404, '其他文档不构成演示');
    assert.match(readmeOnly.json.error, /演示文件不存在/, '缺失文案应对齐守卫链口径');
  } finally {
    f_clearRegistry();
  }
});
