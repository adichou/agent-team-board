// BUG-20261202-001 atb run autocommit 对手工开发运行（manual-<单号>，没有批次号）重试收口提交的命令行黑盒用例。
// atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的 bin 声明），Git 走内存 Git（支持 worktree），
// 项目数据只落 lite 内存卷。被测项目刻意不含 litenvi-node 清单：本单验证与依赖无关的重试入口，不混入用例登记门槛。
// 工作区路径一律取自产品接口（atb show --json 的 worktree 字段）。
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
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

// 私有：内存卷里的项目根（真盘临时目录只借一个路径，数据全部落卷，结束时清理）。
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-autocommit-manual-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261008-001';
const f_FIX_JS = 'export const fix = 1;\n';
const f_MERGE_DENIED = 'fatal: fixture: merge denied\n';
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：条目在仓库里的相对目录（看板数据区）。
const f_itemRel = (id) => `agent-team-board/data/requirements/${id}`;
// 私有：手工开发的运行账本（认领时生成，运行编号固定为 manual-<单号>，没有批次号）。
const f_manualRunFile = path.join(f_BOARD, 'runtime', 'dispatch', 'runs', `manual-${f_ID}`, 'run.json');

function f_readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// 私有：在某个目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：dev 上主题带该单号的提交（按时间升序）。
function f_commitsOf(git, id) {
  return git.i_log().filter((commit) => commit.subject.includes(id));
}

// 私有：让主仓里下一次 Git merge 返回错误，模拟合回被 Git 拒绝；返回撤销函数。
function f_failNextMerge() {
  let armed = true;
  mgr.command('git').t_onRun((call) => {
    if (!armed || call.options.cwd !== f_ROOT || call.argv[0] !== 'merge') return undefined;
    armed = false;
    return { status: 128, stdout: '', stderr: f_MERGE_DENIED };
  });
  return () => { armed = false; mgr.command('git').t_onRun(null); };
}

// 私有：装配一个独立项目：内存卷里的看板目录、一个已计划条目、dev 上的一笔基线提交。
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
  f_write(f_ROOT, 'node_modules/.keep', '');
  const title = `手工开发重试收口示例 ${f_ID}`;
  f_write(f_ROOT, `${f_itemRel(f_ID)}/README.md`, `# ${f_ID} ${title}\n\n## 背景\n\n这是一条用于验证手工开发收口重试的示例需求，说明文字足够长。\n\n## 痛点\n\n收口提交失败后需要能用命令重试，说明文字足够长。\n\n## 规格\n\n认领后在独立工作区里开发，收口失败时可以用命令重试合回，说明文字足够长。\n`);
  f_write(f_ROOT, `${f_itemRel(f_ID)}/design.md`, `# 设计 — ${f_ID}\n\n示例设计说明。\n`);
  f_write(f_ROOT, `${f_itemRel(f_ID)}/test-cases.md`, `# 测试用例 — ${f_ID}\n\n## 用例统计\n\n示例：暂无可执行用例。\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({
    id: f_ID, type: 'requirement', title, status: 'planned', parent: null, owner: null,
    createdAt: '2026-12-02T00:00:00.000Z', updatedAt: '2026-12-02T00:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [],
  }));
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const gitFace = i_gitFace(f_ROOT);
  gitFace.i_run(['init', '-b', 'dev']);
  gitFace.i_run(['add', '-A', '--', '.']);
  gitFace.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git: gitFace };
}

// 私有：手工开发认领后在工作区写实现、不带 --run 上报；上报前注入一次 Git merge 失败，让收口提交挂起。
// 调用方先自行认领并把工作区路径传进来（认领与上报之间可以插入别的操作）；返回挂起前的 dev 提交。
async function f_reportWithMergeFailure(t, agent, worktreePath) {
  f_write(worktreePath, 'src/fix.js', f_FIX_JS);
  const git = i_gitFace(f_ROOT);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const undoMerge = f_failNextMerge();
  let report;
  try {
    report = await agent.run(['report', f_ID, '--summary', '完成', '--by', 'w1']);
  } finally { undoMerge(); }
  assert.equal(report.code, 0, `上报本身应完成：${report.err || report.out}`);
  return devBefore;
}

// 私有：手工开发到「合回失败、条目待人工确认」的现场——认领后直接上报失败；返回各句柄与工作区路径。
async function f_suspendManualCloseout(t) {
  const { agent, git } = f_world(t);
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = (await agent.json(['show', f_ID])).worktree;
  assert.equal(typeof worktree?.path, 'string', '认领后 atb show --json 应给出工作区路径');
  const devBefore = await f_reportWithMergeFailure(t, agent, worktree.path);
  return { agent, git, worktreePath: worktree.path, devBefore };
}

/**
 * 场景：SC-BUG-01 手工开发合回失败挂起后，故障仍在时重试得到明确失败，故障撤销后再重试完成合回。
 * 输入：【命令】atb claim、工作区写实现、atb report（不带 --run，合回被 Git 拒绝）；保持故障执行 atb run autocommit manual-<单号>；撤销故障后再执行一次。
 * 预期：第一次重试不崩溃，返回 failed 并保留工作区与待人工确认记录，dev 不变；第二次重试完成合回——dev 出现本单提交、工作区删除、待人工确认清单不再有该条目、运行账本记为 committed。
 * 单号：BUG-20261202-001。
 */
test('SC-BUG-01 手工开发合回失败挂起后，故障仍在时重试得到明确失败，故障撤销后再重试完成合回', async function testManualRunRetryAfterMergeFailure(t) {
  const { agent, git } = f_world(t);
  const runId = `manual-${f_ID}`;
  // 输入：认领后还没上报就重试（运行仍在预留阶段）
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktreePath = (await agent.json(['show', f_ID])).worktree?.path;
  assert.equal(typeof worktreePath, 'string', '认领后 atb show --json 应给出工作区路径');
  assert.equal(f_readJson(f_manualRunFile).phase, 'reserved', '认领后、上报前的手工运行应为 reserved');
  const early = await agent.run(['run', 'autocommit', runId]);
  const earlyText = early.out + early.err;
  // 预期 0：未上报的运行被守卫拦下，提示人话原因，不是 Node 内部错误
  assert.notEqual(early.code, 0, '未上报的运行不能重试自动提交');
  assert.match(earlyText, /只有回执核验通过（reported）的运行才能重试/, `应提示只有已上报的运行才能重试：${earlyText}`);
  assert.doesNotMatch(earlyText, /"path" argument/, `守卫不得抛出 Node 内部类型错误：${earlyText}`);
  const devBefore = await f_reportWithMergeFailure(t, agent, worktreePath);
  // 基线：运行账本没有批次号，条目在待人工确认清单里
  const runBefore = f_readJson(f_manualRunFile);
  assert.equal(runBefore.phase, 'reported', '上报后手工运行应为 reported');
  assert.equal(runBefore.batchId, null, '手工运行没有批次号');
  const confirmsBefore = await agent.json(['confirm', 'list']);
  assert.equal(confirmsBefore.items.some((item) => item.itemId === f_ID), true, `合回失败后条目应在待人工确认清单里：${JSON.stringify(confirmsBefore)}`);
  // 输入：故障仍在时重试
  const keepFault = f_failNextMerge();
  let first;
  try {
    first = await agent.run(['run', 'autocommit', runId]);
  } finally { keepFault(); }
  const firstText = first.out + first.err;
  // 预期 1：不崩溃，如实说明没合回、原因是什么
  assert.equal(/"path" argument/.test(firstText), false, `重试不得抛出 Node 内部类型错误：${firstText}`);
  assert.equal(/at (node:|Object\.|file:\/\/)/.test(first.err), false, `重试不得输出异常堆栈：${first.err}`);
  assert.equal(first.code, 0, `重试命令应正常返回并说明结果：${firstText}`);
  assert.match(firstText, /未完成|失败|跳过/, `重试输出应说明自动提交没有完成：${firstText}`);
  assert.ok(firstText.includes(f_MERGE_DENIED.trim()), `重试输出应带上 Git 拒绝的原因：${firstText}`);
  const shownAfterFail = (await agent.json(['show', f_ID])).worktree;
  assert.equal(shownAfterFail?.state, 'merge-failed', '重试失败后工作区状态应是合回失败');
  assert.equal(fs.existsSync(worktreePath), true, '重试失败时工作区应保留');
  assert.equal(f_commitsOf(git, f_ID).length, 0, '重试失败时 dev 不应出现本单提交');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '重试失败时 dev 不应变化');
  const confirmsMid = await agent.json(['confirm', 'list']);
  assert.equal(confirmsMid.items.some((item) => item.itemId === f_ID), true, '重试失败后条目应仍在待人工确认清单里');
  // 输入：撤销故障后再次重试
  const second = await agent.run(['run', 'autocommit', runId]);
  const secondText = second.out + second.err;
  assert.equal(second.code, 0, `撤销故障后重试应成功：${secondText}`);
  // 预期 2：完成合回
  assert.match(secondText, /已完成 .* 的自动提交/, `重试成功的输出应说明已完成自动提交：${secondText}`);
  const commits = f_commitsOf(git, f_ID);
  assert.ok(commits.length > 0, '重试后 dev 上应出现本单的提交');
  assert.equal(git.i_isCommitted('src/fix.js'), true, '重试后本单实现应进入 dev');
  assert.equal(fs.existsSync(worktreePath), false, '重试成功后工作区应删除');
  const confirmsAfter = await agent.json(['confirm', 'list']);
  assert.equal(confirmsAfter.items.some((item) => item.itemId === f_ID), false, '重试成功后条目应退出待人工确认');
  const runAfter = f_readJson(f_manualRunFile);
  assert.equal(runAfter.autoCommit?.status, 'committed', `重试后运行账本应记为 committed：${JSON.stringify(runAfter.autoCommit)}`);
  assert.equal(runAfter.worktree?.state, 'merged', '重试后运行账本的工作区状态应是 merged');
});

/**
 * 场景：SC-BUG-02 手工开发重试合回成功后，再执行同一命令不重复提交。
 * 输入：【命令】合回失败挂起后 atb run autocommit manual-<单号> 成功；记下 dev 提交，再执行同一命令两次。
 * 预期：两次重复执行都不崩溃，dev 上本单提交与 HEAD 不变，不产生新提交。
 * 单号：BUG-20261202-001。
 */
test('SC-BUG-02 手工开发重试合回成功后，再执行同一命令不重复提交', async function testManualRunRetryIsIdempotent(t) {
  const { agent, git } = await f_suspendManualCloseout(t);
  const runId = `manual-${f_ID}`;
  const first = await agent.run(['run', 'autocommit', runId]);
  assert.equal(first.code, 0, `重试应成功：${first.out || first.err}`);
  const headAfter = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const commitsAfter = f_commitsOf(git, f_ID).length;
  assert.ok(commitsAfter > 0, '重试后 dev 上应出现本单的提交');
  // 输入：重复执行两次
  const again1 = await agent.run(['run', 'autocommit', runId]);
  const again2 = await agent.run(['run', 'autocommit', runId]);
  for (const [label, again] of [['第一次重复', again1], ['第二次重复', again2]]) {
    const text = again.out + again.err;
    // 预期：不崩溃，不新增提交
    assert.equal(/"path" argument/.test(text), false, `${label}执行不得抛出 Node 内部类型错误：${text}`);
    assert.equal(/at (node:|Object\.|file:\/\/)/.test(again.err), false, `${label}执行不得输出异常堆栈：${again.err}`);
    assert.equal(again.code, 0, `${label}执行应正常返回并说明结果：${text}`);
    assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), headAfter, `${label}执行不得改变 dev`);
    assert.equal(f_commitsOf(git, f_ID).length, commitsAfter, `${label}执行不得重复提交`);
  }
});
