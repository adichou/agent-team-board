import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_openBoard } from '../../lib/lite-board.mjs';

/** 场景：1440 像素宽的看板切到英文。
 * 输入：反馈入口可见的中文看板，点击 EN。
 * 预期：标题和顶栏的高度不变。
 * 单号：BUG-20261208-005。 */
test('SC-01 切英文后标题和顶栏不增高', async function testTopbarHeight(t) {
  const { page } = await i_openBoard(t, i_boardData({ viewport: { width: 1440, height: 1000 } }));
  await expect(page.locator('#btnFeedback'), '复现场景须显示反馈入口').toBeVisible();
  const title = page.locator('.topbar h1');
  const bar = page.locator('.topbar');
  const button = page.locator('#btnLang');
  const beforeTitle = await title.boundingBox();
  const beforeBar = await bar.boundingBox();

  await button.click();
  await expect(button, '应切换至英文界面').toHaveText('中');
  // 预期 1：标题和顶栏保持原高度。
  assert.deepEqual([(await title.boundingBox()).height, (await bar.boundingBox()).height],
    [beforeTitle.height, beforeBar.height], '英文标题应保持单行且顶栏不应增高');
});

/** 场景：用户不移动鼠标，连续点同一位置。
 * 输入：1440 像素宽的中文看板上，语言按钮原来的中心位置。
 * 预期：点击两次后回到中文，中英文状态下按钮位置和宽度一致。
 * 单号：BUG-20261208-005。 */
test('SC-02 两次点击同一位置后回到中文', async function testLanguageButtonPosition(t) {
  const { page } = await i_openBoard(t, i_boardData({ viewport: { width: 1440, height: 1000 } }));
  await expect(page.locator('#btnFeedback'), '复现场景须显示反馈入口').toBeVisible();
  const button = page.locator('#btnLang');
  const { x, y, width, height } = await button.boundingBox();
  const clickX = x + width / 2;
  const clickY = y + height / 2;
  await page.mouse.click(clickX, clickY);
  await expect(button, '第一次点击应切到英文').toHaveText('中');
  const english = await button.boundingBox();
  await page.mouse.click(clickX, clickY);

  // 预期 1：英文状态下按钮的起点和宽度保持不变。
  assert.deepEqual([english.x, english.y, english.width], [x, y, width], '语言按钮切换后应保持原位和宽度');
  // 预期 2：在原位再次点击，应回到中文。
  await expect(button, '第二次点击应切回中文').toHaveText('EN');
});
