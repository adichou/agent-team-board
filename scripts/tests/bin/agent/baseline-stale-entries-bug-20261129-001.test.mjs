// BUG-20261129-001：用例对照基准的两类坏条目不得整体拦下上报——「留存时就不存在」的文件条目
// 不是留存失败，重排周期同步 dev 后已删除文件的陈旧条目要清理。命令经真实 atb 入口，工作区、
// 测试源文件和 Git 走 lite 环境；「别的条目收口合入 dev」用真实 Git 命令在内存仓库的 dev 上提交
//（含真实 git rm 删除），上报后的合回验证沿用项目既有装配（t_defineUserCommand 遮蔽 node 同步面，
// 见 report-confirmed-cases-req-20261125-001 与 requeue-baseline-bug-20261128-007）。
// SC-01～SC-03 是分析阶段确认的红灯用例；SC-04 起是开发阶段补充的护栏用例，守住两头的边界：
// 留存失败（不是文件不存在）仍要拦，同步清理不能顺手移掉仍需对照的条目。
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

const f_ROOT = '/mock/baseline-stale-entries';
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'BUG-20261120-002';
const f_ITEM = `agent-team-board/data/bugs/${f_ID}`;
const f_TEST = 'scripts/tests/bin/agent/stock.test.mjs';
const f_RETURNS = 'scripts/tests/bin/agent/returns.test.mjs';
const f_THIRD = 'scripts/tests/bin/agent/third.test.mjs';
const f_STATUS = `${f_BOARD}/runtime/status/${f_ID}.json`;
const f_BASELINE = `${f_BOARD}/runtime/dispatch/baseline/items/${f_ID}.json`;
const f_IMPORTS = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n";
const f_STOCK = f_IMPORTS + "test('核对库存', function testStock() { assert.equal(stock, 3); });\nconst stock = 3;\n";
const f_RETURNS_TEXT = f_IMPORTS + "test('核对退货', function testReturns() { assert.equal(2 + 1, 3); });\n";
const f_THIRD_TEXT = f_IMPORTS + "test('核对第三仓', function testThird() { assert.equal(4 - 1, 3); });\n";
// dev 上别的条目合入后的库存版本；本单在开发轮次里自己改的库存版本
const f_STOCK_DEV = f_IMPORTS + "test('核对库存', function testStock() { assert.equal(stock, 4); });\nconst stock = 4;\n";
const f_STOCK_OWN = f_IMPORTS + "test('核对库存', function testStock() { assert.equal(stock, 5); });\nconst stock = 5;\n";
const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
// 开发阶段护栏用例（SC-04 起）追加的样本：只存在于本单工作分支的用例文件及其被本单改动后的版本
const f_OWN = 'scripts/tests/bin/agent/own.test.mjs';
const f_OWN_TEXT = f_IMPORTS + "test('核对自检', function testOwn() { assert.equal(1 + 2, 3); });\n";
const f_OWN_CHANGED = f_IMPORTS + "test('核对自检', function testOwn() { assert.equal(1 + 2, 4); });\n";
const f_OBJECTS = `${f_BOARD}/runtime/dispatch/baseline/objects`;
const f_IS_HASH = /^[0-9a-f]{40}$/;

// 私有：登记引用块（分析阶段登记格式，与既有用例一致）。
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

// 私有：创建 Git 看板与三份认领时已有的样本测试；refs 决定条目用例文档登记哪些用例
//（SC-01 只登记库存：退货文件将随夹具删除，登记着它会让完善回执的引用解析失败）。
function f_world(t, refs) {
  fs.t_mock({ exclude: [f_REPO, f_LITENVI] });
  child.t_mock();
  t_installOs();
  t_installGit();
  f_installSyncNodeStub();
  t.after(() => { child.t_unmock(); fs.t_unmock(); });
  i_seedLedgerItem(f_ROOT, { id: f_ID, type: 'bug', title: '基线坏条目核查' });
  fs.mkdirSync(`${f_BOARD}/runtime/tasks`, { recursive: true });
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ name: 'test-baseline-stale', type: 'module', bin: { atb: 'scripts/atb.mjs' } }));
  fs.writeFileSync(`${f_ROOT}/${f_ITEM}/README.md`, `# ${f_ID} 基线坏条目核查\n\n## 问题现象\n\n上报对照基准混入坏条目时上报被整体拦下。\n\n## 复现步骤\n\n认领后按场景操作再上报。\n\n## 预期行为\n\n坏条目不拦下上报，真实改动仍被拦。\n`);
  fs.writeFileSync(`${f_ROOT}/${f_ITEM}/test-cases.md`, refs.join(''));
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/agent`, { recursive: true });
  fs.writeFileSync(`${f_ROOT}/${f_TEST}`, f_STOCK);
  fs.writeFileSync(`${f_ROOT}/${f_RETURNS}`, f_RETURNS_TEXT);
  fs.writeFileSync(`${f_ROOT}/${f_THIRD}`, f_THIRD_TEXT);
  const baseline = i_seedGitRepository(f_ROOT);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git: i_gitFace(f_ROOT, baseline) };
}

// 私有：模拟「别的条目收口合入 dev」——在项目根（检出 dev）写入新版本并用真实 Git 命令提交。
function f_changeOnDev(git, file, text) {
  fs.writeFileSync(`${f_ROOT}/${file}`, text);
  const added = git.i_run(['add', '--', file]);
  assert.equal(added.status, 0, `夹具暂存失败：${added.stderr}`);
  const committed = git.i_run(['commit', '-m', 'test: 别的条目调整用例 REQ-20261126-001']);
  assert.equal(committed.status, 0, `夹具提交失败：${committed.stderr}`);
  return git.i_run(['rev-parse', 'HEAD']).stdout.trim();
}

// 私有：模拟「别的条目从 dev 删除测试文件」——真实 git rm 后提交。
function f_deleteOnDev(git, file) {
  const removed = git.i_run(['rm', '--', file]);
  assert.equal(removed.status, 0, `夹具删除失败：${removed.stderr}`);
  const committed = git.i_run(['commit', '-m', 'test: 别的条目删除用例文件 REQ-20261126-001']);
  assert.equal(committed.status, 0, `夹具提交失败：${committed.stderr}`);
  return git.i_run(['rev-parse', 'HEAD']).stdout.trim();
}

// 私有：读取公开详情返回的工作区路径。
async function f_path(agent) {
  return (await agent.json(['show', f_ID])).worktree?.path;
}

// 私有：给开发提交手工报告。
function f_report(agent) {
  return agent.run(['report', f_ID, '--summary', '核查坏条目后上报', '--by', 'worker']);
}

// 私有：dev 当前版本里的文件原文。
function f_devText(git, file) {
  return git.i_run(['show', `dev:${file}`]).stdout;
}

// 私有：留存清单里某文件的条目。
function f_baselineEntry(record, rel) {
  return record.files ? record.files[rel] : undefined;
}

/**
 * 场景：SC-01 留存时就不存在的测试文件条目不构成基准损坏。
 * 输入：【文件】认领后在工作区暂存删除退货测试（不提交）；【命令】交回分析、完成分析、重新认领（按当前工作区重新留存）、上报。
 * 预期：基准里退货条目记为「留存时不存在」，上报成功不拦，条目标记待测试；库存对照不受影响。
 * 单号：BUG-20261129-001。
 */
test('SC-01 留存时就不存在的文件条目不拦下上报', async function testMissingBaselineEntryDoesNotBlockReport(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock')]);
  // 输入：第一轮认领留存两份文件；交回分析并完成一轮分析（重新认领时按当前工作区重新留存）。
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  assert.equal(fs.readFileSync(`${worktree}/${f_RETURNS}`, 'utf8'), f_RETURNS_TEXT, '认领时退货文件应在工作区（输入前置）');
  await agent.call(['return-analysis', f_ID, '--reason', '退货口径需重新核对', '--by', 'worker']);
  // REQ-20261201-012：loop 世界领取即开一轮，不再有 refine create。
  const refine = await agent.json(['refine', 'next', '--by', 'analyst']);
  fs.appendFileSync(`${refine.itemDir}/test-cases.md`, '\n重新核对后库存口径不变，仅补充说明。\n');
  await agent.call(['refine', 'done', refine.runId, '--summary', '补充核对说明']);
  // 输入：重新认领前在工作区暂存删除退货文件（留存时该文件已不在磁盘上）。
  fs.rmSync(`${worktree}/${f_RETURNS}`);
  const staged = git.i_run(['-C', worktree, 'add', '--', f_RETURNS]);
  assert.equal(staged.status, 0, `夹具暂存删除失败：${staged.stderr}`);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const record = JSON.parse(fs.readFileSync(f_BASELINE, 'utf8'));
  const stockEntry = f_baselineEntry(record, f_TEST);
  const returnsEntry = f_baselineEntry(record, f_RETURNS);
  assert.match(String(stockEntry?.object || ''), /^[0-9a-f]{40}$/, '库存文件应有留存内容（输入前置）');
  assert.equal(returnsEntry?.object, undefined, '退货文件不应有留存内容（输入前置：留存时就不存在）');
  assert.match(String(returnsEntry?.missing || ''), /ENOENT/, '退货文件应记为留存时读不到（输入前置）');
  const statusBefore = fs.readFileSync(f_STATUS, 'utf8');

  // 预期 1：单个「留存时不存在」条目不得把整份基准判为损坏，上报应成功。
  const reported = await f_report(agent);
  assert.equal(reported.code, 0, `留存时就不存在的测试文件不应拦下上报：${reported.out}${reported.err}`);
  assert.doesNotMatch(reported.out + reported.err, /用例保护检查未通过/, '上报反馈不应出现用例保护拦截');
  assert.doesNotMatch(reported.out + reported.err, /未能留存|基准不可用/, '上报反馈不应把留存时不存在当成留存失败');

  // 预期 2：上报成功后条目标记待测试，基准清单文件本身不被改写。
  assert.equal(typeof JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).agentCompletedAt, 'string', '上报成功后才应标记待测试');
  assert.notEqual(fs.readFileSync(f_STATUS, 'utf8'), statusBefore, '上报成功应更新条目状态记录');
  const recordAfter = JSON.parse(fs.readFileSync(f_BASELINE, 'utf8'));
  assert.equal(f_baselineEntry(recordAfter, f_RETURNS)?.object, undefined, '检查不得擅自给留存时就不存在的文件补拍内容');
});

/**
 * 场景：SC-02 重排周期同步 dev 后，dev 上已删除文件的陈旧条目被清理。
 * 输入：【命令】认领、退回已计划；【Git】别的条目在 dev 修改库存文件并删除第三仓文件；【命令】重新认领并上报。
 * 预期：重新认领后基准不再含第三仓条目，上报成功；dev 上第三仓保持删除、库存保持 dev 版本。
 * 单号：BUG-20261129-001。
 */
test('SC-02 同步 dev 后清理已删除文件的陈旧条目', async function testRequeueSyncDropsDevDeletedStaleEntry(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock'), f_ref(f_THIRD, 'testThird')]);
  // 输入：第一轮认领留存三份文件；退回已计划后别的条目在 dev 修改库存并删除第三仓。
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  await i_createHumanTerminal({ projectRoot: f_ROOT }).call(['status', f_ID, 'planned']);
  f_changeOnDev(git, f_TEST, f_STOCK_DEV);
  f_deleteOnDev(git, f_THIRD);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  assert.equal(await f_path(agent), worktree, '重新认领应复用原工作区');
  assert.equal(fs.existsSync(`${worktree}/${f_THIRD}`), false, '同步 dev 后工作区应删除第三仓文件（输入前置）');
  assert.equal(fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8'), f_STOCK_DEV, '同步 dev 后库存文件应为 dev 版本（输入前置）');
  const record = JSON.parse(fs.readFileSync(f_BASELINE, 'utf8'));
  assert.equal(f_baselineEntry(record, f_THIRD), undefined, 'dev 上已删除的第三仓文件应从对照基准清理（当前未清理，预期红灯）');
  assert.match(String(f_baselineEntry(record, f_TEST)?.object || ''), /^[0-9a-f]{40}$/, '库存文件应留有 dev 版本的对照（输入前置）');

  // 预期 1：陈旧条目清理后上报不应被「已删除的用例」误拦。
  const reported = await f_report(agent);
  assert.equal(reported.code, 0, `dev 删除带入的文件不应拦下上报：${reported.out}${reported.err}`);
  assert.doesNotMatch(reported.out + reported.err, /用例保护检查未通过|核对第三仓/, '上报反馈不应把 dev 删除的第三仓用例列为本单改动');

  // 预期 2：dev 保持别的条目留下的状态，上报成功后条目标记待测试。
  assert.notEqual(git.i_run(['show', `dev:${f_THIRD}`]).status, 0, 'dev 应保持第三仓文件的删除状态');
  assert.equal(f_devText(git, f_TEST), f_STOCK_DEV, 'dev 的库存文件应保持别的条目合入的版本');
  assert.equal(typeof JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).agentCompletedAt, 'string', '上报成功后才应标记待测试');
});

/**
 * 场景：SC-03 陈旧条目清理不包庇本单改动：dev 删除第三仓与本单改库存并存时只拦本单改动。
 * 输入：【文件】认领后本单改库存已确认用例、退回已计划；【Git】别的条目在 dev 删除第三仓文件；【命令】重新认领并上报。
 * 预期：上报仍被拦但只点名库存用例，不点名第三仓；状态与 dev 均不变；恢复留存版本后可上报。
 * 单号：BUG-20261129-001。
 */
test('SC-03 陈旧条目清理不包庇本单改动的已确认用例', async function testStaleEntryCleanupDoesNotShieldOwnCaseChange(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock'), f_ref(f_THIRD, 'testThird')]);
  // 输入：本单在第一轮改库存已确认用例后退回；期间别的条目在 dev 删除第三仓文件。
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  fs.writeFileSync(`${worktree}/${f_TEST}`, f_STOCK_OWN);
  await i_createHumanTerminal({ projectRoot: f_ROOT }).call(['status', f_ID, 'planned']);
  f_deleteOnDev(git, f_THIRD);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  assert.equal(fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8'), f_STOCK_OWN, '本单改动应仍留在工作区（输入前置）');
  assert.equal(fs.existsSync(`${worktree}/${f_THIRD}`), false, '第三仓文件应随 dev 同步从工作区删除（输入前置）');
  const statusBefore = fs.readFileSync(f_STATUS, 'utf8');
  const blocked = await f_report(agent);
  const feedback = blocked.out + blocked.err;

  // 预期 1：本单自己改的已确认用例仍被拦下，反馈只点名库存用例。
  assert.notEqual(blocked.code, 0, '本单改动的已确认用例仍应拦下上报（保护语义不回归）');
  assert.ok(feedback.includes(f_TEST) && feedback.includes('核对库存'), '拦截反馈应点名本单改动的库存文件与用例');
  assert.equal(feedback.includes(f_THIRD) || feedback.includes('核对第三仓'), false, `dev 删除的第三仓文件不得列为本单删除的用例（当前误列，预期红灯）：${feedback}`);
  assert.match(feedback, /恢复[\s\S]*上报|交回[\s\S]*分析/, '拦截反馈应保留两条处理路径');

  // 预期 2：被拦下时状态与 dev 均不变，dev 只保留别的条目的删除提交。
  assert.equal(fs.readFileSync(f_STATUS, 'utf8'), statusBefore, '被拦下不得改变条目状态');
  assert.equal(git.i_log().length, 1, 'dev 只应有别的条目删除第三仓文件的那一次提交');
  assert.notEqual(git.i_run(['show', `dev:${f_THIRD}`]).status, 0, 'dev 应保持第三仓文件的删除状态');

  // 预期 3：恢复库存文件的留存版本后可正常上报，dev 的库存文件保持本单恢复的版本。
  fs.writeFileSync(`${worktree}/${f_TEST}`, f_STOCK);
  const retry = await f_report(agent);
  assert.equal(retry.code, 0, `恢复留存版本后应能正常上报：${retry.err}`);
  assert.equal(f_devText(git, f_TEST), f_STOCK, '收口后 dev 的库存文件应是恢复出的留存版本');
});

// ---------- 开发阶段护栏用例（SC-04 起）：修复不得放宽保护，也不得误清理仍需对照的条目 ----------

// 私有：读取当前落盘的基线清单记录（独立于命令回显的落盘事实）。
function f_readBaseline() {
  return JSON.parse(fs.readFileSync(f_BASELINE, 'utf8'));
}

// 私有：留存内容对象在运行数据目录里的落盘路径。
function f_objectPath(hash) {
  return `${f_OBJECTS}/${hash.slice(0, 2)}/${hash}`;
}

// 私有：走一轮只补充文档说明的分析——returned 为真时先交回分析，再完善领取、追加一行说明、完成回执。
async function f_refineDocsOnly(agent, { returned = true } = {}) {
  if (returned) await agent.call(['return-analysis', f_ID, '--reason', '口径需重新核对', '--by', 'worker']);
  // REQ-20261201-012：loop 世界领取即开一轮，不再有 refine create。
  const refine = await agent.json(['refine', 'next', '--by', 'analyst']);
  fs.appendFileSync(`${refine.itemDir}/test-cases.md`, '\n重新核对后口径不变，仅补充说明。\n');
  await agent.call(['refine', 'done', refine.runId, '--summary', '补充核对说明']);
  return refine;
}

// 私有：在条目工作区里把一个文件暂存删除（文件从磁盘拿掉、删除进入索引、不提交）。
function f_stageDeletion(git, worktree, file) {
  fs.rmSync(`${worktree}/${file}`);
  const staged = git.i_run(['-C', worktree, 'add', '--', file]);
  assert.equal(staged.status, 0, `夹具暂存删除失败：${staged.stderr}`);
}

// 私有：在条目工作区里用真实 Git 命令提交一个文件（模拟产出已经提交到工作分支）。
function f_commitInWorktree(git, worktree, file, text, subject) {
  fs.writeFileSync(`${worktree}/${file}`, text);
  const added = git.i_run(['-C', worktree, 'add', '--', file]);
  assert.equal(added.status, 0, `夹具暂存失败：${added.stderr}`);
  const committed = git.i_run(['-C', worktree, 'commit', '-m', subject]);
  assert.equal(committed.status, 0, `夹具提交失败：${committed.stderr}`);
}

// 私有：在 dev 上提交一个文件的新内容（模拟别的条目合入 dev），提交说明由调用方给出。
function f_commitOnDev(git, file, text, subject) {
  fs.writeFileSync(`${f_ROOT}/${file}`, text);
  const added = git.i_run(['add', '--', file]);
  assert.equal(added.status, 0, `夹具暂存失败：${added.stderr}`);
  const committed = git.i_run(['commit', '-m', subject]);
  assert.equal(committed.status, 0, `夹具提交失败：${committed.stderr}`);
}

/**
 * 场景：SC-04 留存时就不存在的文件后来又出现在工作区，其中的用例按开发新增对待。
 * 输入：【命令】认领、交回分析并完成一轮分析、暂存删除退货测试后重新认领；【文件】把退货测试文件按最初的内容写回工作区；【命令】上报。
 * 预期：保护检查按「认领时无此文件、现有用例全部新增」对照并通过（不是解析失败、也不是未校验），上报成功。
 * 单号：BUG-20261129-001。
 */
test('SC-04 留存时就不存在的文件后来出现时按新增用例对待', async function testAbsentEntryTreatsLateFileAsNewCases(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock')]);
  // 输入：第一轮认领后交回分析并完成一轮分析；重新认领前在工作区暂存删除退货测试文件。
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  await f_refineDocsOnly(agent);
  f_stageDeletion(git, worktree, f_RETURNS);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  assert.match(String(f_baselineEntry(f_readBaseline(), f_RETURNS)?.missing || ''), /ENOENT/, '退货条目应记为留存时读不到（输入前置）');

  // 输入：留存时就不存在的文件后来又出现，内容与最初认领时一模一样（里面的用例曾是被保护的已确认用例）。
  fs.writeFileSync(`${worktree}/${f_RETURNS}`, f_RETURNS_TEXT);
  const reported = await f_report(agent);
  const feedback = reported.out + reported.err;

  // 预期：按「认领时无此文件」对照，现有用例全部算新增；检查结论是通过，上报成功。
  assert.equal(reported.code, 0, `后来才出现的文件不应按基准不可用或解析失败拦下上报：${feedback}`);
  assert.doesNotMatch(feedback, /用例保护检查未通过|基准不可用|未能留存/, '上报反馈不应把留存时不存在当成留存失败');
  assert.doesNotMatch(feedback, /未校验用例是否被改动/, '后来出现的文件应直接按新增用例放行，不应落成「无法按用例区分」的未校验');
  assert.equal(typeof JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).agentCompletedAt, 'string', '上报成功后才应标记待测试');
});

/**
 * 场景：SC-05 留存内容对象丢失（真正的留存失败，不是文件不存在）仍拦下上报。
 * 输入：【命令】认领；【文件】删掉库存文件留存的内容对象；【命令】上报；写回该对象后再次上报。
 * 预期：上报被拦并说明「已丢失或损坏」，状态、锁、报告与 dev 都不变；对象恢复后可上报。
 * 单号：BUG-20261129-001。
 */
test('SC-05 留存内容对象丢失仍拦下上报', async function testLostContentObjectStillBlocksReport(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock')]);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  const hash = f_readBaseline().files[f_TEST]?.object;
  assert.match(String(hash), f_IS_HASH, '库存文件应有留存内容（输入前置）');
  // 输入：留存的内容对象从运行数据目录丢失。
  fs.rmSync(f_objectPath(hash));
  const statusBefore = fs.readFileSync(f_STATUS, 'utf8');
  const lockFile = `${f_BOARD}/runtime/.locks/${f_ID}.lock`;
  const lockBefore = fs.readFileSync(lockFile, 'utf8');
  const blocked = await f_report(agent);
  const feedback = blocked.out + blocked.err;

  // 预期 1：内容对象丢失仍按基准不可用拦下，并点名该文件。
  assert.notEqual(blocked.code, 0, '留存内容丢失不得当作「留存时不存在」放行');
  assert.match(feedback, /用例对照基准不可用/, '拦截反馈应说明用例对照基准不可用');
  assert.match(feedback, /已丢失或损坏/, '拦截反馈应说明留存内容已丢失或损坏');
  assert.ok(feedback.includes(f_TEST), `拦截反馈应点名内容丢失的文件：${feedback}`);

  // 预期 2：被拦下时不写报告、不改状态、不动认领锁、不自动提交、不改写工作区文件。
  assert.equal(fs.existsSync(`${worktree}/${f_ITEM}/test-report.md`), false, '被拦下时不得生成测试报告');
  assert.equal(fs.readFileSync(f_STATUS, 'utf8'), statusBefore, '被拦下不得改变条目状态');
  assert.equal(fs.readFileSync(lockFile, 'utf8'), lockBefore, '被拦下后开发者应可用同一认领锁重试');
  assert.equal(git.i_log().length, 0, '被拦下时 dev 不得新增收口提交');
  assert.equal(fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8'), f_STOCK, '检查不得改写工作区的测试文件');

  // 预期 3：内容对象恢复后可正常上报。
  fs.writeFileSync(f_objectPath(hash), f_STOCK);
  const retry = await f_report(agent);
  assert.equal(retry.code, 0, `留存内容恢复后应能正常上报：${retry.out}${retry.err}`);
});

/**
 * 场景：SC-06 留存失败的原因不是「文件不存在」（认领留存时读取被拒），仍按基准不可用拦下上报。
 * 输入：【命令】认领；【文件】把清单里的库存条目改成留存失败时写下的形态（读不到的原因为权限错误、没有留存内容）；【命令】上报。
 * 预期：上报被拦并说明「未能留存」、点名该文件，状态与 dev 不变。
 * 单号：BUG-20261129-001。
 */
test('SC-06 留存失败不是文件不存在时仍按基准不可用拦下', async function testNonAbsentRetainFailureStillBlocksReport(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock')]);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  const record = f_readBaseline();
  assert.match(String(record.files[f_TEST]?.object || ''), f_IS_HASH, '认领时库存文件应有留存内容（输入前置）');
  // 输入：库存条目变成留存失败的形态——读不到的原因是权限错误（EACCES），不是文件不存在。
  //（这类失败没法经真实入口稳定复现：认领那一刻给测试文件注入读取错误，会让认领里的 Git 状态
  // 快照一并失败、认领直接不留存；所以直接改写清单条目，模拟留存时读取被拒。）
  record.files[f_TEST] = { missing: '无法读取（EACCES）' };
  fs.writeFileSync(f_BASELINE, JSON.stringify(record));
  const statusBefore = fs.readFileSync(f_STATUS, 'utf8');
  const blocked = await f_report(agent);
  const feedback = blocked.out + blocked.err;

  // 预期：留存失败仍按基准不可用拦下上报，提示点名该文件；状态与 dev 不变，工作区文件不被改写。
  assert.notEqual(blocked.code, 0, '读取被拒造成的留存失败不得当作「留存时不存在」放行');
  assert.match(feedback, /用例对照基准不可用/, '拦截反馈应说明用例对照基准不可用');
  assert.match(feedback, /未能留存/, '拦截反馈应说明开发开始内容未能留存');
  assert.ok(feedback.includes(f_TEST), `拦截反馈应点名留存失败的文件：${feedback}`);
  assert.equal(fs.readFileSync(f_STATUS, 'utf8'), statusBefore, '被拦下不得改变条目状态');
  assert.equal(git.i_log().length, 0, '被拦下时 dev 不得新增收口提交');
  assert.equal(fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8'), f_STOCK, '检查不得改写工作区的测试文件');
});

/**
 * 场景：SC-07 同步清理不移除本单自己删除、目标分支仍保留的测试文件条目。
 * 输入：【文件】认领后在工作区删掉退货测试文件（不暂存）；【命令】退回已计划；【Git】别的条目在 dev 删除第三仓文件；【命令】重新认领并上报；写回退货文件后再上报。
 * 预期：重新认领后第三仓条目已清理、退货条目仍在；上报被拦且点名退货用例、不点名第三仓；恢复后可上报。
 * 单号：BUG-20261129-001。
 */
test('SC-07 同步清理不移除本单自己删除、目标分支仍保留的文件条目', async function testOwnDeletionOfDevKeptFileIsNotCleaned(t) {
  // 第三仓文件只作为对照基准里的样本、不登记进用例文档（它会被 dev 删除，登记着它会让收口验证无法进行）。
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock')]);
  // 输入：本单在工作区删了退货测试文件后退回已计划；期间别的条目在 dev 删除第三仓文件。
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  fs.rmSync(`${worktree}/${f_RETURNS}`);
  await i_createHumanTerminal({ projectRoot: f_ROOT }).call(['status', f_ID, 'planned']);
  f_deleteOnDev(git, f_THIRD);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const record = f_readBaseline();
  assert.equal(f_baselineEntry(record, f_THIRD), undefined, 'dev 上已删除的第三仓文件应从对照基准清理（输入前置）');
  assert.match(String(f_baselineEntry(record, f_RETURNS)?.object || ''), f_IS_HASH, '本单自己删、dev 仍保留的退货文件必须留有对照版本');
  assert.equal(fs.existsSync(`${worktree}/${f_RETURNS}`), false, '本单删除的退货文件应仍不在工作区（输入前置）');
  const statusBefore = fs.readFileSync(f_STATUS, 'utf8');
  const blocked = await f_report(agent);
  const feedback = blocked.out + blocked.err;

  // 预期 1：本单自己删的已确认用例仍被拦下，反馈只点名退货文件与用例。
  assert.notEqual(blocked.code, 0, '本单自己删除已确认用例文件仍应拦下上报（保护语义不回归）');
  assert.ok(feedback.includes(f_RETURNS) && feedback.includes('核对退货'), `拦截反馈应点名本单删除的退货文件与用例：${feedback}`);
  assert.equal(feedback.includes(f_THIRD) || feedback.includes('核对第三仓'), false, `dev 删除的第三仓文件不得列为本单删除的用例：${feedback}`);
  assert.equal(fs.readFileSync(f_STATUS, 'utf8'), statusBefore, '被拦下不得改变条目状态');

  // 预期 2：恢复退货文件后可正常上报。
  fs.writeFileSync(`${worktree}/${f_RETURNS}`, f_RETURNS_TEXT);
  const retry = await f_report(agent);
  assert.equal(retry.code, 0, `恢复退货文件后应能正常上报：${retry.out}${retry.err}`);
  assert.equal(f_devText(git, f_RETURNS), f_RETURNS_TEXT, '收口后 dev 的退货文件应保持原版本');
});

/**
 * 场景：SC-08 同步清理不移除只存在于本单工作分支、目标分支上从来没有的用例文件条目。
 * 输入：【命令】认领、完成一轮分析；【Git】分析阶段产出的用例文件提交到工作分支（dev 上没有）；【命令】重新认领（按当前工作区重新留存）、退回已计划；【Git】别的条目在 dev 删除第三仓文件；【命令】重新认领并上报；恢复后再上报。
 * 预期：重新认领后该文件的对照版本仍在清单里；本单改它的已确认用例仍被拦下；恢复后可上报，该文件随收口进入 dev。
 * 单号：BUG-20261129-001。
 */
test('SC-08 同步清理不移除只在本单工作分支上的用例文件条目', async function testBranchOnlyTestFileEntryIsNotCleaned(t) {
  // 第三仓文件只作为对照基准里的样本、不登记进用例文档：它会被 dev 删除，登记着它会让收口验证无法进行。
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock')]);
  // 输入：完成一轮分析后，把分析阶段产出的用例文件提交到工作分支（dev 上没有这个文件）。
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  await f_refineDocsOnly(agent);
  f_commitInWorktree(git, worktree, f_OWN, f_OWN_TEXT, 'test: 分析阶段产出的用例');
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const retained = f_readBaseline().files[f_OWN]?.object;
  assert.match(String(retained), f_IS_HASH, '重新认领应给只在工作分支上的用例文件留存对照版本（输入前置）');
  assert.notEqual(git.i_run(['show', `dev:${f_OWN}`]).status, 0, '该用例文件不应在 dev 上（输入前置）');

  // 输入：退回已计划后别的条目在 dev 删除第三仓文件，重新认领同步 dev。
  await i_createHumanTerminal({ projectRoot: f_ROOT }).call(['status', f_ID, 'planned']);
  f_deleteOnDev(git, f_THIRD);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const record = f_readBaseline();
  assert.equal(f_baselineEntry(record, f_THIRD), undefined, 'dev 上已删除的第三仓文件应从对照基准清理（输入前置）');
  assert.equal(f_baselineEntry(record, f_OWN)?.object, retained, '目标分支上从来没有、工作区里仍存在的用例文件，对照版本不得被同步清理');
  assert.equal(fs.readFileSync(`${worktree}/${f_OWN}`, 'utf8'), f_OWN_TEXT, '该用例文件应仍在工作区（输入前置）');

  // 预期 1：本单改动它的已确认用例仍被拦下并点名。
  fs.writeFileSync(`${worktree}/${f_OWN}`, f_OWN_CHANGED);
  const blocked = await f_report(agent);
  const feedback = blocked.out + blocked.err;
  assert.notEqual(blocked.code, 0, '改动工作分支独有用例文件里的已确认用例仍应拦下上报');
  assert.ok(feedback.includes(f_OWN) && feedback.includes('核对自检'), `拦截反馈应点名被改动的用例文件与用例：${feedback}`);
  assert.equal(feedback.includes(f_THIRD) || feedback.includes('核对第三仓'), false, `dev 删除的第三仓文件不得列为本单删除的用例：${feedback}`);

  // 预期 2：恢复后可正常上报，dev 上出现该用例文件的原始版本。
  fs.writeFileSync(`${worktree}/${f_OWN}`, f_OWN_TEXT);
  const retry = await f_report(agent);
  assert.equal(retry.code, 0, `恢复后应能正常上报：${retry.out}${retry.err}`);
  assert.equal(f_devText(git, f_OWN), f_OWN_TEXT, '收口后 dev 的该用例文件应是恢复出的原始版本');
});

/**
 * 场景：SC-09 干净周期里「留存时不存在」的条目不让用例登记检查崩溃。
 * 输入：【命令】已接受的条目先完成一轮分析（工作区停放）后首次认领；认领前在停放的工作区暂存删除退货测试文件；【命令】试运行上报、正式上报。
 * 预期：首次认领留存的清单里退货条目记为读不到；试运行的登记检查通过、不报读取错误；正式上报成功。
 * 单号：BUG-20261129-001。
 */
test('SC-09 干净周期里留存时就不存在的条目不影响登记检查', async function testCleanCycleAbsentEntryDoesNotBreakRegistrationCheck(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock')]);
  // 输入：项目清单已引入 litenvi-node（用例登记检查的前提）；条目已接受，先完成一轮分析。
  f_commitOnDev(git, 'package.json', JSON.stringify({ name: 'test-baseline-stale', type: 'module', bin: { atb: 'scripts/atb.mjs' }, devDependencies: { 'litenvi-node': '0.1.0' } }), 'build: 项目引入 litenvi-node 依赖');
  fs.writeFileSync(f_STATUS, JSON.stringify({ ...JSON.parse(fs.readFileSync(f_STATUS, 'utf8')), status: 'accepted' }));
  const refine = await f_refineDocsOnly(agent, { returned: false });
  f_stageDeletion(git, refine.worktree.path, f_RETURNS);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  assert.equal(worktree, refine.worktree.path, '首次认领应复用分析停放的工作区（输入前置）');
  const record = f_readBaseline();
  assert.equal(record.state, 'ok', '首次认领应是干净周期（输入前置）');
  assert.match(String(f_baselineEntry(record, f_TEST)?.object || ''), f_IS_HASH, '库存文件应有留存内容（输入前置）');
  assert.match(String(f_baselineEntry(record, f_RETURNS)?.missing || ''), /ENOENT/, '退货条目应记为留存时读不到（输入前置）');

  // 预期 1：试运行只跑登记检查，暂存删除的文件没有用例可登记，检查通过而不是读取报错。
  const dryRun = await agent.run(['report', f_ID, '--dry-run']);
  assert.equal(dryRun.code, 0, `登记检查不应因留存时就不存在的文件而报错：${dryRun.out}${dryRun.err}`);
  assert.match(dryRun.out + dryRun.err, /用例登记检查通过/, `试运行应说明登记检查通过：${dryRun.out}${dryRun.err}`);

  // 预期 2：正式上报的保护检查与登记检查都通过。
  const reported = await f_report(agent);
  assert.equal(reported.code, 0, `干净周期里留存时就不存在的文件不应拦下上报：${reported.out}${reported.err}`);
  assert.doesNotMatch(reported.out + reported.err, /用例保护检查未通过|基准不可用|未能留存/, '上报反馈不应出现用例保护拦截');
  assert.equal(typeof JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).agentCompletedAt, 'string', '上报成功后才应标记待测试');
});
