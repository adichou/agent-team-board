import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openSettings } from '../../lib/setting_util.mjs';

/**
 * 场景：设置页布局检测失败后重试成功，显示当前布局而不是旧错误。
 * 输入：【文件】已注册的新布局项目；【网络】首次布局检测返回 503，第二次由真实服务处理；【界面】进入设置并点击布局检测重试。
 * 预期：首次显示失败和重试；重试的真实响应判定为新布局，页面清除旧错误并显示已是新布局、禁用迁移；不执行迁移或 Git 提交。
 * 单号：REQ-20261031-004、BUG-20261102-005；来源 settings-flow.mjs#layoutDetect。
 */
test('SC-SETTING-LAYOUT-01 布局检测失败后重试恢复', async function test_SC_SETTING_LAYOUT_01_布局检测失败后重试恢复(t) {
  // 输入：【文件】已注册的新布局项目；【网络】首次布局检测返回 503，第二次由真实服务处理；【界面】进入设置并点击布局检测重试。
  const f = await i_openSettings(t, { faults: [{ method: 'POST', path: '/api/layout/state', status: 503, body: { error: '布局检测暂不可用' }, once: true }], panel: '数据布局' });
  const section = f.page.locator('.layout-migration');
  await expect(section, "SC-SETTING-LAYOUT-01 布局检测失败后重试恢复：section").toContainText('布局检测失败');
  await expect(section, "SC-SETTING-LAYOUT-01 布局检测失败后重试恢复：section").toContainText('布局检测暂不可用');
  await expect(section.locator('#lmRetry'), "SC-SETTING-LAYOUT-01 布局检测失败后重试恢复：section.locator('#lmRetry')").toBeVisible();
  assert.equal(f.requests('POST', '/api/layout/state').length, 1, '进入设置应发起一次布局检测');

  await section.locator('#lmRetry').click();
  await expect.poll(() => f.requests('POST', '/api/layout/state')[1]?.serverResponse?.status, { message: "SC-SETTING-LAYOUT-01 布局检测失败后重试恢复：() => f.requests('POST', '/api/layout/state')[1]?.serverResponse?.status" }).toBe(200);
  const result = f.requests('POST', '/api/layout/state')[1].serverResponse;
  assert.equal(result.status, 200, '重试应由真实服务成功处理');
  assert.equal(result.json.legacy, false, '已注册的新布局项目应判定为非旧布局');
  await expect(section, "SC-SETTING-LAYOUT-01 布局检测失败后重试恢复：section").not.toHaveAttribute('aria-busy', 'true');
  await expect(section, "SC-SETTING-LAYOUT-01 布局检测失败后重试恢复：section").not.toContainText('布局检测失败');
  await expect(section, "SC-SETTING-LAYOUT-01 布局检测失败后重试恢复：section").toContainText('已是新布局');
  await expect(section.locator('#lmMigrate'), "SC-SETTING-LAYOUT-01 布局检测失败后重试恢复：section.locator('#lmMigrate')").toBeDisabled();
  assert.equal(f.requests('POST', '/api/layout/migrate').length, 0, '检测和重试不能触发迁移');
  assert.equal(f.environment.git.i_log().length, 0, '只读检测不能产生 Git 提交');
});
