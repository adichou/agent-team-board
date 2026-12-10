// BUG-20261205-001：上一轮收口合回成功后工作区目录与工作分支被清理，下一轮认领走「新建/重建」
// 分支（worktree.mjs i_ensureWorktreeForClaim），该分支不返回 baselineSync，重排周期沿用的用例
// 对照基线没有随目标分支刷新——dev 上他单改过的用例被误判为本单修改，上报被误拦。
// 命令经真实 atb 入口，工作区、测试源文件和 Git 走 lite 环境；「别的条目收口合入 dev」用真实
// Git 命令在内存仓库的 dev 上提交/删除；「重建路径」用上一轮真实上报收口后的自动清理触发
//（f_retryWorktreeCleanup 删除工作区目录、工作分支与工作区记录）。上报后的合回验证沿用项目
// 既有装配（t_defineUserCommand 遮蔽 node 同步面，见 baseline-presync-bug-20261201-006 与
// report-confirmed-cases-req-20261125-001）。
// REQ-20261210-002 修订（夹具构造口径）：上报收口真实合回 dev 后条目已合入，人工退回已计划被
// 新规格拦截（决定①，SC-2）——重排轮「条目回到已计划」改由夹具按人工退回的清理口径直接构造
//（f_seedPlannedForReclaim），被验证的重建认领基线校正行为不变。
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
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

const f_ROOT = '/mock/baseline-rebuild';
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'BUG-20261205-001';
const f_ITEM = `agent-team-board/data/bugs/${f_ID}`;
const f_BRANCH = `atb/${f_ID}`;
const f_TEST = 'scripts/tests/bin/agent/stock.test.mjs';
const f_RETURNS = 'scripts/tests/bin/agent/returns.test.mjs';
const f_THIRD = 'scripts/tests/bin/agent/third.test.mjs';
const f_STATUS = `${f_BOARD}/runtime/status/${f_ID}.json`;
const f_LOCK = `${f_BOARD}/runtime/.locks/${f_ID}.lock`;
const f_BASELINE = `${f_BOARD}/runtime/dispatch/baseline/items/${f_ID}.json`;
const f_IMPORTS = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n";
const f_STOCK = f_IMPORTS + "test('核对库存', function testStock() { assert.equal(stock, 3); });\nconst stock = 3;\n";
const f_RETURNS_TEXT = f_IMPORTS + "test('核对退货', function testReturns() { assert.equal(2 + 1, 3); });\n";
const f_THIRD_TEXT = f_IMPORTS + "test('核对第三仓', function testThird() { assert.equal(4 - 1, 3); });\n";
// dev 上别的条目合入后的库存、退货版本；本单在开发轮次里自己改的库存版本
const f_STOCK_DEV = f_IMPORTS + "test('核对库存', function testStock() { assert.equal(stock, 4); });\nconst stock = 4;\n";
const f_RETURNS_DEV = f_IMPORTS + "test('核对退货', function testReturns() { assert.equal(2 + 2, 4); });\n";
const f_STOCK_OWN = f_IMPORTS + "test('核对库存', function testStock() { assert.equal(stock, 5); });\nconst stock = 5;\n";
const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));

// 私有：登记引用块（分析阶段登记格式，与既有用例一致）。第三仓文件不登记：
// 它会随 dev 删除，登记着会让上报的「登记文件被 dev 删除」检查拦下合回。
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

// 私有：创建 Git 看板与认领时已有的样本测试；refs 决定条目用例文档登记哪些用例。
function f_world(t, refs) {
  fs.t_mock({ exclude: [f_REPO, f_LITENVI] });
  child.t_mock();
  t_installOs();
  t_installGit();
  f_installSyncNodeStub();
  t.after(() => { child.t_unmock(); fs.t_unmock(); });
  i_seedLedgerItem(f_ROOT, { id: f_ID, type: 'bug', title: '重建认领后基线未校正' });
  fs.mkdirSync(`${f_BOARD}/runtime/tasks`, { recursive: true });
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ name: 'test-baseline-rebuild', type: 'module', bin: { atb: 'scripts/atb.mjs' } }));
  fs.writeFileSync(`${f_ROOT}/${f_ITEM}/README.md`, `# ${f_ID} 重建认领后基线未校正\n\n## 问题现象\n\n重建认领后上报被已确认用例保护误拦。\n\n## 复现步骤\n\n认领、上报收口合回、他单改 dev 用例、退回已计划、重建认领、上报。\n\n## 预期行为\n\ndev 带入的用例改动不算本单改动，本单真实改动仍被拦。\n`);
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
  const committed = git.i_run(['commit', '-m', 'test: 别的条目调整用例 BUG-20261204-004']);
  assert.equal(committed.status, 0, `夹具提交失败：${committed.stderr}`);
  return git.i_run(['rev-parse', 'HEAD']).stdout.trim();
}

// 私有：模拟「别的条目从 dev 删除测试文件」——真实 git rm 后提交。
function f_deleteOnDev(git, file) {
  const removed = git.i_run(['rm', '--', file]);
  assert.equal(removed.status, 0, `夹具删除失败：${removed.stderr}`);
  const committed = git.i_run(['commit', '-m', 'test: 别的条目删除用例文件 BUG-20261129-001']);
  assert.equal(committed.status, 0, `夹具提交失败：${committed.stderr}`);
  return git.i_run(['rev-parse', 'HEAD']).stdout.trim();
}

// 私有：读取公开详情返回的工作区路径。
async function f_path(agent) {
  return (await agent.json(['show', f_ID])).worktree?.path;
}

// 私有：给开发提交手工报告。
function f_report(agent) {
  return agent.run(['report', f_ID, '--summary', '核对重建认领基线校正后上报', '--by', 'worker']);
}

// 私有：dev 当前版本里的文件原文。
function f_devText(git, file) {
  return git.i_run(['show', `dev:${file}`]).stdout;
}

// 私有：留存清单里某文件的条目。
function f_baselineEntry(record, rel) {
  return record.files ? record.files[rel] : undefined;
}

// 私有：文本的内容对象哈希（与留存清单里的对象哈希同一算法）。
function f_hash(text) {
  return crypto.createHash('sha1').update(text).digest('hex');
}

// 私有：读取当前落盘的基线清单记录（独立于命令回显的落盘事实）。
function f_readBaseline() {
  return JSON.parse(fs.readFileSync(f_BASELINE, 'utf8'));
}

// 私有：把条目构造回已计划现场，代替人工退回已计划（REQ-20261210-002 修订）。
// 上一轮上报收口已真实合回 dev 并留下 phase=committed 合回账本，人工退回已计划被新规格拦截
//（决定①，SC-2）；被验证的重建认领基线校正不依赖这次人工流转本身，条目回到已计划的现场由
// 夹具按人工退回的清理口径直接构造：状态流转留痕、清空认领人与上报标记、删除认领锁。
function f_seedPlannedForReclaim() {
  const st = JSON.parse(fs.readFileSync(f_STATUS, 'utf8'));
  const history = Array.isArray(st.history) ? st.history : [];
  history.push({
    at: new Date().toISOString(),
    from: 'in-progress',
    to: 'planned',
    by: 'fixture',
    note: '夹具构造人工退回已计划现场（新规格下已合入条目的人工退回被拦截，REQ-20261210-002）',
  });
  fs.writeFileSync(f_STATUS, JSON.stringify({
    ...st,
    status: 'planned',
    owner: null,
    agentCompletedAt: null,
    updatedAt: new Date().toISOString(),
    history,
  }, null, 2));
  fs.rmSync(f_LOCK, { force: true });
}

// 私有：完整走完第一轮「认领 → 上报收口合回 → 条目回到已计划」，并核验工作区目录与工作分支
// 已随收口清理删除——下一轮认领必然走「新建/重建」分支。返回第一轮的工作区路径。
async function f_roundOneAndReopen(agent, git) {
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  assert.equal(typeof worktree, 'string', '第一轮认领应创建工作区');
  await agent.call(['report', f_ID, '--summary', '第一轮上报收口', '--by', 'worker']);
  assert.equal(fs.existsSync(worktree), false, `收口合回后工作区目录应已被清理（重建路径输入前置）：${worktree}`);
  assert.notEqual(git.i_run(['rev-parse', '--verify', '--quiet', `refs/heads/${f_BRANCH}`]).status, 0, '收口合回后工作分支应已被删除（重建路径输入前置）');
  f_seedPlannedForReclaim();
  return worktree;
}

/**
 * 场景：SC-01 重建认领后，dev 上别的条目改过的用例随目标分支校正，上报不再误拦（EXPECT-01）。
 * 输入：【命令】第一轮认领、上报收口合回（工作区被清理）、人工退回已计划；【Git】别的条目在 dev 修改库存文件；【命令】重新认领（重建工作区）、上报。
 * 预期：重建认领后库存条目换成 dev 版本的对照；上报成功不拦；条目标记待测试；dev 保持别的条目的版本。
 * 单号：BUG-20261205-001。
 */
test('SC-01 重建认领后 dev 带入的他单用例改动不算本单改动', async function testRebuildClaimRefreshesRequeuedBaseline(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock')]);
  // 输入：第一轮收口后工作区被清理；期间别的条目在 dev 修改库存文件；重建认领。
  const firstWorktree = await f_roundOneAndReopen(agent, git);
  f_changeOnDev(git, f_TEST, f_STOCK_DEV);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  assert.equal(worktree, firstWorktree, '重建认领应复用同一工作区路径');
  assert.equal(fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8'), f_STOCK_DEV, '重建认领应把 dev 最新版本带进工作区（输入前置：本单未改动该文件）');
  const record = f_readBaseline();
  assert.equal(record.state, 'requeued', '重建认领应延续重排周期口径（输入前置）');
  assert.equal(f_baselineEntry(record, f_TEST)?.object, f_hash(f_STOCK_DEV), '库存条目应换成 dev 版本的对照（当前重建分支未校正，预期红灯）');

  // 预期：dev 带入的修改不算本单改动，上报成功并标记待测试；dev 保持别的条目的版本。
  const reported = await f_report(agent);
  assert.equal(reported.code, 0, `dev 带入的用例改动不应拦下上报：${reported.out}${reported.err}`);
  assert.doesNotMatch(reported.out + reported.err, /用例保护检查未通过|核对库存/, '上报反馈不应把 dev 带入的用例改动列为本单改动，也不应再给「恢复到认领时的版本」指引');
  assert.equal(typeof JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).agentCompletedAt, 'string', '上报成功后才应标记待测试');
  assert.equal(f_devText(git, f_TEST), f_STOCK_DEV, 'dev 的库存文件应保持别的条目合入的版本');
});

/**
 * 场景：SC-02 重建认领后，dev 上被别的条目删除的用例文件条目移出基线清单（EXPECT-01）。
 * 输入：【命令】第一轮认领、上报收口合回、人工退回已计划；【Git】别的条目从 dev 删除第三仓文件；【命令】重新认领（重建工作区）、上报。
 * 预期：第三仓条目从清单移出，dev 未改动的库存、退货条目保持原对照；上报成功不误报本单删除。
 * 单号：BUG-20261205-001。
 */
test('SC-02 重建认领后 dev 已删除的用例文件条目移出基线清单', async function testRebuildClaimRemovesTargetDeletedBaselineEntry(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock'), f_ref(f_RETURNS, 'testReturns')]);
  // 输入：第一轮收口后工作区被清理；期间别的条目从 dev 删除第三仓文件；重建认领。
  await f_roundOneAndReopen(agent, git);
  f_deleteOnDev(git, f_THIRD);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  assert.equal(fs.existsSync(`${worktree}/${f_THIRD}`), false, '重建认领后第三仓文件应已不在工作区（输入前置：随 dev 删除）');
  const record = f_readBaseline();
  assert.equal(record.state, 'requeued', '重建认领应延续重排周期口径（输入前置）');
  assert.equal(f_baselineEntry(record, f_THIRD), undefined, 'dev 上已删除的第三仓条目应移出清单（当前重建分支未校正，预期红灯）');
  assert.equal(f_baselineEntry(record, f_TEST)?.object, f_hash(f_STOCK), 'dev 未改动的库存文件应保持原对照版本');
  assert.equal(f_baselineEntry(record, f_RETURNS)?.object, f_hash(f_RETURNS_TEXT), 'dev 未改动的退货文件应保持原对照版本');

  // 预期：删除随 dev 同步带入，不算本单删除，上报成功并标记待测试。
  const reported = await f_report(agent);
  assert.equal(reported.code, 0, `dev 带入的文件删除不应拦下上报：${reported.out}${reported.err}`);
  assert.doesNotMatch(reported.out + reported.err, /用例保护检查未通过/, '上报反馈不应把 dev 带入的删除列为本单改动');
  assert.equal(typeof JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).agentCompletedAt, 'string', '上报成功后才应标记待测试');
  assert.notEqual(git.i_run(['show', `dev:${f_THIRD}`]).status, 0, 'dev 应保持第三仓文件的删除状态');
});

/**
 * 场景：SC-03 重建认领后，本单真实改动已确认用例仍被拦，且反馈不误列 dev 带入的用例（EXPECT-02）。
 * 输入：【命令】第一轮认领、上报收口合回、人工退回已计划；【Git】别的条目在 dev 修改退货文件；【命令】重建认领后本单改库存用例、上报；恢复库存用例后再上报。
 * 预期：上报被拦且只点名库存用例、不点名退货用例；被拦时状态与 dev 不变；恢复后可上报。
 * 单号：BUG-20261205-001。
 */
test('SC-03 重建认领后基线校正不包庇本单改动的已确认用例', async function testRebuildRefreshDoesNotShieldOwnCaseChange(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock'), f_ref(f_RETURNS, 'testReturns')]);
  // 输入：第一轮收口后工作区被清理；期间别的条目在 dev 修改退货文件；重建认领后本单改库存用例。
  await f_roundOneAndReopen(agent, git);
  f_changeOnDev(git, f_RETURNS, f_RETURNS_DEV);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  assert.equal(fs.readFileSync(`${worktree}/${f_RETURNS}`, 'utf8'), f_RETURNS_DEV, '重建认领应把 dev 上退货文件的新版本带进工作区（输入前置）');
  assert.equal(fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8'), f_STOCK, '重建认领后库存文件应是认领时同款版本（输入前置）');
  fs.writeFileSync(`${worktree}/${f_TEST}`, f_STOCK_OWN);
  const statusBefore = fs.readFileSync(f_STATUS, 'utf8');
  const blocked = await f_report(agent);
  const feedback = blocked.out + blocked.err;

  // 预期 1：本单改动的已确认用例仍被拦下，反馈只点名库存用例，不点名 dev 带入改动的退货用例。
  assert.notEqual(blocked.code, 0, '本单改动的已确认用例仍应拦下上报（保护语义不回归）');
  assert.ok(feedback.includes(f_TEST) && feedback.includes('核对库存'), `拦截反馈应点名本单改动的库存文件与用例：${feedback}`);
  assert.equal(feedback.includes(f_RETURNS) || feedback.includes('核对退货'), false, `dev 带入改动的退货用例不得列为本单改动（当前误列，预期红灯）：${feedback}`);
  assert.match(feedback, /恢复[\s\S]*上报|交回[\s\S]*分析/, '拦截反馈应保留两条处理路径');

  // 预期 2：被拦下时状态与 dev 均不变，检查不得改写本单改动。
  assert.equal(fs.readFileSync(f_STATUS, 'utf8'), statusBefore, '被拦下不得改变条目状态');
  assert.equal(f_devText(git, f_TEST), f_STOCK, 'dev 的库存文件应保持原版本');
  assert.equal(f_devText(git, f_RETURNS), f_RETURNS_DEV, 'dev 的退货文件应保持别的条目合入的版本');
  assert.equal(fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8'), f_STOCK_OWN, '检查不得擅自改写库存文件');

  // 预期 3：恢复库存文件的认领时（校正后即 dev）版本后可正常上报。
  fs.writeFileSync(`${worktree}/${f_TEST}`, f_STOCK);
  const retry = await f_report(agent);
  assert.equal(retry.code, 0, `恢复认领时版本后应能正常上报（当前退货用例仍被误拦，预期红灯）：${retry.out}${retry.err}`);
  assert.doesNotMatch(retry.out + retry.err, /用例保护检查未通过/, `恢复后上报不应再被拦：${retry.out}${retry.err}`);
  assert.equal(typeof JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).agentCompletedAt, 'string', '上报成功后才应标记待测试');
});
