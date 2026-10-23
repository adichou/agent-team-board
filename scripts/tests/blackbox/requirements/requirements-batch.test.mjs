// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard, BOARD_ROOT } from '../utils.mjs';
import { row, lane, openItem, readState } from './req-util.mjs';
import { boardData, item } from '../baord-data.mjs';

/**
 * 编号：SC-REQ-BATCH-01
 * 场景：全选全不选和选择不打开详情。
 * 输入：三个待接受条目，单选、全选、全不选。
 * 预期：数量正确，动作组按选择显隐，不修改状态。
 * 单号：REQ-20261021-001
 * 方法：items.selectOperable/deselect、app.setSelection。
 */
test('SC-REQ-BATCH-01 全选全不选和选择不打开详情', { timeout: 30_000 }, async t => {
  const items = [item(1), item(2), item(3)], f = await openBoard(t, boardData({ items }));
  await expect(f.page.locator('#selectNone')).toBeDisabled();
  await row(f, items[0].id).getByRole('checkbox').check();
  await expect(f.page.locator('#selCount')).toHaveText('已选 1 项');
  await expect(f.page.locator('#drawer h2')).toHaveCount(0);
  await f.page.locator('#selectOperable').click();
  await expect(f.page.locator('#selCount')).toHaveText('已选 3 项');
  await f.page.locator('#selectNone').click();
  await expect(f.page.locator('#selGroup')).toBeHidden();
  await expect(f.page.locator('#reqList input:checked')).toHaveCount(0);
  assert.ok(items.every(it => readState(f, it.id).status === 'submitted'));
});

/**
 * 编号：SC-REQ-BATCH-02
 * 场景：搜索范围内批量接受。
 * 输入：三个待接受条目，关键词仅命中两条。
 * 预期：全选只选可见匹配条目，只接受这两条，另一条保持待接受。
 * 单号：REQ-20261021-001
 * 方法：items.selectOperable/acceptItems、board.searchVisibleItems。
 */
test('SC-REQ-BATCH-02 搜索范围内批量接受', { timeout: 30_000 }, async t => {
  const items = [item(1, { title: '待处理甲' }), item(2, { title: '待处理乙' }), item(3, { title: '其他丙' })];
  const f = await openBoard(t, boardData({ items }));
  await f.page.locator('#searchInput').fill('待处理');
  await f.page.locator('#searchInput').press('Enter');
  await expect(f.page.locator('#reqList .req-row')).toHaveCount(2);
  await f.page.locator('#selectOperable').click();
  await expect(f.page.locator('#selCount')).toHaveText('已选 2 项');
  await f.page.locator('#acceptSelected').click();
  await expect(f.page.locator('#acceptResult')).toContainText('成功 2 条');
  assert.equal(readState(f, items[0].id).status, 'accepted');
  assert.equal(readState(f, items[1].id).status, 'accepted');
  assert.equal(readState(f, items[2].id).status, 'submitted');
});

/**
 * 编号：SC-REQ-BATCH-03
 * 场景：批量移入计划。
 * 输入：同档两条合法候选，选择全部执行。
 * 预期：两项都完成目标流转，成功计数正确且勾选清除。
 * 单号：REQ-20261021-001
 * 方法：items.runBatchTransition、core.setStatus。
 */
test('SC-REQ-BATCH-03 批量移入计划', { timeout: 30_000 }, async t => {
  const items = [item(1, { status: 'accepted' }), item(2, { status: 'accepted' })], f = await openBoard(t, boardData({ items }));
  await lane(f, 'accepted');
  await f.page.locator('#selectOperable').click();
  await f.page.locator('#planAdd').click();
  await expect(f.page.locator('#acceptResult')).toContainText('成功 2 条');
  assert.ok(items.every(it => readState(f, it.id).status === 'planned'));
  await expect(f.page.locator('#reqList input:checked')).toHaveCount(0);
});

/**
 * 编号：SC-REQ-BATCH-04
 * 场景：批量驳回待接受。
 * 输入：同档两条合法候选，选择全部执行。
 * 预期：两项都完成目标流转，成功计数正确且勾选清除。
 * 单号：REQ-20261021-001
 * 方法：items.runBatchTransition、core.setStatus。
 */
test('SC-REQ-BATCH-04 批量驳回待接受', { timeout: 30_000 }, async t => {
  const items = [item(1, { status: 'accepted' }), item(2, { status: 'accepted' })], f = await openBoard(t, boardData({ items }));
  await lane(f, 'accepted');
  await f.page.locator('#selectOperable').click();
  await f.page.locator('#planReject').click();
  await expect(f.page.locator('#acceptResult')).toContainText('成功 2 条');
  assert.ok(items.every(it => readState(f, it.id).status === 'submitted'));
  await expect(f.page.locator('#reqList input:checked')).toHaveCount(0);
});

/**
 * 编号：SC-REQ-BATCH-05
 * 场景：批量移出计划。
 * 输入：同档两条合法候选，选择全部执行。
 * 预期：两项都完成目标流转，成功计数正确且勾选清除。
 * 单号：REQ-20261021-001
 * 方法：items.runBatchTransition、core.setStatus。
 */
test('SC-REQ-BATCH-05 批量移出计划', { timeout: 30_000 }, async t => {
  const items = [item(1, { status: 'planned' }), item(2, { status: 'planned' })], f = await openBoard(t, boardData({ items }));
  await lane(f, 'planned');
  await f.page.locator('#selectOperable').click();
  await f.page.locator('#planRemove').click();
  await expect(f.page.locator('#acceptResult')).toContainText('成功 2 条');
  assert.ok(items.every(it => readState(f, it.id).status === 'accepted'));
  await expect(f.page.locator('#reqList input:checked')).toHaveCount(0);
});

/**
 * 编号：SC-REQ-BATCH-06
 * 场景：批量部分失败并只重试失败项。
 * 输入：两项批量接受，第二项一次 503。
 * 预期：第一项成功不回滚，第二项保留勾选和原因，重试不重复写第一项。
 * 单号：REQ-20261021-001
 * 方法：items.runBatchTransition。
 */
test('SC-REQ-BATCH-06 批量部分失败并只重试失败项', { timeout: 30_000 }, async t => {
  const a = item(1), b = item(2), f = await openBoard(t, boardData({ items: [a, b] }));
  f.environment.http.injectFault({ method: 'POST', path: `/api/item/${b.id}/status`, status: 503, body: { error: '第二项暂不可用' }, once: true });
  await f.page.locator('#selectOperable').click();
  await f.page.locator('#acceptSelected').click();
  await expect(f.page.locator('#acceptResult')).toContainText('成功 1 条，失败 1 条');
  await expect(f.page.locator('#acceptResult')).toContainText('第二项暂不可用');
  assert.equal(readState(f, a.id).status, 'accepted');
  assert.equal(readState(f, b.id).status, 'submitted');
  await expect(row(f, b.id).getByRole('checkbox')).toBeChecked();
  await f.page.locator('#acceptSelected').click();
  await expect.poll(() => readState(f, b.id).status).toBe('accepted');
  assert.equal(f.requests('POST', `/api/item/${a.id}/status`).length, 1);
  assert.equal(f.requests('POST', `/api/item/${b.id}/status`).length, 2);
});

/**
 * 编号：SC-REQ-BATCH-07
 * 场景：档位选择隔离和非选择档隐藏控件。
 * 输入：待接受和已接受分别选择，再切开发中。
 * 预期：选择桶互不覆盖；开发中隐藏批量选择按钮。
 * 单号：REQ-20261021-001
 * 方法：app.selectionModel/selectionControls、items.LANE_SELECTION。
 */
test('SC-REQ-BATCH-07 档位选择隔离和非选择档隐藏控件', { timeout: 30_000 }, async t => {
  const a = item(1), b = item(2, { status: 'accepted' }), c = item(3, { status: 'in-progress' });
  const f = await openBoard(t, boardData({ items: [a, b, c] }));
  await row(f, a.id).getByRole('checkbox').check();
  await lane(f, 'accepted');
  await expect(f.page.locator('#selGroup')).toBeHidden();
  await row(f, b.id).getByRole('checkbox').check();
  await expect(f.page.locator('#planAdd')).toBeVisible();
  await expect(f.page.locator('#acceptSelected')).toBeHidden();
  await lane(f, 'submitted');
  await expect(row(f, a.id).getByRole('checkbox')).toBeChecked();
  await lane(f, 'developing');
  await expect(f.page.locator('#selectOperable')).toBeHidden();
  await expect(f.page.locator('#selGroup')).toBeHidden();
});

/**
 * 编号：SC-REQ-BATCH-08
 * 场景：批量接受在途禁止重复操作。
 * 输入：第一项请求等待，重复触发接受按钮。
 * 预期：按钮与勾选禁用，在途请求只有一次，释放后均接受。
 * 单号：REQ-20261021-001
 * 方法：items.runBatchTransition 单飞。
 */
test('SC-REQ-BATCH-08 批量接受在途禁止重复操作', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  const gate = Promise.withResolvers();
  f.environment.http.injectFault({ method: 'POST', path: `/api/item/${a.id}/status`, wait: gate.promise, once: true });
  try {
    await f.page.locator('#selectOperable').click();
    await f.page.locator('#acceptSelected').click();
    await expect(f.page.locator('#acceptSelected')).toBeDisabled();
    await expect(row(f, a.id).getByRole('checkbox')).toBeDisabled();
    await f.page.locator('#acceptSelected').dispatchEvent('click');
    assert.equal(f.requests('POST', `/api/item/${a.id}/status`).length, 1);
  } finally { gate.resolve(); }
  await expect.poll(() => readState(f, a.id).status).toBe('accepted');
});

