// 设置页左栏分类 + 单屏面板：导航切换、草稿保留、响应式与局部失败重试（REQ-20261031-001 单屏面板化）。
// 代码规范已去配置化（规则以项目 eslint.config.mjs 接线为准），设置页不再提供规则面板；
// REQ-20261210-006 起「官网配置」入口随页面下线移除；REQ-20261210-013 起左栏为五类分区
// （任务流程/定时发布/上架目标/Git 工作流/数据布局，计数断言随 BUG-20261212-002 由四修订为五）；
// REQ-20261216-004 起左栏为六类分区（新增「依赖库调试」，计数断言由五修订为六）；
// REQ-20261224-003 起左栏为七类分区（新增「项目目录」插在「任务流程」之后，计数断言由六修订为七）；
// REQ-20261219-004 起左栏为八类分区（新增「模块开关」插在「数据布局」之后，计数断言随 BUG-20261225-002 由七修订为八）。
// BUG-20261225-004：分区入口文案「模块开关」改为「特性开关」（只改用户可见文案）——本文件仅诊断消息
// 文字同步（计数断言为数量等值、不绑定文案名），历史注记保留原文。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { i_openSettings } from '../../lib/setting_util.mjs';
import { i_BOARD_ROOT } from '../../lib/lite-board.mjs';

/** 场景：面板点按切换，跨面板切换保留未保存草稿且不保存。
 * 输入：【界面】编辑自动计划草稿并跨面板往返；再在上架目标面板选择 App Store 单选并跨面板往返。
 * 预期：左栏八个分类入口齐备且互不重叠、无「官网配置」入口；点按切换保留自动计划草稿；单选草稿由模型承载，重绘与跨面板往返后仍保留；任务设置与上架目标保存接口均无请求。
 * 单号：REQ-20261031-001；单号：REQ-20261210-006（「官网配置」入口随页面下线移除，面板数 5→4，官网草稿段改为上架目标单选；单选 change 触发整页重绘属上架目标分区既有交互（SC-3 禁改），自动计划草稿断言置于单选操作之前，重绘路径上只断言模型承载的单选草稿）；单号：BUG-20261212-002（REQ-20261210-013 按确认规格在「任务流程」后新增「定时发布」第五分区，分区计数断言 4→5 属确认布局的如实更新，官网下线与其余断言原样保留）；单号：REQ-20261216-004（按确认规格 SPEC-01 新增「依赖库调试」第六分区（实现插在「定时发布」之后），分区计数断言 5→6 属确认布局的如实更新，其余断言原样保留）；单号：REQ-20261224-003（按确认规格 SPEC-01 新增「项目目录」第七分区（实现插在「任务流程」之后），分区计数断言 6→7 属确认布局的如实更新，其余断言原样保留）；单号：REQ-20261219-004 / BUG-20261225-002（按确认规格 SPEC-04 新增「模块开关」第八分区（实现插在「数据布局」之后、任何模式下恒有），其测试提交漏改本文件致 8 !== 7 稳定红灯，BUG-20261225-002 补修：分区计数断言 7→8 属确认布局的如实更新，其余断言原样保留）；单号：BUG-20261225-004（分区入口文案「模块开关」改为「特性开关」，本文件仅诊断消息文字同步，计数断言与测试结果不变）。 */
test('SC-SETTINGS-LAYOUT-01 面板切换保留未保存输入', async function testSettingsPanelSwitchKeepsDrafts(t) {
  const f = await i_openSettings(t);
  // 等左栏分类导航渲染落定再清点
  await f.page.waitForFunction(() => {
    const nav = document.querySelector('nav[aria-label="设置分区"]');
    return !!nav && nav.querySelectorAll('button').length > 0;
  }, null, { timeout: 20_000 });
  const nav = f.page.getByRole('navigation', { name: '设置分区', exact: true });
  // 预期 1：恰好八个分类入口且无「官网配置」（REQ-20261210-006 页面下线；REQ-20261210-013 新增定时发布分区，BUG-20261212-002 计数 4→5；REQ-20261216-004 新增依赖库调试分区，计数 5→6；REQ-20261224-003 新增项目目录分区，计数 6→7；REQ-20261219-004 新增模块开关分区，BUG-20261225-002 计数 7→8；BUG-20261225-004 第八分区文案改「特性开关」）
  assert.equal(await nav.getByRole('button').count(), 8, '八个设置分区均有分类入口（官网配置入口已下线；定时发布为第五分区，依赖库调试为第六分区，项目目录为第七分区，特性开关为第八分区）');
  assert.equal(await nav.getByRole('button', { name: '官网配置', exact: true }).count(), 0, '设置页不应再有「官网配置」入口');
  // 输入：编辑自动计划草稿，跨面板往返——点按切换只翻面板不重绘，DOM 草稿天然保留
  await f.page.locator('#tsAutoPlan').check();
  await nav.getByRole('button', { name: '上架目标', exact: true }).click();
  await nav.getByRole('button', { name: '任务流程', exact: true }).click();
  // 预期 2：面板点按切换不能丢弃自动计划草稿（断言先于单选操作：单选 change 触发的整页重绘会按模型重建任务面板，不在本规格路径上）
  await expect(f.page.locator('#tsAutoPlan'), '切换不能丢弃自动计划草稿').toBeChecked();
  // 输入：上架目标面板选择 App Store 单选——草稿由模型承载，change 触发整页重绘后按模型回显（重绘后仍可恢复）
  await nav.getByRole('button', { name: '上架目标', exact: true }).click();
  await f.page.locator('input[name="releaseTarget"][value="app-store"]').check();
  // 输入：遍历其余面板
  for (const name of ['Git 工作流', '数据布局']) {
    await nav.getByRole('button', { name, exact: true }).click();
    await expect(f.page.locator('.settings-panel:not([hidden]) .cx-config'), `${name}面板应展示内容`).toBeVisible();
  }
  await nav.getByRole('button', { name: '上架目标', exact: true }).click();
  // 预期 3：切换与单选重绘不能重置上架目标草稿（模型承载，重绘与跨面板往返后仍保留）
  await expect(f.page.locator('input[name="releaseTarget"][value="app-store"]'), '切换不能重置上架目标草稿').toBeChecked();
  // 预期 4：切换后其余面板保持隐藏
  await expect(f.page.locator('#settings-flow'), '切换后其余面板保持隐藏').toBeHidden();
  // 预期 5：浏览与切换不产生保存请求（单选选择只更新本地模型，不落盘）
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

/** 场景：任务设置读取失败时局部报错，重试恢复且面板切换不受影响；设置页无官网配置入口，其余分区互不拖累。
 * 输入：【网络】任务设置读取持续 503，重试前解除；【界面】重试后切换到数据布局面板。
 * 预期：设置页无「官网配置」入口（REQ-20261210-006 页面下线）；任务流程面板显示局部错误，重试恢复表单；
 * 其余面板照常可切换，不产生保存请求。
 * 单号：REQ-20261031-001；单号：REQ-20261210-006（官网入口存在性断言随页面下线加入，其余分区互不拖累口径）。 */
test('SC-SETTINGS-LAYOUT-04 任务设置加载失败仍可重试与切换', async function testTaskSettingsFailureRetryAndSwitch(t) {
  const f = await i_openSettings(t, { faults: [{ method: 'GET', path: '/api/tasks/settings', status: 503, body: { error: '设置暂不可读' } }] });
  // 预期 0：设置页无「官网配置」入口（REQ-20261210-006 页面下线；当前入口仍在，红灯）——其余分区互不拖累
  await f.page.waitForFunction(() => {
    const nav = document.querySelector('nav[aria-label="设置分区"]');
    return !!nav && nav.querySelectorAll('button').length > 0;
  }, null, { timeout: 20_000 });
  assert.equal(await f.page.getByRole('navigation', { name: '设置分区', exact: true }).getByRole('button', { name: '官网配置', exact: true }).count(), 0,
    'SC-SETTINGS-LAYOUT-04 任务设置加载失败仍可重试与切换：设置页不应再有官网配置入口');
  await expect(f.page.locator('#settings-flow'), '错误显示在任务流程面板').toContainText('设置暂不可读');
  f.clearFaults();
  await f.page.locator('#tsRetry').click();
  await expect(f.page.locator('#tsAutoPlan'), '重试恢复任务设置表单').toBeEnabled();
  await expect(f.page.locator('#settings-flow'), '重试清除旧错误').not.toContainText('设置暂不可读');
  await f.page.getByRole('navigation', { name: '设置分区', exact: true }).getByRole('button', { name: '数据布局', exact: true }).click();
  await expect(f.page.locator('#settings-layout .cx-config'), '局部失败不阻塞其余面板切换').toBeVisible();
  assert.equal(f.requests('POST', '/api/tasks/settings').length, 0, '读取和重试均不写设置');
});
