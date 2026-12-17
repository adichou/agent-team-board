// 覆盖面：不经串行合回（atb loop mergeback）的合入也能补上全量测试留痕（BUG-20261217-015）——
// 经 atb run autocommit 重试合入成功、loop 空闲且账本无待合回时，atb loop fulltest --rerun 应放行补测，
// ATB 在项目根对当前 dev 发起恰好一次真实全量测试并按现行口径留痕（SC-01）；补测真实失败后申报不一致
// 被拒、修复后再次复测转通过、按真实结果归档放行（SC-02）；从未有任何全量测试留痕的项目（并发度 1
// 上报即合回）允许首次补测（SC-03）；无未覆盖合入（无新合入、或有待合回清单）时 --rerun 维持拒绝、
// 不发起测试进程（SC-04 护栏，随同文件守护边界不变式，按「护栏用例不登记」口径不登记）。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实认领 / 上报 / 合回 / 留痕；环境边界走
// litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git），npm run lint 与
// npm test 的退出码与输出可配置，命令账本（次数 / 参数 / 工作目录）作外部命令观测面；本单场景的
// 「首次合回失败 → run autocommit 重试成功」经合回前验证 lint 真实失败（退出码 1）到达，不 Mock
// 业务函数、不预置业务结果。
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

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));

// 私有：装配 npm 命令边界——npm run lint 与 npm test 的退出码与输出可配置（用例中途改 state 模拟
// 修复后重试 / 复测通过），每次调用都记进共享账本 calls（argv、cwd）供外部命令边界断言。
function f_installNpm(calls, { testStatus = 0, testStdout = '', lintStatus = 0 } = {}) {
  const state = { testStatus, testStdout, lintStatus };
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv, ctx) {
      calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
      if (argv[0] === 'run' && argv[1] === 'lint') return { status: state.lintStatus, stdout: '', stderr: '' };
      if (argv[0] === 'test') return { status: state.testStatus, stdout: state.testStdout, stderr: '' };
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm run lint 与 npm test\n' };
    },
  });
  return state;
}

// 私有：装配独立项目（Git 世界 dev 基线 + 1 条已计划条目）并返回 Agent、Git 观测句柄、npm 账本。
// devConcurrency 写入派发设置：= 1 时收口走「上报即合回」，合回失败可经 run autocommit 重试（本单
// 场景）；> 1 时上报只标待合回，由 loop mergeback 串行合回（护栏场景）。lintScript 控制被测项目
// 清单是否带 lint 脚本——带 lint 时合回前验证真实执行 npm run lint，本单用它让首次合回失败真实到达。
function f_world(t, { devConcurrency = 1, npm, lintScript = false } = {}) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-autocommit-fulltest-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); });
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  const calls = [];
  const npmState = npm ? f_installNpm(calls, npm) : null;
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.writeFileSync(`${f_BOARD}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency } }));
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  const scripts = { test: 'node --test' };
  if (lintScript) scripts.lint = 'node -e "0"';
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' }, scripts }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  const id = 'REQ-20261212-201';
  fs.writeFileSync(`${f_BOARD}/runtime/status/${id}.json`, JSON.stringify({ id, type: 'requirement', status: 'planned', title: '全量测试条目', createdAt: '2026-12-12T00:01:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${id}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${id} 全量测试条目\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${id}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 BUG-20261217-015']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git, f_ROOT, f_BOARD, calls, npmState };
}

// 私有：模拟开发子代理完整上报——loop next、认领、在工作区写实现文件、report（报告由 CLI 生成）、
// receipt reported。合回失败（合回前验证 lint 失败）不阻断回执：receipt 退出码仍为 0，合回结果随
// 回执 autoCommit 带出；返回 { claim, receipt }，receipt 为解析后的回执 JSON（失败时 null）。
async function f_reportCycle(agent, owner) {
  const claimed = await agent.run(['loop', 'next', '--by', owner, '--json']);
  if (claimed.code !== 0) return null;
  const claim = JSON.parse(claimed.out.trim());
  if (!claim.itemId) return null;
  const claimedNow = await agent.run(['claim', claim.itemId, '--by', owner, '--run', claim.runId]);
  if (claimedNow.code !== 0) return null;
  const worktree = (await agent.json(['show', claim.itemId])).worktree;
  fs.mkdirSync(path.join(worktree.path, 'src'), { recursive: true });
  fs.writeFileSync(path.join(worktree.path, 'src', `feat-${owner}.js`), `export const feat = '${owner}';\n`);
  const reportRun = await agent.run(['report', claim.itemId, '--framework', 'node --test', '--summary', '样例上报', '--by', owner, '--run', claim.runId]);
  if (reportRun.code !== 0) return null;
  const receiptRun = await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  const receipt = receiptRun.code === 0 ? JSON.parse(receiptRun.out.trim()) : null;
  return { claim, receipt };
}

// 私有：断言消息里只放可打印净化后的命令输出尾部——CLI 输出可能含控制字节，原样内嵌断言消息
// 会卡住 node:test 的失败报告器，统一过 f_tail。
function f_tail(value) {
  return String(value ?? '').replace(/[^\x20-\x7e\u4e00-\u9fff]/g, ' ').trim().slice(0, 200);
}

// 私有：loop check --json 快照。
async function f_check(agent) {
  return await agent.json(['loop', 'check']);
}

// 私有：npm test 的调用账本（外部命令边界观测面）。
function f_testCalls(calls) {
  return calls.filter((call) => call.argv[0] === 'test');
}

/**
 * 场景：SC-01 经 run autocommit 重试合入成功、loop 空闲后，atb loop fulltest --rerun 放行补测并留痕真实结果。
 * 输入：【Git 世界】并发度 1；清单带 lint 脚本，首次收口时 lint 失败（合回前验证被拒 → 上报即合回失败），
 * lint 改为通过后 run autocommit 重试合入成功；npm test 装配为退出码 0；【命令】run autocommit →
 * loop check → loop fulltest --rerun。
 * 预期 1：重试合入成功（autoCommit.status 为 committed）且补测前账本无任何全量测试留痕（check 无
 * fulltest 字段）——本 Bug 的空档真实存在；预期 2：--rerun 退出码 0，npm test 恰好发起一次且工作目录
 * 是项目根；预期 3：check 的 fulltest 字段为通过状态且被测提交等于合入后的 dev 提交（Git 独立观测）。
 * 单号：BUG-20261217-015（EXPECT-01）
 */
test('SC-01 autocommit 合入后空闲补测放行并留痕真实结果', async function testAutocommitMergeBackfillRerunAllowed(t) {
  const { agent, git, f_ROOT, calls, npmState } = f_world(t, { npm: { testStatus: 0, testStdout: '# tests 8\n# pass 8\n# fail 0\n', lintStatus: 1 }, lintScript: true });
  // 输入：首次收口合回失败（lint 失败 → 合回前验证被拒），随后 lint 修复、run autocommit 重试
  const { claim, receipt } = await f_reportCycle(agent, 'w1');
  assert.ok(claim && receipt, '装配：上报周期应成功');
  assert.equal(receipt.autoCommit && receipt.autoCommit.status, 'failed', `装配：首次收口合回应真实失败（autoCommit.status=failed）：${JSON.stringify(receipt.autoCommit || receipt)}`);
  npmState.lintStatus = 0;
  const retry = await agent.json(['run', 'autocommit', claim.runId]);
  // 预期 1：重试合入成功，补测前账本无全量测试留痕
  assert.equal(retry.autoCommit && retry.autoCommit.status, 'committed', `autocommit 重试应合入成功：${JSON.stringify(retry)}`);
  const before = await f_check(agent);
  assert.equal(before.fulltest, undefined, `补测前账本不应有全量测试留痕（本 Bug 空档）：${JSON.stringify(before)}`);
  // 输入：loop 空闲、无待合回，调度方补测
  const rerun = await agent.run(['loop', 'fulltest', '--rerun', '--json']);
  // 预期 2：补测放行，npm test 恰好发起一次且在项目根（外部命令边界账本）
  assert.equal(rerun.code, 0, `空闲补测应放行（当前被相位检查拒绝）：${f_tail(rerun.err || rerun.out)}`);
  const testCalls = f_testCalls(calls);
  assert.equal(testCalls.length, 1, `补测应恰好发起一次 npm test，实际 ${testCalls.length} 次：${JSON.stringify(testCalls)}`);
  assert.equal(testCalls[0].cwd, f_ROOT, `npm test 应在项目根发起（期望 ${f_ROOT}，实际 ${testCalls[0].cwd}）`);
  // 预期 3：真实结果与被测提交留痕（Git 独立观测）
  const devHead = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const check = await f_check(agent);
  assert.ok(check.fulltest, `补测后 loop check 应带 fulltest 字段：${JSON.stringify(check)}`);
  assert.equal(check.fulltest.status, 'passed', `真实通过应留痕为通过状态：${JSON.stringify(check.fulltest)}`);
  assert.equal(check.fulltest.commit, devHead, `被测提交应为合入后的 dev 提交（期望 ${devHead}，实际 ${check.fulltest.commit}）`);
});

/**
 * 场景：SC-02 补测真实失败后申报不一致被拒，修复后再次复测转通过、按真实结果归档放行。
 * 输入：【Git 世界】同 SC-01 装配（autocommit 重试合入成功）；npm test 先装配为退出码 1（真实失败），
 * 复测前改为退出码 0；【命令】loop fulltest --rerun → loop fulltest --result pass（被拒）→
 * loop fulltest --rerun → loop fulltest --result pass --summary。
 * 预期 1：补测真实失败留痕为失败状态；预期 2：申报 pass 与真实结果不一致被拒且留痕保持真实失败；
 * 预期 3：修复后 --rerun 复测再发起一次并按新真实结果留痕通过；预期 4：与真实结果一致的通过归档
 * 放行，loop 回空闲可开新一轮。
 * 单号：BUG-20261217-015（EXPECT-02）
 */
test('SC-02 补测失败后申报门槛生效复测转通过归档放行', async function testBackfillFailureGateAndArchiveFlow(t) {
  const failTap = '# tests 8\n# pass 6\n# fail 2\nnot ok 8 - SRC-01 样例红灯\n';
  const passTap = '# tests 8\n# pass 8\n# fail 0\n';
  const { agent, calls, npmState } = f_world(t, { npm: { testStatus: 1, testStdout: failTap, lintStatus: 1 }, lintScript: true });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  // 输入：lint 修复后 autocommit 重试合入成功（补测时 npm test 为真实失败）
  npmState.lintStatus = 0;
  const retry = await agent.json(['run', 'autocommit', claim.runId]);
  assert.equal(retry.autoCommit && retry.autoCommit.status, 'committed', `装配：autocommit 重试应合入成功：${JSON.stringify(retry)}`);
  // 输入：空闲补测（npm test 真实失败）
  const rerun = await agent.run(['loop', 'fulltest', '--rerun', '--json']);
  // 预期 1：补测放行且真实失败留痕
  assert.equal(rerun.code, 0, `空闲补测应放行（当前被相位检查拒绝）：${f_tail(rerun.err || rerun.out)}`);
  assert.equal(f_testCalls(calls).length, 1, `补测应恰好发起一次 npm test：${JSON.stringify(f_testCalls(calls))}`);
  const check = await f_check(agent);
  assert.ok(check.fulltest && check.fulltest.status === 'failed', `真实失败应留痕为失败状态：${JSON.stringify(check.fulltest)}`);
  // 输入：申报与真实结果不一致的通过
  const recorded = await agent.run(['loop', 'fulltest', '--result', 'pass', '--summary', '手填通过（样例）', '--json']);
  // 预期 2：不一致申报被拒、留痕保持真实失败（现行归档门槛在补测路径同样生效）
  assert.notEqual(recorded.code, 0, `实跑失败却报通过应被拒绝：${f_tail(recorded.err || recorded.out)}`);
  assert.match(f_tail(recorded.err || recorded.out), /不一致/, `拒绝应说明申报与真实结果不一致（不应误报相位问题）：${f_tail(recorded.err || recorded.out)}`);
  const check2 = await f_check(agent);
  assert.equal(check2.fulltest && check2.fulltest.status, 'failed', `被拒后留痕应保持真实失败：${JSON.stringify(check2.fulltest)}`);
  // 输入：修复后再次复测（npm test 改为退出码 0）
  npmState.testStatus = 0;
  npmState.testStdout = passTap;
  const rerun2 = await agent.run(['loop', 'fulltest', '--rerun', '--json']);
  // 预期 3：复测再发起一次并按新真实结果留痕通过
  assert.equal(rerun2.code, 0, `修复后复测应正常结束：${f_tail(rerun2.err || rerun2.out)}`);
  assert.equal(f_testCalls(calls).length, 2, `复测应再发起一次 npm test（共 2 次）：${JSON.stringify(f_testCalls(calls))}`);
  const check3 = await f_check(agent);
  assert.ok(check3.fulltest && check3.fulltest.status === 'passed', `复测通过应取代旧结果：${JSON.stringify(check3.fulltest)}`);
  // 输入：与真实结果一致的通过留痕
  const archived = await agent.run(['loop', 'fulltest', '--result', 'pass', '--summary', '红灯已修复，复测通过（样例）', '--json']);
  // 预期 4：归档放行——loop 回空闲可开新一轮
  assert.equal(archived.code, 0, `与真实结果一致的留痕应成功：${f_tail(archived.err || archived.out)}`);
  const check4 = await f_check(agent);
  assert.notEqual(check4.nextAction, 'fulltest', `归档后不应停留在待全量测试动作：${JSON.stringify(check4)}`);
  assert.match(String(check4.notice || ''), /新一轮/, `回空闲后应提示可开新一轮：${JSON.stringify(check4.notice)}`);
});

/**
 * 场景：SC-03 从未有任何全量测试留痕的项目（并发度 1 上报即合回）允许首次补测。
 * 输入：【Git 世界】并发度 1、清单不带 lint 脚本（上报即合回一次成功）；npm test 装配为退出码 0；
 * 【命令】loop check → loop fulltest --rerun。
 * 预期 1：合入成功且补测前账本无任何全量测试留痕；预期 2：--rerun 放行首次补测，npm test 恰好发起
 * 一次且在项目根；预期 3：check 的 fulltest 字段为通过状态且被测提交等于当前 dev 提交（Git 独立观测）。
 * 单号：BUG-20261217-015（EXPECT-01）
 */
test('SC-03 从未留痕的项目允许首次补测', async function testFirstBackfillWithoutAnyRecord(t) {
  const { agent, git, f_ROOT, calls } = f_world(t, { npm: { testStatus: 0, testStdout: '# tests 6\n# pass 6\n# fail 0\n' } });
  // 输入：并发度 1 的完整上报周期（上报即合回一次成功）
  const cycle = await f_reportCycle(agent, 'w1');
  assert.ok(cycle && cycle.receipt, '装配：上报周期应成功');
  const auto = (cycle.receipt && cycle.receipt.autoCommit) || {};
  assert.equal(auto.status, 'committed', `装配：上报即合回应成功：${JSON.stringify(auto)}`);
  const checkBefore = await f_check(agent);
  // 预期 1：合入后账本无任何全量测试留痕（留痕缺失本身视为有未覆盖合入）
  assert.equal(checkBefore.fulltest, undefined, `补测前账本不应有全量测试留痕：${JSON.stringify(checkBefore)}`);
  // 输入：调度方发起首次补测
  const rerun = await agent.run(['loop', 'fulltest', '--rerun', '--json']);
  // 预期 2：首次补测放行，npm test 恰好发起一次且在项目根
  assert.equal(rerun.code, 0, `首次补测应放行（当前被相位检查拒绝）：${f_tail(rerun.err || rerun.out)}`);
  const testCalls = f_testCalls(calls);
  assert.equal(testCalls.length, 1, `首次补测应恰好发起一次 npm test，实际 ${testCalls.length} 次：${JSON.stringify(testCalls)}`);
  assert.equal(testCalls[0].cwd, f_ROOT, `npm test 应在项目根发起（期望 ${f_ROOT}，实际 ${testCalls[0].cwd}）`);
  // 预期 3：真实结果与被测提交留痕（Git 独立观测）
  const devHead = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const check = await f_check(agent);
  assert.ok(check.fulltest, `补测后 loop check 应带 fulltest 字段：${JSON.stringify(check)}`);
  assert.equal(check.fulltest.status, 'passed', `真实通过应留痕为通过状态：${JSON.stringify(check.fulltest)}`);
  assert.equal(check.fulltest.commit, devHead, `被测提交应为当前 dev 提交（期望 ${devHead}，实际 ${check.fulltest.commit}）`);
});

/**
 * 场景：SC-04（护栏）无未覆盖合入时不产生无意义复测：无新合入、或账本有待合回清单时，loop 空闲下
 * --rerun 维持拒绝且不发起测试进程；合回路径自身的全量测试与归档行为不变。
 * 输入：【Git 世界】并发度 3（上报只标待合回）；npm test 装配为退出码 0；【命令】上报后先在有待合回
 * 清单时 --rerun（被拒）→ loop mergeback（合回 + 自动全量测试）→ 归档 → 再 --rerun（被拒）。
 * 预期 1：待合回清单未清时 --rerun 被拒、npm test 零次发起；预期 2：mergeback 合回并自动发起一次
 * npm test，归档放行回空闲；预期 3：归档后无新合入再 --rerun 仍被拒、npm test 不再发起。
 * 单号：BUG-20261217-015（EXPECT-03 护栏，不登记）
 */
test('SC-04 无未覆盖合入时补测维持拒绝', async function testNoMeaninglessRerunWithoutNewMerges(t) {
  const { agent, calls } = f_world(t, { devConcurrency: 3, npm: { testStatus: 0, testStdout: '# tests 5\n# pass 5\n# fail 0\n' } });
  const cycle = await f_reportCycle(agent, 'w1');
  assert.ok(cycle && cycle.receipt, '装配：上报周期应成功');
  // 输入：有待合回清单（并发模式上报未合回）时发起补测
  const early = await agent.run(['loop', 'fulltest', '--rerun', '--json']);
  // 预期 1：待合回未清时补测维持拒绝、不发起测试进程
  assert.notEqual(early.code, 0, `有待合回清单时补测应维持拒绝：${f_tail(early.err || early.out)}`);
  assert.equal(f_testCalls(calls).length, 0, `待合回未清时不得发起 npm test：${JSON.stringify(f_testCalls(calls))}`);
  // 输入：串行合回（合回 + ATB 自动发起全量测试）并归档
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(merge.code, 0, `mergeback 应正常结束：${f_tail(merge.err || merge.out)}`);
  assert.equal(f_testCalls(calls).length, 1, `合回后应自动发起一次 npm test：${JSON.stringify(f_testCalls(calls))}`);
  const archived = await agent.run(['loop', 'fulltest', '--result', 'pass', '--summary', '全量通过（样例）', '--json']);
  assert.equal(archived.code, 0, `归档应成功：${f_tail(archived.err || archived.out)}`);
  // 输入：归档后无新合入，再次发起补测
  const again = await agent.run(['loop', 'fulltest', '--rerun', '--json']);
  // 预期 3：无新合入时补测维持拒绝、不产生无意义复测
  assert.notEqual(again.code, 0, `无新合入时补测应维持拒绝：${f_tail(again.err || again.out)}`);
  assert.equal(f_testCalls(calls).length, 1, `无新合入时不得再次发起 npm test：${JSON.stringify(f_testCalls(calls))}`);
});
