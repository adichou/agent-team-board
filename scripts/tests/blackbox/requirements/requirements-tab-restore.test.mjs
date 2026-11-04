import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { boardData, item, openBoard, PROJECT_ROOT } from '../lite-board.mjs';

// BUG-20261102-007 修复回归：旧测试页签快照恢复归一当前页签。
// app.mjs normalizeDrawerTab 此前校验旧值有效却原样保留 test-cases.md，渲染层无任何页签匹配。

// 快照播种 + 刷新恢复：写入 atb.viewstate 后 reload，等待详情抽屉打开。
async function restoreDrawer(f, root, id, tab) {
  await f.page.evaluate(([root, id, tab]) => sessionStorage.setItem(`atb.viewstate:${root}`, JSON.stringify({ v: 1, view: 'status', drawer: { id, tab } })), [root, id, tab]);
  await f.page.reload();
  await expect(f.page.locator('#drawer')).toBeVisible();
}

/**
 * 场景：旧浏览快照中的测试用例页签恢复到当前测试用例页签。
 * 输入：【文件】一个真实需求；【浏览状态】当前项目的历史快照 drawer.tab 为 test-cases.md；【界面】刷新页面恢复详情。
 * 预期：详情打开，测试用例页签选中并展示当前内容，恢复过程不写条目。
 * 单号：REQ-20261031-004、BUG-20261102-007；来源 testing-domain.mjs#drawerTabRules。
 */
test('SC-REQ-TAB-01 旧测试用例页签快照恢复', async t => {
  const a = item(1);
  const f = await openBoard(t, boardData({ items: [a] }));
  await restoreDrawer(f, PROJECT_ROOT, a.id, 'test-cases.md');
  const cases = f.page.locator('#drawer [data-tab="cases"]');
  await expect(cases).toHaveClass(/active/);
  await expect(cases).toHaveAttribute('aria-selected', 'true');
  await expect(f.page.locator('#drawer [data-pane="doc"]')).toBeVisible(); // 内容区与选中页签一致
  assert.equal(f.requests('POST', /\/api\/item\//).length, 0, '恢复快照不得修改条目');
});

/**
 * 场景：当前值 cases 的快照刷新后同样选中测试用例页签。
 * 输入：【浏览状态】快照 drawer.tab 为 cases；【界面】刷新恢复详情。
 * 预期：测试用例页签唯一选中，内容区可见。
 * 单号：BUG-20261102-007（验收：当前值行为与旧值归一后一致）。
 */
test('SC-REQ-TAB-02 当前 cases 页签快照恢复', async t => {
  const a = item(1);
  const f = await openBoard(t, boardData({ items: [a] }));
  await restoreDrawer(f, PROJECT_ROOT, a.id, 'cases');
  const cases = f.page.locator('#drawer [data-tab="cases"]');
  await expect(cases).toHaveClass(/active/);
  await expect(cases).toHaveAttribute('aria-selected', 'true');
  await expect(f.page.locator('#drawer [data-pane="doc"]')).toBeVisible();
});

/**
 * 场景：失效页签快照回落基本信息。
 * 输入：【浏览状态】快照 drawer.tab 为未知值 unknown.md；【界面】刷新恢复详情。
 * 预期：基本信息页签选中，不把旧页签名显示为额外页签。
 * 单号：BUG-20261102-007（验收：无效值回退到「基本信息」）。
 */
test('SC-REQ-TAB-03 失效页签快照回落基本信息', async t => {
  const a = item(1);
  const f = await openBoard(t, boardData({ items: [a] }));
  await restoreDrawer(f, PROJECT_ROOT, a.id, 'unknown.md');
  const info = f.page.locator('#drawer [data-tab="info"]');
  await expect(info).toHaveClass(/active/);
  await expect(info).toHaveAttribute('aria-selected', 'true');
  const tabIds = [];
  for (const b of await f.page.locator('#drawer .drawer-tab').all()) tabIds.push(await b.getAttribute('data-tab'));
  assert.ok(!tabIds.includes('unknown.md'), '旧页签名不得显示为额外页签');
});

/**
 * 场景：有效文档页签快照恢复到对应内容。
 * 输入：【文件】条目含 design.md；【浏览状态】快照 drawer.tab 为 design.md；【界面】刷新恢复详情。
 * 预期：设计页签选中，内容区可见（既有恢复行为保持）。
 * 单号：BUG-20261102-007（验收：其他有效页签恢复到对应内容）。
 */
test('SC-REQ-TAB-04 有效文档页签快照恢复', async t => {
  const a = item(1, { docs: { 'design.md': '# 设计\n\n设计说明内容。\n' } });
  const f = await openBoard(t, boardData({ items: [a] }));
  await restoreDrawer(f, PROJECT_ROOT, a.id, 'design.md');
  const design = f.page.locator('#drawer [data-tab="design.md"]');
  await expect(design).toHaveClass(/active/);
  await expect(design).toHaveAttribute('aria-selected', 'true');
  await expect(f.page.locator('#drawer [data-pane="doc"]')).toBeVisible();
});
