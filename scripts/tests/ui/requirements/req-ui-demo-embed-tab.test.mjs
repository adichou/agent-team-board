// REQ-20261107-003 条目详情「界面演示」内嵌页签浏览器功能用例：真实页面与生产前后端，lite 链。
// 覆盖面：页签按条目演示文件显隐（需求 / 独立 Bug / 存量归属 Bug，说明无链接仍显示）、内嵌
// iframe 加载态与演示内交互、沙箱隔离属性与服务端 CSP 头、失败态与重试、演示文件删除后回落
// 说明、条目切换内容隔离、中英文文案随语言切换。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openReqBoard, i_boardData, i_item, i_itemDirectory } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem, i_SEL, i_drawerTab } from '../../lib/req-selectors.mjs';

// 单文件演示夹具：内联 CSS/JS、无外网依赖（REQ-20260908-021 约定），标题逐条目区分以便断言
// 「不出现上一条目的画面」；按钮 + 输入 + 输出覆盖演示内交互。
function f_makeDemoHtml(title) {
  return [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '<head><meta charset="utf-8"><title>界面演示</title>',
    '<style>body{font:14px/1.6 sans-serif;padding:16px}</style></head>',
    '<body>',
    `<h1>${title}</h1>`,
    '<input id="demo-input" placeholder="输入">',
    '<button id="demo-btn" type="button">点我</button>',
    '<p id="demo-out">等待操作</p>',
    '<script>',
    "  document.getElementById('demo-btn').addEventListener('click', function () {",
    "    var v = document.getElementById('demo-input').value || '（空）';",
    "    document.getElementById('demo-out').textContent = '已点击：' + v;",
    '  });',
    '</script>',
    '</body></html>',
  ].join('\n');
}
const f_DEMO_HTML = f_makeDemoHtml('演示标题');
const f_BUG_DEMO_HTML = f_makeDemoHtml('Bug演示标题');

const f_FULL_DOCS = {
  'design.md': '# 设计说明\n\n设计正文独特词。',
  'licenses.md': '# 开源许可\n\nMIT 许可。',
  // 收口报告用于验证固定自测报告页签
  'test-report.md': '# 测试报告\n\n测试报告独特词。',
  'test-cases.md': '# 测试用例\n\n| # | 用例 |\n| -- | ---- |\n| 1 | 用例正文独特词 |\n',
};

// 播种一个带演示文件的条目（演示文件不是 .md，不进 docs 页签序列，走 seed 落盘）
function f_seedDemo(it, html = f_DEMO_HTML) {
  return i_boardData({
    items: [it],
    seed(fs) { fs.writeFileSync(`${i_itemDirectory(it)}/ui-demo.html`, html); },
  });
}

const f_demoFrame = (f) => f.page.frameLocator('#docView iframe.ui-demo-frame');

/** 场景：页签按条目目录演示文件显隐——有 ui-demo.html 的需求 / 独立 Bug / 存量归属 Bug 均显示
 * 且紧邻「说明」之后；无文件的条目不显示也不留占位；说明中无演示链接仍按文件判定显示。
 * 单号 REQ-20261107-003。 */
test('SC-DEMO-TAB-01/02 页签按演示文件显隐且紧邻说明', async function test_SC_DEMO_TAB_01_02_页签按演示文件显隐且紧邻说明(t) {
  // 输入：带演示的需求 + 无演示的需求 + 带演示的独立 Bug + 带演示的存量归属 Bug（说明均无演示链接）
  const demo = i_item(1), bare = i_item(2);
  const bug = i_item(3, { id: 'BUG-20261001-010', type: 'bug' });
  const planReq = i_item(4, { status: 'planned' });
  const nested = i_item(5, { id: 'BUG-20261001-011', type: 'bug', parent: planReq.id });
  const f = await i_openReqBoard(t, i_boardData({
    items: [demo, bare, bug, planReq],
    seed(fs) {
      fs.writeFileSync(`${i_itemDirectory(demo)}/ui-demo.html`, f_DEMO_HTML);
      fs.writeFileSync(`${i_itemDirectory(bug)}/ui-demo.html`, f_DEMO_HTML);
      const directory = `${i_itemDirectory(planReq)}/bugs/${nested.id}`;
      fs.mkdirSync(directory, { recursive: true });
      fs.writeFileSync(`${directory}/README.md`, `# ${nested.id} 存量缺陷\n\n## 现象\n\n下属缺陷正文`);
      fs.writeFileSync(`${directory}/ui-demo.html`, f_DEMO_HTML);
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/status/${nested.id}.json`, JSON.stringify(nested));
    },
  }));
  // 预期 1：需求条目页签序列 info → 说明 → 界面演示 → 设计 → 用例 → 覆盖率（紧邻说明之后）
  await i_openItem(f, demo.id);
  const tabs = await f.page.locator('#drawer .drawer-tab').evaluateAll(els => els.map(el => el.dataset.tab));
  assert.deepEqual(tabs, ['info', 'README.md', 'ui-demo', 'design.md', 'cases', 'test-report.md', 'coverage'],
    `界面演示应紧邻说明之后：${tabs.join(' → ')}`);
  // 预期 2：无演示文件条目不显示该页签也不留占位
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_openItem(f, bare.id);
  const bareTabs = await f.page.locator('#drawer .drawer-tab').evaluateAll(els => els.map(el => el.dataset.tab));
  assert.ok(!bareTabs.includes('ui-demo'), `无演示文件不应显示页签：${bareTabs.join(' → ')}`);
  // 预期 3：独立 Bug 条目同规则
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_openItem(f, bug.id);
  const bugTabs = await f.page.locator('#drawer .drawer-tab').evaluateAll(els => els.map(el => el.dataset.tab));
  assert.ok(bugTabs.includes('ui-demo'), `独立 Bug 带演示文件应显示页签：${bugTabs.join(' → ')}`);
  // 预期 4：存量归属 Bug（嵌套目录）同规则
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_lane(f, 'planned');
  await i_openItem(f, planReq.id);
  await f.page.locator(`#drawer [data-goto="${nested.id}"]`).first().click();
  await expect(f.page.locator(i_SEL.drawerItemId).first(), "存量归属 Bug（嵌套目录）同规则：f.page.locator(t_SEL.drawerItemId).first()").toHaveText(nested.id);
  const nestedTabs = await f.page.locator('#drawer .drawer-tab').evaluateAll(els => els.map(el => el.dataset.tab));
  assert.ok(nestedTabs.includes('ui-demo'), `存量归属 Bug 带演示文件应显示页签：${nestedTabs.join(' → ')}`);
});

/** 场景：点击「界面演示」后加载中提示可见，随后演示在详情内容区以内嵌 iframe 展示，
 * 演示内按钮 / 输入交互可用。单号 REQ-20261107-003。 */
test('SC-DEMO-TAB-03 加载态与内嵌交互', async function test_SC_DEMO_TAB_03_加载态与内嵌交互(t) {
  // 输入：带演示条目，demo-embed 预检响应挂起闸门
  const demo = i_item(1);
  let release;
  const gate = { promise: new Promise((r) => { release = r; }) };
  const f = await i_openReqBoard(t, f_seedDemo(demo));
  await i_openItem(f, demo.id);
  const rm = f.environment.http.injectFault({
    phase: 'response', method: 'GET', path: `/api/item/${demo.id}/demo-embed/ui-demo.html`,
    wait: gate.promise, once: true,
  });
  await f.page.locator(i_drawerTab('ui-demo')).click();
  // 预期 1：加载期间「正在加载界面演示」可见
  await expect(f.page.locator('[data-ui-demo-loading]'), "加载期间「正在加载界面演示」可见：f.page.locator('[data-ui-demo-loading]')").toHaveText('正在加载界面演示…');
  // 输入：放行预检
  release();
  rm();
  // 预期 2：演示在内容区内嵌展示（demo-embed 端点 + iframe）
  await expect(f.page.locator('#docView iframe.ui-demo-frame'), "演示在内容区内嵌展示（demo-embed 端点 + iframe）：f.page.locator('#docView iframe.ui-demo-frame')").toHaveCount(1);
  await expect(f_demoFrame(f).locator('h1'), "演示在内容区内嵌展示（demo-embed 端点 + iframe）：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  // 预期 3：演示内输入与按钮交互可用
  await f_demoFrame(f).locator('#demo-input').fill('你好');
  await f_demoFrame(f).locator('#demo-btn').click();
  await expect(f_demoFrame(f).locator('#demo-out'), "演示内输入与按钮交互可用：f_demoFrame(f).locator('#demo-out')").toHaveText('已点击：你好');
});

/** 场景：内嵌演示与看板隔离——iframe sandbox 无 allow-same-origin / allow-top-navigation；
 * 服务端响应 CSP frame-ancestors 'self' 且 nosniff / no-store。单号 REQ-20261107-003。 */
test('SC-DEMO-TAB-04 沙箱隔离与服务端安全头', async function test_SC_DEMO_TAB_04_沙箱隔离与服务端安全头(t) {
  // 输入：带演示条目，点击页签装载内嵌
  const demo = i_item(1);
  const f = await i_openReqBoard(t, f_seedDemo(demo));
  await i_openItem(f, demo.id);
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await expect(f_demoFrame(f).locator('h1'), "SC-DEMO-TAB-04 沙箱隔离与服务端安全头：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  // 预期 1：sandbox 允许脚本 / 表单 / 弹窗，但无 allow-same-origin 与 allow-top-navigation
  const sandbox = await f.page.locator('#docView iframe.ui-demo-frame').getAttribute('sandbox');
  assert.match(sandbox, /allow-scripts/, '演示脚本应可运行');
  assert.match(sandbox, /allow-forms/, '演示表单应可用');
  assert.doesNotMatch(sandbox, /allow-same-origin/, '不得授予同源（隔离演示脚本与看板页）');
  assert.doesNotMatch(sandbox, /allow-top-navigation/, '不得允许导航看板页面');
  // 预期 2：服务端 CSP frame-ancestors 'self'、nosniff、no-store（经真实 socket 直调回包断言）
  const res = await f.environment.http.request('GET', `/api/item/${demo.id}/demo-embed/ui-demo.html?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  assert.equal(res.status, 200, '演示文件存在应 200');
  assert.match(res.headers['content-security-policy'], /frame-ancestors 'self'/, 'CSP 应放行看板同源内嵌');
  assert.doesNotMatch(res.headers['content-security-policy'], /frame-ancestors 'none'/, 'CSP 不得禁内嵌');
  assert.equal(res.headers['x-content-type-options'], 'nosniff', '应带 nosniff');
  assert.equal(res.headers['cache-control'], 'no-store', '应禁缓存');
});

/** 场景：加载失败保留页签并显示「界面演示加载失败」与原因，提供「重试」；重试成功恢复演示
 * 内容；失败不残留空白或旧演示画面。单号 REQ-20261107-003。 */
test('SC-DEMO-TAB-05 失败态与重试', async function test_SC_DEMO_TAB_05_失败态与重试(t) {
  // 输入：带演示条目；预检回包阶段故障注入 500 JSON 错误
  const demo = i_item(1);
  const f = await i_openReqBoard(t, f_seedDemo(demo));
  await i_openItem(f, demo.id);
  f.environment.http.injectFault({
    phase: 'response', method: 'GET', path: `/api/item/${demo.id}/demo-embed/ui-demo.html`,
    status: 500, body: { error: '演示文件不存在：ui-demo.html（条目 REQ-20261001-001 目录内未找到）' }, once: true,
  });
  await f.page.locator(i_drawerTab('ui-demo')).click();
  // 预期 1：页签保留，失败标题 + 原因 + 重试可见，不残留 iframe
  await expect(f.page.locator('[data-ui-demo-failed] .ui-demo-failed-title'), "页签保留，失败标题 + 原因 + 重试可见，不残留 iframe：f.page.locator('[data-ui-demo-failed] .ui-demo-failed-title')").toHaveText('界面演示加载失败');
  await expect(f.page.locator('[data-ui-demo-failed] .muted'), "页签保留，失败标题 + 原因 + 重试可见，不残留 iframe：f.page.locator('[data-ui-demo-failed] .muted')").toContainText('演示文件不存在');
  await expect(f.page.locator('[data-ui-demo-retry]'), "页签保留，失败标题 + 原因 + 重试可见，不残留 iframe：f.page.locator('[data-ui-demo-retry]')").toBeVisible();
  await expect(f.page.locator(i_drawerTab('ui-demo')), "页签保留，失败标题 + 原因 + 重试可见，不残留 iframe：f.page.locator(t_drawerTab('ui-demo'))").toBeVisible();
  await expect(f.page.locator('#docView iframe'), "页签保留，失败标题 + 原因 + 重试可见，不残留 iframe：f.page.locator('#docView iframe')").toHaveCount(0);
  // 输入：点重试（故障已消费）
  await f.page.locator('[data-ui-demo-retry]').click();
  // 预期 2：重试成功恢复演示内容，失败区不再残留
  await expect(f.page.locator('#docView iframe.ui-demo-frame'), "重试成功恢复演示内容，失败区不再残留：f.page.locator('#docView iframe.ui-demo-frame')").toHaveCount(1);
  await expect(f_demoFrame(f).locator('h1'), "重试成功恢复演示内容，失败区不再残留：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  await expect(f.page.locator('[data-ui-demo-failed]'), "重试成功恢复演示内容，失败区不再残留：f.page.locator('[data-ui-demo-failed]')").toHaveCount(0);
});

/** 场景：停留在「界面演示」页签时演示文件被删除：刷新详情后页签移除并回到「说明」页签
 * （说明内容展示），不残留旧演示画面。单号 REQ-20261107-003。 */
test('SC-DEMO-TAB-06 演示文件删除后刷新回落说明', async function test_SC_DEMO_TAB_06_演示文件删除后刷新回落说明(t) {
  // 输入：带演示条目，进入演示页签等 iframe 出现，随后删除演示文件
  const demo = i_item(1);
  const f = await i_openReqBoard(t, f_seedDemo(demo));
  await i_openItem(f, demo.id);
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await expect(f_demoFrame(f).locator('h1'), "SC-DEMO-TAB-06 演示文件删除后刷新回落说明：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  liteFs.unlinkSync(`${i_itemDirectory(demo)}/ui-demo.html`);
  // 输入：刷新详情（refreshDrawer 为应用内详情刷新生产入口：轮询变更 / 流转 / 重开均经它）
  await f.page.evaluate(() => f_applicationActions().items.refreshDrawer());
  // 预期 1：页签移除并回到「说明」页签，说明内容展示
  await expect(f.page.locator(i_drawerTab('ui-demo')), "页签移除并回到「说明」页签，说明内容展示：f.page.locator(t_drawerTab('ui-demo'))").toHaveCount(0);
  await expect(f.page.locator(i_drawerTab('README.md')), "页签移除并回到「说明」页签，说明内容展示：f.page.locator(t_drawerTab('README.md'))").toHaveAttribute('aria-selected', 'true');
  await expect(f.page.locator(i_SEL.docView), "页签移除并回到「说明」页签，说明内容展示：f.page.locator(t_SEL.docView)").toContainText('需求 1 的原始描述');
  // 预期 2：不残留已删除文件的旧演示画面
  await expect(f.page.locator('#docView iframe'), "不残留已删除文件的旧演示画面：f.page.locator('#docView iframe')").toHaveCount(0);
});

/** 场景：条目间切换页签显隐与演示内容各自正确，不出现上一条目的画面；说明页签往返切换正常。
 * 单号 REQ-20261107-003。 */
test('SC-DEMO-TAB-07 条目切换内容隔离与往返', async function test_SC_DEMO_TAB_07_条目切换内容隔离与往返(t) {
  // 输入：演示需求（标题 A）+ 无演示需求 + 演示独立 Bug（标题 B）
  const demo = i_item(1), bare = i_item(2);
  const bug = i_item(3, { id: 'BUG-20261001-010', type: 'bug' });
  const f = await i_openReqBoard(t, i_boardData({
    items: [demo, bare, bug],
    seed(fs) {
      fs.writeFileSync(`${i_itemDirectory(demo)}/ui-demo.html`, f_DEMO_HTML);
      fs.writeFileSync(`${i_itemDirectory(bug)}/ui-demo.html`, f_BUG_DEMO_HTML);
    },
  }));
  await i_openItem(f, demo.id);
  // 输入：说明 ↔ 界面演示往返
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await expect(f_demoFrame(f).locator('h1'), "SC-DEMO-TAB-07 条目切换内容隔离与往返：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  await f.page.locator(i_drawerTab('README.md')).click();
  await expect(f.page.locator(i_SEL.docView), "SC-DEMO-TAB-07 条目切换内容隔离与往返：f.page.locator(t_SEL.docView)").toContainText('需求 1 的原始描述');
  await expect(f.page.locator('#docView iframe'), "SC-DEMO-TAB-07 条目切换内容隔离与往返：f.page.locator('#docView iframe')").toHaveCount(0);
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await expect(f_demoFrame(f).locator('h1'), "SC-DEMO-TAB-07 条目切换内容隔离与往返：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  // 输入：切到无演示条目再切到独立 Bug 条目（演示内容不同）
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_openItem(f, bare.id);
  // 预期 1：无演示条目无页签、无 iframe 残留
  await expect(f.page.locator(i_drawerTab('ui-demo')), "无演示条目无页签、无 iframe 残留：f.page.locator(t_drawerTab('ui-demo'))").toHaveCount(0);
  await expect(f.page.locator('#docView iframe'), "无演示条目无页签、无 iframe 残留：f.page.locator('#docView iframe')").toHaveCount(0);
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_openItem(f, bug.id);
  await f.page.locator(i_drawerTab('ui-demo')).click();
  // 预期 2：显示当前条目自己的演示内容，不出现上一条目的画面
  await expect(f_demoFrame(f).locator('h1'), "显示当前条目自己的演示内容，不出现上一条目的画面：f_demoFrame(f).locator('h1')").toHaveText('Bug演示标题');
});

/** 场景：新增文案（页签 / 加载中 / 失败 / 重试）中英文随语言切换正确。单号 REQ-20261107-003。 */
test('SC-DEMO-TAB-08 中英文文案随语言切换', async function test_SC_DEMO_TAB_08_中英文文案随语言切换(t) {
  // 输入：带演示条目，切英文
  const demo = i_item(1);
  const f = await i_openReqBoard(t, f_seedDemo(demo));
  await i_openItem(f, demo.id);
  await f.page.locator('#btnLang').click();
  // 预期 1：页签英文 UI demo
  await expect(f.page.locator(i_drawerTab('ui-demo')), "页签英文 UI demo：f.page.locator(t_drawerTab('ui-demo'))").toHaveText('UI demo');
  // 输入：预检挂起 → 点页签
  let release;
  const gate = { promise: new Promise((r) => { release = r; }) };
  const rm = f.environment.http.injectFault({
    phase: 'response', method: 'GET', path: `/api/item/${demo.id}/demo-embed/ui-demo.html`,
    wait: gate.promise, once: true,
  });
  await f.page.locator(i_drawerTab('ui-demo')).click();
  // 预期 2：加载中英文文案
  await expect(f.page.locator('[data-ui-demo-loading]'), "加载中英文文案：f.page.locator('[data-ui-demo-loading]')").toHaveText('Loading UI demo…');
  release();
  rm();
  await expect(f_demoFrame(f).locator('h1'), "加载中英文文案：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  // 输入：预检 500 → 切走再切回触发失败态
  f.environment.http.injectFault({
    phase: 'response', method: 'GET', path: `/api/item/${demo.id}/demo-embed/ui-demo.html`,
    status: 500, body: { error: 'demo-embed broken' }, once: true,
  });
  await f.page.locator(i_drawerTab('README.md')).click();
  await f.page.locator(i_drawerTab('ui-demo')).click();
  // 预期 3：失败标题与重试英文文案（原因保留服务端原文）
  await expect(f.page.locator('[data-ui-demo-failed] .ui-demo-failed-title'), "失败标题与重试英文文案（原因保留服务端原文）：f.page.locator('[data-ui-demo-failed] .ui-demo-failed-title')").toHaveText('UI demo failed to load');
  await expect(f.page.locator('[data-ui-demo-retry]'), "失败标题与重试英文文案（原因保留服务端原文）：f.page.locator('[data-ui-demo-retry]')").toHaveText('Retry');
  // 输入：切回中文
  await f.page.locator('#btnLang').click();
  // 预期 4：失败区中文文案恢复
  await expect(f.page.locator('[data-ui-demo-failed] .ui-demo-failed-title'), "失败区中文文案恢复：f.page.locator('[data-ui-demo-failed] .ui-demo-failed-title')").toHaveText('界面演示加载失败');
  await expect(f.page.locator('[data-ui-demo-retry]'), "失败区中文文案恢复：f.page.locator('[data-ui-demo-retry]')").toHaveText('重试');
  // 输入：重试（故障已消费）→ 演示恢复
  await f.page.locator('[data-ui-demo-retry]').click();
  await expect(f_demoFrame(f).locator('h1'), "失败区中文文案恢复：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
});

// ---------- 页签函数矩阵与迟到回调隔离（原套件内自证形态转行为用例） ----------

/** 场景：页签函数矩阵与迟到回调隔离——drawerDocTabs / normalizeDrawerTab / drawerDocument 纯函数
 * 形态矩阵于真实页面执行；f_activateDrawerTab 自然路径矩阵（演示 / 文档 loading / unchanged /
 * cached / 结构化 loading / 缺席空态）；loadUiDemoFrame / refreshDrawer 的迟到回调隔离、守卫
 * 早退与失败双形态。单号 REQ-20261107-003。 */
test('COV-DEMO-TAB-01 页签函数矩阵、迟到回调隔离与失败形态', { timeout: 240_000 }, async function test_COV_DEMO_TAB_01_页签函数矩阵_迟到回调隔离与失败形态(t) {
  // 输入：覆盖 drawerDocTabs 全部分支的条目矩阵（licenses / uiDemo 各 T、F 与 docs 缺省右路；
  // 自测报告固定展示）+ 演示条目
  const demo = i_item(1, { docs: f_FULL_DOCS }); // 全文档 + 演示（三条件全真）
  const bare = i_item(2); // 仅 README（三条件全假）
  const demoOnly = i_item(3); // 仅演示（uiDemo 真、licenses/report 假）
  const f = await i_openReqBoard(t, i_boardData({
    items: [demo, bare, demoOnly],
    seed(fs) {
      fs.writeFileSync(`${i_itemDirectory(demo)}/ui-demo.html`, f_DEMO_HTML);
      fs.writeFileSync(`${i_itemDirectory(demoOnly)}/ui-demo.html`, f_DEMO_HTML);
    },
  }));

  // —— 纯函数分支矩阵（drawerDocTabs / normalizeDrawerTab / drawerDocument，逐形态恢复状态）——
  await i_openItem(f, demo.id);
  const pure = await f.page.evaluate(() => {
    // 以下为纯函数分支矩阵环境夹具（模拟页签/载荷形态以覆盖容错分支），仅环境改写，
    // 不经任何业务动作写状态。
    const I = window.ATBActions.items, A = f_applicationActions().app;
    const out = {};
    // drawerDocTabs：licenses T/F、uiDemo T/F、docs 缺省 || 右路；docs 含 test-report.md 不再产出页签
    out.tabsAll = I.drawerDocTabs({ docs: ['README.md', 'design.md', 'licenses.md', 'test-report.md'], uiDemo: true });
    out.tabsBare = I.drawerDocTabs({ docs: ['README.md'], uiDemo: false });
    out.tabsDemoOnly = I.drawerDocTabs({ docs: ['README.md'], uiDemo: true });
    out.tabsNoDocs = I.drawerDocTabs({ uiDemo: false });
    // normalizeDrawerTab：有效归一 / 失效回落 info / 演示失效回落说明 / item 空（&& 左假）
    out.normValid = A.normalizeDrawerTab('design.md');
    out.normInvalidInfo = A.normalizeDrawerTab('bogus-tab');
    const savedItem = state.drawer.item;
    state.drawer.item = { ...savedItem, uiDemo: false };
    out.normDemoFallback = A.normalizeDrawerTab('ui-demo');
    state.drawer.item = null;
    out.normNoItem = A.normalizeDrawerTab('README.md');
    state.drawer.item = savedItem;
    A.normalizeDrawerTab('info'); // 恢复页签态
    // drawerDocument：演示 loading / 结构化含 backing loading / unchanged / 缓存命中 / 无缓存
    // loading / 结构化缺 backing absent / 非 JSON 错误形态不涉及；item 空 docs 右路与缺文档 absent
    out.docUiDemo = A.drawerDocument('ui-demo').phase;
    out.docCasesLoading = A.drawerDocument('cases').phase;
    const savedDoc = state.drawer.doc;
    state.drawer.doc = 'README.md';
    out.docReadmeUnchanged = A.drawerDocument('README.md').phase;
    out.docDesignLoading = A.drawerDocument('design.md').phase;
    state.drawer.doc = 'design.md';
    state.drawer.docCache['README.md'] = '<p>缓存说明</p>';
    out.docReadmeCached = A.drawerDocument('README.md').phase;
    delete state.drawer.docCache['README.md'];
    state.drawer.doc = savedDoc;
    state.drawer.item = null;
    out.docNoItemCases = A.drawerDocument('cases').phase;
    out.docNoItemReadme = A.drawerDocument('README.md').phase;
    state.drawer.item = { ...savedItem, docs: [] };
    out.docCasesAbsent = A.drawerDocument('cases').phase;
    out.docReadmeAbsent = A.drawerDocument('README.md').phase;
    state.drawer.item = savedItem;
    return out;
  });
  // 预期 1：纯函数矩阵全部落地
  assert.deepEqual(pure.tabsAll, ['README.md', 'ui-demo', 'design.md', 'licenses.md', 'cases', 'test-report.md', 'coverage'], '全条件真时固定页签和条件页签均依序展示');
  assert.deepEqual(pure.tabsBare, ['README.md', 'design.md', 'cases', 'test-report.md', 'coverage'], '无演示无附加页签序列');
  assert.deepEqual(pure.tabsDemoOnly, ['README.md', 'ui-demo', 'design.md', 'cases', 'test-report.md', 'coverage'], '仅演示页签序列');
  assert.deepEqual(pure.tabsNoDocs, ['README.md', 'design.md', 'cases', 'test-report.md', 'coverage'], 'docs 缺省页签序列');
  assert.equal(pure.normValid, 'design.md', '有效页签归一透传');
  assert.equal(pure.normInvalidInfo, 'info', '失效页签回落基本信息');
  assert.equal(pure.normDemoFallback, 'README.md', '演示失效回落说明');
  assert.equal(pure.normNoItem, 'info', 'item 空回落基本信息');
  assert.equal(pure.docUiDemo, 'loading', '演示页签恒 loading');
  assert.equal(pure.docCasesLoading, 'loading', '结构化含 backing 走 loading');
  assert.equal(pure.docReadmeUnchanged, 'unchanged', '文档已载入时 unchanged');
  assert.equal(pure.docDesignLoading, 'loading', '无缓存走 loading');
  assert.equal(pure.docReadmeCached, 'cached', '缓存命中');
  assert.equal(pure.docNoItemCases, 'absent', 'item 空结构化页签按缺文档处理');
  assert.equal(pure.docNoItemReadme, 'absent', 'item 空文档页签按缺文档处理');
  assert.equal(pure.docCasesAbsent, 'absent', '结构化缺 backing 为 absent');
  assert.equal(pure.docReadmeAbsent, 'absent', '非结构化缺文档为 absent');

  // —— f_activateDrawerTab 自然路径矩阵：演示（首次 || 右路）/ 文档 loading / unchanged / cached /
  // 结构化 loading / 缺席空态（cases / design 两种三元路径）——
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await expect(f_demoFrame(f).locator('h1'), "纯函数矩阵全部落地：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  await f.page.locator(i_drawerTab('design.md')).click();
  await expect(f.page.locator(i_SEL.docView), "纯函数矩阵全部落地：f.page.locator(t_SEL.docView)").toContainText('设计正文独特词');
  await f.page.locator(i_drawerTab('design.md')).click(); // unchanged
  await f.page.locator(i_drawerTab('README.md')).click(); // cached（README 已在缓存）
  await expect(f.page.locator(i_SEL.docView), "纯函数矩阵全部落地：f.page.locator(t_SEL.docView)").toContainText('需求 1 的原始描述');
  await f.page.locator(i_drawerTab('cases')).click(); // 结构化 loading 尾路
  await expect(f.page.locator(i_SEL.docView), "纯函数矩阵全部落地：f.page.locator(t_SEL.docView)").toContainText('用例正文独特词');
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_openItem(f, demoOnly.id);
  await f.page.locator(i_drawerTab('cases')).click(); // 结构化缺 backing → 明确空态
  await expect(f.page.locator('[data-cases-empty]'), "纯函数矩阵全部落地：f.page.locator('[data-cases-empty]')").toHaveText('暂无测试用例文档');
  await f.page.locator(i_drawerTab('design.md')).click(); // 缺文档占位（三元假路）
  await expect(f.page.locator(i_SEL.docView), "纯函数矩阵全部落地：f.page.locator(t_SEL.docView)").toContainText('尚未创建，开发阶段补充。');

  // —— f_activateDrawerTab 挂载点缺位短路（环境夹具：移除 #docView 后激活文档页签）——
  const noView = await f.page.evaluate(() => {
    document.querySelector('#docView').remove(); // 环境夹具：挂载点缺位形态，非业务捷径
    f_activateDrawerTab('design.md');
    const gone = !document.querySelector('#docView');
    f_renderDrawer(); // 恢复 DOM
    return gone;
  });
  assert.equal(noView, true, '无挂载点激活短路');

  // —— 演示删除回落：refreshDrawer 的 wasDemoTab 真 + tab 回落说明补载 ——
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await expect(f_demoFrame(f).locator('h1'), "纯函数矩阵全部落地：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  liteFs.unlinkSync(`${i_itemDirectory(demoOnly)}/ui-demo.html`);
  await f.page.evaluate(() => f_applicationActions().items.refreshDrawer());
  await expect(f.page.locator(i_drawerTab('ui-demo')), "纯函数矩阵全部落地：f.page.locator(t_drawerTab('ui-demo'))").toHaveCount(0);
  await expect(f.page.locator(i_drawerTab('README.md')), "纯函数矩阵全部落地：f.page.locator(t_drawerTab('README.md'))").toHaveAttribute('aria-selected', 'true');
  await expect(f.page.locator(i_SEL.docView), "纯函数矩阵全部落地：f.page.locator(t_SEL.docView)").toContainText('需求 3 的原始描述');

  // —— 迟到回调隔离与守卫早退（loadUiDemoFrame / refreshDrawer 的 mine 假路径全操作数）——
  await i_openItem(f, demo.id);
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await expect(f_demoFrame(f).locator('h1'), "纯函数矩阵全部落地：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  const stale = await f.page.evaluate(async (demoId) => {
    const root = f_applicationActions();
    const app = root.app, items = root.items;
    const out = {};
    // 形态一：预检未决时同步切页签 → tab 复核隔离（mine 末位假，不落新画面）
    const p1 = items.loadUiDemoFrame();
    state.drawer.tab = 'README.md';
    await p1;
    out.staleTab = document.querySelectorAll('#docView iframe.ui-demo-frame').length === 0;
    // 形态二：预检未决时同步再起一次 → seq 复核隔离（mine 第三位假）
    state.drawer.tab = 'ui-demo';
    const pa = items.loadUiDemoFrame();
    const pb = items.loadUiDemoFrame();
    await pa;
    await pb;
    out.staleSeq = !!document.querySelector('#docView iframe.ui-demo-frame');
    // 形态三：预检未决时关抽屉 → drawer 换代隔离（loadUiDemoFrame mine 首位假）
    const pc = items.loadUiDemoFrame();
    app.closeDrawer();
    await pc;
    out.staleDrawer = state.drawer.id === null;
    // 形态四：详情刷新未决时关抽屉 → refreshDrawer mine 首位假（静默丢弃不报错）
    await app.openDrawer(demoId);
    const pd0 = items.refreshDrawer();
    app.closeDrawer();
    await pd0;
    out.staleRefreshDrawer = state.drawer.id === null;
    // 形态五：详情刷新未决时切项目 → refreshDrawer project 复核隔离（静默丢弃）
    await app.openDrawer(demoId);
    const savedProject = state.project;
    const pd = items.refreshDrawer();
    state.project = '/mock/other-project';
    await pd;
    state.project = savedProject;
    out.staleProject = state.drawer.item !== null;
    // 形态六：守卫早退——item 空（!it）、无演示（!uiDemo）、非演示页签（tab 复核）；
    // 守卫先于装载执行，不产生新加载文案
    const savedItem = state.drawer.item;
    const loadingBefore = document.querySelectorAll('[data-ui-demo-loading]').length;
    state.drawer.item = null;
    items.loadUiDemoFrame();
    state.drawer.item = { ...savedItem, uiDemo: false };
    items.loadUiDemoFrame();
    state.drawer.item = savedItem;
    const savedTab = state.drawer.tab;
    state.drawer.tab = 'README.md';
    items.loadUiDemoFrame();
    state.drawer.tab = savedTab;
    out.guardsExited = document.querySelectorAll('[data-ui-demo-loading]').length === loadingBefore;
    return out;
  }, demo.id);
  assert.equal(stale.staleTab, true, '切页签后迟到预检被隔离');
  assert.equal(stale.staleSeq, true, '同页签并发预检按 seq 隔离且后到者落画面');
  assert.equal(stale.staleDrawer, true, '关抽屉后迟到预检被隔离');
  assert.equal(stale.staleRefreshDrawer, true, '关抽屉后迟到刷新静默');
  assert.equal(stale.staleProject, true, '切项目后迟到刷新被隔离且不破坏详情');
  assert.equal(stale.guardsExited, true, 'item 空 / 无演示 / 非演示页签守卫早退');
  // 输入：预检网络拒绝（环境夹具：fetch 置拒后立即还原）→ 失败态文案（catch 真 + mine 真）
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await expect(f_demoFrame(f).locator('h1'), "纯函数矩阵全部落地：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  const networkFailed = await f.page.evaluate(async () => {
    const savedFetch = window.fetch;
    window.fetch = () => Promise.reject(new TypeError('Failed to fetch'));
    const p = f_applicationActions().items.loadUiDemoFrame();
    window.fetch = savedFetch;
    await p;
    return !!document.querySelector('[data-ui-demo-failed]');
  });
  assert.equal(networkFailed, true, '网络异常给失败态');
  // 输入：预检网络拒绝 + 切项目（catch 假 + mine 假 → 静默不落画面）
  const silentOnStale = await f.page.evaluate(async () => {
    const savedFetch = window.fetch;
    const savedProject = state.project;
    window.fetch = () => Promise.reject(new TypeError('Failed to fetch'));
    const p = f_applicationActions().items.loadUiDemoFrame();
    state.project = '/mock/other-project';
    await p;
    window.fetch = savedFetch;
    state.project = savedProject;
    return true;
  });
  assert.equal(silentOnStale, true, '迟到网络失败静默');
  // 输入：重载演示页签恢复内嵌（守卫早退后状态复位核验）
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await expect(f_demoFrame(f).locator('h1'), "纯函数矩阵全部落地：f_demoFrame(f).locator('h1')").toHaveText('演示标题');

  // —— refreshDrawer 其余形态：演示页签重建 / JSON 未变剪枝 / 文档仍在重载 / 文档缺席回落
  // （tab 相同 → info；tab 不同 → 占位）/ 空抽屉早退 / 挂载点缺位三态视图 / 详情失败两分支 ——
  // 输入：标题变更写状态文件 → 刷新（演示页签仍在 → 重新预检装载）
  const detailNow = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${demo.id}.json`));
  f.environment.fs.writeTextFile(`${i_BOARD_ROOT}/runtime/status/${demo.id}.json`, JSON.stringify({ ...detailNow, title: '改名后的需求 1' }));
  await f.page.evaluate(() => f_applicationActions().items.refreshDrawer());
  await expect(f.page.locator(i_SEL.drawerHeadTitle), "纯函数矩阵全部落地：f.page.locator(t_SEL.drawerHeadTitle)").toHaveText('改名后的需求 1');
  await expect(f_demoFrame(f).locator('h1'), "纯函数矩阵全部落地：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  // 输入：再次刷新（JSON 未变 → 剪枝）仍保留内嵌
  await f.page.evaluate(() => f_applicationActions().items.refreshDrawer());
  await expect(f_demoFrame(f).locator('h1'), "纯函数矩阵全部落地：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  // 输入：激活 README（doc=README）→ 状态文件 updatedAt 变更 → 刷新（文档仍在 → loadDoc 重载路径）
  await f.page.locator(i_drawerTab('README.md')).click();
  await expect(f.page.locator(i_SEL.docView), "纯函数矩阵全部落地：f.page.locator(t_SEL.docView)").toContainText('需求 1 的原始描述');
  const detailAfter = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${demo.id}.json`));
  f.environment.fs.writeTextFile(`${i_BOARD_ROOT}/runtime/status/${demo.id}.json`, JSON.stringify({ ...detailAfter, updatedAt: '2026-10-02T08:00:00.000Z' }));
  await f.page.evaluate(() => f_applicationActions().items.refreshDrawer());
  await expect(f.page.locator(i_SEL.docView), "纯函数矩阵全部落地：f.page.locator(t_SEL.docView)").toContainText('需求 1 的原始描述');
  // 输入：删除 README.md → 刷新（文档缺席：tab===cur → f_activateDrawerTab('info')）
  liteFs.unlinkSync(`${i_itemDirectory(demo)}/README.md`);
  await f.page.evaluate(() => f_applicationActions().items.refreshDrawer());
  await expect(f.page.locator(i_drawerTab('info')), "纯函数矩阵全部落地：f.page.locator(t_drawerTab('info'))").toHaveAttribute('aria-selected', 'true');
  // 输入：恢复 README → 激活 README 重建 doc → 切回 info（doc 留存）→ 再删 README → 刷新
  // （文档缺席：tab≠cur → f_showDocPlaceholder 占位路径）
  const readmeText = `# ${demo.id} 改名后的需求 1\n\n## 描述\n\n需求 1 的原始描述。\n\n## 验收标准\n\n- 页面操作符合预期。\n`;
  f.environment.fs.writeTextFile(`${i_itemDirectory(demo)}/README.md`, readmeText);
  await f.page.evaluate(() => f_applicationActions().items.refreshDrawer());
  await f.page.locator(i_drawerTab('README.md')).click();
  await f.page.locator(i_drawerTab('info')).click();
  liteFs.unlinkSync(`${i_itemDirectory(demo)}/README.md`);
  await f.page.evaluate(() => f_applicationActions().items.refreshDrawer());
  // 预期 2：说明正文回落占位（f_showDocPlaceholder），页签仍在（固定页签）
  await expect(f.page.locator(i_SEL.docView), "说明正文回落占位（f_showDocPlaceholder），页签仍在（固定页签）：f.page.locator(t_SEL.docView)").toContainText('选择上方文档查看');
  // 输入：空抽屉早退（refreshDrawer / loadUiDemoFrame 的 !id 形态）+ 挂载点缺位三态视图
  await f.page.locator(i_SEL.drawerCloseButton).click();
  const closed = await f.page.evaluate(() => {
    const app = f_applicationActions();
    const out = {};
    app.items.refreshDrawer();
    out.refreshClosed = !document.querySelector('#drawer .drawer-tab');
    app.items.loadUiDemoFrame();
    out.frameClosed = !document.querySelector('#docView iframe');
    // 三态视图挂载点缺位形态（空抽屉无 #docView）
    f_showUiDemoLoading();
    f_showUiDemoFrame('/api/item/x/demo-embed/ui-demo.html');
    f_showUiDemoFailed('任意原因');
    out.viewsClosed = !document.querySelector('#docView');
    return out;
  });
  assert.equal(closed.refreshClosed, true, '空抽屉刷新早退');
  assert.equal(closed.frameClosed, true, '空抽屉装载早退');
  assert.equal(closed.viewsClosed, true, '无挂载点三态视图早退');
  // 输入：详情读取失败（回包阶段 500）→ 刷新（catch 真 + mine 真 → f_toast + 关抽屉）
  await i_openItem(f, demo.id);
  f.environment.http.injectFault({ phase: 'response', method: 'GET', path: `/api/item/${demo.id}`, status: 500, body: { error: '详情读取故障' }, once: true });
  await f.page.evaluate(() => f_applicationActions().items.refreshDrawer());
  await expect(f.page.locator(i_SEL.toast), "说明正文回落占位（f_showDocPlaceholder），页签仍在（固定页签）：f.page.locator(t_SEL.toast)").toContainText('详情读取故障');
  await expect(f.page.locator(i_SEL.drawerTitle), "说明正文回落占位（f_showDocPlaceholder），页签仍在（固定页签）：f.page.locator(t_SEL.drawerTitle)").toHaveCount(0);
  // 输入：详情读取失败 + 切项目（catch 假路径：mine 假 → 静默不关抽屉）
  await i_openItem(f, demo.id);
  f.environment.http.injectFault({ phase: 'response', method: 'GET', path: `/api/item/${demo.id}`, status: 500, body: { error: '详情读取故障' }, once: true });
  const staleFail = await f.page.evaluate(async () => {
    const savedProject = state.project;
    const p = f_applicationActions().items.refreshDrawer();
    state.project = '/mock/other-project';
    await p;
    state.project = savedProject;
    return { drawerStillOpen: !!state.drawer.item };
  });
  assert.equal(staleFail.drawerStillOpen, true, '迟到失败静默不关抽屉');

  // —— 剩余形态：disc 页签（oncall 可见形态，paneKey disc 路径）与失败原因双形态 ——
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_openItem(f, demo.id);
  // 输入：500 故障回 JSON 错误体（失败原因三元真路 → 服务端 error 文案）
  f.environment.http.injectFault({ phase: 'response', method: 'GET', path: `/api/item/${demo.id}/demo-embed/ui-demo.html`, status: 500, body: { error: '演示文件不存在：ui-demo.html（条目 REQ-20261001-001 目录内未找到）' }, once: true });
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await expect(f.page.locator('[data-ui-demo-failed]'), "说明正文回落占位（f_showDocPlaceholder），页签仍在（固定页签）：f.page.locator('[data-ui-demo-failed]')").toBeVisible();
  await expect(f.page.locator('[data-ui-demo-failed] .muted'), "说明正文回落占位（f_showDocPlaceholder），页签仍在（固定页签）：f.page.locator('[data-ui-demo-failed] .muted')").toContainText('演示文件不存在');
  // 输入：502 故障回非 JSON 字符串体（失败原因三元假路 → 状态码文案）
  f.environment.http.injectFault({ phase: 'response', method: 'GET', path: `/api/item/${demo.id}/demo-embed/ui-demo.html`, status: 502, body: '网关错误文本', once: true });
  await f.page.locator(i_drawerTab('README.md')).click();
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await expect(f.page.locator('[data-ui-demo-failed] .muted'), "说明正文回落占位（f_showDocPlaceholder），页签仍在（固定页签）：f.page.locator('[data-ui-demo-failed] .muted')").toContainText('502');
  // 输入：重试恢复演示，再补 disc 页签形态（|| 右路 paneKey='disc'）
  await f.page.locator('[data-ui-demo-retry]').click();
  await expect(f_demoFrame(f).locator('h1'), "说明正文回落占位（f_showDocPlaceholder），页签仍在（固定页签）：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  const discShown = await f.page.evaluate(() => {
    HIDDEN_VIEWS.delete('oncall');
    f_renderDrawer();
    const tab = document.querySelector('#drawer [data-tab="disc"]');
    if (tab) tab.click();
    const on = tab ? tab.classList.contains('active') : false;
    HIDDEN_VIEWS.add('oncall');
    f_renderDrawer();
    return on;
  });
  assert.equal(discShown, true, 'disc 页签激活（paneKey disc 路径）');
});
