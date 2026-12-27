// BUG-20261225-004 设置分区文案「模块开关」→「特性开关」黑盒用例：真实页面与生产前后端经 lite 链
// （i_openSettings → lite-board → atb serve）驱动。覆盖：中文界面下设置页左栏入口与面板标题显示
// 「特性开关」且不再出现旧名「模块开关」（SC-01）；英文界面下入口与面板标题为 Feature flags 且
// 不再出现旧译名 Module flags（SC-02）。
// 分析阶段登记：文案落地前（页面仍显示「模块开关」/ Module flags）两例均为有效断言红灯——SC-01
// 红在「特性开关」入口缺失（布尔化转 ERR_ASSERTION），SC-02 红在 Feature flags 入口缺失；旧名的
// 负向断言（清零）在当前装配下同样失败（旧名仍在页面上），红灯不用等待超时形态收口。等待与断言
// 分离：等待只做可观察完成信号，结果一律 node assert / expect 断言。用例注释格式：上方「场景：」
// 「输入：」「预期：」「单号：」四要素；用例体内「// 输入：」与「// 预期 N：」逐项标注。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openSettings } from '../../lib/setting_util.mjs';

// 等待一律用定位器自动等待（真实完成信号），不使用页面内 document 回调，无需浏览器全局声明。
// 绘制完成信号：指定标签（中文「设置分区」/ 英文「Settings sections」）的左栏导航里出现分类
// 按钮——导航与全部面板由同一次装配同步渲染，按钮可见即面板分区已落 DOM，其后的同步清点
// 不再有抢跑窗口。
async function f_expectNavPainted(f, label) {
  await expect(f.page.getByRole('navigation', { name: label, exact: true }).getByRole('button').first(),
    `设置分区导航（${label}）应绘制完成`).toBeVisible();
}

// 可观察完成信号：分区入口出现与否布尔化（红灯等待预算取短值控制整文件执行时长，实现后路径
// 用更长预算；实现缺失时红灯为 ERR_ASSERTION 而非等待超时）。
async function f_waitNavButton(nav, name, timeout = 3000) {
  return nav.getByRole('button', { name, exact: true })
    .waitFor({ state: 'attached', timeout }).then(() => true, () => false);
}

/**
 * 场景：中文界面下，设置页左栏第八分区入口与右侧面板标题显示「特性开关」，不再出现旧名
 * 「模块开关」；面板内「发布模块」开关项文案保持不变，分区位置仍在「数据布局」之后。
 * 输入：【界面】标准看板打开真实页面，进入设置页（默认中文界面），等左栏导航绘制完成。
 * 预期：左栏存在「特性开关」入口、不存在「模块开关」入口；「特性开关」为第八项且第七项仍是
 * 「数据布局」；点击入口后面板标题逐字为「特性开关」，面板含「发布模块」开关项及其说明文案。
 * 单号：BUG-20261225-004（EXPECT-01）。
 */
test('SC-01 设置页分区入口与面板标题为特性开关', async function test_SC_01_特性开关文案(t) {
  // 输入：打开设置页（默认中文界面）并等导航绘制完成
  const f = await i_openSettings(t);
  await f_expectNavPainted(f, '设置分区');
  const nav = f.page.getByRole('navigation', { name: '设置分区', exact: true });
  // 预期 1：入口为「特性开关」且不再出现旧名「模块开关」
  const appeared = await f_waitNavButton(nav, '特性开关');
  assert.equal(appeared, true, '设置页左栏应出现「特性开关」分区入口（BUG-20261225-004 文案修订）');
  assert.equal(await nav.getByRole('button', { name: '模块开关', exact: true }).count(), 0,
    '设置页左栏不应再出现旧名「模块开关」入口');
  // 预期 2：位置不变——「特性开关」为第八项且插在「数据布局」之后
  const names = await nav.getByRole('button').allTextContents();
  assert.equal(names[7], '特性开关', `第八分区入口应为「特性开关」，实得：${names[7] ?? '（不足八项）'}`);
  assert.equal(names[6], '数据布局', `「特性开关」应插在「数据布局」之后（第七项），实得：${names[6] ?? '（不足七项）'}`);
  // 预期 3：切入面板后面板标题逐字为「特性开关」，面板内「发布模块」开关项与说明原样保留
  await nav.getByRole('button', { name: '特性开关', exact: true }).click();
  await expect(f.page.locator('#settings-modules'), '应切入特性开关面板（面板 id 不随文案改名）').toBeVisible();
  const title = await f.page.locator('#settings-modules h4').textContent();
  assert.equal(title, '特性开关', `特性开关面板标题应逐字为「特性开关」，实得：${title}`);
  const sw = f.page.locator('#settings-modules [data-module-flag="build"]');
  await expect(sw, '面板应仍含「发布模块」开关项（选择器不随文案改名）').toBeVisible();
  await expect(f.page.locator('#settings-modules'), '面板应保留「发布模块」开关项文案').toContainText('发布模块');
});

/**
 * 场景：英文界面下，设置页第八分区入口与面板标题为 Feature flags（复用产品既有词条），不再出现
 * 旧译名 Module flags。
 * 输入：【界面】打开设置页后点 #btnLang 切英文，等翻译重绘完成再清点英文导航。
 * 预期：英文左栏存在「Feature flags」入口、不存在「Module flags」入口；切入面板后面板标题逐字
 * 为「Feature flags」。
 * 单号：BUG-20261225-004（EXPECT-02）。
 */
test('SC-02 英文界面分区入口为 Feature flags', async function test_SC_02_英文FeatureFlags(t) {
  // 输入：打开设置页并切英文界面（等待信号：英文标签的左栏导航出现分类按钮，等价于翻译重绘落定）
  const f = await i_openSettings(t);
  await f.page.locator('#btnLang').click();
  await f_expectNavPainted(f, 'Settings sections');
  const englishNav = f.page.getByRole('navigation', { name: 'Settings sections', exact: true });
  // 预期 1：入口为 Feature flags 且不再出现旧译名 Module flags
  const appeared = await f_waitNavButton(englishNav, 'Feature flags');
  assert.equal(appeared, true, '英文界面应出现 Feature flags 分区入口（复用既有词条，BUG-20261225-004）');
  assert.equal(await englishNav.getByRole('button', { name: 'Module flags', exact: true }).count(), 0,
    '英文界面不应再出现旧译名 Module flags 入口');
  // 预期 2：切入面板后面板标题逐字为 Feature flags
  await englishNav.getByRole('button', { name: 'Feature flags', exact: true }).click();
  await expect(f.page.locator('#settings-modules'), '应切入 Feature flags 面板').toBeVisible();
  const title = await f.page.locator('#settings-modules h4').textContent();
  assert.equal(title, 'Feature flags', `英文面板标题应逐字为 Feature flags，实得：${title}`);
});
