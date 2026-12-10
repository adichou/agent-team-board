// REQ-20261204-007 AI 测试支持 10 个需求并发——并发领取互斥（派发锁）的命令行黑盒守护用例（SPEC-07）。
// 并行世界（上限 10）下多个调度会话可能同时领取：领取由派发锁 runtime/.locks/test-next.lock 串行化，
// 后到者快速失败且无副作用，持锁进程异常退出后的残留锁 30 秒过期自清理，领取结束即释放。
// 该互斥行为在本单并行化之前即已存在（refine loop 同款模式）、本单未改变其口径：按 litenvi 护栏口径
// 不登记 code-ref-js 引用（分析阶段只登记本单新行为的红灯用例），本文件为 SPEC-07 的文档化行为提供
// 守护与实测依据。共享装配见 scripts/tests/lib/qa-loop-world.mjs。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'litenvi-node/lite-fs.mjs';
import { i_qaItem, i_qaWorld } from '../../lib/qa-loop-world.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

// 私有：装配世界并建立宿主 Agent——atb 命令经 lite-ai-agent 宿主实例发起（package.json 的 bin 声明入口）。
function f_world(t, options) {
  const w = i_qaWorld(t, options);
  return { ...w, agent: i_createMockAgent({ projectRoot: w.root }) };
}

// 私有：派发锁路径（与条目认领锁同在 runtime/.locks/，文件名固定 test-next.lock）。
function f_nextLockPath(w) {
  return `${w.board}/runtime/.locks/test-next.lock`;
}

// 私有：把派发锁写成另一会话持有中的形态（payload 与产品 i_acquireLock 的写入同形）。
function f_holdNextLock(w, owner) {
  fs.mkdirSync(`${w.board}/runtime/.locks`, { recursive: true });
  fs.writeFileSync(f_nextLockPath(w), JSON.stringify({ kind: 'test-loop-next', owner, at: '2026-12-04T01:00:00.000Z' }));
}

/**
 * 场景：SPEC-07 并发领取互斥——派发锁被另一调度会话持有时，后到的领取快速失败且无副作用。
 * 输入：【文件】A 一条已上报条目；另一会话 qa-other-session 先持有派发锁（模拟真并发里先到一方正在领取）。
 * 【命令】qa-later 执行 atb test next --json；清掉占用锁后同一会话重试。
 * 预期 1：领取非 0 退出，报错写明「锁被占用」、锁名 test-next.lock 与持有者会话，不是退出码 0 的 stop 态；
 * 预期 2：失败无副作用——不产生运行记录、不取条目认领锁、本轮状态文件原文不变；预期 3：占用解除后
 * 同一会话重试即可正常领取（失败不残留派发锁、不需要人工干预）。
 * 单号：REQ-20261204-007（SPEC-07 守护，GC-01）。
 */
test('SPEC-07 GC-01 派发锁被占用时领取快速失败且无副作用', async function test_spec07_gc01_派发锁被占用时领取快速失败且无副作用(t) {
  const w = f_world(t, { items: [i_qaItem(1)] });
  const f_A = i_qaItem(1).id;
  // 输入：另一调度会话持有派发锁
  f_holdNextLock(w, 'qa-other-session');
  // 操作前基线：运行记录为空、本轮状态原文（可能尚不存在）
  const runsBefore = w.runIds();
  const loopBefore = fs.existsSync(w.loopPath) ? fs.readFileSync(w.loopPath, 'utf8') : null;
  // 输入：后到会话领取
  const result = await w.agent.run(['test', 'next', '--by', 'qa-later', '--json']);
  // 预期 1：快速失败，报错写明锁被占用、锁名与持有者
  assert.notEqual(result.code, 0, `锁被占用应非 0 退出而不是返回调度态：code=${result.code} out=${result.out.slice(0, 200)}`);
  assert.match(result.err, /锁被占用/, `报错应写明锁被占用：${result.err.slice(0, 300)}`);
  assert.match(result.err, /test-next\.lock/, `报错应写明被占用的锁名：${result.err.slice(0, 300)}`);
  assert.match(result.err, /qa-other-session/, `报错应写明持有者会话：${result.err.slice(0, 300)}`);
  // 预期 2：无副作用——不产生运行记录、不取条目认领锁、本轮状态原文不变
  assert.deepEqual(w.runIds(), runsBefore, '失败的领取不应创建运行记录');
  assert.equal(fs.existsSync(w.lockPath(f_A)), false, '失败的领取不应取条目认领锁');
  const loopAfter = fs.existsSync(w.loopPath) ? fs.readFileSync(w.loopPath, 'utf8') : null;
  assert.equal(loopAfter, loopBefore, '失败的领取不应改写本轮状态文件');
  // 输入：占用解除（先到一方领取完成释放）后同一会话重试
  fs.unlinkSync(f_nextLockPath(w));
  const receipt = await w.agent.json(['test', 'next', '--by', 'qa-later']);
  // 预期 3：重试即可正常领取
  assert.equal(receipt.itemId, f_A, `占用解除后重试应领到 ${f_A}：${JSON.stringify(receipt).slice(0, 300)}`);
});

/**
 * 场景：SPEC-07 并发领取互斥——持锁进程异常退出留下的派发锁超过 30 秒过期阈值时自清理，领取接管。
 * 输入：【文件】A 一条已上报条目；派发锁持有者 qa-crashed（模拟领取中进程被硬杀），锁 mtime 设为
 * 31 秒前。【命令】qa-next 执行 atb test next --json。
 * 预期：过期锁被视为残留并自清理，领取接管成功领到 A；派发锁在领取结束后释放，不残留。
 * 单号：REQ-20261204-007（SPEC-07 守护，GC-02）。
 */
test('SPEC-07 GC-02 过期残留派发锁自清理且领取接管', async function test_spec07_gc02_过期残留派发锁自清理且领取接管(t) {
  const w = f_world(t, { items: [i_qaItem(1)] });
  const f_A = i_qaItem(1).id;
  // 输入：持锁进程异常退出留下的派发锁，mtime 调到 31 秒前（超过 30 秒过期阈值）
  f_holdNextLock(w, 'qa-crashed');
  const past = new Date(Date.now() - 31_000);
  fs.utimesSync(f_nextLockPath(w), past, past);
  // 输入：另一会话领取
  const receipt = await w.agent.json(['test', 'next', '--by', 'qa-next']);
  // 预期：过期锁自清理、领取接管成功、结束后不残留
  assert.equal(receipt.itemId, f_A, `过期派发锁应被自清理并放行领取（应领到 ${f_A}）：${JSON.stringify(receipt).slice(0, 300)}`);
  assert.equal(fs.existsSync(f_nextLockPath(w)), false, '领取结束后派发锁应释放，不残留');
});

/**
 * 场景：SPEC-07 并发领取互斥——派发锁仅在单次领取期间持有，领取结束即释放，连续领取互不受阻。
 * 输入：【文件】A、B 两条已上报条目。【命令】qa-1、qa-2 先后执行 atb test next --json。
 * 预期 1：第一次领取成功后派发锁已释放；预期 2：第二次领取不受前次影响正常领到 B，结束后仍不残留。
 * 单号：REQ-20261204-007（SPEC-07 守护，GC-03）。
 */
test('SPEC-07 GC-03 领取结束后派发锁释放且连续领取互不受阻', async function test_spec07_gc03_领取结束后派发锁释放且连续领取互不受阻(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  const f_A = i_qaItem(1).id;
  const f_B = i_qaItem(2).id;
  // 输入：第一次领取
  const first = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  assert.equal(first.itemId, f_A, `前置：第一次领到 ${f_A}`);
  // 预期 1：领取结束后派发锁释放
  assert.equal(fs.existsSync(f_nextLockPath(w)), false, '第一次领取结束后派发锁应释放');
  // 输入：第二次领取（并行世界的正常形态：多个会话先后派发）
  const second = await w.agent.json(['test', 'next', '--by', 'qa-2']);
  // 预期 2：后续领取不受前次影响，领到下一条且不残留派发锁
  assert.equal(second.itemId, f_B, `第二次领取应领到 ${f_B}：${JSON.stringify(second).slice(0, 300)}`);
  assert.notEqual(second.runId, first.runId, '两次领取应有独立的运行编号');
  assert.equal(fs.existsSync(f_nextLockPath(w)), false, '第二次领取结束后派发锁仍应释放');
});
