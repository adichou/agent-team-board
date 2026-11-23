// 发布页内测页签（App Store 目标六步第五步）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：What's New 展示区与手动同步入口不渲染（BUG-20260930-008）、
// 版本号/构建号只读事实行保留、下一步指引保留、推送入口保留。用例注释格式：
// 用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。

import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBuild, i_selectVersion, i_VERSION } from '../../lib/lite-build-util.mjs';
import { i_CONFIG_FILE } from '../../lib/lite-board.mjs';

// 上架目标 App Store（releaseTargets.project）+ 两个版本：未推送（无 beta 记录）与内测中。
const f_IDLE = { ...i_VERSION, id: 'BLD-20261008-001', name: '未推送版' };
const f_TESTING = {
  ...i_VERSION, id: 'BLD-20261008-002', name: '内测版', version: '1.2.3',
  beta: {
    status: 'testing', build: '168', version: '1.2.3', uploadId: null, sku: null,
    startedAt: '2026-10-08T04:00:00.000Z', completedAt: null, whatsNew: null, simulated: false,
    testFlightUrl: 'https://testflight.apple.com/join/DEMO', ascEntry: null,
    error: null, errorGuide: null, errorDetail: null, infoSync: { state: 'synced' },
  },
};

async function f_openBetaTab(t, version) {
  const f = await i_openBuild(t, { versions: [f_IDLE, f_TESTING], seed(fs) {
    fs.writeFileSync(i_CONFIG_FILE, JSON.stringify({ version: 1, revision: 1, productIds: { project: 'demo' }, releaseTargets: { project: 'app-store' } }));
  } });
  // 输入：选中目标版本；先进入发布步触发五步装配加载，App Store 目标装配返回后页签补齐「内测」步
  await i_selectVersion(f, version.id);
  await f.page.locator('[data-step="release"]').click();
  await expect(f.page.locator('[data-step="beta"]'), "检查当前操作结果：f.page.locator('[data-step=\"beta\"]')").toBeVisible();
  await f.page.locator('[data-step="beta"]').click();
  const pane = f.page.locator(`[data-beta-ver="${version.id}"]`);
  await expect(pane, "检查当前操作结果：pane").toBeVisible();
  return { f, pane };
}

/** 场景：内测页签不渲染 What's New 区域与手动同步入口（BUG-20260930-008 删除口径），版本号/
 * 构建号只读事实行与「推送到 TestFlight」主入口保留（未推送态）。 单号 BUG-20260930-008（来源 bug-20260930-008.test.mjs）。 */
test('SC-BUILD-BETA-01 内测页签布局与 What 移除', async function test_SC_BUILD_BETA_01_内测页签布局与_What_移除(t) {
  // 输入：未推送版本进入内测页签
  const { f, pane } = await f_openBetaTab(t, f_IDLE);
  // 预期 1：What's New 展示区整体不存在——容器、标题行、同步状态与摘要引用均不渲染
  await expect(f.page.locator('.bld-beta-wn, [class*="bld-beta-wn"]'), "What's New 展示区整体不存在——容器、标题行、同步状态与摘要引用均不渲染：f.page.locator('.bld-beta-wn, [class*=\"bld-beta-wn\"]')").toHaveCount(0);
  await expect(pane, "What's New 展示区整体不存在——容器、标题行、同步状态与摘要引用均不渲染：pane").not.toContainText("What's New（自动取 CHANGELOG");
  await expect(pane, "What's New 展示区整体不存在——容器、标题行、同步状态与摘要引用均不渲染：pane").not.toContainText('✓ 已同步（来源：');
  // 预期 2：手动同步入口不存在——「同步 What's New 到 ASC / 重试同步」按钮与 data-beta-info 全清
  await expect(pane, "手动同步入口不存在——「同步 What's New 到 ASC / 重试同步」按钮与 data-beta-info 全清：pane").not.toContainText("同步 What's New 到 ASC");
  await expect(f.page.locator('[data-beta-info]'), "手动同步入口不存在——「同步 What's New 到 ASC / 重试同步」按钮与 data-beta-info 全清：f.page.locator('[data-beta-info]')").toHaveCount(0);
  // 预期 3：版本信息事实行保留——版本号取自版本计划只读、构建号留空并注明推送时自动生成
  await expect(pane.locator('.bld-beta-facts'), "版本信息事实行保留——版本号取自版本计划只读、构建号留空并注明推送时自动生成：pane.locator('.bld-beta-facts')").toContainText('取自版本计划，只读');
  await expect(pane.locator('.bld-beta-facts'), "版本信息事实行保留——版本号取自版本计划只读、构建号留空并注明推送时自动生成：pane.locator('.bld-beta-facts')").toContainText('（推送时自动生成）');
  // 预期 4：推送主入口保留（未推送态主按钮为推送到 TestFlight）
  await expect(pane.locator('[data-beta-push]'), "推送主入口保留（未推送态主按钮为推送到 TestFlight）：pane.locator('[data-beta-push]')").toHaveText('推送到 TestFlight');
  // 预期 5：内测任务卡阶段进度行保留（构建 → 上传 → ASC 处理 → 内测）
  await expect(pane.locator('.bld-beta-stages'), "内测任务卡阶段进度行保留（构建 → 上传 → ASC 处理 → 内测）：pane.locator('.bld-beta-stages')").toContainText('内测');
});

/** 场景：内测中版本的内测页签——任务卡徽标与主按钮（内测完成/重新上传新构建）保留，下一步
 * 指引（到 TestFlight 把构建加入测试组）与版本号/构建号只读事实行照常渲染，What's New 区仍不
 * 渲染（服务端自动同步静默进行）。 单号 BUG-20260930-008（来源 bug-20260930-008.test.mjs）。 */
test('SC-BUILD-BETA-02 内测中版本指引与事实行', async function test_SC_BUILD_BETA_02_内测中版本指引与事实行(t) {
  // 输入：内测中版本（status=testing、构建号 168）进入内测页签
  const { f, pane } = await f_openBetaTab(t, f_TESTING);
  // 预期 1：What's New 区与手动同步入口在运行态同样不渲染
  await expect(f.page.locator('.bld-beta-wn, [class*="bld-beta-wn"]'), "What's New 区与手动同步入口在运行态同样不渲染：f.page.locator('.bld-beta-wn, [class*=\"bld-beta-wn\"]')").toHaveCount(0);
  await expect(f.page.locator('[data-beta-info]'), "What's New 区与手动同步入口在运行态同样不渲染：f.page.locator('[data-beta-info]')").toHaveCount(0);
  await expect(pane, "What's New 区与手动同步入口在运行态同样不渲染：pane").not.toContainText("What's New（自动取 CHANGELOG");
  // 预期 2：下一步指引保留——「▶ 下一步：到 TestFlight 把构建 168 加入相应测试组」与入口链接
  await expect(pane.locator('[data-beta-nextstep]'), "下一步指引保留——「▶ 下一步：到 TestFlight 把构建 168 加入相应测试组」与入口链接：pane.locator('[data-beta-nextstep]')").toContainText('▶ 下一步：到 TestFlight 把构建 168 加入相应测试组');
  // 预期 3：版本号/构建号只读事实行保留——版本号 1.2.3（取自版本计划）、构建号 168（自动生成）
  await expect(pane.locator('.bld-beta-facts'), "版本号/构建号只读事实行保留——版本号 1.2.3（取自版本计划）、构建号 168（自动生成）：pane.locator('.bld-beta-facts')").toContainText('1.2.3');
  await expect(pane.locator('.bld-beta-facts'), "版本号/构建号只读事实行保留——版本号 1.2.3（取自版本计划）、构建号 168（自动生成）：pane.locator('.bld-beta-facts')").toContainText('（自动生成，只读）');
  // 预期 4：内测任务卡主按钮为「内测完成」，重新上传新构建入口并存（testing 态 rebuildable）
  await expect(pane.locator('[data-beta-complete]'), "内测任务卡主按钮为「内测完成」，重新上传新构建入口并存（testing 态 rebuildable）：pane.locator('[data-beta-complete]')").toHaveText('内测完成');
  await expect(pane.locator('[data-beta-rebuild]'), "内测任务卡主按钮为「内测完成」，重新上传新构建入口并存（testing 态 rebuildable）：pane.locator('[data-beta-rebuild]')").toHaveText('重新上传新构建');
});
