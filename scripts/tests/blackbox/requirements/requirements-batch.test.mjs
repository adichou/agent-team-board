// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { BOARD_ROOT, openReqBoard, readState } from '../lite-board.mjs';
import { row, lane, openItem, SEL } from './req-selectors.mjs';

import { boardData, item } from '../lite-board.mjs';

/**
 * 编号：SC-REQ-BATCH-01
 * 场景：全选全不选和选择不打开详情。
 * 输入：
 * 【文件】三个待接受条目 REQ-20261001-001/002/003。
 * 【界面】① 初始观察「全不选」禁用；② 勾选 001；③ 点「全选」；④ 点「全不选」。
 * 预期：计数依次为已选 1 项/3 项；勾选不打开详情抽屉；全不选后动作组隐藏、无勾选残留；
 *   三条目状态均未变化（仍待接受）。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-BATCH-01 全选全不选和选择不打开详情', { timeout: 30_000 }, async t => {
  const items = [item(1), item(2), item(3)], f = await openReqBoard(t, boardData({ items }));
  await expect(f.page.locator(SEL.selectNoneButton)).toBeDisabled();
  await row(f, items[0].id).getByRole('checkbox').check();
  await expect(f.page.locator(SEL.selectionCount)).toHaveText('已选 1 项');
  await expect(f.page.locator(SEL.drawerTitle)).toHaveCount(0);
  await f.page.locator(SEL.selectAllButton).click();
  await expect(f.page.locator(SEL.selectionCount)).toHaveText('已选 3 项');
  await f.page.locator(SEL.selectNoneButton).click();
  await expect(f.page.locator(SEL.selectionBar)).toBeHidden();
  await expect(f.page.locator(SEL.listCheckedInputs)).toHaveCount(0);
  assert.ok(items.every(it => readState(f, it.id).status === 'submitted'));
});

/**
 * 编号：SC-REQ-BATCH-02
 * 场景：搜索范围内批量接受。
 * 输入：
 * 【文件】三个待接受条目：「待处理甲」「待处理乙」「其他丙」。
 * 【界面】① 搜索「待处理」回车（列表只剩 2 行）；② 点「全选」；③ 点「接受所选」。
 * 预期：全选只选可见匹配的 2 条（已选 2 项）；批量接受后甲乙 accepted、丙仍 submitted。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-BATCH-02 搜索范围内批量接受', { timeout: 30_000 }, async t => {
  const items = [item(1, { title: '待处理甲' }), item(2, { title: '待处理乙' }), item(3, { title: '其他丙' })];
  const f = await openReqBoard(t, boardData({ items }));
  await f.page.locator(SEL.searchInput).fill('待处理');
  await f.page.locator(SEL.searchInput).press('Enter');
  await expect(f.page.locator(SEL.reqRows)).toHaveCount(2);
  await f.page.locator(SEL.selectAllButton).click();
  await expect(f.page.locator(SEL.selectionCount)).toHaveText('已选 2 项');
  await f.page.locator(SEL.acceptSelectedButton).click();
  await expect(f.page.locator(SEL.batchResult)).toContainText('成功 2 条');
  assert.equal(readState(f, items[0].id).status, 'accepted');
  assert.equal(readState(f, items[1].id).status, 'accepted');
  assert.equal(readState(f, items[2].id).status, 'submitted');
});

/**
 * 编号：SC-REQ-BATCH-03
 * 场景：批量移入计划。
 * 输入：
 * 【文件】两个已接受条目 REQ-20261001-001/002。
 * 【界面】① 切「已接受」档；② 点「全选」；③ 点「批量移入计划」。
 * 预期：结果提示「成功 2 条」；两状态均 planned；勾选清除。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-BATCH-03 批量移入计划', { timeout: 30_000 }, async t => {
  const items = [item(1, { status: 'accepted' }), item(2, { status: 'accepted' })], f = await openReqBoard(t, boardData({ items }));
  await lane(f, 'accepted');
  await f.page.locator(SEL.selectAllButton).click();
  await f.page.locator(SEL.planAddButton).click();
  await expect(f.page.locator(SEL.batchResult)).toContainText('成功 2 条');
  assert.ok(items.every(it => readState(f, it.id).status === 'planned'));
  await expect(f.page.locator(SEL.listCheckedInputs)).toHaveCount(0);
});

/**
 * 编号：SC-REQ-BATCH-04
 * 场景：批量驳回待接受。
 * 输入：
 * 【文件】两个已接受条目 REQ-20261001-001/002。
 * 【界面】① 切「已接受」档；② 点「全选」；③ 点「驳回待接受」。
 * 预期：结果提示「成功 2 条」；两状态均回 submitted；勾选清除。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-BATCH-04 批量驳回待接受', { timeout: 30_000 }, async t => {
  const items = [item(1, { status: 'accepted' }), item(2, { status: 'accepted' })], f = await openReqBoard(t, boardData({ items }));
  await lane(f, 'accepted');
  await f.page.locator(SEL.selectAllButton).click();
  await f.page.locator(SEL.planRejectButton).click();
  await expect(f.page.locator(SEL.batchResult)).toContainText('成功 2 条');
  assert.ok(items.every(it => readState(f, it.id).status === 'submitted'));
  await expect(f.page.locator(SEL.listCheckedInputs)).toHaveCount(0);
});

/**
 * 编号：SC-REQ-BATCH-05
 * 场景：批量移出计划。
 * 输入：
 * 【文件】两个已计划条目 REQ-20261001-001/002。
 * 【界面】① 切「已计划」档；② 点「全选」；③ 点「移出计划」。
 * 预期：结果提示「成功 2 条」；两状态均回 accepted；勾选清除。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-BATCH-05 批量移出计划', { timeout: 30_000 }, async t => {
  const items = [item(1, { status: 'planned' }), item(2, { status: 'planned' })], f = await openReqBoard(t, boardData({ items }));
  await lane(f, 'planned');
  await f.page.locator(SEL.selectAllButton).click();
  await f.page.locator(SEL.planRemoveButton).click();
  await expect(f.page.locator(SEL.batchResult)).toContainText('成功 2 条');
  assert.ok(items.every(it => readState(f, it.id).status === 'accepted'));
  await expect(f.page.locator(SEL.listCheckedInputs)).toHaveCount(0);
});

/**
 * 编号：SC-REQ-BATCH-06
 * 场景：批量部分失败并只重试失败项。
 * 输入：
 * 【文件】两个待接受条目 REQ-20261001-001/002；注入一次性故障——002 的状态 POST 返回
 *   503「第二项暂不可用」。
 * 【界面】① 点「全选」；② 点「接受所选」（甲成功、乙失败）；③ 不重新勾选，再点「接受所选」
 *   只重试乙。
 * 预期：首次提示「成功 1 条，失败 1 条」含失败原因；甲不回滚；乙保留勾选；重试后乙 accepted
 *   且甲的 POST 仍只有 1 次（不重复写）。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-BATCH-06 批量部分失败并只重试失败项', { timeout: 30_000 }, async t => {
  const a = item(1), b = item(2), f = await openReqBoard(t, boardData({ items: [a, b] }));
  await f.environment.http.injectFault({ method: 'POST', path: `/api/item/${b.id}/status`, status: 503, body: { error: '第二项暂不可用' }, once: true });
  await f.page.locator(SEL.selectAllButton).click();
  await f.page.locator(SEL.acceptSelectedButton).click();
  await expect(f.page.locator(SEL.batchResult)).toContainText('成功 1 条，失败 1 条');
  await expect(f.page.locator(SEL.batchResult)).toContainText('第二项暂不可用');
  assert.equal(readState(f, a.id).status, 'accepted');
  assert.equal(readState(f, b.id).status, 'submitted');
  await expect(row(f, b.id).getByRole('checkbox')).toBeChecked();
  await f.page.locator(SEL.acceptSelectedButton).click();
  await expect.poll(() => readState(f, b.id).status).toBe('accepted');
  assert.equal(f.requests('POST', `/api/item/${a.id}/status`).length, 1);
  assert.equal(f.requests('POST', `/api/item/${b.id}/status`).length, 2);
});

/**
 * 编号：SC-REQ-BATCH-07
 * 场景：档位选择隔离和非选择档隐藏控件。
 * 输入：
 * 【文件】三个条目分属三档：001 待接受、002 已接受、003 开发中。
 * 【界面】① 在待接受档勾选 001；② 切已接受档勾选 002；③ 切回待接受档看 001；④ 切开发中档。
 * 预期：选择桶按档位隔离互不覆盖（回待接受档 001 仍勾选）；已接受档动作组随选择显隐
 *   （有计划/无接受）；开发中档整体隐藏批量选择控件。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-BATCH-07 档位选择隔离和非选择档隐藏控件', { timeout: 30_000 }, async t => {
  const a = item(1), b = item(2, { status: 'accepted' }), c = item(3, { status: 'in-progress' });
  const f = await openReqBoard(t, boardData({ items: [a, b, c] }));
  await row(f, a.id).getByRole('checkbox').check();
  await lane(f, 'accepted');
  await expect(f.page.locator(SEL.selectionBar)).toBeHidden();
  await row(f, b.id).getByRole('checkbox').check();
  await expect(f.page.locator(SEL.planAddButton)).toBeVisible();
  await expect(f.page.locator(SEL.acceptSelectedButton)).toBeHidden();
  await lane(f, 'submitted');
  await expect(row(f, a.id).getByRole('checkbox')).toBeChecked();
  await lane(f, 'developing');
  await expect(f.page.locator(SEL.selectAllButton)).toBeHidden();
  await expect(f.page.locator(SEL.selectionBar)).toBeHidden();
});

/**
 * 编号：SC-REQ-BATCH-08
 * 场景：批量接受在途禁止重复操作。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001；注入挂起故障——001 的状态 POST 被人工闸门
 *   挂起（wait promise），请求在途不返回。
 * 【界面】① 点「全选」与「接受所选」；② 在按钮禁用状态下再用 dispatchEvent 强制点击一次；
 *   ③ 释放闸门放行请求。
 * 预期：在途期间接受按钮与勾选框禁用；强制点击不产生第二个 POST（仅 1 次）；放行后条目
 *   最终 accepted。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-BATCH-08 批量接受在途禁止重复操作', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: `/api/item/${a.id}/status`, wait: gate.promise, once: true });
  try {
    await f.page.locator(SEL.selectAllButton).click();
    await f.page.locator(SEL.acceptSelectedButton).click();
    await expect(f.page.locator(SEL.acceptSelectedButton)).toBeDisabled();
    await expect(row(f, a.id).getByRole('checkbox')).toBeDisabled();
    await f.page.locator(SEL.acceptSelectedButton).dispatchEvent('click');
    await expect.poll(() => f.requests('POST', `/api/item/${a.id}/status`).length).toBe(1);
  } finally { gate.resolve(); }
  await expect.poll(() => readState(f, a.id).status).toBe('accepted');
});

