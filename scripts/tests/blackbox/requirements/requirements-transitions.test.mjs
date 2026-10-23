// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard, BOARD_ROOT } from '../utils.mjs';
import { row, lane, openItem, readState } from './req-util.mjs';
import { boardData, item } from '../baord-data.mjs';

/**
 * 编号：SC-REQ-FLOW-01
 * 场景：卡片接受与撤销。
 * 输入：待接受条目点击接受后点击撤销。
 * 预期：accepted 与 submitted 持久化正确，不误打开详情。
 * 单号：REQ-20261021-001
 * 方法：items.acceptItems/undoActionTo、core.setStatus。
 */
test('SC-REQ-FLOW-01 卡片接受与撤销', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  await row(f, a.id).getByRole('button', { name: `接受 ${a.id}`, exact: true }).click();
  await expect(f.page.locator('#toast')).toContainText('已接受');
  assert.equal(readState(f, a.id).status, 'accepted');
  await expect(f.page.locator('#drawer h2')).toHaveCount(0);
  await f.page.locator('#toast').getByRole('button', { name: '撤销', exact: true }).click();
  await expect(row(f, a.id)).toBeVisible();
  assert.equal(readState(f, a.id).status, 'submitted');
});

/**
 * 编号：SC-REQ-FLOW-02
 * 场景：详情接受。
 * 输入：submitted 条目从详情触发状态操作。
 * 预期：状态、历史、可撤销行为符合状态机；退回计划清空认领及上报标记。
 * 单号：REQ-20261021-001
 * 方法：items.drawerAction/undoActionFor、core.setStatus。
 */
test('SC-REQ-FLOW-02 详情接受', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'submitted', owner: 'codex' });
  const f = await openBoard(t, boardData({ items: [a] }));
  await lane(f, 'submitted');
  await openItem(f, a.id);
  await f.page.locator('#drawer [data-act="accepted"]').click();
  await expect.poll(() => readState(f, a.id).status).toBe('accepted');
  assert.ok(readState(f, a.id).history.some(event => event.to === 'accepted'));

  await f.page.locator('#toast').getByRole('button', { name: '撤销', exact: true }).click();
  await expect.poll(() => readState(f, a.id).status).toBe('submitted');
});

/**
 * 编号：SC-REQ-FLOW-03
 * 场景：移入计划及撤销。
 * 输入：accepted 条目从详情触发状态操作。
 * 预期：状态、历史、可撤销行为符合状态机；退回计划清空认领及上报标记。
 * 单号：REQ-20261021-001
 * 方法：items.drawerAction/undoActionFor、core.setStatus。
 */
test('SC-REQ-FLOW-03 移入计划及撤销', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'accepted', owner: 'codex' });
  const f = await openBoard(t, boardData({ items: [a] }));
  await lane(f, 'accepted');
  await openItem(f, a.id);
  await f.page.locator('#drawer [data-act="planned"]').click();
  await expect.poll(() => readState(f, a.id).status).toBe('planned');
  assert.ok(readState(f, a.id).history.some(event => event.to === 'planned'));

  await f.page.locator('#toast').getByRole('button', { name: '撤销', exact: true }).click();
  await expect.poll(() => readState(f, a.id).status).toBe('accepted');
});

/**
 * 编号：SC-REQ-FLOW-04
 * 场景：驳回接受及撤销。
 * 输入：accepted 条目从详情触发状态操作。
 * 预期：状态、历史、可撤销行为符合状态机；退回计划清空认领及上报标记。
 * 单号：REQ-20261021-001
 * 方法：items.drawerAction/undoActionFor、core.setStatus。
 */
test('SC-REQ-FLOW-04 驳回接受及撤销', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'accepted', owner: 'codex' });
  const f = await openBoard(t, boardData({ items: [a] }));
  await lane(f, 'accepted');
  await openItem(f, a.id);
  await f.page.locator('#drawer [data-act="submitted"]').click();
  await expect.poll(() => readState(f, a.id).status).toBe('submitted');
  assert.ok(readState(f, a.id).history.some(event => event.to === 'submitted'));

  await f.page.locator('#toast').getByRole('button', { name: '撤销', exact: true }).click();
  await expect.poll(() => readState(f, a.id).status).toBe('accepted');
});

/**
 * 编号：SC-REQ-FLOW-05
 * 场景：移出计划及撤销。
 * 输入：planned 条目从详情触发状态操作。
 * 预期：状态、历史、可撤销行为符合状态机；退回计划清空认领及上报标记。
 * 单号：REQ-20261021-001
 * 方法：items.drawerAction/undoActionFor、core.setStatus。
 */
test('SC-REQ-FLOW-05 移出计划及撤销', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'planned', owner: null });
  const f = await openBoard(t, boardData({ items: [a] }));
  await lane(f, 'planned');
  await openItem(f, a.id);
  await f.page.locator('#drawer [data-act="accepted"]').click();
  await expect.poll(() => readState(f, a.id).status).toBe('accepted');
  assert.ok(readState(f, a.id).history.some(event => event.to === 'accepted'));

  await f.page.locator('#toast').getByRole('button', { name: '撤销', exact: true }).click();
  await expect.poll(() => readState(f, a.id).status).toBe('planned');
});

/**
 * 编号：SC-REQ-FLOW-06
 * 场景：开发中退回已计划。
 * 输入：developing 条目从详情触发状态操作。
 * 预期：状态、历史、可撤销行为符合状态机；退回计划清空认领及上报标记。
 * 单号：REQ-20261021-001
 * 方法：items.drawerAction/undoActionFor、core.setStatus。
 */
test('SC-REQ-FLOW-06 开发中退回已计划', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'in-progress', owner: 'codex' });
  const f = await openBoard(t, boardData({ items: [a] }));
  await lane(f, 'developing');
  await openItem(f, a.id);
  await f.page.locator('#drawer [data-act="planned"]').click();
  await expect.poll(() => readState(f, a.id).status).toBe('planned');
  assert.ok(readState(f, a.id).history.some(event => event.to === 'planned'));

  assert.equal(readState(f, a.id).owner, null);
  assert.equal(readState(f, a.id).agentCompletedAt, null);
  await expect(f.page.locator('#toast .toast-act')).toHaveCount(0);
});

/**
 * 编号：SC-REQ-FLOW-07
 * 场景：待测试退回已计划。
 * 输入：confirming 条目从详情触发状态操作。
 * 预期：状态、历史、可撤销行为符合状态机；退回计划清空认领及上报标记。
 * 单号：REQ-20261021-001
 * 方法：items.drawerAction/undoActionFor、core.setStatus。
 */
test('SC-REQ-FLOW-07 待测试退回已计划', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'in-progress', owner: 'codex', agentCompletedAt: '2026-10-07T10:00:00.000Z', lastReport: { at: '2026-10-07T10:00:00.000Z', coverage: 85 } });
  const f = await openBoard(t, boardData({ items: [a] }));
  await lane(f, 'confirming');
  await openItem(f, a.id);
  await f.page.locator('#drawer [data-act="planned"]').click();
  await expect.poll(() => readState(f, a.id).status).toBe('planned');
  assert.ok(readState(f, a.id).history.some(event => event.to === 'planned'));

  assert.equal(readState(f, a.id).owner, null);
  assert.equal(readState(f, a.id).agentCompletedAt, null);
  await expect(f.page.locator('#toast .toast-act')).toHaveCount(0);
});

/**
 * 编号：SC-REQ-FLOW-08
 * 场景：待测试确认完成及撤销。
 * 输入：confirming 条目从详情触发状态操作。
 * 预期：状态、历史、可撤销行为符合状态机；退回计划清空认领及上报标记。
 * 单号：REQ-20261021-001
 * 方法：items.drawerAction/undoActionFor、core.setStatus。
 */
test('SC-REQ-FLOW-08 待测试确认完成及撤销', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'in-progress', owner: 'codex', agentCompletedAt: '2026-10-07T10:00:00.000Z', lastReport: { at: '2026-10-07T10:00:00.000Z', coverage: 85 } });
  const f = await openBoard(t, boardData({ items: [a] }));
  await lane(f, 'confirming');
  await openItem(f, a.id);
  await f.page.locator('#drawer [data-act="done"]').click();
  await expect.poll(() => readState(f, a.id).status).toBe('done');
  assert.ok(readState(f, a.id).history.some(event => event.to === 'done'));

  await f.page.locator('#toast').getByRole('button', { name: '撤销', exact: true }).click();
  await expect.poll(() => readState(f, a.id).status).toBe('in-progress');
});

/**
 * 编号：SC-REQ-FLOW-09
 * 场景：驳回完成及撤销。
 * 输入：done 条目从详情触发状态操作。
 * 预期：状态、历史、可撤销行为符合状态机；退回计划清空认领及上报标记。
 * 单号：REQ-20261021-001
 * 方法：items.drawerAction/undoActionFor、core.setStatus。
 */
test('SC-REQ-FLOW-09 驳回完成及撤销', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'done', owner: 'codex' });
  const f = await openBoard(t, boardData({ items: [a] }));
  await lane(f, 'done');
  await openItem(f, a.id);
  await f.page.locator('#drawer [data-act="in-progress"]').click();
  await expect.poll(() => readState(f, a.id).status).toBe('in-progress');
  assert.ok(readState(f, a.id).history.some(event => event.to === 'in-progress'));

  await f.page.locator('#toast').getByRole('button', { name: '撤销', exact: true }).click();
  await expect.poll(() => readState(f, a.id).status).toBe('done');
});

/**
 * 编号：SC-REQ-FLOW-10
 * 场景：状态变更失败后重试。
 * 输入：移入计划首次 503 后恢复。
 * 预期：失败保持 accepted 和原历史，重试成功 planned。
 * 单号：REQ-20261021-001
 * 方法：items.drawerAction、core.setStatus。
 */
test('SC-REQ-FLOW-10 状态变更失败后重试', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'accepted' }), f = await openBoard(t, boardData({ items: [a] }));
  await lane(f, 'accepted');
  await openItem(f, a.id);
  f.environment.http.injectFault({ method: 'POST', path: `/api/item/${a.id}/status`, status: 503, body: { error: '状态操作暂不可用' }, once: true });
  await f.page.locator('#drawer [data-act="planned"]').click();
  await expect(f.page.locator('#toast')).toContainText('状态操作暂不可用');
  assert.equal(readState(f, a.id).status, 'accepted');
  assert.equal(readState(f, a.id).history.length, 0);
  await f.page.locator('#drawer [data-act="planned"]').click();
  await expect.poll(() => readState(f, a.id).status).toBe('planned');
});

/**
 * 编号：SC-REQ-FLOW-11
 * 场景：完善中的条目禁止驳回。
 * 输入：已接受条目带 refining 账本。
 * 预期：显示完善中徽标，驳回按钮禁用但仍可查看详情。
 * 单号：REQ-20261021-001
 * 方法：refineStates.refineStateOf、items.itemPresentation。
 */
test('SC-REQ-FLOW-11 完善中的条目禁止驳回', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'accepted' });
  const f = await openBoard(t, boardData({ items: [a], seed(fs) {
    fs.mkdirSync(`${BOARD_ROOT}/runtime/refine`, { recursive: true });
    fs.writeFileSync(`${BOARD_ROOT}/runtime/refine/states.json`, JSON.stringify({ version: 1, items: { [a.id]: { state: 'refining', updatedAt: '2026-10-01T08:00:00Z' } } }));
  } }));
  await lane(f, 'accepted');
  await expect(row(f, a.id).locator('.refine-badge')).toHaveText('完善中');
  await openItem(f, a.id);
  await expect(f.page.locator('#drawer [data-act="submitted"]')).toBeDisabled();
});

