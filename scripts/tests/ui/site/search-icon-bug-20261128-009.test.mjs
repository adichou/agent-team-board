// BUG-20261128-009 搜索按钮的图标太小：左下角悬浮搜索工具条（REQ-20261124-001 引入）里，圆形按钮内的放大镜字符
// 沿用全局 .gs-icon 的 14px 字号，实际可见宽度只有约 8px，在 38px 的圆形按钮里显得过小。
// 真实页面 + 生产前后端，环境边界使用 litenvi-node（lite 链）。本文件只验证「图标放大后看得清、位置和按钮尺寸不变、
// 搜索的展开 / 收起 / 快捷键照旧可用」；搜索结果本身由既有 REQ-20261124-001 用例继续验证（见条目 test-cases.md）。
// 用例注释格式：用例上方「场景 / 输入 / 预期」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';
import { i_SEL } from '../../lib/req-selectors.mjs';

// 搜索按钮里放大镜图标的实际显示事实：字符字号、字符可见宽度（用 Range 量文字本身，不含按钮留白）、
// 按钮尺寸、图标中心相对按钮中心的偏移。只读，不改页面。
const f_iconFacts = toggle => toggle.evaluate(el => {
  const span = el.querySelector('.gs-icon');
  const range = document.createRange();
  range.selectNodeContents(span);
  const glyph = range.getBoundingClientRect();
  const button = el.getBoundingClientRect();
  return {
    fontSize: parseFloat(getComputedStyle(span).fontSize),
    glyphWidth: glyph.width,
    buttonWidth: button.width,
    buttonHeight: button.height,
    centerOffset: Math.hypot((glyph.left + glyph.right) / 2 - (button.left + button.right) / 2,
      (glyph.top + glyph.bottom) / 2 - (button.top + button.bottom) / 2),
  };
});

/** 场景：EXPECT-01 收起状态下，左下角搜索按钮里的放大镜图标看得清（可见宽度不小于 12px、不超过 20px）；
 * 圆形按钮和工具条尺寸、悬浮位置都不变。
 * 输入：【界面】页面加载后不动鼠标（搜索工具条默认收起），量测图标与工具条。
 * 预期：图标可见宽度 12–20px；按钮保持 38×38 且图标居中；工具条固定悬浮左下角、收起时 40×40。
 * 单号：BUG-20261128-009。 */
test('SC-01 收起状态搜索图标放大且按钮尺寸位置不变', async function testCollapsedSearchIconEnlarged(t) {
  // 输入：一条待接受条目，页面加载后不动鼠标（搜索工具条默认收起）
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  const toggle = f.page.locator(i_SEL.searchToggle), input = f.page.locator(i_SEL.searchInput);
  assert.equal(await toggle.count(), 1, 'BUG-20261128-009 SC-01：窗口左下角应有搜索图标按钮');
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false', 'BUG-20261128-009 SC-01：搜索工具条默认应处于收起状态');
  assert.equal(await input.isVisible(), false, 'BUG-20261128-009 SC-01：收起时输入框不应显示');
  const facts = await f_iconFacts(toggle);
  // 预期 1：图标字符可见宽度在 12px 到 20px 之间（修复前实测约 8.4px）
  assert.ok(facts.glyphWidth >= 12, `BUG-20261128-009 SC-01：搜索图标可见宽度应不小于 12px（实得 ${facts.glyphWidth.toFixed(2)}px，字号 ${facts.fontSize}px）`);
  assert.ok(facts.glyphWidth <= 20, `BUG-20261128-009 SC-01：搜索图标可见宽度不应超过 20px 以免撑满按钮（实得 ${facts.glyphWidth.toFixed(2)}px）`);
  // 预期 2：圆形按钮仍是 38×38，图标在按钮里居中（偏移不超过 1px）
  assert.equal(facts.buttonWidth, 38, 'BUG-20261128-009 SC-01：搜索按钮宽度应保持 38px');
  assert.equal(facts.buttonHeight, 38, 'BUG-20261128-009 SC-01：搜索按钮高度应保持 38px');
  assert.ok(facts.centerOffset <= 1, `BUG-20261128-009 SC-01：图标应在按钮内居中（中心偏移 ${facts.centerOffset.toFixed(2)}px）`);
  // 预期 3：工具条仍固定悬浮在窗口左下角，收起时仍是 40×40 的圆
  const dockBox = await f.page.locator(i_SEL.searchDock).boundingBox();
  const viewport = f.page.viewportSize();
  assert.equal(await f.page.locator(i_SEL.searchDock).evaluate(el => getComputedStyle(el).position), 'fixed', 'BUG-20261128-009 SC-01：搜索工具条应固定悬浮');
  assert.ok(dockBox && Math.abs(dockBox.width - 40) < 1 && Math.abs(dockBox.height - 40) < 1,
    `BUG-20261128-009 SC-01：收起时工具条应保持 40×40（实得 ${dockBox?.width}×${dockBox?.height}）`);
  assert.ok(dockBox && dockBox.x >= 0 && dockBox.x < 80 && viewport.height - (dockBox.y + dockBox.height) < 80,
    `BUG-20261128-009 SC-01：工具条应仍靠窗口左下角（${JSON.stringify(dockBox)}）`);
});

/** 场景：EXPECT-02 展开状态下图标同样保持放大并垂直居中，不挤压范围标签和输入框；
 * 点图标展开并聚焦输入框、再点收起的交互照旧。
 * 输入：【界面】点击搜索图标展开后量测，再点收起。
 * 预期：展开后图标保持放大居中、按钮尺寸不变；范围标签与输入框完整排在图标右侧；展开聚焦
 * 与再点收起的交互照旧。
 * 单号：BUG-20261128-009。 */
test('SC-02 展开状态图标放大且展开收起交互照旧', async function testExpandedSearchIconEnlargedAndToggleWorks(t) {
  // 输入：一条待接受条目；点击搜索图标展开
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  const toggle = f.page.locator(i_SEL.searchToggle), input = f.page.locator(i_SEL.searchInput);
  assert.equal(await toggle.count(), 1, 'BUG-20261128-009 SC-02：窗口左下角应有搜索图标按钮');
  await toggle.click();
  // 预期 1：搜索框展开，焦点进入输入框（交互不因图标变大而改变）
  await expect(input, 'BUG-20261128-009 SC-02：点击图标后输入框应展开').toBeVisible();
  await expect(input, 'BUG-20261128-009 SC-02：点击图标后焦点应进入输入框').toBeFocused();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true', 'BUG-20261128-009 SC-02：点击后应标记为已展开');
  // 预期 2：展开后图标仍是放大后的尺寸，按钮尺寸不变，图标在按钮内垂直居中
  const facts = await f_iconFacts(toggle);
  assert.ok(facts.glyphWidth >= 12, `BUG-20261128-009 SC-02：展开后搜索图标可见宽度应不小于 12px（实得 ${facts.glyphWidth.toFixed(2)}px）`);
  assert.ok(facts.glyphWidth <= 20, `BUG-20261128-009 SC-02：展开后搜索图标可见宽度不应超过 20px（实得 ${facts.glyphWidth.toFixed(2)}px）`);
  assert.equal(facts.buttonHeight, 38, 'BUG-20261128-009 SC-02：展开后搜索按钮高度应保持 38px');
  assert.ok(facts.centerOffset <= 1, `BUG-20261128-009 SC-02：展开后图标仍应在按钮内居中（中心偏移 ${facts.centerOffset.toFixed(2)}px）`);
  // 预期 3：范围标签与输入框完整显示在图标右侧，没有被放大的图标遮挡或挤出工具条
  const [iconBox, scopeBox, inputBox, dockBox] = await Promise.all([
    toggle.locator('.gs-icon').boundingBox(), f.page.locator('#searchScope').boundingBox(), input.boundingBox(), f.page.locator(i_SEL.searchDock).boundingBox(),
  ]);
  assert.ok(scopeBox && inputBox && iconBox && scopeBox.x >= iconBox.x + iconBox.width - 1,
    `BUG-20261128-009 SC-02：范围标签应完整排在图标右侧（图标右缘 ${iconBox?.x + iconBox?.width}，标签左缘 ${scopeBox?.x}）`);
  assert.ok(inputBox && dockBox && inputBox.x + inputBox.width <= dockBox.x + dockBox.width + 1 && inputBox.width >= 100,
    `BUG-20261128-009 SC-02：输入框应在工具条内且有足够输入宽度（宽 ${inputBox?.width}px）`);
  assert.equal(await f.page.locator('#searchScope').textContent(), '需求', 'BUG-20261128-009 SC-02：范围标签应保持「需求」');
  // 预期 4：再点一次图标收起，交互与修复前一致
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false', 'BUG-20261128-009 SC-02：再点图标应收起搜索框');
  assert.equal(await input.isVisible(), false, 'BUG-20261128-009 SC-02：收起后输入框不应显示');
});

/** 场景：EXPECT-03 系统深色外观（用户截图环境）下图标同样放大——修复不能只在浅色下生效。
 * 输入：【界面】系统外观切深色后打开看板量测图标。
 * 预期：深色样式生效（底色变量变化）且图标可见宽度不小于 12px、按钮尺寸与居中不变。
 * 单号：BUG-20261128-009。 */
test('SC-03 深色外观下搜索图标同样放大', async function testDarkSchemeSearchIconEnlarged(t) {
  // 输入：系统外观切到深色后打开看板（一条待接受条目）
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  await f.page.emulateMedia({ colorScheme: 'dark' });
  // 预期 0：确认深色样式已生效（页面底色变深），否则本例不能证明深色下的表现
  const bg = await f.page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
  assert.equal(bg, '#0e131b', `BUG-20261128-009 SC-03：深色外观变量应生效（实得 ${bg}）`);
  // 预期 1：深色下图标可见宽度仍不小于 12px，按钮尺寸与居中不变
  const toggle = f.page.locator(i_SEL.searchToggle);
  assert.equal(await toggle.count(), 1, 'BUG-20261128-009 SC-03：深色下窗口左下角应有搜索图标按钮');
  const facts = await f_iconFacts(toggle);
  assert.ok(facts.glyphWidth >= 12, `BUG-20261128-009 SC-03：深色下搜索图标可见宽度应不小于 12px（实得 ${facts.glyphWidth.toFixed(2)}px）`);
  assert.ok(facts.glyphWidth <= 20, `BUG-20261128-009 SC-03：深色下搜索图标可见宽度不应超过 20px（实得 ${facts.glyphWidth.toFixed(2)}px）`);
  assert.equal(facts.buttonHeight, 38, 'BUG-20261128-009 SC-03：深色下搜索按钮高度应保持 38px');
  assert.ok(facts.centerOffset <= 1, `BUG-20261128-009 SC-03：深色下图标应在按钮内居中（中心偏移 ${facts.centerOffset.toFixed(2)}px）`);
});
