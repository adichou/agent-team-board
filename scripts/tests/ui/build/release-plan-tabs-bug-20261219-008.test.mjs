import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBuild, i_VERSION } from '../../lib/lite-build-util.mjs';

// 观测辅助：重建中的页面首次 boundingBox 可能返回 null，短暂重试直到取得布局盒。
async function f_box(locator) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const box = await locator.boundingBox();
    if (box) return box;
    await locator.page().waitForTimeout(100);
  }
  return null;
}

/** 场景：宽屏版本详情页签紧跟标题左靠齐。
 * 输入：打开一条版本计划，宽屏视口。
 * 预期：页签紧贴标题右侧（间隔小），删除按钮仍靠容器右缘。
 * 单号：BUG-20261219-008
 */
test('SC-01 页签紧跟标题左靠齐且删除按钮仍靠右', async function testTabsLeftAlignedBesideTitle(t) {
  // 输入：打开宽屏版本计划详情。
  const fixture = await i_openBuild(t, { versions: [{ ...i_VERSION, version: '2.0.2' }] });
  await fixture.page.setViewportSize({ width: 1440, height: 900 });
  const header = fixture.page.locator('#buildView .rel-detail-head');
  const tabs = header.getByRole('tablist', { name: '版本计划页签' });
  await expect(fixture.page.getByRole('tab', { name: '基本信息' }), '版本详情应完成加载').toBeVisible();
  const titleBox = await f_box(header.getByRole("heading"));
  const tabBox = await f_box(tabs);
  const headBox = await f_box(header);
  assert.ok(titleBox && tabBox && headBox, '标题、页签与标题栏均应有布局盒');
  // 预期 1：页签左缘紧跟标题右缘，间隔不超过 32px——当前标题栏 flex:1 撑满把页签推到最右，
  // 间隔远超该值，红灯；修复后标题收窄、页签左靠齐。
  const gap = tabBox.x - (titleBox.x + titleBox.width);
  assert.ok(gap >= 0 && gap <= 32, `页签应紧跟标题左靠齐（实测间隔 ${gap.toFixed(1)}px，应 ≤32px）`);
  // 预期 2：删除按钮仍贴标题栏右缘（右缘距容器右缘 ≤8px），页签左靠不挤走操作键。
  const delBox = await header.locator('[data-ver-delete]').boundingBox();
  assert.ok(delBox, '删除按钮应可见');
  const delGap = headBox.x + headBox.width - (delBox.x + delBox.width);
  assert.ok(Math.abs(delGap) <= 8, `删除按钮应靠标题栏右缘（实测右缘差 ${delGap.toFixed(1)}px）`);
});

/** 场景：标题不再带状态标签，状态只在基本信息正文展示。
 * 输入：打开一条计划中（draft）的版本计划。
 * 预期：标题 h3 内无状态标签元素、文本不含「计划中」；基本信息正文仍显示「版本计划状态」。
 * 单号：BUG-20261219-008
 */
test('SC-02 标题状态标签删除且状态保留在基本信息', async function testTitleHasNoStatusChip(t) {
  // 输入：打开状态为 draft（计划中）的版本计划详情。
  const fixture = await i_openBuild(t, { versions: [{ ...i_VERSION, status: 'draft', version: '2.0.2' }] });
  const header = fixture.page.locator('#buildView .rel-detail-head');
  const heading = header.getByRole('heading');
  await expect(heading, '版本详情应完成加载').toBeVisible();
  // 预期 1：标题内不再渲染状态标签（.st 徽标），文本不含「计划中」——当前 h3 内拼接
  // statusChipFor(v) 生成的「计划中」徽标，红灯；修复后删除。
  assert.equal(await heading.locator('.st').count(), 0, '标题内不应再有状态标签元素');
  const titleText = await heading.innerText();
  assert.ok(!titleText.includes('计划中'), `标题文本不应含状态词「计划中」（实际：${titleText}）`);
  // 预期 2：状态信息不丢失——基本信息正文仍展示「版本计划状态」字段与标签。
  const info = fixture.page.locator('#buildView .bld-info-pane');
  await expect(info, '基本信息面板应完成加载').toBeVisible();
  const statusField = info.getByText('版本计划状态', { exact: true }).locator('..');
  await expect(statusField, '基本信息应保留版本计划状态').toContainText('计划中');
});
