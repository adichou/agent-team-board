// REQ-20261219-004 发布模块特性开关（调试模式 / 源码启动）黑盒用例：真实页面与生产前后端经
// lite 链驱动。调试模式在装配前提内构造：i_openBoard env 注入 ATB_MODE，lite-board 按源码启动
// 形态直接以 node 运行真实 atb.mjs 起 serve（不经安装包装器——包装器的 --via-wrapper 标记会让
// serve 判回 default 并覆写守护进程 env，见 lite-board.mjs 装配注释），/api/health mode=beta。
// 覆盖：未显式选择时开关默认为开、「发布」页签在位且可进入发布模块、设置页「特性开关」分区
// 显示默认开（SC-02）；调试模式下显式关闭后页签立即消失且刷新后仍按显式关闭生效（SC-06，
// 刷新后按 REQ-20260910-001 既有快照恢复行为停在设置模块）。
// BUG-20261225-004：设置分区入口与面板标题文案「模块开关」改为「特性开关」（只改用户可见文案，
// 存储键 / 面板 id / 开关选择器不变），本文件入口选择器与断言消息同步修订；历史登记注记中的
// 「模块开关」为修订前原文，保留不改。
// 分析阶段登记：实现前设置页无「模块开关」分区，SC-02 红在分区缺失（布尔化转 ERR_ASSERTION），
// SC-06 红在无开关可关（页签无法消失）；SC-02 的「默认开」断言在实现后继续守护回归。等待与
// 断言分离，结果一律 node assert 断言。用例注释格式：上方「场景：」「输入：」「预期：」
// 「单号：」四要素；用例体内「// 输入：」与「// 预期 N：」逐项标注。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_openBoard } from '../../lib/lite-board.mjs';

// 私有：设置页左栏「特性开关」分区按钮出现与否布尔化（实现缺失时红灯为 ERR_ASSERTION 而非等待
// 超时；红灯等待预算取短值控制整文件执行时长，实现后路径用更长预算）。
async function f_waitModulesNav(page, timeout = 6000) {
  const appeared = await page.getByRole('navigation', { name: '设置分区', exact: true })
    .getByRole('button', { name: '特性开关', exact: true })
    .waitFor({ state: 'attached', timeout }).then(() => true, () => false);
  assert.equal(appeared, true, '设置页左栏应出现「特性开关」分区按钮');
}

// 私有：切入「特性开关」面板（先布尔化断言按钮存在，再点击并断言面板可见）。
async function f_openModulesPanel(page) {
  await f_waitModulesNav(page);
  await page.getByRole('navigation', { name: '设置分区', exact: true })
    .getByRole('button', { name: '特性开关', exact: true }).click();
  const shown = await page.locator('#settings-modules')
    .waitFor({ state: 'visible', timeout: 6000 }).then(() => true, () => false);
  assert.equal(shown, true, '「特性开关」面板应可见（#settings-modules）');
}

// 私有：读当前导航页签的 data-view 序列（页面会话内同步渲染，无需等待）。
async function f_navViews(page) {
  return page.locator('.module-nav [data-view]').evaluateAll(
    (els) => els.map((el) => el.getAttribute('data-view')));
}

/**
 * 场景：调试模式（源码启动，/api/health mode=beta）下用户从未显式选择时，发布模块开关默认为开：
 * 导航含「发布」页签、可进入发布模块，设置页「特性开关」分区中该开关为勾选态。
 * 输入：【界面】源码启动形态（env 注入 ATB_MODE，lite-board 直接以 node 运行真实 atb.mjs 起
 * serve）的空看板打开真实页面（不注入任何开关存储）。
 * 预期：健康接口 /api/health 的 mode 字段为 beta（装配前提自证，不依赖实现）；导航含发布
 * （build）页签、点击后发布模块视图可见；设置页左栏出现「特性开关」分区，面板含「发布模块」
 * 开关且默认勾选（调试模式默认开）。
 * 单号：REQ-20261219-004（SPEC-02）；单号：BUG-20261225-004（分区入口与面板标题文案「模块开关」
 * 改为「特性开关」，入口选择器与断言消息同步修订，开关交互断言原样保留）。
 */
test('SC-02 调试模式默认开：页签在位且开关默认勾选', async function test_SC_02_调试模式默认开(t) {
  // 输入：调试模式空看板打开真实页面
  const f = await i_openBoard(t, { env: { ATB_MODE: 'beta' } });
  // 预期 1：健康接口 mode=beta（调试模式装配前提）
  const health = await f.environment.http.request('GET', '/api/health');
  assert.equal(health.json && health.json.mode, 'beta', `调试模式装配应使 /api/health mode=beta（实得：${JSON.stringify(health.json && health.json.mode)}）`);
  // 预期 2：导航含发布页签且可进入
  const views = await f_navViews(f.page);
  assert.ok(views.includes('build'), `调试模式未显式选择时导航应含发布页签（实得：${JSON.stringify(views)}）`);
  await f.page.getByRole('button', { name: '发布', exact: true }).click();
  const buildVisible = await f.page.locator('#buildView').isVisible();
  assert.equal(buildVisible, true, '调试模式默认应能进入发布模块');
  // 输入：打开设置页并切入「特性开关」面板
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  await f.page.locator('#settingsView').waitFor({ state: 'visible', timeout: 6000 });
  await f_openModulesPanel(f.page);
  // 预期 2：发布模块开关默认勾选
  const sw = f.page.locator('#settings-modules [data-module-flag="build"]');
  const swShown = await sw.waitFor({ state: 'attached', timeout: 6000 }).then(() => true, () => false);
  assert.equal(swShown, true, '「特性开关」面板应含发布模块开关（[data-module-flag="build"]）');
  assert.equal(await sw.isChecked(), true, '调试模式未显式选择时发布模块开关应默认勾选');
});

/**
 * 场景：调试模式下显式关闭发布模块开关后，「发布」页签立即消失、发布视图回落隐藏，刷新页面
 * 后仍按显式关闭生效（不再随调试模式默认回落为开；刷新后按 REQ-20260910-001 既有行为停在
 * 刷新前的设置模块）。
 * 输入：【界面】调试模式打开页面 → 设置「特性开关」面板把「发布模块」开关切为关 → 刷新重进。
 * 预期：切换后导航立即不含发布页签；刷新后导航仍不含发布页签、开关保持未勾选。
 * 单号：REQ-20261219-004（SPEC-02 / SPEC-05）。
 */
test('SC-06 调试模式显式关闭：立即生效且刷新后持久', async function test_SC_06_调试模式显式关闭(t) {
  // 输入：调试模式打开页面，切入「特性开关」面板并关闭发布模块
  const f = await i_openBoard(t, { env: { ATB_MODE: 'beta' } });
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  await f.page.locator('#settingsView').waitFor({ state: 'visible', timeout: 6000 });
  await f_openModulesPanel(f.page);
  const sw = f.page.locator('#settings-modules [data-module-flag="build"]');
  await sw.waitFor({ state: 'attached', timeout: 6000 });
  await sw.uncheck();
  // 预期 1：导航立即不含发布页签
  const views = await f_navViews(f.page);
  assert.ok(!views.includes('build'), `显式关闭后导航应立即不含发布页签（实得：${JSON.stringify(views)}）`);
  // 输入：刷新页面重新进入（刷新前停在设置模块；按 REQ-20260910-001 既有快照恢复行为，
  // 刷新后仍停在设置模块——不等待 #reqView，等设置视图出现即为应用引导完成 + 快照落位）
  await f.page.reload();
  await f.page.locator('#settingsView').waitFor({ state: 'visible', timeout: 10_000 });
  // 预期 2：刷新后仍按显式关闭生效
  const viewsAfter = await f_navViews(f.page);
  assert.ok(!viewsAfter.includes('build'), `刷新后应保持显式关闭、导航不含发布页签（实得：${JSON.stringify(viewsAfter)}）`);
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  await f.page.locator('#settingsView').waitFor({ state: 'visible', timeout: 6000 });
  await f_openModulesPanel(f.page);
  const sw2 = f.page.locator('#settings-modules [data-module-flag="build"]');
  await sw2.waitFor({ state: 'attached', timeout: 6000 });
  assert.equal(await sw2.isChecked(), false, '刷新后发布模块开关应保持未勾选（显式关闭持久化）');
});
