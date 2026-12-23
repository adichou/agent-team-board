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
import { i_pageI18n } from '../../lib/i18n-page-script.mjs';

/**
 * 场景：中文「✓ …」操作 toast 在轮询整页重翻下幂等——跨两个轮询周期文本恒定、不叠加「已」，
 * 撤销动作按钮保持可用（BUG-20260912-004 曾随重翻自馈叠加为「已已已…」）。
 * 输入：一个待接受条目，点卡片「接受」（toast 为带撤销动作的长驻形态，跨轮询存活）。
 * 预期：toast 消息跨约两个轮询周期逐字不变；「撤销」按钮仍在。
 * 单号 REQ-20261031-004；单号 BUG-20260912-004（来源 bug-toast-i18n-selfmatch-20260912-004.test.mjs#B2、B3、B5）。
 * 单号：BUG-20260912-004；REQ-20261031-004。 */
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
 * 单号：REQ-20261031-004；BUG-20260912-004。 */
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

// BUG-20261212-009 界面词典不应出现需求/Bug 单号：scripts/web/i18n.js 的静态 EN 与动态
// EN_DYNAMIC 两本词典（测试与页面共用同一运行时对象），键（中文原文）与值（英文译文）双侧
// 全文扫描，不得出现完整单号——中英双侧同步清洁同时覆盖本单「中英文同步去单号」的预期。
// 词典经 scripts/tests/lib/i18n-page-script.mjs 的显式 Node 契约导入（导入只挂
// globalThis.ATBI18N，不触碰 DOM）；本文件 ui 分区入口（真实页面与 serve）由上方用例承接。

// 私有：找出一篇文本里全部完整单号命中的行；无命中返回空数组。只认完整编号，
// 不误伤 <REQ-ID>、REQ-/BUG- 等占位写法（与 CLI 用法守护用例同一口径）。
function f_dictItemIdHits(text) {
  return String(text ?? '').split('\n')
    .map((line, index) => ({ line, found: line.match(/\b(?:REQ|BUG)-\d{8}-\d{3}\b/g), index }))
    .filter((row) => row.found)
    .map((row) => `第${row.index + 1}行 ${row.found.join('、')}：${row.line.trim().slice(0, 60)}`);
}

// 私有：对一本词典双侧（键与值）扫描，返回「词条 → 命中」清单；dictName 标注所属词典。
function f_scanDictBothSides(dict, dictName) {
  const failures = [];
  for (const [key, value] of Object.entries(dict || {})) {
    for (const [side, text] of [['键（中文原文）', key], ['值（英文译文）', value]]) {
      const hits = f_dictItemIdHits(text);
      if (hits.length) failures.push(`${dictName} ${side}「${String(key).slice(0, 50)}…」：\n  ${hits.join('\n  ')}`);
    }
  }
  return failures;
}

/**
 * 场景：真实看板页面加载的界面词典（静态 EN 与动态 EN_DYNAMIC）键值双侧全文不出现需求/Bug 单号
 * （serve + 浏览器真实入口；词典经显式 Node 契约导入，测试与页面翻译引擎共用同一对象）。
 * 输入：【界面】打开真实看板需求页（页面加载 scripts/web/i18n.js 并挂载词典）；【文件】导入同一词典。
 * 预期：页面侧词典与导入词典同源非空；两本词典的每个键与每个译文都搜不到完整单号。
 * 单号：BUG-20261212-009
 */
test('SC-SETTING-21 界面词典中英双侧全文无单号', async function test_SC_SETTING_21_界面词典中英双侧全文无单号(t) {
  // 输入：【界面】打开真实看板（页面加载词典并挂载 ATBI18N）；【文件】导入同一运行时词典
  const a = i_item(1);
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 页面加载基线：真实页面出现已翻译的界面文本（词典随页面脚本加载并生效），
  // 页面挂载对象按规则经参数传入，不在回调里直接引用 window 内部对象。
  const pageReady = await f.page.evaluate((sel) => Boolean(document.querySelector(sel)), i_SEL.toast.parent || 'body');
  assert.ok(pageReady, '预期 1：真实看板页面应完成渲染（词典随页面脚本加载生效）');
  const dict = i_pageI18n()._dict;

  // 预期 2：双侧全文都没有完整单号（本单清理 Codex 自动派发说明与简报类型异常提示两处词条后应全绿）
  assert.ok(dict && dict.EN && dict.EN_DYNAMIC && Object.keys(dict.EN).length > 100,
    '预期 2 前置：运行时词典应非空（与页面加载同一对象）');
  const failures = [...f_scanDictBothSides(dict.EN, '静态 EN'), ...f_scanDictBothSides(dict.EN_DYNAMIC, '动态 EN_DYNAMIC')];
  assert.deepEqual(failures, [], `预期 2：界面词典不应出现完整单号，命中：\n${failures.join('\n')}`);
});
