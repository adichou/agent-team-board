// 需求状态流转（Status Board「需求」模块）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：卡片接受与撤销、详情各档起点状态操作（接受/移入计划/
// 驳回待接受/移出计划/退回已计划/确认完成/驳回完成）的落盘与 history 记录、可撤销流转的
// toast 撤销、退回清空认领与上报标记且不可撤销、状态变更失败后重试、完善中条目禁止驳回、
// 确认完成释放认领锁与驳回清理残留锁（2026-11-02 承接顶层退役的 lock-lifecycle 页面等价面）、
// 移入计划档位按钮与指引文案（承接 plan-wording）、存量待对齐条目移出主流程（承接
// pending-alignment）。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_BOARD_ROOT, i_openReqBoard, i_readState } from '../../lib/lite-board.mjs';
import { i_row, i_lane, i_openItem, i_SEL, i_drawerAct } from '../../lib/req-selectors.mjs';

import { i_boardData, i_item } from '../../lib/lite-board.mjs';

/** 场景：卡片接受与撤销，「接受」按钮内联在单号行（信息区同排）。单号 REQ-20261021-001。 单号 REQ-20260906-017（来源 accept-ui.test.mjs）。 单号 REQ-20260906-014（来源 drawer-undo.test.mjs）。 单号 REQ-20260910-011（来源 no-confirm-undo-20260910-011.test.mjs）。 单号 REQ-20260906-020（来源 pending-accept-inline.test.mjs）。 */
test('SC-REQ-FLOW-01 卡片接受与撤销', async function test_SC_REQ_FLOW_01_卡片接受与撤销(t) {
  // 输入：一个待接受条目 REQ-20261001-001，点卡片「接受」按钮
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 预期 1：接受按钮内联在单号行（card-top 信息区同排，不在独立按钮区）
  const cidBox = await i_row(f, a.id).locator('.cid').boundingBox();
  const acceptBox = await i_row(f, a.id).locator('[data-accept-id]').boundingBox();
  assert.ok(Math.abs(cidBox.y - acceptBox.y) < 8, `接受按钮应与单号同排：y ${cidBox.y} vs ${acceptBox.y}`);
  await i_row(f, a.id).getByRole('button', { name: `接受 ${a.id}`, exact: true }).click();
  // 预期 2：接受后 toast 提供撤销，状态落盘 accepted 且不误开详情
  await expect(f.page.locator(i_SEL.toast), "接受后 toast 提供撤销，状态落盘 accepted 且不误开详情：f.page.locator(t_SEL.toast)").toContainText('已接受');
  await expect.poll(() => i_readState(f, a.id).status, { message: "接受后 toast 提供撤销，状态落盘 accepted 且不误开详情：() => t_readState(f, a.id).status" }).toBe('accepted');
  await expect(f.page.locator(i_SEL.drawerTitle), "接受后 toast 提供撤销，状态落盘 accepted 且不误开详情：f.page.locator(t_SEL.drawerTitle)").toHaveCount(0);
  // 输入：点 toast 内「撤销」
  await f.page.locator(i_SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  // 预期 3：撤销后回 submitted 且列表行恢复
  await expect(i_row(f, a.id), "撤销后回 submitted 且列表行恢复：t_row(f, a.id)").toBeVisible();
  await expect.poll(() => i_readState(f, a.id).status, { message: "撤销后回 submitted 且列表行恢复：() => t_readState(f, a.id).status" }).toBe('submitted');
});

// 后续 FLOW-03~09 同构：起点状态 → 详情操作 → 断言落盘与历史 → 撤销回起点。
/** 场景：详情接受。单号 REQ-20261021-001。
 * 单号 REQ-20260906-017（来源 accept-ui.test.mjs）。 */
test('SC-REQ-FLOW-02 详情接受', async function test_SC_REQ_FLOW_02_详情接受(t) {
  // 输入：一个待接受条目 REQ-20261001-001（带认领者 codex），切待接受档打开详情
  const a = i_item(1, { status: 'submitted', owner: 'codex' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_lane(f, 'submitted');
  await i_openItem(f, a.id);
  // 输入：点详情操作「接受」
  await f.page.locator(i_drawerAct('accepted')).click();
  // 预期 1：状态落盘 accepted 且 history 记录迁移
  await expect.poll(() => i_readState(f, a.id).status, { message: "状态落盘 accepted 且 history 记录迁移：() => t_readState(f, a.id).status" }).toBe('accepted');
  await expect.poll(() => i_readState(f, a.id).history.some(event => event.to === 'accepted'), { message: "状态落盘 accepted 且 history 记录迁移：() => t_readState(f, a.id).history.some(event => event.to === 'accepted')" }).toBe(true);

  // 输入：toast 撤销
  await f.page.locator(i_SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  // 预期 2：撤销后回 submitted
  await expect.poll(() => i_readState(f, a.id).status, { message: "撤销后回 submitted：() => t_readState(f, a.id).status" }).toBe('submitted');
});

/** 场景：移入计划及撤销。单号 REQ-20261021-001。 单号 REQ-20260910-011（来源 no-confirm-undo-20260910-011.test.mjs）。 单号 REQ-20260908-010（来源 planned-state.test.mjs）。 */
test('SC-REQ-FLOW-03 移入计划及撤销', async function test_SC_REQ_FLOW_03_移入计划及撤销(t) {
  // 输入：一个已接受条目 REQ-20261001-001，已接受档开详情
  const a = i_item(1, { status: 'accepted', owner: 'codex' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_lane(f, 'accepted');
  await i_openItem(f, a.id);
  // 输入：点「移入计划」
  await f.page.locator(i_drawerAct('planned')).click();
  // 预期 1：落盘 planned 且 history 记录
  await expect.poll(() => i_readState(f, a.id).status, { message: "落盘 planned 且 history 记录：() => t_readState(f, a.id).status" }).toBe('planned');
  await expect.poll(() => i_readState(f, a.id).history.some(event => event.to === 'planned'), { message: "落盘 planned 且 history 记录：() => t_readState(f, a.id).history.some(event => event.to === 'planned')" }).toBe(true);

  // 输入：toast 撤销
  await f.page.locator(i_SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  // 预期 2：撤销后回 accepted
  await expect.poll(() => i_readState(f, a.id).status, { message: "撤销后回 accepted：() => t_readState(f, a.id).status" }).toBe('accepted');
});

/** 场景：驳回接受及撤销。单号 REQ-20261021-001。 单号 REQ-20260907-011（来源 rename-reject.test.mjs）。 */
test('SC-REQ-FLOW-04 驳回接受及撤销', async function test_SC_REQ_FLOW_04_驳回接受及撤销(t) {
  // 输入：一个已接受条目 REQ-20261001-001，已接受档开详情
  const a = i_item(1, { status: 'accepted', owner: 'codex' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_lane(f, 'accepted');
  await i_openItem(f, a.id);
  // 输入：点「驳回待接受」
  await f.page.locator(i_drawerAct('submitted')).click();
  // 预期 1：落盘 submitted 且 history 记录
  await expect.poll(() => i_readState(f, a.id).status, { message: "落盘 submitted 且 history 记录：() => t_readState(f, a.id).status" }).toBe('submitted');
  await expect.poll(() => i_readState(f, a.id).history.some(event => event.to === 'submitted'), { message: "落盘 submitted 且 history 记录：() => t_readState(f, a.id).history.some(event => event.to === 'submitted')" }).toBe(true);

  // 输入：toast 撤销
  await f.page.locator(i_SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  // 预期 2：撤销后回 accepted
  await expect.poll(() => i_readState(f, a.id).status, { message: "撤销后回 accepted：() => t_readState(f, a.id).status" }).toBe('accepted');
});

/** 场景：移出计划及撤销。单号 REQ-20261021-001。 单号 REQ-20260910-011（来源 no-confirm-undo-20260910-011.test.mjs）。 单号 REQ-20260908-010（来源 planned-state.test.mjs）。 */
test('SC-REQ-FLOW-05 移出计划及撤销', async function test_SC_REQ_FLOW_05_移出计划及撤销(t) {
  // 输入：一个已计划条目 REQ-20261001-001（无认领者），已计划档开详情
  const a = i_item(1, { status: 'planned', owner: null });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_lane(f, 'planned');
  await i_openItem(f, a.id);
  // 输入：点「接受」（移出计划）
  await f.page.locator(i_drawerAct('accepted')).click();
  // 预期 1：落盘 accepted 且 history 记录
  await expect.poll(() => i_readState(f, a.id).status, { message: "落盘 accepted 且 history 记录：() => t_readState(f, a.id).status" }).toBe('accepted');
  await expect.poll(() => i_readState(f, a.id).history.some(event => event.to === 'accepted'), { message: "落盘 accepted 且 history 记录：() => t_readState(f, a.id).history.some(event => event.to === 'accepted')" }).toBe(true);

  // 输入：toast 撤销
  await f.page.locator(i_SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  // 预期 2：撤销后回 planned
  await expect.poll(() => i_readState(f, a.id).status, { message: "撤销后回 planned：() => t_readState(f, a.id).status" }).toBe('planned');
});

/** 场景：开发中退回已计划。单号 REQ-20261021-001。 单号 REQ-20260927-003（来源 req-20260927-003.test.mjs）。 */
test('SC-REQ-FLOW-06 开发中退回已计划', async function test_SC_REQ_FLOW_06_开发中退回已计划(t) {
  // 输入：一个开发中条目 REQ-20261001-001（认领者 codex），开发中档开详情
  const a = i_item(1, { status: 'in-progress', owner: 'codex' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  // 输入：点「退回已计划」
  await f.page.locator(i_drawerAct('planned')).click();
  // 预期 1：落盘 planned 且 history 记录
  await expect.poll(() => i_readState(f, a.id).status, { message: "落盘 planned 且 history 记录：() => t_readState(f, a.id).status" }).toBe('planned');
  await expect.poll(() => i_readState(f, a.id).history.some(event => event.to === 'planned'), { message: "落盘 planned 且 history 记录：() => t_readState(f, a.id).history.some(event => event.to === 'planned')" }).toBe(true);

  // 预期 2：退回计划清空认领（owner=null）与上报标记（agentCompletedAt=null）
  await expect.poll(() => i_readState(f, a.id).owner, { message: "退回计划清空认领（owner=null）与上报标记（agentCompletedAt=null）：() => t_readState(f, a.id).owner" }).toBe(null);
  await expect.poll(() => i_readState(f, a.id).agentCompletedAt, { message: "退回计划清空认领（owner=null）与上报标记（agentCompletedAt=null）：() => t_readState(f, a.id).agentCompletedAt" }).toBe(null);
  // 预期 3：无撤销入口（退回不可撤销）
  await expect(f.page.locator(i_SEL.toastAction), "无撤销入口（退回不可撤销）：f.page.locator(t_SEL.toastAction)").toHaveCount(0);
});

/** 场景：待测试退回已计划。单号 REQ-20261021-001。 单号 REQ-20260906-013（来源 confirm-lane.test.mjs）。 单号 REQ-20260927-003（来源 req-20260927-003.test.mjs）。 */
test('SC-REQ-FLOW-07 待测试退回已计划', async function test_SC_REQ_FLOW_07_待测试退回已计划(t) {
  // 输入：一个待测试条目 REQ-20261001-001（in-progress + agentCompletedAt + lastReport 覆盖率
  // 85，即「已上报」形态），待测试档开详情
  const a = i_item(1, { status: 'in-progress', owner: 'codex', agentCompletedAt: '2026-10-07T10:00:00.000Z', lastReport: { at: '2026-10-07T10:00:00.000Z', coverage: 85 } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_lane(f, 'confirming');
  await i_openItem(f, a.id);
  // 输入：点「退回已计划」
  await f.page.locator(i_drawerAct('planned')).click();
  // 预期 1：落盘 planned 且 history 记录
  await expect.poll(() => i_readState(f, a.id).status, { message: "落盘 planned 且 history 记录：() => t_readState(f, a.id).status" }).toBe('planned');
  await expect.poll(() => i_readState(f, a.id).history.some(event => event.to === 'planned'), { message: "落盘 planned 且 history 记录：() => t_readState(f, a.id).history.some(event => event.to === 'planned')" }).toBe(true);

  // 预期 2：认领与上报标记一并清空
  await expect.poll(() => i_readState(f, a.id).owner, { message: "认领与上报标记一并清空：() => t_readState(f, a.id).owner" }).toBe(null);
  await expect.poll(() => i_readState(f, a.id).agentCompletedAt, { message: "认领与上报标记一并清空：() => t_readState(f, a.id).agentCompletedAt" }).toBe(null);
  // 预期 3：无撤销入口
  await expect(f.page.locator(i_SEL.toastAction), "无撤销入口：f.page.locator(t_SEL.toastAction)").toHaveCount(0);
});

/** 场景：待测试确认完成及撤销。单号 REQ-20261021-001。 单号 BUG-20260918-002（来源 bug-20260918-002.test.mjs）。 单号 REQ-20260906-014（来源 drawer-undo.test.mjs）。 */
test('SC-REQ-FLOW-08 待测试确认完成及撤销', async function test_SC_REQ_FLOW_08_待测试确认完成及撤销(t) {
  // 输入：一个待测试条目 REQ-20261001-001（已上报形态，同 FLOW-07），待测试档开详情
  const a = i_item(1, { status: 'in-progress', owner: 'codex', agentCompletedAt: '2026-10-07T10:00:00.000Z', lastReport: { at: '2026-10-07T10:00:00.000Z', coverage: 85 } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_lane(f, 'confirming');
  await i_openItem(f, a.id);
  // 输入：点「确认完成」
  await f.page.locator(i_drawerAct('done')).click();
  // 预期 1：落盘 done 且 history 记录
  await expect.poll(() => i_readState(f, a.id).status, { message: "落盘 done 且 history 记录：() => t_readState(f, a.id).status" }).toBe('done');
  await expect.poll(() => i_readState(f, a.id).history.some(event => event.to === 'done'), { message: "落盘 done 且 history 记录：() => t_readState(f, a.id).history.some(event => event.to === 'done')" }).toBe(true);

  // 输入：toast 撤销
  await f.page.locator(i_SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  // 预期 2：撤销后回 in-progress
  await expect.poll(() => i_readState(f, a.id).status, { message: "撤销后回 in-progress：() => t_readState(f, a.id).status" }).toBe('in-progress');
});

/** 场景：驳回完成及撤销。单号 REQ-20261021-001。 单号 REQ-20260906-014（来源 drawer-undo.test.mjs）。 */
test('SC-REQ-FLOW-09 驳回完成及撤销', async function test_SC_REQ_FLOW_09_驳回完成及撤销(t) {
  // 输入：一个已完成条目 REQ-20261001-001，已完成档开详情
  const a = i_item(1, { status: 'done', owner: 'codex' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_lane(f, 'done');
  await i_openItem(f, a.id);
  // 输入：点「驳回完成」（回开发中）
  await f.page.locator(i_drawerAct('in-progress')).click();
  // 预期 1：落盘 in-progress 且 history 记录
  await expect.poll(() => i_readState(f, a.id).status, { message: "落盘 in-progress 且 history 记录：() => t_readState(f, a.id).status" }).toBe('in-progress');
  await expect.poll(() => i_readState(f, a.id).history.some(event => event.to === 'in-progress'), { message: "落盘 in-progress 且 history 记录：() => t_readState(f, a.id).history.some(event => event.to === 'in-progress')" }).toBe(true);

  // 输入：toast 撤销
  await f.page.locator(i_SEL.toast).getByRole('button', { name: '撤销', exact: true }).click();
  // 预期 2：撤销后回 done
  await expect.poll(() => i_readState(f, a.id).status, { message: "撤销后回 done：() => t_readState(f, a.id).status" }).toBe('done');
});

/** 场景：状态变更失败后重试。单号 REQ-20261021-001。 */
test('SC-REQ-FLOW-10 状态变更失败后重试', async function test_SC_REQ_FLOW_10_状态变更失败后重试(t) {
  // 输入：一个已接受条目 REQ-20261001-001，已接受档开详情；注入一次性故障（状态 POST 返回
  // 503「状态操作暂不可用」）
  const a = i_item(1, { status: 'accepted' }), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_lane(f, 'accepted');
  await i_openItem(f, a.id);
  await f.environment.http.injectFault({ method: 'POST', path: `/api/item/${a.id}/status`, status: 503, body: { error: '状态操作暂不可用' }, once: true });
  // 输入：点「移入计划」（失败）
  await f.page.locator(i_drawerAct('planned')).click();
  // 预期 1：失败时 toast 可见、状态与 history 均不变（history 仍空）
  await expect(f.page.locator(i_SEL.toast), "失败时 toast 可见、状态与 history 均不变（history 仍空）：f.page.locator(t_SEL.toast)").toContainText('状态操作暂不可用');
  await expect.poll(() => i_readState(f, a.id).status, { message: "失败时 toast 可见、状态与 history 均不变（history 仍空）：() => t_readState(f, a.id).status" }).toBe('accepted');
  assert.equal(i_readState(f, a.id).history.length, 0, '状态变更失败后重试');
  // 输入：再点一次重试
  await f.page.locator(i_drawerAct('planned')).click();
  // 预期 2：重试后落盘 planned
  await expect.poll(() => i_readState(f, a.id).status, { message: "重试后落盘 planned：() => t_readState(f, a.id).status" }).toBe('planned');
});

/** 场景：完善中的条目禁止驳回。单号 REQ-20261021-001。 */
test('SC-REQ-FLOW-11 完善中的条目禁止驳回', async function test_SC_REQ_FLOW_11_完善中的条目禁止驳回(t) {
  // 输入：一个已接受条目 REQ-20261001-001；种子 runtime/refine/states.json 标记其完善状态为
  // refining（AI 完善进行中）
  const a = i_item(1, { status: 'accepted' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/refine`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/refine/states.json`, JSON.stringify({ version: 1, items: { [a.id]: { state: 'refining', updatedAt: '2026-10-01T08:00:00Z' } } }));
  } }));
  // 输入：已接受档看列表行徽标
  await i_lane(f, 'accepted');
  // 预期 1：行显示「完善中」徽标
  await expect(i_row(f, a.id).locator(i_SEL.refineBadge), "行显示「完善中」徽标：t_row(f, a.id).locator(t_SEL.refineBadge)").toHaveText('完善中');
  // 输入：打开详情看点「驳回待接受」
  await i_openItem(f, a.id);
  // 预期 2：驳回按钮禁用（完善中不可驳回）但详情仍可查看
  await expect(f.page.locator(i_drawerAct('submitted')), "驳回按钮禁用（完善中不可驳回）但详情仍可查看：f.page.locator(t_drawerAct('submitted'))").toBeDisabled();
});

/**
 * 场景：真实状态文件写入失败不追加状态或历史，解除故障后可在页面重试。
 * 输入：【文件】待接受条目；【故障】仅该条目runtime/status写入注入EIO；【界面】点击接受，解除后再接受并重读两次。
 * 预期：失败来自后端500且原状态文件逐字不变；重试只有一条接受历史，读取不改文件、不产生Git提交。
 * 单号：REQ-20261031-004；来源plan-failure.mjs#writeFailureKeepsSubmitted、retryAfterFaultCleared。
 */
test('SC-REQ-FLOW-12 状态文件EIO与解除后重试', async function test_SC_REQ_FLOW_12_状态文件EIO与解除后重试(t) {
  // 输入：【文件】待接受条目；【故障】仅该条目runtime/status写入注入EIO；【界面】点击接受，解除后再接受并重读两次。
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const file = `${i_BOARD_ROOT}/runtime/status/${a.id}.json`, before = f.environment.fs.readTextFile(file);
  const remove = liteFs.t_inject({ op: 'writeFileSync', matches: path => path.includes('/runtime/status/') && path.includes(a.id), code: 'EIO' });
  try {
    await i_row(f, a.id).getByRole('button', { name: `接受 ${a.id}`, exact: true }).click();
    await expect(f.page.locator(i_SEL.toast), "SC-REQ-FLOW-12 状态文件EIO与解除后重试：f.page.locator(t_SEL.toast)").toContainText('失败 1 条');
    assert.equal(f.requests('POST', `/api/item/${a.id}/status`)[0].serverResponse.status, 500, '真实文件写故障应返回500');
    assert.match(f.requests('POST', `/api/item/${a.id}/status`)[0].serverResponse.json.error, /EIO|写入失败/, '后端错误应保留真实文件故障原因');
    assert.equal(f.environment.fs.readTextFile(file), before, '写失败不能留下状态或历史改动');
  } finally { remove(); }
  await i_row(f, a.id).getByRole('button', { name: `接受 ${a.id}`, exact: true }).click();
  await expect.poll(() => i_readState(f, a.id).status, { message: "SC-REQ-FLOW-12 状态文件EIO与解除后重试：() => t_readState(f, a.id).status" }).toBe('accepted');
  assert.equal(i_readState(f, a.id).history.length, 1, '失败不记历史，只有成功接受一条');
  const saved = f.environment.fs.readTextFile(file);
  for (let read = 0; read < 2; read++) {
    await f.page.reload(); await i_lane(f, 'accepted');
    await expect(i_row(f, a.id), "SC-REQ-FLOW-12 状态文件EIO与解除后重试：t_row(f, a.id)").toBeVisible();
    assert.equal(f.environment.fs.readTextFile(file), saved, '重读不能改写状态或时间');
  }
  assert.equal(f.requests('POST', `/api/item/${a.id}/status`).length, 2, '失败和显式重试各一次');
  assert.equal(f.environment.git.i_log().length, 0, '状态流转不得产生Git提交');
});

/**
 * 场景：待接受条目不能直接计划，计划后没有重复计划入口。
 * 输入：【文件】待接受条目；【界面】详情先查看资格，再接受并计划，连续重开两次。
 * 预期：接受前和计划后均无计划控件；只有接受/计划两次写入，历史、owner及更新时间在重读后保持。
 * 单号：REQ-20261031-004；来源plan-requirement.mjs#planGuardRejectsUnacceptedItem、planAcceptedRequirement重复请求的页面资格改写。
 */
test('SC-REQ-FLOW-13 计划入口前置条件与重复保护', async function test_SC_REQ_FLOW_13_计划入口前置条件与重复保护(t) {
  // 输入：【文件】待接受条目；【界面】详情先查看资格，再接受并计划，连续重开两次。
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_openItem(f, a.id);
  await expect(f.page.locator(i_drawerAct('planned')), "SC-REQ-FLOW-13 计划入口前置条件与重复保护：f.page.locator(t_drawerAct('planned'))").toHaveCount(0);
  assert.equal(f.requests('POST', `/api/item/${a.id}/status`).length, 0, '未接受条目不能直接计划');
  await f.page.locator(i_drawerAct('accepted')).click();
  await expect.poll(() => i_readState(f, a.id).status, { message: "SC-REQ-FLOW-13 计划入口前置条件与重复保护：() => t_readState(f, a.id).status" }).toBe('accepted');
  await f.page.locator(i_drawerAct('planned')).click();
  await expect.poll(() => i_readState(f, a.id).status, { message: "SC-REQ-FLOW-13 计划入口前置条件与重复保护：() => t_readState(f, a.id).status" }).toBe('planned');
  const planned = i_readState(f, a.id);
  assert.equal(planned.owner, null, '移入计划不能自动认领');
  for (let read = 0; read < 2; read++) {
    await f.page.reload(); await i_lane(f, 'planned'); await i_openItem(f, a.id);
    await expect(f.page.locator(i_drawerAct('planned')), "SC-REQ-FLOW-13 计划入口前置条件与重复保护：f.page.locator(t_drawerAct('planned'))").toHaveCount(0);
    assert.deepEqual(i_readState(f, a.id), planned, '重复查看不能追加历史或刷新更新时间');
  }
  assert.equal(f.requests('POST', `/api/item/${a.id}/status`).length, 2, '只执行接受和计划两次操作');
});

/** 场景：确认完成即释放认领锁——待测试条目带认领锁时页面确认完成，落盘 done 且锁文件移除。
 * 单号 BUG-20260903-002（来源 lock-lifecycle.test.mjs#L2）。 */
test('SC-REQ-FLOW-14 确认完成释放认领锁', async function test_SC_REQ_FLOW_14_确认完成释放认领锁(t) {
  // 输入：一个待测试条目，种子认领锁 runtime/.locks/<id>.lock
  const a = i_item(1, { status: 'in-progress', owner: 'codex', agentCompletedAt: '2026-10-07T10:00:00.000Z', lastReport: { at: '2026-10-07T10:00:00.000Z', coverage: 85 } });
  const lockFile = `${i_BOARD_ROOT}/runtime/.locks/${a.id}.lock`;
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/.locks`, { recursive: true });
    fs.writeFileSync(lockFile, JSON.stringify({ owner: 'codex', at: '2026-10-07T09:00:00.000Z' }));
  } }));
  await i_lane(f, 'confirming');
  await i_openItem(f, a.id);
  // 输入：点「确认完成」
  await f.page.locator(i_drawerAct('done')).click();
  // 预期 1：落盘 done
  await expect.poll(() => i_readState(f, a.id).status, { message: "落盘 done：() => t_readState(f, a.id).status" }).toBe('done');
  // 预期 2：认领锁文件随确认完成释放
  await expect.poll(() => f.environment.fs.exists(lockFile), { message: "认领锁文件随确认完成释放：() => f.environment.fs.exists(lockFile)" }).toBe(false);
  // 预期 3：确认完成不产生管理提交（Git 工作区零新提交）
  assert.equal(f.environment.git.i_log().length, 0, '确认完成不得产生管理提交');
});

/** 场景：驳回完成清理残留锁——已完成条目带旧版本残留锁时页面驳回，落盘 in-progress 且锁清理。
 * 单号 BUG-20260903-002（来源 lock-lifecycle.test.mjs#L3）。 */
test('SC-REQ-FLOW-15 驳回清理残留锁', async function test_SC_REQ_FLOW_15_驳回清理残留锁(t) {
  // 输入：一个已完成条目，种子残留认领锁
  const a = i_item(1, { status: 'done', owner: 'codex' });
  const lockFile = `${i_BOARD_ROOT}/runtime/.locks/${a.id}.lock`;
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/.locks`, { recursive: true });
    fs.writeFileSync(lockFile, JSON.stringify({ owner: 'codex', at: '2026-11-01T00:00:00.000Z' }));
  } }));
  await i_lane(f, 'done');
  await i_openItem(f, a.id);
  // 输入：点「驳回完成」（回开发中）
  await f.page.locator(i_drawerAct('in-progress')).click();
  // 预期 1：落盘 in-progress
  await expect.poll(() => i_readState(f, a.id).status, { message: "落盘 in-progress：() => t_readState(f, a.id).status" }).toBe('in-progress');
  // 预期 2：残留锁文件被清理
  await expect.poll(() => f.environment.fs.exists(lockFile), { message: "残留锁文件被清理：() => f.environment.fs.exists(lockFile)" }).toBe(false);
});

/** 场景：移入计划档位按钮与指引文案契约——accepted 行档位悬停提示与详情按钮统一「移入计划」
 * 措辞（data-act=planned、data-label=移入计划），planned 档详情为「移出计划」，页面无旧文案
 * 「改为已计划」。 单号 BUG-20260908-006（来源 plan-wording.test.mjs#W1、W3）。 */
test('SC-REQ-FLOW-16 移入计划档位按钮与指引文案', async function test_SC_REQ_FLOW_16_移入计划档位按钮与指引文案(t) {
  // 输入：一个已接受 + 一个已计划条目
  const a = i_item(1, { status: 'accepted' }), b = i_item(2, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a, b] }));
  // 预期 1：accepted 行档位悬停提示指引「移入计划」（LANE_HINT 单一事实源透出在行 title 上）
  await i_lane(f, 'accepted');
  await expect(i_row(f, a.id), "accepted 行档位悬停提示指引「移入计划」（LANE_HINT 单一事实源透出在行 title 上）：t_row(f, a.id)").toHaveAttribute('title', /排入开发计划/);
  // 输入：打开 accepted 详情
  await i_openItem(f, a.id);
  // 预期 2：操作按钮为「移入计划」契约（data-act=planned + data-label=移入计划），无旧文案
  const moveBtn = f.page.locator(i_drawerAct('planned'));
  await expect(moveBtn, "操作按钮为「移入计划」契约（data-act=planned + data-label=移入计划），无旧文案：moveBtn").toHaveText(/移入计划/);
  assert.equal(await moveBtn.getAttribute('data-label'), '移入计划', '按钮应保留 data-label=移入计划 契约');
  assert.equal(await f.page.getByText('改为已计划').count(), 0, '页面不应再出现旧文案「改为已计划」');
  // 输入：切已计划档打开 planned 详情
  await i_lane(f, 'planned');
  await i_openItem(f, b.id);
  // 预期 3：planned 档「移出计划」文案不受影响（data-act=accepted）
  await expect(f.page.locator(i_drawerAct('accepted')), "planned 档「移出计划」文案不受影响（data-act=accepted）：f.page.locator(t_drawerAct('accepted'))").toHaveText(/移出计划/);
});

/** 场景：存量 pending-alignment 条目移出主流程——六档列表均不渲染、无「对齐」按钮，新条目
 * 正常呈现作对照。 单号 REQ-20260903-001（来源 pending-alignment.test.mjs#R1、R5）。 */
test('SC-REQ-FLOW-17 存量待对齐条目移出主流程', async function test_SC_REQ_FLOW_17_存量待对齐条目移出主流程(t) {
  // 输入：一个 pending-alignment 存量条目（历史数据直写形态）+ 一个待接受条目作对照
  const legacy = i_item(1, { status: 'pending-alignment', owner: 'legacy-session' });
  const fresh = i_item(2);
  const f = await i_openReqBoard(t, i_boardData({ items: [legacy, fresh] }));
  // 预期 1：六档均不渲染存量待对齐条目（主流程无进入边、无该档）
  for (const l of ['submitted', 'accepted', 'planned', 'developing', 'confirming', 'done']) {
    await i_lane(f, l);
    await expect(i_row(f, legacy.id), "六档均不渲染存量待对齐条目（主流程无进入边、无该档）：t_row(f, legacy.id)").toHaveCount(0);
  }
  // 预期 2：对照条目在待接受档正常可见，页面无「对齐」按钮
  await i_lane(f, 'submitted');
  await expect(i_row(f, fresh.id), "对照条目在待接受档正常可见，页面无「对齐」按钮：t_row(f, fresh.id)").toBeVisible();
  assert.equal(await f.page.getByRole('button', { name: /对齐/ }).count(), 0, '不应再有「对齐」按钮');
});

