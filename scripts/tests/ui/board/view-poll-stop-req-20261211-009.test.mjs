// REQ-20261211-009 离开需求模块停止主刷新（SPEC-03）与徽标独立刷新（SPEC-03a）的黑盒用例
//（分析阶段红灯：功能未实现）。
// 真实入口：看板页面顶栏模块页签（button.view-tab[data-view=...]）；时间边界经 lite-board 的
// pageClock 统一入口（页面加载前安装并暂停，clock.runFor 逐拍推进）；观察口径是 lite-server
// 请求账本（/api/board、/api/holds、/api/commit/item-status、/api/dispatch/pending 计数）。
// 红灯背景：登记时轮询在 boot 里无条件 startPolling（scripts/web/actions/app.mjs），每 2 秒
// tickPoll 不分模块执行整条刷新链（board → holds → commit-status → … → dispatch/pending，
// 链内串行）；本单要求离开需求模块完全停止主刷新、切回立即拉一次、徽标拆出独立 2 秒节拍，
// 现状行为与新行为不符时断言失败。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_advancePollUntil, i_boardData, i_item, i_openBoard, i_runPollCycle, i_waitPollSettled } from '../../lib/lite-board.mjs';

const f_BOARD_PATH = '/api/board';
const f_HOLDS_PATH = '/api/holds';
const f_COMMIT_PATH = '/api/commit/item-status';
const f_PENDING_PATH = '/api/dispatch/pending';
// 离开需求模块后应完全停止的主刷新链（SPEC-03）；/api/dispatch/pending 不在内——它拆出后
// 独立节拍（SPEC-03a），任何模块都不停。
const f_MAIN_CHAIN = [f_BOARD_PATH, f_HOLDS_PATH, f_COMMIT_PATH];

/**
 * 场景：从需求模块切到其他模块后，主刷新链完全停止（SPEC-03 正常流程）。
 * 输入：一条已完成条目（「已完成」档会拉提交状态，链上四类请求都可观察）；页面时钟逐轮推进；
 *       点击顶栏「发布」页签后再推进 3 个轮询周期。
 * 预期：切走后 /api/board、/api/holds、/api/commit/item-status 计数零增量（现状：主刷新不分
 *       模块继续执行，三类计数各增 3，断言失败红灯）。
 * 单号：REQ-20261211-009（SPEC-03 第 1 条）。
 */
test('testLeavingRequirementsStopsMainRefreshChain', async function testLeavingRequirementsStopsMainRefreshChain(t) {
  // 输入：一条已完成条目，先在需求模块落定一轮（基线）（REQ-20261219-004 修订：显式开启发布模块）
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'done' })], pageClock: true, storageSeed: { 'atb.moduleFlags.build': 'on' } }));
  await i_runPollCycle(f);
  const baseline = f_MAIN_CHAIN.map((path) => f.requests('GET', path).length);

  // 输入：点击「发布」页签，随后推进 3 个轮询周期
  await f.page.locator('button.view-tab[data-view="build"]').click();
  for (let round = 0; round < 3; round++) await i_runPollCycle(f);

  // 预期 1：切走后主刷新链三类请求零增量
  const after = f_MAIN_CHAIN.map((path) => f.requests('GET', path).length);
  assert.deepEqual(after, baseline,
    `停在发布模块时主刷新链应完全停止（未实现：现状不分模块继续轮询；基线 ${baseline} 实得 ${after}，`
    + `对应 ${f_MAIN_CHAIN.join(' / ')}）`);
});

/**
 * 场景：从其他模块切回需求模块时立即拉一次列表，不等下一个 2 秒节拍（SPEC-03 正常流程）。
 * 输入：先切到发布模块，再点击「需求」页签，切回后不推进时钟。
 * 预期：切回当下立即出现一次 /api/board 请求（现状：切回只切换视图，时钟暂停期间没有节拍
 *       可触发，等待超时后断言失败红灯）。
 * 单号：REQ-20261211-009（SPEC-03 第 3 条）。
 */
test('testReturningToRequirementsFetchesImmediately', async function testReturningToRequirementsFetchesImmediately(t) {
  // REQ-20261219-004 修订：显式开启发布模块（本例需先切入发布模块再切回）
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'done' })], pageClock: true, storageSeed: { 'atb.moduleFlags.build': 'on' } }));
  await i_runPollCycle(f);
  // 输入：先切到发布模块（落定在途请求），再切回需求模块，期间不推进时钟
  await f.page.locator('button.view-tab[data-view="build"]').click();
  await i_waitPollSettled(f);
  const before = f.requests('GET', f_BOARD_PATH).length;
  await f.page.locator('button.view-tab[data-view="status"]').click();
  // 等待「立即拉取」落定（纯等待原语；现状行为下等不到，超时后由 assert 判红灯）
  await expect.poll(() => f.requests('GET', f_BOARD_PATH).length, {
    timeout: 2_000,
    message: '切回需求模块应立即拉取列表',
  }).toBeGreaterThan(before).catch(() => { /* 等不到交给下方 assert 判定（ERR_ASSERTION 红灯形态） */ });

  // 预期 1：切回当下就有一次列表请求
  const after = f.requests('GET', f_BOARD_PATH).length;
  assert.ok(after > before,
    `切回需求模块应立即拉取一次列表（未实现：切回不触发请求，基线 ${before} 实得 ${after}）`);
});

/**
 * 场景：主刷新被挂起期间，顶栏「模型配置待处理」徽标的请求仍按独立 2 秒节拍继续（SPEC-03a）。
 * 输入：把 /api/board 的回包用闸门挂起（在途保护生效、轮询链停在列表请求上），挂起期间推进
 *       3 个轮询周期。
 * 预期：挂起期间 /api/dispatch/pending 至少新增 2 次（拆出后独立节拍，不随主刷新链串行；现状：
 *       pending 是每轮轮询链的链尾请求，串行在被挂起的列表之后，挂起期间零新增，断言失败
 *       红灯）。
 * 单号：REQ-20261211-009（SPEC-03a 第 1 条：从主刷新里拆出来单独每 2 秒拉一次）。
 */
test('testPendingBadgeKeepsItsOwnBeatWhileBoardHeld', async function testPendingBadgeKeepsItsOwnBeatWhileBoardHeld(t) {
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'done' })], pageClock: true }));
  await i_runPollCycle(f);
  // 输入：挂起 /api/board 回包，推进到有一条列表请求被扣住（装配自检：闸门确实命中）
  const gate = Promise.withResolvers();
  const remove = f.environment.http.injectFault({ method: 'GET', path: f_BOARD_PATH, phase: 'response', wait: gate.promise });
  const release = () => { gate.resolve(); remove(); };
  t.after(release);
  const held = f.requests('GET', f_BOARD_PATH).length;
  await i_advancePollUntil(f, () => f.requests('GET', f_BOARD_PATH).length > held,
    { message: '注入闸门后应有一条 /api/board 请求被挂起' });

  // 输入：挂起期间推进 3 个轮询周期
  const pendingBefore = f.requests('GET', f_PENDING_PATH).length;
  for (let round = 0; round < 3; round++) await f.page.clock.runFor(2_000);

  // 预期 1：主刷新挂起期间徽标请求按独立节拍继续（≥2 次新增）
  const pendingAfter = f.requests('GET', f_PENDING_PATH).length;
  assert.ok(pendingAfter - pendingBefore >= 2,
    `列表请求挂起期间徽标应按自己的 2 秒节拍继续拉取（未实现：现状 pending 串行在被挂起的列表`
    + `之后，基线 ${pendingBefore} 实得 ${pendingAfter}）`);

  // 收尾：放行挂起的请求并等轮询链落定（同 bug-20261202-003 闸门契约）
  release();
  await i_waitPollSettled(f);
});
