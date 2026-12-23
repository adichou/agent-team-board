// 需求页人工决策 hold（Status Board「需求」模块）浏览器功能用例：真实页面与生产前后端，环境
// 边界使用 litenvi-node（lite 链）。覆盖面：受阻聚合卡与进展时间线（倒序/未知事件兜底/重开稳定）、
// 部分答复存草稿与重开回显、答齐决策复工回计划、空答复拒绝保存、决策读取/保存失败重试与保留
// 输入、未答决策确认完成的取消与 force 强制闭环、聚合读取失败及重试。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_REGISTRY_FILE, i_openReqBoard, i_readState } from '../../lib/lite-board.mjs';
import { i_pickCommand } from '../../lib/commands-util.mjs';
import { i_lane, i_openItem, i_SEL, i_drawerAct, i_holdQuestion, i_holdQuestionNote } from '../../lib/req-selectors.mjs';

import { i_boardData, i_item, i_seedHold } from '../../lib/lite-board.mjs';
// 共享受阻条目（SC-REQ-HOLD 系列用例共用种子，完整口径见 SC-REQ-HOLD-01 的输入注释）
const f_HELD = i_item(1, { status: 'in-progress', owner: 'codex' });
const f_CARD = `[data-hold-id="${f_HELD.id}"]`;
async function f_openHeldBoard(t, options = {}) {
  return i_openReqBoard(t, i_boardData({ items: [f_HELD], seed: fs => i_seedHold(fs, f_HELD.id), ...options }));
}
const f_holdRecord = f => JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/holds/holds.json`)).items[f_HELD.id];

/** 场景：受阻条目聚合卡显示未答数并禁用复工，时间线可展开查看受阻原因再收起。
 * 输入：【数据】开发中条目种子 holds.json 受阻记录（两个未答问题与声明事件）；【界面】看需求
 * 页聚合卡，点「查看进展记录」展开再收起。
 * 预期：聚合卡显示「未答 2/2」且有未答时复工按钮禁用；时间线展开可见受阻原因、按钮变「收起
 * 记录」；再收起恢复「查看进展记录」。
 * 单号：REQ-20261021-001；REQ-20260911-007（来源 hold-20260911-007.test.mjs）；REQ-20261021-003
 * （来源 subcutaneous-data-req-20261021-003.test.mjs）。 */
test('SC-REQ-HOLD-01 人工决策聚合卡与时间线', async function test_SC_REQ_HOLD_01_人工决策聚合卡与时间线(t) {
  // 输入：条目 REQ-20261001-001 开发中、认领者 codex；种子 holds.json 记录其受阻——
  // 两个未答问题（q1 鉴权方式、q2 兼容性），declare 事件留痕「等待产品决策」
  const f = await f_openHeldBoard(t);
  assert.equal(f_holdRecord(f).state, 'holding', '受阻记录应来自扩展播种');
  // 输入：① 在需求页看聚合卡（未答数、复工按钮）
  const card = f.page.locator(f_CARD);
  // 预期 1：卡显示「未答 2/2」，有未答时复工按钮禁用
  await expect(card, "卡显示「未答 2/2」，有未答时复工按钮禁用：card").toBeVisible();
  await expect(card, "卡显示「未答 2/2」，有未答时复工按钮禁用：card").toContainText('未答 2/2');
  await expect(card.locator(i_SEL.holdResumeButton), "卡显示「未答 2/2」，有未答时复工按钮禁用：card.locator(t_SEL.holdResumeButton)").toBeDisabled();
  // 输入：② 点「查看进展记录」展开时间线
  await card.locator(i_SEL.holdTimelineToggle).click();
  // 预期 2：时间线展开可见受阻原因「等待产品决策」，按钮变「收起记录」
  await expect(card, "时间线展开可见受阻原因「等待产品决策」，按钮变「收起记录」：card").toContainText('等待产品决策');
  await expect(card.locator(i_SEL.holdTimelineToggle), "时间线展开可见受阻原因「等待产品决策」，按钮变「收起记录」：card.locator(t_SEL.holdTimelineToggle)").toHaveText('收起记录');
  // 输入：③ 再收起
  await card.locator(i_SEL.holdTimelineToggle).click();
  // 预期 3：时间线可收起，按钮恢复「查看进展记录」
  await expect(card.locator(i_SEL.holdTimelineToggle), "时间线可收起，按钮恢复「查看进展记录」：card.locator(t_SEL.holdTimelineToggle)").toHaveText('查看进展记录');
});

/** 场景：部分答复存为草稿（答复与说明去空格落盘、复工仍禁用），重开面板回显已存草稿并直达首个未答、进度常驻。
 * 输入：【界面】点聚合卡「作答」，q1 答复与说明填带空白的值（q2 只填说明）后保存，取消面板
 * 重开「作答」。
 * 预期：保存提示「尚缺 1 项」、q1 答复/说明去空格落盘、保存载荷归一且过滤空白问题、不隐式
 * 复工；复工按钮保持禁用；重开面板回显已存草稿；进度常驻「未答 1/2」；答复框随内容增高。
 * 单号：REQ-20261021-001；REQ-20260919-002（来源 req-20260919-002.test.mjs）。 */
test('SC-REQ-HOLD-02 部分答复保存草稿与重开', async function test_SC_REQ_HOLD_02_部分答复保存草稿与重开(t) {
  // 输入：同 SC-REQ-HOLD-01 的受阻条目与两问种子
  const f = await f_openHeldBoard(t);
  // 输入：① 点聚合卡「作答」
  await f.page.locator(f_CARD).locator(i_SEL.holdAnswerButton).click();
  // 预期 1：作答面板打开（q1 问题可见）
  await expect(f.page.locator(i_holdQuestion('q1')), "作答面板打开（q1 问题可见）：f.page.locator(t_holdQuestion('q1'))").toBeVisible();
  // 输入：② q1 答「  Bearer 令牌 」、补充说明「  仅内部访问  」（q2 留空）；③ 点保存
  await f.page.locator(i_holdQuestion('q1')).fill('  Bearer 令牌  ');
  await f.page.locator(i_holdQuestionNote('q1')).fill('  仅内部访问  ');
  await f.page.locator(i_holdQuestionNote('q2')).fill('只有说明的空答复不保存');
  await f.page.locator(i_SEL.holdPanelSave).click();
  // 预期 2：保存提示「尚缺 1 项」，holds.json 中 q1 答复/说明均去首尾空格落盘
  await expect(f.page.locator(i_SEL.holdPanelMessage), "保存提示「尚缺 1 项」，holds.json 中 q1 答复/说明均去首尾空格落盘：f.page.locator(t_SEL.holdPanelMessage)").toContainText('尚缺 1 项');
  assert.equal(f_holdRecord(f).questions[0].answer, 'Bearer 令牌', '部分答复保存草稿与重开');
  assert.equal(f_holdRecord(f).questions[0].note, '仅内部访问', '部分答复保存草稿与重开');
  assert.deepEqual(JSON.parse(f.requests('POST', `/api/hold/${f_HELD.id}/answer`)[0].body), { answers: [{ q: 'q1', text: 'Bearer 令牌', note: '仅内部访问' }] }, '保存载荷应归一且过滤空白问题');
  assert.equal(f.requests('POST', `/api/hold/${f_HELD.id}/answer`).length, 1, '部分作答仅保存一次');
  assert.equal(f.requests('POST', `/api/hold/${f_HELD.id}/resume`).length, 0, '草稿保存不能隐式复工');
  // 预期 3：仍有未答，复工按钮保持禁用
  await expect(f.page.locator(f_CARD).locator(i_SEL.holdResumeButton), "仍有未答，复工按钮保持禁用：f.page.locator(f_CARD).locator(t_SEL.holdResumeButton)").toBeDisabled();
  // 输入：④ 取消面板、展开卡片再重新点「作答」
  await f.page.locator(i_SEL.holdPanelCancel).click();
  await f.page.locator(f_CARD).locator(i_SEL.holdFoldButton).click();
  await expect(f.page.locator(f_CARD), "仍有未答，复工按钮保持禁用：f.page.locator(f_CARD)").toContainText('接口采用哪种鉴权');
  await f.page.locator(f_CARD).locator(i_SEL.holdAnswerButton).click();
  // 预期 4：重开面板 q1 保留已存草稿
  await expect(f.page.locator(i_holdQuestion('q1')), "重开面板 q1 保留已存草稿：f.page.locator(t_holdQuestion('q1'))").toHaveValue('Bearer 令牌');
  // 预期 5：进度条常驻显示「未答 1/2」（部分作答后仍可见）
  await expect(f.page.locator('#holdProgress .hold-progress-pill'), "进度条常驻显示「未答 1/2」（部分作答后仍可见）：f.page.locator('#holdProgress .hold-progress-pill')").toHaveText('未答 1/2');
  // 预期 6：答复框随内容增高（输入长文本后行高变大，auto-grow）
  const before = await f.page.locator(i_holdQuestion('q2')).evaluate(el => el.getBoundingClientRect().height);
  await f.page.locator(i_holdQuestion('q2')).fill('多行答复第一行\n多行答复第二行\n多行答复第三行');
  const grown = await f.page.locator(i_holdQuestion('q2')).evaluate(el => el.getBoundingClientRect().height);
  assert.ok(grown > before, `答复框应随内容增高：${before} → ${grown}`);
});

/** 场景：答齐两问后复工回 planned、认领清空，holds.json 转 resumed 并生成决策留痕。
 * 输入：【界面】点「作答」答齐两问保存，取消面板后点「复工」。
 * 预期：答齐后保存提示「决策已齐备」；复工按钮启用；复工后条目回 planned、认领清空、历史追加
 * 「待人工决策复工」，holds.json 转 resumed、聚合卡消失；决策留痕 decisions/<id>.md 生成且
 * 不产生 Git 提交。
 * 单号：REQ-20261021-001；REQ-20260911-007（来源 hold-20260911-007.test.mjs）；BUG-20260918-003
 * （来源 bug-20260918-003.test.mjs R6 决策留痕落 runtime 不进 git 段）。 */
test('SC-REQ-HOLD-03 答齐决策复工回计划', async function test_SC_REQ_HOLD_03_答齐决策复工回计划(t) {
  // 输入：同 SC-REQ-HOLD-01 的受阻条目与两问种子
  const f = await f_openHeldBoard(t);
  // 输入：① 点「作答」，q1 答 Bearer、q2 答兼容 v2，保存
  await f.page.locator(f_CARD).locator(i_SEL.holdAnswerButton).click();
  await f.page.locator(i_holdQuestion('q1')).fill('Bearer');
  await f.page.locator(i_holdQuestion('q2')).fill('兼容 v2');
  await f.page.locator(i_SEL.holdPanelSave).click();
  // 预期 1：答齐后保存提示「决策已齐备」
  await expect(f.page.locator(i_SEL.holdPanelMessage), "答齐后保存提示「决策已齐备」：f.page.locator(t_SEL.holdPanelMessage)").toContainText('决策已齐备');
  // 输入：② 取消面板
  await f.page.locator(i_SEL.holdPanelCancel).click();
  // 预期 2：复工按钮启用
  await expect(f.page.locator(f_CARD).locator(i_SEL.holdResumeButton), "复工按钮启用：f.page.locator(f_CARD).locator(t_SEL.holdResumeButton)").toBeEnabled();
  // 输入：③ 点「复工」
  await f.page.locator(f_CARD).locator(i_SEL.holdResumeButton).click();
  // 预期 3：复工后条目回 planned、认领清空，holds.json 状态转 resumed，聚合卡消失
  await expect.poll(() => i_readState(f, f_HELD.id).status, { message: "复工后条目回 planned、认领清空，holds.json 状态转 resumed，聚合卡消失：() => t_readState(f, f_HELD.id).status" }).toBe('planned');
  assert.equal(i_readState(f, f_HELD.id).owner, null, '答齐决策复工回计划');
  assert.equal(f_holdRecord(f).state, 'resumed', '答齐决策复工回计划');
  assert.equal(i_readState(f, f_HELD.id).history.at(-1).to, 'planned', '复工应追加计划流转历史');
  assert.match(i_readState(f, f_HELD.id).history.at(-1).note, /待人工决策复工/, '复工历史应携带决策补齐原因');
  assert.equal(f.environment.git.i_log().length, 0, '决策保存与复工不产生Git提交');
  await expect(f.page.locator(f_CARD), "复工后条目回 planned、认领清空，holds.json 状态转 resumed，聚合卡消失：f.page.locator(f_CARD)").toHaveCount(0);
  // 预期 4：决策留痕 decisions/<id>.md 生成
  assert.ok(f.environment.fs.exists(`${i_BOARD_ROOT}/runtime/holds/decisions/${f_HELD.id}.md`), '决策留痕 decisions/<id>.md 生成');
});

/** 场景：仅空白的答复拒绝保存，不发出请求且决策记录保持未答。
 * 输入：【界面】点「作答」，q1 只填空白字符后点保存。
 * 预期：面板提示「请至少填写一项」；不发出保存 POST，决策记录保持未答。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-HOLD-04 空答复拒绝保存', async function test_SC_REQ_HOLD_04_空答复拒绝保存(t) {
  // 输入：同 SC-REQ-HOLD-01 的受阻条目与两问种子
  const f = await f_openHeldBoard(t);
  // 输入：① 点「作答」；② q1 只填空白字符；③ 点保存
  await f.page.locator(f_CARD).locator(i_SEL.holdAnswerButton).click();
  await f.page.locator(i_holdQuestion('q1')).fill('   ');
  await f.page.locator(i_SEL.holdPanelSave).click();
  // 预期 1：面板提示「请至少填写一项」
  await expect(f.page.locator(i_SEL.holdPanelMessage), "面板提示「请至少填写一项」：f.page.locator(t_SEL.holdPanelMessage)").toContainText('请至少填写一项');
  // 预期 2：不发出保存 POST，决策记录保持未答
  assert.equal(f.requests('POST', `/api/hold/${f_HELD.id}/answer`).length, 0, '不发出保存 POST，决策记录保持未答');
  assert.equal(f_holdRecord(f).questions[0].answer, null, '空答复拒绝保存');
});

/** 场景：决策详情读取失败显示错误并隐藏表单，重试恢复问题列表。
 * 输入：【接口】决策详情 GET 注入一次性 503 故障；【界面】点「作答」打开面板（读取失败）后点
 * 面板内重试。
 * 预期：失败时错误文案可见、问题表单隐藏；重试后问题列表恢复显示。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-HOLD-05 决策读取失败重试', async function test_SC_REQ_HOLD_05_决策读取失败重试(t) {
  // 输入：同 SC-REQ-HOLD-01 的受阻条目与两问种子；① 注入一次性故障（决策详情 GET 返回
  // 503「决策读取故障」）
  const f = await f_openHeldBoard(t);
  await f.environment.http.injectFault({ method: 'GET', path: `/api/hold/${f_HELD.id}`, status: 503, body: { error: '决策读取故障' }, once: true });
  // 输入：② 点「作答」打开面板（读取失败）
  await f.page.locator(f_CARD).locator(i_SEL.holdAnswerButton).click();
  // 预期 1：失败时错误文案可见、问题表单隐藏
  await expect(f.page.locator(i_SEL.holdPanelError), "失败时错误文案可见、问题表单隐藏：f.page.locator(t_SEL.holdPanelError)").toContainText('决策读取故障');
  await expect(f.page.locator(i_SEL.holdForm), "失败时错误文案可见、问题表单隐藏：f.page.locator(t_SEL.holdForm)").toBeHidden();
  // 输入：③ 点面板内重试
  await f.page.locator(i_SEL.holdPanelRetry).click();
  // 预期 2：重试后问题列表恢复显示
  await expect(f.page.locator(i_holdQuestion('q1')), "重试后问题列表恢复显示：f.page.locator(t_holdQuestion('q1'))").toBeVisible();
});

/** 场景：答复保存失败保留输入草稿且 holds.json 不变，重试后答复落盘。
 * 输入：【接口】答复 POST 首次注入 503 故障；【界面】点「作答」填 q1 后保存（失败）再保存
 * 重试。
 * 预期：失败时错误可见且输入框保留草稿、holds.json 不变；重试后提示「尚缺 1 项」、q1 答复
 * 落盘。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-HOLD-06 决策保存失败保留输入', async function test_SC_REQ_HOLD_06_决策保存失败保留输入(t) {
  // 输入：同 SC-REQ-HOLD-01 的受阻条目与两问种子；① 注入一次性故障（答复 POST 返回
  // 503「决策保存故障」）
  const f = await f_openHeldBoard(t);
  await f.environment.http.injectFault({ method: 'POST', path: `/api/hold/${f_HELD.id}/answer`, status: 503, body: { error: '决策保存故障' }, once: true });
  // 输入：② 点「作答」，q1 填「保存草稿」后保存（失败）
  await f.page.locator(f_CARD).locator(i_SEL.holdAnswerButton).click();
  await f.page.locator(i_holdQuestion('q1')).fill('保存草稿');
  await f.page.locator(i_SEL.holdPanelSave).click();
  // 预期 1：失败时错误可见且输入框保留草稿、holds.json 不变
  await expect(f.page.locator(i_SEL.holdPanelMessage), "失败时错误可见且输入框保留草稿、holds.json 不变：f.page.locator(t_SEL.holdPanelMessage)").toContainText('决策保存故障');
  await expect(f.page.locator(i_holdQuestion('q1')), "失败时错误可见且输入框保留草稿、holds.json 不变：f.page.locator(t_holdQuestion('q1'))").toHaveValue('保存草稿');
  assert.equal(f_holdRecord(f).questions[0].answer, null, '决策保存失败保留输入');
  // 输入：③ 再次点保存重试
  await f.page.locator(i_SEL.holdPanelSave).click();
  // 预期 2：重试后提示「尚缺 1 项」，q1 答复落盘
  await expect(f.page.locator(i_SEL.holdPanelMessage), "重试后提示「尚缺 1 项」，q1 答复落盘：f.page.locator(t_SEL.holdPanelMessage)").toContainText('尚缺 1 项');
  assert.equal(f_holdRecord(f).questions[0].answer, '保存草稿', '决策保存失败保留输入');
});

/** 场景：未答决策时确认完成先被确认框拦截（取消零请求），显式强制携带 force 并闭环决策记录。
 * 输入：【界面】开发中档打开受阻条目详情，点「确认完成」在确认框先取消，再确认时点「仍要
 * 确认完成」。
 * 预期：有未答决策时「移入计划」动作禁用；取消路径零状态 POST；强制路径条目转 done、请求体
 * 携带 force:true、决策记录闭环（closed-done）。
 * 单号：REQ-20261021-001；REQ-20260911-007（来源 hold-20260911-007.test.mjs）。 */
test('SC-REQ-HOLD-07 未答决策确认完成的取消与强制留痕', async function test_SC_REQ_HOLD_07_未答决策确认完成的取消与强制留痕(t) {
  // 输入：同 SC-REQ-HOLD-01 的受阻条目（开发中、两问未答）
  const f = await f_openHeldBoard(t);
  // 输入：① 切「开发中」档打开条目详情
  await i_lane(f, 'developing');
  await i_openItem(f, f_HELD.id);
  // 预期 1：有未答决策时「移入计划」动作禁用
  await expect(f.page.locator(i_drawerAct('planned')), "有未答决策时「移入计划」动作禁用：f.page.locator(t_drawerAct('planned'))").toBeDisabled();
  // 输入：② 点「确认完成」→ 确认框显示「2 项决策未答」→ 点「取消」
  await f.page.locator(i_drawerAct('done')).click();
  await expect(f.page.locator('.confirm-box'), "有未答决策时「移入计划」动作禁用：f.page.locator('.confirm-box')").toContainText('2 项决策未答');
  await f.page.locator('.confirm-box').getByRole('button', { name: '取消', exact: true }).click();
  // 预期 2：取消路径零状态 POST
  assert.equal(f.requests('POST', `/api/item/${f_HELD.id}/status`).length, 0, '取消路径零状态 POST');
  // 输入：③ 再点「确认完成」→ 点「仍要确认完成」（显式强制）
  await f.page.locator(i_drawerAct('done')).click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '仍要确认完成', exact: true }).click();
  // 预期 3：强制路径条目转 done，请求体携带 force:true
  await expect.poll(() => i_readState(f, f_HELD.id).status, { message: "强制路径条目转 done，请求体携带 force:true：() => t_readState(f, f_HELD.id).status" }).toBe('done');
  assert.equal(JSON.parse(f.requests('POST', `/api/item/${f_HELD.id}/status`)[0].body).force, true, '未答决策确认完成的取消与强制留痕');
  // 预期 4：决策记录闭环（state=closed-done）
  assert.equal(f_holdRecord(f).state, 'closed-done', '决策记录闭环（state=closed-done）');
});

/** 场景：聚合读取失败只报在聚合区（需求列表仍可用），重试后聚合卡恢复显示。
 * 输入：【接口】打开页面时聚合 GET /api/holds 注入一次性 503 故障；【界面】看聚合区报错后点
 * 聚合区重试。
 * 预期：错误只出现在聚合区（需求列表本身仍可用）；重试后聚合卡恢复显示。
 * 单号：REQ-20261021-001；REQ-20260921-001（来源 render-req-20260921-001.test.mjs）。 */
test('SC-REQ-HOLD-08 决策聚合读取失败及重试', async function test_SC_REQ_HOLD_08_决策聚合读取失败及重试(t) {
  // 输入：同 SC-REQ-HOLD-01 的受阻条目与两问种子；① 打开页面时聚合 GET /api/holds 注入
  // 一次性 503「聚合读取故障」
  const f = await f_openHeldBoard(t, { faults: [{ method: 'GET', path: '/api/holds', status: 503, body: { error: '聚合读取故障' }, once: true }] });
  // 预期 1：错误只出现在聚合区（需求列表本身仍可用）
  await expect(f.page.locator(i_SEL.holdArea), "错误只出现在聚合区（需求列表本身仍可用）：f.page.locator(t_SEL.holdArea)").toContainText('聚合读取故障');
  // 输入：② 点聚合区重试
  await f.page.locator(i_SEL.holdAreaRetry).click();
  // 预期 2：重试后聚合卡恢复显示
  await expect(f.page.locator(f_CARD), "重试后聚合卡恢复显示：f.page.locator(f_CARD)").toBeVisible();
});

/**
 * 场景：进展时间线按事件时间倒序呈现（最新在上），未知事件类型有可读行而非报错，
 * 收起再展开顺序稳定不翻转。
 * 输入：【文件】在受阻种子事件（声明「等待产品决策」）后追加自定义事件与答复事件。
 * 【界面】展开「查看进展记录」读顺序，收起再重开复读。
 * 预期：最新事件在最上（答复→自定义→声明）；两轮展开顺序一致，原事件账本不变且零写请求。
 * 单号：REQ-20261031-004（来源 app-boundary-completion.mjs#timelineAndAttemptRulesPreserveInputs 时间线段）。
 */
test('SC-REQ-HOLD-09 时间线倒序与重开稳定', async function test_SC_REQ_HOLD_09_时间线倒序与重开稳定(t) {
  // 输入：【文件】在受阻种子事件（声明「等待产品决策」）后追加自定义事件与答复事件。  【界面】展开「查看进展记录」读顺序，收起再重开复读。
  const f = await f_openHeldBoard(t, { seed(fs) {
    i_seedHold(fs, f_HELD.id);
    const file = `${i_BOARD_ROOT}/runtime/holds/holds.json`;
    const holds = JSON.parse(fs.readTextFile(file));
    const events = holds.items[f_HELD.id].events;
    events.push({ at: '2026-10-01T09:00:00.000Z', kind: 'custom', by: 'codex', note: '自定义事件' });
    events.push({ at: '2026-10-01T10:00:00.000Z', kind: 'answered', by: 'board', note: '已答复' });
    fs.writeFileSync(file, JSON.stringify(holds, null, 2));
  } });
  const originalEvents = f_holdRecord(f).events;
  const order = async () => {
    await f.page.locator(f_CARD).locator(i_SEL.holdTimelineToggle).click();
    await f.page.locator(f_CARD).getByText('已作答').waitFor({ timeout: 5_000 });
    const text = await f.page.locator(f_CARD).innerText();
    const at = { c: text.indexOf('已作答'), b: text.indexOf('custom'), declared: text.indexOf('声明') };
    await f.page.locator(f_CARD).locator(i_SEL.holdTimelineToggle).click();
    return at;
  };
  // 预期 1：最新在上——答复(ev-c) → 自定义(ev-b) → 声明
  const first = await order();
  assert.ok(first.c >= 0 && first.b >= 0 && first.declared >= 0, `三类事件都应可见：${JSON.stringify(first)}`);
  assert.ok(first.c < first.b && first.b < first.declared, `时间线应倒序（最新在上）：${JSON.stringify(first)}`);
  assert.deepEqual(f_holdRecord(f).events, originalEvents, '倒序展示不得改写原事件顺序或内容');
  // 预期 2：收起再展开顺序稳定不翻转
  const second = await order();
  assert.ok(second.c < second.b && second.b < second.declared, `重开顺序应保持倒序：${JSON.stringify(second)}`);
  assert.deepEqual(f_holdRecord(f).events, originalEvents, '重复展开后原事件账本仍应保持不变');
  assert.equal(f.requests('POST', /./).length, 0, '查看时间线不能发送写请求');
});

/**
 * 场景：旧项目挂起清单响应迟到，不覆盖新项目聚合卡。
 * 输入：【文件】两个项目同号受阻条目，第二项目的问题标记“第二项目决策”；【界面】旧项目清单挂起时切项目，再放行旧响应。
 * 预期：第二项目问题保持，查询绑定各自项目；无自动作答、复工或状态写入。
 * 单号：REQ-20261031-004；来源holds-flow.mjs#refreshHoldListConvergence。
 */
test('SC-REQ-HOLD-11 旧项目清单迟到隔离', async function test_SC_REQ_HOLD_11_旧项目清单迟到隔离(t) {
  // 输入：【文件】两个项目同号受阻条目，第二项目的问题标记“第二项目决策”；【界面】旧项目清单挂起时切项目，再放行旧响应。
  const other = '/mock/hold-second';
  const f = await f_openHeldBoard(t, { seed(fs) {
    i_seedHold(fs, f_HELD.id);
    for (const dir of ['data/requirements', 'data/bugs', 'runtime/status']) fs.mkdirSync(`${other}/agent-team-board/${dir}`);
    fs.writeFileSync(`${other}/agent-team-board/data/requirements/${f_HELD.id}/README.md`, '# 第二项目条目');
    fs.writeFileSync(`${other}/agent-team-board/runtime/status/${f_HELD.id}.json`, fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${f_HELD.id}.json`));
    fs.writeFileSync(`${other}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, counters: { requirement: 1, bug: 0 } }));
    const holds = JSON.parse(fs.readTextFile(`${i_BOARD_ROOT}/runtime/holds/holds.json`));
    holds.items[f_HELD.id].reason = '第二项目决策';
    holds.items[f_HELD.id].questions[0].text = '第二项目问题';
    fs.writeFileSync(`${other}/agent-team-board/runtime/holds/holds.json`, JSON.stringify(holds));
    fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify({ version: 1, projects: [i_PROJECT_ROOT, other] }));
  } });
  await expect(f.page.locator(f_CARD), "SC-REQ-HOLD-11 旧项目清单迟到隔离：f.page.locator(f_CARD)").toBeVisible();
  const gate = Promise.withResolvers();
  const reads = f.requests('GET', '/api/holds').length;
  const completed = f.requests('GET', '/api/holds').filter(r => new URLSearchParams(r.query).get('project') === i_PROJECT_ROOT && r.response).length;
  await f.environment.http.injectFault({ method: 'GET', path: '/api/holds', query: { project: i_PROJECT_ROOT }, phase: 'response', wait: gate.promise, once: true });
  try {
    await expect.poll(() => f.requests('GET', '/api/holds').length, { timeout: 6_000 , message: "SC-REQ-HOLD-11 旧项目清单迟到隔离：() => f.requests('GET', '/api/holds').length"}).toBeGreaterThan(reads);
    await f.page.locator('#projectSel').selectOption(other);
    await expect(f.page.locator(f_CARD), "SC-REQ-HOLD-11 旧项目清单迟到隔离：f.page.locator(f_CARD)").toContainText('第二项目问题');
    gate.resolve();
    await expect.poll(() => f.requests('GET', '/api/holds').filter(r => new URLSearchParams(r.query).get('project') === i_PROJECT_ROOT && r.response).length, { message: "SC-REQ-HOLD-11 旧项目清单迟到隔离：() => f.requests('GET', '/api/holds').filter(r => new URLSearchParams(r.query).get('project') === t_PROJECT_RO" }).toBe(completed + 1);
    await expect(f.page.locator(f_CARD), "SC-REQ-HOLD-11 旧项目清单迟到隔离：f.page.locator(f_CARD)").toContainText('第二项目问题');
    await expect(f.page.locator('#projectSel'), "SC-REQ-HOLD-11 旧项目清单迟到隔离：f.page.locator('#projectSel')").toHaveValue(other);
    assert.equal(f.requests('POST', /./).length, 0, '切换与迟到读取不能写入决策');
  } finally { gate.resolve(); }
});

/**
 * 场景：人工作废声明通过正式命令页面执行，条目状态不变且不能重复作废。
 * 输入：【文件】开发中受阻条目；【界面】命令页hold cancel填单号并执行，再执行一次；回需求页复读。
 * 预期：第一次成功并落cancelled，条目状态/认领/历史原样；第二次失败，聚合卡消失，读取不追加提交。
 * 单号：REQ-20261031-004；来源holds-confirms.mjs#holdCancelKeepsItemStatus。
 */
test('SC-REQ-HOLD-12 正式命令页作废声明', async function test_SC_REQ_HOLD_12_正式命令页作废声明(t) {
  // 输入：【文件】开发中受阻条目；【界面】命令页hold cancel填单号并执行，再执行一次；回需求页复读。
  const f = await f_openHeldBoard(t), before = i_readState(f, f_HELD.id), commits = f.environment.git.i_log();
  await f.page.getByRole('button', { name: '命令', exact: true }).click();
  await f.page.locator('#commandsView [data-tab="all"]').click();
  await i_pickCommand(f, 'hold cancel');
  await f.page.locator('.cmd-params input').first().fill(f_HELD.id);
  await f.page.locator('#cmdRun').click();
  await expect(f.page.locator('.cmd-outwrap'), "SC-REQ-HOLD-12 正式命令页作废声明：f.page.locator('.cmd-outwrap')").toContainText('成功 · 退出码 0');
  assert.equal(f_holdRecord(f).state, 'cancelled', '作废声明应独立落为cancelled');
  assert.deepEqual(i_readState(f, f_HELD.id), before, '作废不得改写条目状态、认领或历史');
  await f.page.locator('#cmdRun').click();
  await expect(f.page.locator('.cmd-outwrap'), "SC-REQ-HOLD-12 正式命令页作废声明：f.page.locator('.cmd-outwrap')").toContainText('失败');
  await expect(f.page.locator('.cmd-outwrap'), "SC-REQ-HOLD-12 正式命令页作废声明：f.page.locator('.cmd-outwrap')").toContainText('没有活动中的待人工决策声明');
  for (let read = 0; read < 2; read++) {
    await f.page.locator('[data-view="status"]').first().click();
    await expect(f.page.locator(f_CARD), "SC-REQ-HOLD-12 正式命令页作废声明：f.page.locator(f_CARD)").toHaveCount(0);
    assert.deepEqual(i_readState(f, f_HELD.id), before, '重读不得改变条目');
  }
  assert.deepEqual(f.environment.git.i_log(), commits, '决策作废和重读不产生Git提交');
  assert.equal(f.requests('POST', '/api/cli/run').length, 2, '作废与重复拒绝各执行一次命令');
});

/**
 * 场景：没有挂起记录时正式页面不提供作答、复工、确认或差异入口，命令页查询缺失确认明确失败。
 * 输入：【文件】空看板；【界面】查看需求及任务页，再用confirm show查询REQ-20990101-999。
 * 预期：没有伪造记录和可编辑表单，缺失查询明确报错；无决策/确认写请求、Git零提交。
 * 单号：REQ-20261031-004；来源holds-confirms.mjs#confirmsEmptyGuards；非法内部请求改写为页面可达资格和缺失查询。
 */
test('SC-REQ-HOLD-13 空记录资格与缺失确认查询', async function test_SC_REQ_HOLD_13_空记录资格与缺失确认查询(t) {
  // 输入：【文件】空看板；【界面】查看需求及任务页，再用confirm show查询REQ-20990101-999。
  const f = await i_openReqBoard(t);
  await expect(f.page.locator('[data-hold-id]'), "SC-REQ-HOLD-13 空记录资格与缺失确认查询：f.page.locator('[data-hold-id]')").toHaveCount(0);
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await expect(f.page.locator('[data-confirm-card]'), "SC-REQ-HOLD-13 空记录资格与缺失确认查询：f.page.locator('[data-confirm-card]')").toHaveCount(0);
  await expect(f.page.locator('#confirmForm'), "SC-REQ-HOLD-13 空记录资格与缺失确认查询：f.page.locator('#confirmForm')").toBeHidden();
  await f.page.getByRole('button', { name: '命令', exact: true }).click();
  await f.page.locator('#commandsView [data-tab="all"]').click();
  await i_pickCommand(f, 'confirm show');
  await f.page.locator('.cmd-params input').first().fill('REQ-20990101-999');
  await f.page.locator('#cmdRun').click();
  await expect(f.page.locator('.cmd-outwrap'), "SC-REQ-HOLD-13 空记录资格与缺失确认查询：f.page.locator('.cmd-outwrap')").toContainText('失败');
  await expect(f.page.locator('.cmd-outwrap'), "SC-REQ-HOLD-13 空记录资格与缺失确认查询：f.page.locator('.cmd-outwrap')").toContainText(/没有|不存在|未找到/);
  assert.equal(f.requests('POST', /\/api\/(hold|confirms)\//).length, 0, '不存在记录不能发起作答、确认或差异操作');
  assert.equal(f.environment.git.i_log().length, 0, '空记录浏览不能产生Git提交');
});


/** 场景：/api/holds 聚合响应契约保持原口径——仅 items 清单等原字段，不携带已回退的暂扣
 * 汇总字段（BUG-20260914-010 实现随回退移除），聚合区照常渲染受阻卡。
 * 输入：【数据】种子受阻条目（holds.json 一条 holding 记录）；【接口】刷新页面观察真实聚合
 * 响应。
 * 预期：聚合区渲染受阻卡；响应 200 JSON 且为 items 清单原口径；不携带 pendingCommits /
 * pendingManual 暂扣汇总字段。
 * 单号：REQ-20261031-004；BUG-20260914-014（来源 bug-revert-held-notice-20260914-014.test.mjs#D1）。 */
test('SC-REQ-HOLD-14 holds 聚合响应无暂扣汇总字段', async function test_SC_REQ_HOLD_14_holds_聚合响应无暂扣汇总字段(t) {
  // 输入：种子受阻条目（holds.json 一条 holding 记录）
  const f = await f_openHeldBoard(t);
  // 预期 1：聚合区渲染受阻卡（原口径功能面正常）
  await expect(f.page.locator(f_CARD), "聚合区渲染受阻卡（原口径功能面正常）：f.page.locator(f_CARD)").toBeVisible();
  // 输入：刷新正式页面，观察页面发出的聚合读取
  await f.page.reload();
  await expect.poll(() => f.requests('GET', '/api/holds').filter(call => call.serverResponse).length, { message: "聚合区渲染受阻卡（原口径功能面正常）：() => f.requests('GET', '/api/holds').filter(call => call.serverResponse).length" }).toBeGreaterThan(0);
  const r = f.requests('GET', '/api/holds').find(call => call.serverResponse).serverResponse;
  // 预期 2：200 JSON 且为 items 清单原口径
  assert.equal(r.status, 200, '聚合接口应 200');
  assert.ok(r.json && typeof r.json === 'object', '应返回 JSON 对象');
  assert.ok(Array.isArray(r.json.items), 'hold 清单 items 口径保持');
  // 预期 3：不携带已回退实现的暂扣汇总字段
  assert.ok(!('pendingCommits' in r.json), '响应不得携带暂扣汇总字段 pendingCommits');
  assert.ok(!JSON.stringify(r.json).includes('pendingManual'), '响应不得携带暂扣明细 pendingManual');
});
