// BUG-20261218-018 worktree-cleanup 命令行结果回报的黑盒用例：BUG-20261218-013 把收口锁改为异步后，
// 同步包装 i_retryWorktreeCleanup 的命令行调用处没有 await，命令拿到 Promise 当结果——恒打印成功、
// 退出码恒 0、action 抛错时以未处理拒绝崩溃、成功后的确认闭环不触发。本文件经模拟 Agent 驱动真实
// atb CLI（lite 虚拟 node 子进程），Git 走内存 Git，项目数据只落 lite 内存卷，断言只看命令行出口
//（stdout / stderr / 退出码）与看板运行数据的独立事实（工作区记录、确认挂起账本），不 Mock 业务步骤。
// 关联行为：拒绝（无清理记录）如实提示而非伪成功崩溃、失败如实回报并非 0 退出、成功后关闭待人工确认挂起。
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
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

// 私有：内存卷里的项目根（真盘临时目录只借一个路径，数据全部落卷，结束时清理）。
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-cleanup-cli-')));
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261008-001';
const f_CASE_REL = 'scripts/tests/bin/example.test.mjs';
const f_ITEM_REL = `agent-team-board/data/requirements/${f_ID}`;
const f_STATUS = `${f_BOARD}/runtime/status/${f_ID}.json`;
const f_WORKTREE_FILE = `${f_BOARD}/runtime/workspaces/${f_ID}.json`;
const f_CONFIRM_LEDGER = `${f_BOARD}/runtime/confirms/confirms.json`;
const f_CONFIRM_DOC = `${f_BOARD}/runtime/confirms/confirmations/${f_ID}.md`;
const f_FIX_JS = 'export const fix = 2;\n';
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：在某个目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

function f_readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// 私有：读条目详情里的工作区信息（atb show --json 的 worktree 字段）。
async function f_worktreeOf(agent, id) {
  return (await agent.json(['show', id])).worktree;
}

// 私有：执行一条命令并把「终端调用本身抛错」转成可断言的结果属性（正常情况不经过）。
async function f_runTerminal(agent, args) {
  try {
    const result = await agent.run(args);
    return { crashed: false, code: result.code, out: result.out, err: result.err };
  } catch (error) {
    return { crashed: true, message: String(error && error.message ? error.message : error) };
  }
}

// 私有：暂接进程级 unhandledRejection。缺陷现场漏 await 的孤儿 Promise 拒绝发生在测试进程同一
// 环境里，node:test 的内置侦听会把它直接判负当前用例，「不崩溃」就没法用断言表达；这里在用例
// 期间换成本用例自己的侦听收集拒绝，t.after 恢复原侦听。排空等待见 f_settle（lite-timer 让路轮次）。
function f_captureRejections(t) {
  const captured = [];
  const f_handler = (reason) => captured.push(String(reason && reason.message ? reason.message : reason));
  const f_previous = process.listeners('unhandledRejection');
  process.removeAllListeners('unhandledRejection');
  process.on('unhandledRejection', f_handler);
  t.after(() => {
    process.removeListener('unhandledRejection', f_handler);
    for (const listener of f_previous) process.on('unhandledRejection', listener);
  });
  return captured;
}

// 私有：等若干轮事件循环让路，让命令收尾后的孤儿拒绝有机会落到捕获列表（确定性等待，不睡固定时长）。
// 让路统一走 lite-timer 的定时器（REQ-20261217-009：原裸 setImmediate 是 BUG-20261218-018 合入带回
// 的回归，被插件 1.3.0 全局定时器规则拦截）；按 lite 门面装配纪律先 t_mock 冻结时钟并在用例收尾还原，
// 推进用 t_advanceMs(0)——tickAsync 口径下回调间会让真实事件循环沉滴，孤儿拒绝照常落定。
async function f_settle(t, turns = 8) {
  liteTimer.t_mock();
  t.after(() => { liteTimer.t_unmock(); });
  for (let round = 0; round < turns; round++) await liteTimer.t_advanceMs(0);
}

// 私有：装配一个独立项目：内存卷里的看板目录、一条已计划的条目、lint 脚本，以及 dev 上的一笔基线提交。
// 项目清单刻意用非 ATB 构建的名字（name: demo）：被测对象是清理命令的结果回报，不涉及构建同源校验。
function f_world(t) {
  fs.t_mock({ exclude: [fileURLToPath(new URL('../../../../', import.meta.url))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('npm').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', scripts: { lint: 'node lint.js' } }, null, 2)}\n`);
  f_write(f_ROOT, 'lint.js', '// 示例 lint 脚本\n');
  f_write(f_ROOT, `${f_ITEM_REL}/README.md`, `# ${f_ID} 清理命令结果回报示例\n\n## 背景\n\n这是一条用于验证 worktree-cleanup 结果回报的示例需求，说明文字足够长。\n\n## 痛点\n\n清理命令的结果回报不可信时人工无法判断现场，说明文字足够长。\n\n## 规格\n\n清理命令如实回报结果，说明文字足够长。\n`);
  f_write(f_ROOT, `${f_ITEM_REL}/design.md`, `# 设计 — ${f_ID}\n\n示例设计说明。\n`);
  f_write(f_ROOT, `${f_ITEM_REL}/test-cases.md`, '# 测试用例\n\n## 用例统计\n\n示例：暂无可执行用例。\n');
  fs.writeFileSync(f_STATUS, JSON.stringify({
    id: f_ID, type: 'requirement', title: '清理命令结果回报示例', status: 'planned', parent: null, owner: null,
    createdAt: '2026-12-18T00:00:00.000Z', updatedAt: '2026-12-18T00:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [],
  }));
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  // 外部命令边界：项目 lint 脚本经虚拟 npm 执行，只记录调用并返回成功。
  mgr.t_defineUserCommand('npm', {
    i_runSync() { return { status: 0, stdout: '', stderr: '' }; },
  });
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git };
}

// 私有：登记一条可执行用例（合回前后验证都会运行它）。
function f_registerCase(worktree) {
  const ref = JSON.stringify({ path: f_CASE_REL, method: 'testExample' });
  f_write(worktree, `${f_ITEM_REL}/test-cases.md`, '# 测试用例\n\n```code-ref-js\n' + ref + '\n```\n');
  f_write(worktree, f_CASE_REL, "import { test } from 'node:test';\ntest('验证示例', function testExample() {});\n");
}

// 私有：控制关联用例进程的结果——主工作区里按 failInMain 的时间点返回失败，其余通过。
function f_controlCase(t, { failInMain = () => false } = {}) {
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun((call) => {
    if (!call.argv.includes('--test') || !call.argv.some((arg) => arg.endsWith(f_CASE_REL))) return undefined;
    const failed = call.options.cwd === f_ROOT && failInMain();
    return { status: failed ? 1 : 0, stdout: (failed ? 'not ok' : 'ok') + ' 1 - 验证示例\n', stderr: '' };
  });
}

// 私有：走到「已合回、复验失败待处理」：认领、登记用例、上报，主工作区首次复验失败。
async function f_reportWithFailedRecheck(t, agent) {
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID);
  assert.equal(typeof worktree?.path, 'string', `认领后 atb show --json 应给出工作区路径：${JSON.stringify(worktree)}`);
  f_write(worktree.path, 'src/fix.js', 'export const fix = 1;\n');
  f_registerCase(worktree.path);
  let mainRuns = 0;
  f_controlCase(t, { failInMain: () => { mainRuns += 1; return mainRuns === 1; } });
  const first = await agent.run(['report', f_ID, '--summary', '开发自测通过', '--by', 'w1']);
  assert.match(first.out + first.err, /复验[^\n]*(失败|未通过)/, `前置：首次收口应反馈主工作区复验失败：${first.out}${first.err}`);
  const record = f_readJson(f_WORKTREE_FILE);
  assert.equal(record.state, 'cleanup-pending', `前置：复验失败后工作区记录应是已合回待处理：${JSON.stringify(record)}`);
}

// 私有：在 dev 上提交一笔修复，让「在当前 dev 上重新复验」具备通过条件。
function f_commitFixOnDev(git) {
  f_write(f_ROOT, 'src/fix.js', f_FIX_JS);
  git.i_run(['add', '--', 'src/fix.js']);
  git.i_run(['commit', '-m', `fix: 修复复验发现的问题 ${f_ID}`]);
}

// 私有：在确认挂起账本里播种一条等待人工确认提交的 develop 挂起（此前的上报挂起现场）。
// 账本是运行数据（不进 git），夹具按 i_declareCommitConfirm 的记录形态构造最小现场，
// 被验证的「清理成功后关闭挂起」行为由真实命令执行。
function f_seedWaitingConfirm() {
  fs.mkdirSync(path.dirname(f_CONFIRM_LEDGER), { recursive: true });
  const now = '2026-12-18T00:00:00.000Z';
  const ledger = { version: 1, items: {}, archived: {} };
  ledger.items[f_ID] = {
    state: 'waiting',
    round: 1,
    kind: 'develop',
    blockType: 'commit',
    itemId: f_ID,
    title: '清理命令结果回报示例',
    runId: `manual-${f_ID}`,
    batchId: null,
    owner: 'w1',
    declaredAt: now,
    declaredBy: 'auto-commit',
    reason: '夹具构造：此前的上报挂起待人工确认提交',
    legacy: false,
    projectRoot: f_ROOT,
    fingerprint: { version: 1, files: {} },
    committedGroups: [],
    pendingManual: [],
    heldGroups: null,
    supplement: null,
    events: [{ at: now, kind: 'declared', by: 'auto-commit', note: '夹具构造待人工确认提交现场' }],
  };
  fs.writeFileSync(f_CONFIRM_LEDGER, `${JSON.stringify(ledger, null, 2)}\n`);
}

/**
 * 场景：SC-01 条目没有清理记录时，worktree-cleanup 如实拒绝：说明原因、非 0 退出，不伪报成功也不以未处理拒绝崩溃。
 * 输入：【命令】一条从未认领的已计划条目；atb worktree-cleanup <ID>（人读输出）。
 * 预期：退出码 1；stderr 说明「该条目没有待重试的合回清理」；stdout 不出现「工作区和临时分支已清理」成功提示。
 * 单号：BUG-20261218-018。
 */
test('SC-01 无清理记录时如实拒绝并提示，不伪报成功', async function testNoCleanupRecordRefusesWithoutSuccessLie(t) {
  const { agent } = f_world(t);
  const captured = f_captureRejections(t);
  const outcome = await f_runTerminal(agent, ['worktree-cleanup', f_ID]);
  await f_settle(t);
  assert.deepEqual(captured, [], `命令不应以未处理 Promise 拒绝崩溃收场：${captured.join('；')}`);
  assert.equal(outcome.code, 1, `无清理记录时命令应以非 0 退出：out=${outcome.out} err=${outcome.err}`);
  assert.match(outcome.err, /该条目没有待重试的合回清理/, `stderr 应说明没有清理记录：${outcome.out}${outcome.err}`);
  assert.doesNotMatch(outcome.out, /工作区和临时分支已清理/, `拒绝时 stdout 不得出现成功提示：${outcome.out}`);
});

/**
 * 场景：SC-02 条目没有清理记录时，--json 不输出空成功对象：stdout 不给 {}，原因走 stderr。
 * 输入：【命令】一条从未认领的已计划条目；atb worktree-cleanup <ID> --json。
 * 预期：退出码 1；stdout 不输出任何伪成功结果（含 {}）；stderr 说明「该条目没有待重试的合回清理」。
 * 单号：BUG-20261218-018。
 */
test('SC-02 无清理记录时 --json 不输出空成功对象', async function testNoCleanupRecordJsonRefusesCleanly(t) {
  const { agent } = f_world(t);
  const captured = f_captureRejections(t);
  const outcome = await f_runTerminal(agent, ['worktree-cleanup', f_ID, '--json']);
  await f_settle(t);
  assert.deepEqual(captured, [], `命令不应以未处理 Promise 拒绝崩溃收场：${captured.join('；')}`);
  assert.equal(outcome.code, 1, `--json 拒绝时应以非 0 退出：out=${outcome.out} err=${outcome.err}`);
  assert.equal(outcome.out.trim(), '', `--json 拒绝时 stdout 不应输出伪成功结果：${outcome.out}`);
  assert.match(outcome.err, /该条目没有待重试的合回清理/, `stderr 应说明拒绝原因：${outcome.err}`);
});

/**
 * 场景：SC-03 清理失败时如实回报原因并非 0 退出：复验通过但工作区有未交付改动时，命令报失败原因、退出码 1、现场保留。
 * 输入：【命令】认领、登记用例、上报（主工作区首次复验失败）；dev 提交修复；工作区多写一笔未交付文件；
 *       atb worktree-cleanup <ID> --at-current。
 * 预期：退出码 1；stdout 带出「清理待处理」与「未交付的改动」原因，不出现成功提示；工作区记录保留 cleanup-pending 待重试。
 * 单号：BUG-20261218-018。
 */
test('SC-03 清理失败时如实回报原因并非 0 退出', async function testFailedCleanupReportsReasonAndExitsNonZero(t) {
  const { agent, git } = f_world(t);
  await f_reportWithFailedRecheck(t, agent);
  f_commitFixOnDev(git);
  const worktree = await f_worktreeOf(agent, f_ID);
  f_write(worktree.path, 'src/extra.js', 'export const extra = 1;\n');
  const outcome = await f_runTerminal(agent, ['worktree-cleanup', f_ID, '--at-current']);
  assert.equal(outcome.crashed, false, `命令不应以未处理 Promise 拒绝崩溃收场：${outcome.message || outcome.err || ''}`);
  assert.equal(outcome.code, 1, `清理失败时命令应以非 0 退出：out=${outcome.out} err=${outcome.err}`);
  assert.match(outcome.out, /清理待处理[^\n]*未交付的改动/, `stdout 应如实回报清理失败原因：${outcome.out}${outcome.err}`);
  assert.doesNotMatch(outcome.out, /已在当前 dev 上复验通过|工作区和临时分支已清理/, `清理失败时 stdout 不得出现成功提示：${outcome.out}`);
  const record = f_readJson(f_WORKTREE_FILE);
  assert.equal(record.state, 'cleanup-pending', `失败后现场应保留待重试：${JSON.stringify(record)}`);
});

/**
 * 场景：SC-04 清理成功后确认闭环触发：等待人工确认提交的挂起在清理成功（复验通过、工作区清理）时被关闭。
 * 输入：【命令】认领、登记用例、上报（主工作区首次复验失败）；dev 提交修复；确认账本播种一条 develop 等待挂起；
 *       atb worktree-cleanup <ID> --at-current --json。
 * 预期：--json 输出真实结果对象（status=committed、无 reason）；确认挂起账本该条目置为 resolved 并留痕确认文档；
 *       工作区记录随清理删除。
 * 单号：BUG-20261218-018。
 */
test('SC-04 清理成功后关闭待人工确认提交的挂起', async function testSuccessfulCleanupResolvesPendingConfirm(t) {
  const { agent, git } = f_world(t);
  await f_reportWithFailedRecheck(t, agent);
  f_commitFixOnDev(git);
  f_seedWaitingConfirm();
  const outcome = await f_runTerminal(agent, ['worktree-cleanup', f_ID, '--at-current', '--json']);
  assert.equal(outcome.crashed, false, `命令不应以未处理 Promise 拒绝崩溃收场：${outcome.message || outcome.err || ''}`);
  const parsed = JSON.parse(outcome.out);
  assert.equal(parsed.status, 'committed', `清理成功后 --json 应输出真实结果对象：out=${outcome.out}`);
  assert.equal(parsed.reason ?? null, null, `清理成功不应带失败原因：out=${outcome.out}`);
  const ledger = f_readJson(f_CONFIRM_LEDGER);
  assert.equal(ledger.items[f_ID]?.state, 'resolved', `清理成功后应关闭待人工确认挂起：${JSON.stringify(ledger.items[f_ID])}`);
  assert.ok(fs.existsSync(f_CONFIRM_DOC), '确认闭环应留痕确认文档');
  assert.equal(fs.existsSync(f_WORKTREE_FILE), false, '清理成功后工作区记录应删除');
});
