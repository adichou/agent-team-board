// REQ-20261219-004 发布模块特性开关（标准模式 / 默认启动形态）黑盒用例：真实页面与生产前后端
// 经 lite 链（i_openBoard → lite-board → atb serve）驱动。测试世界经安装包装器启动、/api/health
// mode=default（标准模式），覆盖：未显式选择时开关默认关、导航无「发布」页签（SC-01）；关闭时
// ?view=build 深链回落需求模块（SC-03）；设置页「特性开关」分区存在、开关显示默认关且切换立即
// 生效（SC-04）；显式开启后刷新仍生效（SC-05）。
// BUG-20261225-004：设置分区入口与面板标题文案「模块开关」改为「特性开关」（只改用户可见文案，
// 存储键 / 面板 id / 开关选择器不变），本文件入口选择器、用例标题与断言消息同步修订；历史登记
// 注记中的「模块开关」为修订前原文，保留不改。
// 分析阶段登记：实现前（页签隐藏、深链回落、设置分区与持久化均未实现）以下用例均为有效断言红灯
// ——SC-01 / SC-03 红在发布页签仍恒渲染、深链仍进入发布模块，SC-04 / SC-05 红在设置页无「模块
// 开关」分区（等待缺失布尔化转 ERR_ASSERTION，红灯不用等待超时形态）。等待与断言分离：等待只做
// 可观察完成信号，结果一律 node assert 断言。用例注释格式：上方「场景：」「输入：」「预期：」
// 「单号：」四要素；用例体内「// 输入：」与「// 预期 N：」逐项标注。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_openBoard } from '../../lib/lite-board.mjs';

// 私有：读当前导航页签的 data-view 序列（页面会话内同步渲染，无需等待）。
async function f_navViews(page) {
  return page.locator('.module-nav [data-view]').evaluateAll(
    (els) => els.map((el) => el.getAttribute('data-view')));
}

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

/**
 * 场景：标准模式（/api/health mode=default）下用户从未显式选择时，发布模块开关默认为关，
 * 顶栏导航不出现「发布」页签，默认落在需求模块。
 * 输入：【界面】空看板打开真实页面（不注入任何开关存储）。
 * 预期：导航页签恰为 需求/任务/命令/设置，不含发布（build）；需求模块视图可见、发布模块视图隐藏。
 * 单号：REQ-20261219-004（SPEC-01）。
 */
test('SC-01 标准模式默认关：导航无发布页签', async function test_SC_01_标准模式默认关(t) {
  // 输入：空看板打开真实页面（无显式选择）
  const f = await i_openBoard(t);
  // 预期 1：导航不含发布页签
  const views = await f_navViews(f.page);
  assert.deepEqual(views, ['status', 'runs', 'commands', 'settings'],
    `标准模式未显式选择时导航不应出现发布页签（实得：${JSON.stringify(views)}）`);
  // 预期 2：需求视图可见、发布视图隐藏
  const reqVisible = await f.page.locator('#reqView').isVisible();
  assert.equal(reqVisible, true, '标准模式默认应落在需求模块');
  const buildHidden = await f.page.locator('#buildView').isHidden();
  assert.equal(buildHidden, true, '发布模块视图应隐藏');
});

/**
 * 场景：开关关闭时，?view=build 深链不进入发布模块，统一回落需求模块。
 * 输入：【界面】标准模式打开页面后，带 view=build 参数重新进入。
 * 预期：落在需求模块（#reqView 可见）；发布模块视图隐藏，导航无发布页签。
 * 单号：REQ-20261219-004（SPEC-03）。
 */
test('SC-03 开关关闭时 view=build 深链回落需求模块', async function test_SC_03_深链回落(t) {
  // 输入：带 view=build 深链进入
  const f = await i_openBoard(t);
  const url = new URL(f.page.url());
  url.searchParams.set('view', 'build');
  await f.page.goto(url.href);
  // 预期 1：落在需求模块（等待布尔化：实现缺失时深链停在发布模块、等不到需求视图，红灯为
  // ERR_ASSERTION 而非等待超时）
  const reqShown = await f.page.locator('#reqView').waitFor({ state: 'visible', timeout: 6_000 }).then(() => true, () => false);
  assert.equal(reqShown, true, '开关关闭时 view=build 深链应回落需求模块');
  // 预期 2：发布视图隐藏且导航无发布页签
  const buildHidden = await f.page.locator('#buildView').isHidden();
  assert.equal(buildHidden, true, '开关关闭时发布模块视图应隐藏');
  const views = await f_navViews(f.page);
  assert.ok(!views.includes('build'), `开关关闭时导航不应有发布页签（实得：${JSON.stringify(views)}）`);
});

/**
 * 场景：标准模式未显式选择时，设置页「特性开关」分区显示发布模块开关、默认关；切换为开后
 * 「发布」页签立即出现（不刷新页面）。
 * 输入：【界面】打开设置页 →「特性开关」面板 → 把「发布模块」开关切为开。
 * 预期：设置页左栏出现「特性开关」分区，面板含「发布模块」开关且默认未勾选（标准模式默认关）；
 * 切为开后导航立即出现发布页签，发布视图可进入。
 * 单号：REQ-20261219-004（SPEC-04）；单号：BUG-20261225-004（分区入口与面板标题文案「模块开关」
 * 改为「特性开关」，入口选择器、用例标题与断言消息同步修订，开关交互断言原样保留）。
 */
test('SC-04 设置页特性开关分区与切换立即生效', async function test_SC_04_设置开关切换(t) {
  // 输入：打开设置页并切入「特性开关」面板
  const f = await i_openBoard(t);
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  await f.page.locator('#settingsView').waitFor({ state: 'visible', timeout: 6000 });
  await f_openModulesPanel(f.page);
  // 预期 1：面板含「发布模块」开关
  const sw = f.page.locator('#settings-modules [data-module-flag="build"]');
  const swShown = await sw.waitFor({ state: 'attached', timeout: 6000 }).then(() => true, () => false);
  assert.equal(swShown, true, '「特性开关」面板应含发布模块开关（[data-module-flag="build"]）');
  // 预期 2：标准模式默认关
  assert.equal(await sw.isChecked(), false, '标准模式未显式选择时发布模块开关应默认未勾选');
  // 输入：切为开
  await sw.check();
  // 预期 3：导航立即出现发布页签且发布视图可进入
  const views = await f_navViews(f.page);
  assert.ok(views.includes('build'), `切换为开后导航应立即出现发布页签（实得：${JSON.stringify(views)}）`);
  await f.page.getByRole('button', { name: '发布', exact: true }).click();
  const buildVisible = await f.page.locator('#buildView').isVisible();
  assert.equal(buildVisible, true, '切换为开后应能进入发布模块');
});

/**
 * 场景：显式开启后，刷新页面与重新进入会话仍按显式选择生效（不再随模式默认回落为关；
 * 刷新后按 REQ-20260910-001 既有快照恢复行为停在刷新前的设置模块）。
 * 输入：【界面】按 SC-04 开启后刷新页面重新进入。
 * 预期：刷新后导航仍含发布页签、开关仍为勾选，发布视图可正常进入。
 * 单号：REQ-20261219-004（SPEC-05）。
 */
test('SC-05 显式开启持久化：刷新后仍生效', async function test_SC_05_显式开启持久化(t) {
  // 输入：开启开关后刷新
  const f = await i_openBoard(t);
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  await f.page.locator('#settingsView').waitFor({ state: 'visible', timeout: 6000 });
  await f_openModulesPanel(f.page);
  const sw = f.page.locator('#settings-modules [data-module-flag="build"]');
  await sw.waitFor({ state: 'attached', timeout: 6000 });
  await sw.check();
  // 刷新页面重新进入（刷新前停在设置模块；按 REQ-20260910-001 既有快照恢复行为，刷新后仍停在
  // 设置模块——不等待 #reqView，等设置视图出现即为应用引导完成 + 快照落位）
  await f.page.reload();
  await f.page.locator('#settingsView').waitFor({ state: 'visible', timeout: 10_000 });
  // 预期 1：刷新后导航仍含发布页签
  const views = await f_navViews(f.page);
  assert.ok(views.includes('build'), `显式开启后刷新应保留发布页签（实得：${JSON.stringify(views)}）`);
  // 输入：重新打开设置面板核对开关勾选态
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  await f.page.locator('#settingsView').waitFor({ state: 'visible', timeout: 6000 });
  await f_openModulesPanel(f.page);
  const sw2 = f.page.locator('#settings-modules [data-module-flag="build"]');
  await sw2.waitFor({ state: 'attached', timeout: 6000 });
  // 预期 1：开关仍为勾选
  assert.equal(await sw2.isChecked(), true, '刷新后发布模块开关应保持勾选（显式选择持久化）');
  // 预期 2：发布视图可正常进入
  await f.page.getByRole('button', { name: '发布', exact: true }).click();
  const buildVisible = await f.page.locator('#buildView').isVisible();
  assert.equal(buildVisible, true, '刷新后应能进入发布模块');
});
