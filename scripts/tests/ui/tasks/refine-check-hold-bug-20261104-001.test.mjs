// BUG-20261104-001：完善队列 refine check 与 refine next 对「待人工确认分析」挂起的判定口径
// 一致性（黑盒）。断言口径：用户与调度员可见的业务事实——check 的 nextAction/notice 与 next
// 的停止提示必须同源同文案（确认账本 waiting 记录为唯一事实源），check 不得改写批次账本。
// 驱动边界：真实 atb CLI（refine create/next/hold/pause/check/abort，经 bin 声明入口）；人工
// 确认闭环与条目驳回经看板共享服务生产 HTTP 接口（/api/confirms/<id>/answer|continue、
// /api/item/<id>/status——任务页同名操作的后端端点）。独立观测：确认账本、批次账本、运行账本
// 直接读文件核对，不用业务返回值互相印证。世界为 lite 内存卷（i_openBoard 装配，不触真实数据）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_openBoard, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent, i_hookPluginRoot } from '../../lib/mock-agent.mjs';

// 源码夹具先于内存卷装配准备（mock-agent 既有契约：钩子临时根须在文件卷 mock 前落真盘）。
i_hookPluginRoot();
const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });

// ---------- 读账本（独立观测）：不经被测业务函数 ----------
function f_confirmOf(f, itemId) {
  return JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/confirms.json`)).items[itemId];
}
function f_batchOf(f, batchId) {
  return JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/refine/batches/${batchId}/batch.json`));
}
function f_runOf(f, runId) {
  return JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/refine/runs/${runId}/run.json`));
}
// 批次判定相关字段的快照（check 前后对比；lastActivityAt 等维护字段不计）
function f_batchVerdict(batch) {
  return {
    status: batch.status,
    pauseRequested: Boolean(batch.pauseRequested),
    abortRequested: Boolean(batch.abortRequested),
    aborted: Boolean(batch.aborted),
    currentRunId: batch.currentRunId ?? null,
    candidates: (batch.candidates || []).map((c) => c.id),
  };
}

/**
 * 场景：清除暂停标志后，仍须按等待人工确认记录阻止调度，不让前置文案红灯遮住核心判定。
 * 输入：【文件】两条已接受需求；【Agent】领取 A、声明需求歧义挂起、清标志后领取与核对。
 * 预期：领取拒绝，核对 stop 且与领取提示一致；核对不改批次，A 保持已接受。
 * 单号：BUG-20261104-001（EXPECT-01，SC-07）。
 */
test('清除暂停标志后仍以确认账本阻止派发', async function test_清除暂停标志后仍以确认账本阻止派发(t) {
  const first = i_item(1, { status: 'accepted', description: '待补充' });
  const second = i_item(2, { status: 'accepted', description: '待补充' });
  const f = await i_openBoard(t, i_boardData({ items: [first, second] }));
  await f_agent.json(['refine', 'create']);
  const run = await f_agent.json(['refine', 'next', '--by', 'clear-flag-repro']);
  assert.equal(run.itemId, first.id, '初始应领取第一条需求');
  await f_agent.call(['refine', 'hold', run.runId, '--reason', '需求歧义', '--question', '采用哪种方案？']);
  await f_agent.call(['refine', 'pause', '--off']);
  assert.equal(f_confirmOf(f, first.id).state, 'waiting', '清除标志后确认记录仍须等待人工');
  const before = f_batchVerdict(f_batchOf(f, run.batchId));
  assert.equal(before.pauseRequested, false, '本场景必须先清除暂停标志');
  const next = await f_agent.run(['refine', 'next', '--by', 'clear-flag-repro-b']);
  assert.notEqual(next.code, 0, '尚未确认时领取仍须拒绝');
  assert.match(next.err, /分析队列挂起：/, '领取应报告分析挂起');
  const check = await f_agent.json(['refine', 'check']);
  assert.equal(check.nextAction, 'stop', '暂停标志已清但确认仍 waiting 时核对必须停止派发');
  assert.match(check.notice, new RegExp(`^分析队列挂起：${first.id} 待人工确认分析（需求歧义）`), '核对须说明阻塞条目及原因');
  assert.ok(next.err.includes(check.notice), '核对提示必须与领取拒绝提示逐字一致');
  assert.deepEqual(f_batchVerdict(f_batchOf(f, run.batchId)), before, '只读核对不得改变批次判定字段');
  const status = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${first.id}.json`));
  assert.equal(status.status, 'accepted', '分析挂起期间条目仍应已接受');
});

/**
 * 场景：真实 hold 声明后人工清掉暂停标志（确认未闭环），核对与领取必须同报挂起。
 * 输入：【文件】两条已接受未完善需求；【Agent】领取 A、hold 声明挂起、清标志后 check 与 next。
 * 预期：标志在时 check 即用「分析队列挂起」文案；清标志后 check 返回 stop 且 notice 与 next 输出
 * 逐字一致（指明 A 与原因、指向任务页确认入口）；check 不改写批次账本（状态与标志保持）。
 * 单号：BUG-20261104-001（EXPECT-01，SC-01；当前实现 check 误报 continue 属预期红灯）。
 */
test('挂起清标志后核对与领取同报挂起', async function test_挂起清标志后核对与领取同报挂起(t) {
  // 输入：两条已接受未完善需求（A 领取并挂起，B 撑起「还有剩余」盘点）
  const first = i_item(1, { status: 'accepted', description: '待补充' });
  const second = i_item(2, { status: 'accepted', description: '待补充' });
  const f = await i_openBoard(t, i_boardData({ items: [first, second] }));
  await f_agent.json(['refine', 'create']);
  const run = await f_agent.json(['refine', 'next', '--by', 'hold-repro']);
  assert.equal(run.itemId, first.id, '应先领取条目 A');

  // 输入：真实声明挂起（写确认账本 + 暂停批次）
  await f_agent.call(['refine', 'hold', run.runId, '--reason', '需求歧义', '--question', '采用哪种方案？']);
  const declared = f_confirmOf(f, first.id);
  assert.equal(declared.kind, 'analyze', '声明后应落分析确认记录');
  assert.equal(declared.state, 'waiting', '声明后确认记录应为等待人工');
  const batchOnHold = f_batchOf(f, run.batchId);
  assert.equal(batchOnHold.pauseRequested, true, '声明挂起应伴随批次暂停标志');
  assert.equal(batchOnHold.status, 'paused', '声明挂起后批次应为已暂停');

  // 预期 1：标志还在时 check 也用挂起文案（与 next 统一，不再说「分析队列已暂停」）
  const checkOnHold = await f_agent.json(['refine', 'check']);
  assert.equal(checkOnHold.nextAction, 'stop', '挂起期间核对不得放行');
  assert.match(checkOnHold.notice, /^分析队列挂起：/, '标志在时核对文案应与领取入口统一为挂起');

  // 输入：人工「暂停→恢复」清掉标志（确认仍未闭环）
  await f_agent.call(['refine', 'pause', '--off']);
  assert.equal(f_batchOf(f, run.batchId).pauseRequested, false, '恢复操作应清掉暂停标志');
  assert.equal(f_confirmOf(f, first.id).state, 'waiting', '清标志不得闭环确认记录');

  // 预期 2：清标志后 check 仍如实报挂起（修复目标；当前实现误报 continue）
  const before = f_batchVerdict(f_batchOf(f, run.batchId));
  const check = await f_agent.json(['refine', 'check']);
  assert.equal(check.nextAction, 'stop', '确认未闭环时核对不得继续派发');
  assert.match(
    check.notice,
    new RegExp(`^分析队列挂起：${first.id} 待人工确认分析（需求歧义）；请到 Status Board 任务页「待人工确认」作答并确认后继续$`),
    '核对提示应指明阻塞条目、原因与任务页确认入口',
  );

  // 预期 3：next 的停止提示与 check.notice 逐字一致（同一句完整出现）
  const next = await f_agent.run(['refine', 'next', '--by', 'hold-repro-b']);
  assert.notEqual(next.code, 0, '确认未闭环时领取应被拒绝');
  assert.ok(next.err.includes(check.notice), `领取提示应与核对 notice 逐字一致（核对：「${check.notice}」，领取输出：「${next.err}」）`);

  // 预期 4：核对不改写批次账本（不置 finished、不动标志与在途登记）
  assert.deepEqual(f_batchVerdict(f_batchOf(f, run.batchId)), before, '核对前后批次判定字段应保持不变');
});

/**
 * 场景：挂起与满槽并存（标志已被人工清掉），核对不得提示等待回执补派。
 * 输入：【文件】三条已接受未完善需求；【Agent】三个会话各领取一条（在途达并行上限 3），对 C 声明
 * 挂起后清标志，再 check 与 next。
 * 预期：check 返回 stop 且 notice 命中挂起文案（指明 C），不返回「在途 3/3 等待回执」；next 同报
 * 挂起——两入口判定顺序一致（挂起先于满槽）。
 * 单号：BUG-20261104-001（EXPECT-01/EXPECT-04，SC-02；当前实现报 needs_attention 属预期红灯）。
 */
test('挂起与满槽并存时核对与领取同报挂起', async function test_挂起与满槽并存时核对与领取同报挂起(t) {
  // 输入：三条已接受未完善需求（三路领取占满并行上限）
  const items = [i_item(1, { status: 'accepted', description: '待补充' }), i_item(2, { status: 'accepted', description: '待补充' }), i_item(3, { status: 'accepted', description: '待补充' })];
  const f = await i_openBoard(t, i_boardData({ items }));
  const created = await f_agent.json(['refine', 'create']);
  const runs = [];
  for (let i = 0; i < 3; i++) {
    runs.push(await f_agent.json(['refine', 'next', '--by', `slot-${i}`]));
  }
  assert.deepEqual(runs.map((r) => r.itemId), items.map((it) => it.id), '三路应各领一条不同条目');

  // 输入：对 C（第三条）声明挂起，随后人工清掉标志（确认未闭环）
  await f_agent.call(['refine', 'hold', runs[2].runId, '--reason', '信息不足', '--question', '补充哪个字段？']);
  await f_agent.call(['refine', 'pause', '--off']);

  // 预期 1：check 与满槽语义同口径收敛为挂起 stop（当前实现误报等待回执）
  const check = await f_agent.json(['refine', 'check', '--batch', created.batchId]);
  assert.equal(check.nextAction, 'stop', '满槽且挂起未闭环时核对应停止而非引导补派');
  assert.match(check.notice, new RegExp(`^分析队列挂起：${items[2].id} 待人工确认分析（信息不足）`), '核对提示应指明挂起条目与原因');

  // 预期 2：next 同报挂起（领取口径现状即正确，回归保护）
  const next = await f_agent.run(['refine', 'next', '--by', 'slot-extra']);
  assert.notEqual(next.code, 0, '挂起未闭环时领取应被拒绝');
  assert.ok(next.err.includes(check.notice), '领取提示应与核对 notice 逐字一致');
});

/**
 * 场景：候选取空但确认未闭环，核对不得提示处理完毕、不得就地收尾批次。
 * 输入：【文件】一条已接受未完善需求；【Agent】领取并 hold（done 被拒时系统提示可改用 fail 登记）
 * → 以 fail 登记放弃（条目落终态、剩余归零，批次因挂起标志保持 paused）→ 人工 pause --off
 * （标志清、批次回 running）→ 再 check 与 next。
 * 预期：check 返回 stop 且 notice 命中挂起文案（指明该条目），不出现「本轮完善队列已处理完毕」；
 * 批次 status 保持核对前原值 running（不就地置 finished）；next 仍被挂起拦下，与 check 同报。
 * 单号：BUG-20261104-001（EXPECT-02，SC-03；当前实现报「已处理完毕」并置 finished 属预期红灯）。
 */
test('取空后遗留挂起不误报处理完毕', async function test_取空后遗留挂起不误报处理完毕(t) {
  // 输入：单条已接受未完善需求（领取挂起后以 fail 登记，候选即取空）
  const target = i_item(1, { status: 'accepted', description: '待补充' });
  const f = await i_openBoard(t, i_boardData({ items: [target] }));
  const created = await f_agent.json(['refine', 'create']);
  const run = await f_agent.json(['refine', 'next', '--by', 'drain-repro']);
  assert.equal(run.itemId, target.id, '应领取目标条目');
  await f_agent.call(['refine', 'hold', run.runId, '--reason', '需求歧义', '--question', '采用哪种方案？']);
  // 输入：挂起中放弃本次完善（fail 不闭环人工确认，确认记录保持 waiting）
  await f_agent.call(['refine', 'fail', run.runId, '--reason', '信息不足放弃']);
  assert.equal(f_runOf(f, run.runId).phase, 'failed', 'fail 回执应落失败终态');
  assert.equal(f_confirmOf(f, target.id).state, 'waiting', 'fail 登记不得闭环人工确认');
  assert.equal(f_batchOf(f, created.batchId).status, 'paused', '挂起标志在时收尾应保持已暂停');
  await f_agent.call(['refine', 'pause', '--off']);

  // 预期 1：取空 + 挂起未闭环时 check 同报挂起，不给「处理完毕」误导
  const before = f_batchVerdict(f_batchOf(f, created.batchId));
  assert.equal(before.status, 'running', '清标志后批次应回到运行中（剩余归零但未收尾）');
  const check = await f_agent.json(['refine', 'check', '--batch', created.batchId]);
  assert.equal(check.nextAction, 'stop', '遗留挂起时核对不得放行');
  assert.match(check.notice, new RegExp(`^分析队列挂起：${target.id} 待人工确认分析（需求歧义）`), '核对提示应为挂起文案');
  assert.doesNotMatch(check.notice || '', /处理完毕/, '挂起未闭环不得提示本轮已处理完毕');

  // 预期 2：核对不就地收尾批次（不置 finished、不改标志）
  assert.deepEqual(f_batchVerdict(f_batchOf(f, created.batchId)), before, '核对前后批次判定字段应保持不变');

  // 预期 3：next 与 check 同报（项目级挂起守卫拦截任何批次领取）
  const next = await f_agent.run(['refine', 'next', '--by', 'drain-repro-b']);
  assert.notEqual(next.code, 0, '遗留挂起时领取应被拒绝');
  assert.ok(next.err.includes(check.notice), '领取提示应与核对 notice 逐字一致');
});

/**
 * 场景：人工作答并确认继续后闭环恢复——核对复位、领取续跑携带答案。
 * 输入：【文件】两条已接受未完善需求；【Agent】领取 A 并 hold；【界面/接口】作答 q1 并确认继续
 * （/api/confirms/<A>/answer、/continue）；再 check 与 next。
 * 预期：闭环事实落账（记录 confirmed、运行 interrupted 重排队首、批次解除暂停）；check 恢复
 * continue 且无挂起提示；next 领取 A 本体并携带 continuation（人工答案回传）。
 * 单号：BUG-20261104-001（EXPECT-03，SC-04；闭环路径现状即正确，回归保护）。
 */
test('确认闭环后核对恢复且续跑携带答案', async function test_确认闭环后核对恢复且续跑携带答案(t) {
  // 输入：两条已接受未完善需求
  const first = i_item(1, { status: 'accepted', description: '待补充' });
  const second = i_item(2, { status: 'accepted', description: '待补充' });
  const f = await i_openBoard(t, i_boardData({ items: [first, second] }));
  const created = await f_agent.json(['refine', 'create']);
  const run = await f_agent.json(['refine', 'next', '--by', 'resume-repro']);
  await f_agent.call(['refine', 'hold', run.runId, '--reason', '需求歧义', '--question', '采用哪种方案？']);
  assert.equal(f_confirmOf(f, first.id).state, 'waiting', '声明后确认记录应为等待人工');

  // 输入：人工作答（任务页作答的后端端点）
  const answered = await f.environment.http.request('POST', `/api/confirms/${first.id}/answer`, {
    answers: [{ q: 'q1', text: '采用方案 A' }],
  });
  assert.equal(answered.status, 200, `人工作答应成功（回包：${JSON.stringify(answered.json)}）`);
  assert.equal(answered.json.ready, true, '必答齐备后面板应提示可确认');

  // 输入：人工确认并继续（version 取账本 questionsVersion，与任务页确认口径一致）
  const version = f_confirmOf(f, first.id).questionsVersion;
  const continued = await f.environment.http.request('POST', `/api/confirms/${first.id}/continue`, { version });
  assert.equal(continued.status, 200, `确认并继续应成功（回包：${JSON.stringify(continued.json)}）`);

  // 预期 1：闭环事实落账——记录 confirmed、运行 interrupted、批次解除暂停且队首重排
  assert.equal(f_confirmOf(f, first.id).state, 'confirmed', '确认后记录应离开 waiting');
  assert.equal(f_runOf(f, run.runId).phase, 'interrupted', '声明运行应落 interrupted 留痕');
  const batch = f_batchOf(f, created.batchId);
  assert.equal(batch.pauseRequested, false, '确认闭环应解除队列暂停');
  assert.equal((batch.candidates || [])[0].id, first.id, '确认续跑条目应重排队首');
  assert.equal(batch.retryItems[first.id], run.runId, '确认续跑应标记重试领取');

  // 预期 2：check 复位——不再残留挂起提示
  const check = await f_agent.json(['refine', 'check', '--batch', created.batchId]);
  assert.equal(check.nextAction, 'continue', '闭环后核对应恢复可补派');
  assert.doesNotMatch(check.notice || '', /待人工确认分析/, '闭环后核对不得残留挂起提示');

  // 预期 3：next 优先领取队首续跑条目，人工答案随领取回传
  const resumed = await f_agent.json(['refine', 'next', '--by', 'resume-repro-b']);
  assert.equal(resumed.itemId, first.id, '续跑条目应被优先领取');
  assert.equal(resumed.continuation.questions[0].answer, '采用方案 A', '人工答案应随续跑领取回传');
});

/**
 * 场景：纯人工暂停（无挂起记录）——单一暂停文案，恢复后继续派发。
 * 输入：【文件】两条已接受未完善需求；【Agent】领取 A 后暂停批次，check 与 next；恢复后再 check、next。
 * 预期：暂停期 check 返回 stop 且 notice 为单一人工暂停文案（不含「待人工确认」），next 非零并
 * 提示暂停；恢复后 check 回 continue，next 领取 B——纯暂停语义零回归。
 * 单号：BUG-20261104-001（EXPECT-04，SC-05；现状即正确，回归保护）。
 */
test('纯人工暂停单一文案恢复后可领', async function test_纯人工暂停单一文案恢复后可领(t) {
  // 输入：两条已接受未完善需求
  const first = i_item(1, { status: 'accepted', description: '待补充' });
  const second = i_item(2, { status: 'accepted', description: '待补充' });
  const f = await i_openBoard(t, i_boardData({ items: [first, second] }));
  await f_agent.json(['refine', 'create']);
  const run = await f_agent.json(['refine', 'next', '--by', 'pause-repro']);
  assert.equal(run.itemId, first.id, '应先领取条目 A');

  // 输入：人工暂停（无挂起记录的纯暂停）
  await f_agent.call(['refine', 'pause']);

  // 预期 1：暂停期 check 为单一人工暂停文案，next 被拒并提示暂停
  const check = await f_agent.json(['refine', 'check']);
  assert.equal(check.nextAction, 'stop', '纯人工暂停时核对应停止派发');
  assert.equal(check.notice, '已暂停后续领取（在途执行不受影响）', '纯暂停应保留单一人工暂停文案');
  const paused = await f_agent.run(['refine', 'next', '--by', 'pause-repro-b']);
  assert.notEqual(paused.code, 0, '人工暂停期间领取应被拒绝');
  assert.match(paused.err, /已暂停后续领取/, '领取提示应说明队列已暂停');

  // 预期 2：恢复后 check 回 continue，next 领取另一条候选
  await f_agent.call(['refine', 'pause', '--off']);
  const resumed = await f_agent.json(['refine', 'check']);
  assert.equal(resumed.nextAction, 'continue', '恢复后核对应允许补派');
  const next = await f_agent.json(['refine', 'next', '--by', 'pause-repro-b']);
  assert.equal(next.itemId, second.id, '恢复后应领取另一条候选');
});

/**
 * 场景：挂起未闭环时人工终止批次——终止提示优先，不被挂起文案覆盖。
 * 输入：【文件】一条已接受未完善需求；【Agent】领取并 hold 后终止批次，再按批次号 check。
 * 预期：check 返回 stop 且 notice 为人工终止文案（不含「待人工确认分析」）；批次 aborted=true——
 * 判定顺序保持「终止 → 挂起」。
 * 单号：BUG-20261104-001（EXPECT-04，SC-06；现状即正确，回归保护）。
 */
test('人工终止优先于挂起提示', async function test_人工终止优先于挂起提示(t) {
  // 输入：单条已接受未完善需求，领取挂起后人工终止
  const target = i_item(1, { status: 'accepted', description: '待补充' });
  const f = await i_openBoard(t, i_boardData({ items: [target] }));
  const created = await f_agent.json(['refine', 'create']);
  const run = await f_agent.json(['refine', 'next', '--by', 'abort-repro']);
  await f_agent.call(['refine', 'hold', run.runId, '--reason', '需求歧义', '--question', '采用哪种方案？']);
  await f_agent.call(['refine', 'abort']);

  // 预期：终止优先于挂起——终止文案不被挂起文案覆盖，批次保持终止态
  const check = await f_agent.json(['refine', 'check', '--batch', created.batchId]);
  assert.equal(check.nextAction, 'stop', '终止批次核对应停止派发');
  assert.match(check.notice, /任务已人工终止/, '核对提示应为人工终止文案');
  assert.doesNotMatch(check.notice || '', /待人工确认分析/, '终止优先时不得改报挂起文案');
  assert.equal(f_batchOf(f, created.batchId).aborted, true, '批次应保持人工终止终态');
});
