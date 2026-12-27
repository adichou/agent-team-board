// 需求详情富文本（Status Board「需求」模块）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：官方本地 Mermaid 库真实渲染图表与文档缓存重开不重复
// 读取、非法 Mermaid 输入降级为源码与可读错误提示且不失去页面操作能力。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openItem, i_SEL, i_drawerTab } from '../../lib/req-selectors.mjs';
import { i_openReqBoard } from '../../lib/lite-board.mjs';
import { i_boardData, i_item } from '../../lib/lite-board.mjs';

/** 场景：官方本地 Mermaid 库渲染图表并从文档缓存重开，图表配色随看板深浅色外观自适应（每次渲染现读外观）。
 * 输入：【数据】design.md 含 flowchart 图的条目；【界面】打开设计页签，切走再切回，切换系统
 * 深浅色外观后重开页签。
 * 预期：真实 vendor 懒加载后生成 SVG 且含图内文本；缓存重开无重复容器、文档不重复读取；深色
 * 外观下重渲染取深色主题（渲染产物随外观变化）。
 * 单号：REQ-20261025-001（来源 md-rich-rules.mjs#L3-3、L3-6）；REQ-20260923-003（来源
 * req-20260923-003.test.mjs）。 */
test('SC-REQ-RICH-02 Mermaid真实渲染与缓存重开', async function test_SC_REQ_RICH_02_Mermaid真实渲染与缓存重开(t) {
  // 输入：条目 design.md 含 flowchart TD 的 A 到 B 图；打开设计页签
  const a = i_item(1, { docs: { 'design.md': '# 图表\n\n```mermaid\nflowchart TD\n  A[开始] --> B[结束]\n```\n' } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('design.md')).click();
  // 预期 1：真实 vendor 懒加载后生成 SVG 且含图内文本
  await expect(f.page.locator(`${i_SEL.docView} .md-mermaid svg`), "真实 vendor 懒加载后生成 SVG 且含图内文本：f.page.locator(`${t_SEL.docView} .md-mermaid svg`)").toHaveCount(1, { timeout: 15_000 });
  await expect(f.page.locator(`${i_SEL.docView} .md-mermaid`), "真实 vendor 懒加载后生成 SVG 且含图内文本：f.page.locator(`${t_SEL.docView} .md-mermaid`)").toContainText('开始');
  // 输入：切「信息」页签再切回设计
  await f.page.locator(i_drawerTab('info')).click();
  await f.page.locator(i_drawerTab('design.md')).click();
  // 预期 2：重开无重复容器或源码裸块，文档缓存不重复读取
  await expect(f.page.locator(`${i_SEL.docView} .md-mermaid svg`), "重开无重复容器或源码裸块，文档缓存不重复读取：f.page.locator(`${t_SEL.docView} .md-mermaid svg`)").toHaveCount(1);
  assert.equal(f.requests('GET', `/api/item/${a.id}/doc/design.md`).length, 1, '文档缓存重开不重复读取');
  // 输入：记录浅色外观的渲染产物，切换系统外观为深色后重渲染
  const lightSvg = await f.page.locator(`${i_SEL.docView} .md-mermaid svg`).first().evaluate(el => el.outerHTML);
  await f.page.emulateMedia({ colorScheme: 'dark' });
  await f.page.locator(i_drawerTab('info')).click();
  await f.page.locator(i_drawerTab('design.md')).click();
  // 预期 3：深色外观下重渲染取深色主题（同图渲染产物随外观切换变化）
  await expect(f.page.locator(`${i_SEL.docView} .md-mermaid svg`), "深色外观下重渲染取深色主题（同图渲染产物随外观切换变化）：f.page.locator(`${t_SEL.docView} .md-mermaid svg`)").toHaveCount(1, { timeout: 15_000 });
  const darkSvg = await f.page.locator(`${i_SEL.docView} .md-mermaid svg`).first().evaluate(el => el.outerHTML);
  assert.notEqual(darkSvg, lightSvg, '深浅色外观切换后 Mermaid 渲染配色应随外观自适应');
});

/** 场景：非法 Mermaid 输入降级为源码与错误提示。
 * 输入：【数据】design.md 含无法解析的 mermaid 文本的条目；【界面】打开设计文档。
 * 预期：真实库拒绝后给出可读失败原因并保留源码；页面不失去操作能力（抽屉可正常关闭）。
 * 单号：REQ-20261025-001（来源 md-rich-rules.mjs#L3-4）。 */
test('SC-REQ-RICH-03 Mermaid解析失败源码回退', async function test_SC_REQ_RICH_03_Mermaid解析失败源码回退(t) {
  // 输入：条目 design.md 含无法解析的 mermaid 文本；打开设计文档
  const a = i_item(1, { docs: { 'design.md': '# 非法图\n\n```mermaid\nthis is not a valid diagram\n```\n' } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('design.md')).click();
  // 预期 1：真实库拒绝后给出可读失败原因并保留源码
  await expect(f.page.locator(i_SEL.docView), "真实库拒绝后给出可读失败原因并保留源码：f.page.locator(t_SEL.docView)").toContainText(/图表.*失败|渲染失败/, { timeout: 15_000 });
  await expect(f.page.locator(`${i_SEL.docView} pre`), "真实库拒绝后给出可读失败原因并保留源码：f.page.locator(`${t_SEL.docView} pre`)").toContainText('this is not a valid diagram');
  // 预期 2：不让页面失去操作能力——抽屉可正常关闭
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await expect(f.page.locator(i_SEL.drawerTitle), "不让页面失去操作能力——抽屉可正常关闭：f.page.locator(t_SEL.drawerTitle)").toHaveCount(0);
});

/**
 * 场景：大写Mermaid围栏、PlantUML降级和普通代码块共存，缓存重开不重复包裹。
 * 输入：【文件】设计文档含MERMAID图、plantuml源码及普通JavaScript；【界面】开设计、切信息再返回、切语言往返。
 * 预期：真实Mermaid生成一张SVG，PlantUML有提示及原源码，普通代码原样；重开各容器数量不增、不重复读文档、零业务写。
 * 单号：REQ-20261031-004；来源md-rich-rules.mjs#L3-3、L3-5、L3-6、L3-7。
 */
test('SC-REQ-RICH-04 大写图表降级与普通代码共存', async function test_SC_REQ_RICH_04_大写图表降级与普通代码共存(t) {
  // 输入：【文件】设计文档含MERMAID图、plantuml源码及普通JavaScript；【界面】开设计、切信息再返回、切语言往返。
  const a = i_item(1, { docs: { 'design.md': '# 图表矩阵\n\n```MERMAID\nflowchart TD\n  A[开始] --> B[结束]\n```\n\n```plantuml\n@startuml\nAlice -> Bob: hello\n@enduml\n```\n\n```javascript\nconst x = "<b>用户代码</b>";\n```\n' } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const errors = [], collect = error => errors.push(error.message);
  f.page.on('pageerror', collect); t.after(() => f.page.off('pageerror', collect));
  await i_openItem(f, a.id); await f.page.locator(i_drawerTab('design.md')).click();
  for (let pass = 0; pass < 2; pass++) {
    await expect(f.page.locator(`${i_SEL.docView} .md-mermaid svg`), "SC-REQ-RICH-04 大写图表降级与普通代码共存：f.page.locator(`${t_SEL.docView} .md-mermaid svg`)").toHaveCount(1, { timeout: 15_000 });
    await expect(f.page.locator(`${i_SEL.docView} .md-diagram-fallback`), "SC-REQ-RICH-04 大写图表降级与普通代码共存：f.page.locator(`${t_SEL.docView} .md-diagram-fallback`)").toHaveCount(1);
    await expect(f.page.locator(`${i_SEL.docView} .md-diagram-note`), "SC-REQ-RICH-04 大写图表降级与普通代码共存：f.page.locator(`${t_SEL.docView} .md-diagram-note`)").toContainText('PlantUML');
    await expect(f.page.locator(`${i_SEL.docView} [data-md-keep]`), "SC-REQ-RICH-04 大写图表降级与普通代码共存：f.page.locator(`${t_SEL.docView} [data-md-keep]`)").toHaveText('@startuml\nAlice -> Bob: hello\n@enduml');
    await expect(f.page.locator(`${i_SEL.docView} code.language-javascript`), "SC-REQ-RICH-04 大写图表降级与普通代码共存：f.page.locator(`${t_SEL.docView} code.language-javascript`)").toHaveText('const x = "<b>用户代码</b>";');
    await expect(f.page.locator(`${i_SEL.docView} code b`), "SC-REQ-RICH-04 大写图表降级与普通代码共存：f.page.locator(`${t_SEL.docView} code b`)").toHaveCount(0);
    await f.page.locator(i_drawerTab('info')).click(); await f.page.locator(i_drawerTab('design.md')).click();
  }
  assert.equal(f.requests('GET', `/api/item/${a.id}/doc/design.md`).length, 1, '重开应复用原文缓存');
  await f.page.locator(i_SEL.drawerCloseButton).click(); await expect(f.page.locator(i_SEL.drawerTitle), "SC-REQ-RICH-04 大写图表降级与普通代码共存：f.page.locator(t_SEL.drawerTitle)").toHaveCount(0);
  assert.deepEqual(errors, [], '图表、普通代码及关闭后的无文档容器均不能使页面抛错');
  assert.equal(f.requests('POST', /./).length, 0, '渲染及重开不能修改文档');
});

/**
 * 场景：Mermaid库加载失败后回退源码，重开不重复包裹，页面其他文档仍可用。
 * 输入：【文件】合法Mermaid设计图及普通说明；【网络】浏览器脚本资源真实请求中断；【界面】打开图表后切说明再返回。
 * 预期：可读库加载失败提示、源码只保留一份，文档可切换、关闭可用，不发业务写请求。
 * 单号：REQ-20261031-004；来源md-rich-rules.mjs#L3-4、L3-6。
 */
test('SC-REQ-RICH-05 图表资源失败回退与重开', async function test_SC_REQ_RICH_05_图表资源失败回退与重开(t) {
  // 输入：【文件】合法Mermaid设计图及普通说明；【网络】浏览器脚本资源真实请求中断；【界面】打开图表后切说明再返回。
  const a = i_item(1, { docs: { 'design.md': '# 图\n\n```mermaid\nflowchart TD\n A --> B\n```\n' } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const remove = await f.environment.http.injectFault({ method: 'GET', path: '/mermaid.min.js', phase: 'response', status: 503, body: '图表资源离线', once: true });
  try {
    await i_openItem(f, a.id); await f.page.locator(i_drawerTab('design.md')).click();
    await expect(f.page.locator(i_SEL.docView), "SC-REQ-RICH-05 图表资源失败回退与重开：f.page.locator(t_SEL.docView)").toContainText('Mermaid 渲染库加载失败');
    await expect(f.page.locator(`${i_SEL.docView} [data-md-keep]`), "SC-REQ-RICH-05 图表资源失败回退与重开：f.page.locator(`${t_SEL.docView} [data-md-keep]`)").toHaveCount(1);
    await expect(f.page.locator(`${i_SEL.docView} pre`), "SC-REQ-RICH-05 图表资源失败回退与重开：f.page.locator(`${t_SEL.docView} pre`)").toHaveText('flowchart TD\n A --> B');
    await f.page.locator(i_drawerTab('README.md')).click(); await expect(f.page.locator(i_SEL.docView), "SC-REQ-RICH-05 图表资源失败回退与重开：f.page.locator(t_SEL.docView)").toContainText(a.title);
    await f.page.locator(i_drawerTab('design.md')).click();
    await expect(f.page.locator(`${i_SEL.docView} .md-diagram-fallback`), "SC-REQ-RICH-05 图表资源失败回退与重开：f.page.locator(`${t_SEL.docView} .md-diagram-fallback`)").toHaveCount(1);
    await f.page.locator(i_SEL.drawerCloseButton).click(); await expect(f.page.locator(i_SEL.drawerTitle), "SC-REQ-RICH-05 图表资源失败回退与重开：f.page.locator(t_SEL.drawerTitle)").toHaveCount(0);
    assert.equal(f.requests('POST', /./).length, 0, '资源失败不能写业务数据');
  } finally { remove(); }
});

/**
 * 场景：图表库仍在加载时切走并从文档缓存返回，待渲染占位在放行后继续完成。
 * 输入：【文件】合法Mermaid设计图；【网络】本地库真实响应闸门；【界面】待渲染时切信息再回设计，放行后再次重开。
 * 预期：缓存待渲染容器可恢复且最终仅一张SVG，库与文档只请求一次，不叠加占位或改写文档。
 * 单号：REQ-20261031-004；来源md-rich-rules.mjs#L3-6。
 */
test('SC-REQ-RICH-06 加载中图表缓存回填', async function test_SC_REQ_RICH_06_加载中图表缓存回填(t) {
  // 输入：【文件】合法Mermaid设计图；【网络】本地库真实响应闸门；【界面】待渲染时切信息再回设计，放行后再次重开。
  const a = i_item(1, { docs: { 'design.md': '# 图\n\n```mermaid\nflowchart TD\n A --> B\n```\n' } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] })), gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: '/mermaid.min.js', phase: 'response', wait: gate.promise, once: true });
  try {
    await i_openItem(f, a.id); await f.page.locator(i_drawerTab('design.md')).click();
    await expect(f.page.locator(`${i_SEL.docView} .md-mermaid[data-pending]`), "SC-REQ-RICH-06 加载中图表缓存回填：f.page.locator(`${t_SEL.docView} .md-mermaid[data-pending]`)").toHaveCount(1);
    await f.page.locator(i_drawerTab('info')).click(); await f.page.locator(i_drawerTab('design.md')).click();
    await expect(f.page.locator(`${i_SEL.docView} .md-mermaid[data-pending]`), "SC-REQ-RICH-06 加载中图表缓存回填：f.page.locator(`${t_SEL.docView} .md-mermaid[data-pending]`)").toHaveCount(1);
    gate.resolve(); await expect(f.page.locator(`${i_SEL.docView} .md-mermaid svg`), "SC-REQ-RICH-06 加载中图表缓存回填：f.page.locator(`${t_SEL.docView} .md-mermaid svg`)").toHaveCount(1, { timeout: 15_000 });
    await expect(f.page.locator(`${i_SEL.docView} .md-mermaid[data-pending]`), "SC-REQ-RICH-06 加载中图表缓存回填：f.page.locator(`${t_SEL.docView} .md-mermaid[data-pending]`)").toHaveCount(0);
    await f.page.locator(i_drawerTab('info')).click(); await f.page.locator(i_drawerTab('design.md')).click();
    await expect(f.page.locator(`${i_SEL.docView} .md-mermaid svg`), "SC-REQ-RICH-06 加载中图表缓存回填：f.page.locator(`${t_SEL.docView} .md-mermaid svg`)").toHaveCount(1);
    assert.equal(f.requests('GET', '/mermaid.min.js').length, 1, '并发待渲染应共享真实库加载');
    assert.equal(f.requests('GET', `/api/item/${a.id}/doc/design.md`).length, 1, '重开应使用文档缓存');
    assert.equal(f.requests('POST', /./).length, 0, '图表缓存恢复不能保存文档');
  } finally { gate.resolve(); }
});
