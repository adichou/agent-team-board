// BUG-20261219-013 看板服务事件循环被同步 Git 查询阻塞：提交状态索引缓存复用 + git 查询移出事件循环。
// 「已完成 / 已合入」档的 2 秒轮询链每次请求 /api/commit/item-status 都同步执行一次全量 git log
// （scripts/lib/git-flow.mjs i_itemCommitStatusIndex → f_gitRaw spawnSync）：仓库大时单次秒级 CPU
// 占满单线程事件循环；git 子进程挂起时按 commit-store f_gitRaw 的 30 秒超时冻结整个服务。
// 本文件两条用例分别钉住两个修复预期：① 同一进程内重复请求复用缓存索引（零新增 git log）；
// ② 索引的 git 查询走异步通道——异步闸门能扣住回包、等待期间 /api/health 照常响应，同步实现面
// （spawnSync）在本链路不再被任何合法路径命中（与 BUG-20261210-001 的同步/异步双面用例同型装配）。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openReqBoard, i_boardData, i_item, i_waitPollSettled, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_lane } from '../../lib/req-selectors.mjs';

// git log 调用判定（litenvi 调用账本）：提交状态索引是看板轮询链上唯一执行 git log 的路径。
// git-flow 的只读助手注入 `--no-optional-locks` 前缀（args[0]），commit-store 的助手直接以子命令开头，
// 两种形态都按「log 子命令」识别，不含 rev-parse / status 等其他 git 只读命令。
const f_isGitLogCall = (c) => c.command === 'git' && (c.args[0] === 'log' || (c.args[0] === '--no-optional-locks' && c.args[1] === 'log'));
const f_gitLogCalls = () => liteChildProcess.t_calls().filter(f_isGitLogCall).length;

/**
 * 场景：停在「已合入」档连续多轮轮询，提交状态索引复用缓存，不随每次请求重复执行全量 git log 扫描。
 * 输入：一条已合入（merged）条目；打开看板切到「已合入」档（主刷新链每 2 秒一拍附带
 *       /api/commit/item-status 请求，BUG-20261213-006 起的触发档位口径）。
 * 预期：首次请求执行 git log 建立索引后，后续 ≥2 次 item-status 请求零新增 git log 调用
 *       （EXPECT-01 缓存复用；现状每次请求都重新扫描 → 本用例红灯）。
 * 单号：BUG-20261219-013（EXPECT-01）。
 */
test('testCommitStatusIndexNotRerunPerRequestWhilePolling', async function testCommitStatusIndexNotRerunPerRequestWhilePolling(t) {
  // 输入：一条已合入条目，打开看板并切到「已合入」档，等首次提交状态查询完成
  const item = i_item(1, { status: 'merged', agentCompletedAt: '2026-12-13T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [item] }));
  await i_lane(f, 'merged');
  await expect.poll(() => f.requests('GET', '/api/commit/item-status').length, { timeout: 10_000, message: '切到「已合入」档应发起提交状态查询' }).toBeGreaterThan(0);
  await expect.poll(f_gitLogCalls, { timeout: 10_000, message: '首次提交状态查询应执行一次 git log 扫描' }).toBeGreaterThan(0);
  // 基线：首次查询完成后的 git log 调用数与 item-status 请求数
  const baseCalls = f_gitLogCalls();
  const baseRequests = f.requests('GET', '/api/commit/item-status').length;
  // 输入：继续轮询，等至少两次新的 item-status 请求发出并全部落定
  await expect.poll(() => f.requests('GET', '/api/commit/item-status').length, { timeout: 15_000, message: '轮询应继续发起后续提交状态查询' }).toBeGreaterThanOrEqual(baseRequests + 2);
  await i_waitPollSettled(f);
  // 预期 1（EXPECT-01）：缓存有效期内重复请求零新增 git log（现状每次请求重跑全量扫描 → 红灯）
  assert.equal(f_gitLogCalls(), baseCalls, `缓存有效期内重复请求不应重复执行 git log（基线 ${baseCalls} 次，现在 ${f_gitLogCalls()} 次，item-status 请求已发 ${f.requests('GET', '/api/commit/item-status').length} 次）`);
});

/**
 * 场景：git 命令钩子把 git log 引到异步闸门后发起提交状态查询——回包须等查询完成（走异步通道），
 * 等待期间 /api/health 照常响应；放行后回包含仓库里新提交的单号索引。
 * 输入：一条已合入条目 + 仓库里一条含该单号主题的提交；mgr.command('git') 钩子命中 git log 时
 *       返回闸门 Promise（litenvi 契约：同步命令钩子不能返回 Promise——同步通道被误用时命令立即
 *       失败、请求降级回包，闸门不会被领取完成）。
 * 预期：闸门未放行期间本请求不得回包完成（现状同步实现立即降级回包 → 红灯）；等待期间
 *       /api/health 返回 200；放行后回包 statuses 含该单号（索引内容口径不变，EXPECT-02）。
 * 单号：BUG-20261219-013（EXPECT-02）。
 */
test('testCommitStatusGitQueryRunsOffEventLoopBehindAsyncGate', async function testCommitStatusGitQueryRunsOffEventLoopBehindAsyncGate(t) {
  // 输入：一条已合入条目，打开看板切到「已合入」档，等首次（钩子安装前的同步）查询完成
  const item = i_item(1, { status: 'merged', agentCompletedAt: '2026-12-13T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [item] }));
  await i_lane(f, 'merged');
  await expect.poll(() => f.requests('GET', '/api/commit/item-status').length, { timeout: 10_000, message: '切到「已合入」档应发起提交状态查询' }).toBeGreaterThan(0);
  // 输入：仓库里提交一条主题含单号的变更（放行后的索引应能查到它）
  f.environment.fs.writeTextFile(path.join(i_PROJECT_ROOT, 'scratch.txt'), `提交状态索引验证 ${item.id}\n`);
  f.environment.git.i_run(['add', '--', 'scratch.txt']);
  const committed = f.environment.git.i_run(['commit', '-m', `feat: 提交状态索引验证 ${item.id}`]);
  assert.equal(committed.status, 0, `前置：夹具提交应成功：${committed.stderr || committed.stdout}`);
  // 输入：安装 git 命令钩子——git log 走异步闸门（扣住不放），其他 git 命令回落内置虚拟命令
  const gate = Promise.withResolvers();
  const held = [];
  const handler = (call, runBuiltin) => {
    if (call.argv[0] !== 'log') return undefined;
    held.push(call);
    return gate.promise.then(() => runBuiltin());
  };
  t.after(() => { mgr.command('git').t_onRun(null); });
  mgr.command('git').t_onRun(handler);
  // 输入：发起提交状态查询（页面同源 fetch，不预取结果），等请求到达服务端
  let settled = false;
  const pending = f.page.evaluate(async () => (await fetch('/api/commit/item-status', { cache: 'no-store' })).json())
    .then((data) => { settled = true; return data; });
  const before = f.requests('GET', '/api/commit/item-status').length;
  await expect.poll(() => f.requests('GET', '/api/commit/item-status').length, { timeout: 10_000, message: '提交状态查询应已到达服务端' }).toBeGreaterThan(before);
  // 预期 1（EXPECT-02）：闸门未放行期间本请求不得回包完成（现状同步实现立即降级回包 → 红灯）
  assert.equal(settled, false, '闸门未放行期间提交状态查询不应回包（git 查询应走异步通道，回包等待查询完成）');
  // 预期 2：等待期间 /api/health 照常响应（事件循环不被同步 git 查询阻塞）
  const healthStatus = await f.page.evaluate(async () => (await fetch('/api/health', { cache: 'no-store' })).status);
  assert.equal(healthStatus, 200, `闸门扣住 git 查询期间 /api/health 应照常返回 200（实际 ${healthStatus}）`);
  // 放行闸门：查询完成后回包，索引含仓库里新提交的单号（响应内容口径不变）
  gate.resolve();
  const data = await pending;
  assert.ok(held.length > 0, 'git log 应被异步闸门领取（提交状态索引的 git 查询应真实发生）');
  assert.ok(data && data.statuses && data.statuses[item.id], `放行后提交状态索引应含 ${item.id}（实际 ${JSON.stringify(data && data.statuses)}）`);
});
