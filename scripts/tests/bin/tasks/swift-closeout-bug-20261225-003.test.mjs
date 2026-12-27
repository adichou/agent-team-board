// BUG-20261225-003 Swift 编译失败的合回拒绝原因不再包含编译错误输出：本单 2 个关联用例。
// 引入点 5e349a04c（BUG-20261224-007）把逐方法 swift 失败的合回原因改为聚合分类摘要后，
// 原因不再附带原始输出尾巴：编译错误标记（SC-01，含真实文件前缀词形的分类缺口）与断言
// 错误详情（SC-02）都从原因中消失。本单契约：编译失败分类正确且原因保留受限输出尾巴、
// 断言失败原因保留错误详情；筛选零匹配组形态不回退由既有护栏用例守护，不在本单登记。
// 业务真实执行：模拟 Agent 经宿主终端工具完整执行 atb.mjs（loop next/claim/report/receipt/
// loop mergeback）；看板数据与项目文件落 lite 内存卷，Git 用真 Git（lite-cmd-git）；swift
// 在外部命令边界承接（按场景装配输出与退出码），命令账本（argv、cwd）作外部命令观测面。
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
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_sourceExcludeRoots } from '../../lib/installed-atb.mjs';

// 夹具条目：普通 SwiftPM 包（无插件、无 litenvi 声明 → 合回前验证走 V1 逐方法路径，
// 与 swift-stack-req-20261215-002 SC-06 同一执行面，聚合分类渲染在该路径生效）。
const f_ID = 'REQ-20261225-900';

// 样例 Swift 测试文件：方法 testExample 供 code-ref-swift 引用定位（内容与登记文件一致）。
const f_ALPHA = [
  'import Testing',
  '',
  'struct AlphaTests {',
  '    /// 场景：BUG-20261225-003 夹具 Swift 用例，供核验器定位方法。',
  '    /// 输入：必然失败的断言（红灯输入）。',
  '    /// 预期：核验器按 Swift 运行器真实执行并确认断言失败。',
  '    /// 单号：BUG-20261225-003。',
  '    @Test func testExample() {',
  '        #expect(Bool(false), "ATB-SAMPLE-ASSERT-FAIL")',
  '    }',
  '}',
].join('\n');

// 普通 SwiftPM 包清单（无插件、无 litenvi）。
const f_SWIFT_PLAIN = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    targets: [',
  '        .testTarget(name: "AlphaTests", dependencies: [])',
  '    ]',
  ')',
].join('\n');

// 条目文档：README 带编号规格、用例文档登记 Alpha 目标的 testExample 引用（与播种文件一致）。
function f_itemDocs() {
  const specText = '合回验证按 Swift 语言运行登记用例。登记的 Swift 用例按 swift test --filter 真实执行，退出码与输出记入验证记录。';
  const readme = [
    `# ${f_ID} 合回验证示例`, '', '## 背景', 'Swift 条目登记 Swift 用例引用。', '', '## 痛点', '现有合回验证按 JavaScript 解析 .swift 引用。', '',
    '## 规格', '', `- **SPEC-01 ${specText}**`, '',
  ].join('\n');
  const cases = [
    '# 测试用例 — ' + f_ID, '', '## 具体用例', '', `### SPEC-01 ${specText}`, '',
    '登记的同名方法按测试目标过滤执行。', '',
    '##### SC-01 Alpha 目标的同名方法', '',
    '```code-ref-swift',
    JSON.stringify({ path: 'Tests/AlphaTests/AlphaTests.swift', method: 'testExample' }),
    '```', '',
  ].join('\n');
  return { readme, cases };
}

// swift 命令边界：每次调用记入账本（argv、cwd），响应由 state 提供，可在用例中途改写。
function f_installSwift(calls, state) {
  mgr.t_defineUserCommand('swift', {
    i_runSync(argv, ctx) {
      calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
      if (argv[0] === 'test' && argv.includes('--filter')) return state.filter;
      if (argv[0] === 'package') return state.lintest;
      if (argv[0] === 'test') return state.fulltest;
      return { status: 1, stdout: '', stderr: '样例世界只装配了 swift test / swift package atb-lintest\n' };
    },
  });
  return state;
}

// 真实仓库根：hooks 与 state-guard 的来源（真实盘读取在 lite-fs exclude 黑名单内直通）。
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));

// 私有：装配独立 SwiftPM 项目（普通包 + AlphaTests 样例文件）并返回 Agent、命令账本与可改写的
// swift 响应状态。条目置为 planned，条目文档目录就绪，Git 基线提交含播种文件。
function f_loopWorld(t) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-swift-closeout-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => {
    mgr.command('git').t_onRun(null);
    mgr.command('node').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
    fs.rmSync(f_ROOT, { recursive: true, force: true });
  });
  fs.t_mock({ exclude: i_sourceExcludeRoots() });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  const swiftCalls = [];
  const swiftState = f_installSwift(swiftCalls, {
    filter: { status: 0, stdout: "Test Suite 'All' started\n✔ Test testExample passed (0.001s)\n✔ Test run with 1 test passed\n", stderr: '' },
    fulltest: { status: 0, stdout: "✔ Test run with 56 tests passed\nATB-SWIFT-FULLTEST-RUN\n", stderr: '' },
    lintest: { status: 0, stdout: 'ATB-LINTEST-RUN: all checks passed\n', stderr: '' },
  });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/Package.swift`, f_SWIFT_PLAIN);
  fs.mkdirSync(`${f_ROOT}/Tests/AlphaTests`, { recursive: true });
  fs.writeFileSync(`${f_ROOT}/Tests/AlphaTests/AlphaTests.swift`, f_ALPHA);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'requirement', status: 'planned', title: '合回验证示例项目', createdAt: '2026-12-25T00:00:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${f_ID}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_ID} 合回验证示例项目\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${f_ID}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\n.build/\n');
  git.i_run(['add', '--', '.gitignore', 'hooks', 'scripts', 'Package.swift', 'Tests', 'agent-team-board/data']);
  git.i_run(['commit', '-m', `chore: 测试基线 ${f_ID}`]);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), swiftCalls, swiftState, git, f_ROOT, f_BOARD, f_REPOSITORY };
}

// 私有：模拟开发子代理领取并上报。docs 为领取后写入工作区条目目录的文件清单（[相对路径, 内容]）。
async function f_reportCycle(agent, owner, docs = []) {
  const claimed = await agent.run(['loop', 'next', '--by', owner, '--json']);
  if (claimed.code !== 0) return { claim: null };
  const claim = JSON.parse(claimed.out.trim());
  if (!claim.itemId) return { claim: null };
  const claimedNow = await agent.run(['claim', claim.itemId, '--by', owner, '--run', claim.runId]);
  if (claimedNow.code !== 0) return { claim: null };
  const worktree = (await agent.json(['show', claim.itemId])).worktree;
  const itemDir = path.join(worktree.path, 'agent-team-board', 'data', 'requirements', claim.itemId);
  for (const [rel, content] of docs) {
    fs.mkdirSync(path.join(path.dirname(path.join(itemDir, rel))), { recursive: true });
    fs.writeFileSync(path.join(itemDir, rel), content);
  }
  await agent.run(['report', claim.itemId, '--framework', 'swift test', '--summary', '样例上报', '--by', owner, '--run', claim.runId]);
  await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  return { claim };
}

/**
 * 场景：SC-01 逐方法 swift 编译失败（真实 swiftc 诊断词形：错误行带「文件路径:行:列: error:」
 * 前缀，error: 不在行首）导致合回被拒时，拒绝原因显式分类「编译失败」且保留编译错误输出尾巴。
 * 输入：【文件】普通 SwiftPM 包、AlphaTests 目标含 testExample 且已登记；【命令】swift test
 * --filter 装配为退出码 1、stdout 构建进度、stderr 文件前缀编译错误（带样例标记
 * ATB-SAMPLE-COMPILE-ERROR）；loop next → claim → 上报 → loop mergeback。
 * 预期：合回被拒（基线）；预期 2：失败原因分类「编译失败」（修复前文件前缀词形不满足行首
 * error: 判定被归入筛选零匹配 → 断言红灯）；预期 3：失败原因包含编译错误输出标记
 * ATB-SAMPLE-COMPILE-ERROR（5e349a04c 起聚合摘要丢失原始输出 → 断言红灯）。
 * 单号：BUG-20261225-003（EXPECT-01）。
 */
test('SC-01 编译失败被拒原因分类编译失败且含编译错误输出', async function testCompileFailureReasonClassifiesAndKeepsOutput(t) {
  const { agent, swiftState } = f_loopWorld(t);
  const docs = f_itemDocs();
  swiftState.filter = {
    status: 1,
    stdout: 'Building for debugging...\nCompiling DemoSwift AlphaTests.swift\n',
    stderr: '/tmp/demo/Tests/AlphaTests/AlphaTests.swift:5:9: error: cannot build module "DemoSwift" (ATB-SAMPLE-COMPILE-ERROR)\n',
  };
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await agent.json(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1：编译失败时合回被拒（基线行为，修复不得改变）
  assert.equal(merge.failed, 1, `编译失败时合回应被拒：${JSON.stringify(merge.results)}`);
  const reason = String((merge.results[0] || {}).reason || '');
  // 预期 2：失败原因显式分类「编译失败」（修复前文件前缀词形被归入筛选零匹配 → 断言红灯）
  assert.match(reason, /编译失败/, `失败原因应分类编译失败：${reason.slice(0, 300)}`);
  // 预期 3：失败原因保留编译错误输出标记（聚合摘要不得再丢失原始输出 → 断言红灯）
  assert.match(reason, /ATB-SAMPLE-COMPILE-ERROR/, `失败原因应包含编译错误输出：${reason.slice(0, 300)}`);
});

/**
 * 场景：SC-02 逐方法 swift 断言失败导致合回被拒时，拒绝原因保留失败用例名与断言错误详情。
 * 输入：同 SC-01 装配；swift test --filter 装配为退出码 1、stdout 带 ✘ 执行记录与断言错误输出
 * ATB-SAMPLE-ASSERT-FAIL（swift testing 真实失败形态）；loop mergeback。
 * 预期：合回被拒（基线）；预期 2：失败原因含登记用例名 testExample（聚合标识清单，当前已满足）；
 * 预期 3：失败原因包含断言错误详情 ATB-SAMPLE-ASSERT-FAIL（5e349a04c 起聚合摘要丢失原始输出
 * → 断言红灯；SC-06 重试阶段同一缺口此前被第一阶段失败遮住）。
 * 单号：BUG-20261225-003（EXPECT-02）。
 */
test('SC-02 断言失败被拒原因保留用例名与断言错误详情', async function testAssertionFailureReasonKeepsErrorDetail(t) {
  const { agent, swiftState } = f_loopWorld(t);
  const docs = f_itemDocs();
  swiftState.filter = {
    status: 1,
    stdout: '✘ Test testExample recorded an issue\n    ATB-SAMPLE-ASSERT-FAIL: Expectation failed\n✘ Test run with 1 test failed after 0.001 seconds\n',
    stderr: '',
  };
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await agent.json(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1：断言失败时合回被拒（基线行为，修复不得改变）
  assert.equal(merge.failed, 1, `断言失败时合回应被拒：${JSON.stringify(merge.results)}`);
  const reason = String((merge.results[0] || {}).reason || '');
  // 预期 2：失败原因包含登记用例名（聚合标识清单承载，当前已满足）
  assert.match(reason, /testExample/, `失败原因应包含登记的用例方法名：${reason.slice(0, 300)}`);
  // 预期 3：失败原因包含断言错误详情（聚合摘要不得再丢失原始输出 → 断言红灯）
  assert.match(reason, /ATB-SAMPLE-ASSERT-FAIL/, `失败原因应包含断言错误输出：${reason.slice(0, 300)}`);
});
