// REQ-20261211-009 提交状态按档位拉取（SPEC-02）的黑盒用例（分析阶段红灯：功能未实现）。
// 真实入口：看板页面——档位筛选 chips（#filterBar [data-filter=...]）与主轮询节拍（页面时钟
// pageClock 统一入口推进）；观察口径是 lite-server 请求账本里的 /api/commit/item-status 计数。
// 红灯背景：登记时主轮询每轮无条件调用 refreshCommitStatus（scripts/web/actions/board.mjs
// poll() 内仅以 b?.initialized 为条件），任何档位都每 2 秒拉一次提交状态；本单要求只在
// 「已完成 / 待测试」两档拉取、切到两档时立即拉一次，现状行为与此不符时断言失败。
// 红灯形态说明：refine done 核验要求断言红灯为 ERR_ASSERTION——等待异步请求落定用
// expect.poll 纯等待原语并 catch 超时，「是否有请求」最终由 assert 判定。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_item, i_openBoard, i_runPollCycle } from '../../lib/lite-board.mjs';
import { i_lane } from '../../lib/req-selectors.mjs';

const f_COMMIT_PATH = '/api/commit/item-status';

/**
 * 场景：需求模块的非「已完成 / 待测试」档位不拉取提交状态（SPEC-02）。
 * 输入：一条已接受条目（默认停在「待接受」档），页面时钟逐轮推进 3 个轮询周期。
 * 预期：3 轮内 /api/commit/item-status 请求数为零增量（现状：每轮主刷新都拉一次，计数增加，
 *       断言失败红灯）。
 * 单号：REQ-20261211-009（SPEC-02 第 2 条）。
 */
test('testCommitStatusNotPolledOutsideDoneLanes', async function testCommitStatusNotPolledOutsideDoneLanes(t) {
  // 输入：一条已接受条目，页面停在默认「待接受」档
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' })], pageClock: true }));
  await i_runPollCycle(f); // 先落定一轮，后续计数从稳定基线起算
  const before = f.requests('GET', f_COMMIT_PATH).length;

  // 输入：停在「待接受」档推进 3 个轮询周期
  for (let round = 0; round < 3; round++) await i_runPollCycle(f);

  // 预期 1：非两档档位不产生提交状态请求
  const after = f.requests('GET', f_COMMIT_PATH).length;
  assert.equal(after, before,
    `停在「待接受」档推进 3 轮不应拉取提交状态（未实现：现状每轮拉取，基线 ${before} 实得 ${after}）`);
});

/**
 * 场景：切到「已完成」档时立即拉取一次提交状态，不等下一个 2 秒节拍（SPEC-02）。
 * 输入：一条已完成条目（页面默认停在「待接受」档），点击「已完成」档位 chip 后不推进时钟。
 * 预期：切档后立即出现一次 /api/commit/item-status 请求（现状：切档只改筛选不触发请求，
 *       时钟暂停期间也不会有节拍请求，等待超时后断言失败红灯）。
 * 单号：REQ-20261211-009（SPEC-02 第 3 条）。
 */
test('testSwitchingToDoneLaneFetchesCommitStatusImmediately', async function testSwitchingToDoneLaneFetchesCommitStatusImmediately(t) {
  // 输入：一条已完成条目，页面默认停在「待接受」档（列表按档过滤，条目在「已完成」档可见）
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'done' })], pageClock: true }));
  await i_runPollCycle(f); // 落定基线轮（现状下这一轮会拉一次提交状态，计为基线）
  const before = f.requests('GET', f_COMMIT_PATH).length;

  // 输入：点击「已完成」档位 chip，之后不推进时钟
  await i_lane(f, 'done');
  // 等待「立即拉取」落定（纯等待原语；现状行为下等不到，超时后由 assert 判红灯）
  await expect.poll(() => f.requests('GET', f_COMMIT_PATH).length, {
    timeout: 2_000,
    message: '切到已完成档应立即拉取提交状态',
  }).toBeGreaterThan(before).catch(() => { /* 等不到交给下方 assert 判定（ERR_ASSERTION 红灯形态） */ });

  // 预期 1：切档当下就有一次提交状态请求
  const after = f.requests('GET', f_COMMIT_PATH).length;
  assert.ok(after > before,
    `切到「已完成」档应立即拉取提交状态（未实现：切档不触发请求，基线 ${before} 实得 ${after}）`);
});
