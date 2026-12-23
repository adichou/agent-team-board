// BUG-20261204-004 合回复验失败且修复必须重新开发时的恢复入口（自举死锁）命令行黑盒用例：
// 认领 → 登记用例 → 上报（合回后复验失败，修复不在 dev）→ 条目回到已计划 → dev 前进 → 认领被清理记录拒绝；
// 人工执行 atb worktree-cleanup <ID> --release --reason "…" 解除清理记录后，条目可以重新认领并复用原工作区，
// 修复经「认领 → 开发 → 上报 → 合回」正常进入 dev。另覆盖：解除的前置拦截、人工专属守卫、被挡住时的提示，
// 以及已合回待清理的工作区不再被停放。
// atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的 bin 声明），Git 走内存 Git（支持 worktree），
// 项目数据只落 lite 内存卷。被测项目刻意使用不含 litenvi-node 的清单，工作区路径一律取自产品接口
//（atb show --json 的 worktree 字段）。复验用例与 lint 的进程结果只在外部命令边界控制，不替换任何业务步骤。
// REQ-20261210-002 修订（夹具构造口径）：上报收口真实合回 dev 后条目已合入，人工退回已计划 / 退回已
// 接受与人工确认完成都被新规格拦截（决定①⑤⑥，SC-2 / SC-4）——「条目回到已计划」改由夹具按人工
// 退回的清理口径直接构造（f_seedPlannedForReclaim，含等待中提交挂起的退回作废口径），被验证的
// 解除清理记录、重新认领与复验行为不变；原 SC-24 的退回已接受入口改测新拦截的现场零变化。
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
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-cleanup-release-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
// 工作区存放根的 node_modules 链接（工作区布局的依赖解析路径）同样走真实盘：atb 安装检查沿源码
// 目录逐级向上核对依赖，须能透过链接读到看板目录那份 node_modules（主仓布局无此路径，不受影响）。
const f_STORAGE_NODE_MODULES = path.join(path.dirname(f_REPOSITORY), 'node_modules');
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'BUG-20261008-001';
const f_CASE_REL = 'scripts/tests/bin/example.test.mjs';
const f_ITEM_REL = `agent-team-board/data/bugs/${f_ID}`;
const f_REPORT_REL = `${f_ITEM_REL}/test-report.md`;
const f_WORK_BRANCH = `atb/${f_ID}`;
// 退回文件夹具路径（BUG-20261222-015 起根目录草稿不再有「暂不进 dev」归还形态，旁路未提交文件
// 改用别的条目目录里的文档构造——按归还规则不进任何提交、合回后留在工作区、清理时带回看板目录）。
const f_RETURNED_REL = 'agent-team-board/data/requirements/REQ-20261008-002/design.md';
const f_RELEASE_REASON = '修复需要重新开发才能进入 dev';
const f_RELEASE_ARGS = ['worktree-cleanup', f_ID, '--release', '--reason', f_RELEASE_REASON, '--by', 'human-ops'];
const f_RELEASE_COMMAND = `atb worktree-cleanup ${f_ID} --release --reason`;
const f_DEADLOCK_HINT = '已合回但尚未完成清理';
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：条目状态、工作区记录、解除留痕账本与提交挂起记录的文件位置（运行数据始终在看板目录）。
const f_statusFile = (id) => `${f_BOARD}/runtime/status/${id}.json`;
const f_worktreeFile = (id) => `${f_BOARD}/runtime/workspaces/${id}.json`;
const f_releasesFile = (id) => `${f_BOARD}/runtime/workspaces/${id}.releases.json`;
const f_confirmFile = `${f_BOARD}/runtime/confirms/confirms.json`;
const f_claimLockFile = `${f_BOARD}/runtime/.locks/${f_ID}.lock`;

function f_readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// 私有：把命令输出当 JSON 解析；不是合法 JSON 时返回 null（由用例断言给出可诊断的失败）。
function f_parseJsonOrNull(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// 私有：工作区记录；记录文件不存在时返回 null（便于断言「记录已被清理」而不是抛错）。
function f_recordOrNull() {
  return fs.existsSync(f_worktreeFile(f_ID)) ? f_readJson(f_worktreeFile(f_ID)) : null;
}

function f_state(id) {
  return f_readJson(f_statusFile(id));
}

// 私有：条目夹具——文案刻意不含界面关键词，避免触发界面演示门槛。
function f_item(id) {
  const title = `解除清理记录示例 ${id}`;
  return {
    id,
    readme: `# ${id} ${title}\n\n## 背景\n\n这是一条用于验证解除清理记录的示例条目，说明文字足够长。\n\n## 痛点\n\n修复不在 dev 上时复验永远失败，说明文字足够长。\n\n## 规格\n\n人工解除清理记录后可以重新认领，说明文字足够长。\n`,
  };
}

// 私有：在某个目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：dev 上主题带该单号的提交，按时间升序。
function f_commitsOf(git, id) {
  return git.i_log().filter((commit) => commit.subject.includes(id));
}

// 私有：在某个目录执行 Git 并返回原始结果（独立观测，不经产品代码）。
function f_git(cwd, args) {
  return child.spawnSync('git', args, { cwd, encoding: 'utf8' });
}

// 私有：读条目详情里的工作区信息（atb show --json 的 worktree 字段）。
async function f_worktreeOf(agent, id) {
  return (await agent.json(['show', id])).worktree;
}

// 私有：装配一个独立项目：内存卷里的看板目录、一条已计划的条目、可选的 lint 脚本，以及 dev 上的一笔基线提交。
function f_world(t, { lint = false, lintCalls = [] } = {}) {
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT, f_STORAGE_NODE_MODULES] });
  child.t_mock();
  t_installOs();
  t_installGit();
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  const manifest = { name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } };
  if (lint) manifest.scripts = { lint: 'node lint.js' };
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
  if (lint) f_write(f_ROOT, 'lint.js', '// 示例 lint 脚本\n');
  const it = f_item(f_ID);
  f_write(f_ROOT, `${f_ITEM_REL}/README.md`, it.readme);
  f_write(f_ROOT, `${f_ITEM_REL}/design.md`, `# 设计 — ${f_ID}\n\n示例设计说明。\n`);
  f_write(f_ROOT, `${f_ITEM_REL}/test-cases.md`, '# 测试用例\n\n## 用例统计\n\n示例：暂无可执行用例。\n');
  fs.writeFileSync(f_statusFile(f_ID), JSON.stringify({
    id: f_ID, type: 'bug', title: `解除清理记录示例 ${f_ID}`, status: 'planned', parent: null, owner: null,
    createdAt: '2026-12-04T00:00:00.000Z', updatedAt: '2026-12-04T00:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [],
  }));
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  if (lint) {
    // 外部命令边界：项目 lint 脚本经虚拟 npm 执行，只记录调用并返回成功。
    mgr.t_defineUserCommand('npm', {
      i_runSync(argv, context) {
        lintCalls.push([argv.join(' '), context.cwd()]);
        return { status: 0, stdout: '', stderr: '' };
      },
    });
  }
  const gitFace = i_gitFace(f_ROOT);
  gitFace.i_run(['init', '-b', 'dev']);
  gitFace.i_run(['add', '-A', '--', '.']);
  gitFace.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git: gitFace };
}

// 私有：登记一条可执行用例（合回前后验证都会运行它）。
function f_registerCase(worktree) {
  const ref = JSON.stringify({ path: f_CASE_REL, method: 'testExample' });
  f_write(worktree, `${f_ITEM_REL}/test-cases.md`, '# 测试用例\n\n```code-ref-js\n' + ref + '\n```\n');
  f_write(worktree, f_CASE_REL, "import { test } from 'node:test';\ntest('验证示例', function testExample() {});\n");
}

// 私有：控制关联用例进程的结果——主工作区里按 failInMain 的时间点返回失败，其余通过；
// 每次运行都记入 calls（['test', 目录]）。
function f_controlCase(t, calls, { failInMain = () => false } = {}) {
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun((call) => {
    if (!call.argv.includes('--test') || !call.argv.some((arg) => arg.endsWith(f_CASE_REL))) return undefined;
    const inMain = call.options.cwd === f_ROOT;
    calls.push(['test', call.options.cwd]);
    const failed = inMain && failInMain();
    return { status: failed ? 1 : 0, stdout: (failed ? 'not ok' : 'ok') + ' 1 - 验证示例\n', stderr: '' };
  });
}

// 私有：把条目构造回已计划现场，代替人工退回已计划（REQ-20261210-002 修订）。
// 上一轮上报收口已真实合回 dev 并留下 phase=committed 合回账本，人工退回已计划被新规格拦截
//（决定①，SC-2）；被验证的解除清理记录与重新认领行为不依赖这次人工流转本身，条目回到已计划
// 的现场由夹具按人工退回的清理口径直接构造：状态流转留痕、清空认领人与上报标记、删除认领锁，
// 等待中的「待人工确认提交」按退回作废口径一并作废（BUG-20261128-006）。
function f_seedPlannedForReclaim() {
  const st = f_state(f_ID);
  const history = Array.isArray(st.history) ? st.history : [];
  history.push({
    at: new Date().toISOString(),
    from: 'in-progress',
    to: 'planned',
    by: 'fixture',
    note: '夹具构造人工退回已计划现场（新规格下已合入条目的人工退回被拦截，REQ-20261210-002）',
  });
  fs.writeFileSync(f_statusFile(f_ID), JSON.stringify({
    ...st,
    status: 'planned',
    owner: null,
    agentCompletedAt: null,
    updatedAt: new Date().toISOString(),
    history,
  }, null, 2));
  fs.rmSync(f_claimLockFile, { force: true });
  if (fs.existsSync(f_confirmFile)) {
    const ledger = f_readJson(f_confirmFile);
    const rec = ledger.items?.[f_ID];
    if (rec && rec.kind === 'develop' && rec.state === 'waiting') {
      ledger.items[f_ID] = {
        ...rec,
        state: 'cancelled',
        events: [...(rec.events || []), {
          at: new Date().toISOString(),
          kind: 'cancelled',
          by: 'fixture',
          note: '夹具按人工退回已计划的清理口径作废（REQ-20261210-002：该流转对已合入条目被拦截）',
        }],
      };
      fs.writeFileSync(f_confirmFile, JSON.stringify(ledger, null, 2));
    }
  }
}

// 私有：走到自举死锁的现场——修复不在 dev 上，所以主工作区的关联用例始终失败。
// 认领 → 登记用例 → 上报（合回后复验失败）→ 按需把条目构造回已计划 → dev 上出现别的条目的提交。
// 只做装配、操作与读取，返回各步的原始结果（first = 首次上报的输出，pending = 上报后的工作区视图），
// 前置条件的断言留在各用例里。
async function f_reachDeadlock(t, agent, git, calls, { toPlanned = true, returnedBystander = false } = {}) {
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID);
  // 退回文件夹具（BUG-20261222-015 修订：根文档一律随文档组进 dev，根目录草稿的「暂不进 dev」
  // 归还形态已随反向声明下线）：改别的条目目录里的文档——按归还规则不进任何提交，合回后以
  // 未提交形态留在工作区，等清理时带回看板目录，原「未提交旁路文件不被清理触碰」的意图保持。
  if (returnedBystander) {
    f_write(worktree?.path, f_RETURNED_REL, '# 设计 — REQ-20261008-002\n\n在工作区里补了一笔别的条目的文档。\n');
  }
  f_registerCase(worktree?.path);
  f_controlCase(t, calls, { failInMain: () => true });
  const first = await agent.run(['report', f_ID, '--summary', '开发自测通过', '--by', 'w1']);
  const pending = await f_worktreeOf(agent, f_ID);
  // REQ-20261210-002 修订：上报合回后条目已合入，人工退回已计划被拦截（决定①，SC-2），
  // 由夹具按人工退回的清理口径构造已计划现场（见 f_seedPlannedForReclaim）。
  if (toPlanned) f_seedPlannedForReclaim();
  // dev 上出现别的条目的提交，主工作区前进
  f_write(f_ROOT, 'src/unrelated.js', 'export const unrelated = 1;\n');
  git.i_run(['add', '--', 'src/unrelated.js']);
  git.i_run(['commit', '-m', 'chore: 其他条目的提交']);
  const record = f_recordOrNull();
  return {
    worktree, first, pending,
    mergedTip: record?.cleanup?.mergedTip,
    reason: record?.reason,
    devTip: git.i_run(['rev-parse', 'HEAD']).stdout.trim(),
  };
}

// 私有：人工在终端解除清理记录（带原因与操作者）。
function f_releaseByHuman() {
  return i_createHumanTerminal({ projectRoot: f_ROOT }).run(f_RELEASE_ARGS);
}

// 私有：按 hooks.json 的声明直接调起守卫（虚拟 node 子进程，stdin 喂宿主协议输入）。
// 退出码 2 即拦截（stderr 是回给 Agent 的原因），0 即放行。返回 { blocked, code, reason }。
async function f_guardVerdict(toolName, toolInput, cwd) {
  const hooks = JSON.parse(fs.readFileSync(path.join(f_REPOSITORY, 'hooks', 'hooks.json'), 'utf8')).hooks.PreToolUse;
  const entry = hooks.find((candidate) => new RegExp(`^(?:${candidate.matcher})$`).test(toolName));
  const mode = entry.hooks[0].args[1];
  const guard = child.spawn('node', [path.join(f_REPOSITORY, 'scripts', 'state-guard.mjs'), mode], {
    cwd,
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: toolName, cwd, tool_input: toolInput }),
  });
  let reason = '';
  guard.stderr.on('data', (chunk) => { reason += chunk; });
  const closed = await child.waitForClose(guard);
  return { blocked: closed.code === 2, code: closed.code, reason: reason.trim() };
}

/**
 * 场景：SC-01 人工在终端解除已合回条目的清理记录：工作区与分支保留、留痕可查，不跑复验也不新增提交。
 * 输入：【命令】认领、登记用例、上报（主工作区复验失败，修复不在 dev）、人工退回已计划；
 *       【Git】dev 上出现别的条目的提交；人工终端执行 atb worktree-cleanup <ID> --release --reason "…" --by human-ops。
 * 预期：退出码 0 并回显解除与原因；工作区记录里的清理记录消失、状态变为已停放、带解除留痕（原因、操作者、时间、
 *       原合回提交、提交清单），atb show --json 同样可查，解除留痕另存一份在运行数据里；lint 与关联用例运行次数不变；
 *       dev、本单提交、工作区目录与工作分支都不变；条目仍是已计划、没有认领人与认领锁。
 * 单号：BUG-20261204-004（EXPECT-01）。
 */
test('SC-01 人工解除清理记录后工作区与分支保留且留痕可查', async function testReleaseKeepsWorktreeAndRecordsTrace(t) {
  const lintCalls = [];
  const { agent, git } = f_world(t, { lint: true, lintCalls });
  const calls = [];
  const scene = await f_reachDeadlock(t, agent, git, calls);
  const { worktree, mergedTip, devTip } = scene;
  // 操作前基线：条目已合回、复验失败待处理，修复不在 dev 上
  assert.match(scene.first.out + scene.first.err, /复验[^\n]*(失败|未通过)/, `前置：首次收口应反馈主工作区复验失败：${scene.first.out}${scene.first.err}`);
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：复验失败后工作区应是已合回待处理');
  const before = f_recordOrNull();
  const workTip = before.cleanup.workTip;
  const runsBefore = calls.length;
  const lintsBefore = lintCalls.length;
  const commitsBefore = f_commitsOf(git, f_ID);

  // 输入：人工在终端解除清理记录并说明原因
  const released = await f_releaseByHuman();

  // 预期 1：命令成功，回显解除结果与原因
  assert.equal(released.code, 0, `解除清理记录应成功：${released.out}${released.err}`);
  assert.match(released.out, /已解除清理记录/, `成功提示应说明已解除清理记录：${released.out}`);
  assert.ok(released.out.includes(f_RELEASE_REASON), `成功提示应带出解除原因：${released.out}`);

  // 预期 2：清理记录消失，工作区记录变为已停放并带解除留痕
  const record = f_recordOrNull();
  assert.equal(record?.cleanup, undefined, '解除后工作区记录不应再有清理记录');
  assert.equal(record?.state, 'parked', '解除后工作区记录应变为已停放（目录与分支保留，等待重新认领）');
  assert.equal(record?.releasedCleanup?.reason, f_RELEASE_REASON, '工作区记录应记下解除原因');
  assert.equal(record?.releasedCleanup?.by, 'human-ops', '工作区记录应记下解除的操作者');
  assert.equal(record?.releasedCleanup?.mergedTip, mergedTip, '工作区记录应记下被解除的合回提交');
  assert.match(String(record?.releasedCleanup?.at), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, '工作区记录应记下解除时间');
  assert.deepEqual(record?.releasedCleanup?.commits?.map((commit) => commit.hash), before.cleanup.commits.map((commit) => commit.hash),
    '工作区记录应记下这次收口已合回的提交清单');

  // 预期 3：产品接口与运行数据里的解除留痕
  const view = await f_worktreeOf(agent, f_ID);
  assert.equal(view?.state, 'parked', 'atb show --json 应显示工作区为已停放');
  assert.equal(view?.verificationPending, undefined, '解除后 atb show --json 不应再标记收口待复验');
  assert.equal(view?.releasedCleanup?.reason, f_RELEASE_REASON, 'atb show --json 应能查到解除原因');
  const ledger = fs.existsSync(f_releasesFile(f_ID)) ? f_readJson(f_releasesFile(f_ID)) : null;
  assert.equal(ledger?.releases?.length, 1, '运行数据里应留下一解除留痕');
  assert.equal(ledger?.releases?.[0]?.by, 'human-ops', '解除留痕应记下操作者');
  assert.equal(ledger?.releases?.[0]?.reason, f_RELEASE_REASON, '解除留痕应记下原因');
  assert.equal(ledger?.releases?.[0]?.mergedTip, mergedTip, '解除留痕应记下被解除的合回提交');

  // 预期 4：不跑复验、不新增提交、不动 dev
  assert.equal(calls.length, runsBefore, '解除不得运行关联用例');
  assert.equal(lintCalls.length, lintsBefore, '解除不得运行 lint');
  assert.deepEqual(f_commitsOf(git, f_ID), commitsBefore, '解除不得新增或改写本单提交');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devTip, '解除不得改动 dev');

  // 预期 5：工作区目录与分支保留，已合回的提交仍在 dev
  assert.equal(fs.existsSync(worktree.path), true, '解除应保留工作区目录');
  assert.equal(f_git(worktree.path, ['rev-parse', 'HEAD']).stdout.trim(), workTip, '解除不得改动工作区当前提交');
  assert.equal(f_git(f_ROOT, ['rev-parse', '--verify', '--quiet', `refs/heads/${f_WORK_BRANCH}`]).status, 0, '解除应保留工作分支');
  assert.equal(f_git(f_ROOT, ['rev-parse', `refs/heads/${f_WORK_BRANCH}`]).stdout.trim(), workTip, '工作分支指向不应改变');
  assert.equal(git.i_run(['merge-base', '--is-ancestor', mergedTip, 'HEAD']).status, 0, '已合回的提交应仍留在 dev 上');

  // 预期 6：条目状态与认领锁不变
  assert.equal(f_state(f_ID).status, 'planned', '解除不应改变条目状态');
  assert.equal(f_state(f_ID).owner, null, '解除不应给条目指定认领人');
  assert.equal(fs.existsSync(f_claimLockFile), false, '解除不应留下认领锁');
});

/**
 * 场景：SC-02 解除原因只有空白或没带 --reason 时拒绝，现场不变。
 * 输入：【命令】走到自举死锁现场；人工终端执行 atb worktree-cleanup <ID> --release --reason "   "，再执行不带 --reason 的同一条命令。
 * 预期：两次都以非 0 退出，提示必须说明原因并给出完整命令；清理记录、条目状态、工作区目录都不变；不运行关联用例。
 * 单号：BUG-20261204-004（EXPECT-01）。
 */
test('SC-02 解除原因为空时拒绝且现场不变', async function testReleaseRequiresReason(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const scene = await f_reachDeadlock(t, agent, git, calls);
  const { worktree } = scene;
  // 操作前基线：条目已合回、复验失败待处理
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：复验失败后工作区应是已合回待处理');
  assert.equal(f_state(f_ID).status, 'planned', '前置：条目应已被人工退回已计划');
  const before = f_recordOrNull();
  const runsBefore = calls.length;

  // 输入：原因只有空白
  const blank = await i_createHumanTerminal({ projectRoot: f_ROOT }).run(['worktree-cleanup', f_ID, '--release', '--reason', '   ']);
  // 预期 1：拒绝并说明必须填写原因
  assert.notEqual(blank.code, 0, `原因为空时不得解除清理记录：${blank.out}${blank.err}`);
  assert.match(blank.out + blank.err, /必须说明原因/, `应说明解除必须写原因：${blank.out}${blank.err}`);
  assert.ok((blank.out + blank.err).includes(f_RELEASE_COMMAND), `应给出完整的解除命令：${blank.out}${blank.err}`);

  // 输入：不带 --reason
  const missing = await i_createHumanTerminal({ projectRoot: f_ROOT }).run(['worktree-cleanup', f_ID, '--release']);
  // 预期 2：同样拒绝
  assert.notEqual(missing.code, 0, `不带原因时不得解除清理记录：${missing.out}${missing.err}`);
  assert.match(missing.out + missing.err, /必须说明原因/, `应说明解除必须写原因：${missing.out}${missing.err}`);

  // 预期 3：现场不变
  assert.deepEqual(f_recordOrNull()?.cleanup, before.cleanup, '被拒时清理记录不得被解除');
  assert.equal(f_recordOrNull()?.releasedCleanup, undefined, '被拒时不得写解除留痕');
  assert.equal(fs.existsSync(f_releasesFile(f_ID)), false, '被拒时不得写解除留痕账本');
  assert.equal(f_state(f_ID).status, 'planned', '被拒时条目状态不变');
  assert.equal(fs.existsSync(worktree.path), true, '被拒时工作区目录不变');
  assert.equal(calls.length, runsBefore, '被拒时不得运行关联用例');
});

/**
 * 场景：SC-03 同一条目的收口处理正在进行时拒绝解除；处理结束后可以解除，带 --json 时输出结果对象。
 * 输入：【命令】走到自举死锁现场；【文件】另一进程持有该条目的收口互斥锁（正在重试收口）时人工执行解除；
 *       锁释放后再执行 atb worktree-cleanup <ID> --release --reason "…" --by human-ops --json。
 * 预期：进行中被拒（非 0 退出，原因说明收口处理进行中），清理记录与目录不变；锁释放后退出码 0，结果对象
 *       status 为 released、reason 为 null、worktreeState 为 parked、removed 为 false，releasedCleanup 带原因、操作者与合回提交。
 * 单号：BUG-20261204-004（EXPECT-01）。
 */
test('SC-03 收口处理进行中时拒绝解除，结束后可解除并输出结果对象', async function testReleaseRefusedWhileCloseoutBusy(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const scene = await f_reachDeadlock(t, agent, git, calls);
  const { worktree, mergedTip } = scene;
  // 操作前基线：条目已合回、复验失败待处理
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：复验失败后工作区应是已合回待处理');
  const before = f_recordOrNull();
  // 输入：同一条目的收口处理持有互斥锁。BUG-20261217-011 修订：锁持有者播种为真实存活的虚拟
  // 进程（起一个存活的虚拟子进程代表正在收口的进程）——收口锁获得「持有者已死按过期锁接管」
  // 语义后，原先播种的测试宿主 pid 在生产世界探测不到（已死），会被接管而误判「锁已释放」；
  // 播活进程后本用例继续验证「活持有者不被接管」，与接管语义互为边界。用例预期不变。
  const holder = child.spawn('node', ['-e', 'setInterval(() => {}, 1000)']);
  t.after(() => holder.kill('SIGKILL'));
  const lockFile = `${f_BOARD}/runtime/workspaces/${f_ID}.closeout.lock`;
  fs.writeFileSync(lockFile, JSON.stringify({ pid: holder.pid }));
  const busy = await f_releaseByHuman();

  // 预期 1：拒绝，原因说明收口处理进行中
  assert.notEqual(busy.code, 0, `收口处理进行中时不得解除清理记录：${busy.out}${busy.err}`);
  assert.match(busy.out + busy.err, /收口处理.*进行中/, `应说明收口处理正在进行：${busy.out}${busy.err}`);
  assert.deepEqual(f_recordOrNull()?.cleanup, before.cleanup, '被拒时清理记录不得被解除');
  assert.equal(fs.existsSync(worktree.path), true, '被拒时工作区目录不变');

  // 输入：收口处理结束（互斥锁释放）后再解除，带 --json
  fs.unlinkSync(lockFile);
  const released = await i_createHumanTerminal({ projectRoot: f_ROOT }).run([...f_RELEASE_ARGS, '--json']);

  // 预期 2：解除成功，结果对象如实反映
  assert.equal(released.code, 0, `收口处理结束后应能解除清理记录：${released.out}${released.err}`);
  const parsed = f_parseJsonOrNull(released.out);
  assert.equal(parsed?.status, 'released', `结果对象的 status 应为 released：${released.out}`);
  assert.equal(parsed?.reason, null, `解除成功时结果对象不应带失败原因：${released.out}`);
  assert.equal(parsed?.worktreeState, 'parked', `解除后工作区应处于已停放：${released.out}`);
  assert.equal(parsed?.removed, false, '解除不删除工作区');
  assert.equal(parsed.releasedCleanup?.reason, f_RELEASE_REASON, `结果对象应带出解除原因：${released.out}`);
  assert.equal(parsed.releasedCleanup?.by, 'human-ops', `结果对象应带出操作者：${released.out}`);
  assert.equal(parsed.releasedCleanup?.mergedTip, mergedTip, `结果对象应带出被解除的合回提交：${released.out}`);
  assert.equal(f_recordOrNull()?.cleanup, undefined, '解除后清理记录应消失');
});

/**
 * 场景：SC-04 解除后可以重新认领，复用原工作区，工作区里未交付的改动不丢失。
 * 输入：【命令】走到自举死锁现场；【文件】工作区里留有待继续开发的改动（未提交）；人工解除清理记录；另一会话 atb claim <ID> --by w2。
 * 预期：认领成功，条目回到开发中并由 w2 持有；工作区路径与解除前相同、状态为在途；工作区已同步 dev（dev 提交是工作区当前提交的祖先）；
 *       未提交的改动原样保留且仍是未提交形态。
 * 单号：BUG-20261204-004（EXPECT-02）。
 */
test('SC-04 解除后可以重新认领并复用原工作区', async function testClaimReusesWorktreeAfterRelease(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const scene = await f_reachDeadlock(t, agent, git, calls);
  const { worktree, devTip } = scene;
  // 操作前基线：认领被清理记录挡住（自举死锁）
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：复验失败后工作区应是已合回待处理');
  const blocked = await agent.run(['claim', f_ID, '--by', 'w2']);
  assert.ok((blocked.out + blocked.err).includes(f_DEADLOCK_HINT), `前置：解除前认领应被清理记录拒绝：${blocked.out}${blocked.err}`);
  // 输入：工作区里留有待继续开发的改动；人工解除清理记录
  f_write(worktree.path, 'src/fix.js', 'export const fix = 2;\n');
  const released = await f_releaseByHuman();
  assert.equal(released.code, 0, `前置：人工应能解除清理记录：${released.out}${released.err}`);

  // 输入：另一会话重新认领
  const claim = await agent.run(['claim', f_ID, '--by', 'w2']);
  const view = await f_worktreeOf(agent, f_ID);

  // 预期 1：认领成功，条目回到开发中
  assert.equal(claim.code, 0, `解除后应允许重新认领：${claim.out}${claim.err}`);
  assert.equal(f_state(f_ID).status, 'in-progress', '重新认领后条目应回到开发中');
  assert.equal(f_state(f_ID).owner, 'w2', '条目应由重新认领的会话持有');

  // 预期 2：复用原工作区——路径不变、状态在途
  assert.equal(view?.path, worktree.path, '重新认领应复用原工作区（路径不变）');
  assert.equal(view?.state, 'active', '重新认领后工作区应是在途状态');

  // 预期 3：工作区已同步 dev，未提交的改动原样保留
  assert.equal(f_git(worktree.path, ['merge-base', '--is-ancestor', devTip, 'HEAD']).status, 0, '重新认领应把 dev 最新提交同步进工作区');
  assert.equal(fs.readFileSync(path.join(worktree.path, 'src/fix.js'), 'utf8'), 'export const fix = 2;\n', '工作区里未交付的改动不应丢失');
  assert.match(f_git(worktree.path, ['status', '--porcelain', '-uall']).stdout, /src\/fix\.js/, '未交付的改动应保持未提交形态');
});

/**
 * 场景：SC-05 解除后重新开发并上报，修复经正常收口进入 dev，工作区与临时分支清理完成。
 * 输入：【命令】走到自举死锁现场；人工解除清理记录；w2 认领；【文件】在工作区写入修复 src/fix.js；
 *       主工作区第二轮复验起关联用例通过；atb report <ID>。
 * 预期：上报成功；dev 上出现一笔含 src/fix.js 的 fix 提交且内容是修复版；工作区目录、记录与工作分支清理；
 *       解除留痕不随工作区清理丢失；已提交测试报告的「合回后复验」一节记录新的合回提交且没有失败记录。
 * 单号：BUG-20261204-004（EXPECT-02）。
 */
test('SC-05 解除后重新开发并上报，修复经正常收口进入 dev', async function testFixLandsInDevAfterRelease(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const scene = await f_reachDeadlock(t, agent, git, calls);
  const { worktree } = scene;
  // 操作前基线：条目已合回、复验失败待处理
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：复验失败后工作区应是已合回待处理');
  const commitsBefore = f_commitsOf(git, f_ID);
  const released = await f_releaseByHuman();
  assert.equal(released.code, 0, `前置：人工应能解除清理记录：${released.out}${released.err}`);
  await agent.call(['claim', f_ID, '--by', 'w2']);

  // 输入：在工作区完成修复；修复进入 dev 之后，主工作区的关联用例改为通过
  f_write(worktree.path, 'src/fix.js', 'export const fix = 2;\n');
  f_controlCase(t, calls, { failInMain: () => false });
  const second = await agent.run(['report', f_ID, '--summary', '修正版自测通过', '--by', 'w2']);

  // 预期 1：收口成功，修复提交进入 dev
  assert.equal(second.code, 0, `解除后重新上报应能完成收口：${second.out}${second.err}`);
  assert.doesNotMatch(second.out + second.err, /复验[^\n]*(失败|未通过)|合回失败/, `重新上报不应再报收口失败：${second.out}${second.err}`);
  const landed = f_commitsOf(git, f_ID).slice(commitsBefore.length).filter((commit) => commit.paths.includes('src/fix.js'));
  assert.equal(landed.length, 1, `修复应恰好形成一笔提交进入 dev：${JSON.stringify(landed)}`);
  assert.match(landed[0].subject, new RegExp(`^fix: .+ ${f_ID}$`), `修复提交应是带本单号的业务组提交：${landed[0].subject}`);
  assert.equal(git.i_run(['show', 'HEAD:src/fix.js']).stdout, 'export const fix = 2;\n', 'dev 上的修复内容应是修复版');

  // 预期 2：工作区目录、记录与临时分支清理
  assert.equal(fs.existsSync(worktree.path), false, '收口完成后应删除工作区目录');
  assert.equal(f_recordOrNull(), null, '收口完成后应清理工作区记录');
  assert.equal(await f_worktreeOf(agent, f_ID), null, '收口完成后 atb show --json 不应再给出工作区');
  assert.equal(f_git(f_ROOT, ['rev-parse', '--verify', '--quiet', `refs/heads/${f_WORK_BRANCH}`]).status, 1, '收口完成后应删除工作分支');

  // 预期 3：解除留痕不随工作区清理丢失；新一轮合回后复验通过并留痕
  assert.equal(f_readJson(f_releasesFile(f_ID))?.releases?.length, 1, '工作区清理后解除留痕仍应保留');
  const report = git.i_run(['show', `HEAD:${f_REPORT_REL}`]).stdout;
  const section = report.slice(report.indexOf('合回后复验'));
  assert.ok(section.includes(landed[0].hash), '已提交测试报告的复验节应记录新的合回提交');
  assert.doesNotMatch(section, /复验失败/, '新一轮复验通过后报告的复验节不应带失败记录');
});

/**
 * 场景：SC-06 解除只动工作区记录，不代人工处理「待人工确认提交」：条目仍待测试时认领继续被挂起拦住。
 * 输入：【命令】上报（主工作区复验失败，条目停在待测试并带提交挂起）；人工解除清理记录；原认领人再次 atb claim；
 *       人工退回已计划后原认领人再 atb claim。
 * 预期：解除成功；条目仍是开发中（待测试），提交挂起仍是等待中；原认领人认领被拒并指向「待人工确认提交」；
 *       人工退回已计划后认领成功并复用原工作区。
 * 单号：BUG-20261204-004（EXPECT-02）。
 */
test('SC-06 解除不绕过待人工确认提交', async function testReleaseDoesNotBypassCommitConfirm(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const scene = await f_reachDeadlock(t, agent, git, calls, { toPlanned: false });
  const { worktree } = scene;
  const confirmState = () => f_readJson(f_confirmFile).items?.[f_ID]?.state;
  // 操作前基线：合回落账后条目为已合入（REQ-20261215-003），带等待中的提交挂起
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：复验失败后工作区应是已合回待处理');
  assert.equal(confirmState(), 'waiting', '前置：上报复验失败后应有等待中的提交挂起');

  // 输入：人工解除清理记录
  const released = await f_releaseByHuman();

  // 预期 1：解除成功，只动工作区记录（条目保持已合入，REQ-20261215-003）
  assert.equal(released.code, 0, `人工应能解除清理记录：${released.out}${released.err}`);
  assert.equal(f_recordOrNull()?.cleanup, undefined, '解除后清理记录应消失');
  assert.equal(f_state(f_ID).status, 'merged', '解除不应改变条目状态（保持已合入，REQ-20261215-003）');
  assert.equal(confirmState(), 'waiting', '解除不得代人工处理待人工确认提交');

  // 输入：原认领人再次认领
  const blocked = await agent.run(['claim', f_ID, '--by', 'w1']);

  // 预期 2：仍被拦住（REQ-20261215-003：已合入条目认领被拒——先于提交挂起检查，拦截口径更强）
  assert.notEqual(blocked.code, 0, `提交挂起未处理前不得再次认领：${blocked.out}${blocked.err}`);
  assert.match(blocked.out + blocked.err, /已合入|待人工确认提交/, `应说明已合入或指向待人工确认提交：${blocked.out}${blocked.err}`);

  // 输入：条目回到已计划后原认领人再认领——人工退回已计划被 REQ-20261210-002 拦截（条目已合入，
  // 决定① SC-2），由夹具按人工退回的清理口径构造，等待中的提交挂起按退回作废口径一并作废
  f_seedPlannedForReclaim();
  const claim = await agent.run(['claim', f_ID, '--by', 'w1']);

  // 预期 3：认领成功并复用原工作区
  assert.equal(claim.code, 0, `退回已计划后应能认领：${claim.out}${claim.err}`);
  assert.equal((await f_worktreeOf(agent, f_ID))?.path, worktree.path, '认领应复用原工作区');
});

/**
 * 场景：SC-07 Agent 在终端执行解除命令被守卫拦截；同一现场人工执行可以解除。
 * 输入：【命令】走到自举死锁现场；模拟 Agent 执行 atb worktree-cleanup <ID> --release --reason "…" --by agent-1；
 *       对照：人工终端执行同一形态的命令（操作者 human-ops）。
 * 预期：Agent 的命令被守卫拦截（没有执行），原因说明 Agent 不能解除清理记录、须由人工在 Status Board 或终端操作；
 *       清理记录原样保留；人工执行后清理记录消失，留痕的操作者是人工。
 * 单号：BUG-20261204-004（EXPECT-03）。
 */
test('SC-07 Agent 执行解除命令被守卫拦截，人工可解除', async function testAgentReleaseCommandIsBlocked(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const scene = await f_reachDeadlock(t, agent, git, calls);
  // 操作前基线：条目已合回、复验失败待处理
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：复验失败后工作区应是已合回待处理');
  const before = f_recordOrNull();

  // 输入：Agent 在终端执行解除命令
  const attempt = await agent.run(['worktree-cleanup', f_ID, '--release', '--reason', f_RELEASE_REASON, '--by', 'agent-1']);

  // 预期 1：守卫拦截，说明仅限人工并指向看板
  assert.equal(attempt.blocked, true, `Agent 不得执行解除清理记录：${attempt.out || ''}${attempt.err || ''}`);
  assert.match(attempt.reason, /Agent 不能.*解除清理记录/, `拦截原因应说明 Agent 不能解除清理记录：${attempt.reason}`);
  assert.match(attempt.reason, /Status Board/, `拦截原因应指向看板的人工入口：${attempt.reason}`);

  // 预期 2：清理记录原样保留，没有留痕
  assert.deepEqual(f_recordOrNull()?.cleanup, before.cleanup, 'Agent 被拦截时清理记录不得被解除');
  assert.equal(fs.existsSync(f_releasesFile(f_ID)), false, 'Agent 被拦截时不得写解除留痕');

  // 对照：人工终端执行同一形态的命令
  const released = await f_releaseByHuman();

  // 预期 3：人工可以解除，留痕的操作者是人工
  assert.equal(released.code, 0, `人工应能解除清理记录：${released.out}${released.err}`);
  assert.equal(f_recordOrNull()?.cleanup, undefined, '人工解除后清理记录应消失');
  assert.equal(f_recordOrNull()?.releasedCleanup?.by, 'human-ops', '解除留痕的操作者应是人工');
});

/**
 * 场景：SC-08 Agent 用 HTTP 直接调用看板的解除接口被守卫拦截，只读查询不受影响。
 * 输入：【命令】走到自举死锁现场；按 hooks.json 的声明调起守卫，工具输入分别是
 *       curl -X POST http://127.0.0.1:7736/api/item/<ID>/worktree-cleanup/release 与同前缀的只读 GET。
 * 预期：POST 被拦截（退出码 2），原因说明 Agent 不能经 HTTP 调用解除清理记录接口；只读 GET 放行（退出码 0）。
 * 单号：BUG-20261204-004（EXPECT-03）。
 */
test('SC-08 Agent 经 HTTP 调用解除接口被守卫拦截', async function testAgentReleaseHttpIsBlocked(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const scene = await f_reachDeadlock(t, agent, git, calls);
  // 操作前基线：条目已合回、复验失败待处理
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：复验失败后工作区应是已合回待处理');
  const endpoint = `http://127.0.0.1:7736/api/item/${f_ID}/worktree-cleanup/release`;

  // 输入：Agent 用 curl 直接调用解除接口
  const post = await f_guardVerdict('Bash', { command: `curl -s -X POST ${endpoint} -H 'content-type: application/json' -d '{"reason":"${f_RELEASE_REASON}"}'` }, f_ROOT);

  // 预期 1：拦截并说明原因
  assert.equal(post.blocked, true, `守卫应拦截 Agent 经 HTTP 调用解除接口（退出码 ${post.code}）：${post.reason}`);
  assert.match(post.reason, /Agent 不能.*解除清理记录/, `拦截原因应说明 Agent 不能调用解除清理记录接口：${post.reason}`);

  // 对照：只读查询同一接口前缀
  const read = await f_guardVerdict('Bash', { command: `curl -s http://127.0.0.1:7736/api/item/${f_ID}` }, f_ROOT);

  // 预期 2：只读查询放行
  assert.equal(read.blocked, false, `只读查询不应被守卫拦截：${read.reason}`);
});

/**
 * 场景：SC-09 被挡住的三处提示都指向解除入口：认领被清理记录拒绝、普通重试与 --at-current 复验失败。
 * 输入：【命令】走到自举死锁现场；另一会话 atb claim；人工终端 atb worktree-cleanup <ID>（普通重试）与 --at-current（复验仍失败）。
 * 预期：三处都以非 0 退出，输出在原有指引之外给出解除命令 atb worktree-cleanup <ID> --release --reason 并提到「解除清理记录」；
 *       --at-current 带 --json 时 reason 仍以「已合回，复验失败」开头（提示只加在人读的输出里）；清理记录不变。
 * 单号：BUG-20261204-004（EXPECT-04）。
 */
test('SC-09 认领被拒与复验失败的提示都指向解除入口', async function testBlockedEntriesPointToRelease(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const scene = await f_reachDeadlock(t, agent, git, calls);
  const { worktree } = scene;
  // 操作前基线：条目已合回、复验失败待处理，修复不在 dev 上
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：复验失败后工作区应是已合回待处理');
  const before = f_recordOrNull();
  const human = i_createHumanTerminal({ projectRoot: f_ROOT });

  // 输入：另一会话认领
  const claim = await agent.run(['claim', f_ID, '--by', 'w2']);
  const claimText = claim.out + claim.err;

  // 预期 1：认领被拒，提示给出解除入口
  assert.notEqual(claim.code, 0, `清理记录未处理前认领应继续被拒：${claimText}`);
  assert.ok(claimText.includes(f_DEADLOCK_HINT), `应说明被待清理记录挡住：${claimText}`);
  assert.ok(claimText.includes(f_RELEASE_COMMAND), `认领提示应给出解除命令：${claimText}`);
  assert.ok(claimText.includes('解除清理记录'), `认领提示应提到看板的解除入口：${claimText}`);

  // 输入：普通重试（dev 已前进）
  const retry = await human.run(['worktree-cleanup', f_ID]);
  const retryText = retry.out + retry.err;

  // 预期 2：普通重试被拒，提示给出解除入口
  assert.notEqual(retry.code, 0, `dev 已前进时普通重试应继续被拒：${retryText}`);
  assert.ok(retryText.includes(f_RELEASE_COMMAND), `普通重试的提示应给出解除命令：${retryText}`);
  assert.ok(retryText.includes('解除清理记录'), `普通重试的提示应提到看板的解除入口：${retryText}`);

  // 输入：在当前 dev 上重新复验（修复不在 dev，仍然失败）
  const reverify = await human.run(['worktree-cleanup', f_ID, '--at-current', '--json']);
  const reverifyText = reverify.out + reverify.err;

  // 预期 3：复验失败的输出带解除入口；--json 的 reason 仍是复验失败本身
  assert.notEqual(reverify.code, 0, `修复不在 dev 时重新复验应继续失败：${reverifyText}`);
  assert.ok(reverifyText.includes(f_RELEASE_COMMAND), `重新复验失败的输出应给出解除命令：${reverifyText}`);
  assert.match(f_parseJsonOrNull(reverify.out)?.reason || '', /^已合回，复验失败：/, `--json 的 reason 应仍是复验失败原因：${reverify.out}`);

  // 预期 4：清理记录与目录不变
  assert.equal(f_recordOrNull()?.cleanup?.mergedTip, before.cleanup.mergedTip, '这些尝试都不得解除清理记录');
  assert.equal(f_recordOrNull()?.releasedCleanup, undefined, '这些尝试都不得写解除留痕');
  assert.equal(fs.existsSync(worktree.path), true, '这些尝试都不得删除工作区目录');
});

/**
 * 场景：SC-10 已合回待清理的工作区不被停放弄乱：对已合入条目，触发停放的入口（hold declare）
 * 按 REQ-20261215-003 SPEC-13 整体拒绝，工作区记录原样保留。
 * 输入：【命令】上报（主工作区复验失败，工作区里留有不随收口提交的退回文件）；持有人 atb hold declare。
 * 预期：声明被拒并说明条目已合入；工作区记录仍是已合回待处理、原因仍是复验失败；工作区当前提交仍等于
 *       清理记录登记的提交；退回文件仍是未提交形态；没有建立书签分支；atb show --json 仍显示 cleanup-pending。
 * 单号：BUG-20261204-004（EXPECT-06；声明拒绝口径随 REQ-20261215-003）。
 */
test('SC-10 已合回待清理的工作区不再被停放', async function testParkLeavesMergedWorktreeUntouched(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const scene = await f_reachDeadlock(t, agent, git, calls, { toPlanned: false, returnedBystander: true });
  const before = f_recordOrNull();
  const worktreePath = before?.path;
  const workTip = before?.cleanup?.workTip;
  // 操作前基线：条目已合回、复验失败待处理；根目录草稿以未提交形态留在工作区
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：复验失败后工作区应是已合回待处理');
  assert.equal(typeof workTip, 'string', '前置：清理记录应登记整理后的提交');
  assert.equal(f_git(worktreePath, ['rev-parse', 'HEAD']).stdout.trim(), workTip, '前置：上报后工作区当前提交应等于整理后的提交');
  assert.match(f_git(worktreePath, ['status', '--porcelain', '-uall']).stdout, /REQ-20261008-002\/design\.md/, '前置：退回文件应以未提交形态留在工作区');

  // 输入：持有人声明待人工决策（REQ-20261215-003 SPEC-13：已合入条目该入口整体拒绝）
  const declared = await agent.run(['hold', 'declare', f_ID, '--question', '复验失败的修复是否重新开发', '--reason', '修复不在 dev 上', '--by', 'w1']);
  assert.notEqual(declared.code, 0, `已合入条目的暂停声明应被拒绝：${declared.out}${declared.err}`);
  assert.match(declared.out + declared.err, /已合入/, '拒绝文案应说明条目已合入');

  // 预期 1：工作区未被触碰——状态、原因、当前提交、草稿形态都不变，也没有书签
  const after = f_recordOrNull();
  assert.equal(after?.state, 'cleanup-pending', '已合回待清理的工作区不应被改成已停放');
  assert.equal(after?.reason, before?.reason, '已合回待清理的工作区原因应保持为复验失败原因');
  assert.equal(f_git(worktreePath, ['rev-parse', 'HEAD']).stdout.trim(), workTip, '被拒的声明不得在工作分支上追加提交');
  assert.match(f_git(worktreePath, ['status', '--porcelain', '-uall']).stdout, /REQ-20261008-002\/design\.md/, '退回文件应仍是未提交形态');
  assert.equal(after?.bookmark, before?.bookmark, '已合回待清理的工作区不应建立书签分支');
  // 预期 2：产品接口仍按「已合回待处理」呈现
  assert.equal((await f_worktreeOf(agent, f_ID))?.state, 'cleanup-pending', 'atb show --json 应仍显示已合回待处理');
});

// ---------- QA 补充用例（2026-12-06）：对照规格补缺口 + 头脑风暴补路径分支 ----------

// 私有：目录存在且确实是目录时删除（用例清理兜底；成功解除后同一位置会变成账本文件，不能误删）。
function f_removeDirIfPresent(dir) {
  if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) fs.rmdirSync(dir);
}

// 私有：解除后的第二轮——另一会话认领、写入修复并上报，主工作区关联用例仍失败，条目再次停在
// 「已合回待处理」。用于验证「解除 → 重新开发 → 上报」可以循环，以及同一条目多次解除的留痕。
async function f_failAgainAfterRelease(t, agent, git, calls, worktree) {
  const claimed = await agent.run(['claim', f_ID, '--by', 'w2']);
  assert.equal(claimed.code, 0, `前置：解除后应能重新认领：${claimed.out}${claimed.err}`);
  f_write(worktree, 'src/fix.js', 'export const fix = 2;\n');
  f_controlCase(t, calls, { failInMain: () => true });
  const second = await agent.run(['report', f_ID, '--summary', '第二轮自测通过', '--by', 'w2']);
  const record = f_recordOrNull();
  return { second, mergedTip: record?.cleanup?.mergedTip, state: record?.state };
}

/**
 * 场景：SC-15 解除原因恰好 200 字（含非 BMP 字符）并带首尾空白时可以解除。
 * 输入：【命令】走到自举死锁现场；人工终端执行 --release --reason "<两个空格>🙂×200<两个空格>" --by human-ops --json。
 * 预期：退出码 0；留痕里的原因去掉首尾空白后恰为 200 个字符；清理记录消失；账本追加一条；工作区目录保留。
 * 单号：BUG-20261204-004（EXPECT-01）。
 */
test('SC-15 解除原因恰好 200 字并可带首尾空白', async function testReleaseAcceptsReasonOfExactLimit(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const scene = await f_reachDeadlock(t, agent, git, calls);
  const { worktree } = scene;
  // 操作前基线：条目已合回、复验失败待处理
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：复验失败后工作区应是已合回待处理');

  // 输入：首尾空白 + 恰好 200 个表情（非 BMP 字符，每个占两个 UTF-16 单元）
  const exact = '🙂'.repeat(200);
  const released = await i_createHumanTerminal({ projectRoot: f_ROOT })
    .run(['worktree-cleanup', f_ID, '--release', '--reason', `  ${exact}  `, '--by', 'human-ops', '--json']);

  // 预期：解除成功，留痕原因去掉首尾空白
  assert.equal(released.code, 0, `恰好 200 字的原因应能解除清理记录：${released.out}${released.err}`);
  assert.equal(f_parseJsonOrNull(released.out)?.releasedCleanup?.reason, exact, `结果对象里的原因应是去掉首尾空白后的 200 个字符：${released.out}`);
  assert.equal(f_recordOrNull()?.releasedCleanup?.reason, exact, '工作区记录里的原因应是去掉首尾空白后的 200 个字符');
  assert.equal(f_recordOrNull()?.cleanup, undefined, '解除后清理记录应消失');
  assert.equal(f_recordOrNull()?.state, 'parked', '解除后工作区记录应变为已停放');
  assert.equal(f_readJson(f_releasesFile(f_ID))?.releases?.length, 1, '运行数据里应追加一条解除留痕');
  assert.equal(fs.existsSync(worktree.path), true, '解除应保留工作区目录');
});

/**
 * 场景：SC-16 解除原因超过 200 字时被拒且现场不变。
 * 输入：【命令】走到自举死锁现场；人工终端执行 --release --reason <201 个汉字> --by human-ops。
 * 预期：非 0 退出，按规格提示「必须说明原因（≤200 字）」并给出完整解除命令；清理记录、留痕、提交、工作区目录都不变；
 *       不运行关联用例。
 * 单号：BUG-20261204-004（EXPECT-01）。
 */
test('SC-16 解除原因超过 200 字时拒绝且现场不变', async function testReleaseRejectsTooLongReason(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const scene = await f_reachDeadlock(t, agent, git, calls);
  const { worktree, devTip } = scene;
  // 操作前基线：条目已合回、复验失败待处理
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：复验失败后工作区应是已合回待处理');
  const before = f_recordOrNull();
  const commitsBefore = f_commitsOf(git, f_ID);
  const runsBefore = calls.length;

  // 输入：201 个汉字
  const rejected = await i_createHumanTerminal({ projectRoot: f_ROOT })
    .run(['worktree-cleanup', f_ID, '--release', '--reason', `${'修'.repeat(200)}多`, '--by', 'human-ops']);
  const rejectedText = rejected.out + rejected.err;

  // 预期：拒绝，提示与规格一致，现场不变
  assert.notEqual(rejected.code, 0, `超过 200 字的原因不得解除清理记录：${rejectedText}`);
  assert.match(rejectedText, /必须说明原因/, `原因过长时应按规格提示「必须说明原因（≤200 字）」：${rejectedText}`);
  assert.ok(rejectedText.includes(f_RELEASE_COMMAND), `原因过长时应给出完整的解除命令：${rejectedText}`);
  assert.deepEqual(f_recordOrNull(), before, '原因过长被拒时工作区记录不得改写');
  assert.equal(fs.existsSync(f_releasesFile(f_ID)), false, '原因过长被拒时不得写解除留痕账本');
  assert.deepEqual(f_commitsOf(git, f_ID), commitsBefore, '原因过长被拒时不得新增或改写本单提交');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devTip, '原因过长被拒时不得改动 dev');
  assert.equal(fs.existsSync(worktree.path), true, '原因过长被拒时工作区目录不变');
  assert.equal(calls.length, runsBefore, '原因过长被拒时不得运行关联用例');
});

/**
 * 场景：SC-17 没有清理记录与重复解除都被拒绝，不重复留痕、现场不变。
 * 输入：【命令】条目尚未认领（没有工作区记录）时人工执行解除；走到自举死锁现场后人工解除两次。
 * 预期：没有清理记录与重复解除都非 0 退出并提示「该条目没有待重试的合回清理」；不写留痕；重复解除时工作区记录、
 *       留痕账本（仍 1 条）、工作区目录、工作分支、本单提交与 dev 都不变；不运行关联用例。
 * 单号：BUG-20261204-004（EXPECT-01）。
 */
test('SC-17 没有清理记录与重复解除都被拒绝', async function testReleaseIsRejectedWhenNothingToRelease(t) {
  const { agent, git } = f_world(t);
  const human = i_createHumanTerminal({ projectRoot: f_ROOT });

  // 输入：条目还没认领过（没有工作区记录）时解除
  const none = await human.run(f_RELEASE_ARGS);
  // 预期 1：拒绝，沿用现有提示，不写留痕
  assert.notEqual(none.code, 0, `没有清理记录时不得解除：${none.out}${none.err}`);
  assert.ok((none.out + none.err).includes('该条目没有待重试的合回清理'), `应沿用「没有待重试的合回清理」提示：${none.out}${none.err}`);
  assert.equal(fs.existsSync(f_releasesFile(f_ID)), false, '没有清理记录时不得写解除留痕账本');
  assert.equal(f_state(f_ID).status, 'planned', '被拒时条目状态不变');

  const calls = [];
  const scene = await f_reachDeadlock(t, agent, git, calls);
  const { worktree, devTip } = scene;
  // 操作前基线：条目已合回、复验失败待处理
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：复验失败后工作区应是已合回待处理');
  const first = await f_releaseByHuman();
  assert.equal(first.code, 0, `前置：人工应能解除清理记录：${first.out}${first.err}`);
  const afterFirst = f_recordOrNull();
  const commitsAfterFirst = f_commitsOf(git, f_ID);
  const runsBefore = calls.length;

  // 输入：同一条目再解除一次
  const again = await f_releaseByHuman();
  // 预期 2：重复解除被拒，留痕不重复，现场不变
  assert.notEqual(again.code, 0, `清理记录已解除后不得重复解除：${again.out}${again.err}`);
  assert.ok((again.out + again.err).includes('该条目没有待重试的合回清理'), `重复解除应沿用「没有待重试的合回清理」提示：${again.out}${again.err}`);
  assert.deepEqual(f_recordOrNull(), afterFirst, '重复解除被拒时工作区记录不得改写');
  assert.equal(f_readJson(f_releasesFile(f_ID))?.releases?.length, 1, '重复解除不得追加留痕');
  assert.deepEqual(f_commitsOf(git, f_ID), commitsAfterFirst, '重复解除不得新增或改写本单提交');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devTip, '重复解除不得改动 dev');
  assert.equal(fs.existsSync(worktree.path), true, '重复解除不得删除工作区目录');
  assert.equal(f_git(f_ROOT, ['rev-parse', '--verify', '--quiet', `refs/heads/${f_WORK_BRANCH}`]).status, 0, '重复解除不得删除工作分支');
  assert.equal(calls.length, runsBefore, '重复解除不得运行关联用例');
});

/**
 * 场景：SC-18 不带 --by、或 --by 只有空白时，留痕的操作者取当前会话名（与 atb status 等命令同口径）。
 * 输入：【环境】当前会话标识为 qa-session-018；【命令】走到自举死锁现场；人工终端执行带纯空白 --by 的解除；
 *       第二轮上报复验再次失败后，人工终端执行不带 --by 的解除。
 * 预期：两次都解除成功；工作区记录、留痕账本、--json 结果里的操作者都是当前会话名；不带 --by 时人读回显同样带出该操作者。
 * 单号：BUG-20261204-004（EXPECT-01）。
 */
test('SC-18 不带操作者或操作者只有空白时留痕记当前会话名', async function testReleaseOperatorDefaultsToSession(t) {
  const previous = process.env.ZCODE_SESSION_ID;
  process.env.ZCODE_SESSION_ID = 'qa-session-018';
  t.after(() => {
    if (previous === undefined) delete process.env.ZCODE_SESSION_ID;
    else process.env.ZCODE_SESSION_ID = previous;
  });
  const { agent, git } = f_world(t);
  const calls = [];
  const scene = await f_reachDeadlock(t, agent, git, calls);
  const { worktree } = scene;
  // 操作前基线：条目已合回、复验失败待处理
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：复验失败后工作区应是已合回待处理');

  // 输入：--by 只有空白
  const blank = await i_createHumanTerminal({ projectRoot: f_ROOT })
    .run(['worktree-cleanup', f_ID, '--release', '--reason', f_RELEASE_REASON, '--by', '   ', '--json']);
  // 预期 1：解除成功，操作者是当前会话名而不是空白
  assert.equal(blank.code, 0, `操作者只有空白时应能解除清理记录：${blank.out}${blank.err}`);
  assert.equal(f_parseJsonOrNull(blank.out)?.releasedCleanup?.by, 'qa-session-018', `结果对象的操作者应是当前会话名：${blank.out}`);
  assert.equal(f_recordOrNull()?.releasedCleanup?.by, 'qa-session-018', '工作区记录的操作者应是当前会话名');
  assert.equal(f_readJson(f_releasesFile(f_ID))?.releases?.[0]?.by, 'qa-session-018', '留痕账本的操作者应是当前会话名');

  // 输入：第二轮上报复验再次失败后，不带 --by 解除
  const round = await f_failAgainAfterRelease(t, agent, git, calls, worktree.path);
  assert.equal(round.state, 'cleanup-pending', `前置：第二轮复验失败后应再次停在已合回待处理：${round.second.out}${round.second.err}`);
  const released = await i_createHumanTerminal({ projectRoot: f_ROOT })
    .run(['worktree-cleanup', f_ID, '--release', '--reason', f_RELEASE_REASON]);
  // 预期 2：操作者仍是当前会话名，人读回显同样带出
  assert.equal(released.code, 0, `不带操作者时应能解除清理记录：${released.out}${released.err}`);
  assert.equal(f_recordOrNull()?.releasedCleanup?.by, 'qa-session-018', '工作区记录的操作者应是当前会话名');
  assert.ok(released.out.includes('操作者 qa-session-018'), `成功提示应带出操作者：${released.out}`);
  assert.deepEqual(f_readJson(f_releasesFile(f_ID))?.releases?.map((entry) => entry.by), ['qa-session-018', 'qa-session-018'], '账本应逐次追加两条留痕');
});

/**
 * 场景：SC-19 解除后重新开发上报、复验再次失败时，可以再次解除，留痕逐次追加并各自记下当时的合回提交。
 * 输入：【命令】走到自举死锁现场；人工解除；w2 认领、写入修复、上报（主工作区复验仍失败）；人工再解除。
 * 预期：第二轮上报后工作区再次停在已合回待处理，合回提交与第一次不同；再次解除成功；账本共两条，顺序为先旧后新，
 *       第二条记下第二轮的合回提交；记录里的 releasedCleanup 是最新一次；工作区目录保留。
 * 单号：BUG-20261204-004（EXPECT-01、EXPECT-02）。
 */
test('SC-19 复验再次失败后可再次解除且留痕逐次追加', async function testReleaseAppendsTraceAcrossRounds(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const scene = await f_reachDeadlock(t, agent, git, calls);
  const { worktree, mergedTip } = scene;
  // 操作前基线：条目已合回、复验失败待处理
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：复验失败后工作区应是已合回待处理');

  // 输入：人工解除，第二轮开发上报复验再次失败，再解除
  const first = await f_releaseByHuman();
  assert.equal(first.code, 0, `前置：人工应能解除清理记录：${first.out}${first.err}`);
  const round = await f_failAgainAfterRelease(t, agent, git, calls, worktree.path);
  const second = await i_createHumanTerminal({ projectRoot: f_ROOT })
    .run(['worktree-cleanup', f_ID, '--release', '--reason', '第二轮修复仍需重新开发', '--by', 'human-ops']);

  // 预期 1：第二轮再次停在已合回待处理，合回提交是新的一笔
  assert.equal(round.state, 'cleanup-pending', `第二轮复验失败后应再次停在已合回待处理：${round.second.out}${round.second.err}`);
  assert.notEqual(round.mergedTip, mergedTip, '第二轮的合回提交应与第一次不同');

  // 预期 2：再次解除成功，账本逐次追加
  assert.equal(second.code, 0, `复验再次失败后应能再次解除：${second.out}${second.err}`);
  const ledger = f_readJson(f_releasesFile(f_ID))?.releases;
  assert.equal(ledger?.length, 2, '账本应有两条解除留痕');
  assert.deepEqual(ledger?.map((entry) => entry.mergedTip), [mergedTip, round.mergedTip], '两条留痕应按先后记下各自被解除的合回提交');
  assert.equal(f_recordOrNull()?.releasedCleanup?.reason, '第二轮修复仍需重新开发', '记录里应保留最新一次的解除留痕');
  assert.equal(f_recordOrNull()?.cleanup, undefined, '再次解除后清理记录应消失');
  assert.equal(fs.existsSync(worktree.path), true, '再次解除应保留工作区目录');
});

/**
 * 场景：SC-20 解除留痕账本写不进去时整次解除失败并回滚：清理记录原样保留，不留下半截结果。
 * 输入：【文件】解除留痕账本的位置被一个同名目录占着（写入必失败）；【命令】人工执行解除；移走该目录后再执行。
 * 预期：第一次非 0 退出，工作区记录与清理记录逐字不变、不写 releasedCleanup；移走目录后解除成功，账本恰有一条；
 *       期间不新增提交、不运行关联用例。
 * 单号：BUG-20261204-004（EXPECT-01）。
 */
test('SC-20 解除留痕账本写入失败时解除失败且现场可重试', async function testReleaseFailsCleanlyWhenLedgerCannotBeWritten(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const scene = await f_reachDeadlock(t, agent, git, calls);
  const { worktree, devTip } = scene;
  // 操作前基线：条目已合回、复验失败待处理
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：复验失败后工作区应是已合回待处理');
  const before = f_recordOrNull();
  const rawBefore = fs.readFileSync(f_worktreeFile(f_ID), 'utf8');
  const commitsBefore = f_commitsOf(git, f_ID);
  const runsBefore = calls.length;

  // 输入：账本位置被同名目录占用
  const ledgerDir = f_releasesFile(f_ID);
  fs.mkdirSync(ledgerDir);
  t.after(() => f_removeDirIfPresent(ledgerDir));
  const failed = await f_releaseByHuman();
  const failedText = failed.out + failed.err;

  // 预期 1：解除失败并如实报错，记录逐字不变（回滚）
  assert.notEqual(failed.code, 0, `留痕账本写不进去时不得报告解除成功：${failedText}`);
  assert.equal(fs.readFileSync(f_worktreeFile(f_ID), 'utf8'), rawBefore, '解除失败时工作区记录不得留下半截改动');
  assert.equal(f_recordOrNull()?.state, 'cleanup-pending', '解除失败后条目仍应是已合回待处理');
  assert.equal(f_recordOrNull()?.releasedCleanup, undefined, '解除失败时不得写 releasedCleanup');
  assert.deepEqual(f_commitsOf(git, f_ID), commitsBefore, '解除失败时不得新增或改写本单提交');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devTip, '解除失败时不得改动 dev');
  assert.equal(calls.length, runsBefore, '解除失败时不得运行关联用例');

  // 输入：障碍移走后重试
  fs.rmdirSync(ledgerDir);
  const released = await f_releaseByHuman();
  // 预期 2：重试成功，账本恰有一条
  assert.equal(released.code, 0, `障碍移走后应能解除清理记录：${released.out}${released.err}`);
  assert.equal(f_recordOrNull()?.cleanup, undefined, '重试成功后清理记录应消失');
  assert.equal(f_readJson(f_releasesFile(f_ID))?.releases?.length, 1, '重试成功后账本应恰有一条留痕');
  assert.equal(fs.existsSync(worktree.path), true, '解除应保留工作区目录');
});

/**
 * 场景：SC-21 解除命令的编号不合法、条目不存在或没给编号时被拒，不写任何留痕。
 * 输入：【命令】人工终端分别执行 atb worktree-cleanup <不存在的编号> --release --reason …、
 *       atb worktree-cleanup <格式不合法的编号> --release --reason …、atb worktree-cleanup --release --reason …。
 * 预期：三次都非 0 退出；运行数据里不出现任何解除留痕账本；条目状态不变。
 * 单号：BUG-20261204-004（EXPECT-01）。
 */
test('SC-21 解除命令编号缺失、不存在或不合法时被拒', async function testReleaseRejectsMissingOrUnknownItem(t) {
  f_world(t);
  const human = i_createHumanTerminal({ projectRoot: f_ROOT });
  const runsDir = `${f_BOARD}/runtime/workspaces`;
  // 三种编号：存在但不属于任何条目、格式不合法、没有给
  const ids = ['BUG-20990101-999', 'not-an-id', ''];
  for (const id of ids) {
    const rejected = await human.run(['worktree-cleanup', ...(id ? [id] : []), '--release', '--reason', f_RELEASE_REASON]);
    assert.notEqual(rejected.code, 0, `编号「${id || '（缺省）'}」不应被解除：${rejected.out}${rejected.err}`);
  }
  const ledgers = fs.existsSync(runsDir) ? fs.readdirSync(runsDir).filter((name) => name.endsWith('.releases.json')) : [];
  assert.deepEqual(ledgers, [], '编号有误时不得写任何解除留痕账本');
  assert.equal(f_state(f_ID).status, 'planned', '编号有误时条目状态不变');
});

/**
 * 场景：SC-22 旧版本留下的「已停放但仍有清理记录」经命令行解除：解除前按收口待处理呈现，解除后可重新认领。
 * 输入：【命令】走到自举死锁现场；【文件】把工作区记录的状态字段手工改写为「已停放」；人工终端执行解除；
 *       另一会话 atb claim。
 * 预期：解除前 atb show --json 仍显示 cleanup-pending；解除成功，清理记录消失、状态已停放、带解除留痕与账本；
 *       工作区目录、工作分支、dev 不变；认领成功并复用原工作区。
 * 单号：BUG-20261204-004（EXPECT-01、EXPECT-05）。
 */
test('SC-22 旧版已停放记录可经命令行解除并重新认领', async function testLegacyParkedRecordReleasesFromCli(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const scene = await f_reachDeadlock(t, agent, git, calls);
  const { worktree, mergedTip, devTip } = scene;
  // 输入：模拟旧版本停放已合回工作区时写出的记录形态
  const worktreeTipBefore = f_git(worktree.path, ['rev-parse', 'HEAD']).stdout.trim();
  const legacy = { ...f_recordOrNull(), state: 'parked', reason: '旧版本停放时写下的原因' };
  fs.writeFileSync(f_worktreeFile(f_ID), JSON.stringify(legacy, null, 2));
  // 预期 1：解除前仍按收口待处理呈现
  assert.equal((await f_worktreeOf(agent, f_ID))?.state, 'cleanup-pending', '记录仍有清理记录时，atb show --json 应按已合回待处理呈现');

  // 输入：人工终端解除，另一会话认领
  const released = await f_releaseByHuman();
  // 认领会改写工作区记录（状态与原因回到在途），解除后的记录与视图要在认领前读取
  const viewAfterRelease = await f_worktreeOf(agent, f_ID);
  const recordAfterRelease = f_recordOrNull();
  const branchTipAfterRelease = f_git(f_ROOT, ['rev-parse', `refs/heads/${f_WORK_BRANCH}`]).stdout.trim();
  const devAfterRelease = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const claim = await agent.run(['claim', f_ID, '--by', 'w2']);

  // 预期 2：解除成功，现场保留
  assert.equal(released.code, 0, `旧版记录应能经命令行解除：${released.out}${released.err}`);
  assert.equal(viewAfterRelease?.state, 'parked', '解除后 atb show --json 应显示已停放');
  assert.equal(viewAfterRelease?.verificationPending, undefined, '解除后不应再标记收口待复验');
  assert.equal(viewAfterRelease?.releasedCleanup?.mergedTip, mergedTip, '解除留痕应记下被解除的合回提交');
  assert.equal(recordAfterRelease?.state, 'parked', '解除后工作区记录应变为已停放');
  assert.equal(recordAfterRelease?.cleanup, undefined, '解除后清理记录应消失');
  assert.match(String(recordAfterRelease?.reason), /^清理记录已解除：/, '解除后记录的原因应说明清理记录已解除');
  assert.equal(f_readJson(f_releasesFile(f_ID))?.releases?.length, 1, '账本应有一条留痕');
  assert.equal(fs.existsSync(worktree.path), true, '解除应保留工作区目录');
  assert.equal(branchTipAfterRelease, worktreeTipBefore, '解除不得改动工作分支指向');
  assert.equal(devAfterRelease, devTip, '解除不得改动 dev');

  // 预期 3：认领成功并复用原工作区
  assert.equal(claim.code, 0, `解除后应能重新认领：${claim.out}${claim.err}`);
  assert.equal((await f_worktreeOf(agent, f_ID))?.path, worktree.path, '认领应复用原工作区');
});

/**
 * 场景：SC-23 持有人交回分析（会停放工作区的入口）时，已合回待清理的工作区不被停放。
 * 输入：【命令】上报（主工作区复验失败，工作区里留有不随收口提交的退回文件）；持有人 atb return-analysis。
 * 预期：交回分析本身成功（条目回到已接受）；工作区记录仍是已合回待处理、原因仍是复验失败；工作分支当前提交不变；
 *       退回文件仍是未提交形态；没有建立书签分支。
 * 单号：BUG-20261204-004（EXPECT-06）。
 */
test('SC-23 已合入条目交回分析被拒不触碰已合回待清理的工作区', async function testReturnToAnalysisLeavesMergedWorktreeUntouched(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const scene = await f_reachDeadlock(t, agent, git, calls, { toPlanned: false, returnedBystander: true });
  const before = f_recordOrNull();
  const worktreePath = before?.path;
  const workTip = before?.cleanup?.workTip;
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：复验失败后工作区应是已合回待处理');

  // 输入：持有人交回分析（REQ-20261215-003 SPEC-13：已合入条目该入口整体拒绝）
  const returned = await agent.run(['return-analysis', f_ID, '--reason', '怀疑登记用例的断言写错', '--by', 'w1']);

  // 预期：交回分析被拒并说明条目已合入；工作区未被触碰
  assert.notEqual(returned.code, 0, `已合入条目的交回分析应被拒绝：${returned.out}${returned.err}`);
  assert.match(returned.out + returned.err, /已合入/, '拒绝文案应说明条目已合入');
  assert.equal(f_state(f_ID).status, 'merged', '条目应保持已合入（REQ-20261215-003）');
  const after = f_recordOrNull();
  assert.equal(after?.state, 'cleanup-pending', '已合回待清理的工作区不应被改成已停放');
  assert.equal(after?.reason, before?.reason, '原因应保持为复验失败原因');
  assert.equal(f_git(worktreePath, ['rev-parse', 'HEAD']).stdout.trim(), workTip, '被拒的交回分析不得在工作分支上追加提交');
  assert.match(f_git(worktreePath, ['status', '--porcelain', '-uall']).stdout, /REQ-20261008-002\/design\.md/, '退回文件应仍是未提交形态');
  assert.equal(after?.bookmark, before?.bookmark, '已合回待清理的工作区不应建立书签分支');
});

/**
 * 场景：SC-24 人工把带清理记录的条目退回已接受被新规格拦截时，条目与已合回待清理的工作区现场零变化。
 * 输入：【命令】上报（主工作区复验失败，工作区里留有不随收口提交的退回文件）；人工终端 atb status <ID> accepted。
 * 预期：命令非 0 退出，错误说明条目已合入 dev 不能退回并指引「取消合入」（REQ-20261210-002 决定①，SC-2）；
 *       条目状态文件零变化（拦截在落盘之前）；工作区记录仍是已合回待处理、原因仍是复验失败；工作分支当前提交
 *       不变；退回文件仍是未提交形态；没有建立书签分支；atb show --json 仍显示已合回待处理。
 * 单号：BUG-20261204-004（EXPECT-06）；修订依据 REQ-20261210-002 SC-2 与拦截原子性。
 */
test('SC-24 人工退回已接受被拦截时条目与已合回工作区零变化', async function testReturnToAcceptedRejectedLeavesMergedWorktreeUntouched(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const scene = await f_reachDeadlock(t, agent, git, calls, { toPlanned: false, returnedBystander: true });
  const before = f_recordOrNull();
  const worktreePath = before?.path;
  const workTip = before?.cleanup?.workTip;
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：复验失败后工作区应是已合回待处理');
  const statusBefore = fs.readFileSync(f_statusFile(f_ID), 'utf8');

  // 输入：人工退回已接受（该入口原会停放工作区；新规格下已合入条目的人工退回在落盘前被拦截）
  const rejected = await i_createHumanTerminal({ projectRoot: f_ROOT }).run(['status', f_ID, 'accepted']);

  // 预期：拒绝且条目、工作区现场零变化
  assert.notEqual(rejected.code, 0, `已合入条目的人工退回已接受应被新规格拦截：${rejected.out}${rejected.err}`);
  assert.match(rejected.out + rejected.err, /已合入 dev，不能退回/, `拒绝原因应说明已合入不能退回：${rejected.out}${rejected.err}`);
  assert.ok((rejected.out + rejected.err).includes('取消合入'), `拒绝原因应指引「取消合入」：${rejected.out}${rejected.err}`);
  assert.equal(fs.readFileSync(f_statusFile(f_ID), 'utf8'), statusBefore, '被拒时条目状态文件应零变化（拦截在落盘之前）');
  const after = f_recordOrNull();
  assert.equal(after?.state, 'cleanup-pending', '被拒时工作区记录不应被改成已停放');
  assert.equal(after?.reason, before?.reason, '原因应保持为复验失败原因');
  assert.equal(f_git(worktreePath, ['rev-parse', 'HEAD']).stdout.trim(), workTip, '被拒时不得在工作分支上追加提交');
  assert.match(f_git(worktreePath, ['status', '--porcelain', '-uall']).stdout, /REQ-20261008-002\/design\.md/, '退回文件应仍是未提交形态');
  assert.equal(after?.bookmark, before?.bookmark, '被拒时不应建立书签分支');
  assert.equal((await f_worktreeOf(agent, f_ID))?.state, 'cleanup-pending', 'atb show --json 应仍显示已合回待处理');
});
