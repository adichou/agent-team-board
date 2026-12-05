// 设置页左栏分类 + 单屏面板：导航切换、草稿保留、响应式与局部失败重试（REQ-20261031-001 单屏面板化）。
// 代码规范已去配置化（规则以项目 eslint.config.mjs 接线为准），设置页不再提供规则面板。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { i_openSettings } from '../../lib/setting_util.mjs';
import { i_BOARD_ROOT } from '../../lib/lite-board.mjs';

/** 场景：五个面板点按切换，跨面板切换保留未保存草稿且不保存。
 * 输入：【界面】编辑自动计划与官网草稿，在五个面板间往返定位。
 * 预期：五个分类均可切换且互不重叠；草稿保留；任务设置与官网配置保存接口均无请求。
 * 单号：REQ-20261031-001。 */
test('SC-SETTINGS-LAYOUT-01 面板切换保留未保存输入', async function testSettingsPanelSwitchKeepsDrafts(t) {
  const f = await i_openSettings(t);
  const nav = f.page.getByRole('navigation', { name: '设置分区', exact: true });
  await expect(nav.getByRole('button'), '五个设置面板均有分类入口').toHaveCount(5);
  await f.page.locator('#tsAutoPlan').check();
  await nav.getByRole('button', { name: '官网配置', exact: true }).click();
  await f.page.locator('#homepageRoot').fill('/mock/unsaved-homepage');
  await nav.getByRole('button', { name: '任务流程', exact: true }).click();
  await expect(f.page.locator('#tsAutoPlan'), '切换不能丢弃自动计划草稿').toBeChecked();
  await nav.getByRole('button', { name: '官网配置', exact: true }).click();
  await expect(f.page.locator('#homepageRoot'), '切换不能重置官网草稿').toHaveValue('/mock/unsaved-homepage');
  for (const name of ['上架目标', 'Git 工作流', '数据布局']) {
    await nav.getByRole('button', { name, exact: true }).click();
    await expect(f.page.locator('.settings-panel:not([hidden]) .cx-config'), `${name}面板应展示内容`).toBeVisible();
  }
  await expect(f.page.locator('#settings-flow'), '切换后其余面板保持隐藏').toBeHidden();
  for (const api of ['/api/tasks/settings', '/api/build-publish/config']) {
    assert.equal(f.requests('POST', api).length, 0, `${api}不能由面板切换触发保存`);
  }
});

/** 场景：面板底部工具条保存仍然真实落盘，保存后当前面板保持展示。
 * 输入：【界面】任务流程面板勾选自动计划并保存；上架目标面板选择 App Store 并保存。
 * 预期：两个保存接口各收到一次请求，设置文件与配置真实变化，无整页跳转。
 * 单号：REQ-20261031-001。 */
test('SC-SETTINGS-LAYOUT-02 面板内保存落盘且不离开面板', async function testPanelSavePersistsAndStays(t) {
  const f = await i_openSettings(t);
  await f.page.locator('#tsAutoPlan').check();
  await f.page.locator('#tsSave').click();
  await f.page.locator('#tsStatus').filter({ hasText: '已保存' }).waitFor();
  const saved = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/tasks/settings.json`));
  assert.equal(saved.refine.autoPlanAfterDone, true, '自动计划应真实落盘');
  // REQ-20261203-001 起任务流程面板含「测试运行器」分区（两个 .cx-config）——严格模式需 .first()，
  // 断言意图不变：保存后面板内容仍在展示，未离开当前面板（BUG-20261204-005 迁移登记）
  await expect(f.page.locator('#settings-flow .cx-config').first(), '保存后不离开当前面板').toBeVisible();

  await f.page.getByRole('navigation', { name: '设置分区', exact: true }).getByRole('button', { name: '上架目标', exact: true }).click();
  await f.page.locator('input[name="releaseTarget"][value="app-store"]').check();
  await f.page.locator('#rtSave').click();
  await expect(f.page.locator('#settings-target .cx-config'), '上架目标保存仍在原面板反馈').toContainText('已保存');
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 1, '上架目标应恰好保存一次');
});

/** 场景：手机和平板宽度下分类入口收成横滑行且内容不溢出，可切到任意面板。
 * 输入：【界面】390 与 768 宽度下逐面板切换并切英文核对。
 * 预期：分类入口在视口内、页面不横向溢出、英文文案可读。
 * 单号：REQ-20261031-001。 */
test('SC-SETTINGS-LAYOUT-03 手机和平板布局可操作', async function testResponsivePanelsOperable(t) {
  const f = await i_openSettings(t);
  for (const width of [390, 768]) {
    await f.page.setViewportSize({ width, height: 844 });
    const nav = f.page.getByRole('navigation', { name: '设置分区', exact: true });
    await expect(nav, `${width}像素下分类入口保持可用`).toBeInViewport();
    await nav.getByRole('button', { name: '数据布局', exact: true }).click();
    await expect(f.page.locator('#settings-layout .cx-config'), `${width}像素下可打开数据布局面板`).toBeVisible();
    const fits = await f.page.locator('#settingsView').evaluate(element => element.scrollWidth <= element.clientWidth + 1);
    assert.equal(fits, true, `${width}像素下设置内容不能横向溢出`);
  }
  await f.page.setViewportSize({ width: 390, height: 844 });
  await f.page.locator('#btnLang').click();
  const englishNav = f.page.getByRole('navigation', { name: 'Settings sections', exact: true });
  await englishNav.getByRole('button', { name: 'Data layout', exact: true }).click();
  const navBox = await englishNav.boundingBox();
  const panelBox = await f.page.locator('#settings-layout .cx-config').boundingBox();
  assert.ok(navBox && panelBox && panelBox.y >= navBox.y + navBox.height, '窄屏英文分类行换行后不能遮住面板内容');
  assert.equal(f.requests('POST', '/api/tasks/settings').length, 0, '浏览布局不能触发保存');
});

/** 场景：任务设置读取失败时局部报错，重试恢复且面板切换不受影响。
 * 输入：【网络】任务设置读取持续 503，重试前解除；【界面】重试后切换到数据布局面板。
 * 预期：任务流程面板显示局部错误，重试恢复表单；其余面板照常可切换，不产生保存请求。
 * 单号：REQ-20261031-001。 */
test('SC-SETTINGS-LAYOUT-04 任务设置加载失败仍可重试与切换', async function testTaskSettingsFailureRetryAndSwitch(t) {
  const f = await i_openSettings(t, { faults: [{ method: 'GET', path: '/api/tasks/settings', status: 503, body: { error: '设置暂不可读' } }] });
  await expect(f.page.locator('#settings-flow'), '错误显示在任务流程面板').toContainText('设置暂不可读');
  f.clearFaults();
  await f.page.locator('#tsRetry').click();
  await expect(f.page.locator('#tsAutoPlan'), '重试恢复任务设置表单').toBeEnabled();
  await expect(f.page.locator('#settings-flow'), '重试清除旧错误').not.toContainText('设置暂不可读');
  await f.page.getByRole('navigation', { name: '设置分区', exact: true }).getByRole('button', { name: '数据布局', exact: true }).click();
  await expect(f.page.locator('#settings-layout .cx-config'), '局部失败不阻塞其余面板切换').toBeVisible();
  assert.equal(f.requests('POST', '/api/tasks/settings').length, 0, '读取和重试均不写设置');
});
