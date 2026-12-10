// BUG-20261129-008 合回复验失败后 dev 已前进，仍可在当前 dev 上重新复验的命令行黑盒用例：
// 认领 → 上报（合回后复验失败）→ dev 上出现修复提交 → atb worktree-cleanup <ID> --at-current 在当前提交上重新复验。
// atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的 bin 声明），Git 走内存 Git（支持 worktree），
// 项目数据只落 lite 内存卷。被测项目刻意使用不含 litenvi-node 的清单，工作区路径一律取自产品接口
//（atb show --json 的 worktree 字段）。复验用例与 lint 的进程结果只在外部命令边界控制，不替换任何业务步骤。
// REQ-20261210-002 修订（夹具构造口径）：上报收口真实合回 dev 后条目已合入，人工退回已计划被
// 新规格拦截（决定①，SC-2）——「条目回到已计划」改由夹具按人工退回的清理口径直接构造
//（f_seedPlannedForReclaim），被验证的复验、清理与认领守卫行为不变。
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
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-reverify-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261008-001';
const f_CASE_REL = 'scripts/tests/bin/example.test.mjs';
const f_ITEM_REL = `agent-team-board/data/requirements/${f_ID}`;
const f_REPORT_REL = `${f_ITEM_REL}/test-report.md`;
const f_FIX_JS = 'export const fix = 2;\n';
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：条目状态文件与工作区记录（运行数据始终在看板目录，不进工作区）。
const f_statusFile = (id) => `${f_BOARD}/runtime/status/${id}.json`;
const f_worktreeFile = (id) => `${f_BOARD}/runtime/workspaces/${id}.json`;

function f_readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function f_state(id) {
  return f_readJson(f_statusFile(id));
}

// 私有：条目夹具——文案刻意不含界面关键词，避免触发界面演示门槛。
function f_item(id) {
  const title = `重新复验示例 ${id}`;
  return {
    id,
    readme: `# ${id} ${title}\n\n## 背景\n\n这是一条用于验证合回后重新复验的示例需求，说明文字足够长。\n\n## 痛点\n\n合回后复验失败且 dev 已前进时没有办法重新复验，说明文字足够长。\n\n## 规格\n\n人工选定当前 dev 版本后重新复验，说明文字足够长。\n`,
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

// 私有：读条目详情里的工作区信息（atb show --json 的 worktree 字段）。
async function f_worktreeOf(agent, id) {
  return (await agent.json(['show', id])).worktree;
}

// 私有：装配一个独立项目：内存卷里的看板目录、一条已计划的条目、可选的 lint 脚本，以及 dev 上的一笔基线提交。
function f_world(t, { lint = false, lintCalls = [] } = {}) {
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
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
    id: f_ID, type: 'requirement', title: `重新复验示例 ${f_ID}`, status: 'planned', parent: null, owner: null,
    createdAt: '2026-11-29T00:00:00.000Z', updatedAt: '2026-11-29T00:00:00.000Z',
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
// 每次运行都记入 calls（['test', 目录]）。onMainRun 在主工作区的用例进程返回前调用，用来制造竞态。
function f_controlCase(t, calls, { failInMain = () => false, onMainRun = null } = {}) {
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun((call) => {
    if (!call.argv.includes('--test') || !call.argv.some((arg) => arg.endsWith(f_CASE_REL))) return undefined;
    const inMain = call.options.cwd === f_ROOT;
    calls.push(['test', call.options.cwd]);
    if (inMain && onMainRun) onMainRun();
    const failed = inMain && failInMain();
    return { status: failed ? 1 : 0, stdout: (failed ? 'not ok' : 'ok') + ' 1 - 验证示例\n', stderr: '' };
  });
}

// 私有：走到「已合回、复验失败待处理」：认领、登记用例、上报，主工作区首次复验失败。
// 返回合回提交号和上报时留下的现场。
async function f_reportWithFailedRecheck(t, agent, calls) {
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID);
  assert.equal(typeof worktree?.path, 'string', '认领后 atb show --json 应给出工作区路径');
  f_write(worktree.path, 'src/fix.js', 'export const fix = 1;\n');
  f_registerCase(worktree.path);
  let mainRuns = 0;
  f_controlCase(t, calls, { failInMain: () => { mainRuns += 1; return mainRuns === 1; } });
  const first = await agent.run(['report', f_ID, '--summary', '开发自测通过', '--by', 'w1']);
  assert.match(first.out + first.err, /复验[^\n]*(失败|未通过)/, `首次收口应反馈主工作区复验失败：${first.out}${first.err}`);
  const pending = await f_worktreeOf(agent, f_ID);
  assert.equal(pending?.state, 'cleanup-pending', '复验失败后工作区记录应是已合回待处理');
  assert.equal(pending.verificationPending, true, '复验失败后应标记为收口待处理');
  const record = f_readJson(f_worktreeFile(f_ID));
  return { worktree, mergedTip: record.cleanup.mergedTip };
}

// 私有：把条目构造回已计划现场，代替人工退回已计划（REQ-20261210-002 修订）。
// 上报收口已真实合回 dev 并留下 phase=committed 合回账本，人工退回已计划被新规格拦截
//（决定①，SC-2）；被验证的复验、清理与认领守卫行为不依赖这次人工流转本身，条目回到已计划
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
  fs.rmSync(`${f_BOARD}/runtime/.locks/${f_ID}.lock`, { force: true });
  const confirmFile = `${f_BOARD}/runtime/confirms/confirms.json`;
  if (fs.existsSync(confirmFile)) {
    const ledger = f_readJson(confirmFile);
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
      fs.writeFileSync(confirmFile, JSON.stringify(ledger, null, 2));
    }
  }
}

// 私有：在主工作区（dev）上提交一笔修复，返回新的当前提交号。
function f_commitFixOnDev(git) {
  f_write(f_ROOT, 'src/fix.js', f_FIX_JS);
  git.i_run(['add', '--', 'src/fix.js']);
  git.i_run(['commit', '-m', `fix: 修复复验发现的问题 ${f_ID}`]);
  return git.i_run(['rev-parse', 'HEAD']).stdout.trim();
}

// 私有：测试报告里「合回后复验」一节在指定 Git 版本中的内容；取不到时返回空串。
function f_recheckSection(git, revision) {
  const shown = git.i_run(['show', `${revision}:${f_REPORT_REL}`]);
  if (shown.status !== 0) return '';
  const at = shown.stdout.indexOf('合回后复验');
  return at < 0 ? '' : shown.stdout.slice(at);
}

/**
 * 场景：SC-01 dev 上有修复提交时，--at-current 在当前提交上重新复验并通过，完成收口。
 * 输入：【命令】认领、登记用例、上报（主工作区首次复验失败）；【Git】dev 上提交修复；atb worktree-cleanup <ID> --at-current。
 * 预期：复验在主工作区、在当前提交上真实执行（lint 和用例各至少一次），输出本次复验的提交号；
 *       工作区目录与记录清理，合回提交和修复提交都还在，测试报告复验节记的是当前提交并已留痕提交。
 * 单号：BUG-20261129-008。
 */
test('SC-01 dev 前进后在当前提交上重新复验通过并完成收口', async function testReverifiesOnCurrentDevAndClosesOut(t) {
  const lintCalls = [];
  const { agent, git } = f_world(t, { lint: true, lintCalls });
  const calls = [];
  const { worktree, mergedTip } = await f_reportWithFailedRecheck(t, agent, calls);
  const current = f_commitFixOnDev(git);
  const runsBefore = calls.length;
  const commitsBefore = f_commitsOf(git, f_ID).length;
  assert.equal(f_recheckSection(git, 'HEAD').includes(current), false, '前置：重新复验前报告的复验节不应出现当前提交号');

  // 输入：人工明确选定当前 dev 版本重新复验
  const result = await agent.run(['worktree-cleanup', f_ID, '--at-current']);

  // 预期 1：成功，退出码 0，执行前给出本次复验的提交号
  assert.equal(result.code, 0, `重新复验应成功：${result.out}${result.err}`);
  assert.match(result.out, new RegExp(`本次复验的提交：${current}（原合回提交 ${mergedTip}`), `应显示本次复验的提交与原合回提交：${result.out}`);
  assert.match(result.out, /已在当前 dev 上复验通过/, `成功提示应说明已在当前 dev 上复验通过：${result.out}`);

  // 预期 2：lint 与关联用例都在主工作区、在当前提交上重新执行
  assert.ok(lintCalls.some(([argv, cwd]) => argv === 'run lint' && cwd === f_ROOT), `重新复验应在主工作区执行 lint：${JSON.stringify(lintCalls)}`);
  const added = calls.slice(runsBefore);
  assert.ok(added.length >= 1 && added.every(([, cwd]) => cwd === f_ROOT), `重新复验应只在主工作区运行关联用例：${JSON.stringify(added)}`);

  // 预期 3：工作区目录与记录清理；合回提交、修复提交都还在 dev 上
  assert.equal(fs.existsSync(worktree.path), false, '复验通过后应删除工作区目录');
  assert.equal(await f_worktreeOf(agent, f_ID), null, '复验通过后应清理工作区记录');
  assert.equal(git.i_run(['merge-base', '--is-ancestor', current, 'HEAD']).status, 0, '修复提交不得被回退');
  assert.equal(git.i_run(['merge-base', '--is-ancestor', mergedTip, 'HEAD']).status, 0, '合回提交不得被回退');

  // 预期 4：测试报告复验节记录当前提交，没有失败记录，并且已留痕提交
  const section = f_recheckSection(git, 'HEAD');
  assert.match(section, new RegExp(`${f_ROOT} · ${current} · `), '已提交的测试报告复验节应记录当前提交号');
  assert.doesNotMatch(section, /复验失败/, '复验通过后报告的复验节不应带失败记录');
  assert.equal(git.i_run(['status', '--porcelain', '--', f_ITEM_REL]).stdout, '', '重新复验后本单条目目录不应有未提交改动');
  const commits = f_commitsOf(git, f_ID);
  assert.equal(commits.length, commitsBefore + 1, '重新复验只应为测试报告新增一笔留痕提交');
  assert.deepEqual(commits.at(-1).paths, [f_REPORT_REL], '新增的留痕提交只应包含测试报告');
});

/**
 * 场景：SC-02 当前提交上的复验仍然失败时，结果与提交号如实记录，现场保留可再次重试。
 * 输入：【命令】上报（主工作区首次复验失败）；【Git】dev 上提交修复；主工作区复验再次失败；atb worktree-cleanup <ID> --at-current --json。
 * 预期：status 为 failed、退出码 1，verifiedTip 等于当前提交，原因以「已合回，复验失败」开头；
 *       报告复验节记录当前提交与失败；只新增测试报告的留痕提交；工作区目录与记录保留。
 * 单号：BUG-20261129-008。
 */
test('SC-02 当前提交上的复验仍失败时如实记录并保留现场', async function testReverifyFailureKeepsScene(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  await f_reportWithFailedRecheck(t, agent, calls);
  const current = f_commitFixOnDev(git);
  let mainRuns = 0;
  f_controlCase(t, calls, { failInMain: () => { mainRuns += 1; return true; } });
  const runsBefore = calls.length;
  const commitsBefore = f_commitsOf(git, f_ID);

  // 输入：在当前提交上重新复验，主工作区复验失败
  const result = await agent.run(['worktree-cleanup', f_ID, '--at-current', '--json']);
  const parsed = JSON.parse(result.out);

  // 预期 1：失败如实反馈，记录的是当前提交
  assert.equal(result.code, 1, `复验失败时命令应以非 0 退出：${result.out}${result.err}`);
  assert.equal(parsed.status, 'failed', `复验失败时 status 应为 failed：${result.out}`);
  assert.equal(parsed.verifiedTip, current, '失败结果也应记录实际验证的提交');
  assert.match(parsed.reason, /^已合回，复验失败：[\s\S]*验证示例/, `失败原因应说明复验失败并带出失败用例：${parsed.reason}`);
  assert.equal(parsed.removed, false, '复验失败时不得删除工作区');
  assert.ok(calls.slice(runsBefore).some(([, cwd]) => cwd === f_ROOT), '重新复验应在主工作区真实运行关联用例');

  // 预期 2：报告复验节记录当前提交与失败；只为测试报告新增一笔留痕提交
  const section = f_recheckSection(git, 'HEAD');
  assert.match(section, new RegExp(`${f_ROOT} · ${current} · `), '复验节应记录当前提交号');
  assert.match(section, /复验失败/, '复验节应记录这次失败');
  const commits = f_commitsOf(git, f_ID);
  assert.deepEqual(commits.slice(0, commitsBefore.length), commitsBefore, '复验失败不得改写或重做已有提交');
  assert.deepEqual(commits.slice(commitsBefore.length).map((commit) => commit.paths), [[f_REPORT_REL]], '复验失败只允许为测试报告新增一笔留痕提交');

  // 预期 3：现场保留，可再次重试
  const pending = await f_worktreeOf(agent, f_ID);
  assert.equal(pending?.state, 'cleanup-pending', '复验失败后工作区记录应保留为已合回待处理');
  assert.equal(fs.existsSync(pending.path), true, '复验失败后工作区目录应保留');
  assert.equal(pending.reason, parsed.reason, '条目详情应显示这次失败的原因');
});

/**
 * 场景：SC-03 选定版本不包含合回提交时拒绝，不做任何复验。
 * 输入：【命令】上报（主工作区复验失败）；【Git】把 dev 重置到合回之前的提交上；atb worktree-cleanup <ID> --at-current。
 * 预期：退出码 1，原因说明所选版本不包含合回提交并带出两个提交号；关联用例运行次数不变；
 *       不新增提交；工作区记录与目录原样保留。
 * 单号：BUG-20261129-008。
 */
test('SC-03 选定版本不包含合回提交时拒绝且不复验', async function testReverifyRejectsVersionWithoutMerge(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const { worktree, mergedTip } = await f_reportWithFailedRecheck(t, agent, calls);
  // 输入：把主工作区的 dev 重置到合回之前的提交上
  const base = git.i_run(['rev-parse', `${mergedTip}^`]).stdout.trim();
  const reset = git.i_run(['reset', '--hard', base]);
  assert.equal(reset.status, 0, `前置：重置 dev 应成功：${reset.stderr || reset.stdout}`);
  const current = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  assert.notEqual(git.i_run(['merge-base', '--is-ancestor', mergedTip, current]).status, 0, '前置：当前提交不应包含合回提交');
  const runsBefore = calls.length;
  const commitsBefore = f_commitsOf(git, f_ID);

  // 输入：在这个版本上要求重新复验
  const result = await agent.run(['worktree-cleanup', f_ID, '--at-current', '--json']);
  const parsed = JSON.parse(result.out);

  // 预期：拒绝并说明原因，什么都没做
  assert.equal(result.code, 1, `不包含合回提交时不得复验：${result.out}${result.err}`);
  assert.equal(parsed.removed, false, '拒绝时不得删除工作区');
  assert.match(parsed.reason, new RegExp(`不包含本次合回的提交 ${mergedTip}`), `原因应说明不包含合回提交：${parsed.reason}`);
  assert.ok(parsed.reason.includes(current), `原因应带出所选版本：${parsed.reason}`);
  assert.equal(calls.length, runsBefore, '拒绝时不得运行任何复验用例');
  assert.deepEqual(f_commitsOf(git, f_ID), commitsBefore, '拒绝时不得新增提交');
  const pending = await f_worktreeOf(agent, f_ID);
  assert.equal(pending?.state, 'cleanup-pending', '拒绝时工作区记录应原样保留');
  assert.equal(fs.existsSync(worktree.path), true, '拒绝时工作区目录应原样保留');
});

/**
 * 场景：SC-04 复验执行期间 dev 再次前进，本次结果作废，不能用于解除挂起。
 * 输入：【命令】上报（主工作区复验失败）；【Git】dev 上提交修复；主工作区复验的用例进程运行期间，dev 上再提交一笔；
 *       atb worktree-cleanup <ID> --at-current --json。
 * 预期：status 为 failed，原因说明 dev 已前进并带出选定提交与现在提交；用例确实被启动过；
 *       工作区目录与记录保留；已提交的测试报告不把这次记成通过。
 * 单号：BUG-20261129-008。
 */
test('SC-04 复验期间 dev 再次前进时本次结果作废', async function testReverifyVoidsWhenDevAdvances(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const { worktree } = await f_reportWithFailedRecheck(t, agent, calls);
  const selected = f_commitFixOnDev(git);
  let later = null;
  let started = 0;
  // 输入：主工作区复验进程启动后，dev 上再前进一笔
  f_controlCase(t, calls, { onMainRun: () => {
    started += 1;
    f_write(f_ROOT, 'src/later.js', 'export const later = 1;\n');
    git.i_run(['add', '--', 'src/later.js']);
    git.i_run(['commit', '-m', 'chore: 复验期间 dev 又前进']);
    later = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  } });
  const result = await agent.run(['worktree-cleanup', f_ID, '--at-current', '--json']);
  const parsed = JSON.parse(result.out);

  // 预期 1：作废并如实说明两个提交
  assert.equal(result.code, 1, `dev 在复验期间前进时命令不得报成功：${result.out}${result.err}`);
  assert.equal(parsed.status, 'failed', `dev 在复验期间前进时 status 应为 failed：${result.out}`);
  assert.match(parsed.reason, /复验期间 dev 已前进[\s\S]*本次结果作废/, `原因应说明本次结果作废：${parsed.reason}`);
  assert.ok(parsed.reason.includes(selected) && parsed.reason.includes(later), `原因应带出选定提交与现在提交：${parsed.reason}`);
  assert.equal(started, 1, '前置：复验用例应确实在主工作区启动过');
  assert.equal(parsed.removed, false, '作废的结果不得用于清理工作区');

  // 预期 2：现场保留，报告不把这次记成通过
  const pending = await f_worktreeOf(agent, f_ID);
  assert.equal(pending?.state, 'cleanup-pending', '作废后工作区记录应仍是已合回待处理');
  assert.equal(fs.existsSync(worktree.path), true, '作废后工作区目录应保留');
  const section = f_recheckSection(git, 'HEAD');
  assert.ok(section === '' || /已前进/.test(section), `报告复验节若写入内容，必须带着作废原因：${section}`);
  const confirmFile = `${f_BOARD}/runtime/confirms/confirms.json`;
  if (fs.existsSync(confirmFile)) {
    const record = f_readJson(confirmFile).items?.[f_ID];
    assert.notEqual(record?.state, 'resolved', '作废的结果不得解除待人工确认');
  }
});

/**
 * 场景：SC-05 普通重试（不带 --at-current）遇到 dev 已前进时保持拒绝，但指向恢复入口。
 * 输入：【命令】上报（主工作区复验失败）；【Git】dev 上提交修复；atb worktree-cleanup <ID> --json。
 * 预期：退出码非 0；原因显示当前提交与合回提交，并给出 --at-current 命令；不重跑复验、不新增提交、现场保留。
 * 单号：BUG-20261129-008。
 */
test('SC-05 普通重试在 dev 已前进时拒绝并指向恢复入口', async function testPlainRetryPointsToReverifyEntry(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const { worktree, mergedTip } = await f_reportWithFailedRecheck(t, agent, calls);
  const current = f_commitFixOnDev(git);
  const runsBefore = calls.length;
  const commitsBefore = f_commitsOf(git, f_ID);

  // 输入：普通重试
  const result = await agent.run(['worktree-cleanup', f_ID, '--json']);
  const parsed = JSON.parse(result.out);

  // 预期：拒绝，原因带两个提交号和恢复入口
  assert.equal(result.code, 1, `普通重试不得自动改用当前 dev 复验：${result.out}${result.err}`);
  assert.match(parsed.reason, /主工作区已前进/, `原因应说明主工作区已前进：${parsed.reason}`);
  assert.ok(parsed.reason.includes(current) && parsed.reason.includes(mergedTip), `原因应带出当前提交与合回提交：${parsed.reason}`);
  assert.ok(parsed.reason.includes(`atb worktree-cleanup ${f_ID} --at-current`), `原因应给出恢复命令：${parsed.reason}`);
  assert.match(parsed.reason, /在当前 dev 上重新复验/, `原因应指向看板入口：${parsed.reason}`);
  assert.equal(calls.length, runsBefore, '普通重试不得重跑复验');
  assert.deepEqual(f_commitsOf(git, f_ID), commitsBefore, '普通重试不得新增提交');
  const pending = await f_worktreeOf(agent, f_ID);
  assert.equal(pending?.state, 'cleanup-pending', '普通重试被拒后现场应保留');
  assert.equal(fs.existsSync(worktree.path), true, '普通重试被拒后工作区目录应保留');
});

/**
 * 场景：SC-06 复验未通过前重新认领被挡住，提示指向恢复入口。
 * 输入：【命令】上报（主工作区复验失败）；【Git】dev 上提交修复；人工把条目退回已计划；另一会话 atb claim。
 * 预期：认领失败，提示含「已合回但尚未完成清理」和恢复命令；条目仍是已计划、无认领人、无认领锁；工作区记录与目录保留。
 * 单号：BUG-20261129-008。
 */
test('SC-06 复验未通过前重新认领被挡住并指向恢复入口', async function testClaimBlockedPointsToReverifyEntry(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  const { worktree } = await f_reportWithFailedRecheck(t, agent, calls);
  f_commitFixOnDev(git);
  // REQ-20261210-002 修订：上报合回后条目已合入，人工退回已计划被拦截（决定①，SC-2），
  // 由夹具按人工退回的清理口径构造已计划现场
  f_seedPlannedForReclaim();
  assert.equal(f_state(f_ID).status, 'planned', '前置：条目应已回到已计划');

  // 输入：另一会话重新认领
  const claim = await agent.run(['claim', f_ID, '--by', 'w2']);

  // 预期：认领被拒并指向恢复入口，状态、锁、现场都不变
  assert.notEqual(claim.code, 0, `复验未通过前不得重新认领：${claim.out}${claim.err}`);
  const text = claim.out + claim.err;
  assert.match(text, /已合回但尚未完成清理/, `应说明被待清理记录挡住：${text}`);
  assert.ok(text.includes(`atb worktree-cleanup ${f_ID} --at-current`), `应给出恢复命令：${text}`);
  assert.match(text, /在当前 dev 上重新复验/, `应指向看板入口：${text}`);
  assert.equal(f_state(f_ID).status, 'planned', '认领被拒后条目应仍是已计划');
  assert.equal(f_state(f_ID).owner, null, '认领被拒后不应有认领人');
  assert.equal(fs.existsSync(`${f_BOARD}/runtime/.locks/${f_ID}.lock`), false, '认领被拒后不应留下认领锁');
  assert.equal(fs.existsSync(f_worktreeFile(f_ID)), true, '认领被拒后工作区记录应保留');
  assert.equal(fs.existsSync(worktree.path), true, '认领被拒后工作区目录应保留');
});

/**
 * 场景：SC-07 在当前 dev 上复验通过并清理后，重新认领恢复正常。
 * 输入：【命令】上报（主工作区复验失败）；【Git】dev 上提交修复；--at-current 复验通过；人工把条目退回已计划；另一会话 atb claim。
 * 预期：认领成功，条目回到开发中并由新会话持有；新工作区是在途状态，起点是 dev 最新提交。
 * 单号：BUG-20261129-008。
 */
test('SC-07 复验通过并清理后可以重新认领', async function testClaimWorksAfterReverifyCleanup(t) {
  const { agent, git } = f_world(t);
  const calls = [];
  await f_reportWithFailedRecheck(t, agent, calls);
  f_commitFixOnDev(git);
  const reverified = await agent.run(['worktree-cleanup', f_ID, '--at-current']);
  assert.equal(reverified.code, 0, `前置：重新复验应通过并完成清理：${reverified.out}${reverified.err}`);
  assert.equal(await f_worktreeOf(agent, f_ID), null, '前置：清理后不应再有工作区记录');
  // REQ-20261210-002 修订：上报合回后条目已合入，人工退回已计划被拦截（决定①，SC-2），
  // 由夹具按人工退回的清理口径构造已计划现场
  f_seedPlannedForReclaim();

  // 输入：另一会话重新认领
  const devTip = git.i_run(['rev-parse', 'dev']).stdout.trim();
  const claim = await agent.run(['claim', f_ID, '--by', 'w2']);
  const worktree = await f_worktreeOf(agent, f_ID);

  // 预期：认领成功，新工作区在途且起点是 dev 最新提交
  assert.equal(claim.code, 0, `清理完成后应允许重新认领：${claim.out}${claim.err}`);
  assert.equal(f_state(f_ID).status, 'in-progress', '重新认领后条目应回到开发中');
  assert.equal(f_state(f_ID).owner, 'w2', '条目应由新会话认领');
  assert.equal(worktree?.state, 'active', '新工作区应是在途状态');
  assert.equal(typeof worktree?.path, 'string', '重新认领应给出工作区路径');
  assert.equal(child.spawnSync('git', ['rev-parse', 'HEAD'], { cwd: worktree.path, encoding: 'utf8' }).stdout.trim(), devTip, '新工作区起点应是 dev 最新提交');
});
