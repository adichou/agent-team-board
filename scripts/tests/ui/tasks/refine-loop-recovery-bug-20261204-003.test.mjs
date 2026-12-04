// AI 分析 loop 人工终止后的恢复路径（与 BUG-20261204-002 同根因，本单验证 003 的确认用例）：
// 面板「开始」（POST /api/refine/create）在候选非空时清除终止标记，派发与核对恢复领取；
// 无候选报错分支不改写终止标记；在途回执与在途运行记录不受终止、清除影响。
// 用例对应 BUG-20261204-003 的 SC-01～SC-09（README EXPECT-01～04 / 验收标准 1～5）。
// 修复沿用 BUG-20261204-002 已合入实现（refine-store 的 i_resetRefineLoop + server 接线），
// 本文件只做本单 9 条确认用例的可执行化验证，不重复改码。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_openRefine, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/batch-util.mjs';

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'refine-reset-003';
const f_OWNER_NEW = 'refine-reset-003-new-session';
const f_runsDir = () => `${i_BOARD_ROOT}/runtime/refine/runs`;
const f_readLoop = (f) => JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/refine/loop.json`));

/**
 * 装配：任务页「AI 分析」面板 + 已接受条目，点「开始」开出实时 loop（建轮，loop.json 落盘）。
 * 只做装配和开轮，不含断言（开轮成功与否由用例自行核对）。
 */
async function f_startRound(t, items) {
  const f = await i_openRefine(t, i_boardData({ items }));
  const created = f.page.waitForResponse((response) =>
    response.url().includes('/api/refine/create') && response.request().method() === 'POST');
  await expect(f.page.locator('#refineCreate'), '装配：开轮前应显示「开始」按钮').toBeEnabled();
  await f.page.locator('#refineCreate').click();
  const response = await created;
  assert.equal(response.status(), 200, '装配：开轮应成功');
  return f;
}

/**
 * 操作：经面板「终止本轮」的同一公开接口 POST /api/refine/abort 终止本轮。
 * 只做操作，不含断言（终止效果由用例自行读 loop.json 核对）。
 */
function f_abortViaHttp(f) {
  return f.environment.http.request('POST', '/api/refine/abort', {});
}

/**
 * 操作：经面板「开始」的同一公开接口 POST /api/refine/create 开新一轮。
 * 只做操作，不含断言。
 */
function f_createViaHttp(f) {
  return f.environment.http.request('POST', '/api/refine/create', {});
}

/**
 * 断言：终止态的复现基线——子代理领取被拒（非零退出 +「任务已终止：不再派发后续项」）。
 */
function f_assertNextBlockedByAbort(baseline) {
  assert.notEqual(baseline.code, 0, '终止后领取应被拒绝');
  assert.match(baseline.err + baseline.out, /任务已终止：不再派发后续项/, '应提示任务已终止、不再派发');
}

/**
 * 场景：面板「终止本轮」后再点「开始」，终止标记清除且 refine next 恢复领取。
 * 输入：【文件】一条已接受未完善条目；【接口】面板开轮 → POST /api/refine/abort 终止 →
 * 基线确认 refine next 被拒 → POST /api/refine/create 再开始；【命令】新调度会话 refine next。
 * 预期：开始返回 200 与调度提示词；loop.json 的 aborted 独立观测变回 false；新调度会话
 * refine next 不再返回 stop: aborted，正常领取候选并创建分析运行。
 * 单号：BUG-20261204-003（EXPECT-01 / 验收标准 1、2，用例 SC-01）。
 */
test('C01 终止后点「开始」清除标记且 refine next 恢复领取', async function testC01RestartClearsFlagAndResumesClaim(t) {
  // 输入：一条已接受条目；面板开轮 → 公开接口终止 → 基线核对领取被拒。
  const first = i_item(21, { status: 'accepted', description: '待补充' });
  const f = await f_startRound(t, [first]);
  const aborted = await f_abortViaHttp(f);
  assert.equal(aborted.status, 200, '前置：终止应成功');
  assert.equal(f_readLoop(f).aborted, true, '前置：终止标记应为 true');
  f_assertNextBlockedByAbort(await f_agent.run(['refine', 'next', '--by', f_OWNER]));

  // 操作：面板「开始」所调用的 POST /api/refine/create。
  const created = await f_createViaHttp(f);

  // 预期 1：返回 200 且带调度提示词。
  assert.equal(created.status, 200, '开始应返回 200');
  assert.ok(created.json.prompt && String(created.json.prompt).length > 0, '应返回调度提示词');

  // 预期 2：终止标记清除（独立观测：读 loop.json，不靠接口返回互相印证）。
  assert.equal(f_readLoop(f).aborted, false, 'aborted 应变回 false');

  // 预期 3：新开调度会话再次领取，恢复正常派发并创建分析运行。
  const claimed = await f_agent.json(['refine', 'next', '--by', f_OWNER_NEW]);
  assert.equal(claimed.stop, undefined, '不得再返回 stop: aborted');
  assert.equal(claimed.itemId, first.id, '应领取到候选条目');
  assert.ok(claimed.runId, '应创建分析运行');
  assert.equal(f.environment.fs.exists(`${f_runsDir()}/${claimed.runId}/run.json`), true, '应产生对应的运行记录');
});

/**
 * 场景：命令行终止（atb refine abort）后同样可恢复——与面板终止共用清除路径。
 * 输入：【文件】一条已接受未完善条目；【接口】面板开轮；【命令】atb refine abort 终止 →
 * 基线确认 refine next 被拒 → POST /api/refine/create 再开始 → 新调度会话 refine next。
 * 预期：同 SC-01——CLI 终止入口之后，「开始」清除标记并恢复领取、产生运行记录。
 * 单号：BUG-20261204-003（EXPECT-01 / 验收标准 1、2 的命令行对称入口，用例 SC-02）。
 */
test('C02 命令行终止（atb refine abort）后同样可恢复', async function testC02CliAbortRecoversToo(t) {
  // 输入：一条已接受条目；面板开轮 → CLI 终止 → 基线核对领取被拒。
  const first = i_item(23, { status: 'accepted', description: '待补充' });
  const f = await f_startRound(t, [first]);
  const aborted = await f_agent.json(['refine', 'abort']);
  assert.equal(aborted.aborted, true, '前置：CLI 终止应成功');
  assert.equal(f_readLoop(f).aborted, true, '前置：终止标记应为 true');
  f_assertNextBlockedByAbort(await f_agent.run(['refine', 'next', '--by', f_OWNER]));

  // 操作：POST /api/refine/create 再开始。
  const created = await f_createViaHttp(f);

  // 预期：与面板终止同一恢复口径——200、标记清除、新会话领取成功并产生运行记录。
  assert.equal(created.status, 200, '开始应返回 200');
  assert.equal(f_readLoop(f).aborted, false, 'aborted 应变回 false');
  const claimed = await f_agent.json(['refine', 'next', '--by', f_OWNER_NEW]);
  assert.equal(claimed.stop, undefined, '不得再返回 stop: aborted');
  assert.equal(claimed.itemId, first.id, '应领取到候选条目');
  assert.equal(f.environment.fs.exists(`${f_runsDir()}/${claimed.runId}/run.json`), true, '应产生对应的运行记录');
});

/**
 * 场景：连续两轮「终止 → 开始 → refine next」均可恢复，不因上一轮终止历史卡死。
 * 输入：【文件】三条已接受未完善条目（每轮领取消耗一条）；【接口/命令】两轮终止与开始，
 * 各轮开始后由不同会话领取。
 * 预期：每一轮「开始」后都能正常领取；两轮开始后 loop.json 的 aborted 均为 false；
 * 第二轮领取的是下一条候选（第一轮在途条目不重领）。
 * 单号：BUG-20261204-003（EXPECT-01 / 验收标准 1、2 的多次口径，用例 SC-03）。
 */
test('C03 连续两轮「终止 → 开始」均可恢复', async function testC03RepeatedRoundsRecover(t) {
  // 输入：三条已接受条目；面板开轮建轮。
  const items = [
    i_item(25, { status: 'accepted', description: '待补充' }),
    i_item(26, { status: 'accepted', description: '待补充' }),
    i_item(27, { status: 'accepted', description: '待补充' }),
  ];
  const f = await f_startRound(t, items);

  // 第 1 轮：终止 → 开始 → 领取。
  const aborted1 = await f_abortViaHttp(f);
  assert.equal(aborted1.status, 200, '第 1 轮：终止应成功');
  assert.equal(f_readLoop(f).aborted, true, '第 1 轮：终止标记应为 true');
  const created1 = await f_createViaHttp(f);
  assert.equal(created1.status, 200, '第 1 轮：开始应成功');
  assert.equal(f_readLoop(f).aborted, false, '第 1 轮：开始后标记应清除');
  const run1 = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(run1.stop, undefined, '第 1 轮：应能正常领取');
  assert.equal(run1.itemId, items[0].id, '第 1 轮：应领取到候选条目');

  // 第 2 轮：再终止 → 再开始 → 再领取。
  const aborted2 = await f_abortViaHttp(f);
  assert.equal(aborted2.status, 200, '第 2 轮：终止应成功');
  assert.equal(f_readLoop(f).aborted, true, '第 2 轮：终止标记应为 true');
  const created2 = await f_createViaHttp(f);
  assert.equal(created2.status, 200, '第 2 轮：开始应成功');
  assert.equal(f_readLoop(f).aborted, false, '第 2 轮：开始后标记应清除');

  // 预期：第二轮不因上一轮终止历史卡死，领到下一条候选、新运行记录。
  const run2 = await f_agent.json(['refine', 'next', '--by', f_OWNER_NEW]);
  assert.equal(run2.stop, undefined, '第 2 轮：应能正常领取');
  assert.equal(run2.itemId, items[1].id, '第 2 轮：应领取下一条候选（第 1 轮在途不重领）');
  assert.notEqual(run2.runId, run1.runId, '第 2 轮应是新的运行记录');
});

/**
 * 场景：没有可完善候选时点「开始」，报「当前没有可完善候选」且终止标记不被改写。
 * 输入：【文件】一条已接受条目；【接口/命令】开轮 → 领取并补全文档回执（候选清空）→ 终止 →
 * POST /api/refine/create（候选为空）→ refine next。
 * 预期：create 返回「当前没有可完善候选…」错误、不带提示词；loop.json 的 aborted 保持 true、
 * abortedAt 不被改写（独立观测：读文件）；refine next 仍返回终止拒绝。
 * 单号：BUG-20261204-003（EXPECT-02 / 验收标准 3，用例 SC-04）。
 */
test('C04 无候选时点「开始」报「当前没有可完善候选」且标记不被改写', async function testC04NoCandidatesKeepsAbortFlag(t) {
  // 输入：一条已接受条目；开轮 → 领取并补全文档回执（候选清空）→ 终止。
  const item = i_item(29, { status: 'accepted', description: '待补充' });
  const f = await f_startRound(t, [item]);
  const run = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(run.itemId, item.id, '前置：应领取唯一条目');
  liteFs.appendFileSync(`${i_BOARD_ROOT}/data/requirements/${item.id}/README.md`, '\n补充业务说明与验收内容。\n');
  const done = await f_agent.json(['refine', 'done', run.runId, '--summary', '补全文档']);
  assert.equal(done.result, 'done', '前置：回执应完成');
  const candidates = await f.environment.http.request('GET', '/api/refine/candidates');
  assert.equal(candidates.json.candidates.length, 0, '前置：候选应已清空');
  const aborted = await f_abortViaHttp(f);
  assert.equal(aborted.status, 200, '前置：终止应成功');
  const loopBefore = f_readLoop(f);
  assert.equal(loopBefore.aborted, true, '前置：终止标记应为 true');

  // 操作：无候选时点「开始」（POST /api/refine/create）。
  const created = await f_createViaHttp(f);

  // 预期 1：报现有错误、不带调度提示词。
  assert.equal(created.status, 400, '无候选点开始应报错');
  assert.match(created.json.error, /当前没有可完善候选/, '应说明没有可完善候选');
  assert.equal(created.json.prompt, undefined, '不得返回调度提示词');

  // 预期 2：终止标记保持 true、abortedAt 不被改写（独立观测：读文件）。
  const loopAfter = f_readLoop(f);
  assert.equal(loopAfter.aborted, true, '终止标记应保持 true 不被清除');
  assert.equal(loopAfter.abortedAt, loopBefore.abortedAt, '终止时间不应被改写');

  // 预期 3：refine next 仍被终止拦截。
  f_assertNextBlockedByAbort(await f_agent.run(['refine', 'next', '--by', f_OWNER_NEW]));
});

/**
 * 场景：无候选报错后再来候选（人工在看板接受新条目）、点「开始」恢复正常领取。
 * 输入：【文件】一条已接受条目 + 一条待接受条目；【接口/命令】开轮 → 领取并回执（候选清空）→
 * 终止 → 基线确认 create 报错、next 被拒（SC-04 结束状态）→ 面板接受新条目（POST
 * /api/item/<ID>/status）→ POST /api/refine/create → refine next。
 * 预期：接受后 create 返回 200；标记清除（aborted false）；next 正常领取到新接受的条目。
 * 单号：BUG-20261204-003（EXPECT-02 / 验收标准 3 的恢复段，用例 SC-05）。
 */
test('C05 无候选报错后再来候选、点「开始」恢复正常领取', async function testC05AcceptThenRestartRecovers(t) {
  // 输入：一条已接受条目 + 一条待接受条目；开轮 → 领取并回执（候选清空）→ 终止。
  const doneItem = i_item(31, { status: 'accepted', description: '待补充' });
  const fresh = i_item(32, { status: 'submitted', description: '待补充' });
  const f = await f_startRound(t, [doneItem, fresh]);
  const run = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(run.itemId, doneItem.id, '前置：应领取已接受条目');
  liteFs.appendFileSync(`${i_BOARD_ROOT}/data/requirements/${doneItem.id}/README.md`, '\n补充业务说明与验收内容。\n');
  const done = await f_agent.json(['refine', 'done', run.runId, '--summary', '补全文档']);
  assert.equal(done.result, 'done', '前置：回执应完成');
  const candidatesBefore = await f.environment.http.request('GET', '/api/refine/candidates');
  assert.equal(candidatesBefore.json.candidates.length, 0, '前置：候选应为空（新条目尚未接受）');
  const aborted = await f_abortViaHttp(f);
  assert.equal(aborted.status, 200, '前置：终止应成功');
  assert.equal(f_readLoop(f).aborted, true, '前置：终止标记应为 true');

  // 前置（SC-04 结束状态）：无候选点开始报错、领取仍被拒。
  const blockedCreate = await f_createViaHttp(f);
  assert.equal(blockedCreate.status, 400, 'SC-04 基线：无候选点开始应报错');
  f_assertNextBlockedByAbort(await f_agent.run(['refine', 'next', '--by', f_OWNER]));

  // 操作：人工在看板接受新条目，再点「开始」，再领取。
  const accepted = await f.environment.http.request('POST', `/api/item/${fresh.id}/status`, { to: 'accepted' });
  assert.equal(accepted.status, 200, '人工在看板接受新条目应成功');
  const created = await f_createViaHttp(f);

  // 预期：create 返回 200、标记清除、next 正常领取到新接受的条目。
  assert.equal(created.status, 200, '开始应返回 200');
  assert.equal(f_readLoop(f).aborted, false, 'aborted 应变回 false');
  const claimed = await f_agent.json(['refine', 'next', '--by', f_OWNER_NEW]);
  assert.equal(claimed.stop, undefined, '不得再返回 stop: aborted');
  assert.equal(claimed.itemId, fresh.id, '应领取到新接受的条目');
});

/**
 * 场景：清除后无在途时，refine check 回 idle、nextAction 恢复可派发口径。
 * 输入：【文件】两条已接受未完善条目；【接口/命令】开轮 → 终止（基线 check 为 aborted）→
 * POST /api/refine/create 清除 → refine check（JSON 与文本两种观测）。
 * 预期：status 为 idle、不再显示 aborted；nextAction 为 continue（候选未领完）；终止文案
 * 「任务已人工终止…」不再出现。
 * 单号：BUG-20261204-003（EXPECT-03 / 验收标准 4，用例 SC-06）。
 */
test('C06 清除后无在途：check 回 idle、nextAction 不再是终止 stop', async function testC06CheckIdleAfterClear(t) {
  // 输入：两条已接受条目；开轮 → 终止（无在途）→ 基线核对为 aborted。
  const items = [
    i_item(34, { status: 'accepted', description: '待补充' }),
    i_item(35, { status: 'accepted', description: '待补充' }),
  ];
  const f = await f_startRound(t, items);
  const aborted = await f_abortViaHttp(f);
  assert.equal(aborted.status, 200, '前置：终止应成功');
  const checkAborted = await f_agent.json(['refine', 'check']);
  assert.equal(checkAborted.status, 'aborted', '前置：终止态核对应为 aborted');

  // 操作：POST /api/refine/create 清除标记后再次核对（JSON + 文本两种观测）。
  const created = await f_createViaHttp(f);
  assert.equal(created.status, 200, '前置：开始应成功（清除标记）');
  const idle = await f_agent.json(['refine', 'check']);
  const checkText = await f_agent.run(['refine', 'check']);

  // 预期：idle / continue，终止文案不再出现。
  assert.equal(idle.status, 'idle', '无在途时核对应为 idle');
  assert.equal(idle.nextAction, 'continue', '候选未领完时应恢复可派发口径');
  assert.doesNotMatch(idle.notice || '', /任务已人工终止/, 'JSON 核对不应再带终止文案');
  assert.doesNotMatch(checkText.out, /任务已人工终止/, '文本核对不应再显示终止文案');
  assert.doesNotMatch(checkText.out, /\[aborted\]/, '文本核对不应再显示 aborted 状态');
});

/**
 * 场景：清除后重新领取产生在途，refine check 回 running 且在途列表含新运行。
 * 输入：【文件】两条已接受未完善条目；【接口/命令】开轮 → 终止 → POST /api/refine/create 清除 →
 * refine next 领取 → refine check；独立观测 runs/ 目录新建运行记录互相印证。
 * 预期：status 为 running；currents 包含新领取的运行（runId 与 refine next 返回一致）；
 * runs/ 目录存在对应运行记录且条目一致。
 * 单号：BUG-20261204-003（EXPECT-03 / 验收标准 4，用例 SC-07）。
 */
test('C07 清除后重新领取产生在途：check 回 running', async function testC07CheckRunningAfterClaim(t) {
  // 输入：两条已接受条目；开轮 → 终止 → 开始（清除标记）。
  const items = [
    i_item(37, { status: 'accepted', description: '待补充' }),
    i_item(38, { status: 'accepted', description: '待补充' }),
  ];
  const f = await f_startRound(t, items);
  const aborted = await f_abortViaHttp(f);
  assert.equal(aborted.status, 200, '前置：终止应成功');
  const created = await f_createViaHttp(f);
  assert.equal(created.status, 200, '前置：开始应成功（清除标记）');
  assert.equal(f_readLoop(f).aborted, false, '前置：标记应已清除');

  // 操作：领取一条候选后再次核对。
  const run = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(run.stop, undefined, '前置：应能正常领取');
  const running = await f_agent.json(['refine', 'check']);

  // 预期 1：running 且 currents 包含新领取的运行。
  assert.equal(running.status, 'running', '有在途时核对应为 running');
  const current = running.currents.find((c) => c.runId === run.runId);
  assert.ok(current, '在途列表应包含新领取的运行');
  assert.equal(current.itemId, run.itemId, '在途条目应与领取返回一致');

  // 预期 2：与 runs/ 目录新建运行记录互相印证。
  const recordFile = `${f_runsDir()}/${run.runId}/run.json`;
  assert.equal(f.environment.fs.exists(recordFile), true, 'runs/ 目录应存在对应运行记录');
  const record = JSON.parse(f.environment.fs.readTextFile(recordFile));
  assert.equal(record.itemId, items[0].id, '运行记录条目应与领取一致');
});

/**
 * 场景：终止后，在途分析运行照常交回执并落账（回执路径不看终止标记）。
 * 输入：【文件】两条已接受未完善条目；【接口/命令】开轮 → 领取一条形成在途 → 终止 →
 * 在途子代理补全文档后 refine done 回执 → refine check 计数。
 * 预期：回执正常完成并落账（运行记录收尾为 done、计数相应更新）；loop.json 的 aborted
 * 保持 true 直到人工点「开始」。
 * 单号：BUG-20261204-003（EXPECT-04 / 验收标准 5，用例 SC-08）。
 */
test('C08 终止后在途分析运行照常交回执并落账', async function testC08InflightReceiptAfterAbort(t) {
  // 输入：两条已接受条目；开轮 → 领取首条形成在途 → 终止。
  const first = i_item(40, { status: 'accepted', description: '待补充' });
  const second = i_item(41, { status: 'accepted', description: '待补充' });
  const f = await f_startRound(t, [first, second]);
  const run = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(run.itemId, first.id, '前置：应领取首条形成在途');
  const aborted = await f_abortViaHttp(f);
  assert.equal(aborted.status, 200, '前置：终止应成功');
  assert.equal(f_readLoop(f).aborted, true, '前置：终止标记应为 true');

  // 操作：在途子代理按本来口径交回执（不做任何人工干预）。
  liteFs.appendFileSync(`${i_BOARD_ROOT}/data/requirements/${first.id}/README.md`, '\n补充业务说明与验收内容。\n');
  const done = await f_agent.json(['refine', 'done', run.runId, '--summary', '终止后照常回执']);

  // 预期 1：回执照常完成并落账——运行记录收尾为 done。
  assert.equal(done.result, 'done', '终止期间回执应成功');
  assert.equal(done.itemId, first.id, '回执应关联原条目');
  const record = JSON.parse(f.environment.fs.readTextFile(`${f_runsDir()}/${run.runId}/run.json`));
  assert.equal(record.phase, 'done', '运行记录应收尾为 done');

  // 预期 2：计数相应更新（完成 1、剩余 1）。
  const check = await f_agent.json(['refine', 'check']);
  assert.equal(check.counts.done, 1, '完成计数应更新为 1');
  assert.equal(check.counts.remaining, 1, '剩余候选应为第二条');

  // 预期 3：回执不改写终止标记——保持 true 直到人工点「开始」。
  assert.equal(f_readLoop(f).aborted, true, '终止标记应保持 true（回执不清除）');
});

/**
 * 场景：清除终止标记（点「开始」）不改写任何在途运行记录。
 * 输入：【文件】两条已接受未完善条目；【接口/命令】开轮 → 领取一条形成在途 → 终止 →
 * 记录在途运行快照 → POST /api/refine/create（第二条仍在队列，开始成功）→ 再读快照并核对 →
 * 该运行照常回执。
 * 预期：在途运行的 phase、owner、createdAt 等字段未被改写（前后快照一致）；check 的 currents
 * 仍包含该运行；该运行随后照常交回执。
 * 单号：BUG-20261204-003（EXPECT-04 / 验收标准 5，用例 SC-09）。
 */
test('C09 清除终止标记不改写任何在途运行', async function testC09CreateKeepsInflightRunIntact(t) {
  // 输入：两条已接受条目；开轮 → 领取首条形成在途 → 终止。
  const first = i_item(43, { status: 'accepted', description: '待补充' });
  const second = i_item(44, { status: 'accepted', description: '待补充' });
  const f = await f_startRound(t, [first, second]);
  const run = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(run.itemId, first.id, '前置：应领取首条形成在途');
  const aborted = await f_abortViaHttp(f);
  assert.equal(aborted.status, 200, '前置：终止应成功');
  assert.equal(f_readLoop(f).aborted, true, '前置：终止标记应为 true');

  // 留痕：在途运行记录快照（供「开始」后比对）。
  const recordFile = `${f_runsDir()}/${run.runId}/run.json`;
  assert.ok(f.environment.fs.exists(recordFile), '前置：在途运行记录应存在');
  const beforeText = f.environment.fs.readTextFile(recordFile);
  const before = JSON.parse(beforeText);

  // 操作：POST /api/refine/create（候选非空：第二条仍在队列）。
  const created = await f_createViaHttp(f);
  assert.equal(created.status, 200, '开始应成功（第二条候选仍在队列）');
  assert.equal(f_readLoop(f).aborted, false, '前置：标记应已清除');

  // 预期 1：在途运行记录前后快照一致——phase、owner、createdAt 等字段未被改写。
  const afterText = f.environment.fs.readTextFile(recordFile);
  assert.equal(afterText, beforeText, '在途运行记录内容不得被「开始」改写');
  const after = JSON.parse(afterText);
  assert.equal(after.phase, before.phase, 'phase 应保持原值');
  assert.equal(after.owner, before.owner, 'owner 应保持原值');
  assert.equal(after.createdAt, before.createdAt, 'createdAt 应保持原值');

  // 预期 2：check 的 currents 仍包含该运行。
  const check = await f_agent.json(['refine', 'check']);
  assert.ok(check.currents.some((c) => c.runId === run.runId), '核对在途列表仍应包含该运行');

  // 预期 3：该运行随后照常交回执。
  liteFs.appendFileSync(`${i_BOARD_ROOT}/data/requirements/${first.id}/README.md`, '\n补充业务说明与验收内容。\n');
  const done = await f_agent.json(['refine', 'done', run.runId, '--summary', '清除标记后照常回执']);
  assert.equal(done.result, 'done', '该运行随后应照常交回执');
});

/**
 * 场景：终止后重复点「开始」幂等——首次开始移除 abortedAt、重复开始不报错不复发终止。
 * 输入：【文件】两条已接受未完善条目；【接口】开轮 → 终止 → 记录 loop.json →
 * POST /api/refine/create（首次开始）→ 再次 POST /api/refine/create（重复点击）→ refine next。
 * 预期：首次开始后 aborted 为 false、abortedAt 键被移除、startedAt 为字符串（缺省形态落盘）；
 * 重复开始仍 200、aborted 保持 false、abortedAt 不复发；新会话照常领取候选。
 * 单号：BUG-20261204-003（EXPECT-01 恢复口径的重复操作幂等分支，用例 SC-10）。
 */
test('C10 终止后重复点「开始」幂等且 abortedAt 被移除', async function testC10RepeatedCreateIdempotentRemovesAbortedAt(t) {
  // 输入：两条已接受条目；开轮 → 终止（记下 abortedAt）。
  const first = i_item(46, { status: 'accepted', description: '待补充' });
  const second = i_item(48, { status: 'accepted', description: '待补充' });
  const f = await f_startRound(t, [first, second]);
  const aborted = await f_abortViaHttp(f);
  assert.equal(aborted.status, 200, '前置：终止应成功');
  const loopAborted = f_readLoop(f);
  assert.equal(loopAborted.aborted, true, '前置：终止标记应为 true');
  assert.equal(typeof loopAborted.abortedAt, 'string', '前置：终止应记录 abortedAt');

  // 操作：首次「开始」清除标记，再重复点一次「开始」。
  const created = await f_createViaHttp(f);
  assert.equal(created.status, 200, '首次开始应返回 200');
  const loopReset = f_readLoop(f);
  assert.equal(loopReset.aborted, false, '首次开始后 aborted 应为 false');
  assert.equal(loopReset.abortedAt, undefined, '首次开始应移除 abortedAt 键');
  assert.equal(typeof loopReset.startedAt, 'string', '首次开始应写新一轮 startedAt');
  const createdAgain = await f_createViaHttp(f);

  // 预期：重复开始幂等——不报错、不复发终止态；领取照常。
  assert.equal(createdAgain.status, 200, '重复点开始应仍返回 200');
  const loopAgain = f_readLoop(f);
  assert.equal(loopAgain.aborted, false, '重复开始后 aborted 应保持 false');
  assert.equal(loopAgain.abortedAt, undefined, '重复开始不得复发 abortedAt');
  const claimed = await f_agent.json(['refine', 'next', '--by', f_OWNER_NEW]);
  assert.equal(claimed.stop, undefined, '重复开始后应照常领取');
  assert.equal(claimed.itemId, first.id, '应领取到候选条目');
});

/**
 * 场景：连续两次终止（重复「终止本轮」）幂等——重复终止不改恢复语义，之后开始仍能恢复领取。
 * 输入：【文件】两条已接受未完善条目；【接口】开轮 → 连续两次 POST /api/refine/abort →
 * 基线确认领取被拒 → POST /api/refine/create → 新会话 refine next。
 * 预期：两次终止均 200，aborted 保持 true；领取仍被拒（拒绝不因重复终止而变化）；
 * 开始后标记清除、新会话正常领取。
 * 单号：BUG-20261204-003（EXPECT-01 恢复口径的重复终止分支，用例 SC-11）。
 */
test('C11 连续两次终止幂等且之后开始仍可恢复', async function testC11DoubleAbortStaysBlockedThenRecovers(t) {
  // 输入：两条已接受条目；开轮 → 连续两次终止。
  const first = i_item(50, { status: 'accepted', description: '待补充' });
  const second = i_item(52, { status: 'accepted', description: '待补充' });
  const f = await f_startRound(t, [first, second]);
  const aborted1 = await f_abortViaHttp(f);
  assert.equal(aborted1.status, 200, '第一次终止应成功');
  const aborted2 = await f_abortViaHttp(f);
  assert.equal(aborted2.status, 200, '第二次终止应成功（幂等）');
  assert.equal(f_readLoop(f).aborted, true, '重复终止后标记应为 true');

  // 基线：重复终止后领取仍被拒，再点「开始」。
  f_assertNextBlockedByAbort(await f_agent.run(['refine', 'next', '--by', f_OWNER]));
  const created = await f_createViaHttp(f);

  // 预期：开始清除标记、新会话恢复领取，不因重复终止历史变化。
  assert.equal(created.status, 200, '开始应返回 200');
  assert.equal(f_readLoop(f).aborted, false, '开始后标记应清除');
  const claimed = await f_agent.json(['refine', 'next', '--by', f_OWNER_NEW]);
  assert.equal(claimed.stop, undefined, '不得再返回 stop: aborted');
  assert.equal(claimed.itemId, first.id, '应领取到候选条目');
});

/**
 * 场景：loop.json 内容损坏（非法 JSON）时不误判为已终止——读取缺省形态视为未终止，
 * 派发与核对正常，再走「终止 → 开始」循环仍恢复。
 * 输入：【文件】两条已接受未完善条目；【注入】开轮建轮后把 loop.json 写成非法 JSON
 * （可控注入外部文件损坏，不经真实故障）；【接口/命令】refine next → refine check →
 * POST /api/refine/abort → POST /api/refine/create → 新会话 refine next。
 * 预期：损坏状态下 refine next 正常领取（不返回 stop: aborted）、check 不显示 aborted；
 * 终止后开始仍清除标记并恢复领取。
 * 单号：BUG-20261204-003（EXPECT-01 恢复口径的外部文件损坏分支，用例 SC-12）。
 */
test('C12 loop.json 损坏时不误判终止且恢复路径仍可用', async function testC12CorruptedLoopJsonNotTreatedAsAborted(t) {
  // 输入：两条已接受条目；开轮建轮后注入 loop.json 损坏。
  const first = i_item(54, { status: 'accepted', description: '待补充' });
  const second = i_item(56, { status: 'accepted', description: '待补充' });
  const f = await f_startRound(t, [first, second]);
  const loopFile = `${i_BOARD_ROOT}/runtime/refine/loop.json`;
  // 实现事实：首次「开始」无终止历史时 reset 走 changed:false 分支不落盘，loop.json 可能尚不存在；
  // 损坏注入直接写文件（缺目录自动建），对「已落盘被损坏」与「从未落盘但文件损坏」两种状态均成立。
  f.environment.fs.writeTextFile(loopFile, '{broken-json');

  // 预期 1：损坏状态下不误判终止——领取照常、核对不显示 aborted。
  const claimed1 = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(claimed1.stop, undefined, 'loop.json 损坏不得误判为已终止');
  assert.equal(claimed1.itemId, first.id, '损坏状态下应照常领取候选');
  const check = await f_agent.json(['refine', 'check']);
  assert.notEqual(check.status, 'aborted', '损坏状态下核对不得显示 aborted');

  // 预期 2：损坏状态下终止 → 开始的恢复路径仍完整可用。
  const aborted = await f_abortViaHttp(f);
  assert.equal(aborted.status, 200, '终止应成功');
  assert.equal(f_readLoop(f).aborted, true, '终止标记应为 true');
  const created = await f_createViaHttp(f);
  assert.equal(created.status, 200, '开始应返回 200');
  assert.equal(f_readLoop(f).aborted, false, '开始后标记应清除');
  const claimed2 = await f_agent.json(['refine', 'next', '--by', f_OWNER_NEW]);
  assert.equal(claimed2.stop, undefined, '恢复后应照常领取');
  assert.equal(claimed2.itemId, second.id, '应领取到下一条候选');
});

/**
 * 场景：从未建轮（loop.json 不存在）时点「开始」：不因缺文件报错、不落入终止态，领取照常。
 * 输入：【文件】一条已接受未完善条目；【接口/命令】只打开任务面板（不点开始、无 loop.json）→
 * POST /api/refine/create → 新会话 refine next → 终止 → 开始 → 再领取（回归恢复路径）。
 * 预期：create 返回 200；loop.json 若存在则 aborted 不得为 true（缺文件不得被当终止）；
 * 领取正常；之后的终止 → 开始循环仍恢复。
 * 单号：BUG-20261204-003（EXPECT-01 恢复口径的空状态分支，用例 SC-13）。
 */
test('C13 从未建轮时点「开始」不落入终止态且领取照常', async function testC13CreateWithoutLoopFileStartsFresh(t) {
  // 输入：一条已接受条目；只打开面板（无 loop.json）。
  const first = i_item(58, { status: 'accepted', description: '待补充' });
  const second = i_item(60, { status: 'accepted', description: '待补充' });
  const f = await i_openRefine(t, i_boardData({ items: [first, second] }));
  const loopFile = `${i_BOARD_ROOT}/runtime/refine/loop.json`;
  assert.equal(f.environment.fs.exists(loopFile), false, '前置：未点开始时不应有 loop.json');

  // 操作：直接点「开始」并领取。
  const created = await f_createViaHttp(f);
  assert.equal(created.status, 200, '未建轮时开始应返回 200');
  if (f.environment.fs.exists(loopFile)) {
    assert.notEqual(f_readLoop(f).aborted, true, '缺省形态不得被当作已终止');
  }
  const claimed1 = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(claimed1.stop, undefined, '未建轮开始后应照常领取');
  assert.equal(claimed1.itemId, first.id, '应领取到候选条目');

  // 回归：空状态开始的恢复路径之后，终止 → 开始仍完整可用。
  const aborted = await f_abortViaHttp(f);
  assert.equal(aborted.status, 200, '终止应成功');
  const createdAgain = await f_createViaHttp(f);
  assert.equal(createdAgain.status, 200, '再次开始应返回 200');
  assert.equal(f_readLoop(f).aborted, false, '再次开始后标记应清除');
  const claimed2 = await f_agent.json(['refine', 'next', '--by', f_OWNER_NEW]);
  assert.equal(claimed2.stop, undefined, '空状态开始后的恢复路径应可用');
  assert.equal(claimed2.itemId, second.id, '应领取到下一条候选');
});

/**
 * 场景：终止后在途运行走失败口径回执（atb refine fail）：落账 failed、终止标记保持，
 * 之后点「开始」仍恢复领取（EXPECT-04 失败分支与恢复闭环）。
 * 输入：【文件】两条已接受未完善条目；【接口/命令】开轮 → 领取首条形成在途 → 终止 →
 * atb refine fail 回执 → refine check 计数 → 基线确认领取仍被拒 → POST /api/refine/create →
 * 新会话 refine next 领取第二条。
 * 预期：失败回执照常落账（运行记录 phase failed、counts.failed 为 1）；aborted 保持 true、
 * 领取仍被拒；开始后标记清除、新会话领取到第二条候选。
 * 单号：BUG-20261204-003（EXPECT-04 失败口径分支 + EXPECT-01 恢复闭环，用例 SC-14）。
 */
test('C14 终止后在途运行失败回执落账且之后开始仍恢复', async function testC14FailedReceiptAfterAbortThenRecover(t) {
  // 输入：两条已接受条目；开轮 → 领取首条形成在途 → 终止。
  const first = i_item(62, { status: 'accepted', description: '待补充' });
  const second = i_item(64, { status: 'accepted', description: '待补充' });
  const f = await f_startRound(t, [first, second]);
  const run = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(run.itemId, first.id, '前置：应领取首条形成在途');
  const aborted = await f_abortViaHttp(f);
  assert.equal(aborted.status, 200, '前置：终止应成功');
  assert.equal(f_readLoop(f).aborted, true, '前置：终止标记应为 true');

  // 操作：在途运行按失败口径交回执。
  const failed = await f_agent.json(['refine', 'fail', run.runId, '--reason', '子代理执行失败']);

  // 预期 1：失败回执照常落账，不受终止标记拒绝。
  assert.equal(failed.result, 'failed', '终止期间失败回执应成功');
  const record = JSON.parse(f.environment.fs.readTextFile(`${f_runsDir()}/${run.runId}/run.json`));
  assert.equal(record.phase, 'failed', '运行记录应收尾为 failed');

  // 预期 2：计数更新且终止标记保持——领取仍被拒。
  const check = await f_agent.json(['refine', 'check']);
  assert.equal(check.counts.failed, 1, '失败计数应更新为 1');
  assert.equal(f_readLoop(f).aborted, true, '失败回执不得清除终止标记');
  f_assertNextBlockedByAbort(await f_agent.run(['refine', 'next', '--by', f_OWNER_NEW]));

  // 预期 3：点「开始」后恢复领取到第二条候选。
  const created = await f_createViaHttp(f);
  assert.equal(created.status, 200, '开始应返回 200');
  assert.equal(f_readLoop(f).aborted, false, '开始后标记应清除');
  const claimed = await f_agent.json(['refine', 'next', '--by', f_OWNER_NEW]);
  assert.equal(claimed.stop, undefined, '失败分支之后开始应恢复领取');
  assert.equal(claimed.itemId, second.id, '应领取到第二条候选');
});
