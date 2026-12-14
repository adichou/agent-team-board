// 覆盖面：开发合回后的全量测试增加失败用例重跑（REQ-20261214-007）——首轮 npm test 失败后只对
// 失败用例按文件分组重跑、重跑转通过整轮按通过留痕（SC-06）；重跑最多两轮、两轮仍失败按失败留痕
// 并在核对说明里写明轮次（SC-07）；重跑进行中 loop check 的 fulltest 字段带轮次与文件进度（SC-08）。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实认领 / 上报 / 合回 / 全量测试留痕；
// 环境边界走 litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git），
// npm 首轮全量测试装配可配置结果（命令账本观测次数与工作目录），重跑的 node --test 经 mgr 命令
// 注册表打桩（与定时任务重跑用例族同款），spawn 账本（参数 / 工作目录 / detached）作独立观测面。
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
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
import { i_createMockAgent, i_createHumanTerminal } from '../../lib/mock-agent.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));

// 失败用例与首轮错误信息（名字不带正则特殊字符，便于按 `^用例名$` 断言重跑参数）。
const f_CASE = 'SC-D01 负载敏感用例';
const f_FILE = 'tests/a.test.mjs';
const f_MSG_FIRST = '首轮偶发失败：期望 1 实际 2';

// 首轮全量 TAP：1 条失败（真实形状：带 location 与 error，解析出的失败文件即 f_FILE）。
const f_TAP_FIRST_FAIL = [
  '> demo@1.0.0 test',
  '> node --test',
  '',
  'TAP version 13',
  'ok 1 - SC-D00 稳定用例',
  `not ok 2 - ${f_CASE}`,
  '  ---',
  '  duration_ms: 320.11',
  "  type: 'test'",
  `  location: './${f_FILE}:12:3'`,
  "  failureType: 'testCodeFailure'",
  `  error: '${f_MSG_FIRST}'`,
  '  ...',
  '1..2',
  '# tests 2',
  '# pass 1',
  '# fail 1',
  '# duration_ms 401.6',
].join('\n');

// 重跑 TAP：转通过 / 仍失败（带新一轮错误信息）。
const f_TAP_RERUN_OK = [
  'TAP version 13',
  `ok 1 - ${f_CASE}`,
  '1..1',
  '# tests 1',
  '# pass 1',
  '# fail 0',
].join('\n');
const f_TAP_RERUN_FAIL = (message) => [
  'TAP version 13',
  `not ok 1 - ${f_CASE}`,
  '  ---',
  '  duration_ms: 40.20',
  "  type: 'test'",
  `  location: './${f_FILE}:12:3'`,
  "  failureType: 'testCodeFailure'",
  `  error: '${message}'`,
  '  ...',
  '1..1',
  '# tests 1',
  '# pass 0',
  '# fail 1',
].join('\n');

// 私有：装配 npm 命令边界——npm run lint 恒成功；npm test 的退出码与输出可配置，每次调用都记进
// 共享账本 calls（argv、cwd）供外部命令边界断言。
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

// 环境脚本：失败用例重跑的 node --test 替身（按 --test-name-pattern 识别，非重跑命令交回内置）。
// result 为固定结果或按调用序号取结果；hold 为外部闸门（SC-08 在重跑挂住期间核对进度）。
function f_installRerunDouble(script = {}) {
  const state = { seq: 0, ...script };
  const node = mgr.command('node');
  after(() => { node.t_onRun(null); });
  node.t_onRun(async (call) => {
    if (!call.argv.includes('--test-name-pattern')) return undefined;
    state.seq += 1;
    const r = typeof state.result === 'function' ? state.result(state.seq) : state.result;
    if (state.hold) await state.hold;
    return { status: r.status ?? 0, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
  });
  return state;
}

// 私有：装配独立项目（Git 世界 dev 基线 + 1 条已计划条目）并返回 Agent、Git 观测句柄、npm 账本。
// 与 dev-loop-fulltest-bug-20261212-010 同款世界；npm 必传（首轮全量测试要打桩）。
function f_world(t, { npm } = {}) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-dev-fulltest-rerun-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); });
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  const calls = [];
  const npmState = f_installNpm(calls, npm);
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  // 被测项目用最小清单 + test 脚本：首轮 npm test 边界由 npm 命令替身交付，重跑 node --test 由
  // mgr 替身交付；不配 lint 脚本，收口验证不跑 lint，保持本单聚焦重跑边界。
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' }, scripts: { test: 'node --test' } }, null, 2)}\n`);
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
  git.i_run(['commit', '-m', 'chore: 测试基线 REQ-20261214-007']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), terminal: i_createHumanTerminal({ projectRoot: f_ROOT }), git, f_ROOT, f_BOARD, calls, npmState };
}

// 私有：模拟开发子代理完整上报——loop next、认领、在工作区写实现文件、report（报告由 CLI 生成）、receipt。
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
  await agent.run(['report', claim.itemId, '--framework', 'node --test', '--summary', '样例上报', '--by', owner, '--run', claim.runId]);
  await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  return claim;
}

// 私有：断言消息里只放可打印净化后的命令输出尾部——CLI 输出可能含控制字节，原样内嵌断言消息
// 会卡住 node:test 的失败报告器，统一过 f_tail。
function f_tail(value) {
  return String(value ?? '').replace(/[^\x20-\x7e\u4e00-\u9fff]/g, ' ').trim().slice(0, 200);
}

// 私有：按事件循环轮次等待条件成立（不按真实时间等待）——被等待方是同一事件循环里的虚拟子进程，
// 每次让步都给它推进机会；轮次耗尽仍未成立则以断言失败收口（红灯形态为 ERR_ASSERTION，非挂起）。
async function f_waitFor(get, want, message, { turns = 5000 } = {}) {
  for (let i = 0; i < turns; i += 1) {
    if (get() >= want) return;
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.ok(get() >= want, `${message}（等待 ${turns} 个事件循环轮次后实际 ${get()}）`);
}

// 读取：失败用例重跑的 spawn 账本（参数 / 工作目录 / detached 作独立观测面）。
function f_rerunCalls() {
  return child.t_calls().filter((call) => call.command === 'node' && call.args.includes('--test-name-pattern'));
}

// 读取：npm test 的调用账本（外部命令边界观测面）。
function f_testCalls(calls) {
  return calls.filter((call) => call.argv[0] === 'test');
}

/**
 * 场景：首轮全量测试 1 个用例失败，重跑转通过——fulltestRun 按通过留痕且带重跑留痕。
 * 输入：【Git 世界】1 条已计划条目经完整上报成为待合回；npm test 替身返回 1 条失败 TAP；
 * 重跑替身返回该用例通过；【命令】loop mergeback → loop check --json。
 * 预期：fulltest 状态为通过且 rerun 子对象写明 1 轮、转通过用例名与轮次；只重跑失败用例（npm test
 * 恰一次、重跑恰一次，参数为 `^用例名$` 精确正则与失败文件路径）；重跑在项目根执行；notice 写明
 * 重跑转通过。
 * 单号：REQ-20261214-007（SPEC-01 / SPEC-02 / SPEC-03 / SPEC-06）
 */
test('SC-06 重跑转通过后 fulltest 按通过留痕且带重跑留痕', async function testDevRerunPassLeavesPassedTrace(t) {
  const { agent, f_ROOT, calls } = f_world(t, { npm: { testStatus: 1, testStdout: f_TAP_FIRST_FAIL } });
  f_installRerunDouble({ result: { status: 0, stdout: f_TAP_RERUN_OK } });
  assert.ok(await f_reportCycle(agent, 'w1'), '装配：上报周期应成功');
  // 输入：合回（首轮失败后自动重跑失败用例）。
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(merge.code, 0, `mergeback 应正常结束：${f_tail(merge.err || merge.out)}`);
  // 预期 1：只重跑失败用例——首轮 npm test 恰一次且在项目根，重跑恰一次。
  const testCalls = f_testCalls(calls);
  assert.equal(testCalls.length, 1, `首轮 npm test 应恰好发起一次：${JSON.stringify(testCalls)}`);
  assert.equal(testCalls[0].cwd, f_ROOT, `首轮 npm test 应在项目根发起（期望 ${f_ROOT}，实际 ${testCalls[0].cwd}）`);
  const reruns = f_rerunCalls();
  assert.equal(reruns.length, 1, `失败用例重跑应恰好发起一次（实际 ${reruns.length}）：${JSON.stringify(reruns.map((c) => c.args))}`);
  assert.ok(reruns[0].args.includes('--test-name-pattern'), `重跑应用例名匹配模式（--test-name-pattern）：${JSON.stringify(reruns[0].args)}`);
  assert.ok(reruns[0].args.includes(`^${f_CASE}$`), `重跑正则应精确匹配失败用例名 ^${f_CASE}$：${JSON.stringify(reruns[0].args)}`);
  assert.ok(reruns[0].args.some((a) => String(a).endsWith(f_FILE)), `重跑应针对失败用例所在文件 ${f_FILE}：${JSON.stringify(reruns[0].args)}`);
  assert.equal(reruns[0].options.cwd, f_ROOT, `重跑应在项目根执行（期望 ${f_ROOT}，实际 ${reruns[0].options?.cwd}）`);
  // 预期 2：fulltest 按真实结果留痕为通过，rerun 子对象写明轮次、转通过用例名与轮次
  //（红灯：当前实现首轮失败即留痕 failed，无 rerun 子对象）。
  const check = await agent.json(['loop', 'check']);
  assert.ok(check.fulltest, `loop check 应带 fulltest 字段：${JSON.stringify(check)}`);
  assert.equal(check.fulltest.status, 'passed', `重跑转通过应按通过留痕：${JSON.stringify(check.fulltest)}`);
  assert.ok(check.fulltest.rerun, `fulltest 应带 rerun 子对象：${JSON.stringify(check.fulltest)}`);
  assert.equal(check.fulltest.rerun.rounds, 1, `重跑轮次应留痕为 1：${JSON.stringify(check.fulltest.rerun)}`);
  assert.deepEqual(check.fulltest.rerun.passedOnRerun, [{ name: f_CASE, round: 1 }], `转通过名单应含用例名与轮次：${JSON.stringify(check.fulltest.rerun)}`);
  assert.deepEqual(check.fulltest.rerun.notes, [], `重跑顺利时不应有注记：${JSON.stringify(check.fulltest.rerun)}`);
  // 预期 3：核对说明写明重跑转通过（人话可见）。
  assert.match(String(check.notice || ''), /重跑 1 轮后 1 个用例转通过/, `notice 应写明重跑转通过：${JSON.stringify(check.notice)}`);
});

/**
 * 场景：重跑两轮后用例仍失败——fulltest 按失败留痕，轮次与最新错误留痕可见。
 * 输入：【Git 世界】1 条待合回运行；npm test 替身返回 1 条失败 TAP；重跑替身两轮都返回同名
 * not ok（第 1 / 第 2 轮各自带新的错误信息）；【命令】loop mergeback → loop check --json。
 * 预期：fulltest 状态为失败、rerun 轮次为 2、转通过名单为空；重跑恰好两轮（首轮 npm test 仍只
 * 一次）；notice 写明「重跑 2 轮后仍失败 1 个用例」。
 * 单号：REQ-20261214-007（SPEC-02 / SPEC-04 / SPEC-06）
 */
test('SC-07 重跑两轮仍失败按失败留痕并写明轮次', async function testDevRerunStillFailsAfterTwoRounds(t) {
  const { agent, calls } = f_world(t, { npm: { testStatus: 1, testStdout: f_TAP_FIRST_FAIL } });
  f_installRerunDouble({ result: (seq) => ({ status: 1, stdout: f_TAP_RERUN_FAIL(`第 ${seq} 轮重跑错误：负载下仍不稳定`) }) });
  assert.ok(await f_reportCycle(agent, 'w1'), '装配：上报周期应成功');
  // 输入：合回（首轮失败 → 重跑两轮仍失败）。
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(merge.code, 0, `mergeback 应正常结束：${f_tail(merge.err || merge.out)}`);
  // 预期 1：首轮 npm test 恰一次、重跑恰好两轮（两轮上限）。
  assert.equal(f_testCalls(calls).length, 1, `首轮 npm test 应恰好发起一次：${JSON.stringify(f_testCalls(calls))}`);
  assert.equal(f_rerunCalls().length, 2, `重跑应恰好两轮（实际 ${f_rerunCalls().length}）：${JSON.stringify(f_rerunCalls().map((c) => c.args))}`);
  // 预期 2：fulltest 按失败留痕，rerun 轮次为 2、转通过名单为空
  //（红灯：当前实现无重跑，rerun 子对象不存在）。
  const check = await agent.json(['loop', 'check']);
  assert.ok(check.fulltest, `loop check 应带 fulltest 字段：${JSON.stringify(check)}`);
  assert.equal(check.fulltest.status, 'failed', `两轮仍失败应按失败留痕：${JSON.stringify(check.fulltest)}`);
  assert.ok(check.fulltest.rerun, `fulltest 应带 rerun 子对象：${JSON.stringify(check.fulltest)}`);
  assert.equal(check.fulltest.rerun.rounds, 2, `重跑轮次应留痕为 2：${JSON.stringify(check.fulltest.rerun)}`);
  assert.deepEqual(check.fulltest.rerun.passedOnRerun, [], `仍失败时转通过名单应为空：${JSON.stringify(check.fulltest.rerun)}`);
  // 预期 3：核对说明写明重跑轮次与仍失败数量。
  assert.match(String(check.notice || ''), /重跑 2 轮后仍失败 1 个用例/, `notice 应写明重跑后仍失败：${JSON.stringify(check.notice)}`);
});

/**
 * 场景：重跑进行中 loop check 的 fulltest 字段带轮次与文件进度。
 * 输入：【Git 世界】1 条待合回运行；npm test 替身返回 1 条失败 TAP；重跑替身挂起等外部放行；
 * 【命令】loop mergeback（不等待）→ 重跑发起后 loop check --json → 放行重跑（转通过）→ 等待
 * mergeback 结束。
 * 预期：重跑挂住期间 fulltest 状态为运行中且 rerun 进度写明第 1 轮、第 1 个文件、共 1 个文件；
 * 放行后整轮按通过收尾并带重跑留痕；mergeback 正常结束。
 * 单号：REQ-20261214-007（SPEC-07）
 */
test('SC-08 重跑进行中 loop check 带轮次与文件进度', async function testDevRerunProgressVisibleInLoopCheck(t) {
  const { agent, terminal, f_ROOT } = f_world(t, { npm: { testStatus: 1, testStdout: f_TAP_FIRST_FAIL } });
  const rerun = f_installRerunDouble({ result: { status: 0, stdout: f_TAP_RERUN_OK } });
  rerun.hold = new Promise((resolve) => { rerun.release = resolve; });
  assert.ok(await f_reportCycle(agent, 'w1'), '装配：上报周期应成功');
  // 输入：发起合回（不等待），等首轮失败后重跑发起并挂住。
  const merging = agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  await f_waitFor(() => f_rerunCalls().length, 1, '首轮失败后应发起失败用例重跑');
  // 预期 1：重跑挂住期间，loop check 的 fulltest 为运行中且带轮次 / 文件进度
  //（红灯：当前实现无重跑，进度对象不存在；进度先落账再执行，看到重跑发起即可读到）。
  const during = await terminal.json(['loop', 'check']);
  assert.ok(during.fulltest, `重跑进行中 loop check 应带 fulltest 字段：${JSON.stringify(during)}`);
  assert.equal(during.fulltest.status, 'running', `重跑进行中 fulltest 应为运行中：${JSON.stringify(during.fulltest)}`);
  assert.ok(during.fulltest.rerun, `运行中 fulltest 应带 rerun 进度：${JSON.stringify(during.fulltest)}`);
  assert.deepEqual(during.fulltest.rerun, { round: 1, fileIndex: 1, fileCount: 1 }, `rerun 进度应写明轮次与文件序号：${JSON.stringify(during.fulltest.rerun)}`);
  // 输入：放行重跑（该用例转通过），等待合回结束。
  rerun.release();
  const merge = await merging;
  assert.equal(merge.code, 0, `mergeback 应正常结束：${f_tail(merge.err || merge.out)}`);
  // 预期 2：放行后整轮按通过收尾并带重跑留痕；重跑在项目根执行。
  const check = await agent.json(['loop', 'check']);
  assert.equal(check.fulltest?.status, 'passed', `重跑转通过应按通过留痕：${JSON.stringify(check.fulltest)}`);
  assert.equal(check.fulltest.rerun?.rounds, 1, `重跑轮次应留痕为 1：${JSON.stringify(check.fulltest)}`);
  assert.equal(f_rerunCalls()[0].options.cwd, f_ROOT, `重跑应在项目根执行（期望 ${f_ROOT}，实际 ${f_rerunCalls()[0].options?.cwd}）`);
});
