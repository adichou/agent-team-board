// REQ-20261107-003 条目详情「界面演示」内嵌页签浏览器功能用例：真实页面与生产前后端，lite 链。
// 覆盖面：页签按条目演示文件显隐（需求 / 独立 Bug / 存量归属 Bug，说明无链接仍显示）、内嵌
// iframe 加载态与演示内交互、沙箱隔离属性与服务端 CSP 头、失败态与重试、演示文件删除后回落
// 说明、条目切换内容隔离、中英文文案随语言切换。
// REQ-20261208-005 修订：不再经 page.evaluate 调用页面内部函数（refreshDrawer / f_applicationActions /
// f_activateDrawerTab / f_showUiDemo* / state.*）驱动分支——详情刷新一律走真实生产入口（重开详情、
// 后台轮询经周期 gate 逐轮推进）；迟到回调隔离保留「切页签」「关抽屉」两个真实用户竞态形态（预检
// 回包用响应闸门挂起），纯内部的时序守卫分支（并发 seq、切项目、守卫早退、挂载点缺位、空抽屉
// 早退）无法由真实操作构造，不单独要求界面覆盖（见条目 test-cases.md）；网络异常改经浏览器真实
// 离线（context.setOffline）触发；页签函数矩阵改为按真实数据与 DOM 断言。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openReqBoard, i_boardData, i_item, i_itemDirectory, i_runPollCycle } from '../../lib/lite-board.mjs';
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
 * 输入：【数据】带演示的需求 + 无演示的需求 + 带演示的独立 Bug + 带演示的存量归属 Bug（说明
 * 均无演示链接）；【界面】逐条打开详情看页签序列。
 * 预期：有演示文件的条目（需求 / 独立 Bug / 存量归属 Bug）页签显示且紧邻「说明」之后；无文件
 * 条目不显示也不留占位。
 * 单号：REQ-20261107-003。 */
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
  assert.deepEqual(tabs, ['info', 'README.md', 'ui-demo', 'design.md', 'cases', 'test-report.md'],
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
 * 演示内按钮 / 输入交互可用。
 * 输入：【数据】带演示条目，demo-embed 预检响应挂起闸门；【界面】点「界面演示」页签，放行后
 * 在演示内操作输入与按钮。
 * 预期：加载期间「正在加载界面演示」可见；放行后演示以 iframe 内嵌展示；演示内输入与按钮交互
 * 可用。
 * 单号：REQ-20261107-003。 */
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
 * 服务端响应 CSP frame-ancestors 'self' 且 nosniff / no-store。
 * 输入：【界面】带演示条目点「界面演示」页签装载内嵌；【接口】同源直调 demo-embed 回包。
 * 预期：iframe sandbox 允许脚本 / 表单 / 弹窗、无 allow-same-origin 与 allow-top-navigation；
 * 服务端 CSP frame-ancestors 'self'、nosniff、no-store。
 * 单号：REQ-20261107-003。 */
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
 * 内容；失败不残留空白或旧演示画面。
 * 输入：【接口】预检回包注入 500 JSON 错误；【界面】点「界面演示」页签后点「重试」。
 * 预期：失败态保留页签并显示失败标题 + 原因 + 重试、不残留 iframe；重试成功恢复演示内容、
 * 失败区不再残留。
 * 单号：REQ-20261107-003。 */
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

/** 场景：停留在「界面演示」页签时演示文件被删除：重开详情后页签移除并回到「说明」页签
 * （说明内容展示），不残留旧演示画面。
 * 输入：【数据】带演示条目进入演示页签等画面出现后删除演示文件；【界面】关闭抽屉重开详情，
 * 点「说明」页签。
 * 预期：演示页签移除、不残留旧演示画面；说明页签可达并展示正文。
 * 单号：REQ-20261107-003。 */
test('SC-DEMO-TAB-06 演示文件删除后刷新回落说明', async function test_SC_DEMO_TAB_06_演示文件删除后刷新回落说明(t) {
  // 输入：带演示条目，进入演示页签等 iframe 出现，随后删除演示文件
  const demo = i_item(1);
  const f = await i_openReqBoard(t, f_seedDemo(demo));
  await i_openItem(f, demo.id);
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await expect(f_demoFrame(f).locator('h1'), "SC-DEMO-TAB-06 演示文件删除后刷新回落说明：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  liteFs.unlinkSync(`${i_itemDirectory(demo)}/ui-demo.html`);
  // 输入：重开详情（真实用户操作：关抽屉再打开；删除文件后的详情刷新同样由重开/轮询触发，
  // REQ-20261208-005 起不再直调页面内部 refreshDrawer）
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_openItem(f, demo.id);
  // 预期 1：演示页签移除（重开后的落点页签随重开语义，不再停留在已删除的演示）
  await expect(f.page.locator(i_drawerTab('ui-demo')), "页签移除并回到「说明」页签，说明内容展示：f.page.locator(t_drawerTab('ui-demo'))").toHaveCount(0);
  // 预期 2：不残留已删除文件的旧演示画面
  await expect(f.page.locator('#docView iframe'), "不残留已删除文件的旧演示画面：f.page.locator('#docView iframe')").toHaveCount(0);
  // 输入：点「说明」页签（说明内容展示）
  await f.page.locator(i_drawerTab('README.md')).click();
  // 预期 3：说明页签可正常进入并展示正文
  await expect(f.page.locator(i_drawerTab('README.md')), "页签移除并回到「说明」页签，说明内容展示：f.page.locator(t_drawerTab('README.md'))").toHaveAttribute('aria-selected', 'true');
  await expect(f.page.locator(i_SEL.docView), "页签移除并回到「说明」页签，说明内容展示：f.page.locator(t_SEL.docView)").toContainText('需求 1 的原始描述');
});

/** 场景：条目间切换页签显隐与演示内容各自正确，不出现上一条目的画面；说明页签往返切换正常。
 * 输入：【数据】演示需求 + 无演示需求 + 演示独立 Bug（画面不同）；【界面】说明 ↔ 界面演示
 * 往返，再在三条目间切换。
 * 预期：各条目页签显隐与演示内容各自正确、不出现上一条目画面；说明往返切换正常。
 * 单号：REQ-20261107-003。 */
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

/** 场景：新增文案（页签 / 加载中 / 失败 / 重试）中英文随语言切换正确。
 * 输入：【界面】带演示条目切英文后走加载 / 失败 / 重试各态，再切回中文。
 * 预期：页签、加载中、失败标题、重试文案随语言切换正确（失败原因保留服务端原文）。
 * 单号：REQ-20261107-003。 */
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

// ---------- 页签形态矩阵与迟到回调隔离（REQ-20261208-005 修订为真实入口驱动） ----------

/** 场景：页签形态矩阵与迟到回调隔离——页签序列按真实条目数据（licenses / uiDemo 各 T/F）在 DOM
 * 断言；f_activateDrawerTab 自然路径矩阵（演示 / 文档 loading / unchanged / cached / 结构化
 * loading / 缺席空态）真实点击执行；预检在途时「切页签」「关抽屉」两个真实竞态不落新画面；
 * 网络异常（浏览器真实离线）给失败态；详情刷新走后台轮询（周期 gate 逐轮推进）。
 * 输入：【数据】覆盖页签形态的条目矩阵（licenses / uiDemo 各 T、F）+ 演示条目，轮询由暂停的
 * 页面时钟逐轮推进；【界面】逐形态打开详情切页签、删除演示后重开详情、注入离线与预检竞态。
 * 预期：页签序列随真实数据在 DOM 断言；各激活路径真实执行到对应形态；竞态不落新画面；离线给
 * 失败态；删除演示后重开回落说明页签。
 * 单号：REQ-20261107-003。 */
test('COV-DEMO-TAB-01 页签形态矩阵、迟到回调隔离与失败形态', { timeout: 240_000 }, async function test_COV_DEMO_TAB_01_页签形态矩阵_迟到回调隔离与失败形态(t) {
  // 输入：覆盖页签形态的条目矩阵（licenses / uiDemo 各 T、F 与 docs 缺省右路；自测报告固定展示）
  // + 演示条目；轮询由预装暂停的页面时钟驱动（REQ-20261208-006），数据变更后的详情刷新逐轮确定性推进
  const demo = i_item(1, { docs: f_FULL_DOCS }); // 全文档 + 演示（三条件全真）
  const bare = i_item(2); // 仅 README（三条件全假）
  const demoOnly = i_item(3); // 仅演示（uiDemo 真、licenses/report 假）
  const f = await i_openReqBoard(t, i_boardData({
    items: [demo, bare, demoOnly],
    pageClock: true,
    seed(fs) {
      fs.writeFileSync(`${i_itemDirectory(demo)}/ui-demo.html`, f_DEMO_HTML);
      fs.writeFileSync(`${i_itemDirectory(demoOnly)}/ui-demo.html`, f_DEMO_HTML);
    },
  }));

  // —— 页签形态矩阵（DOM 断言）：licenses 与 uiDemo 全真形态；其余三形态已由 SC-DEMO-TAB-01/02
  // 与 SC-REQ-TABSROW-02 的 DOM 断言覆盖（docs 缺省右路与演示缺失序列）——
  await i_openItem(f, demo.id);
  const allTrueTabs = await f.page.locator('#drawer .drawer-tab').evaluateAll(els => els.map(el => el.dataset.tab));
  // 预期 1：全条件真时固定页签和条件页签均依序展示
  assert.deepEqual(allTrueTabs, ['info', 'README.md', 'ui-demo', 'design.md', 'licenses.md', 'cases', 'test-report.md'],
    `licenses 与演示同时在场时页签应依序展示：${allTrueTabs.join(' → ')}`);

  // —— f_activateDrawerTab 自然路径矩阵：演示（首次）/ 文档 loading / unchanged / cached /
  // 结构化 loading / 缺席空态（cases / design 两种路径）——
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await expect(f_demoFrame(f).locator('h1'), "页签形态矩阵（DOM 断言）：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  await f.page.locator(i_drawerTab('design.md')).click();
  await expect(f.page.locator(i_SEL.docView), "页签形态矩阵（DOM 断言）：f.page.locator(t_SEL.docView)").toContainText('设计正文独特词');
  await f.page.locator(i_drawerTab('design.md')).click(); // unchanged
  await f.page.locator(i_drawerTab('README.md')).click(); // cached（README 已在缓存）
  await expect(f.page.locator(i_SEL.docView), "页签形态矩阵（DOM 断言）：f.page.locator(t_SEL.docView)").toContainText('需求 1 的原始描述');
  await f.page.locator(i_drawerTab('cases')).click(); // 结构化 loading 尾路
  await expect(f.page.locator(i_SEL.docView), "页签形态矩阵（DOM 断言）：f.page.locator(t_SEL.docView)").toContainText('用例正文独特词');
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_openItem(f, demoOnly.id);
  await f.page.locator(i_drawerTab('cases')).click(); // 结构化缺 backing → 明确空态
  await expect(f.page.locator('[data-cases-empty]'), "页签形态矩阵（DOM 断言）：f.page.locator('[data-cases-empty]')").toHaveText('暂无测试用例文档');
  await f.page.locator(i_drawerTab('design.md')).click(); // 缺文档占位
  await expect(f.page.locator(i_SEL.docView), "页签形态矩阵（DOM 断言）：f.page.locator(t_SEL.docView)").toContainText('尚未创建，开发阶段补充。');

  // —— 演示删除回落：删除文件 → 重开详情 → 演示页签移除、说明页签可达（SC-DEMO-TAB-06 同口径）——
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await expect(f_demoFrame(f).locator('h1'), "页签形态矩阵（DOM 断言）：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  liteFs.unlinkSync(`${i_itemDirectory(demoOnly)}/ui-demo.html`);
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_openItem(f, demoOnly.id);
  await expect(f.page.locator(i_drawerTab('ui-demo')), "页签形态矩阵（DOM 断言）：f.page.locator(t_drawerTab('ui-demo'))").toHaveCount(0);
  await f.page.locator(i_drawerTab('README.md')).click();
  await expect(f.page.locator(i_SEL.docView), "页签形态矩阵（DOM 断言）：f.page.locator(t_SEL.docView)").toContainText('需求 3 的原始描述');

  // —— 迟到回调隔离形态一（真实竞态）：预检回包挂起期间切走页签 → tab 复核隔离，放行后不落新画面 ——
  await i_openItem(f, demo.id);
  let releaseProbe;
  const probeGate = new Promise((resolve) => { releaseProbe = resolve; });
  const removeProbeGate = f.environment.http.injectFault({
    phase: 'response', method: 'GET', path: `/api/item/${demo.id}/demo-embed/ui-demo.html`,
    wait: probeGate, once: true,
  });
  // 输入：在「基本信息」页签点「界面演示」（预检被闸门挂起、加载态出现），随后真实点击切回「基本信息」
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await f.page.locator('[data-ui-demo-loading]').waitFor({ timeout: 5000 });
  await f.page.locator(i_drawerTab('info')).click();
  releaseProbe();
  removeProbeGate();
  // 预期 2：切页签后迟到的预检被隔离——不落新画面（最终停在基本信息页签、无内嵌；演示页签
  // 不处于选中态，隐藏的文档面板里的加载残片由页面按窗格切换语义保留，不再有后续装载）
  await expect(f.page.locator('#docView iframe.ui-demo-frame'), '切页签后迟到的预检不得落新画面').toHaveCount(0);
  await expect(f.page.locator(i_drawerTab('info')), '切页签后应停留在基本信息页签').toHaveAttribute('aria-selected', 'true');
  await expect(f.page.locator(i_drawerTab('ui-demo')), '演示页签不应处于选中态').toHaveAttribute('aria-selected', 'false');
  // 输入：重新点「界面演示」（预检已放行、闸门已撤）→ 正常装载，无卡死
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await expect(f_demoFrame(f).locator('h1'), '被隔离的迟到预检不得影响后续正常装载').toHaveText('演示标题');

  // —— 迟到回调隔离形态三（真实竞态）：预检回包挂起期间关闭抽屉 → 换代隔离，重开无残留 ——
  // 闸门先于点击装好（不设 once）：加载态只在预检未回包时存在，是会一闪而过的过渡态；
  // 闸门后装或只挂一次，都可能被「未被挂起的那次预检」抢先回包，负载高时就等不到加载态
  let releaseProbe2;
  const probeGate2 = new Promise((resolve) => { releaseProbe2 = resolve; });
  const removeProbeGate2 = f.environment.http.injectFault({
    phase: 'response', method: 'GET', path: `/api/item/${demo.id}/demo-embed/ui-demo.html`,
    wait: probeGate2,
  });
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await f.page.locator('[data-ui-demo-loading]').waitFor({ timeout: 5000 });
  await f.page.locator(i_SEL.drawerCloseButton).click();
  releaseProbe2();
  removeProbeGate2();
  // 预期 3：关抽屉后迟到的预检被隔离——抽屉保持关闭（无报错弹层），无新画面
  await expect(f.page.locator(i_SEL.drawerTitle), '关抽屉后迟到预检不得重开抽屉').toHaveCount(0);
  await expect(f.page.locator('#docView iframe.ui-demo-frame'), '关抽屉后迟到预检不得落画面').toHaveCount(0);

  // —— 网络异常（浏览器真实离线）→ 失败态；恢复在线后重试装载成功 ——
  await i_openItem(f, demo.id);
  await f.context.setOffline(true);
  await f.page.locator(i_drawerTab('ui-demo')).click();
  // 预期 4：网络异常给失败态
  await expect(f.page.locator('[data-ui-demo-failed]'), '网络异常应给失败态').toBeVisible();
  await f.context.setOffline(false);
  // 输入：恢复在线后重试（重新激活页签触发装载）
  await f.page.locator(i_drawerTab('README.md')).click();
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await expect(f_demoFrame(f).locator('h1'), '恢复在线后重新装载应显示演示').toHaveText('演示标题');

  // —— refreshDrawer 形态（经后台轮询真实触发：数据变更 + 周期 gate 推进一轮）——
  // 输入：标题变更写状态文件 → 推进一轮轮询（演示页签仍在 → 重新预检装载）
  const detailNow = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${demo.id}.json`));
  f.environment.fs.writeTextFile(`${i_BOARD_ROOT}/runtime/status/${demo.id}.json`, JSON.stringify({ ...detailNow, title: '改名后的需求 1' }));
  await i_runPollCycle(f);
  // 预期 5：详情刷新后标题与内嵌同步更新
  await expect(f.page.locator(i_SEL.drawerHeadTitle), '轮询刷新后详情标题应更新').toHaveText('改名后的需求 1');
  await expect(f_demoFrame(f).locator('h1'), '演示页签在详情刷新后应重新装载').toHaveText('演示标题');
  // 输入：改另一条目的数据（本条详情 JSON 未变）→ 再推进一轮（轮询仍刷新详情：签名相同 → 剪枝）
  const bareNow = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${bare.id}.json`));
  f.environment.fs.writeTextFile(`${i_BOARD_ROOT}/runtime/status/${bare.id}.json`, JSON.stringify({ ...bareNow, title: '无关条目改名' }));
  await i_runPollCycle(f);
  // 预期 6：详情载荷未变的刷新按剪枝处理——内嵌保持，不被重建或清空
  await expect(f_demoFrame(f).locator('h1'), '载荷未变的刷新应剪枝并保留内嵌').toHaveText('演示标题');
  // 输入：重开详情落到说明页签 → 状态文件 updatedAt 变更 → 推进一轮（文档仍在 → 重载路径）
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_openItem(f, demo.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  await expect(f.page.locator(i_SEL.docView), "页签形态矩阵（DOM 断言）：f.page.locator(t_SEL.docView)").toContainText('需求 1 的原始描述');
  const detailAfter = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${demo.id}.json`));
  f.environment.fs.writeTextFile(`${i_BOARD_ROOT}/runtime/status/${demo.id}.json`, JSON.stringify({ ...detailAfter, updatedAt: '2026-10-02T08:00:00.000Z' }));
  await i_runPollCycle(f);
  // 预期 7：文档仍在 → 刷新后重载说明正文
  await expect(f.page.locator(i_SEL.docView), '文档仍在时刷新应重载说明正文').toContainText('需求 1 的原始描述');
  // 输入：删除 README.md，同一轮补一处状态文件变更（仅删文档不改 /api/board 签名——docs 不进
  // 看板载荷，签名不变则轮询剪枝、抽屉不刷新）→ 推进一轮：签名真实变化 → 轮询触发详情刷新 →
  // 详情 docs 不再含 README.md → 当前页签（README）回落基本信息
  const f_touchBare = (marker) => {
    const bareNow = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${bare.id}.json`));
    f.environment.fs.writeTextFile(`${i_BOARD_ROOT}/runtime/status/${bare.id}.json`, JSON.stringify({ ...bareNow, title: `无关条目改名 ${marker}` }));
  };
  liteFs.unlinkSync(`${i_itemDirectory(demo)}/README.md`);
  f_touchBare('A');
  await i_runPollCycle(f);
  await expect(f.page.locator(i_drawerTab('info')), '文档缺席时当前页签应回落基本信息').toHaveAttribute('aria-selected', 'true');
  // 输入：恢复 README，同一轮补状态文件变更（重开抽屉的 item.docs 也要靠轮询刷新才会含 README）
  // → 激活 README 重建 doc → 切回基本信息（doc 留存）→ 再删 README，同一轮再补一处状态文件变更
  // → 推进一轮（签名变化 → 详情刷新：文档缺席且当前页签不同 → 说明正文回落占位）
  const readmeText = `# ${demo.id} 改名后的需求 1\n\n## 描述\n\n需求 1 的原始描述。\n\n## 验收标准\n\n- 页面操作符合预期。\n`;
  f.environment.fs.writeTextFile(`${i_itemDirectory(demo)}/README.md`, readmeText);
  f_touchBare('B');
  await i_runPollCycle(f);
  await f.page.locator(i_drawerTab('README.md')).click();
  await f.page.locator(i_drawerTab('info')).click();
  liteFs.unlinkSync(`${i_itemDirectory(demo)}/README.md`);
  f_touchBare('C');
  await i_runPollCycle(f);
  // 预期 8：说明正文回落占位，页签仍在（固定页签）
  await expect(f.page.locator(i_SEL.docView), '文档缺席且页签不同时应回落占位').toContainText('选择上方文档查看');
  // 输入：详情读取失败（回包阶段 500）→ 推进一轮轮询触发详情刷新（catch → toast + 关抽屉）
  await i_openItem(f, demo.id);
  f.environment.http.injectFault({ phase: 'response', method: 'GET', path: `/api/item/${demo.id}`, status: 500, body: { error: '详情读取故障' }, once: true });
  const failNow = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${bare.id}.json`));
  f.environment.fs.writeTextFile(`${i_BOARD_ROOT}/runtime/status/${bare.id}.json`, JSON.stringify({ ...failNow, title: '无关条目再次改名' }));
  await i_runPollCycle(f);
  // 预期 9：详情读取失败如实提示并关闭抽屉
  await expect(f.page.locator(i_SEL.toast), '详情读取失败应如实提示').toContainText('详情读取故障');
  await expect(f.page.locator(i_SEL.drawerTitle), '详情读取失败应关闭抽屉').toHaveCount(0);

  // —— 纯内部时序守卫分支（不单独要求界面覆盖，原断言意图说明）——
  // 并发 seq 复核（同页签双预检）、详情刷新期间切项目复核、loadUiDemoFrame 的 item 空 / 无演示 /
  // 非演示页签守卫早退、refreshDrawer 空抽屉早退、三态视图挂载点缺位早退：这些分支需要把页面
  // 内部状态（state.project / state.drawer.item / state.drawer.tab）改写到与真实操作矛盾的中间
  // 值、或在抽屉关闭后直调内部方法才能构造，真实用户操作无法到达；按 REQ-20261208-005 不改
  // 页面内部状态、不给页面新增对外接口，本轮起不在界面用例里覆盖（断言意图保留于本说明）。
  // 迟到失败的「切项目静默」形态同上（需切项目竞态）。

  // —— 剩余形态：失败原因双形态（disc 页签形态随 REQ-20261201-005 删除讨论模块一并移除） ——
  // （抽屉已被预期 9 的详情读取失败关闭：直接重开，无需再点关闭）
  await i_openItem(f, demo.id);
  // 输入：500 故障回 JSON 错误体（失败原因真路 → 服务端 error 文案）
  f.environment.http.injectFault({ phase: 'response', method: 'GET', path: `/api/item/${demo.id}/demo-embed/ui-demo.html`, status: 500, body: { error: '演示文件不存在：ui-demo.html（条目 REQ-20261001-001 目录内未找到）' }, once: true });
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await expect(f.page.locator('[data-ui-demo-failed]'), "说明正文回落占位（f_showDocPlaceholder），页签仍在（固定页签）：f.page.locator('[data-ui-demo-failed]')").toBeVisible();
  await expect(f.page.locator('[data-ui-demo-failed] .muted'), "说明正文回落占位（f_showDocPlaceholder），页签仍在（固定页签）：f.page.locator('[data-ui-demo-failed] .muted')").toContainText('演示文件不存在');
  // 输入：502 故障回非 JSON 字符串体（失败原因假路 → 状态码文案）
  f.environment.http.injectFault({ phase: 'response', method: 'GET', path: `/api/item/${demo.id}/demo-embed/ui-demo.html`, status: 502, body: '网关错误文本', once: true });
  await f.page.locator(i_drawerTab('README.md')).click();
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await expect(f.page.locator('[data-ui-demo-failed] .muted'), "说明正文回落占位（f_showDocPlaceholder），页签仍在（固定页签）：f.page.locator('[data-ui-demo-failed] .muted')").toContainText('502');
  // 输入：重试恢复演示
  await f.page.locator('[data-ui-demo-retry]').click();
  await expect(f_demoFrame(f).locator('h1'), "说明正文回落占位（f_showDocPlaceholder），页签仍在（固定页签）：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
});
