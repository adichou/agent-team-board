// 界面语言与轮询重翻（Status Board「设置」模块 i18n 维度）浏览器功能用例：真实页面与生产
// 前后端，环境边界使用 litenvi-node（lite 链）。覆盖面：中文「✓ …」操作 toast 随轮询整页重翻
// 幂等不叠字（BUG-20260912-004 曾自馈叠加「已」）、中英切换往返 toast 译文与还原、撤销动作
// 按钮保持。用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按
// 「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_item, i_openReqBoard } from '../../lib/lite-board.mjs';
import { i_SEL } from '../../lib/req-selectors.mjs';

/**
 * 场景：中文「✓ …」操作 toast 在轮询整页重翻下幂等——跨两个轮询周期文本恒定、不叠加「已」，
 * 撤销动作按钮保持可用（BUG-20260912-004 曾随重翻自馈叠加为「已已已…」）。
 * 输入：一个待接受条目，点卡片「接受」（toast 为带撤销动作的长驻形态，跨轮询存活）。
 * 预期：toast 消息跨约两个轮询周期逐字不变；「撤销」按钮仍在。
 * 单号 REQ-20261031-004；单号 BUG-20260912-004（来源 bug-toast-i18n-selfmatch-20260912-004.test.mjs#B2、B3、B5）。
 */
test('SC-SETTING-19 操作 toast 轮询重翻幂等不叠字', async function test_SC_SETTING_19_操作_toast_轮询重翻幂等不叠字(t) {
  // 输入：一个待接受条目 REQ-20261001-001，点卡片「接受」
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await f.page.locator('#reqList').getByRole('button', { name: `接受 ${a.id}`, exact: true }).click();
  const msg = f.page.locator(i_SEL.toast).locator('span').first();
  const expected = `✓ ${a.id} 已接受`;
  // 预期 1：toast 消息逐字为「✓ <单号> 已接受」且提供撤销动作
  await expect(msg, "toast 消息逐字为「✓ <单号> 已接受」且提供撤销动作：msg").toHaveText(expected);
  await expect(f.page.locator(i_SEL.toast).getByRole('button', { name: '撤销', exact: true }), "toast 消息逐字为「✓ <单号> 已接受」且提供撤销动作：f.page.locator(t_SEL.toast).getByRole('button', { name: '撤销', exact: true })").toBeVisible();
  // 输入：等待全局轮询跨过两个周期（toast 8s 长驻窗口内）——以 /api/board 读取推进为可观察时钟
  const boardPolls = () => f.requests('GET', '/api/board').length;
  await expect.poll(boardPolls, { timeout: 10_000 , message: "toast 消息逐字为「✓ <单号> 已接受」且提供撤销动作：boardPolls"}).toBeGreaterThan(0);
  await expect.poll(boardPolls, { timeout: 10_000 , message: "toast 消息逐字为「✓ <单号> 已接受」且提供撤销动作：boardPolls"}).toBeGreaterThan(boardPolls());
  // 预期 2：第一轮重翻后消息仍逐字不变（不叠加「已」）
  await expect(msg, "第一轮重翻后消息仍逐字不变（不叠加「已」）：msg").toHaveText(expected);
  await expect.poll(boardPolls, { timeout: 10_000 , message: "第一轮重翻后消息仍逐字不变（不叠加「已」）：boardPolls"}).toBeGreaterThan(boardPolls());
  // 预期 3：第二轮重翻后仍不变，撤销按钮保持
  await expect(msg, "第二轮重翻后仍不变，撤销按钮保持：msg").toHaveText(expected);
  await expect(f.page.locator(i_SEL.toast).getByRole('button', { name: '撤销', exact: true }), "第二轮重翻后仍不变，撤销按钮保持：f.page.locator(t_SEL.toast).getByRole('button', { name: '撤销', exact: true })").toBeVisible();
});

/**
 * 场景：中英切换往返——英文译出 toast（zh 词条动态翻译），en 停留跨轮询幂等，切回中文逐字
 * 还原（旧缺陷的反向词典自匹配在两个方向都不得回归）。
 * 输入：接受产生 toast 后切「EN」再跨轮询，再切回「中」。
 * 预期：en 文案「✓ <单号> accepted」稳定不变形；切回中文还原「✓ <单号> 已接受」。
 * 单号 REQ-20261031-004；单号 BUG-20260912-004（来源 bug-toast-i18n-selfmatch-20260912-004.test.mjs#B4、B6）。
 */
test('SC-SETTING-20 toast 中英往返与 en 重翻幂等', async function test_SC_SETTING_20_toast_中英往返与_en_重翻幂等(t) {
  // 输入：接受产生 toast 后切换顶栏语言按钮
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await f.page.locator('#reqList').getByRole('button', { name: `接受 ${a.id}`, exact: true }).click();
  const msg = f.page.locator(i_SEL.toast).locator('span').first();
  await expect(msg, "SC-SETTING-20 toast 中英往返与 en 重翻幂等：msg").toHaveText(`✓ ${a.id} 已接受`);
  await f.page.locator('#btnLang').click();
  // 预期 1：切 en 后 toast 译出「✓ <单号> accepted」
  await expect(msg, "切 en 后 toast 译出「✓ <单号> accepted」：msg").toHaveText(`✓ ${a.id} accepted`);
  // 输入：en 停留跨一个轮询周期（以 /api/board 读取推进为可观察时钟）
  const enBoardPolls = () => f.requests('GET', '/api/board').length;
  await expect.poll(enBoardPolls, { timeout: 10_000 , message: "切 en 后 toast 译出「✓ <单号> accepted」：enBoardPolls"}).toBeGreaterThan(0);
  await expect.poll(enBoardPolls, { timeout: 10_000 , message: "切 en 后 toast 译出「✓ <单号> accepted」：enBoardPolls"}).toBeGreaterThan(enBoardPolls());
  // 预期 2：en 文案稳定不变形
  await expect(msg, "en 文案稳定不变形：msg").toHaveText(`✓ ${a.id} accepted`);
  // 输入：切回中文
  await f.page.locator('#btnLang').click();
  // 预期 3：中文逐字还原（无叠字、无英文残留）
  await expect(msg, "中文逐字还原（无叠字、无英文残留）：msg").toHaveText(`✓ ${a.id} 已接受`);
  assert.ok(/^zh/.test(await f.page.evaluate(() => document.documentElement.getAttribute('lang'))), '切回中文 html lang 同步还原中文系');
});
