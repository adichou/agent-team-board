// BUG-20261212-006 任务模块与全局面板的「轻量刷新」黑盒用例（分析阶段红灯：功能未实现）。
// 人工定口径 A：停在任务模块（或开着全局面板）时，每 2 秒只刷新当前页签自己的数据，主刷新链
//（看板列表 / 待人工决策 / 提交状态）照旧暂停。真实入口：看板页面顶栏模块页签、任务模块内的模式
// 页签、顶栏「全局」按钮；时间边界经 lite-board 的 pageClock 统一入口（页面加载前安装并暂停，
// 用例内按 2 秒节拍推进）；观察口径是 lite-server 请求账本。失败形态统一为断言红灯。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_openBoard, i_waitPollSettled } from '../../lib/lite-board.mjs';

// 停在任务模块期间必须保持暂停的主刷新链（REQ-20261211-009 SPEC-03）；轻量刷新不得恢复它
const f_MAIN_CHAIN = ['/api/board', '/api/holds', '/api/commit/item-status'];
const f_RUNS_TAB = 'button.view-tab[data-view="runs"]';
const f_BUILD_TAB = 'button.view-tab[data-view="build"]';
const f_DEVELOP_TAB = '#runsView [data-bmode="develop"]';
const f_REFINE_TAB = '#runsView [data-bmode="refine"]';
// 各页签自己的数据接口：AI 开发 = 当前轮 + 待人工确认；AI 分析 = 当前轮 + 候选 + 待人工确认
const f_DEVELOP_PATHS = ['/api/batch/current', '/api/confirms'];
const f_REFINE_PATHS = ['/api/refine/current', '/api/refine/candidates', '/api/confirms'];
// 其他页签的数据接口——停留在某一页签时不应顺带刷新它们
const f_CRON_PATH = '/api/cron-tasks';
// 全局面板自己的数据接口：跨项目总览 + 定时测试结果
const f_GLOBAL_PATHS = ['/api/batch/global', '/api/cron/global'];

// 纯操作：推进 3 个 2 秒节拍并等在途请求落定（不判定）——每拍一次刷新，3 拍给在途保护留余量
async function f_tickThreeTimes(f) {
  for (let round = 0; round < 3; round++) await f.page.clock.runFor(2_000);
  await i_waitPollSettled(f);
}

// 纯读取：一组接口当前各自累计多少次 GET 请求（不判定）
function f_counts(f, paths) {
  return paths.map((path) => f.requests('GET', path).length);
}

/**
 * 场景：停在「AI 开发」页签不动时，当前轮与待人工确认按 2 秒节拍轻量刷新，其他页签的数据不跟着刷新。
 * 输入：【界面】进入任务模块并切到「AI 开发」页签；页面时钟暂停，随后推进 3 个 2 秒节拍。
 * 预期：3 拍内 /api/batch/current 与 /api/confirms 各至少新增 2 次；定时任务接口零新增；
 *       主刷新链计数与推进前一致。
 * 单号：BUG-20261212-006（SC-06）。
 */
test('SC-06 停留在 AI 开发页签时按 2 秒节拍刷新当前轮与待人工确认', async function testStayingOnDevelopTabRefreshesEveryBeat(t) {
  // 输入：进入任务模块并切到「AI 开发」页签，等在途请求落定后取基线
  const f = await i_openBoard(t, { pageClock: true });
  await f.page.locator(f_RUNS_TAB).click();
  await f.page.locator(f_DEVELOP_TAB).click();
  await i_waitPollSettled(f);
  const before = f_counts(f, f_DEVELOP_PATHS);
  const cronBefore = f.requests('GET', f_CRON_PATH).length;
  const baseline = f_counts(f, f_MAIN_CHAIN);

  // 输入：不做任何操作，推进 3 个 2 秒节拍
  await f_tickThreeTimes(f);

  // 预期 1：当前轮与待人工确认按节拍自动刷新（现状：进入后取一次，停留期间零请求）
  const after = f_counts(f, f_DEVELOP_PATHS);
  assert.ok(after[0] - before[0] >= 2, `停在 AI 开发页签时每 2 秒应刷新一次当前轮数据（推进前 ${before[0]} 推进后 ${after[0]}）`);
  assert.ok(after[1] - before[1] >= 2, `停在 AI 开发页签时每 2 秒应刷新一次待人工确认（推进前 ${before[1]} 推进后 ${after[1]}）`);
  // 预期 2：只刷新当前页签自己的数据，定时任务接口零新增
  assert.equal(f.requests('GET', f_CRON_PATH).length, cronBefore, '轻量刷新只刷新当前页签自己的数据，停在 AI 开发页签时不应刷新定时任务');
  // 预期 3：主刷新链保持暂停
  const mainAfter = f_counts(f, f_MAIN_CHAIN);
  assert.deepEqual(mainAfter, baseline, `轻量刷新不得恢复主刷新链（基线 ${baseline} 实得 ${mainAfter}，对应 ${f_MAIN_CHAIN.join(' / ')}）`);
});

/**
 * 场景：停在「AI 分析」页签不动时，当前轮、候选与待人工确认按 2 秒节拍轻量刷新，AI 开发与定时任务的数据不跟着刷新。
 * 输入：【界面】进入任务模块并切到「AI 分析」页签；页面时钟暂停，随后推进 3 个 2 秒节拍。
 * 预期：3 拍内 /api/refine/current、/api/refine/candidates 与 /api/confirms 各至少新增 2 次；
 *       /api/batch/current 与定时任务接口零新增；主刷新链计数与推进前一致。
 * 单号：BUG-20261212-006（SC-07）。
 */
test('SC-07 停留在 AI 分析页签时按 2 秒节拍刷新当前轮、候选与待人工确认', async function testStayingOnRefineTabRefreshesEveryBeat(t) {
  // 输入：进入任务模块并切到「AI 分析」页签，等在途请求落定后取基线
  const f = await i_openBoard(t, { pageClock: true });
  await f.page.locator(f_RUNS_TAB).click();
  await f.page.locator(f_REFINE_TAB).click();
  await i_waitPollSettled(f);
  const before = f_counts(f, f_REFINE_PATHS);
  const developBefore = f.requests('GET', '/api/batch/current').length;
  const cronBefore = f.requests('GET', f_CRON_PATH).length;
  const baseline = f_counts(f, f_MAIN_CHAIN);

  // 输入：不做任何操作，推进 3 个 2 秒节拍
  await f_tickThreeTimes(f);

  // 预期 1：当前轮、候选与待人工确认按节拍自动刷新（现状：进入后取一次，停留期间零请求）
  const after = f_counts(f, f_REFINE_PATHS);
  assert.ok(after[0] - before[0] >= 2, `停在 AI 分析页签时每 2 秒应刷新一次当前轮数据（推进前 ${before[0]} 推进后 ${after[0]}）`);
  assert.ok(after[1] - before[1] >= 2, `停在 AI 分析页签时每 2 秒应刷新一次候选清单（推进前 ${before[1]} 推进后 ${after[1]}）`);
  assert.ok(after[2] - before[2] >= 2, `停在 AI 分析页签时每 2 秒应刷新一次待人工确认（推进前 ${before[2]} 推进后 ${after[2]}）`);
  // 预期 2：只刷新当前页签自己的数据，AI 开发与定时任务的接口零新增
  assert.equal(f.requests('GET', '/api/batch/current').length, developBefore, '轻量刷新只刷新当前页签自己的数据，停在 AI 分析页签时不应刷新 AI 开发的当前轮');
  assert.equal(f.requests('GET', f_CRON_PATH).length, cronBefore, '轻量刷新只刷新当前页签自己的数据，停在 AI 分析页签时不应刷新定时任务');
  // 预期 3：主刷新链保持暂停
  const mainAfter = f_counts(f, f_MAIN_CHAIN);
  assert.deepEqual(mainAfter, baseline, `轻量刷新不得恢复主刷新链（基线 ${baseline} 实得 ${mainAfter}，对应 ${f_MAIN_CHAIN.join(' / ')}）`);
});

/**
 * 场景：停在非需求模块并开着顶栏「全局」面板时，面板里的跨项目总览与定时测试结果按 2 秒节拍轻量刷新。
 * 输入：【界面】点顶栏「发布」进入发布模块，再点顶栏「全局」打开面板；页面时钟暂停，随后推进 3 个 2 秒节拍。
 * 预期：3 拍内 /api/batch/global 与 /api/cron/global 各至少新增 2 次；主刷新链计数与推进前一致。
 * 单号：BUG-20261212-006（SC-08）。
 */
test('SC-08 非需求模块下开着的全局面板按 2 秒节拍刷新', async function testGlobalPanelRefreshesEveryBeatOutsideRequirements(t) {
  // 输入：进入发布模块并打开全局面板，等在途请求落定后取基线（REQ-20261219-004 修订：显式开启发布模块）
  const f = await i_openBoard(t, { pageClock: true, storageSeed: { 'atb.moduleFlags.build': 'on' } });
  await f.page.locator(f_BUILD_TAB).click();
  await f.page.locator('#btnGlobal').click();
  await f.page.locator('#globalPanel').waitFor({ state: 'visible', timeout: 5_000 });
  await i_waitPollSettled(f);
  const before = f_counts(f, f_GLOBAL_PATHS);
  const baseline = f_counts(f, f_MAIN_CHAIN);

  // 输入：不做任何操作，推进 3 个 2 秒节拍
  await f_tickThreeTimes(f);

  // 预期 1：面板数据按节拍自动刷新（现状：打开时取一次，停留期间零请求）
  const after = f_counts(f, f_GLOBAL_PATHS);
  assert.ok(after[0] - before[0] >= 2, `开着全局面板时每 2 秒应刷新一次跨项目总览（推进前 ${before[0]} 推进后 ${after[0]}）`);
  assert.ok(after[1] - before[1] >= 2, `开着全局面板时每 2 秒应刷新一次定时测试结果（推进前 ${before[1]} 推进后 ${after[1]}）`);
  // 预期 2：主刷新链保持暂停
  const mainAfter = f_counts(f, f_MAIN_CHAIN);
  assert.deepEqual(mainAfter, baseline, `轻量刷新不得恢复主刷新链（基线 ${baseline} 实得 ${mainAfter}，对应 ${f_MAIN_CHAIN.join(' / ')}）`);
});
