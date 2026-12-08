// 看板主轮询的在途保护（BUG-20261202-003）浏览器黑盒用例：真实页面，环境边界使用
// litenvi-node（lite 链）。观察口径是假环境的请求账本：服务端把 /api/board 的回包用闸门挂起，
// 挂起期间到达的请求照样计入账本。
// REQ-20261208-005：轮询节拍改走页面定时门面的周期 gate（timerMock + i_tickIntervals 逐轮推进）
// ——不用固定真实睡眠猜节拍，每轮推进都是可观察、确定性的完成信号；轮询注册进门面（board.mjs）
// 是生产路径，gate 只控制「何时到点」，轮询逻辑真实执行。
// 用例注释格式：用例上方一段「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_boardData, i_item } from '../../lib/lite-board.mjs';

const f_BOARD_PATH = '/api/board';

/**
 * 场景：列表接口回包被挂起期间，页面不再发起新一轮列表请求。
 * 输入：【服务端】/api/board 的回包挂起（不自动放行）；【时钟】周期 gate 推进若干轮。
 * 预期：挂起期间账本里 /api/board 的请求数不再增加（同一时刻最多一个在途）。
 * 两条用例共用的装配步骤，本身不是用例。
 */
async function f_holdBoardResponses(t, f) {
  const gate = Promise.withResolvers();
  const remove = f.environment.http.injectFault({ method: 'GET', path: f_BOARD_PATH, phase: 'response', wait: gate.promise });
  const release = () => { gate.resolve(); remove(); };
  t.after(release);
  // 推进一拍让请求发出，并等它以「未完成」形态进入账本（装配自检：闸门确实命中）
  const inFlightTick = f.environment.timers.i_tickIntervals();
  const held = f.requests('GET', f_BOARD_PATH).length;
  await expect.poll(() => f.requests('GET', f_BOARD_PATH).length, { timeout: 10_000, message: '注入闸门后应有一条 /api/board 请求被挂起' }).toBeGreaterThan(held);
  return { release, inFlightTick };
}

/**
 * 场景：列表接口回包被挂起期间，页面不再发起新一轮列表请求；接口正常时节拍与随行刷新不变。
 * 输入：【服务端】/api/board 的回包挂起（不自动放行）；【时钟】周期 gate：正常期推进 3 轮、挂起期推进 5 轮。
 * 预期：正常期每轮恰好一条列表请求且待确认接口随行刷新；挂起期间账本不再增加；放行后恢复轮询。
 * 单号：BUG-20261202-003（EXPECT-01；开头的节拍断言对应 EXPECT-03）。
 */
test('testBoardPollSkipsWhileListRequestInFlight', async function testBoardPollSkipsWhileListRequestInFlight(t) {
  // 输入：一条已计划条目，看板按默认视口打开（轮询进门面周期 gate，逐轮推进）
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'planned' })], timerMock: true }));
  // 预期 1（EXPECT-03 护栏）：每推进一轮恰发一次列表请求，随主轮询刷新的待确认接口照常请求
  const normalBefore = f.requests('GET', f_BOARD_PATH).length;
  const holdsBefore = f.requests('GET', '/api/holds').length;
  for (let round = 0; round < 3; round++) await f.environment.timers.i_tickIntervals();
  const normalRounds = f.requests('GET', f_BOARD_PATH).length - normalBefore;
  assert.equal(normalRounds, 3, `推进 3 轮应恰好轮询 3 次（实际 ${normalRounds} 轮）`);
  assert.ok(f.requests('GET', '/api/holds').length > holdsBefore, '接口正常时待确认接口应随主轮询刷新');
  // 输入：把 /api/board 的回包挂起（装配自检已推进出在途请求并等它入账）
  const { release, inFlightTick } = await f_holdBoardResponses(t, f);
  const heldCount = f.requests('GET', f_BOARD_PATH).length;
  try {
    // 输入：挂起期间再推进 5 轮（在途守卫应让这些轮次全部跳过）
    for (let round = 0; round < 5; round++) await f.environment.timers.i_tickIntervals();
    // 预期 2（EXPECT-01）：上一轮没返回时不发起新一轮，账本里只有那 1 条在途请求
    assert.equal(f.requests('GET', f_BOARD_PATH).length, heldCount,
      `列表请求挂起期间推进 5 轮不得再发起新一轮（预期维持 ${heldCount} 条，实际 ${f.requests('GET', f_BOARD_PATH).length} 条）`);
  } finally {
    release();
    await inFlightTick; // 先等挂起轮次的轮询回调落定（gate 契约：不落定就推进会被在途守卫跳过）
  }
  // 放行并落定后再推进一轮：在途守卫解除，新的一轮照常发出（gate 用法：轮询只在推进时发生）
  await f.environment.timers.i_tickIntervals();
  // 预期 3（EXPECT-01 放行部分）：放行后轮询恢复
  await expect.poll(() => f.requests('GET', f_BOARD_PATH).length, { timeout: 10_000, message: '放行后应恢复轮询' }).toBeGreaterThan(heldCount);
});

/**
 * 场景：接口由慢恢复正常后，页面回到正常节奏，没有成批的积压请求。
 * 输入：【服务端】/api/board 回包先挂起（推进 3 轮）再放行；放行后恢复轮询，再挂起一次推进 3 轮。
 * 预期：恢复后回到在线态并继续轮询；再次变慢时在途列表请求始终只有 1 条。
 * 单号：BUG-20261202-003（EXPECT-02）。
 */
test('testBoardPollResumesNormalRhythmAfterSlowPeriod', async function testBoardPollResumesNormalRhythmAfterSlowPeriod(t) {
  // 输入：一条已计划条目，看板按默认视口打开（轮询进门面周期 gate，逐轮推进）
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'planned' })], timerMock: true }));
  // 输入：先让接口慢几轮（回包挂起，逐轮推进），再恢复
  const { release, inFlightTick } = await f_holdBoardResponses(t, f);
  for (let round = 0; round < 3; round++) await f.environment.timers.i_tickIntervals();
  release();
  await inFlightTick; // 先等挂起轮次落定，否则下一拍会被在途守卫跳过（gate 契约）
  // 预期 1（装配自检）：恢复后页面回到在线态并继续轮询
  await expect(f.page.locator('#pollState'), '恢复后应回到在线态').toHaveText('●');
  const resumedBefore = f.requests('GET', f_BOARD_PATH).length;
  await f.environment.timers.i_tickIntervals();
  await expect.poll(() => f.requests('GET', f_BOARD_PATH).length, { timeout: 10_000, message: '恢复后应继续轮询' }).toBeGreaterThan(resumedBefore);
  // 输入：稳定后再次让接口变慢，观察数轮
  const beforeSlow = f.requests('GET', f_BOARD_PATH).length;
  const again = await f_holdBoardResponses(t, f);
  try {
    const heldCount = f.requests('GET', f_BOARD_PATH).length;
    for (let round = 0; round < 3; round++) await f.environment.timers.i_tickIntervals();
    // 预期 2（EXPECT-02）：没有成批积压——变慢期间在途请求始终只有 1 条。
    // f_holdBoardResponses 要等被扣住的那条请求计入账本才返回，所以 heldCount 已经包含它：
    // 扣住后恰好多出这 1 条，之后再推进的轮次不再增加
    const afterSlow = f.requests('GET', f_BOARD_PATH).length;
    assert.equal(heldCount, beforeSlow + 1,
      `再次变慢时应恰好有 1 条列表请求被扣住（预期 ${beforeSlow + 1} 条，实际 ${heldCount} 条）`);
    assert.equal(afterSlow, heldCount,
      `恢复后再次变慢时在途列表请求应始终只有 1 条（预期维持 ${heldCount} 条，实际 ${afterSlow} 条）`);
  } finally {
    again.release();
    await again.inFlightTick;
  }
});
