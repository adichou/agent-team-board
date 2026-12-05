// REQ-20260908-024 AI 测试 loop——领取与队列、工作位置的命令行黑盒用例。
// atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的 bin 声明），Git 走内存 Git（支持 worktree），
// 项目数据只落 lite 内存卷。断言只看命令行输出与磁盘上的账本 / 状态文件，不读产品源码、不替换业务函数。
// 共享装配见 scripts/tests/lib/qa-loop-world.mjs。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import { i_qaItem, i_qaWorld, i_qaWrite } from '../../lib/qa-loop-world.mjs';
import { i_createHumanTerminal, i_createMockAgent } from '../../lib/mock-agent.mjs';

// 私有：装配世界并建立宿主 Agent 与人工终端——atb 命令经 lite-ai-agent 宿主实例发起（package.json 的 bin 声明入口）。
function f_world(t, options) {
  const w = i_qaWorld(t, options);
  return { ...w, agent: i_createMockAgent({ projectRoot: w.root }), human: i_createHumanTerminal({ projectRoot: w.root }) };
}

// 私有：三条示例待测试条目的编号（上报时间 A 早于 B 早于 C）。
const f_A = i_qaItem(1).id;
const f_B = i_qaItem(2).id;
const f_C = i_qaItem(3).id;

// 私有：让条目像「开发上报后」那样进入待测试——上报会释放认领锁并写入上报标记；
// 这里按上报后的落盘形态直接改状态文件（模拟上报后工作区仍保留的情形）。
function f_reportWithoutMerge(w, id) {
  const reportedAt = i_qaItem(Number(String(id).slice(-3)) - 770).reportedAt;
  w.patchStatus(id, {
    owner: null,
    agentCompletedAt: reportedAt,
    lastReport: { at: reportedAt, coverage: null, framework: 'node:test', summary: '开发自测通过', runId: null },
  });
  fs.rmSync(w.lockPath(id), { force: true });
}

/**
 * 场景：1.1 一条已上报的待测试条目被 `atb test next` 领取。
 * 输入：【文件】一条 in-progress 且带上报标记的条目，没有在途 AI 测试运行。【命令】atb test next --by qa-1 --json。
 * 预期 1：返回运行编号、条目编号与标题；预期 2：条目仍 in-progress、owner 与上报标记不被改写；
 * 预期 3：条目认领锁归 AI 测试会话，项目实施互斥不被占用；预期 4：运行记录落盘、在途、不带批次编号。
 * 单号：REQ-20260908-024。
 */
test('1.1 待测试条目被领取', async function test_1_1_待测试条目被领取(t) {
  const w = f_world(t, { items: [i_qaItem(1)] });
  // 输入：主调度会话领取一项
  const next = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  // 预期 1：返回运行编号与该条目
  assert.equal(next.itemId, f_A, '应领到唯一的待测试条目');
  assert.equal(typeof next.runId, 'string', '回执应带运行编号');
  assert.equal(next.title, i_qaItem(1).title, '回执应带条目标题');
  assert.equal(typeof next.itemDir, 'string', '回执应带条目目录');
  // 预期 2：状态、owner、上报标记都不被改写
  const st = w.status(f_A);
  assert.equal(st.status, 'in-progress', '领取不得改写条目状态');
  assert.equal(st.owner, null, '领取不得把 owner 改成 AI 测试会话');
  assert.equal(st.agentCompletedAt, i_qaItem(1).reportedAt, '领取不得改写上报标记');
  // 预期 3：条目认领锁归 AI 测试会话；不占项目实施互斥
  const lock = JSON.parse(fs.readFileSync(w.lockPath(f_A), 'utf8'));
  assert.equal(lock.owner, 'test:qa-1', '条目认领锁应归 AI 测试会话');
  assert.equal(fs.existsSync(`${w.board}/runtime/.locks/impl.lock`), false, 'AI 测试不占项目实施互斥');
  // 预期 4：运行记录在途、不带批次编号
  const run = w.run(next.runId);
  assert.equal(run.phase, 'reserved', '运行记录应为在途');
  assert.equal(run.itemId, f_A, '运行记录应指向领到的条目');
  assert.equal('batchId' in run, false, '运行记录不应带批次编号');
  assert.equal('batchId' in next, false, '回执不应带批次编号');
});

/**
 * 场景：1.2 两条待测试条目按上报时间最旧优先领取。
 * 输入：【文件】A 上报早于 B。【命令】test next 领到 A → test fail 交回执 → 再次 test next。
 * 预期：第一次领到 A；A 回执后第二次领到 B。
 * 单号：REQ-20260908-024。
 */
test('1.2 队列最旧优先', async function test_1_2_队列最旧优先(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  // 输入：领取一条
  const first = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  assert.equal(first.itemId, f_A, '先进入待测试的先领：第一次应领到上报更早的 A');
  // 输入：A 交回执后再次领取
  await w.agent.call(['test', 'fail', first.runId, '--reason', '示例回执：本轮不再处理这一条']);
  const second = await w.agent.json(['test', 'next', '--by', 'qa-2']);
  // 预期：B 留在队列，下一次领取领到 B
  assert.equal(second.itemId, f_B, 'A 回执后下一次应领到 B');
  assert.notEqual(second.runId, first.runId, '再领应产生新的运行编号');
});

/**
 * 场景：1.3 并发上限——在途 AI 测试运行达到上限（10 个）时再领取返回 stop busy；上限内不阻塞派发。
 * 输入：【命令】test next 连续领取 10 条 → 第 11 次 test next。
 * 预期 1：前 10 次领取成功且领到不同条目（上限内不 busy）；预期 2：第 11 次返回 stop busy、提示写明上限，
 * 运行账本恰 10 条在途记录。
 * 单号：REQ-20260908-024（原口径「同一时间只跑一个运行」已被 REQ-20261204-007 SPEC-01/02 取代为上限 10；
 * 方法名沿用原登记，保持原条目用例引用可解析）。
 */
test('1.3 并发上限内不阻塞派发，领满 10 个后返回 busy', async function test_1_3_同时只跑一个运行(t) {
  const w = f_world(t, { items: Array.from({ length: 11 }, (_, index) => i_qaItem(index + 1)) });
  // 输入：领满 10 个（上限内不 busy）
  for (let i = 0; i < 10; i++) {
    const receipt = await w.agent.json(['test', 'next', '--by', `qa-${i + 1}`]);
    assert.equal(receipt.itemId, i_qaItem(i + 1).id, `第 ${i + 1} 次领取应领到 ${i_qaItem(i + 1).id}（上限内应继续派发）：${JSON.stringify(receipt).slice(0, 300)}`);
  }
  // 输入：已达上限（10 个在途）后再领取
  const again = await w.agent.run(['test', 'next', '--by', 'qa-11', '--json']);
  // 预期 2：返回 busy 与上限提示
  assert.equal(again.code, 0, `满员是预期调度态，应按退出码 0 返回：${again.err || again.out}`);
  const second = JSON.parse(again.out);
  assert.equal(second.stop, 'busy', `达到并发上限时应返回 stop busy：${again.out}`);
  assert.match(second.notice ?? '', /10/, `提示应写明上限 10（REQ-20261204-007）：${second.notice}`);
  assert.equal(second.itemId, undefined, '满员时不应再派条目');
  // 运行账本恰 10 条在途记录
  assert.equal(w.runIds().length, 10, '满员后运行账本应恰有 10 条在途记录');
});

/**
 * 场景：1.4 运行中新进入待测试的条目被下一次领取领到。
 * 输入：【文件】A 待测试；C 开发中尚未上报。【命令】test next 领到 A → 在途期间 C 上报 → A 交回执 → test next。
 * 预期：第二次领取领到 C，无需任何并入队列的操作。
 * 单号：REQ-20260908-024。
 */
test('1.4 运行中新入队可领', async function test_1_4_运行中新入队可领(t) {
  const developing = i_qaItem(3, { agentCompletedAt: null, lastReport: null });
  const w = f_world(t, { items: [i_qaItem(1), developing] });
  // 输入：领取 A
  const first = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  assert.equal(first.itemId, f_A, 'C 尚未上报，第一次只有 A 可领');
  // 输入：在途期间 C 上报为待测试，随后 A 交回执
  const reportedAt = '2026-12-04T01:30:00.000Z';
  w.patchStatus(f_C, { agentCompletedAt: reportedAt, lastReport: { at: reportedAt, coverage: null, framework: 'node:test', summary: '开发自测通过', runId: null } });
  await w.agent.call(['test', 'fail', first.runId, '--reason', '示例回执：本条交失败回执']);
  const second = await w.agent.json(['test', 'next', '--by', 'qa-2']);
  // 预期：新上报的 C 被下一次领取领到
  assert.equal(second.itemId, f_C, '运行中新上报的条目应能被下一次领取领到');
});

/**
 * 场景：1.5 没有待测试条目时队列取空即停。
 * 输入：【文件】项目里没有待测试条目。【命令】atb test next --json。
 * 预期：返回 stop finished 与 remaining 0 的计数，提示「当前没有待测试条目」；不创建运行记录。
 * 单号：REQ-20260908-024。
 */
test('1.5 队列取空即停', async function test_1_5_队列取空即停(t) {
  const w = f_world(t, { items: [] });
  // 输入：队列为空时领取
  const result = await w.agent.run(['test', 'next', '--by', 'qa-1', '--json']);
  assert.equal(result.code, 0, `取空即停是预期调度态，应按退出码 0 返回：${result.err || result.out}`);
  const next = JSON.parse(result.out);
  // 预期：stop finished、计数 remaining 0、提示如实
  assert.equal(next.stop, 'finished', `没有待测试条目时应返回 stop finished：${result.out}`);
  assert.equal(next.counts.remaining, 0, '队列取空后 remaining 应为 0');
  assert.equal(next.counts.total, 0, '没有待测试条目时 total 应为 0');
  assert.match(next.notice ?? '', /当前没有待测试条目/, '提示应说明当前没有待测试条目');
  assert.equal(next.itemId, undefined, '取空后不应再派条目');
  assert.deepEqual(w.runIds(), [], '取空即停不应创建运行记录');
});

/**
 * 场景：1.6 终止本轮后不再派发，在途运行不受影响。
 * 输入：【命令】test next 领到 A → atb test abort → atb test next → 在途运行交回执。
 * 预期 1：abort 返回成功与提示（停止派发后续项，在途不受影响）；预期 2：之后的 next 返回 stop aborted、不派发 B、不新建运行记录；
 * 预期 3：在途运行记录与认领锁在终止前后逐字不变，终止后仍能交回执。
 * 单号：REQ-20260908-024。
 */
test('1.6 终止后不再派发', async function test_1_6_终止后不再派发(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  // 输入：领到 A 后终止本轮
  const first = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  const runBefore = fs.readFileSync(w.runPath(first.runId), 'utf8');
  const lockBefore = fs.readFileSync(w.lockPath(f_A), 'utf8');
  const abort = await w.agent.json(['test', 'abort']);
  // 预期 1：终止回执
  assert.equal(abort.ok, true, '终止应成功');
  assert.equal(abort.aborted, true, `终止回执应标明已终止：${JSON.stringify(abort)}`);
  assert.match(abort.notice, /停止派发后续项/, '终止回执应说明停止派发后续项');
  assert.match(abort.notice, /在途/, '终止回执应说明在途运行怎么办');
  // 输入：终止后调度会话再次领取
  const after = await w.agent.run(['test', 'next', '--by', 'qa-1', '--json']);
  assert.equal(after.code, 0, `终止后不再派发是预期调度态，应按退出码 0 返回：${after.err || after.out}`);
  const next = JSON.parse(after.out);
  // 预期 2：一律返回 stop aborted，不派发、不新建运行记录
  assert.equal(next.stop, 'aborted', `终止后 test next 应返回 stop aborted：${after.out}`);
  assert.equal(next.itemId, undefined, '终止后不应再派发 B');
  assert.equal(next.runId, undefined, '终止后不应产生运行编号');
  assert.deepEqual(w.runIds(), [first.runId], '终止后不应产生新的运行记录');
  // 预期 3：在途运行不受影响——记录与锁不变，仍可交回执
  assert.equal(fs.readFileSync(w.runPath(first.runId), 'utf8'), runBefore, '终止不应改写在途运行记录');
  assert.equal(fs.readFileSync(w.lockPath(f_A), 'utf8'), lockBefore, '终止不应改写在途运行的条目认领锁');
  await w.agent.call(['test', 'fail', first.runId, '--reason', '终止后在途交回执']);
  assert.equal(w.run(first.runId).phase, 'failed', '终止后在途运行仍应能正常交回执');
});

/**
 * 场景：1.7 挂着「待人工确认提交」的条目不进队列。
 * 输入：【文件】A 已上报待测试，但带一条等待人工确认的提交挂起记录；B 正常待测试。【命令】atb test next --json。
 * 预期：领到 B（A 被队列跳过）。
 * 单号：REQ-20260908-024。
 */
test('1.7 挂着待人工确认提交的条目不进队列', async function test_1_7_挂着待人工确认提交的条目不进队列(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  // 输入：A 挂着「待人工确认提交」
  fs.mkdirSync(`${w.board}/runtime/confirms`, { recursive: true });
  fs.writeFileSync(`${w.board}/runtime/confirms/confirms.json`, JSON.stringify({
    version: 1,
    items: {
      [f_A]: {
        state: 'waiting', round: 1, kind: 'develop', blockType: 'commit', itemId: f_A,
        title: i_qaItem(1).title, runId: null, batchId: null, owner: 'dev1',
        declaredAt: i_qaItem(1).reportedAt, declaredBy: 'auto-commit', reason: '自动提交不完整',
      },
    },
    archived: {},
  }));
  const next = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  // 预期：A 不被领取，其余待测试条目正常可领
  assert.equal(next.itemId, f_B, '挂着「待人工确认提交」的条目不应被领取，应领到 B');
});

/**
 * 场景：1.8 定时测试运行期间领取暂缓（与开发领取同一道反向互斥）。
 * 输入：【文件】A 待测试；定时测试账本里有一条运行中的运行。【命令】atb test next --by qa-1 --json。
 * 预期 1：立即返回、退出码非 0，提示含「定时测试运行中」与重试指引；预期 2：不产生认领锁、不建运行记录、条目状态不变。
 * 单号：REQ-20260908-024。
 */
test('1.8 定时测试运行中领取暂缓', async function test_1_8_定时测试运行中领取暂缓(t) {
  const w = f_world(t, { items: [i_qaItem(1)] });
  // 输入：定时测试运行中
  fs.mkdirSync(`${w.board}/runtime/cron`, { recursive: true });
  fs.writeFileSync(`${w.board}/runtime/cron/runs.json`, JSON.stringify({
    version: 1,
    runs: [{ id: 'cr-qa-1', taskName: '每天自动化测试', status: 'running', startedAt: '2026-12-04T02:00:00.000Z', finishedAt: null }],
  }));
  const result = await w.agent.run(['test', 'next', '--by', 'qa-1', '--json']);
  // 预期 1：非 0 退出并给出等待与重试指引
  assert.notEqual(result.code, 0, `定时测试运行中领取应立即暂缓并返回非 0 退出码：${result.out}`);
  const next = JSON.parse(result.out);
  assert.equal(next.stop, 'cron', `应返回 stop cron：${result.out}`);
  assert.match(next.notice, /定时测试运行中/, '提示应说明定时测试运行中');
  assert.match(next.notice, /重试/, '提示应给出重试指引');
  // 预期 2：不产生锁、不建运行记录、条目状态不变
  assert.equal(fs.existsSync(w.lockPath(f_A)), false, '领取暂缓时不应产生条目认领锁');
  assert.deepEqual(w.runIds(), [], '领取暂缓时不应创建运行记录');
  assert.equal(w.status(f_A).status, 'in-progress', '领取暂缓时不应改动条目状态');
});

/**
 * 场景：1.9 调度核对入口给出下一步动作与计数。
 * 输入：【文件】A、B 待测试。【命令】atb test check → atb test next 领到 A → atb test check。
 * 预期 1：没有在途且队列可领时 nextAction=dispatch、status=idle、计数如实；预期 2：在途未满员且队列可领时
 * nextAction=dispatch（继续派发），current 为在途运行清单（含 A 的运行编号与条目）、可领计数减一；
 * 预期 3：核对输出不超过 2 KiB、不带批次编号。
 * 单号：REQ-20260908-024（预期 2 按 REQ-20261204-007 SPEC-04 修订：未满员时 continue 改 dispatch、
 * current 改在途清单）。
 */
test('1.9 调度核对给出下一步动作', async function test_1_9_调度核对给出下一步动作(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  // 输入：没有在途运行时核对
  const idle = await w.agent.json(['test', 'check']);
  // 预期 1：可领取
  assert.equal(idle.nextAction, 'dispatch', `队列可领且无在途时 nextAction 应为 dispatch：${JSON.stringify(idle)}`);
  assert.equal(idle.status, 'idle', '没有在途运行时 status 应为 idle');
  assert.equal(idle.current, null, '没有在途运行时 current 应为空');
  assert.equal(idle.counts.total, 2, '待测试条目数应如实');
  assert.equal(idle.counts.remaining, 2, '可领条目数应如实');
  assert.equal('batchId' in idle, false, '核对输出不应带批次编号');
  // 输入：领到 A 后再核对
  const next = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  const running = await w.agent.json(['test', 'check']);
  // 预期 2：在途未满员（1 个 < 10）且队列仍有 B——继续派发；current 列出在途运行清单
  assert.equal(running.nextAction, 'dispatch', `在途未满员且队列可领时 nextAction 应为 dispatch：${JSON.stringify(running)}`);
  assert.equal(running.status, 'running', '有在途运行时 status 应为 running');
  assert.equal(Array.isArray(running.current), true, `current 应为在途运行清单（数组）：${JSON.stringify(running.current)}`);
  assert.deepEqual(running.current.map((entry) => entry.runId), [next.runId], 'current 应含在途运行的编号');
  assert.deepEqual(running.current.map((entry) => entry.itemId), [f_A], 'current 应含在途条目 A');
  assert.equal(running.counts.remaining, 1, '在途条目不再计入可领');
  // 预期 3：输出不超过 2 KiB
  const raw = await w.agent.run(['test', 'check', '--json']);
  assert.ok(Buffer.byteLength(raw.out, 'utf8') <= 2048, `核对输出应不超过 2048 字节：${Buffer.byteLength(raw.out, 'utf8')}`);
});

/**
 * 场景：2.1 领取回执带回工作区路径和工作区内的条目目录。
 * 输入：【Git】dev 上有一笔基线提交。【命令】atb test next --by qa-1 --json。
 * 预期 1：回执带工作区路径（目录真实存在）与工作区内的条目目录，文档清单取自工作区目录；
 * 预期 2：主仓看板目录的 Git 状态与领取前逐字相同（本单不往主仓写东西）。
 * 单号：REQ-20260908-024。
 */
test('2.1 领取回执带回工作区路径与条目目录', async function test_2_1_领取回执带回工作区路径与条目目录(t) {
  const w = f_world(t, { items: [i_qaItem(1)] });
  // 输入：记下主仓状态后领取
  const statusBefore = w.git.i_run(['status', '--porcelain']).stdout;
  const next = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  // 预期 1：工作区路径真实存在，条目目录与文档清单取自工作区
  assert.equal(typeof next.worktree?.path, 'string', 'Git 项目的领取回执应带工作区路径');
  assert.equal(fs.existsSync(next.worktree.path), true, '回执里的工作区目录应真实存在');
  assert.equal(next.targetBranch, 'dev', '回执应带回合回目标分支（认领时的来源分支）');
  assert.equal(f_pathResolve(next.itemDir), f_pathResolve(w.itemDir(f_A, next.worktree.path)), '条目目录应是工作区里的条目目录');
  assert.equal(Array.isArray(next.docs) && next.docs.includes('test-cases.md'), true, '文档清单应包含 test-cases.md');
  // 预期 2：主仓看板目录没有本单改动
  assert.equal(w.git.i_run(['status', '--porcelain']).stdout, statusBefore, '领取不得在主仓看板目录留下改动');
});

// 私有：路径归一（工作区路径与条目目录都是绝对路径，按真实路径比较，避免符号链接造成的字面差异）。
function f_pathResolve(p) {
  return fs.realpathSync(p);
}

/**
 * 场景：2.2 待测试条目保留了开发期间的工作区时，领取复用它。
 * 输入：【命令】开发认领建成工作区并留下未提交草稿 → 上报进入待测试（工作区保留）→ atb test next。
 * 预期 1：路径与开发期间一致，草稿原样保留，工作区 HEAD 不变；预期 2：没有为该条目新建第二个工作区。
 * 单号：REQ-20260908-024。
 */
test('2.2 已有工作区被复用', async function test_2_2_已有工作区被复用(t) {
  const w = f_world(t, { items: [i_qaItem(1)] });
  // 输入：开发认领建成工作区，留下未提交现场
  await w.agent.call(['claim', f_A, '--by', 'dev1']);
  const worktree = (await w.agent.json(['show', f_A])).worktree.path;
  i_qaWrite(worktree, 'notes.txt', '开发留下的未提交草稿\n');
  const headBefore = w.gitAt(worktree, ['rev-parse', 'HEAD']).stdout;
  f_reportWithoutMerge(w, f_A);
  const next = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  // 预期 1：路径一致、草稿还在、HEAD 不变
  assert.equal(next.worktree?.path, worktree, '领取应复用开发期间的工作区（路径一致）');
  assert.equal(fs.readFileSync(`${worktree}/notes.txt`, 'utf8'), '开发留下的未提交草稿\n', '工作区的未提交改动应原样保留');
  assert.equal(w.gitAt(worktree, ['rev-parse', 'HEAD']).stdout, headBefore, '复用的工作区不应被重建');
  assert.equal(w.gitAt(worktree, ['branch', '--show-current']).stdout.trim(), `atb/${f_A}`, '复用时仍是同一条工作分支');
  // 预期 2：该条目只有一个工作区（git worktree list 的 NUL 分隔字段里，该工作分支只出现一次）
  const listed = w.gitAt(w.root, ['worktree', 'list', '--porcelain', '-z']).stdout.split('\0')
    .map((field) => field.trim()).filter((field) => field === `branch refs/heads/atb/${f_A}`);
  assert.equal(listed.length, 1, '不应为同一条目新建第二个工作区');
});

/**
 * 场景：2.3 非 Git 项目没有工作区，沿用主看板条目目录。
 * 输入：【文件】项目不是 Git 仓库；A 待测试。【命令】atb test next --by qa-1 --json。
 * 预期 1：回执不带工作区，条目目录是主看板目录；预期 2：看板目录之外没有新建任何目录。
 * 单号：REQ-20260908-024。
 */
test('2.3 非 Git 项目沿用主看板条目目录', async function test_2_3_非_Git_项目沿用主看板条目目录(t) {
  const w = f_world(t, { items: [i_qaItem(1)], git: false });
  // 输入：记下上级目录清单后领取
  const parentBefore = fs.readdirSync(path.dirname(w.root)).sort();
  const next = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  // 预期 1：没有工作区，条目目录是主看板目录
  assert.equal(next.worktree ?? null, null, '非 Git 项目的回执不应带工作区');
  assert.equal(next.itemDir, w.itemDir(f_A), '条目目录应是主看板目录');
  // 预期 2：看板目录之外没有新建目录
  assert.deepEqual(fs.readdirSync(path.dirname(w.root)).sort(), parentBefore, '非 Git 项目不得新建工作区目录');
});

/**
 * 场景：2.4 工作区登记存在但目录已失效的条目本轮不派发。
 * 输入：【文件】A 有工作区登记但目录已被外部删除；B 正常待测试。【命令】atb test next → B 交回执 → 再次 atb test next。
 * 预期 1：第一次领到 B（A 被跳过）；预期 2：B 回执后队列取空，提示如实点名 A 的工作区失效。
 * 单号：REQ-20260908-024。
 */
test('2.4 工作区登记存在但目录失效', async function test_2_4_工作区登记存在但目录失效(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  // 输入：A 建成工作区后目录被外部删除，登记还在
  await w.agent.call(['claim', f_A, '--by', 'dev1']);
  const worktree = (await w.agent.json(['show', f_A])).worktree.path;
  fs.rmSync(worktree, { recursive: true, force: true });
  f_reportWithoutMerge(w, f_A);
  const first = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  // 预期 1：A 不派发，其余条目不受影响
  assert.equal(first.itemId, f_B, '工作区失效的条目本轮不派发，应领到 B');
  // 输入：B 交回执后再领取
  await w.agent.call(['test', 'fail', first.runId, '--reason', '示例回执：本条交失败回执']);
  const after = await w.agent.run(['test', 'next', '--by', 'qa-1', '--json']);
  const second = JSON.parse(after.out);
  // 预期 2：取空即停，跳过原因如实点名 A 与工作区失效
  assert.equal(second.stop, 'finished', `只剩失效条目时应取空即停：${after.out}`);
  assert.match(second.notice ?? '', new RegExp(f_A), '提示应点名被跳过的条目');
  assert.match(second.notice ?? '', /工作区/, '提示应说明是工作区失效');
});
