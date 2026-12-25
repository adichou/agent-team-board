// BUG-20261215-017 Package.swift 测试 target 名解析取到依赖的 product 名（Yams）：本单 3 个红灯用例 + 1 个护栏用例。
// 缺陷形态（当前实现）：f_manifestTestTargets 提取 name 的正则 /(?:^|[,(]\s*)name:\s*"…"/ 里 ^ 没有
// m 标志，只匹配实参文本开头；多行声明的 name: 前面是换行加缩进匹配不上，正则继续向后命中依赖里
// 的 .product(name: "Yams")，目标名被解析成 Yams，swift test --filter Yams.方法 在真实工具链上零匹配。
// 覆盖面：refine done 分析核验路径下多行声明（含嵌套 .product）目标名取声明名（SC-01）；合回路径
//（report 合回前验证与 loop mergeback 合回后复验）同一口径（SC-02）；省略 name: 标签解析不出名字时
// 不猜、过滤实参退化为省略 target 的「类型/方法」形态，不返回依赖名（SC-03，BUG-20261225-011
// 修订退化形态）；护栏：单行声明含嵌套 .product 时仍取声明名
//（不登记，修复不得破坏单行形态）。
// 业务真实执行：模拟 Agent 经宿主终端工具完整执行 atb.mjs（refine next/done、loop next/claim/report/
// receipt/mergeback）；看板数据与项目文件落 lite 内存卷，Git 用真 Git（lite-cmd-git）；swift 在外部命令
// 边界承接——按场景装配输出与退出码，命令账本（argv、cwd）作过滤表达式观测面；Package.swift 用真实
// atb-swift-lint 的多行声明形态（设计文档 design.md 引用的原文形状）。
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
import { i_sourceExcludeRoots } from '../../lib/installed-atb.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
// 世界排除清单换用共享装配助手（BUG-20261222-008）：源码根、litenvi 根与依赖所在的 node_modules
// （工作区布局为存放根链接，BUG-20261212-011）由助手统一推导，替代此前按布局分支的手写清单——
// 原清单把整个存放根目录透传，超出依赖检查实际遍历的 node_modules 子树；助手只放行依赖那一份，
// 收窄透传范围的同时保持依赖检查通过。
const f_ID = 'REQ-20261215-002';
const f_TARGET = 'ATBSwiftLintTests';
const f_METHOD = 'tupleInjectionRequiresRevocation';
const f_RULES_FILE = 'Tests/Plugin/Rules/ATBLintestNoLitenviCleanupInTestTests.swift';

// 真实 atb-swift-lint 的 Package.swift 形态（BUG-20261215-017 缺陷现场）：多行声明，name: 前有换行
// 与缩进，依赖数组里嵌套 .product(name: "Yams", package: "Yams")，path 为 Tests，测试文件在子目录分区存放。
const f_MANIFEST_MULTILINE = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "ATBSwiftLint",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0"),',
  '        .package(url: "https://example.com/jpsim/Yams.git", from: "5.0.6")',
  '    ],',
  '    targets: [',
  '        .testTarget(',
  `            name: "${f_TARGET}",`,
  '            dependencies: ["ATBCheckerCore", .product(name: "Yams", package: "Yams")],',
  '            path: "Tests"',
  '        )',
  '    ]',
  ')',
].join('\n');

// 首实参省略 name: 标签的多行声明（Swift 允许省略首实参标签）：目标名解析不出，按「推导不出目标」
// 既有口径退化；依赖里的 .product(name: "Yams") 不得被当成 target 名（SC-03）。
const f_MANIFEST_NO_NAME_LABEL = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "ATBSwiftLint",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0"),',
  '        .package(url: "https://example.com/jpsim/Yams.git", from: "5.0.6")',
  '    ],',
  '    targets: [',
  '        .testTarget(',
  `            "${f_TARGET}",`,
  '            dependencies: ["ATBCheckerCore", .product(name: "Yams", package: "Yams")],',
  '            path: "Tests"',
  '        )',
  '    ]',
  ')',
].join('\n');

// 单行声明且依赖含嵌套 .product 的清单（护栏用例）：name 紧跟左括号，现行实现已正确取声明名，
// 修复不得破坏该形态（BUG-20261215-015 SC-01 夹具即单行形态，此处补嵌套 product 变体）。
const f_MANIFEST_ONELINE_PRODUCT = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0"),',
  '        .package(url: "https://example.com/jpsim/Yams.git", from: "5.0.6")',
  '    ],',
  '    targets: [',
  '        .testTarget(name: "AlphaTests", dependencies: [.product(name: "Yams", package: "Yams")], path: "Tests")',
  '    ]',
  ')',
].join('\n');

// 样例 Swift 测试文件：方法带 @Test 属性（命名不必 test 前缀），供 code-ref-swift 引用定位；
// 断言内容不真实执行（swift 命令经边界承接），仅作为登记解析的定位目标。
const f_swiftSample = (type, methods) => [
  'import Testing',
  '',
  `struct ${type} {`,
  ...methods.flatMap((method) => [
    '    /// 场景：BUG-20261215-017 样例 Swift 用例，供引用定位。',
    '    /// 输入：必然失败的断言（样例内容不真实执行，swift 命令经边界承接）。',
    '    /// 预期：核验按 swift test --filter 装配执行并确认记录。',
    '    /// 单号：REQ-20261215-002。',
    `    @Test func ${method}() {`,
    '        #expect(Bool(false), "ATB-SAMPLE-ASSERT-FAIL")',
    '    }',
    '',
  ]),
  '}',
].join('\n');

// code-ref-swift 引用块（块内 JSON 含 path 与 method）。
const f_ref = (rel, method) => '```code-ref-swift\n' + JSON.stringify({ path: rel, method }) + '\n```';

// swift 命令边界：每次调用记入账本（argv、cwd），响应由状态槽位提供。
function f_installSwift(calls, state) {
  mgr.t_defineUserCommand('swift', {
    i_runSync(argv, ctx) {
      calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
      if (argv[0] === 'test' && argv.includes('--filter')) return state.filter;
      if (argv[0] === 'package') return state.lintest;
      if (argv[0] === 'test') return state.fulltest;
      return { status: 1, stdout: '', stderr: '样例世界只装配了 swift test / swift package\n' };
    },
  });
  return state;
}

// 分析核验要求的红灯响应：✘ 执行记录 + 退出码 1（f_checkSwiftRed 的有效红灯输入）。
const f_redFilter = (methods) => ({
  status: 1,
  stdout: methods.map((m) => `✘ Test ${m} recorded an issue (0.001s)`).join('\n') + '\n✘ Test run with 1 test failed\n',
  stderr: '',
});

// 合回验证的通过响应：✔ 执行记录含登记方法名 + 退出码 0（零匹配判定放行）。
const f_passFilter = (methods) => ({
  status: 0,
  stdout: methods.map((m) => `✔ Test ${m} passed (0.001s)`).join('\n') + '\n✔ Test run finished\n',
  stderr: '',
});

// 假世界条目文档：README 规格与用例文档共用同一规格文字，登记 refs 中的 Swift 引用块。
function f_itemDocs(refs) {
  const specText = '登记的 Swift 用例引用按 Swift 语言解析并真实执行。';
  return {
    readme: [
      `# ${f_ID} ATB 支持 Swift 技术栈优化`, '', '## 背景', 'Swift 条目登记 Swift 用例引用。', '',
      '## 痛点', '现有核验只识别 code-ref-js。', '', '## 规格', '', `- **SPEC-01 ${specText}**`, '',
    ].join('\n'),
    cases: [
      '# 测试用例 — ' + f_ID, '', '## 具体用例', '', `### SPEC-01 ${specText}`, '',
      '##### SC-01 登记的 Swift 用例按 swift test --filter 执行', '', refs.join('\n'), '',
    ].join('\n'),
  };
}

// 观测面：从 swift 命令账本提取全部 --filter 实参（含一条命令携带多条 --filter 的形态）；
// 只做观测提取，断言留在用例内。
function f_filterArgsOf(calls) {
  const args = [];
  for (const call of calls) {
    if (call.argv[0] !== 'test') continue;
    for (let i = 0; i < call.argv.length; i++) {
      if (call.argv[i] === '--filter' && i + 1 < call.argv.length) args.push(String(call.argv[i + 1]));
    }
  }
  return args;
}

// ---------- AI 分析世界（SC-01 / SC-03 / 护栏）：refine next → 写文档 → refine done ----------

// 私有：装配独立 Swift 项目并领取分析运行。packageSwift 为 Package.swift 内容；seedFiles 为提交进
// Git 的文件清单（[相对路径, 内容]）；refs 是写入条目用例文档的 code-ref-swift 引用块；filter 为
// swift --filter 的装配响应（分析核验要求红灯输入）。
async function f_refineWorld(t, { packageSwift, seedFiles, refs, filter }) {
  // 项目与潜在条目工作区是同级目录：依赖链接放在共同物理父目录上，真实依赖解析同时服务内存项目
  // 与其条目工作区。链接必须在 t_mock 前经 lite-fs 的真实直通创建。
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-swift-manifest-')));
  const f_ROOT = path.join(f_TEMP, 'project');
  fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP, 'node_modules'), 'dir');
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  const f_DOC = `${f_BOARD}/data/requirements/${f_ID}`;
  t.after(() => {
    mgr.command('node').t_onRun(null);
    mgr.command('git').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
    fs.rmSync(f_TEMP, { recursive: true, force: true });
  });
  fs.t_mock({ exclude: i_sourceExcludeRoots() });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  const swiftCalls = [];
  f_installSwift(swiftCalls, {
    filter,
    fulltest: { status: 0, stdout: '✔ Test run with 1 test passed\n', stderr: '' },
    lintest: { status: 0, stdout: 'ok\n', stderr: '' },
  });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(f_DOC, { recursive: true });
  fs.writeFileSync(`${f_DOC}/README.md`, `# ${f_ID} ATB 支持 Swift 技术栈优化\n\n## 描述\n\n待完善。\n`);
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/Package.swift`, packageSwift);
  for (const [rel, content] of seedFiles) {
    fs.mkdirSync(path.join(f_ROOT, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(f_ROOT, rel), content);
  }
  const settings = { version: 1, refine: { autoPlanAfterDone: true } };
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify(settings));
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, status: 'accepted', title: 'ATB 支持 Swift 技术栈优化', createdAt: '2026-12-15T00:00:00Z', history: [] }));
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'hooks', 'scripts', 'Package.swift', 'Tests', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 REQ-20261215-002']);
  const agent = i_createMockAgent({ projectRoot: f_ROOT });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1', '--json']);
  const run = JSON.parse(next.out.trim());
  const docs = f_itemDocs(refs);
  fs.writeFileSync(`${run.itemDir}/README.md`, docs.readme);
  fs.writeFileSync(`${run.itemDir}/test-cases.md`, docs.cases);
  return { agent, run, swiftCalls };
}

// ---------- 开发 loop 世界（SC-02）：loop next → claim → report/receipt → loop mergeback ----------

// 私有：装配独立 SwiftPM 项目并返回 Agent、命令账本。packageSwift 为 Package.swift 内容；seedFiles
// 为提交进 Git 的文件清单（[相对路径, 内容]）；filterMethods 为 swift --filter 通过响应中出现的
// 方法名（✔ 执行记录含方法名，零匹配判定放行）。
function f_loopWorld(t, { packageSwift, seedFiles, filterMethods = [f_METHOD] }) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-swift-merge-')));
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
  f_installSwift(swiftCalls, {
    filter: f_passFilter(filterMethods),
    fulltest: { status: 0, stdout: '✔ Test run with 1 test passed\n', stderr: '' },
    lintest: { status: 0, stdout: 'ok\n', stderr: '' },
  });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/Package.swift`, packageSwift);
  for (const [rel, content] of seedFiles) {
    fs.mkdirSync(path.join(f_ROOT, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(f_ROOT, rel), content);
  }
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'requirement', status: 'planned', title: 'ATB 支持 Swift 技术栈优化', createdAt: '2026-12-15T00:00:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${f_ID}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_ID} ATB 支持 Swift 技术栈优化\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${f_ID}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\n.build/\n');
  git.i_run(['add', '--', '.gitignore', 'hooks', 'scripts', 'Package.swift', 'Tests', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 REQ-20261215-002']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), swiftCalls };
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
    fs.mkdirSync(path.dirname(path.join(itemDir, rel)), { recursive: true });
    fs.writeFileSync(path.join(itemDir, rel), content);
  }
  await agent.run(['report', claim.itemId, '--framework', 'swift test', '--summary', '样例上报', '--by', owner, '--run', claim.runId]);
  await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  return { claim };
}

// ---------- 红灯用例：SC-01 ～ SC-03 ----------

/**
 * 场景：SC-01 分析核验路径下（refine done），Package.swift 测试 target 为多行声明且依赖嵌套
 * .product(name: "Yams")（真实 atb-swift-lint 形态），过滤实参取 target 自己的 name: 声明名，
 * 不取依赖里的嵌套实参名（BUG-20261215-017 现实现取到 Yams，--filter Yams.方法 真实工具链零匹配）。
 * 输入：【文件】f_MANIFEST_MULTILINE 的 Package.swift、登记文件 Tests/Plugin/Rules/ 下含方法
 * tupleInjectionRequiresRevocation；【命令】swift 装配为红灯；refine next 写文档后 refine done。
 * 预期：SC-01 多行声明的目标名取自己的 name 不取依赖 product 名（下列各项逐条成立）。
 * 预期 1（基线）：refine done 核验流程成功且 Swift 用例真实经 swift test --filter 发起；
 * 预期 2：过滤实参恰为「ATBSwiftLintTests.方法」字面量，不携带依赖 product 名 Yams。
 * 单号：BUG-20261215-017（EXPECT-01）。
 */
test('SC-01 多行声明的目标名取自己的 name 不取依赖 product 名', async function testRefineFilterUsesDeclaredTargetName(t) {
  // 输入：多行声明 + 嵌套 product 的真实清单形态；swift 装配为红灯；refine done 完成分析核验
  const { agent, run, swiftCalls } = await f_refineWorld(t, {
    packageSwift: f_MANIFEST_MULTILINE,
    seedFiles: [[f_RULES_FILE, f_swiftSample('ATBLintestNoLitenviCleanupInTestTests', [f_METHOD])]],
    refs: [f_ref(f_RULES_FILE, f_METHOD)],
    filter: f_redFilter([f_METHOD]),
  });
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全 Swift 目标名解析规格']);
  // 预期 1（基线）：核验流程成功且 swift test --filter 真实发起
  assert.equal(result.code, 0, `装配基线：refine done 应成功，实际 ${String(result.err || result.out).slice(0, 300)}`);
  const filterArgs = f_filterArgsOf(swiftCalls);
  assert.ok(filterArgs.length >= 1, `登记的 Swift 用例应经 swift test --filter 执行，实际账本 ${JSON.stringify(swiftCalls)}`);
  // 预期 2：过滤实参恰为声明目标名 + suite 链（登记方法在 struct 内，真实 ID 为
  // 目标.suite/方法()，BUG-20261221-011 起带链），不携带依赖 product 名 Yams
  assert.ok(filterArgs.some((arg) => arg === `${f_TARGET}.ATBLintestNoLitenviCleanupInTestTests/${f_METHOD}`), `过滤实参应恰为 ${f_TARGET}.ATBLintestNoLitenviCleanupInTestTests/${f_METHOD}，实际 ${JSON.stringify(filterArgs)}`);
  assert.ok(!filterArgs.some((arg) => arg.startsWith('Yams.')), `过滤实参不得携带依赖 product 名 Yams.方法，实际 ${JSON.stringify(filterArgs)}`);
});

/**
 * 场景：SC-02 合回路径下（report 合回前验证 + loop mergeback 合回后复验，i_closeoutCases），
 * 同一多行声明清单的两个登记方法（Tests/Plugin/Rules/ 与 Tests/Config/ 各一）过滤实参均取
 * 声明名，不取依赖 product 名（BUG-20261215-017 同一根因的合回消费点）。
 * 输入：【文件】f_MANIFEST_MULTILINE 的 Package.swift、同一 target 下两个登记文件各含一个登记
 * 方法；【命令】swift 装配为通过（✔ + 退出码 0）；loop next → claim → report → receipt → mergeback。
 * 预期：SC-02 合回路径目标名同样取声明名（下列各项逐条成立）。
 * 预期 1（基线）：合回前验证与合回后复验通过、条目正常合回；预期 2：两个登记方法的过滤实参均恰为
 * 「ATBSwiftLintTests.方法」字面量，不携带 Yams。
 * 单号：BUG-20261215-017（EXPECT-02）。
 */
test('SC-02 合回路径目标名同样取声明名', async function testMergebackFilterUsesDeclaredTargetName(t) {
  // 输入：多行声明清单，同一 target 下两个登记文件各登记一个方法；swift 装配为通过
  const configFile = 'Tests/Config/ATBLintestTests.swift';
  const { agent, swiftCalls } = f_loopWorld(t, {
    packageSwift: f_MANIFEST_MULTILINE,
    seedFiles: [
      [f_RULES_FILE, f_swiftSample('ATBLintestNoLitenviCleanupInTestTests', [f_METHOD])],
      [configFile, f_swiftSample('ATBLintestTests', ['testConfigLoads'])],
    ],
    filterMethods: [f_METHOD, 'testConfigLoads'],
  });
  const docs = f_itemDocs([f_ref(f_RULES_FILE, f_METHOD), f_ref(configFile, 'testConfigLoads')]);
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await agent.json(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1（基线）：装配响应使合回前后验证通过、条目正常合回
  assert.equal(merge.failed, 0, `装配基线：合回应成功，实际失败原因 ${JSON.stringify(merge.results)}`);
  assert.equal(merge.merged, 1, `条目应合回 1 条，实际 ${JSON.stringify(merge.results)}`);
  const filterArgs = f_filterArgsOf(swiftCalls);
  // 预期 2：两个登记方法的过滤实参均恰为声明目标名 + suite 链（合回前后两阶段，BUG-20261221-011
  // 起带链），不携带依赖 product 名
  assert.ok(filterArgs.some((arg) => arg === `${f_TARGET}.ATBLintestNoLitenviCleanupInTestTests/${f_METHOD}`), `合回路径过滤实参应含 ${f_TARGET}.ATBLintestNoLitenviCleanupInTestTests/${f_METHOD}，实际 ${JSON.stringify(filterArgs)}`);
  assert.ok(filterArgs.some((arg) => arg === `${f_TARGET}.ATBLintestTests/testConfigLoads`), `合回路径过滤实参应含 ${f_TARGET}.ATBLintestTests/testConfigLoads，实际 ${JSON.stringify(filterArgs)}`);
  assert.ok(!filterArgs.some((arg) => arg.startsWith('Yams.')), `合回路径过滤实参不得携带依赖 product 名 Yams.方法，实际 ${JSON.stringify(filterArgs)}`);
});

/**
 * 场景：SC-03 声明省略 name: 标签（首实参标签省略的合法 Swift 写法）时目标名解析不出：按
 * 「推导不出目标」既有口径退化——登记文件直接位于 Tests/ 根、无任务设置声明，缺省约定也推导
 * 不出，过滤实参退化为省略 target 的「类型/方法」形态（BUG-20261225-011 修订：方法在 struct
 * SampleTests 内，实参为 SampleTests/tupleInjectionRequiresRevocation，保留包裹类型链，插件按
 * 「省略 target 写法为首段 suite」解析）；不得把依赖里的 .product(name: "Yams") 当成 target 名
 *（BUG-20261215-017 现实现返回 Yams）。
 * 输入：【文件】f_MANIFEST_NO_NAME_LABEL 的 Package.swift、登记文件 Tests/SampleTests.swift
 * 含方法 tupleInjectionRequiresRevocation；【命令】swift 装配为红灯；refine done。
 * 预期：SC-03 解析不出名字时退化为省略 target 的「类型/方法」形态且不返回依赖名（下列各项逐条成立）。
 * 预期 1（基线）：refine done 核验流程成功；预期 2：过滤实参恰为 SampleTests/方法（省略 target、
 * 保留类型链，无目标名前缀），不携带 Yams。
 * 单号：BUG-20261215-017（EXPECT-03）。
 */
test('SC-03 解析不出名字时退化为省略target的类型方法形态不返回依赖名', async function testFilterDegradesToMethodNameOnly(t) {
  // 输入：省略 name: 标签的多行声明；登记文件直接位于 Tests/ 根（缺省约定推导不出目标）
  const testFile = 'Tests/SampleTests.swift';
  const { agent, run, swiftCalls } = await f_refineWorld(t, {
    packageSwift: f_MANIFEST_NO_NAME_LABEL,
    seedFiles: [[testFile, f_swiftSample('SampleTests', [f_METHOD])]],
    refs: [f_ref(testFile, f_METHOD)],
    filter: f_redFilter([f_METHOD]),
  });
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全 Swift 目标名解析规格']);
  // 预期 1（基线）：核验流程成功且 swift test --filter 真实发起
  assert.equal(result.code, 0, `装配基线：refine done 应成功，实际 ${String(result.err || result.out).slice(0, 300)}`);
  const filterArgs = f_filterArgsOf(swiftCalls);
  assert.ok(filterArgs.length >= 1, `登记的 Swift 用例应经 swift test --filter 执行，实际账本 ${JSON.stringify(swiftCalls)}`);
  // 预期 2：解析不出目标名时过滤实参退化为省略 target 的「类型/方法」形态（保留包裹类型链），
  // 不携带依赖 product 名 Yams（BUG-20261225-011 修订：仅方法名旧形态升级为类型/方法）
  assert.ok(filterArgs.some((arg) => arg === `SampleTests/${f_METHOD}`), `解析不出目标时过滤实参应退化为省略 target 的类型/方法形态 SampleTests/${f_METHOD}，实际 ${JSON.stringify(filterArgs)}`);
  assert.ok(!filterArgs.some((arg) => arg.includes('Yams')), `解析不出目标时不得返回依赖 product 名 Yams，实际 ${JSON.stringify(filterArgs)}`);
});

// ---------- 护栏用例（不登记进条目用例）：修复不得破坏单行声明形态 ----------

/**
 * 场景：护栏——单行声明且依赖嵌套 .product(name:) 时（BUG-20261215-015 夹具形态的变体）目标名
 * 维持取声明名，修复不得破坏单行形态（该用例修复前后都应为绿灯，不作为红灯登记）。
 * 输入：【文件】f_MANIFEST_ONELINE_PRODUCT 的 Package.swift、登记文件 Tests/Plugin/Rules/ 下含
 * 方法 tupleInjectionRequiresRevocation；【命令】swift 装配为红灯；refine done。
 * 预期：护栏 单行声明含嵌套 product 时仍取声明名（下列各项逐条成立）。
 * 预期 1（基线）：refine done 成功且 swift test --filter 真实发起；预期 2：过滤实参恰为
 * 「AlphaTests.套件名/方法」带链字面量，不携带 Yams（BUG-20261221-011 修订：样例方法声明在
 * struct 内，实参按包裹类型链构造，「目标.方法」旧形态对 suite 用例零匹配）。
 * 单号：BUG-20261215-017（EXPECT-01 护栏）。
 */
test('护栏 单行声明含嵌套 product 时仍取声明名', async function testOneLineWithProductKeepsDeclaredName(t) {
  // 输入：单行声明 + 嵌套 product 的清单；swift 装配为红灯；refine done 完成分析核验
  const { agent, run, swiftCalls } = await f_refineWorld(t, {
    packageSwift: f_MANIFEST_ONELINE_PRODUCT,
    seedFiles: [[f_RULES_FILE, f_swiftSample('ATBLintestNoLitenviCleanupInTestTests', [f_METHOD])]],
    refs: [f_ref(f_RULES_FILE, f_METHOD)],
    filter: f_redFilter([f_METHOD]),
  });
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全 Swift 目标名解析规格']);
  // 预期 1（基线）：核验流程成功且 swift test --filter 真实发起
  assert.equal(result.code, 0, `装配基线：refine done 应成功，实际 ${String(result.err || result.out).slice(0, 300)}`);
  const filterArgs = f_filterArgsOf(swiftCalls);
  assert.ok(filterArgs.length >= 1, `登记的 Swift 用例应经 swift test --filter 执行，实际账本 ${JSON.stringify(swiftCalls)}`);
  // 预期 2：单行形态维持声明名，实参按包裹类型链带套件名（BUG-20261221-011 修订），不携带依赖 product 名
  assert.ok(filterArgs.some((arg) => arg === `AlphaTests.ATBLintestNoLitenviCleanupInTestTests/${f_METHOD}`), `单行声明过滤实参应恰为 AlphaTests.ATBLintestNoLitenviCleanupInTestTests/${f_METHOD}，实际 ${JSON.stringify(filterArgs)}`);
  assert.ok(!filterArgs.some((arg) => arg.startsWith('Yams.')), `单行声明过滤实参不得携带依赖 product 名 Yams.方法，实际 ${JSON.stringify(filterArgs)}`);
});
