// 设置页分区定位、规则折叠与响应式操作；经真实页面和服务保存，保持既有设置合同。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { t_openSettings } from '../../lib/setting_util.mjs';
import { t_PROJECT_ROOT, t_BOARD_ROOT } from '../../lib/lite-board.mjs';

// 私有：装配 JS 项目清单，规则目录由真实服务提供。
function f_seedNode(fs) {
  fs.writeFileSync(`${t_PROJECT_ROOT}/package.json`, '{"name":"settings-layout","type":"module"}');
}

/** 场景：四组导航定位对应设置，跨区定位保留草稿且不保存。
 * 输入：【文件】JS 项目；【界面】编辑自动计划、litenvi 与官网草稿，依次定位四组。
 * 预期：对应标题进入视口，所有草稿保留，三个设置保存接口均无请求。
 * 单号：REQ-20261031-001。 */
test('SC-SETTINGS-LAYOUT-01 分区导航保留未保存输入', async t => {
  const f = await t_openSettings(t, { seed: f_seedNode });
  const nav = f.page.getByRole('navigation', { name: '设置分区', exact: true });
  await expect(nav.getByRole('link'), '四个设置分区均有导航').toHaveCount(4);
  await f.page.locator('#tsAutoPlan').check();
  await f.page.locator('#tsLitenvi').selectOption('true');
  await f.page.locator('#homepageRoot').fill('/mock/unsaved-homepage');
  for (const [name, target] of [['任务流程', '#settings-automation'], ['代码规范', '#settings-quality'], ['发布与官网', '#settings-publishing'], ['项目维护', '#settings-maintenance']]) {
    await nav.getByRole('link', { name, exact: true }).click();
    await expect(f.page.locator(`${target} > header`), `${name}应定位到对应分区`).toBeInViewport();
  }
  await nav.getByRole('link', { name: '任务流程', exact: true }).click();
  await expect(f.page.locator('#tsAutoPlan'), '定位不能丢弃自动计划草稿').toBeChecked();
  await expect(f.page.locator('#tsLitenvi'), '定位不能丢弃依赖选择').toHaveValue('true');
  await expect(f.page.locator('#homepageRoot'), '定位不能重置官网草稿').toHaveValue('/mock/unsaved-homepage');
  for (const api of ['/api/tasks/settings', '/api/eslint/settings', '/api/build-publish/config']) {
    assert.equal(f.requests('POST', api).length, 0, `${api}不能由分区定位触发保存`);
  }
});

/** 场景：可选规则直接展示，必选规则展开后可查看说明，保存保留展开状态。
 * 输入：【文件】JS 项目；【界面】展开必选规则、关闭测试质量并保存。
 * 预期：六条可选与十四条必选正确分组；必选禁用；选择真实落盘且展开状态保留。
 * 单号：REQ-20261031-001。 */
test('SC-SETTINGS-LAYOUT-02 规则分组与展开后保存', async t => {
  const f = await t_openSettings(t, { seed: f_seedNode });
  const optional = f.page.locator('#eslintOptionalRules');
  const mandatory = f.page.locator('#eslintMandatoryRules');
  await expect(optional.locator('input'), '六条可选规则直接可见').toHaveCount(6);
  await expect(optional.locator('input').first(), '可选规则可操作').toBeEnabled();
  await expect(mandatory, '必选规则默认折叠').not.toHaveAttribute('open', '');
  await mandatory.locator('summary').click();
  await expect(mandatory.locator('input'), '必选规则完整展示').toHaveCount(14);
  await expect(mandatory.locator('input').first(), '必选规则不能关闭').toBeDisabled();
  await expect(mandatory.locator('.rule-description').first(), '展开后能阅读规则说明').toBeVisible();
  await optional.locator('input[data-rule="atb/no-bad-patterns-in-test"]').uncheck();
  await f.page.locator('#eslintRulesSave').click();
  await f.page.locator('#eslintRulesStatus').filter({ hasText: '已同步' }).waitFor();
  await expect(mandatory, '规则保存重绘后保持展开').toHaveJSProperty('open', true);
  const saved = JSON.parse(f.environment.fs.readTextFile(`${t_BOARD_ROOT}/runtime/tasks/settings.json`));
  assert.equal(saved.eslint.testRules['atb/no-bad-patterns-in-test'], false, '布局重构不能改变实际规则保存');
  await mandatory.locator('summary').focus();
  await f.page.keyboard.press('Enter');
  await expect(mandatory, '必选说明支持键盘折叠').toHaveJSProperty('open', false);
  await f.page.locator('#btnLang').click();
  await expect(f.page.getByRole('navigation', { name: 'Settings sections', exact: true }).getByRole('link', { name: 'Code standards', exact: true }), '导航英文可读').toBeVisible();
});

/** 场景：手机与平板下导航和规则控件不溢出，长规则 ID 可阅读。
 * 输入：【界面】390 和 768 像素宽度，定位代码规范、展开规则、再定位维护。
 * 预期：导航始终可用，页面无横向溢出，规则卡片在可用宽度内。
 * 单号：REQ-20261031-001。 */
test('SC-SETTINGS-LAYOUT-03 手机和平板布局可操作', async t => {
  const f = await t_openSettings(t, { seed: f_seedNode });
  for (const width of [390, 768]) {
    await f.page.setViewportSize({ width, height: 844 });
    const nav = f.page.getByRole('navigation', { name: '设置分区', exact: true });
    await nav.getByRole('link', { name: '代码规范', exact: true }).click();
    await expect(nav, `${width}像素下顶部导航保持可用`).toBeInViewport();
    const mandatory = f.page.locator('#eslintMandatoryRules');
    if (!await mandatory.evaluate(element => element.open)) await mandatory.locator('summary').click();
    const card = await f.page.locator('#eslintOptionalRules [data-rule-row]').first().boundingBox();
    assert.ok(card && card.x >= 0 && card.x + card.width <= width, `${width}像素下规则卡片应在视口内`);
    const fits = await f.page.locator('#settingsView').evaluate(element => element.scrollWidth <= element.clientWidth + 1);
    assert.equal(fits, true, `${width}像素下设置内容不能横向溢出`);
    await nav.getByRole('link', { name: '项目维护', exact: true }).click();
    await expect(f.page.locator('#settings-maintenance > header'), '窄屏可定位维护设置').toBeInViewport();
  }
  await f.page.setViewportSize({ width: 390, height: 844 });
  await f.page.locator('#btnLang').click();
  const englishNav = f.page.getByRole('navigation', { name: 'Settings sections', exact: true });
  await englishNav.getByRole('link', { name: 'Code standards', exact: true }).click();
  const navBox = await englishNav.boundingBox();
  const headingBox = await f.page.locator('#settings-quality > header').boundingBox();
  assert.ok(navBox && headingBox && headingBox.y >= navBox.y + navBox.height, '窄屏英文导航换行后不能遮住分区标题');
  assert.equal(f.requests('POST', '/api/eslint/settings').length, 0, '浏览布局不能自动保存规则');
});

/** 场景：规则读取失败后仍可定位并重试，其余设置可操作。
 * 输入：【网络】规则读取一次 503；【界面】定位代码规范并重试。
 * 预期：显示局部错误，重试恢复完整分组，不产生保存请求。
 * 单号：REQ-20261031-001。 */
test('SC-SETTINGS-LAYOUT-04 规则加载失败仍可定位重试', async t => {
  const f = await t_openSettings(t, { seed: f_seedNode, faults: [{ method: 'GET', path: '/api/eslint/settings', status: 503, body: { error: '规则暂不可读' }, once: true }] });
  await f.page.getByRole('navigation', { name: '设置分区', exact: true }).getByRole('link', { name: '代码规范', exact: true }).click();
  await expect(f.page.locator('#eslintRules'), '错误显示在对应分区').toContainText('规则暂不可读');
  await f.page.locator('#eslintRulesRetry').click();
  await expect(f.page.locator('#eslintOptionalRules input'), '重试恢复可选规则').toHaveCount(6);
  await expect(f.page.locator('#eslintRules'), '重试清除旧错误').not.toContainText('规则暂不可读');
  await expect(f.page.locator('#tsAutoPlan'), '局部失败不禁用任务设置').toBeEnabled();
  assert.equal(f.requests('POST', '/api/eslint/settings').length, 0, '读取和重试均不写规则');
});
