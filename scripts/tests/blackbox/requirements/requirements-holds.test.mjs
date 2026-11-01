// 需求页人工决策 hold（Status Board「需求」模块）浏览器功能用例：真实页面与生产前后端，环境
// 边界使用 litenvi-node（lite 链）。覆盖面：受阻聚合卡与进展时间线（倒序/未知事件兜底/重开稳定）、
// 部分答复存草稿与重开回显、答齐决策复工回计划、空答复拒绝保存、决策读取/保存失败重试与保留
// 输入、未答决策确认完成的取消与 force 强制闭环、聚合读取失败及重试。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { BOARD_ROOT, openReqBoard, readState } from '../lite-board.mjs';
import { row, lane, openItem, SEL, drawerAct, holdQuestion, holdQuestionNote } from './req-selectors.mjs';

import { boardData, item, seedHold } from '../lite-board.mjs';
// 共享受阻条目（SC-REQ-HOLD 系列用例共用种子，完整口径见 SC-REQ-HOLD-01 的输入注释）
const HELD = item(1, { status: 'in-progress', owner: 'codex' });
const CARD = `[data-hold-id="${HELD.id}"]`;
async function openHeldBoard(t, options = {}) {
  return openReqBoard(t, boardData({ items: [HELD], seed: fs => seedHold(fs, HELD.id), ...options }));
}
const holdRecord = f => JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/holds/holds.json`)).items[HELD.id];

/** 场景：受阻条目聚合卡显示未答数并禁用复工，时间线可展开查看受阻原因再收起。单号 REQ-20261021-001。
 * 单号 REQ-20260911-007（来源 hold-20260911-007.test.mjs）。单号 REQ-20261021-003（来源 subcutaneous-data-req-20261021-003.test.mjs）。 */
test('SC-REQ-HOLD-01 人工决策聚合卡与时间线', async t => {
  // 输入：条目 REQ-20261001-001 开发中、认领者 codex；种子 holds.json 记录其受阻——
  // 两个未答问题（q1 鉴权方式、q2 兼容性），declare 事件留痕「等待产品决策」
  const f = await openHeldBoard(t);
  assert.equal(holdRecord(f).state, 'holding', '受阻记录应来自扩展播种');
  // 输入：① 在需求页看聚合卡（未答数、复工按钮）
  const card = f.page.locator(CARD);
  // 预期 1：卡显示「未答 2/2」，有未答时复工按钮禁用
  await expect(card).toBeVisible();
  await expect(card).toContainText('未答 2/2');
  await expect(card.locator(SEL.holdResumeButton)).toBeDisabled();
  // 输入：② 点「查看进展记录」展开时间线
  await card.locator(SEL.holdTimelineToggle).click();
  // 预期 2：时间线展开可见受阻原因「等待产品决策」，按钮变「收起记录」
  await expect(card).toContainText('等待产品决策');
  await expect(card.locator(SEL.holdTimelineToggle)).toHaveText('收起记录');
  // 输入：③ 再收起
  await card.locator(SEL.holdTimelineToggle).click();
  // 预期 3：时间线可收起，按钮恢复「查看进展记录」
  await expect(card.locator(SEL.holdTimelineToggle)).toHaveText('查看进展记录');
});

/** 场景：部分答复存为草稿（答复与说明去空格落盘、复工仍禁用），重开面板回显已存草稿并直达首个未答、进度常驻。单号 REQ-20261021-001。 单号 REQ-20260919-002（来源 req-20260919-002.test.mjs）。 */
test('SC-REQ-HOLD-02 部分答复保存草稿与重开', async t => {
  // 输入：同 SC-REQ-HOLD-01 的受阻条目与两问种子
  const f = await openHeldBoard(t);
  // 输入：① 点聚合卡「作答」
  await f.page.locator(CARD).locator(SEL.holdAnswerButton).click();
  // 预期 1：作答面板打开（q1 问题可见）
  await expect(f.page.locator(holdQuestion('q1'))).toBeVisible();
  // 输入：② q1 答「  Bearer 令牌 」、补充说明「  仅内部访问  」（q2 留空）；③ 点保存
  await f.page.locator(holdQuestion('q1')).fill('  Bearer 令牌  ');
  await f.page.locator(holdQuestionNote('q1')).fill('  仅内部访问  ');
  await f.page.locator(SEL.holdPanelSave).click();
  // 预期 2：保存提示「尚缺 1 项」，holds.json 中 q1 答复/说明均去首尾空格落盘
  await expect(f.page.locator(SEL.holdPanelMessage)).toContainText('尚缺 1 项');
  assert.equal(holdRecord(f).questions[0].answer, 'Bearer 令牌');
  assert.equal(holdRecord(f).questions[0].note, '仅内部访问');
  // 预期 3：仍有未答，复工按钮保持禁用
  await expect(f.page.locator(CARD).locator(SEL.holdResumeButton)).toBeDisabled();
  // 输入：④ 取消面板、展开卡片再重新点「作答」
  await f.page.locator(SEL.holdPanelCancel).click();
  await f.page.locator(CARD).locator(SEL.holdFoldButton).click();
  await expect(f.page.locator(CARD)).toContainText('接口采用哪种鉴权');
  await f.page.locator(CARD).locator(SEL.holdAnswerButton).click();
  // 预期 4：重开面板 q1 保留已存草稿
  await expect(f.page.locator(holdQuestion('q1'))).toHaveValue('Bearer 令牌');
  // 预期 5：进度条常驻显示「未答 1/2」（部分作答后仍可见）
  await expect(f.page.locator('#holdProgress .hold-progress-pill')).toHaveText('未答 1/2');
  // 预期 6：答复框随内容增高（输入长文本后行高变大，auto-grow）
  const before = await f.page.locator(holdQuestion('q2')).evaluate(el => el.getBoundingClientRect().height);
  await f.page.locator(holdQuestion('q2')).fill('多行答复第一行\n多行答复第二行\n多行答复第三行');
  const grown = await f.page.locator(holdQuestion('q2')).evaluate(el => el.getBoundingClientRect().height);
  assert.ok(grown > before, `答复框应随内容增高：${before} → ${grown}`);
});

/** 场景：答齐两问后复工回 planned、认领清空，holds.json 转 resumed 并生成决策留痕。单号 REQ-20261021-001。 单号 REQ-20260911-007（来源 hold-20260911-007.test.mjs）。 */
test('SC-REQ-HOLD-03 答齐决策复工回计划', async t => {
  // 输入：同 SC-REQ-HOLD-01 的受阻条目与两问种子
  const f = await openHeldBoard(t);
  // 输入：① 点「作答」，q1 答 Bearer、q2 答兼容 v2，保存
  await f.page.locator(CARD).locator(SEL.holdAnswerButton).click();
  await f.page.locator(holdQuestion('q1')).fill('Bearer');
  await f.page.locator(holdQuestion('q2')).fill('兼容 v2');
  await f.page.locator(SEL.holdPanelSave).click();
  // 预期 1：答齐后保存提示「决策已齐备」
  await expect(f.page.locator(SEL.holdPanelMessage)).toContainText('决策已齐备');
  // 输入：② 取消面板
  await f.page.locator(SEL.holdPanelCancel).click();
  // 预期 2：复工按钮启用
  await expect(f.page.locator(CARD).locator(SEL.holdResumeButton)).toBeEnabled();
  // 输入：③ 点「复工」
  await f.page.locator(CARD).locator(SEL.holdResumeButton).click();
  // 预期 3：复工后条目回 planned、认领清空，holds.json 状态转 resumed，聚合卡消失
  await expect.poll(() => readState(f, HELD.id).status).toBe('planned');
  assert.equal(readState(f, HELD.id).owner, null);
  assert.equal(holdRecord(f).state, 'resumed');
  await expect(f.page.locator(CARD)).toHaveCount(0);
  // 预期 4：决策留痕 decisions/<id>.md 生成
  assert.ok(f.environment.fs.exists(`${BOARD_ROOT}/runtime/holds/decisions/${HELD.id}.md`));
});

/** 场景：仅空白的答复拒绝保存，不发出请求且决策记录保持未答。单号 REQ-20261021-001。 */
test('SC-REQ-HOLD-04 空答复拒绝保存', async t => {
  // 输入：同 SC-REQ-HOLD-01 的受阻条目与两问种子
  const f = await openHeldBoard(t);
  // 输入：① 点「作答」；② q1 只填空白字符；③ 点保存
  await f.page.locator(CARD).locator(SEL.holdAnswerButton).click();
  await f.page.locator(holdQuestion('q1')).fill('   ');
  await f.page.locator(SEL.holdPanelSave).click();
  // 预期 1：面板提示「请至少填写一项」
  await expect(f.page.locator(SEL.holdPanelMessage)).toContainText('请至少填写一项');
  // 预期 2：不发出保存 POST，决策记录保持未答
  assert.equal(f.requests('POST', `/api/hold/${HELD.id}/answer`).length, 0);
  assert.equal(holdRecord(f).questions[0].answer, null);
});

/** 场景：决策详情读取失败显示错误并隐藏表单，重试恢复问题列表。单号 REQ-20261021-001。 */
test('SC-REQ-HOLD-05 决策读取失败重试', async t => {
  // 输入：同 SC-REQ-HOLD-01 的受阻条目与两问种子；① 注入一次性故障（决策详情 GET 返回
  // 503「决策读取故障」）
  const f = await openHeldBoard(t);
  await f.environment.http.injectFault({ method: 'GET', path: `/api/hold/${HELD.id}`, status: 503, body: { error: '决策读取故障' }, once: true });
  // 输入：② 点「作答」打开面板（读取失败）
  await f.page.locator(CARD).locator(SEL.holdAnswerButton).click();
  // 预期 1：失败时错误文案可见、问题表单隐藏
  await expect(f.page.locator(SEL.holdPanelError)).toContainText('决策读取故障');
  await expect(f.page.locator(SEL.holdForm)).toBeHidden();
  // 输入：③ 点面板内重试
  await f.page.locator(SEL.holdPanelRetry).click();
  // 预期 2：重试后问题列表恢复显示
  await expect(f.page.locator(holdQuestion('q1'))).toBeVisible();
});

/** 场景：答复保存失败保留输入草稿且 holds.json 不变，重试后答复落盘。单号 REQ-20261021-001。 */
test('SC-REQ-HOLD-06 决策保存失败保留输入', async t => {
  // 输入：同 SC-REQ-HOLD-01 的受阻条目与两问种子；① 注入一次性故障（答复 POST 返回
  // 503「决策保存故障」）
  const f = await openHeldBoard(t);
  await f.environment.http.injectFault({ method: 'POST', path: `/api/hold/${HELD.id}/answer`, status: 503, body: { error: '决策保存故障' }, once: true });
  // 输入：② 点「作答」，q1 填「保存草稿」后保存（失败）
  await f.page.locator(CARD).locator(SEL.holdAnswerButton).click();
  await f.page.locator(holdQuestion('q1')).fill('保存草稿');
  await f.page.locator(SEL.holdPanelSave).click();
  // 预期 1：失败时错误可见且输入框保留草稿、holds.json 不变
  await expect(f.page.locator(SEL.holdPanelMessage)).toContainText('决策保存故障');
  await expect(f.page.locator(holdQuestion('q1'))).toHaveValue('保存草稿');
  assert.equal(holdRecord(f).questions[0].answer, null);
  // 输入：③ 再次点保存重试
  await f.page.locator(SEL.holdPanelSave).click();
  // 预期 2：重试后提示「尚缺 1 项」，q1 答复落盘
  await expect(f.page.locator(SEL.holdPanelMessage)).toContainText('尚缺 1 项');
  assert.equal(holdRecord(f).questions[0].answer, '保存草稿');
});

/** 场景：未答决策时确认完成先被确认框拦截（取消零请求），显式强制携带 force 并闭环决策记录。单号 REQ-20261021-001。 单号 REQ-20260911-007（来源 hold-20260911-007.test.mjs）。 */
test('SC-REQ-HOLD-07 未答决策确认完成的取消与强制留痕', async t => {
  // 输入：同 SC-REQ-HOLD-01 的受阻条目（开发中、两问未答）
  const f = await openHeldBoard(t);
  // 输入：① 切「开发中」档打开条目详情
  await lane(f, 'developing');
  await openItem(f, HELD.id);
  // 预期 1：有未答决策时「移入计划」动作禁用
  await expect(f.page.locator(drawerAct('planned'))).toBeDisabled();
  // 输入：② 点「确认完成」→ 确认框显示「2 项决策未答」→ 点「取消」
  await f.page.locator(drawerAct('done')).click();
  await expect(f.page.locator('.confirm-box')).toContainText('2 项决策未答');
  await f.page.locator('.confirm-box').getByRole('button', { name: '取消', exact: true }).click();
  // 预期 2：取消路径零状态 POST
  assert.equal(f.requests('POST', `/api/item/${HELD.id}/status`).length, 0);
  // 输入：③ 再点「确认完成」→ 点「仍要确认完成」（显式强制）
  await f.page.locator(drawerAct('done')).click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '仍要确认完成', exact: true }).click();
  // 预期 3：强制路径条目转 done，请求体携带 force:true
  await expect.poll(() => readState(f, HELD.id).status).toBe('done');
  assert.equal(JSON.parse(f.requests('POST', `/api/item/${HELD.id}/status`)[0].body).force, true);
  // 预期 4：决策记录闭环（state=closed-done）
  assert.equal(holdRecord(f).state, 'closed-done');
});

/** 场景：聚合读取失败只报在聚合区（需求列表仍可用），重试后聚合卡恢复显示。单号 REQ-20261021-001。 单号 REQ-20260921-001（来源 render-req-20260921-001.test.mjs）。 */
test('SC-REQ-HOLD-08 决策聚合读取失败及重试', async t => {
  // 输入：同 SC-REQ-HOLD-01 的受阻条目与两问种子；① 打开页面时聚合 GET /api/holds 注入
  // 一次性 503「聚合读取故障」
  const f = await openHeldBoard(t, { faults: [{ method: 'GET', path: '/api/holds', status: 503, body: { error: '聚合读取故障' }, once: true }] });
  // 预期 1：错误只出现在聚合区（需求列表本身仍可用）
  await expect(f.page.locator(SEL.holdArea)).toContainText('聚合读取故障');
  // 输入：② 点聚合区重试
  await f.page.locator(SEL.holdAreaRetry).click();
  // 预期 2：重试后聚合卡恢复显示
  await expect(f.page.locator(CARD)).toBeVisible();
});

/**
 * 场景：进展时间线按事件时间倒序呈现（最新在上），未知事件类型有可读行而非报错，
 * 收起再展开顺序稳定不翻转。
 * 输入：【文件】在受阻种子事件（声明「等待产品决策」）后追加自定义事件与答复事件。
 * 【界面】展开「查看进展记录」读顺序，收起再重开复读。
 * 预期：最新事件在最上（答复→自定义→声明）；两轮展开顺序一致。
 * 单号 REQ-20261031-004（来源 app-boundary-completion.mjs#timelineAndAttemptRulesPreserveInputs 时间线段）。
 */
test('SC-REQ-HOLD-09 时间线倒序与重开稳定', async t => {
  const f = await openHeldBoard(t, { seed(fs) {
    seedHold(fs, HELD.id);
    const file = `${BOARD_ROOT}/runtime/holds/holds.json`;
    const holds = JSON.parse(fs.readTextFile(file));
    const events = holds.items[HELD.id].events;
    events.push({ at: '2026-10-01T09:00:00.000Z', kind: 'custom', by: 'codex', note: '自定义事件' });
    events.push({ at: '2026-10-01T10:00:00.000Z', kind: 'answered', by: 'board', note: '已答复' });
    fs.writeFileSync(file, JSON.stringify(holds, null, 2));
  } });
  const order = async () => {
    await f.page.locator(CARD).locator(SEL.holdTimelineToggle).click();
    await f.page.locator(CARD).getByText('已作答').waitFor({ timeout: 5_000 });
    const text = await f.page.locator(CARD).innerText();
    const at = { c: text.indexOf('已作答'), b: text.indexOf('custom'), declared: text.indexOf('声明') };
    await f.page.locator(CARD).locator(SEL.holdTimelineToggle).click();
    return at;
  };
  // 预期 1：最新在上——答复(ev-c) → 自定义(ev-b) → 声明
  const first = await order();
  assert.ok(first.c >= 0 && first.b >= 0 && first.declared >= 0, `三类事件都应可见：${JSON.stringify(first)}`);
  assert.ok(first.c < first.b && first.b < first.declared, `时间线应倒序（最新在上）：${JSON.stringify(first)}`);
  // 预期 2：收起再展开顺序稳定不翻转
  const second = await order();
  assert.ok(second.c < second.b && second.b < second.declared, `重开顺序应保持倒序：${JSON.stringify(second)}`);
});

