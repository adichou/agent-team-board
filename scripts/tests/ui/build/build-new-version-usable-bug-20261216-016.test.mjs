// BUG-20261216-016 新建版本功能不可用（已发布只读锁误锁全局新建通道）：真实页面黑盒用例，
// 经 lite 链装配（spawn atb serve + 共享浏览器）。覆盖：看板选中已发布版本（真实默认态：
// 列表最新版本自动选中）时，「＋ 新建版本」按钮可点并打开新建面板；面板内版本号输入生效、
// 回车可直接创建；不修改版本号直接点「创建版本计划」按自动建议的下一版本号创建成功——
// 新建版本是全局操作，不受选中版本是否已发布影响。
// 实现前红灯：#bldNewBtn 被只读锁禁用、点击被捕获拦截，三条创建路径全部不可达。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';

// 已发布版本的种子：已发布状态由服务端按确认态（release.confirmedAt，i_isReleased）推导并
// 覆盖回 /api/build/state 的 release.published——version.json 直接写 published 不生效。
const f_PUBLISHED_VERSION = {
  ...i_VERSION, version: '2.0.2', name: '示例版本',
  release: { confirmedAt: '2026-12-16T00:00:00.000Z' },
};

// 等详情区渲染落定：首屏 loading（.rel-loading）结束后 .rel-detail 才出现，立即读取型断言
// 前必须先等就绪，否则与 loading 态竞争（沿用 release-info-tabs 既有口径）。
async function f_waitDetailReady(f) {
  await f.page.locator('#buildView .rel-detail').waitFor();
}

// 等视图文本包含指定片段（异步渲染落定窗口）。
async function f_expectViewText(f, fragment, message) {
  await expect.poll(async () => (await f.page.locator('#buildView').innerText()).includes(fragment), { message }).toBe(true);
}

// 前置观测：新建入口按钮可点（等元素落定后用 node:assert 断言，红灯为有效断言失败）。
async function f_expectNewBtnEnabled(f) {
  const newBtn = f.page.locator('#bldNewBtn');
  await newBtn.waitFor();
  assert.ok(await newBtn.isEnabled(), '「＋ 新建版本」不应被已发布只读锁禁用（选中已发布版本时仍应可点）');
  return newBtn;
}

/** 场景：看板只有一条已发布版本且被默认选中（列表最新自动选中），「＋ 新建版本」是全局操作，仍可打开新建面板。
 * 输入：【数据】一条已发布版本（release.confirmedAt，2.0.2）；【操作】点「＋ 新建版本」。
 * 预期：按钮可点（不被只读锁禁用）；点击后新建面板出现（版本号输入框与「创建版本计划」按钮可见）。
 * 单号：BUG-20261216-016
 */
test('SC-01 已发布版本选中时新建版本按钮可点且面板可打开', async function testNewVersionPanelOpensWhenPublishedSelected(t) {
  const f = await i_openBuild(t, { versions: [f_PUBLISHED_VERSION] });
  await f_waitDetailReady(f);
  // 基线：当前选中的确实是已发布版本（详情状态徽标「已发布」）
  await f_expectViewText(f, '已发布', '基线：详情区应显示「已发布」状态徽标');
  // 输入：点「＋ 新建版本」
  // 预期 1：按钮不被已发布只读锁禁用
  const newBtn = await f_expectNewBtnEnabled(f);
  await newBtn.click();
  // 预期 2：点击后新建面板出现
  await expect(f.page.locator('#bldNewVersion'), '点「＋ 新建版本」应打开新建面板（版本号输入框可见）').toBeVisible();
  await expect(f.page.locator('#bldCreateBtn'), '新建面板应显示「创建版本计划」按钮').toBeVisible();
});

/** 场景：已发布版本选中时，新建面板内输入版本号生效、按回车可直接提交创建（键盘路径不被锁定拦截）。
 * 输入：【数据】一条已发布版本（2.0.2）；【操作】开面板，把版本号改为 9.9.9 后按 Enter。
 * 预期 1：创建请求按输入的 9.9.9 发出（输入事件与回车键事件都不得被只读锁拦截）。
 * 预期 2：创建成功后版本页签出现 9.9.9。
 * 单号：BUG-20261216-016
 */
test('SC-02 已发布版本选中时面板输入生效且回车可直接创建', async function testEnterSubmitsCreateWhenPublishedSelected(t) {
  const f = await i_openBuild(t, { versions: [f_PUBLISHED_VERSION] });
  await f_waitDetailReady(f);
  await f_expectViewText(f, '已发布', '基线：详情区应显示「已发布」状态徽标');
  // 输入：开面板、填入 9.9.9 并按回车
  // 前置：新建入口不被只读锁禁用（键盘路径的前置，实现前红灯点）
  const newBtn = await f_expectNewBtnEnabled(f);
  await newBtn.click();
  const input = f.page.locator('#bldNewVersion');
  await input.fill('9.9.9');
  await input.press('Enter');
  // 预期 1：创建请求按输入的版本号发出
  await expect.poll(() => f.requests('POST', '/api/build/version').length, { message: '回车应发出创建版本请求' }).toBe(1);
  const sent = JSON.parse(f.requests('POST', '/api/build/version')[0].body);
  assert.equal(sent.version, '9.9.9', `创建请求应携带输入的版本号 9.9.9，实得：${sent.version}`);
  // 预期 2：创建成功后版本页签出现新版本号
  await f_expectViewText(f, '9.9.9', '创建成功后版本页签应出现新版本号 9.9.9');
});

/** 场景：已发布版本选中时，不修改版本号直接点「创建版本计划」，按自动建议的下一版本号创建成功（默认值路径）。
 * 输入：【数据】一条已发布版本（2.0.2，建议号自动为 2.0.3）；【操作】开面板后直接点「创建版本计划」。
 * 预期 1：创建请求携带自动建议的 2.0.3（面板默认值可直接提交，不需手工输入）。
 * 预期 2：创建成功后版本页签出现 2.0.3。
 * 单号：BUG-20261216-016
 */
test('SC-03 已发布版本选中时按建议版本号直接创建成功', async function testCreateWithSuggestedVersionWhenPublishedSelected(t) {
  const f = await i_openBuild(t, { versions: [f_PUBLISHED_VERSION] });
  await f_waitDetailReady(f);
  await f_expectViewText(f, '已发布', '基线：详情区应显示「已发布」状态徽标');
  // 输入：开面板后不改版本号，直接点「创建版本计划」
  // 前置：新建入口不被只读锁禁用（默认值路径的前置，实现前红灯点）
  const newBtn = await f_expectNewBtnEnabled(f);
  await newBtn.click();
  await f.page.locator('#bldCreateBtn').click();
  // 预期 1：创建请求携带自动建议的下一版本号 2.0.3
  await expect.poll(() => f.requests('POST', '/api/build/version').length, { message: '点「创建版本计划」应发出创建请求' }).toBe(1);
  const sent = JSON.parse(f.requests('POST', '/api/build/version')[0].body);
  assert.equal(sent.version, '2.0.3', `未修改版本号时创建请求应携带自动建议的 2.0.3，实得：${sent.version}`);
  // 预期 2：创建成功后版本页签出现建议版本号
  await f_expectViewText(f, '2.0.3', '创建成功后版本页签应出现新版本号 2.0.3');
});
