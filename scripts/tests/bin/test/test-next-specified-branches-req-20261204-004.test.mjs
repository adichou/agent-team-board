// REQ-20261204-004 AI 测试支持指定条目——AI 测试（QA）轮补的路径分支用例（命令行黑盒）。
// 覆盖分析轮用例没走到的分支：指定最旧条目、重复与并发指定领取、失败 / 完成 / 释放回执后的再领取与
// 指定轮收尾、非法编号、工作区登记失效、非 Git 项目与 Bug 条目。
// atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的 bin 声明），Git 走内存 Git，项目数据只落
// lite 内存卷；断言只看命令行输出与磁盘上的账本 / 状态文件，不读产品源码、不替换业务函数。
// 共享装配见 scripts/tests/lib/qa-loop-world.mjs。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'litenvi-node/lite-fs.mjs';
import { i_qaCaseSection, i_qaDir, i_qaItem, i_qaSample, i_qaWorld, i_qaWrite } from '../../lib/qa-loop-world.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

// 私有：装配世界并建立宿主 Agent——atb 命令经 lite-ai-agent 宿主实例发起（package.json 的 bin 声明入口）。
function f_world(t, options) {
  const w = i_qaWorld(t, options);
  return { ...w, agent: i_createMockAgent({ projectRoot: w.root }) };
}

// 私有：三条示例待测试条目的编号（上报时间 A 早于 B 早于 C）。
const f_A = i_qaItem(1).id;
const f_B = i_qaItem(2).id;

// 私有：命令输出全文（标准输出 + 标准错误），报错文案断言都读它。
function f_text(result) {
  return `${result.out}\n${result.err}`;
}

// 私有：本轮状态文件（loop.json）的内容；没有文件时为 null。
function f_loop(w) {
  const file = w.loopPath;
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
}

/**
 * 场景：SPEC-01 指定领取的边界——指定的正好是队列最旧条目，以及释放回执后同一会话可重试。
 * 输入：【文件】A、B 两条已上报条目。【命令】atb test next A --by qa-1 --json → atb test check --json →
 * atb test release <RUN-ID> --json → atb test check --json → atb test next A --by qa-2 --json。
 * 预期 1：指定最旧的 A 领到 A，B 不被牵连；预期 2：在途期间核对计数仍是 2 条待测试、1 条可领（B）；
 * 预期 3：释放后 B 与 A 都回到可领（可领 2）；预期 4：释放后再次指定领取 A 成功，产生新的运行编号，
 * 旧运行记为已释放。
 * 单号：REQ-20261204-004。
 */
test('SPEC-01 SC-11 指定领取最旧条目并在释放后可重试', async function test_spec01_sc11_指定领取最旧条目并在释放后可重试(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  // 输入：指定领取最旧的 A
  const first = await w.agent.run(['test', 'next', f_A, '--by', 'qa-1', '--json']);
  // 预期 1：领到 A，B 不被牵连
  assert.equal(first.code, 0, `指定领取最旧条目应成功：${f_text(first)}`);
  const receipt = JSON.parse(first.out);
  assert.equal(receipt.itemId, f_A, '指定最旧条目时应领到 A');
  assert.equal(fs.existsSync(w.lockPath(f_B)), false, '未指定的 B 不应被领取');
  assert.deepEqual(w.runIds(), [receipt.runId], '只应产生 A 的一条运行记录');
  // 输入：在途期间核对
  const inFlight = await w.agent.json(['test', 'check']);
  // 预期 2：队列计数不被指定领取打乱
  assert.equal(inFlight.counts.total, 2, '指定领取后待测试总数应仍为 2');
  assert.equal(inFlight.counts.remaining, 1, '在途期间应剩 1 条可领（B）');
  // 输入：释放回执（没开始就换单）
  const released = await w.agent.run(['test', 'release', receipt.runId, '--reason', '示例：换会话重做', '--json']);
  assert.equal(released.code, 0, `释放回执应成功：${f_text(released)}`);
  assert.equal(w.run(receipt.runId).phase, 'interrupted', '被释放的运行应记为已释放');
  assert.equal(fs.existsSync(w.lockPath(f_A)), false, '释放后 A 的认领锁应清除');
  const after = await w.agent.json(['test', 'check']);
  // 预期 3：A、B 都回到可领
  assert.equal(after.counts.remaining, 2, `释放后 A、B 都应可领：${JSON.stringify(after)}`);
  // 输入：再次指定领取 A
  const again = await w.agent.run(['test', 'next', f_A, '--by', 'qa-2', '--json']);
  // 预期 4：重试成功、运行编号独立
  assert.equal(again.code, 0, `释放后应能再次指定领取同一条目：${f_text(again)}`);
  const retry = JSON.parse(again.out);
  assert.equal(retry.itemId, f_A, '重试应领到 A');
  assert.notEqual(retry.runId, receipt.runId, '重试应产生新的运行编号');
  assert.equal(w.runIds().length, 2, '重试后应有两条运行记录（一条已释放、一条在途）');
});

/**
 * 场景：SPEC-05 重复操作——同一条目已在途时再次指定领取它。
 * 输入：【命令】atb test next B --by qa-1 --json → atb test next B --by qa-2 --json。
 * 预期 1：第二次失败退出，输出含 B 的编号与不可领原因；预期 2：不重复创建运行记录、在途运行记录不变；
 * 预期 3：不自动改领更早的 A。
 * 单号：REQ-20261204-004。
 */
test('SPEC-05 SC-12 在途条目重复指定领取不重复创建', async function test_spec05_sc12_在途条目重复指定领取不重复创建(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  // 输入：首次指定领取 B
  const first = await w.agent.json(['test', 'next', f_B, '--by', 'qa-1']);
  const runBefore = fs.readFileSync(w.runPath(first.runId), 'utf8');
  // 输入：换会话重复指定领取 B
  const repeat = await w.agent.run(['test', 'next', f_B, '--by', 'qa-2', '--json']);
  // 预期 1：明确报错（编号 + 原因）
  assert.notEqual(repeat.code, 0, `在途条目被重复指定领取应失败退出：${f_text(repeat)}`);
  assert.ok(f_text(repeat).includes(f_B), `报错应写明条目编号 ${f_B}：${f_text(repeat).slice(0, 400)}`);
  assert.match(f_text(repeat), /锁|持有|占用|在途/, `报错应写明不可领原因：${f_text(repeat).slice(0, 400)}`);
  // 预期 2：不重复创建
  assert.deepEqual(w.runIds(), [first.runId], '重复指定领取不应创建第二条运行记录');
  assert.equal(fs.readFileSync(w.runPath(first.runId), 'utf8'), runBefore, '在途运行记录不应被改写');
  // 预期 3：不自动改领
  assert.equal(fs.existsSync(w.lockPath(f_A)), false, '更早的 A 不应被改领');
});

/**
 * 场景：SPEC-05 并发竞态——两个会话同时指定领取同一条目。
 * 输入：【命令】两个会话并发执行 atb test next B --by qa-1 / --by qa-2。
 * 预期 1：恰好一个成功、另一个失败退出；预期 2：运行账本只有 B 的一条在途记录，认领锁只有一个持有者；
 * 预期 3：更早的 A 不被改领。
 * 单号：REQ-20261204-004。
 */
test('SPEC-05 SC-13 并发指定领取同一条目只成功一次', async function test_spec05_sc13_并发指定领取同一条目只成功一次(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  // 输入：两个会话并发指定领取 B
  const [left, right] = await Promise.all([
    w.agent.run(['test', 'next', f_B, '--by', 'qa-1', '--json']),
    w.agent.run(['test', 'next', f_B, '--by', 'qa-2', '--json']),
  ]);
  const codes = [left.code, right.code].sort();
  // 预期 1：一成一败
  assert.deepEqual(codes, [0, 1].sort(), `并发指定领取应恰好一个成功、一个失败：${f_text(left)}${f_text(right)}`);
  const failed = left.code === 0 ? right : left;
  assert.ok(f_text(failed).includes(f_B), `失败一方应写明条目编号 ${f_B}：${f_text(failed).slice(0, 400)}`);
  // 预期 2：只有一条运行记录
  assert.equal(w.runIds().length, 1, `并发指定领取只应创建一条运行记录：${w.runIds()}`);
  const only = w.run(w.runIds()[0]);
  assert.equal(only.itemId, f_B, '唯一的运行记录应指向 B');
  assert.equal(only.phase, 'reserved', '唯一运行应是在途');
  assert.match(fs.readFileSync(w.lockPath(f_B), 'utf8'), new RegExp(`test:${only.owner}`), '认领锁持有者应是成功的那一方');
  // 预期 3：A 不被改领
  assert.equal(fs.existsSync(w.lockPath(f_A)), false, '更早的 A 不应被改领');
});

/**
 * 场景：SPEC-04 / SPEC-05 失败回执后的指定轮——本轮自动结束，且同一条目本轮内不能再指定领取。
 * 输入：【命令】atb test next B --by qa-1 --json → atb test fail <RUN-ID> → atb test next B --by qa-2 --json →
 * atb test prompt B --json → atb test next --by qa-3 --json。
 * 预期 1：失败回执后本轮的指定标记清除、不再处于进行中；预期 2：再次指定领取 B 失败，输出含 B 与
 * 「本轮已交失败回执」原因，不建新运行记录；预期 3：指定提示词同一口径报错；预期 4：其他条目不受影响，
 * 自动模式照常领到 A。
 * 单号：REQ-20261204-004。
 */
test('SPEC-04 SC-14 失败回执后指定轮结束且同条目本轮不可再指定', async function test_spec04_sc14_失败回执后指定轮结束且同条目本轮不可再指定(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  // 输入：指定领取 B 后交失败回执
  const first = await w.agent.json(['test', 'next', f_B, '--by', 'qa-1']);
  const claimed = f_loop(w);
  assert.equal(claimed.specifiedItemId, f_B, '前置：指定领取后本轮应记下指定条目');
  const failed = await w.agent.run(['test', 'fail', first.runId, '--reason', '示例回执：无法补用例', '--json']);
  assert.equal(failed.code, 0, `失败回执应成功：${f_text(failed)}`);
  // 预期 1：指定轮自动结束
  const loop = f_loop(w);
  assert.ok(loop.finishedAt, `指定条目失败回执后本轮应自动结束：${JSON.stringify(loop)}`);
  assert.equal(loop.specifiedItemId, null, '指定轮结束后指定标记应清除');
  const check = await w.agent.json(['test', 'check']);
  assert.equal(check.current, null, '指定轮结束后不应再有在途运行');
  // 输入：再次指定领取 B
  const again = await w.agent.run(['test', 'next', f_B, '--by', 'qa-2', '--json']);
  // 预期 2：明确报错，不建新运行记录
  assert.notEqual(again.code, 0, `本轮已交失败回执的条目再指定领取应失败退出：${f_text(again)}`);
  assert.ok(f_text(again).includes(f_B), `报错应写明条目编号 ${f_B}：${f_text(again).slice(0, 400)}`);
  assert.match(f_text(again), /失败回执/, `报错应写明原因（本轮已交失败回执）：${f_text(again).slice(0, 400)}`);
  assert.deepEqual(w.runIds(), [first.runId], '不应为 B 创建新运行记录');
  // 输入：指定提示词
  const prompt = await w.agent.run(['test', 'prompt', f_B, '--json']);
  // 预期 3：同一口径报错
  assert.notEqual(prompt.code, 0, `为已交失败回执的条目生成指定提示词应失败退出：${f_text(prompt)}`);
  assert.ok(f_text(prompt).includes(f_B), `prompt 报错应写明条目编号 ${f_B}`);
  // 输入：自动模式领取
  const auto = await w.agent.json(['test', 'next', '--by', 'qa-3']);
  // 预期 4：A 照常可领
  assert.equal(auto.itemId, f_A, '指定轮结束后自动模式应照常领到 A');
});

// 私有：给一条已领取的条目补一条新用例（用例代码与用例说明写进 QA 的工作根），返回用例名。
function f_addCase(w, root, itemId, file, methodName, caseName) {
  const sample = i_qaSample(w, { itemId, file, methodName, caseName });
  i_qaWrite(root, sample.path, sample.source);
  fs.appendFileSync(w.casesPath(itemId, root), i_qaCaseSection({ number: '1.2', title: caseName, file, methodName, expect: '帮助命令的退出码与登记一致。' }));
  return sample;
}

/**
 * 场景：SPEC-04 / SPEC-05 完成回执后的指定轮——本轮自动结束，同一条目本次上报不能再指定领取。
 * 输入：【命令】atb test next B --by qa-1 --json → 在工作区补一条新用例 → atb test done <RUN-ID> →
 * atb test next B --by qa-2 --json → atb test next --by qa-3 --json。
 * 预期 1：完成回执成功，运行记为完成、合回成功；预期 2：指定标记清除、本轮结束；预期 3：再指定领取 B
 * 失败，输出含 B 与「本次上报已做过 AI 测试」原因，不建新运行记录；预期 4：A 仍是待测试，自动模式可领。
 * 单号：REQ-20261204-004。
 */
test('SPEC-04 SC-15 完成回执后指定轮结束且本次上报不可再指定', async function test_spec04_sc15_完成回执后指定轮结束且本次上报不可再指定(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  // 输入：指定领取 B 并补一条新用例
  const first = await w.agent.json(['test', 'next', f_B, '--by', 'qa-1']);
  const root = first.worktree?.path ?? w.root;
  const file = `${i_qaDir}/added-${String(f_B).toLowerCase()}-qa-branch.test.mjs`;
  f_addCase(w, root, f_B, file, 'testAddedCaseBranch', `新增用例：${f_B} 帮助命令退出码为 0`);
  const done = await w.agent.run(['test', 'done', first.runId, '--summary', '补了一条路径分支用例', '--json']);
  // 预期 1：完成回执成功
  assert.equal(done.code, 0, `指定领取的运行交完成回执应成功：${f_text(done)}`);
  const run = w.run(first.runId);
  assert.equal(run.phase, 'done', '运行应记为完成');
  assert.equal(run.merge?.status, 'committed', `新用例应随收尾合回来源分支：${JSON.stringify(run.merge)}`);
  // 预期 2：指定轮自动结束
  const loop = f_loop(w);
  assert.ok(loop.finishedAt, `指定条目完成回执后本轮应自动结束：${JSON.stringify(loop)}`);
  assert.equal(loop.specifiedItemId, null, '指定轮结束后指定标记应清除');
  // 输入：再次指定领取 B
  const again = await w.agent.run(['test', 'next', f_B, '--by', 'qa-2', '--json']);
  // 预期 3：明确报错（编号 + 原因），不建新运行记录
  assert.notEqual(again.code, 0, `本次上报已做过 AI 测试的条目再指定领取应失败退出：${f_text(again)}`);
  assert.ok(f_text(again).includes(f_B), `报错应写明条目编号 ${f_B}：${f_text(again).slice(0, 400)}`);
  assert.match(f_text(again), /已做过 AI 测试/, `报错应写明原因（本次上报已做过 AI 测试）：${f_text(again).slice(0, 400)}`);
  assert.equal(w.runIds().length, 1, `不应为 B 创建新运行记录：${w.runIds()}`);
  // 输入：自动模式领取
  const auto = await w.agent.json(['test', 'next', '--by', 'qa-3']);
  // 预期 4：A 仍是待测试
  assert.equal(auto.itemId, f_A, '指定轮结束后自动模式应照常领到 A');
});

/**
 * 场景：SPEC-05 非法编号——指定领取 / 指定提示词的位置参数不是合法条目编号。
 * 输入：【文件】A 已上报。【命令】atb test next ../../etc --by qa-1 --json、atb test next req-20261204-77x --json、
 * atb test prompt BUG-20261332-01X --json。
 * 预期 1：三种形式都失败退出，输出写明传入的编号与「非法 / 不存在」原因；预期 2：不建运行记录、A 无锁
 *（不自动改领）。
 * 单号：REQ-20261204-004。
 */
test('SPEC-05 SC-16 非法条目编号指定领取明确报错', async function test_spec05_sc16_非法条目编号指定领取明确报错(t) {
  const w = f_world(t, { items: [i_qaItem(1)] });
  // 输入：三种非法编号
  const inputs = [
    ['next', '../../etc', '--by', 'qa-1', '--json'],
    ['next', 'req-20261204-77x', '--by', 'qa-1', '--json'],
    ['prompt', 'BUG-20261332-01X', '--json'],
  ];
  for (const args of inputs) {
    const result = await w.agent.run(['test', ...args]);
    const text = f_text(result);
    // 预期 1：明确报错并写明传入的编号
    assert.notEqual(result.code, 0, `非法编号 ${args[1]} 应失败退出：${text}`);
    assert.ok(text.includes(args[1]), `报错应写明传入的编号 ${args[1]}：${text.slice(0, 400)}`);
    assert.match(text, /非法|不存在/, `报错应写明原因（编号非法或条目不存在）：${text.slice(0, 400)}`);
  }
  // 预期 2：不留副作用、不自动改领
  assert.deepEqual(w.runIds(), [], '非法编号不应创建运行记录');
  assert.equal(fs.existsSync(w.lockPath(f_A)), false, 'A 不应被改领');
});

/**
 * 场景：SPEC-05 工作区登记失效——指定条目的工作区登记还在、目录已不存在。
 * 输入：【文件】A、B 已上报；runtime/workspaces 里留着 B 指向不存在目录的登记。【命令】
 * atb test next B --by qa-1 --json → atb test next --by qa-2 --json。
 * 预期 1：指定 B 失败退出，输出含 B 与工作区失效原因；预期 2：不建运行记录、不留认领锁；
 * 预期 3：自动模式按现有规则跳过 B、领到 A。
 * 单号：REQ-20261204-004。
 */
test('SPEC-05 SC-17 工作区登记失效的条目指定领取明确报错', async function test_spec05_sc17_工作区登记失效的条目指定领取明确报错(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  // 输入：B 的工作区登记指向已不存在的目录
  i_qaWrite(w.root, `agent-team-board/runtime/workspaces/${f_B}.json`, JSON.stringify({ itemId: f_B, path: `${w.root}-worktrees/${f_B}-removed`, branch: `atb/${f_B}`, createdAt: '2026-12-04T00:00:00.000Z' }));
  // 输入：指定领取 B
  const result = await w.agent.run(['test', 'next', f_B, '--by', 'qa-1', '--json']);
  // 预期 1：明确报错（编号 + 工作区原因）
  assert.notEqual(result.code, 0, `工作区登记失效的条目指定领取应失败退出：${f_text(result)}`);
  assert.ok(f_text(result).includes(f_B), `报错应写明条目编号 ${f_B}：${f_text(result).slice(0, 400)}`);
  assert.match(f_text(result), /工作区/, `报错应写明原因（工作区登记失效）：${f_text(result).slice(0, 400)}`);
  // 预期 2：不留副作用
  assert.deepEqual(w.runIds(), [], '不应创建运行记录');
  assert.equal(fs.existsSync(w.lockPath(f_B)), false, '指定领取失败后不应留下 B 的认领锁');
  // 输入：自动模式领取
  const auto = await w.agent.json(['test', 'next', '--by', 'qa-2']);
  // 预期 3：B 被跳过、领到 A
  assert.equal(auto.itemId, f_A, '自动模式应跳过工作区失效的 B、领到 A');
});

/**
 * 场景：SPEC-01 非 Git 项目与 Bug 条目的指定领取（边界值）。
 * 输入：【文件】非 Git 项目；A 已上报；另有一条已上报的 Bug 条目。【命令】atb test next <BUG> --by qa-1 --json。
 * 预期 1：领到指定的 Bug 条目，回执不带工作区（非 Git 项目没有工作区）、条目目录落在项目根；
 * 预期 2：运行记录类型为 bug；预期 3：A 不被牵连。
 * 单号：REQ-20261204-004。
 */
test('SPEC-01 SC-18 非Git项目指定领取Bug条目', async function test_spec01_sc18_非Git项目指定领取Bug条目(t) {
  const w = f_world(t, { items: [i_qaItem(1)], git: false });
  // 输入：种一条已上报的 Bug 条目（文档与状态文件）
  const bugId = 'BUG-20261204-770';
  const rel = `agent-team-board/data/bugs/${bugId}`;
  i_qaWrite(w.root, `${rel}/README.md`, `# ${bugId} 示例缺陷\n`);
  i_qaWrite(w.root, `${rel}/test-cases.md`, `# 测试用例 — ${bugId}\n\n## 用例统计\n\n暂无。\n`);
  fs.writeFileSync(w.statusPath(bugId), JSON.stringify({
    id: bugId, type: 'bug', title: '示例缺陷', status: 'in-progress', parent: null, owner: null,
    createdAt: '2026-12-04T01:05:00.000Z', updatedAt: '2026-12-04T01:05:00.000Z',
    agentCompletedAt: '2026-12-04T01:05:00.000Z', lastReport: null, history: [],
  }));
  // 输入：指定领取 Bug 条目
  const result = await w.agent.run(['test', 'next', bugId, '--by', 'qa-1', '--json']);
  // 预期 1：领到指定的 Bug 条目，非 Git 没有工作区
  assert.equal(result.code, 0, `非 Git 项目指定领取 Bug 条目应成功：${f_text(result)}`);
  const receipt = JSON.parse(result.out);
  assert.equal(receipt.itemId, bugId, '应领到指定的 Bug 条目');
  assert.equal(receipt.type, 'bug', '回执类型应为 bug');
  assert.equal(receipt.worktree, undefined, '非 Git 项目的领取回执不应带工作区');
  assert.equal(receipt.itemDir, `${w.root}/${rel}`, '条目目录应落在项目根的看板数据区');
  // 预期 2：运行记录类型
  const run = w.run(receipt.runId);
  assert.equal(run.type, 'bug', '运行记录类型应为 bug');
  assert.equal(run.itemId, bugId, '运行记录应指向指定的 Bug 条目');
  // 预期 3：A 不被牵连
  assert.equal(fs.existsSync(w.lockPath(f_A)), false, 'A 不应被领取');
  assert.equal(fs.existsSync(w.lockPath(bugId)), true, '指定领取应为 Bug 条目取认领锁');
});

/**
 * 场景：SPEC-06 定时测试运行中指定领取暂缓时结构化输出同样写明条目编号。
 * 输入：【文件】A、B 已上报；定时测试账本里有一条运行中的运行。【命令】atb test next B --by qa-1 --json、
 * atb test next B --by qa-1（纯文本）。
 * 预期 1：--json 输出可解析为对象，提示写明「定时测试运行中」与 B 的编号，且不返回领取回执字段；
 * 预期 2：纯文本输出同样写明两者；预期 3：两次暂缓都不建运行记录、不取认领锁。
 * 单号：REQ-20261204-004。
 */
test('SPEC-06 SC-19 定时测试运行中指定领取的结构化与纯文本提示都写明编号', async function test_spec06_sc19_定时测试运行中指定领取的结构化与纯文本提示都写明编号(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  // 输入：定时测试运行中
  fs.mkdirSync(`${w.board}/runtime/cron`, { recursive: true });
  fs.writeFileSync(`${w.board}/runtime/cron/runs.json`, JSON.stringify({
    version: 1,
    runs: [{ id: 'cr-qa-2', taskName: '每天自动化测试', status: 'running', startedAt: '2026-12-04T02:00:00.000Z', finishedAt: null }],
  }));
  // 输入：结构化输出
  const json = await w.agent.run(['test', 'next', f_B, '--by', 'qa-1', '--json']);
  // 预期 1：可解析、带编号、不是领取回执
  assert.notEqual(json.code, 0, '定时测试运行中指定领取应非 0 退出');
  const payload = JSON.parse(json.out);
  assert.equal(typeof payload.notice, 'string', '--json 输出应是带 notice 的对象');
  assert.match(payload.notice, /定时测试运行中/, '提示应说明定时测试运行中');
  assert.ok(payload.notice.includes(f_B), `提示应写明被暂缓的条目编号 ${f_B}：${payload.notice}`);
  assert.equal(payload.runId, undefined, '暂缓时不应返回领取回执');
  // 输入：纯文本输出
  const plain = await w.agent.run(['test', 'next', f_B, '--by', 'qa-1']);
  // 预期 2：纯文本同样写明两者
  assert.notEqual(plain.code, 0, '纯文本形式同样应非 0 退出');
  assert.match(plain.out, /定时测试运行中/, '纯文本提示应说明定时测试运行中');
  assert.ok(plain.out.includes(f_B), `纯文本提示应写明条目编号 ${f_B}：${plain.out.slice(0, 400)}`);
  // 预期 3：不留副作用
  assert.deepEqual(w.runIds(), [], '暂缓不应创建运行记录');
  assert.equal(fs.existsSync(w.lockPath(f_B)), false, '暂缓不应产生条目认领锁');
});
