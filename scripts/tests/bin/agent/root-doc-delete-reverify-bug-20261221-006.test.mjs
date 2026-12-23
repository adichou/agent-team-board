// 覆盖面：BUG-20261221-006 —— 未提交、未登记的根第一层文档删除随收口带回的时机。
// BUG-20261221-008（提交 1579d56e7）已把默认去向翻转为「随本单收口文档组进 dev」：未登记删除
// 在上报收口时进入文档组提交（回执 rootDocs 点名去向 dev-doc-group 并带承载提交 hash 与主题行），
// dev 树不再保留被删文件；主仓经快进检出同步失去该文件、porcelain 无该文件未提交差异；复验
// 因此在快进后的主仓执行，依赖「文件不存在」的关联用例一次通过——006 登记时的「复验读不到删除」
// 死锁在新语义下不存在。本文件按现行语义修订断言（修订来源 BUG-20261222-004）：只改与旧语义
// 冲突的主仓差异与 dev 树断言，复验序列、失败现场保留（cleanup-pending）、恢复入口、合回落账、
// 工作区清理、dev 快进等收口结论断言原样保留；声明 atb:root-docs-hold 的带回路径由
// BUG-20261221-008 自己的用例覆盖，这里不再重复断言。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实 loop next / claim / report / run receipt
// 与 worktree-cleanup（含 --at-current），收口合回走生产代码；登记的关联用例进程在外部命令边界
// 按执行时刻的真实文件状态回包——所在检出里文件已随 dev 消失回通过、文件还在回失败，与真实断言一致。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import os from 'litenvi-node/lite-os.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import path from 'node:path';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_ID = 'REQ-20261008-001';
const f_ITEM_REL = `agent-team-board/data/requirements/${f_ID}`;
// 根第一层文档基线：工作区里删除它（未提交、未登记），关联用例断言它不存在
const f_DOC = 'GUIDE_en.md';
const f_DOC_BASE = '# GUIDE\n\n基线英文使用教程。\n';
const f_CASE_REL = 'scripts/tests/bin/example.test.mjs';
// 关联用例的真实断言形态（执行经命令边界虚拟化，文件内容用于解析登记与说明意图）
const f_CASE_SOURCE = [
  "import { test } from 'node:test';",
  "import { existsSync } from 'node:fs';",
  "test('仓库根不再包含 GUIDE_en.md', function testExample() {",
  "  if (existsSync('GUIDE_en.md')) throw new Error('GUIDE_en.md 应已删除');",
  '});',
].join('\n') + '\n';

// 私有：在指定目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：装配独立项目（内存 Git 世界 dev 基线含根文档 + 一条已计划条目）并返回模拟 Agent、
// Git 观测句柄与目录。开发并发度固定 1：上报回执当场合回。
function f_world(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-rootdoc-delete-')));
  const board = `${root}/agent-team-board`;
  t.after(() => { fs.rmSync(root, { recursive: true, force: true }); });
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: root });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) {
    fs.mkdirSync(`${board}/${dir}`, { recursive: true });
  }
  fs.mkdirSync(`${root}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${root}/hooks/${name}`);
  fs.mkdirSync(`${root}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${root}/scripts/state-guard.mjs`);
  fs.writeFileSync(`${root}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  fs.writeFileSync(`${root}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${board}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency: 1 } }));
  // 条目文案刻意不含界面关键词，避免触发界面演示门槛
  f_write(root, `${f_ITEM_REL}/README.md`, `# ${f_ID} 根文档删除收口示例\n\n## 背景\n\n这是一条用于验证根目录文档删除随收口带回时机的示例需求，说明文字足够长。\n\n## 痛点\n\n删除根目录文档后收口复验读不到删除，关联用例失败且恢复入口无效，说明文字足够长。\n\n## 规格\n\n上报收口在复验前带回删除，关联用例按删除后的状态复验，说明文字足够长。\n`);
  f_write(root, `${f_ITEM_REL}/design.md`, `# 设计 — ${f_ID}\n\n示例设计说明。\n`);
  f_write(root, `${f_ITEM_REL}/test-cases.md`, '# 测试用例\n\n## 用例统计\n\n示例：暂无可执行用例。\n');
  fs.writeFileSync(`${board}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'requirement', title: '根文档删除收口示例', status: 'planned', createdAt: '2026-12-21T00:00:00.000Z', history: [] }));
  f_write(root, f_DOC, f_DOC_BASE);
  fs.writeFileSync(`${root}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const git = i_gitFace(root);
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: root }), git, root, board };
}

// 私有：批量领取并认领条目（loop next + claim --run），返回运行信息（含工作区路径）。
async function f_claim(agent) {
  const next = await agent.json(['loop', 'next', '--by', 'w1']);
  await agent.call(['claim', next.itemId, '--by', 'w1', '--run', next.runId]);
  return next;
}

// 私有：上报并交 reported 回执，返回回执 JSON（并发度 1 时回执当场合回）。
async function f_reportAndReceipt(agent, next) {
  await agent.call(['report', next.itemId, '--summary', '完成', '--by', 'w1', '--run', next.runId]);
  return await agent.json(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
}

// 私有：在工作区删除根文档（未提交、未登记）并登记断言「文件不存在」的关联用例。
function f_deleteDocAndRegisterCase(worktree) {
  fs.rmSync(path.join(worktree, f_DOC));
  const ref = JSON.stringify({ path: f_CASE_REL, method: 'testExample' });
  f_write(worktree, `${f_ITEM_REL}/test-cases.md`, '# 测试用例\n\n## 用例统计\n\n关联用例：根文档删除核验。\n\n```code-ref-js\n' + ref + '\n```\n');
  f_write(worktree, f_CASE_REL, f_CASE_SOURCE);
}

// 私有：控制关联用例进程的结果——按执行时刻的真实文件状态回包（复现真实「断言文件不存在」
// 的用例行为：所在检出里文件还在回失败、已随 dev 消失回通过）。forceFirstMainFail 让主仓首轮
// 回失败，模拟与本单删除无关的瞬时失败；每次运行记入 calls（'worktree' | 'main'）。
function f_controlCase(t, root, calls, { forceFirstMainFail = false } = {}) {
  let mainRuns = 0;
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun((call) => {
    if (!call.argv.includes('--test') || !call.argv.some((arg) => arg.endsWith(f_CASE_REL))) return undefined;
    const cwd = call.options.cwd;
    const inMain = cwd === root;
    calls.push(inMain ? 'main' : 'worktree');
    if (inMain) mainRuns += 1;
    const docGone = !fs.existsSync(path.join(cwd, f_DOC));
    const failed = (inMain && forceFirstMainFail && mainRuns === 1) || !docGone;
    return { status: failed ? 1 : 0, stdout: `${failed ? 'not ok' : 'ok'} 1 - 根文档删除核验\n`, stderr: '' };
  });
}

// 私有：主仓 porcelain 状态里涉及某文件的行。
function f_dirtyLines(git, name) {
  return git.i_run(['status', '--porcelain', '-uall']).stdout.split('\n').filter((line) => line.endsWith(name));
}

// 私有：读条目状态文件里的 status 字段。
function f_itemStatus(board, itemId) {
  return JSON.parse(fs.readFileSync(`${board}/runtime/status/${itemId}.json`, 'utf8')).status;
}

/**
 * 场景：EXPECT-01（SC-01）上报收口把未提交、未登记的根文档删除带入本单文档组提交，主仓快进
 * 检出同步失去该文件，依赖删除的关联用例一次通过，收口一次完成。
 * 输入：【文件】dev 基线含 GUIDE_en.md；【命令】loop next、claim，在工作区删除 GUIDE_en.md
 * （未提交、未登记）并登记关联用例，report --run、run receipt。
 * 预期：收口 committed；复验序列「工作区 → 主仓」各一次；回执 rootDocs 点名该文件去向
 * dev-doc-group 并带承载提交 hash 与主题行；dev 树不再保留被删文件；主仓无该文件未提交差异；
 * 条目置为已合入；工作区目录与记录清理；dev 快进。
 * 单号：BUG-20261222-004（修订 BUG-20261221-006 验收用例至 BUG-20261221-008 已合入语义）
 */
test('SC-01 删除随文档组进 dev，收口一次完成', async function testCloseoutAppliesDeletionBeforeReverify(t) {
  const calls = [];
  const { agent, git, root, board } = f_world(t);
  // 输入：领取后在工作区删除根文档并登记关联用例
  const next = await f_claim(agent);
  const wt = next.worktree.path;
  f_write(wt, 'src/fix.js', 'export const fix = 1;\n');
  f_deleteDocAndRegisterCase(wt);
  f_controlCase(t, root, calls);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：上报并交 reported 回执
  const receipt = await f_reportAndReceipt(agent, next);
  // 预期 1：收口一次完成（复验读到删除后的主仓状态）
  assert.equal(receipt.autoCommit.status, 'committed', `收口应一次完成：${JSON.stringify(receipt.autoCommit)}`);
  assert.deepEqual(calls, ['worktree', 'main'], `应先在工作区合回前验证、再在主仓复验各一次：${JSON.stringify(calls)}`);
  // 预期 2：删除随本单文档组提交进 dev（回执 rootDocs 点名去向并带承载提交），dev 树失去文件
  const rootDoc = (receipt.autoCommit.rootDocs || []).find((d) => d.rel === f_DOC);
  assert.ok(rootDoc, `回执 rootDocs 应点名 ${f_DOC} 的去向：${JSON.stringify(receipt.autoCommit)}`);
  assert.equal(rootDoc.destination, 'dev-doc-group', `未登记删除应随文档组进 dev：${JSON.stringify(rootDoc)}`);
  assert.ok(rootDoc.hash, `rootDocs 应带承载提交 hash：${JSON.stringify(rootDoc)}`);
  assert.match(String(rootDoc.subject || ''), new RegExp(f_ID), `rootDocs 主题行应含条目编号：${JSON.stringify(rootDoc)}`);
  assert.notEqual(git.i_run(['show', `HEAD:${f_DOC}`]).status, 0, `dev 树不应再保留被删文件 ${f_DOC}（删除随文档组进 dev）`);
  // 预期 3：主仓经快进检出同步失去该文件，无未提交差异（关联用例在快进后的主仓复验通过）
  assert.equal(fs.existsSync(path.join(root, f_DOC)), false, `主仓的 ${f_DOC} 应随快进检出消失`);
  const lines = f_dirtyLines(git, f_DOC);
  assert.deepEqual(lines, [], `主仓不应再有 ${f_DOC} 的未提交差异（删除已随文档组进 dev）：${JSON.stringify(lines)}`);
  // 预期 4：条目置为已合入，工作区目录与记录清理
  assert.equal(f_itemStatus(board, next.itemId), 'merged', '收口完成后条目应已置为已合入');
  assert.equal(fs.existsSync(wt), false, '收口完成后工作区目录应删除');
  assert.equal((await agent.json(['show', next.itemId])).worktree, null, '收口完成后工作区记录应清理');
  // 预期 5：dev 快进
  assert.notEqual(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '收口应快进 dev');
});

/**
 * 场景：EXPECT-01（SC-02）合回后复验因与本单删除无关的原因失败时，已进 dev 的文档组提交
 * 不回滚，主仓快进检出同步失去该文件，现场保留可重试。
 * 输入：【文件】同 SC-01 的工作区现场；【命令边界】主仓首轮复验回失败；report --run、run receipt。
 * 预期：收口 failed、现场 cleanup-pending；dev 树不再保留被删文件（文档组提交不回滚）；主仓
 * 无该文件未提交差异；条目已合入；工作区目录保留。
 * 单号：BUG-20261222-004（修订 BUG-20261221-006 验收用例至 BUG-20261221-008 已合入语义）
 */
test('SC-02 复验失败时文档组提交不回滚，现场保留可重试', async function testFailedReverifyKeepsAppliedDeletion(t) {
  const calls = [];
  const { agent, git, root, board } = f_world(t);
  const next = await f_claim(agent);
  const wt = next.worktree.path;
  f_write(wt, 'src/fix.js', 'export const fix = 1;\n');
  f_deleteDocAndRegisterCase(wt);
  f_controlCase(t, root, calls, { forceFirstMainFail: true });
  // 输入：上报并交 reported 回执（主仓首轮复验失败）
  const receipt = await f_reportAndReceipt(agent, next);
  // 预期 1：首轮复验失败如实留痕
  assert.equal(receipt.autoCommit.status, 'failed', `首轮复验失败应如实反馈：${JSON.stringify(receipt.autoCommit)}`);
  const pending = (await agent.json(['show', next.itemId])).worktree;
  assert.equal(pending?.state, 'cleanup-pending', `失败后现场应为已合回待处理：${JSON.stringify(pending)}`);
  // 预期 2：文档组提交不回滚——dev 树不再保留被删文件；主仓快进检出后无该文件差异
  assert.notEqual(git.i_run(['show', `HEAD:${f_DOC}`]).status, 0, `复验失败后 dev 树不应回滚 ${f_DOC} 的删除`);
  assert.equal(fs.existsSync(path.join(root, f_DOC)), false, `快进检出后主仓的 ${f_DOC} 应保持删除`);
  const lines = f_dirtyLines(git, f_DOC);
  assert.deepEqual(lines, [], `复验失败后主仓不应有 ${f_DOC} 的未提交差异（删除已随文档组进 dev）：${JSON.stringify(lines)}`);
  // 预期 3：条目已合入、工作区保留可重试
  assert.equal(f_itemStatus(board, next.itemId), 'merged', '合回落账后条目应已置为已合入');
  assert.equal(fs.existsSync(wt), true, '复验失败后工作区应保留');
});

/**
 * 场景：EXPECT-01（SC-03）对「已合回，复验失败」的条目，「重试收口」只重跑主仓复验一次，
 * 依赖删除的关联用例通过后清理完成。
 * 输入：【命令】构造 SC-02 的失败现场后，atb worktree-cleanup <ID> --json。
 * 预期：status committed；主仓无该文件未提交差异、dev 树不再保留被删文件；工作区目录与记录清理。
 * 单号：BUG-20261222-004（修订 BUG-20261221-006 验收用例至 BUG-20261221-008 已合入语义）
 */
test('SC-03 重试收口幂等复验通过并完成清理', async function testRetryCleanupRecoversDeletionDeadlock(t) {
  const calls = [];
  const { agent, git, root, board } = f_world(t);
  const next = await f_claim(agent);
  const wt = next.worktree.path;
  f_write(wt, 'src/fix.js', 'export const fix = 1;\n');
  f_deleteDocAndRegisterCase(wt);
  f_controlCase(t, root, calls, { forceFirstMainFail: true });
  const receipt = await f_reportAndReceipt(agent, next);
  assert.equal(receipt.autoCommit.status, 'failed', `前置：首轮复验应失败：${JSON.stringify(receipt.autoCommit)}`);
  // 输入：人工点「重试收口」
  const retry = await agent.run(['worktree-cleanup', next.itemId, '--json']);
  const parsed = JSON.parse(retry.out);
  // 预期 1：重试收口完成（复验通过）
  assert.equal(parsed.status, 'committed', `重试收口应完成：${retry.out}${retry.err}`);
  assert.deepEqual(calls, ['worktree', 'main', 'main'], `重试应只重跑主仓复验一次：${JSON.stringify(calls)}`);
  // 预期 2：主仓快进检出后无该文件差异；dev 树不再保留被删文件
  assert.equal(fs.existsSync(path.join(root, f_DOC)), false, `主仓的 ${f_DOC} 应保持删除`);
  const lines = f_dirtyLines(git, f_DOC);
  assert.deepEqual(lines, [], `主仓不应有 ${f_DOC} 的未提交差异（删除已随文档组进 dev）：${JSON.stringify(lines)}`);
  assert.notEqual(git.i_run(['show', `HEAD:${f_DOC}`]).status, 0, `dev 树不应再保留被删文件 ${f_DOC}`);
  // 预期 3：工作区目录与记录清理
  assert.equal(parsed.removed, true, `重试成功后应删除工作区：${retry.out}`);
  assert.equal(fs.existsSync(wt), false, '重试成功后工作区目录应删除');
  assert.equal((await agent.json(['show', next.itemId])).worktree, null, '重试成功后工作区记录应清理');
  assert.equal(f_itemStatus(board, next.itemId), 'merged', '条目应保持已合入');
});

/**
 * 场景：EXPECT-01（SC-04）dev 在复验失败后前进时，「在当前 dev 上重新复验」在选定提交上
 * 复验一次，通过后清理完成，别人的提交不受影响。
 * 输入：【命令】构造 SC-02 的失败现场；【Git】dev 提交一笔别人的改动；atb worktree-cleanup
 * <ID> --at-current --json。
 * 预期：status committed、verifiedTip 为选定提交；主仓无该文件未提交差异；dev 树不再保留
 * 被删文件、别人的提交保留；工作区目录与记录清理。
 * 单号：BUG-20261222-004（修订 BUG-20261221-006 验收用例至 BUG-20261221-008 已合入语义）
 */
test('SC-04 dev 前进后在当前 dev 上重新复验通过并完成清理', async function testReverifyAtCurrentRecoversDeletionDeadlock(t) {
  const calls = [];
  const { agent, git, root, board } = f_world(t);
  const next = await f_claim(agent);
  const wt = next.worktree.path;
  f_write(wt, 'src/fix.js', 'export const fix = 1;\n');
  f_deleteDocAndRegisterCase(wt);
  f_controlCase(t, root, calls, { forceFirstMainFail: true });
  const receipt = await f_reportAndReceipt(agent, next);
  assert.equal(receipt.autoCommit.status, 'failed', `前置：首轮复验应失败：${JSON.stringify(receipt.autoCommit)}`);
  // 输入：dev 前进一笔别人的提交（不触碰根文档）
  f_write(root, 'src/other.js', 'export const other = 1;\n');
  git.i_run(['add', '--', 'src/other.js']);
  git.i_run(['commit', '-m', 'chore: 别人的改动']);
  const current = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：人工点「在当前 dev 上重新复验」
  const reverify = await agent.run(['worktree-cleanup', next.itemId, '--at-current', '--json']);
  const parsed = JSON.parse(reverify.out);
  // 预期 1：在选定提交上复验通过并完成清理
  assert.equal(parsed.status, 'committed', `重新复验应通过并完成清理：${reverify.out}${reverify.err}`);
  assert.equal(parsed.verifiedTip, current, `应记录本次复验的提交：${reverify.out}`);
  assert.deepEqual(calls, ['worktree', 'main', 'main'], `重新复验应只重跑主仓复验一次：${JSON.stringify(calls)}`);
  // 预期 2：主仓快进检出后无该文件差异；dev 树删除已落地、别人的提交保留
  assert.equal(fs.existsSync(path.join(root, f_DOC)), false, `主仓的 ${f_DOC} 应保持删除`);
  const lines = f_dirtyLines(git, f_DOC);
  assert.deepEqual(lines, [], `主仓不应有 ${f_DOC} 的未提交差异（删除已随文档组进 dev）：${JSON.stringify(lines)}`);
  assert.notEqual(git.i_run(['show', `HEAD:${f_DOC}`]).status, 0, `dev 树不应再保留被删文件 ${f_DOC}`);
  assert.equal(git.i_run(['show', 'HEAD:src/other.js']).status, 0, 'dev 上别人的提交应保留');
  // 预期 3：工作区目录与记录清理
  assert.equal(fs.existsSync(wt), false, '重新复验通过后工作区目录应删除');
  assert.equal((await agent.json(['show', next.itemId])).worktree, null, '重新复验通过后工作区记录应清理');
  assert.equal(f_itemStatus(board, next.itemId), 'merged', '条目应保持已合入');
});
