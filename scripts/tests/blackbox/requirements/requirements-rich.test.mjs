// 需求详情富文本（Status Board「需求」模块）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：官方本地 Mermaid 库真实渲染图表与文档缓存重开不重复
// 读取、非法 Mermaid 输入降级为源码与可读错误提示且不失去页面操作能力。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openItem, SEL, drawerTab } from './req-selectors.mjs';
import { openReqBoard } from '../lite-board.mjs';
import { boardData, item } from '../lite-board.mjs';

/** 场景：官方本地 Mermaid 库渲染图表并从文档缓存重开，图表配色随看板深浅色外观自适应（每次渲染现读外观）。单号 REQ-20261025-001（来源 md-rich-rules.mjs#L3-3、L3-6）。 单号 REQ-20260923-003（来源 req-20260923-003.test.mjs）。 */
test('SC-REQ-RICH-02 Mermaid真实渲染与缓存重开', async t => {
  // 输入：条目 design.md 含 flowchart TD 的 A 到 B 图；打开设计页签
  const a = item(1, { docs: { 'design.md': '# 图表\n\n```mermaid\nflowchart TD\n  A[开始] --> B[结束]\n```\n' } });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.page.locator(drawerTab('design.md')).click();
  // 预期 1：真实 vendor 懒加载后生成 SVG 且含图内文本
  await expect(f.page.locator(`${SEL.docView} .md-mermaid svg`)).toHaveCount(1, { timeout: 15_000 });
  await expect(f.page.locator(`${SEL.docView} .md-mermaid`)).toContainText('开始');
  // 输入：切「信息」页签再切回设计
  await f.page.locator(drawerTab('info')).click();
  await f.page.locator(drawerTab('design.md')).click();
  // 预期 2：重开无重复容器或源码裸块，文档缓存不重复读取
  await expect(f.page.locator(`${SEL.docView} .md-mermaid svg`)).toHaveCount(1);
  assert.equal(f.requests('GET', `/api/item/${a.id}/doc/design.md`).length, 1, '文档缓存重开不重复读取');
  // 输入：记录浅色外观的渲染产物，切换系统外观为深色后重渲染
  const lightSvg = await f.page.locator(`${SEL.docView} .md-mermaid svg`).first().evaluate(el => el.outerHTML);
  await f.page.emulateMedia({ colorScheme: 'dark' });
  await f.page.locator(drawerTab('info')).click();
  await f.page.locator(drawerTab('design.md')).click();
  // 预期 3：深色外观下重渲染取深色主题（同图渲染产物随外观切换变化）
  await expect(f.page.locator(`${SEL.docView} .md-mermaid svg`)).toHaveCount(1, { timeout: 15_000 });
  const darkSvg = await f.page.locator(`${SEL.docView} .md-mermaid svg`).first().evaluate(el => el.outerHTML);
  assert.notEqual(darkSvg, lightSvg, '深浅色外观切换后 Mermaid 渲染配色应随外观自适应');
});

/** 场景：非法 Mermaid 输入降级为源码与错误提示。单号 REQ-20261025-001（来源 md-rich-rules.mjs#L3-4）。 */
test('SC-REQ-RICH-03 Mermaid解析失败源码回退', async t => {
  // 输入：条目 design.md 含无法解析的 mermaid 文本；打开设计文档
  const a = item(1, { docs: { 'design.md': '# 非法图\n\n```mermaid\nthis is not a valid diagram\n```\n' } });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.page.locator(drawerTab('design.md')).click();
  // 预期 1：真实库拒绝后给出可读失败原因并保留源码
  await expect(f.page.locator(SEL.docView)).toContainText(/图表.*失败|渲染失败/, { timeout: 15_000 });
  await expect(f.page.locator(`${SEL.docView} pre`)).toContainText('this is not a valid diagram');
  // 预期 2：不让页面失去操作能力——抽屉可正常关闭
  await f.page.locator(SEL.drawerCloseButton).click();
  await expect(f.page.locator(SEL.drawerTitle)).toHaveCount(0);
});
