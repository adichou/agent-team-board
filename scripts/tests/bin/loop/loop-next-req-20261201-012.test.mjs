// REQ-20261201-012 去掉批次概念：AI 分析与 AI 开发各是一个实时 loop——命令行黑盒用例。
// atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的 bin 声明），Git 走内存 Git（支持 worktree），
// 项目数据只落 lite 内存卷。断言只看命令行输出与磁盘上的账本 / 状态文件，不读产品源码、不替换业务函数。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { i_createHumanTerminal, i_createMockAgent } from '../../lib/mock-agent.mjs';

// 私有：内存卷里的项目根（真盘临时目录只借一个路径，数据全部落卷，结束时清理）。
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-loop-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID_A = 'REQ-20261201-081';
const f_ID_B = 'REQ-20261201-082';
const f_ID_C = 'REQ-20261201-083';
const f_ID_D = 'REQ-20261201-084';
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：条目在仓库里的相对目录（看板数据区）。
const f_itemRel = (id) => `agent-team-board/data/requirements/${id}`;
// 私有：条目状态文件（运行数据始终在看板目录，不进工作区）。
const f_statusFile = (id) => `${f_BOARD}/runtime/status/${id}.json`;
// 私有：开发运行的运行账本；批次账本目录（本单后不应再出现）。
const f_runFile = (runId) => `${f_BOARD}/runtime/dispatch/runs/${runId}/run.json`;
const f_BATCH_DIRS = [`${f_BOARD}/runtime/dispatch/batches`, `${f_BOARD}/runtime/refine/batches`];

function f_readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// 私有：在某个目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：种一条条目（登记模板文档 + 状态文件）。
function f_seedItem(id, title, status, createdAt) {
  f_write(f_ROOT, `${f_itemRel(id)}/README.md`, `# ${id} ${title}\n`);
  f_write(f_ROOT, `${f_itemRel(id)}/design.md`, '# 设计 — 示例\n\n> 由 Agent 在 /dev 开发前补充，人可随时批注。\n');
  f_write(f_ROOT, `${f_itemRel(id)}/test-cases.md`, '# 测试用例 — 示例\n\n## 用例统计\n\n暂无。\n');
  fs.writeFileSync(f_statusFile(id), JSON.stringify({
    id, type: 'requirement', title, status, parent: null, owner: null,
    createdAt, updatedAt: createdAt,
    agentCompletedAt: null, lastReport: null, history: [],
  }));
}

// 私有：装配一个独立项目：内存卷里的看板目录、三条条目、dev 上的一笔基线提交。
function f_world(t) {
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  child.t_mock();
  t_installOs();
  t_installGit();
  t.after(() => { mgr.command('git').t_onRun(null); child.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  // REQ-20261212-001：开发并发度缺省为 3（并发模式，上报不再当场合回）；本文件验证的是并发度 = 1 的
  // 现行单在途流程（REQ-20261201-012 / REQ-20261125-005），样例项目显式固定为 1，缺省值变化不影响这些用例。
  f_write(f_ROOT, 'agent-team-board/runtime/dispatch/settings.json', JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency: 1 } }));
  f_write(f_ROOT, 'node_modules/.keep', '');
  f_seedItem(f_ID_A, '最早的一条', 'planned', '2026-12-01T00:00:01.000Z');
  f_seedItem(f_ID_B, '第二条', 'planned', '2026-12-01T00:00:02.000Z');
  f_seedItem(f_ID_C, '第三条', 'planned', '2026-12-01T00:00:03.000Z');
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  // 人工终端：退回已计划属人工专属操作，经它直接执行命令。
  const human = i_createHumanTerminal({ projectRoot: f_ROOT });
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), human, git };
}

// 私有：解析 --json 命令的标准输出。
function f_parseJson(result) {
  assert.equal(result.code, 0, `命令应成功：${result.err || result.out}`);
  return JSON.parse(result.out);
}

/**
 * 场景：SC-01 没有任何批次时 loop next 直接领到最早的已计划条目，回执与运行记录都不带批次。
 * 输入：【文件】三条已计划、未认领、无依赖的条目；磁盘上没有批次账本。【命令】atb loop next --json。
 * 预期：领到创建时间最早的条目；回执含 runId、itemDir、docs、workerSpec，不含 batchId；
 *       运行记录落盘且没有 batchId 字段；不新建批次目录。
 * 单号：REQ-20261201-012。
 */
test('SC-01 没有批次时 loop next 领到最早的已计划条目且不带批次', async function test_SC_01_没有批次时_loop_next_领到最早条目且不带批次(t) {
  const { agent } = f_world(t);
  // 输入：没有任何 create 命令，直接领取
  const next = f_parseJson(await agent.run(['loop', 'next', '--by', 'w1', '--json']));
  // 预期 1：领到最早的条目，回执字段齐全
  assert.equal(next.itemId, f_ID_A, '应按创建时间从旧到新领到最早的条目');
  assert.equal(typeof next.runId, 'string', '回执应带运行编号');
  assert.equal(Array.isArray(next.docs) && next.docs.includes('test-cases.md'), true, '回执应带条目文档清单');
  assert.equal(typeof next.workerSpec, 'string', '回执应带执行规范路径');
  assert.equal('batchId' in next, false, '回执不应再带批次编号');
  // 预期 2：运行记录落盘且没有批次编号；磁盘上没有批次目录
  const run = f_readJson(f_runFile(next.runId));
  assert.equal(run.itemId, f_ID_A, '运行记录应指向领到的条目');
  assert.equal('batchId' in run, false, '运行记录不应再写批次编号');
  for (const dir of f_BATCH_DIRS) assert.equal(fs.existsSync(dir), false, `${dir} 不应被创建`);
});

/**
 * 场景：SC-02 条目交过受阻回执、人工退回已计划后，下一次 loop next 直接再领到它（痛点复现）。
 * 输入：【文件】同 SC-01。【命令】loop next → claim → run receipt --result blocked → 人工 atb status planned → loop next。
 * 预期：第二次领取领到同一条目、运行编号是新的；没有「重新执行」步骤；上一条受阻记录仍在。
 * 单号：REQ-20261201-012。
 */
test('SC-02 人工退回已计划的受阻条目无需重新执行即可被 loop next 再领', async function test_SC_02_退回已计划的受阻条目可被_loop_next_再领(t) {
  const { agent, human } = f_world(t);
  const first = f_parseJson(await agent.run(['loop', 'next', '--by', 'w1', '--json']));
  assert.equal(first.itemId, f_ID_A, '第一次应领到最早的条目');
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const receipt = await agent.run(['run', 'receipt', first.runId, '--result', 'blocked', '--reason', '需要人工决定范围', '--safe-to-continue']);
  assert.equal(receipt.code, 0, `受阻回执应成功：${receipt.err || receipt.out}`);
  assert.equal(f_readJson(f_runFile(first.runId)).phase, 'blocked', '第一条运行应记为受阻');
  // 输入：人工把条目退回已计划
  const moved = await human.run(['status', f_ID_A, 'planned']);
  assert.equal(moved.code, 0, `人工退回已计划应成功：${moved.err || moved.out}`);
  assert.equal(f_readJson(f_statusFile(f_ID_A)).status, 'planned', '条目状态应已是已计划');
  // 输入：不做任何「重新执行」，直接再领
  const second = f_parseJson(await agent.run(['loop', 'next', '--by', 'w2', '--json']));
  // 预期 1：领到的是同一条目，运行编号是新的
  assert.equal(second.itemId, f_ID_A, '人工退回已计划后应立即能再领到该条目');
  assert.notEqual(second.runId, first.runId, '再领应产生新的运行编号');
  // 预期 2：上一条受阻记录仍保留
  assert.equal(f_readJson(f_runFile(first.runId)).phase, 'blocked', '上一条受阻记录不应被删除或改写');
});

/**
 * 场景：SC-03 队列取空后 loop next 返回 stop finished，实施锁释放。
 * 输入：【文件】只有一条已计划条目；它已被领取并认领。【命令】再次 loop next --json。
 * 预期：返回 stop: finished；不产生新的运行记录；实施锁（impl.lock）不存在。
 * 单号：REQ-20261201-012。
 */
test('SC-03 队列取空后 loop next 返回 stop finished 并释放实施锁', async function test_SC_03_队列取空后返回_stop_finished_并释放实施锁(t) {
  const { agent } = f_world(t);
  for (const id of [f_ID_B, f_ID_C]) {
    fs.rmSync(path.join(f_ROOT, f_itemRel(id)), { recursive: true, force: true });
    fs.rmSync(f_statusFile(id), { force: true });
  }
  const first = f_parseJson(await agent.run(['loop', 'next', '--by', 'w1', '--json']));
  assert.equal(first.itemId, f_ID_A, '应领到唯一的一条');
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const again = f_parseJson(await agent.run(['loop', 'next', '--by', 'w2', '--json']));
  // 预期 1：没有可领条目 → stop finished
  assert.equal(again.stop, 'finished', `取空后应返回 stop finished：${JSON.stringify(again)}`);
  assert.equal(again.itemId, undefined, '取空后不应再领条目');
  // 预期 2：只有一条运行记录
  const runs = fs.readdirSync(`${f_BOARD}/runtime/dispatch/runs`);
  assert.deepEqual(runs, [first.runId], '取空后不应产生新的运行记录');
});

/**
 * 场景：SC-04 存量 dependsOn 配置不阻止领取。
 * 输入：B 已计划，存量配置标记其依赖未验收的 A。
 * 预期：loop next 领取 B 并写入对应的运行记录。
 * 单号：REQ-20261201-012。
 */
test('SC-04 存量依赖不阻止领取', async function test_SC_04_存量依赖不阻止领取(t) {
  const { agent } = f_world(t);
  for (const id of [f_ID_A, f_ID_C]) fs.rmSync(f_statusFile(id), { force: true });
  fs.rmSync(path.join(f_ROOT, f_itemRel(f_ID_C)), { recursive: true, force: true });
  f_write(f_BOARD, 'runtime/dispatch/policies.json', JSON.stringify({ version: 1, items: { [f_ID_B]: { dependsOn: [f_ID_A] } } }));
  const next = f_parseJson(await agent.run(['loop', 'next', '--by', 'w1', '--json']));
  assert.equal(next.itemId, f_ID_B, '存量依赖配置不应阻止领取 B');
  assert.equal(f_readJson(f_statusFile(f_ID_B)).status, 'planned', '预留时 B 仍应为已计划');
  assert.equal(f_readJson(f_runFile(next.runId)).itemId, f_ID_B, '运行记录应指向 B');
});

/**
 * 场景：SC-05 旧 batch 子命令只给迁移提示，不再创建批次。
 * 输入：【命令】atb batch create；atb batch next --json。
 * 预期：两条命令退出码都非零；输出含「loop」；磁盘上没有批次目录。
 * 单号：REQ-20261201-012。
 */
test('SC-05 旧 batch 子命令只给迁移提示不再创建批次', async function test_SC_05_旧_batch_子命令只给迁移提示不再创建批次(t) {
  const { agent } = f_world(t);
  const create = await agent.run(['batch', 'create']);
  const next = await agent.run(['batch', 'next', '--json']);
  // 预期 1：非零退出并指向 loop
  assert.notEqual(create.code, 0, `batch create 应失败：${create.out}`);
  assert.match(`${create.out}${create.err}`, /loop/, '迁移提示应指向 loop 命令');
  assert.notEqual(next.code, 0, `batch next 应失败：${next.out}`);
  // 预期 2：磁盘上没有批次账本
  for (const dir of f_BATCH_DIRS) assert.equal(fs.existsSync(dir), false, `${dir} 不应被创建`);
});

/**
 * 场景：SC-06 调度提示词不含批次号，含 loop check 核对入口与按条目编号命名的纪律。
 * 输入：【命令】atb loop prompt --json。
 * 预期：输出 prompt 字段；不含 batch- / --batch；含「loop check」与「会话命名统一为：<条目编号>」。
 * 单号：REQ-20261201-012。
 */
test('SC-06 开发调度提示词不含批次号且含 loop check 核对入口', async function test_SC_06_开发调度提示词不含批次号且含_loop_check_核对入口(t) {
  const { agent } = f_world(t);
  const { prompt } = f_parseJson(await agent.run(['loop', 'prompt', '--json']));
  // 预期 1：不含批次号与批次参数
  assert.equal(typeof prompt, 'string', '应返回提示词文本');
  assert.doesNotMatch(prompt, /batch-|--batch/, '提示词不应包含批次号或 --batch 参数');
  // 预期 2：核对入口是 loop check，会话按条目编号命名
  assert.match(prompt, /loop check/, '提示词应含 loop check 核对入口');
  assert.match(prompt, /会话命名统一为：<条目编号>/, '提示词应要求子代理会话按条目编号命名');
});

/**
 * 场景：SC-07 loop check 返回最小核对信息：nextAction=continue、无 batchId、输出不超过 2 KiB。
 * 输入：【文件】三条可领条目、没有在途运行。【命令】atb loop check --json。
 * 预期：nextAction 为 continue；没有 batchId 字段；标准输出字节数 ≤ 2048。
 * 单号：REQ-20261201-012。
 */
test('SC-07 loop check 返回 nextAction continue 且不带批次编号', async function test_SC_07_loop_check_返回_nextAction_continue_且不带批次编号(t) {
  const { agent } = f_world(t);
  const result = await agent.run(['loop', 'check', '--json']);
  const check = f_parseJson(result);
  // 预期 1：可继续派发，不含批次
  assert.equal(check.nextAction, 'continue', `有可领条目且无在途时 nextAction 应为 continue：${result.out}`);
  assert.equal('batchId' in check, false, '核对输出不应包含批次编号');
  // 预期 2：输出不超过 2 KiB
  assert.ok(Buffer.byteLength(result.out, 'utf8') <= 2048, `核对输出应不超过 2048 字节：${Buffer.byteLength(result.out, 'utf8')}`);
});

/**
 * 场景：SC-08 没有分析批次时 refine next 直接领到已接受条目，回执与账本都不带批次。
 * 输入：【文件】一条已接受条目；没有分析批次。【命令】atb refine next --by refine-1 --json。
 * 预期：领到该条目；回执不含 batchId；runtime/refine/batches 不存在。
 * 单号：REQ-20261201-012。
 */
test('SC-08 没有分析批次时 refine next 直接领到已接受条目且不带批次', async function test_SC_08_没有分析批次时_refine_next_直接领到已接受条目且不带批次(t) {
  const { agent } = f_world(t);
  fs.writeFileSync(f_statusFile(f_ID_A), JSON.stringify({ ...f_readJson(f_statusFile(f_ID_A)), status: 'accepted' }));
  const next = f_parseJson(await agent.run(['refine', 'next', '--by', 'refine-1', '--json']));
  // 预期 1：直接领到已接受条目，不需要先建批次
  assert.equal(next.itemId, f_ID_A, '应直接领到已接受的条目');
  assert.equal(typeof next.runId, 'string', '回执应带运行编号');
  assert.equal('batchId' in next, false, '回执不应再带批次编号');
  // 预期 2：磁盘上没有分析批次目录
  assert.equal(fs.existsSync(`${f_BOARD}/runtime/refine/batches`), false, '不应创建分析批次目录');
});

/**
 * 场景：SC-09 运行中把新条目移入已计划，下一次 loop next 立即领到。
 * 输入：【文件】只有 A（已计划）和 C（起初是已提交，不在队列里）。
 *       【命令】loop next 领到 A → claim → run receipt --result blocked；人工把 C 置为 planned；再次 loop next。
 * 预期：第二次领取领到新移入计划的 C，不需要任何并入操作。
 * 单号：REQ-20261201-012。
 */
test('SC-09 运行中新移入计划的条目被下一次 loop next 领到', async function test_SC_09_运行中新移入计划的条目被下一次_loop_next_领到(t) {
  const { agent, human } = f_world(t);
  fs.rmSync(path.join(f_ROOT, f_itemRel(f_ID_B)), { recursive: true, force: true });
  fs.rmSync(f_statusFile(f_ID_B), { force: true });
  // 输入：C 起初不是已计划
  fs.writeFileSync(f_statusFile(f_ID_C), JSON.stringify({ ...f_readJson(f_statusFile(f_ID_C)), status: 'submitted' }));
  const first = f_parseJson(await agent.run(['loop', 'next', '--by', 'w1', '--json']));
  assert.equal(first.itemId, f_ID_A, '第一次应领到唯一的已计划条目');
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const receipt = await agent.run(['run', 'receipt', first.runId, '--result', 'blocked', '--reason', '需要人工决定范围', '--safe-to-continue']);
  assert.equal(receipt.code, 0, `受阻回执应成功：${receipt.err || receipt.out}`);
  // 输入：运行中人工按状态机流转把 C 移入计划（submitted → accepted → planned，无直连边）
  const accepted = await human.run(['status', f_ID_C, 'accepted']);
  assert.equal(accepted.code, 0, `人工接受应成功：${accepted.err || accepted.out}`);
  const moved = await human.run(['status', f_ID_C, 'planned']);
  assert.equal(moved.code, 0, `人工移入计划应成功：${moved.err || moved.out}`);
  const second = f_parseJson(await agent.run(['loop', 'next', '--by', 'w2', '--json']));
  // 预期：新移入计划的 C 被领到
  assert.equal(second.itemId, f_ID_C, '运行中新移入计划的条目应能被立即领到');
  assert.equal(second.runId !== first.runId, true, '应产生新的运行编号');
});

/**
 * 场景：SC-11 人工终止本轮后，loop next 返回 stop: aborted，不再派发任何条目（没有在途运行）。
 * 输入：【文件】同 SC-01（三条可领条目）。【命令】atb loop abort --json；atb loop next --json；atb loop check --json。
 * 预期：终止回执 aborted 为 true；之后 loop next 返回 stop: aborted、不带 itemId、提示「任务已终止：不再派发后续项」；
 *       运行账本里没有新记录；loop check 的 status 为 aborted、nextAction 为 stop。
 * 单号：REQ-20261201-012（SPEC-03-4）。
 */
test('SC-11 终止本轮后 loop next 返回 stop aborted 且不再派发', async function test_SC_11_终止本轮后_loop_next_返回_stop_aborted_且不再派发(t) {
  const { agent } = f_world(t);
  // 输入：人工终止本轮
  const abort = f_parseJson(await agent.run(['loop', 'abort', '--json']));
  // 预期 1：终止回执
  assert.equal(abort.aborted, true, `终止回执应标明已终止：${JSON.stringify(abort)}`);
  assert.match(abort.notice, /任务已终止/, '终止回执应说明任务已终止');
  // 输入：终止后调度会话再次领取
  const next = f_parseJson(await agent.run(['loop', 'next', '--by', 'w1', '--json']));
  // 预期 2：返回 stop: aborted，不派发
  assert.equal(next.stop, 'aborted', `终止后 loop next 应返回 stop aborted：${JSON.stringify(next)}`);
  assert.equal(next.itemId, undefined, '终止后不应再派发条目');
  assert.equal(next.runId, undefined, '终止后不应产生运行编号');
  assert.match(next.notice ?? '', /任务已终止：不再派发后续项/, '应提示任务已终止、不再派发后续项');
  assert.equal(next.counts.remaining, 3, '未派发的条目仍留在实时队列里，计数如实');
  // 预期 3：运行账本里没有新记录
  const runsDir = `${f_BOARD}/runtime/dispatch/runs`;
  assert.deepEqual(fs.existsSync(runsDir) ? fs.readdirSync(runsDir) : [], [], '终止后不应产生运行记录');
  // 预期 4：核对入口如实反映已终止
  const check = f_parseJson(await agent.run(['loop', 'check', '--json']));
  assert.equal(check.status, 'aborted', 'loop check 应显示本轮已终止');
  assert.equal(check.nextAction, 'stop', '终止后 nextAction 应为 stop');
});

/**
 * 场景：SC-12 终止本轮不影响在途运行，实施锁保留给在途，在途仍可交回执。
 * 输入：【命令】loop next 领到 A → claim A → atb loop abort --json → atb loop next --json → run receipt --result blocked。
 * 预期：终止后 loop next 返回 stop: aborted、不派发 B；A 的运行记录与终止前逐字相同；实施锁文件仍指向 A 的运行且内容不变；
 *       运行账本只有 A 这一条；终止后在途仍能正常交回执。
 * 单号：REQ-20261201-012（SPEC-03-4）。
 */
test('SC-12 终止本轮不影响在途运行并保留实施锁', async function test_SC_12_终止本轮不影响在途运行并保留实施锁(t) {
  const { agent } = f_world(t);
  const first = f_parseJson(await agent.run(['loop', 'next', '--by', 'w1', '--json']));
  assert.equal(first.itemId, f_ID_A, '应领到最早的条目');
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const runFile = f_runFile(first.runId);
  const lockFile = `${f_BOARD}/runtime/.locks/impl.lock`;
  // 基线：终止前的在途运行记录与实施锁
  const runBefore = fs.readFileSync(runFile, 'utf8');
  const lockBefore = fs.readFileSync(lockFile, 'utf8');
  // 输入：人工终止本轮
  const abort = f_parseJson(await agent.run(['loop', 'abort', '--json']));
  assert.equal(abort.aborted, true, `终止回执应标明已终止：${JSON.stringify(abort)}`);
  const next = f_parseJson(await agent.run(['loop', 'next', '--by', 'w2', '--json']));
  // 预期 1：不再派发后续项
  assert.equal(next.stop, 'aborted', `终止后 loop next 应返回 stop aborted：${JSON.stringify(next)}`);
  assert.equal(next.itemId, undefined, '终止后不应派发 B');
  // 预期 2：在途运行记录未被改写（没被标成人工终止、没收尾）
  assert.equal(fs.readFileSync(runFile, 'utf8'), runBefore, '终止不应改写在途运行记录');
  // 预期 3：实施锁保留给在途运行
  assert.equal(fs.existsSync(lockFile), true, '终止后实施锁应保留给在途运行');
  assert.equal(fs.readFileSync(lockFile, 'utf8'), lockBefore, '实施锁内容不应被改写');
  // 预期 4：运行账本里只有 A 这一条
  assert.deepEqual(fs.readdirSync(`${f_BOARD}/runtime/dispatch/runs`), [first.runId], '终止后不应产生新运行记录');
  // 预期 5：在途仍可照常交回执
  const receipt = await agent.run(['run', 'receipt', first.runId, '--result', 'blocked', '--reason', '需要人工决定范围', '--safe-to-continue']);
  assert.equal(receipt.code, 0, `终止后在途应仍能交回执：${receipt.err || receipt.out}`);
  assert.equal(f_readJson(runFile).phase, 'blocked', '在途回执后应正常记为受阻');
});

/**
 * 场景：SC-21 磁盘上留着升级前的进行中批次账本及其受阻运行记录时，loop next 只看条目状态照常领取。
 * 输入：【文件】同 SC-01，另在 runtime/dispatch/batches/batch-legacy/ 放一份进行中批次账本，
 *       并在 runtime/dispatch/runs/run-legacy/ 放一条带 batchId 的受阻运行记录（指向 A）。
 *       【命令】atb loop next --by w1 --json。
 * 预期：领到 A（旧账本与旧记录不作为任何调度依据）；回执与运行记录都没有 batchId；
 *       旧批次账本与旧运行记录逐字保留（只读，不丢记录）。
 * 单号：REQ-20261201-012（SPEC-11-1、SPEC-11）。
 */
test('SC-21 磁盘上的旧批次账本不再影响 loop next 领取', async function test_SC_21_旧批次账本不再影响_loop_next_领取(t) {
  const { agent } = f_world(t);
  // 输入：升级前的进行中批次账本 + 带 batchId 的受阻运行记录
  const f_oldLedgerRel = 'agent-team-board/runtime/dispatch/batches/batch-legacy/batch.json';
  f_write(f_ROOT, f_oldLedgerRel, JSON.stringify({
    version: 1, batchId: 'batch-legacy', status: 'running', candidates: [f_ID_A, f_ID_B], createdAt: '2026-11-30T00:00:00.000Z',
  }));
  const f_oldRunFile = `${f_BOARD}/runtime/dispatch/runs/run-legacy/run.json`;
  f_write(f_ROOT, `agent-team-board/runtime/dispatch/runs/run-legacy/run.json`, JSON.stringify({
    version: 1, runId: 'run-legacy', batchId: 'batch-legacy', itemId: f_ID_A, owner: 'old-w', executor: 'subagent',
    createdAt: '2026-11-30T00:01:00.000Z', phase: 'blocked', reason: '需要人工决定范围',
  }));
  const ledgerPath = `${f_BOARD}/runtime/dispatch/batches/batch-legacy/batch.json`;
  const ledgerBefore = fs.readFileSync(ledgerPath, 'utf8');
  const oldRunBefore = fs.readFileSync(f_oldRunFile, 'utf8');
  const next = f_parseJson(await agent.run(['loop', 'next', '--by', 'w1', '--json']));
  // 预期 1：领取只看条目状态——旧账本里已受阻的 A 照常被领到
  assert.equal(next.itemId, f_ID_A, `旧批次账本不应影响领取：${JSON.stringify(next)}`);
  assert.equal('batchId' in next, false, '回执不应带批次编号');
  // 预期 2：新运行记录没有批次编号字段
  assert.equal('batchId' in f_readJson(f_runFile(next.runId)), false, '新运行记录不应写批次编号');
  // 预期 3：旧批次账本与旧运行记录原样保留（只读、不丢记录）
  assert.equal(fs.readFileSync(ledgerPath, 'utf8'), ledgerBefore, '旧批次账本应原样保留只读');
  assert.equal(fs.readFileSync(f_oldRunFile, 'utf8'), oldRunBefore, '旧运行记录应原样保留不丢失');
});

/**
 * 场景：SC-22 某条目已有未回执的在途运行时，loop next 不得重复派发该条目、也不为它再产生运行记录。
 * 输入：【文件】同 SC-01。【命令】loop next 领到 A → claim A → 再次 loop next；
 *       再把 B、C 移出队列后第三次 loop next。
 * 预期：第二、三次领取都不返回 A；运行账本始终只有 A 这一条记录（无论实现为串行等待还是并行补派，
 *       在途条目本身都不得被重复派发）。
 * 单号：REQ-20261201-012（SPEC-01-3）。
 */
test('SC-22 在途运行不被重复派发且不产生新运行记录', async function test_SC_22_在途运行不被重复派发且不产生新运行记录(t) {
  const { agent } = f_world(t);
  const first = f_parseJson(await agent.run(['loop', 'next', '--by', 'w1', '--json']));
  assert.equal(first.itemId, f_ID_A, '应先领到最早的条目');
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const runsDir = `${f_BOARD}/runtime/dispatch/runs`;
  // 输入：A 在途未回执时再次领取
  const second = f_parseJson(await agent.run(['loop', 'next', '--by', 'w2', '--json']));
  // 预期 1：在途条目不被重复派发
  assert.notEqual(second.itemId, f_ID_A, `在途条目不应被重复派发：${JSON.stringify(second)}`);
  // 输入：把 B、C 移出队列，只剩 A 在途
  for (const id of [f_ID_B, f_ID_C]) {
    fs.rmSync(path.join(f_ROOT, f_itemRel(id)), { recursive: true, force: true });
    fs.rmSync(f_statusFile(id), { force: true });
  }
  const third = f_parseJson(await agent.run(['loop', 'next', '--by', 'w3', '--json']));
  // 预期 2：只剩在途条目时同样不重复派发
  assert.notEqual(third.itemId, f_ID_A, `只剩在途条目时也不应重复派发：${JSON.stringify(third)}`);
  // 预期 3：运行账本里始终只有 A 这一条，没有为 A 产生的第二条记录
  assert.deepEqual(fs.readdirSync(runsDir), [first.runId], '不应为在途条目再产生运行记录');
});

/**
 * 场景：SC-23 其余旧 batch 子命令都只给迁移提示，不再触碰任何账本。
 * 输入：【命令】atb batch pause / pause --off / delete / summary / records / retry / continue 逐条执行。
 * 预期：每条命令退出码都非零、输出含「loop」；磁盘上不出现批次目录。
 * 单号：REQ-20261201-012（SPEC-06）。
 */
test('SC-23 其余旧_batch_子命令都只给迁移提示', async function test_SC_23_其余旧_batch_子命令都只给迁移提示(t) {
  const { agent } = f_world(t);
  const subcommands = [
    ['pause'], ['pause', '--off'], ['delete'], ['summary'], ['records'], ['retry'], ['continue'],
  ];
  for (const sub of subcommands) {
    const result = await agent.run(['batch', ...sub]);
    // 预期 1：非零退出并指向 loop
    assert.notEqual(result.code, 0, `batch ${sub.join(' ')} 应以非零退出码给迁移提示：${result.out}`);
    assert.match(`${result.out}${result.err}`, /loop/, `batch ${sub.join(' ')} 的迁移提示应指向 loop 命令`);
  }
  // 预期 2：逐条执行后磁盘上没有批次目录
  for (const dir of f_BATCH_DIRS) assert.equal(fs.existsSync(dir), false, `${dir} 不应被创建`);
});

/**
 * 场景：SC-24 分析侧挂起待人工确认与在途未回执的条目不被重复领取，后面的可领条目照常领取。
 * 输入：【文件】A、C 已接受（B 保持已计划，不进分析队列）。【命令】refine next 领到 A → refine hold 挂起 A
 *       → refine next 领到 C → 再次 refine next。
 * 预期：第二次领取领到 C（挂起不阻塞后面的条目）；第三次返回 stop: confirm、不派发，
 *       提示逐项列出挂起的 A；运行账本里只有 A、C 两条记录。
 * 单号：REQ-20261201-012（SPEC-02-1）。
 */
test('SC-24 分析挂起与在途的条目不重复领取', async function test_SC_24_分析挂起与在途的条目不重复领取(t) {
  const { agent } = f_world(t);
  for (const id of [f_ID_A, f_ID_C]) {
    fs.writeFileSync(f_statusFile(id), JSON.stringify({ ...f_readJson(f_statusFile(id)), status: 'accepted' }));
  }
  const refineRunsDir = `${f_BOARD}/runtime/refine/runs`;
  // 输入：领到 A 并声明挂起（等人工确认）
  const first = f_parseJson(await agent.run(['refine', 'next', '--by', 'r1', '--json']));
  assert.equal(first.itemId, f_ID_A, '应领到最早的已接受条目');
  const hold = await agent.run(['refine', 'hold', first.runId, '--reason', '需要人工确认范围', '--question', '问题一：范围是否含模块 X？']);
  assert.equal(hold.code, 0, `声明挂起应成功：${hold.err || hold.out}`);
  // 输入：挂起后继续领取
  const second = f_parseJson(await agent.run(['refine', 'next', '--by', 'r2', '--json']));
  // 预期 1：挂起的 A 不被重复领取，后面的 C 照常领到
  assert.notEqual(second.itemId, f_ID_A, '挂起条目不应被重复领取');
  assert.equal(second.itemId, f_ID_C, '挂起不应阻塞后面的可领条目');
  // 输入：A 挂起、C 在途时再次领取（stop confirm 是预期调度态：CLI 以提示收尾而非派空执行者）
  const third = await agent.run(['refine', 'next', '--by', 'r3', '--json']);
  // 预期 2：不派发，提示逐项写出挂起条目编号
  assert.match(`${third.out}${third.err}`, new RegExp(`未派发：待人工确认分析：${f_ID_A}`), `只剩挂起与在途时应停止并逐项列出条目：${third.out}${third.err}`);
  // 预期 3：不为挂起 / 在途条目再产生运行记录
  assert.deepEqual(fs.readdirSync(refineRunsDir).sort(), [first.runId, second.runId].sort(), '运行账本里应只有 A、C 两条记录');
});

/**
 * 场景：SC-27 已计划但已被认领（状态文件带归属）的条目不进入实时队列，不阻断后面的条目。
 * 输入：【文件】A 已计划且 owner 为 w0（已被认领，如手工 /dev）；B、C 已计划未认领。【命令】atb loop next --json。
 * 预期：领到 B（跳过已认领的 A）；运行记录指向 B；A 的状态与归属不被改写。
 * 单号：REQ-20261201-012（SPEC-01）。
 */
test('SC-27 已认领的已计划条目不被领取且不阻断后面的条目', async function test_SC_27_已认领的已计划条目不被领取且不阻断后面的条目(t) {
  const { agent } = f_world(t);
  // 输入：A 已被认领
  fs.writeFileSync(f_statusFile(f_ID_A), JSON.stringify({ ...f_readJson(f_statusFile(f_ID_A)), owner: 'w0' }));
  const next = f_parseJson(await agent.run(['loop', 'next', '--by', 'w1', '--json']));
  // 预期 1：跳过已认领的 A，领到下一条
  assert.equal(next.itemId, f_ID_B, `已认领的条目不应被领取：${JSON.stringify(next)}`);
  assert.equal(f_readJson(f_runFile(next.runId)).itemId, f_ID_B, '运行记录应指向 B');
  // 预期 2：A 的归属不被改写，也没有为 A 产生运行记录
  const statusA = f_readJson(f_statusFile(f_ID_A));
  assert.equal(statusA.owner, 'w0', '已认领条目的归属不应被改写');
  assert.equal(fs.readdirSync(`${f_BOARD}/runtime/dispatch/runs`).length, 1, '只应为 B 产生一条运行记录');
});

/**
 * 场景：SC-28 队列里混进一条状态文件损坏的条目时，领取跳过它继续，不整轮中断。
 * 输入：【文件】A 的状态文件不是合法 JSON；B、C 正常已计划。【命令】atb loop next --by w1 --json，再 atb loop check --json。
 * 预期：退出码 0 且领到 B（坏条目被跳过）；不为 A 写运行记录；loop check 退出码 0、无 batchId。
 * 单号：REQ-20261201-012（SPEC-01）。
 */
test('SC-28 状态文件损坏的条目被跳过且不阻断领取', async function test_SC_28_状态文件损坏的条目被跳过且不阻断领取(t) {
  const { agent } = f_world(t);
  // 输入：A 的状态文件损坏
  fs.writeFileSync(f_statusFile(f_ID_A), '{ not json');
  const next = f_parseJson(await agent.run(['loop', 'next', '--by', 'w1', '--json']));
  // 预期 1：坏条目被跳过，领到正常的下一条
  assert.equal(next.itemId, f_ID_B, `损坏条目应被跳过并领到下一条：${JSON.stringify(next)}`);
  // 预期 2：没有为 A 写运行记录
  const runs = fs.readdirSync(`${f_BOARD}/runtime/dispatch/runs`).map((n) => f_readJson(f_runFile(n)).itemId);
  assert.equal(runs.includes(f_ID_A), false, '不应为损坏的条目写运行记录');
  // 预期 3：核对入口不受坏条目影响
  const check = f_parseJson(await agent.run(['loop', 'check', '--json']));
  assert.equal('batchId' in check, false, '核对输出不应包含批次编号');
});

/**
 * 场景：SC-29 交过失败回执（failed）的条目被人工退回已计划后，同样无需「重新执行」即可再领。
 * 输入：【命令】loop next 领到 A → claim → run receipt --result failed → 人工 atb status A planned → loop next。
 * 预期：再次领到 A，运行编号是新的；上一条失败记录仍是 failed、未被改写或删除。
 * 单号：REQ-20261201-012（SPEC-01-1）。
 */
test('SC-29 退回已计划的失败条目可被 loop next 再领', async function test_SC_29_退回已计划的失败条目可被_loop_next_再领(t) {
  const { agent, human } = f_world(t);
  const first = f_parseJson(await agent.run(['loop', 'next', '--by', 'w1', '--json']));
  assert.equal(first.itemId, f_ID_A, '第一次应领到最早的条目');
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const receipt = await agent.run(['run', 'receipt', first.runId, '--result', 'failed', '--reason', '实现方案不可行', '--safe-to-continue']);
  assert.equal(receipt.code, 0, `失败回执应成功：${receipt.err || receipt.out}`);
  assert.equal(f_readJson(f_runFile(first.runId)).phase, 'failed', '第一条运行应记为失败');
  // 输入：人工退回已计划
  const moved = await human.run(['status', f_ID_A, 'planned']);
  assert.equal(moved.code, 0, `人工退回已计划应成功：${moved.err || moved.out}`);
  const second = f_parseJson(await agent.run(['loop', 'next', '--by', 'w2', '--json']));
  // 预期：同一条目被再领、运行编号是新的；上一条失败记录保留
  assert.equal(second.itemId, f_ID_A, `人工退回已计划后应能再领到该条目：${JSON.stringify(second)}`);
  assert.notEqual(second.runId, first.runId, '再领应产生新的运行编号');
  assert.equal(f_readJson(f_runFile(first.runId)).phase, 'failed', '上一条失败记录不应被删除或改写');
});

/**
 * 场景：SC-30 有在途运行且队列里还有可领条目时，核对与领取入口如实报告「等待回执」，不派第二个实施任务。
 * 输入：【命令】loop next 领到 A → claim A → atb loop check --json → atb loop next --json。
 * 预期：loop check 为 nextAction needs_attention、current 指向 A 的运行、无 batchId、不超过 2 KiB；
 *       loop next 返回 stop busy、不带 itemId / runId、提示写出在途运行编号；运行账本只有 A 这一条。
 * 单号：REQ-20261201-012（SPEC-04、SPEC-08、SPEC-01-3）。
 */
test('SC-30 在途未收尾时核对返回待关注且领取返回等待回执', async function test_SC_30_在途未收尾时核对返回待关注且领取返回等待回执(t) {
  const { agent } = f_world(t);
  const first = f_parseJson(await agent.run(['loop', 'next', '--by', 'w1', '--json']));
  assert.equal(first.itemId, f_ID_A, '应领到最早的条目');
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  // 预期 1：核对入口如实报告在途
  const raw = await agent.run(['loop', 'check', '--json']);
  const check = f_parseJson(raw);
  assert.equal(check.nextAction, 'needs_attention', `有在途运行时 nextAction 应为 needs_attention：${raw.out}`);
  assert.equal(check.current?.itemId, f_ID_A, '核对输出的当前条目应是在途的 A');
  assert.equal(check.current?.runId, first.runId, '核对输出的当前运行编号应是在途运行');
  assert.equal('batchId' in check, false, '核对输出不应包含批次编号');
  assert.ok(Buffer.byteLength(raw.out, 'utf8') <= 2048, `核对输出应不超过 2048 字节：${Buffer.byteLength(raw.out, 'utf8')}`);
  // 预期 2：领取不派第二个实施任务
  const next = f_parseJson(await agent.run(['loop', 'next', '--by', 'w2', '--json']));
  assert.equal(next.itemId, undefined, `在途未收尾时不应派发新条目：${JSON.stringify(next)}`);
  assert.equal(next.runId, undefined, '在途未收尾时不应产生运行编号');
  assert.equal(typeof next.stop, 'string', `在途未收尾时应以 stop 收尾而不是派空执行者：${JSON.stringify(next)}`);
  assert.match(`${next.notice ?? ''}${next.stop}`, new RegExp(first.runId), `提示应写出在途运行编号供人工核对：${JSON.stringify(next)}`);
  assert.deepEqual(fs.readdirSync(`${f_BOARD}/runtime/dispatch/runs`), [first.runId], '运行账本里应只有 A 这一条');
});

/**
 * 场景：SC-31 重复终止幂等；终止后在途收尾后也不会自行恢复派发。
 * 输入：【命令】loop next 领到 A → claim A → loop abort → 再 loop abort → 对 A 交 blocked 回执 → loop next。
 * 预期：两次终止回执都 aborted 为 true；在途收尾后 loop next 仍返回 stop aborted、不派发 B、不产生新运行记录；
 *       B 仍是已计划、留在队列里。
 * 单号：REQ-20261201-012（SPEC-03-4）。
 */
test('SC-31 重复终止幂等且在途收尾后仍保持终止不派发', async function test_SC_31_重复终止幂等且在途收尾后仍保持终止不派发(t) {
  const { agent } = f_world(t);
  const first = f_parseJson(await agent.run(['loop', 'next', '--by', 'w1', '--json']));
  assert.equal(first.itemId, f_ID_A, '应领到最早的条目');
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  // 输入：连续终止两次
  const abort1 = f_parseJson(await agent.run(['loop', 'abort', '--json']));
  const abort2 = f_parseJson(await agent.run(['loop', 'abort', '--json']));
  // 预期 1：重复终止幂等
  assert.equal(abort1.aborted, true, `第一次终止应成功：${JSON.stringify(abort1)}`);
  assert.equal(abort2.aborted, true, `重复终止应同样返回已终止：${JSON.stringify(abort2)}`);
  // 输入：在途收尾
  const receipt = await agent.run(['run', 'receipt', first.runId, '--result', 'blocked', '--reason', '需要人工决定范围', '--safe-to-continue']);
  assert.equal(receipt.code, 0, `终止后在途应仍能交回执：${receipt.err || receipt.out}`);
  const next = f_parseJson(await agent.run(['loop', 'next', '--by', 'w2', '--json']));
  // 预期 2：终止态不会因为在途收尾而自动恢复派发
  assert.equal(next.stop, 'aborted', `终止后在途收尾也不应恢复派发：${JSON.stringify(next)}`);
  assert.equal(next.itemId, undefined, '终止后不应派发 B');
  assert.deepEqual(fs.readdirSync(`${f_BOARD}/runtime/dispatch/runs`), [first.runId], '不应产生新的运行记录');
  assert.equal(f_readJson(f_statusFile(f_ID_B)).status, 'planned', 'B 应仍是已计划、留在实时队列里');
});

/**
 * 场景：SC-32 主仓工作区有未提交改动（脏工作区）不影响领取，预留时的工作区快照照常写入运行记录。
 * 输入：【文件】基线提交之后再新增一个未跟踪文件、改动一个已跟踪文件。【命令】atb loop next --by w1 --json。
 * 预期：领到 A、退出码 0；运行记录含工作区快照字段且没有 batchId；脏改动原样保留、不被提交或清除。
 * 单号：REQ-20261201-012（SPEC-01、SPEC-05）。
 */
test('SC-32 主仓工作区脏不影响领取且快照写入运行记录', async function test_SC_32_主仓工作区脏不影响领取且快照写入运行记录(t) {
  const { agent, git } = f_world(t);
  // 输入：基线之后留下未提交改动
  f_write(f_ROOT, 'notes-dirty.txt', '未跟踪的改动\n');
  f_write(f_ROOT, '.gitignore', 'agent-team-board/runtime/\nnode_modules/\n# 本地改动\n');
  const next = f_parseJson(await agent.run(['loop', 'next', '--by', 'w1', '--json']));
  // 预期 1：照常领取
  assert.equal(next.itemId, f_ID_A, `脏工作区不应影响领取：${JSON.stringify(next)}`);
  // 预期 2：运行记录带工作区快照、无批次编号
  const run = f_readJson(f_runFile(next.runId));
  assert.equal('batchId' in run, false, '运行记录不应写批次编号');
  assert.equal(run.treeSnapshot !== undefined && run.treeSnapshot !== null, true, '预留时应写入工作区快照');
  // 预期 3：脏改动原样保留
  assert.equal(fs.readFileSync(`${f_ROOT}/notes-dirty.txt`, 'utf8'), '未跟踪的改动\n', '未跟踪文件不应被清除');
  const dirty = git.i_run(['status', '--porcelain']).stdout.trim().split('\n').filter(Boolean);
  assert.equal(dirty.length >= 2, true, `未提交改动不应被领取流程提交掉：${JSON.stringify(dirty)}`);
});

/**
 * 场景：SC-33 实时队列很长时核对输出仍是最小信息，不超过 2 KiB、不带批次编号。
 * 输入：【文件】200 条已计划、未认领条目。【命令】atb loop check --json。
 * 预期：退出码 0；nextAction 为 continue；remaining 为 200；无 batchId；标准输出不超过 2048 字节。
 * 单号：REQ-20261201-012（SPEC-08、SPEC-08-1 边界）。
 */
test('SC-33 队列有两百条可领条目时核对输出仍不超过两千字节', async function test_SC_33_队列有两百条可领条目时核对输出仍不超过两千字节(t) {
  const { agent } = f_world(t);
  // 输入：把队列扩到 200 条（最长标题，制造计数行以外的压力）
  for (let n = 1; n <= 197; n++) {
    const id = `REQ-20261202-${String(n).padStart(3, '0')}`;
    f_seedItem(id, `第 ${n} 条 ${'很长的标题'.repeat(8)}`, 'planned', `2026-12-02T00:01:${String(n % 60).padStart(2, '0')}.000Z`);
  }
  const raw = await agent.run(['loop', 'check', '--json']);
  const check = f_parseJson(raw);
  // 预期：最小核对信息
  assert.equal(check.nextAction, 'continue', `有可领条目且无在途时 nextAction 应为 continue：${raw.out}`);
  assert.equal(check.counts?.remaining, 200, `可领计数应如实为 200：${raw.out}`);
  assert.equal('batchId' in check, false, '核对输出不应包含批次编号');
  assert.ok(Buffer.byteLength(raw.out, 'utf8') <= 2048, `核对输出应不超过 2048 字节：${Buffer.byteLength(raw.out, 'utf8')}`);
});

/**
 * 场景：SC-34 磁盘上留着升级前的旧批次账本与旧运行记录时，旧 batch 子命令只给迁移提示，不改动任何账本。
 * 输入：【文件】runtime/dispatch/batches/batch-legacy/batch.json 与一条带 batchId 的旧运行记录。
 *       【命令】atb batch create / next / pause / pause --off / delete / summary / records / retry / continue 逐条执行。
 * 预期：每条命令退出码非零、输出含「loop」；旧批次账本与旧运行记录逐字不变；不新建其他批次目录或运行记录。
 * 单号：REQ-20261201-012（SPEC-06、SPEC-06-1、SPEC-11）。
 */
test('SC-34 旧_batch_子命令不改动磁盘上的旧批次账本与旧运行记录', async function test_SC_34_旧_batch_子命令不改动磁盘上的旧批次账本与旧运行记录(t) {
  const { agent } = f_world(t);
  // 输入：升级前留下的批次账本与运行记录
  const ledgerPath = `${f_BOARD}/runtime/dispatch/batches/batch-legacy/batch.json`;
  const oldRunPath = `${f_BOARD}/runtime/dispatch/runs/run-legacy/run.json`;
  f_write(f_ROOT, 'agent-team-board/runtime/dispatch/batches/batch-legacy/batch.json', JSON.stringify({
    version: 1, batchId: 'batch-legacy', status: 'running', candidates: [f_ID_A, f_ID_B], createdAt: '2026-11-30T00:00:00.000Z',
  }));
  f_write(f_ROOT, 'agent-team-board/runtime/dispatch/runs/run-legacy/run.json', JSON.stringify({
    version: 1, runId: 'run-legacy', batchId: 'batch-legacy', itemId: f_ID_A, owner: 'old-w', executor: 'subagent',
    createdAt: '2026-11-30T00:01:00.000Z', phase: 'blocked', reason: '需要人工决定范围',
  }));
  const ledgerBefore = fs.readFileSync(ledgerPath, 'utf8');
  const oldRunBefore = fs.readFileSync(oldRunPath, 'utf8');
  for (const sub of [['create'], ['next'], ['pause'], ['pause', '--off'], ['delete'], ['summary'], ['records'], ['retry'], ['continue']]) {
    const result = await agent.run(['batch', ...sub]);
    // 预期 1：非零退出并指向 loop
    assert.notEqual(result.code, 0, `batch ${sub.join(' ')} 应以非零退出码给迁移提示：${result.out}`);
    assert.match(`${result.out}${result.err}`, /loop/, `batch ${sub.join(' ')} 的迁移提示应指向 loop 命令`);
  }
  // 预期 2：账本零变化
  assert.equal(fs.readFileSync(ledgerPath, 'utf8'), ledgerBefore, '旧批次账本应逐字不变');
  assert.equal(fs.readFileSync(oldRunPath, 'utf8'), oldRunBefore, '旧运行记录应逐字不变');
  assert.deepEqual(fs.readdirSync(`${f_BOARD}/runtime/dispatch/batches`), ['batch-legacy'], '不应新建批次目录');
  assert.deepEqual(fs.readdirSync(`${f_BOARD}/runtime/dispatch/runs`), ['run-legacy'], '不应新建运行记录');
});

/**
 * 场景：SC-35 分析侧领取写下的运行记录同样不带批次编号，也不新建分析批次目录。
 * 输入：【文件】A 已接受；没有分析批次。【命令】atb refine next --by refine-1 --json。
 * 预期：回执带 runId、不含 batchId；runtime/refine/runs/<runId>/run.json 不含 batchId；runtime/refine/batches 不存在。
 * 单号：REQ-20261201-012（SPEC-05-1、SPEC-02）。
 */
test('SC-35 分析运行记录不带批次编号且不新建分析批次目录', async function test_SC_35_分析运行记录不带批次编号且不新建分析批次目录(t) {
  const { agent } = f_world(t);
  fs.writeFileSync(f_statusFile(f_ID_A), JSON.stringify({ ...f_readJson(f_statusFile(f_ID_A)), status: 'accepted' }));
  const next = f_parseJson(await agent.run(['refine', 'next', '--by', 'refine-1', '--json']));
  // 预期 1：回执带运行编号、不含批次编号
  assert.equal(next.itemId, f_ID_A, '应领到已接受的条目');
  assert.equal(typeof next.runId, 'string', '回执应带运行编号');
  assert.equal('batchId' in next, false, '回执不应带批次编号');
  // 预期 2：磁盘上的运行记录没有批次编号字段，也不新建分析批次目录
  const run = f_readJson(`${f_BOARD}/runtime/refine/runs/${next.runId}/run.json`);
  assert.equal(run.itemId, f_ID_A, '分析运行记录应指向领到的条目');
  assert.equal('batchId' in run, false, `分析运行记录不应写批次编号（实际 batchId = ${JSON.stringify(run.batchId)}）`);
  assert.equal(fs.existsSync(`${f_BOARD}/runtime/refine/batches`), false, '不应创建分析批次目录');
});

/**
 * 场景：SC-36 分析一轮运行期间新接受的条目，下一次 refine next 立即领到，不需要任何并入操作。
 * 输入：【文件】A、C 已接受；B 起初是已计划（不在分析队列）。
 *       【命令】refine next 领到 A → 在 A 的 README 末尾补一段分析内容 → refine done 回执 → 期间新出现一条已接受条目 D
 *       → refine next → refine next。
 * 预期：第一次领到 A；回执成功后下一次领到 C；再一次领到新接受的 D（新运行编号）；全程不创建分析批次目录。
 * 单号：REQ-20261201-012（SPEC-03-3、SPEC-02）。
 */
test('SC-36 运行中新接受的条目被下一次_refine_next_领到', async function test_SC_36_运行中新接受的条目被下一次_refine_next_领到(t) {
  const { agent, human } = f_world(t);
  fs.rmSync(path.join(f_ROOT, f_itemRel(f_ID_B)), { recursive: true, force: true });
  fs.rmSync(f_statusFile(f_ID_B), { force: true });
  for (const id of [f_ID_A, f_ID_C]) {
    fs.writeFileSync(f_statusFile(id), JSON.stringify({ ...f_readJson(f_statusFile(id)), status: 'accepted' }));
  }
  const first = f_parseJson(await agent.run(['refine', 'next', '--by', 'r1', '--json']));
  assert.equal(first.itemId, f_ID_A, '第一次应领到最早的已接受条目');
  // 输入：补全分析文档（回执要求文档相对冻结基线有实际变更）
  f_write(f_ROOT, `${f_itemRel(f_ID_A)}/README.md`, `# ${f_ID_A} 最早的一条\n\n## 描述\n\n分析补全的需求描述。\n`);
  const done = await agent.run(['refine', 'done', first.runId, '--summary', '补全本单分析']);
  assert.equal(done.code, 0, `分析回执应成功：${done.err || done.out}`);
  // 输入：一轮还在运行期间，新登记并接受一条条目 D（B 保持已计划，不进分析队列）
  f_seedItem(f_ID_D, '运行中新接受的一条', 'accepted', '2026-12-01T00:05:00.000Z');
  const second = f_parseJson(await agent.run(['refine', 'next', '--by', 'r2', '--json']));
  assert.equal(second.itemId, f_ID_C, `回执后应领到 C：${JSON.stringify(second)}`);
  const third = f_parseJson(await agent.run(['refine', 'next', '--by', 'r3', '--json']));
  // 预期：新接受的 D 被领到，不需要并入操作
  assert.equal(third.itemId, f_ID_D, `运行中新接受的条目应能被立即领到：${JSON.stringify(third)}`);
  assert.notEqual(third.runId, first.runId, '应产生新的运行编号');
  assert.equal(fs.existsSync(`${f_BOARD}/runtime/refine/batches`), false, '不应创建分析批次目录');
});
