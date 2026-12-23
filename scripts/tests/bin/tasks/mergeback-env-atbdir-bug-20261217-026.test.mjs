// 覆盖面：合回前验证的同步执行面（BUG-20261217-026）——带 ATB_DIR 上报时，CLI 串行合回
//（i_runCloseoutChecks → i_closeoutCommand → spawnSync）组装的验证子进程环境不应继承
// ATB_DIR（与既有 NODE_TEST_CONTEXT 同类清理）；其他环境变量照常继承、验证命令的参数与
// 执行目录不变（lint 与登记关联用例两类子进程同一组装点）。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实认领 / 写用例 / 上报 / 串行合回；
// 环境边界走 litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git）。
// ATB_DIR / NODE_TEST_CONTEXT 经 mock agent 的宿主环境注入（对应真实场景「AI 在独立工作区
// 带着 ATB_DIR 执行上报」——工作区没有本地看板数据目录，必须带它找板根）；npm / node 经
// 命令钩子（t_onRun）按调用形态分流——验证类调用返回受控结果，CLI 本体与守卫钩子的
// node 调用回落内置真实执行；子进程环境从 spawn 账本（call.options，含 env / cwd）独立观测。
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
const f_CASE_REL = 'tests/sample.test.mjs';
const f_CASE_NAME = '验证探针';
const f_METHOD = 'testEnvProbe';
const f_ITEM_ID = 'REQ-20261217-401';

// 私有：装配独立项目（内存 Git 世界 dev 基线 + 1 条已计划条目 + lint 脚本）并返回 Agent、
// Git 观测句柄与夹具板根。与 dev-loop-fulltest-rerun 同款世界；ATB_DIR / NODE_TEST_CONTEXT
// 经 mock agent 的宿主环境注入——被测 atb CLI 的 process.env 因此带这两个变量（真实上报
// 环境的同构形态）。
function f_world(t) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-env-atbdir-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); });
  // 排除清单附存放根依赖链接（i_dependencyExcludeRoots，BUG-20261222-017）：工作区布局下依赖
  // 在存放根 node_modules 链接里，清单不含该链接会被内存卷遮住，依赖检查误报缺失。
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs'))), ...i_dependencyExcludeRoots()] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); mgr.command('npm').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  // 被测项目清单带 lint 脚本：合回前验证先跑「npm run lint」（同步面），与登记用例同一组装点。
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' }, scripts: { lint: 'node lint.js', test: 'node --test' } }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ITEM_ID}.json`, JSON.stringify({ id: f_ITEM_ID, type: 'requirement', status: 'planned', title: '环境继承条目', createdAt: '2026-12-17T00:01:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${f_ITEM_ID}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_ITEM_ID} 环境继承条目\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${f_ITEM_ID}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 BUG-20261217-026']);
  const agent = i_createMockAgent({
    projectRoot: f_ROOT,
    env: { ATB_DIR: f_BOARD, NODE_TEST_CONTEXT: 'fixture-value' },
  });
  return { agent, git, f_ROOT, f_BOARD };
}

// 私有：命令钩子按调用形态分流（同步 / 异步两个分派面共用同一入口）——npm：lint 与 test
// 返回通过；node：带 --test 的验证调用返回「用例名通过」TAP，CLI 本体与守卫钩子的调用返回
// undefined 回落内置真实执行。调用本体（argv / options）同时记入 litenvi spawn 账本。
function f_installCommandStubs(t) {
  const f_passTap = `TAP version 13\nok 1 - ${f_CASE_NAME}\n1..1\n# tests 1\n# pass 1\n# fail 0\n`;
  mgr.command('npm').t_onRun((call) => {
    if (!(call.argv.includes('run') || call.argv.includes('test'))) return undefined;
    return { status: 0, stdout: '', stderr: '' };
  });
  mgr.command('node').t_onRun((call) => {
    if (!call.argv.includes('--test')) return undefined;
    return { status: 0, stdout: f_passTap, stderr: '' };
  });
}

// 私有：在工作区写登记用例——条目用例文档的 code-ref-js 引用块 + 可执行样例测试文件。
function f_registerCase(worktree) {
  const ref = JSON.stringify({ path: f_CASE_REL, method: f_METHOD });
  fs.mkdirSync(path.join(worktree, 'agent-team-board', 'data', 'requirements', f_ITEM_ID), { recursive: true });
  fs.writeFileSync(path.join(worktree, 'agent-team-board', 'data', 'requirements', f_ITEM_ID, 'test-cases.md'),
    '# 测试用例\n\n```code-ref-js\n' + ref + '\n```\n');
  fs.mkdirSync(path.dirname(path.join(worktree, f_CASE_REL)), { recursive: true });
  fs.writeFileSync(path.join(worktree, f_CASE_REL), `import { test } from 'node:test';\ntest('${f_CASE_NAME}', function ${f_METHOD}() {});\n`);
}

// 私有：读合回前验证的同步子进程账本——spawnSync 形态（options 带 encoding）且在受检工作区
// 执行的 lint / node --test 调用；合回后复验的 cwd 是 dev 检出目录，不在此列。
function f_beforeVerifyCalls(worktree) {
  return child.t_calls().filter((call) =>
    (call.command === 'npm' || call.command === 'node')
    && call.options && 'encoding' in call.options
    && call.options.cwd === worktree);
}

/**
 * 场景：带 ATB_DIR 的环境里上报并串行合回，合回前验证子进程（lint 与登记关联用例）的环境
 * 不再继承 ATB_DIR（EXPECT-01 / SC-01）。修复前 `{ ...process.env }` 原样继承，ATB_DIR 进入
 * 子进程环境，被测世界的板根解析短路到 ATB_DIR 指向的目录，夹具条目与运行账本不可见、
 * 关联用例误报失败（2026-12-17 REQ-20261212-004 收口实测 SC-CR-01 / SC-07）。
 * 输入：【文件】内存 Git 世界 1 条已计划条目（清单带 lint 脚本），工作区里登记一条样例用例；
 * 【命令】mock agent 宿主环境带 ATB_DIR 与 NODE_TEST_CONTEXT 执行 loop next → claim → report →
 * receipt → loop mergeback（串行合回子代理，合回前验证在其内同步执行）。
 * 预期：SC-01 带ATB_DIR上报时同步验证子进程环境不含ATB_DIR（下列各项逐条成立）。
 * 预期 1（基线）：合回真实完成且合回前验证恰两条同步子进程在工作区执行（lint + node --test）。
 * 预期 2（红灯断言）：两条子进程的环境都不含 ATB_DIR。预期 3：环境仍继承其他变量（PATH
 * 非空）且 NODE_TEST_CONTEXT 按既有口径被清理。预期 4：验证命令的参数与执行目录不变
 *（lint 为 npm run lint；node --test 带 --test-name-pattern 字面量用例名与登记用例的相对路径——
 * 登记路径按 code-ref 原样相对工作区传入，cwd 已是受检工作区）。
 * 单号：BUG-20261217-026（EXPECT-01）
 */
test('SC-01 带ATB_DIR上报时同步验证子进程环境不含ATB_DIR', async function testSyncVerifyEnvDropsAtbDir(t) {
  const { agent, git } = f_world(t);
  f_installCommandStubs(t);
  // 输入：认领建工作区，写登记用例（引用块 + 可执行样例），带 ATB_DIR 上报并合回
  const claimed = await agent.run(['loop', 'next', '--by', 'w1', '--json']);
  assert.equal(claimed.code, 0, `装配：loop next 应成功：${claimed.err || claimed.out}`);
  const claim = JSON.parse(claimed.out.trim());
  assert.ok(claim.itemId, `装配：应领到已计划条目：${claimed.out}`);
  await agent.call(['claim', claim.itemId, '--by', 'w1', '--run', claim.runId]);
  const worktree = (await agent.json(['show', claim.itemId])).worktree;
  assert.ok(worktree?.path, '装配：认领后应给出工作区路径');
  f_registerCase(worktree.path);
  const devBefore = git.i_run(['rev-parse', 'dev']).stdout.trim();
  const report = await agent.run(['report', claim.itemId, '--framework', 'node --test', '--summary', '样例上报', '--by', 'w1', '--run', claim.runId]);
  assert.equal(report.code, 0, `装配：上报应成功：${report.err || report.out}`);
  const receipt = await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  assert.equal(receipt.code, 0, `装配：回执应成功：${receipt.err || receipt.out}`);
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(merge.code, 0, `装配基线：合回应正常结束：${merge.err || merge.out}`);
  const mergePayload = JSON.parse(merge.out.trim());
  assert.equal(mergePayload.merged, 1, `装配基线：条目应真实合回，实际 ${JSON.stringify(mergePayload.results)}`);
  const devAfter = git.i_run(['rev-parse', 'dev']).stdout.trim();
  assert.notEqual(devAfter, devBefore, `装配基线：合回后 dev 应前进，实际 dev 仍在 ${devBefore}`);
  // 预期 1：合回前验证恰两条同步子进程在工作区执行——npm run lint 与 node --test
  const calls = f_beforeVerifyCalls(worktree.path);
  assert.equal(calls.length, 2, `合回前验证应恰两条同步子进程（lint + 登记用例）在工作区执行，实际 ${JSON.stringify(calls.map((call) => [call.command, call.args]))}`);
  // 预期 2（红灯断言）：验证子进程环境不含 ATB_DIR——修复前继承到夹具板根，被测世界解析短路
  for (const call of calls) {
    assert.ok(!('ATB_DIR' in call.options.env),
      `${call.command} 验证子进程环境不应继承 ATB_DIR，实际 ${JSON.stringify(call.options.env && call.options.env.ATB_DIR)}`);
  }
  const lint = calls.find((call) => call.command === 'npm');
  const runCase = calls.find((call) => call.command === 'node');
  assert.ok(lint && runCase, `装配基线：两条子进程应分别是 npm lint 与 node --test，实际 ${JSON.stringify(calls.map((call) => call.command))}`);
  // 预期 3：其他变量照常继承（PATH 非空），NODE_TEST_CONTEXT 按既有口径被清理
  for (const call of calls) {
    assert.ok(typeof call.options.env.PATH === 'string' && call.options.env.PATH.length > 0,
      `${call.command} 验证子进程环境应照常继承 PATH，实际 ${JSON.stringify(call.options.env && call.options.env.PATH)}`);
    assert.ok(!('NODE_TEST_CONTEXT' in call.options.env),
      `${call.command} 验证子进程环境应保持既有 NODE_TEST_CONTEXT 清理口径，实际 ${JSON.stringify(call.options.env && call.options.env.NODE_TEST_CONTEXT)}`);
  }
  // 预期 4：验证命令的参数与执行目录不变
  assert.deepEqual(lint.args, ['run', 'lint'], `lint 应为 npm run lint，实际 ${JSON.stringify(lint.args)}`);
  assert.deepEqual(runCase.args, ['--test', '--test-name-pattern', `^(?:${f_CASE_NAME})$`, f_CASE_REL],
    `登记用例命令参数应保持既有形态（登记路径按 code-ref 原样相对工作区传入，cwd 已是工作区），实际 ${JSON.stringify(runCase.args)}`);
  assert.equal(lint.options.cwd, worktree.path, `lint 应在受检工作区执行，实际 ${JSON.stringify(lint.options.cwd)}`);
  assert.equal(runCase.options.cwd, worktree.path, `登记用例应在受检工作区执行，实际 ${JSON.stringify(runCase.options.cwd)}`);
});
