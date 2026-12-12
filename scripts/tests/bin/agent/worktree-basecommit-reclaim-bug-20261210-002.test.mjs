// BUG-20261210-002：条目退回停放后重新认领沿用过期的起点提交（baseCommit 只在创建工作区时写入，
// 复用与重建路径都不更新），用例保护的「随目标分支删除」判定拿它当证据，晚于首认诞生、又随 dev
// 同步进过工作区的用例文件在 dev 上被别的条目删除后无法满足「起点提交里有此文件」，删除被误判为
// 本单改动，上报被拦。命令经真实 atb 入口，工作区、测试源文件和 Git 走 lite 环境；「别的条目改
// dev」用真实 Git 命令在内存仓库的 dev 上提交（含 git rm 删除）；上报后的合回验证沿用项目既有装配
// （t_defineUserCommand 遮蔽 node 同步面，见 receipt-dev-deleted-bug-20261129-002 与 requeue-baseline-bug-20261128-007）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { i_createHumanTerminal, i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_gitFace, i_seedGitRepository } from '../../lib/atb-git-proxy.mjs';
import { i_seedLedgerItem } from '../../lib/dispatch-world.mjs';

const f_ROOT = '/mock/worktree-basecommit';
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261120-003';
const f_ITEM = `agent-team-board/data/requirements/${f_ID}`;
const f_TEST = 'scripts/tests/bin/agent/stock.test.mjs';
const f_LATE = 'scripts/tests/bin/agent/late.test.mjs';
const f_SOURCE = 'src/stock.mjs';
const f_STATUS = `${f_BOARD}/runtime/status/${f_ID}.json`;
const f_BASELINE = `${f_BOARD}/runtime/dispatch/baseline/items/${f_ID}.json`;
const f_IMPORTS = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n";
const f_STOCK = f_IMPORTS + "test('核对库存', function testStock() { assert.equal(stock, 3); });\nconst stock = 3;\n";
// 迟生文件：第一次认领之后才由别的条目合入 dev，随后又被别的条目从 dev 删除
const f_LATE_TEXT = f_IMPORTS + "test('核对迟到退货', function testLateReturns() { assert.equal(2 + 1, 3); });\n";

const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));

// 私有：登记引用块（与既有条目用例文档一致的登记格式），确保其他登记检查不会干扰本次断言。
function f_ref(file, method) {
  return '```code-ref-js\n' + JSON.stringify({ path: file, method }) + '\n```\n';
}

// 私有：用户级 node 命令替身——--test 形态按 --test-name-pattern 提取目标文件内的具名用例并回 TAP ok 行
//（不执行断言），其余同步面保持系统 node 原行为；异步面整体转发系统 node。
function f_installSyncNodeStub() {
  mgr.t_defineUserCommand('node', {
    i_run(argv, ctx, proc) {
      const nested = child.spawn('/mock-cmd/usr/local/bin/node', argv, {
        cwd: ctx.cwd(),
        env: { ...(ctx.options?.env ?? ctx.env) },
      });
      if (proc.stdin && nested.stdin) proc.stdin.pipe(nested.stdin);
      nested.stdout?.on('data', (chunk) => { proc.stdout.write(chunk); });
      nested.stderr?.on('data', (chunk) => { proc.stderr.write(chunk); });
      nested.once('error', (error) => { proc.stderr.write(`${error.message}\n`); });
      proc.once('exit', () => { nested.kill(); });
      ctx.onDispose?.(() => { nested.kill('SIGKILL'); });
      ctx.onSignal?.((signal) => { nested.kill(signal); return true; });
      nested.once('close', (code, signal) => {
        if (proc.stdin && nested.stdin) proc.stdin.unpipe(nested.stdin);
        proc.emit('exit', code ?? (signal ? null : 1), signal);
        proc.emit('close', code ?? (signal ? null : 1), signal);
      });
    },
    i_runSync(argv) {
      if (argv.includes('--test')) {
        let pattern = null;
        const files = [];
        for (let i = 0; i < argv.length; i++) {
          if (argv[i] === '--test-name-pattern') pattern = argv[++i] ?? null;
          else if (argv[i].startsWith('--test-name-pattern=')) pattern = argv[i].slice('--test-name-pattern='.length);
          else if (argv[i] !== '--' && !argv[i].startsWith('-')) files.push(argv[i]);
        }
        if (!files.length) return { status: 1, stdout: '', stderr: 'lite node 替身：--test 需要显式指定测试文件\n' };
        const titles = [];
        for (const file of files) {
          let source;
          try { source = fs.readFileSync(file, 'utf8'); } catch {
            return { status: 1, stdout: '', stderr: `Cannot find module '${file}'\n` };
          }
          for (const m of source.matchAll(/\b(?:test|it)(?:\.(?:skip|todo|only|concurrent))?\(\s*(['"])(.*?)\1/g)) titles.push(m[2]);
        }
        let regex = null;
        if (pattern) {
          try { regex = new RegExp(pattern); } catch {
            return { status: 1, stdout: '', stderr: `lite node 替身：--test-name-pattern 无效：${pattern}\n` };
          }
        }
        const rows = titles
          .filter((title) => !regex || regex.test(title))
          .map((title, index) => `ok ${index + 1} - ${title}`);
        return { status: 0, stdout: rows.length ? `TAP version 13\n${rows.join('\n')}\n` : '', stderr: '' };
      }
      if (argv.includes('-v') || argv.includes('--version')) return { status: 0, stdout: `${process.version}\n`, stderr: '' };
      return { status: 1, stdout: '', stderr: 'lite-cmd-node：node 入口的同步执行未实现（import 是异步的），请改用 spawn\n' };
    },
  });
}

// 私有：创建 Git 看板与认领时已有的库存测试；样本用例只作为上报检查的输入。
// 私有：把样例项目的开发并发度固定为 1（REQ-20261212-001 起缺省为 3：并发模式下上报不再当场合回、
// 在途也不再互斥）。本文件验证的是并发度 = 1 的现行收口流程，显式固定后不受缺省值影响。
function f_pinDevConcurrency() {
  fs.mkdirSync(`${f_BOARD}/runtime/dispatch`, { recursive: true });
  fs.writeFileSync(`${f_BOARD}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency: 1 } }));
}

function f_world(t) {
  fs.t_mock({ exclude: [f_REPO, f_LITENVI] });
  child.t_mock();
  t_installOs();
  t_installGit();
  f_installSyncNodeStub();
  t.after(() => { child.t_unmock(); fs.t_unmock(); });
  i_seedLedgerItem(f_ROOT, { id: f_ID, title: '库存验收' });
  f_pinDevConcurrency();
  fs.mkdirSync(`${f_BOARD}/runtime/tasks`, { recursive: true });
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ name: 'test-worktree-basecommit', type: 'module', bin: { atb: 'scripts/atb.mjs' } }));
  fs.writeFileSync(`${f_ROOT}/${f_ITEM}/README.md`, `# ${f_ID} 库存验收\n\n## 问题现象\n\n上报对照基准混入过期起点时上报被误拦。\n\n## 复现步骤\n\n认领后按场景操作再上报。\n\n## 预期行为\n\n随目标分支删除的用例文件不拦下上报。\n`);
  fs.writeFileSync(`${f_ROOT}/${f_ITEM}/test-cases.md`, f_ref(f_TEST, 'testStock'));
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/agent`, { recursive: true });
  fs.writeFileSync(`${f_ROOT}/${f_TEST}`, f_STOCK);
  const baseline = i_seedGitRepository(f_ROOT);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git: i_gitFace(f_ROOT, baseline) };
}

// 私有：模拟「别的条目在 dev 上提交改动」——在项目根（检出 dev）写入文件并用真实 Git 命令提交。
function f_commitOnDev(git, file, text, subject) {
  fs.mkdirSync(`${f_ROOT}/${file.split('/').slice(0, -1).join('/')}`, { recursive: true });
  fs.writeFileSync(`${f_ROOT}/${file}`, text);
  const added = git.i_run(['add', '--', file]);
  assert.equal(added.status, 0, `夹具暂存失败：${added.stderr}`);
  const committed = git.i_run(['commit', '-m', subject]);
  assert.equal(committed.status, 0, `夹具提交失败：${committed.stderr}`);
  return git.i_run(['rev-parse', 'HEAD']).stdout.trim();
}

// 私有：模拟「别的条目从 dev 删除测试文件」——真实 git rm 后提交。
function f_deleteOnDev(git, file) {
  const removed = git.i_run(['rm', '-q', '--', file]);
  assert.equal(removed.status, 0, `夹具删除失败：${removed.stderr}`);
  const committed = git.i_run(['commit', '-m', 'test: 别的条目删除用例文件 REQ-20261126-001']);
  assert.equal(committed.status, 0, `夹具提交失败：${committed.stderr}`);
  return git.i_run(['rev-parse', 'HEAD']).stdout.trim();
}

// 私有：读取公开详情返回的工作区记录（path、baseCommit、state）。
async function f_worktreeOf(agent) {
  return (await agent.json(['show', f_ID])).worktree;
}

// 私有：dev 当前版本里的文件原文。
function f_devText(git, file) {
  return git.i_run(['show', `dev:${file}`]).stdout;
}

/**
 * 场景：EXPECT-01 重新认领复用工作区时，起点提交更新为当次认领的目标分支最新提交。
 * 输入：【命令】首次认领、人工退回已计划；【Git】别的条目在 dev 前进一笔；【命令】重新认领。
 * 预期：起点提交等于当次认领时 dev 的提交号，不再沿用首次认领的旧值；工作区复用、状态在途。
 * 单号：BUG-20261210-002。
 */
test('SC-01 重新认领复用工作区时起点提交更新为当次 dev 最新提交', async function testReclaimUpdatesBaseCommit(t) {
  const { agent, git } = f_world(t);
  // 输入：首次认领（起点 = 当时 dev 最新提交）→ 人工退回已计划 → dev 前进一笔 → 重新认领。
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const firstTip = git.i_run(['rev-parse', 'dev']).stdout.trim();
  const first = await f_worktreeOf(agent);
  assert.equal(first.baseCommit, firstTip, '首次认领的起点应是当时 dev 最新提交（输入前置）');
  await i_createHumanTerminal({ projectRoot: f_ROOT }).call(['status', f_ID, 'planned']);
  const advanced = f_commitOnDev(git, 'src/other.js', 'export const other = 1;\n', 'chore: 别的条目的改动');
  assert.notEqual(advanced, firstTip, 'dev 应已前进一笔（输入前置）');
  await agent.call(['claim', f_ID, '--by', 'w2']);
  const again = await f_worktreeOf(agent);

  // 预期 1：重新认领复用原工作区、状态回在途、条目回到开发中（复用行为不变）。
  assert.equal(again.path, first.path, '重新认领应复用原工作区目录');
  assert.equal(again.state, 'active', '重新认领后工作区应回到在途');
  assert.equal(JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).status, 'in-progress', '重新认领后条目应回到开发中');

  // 预期 2：起点提交更新为当次认领时 dev 的最新提交，不再沿用首次认领的旧值（修复前沿用旧值，预期红灯）。
  assert.equal(again.baseCommit, advanced, `重新认领应把起点提交更新为当次认领的 dev 最新提交（修复前仍是首次认领旧值 ${firstTip.slice(0, 7)}）`);
});

/**
 * 场景：EXPECT-02 起点更新后，随目标分支同步带入的用例删除不再误判为本单删除，回执放行。
 * 输入：【命令】认领、交回分析并完成一轮分析、loop 领取重新认领、带运行上报；【Git】别的条目在 dev 新增迟生用例文件、之后又在 dev 删除它；【命令】本单只新增业务实现，交 reported 回执。
 * 预期：回执成功并说明该文件已在目标分支删除，运行记 reported，dev 合入业务实现并保持迟生文件删除状态。
 * 单号：BUG-20261210-002。
 */
test('SC-02 重新认领后随 dev 删除的迟生用例文件不拦下回执', async function testReceiptPassesForTargetBranchDeletion(t) {
  const { agent, git } = f_world(t);
  // 输入：首次认领（迟生文件还不存在）→ 别的条目在 dev 新增迟生用例文件 → 交回分析并完成一轮分析
  // （重新认领按当前工作区重新留存）→ loop 领取重新认领（迟生文件随同步进入工作区并被留存）。
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = (await f_worktreeOf(agent)).path;
  f_commitOnDev(git, f_LATE, f_LATE_TEXT, 'test: 别的条目新增迟生用例文件 REQ-20261126-001');
  await agent.call(['return-analysis', f_ID, '--reason', '口径需重新核对', '--by', 'worker']);
  const refine = await agent.json(['refine', 'next', '--by', 'analyst']);
  fs.appendFileSync(`${refine.itemDir}/test-cases.md`, '\n重新核对后口径不变，仅补充说明。\n');
  await agent.call(['refine', 'done', refine.runId, '--summary', '补充核对说明']);
  const run = await agent.json(['loop', 'next', '--by', 'worker2']);
  assert.equal(run.itemId, f_ID, 'loop 应领到本条目（输入前置）');
  await agent.call(['claim', f_ID, '--by', 'worker2']);
  assert.equal(fs.readFileSync(`${worktree}/${f_LATE}`, 'utf8'), f_LATE_TEXT, '重新认领应把 dev 上的迟生文件同步进工作区（输入前置）');
  const baseline = JSON.parse(fs.readFileSync(f_BASELINE, 'utf8'));
  assert.match(String(baseline.files?.[f_LATE]?.object || ''), /^[0-9a-f]{40}$/, '迟生文件应被留存进对照基线（输入前置）');
  // 输入：别的条目在 dev 删除迟生文件；本单只新增业务实现，带运行上报（上报的用例保护先于同步执行，
  // 此时迟生文件还在工作区、照常通过），再交 reported 回执——回执的用例保护在自动提交前执行，
  // 此时迟生文件已随上报同步从工作区消失，靠「起点提交里有此文件」判定删除来自目标分支。
  f_deleteOnDev(git, f_LATE);
  fs.mkdirSync(`${worktree}/src`, { recursive: true });
  fs.writeFileSync(`${worktree}/${f_SOURCE}`, 'export const stock = 3;\n');
  const reported = await agent.run(['report', f_ID, '--summary', '核对库存后上报', '--by', 'worker2', '--run', run.runId]);
  assert.equal(reported.code, 0, `带运行上报应成功：${reported.out}${reported.err}`);
  assert.equal(fs.existsSync(`${worktree}/${f_LATE}`), false, '上报同步后工作区不应再有迟生文件（输入前置）');
  const receipt = await agent.run(['run', 'receipt', run.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  const feedback = receipt.out + receipt.err;

  // 预期 1：随目标分支删除的迟生文件不得拦下回执，反馈不得把它列为本单删除的用例（修复前因起点过期被误拦，预期红灯）。
  assert.equal(receipt.code, 0, `随 dev 同步带入的用例删除不应拦下回执：${feedback}`);
  assert.doesNotMatch(feedback, /用例保护检查未通过|已确认用例检查未通过/, '回执反馈不应出现用例保护拦截');
  assert.equal(feedback.includes('核对迟到退货'), false, `迟生文件的用例不得被列为本单删除：${feedback}`);

  // 预期 2：运行记 reported，本单改动正常合回，dev 合入业务实现并保持迟生文件的删除状态，条目标记待测试。
  const runDir = `${f_BOARD}/runtime/dispatch/runs/${run.runId}`;
  assert.equal(JSON.parse(fs.readFileSync(`${runDir}/run.json`, 'utf8')).phase, 'reported', '回执通过后运行应记 reported');
  assert.equal(f_devText(git, f_SOURCE), 'export const stock = 3;\n', '本单业务实现应合入 dev');
  assert.notEqual(git.i_run(['show', `dev:${f_LATE}`]).status, 0, 'dev 应保持迟生文件的删除状态，不得被复活');
  assert.equal(typeof JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).agentCompletedAt, 'string', '上报成功后应标记待测试');
});

/**
 * 场景：EXPECT-03 工作区目录失效重建时，重建的工作区同样以当次目标分支最新提交为起点。
 * 输入：【命令】首次认领、人工退回已计划；【Git】dev 前进一笔、移除工作区目录与登记；【命令】重新认领。
 * 预期：重建的工作区 HEAD 与起点提交都是当次 dev 最新提交，不再沿用旧记录值。
 * 单号：BUG-20261210-002。
 */
test('SC-03 工作区目录重建时起点提交更新为当次 dev 最新提交', async function testRebuildUpdatesBaseCommit(t) {
  const { agent, git } = f_world(t);
  // 输入：首次认领 → 人工退回已计划 → dev 前进一笔 → 移除工作区目录与 Git 登记（记录与工作分支保留）。
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const firstTip = git.i_run(['rev-parse', 'dev']).stdout.trim();
  const first = await f_worktreeOf(agent);
  await i_createHumanTerminal({ projectRoot: f_ROOT }).call(['status', f_ID, 'planned']);
  const advanced = f_commitOnDev(git, 'src/other.js', 'export const other = 1;\n', 'chore: 别的条目的改动');
  const removed = git.i_run(['worktree', 'remove', first.path]);
  assert.equal(removed.status, 0, `夹具移除工作区应成功：${removed.stderr}`);
  assert.equal(fs.existsSync(first.path), false, '工作区目录应已移除（输入前置）');
  // 输入：重新认领——目录缺失走重建路径（按 dev 最新提交重建并硬重置工作分支）。
  await agent.call(['claim', f_ID, '--by', 'w2']);
  const again = await f_worktreeOf(agent);
  assert.equal(again.path, first.path, '重新认领应在原路径重建工作区');
  assert.equal(again.state, 'active', '重建后的工作区应在途');
  const head = git.i_run(['-C', again.path, 'rev-parse', 'HEAD']).stdout.trim();
  assert.equal(head, advanced, '重建的工作区 HEAD 应是 dev 最新提交（输入前置）');

  // 预期：重建后的起点提交也是当次认领时 dev 的最新提交，不再沿用旧记录值（修复前沿用旧值，预期红灯）。
  assert.equal(again.baseCommit, advanced, `重建工作区应把起点提交更新为当次认领的 dev 最新提交（修复前仍是首次认领旧值 ${firstTip.slice(0, 7)}）`);
});
