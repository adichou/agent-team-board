// 覆盖面：开发合回后的全量测试重跑转通过的用例自动提 Bug（REQ-20261215-001 SPEC-02 / SPEC-04）。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实认领 / 上报 / 合回 / 全量测试留痕；
// 环境边界走 litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git），
// npm 首轮全量测试装配可配置结果（与 dev-loop-fulltest-rerun 同型世界），重跑的 node --test 经
// mgr 命令注册表打桩。提 Bug 行为断言以 data/bugs/ 目录、条目状态文件与 loop check 的 fulltest
// 字段为独立观测面，不读取预置结果充当执行结果。
// SC-03 重跑转通过自动登记待接受 Bug 且 fulltestRun 并入关联 Bug 字段（登记）；SC-
// FULLTEST-02 首轮通过不建单（反向护栏，不登记）。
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

// 偶发失败用例与首轮错误信息（名字不带正则特殊字符）。
const f_CASE = 'SC-MP01 偶发失败用例';
const f_FILE = 'tests/flaky.test.mjs';
const f_MSG_FIRST = '首轮偶发失败：期望 1 实际 2';

// 转通过类自动 Bug 的统一标记行（与 README SPEC-06 同一行文字）
const f_MARKER = '- 来源：全量测试重跑转通过自动登记（REQ-20261215-001）';

// 首轮全量 TAP：1 条失败（真实形状：带 location 与 error，解析出的失败文件即 f_FILE）。
const f_TAP_FIRST_FAIL = [
  '> demo@1.0.0 test',
  '> node --test',
  '',
  'TAP version 13',
  'ok 1 - SC-MP00 稳定用例',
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

// 重跑 TAP：该用例转通过。
const f_TAP_RERUN_OK = [
  'TAP version 13',
  `ok 1 - ${f_CASE}`,
  '1..1',
  '# tests 1',
  '# pass 1',
  '# fail 0',
].join('\n');

// 首轮全过 TAP（反向护栏输入）。
const f_TAP_ALL_PASS = [
  '> demo@1.0.0 test',
  '> node --test',
  '',
  'TAP version 13',
  'ok 1 - SC-MP00 稳定用例',
  '1..1',
  '# tests 1',
  '# pass 1',
  '# fail 0',
  '# duration_ms 120.4',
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
function f_installRerunDouble(script = {}) {
  const state = { seq: 0, ...script };
  const node = mgr.command('node');
  after(() => { node.t_onRun(null); });
  node.t_onRun(async (call) => {
    if (!call.argv.includes('--test-name-pattern')) return undefined;
    state.seq += 1;
    const r = typeof state.result === 'function' ? state.result(state.seq) : state.result;
    return { status: r.status ?? 0, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
  });
  return state;
}

// 私有：装配独立项目（Git 世界 dev 基线 + 1 条已计划条目）并返回 Agent、Git 观测句柄、npm 账本。
// 与 dev-loop-fulltest-rerun 同款世界；npm 必传（首轮全量测试要打桩）。
function f_world(t, { npm } = {}) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-dev-rerun-pass-bug-')));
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
  // 被测项目用最小清单 + test 脚本：首轮 npm test 边界由 npm 命令替身交付，重跑 node --test 由
  // mgr 替身交付；不配 lint 脚本，收口验证不跑 lint。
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
  git.i_run(['commit', '-m', 'chore: 测试基线 REQ-20261215-001']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), terminal: i_createHumanTerminal({ projectRoot: f_ROOT }), git, f_ROOT, f_BOARD, calls };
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

// 读取：条目工作世界里自动登记的 Bug 目录清单（按单号排序）。
function f_bugDirs(f_BOARD) {
  try {
    return fs.readdirSync(`${f_BOARD}/data/bugs`).filter((n) => n.startsWith('BUG-')).sort();
  } catch {
    return [];
  }
}

// 私有：动态字符串转正则字面量（运行编号 / 提交号 / 错误信息均为纯文本）。
function f_re(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 场景：合回后全量测试首轮 1 条失败用例、重跑转通过——整轮按通过留痕的同时为该用例自动登记一条
 * 待接受 Bug，并把关联 Bug 单号并入 fulltestRun 留痕（REQ-20261215-001 SPEC-02 / SPEC-04）。
 * 输入：【Git 世界】1 条已计划条目经完整上报成为待合回；npm test 替身返回 1 条失败 TAP；
 * 重跑替身返回该用例通过；【命令】loop mergeback → loop check --json。
 * 预期：fulltest 状态仍为 passed；恰新建 1 条待接受 Bug，正文含统一标记行、「- 转通过用例：」
 * 登记行、所在文件、转通过轮次、首轮错误首行、日志位置（含运行编号文件名）、被测提交、
 * 「重跑转通过，属偶发失败」与「未定位」来源；check 的 fulltest 字段带关联 Bug 单号。
 * 单号：REQ-20261215-001（SPEC-02 / SPEC-04 / SPEC-05）。
 * 当前红灯原因：转通过提单行为未实现——合回全量测试收尾不建任何 Bug，fulltestRun 无关联字段。 */
test('SC-03 合回重跑转通过自动登记待接受Bug', async function testDevRerunPassFilesBug(t) {
  const { agent, f_BOARD } = f_world(t, { npm: { testStatus: 1, testStdout: f_TAP_FIRST_FAIL } });
  f_installRerunDouble({ result: { status: 0, stdout: f_TAP_RERUN_OK } });
  assert.ok(await f_reportCycle(agent, 'w1'), '装配：上报周期应成功');
  // 输入：合回（首轮失败后自动重跑失败用例并转通过）。
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(merge.code, 0, `mergeback 应正常结束：${f_tail(merge.err || merge.out)}`);
  // 基线：fulltest 按通过留痕且带重跑留痕（REQ-20261214-007 既有行为，本单不改）。
  const check = await agent.json(['loop', 'check']);
  assert.equal(check.fulltest?.status, 'passed', `重跑转通过应按通过留痕：${JSON.stringify(check.fulltest)}`);
  assert.equal(check.fulltest.rerun?.rounds, 1, '基线：重跑一轮');
  assert.equal(check.fulltest.rerun?.passedOnRerun?.length, 1, '基线：转通过名单一条');
  assert.ok(check.fulltest.logPath, `基线：fulltest 应带日志路径：${JSON.stringify(check.fulltest)}`);
  assert.ok(check.fulltest.commit, `基线：fulltest 应带被测提交：${JSON.stringify(check.fulltest)}`);
  // 预期 1（本单新行为，红灯点）：为转通过用例自动登记恰一条待接受 Bug。
  const bugs = f_bugDirs(f_BOARD);
  assert.equal(bugs.length, 1, `合回全量测试重跑转通过应自动登记 1 条 Bug（SPEC-02）：${bugs.join(',')}`);
  const bugId = bugs[0];
  const bugState = JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/status/${bugId}.json`, 'utf8'));
  assert.equal(bugState.status, 'submitted', '自动 Bug 应处于待接受');
  // 预期 2：Bug 内容可直接照着复现（SPEC-03；运行编号取日志文件名，与日志位置同源）。
  const readme = fs.readFileSync(`${f_BOARD}/data/bugs/${bugId}/README.md`, 'utf8');
  assert.match(readme, new RegExp(f_re(f_MARKER)), '正文应有统一识别标记行（去重判据）');
  assert.match(readme, new RegExp(`- 转通过用例：${f_re(f_CASE)}`), '正文应有「- 转通过用例：」登记行（去重匹配键）');
  assert.match(readme, new RegExp(f_re('flaky.test.mjs')), '正文应记录所在测试文件');
  assert.match(readme, /第 1 轮/, '正文应记录转通过轮次');
  assert.match(readme, new RegExp(f_re(f_MSG_FIRST)), '正文应记录首轮错误信息首行');
  assert.match(readme, new RegExp(f_re(check.fulltest.logPath)), '正文应记录全量测试日志位置（含运行编号文件名）');
  assert.match(readme, new RegExp(f_re(check.fulltest.commit)), '正文应记录被测提交（发起全量测试时的 dev HEAD）');
  assert.match(readme, /重跑转通过，属偶发失败/, '现象段应写明「重跑转通过，属偶发失败」且不预判原因');
  assert.match(readme, /未定位/, '引入来源应写「未定位」');
  // 预期 3：fulltestRun 并入关联 Bug 字段，经 loop check 可读（SPEC-04）。
  assert.deepEqual(check.fulltest.bugIds, [bugId], `fulltest 留痕应关联自动 Bug 单号：${JSON.stringify(check.fulltest)}`);
});

/**
 * 场景：合回后全量测试首轮全部通过——没有任何转通过用例，不得空建单
 *（REQ-20261215-001 SPEC-02 反向；护栏用例，不登记进条目用例）。
 * 输入：【Git 世界】1 条待合回运行；npm test 替身返回全部通过 TAP；【命令】loop mergeback。
 * 预期：fulltest 按通过留痕；不产生任何 Bug。
 * 单号：REQ-20261215-001。 */
test('SC-04 合回首轮全过不产生任何Bug', async function testDevFirstPassFilesNoBug(t) {
  const { agent, f_BOARD } = f_world(t, { npm: { testStatus: 0, testStdout: f_TAP_ALL_PASS } });
  assert.ok(await f_reportCycle(agent, 'w1'), '装配：上报周期应成功');
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(merge.code, 0, `mergeback 应正常结束：${f_tail(merge.err || merge.out)}`);
  const check = await agent.json(['loop', 'check']);
  assert.equal(check.fulltest?.status, 'passed', '首轮通过应按通过留痕');
  assert.deepEqual(f_bugDirs(f_BOARD), [], '正常通过轮次不得空建单（SPEC-02 反向）');
});
