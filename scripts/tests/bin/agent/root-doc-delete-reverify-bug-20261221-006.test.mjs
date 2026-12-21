// 覆盖面：BUG-20261221-006 —— 未提交、未登记的根第一层文档删除随收口带回的时机。
// 现行顺序是「合回后复验通过才带回」，而合回后复验在主仓检出目录执行、读不到还没带回的删除，
// 依赖「文件不存在」的关联用例必败；「重试收口」与「在当前 dev 上重新复验」走同一复验入口，
// 条目死锁。修复口径（design.md 方案 A）：合回后复验开始前先执行带回（指纹核对幂等），失败不回滚。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实 loop next / claim / report / run receipt
// 与 worktree-cleanup（含 --at-current），收口合回走生产代码；登记的关联用例进程在外部命令边界
// 按执行时刻的真实文件状态回包——工作区已删回通过、主仓还没带回回失败，与真实断言一致。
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
// 的用例行为：所在检出里文件还在回失败、已删回通过）。forceFirstMainFail 让主仓首轮回失败，
// 模拟与本单删除无关的瞬时失败；每次运行记入 calls（'worktree' | 'main'）。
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
 * 场景：EXPECT-01（SC-01）上报收口在合回后复验开始前把未提交根文档删除带回主仓，依赖删除的
 * 关联用例一次通过，收口一次完成。
 * 输入：【文件】dev 基线含 GUIDE_en.md；【命令】loop next、claim，在工作区删除 GUIDE_en.md
 * （未提交、未登记）并登记关联用例，report --run、run receipt。
 * 预期：收口 committed；复验序列「工作区 → 主仓」各一次；主仓呈未提交删除（ D）；dev 树里
 * 文件仍在；条目置为已合入；工作区目录与记录清理；dev 快进。
 * 单号：BUG-20261221-006
 */
test('SC-01 复验前带回删除，收口一次完成', async function testCloseoutAppliesDeletionBeforeReverify(t) {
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
  // 预期 2：主仓按删除带回，保持未提交差异
  assert.equal(fs.existsSync(path.join(root, f_DOC)), false, `主仓的 ${f_DOC} 应已按删除带回`);
  const lines = f_dirtyLines(git, f_DOC);
  assert.equal(lines.length, 1, `主仓应恰好有一条 ${f_DOC} 的未提交改动：${JSON.stringify(lines)}`);
  assert.match(lines[0], /^ D /, `主仓的 ${f_DOC} 应保持未提交删除（不进任何提交）：${JSON.stringify(lines)}`);
  // 预期 3：删除不进 dev 提交，dev 树里文件仍在
  assert.equal(git.i_run(['show', `HEAD:${f_DOC}`]).status, 0, `dev 树里 ${f_DOC} 应仍在（删除不进 dev 提交）`);
  // 预期 4：条目置为已合入，工作区目录与记录清理
  assert.equal(f_itemStatus(board, next.itemId), 'merged', '收口完成后条目应已置为已合入');
  assert.equal(fs.existsSync(wt), false, '收口完成后工作区目录应删除');
  assert.equal((await agent.json(['show', next.itemId])).worktree, null, '收口完成后工作区记录应清理');
  // 预期 5：dev 快进
  assert.notEqual(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '收口应快进 dev');
});

/**
 * 场景：EXPECT-02（SC-02）合回后复验因与本单删除无关的原因失败时，复验前已带回的删除差异
 * 保留在主仓、不回滚，现场保留可重试。
 * 输入：【文件】同 SC-01 的工作区现场；【命令边界】主仓首轮复验回失败；report --run、run receipt。
 * 预期：收口 failed、现场 cleanup-pending；主仓保持未提交删除（复验前已带回）；dev 树文件仍在；
 * 条目已合入；工作区目录保留。
 * 单号：BUG-20261221-006
 */
test('SC-02 复验失败时带回的差异保留在主仓不回滚', async function testFailedReverifyKeepsAppliedDeletion(t) {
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
  // 预期 2：复验开始前已带回；失败不回滚——主仓保持未提交删除
  assert.equal(fs.existsSync(path.join(root, f_DOC)), false, `复验开始前主仓的 ${f_DOC} 应已按删除带回`);
  const lines = f_dirtyLines(git, f_DOC);
  assert.equal(lines.length, 1, `复验失败后主仓应保留 ${f_DOC} 的未提交删除：${JSON.stringify(lines)}`);
  assert.match(lines[0], /^ D /, `复验失败后主仓的删除差异应保留为未提交改动：${JSON.stringify(lines)}`);
  // 预期 3：dev 树不变、条目已合入、工作区保留可重试
  assert.equal(git.i_run(['show', `HEAD:${f_DOC}`]).status, 0, `dev 树里 ${f_DOC} 应仍在`);
  assert.equal(f_itemStatus(board, next.itemId), 'merged', '合回落账后条目应已置为已合入');
  assert.equal(fs.existsSync(wt), true, '复验失败后工作区应保留');
});

/**
 * 场景：EXPECT-03（SC-03）对「已合回，复验失败」的条目（含按旧行为卡死的存量形态），
 * 「重试收口」先幂等带回再复验，依赖删除的关联用例通过后清理完成。
 * 输入：【命令】构造 SC-02 的失败现场后，atb worktree-cleanup <ID> --json。
 * 预期：status committed；主仓保持未提交删除、dev 树文件仍在；工作区目录与记录清理。
 * 单号：BUG-20261221-006
 */
test('SC-03 重试收口幂等带回后复验通过并完成清理', async function testRetryCleanupRecoversDeletionDeadlock(t) {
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
  // 预期 1：重试收口完成（带回已就位，复验通过）
  assert.equal(parsed.status, 'committed', `重试收口应完成：${retry.out}${retry.err}`);
  assert.deepEqual(calls, ['worktree', 'main', 'main'], `重试应只重跑主仓复验一次：${JSON.stringify(calls)}`);
  // 预期 2：主仓保持未提交删除、dev 树不变
  assert.equal(fs.existsSync(path.join(root, f_DOC)), false, `主仓的 ${f_DOC} 应保持删除`);
  const lines = f_dirtyLines(git, f_DOC);
  assert.equal(lines.length, 1, `主仓应保留 ${f_DOC} 的未提交删除：${JSON.stringify(lines)}`);
  assert.match(lines[0], /^ D /, `主仓的删除差异应保持未提交形态：${JSON.stringify(lines)}`);
  assert.equal(git.i_run(['show', `HEAD:${f_DOC}`]).status, 0, `dev 树里 ${f_DOC} 应仍在`);
  // 预期 3：工作区目录与记录清理
  assert.equal(parsed.removed, true, `重试成功后应删除工作区：${retry.out}`);
  assert.equal(fs.existsSync(wt), false, '重试成功后工作区目录应删除');
  assert.equal((await agent.json(['show', next.itemId])).worktree, null, '重试成功后工作区记录应清理');
  assert.equal(f_itemStatus(board, next.itemId), 'merged', '条目应保持已合入');
});

/**
 * 场景：EXPECT-04（SC-04）dev 在复验失败后前进时，「在当前 dev 上重新复验」先幂等确认带回、
 * 再在选定提交上复验，通过后清理完成，别人的提交不受影响。
 * 输入：【命令】构造 SC-02 的失败现场；【Git】dev 提交一笔别人的改动；atb worktree-cleanup
 * <ID> --at-current --json。
 * 预期：status committed、verifiedTip 为选定提交；主仓保持未提交删除；dev 树里根文档与别人的
 * 提交都在；工作区目录与记录清理。
 * 单号：BUG-20261221-006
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
  // 预期 2：主仓保持未提交删除；dev 树里根文档与别人的提交都在
  assert.equal(fs.existsSync(path.join(root, f_DOC)), false, `主仓的 ${f_DOC} 应保持删除`);
  const lines = f_dirtyLines(git, f_DOC);
  assert.equal(lines.length, 1, `主仓应保留 ${f_DOC} 的未提交删除：${JSON.stringify(lines)}`);
  assert.match(lines[0], /^ D /, `主仓的删除差异应保持未提交形态：${JSON.stringify(lines)}`);
  assert.equal(git.i_run(['show', `HEAD:${f_DOC}`]).status, 0, `dev 树里 ${f_DOC} 应仍在`);
  assert.equal(git.i_run(['show', 'HEAD:src/other.js']).status, 0, 'dev 上别人的提交应保留');
  // 预期 3：工作区目录与记录清理
  assert.equal(fs.existsSync(wt), false, '重新复验通过后工作区目录应删除');
  assert.equal((await agent.json(['show', next.itemId])).worktree, null, '重新复验通过后工作区记录应清理');
  assert.equal(f_itemStatus(board, next.itemId), 'merged', '条目应保持已合入');
});
