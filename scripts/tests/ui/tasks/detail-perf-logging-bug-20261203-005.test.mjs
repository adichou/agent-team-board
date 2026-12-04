// BUG-20261203-005 看板偶发长时间停在加载中：诊断日志黑盒用例（默认阈值 200 毫秒）。
// 真实页面真实接口，环境边界使用 litenvi-node（lite 链）：事件循环阻塞经测试进程同步
// Atomics.wait 制造（服务进程与用例同事件循环）。慢请求记录行为与浏览器观测用例在
// perf-cmd-log-bug-20261203-005.test.mjs（阈值 0）里；本文件另承担「未超阈值不写请求记录」
// 的负向核查（默认阈值 200 毫秒，正常请求远低于阈值）。
// 断言口径：agent-team-board/runtime/logs/perf.log（JSON 行）。
// 用例注释格式：用例上方一段「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_item, i_openReqBoard, i_BOARD_ROOT } from '../../lib/lite-board.mjs';

const f_PERF_LOG = `${i_BOARD_ROOT}/runtime/logs/perf.log`;
const f_THRESHOLD_MS = 200;

// 读诊断日志并逐行解析为对象；文件不存在时返回 null（由用例自行断言失败）。
function f_readPerfRecords(f) {
  if (!f.environment.fs.exists(f_PERF_LOG)) return null;
  return f.environment.fs.readTextFile(f_PERF_LOG).split('\n').filter((line) => line.trim()).map((line) => JSON.parse(line));
}

// 真实轮询等待条件成立；超时后以断言失败收口——保证行为未实现时用例以 ERR_ASSERTION
// 红灯呈现，而不是等待超时（等待本身交给 expect.poll，不用固定睡眠猜时序）。
async function f_pollAssert(condition, message, timeoutMs = 10_000) {
  try {
    await expect.poll(condition, { timeoutMs, message }).toBe(true);
  } catch {
    assert.ok(false, `${message}（等待 ${timeoutMs} 毫秒后仍未成立）`);
  }
}

// 等待 perf.log 出现至少一条满足条件的记录，返回匹配记录。
async function f_waitPerfRecord(f, predicate, message) {
  let matched = [];
  await f_pollAssert(async () => {
    matched = (f_readPerfRecords(f) || []).filter(predicate);
    return matched.length > 0;
  }, message);
  return matched;
}

/**
 * 场景：服务事件循环被同步阻塞约 2000 毫秒后，阻塞记录进 perf.log，时长不低于阈值；
 * 同时在默认阈值下核查未超阈值的正常请求不写 kind=request 记录（EXPECT-01 负向口径）。
 * 输入：【时钟】测试进程用 Atomics.wait 同步阻塞事件循环约 2000 毫秒（服务心跳被拖延）。
 *       阻塞时长取 2000 毫秒（心跳间隔 1000 毫秒的 2 倍）：任意长度等于 2 倍间隔的窗口必含
 *       一个落在窗口前半段的计划触发点，其被拖延到窗口结束时 delay 不低于 1000 毫秒，
 *       稳定超过阈值 200 毫秒；400 毫秒阻塞的相位取决于心跳起点，不能稳定覆盖（开发侧实测）。
 * 预期：perf.log 出现 kind=block 记录，阻塞时长不低于阈值且不低于 200 毫秒；
 *       打开看板后的正常请求（均远低于阈值 200 毫秒）没有 kind=request 记录。
 * 单号：BUG-20261203-005（EXPECT-03；负向核查对应 EXPECT-01）。
 */
test('testServiceBlockageLoggedWhenEventLoopStalls', async function testServiceBlockageLoggedWhenEventLoopStalls(t) {
  // 输入：看板打开（基线：空闲时不应已有阻塞记录——先阻塞再等日志，避免用先前记录误判）
  const f = await i_openReqBoard(t, i_boardData({ items: [i_item(1, { status: 'planned' })] }));
  const baseline = (f_readPerfRecords(f) || []).filter((r) => r.kind === 'block');
  assert.equal(baseline.length, 0, '基线：空闲时不应已有阻塞记录');
  // 负向核查（EXPECT-01）：默认阈值 200 毫秒下，打开看板产生的正常请求不应写请求记录
  const requestBaseline = (f_readPerfRecords(f) || []).filter((r) => r.kind === 'request');
  assert.equal(requestBaseline.length, 0, `基线：默认阈值下未超阈值的正常请求不应写 kind=request 记录（实际 ${JSON.stringify(requestBaseline.slice(0, 5))}）`);
  // 输入：同步阻塞事件循环约 2000 毫秒（明显大于 1 秒心跳间隔，超过阈值 200 毫秒）
  const shared = new Int32Array(new SharedArrayBuffer(4));
  const start = Date.now();
  Atomics.wait(shared, 0, 0, 2000);
  const stalled = Date.now() - start;
  assert.ok(stalled >= 2000, `装配自检：事件循环应被阻塞约 2000 毫秒（实际 ${stalled}）`);
  // 预期 1（EXPECT-03）：被拖延的心跳写出阻塞记录，时长不低于阈值
  const blocks = await f_waitPerfRecord(f, (r) => r.kind === 'block', '事件循环被阻塞应写 kind=block 记录');
  assert.ok(blocks.some((r) => r.ms >= f_THRESHOLD_MS), `阻塞时长应不低于阈值（预期 >=${f_THRESHOLD_MS}，记录 ${JSON.stringify(blocks)}）`);
  assert.ok(blocks.every((r) => typeof r.start === 'string' || typeof r.start === 'number'), '阻塞记录应含起止信息（start）');
  assert.ok(blocks.every((r) => typeof r.end === 'string' || typeof r.end === 'number'), '阻塞记录应含起止信息（end）');
});

/**
 * 场景：低于阈值的短暂阻塞（约 100 毫秒）不应写 kind=block 记录——心跳被拖延的时长
 * 不可能超过阻塞本身（约 100 毫秒 < 阈值 200 毫秒），负向分支确定性成立、不依赖相位。
 * 输入：【时钟】测试进程用 Atomics.wait 同步阻塞事件循环约 100 毫秒（低于阈值）。
 * 预期：观察窗口（覆盖至少两个 1 秒心跳周期）内 perf.log 不出现任何 kind=block 记录。
 * 单号：BUG-20261203-005（EXPECT-03 负向）。
 */
test('testShortStallBelowThresholdDoesNotLogBlock', async function testShortStallBelowThresholdDoesNotLogBlock(t) {
  // 输入：看板打开（planned 条目，首屏不触发重量级同步命令；先自检基线无阻塞记录）
  const f = await i_openReqBoard(t, i_boardData({ items: [i_item(1, { status: 'planned' })] }));
  await expect.poll(() => f.requests('GET', '/api/board').length, { timeout: 10_000, message: '打开看板应发起 /api/board 请求' }).toBeGreaterThan(0);
  const f_blockCount = () => (f_readPerfRecords(f) || []).filter((r) => r.kind === 'block').length;
  assert.equal(f_blockCount(), 0, '基线：观察前不应已有阻塞记录');
  // 输入：同步阻塞事件循环约 100 毫秒（低于阈值 200 毫秒）
  const shared = new Int32Array(new SharedArrayBuffer(4));
  const start = Date.now();
  Atomics.wait(shared, 0, 0, 100);
  const stalled = Date.now() - start;
  assert.ok(stalled < f_THRESHOLD_MS, `装配自检：阻塞应低于阈值（预期 <${f_THRESHOLD_MS}，实际 ${stalled}）`);
  // 预期（EXPECT-03 负向）：观察窗口用真实信号收口——主轮询 2 秒一次，等到第 3 次 /api/board
  // 请求（首屏 + 两轮轮询，约 4 秒，覆盖至少两个 1 秒心跳周期）确认时间已流逝，期间不出现
  // 阻塞记录；不靠固定睡眠猜时序。
  await expect.poll(() => f.requests('GET', '/api/board').length, { timeout: 15_000, message: '应观察到多轮主轮询（时间流逝信号）' }).toBeGreaterThanOrEqual(3);
  assert.equal(f_blockCount(), 0, `低于阈值的短阻塞不应写 kind=block 记录（实际 ${JSON.stringify((f_readPerfRecords(f) || []).filter((r) => r.kind === 'block'))}）`);
});
