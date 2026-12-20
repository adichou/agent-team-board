// BUG-20261212-001 看板卡片「已停放 · 交回分析：<原因>」标注在条目重新进入计划后不更新。
// 经真实 CLI 制造现场：认领（带独立工作区）→ atb return-analysis 交回分析（工作区停放、原因写进
// 工作区记录）→ 人工终端把条目移入计划。在看板卡片上读标注文字与悬停提示，并用 CLI 公开读路径
// 核对工作区记录的原因没有被改写。修复前「重新进过计划仍带交回原因」的场景预期红灯
//（EXPECT-01 的 SC-01 / SC-02 / SC-03，EXPECT-02 的 SC-05，EXPECT-05 的 SC-09）；
// 未重新进计划保持现状（EXPECT-03）、再次交回只看最近一次（EXPECT-01 的 SC-04）与其他停放原因、
// 其他工作区状态不受影响（EXPECT-04）是守护场景，修复前后都应通过。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openReqBoard, i_boardData, i_item, i_BOARD_ROOT, i_PROJECT_ROOT, i_runPollCycle } from '../../lib/lite-board.mjs';
import { i_createHumanTerminal, i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_SEL, i_lane, i_rowOf } from '../../lib/req-selectors.mjs';

const f_mockAgent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'park-dev';
const f_REASON = 'SC-01 断言与规格不符：预期写成了保存后返回值，应核对落盘结果';

// 私有：人工在终端的入口（每次调用新建一个模拟终端，执行人工专属命令）。
const f_human = () => i_createHumanTerminal({ projectRoot: i_PROJECT_ROOT });

// 私有：经真实 CLI 认领条目（带独立工作区）并交回分析，返回工作区路径。
async function f_claimAndReturn(id, reason = f_REASON, owner = f_OWNER) {
  await f_mockAgent.call(['claim', id, '--by', owner]);
  const worktree = (await f_mockAgent.json(['show', id])).worktree;
  assert.equal(typeof worktree?.path, 'string', '认领后应有独立工作区（REQ-20261125-005）');
  await f_mockAgent.call(['return-analysis', id, '--reason', reason, '--by', owner]);
  return worktree.path;
}

// 私有：交回分析后由人工移入计划（真实复现步骤的第 3 步：条目重新进入计划），返回工作区路径。
async function f_returnThenPlan(id, reason = f_REASON) {
  const worktreePath = await f_claimAndReturn(id, reason);
  await f_human().call(['status', id, 'planned']);
  return worktreePath;
}

// 私有：重新载入页面并切到指定档位（命令会改变条目所在档位，重载后按档位查看）。
async function f_reloadAtLane(f, lane) {
  await f.page.reload();
  await f.page.locator('#reqView').waitFor({ timeout: 10_000 });
  await i_lane(f, lane);
}

// 私有：读某张卡片的工作区标注。
const f_flagOf = (f, id) => f.page.locator(`[data-wt-flag="${id}"]`);

// 私有：等标注出现后读它的可见文字（去首尾空白）与悬停提示。
async function f_flagView(f, id, message) {
  const flag = f_flagOf(f, id);
  await expect(flag, message).toBeVisible();
  return { text: (await flag.innerText()).trim(), title: (await flag.getAttribute('title')) || '' };
}

/**
 * 场景：SC-01 交回分析后条目重新进入计划，卡片标注只剩「已停放」（复现步骤 1–4，EXPECT-01）。
 * 输入：【命令】认领后 atb return-analysis 交回分析；【命令】人工终端 atb status <ID> planned；【界面】重新载入页面，已计划档读卡片标注。
 * 预期：标注文字恰为「已停放」，不再带「交回分析：<原因>」；悬停提示含完整交回原因与工作区路径；工作区记录的原因原样保留、状态仍是停放。
 * 单号：BUG-20261212-001。
 */
test('SC-01 交回分析后重新进入计划，卡片只标注「已停放」', async function testReplannedAfterReturnShowsPlainParkedFlag(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：认领并交回分析，再由人工移入计划
  const worktreePath = await f_returnThenPlan(a.id);
  // 独立事实：条目已在计划，工作区仍停放且原因原样保留（CLI 公开读路径）
  const shown = await f_mockAgent.json(['show', a.id]);
  assert.equal(shown.status, 'planned', '条目应已重新进入计划');
  assert.equal(shown.worktree?.state, 'parked', '重新进入计划后工作区仍应停放');
  assert.equal(shown.worktree?.reason, `交回分析：${f_REASON}`, '工作区记录里的交回原因应原样保留');
  // 输入：已计划档读卡片标注
  await f_reloadAtLane(f, 'planned');
  const view = await f_flagView(f, a.id, '重新进入计划的停放条目应仍有工作区标注');
  // 预期 1：标注文字恰为「已停放」，不再带交回分析原因
  assert.equal(view.text, '已停放', `重新进入计划后标注应只剩「已停放」（实际：${view.text}）`);
  // 预期 2：悬停提示保留完整交回原因与工作区路径
  assert.ok(view.title.includes(f_REASON), `悬停提示应含完整交回原因（实际：${view.title}）`);
  assert.ok(view.title.includes(worktreePath), `悬停提示应含工作区路径（实际：${view.title}）`);
});

/**
 * 场景：SC-02 页面不重载，条目被移入计划后下一拍轮询卡片就按新状态显示（EXPECT-01）。
 * 输入：【界面】打开看板；【命令】认领后交回分析，切到已计划档确认卡片不在；【命令】人工终端移入计划；【界面】推进一次轮询。
 * 预期：已计划档出现这张卡片，标注文字恰为「已停放」，悬停提示含完整交回原因。
 * 单号：BUG-20261212-001。
 */
test('SC-02 条目移入计划后无需重载，轮询后卡片即显示「已停放」', async function testReplannedFlagUpdatesOnNextPoll(t) {
  const a = i_item(1, { status: 'planned' });
  const other = i_item(2, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a, other] }));
  // 输入：认领并交回分析（条目回到已接受），页面切到已计划档
  await f_claimAndReturn(a.id);
  await i_lane(f, 'planned');
  // 基线：已计划档此时没有这张卡片（条目在已接受档），同档的对照卡片可见
  await expect(f.page.locator(i_rowOf(other.id)), '同档的对照卡片应可见').toBeVisible();
  await expect(f.page.locator(i_rowOf(a.id)), '移入计划前已计划档不应出现该卡片').toHaveCount(0);
  // 输入：人工移入计划，推进一次轮询
  await f_human().call(['status', a.id, 'planned']);
  await i_runPollCycle(f);
  // 预期 1：已计划档出现这张卡片
  // 预期 2：标注文字恰为「已停放」，悬停提示含完整交回原因
  const view = await f_flagView(f, a.id, '移入计划后轮询应把卡片刷新到已计划档');
  assert.equal(view.text, '已停放', `移入计划后标注应只剩「已停放」（实际：${view.text}）`);
  assert.ok(view.title.includes(f_REASON), `悬停提示应含完整交回原因（实际：${view.title}）`);
});

/**
 * 场景：SC-03 重新进入计划后又被人工移出计划（退回已接受），卡片仍只标注「已停放」（复现步骤 5，EXPECT-01）。
 * 输入：【命令】认领后交回分析 → 人工移入计划 → 人工退回已接受；【界面】重新载入页面，已接受档读卡片标注。
 * 预期：标注文字恰为「已停放」；悬停提示含完整交回原因。
 * 单号：BUG-20261212-001。
 */
test('SC-03 重新进计划后被移出计划，卡片仍只标注「已停放」', async function testMovedOutAfterReplannedStillShowsPlainParkedFlag(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：交回分析 → 移入计划 → 人工退回已接受（移出计划）
  await f_returnThenPlan(a.id);
  await f_human().call(['status', a.id, 'accepted']);
  assert.equal((await f_mockAgent.json(['show', a.id])).status, 'accepted', '条目应已被移出计划');
  await f_reloadAtLane(f, 'accepted');
  // 预期：标注文字恰为「已停放」，悬停提示含完整交回原因
  const view = await f_flagView(f, a.id, '移出计划后的停放条目应仍有工作区标注');
  assert.equal(view.text, '已停放', `移出计划后标注应只剩「已停放」（实际：${view.text}）`);
  assert.ok(view.title.includes(f_REASON), `悬停提示应含完整交回原因（实际：${view.title}）`);
});

/**
 * 场景：SC-04 重新进计划后再次交回分析（尚未再进计划），标注带的是这一次的原因（EXPECT-01 的边界）。
 * 输入：【文件】播种一条条目：状态已接受，状态历史为「认领 → 交回分析（原因甲）→ 人工置为已计划 → 再认领 → 再交回分析（原因乙）」，
 *       工作区记录为停放、原因「交回分析：<原因乙>」；【界面】已接受档读卡片标注。
 * 预期：标注为「已停放 · 交回分析：<原因乙>」，不含原因甲；悬停提示含原因乙。
 * 单号：BUG-20261212-001。
 */
test('SC-04 重新进计划后再次交回分析，标注带本次原因', async function testSecondReturnShowsLatestReason(t) {
  const first = '第一次交回：SC-01 断言写错';
  const second = '第二次交回：SC-02 预期漏了失败分支';
  const step = (minute, from, to, by, note) => ({ at: `2026-12-11T12:${minute}:00.000Z`, from, to, by, note });
  const a = i_item(1, {
    status: 'accepted',
    history: [
      step('00', 'planned', 'in-progress', 'dev-a', '认领（dev-a）'),
      step('20', 'in-progress', 'accepted', 'dev-a', `交回分析：${first}`),
      step('30', 'accepted', 'planned', 'board', '人工置为已计划'),
      step('40', 'planned', 'in-progress', 'dev-b', '认领（dev-b）'),
      step('50', 'in-progress', 'accepted', 'dev-b', `交回分析：${second}`),
    ],
  });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/workspaces`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/workspaces/${a.id}.json`, JSON.stringify({
      itemId: a.id, path: `${i_PROJECT_ROOT}-worktrees/${a.id}`, branch: `atb/${a.id}`, state: 'parked', reason: `交回分析：${second}`,
    }));
  } }));
  await f_reloadAtLane(f, 'accepted');
  // 预期：标注带最近这一次的交回原因，不带上一轮已处理完的
  const view = await f_flagView(f, a.id, '再次交回分析后的条目应有工作区标注');
  assert.equal(view.text, `已停放 · 交回分析：${second}`, `再次交回后标注应带本次原因（实际：${view.text}）`);
  assert.ok(!view.text.includes(first), `标注不应残留上一轮已处理完的交回原因（实际：${view.text}）`);
  assert.ok(view.title.includes(second), `悬停提示应含本次交回原因（实际：${view.title}）`);
});

/**
 * 场景：SC-05 点「已停放」标注打开详情后，详情抽屉里能看到完整的交回原因（EXPECT-02）。
 * 输入：【命令】认领后交回分析 → 人工移入计划；【界面】已计划档点卡片标注打开详情。
 * 预期：打开的是该条目的详情；详情抽屉的可见文字里有完整的交回原因。
 * 单号：BUG-20261212-001。
 */
test('SC-05 重新进计划后详情抽屉仍能看到完整交回原因', async function testDrawerKeepsFullReturnReason(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await f_returnThenPlan(a.id);
  await f_reloadAtLane(f, 'planned');
  await f_flagOf(f, a.id).click();
  // 预期 1：打开的是该条目的详情
  await expect(f.page.locator(i_SEL.drawerItemId).first(), '点标注应打开该条目的详情').toHaveText(a.id);
  // 预期 2：详情抽屉里能看到完整的交回原因
  await expect(f.page.locator('#drawer'), '点标注后详情抽屉应打开').toBeVisible();
  const drawerText = await f.page.locator('#drawer').innerText();
  assert.ok(drawerText.includes(f_REASON), `详情抽屉应显示完整的交回原因（实际可见文字：${drawerText.replace(/\s+/g, ' ').slice(0, 300)}）`);
});

/**
 * 场景：SC-06 刚交回分析、还没重新进入计划的条目保持现状（EXPECT-03）。
 * 输入：【命令】认领后交回分析（原因「SC-01 断言与规格不符」）；【界面】重新载入页面，已接受档读卡片标注。
 * 预期：标注文字恰为「已停放 · 交回分析：SC-01 断言与规格不符」；悬停提示含完整原因与工作区路径。
 * 单号：BUG-20261212-001。
 */
test('SC-06 刚交回分析尚未重新进计划，仍显示「已停放 · 交回分析：<原因>」', async function testJustReturnedKeepsReasonInFlag(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const reason = 'SC-01 断言与规格不符';
  const worktreePath = await f_claimAndReturn(a.id, reason);
  await f_reloadAtLane(f, 'accepted');
  // 预期：标注保持「已停放 · 交回分析：<原因>」，悬停提示含完整原因与工作区路径
  const view = await f_flagView(f, a.id, '交回分析后的条目应有工作区标注');
  assert.equal(view.text, `已停放 · 交回分析：${reason}`, `尚未重新进计划的标注应保持现状（实际：${view.text}）`);
  assert.ok(view.title.includes(reason), `悬停提示应含完整交回原因（实际：${view.title}）`);
  assert.ok(view.title.includes(worktreePath), `悬停提示应含工作区路径（实际：${view.title}）`);
});

/**
 * 场景：SC-07 因受阻停放的条目被人工退回已计划后，标注仍带受阻原因（EXPECT-04）。
 * 输入：【命令】loop 领取、交受阻回执（原因「等待口径确认」）；【命令】人工终端退回已计划；【界面】重新载入页面，已计划档读卡片标注。
 * 预期：标注为「已停放 · 等待口径确认」，与改动前一致；悬停提示含原因与工作区路径。
 * 单号：BUG-20261212-001。
 */
test('SC-07 受阻停放的条目退回已计划后标注仍带受阻原因', async function testBlockedParkedFlagUnchangedAfterBackToPlanned(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const run = await f_mockAgent.json(['loop', 'next', '--by', f_OWNER]);
  assert.equal(run.itemId, a.id, 'loop 领取应领到目标条目');
  await f_mockAgent.call(['claim', a.id, '--by', f_OWNER]);
  const reason = '等待口径确认';
  await f_mockAgent.json(['run', 'receipt', run.runId, '--result', 'blocked', '--reason', reason, '--safe-to-continue']);
  await f_human().call(['status', a.id, 'planned']);
  await f_reloadAtLane(f, 'planned');
  // 预期：非交回分析的停放原因照常显示在标注里
  const view = await f_flagView(f, a.id, '受阻停放的条目应有工作区标注');
  assert.equal(view.text, `已停放 · ${reason}`, `受阻原因的标注应保持现状（实际：${view.text}）`);
  assert.ok(view.title.includes(reason), `悬停提示应含受阻原因（实际：${view.title}）`);
  assert.ok(view.title.includes(run.worktree.path), `悬停提示应含工作区路径（实际：${view.title}）`);
});

/**
 * 场景：SC-08 合回失败的标注不受影响（EXPECT-04）。
 * 输入：【命令】认领并把看板目录切离 dev 后上报（合回失败），再切回 dev；【界面】重新载入页面，待测试档读卡片标注。
 * 预期：标注以「合回失败 · 」开头并带原因摘要，悬停提示含完整原因。
 * 单号：BUG-20261212-001。
 */
test('SC-08 合回失败的标注保持现状', async function testMergeFailedFlagUnchanged(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await f_mockAgent.call(['claim', a.id, '--by', f_OWNER]);
  f.environment.git.i_run(['switch', '-c', 'feature-x']);
  await f_mockAgent.call(['report', a.id, '--summary', '完成', '--by', f_OWNER]);
  f.environment.git.i_run(['switch', 'dev']);
  const shown = await f_mockAgent.json(['show', a.id]);
  assert.equal(shown.worktree?.state, 'merge-failed', '上报时看板目录不在 dev 应记录合回失败');
  await f_reloadAtLane(f, 'developing');
  // 预期：合回失败标注照常带原因
  const view = await f_flagView(f, a.id, '合回失败的条目应有工作区标注');
  assert.ok(view.text.startsWith('合回失败 · '), `合回失败标注应保持现状（实际：${view.text}）`);
  assert.ok(view.title.includes(shown.worktree.reason), `悬停提示应含完整原因（实际：${view.title}）`);
});

/**
 * 场景：SC-09 英文界面下，重新进计划的停放条目标注显示「Parked」（EXPECT-05）。
 * 输入：【命令】认领后交回分析 → 人工移入计划；【界面】重新载入页面，切到英文，已计划档读卡片标注。
 * 预期：标注文字恰为「Parked」；悬停提示仍含完整交回原因。
 * 单号：BUG-20261212-001。
 */
test('SC-09 英文界面下重新进计划的停放条目标注为 Parked', async function testEnglishParkedFlagAfterReplanned(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await f_returnThenPlan(a.id);
  await f_reloadAtLane(f, 'planned');
  await f.page.locator('#btnLang').click();
  // 预期：英文下标注恰为 Parked，悬停提示保留完整交回原因
  const view = await f_flagView(f, a.id, '英文下重新进计划的停放条目应有工作区标注');
  assert.equal(view.text, 'Parked', `英文下重新进计划的标注应恰为 Parked（实际：${view.text}）`);
  assert.ok(view.title.includes(f_REASON), `英文下悬停提示仍应含完整交回原因（实际：${view.title}）`);
});

/**
 * 场景：SC-10 英文界面下，尚未重新进计划的交回分析标注保持带原因（EXPECT-03 / EXPECT-05）。
 * 输入：【命令】认领后交回分析；【界面】切到英文，已接受档读卡片标注。
 * 预期：标注以「已停放 · 」或「Parked · 」开头并含完整交回原因——修复只收敛「已重新进计划」这一种显示，其余显示与修复前逐字一致。
 * 单号：BUG-20261212-001。
 */
test('SC-10 英文界面下尚未重新进计划的交回分析标注保持带原因', async function testEnglishJustReturnedFlagKeepsReason(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const reason = 'SC-01 断言与规格不符';
  await f_claimAndReturn(a.id, reason);
  await f_reloadAtLane(f, 'accepted');
  await f.page.locator('#btnLang').click();
  // 预期：状态词与交回原因（数据）的显示与修复前一致
  const view = await f_flagView(f, a.id, '英文下交回分析后的条目应有工作区标注');
  assert.ok(/^(已停放|Parked) · /.test(view.text), `英文下标注应以停放状态词加原因开头（实际：${view.text}）`);
  assert.ok(view.text.includes(`交回分析：${reason}`), `英文下标注应保留完整交回原因（实际：${view.text}）`);
});
