import { expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { i_openSettings, i_switchSettingsPanel } from '../../lib/setting_util.mjs';

// 覆盖面：REQ-20261210-010 设置「Git 工作流」面板新增「独立工作区（worktree）说明」折叠区。
// 四个用例对应 README 规格 SC-1～SC-4：稳态说明内容（含非 git 仓库）、展开/收起交互、
// 读取失败态不展示说明且重试后恢复。经真实设置页（lite 内存世界 + lite Git 沙盒）黑盒驱动，
// 说明内容锚点以 README 规格固化的事实词为准；登记时全部为红灯（行为未实现）。
// 红灯判定说明：说明区本体相关断言用 node:assert（isVisible 立即读取，登记时必失败并产生
// ERR_ASSERTION 有效红灯）；面板加载/重绘的到达性等待仍用 expect（自动等待，仅作基线）。

/**
 * 场景：SC-1 git 仓库项目打开设置「Git 工作流」面板，出现独立工作区说明折叠区且关键事实齐全。
 * 输入：【Git】lite 缺省种子仓库（停在 dev）；【界面】打开设置并切入 Git 工作流面板，点开说明区摘要。
 * 预期：既有 dev 状态行与切换按钮不变；说明区出现并覆盖位置模式、工作分支、合回删除、
 * 停放书签分支、runtime/workspaces/ 本地留存不推送、删除条目一并清理工作区六项事实锚点。
 * 单号：REQ-20261210-010
 */
test('SC-1 Git工作流面板展示独立工作区说明', async function test_SC_1_gitWorktreeNoteVisible(t) {
  // 输入：缺省 dev 种子仓库，打开设置并切入 Git 工作流面板
  const f = await i_openSettings(t, { panel: 'Git 工作流' });
  const panel = f.page.locator('#settings-git');

  // 基线：既有状态行与切换入口不受影响（种子仓库停在 dev）
  await expect(panel.locator('.git-workflow'), '基线：Git 工作流面板应呈现 dev 就绪状态行').toContainText('dev 分支：已存在');
  await expect(panel.locator('#gwInit'), '基线：dev 就绪时切换按钮应显示已在 dev 分支').toHaveText('已在 dev 分支');

  // 预期 1：面板出现「独立工作区（worktree）说明」折叠区（红灯断言：登记时说明区未实现，必失败）
  const note = panel.locator('details.settings-fold').filter({ hasText: '独立工作区（worktree）说明' });
  assert.equal(await note.isVisible(), true, 'Git 工作流面板应出现独立工作区（worktree）说明折叠区');

  // 预期 2：展开后说明覆盖六项关键事实锚点（位置模式 / 工作分支 / 合回删除 / 停放 / 本地留存 / 删除清理）
  await note.locator('summary').click();
  await expect(note, '说明区应写明工作区位置模式 <项目目录>-worktrees/<条目编号>/').toContainText('<项目目录>-worktrees/<条目编号>/');
  await expect(note, '说明区应写明工作分支命名 atb/<条目编号>').toContainText('atb/<条目编号>');
  await expect(note, '说明区应写明上报完成快进合回 dev').toContainText('合回');
  await expect(note, '说明区应写明合回后删除工作区').toContainText('删除');
  await expect(note, '说明区应写明停放书签分支 atb/parked/<条目编号>').toContainText('atb/parked/<条目编号>');
  await expect(note, '说明区应写明工作区登记位置 runtime/workspaces/').toContainText('runtime/workspaces/');
  await expect(note, '说明区应写明仅本机留存不推送远端').toContainText('不推送');
  await expect(note, '说明区应写明删除条目时一并清理关联工作区').toContainText('一并清理');
});

/**
 * 场景：SC-2 非 git 仓库项目同一面板说明区照常展示，既有提示与禁用按钮不受影响。
 * 输入：【Git】git:false 装配（项目不是 git 仓库）；【界面】打开设置并切入 Git 工作流面板，点开说明区摘要。
 * 预期：保留「项目不是 git 仓库」提示与禁用的切换按钮；说明区出现且关键事实锚点与 SC-1 一致
 * （说明讲机制本身，不依赖仓库状态）。
 * 单号：REQ-20261210-010
 */
test('SC-2 非git仓库项目说明区照常展示', async function test_SC_2_gitWorktreeNoteWithoutRepo(t) {
  // 输入：非 git 仓库装配，打开设置并切入 Git 工作流面板
  const f = await i_openSettings(t, { git: false, panel: 'Git 工作流' });
  const panel = f.page.locator('#settings-git');

  // 基线：既有非仓库提示保留、切换按钮禁用
  await expect(panel.locator('.git-workflow'), '基线：非 git 仓库提示应保留').toContainText('项目不是 git 仓库');
  await expect(panel.locator('#gwInit'), '基线：非 git 仓库时切换按钮应禁用').toBeDisabled();

  // 预期 1：说明区照常出现（说明与仓库状态无关；红灯断言：登记时说明区未实现，必失败）
  const note = panel.locator('details.settings-fold').filter({ hasText: '独立工作区（worktree）说明' });
  assert.equal(await note.isVisible(), true, '非 git 仓库项目同样应出现独立工作区说明折叠区');

  // 预期 2：展开后关键事实锚点齐全（与 SC-1 同一份说明）
  await note.locator('summary').click();
  await expect(note, '说明区应写明工作区位置模式 <项目目录>-worktrees/<条目编号>/').toContainText('<项目目录>-worktrees/<条目编号>/');
  await expect(note, '说明区应写明工作分支命名 atb/<条目编号>').toContainText('atb/<条目编号>');
  await expect(note, '说明区应写明停放书签分支 atb/parked/<条目编号>').toContainText('atb/parked/<条目编号>');
  await expect(note, '说明区应写明仅本机留存不推送远端').toContainText('不推送');
});

/**
 * 场景：SC-3 说明区默认收起不遮挡主操作，点摘要展开/收起，面板切换往返后状态保持。
 * 输入：【Git】lite 缺省种子仓库；【界面】打开设置切入 Git 工作流面板，点摘要展开，
 * 切到「数据布局」再切回「Git 工作流」，再次点摘要收起。
 * 预期：默认收起（正文不可见）；展开后正文可见；面板往返后仍展开；再点后收起。
 * 单号：REQ-20261210-010
 */
test('SC-3 说明区默认收起且面板切换保持展开状态', async function test_SC_3_gitWorktreeNoteFoldInteraction(t) {
  // 输入：缺省种子仓库，打开设置并切入 Git 工作流面板
  const f = await i_openSettings(t, { panel: 'Git 工作流' });
  const note = f.page.locator('#settings-git details.settings-fold').filter({ hasText: '独立工作区（worktree）说明' });

  // 预期 1：说明区存在且默认收起——正文不可见，不遮挡面板主操作（红灯断言：登记时说明区未实现，必失败）
  assert.equal(await note.isVisible(), true, 'Git 工作流面板应出现独立工作区说明折叠区');
  const body = note.locator('p').first();
  assert.equal(await body.isVisible(), false, '默认收起时说明正文应不可见');

  // 预期 2：点摘要行展开，正文可见
  await note.locator('summary').click();
  assert.equal(await body.isVisible(), true, '点摘要后说明正文应展开可见');

  // 预期 3：左栏切到数据布局再切回，展开状态保持（面板切换只翻可见性、不重建内容）
  await i_switchSettingsPanel(f.page, '数据布局');
  await i_switchSettingsPanel(f.page, 'Git 工作流');
  assert.equal(await body.isVisible(), true, '面板切换往返后说明区应保持展开');

  // 预期 4：再点摘要收起，正文重新不可见
  await note.locator('summary').click();
  assert.equal(await body.isVisible(), false, '再点摘要后说明正文应收起');
});

/**
 * 场景：SC-4 Git 状态读取失败时面板只保留错误反馈与重试、不展示说明区，重试成功后说明恢复且默认收起。
 * 输入：【Git】lite 缺省种子仓库；【接口】GET /api/git/branch-state 注入 503「Git 状态暂不可读」；
 * 【界面】打开设置切入 Git 工作流面板，清除故障后点「重试」。
 * 预期：错误态显示「Git 状态加载失败」与注入原因且无说明区；重试后状态行恢复、说明区出现且默认收起。
 * 单号：REQ-20261210-010
 */
test('SC-4 读取失败不展示说明且重试后恢复', async function test_SC_4_gitWorktreeNoteErrorAndRetry(t) {
  // 输入：注入 branch-state 读取失败，打开设置并切入 Git 工作流面板
  const f = await i_openSettings(t, {
    faults: [{ method: 'GET', path: '/api/git/branch-state', status: 503, body: { error: 'Git 状态暂不可读' } }],
    panel: 'Git 工作流',
  });
  const panel = f.page.locator('#settings-git');

  // 预期 1：错误态展示既有错误反馈与注入原因，且不渲染说明区（避免未确认状态下罗列工作流说明）
  await expect(panel.locator('.notice.err'), '读取失败时面板应显示 Git 状态加载失败').toContainText('Git 状态加载失败');
  await expect(panel.locator('.notice.err'), '错误反馈应包含注入的失败原因').toContainText('Git 状态暂不可读');
  await expect(panel.locator('#gwRetry'), '读取失败态应提供重试入口').toBeVisible();
  await expect(panel.locator('details.settings-fold'), '读取失败态不应展示说明区').toHaveCount(0);

  // 输入：清除故障后点重试
  f.clearFaults();
  await f.page.locator('#gwRetry').click();

  // 预期 2：重试成功后状态行恢复，说明区随之恢复且回到默认收起（面板重绘不保留旧展开状态；
  // 说明区本体为红灯断言——登记时说明区未实现，必失败）
  await expect(panel.locator('.git-workflow'), '重试成功后分支状态行应恢复').toContainText('dev 分支：已存在');
  const note = panel.locator('details.settings-fold').filter({ hasText: '独立工作区（worktree）说明' });
  assert.equal(await note.isVisible(), true, '重试成功后说明区应恢复展示');
  assert.equal(await note.locator('p').first().isVisible(), false, '重绘后说明区应回到默认收起');
});
