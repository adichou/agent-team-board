// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard, clipboard } from '../utils.mjs';
import { row, lane, openItem, readState } from './req-util.mjs';
import { boardData, item } from '../baord-data.mjs';

/**
 * 编号：SC-REQ-DETAIL-01
 * 场景：详情打开高亮与关闭。
 * 输入：点击列表条目，再按关闭按钮和 Esc。
 * 预期：基本信息正确，选中行高亮，关闭恢复选择提示。
 * 单号：REQ-20261021-001
 * 方法：app.openDrawer/closeDrawer、app.js renderDrawer。
 */
test('SC-REQ-DETAIL-01 详情打开高亮与关闭', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await expect(f.page.locator('#drawer h2')).toHaveText(a.title);
  await expect(row(f, a.id)).toHaveClass(/picked/);
  await expect(f.page.locator('#drawer [data-pane="info"]')).toContainText('待接受');
  await f.page.locator('#drawerClose').click();
  await expect(f.page.locator('#drawer h2')).toHaveCount(0);
  await expect(row(f, a.id)).not.toHaveClass(/picked/);
  await openItem(f, a.id);
  await f.page.keyboard.press('Escape');
  await expect(f.page.locator('#drawer h2')).toHaveCount(0);
});

/**
 * 编号：SC-REQ-DETAIL-02
 * 场景：说明设计许可和测试报告页签。
 * 输入：含全部文档的条目，逐一点击文档页签。
 * 预期：实际文档正文和选中状态正确，许可和报告条件页签可见。
 * 单号：REQ-20261021-001
 * 方法：items.drawerDocTabs/loadDoc、app.js activateDrawerTab。
 */
test('SC-REQ-DETAIL-02 说明设计许可和测试报告页签', { timeout: 30_000 }, async t => {
  const docs = { 'design.md': '# 设计说明\n\n设计正文独特词。', 'licenses.md': '# 开源许可\n\nMIT 许可。', 'test-report.md': '# 测试报告\n\n测试报告独特词。' };
  const a = item(1, { docs }), f = await openBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  for (const [name, text] of [['README.md', a.description], ['design.md', '设计正文独特词'], ['licenses.md', 'MIT 许可'], ['test-report.md', '测试报告独特词']]) {
    const tab = f.page.locator(`#drawer [data-tab="${name}"]`);
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect(f.page.locator('#docView')).toContainText(text);
    assert.ok(f.requests('GET', `/api/item/${a.id}/doc/${name}`).length > 0);
  }
});

/**
 * 编号：SC-REQ-DETAIL-03
 * 场景：缺失文档与固定测试页签空态。
 * 输入：条目仅有 README，点击设计和两个测试页签。
 * 预期：缺失文档有明确空态，固定测试页签可见，许可和报告不显示。
 * 单号：REQ-20261021-001
 * 方法：items.drawerDocTabs、app.drawerDocument。
 */
test('SC-REQ-DETAIL-03 缺失文档与固定测试页签空态', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await expect(f.page.locator('#drawer [data-tab="licenses.md"], #drawer [data-tab="test-report.md"]')).toHaveCount(0);
  for (const key of ['design.md', 'cases', 'coverage']) {
    await f.page.locator(`#drawer [data-tab="${key}"]`).click();
    await expect(f.page.locator('#docView')).toContainText('尚未创建');
  }
});

/**
 * 编号：SC-REQ-DETAIL-04
 * 场景：文档读取失败后再次读取。
 * 输入：README 首次返回 503，再次进入页签。
 * 预期：错误提示明确，重试后真实正文可见。
 * 单号：REQ-20261021-001
 * 方法：items.loadDoc、app.drawerDocument。
 */
test('SC-REQ-DETAIL-04 文档读取失败后再次读取', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  f.environment.http.injectFault({ method: 'GET', path: `/api/item/${a.id}/doc/README.md`, status: 503, body: { error: '文档读取故障' }, once: true });
  await f.page.locator('#drawer [data-tab="README.md"]').click();
  await expect(f.page.locator('#toast')).toContainText('文档读取故障');
  await f.page.locator('#drawer [data-tab="info"]').click();
  await f.page.locator('#drawer [data-tab="README.md"]').click();
  await expect(f.page.locator('#docView')).toContainText(a.description);
});

/**
 * 编号：SC-REQ-DETAIL-05
 * 场景：详情上下条按钮和键盘导航。
 * 输入：同档三条需求，依次前后导航。
 * 预期：边界按钮不可操作，顺序和位置正确，不循环越界。
 * 单号：REQ-20261021-001
 * 方法：app.scopeIdsFor/drawerNeighbors、app.js navDrawer/onGlobalKeydown。
 */
test('SC-REQ-DETAIL-05 详情上下条按钮和键盘导航', { timeout: 30_000 }, async t => {
  const items = [item(1), item(2), item(3)], f = await openBoard(t, boardData({ items }));
  await openItem(f, items[0].id);
  await expect(f.page.locator('#drawer [data-nav="prev"]')).toHaveAttribute('aria-disabled', 'true');
  await f.page.locator('#drawer [data-nav="next"]').click();
  await expect(f.page.locator('#drawer h2')).toHaveText(items[1].title);
  await expect(f.page.locator('.drawer-nav-pos')).toHaveText('2 / 3');
  await f.page.keyboard.press('ArrowRight');
  await expect(f.page.locator('#drawer h2')).toHaveText(items[2].title);
  await expect(f.page.locator('#drawer [data-nav="next"]')).toHaveAttribute('aria-disabled', 'true');
  await f.page.keyboard.press('ArrowLeft');
  await expect(f.page.locator('#drawer h2')).toHaveText(items[1].title);
});

/**
 * 编号：SC-REQ-DETAIL-06
 * 场景：复制单号不误打开详情。
 * 输入：点击卡片复制按钮，再点击详情复制按钮。
 * 预期：剪贴板为完整编号；卡片复制不打开详情。
 * 单号：REQ-20261021-001
 * 方法：app.js bindCopyIdButtons/copyId。
 */
test('SC-REQ-DETAIL-06 复制单号不误打开详情', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  await row(f, a.id).getByRole('button', { name: `复制单号 ${a.id}`, exact: true }).click();
  await expect.poll(() => clipboard(f)).toBe(a.id);
  await expect(f.page.locator('#drawer h2')).toHaveCount(0);
  await openItem(f, a.id);
  await f.page.locator('#drawer').getByRole('button', { name: `复制单号 ${a.id}`, exact: true }).click();
  await expect.poll(() => clipboard(f)).toBe(a.id);
});

/**
 * 编号：SC-REQ-DETAIL-07
 * 场景：刷新恢复筛选搜索详情与文档。
 * 输入：搜索并打开说明页签，然后刷新。
 * 预期：恢复项目、筛选、关键词、条目和文档页签。
 * 单号：REQ-20261021-001
 * 方法：board.saveViewSnapshot/readViewSnapshot、app.boot/applyViewSnapshot。
 */
test('SC-REQ-DETAIL-07 刷新恢复筛选搜索详情与文档', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'accepted', title: '恢复快照需求' }), f = await openBoard(t, boardData({ items: [a] }));
  await lane(f, 'accepted');
  await f.page.locator('#searchInput').fill('恢复快照');
  await f.page.locator('#searchInput').press('Enter');
  await openItem(f, a.id);
  await f.page.locator('#drawer [data-tab="README.md"]').click();
  await expect(f.page.locator('#docView')).toContainText(a.description);
  await f.page.reload();
  await expect(f.page.locator('#filterBar [data-filter="accepted"]')).toHaveClass(/active/);
  await expect(f.page.locator('#searchInput')).toHaveValue('恢复快照');
  // BUG-20261021-002：恢复后说明文档页签在渲染，正文含 data-doc-kind="heading" 的 h2，
  // 标题断言限定 drawer-head（修复前抽屉被空态覆盖，标题 h2 不存在）。
  await expect(f.page.locator('#drawer .drawer-head h2')).toHaveText(a.title);
  await expect(f.page.locator('#drawer [data-tab="README.md"]')).toHaveAttribute('aria-selected', 'true');
  await expect(f.page.locator('#docView')).toContainText(a.description);
});

/**
 * 编号：SC-REQ-DETAIL-08
 * 场景：窄屏详情遮罩与返回。
 * 输入：小尺寸窗口打开条目并点击遮罩。
 * 预期：详情显示且遮罩可见，点击后回到需求列表。
 * 单号：REQ-20261021-001
 * 方法：app.js drawerOverlayMode/showDrawerLoading/hideDrawer。
 */
test('SC-REQ-DETAIL-08 窄屏详情遮罩与返回', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a], viewport: { width: 760, height: 900 } }));
  await openItem(f, a.id);
  await expect(f.page.locator('#mask')).toBeVisible();
  await f.page.locator('#mask').click({ position: { x: 5, y: 300 } });
  await expect(f.page.locator('#drawer h2')).toHaveCount(0);
  await expect(row(f, a.id)).toBeVisible();
});

/**
 * 编号：SC-REQ-DETAIL-09
 * 场景：文档右键复制讨论引用。
 * 输入：选中 README 正文后右键，点击讨论。
 * 预期：复制含单号、文件路径、行号和正文的引用；菜单关闭且不改条目。
 * 单号：REQ-20261021-001
 * 方法：app.js annotateDocLines/openDocCtxMenu、app.copyDocumentReference。
 */
test('SC-REQ-DETAIL-09 文档右键复制讨论引用', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.page.locator('#drawer [data-tab="README.md"]').click();
  const paragraph = f.page.locator('#docView p').filter({ hasText: a.description });
  await paragraph.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await paragraph.click({ button: 'right' });
  await f.page.getByRole('menuitem', { name: '💬 讨论', exact: true }).click();
  await expect.poll(() => clipboard(f)).toContain(a.id);
  const text = await clipboard(f);
  assert.match(text, /README\.md/);
  assert.ok(text.includes(a.description));
  await expect(f.page.getByRole('menu')).toHaveCount(0);
  assert.equal(readState(f, a.id).status, 'submitted');
});

/**
 * 编号：SC-REQ-DETAIL-10
 * 场景：文档相对演示链接打开真实页面。
 * 输入：说明包含 ui-demo.html 链接和独立演示文件。
 * 预期：改写到当前条目接口，新标签可展示且无 opener。
 * 单号：REQ-20261021-001
 * 方法：doc-view.linkupDocDemo/guardDemoLinkClick、server demo 路由。
 */
test('SC-REQ-DETAIL-10 文档相对演示链接打开真实页面', { timeout: 30_000 }, async t => {
  const a = item(1, { docs: { 'README.md': '# 示例\n\n[交互演示](./ui-demo.html)', 'ui-demo.html': '<!doctype html><html><body><h1>需求交互演示</h1></body></html>' } });
  const f = await openBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.page.locator('#drawer [data-tab="README.md"]').click();
  const link = f.page.locator('#docView a');
  await expect(link).toHaveAttribute('href', new RegExp(`/api/item/${a.id}/demo/ui-demo.html`));
  const popupPromise = f.context.waitForEvent('page');
  await link.click();
  const popup = await popupPromise;
  await expect(popup.getByRole('heading', { name: '需求交互演示' })).toBeVisible();
  assert.equal(await popup.evaluate(() => window.opener), null);
  await popup.close();
});

/**
 * 编号：SC-REQ-DETAIL-11
 * 场景：全局快捷键与输入保护。
 * 输入：按斜杠、问号、Tab、Esc，在标题输入符号。
 * 预期：搜索聚焦、帮助焦点受控，输入符号不误触发全局操作。
 * 单号：REQ-20261021-001
 * 方法：app.js onGlobalKeydown/trapShortcutHelpFocus。
 */
test('SC-REQ-DETAIL-11 全局快捷键与输入保护', { timeout: 30_000 }, async t => {
  const f = await openBoard(t, boardData());
  await f.page.keyboard.press('/');
  await expect(f.page.locator('#searchInput')).toBeFocused();
  await f.page.locator('#searchInput').press('Escape');
  await f.page.locator('h1').click();
  await f.page.keyboard.press('?');
  await expect(f.page.locator('#shortcutHelpWrap')).toBeVisible();
  await f.page.keyboard.press('Tab');
  assert.equal(await f.page.locator('#shortcutHelpWrap').evaluate(el => el.contains(document.activeElement)), true);
  await f.page.keyboard.press('Escape');
  await expect(f.page.locator('#shortcutHelpWrap')).toBeHidden();
  await f.page.locator('#btnNew').click();
  await f.page.locator('#fTitle').fill('/?');
  await expect(f.page.locator('#shortcutHelpWrap')).toBeHidden();
  await expect(f.page.locator('#fTitle')).toHaveValue('/?');
});

/**
 * 编号：SC-REQ-DETAIL-12
 * 场景：详情请求失败反馈并可重新打开。
 * 输入：条目 GET 一次 503，再次点击行。
 * 预期：错误提示，失败不显示伪详情，再次打开成功。
 * 单号：REQ-20261021-001
 * 方法：items.refreshDrawer、app.openDrawer。
 */
test('SC-REQ-DETAIL-12 详情请求失败反馈并可重新打开', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  f.environment.http.injectFault({ method: 'GET', path: `/api/item/${a.id}`, status: 503, body: { error: '详情暂不可读' }, once: true });
  await row(f, a.id).click();
  await expect(f.page.locator('#toast')).toContainText('详情暂不可读');
  await expect(f.page.locator('#drawer h2')).toHaveCount(0);
  await openItem(f, a.id);
  await expect(f.page.locator('#drawer h2')).toHaveText(a.title);
});

