// 完善回执 CLI 的引用、执行与声明门槛；业务真实执行，环境数据仅落 lite 内存卷。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import os from 'litenvi-node/lite-os.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import path from 'node:path';
import { Linter } from 'eslint';
import { createConfig } from '../../../../eslint.config.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-refine-autocommit-')));
const f_SOURCE_ROOT = `${f_ROOT}/scripts`;
fs.mkdirSync(`${f_SOURCE_ROOT}/tests/bin/tasks`, { recursive: true });
fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), `${f_ROOT}/node_modules`, 'dir');
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261008-001';
const f_DOC = `${f_BOARD}/data/requirements/${f_ID}`;
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_FILE = 'scripts/tests/bin/tasks/sample.test.mjs';
const f_SOURCE = `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import child from 'litenvi-node/lite-child_process.mjs';
import fs from 'litenvi-node/lite-fs.mjs';
import { t_install } from 'litenvi-node/lite-cmd-node.mjs';
/** 场景：给核验器提供真实断言失败输入，真实帮助命令成功但样本期望退出码 1。 输入：样本 CLI 的 --help 命令，经 mock agent 命令通道真实执行。 预期：退出码 1，样本期望与实际不符（红灯输入）。 单号：REQ-20261008-001 */
test('新行为', async function testNewBehavior(t) {
  fs.t_mock({ exclude: [${JSON.stringify(f_REPOSITORY)}, ${JSON.stringify(f_SOURCE_ROOT)}] });
  child.t_mock();
  t_install();
  t.after(() => { child.t_unmock(); fs.t_unmock(); });
  const task = child.spawn('node', [fileURLToPath(new URL('../../../atb.mjs', import.meta.url)), '--help']);
  const closed = await child.waitForClose(task);
  assert.equal(closed.code, 1, '红灯输入：帮助命令成功时，期望退出码 1 应产生断言失败');
});
`;
// 私有：仅承接外部 ESLint 命令，实际文件、配置和规则均真实检查。
function f_lintCommand(call) {
  // 外部 Node runner 输出是环境输入，ATB 的解析、归因与 Git 提交仍完整执行。
  if (call.argv.includes('--test')) return { status: 1, stdout: "TAP version 13\nnot ok 1 - 新行为\n  ---\n  code: 'ERR_ASSERTION'\n  ...\n1..1\n", stderr: '' };
  if (!call.argv[0]?.includes('eslint') || call.options.cwd !== f_ROOT) return undefined;
  const files = call.argv.filter(arg => arg.endsWith('.mjs') && !arg.includes('eslint'));
  const results = files.map(file => {
    const filename = path.resolve(f_ROOT, file);
    const messages = new Linter({ cwd: f_ROOT }).verify(fs.readFileSync(filename, 'utf8'), createConfig(), { filename });
    return { filePath: filename, messages, errorCount: messages.filter(m => m.severity === 2).length, warningCount: messages.filter(m => m.severity === 1).length };
  });
  return { status: results.some(r => r.errorCount || r.warningCount) ? 1 : 0, stdout: JSON.stringify(results), stderr: '' };
}
const f_ref = (method = 'testNewBehavior', path = f_FILE) => '```code-ref-js\n' + JSON.stringify({ path, method }) + '\n```';
// 私有：真实事件循环让路——跑一次只读 CLI 查询（atb show），经虚拟子进程完整执行让出事件循环
//（REQ-20261212-004：不再用裸 setImmediate 让路排空）。被测的越权收尾若存在（如持锁期间另一方
// 进入系统提交），会在执行期间落定，随后的观察条件与断言才能如实核对；不按真实时间等待。
async function f_showRoundTrip(agent, itemId) {
  return agent.json(['show', itemId]);
}
// 私有：样例项目的清单——依赖等字段取自仓库清单，命令入口声明样例自己的桩入口 scripts/atb.mjs（样例用例驱动的正是它）。
function f_sampleManifest() {
  return JSON.stringify({ ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), bin: { atb: 'scripts/atb.mjs' } }, null, 2) + '\n';
}

// 私有：模拟启用测试工作区前已经领取的分析。回执仍使用完整配置核验用例。
async function f_reserveLegacyRefine(agent, owner) {
  const file = `${f_ROOT}/package.json`;
  const original = fs.readFileSync(file, 'utf8');
  const manifest = JSON.parse(original);
  if (manifest.dependencies) delete manifest.dependencies['litenvi-node'];
  if (manifest.devDependencies) delete manifest.devDependencies['litenvi-node'];
  fs.writeFileSync(file, JSON.stringify(manifest));
  try {
    return await agent.run(['refine', 'next', '--by', owner, '--json']);
  } finally {
    fs.writeFileSync(file, original);
  }
}

// 私有：装配一次完善运行；提交超时场景使用 lite-timer 推进虚拟时间。
async function f_setup(t, { existing = false, dirty = false, virtualTimeout = false } = {}) {
  const refs = f_ref();
  fs.t_mock({ exclude: [fileURLToPath(new URL('../../../../', import.meta.url)), fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  if (virtualTimeout) liteTimer.t_mock({ now: 0 });
  child.t_mock(virtualTimeout ? { timers: liteTimer } : undefined);
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); if (virtualTimeout) liteTimer.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  mgr.command('node').t_onRun(f_lintCommand);
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(f_DOC, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/tasks`, { recursive: true });
  // 私有装配：ESLint 配置原样来自仓库，不另造规则；清单的依赖声明取自仓库，命令入口声明样例自己的桩入口。
  for (const name of ['package.json', 'eslint.config.mjs']) {
    fs.writeFileSync(`${f_ROOT}/${name}`, name === 'package.json' ? f_sampleManifest() : fs.readFileSync(`${f_REPOSITORY}${name}`, 'utf8'));
  }
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.rmSync(`${f_ROOT}/${f_FILE}`, { force: true });
  if (existing) fs.writeFileSync(`${f_ROOT}/${f_FILE}`, f_SOURCE);
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, status: 'accepted', title: 'CLI 回执核验', createdAt: '2026-10-08T00:00:00Z', history: [] }));
  fs.writeFileSync(`${f_DOC}/README.md`, '# CLI 回执核验\n\n待补充\n');
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'eslint.config.mjs', 'scripts/atb.mjs', 'agent-team-board/data']);
  if (existing) git.i_run(['add', '--', f_FILE]);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  if (dirty) fs.appendFileSync(`${f_ROOT}/${f_FILE}`, '// 领取前其他条目改动\n');
  const agent = i_createMockAgent({ projectRoot: f_ROOT });
  // REQ-20261201-012：loop 世界领取即开新一轮，不再有 refine create。
  const next = await f_reserveLegacyRefine(agent, 'refine-test');
  const run = JSON.parse(next.out);
  if (existing) fs.appendFileSync(`${f_ROOT}/${f_FILE}`, '// 本轮分析补充\n');
  else fs.writeFileSync(`${f_ROOT}/${f_FILE}`, f_SOURCE + '// 本轮分析补充\n');
  fs.writeFileSync(`${f_ROOT}/unrelated.txt`, '另一条目未跟踪内容');
  fs.writeFileSync(`${f_DOC}/README.md`, '# CLI 回执核验\n\n## 背景\n分析执行者提交回执。\n## 痛点\n缺机器检查。\n## 规格\n通过后才完成。\n');
  fs.writeFileSync(`${f_DOC}/test-cases.md`, '# 用例\n\n' + refs + '\n');
  return { agent, run, git };
}
function f_state() { return JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, 'utf8')); }
function f_ledger(runId) { return JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/refine/runs/${runId}/run.json`, 'utf8')); }

/**
 * 场景：SC-01 从完善 CLI 完成分析，系统提交新增测试与文档。
 * 输入：【Git】dev 基线；【文件】领取后新增红灯用例与文档、另一条目 unrelated.txt。
 * 预期：doc/test 提交带单号，HEAD 包含本单产出且不混入无关文件，自动计划。
 * 单号：BUG-20261125-001。
 */
test('SC-01 分析新增用例和文档随系统提交入库', async function testNewAnalysisArtifactsCommitted(t) {
  const { agent, run, git } = await f_setup(t);
  assert.equal(f_state().status, 'accepted', '回执前条目仍为 accepted');
  assert.equal(git.i_isCommitted(f_FILE), false, '新增用例在回执前未入库');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全本单分析', '--json']);
  assert.equal(result.code, 0, `完善应成功：${result.err}`);
  const commits = git.i_log().filter(c => c.subject.includes(f_ID));
  assert.ok(commits.some(c => c.subject.startsWith('test:') && c.paths.includes(f_FILE)), '系统 test 组必须提交新增红灯用例');
  assert.ok(commits.some(c => c.subject.startsWith('doc:') && c.paths.some(p => p.endsWith('/test-cases.md'))), '系统 doc 组必须提交条目用例文档');
  assert.equal(git.i_isCommitted('unrelated.txt'), false, '无关未跟踪文件不得被提交');
  assert.equal(git.i_run(['status', '--porcelain', '--', f_FILE]).stdout.trim(), '', '本单新增测试不得继续滞留工作区');
  assert.equal(f_state().status, 'planned', '提交完成才可自动计划');
});

/**
 * 场景：SC-02 完善修订已跟踪且领取时干净的用例。
 * 输入：【Git】sample.test.mjs 已跟踪；【文件】领取后补充本轮分析注释。
 * 预期：系统提交修订后的完整用例，工作区不残留本单测试。
 * 单号：BUG-20261125-001。
 */
test('SC-02 分析修订既有用例同样入库', async function testExistingAnalysisTestCommitted(t) {
  const { agent, run, git } = await f_setup(t, { existing: true });
  assert.equal(git.i_isCommitted(f_FILE), true, '输入用例应已跟踪');
  assert.notEqual(git.i_run(['status', '--porcelain', '--', f_FILE]).stdout.trim(), '', '回执前应有分析修改');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '修订本单分析']);
  assert.equal(result.code, 0, `修订回执应成功：${result.err}`);
  assert.equal(git.i_run(['status', '--porcelain', '--', f_FILE]).stdout.trim(), '', '回执必须提交本轮既有用例修订');
  assert.ok(git.i_log().some(c => c.subject.startsWith('test:') && c.subject.includes(f_ID) && c.paths.includes(f_FILE)), '既有测试修订应有归属本单的 test 提交');
});

/**
 * 场景：SC-03 领取前已有其他条目改动的用例又被本轮修改。
 * 输入：【Git】已跟踪测试领取前为脏文件；【命令】完善 done。
 * 预期：不能静默完成或自动计划，应提示归属冲突且保留文件。
 * 单号：BUG-20261125-001。
 */
test('SC-03 归属不明的分析测试阻止静默完成', async function testDirtyAnalysisTestBlocked(t) {
  const { agent, run, git } = await f_setup(t, { existing: true, dirty: true });
  assert.equal(f_state().status, 'accepted', '冲突输入初始状态应为 accepted');
  const before = fs.readFileSync(`${f_ROOT}/${f_FILE}`, 'utf8');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '冲突分析回执']);
  assert.notEqual(result.code, 0, '领取前脏文件的混合改动应阻止完善成功');
  assert.match(result.err + result.out, /归属|冲突|人工|暂扣/, '失败反馈应说明归属问题或人工处理');
  assert.equal(f_state().status, 'accepted', '归属冲突不得自动计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '归属冲突不能登记已完成');
  assert.equal(fs.readFileSync(`${f_ROOT}/${f_FILE}`, 'utf8'), before, '归属冲突不得丢失工作区测试');
  assert.equal(git.i_log().filter(c => c.subject.includes(f_ID)).length, 0, '归属冲突不得提交混合产出');
});

/**
 * 场景：SC-04 Git 提交失败后完善不得记成功。
 * 输入：【命令】仅在 Git commit 环境边界注入拒绝；测试核验正常。
 * 预期：报告 Git 失败，保留文件和 accepted 状态，运行不记 done。
 * 单号：BUG-20261125-001。
 */
test('SC-04 分析系统提交失败不得静默完成', async function testAnalysisCommitFailureBlocked(t) {
  const { agent, run } = await f_setup(t);
  t.after(() => mgr.command('git').t_onRun(null));
  mgr.command('git').t_onRun(call => call.argv.includes('commit') ? { status: 1, stdout: '', stderr: 'fixture commit denied' } : undefined);
  assert.equal(f_state().status, 'accepted', '提交失败场景初始应为 accepted');
  const before = fs.readFileSync(`${f_ROOT}/${f_FILE}`, 'utf8');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '提交失败场景']);
  assert.notEqual(result.code, 0, '系统提交失败应阻止完善成功');
  assert.match(result.err + result.out, /提交|commit|Git/, '失败回执应如实显示 Git 提交问题');
  assert.equal(f_state().status, 'accepted', '提交失败不得自动计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '提交失败不得留下完成记录');
  assert.equal(fs.readFileSync(`${f_ROOT}/${f_FILE}`, 'utf8'), before, '提交失败应保留分析产出');
});

/**
 * 场景：SC-05 系统提交失败修复后使用原运行重试。
 * 输入：【命令】首次 Git commit 拒绝，随后撤销故障；【文件】本单原分析产出。
 * 预期：第一次失败，原 RUN-ID 重试成功且测试仅提交一次。
 * 单号：BUG-20261125-001。
 */
test('SC-05 提交失败后原运行可重试且不重复入库', async function testAnalysisCommitRetry(t) {
  const { agent, run, git } = await f_setup(t);
  t.after(() => mgr.command('git').t_onRun(null));
  mgr.command('git').t_onRun(call => call.argv.includes('commit') ? { status: 1, stdout: '', stderr: 'fixture commit denied' } : undefined);
  assert.equal(f_state().status, 'accepted', '重试场景开始时条目尚未计划');
  const failed = await agent.run(['refine', 'done', run.runId, '--summary', '首次提交']);
  assert.notEqual(failed.code, 0, '首次提交故障必须返回失败以便原运行重试');
  mgr.command('git').t_onRun(null);
  const retry = await agent.run(['refine', 'done', run.runId, '--summary', '故障解除后重试']);
  assert.equal(retry.code, 0, `故障解除后原运行应能重试：${retry.err}`);
  assert.equal(git.i_log().filter(c => c.subject.startsWith('test:') && c.paths.includes(f_FILE)).length, 1, '原运行重试只允许一份测试提交');
  assert.equal(f_state().status, 'planned', '重试提交完成后才可计划');
});

/**
 * 场景：SC-06 提交在途时释放运行，迟到命令结果不能将其改回完成。
 * 输入：【命令】Git commit 在闸门等待，refine release 取消运行，再释放闸门。
 * 预期：在途未完成，取消保留 accepted，迟到回包不得记 done 或自动计划。
 * 单号：BUG-20261125-001。
 */
test('SC-06 取消分析提交后迟到回包不得复活完成', async function testCancelledAnalysisCommit(t) {
  const { agent, run } = await f_setup(t);
  let started, release;
  const entered = new Promise(resolve => { started = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  t.after(() => { release(); mgr.command('git').t_onRun(null); });
  mgr.command('git').t_onRun(call => {
    if (!call.argv.includes('commit')) return undefined;
    started(true);
    return gate.then(() => ({ status: 1, stdout: '', stderr: 'cancelled commit' }));
  });
  assert.equal(f_state().status, 'accepted', '在途提交前条目保持 accepted');
  const pending = agent.run(['refine', 'done', run.runId, '--summary', '等待提交']);
  const didStart = await Promise.race([entered, pending.then(() => false)]);
  assert.equal(didStart, true, '完善必须在记完成前实际进入系统提交');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '提交等待期间不得提前记完成');
  const cancelled = await agent.run(['refine', 'release', run.runId, '--reason', '取消分析提交']);
  assert.equal(cancelled.code, 0, `取消在途分析应成功：${cancelled.err}`);
  release();
  await pending;
  assert.notEqual(f_ledger(run.runId).phase, 'done', '迟到提交结果不得复活已释放运行');
  assert.equal(f_state().status, 'accepted', '取消后的迟到回包不得自动计划');
});

// 私有：本单某类提交（doc / test）的清单，按提交主题的单号识别。
function f_commitsOf(git, group) {
  return git.i_log().filter(c => c.subject.startsWith(`${group}:`) && c.subject.includes(f_ID));
}

/**
 * 场景：SC-07 文档组已提交、测试组提交失败后，用原运行重试。
 * 输入：【命令】首次只拒绝 test 组提交；【文件】本单分析产出。
 * 预期：首次失败且 doc 组保留，重试成功；doc、test 各只有一份提交。
 * 单号：BUG-20261125-001。
 */
test('SC-07 分组提交部分成功后原运行重试不重复入库', async function testPartialGroupCommitRetry(t) {
  const { agent, run, git } = await f_setup(t);
  t.after(() => mgr.command('git').t_onRun(null));
  // 私有：只拦截 test 组（提交主题以 test: 开头），doc 组照常进入真实内存 Git。
  mgr.command('git').t_onRun(call => call.argv.includes('commit') && call.argv.some(arg => arg.startsWith('test:'))
    ? { status: 1, stdout: '', stderr: 'fixture commit denied' } : undefined);
  const failed = await agent.run(['refine', 'done', run.runId, '--summary', '首次提交']);
  assert.notEqual(failed.code, 0, 'test 组提交失败必须返回失败以便原运行重试');
  assert.match(failed.err + failed.out, /test 组/, '失败反馈应指明失败的提交组');
  assert.equal(f_commitsOf(git, 'doc').length, 1, '已成功的 doc 组提交必须保留');
  assert.equal(f_commitsOf(git, 'test').length, 0, '失败的 test 组不得留下提交');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '分组部分成功不得记完成');
  mgr.command('git').t_onRun(null);
  const retry = await agent.run(['refine', 'done', run.runId, '--summary', '故障解除后重试']);
  assert.equal(retry.code, 0, `故障解除后原运行应能重试：${retry.err}`);
  assert.equal(f_commitsOf(git, 'doc').length, 1, '重试不得重复提交已入库的 doc 组');
  assert.equal(f_commitsOf(git, 'test').length, 1, '重试后 test 组恰好一份提交');
  assert.equal(git.i_run(['status', '--porcelain', '--', f_FILE]).stdout.trim(), '', '重试后测试文件不得滞留工作区');
  assert.equal(f_state().status, 'planned', '两组都入库后才可自动计划');
});

/**
 * 场景：SC-08 登记用例引用的夹具随测试组入库。
 * 输入：【文件】领取后新增夹具，登记用例相对导入它；另有未被引用的 unrelated.txt。
 * 预期：test 组同时包含登记用例与夹具，未被引用的文件保留在工作区。
 * 单号：BUG-20261125-001。
 */
test('SC-08 登记用例引用的夹具随测试组入库', async function testAnalysisFixtureCommitted(t) {
  const fixture = 'scripts/tests/lib/fixtures/sample-fixture.mjs';
  const { agent, run, git } = await f_setup(t);
  // 私有装配：副作用导入让夹具成为登记用例的装配（ESM 的 import 可位于模块顶层任意位置）。
  fs.mkdirSync(`${f_ROOT}/scripts/tests/lib/fixtures`, { recursive: true });
  fs.writeFileSync(`${f_ROOT}/${fixture}`, 'export const marker = "analysis-fixture";\n');
  fs.appendFileSync(`${f_ROOT}/${f_FILE}`, "import '../../lib/fixtures/sample-fixture.mjs';\n");
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '夹具随用例入库']);
  assert.equal(result.code, 0, `完善应成功：${result.err}`);
  const tests = f_commitsOf(git, 'test');
  assert.equal(tests.length, 1, '登记用例与夹具应同属一份 test 提交');
  assert.deepEqual(tests.flatMap(c => c.paths).sort(), [f_FILE, fixture].sort(), 'test 组应同时包含登记用例与其引用的夹具');
  assert.equal(git.i_run(['status', '--porcelain', '--', fixture]).stdout.trim(), '', '夹具不得滞留工作区');
  assert.equal(git.i_isCommitted('unrelated.txt'), false, '未被引用的领取后新增文件不得入库');
});

/**
 * 场景：SC-09 两条目并行完善，回执几乎同时到达。
 * 输入：【命令】回执一的提交停在闸门（持有提交锁），回执二随后到达；然后放行。
 * 预期：回执二等待锁而不进入提交；放行后两条目各自入库，互不混入。
 * 单号：BUG-20261125-001。
 */
test('SC-09 并行完善回执各自入库且互不混入', async function testParallelRefineCommitsSerialized(t) {
  const { agent, run: runFirst, git } = await f_setup(t);
  // 私有装配：第二个已接受条目经同一批次的实时队列领取，写入自己的登记用例与文档。
  const idSecond = 'REQ-20261008-002';
  const docSecond = `${f_BOARD}/data/requirements/${idSecond}`;
  const fileSecond = 'scripts/tests/bin/tasks/sample-second.test.mjs';
  fs.mkdirSync(docSecond, { recursive: true });
  fs.writeFileSync(`${f_BOARD}/runtime/status/${idSecond}.json`, JSON.stringify({ id: idSecond, status: 'accepted', title: '并行回执核验', createdAt: '2026-10-08T00:00:00Z', history: [] }));
  fs.writeFileSync(`${docSecond}/README.md`, '# 并行回执核验\n\n待补充\n');
  const nextSecond = await f_reserveLegacyRefine(agent, 'refine-second');
  assert.equal(nextSecond.code, 0, `第二条目应可并行领取：${nextSecond.err}`);
  const runSecond = JSON.parse(nextSecond.out);
  assert.notEqual(runSecond.runId, runFirst.runId, '两条目应各有自己的运行');
  fs.writeFileSync(`${f_ROOT}/${fileSecond}`, f_SOURCE + '// 本轮分析补充\n');
  fs.writeFileSync(`${docSecond}/README.md`, '# 并行回执核验\n\n## 背景\n并行分析。\n## 痛点\n缺机器检查。\n## 规格\n通过后才完成。\n');
  fs.writeFileSync(`${docSecond}/test-cases.md`, '# 用例\n\n' + f_ref('testNewBehavior', fileSecond) + '\n');
  let enterFirst, enterSecond, verifiedSecond, release;
  const enteredFirst = new Promise(resolve => { enterFirst = resolve; });
  let commitEnteredSecond = false;
  const secondVerified = new Promise(resolve => { verifiedSecond = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  t.after(() => { release(); mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); });
  // 私有：回执一的提交停在闸门，放行后执行真实 Git；回执二的提交直接执行真实 Git 并留下记录。
  mgr.command('git').t_onRun((call, runBuiltin) => {
    if (!call.argv.includes('commit')) return undefined;
    // 提交主题形如「doc: AI 分析文档 <单号>」：按整项包含单号区分两条目的提交
    if (!call.argv.some(arg => arg.includes(f_ID))) { commitEnteredSecond = true; return undefined; }
    enterFirst(true);
    return gate.then(() => runBuiltin());
  });
  // 私有：回执二最后一次核验命令（红灯检查）到达时给出信号，用于判断它已走到提交锁前。
  mgr.command('node').t_onRun(call => {
    if (call.argv.includes('--test') && call.argv.some(arg => arg.includes(fileSecond))) verifiedSecond(true);
    return f_lintCommand(call);
  });
  const pendingFirst = agent.run(['refine', 'done', runFirst.runId, '--summary', '并行回执一']);
  const didStart = await Promise.race([enteredFirst, pendingFirst.then(() => false)]);
  assert.equal(didStart, true, '回执一必须实际进入系统提交（否则无从验证串行）');
  const pendingSecond = agent.run(['refine', 'done', runSecond.runId, '--summary', '并行回执二']);
  await secondVerified;
  // REQ-20261212-004：固定让路排空改等可观察条件——每轮尝试先经只读 CLI 往返让出事件循环给回执二
  // 推进机会，再观察「未进入系统提交」这一不可发生的变化；串行守卫若回归，回执二的提交会在这里
  // 落定并被观察到。
  await expect.poll(async () => {
    const shown = await f_showRoundTrip(agent, idSecond);
    return commitEnteredSecond === false && shown.id === idSecond;
  }, { timeout: 15_000, message: '回执一持有提交锁期间，回执二不得进入系统提交' }).toBe(true);
  assert.equal(commitEnteredSecond, false, '回执一持有提交锁期间，回执二不得进入系统提交');
  release();
  const [first, second] = await Promise.all([pendingFirst, pendingSecond]);
  assert.equal(first.code, 0, `回执一应成功：${first.err}`);
  assert.equal(second.code, 0, `回执二应成功：${second.err}`);
  const pathsOf = id => git.i_log().filter(c => c.subject.includes(id)).flatMap(c => c.paths);
  assert.deepEqual(pathsOf(f_ID).filter(p => p.includes(idSecond) || p === fileSecond), [], '回执一不得提交条目二的产出');
  assert.deepEqual(pathsOf(idSecond).filter(p => p.includes(f_ID) || p === f_FILE), [], '回执二不得提交条目一的产出');
  assert.ok(pathsOf(f_ID).includes(f_FILE) && pathsOf(idSecond).includes(fileSecond), '两条目的登记用例应各自入库');
  assert.equal(git.i_isCommitted('unrelated.txt'), false, '无关未跟踪文件不得被任何回执提交');
});

/**
 * 场景：SC-10 系统提交一直不返回。
 * 输入：【命令】Git commit 永不返回；【时钟】lite-timer 推进至 60 秒超时边界。
 * 预期：超时终止提交并返回失败，条目 accepted、运行不记 done。
 * 单号：BUG-20261125-001。
 */
test('SC-10 系统提交超时不得记完成', { timeout: 5000 }, async function testAnalysisCommitTimeout(t) {
  const { agent, run } = await f_setup(t, { virtualTimeout: true });
  t.after(() => mgr.command('git').t_onRun(null));
  let started;
  const entered = new Promise(resolve => { started = resolve; });
  mgr.command('git').t_onRun(call => {
    if (!call.argv.includes('commit')) return undefined;
    started(true);
    return new Promise(() => {}); // 提交一直不返回，只能靠超时终止
  });
  let settled = false;
  const pending = agent.run(['refine', 'done', run.runId, '--summary', '等待提交']).finally(() => { settled = true; });
  const didStart = await Promise.race([entered, pending.then(() => false)]);
  assert.equal(didStart, true, '完善必须在记完成前实际进入系统提交');
  await liteTimer.t_advanceMs(59_999);
  assert.equal(settled, false, '未到 60 秒时提交回执应继续等待');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '超时前等待提交期间不得提前记完成');
  assert.equal(f_state().status, 'accepted', '超时前等待提交期间不得自动计划');
  await liteTimer.t_advanceMs(1);
  const result = await pending;
  assert.notEqual(result.code, 0, '提交超时必须返回失败');
  assert.match(result.err + result.out, /信号|终止/, '失败回执应说明提交被终止');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '提交超时不得记完成');
  assert.equal(f_state().status, 'accepted', '提交超时不得自动计划');
});

/**
 * 场景：SC-11 条目只有 AI 分析阶段的系统提交，新机器从 git 历史重建看板。
 * 输入：【Git】仅有「doc: AI 分析文档」「test: AI 分析用例」提交；【命令】清空 runtime 状态后 atb rebuild。
 * 预期：SC-11 仅有分析提交的条目重建后不得被判为已完成（下列各项逐条成立）。
 * 预期（护栏）：条目重建为 submitted，不得被判为已完成。
 * 单号：BUG-20261125-001。
 */
test('SC-11 仅有分析提交的条目重建后不得被判为已完成', async function testRebuildIgnoresAnalysisCommits(t) {
  const { agent, run, git } = await f_setup(t);
  const analysed = await agent.run(['refine', 'done', run.runId, '--summary', '分析提交后重建']);
  assert.equal(analysed.code, 0, `完善应成功：${analysed.err}`);
  assert.ok(f_commitsOf(git, 'doc').length === 1 && f_commitsOf(git, 'test').length === 1, '前置：条目应只有分析阶段的系统提交');
  // 私有装配：模拟新机器——清空 runtime 条目状态后从 git 历史重建。
  fs.rmSync(`${f_BOARD}/runtime/status/${f_ID}.json`);
  const rebuilt = await agent.run(['rebuild']);
  assert.equal(rebuilt.code, 0, `重建应成功：${rebuilt.err}`);
  assert.equal(f_state().status, 'submitted', '分析提交只证明分析产出已交接，不得把条目判成已完成');
});

/**
 * 场景：SC-12 分析产出已入库后，条目进入开发并上报收口。
 * 输入：【命令】refine done 后 claim、report，开发不动验收用例。
 * 预期：开发收口不重复提交已入库的分析用例。
 * 单号：BUG-20261125-001。
 */
test('SC-12 分析产出入库后开发收口不重复提交', async function testDevCloseoutDoesNotRecommitAnalysis(t) {
  const { agent, run, git } = await f_setup(t);
  const analysed = await agent.run(['refine', 'done', run.runId, '--summary', '分析产出入库']);
  assert.equal(analysed.code, 0, `完善应成功：${analysed.err}`);
  const commitsWithTest = () => git.i_log().filter(c => c.paths.includes(f_FILE)).length;
  assert.equal(commitsWithTest(), 1, '前置：分析用例已随分析提交入库');
  const claimed = await agent.run(['claim', f_ID, '--by', 'dev-test']);
  assert.equal(claimed.code, 0, `认领应成功：${claimed.err}`);
  const reported = await agent.run(['report', f_ID, '--summary', '开发收口，未改动验收用例']);
  assert.equal(reported.code, 0, `上报应成功：${reported.err}`);
  assert.equal(commitsWithTest(), 1, '开发收口不得重复提交已入库的分析用例');
});
