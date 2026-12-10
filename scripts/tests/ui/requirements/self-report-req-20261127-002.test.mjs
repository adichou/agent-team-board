import assert from 'node:assert/strict';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_item, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

/**
 * 场景：SC-01 已有的历史自测报告可直接查看。
 * 输入：【界面】打开已有报告的条目详情并点击自测报告。
 * 预期：页签存在，页面显示报告里的原文标题和结果。
 * 单号：REQ-20261127-002。
 */
test('SC-01 现有报告在详情直接可读', async function testReadExistingSelfReport(t) {
  const item = i_item(1, {
    status: 'planned',
    docs: { 'test-report.md': '# 历史自测结果\n\n关联用例 3 条全部通过。\n' },
  });
  const f = await i_openReqBoard(t, i_boardData({ items: [item] }));
  await i_lane(f, 'planned');
  await i_openItem(f, item.id);
  const tab = f.page.getByRole('tab', { name: '自测报告', exact: true });
  assert.equal(await tab.count(), 1, '已有报告的条目详情应显示自测报告页签');
  await tab.click();
  await expect(f.page.getByRole('heading', { name: '历史自测结果' }), '应渲染报告标题').toBeVisible();
  await expect(f.page.getByText('关联用例 3 条全部通过。'), '应保留报告正文').toBeVisible();
});

/**
 * 场景：SC-02 条目没有自测报告时显示空态。
 * 输入：【界面】打开尚未上报的条目详情，点击自测报告。
 * 预期：页签可打开，展示明确的无报告提示。
 * 单号：REQ-20261127-002。
 */
test('SC-02 未上报显示空态', async function testEmptySelfReport(t) {
  const item = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [item] }));
  await i_lane(f, 'planned');
  await i_openItem(f, item.id);
  const tab = f.page.getByRole('tab', { name: '自测报告', exact: true });
  assert.equal(await tab.count(), 1, '未上报时自测报告页签仍可访问');
  await tab.click();
  await expect(f.page.getByText('尚无自测报告', { exact: true }), '应明确提示目前没有报告').toBeVisible();
});

/**
 * 场景：切换条目详情目录后，自测报告来自当前目录。
 * 输入：【文件】两个目录各有不同的报告标题；【界面】打开自测报告并往返切换目录。
 * 预期：依次显示条目工作区、看板目录、条目工作区的报告。
 * 单号：REQ-20261127-002。
 */
test('SC-12 切换目录读取对应自测报告', async function testSwitchSelfReportWorkspace(t) {
  // 输入：认领条目后写入独立工作区报告。
  const item = i_item(1, { status: 'planned', docs: { 'test-report.md': '# 看板目录自测\n' } });
  const f = await i_openReqBoard(t, i_boardData({ items: [item] }));
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  await agent.call(['claim', item.id, '--by', 'wt-dev']);
  const { worktree } = await agent.json(['show', item.id]);
  liteFs.writeFileSync(path.join(worktree.path, 'agent-team-board', 'data', 'requirements', item.id, 'test-report.md'), '# 条目工作区自测\n');
  await f.page.reload();
  await f.page.locator('#reqView').waitFor({ timeout: 10_000 });
  await i_lane(f, 'developing');
  await i_openItem(f, item.id);

  // 预期 1：默认读取工作区报告。
  const tab = f.page.getByRole('tab', { name: '自测报告', exact: true });
  assert.equal(await tab.count(), 1, '有工作区的条目应提供自测报告页签');
  await tab.click();
  await expect(f.page.getByRole('heading', { name: '条目工作区自测' }), '默认打开条目工作区报告').toBeVisible();

  // 预期 2：往返切换时显示当前目录的报告。
  await f.page.getByRole('button', { name: '切回看板目录' }).click();
  await expect(f.page.getByRole('heading', { name: '看板目录自测' }), '切回看板后应读取看板目录报告').toBeVisible();
  await f.page.getByRole('button', { name: '切换到工作区' }).click();
  await expect(f.page.getByRole('heading', { name: '条目工作区自测' }), '再次切换应恢复工作区报告').toBeVisible();
});
