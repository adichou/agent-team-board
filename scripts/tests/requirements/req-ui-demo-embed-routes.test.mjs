// REQ-20261107-003 界面演示内嵌路由服务端单测：demo-embed 端点合同（守卫链、错误双形态、
// CSP 沙箱头）与 ui-demo 文件判定。
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const uiDemo = await import('../../../scripts/lib/item-ui-demo.mjs');
const demoEmbedRoutes = await import('../../../scripts/lib/demo-embed-routes.mjs');

// ---------- 夹具：真实临时项目根（agent-team-board/data/requirements/REQ-…/） ----------
function makeProject({ withData = true } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'atb-demo-embed-'));
  const board = path.join(root, 'agent-team-board');
  if (withData) mkdirSync(path.join(board, 'data', 'requirements', 'REQ-20261107-003'), { recursive: true });
  const registry = path.join(root, 'registry.json');
  writeFileSync(registry, JSON.stringify({ projects: [root], removed: [] }));
  return {
    root, registry,
    itemDir: path.join(board, 'data', 'requirements', 'REQ-20261107-003'),
    otherItemDir: path.join(board, 'data', 'requirements', 'REQ-20261107-004'),
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  };
}

function f_stubRes() {
  const res = { code: 0, body: null, headers: null, ended: false };
  res.writeHead = (code, headers) => { res.code = code; res.headers = headers; };
  // JSON 回包（Content-Type application/json）解析为对象供断言取 error 文案；其余保留原文。
  // demo-embed 的 JSON 契约恒为完整 {error} 对象，畸形 JSON 属套件缺陷，直接抛红不静默。
  res.end = (text) => {
    res.body = text;
    res.ended = true;
    const contentType = String((res.headers && res.headers['Content-Type']) || '');
    if (typeof text === 'string' && /application\/json/i.test(contentType) && text.startsWith('{')) {
      res.body = JSON.parse(text);
    }
  };
  return res;
}

// fetch 预检形态（Accept */*）与 iframe 直接导航形态（Accept 含 text/html）双入口驱动。
function f_get(pathname, { project, accept = '*/*', method = 'GET' } = {}) {
  const params = new URLSearchParams();
  if (project !== undefined) params.set('project', project);
  const res = f_stubRes();
  const req = { method, headers: { accept } };
  const u = new URL(`http://x${pathname}?${params}`);
  const handled = demoEmbedRoutes.handleDemoEmbedApiRoutes(req, res, u, pathname);
  return { ...res, handled };
}

const DEMO_BODY = '<!doctype html><html><body><h1>界面演示正文</h1></body></html>';

// 注入契约的统一核验：移除注入的主题样式块后正文应精确还原为文件原文（纯增量插入，
// 不改动原文字节）；注入块至多一个。中间注入会打断原文连续性，不能用 includes(全文) 断言。
const stripThemeStyle = (s) => s.replace(/<style data-atb-demo-theme>[\s\S]*?<\/style>/, '');
const assertInjectsInto = (body, original, message) => {
  assert.equal((body.match(/<style data-atb-demo-theme>/g) || []).length, 1, `${message}：注入块应恰一个`);
  assert.equal(stripThemeStyle(body), original, `${message}：移除注入块后应精确还原原文`);
};

// ---------- 路由合同 ----------
/** 场景：路由匹配与放行——未匹配路径与非 GET 放行既有 handleApi（返回 false）。
 * 单号：REQ-20261107-003。 */
test('demo-embed 路由匹配与放行', () => {
  // 输入：未匹配路径 / demo-embed 路径上的 POST
  const p = makeProject();
  process.env.ATB_REGISTRY = p.registry;
  try {
    // 预期 1：未匹配路径返回 false（放行）
    assert.equal(f_get('/api/item/REQ-20261107-003/doc/README.md', { project: p.root }).handled, false, '未匹配路径应放行');
    // 预期 2：demo-embed 子目录形态不匹配严格正则，返回 false（落既有 404 契约）
    assert.equal(f_get('/api/item/REQ-20261107-003/demo-embed/sub/a.html', { project: p.root }).handled, false, '子目录形态应放行');
    // 预期 3：非 GET 放行（未知接口 JSON 契约不变）
    assert.equal(f_get('/api/item/REQ-20261107-003/demo-embed/ui-demo.html', { project: p.root, method: 'POST' }).handled, false, '非 GET 应放行');
  } finally {
    delete process.env.ATB_REGISTRY;
    p.cleanup();
  }
});

/** 场景：项目解析守卫——缺 project / 未注册项目 / 注册表不可读 / 注册表缺 projects 数组 /
 * 项目无看板数据，fetch 预检形态全部 JSON 400。
 * 单号：REQ-20261107-003。 */
test('demo-embed 项目解析守卫', () => {
  // 输入：注册表与数据目录各形态（缺参 / 未注册 / 注册表不可读 / 缺 projects 数组 / 无看板数据）
  const p = makeProject();
  const broken = makeProject({ withData: false });
  writeFileSync(broken.registry, '{broken');
  process.env.ATB_REGISTRY = p.registry;
  try {
    // 预期 1：缺 project 参数 400
    const missing = f_get('/api/item/REQ-20261107-003/demo-embed/ui-demo.html', {});
    assert.equal(missing.code, 400, '缺 project 应 400');
    assert.match(missing.body.error, /project/, '缺参错误应指明参数');
    // 预期 2：未注册项目 400
    const unregistered = f_get('/api/item/REQ-20261107-003/demo-embed/ui-demo.html', { project: '/no/such/root' });
    assert.equal(unregistered.code, 400, '未注册项目应 400');
    assert.match(unregistered.body.error, /未注册/, '未注册错误应可理解');
    // 预期 3：注册表不可读 400
    process.env.ATB_REGISTRY = broken.registry;
    const brokenRes = f_get('/api/item/REQ-20261107-003/demo-embed/ui-demo.html', { project: p.root });
    assert.equal(brokenRes.code, 400, '注册表不可读应 400');
    assert.match(brokenRes.body.error, /注册表不可读/, '注册表错误应可理解');
    // 预期 4：注册表缺 projects 数组按未注册拒绝
    process.env.ATB_REGISTRY = p.registry;
    writeFileSync(p.registry, JSON.stringify({ version: 1 }));
    const noProjects = f_get('/api/item/REQ-20261107-003/demo-embed/ui-demo.html', { project: p.root });
    assert.equal(noProjects.code, 400, '缺 projects 数组应按未注册拒绝');
    assert.match(noProjects.body.error, /未注册/, '缺 projects 数组错误应可理解');
    // 预期 5：项目无看板数据（未初始化）400——先注册进注册表再请求，落到数据目录守卫
    writeFileSync(p.registry, JSON.stringify({ projects: [p.root, broken.root], removed: [] }));
    const noBoard = f_get('/api/item/REQ-20261107-003/demo-embed/ui-demo.html', { project: broken.root });
    assert.equal(noBoard.code, 400, '无看板数据应 400');
    assert.match(noBoard.body.error, /agent-team-board\/data/, '未初始化错误应指明数据目录');
  } finally {
    delete process.env.ATB_REGISTRY;
    p.cleanup();
    broken.cleanup();
  }
});

/** 场景：未设 ATB_REGISTRY 时按 HOME 下默认注册表路径解析（REGISTRY_PATH 回退分支）。
 * 单号：REQ-20261107-003。 */
test('demo-embed 默认注册表路径回退', () => {
  // 输入：未设 ATB_REGISTRY，HOME 指向播种的临时主目录注册表
  const p = makeProject();
  writeFileSync(path.join(p.itemDir, 'ui-demo.html'), DEMO_BODY);
  const fakeHome = path.join(p.root, 'home');
  mkdirSync(path.join(fakeHome, '.agent-team-board'), { recursive: true });
  writeFileSync(path.join(fakeHome, '.agent-team-board', 'projects.json'), JSON.stringify({ projects: [p.root], removed: [] }));
  const savedRegistry = process.env.ATB_REGISTRY;
  const savedHome = process.env.HOME;
  delete process.env.ATB_REGISTRY;
  process.env.HOME = fakeHome;
  try {
    // 预期 1：默认注册表路径命中已注册项目，演示文件正常回包
    const r = f_get('/api/item/REQ-20261107-003/demo-embed/ui-demo.html', { project: p.root });
    assert.equal(r.code, 200, '默认注册表路径应命中已注册项目');
    assert.match(String(r.body), /data-atb-demo-theme/, '回包应注入滚动条主题样式');
    assertInjectsInto(String(r.body), DEMO_BODY, '默认注册表路径回包');
  } finally {
    if (savedRegistry === undefined) delete process.env.ATB_REGISTRY; else process.env.ATB_REGISTRY = savedRegistry;
    process.env.HOME = savedHome;
    p.cleanup();
  }
});

/** 场景：演示文件守卫链——条目缺失 / 文件名白名单 / 文件缺失 / 越出条目目录 / 指向条目目录
 * 自身的符号链接 / 同名目录 / 超上限，fetch 预检形态全部 JSON 错误；错误码与文案对齐既有
 * /demo/ 端点口径；Bug 条目同规则。
 * 单号：REQ-20261107-003。 */
test('demo-embed 演示文件守卫链（JSON 形态）', () => {
  // 输入：条目目录内演示文件各形态（非法名 / 缺失 / 越界符号链接 / 自指链接 / 同名目录 / 超限）与 Bug 条目
  const p = makeProject();
  process.env.ATB_REGISTRY = p.registry;
  try {
    writeFileSync(path.join(p.itemDir, 'ui-demo.html'), DEMO_BODY);
    const url = '/api/item/REQ-20261107-003/demo-embed/ui-demo.html';
    // 预期 1：条目不存在 404
    const gone = f_get('/api/item/REQ-20990101-999/demo-embed/ui-demo.html', { project: p.root });
    assert.equal(gone.code, 404, '条目不存在应 404');
    assert.match(gone.body.error, /不存在（或已删除）/, '条目缺失文案应对齐既有口径');
    // 预期 2：文件名白名单（前导点 / 非 html 后缀）400
    for (const name of ['..hidden.html', 'demo.txt']) {
      const bad = f_get(`/api/item/REQ-20261107-003/demo-embed/${name}`, { project: p.root });
      assert.equal(bad.code, 400, `${name} 应 400`);
      assert.match(bad.body.error, /演示路径非法/, '文件名白名单文案应对齐既有口径');
    }
    // 预期 3：演示文件缺失 404
    const missing = f_get('/api/item/REQ-20261107-003/demo-embed/missing-demo.html', { project: p.root });
    assert.equal(missing.code, 404, '文件缺失应 404');
    assert.match(missing.body.error, /演示文件不存在/, '文件缺失文案应对齐既有口径');
    // 预期 4：realpath 越出条目目录 400（符号链接指向条目外）
    const outside = path.join(path.dirname(p.itemDir), 'outside.html');
    writeFileSync(outside, '<h1>越权内容</h1>');
    symlinkSync(outside, path.join(p.itemDir, 'escape.html'));
    const escape = f_get('/api/item/REQ-20261107-003/demo-embed/escape.html', { project: p.root });
    assert.equal(escape.code, 400, '越出条目目录应 400');
    assert.match(escape.body.error, /越出条目目录/, '越界文案应对齐既有口径');
    // 预期 5：符号链接指向条目目录自身（real === realDir，不判越界）→ 落非普通文件 400
    symlinkSync(p.itemDir, path.join(p.itemDir, 'self.html'));
    const self = f_get('/api/item/REQ-20261107-003/demo-embed/self.html', { project: p.root });
    assert.equal(self.code, 400, '指向条目目录自身的链接应按非普通文件 400');
    assert.match(self.body.error, /不是可打开的演示文件/, '目录形态文案应对齐既有口径');
    rmSync(path.join(p.itemDir, 'self.html'));
    // 预期 6：同名目录（非普通文件）400
    rmSync(path.join(p.itemDir, 'ui-demo.html'));
    mkdirSync(path.join(p.itemDir, 'ui-demo.html'));
    const dir = f_get(url, { project: p.root });
    assert.equal(dir.code, 400, '同名目录应 400');
    assert.match(dir.body.error, /不是可打开的演示文件/, '非文件文案应对齐既有口径');
    rmSync(path.join(p.itemDir, 'ui-demo.html'), { recursive: true, force: true });
    // 预期 7：超过 2MB 上限 400
    writeFileSync(path.join(p.itemDir, 'ui-demo.html'), `x${'a'.repeat(2 * 1024 * 1024)}`);
    const big = f_get(url, { project: p.root });
    assert.equal(big.code, 400, '超上限应 400');
    assert.match(big.body.error, /超过 2MB 上限/, '超限文案应对齐既有口径');
    // 预期 8：Bug 条目同规则（独立 Bug 目录）
    const bugDir = path.join(p.root, 'agent-team-board', 'data', 'bugs', 'BUG-20261107-003');
    mkdirSync(bugDir, { recursive: true });
    writeFileSync(path.join(bugDir, 'ui-demo.html'), DEMO_BODY);
    const bug = f_get('/api/item/BUG-20261107-003/demo-embed/ui-demo.html', { project: p.root });
    assert.equal(bug.code, 200, 'Bug 条目演示应可内嵌');
  } finally {
    delete process.env.ATB_REGISTRY;
    p.cleanup();
  }
});

/** 场景：成功响应与安全头——200、CSP 沙箱（frame-ancestors 放行同源）、nosniff、no-store、
 * Content-Length 与正文一致；iframe 导航形态（Accept 含 text/html）成功同响应。
 * 单号：REQ-20261107-003。 */
test('demo-embed 成功响应与安全头', () => {
  // 输入：演示文件存在的条目，分别以 fetch 预检与 iframe 导航两种 Accept 形态请求
  const p = makeProject();
  process.env.ATB_REGISTRY = p.registry;
  try {
    writeFileSync(path.join(p.itemDir, 'ui-demo.html'), DEMO_BODY);
    for (const accept of ['*/*', 'text/html,application/xhtml+xml']) {
      const r = f_get('/api/item/REQ-20261107-003/demo-embed/ui-demo.html', { project: p.root, accept });
      // 预期 1：200 + 演示正文（含注入的主题样式，原文完整保留）
      assert.equal(r.code, 200, '演示文件存在应 200');
      assert.match(String(r.body), /data-atb-demo-theme/, '正文应含注入的滚动条主题样式');
      assertInjectsInto(String(r.body), DEMO_BODY, '成功回包');
      assert.equal(Number(r.headers['Content-Length']), Buffer.byteLength(String(r.body)), '长度应与实际正文一致');
      // 预期 2：沙箱 CSP（frame-ancestors 放行同源，其余与既有 /demo/ 收敛口径一致）
      const csp = String(r.headers['Content-Security-Policy']);
      assert.match(csp, /default-src 'none'/, 'CSP 应收敛默认源');
      assert.match(csp, /script-src 'unsafe-inline'/, 'CSP 应放行内联脚本（单文件演示约定）');
      assert.match(csp, /frame-ancestors 'self'/, 'CSP 应放行看板同源内嵌');
      assert.doesNotMatch(csp, /frame-ancestors 'none'/, 'CSP 不得再禁内嵌');
      // 预期 3：nosniff + no-store + 类型与长度
      assert.equal(r.headers['X-Content-Type-Options'], 'nosniff', '应带 nosniff');
      assert.equal(r.headers['Cache-Control'], 'no-store', '应禁缓存（文件增删后刷新即生效）');
      assert.equal(r.headers['Content-Type'], 'text/html; charset=utf-8', '应按 HTML 回包');
      assert.equal(r.handled, true, '应标记已处理');
    }
  } finally {
    delete process.env.ATB_REGISTRY;
    p.cleanup();
  }
});

/** 场景：错误响应双形态——iframe 直接导航（Accept 含 text/html）给人读 HTML 错误页，
 * fetch 预检形态给 JSON {error}；两形态状态码一致；无 Accept 头按 JSON 形态；
 * 查询对象抛出的非 Error 异常按合同 400。
 * 单号：REQ-20261107-003。 */
test('demo-embed 错误响应双形态', () => {
  const p = makeProject();
  process.env.ATB_REGISTRY = p.registry;
  try {
    // 输入：条目缺失 + 文件缺失两种错误，分别以两种 Accept 形态请求
    for (const pathname of ['/api/item/REQ-20990101-999/demo-embed/ui-demo.html', '/api/item/REQ-20261107-003/demo-embed/gone.html']) {
      const asJson = f_get(pathname, { project: p.root });
      const asHtml = f_get(pathname, { project: p.root, accept: 'text/html,application/xhtml+xml' });
      // 预期 1：状态码一致；JSON 形态带 error 文案
      assert.equal(asJson.code, asHtml.code, '两形态状态码应一致');
      assert.match(String(asJson.body.error), /不存在|未找到/, 'JSON 形态应带可理解原因');
      // 预期 2：HTML 形态为人读错误页（收敛 CSP、nosniff、页内含原因）
      assert.equal(asHtml.headers['Content-Type'], 'text/html; charset=utf-8', 'HTML 形态应为人读页');
      assert.match(String(asHtml.headers['Content-Security-Policy']), /default-src 'none'/, '错误页 CSP 应收敛');
      assert.equal(asHtml.headers['X-Content-Type-Options'], 'nosniff', '错误页应带 nosniff');
      assert.match(String(asHtml.body), /交互演示打开失败/, '错误页应含标题');
      assert.match(String(asHtml.body), /不存在|未找到/, '错误页应含原因');
      assert.doesNotMatch(String(asHtml.body), /<script/, '错误页不得含可执行脚本');
    }
    // 预期 3：无 Accept 头按 fetch 预检 JSON 形态回包
    const noAcceptRes = f_stubRes();
    const noAcceptHandled = demoEmbedRoutes.handleDemoEmbedApiRoutes(
      { method: 'GET', headers: {} }, noAcceptRes,
      new URL(`http://x/api/item/REQ-20990101-999/demo-embed/ui-demo.html?project=${encodeURIComponent(p.root)}`),
      '/api/item/REQ-20990101-999/demo-embed/ui-demo.html');
    assert.equal(noAcceptHandled, true, '无 Accept 头仍应命中路由');
    assert.equal(noAcceptRes.code, 404, '无 Accept 头仍应命中守卫链');
    assert.match(String(noAcceptRes.body.error), /不存在|未找到/, '无 Accept 头应给 JSON 原因');
    // 预期 4：查询对象抛出非 Error 异常按合同 400（字符串信息直出）
    const evilRes = f_stubRes();
    const evilUrl = { searchParams: { get: () => { throw '裸错误'; } } };
    const evilHandled = demoEmbedRoutes.handleDemoEmbedApiRoutes(
      { method: 'GET', headers: {} }, evilRes, evilUrl, '/api/item/REQ-20261107-003/demo-embed/ui-demo.html');
    assert.equal(evilHandled, true, '非 Error 异常也应拦截并按合同回包');
    assert.equal(evilRes.code, 400, '查询对象抛出的非 Error 也应按合同 400');
    assert.match(String(evilRes.body.error), /裸错误/, '非 Error 异常应转为字符串信息');
  } finally {
    delete process.env.ATB_REGISTRY;
    p.cleanup();
  }
});

// ---------- 回包滚动条主题注入 ----------
/** 场景：回包滚动条主题注入（对齐站点 style.css 滚动条主题，BUG-20260903-003 同款色值）——
 * webkit 自定义通道为主通道（sandbox iframe 中标准 scrollbar-color 渲染被 Chromium 强制
 * 浅色白轨道且禁用 webkit 兜底，标准属性须收敛进 @supports 包裹给 Firefox 等引擎）；
 * 深浅色随系统与演示页 data-theme 开关切换；显式 head 注入 `<head>` 开标签后；隐式 head
 * （无 head 标签）注入 `<html>` 开标签后；`<header>` 等相似标签不误配；无 html/head 结构
 * 的片段不注入原样回包；注入后 Content-Length 与实际正文一致；注入块纯 ASCII。
 * 单号：REQ-20261107-003。 */
test('demo-embed 回包注入滚动条主题样式', () => {
  // 输入：条目目录内四种演示文档形态（显式 head / 隐式 head 直挂 html / 含 <header> 相似标签 / 无 html-head 片段）
  const p = makeProject();
  process.env.ATB_REGISTRY = p.registry;
  const url = '/api/item/REQ-20261107-003/demo-embed/ui-demo.html';
  const themeMarker = '<style data-atb-demo-theme>';
  try {
    // 预期 1：显式 head 形态——注入紧随 `<head>` 开标签之后，演示页自身样式仍可覆盖注入默认值
    const explicit = '<!doctype html><html><head><meta charset="utf-8"><title>t</title><style>body{color:#333}</style></head><body><h1>演示</h1></body></html>';
    writeFileSync(path.join(p.itemDir, 'ui-demo.html'), explicit);
    let r = f_get(url, { project: p.root });
    let body = String(r.body);
    assert.equal(r.code, 200, '显式 head 演示应 200');
    assert.ok(body.startsWith('<!doctype html><html><head>' + themeMarker), '注入块应紧随 <head> 开标签后');
    assertInjectsInto(body, explicit, '显式 head 回包');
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
    assert.equal(Number(r.headers['Content-Length']), Buffer.byteLength(body), '注入后长度应与正文一致');

    // 预期 2：隐式 head 形态（无 head 标签，meta/title/style 直挂 html）——注入紧随 `<html …>` 开标签后
    const implicit = '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>x</title><style>*{box-sizing:border-box}</style><body><p>演示</p>';
    writeFileSync(path.join(p.itemDir, 'ui-demo.html'), implicit);
    r = f_get(url, { project: p.root, accept: 'text/html,application/xhtml+xml' });
    body = String(r.body);
    assert.equal(r.code, 200, '隐式 head 演示应 200');
    assert.ok(body.startsWith('<!doctype html><html lang="zh-CN">' + themeMarker), '注入块应紧随 <html> 开标签后（隐式 head 回退）');
    assertInjectsInto(body, implicit, '隐式 head 回包');
    assert.ok(body.indexOf('<meta charset="utf-8"') > body.indexOf(themeMarker), 'charset meta 仍在注入块之后可被解析');

    // 预期 3：`<header>` 不被 `<head` 前缀误配——无 head 标签但有 `<header>` 时仍走 `<html>` 回退
    const withHeader = '<!doctype html><html><header class="top">顶栏</header><body><p>演示</p></body></html>';
    writeFileSync(path.join(p.itemDir, 'ui-demo.html'), withHeader);
    r = f_get(url, { project: p.root });
    body = String(r.body);
    assert.ok(body.startsWith('<!doctype html><html>' + themeMarker), '注入应紧随 <html> 而非插进 <header> 内');
    assertInjectsInto(body, withHeader, '<header> 共存回包');

    // 预期 4：无 html/head 结构的片段文档不注入，正文原样（不猜锚点、不破坏原文件）
    const fragment = '<div class="demo">片段演示</div>';
    writeFileSync(path.join(p.itemDir, 'ui-demo.html'), fragment);
    r = f_get(url, { project: p.root });
    body = String(r.body);
    assert.equal(r.code, 200, '片段演示应 200');
    assert.doesNotMatch(body, /data-atb-demo-theme/, '片段文档不应注入');
    assert.equal(body, fragment, '片段正文应原样回包');
  } finally {
    delete process.env.ATB_REGISTRY;
    p.cleanup();
  }
});

// ---------- item-ui-demo 判定 ----------
/** 场景：ui-demo.html 存在性判定——普通文件 true；不存在 / 同名目录 / stat 失败 false。
 * 单号：REQ-20261107-003。 */
test('hasItemUiDemo 存在性判定', (t) => {
  // 输入：临时条目目录多种形态
  const p = makeProject();
  t.after(() => p.cleanup());
  // 预期 1：目录不存在（stat 抛错）→ false
  assert.equal(uiDemo.hasItemUiDemo(p.otherItemDir), false, '条目目录缺失应判定 false');
  // 预期 2：文件存在 → true
  writeFileSync(path.join(p.itemDir, 'ui-demo.html'), DEMO_BODY);
  assert.equal(uiDemo.hasItemUiDemo(p.itemDir), true, '演示文件存在应判定 true');
  // 预期 3：同名目录（非普通文件）→ false
  rmSync(path.join(p.itemDir, 'ui-demo.html'));
  mkdirSync(path.join(p.itemDir, 'ui-demo.html'));
  assert.equal(uiDemo.hasItemUiDemo(p.itemDir), false, '同名目录应判定 false');
  // 预期 4：其他 .md 文档不影响判定
  writeFileSync(path.join(p.itemDir, 'README.md'), '# 条目\n');
  assert.equal(uiDemo.hasItemUiDemo(p.itemDir), false, '其他文档不构成演示');
});

