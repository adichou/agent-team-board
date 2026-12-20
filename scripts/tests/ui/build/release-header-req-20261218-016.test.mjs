import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBuild, i_VERSION } from '../../lib/lite-build-util.mjs';

/** 场景：宽屏版本详情的页签与版本名同排。
 * 输入：打开版本计划并在顶部切换到需求和 Bug。
 * 预期：页签在版本名右侧，切换后显示关联条目面板。
 * 单号：REQ-20261218-016
 */
test('SC-01 在版本名右侧切换页签', async function testTabsBesideVersionTitle(t) {
  // 输入：打开宽屏版本计划。
  const fixture = await i_openBuild(t, { versions: [{ ...i_VERSION, version: '2.0.2' }] });
  await fixture.page.setViewportSize({ width: 1440, height: 900 });
  const header = fixture.page.locator('#buildView .rel-detail-head');
  const tabs = header.getByRole('tablist', { name: '版本计划页签' });
  // 预期 1：四个页签在标题右侧且与标题垂直重叠。
  await expect(fixture.page.getByRole('tab', { name: '基本信息' }), '版本详情应完成加载').toBeVisible();
  assert.equal(await tabs.getByRole('tab').count(), 4, '版本详情标题栏中应有四个页签');
  const titleBox = await header.getByRole('heading').boundingBox();
  const tabBox = await tabs.boundingBox();
  assert.ok(titleBox && tabBox && titleBox.x + titleBox.width <= tabBox.x, '宽屏页签应位于标题右侧');
  assert.ok(titleBox.y < tabBox.y + tabBox.height && tabBox.y < titleBox.y + titleBox.height, '宽屏页签应与标题处于同一行');
  // 输入：选择需求和 Bug。
  await tabs.getByRole('tab', { name: '需求和 Bug' }).click();
  // 预期 2：该页签被选中且显示空条目反馈。
  await expect(tabs.getByRole('tab', { name: '需求和 Bug' }), '点击后的页签应处于选中状态').toHaveAttribute('aria-selected', 'true');
  await expect(fixture.page.getByText('暂无关联条目', { exact: false }), '版本无关联条目时应显示空态').toBeVisible();
});

/** 场景：基本信息显示版本更新时间和关联单数量。
 * 输入：打开一条有更新时间且无关联单的版本计划，切换其他页签。
 * 预期：只有基本信息正文展示两个字段，零条显示为 0。
 * 单号：REQ-20261218-016
 */
test('SC-02 基本信息展示更新时间和零关联单', async function testMetadataInInfoPane(t) {
  // 输入：打开没有关联条目的版本计划。
  const fixture = await i_openBuild(t, { versions: [{ ...i_VERSION, updatedAt: '2026-12-18T09:31:06.900Z' }] });
  const info = fixture.page.locator('#buildView .bld-info-pane');
  const header = fixture.page.locator('#buildView .rel-detail-head');
  // 预期 1：基本信息显示新字段，标题栏不再重复。
  await expect(info, '基本信息面板应完成加载').toBeVisible();
  assert.equal(await info.getByText('更新时间', { exact: true }).isVisible(), true, '更新时间应展示在基本信息正文');
  await expect(info.getByText('关联单数量', { exact: true }).locator('..'), '零关联单应显示为 0').toContainText('0');
  await expect(header, '标题栏不应继续显示更新时间或关联单统计').not.toContainText(/更新|个关联单/);
  // 输入：切换到清单对比。
  await fixture.page.getByRole('tab', { name: '清单对比' }).click();
  // 预期 2：基本信息的元数据随面板隐藏。
  await expect(info, '清单对比页签不应显示基本信息面板').toBeHidden();
});
