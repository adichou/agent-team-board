// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { clipboard, openReqBoard, readState } from '../lite-board.mjs';
import { row, lane, openItem, SEL, drawerTab } from './req-selectors.mjs';

import { boardData, item } from '../lite-board.mjs';

/**
 * 编号：SC-REQ-DETAIL-01
 * 场景：条目详情抽屉的打开/关闭生命周期——列表行点击打开详情（标题与状态回显、
 *   选中行加 picked 高亮），经「关闭按钮」与「Escape 键」两种方式关闭（抽屉清空、
 *   高亮取消）；本用例是 DETAIL 系列的地基，后续用例均依赖打开/关闭动作可靠。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001。
 * 【界面】① 点列表行打开详情；② 点关闭按钮；③ 再打开后按 Escape。
 * 预期：详情标题正确、选中行高亮、状态面板显示待接受；两种关闭方式都恢复选择提示并
 *   取消行高亮。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-DETAIL-01 详情打开高亮与关闭', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await expect(f.page.locator(SEL.drawerTitle)).toHaveText(a.title);
  await expect(row(f, a.id)).toHaveClass(/picked/);
  await expect(f.page.locator(SEL.drawerInfoPane)).toContainText('待接受');
  await f.page.locator(SEL.drawerCloseButton).click();
  await expect(f.page.locator(SEL.drawerTitle)).toHaveCount(0);
  await expect(row(f, a.id)).not.toHaveClass(/picked/);
  await openItem(f, a.id);
  await f.page.keyboard.press('Escape');
  await expect(f.page.locator(SEL.drawerTitle)).toHaveCount(0);
});

/**
 * 编号：SC-REQ-DETAIL-02
 * 场景：说明设计许可和测试报告页签。
 * 输入：
 * 【文件】一个条目 REQ-20261001-001，种子含全部四种文档：README（默认描述）、design.md、
 *   licenses.md、test-report.md，各带独特正文词。
 * 【界面】逐一点击四个文档页签，断言选中态与正文。
 * 预期：每个页签选中态正确、正文为对应文档实际内容；每个文档都经真实 GET 读取。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-DETAIL-02 说明设计许可和测试报告页签', { timeout: 30_000 }, async t => {
  const docs = { 'design.md': '# 设计说明\n\n设计正文独特词。', 'licenses.md': '# 开源许可\n\nMIT 许可。', 'test-report.md': '# 测试报告\n\n测试报告独特词。' };
  const a = item(1, { docs }), f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  for (const [name, text] of [['README.md', a.description], ['design.md', '设计正文独特词'], ['licenses.md', 'MIT 许可'], ['test-report.md', '测试报告独特词']]) {
    const tab = f.page.locator(drawerTab(name));
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect(f.page.locator(SEL.docView)).toContainText(text);
    assert.ok(f.requests('GET', `/api/item/${a.id}/doc/${name}`).length > 0);
  }
});

/**
 * 编号：SC-REQ-DETAIL-03
 * 场景：缺失文档与固定测试页签空态。
 * 输入：
 * 【文件】一个条目 REQ-20261001-001，仅有 README（design/cases/coverage/licenses/
 *   test-report 均未构造）。
 * 【界面】① 确认许可与报告页签不出现；② 依次点击 design.md、测试用例、覆盖率三个页签。
 * 预期：缺失文档显示「尚未创建」明确空态（不伪造内容）；固定测试页签始终可见。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-DETAIL-03 缺失文档与固定测试页签空态', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await expect(f.page.locator('#drawer [data-tab="licenses.md"], #drawer [data-tab="test-report.md"]')).toHaveCount(0);
  for (const key of ['design.md', 'cases', 'coverage']) {
    await f.page.locator(drawerTab(key)).click();
    await expect(f.page.locator(SEL.docView)).toContainText('尚未创建');
  }
});

/**
 * 编号：SC-REQ-DETAIL-04
 * 场景：文档读取失败后再次读取。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001；README GET 注入一次性 503（文档读取故障）。
 * 【界面】① 打开详情后点 README 页签（失败）；② 切回信息页签再点 README 重读。
 * 预期：失败 toast 明确；重读后显示真实正文。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-DETAIL-04 文档读取失败后再次读取', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.environment.http.injectFault({ method: 'GET', path: `/api/item/${a.id}/doc/README.md`, status: 503, body: { error: '文档读取故障' }, once: true });
  await f.page.locator(drawerTab('README.md')).click();
  await expect(f.page.locator(SEL.toast)).toContainText('文档读取故障');
  await f.page.locator(drawerTab('info')).click();
  await f.page.locator(drawerTab('README.md')).click();
  await expect(f.page.locator(SEL.docView)).toContainText(a.description);
});

/**
 * 编号：SC-REQ-DETAIL-05
 * 场景：详情上下条按钮和键盘导航。
 * 输入：
 * 【文件】同档三条需求 REQ-20261001-001/002/003。
 * 【界面】① 打开第一条（上边界）；② 点「下一条」；③ 按 ArrowRight；④ 按 ArrowLeft。
 * 预期：首条的上条按钮禁用（不循环越界）；按钮与键盘导航均按列表顺序切换并显示位置
 *   「2 / 3」；末条的下条按钮禁用。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-DETAIL-05 详情上下条按钮和键盘导航', { timeout: 30_000 }, async t => {
  const items = [item(1), item(2), item(3)], f = await openReqBoard(t, boardData({ items }));
  await openItem(f, items[0].id);
  await expect(f.page.locator(SEL.drawerPrevNav)).toHaveAttribute('aria-disabled', 'true');
  await f.page.locator(SEL.drawerNextNav).click();
  await expect(f.page.locator(SEL.drawerTitle)).toHaveText(items[1].title);
  await expect(f.page.locator(SEL.drawerNavPos)).toHaveText('2 / 3');
  await f.page.keyboard.press('ArrowRight');
  await expect(f.page.locator(SEL.drawerTitle)).toHaveText(items[2].title);
  await expect(f.page.locator(SEL.drawerNextNav)).toHaveAttribute('aria-disabled', 'true');
  await f.page.keyboard.press('ArrowLeft');
  await expect(f.page.locator(SEL.drawerTitle)).toHaveText(items[1].title);
});

/**
 * 编号：SC-REQ-DETAIL-06
 * 场景：复制单号不误打开详情。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001。
 * 【界面】① 点卡片上的复制单号按钮；② 打开详情后点详情内复制单号按钮。
 * 预期：两处复制后剪贴板均为完整编号；卡片复制不打开详情抽屉。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-DETAIL-06 复制单号不误打开详情', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await row(f, a.id).getByRole('button', { name: `复制单号 ${a.id}`, exact: true }).click();
  await expect.poll(() => clipboard(f)).toBe(a.id);
  await expect(f.page.locator(SEL.drawerTitle)).toHaveCount(0);
  await openItem(f, a.id);
  await f.page.locator(SEL.drawer).getByRole('button', { name: `复制单号 ${a.id}`, exact: true }).click();
  await expect.poll(() => clipboard(f)).toBe(a.id);
});

/**
 * 编号：SC-REQ-DETAIL-07
 * 场景：刷新恢复筛选搜索详情与文档。
 * 输入：
 * 【文件】一个已接受条目 REQ-20261001-001「恢复快照需求」。
 * 【界面】① 切已接受档、搜索「恢复快照」、打开条目并切 README 页签；② 浏览器 reload。
 * 预期：刷新后视图快照完整恢复——档位选中态、搜索关键词、条目详情标题、README 页签
 *   选中态与正文全部还原。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-DETAIL-07 刷新恢复筛选搜索详情与文档', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'accepted', title: '恢复快照需求' }), f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'accepted');
  await f.page.locator(SEL.searchInput).fill('恢复快照');
  await f.page.locator(SEL.searchInput).press('Enter');
  await openItem(f, a.id);
  await f.page.locator(drawerTab('README.md')).click();
  await expect(f.page.locator(SEL.docView)).toContainText(a.description);
  await f.page.reload();
  await expect(f.page.locator('#filterBar [data-filter="accepted"]')).toHaveClass(/active/);
  await expect(f.page.locator(SEL.searchInput)).toHaveValue('恢复快照');
  await expect(f.page.locator(SEL.drawerHeadTitle)).toHaveText(a.title);
  await expect(f.page.locator(drawerTab('README.md'))).toHaveAttribute('aria-selected', 'true');
  await expect(f.page.locator(SEL.docView)).toContainText(a.description);
});

/**
 * 编号：SC-REQ-DETAIL-08
 * 场景：窄屏详情遮罩与返回。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001；视口 760×900（窄屏，详情以遮罩浮层呈现）。
 * 【界面】① 打开条目详情；② 点左侧遮罩（避开详情区域）。
 * 预期：详情打开时遮罩可见；点遮罩关闭详情、回到需求列表。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-DETAIL-08 窄屏详情遮罩与返回', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a], viewport: { width: 760, height: 900 } }));
  await openItem(f, a.id);
  await expect(f.page.locator(SEL.narrowMask)).toBeVisible();
  await f.page.locator(SEL.narrowMask).click({ position: { x: 5, y: 300 } });
  await expect(f.page.locator(SEL.drawerTitle)).toHaveCount(0);
  await expect(row(f, a.id)).toBeVisible();
});

/**
 * 编号：SC-REQ-DETAIL-09
 * 场景：文档右键复制讨论引用。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001。
 * 【界面】① 打开详情切 README 页签；② 选中正文段落（Range 选区）后右键；③ 点右键菜单
 *   「💬 讨论」。
 * 预期：剪贴板引用含单号、README.md 路径与所选正文；菜单关闭；条目状态不变。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-DETAIL-09 文档右键复制讨论引用', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.page.locator(drawerTab('README.md')).click();
  const paragraph = f.page.locator(SEL.docParagraph).filter({ hasText: a.description });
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
 * 输入：
 * 【文件】一个条目 REQ-20261001-001，README 含相对链接 [交互演示](./ui-demo.html)，
 *   条目目录内构造 ui-demo.html 演示文件。
 * 【界面】① 打开详情切 README；② 点文档内演示链接（新标签打开）。
 * 预期：链接改写为当前条目的 demo 接口地址；新标签正常渲染演示页且 window.opener 为空
 *   （反向依赖防护）。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-DETAIL-10 文档相对演示链接打开真实页面', { timeout: 30_000 }, async t => {
  const a = item(1, { docs: { 'README.md': '# 示例\n\n[交互演示](./ui-demo.html)', 'ui-demo.html': '<!doctype html><html><body><h1>需求交互演示</h1></body></html>' } });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.page.locator(drawerTab('README.md')).click();
  const link = f.page.locator(SEL.docLink);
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
 * 输入：
 * 【文件】已初始化看板（空列表即可）。
 * 【界面】① 空白处按「/」（聚焦搜索）；② 按「?」打开快捷键帮助；③ 帮助内按 Tab
 *   （焦点圈闭）；④ Esc 关闭；⑤ 新建条目标题里输入「/?」。
 * 预期：「/」聚焦搜索、「?」开帮助、Tab 焦点不出帮助弹层、Esc 关闭；输入框内打符号
 *   不误触发任何全局快捷键。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-DETAIL-11 全局快捷键与输入保护', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t, boardData());
  await f.page.keyboard.press('/');
  await expect(f.page.locator(SEL.searchInput)).toBeFocused();
  await f.page.locator(SEL.searchInput).press('Escape');
  await f.page.locator('h1').click();
  await f.page.keyboard.press('?');
  await expect(f.page.locator(SEL.shortcutHelp)).toBeVisible();
  await f.page.keyboard.press('Tab');
  assert.equal(await f.page.locator(SEL.shortcutHelp).evaluate(el => el.contains(document.activeElement)), true);
  await f.page.keyboard.press('Escape');
  await expect(f.page.locator(SEL.shortcutHelp)).toBeHidden();
  await f.page.locator(SEL.newButton).click();
  await f.page.locator(SEL.newTitleInput).fill('/?');
  await expect(f.page.locator(SEL.shortcutHelp)).toBeHidden();
  await expect(f.page.locator(SEL.newTitleInput)).toHaveValue('/?');
});

/**
 * 编号：SC-REQ-DETAIL-12
 * 场景：详情请求失败反馈并可重新打开。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001；详情 GET 注入一次性 503（详情暂不可读）。
 * 【界面】① 点列表行（失败）；② 再点一次重开。
 * 预期：失败 toast 明确且不显示伪详情；重开后详情正常。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-DETAIL-12 详情请求失败反馈并可重新打开', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await f.environment.http.injectFault({ method: 'GET', path: `/api/item/${a.id}`, status: 503, body: { error: '详情暂不可读' }, once: true });
  await row(f, a.id).click();
  await expect(f.page.locator(SEL.toast)).toContainText('详情暂不可读');
  await expect(f.page.locator(SEL.drawerTitle)).toHaveCount(0);
  await openItem(f, a.id);
  await expect(f.page.locator(SEL.drawerTitle)).toHaveText(a.title);
});

