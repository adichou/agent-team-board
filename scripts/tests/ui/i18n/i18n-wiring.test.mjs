// i18n 接线（REQ-20260911-005 W1/W2）：index.html 在 app.js 之前引入 i18n.js、顶栏存在
// 语言切换按钮 #btnLang；app.js 零改动（不引用 i18n 机制，保持解耦）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard } from '../../lib/lite-board.mjs';

/** 场景：W1a index.html 引入 /i18n.js 且位于 /app.js 之前。
 * 输入：【界面】打开真实页面读取浏览器实际加载的 HTML。
 * 预期：页面 HTML 同时含 i18n.js 与 app.js 引入，且 i18n.js 在 app.js 之前。
 * 单号：REQ-20260911-005。 */
test('W1a index.html 引入顺序 i18n.js 在 app.js 之前', async function test_W1a_index_html_引入顺序_i18n_js_在_app_js_之前(t) {
  // 输入：打开真实页面，读取浏览器实际加载的 HTML。
  const { page } = await i_openBoard(t);
  const f_html = await page.content();
  const i18nIdx = f_html.indexOf('<script src="/i18n.js"></script>');
  const appIdx = f_html.indexOf('<script src="/app.js"></script>');
  assert.ok(i18nIdx > 0, '缺少 <script src="/i18n.js"></script>');
  assert.ok(appIdx > 0, '缺少 app.js 引入');
  assert.ok(i18nIdx < appIdx, 'i18n.js 必须在 app.js 之前加载');
});

/** 场景：W1b 顶栏存在语言切换按钮 #btnLang（位于快捷键按钮之前）。
 * 输入：【界面】打开真实页面读取实际加载的 HTML。
 * 预期：顶栏含 #btnLang 与 #btnShortcuts，语言按钮位于快捷键按钮左侧。
 * 单号：REQ-20260911-005。 */
test('W1b 顶栏存在 #btnLang 且位于快捷键按钮之前', async function test_W1b_顶栏存在_btnLang_且位于快捷键按钮之前(t) {
  const { page } = await i_openBoard(t);
  const f_html = await page.content();
  // 输入：在 index.html 文本中定位 #btnLang 与 #btnShortcuts
  const btnIdx = f_html.indexOf('id="btnLang"');
  const keysIdx = f_html.indexOf('id="btnShortcuts"');
  assert.ok(btnIdx > 0, '顶栏缺少 #btnLang 语言按钮');
  assert.ok(keysIdx > 0, 'b 顶栏存在 #btnLang 且位于快捷键按钮之前');
  assert.ok(btnIdx < keysIdx, '语言按钮应位于「快捷键 ?」左侧');
});

/** 场景：W1c app.js 零改动——不引用 i18n 机制（运行时翻译层完全外置）。
 * 输入：【接口】从页面使用的服务读取发布脚本。
 * 预期：app.js 正常提供且不引用 ATBI18N / i18n 标识（翻译层与应用脚本解耦）。
 * 单号：REQ-20260911-005。 */
test('W1c app.js 不引用 i18n 机制', async function test_W1c_app_js_不引用_i18n_机制(t) {
  // 输入：从页面使用的服务读取发布脚本，验证外置翻译层与应用脚本解耦。
  const { page } = await i_openBoard(t);
  const response = await page.request.get(new URL('/app.js', page.url()).href);
  assert.equal(response.status(), 200, '页面使用的 app.js 应正常提供');
  const f_appJs = await response.text();
  assert.doesNotMatch(f_appJs, /ATBI18N/i, 'app.js 不应引用 ATBI18N');
  assert.doesNotMatch(f_appJs, /i18n/i, 'app.js 不应包含 i18n 标识');
});

/** 场景：W2 i18n.js 存在且翻译层真实生效——脚本随页面发布、语言切换按钮把可见界面切到英文
 *（REQ-20261208-005 修订：翻译层接线改断言用户可见结果，不再读页面挂在 window 上的内部对象）。
 * 输入：【接口】读取页面发布的翻译脚本；【界面】点顶栏语言切换按钮。
 * 预期：i18n.js 正常提供（定义 ATBI18N、localStorage 持久化、按系统语言检测）；点击后按钮切为
 * 「中」且档位词条随语言切换为英文。
 * 单号：REQ-20260911-005。 */
test('W2 i18n.js 随页面发布且语言切换真实生效', async function test_W2_i18n_js_挂载_ATBI18N_并持久化(t) {
  // 输入：读取页面发布的翻译脚本，并经真实语言切换按钮核对界面生效。
  const f = await i_openBoard(t);
  const response = await f.page.request.get(new URL('/i18n.js', f.page.url()).href);
  assert.equal(response.status(), 200, '页面使用的翻译脚本应正常提供');
  const src = await response.text();
  assert.match(src, /ATBI18N/, 'i18n.js 应定义 ATBI18N');
  assert.match(src, /localStorage/, '应持久化语言选择');
  assert.match(src, /navigator\.languages/, '应按系统语言检测');
  // 输入：点顶栏语言切换按钮
  await f.page.locator('#btnLang').click();
  // 预期：翻译层接线真实生效——按钮切为「中」（当前英文态），看板档位词条随语言切换
  await expect(f.page.locator('#btnLang'), '语言切换按钮应切到英文态（显示「中」）').toHaveText('中');
  await expect(f.page.locator('#filterChips .filter-chip').first(), '档位词条应随语言切换为英文').not.toContainText('待接受');
});
