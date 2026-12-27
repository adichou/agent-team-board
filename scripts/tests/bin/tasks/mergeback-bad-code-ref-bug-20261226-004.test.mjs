// 覆盖面：并发模式延迟合回在条目用例文档含「写法不合规的 code-ref 引用块」时整体合回失败
//（BUG-20261226-004）——合回前验证读取登记用例时应跳过坏块、不让一个引用块写法问题把整条合回
// 打成失败（SC-01）；合回失败留痕与输出应保留完整堆栈，不能只剩一行摘要（SC-02）；本轮确实
// 处理过且有失败条目时，合回输出与全量测试说明须点名这些条目并说明被测 dev 不含它们（SC-03）；
// 坏引用块应在上报、回执与分析回执处被拦下并提示修正（SC-04 至 SC-06，人工确认 UC-01 的结论）。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实认领 / 上报 / 串行合回 / 留痕；
// 环境边界走 litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git）。
// 坏引用块取自真实事故的原文形状（键没加引号的 path: / method: 两行，不是合法 JSON）；合回失败
// 由「注入一次 git commit 失败」真实触发（与 BUG-20261217-014 同口径）。npm 边界装配可通过的
// npm test，命令账本作外部命令观测面。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import os from 'litenvi-node/lite-os.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import path from 'node:path';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_sourceExcludeRoots } from '../../lib/installed-atb.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_PASS_TAP = '# tests 8\n# pass 8\n# fail 0\n';

// 私有：装配 npm 命令边界——npm run lint 恒成功；npm test 的退出码与输出可配置，每次调用记进
// 共享账本 calls 供外部命令边界观测。
function f_installNpm(calls, { testStatus = 0, testStdout = '' } = {}) {
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv, ctx) {
      calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
      if (argv[0] === 'run' && argv[1] === 'lint') return { status: 0, stdout: '', stderr: '' };
      if (argv[0] === 'test') return { status: testStatus, stdout: testStdout, stderr: '' };
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm run lint 与 npm test\n' };
    },
  });
}

// 私有：装配独立项目（Git 世界 dev 基线 + N 条已计划条目）并返回 Agent 与 npm 账本。
// 条目状态与文档属测试夹具装配（内存卷样例世界），不是看板应用数据直写。
function f_world(t, { items = 1, npm = null, litenvi = false } = {}) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-merge-badref-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); });
  fs.t_mock({ exclude: i_sourceExcludeRoots() });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  const calls = [];
  if (npm) f_installNpm(calls, npm);
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  // 被测项目用最小清单：合回编排与全量测试边界由 npm 命令账本观测，不把 litenvi 专属门槛混进来。
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' }, ...(litenvi ? { devDependencies: { 'litenvi-node': '*' } } : {}) }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  for (let i = 1; i <= items; i++) {
    const id = `REQ-20261217-30${i}`;
    fs.writeFileSync(`${f_BOARD}/runtime/status/${id}.json`, JSON.stringify({ id, type: 'requirement', status: 'planned', title: `合回重跑条目 ${i}`, createdAt: `2026-12-17T00:0${i}:00Z`, history: [] }));
    const doc = `${f_BOARD}/data/requirements/${id}`;
    fs.mkdirSync(doc, { recursive: true });
    fs.writeFileSync(`${doc}/README.md`, `# ${id} 合回重跑条目 ${i}\n`);
    fs.writeFileSync(`${doc}/design.md`, `# 设计 ${id}\n`);
  }
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 BUG-20261217-014']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), f_ROOT, f_BOARD, calls };
}

// 私有：模拟开发子代理完整上报——loop next、认领、在工作区写实现文件、report（报告由 CLI 生成）、receipt。
// 返回 { claim, receipt }：receipt 为解析后的回执 JSON（失败时 null）。
async function f_reportCycle(agent, owner, afterClaim = null) {
  const claimed = await agent.run(['loop', 'next', '--by', owner, '--json']);
  if (claimed.code !== 0) return { claim: null, receipt: null };
  const claim = JSON.parse(claimed.out.trim());
  if (!claim.itemId) return { claim: null, receipt: null };
  const claimedNow = await agent.run(['claim', claim.itemId, '--by', owner, '--run', claim.runId]);
  if (claimedNow.code !== 0) return { claim: null, receipt: null };
  const worktree = (await agent.json(['show', claim.itemId])).worktree;
  if (afterClaim) afterClaim(claim, worktree);
  fs.mkdirSync(path.join(worktree.path, 'src'), { recursive: true });
  fs.writeFileSync(path.join(worktree.path, 'src', `feat-${owner}.js`), `export const feat = '${owner}';\n`);
  const reportRun = await agent.run(['report', claim.itemId, '--framework', 'node --test', '--summary', '样例上报', '--by', owner, '--run', claim.runId]);
  if (reportRun.code !== 0) return { claim, receipt: null };
  const receiptRun = await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  const receipt = receiptRun.code === 0 ? JSON.parse(receiptRun.out.trim()) : null;
  return { claim, receipt };
}

// 私有：断言消息里只放可打印净化后的命令输出尾部——CLI 输出可能含控制字节，原样内嵌断言消息
// 会卡住 node:test 的失败报告器，统一过 f_tail。
function f_tail(value) {
  return String(value ?? '').replace(/[^\x20-\x7e\u4e00-\u9fff]/g, ' ').trim().slice(0, 200);
}

// 私有：真实事故里的坏引用块原文形状（键未加引号，不是合法 JSON）——冒号后紧跟 scripts/ 路径，
// 被当成 JSON 解析时报 Unexpected token 'p', "path: scri"...。
const f_BAD_CODE_REF_DOC = [
  '# 用例 — 示例',
  '',
  '## 用例统计',
  '',
  '总数 1。',
  '',
  '## 具体用例',
  '',
  '##### SC-01 示例用例',
  '',
  '```code-ref-js',
  'path: scripts/tests/config/package-fields.test.mjs',
  'method: test_release_version',
  '```',
  '',
].join('\n');

// 私有：读运行账本里的合回留痕。工作区条目的串行合回（i_retryAutoCommit 的工作区分支）把结果写进
// run.json 的 autoCommit 字段；auto-commit.json 只在无工作区的快照归因路径才写，工作区路径不产生。
function f_autoCommitOf(f_BOARD, runId) {
  return JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/dispatch/runs/${runId}/run.json`, 'utf8')).autoCommit;
}

// 私有：读条目工作区登记里的合回留痕（runtime/workspaces/<条目>.json）——短原因 reason 与
// 完整原因 errorFull 都保存在这里。
function f_mergeRecordOf(f_BOARD, itemId) {
  return JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/workspaces/${itemId}.json`, 'utf8'));
}

// 私有：装配「1 条条目已上报、待串行合回」的世界，并在合回期间注入 git commit 失败（首轮合回内
// 全部 commit 失败，只影响这一条条目）。返回 agent、条目号与运行号。
async function f_pendingMergeWorld(t) {
  const world = f_world(t, { npm: { testStatus: 0, testStdout: f_PASS_TAP } });
  const cycle = await f_reportCycle(world.agent, 'w1');
  assert.ok(cycle.claim, '装配：上报周期应成功');
  mgr.command('git').t_onRun((call) => {
    if (call.argv[0] === 'commit') return { status: 1, stdout: '', stderr: 'fatal: 注入的合回失败（样例世界）' };
    return undefined;
  });
  return { ...world, itemId: cycle.claim.itemId, runId: cycle.claim.runId };
}

// 私有：堆栈行的形状——换行后缩进、「at 」开头、落在某个 .mjs 文件的行列号上。
const f_STACK_LINE_RE = /\n\s+at [^\n]+\.mjs:\d+:\d+/;

/**
 * 场景：SC-01 条目用例文档里有写法不合规的 code-ref 引用块时，并发模式延迟合回仍然成功。
 * 输入：【Git 世界】1 条条目完整上报（延迟合回），条目工作区的 test-cases.md 含一个键未加引号的
 * 坏引用块（真实事故原文形状）；【命令】loop mergeback --json。
 * 预期：上报回执的 autoCommit.status 为 deferred（确属延迟合回）；本轮合回 merged 为 1、failed 为 0；
 * 运行账本 autoCommit.status 为 committed；dev 历史含本单的承载提交（主题带条目编号）。
 * 现状缺陷：合回失败 1 条，原因只剩一行 JSON 解析错误摘要。
 * 单号：BUG-20261226-004（EXPECT-01）。
 */
test('SC-01 坏引用块不阻断延迟合回', async function testBadCodeRefBlockDoesNotFailMergeback(t) {
  const world = f_world(t, { npm: { testStatus: 0, testStdout: f_PASS_TAP } });
  const cycle = await f_reportCycle(world.agent, 'w1', (claim, worktree) => {
    fs.writeFileSync(path.join(worktree.path, 'agent-team-board/data/requirements', claim.itemId, 'test-cases.md'), f_BAD_CODE_REF_DOC);
  });
  assert.ok(cycle.claim, '装配：上报周期应成功');
  // 预期 0（基线）：回执属延迟合回
  assert.equal(cycle.receipt && cycle.receipt.autoCommit && cycle.receipt.autoCommit.status, 'deferred',
    '基线：上报回执的 autoCommit.status 应为 deferred');
  // 输入：在途清零后串行合回
  const merged = await world.agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(merged.code, 0, `串行合回应正常结束：${f_tail(merged.err || merged.out)}`);
  const payload = JSON.parse(merged.out.trim());
  // 预期 1：本轮合回成功 1 条、失败 0 条
  assert.deepEqual([payload.merged, payload.failed], [1, 0], `坏引用块不应让合回失败：${f_tail(merged.out)}`);
  // 预期 2：运行账本留痕为 committed
  assert.equal(f_autoCommitOf(world.f_BOARD, cycle.claim.runId).status, 'committed', '合回留痕 autoCommit.status 应为 committed');
  // 预期 3：dev 历史含本单承载提交
  const devLog = i_gitFace(world.f_ROOT).i_run(['log', 'dev', '--format=%s', '-5']).stdout;
  assert.match(devLog, new RegExp(cycle.claim.itemId), `dev 历史应含本单承载提交（实际主题：${f_tail(devLog)}）`);
});

/**
 * 场景：SC-02 合回失败时，留痕与输出保留完整堆栈。
 * 输入：【Git 世界】1 条条目上报后在串行合回的整理提交阶段注入 git commit 失败；
 * 【命令】loop mergeback（文本输出）。
 * 预期：工作区登记为 merge-failed；登记的 errorFull 含堆栈行（「at 」开头、带 .mjs 文件与行列号）；
 * 合回的文本输出能看到同一份堆栈。
 * 现状缺陷：errorFull 只有异常消息一行（没有堆栈），输出只有「合回失败：…」一行摘要。
 * 单号：BUG-20261226-004（EXPECT-02）。
 */
test('SC-02 合回失败留痕与输出保留完整堆栈', async function testMergeFailureKeepsStackTrace(t) {
  const { agent, itemId, f_BOARD } = await f_pendingMergeWorld(t);
  assert.ok(itemId, '装配：应拿到待合回的条目号');
  // 输入：串行合回（文本输出，整理提交阶段 commit 失败）
  const merged = await agent.run(['loop', 'mergeback', '--by', 'merger']);
  assert.equal(merged.code, 0, `串行合回应正常结束：${f_tail(merged.err || merged.out)}`);
  const record = f_mergeRecordOf(f_BOARD, itemId);
  // 预期 0（基线）：本轮合回确实失败
  assert.equal(record.state, 'merge-failed', '基线：注入 commit 失败后工作区登记应为 merge-failed');
  // 预期 1：留痕的完整原因含堆栈行（文件与行列号），不只一行摘要
  assert.match(String(record.errorFull || ''), f_STACK_LINE_RE, `合回失败的 errorFull 应保留完整堆栈（实际：${f_tail(record.errorFull)}）`);
  // 预期 2：合回输出能看到同一份完整堆栈
  assert.match(String(merged.out || ''), f_STACK_LINE_RE, `合回输出应打印完整堆栈（实际：${f_tail(merged.out)}）`);
});

/**
 * 场景：SC-03 本轮处理过且有合回失败条目时，合回输出须点名失败条目并说明被测 dev 不含它们。
 * 输入：【Git 世界】1 条条目上报后在串行合回的整理提交阶段注入 git commit 失败，随后的全量测试
 * 按通过留痕；【命令】loop mergeback --json。
 * 预期：本轮 failed 为 1 且全量测试按通过留痕；返回的 unmerged 清单含该条目（条目号与运行号对得上）；
 * notice 点名条目号、写明「被测 dev 不含这些条目」「合回尚未完成」并给出处理入口；
 * notice 不写「待合回条目已逐条处理完」。
 * 现状缺陷：notice 写「待合回条目已逐条处理完，全量测试已由 ATB 自动发起并真实通过…」，
 * 对失败条目只字不提。
 * 单号：BUG-20261226-004（EXPECT-03）。
 */
test('SC-03 本轮有失败条目时输出点名并说明被测 dev 不含它们', async function testProcessedFailureIsNamedInNotice(t) {
  const { agent, itemId, runId } = await f_pendingMergeWorld(t);
  assert.ok(itemId && runId, '装配：应拿到待合回的条目号与运行号');
  // 输入：串行合回（整理提交阶段 commit 失败，全量测试通过）
  const merged = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(merged.code, 0, `串行合回应正常结束：${f_tail(merged.err || merged.out)}`);
  const payload = JSON.parse(merged.out.trim());
  // 预期 0（基线）：本轮确实处理了这一条，且全量测试已通过留痕
  assert.equal(payload.failed, 1, '基线：本轮合回应有 1 条失败');
  assert.equal(payload.fulltest && payload.fulltest.status, 'passed', '基线：本轮全量测试应按通过留痕');
  // 预期 1：unmerged 清单点名该条目
  const unmerged = Array.isArray(payload.unmerged) ? payload.unmerged : [];
  assert.ok(unmerged.some((e) => e.itemId === itemId && e.runId === runId),
    `合回输出应把本轮失败的条目列入未合回清单：${f_tail(merged.out)}`);
  // 预期 2：notice 点名条目、说明被测 dev 不含它、合回尚未完成，并给出处理入口
  const notice = String(payload.notice || '');
  assert.match(notice, new RegExp(itemId), `notice 应点名失败条目（实际：${f_tail(notice)}）`);
  assert.match(notice, /被测 dev 不含这些条目/, `notice 应说明被测 dev 不含失败条目（实际：${f_tail(notice)}）`);
  assert.match(notice, /合回尚未完成/, `notice 应说明合回尚未完成（实际：${f_tail(notice)}）`);
  assert.match(notice, /autocommit|任务页/, `notice 应给出处理入口（实际：${f_tail(notice)}）`);
  // 预期 3：notice 不写「待合回条目已逐条处理完」
  assert.doesNotMatch(notice, /待合回条目已逐条处理完/, `有失败条目时 notice 不得写「待合回条目已逐条处理完」（实际：${f_tail(notice)}）`);
});

// 私有：给内存世界加一条已接受、待分析的 Bug 条目（文档三件齐；用例文档里带坏引用块），供
// 「分析回执拦下坏引用块」的用例装配。
function f_seedAcceptedBug(f_BOARD, id) {
  fs.writeFileSync(`${f_BOARD}/runtime/status/${id}.json`, JSON.stringify({ id, type: 'bug', status: 'accepted', title: '坏引用块拦下', createdAt: '2026-12-17T00:00:00Z', history: [] }));
  const doc = `${f_BOARD}/data/bugs/${id}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, [
    `# ${id} 坏引用块拦下`, '', '## 问题现象', '用例文档里的坏引用块没有被拦下。', '',
    '## 复现步骤', '1. 写入坏引用块后上报或交分析回执。', '',
    '## 预期行为', '', '- EXPECT-01 拦下：坏引用块在上报与分析回执处被拦下并提示修正。验收：回执被拒绝、提示点名引用块。', '',
    '### 界面设计', '', '不涉及界面改动。', '', '#### 界面展示', '', '不涉及界面改动。', '',
  ].join('\n'));
  fs.writeFileSync(`${doc}/design.md`, '# 设计\n');
  fs.writeFileSync(`${doc}/test-cases.md`, [
    '# 用例', '', '## 用例统计', '', '总数 1。', '',
    '### 场景登记', '', '- SCEN-01 坏引用块进到分析回执（对应：EXPECT-01 SC-01）', '',
    '## 具体用例', '', '### EXPECT-01 拦下', '', '##### SC-01 示例用例', '',
    '```code-ref-js', 'path: scripts/tests/x.test.mjs', 'method: testX', '```', '',
  ].join('\n'));
}

// 私有：读 JSON 文件，文件不存在或损坏时返回 null（只读观测）。
function f_readJsonSafe(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    return null;
  }
}

/**
 * 场景：SC-04 条目用例文档含坏引用块时，上报（含只读试运行）被拦下并提示修正；改成合法写法后能重新上报。
 * 输入：【Git 世界】1 条条目认领后，在工作区的 test-cases.md 写入键未加引号的坏引用块（真实事故原文形状）；
 * 【命令】report --dry-run、report；随后把坏块改成合法 JSON 再 report。
 * 预期：试运行与正式上报都退出非 0，输出点名 test-cases.md 与「引用块 1」并给出含 "path" 的正确写法；
 * 被拦下时不写 test-report.md、条目仍在开发中；修正后上报成功并写出测试报告。
 * 现状缺陷：登记检查对坏块「跳过」，上报照常通过，坏块随文档一路带到合回。
 * 单号：BUG-20261226-004（EXPECT-04）。
 */
test('SC-04 坏引用块在上报处被拦下并提示修正', async function testBadCodeRefBlockBlocksReport(t) {
  const world = f_world(t, { litenvi: true });
  const next = await world.agent.run(['loop', 'next', '--by', 'w1', '--json']);
  const claim = JSON.parse(next.out.trim());
  assert.ok(claim.itemId, '装配：应领到条目');
  assert.equal((await world.agent.run(['claim', claim.itemId, '--by', 'w1', '--run', claim.runId])).code, 0, '装配：认领应成功');
  const worktree = (await world.agent.json(['show', claim.itemId])).worktree;
  const docDir = path.join(worktree.path, 'agent-team-board/data/requirements', claim.itemId);
  const casesFile = path.join(docDir, 'test-cases.md');
  fs.writeFileSync(casesFile, f_BAD_CODE_REF_DOC);
  // 输入：只读试运行
  const dry = await world.agent.run(['report', claim.itemId, '--dry-run', '--by', 'w1', '--run', claim.runId]);
  const dryText = `${dry.out}\n${dry.err}`;
  // 预期 1：试运行拦下并点名引用块、给出正确写法
  assert.notEqual(dry.code, 0, `坏引用块时试运行应以非 0 退出（实际输出：${f_tail(dryText)}）`);
  assert.match(dryText, /test-cases\.md/, `提示应点名用例文档（实际：${f_tail(dryText)}）`);
  assert.match(dryText, /引用块 1/, `提示应点名第几个引用块（实际：${f_tail(dryText)}）`);
  assert.match(dryText, /"path"/, `提示应给出带双引号键的正确写法（实际：${f_tail(dryText)}）`);
  // 输入：正式上报
  const report = await world.agent.run(['report', claim.itemId, '--framework', 'node --test', '--summary', '样例上报', '--by', 'w1', '--run', claim.runId]);
  // 预期 2：正式上报被拦下，不写测试报告，条目仍在开发中（可修正后重报）
  assert.notEqual(report.code, 0, `坏引用块时正式上报应被拦下（实际输出：${f_tail(report.out)}）`);
  assert.equal(fs.existsSync(path.join(docDir, 'test-report.md')), false, '被拦下时不应写 test-report.md');
  assert.equal(f_readJsonSafe(`${world.f_BOARD}/runtime/status/${claim.itemId}.json`).status, 'in-progress', '被拦下时条目应仍在开发中');
  // 输入：把坏块改成合法写法后重新上报
  fs.writeFileSync(casesFile, f_BAD_CODE_REF_DOC.replace('path: scripts/tests/config/package-fields.test.mjs\nmethod: test_release_version', '{"path": "scripts/tests/config/package-fields.test.mjs", "method": "test_release_version"}'));
  const again = await world.agent.run(['report', claim.itemId, '--framework', 'node --test', '--summary', '样例上报', '--by', 'w1', '--run', claim.runId]);
  // 预期 3：修正后上报成功并写出测试报告
  assert.equal(again.code, 0, `修正后重新上报应成功：${f_tail(again.err || again.out)}`);
  assert.equal(fs.existsSync(path.join(docDir, 'test-report.md')), true, '修正后上报应写出 test-report.md');
});

/**
 * 场景：SC-05 上报之后、交回执之前补进坏引用块，回执被拦下，运行不记 reported、不触发合回。
 * 输入：【Git 世界】1 条条目 report 成功（并发模式延迟合回）；在工作区 test-cases.md 写入坏引用块；
 * 【命令】run receipt --result reported。
 * 预期：回执退出非 0 并点名引用块；运行账本 phase 不是 reported；没有 auto-commit.json 留痕。
 * 现状缺陷：回执照常通过（autoCommit.status 为 deferred），坏块随收口带进合回——正是事故的发生路径。
 * 单号：BUG-20261226-004（EXPECT-04）。
 */
test('SC-05 回执前补进坏引用块时回执被拦下', async function testBadCodeRefBlockBlocksReceipt(t) {
  const world = f_world(t, { litenvi: true, npm: { testStatus: 0, testStdout: f_PASS_TAP } });
  const next = await world.agent.run(['loop', 'next', '--by', 'w1', '--json']);
  const claim = JSON.parse(next.out.trim());
  assert.ok(claim.itemId, '装配：应领到条目');
  assert.equal((await world.agent.run(['claim', claim.itemId, '--by', 'w1', '--run', claim.runId])).code, 0, '装配：认领应成功');
  const worktree = (await world.agent.json(['show', claim.itemId])).worktree;
  fs.mkdirSync(path.join(worktree.path, 'src'), { recursive: true });
  fs.writeFileSync(path.join(worktree.path, 'src', 'feat.js'), 'export const feat = 1;\n');
  const report = await world.agent.run(['report', claim.itemId, '--framework', 'node --test', '--summary', '样例上报', '--by', 'w1', '--run', claim.runId]);
  assert.equal(report.code, 0, `装配：上报应成功：${f_tail(report.err || report.out)}`);
  // 输入：上报后、交回执前写入坏引用块
  fs.writeFileSync(path.join(worktree.path, 'agent-team-board/data/requirements', claim.itemId, 'test-cases.md'), f_BAD_CODE_REF_DOC);
  const receipt = await world.agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  const text = `${receipt.out}\n${receipt.err}`;
  // 预期 1：回执被拦下并点名引用块
  assert.notEqual(receipt.code, 0, `回执前补进坏引用块时回执应被拦下（实际输出：${f_tail(text)}）`);
  assert.match(text, /引用块 1/, `提示应点名第几个引用块（实际：${f_tail(text)}）`);
  // 预期 2：运行不记 reported，也没有「延迟合回」留痕（工作区条目的合回留痕写在 run.json 的 autoCommit 字段；
  // auto-commit.json 只在无工作区的快照归因路径才写，这里一并核对它没有出现）
  const run = f_readJsonSafe(`${world.f_BOARD}/runtime/dispatch/runs/${claim.runId}/run.json`);
  assert.ok(run && run.phase !== 'reported', `被拦下时运行不应记为 reported（实际 phase：${run ? run.phase : '无 run.json'}）`);
  assert.ok(!(run && run.autoCommit && run.autoCommit.status === 'deferred'),
    `被拦下时运行账本不应记延迟合回（实际 autoCommit.status：${run && run.autoCommit ? run.autoCommit.status : '无 autoCommit 字段'}）`);
  assert.equal(fs.existsSync(`${world.f_BOARD}/runtime/dispatch/runs/${claim.runId}/auto-commit.json`), false, '被拦下时不应产生合回留痕');
});

/**
 * 场景：SC-06 分析回执时，用例文档里的坏引用块（哪怕是领取时就已写在那里的）被拦下并提示修正。
 * 输入：【Git 世界】1 条已接受的 Bug 条目，test-cases.md 里有一个键未加引号的坏引用块；refine next 领取后
 * 只修订 README；【命令】refine done。
 * 预期：refine done 退出非 0，提示点名「引用块 1」并给出含 "path" 的正确写法；分析运行不记完成。
 * 现状缺陷：领取时已有的坏块被「只解析不核验」的口径整块跳过，refine done 记成功并自动提交。
 * 单号：BUG-20261226-004（EXPECT-04）。
 */
test('SC-06 分析回执时坏引用块被拦下', async function testBadCodeRefBlockBlocksRefineDone(t) {
  const world = f_world(t, { litenvi: true, items: 0 });
  f_seedAcceptedBug(world.f_BOARD, 'BUG-20261217-301');
  const next = await world.agent.json(['refine', 'next', '--by', 'r1', '--json']);
  assert.equal(next.itemId, 'BUG-20261217-301', '装配：应领到待分析条目');
  fs.appendFileSync(`${next.itemDir}/README.md`, '\n补充一句说明，构成真实修订。\n');
  // 输入：交分析回执
  const done = await world.agent.run(['refine', 'done', next.runId, '--summary', '补全说明', '--json']);
  const text = `${done.out}\n${done.err}`;
  // 预期 1：回执被拦下并点名引用块、给出正确写法
  assert.notEqual(done.code, 0, `坏引用块时 refine done 应被拦下（实际输出：${f_tail(text)}）`);
  assert.match(text, /引用块 1/, `提示应点名第几个引用块（实际：${f_tail(text)}）`);
  assert.match(text, /"path"/, `提示应给出带双引号键的正确写法（实际：${f_tail(text)}）`);
  // 预期 2：分析运行不记完成
  // 分析运行账本的目录形态是 runtime/refine/runs/<RUN-ID>/run.json（refine-store.mjs 的运行目录）。
  const record = f_readJsonSafe(`${world.f_BOARD}/runtime/refine/runs/${next.runId}/run.json`);
  assert.ok(record && record.result !== 'done', `被拦下时分析运行不应记为完成（实际 result：${record ? record.result : '无运行记录'}）`);
});
