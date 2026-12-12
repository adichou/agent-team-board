// 覆盖面：并发开发合回后由 ATB 自动启动全量测试并记录真实结果（BUG-20261212-010）——
// 合回完成即由 ATB 在项目根发起恰好一次 npm test 并留痕被测提交与运行状态（SC-01）；
// 启动失败单独留痕、待处理保留、重新合回可重试（SC-02）；真实退出结果 / 被测提交 / 日志可查（SC-03）；
// 申报与真实结果不一致时手填留痕不放行（SC-04）；同一轮不因重复核对或恢复调度而重复启动（SC-05）；
// 失败经 loop fulltest --rerun 复测并按真实结果归档放行（SC-06）；并发度 = 1 不自动启动（SC-07 护栏）。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实认领 / 上报 / 合回 / 留痕；
// 环境边界走 litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git），
// npm 边界装配可配置的 npm test 结果，命令账本（次数 / 参数 / 工作目录）作外部命令观测面；
// 启动失败场景经「上报周期后卸载内置 npm 卷内文件」真实到达（spawn ENOENT），见 SC-02。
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

// 私有：装配 npm 命令边界——npm run lint 恒成功；npm test 的退出码与输出可配置（运行中可改
// 返回的 state 模拟修复后复测通过），每次调用都记进共享账本 calls（argv、cwd）供外部命令边界断言。
// 可在用例中途再次调用（如 SC-02 启动失败后注册 npm 重试），账本沿用同一数组。
function f_installNpm(calls, { testStatus = 0, testStdout = '' } = {}) {
  const state = { testStatus, testStdout };
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv, ctx) {
      calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
      if (argv[0] === 'run' && argv[1] === 'lint') return { status: 0, stdout: '', stderr: '' };
      if (argv[0] === 'test') return { status: state.testStatus, stdout: state.testStdout, stderr: '' };
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm run lint 与 npm test\n' };
    },
  });
  return state;
}

// 私有：装配独立项目（Git 世界 dev 基线 + N 条已计划条目）并返回 Agent、Git 观测句柄、npm 账本。
// npm 未传时不注册用户级 npm；「npm test 进程无法启动」场景由 SC-02 在上报周期后卸载内置 npm 的卷内
// 文件实现（mock-agent 装载即注册内置 npm，且测试世界的 atb 装配本身要经内置 npm 安装，无法在夹具期
// 一刀切卸载），f_world 只负责普通世界的装配。
// devConcurrency 传 1 时写入派发设置（并发度 = 1 的现行流程护栏）；条目状态与文档属测试夹具装配。
function f_world(t, { items = 1, devConcurrency = null, npm = null } = {}) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-dev-fulltest-')));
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
  if (devConcurrency !== null) fs.writeFileSync(`${f_BOARD}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency } }));
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  // 被测项目用最小清单 + test 脚本：合回后 ATB 发起的 npm test 边界由 npm 命令账本观测，不把
  // litenvi 专属门槛混进来；不配 lint 脚本，收口验证不跑 lint，保持本单聚焦全量测试边界。
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' }, scripts: { test: 'node --test' } }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  for (let i = 1; i <= items; i++) {
    const id = `REQ-20261212-20${i}`;
    fs.writeFileSync(`${f_BOARD}/runtime/status/${id}.json`, JSON.stringify({ id, type: 'requirement', status: 'planned', title: `全量测试条目 ${i}`, createdAt: `2026-12-12T00:0${i}:00Z`, history: [] }));
    const doc = `${f_BOARD}/data/requirements/${id}`;
    fs.mkdirSync(doc, { recursive: true });
    fs.writeFileSync(`${doc}/README.md`, `# ${id} 全量测试条目 ${i}\n`);
    fs.writeFileSync(`${doc}/design.md`, `# 设计 ${id}\n`);
  }
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 BUG-20261212-010']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git, f_ROOT, f_BOARD, calls, npmState };
}

// 私有：模拟开发子代理完整上报——loop next、认领、在工作区写实现文件、report（报告由 CLI 生成）、receipt。
// 返回 { claim, receipt }：receipt 为解析后的回执 JSON（失败时 null）。
async function f_reportCycle(agent, owner) {
  const claimed = await agent.run(['loop', 'next', '--by', owner, '--json']);
  if (claimed.code !== 0) return { claim: null, receipt: null };
  const claim = JSON.parse(claimed.out.trim());
  if (!claim.itemId) return { claim: null, receipt: null };
  const claimedNow = await agent.run(['claim', claim.itemId, '--by', owner, '--run', claim.runId]);
  if (claimedNow.code !== 0) return { claim: null, receipt: null };
  const worktree = (await agent.json(['show', claim.itemId])).worktree;
  // 在工作区写一个实现文件（与既有收口用例同口径）；报告由 atb report 在工作区条目目录生成，夹具不手写。
  fs.mkdirSync(path.join(worktree.path, 'src'), { recursive: true });
  fs.writeFileSync(path.join(worktree.path, 'src', `feat-${owner}.js`), `export const feat = '${owner}';\n`);
  const reportRun = await agent.run(['report', claim.itemId, '--framework', 'node --test', '--summary', '样例上报', '--by', owner, '--run', claim.runId]);
  if (reportRun.code !== 0) return { claim, receipt: null };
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
  return await agent.json(['loop', 'check', '--json']);
}

// 私有：npm test 的调用账本（外部命令边界观测面）。
function f_testCalls(calls) {
  return calls.filter((call) => call.argv[0] === 'test');
}

/**
 * 场景：SC-01 合回完成即由 ATB 在项目根自动发起恰好一次 npm test，并留痕被测提交与运行状态。
 * 输入：【Git 世界】1 条已计划条目经完整上报成为待合回；npm test 装配为退出码 0；【命令】loop mergeback。
 * 预期 1：合回后 npm test 恰好被发起一次且工作目录是项目根；预期 2：loop check 的 fulltest 字段为
 * 通过状态且被测提交等于合回后的 dev 提交；预期 3：mergeback 命令本身正常结束。
 * 单号：BUG-20261212-010（EXPECT-01）。
 */
test('SC-01 合回完成后 ATB 自动在项目根发起一次全量测试', async function testMergedRoundStartsFullTestOnce(t) {
  const { agent, git, f_ROOT, calls } = f_world(t, { npm: { testStatus: 0, testStdout: '# tests 8\n# pass 8\n# fail 0\n' } });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  // 输入：合回子代理处理完待合回清单
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 3：mergeback 正常结束
  assert.equal(merge.code, 0, `mergeback 应正常结束：${f_tail(merge.err || merge.out)}`);
  // 预期 1：npm test 恰好发起一次且工作目录是项目根（外部命令边界账本）
  const testCalls = f_testCalls(calls);
  assert.equal(testCalls.length, 1, `合回后应恰好发起一次 npm test，实际 ${testCalls.length} 次：${JSON.stringify(testCalls)}`);
  assert.equal(testCalls[0].cwd, f_ROOT, `npm test 应在项目根发起（期望 ${f_ROOT}，实际 ${testCalls[0].cwd}）`);
  // 预期 2：fulltest 留痕可查，被测提交等于合回后的 dev 提交（Git 独立观测）
  const devHead = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const check = await f_check(agent);
  assert.ok(check.fulltest, `loop check 应带 fulltest 字段：${JSON.stringify(check)}`);
  assert.equal(check.fulltest.status, 'passed', `真实通过应留痕为通过状态：${JSON.stringify(check.fulltest)}`);
  assert.equal(check.fulltest.commit, devHead, `被测提交应为合回后的 dev 提交（期望 ${devHead}，实际 ${check.fulltest.commit}）`);
});

/**
 * 场景：SC-02 npm test 进程无法启动时启动失败单独留痕、待处理保留，重新合回可重试启动。
 * 输入：【Git 世界】1 条待合回运行；上报周期完成后卸载内置 npm（mock-agent 装载即注册 litenvi 内置
 * npm，仅不注册用户级挡不住解析；卷内 npm 文件删除后 spawn 按真实 ENOENT 失败）；【命令】loop
 * mergeback → loop check → loop fulltest --result pass → 注册 npm（退出码 0）后再 loop mergeback。
 * 预期 1：启动失败与原因留痕（fulltest 字段 start-failed 状态带原因），notice 说明启动失败；
 * 预期 2：mergeback 正常结束、合回清单不归档（mergeQueue 保留）；预期 3：无真实结果时 fulltest
 * --result pass 被拒且 loop 仍待全量测试；预期 4：重新 mergeback 重试启动成功并按真实结果留痕。
 * 单号：BUG-20261212-010（EXPECT-02 / EXPECT-04）。
 */
test('SC-02 启动失败留痕待处理保留且重试可启动', async function testStartFailureRecordedRoundStaysPending(t) {
  const { agent, calls } = f_world(t);
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  // 输入：卸载内置 npm（npm test 进程无法启动 spawn ENOENT）。取路径用 t_defined 而非 command('npm')：
  // 后者取首候选，同进程内更早用例残留的用户级注册（卷复位后文件已清）会挡住系统卷条目。卸载放在上报
  // 周期之后：测试世界的 atb 装配要经内置 npm 安装（i_installedAtbEnv 只在缺 atb 时安装），此后本用例
  // 不再需要 npm；/mock-cmd 是持久卷，重试前回填空文件恢复，避免污染同进程后续用例的世界。
  const f_NPM_PATH = mgr.t_defined().find((p) => p.startsWith('/mock-cmd/') && p.endsWith('/npm'));
  assert.ok(f_NPM_PATH && fs.existsSync(f_NPM_PATH), `装配：内置 npm 应已随系统卷装入内存卷（实际 ${f_NPM_PATH || '未登记'}）`);
  fs.unlinkSync(f_NPM_PATH);
  // 合回（npm test 进程无法启动）
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 2：mergeback 本身正常结束
  assert.equal(merge.code, 0, `启动失败时 mergeback 仍应正常结束：${f_tail(merge.err || merge.out)}`);
  const check = await f_check(agent);
  // 预期 1：启动失败与原因单独留痕
  assert.ok(check.fulltest, `启动失败也应留痕 fulltest 字段：${JSON.stringify(check)}`);
  assert.equal(check.fulltest.status, 'start-failed', `应留痕为启动失败状态：${JSON.stringify(check.fulltest)}`);
  assert.ok(String(check.fulltest.reason || '').length > 0, `启动失败应留痕错误原因：${JSON.stringify(check.fulltest)}`);
  assert.match(String(check.notice || ''), /启动失败/, `notice 应说明启动失败：${JSON.stringify(check.notice)}`);
  // 预期 2：合回清单不归档（清单保留、无失败计数）
  assert.ok(Array.isArray(check.mergeQueue) && check.mergeQueue.length >= 1, `待处理状态应保留合回清单：${JSON.stringify(check.mergeQueue)}`);
  assert.equal(check.counts.mergeFailed, 0, `合回失败计数不应记账（合回本身成功）：${JSON.stringify(check.counts)}`);
  // 预期 3：无真实结果时手填通过不放行
  const recorded = await agent.run(['loop', 'fulltest', '--result', 'pass', '--summary', '手填通过（样例）', '--json']);
  assert.notEqual(recorded.code, 0, `启动失败后手填通过应被拒绝：${f_tail(recorded.out || recorded.err)}`);
  const check2 = await f_check(agent);
  assert.equal(check2.nextAction, 'fulltest', `不放行应保持待全量测试动作：${JSON.stringify(check2)}`);
  // 输入：注册 npm（退出码 0）后重新合回重试启动；同时回填内置 npm 的卷内空文件恢复持久系统卷
  //（重试解析命中 PATH 序在前的用户级 npm，回填不改变重试走向）
  f_installNpm(calls, { testStatus: 0, testStdout: '# tests 8\n# pass 8\n# fail 0\n' });
  fs.writeFileSync(f_NPM_PATH, '');
  const retry = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(retry.code, 0, `重试合回应正常结束：${f_tail(retry.err || retry.out)}`);
  const check3 = await f_check(agent);
  // 预期 4：重试启动成功并按真实结果留痕
  assert.ok(check3.fulltest, `重试后应留痕 fulltest 字段：${JSON.stringify(check3)}`);
  assert.equal(check3.fulltest.status, 'passed', `重试启动后应按真实结果留痕通过：${JSON.stringify(check3.fulltest)}`);
});

/**
 * 场景：SC-03 测试进程结束后真实退出结果、被测提交与日志原文留痕可查。
 * 输入：【Git 世界】1 条待合回运行；npm test 装配为退出码 0 带样例 TAP 输出；【命令】loop mergeback。
 * 预期 1：fulltest 留痕状态为通过且被测提交等于合回后的 dev 提交（Git 独立观测）；
 * 预期 2：日志路径留痕且指向 runtime/dispatch/ 下，日志原文含样例输出。
 * 单号：BUG-20261212-010（EXPECT-03）。
 */
test('SC-03 真实退出结果被测提交与日志留痕可查', async function testRealResultCommitLogRecorded(t) {
  const tap = '# tests 7\n# pass 7\n# fail 0\n';
  const { agent, git, f_ROOT, f_BOARD, calls } = f_world(t, { npm: { testStatus: 0, testStdout: tap } });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  // 输入：合回（ATB 发起 npm test 并等待结束）
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(merge.code, 0, `mergeback 应正常结束：${f_tail(merge.err || merge.out)}`);
  assert.equal(f_testCalls(calls).length, 1, `装配：npm test 应已发起一次：${JSON.stringify(f_testCalls(calls))}`);
  const devHead = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const check = await f_check(agent);
  // 预期 1：真实退出结果与被测提交留痕
  assert.ok(check.fulltest, `loop check 应带 fulltest 字段：${JSON.stringify(check)}`);
  assert.equal(check.fulltest.status, 'passed', `真实退出码 0 应留痕为通过：${JSON.stringify(check.fulltest)}`);
  assert.equal(check.fulltest.commit, devHead, `被测提交应为合回后的 dev 提交（期望 ${devHead}，实际 ${check.fulltest.commit}）`);
  // 预期 2：日志落盘且路径可查
  const logPath = String(check.fulltest.logPath || '');
  assert.ok(logPath, `日志路径应随留痕可查：${JSON.stringify(check.fulltest)}`);
  const resolved = path.isAbsolute(logPath) ? logPath : path.join(f_ROOT, logPath);
  assert.ok(resolved.startsWith(`${f_BOARD}/runtime/dispatch/`), `日志应落盘在 runtime/dispatch/ 下（实际 ${resolved}）`);
  assert.ok(fs.readFileSync(resolved, 'utf8').includes('# pass 7'), `日志原文应含测试输出（读 ${resolved}）`);
});

/**
 * 场景：SC-04 申报结果与真实结果不一致时手填留痕被拒、不放行下一轮。
 * 输入：【Git 世界】1 条待合回运行；npm test 装配为退出码 1（真实失败）；【命令】loop mergeback →
 * loop fulltest --result pass。
 * 预期 1：真实失败留痕为失败状态；预期 2：--result pass 与真实结果不一致被拒；
 * 预期 3：拒绝后 loop 仍待全量测试、fulltest 留痕保持真实失败。
 * 单号：BUG-20261212-010（EXPECT-04）。
 */
test('SC-04 申报与真实结果不一致时手填留痕被拒', async function testMismatchedHandFilledPassRejected(t) {
  const { agent, calls } = f_world(t, { npm: { testStatus: 1, testStdout: '# tests 8\n# pass 6\n# fail 2\nnot ok 8 - SRC-01 样例红灯\n' } });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  // 输入：合回（真实失败）
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(merge.code, 0, `mergeback 应正常结束：${f_tail(merge.err || merge.out)}`);
  const check = await f_check(agent);
  // 预期 1：真实失败留痕
  assert.ok(check.fulltest, `loop check 应带 fulltest 字段：${JSON.stringify(check)}`);
  assert.equal(check.fulltest.status, 'failed', `真实退出码 1 应留痕为失败：${JSON.stringify(check.fulltest)}`);
  assert.equal(f_testCalls(calls).length, 1, `装配：npm test 应恰好发起一次：${JSON.stringify(f_testCalls(calls))}`);
  // 输入：手填与真实结果不一致的通过
  const recorded = await agent.run(['loop', 'fulltest', '--result', 'pass', '--summary', '手填通过（样例）', '--json']);
  // 预期 2：申报与真实结果不一致被拒
  assert.notEqual(recorded.code, 0, `实跑失败却报通过应被拒绝：${f_tail(recorded.out || recorded.err)}`);
  const check2 = await f_check(agent);
  // 预期 3：拒绝后仍待全量测试且留痕保持真实结果
  assert.equal(check2.nextAction, 'fulltest', `被拒后不应放行下一轮（保持待全量测试）：${JSON.stringify(check2)}`);
  assert.equal(check2.fulltest && check2.fulltest.status, 'failed', `留痕应保持真实失败：${JSON.stringify(check2.fulltest)}`);
});

/**
 * 场景：SC-05 同一轮全量测试不因重复核对或恢复调度而重复启动。
 * 输入：【Git 世界】1 条待合回运行；npm test 装配为退出码 0；【命令】loop mergeback →
 * 两次 loop check → 再次 loop mergeback（恢复调度）。
 * 预期 1：首次合回后 npm test 恰好发起一次；预期 2：重复核对与再次合回后发起次数保持一次，
 * fulltest 留痕原样呈现（已完成的轮次不重跑）。
 * 单号：BUG-20261212-010（EXPECT-05）。
 */
test('SC-05 重复核对与恢复调度不重复启动同一轮测试', async function testRepeatedCheckAndMergebackDoNotRestart(t) {
  const { agent, calls } = f_world(t, { npm: { testStatus: 0, testStdout: '# tests 8\n# pass 8\n# fail 0\n' } });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  // 输入：首次合回
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(merge.code, 0, `mergeback 应正常结束：${f_tail(merge.err || merge.out)}`);
  // 预期 1：恰好发起一次
  assert.equal(f_testCalls(calls).length, 1, `合回后应恰好发起一次 npm test：${JSON.stringify(f_testCalls(calls))}`);
  // 输入：重复核对 + 恢复调度（再次 mergeback）
  await f_check(agent);
  await f_check(agent);
  const again = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(again.code, 0, `恢复调度应正常返回：${f_tail(again.err || again.out)}`);
  // 预期 2：发起次数保持一次，留痕原样呈现
  assert.equal(f_testCalls(calls).length, 1, `重复核对与恢复调度不得再次发起 npm test：${JSON.stringify(f_testCalls(calls))}`);
  const check = await f_check(agent);
  assert.ok(check.fulltest && check.fulltest.status === 'passed', `已完成结果应原样呈现：${JSON.stringify(check.fulltest)}`);
});

/**
 * 场景：SC-06 真实失败经 --rerun 复测后按真实结果归档放行；不一致申报在复测前后都被拒。
 * 输入：【Git 世界】1 条待合回运行；npm test 先装配为退出码 1、复测前改为退出码 0；【命令】
 * loop mergeback → loop fulltest --result pass（被拒）→ 修复后 loop fulltest --rerun →
 * loop fulltest --result pass --summary。
 * 预期 1：真实失败留痕且不一致申报被拒；预期 2：--rerun 由 ATB 重新发起一次测试并按新真实结果留痕；
 * 预期 3：与真实结果一致的通过留痕归档放行——合回清单计数清零、loop 回空闲可开新一轮。
 * 单号：BUG-20261212-010（EXPECT-06 / EXPECT-04）。
 */
test('SC-06 失败经复测后按真实结果归档放行', async function testFailRetestAndArchiveByRealResult(t) {
  const { agent, calls, npmState } = f_world(t, { npm: { testStatus: 1, testStdout: '# tests 8\n# pass 6\n# fail 2\nnot ok 8 - SRC-01 样例红灯\n' } });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  // 输入：合回（真实失败）
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(merge.code, 0, `mergeback 应正常结束：${f_tail(merge.err || merge.out)}`);
  const check = await f_check(agent);
  // 预期 1：真实失败留痕、不一致申报被拒
  assert.ok(check.fulltest && check.fulltest.status === 'failed', `真实失败应留痕：${JSON.stringify(check.fulltest)}`);
  const early = await agent.run(['loop', 'fulltest', '--result', 'pass', '--summary', '手填通过（样例）', '--json']);
  assert.notEqual(early.code, 0, `实跑失败却报通过应被拒绝：${f_tail(early.out || early.err)}`);
  // 输入：修复后显式复测（npm test 改为退出码 0）
  npmState.testStatus = 0;
  npmState.testStdout = '# tests 8\n# pass 8\n# fail 0\n';
  const rerun = await agent.run(['loop', 'fulltest', '--rerun', '--json']);
  assert.equal(rerun.code, 0, `--rerun 复测应正常结束：${f_tail(rerun.err || rerun.out)}`);
  // 预期 2：复测由 ATB 重新发起一次并按新真实结果留痕
  assert.equal(f_testCalls(calls).length, 2, `复测应再发起一次 npm test（共 2 次）：${JSON.stringify(f_testCalls(calls))}`);
  const check2 = await f_check(agent);
  assert.ok(check2.fulltest && check2.fulltest.status === 'passed', `复测通过应取代旧结果：${JSON.stringify(check2.fulltest)}`);
  // 输入：与真实结果一致的通过留痕
  const recorded = await agent.run(['loop', 'fulltest', '--result', 'pass', '--summary', '红灯已修复，复测通过（样例）', '--json']);
  // 预期 3：归档放行——计数清零、loop 回空闲可开新一轮
  assert.equal(recorded.code, 0, `与真实结果一致的留痕应成功：${f_tail(recorded.err || recorded.out)}`);
  const check3 = await f_check(agent);
  assert.notEqual(check3.nextAction, 'fulltest', `归档后不应停留在待全量测试动作：${JSON.stringify(check3)}`);
  assert.match(String(check3.notice || ''), /新一轮/, `回空闲后应提示可开新一轮：${JSON.stringify(check3.notice)}`);
  assert.equal(check3.counts.pendingMerge, 0, `归档后待合回应清零：${JSON.stringify(check3.counts)}`);
  assert.equal(check3.counts.mergeFailed, 0, `归档后合回失败应清零：${JSON.stringify(check3.counts)}`);
  assert.match(JSON.stringify(check3), /复测通过/, `全量结果摘要应可查：${JSON.stringify(check3)}`);
});

/**
 * 场景：SC-07（护栏）并发度 = 1 保持现行收口流程：上报即合回，不自动启动全量测试。
 * 输入：【Git 世界】派发设置 codex.devConcurrency = 1；1 条已计划条目经完整上报交回执。
 * 预期 1：回执即自动合回（dev 有新提交）；预期 2：npm test 发起次数为零，loop 不进入待全量测试相位。
 * 单号：BUG-20261212-010（边界不变式护栏，不随本单登记）。
 */
test('SC-07 并发度为一不自动启动全量测试', async function testConcurrencyOneDoesNotAutoStart(t) {
  const { agent, git, calls } = f_world(t, { devConcurrency: 1, npm: { testStatus: 0, testStdout: '# tests 1\n# pass 1\n# fail 0\n' } });
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：并发度 = 1 的完整上报周期（report + receipt reported）
  const { claim, receipt } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  // 预期 1：上报即合回（dev 有新提交）
  const auto = (receipt && receipt.autoCommit) || {};
  assert.ok(Array.isArray(auto.commits) && auto.commits.length > 0, `并发度 1 应上报即合回：${JSON.stringify(receipt)}`);
  assert.notEqual(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, 'dev 分支应有合回新提交');
  // 预期 2：不自动启动全量测试、不进入待全量测试相位
  assert.equal(f_testCalls(calls).length, 0, `并发度 1 不得自动发起 npm test：${JSON.stringify(f_testCalls(calls))}`);
  const check = await f_check(agent);
  assert.notEqual(check.status, 'fulltest', `并发度 1 不应进入待全量测试相位：${check.status}`);
  assert.equal(check.fulltest, undefined, `并发度 1 不应留痕全量测试：${JSON.stringify(check)}`);
});
