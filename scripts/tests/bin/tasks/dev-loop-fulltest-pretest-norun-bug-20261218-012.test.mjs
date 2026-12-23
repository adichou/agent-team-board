// 覆盖面：合回后全量测试「pretest 阶段失败（npm test 退出码非 0、输出无任何 TAP 用例结果，测试
// 进程未启动）」留痕的可读性（BUG-20261218-012）——这类轮次与「有用例失败」的区分要如实可见：
// 留痕 reason、调度 notice 与全量测试日志都要写明「测试未执行」（SC-01 / SC-02）。留痕状态为
// failed、reason 点名退出码、fail 申报归档放行、pass 申报被拒的既有口径（BUG-20261217-013 已
// 修复并有登记护栏）作为基线断言随本单复跑，不重复登记。业务真实执行：atb CLI 经 mock agent
// 在内存 Git 世界跑真实认领 / 上报 / 合回 / 留痕；环境边界走 litenvi-node 门面（lite-fs 内存卷
// + lite-child_process + lite-cmd-git 真 Git），npm test 边界装配为「pretest 阶段失败、无 TAP
// 输出」的真实形状，命令账本（次数 / 参数 / 工作目录）作外部命令观测面。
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

// pretest（lint）阶段失败的 npm test 输出形状（BUG-20261217-013 / BUG-20261218-012 真实现场）：
// npm 先打印 pretest 与 eslint 脚本标题行，随后是 ESLint 错误清单与汇总——全文没有任何 TAP
// 用例行与汇总行，测试进程根本没启动；形状里刻意不含「测试未执行」字样，日志里出现该说明
// 只能来自 ATB 写入的注记。
const f_PRETEST_FAIL_STDOUT = [
  '> demo@1.0.0 pretest',
  '> eslint .',
  '',
  'demo/src/foo.js',
  '  1:1  error  Unexpected var, use let or const instead  no-var',
  '',
  '✖ 1 problem (1 error, 0 warnings)',
].join('\n');
const f_PRETEST_FAIL_STDERR = 'Command failed: npm test\n';

// 私有：装配 npm 命令边界——npm run lint 恒成功；npm test 的退出码与输出可配置，每次调用都记进
// 共享账本 calls（argv、cwd）供外部命令边界断言。
function f_installNpm(calls, { testStatus = 0, testStdout = '', testStderr = '' } = {}) {
  const state = { testStatus, testStdout, testStderr };
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv, ctx) {
      calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
      if (argv[0] === 'run' && argv[1] === 'lint') return { status: 0, stdout: '', stderr: '' };
      if (argv[0] === 'test') return { status: state.testStatus, stdout: state.testStdout, stderr: state.testStderr };
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm run lint 与 npm test\n' };
    },
  });
  return state;
}

// 私有：装配独立项目（Git 世界 dev 基线 + 1 条已计划条目）并返回 Agent、Git 观测句柄、npm 账本。
// 被测项目用最小清单 + test 脚本：合回后 ATB 发起的 npm test 边界由 npm 命令账本观测；不配 lint
// 脚本，收口验证不跑 lint，保持本单聚焦全量测试留痕可读性边界。
function f_world(t, { npm } = {}) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-dev-fulltest-norun-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); });
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  const calls = [];
  f_installNpm(calls, npm);
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' }, scripts: { test: 'node --test' } }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  const id = 'REQ-20261212-201';
  fs.writeFileSync(`${f_BOARD}/runtime/status/${id}.json`, JSON.stringify({ id, type: 'requirement', status: 'planned', title: '全量测试条目', createdAt: '2026-12-18T00:01:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${id}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${id} 全量测试条目\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${id}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 BUG-20261218-012']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git, f_ROOT, f_BOARD, calls };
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
  // 在工作区写一个实现文件（与既有收口用例同口径）；报告由 atb report 在工作区条目目录生成，夹具不手写。
  fs.mkdirSync(path.join(worktree.path, 'src'), { recursive: true });
  fs.writeFileSync(path.join(worktree.path, 'src', `feat-${owner}.js`), `export const feat = '${owner}';\n`);
  const reportRun = await agent.run(['report', claim.itemId, '--framework', 'node --test', '--summary', '样例上报', '--by', owner, '--run', claim.runId]);
  if (reportRun.code !== 0) return null;
  const receiptRun = await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  return receiptRun.code === 0 ? claim : null;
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

/**
 * 场景：SC-01 pretest 阶段失败（退出码非 0、无任何 TAP 用例结果）的留痕要写明「测试未执行」，
 * 与「有用例失败」区分，调度方不读日志原文也能一眼看出这轮没有跑测试。
 * 输入：【Git 世界】1 条已计划条目经完整上报成为待合回；npm test 装配为退出码 1、输出为 pretest /
 * eslint 标题行加 ESLint 错误清单（无 not ok、无 TAP 汇总行，形状不含「测试未执行」字样）；
 * 【命令】loop mergeback → loop check。
 * 预期：SC-01 pretest失败留痕写明测试未执行（下列各项逐条成立）。
 * 预期 1（基线，BUG-20261217-013 口径）：fulltest 留痕状态为 failed 且 reason 点名退出码 1；
 * 预期 2（本单新行为）：reason 写明「测试未执行」；预期 3：全量测试日志原文保留 ESLint 报错，
 * 且日志里有 ATB 写入的「测试未执行」说明；预期 4：npm test 恰好发起一次且在项目根。
 * 单号：BUG-20261218-012（EXPECT-02）。
 */
test('SC-01 pretest失败留痕写明测试未执行', async function testNoTestOutputTraceSaysTestsNotRun(t) {
  const { agent, f_ROOT, f_BOARD, calls } = f_world(t, { npm: { testStatus: 1, testStdout: f_PRETEST_FAIL_STDOUT, testStderr: f_PRETEST_FAIL_STDERR } });
  const claim = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  // 输入：合回（ATB 自动发起 npm test，pretest lint 阶段即失败，无任何 TAP 用例结果）
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(merge.code, 0, `mergeback 应正常结束：${f_tail(merge.err || merge.out)}`);
  // 预期 4：npm test 恰好发起一次且工作目录是项目根（外部命令边界账本）
  const testCalls = calls.filter((call) => call.argv[0] === 'test');
  assert.equal(testCalls.length, 1, `合回后应恰好发起一次 npm test，实际 ${testCalls.length} 次：${JSON.stringify(testCalls)}`);
  assert.equal(testCalls[0].cwd, f_ROOT, `npm test 应在项目根发起（期望 ${f_ROOT}，实际 ${testCalls[0].cwd}）`);
  const check = await f_check(agent);
  assert.ok(check.fulltest, `loop check 应带 fulltest 字段：${JSON.stringify(check)}`);
  // 预期 1（基线）：非 0 退出按失败留痕，reason 点名命令与退出码
  assert.equal(check.fulltest.status, 'failed', `无 TAP 用例结果的非 0 退出应留痕为失败：${JSON.stringify(check.fulltest)}`);
  assert.match(String(check.fulltest.reason || ''), /退出码 1/, `失败留痕应写明命令与退出码：${JSON.stringify(check.fulltest)}`);
  // 预期 2（本单新行为）：reason 写明「测试未执行」，与「有用例失败」的轮次可区分
  assert.match(String(check.fulltest.reason || ''), /测试未执行/, `留痕 reason 应写明测试未执行（现只写退出码，调度方无法区分这轮没跑测试）：${JSON.stringify(check.fulltest)}`);
  // 预期 3：日志原文保留 ESLint 报错，且带 ATB 写入的「测试未执行」说明
  const logPath = String(check.fulltest.logPath || '');
  assert.ok(logPath, `日志路径应随留痕可查：${JSON.stringify(check.fulltest)}`);
  const resolved = path.isAbsolute(logPath) ? logPath : path.join(f_ROOT, logPath);
  assert.ok(resolved.startsWith(`${f_BOARD}/runtime/dispatch/`), `日志应落盘在 runtime/dispatch/ 下（实际 ${resolved}）`);
  const logText = fs.readFileSync(resolved, 'utf8');
  assert.ok(logText.includes('✖ 1 problem'), `日志原文应保留 pretest 失败输出（读 ${resolved}）`);
  assert.ok(logText.includes('测试未执行'), `日志应有 ATB 写入的「测试未执行」说明（输出形状不含该字样，出现只能来自 ATB 注记；读 ${resolved}）`);
});

/**
 * 场景：SC-02 pretest 阶段失败轮次的调度 notice 写明「测试未执行」；申报一致性校验对这一支
 * 保持生效——pass 申报被拒、fail 申报按真实结果归档放行。
 * 输入：【Git 世界】1 条待合回运行；npm test 装配为退出码 1、无 TAP 输出（同 SC-01 形状）；
 * 【命令】loop mergeback → loop fulltest --result pass（被拒）→ loop fulltest --result fail
 * --summary → loop check。
 * 预期：SC-02 失败轮次notice写明测试未执行且申报校验保持（下列各项逐条成立）。
 * 预期 1（基线）：mergeback 返回的 notice 写「真实失败」而不是「真实通过」；预期 2（本单新行为）：
 * notice 同时写明「测试未执行」；预期 3（基线，BUG-20261218-012 EXPECT-03/04）：--result pass
 * 与真实结果不一致被拒；--result fail 归档成功，归档后 loop 回空闲。
 * 单号：BUG-20261218-012（EXPECT-02 / EXPECT-03 / EXPECT-04）。
 */
test('SC-02 失败轮次notice写明测试未执行且申报校验保持', async function testNoticeSaysTestsNotRunAndArchiveGateHolds(t) {
  const { agent } = f_world(t, { npm: { testStatus: 1, testStdout: f_PRETEST_FAIL_STDOUT, testStderr: f_PRETEST_FAIL_STDERR } });
  const claim = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  // 输入：合回（真实失败：pretest 失败、无 TAP 用例结果）
  const merge = await agent.json(['loop', 'mergeback', '--by', 'merger']);
  // 预期 1（基线）：notice 写「真实失败」（账本判定与文案都按真实退出码）
  assert.match(String(merge.notice || ''), /真实失败/, `失败轮次的 notice 应写真实失败：${JSON.stringify(merge.notice)}`);
  assert.doesNotMatch(String(merge.notice || ''), /真实通过/, `失败轮次的 notice 不得写真实通过：${JSON.stringify(merge.notice)}`);
  // 预期 2（本单新行为）：notice 写明「测试未执行」，调度方不读日志也能识别这轮没跑测试
  assert.match(String(merge.notice || ''), /测试未执行/, `失败轮次（测试未启动）的 notice 应写明测试未执行：${JSON.stringify(merge.notice)}`);
  // 输入：调度方先误报通过（与真实结果不一致）
  const wrongPass = await agent.run(['loop', 'fulltest', '--result', 'pass', '--summary', '手填通过（样例）', '--json']);
  // 预期 3a（基线）：申报与账本真实结果不一致被拒，不得按通过归档
  assert.notEqual(wrongPass.code, 0, `实跑失败却报通过应被拒绝：${f_tail(wrongPass.err || wrongPass.out)}`);
  assert.match(f_tail(wrongPass.err || wrongPass.out), /不一致/, `拒绝应说明申报与真实结果不一致：${f_tail(wrongPass.err || wrongPass.out)}`);
  // 输入：调度方按真实结果申报失败并归档
  const recorded = await agent.run(['loop', 'fulltest', '--result', 'fail', '--summary', 'pretest lint 失败，测试未运行（样例）', '--json']);
  // 预期 3b（基线）：申报与账本一致，成功归档
  assert.equal(recorded.code, 0, `按真实结果申报 fail 应成功归档：${f_tail(recorded.out || recorded.err)}`);
  const check = await f_check(agent);
  // 预期 3c（基线）：归档后合回清单收起、loop 回空闲可开新一轮
  assert.notEqual(check.nextAction, 'fulltest', `归档后不应停留在待全量测试动作：${JSON.stringify(check)}`);
  assert.match(String(check.notice || ''), /新一轮/, `回空闲后应提示可开新一轮：${JSON.stringify(check.notice)}`);
});
