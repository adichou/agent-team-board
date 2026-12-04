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

/**
 * 场景：反复「终止 → 再开」循环与重复终止操作，每次再开都清除终止标记并恢复派发。
 * 输入：【文件】三条已接受未完善条目；【界面/接口】开轮 → 领取 → 终止（面板）→ 再开（面板）→
 * 再领取 → 连续两次终止（公开接口，重复操作）→ 再开（公开接口）→ 再领取。
 * 预期：每次再开返回 200，loop.json 的 aborted 回 false、abortedAt 移除且回到重置形态；每次再开后
 * refine next 都能继续领取；重复终止不报错且标记保持 true。
 * 单号：BUG-20261204-002（EXPECT-01/02 补充分支，QA 用例 C07）。
 */
test('C07 反复终止-再开循环每次都清除标记并恢复派发', async function testC07RepeatedAbortRestartCycles(t) {
  // 输入：三条已接受条目；第一轮领取形成在途。
  const items = [
    i_item(13, { status: 'accepted', description: '待补充' }),
    i_item(14, { status: 'accepted', description: '待补充' }),
    i_item(15, { status: 'accepted', description: '待补充' }),
  ];
  const { f } = await f_startRound(t, items);
  const run1 = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(run1.itemId, items[0].id, '前置：第一轮应领取首条');

  // 第一轮：面板终止 → 面板再开 → 标记清除、可继续领取。
  await f_abortViaPanel(f);
  assert.equal(f_readLoop(f).aborted, true, '前置：第一轮终止标记应为 true');
  const restart1 = await f_restartViaPanel(f);
  assert.equal(restart1.status(), 200, '第一次再开应返回 200');
  let loop = f_readLoop(f);
  assert.equal(loop.aborted, false, '第一次再开后 aborted 应为 false');
  assert.equal('abortedAt' in loop, false, '第一次再开后 abortedAt 应移除');
  assert.deepEqual(Object.keys(loop).sort(), ['aborted', 'startedAt', 'version'], '第一次再开后文件应回到重置形态');
  const run2 = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(run2.itemId, items[1].id, '第一次再开后应能继续领取');

  // 第二轮：连续两次终止（重复操作）→ 接口再开 → 标记清除、可继续领取。
  const abort1 = await f.environment.http.request('POST', '/api/refine/abort', {});
  assert.equal(abort1.status, 200, '第二轮终止应成功');
  const abort2 = await f.environment.http.request('POST', '/api/refine/abort', {});
  assert.equal(abort2.status, 200, '重复终止应幂等成功');
  assert.equal(f_readLoop(f).aborted, true, '重复终止后标记应保持 true');
  const created2 = await f.environment.http.request('POST', '/api/refine/create', {});
  assert.equal(created2.status, 200, '第二次再开应返回 200');
  loop = f_readLoop(f);
  assert.equal(loop.aborted, false, '第二次再开后 aborted 应为 false');
  assert.equal('abortedAt' in loop, false, '第二次再开后 abortedAt 应移除');
  const run3 = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(run3.itemId, items[2].id, '第二次再开后应能领取剩余条目');
});

/**
 * 场景：再开新一轮后在途已达并行上限时，领取应报 busy（在途上限）而不是 aborted（终止）。
 * 输入：【文件】四条已接受未完善条目（并行上限 3）；【接口】开轮 → 领满 3 条在途 → 终止 →
 * 再开始（清除标记）；【命令】refine next / check / done。
 * 预期：终止期间领取仍报 stop: aborted；再开后领取报「在途已达 3」且不提「任务已终止」，
 * 不产生新运行；check 为 running 且 nextAction 为 needs_attention；任一在途回执后可补领第四条。
 * 单号：BUG-20261204-002（EXPECT-02 补充分支，QA 用例 C08）。
 */
test('C08 再开后在途达上限时领取报 busy 而非 aborted', async function testC08BusyNotAbortedAfterRestart(t) {
  // 输入：四条已接受条目；领满 3 条在途（并行上限 3）后终止、再开。
  const items = [
    i_item(16, { status: 'accepted', description: '待补充' }),
    i_item(17, { status: 'accepted', description: '待补充' }),
    i_item(18, { status: 'accepted', description: '待补充' }),
    i_item(19, { status: 'accepted', description: '待补充' }),
  ];
  const { f } = await f_startRound(t, items);
  const runs = [];
  for (let i = 0; i < 3; i++) {
    runs.push(await f_agent.json(['refine', 'next', '--by', f_OWNER]));
  }
  assert.equal(runs.filter((r) => r.runId).length, 3, '前置：应领满 3 条在途');
  const aborted = await f.environment.http.request('POST', '/api/refine/abort', {});
  assert.equal(aborted.status, 200, '前置：终止应成功');
  const blocked = await f_agent.run(['refine', 'next', '--by', f_OWNER]);
  assert.notEqual(blocked.code, 0, '前置：终止期间领取应失败');
  assert.match(blocked.err + blocked.out, /任务已终止：不再派发后续项/, '前置：终止期间应报终止拦截');
  const created = await f.environment.http.request('POST', '/api/refine/create', {});
  assert.equal(created.status, 200, '前置：再开应成功并清除标记');
  assert.equal(f_readLoop(f).aborted, false, '前置：再开后标记应已清除');

  // 操作：再开后在途仍达上限时尝试领取（busy 停止是预期调度态，exit 0 明确提示）。
  const busy = await f_agent.json(['refine', 'next', '--by', f_OWNER]);

  // 预期 1：返回 stop: busy（在途上限），不再返回 stop: aborted，且不产生新运行记录。
  assert.equal(busy.stop, 'busy', '应报在途上限停止而不是终止');
  assert.match(busy.notice || '', /在途已达 3/, '应说明在途已达上限');
  assert.equal(busy.itemId, undefined, '不得领取条目');
  assert.equal(f.environment.fs.listDir(f_runsDir()).length, 3, '不得产生新运行记录');

  // 预期 2：核对为 running 且 nextAction 为 needs_attention，不再报终止。
  const check = await f_agent.json(['refine', 'check']);
  assert.equal(check.status, 'running', '有在途时核对应为 running');
  assert.equal(check.nextAction, 'needs_attention', '在途达上限时应等待回执');
  assert.doesNotMatch(check.notice || '', /任务已人工终止/, '不应再提示人工终止');

  // 预期 3：任一在途回执后空出名额，可补领第四条。
  liteFs.appendFileSync(`${i_BOARD_ROOT}/data/requirements/${runs[0].itemId}/README.md`, '\n补充业务说明与验收内容。\n');
  const done = await f_agent.json(['refine', 'done', runs[0].runId, '--summary', '补全文档']);
  assert.equal(done.result, 'done', '前置：首条在途回执应成功');
  const run4 = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(run4.itemId, items[3].id, '空出名额后应领取第四条');
});

/**
 * 场景：loop.json 被人工删改后只剩终止标记（无 abortedAt 等字段，旧的手工恢复残留形态）时，
 * 再点「开始」仍能恢复到重置形态并正常派发。
 * 输入：【文件】两条已接受未完善条目；【接口】开轮 → 终止；【文件】把 loop.json 改写为只含
 * { version, aborted: true } 的残留形态；【接口】再点「开始」（POST /api/refine/create）。
 * 预期：再开返回 200，loop.json 回到 { aborted: false, startedAt, version } 重置形态、不补写
 * abortedAt；refine next 能正常领取；面板不再显示「已终止」。
 * 单号：BUG-20261204-002（EXPECT-01 补充分支，QA 用例 C09）。
 */
test('C09 人工残留的部分 loop.json 再开仍能恢复', async function testC09PartialLoopFileRecoversOnRestart(t) {
  // 输入：两条已接受条目；开轮 → 终止 → 把 loop.json 改写为只剩终止标记的残留形态。
  const first = i_item(20, { status: 'accepted', description: '待补充' });
  const second = i_item(21, { status: 'accepted', description: '待补充' });
  const { f } = await f_startRound(t, [first, second]);
  const aborted = await f.environment.http.request('POST', '/api/refine/abort', {});
  assert.equal(aborted.status, 200, '前置：终止应成功');
  liteFs.writeFileSync(f_LOOP_FILE, JSON.stringify({ version: 1, aborted: true }));
  assert.equal(f_readLoop(f).aborted, true, '前置：人工残留形态应为 aborted true');

  // 操作：残留形态下再点「开始」。
  const created = await f.environment.http.request('POST', '/api/refine/create', {});

  // 预期 1：再开成功，文件回到重置形态、不补写 abortedAt。
  assert.equal(created.status, 200, '再开应返回 200');
  const loop = f_readLoop(f);
  assert.equal(loop.aborted, false, 'aborted 应被清除');
  assert.equal('abortedAt' in loop, false, '不得补写 abortedAt');
  assert.deepEqual(Object.keys(loop).sort(), ['aborted', 'startedAt', 'version'], '文件应回到重置形态');

  // 预期 2：领取恢复、面板不再显示已终止。
  const run = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(run.itemId, first.id, '应能正常领取');
  await f.page.reload();
  await expect(f.page.locator('#batchDrawer'), '面板应离开终止态').not.toContainText('已终止');
  const status2 = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${second.id}.json`));
  assert.equal(status2.status, 'accepted', '未领取条目状态不得被改动');
});
