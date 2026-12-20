// BUG-20261216-005：认领基线里已留存的用例修订（本单上一轮入库、重新认领时重拍进基线）在本单与
// dev 并发改同一测试文件后，被「工作区对 dev」两向逐用例对照误判为本单修改，上报被拦，且提示的
// 两条出路都不适用（恢复基线版本等于删掉 dev 上别的条目已核准的改动）。本单用例覆盖：基线与
// 工作区逐字一致的用例修订不拦（EXPECT-01）、基线修订与 dev 改动并存于同一用例的合并结果不拦
//（EXPECT-02）、三向归因后拦截清单只列本单真实改动（EXPECT-03）。
// 命令经真实 atb 入口，工作区、测试源文件和 Git 走 lite 环境。两处夹具构造按 baseline-rebuild
// 夹具先例直接构造现场（BUG-20261205-001，REQ-20261210-002 修订）：
//   · 「认领基线含本单已入库修订」：真实认领产出基线后，把记录指到修订版内容对象——代表
//     「新一轮分析完成后的重新认领按当前工作区重拍基线」；完整复跑该流程依赖 refine done 的
//     登记核验，与本单被测的检查归因行为无关。
//   · 「工作区同步 dev 后的合并结果」：本仓库 lite git 的 merge 按文件级三方对照，同文件双侧
//     改动无法自动合并（真实 git 会按行合并）；夹具先把 dev 前进的提交快进进工作区（本单工作
//     分支未分叉时快进无冲突），再提交「基线修订 + dev 改动」共存的同步结果，代表真实同步合并
//     后的工作区状态。被测检查只读基线、dev 与工作区三个版本的内容，收口合回按既有流程真实执行。
// 上报合回验证沿用项目既有装配（t_defineUserCommand 遮蔽 node 同步面，见
// report-dev-modified-cases-bug-20261207-001）。
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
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

const f_ROOT = '/mock/case-baseline-attribution';
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'BUG-20261216-005';
const f_ITEM = `agent-team-board/data/bugs/${f_ID}`;
const f_TEST = 'scripts/tests/bin/agent/stock.test.mjs';
const f_STATUS = `${f_BOARD}/runtime/status/${f_ID}.json`;
const f_BASELINE = `${f_BOARD}/runtime/dispatch/baseline/items/${f_ID}.json`;
const f_IMPORTS = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n";
// 认领时（原始）的样本测试：库存、退货两个用例（EXPECT-01 / EXPECT-03 世界用这版）。
// 各用例体保持多行，让基线修订行与 dev 改动行之间留有未改动的行——真实 git 合并要求改动
// 区块之间有未改动行分隔，相邻行的改动会冲突（夹具经真实 git merge 产生合并结果）。
const f_ORIGINAL = f_IMPORTS
  + "test('核对库存', function testStock() {\n  assert.equal(stock, 3);\n});\nconst stock = 3;\n"
  + "test('核对退货', function testReturns() {\n  assert.equal(2 + 1, 3);\n});\n";
// 本单上一轮的修订版（认领基线应留存的内容）：退货用例体内多一行夹具搬迁语句。
const f_BASELINE_REVISED = f_IMPORTS
  + "test('核对库存', function testStock() {\n  assert.equal(stock, 3);\n});\nconst stock = 3;\n"
  + "test('核对退货', function testReturns() {\n  assert.equal(2 + 1, 3);\n  const lane = 'developing';\n});\n";
// EXPECT-01：dev 上别的条目改了同一文件里的库存用例（退货用例 dev 未动）。
const f_DEV_STOCK = f_IMPORTS
  + "test('核对库存', function testStock() {\n  assert.equal(stock, 4);\n});\nconst stock = 4;\n"
  + "test('核对退货', function testReturns() {\n  assert.equal(2 + 1, 3);\n});\n";
// EXPECT-01 合并后工作区应有的内容：库存为 dev 版本、退货与基线逐字一致。
const f_MERGED_VERBATIM = f_IMPORTS
  + "test('核对库存', function testStock() {\n  assert.equal(stock, 4);\n});\nconst stock = 4;\n"
  + "test('核对退货', function testReturns() {\n  assert.equal(2 + 1, 3);\n  const lane = 'developing';\n});\n";
// EXPECT-02 世界：基线修订（用例体末尾插入搬迁行）与 dev 改动（改断言行和常量行）落在同一
// 用例的不同行，同步合并后工作区同时含两边内容，与基线、与 dev 都不一致。
const f_ORIGINAL_MERGED = f_IMPORTS
  + "test('核对库存', function testStock() {\n  assert.equal(stock, 3);\n  const note = 'check';\n});\nconst stock = 3;\n";
const f_BASELINE_MERGED = f_IMPORTS
  + "test('核对库存', function testStock() {\n  assert.equal(stock, 3);\n  const note = 'check';\n  const lane = 'developing';\n});\nconst stock = 3;\n";
const f_DEV_MERGED = f_IMPORTS
  + "test('核对库存', function testStock() {\n  assert.equal(stock, 4);\n  const note = 'check';\n});\nconst stock = 4;\n";
const f_MERGED_BOTH = f_IMPORTS
  + "test('核对库存', function testStock() {\n  assert.equal(stock, 4);\n  const note = 'check';\n  const lane = 'developing';\n});\nconst stock = 4;\n";
// EXPECT-03：合并态之上本单本轮再改库存用例（真实改动）；dev 未动该文件。
const f_OWN_CHANGE = f_IMPORTS
  + "test('核对库存', function testStock() {\n  assert.equal(stock, 6);\n});\nconst stock = 6;\n"
  + "test('核对退货', function testReturns() {\n  assert.equal(2 + 1, 3);\n  const lane = 'developing';\n});\n";
const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));

// 私有：登记样本用例，确保其他登记检查不干扰本次断言。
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

// 私有：把样例项目的开发并发度固定为 1（缺省为 3：并发模式下上报不再当场合回）。本文件验证
// 并发度 = 1 的现行收口流程，显式固定后不受缺省值影响。
function f_pinDevConcurrency() {
  fs.mkdirSync(`${f_BOARD}/runtime/dispatch`, { recursive: true });
  fs.writeFileSync(`${f_BOARD}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency: 1 } }));
}

// 私有：创建 Git 看板与认领时已有的样本测试；original 是认领时工作区里的测试文件内容。
function f_world(t, { original, refs }) {
  fs.t_mock({ exclude: [f_REPO, f_LITENVI] });
  child.t_mock();
  t_installOs();
  t_installGit();
  f_installSyncNodeStub();
  t.after(() => { child.t_unmock(); fs.t_unmock(); });
  f_pinDevConcurrency();
  i_seedLedgerItem(f_ROOT, { id: f_ID, type: 'bug', title: '基线已留存的用例修订被误判为本单修改' });
  fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ name: 'test-case-baseline-attribution', type: 'module', bin: { atb: 'scripts/atb.mjs' } }));
  fs.writeFileSync(`${f_ROOT}/${f_ITEM}/README.md`, `# ${f_ID} 基线已留存的用例修订被误判为本单修改\n\n## 问题现象\n\n认领基线里已留存的修订在本单与 dev 并发改同一测试文件时被误判为本单修改，上报被拦。\n\n## 复现步骤\n\n认领、修订入库并重新认领、别的条目改 dev 同一文件、工作区同步 dev、上报。\n\n## 预期行为\n\n基线已留存的修订不算本单修改；归因不放松保护，本单真实改动仍被拦。\n`);
  fs.writeFileSync(`${f_ROOT}/${f_ITEM}/test-cases.md`, refs.join(''));
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/agent`, { recursive: true });
  fs.writeFileSync(`${f_ROOT}/${f_TEST}`, original);
  const baseline = i_seedGitRepository(f_ROOT);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git: i_gitFace(f_ROOT, baseline) };
}

// 私有：模拟「别的条目收口合入 dev」——在项目根（检出 dev）写入新版本并用真实 Git 命令提交。
function f_changeOnDev(git, text) {
  fs.writeFileSync(`${f_ROOT}/${f_TEST}`, text);
  const added = git.i_run(['add', '--', f_TEST]);
  assert.equal(added.status, 0, `夹具暂存 dev 改动失败：${added.stderr}`);
  const committed = git.i_run(['commit', '-m', 'test: 别的条目调整库存用例 REQ-20261215-005']);
  assert.equal(committed.status, 0, `夹具提交 dev 改动失败：${committed.stderr}`);
}

// 私有：构造「工作区同步 dev 后」的现场——先把 dev 前进的提交快进进工作分支（本单未分叉，
// 快进无冲突），再提交「基线修订 + dev 改动」共存的同步结果（lite git 的 merge 按文件级三方
// 对照，同文件双侧改动无法按行自动合并，故同步结果由夹具按真实合并的内容直接构造）。
function f_syncDevAndCommitMergedWorktree(worktree, git, mergedText) {
  const merged = git.i_run(['-C', worktree, 'merge', 'dev']);
  assert.equal(merged.status, 0, `夹具快进 dev 失败：${merged.stderr || merged.stdout}`);
  fs.writeFileSync(`${worktree}/${f_TEST}`, mergedText);
  const added = git.i_run(['-C', worktree, 'add', '--', f_TEST]);
  assert.equal(added.status, 0, `夹具提交同步结果失败：${added.stderr}`);
  const committed = git.i_run(['-C', worktree, 'commit', '-m', 'test: 工作区同步 dev（基线修订与 dev 改动并存）']);
  assert.equal(committed.status, 0, `夹具提交同步结果失败：${committed.stderr}`);
}

// 私有：把认领基线指到本单修订版，构造「新一轮分析完成后的重新认领按当前工作区重拍基线」现场。
// 真实认领已产出基线记录（state ok、原始版本）；这里把该文件的条目换成修订版并落对应内容对象
// ——与 baseline-rebuild 夹具按现场直接构造的先例同口径（REQ-20261210-002 修订）。
function f_pointBaselineToRevision(revisedText) {
  const record = JSON.parse(fs.readFileSync(f_BASELINE, 'utf8'));
  assert.equal(record.state, 'ok', '夹具前置：真实认领应已产出可用的基线记录');
  record.files[f_TEST] = { object: f_hash(revisedText) };
  fs.writeFileSync(f_BASELINE, JSON.stringify(record, null, 2));
  const objectFile = path.join(f_BOARD, 'runtime/dispatch/baseline/objects', f_hash(revisedText).slice(0, 2), f_hash(revisedText));
  fs.mkdirSync(path.dirname(objectFile), { recursive: true });
  fs.writeFileSync(objectFile, revisedText);
}

// 私有：文本的内容对象哈希（与留存清单里的对象哈希同一算法）。
function f_hash(text) {
  return crypto.createHash('sha1').update(text).digest('hex');
}

// 私有：读取公开详情返回的工作区路径。
async function f_path(agent) {
  return (await agent.json(['show', f_ID])).worktree?.path;
}

// 私有：给开发提交手工报告。
function f_report(agent) {
  return agent.run(['report', f_ID, '--summary', '核对基线已留存修订的归因后上报', '--by', 'worker']);
}

// 私有：dev 当前版本里的文件原文。
function f_devText(git, file) {
  return git.i_run(['show', `dev:${file}`]).stdout;
}

/**
 * 场景：EXPECT-01 认领基线已留存的用例修订（工作区与基线逐字一致）不算本单修改，上报放行并注明来源。
 * 输入：【命令】认领；【文件】本单上一轮修订退货用例并入库（夹具把基线指到修订版）；【Git】别的条目在 dev 改库存用例、工作区合并 dev；【命令】上报。
 * 预期：上报退出码 0、状态记待测试；反馈不点名退货用例、通过说明注明差异来自认领基线；dev 合回后同时保留 dev 改动与本单基线修订。
 * 单号：BUG-20261216-005
 */
test('SC-01 基线与工作区逐字一致的用例修订不拦上报', async function testReportPassesWhenCaseMatchesBaselineVerbatim(t) {
  const { agent, git } = f_world(t, { original: f_ORIGINAL, refs: [f_ref(f_TEST, 'testStock'), f_ref(f_TEST, 'testReturns')] });
  // 输入：认领 → 基线重拍留存本单修订版 → dev 改同一文件的其他用例 → 工作区同步 dev（合并结果入库）
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  f_pointBaselineToRevision(f_BASELINE_REVISED);
  f_changeOnDev(git, f_DEV_STOCK);
  f_syncDevAndCommitMergedWorktree(worktree, git, f_MERGED_VERBATIM);
  const worktreeText = fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8');
  assert.equal(JSON.parse(fs.readFileSync(f_BASELINE, 'utf8')).files[f_TEST]?.object, f_hash(f_BASELINE_REVISED), '夹具前置：认领基线应已指向本单修订版');
  assert.equal(worktreeText, f_MERGED_VERBATIM, '夹具前置：同步后工作区应为库存 dev 版本与退货基线修订的共存版本');

  // 预期 1：退货用例的修订来自认领基线，不算本单修改，上报放行（当前按工作区对 dev 误拦，红灯点）
  const reported = await f_report(agent);
  const feedback = reported.out + reported.err;
  assert.equal(reported.code, 0, `基线已留存的用例修订不应拦下上报：${feedback}`);
  assert.doesNotMatch(feedback, /用例保护检查未通过/, `上报反馈不应出现保护拦截：${feedback}`);
  assert.equal(feedback.includes('核对退货'), false, `基线已留存的退货用例不得列为本单修改：${feedback}`);

  // 预期 2：通过说明注明此类文件的数量与差异来源（当前无放行也无注明，红灯点）
  assert.match(feedback, /认领基线/, `通过说明应注明差异来自认领基线已留存的修订：${feedback}`);

  // 预期 3：上报成功标记待测试；收口合回后 dev 同时保留 dev 改动与本单基线修订
  assert.equal(typeof JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).agentCompletedAt, 'string', '上报成功后条目应标记待测试');
  assert.equal(f_devText(git, f_TEST), worktreeText, 'dev 合回后应同时保留 dev 改动与本单基线里的修订');
});

/**
 * 场景：EXPECT-02 基线修订与 dev 改动并存于同一用例的合并结果不算本单修改，上报放行并注明来源。
 * 输入：【命令】认领；【文件】本单上一轮在同一用例内插入夹具行并入库（基线指到修订版）；【Git】别的条目在 dev 改同一用例的其他行、工作区合并 dev；【命令】上报。
 * 预期：上报退出码 0、状态记待测试；反馈不点名该用例、通过说明注明来源；dev 合回后两边内容共存。
 * 单号：BUG-20261216-005
 */
test('SC-02 基线修订与 dev 改动并存的合并用例不拦上报', async function testReportPassesWhenBaselineRevisionMergedWithDevChange(t) {
  const { agent, git } = f_world(t, { original: f_ORIGINAL_MERGED, refs: [f_ref(f_TEST, 'testStock')] });
  // 输入：认领 → 基线重拍留存本单修订版 → dev 改同一用例的其他行 → 工作区同步 dev（合并结果入库）
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  f_pointBaselineToRevision(f_BASELINE_MERGED);
  f_changeOnDev(git, f_DEV_MERGED);
  f_syncDevAndCommitMergedWorktree(worktree, git, f_MERGED_BOTH);
  const worktreeText = fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8');
  assert.equal(JSON.parse(fs.readFileSync(f_BASELINE, 'utf8')).files[f_TEST]?.object, f_hash(f_BASELINE_MERGED), '夹具前置：认领基线应已指向本单修订版');
  assert.equal(worktreeText, f_MERGED_BOTH, '夹具前置：同步后工作区应为基线修订行与 dev 改动行真实共存的合并版本');

  // 预期 1：合并用例对 dev 的差异逐行核对全部来自基线留存内容，上报放行（当前按工作区对 dev 误拦，红灯点）
  const reported = await f_report(agent);
  const feedback = reported.out + reported.err;
  assert.equal(reported.code, 0, `基线修订与 dev 改动并存的合并用例不应拦下上报：${feedback}`);
  assert.doesNotMatch(feedback, /用例保护检查未通过/, `上报反馈不应出现保护拦截：${feedback}`);
  assert.equal(feedback.includes('核对库存'), false, `合并用例不得列为本单修改：${feedback}`);

  // 预期 2：通过说明注明此类文件的数量与差异来源（当前无放行也无注明，红灯点）
  assert.match(feedback, /认领基线/, `通过说明应注明差异经与认领基线逐用例核对后放行：${feedback}`);

  // 预期 3：上报成功标记待测试；收口合回后 dev 同时保留两边内容
  assert.equal(typeof JSON.parse(fs.readFileSync(f_STATUS, 'utf8')).agentCompletedAt, 'string', '上报成功后条目应标记待测试');
  assert.equal(f_devText(git, f_TEST), worktreeText, 'dev 合回后应同时保留 dev 改动与本单基线里的修订');
});

/**
 * 场景：EXPECT-03 三向归因不放松保护：基线已留存修订之外，本单本轮真实改动的用例仍被拦，且拦截清单只列真实改动。
 * 输入：【命令】认领；【文件】本单上一轮修订退货用例并入库（基线指到修订版）；【文件】本轮再改库存用例；【命令】上报。
 * 预期：上报被拦且点名库存用例、不点名退货用例；反馈保留两条出路；被拦时状态、工作区与 dev 均不变。
 * 单号：BUG-20261216-005
 */
test('SC-03 拦截清单只列本单真实改动不混入基线修订', async function testBlocksOnlyOwnChangeWhenBaselineRevisionsPresent(t) {
  const { agent, git } = f_world(t, { original: f_ORIGINAL, refs: [f_ref(f_TEST, 'testStock'), f_ref(f_TEST, 'testReturns')] });
  // 输入：认领 → 基线重拍留存本单修订版 → 本轮真实改动库存用例（未提交的开发中现场，dev 未动该文件）
  await agent.call(['claim', f_ID, '--by', 'worker']);
  const worktree = await f_path(agent);
  f_pointBaselineToRevision(f_BASELINE_REVISED);
  fs.writeFileSync(`${worktree}/${f_TEST}`, f_OWN_CHANGE);
  const statusBefore = fs.readFileSync(f_STATUS, 'utf8');

  // 预期 1：本单本轮真实改动的库存用例仍被拦下，反馈点名文件与用例
  const blocked = await f_report(agent);
  const feedback = blocked.out + blocked.err;
  assert.notEqual(blocked.code, 0, '本单本轮真实改动的已确认用例仍应拦下上报（保护语义不回归）');
  assert.ok(feedback.includes(f_TEST) && feedback.includes('核对库存'), `拦截反馈应点名本单改动的库存文件与用例：${feedback}`);

  // 预期 2：拦截清单不再混入基线已留存的退货用例修订（当前误列，红灯点）
  assert.equal(feedback.includes('核对退货'), false, `基线已留存的退货用例修订不得列入拦截清单（当前误列，预期红灯）：${feedback}`);

  // 预期 3：拦截反馈保留两条出路；被拦时状态、工作区与 dev 均不变
  assert.match(feedback, /恢复[\s\S]*上报|交回[\s\S]*分析/, '拦截反馈应保留两条处理路径');
  assert.equal(fs.readFileSync(f_STATUS, 'utf8'), statusBefore, '被拦下不得改变条目状态');
  assert.equal(fs.readFileSync(`${worktree}/${f_TEST}`, 'utf8'), f_OWN_CHANGE, '检查不得擅自改写工作区内容');
  assert.equal(f_devText(git, f_TEST), f_ORIGINAL, '被拦下时 dev 应保持认领时的原版本');
});
