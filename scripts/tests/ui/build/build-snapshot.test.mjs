// 发布页构建状态事件（黑盒归组）：来自 build-snapshot-bug-20261026-003.test.mjs 原文件
// （REQ-20261031-004「已是黑盒形态，直接归组」）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBuild, i_selectVersion, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';

/**
 * 场景：发布页选择第二版本并修改名称，连续刷新两次恢复选中版本和保存内容。
 * 输入：【文件】草稿版本 v1.0 与 BLD-20261008-002/v2.0。
 * 【界面】选择第二版本，编辑名称为「快照恢复版本」，保存后刷新两次并打开编辑器。
 * 预期：刷新不丢选中版本；两次重读名称一致且仅一次保存。
 * 单号：BUG-20261026-003
 */
test('构建状态事件保存选中版本，刷新两次恢复', { timeout: 60_000 }, async function test_构建状态事件保存选中版本_刷新两次恢复(t) {
  // 输入：【文件】草稿版本 v1.0 与 BLD-20261008-002/v2.0。  【界面】选择第二版本，编辑名称为「快照恢复版本」，保存后刷新两次并打开编辑器。
  const second = { ...i_VERSION, id: 'BLD-20261008-002', name: 'v2.0' };
  const f = await i_openBuild(t, { versions: [i_VERSION, second] });
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '初始读取不得保存版本');
  await i_selectVersion(f, second.id);
  await f.page.locator('#bldEditInfo').click();
  await f.page.locator('#bldPlanNameInput').fill('快照恢复版本');
  await f.page.locator('#bldPlanSave').click();
  await expect(f.page.locator('#bldPlanNameInput'), "构建状态事件保存选中版本，刷新两次恢复：f.page.locator('#bldPlanNameInput')").toHaveCount(0);
  const stored = JSON.parse(f.environment.fs.readTextFile(i_versionFile(second.id)));
  assert.equal(stored.name, '快照恢复版本', '修改应真实落盘到第二版本');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))), i_VERSION, '未选中版本不得被修改');

  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await expect(f.page.locator('#bldEditInfo'), "构建状态事件保存选中版本，刷新两次恢复：f.page.locator('#bldEditInfo')").toBeVisible();
    await f.page.locator('#bldEditInfo').click();
    await expect(f.page.locator('#bldPlanNameInput'), "构建状态事件保存选中版本，刷新两次恢复：f.page.locator('#bldPlanNameInput')").toHaveValue(stored.name);
    await f.page.locator('#bldPlanCancel').click();
    assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_versionFile(second.id))), stored, '刷新重读不得改写保存内容');
  }
  assert.equal(f.requests('POST', '/api/build/version/save').length, 1, '保存一次，刷新两次不能重复保存');
});

/** 场景：构建页子页签切换即时写浏览快照——点「分支浏览」后整页刷新落回该页签（写路径：
 * 子页签切换自身派发快照采集，不依赖其它动作顺带写）。 单号 BUG-20261102-002（来源 bug-20261102-002.test.mjs）。 */
test('构建子页签切换写浏览快照，刷新保持', async function test_构建子页签切换写浏览快照_刷新保持(t) {
  // 输入：草稿版本构建页，默认「版本计划」子页签
  const f = await i_openBuild(t);
  await expect(f.page.locator('[data-bld-tab="versions"]'), "构建子页签切换写浏览快照，刷新保持：f.page.locator('[data-bld-tab=\"versions\"]')").toHaveClass(/active/);
  // 输入：点「分支浏览」子页签
  await f.page.locator('[data-bld-tab="branches"]').click();
  await expect(f.page.locator('[data-bld-tab="branches"]'), "构建子页签切换写浏览快照，刷新保持：f.page.locator('[data-bld-tab=\"branches\"]')").toHaveClass(/active/);
  // 预期 1：切换即落快照（sessionStorage 含 branches 子页签）
  const snap = await f.page.evaluate(() => { for (let i = 0; i < sessionStorage.length; i++) { const k = sessionStorage.key(i); if (k.includes('viewstate')) return sessionStorage.getItem(k); } return null; });
  assert.ok(snap && JSON.parse(snap).build?.tab === 'branches', `子页签切换应即时落快照（实际：${snap}）`);
  // 输入：整页刷新
  await f.page.reload();
  await expect(f.page.locator('#buildView'), "切换即落快照（sessionStorage 含 branches 子页签）：f.page.locator('#buildView')").toBeVisible();
  // 预期 2：刷新后仍停留「分支浏览」
  await expect(f.page.locator('[data-bld-tab="branches"]'), "刷新后仍停留「分支浏览」：f.page.locator('[data-bld-tab=\"branches\"]')").toHaveClass(/active/);
  await expect(f.page.locator('[data-bld-tab="versions"]'), "刷新后仍停留「分支浏览」：f.page.locator('[data-bld-tab=\"versions\"]')").not.toHaveClass(/active/);
});
