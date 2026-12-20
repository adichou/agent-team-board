// BUG-20261203-005 阈值 0 环境的记录行为黑盒用例（EXPECT-01 记录行为 / EXPECT-02 同步命令 / EXPECT-04 浏览器观测与关联）。
// 本文件进程级把阈值调到 0（环境变量在模块加载期、装配服务前写入）：同步命令耗时不足 1 毫秒，
// 默认阈值下无法稳定超过，用 0 阈值验证「记录行为本身」；服务端慢请求口径是「收到请求到 handler
// 写完回包」，lite 回包闸门注入的投递延迟服务端不计时（litenvi 内存服务无 finish/close 观测点），
// 投递延迟的端到端效果由浏览器侧 window.boardPerf 的 requestMs 断言（SC-04）。
// 环境边界使用 litenvi-node（lite 链）；断言口径：agent-team-board/runtime/logs/perf.log（JSON 行）
// 与页面诊断入口 window.boardPerf。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_item, i_openReqBoard, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_lane, i_row, i_SEL } from '../../lib/req-selectors.mjs';

// 阈值旋钮：服务端原生环境变量（装配服务前写入，仅本文件进程生效；收尾恢复原值）。
const f_originalThreshold = process.env.ATB_PERF_THRESHOLD_MS;
after(() => {
  if (f_originalThreshold === undefined) delete process.env.ATB_PERF_THRESHOLD_MS; else process.env.ATB_PERF_THRESHOLD_MS = f_originalThreshold;
});
process.env.ATB_PERF_THRESHOLD_MS = '0';

const f_PERF_LOG = `${i_BOARD_ROOT}/runtime/logs/perf.log`;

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

/**
 * 场景：阈值调 0 后打开看板，切到「待测试」档触发提交状态查询（服务端同步执行 git log 扫描，
 * /api/commit/item-status → itemCommitStatusIndex → spawnSync('git', …)），
 * 同步命令记录进 perf.log，携带命令、耗时与请求 ID。
 * 输入：【环境】ATB_PERF_THRESHOLD_MS=0（模块加载期已写入）；【页面】打开看板后点击「待测试」
 *       档位（REQ-20261211-009 SPEC-02：只有「已完成 / 待测试」两档拉取提交状态，切到两档立即
 *       拉取一次——BUG-20261213-006 起触发档位随提交状态可见档修订；REQ-20261215-003 起提交
 *       状态在「已完成 / 已合入」两档拉取（待测试档取消），用例换到已合入档）。
 * 预期：perf.log 出现 kind=cmd 记录：命令串以 git 开头、耗时有界（非负数字）、
 *       请求 ID 非空（该命令发生在处理提交状态查询请求期间）。
 * 单号：BUG-20261203-005（EXPECT-02）；单号 BUG-20261213-006（触发档位随 REQ-20261211-009 修订）。
 */
test('testSyncCommandLoggedWithCommandDurationAndRequestId', async function testSyncCommandLoggedWithCommandDurationAndRequestId(t) {
  // 输入：一条「已合入」档条目，看板打开后切到「已合入」档（切档立即发起 /api/commit/item-status 查询）
  const item = i_item(1, { status: 'merged', agentCompletedAt: '2026-12-13T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [item] }));
  await i_lane(f, 'merged');
  await expect.poll(() => f.requests('GET', '/api/commit/item-status').length, { timeout: 10_000, message: '切到「已合入」档应发起提交状态查询' }).toBeGreaterThan(0);
  // 预期 1（EXPECT-02）：同步命令写进诊断日志
  await f_pollAssert(() => Promise.resolve((f_readPerfRecords(f) || []).some((r) => r.kind === 'cmd')),
    '同步命令应写 kind=cmd 记录（perf.log 应已创建并含命令记录）');
  const cmdRecords = f_readPerfRecords(f).filter((r) => r.kind === 'cmd');
  // 预期 2：命令串、耗时与请求 ID 齐备——git 扫描发生在处理提交状态查询期间，应携带请求 ID
  const gitRecords = cmdRecords.filter((r) => typeof r.command === 'string' && r.command.startsWith('git'));
  assert.ok(gitRecords.length > 0, `应记录到 git 同步命令（实际 ${JSON.stringify(cmdRecords.slice(0, 5))}）`);
  assert.ok(gitRecords.some((r) => typeof r.ms === 'number' && r.ms >= 0), `命令记录应含非负耗时（实际 ${JSON.stringify(gitRecords.slice(0, 5))}）`);
  assert.ok(gitRecords.some((r) => typeof r.requestId === 'string' && r.requestId.length > 0), '请求期间执行的命令记录应携带请求 ID');
});

/**
 * 场景：阈值调 0 后打开看板，正常速度的 /api/board 请求也写 kind=request 记录，
 * 字段与实际请求一致（口径：收到请求到 handler 写完回包；阈值 0 验证记录行为本身）。
 * 输入：【环境】ATB_PERF_THRESHOLD_MS=0（模块加载期已写入）；【页面】打开看板完成一次正常轮询。
 * 预期：perf.log 出现该请求的 kind=request 记录：方法 GET、路径 /api/board（不含项目参数）、
 *       状态码 200、耗时长为非负数字、请求 ID 非空。
 * 单号：BUG-20261203-005（EXPECT-01）。
 */
test('testRequestLoggedWithMethodPathStatusAndRequestIdAtZeroThreshold', async function testRequestLoggedWithMethodPathStatusAndRequestIdAtZeroThreshold(t) {
  // 输入：一条已计划条目，看板打开（打开本身即发起一次 /api/board 轮询）
  const f = await i_openReqBoard(t, i_boardData({ items: [i_item(1, { status: 'planned' })] }));
  // 装配自检：确有一次 /api/board 请求发出
  await expect.poll(() => f.requests('GET', '/api/board').length, { timeout: 10_000, message: '打开看板应发起 /api/board 请求' }).toBeGreaterThan(0);
  // 预期 1（EXPECT-01）：阈值 0 下该请求写 kind=request 记录，字段与实际请求一致
  await f_pollAssert(async () => (f_readPerfRecords(f) || []).some((r) => r.kind === 'request' && r.path === '/api/board'),
    '阈值 0 下 /api/board 请求应写 kind=request 记录');
  const hit = f_readPerfRecords(f).filter((r) => r.kind === 'request' && r.path === '/api/board').at(-1);
  assert.equal(hit.method, 'GET', '记录应含方法 GET');
  assert.equal(hit.status, 200, '记录应含状态码 200');
  assert.ok(typeof hit.ms === 'number' && hit.ms >= 0, `记录应含非负耗时（实际 ${hit.ms}）`);
  assert.ok(typeof hit.requestId === 'string' && hit.requestId.length > 0, '记录应携带请求 ID');
  // 预期 2：路径不含项目查询参数
  assert.ok(!hit.path.includes('project'), `路径不应携带项目参数（实际 ${hit.path}）`);
});

/**
 * 场景：详情接口回包被闸门扣住期间推进页面时钟 500 毫秒再放行，浏览器保留两段耗时记录，
 * 并与阈值 0 下的服务端请求记录经请求 ID 关联。
 * 输入：【服务端】/api/item/<id> 的回包经闸门扣住（投递阶段，服务端 handler 口径不含它）；
 *       【页面/时钟】pageClock 统一入口预装并暂停页面时钟（REQ-20261208-006），点击列表条目
 *       打开详情，扣住期间 clock.runFor(500) 推进页面时间再放行。
 * 预期：window.boardPerf 出现本次记录（requestId、requestMs、renderMs），requestMs 精确等于 500
 *       （页面计时是 performance.now() 调用期读取，页面时钟安装后即受控），且 requestId 能在
 *       perf.log（阈值 0）的 kind=request 记录中查到。
 * 单号：BUG-20261203-005（EXPECT-04，关联断言对应 EXPECT-01）；REQ-20261208-006 改写为
 *       页面时钟口径——旧写法用真实定时器闸门 500 毫秒（断言 >=450 容忍点击开销），
 *       由 SPEC-06 规则拦下，改后同一用例连跑多次结果稳定。
 */
test('testBrowserDetailTimingRecordCorrelatesWithServerLogByRequestId', async function testBrowserDetailTimingRecordCorrelatesWithServerLogByRequestId(t) {
  // 输入：一条已提交条目；pageClock 统一入口预装并暂停页面时钟（时间读数受控），闸门扣住详情回包
  const item = i_item(1, { status: 'submitted' });
  const f = await i_openReqBoard(t, i_boardData({ items: [item], pageClock: true }));
  await i_lane(f, 'submitted');
  const detailPath = `/api/item/${item.id}`;
  const gate = Promise.withResolvers();
  const remove = f.environment.http.injectFault({ method: 'GET', path: detailPath, phase: 'response', wait: gate.promise });
  t.after(remove);
  // 输入：点击列表条目（详情先显示「加载中…」），扣住回包期间推进页面时钟 500 毫秒再放行
  await i_row(f, item.id).click();
  await expect.poll(() => f.requests('GET', detailPath).length, { timeout: 10_000, message: '打开条目应发起详情请求' }).toBeGreaterThan(0);
  await f.page.clock.runFor(500);
  gate.resolve();
  await expect(f.page.locator(i_SEL.drawerTitle), '放行后详情应渲染完成').toBeVisible();
  // 预期 1（EXPECT-04）：浏览器诊断入口保留本次记录，字段齐备
  await f_pollAssert(async () => await f.page.evaluate(() => (window.boardPerf || []).length) > 0,
    'window.boardPerf 应保留本次详情加载记录');
  const record = await f.page.evaluate(() => (window.boardPerf || []).at(-1));
  assert.ok(typeof record.requestId === 'string' && record.requestId.length > 0, '浏览器记录应携带请求 ID');
  // 口径说明：页面计时是 performance.now() 的调用期全局读取（scripts/web/actions/http.mjs），
  // 页面时钟安装后即受控——闸门扣住回包期间推进 500 毫秒，requestMs 即精确等于 500
  //（不再用下限断言容忍点击开销；推进调用间隔为毫秒级真实时间，不计入页面时间）。
  assert.equal(record.requestMs, 500, `请求耗时（发起到响应体读完，含投递延迟）应精确等于推进的 500 毫秒（实际 ${record.requestMs}）`);
  assert.ok(typeof record.renderMs === 'number' && record.renderMs >= 0, `渲染耗时（数据就绪到详情可见）应为非负数字（实际 ${record.renderMs}）`);
  // 预期 2（EXPECT-01 关联）：同一请求 ID 能在服务端请求记录（阈值 0）中查到
  await f_pollAssert(async () => (f_readPerfRecords(f) || []).some((r) => r.kind === 'request' && r.requestId === record.requestId),
    '浏览器记录的请求 ID 应能在 perf.log 中查到对应请求记录');
  const records = f_readPerfRecords(f).filter((r) => r.kind === 'request' && r.requestId === record.requestId);
  assert.ok(records.some((r) => r.path === detailPath), `对应日志记录的路径应为 ${detailPath}`);
});

/**
 * 场景：连续两次打开不同条目详情，浏览器诊断入口逐次累积记录，每次打开各自生成请求 ID，
 * 已有记录不被覆盖（重复操作不丢记录、请求 ID 不串号）。
 * 输入：【页面】两条已提交条目；依次点击两条列表条目各打开一次详情。
 * 预期：window.boardPerf 至少累积两条记录，requestId 互不相同且均非空，
 *       每条记录的 requestMs、renderMs 均为非负数字。
 * 单号：BUG-20261203-005（EXPECT-04）。
 */
test('testRepeatedDetailOpensAccumulateRecordsWithDistinctRequestIds', async function testRepeatedDetailOpensAccumulateRecordsWithDistinctRequestIds(t) {
  // 输入：两条已提交条目，看板打开
  const items = [i_item(1, { status: 'submitted' }), i_item(2, { status: 'submitted' })];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  await i_lane(f, 'submitted');
  // 输入：第一次打开条目 1 详情
  await i_row(f, items[0].id).click();
  await expect(f.page.locator(i_SEL.drawerTitle), '第一次打开详情应渲染').toBeVisible();
  await f_pollAssert(async () => await f.page.evaluate(() => (window.boardPerf || []).length) >= 1,
    '第一次打开详情应产生一条浏览器耗时记录');
  // 输入：接着打开条目 2 详情（不刷新页面，验证同一页面内累积）
  await i_row(f, items[1].id).click();
  await f_pollAssert(async () => await f.page.evaluate(() => (window.boardPerf || []).length) >= 2,
    '再次打开详情应累积第二条浏览器耗时记录，不覆盖已有记录');
  // 预期 1：每条记录字段齐备（requestId 非空、两段耗时为非负数字）
  const records = await f.page.evaluate(() => (window.boardPerf || [])
    .map((r) => ({ requestId: r.requestId, requestMs: r.requestMs, renderMs: r.renderMs })));
  assert.ok(records.every((r) => typeof r.requestId === 'string' && r.requestId.length > 0), '每条浏览器记录都应携带非空请求 ID');
  assert.ok(records.every((r) => typeof r.requestMs === 'number' && r.requestMs >= 0), `requestMs 应为非负数字（实际 ${JSON.stringify(records)}）`);
  assert.ok(records.every((r) => typeof r.renderMs === 'number' && r.renderMs >= 0), `renderMs 应为非负数字（实际 ${JSON.stringify(records)}）`);
  // 预期 2：请求 ID 互不相同——每次打开各自生成，不互相覆盖或串号
  const ids = new Set(records.map((r) => r.requestId));
  assert.equal(ids.size, records.length, `各次打开的请求 ID 应互不相同（实际 ${JSON.stringify(records.map((r) => r.requestId))}）`);
});

/**
 * 场景：非 /api/ 的静态页面请求不进入请求计时口径——不返回 x-request-id 请求 ID，
 * 也不写 kind=request 记录（阈值 0 下所有接口请求都会记录，任何非接口路径的记录都藏不住）。
 * 输入：【环境】ATB_PERF_THRESHOLD_MS=0（模块加载期已写入）；【页面】打开看板后以绕过缓存方式
 *       再取一次首页文档 GET /。
 * 预期：该响应无 x-request-id 头；perf.log 中 kind=request 记录的 path 全部以 /api/ 开头。
 * 单号：BUG-20261203-005（EXPECT-01 边界）。
 */
test('testNonApiRequestGetsNoRequestIdAndNoPerfRecord', async function testNonApiRequestGetsNoRequestIdAndNoPerfRecord(t) {
  // 输入：看板打开（阈值 0 下首屏接口请求即产生记录）
  const f = await i_openReqBoard(t, i_boardData({ items: [i_item(1, { status: 'planned' })] }));
  await expect.poll(() => f.requests('GET', '/api/board').length, { timeout: 10_000, message: '打开看板应发起 /api/board 请求' }).toBeGreaterThan(0);
  await f_pollAssert(async () => (f_readPerfRecords(f) || []).some((r) => r.kind === 'request'),
    '前置自检：阈值 0 下应已有接口请求记录');
  // 输入：绕过缓存再取一次首页文档（静态资源，非 /api/ 路径）
  const requestIdHeader = await f.page.evaluate(async () => (await fetch('/', { cache: 'no-store' })).headers.get('x-request-id'));
  // 预期 1：非接口请求不返回请求 ID（只有 /api/ 请求生成并回写 x-request-id）
  assert.equal(requestIdHeader, null, `非 /api/ 请求不应返回 x-request-id 头（实际 ${JSON.stringify(requestIdHeader)}）`);
  // 预期 2：非 /api/ 路径不写请求记录
  const nonApiRecords = f_readPerfRecords(f).filter((r) => r.kind === 'request' && !String(r.path).startsWith('/api/'));
  assert.equal(nonApiRecords.length, 0, `非 /api/ 路径不应写 kind=request 记录（实际 ${JSON.stringify(nonApiRecords)}）`);
});
