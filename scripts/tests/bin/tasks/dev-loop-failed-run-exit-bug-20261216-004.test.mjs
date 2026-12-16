// 覆盖面：AI 开发调度核对把已收尾失败运行判为异常相位且无解除出口（BUG-20261216-004）——
// 已收尾（终态）失败运行不再列为「收尾未完成的异常相位」；safeToContinue=false 的项目暂停
// 提示指向真实解除入口 atb loop resume；解除后调度恢复、已收尾账本原样保留。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实领取 / 失败回执 / loop check / loop resume；
// 环境边界走 litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git）。
// 事故形态的残留账本（已收尾 failed 运行）按真实事故账本字段形状种入内存卷（夹具装配）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import os from 'litenvi-node/lite-os.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import path from 'node:path';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));

// 私有：装配独立项目（Git 世界 dev 基线 + N 条已计划条目）。默认不写派发设置（并发度取缺省 3
// 的并发模式——异常运行判定只在并发模式核对，与本单事故场景一致）；concurrency=1 时显式写
// 串行设置（项目暂停真实落占用的模式）。
function f_world(t, { items = 2, concurrency = null } = {}) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-failed-run-exit-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); });
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  if (concurrency === 1) {
    fs.writeFileSync(`${f_BOARD}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency: 1 } }));
  }
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  // 被测项目用不含 litenvi-node 的最小清单：本单验证调度核对与解除出口，不混入 litenvi 专属门槛。
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  for (let i = 1; i <= items; i++) {
    const id = `REQ-20261216-10${i}`;
    fs.writeFileSync(`${f_BOARD}/runtime/status/${id}.json`, JSON.stringify({ id, type: 'requirement', status: 'planned', title: `调度恢复条目 ${i}`, createdAt: `2026-12-16T00:0${i}:00Z`, history: [] }));
    const doc = `${f_BOARD}/data/requirements/${id}`;
    fs.mkdirSync(doc, { recursive: true });
    fs.writeFileSync(`${doc}/README.md`, `# ${id} 调度恢复条目 ${i}\n`);
    fs.writeFileSync(`${doc}/design.md`, `# 设计 ${id}\n`);
  }
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 BUG-20261216-004']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), f_ROOT, f_BOARD };
}

// 私有：断言消息里只放可打印净化后的命令输出尾部（CLI 输出含控制字节，原样内嵌会卡失败报告器）。
function f_tail(value) {
  return String(value ?? '').replace(/[^\x20-\x7e\u4e00-\u9fff]/g, ' ').trim().slice(0, 200);
}

// 私有：种一条已收尾的失败运行——字段按真实事故账本（run-20261215-1045）形状：终态 failed、
// safeToContinue=false、有回执与 finishedAt、工作区已停放、无批次、executor=subagent。
// 属内存卷样例世界的夹具装配（模拟中断残留账本），不是看板应用数据直写。
function f_seedClosedFailedRun(f_BOARD, f_ROOT, itemId) {
  const runId = 'run-20261008-9001';
  fs.mkdirSync(`${f_BOARD}/runtime/dispatch/runs/${runId}`, { recursive: true });
  fs.writeFileSync(`${f_BOARD}/runtime/dispatch/runs/${runId}/run.json`, JSON.stringify({
    runId,
    itemId,
    owner: 'w1',
    executor: 'subagent',
    createdAt: '2026-12-15T13:37:22.005Z',
    startedAt: null,
    phase: 'failed',
    childSessionId: null,
    attempts: 1,
    cancelRequested: false,
    reason: '中断残留：会话遗留，条目已被人工驳回为待接受，无存活执行者',
    reportRef: null,
    treeSnapshot: { entries: {} },
    updatedAt: '2026-12-15T16:55:44.248Z',
    finishedAt: '2026-12-15T16:55:44.154Z',
    safeToContinue: false,
    worktree: { path: `${f_ROOT}-worktrees/${itemId}`, state: 'parked', bookmark: 'atb/parked-sample' },
  }));
  fs.writeFileSync(`${f_BOARD}/runtime/dispatch/runs/${runId}/receipt.json`, JSON.stringify({
    version: 1, runId, itemId, result: 'failed',
    reason: '中断残留：会话遗留，条目已被人工驳回为待接受，无存活执行者', safeToContinue: false,
  }));
  return runId;
}

// 私有：模拟开发子代理以失败回执收尾（loop next → claim → run receipt failed；
// 不带 --safe-to-continue，safeToContinue=false，实施占用被标记项目暂停）。
async function f_failedCycle(agent, owner, reason) {
  const next = await agent.run(['loop', 'next', '--by', owner, '--json']);
  const claim = JSON.parse(next.out.trim());
  assert.ok(claim.itemId, `装配：${owner} 领取应成功：${f_tail(next.err || next.out)}`);
  const claimed = await agent.run(['claim', claim.itemId, '--by', owner, '--run', claim.runId]);
  assert.equal(claimed.code, 0, `装配：${owner} 认领应成功：${f_tail(claimed.err || claimed.out)}`);
  const receiptRun = await agent.run(['run', 'receipt', claim.runId, '--result', 'failed', '--reason', reason, '--json']);
  assert.equal(receiptRun.code, 0, `装配：失败回执应收尾成功：${f_tail(receiptRun.err || receiptRun.out)}`);
  return claim;
}

/**
 * 场景：SC-01 已收尾的失败运行不再被判为「收尾未完成的异常相位」，调度核对恢复可继续。
 * 输入：【内存 Git 世界】并发度取缺省 3，队列 1 条已计划条目；【账本】按真实事故形状种入一条
 * 已收尾失败运行（phase=failed、safeToContinue=false、有回执与 finishedAt、工作区已停放）；
 * 【命令】loop check，随后 loop next。
 * 预期 1：check 不再因该运行 needs_attention（为 continue），提示无「异常相位」表述、
 * 不再建议 atb run receipt；预期 2：loop next 能领取队列条目（调度恢复）；
 * 预期 3：已收尾运行账本原样保留（phase/safeToContinue 不被改写）。
 * 单号：BUG-20261216-004（EXPECT-01）。
 */
test('SC-01 已收尾失败运行不再判为异常相位且调度可继续', async function testFinalizedFailedRunNotFlaggedAbnormal(t) {
  const { agent, f_BOARD, f_ROOT } = f_world(t, { items: 1 });
  const runId = f_seedClosedFailedRun(f_BOARD, f_ROOT, 'REQ-20261216-101');
  // 输入：执行核对
  const check = await agent.json(['loop', 'check', '--json']);
  // 预期 1：已收尾失败运行不再触发 needs_attention，提示不再给死路出口
  assert.equal(check.nextAction, 'continue', `已收尾失败运行不应让核对停在 needs_attention：${JSON.stringify(check)}`);
  const notice = String(check.notice || '');
  assert.doesNotMatch(notice, /异常相位/, `提示不应把已收尾运行表述为异常相位：${notice}`);
  assert.doesNotMatch(notice, /atb run receipt/, `提示不应再建议对已收尾运行交回执：${notice}`);
  // 预期 2：调度真实恢复——loop next 可领取队列条目
  const next = await agent.run(['loop', 'next', '--by', 'w2', '--json']);
  assert.equal(next.code, 0, `loop next 应成功：${f_tail(next.err || next.out)}`);
  assert.equal(JSON.parse(next.out.trim()).itemId, 'REQ-20261216-101', '应领到队列条目');
  // 预期 3：旧账本原样保留（不复活、不改写）
  const run = JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/dispatch/runs/${runId}/run.json`, 'utf8'));
  assert.equal(run.phase, 'failed', '已收尾运行的账本应保持 failed');
  assert.equal(run.safeToContinue, false, '已收尾运行的 safeToContinue 留痕应保持 false');
});

/**
 * 场景：SC-02 项目暂停期间核对如实呈现待人工处理，提示指向真实可执行的解除入口。
 * 输入：【内存 Git 世界】串行项目（并发度 = 1，失败回执的项目暂停真实落占用），队列 2 条
 * 已计划条目；【命令】子代理真实执行失败收尾（loop next → claim → run receipt failed），随后
 * loop check 与 loop next。
 * 预期 1：失败收尾后实施占用带暂停标记（装配基线，独立核对 impl.lock）；预期 2：暂停未解除
 * 期间 check 如实返回 needs_attention（不再谎报 continue），提示给出 atb loop resume 并定位
 * 来源运行，不引用已移除的「暂停→恢复」、不显示「批次 未知」、不建议 run receipt；
 * 预期 3：领取被拒且错误说明给出同一解除入口。
 * 单号：BUG-20261216-004（EXPECT-02）。
 */
test('SC-02 项目暂停如实呈现并指向真实解除入口', async function testPausedProjectNoticeNamesRealExit(t) {
  const { agent, f_BOARD } = f_world(t, { items: 2, concurrency: 1 });
  const closed = await f_failedCycle(agent, 'w1', '环境级失败（样例）');
  // 预期 1：装配基线——失败回执后实施占用带暂停标记（独立读锁文件核对）
  const lock = JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/.locks/impl.lock`, 'utf8'));
  assert.equal(lock.attention, true, '失败回执后实施占用应带暂停标记');
  // 输入：执行核对与领取
  const check = await agent.json(['loop', 'check', '--json']);
  const notice = String(check.notice || '');
  // 预期 2：暂停未解除时核对如实待人工处理，并给出真实解除入口
  assert.equal(check.nextAction, 'needs_attention', `暂停未解除时核对应如实呈现 needs_attention：${JSON.stringify(check)}`);
  assert.match(notice, /loop resume/, `暂停提示应给出 atb loop resume 解除入口：${notice}`);
  assert.match(notice, new RegExp(closed.runId), `暂停提示应定位到来源运行：${notice}`);
  assert.doesNotMatch(notice, /暂停→恢复/, `提示不应再引用已移除的暂停→恢复入口：${notice}`);
  assert.doesNotMatch(notice, /批次 未知/, `提示不应显示「批次 未知」这类无效定位：${notice}`);
  assert.doesNotMatch(notice, /atb run receipt/, `提示不应把 run receipt 当已收尾运行的出口：${notice}`);
  // 预期 3：领取被拒且错误说明给出同一出口
  const next = await agent.run(['loop', 'next', '--by', 'w2', '--json']);
  assert.notEqual(next.code, 0, `暂停未解除时领取应被拒：${f_tail(next.out)}`);
  assert.match(String(next.err || next.out), /loop resume/, `领取被拒的说明应给出同一解除入口：${f_tail(next.err || next.out)}`);
});

/**
 * 场景：SC-03 解除入口真实可执行：暂停解除、核对与调度恢复、重复执行幂等、已收尾账本原样保留。
 * 输入：【内存 Git 世界】同 SC-02 的串行失败收尾暂停现场；【命令】loop resume --reason（人工
 * 核对结论），随后 loop check、重复 loop resume、loop next。
 * 预期 1：resume 退出码 0 且实施占用暂停标记解除；预期 2：核对不再 needs_attention；
 * 预期 3：重复 resume 幂等且不再出现暂停提示；预期 4：loop next 领到剩余条目；
 * 预期 5：已收尾失败运行账本原样保留。
 * 单号：BUG-20261216-004（EXPECT-03）。
 */
test('SC-03 解除入口真实可执行并恢复调度', async function testLoopResumeReleasesPauseAndRestoresScheduling(t) {
  const { agent, f_BOARD } = f_world(t, { items: 2, concurrency: 1 });
  const closed = await f_failedCycle(agent, 'w1', '环境级失败（样例）');
  const implLock = `${f_BOARD}/runtime/.locks/impl.lock`;
  // 输入：人工核对遗留改动后解除暂停
  const resume = await agent.run(['loop', 'resume', '--reason', '已核对遗留改动，工作区现场保留（样例）', '--json']);
  // 预期 1：解除入口真实存在且执行成功，暂停标记解除
  assert.equal(resume.code, 0, `atb loop resume 应真实存在且退出码 0：${f_tail(resume.err || resume.out)}`);
  assert.equal(fs.existsSync(implLock), false, `实施占用的暂停标记应解除：${fs.existsSync(implLock) ? fs.readFileSync(implLock, 'utf8') : '已删除'}`);
  // 预期 2：核对恢复（静默期无在途，解除后应离开 needs_attention）
  const check = await agent.json(['loop', 'check', '--json']);
  assert.notEqual(check.nextAction, 'needs_attention', `暂停解除后核对不应再 needs_attention：${JSON.stringify(check)}`);
  // 预期 3：重复解除幂等（无暂停时正常结束、无副作用）
  const again = await agent.run(['loop', 'resume', '--reason', '重复执行（样例）', '--json']);
  assert.equal(again.code, 0, `重复 loop resume 应幂等成功：${f_tail(again.err || again.out)}`);
  const checkAgain = await agent.json(['loop', 'check', '--json']);
  assert.notEqual(checkAgain.nextAction, 'needs_attention', `重复解除后调度状态不应改变：${JSON.stringify(checkAgain)}`);
  assert.doesNotMatch(String(checkAgain.notice || ''), /项目已暂停|loop resume/, `重复解除不应再出现暂停提示：${JSON.stringify(checkAgain.notice)}`);
  // 预期 4：队列可领取（最后执行，串行模式下领取后的在途状态不影响前述断言）
  const next = await agent.run(['loop', 'next', '--by', 'w2', '--json']);
  assert.equal(next.code, 0, `解除后 loop next 应可领取：${f_tail(next.err || next.out)}`);
  assert.equal(JSON.parse(next.out.trim()).itemId, 'REQ-20261216-102', '应领到剩余条目');
  // 预期 5：已收尾失败运行的账本原样保留
  const run = JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/dispatch/runs/${closed.runId}/run.json`, 'utf8'));
  assert.equal(run.phase, 'failed', '已收尾运行的账本不应被复活或改写');
  assert.equal(run.safeToContinue, false, '已收尾运行的 safeToContinue 留痕不应被改写');
});

/**
 * 场景：SC-G1 真未收尾异常相位仍被核对且给出真实收尾出口（护栏用例，不登记）。
 * 输入：【内存 Git 世界】按真实形状种入一条 phase=needs_attention 的未收尾运行（无回执）；
 * 【命令】loop check。
 * 预期：仍判 needs_attention，提示含「异常相位」并建议 run receipt（该相位无回执，
 * run receipt 是真实出口）——本单只放开已收尾运行，不弱化真异常核对。
 * 单号：BUG-20261216-004（边界与不变式护栏，不登记）。
 */
test('SC-G1 真未收尾异常相位仍被核对（护栏）', async function testUnfinishedAbnormalPhaseStillFlagged(t) {
  const { agent, f_BOARD } = f_world(t, { items: 1 });
  const runId = 'run-20261008-9002';
  fs.mkdirSync(`${f_BOARD}/runtime/dispatch/runs/${runId}`, { recursive: true });
  fs.writeFileSync(`${f_BOARD}/runtime/dispatch/runs/${runId}/run.json`, JSON.stringify({
    runId,
    itemId: 'REQ-20261216-101',
    owner: 'w1',
    executor: 'subagent',
    createdAt: '2026-12-15T10:00:00.000Z',
    startedAt: '2026-12-15T10:00:05.000Z',
    phase: 'needs_attention',
    childSessionId: null,
    attempts: 1,
    cancelRequested: false,
    reason: '恢复：预留条目状态异常，请人工核对',
    reportRef: null,
    treeSnapshot: { entries: {} },
  }));
  const check = await agent.json(['loop', 'check', '--json']);
  // 预期：真未收尾相位仍判异常并给出真实收尾出口
  assert.equal(check.nextAction, 'needs_attention', `真未收尾异常相位仍应被核对：${JSON.stringify(check)}`);
  assert.match(String(check.notice || ''), /异常相位/, '提示应说明异常相位');
  assert.match(String(check.notice || ''), /run receipt/, '提示应给出对未收尾运行的真实收尾出口');
});

/**
 * 场景：SC-G2 可确认安全继续的失败回执不暂停项目、不列异常、队列照常领取（护栏用例，不登记）。
 * 输入：【内存 Git 世界】并发度取缺省 3，队列 2 条已计划条目；【命令】子代理以
 * run receipt failed --safe-to-continue 收尾，随后 loop check 与 loop next。
 * 预期：核对不为该运行 needs_attention；loop next 可继续领取剩余条目——本单只处理
 * 「无法确认可继续」的失败，安全失败路径的现行行为不变。
 * 单号：BUG-20261216-004（边界与不变式护栏，不登记）。
 */
test('SC-G2 安全失败回执不暂停不列异常（护栏）', async function testSafeFailedCloseoutDoesNotPause(t) {
  const { agent } = f_world(t, { items: 2 });
  // 输入：子代理以 failed --safe-to-continue 收尾（能确认可继续）
  const next1 = await agent.run(['loop', 'next', '--by', 'w1', '--json']);
  const claim = JSON.parse(next1.out.trim());
  assert.ok(claim.itemId, `装配：w1 领取应成功：${f_tail(next1.err || next1.out)}`);
  const claimed = await agent.run(['claim', claim.itemId, '--by', 'w1', '--run', claim.runId]);
  assert.equal(claimed.code, 0, `装配：w1 认领应成功：${f_tail(claimed.err || claimed.out)}`);
  const receiptRun = await agent.run(['run', 'receipt', claim.runId, '--result', 'failed', '--reason', '可安全继续的失败（样例）', '--safe-to-continue', '--json']);
  assert.equal(receiptRun.code, 0, `装配：安全失败回执应收尾成功：${f_tail(receiptRun.err || receiptRun.out)}`);
  const check = await agent.json(['loop', 'check', '--json']);
  // 预期 1：不暂停、不列异常
  assert.notEqual(check.nextAction, 'needs_attention', `安全失败不应触发待人工处理：${JSON.stringify(check)}`);
  // 预期 2：队列可继续领取
  const next2 = await agent.run(['loop', 'next', '--by', 'w2', '--json']);
  assert.equal(JSON.parse(next2.out.trim()).itemId, 'REQ-20261216-102', `安全失败后队列应可继续领取：${f_tail(next2.err || next2.out)}`);
});
