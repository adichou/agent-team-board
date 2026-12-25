// BUG-20261221-010 发布模块左缘单页签竖形导航删除：黑盒用例（分析阶段红灯登记，实现前应失败）。
// 核心行为：REQ-20261220-008 分支浏览退役后发布模块导航只剩「版本计划」一个页签，本单把这条
// 无切换价值的左缘竖形导航（.bld-rail / [data-bld-tab]）整链路移除（EXPECT-01），内容面与操作
// 不变：进入模块直接落在版本计划内容（EXPECT-02，SC-1）；版本页签切换与步骤页签照常（EXPECT-03，
// SC-2）；非 git 空态同样无导航（EXPECT-01，SC-4）。旧快照回落口径（EXPECT-04）由修订后的
// SC-PROJECT-12（project.test.mjs）承接、退役复核由修订后的 SC-REMOVAL-01
//（branch-browse-removal-req-20261220-008.test.mjs）承接，登记见条目 test-cases.md。
// 入口：ui 分区——经 i_openBoard 装配 litenvi lite 链驱动生产前后端（spawn `atb serve` + 浏览器
// 导航首页），顶栏点「发布」从真实入口进入模块；版本计划种子写 runtime/builds/versions/<id>/
// version.json（build-store 事实源），与列表接口同一装配。
// 断言一律 node assert / playwright expect；红灯点：当前实现仍渲染 .bld-rail 导航，
// 「导航容器应不存在」类断言现红；基线断言（内容可见、切换可用）修复前后都应成立。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_BOARD_ROOT } from '../../lib/lite-board.mjs';

// 版本计划种子：只填 id / status / version（新建版本面板同口径，范围自动为空）；两个版本供 SC-2 验证切换。
const f_VERSIONS = [
  { id: 'BLD-20261211-001', status: 'draft', version: '2.0.2', items: [] },
  { id: 'BLD-20261205-003', status: 'draft', version: '2.0.1', items: [] },
];

// 版本计划写进 build-store 事实源目录（runtime/builds/versions/<id>/version.json）。
function f_seedVersions(fs, versions) {
  for (const v of versions) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${v.id}`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/builds/versions/${v.id}/version.json`, JSON.stringify(v));
  }
}

/** 场景：SC-1 git 项目进入发布模块不再渲染左缘竖形导航，且直接落在版本计划内容（EXPECT-01、EXPECT-02）。
 * 输入：【界面】git 项目（预置一个版本计划）顶栏点「发布」进入模块。
 * 预期：版本页签行与所选版本详情照常可见（基线）；导航容器 .bld-rail 与全部 data-bld-tab 页签按钮不存在（本单新行为，未实现时红灯）。
 * 单号：BUG-20261221-010。 */
test('SC-1 发布模块无左缘导航且直接落在版本计划内容', async function testBuildViewShowsNoSideRailAndLandsOnVersionPlans(t) {
  // 输入：git 项目打开看板（预置一个版本计划供详情渲染），顶栏点「发布」（REQ-20261219-004 修订：发布模块受特性开关控制、标准模式默认关，显式开启保持本例原口径）
  const f = await i_openBoard(t, { storageSeed: { 'atb.moduleFlags.build': 'on' }, seed(fs) { f_seedVersions(fs, [f_VERSIONS[0]]); } });
  await f.page.locator('[data-view="build"]').click();
  // 基线 1：版本页签行照常可见（内容面不随导航移除变化）
  await expect(f.page.locator('#buildView .bld-ver-tabs'), '版本页签行应照常可见').toBeVisible();
  // 基线 2：刷新后自动选中首个版本，详情标题照常呈现
  await expect(f.page.locator('#buildView .rel-detail-head .bld-name'), '所选版本详情应照常可见').toContainText('BLD-20261211-001');
  // 预期 1（本单新行为；未实现时此断言红灯）：左缘竖向导航容器不再渲染
  assert.equal(await f.page.locator('#buildView .bld-rail').count(), 0, '发布模块不应再渲染左缘竖向导航容器（.bld-rail）');
  // 预期 2（本单新行为；未实现时此断言红灯）：导航里不再有任何页签按钮
  assert.equal(await f.page.locator('#buildView [data-bld-tab]').count(), 0, '发布模块不应再有任何 data-bld-tab 页签按钮');
});

/** 场景：SC-2 移除导航后版本计划操作不受影响——版本页签切换选中、步骤页签切换内容照常（EXPECT-03）。
 * 输入：【界面】预置两个版本计划的 git 项目进入发布模块；点第二个版本页签，再点「需求和 Bug」步骤页签。
 * 预期：无导航（本单新行为，未实现时红灯）；两个版本页签齐全；点选后选中态与详情标题随所选版本变化；步骤页签选中态切换且需求清单面板可见。
 * 单号：BUG-20261221-010。 */
test('SC-2 移除导航后版本页签与步骤页签操作不受影响', async function testVersionTabsAndStepTabsWorkWithoutSideRail(t) {
  // 输入：git 项目预置两个版本计划，打开看板进入发布模块（REQ-20261219-004 修订：显式开启发布模块保持本例原口径）
  const f = await i_openBoard(t, { storageSeed: { 'atb.moduleFlags.build': 'on' }, seed(fs) { f_seedVersions(fs, f_VERSIONS); } });
  await f.page.locator('[data-view="build"]').click();
  // 基线 1：模块渲染完成——两个版本页签齐全（创建倒序展示）。导航容器与内容同一帧渲染，
  // 先等内容可见再计数，避免加载态提前采样把红灯断言碰成绿灯（断言时机随渲染完成落定）。
  await expect(f.page.locator('#buildView .bld-ver-tab'), '两个版本页签应齐全').toHaveCount(2);
  // 预期 0（本单新行为；未实现时此断言红灯）：导航容器不再渲染
  assert.equal(await f.page.locator('#buildView .bld-rail').count(), 0, '发布模块不应再渲染左缘竖向导航容器（.bld-rail）');
  // 输入：点第二个版本页签
  await f.page.locator('#buildView .bld-ver-tab[data-ver-id="BLD-20261205-003"]').click();
  // 预期 1（既有行为保持）：选中态切到第二个版本，详情标题随选中版本变化
  await expect(f.page.locator('#buildView .bld-ver-tab[data-ver-id="BLD-20261205-003"]'), '点选后第二个版本页签应为选中态').toHaveClass(/active/);
  await expect(f.page.locator('#buildView .rel-detail-head .bld-name'), '详情标题应随选中版本变化').toContainText('BLD-20261205-003');
  // 输入：点「需求和 Bug」步骤页签
  await f.page.locator('#buildView [data-step="items"]').click();
  // 预期 2（既有行为保持）：步骤页签选中态切换，内容区切换为需求清单面板
  await expect(f.page.locator('#buildView [data-step="items"]'), '需求和 Bug 步骤页签应为选中态').toHaveClass(/active/);
  await expect(f.page.locator('#buildView .bld-items-pane'), '需求清单面板应可见').toBeVisible();
});

/** 场景：SC-4 非 git 项目进入发布模块仍显示「当前项目不是 git 仓库」空态，且同样没有左缘导航（EXPECT-01）。
 * 输入：【界面】未初始化 git 的项目（夹具 git: false）顶栏点「发布」进入模块。
 * 预期：空态引导文案照常可见（基线）；导航容器与页签按钮不存在（本单新行为，未实现时红灯）。
 * 单号：BUG-20261221-010。 */
test('SC-4 非git空态照常且无左缘导航', async function testNonGitEmptyStateShowsWithoutSideRail(t) {
  // 输入：未初始化 git 的项目打开看板，顶栏点「发布」（REQ-20261219-004 修订：显式开启发布模块保持本例原口径）
  const f = await i_openBoard(t, { git: false, storageSeed: { 'atb.moduleFlags.build': 'on' } });
  await f.page.locator('[data-view="build"]').click();
  // 基线：空态引导照常显示（导航移除不影响该分支渲染）
  await expect(f.page.locator('#buildView .rel-empty'), '非 git 空态应照常显示').toBeVisible();
  await expect(f.page.locator('#buildView .rel-empty'), '空态文案应保持原文案').toContainText('当前项目不是 git 仓库');
  // 预期 1（本单新行为；未实现时此断言红灯）：空态分支同样不渲染左缘导航容器
  assert.equal(await f.page.locator('#buildView .bld-rail').count(), 0, '非 git 空态下也不应渲染左缘竖向导航容器（.bld-rail）');
  // 预期 2（本单新行为；未实现时此断言红灯）：空态分支同样没有任何页签按钮
  assert.equal(await f.page.locator('#buildView [data-bld-tab]').count(), 0, '非 git 空态下也不应有任何 data-bld-tab 页签按钮');
});
