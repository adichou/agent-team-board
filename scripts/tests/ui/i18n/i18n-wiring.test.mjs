// i18n 接线（REQ-20260911-005 W1/W2）：index.html 在 app.js 之前引入 i18n.js、顶栏存在
// 语言切换按钮 #btnLang；app.js 零改动（不引用 i18n 机制，保持解耦）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_openBoard } from '../../lib/lite-board.mjs';

/** 场景：W1a index.html 引入 /i18n.js 且位于 /app.js 之前。单号 REQ-20260911-005。 */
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

/** 场景：W1b 顶栏存在语言切换按钮 #btnLang（位于快捷键按钮之前）。单号 REQ-20260911-005。 */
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

/** 场景：W1c app.js 零改动——不引用 i18n 机制（运行时翻译层完全外置）。单号 REQ-20260911-005。 */
test('W1c app.js 不引用 i18n 机制', async function test_W1c_app_js_不引用_i18n_机制(t) {
  // 输入：从页面使用的服务读取发布脚本，验证外置翻译层与应用脚本解耦。
  const { page } = await i_openBoard(t);
  const response = await page.request.get(new URL('/app.js', page.url()).href);
  assert.equal(response.status(), 200, '页面使用的 app.js 应正常提供');
  const f_appJs = await response.text();
  assert.doesNotMatch(f_appJs, /ATBI18N/i, 'app.js 不应引用 ATBI18N');
  assert.doesNotMatch(f_appJs, /i18n/i, 'app.js 不应包含 i18n 标识');
});

/** 场景：W2 i18n.js 存在且挂载 window.ATBI18N。单号 REQ-20260911-005。 */
test('W2 i18n.js 挂载 ATBI18N 并持久化', async function test_W2_i18n_js_挂载_ATBI18N_并持久化(t) {
  // 输入：读取页面发布的翻译脚本，并核对浏览器中实际挂载的对象。
  const { page } = await i_openBoard(t);
  const response = await page.request.get(new URL('/i18n.js', page.url()).href);
  assert.equal(response.status(), 200, '页面使用的翻译脚本应正常提供');
  const src = await response.text();
  assert.match(src, /ATBI18N/, 'i18n.js 应定义 ATBI18N');
  assert.match(src, /localStorage/, '应持久化语言选择');
  assert.match(src, /navigator\.languages/, '应按系统语言检测');
  assert.equal(await page.evaluate(() => typeof window.ATBI18N), 'object', '翻译脚本应在真实页面挂载 ATBI18N');
});
