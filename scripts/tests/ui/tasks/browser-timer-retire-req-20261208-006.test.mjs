// REQ-20261208-006 lite-browser-timer 页面资源退役的黑盒用例（分析阶段红灯：资源尚未退役）。
// 真实页面与生产前后端，环境边界使用 litenvi-node（lite 链）。现状：index.html 的 import map
// 仍把 litenvi-node/lite-browser-timer.mjs 映射到 /vendor/... 资源，服务端开发态白名单
// （browser-timer-resource.mjs / development-testing.mjs）仍放行该地址——页面加载会真实请求它，
// 直接请求返回 200。退役后（SPEC-02）：页面不再导入它，加载零请求；资源地址应 404。
// 用例注释格式：用例上方一段「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_openBoard, i_boardData, i_item } from '../../lib/lite-board.mjs';

const f_TIMER_URL = '/vendor/litenvi-node/lite-browser-timer.mjs';

/**
 * 场景：lite-browser-timer 退役后，看板页面加载不再请求该资源，资源地址也不再放行（SPEC-02）。
 * 输入：【页面】打开看板后原地 reload 一次（观测账目从清点起点起算，reload 让页面模块加载
 *       请求落在可观测窗口内）；再从页面内直接 GET 该资源地址。
 * 预期：reload 加载零次请求 lite-browser-timer 资源（页面代码不再导入）；直接请求返回 404
 *       （import map 映射与开发态白名单条目随退役删除）。
 * 单号：REQ-20261208-006（SPEC-02；现状红灯：映射与白名单仍在，加载有请求、直取 200）。
 */
test('lite-browser-timer 资源退役后不再被页面请求与放行', async function testBrowserTimerResourceRetired(t) {
  // 输入：空看板打开后原地 reload，让模块加载请求进入观测窗口
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'planned' })] }));
  await f.page.reload();
  await f.page.locator('#reqView').waitFor({ timeout: 10_000 });

  // 预期 1：页面加载（模块图解析）不产生 lite-browser-timer 资源请求
  const loadedCount = f.requests('GET', f_TIMER_URL).length;
  assert.equal(loadedCount, 0, `页面加载不应再请求 lite-browser-timer 资源（实际 ${loadedCount} 次）`);

  // 预期 2：直接请求该资源地址应 404（映射与白名单已删除，与 lite-browser.mjs 同口径）
  const status = await f.page.evaluate(async (url) => (await fetch(url, { cache: 'no-store' })).status, f_TIMER_URL);
  assert.equal(status, 404, `退役后 lite-browser-timer 资源地址应 404（实际 ${status}）`);
});
