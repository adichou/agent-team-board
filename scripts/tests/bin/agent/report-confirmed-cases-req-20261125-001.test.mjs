// 手工上报和批量回执中的验收用例保护。命令经真实 atb 入口，工作区、测试源文件和 Git 走 lite 环境。
// 上报/回执成功后的合回验证以 spawnSync('node', ['--test', …]) 同步运行已登记用例；lite-cmd-node
// 同步面只有 --version（ESM 动态导入无法同步），故 f_world 以项目既有的用户级命令装配
//（t_defineUserCommand，见 confirm-scoped-tests-req-20261110-002 等既有用例）遮蔽 node 的同步面。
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

const f_ROOT = '/mock/confirmed-case-gate';
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261008-001';
const f_ITEM = `agent-team-board/data/requirements/${f_ID}`;
const f_TEST = 'scripts/tests/bin/agent/stock.test.mjs';
const f_OTHER = 'scripts/tests/bin/agent/returns.test.mjs';
const f_STATUS = `${f_BOARD}/runtime/status/${f_ID}.json`;
const f_LOCK = `${f_BOARD}/runtime/.locks/${f_ID}.lock`;
const f_IMPORTS = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n";
const f_STOCK = f_IMPORTS + "test('核对库存', function testStock() { assert.equal(stock, 3); });\nconst stock = 3;\n";
const f_RETURNS = f_IMPORTS + "test('核对退货', function testReturns() { assert.equal(2 + 1, 3); });\n";
const f_STOCK_DEV = f_STOCK.replace('stock, 3', 'stock, 5');
const f_STOCK_PLUS = "test('核对新订单', function testNewOrder() { assert.equal(1 + 1, 2); });\n";
const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));

// 私有：登记既有和新增样本用例，确保其他登记检查不会影响本次断言。
function f_ref(file, method) {
  return '```code-ref-js\n' + JSON.stringify({ path: file, method }) + '\n```\n';
}

// 私有：用户级 node 命令替身——合回前/后验证以 spawnSync('node', ['--test', …]) 同步运行已登记
// 用例，lite-cmd-node 同步面只有 --version（ESM 动态导入无法同步）。按项目既有装配模式遮蔽同步
// 面：--test 形态按 --test-name-pattern 提取目标文件内的具名用例并回 TAP ok 行（退出码 0 表示
// 匹配用例可运行；不执行断言），其余同步面保持系统 node 原行为。异步面整体转发系统 node 实现
//（绝对路径不经用户级 PATH），atb 本体经 bin 链的 shebang 启动与异步用例运行不受影响。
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

// 私有：创建 Git 看板和两份认领时已有的样本测试。样本用例只作为上报检查的输入。
// 私有：把样例项目的开发并发度固定为 1（REQ-20261212-001 起缺省为 3：并发模式下上报不再当场合回）。
// 本文件验证的是并发度 = 1 的现行收口流程，显式固定后不受缺省值影响。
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
  f_pinDevConcurrency();
  i_seedLedgerItem(f_ROOT, { id: f_ID, title: '库存验收' });
  fs.mkdirSync(`${f_BOARD}/runtime/tasks`, { recursive: true });
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ name: 'test-gate', type: 'module', bin: { atb: 'scripts/atb.mjs' } }));
  fs.writeFileSync(`${f_ROOT}/${f_ITEM}/README.md`, `# ${f_ID} 库存验收\n\n## 背景\n\n开发用库存与退货用例验收仓库业务。\n\n## 痛点\n\n库存断言需要按当前验收条件核对数据。\n\n## 规格\n\n库存数量等于测试样本的预期数量。\n`);
  fs.writeFileSync(`${f_ROOT}/${f_ITEM}/test-cases.md`, f_ref(f_TEST, 'testStock') + f_ref(f_OTHER, 'testReturns'));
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

// 私有：从命令行创建并领取批次，然后正常认领。
async function f_claimBatch(agent) {
  // REQ-20261201-012：loop 世界领取即开一轮，不再有 batch create。
  const run = await agent.json(['loop', 'next', '--by', 'worker']);
  await agent.call(['claim', run.itemId, '--by', 'worker']);
  return run;
}

// 私有：给已有开发运行提交报告。
function f_report(agent, runId = null) {
  return agent.run(['report', f_ID, '--summary', '核对库存后上报', '--by', 'worker', ...(runId ? ['--run', runId] : [])]);
}

// 私有：提交已有开发运行的成功回执。
function f_receipt(agent, runId) {
  return agent.run(['run', 'receipt', runId, '--result', 'reported', '--report-ref', 'test-report.md']);
}

/**
 * 场景：SC-01 完善修订旧验收用例后，新一轮开发以修订版为依据。
 * 输入：【文件】库存断言 3；【命令】认领、交回分析、完善时把断言改为 4、完善回执、重新认领、开发改成 5 并上报。
 * 预期：5 被拦截且 dev 无提交；恢复到修订后的 4 再上报成功，dev 留存 4。
 * 单号：REQ-20261125-001。
 */
test('SC-01 经分析修订并重新认领后保护修订版', async function testReanalysisReplacesProtectedBaseline(t) {
  const { agent, git } = f_world(t);
  // 输入：真实交回分析并在条目工作区修订用例。
  await agent.call(['claim', f_ID, '--by', 'first-dev']);
  await agent.call(['return-analysis', f_ID, '--reason', '库存数量断言写错', '--by', 'first-dev']);
  const refine = await agent.json(['refine', 'next', '--by', 'analyst']);
  const revised = f_STOCK.replaceAll('3', '4');
  fs.writeFileSync(`${refine.worktree.path}/${f_TEST}`, revised);
  fs.appendFileSync(`${refine.itemDir}/test-cases.md`, '\n验收库存数量已修订为 4。\n');
  await agent.call(['refine', 'done', refine.runId, '--summary', '库存数量改为 4']);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  assert.equal(fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8'), revised, '重新认领的开发工作区应保留分析修订版 4');
  assert.equal(git.i_log().length, 0, '重新分析和认领前后 dev 应无开发收口提交');
  fs.writeFileSync(`${worktree}/${f_TEST}`, revised.replace('stock, 4', 'stock, 5'));

  // 预期 1：修改修订版会被上报拦截，状态与提交均不变。
  const statusBefore = fs.readFileSync(f_STATUS, 'utf8');
  const blocked = await f_report(agent);
  assert.notEqual(blocked.code, 0, '第二次开发把分析版断言 4 改成 5，上报应被拦截');
  assert.match(blocked.out + blocked.err, /核对库存/, '拦截回显应指出被修改的库存用例');
  assert.equal(fs.readFileSync(f_STATUS, 'utf8'), statusBefore, '重新分析后的上报失败不应改变开发中状态或标记待测试');
  assert.equal(git.i_log().length, 0, '重新分析后的上报失败不应自动提交');

  // 预期 2：恢复分析修订后的版本即可收口，Git 留存版本 4。
  fs.writeFileSync(`${worktree}/${f_TEST}`, revised);
  const retry = await f_report(agent);
  assert.equal(retry.code, 0, `恢复到分析修订版 4 后应能正常上报：${retry.err}`);
  assert.equal(git.i_run(['show', `HEAD:${f_TEST}`]).stdout, revised, '收口后 dev 的库存用例应精确保留分析修订版 4');
});

/**
 * 场景：SC-02 手工上报拦截旧用例的修改与整文件删除，恢复后可重新上报。
 * 输入：【Git】认领前有 stock.test.mjs 与 returns.test.mjs；【命令】认领后改库存断言、删退货文件，同时新增用例和改辅助代码，执行 report。
 * 预期：报告列出被改和被删项及恢复或交回分析的指引，状态、锁和 Git 均不变。恢复旧用例后只提交允许的变化。
 * 单号：REQ-20261125-001。
 */
test('SC-02 手工上报同时发现修改和整文件删除', async function testManualReportRejectsModifiedAndDeletedCases(t) {
  const { agent, git } = f_world(t);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  const reportFile = `${worktree}/${f_ITEM}/test-report.md`;
  const statusBefore = fs.readFileSync(f_STATUS, 'utf8');
  const lockBefore = fs.readFileSync(f_LOCK, 'utf8');
  assert.equal(JSON.parse(statusBefore).status, 'in-progress', '认领后应处于开发中');
  assert.equal(JSON.parse(statusBefore).agentCompletedAt, null, '上报前不应标为待确认');
  assert.equal(fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8'), f_STOCK, '认领时应有原库存用例');
  assert.equal(fs.readFileSync(`${worktree}/${f_OTHER}`, 'utf8'), f_RETURNS, '认领时应有原退货用例');
  assert.equal(fs.existsSync(reportFile), false, '首次上报前不应有报告文件');
  assert.equal(git.i_log().length, 0, '首次上报前不应有开发收口提交');

  // 输入：两种受保护的改动与两种允许的改动同时存在。
  const allowed = f_STOCK.replace('const stock = 3;', 'const stock = Number(3);') + f_STOCK_PLUS;
  const changed = allowed.replace('stock, 3', 'stock, 5');
  fs.writeFileSync(`${worktree}/${f_TEST}`, changed);
  fs.rmSync(`${worktree}/${f_OTHER}`);
  fs.appendFileSync(`${worktree}/${f_ITEM}/test-cases.md`, f_ref(f_TEST, 'testNewOrder'));
  const blocked = await f_report(agent);
  const feedback = blocked.out + blocked.err;

  // 预期 1：失败回显给出两个文件、两个用例及两条后续操作。
  assert.notEqual(blocked.code, 0, '手工上报不得接受已确认用例被修改或删除的提交');
  assert.ok(feedback.includes(f_TEST) && feedback.includes('核对库存'), '应指出被修改的库存用例及文件');
  assert.ok(feedback.includes(f_OTHER) && feedback.includes('核对退货'), '应指出被删除的退货用例及文件');
  assert.doesNotMatch(feedback, /核对新订单/, '新增用例不得混入手工上报的受保护变更清单');
  assert.match(feedback, /恢复[\s\S]*上报/, '应说明可以恢复旧用例再上报');
  assert.match(feedback, /交回[\s\S]*分析/, '应说明可以交回分析修订');

  // 预期 2：不新增报告、待确认状态或提交，开发现场及锁保持原样。
  assert.equal(fs.existsSync(reportFile), false, '被拦下时不得生成新的测试报告');
  assert.equal(fs.readFileSync(f_STATUS, 'utf8'), statusBefore, '被拦下不得改变条目状态或上报时间');
  assert.equal(fs.readFileSync(f_LOCK, 'utf8'), lockBefore, '被拦下后开发者应可用同一认领锁重试');
  assert.equal(git.i_log().length, 0, '被拦下时 dev 不得新增收口提交');
  assert.equal(fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8'), changed, '检查不得擅自改写库存文件');
  assert.equal(fs.existsSync(`${worktree}/${f_OTHER}`), false, '检查不得擅自恢复被删除的退货文件');

  // 预期 3：恢复旧用例后，新增用例和辅助调整可随报告正常收口。
  fs.writeFileSync(`${worktree}/${f_TEST}`, allowed);
  fs.writeFileSync(`${worktree}/${f_OTHER}`, f_RETURNS);
  const retry = await f_report(agent);
  assert.equal(retry.code, 0, `恢复旧用例后应能正常上报：${retry.err}`);
  assert.equal(git.i_run(['show', `HEAD:${f_TEST}`]).stdout, allowed, 'dev 应保留恢复的旧用例以及新用例和辅助调整');
  assert.equal(git.i_run(['show', `HEAD:${f_OTHER}`]).stdout, f_RETURNS, 'dev 应保留完整退货用例');
  assert.match(git.i_run(['show', `HEAD:${f_ITEM}/test-report.md`]).stdout, /核对库存后上报/, '成功上报后报告应随收口入库');
  assert.equal(typeof JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).agentCompletedAt, 'string', '成功上报后才应标记待测试');
});

/**
 * 场景：SC-03 批量上报发现旧用例在报告前被修改。
 * 输入：【命令】批量领取、认领后改库存断言，再执行 report --run 和成功回执。
 * 预期：上报非零且指出文件和用例，不写报告或待确认标记，回执也不能代替上报。
 * 单号：REQ-20261125-001。
 */
test('SC-03 批量上报发现用例改动', async function testBatchReportRejectsModifiedCase(t) {
  const { agent, git } = f_world(t);
  const run = await f_claimBatch(agent);
  const worktree = await f_path(agent);
  const statusBefore = fs.readFileSync(f_STATUS, 'utf8');
  const reportFile = `${worktree}/${f_ITEM}/test-report.md`;
  assert.equal(fs.existsSync(reportFile), false, '批量开发上报前不应存在报告');
  assert.equal(JSON.parse(statusBefore).agentCompletedAt, null, '批量开发上报前应未标记待确认');
  // 输入：批准的库存用例断言在上报前从 3 改为 5。
  fs.writeFileSync(`${worktree}/${f_TEST}`, f_STOCK_DEV);
  const blocked = await f_report(agent, run.runId);
  // 预期 1：上报失败，目录、状态和 Git 没有上报副作用。
  assert.notEqual(blocked.code, 0, '带运行编号的报告同样不得接纳修改后的旧用例');
  assert.ok((blocked.out + blocked.err).includes(f_TEST) && (blocked.out + blocked.err).includes('核对库存'), '批量上报反馈应给出库存用例及文件');
  assert.equal(fs.existsSync(reportFile), false, '批量上报被拦截时不得生成报告');
  assert.equal(fs.readFileSync(f_STATUS, 'utf8'), statusBefore, '批量上报被拒绝时条目状态、报告时间应保持不变');
  // 预期 2：直接提交回执不能绕过上报。
  const receipt = await f_receipt(agent, run.runId);
  assert.notEqual(receipt.code, 0, '尚无可用报告时不得直接成功回执');
  assert.equal(git.i_log().length, 0, '批量上报与回执均未通过时 dev 不得产生收口提交');
});

/**
 * 场景：SC-04 批量报告成功后，自动提交前用例发生变更。
 * 输入：【命令】认领后新增 src/stock.mjs，批量 report 成功后把库存断言改为 5，再执行 run receipt。
 * 预期：回执非零、运行未结算、无自动提交。恢复用例后原运行可成功完成，dev 只入库一次实现。
 * 单号：REQ-20261125-001。
 */
test('SC-04 批量回执发现上报后才产生的改动，原运行能重试', async function testBatchReceiptRejectsLateCaseChange(t) {
  const { agent, git } = f_world(t);
  const run = await f_claimBatch(agent);
  const worktree = await f_path(agent);
  const source = 'src/stock.mjs';
  const runDir = `${f_BOARD}/runtime/dispatch/runs/${run.runId}`;
  fs.mkdirSync(`${worktree}/src`);
  fs.writeFileSync(`${worktree}/${source}`, 'export const stock = 3;\n');

  // 输入：上报成功，当时的用例与认领时一致。随后模拟外部写入才改变旧用例。
  const reported = await f_report(agent, run.runId);
  assert.equal(reported.code, 0, `未改变旧用例的批量上报应成功：${reported.err}`);
  assert.equal(JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).lastReport.runId, run.runId, '批量报告应关联本次运行');
  assert.equal(git.i_log().length, 0, '报告完成、回执未到时不应有收口提交');
  fs.writeFileSync(`${worktree}/${f_TEST}`, f_STOCK_DEV);
  const blocked = await f_receipt(agent, run.runId);

  // 预期 1：收口前检查最新文件，拦截不结算或提交。
  assert.notEqual(blocked.code, 0, '成功回执不得接纳上报后才发生的旧用例变动');
  assert.match(blocked.out + blocked.err, /核对库存/, '回执应指出上报后被改的库存用例');
  assert.equal(fs.existsSync(`${runDir}/receipt.json`), false, '回执被拦截时不得写入成功回执');
  assert.notEqual(JSON.parse(fs.readFileSync(`${runDir}/run.json`, 'utf8')).phase, 'reported', '回执被拦截时运行不得结算');
  assert.equal(git.i_log().length, 0, '回执被拦截时 dev 不得产生收口提交');
  assert.equal(await f_path(agent), worktree, '回执被拦截时应保留同一个开发工作区');

  // 预期 2：恢复后在原运行上重试成功，入库内容不含受保护的改动。
  fs.writeFileSync(`${worktree}/${f_TEST}`, f_STOCK);
  const received = await f_receipt(agent, run.runId);
  assert.equal(received.code, 0, `恢复库存用例后原运行应能成功交回执：${received.err}`);
  assert.equal(JSON.parse(fs.readFileSync(`${runDir}/run.json`, 'utf8')).phase, 'reported', '恢复后原运行应记成功');
  assert.equal(git.i_log().filter((commit) => commit.paths.includes(source)).length, 1, '原运行重试只能提交一次业务实现');
  assert.equal(git.i_run(['show', `HEAD:${f_TEST}`]).stdout, f_STOCK, 'dev 应保留认领时的库存用例原文');
});

/**
 * 场景：SC-05 在重排后保留第一次认领的用例版本。
 * 输入：【命令】认领、修改库存断言、人工退回计划并重新认领后上报。
 * 预期：上报被拒且指出库存用例，恢复第一次认领内容后可上报。
 * 单号：REQ-20261125-001。
 */
test('SC-05 重排后继续保护第一次认领的版本', async function testRequeueRetainsFirstBaseline(t) {
  const { agent, git } = f_world(t);
  // 输入：第一轮修改随工作区进入重排后的开发。
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  fs.writeFileSync(worktree + '/' + f_TEST, f_STOCK_DEV);
  await i_createHumanTerminal({ projectRoot: f_ROOT }).call(['status', f_ID, 'planned']);
  await agent.call(['claim', f_ID, '--by', 'worker']);

  // 预期 1：同一工作区仍按第一次认领版本来比对。
  assert.equal(await f_path(agent), worktree, '再次认领应复用原工作区');
  const blocked = await f_report(agent);
  assert.notEqual(blocked.code, 0, '重排后的上报必须拒绝之前改动的库存用例');
  assert.match(blocked.out + blocked.err, /核对库存/, '按第一次认领版本比对时应指出库存用例');
  assert.equal(git.i_log().length, 0, '拦截后目标分支不得新增提交');

  // 预期 2：恢复后允许重新上报。
  fs.writeFileSync(worktree + '/' + f_TEST, f_STOCK);
  assert.equal((await f_report(agent)).code, 0, '恢复首次认领版本应能上报');
});

/**
 * 场景：SC-06 无法读取测试基准时阻止上报。
 * 输入：【命令】正常认领；【文件】在上报期间为基准记录注入读取权限错误。
 * 预期：上报被拒且提示基准不可用，状态和提交不变，恢复读取后可重试。
 * 单号：REQ-20261125-001。
 */
test('SC-06 基准读取失败时拒绝上报', async function testUnavailableBaselineBlocksReport(t) {
  const { agent, git } = f_world(t);
  // 输入：认领后让基准记录暂时无法读取。
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const initial = fs.readFileSync(f_STATUS, 'utf8');
  const release = fs.t_inject({
    op: 'readFileSync', path: f_BOARD + '/runtime/dispatch/baseline/items/' + f_ID + '.json', code: 'EACCES',
  });
  try {
    const blocked = await f_report(agent);
    // 预期 1：基准不可用时保留现场。
    assert.notEqual(blocked.code, 0, '缺少可用的开发开始版本时不得接受上报');
    assert.match(blocked.out + blocked.err, /基线|对照版本|基准/, '反馈应说明用例对照版本不可用');
    assert.equal(fs.readFileSync(f_STATUS, 'utf8'), initial, '读取失败不得写入上报状态');
    assert.equal(git.i_log().length, 0, '读取失败不得新增收口提交');
  } finally { release(); }

  // 预期 2：恢复读取后可按原流程上报。
  assert.equal((await f_report(agent)).code, 0, '基准恢复可读后原开发应能上报');
});
