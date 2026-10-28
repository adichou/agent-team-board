// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { BOARD_ROOT, openReqBoard, readState } from '../lite-board.mjs';
import { row, lane, openItem, SEL, drawerAct, holdQuestion, holdQuestionNote } from './req-selectors.mjs';

import { boardData, item, seedHold } from '../lite-board.mjs';
const HELD = item(1, { status: 'in-progress', owner: 'codex' });
const CARD = `[data-hold-id="${HELD.id}"]`;
async function openHeldBoard(t, options = {}) {
  return openReqBoard(t, boardData({ items: [HELD], seed: fs => seedHold(fs, HELD.id), ...options }));
}
const holdRecord = f => JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/holds/holds.json`)).items[HELD.id];

/**
 * 编号：SC-REQ-HOLD-01
 * 场景：人工决策聚合卡与时间线。
 * 输入：
 * 【文件】条目 REQ-20261001-001：开发中、认领者 codex；种子 holds.json 记录其受阻——
 *   两个未答问题（q1 鉴权方式、q2 兼容性），declare 事件留痕「等待产品决策」。
 * 【界面】① 在需求页看聚合卡（未答数、复工按钮）；② 点「查看进展记录」展开时间线；③ 再收起。
 * 预期：卡显示「未答 2/2」；有未答时复工按钮禁用；时间线展开可见受阻原因、可收起。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-HOLD-01 人工决策聚合卡与时间线', { timeout: 30_000 }, async t => {
  const f = await openHeldBoard(t);
  const card = f.page.locator(CARD);
  await expect(card).toBeVisible();
  await expect(card).toContainText('未答 2/2');
  await expect(card.locator(SEL.holdResumeButton)).toBeDisabled();
  await card.locator(SEL.holdTimelineToggle).click();
  await expect(card).toContainText('等待产品决策');
  await expect(card.locator(SEL.holdTimelineToggle)).toHaveText('收起记录');
  await card.locator(SEL.holdTimelineToggle).click();
  await expect(card.locator(SEL.holdTimelineToggle)).toHaveText('查看进展记录');
});

/**
 * 编号：SC-REQ-HOLD-02
 * 场景：部分答复保存草稿与重开。
 * 输入：
 * 【文件】同 SC-REQ-HOLD-01 的受阻条目与两问种子。
 * 【界面】① 点聚合卡「作答」；② q1 答「  Bearer 令牌 」、补充说明「  仅内部访问  」（q2 留空）；
 *   ③ 点保存；④ 取消面板、展开卡片再重新点「作答」。
 * 预期：保存提示「尚缺 1 项」；holds.json 中 q1 答复/说明均去首尾空格落盘；复工仍禁用；
 *   重开面板 q1 保留已存草稿。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-HOLD-02 部分答复保存草稿与重开', { timeout: 30_000 }, async t => {
  const f = await openHeldBoard(t);
  await f.page.locator(CARD).locator(SEL.holdAnswerButton).click();
  await expect(f.page.locator(holdQuestion('q1'))).toBeVisible();
  await f.page.locator(holdQuestion('q1')).fill('  Bearer 令牌  ');
  await f.page.locator(holdQuestionNote('q1')).fill('  仅内部访问  ');
  await f.page.locator(SEL.holdPanelSave).click();
  await expect(f.page.locator(SEL.holdPanelMessage)).toContainText('尚缺 1 项');
  assert.equal(holdRecord(f).questions[0].answer, 'Bearer 令牌');
  assert.equal(holdRecord(f).questions[0].note, '仅内部访问');
  await expect(f.page.locator(CARD).locator(SEL.holdResumeButton)).toBeDisabled();
  await f.page.locator(SEL.holdPanelCancel).click();
  await f.page.locator(CARD).locator(SEL.holdFoldButton).click();
  await expect(f.page.locator(CARD)).toContainText('接口采用哪种鉴权');
  await f.page.locator(CARD).locator(SEL.holdAnswerButton).click();
  await expect(f.page.locator(holdQuestion('q1'))).toHaveValue('Bearer 令牌');
});

/**
 * 编号：SC-REQ-HOLD-03
 * 场景：答齐决策复工回计划。
 * 输入：
 * 【文件】同 SC-REQ-HOLD-01 的受阻条目与两问种子。
 * 【界面】① 点「作答」，q1 答 Bearer、q2 答兼容 v2，保存；② 取消面板；③ 点「复工」。
 * 预期：答齐后保存提示「决策已齐备」、复工按钮启用；复工后条目回 planned、认领清空；
 *   holds.json 状态转 resumed、聚合卡消失；决策留痕 decisions/<id>.md 生成。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-HOLD-03 答齐决策复工回计划', { timeout: 30_000 }, async t => {
  const f = await openHeldBoard(t);
  await f.page.locator(CARD).locator(SEL.holdAnswerButton).click();
  await f.page.locator(holdQuestion('q1')).fill('Bearer');
  await f.page.locator(holdQuestion('q2')).fill('兼容 v2');
  await f.page.locator(SEL.holdPanelSave).click();
  await expect(f.page.locator(SEL.holdPanelMessage)).toContainText('决策已齐备');
  await f.page.locator(SEL.holdPanelCancel).click();
  await expect(f.page.locator(CARD).locator(SEL.holdResumeButton)).toBeEnabled();
  await f.page.locator(CARD).locator(SEL.holdResumeButton).click();
  await expect.poll(() => readState(f, HELD.id).status).toBe('planned');
  assert.equal(readState(f, HELD.id).owner, null);
  assert.equal(holdRecord(f).state, 'resumed');
  await expect(f.page.locator(CARD)).toHaveCount(0);
  assert.ok(f.environment.fs.exists(`${BOARD_ROOT}/runtime/holds/decisions/${HELD.id}.md`));
});

/**
 * 编号：SC-REQ-HOLD-04
 * 场景：空答复拒绝保存。
 * 输入：
 * 【文件】同 SC-REQ-HOLD-01 的受阻条目与两问种子。
 * 【界面】① 点「作答」；② q1 只填空白字符；③ 点保存。
 * 预期：面板提示「请至少填写一项」；不发出保存 POST；决策记录保持未答。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-HOLD-04 空答复拒绝保存', { timeout: 30_000 }, async t => {
  const f = await openHeldBoard(t);
  await f.page.locator(CARD).locator(SEL.holdAnswerButton).click();
  await f.page.locator(holdQuestion('q1')).fill('   ');
  await f.page.locator(SEL.holdPanelSave).click();
  await expect(f.page.locator(SEL.holdPanelMessage)).toContainText('请至少填写一项');
  assert.equal(f.requests('POST', `/api/hold/${HELD.id}/answer`).length, 0);
  assert.equal(holdRecord(f).questions[0].answer, null);
});

/**
 * 编号：SC-REQ-HOLD-05
 * 场景：决策读取失败重试。
 * 输入：
 * 【文件】同 SC-REQ-HOLD-01 的受阻条目与两问种子。
 * 【界面】① 注入一次性故障（决策详情 GET 返回 503「决策读取故障」）；② 点「作答」打开面板
 *   （读取失败）；③ 点面板内重试。
 * 预期：失败时错误文案可见、问题表单隐藏；重试后问题列表恢复显示。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-HOLD-05 决策读取失败重试', { timeout: 30_000 }, async t => {
  const f = await openHeldBoard(t);
  await f.environment.http.injectFault({ method: 'GET', path: `/api/hold/${HELD.id}`, status: 503, body: { error: '决策读取故障' }, once: true });
  await f.page.locator(CARD).locator(SEL.holdAnswerButton).click();
  await expect(f.page.locator(SEL.holdPanelError)).toContainText('决策读取故障');
  await expect(f.page.locator(SEL.holdForm)).toBeHidden();
  await f.page.locator(SEL.holdPanelRetry).click();
  await expect(f.page.locator(holdQuestion('q1'))).toBeVisible();
});

/**
 * 编号：SC-REQ-HOLD-06
 * 场景：决策保存失败保留输入。
 * 输入：
 * 【文件】同 SC-REQ-HOLD-01 的受阻条目与两问种子。
 * 【界面】① 注入一次性故障（答复 POST 返回 503「决策保存故障」）；② 点「作答」，q1 填
 *   「保存草稿」后保存（失败）；③ 再次点保存重试。
 * 预期：失败时错误可见且输入框保留草稿、holds.json 不变；重试后 q1 答复落盘。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-HOLD-06 决策保存失败保留输入', { timeout: 30_000 }, async t => {
  const f = await openHeldBoard(t);
  await f.environment.http.injectFault({ method: 'POST', path: `/api/hold/${HELD.id}/answer`, status: 503, body: { error: '决策保存故障' }, once: true });
  await f.page.locator(CARD).locator(SEL.holdAnswerButton).click();
  await f.page.locator(holdQuestion('q1')).fill('保存草稿');
  await f.page.locator(SEL.holdPanelSave).click();
  await expect(f.page.locator(SEL.holdPanelMessage)).toContainText('决策保存故障');
  await expect(f.page.locator(holdQuestion('q1'))).toHaveValue('保存草稿');
  assert.equal(holdRecord(f).questions[0].answer, null);
  await f.page.locator(SEL.holdPanelSave).click();
  await expect(f.page.locator(SEL.holdPanelMessage)).toContainText('尚缺 1 项');
  assert.equal(holdRecord(f).questions[0].answer, '保存草稿');
});

/**
 * 编号：SC-REQ-HOLD-07
 * 场景：未答决策确认完成的取消与强制留痕。
 * 输入：
 * 【文件】同 SC-REQ-HOLD-01 的受阻条目（开发中、两问未答）。
 * 【界面】① 切「开发中」档打开条目详情；② 点「确认完成」→ 确认框显示「2 项决策未答」→
 *   点「取消」；③ 再点「确认完成」→ 点「仍要确认完成」（显式强制）。
 * 预期：取消路径零状态 POST；强制路径请求体携带 force:true、条目转 done、决策记录闭环
 *   （state=closed-done）。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-HOLD-07 未答决策确认完成的取消与强制留痕', { timeout: 30_000 }, async t => {
  const f = await openHeldBoard(t);
  await lane(f, 'developing');
  await openItem(f, HELD.id);
  await expect(f.page.locator(drawerAct('planned'))).toBeDisabled();
  await f.page.locator(drawerAct('done')).click();
  await expect(f.page.locator('.confirm-box')).toContainText('2 项决策未答');
  await f.page.locator('.confirm-box').getByRole('button', { name: '取消', exact: true }).click();
  assert.equal(f.requests('POST', `/api/item/${HELD.id}/status`).length, 0);
  await f.page.locator(drawerAct('done')).click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '仍要确认完成', exact: true }).click();
  await expect.poll(() => readState(f, HELD.id).status).toBe('done');
  assert.equal(JSON.parse(f.requests('POST', `/api/item/${HELD.id}/status`)[0].body).force, true);
  assert.equal(holdRecord(f).state, 'closed-done');
});

/**
 * 编号：SC-REQ-HOLD-08
 * 场景：决策聚合读取失败及重试。
 * 输入：
 * 【文件】同 SC-REQ-HOLD-01 的受阻条目与两问种子。
 * 【界面】① 打开页面时聚合 GET /api/holds 注入一次性 503（聚合读取故障）；② 点聚合区重试。
 * 预期：需求列表本身仍可用（错误只出现在聚合区）；重试后聚合卡恢复显示。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-HOLD-08 决策聚合读取失败及重试', { timeout: 30_000 }, async t => {
  const f = await openHeldBoard(t, { faults: [{ method: 'GET', path: '/api/holds', status: 503, body: { error: '聚合读取故障' }, once: true }] });
  await expect(f.page.locator(SEL.holdArea)).toContainText('聚合读取故障');
  await f.page.locator(SEL.holdAreaRetry).click();
  await expect(f.page.locator(CARD)).toBeVisible();
});

