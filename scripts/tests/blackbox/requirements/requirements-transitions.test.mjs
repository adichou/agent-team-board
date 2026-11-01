// 需求状态流转（Status Board「需求」模块）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：卡片接受与撤销、详情各档起点状态操作（接受/移入计划/
// 驳回待接受/移出计划/退回已计划/确认完成/驳回完成）的落盘与 history 记录、可撤销流转的
// toast 撤销、退回清空认领与上报标记且不可撤销、状态变更失败后重试、完善中条目禁止驳回。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { BOARD_ROOT, openReqBoard, readState } from '../lite-board.mjs';
import { row, lane, openItem, SEL, drawerAct } from './req-selectors.mjs';

import { boardData, item } from '../lite-board.mjs';

/** 场景：卡片接受与撤销，「接受」按钮内联在单号行（信息区同排）。单号 REQ-20261021-001。 单号 REQ-20260906-017（来源 accept-ui.test.mjs）。 单号 REQ-20260906-014（来源 drawer-undo.test.mjs）。 单号 REQ-20260910-011（来源 no-confirm-undo-20260910-011.test.mjs）。 单号 REQ-20260906-020（来源 pending-accept-inline.test.mjs）。 */
test('SC-REQ-FLOW-01 卡片接受与撤销', async t => {
  // 输入：一个待接受条目 REQ-20261001-001，点卡片「接受」按钮
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  // 预期 0：接受按钮内联在单号行（card-top 信息区同排，不在独立按钮区）
  const cidBox = await row(f, a.id).locator('.cid').boundingBox();
  const acceptBox = await row(f, a.id).locator('[data-accept-id]').boundingBox();
  assert.ok(Math.abs(cidBox.y - acceptBox.y) < 8, `接受按钮应与单号同排：y ${cidBox.y} vs ${acceptBox.y}`);
  await row(f, a.id).getByRole('button', { name: `接受 ${a.id}`, exact: true }).click();
  // 预期 1：接受后 toast 提供撤销，状态落盘 accepted 且不误开详情
  await expect(f.page.locator(SEL.toast)).toContainText('已接受');
  await expect.poll(() => readState(f, a.id).status).toBe('accepted');
  await expect(f.page.locator(SEL.drawerTitle)).toHaveCount(0);
  // 输入：点 toast 内「撤销」
  await f.page.locator(SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  // 预期 2：撤销后回 submitted 且列表行恢复
  await expect(row(f, a.id)).toBeVisible();
  await expect.poll(() => readState(f, a.id).status).toBe('submitted');
});

// 后续 FLOW-03~09 同构：起点状态 → 详情操作 → 断言落盘与历史 → 撤销回起点。
/** 场景：详情接受。单号 REQ-20261021-001。
 * 单号 REQ-20260906-017（来源 accept-ui.test.mjs）。 */
test('SC-REQ-FLOW-02 详情接受', async t => {
  // 输入：一个待接受条目 REQ-20261001-001（带认领者 codex），切待接受档打开详情
  const a = item(1, { status: 'submitted', owner: 'codex' });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'submitted');
  await openItem(f, a.id);
  // 输入：点详情操作「接受」
  await f.page.locator(drawerAct('accepted')).click();
  // 预期 1：状态落盘 accepted 且 history 记录迁移
  await expect.poll(() => readState(f, a.id).status).toBe('accepted');
  await expect.poll(() => readState(f, a.id).history.some(event => event.to === 'accepted')).toBe(true);

  // 输入：toast 撤销
  await f.page.locator(SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  // 预期 2：撤销后回 submitted
  await expect.poll(() => readState(f, a.id).status).toBe('submitted');
});

/** 场景：移入计划及撤销。单号 REQ-20261021-001。 单号 REQ-20260910-011（来源 no-confirm-undo-20260910-011.test.mjs）。 单号 REQ-20260908-010（来源 planned-state.test.mjs）。 */
test('SC-REQ-FLOW-03 移入计划及撤销', async t => {
  // 输入：一个已接受条目 REQ-20261001-001，已接受档开详情
  const a = item(1, { status: 'accepted', owner: 'codex' });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'accepted');
  await openItem(f, a.id);
  // 输入：点「移入计划」
  await f.page.locator(drawerAct('planned')).click();
  // 预期 1：落盘 planned 且 history 记录
  await expect.poll(() => readState(f, a.id).status).toBe('planned');
  await expect.poll(() => readState(f, a.id).history.some(event => event.to === 'planned')).toBe(true);

  // 输入：toast 撤销
  await f.page.locator(SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  // 预期 2：撤销后回 accepted
  await expect.poll(() => readState(f, a.id).status).toBe('accepted');
});

/** 场景：驳回接受及撤销。单号 REQ-20261021-001。 单号 REQ-20260907-011（来源 rename-reject.test.mjs）。 */
test('SC-REQ-FLOW-04 驳回接受及撤销', async t => {
  // 输入：一个已接受条目 REQ-20261001-001，已接受档开详情
  const a = item(1, { status: 'accepted', owner: 'codex' });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'accepted');
  await openItem(f, a.id);
  // 输入：点「驳回待接受」
  await f.page.locator(drawerAct('submitted')).click();
  // 预期 1：落盘 submitted 且 history 记录
  await expect.poll(() => readState(f, a.id).status).toBe('submitted');
  await expect.poll(() => readState(f, a.id).history.some(event => event.to === 'submitted')).toBe(true);

  // 输入：toast 撤销
  await f.page.locator(SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  // 预期 2：撤销后回 accepted
  await expect.poll(() => readState(f, a.id).status).toBe('accepted');
});

/** 场景：移出计划及撤销。单号 REQ-20261021-001。 单号 REQ-20260910-011（来源 no-confirm-undo-20260910-011.test.mjs）。 单号 REQ-20260908-010（来源 planned-state.test.mjs）。 */
test('SC-REQ-FLOW-05 移出计划及撤销', async t => {
  // 输入：一个已计划条目 REQ-20261001-001（无认领者），已计划档开详情
  const a = item(1, { status: 'planned', owner: null });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'planned');
  await openItem(f, a.id);
  // 输入：点「接受」（移出计划）
  await f.page.locator(drawerAct('accepted')).click();
  // 预期 1：落盘 accepted 且 history 记录
  await expect.poll(() => readState(f, a.id).status).toBe('accepted');
  await expect.poll(() => readState(f, a.id).history.some(event => event.to === 'accepted')).toBe(true);

  // 输入：toast 撤销
  await f.page.locator(SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  // 预期 2：撤销后回 planned
  await expect.poll(() => readState(f, a.id).status).toBe('planned');
});

/** 场景：开发中退回已计划。单号 REQ-20261021-001。 单号 REQ-20260927-003（来源 req-20260927-003.test.mjs）。 */
test('SC-REQ-FLOW-06 开发中退回已计划', async t => {
  // 输入：一个开发中条目 REQ-20261001-001（认领者 codex），开发中档开详情
  const a = item(1, { status: 'in-progress', owner: 'codex' });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'developing');
  await openItem(f, a.id);
  // 输入：点「退回已计划」
  await f.page.locator(drawerAct('planned')).click();
  // 预期 1：落盘 planned 且 history 记录
  await expect.poll(() => readState(f, a.id).status).toBe('planned');
  await expect.poll(() => readState(f, a.id).history.some(event => event.to === 'planned')).toBe(true);

  // 预期 2：退回计划清空认领（owner=null）与上报标记（agentCompletedAt=null）
  await expect.poll(() => readState(f, a.id).owner).toBe(null);
  await expect.poll(() => readState(f, a.id).agentCompletedAt).toBe(null);
  // 预期 3：无撤销入口（退回不可撤销）
  await expect(f.page.locator(SEL.toastAction)).toHaveCount(0);
});

/** 场景：待测试退回已计划。单号 REQ-20261021-001。 单号 REQ-20260906-013（来源 confirm-lane.test.mjs）。 单号 REQ-20260927-003（来源 req-20260927-003.test.mjs）。 */
test('SC-REQ-FLOW-07 待测试退回已计划', async t => {
  // 输入：一个待测试条目 REQ-20261001-001（in-progress + agentCompletedAt + lastReport 覆盖率
  // 85，即「已上报」形态），待测试档开详情
  const a = item(1, { status: 'in-progress', owner: 'codex', agentCompletedAt: '2026-10-07T10:00:00.000Z', lastReport: { at: '2026-10-07T10:00:00.000Z', coverage: 85 } });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'confirming');
  await openItem(f, a.id);
  // 输入：点「退回已计划」
  await f.page.locator(drawerAct('planned')).click();
  // 预期 1：落盘 planned 且 history 记录
  await expect.poll(() => readState(f, a.id).status).toBe('planned');
  await expect.poll(() => readState(f, a.id).history.some(event => event.to === 'planned')).toBe(true);

  // 预期 2：认领与上报标记一并清空
  await expect.poll(() => readState(f, a.id).owner).toBe(null);
  await expect.poll(() => readState(f, a.id).agentCompletedAt).toBe(null);
  // 预期 3：无撤销入口
  await expect(f.page.locator(SEL.toastAction)).toHaveCount(0);
});

/** 场景：待测试确认完成及撤销。单号 REQ-20261021-001。 单号 BUG-20260918-002（来源 bug-20260918-002.test.mjs）。 单号 REQ-20260906-014（来源 drawer-undo.test.mjs）。 */
test('SC-REQ-FLOW-08 待测试确认完成及撤销', async t => {
  // 输入：一个待测试条目 REQ-20261001-001（已上报形态，同 FLOW-07），待测试档开详情
  const a = item(1, { status: 'in-progress', owner: 'codex', agentCompletedAt: '2026-10-07T10:00:00.000Z', lastReport: { at: '2026-10-07T10:00:00.000Z', coverage: 85 } });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'confirming');
  await openItem(f, a.id);
  // 输入：点「确认完成」
  await f.page.locator(drawerAct('done')).click();
  // 预期 1：落盘 done 且 history 记录
  await expect.poll(() => readState(f, a.id).status).toBe('done');
  await expect.poll(() => readState(f, a.id).history.some(event => event.to === 'done')).toBe(true);

  // 输入：toast 撤销
  await f.page.locator(SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  // 预期 2：撤销后回 in-progress
  await expect.poll(() => readState(f, a.id).status).toBe('in-progress');
});

/** 场景：驳回完成及撤销。单号 REQ-20261021-001。 单号 REQ-20260906-014（来源 drawer-undo.test.mjs）。 */
test('SC-REQ-FLOW-09 驳回完成及撤销', async t => {
  // 输入：一个已完成条目 REQ-20261001-001，已完成档开详情
  const a = item(1, { status: 'done', owner: 'codex' });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'done');
  await openItem(f, a.id);
  // 输入：点「驳回完成」（回开发中）
  await f.page.locator(drawerAct('in-progress')).click();
  // 预期 1：落盘 in-progress 且 history 记录
  await expect.poll(() => readState(f, a.id).status).toBe('in-progress');
  await expect.poll(() => readState(f, a.id).history.some(event => event.to === 'in-progress')).toBe(true);

  // 输入：toast 撤销
  await f.page.locator(SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  // 预期 2：撤销后回 done
  await expect.poll(() => readState(f, a.id).status).toBe('done');
});

/** 场景：状态变更失败后重试。单号 REQ-20261021-001。 */
test('SC-REQ-FLOW-10 状态变更失败后重试', async t => {
  // 输入：一个已接受条目 REQ-20261001-001，已接受档开详情；注入一次性故障（状态 POST 返回
  // 503「状态操作暂不可用」）
  const a = item(1, { status: 'accepted' }), f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'accepted');
  await openItem(f, a.id);
  await f.environment.http.injectFault({ method: 'POST', path: `/api/item/${a.id}/status`, status: 503, body: { error: '状态操作暂不可用' }, once: true });
  // 输入：点「移入计划」（失败）
  await f.page.locator(drawerAct('planned')).click();
  // 预期 1：失败时 toast 可见、状态与 history 均不变（history 仍空）
  await expect(f.page.locator(SEL.toast)).toContainText('状态操作暂不可用');
  await expect.poll(() => readState(f, a.id).status).toBe('accepted');
  assert.equal(readState(f, a.id).history.length, 0);
  // 输入：再点一次重试
  await f.page.locator(drawerAct('planned')).click();
  // 预期 2：重试后落盘 planned
  await expect.poll(() => readState(f, a.id).status).toBe('planned');
});

/** 场景：完善中的条目禁止驳回。单号 REQ-20261021-001。 */
test('SC-REQ-FLOW-11 完善中的条目禁止驳回', async t => {
  // 输入：一个已接受条目 REQ-20261001-001；种子 runtime/refine/states.json 标记其完善状态为
  // refining（AI 完善进行中）
  const a = item(1, { status: 'accepted' });
  const f = await openReqBoard(t, boardData({ items: [a], seed(fs) {
    fs.mkdirSync(`${BOARD_ROOT}/runtime/refine`, { recursive: true });
    fs.writeFileSync(`${BOARD_ROOT}/runtime/refine/states.json`, JSON.stringify({ version: 1, items: { [a.id]: { state: 'refining', updatedAt: '2026-10-01T08:00:00Z' } } }));
  } }));
  // 输入：已接受档看列表行徽标
  await lane(f, 'accepted');
  // 预期 1：行显示「完善中」徽标
  await expect(row(f, a.id).locator(SEL.refineBadge)).toHaveText('完善中');
  // 输入：打开详情看点「驳回待接受」
  await openItem(f, a.id);
  // 预期 2：驳回按钮禁用（完善中不可驳回）但详情仍可查看
  await expect(f.page.locator(drawerAct('submitted'))).toBeDisabled();
});

