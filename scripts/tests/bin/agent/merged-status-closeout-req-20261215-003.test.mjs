// REQ-20261215-003 「已合入」成为独立状态（上报收口路径的命令行黑盒）。覆盖 README 规格：
// SPEC-01（条目合回落账成功的那一刻自动从开发中置为已合入、历史留痕「代码合回 dev，自动置为
// 已合入」，两条落账路径都要触发——①单条上报后的自动收口提交；②收口合回失败挂起后的重试
// 合回）与 SPEC-05（进入已合入后上报信息原样保留）。atb 经 lite 虚拟 node 子进程执行真实入口
//（mock-agent 宿主边界），Git 走内存 Git（支持 worktree），项目数据只落 lite 内存卷；合回落账
// 以 runtime/commits/runs/<runId>/run.json（phase=committed）与条目状态文件为独立观测面。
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
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-merged-closeout-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261215-001';
const f_FIX_JS = 'export const merged = 1;\n';
const f_MERGE_DENIED = 'fatal: fixture: merge denied\n';
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：条目在仓库里的相对目录（看板数据区）与手工运行账本路径（manual-<单号>）。
const f_itemRel = (id) => `agent-team-board/data/requirements/${id}`;
const f_manualRunFile = path.join(f_BOARD, 'runtime', 'dispatch', 'runs', `manual-${f_ID}`, 'run.json');

function f_readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
// 私有：条目状态文件读法（观测面：runtime/status/<ID>.json）
function f_statusOf() {
  return f_readJson(path.join(f_BOARD, 'runtime', 'status', `${f_ID}.json`));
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
  fs.t_mock({ exclude: [f_REPOSITORY, path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  t.after(() => { mgr.command('git').t_onRun(null); child.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  f_write(f_ROOT, 'node_modules/.keep', '');
  const title = `已合入状态收口示例 ${f_ID}`;
  f_write(f_ROOT, `${f_itemRel(f_ID)}/README.md`, `# ${f_ID} ${title}\n\n## 背景\n\n这是一条用于验证合回落账自动置为已合入的示例需求，说明文字足够长。\n\n## 痛点\n\n合回 dev 之后条目应进入独立状态，说明文字足够长。\n\n## 规格\n\n上报收口合回成功即自动置为已合入，说明文字足够长。\n`);
  f_write(f_ROOT, `${f_itemRel(f_ID)}/design.md`, `# 设计 — ${f_ID}\n\n示例设计说明。\n`);
  f_write(f_ROOT, `${f_itemRel(f_ID)}/test-cases.md`, `# 测试用例 — ${f_ID}\n\n## 用例统计\n\n示例：暂无可执行用例。\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({
    id: f_ID, type: 'requirement', title, status: 'planned', parent: null, owner: null,
    createdAt: '2026-12-15T00:00:00.000Z', updatedAt: '2026-12-15T00:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [],
  }));
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const gitFace = i_gitFace(f_ROOT);
  gitFace.i_run(['init', '-b', 'dev']);
  gitFace.i_run(['add', '-A', '--', '.']);
  gitFace.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git: gitFace };
}

// 私有：读最近一次「合回成功」账本（runtime/commits/runs/ 下 phase=committed 且归属本单的运行）。
function f_committedLedgerRun() {
  const runsDir = path.join(f_BOARD, 'runtime', 'commits', 'runs');
  if (!fs.existsSync(runsDir)) return null;
  for (const name of fs.readdirSync(runsDir)) {
    const run = f_readJson(path.join(runsDir, name, 'run.json'));
    if (run?.phase === 'committed' && run.itemId === f_ID) return run;
  }
  return null;
}

/**
 * 场景：SPEC-01 落账点① 单条上报后的自动收口提交——合回落账成功的那一刻，条目自动从开发中
 * 置为已合入，历史留痕「代码合回 dev，自动置为已合入」（SPEC-05：上报信息原样保留）。
 * 输入：【命令】atb claim、工作区写实现、atb report（合回成功）；【观测】条目状态文件、合回
 * 账本、dev 提交。
 * 预期：上报成功后 dev 出现本单提交、合回账本落 phase=committed；条目状态为 merged 且历史最后
 * 一条是 in-progress → merged、留痕注明代码合回 dev 自动置为已合入；上报时间与上报摘要原样
 * 保留；dev 提交单号与本单一致。
 * 单号：REQ-20261215-003。
 */
test('SPEC-01-01 上报收口合回成功自动置为已合入', async function testReportCloseoutMarksItemMerged(t) {
  const { agent, git } = f_world(t);
  // 输入：认领后在工作区写实现并上报（合回成功）
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktreePath = (await agent.json(['show', f_ID])).worktree?.path;
  assert.equal(typeof worktreePath, 'string', '认领后 atb show --json 应给出工作区路径');
  f_write(worktreePath, 'src/merged.js', f_FIX_JS);
  const report = await agent.run(['report', f_ID, '--summary', '完成', '--by', 'w1']);
  assert.equal(report.code, 0, `上报应成功：${report.err || report.out}`);

  // 基线事实：dev 出现本单提交、合回账本落 phase=committed（合回落账成功）
  assert.ok(f_commitsOf(git, f_ID).length > 0, '上报收口后 dev 上应出现本单提交');
  const ledger = f_committedLedgerRun();
  assert.ok(ledger, '上报收口后合回账本应落 phase=committed 记录');

  // 预期 1：条目自动置为已合入（行为未实现时这里断言红灯：仍为开发中）
  const st = f_statusOf();
  assert.equal(st.status, 'merged', `合回落账成功后条目应自动置为已合入：${JSON.stringify({ status: st.status })}`);

  // 预期 2：历史最后一条是开发中 → 已合入，留痕注明代码合回 dev 自动置为已合入
  const last = (st.history || [])[(st.history || []).length - 1] || {};
  assert.equal(last.to, 'merged', `历史最后一条应流转到已合入：${JSON.stringify(last)}`);
  assert.match(String(last.note || ''), /代码合回 dev，自动置为已合入/, `历史留痕应注明自动置为已合入：${JSON.stringify(last)}`);

  // 预期 3：上报信息原样保留（SPEC-05）
  assert.ok(st.agentCompletedAt, '进入已合入后上报时间应原样保留（SPEC-05）');
  assert.ok(st.lastReport, '进入已合入后上报摘要应原样保留（SPEC-05）');
});

/**
 * 场景：SPEC-01 落账点② 收口合回失败挂起后的重试合回——上报时合回被 Git 拒绝（挂起待人工
 * 确认），故障撤销后经 atb run autocommit 重试合回成功，同样在落账成功那一刻自动置为已合入。
 * 输入：【命令】atb claim、注入 Git merge 故障后 atb report（合回失败挂起）、撤销故障后
 * atb run autocommit manual-<单号> 重试；【观测】条目状态文件、合回账本、dev 提交。
 * 预期：重试合回成功后 dev 出现本单提交、账本记 committed；条目状态为 merged 且历史留痕
 * 「代码合回 dev，自动置为已合入」；上报信息原样保留。
 * 单号：REQ-20261215-003。
 */
test('SPEC-01-02 重试合回成功同样自动置为已合入', async function testDeferredMergebackRetryMarksItemMerged(t) {
  const { agent, git } = f_world(t);
  // 输入：认领后写实现；上报前注入一次 Git merge 失败，让收口提交挂起
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktreePath = (await agent.json(['show', f_ID])).worktree?.path;
  assert.equal(typeof worktreePath, 'string', '认领后 atb show --json 应给出工作区路径');
  f_write(worktreePath, 'src/merged.js', f_FIX_JS);
  const undoMerge = f_failNextMerge();
  let report;
  try {
    report = await agent.run(['report', f_ID, '--summary', '完成', '--by', 'w1']);
  } finally { undoMerge(); }
  assert.equal(report.code, 0, `上报本身应完成：${report.err || report.out}`);
  assert.equal(f_commitsOf(git, f_ID).length, 0, '合回被拒时 dev 不应出现本单提交');

  // 输入：撤销故障后重试自动提交
  const retry = await agent.run(['run', 'autocommit', `manual-${f_ID}`]);
  assert.equal(retry.code, 0, `重试应成功：${retry.out || retry.err}`);

  // 基线事实：重试后 dev 出现本单提交、运行账本记 committed
  assert.ok(f_commitsOf(git, f_ID).length > 0, '重试合回成功后 dev 上应出现本单提交');
  assert.equal(f_readJson(f_manualRunFile).autoCommit?.status, 'committed', '重试后运行账本应记为 committed');

  // 预期 1：条目自动置为已合入（行为未实现时这里断言红灯：仍为开发中）
  const st = f_statusOf();
  assert.equal(st.status, 'merged', `重试合回落账成功后条目应自动置为已合入：${JSON.stringify({ status: st.status })}`);

  // 预期 2：历史留痕注明代码合回 dev 自动置为已合入（行为未实现时这里断言红灯）
  const last = (st.history || [])[(st.history || []).length - 1] || {};
  assert.equal(last.to, 'merged', `历史最后一条应流转到已合入：${JSON.stringify(last)}`);
  assert.match(String(last.note || ''), /代码合回 dev，自动置为已合入/, `历史留痕应注明自动置为已合入：${JSON.stringify(last)}`);

  // 预期 3：上报信息原样保留（SPEC-05）
  assert.ok(st.agentCompletedAt, '进入已合入后上报时间应原样保留（SPEC-05）');
  assert.ok(st.lastReport, '进入已合入后上报摘要应原样保留（SPEC-05）');
});
