// REQ-20261204-007 AI 测试支持 10 个需求并发——AI 测试（QA）补的路径分支用例（SC-07～SC-16）。
// 覆盖既有用例（SC-01～SC-06）没走到的分支：满员后回执释放名额与回填、满员 busy 无副作用与重复操作、
// 满员时指定领取拒绝、指定领取撞上在途条目的认领锁、满员 / 无可领 / 终止三种核对形态与 10 条在途的
// 2 KiB 上限、调度提示词并行口径、重复回执、并行 done 回执、指定轮回执与并行在途共存、同时领取的竞态。
// atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的 bin 声明），Git 走内存 Git，项目数据只落
// lite 内存卷。断言只看命令行输出与磁盘上的账本 / 锁文件，不读产品源码、不替换业务函数。
// 共享装配见 scripts/tests/lib/qa-loop-world.mjs。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'litenvi-node/lite-fs.mjs';
import { i_qaCaseSection, i_qaDir, i_qaItem, i_qaSample, i_qaWorld, i_qaWrite } from '../../lib/qa-loop-world.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

// 私有：AI 测试 loop 的并发上限（规格 SPEC-02 的固定值）。
const f_LIMIT = 10;

// 私有：装配世界并建立宿主 Agent——atb 命令经 lite-ai-agent 宿主实例发起（package.json 的 bin 声明入口）。
function f_world(t, options) {
  const w = i_qaWorld(t, options);
  return { ...w, agent: i_createMockAgent({ projectRoot: w.root }) };
}

// 私有：按数量生成上报时间递增的待测试条目（i_qaItem 的 number 越小上报越早）。
function f_items(count) {
  return Array.from({ length: count }, (_, index) => i_qaItem(index + 1));
}

// 私有：连续自动领满上限个在途运行，返回领取回执（按领取先后排列）。
async function f_fill(w) {
  const receipts = [];
  for (let i = 0; i < f_LIMIT; i++) {
    const receipt = await w.agent.json(['test', 'next', '--by', `qa-${i + 1}`]);
    assert.equal(typeof receipt.runId, 'string', `前置：第 ${i + 1} 次领取应成功（领满上限）：${JSON.stringify(receipt).slice(0, 300)}`);
    receipts.push(receipt);
  }
  return receipts;
}

// 私有：此刻的全部在途快照——每条运行记录原文、每条在途条目的认领锁原文、本轮状态文件原文。
// 用来断言「一次被拒的命令没有改动任何在途现场」。
function f_snapshot(w, receipts) {
  const runs = receipts.map((receipt) => fs.readFileSync(w.runPath(receipt.runId), 'utf8'));
  const locks = receipts.map((receipt) => fs.readFileSync(w.lockPath(receipt.itemId), 'utf8'));
  const loop = fs.existsSync(w.loopPath) ? fs.readFileSync(w.loopPath, 'utf8') : null;
  return { runs, locks, loop };
}

/**
 * 场景：SPEC-02 并发上限 10——满员后任一在途运行交回执即释放名额，下一次领取可再派发，领满后再次 busy。
 * 输入：【文件】11 条已上报条目。【命令】领满 10 个 → 第 11 次领取（busy）→ 在途第 5 条交 atb test release
 * → atb test check → atb test next --by qa-21 → 再执行一次 atb test next --by qa-22。
 * 预期 1：满员时核对 nextAction 为 continue；预期 2：释放后核对 nextAction 为 dispatch、在途 9（被释放的
 * 条目回到队列，连同第 11 条共可领 2）；预期 3：下一次领取成功并产生新的运行编号（被释放的条目按既有口径
 * 回到队列、上报最早，先于第 11 条被领到）；预期 4：名额回填后再次 busy，运行账本里在途仍恰 10 条
 * （已释放的那条记为 interrupted）。
 * 单号：REQ-20261204-007（SC-07）。
 */
test('SPEC-02 SC-07 满员后交回执即释放名额并可回填', async function test_spec02_sc07_满员后交回执即释放名额并可回填(t) {
  const w = f_world(t, { items: f_items(11) });
  const ids = f_items(11).map((item) => item.id);
  const claimed = await f_fill(w);
  // 前置：满员时领取 busy、核对 continue
  const full = await w.agent.json(['test', 'next', '--by', 'qa-11']);
  assert.equal(full.stop, 'busy', `前置：领满后第 11 次领取应 busy：${JSON.stringify(full).slice(0, 300)}`);
  const fullCheck = await w.agent.json(['test', 'check']);
  // 预期 1：满员时核对为 continue（等待在途回执）
  assert.equal(fullCheck.nextAction, 'continue', `满员时核对 nextAction 应为 continue：${JSON.stringify(fullCheck)}`);
  assert.equal(fullCheck.current.length, f_LIMIT, `满员时核对应列出 ${f_LIMIT} 条在途运行`);
  // 输入：在途第 5 条交释放回执
  const released = await w.agent.run(['test', 'release', claimed[4].runId, '--reason', '子代理换单，释放领取', '--json']);
  assert.equal(released.code, 0, `前置：释放回执应成功：${released.err || released.out}`);
  const freedCheck = await w.agent.json(['test', 'check']);
  // 预期 2：释放后核对为 dispatch，在途 9、可领 1
  assert.equal(freedCheck.nextAction, 'dispatch', `释放一个名额后核对 nextAction 应为 dispatch：${JSON.stringify(freedCheck)}`);
  assert.equal(freedCheck.current.length, f_LIMIT - 1, `释放后在途应为 ${f_LIMIT - 1} 条`);
  assert.equal(freedCheck.counts.remaining, 2, '释放后在途可领应为 2（回到队列的被释放条目 + 第 11 条）');
  assert.equal(freedCheck.current.some((entry) => entry.runId === claimed[4].runId), false, '已释放的运行不应再出现在在途清单');
  // 预期 3：下一次领取成功并产生新的运行编号（回到队列的被释放条目上报最早，先被领到）
  const refill = await w.agent.json(['test', 'next', '--by', 'qa-21']);
  assert.equal(refill.itemId, ids[4], `释放名额后领取应领到回到队列的 ${ids[4]}：${JSON.stringify(refill).slice(0, 300)}`);
  assert.equal(fs.existsSync(w.lockPath(ids[10])), false, '回填名额的那次领取尚未轮到第 11 条，不应取它的锁');
  assert.equal(claimed.some((receipt) => receipt.runId === refill.runId), false, '回填的领取应产生新的运行编号');
  // 预期 4：回填后再次 busy，在途仍是上限个
  const busyAgain = await w.agent.json(['test', 'next', '--by', 'qa-22']);
  assert.equal(busyAgain.stop, 'busy', `名额回填后再次领取应 busy：${JSON.stringify(busyAgain).slice(0, 300)}`);
  assert.equal(busyAgain.itemId, undefined, '回填后的 busy 不应再派发条目');
  assert.equal(w.runIds().length, f_LIMIT + 1, `运行账本应有 ${f_LIMIT + 1} 条记录（10 个在途 + 1 个已释放）`);
  assert.equal(w.run(claimed[4].runId).phase, 'interrupted', '被释放的运行应记为 interrupted');
  const phases = w.runIds().map((runId) => w.run(runId).phase);
  assert.equal(phases.filter((phase) => phase === 'reserved').length, f_LIMIT, `回填后在途运行应恰为 ${f_LIMIT} 条`);
});

/**
 * 场景：SPEC-02 并发上限 10——满员时反复领取（重复操作）只返回 busy，不改动任何在途现场。
 * 输入：【文件】11 条已上报条目。【命令】领满 10 个 → 连续两次 atb test next --by qa-11 / qa-12。
 * 预期 1：两次都是退出码 0 的 stop busy，提示一致并写明在途 10 个与上限 10；
 * 预期 2：10 条在途运行记录原文、认领锁原文、本轮状态文件原文全部不变；
 * 预期 3：第 11 条条目没有认领锁、没有运行记录、没有工作区登记；派发锁不被残留（释放一条在途后，
 * 下一次领取照常成功并领到回到队列的那条）。
 * 单号：REQ-20261204-007（SC-08）。
 */
test('SPEC-02 SC-08 满员时重复领取只返回busy且无副作用', async function test_spec02_sc08_满员时重复领取只返回busy且无副作用(t) {
  const w = f_world(t, { items: f_items(11) });
  const ids = f_items(11).map((item) => item.id);
  const claimed = await f_fill(w);
  const before = f_snapshot(w, claimed);
  // 输入：满员时连续两次领取
  const first = await w.agent.run(['test', 'next', '--by', 'qa-11', '--json']);
  const second = await w.agent.run(['test', 'next', '--by', 'qa-12', '--json']);
  // 预期 1：都是退出码 0 的 stop busy，提示写明在途数与上限
  for (const result of [first, second]) {
    assert.equal(result.code, 0, `满员 busy 是预期调度态，应按退出码 0 返回：${result.err || result.out}`);
    const payload = JSON.parse(result.out);
    assert.equal(payload.stop, 'busy', `满员时领取应返回 stop busy：${result.out.slice(0, 300)}`);
    assert.match(payload.notice, new RegExp(`已满 ${f_LIMIT} 个`), `满员提示应写明上限 ${f_LIMIT}：${payload.notice}`);
    assert.match(payload.notice, new RegExp(`当前 ${f_LIMIT} 个在途`), `满员提示应写明在途 ${f_LIMIT} 个：${payload.notice}`);
    assert.match(payload.notice, /atb test done \/ fail \/ release/, `满员提示应给出等待指引：${payload.notice}`);
    assert.equal(payload.itemId, undefined, '满员 busy 不应派发条目');
  }
  assert.equal(JSON.parse(first.out).notice, JSON.parse(second.out).notice, '重复领取的满员提示应一致');
  assert.deepEqual(JSON.parse(second.out).current.map((entry) => entry.runId), claimed.map((receipt) => receipt.runId), '满员回执应按领取先后列出全部在途运行');
  // 预期 2：在途现场全部不变
  const after = f_snapshot(w, claimed);
  assert.deepEqual(after.runs, before.runs, '满员 busy 不应改写任何在途运行记录');
  assert.deepEqual(after.locks, before.locks, '满员 busy 不应改写任何在途条目的认领锁');
  assert.equal(after.loop, before.loop, '满员 busy 不应改写本轮状态文件');
  // 预期 3：第 11 条条目未被触碰，派发锁不残留
  assert.equal(fs.existsSync(w.lockPath(ids[10])), false, '第 11 条条目不应被取认领锁');
  assert.equal(fs.existsSync(w.worktreeRecordPath(ids[10])), false, '第 11 条条目不应建立工作区登记');
  assert.equal(w.runIds().length, f_LIMIT, '运行账本应仍只有 10 条记录');
  const retry = await w.agent.run(['test', 'release', claimed[0].runId, '--reason', '验证派发锁未残留', '--json']);
  assert.equal(retry.code, 0, `满员 busy 之后的命令应照常执行（派发锁不残留）：${retry.err || retry.out}`);
  const next = await w.agent.json(['test', 'next', '--by', 'qa-13']);
  assert.equal(next.itemId, ids[0], `释放名额后下一次领取应照常成功（领到回到队列的 ${ids[0]}）：${JSON.stringify(next).slice(0, 300)}`);
});

/**
 * 场景：SPEC-03 指定条目领取放行——满员时指定领取同样被拒，并写明在途数与上限；释放名额后同一命令可成功。
 * 输入：【文件】11 条已上报条目。【命令】领满 10 个 → atb test next <第 11 条> --by qa-x --json
 * → 在途第 3 条交 atb test fail → 再执行同一指定领取命令。
 * （失败回执让第 3 条本轮不再可领，释放的名额不会被它回占，指定领取才能落到第 11 条。）
 * 预期 1：满员时指定领取以非 0 退出，报错写明「已满 10 个」「当前 10 个在途」、给出等待指引并带条目编号；
 * 预期 2：被拒不建运行记录、不取认领锁、不改写 10 条在途记录；
 * 预期 3：释放后同一命令成功，回执指向指定条目，运行记录带指定轮标记。
 * 单号：REQ-20261204-007（SC-09）。
 */
test('SPEC-03 SC-09 满员时指定领取被拒并写明在途数与上限', async function test_spec03_sc09_满员时指定领取被拒并写明在途数与上限(t) {
  const w = f_world(t, { items: f_items(11) });
  const ids = f_items(11).map((item) => item.id);
  const claimed = await f_fill(w);
  const before = f_snapshot(w, claimed);
  // 输入：满员时指定领取第 11 条
  const rejected = await w.agent.run(['test', 'next', ids[10], '--by', 'qa-x', '--json']);
  // 预期 1：非 0 退出，报错写明在途数与上限
  assert.notEqual(rejected.code, 0, `满员时指定领取应被拒（非 0 退出）：${rejected.out}`);
  const message = `${rejected.err}${rejected.out}`;
  assert.match(message, /指定领取被拒/, `报错应说明是指定领取被拒：${message}`);
  assert.match(message, new RegExp(`已满 ${f_LIMIT} 个`), `报错应写明上限 ${f_LIMIT}：${message}`);
  assert.match(message, new RegExp(`当前 ${f_LIMIT} 个在途`), `报错应写明在途 ${f_LIMIT} 个：${message}`);
  assert.match(message, /atb test done \/ fail \/ release/, `报错应给出等待指引：${message}`);
  assert.ok(message.includes(ids[10]), `报错应带指定条目编号：${message}`);
  // 预期 2：被拒不产生副作用
  assert.equal(fs.existsSync(w.lockPath(ids[10])), false, '被拒的指定领取不应取认领锁');
  assert.equal(fs.existsSync(w.worktreeRecordPath(ids[10])), false, '被拒的指定领取不应建立工作区登记');
  assert.equal(w.runIds().length, f_LIMIT, '被拒的指定领取不应创建运行记录');
  const after = f_snapshot(w, claimed);
  assert.deepEqual(after.runs, before.runs, '被拒的指定领取不应改写在途运行记录');
  assert.deepEqual(after.locks, before.locks, '被拒的指定领取不应改写在途条目的认领锁');
  // 输入：在途第 3 条交失败回执释放名额
  const failed = await w.agent.run(['test', 'fail', claimed[2].runId, '--reason', '示例回执：释放名额', '--json']);
  assert.equal(failed.code, 0, `前置：失败回执应成功：${failed.err || failed.out}`);
  // 预期 3：同一命令成功
  assert.equal(fs.existsSync(w.lockPath(ids[10])), false, '前置：失败回执后指定领取前，第 11 条应仍无认领锁');
  const accepted = await w.agent.run(['test', 'next', ids[10], '--by', 'qa-x', '--json']);
  assert.equal(accepted.code, 0, `释放名额后指定领取应成功：${accepted.err || accepted.out}`);
  const receipt = JSON.parse(accepted.out);
  assert.equal(receipt.itemId, ids[10], `指定领取应领到 ${ids[10]}：${accepted.out.slice(0, 300)}`);
  assert.equal(w.run(receipt.runId).specified, true, '指定领取的运行记录应带指定轮标记');
});

/**
 * 场景：SPEC-03 指定条目领取放行——在途条目不再被「AI 测试在途」挡在准入，但由条目认领锁把守：
 * 另一个会话指定领取同一条在途条目时应被锁拦下，在途运行记录与锁都不被改写。
 * 输入：【文件】A、B 两条已上报条目。【命令】qa-1 自动领取 A → qa-2 执行 atb test next A --json。
 * 预期 1：指定领取以非 0 退出，报错说明认领锁被其他会话持有、带条目编号、不改领其他条目；
 * 预期 2：不产生新运行记录，B 不被连带领取；预期 3：A 的运行记录原文与认领锁原文不变，锁主仍是 qa-1。
 * 单号：REQ-20261204-007（SC-10）。
 */
test('SPEC-03 SC-10 指定领取已在途条目被认领锁拦下', async function test_spec03_sc10_指定领取已在途条目被认领锁拦下(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  const f_A = i_qaItem(1).id;
  const f_B = i_qaItem(2).id;
  // 输入：qa-1 自动领取 A（在途）
  const first = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  assert.equal(first.itemId, f_A, `前置：第一次应领到 A：${JSON.stringify(first).slice(0, 300)}`);
  const runBefore = fs.readFileSync(w.runPath(first.runId), 'utf8');
  const lockBefore = fs.readFileSync(w.lockPath(f_A), 'utf8');
  // 输入：qa-2 指定领取同一条在途条目 A
  const second = await w.agent.run(['test', 'next', f_A, '--by', 'qa-2', '--json']);
  // 预期 1：被认领锁拦下
  assert.notEqual(second.code, 0, `另一会话指定领取在途条目应被拒（非 0 退出）：${second.out}`);
  const message = `${second.err}${second.out}`;
  assert.match(message, /指定领取失败/, `报错应说明是指定领取失败：${message}`);
  assert.match(message, /认领锁被其他会话持有/, `报错应说明认领锁被其他会话持有：${message}`);
  assert.ok(message.includes(f_A), `报错应带条目编号：${message}`);
  assert.match(message, /不自动改领其他条目/, `报错应说明不会改领其他条目：${message}`);
  // 预期 2：不产生新运行记录，B 不被连带领取
  assert.equal(w.runIds().length, 1, '被锁拦下的指定领取不应创建运行记录');
  assert.equal(fs.existsSync(w.lockPath(f_B)), false, '被锁拦下的指定领取不应改领 B');
  // 预期 3：A 的在途现场不变
  assert.equal(fs.readFileSync(w.runPath(first.runId), 'utf8'), runBefore, '被拦下的指定领取不应改写 A 的运行记录');
  const lockAfter = fs.readFileSync(w.lockPath(f_A), 'utf8');
  assert.equal(lockAfter, lockBefore, '被拦下的指定领取不应改写 A 的认领锁');
  assert.equal(JSON.parse(lockAfter).owner, 'test:qa-1', 'A 的认领锁锁主应仍是原会话');
});

/**
 * 场景：SPEC-04 调度核对适配——10 条在途满员时核对为 continue，列出全部在途且输出不超过 2 KiB；
 * 随后终止本轮，核对转为 stop，在途清单仍完整保留。
 * 输入：【文件】10 条已上报条目。【命令】领满 10 个 → atb test check --json（--json 与普通输出各一次）
 * → atb test abort → atb test check --json。
 * 预期 1：满员核对 nextAction 为 continue、current 恰 10 条（runId / itemId / owner 齐全）、
 * --json 输出不超过 2048 字节、提示写明上限与等待指引；预期 2：普通文本输出列出 10 条在途且不含 JSON 以外的报错；
 * 预期 3：终止后核对 nextAction 为 stop、status 为 aborted，current 仍是同 10 条。
 * 单号：REQ-20261204-007（SC-11）。
 */
test('SPEC-04 SC-11 满员与终止后的核对形态及10条在途输出上限', async function test_spec04_sc11_满员与终止后的核对形态及10条在途输出上限(t) {
  const w = f_world(t, { items: f_items(10) });
  const claimed = await f_fill(w);
  // 输入：满员时核对（JSON 与普通输出）
  const json = await w.agent.run(['test', 'check', '--json']);
  assert.equal(json.code, 0, `核对应成功：${json.err || json.out}`);
  const check = JSON.parse(json.out);
  // 预期 1：continue + 10 条在途 + 2 KiB 上限
  assert.equal(check.nextAction, 'continue', `满员时核对 nextAction 应为 continue：${JSON.stringify(check)}`);
  assert.equal(check.status, 'running', `满员时核对 status 应为 running：${JSON.stringify(check)}`);
  assert.equal(check.current.length, f_LIMIT, `满员时核对应列出 ${f_LIMIT} 条在途运行`);
  assert.deepEqual(check.current.map((entry) => entry.runId), claimed.map((receipt) => receipt.runId), '在途清单应按领取先后列出全部运行');
  for (const entry of check.current) {
    assert.deepEqual(Object.keys(entry).sort(), ['itemId', 'owner', 'runId'], `在途摘要只应带运行编号、条目编号、会话标识：${JSON.stringify(entry)}`);
    assert.equal(typeof entry.itemId, 'string', '在途摘要应带条目编号');
    assert.equal(typeof entry.owner, 'string', '在途摘要应带会话标识');
  }
  assert.ok(Buffer.byteLength(json.out, 'utf8') <= 2048, `满员时核对输出应不超过 2048 字节：${Buffer.byteLength(json.out, 'utf8')}`);
  assert.match(check.notice, new RegExp(`已满 ${f_LIMIT} 个`), `满员核对提示应写明上限：${check.notice}`);
  assert.equal(check.counts.remaining, 0, '满员时 10 条都已领取，可领应为 0');
  assert.equal(check.counts.total, f_LIMIT, '待测试条目总数应为 10');
  // 预期 2：普通文本输出
  const plain = await w.agent.run(['test', 'check']);
  assert.equal(plain.code, 0, `普通输出核对应成功：${plain.err || plain.out}`);
  assert.match(plain.out, /nextAction: continue/, `普通输出应给出 nextAction: continue：${plain.out}`);
  assert.match(plain.out, new RegExp(`在途执行（${f_LIMIT}）`), `普通输出应写明在途 ${f_LIMIT} 条：${plain.out}`);
  for (const receipt of claimed) {
    assert.ok(plain.out.includes(`${receipt.itemId}（${receipt.runId}，owner ${receipt.owner}）`), `普通输出应列出在途运行 ${receipt.runId}：${plain.out}`);
  }
  assert.equal(plain.err, '', `普通输出核对不应有报错输出：${plain.err}`);
  // 输入：终止本轮
  const abort = await w.agent.json(['test', 'abort']);
  assert.equal(abort.ok, true, '前置：终止应成功');
  const aborted = await w.agent.json(['test', 'check']);
  // 预期 3：终止后核对为 stop，在途清单仍完整
  assert.equal(aborted.nextAction, 'stop', `终止后核对 nextAction 应为 stop：${JSON.stringify(aborted)}`);
  assert.equal(aborted.status, 'aborted', `终止后核对 status 应为 aborted：${JSON.stringify(aborted)}`);
  assert.deepEqual(aborted.current.map((entry) => entry.runId), claimed.map((receipt) => receipt.runId), '终止后在途清单不应丢失（在途照常交回执）');
});

/**
 * 场景：SPEC-04 调度核对适配——有在途但队列已无可领条目时核对为 continue（等回执）；在途逐个收尾后
 * 清单随之缩短，全部收尾后 current 为 null、nextAction 为 stop。
 * 输入：【文件】A、B 两条已上报条目。【命令】领取 A、B → atb test check --json → A 交 atb test fail
 * → atb test check --json → B 交 atb test fail → atb test check --json。
 * （用失败回执而不是释放回执：释放会让条目回到队列、核对转为 dispatch，那是另一条路径。）
 * 预期 1：两条在途、无可领时 nextAction 为 continue、current 为 A、B 两条；预期 2：A 失败后 current 只剩 B、
 * 仍为 continue；预期 3：B 也收尾后 current 为 null、nextAction 为 stop，计数里失败 2。
 * 单号：REQ-20261204-007（SC-12）。
 */
test('SPEC-04 SC-12 有在途但无可领条目时核对为continue且清单随回执缩短', async function test_spec04_sc12_有在途但无可领条目时核对为continue且清单随回执缩短(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  const first = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  const second = await w.agent.json(['test', 'next', '--by', 'qa-2']);
  // 预期 1：两条在途、无可领
  const both = await w.agent.json(['test', 'check']);
  assert.equal(both.nextAction, 'continue', `有在途但无可领条目时 nextAction 应为 continue：${JSON.stringify(both)}`);
  assert.equal(both.counts.remaining, 0, '两条都已领取，可领应为 0');
  assert.deepEqual(both.current.map((entry) => entry.runId), [first.runId, second.runId], '在途清单应为 A、B 两条');
  // 输入：A 交失败回执
  await w.agent.call(['test', 'fail', first.runId, '--reason', '示例回执：A 失败']);
  const one = await w.agent.json(['test', 'check']);
  // 预期 2：只剩 B
  assert.equal(one.counts.remaining, 0, 'A 本轮已交失败回执，不应回到可领队列');
  assert.equal(one.nextAction, 'continue', `仍有一条在途时 nextAction 应为 continue：${JSON.stringify(one)}`);
  assert.deepEqual(one.current.map((entry) => entry.runId), [second.runId], 'A 释放后在途清单应只剩 B');
  // 输入：B 交失败回执
  await w.agent.call(['test', 'fail', second.runId, '--reason', '示例回执：B 失败']);
  const none = await w.agent.json(['test', 'check']);
  // 预期 3：全部收尾
  assert.equal(none.current, null, `全部收尾后 current 应为 null：${JSON.stringify(none.current)}`);
  assert.equal(none.nextAction, 'stop', `全部收尾且无可领时 nextAction 应为 stop：${JSON.stringify(none)}`);
  assert.equal(none.counts.released, 0, '计数里已释放应为 0');
  assert.equal(none.counts.failed, 2, '计数里失败应为 2');
});

/**
 * 场景：SPEC-06 回执、终止与提示词语义保持——调度提示词同步并行口径。
 * 输入：【文件】A、B 两条已上报条目。【命令】atb test prompt --json → qa-1 领取 A → atb test prompt B --json。
 * 预期 1：通用提示词写明「最多 10 个子代理并行领取」「每个子代理一条」，不再出现「同一时间只运行一个」
 * 「不得创建第二个 AI 测试运行」；预期 2：未满员时指定提示词可生成，含 B 编号与并行口径；
 * 预期 3：提示词仍保留「不要让子代理再派发子代理」与核对入口。
 * 单号：REQ-20261204-007（SC-13）。
 */
test('SPEC-06 SC-13 调度提示词写明并行口径', async function test_spec06_sc13_调度提示词写明并行口径(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  const f_B = i_qaItem(2).id;
  // 输入：生成通用调度提示词
  const general = await w.agent.run(['test', 'prompt', '--json']);
  assert.equal(general.code, 0, `通用提示词应生成成功：${general.err || general.out}`);
  const prompt = JSON.parse(general.out).prompt;
  // 预期 1：并行口径
  assert.match(prompt, new RegExp(`最多 ${f_LIMIT} 个子代理并行领取`), `提示词应写明最多 ${f_LIMIT} 个子代理并行领取：${prompt}`);
  assert.match(prompt, /每个子代理一条/, `提示词应写明每个子代理一条：${prompt}`);
  assert.doesNotMatch(prompt, /同一时间只运行一个/, `提示词不应再出现「同一时间只运行一个」：${prompt}`);
  assert.doesNotMatch(prompt, /不得创建第二个 AI 测试运行/, `提示词不应再出现「不得创建第二个 AI 测试运行」：${prompt}`);
  assert.match(prompt, /释放名额再派发/, `提示词应说明满员时等回执释放名额再派发：${prompt}`);
  // 预期 3：既有纪律与入口保留
  assert.match(prompt, /不要让子代理再派发子代理/, `提示词应保留「不要让子代理再派发子代理」：${prompt}`);
  assert.match(prompt, /test check/, `提示词应保留调度核对入口：${prompt}`);
  assert.match(prompt, /nextAction=dispatch 时启动下一个新子代理/, `提示词应保留核对结果的动作说明：${prompt}`);
  // 输入：A 在途时生成 B 的指定提示词
  await w.agent.json(['test', 'next', '--by', 'qa-1']);
  const specified = await w.agent.run(['test', 'prompt', f_B, '--json']);
  // 预期 2：指定提示词
  assert.equal(specified.code, 0, `未满员时指定提示词应生成成功：${specified.err || specified.out}`);
  const specifiedPrompt = JSON.parse(specified.out).prompt;
  assert.match(specifiedPrompt, new RegExp(`最多 ${f_LIMIT} 个子代理并行领取`), `指定提示词也应写明并行口径：${specifiedPrompt}`);
  assert.match(specifiedPrompt, new RegExp(`test next ${f_B} `), `指定提示词的领取命令应带条目编号：${specifiedPrompt}`);
});

/**
 * 场景：SPEC-06 回执、终止与语义保持——状态流转的非法路径：已收尾的运行重复交回执。
 * 输入：【文件】A、B 两条已上报条目。【命令】领取 A、B → A 交 atb test fail → A 再交 fail → A 交 release
 * → B 交 release → B 再交 release。
 * 预期 1：已收尾的运行重复回执以非 0 退出并说明「已收尾」「不得重复回执」；
 * 预期 2：重复回执不改写该运行记录原文，也不改写另一条在途运行的记录原文；预期 3：另一条在途运行照常收尾。
 * 单号：REQ-20261204-007（SC-14）。
 */
test('SPEC-06 SC-14 已收尾运行重复回执被拒且记录不变', async function test_spec06_sc14_已收尾运行重复回执被拒且记录不变(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  const first = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  const second = await w.agent.json(['test', 'next', '--by', 'qa-2']);
  // 输入：A 交失败回执
  const ok = await w.agent.run(['test', 'fail', first.runId, '--reason', '示例回执：A 失败', '--json']);
  assert.equal(ok.code, 0, `前置：A 的失败回执应成功：${ok.err || ok.out}`);
  const aAfter = fs.readFileSync(w.runPath(first.runId), 'utf8');
  const bInFlight = fs.readFileSync(w.runPath(second.runId), 'utf8');
  // 输入：A 重复交失败回执、再交释放回执
  const dupFail = await w.agent.run(['test', 'fail', first.runId, '--reason', '重复回执', '--json']);
  const dupRelease = await w.agent.run(['test', 'release', first.runId, '--reason', '重复回执', '--json']);
  // 预期 1：重复回执被拒
  for (const result of [dupFail, dupRelease]) {
    assert.notEqual(result.code, 0, `已收尾运行的重复回执应被拒（非 0 退出）：${result.out}`);
    const message = `${result.err}${result.out}`;
    assert.match(message, /已收尾（failed）/, `拒绝原因应说明运行已收尾：${message}`);
    assert.match(message, /重复回执|无需释放/, `拒绝原因应说明不得重复回执：${message}`);
  }
  // 预期 2：两条记录都不变
  assert.equal(fs.readFileSync(w.runPath(first.runId), 'utf8'), aAfter, '重复回执不应改写已收尾运行的记录');
  assert.equal(fs.readFileSync(w.runPath(second.runId), 'utf8'), bInFlight, '重复回执不应改写另一条在途运行的记录');
  assert.equal(w.runIds().length, 2, '重复回执不应创建运行记录');
  // 输入：B 交释放回执后再重复
  const released = await w.agent.run(['test', 'release', second.runId, '--reason', '示例回执：B 释放', '--json']);
  assert.equal(released.code, 0, `前置：B 的释放回执应成功：${released.err || released.out}`);
  const bAfter = fs.readFileSync(w.runPath(second.runId), 'utf8');
  const dupB = await w.agent.run(['test', 'release', second.runId, '--reason', '重复回执', '--json']);
  // 预期 3：B 已收尾，重复释放被拒且记录不变
  assert.equal(w.run(second.runId).phase, 'interrupted', 'B 应已记为 interrupted');
  assert.notEqual(dupB.code, 0, `已释放运行的重复释放应被拒：${dupB.out}`);
  assert.equal(fs.readFileSync(w.runPath(second.runId), 'utf8'), bAfter, '重复释放不应改写 B 的运行记录');
});

/**
 * 场景：SPEC-06 回执、终止与语义保持——两个在途运行同时交 done 回执（各补一条用例），互不阻塞、互不串账。
 * 输入：【文件】A、B 两条已上报条目。【命令】分别领取 A、B → 在各自工作区各补一条用例 →
 * 同时执行 A、B 的 atb test done --summary … --json。
 * 预期 1：两条回执都退出码 0，各自记为 done 且合回成功；预期 2：每条运行记录只含自己那条新用例
 * （不串账），主仓 dev 上能看到两条新用例文件；预期 3：两个条目的认领锁都释放，工作区登记都清除。
 * 单号：REQ-20261204-007（SC-15）。
 */
test('SPEC-06 SC-15 两个在途运行同时交done回执互不阻塞且不串账', async function test_spec06_sc15_两个在途运行同时交done回执互不阻塞且不串账(t) {
  const items = [i_qaItem(1), i_qaItem(2)];
  const w = f_world(t, { items });
  const first = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  const second = await w.agent.json(['test', 'next', '--by', 'qa-2']);
  // 输入：各补一条用例（写进各自的工作区）
  const f_add = (receipt, { methodName, caseName, file }) => {
    const sample = i_qaSample(w, { itemId: receipt.itemId, file, methodName, caseName });
    i_qaWrite(receipt.worktree.path, sample.path, sample.source);
    fs.appendFileSync(w.casesPath(receipt.itemId, receipt.worktree.path), i_qaCaseSection({ number: '1.2', title: caseName, file, methodName, expect: '帮助命令的退出码与登记一致。' }));
    return sample;
  };
  const sampleA = f_add(first, { methodName: 'testParallelDoneA', caseName: '并行回执：A 的新用例', file: `${i_qaDir}/parallel-done-a-req-20261204-771.test.mjs` });
  const sampleB = f_add(second, { methodName: 'testParallelDoneB', caseName: '并行回执：B 的新用例', file: `${i_qaDir}/parallel-done-b-req-20261204-772.test.mjs` });
  // 输入：同时交 done 回执
  const [doneA, doneB] = await Promise.all([
    w.agent.run(['test', 'done', first.runId, '--summary', 'A：补了一条并行回执用例', '--json']),
    w.agent.run(['test', 'done', second.runId, '--summary', 'B：补了一条并行回执用例', '--json']),
  ]);
  // 预期 1：两条回执都成功
  assert.equal(doneA.code, 0, `A 的 done 回执应成功：${doneA.err || doneA.out}`);
  assert.equal(doneB.code, 0, `B 的 done 回执应成功：${doneB.err || doneB.out}`);
  assert.equal(w.run(first.runId).phase, 'done', 'A 应记为 done');
  assert.equal(w.run(second.runId).phase, 'done', 'B 应记为 done');
  assert.equal(w.run(first.runId).merge.status, 'committed', 'A 应合回成功');
  assert.equal(w.run(second.runId).merge.status, 'committed', 'B 应合回成功');
  // 预期 2：不串账
  assert.deepEqual(w.run(first.runId).cases.map((entry) => entry.name), [sampleA.caseName], 'A 的运行记录只应含 A 的新用例');
  assert.deepEqual(w.run(second.runId).cases.map((entry) => entry.name), [sampleB.caseName], 'B 的运行记录只应含 B 的新用例');
  assert.equal(w.run(first.runId).counts.red, 0, 'A 的新用例应为绿');
  assert.equal(w.run(second.runId).counts.red, 0, 'B 的新用例应为绿');
  for (const sample of [sampleA, sampleB]) {
    assert.equal(fs.existsSync(`${w.root}/${sample.path}`), true, `主仓 dev 上应能看到新用例 ${sample.path}`);
  }
  const subjects = w.git.i_log().map((commit) => commit.subject);
  for (const [item, sample] of [[items[0], sampleA], [items[1], sampleB]]) {
    assert.equal(subjects.includes(`test: ${item.title} ${item.id}`), true, `dev 上应有 ${item.id} 的用例代码提交：${JSON.stringify(subjects)}`);
    assert.equal(subjects.includes(`doc: ${item.title} ${item.id}`), true, `dev 上应有 ${item.id} 的用例说明提交：${JSON.stringify(subjects)}`);
  }
  // 预期 3：锁与工作区登记
  for (const receipt of [first, second]) {
    assert.equal(fs.existsSync(w.lockPath(receipt.itemId)), false, `${receipt.itemId} 的认领锁应释放`);
    assert.equal(fs.existsSync(w.worktreeRecordPath(receipt.itemId)), false, `${receipt.itemId} 的工作区登记应清除`);
  }
});

/**
 * 场景：SPEC-06 回执、终止与语义保持——指定条目轮的回执收尾本轮时，另一条自动领取的在途运行不受影响、照常交回执。
 * 输入：【文件】A、B 两条已上报条目。【命令】qa-1 自动领取 A → qa-2 指定领取 B → B 交 atb test release
 * → atb test check --json → A 交 atb test fail。
 * 预期 1：B 的回执收尾指定轮（本轮记下结束时间、指定标记清除）；预期 2：A 的运行记录在 B 回执前后原文不变，
 * 核对清单仍列出 A；预期 3：A 照常交回执成功，运行记为 failed、认领锁释放。
 * 单号：REQ-20261204-007（SC-16）。
 */
test('SPEC-06 SC-16 指定轮回执收尾不影响另一条在途运行', async function test_spec06_sc16_指定轮回执收尾不影响另一条在途运行(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  const f_B = i_qaItem(2).id;
  // 输入：自动领取 A、指定领取 B
  const auto = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  const specified = await w.agent.run(['test', 'next', f_B, '--by', 'qa-2', '--json']);
  assert.equal(specified.code, 0, `前置：指定领取应成功：${specified.err || specified.out}`);
  const bRunId = JSON.parse(specified.out).runId;
  const aBefore = fs.readFileSync(w.runPath(auto.runId), 'utf8');
  const aLockBefore = fs.readFileSync(w.lockPath(auto.itemId), 'utf8');
  // 输入：指定条目 B 交释放回执
  const released = await w.agent.run(['test', 'release', bRunId, '--reason', '示例回执：指定条目收尾', '--json']);
  assert.equal(released.code, 0, `前置：B 的释放回执应成功：${released.err || released.out}`);
  // 预期 1：指定轮收尾
  const loop = JSON.parse(fs.readFileSync(w.loopPath, 'utf8'));
  assert.equal(typeof loop.finishedAt, 'string', `指定条目回执后本轮应记下结束时间：${JSON.stringify(loop)}`);
  assert.equal(loop.specifiedItemId, null, `指定条目回执后指定标记应清除：${JSON.stringify(loop)}`);
  // 预期 2：A 的在途现场不变
  assert.equal(fs.readFileSync(w.runPath(auto.runId), 'utf8'), aBefore, 'B 的回执不应改写 A 的运行记录');
  assert.equal(fs.readFileSync(w.lockPath(auto.itemId), 'utf8'), aLockBefore, 'B 的回执不应改写 A 的认领锁');
  const check = await w.agent.json(['test', 'check']);
  assert.deepEqual(check.current.map((entry) => entry.runId), [auto.runId], `核对清单应仍列出在途的 A：${JSON.stringify(check)}`);
  // 输入：A 照常交回执
  const failed = await w.agent.run(['test', 'fail', auto.runId, '--reason', '示例回执：A 收尾', '--json']);
  // 预期 3
  assert.equal(failed.code, 0, `A 应能照常交回执：${failed.err || failed.out}`);
  assert.equal(w.run(auto.runId).phase, 'failed', 'A 应记为 failed');
  assert.equal(fs.existsSync(w.lockPath(auto.itemId)), false, 'A 回执后认领锁应释放');
  assert.equal(w.run(bRunId).phase, 'interrupted', 'B 的记录应保持 interrupted');
});
