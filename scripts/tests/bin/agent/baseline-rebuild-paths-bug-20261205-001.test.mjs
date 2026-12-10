// BUG-20261205-001（QA 补路径分支）：重建认领分支接上基线校正后的边界与组合路径——工作分支残留提交被
// 硬重置、dev 改动 + 删除 + 本单改动同时出现、本单改动的正是 dev 改过的同一文件、连续多轮重建、
// 重建后重复认领。命令经真实 atb 入口，装配口径同 baseline-rebuild-bug-20261205-001.test.mjs。
// REQ-20261210-002 修订（夹具构造口径）：上报收口真实合回 dev 后条目已合入，人工退回已计划被
// 新规格拦截（决定①，SC-2）——重排轮「条目回到已计划」改由夹具按人工退回的清理口径直接构造
//（f_seedPlannedForReclaim），多轮重建中「工作区已清理」现场由夹具按收口清理后的形态构造
//（f_clearWorktreeScene），被验证的重建认领基线校正行为不变。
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

const f_ROOT = '/mock/baseline-rebuild-paths';
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'BUG-20261205-001';
const f_ITEM = `agent-team-board/data/bugs/${f_ID}`;
const f_BRANCH = `atb/${f_ID}`;
const f_TEST = 'scripts/tests/bin/agent/stock.test.mjs';
const f_RETURNS = 'scripts/tests/bin/agent/returns.test.mjs';
const f_THIRD = 'scripts/tests/bin/agent/third.test.mjs';
const f_FRESH = 'scripts/tests/bin/agent/fresh.test.mjs';
const f_RESIDUE = `${f_ROOT}/residue-wt`;
const f_STATUS = `${f_BOARD}/runtime/status/${f_ID}.json`;
const f_LOCK = `${f_BOARD}/runtime/.locks/${f_ID}.lock`;
const f_BASELINE = `${f_BOARD}/runtime/dispatch/baseline/items/${f_ID}.json`;
const f_IMPORTS = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n";
const f_STOCK = f_IMPORTS + "test('核对库存', function testStock() { assert.equal(stock, 3); });\nconst stock = 3;\n";
const f_RETURNS_TEXT = f_IMPORTS + "test('核对退货', function testReturns() { assert.equal(2 + 1, 3); });\n";
const f_THIRD_TEXT = f_IMPORTS + "test('核对第三仓', function testThird() { assert.equal(4 - 1, 3); });\n";
const f_FRESH_TEXT = f_IMPORTS + "test('核对新品', function testFresh() { assert.equal(1 + 1, 2); });\n";
// dev 上别的条目合入的版本（v2 / v3）；本单在开发轮次里自己改的版本
const f_STOCK_DEV = f_IMPORTS + "test('核对库存', function testStock() { assert.equal(stock, 4); });\nconst stock = 4;\n";
const f_STOCK_DEV3 = f_IMPORTS + "test('核对库存', function testStock() { assert.equal(stock, 6); });\nconst stock = 6;\n";
const f_STOCK_OWN = f_IMPORTS + "test('核对库存', function testStock() { assert.equal(stock, 5); });\nconst stock = 5;\n";
const f_RETURNS_OWN = f_IMPORTS + "test('核对退货', function testReturns() { assert.equal(2 + 3, 5); });\n";
const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));

// 私有：登记引用块（分析阶段登记格式，与既有用例一致）。第三仓、新品文件不登记：
// 第三仓会随 dev 删除，登记着会让上报的「登记文件被 dev 删除」检查拦下合回。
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
  fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ name: 'test-baseline-rebuild-paths', type: 'module', bin: { atb: 'scripts/atb.mjs' } }));
  fs.writeFileSync(`${f_ROOT}/${f_ITEM}/README.md`, `# ${f_ID} 重建认领后基线未校正\n\n## 问题现象\n\n重建认领后上报被已确认用例保护误拦。\n\n## 复现步骤\n\n认领、上报收口合回、他单改 dev 用例、退回已计划、重建认领、上报。\n\n## 预期行为\ndev 带入的用例改动不算本单改动，本单真实改动仍被拦。\n`);
  fs.writeFileSync(`${f_ROOT}/${f_ITEM}/test-cases.md`, refs.join(''));
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/agent`, { recursive: true });
  fs.writeFileSync(`${f_ROOT}/${f_TEST}`, f_STOCK);
  fs.writeFileSync(`${f_ROOT}/${f_RETURNS}`, f_RETURNS_TEXT);
  fs.writeFileSync(`${f_ROOT}/${f_THIRD}`, f_THIRD_TEXT);
  const baseline = i_seedGitRepository(f_ROOT);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git: i_gitFace(f_ROOT, baseline) };
}

// 私有：夹具 Git 命令，失败时保留 Git 报错。
function f_git(git, args) {
  const result = git.i_run(args);
  assert.equal(result.status, 0, `夹具 Git 命令失败：${args.join(' ')}\n${result.stderr}`);
  return result.stdout.trim();
}

// 私有：模拟「别的条目收口合入 dev」——在项目根（检出 dev）写入新版本并用真实 Git 命令提交。
function f_changeOnDev(git, file, text) {
  fs.writeFileSync(`${f_ROOT}/${file}`, text);
  f_git(git, ['add', '--', file]);
  f_git(git, ['commit', '-m', 'test: 别的条目调整用例 BUG-20261204-004']);
}

// 私有：模拟「别的条目从 dev 删除测试文件」——真实 git rm 后提交。
function f_deleteOnDev(git, file) {
  f_git(git, ['rm', '--', file]);
  f_git(git, ['commit', '-m', 'test: 别的条目删除用例文件 BUG-20261129-001']);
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

// 私有：按上一轮上报收口清理后的形态清掉工作区目录、工作分支与工作区记录，构造重建认领的
// 输入前置——下一轮认领必然走「新建/重建」分支（多轮重建用；首轮由收口自动清理，仍走断言核验）。
function f_clearWorktreeScene(git, worktree) {
  fs.rmSync(worktree, { recursive: true, force: true });
  // 与产品收口清理同一形态：update-ref -d <引用> <当前提交> 删工作分支；分支已被收口清理时幂等跳过
  const tip = git.i_run(['rev-parse', '--verify', '--quiet', `refs/heads/${f_BRANCH}`]);
  if (tip.status === 0) {
    const removed = git.i_run(['update-ref', '-d', `refs/heads/${f_BRANCH}`, tip.stdout.trim()]);
    assert.equal(removed.status, 0, `夹具清理工作分支失败：${removed.stderr}`);
  }
  fs.rmSync(`${f_BOARD}/runtime/workspaces/${f_ID}.json`, { force: true });
  assert.equal(fs.existsSync(worktree), false, `重建路径输入前置：工作区目录应已不存在：${worktree}`);
  assert.notEqual(git.i_run(['rev-parse', '--verify', '--quiet', `refs/heads/${f_BRANCH}`]).status, 0, '重建路径输入前置：工作分支应已不存在');
}

// 私有：完整走完一轮「认领 → 上报收口合回 → 条目回到已计划」，并核验工作区目录与工作分支
// 已随收口清理删除——下一轮认领必然走「新建/重建」分支。返回这一轮的工作区路径。
async function f_roundAndReopen(agent, git) {
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  assert.equal(typeof worktree, 'string', '认领应创建工作区');
  await agent.call(['report', f_ID, '--summary', '上一轮上报收口', '--by', 'worker']);
  assert.equal(fs.existsSync(worktree), false, `收口合回后工作区目录应已被清理（重建路径输入前置）：${worktree}`);
  assert.notEqual(git.i_run(['rev-parse', '--verify', '--quiet', `refs/heads/${f_BRANCH}`]).status, 0, '收口合回后工作分支应已被删除（重建路径输入前置）');
  f_seedPlannedForReclaim();
  return worktree;
}

/**
 * 场景：SC-04 工作区目录已清理但工作分支残留（带未合入提交）时重建认领，硬重置后基线按 dev 校正（EXPECT-01）。
 * 输入：【命令】第一轮认领、上报收口、退回已计划；【Git】别的条目在 dev 修改库存文件；工作分支残留且其上多一笔改退货文件的提交，工作区目录不存在；【命令】重新认领、上报。
 * 预期：残留提交被硬重置丢弃，工作区文件均为 dev 版本；库存、退货条目都换成 dev 版本对照；上报成功并标记待测试；dev 不变。
 * 单号：BUG-20261205-001。
 */
test('SC-04 工作分支残留提交时重建认领，基线仍按 dev 校正', async function testRebuildClaimWithResidualBranchCorrectsBaseline(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock'), f_ref(f_RETURNS, 'testReturns')]);
  // 输入：第一轮收口后目录与分支被清理；别的条目在 dev 修改库存文件；再模拟「清理时分支残留」——
  // 工作分支上多一笔改退货文件的提交，工作区目录不存在。
  const firstWorktree = await f_roundAndReopen(agent, git);
  f_changeOnDev(git, f_TEST, f_STOCK_DEV);
  const devTip = f_git(git, ['rev-parse', 'dev']);
  f_git(git, ['branch', f_BRANCH, 'dev']);
  f_git(git, ['worktree', 'add', f_RESIDUE, f_BRANCH]);
  fs.writeFileSync(`${f_RESIDUE}/${f_RETURNS}`, f_RETURNS_OWN);
  const residueAdd = child.spawnSync('git', ['add', '--', f_RETURNS], { cwd: f_RESIDUE, encoding: 'utf8' });
  assert.equal(residueAdd.status, 0, `残留暂存失败：${residueAdd.stderr}`);
  // 残留提交必须在残留工作区的目录里提交（i_gitFace 固定在项目根执行）。
  const residue = child.spawnSync('git', ['commit', '-m', 'test: 残留提交 BUG-20261204-004'], { cwd: f_RESIDUE, encoding: 'utf8' });
  assert.equal(residue.status, 0, `残留提交失败：${residue.stderr}${residue.stdout}`);
  f_git(git, ['worktree', 'remove', f_RESIDUE]);
  assert.equal(fs.existsSync(firstWorktree), false, '重建路径输入前置：工作区目录不存在');
  assert.notEqual(f_git(git, ['rev-parse', f_BRANCH]), devTip, '重建路径输入前置：残留分支领先 dev');

  // 输入：重新认领走「重建 + 硬重置」。
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  assert.equal(f_git(git, ['rev-parse', f_BRANCH]), devTip, '残留分支应被硬重置到 dev 最新提交（输入前置）');
  assert.equal(fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8'), f_STOCK_DEV, '重建后库存文件应是 dev 版本（输入前置）');
  assert.equal(fs.readFileSync(`${worktree}/${f_RETURNS}`, 'utf8'), f_RETURNS_TEXT, '残留提交里的退货改动应被硬重置丢弃（输入前置）');
  const record = f_readBaseline();
  assert.equal(record.state, 'requeued', '重建认领应延续重排周期口径（输入前置）');
  assert.equal(f_baselineEntry(record, f_TEST)?.object, f_hash(f_STOCK_DEV), '库存条目应换成 dev 版本的对照');
  assert.equal(f_baselineEntry(record, f_RETURNS)?.object, f_hash(f_RETURNS_TEXT), 'dev 未改动的退货条目应保持原对照，不受残留提交影响');

  // 预期：上报成功并标记待测试；dev 保持别的条目的版本。
  const reported = await f_report(agent);
  assert.equal(reported.code, 0, `残留分支重建后上报不应被拦：${reported.out}${reported.err}`);
  assert.doesNotMatch(reported.out + reported.err, /用例保护检查未通过|核对库存|核对退货/, '上报反馈不应把 dev 带入或残留提交的用例列为本单改动');
  assert.equal(typeof JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).agentCompletedAt, 'string', '上报成功后才应标记待测试');
  assert.equal(f_devText(git, f_TEST), f_STOCK_DEV, 'dev 的库存文件应保持别的条目合入的版本');
  assert.equal(f_devText(git, f_RETURNS), f_RETURNS_TEXT, 'dev 的退货文件应保持原版本');
});

/**
 * 场景：SC-05 dev 改动、dev 删除与本单真实改动同时出现时，重建认领的基线校正各归其位（EXPECT-01 + EXPECT-02）。
 * 输入：【命令】第一轮认领、上报收口、退回已计划；【Git】别的条目在 dev 修改库存文件并删除第三仓文件；【命令】重新认领后本单改退货用例、上报；恢复退货文件后再上报。
 * 预期：库存条目换成 dev 版本、第三仓条目移出；第一次上报被拦且只点名退货用例；恢复后上报成功。
 * 单号：BUG-20261205-001。
 */
test('SC-05 dev 改动、dev 删除与本单改动并存时校正各归其位', async function testRebuildClaimMixedDevChangesAndOwnChange(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock'), f_ref(f_RETURNS, 'testReturns')]);
  // 输入：第一轮收口后工作区被清理；dev 上同时有修改与删除；重建认领后本单改退货用例。
  await f_roundAndReopen(agent, git);
  f_changeOnDev(git, f_TEST, f_STOCK_DEV);
  f_deleteOnDev(git, f_THIRD);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  assert.equal(fs.existsSync(`${worktree}/${f_THIRD}`), false, '重建认领后第三仓文件应已不在工作区（输入前置）');
  assert.equal(fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8'), f_STOCK_DEV, '重建认领应把 dev 上库存文件的新版本带进工作区（输入前置）');
  const record = f_readBaseline();
  assert.equal(f_baselineEntry(record, f_TEST)?.object, f_hash(f_STOCK_DEV), '库存条目应换成 dev 版本的对照');
  assert.equal(f_baselineEntry(record, f_THIRD), undefined, 'dev 上已删除的第三仓条目应移出清单');
  assert.equal(f_baselineEntry(record, f_RETURNS)?.object, f_hash(f_RETURNS_TEXT), 'dev 未改动的退货条目应保持原对照版本');
  fs.writeFileSync(`${worktree}/${f_RETURNS}`, f_RETURNS_OWN);
  const statusBefore = fs.readFileSync(f_STATUS, 'utf8');

  // 预期 1：只有本单改动的退货用例被点名。
  const blocked = await f_report(agent);
  const feedback = blocked.out + blocked.err;
  assert.notEqual(blocked.code, 0, '本单改动的已确认用例仍应拦下上报');
  assert.ok(feedback.includes(f_RETURNS) && feedback.includes('核对退货'), `拦截反馈应点名本单改动的退货文件与用例：${feedback}`);
  assert.equal(feedback.includes(f_TEST) || feedback.includes('核对库存'), false, `dev 带入改动的库存用例不得列为本单改动：${feedback}`);
  assert.equal(feedback.includes(f_THIRD) || feedback.includes('核对第三仓'), false, `dev 带入删除的第三仓用例不得列为本单改动：${feedback}`);
  assert.equal(fs.readFileSync(f_STATUS, 'utf8'), statusBefore, '被拦下不得改变条目状态');
  assert.equal(fs.readFileSync(`${worktree}/${f_RETURNS}`, 'utf8'), f_RETURNS_OWN, '检查不得擅自改写退货文件');

  // 预期 2：恢复后上报成功；dev 保持修改与删除后的状态。
  fs.writeFileSync(`${worktree}/${f_RETURNS}`, f_RETURNS_TEXT);
  const retry = await f_report(agent);
  assert.equal(retry.code, 0, `恢复认领时版本后应能正常上报：${retry.out}${retry.err}`);
  assert.doesNotMatch(retry.out + retry.err, /用例保护检查未通过/, `恢复后上报不应再被拦：${retry.out}${retry.err}`);
  assert.equal(typeof JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).agentCompletedAt, 'string', '上报成功后才应标记待测试');
  assert.equal(f_devText(git, f_TEST), f_STOCK_DEV, 'dev 的库存文件应保持别的条目合入的版本');
  assert.notEqual(git.i_run(['show', `dev:${f_THIRD}`]).status, 0, 'dev 应保持第三仓文件的删除状态');
});

/**
 * 场景：SC-06 本单改动的正是 dev 改过的同一文件：校正到 dev 版本后本单改动仍被拦，恢复到 dev 版本即可上报（EXPECT-02）。
 * 输入：【命令】第一轮认领、上报收口、退回已计划；【Git】别的条目在 dev 修改库存文件；【命令】重建认领后本单在同一库存文件上再改、上报；恢复为 dev 版本后再上报。
 * 预期：第一次上报被拦且点名库存用例；恢复为 dev 版本（而非第一轮旧版本）后上报成功；dev 保持别的条目的版本。
 * 单号：BUG-20261205-001。
 */
test('SC-06 本单改动 dev 已改过的同一文件仍被拦，恢复到 dev 版本可上报', async function testRebuildClaimOwnChangeOnDevChangedFileIsCaught(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock')]);
  // 输入：第一轮收口后工作区被清理；别的条目在 dev 修改库存文件；重建认领后本单在同一文件上再改。
  await f_roundAndReopen(agent, git);
  f_changeOnDev(git, f_TEST, f_STOCK_DEV);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  assert.equal(f_baselineEntry(f_readBaseline(), f_TEST)?.object, f_hash(f_STOCK_DEV), '库存条目应换成 dev 版本的对照（输入前置）');
  fs.writeFileSync(`${worktree}/${f_TEST}`, f_STOCK_OWN);
  const blocked = await f_report(agent);
  const feedback = blocked.out + blocked.err;

  // 预期 1：校正不包庇本单在同一文件上的改动。
  assert.notEqual(blocked.code, 0, '本单在 dev 已改文件上的改动仍应拦下上报');
  assert.ok(feedback.includes(f_TEST) && feedback.includes('核对库存'), `拦截反馈应点名库存文件与用例：${feedback}`);
  assert.equal(f_devText(git, f_TEST), f_STOCK_DEV, '被拦下时 dev 的库存文件应保持别的条目合入的版本');

  // 预期 2：恢复为 dev 版本（校正后的认领时版本）即可上报，不必退回第一轮旧版本。
  fs.writeFileSync(`${worktree}/${f_TEST}`, f_STOCK_DEV);
  const retry = await f_report(agent);
  assert.equal(retry.code, 0, `恢复为 dev 版本后应能正常上报：${retry.out}${retry.err}`);
  assert.doesNotMatch(retry.out + retry.err, /用例保护检查未通过|核对库存/, `恢复为 dev 版本后上报不应再被拦：${retry.out}${retry.err}`);
  assert.equal(typeof JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).agentCompletedAt, 'string', '上报成功后才应标记待测试');
  assert.equal(f_devText(git, f_TEST), f_STOCK_DEV, 'dev 的库存文件应保持别的条目合入的版本，不被本单改动覆盖');
});

/**
 * 场景：SC-07 连续两轮「收口 → 退回 → 重建认领」，每轮都按当时 dev 校正；dev 新增的测试文件不被补拍进沿用的清单（EXPECT-01）。
 * 输入：【命令】两轮「认领 → 上报收口 → 退回已计划」，每轮前【Git】别的条目在 dev 修改库存文件（第二轮另新增一份测试文件）；【命令】重建认领、上报。
 * 预期：第一轮重建后库存条目为 dev 第二版；再次收口、退回、重建后库存条目为 dev 第三版，新文件不在清单；两次上报都成功并标记待测试。
 * 单号：BUG-20261205-001。
 */
test('SC-07 连续多轮重建认领每轮都按当时 dev 校正', async function testRebuildClaimAcrossRepeatedCyclesKeepsCorrecting(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock')]);
  // 输入：第一轮重建（dev 第二版）。
  const firstWorktree = await f_roundAndReopen(agent, git);
  f_changeOnDev(git, f_TEST, f_STOCK_DEV);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  let record = f_readBaseline();
  const firstRefineRunId = record.refineRunId;
  assert.equal(f_baselineEntry(record, f_TEST)?.object, f_hash(f_STOCK_DEV), '第一轮重建后库存条目应为 dev 第二版');
  const firstReport = await f_report(agent);
  assert.equal(firstReport.code, 0, `第一轮重建后上报应成功：${firstReport.out}${firstReport.err}`);
  assert.equal(typeof JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).agentCompletedAt, 'string', '第一轮上报后应标记待测试');

  // 输入：第二轮重建前，条目回到已计划、工作区现场清掉——第一轮上报已合入 dev，人工退回被
  // REQ-20261210-002 拦截（决定①，SC-2），由夹具按人工退回与收口清理后的形态构造；
  // dev 上库存文件换成第三版并新增一份测试文件；第二轮重建认领。
  f_seedPlannedForReclaim();
  f_clearWorktreeScene(git, firstWorktree);
  f_changeOnDev(git, f_TEST, f_STOCK_DEV3);
  f_changeOnDev(git, f_FRESH, f_FRESH_TEXT);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  assert.equal(fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8'), f_STOCK_DEV3, '第二轮重建后库存文件应是 dev 第三版（输入前置）');
  record = f_readBaseline();
  assert.equal(record.state, 'requeued', '第二轮重建认领应仍延续重排周期口径');
  assert.equal(record.refineRunId, firstRefineRunId, '期间没有新一轮分析完成，清单依据的分析运行不变');
  assert.equal(f_baselineEntry(record, f_TEST)?.object, f_hash(f_STOCK_DEV3), '第二轮重建后库存条目应换成 dev 第三版');
  assert.equal(f_baselineEntry(record, f_FRESH), undefined, '非干净周期沿用清单，dev 新增的测试文件不补拍进清单');

  // 预期：第二轮上报同样成功；dev 保持第三版与新增文件。
  const secondReport = await f_report(agent);
  assert.equal(secondReport.code, 0, `第二轮重建后上报应成功：${secondReport.out}${secondReport.err}`);
  assert.doesNotMatch(secondReport.out + secondReport.err, /用例保护检查未通过|核对库存/, `第二轮上报不应被拦：${secondReport.out}${secondReport.err}`);
  assert.equal(typeof JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).agentCompletedAt, 'string', '第二轮上报后应标记待测试');
  assert.equal(f_devText(git, f_TEST), f_STOCK_DEV3, 'dev 的库存文件应保持第三版');
  assert.equal(f_devText(git, f_FRESH), f_FRESH_TEXT, 'dev 的新增测试文件应保持');
});

/**
 * 场景：SC-08 重建认领后同周期重复认领，已校正的清单不被改写（EXPECT-01）。
 * 输入：【命令】第一轮认领、上报收口、退回已计划；【Git】别的条目在 dev 修改库存文件；【命令】重建认领后再认领一次、上报。
 * 预期：第二次认领后清单文件字节不变（仍是校正后的 dev 版本对照）；上报成功并标记待测试。
 * 单号：BUG-20261205-001。
 */
test('SC-08 重建认领后重复认领不改写已校正的清单', async function testRebuildClaimThenReclaimKeepsCorrectedBaseline(t) {
  const { agent, git } = f_world(t, [f_ref(f_TEST, 'testStock')]);
  // 输入：第一轮收口后工作区被清理；别的条目在 dev 修改库存文件；重建认领后再认领一次。
  await f_roundAndReopen(agent, git);
  f_changeOnDev(git, f_TEST, f_STOCK_DEV);
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  const afterRebuild = fs.readFileSync(f_BASELINE, 'utf8');
  assert.equal(f_baselineEntry(JSON.parse(afterRebuild), f_TEST)?.object, f_hash(f_STOCK_DEV), '重建认领后库存条目应为 dev 版本的对照（输入前置）');
  const reclaimed = await agent.run(['claim', f_ID, '--by', 'worker']);
  assert.equal(reclaimed.code, 0, `同周期重复认领应成功：${reclaimed.out}${reclaimed.err}`);
  assert.equal(await f_path(agent), worktree, '重复认领应沿用同一工作区');
  assert.equal(fs.readFileSync(f_BASELINE, 'utf8'), afterRebuild, '重复认领不得改写已校正的清单（同周期保留最早一份）');

  // 预期：上报成功并标记待测试。
  const reported = await f_report(agent);
  assert.equal(reported.code, 0, `重复认领后上报不应被拦：${reported.out}${reported.err}`);
  assert.doesNotMatch(reported.out + reported.err, /用例保护检查未通过|核对库存/, `重复认领后上报不应把 dev 带入的用例列为本单改动：${reported.out}${reported.err}`);
  assert.equal(typeof JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).agentCompletedAt, 'string', '上报成功后才应标记待测试');
  assert.equal(f_devText(git, f_TEST), f_STOCK_DEV, 'dev 的库存文件应保持别的条目合入的版本');
});
