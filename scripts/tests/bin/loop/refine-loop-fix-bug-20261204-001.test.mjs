// BUG-20261204-001 全量用例报错修复：修复落在分析 loop（scripts/lib/refine-store.mjs）的三处回归的黑盒补充用例。
// 三处修复对应本文件三组场景：
//   · 分析 loop 核对与领取对「本轮已回执失败、未被人工重新接受」的条目同口径（不误报可补派 / 不再领取 / 计数不重复）；
//   · 分析领取顺序分三档（人工确认续跑的条目 → 尚无终态运行的新条目 → 重新接受的条目），重新接受不插队；
//   · 确认续跑的交接形态记在运行账本自身（interrupted + continuationHandoff），原运行可补记失败回执。
// 驱动边界：真实 atb CLI（refine next / fail / release / check、人工 status，经 bin 声明入口）+ 看板共享服务的生产 HTTP
// 接口（人工「作答并确认继续」）。独立观测：运行账本、分析索引、认领锁、确认账本直接读文件核对。
// 世界为 lite 内存卷（i_openBoard 装配）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_openBoard, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createHumanTerminal, i_createMockAgent, i_hookPluginRoot } from '../../lib/mock-agent.mjs';

// 源码夹具先于内存卷装配准备（mock-agent 既有契约：钩子临时根须在文件卷 mock 前落真盘）。
i_hookPluginRoot();
const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_human = () => i_createHumanTerminal({ projectRoot: i_PROJECT_ROOT });

const f_QUESTION = '采用哪种方案？';

// ---------- 读账本（独立观测）：不经被测业务函数 ----------
function f_readJson(f, relPath) {
  return JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/${relPath}`));
}
function f_runOf(f, runId) {
  return f_readJson(f, `runtime/refine/runs/${runId}/run.json`);
}
// 某条目在分析索引里的记录（领取 / 出局 / 重新接受的系统标记都落这里）
function f_stateOf(f, itemId) {
  return f_readJson(f, 'runtime/refine/states.json').items?.[itemId] || null;
}
function f_confirmOf(f, itemId) {
  try { return f_readJson(f, 'runtime/confirms/confirms.json').items[itemId] || null; } catch { return null; }
}
// 某条目的全部分析运行编号（按账本目录清点，判断有没有多产生运行记录）
function f_runIdsOf(f, itemId) {
  return f.environment.fs.listDir(`${i_BOARD_ROOT}/runtime/refine/runs`)
    .filter((name) => f_runOf(f, name).itemId === itemId).sort();
}

// 私有：种 N 条已接受需求，创建时间各不相同（领取顺序按创建时间从旧到新）。
function f_acceptedItems(count) {
  return Array.from({ length: count }, (_, index) => i_item(index + 1, {
    status: 'accepted', createdAt: `2026-10-0${index + 1}T08:00:00.000Z`,
  }));
}
function f_id(index) {
  return i_item(index + 1).id;
}
// 私有：把世界带到「第一条已领到分析运行」的现场。
async function f_claimedBoard(t, count) {
  const f = await i_openBoard(t, i_boardData({ items: f_acceptedItems(count) }));
  const run = await f_agent.json(['refine', 'next', '--by', 'qa-refine']);
  return { f, run };
}
// 人工在任务页「作答并确认继续」的后端操作（答案齐备后记录进入 confirmed，当前运行落交接形态）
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

// ===================== 分析核对与领取对「失败出局」条目同口径 =====================

/**
 * 场景：QA-01 一条已接受条目交了失败回执、人工没有重新接受，队列里还有别的可领条目。
 * 输入：【命令】refine next 领到最早的一条 → refine fail → refine check --json。
 * 预期：核对 nextAction 为 continue（不得误报本轮处理完毕）；计数 failed 为 1、remaining 为其余条目数。
 * 单号：BUG-20261204-001。
 */
test('QA-01 有失败出局条目且仍有可领条目时分析核对报可补派', async function test_QA_01_失败出局后仍有可领条目时核对报可补派(t) {
  const { f, run } = await f_claimedBoard(t, 2);
  const failed = await f_agent.run(['refine', 'fail', run.runId, '--reason', '规格自相矛盾，无法完善']);
  assert.equal(failed.code, 0, `失败回执应成功：${failed.err || failed.out}`);
  assert.equal(f_runOf(f, run.runId).phase, 'failed', '前置：运行应记为失败');

  const check = await f_agent.json(['refine', 'check']);

  assert.equal(check.nextAction, 'continue', `队列里还有可领条目时应报可补派：${JSON.stringify(check)}`);
  assert.equal(check.counts.failed, 1, '失败终态应计 1');
  assert.equal(check.counts.remaining, 1, '失败出局条目不计入待处理，待处理应只剩另一条');
  assert.equal(check.counts.total, 2, '总数应与条目数一致');
});

/**
 * 场景：QA-02 失败出局的条目不被再次领取；后面的条目全部处理完后核对如实报本轮处理完毕。
 * 输入：【命令】refine next 领到第一条 → refine fail → refine next 领到第二条 → refine fail → refine check → refine next。
 * 预期：第二次领取领到另一条；两次失败后核对 nextAction 为 stop、remaining 为 0、failed 为 2；
 *       再领取以未派发收尾（退出码非 0、输出不带 itemId）；失败条目始终只有一条运行记录。
 * 单号：BUG-20261204-001。
 */
test('QA-02 失败出局条目不再被领取且队列取空后核对报处理完毕', async function test_QA_02_失败出局条目不再被领取且取空后报处理完毕(t) {
  const { f, run } = await f_claimedBoard(t, 2);
  await f_agent.call(['refine', 'fail', run.runId, '--reason', '规格自相矛盾，无法完善']);
  const second = await f_agent.json(['refine', 'next', '--by', 'qa-refine-2']);
  assert.equal(second.itemId, f_id(1), `失败出局条目不应被再次领取：${JSON.stringify(second)}`);
  await f_agent.call(['refine', 'fail', second.runId, '--reason', '待人工补充规格']);

  const check = await f_agent.json(['refine', 'check']);
  const third = await f_agent.run(['refine', 'next', '--by', 'qa-refine-3', '--json']);

  assert.equal(check.nextAction, 'stop', `可领条目都已回执后核对应报停止：${JSON.stringify(check)}`);
  assert.match(check.notice ?? '', new RegExp('本轮队列已处理完毕'), `停止提示应说明本轮已处理完毕：${JSON.stringify(check)}`);
  assert.equal(check.counts.remaining, 0, '待处理应为 0');
  assert.equal(check.counts.failed, 2, '两条失败终态应各计 1');
  assert.equal(check.counts.total, 2, '失败出局项只计一次，总数不应膨胀');
  assert.notEqual(third.code, 0, '全部出局后再领取应以未派发收尾（退出码非 0）');
  assert.doesNotMatch(third.out, new RegExp('"itemId"'), `全部出局后不应再派发：${third.out}`);
  assert.deepEqual(f_runIdsOf(f, f_id(0)), [run.runId], '失败出局条目不应多出运行记录');
});

/**
 * 场景：QA-03 人工把失败出局的条目重新置回已接受后，它解除出局、重新进入待处理。
 * 输入：【命令】refine next 领到第一条 → refine fail → 人工 atb status <第一条> planned → 人工 atb status <第一条> accepted
 *       → refine check --json。
 * 预期：核对 nextAction 为 continue；remaining 含该条目、failed 不再计它。
 * 单号：BUG-20261204-001。
 */
test('QA-03 人工重新接受后失败条目解除出局并回到待处理', async function test_QA_03_重新接受后失败条目解除出局(t) {
  const { f, run } = await f_claimedBoard(t, 1);
  await f_agent.call(['refine', 'fail', run.runId, '--reason', '规格待人工补充']);
  const before = await f_agent.json(['refine', 'check']);
  assert.equal(before.nextAction, 'stop', `前置：唯一条目失败出局后核对应报停止：${JSON.stringify(before)}`);

  const planned = await f_human().run(['status', f_id(0), 'planned']);
  assert.equal(planned.code, 0, `人工移入计划应成功：${planned.err || planned.out}`);
  const moved = await f_human().run(['status', f_id(0), 'accepted']);
  assert.equal(moved.code, 0, `人工重新接受应成功：${moved.err || moved.out}`);
  const check = await f_agent.json(['refine', 'check']);

  assert.equal(check.nextAction, 'continue', `重新接受后核对应报可补派：${JSON.stringify(check)}`);
  assert.equal(check.counts.remaining, 1, '重新接受的条目应回到待处理');
  assert.equal(check.counts.failed, 0, '重新接受后不再按失败出局计数');
});

/**
 * 场景：QA-04 重新接受的条目不插队——排在尚无终态运行的新条目之后，全部领完后才轮到它。
 * 输入：【命令】三条已接受：领到最早的 A → refine fail → 人工把 A 移入计划再置回已接受 → 连续三次 refine next。
 * 预期：三次依次领到 B、C、A；A 的第二次领取运行编号是新的，上一条失败记录保持 failed。
 * 单号：BUG-20261204-001。
 */
test('QA-04 重新接受的条目排在尚无终态运行的新条目之后', async function test_QA_04_重新接受的条目不插队(t) {
  const { f, run } = await f_claimedBoard(t, 3);
  await f_agent.call(['refine', 'fail', run.runId, '--reason', '规格待人工补充']);
  assert.equal((await f_human().run(['status', f_id(0), 'planned'])).code, 0, '人工移入计划应成功');
  assert.equal((await f_human().run(['status', f_id(0), 'accepted'])).code, 0, '人工重新接受应成功');

  const order = [];
  for (const step of [1, 2, 3]) {
    order.push((await f_agent.json(['refine', 'next', '--by', `qa-refine-${step}`])).itemId);
  }

  assert.deepEqual(order, [f_id(1), f_id(2), f_id(0)], `重新接受的条目应排在全部新条目之后：${order.join('、')}`);
  assert.equal(f_runOf(f, run.runId).phase, 'failed', '上一条失败记录不应被删除或改写');
  assert.equal(f_runIdsOf(f, f_id(0)).length, 2, '重新接受的条目应产生一条新的运行记录');
});

/**
 * 场景：QA-05 条目最近一次运行不是失败（被释放为 interrupted）时，不按失败出局处理。
 * 输入：【命令】唯一的已接受条目：refine next → refine release → refine check --json → refine next。
 * 预期：核对 nextAction 为 continue、failed 为 0；再领取领到同一条目且运行编号是新的。
 * 单号：BUG-20261204-001。
 */
test('QA-05 被释放的条目不按失败出局处理且可再次领取', async function test_QA_05_被释放的条目不按失败出局处理(t) {
  const { f, run } = await f_claimedBoard(t, 1);
  const released = await f_agent.run(['refine', 'release', run.runId, '--reason', '会话中断，释放预留']);
  assert.equal(released.code, 0, `释放应成功：${released.err || released.out}`);
  assert.equal(f_runOf(f, run.runId).phase, 'interrupted', '前置：运行应记为 interrupted');

  const check = await f_agent.json(['refine', 'check']);
  const next = await f_agent.json(['refine', 'next', '--by', 'qa-refine-2']);

  assert.equal(check.nextAction, 'continue', `释放后条目仍可领，核对应报可补派：${JSON.stringify(check)}`);
  assert.equal(check.counts.failed, 0, '被释放不应按失败计数');
  assert.equal(next.itemId, f_id(0), `被释放的条目应能被再次领取：${JSON.stringify(next)}`);
  assert.notEqual(next.runId, run.runId, '再领应产生新的运行编号');
});

/**
 * 场景：QA-06 有在途分析运行、队列里已没有其他可领条目时，核对应报「等待回执」而不是本轮处理完毕。
 * 输入：【命令】唯一的已接受条目：refine next → refine check --json → refine next。
 * 预期：核对 nextAction 为 needs_attention、current 指向在途运行、提示含「等待子代理回执」；
 *       再领取以未派发收尾（退出码非 0、输出不带 itemId）、不产生新运行记录。
 * 单号：BUG-20261204-001。
 */
test('QA-06 有在途运行且无可领条目时分析核对报等待回执', async function test_QA_06_在途且无可领条目时核对报等待回执(t) {
  const { f, run } = await f_claimedBoard(t, 1);

  const check = await f_agent.json(['refine', 'check']);
  const next = await f_agent.run(['refine', 'next', '--by', 'qa-refine-2', '--json']);

  assert.equal(check.nextAction, 'needs_attention', `还有在途运行时不得报本轮已处理完毕：${JSON.stringify(check)}`);
  assert.equal(check.status, 'running', '核对状态应为运行中');
  assert.equal(check.currents?.map((c) => c.runId).join(','), run.runId, '在途清单应是那条未回执的运行');
  assert.match(check.notice ?? '', new RegExp('等待子代理回执'), `提示应要求等待子代理回执：${JSON.stringify(check)}`);
  assert.notEqual(next.code, 0, '在途未回执时再领取应以未派发收尾（退出码非 0）');
  assert.doesNotMatch(next.out, new RegExp('"itemId"'), `在途未回执时不应派发：${next.out}`);
  assert.deepEqual(f_runIdsOf(f, f_id(0)), [run.runId], '不应为在途条目多产生运行记录');
});

// ===================== 确认续跑的交接形态记在运行账本 =====================

/**
 * 场景：QA-07 人工确认续跑后，原运行处于交接形态（interrupted 但带交接标记）且续跑尚未被领取，
 * 此时对原运行补记失败回执应被受理一次，重复补记被拒绝，确认记录与答案不被改写。
 * 输入：【Agent】refine next → refine hold 提问；【人工】作答并确认继续；【Agent】refine fail 两次。
 * 预期：原运行带 continuationHandoff 标记；第一次失败回执退出码 0、运行记为 failed；
 *       第二次退出码非 0；确认记录保持 confirmed 且人工答案原样保留。
 * 单号：BUG-20261204-001。
 */
test('QA-07 交接运行可补记一次失败回执且确认记录不被改写', async function test_QA_07_交接运行可补记一次失败回执(t) {
  const { f, run } = await f_claimedBoard(t, 1);
  await f_agent.call(['refine', 'hold', run.runId, '--reason', '需求歧义', '--question', f_QUESTION]);
  await f_answerAndContinue(f, run.itemId, '采用方案 A');
  assert.equal(f_runOf(f, run.runId).continuationHandoff, true, '前置：确认续跑后原运行应带交接标记');
  const record = f_confirmOf(f, run.itemId);
  assert.equal(record.state, 'confirmed', '前置：确认记录应为已确认续跑');

  const first = await f_agent.run(['refine', 'fail', run.runId, '--reason', '续跑前人工决定终止']);
  const phaseAfterFirst = f_runOf(f, run.runId).phase;
  const recordAfterFirst = f_confirmOf(f, run.itemId);
  const second = await f_agent.run(['refine', 'fail', run.runId, '--reason', '重复补记']);

  assert.equal(first.code, 0, `交接运行的失败回执应被受理：${first.err || first.out}`);
  assert.equal(phaseAfterFirst, 'failed', '受理后原运行应记为 failed');
  assert.deepEqual(recordAfterFirst, record, '失败回执不得改写已确认的记录与人工答案');
  assert.notEqual(second.code, 0, '已记为 failed 的运行不得重复回执');
  assert.deepEqual(f_confirmOf(f, run.itemId), record, '重复回执被拒后确认记录同样不得改动');
});

/**
 * 场景：QA-08 交接形态的原运行已是 interrupted 终态，不能再被释放。
 * 输入：【Agent】refine next → refine hold；【人工】作答并确认继续；【Agent】refine release <原运行>。
 * 预期：释放被拒绝（退出码非 0，提示已收尾）；原运行记录与确认记录逐字不变。
 * 单号：BUG-20261204-001。
 */
test('QA-08 交接运行已收尾不能再被释放', async function test_QA_08_交接运行已收尾不能再被释放(t) {
  const { f, run } = await f_claimedBoard(t, 1);
  await f_agent.call(['refine', 'hold', run.runId, '--reason', '需求歧义', '--question', f_QUESTION]);
  await f_answerAndContinue(f, run.itemId, '采用方案 A');
  const runBefore = f_runOf(f, run.runId);
  const recordBefore = f_confirmOf(f, run.itemId);

  const released = await f_agent.run(['refine', 'release', run.runId, '--reason', '误操作释放']);

  assert.notEqual(released.code, 0, `已收尾的交接运行不应再被释放：${released.out}`);
  assert.match(`${released.out}${released.err}`, new RegExp('已收尾'), `提示应说明运行已收尾：${released.out}${released.err}`);
  assert.deepEqual(f_runOf(f, run.runId), runBefore, '被拒的释放不得改动原运行记录');
  assert.deepEqual(f_confirmOf(f, run.itemId), recordBefore, '被拒的释放不得改动确认记录');
});

/**
 * 场景：QA-09 续跑已被新运行接手后，再对旧的交接运行补记失败回执，不得破坏接手的新运行。
 * 输入：【Agent】refine next → refine hold；【人工】作答并确认继续；【Agent】refine next 领到续跑 → refine fail <旧交接运行>。
 * 预期：续跑回执带人工答案；补记旧运行后，新运行记录不变、分析索引仍指向新运行。
 * 说明：本世界未开启 litenvi、条目无工作区，领取不取得认领锁；带锁分支见回执说明。
 * 单号：BUG-20261204-001。
 */
test('QA-09 续跑已被新运行接手后补记旧运行失败不破坏新运行', async function test_QA_09_补记旧交接运行失败不破坏接手的新运行(t) {
  const { f, run } = await f_claimedBoard(t, 1);
  await f_agent.call(['refine', 'hold', run.runId, '--reason', '需求歧义', '--question', f_QUESTION]);
  await f_answerAndContinue(f, run.itemId, '采用方案 A');
  const continuation = await f_agent.json(['refine', 'next', '--by', 'qa-refine-2']);
  assert.equal(continuation.itemId, run.itemId, '前置：确认续跑的条目应被优先再领到');
  assert.equal(continuation.continuation?.questions?.[0]?.answer, '采用方案 A', '前置：续跑回执应带回人工答案');
  assert.notEqual(continuation.runId, run.runId, '前置：续跑应是新的运行');
  const taken = f_runOf(f, continuation.runId);
  const stateBefore = f_stateOf(f, run.itemId);
  assert.equal(stateBefore?.runId, continuation.runId, `前置：分析索引应指向接手的新运行：${JSON.stringify(stateBefore)}`);

  await f_agent.run(['refine', 'fail', run.runId, '--reason', '旧会话迟到的失败回执']);

  assert.deepEqual(f_runOf(f, continuation.runId), taken, '旧运行的迟到回执不得改动接手的新运行记录');
  assert.equal(f_stateOf(f, run.itemId)?.state, stateBefore.state, '旧运行的迟到回执不得改写条目的分析状态');
  assert.equal(f_stateOf(f, run.itemId)?.runId, continuation.runId, '分析索引仍应指向接手的新运行');
});
