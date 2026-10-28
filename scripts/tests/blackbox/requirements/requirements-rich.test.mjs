import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openItem, SEL, drawerTab } from './req-selectors.mjs';
import { openReqBoard } from '../lite-board.mjs';
import { boardData, item } from '../lite-board.mjs';

/**
 * 编号：SC-REQ-RICH-02
 * 场景：官方本地Mermaid库渲染图表，并从文档缓存重开。
 * 输入：【文件】design.md含flowchart TD的A到B图。【界面】打开设计，切信息再切设计。
 * 预期：真实vendor懒加载后生成SVG，重开无重复容器或源码裸块。
 * 单号：REQ-20261025-001；来源：md-rich-rules.mjs#L3-3、L3-6
 */
test('SC-REQ-RICH-02 Mermaid真实渲染与缓存重开', { timeout: 30_000 }, async t => {
  const a = item(1, { docs: { 'design.md': '# 图表\n\n```mermaid\nflowchart TD\n  A[开始] --> B[结束]\n```\n' } });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.page.locator(drawerTab('design.md')).click();
  await expect(f.page.locator(`${SEL.docView} .md-mermaid svg`)).toHaveCount(1, { timeout: 15_000 });
  await expect(f.page.locator(`${SEL.docView} .md-mermaid`)).toContainText('开始');
  await f.page.locator(drawerTab('info')).click();
  await f.page.locator(drawerTab('design.md')).click();
  await expect(f.page.locator(`${SEL.docView} .md-mermaid svg`)).toHaveCount(1);
  assert.equal(f.requests('GET', `/api/item/${a.id}/doc/design.md`).length, 1, '文档缓存重开不重复读取');
});

/**
 * 编号：SC-REQ-RICH-03
 * 场景：非法Mermaid输入降级为源码与错误提示。
 * 输入：【文件】design.md含无法解析的mermaid文本。【界面】打开设计文档。
 * 预期：真实库拒绝后保留源码与可读失败原因，不让页面失去操作能力。
 * 单号：REQ-20261025-001；来源：md-rich-rules.mjs#L3-4
 */
test('SC-REQ-RICH-03 Mermaid解析失败源码回退', { timeout: 30_000 }, async t => {
  const a = item(1, { docs: { 'design.md': '# 非法图\n\n```mermaid\nthis is not a valid diagram\n```\n' } });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.page.locator(drawerTab('design.md')).click();
  await expect(f.page.locator(SEL.docView)).toContainText(/图表.*失败|渲染失败/, { timeout: 15_000 });
  await expect(f.page.locator(`${SEL.docView} pre`)).toContainText('this is not a valid diagram');
  await f.page.locator(SEL.drawerCloseButton).click();
  await expect(f.page.locator(SEL.drawerTitle)).toHaveCount(0);
});
