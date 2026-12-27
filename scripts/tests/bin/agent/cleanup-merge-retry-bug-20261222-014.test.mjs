// 覆盖面：BUG-20261222-014 —— 已合回条目的清理重试在主仓同一文件被后续改动后的行为。
// 修复口径（design.md，2026-12-22 分析第二轮重落基线；2026-12-23 分析第三轮按
// BUG-20261222-015 之后的世界收窄场景）：根文档「暂不进 dev」反向声明已随 BUG-20261222-015
// 下线（根第一层文档改动一律随 doc 组进 dev），带回组唯一来源是「别的条目目录文件」的改动
//（不卷入本单提交，合回后带回主仓保持未提交）——夹具改用其他条目目录文档构造同构死锁现场。
// 主仓被改动时按三方合并带回（node-diff3 纯 JS 行级合并），冲突时给可操作指引并在人工合并后
// 受理收敛，删除类改动遇主仓被改时保留主仓内容并明确透出；带回解析完成后复验沿既有前进护栏
// 口径执行（不放宽 BUG-20261129-008 EXPECT-04/SC-05）——dev 已前进时普通重试停在「主工作区
// 已前进」指引失败（复验不执行、带回决策已落地），由人工 --at-current 续跑复验并完成清理。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实 loop next / claim / report /
// run receipt / worktree-cleanup，收口合回与清理重试走生产代码；登记的关联用例进程在外部
// 命令边界按执行时刻的真实文件状态回包（首轮主仓复验按与本单无关的瞬时失败拦截留现场，
// 与实测条目 REQ-20261221-005 的时序一致），与真实断言一致。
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
import { i_dependencyExcludeRoots } from '../../lib/installed-atb.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_ID = 'REQ-20261008-001';
const f_ITEM_REL = `agent-team-board/data/requirements/${f_ID}`;
// 带回组文件基线与工作区改动（BUG-20261222-015 后带回组的唯一来源）：本单开发时改动别的条目
//（REQ-20260901-003）条目目录内的文档，这些改动不卷入本单提交，合回后由清理带回主仓保持未
// 提交；主仓同文件被后续条目的收口提交改动即本 Bug 的死锁现场（与本 Bug 实测的根文档场景同
// 构，带回同一入口 f_restoreCleanupFiles）。
const f_OTHER_ID = 'REQ-20260901-003';
const f_DOC = `agent-team-board/data/requirements/${f_OTHER_ID}/README.md`;
const f_GUIDE = `agent-team-board/data/requirements/${f_OTHER_ID}/design.md`;
const f_LINE = '实测结论：清理重试按合并带回续跑复验。';
const f_DOC_BASE = `# ${f_OTHER_ID} 说明\n\n## 背景\n\n基线背景说明。\n\n## 规格\n\n基线规格说明。\n`;
const f_GUIDE_BASE = `# 设计 — ${f_OTHER_ID}\n\n基线设计说明。\n`;
// SC-01/SC-02 共用形状：工作区改动（规格行替换），主仓后续改动在另一行（背景行）
const f_WT_DOC = f_DOC_BASE.replace('基线规格说明。', f_LINE);
const f_CASE_REL = 'scripts/tests/bin/example.test.mjs';
// 关联用例的真实断言形态（执行经命令边界虚拟化，文件内容用于解析登记与说明意图）
const f_CASE_LINE_SOURCE = [
  "import { test } from 'node:test';",
  "import { readFileSync } from 'node:fs';",
  "test('合回带回的条目说明写明清理重试口径', function testExample() {",
  `  const text = readFileSync(${JSON.stringify(f_DOC)}, 'utf8');`,
  `  if (!text.includes(${JSON.stringify(f_LINE)})) throw new Error('其他条目说明应写明清理重试口径');`,
  '});',
].join('\n') + '\n';
const f_CASE_ABSENCE_SOURCE = [
  "import { test } from 'node:test';",
  "import { existsSync } from 'node:fs';",
  "test('其他条目过期设计稿已删除', function testExample() {",
  `  if (existsSync(${JSON.stringify(f_GUIDE)})) throw new Error('过期设计稿应已删除');`,
  '});',
].join('\n') + '\n';

// 私有：在指定目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：装配独立项目（内存 Git 世界 dev 基线含其他条目 REQ-20260901-003 目录内两个文档 +
// 一条已计划条目）并返回模拟 Agent、Git 观测句柄与目录。开发并发度固定 1：上报回执当场合回。
function f_world(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-cleanup-merge-')));
  const board = `${root}/agent-team-board`;
  t.after(() => { fs.rmSync(root, { recursive: true, force: true }); });
  // 工作区布局须额外排除存放根依赖链接（BUG-20261221-012），否则已装依赖被内存卷误判缺失
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT, ...i_dependencyExcludeRoots()] });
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
  f_write(root, `${f_ITEM_REL}/README.md`, `# ${f_ID} 清理重试示例\n\n## 背景\n\n这是一条用于验证已合回条目清理重试行为的示例需求，说明文字足够长。\n\n## 痛点\n\n合回后主仓同一文件被改动会让清理永久卡死，说明文字足够长。\n\n## 规格\n\n清理重试按合并带回并续跑复验，说明文字足够长。\n`);
  f_write(root, `${f_ITEM_REL}/design.md`, `# 设计 — ${f_ID}\n\n示例设计说明。\n`);
  fs.writeFileSync(`${board}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'requirement', title: '清理重试示例', status: 'planned', createdAt: '2026-12-22T00:00:00.000Z', history: [] }));
  // 带回组对象：其他条目（REQ-20260901-003）条目目录内的两个文档，dev 基线即含
  f_write(root, f_DOC, f_DOC_BASE);
  f_write(root, f_GUIDE, f_GUIDE_BASE);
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

// 私有：开发期现场——写实现文件、按场景改动/删除其他条目目录文档（带回组，本单不提交）并
// 登记断言内容/删除的关联用例。BUG-20261222-015 起根文档改动一律随 doc 组进 dev：不再有也
// 不需要反向声明，其他条目目录文件的改动天然落 returned 组。options：doc（改动的其他条目
// 文档相对路径）、absent（true 表示删除该文档）、docText（改动后的文档内容）。
function f_stageWorktree(wt, { doc, absent = false, docText = '' }) {
  f_write(wt, 'src/fix.js', 'export const fix = 1;\n');
  if (absent) fs.rmSync(path.join(wt, doc));
  else f_write(wt, doc, docText);
  const ref = JSON.stringify({ path: f_CASE_REL, method: 'testExample' });
  f_write(wt, `${f_ITEM_REL}/test-cases.md`, '# 测试用例\n\n## 用例统计\n\n关联用例：带回组文件带回核验。\n\n```code-ref-js\n' + ref + '\n```\n');
  f_write(wt, f_CASE_REL, absent ? f_CASE_ABSENCE_SOURCE : f_CASE_LINE_SOURCE);
}

// 私有：控制关联用例进程的结果——按执行时刻的真实文件状态回包。主仓前 forceMainFailures
// 轮按与本单无关的瞬时失败回包（模拟实测条目「首轮复验失败、现场保留」的时序），之后按
// passCheck 的真实断言回包；每次运行记入 calls（'worktree' | 'main'）。
function f_controlCase(t, root, calls, { forceMainFailures = 0, passCheck } = {}) {
  let mainRuns = 0;
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun((call) => {
    if (!call.argv.includes('--test') || !call.argv.some((arg) => arg.endsWith(f_CASE_REL))) return undefined;
    const cwd = call.options.cwd;
    const inMain = cwd === root;
    calls.push(inMain ? 'main' : 'worktree');
    if (inMain) mainRuns += 1;
    const failed = (inMain && mainRuns <= forceMainFailures) || !passCheck(cwd);
    return { status: failed ? 1 : 0, stdout: `${failed ? 'not ok' : 'ok'} 1 - 关联用例\n`, stderr: '' };
  });
}

// 私有：主仓文件是否含工作区改动行（SC-01 至 SC-03 的真实断言）。
function f_linePresent(cwd) {
  try { return fs.readFileSync(path.join(cwd, f_DOC), 'utf8').includes(f_LINE); } catch { return false; }
}

// 私有：模拟后续条目的文档提交——主仓对同一文件写入新内容并提交（本单合回之后发生）。
function f_commitMainDoc(root, git, rel, text) {
  f_write(root, rel, text);
  git.i_run(['add', '--', rel]);
  git.i_run(['commit', '-m', 'doc: 后续条目的文档提交']);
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
 * 场景：EXPECT-01（SC-01）主仓续写形态——合回带回的行已被后续提交保留并追加别的改动时，
 * 重试收口识别「工作区改动已包含在主仓现状」，不重复写盘、受理放行；dev 已前进时普通重试
 * 沿前进护栏停在「主工作区已前进」指引失败（复验不执行），人工 --at-current 续跑复验并完成清理。
 * 输入：【文件】dev 基线含其他条目 REQ-20260901-003 的条目说明；条目工作区改该说明（未提交、
 * 随 returned 组带回）并登记关联用例，report、run receipt（首轮主仓复验按无关瞬时失败拦截
 * 留现场）；随后主仓对同一文件续写并提交（保留带回的行、另改背景行）；【命令】
 * atb worktree-cleanup --json，再按指引 atb worktree-cleanup --at-current --json。
 * 预期：普通重试不再报「无法安全带回」，停在明确待处理失败——原因含「主工作区已前进」与
 * --at-current 指引，复验不执行（关联用例进程不新增运行），主仓不重复写盘；--at-current 重试
 * committed 且无失败原因，复验只重跑主仓一次；主仓内容含工作区行与续写改动（已被后续提交
 * 包含，主仓树保持干净、不产生未提交差异）；dev 树保持后续提交版本（带回不产生提交）；
 * 工作区目录与记录清理。
 * 单号：BUG-20261222-014
 */
test('SC-01 主仓续写后重试按合并受理放行并完成清理', async function testRetryAcceptsMergedMainRepoContent(t) {
  const calls = [];
  const { agent, git, root, board } = f_world(t);
  const next = await f_claim(agent);
  const wt = next.worktree.path;
  f_stageWorktree(wt, { doc: f_DOC, docText: f_WT_DOC });
  f_controlCase(t, root, calls, { forceMainFailures: 1, passCheck: f_linePresent });
  // 输入：上报并交 reported 回执（合回成功，首轮主仓复验无关失败，现场保留）
  const receipt = await f_reportAndReceipt(agent, next);
  assert.equal(receipt.autoCommit.status, 'failed', `前置：首轮主仓复验应失败留现场：${JSON.stringify(receipt.autoCommit)}`);
  assert.equal((await agent.json(['show', next.itemId])).worktree.state, 'cleanup-pending', '前置：现场应停在清理待处理');
  assert.equal(fs.readFileSync(path.join(root, f_DOC), 'utf8'), f_WT_DOC, '前置：合回时应已把工作区改动带回主仓（先带回后复验）');
  // 输入：主仓后续条目续写同一文件并提交（保留带回的行，另改背景行）
  const mainAfterCommit = f_WT_DOC.replace('基线背景说明。', '背景补充：重试口径按中英文双份同步维护。');
  f_commitMainDoc(root, git, f_DOC, mainAfterCommit);
  // 输入：人工重试收口（dev 已前进：普通重试完成带回解析后沿前进护栏停在待处理）
  const retry = await agent.run(['worktree-cleanup', next.itemId, '--json']);
  const parsed = JSON.parse(retry.out);
  // 预期 1：不再卡「无法安全带回」；停在明确待处理失败，原因含「主工作区已前进」与恢复入口
  assert.equal(parsed.status, 'failed', `dev 已前进时普通重试应停在待处理：${retry.out}${retry.err}`);
  assert.ok(String(parsed.reason || '').includes('主工作区已前进'), `失败原因应说明主工作区已前进：${retry.out}`);
  assert.ok(String(parsed.reason || '').includes('--at-current'), `失败原因应给出在当前 dev 上重新复验入口：${retry.out}`);
  assert.ok(!String(parsed.reason || '').includes('无法安全带回'), `不应再报笼统的无法安全带回：${retry.out}`);
  assert.equal(parsed.worktreeState, 'cleanup-pending', `普通重试后现场应保留：${retry.out}`);
  assert.deepEqual(calls, ['worktree', 'main'], `普通重试不应执行复验：${JSON.stringify(calls)}`);
  // 预期 2：续写形态受理放行——主仓内容不重复写盘
  assert.equal(fs.readFileSync(path.join(root, f_DOC), 'utf8'), mainAfterCommit, `续写形态应不重复写盘（主仓现状已包含工作区改动）：${fs.readFileSync(path.join(root, f_DOC), 'utf8')}`);
  // 输入：人工按指引在当前 dev 上重新复验
  const current = await agent.run(['worktree-cleanup', next.itemId, '--at-current', '--json']);
  const done = JSON.parse(current.out);
  // 预期 3：重新复验完成清理且无失败原因，复验只重跑主仓一次
  assert.equal(done.status, 'committed', `在当前 dev 上重新复验应完成：${current.out}${current.err}`);
  assert.ok(!done.reason, `完成后不应再有失败原因：${current.out}`);
  assert.deepEqual(calls, ['worktree', 'main', 'main'], `重新复验应只重跑主仓复验一次：${JSON.stringify(calls)}`);
  // 预期 4：主仓内容含工作区行与主仓续写改动（已被后续提交包含，受理放行不写盘、树保持干净）
  const mainText = fs.readFileSync(path.join(root, f_DOC), 'utf8');
  assert.equal(mainText, mainAfterCommit, `主仓应保留续写内容（含工作区行，不重复写盘）：${JSON.stringify(mainText)}`);
  const lines = f_dirtyLines(git, f_DOC);
  assert.equal(lines.length, 0, `续写形态受理放行不应产生未提交差异：${JSON.stringify(lines)}`);
  // 预期 5：dev 树保持后续提交版本（带回不产生任何提交）
  assert.equal(git.i_run(['show', `HEAD:${f_DOC}`]).stdout, mainAfterCommit, 'dev 树应保持后续提交版本（带回不产生提交）');
  // 预期 6：工作区目录与记录清理，条目保持已合入
  assert.equal(fs.existsSync(wt), false, '重试成功后工作区目录应删除');
  assert.equal((await agent.json(['show', next.itemId])).worktree, null, '重试成功后工作区记录应清理');
  assert.equal(f_itemStatus(board, next.itemId), 'merged', '条目应保持已合入');
});

/**
 * 场景：EXPECT-01（SC-02）不相交改写形态——主仓后续提交丢失带回的行、在另一行做了自己的
 * 改动时，重试按三方合并把工作区改动并回主仓（写回合并结果）；dev 已前进时普通重试沿前进
 * 护栏停在「主工作区已前进」指引失败（复验不执行），人工 --at-current 续跑复验并完成清理。
 * 输入：同 SC-01 的现场；主仓后续提交把其他条目说明写成「背景行改动、不含工作区行」；
 * 【命令】atb worktree-cleanup --json，再按指引 atb worktree-cleanup --at-current --json。
 * 预期：普通重试完成合并写回后停在「主工作区已前进」指引失败，主仓已是合并结果且保持未提交；
 * --at-current 重试 committed 且无失败原因，复验只重跑主仓一次；主仓内容逐字节保持合并结果
 * （工作区行并回、主仓改动保留）；dev 树保持后续提交版本（带回只改工作树、不产生提交）；
 * 工作区目录与记录清理。
 * 单号：BUG-20261222-014
 */
test('SC-02 不相交改写后重试把干净合并结果写回主仓', async function testRetryWritesCleanMergeIntoMainRepo(t) {
  const calls = [];
  const { agent, git, root, board } = f_world(t);
  const next = await f_claim(agent);
  const wt = next.worktree.path;
  f_stageWorktree(wt, { doc: f_DOC, docText: f_WT_DOC });
  f_controlCase(t, root, calls, { forceMainFailures: 1, passCheck: f_linePresent });
  const receipt = await f_reportAndReceipt(agent, next);
  assert.equal(receipt.autoCommit.status, 'failed', `前置：首轮主仓复验应失败留现场：${JSON.stringify(receipt.autoCommit)}`);
  // 输入：主仓后续提交改写同一文件（背景行改动，不含工作区带回的行——基于 dev 版本编写）
  const mainAfterCommit = f_DOC_BASE.replace('基线背景说明。', '背景以中英文双份同步维护。');
  f_commitMainDoc(root, git, f_DOC, mainAfterCommit);
  // 输入：人工重试收口（dev 已前进：普通重试完成合并写回后沿前进护栏停在待处理）
  const retry = await agent.run(['worktree-cleanup', next.itemId, '--json']);
  const parsed = JSON.parse(retry.out);
  // 预期 1：合并写回已落地，随后停在「主工作区已前进」指引失败，复验不执行
  assert.equal(parsed.status, 'failed', `dev 已前进时普通重试应停在待处理：${retry.out}${retry.err}`);
  assert.ok(String(parsed.reason || '').includes('主工作区已前进'), `失败原因应说明主工作区已前进：${retry.out}`);
  assert.ok(String(parsed.reason || '').includes('--at-current'), `失败原因应给出在当前 dev 上重新复验入口：${retry.out}`);
  assert.ok(!String(parsed.reason || '').includes('无法安全带回'), `不应再报笼统的无法安全带回：${retry.out}`);
  assert.deepEqual(calls, ['worktree', 'main'], `普通重试不应执行复验：${JSON.stringify(calls)}`);
  // 预期 2：主仓已是两方改动的合并结果——工作区行并回，主仓改动保留，内容逐字节符合预期
  const expected = f_DOC_BASE.replace('基线背景说明。', '背景以中英文双份同步维护。').replace('基线规格说明。', f_LINE);
  const mergedText = fs.readFileSync(path.join(root, f_DOC), 'utf8');
  assert.equal(mergedText, expected, `普通重试应把合并结果写回主仓：${JSON.stringify(mergedText)}`);
  const mergedLines = f_dirtyLines(git, f_DOC);
  assert.equal(mergedLines.length, 1, `合并写回应保持 ${f_DOC} 为未提交改动：${JSON.stringify(mergedLines)}`);
  assert.match(mergedLines[0], /^ M /, `合并结果应保持未提交（不进任何提交）：${JSON.stringify(mergedLines)}`);
  // 输入：人工按指引在当前 dev 上重新复验
  const current = await agent.run(['worktree-cleanup', next.itemId, '--at-current', '--json']);
  const done = JSON.parse(current.out);
  // 预期 3：重新复验完成清理且无失败原因，复验只重跑主仓一次
  assert.equal(done.status, 'committed', `在当前 dev 上重新复验应完成：${current.out}${current.err}`);
  assert.ok(!done.reason, `完成后不应再有失败原因：${current.out}`);
  assert.deepEqual(calls, ['worktree', 'main', 'main'], `重新复验应只重跑主仓复验一次：${JSON.stringify(calls)}`);
  // 预期 4：主仓内容逐字节保持合并结果（重新复验不改动主仓内容）
  const mainText = fs.readFileSync(path.join(root, f_DOC), 'utf8');
  assert.equal(mainText, expected, `主仓应保持两方改动的合并结果：${JSON.stringify(mainText)}`);
  const lines = f_dirtyLines(git, f_DOC);
  assert.equal(lines.length, 1, `合并写回应保持 ${f_DOC} 为未提交改动：${JSON.stringify(lines)}`);
  assert.match(lines[0], /^ M /, `合并结果应保持未提交（不进任何提交）：${JSON.stringify(lines)}`);
  // 预期 5：dev 树保持后续提交版本（带回只改工作树，不产生任何提交）
  assert.equal(git.i_run(['show', `HEAD:${f_DOC}`]).stdout, mainAfterCommit, 'dev 树应保持后续提交版本（带回不产生提交）');
  // 预期 6：工作区目录与记录清理
  assert.equal(fs.existsSync(wt), false, '重试成功后工作区目录应删除');
  assert.equal((await agent.json(['show', next.itemId])).worktree, null, '重试成功后工作区记录应清理');
});

/**
 * 场景：EXPECT-02（SC-03）同区域冲突——主仓后续提交与工作区改动改同一行且内容不同时，
 * 重试给出点名冲突文件与后续动作的明确失败，主仓内容零改动；人工把合并结果写入主仓后按
 * 前进护栏以 --at-current 重新复验，系统按主仓现状受理、把工作区版本另存备份并点名，完成清理。
 * 输入：同 SC-01 的现场；主仓后续提交把工作区改动的同一行改成人工稿；【命令】第一次
 * atb worktree-cleanup --json（无人处理），人工写主仓合并结果后 atb worktree-cleanup
 * --at-current --json（dev 已前进，普通重试会在受理后停在前进护栏指引，故按护栏以重新复验收敛）。
 * 预期：第一次重试 failed 原因含「带回冲突」与文件名、conflictFiles 点名，主仓内容与工作区
 * 目录原样保留；--at-current 重试 committed，主仓内容与人工写入一致，备份文件存在且为工作区
 * 版本，结果点名受理；工作区目录与记录清理；dev 树保持后续提交版本（带回不产生提交）。
 * 单号：BUG-20261222-014
 */
test('SC-03 冲突失败给可操作指引且人工合并后重试收敛', async function testConflictFailureGuidesManualMergeThenConverges(t) {
  const calls = [];
  const { agent, git, root, board } = f_world(t);
  const next = await f_claim(agent);
  const wt = next.worktree.path;
  f_stageWorktree(wt, { doc: f_DOC, docText: f_WT_DOC });
  f_controlCase(t, root, calls, { forceMainFailures: 1, passCheck: f_linePresent });
  const receipt = await f_reportAndReceipt(agent, next);
  assert.equal(receipt.autoCommit.status, 'failed', `前置：首轮主仓复验应失败留现场：${JSON.stringify(receipt.autoCommit)}`);
  // 输入：主仓后续提交把工作区改动的同一行改成人工稿（同区域、内容不同 → 冲突）
  const mainAfterCommit = f_DOC_BASE.replace('基线规格说明。', '规格以人工核对稿为准。');
  f_commitMainDoc(root, git, f_DOC, mainAfterCommit);
  // 输入：人工重试收口（第一次：无人处理）
  const firstRetry = await agent.run(['worktree-cleanup', next.itemId, '--json']);
  const first = JSON.parse(firstRetry.out);
  // 预期 1：明确失败——原因点名冲突文件与后续动作，不再报笼统「无法安全带回」
  assert.ok(String(first.reason || '').includes('带回冲突'), `失败原因应说明带回冲突：${firstRetry.out}`);
  assert.ok(String(first.reason || '').includes(f_DOC), `失败原因应点名冲突文件：${firstRetry.out}`);
  assert.ok(String(first.reason || '').includes('worktree-cleanup'), `失败原因应给出重试入口：${firstRetry.out}`);
  assert.ok(!String(first.reason || '').includes('无法安全带回'), `不应再报笼统的无法安全带回：${firstRetry.out}`);
  assert.ok(Array.isArray(first.conflictFiles) && first.conflictFiles.includes(f_DOC), `结果应点名冲突文件清单：${firstRetry.out}`);
  assert.equal((await agent.json(['show', next.itemId])).worktree.state, 'cleanup-pending', '冲突后现场应保留');
  // 预期 2：主仓内容零改动（不写冲突标记、不覆盖），工作区目录保留
  assert.equal(fs.readFileSync(path.join(root, f_DOC), 'utf8'), mainAfterCommit, `冲突时主仓文件不应被改动：${fs.readFileSync(path.join(root, f_DOC), 'utf8')}`);
  assert.equal(fs.existsSync(wt), true, '冲突时工作区目录应保留');
  // 输入：人工把合并结果写入主仓后按前进护栏以 --at-current 收敛（dev 已前进）
  const humanResolved = f_DOC_BASE.replace('基线规格说明。', `规格以人工核对稿为准（${f_LINE}）`);
  f_write(root, f_DOC, humanResolved);
  const secondRetry = await agent.run(['worktree-cleanup', next.itemId, '--at-current', '--json']);
  const second = JSON.parse(secondRetry.out);
  // 预期 3：受理人工结果并完成清理，主仓内容与人工写入一致
  assert.equal(second.status, 'committed', `人工处理后重新复验应完成：${secondRetry.out}${second.err}`);
  assert.ok(!second.reason, `受理后不应再有失败原因：${secondRetry.out}`);
  assert.ok(Array.isArray(second.resolvedConflicts) && second.resolvedConflicts.some((row) => row.rel === f_DOC), `结果应点名受理的冲突文件：${secondRetry.out}`);
  assert.equal(fs.readFileSync(path.join(root, f_DOC), 'utf8'), humanResolved, `主仓内容应保持人工写入的合并结果：${fs.readFileSync(path.join(root, f_DOC), 'utf8')}`);
  // 预期 4：工作区版本另存备份且内容一致（并入后可人工删除）
  const backup = path.join(board, 'runtime', 'workspaces', `${next.itemId}.merge-backup`, f_DOC);
  assert.equal(fs.readFileSync(backup, 'utf8'), f_WT_DOC, `工作区版本应另存备份：${backup}`);
  // 预期 5：工作区目录与记录清理，dev 树保持基线
  assert.equal(fs.existsSync(wt), false, '受理后工作区目录应删除');
  assert.equal((await agent.json(['show', next.itemId])).worktree, null, '受理后工作区记录应清理');
  assert.equal(git.i_run(['show', `HEAD:${f_DOC}`]).stdout, mainAfterCommit, 'dev 树应保持后续提交版本（带回不产生提交）');
});

/**
 * 场景：EXPECT-03（SC-04）删除遇主仓被改——工作区未带回改动是删除其他条目目录内的过期设计
 * 稿，主仓后续提交又把该文件恢复并修订时，重试保留主仓内容、明确点名删除未带回；dev 已前进时
 * 普通重试沿前进护栏停在指引失败，--at-current 复验按主仓实际内容如实失败；人工确认接受删除
 * （删除主仓文件）后 --at-current 重试完成清理。
 * 输入：【文件】dev 基线含其他条目 REQ-20260901-003 的设计稿；条目工作区删除它（未提交、随
 * returned 组带回）并登记「文件应不存在」关联用例，report、run receipt（首轮主仓复验无关失败
 * 留现场）；主仓后续提交恢复该设计稿（他人新内容）；【命令】atb worktree-cleanup --json（普通
 * 重试）、atb worktree-cleanup --at-current --json（未处理删除）、人工删除主仓文件后再次 --at-current。
 * 预期：第一次重试不再报「无法安全带回」，停在「主工作区已前进」指引失败，结果点名删除未带回
 * （keptMainFiles）、主仓内容保留；--at-current 重试复验按主仓实际内容如实失败（关联用例真实
 * 重跑）、现场保留；人工删除主仓文件后 --at-current 重试 committed，主仓保持未提交删除，
 * dev 树内容不变，工作区目录与记录清理。
 * 单号：BUG-20261222-014
 */
test('SC-04 删除遇主仓被改时保留主仓内容并明确透出', async function testKeepsMainRepoContentWhenWorktreeDeletedFileChanged(t) {
  const calls = [];
  const { agent, git, root, board } = f_world(t);
  const next = await f_claim(agent);
  const wt = next.worktree.path;
  f_stageWorktree(wt, { doc: f_GUIDE, absent: true });
  const absentPass = (cwd) => !fs.existsSync(path.join(cwd, f_GUIDE));
  f_controlCase(t, root, calls, { forceMainFailures: 1, passCheck: absentPass });
  const receipt = await f_reportAndReceipt(agent, next);
  assert.equal(receipt.autoCommit.status, 'failed', `前置：首轮主仓复验应失败留现场：${JSON.stringify(receipt.autoCommit)}`);
  assert.equal(fs.existsSync(path.join(root, f_GUIDE)), false, '前置：合回时应已按删除带回（主仓文件已删）');
  // 输入：主仓后续提交恢复并修订该设计稿（他人新内容）
  const restored = `# 设计 — ${f_OTHER_ID}\n\n他人恢复并修订的设计说明。\n`;
  f_commitMainDoc(root, git, f_GUIDE, restored);
  // 输入：人工重试收口（第一次：普通重试，dev 已前进）
  const firstRetry = await agent.run(['worktree-cleanup', next.itemId, '--json']);
  const first = JSON.parse(firstRetry.out);
  // 预期 1：不再卡「无法安全带回」；沿前进护栏停在指引失败（复验不执行），结果点名删除未带回
  assert.equal(first.status, 'failed', `dev 已前进时普通重试应停在待处理：${firstRetry.out}${firstRetry.err}`);
  assert.ok(String(first.reason || '').includes('主工作区已前进'), `失败原因应说明主工作区已前进：${firstRetry.out}`);
  assert.ok(!String(first.reason || '').includes('无法安全带回'), `不应再报笼统的无法安全带回：${firstRetry.out}`);
  assert.ok(Array.isArray(first.keptMainFiles) && first.keptMainFiles.includes(f_GUIDE), `结果应点名删除未带回：${firstRetry.out}`);
  assert.equal(fs.readFileSync(path.join(root, f_GUIDE), 'utf8'), restored, `主仓内容应保留他人新内容：${fs.readFileSync(path.join(root, f_GUIDE), 'utf8')}`);
  assert.equal(fs.existsSync(wt), true, '删除未带回时工作区目录应保留');
  assert.deepEqual(calls, ['worktree', 'main'], `普通重试不应执行复验：${JSON.stringify(calls)}`);
  // 输入：人工未处理删除，按护栏以 --at-current 重新复验（复验如实反映主仓现状）
  const honest = await agent.run(['worktree-cleanup', next.itemId, '--at-current', '--json']);
  const honestParsed = JSON.parse(honest.out);
  // 预期 2：复验按主仓实际内容如实失败（用例断言文件应不存在），现场保留待人工决定
  assert.equal(honestParsed.status, 'failed', `删除未带回时复验应如实失败：${honest.out}${honest.err}`);
  assert.ok(!String(honestParsed.reason || '').includes('主工作区已前进'), `重新复验应真实执行而非停在前进护栏：${honest.out}`);
  assert.deepEqual(calls, ['worktree', 'main', 'main'], `重新复验应重跑主仓关联用例：${JSON.stringify(calls)}`);
  assert.equal((await agent.json(['show', next.itemId])).worktree.state, 'cleanup-pending', '现场应保留待人工决定');
  // 输入：人工确认接受删除——删除主仓文件后按 --at-current 重试
  fs.rmSync(path.join(root, f_GUIDE));
  const secondRetry = await agent.run(['worktree-cleanup', next.itemId, '--at-current', '--json']);
  const second = JSON.parse(secondRetry.out);
  // 预期 3：清理完成，主仓保持未提交删除，dev 树内容不变
  assert.equal(second.status, 'committed', `人工接受删除后重试应完成：${secondRetry.out}${second.err}`);
  const lines = f_dirtyLines(git, f_GUIDE);
  assert.equal(lines.length, 1, `主仓应保持 ${f_GUIDE} 的未提交删除：${JSON.stringify(lines)}`);
  assert.match(lines[0], /^ D /, `删除应保持未提交形态：${JSON.stringify(lines)}`);
  assert.equal(git.i_run(['show', `HEAD:${f_GUIDE}`]).status, 0, 'dev 树里他人恢复的内容应保留');
  // 预期 4：工作区目录与记录清理
  assert.equal(fs.existsSync(wt), false, '清理完成后工作区目录应删除');
  assert.equal((await agent.json(['show', next.itemId])).worktree, null, '清理完成后工作区记录应清理');
});
