// BUG-20261208-006 切到「界面演示」后迟到的文档回包覆盖加载态和画面：回归用例（真实页面与
// 生产前后端，lite 链）。修复 ab44e75e 给 loadDoc 的 mine() 补页签复核——回包到达时文档区已归
// 「界面演示」或其他文档页签则丢弃；「基本信息」（与已随 REQ-20261201-005 移除入口的「讨论」）
// 页签不占文档区，仍放行渲染进隐藏文档区。修复提交已在分析基线内，人工确认（续跑答复 q1）本单
// 改为在现有修复之上补回归测试、按用例真实通过验收——本文件四例按 README 预期行为 EXPECT-01～03
// 全部绿灯执行（无红灯用例的声明与理由见条目 test-cases.md）。
// 覆盖面：加载提示形态（登记时的复现步骤）、演示画面已装载形态（design.md「未实测的一种情况」）、
// 切到已缓存文档页签的迟到回包（修复新增的拦截形态）、「基本信息」页签放行与预读保留（刻意不动
// 的既有路径）。说明回包迟到但目标是另一文档页签的既有形态由 SC-REQ-ROBUST-03 继续覆盖，本文件
// 不重复登记。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openReqBoard, i_boardData, i_item, i_itemDirectory } from '../../lib/lite-board.mjs';
import { i_SEL, i_openItem, i_drawerTab } from '../../lib/req-selectors.mjs';

// 单文件演示夹具：内联 CSS、无外网依赖（REQ-20260908-021 约定），标题固定便于断言演示画面在位
function f_makeDemoHtml(title) {
  return [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '<head><meta charset="utf-8"><title>界面演示</title>',
    '<style>body{font:14px/1.6 sans-serif;padding:16px}</style></head>',
    '<body>',
    `<h1>${title}</h1>`,
    '</body></html>',
  ].join('\n');
}
const f_DEMO_HTML = f_makeDemoHtml('演示标题');

// 播种一个带演示文件的条目（演示文件不是 .md，不进 docs 页签序列，走 seed 落盘）
const f_seedDemoItem = (it, html = f_DEMO_HTML) => i_boardData({
  items: [it],
  seed(fs) { fs.writeFileSync(`${i_itemDirectory(it)}/ui-demo.html`, html); },
});

const f_docPath = (id, name = 'README.md') => `/api/item/${id}/doc/${name}`;
const f_probePath = (id) => `/api/item/${id}/demo-embed/ui-demo.html`;
const f_docRequests = (f, id, name = 'README.md') => f.requests('GET', f_docPath(id, name));
const f_demoFrame = (f) => f.page.frameLocator('#docView iframe.ui-demo-frame');

/** 场景：登记时的复现步骤——说明回包迟到期间切到「界面演示」，加载提示在场时回包到达，
 * 提示不被顶掉，演示随后照常装载。
 * 输入：【数据】带演示文件条目；【接口】说明文档回包与演示预检回包各挂一道响应闸门；【界面】
 * 点说明页签后切「界面演示」，放行说明回包，再放行演示预检。
 * 预期：演示加载提示出现且在迟到回包到达后保持不变；文档区无说明正文、无内嵌画面；放行预检
 * 后演示照常装载；切回说明页签重新读取恰一次并渲染正文。
 * 单号：BUG-20261208-006。 */
test('SC-01 迟到的说明回包不顶掉界面演示加载提示', async function testDocLateResponseKeepsDemoLoading(t) {
  // 输入：带演示文件条目；说明文档回包与演示预检回包各挂一道响应闸门
  const demo = i_item(1);
  const f = await i_openReqBoard(t, f_seedDemoItem(demo));
  await i_openItem(f, demo.id);
  const readmeGate = Promise.withResolvers();
  const probeGate = Promise.withResolvers();
  f.environment.http.injectFault({ phase: 'response', method: 'GET', path: f_docPath(demo.id), wait: readmeGate.promise, once: true });
  const rmProbeGate = f.environment.http.injectFault({ phase: 'response', method: 'GET', path: f_probePath(demo.id), wait: probeGate.promise });
  // 输入：点说明页签（回包被闸门挂起），紧接着点「界面演示」页签
  await f.page.locator(i_drawerTab('README.md')).click();
  await expect.poll(() => f_docRequests(f, demo.id).length, { message: "说明读取已发出：() => f_docRequests(f, demo.id).length" }).toBe(1);
  await f.page.locator(i_drawerTab('ui-demo')).click();
  // 预期 1：演示加载提示出现（复现步骤第 3 步的现场）
  await expect(f.page.locator('[data-ui-demo-loading]'), "演示加载提示出现：f.page.locator('[data-ui-demo-loading]')").toHaveText('正在加载界面演示…');
  // 输入：放行迟到的说明回包（复现步骤第 4 步）
  readmeGate.resolve();
  await expect.poll(() => f_docRequests(f, demo.id).filter(r => r.response).length, { message: "说明回包已到达：() => f_docRequests(f, demo.id).filter(r => r.response).length" }).toBe(1);
  // 预期 2：加载提示保持不变——迟到的回包被丢弃（EXPECT-01）
  await expect(f.page.locator('[data-ui-demo-loading]'), "加载提示保持不变——迟到的回包被丢弃（EXPECT-01）：f.page.locator('[data-ui-demo-loading]')").toHaveText('正在加载界面演示…');
  // 预期 3：文档区无说明正文、无内嵌画面，页签仍选中界面演示
  await expect(f.page.locator(i_SEL.docView), "文档区无说明正文：f.page.locator(t_SEL.docView)").not.toContainText('原始描述');
  await expect(f.page.locator('#docView iframe'), "文档区无内嵌画面：f.page.locator('#docView iframe')").toHaveCount(0);
  await expect(f.page.locator(i_drawerTab('ui-demo')), "页签仍选中界面演示：f.page.locator(t_drawerTab('ui-demo'))").toHaveAttribute('aria-selected', 'true');
  // 输入：放行演示预检并撤闸
  probeGate.resolve();
  rmProbeGate();
  // 预期 4：演示照常装载——被丢弃的迟到回包不影响后续加载
  await expect(f_demoFrame(f).locator('h1'), "演示照常装载：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  // 输入：切回说明页签（说明闸门已消费，读取真实发出）
  await f.page.locator(i_drawerTab('README.md')).click();
  // 预期 5：重新读取恰一次并渲染说明正文——丢弃路径不写缓存、不毒化后续查看
  await expect.poll(() => f_docRequests(f, demo.id).length, { message: "重新读取恰一次：() => f_docRequests(f, demo.id).length" }).toBe(2);
  await expect(f.page.locator(i_SEL.docView), "重新渲染说明正文：f.page.locator(t_SEL.docView)").toContainText('原始描述');
});

/** 场景：design.md 记录的「未实测的一种情况」——迟到的说明回包到达时演示画面已经装载完成，
 * 画面保持不动、不被顶成说明正文。
 * 输入：【数据】带演示文件条目；【接口】仅说明文档回包挂响应闸门（演示预检放行）；【界面】
 * 点说明页签后切「界面演示」等画面装载完成，再放行说明回包。
 * 预期：演示画面保持——标题与内嵌都在，说明正文不顶掉画面；文档区无说明正文、页签仍选中
 * 界面演示；切回说明页签重新读取恰一次并渲染正文。
 * 单号：BUG-20261208-006。 */
test('SC-02 迟到的说明回包不顶掉已装载的演示画面', async function testDocLateResponseKeepsLoadedDemoFrame(t) {
  // 输入：带演示文件条目；仅说明文档回包挂闸门（演示预检放行，让画面先装载完成）
  const demo = i_item(1);
  const f = await i_openReqBoard(t, f_seedDemoItem(demo));
  await i_openItem(f, demo.id);
  const readmeGate = Promise.withResolvers();
  f.environment.http.injectFault({ phase: 'response', method: 'GET', path: f_docPath(demo.id), wait: readmeGate.promise, once: true });
  // 输入：点说明页签（回包挂起中）后切到「界面演示」，等演示画面装载完成
  await f.page.locator(i_drawerTab('README.md')).click();
  await expect.poll(() => f_docRequests(f, demo.id).length, { message: "说明读取已发出：() => f_docRequests(f, demo.id).length" }).toBe(1);
  await f.page.locator(i_drawerTab('ui-demo')).click();
  await expect(f_demoFrame(f).locator('h1'), "演示画面先装载完成：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  // 输入：放行迟到的说明回包
  readmeGate.resolve();
  await expect.poll(() => f_docRequests(f, demo.id).filter(r => r.response).length, { message: "说明回包已到达：() => f_docRequests(f, demo.id).filter(r => r.response).length" }).toBe(1);
  // 预期 1：演示画面保持——标题与内嵌都在，说明正文不得顶掉画面（EXPECT-01）
  await expect(f_demoFrame(f).locator('h1'), "演示画面保持——标题与内嵌都在（EXPECT-01）：f_demoFrame(f).locator('h1')").toHaveText('演示标题');
  await expect(f.page.locator('#docView iframe.ui-demo-frame'), "内嵌画面保持：f.page.locator('#docView iframe.ui-demo-frame')").toHaveCount(1);
  // 预期 2：文档区无说明正文，页签仍选中界面演示
  await expect(f.page.locator(i_SEL.docView), "文档区无说明正文：f.page.locator(t_SEL.docView)").not.toContainText('原始描述');
  await expect(f.page.locator(i_drawerTab('ui-demo')), "页签仍选中界面演示：f.page.locator(t_drawerTab('ui-demo'))").toHaveAttribute('aria-selected', 'true');
  // 输入：切回说明页签（闸门已消费，读取真实发出）
  await f.page.locator(i_drawerTab('README.md')).click();
  // 预期 3：重新读取恰一次并渲染说明正文——丢弃路径不写缓存、不毒化后续查看
  await expect.poll(() => f_docRequests(f, demo.id).length, { message: "重新读取恰一次：() => f_docRequests(f, demo.id).length" }).toBe(2);
  await expect(f.page.locator(i_SEL.docView), "重新渲染说明正文：f.page.locator(t_SEL.docView)").toContainText('原始描述');
});

/** 场景：切到已缓存的另一文档页签（无新请求、无读取序号变化）后说明回包迟到——修复前页签与
 * 序号复核都拦不住这类回包，会把说明正文顶进文档区；修复后按页签丢弃。视图停留在中间态
 * 「加载中…」是页签切换 unchanged 语义的既有行为（与本单修复无关，修复前同序样存在），不作为
 * 本单断言。
 * 输入：【数据】条目另有 design.md；【接口】说明文档回包挂响应闸门；【界面】先装载设计正文，
 * 点说明页签（回包挂起）再点回已缓存的设计页签，放行说明回包。
 * 预期：缓存命中不再发起请求（设计读取恰一次）；迟到回包放行后说明正文不渲染进文档区，选中
 * 页签保持设计。
 * 单号：BUG-20261208-006。 */
test('SC-03 切到已缓存文档页签后迟到的说明回包被丢弃', async function testDocLateResponseDroppedOnCachedTab(t) {
  // 输入：条目另有 design.md；先装载设计正文，再挂说明回包闸门
  const demo = i_item(1, { docs: { 'design.md': '# 设计回包独特词正文' } });
  const f = await i_openReqBoard(t, i_boardData({ items: [demo] }));
  await i_openItem(f, demo.id);
  await f.page.locator(i_drawerTab('design.md')).click();
  // 预期 1：设计正文先装载完成（建立已缓存页签的前置）
  await expect(f.page.locator(i_SEL.docView), "设计正文先装载完成：f.page.locator(t_SEL.docView)").toContainText('设计回包独特词正文');
  const readmeGate = Promise.withResolvers();
  f.environment.http.injectFault({ phase: 'response', method: 'GET', path: f_docPath(demo.id), wait: readmeGate.promise, once: true });
  // 输入：点说明页签（回包挂起中）再点回已缓存的设计页签
  await f.page.locator(i_drawerTab('README.md')).click();
  await expect.poll(() => f_docRequests(f, demo.id).length, { message: "说明读取已发出：() => f_docRequests(f, demo.id).length" }).toBe(1);
  await f.page.locator(i_drawerTab('design.md')).click();
  // 预期 2：缓存命中不再发起请求——设计读取恰一次（无读取序号变化，正是修复前拦不住的形态）
  await expect.poll(() => f.requests('GET', f_docPath(demo.id, 'design.md')).length, { message: "缓存命中不再发起请求：() => f.requests('GET', f_docPath(demo.id, 'design.md')).length" }).toBe(1);
  // 输入：放行迟到的说明回包
  readmeGate.resolve();
  await expect.poll(() => f_docRequests(f, demo.id).filter(r => r.response).length, { message: "说明回包已到达：() => f_docRequests(f, demo.id).filter(r => r.response).length" }).toBe(1);
  // 预期 3：说明正文不得渲染进文档区（修复前这里会顶出「原始描述」），选中页签保持设计（EXPECT-02）
  await expect(f.page.locator(i_SEL.docView), "说明正文不渲染（EXPECT-02）：f.page.locator(t_SEL.docView)").not.toContainText('原始描述');
  await expect(f.page.locator(i_drawerTab('design.md')), "选中页签保持设计：f.page.locator(t_drawerTab('design.md'))").toHaveAttribute('aria-selected', 'true');
});

/** 场景：「基本信息」页签不占文档区——说明回包在基本信息被选中时到达，仍按既有逻辑渲染进
 * 隐藏的文档区（预读保留，修复刻意放行的路径），切回说明页签直接命中缓存、不重新请求。
 * 输入：【接口】说明文档回包挂响应闸门；【界面】点说明页签（回包挂起）后切「基本信息」，放行
 * 回包，再切回说明页签。
 * 预期：基本信息页签保持选中、面板可见；回包渲染进隐藏文档区；切回说明页签正文立即可见且
 * 不重新请求（读取总数仍为 1）。
 * 单号：BUG-20261208-006。 */
test('SC-04 基本信息页签放行说明回包且预读保留', async function testInfoTabPassthroughPreservesDocPreread(t) {
  // 输入：默认条目（基本信息页签打开详情）；说明文档回包挂闸门
  const demo = i_item(1);
  const f = await i_openReqBoard(t, i_boardData({ items: [demo] }));
  await i_openItem(f, demo.id);
  const readmeGate = Promise.withResolvers();
  f.environment.http.injectFault({ phase: 'response', method: 'GET', path: f_docPath(demo.id), wait: readmeGate.promise, once: true });
  // 输入：点说明页签（回包挂起中）后切回「基本信息」
  await f.page.locator(i_drawerTab('README.md')).click();
  await expect.poll(() => f_docRequests(f, demo.id).length, { message: "说明读取已发出：() => f_docRequests(f, demo.id).length" }).toBe(1);
  await f.page.locator(i_drawerTab('info')).click();
  // 输入：放行说明回包（到达时基本信息正被选中）
  readmeGate.resolve();
  await expect.poll(() => f_docRequests(f, demo.id).filter(r => r.response).length, { message: "说明回包已到达：() => f_docRequests(f, demo.id).filter(r => r.response).length" }).toBe(1);
  // 预期 1：基本信息页签保持选中、面板可见；回包按原逻辑渲染进隐藏文档区（EXPECT-03）
  await expect(f.page.locator(i_drawerTab('info')), "基本信息页签保持选中：f.page.locator(t_drawerTab('info'))").toHaveAttribute('aria-selected', 'true');
  await expect(f.page.locator(i_SEL.drawerInfoPane), "基本信息面板可见：f.page.locator(t_SEL.drawerInfoPane)").toBeVisible();
  await expect(f.page.locator(i_SEL.docView), "回包渲染进隐藏文档区：f.page.locator(t_SEL.docView)").toContainText('原始描述');
  // 输入：切回说明页签
  await f.page.locator(i_drawerTab('README.md')).click();
  // 预期 2：直接命中预读缓存——不重新请求（读取总数仍为 1），正文立即可见
  await expect(f.page.locator(i_SEL.docView), "正文立即可见：f.page.locator(t_SEL.docView)").toContainText('原始描述');
  await expect.poll(() => f_docRequests(f, demo.id).length, { message: "不重新请求（读取总数仍为 1）：() => f_docRequests(f, demo.id).length" }).toBe(1);
});
