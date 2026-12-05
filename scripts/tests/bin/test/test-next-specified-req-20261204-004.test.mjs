// REQ-20261204-004 AI 测试支持指定条目——CLI 指定领取、指定提示词与不可领明确报错的命令行黑盒用例。
// atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的 bin 声明），Git 走内存 Git（支持 worktree），
// 项目数据只落 lite 内存卷。断言只看命令行输出与磁盘上的账本 / 状态文件，不读产品源码、不替换业务函数。
// 共享装配见 scripts/tests/lib/qa-loop-world.mjs。当前实现不带指定条目能力：`atb test next <条目ID>`
// 的位置参数被忽略、等价于自动领取（最旧优先），本文件的用例按规格预期跑红，作为开发输入。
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

// 私有：三条示例待测试条目的编号（上报时间 A 早于 B 早于 C）。
const f_A = i_qaItem(1).id;
const f_B = i_qaItem(2).id;
const f_C = i_qaItem(3).id;

/**
 * 场景：SPEC-01 指定领取——`atb test next <条目ID>` 只领取指定的待测试条目。
 * 输入：【文件】A、B 两条已上报条目（A 上报更早）。【命令】atb test next B --by qa-1 --json。
 * 预期 1：领到 B（不是最旧的 A），回执带运行编号、条目目录、工作区与 QA 指引；预期 2：运行记录在途且指向 B；
 * 预期 3：队列更早的 A 未被牵连（无认领锁、状态与上报标记不变），运行账本只有 B 的一条记录；
 * 预期 4：工作区目录真实存在，回执带合回目标分支 dev。
 * 单号：REQ-20261204-004。
 */
test('SPEC-01 SC-01 指定领取只领到该条目', async function test_spec01_sc01_指定领取只领到该条目(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  // 输入：指定领取 B（A 上报更早，自动模式会先领 A）
  const next = await w.agent.run(['test', 'next', f_B, '--by', 'qa-1', '--json']);
  // 预期 1：领到指定条目 B 而不是最旧的 A
  assert.equal(next.code, 0, `指定可领条目应领取成功：${next.out} ${next.err}`);
  const receipt = JSON.parse(next.out);
  assert.equal(receipt.itemId, f_B, `应领到指定的条目 ${f_B} 而不是队列最旧的 ${f_A}：${next.out.slice(0, 400)}`);
  assert.equal(typeof receipt.runId, 'string', '回执应带运行编号');
  assert.equal(typeof receipt.itemDir, 'string', '回执应带条目目录');
  assert.equal(receipt.title, i_qaItem(2).title, '回执应带指定条目的标题');
  assert.equal(typeof receipt.qaInstructions, 'string', '回执应带 QA 指引');
  // 预期 2：运行记录在途、指向 B
  const run = w.run(receipt.runId);
  assert.equal(run.phase, 'reserved', '运行记录应为在途');
  assert.equal(run.itemId, f_B, '运行记录应指向指定的条目 B');
  // 预期 3：A 未被牵连
  assert.equal(fs.existsSync(w.lockPath(f_A)), false, '队列更早的 A 不应被领取（无认领锁）');
  const stA = w.status(f_A);
  assert.equal(stA.status, 'in-progress', 'A 的状态不应被改写');
  assert.equal(stA.agentCompletedAt, i_qaItem(1).reportedAt, 'A 的上报标记不应被改写');
  assert.deepEqual(w.runIds(), [receipt.runId], '只应产生 B 的一条运行记录');
  // 预期 4：工作区与合回目标
  assert.equal(typeof receipt.worktree?.path, 'string', 'Git 项目的领取回执应带工作区路径');
  assert.equal(fs.existsSync(receipt.worktree.path), true, '回执里的工作区目录应真实存在');
  assert.equal(receipt.targetBranch, 'dev', '回执应带回合回目标分支（认领时的来源分支）');
});

/**
 * 场景：SPEC-02 指定提示词——`atb test prompt <条目ID>` 生成的调度提示词带条目编号与指定领取指令。
 * 输入：【文件】A、B 两条已上报条目。【命令】atb test prompt B --json、atb test prompt --json。
 * 预期 1：指定提示词包含 B 的编号与带编号的领取命令；预期 2：指定提示词说明「本轮只领取并测试该条目、
 * 该条收尾后结束本轮」；预期 3：不带条目编号时仍是通用提示词（不绑定任何条目编号）。
 * 单号：REQ-20261204-004。
 */
test('SPEC-02 SC-02 指定提示词带条目编号与指定指令', async function test_spec02_sc02_指定提示词带条目编号与指定指令(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  // 输入：指定 B 生成提示词
  const specified = await w.agent.run(['test', 'prompt', f_B, '--json']);
  assert.equal(specified.code, 0, `指定提示词应生成成功：${specified.out} ${specified.err}`);
  const { prompt } = JSON.parse(specified.out);
  // 预期 1：带条目编号与领取命令
  assert.ok(prompt.includes(f_B), `指定条目的调度提示词应包含条目编号 ${f_B}：${prompt.slice(0, 400)}`);
  assert.match(prompt, new RegExp(`test next\\s+${f_B}`), '提示词应带指定条目的领取命令（test next <条目ID>）');
  // 预期 2：说明只领取该条目、收尾后结束本轮
  assert.match(prompt, /只领取|仅领取|只测试|指定条目/, '提示词应说明本轮只领取并测试该指定条目');
  assert.match(prompt, /收尾后结束|处理结束|结束后停止|收尾（?:之后|后）结束/, '提示词应说明该条收尾后本轮结束');
  // 预期 3：通用提示词不绑定条目编号（护栏：未指定行为不变）
  const generic = await w.agent.run(['test', 'prompt', '--json']);
  assert.equal(generic.code, 0, `通用提示词应生成成功：${generic.out} ${generic.err}`);
  const genericPrompt = JSON.parse(generic.out).prompt;
  assert.ok(!genericPrompt.includes(f_B), '通用提示词不应绑定某个条目编号');
  assert.equal(typeof genericPrompt, 'string', '通用提示词应为文本');
});

/**
 * 场景：SPEC-05 指定条目不在待测试队列或不存在时明确报错（不自动改领）。
 * 输入：【文件】A 已上报；C 开发中未上报。【命令】atb test next C --by qa-1 --json、
 * atb test next REQ-20261204-999 --by qa-1 --json、atb test prompt C --json、atb test next --by qa-2 --json。
 * 预期 1：指定 C（未上报）领取失败——退出码非 0，输出含 C 的编号与不可领原因；预期 2：不创建运行记录、
 * A 无认领锁；预期 3：指定不存在的编号同样失败并写明编号；预期 4：prompt 指定 C 同样明确报错；
 * 预期 5：之后的自动模式领取照常领到最旧的 A（队列不受影响）。
 * 单号：REQ-20261204-004。
 */
test('SPEC-05 SC-03 不在待测试队列或不存在时明确报错', async function test_spec05_sc03_不在待测试队列或不存在时明确报错(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(3, { agentCompletedAt: null, lastReport: null })] });
  // 输入：指定领取未上报的 C
  const result = await w.agent.run(['test', 'next', f_C, '--by', 'qa-1', '--json']);
  // 预期 1：明确报错（编号 + 原因），不悄悄改领
  assert.notEqual(result.code, 0, `指定不在待测试队列的条目应失败退出：${result.out}`);
  const output = `${result.out}\n${result.err}`;
  assert.ok(output.includes(f_C), `报错应写明条目编号 ${f_C}：${output.slice(0, 400)}`);
  assert.match(output, /待测试|未上报|不在队列|不在待测试/, '报错应写明不可领原因（不在待测试队列）');
  // 预期 2：不创建运行记录、A 未被改领
  assert.deepEqual(w.runIds(), [], '不应创建运行记录');
  assert.equal(fs.existsSync(w.lockPath(f_A)), false, '更早的 A 不应被改领领取');
  // 输入：指定不存在的编号
  const missing = 'REQ-20261204-999';
  const missingResult = await w.agent.run(['test', 'next', missing, '--by', 'qa-1', '--json']);
  // 预期 3：同样明确报错
  assert.notEqual(missingResult.code, 0, `指定不存在的条目编号应失败退出：${missingResult.out}`);
  assert.ok(`${missingResult.out}\n${missingResult.err}`.includes(missing), `报错应写明不存在的编号 ${missing}`);
  // 输入：prompt 指定 C
  const promptResult = await w.agent.run(['test', 'prompt', f_C, '--json']);
  // 预期 4：prompt 按同一报错口径明确报错
  assert.notEqual(promptResult.code, 0, `为不在队列的条目生成指定提示词应失败退出：${promptResult.out}`);
  assert.ok(`${promptResult.out}\n${promptResult.err}`.includes(f_C), `prompt 报错应写明条目编号 ${f_C}`);
  // 输入：自动模式领取
  const auto = await w.agent.json(['test', 'next', '--by', 'qa-2']);
  // 预期 5：自动模式不受影响，照常领到最旧的 A
  assert.equal(auto.itemId, f_A, '自动模式应照常领到最旧的 A，队列不受指定报错影响');
});

/**
 * 场景：SPEC-05 指定挂着「待人工确认提交」的条目时明确报错。
 * 输入：【文件】A 挂着等待人工确认的提交记录，B 正常待测试。【命令】atb test next A --by qa-1 --json、
 * atb test next --by qa-2 --json。
 * 预期 1：指定 A 失败——退出码非 0，输出含 A 的编号与待人工原因；预期 2：不创建运行记录；
 * 预期 3：自动模式照常领到 B（挂着待人工确认提交的条目只是指定不了，队列规则不变）。
 * 单号：REQ-20261204-004。
 */
test('SPEC-05 SC-04 挂起待人工的条目明确报错', async function test_spec05_sc04_挂起待人工的条目明确报错(t) {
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
  // 输入：指定领取挂起待人工的 A
  const result = await w.agent.run(['test', 'next', f_A, '--by', 'qa-1', '--json']);
  // 预期 1：明确报错（编号 + 待人工原因）
  assert.notEqual(result.code, 0, `指定挂着待人工确认提交的条目应失败退出：${result.out}`);
  const output = `${result.out}\n${result.err}`;
  assert.ok(output.includes(f_A), `报错应写明条目编号 ${f_A}：${output.slice(0, 400)}`);
  assert.match(output, /待人工|挂起|待确认/, '报错应写明不可领原因（挂起待人工）');
  // 预期 2：不创建运行记录
  assert.deepEqual(w.runIds(), [], '不应创建运行记录');
  // 输入：自动模式领取
  const auto = await w.agent.json(['test', 'next', '--by', 'qa-2']);
  // 预期 3：自动模式照常领到 B
  assert.equal(auto.itemId, f_B, '自动模式应照常领到 B（挂起条目按现有队列规则跳过）');
});

/**
 * 场景：SPEC-05 指定条目的认领锁被其他会话持有时明确报错。
 * 输入：【文件】A、B 已上报；B 的认领锁被「manual:human」 fresh 持有。【命令】atb test next B --by qa-1 --json。
 * 预期 1：指定 B 失败——退出码非 0，输出含 B 的编号与锁被持有原因；预期 2：不创建运行记录；
 * 预期 3：队列更早的 A 不被改领。
 * 单号：REQ-20261204-004。
 */
test('SPEC-05 SC-05 认领锁被持有的条目明确报错', async function test_spec05_sc05_认领锁被持有的条目明确报错(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  // 输入：B 的认领锁被其他会话持有（新写入、未过期）
  fs.mkdirSync(`${w.board}/runtime/.locks`, { recursive: true });
  fs.writeFileSync(w.lockPath(f_B), JSON.stringify({ owner: 'manual:human', at: new Date().toISOString() }));
  // 输入：指定领取 B
  const result = await w.agent.run(['test', 'next', f_B, '--by', 'qa-1', '--json']);
  // 预期 1：明确报错（编号 + 锁被持有原因）
  assert.notEqual(result.code, 0, `指定认领锁被持有的条目应失败退出：${result.out}`);
  const output = `${result.out}\n${result.err}`;
  assert.ok(output.includes(f_B), `报错应写明条目编号 ${f_B}：${output.slice(0, 400)}`);
  assert.match(output, /锁|持有|占用/, '报错应写明不可领原因（认领锁被持有）');
  // 预期 2：不创建运行记录
  assert.deepEqual(w.runIds(), [], '不应创建运行记录');
  // 预期 3：A 不被改领
  assert.equal(fs.existsSync(w.lockPath(f_A)), false, '更早的 A 不应被改领领取');
});

/**
 * 场景：SPEC-05 已有在途 AI 测试运行时指定领取——未满员（在途数 < 10）时放行，指定领取与自动领取并存。
 * 输入：【命令】自动领取 A（在途）→ atb test next B --by qa-2 --json。
 * 预期 1：指定 B 成功（退出码 0），回执指向 B、运行编号独立；预期 2：运行账本 A、B 两条在途记录并存，
 * A 不受影响。
 * 单号：REQ-20261204-004（原口径「在途即拒」已被 REQ-20261204-007 SPEC-03 取代为未满员放行、满员拒绝；
 * 方法名沿用原登记，保持原条目用例引用可解析）。
 */
test('SPEC-05 SC-06 在途未满员时指定领取放行', async function test_spec05_sc06_在途运行中指定领取明确报错(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  // 输入：自动领取 A（在途未收尾）
  const first = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  assert.equal(first.itemId, f_A, '前置：自动模式领到 A');
  // 输入：A 在途时指定领取 B
  const result = await w.agent.run(['test', 'next', f_B, '--by', 'qa-2', '--json']);
  // 预期 1：未满员时放行（当前实现在途即拒、非 0 退出——按 REQ-20261204-007 SPEC-03 跑红）
  assert.equal(result.code, 0, `在途未满员时指定领取应成功：${result.out} ${result.err}`);
  const receipt = JSON.parse(result.out);
  assert.equal(receipt.itemId, f_B, `指定领取应领到 ${f_B}：${result.out.slice(0, 400)}`);
  assert.notEqual(receipt.runId, first.runId, '指定领取应产生独立运行编号');
  // 预期 2：A、B 两条在途记录并存，A 不受影响
  assert.equal(w.runIds().length, 2, 'A、B 应各有一条在途运行记录');
  assert.equal(w.run(first.runId).phase, 'reserved', 'A 的在途运行不受影响');
});

/**
 * 场景：SPEC-05 本轮被人工终止后指定领取明确报错。
 * 输入：【命令】自动领取 A → atb test abort → atb test next B --by qa-1 --json。
 * 预期 1：指定 B 失败——退出码非 0（不是自动模式 stop aborted 的退出码 0），输出含 B 的编号与已终止原因；
 * 预期 2：不为 B 创建运行记录，在途 A 的运行记录与认领锁保持不变。
 * 单号：REQ-20261204-004。
 */
test('SPEC-05 SC-07 本轮已终止后指定领取明确报错', async function test_spec05_sc07_本轮已终止后指定领取明确报错(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  // 输入：领到 A 后人工终止本轮
  const first = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  const runBefore = fs.readFileSync(w.runPath(first.runId), 'utf8');
  const lockBefore = fs.readFileSync(w.lockPath(f_A), 'utf8');
  await w.agent.call(['test', 'abort']);
  // 输入：终止后指定领取 B
  const result = await w.agent.run(['test', 'next', f_B, '--by', 'qa-1', '--json']);
  // 预期 1：明确报错（编号 + 已终止原因），不是退出码 0 的调度态
  assert.notEqual(result.code, 0, `本轮已终止后指定领取应失败退出：${result.out}`);
  const output = `${result.out}\n${result.err}`;
  assert.ok(output.includes(f_B), `报错应写明条目编号 ${f_B}：${output.slice(0, 400)}`);
  assert.match(output, /终止/, '报错应写明不可领原因（本轮已被人工终止）');
  // 预期 2：不为 B 创建运行记录，在途 A 不受影响
  assert.deepEqual(w.runIds(), [first.runId], '不应为 B 创建运行记录');
  assert.equal(fs.readFileSync(w.runPath(first.runId), 'utf8'), runBefore, '在途 A 的运行记录不应被改写');
  assert.equal(fs.readFileSync(w.lockPath(f_A), 'utf8'), lockBefore, '在途 A 的认领锁不应被改写');
});

/**
 * 场景：SPEC-06 定时测试运行中指定领取立即暂缓且写明条目编号。
 * 输入：【文件】A、B 已上报；定时测试账本里有一条运行中的运行。【命令】atb test next B --by qa-1 --json。
 * 预期 1：退出码非 0，提示含「定时测试运行中」与 B 的编号；预期 2：不产生条目认领锁、不创建运行记录、
 * 条目状态不变。
 * 单号：REQ-20261204-004。
 */
test('SPEC-06 SC-08 定时测试运行中指定领取暂缓并写明编号', async function test_spec06_sc08_定时测试运行中指定领取暂缓并写明编号(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  // 输入：定时测试运行中
  fs.mkdirSync(`${w.board}/runtime/cron`, { recursive: true });
  fs.writeFileSync(`${w.board}/runtime/cron/runs.json`, JSON.stringify({
    version: 1,
    runs: [{ id: 'cr-qa-1', taskName: '每天自动化测试', status: 'running', startedAt: '2026-12-04T02:00:00.000Z', finishedAt: null }],
  }));
  // 输入：指定领取 B
  const result = await w.agent.run(['test', 'next', f_B, '--by', 'qa-1', '--json']);
  // 预期 1：退出码非 0，提示含「定时测试运行中」与条目编号
  assert.notEqual(result.code, 0, `定时测试运行中指定领取应立即暂缓并返回非 0 退出码：${result.out}`);
  const output = `${result.out}\n${result.err}`;
  assert.match(output, /定时测试运行中/, '提示应说明定时测试运行中');
  assert.ok(output.includes(f_B), `提示应写明被暂缓的条目编号 ${f_B}：${output.slice(0, 400)}`);
  // 预期 2：不产生锁、不建运行记录、条目状态不变
  assert.equal(fs.existsSync(w.lockPath(f_B)), false, '领取暂缓时不应产生条目认领锁');
  assert.deepEqual(w.runIds(), [], '领取暂缓时不应创建运行记录');
  assert.equal(w.status(f_B).status, 'in-progress', '领取暂缓时不应改动条目状态');
});
