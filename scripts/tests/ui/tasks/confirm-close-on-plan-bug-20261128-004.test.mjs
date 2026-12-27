// BUG-20261128-004：条目进入「已计划」时，「待人工确认分析」的活动记录必须同步处理（黑盒）：
//   · 已确认续跑（confirmed）的记录随条目进入已计划而闭环，不再留在待人工确认里；
//   · 尚未作答（waiting）的记录不被代答、也不闭环——此时条目不能进入已计划，操作被拒绝且不留附带变化。
// 覆盖三个人工入口：终端 atb status <ID> planned、看板详情页「移入计划 / 退回已计划」按钮（后端
// /api/item/<id>/status）、待人工决策复工（atb hold resume，条目回已计划）。
// 驱动边界：真实 atb CLI（refine create/next/hold、status、hold declare/answer/resume、confirm list/show，
// 经 bin 声明入口）+ 看板共享服务的生产 HTTP 接口 + 真实页面。独立观测：确认账本、条目状态文件、
// 认领锁、待人工决策账本直接读文件核对，不用接口返回值互相印证。世界为 lite 内存卷（i_openBoard 装配）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_openBoard, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createHumanTerminal, i_createMockAgent, i_hookPluginRoot } from '../../lib/mock-agent.mjs';
import { i_SEL, i_lane, i_openItem, i_drawerAct } from '../../lib/req-selectors.mjs';

// 源码夹具先于内存卷装配准备（mock-agent 既有契约：钩子临时根须在文件卷 mock 前落真盘）。
i_hookPluginRoot();
const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });

const f_QUESTION = '采用哪种方案？';

// ---------- 读账本（独立观测）：不经被测业务函数 ----------
function f_readJson(f, relPath) {
  return JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/${relPath}`));
}
function f_confirmOf(f, itemId) {
  try { return f_readJson(f, 'runtime/confirms/confirms.json').items[itemId] || null; } catch { return null; } // 账本尚未产生：没有任何记录
}
function f_statusOf(f, itemId) {
  return f_readJson(f, `runtime/status/${itemId}.json`);
}
function f_lockOf(f, itemId) {
  try { return f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/.locks/${itemId}.lock`); } catch { return null; }
}
function f_holdOf(f, itemId) {
  try { return f_readJson(f, 'runtime/holds/holds.json').items?.[itemId] || null; } catch { return null; }
}

// ---------- 装配：把条目带到指定现场（只调用真实入口；断言仅校验装配用到的前置接口） ----------
// 现场 A：已接受条目 + 一条「已确认续跑」的分析记录
async function f_confirmedAnalysisBoard(t, items) {
  const f = await i_openBoard(t, i_boardData({ items }));
  // REQ-20261201-012：loop 世界领取即开一轮，不再有 refine create。
  const run = await f_agent.json(['refine', 'next', '--by', 'plan-close-repro']);
  await f_agent.call(['refine', 'hold', run.runId, '--reason', '需求歧义', '--question', f_QUESTION]);
  await f_answerAndContinue(f, run.itemId, '采用方案 A');
  return { f, run };
}
// 现场 B：已接受条目 + 一条「待人工确认」（未作答）的分析记录
async function f_waitingAnalysisBoard(t, items, by = 'waiting-repro') {
  const f = await i_openBoard(t, i_boardData({ items }));
  // REQ-20261201-012：loop 世界领取即开一轮，不再有 refine create。
  const run = await f_agent.json(['refine', 'next', '--by', by]);
  await f_agent.call(['refine', 'hold', run.runId, '--reason', '需求歧义', '--question', f_QUESTION]);
  return { f, run };
}
// 现场 C：开发中条目 + 活动分析记录（已接受时领取分析运行 → 人工先置为已计划 → 分析声明挂起 → 认领）
async function f_inProgressWithAnalysis(t, { answer }) {
  const target = i_item(1, { status: 'accepted', description: '待补充' });
  const f = await i_openBoard(t, i_boardData({ items: [target] }));
  // REQ-20261201-012：loop 世界领取即开一轮，不再有 refine create。
  const run = await f_agent.json(['refine', 'next', '--by', 'back-plan-repro']);
  await i_createHumanTerminal({ projectRoot: i_PROJECT_ROOT }).call(['status', target.id, 'planned']);
  await f_agent.call(['refine', 'hold', run.runId, '--reason', '需求歧义', '--question', f_QUESTION]);
  if (answer) await f_answerAndContinue(f, target.id, answer);
  await f_agent.call(['claim', target.id, '--by', 'dev-worker']);
  return { f, run, target };
}
// 人工在任务页「作答并确认继续」的后端操作（答案齐备后记录进入 confirmed）
async function f_answerAndContinue(f, itemId, answer) {
  const answered = await f.environment.http.request('POST', `/api/confirms/${itemId}/answer`, {
    answers: [{ q: 'q1', text: answer }],
  });
  assert.equal(answered.status, 200, `人工作答应成功（回包：${JSON.stringify(answered.json)}）`);
  const continued = await f.environment.http.request('POST', `/api/confirms/${itemId}/continue`, {
    version: f_confirmOf(f, itemId).questionsVersion,
  });
  assert.equal(continued.status, 200, `确认并继续应成功（回包：${JSON.stringify(continued.json)}）`);
}
// 人工把条目移入已计划（看板「移入计划」按钮的后端端点）
function f_moveToPlan(f, itemId) {
  return f.environment.http.request('POST', `/api/item/${itemId}/status`, { to: 'planned' });
}
// 等页面提示条出现并返回其文字（超时交给断言报告，不吞掉结论）
async function f_toastText(f) {
  const toast = f.page.locator(i_SEL.toast);
  await toast.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  return (await toast.textContent()) ?? '';
}
// 拒绝后的「无附带变化」核对由用例本体断言逐字段进行（见 f_rejectedObservations 的使用处）
function f_rejectedObservations(f, itemId) {
  return { status: f_statusOf(f, itemId), lock: f_lockOf(f, itemId), record: f_confirmOf(f, itemId) };
}

/**
 * 场景：分析问题已作答并确认续跑，人工不等分析收尾，直接在看板把条目移入已计划。
 * 输入：【文件】一条已接受需求；【Agent】领取后声明分析挂起；【接口】作答、确认继续、移入已计划。
 * 预期：条目变为已计划且历史留痕保留；确认记录由「已确认续跑」变为「随完成闭环」，事件流说明是
 * 随进入已计划闭环，之前的问题与答案原样保留可追溯。
 * 单号：BUG-20261128-004（EXPECT-01，SC-01；当前实现记录停在 confirmed 属预期红灯）。
 */
test('看板移入已计划后已确认续跑的分析记录随计划闭环', async function test_看板移入已计划后已确认续跑的分析记录随计划闭环(t) {
  const target = i_item(1, { status: 'accepted', description: '待补充' });
  const { f } = await f_confirmedAnalysisBoard(t, [target]);
  const baseline = f_confirmOf(f, target.id);
  assert.equal(baseline.state, 'confirmed', '前置：确认后记录应处于已确认续跑');
  assert.equal(f_statusOf(f, target.id).status, 'accepted', '前置：条目应仍为已接受');
  const eventsBefore = baseline.events.length;

  const moved = await f_moveToPlan(f, target.id);

  assert.equal(moved.status, 200, `移入已计划应成功（回包：${JSON.stringify(moved.json)}）`);
  const status = f_statusOf(f, target.id);
  assert.equal(status.status, 'planned', '条目应变为已计划');
  assert.equal(status.history.at(-1).from, 'accepted', '状态历史应记录从已接受流转');
  assert.equal(status.history.at(-1).to, 'planned', '状态历史应记录流转到已计划');
  const record = f_confirmOf(f, target.id);
  assert.ok(record, '闭环是更新记录状态，不得删除记录');
  assert.equal(record.state, 'closed-done', '移入已计划后分析记录不得停留在已确认续跑');
  assert.equal(record.kind, 'analyze', '闭环不得改变记录类别');
  assert.equal(record.events.length, eventsBefore + 1, '进入已计划应恰好追加一条闭环事件');
  assert.equal(record.events.at(-1).kind, 'closed-done', '事件流末尾应记录闭环');
  assert.match(record.events.at(-1).note, /已计划/, '闭环事件应说明是随进入已计划而闭环');
  assert.equal(record.questions[0].text, f_QUESTION, '闭环不得丢失问题清单');
  assert.equal(record.questions[0].answer, '采用方案 A', '闭环不得丢失人工已答内容');
  assert.deepEqual(record.events.slice(0, eventsBefore), baseline.events, '闭环不得改写既有事件');
});

/**
 * 场景：同 SC-01，但人工在终端执行 atb status <ID> planned。
 * 输入：【命令】终端人工置为已计划；【命令】atb confirm list / list --all / show 查看结果。
 * 预期：与看板入口结果一致——记录闭环；默认清单不再列出该条目，「全部」清单仍可查到，
 * 详情显示「随完成闭环」且带闭环事件留痕。
 * 单号：BUG-20261128-004（EXPECT-01，SC-02；当前实现记录停在 confirmed 属预期红灯）。
 */
test('终端置为已计划后分析记录闭环且确认清单不再列出', async function test_终端置为已计划后分析记录闭环且确认清单不再列出(t) {
  const target = i_item(1, { status: 'accepted', description: '待补充' });
  const { f } = await f_confirmedAnalysisBoard(t, [target]);
  assert.equal(f_confirmOf(f, target.id).state, 'confirmed', '前置：确认后记录应处于已确认续跑');

  const moved = await i_createHumanTerminal({ projectRoot: i_PROJECT_ROOT }).run(['status', target.id, 'planned']);

  assert.equal(moved.code, 0, `终端置为已计划应成功（输出：${moved.err || moved.out}）`);
  assert.equal(f_statusOf(f, target.id).status, 'planned', '条目应变为已计划');
  assert.equal(f_confirmOf(f, target.id).state, 'closed-done', '移入已计划后分析记录不得停留在已确认续跑');
  const active = await f_agent.json(['confirm', 'list']);
  assert.ok(!active.items.some((c) => c.itemId === target.id), '默认确认清单不得再列出已闭环记录');
  const all = await f_agent.json(['confirm', 'list', '--all']);
  assert.ok(all.items.some((c) => c.itemId === target.id && c.state === 'closed-done'), '全部清单应保留该记录且状态为随完成闭环');
  const detail = await f_agent.json(['confirm', 'show', target.id]);
  assert.equal(detail.stateLabel, '随完成闭环', '详情应显示状态为随完成闭环');
  assert.equal(detail.blockTypeLabel, '待人工确认分析', '闭环不得改变记录的业务类别');
  assert.ok(detail.events.some((e) => e.kind === 'closed-done'), '详情事件留痕应有闭环记录');
});

/**
 * 场景：条目开发中，仍带着一条「已确认续跑」的分析记录，人工在终端退回已计划。
 * 输入：【命令】认领进入开发中；人工 atb status <ID> planned 退回已计划。
 * 预期：条目回到已计划、认领人与认领锁按既有规则清理；分析记录同步闭环，答案保留。
 * 单号：BUG-20261128-004（EXPECT-01 退回已计划分支，SC-03；当前实现记录停在 confirmed 属预期红灯）。
 */
test('开发中退回已计划后已确认续跑的分析记录随计划闭环', async function test_开发中退回已计划后已确认续跑的分析记录随计划闭环(t) {
  const { f, target } = await f_inProgressWithAnalysis(t, { answer: '采用方案 A' });
  assert.equal(f_statusOf(f, target.id).status, 'in-progress', '前置：条目应已进入开发中');
  assert.equal(f_confirmOf(f, target.id).state, 'confirmed', '前置：确认后记录应处于已确认续跑');

  const back = await i_createHumanTerminal({ projectRoot: i_PROJECT_ROOT }).run(['status', target.id, 'planned']);

  assert.equal(back.code, 0, `退回已计划应成功（输出：${back.err || back.out}）`);
  const status = f_statusOf(f, target.id);
  assert.equal(status.status, 'planned', '条目应回到已计划');
  assert.equal(status.owner, null, '退回已计划应清空认领人（既有规则不变）');
  assert.equal(f_lockOf(f, target.id), null, '退回已计划应释放认领锁（既有规则不变）');
  const record = f_confirmOf(f, target.id);
  assert.equal(record.state, 'closed-done', '退回已计划后分析记录不得停留在已确认续跑');
  assert.equal(record.questions[0].answer, '采用方案 A', '闭环不得丢失人工已答内容');
});

/**
 * 场景：任务页「待人工确认」里有一条已确认续跑的分析卡片，人工在看板详情页点「移入计划」。
 * 输入：【文件】一条已接受需求；【Agent】领取并声明挂起；【接口】作答确认；打开任务页看到卡片；
 * 回到需求页在详情里点「移入计划」，再打开任务页。
 * 预期：移入前卡片可见；移入后默认清单不再显示该卡片，页面无报错。
 * 单号：BUG-20261128-004（EXPECT-01 面板部分，SC-04；当前实现卡片持续显示属预期红灯）。
 */
test('看板详情页移入计划后任务页不再显示该待人工确认卡片', async function test_看板详情页移入计划后任务页不再显示该待人工确认卡片(t) {
  const target = i_item(1, { status: 'accepted', description: '待补充' });
  const { f } = await f_confirmedAnalysisBoard(t, [target]);
  const card = f.page.locator(`[data-confirm-card="${target.id}"]`);
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await card.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  assert.equal(await card.count(), 1, '前置：移入前任务页应显示该条确认卡片');

  await f.page.getByRole('button', { name: '需求', exact: true }).click();
  await i_lane(f, 'accepted');
  await i_openItem(f, target.id);
  await f.page.locator(i_drawerAct('planned')).click();
  await f.page.locator(i_SEL.toast).filter({ hasText: target.id }).waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});

  assert.equal(f_statusOf(f, target.id).status, 'planned', '点击移入计划后条目应变为已计划');
  assert.doesNotMatch(await f_toastText(f), /失败|不能|拒绝|未答/, '成功流转不应出现失败提示');
  assert.equal(f_confirmOf(f, target.id).state, 'closed-done', '移入已计划后分析记录不得停留在已确认续跑');
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await card.waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
  assert.equal(await card.count(), 0, '移入已计划后任务页不应继续显示该卡片');
  const listed = await f.environment.http.request('GET', '/api/confirms');
  assert.ok(!listed.json.items.some((c) => c.itemId === target.id), '默认确认清单不得再包含已闭环记录');
});

// ===================== EXPECT-02 既有闭环路径与不相关记录保持不变 =====================

/**
 * 场景：两条需求都有已确认续跑的分析记录，人工只把其中一条移入已计划。
 * 输入：【文件】两条已接受需求；【Agent】分别领取并声明挂起；【接口】两条都作答确认，只移入 A。
 * 预期：A 的记录闭环，B 的记录与条目状态保持不变。
 * 单号：BUG-20261128-004（EXPECT-02，SC-05；当前实现 A 记录停在 confirmed 属预期红灯）。
 */
test('移入已计划只闭环本条目的分析记录', async function test_移入已计划只闭环本条目的分析记录(t) {
  const first = i_item(1, { status: 'accepted', description: '待补充' });
  const second = i_item(2, { status: 'accepted', description: '待补充' });
  const f = await i_openBoard(t, i_boardData({ items: [first, second] }));
  // REQ-20261201-012：loop 世界领取即开一轮，不再有 refine create。
  const runA = await f_agent.json(['refine', 'next', '--by', 'isolate-a']);
  const runB = await f_agent.json(['refine', 'next', '--by', 'isolate-b']);
  assert.equal(runA.itemId, first.id, '第一个会话应领取 A');
  assert.equal(runB.itemId, second.id, '第二个会话应领取 B');
  await f_agent.call(['refine', 'hold', runA.runId, '--reason', '需求歧义', '--question', 'A 采用哪种方案？']);
  await f_agent.call(['refine', 'hold', runB.runId, '--reason', '信息不足', '--question', 'B 补充哪个字段？']);
  await f_answerAndContinue(f, first.id, '采用方案 A');
  await f_answerAndContinue(f, second.id, '补充字段 B');
  const untouchedRecord = f_confirmOf(f, second.id);
  const untouchedStatus = f_statusOf(f, second.id);

  const moved = await f_moveToPlan(f, first.id);

  assert.equal(moved.status, 200, `移入已计划应成功（回包：${JSON.stringify(moved.json)}）`);
  assert.equal(f_confirmOf(f, first.id).state, 'closed-done', '被移入计划的条目记录应闭环');
  assert.deepEqual(f_confirmOf(f, second.id), untouchedRecord, '未参与操作的条目确认记录不得有任何变化');
  assert.deepEqual(f_statusOf(f, second.id), untouchedStatus, '未参与操作的条目状态不得变化');
});

/**
 * 场景：条目已是已计划且记录已闭环，人工再次提交移入已计划（重复操作）。
 * 输入：【接口】对已计划条目重复 POST 移入已计划。
 * 预期：请求成功且报告状态未变化，闭环记录不多出重复事件，状态历史不追加。
 * 单号：BUG-20261128-004（EXPECT-02 重复闭环不报错不重复写事件，SC-06）。
 */
test('重复移入已计划不重复闭环', async function test_重复移入已计划不重复闭环(t) {
  const target = i_item(1, { status: 'accepted', description: '待补充' });
  const { f } = await f_confirmedAnalysisBoard(t, [target]);
  const first = await f_moveToPlan(f, target.id);
  assert.equal(first.status, 200, '首次移入已计划应成功');
  const closed = f_confirmOf(f, target.id);
  assert.equal(closed.state, 'closed-done', '前置：首次移入后记录应已闭环');
  const historyLength = f_statusOf(f, target.id).history.length;

  const again = await f_moveToPlan(f, target.id);

  assert.equal(again.status, 200, `重复移入应成功（回包：${JSON.stringify(again.json)}）`);
  assert.deepEqual(f_confirmOf(f, target.id), closed, '重复操作不得改动已闭环记录');
  assert.equal(f_statusOf(f, target.id).history.length, historyLength, '重复操作不得追加状态历史');
});

/**
 * 场景：人工移入已计划后，原分析运行才以失败收尾。
 * 输入：【Agent】记录已随计划闭环后执行 refine fail。
 * 预期：收尾被受理；已闭环记录不被改写、不追加事件（失败收尾不闭环、也不「复活」记录的既有口径不变）。
 * 单号：BUG-20261128-004（EXPECT-02，SC-07；当前实现记录停在 confirmed 属预期红灯）。
 */
test('记录随计划闭环后分析运行失败收尾不改写该记录', async function test_记录随计划闭环后分析运行失败收尾不改写该记录(t) {
  const target = i_item(1, { status: 'accepted', description: '待补充' });
  const { f, run } = await f_confirmedAnalysisBoard(t, [target]);
  const moved = await f_moveToPlan(f, target.id);
  assert.equal(moved.status, 200, '移入已计划应成功');
  const closed = f_confirmOf(f, target.id);
  assert.equal(closed.state, 'closed-done', '前置：移入已计划后记录应已闭环');

  const failed = await f_agent.run(['refine', 'fail', run.runId, '--reason', '人工已直接排期']);

  assert.equal(failed.code, 0, `失败回执应被受理（输出：${failed.err || failed.out}）`);
  assert.deepEqual(f_confirmOf(f, target.id), closed, '失败收尾不得改写已随计划闭环的记录');
});

// ===================== EXPECT-03 未作答的记录阻止条目进入已计划 =====================

/**
 * 场景：分析问题还没作答，人工在终端把条目置为已计划。
 * 输入：【文件】一条已接受需求；【Agent】领取后声明分析挂起（未作答）；【命令】atb status <ID> planned。
 * 预期：命令报错退出且退出码非 0，提示先作答；条目仍是已接受，记录仍是待人工确认，答案不被代填。
 * 单号：BUG-20261128-004（EXPECT-03，SC-08；当前实现放行并留下 waiting 记录属预期红灯）。
 */
test('未作答的分析记录阻止终端置为已计划且不留附带变化', async function test_未作答的分析记录阻止终端置为已计划且不留附带变化(t) {
  const target = i_item(1, { status: 'accepted', description: '待补充' });
  const { f } = await f_waitingAnalysisBoard(t, [target]);
  const before = f_rejectedObservations(f, target.id);
  assert.equal(before.record.state, 'waiting', '前置：记录应处于待人工确认');
  assert.equal(before.status.status, 'accepted', '前置：条目应为已接受');

  const moved = await i_createHumanTerminal({ projectRoot: i_PROJECT_ROOT }).run(['status', target.id, 'planned']);

  assert.notEqual(moved.code, 0, `未作答时置为已计划应被拒绝（输出：${moved.err || moved.out}）`);
  const output = `${moved.err}${moved.out}`;
  assert.ok(output.includes(target.id), '拒绝提示应点名条目');
  assert.match(output, /作答/, '拒绝提示应说明需要先作答');
  assert.match(output, /已计划/, '拒绝提示应说明被拒绝的是进入已计划');
  const after = f_rejectedObservations(f, target.id);
  assert.equal(after.status.status, 'accepted', '条目应保持已接受');
  assert.deepEqual(after.status, before.status, '被拒绝时条目状态文件不得有任何变化');
  assert.equal(after.lock, before.lock, '被拒绝时认领锁不得变化');
  assert.equal(after.record.state, 'waiting', '被拒绝时记录不得被闭环');
  assert.equal(after.record.questions[0].answer, null, '系统不得代替人工作答');
  assert.deepEqual(after.record, before.record, '被拒绝时确认记录（状态、问题、作答进度、事件）不得有任何变化');
});

/**
 * 场景：同 SC-08，但人工在看板详情页点「移入计划」。
 * 输入：【界面】需求页已接受档打开详情，点「移入计划」。
 * 预期：页面提示条显示与终端一致的拒绝原因（点名条目、提示先作答）；条目仍是已接受；记录逐项不变。
 * 单号：BUG-20261128-004（EXPECT-03，SC-09；当前实现放行属预期红灯）。
 */
test('未作答的分析记录阻止看板移入计划并显示同样的提示', async function test_未作答的分析记录阻止看板移入计划并显示同样的提示(t) {
  const target = i_item(1, { status: 'accepted', description: '待补充' });
  const { f } = await f_waitingAnalysisBoard(t, [target]);
  const before = f_rejectedObservations(f, target.id);
  assert.equal(before.record.state, 'waiting', '前置：记录应处于待人工确认');
  await i_lane(f, 'accepted');
  await i_openItem(f, target.id);

  await f.page.locator(i_drawerAct('planned')).click();
  await f.page.locator(i_SEL.toast).filter({ hasText: target.id }).waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});

  const toast = await f_toastText(f);
  assert.ok(toast.includes(target.id), `页面提示应点名条目（提示：${toast}）`);
  assert.match(toast, /作答/, `页面提示应说明需要先作答（提示：${toast}）`);
  const after = f_rejectedObservations(f, target.id);
  assert.equal(after.status.status, 'accepted', '条目应保持已接受');
  assert.deepEqual(after.status, before.status, '被拒绝时条目状态文件不得有任何变化');
  assert.equal(after.lock, before.lock, '被拒绝时认领锁不得变化');
  assert.deepEqual(after.record, before.record, '被拒绝时确认记录不得有任何变化');
});

/**
 * 场景：只保存了作答草稿、还没点「确认并继续」，记录仍是待人工确认，人工在终端置为已计划。
 * 输入：【接口】作答（不确认继续）；【命令】atb status <ID> planned。
 * 预期：同 SC-08 被拒绝；草稿原样保留，不被当成已确认，也不丢失。
 * 单号：BUG-20261128-004（EXPECT-03 边界，SC-10；当前实现放行属预期红灯）。
 */
test('仅有作答草稿未确认继续时仍阻止置为已计划', async function test_仅有作答草稿未确认继续时仍阻止置为已计划(t) {
  const target = i_item(1, { status: 'accepted', description: '待补充' });
  const { f } = await f_waitingAnalysisBoard(t, [target], 'draft-repro');
  const answered = await f.environment.http.request('POST', `/api/confirms/${target.id}/answer`, {
    answers: [{ q: 'q1', text: '草稿：倾向方案 A' }],
  });
  assert.equal(answered.status, 200, '保存草稿应成功');
  const before = f_rejectedObservations(f, target.id);
  assert.equal(before.record.state, 'waiting', '前置：只保存草稿时记录仍是待人工确认');

  const moved = await i_createHumanTerminal({ projectRoot: i_PROJECT_ROOT }).run(['status', target.id, 'planned']);

  assert.notEqual(moved.code, 0, `未确认继续时置为已计划应被拒绝（输出：${moved.err || moved.out}）`);
  assert.match(`${moved.err}${moved.out}`, /作答/, '拒绝提示应说明需要先完成作答确认');
  const after = f_rejectedObservations(f, target.id);
  assert.equal(after.status.status, 'accepted', '条目应保持已接受');
  assert.deepEqual(after.status, before.status, '被拒绝时条目状态文件不得有任何变化');
  assert.equal(after.record.state, 'waiting', '草稿不得被当成已确认续跑');
  assert.equal(after.record.questions[0].answer, '草稿：倾向方案 A', '被拒绝时草稿不得丢失');
  assert.deepEqual(after.record, before.record, '被拒绝时确认记录不得有任何变化');
});

/**
 * 场景：条目开发中，带着一条未作答的分析记录，人工在终端退回已计划。
 * 输入：【命令】atb status <ID> planned（开发中 → 已计划）。
 * 预期：同 SC-08 被拒绝；条目仍是开发中，认领人与认领锁不变，记录逐项不变。
 * 单号：BUG-20261128-004（EXPECT-03 退回已计划入口，SC-11；当前实现放行属预期红灯）。
 */
test('未作答的分析记录阻止开发中退回已计划', async function test_未作答的分析记录阻止开发中退回已计划(t) {
  const { f, target } = await f_inProgressWithAnalysis(t, { answer: null });
  const before = f_rejectedObservations(f, target.id);
  assert.equal(before.record.state, 'waiting', '前置：记录应处于待人工确认');
  assert.equal(before.status.status, 'in-progress', '前置：条目应已进入开发中');
  assert.ok(before.lock, '前置：开发中条目应持有认领锁');

  const back = await i_createHumanTerminal({ projectRoot: i_PROJECT_ROOT }).run(['status', target.id, 'planned']);

  assert.notEqual(back.code, 0, `未作答时退回已计划应被拒绝（输出：${back.err || back.out}）`);
  assert.match(`${back.err}${back.out}`, /作答/, '拒绝提示应说明需要先作答');
  const after = f_rejectedObservations(f, target.id);
  assert.equal(after.status.status, 'in-progress', '条目应保持开发中');
  assert.equal(after.status.owner, before.status.owner, '被拒绝时认领人不得变化');
  assert.deepEqual(after.status, before.status, '被拒绝时条目状态文件不得有任何变化');
  assert.equal(after.lock, before.lock, '被拒绝时认领锁不得变化');
  assert.deepEqual(after.record, before.record, '被拒绝时确认记录不得有任何变化');
});

/**
 * 场景：条目开发中，同时有一条未作答的分析记录和一条已答完的待人工决策，人工执行复工。
 * 输入：【Agent】hold declare 声明决策问题；【命令】hold answer 答完决策；【命令】atb hold resume 复工。
 * 预期：复工不得绕过拦截——命令报错退出；条目仍是开发中，认领人与认领锁不变；决策记录仍是
 * 待人工决策（已答内容保留）；分析记录逐项不变。之后人工补答分析问题并确认继续，再复工即成功，
 * 条目回到已计划且分析记录闭环。
 * 单号：BUG-20261128-004（EXPECT-03 复工不得绕过，SC-12；当前实现直接复工成功属预期红灯）。
 */
test('未作答的分析记录阻止待人工决策复工且补答后可复工', async function test_未作答的分析记录阻止待人工决策复工且补答后可复工(t) {
  const { f, target } = await f_inProgressWithAnalysis(t, { answer: null });
  await f_agent.call(['hold', 'declare', target.id, '--question', '接口字段用哪种命名？', '--reason', '实现受阻', '--by', 'dev-worker']);
  await i_createHumanTerminal({ projectRoot: i_PROJECT_ROOT }).call(['hold', 'answer', target.id, '--q', 'q1', '--text', '用驼峰命名', '--by', 'human']);
  const before = f_rejectedObservations(f, target.id);
  const hold = f_holdOf(f, target.id);
  assert.equal(before.record.state, 'waiting', '前置：分析记录应处于待人工确认');
  assert.equal(before.status.status, 'in-progress', '前置：条目应已进入开发中');
  assert.equal(hold?.state, 'holding', '前置：决策记录应仍是待人工决策（已答未复工）');

  const resumed = await i_createHumanTerminal({ projectRoot: i_PROJECT_ROOT }).run(['hold', 'resume', target.id, '--by', 'human']);

  assert.notEqual(resumed.code, 0, `有未作答分析记录时复工应被拒绝（输出：${resumed.err || resumed.out}）`);
  assert.match(`${resumed.err}${resumed.out}`, /作答/, '拒绝提示应说明需要先作答');
  const after = f_rejectedObservations(f, target.id);
  assert.equal(after.status.status, 'in-progress', '被拒绝时条目应保持开发中');
  assert.deepEqual(after.status, before.status, '被拒绝时条目状态文件不得有任何变化');
  assert.equal(after.lock, before.lock, '被拒绝时认领锁不得变化');
  assert.deepEqual(after.record, before.record, '被拒绝时确认记录不得有任何变化');
  assert.deepEqual(f_holdOf(f, target.id), hold, '被拒绝时决策记录不得变化（已答内容保留）');

  await f_answerAndContinue(f, target.id, '采用方案 A');
  const retried = await i_createHumanTerminal({ projectRoot: i_PROJECT_ROOT }).run(['hold', 'resume', target.id, '--by', 'human']);

  assert.equal(retried.code, 0, `补答确认后复工应成功（输出：${retried.err || retried.out}）`);
  assert.equal(f_statusOf(f, target.id).status, 'planned', '复工后条目应回到已计划');
  assert.equal(f_lockOf(f, target.id), null, '复工成功应释放认领锁（既有规则不变）');
  assert.equal(f_holdOf(f, target.id)?.state, 'resumed', '复工成功后决策记录应为已复工（既有规则不变）');
  const closed = f_confirmOf(f, target.id);
  assert.equal(closed.state, 'closed-done', '复工回到已计划后已确认续跑的分析记录应闭环');
  assert.equal(closed.questions[0].answer, '采用方案 A', '闭环不得丢失人工已答内容');
});

// ===================== 护栏（既有行为，不登记为红灯用例） =====================

/**
 * 场景：条目没有分析类确认记录时，移入已计划不产生新记录（EXPECT-04 既有行为，护栏用例不计入红灯）。
 * 输入：【数据】一个已接受条目（无分析类确认记录）；【界面】把该条目移入已计划。
 * 预期：移入成功且条目状态 planned；不凭空产生确认记录。
 * 单号：BUG-20261128-004。
 */
test('没有分析记录的条目移入已计划不产生确认记录', async function test_没有分析记录的条目移入已计划不产生确认记录(t) {
  const target = i_item(1, { status: 'accepted', description: '待补充' });
  const f = await i_openBoard(t, i_boardData({ items: [target] }));

  const moved = await f_moveToPlan(f, target.id);

  assert.equal(moved.status, 200, '移入已计划应成功');
  assert.equal(f_statusOf(f, target.id).status, 'planned', '条目应变为已计划');
  assert.equal(f_confirmOf(f, target.id), null, '不得凭空产生确认记录');
});
