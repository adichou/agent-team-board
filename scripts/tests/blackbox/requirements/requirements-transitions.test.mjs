// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { BOARD_ROOT, openReqBoard, readState } from '../lite-board.mjs';
import { row, lane, openItem, SEL, drawerAct } from './req-selectors.mjs';

import { boardData, item } from '../lite-board.mjs';

/**
 * 编号：SC-REQ-FLOW-01
 * 场景：卡片接受与撤销。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001。
 * 【界面】① 点卡片「接受」按钮（toast 提供撤销）；② 点 toast 内「撤销」。
 * 预期：接受后状态落盘 accepted 且不误开详情；撤销后回 submitted 且列表行恢复。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-FLOW-01 卡片接受与撤销', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await row(f, a.id).getByRole('button', { name: `接受 ${a.id}`, exact: true }).click();
  await expect(f.page.locator(SEL.toast)).toContainText('已接受');
  await expect.poll(() => readState(f, a.id).status).toBe('accepted');
  await expect(f.page.locator(SEL.drawerTitle)).toHaveCount(0);
  await f.page.locator(SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  await expect(row(f, a.id)).toBeVisible();
  await expect.poll(() => readState(f, a.id).status).toBe('submitted');
});

/**
 * 编号：SC-REQ-FLOW-02
 * 场景：详情接受。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001（带认领者 codex）。
 * 【界面】① 切待接受档打开详情；② 点详情操作「接受」；③ toast 撤销。
 * 预期：状态落盘 accepted 且 history 记录迁移；撤销后回 submitted。后续 FLOW-03~09
 *   同构：起点状态 → 详情操作 → 断言落盘与历史 → 撤销回起点。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-FLOW-02 详情接受', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'submitted', owner: 'codex' });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'submitted');
  await openItem(f, a.id);
  await f.page.locator(drawerAct('accepted')).click();
  await expect.poll(() => readState(f, a.id).status).toBe('accepted');
  await expect.poll(() => readState(f, a.id).history.some(event => event.to === 'accepted')).toBe(true);

  await f.page.locator(SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  await expect.poll(() => readState(f, a.id).status).toBe('submitted');
});

/**
 * 编号：SC-REQ-FLOW-03
 * 场景：移入计划及撤销。
 * 输入：
 * 【文件】一个已接受条目 REQ-20261001-001。
 * 【界面】已接受档开详情 → 点「移入计划」→ toast 撤销。
 * 预期：落盘 planned 且 history 记录；撤销后回 accepted。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-FLOW-03 移入计划及撤销', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'accepted', owner: 'codex' });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'accepted');
  await openItem(f, a.id);
  await f.page.locator(drawerAct('planned')).click();
  await expect.poll(() => readState(f, a.id).status).toBe('planned');
  await expect.poll(() => readState(f, a.id).history.some(event => event.to === 'planned')).toBe(true);

  await f.page.locator(SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  await expect.poll(() => readState(f, a.id).status).toBe('accepted');
});

/**
 * 编号：SC-REQ-FLOW-04
 * 场景：驳回接受及撤销。
 * 输入：
 * 【文件】一个已接受条目 REQ-20261001-001。
 * 【界面】已接受档开详情 → 点「驳回待接受」→ toast 撤销。
 * 预期：落盘 submitted 且 history 记录；撤销后回 accepted。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-FLOW-04 驳回接受及撤销', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'accepted', owner: 'codex' });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'accepted');
  await openItem(f, a.id);
  await f.page.locator(drawerAct('submitted')).click();
  await expect.poll(() => readState(f, a.id).status).toBe('submitted');
  await expect.poll(() => readState(f, a.id).history.some(event => event.to === 'submitted')).toBe(true);

  await f.page.locator(SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  await expect.poll(() => readState(f, a.id).status).toBe('accepted');
});

/**
 * 编号：SC-REQ-FLOW-05
 * 场景：移出计划及撤销。
 * 输入：
 * 【文件】一个已计划条目 REQ-20261001-001（无认领者）。
 * 【界面】已计划档开详情 → 点「接受」（移出计划）→ toast 撤销。
 * 预期：落盘 accepted 且 history 记录；撤销后回 planned。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-FLOW-05 移出计划及撤销', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'planned', owner: null });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'planned');
  await openItem(f, a.id);
  await f.page.locator(drawerAct('accepted')).click();
  await expect.poll(() => readState(f, a.id).status).toBe('accepted');
  await expect.poll(() => readState(f, a.id).history.some(event => event.to === 'accepted')).toBe(true);

  await f.page.locator(SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  await expect.poll(() => readState(f, a.id).status).toBe('planned');
});

/**
 * 编号：SC-REQ-FLOW-06
 * 场景：开发中退回已计划。
 * 输入：
 * 【文件】一个开发中条目 REQ-20261001-001（认领者 codex）。
 * 【界面】开发中档开详情 → 点「退回已计划」。
 * 预期：落盘 planned 且 history 记录；退回计划清空认领（owner=null）与上报标记
 *   （agentCompletedAt=null）；无撤销入口（退回不可撤销）。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-FLOW-06 开发中退回已计划', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'in-progress', owner: 'codex' });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'developing');
  await openItem(f, a.id);
  await f.page.locator(drawerAct('planned')).click();
  await expect.poll(() => readState(f, a.id).status).toBe('planned');
  await expect.poll(() => readState(f, a.id).history.some(event => event.to === 'planned')).toBe(true);

  await expect.poll(() => readState(f, a.id).owner).toBe(null);
  await expect.poll(() => readState(f, a.id).agentCompletedAt).toBe(null);
  await expect(f.page.locator(SEL.toastAction)).toHaveCount(0);
});

/**
 * 编号：SC-REQ-FLOW-07
 * 场景：待测试退回已计划。
 * 输入：
 * 【文件】一个待测试条目 REQ-20261001-001（in-progress + agentCompletedAt + lastReport
 *   覆盖率 85，即「已上报」形态）。
 * 【界面】待测试档开详情 → 点「退回已计划」。
 * 预期：落盘 planned 且 history 记录；认领与上报标记一并清空；无撤销入口。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-FLOW-07 待测试退回已计划', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'in-progress', owner: 'codex', agentCompletedAt: '2026-10-07T10:00:00.000Z', lastReport: { at: '2026-10-07T10:00:00.000Z', coverage: 85 } });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'confirming');
  await openItem(f, a.id);
  await f.page.locator(drawerAct('planned')).click();
  await expect.poll(() => readState(f, a.id).status).toBe('planned');
  await expect.poll(() => readState(f, a.id).history.some(event => event.to === 'planned')).toBe(true);

  await expect.poll(() => readState(f, a.id).owner).toBe(null);
  await expect.poll(() => readState(f, a.id).agentCompletedAt).toBe(null);
  await expect(f.page.locator(SEL.toastAction)).toHaveCount(0);
});

/**
 * 编号：SC-REQ-FLOW-08
 * 场景：待测试确认完成及撤销。
 * 输入：
 * 【文件】一个待测试条目 REQ-20261001-001（已上报形态，同 FLOW-07）。
 * 【界面】待测试档开详情 → 点「确认完成」→ toast 撤销。
 * 预期：落盘 done 且 history 记录；撤销后回 in-progress。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-FLOW-08 待测试确认完成及撤销', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'in-progress', owner: 'codex', agentCompletedAt: '2026-10-07T10:00:00.000Z', lastReport: { at: '2026-10-07T10:00:00.000Z', coverage: 85 } });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'confirming');
  await openItem(f, a.id);
  await f.page.locator(drawerAct('done')).click();
  await expect.poll(() => readState(f, a.id).status).toBe('done');
  await expect.poll(() => readState(f, a.id).history.some(event => event.to === 'done')).toBe(true);

  await f.page.locator(SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  await expect.poll(() => readState(f, a.id).status).toBe('in-progress');
});

/**
 * 编号：SC-REQ-FLOW-09
 * 场景：驳回完成及撤销。
 * 输入：
 * 【文件】一个已完成条目 REQ-20261001-001。
 * 【界面】已完成档开详情 → 点「驳回完成」（回开发中）→ toast 撤销。
 * 预期：落盘 in-progress 且 history 记录；撤销后回 done。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-FLOW-09 驳回完成及撤销', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'done', owner: 'codex' });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'done');
  await openItem(f, a.id);
  await f.page.locator(drawerAct('in-progress')).click();
  await expect.poll(() => readState(f, a.id).status).toBe('in-progress');
  await expect.poll(() => readState(f, a.id).history.some(event => event.to === 'in-progress')).toBe(true);

  await f.page.locator(SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  await expect.poll(() => readState(f, a.id).status).toBe('done');
});

/**
 * 编号：SC-REQ-FLOW-10
 * 场景：状态变更失败后重试。
 * 输入：
 * 【文件】一个已接受条目 REQ-20261001-001；注入一次性故障（状态 POST 返回 503
 *   「状态操作暂不可用」）。
 * 【界面】已接受档开详情 → 点「移入计划」（失败）→ 再点一次重试。
 * 预期：失败时 toast 可见、状态与 history 均不变（history 仍空）；重试后落盘 planned。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-FLOW-10 状态变更失败后重试', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'accepted' }), f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'accepted');
  await openItem(f, a.id);
  await f.environment.http.injectFault({ method: 'POST', path: `/api/item/${a.id}/status`, status: 503, body: { error: '状态操作暂不可用' }, once: true });
  await f.page.locator(drawerAct('planned')).click();
  await expect(f.page.locator(SEL.toast)).toContainText('状态操作暂不可用');
  await expect.poll(() => readState(f, a.id).status).toBe('accepted');
  assert.equal(readState(f, a.id).history.length, 0);
  await f.page.locator(drawerAct('planned')).click();
  await expect.poll(() => readState(f, a.id).status).toBe('planned');
});

/**
 * 编号：SC-REQ-FLOW-11
 * 场景：完善中的条目禁止驳回。
 * 输入：
 * 【文件】一个已接受条目 REQ-20261001-001；种子 runtime/refine/states.json 标记其
 *   完善状态为 refining（AI 完善进行中）。
 * 【界面】① 已接受档看列表行徽标；② 打开详情看点「驳回待接受」。
 * 预期：行显示「完善中」徽标；驳回按钮禁用（完善中不可驳回）但详情仍可查看。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-FLOW-11 完善中的条目禁止驳回', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'accepted' });
  const f = await openReqBoard(t, boardData({ items: [a], seed(fs) {
    fs.mkdirSync(`${BOARD_ROOT}/runtime/refine`, { recursive: true });
    fs.writeFileSync(`${BOARD_ROOT}/runtime/refine/states.json`, JSON.stringify({ version: 1, items: { [a.id]: { state: 'refining', updatedAt: '2026-10-01T08:00:00Z' } } }));
  } }));
  await lane(f, 'accepted');
  await expect(row(f, a.id).locator(SEL.refineBadge)).toHaveText('完善中');
  await openItem(f, a.id);
  await expect(f.page.locator(drawerAct('submitted'))).toBeDisabled();
});

