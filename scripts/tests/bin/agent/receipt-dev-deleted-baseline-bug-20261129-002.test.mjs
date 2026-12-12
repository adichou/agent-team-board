// BUG-20261129-002：条目没有退回重排，认领后别的条目在 dev 上删除了测试文件；本单上报时同步 dev，
// 回执的「已确认用例检查」不得把这份文件里的用例算成本单删除。命令经真实 atb 入口，工作区、测试源文件
// 和 Git 走 lite 环境；「别的条目在 dev 删除测试文件」用真实 Git 命令在内存仓库的 dev 上提交。合回前/后
// 验证以 spawnSync('node', ['--test', …]) 同步运行已登记用例，沿用项目既有装配（t_defineUserCommand
// 遮蔽 node 同步面，见 report-confirmed-cases-req-20261125-001）。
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

const f_ROOT = '/mock/receipt-dev-deleted';
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261120-002';
const f_ITEM = `agent-team-board/data/requirements/${f_ID}`;
const f_TEST = 'scripts/tests/bin/agent/stock.test.mjs';
const f_OTHER = 'scripts/tests/bin/agent/returns.test.mjs';
const f_SOURCE = 'src/stock.mjs';
const f_BASELINE = `${f_BOARD}/runtime/dispatch/baseline/items/${f_ID}.json`;
const f_IMPORTS = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n";
const f_STOCK = f_IMPORTS + "test('核对库存', function testStock() { assert.equal(stock, 3); });\nconst stock = 3;\n";
const f_RETURNS = f_IMPORTS + "test('核对退货', function testReturns() { assert.equal(2 + 1, 3); });\n";
// 本单在上报之后自己改了已确认的库存用例
const f_STOCK_OWN = f_IMPORTS + "test('核对库存', function testStock() { assert.equal(stock, 5); });\nconst stock = 5;\n";
const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));

// 私有：登记样本用例，确保其他登记检查不会干扰本次断言。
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

// 私有：创建 Git 看板和两份认领时已有的样本测试。样本用例只作为回执检查的输入。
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
  fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ name: 'test-receipt-deleted', type: 'module', bin: { atb: 'scripts/atb.mjs' } }));
  fs.writeFileSync(`${f_ROOT}/${f_ITEM}/README.md`, `# ${f_ID} 库存验收\n\n## 背景\n\n开发用库存与退货用例验收仓库业务。\n\n## 痛点\n\n库存断言需要按当前验收条件核对数据。\n\n## 规格\n\n库存数量等于测试样本的预期数量。\n`);
  fs.writeFileSync(`${f_ROOT}/${f_ITEM}/test-cases.md`, f_ref(f_TEST, 'testStock'));
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/agent`, { recursive: true });
  fs.writeFileSync(`${f_ROOT}/${f_TEST}`, f_STOCK);
  fs.writeFileSync(`${f_ROOT}/${f_OTHER}`, f_RETURNS);
  const baseline = i_seedGitRepository(f_ROOT);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git: i_gitFace(f_ROOT, baseline) };
}

// 私有：读取公开详情返回的工作区路径。
async function f_path(agent) {
  return (await agent.json(['show', f_ID])).worktree?.path;
}

// 私有：从命令行创建并领取批次，然后正常认领（没有退回重排）。
async function f_claimBatch(agent) {
  // REQ-20261201-012：loop 世界领取即开一轮，不再有 batch create。
  const run = await agent.json(['loop', 'next', '--by', 'worker']);
  await agent.call(['claim', run.itemId, '--by', 'worker']);
  return run;
}

// 私有：模拟「别的条目收口合入 dev」——在项目根（检出 dev）用真实 Git 命令删除测试文件并提交。
function f_removeOtherItemFileOnDev(git, file) {
  const removed = git.i_run(['rm', '-q', '--', file]);
  assert.equal(removed.status, 0, `夹具删除失败：${removed.stderr}`);
  const committed = git.i_run(['commit', '-m', 'test: 别的条目删除旧用例 REQ-20261126-001']);
  assert.equal(committed.status, 0, `夹具提交失败：${committed.stderr}`);
}

// 私有：给已有开发运行提交报告。
function f_report(agent, runId) {
  return agent.run(['report', f_ID, '--summary', '核对库存后上报', '--by', 'worker', '--run', runId]);
}

// 私有：提交已有开发运行的成功回执。
function f_receipt(agent, runId) {
  return agent.run(['run', 'receipt', runId, '--result', 'reported', '--report-ref', 'test-report.md']);
}

// 私有：dev 当前版本里的文件原文；dev 上已没有该文件时返回 null。
function f_devText(git, file) {
  const shown = git.i_run(['show', `dev:${file}`]);
  return shown.status === 0 ? shown.stdout : null;
}

// 私有：走完「认领 → dev 删除退货文件 → 本单只写业务实现并上报」的复现前半段，返回运行与工作区。
async function f_reportedAfterDevDeletion(t) {
  const world = f_world(t);
  const { agent, git } = world;
  const run = await f_claimBatch(agent);
  const worktree = await f_path(agent);
  assert.equal(fs.readFileSync(`${worktree}/${f_OTHER}`, 'utf8'), f_RETURNS, '认领时工作区应有退货文件（输入前置）');
  assert.equal(typeof JSON.parse(fs.readFileSync(f_BASELINE, 'utf8')).files[f_OTHER]?.object, 'string', '认领时对照基准应留有退货文件的版本（输入前置）');
  f_removeOtherItemFileOnDev(git, f_OTHER);
  fs.mkdirSync(`${worktree}/src`);
  fs.writeFileSync(`${worktree}/${f_SOURCE}`, 'export const stock = 3;\n');
  const reported = await f_report(agent, run.runId);
  assert.equal(reported.code, 0, `本单未改任何测试文件，上报应成功：${reported.out}${reported.err}`);
  assert.equal(fs.existsSync(`${worktree}/${f_OTHER}`), false, '上报同步 dev 后，工作区里不应再有退货文件（输入前置）');
  assert.equal(JSON.parse(fs.readFileSync(f_BASELINE, 'utf8')).files[f_OTHER]?.object != null, true, '没有重新认领时对照基准仍留着退货文件（输入前置）');
  return { ...world, run, worktree };
}

/**
 * 场景：SC-01 认领后 dev 删除的测试文件不算本单删除，回执正常记录 reported 并自动提交。
 * 输入：【命令】批量领取并认领；【Git】别的条目在 dev 删除退货文件；【命令】本单只新增业务实现并上报，再交回执。
 * 预期：回执成功，说明退货文件已在目标分支删除；运行记 reported；dev 合入业务实现、没有退货文件，库存用例保持原样。
 * 单号：BUG-20261129-002。
 */
test('SC-01 dev 删除的测试文件不算本单删除，回执正常通过', async function testReceiptPassesAfterDevDeletedFile(t) {
  const { agent, git, run, worktree } = await f_reportedAfterDevDeletion(t);
  const devBefore = git.i_run(['rev-parse', 'dev']).stdout.trim();
  const receipt = await f_receipt(agent, run.runId);
  const feedback = receipt.out + receipt.err;

  // 预期 1：回执成功，并说明退货文件已在目标分支删除。
  assert.equal(receipt.code, 0, `dev 删除的测试文件不得拦下回执：${feedback}`);
  assert.ok(feedback.includes(f_OTHER), `回执反馈应列出已在目标分支删除的退货文件：${feedback}`);
  assert.match(feedback, /目标分支/, `回执反馈应说明该文件是在目标分支上删除的：${feedback}`);
  assert.doesNotMatch(feedback, /已删除的用例|用例保护检查未通过|已确认用例检查未通过/, `回执反馈不得把退货用例列为本单删除：${feedback}`);

  // 预期 2：运行记 reported，回执账本落盘。
  const runDir = `${f_BOARD}/runtime/dispatch/runs/${run.runId}`;
  assert.equal(JSON.parse(fs.readFileSync(`${runDir}/run.json`, 'utf8')).phase, 'reported', '回执通过后运行应记 reported');
  assert.equal(JSON.parse(fs.readFileSync(`${runDir}/receipt.json`, 'utf8')).result, 'reported', '应写入 reported 回执');

  // 预期 3：本单改动随收口合入 dev，被删文件没有被重新加回来，库存用例保持原样。
  assert.notEqual(git.i_run(['rev-parse', 'dev']).stdout.trim(), devBefore, '回执通过后应产生本单收口提交');
  assert.equal(f_devText(git, f_SOURCE), 'export const stock = 3;\n', 'dev 应合入本单的业务实现');
  assert.equal(f_devText(git, f_OTHER), null, 'dev 上被别的条目删除的退货文件不得被重新加入');
  assert.equal(f_devText(git, f_TEST), f_STOCK, 'dev 上库存用例应保持认领时的原样');
});

/**
 * 场景：SC-02 dev 删除的文件与本单上报后改动的用例并存时，只拦本单的改动。
 * 输入：【命令】批量领取并认领；【Git】别的条目在 dev 删除退货文件；【命令】上报后把库存断言改成 5，再交回执。
 * 预期：回执被拦且只点名库存用例，运行不记 reported、无收口提交；恢复库存用例后原运行回执成功，dev 没有退货文件。
 * 单号：BUG-20261129-002。
 */
test('SC-02 dev 删除与本单改动并存时只拦本单改动', async function testReceiptBlocksOnlyOwnChange(t) {
  const { agent, git, run, worktree } = await f_reportedAfterDevDeletion(t);
  const runDir = `${f_BOARD}/runtime/dispatch/runs/${run.runId}`;
  fs.writeFileSync(`${worktree}/${f_TEST}`, f_STOCK_OWN);
  const blocked = await f_receipt(agent, run.runId);
  const feedback = blocked.out + blocked.err;

  // 预期 1：本单自己改的库存用例仍被拦下，提示不点名 dev 删除的退货用例。
  assert.notEqual(blocked.code, 0, '本单上报后修改已确认的库存用例，回执应被拦下');
  assert.ok(feedback.includes(f_TEST) && feedback.includes('核对库存'), `拦截反馈应点名库存文件与库存用例：${feedback}`);
  assert.equal(feedback.includes('核对退货'), false, `dev 删除的退货用例不得被列为本单删除：${feedback}`);
  assert.equal(fs.existsSync(`${runDir}/receipt.json`), false, '回执被拦下时不得写入成功回执');
  assert.notEqual(JSON.parse(fs.readFileSync(`${runDir}/run.json`, 'utf8')).phase, 'reported', '回执被拦下时运行不得记 reported');
  assert.equal(f_devText(git, f_SOURCE), null, '回执被拦下时本单的业务实现不得合入 dev');

  // 预期 2：恢复库存用例后原运行回执成功，dev 合入业务实现且没有退货文件。
  fs.writeFileSync(`${worktree}/${f_TEST}`, f_STOCK);
  const received = await f_receipt(agent, run.runId);
  assert.equal(received.code, 0, `恢复库存用例后原运行应能成功交回执：${received.out}${received.err}`);
  assert.equal(JSON.parse(fs.readFileSync(`${runDir}/run.json`, 'utf8')).phase, 'reported', '恢复后原运行应记 reported');
  assert.equal(f_devText(git, f_SOURCE), 'export const stock = 3;\n', '恢复后本单的业务实现应合入 dev');
  assert.equal(f_devText(git, f_OTHER), null, '恢复后 dev 仍不应有退货文件');
  assert.equal(f_devText(git, f_TEST), f_STOCK, '恢复后 dev 上库存用例应是原样');
});

/**
 * 场景：SC-03 本单自己在上报后删除受保护的测试文件时沿用既有拦截。
 * 输入：【命令】批量领取并认领、新增业务实现并上报；【文件】上报后在工作区删除退货文件（dev 上仍有）；【命令】交回执。
 * 预期：回执被拦并点名退货用例，运行不记 reported、无收口提交；恢复文件后原运行回执成功，dev 保留退货文件。
 * 单号：BUG-20261129-002。
 */
test('SC-03 本单自己删除受保护用例时回执仍被拦下', async function testReceiptStillBlocksOwnDeletion(t) {
  const world = f_world(t);
  const { agent, git } = world;
  const run = await f_claimBatch(agent);
  const worktree = await f_path(agent);
  fs.mkdirSync(`${worktree}/src`);
  fs.writeFileSync(`${worktree}/${f_SOURCE}`, 'export const stock = 3;\n');
  const reported = await f_report(agent, run.runId);
  assert.equal(reported.code, 0, `未改测试文件的上报应成功：${reported.out}${reported.err}`);
  const runDir = `${f_BOARD}/runtime/dispatch/runs/${run.runId}`;
  fs.rmSync(`${worktree}/${f_OTHER}`);
  const blocked = await f_receipt(agent, run.runId);
  const feedback = blocked.out + blocked.err;

  // 预期 1：本单自己的删除仍被拦下。
  assert.notEqual(blocked.code, 0, '本单自己删除已确认用例所在的文件时回执应被拦下');
  assert.ok(feedback.includes(f_OTHER) && feedback.includes('核对退货'), `拦截反馈应点名退货文件与退货用例：${feedback}`);
  assert.equal(fs.existsSync(`${runDir}/receipt.json`), false, '回执被拦下时不得写入成功回执');
  assert.notEqual(JSON.parse(fs.readFileSync(`${runDir}/run.json`, 'utf8')).phase, 'reported', '回执被拦下时运行不得记 reported');
  assert.equal(f_devText(git, f_SOURCE), null, '回执被拦下时本单的业务实现不得合入 dev');
  assert.equal(f_devText(git, f_OTHER), f_RETURNS, '回执被拦下时 dev 上的退货文件保持原样');

  // 预期 2：恢复文件后原运行回执成功，dev 保留退货文件。
  fs.writeFileSync(`${worktree}/${f_OTHER}`, f_RETURNS);
  const received = await f_receipt(agent, run.runId);
  assert.equal(received.code, 0, `恢复退货文件后原运行应能成功交回执：${received.out}${received.err}`);
  assert.equal(f_devText(git, f_SOURCE), 'export const stock = 3;\n', '恢复后本单的业务实现应合入 dev');
  assert.equal(f_devText(git, f_OTHER), f_RETURNS, '恢复后 dev 上的退货文件应保持原样');
});
