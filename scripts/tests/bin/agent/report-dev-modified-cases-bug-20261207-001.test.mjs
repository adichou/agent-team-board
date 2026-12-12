// BUG-20261207-001：条目开发期间 dev 上别的条目修改了已有测试文件，这笔改动经同步进入本单
// 工作区后，「已确认用例保护」把「认领基线对工作区」的差异全部算成本单修改，上报/回执被拦，
// 且提示的两条出路都不适用（恢复基线等于把 dev 的修复退回去）。本单用例覆盖：只来自同步的
// 改动不拦（手动合并与上报自动同步两条路径）、同步与本单改动并存时只拦本单改动、目标分支
// 内容读不到时照旧拦下并写明原因，以及本单自己删除既有用例仍拦的护栏。
// 命令经真实 atb 入口，工作区、测试源文件和 Git 走 lite 环境；「别的条目在 dev 修改用例」
// 用真实 Git 命令在内存仓库的 dev 上提交，「工作区同步 dev」用真实 git merge 在条目工作区里
// 完成，「目标分支被改名」用真实 git branch -m 完成。合回验证沿用项目既有装配
//（t_defineUserCommand 遮蔽 node 同步面，见 baseline-presync-bug-20261201-006）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_gitFace, i_seedGitRepository } from '../../lib/atb-git-proxy.mjs';
import { i_seedLedgerItem } from '../../lib/dispatch-world.mjs';

const f_ROOT = '/mock/report-dev-modified';
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'BUG-20261207-001';
const f_ITEM = `agent-team-board/data/bugs/${f_ID}`;
const f_TEST = 'scripts/tests/bin/agent/stock.test.mjs';
const f_RETURNS = 'scripts/tests/bin/agent/returns.test.mjs';
const f_STATUS = `${f_BOARD}/runtime/status/${f_ID}.json`;
const f_SOURCE = 'src/stock.mjs';
const f_IMPORTS = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n";
const f_STOCK = f_IMPORTS + "test('核对库存', function testStock() { assert.equal(stock, 3); });\nconst stock = 3;\n";
const f_RETURNS_TEXT = f_IMPORTS + "test('核对退货', function testReturns() { assert.equal(2 + 1, 3); });\n";
// dev 上别的条目合入后的退货版本；本单在开发轮次里自己改的库存版本
const f_RETURNS_DEV = f_IMPORTS + "test('核对退货', function testReturns() { assert.equal(2 + 2, 4); });\n";
const f_STOCK_OWN = f_IMPORTS + "test('核对库存', function testStock() { assert.equal(stock, 5); });\nconst stock = 5;\n";
const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));

// 私有：登记样本用例，确保其他登记检查不会干扰本次断言。
function f_ref(file, method) {
  return '```code-ref-js\n' + JSON.stringify({ path: file, method }) + '\n```\n';
}

// 私有：用户级 node 命令替身——上报成功后的合回验证以 spawnSync('node', ['--test', …]) 同步运行
// 已登记用例，按项目既有装配遮蔽 node 同步面：--test 形态按 --test-name-pattern 提取目标文件内
// 的具名用例并回 TAP ok 行（不执行断言），其余同步面保持系统 node 原行为；异步面整体转发系统 node。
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

// 私有：创建 Git 看板和两份认领时已有的样本测试。退货用例只作为对照输入（不登记）。
// 私有：把样例项目的开发并发度固定为 1（REQ-20261212-001 起缺省为 3：并发模式下上报不再当场合回、
// 在途也不再互斥）。本文件验证的是并发度 = 1 的现行收口流程，显式固定后不受缺省值影响。
function f_pinDevConcurrency() {
  fs.mkdirSync(`${f_BOARD}/runtime/dispatch`, { recursive: true });
  fs.writeFileSync(`${f_BOARD}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency: 1 } }));
}

function f_world(t, refs) {
  fs.t_mock({ exclude: [f_REPO, f_LITENVI] });
  child.t_mock();
  t_installOs();
  t_installGit();
  f_installSyncNodeStub();
  t.after(() => { child.t_unmock(); fs.t_unmock(); });
  f_pinDevConcurrency();
  i_seedLedgerItem(f_ROOT, { id: f_ID, type: 'bug', title: '同步 dev 带入的用例改动被算成本单修改' });
  fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ name: 'test-report-dev-modified', type: 'module', bin: { atb: 'scripts/atb.mjs' } }));
  fs.writeFileSync(`${f_ROOT}/${f_ITEM}/README.md`, `# ${f_ID} 同步 dev 带入的用例改动被算成本单修改\n\n## 问题现象\n\n认领后 dev 上别的条目改了测试文件，同步进工作区后上报被已确认用例保护误拦。\n\n## 复现步骤\n\n认领、dev 改用例、工作区同步 dev、上报或交回执。\n\n## 预期行为\n\n只来自同步的改动不算本单修改，本单真实改动仍被拦，目标分支读不到时拦下并写明原因。\n`);
  fs.writeFileSync(`${f_ROOT}/${f_ITEM}/test-cases.md`, refs.join(''));
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/agent`, { recursive: true });
  fs.writeFileSync(`${f_ROOT}/${f_TEST}`, f_STOCK);
  fs.writeFileSync(`${f_ROOT}/${f_RETURNS}`, f_RETURNS_TEXT);
  const baseline = i_seedGitRepository(f_ROOT);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git: i_gitFace(f_ROOT, baseline) };
}

// 私有：模拟「别的条目收口合入 dev」——在项目根（检出 dev）写入新版本并用真实 Git 命令提交。
function f_changeOnDev(git, file, text) {
  fs.writeFileSync(`${f_ROOT}/${file}`, text);
  const added = git.i_run(['add', '--', file]);
  assert.equal(added.status, 0, `夹具暂存失败：${added.stderr}`);
  const committed = git.i_run(['commit', '-m', 'test: 别的条目调整退货用例 REQ-20261204-001']);
  assert.equal(committed.status, 0, `夹具提交失败：${committed.stderr}`);
}

// 私有：在条目工作区里把 dev 并进来（工作区同步目标分支）。
function f_mergeDevIntoWorktree(git, worktree) {
  const merged = git.i_run(['-C', worktree, 'merge', 'dev']);
  assert.equal(merged.status, 0, `夹具同步工作区失败：${merged.stderr || merged.stdout}`);
}

// 私有：读取公开详情返回的工作区路径。
async function f_path(agent) {
  return (await agent.json(['show', f_ID])).worktree?.path;
}

// 私有：给开发提交手工报告。
function f_report(agent) {
  return agent.run(['report', f_ID, '--summary', '核对同步带入的用例改动后上报', '--by', 'worker']);
}

// 私有：从命令行创建并领取批次，然后正常认领（没有退回重排）。
async function f_claimBatch(agent) {
  const run = await agent.json(['loop', 'next', '--by', 'worker']);
  await agent.call(['claim', run.itemId, '--by', 'worker']);
  return run;
}

// 私有：dev 当前版本里的文件原文；dev 上已没有该文件时返回 null。
function f_devText(git, file) {
  const shown = git.i_run(['show', `dev:${file}`]);
  return shown.status === 0 ? shown.stdout : null;
}

/**
 * 场景：SC-01 工作区同步 dev 后（手动合并路径），上报不被 dev 带入的用例改动拦下。
 * 输入：【命令】认领；【Git】别的条目在 dev 修改退货用例；【Git】工作区合并 dev；【命令】上报。
 * 预期：上报退出码 0、状态记待测试；反馈不点名退货用例；dev 保持别的条目的版本。
 * 单号：BUG-20261207-001。
 */
test('SC-01 工作区同步 dev 后上报不被 dev 带入的用例改动拦下', async function testReportPassesWhenOnlyDevSyncedChange(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock')]);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  f_changeOnDev(git, f_RETURNS, f_RETURNS_DEV);
  f_mergeDevIntoWorktree(git, worktree);
  assert.equal(fs.readFileSync(`${worktree}/${f_RETURNS}`, 'utf8'), f_RETURNS_DEV, '夹具前置：同步后工作区的退货文件应是 dev 版本');

  // 预期 1：只来自同步的改动不算本单修改，上报成功。
  const reported = await f_report(agent);
  const feedback = reported.out + reported.err;
  assert.equal(reported.code, 0, `同步 dev 带入的用例改动不应拦下上报：${feedback}`);
  assert.doesNotMatch(feedback, /用例保护检查未通过/, `上报反馈不应出现保护拦截：${feedback}`);
  assert.equal(feedback.includes(f_RETURNS) || feedback.includes('核对退货'), false, `dev 带入的退货用例不得列为本单修改：${feedback}`);

  // 预期 2：上报成功后条目记待测试。
  assert.equal(typeof JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).agentCompletedAt, 'string', '上报成功后条目应标记待测试');

  // 预期 3：dev 保持别的条目的版本，本单没有改动的库存文件保持原样。
  assert.equal(f_devText(git, f_RETURNS), f_RETURNS_DEV, 'dev 的退货文件应保持别的条目合入的版本');
  assert.equal(f_devText(git, f_TEST), f_STOCK, 'dev 的库存文件应保持认领时的原样');
});

/**
 * 场景：SC-02 上报自动同步 dev 后（批量路径），回执不被 dev 带入的用例改动拦下。
 * 输入：【命令】批量领取并认领；【Git】别的条目在 dev 修改退货用例；【文件】本单只新增业务实现；【命令】上报 --run、交回执。
 * 预期：上报与回执都退出码 0，运行记 reported；dev 合入业务实现，退货文件保持 dev 版本。
 * 单号：BUG-20261207-001。
 */
test('SC-02 上报同步 dev 后回执不被 dev 带入的用例改动拦下', async function testReceiptPassesWhenReportSyncedDevChange(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock')]);
  const run = await f_claimBatch(agent);
  const worktree = await f_path(agent);
  f_changeOnDev(git, f_RETURNS, f_RETURNS_DEV);
  fs.mkdirSync(`${worktree}/src`);
  fs.writeFileSync(`${worktree}/${f_SOURCE}`, 'export const stock = 3;\n');

  // 输入前置：上报时检查先于同步执行，应通过；上报把 dev 同步进工作区。
  const reported = await agent.run(['report', f_ID, '--summary', '核对后上报', '--by', 'worker', '--run', run.runId]);
  assert.equal(reported.code, 0, `未改测试文件的上报应成功：${reported.out}${reported.err}`);
  assert.equal(fs.readFileSync(`${worktree}/${f_RETURNS}`, 'utf8'), f_RETURNS_DEV, '上报同步 dev 后工作区的退货文件应是 dev 版本（输入前置）');

  // 预期 1：回执成功，不把同步带入的退货用例列为本单修改。
  const receipt = await agent.run(['run', 'receipt', run.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  const feedback = receipt.out + receipt.err;
  assert.equal(receipt.code, 0, `同步 dev 带入的用例改动不应拦下回执：${feedback}`);
  assert.doesNotMatch(feedback, /用例保护检查未通过|已确认用例检查未通过/, `回执反馈不应出现保护拦截：${feedback}`);
  assert.equal(feedback.includes(f_RETURNS) || feedback.includes('核对退货'), false, `dev 带入的退货用例不得列为本单修改：${feedback}`);

  // 预期 2：运行记 reported，回执账本落盘。
  const runDir = `${f_BOARD}/runtime/dispatch/runs/${run.runId}`;
  assert.equal(JSON.parse(fs.readFileSync(`${runDir}/run.json`, 'utf8')).phase, 'reported', '回执通过后运行应记 reported');
  assert.equal(JSON.parse(fs.readFileSync(`${runDir}/receipt.json`, 'utf8')).result, 'reported', '应写入 reported 回执');

  // 预期 3：本单改动随收口合入 dev，退货文件保持别的条目的版本，库存文件保持原样。
  assert.equal(f_devText(git, f_SOURCE), 'export const stock = 3;\n', 'dev 应合入本单的业务实现');
  assert.equal(f_devText(git, f_RETURNS), f_RETURNS_DEV, 'dev 的退货文件应保持别的条目合入的版本');
  assert.equal(f_devText(git, f_TEST), f_STOCK, 'dev 的库存文件应保持认领时的原样');
});

/**
 * 场景：SC-03 dev 改动与本单自己的改动并存时，只拦本单改动，恢复后可上报。
 * 输入：【命令】认领；【Git】别的条目在 dev 修改退货用例、工作区合并 dev；【文件】本单改库存用例；【命令】上报、恢复库存原文后再上报。
 * 预期：上报被拦且只点名库存用例、不点名退货用例；恢复后上报成功。
 * 单号：BUG-20261207-001。
 */
test('SC-03 dev 改动与本单改动并存时只拦本单改动', async function testBlocksOnlyOwnChangeBeyondDevSync(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock')]);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  f_changeOnDev(git, f_RETURNS, f_RETURNS_DEV);
  f_mergeDevIntoWorktree(git, worktree);
  fs.writeFileSync(`${worktree}/${f_TEST}`, f_STOCK_OWN);
  const statusBefore = fs.readFileSync(f_STATUS, 'utf8');

  // 预期 1：本单自己改的库存用例仍被拦下，反馈不点名 dev 带入的退货用例。
  const blocked = await f_report(agent);
  const feedback = blocked.out + blocked.err;
  assert.notEqual(blocked.code, 0, '本单自己改动的库存用例仍应拦下上报（保护语义不回归）');
  assert.ok(feedback.includes(f_TEST) && feedback.includes('核对库存'), `拦截反馈应点名本单改动的库存文件与用例：${feedback}`);
  assert.equal(feedback.includes(f_RETURNS) || feedback.includes('核对退货'), false, `dev 带入改动的退货用例不得列为本单修改（当前误列，预期红灯）：${feedback}`);
  assert.match(feedback, /恢复[\s\S]*上报|交回[\s\S]*分析/, '拦截反馈应保留两条处理路径');
  assert.equal(fs.readFileSync(f_STATUS, 'utf8'), statusBefore, '被拦下不得改变条目状态');
  assert.equal(f_devText(git, f_TEST), f_STOCK, '被拦下时 dev 的库存文件应保持原版本');
  assert.equal(f_devText(git, f_RETURNS), f_RETURNS_DEV, '被拦下时 dev 的退货文件应保持别的条目合入的版本');

  // 预期 2：恢复库存用例后可正常上报（dev 带入的退货改动按 EXPECT-01 放行；修复前仍被拦，红灯点）。
  fs.writeFileSync(`${worktree}/${f_TEST}`, f_STOCK);
  const retry = await f_report(agent);
  assert.equal(retry.code, 0, `恢复认领时版本后应能正常上报：${retry.out}${retry.err}`);
  assert.doesNotMatch(retry.out + retry.err, /用例保护检查未通过/, `恢复后上报不应再被拦：${retry.out}${retry.err}`);
});

/**
 * 场景：SC-04（护栏）本单自己删除受保护的测试文件时，上报沿用既有拦截。
 * 输入：【命令】认领；【文件】在工作区删除退货文件（dev 上仍有）；【命令】上报、恢复文件后再上报。
 * 预期：上报被拦并点名退货用例；恢复后上报成功。修复前后都应通过。
 * 单号：BUG-20261207-001。
 */
test('SC-04 本单自己删除受保护用例时上报仍被拦下', async function testStillBlocksOwnDeletionWhileDevHasCase(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock')]);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  fs.rmSync(`${worktree}/${f_RETURNS}`);
  const statusBefore = fs.readFileSync(f_STATUS, 'utf8');

  // 预期 1：本单自己的删除仍被拦下。
  const blocked = await f_report(agent);
  const feedback = blocked.out + blocked.err;
  assert.notEqual(blocked.code, 0, '本单自己删除已确认用例所在的文件时上报应被拦下');
  assert.ok(feedback.includes(f_RETURNS) && feedback.includes('核对退货'), `拦截反馈应点名退货文件与退货用例：${feedback}`);
  assert.equal(fs.readFileSync(f_STATUS, 'utf8'), statusBefore, '被拦下不得改变条目状态');
  assert.equal(f_devText(git, f_RETURNS), f_RETURNS_TEXT, '被拦下时 dev 上的退货文件保持原样');

  // 预期 2：恢复文件后可正常上报，dev 保留退货文件。
  fs.writeFileSync(`${worktree}/${f_RETURNS}`, f_RETURNS_TEXT);
  const retry = await f_report(agent);
  assert.equal(retry.code, 0, `恢复退货文件后应能正常上报：${retry.out}${retry.err}`);
  assert.equal(f_devText(git, f_RETURNS), f_RETURNS_TEXT, '恢复后 dev 上的退货文件应保持原样');
});

/**
 * 场景：SC-05 目标分支引用失效（被删除）时，上报照旧拦下且提示写明无法对照目标分支的原因。
 * 输入：【命令】认领；【Git】删除 dev 分支引用（登记里的目标分支名悬空）；【文件】本单改库存用例；【命令】上报。
 * 预期：上报退出码非 0、反馈仍列出差异用例，并写明目标分支内容读不到（修复前不写明，红灯点）。
 * 单号：BUG-20261207-001。
 */
test('SC-05 目标分支内容读不到时照旧拦下且提示写明原因', async function testBlocksWithReasonWhenTargetVersionUnreadable(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock')]);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  // 夹具：目标分支引用被删除（如分支被删除或改名归档）——工作区记录里登记的 dev 随之读不到任何内容。
  const devTip = git.i_run(['rev-parse', 'refs/heads/dev']).stdout.trim();
  const removed = git.i_run(['update-ref', '-d', 'refs/heads/dev', devTip]);
  assert.equal(removed.status, 0, `夹具删除目标分支引用失败：${removed.stderr}`);
  assert.notEqual(git.i_run(['rev-parse', '--verify', 'refs/heads/dev']).status, 0, '夹具前置：refs/heads/dev 应已读不到');
  fs.writeFileSync(`${worktree}/${f_TEST}`, f_STOCK_OWN);
  const statusBefore = fs.readFileSync(f_STATUS, 'utf8');

  // 预期 1：不猜测、不放行——按现状拦下，反馈仍列出差异用例。
  const blocked = await f_report(agent);
  const feedback = blocked.out + blocked.err;
  assert.notEqual(blocked.code, 0, '目标分支内容读不到时应按现状拦下上报，不得放行');
  assert.ok(feedback.includes(f_TEST) && feedback.includes('核对库存'), `拦截反馈应列出差异用例：${feedback}`);
  assert.equal(fs.readFileSync(f_STATUS, 'utf8'), statusBefore, '被拦下不得改变条目状态');

  // 预期 2：提示写明原因——无法读取目标分支内容（当前反馈不提目标分支，预期红灯）。
  assert.match(feedback, /目标分支/, `拦截反馈应写明无法对照目标分支的原因（当前未写明，预期红灯）：${feedback}`);
});
