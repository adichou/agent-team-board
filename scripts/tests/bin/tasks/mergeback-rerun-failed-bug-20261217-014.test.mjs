// 覆盖面：存在合回失败条目时重跑 loop mergeback 的诚实输出契约（BUG-20261217-014）——
// 重跑须点名未合回条目与处理入口、不谎称「已逐条处理完」（SC-01）；未合回条目在场时相位与
// notice 不给「处理完」的印象，loop check 侧同样如实（SC-02）；重跑输出报告的未合回条数与
// loop check 的 mergeFailed 计数一致（SC-03）；上一轮全量测试已留痕时的重入路径（stop 分支）
// 同样须点名未合回条目，不得说「合回已完成」（SC-04）。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实认领 / 上报 / 合回 / 留痕；
// 环境边界走 litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git）。
// 合回失败由「注入一次 git commit 失败」真实触发（与 REQ-20261212-001 SC-05 同口径，代替真实
// 缺陷里的依赖一致性失败——两者产生同一可观测状态：运行 merge.state = failed 挂在待人工确认提交）；
// 首轮合回后的全量测试以「卸载内置 npm」真实到达 spawn ENOENT 启动失败（与 BUG-20261212-010
// SC-02 同口径），恢复 npm 后重跑触发真实缺陷的全量测试相位路径；SC-04 以「首轮全量测试真实
// 通过留痕」装配重入分支。npm 边界装配可配置的 npm test 结果，命令账本作外部命令观测面。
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
import { i_dependencyExcludeRoots } from '../../lib/installed-atb.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_PASS_TAP = '# tests 8\n# pass 8\n# fail 0\n';

// 私有：装配 npm 命令边界——npm run lint 恒成功；npm test 的退出码与输出可配置，每次调用记进
// 共享账本 calls 供外部命令边界观测。
function f_installNpm(calls, { testStatus = 0, testStdout = '' } = {}) {
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv, ctx) {
      calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
      if (argv[0] === 'run' && argv[1] === 'lint') return { status: 0, stdout: '', stderr: '' };
      if (argv[0] === 'test') return { status: testStatus, stdout: testStdout, stderr: '' };
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm run lint 与 npm test\n' };
    },
  });
}

// 私有：装配独立项目（Git 世界 dev 基线 + N 条已计划条目）并返回 Agent 与 npm 账本。
// 条目状态与文档属测试夹具装配（内存卷样例世界），不是看板应用数据直写。
function f_world(t, { items = 1, npm = null } = {}) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-merge-rerun-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); });
  // 排除清单附存放根依赖链接（i_dependencyExcludeRoots，BUG-20261221-012）：本文件世界自建
  // fs mock，工作区布局下链接不在清单内会被内存卷遮住，安装测试用 atb 的依赖检查误报缺失。
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs'))), ...i_dependencyExcludeRoots()] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  const calls = [];
  if (npm) f_installNpm(calls, npm);
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  // 被测项目用最小清单：合回编排与全量测试边界由 npm 命令账本观测，不把 litenvi 专属门槛混进来。
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  for (let i = 1; i <= items; i++) {
    const id = `REQ-20261217-30${i}`;
    fs.writeFileSync(`${f_BOARD}/runtime/status/${id}.json`, JSON.stringify({ id, type: 'requirement', status: 'planned', title: `合回重跑条目 ${i}`, createdAt: `2026-12-17T00:0${i}:00Z`, history: [] }));
    const doc = `${f_BOARD}/data/requirements/${id}`;
    fs.mkdirSync(doc, { recursive: true });
    fs.writeFileSync(`${doc}/README.md`, `# ${id} 合回重跑条目 ${i}\n`);
    fs.writeFileSync(`${doc}/design.md`, `# 设计 ${id}\n`);
  }
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 BUG-20261217-014']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), f_ROOT, f_BOARD, calls };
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
  fs.mkdirSync(path.join(worktree.path, 'src'), { recursive: true });
  fs.writeFileSync(path.join(worktree.path, 'src', `feat-${owner}.js`), `export const feat = '${owner}';\n`);
  const reportRun = await agent.run(['report', claim.itemId, '--framework', 'node --test', '--summary', '样例上报', '--by', owner, '--run', claim.runId]);
  if (reportRun.code !== 0) return { claim, receipt: null };
  const receiptRun = await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  const receipt = receiptRun.code === 0 ? JSON.parse(receiptRun.out.trim()) : null;
  return { claim, receipt };
}

// 私有：装配「1 条合回失败条目在场」场景——上报后注入合回 commit 失败（条目真实留痕失败，挂在
// 待人工确认提交），卸载内置 npm 让首轮合回后的全量测试启动失败（start-failed，与真实缺陷里
// 「修复依赖后重试」同构），再回填 npm 等待重跑。返回 agent、条目号与运行号。
async function f_failedRunWorld(t) {
  const { agent, f_ROOT, f_BOARD, calls } = f_world(t);
  const cycle = await f_reportCycle(agent, 'w1');
  assert.ok(cycle.claim, '装配：上报周期应成功');
  // 卸载内置 npm：首轮合回后的全量测试 spawn ENOENT → start-failed（提示「重新执行 mergeback 可重试发起」）。
  // 取路径用 t_defined 而非 command('npm')：后者取首候选，同进程内更早用例残留的用户级注册会挡住系统卷条目。
  const f_NPM_PATH = mgr.t_defined().find((p) => p.startsWith('/mock-cmd/') && p.endsWith('/npm'));
  assert.ok(f_NPM_PATH && fs.existsSync(f_NPM_PATH), `装配：内置 npm 应已随系统卷装入内存卷（实际 ${f_NPM_PATH || '未登记'}）`);
  fs.unlinkSync(f_NPM_PATH);
  // 注入合回 commit 失败（首轮合回内全部 commit 失败，仅影响这一条条目的合回），首轮后恢复。
  mgr.command('git').t_onRun((call) => {
    if (call.argv[0] === 'commit') return { status: 1, stdout: '', stderr: 'fatal: 注入的合回失败（样例世界）' };
    return undefined;
  });
  const first = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(first.code, 0, `装配：首轮合回应正常结束：${f_tail(first.err || first.out)}`);
  mgr.command('git').t_onRun(null);
  const firstPayload = JSON.parse(first.out.trim());
  assert.equal(firstPayload.failed, 1, `装配：首轮合回应留痕 1 条失败：${f_tail(first.out)}`);
  const checkAfterFirst = await f_check(agent);
  assert.equal(checkAfterFirst.counts.mergeFailed, 1, '装配：首轮合回后 mergeFailed 计数应为 1');
  assert.equal(checkAfterFirst.status, 'fulltest', '装配：首轮合回后进入待全量测试相位（全量启动失败待重试）');
  // 恢复 npm：回填卷内空文件 + 注册用户级 npm（重跑后全量测试可真实发起并按通过装配）。
  fs.writeFileSync(f_NPM_PATH, '');
  f_installNpm(calls, { testStatus: 0, testStdout: f_PASS_TAP });
  return { agent, f_ROOT, f_BOARD, itemId: cycle.claim.itemId, runId: cycle.claim.runId };
}

// 私有：装配「合回失败条目在场且首轮全量测试已留痕通过」场景——重跑会命中「全量已留痕」的重入
// 分支（stop 返回）。返回 agent、条目号与运行号。
async function f_failedRunWithRecordedFullTest(t) {
  const { agent, f_ROOT, f_BOARD, calls } = f_world(t, { npm: { testStatus: 0, testStdout: f_PASS_TAP } });
  const cycle = await f_reportCycle(agent, 'w1');
  assert.ok(cycle.claim, '装配：上报周期应成功');
  mgr.command('git').t_onRun((call) => {
    if (call.argv[0] === 'commit') return { status: 1, stdout: '', stderr: 'fatal: 注入的合回失败（样例世界）' };
    return undefined;
  });
  const first = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(first.code, 0, `装配：首轮合回应正常结束：${f_tail(first.err || first.out)}`);
  mgr.command('git').t_onRun(null);
  const firstPayload = JSON.parse(first.out.trim());
  assert.equal(firstPayload.failed, 1, `装配：首轮合回应留痕 1 条失败：${f_tail(first.out)}`);
  const checkAfterFirst = await f_check(agent);
  assert.equal(checkAfterFirst.counts.mergeFailed, 1, '装配：首轮合回后 mergeFailed 计数应为 1');
  return { agent, f_ROOT, f_BOARD, itemId: cycle.claim.itemId, runId: cycle.claim.runId };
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

/**
 * 场景：SC-01 存在合回失败条目时重跑 loop mergeback，输出须点名未合回条目并给处理入口，不谎称「已逐条处理完」。
 * 输入：【Git 世界】1 条条目完整上报后首轮合回失败（注入 commit 失败留痕）、首轮全量测试启动失败
 * （start-failed）；恢复 npm 后重跑【命令】loop mergeback（重入「待全量测试」相位路径）。
 * 预期 1：重跑输出（文本或 JSON）点名该条目（条目号或运行号可对上）——重试了就在结果里如实呈现，
 * 没重试就明确列出；预期 2：未重试合回成功时输出不含「已逐条处理完」；预期 3：给出处理入口
 * （atb run autocommit 或任务页确认）。现状缺陷：输出「成功 0 条 · 失败 0 条」加「已逐条处理完」，
 * 对挂着的失败条目只字不提。
 * 单号：BUG-20261217-014（EXPECT-01）。
 */
test('SC-01 重跑合回须点名未合回条目与处理入口', async function testRerunNamesUnmergedItemsAndEntry(t) {
  const { agent, itemId, runId } = await f_failedRunWorld(t);
  // 输入：恢复依赖后重跑合回（真实缺陷的重现动作）
  const second = await agent.run(['loop', 'mergeback', '--by', 'merger2', '--json']);
  assert.equal(second.code, 0, `重跑合回应正常结束：${f_tail(second.err || second.out)}`);
  const payload = JSON.parse(second.out.trim());
  // 重试且合回成功时输出按真实结果呈现（此时「已处理完」为真）；未合回成功时走下方诚实输出断言
  const retriedMerged = Number(payload.merged) > 0 || (payload.results || []).some((e) => e.state === 'merged');
  // 预期 1：输出点名未合回条目（列出条目号/运行号，或重试结果如实含该运行）
  assert.match(second.out, new RegExp(`${itemId}|${runId}`), `重跑输出应点名未合回条目（${itemId} / ${runId}）：${f_tail(second.out)}`);
  if (!retriedMerged) {
    // 预期 2：未重试合回成功时，不得写「已逐条处理完」
    assert.doesNotMatch(second.out, /已逐条处理完/, `未合回条目在场，输出不得写「已逐条处理完」：${f_tail(second.out)}`);
    // 预期 3：给出处理入口（run autocommit 或任务页确认）
    assert.match(second.out, /autocommit|任务页/, `输出应给出合回失败条目的处理入口：${f_tail(second.out)}`);
  }
});

/**
 * 场景：SC-02 未合回条目在场时，重跑后的相位与 loop check notice 不给出「处理完」的印象。
 * 输入：同 SC-01 的世界（1 条合回失败条目、首轮全量启动失败、恢复 npm）；【命令】重跑 loop
 * mergeback 后 loop check。
 * 预期 1：未重试合回成功时，check 的相位不是 fulltest，或 notice 明确写出未合回（「N 条未合回」）；
 * 预期 2：同条件下 check notice 不含「已逐条处理完」（mergeback 返回与 check 共用同一文案函数，
 * 两处都要如实）。重试全部合回成功时照常进入全量相位（此时「已处理完」为真），不受本条约束。
 * 现状缺陷：照常进入 fulltest 相位且 notice 写「待合回条目已逐条处理完…真实通过」。
 * 单号：BUG-20261217-014（EXPECT-02）。
 */
test('SC-02 未合回在场时相位与 notice 不给处理完印象', async function testPhaseAndNoticeStayHonestWhileUnmerged(t) {
  const { agent } = await f_failedRunWorld(t);
  // 输入：重跑合回（现状会照常进入全量测试相位并发起全量测试）
  const second = await agent.run(['loop', 'mergeback', '--by', 'merger2', '--json']);
  assert.equal(second.code, 0, `重跑合回应正常结束：${f_tail(second.err || second.out)}`);
  const payload = JSON.parse(second.out.trim());
  const retriedMerged = Number(payload.merged) > 0 || (payload.results || []).some((e) => e.state === 'merged');
  const check = await f_check(agent);
  const notice = String(check.notice || '');
  if (!retriedMerged) {
    // 预期 1：相位不是 fulltest，或 notice 明确写出未合回（重试全部合回成功后照常进入全量相位，不在此列）
    assert.ok(
      check.status !== 'fulltest' || /未合回|合回失败/.test(notice),
      `未合回条目在场时不应对外呈现「已处理完」的 fulltest 相位且 notice 不提未合回：${JSON.stringify({ status: check.status, notice: check.notice })}`,
    );
    // 预期 2：check notice 不得写「已逐条处理完」
    assert.doesNotMatch(notice, /已逐条处理完/, `未合回条目在场时 check notice 不得写「已逐条处理完」：${f_tail(notice)}`);
  }
});

/**
 * 场景：SC-03 重跑输出报告的未合回条数与 loop check 的 mergeFailed 计数一致。
 * 输入：同 SC-01 的世界；【命令】重跑 loop mergeback 后 loop check 读 counts。
 * 预期 0（基线）：重跑前 check 的 mergeFailed 计数为 1（计数本身正确，作为一致性基准）；
 * 预期 1：未重试合回成功时，重跑输出中出现的「N 条」与 check 的 counts.mergeFailed 一致。
 * 现状缺陷：输出只说「成功 0 条 · 失败 0 条」与「已逐条处理完」，与计数 1 对不上。
 * 单号：BUG-20261217-014（EXPECT-03）。
 */
test('SC-03 重跑输出的未合回条数与 check 计数一致', async function testRerunCountMatchesMergeFailed(t) {
  const { agent } = await f_failedRunWorld(t);
  // 预期 0（基线）：重跑前计数为 1
  const countsBefore = (await f_check(agent)).counts.mergeFailed;
  assert.equal(countsBefore, 1, '基线：重跑前 mergeFailed 计数应为 1');
  // 输入：重跑合回
  const second = await agent.run(['loop', 'mergeback', '--by', 'merger2', '--json']);
  assert.equal(second.code, 0, `重跑合回应正常结束：${f_tail(second.err || second.out)}`);
  const payload = JSON.parse(second.out.trim());
  const retriedMerged = Number(payload.merged) > 0 || (payload.results || []).some((e) => e.state === 'merged');
  const countsAfter = (await f_check(agent)).counts.mergeFailed;
  if (!retriedMerged) {
    // 预期 1：输出报告的未合回条数与 check 计数一致（输出应含「N 条」且 N 等于 mergeFailed）
    const nums = [...second.out.matchAll(/(\d+)\s*条/g)].map((m) => Number(m[1]));
    assert.ok(
      nums.includes(countsAfter),
      `重跑输出报告的未合回条数应与 loop check 的 mergeFailed 计数（${countsAfter}）一致：${f_tail(second.out)}`,
    );
  } else {
    assert.equal(countsAfter, 0, '重试全部合回成功后 mergeFailed 计数应清零');
  }
});

/**
 * 场景：SC-04 上一轮全量测试已留痕通过时重跑 loop mergeback（stop 重入分支），同样须点名未合回条目。
 * 输入：【Git 世界】1 条条目完整上报后首轮合回失败（注入 commit 失败留痕），首轮全量测试真实发起并
 * 按通过留痕（npm 装配通过）；【命令】重跑 loop mergeback。
 * 预期 1：重入返回点名该条目（条目号或运行号可对上）；预期 2：未重试合回成功时返回不含
 * 「合回已完成」「已逐条处理完」并给出处理入口。现状缺陷：直接返回「合回已完成，本轮全量测试已由
 * ATB 发起并留有真实结果」，对挂着的失败条目只字不提。
 * 单号：BUG-20261217-014（EXPECT-01）。
 */
test('SC-04 全量已留痕的重入同样须点名未合回条目', async function testRecordedFulltestRerunNamesUnmergedItems(t) {
  const { agent, itemId, runId } = await f_failedRunWithRecordedFullTest(t);
  // 输入：重跑合回（现状命中「全量已留痕」重入分支，stop 返回「合回已完成」）
  const second = await agent.run(['loop', 'mergeback', '--by', 'merger2', '--json']);
  assert.equal(second.code, 0, `重跑合回应正常结束：${f_tail(second.err || second.out)}`);
  const payload = JSON.parse(second.out.trim());
  const retriedMerged = Number(payload.merged) > 0 || (payload.results || []).some((e) => e.state === 'merged');
  // 预期 1：重入返回点名未合回条目
  assert.match(second.out, new RegExp(`${itemId}|${runId}`), `重入返回应点名未合回条目（${itemId} / ${runId}）：${f_tail(second.out)}`);
  if (!retriedMerged) {
    // 预期 2：未重试合回成功时，不得写「合回已完成/已逐条处理完」，并给出处理入口
    assert.doesNotMatch(second.out, /合回已完成|已逐条处理完/, `未合回条目在场时不得写「合回已完成/已逐条处理完」：${f_tail(second.out)}`);
    assert.match(second.out, /autocommit|任务页/, `重入返回应给出合回失败条目的处理入口：${f_tail(second.out)}`);
  }
});
