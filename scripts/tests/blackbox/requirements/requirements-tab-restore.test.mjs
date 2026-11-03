import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { boardData, item, openBoard, PROJECT_ROOT } from '../lite-board.mjs';

/**
 * 场景：旧浏览快照中的测试用例页签恢复到当前测试用例页签。
 * 输入：【文件】一个真实需求；【浏览状态】当前项目的历史快照 drawer.tab 为 test-cases.md；【界面】刷新页面恢复详情。
 * 预期：详情打开，测试用例页签选中并展示当前内容，恢复过程不写条目。
 * 单号：REQ-20261031-004、BUG-20261102-007；来源 testing-domain.mjs#drawerTabRules。
 */
test('SC-REQ-TAB-01 旧测试用例页签快照恢复', { todo: 'BUG-20261102-007 待单独修复' }, async t => {
  const a = item(1);
  const f = await openBoard(t, boardData({ items: [a] }));
  await f.page.evaluate(([root, id]) => sessionStorage.setItem(`atb.viewstate:${root}`, JSON.stringify({ v: 1, view: 'status', drawer: { id, tab: 'test-cases.md' } })), [PROJECT_ROOT, a.id]);
  await f.page.reload();
  await expect(f.page.locator('#drawer')).toBeVisible();
  const cases = f.page.locator('#drawer [data-tab="cases"]');
  await expect(cases).toHaveClass(/active/);
  await expect(cases).toHaveAttribute('aria-selected', 'true');
  assert.equal(f.requests('POST', /\/api\/item\//).length, 0, '恢复快照不得修改条目');
});
