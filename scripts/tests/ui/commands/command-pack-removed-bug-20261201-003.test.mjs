// BUG-20261201-003 「命令」页残留已删除的 atb pack：浏览器黑盒用例（lite 链：真实页面 + 生产前后端）。
// 背景：REQ-20261126-001 已删除 atb pack 子命令与专用打包实现，但 scripts/lib/cli-registry.mjs 的
// 命令登记没有同步删除，看板「命令」页「全部命令」仍列出 pack，人工点击执行会报「未知命令：pack」。
// 覆盖面：命令目录（接口与页面）不再包含 pack（EXPECT-02）；相邻命令 rebuild 仍在目录中（不误删）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openCommands } from '../../lib/commands-util.mjs';

/**
 * 场景：空看板，进入命令模块「全部命令」页签。
 * 输入：页面导航到「命令」→「全部命令」；读取 GET /api/cli/commands 的真实响应。
 * 预期：命令目录（接口与页面）都不再有 pack；搜索 pack 无结果并给出清除入口；相邻命令 rebuild
 * 仍在目录中。
 * 单号 BUG-20261201-003（EXPECT-02）。
 * 当前红灯原因：cli-registry.mjs 仍登记 pack，接口下发的目录与页面列表都包含它。
 * 单号：BUG-20261201-003。 */
test('SC-PK-01 命令目录不再列出已删除的pack', async function testCommandCatalogHasNoPack(t) {
  // 输入：空看板，进入命令模块「全部命令」页签
  const f = await i_openCommands(t);
  // 预期 1：接口下发的真实命令目录不包含 pack
  const catalog = f.requests('GET', '/api/cli/commands').at(-1).serverResponse.json;
  const names = catalog.groups.flatMap((group) => group.commands.map((command) => command.name));
  assert.ok(!names.includes('pack'), `已删除的 pack 不得留在命令目录：${names.join(',')}`);
  assert.ok(names.includes('rebuild'), `相邻命令 rebuild 应仍在目录：${names.join(',')}`);
  // 预期 2：页面列表不包含 pack；相邻命令仍可选择
  await expect(f.page.locator('#commandsView [data-c="pack"]'), '页面不得列出已删除的 pack').toHaveCount(0);
  await expect(f.page.locator('#commandsView [data-c="rebuild"]'), '相邻命令 rebuild 仍应列出').toBeVisible();
  // 输入：搜索 pack
  await f.page.locator('#cmdSearch').fill('pack');
  // 预期 3：搜索 pack 没有结果并给出清除入口
  await expect(f.page.locator('#commandsView [data-c="pack"]'), '搜索 pack 不应命中').toHaveCount(0);
  await expect(f.page.locator('#cmdClearQ'), '搜索已删除命令应给出空结果的清除入口').toBeVisible();
});
