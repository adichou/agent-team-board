// BUG-20261220-019 BUG-20261219-013 的两条用例跑在 1 个条目、约 2 个提交的极小仓库上，留下了两个缺口：
// ① 只数 git log 没数子进程总调用数——BUG-20261219-009 的「逐提交一次 merge-base」形态在极小仓库里
//    任何只数 git log 的断言都发现不了；② 缓存失效后的重建开销没有验证——真实仓库 4699 个提交、
//    一次全量扫描秒级，若每拍轮询之间都有新提交（HEAD 变化连续失效），现状实现每拍都全量重扫。
// 本文件把用例背景抬到可自动化验证的真实规模（数百条目对齐真实看板量级 + 千级提交；内存世界造数
// 随对象数呈平方增长，三千级提交实测 90 秒级，千级是时长可控上限，几千提交的全量验证依赖
// REQ-20261202-001 交付后的基础设施）。两条断言共用同一个大背景世界（连续流程）：
// ① 提交状态查询的 git 子进程调用数不随仓库历史规模增长（10 vs 1000 提交，现状为绿的护栏）；
// ② 大背景下连续失效时全量扫描必须有预算（限频或增量），不随失效次数线性增长（现状红灯）。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_openReqBoard, i_boardData, i_item, i_waitPollSettled, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_lane } from '../../lib/req-selectors.mjs';

// git 子进程调用总数（litenvi 调用账本）：提交状态查询链上 spawn 的子进程全部是 git 命令，
// 总调用数按 git 命令计。含 rev-parse / log / merge-base 等全部形态——数「总调用数」而不是只数
// git log，才能钉住「每条关联提交跑一次 merge-base」这类逐提交形态（BUG-20261219-009 的教训）。
const f_gitCallCount = () => liteChildProcess.t_calls().filter((c) => c.command === 'git').length;

// 全量历史扫描调用数（git log 判定，与既有 board-loop-block 文件同一口径：兼容
// --no-optional-locks 前缀形态；提交状态索引链路的扫描命令）。
const f_isGitLogCall = (c) => c.command === 'git' && (c.args[0] === 'log' || (c.args[0] === '--no-optional-locks' && c.args[1] === 'log'));
const f_gitLogCalls = () => liteChildProcess.t_calls().filter(f_isGitLogCall).length;

// 前置：在内存仓库里造一条历史提交（写文件 → add → commit），主题按真实仓库形态混入单号
// （每 5 个提交有 1 个含 BUG-20261219-013，索引聚合有内容）。失败带 git 现场诊断抛错终止装配。
function f_commitOne(world, projectRoot, name, subject) {
  world.fs.writeTextFile(path.join(projectRoot, `history/${name}.txt`), `历史提交 ${name}\n`);
  const added = world.git.i_run(['add', '--', `history/${name}.txt`]);
  if (added.status !== 0) throw new Error(`前置：暂存 ${name} 失败：${added.stderr || added.stdout}`);
  const committed = world.git.i_run(['commit', '-m', subject]);
  if (committed.status !== 0) throw new Error(`前置：提交 ${name} 失败：${committed.stderr || committed.stdout}`);
}

// 前置：批量造历史提交。真实仓库 4699 个提交、大量主题含单号，大背景用例的数据按该形状仿造
//（测试数据用真实形状）。startFrom 供同一世界分两段造历史时编号接续（文件名重复会导致同名文件
// add 无差异、commit 报 nothing to commit）。
function f_seedHistory(world, projectRoot, count, startFrom = 1) {
  for (let i = startFrom; i < startFrom + count; i += 1) {
    f_commitOne(world, projectRoot, `gen-${i}`, i % 5 === 0 ? `feat: 历史提交 ${i} BUG-20261219-013` : `chore: 历史提交 ${i}`);
  }
}

// 前置：看板条目背景（数百条目对齐真实看板数据面；1 条已合入承载「已合入」档轮询）。
function f_boardItems(total) {
  return Array.from({ length: total }, (_, i) => i_item(i + 1, {
    status: i === 0 ? 'merged' : 'submitted',
    agentCompletedAt: i === 0 ? '2026-12-13T00:00:00.000Z' : null,
  }));
}

// 「一次提交状态查询」的观测窗口（两档对称）：切到「开发中」档（提交状态查询触发档位仅
// done/merged，期间轮询不发 item-status）→ 提交一个新提交制造失效（HEAD 变化）→ 记 git 调用
// 基线 → 切回「已合入」档（切档即刷新）→ 等本次查询请求发出并落定 → 返回窗口内 git 子进程
// 调用增量。落定后在下一拍轮询到来前（≥1.8 秒余量）同步取值，窗口内恰好只含本次查询的调用。
async function f_measureOneQuery(fixture, projectRoot, name) {
  await i_lane(fixture, 'developing');
  f_commitOne(fixture.environment, projectRoot, `scratch-${name}`, `feat: 失效验证 ${name} BUG-20261220-019`);
  const baseCalls = f_gitCallCount();
  const baseRequests = fixture.requests('GET', '/api/commit/item-status').length;
  await i_lane(fixture, 'merged');
  await expect.poll(() => fixture.requests('GET', '/api/commit/item-status').length, {
    timeout: 15_000, message: '切回「已合入」档应立即发起提交状态查询',
  }).toBeGreaterThanOrEqual(baseRequests + 1);
  await i_waitPollSettled(fixture);
  return f_gitCallCount() - baseCalls;
}

// 轮询窗口：提交一个新提交（HEAD 变化使索引失效）→ 等下一拍提交状态查询发出并落定。
// 「提交后等下一拍查询」与「两拍之间有新提交」等价：该拍查询读到新 HEAD 必然走失效路径。
async function f_invalidateAndPollOnce(fixture, projectRoot, round) {
  f_commitOne(fixture.environment, projectRoot, `scratch-round-${round}`, `feat: 连续失效验证 提交 ${round} BUG-20261220-019`);
  const before = fixture.requests('GET', '/api/commit/item-status').length;
  await expect.poll(() => fixture.requests('GET', '/api/commit/item-status').length, {
    timeout: 15_000, message: `第 ${round} 次提交后的下一拍应发出提交状态查询`,
  }).toBeGreaterThanOrEqual(before + 1);
  await i_waitPollSettled(fixture);
}

/**
 * 场景：大背景看板（数百条目 + 千级提交）的提交状态索引两项预算行为——一次查询的子进程调用
 *       数不随仓库历史规模增长（护栏）；每两拍轮询之间都有新提交（索引按 HEAD 变化连续失效）
 *       时全量扫描次数有上限（本单新行为）。
 * 输入：300 个条目（1 条已合入）的看板；仓库先造 10 个提交，打开看板切到「已合入」档等首次
 *       查询建立索引；在 10 提交背景观测一次查询的 git 子进程调用增量；切「开发中」档批量补
 *       历史到 1000 个提交后，以同一窗口口径再观测一次；随后停在「已合入」档连续 3 轮「提交 →
 *       等下一拍查询落定」，取全量 git log 基线与增量。
 * 预期：提交状态索引两项预算行为逐条成立（EXPECT-02 / EXPECT-03）。
 * 预期 1（EXPECT-02，护栏）：两个窗口各真实发生 git 调用（增量 > 0）且增量相同（均为常数：
 *       失效探测 + 至多一次扫描），不随提交数增长——把查询换回逐提交形态（每条关联提交一次
 *       merge-base --is-ancestor）时大窗口增量随关联提交数放大，本用例变红；现状实现下为绿。
 * 预期 2（EXPECT-03，红灯）：首次索引建立后，连续 3 次失效期间全量 git log 增量有预算（≤1 次）
 *       ——失效重建应限频或走增量，不因「每拍都有新提交」而每拍全量重扫（现状实现每拍失效即
 *       重扫一次全量 git log，真实仓库上单次秒级 → 本用例红灯）。
 * 单号：BUG-20261220-019（EXPECT-02、EXPECT-03）。
 */
test('testCommitScanBudgetUnderLargeBoard', async function testCommitScanBudgetUnderLargeBoard(t) {
  // 输入：10 个提交的小历史 + 数百条目看板，打开切「已合入」档，等首次查询建立索引
  const fixture = await i_openReqBoard(t, i_boardData({
    items: f_boardItems(300),
    setup: async ({ fs, git }) => { f_seedHistory({ fs, git }, i_PROJECT_ROOT, 9); },
  }));
  await i_lane(fixture, 'merged');
  await expect.poll(() => fixture.requests('GET', '/api/commit/item-status').length, {
    timeout: 10_000, message: '切到「已合入」档应发起提交状态查询',
  }).toBeGreaterThan(0);
  await expect.poll(f_gitLogCalls, {
    timeout: 10_000, message: '首次提交状态查询应执行一次 git log 扫描建立索引',
  }).toBeGreaterThan(0);
  // 小历史窗口：10 提交背景下观测一次提交状态查询的 git 子进程调用增量
  const deltaSmall = await f_measureOneQuery(fixture, i_PROJECT_ROOT, 'small');
  // 输入：切到「开发中」档暂停提交状态查询（触发档位仅 done/merged），批量补历史到 1000 个
  // 提交（编号从 10 接续；不暂停的话现状实现的每拍全量重扫会让造数期跨进重扫风暴）
  await i_lane(fixture, 'developing');
  f_seedHistory(fixture.environment, i_PROJECT_ROOT, 990, 10);
  // 大历史窗口：1000 提交背景下以同一口径观测一次提交状态查询的调用增量
  const deltaLarge = await f_measureOneQuery(fixture, i_PROJECT_ROOT, 'large');
  // 预期 1（EXPECT-02）：两个窗口都真实发生 git 查询，且调用增量相同——不随历史规模增长
  assert.ok(deltaSmall > 0, `小历史（10 提交）窗口应真实发生 git 子进程调用（实际 ${deltaSmall}）`);
  assert.ok(deltaLarge > 0, `大历史（1000 提交）窗口应真实发生 git 子进程调用（实际 ${deltaLarge}）`);
  assert.equal(
    deltaLarge, deltaSmall,
    `提交状态查询的 git 子进程调用数不应随仓库历史规模增长：10 提交窗口 ${deltaSmall} 次，1000 提交窗口 ${deltaLarge} 次（逐提交调用形态下大窗口会随关联提交数放大）`,
  );
  // 输入（EXPECT-03）：停在大背景「已合入」档，取全量扫描基线后连续 3 轮「提交 → 等下一拍查询落定」
  const baseLogCalls = f_gitLogCalls();
  for (let round = 1; round <= 3; round += 1) {
    await f_invalidateAndPollOnce(fixture, i_PROJECT_ROOT, round);
  }
  // 预期 2（EXPECT-03）：3 次连续失效期间全量 git log 增量有预算（≤1 次）——现状实现每拍失效
  // 即全量重扫（增量 3）→ 红灯
  const rescanCount = f_gitLogCalls() - baseLogCalls;
  assert.ok(
    rescanCount <= 1,
    `连续失效时全量扫描应有预算：基线 ${baseLogCalls} 次后连续 3 拍各有新提交，全量 git log 增量 ${rescanCount} 次（预期 ≤1：失效重建应限频或走增量，不随失效次数线性增长）`,
  );
});
