// 覆盖面：AI 开发三并发子代理与串行合回机制（REQ-20261212-001）——并发领取、上报延迟合回、
// mergeback 编排触发、分析互斥等待、逐条串行合回失败不阻塞、全量测试留痕相位。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实认领 / 上报 / 回执 / 编排；
// 环境边界走 litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git），
// npm 边界装配 lint 成功与合回后 ATB 自动发起的 npm test 成功（BUG-20261212-010 起合回完成即由
// ATB 发起一次全量测试，SC-05 / SC-06 的合回路径会触发该边界，按通过装配不影响本单断言）。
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

// 私有：承接收口合回验证的 npm run lint（成功）与合回后 ATB 自动发起的 npm test（通过，
// BUG-20261212-010 起合回路径触发）；其余 npm 参数按未装配失败。
function f_lintCommand() {
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv) {
      if (argv[0] === 'run' && argv[1] === 'lint') return { status: 0, stdout: '', stderr: '' };
      if (argv[0] === 'test') return { status: 0, stdout: '# tests 4\n# pass 4\n# fail 0\n', stderr: '' };
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm run lint 与 npm test\n' };
    },
  });
}

// 私有：装配独立项目（Git 世界 dev 基线 + N 条已计划条目）并返回 Agent 与 Git 观测句柄。
// 条目状态与文档属测试夹具装配（内存卷样例世界），不是看板应用数据直写。
function f_world(t, { items = 4 } = {}) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-dev-concurrency-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); });
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  f_lintCommand();
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  // 被测项目用不含 litenvi-node 的最小清单：本单验证并发与合回编排，不把用例登记等 litenvi 专属门槛混进来。
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  for (let i = 1; i <= items; i++) {
    const id = `REQ-20261212-10${i}`;
    fs.writeFileSync(`${f_BOARD}/runtime/status/${id}.json`, JSON.stringify({ id, type: 'requirement', status: 'planned', title: `并发条目 ${i}`, createdAt: `2026-12-12T00:0${i}:00Z`, history: [] }));
    const doc = `${f_BOARD}/data/requirements/${id}`;
    fs.mkdirSync(doc, { recursive: true });
    fs.writeFileSync(`${doc}/README.md`, `# ${id} 并发条目 ${i}\n`);
    fs.writeFileSync(`${doc}/design.md`, `# 设计 ${id}\n`);
  }
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 REQ-20261212-001']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git, f_ROOT, f_BOARD };
}

// 私有：模拟开发子代理完整上报——loop next、认领、在工作区写实现文件、report（报告由 CLI 生成）、receipt。
// 返回 { claim, receipt }：receipt 为解析后的回执 JSON（失败时 null）。
async function f_reportCycle(agent, owner) {
  const claimed = await agent.run(['loop', 'next', '--by', owner, '--json']);
  if (claimed.code !== 0) return { claim: null, receipt: null, claimErr: claimed.err || claimed.out };
  const claim = JSON.parse(claimed.out.trim());
  if (!claim.itemId) return { claim: null, receipt: null, claimErr: claimed.out };
  const claimedNow = await agent.run(['claim', claim.itemId, '--by', owner, '--run', claim.runId]);
  if (claimedNow.code !== 0) return { claim: null, receipt: null, claimErr: claimedNow.err || claimedNow.out };
  const worktree = (await agent.json(['show', claim.itemId])).worktree;
  // 在工作区写一个实现文件（与既有收口用例同口径）；test-report.md 由 atb report 在工作区条目目录生成，
  // 夹具不手写——loop next 返回的 itemDir 是看板目录，手写会在合回时与工作区里的报告冲突。
  fs.mkdirSync(path.join(worktree.path, 'src'), { recursive: true });
  fs.writeFileSync(path.join(worktree.path, 'src', `feat-${owner}.js`), `export const feat = '${owner}';\n`);
  const reportRun = await agent.run(['report', claim.itemId, '--framework', 'node --test', '--summary', '样例上报', '--by', owner, '--run', claim.runId]);
  if (reportRun.code !== 0) return { claim, receipt: null, reportErr: reportRun.err || reportRun.out }
  const receiptRun = await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  const receipt = receiptRun.code === 0 ? JSON.parse(receiptRun.out.trim()) : null;
  return { claim, receipt };
}

// 私有：种一条活跃分析运行（runtime/refine/runs 账本，SPEC-08 的分析活跃判定面）。
function f_seedActiveRefineRun(f_BOARD) {
  const runId = 'run-refine-active-1';
  fs.mkdirSync(`${f_BOARD}/runtime/refine/runs/${runId}`, { recursive: true });
  fs.writeFileSync(`${f_BOARD}/runtime/refine/runs/${runId}/run.json`, JSON.stringify({
    version: 1, runId, itemId: 'REQ-20261211-001', owner: 'r1', mode: 'subagent',
    createdAt: '2026-12-12T04:00:00.000Z', startedAt: '2026-12-12T04:00:05.000Z', phase: 'running',
  }));
}

// 私有：断言消息里只放可打印净化后的命令输出尾部——CLI 用法/帮助输出含控制字节，原样内嵌
// 断言消息会卡住 node:test 的失败报告器（实测），故统一过 f_tail。
function f_tail(value) {
  return String(value ?? '').replace(/[^\x20-\x7e\u4e00-\u9fff]/g, ' ').trim().slice(0, 200);
}

// 私有：loop check --json 快照。
async function f_check(agent) {
  return await agent.json(['loop', 'check', '--json']);
}

/**
 * 场景：SC-01 并发度缺省 3 时三个开发子代理可同时在途领取不同条目，第 4 个领取被拒并说明并发已满。
 * 输入：【Git 世界】4 条已计划条目，无并发度设置（取缺省 3）；【命令】三个 worker 依次 loop next
 * （前一个保持在途不收尾）、第 4 个领取、w1 上报后第 4 条目再领取。
 * 预期 1：w1/w2/w3 三条 loop next 全部成功且认领到 3 个不同条目；预期 2：第 4 个领取被拒且
 * 错误说明并发已满；预期 3：w1 上报（释放并发位）后第 4 条目可被领取。
 * 单号：REQ-20261212-001（SPEC-01/SPEC-02）。
 */
test('SC-01 并发度缺省三时三个子代理同时在途且第四个被拒', async function testThreeConcurrentClaimsDefault(t) {
  const { agent, f_BOARD } = f_world(t);
  // 输入：三个在途领取（前一个不收尾）
  const w1 = await agent.run(['loop', 'next', '--by', 'w1', '--json']);
  const w2 = await agent.run(['loop', 'next', '--by', 'w2', '--json']);
  const w3 = await agent.run(['loop', 'next', '--by', 'w3', '--json']);
  // 预期 1：三个领取全部成功且互不相同
  // 预期 1：三个领取全部成功且互不相同（拒绝按退出码 0 的 stop 载荷返回，认领成功以 itemId 判定）
  const claimOf = (r) => JSON.parse(r.out.trim());
  assert.ok(claimOf(w1).itemId, `w1 领取应成功：${f_tail(w1.out)}`);
  assert.ok(claimOf(w2).itemId, `w2 领取应成功（并发度 3 允许三个在途）：${f_tail(w2.out)}`);
  assert.ok(claimOf(w3).itemId, `w3 领取应成功（并发度 3 允许三个在途）：${f_tail(w3.out)}`);
  const claimed = [w1, w2, w3].map((r) => claimOf(r).itemId);
  assert.equal(new Set(claimed).size, 3, `三个子代理应认领三个不同条目：${JSON.stringify(claimed)}`);
  // 预期 2：第 4 个领取被拒并说明并发已满（stop 载荷，拒绝原因写并发已满）
  const w4 = await agent.run(['loop', 'next', '--by', 'w4', '--json']);
  const w4p = claimOf(w4);
  assert.ok(!w4p.itemId, '第 4 个领取不应认领条目（在途已达并发度）');
  assert.match(String(w4p.notice || ''), /并发已满/, `拒绝说明应含并发已满：${f_tail(w4.out)}`);
  // 输入：w1 上报（并发位释放）后第 4 条目再领取
  const cycle1 = await f_reportCycle(agent, 'w1');
  assert.ok(cycle1.claim, '装配：w1 上报周期应成功');
  const again = await agent.run(['loop', 'next', '--by', 'w4', '--json']);
  // 预期 3：并发位释放后第 4 条目可领取
  assert.equal(again.code, 0, `w1 上报后第 4 条目应可领取：${f_tail(again.err || again.out)}`);
  assert.equal(JSON.parse(again.out.trim()).itemId, 'REQ-20261212-104', '释放位后应领到剩余条目');
});

/**
 * 场景：SC-02 并发 > 1 时上报延迟合回：receipt 只标待合回，dev 无新提交，条目待测试。
 * 输入：【Git 世界】1 条已计划条目；w1 认领后在工作区写实现文件并上报（report + receipt，报告由 CLI 生成）。
 * 预期 1：receipt 无自动合回提交（dev 无新提交）；预期 2：check 待合回计数 1 且合回清单含该运行
 * （state=pending）；预期 3：条目处于待测试（in-progress + agentCompletedAt）。
 * 单号：REQ-20261212-001（SPEC-04）。
 */
test('SC-02 并发大于一时上报只标待合回不合回', async function testReportDefersMergeWhenConcurrent(t) {
  const { agent, git, f_BOARD } = f_world(t, { items: 1 });
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const { claim, receipt } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：w1 认领应成功');
  // 预期 1：无自动合回提交
  const auto = (receipt && receipt.autoCommit) || {};
  assert.equal(Array.isArray(auto.commits) && auto.commits.length > 0, false, `并发>1 时上报不应自动合回：${JSON.stringify(receipt)}`);
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, 'dev 分支不应有新提交');
  // 预期 2：待合回计数与合回清单
  const check = await f_check(agent);
  assert.equal(check.counts.pendingMerge, 1, `待合回应为 1：${JSON.stringify(check.counts)}`);
  const queue = check.mergeQueue || [];
  assert.deepEqual(queue.map((e) => e.runId), [claim.runId], `合回清单应含该运行：${JSON.stringify(queue)}`);
  assert.equal(queue[0] && queue[0].state, 'pending', '清单条目应为待合回');
  // 预期 3：条目待测试
  const item = JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/status/${claim.itemId}.json`, 'utf8'));
  assert.equal(item.status, 'in-progress', '上报后条目应处于待测试（in-progress）');
  assert.ok(item.agentCompletedAt, '上报后应有 agentCompletedAt（待测试口径）');
});

/**
 * 场景：SC-03 串行合回编排触发：在途清零且有待合回时 check 给出 mergeback 与清单。
 * 输入：【Git 世界】1 条已计划条目经完整上报成为待合回；无在途、无活跃分析；【命令】loop check。
 * 预期 1：nextAction=mergeback；预期 2：待合回计数=1 且清单 1 条 state=pending；
 * 预期 3：无活跃分析时 notice 不报分析等待。
 * 单号：REQ-20261212-001（SPEC-05）。
 */
test('SC-03 在途清零有待合回时编排给出 mergeback', async function testCheckEmitsMergebackAction(t) {
  const { agent, f_BOARD } = f_world(t, { items: 1 });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  const check = await f_check(agent);
  // 预期 1：给出 mergeback 动作
  assert.equal(check.nextAction, 'mergeback', `应给出 mergeback 动作：${JSON.stringify(check)}`);
  // 预期 2：待合回计数与清单
  assert.equal(check.counts.pendingMerge, 1, `待合回应为 1：${JSON.stringify(check.counts)}`);
  assert.equal((check.mergeQueue || []).length, 1, '合回清单应有 1 条');
  // 预期 3：无活跃分析时不报分析等待
  assert.doesNotMatch(String(check.notice || ''), /等待.*分析/, `不应误报分析等待：${JSON.stringify(check.notice)}`);
});

/**
 * 场景：SC-04 分析互斥等待：有活跃分析运行时合回暂不触发，check 说明等待原因且保留待合回清单。
 * 输入：【Git 世界】1 条待合回运行；【账本】phase=running 的活跃分析运行；【命令】loop check。
 * 预期 1：nextAction 不进入 mergeback；预期 2：notice 说明合回等待分析完成；
 * 预期 3：待合回计数保持 1（条件不满足不丢弃清单）。
 * 单号：REQ-20261212-001（SPEC-05）。
 */
test('SC-04 活跃分析时合回等待并说明原因', async function testMergebackWaitsForActiveAnalysis(t) {
  const { agent, f_BOARD } = f_world(t, { items: 1 });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  f_seedActiveRefineRun(f_BOARD);
  const check = await f_check(agent);
  // 预期 1：不进入 mergeback
  assert.notEqual(check.nextAction, 'mergeback', '分析活跃时不应进入 mergeback');
  // 预期 2：notice 说明等待分析
  assert.match(String(check.notice || ''), /分析/, `notice 应说明等待分析：${JSON.stringify(check.notice)}`);
  // 预期 3：待合回清单保留
  assert.equal(check.counts.pendingMerge, 1, `待合回应保持 1：${JSON.stringify(check.counts)}`);
});

/**
 * 场景：SC-05 逐条串行合回且失败不阻塞：A 合回失败留痕，B 合回成功，处理完进入待全量相位。
 * 输入：【Git 世界】2 条待合回运行（两个真实上报周期）；【Git 注入】dev 合回的第一次 commit 失败
 * （只影响队首 A）；【命令】loop mergeback。
 * 预期 1：mergeback 退出码 0（整体不因单条失败而失败）；预期 2：B 合回成功、A 留痕失败含原因、
 * 合回失败计数 1；预期 3：check 进入 fulltest 相位与动作。
 * 单号：REQ-20261212-001（SPEC-06/SPEC-07）。
 */
test('SC-05 串行合回失败不阻塞并进入待全量相位', async function testMergebackSerialSkipsFailure(t) {
  const { agent, git, f_BOARD } = f_world(t, { items: 2 });
  const a = await f_reportCycle(agent, 'w1');
  const b = await f_reportCycle(agent, 'w2');
  const checkBefore = await f_check(agent);
  assert.equal(checkBefore.counts.pendingMerge, 2, `装配：两条待合回应就绪：${JSON.stringify(checkBefore.counts)}`);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：注入合回首次 commit 失败（一次后恢复）
  let injected = false;
  mgr.command('git').t_onRun((call) => {
    if (!injected && call.argv[0] === 'commit') {
      injected = true;
      return { status: 1, stdout: '', stderr: 'fatal: 注入的合回失败（样例世界）' };
    }
    return undefined;
  });
  t.after(() => mgr.command('git').t_onRun(null));
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1：mergeback 正常结束
  assert.equal(merge.code, 0, `mergeback 应存在并正常结束：${f_tail(merge.err || merge.out)}`);
  // 预期 2：B 成功、A 失败留痕
  const check = await f_check(agent);
  const queue = check.mergeQueue || [];
  const ea = queue.find((e) => e.runId === a.claim.runId);
  const eb = queue.find((e) => e.runId === b.claim.runId);
  assert.ok(eb && eb.state === 'merged', `B 应合回成功：${JSON.stringify(queue)}`);
  assert.ok(ea && ea.state === 'failed', `A 应留痕失败：${JSON.stringify(queue)}`);
  assert.ok(ea && String(ea.reason || '').length > 0, '失败条目应留痕原因');
  assert.equal(check.counts.mergeFailed, 1, `合回失败计数应为 1：${JSON.stringify(check.counts)}`);
  assert.notEqual(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, 'B 合回应推进 dev');
  // 预期 3：进入待全量相位
  assert.equal(check.status, 'fulltest', `处理完应进入待全量相位：${check.status}`);
  assert.equal(check.nextAction, 'fulltest', '待全量相位应给出 fulltest 动作');
});

/**
 * 场景：SC-06 全量测试留痕与相位回收：fulltest 留痕落账本，处置后 loop 回 idle 可开新一轮。
 * 输入：【Git 世界】1 条待合回运行；【命令】loop mergeback（合回进入待全量）→ loop fulltest --result pass。
 * 预期 1：fulltest 留痕成功且 check 可见全量结果；预期 2：留痕后回到可开新一轮状态（提示含「新一轮」）；
 * 预期 3：待合回与合回失败计数清零。
 * 单号：REQ-20261212-001（SPEC-07）。
 */
test('SC-06 全量留痕后 loop 回 idle', async function testFulltestRecordReturnsIdle(t) {
  const { agent, f_BOARD } = f_world(t, { items: 1 });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(merge.code, 0, '装配：mergeback 应成功（子命令缺失）');
  // 输入：全量结果留痕
  const recorded = await agent.run(['loop', 'fulltest', '--result', 'pass', '--summary', '全量通过（样例）', '--json']);
  // 预期 1：留痕成功
  assert.equal(recorded.code, 0, `fulltest 留痕应成功：${f_tail(recorded.err || recorded.out)}`);
  const check = await f_check(agent);
  assert.match(JSON.stringify(check), /全量通过/, `check 应可见全量结果：${JSON.stringify(check)}`);
  // 预期 2：回到可开新一轮状态
  assert.notEqual(check.nextAction, 'fulltest', '处置完毕不应停留在 fulltest 动作');
  assert.match(String(check.notice || ''), /新一轮/, `回 idle 后应提示可开新一轮：${JSON.stringify(check.notice)}`);
  // 预期 3：计数清零
  assert.equal(check.counts.pendingMerge, 0, `待合回应清零：${JSON.stringify(check.counts)}`);
  assert.equal(check.counts.mergeFailed, 0, `合回失败应清零：${JSON.stringify(check.counts)}`);
});
