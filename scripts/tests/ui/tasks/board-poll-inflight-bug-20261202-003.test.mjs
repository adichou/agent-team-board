// 看板主轮询的在途保护（BUG-20261202-003）浏览器黑盒用例：真实页面真实轮询，环境边界使用
// litenvi-node（lite 链）。观察口径是假环境的请求账本：服务端把 /api/board 的回包用闸门挂起，
// 挂起期间到达的请求照样计入账本。轮询节拍是真实时钟（2 秒一轮），所以本文件用真实等待，不用假时钟。
// 用例注释格式：用例上方一段「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_boardData, i_item } from '../../lib/lite-board.mjs';

const f_BOARD_PATH = '/api/board';
const f_POLL_INTERVAL_MS = 2000;

// 真实等待，让页面按 2 秒节拍自然轮询若干轮。
const f_waitPollRounds = (f, rounds) => f.page.waitForTimeout(f_POLL_INTERVAL_MS * rounds + 500);

/**
 * 场景：列表接口回包被挂起期间，页面不再发起新一轮列表请求。
 * 输入：【服务端】/api/board 的回包挂起（不自动放行）；【时钟】真实等待 10 秒以上。
 * 预期：挂起期间账本里 /api/board 的请求数不再增加（同一时刻最多一个在途）。
 * 两条用例共用的装配步骤，本身不是用例。
 */
async function f_holdBoardResponses(t, f) {
  const gate = Promise.withResolvers();
  const remove = f.environment.http.injectFault({ method: 'GET', path: f_BOARD_PATH, phase: 'response', wait: gate.promise });
  const release = () => { gate.resolve(); remove(); };
  t.after(release);
  // 等第一条被挂起的请求进入账本（装配自检：闸门确实命中）
  const held = f.requests('GET', f_BOARD_PATH).length;
  await expect.poll(() => f.requests('GET', f_BOARD_PATH).length, { timeout: 10_000, message: '注入闸门后应有一条 /api/board 请求被挂起' }).toBeGreaterThan(held);
  return release;
}

/**
 * 场景：列表接口回包被挂起期间，页面不再发起新一轮列表请求；接口正常时节拍与随行刷新不变。
 * 输入：【服务端】/api/board 的回包挂起（不自动放行）；【时钟】真实等待 10.5 秒（约 5 个周期）。
 * 预期：挂起期间账本里 /api/board 的请求数不再增加；放行后恢复轮询。
 * 单号：BUG-20261202-003（EXPECT-01；开头的节拍断言对应 EXPECT-03）。
 */
test('testBoardPollSkipsWhileListRequestInFlight', async function testBoardPollSkipsWhileListRequestInFlight(t) {
  // 输入：一条已计划条目，看板按默认视口打开
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'planned' })] }));
  // 预期 1（EXPECT-03 护栏）：接口正常时仍约每 2 秒一轮，随主轮询刷新的待确认接口照常请求
  const normalBefore = f.requests('GET', f_BOARD_PATH).length;
  const holdsBefore = f.requests('GET', '/api/holds').length;
  await f_waitPollRounds(f, 3);
  const normalRounds = f.requests('GET', f_BOARD_PATH).length - normalBefore;
  assert.ok(normalRounds >= 2 && normalRounds <= 5, `接口正常时 6.5 秒内应轮询 2～5 轮（实际 ${normalRounds} 轮）`);
  assert.ok(f.requests('GET', '/api/holds').length > holdsBefore, '接口正常时待确认接口应随主轮询刷新');
  // 输入：把 /api/board 的回包挂起，等第一条被挂起的请求进入账本
  const release = await f_holdBoardResponses(t, f);
  const heldCount = f.requests('GET', f_BOARD_PATH).length;
  try {
    // 输入：真实等待 10.5 秒（约 5 个轮询周期）
    await f_waitPollRounds(f, 5);
    // 预期 2（EXPECT-01）：上一轮没返回时不发起新一轮，账本里只有那 1 条在途请求
    assert.equal(f.requests('GET', f_BOARD_PATH).length, heldCount,
      `列表请求挂起 10.5 秒期间不得再发起新一轮（预期维持 ${heldCount} 条，实际 ${f.requests('GET', f_BOARD_PATH).length} 条）`);
  } finally {
    release();
  }
  // 预期 3（EXPECT-01 放行部分）：放行后轮询恢复
  await expect.poll(() => f.requests('GET', f_BOARD_PATH).length, { timeout: 10_000, message: '放行后应恢复轮询' }).toBeGreaterThan(heldCount);
});

/**
 * 场景：接口由慢恢复正常后，页面回到正常节奏，没有成批的积压请求。
 * 输入：【服务端】/api/board 回包先挂起 6.5 秒再放行；放行后再挂起一次并观察 6.5 秒。
 * 预期：恢复后回到在线态并继续轮询；再次变慢时在途列表请求始终只有 1 条。
 * 单号：BUG-20261202-003（EXPECT-02）。
 */
test('testBoardPollResumesNormalRhythmAfterSlowPeriod', async function testBoardPollResumesNormalRhythmAfterSlowPeriod(t) {
  // 输入：一条已计划条目，看板按默认视口打开
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'planned' })] }));
  // 输入：先让接口慢 6.5 秒以上（回包挂起），再恢复
  const release = await f_holdBoardResponses(t, f);
  await f_waitPollRounds(f, 3);
  release();
  // 预期 1（装配自检）：恢复后页面回到在线态并继续轮询
  await expect(f.page.locator('#pollState'), '恢复后应回到在线态').toHaveText('●');
  const resumedBefore = f.requests('GET', f_BOARD_PATH).length;
  await expect.poll(() => f.requests('GET', f_BOARD_PATH).length, { timeout: 10_000, message: '恢复后应继续轮询' }).toBeGreaterThan(resumedBefore);
  // 输入：稳定后再次让接口变慢，观察一个周期
  const beforeSlow = f.requests('GET', f_BOARD_PATH).length;
  const releaseAgain = await f_holdBoardResponses(t, f);
  try {
    const heldCount = f.requests('GET', f_BOARD_PATH).length;
    await f_waitPollRounds(f, 3);
    // 预期 2（EXPECT-02）：没有成批积压——变慢期间在途请求始终只有 1 条。
    // f_holdBoardResponses 要等被扣住的那条请求计入账本才返回，所以 heldCount 已经包含它：
    // 扣住后恰好多出这 1 条，之后 6.5 秒里不再增加
    const afterSlow = f.requests('GET', f_BOARD_PATH).length;
    assert.equal(heldCount, beforeSlow + 1,
      `再次变慢时应恰好有 1 条列表请求被扣住（预期 ${beforeSlow + 1} 条，实际 ${heldCount} 条）`);
    assert.equal(afterSlow, heldCount,
      `恢复后再次变慢时在途列表请求应始终只有 1 条（预期维持 ${heldCount} 条，实际 ${afterSlow} 条）`);
  } finally {
    releaseAgain();
  }
});
