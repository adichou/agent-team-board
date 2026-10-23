// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard, BOARD_ROOT } from '../utils.mjs';
import { row, lane, openItem, readState } from './req-util.mjs';
import { boardData, item, seedHold } from '../baord-data.mjs';
const HELD = item(1, { status: 'in-progress', owner: 'codex' });
const CARD = `[data-hold-id="${HELD.id}"]`;
async function openHeldBoard(t, options = {}) {
  return openBoard(t, boardData({ items: [HELD], seed: fs => seedHold(fs, HELD.id), ...options }));
}
const holdRecord = f => JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/holds/holds.json`)).items[HELD.id];

/**
 * 编号：SC-REQ-HOLD-01
 * 场景：人工决策聚合卡与时间线。
 * 输入：两项未答的受阻条目。
 * 预期：问题与未答数量正确，复工禁用，时间线可展开收起。
 * 单号：REQ-20261021-001
 * 方法：holds.refreshHoldList/loadHoldTimeline、app.js renderHolds。
 */
test('SC-REQ-HOLD-01 人工决策聚合卡与时间线', { timeout: 30_000 }, async t => {
  const f = await openHeldBoard(t);
  const card = f.page.locator(CARD);
  await expect(card).toBeVisible();
  await expect(card).toContainText('未答 2/2');
  await expect(card.locator('[data-hold-resume]')).toBeDisabled();
  await card.locator('[data-hold-toggle]').click();
  await expect(card).toContainText('等待产品决策');
  await expect(card.locator('[data-hold-toggle]')).toHaveText('收起记录');
  await card.locator('[data-hold-toggle]').click();
  await expect(card.locator('[data-hold-toggle]')).toHaveText('查看进展记录');
});

/**
 * 编号：SC-REQ-HOLD-02
 * 场景：部分答复保存草稿与重开。
 * 输入：只回答 q1 并填写补充说明。
 * 预期：持久化归一答复、剩余一项，复工仍禁用，重开保留草稿。
 * 单号：REQ-20261021-001
 * 方法：holds.saveHoldAnswers/loadHoldDetail、holdStore.answer。
 */
test('SC-REQ-HOLD-02 部分答复保存草稿与重开', { timeout: 30_000 }, async t => {
  const f = await openHeldBoard(t);
  await f.page.locator(CARD).locator('[data-hold-answer]').click();
  await expect(f.page.locator('[data-hq="q1"]')).toBeVisible();
  await f.page.locator('[data-hq="q1"]').fill('  Bearer 令牌  ');
  await f.page.locator('[data-hq-note="q1"]').fill('  仅内部访问  ');
  await f.page.locator('#holdPanelSave').click();
  await expect(f.page.locator('#holdPanelMsg')).toContainText('尚缺 1 项');
  assert.equal(holdRecord(f).questions[0].answer, 'Bearer 令牌');
  assert.equal(holdRecord(f).questions[0].note, '仅内部访问');
  await expect(f.page.locator(CARD).locator('[data-hold-resume]')).toBeDisabled();
  await f.page.locator('#holdPanelCancel').click();
  await f.page.locator(CARD).locator('[data-hold-fold]').click();
  await expect(f.page.locator(CARD)).toContainText('接口采用哪种鉴权');
  await f.page.locator(CARD).locator('[data-hold-answer]').click();
  await expect(f.page.locator('[data-hq="q1"]')).toHaveValue('Bearer 令牌');
});

/**
 * 编号：SC-REQ-HOLD-03
 * 场景：答齐决策复工回计划。
 * 输入：两项全部作答，保存后点击复工。
 * 预期：卡片复工可用，条目回 planned、认领清空、决策留痕保留。
 * 单号：REQ-20261021-001
 * 方法：holds.saveHoldAnswers/resumeHoldItem、holdStore.resume。
 */
test('SC-REQ-HOLD-03 答齐决策复工回计划', { timeout: 30_000 }, async t => {
  const f = await openHeldBoard(t);
  await f.page.locator(CARD).locator('[data-hold-answer]').click();
  await f.page.locator('[data-hq="q1"]').fill('Bearer');
  await f.page.locator('[data-hq="q2"]').fill('兼容 v2');
  await f.page.locator('#holdPanelSave').click();
  await expect(f.page.locator('#holdPanelMsg')).toContainText('决策已齐备');
  await f.page.locator('#holdPanelCancel').click();
  await expect(f.page.locator(CARD).locator('[data-hold-resume]')).toBeEnabled();
  await f.page.locator(CARD).locator('[data-hold-resume]').click();
  await expect.poll(() => readState(f, HELD.id).status).toBe('planned');
  assert.equal(readState(f, HELD.id).owner, null);
  assert.equal(holdRecord(f).state, 'resumed');
  await expect(f.page.locator(CARD)).toHaveCount(0);
  assert.ok(f.environment.fs.exists(`${BOARD_ROOT}/runtime/holds/decisions/${HELD.id}.md`));
});

/**
 * 编号：SC-REQ-HOLD-04
 * 场景：空答复拒绝保存。
 * 输入：所有答复为空白。
 * 预期：面板提示至少答一项，不发保存请求，不改变决策记录。
 * 单号：REQ-20261021-001
 * 方法：holds.normalizeHoldAnswers/saveHoldAnswers。
 */
test('SC-REQ-HOLD-04 空答复拒绝保存', { timeout: 30_000 }, async t => {
  const f = await openHeldBoard(t);
  await f.page.locator(CARD).locator('[data-hold-answer]').click();
  await f.page.locator('[data-hq="q1"]').fill('   ');
  await f.page.locator('#holdPanelSave').click();
  await expect(f.page.locator('#holdPanelMsg')).toContainText('请至少填写一项');
  assert.equal(f.requests('POST', `/api/hold/${HELD.id}/answer`).length, 0);
  assert.equal(holdRecord(f).questions[0].answer, null);
});

/**
 * 编号：SC-REQ-HOLD-05
 * 场景：决策读取失败重试。
 * 输入：详情 GET 一次 503。
 * 预期：显示错误、隐藏表单，点击重试后恢复问题。
 * 单号：REQ-20261021-001
 * 方法：holds.loadHoldQuestions、app.js setHoldPanelView。
 */
test('SC-REQ-HOLD-05 决策读取失败重试', { timeout: 30_000 }, async t => {
  const f = await openHeldBoard(t);
  f.environment.http.injectFault({ method: 'GET', path: `/api/hold/${HELD.id}`, status: 503, body: { error: '决策读取故障' }, once: true });
  await f.page.locator(CARD).locator('[data-hold-answer]').click();
  await expect(f.page.locator('#holdPanelErrorText')).toContainText('决策读取故障');
  await expect(f.page.locator('#holdForm')).toBeHidden();
  await f.page.locator('#holdPanelRetry').click();
  await expect(f.page.locator('[data-hq="q1"]')).toBeVisible();
});

/**
 * 编号：SC-REQ-HOLD-06
 * 场景：决策保存失败保留输入。
 * 输入：答复保存一次 503 后重试。
 * 预期：失败保留输入，记录不变，重试后落盘。
 * 单号：REQ-20261021-001
 * 方法：holds.saveHoldAnswers。
 */
test('SC-REQ-HOLD-06 决策保存失败保留输入', { timeout: 30_000 }, async t => {
  const f = await openHeldBoard(t);
  f.environment.http.injectFault({ method: 'POST', path: `/api/hold/${HELD.id}/answer`, status: 503, body: { error: '决策保存故障' }, once: true });
  await f.page.locator(CARD).locator('[data-hold-answer]').click();
  await f.page.locator('[data-hq="q1"]').fill('保存草稿');
  await f.page.locator('#holdPanelSave').click();
  await expect(f.page.locator('#holdPanelMsg')).toContainText('决策保存故障');
  await expect(f.page.locator('[data-hq="q1"]')).toHaveValue('保存草稿');
  assert.equal(holdRecord(f).questions[0].answer, null);
  await f.page.locator('#holdPanelSave').click();
  await expect(f.page.locator('#holdPanelMsg')).toContainText('尚缺 1 项');
  assert.equal(holdRecord(f).questions[0].answer, '保存草稿');
});

/**
 * 编号：SC-REQ-HOLD-07
 * 场景：未答决策确认完成的取消与强制留痕。
 * 输入：受阻条目从详情确认完成，先取消再显式确认。
 * 预期：取消零状态写入，显式确认携带 force，条目完成且决策闭环。
 * 单号：REQ-20261021-001
 * 方法：holds.confirmDoneGuard、items.drawerAction、core.setStatus。
 */
test('SC-REQ-HOLD-07 未答决策确认完成的取消与强制留痕', { timeout: 30_000 }, async t => {
  const f = await openHeldBoard(t);
  await lane(f, 'developing');
  await openItem(f, HELD.id);
  await expect(f.page.locator('#drawer [data-act="planned"]')).toBeDisabled();
  await f.page.locator('#drawer [data-act="done"]').click();
  await expect(f.page.locator('.confirm-box')).toContainText('2 项决策未答');
  await f.page.locator('.confirm-box').getByRole('button', { name: '取消', exact: true }).click();
  assert.equal(f.requests('POST', `/api/item/${HELD.id}/status`).length, 0);
  await f.page.locator('#drawer [data-act="done"]').click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '仍要确认完成', exact: true }).click();
  await expect.poll(() => readState(f, HELD.id).status).toBe('done');
  assert.equal(JSON.parse(f.requests('POST', `/api/item/${HELD.id}/status`)[0].body).force, true);
  assert.equal(holdRecord(f).state, 'closed-done');
});

/**
 * 编号：SC-REQ-HOLD-08
 * 场景：决策聚合读取失败及重试。
 * 输入：初次 GET holds 返回 503。
 * 预期：需求列表仍可用，错误显示于聚合区，点击重试恢复卡片。
 * 单号：REQ-20261021-001
 * 方法：holds.refreshHoldList、app.js renderHolds。
 */
test('SC-REQ-HOLD-08 决策聚合读取失败及重试', { timeout: 30_000 }, async t => {
  const f = await openHeldBoard(t, { faults: [{ method: 'GET', path: '/api/holds', status: 503, body: { error: '聚合读取故障' }, once: true }] });
  await expect(f.page.locator('#holdArea')).toContainText('聚合读取故障');
  await f.page.locator('#holdArea [data-hold-retry]').click();
  await expect(f.page.locator(CARD)).toBeVisible();
});

