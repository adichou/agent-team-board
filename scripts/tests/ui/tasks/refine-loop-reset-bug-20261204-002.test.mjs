// AI 分析 loop 终止后再开新一轮：面板「开始」（POST /api/refine/create）清除终止标记，
// 派发与核对恢复；无候选报错与未点「开始」时保持终止语义；在途回执不受影响。
// 用例对应 BUG-20261204-002 的 C01～C06（README EXPECT-01～04 / 验收标准 AC-01～06）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_openRefine, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/batch-util.mjs';

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'refine-loop-reset';
const f_LOOP_FILE = `${i_BOARD_ROOT}/runtime/refine/loop.json`;
const f_runsDir = () => `${i_BOARD_ROOT}/runtime/refine/runs`;
const f_readLoop = (f) => JSON.parse(f.environment.fs.readTextFile(f_LOOP_FILE));

/**
 * 装配：任务页「AI 分析」面板 + 已接受条目，点「开始」开出实时 loop。
 * 只做装配和开轮，不含断言。
 */
async function f_startRound(t, items) {
  const f = await i_openRefine(t, i_boardData({ items }));
  const created = f.page.waitForResponse((response) =>
    response.url().includes('/api/refine/create') && response.request().method() === 'POST');
  await expect(f.page.locator('#refineCreate'), '装配：开轮前应显示「开始」按钮').toBeEnabled();
  await f.page.locator('#refineCreate').click();
  const response = await created;
  return { f, response };
}

/**
 * 操作：面板点「终止本轮」并二次确认，等抽屉渲染出终止态。
 * 只做页面操作，不含断言（前置确认由用例自行读 loop.json）。
 */
async function f_abortViaPanel(f) {
  await f.page.locator('#refineAbort').click();
  await f.page.locator('.confirm-box .modal-foot button', { hasText: '终止任务' }).click();
  await expect(f.page.locator('#batchDrawer'), '终止后抽屉应显示已终止').toContainText('已终止');
}

/**
 * 操作：面板点「启动新一轮」（终止/收尾态的「开始」入口，调用 POST /api/refine/create），
 * 返回该 POST 的响应。
 * 只做页面操作，不含断言。
 */
async function f_restartViaPanel(f) {
  const created = f.page.waitForResponse((response) =>
    response.url().includes('/api/refine/create') && response.request().method() === 'POST');
  await f.page.locator('#refineNext').click();
  return created;
}

/**
 * 场景：AI 分析 loop 被人工终止后，面板再点「开始」开出新一轮并清除终止标记。
 * 输入：【文件】两条已接受未完善条目；【界面】开轮 → 领取一条形成在途 → 终止本轮 → 再点「启动新一轮」。
 * 预期：POST /api/refine/create 返回 200 与调度提示词；loop.json 的 aborted 变回 false、
 * abortedAt 移除且其余内容不破坏；面板不再显示「已终止」；已接受条目状态不被改动。
 * 单号：BUG-20261204-002（EXPECT-01 / AC-01，用例 C01）。
 */
test('C01 终止后点「开始」开出新一轮并清除终止标记', async function testC01RestartClearsAbortFlag(t) {
  // 输入：两条已接受条目；开轮 → 领取一条（面板终止按钮随运行记录出现）→ 终止。
  const first = i_item(1, { status: 'accepted', description: '待补充' });
  const second = i_item(2, { status: 'accepted', description: '待补充' });
  const { f } = await f_startRound(t, [first, second]);
  const claimed = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(claimed.itemId, first.id, '前置：应领取首条形成在途');
  await f_abortViaPanel(f);
  const aborted = f_readLoop(f);
  assert.equal(aborted.aborted, true, '前置：终止标记应为 true');
  assert.ok(aborted.abortedAt, '前置：终止时间应已记录');

  // 操作：终止态面板点「启动新一轮」（POST /api/refine/create）。
  const created = await f_restartViaPanel(f);
  assert.equal(created.status(), 200, '开始应返回 200');
  const body = await created.json();
  assert.equal(body.ok, true, '开始应返回 ok');
  assert.ok(body.prompt && String(body.prompt).length > 0, '应返回调度提示词');

  // 预期 1：终止标记清除，abortedAt 一并移除，文件其余内容不破坏。
  const loop = f_readLoop(f);
  assert.equal(loop.aborted, false, 'aborted 应变回 false');
  assert.equal('abortedAt' in loop, false, 'abortedAt 应被移除');
  assert.deepEqual(Object.keys(loop).sort(), ['aborted', 'startedAt', 'version'], '文件其余内容应保持重置形态');

  // 预期 2：面板不再显示「已终止」（本轮刷新 + 刷新页面两个时机）。
  await expect(f.page.locator('#batchDrawer'), '开轮后面板应离开终止态').not.toContainText('已终止');
  await f.page.reload();
  await expect(f.page.locator('#batchDrawer'), '刷新页面后同样不显示已终止').not.toContainText('已终止');

  // 预期 3：已接受条目的状态不被这次操作改动。
  for (const item of [first, second]) {
    const status = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${item.id}.json`));
    assert.equal(status.status, 'accepted', `${item.id} 应保持已接受`);
  }
});

/**
 * 场景：终止标记清除后，子代理领取恢复正常。
 * 输入：【文件】两条已接受未完善条目；【界面】开轮 → 领取一条 → 终止 → 再点「开始」；
 * 【命令】refine next / check。
 * 预期：next 不再返回 stop: aborted，领到剩余的已接受条目并产生运行记录；check 显示该运行在途、
 * nextAction 为 continue（仍有剩余候选）。
 * 单号：BUG-20261204-002（EXPECT-02 / AC-02，用例 C02）。
 */
test('C02 清除标记后 refine next 能正常领取', async function testC02NextClaimsAfterRestart(t) {
  // 输入：两条已接受条目；开轮 → 领取一条 → 终止 → 再开始（清除标记）。
  const first = i_item(3, { status: 'accepted', description: '待补充' });
  const second = i_item(4, { status: 'accepted', description: '待补充' });
  const { f } = await f_startRound(t, [first, second]);
  const claimed = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(claimed.itemId, first.id, '前置：应领取首条形成在途');
  await f_abortViaPanel(f);
  const created = await f_restartViaPanel(f);
  assert.equal(created.status(), 200, '前置：新一轮应开出');

  // 操作：子代理领取剩余候选。
  const run = await f_agent.json(['refine', 'next', '--by', f_OWNER]);

  // 预期 1：不再终止拦截，领到已接受条目并产生运行编号。
  assert.equal(run.stop, undefined, '不得返回 stop');
  assert.equal(run.itemId, second.id, '应领取剩余的已接受条目');
  assert.ok(run.runId, '应产生运行编号');

  // 预期 2：产生对应的运行记录，条目按既有口径进入运行中。
  assert.equal(f.environment.fs.exists(`${f_runsDir()}/${run.runId}/run.json`), true, '应产生对应的运行记录');
  const check = await f_agent.json(['refine', 'check']);
  assert.equal(check.status, 'running', '有在途时核对应为 running');
  assert.equal(check.currents[0] && check.currents[0].runId, run.runId, '在途列表应含本次运行');
});

/**
 * 场景：终止标记清除后，调度核对回到 idle / running，不再报终止。
 * 输入：【文件】三条已接受未完善条目；【接口】开轮 → POST /api/refine/abort 终止（README 允许的
 * 构造方式，无运行记录时面板无终止按钮）→ POST /api/refine/create 再开始；【命令】refine check / next。
 * 预期：无在途时 status 为 idle，领取后为 running；nextAction 均为 continue，notice 不再提示人工终止。
 * 单号：BUG-20261204-002（EXPECT-02 / AC-03，用例 C03）。
 */
test('C03 清除标记后 refine check 回到 idle 或 running', async function testC03CheckRecoversAfterRestart(t) {
  // 输入：三条已接受条目；开轮 → 终止（公开接口）→ 再开始（公开接口，清除标记）。
  const items = [
    i_item(5, { status: 'accepted', description: '待补充' }),
    i_item(6, { status: 'accepted', description: '待补充' }),
    i_item(7, { status: 'accepted', description: '待补充' }),
  ];
  const { f } = await f_startRound(t, items);
  const abortedResp = await f.environment.http.request('POST', '/api/refine/abort', {});
  assert.equal(abortedResp.status, 200, '前置：终止应成功');
  assert.equal(f_readLoop(f).aborted, true, '前置：终止标记应为 true');
  const created = await f.environment.http.request('POST', '/api/refine/create', {});
  assert.equal(created.status, 200, '前置：新一轮应开出');
  assert.equal(f_readLoop(f).aborted, false, '前置：C01 已执行（终止标记已清除）');

  // 预期 1：无在途时核对为 idle 且可继续。
  const idle = await f_agent.json(['refine', 'check']);
  assert.equal(idle.status, 'idle', '无在途时核对应为 idle');
  assert.equal(idle.nextAction, 'continue', '无在途且有候选时应继续');
  assert.doesNotMatch(idle.notice || '', /任务已人工终止/, '不应再提示人工终止');

  // 操作：领取一条后再次核对。
  const run = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(run.itemId, items[0].id, '应能正常领取');

  // 预期 2：有在途时核对为 running 且可继续（其余候选仍在）。
  const running = await f_agent.json(['refine', 'check']);
  assert.equal(running.status, 'running', '有在途时核对应为 running');
  assert.equal(running.nextAction, 'continue', '有剩余候选且未达并行时应继续');
  assert.doesNotMatch(running.notice || '', /任务已人工终止/, '不应再提示人工终止');
});

/**
 * 场景：没有可完善候选时点「开始」，报错且终止标记保留。
 * 输入：【文件】一条已接受条目；【界面】开轮 → 领取并补全文档回执（候选清空）→ 终止；
 * 【接口】面板「开始」所调用的 POST /api/refine/create（此时候选为空，面板按钮已禁用并说明，
 * 这里按公开接口核对其黑盒行为）。
 * 预期：返回「当前没有可完善候选…」错误、不带调度提示词；loop.json 的 aborted 保持 true；
 * 面板仍显示「已终止」。
 * 单号：BUG-20261204-002（EXPECT-03 / AC-04，用例 C04）。
 */
test('C04 没有可完善候选时点「开始」报错且终止标记保留', async function testC04NoCandidatesKeepsAbortFlag(t) {
  // 输入：一条已接受条目；领取并补全文档回执（候选清空），随后终止。
  const item = i_item(8, { status: 'accepted', description: '待补充' });
  const { f } = await f_startRound(t, [item]);
  const run = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(run.itemId, item.id, '前置：应领取唯一条目');
  liteFs.appendFileSync(`${i_BOARD_ROOT}/data/requirements/${item.id}/README.md`, '\n补充业务说明与验收内容。\n');
  const done = await f_agent.json(['refine', 'done', run.runId, '--summary', '补全文档']);
  assert.equal(done.result, 'done', '前置：回执应完成');
  const candidates = await f.environment.http.request('GET', '/api/refine/candidates');
  assert.equal(candidates.json.candidates.length, 0, '前置：候选应已清空');
  const aborted = await f.environment.http.request('POST', '/api/refine/abort', {});
  assert.equal(aborted.status, 200, '前置：终止应成功');
  assert.equal(f_readLoop(f).aborted, true, '前置：终止标记应为 true');

  // 操作：无候选时点「开始」（面板「开始」按钮此刻禁用并说明，接口行为按公开接口核对）。
  const response = await f.environment.http.request('POST', '/api/refine/create', {});

  // 预期 1：报错、无调度提示词，不开新一轮。
  assert.equal(response.status, 400, '应返回错误状态');
  assert.match(response.json.error, /当前没有可完善候选/, '应说明没有可完善候选');
  assert.equal(response.json.prompt, undefined, '不得返回调度提示词');

  // 预期 2：终止标记保留，面板仍显示「已终止」。
  const loop = f_readLoop(f);
  assert.equal(loop.aborted, true, '终止标记应保持 true');
  assert.ok(loop.abortedAt, '终止时间应保留');
  await f.page.reload();
  await expect(f.page.locator('#batchDrawer'), '面板应仍显示已终止').toContainText('已终止');
});

/**
 * 场景：终止后未点「开始」，后台子代理领取仍被终止拦截。
 * 输入：【文件】两条已接受未完善条目；【接口】开轮 → POST /api/refine/abort 终止（不点开始）；
 * 【命令】refine next / check。
 * 预期：next 以非零退出返回「任务已终止：不再派发后续项」，不产生新运行记录；check 仍报
 * aborted / stop；loop.json 的 aborted 保持 true。
 * 单号：BUG-20261204-002（EXPECT-03 / AC-05，用例 C05）。
 */
test('C05 未点「开始」前后台领取仍被终止拦截', async function testC05NextStillBlockedBeforeRestart(t) {
  // 输入：两条已接受条目（候选非空）；开轮 → 终止（公开接口），不点开始。
  const first = i_item(9, { status: 'accepted', description: '待补充' });
  const second = i_item(10, { status: 'accepted', description: '待补充' });
  const { f } = await f_startRound(t, [first, second]);
  const aborted = await f.environment.http.request('POST', '/api/refine/abort', {});
  assert.equal(aborted.status, 200, '前置：终止应成功');
  assert.equal(f_readLoop(f).aborted, true, '前置：终止标记应为 true');

  // 操作：后台子代理尝试领取。
  const blocked = await f_agent.run(['refine', 'next', '--by', f_OWNER]);

  // 预期 1：领取被拒、无新运行记录。
  assert.notEqual(blocked.code, 0, '终止后领取应失败');
  assert.match(blocked.err + blocked.out, /任务已终止：不再派发后续项/, '应说明任务已终止');
  assert.equal(f.environment.fs.exists(f_runsDir()) ? f.environment.fs.listDir(f_runsDir()).length : 0, 0, '不得产生新运行记录');

  // 预期 2：核对仍报终止，标记保留。
  const check = await f_agent.json(['refine', 'check']);
  assert.equal(check.status, 'aborted', '核对应为 aborted');
  assert.equal(check.nextAction, 'stop', '核对应建议停止');
  assert.equal(f_readLoop(f).aborted, true, '终止标记应保持 true');
});

/**
 * 场景：终止后与再开新一轮后，在途运行回执不受影响（回归）。
 * 输入：【文件】两条已接受未完善条目；【界面】开轮 → 领取一条 → 终止；【命令】在途子代理补全文档后
 * refine done；【界面】再点「开始」开新一轮；【命令】refine next 领取剩余候选。
 * 预期：终止期间 done 回执照常成功；再开新一轮后原运行记录不被改写或清除；新一轮只领剩余的
 * 已接受未完善条目，不重跑已完善条目。
 * 单号：BUG-20261204-002（EXPECT-04 / AC-06，用例 C06）。
 */
test('C06 终止与再开都不影响在途运行交回执', async function testC06InflightReceiptUnaffected(t) {
  // 输入：两条已接受条目；领取第一条形成在途，随后终止本轮。
  const first = i_item(11, { status: 'accepted', description: '待补充' });
  const second = i_item(12, { status: 'accepted', description: '待补充' });
  const { f } = await f_startRound(t, [first, second]);
  const run = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(run.itemId, first.id, '前置：应领取第一条');
  await f_abortViaPanel(f);

  // 操作：在途子代理按本来口径交回执（不做任何人工干预）。
  liteFs.appendFileSync(`${i_BOARD_ROOT}/data/requirements/${first.id}/README.md`, '\n补充业务说明与验收内容。\n');
  const done = await f_agent.json(['refine', 'done', run.runId, '--summary', '终止后照常回执']);

  // 预期 1：回执照常成功，条目按回执口径完成。
  assert.equal(done.result, 'done', '终止期间回执应成功');
  assert.equal(done.itemId, first.id, '回执应关联原条目');

  // 留痕：原运行记录快照（供再开新一轮后比对）。
  const runFile = `${f_runsDir()}/${run.runId}/run.json`;
  assert.ok(f.environment.fs.exists(runFile), '原运行记录应存在');
  const before = f.environment.fs.readTextFile(runFile);

  // 操作：再点「开始」开新一轮。
  const created = await f_restartViaPanel(f);
  assert.equal(created.status(), 200, '新一轮应开出');

  // 预期 2：原运行记录不被改写或清除。
  assert.equal(f.environment.fs.exists(runFile), true, '原运行记录不得被清除');
  assert.equal(f.environment.fs.readTextFile(runFile), before, '原运行记录内容不得被改写');

  // 预期 3：新一轮只领剩余候选，不重跑已完善条目。
  const next = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(next.itemId, second.id, '应领取剩余候选');
  assert.notEqual(next.runId, run.runId, '应是新的运行记录');
});
