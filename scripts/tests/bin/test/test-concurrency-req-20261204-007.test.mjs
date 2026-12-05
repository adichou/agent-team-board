// REQ-20261204-007 AI 测试支持 10 个需求并发——并行派发、上限、指定放行、调度核对与终止语义的命令行黑盒用例。
// atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的 bin 声明），Git 走内存 Git（支持 worktree），
// 项目数据只落 lite 内存卷。断言只看命令行输出与磁盘上的账本 / 锁文件，不读产品源码、不替换业务函数。
// 共享装配见 scripts/tests/lib/qa-loop-world.mjs。当前实现是单飞（同一时间只跑一个 AI 测试运行）：
// 本单把上限放宽到 10，下列用例按规格预期跑红，作为开发输入（SPEC-01～SPEC-06 见条目 README）。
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

// 私有：按数量生成上报时间递增的待测试条目（i_qaItem 的 number 越小上报越早）。
function f_items(count) {
  return Array.from({ length: count }, (_, index) => i_qaItem(index + 1));
}

/**
 * 场景：SPEC-01 并行派发——在途运行数未达上限时，自动领取继续派发下一条，多次领取领到不同条目。
 * 输入：【文件】A、B、C、D 四条已上报条目（上报时间递增）。【命令】连续三次 atb test next --json
 * （--by qa-1/qa-2/qa-3），A 交 fail 回执，第四次领取。
 * 预期 1：三次领取分别领到 A、B、C；预期 2：运行记录三条独立（不同 runId）、条目认领锁互不相同；
 * 预期 3：A 交回执后名额释放，第四次领取领到 D；预期 4：全程无 stop busy，B、C 的状态与上报标记不被改写。
 * 单号：REQ-20261204-007（SC-01）。
 */
test('SPEC-01 SC-01 在途未满时自动领取继续派发', async function test_spec01_sc01_在途未满时自动领取继续派发(t) {
  const w = f_world(t, { items: f_items(4) });
  const ids = [i_qaItem(1).id, i_qaItem(2).id, i_qaItem(3).id, i_qaItem(4).id];
  // 输入：连续领取三条
  const receipts = [];
  for (let i = 0; i < 3; i++) {
    const receipt = await w.agent.json(['test', 'next', '--by', `qa-${i + 1}`]);
    // 预期 1：未达上限时每次都领到下一条（当前实现第 2 次返回 stop busy，无 itemId——按规格跑红）
    assert.equal(receipt.itemId, ids[i], `第 ${i + 1} 次领取应领到 ${ids[i]}（在途 ${i} 个未达上限，不应返回 busy）：${JSON.stringify(receipt).slice(0, 300)}`);
    assert.equal(typeof receipt.runId, 'string', `第 ${i + 1} 次领取应带独立运行编号`);
    receipts.push(receipt);
  }
  // 预期 2：运行记录与认领锁相互独立
  assert.equal(new Set(receipts.map((r) => r.runId)).size, 3, '三次领取应有三个不同的运行编号');
  for (const receipt of receipts) {
    const lock = JSON.parse(fs.readFileSync(w.lockPath(receipt.itemId), 'utf8'));
    assert.equal(typeof lock.owner, 'string', `领到的 ${receipt.itemId} 应有独立的条目认领锁`);
  }
  assert.equal(fs.existsSync(w.lockPath(ids[3])), false, '尚未领取的 D 不应有认领锁');
  // 输入：A 交回执释放名额，第四次领取
  await w.agent.call(['test', 'fail', receipts[0].runId, '--reason', '示例回执：A 本条交失败回执']);
  const fourth = await w.agent.json(['test', 'next', '--by', 'qa-4']);
  // 预期 3：回执释放名额后领到 D
  assert.equal(fourth.itemId, ids[3], `A 交回执后第四次领取应领到 ${ids[3]}：${JSON.stringify(fourth).slice(0, 300)}`);
  // 预期 4：未领取方不被牵连
  assert.equal(w.status(ids[1]).status, 'in-progress', 'B 的状态不应被其他领取改写');
  assert.equal(w.status(ids[2]).agentCompletedAt, i_qaItem(3).reportedAt, 'C 的上报标记不应被改写');
});

/**
 * 场景：SPEC-02 并发上限 10——领满 10 个在途后第 11 次自动领取返回 stop busy，提示写明在途数与上限。
 * 输入：【文件】11 条已上报条目。【命令】连续 11 次 atb test next --json（--by qa-1…qa-11）。
 * 预期 1：前 10 次全部领取成功且领到不同条目；预期 2：第 11 次返回 stop busy（退出码 0 的调度态），
 * 提示含上限 10 与等待指引；预期 3：运行账本恰 10 条记录，第 11 条条目无认领锁。
 * 单号：REQ-20261204-007（SC-02）。
 */
test('SPEC-02 SC-02 领满上限后第11次领取返回busy并写明上限', async function test_spec02_sc02_领满上限后第11次领取返回busy并写明上限(t) {
  const w = f_world(t, { items: f_items(11) });
  const ids = Array.from({ length: 11 }, (_, index) => i_qaItem(index + 1).id);
  // 输入：领满 10 个
  const claimed = [];
  for (let i = 0; i < 10; i++) {
    const receipt = await w.agent.json(['test', 'next', '--by', `qa-${i + 1}`]);
    assert.equal(receipt.itemId, ids[i], `第 ${i + 1} 次领取应领到 ${ids[i]}（上限内应继续派发）：${JSON.stringify(receipt).slice(0, 300)}`);
    claimed.push(receipt);
  }
  assert.equal(new Set(claimed.map((r) => r.itemId)).size, 10, '10 次领取应领到 10 条不同条目');
  // 输入：第 11 次领取
  const eleventh = await w.agent.run(['test', 'next', '--by', 'qa-11', '--json']);
  // 预期 2：满员是预期调度态——退出码 0、stop busy、提示写明在途数与上限并给等待指引
  assert.equal(eleventh.code, 0, `满员 busy 是预期调度态，应按退出码 0 返回：${eleventh.err || eleventh.out}`);
  const busy = JSON.parse(eleventh.out);
  assert.equal(busy.stop, 'busy', `已达上限时应返回 stop busy：${eleventh.out.slice(0, 300)}`);
  assert.match(busy.notice ?? '', /10/, `满员提示应写明上限 10：${busy.notice}`);
  assert.match(busy.notice ?? '', /在途|已满|等待/, `满员提示应说明在途状态或等待指引：${busy.notice}`);
  assert.equal(busy.itemId, undefined, '满员时不应再派发条目');
  // 预期 3：运行账本恰 10 条，第 11 条条目无锁
  assert.equal(w.runIds().length, 10, '满员后不应创建第 11 条运行记录');
  assert.equal(fs.existsSync(w.lockPath(ids[10])), false, '第 11 条条目不应被取认领锁');
});

/**
 * 场景：SPEC-03 指定条目领取放行——有在途运行但未满员时，指定领取与指定提示词不再因在途被拒。
 * 输入：【文件】A、B 已上报。【命令】自动领取 A → atb test next B --by qa-2 --json、atb test prompt B --json。
 * 预期 1：指定领取 B 成功（退出码 0），回执指向 B 且带独立 runId；预期 2：指定提示词正常生成（含 B 编号）；
 * 预期 3：A 的运行记录与认领锁不受指定领取影响。
 * 单号：REQ-20261204-007（SC-03）。
 */
test('SPEC-03 SC-03 在途未满员时指定条目领取放行', async function test_spec03_sc03_在途未满员时指定条目领取放行(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  const f_B = i_qaItem(2).id;
  // 输入：自动领取 A（在途）
  const first = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  // 输入：A 在途时指定领取 B
  const specified = await w.agent.run(['test', 'next', f_B, '--by', 'qa-2', '--json']);
  // 预期 1：未满员时指定领取放行（当前实现在途即拒、非 0 退出——按规格跑红）
  assert.equal(specified.code, 0, `在途未满员时指定领取应成功：${specified.out} ${specified.err}`);
  const receipt = JSON.parse(specified.out);
  assert.equal(receipt.itemId, f_B, `指定领取应领到 ${f_B}：${specified.out.slice(0, 300)}`);
  assert.notEqual(receipt.runId, first.runId, '指定领取应产生独立运行编号');
  // 输入：指定生成 B 的提示词
  const prompt = await w.agent.run(['test', 'prompt', f_B, '--json']);
  // 预期 2：指定提示词不因在途被拒
  assert.equal(prompt.code, 0, `在途未满员时指定提示词应生成成功：${prompt.out} ${prompt.err}`);
  assert.ok(JSON.parse(prompt.out).prompt.includes(f_B), '指定提示词应包含条目编号');
  // 预期 3：A 的在途运行与锁不受影响
  assert.equal(w.run(first.runId).phase, 'reserved', 'A 的在途运行不应受指定领取影响');
  assert.equal(fs.existsSync(w.lockPath(first.itemId)), true, 'A 的认领锁应保留');
});

/**
 * 场景：SPEC-04 调度核对适配——在途未满员且队列可领时 nextAction 为 dispatch，current 列出全部在途运行。
 * 输入：【文件】A、B、C 已上报。【命令】领取 A、B 后执行 atb test check --json。
 * 预期 1：nextAction 为 dispatch（队列仍有 C、在途未满员）；预期 2：current 为在途运行清单（数组），
 * 恰含 A、B，每条带 runId、itemId、owner；预期 3：remaining 为 1、输出不超过 2 KiB。
 * 单号：REQ-20261204-007（SC-04）。
 */
test('SPEC-04 SC-04 核对未满员可继续派发并列出全部在途', async function test_spec04_sc04_核对未满员可继续派发并列出全部在途(t) {
  const w = f_world(t, { items: f_items(3) });
  const f_A = i_qaItem(1).id;
  const f_B = i_qaItem(2).id;
  // 输入：领取 A、B 两条在途
  const first = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  const second = await w.agent.json(['test', 'next', '--by', 'qa-2']);
  // 输入：核对
  const check = await w.agent.json(['test', 'check']);
  // 预期 1：未满员且队列可领时继续派发（当前实现有在途即 continue——按规格跑红）
  assert.equal(check.nextAction, 'dispatch', `在途 2 个未满员且队列可领时 nextAction 应为 dispatch：${JSON.stringify(check)}`);
  // 预期 2：current 为在途运行清单
  assert.equal(Array.isArray(check.current), true, `current 应为在途运行清单（数组）：${JSON.stringify(check.current)}`);
  assert.equal(check.current.length, 2, 'current 应列出全部 2 条在途运行');
  assert.deepEqual(check.current.map((entry) => entry.itemId).sort(), [f_A, f_B].sort(), 'current 应含 A、B 两条在途条目');
  for (const entry of check.current) {
    assert.equal(typeof entry.runId, 'string', 'current 每条应带运行编号');
    assert.equal(typeof entry.owner, 'string', 'current 每条应带会话标识');
  }
  assert.equal([first.runId, second.runId].every((runId) => check.current.some((entry) => entry.runId === runId)), true, 'current 应指向真实在途运行');
  // 预期 3：可领计数与输出上限
  assert.equal(check.counts.remaining, 1, '在途两条不再计入可领，剩余 C 一条');
  const raw = await w.agent.run(['test', 'check', '--json']);
  assert.ok(Buffer.byteLength(raw.out, 'utf8') <= 2048, `核对输出应不超过 2048 字节：${Buffer.byteLength(raw.out, 'utf8')}`);
});

/**
 * 场景：SPEC-06 回执、终止与语义保持——多个在途运行独立交回执，终止本轮只停止派发、在途照常收尾。
 * 输入：【文件】A、B 已上报。【命令】领取 A、B → atb test abort → atb test next --json →
 * A 交 atb test fail、B 交 atb test release。
 * 预期 1：两条在途互不阻塞、各自领取成功；预期 2：终止后领取返回 stop aborted、不创建新运行记录；
 * 预期 3：A、B 独立交回执成功（A 转 failed、B 转 interrupted），终止不拦截在途回执；
 * 预期 4：并发回执互不改写对方记录——A 的回执不改写 B 的记录（B 记录快照取在 A 回执之前）、
 * B 的回执不改写 A 的记录（A 记录快照取在 A 自身回执之后，避免把 A 自身回执的必要改写误算进对比）。
 * 单号：REQ-20261204-007（SC-06）。
 */
test('SPEC-06 SC-06 多运行独立回执且终止只停派发', async function test_spec06_sc06_多运行独立回执且终止只停派发(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  const f_A = i_qaItem(1).id;
  const f_B = i_qaItem(2).id;
  // 输入：并行领取两条（当前实现第 2 次返回 busy——按规格跑红）
  const first = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  assert.equal(first.itemId, f_A, '前置：第一次领到 A');
  const second = await w.agent.json(['test', 'next', '--by', 'qa-2']);
  assert.equal(second.itemId, f_B, `第二个运行应能并行领到 ${f_B}：${JSON.stringify(second).slice(0, 300)}`);
  // 输入：终止本轮
  const abort = await w.agent.json(['test', 'abort']);
  assert.equal(abort.ok, true, '终止应成功');
  const after = await w.agent.run(['test', 'next', '--by', 'qa-3', '--json']);
  // 预期 2：终止后只停派发
  assert.equal(after.code, 0, `终止后的领取是预期调度态，应按退出码 0 返回：${after.err || after.out}`);
  assert.equal(JSON.parse(after.out).stop, 'aborted', `终止后应返回 stop aborted：${after.out.slice(0, 300)}`);
  assert.deepEqual(w.runIds().length, 2, '终止后不应创建新运行记录');
  // 输入：两条在途各自交回执（回执互不阻塞）。对比快照的时机：
  // 各记录自身回执必然改写该记录（如 A 的 fail 把 phase 写成 failed），
  // 因此「互不改写」的对比对象是「记录自身回执之后」的原文——快照不可取在自身回执之前。
  const runBBeforeAReceipt = fs.readFileSync(w.runPath(second.runId), 'utf8');
  await w.agent.call(['test', 'fail', first.runId, '--reason', '终止后 A 照常交回执']);
  assert.equal(w.run(first.runId).phase, 'failed', 'A 应能独立交失败回执');
  // 预期 4：A 的回执不改写 B 的记录（B 记录快照取在 A 回执之前）
  assert.equal(fs.readFileSync(w.runPath(second.runId), 'utf8'), runBBeforeAReceipt, 'A 交回执不应改写 B 的运行记录');
  const runAAfterOwnReceipt = fs.readFileSync(w.runPath(first.runId), 'utf8');
  await w.agent.call(['test', 'release', second.runId, '--reason', '终止后 B 照常释放']);
  assert.equal(w.run(second.runId).phase, 'interrupted', 'B 应能独立交释放回执');
  // 预期 4：B 的回执不改写 A 的记录（A 记录快照取在 A 自身回执之后）
  assert.equal(fs.readFileSync(w.runPath(first.runId), 'utf8'), runAAfterOwnReceipt, 'B 交回执不应改写 A 的运行记录');
  // 预期 4：回执后锁按各自语义处理
  assert.equal(fs.existsSync(w.lockPath(f_A)), false, 'A 交回执后认领锁应释放');
  assert.equal(fs.existsSync(w.lockPath(f_B)), false, 'B 释放后认领锁应释放');
});
