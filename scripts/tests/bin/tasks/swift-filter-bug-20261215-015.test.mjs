// BUG-20261215-015 Swift 关联用例的 swift test --filter 在真实 SwiftPM 包上零匹配：本单 4 个关联用例。
// （BUG-20261221-011 修订：登记方法在 struct 内时真实测试 ID 是「目标.suite/方法()」，过滤实参自
// BUG-20261221-011 起按「目标.suite/方法」带链构造，本文件断言与形态说明同步修订；目标名推导与
// 字面量化口径不变。）
// 缺陷形态（当前实现）：测试目标名取 Tests/ 后第一段子目录（Tests/Plugin/Rules/ → Plugin），Package.swift
// 声明的测试 target 与任务设置 testing.swiftTargets 都没有被读取；过滤表达式按正则构造
//（^(?:Plugin/方法)$），而真实工具链按字面量匹配真实测试 ID，必然零匹配。
// 覆盖面：refine done 分析核验路径下目标名取自 Package.swift 声明且过滤实参为字面量（SC-01）；
// Package.swift 推导不出目标时任务设置 swiftTargets 声明作为目标名来源（SC-02）；登记方法全部出现在
// 过滤实参、不同目标同名方法不混淆、形态为字面量（SC-03）；合回路径（report 合回前验证与 loop
// mergeback 合回后复验）同一目标的多个登记方法全部入参、目标名取自声明且过滤实参为字面量（SC-04）。
// 业务真实执行：模拟 Agent 经宿主终端工具完整执行 atb.mjs（refine next/done、loop next/claim/report/
// receipt/mergeback）；看板数据与项目文件落 lite 内存卷，Git 用真 Git（lite-cmd-git）；swift 在外部命令
// 边界承接——按场景装配输出与退出码，命令账本（argv、cwd）作过滤表达式观测面。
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
const f_ID = 'REQ-20261215-002';
const f_TARGET = 'ATBSwiftLintTests';
const f_METHOD = 'tupleInjectionRequiresRevocation';
const f_RULES_FILE = 'Tests/Plugin/Rules/ATBLintestNoLitenviCleanupInTestTests.swift';

// atb-swift-lint 的真实 Package.swift 形态：单一测试 target、path 为 Tests，测试文件在子目录分区存放。
const f_MANIFEST_LINT = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "ATBSwiftLint",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")',
  '    ],',
  '    targets: [',
  `        .testTarget(name: "${f_TARGET}", dependencies: [], path: "Tests")`,
  '    ]',
  ')',
].join('\n');

// 无测试 target 的 SwiftPM 包清单（litenvi-swift 依赖保持 litenvi 生效判定，SC-02 用声明补位）。
const f_MANIFEST_NO_TESTS = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")',
  '    ],',
  '    targets: []',
  ')',
].join('\n');

// 两个缺省布局测试 target 的包清单（SC-03 同名方法分属两个目标）。
const f_MANIFEST_TWO_TARGETS = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")',
  '    ],',
  '    targets: [',
  '        .testTarget(name: "AlphaTests", dependencies: []),',
  '        .testTarget(name: "BetaTests", dependencies: [])',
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
    '    /// 场景：BUG-20261215-015 样例 Swift 用例，供引用定位。',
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

// ---------- AI 分析世界（SC-01 ～ SC-03）：refine next → 写文档 → refine done ----------

// 私有：装配独立 Swift 项目并领取分析运行。packageSwift 为 Package.swift 内容；testing 写入任务设置
// testing 分区（缺省不写）；seedFiles 为提交进 Git 的文件清单（[相对路径, 内容]）；refs 是写入条目
// 用例文档的 code-ref-swift 引用块；filter 为 swift --filter 的装配响应（分析核验要求红灯输入）。
async function f_refineWorld(t, { packageSwift, testing = null, seedFiles, refs, filter }) {
  // 项目与潜在条目工作区是同级目录：依赖链接放在共同物理父目录上，真实依赖解析同时服务内存项目
  // 与其条目工作区。链接必须在 t_mock 前经 lite-fs 的真实直通创建。
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-swift-filter-')));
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
  // 排除清单附存放根依赖链接（i_dependencyExcludeRoots，BUG-20261222-017）：工作区布局下依赖
  // 在存放根 node_modules 链接里，清单不含该链接会被内存卷遮住，依赖检查误报缺失。
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs'))), ...i_dependencyExcludeRoots()] });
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
  if (testing) settings.testing = testing;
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

// ---------- 开发 loop 世界（SC-04）：loop next → claim → report/receipt → loop mergeback ----------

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
  // 排除清单附存放根依赖链接（i_dependencyExcludeRoots，BUG-20261222-017）：工作区布局下依赖
  // 在存放根 node_modules 链接里，清单不含该链接会被内存卷遮住，依赖检查误报缺失。
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs'))), ...i_dependencyExcludeRoots()] });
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

// ---------- SC-01 ～ SC-03：refine done 分析核验路径 ----------

/**
 * 场景：SC-01 分析核验路径下，测试目标名取自 Package.swift 声明的测试 target 且过滤实参为字面量
 *（atb-swift-lint 真实形态：单一测试 target、path 为 Tests、登记文件在 Tests/Plugin/Rules/ 子目录）。
 * 输入：【文件】f_MANIFEST_LINT 的 Package.swift、登记文件含方法 tupleInjectionRequiresRevocation；
 * 【命令】swift 装配为红灯；refine next 写文档后 refine done。
 * 预期：SC-01 分析核验按 Package.swift 目标生成字面量过滤（下列各项逐条成立）。
 * 预期 1（基线）：refine done 核验流程成功且 Swift 用例真实经 swift test --filter 执行；
 * 预期 2：过滤实参携带 Package.swift 声明的 ATBSwiftLintTests 与方法名（点号连接），不携带从
 * 子目录推导的 Plugin；预期 3：每条过滤实参都是字面量形态（无 ^ $ 锚点、无正则元字符与路径分隔符）。
 * 单号：BUG-20261215-015（EXPECT-01 / EXPECT-03）。
 */
test('SC-01 分析核验按 Package.swift 目标生成字面量过滤', async function testRefineFilterUsesManifestTarget(t) {
  // 输入：atb-swift-lint 形态的包与登记文件；swift 装配为红灯；refine done 完成分析核验
  const { agent, run, swiftCalls } = await f_refineWorld(t, {
    packageSwift: f_MANIFEST_LINT,
    seedFiles: [[f_RULES_FILE, f_swiftSample('ATBLintestNoLitenviCleanupInTestTests', [f_METHOD])]],
    refs: [f_ref(f_RULES_FILE, f_METHOD)],
    filter: f_redFilter([f_METHOD]),
  });
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全 Swift 过滤装配规格']);
  // 预期 1（基线）：核验流程成功且 swift test --filter 真实发起
  assert.equal(result.code, 0, `装配基线：refine done 应成功，实际 ${String(result.err || result.out).slice(0, 300)}`);
  const filterArgs = f_filterArgsOf(swiftCalls);
  assert.ok(filterArgs.length >= 1, `登记的 Swift 用例应经 swift test --filter 执行，实际账本 ${JSON.stringify(swiftCalls)}`);
  // 预期 2：目标名取自 Package.swift 声明的 ATBSwiftLintTests（点号连接），不取子目录名 Plugin。
  // BUG-20261221-011 起登记方法在 struct 内，实参带 suite 链（目标.suite/方法）。
  assert.ok(filterArgs.some((arg) => arg.includes(`${f_TARGET}.ATBLintestNoLitenviCleanupInTestTests/${f_METHOD}`)), `过滤实参应包含 ${f_TARGET}.ATBLintestNoLitenviCleanupInTestTests/${f_METHOD}，实际 ${JSON.stringify(filterArgs)}`);
  assert.ok(!filterArgs.some((arg) => arg.includes('Plugin')), `过滤实参不应携带从子目录推导的目标名 Plugin，实际 ${JSON.stringify(filterArgs)}`);
  // 预期 3：过滤实参为字面量形态（真实测试 ID 的子串），无锚点与正则元字符（带 suite 链时含斜杠）
  for (const arg of filterArgs) {
    assert.match(arg, /^[A-Za-z0-9_.()/]+$/, `过滤实参应为字面量（目标.suite/方法 或 方法），不得含锚点与正则元字符：${arg}`);
  }
});

/**
 * 场景：SC-02 Package.swift 推导不出登记文件所属测试 target 时，任务设置 testing.swiftTargets 声明
 * 作为目标名来源（该字段此前完全未被读取）。
 * 输入：【文件】无测试 target 的 Package.swift（保留 litenvi-swift 依赖）、登记文件在 Tests/Plugin/Rules/
 * 下；【设置】testing.swiftTargets 声明 ATBSwiftLintTests；【命令】swift 装配为红灯；refine done。
 * 预期：SC-02 swiftTargets 声明作为目标名来源（下列各项逐条成立）。
 * 预期 1（基线）：refine done 成功且 swift test --filter 真实发起；预期 2：过滤实参携带声明目标
 * ATBSwiftLintTests 与方法名（点号连接），不携带从子目录推导的 Plugin；预期 3：过滤实参为字面量形态。
 * 单号：BUG-20261215-015（EXPECT-02）。
 */
test('SC-02 swiftTargets 声明作为目标名来源', async function testRefineFilterUsesDeclaredSwiftTargets(t) {
  // 输入：Package.swift 无测试 target、任务设置声明 swiftTargets；登记文件与引用同 SC-01
  const { agent, run, swiftCalls } = await f_refineWorld(t, {
    packageSwift: f_MANIFEST_NO_TESTS,
    testing: { testDirs: [], swiftTargets: [f_TARGET] },
    seedFiles: [[f_RULES_FILE, f_swiftSample('ATBLintestNoLitenviCleanupInTestTests', [f_METHOD])]],
    refs: [f_ref(f_RULES_FILE, f_METHOD)],
    filter: f_redFilter([f_METHOD]),
  });
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全 Swift 过滤装配规格']);
  // 预期 1（基线）：核验流程成功且 swift test --filter 真实发起
  assert.equal(result.code, 0, `装配基线：refine done 应成功，实际 ${String(result.err || result.out).slice(0, 300)}`);
  const filterArgs = f_filterArgsOf(swiftCalls);
  assert.ok(filterArgs.length >= 1, `登记的 Swift 用例应经 swift test --filter 执行，实际账本 ${JSON.stringify(swiftCalls)}`);
  // 预期 2：目标名取任务设置声明的 ATBSwiftLintTests，不取从子目录推导的 Plugin。
  // BUG-20261221-011 起登记方法在 struct 内，实参带 suite 链（目标.suite/方法）。
  assert.ok(filterArgs.some((arg) => arg.includes(`${f_TARGET}.ATBLintestNoLitenviCleanupInTestTests/${f_METHOD}`)), `过滤实参应包含声明的 ${f_TARGET}.ATBLintestNoLitenviCleanupInTestTests/${f_METHOD}，实际 ${JSON.stringify(filterArgs)}`);
  assert.ok(!filterArgs.some((arg) => arg.includes('Plugin')), `过滤实参不应携带从子目录推导的目标名 Plugin，实际 ${JSON.stringify(filterArgs)}`);
  // 预期 3：过滤实参为字面量形态（带 suite 链时含斜杠）
  for (const arg of filterArgs) {
    assert.match(arg, /^[A-Za-z0-9_.()/]+$/, `过滤实参应为字面量（目标.suite/方法 或 方法），不得含锚点与正则元字符：${arg}`);
  }
});

/**
 * 场景：SC-03 登记方法全部出现在过滤实参中、不同测试目标的同名方法不混淆（Alpha 目标登记
 * testExample 与 testAnotherExample，Beta 目标登记同名 testExample）。
 * 输入：【文件】两个缺省布局测试 target 的 Package.swift 与两份登记文件；【命令】swift 装配为红灯；
 * refine done。
 * 预期：SC-03 登记方法全部入参且同名方法不混淆（下列各项逐条成立）。
 * 预期 1（基线）：refine done 成功且两个目标的 swift test --filter 均真实发起；预期 2：过滤实参中能
 * 分别找到携带 AlphaTests.testExample、AlphaTests.testAnotherExample、BetaTests.testExample 的条目；
 * 预期 3：没有一条实参同时携带两个目标的同名方法（不合并混淆）；预期 4：过滤实参为字面量形态。
 * 单号：BUG-20261215-015（EXPECT-03 / EXPECT-04）。
 */
test('SC-03 登记方法全部入参且同名方法不混淆', async function testRefineFilterCoversAllMethods(t) {
  // 输入：Alpha 目标登记两个方法、Beta 目标登记同名方法；swift 装配为红灯
  const alphaFile = 'Tests/AlphaTests/AlphaTests.swift';
  const betaFile = 'Tests/BetaTests/BetaTests.swift';
  const { agent, run, swiftCalls } = await f_refineWorld(t, {
    packageSwift: f_MANIFEST_TWO_TARGETS,
    seedFiles: [
      [alphaFile, f_swiftSample('AlphaTests', ['testExample', 'testAnotherExample'])],
      [betaFile, f_swiftSample('BetaTests', ['testExample'])],
    ],
    refs: [f_ref(alphaFile, 'testExample'), f_ref(alphaFile, 'testAnotherExample'), f_ref(betaFile, 'testExample')],
    filter: f_redFilter(['testExample', 'testAnotherExample']),
  });
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全 Swift 过滤装配规格']);
  // 预期 1（基线）：核验流程成功且两个目标的过滤调用均真实发起
  assert.equal(result.code, 0, `装配基线：refine done 应成功，实际 ${String(result.err || result.out).slice(0, 300)}`);
  const filterArgs = f_filterArgsOf(swiftCalls);
  assert.ok(filterArgs.length >= 3, `三个登记方法都应出现在过滤实参中，实际 ${JSON.stringify(swiftCalls)}`);
  // 预期 2：每个登记方法都有携带「目标.suite/方法」的过滤实参（点号接目标、斜杠接 suite 链与方法，
  // BUG-20261221-011 起带链；样例方法都在 struct 内）
  assert.ok(filterArgs.some((arg) => arg.includes('AlphaTests.AlphaTests/testExample')), `过滤实参应包含 AlphaTests.AlphaTests/testExample，实际 ${JSON.stringify(filterArgs)}`);
  assert.ok(filterArgs.some((arg) => arg.includes('AlphaTests.AlphaTests/testAnotherExample')), `过滤实参应包含 AlphaTests.AlphaTests/testAnotherExample，实际 ${JSON.stringify(filterArgs)}`);
  assert.ok(filterArgs.some((arg) => arg.includes('BetaTests.BetaTests/testExample')), `过滤实参应包含 BetaTests.BetaTests/testExample，实际 ${JSON.stringify(filterArgs)}`);
  // 预期 3：没有一条实参同时携带两个目标的同名方法（字面量匹配下合并必然漏跑）
  assert.ok(!filterArgs.some((arg) => arg.includes('AlphaTests.AlphaTests/testExample') && arg.includes('BetaTests.BetaTests/testExample')), `两个目标的同名方法不得合并进一条过滤实参，实际 ${JSON.stringify(filterArgs)}`);
  // 预期 4：过滤实参为字面量形态（带 suite 链时含斜杠）
  for (const arg of filterArgs) {
    assert.match(arg, /^[A-Za-z0-9_.()/]+$/, `过滤实参应为字面量（目标.suite/方法 或 方法），不得含锚点与正则元字符：${arg}`);
  }
});

// ---------- SC-04：合回路径（report 合回前验证 + loop mergeback 合回后复验） ----------

/**
 * 场景：SC-04 合回路径下（i_closeoutCases → 合回前验证与合回后复验），同一测试目标的多个登记方法
 * 全部出现在过滤实参中、目标名取自 Package.swift 声明的测试 target、过滤实参为字面量。
 * 输入：【文件】f_MANIFEST_LINT 的 Package.swift，同一 target 下两个登记文件（Tests/Plugin/Rules/ 与
 * Tests/Config/）各含一个登记方法；【命令】swift 装配为通过（✔ + 退出码 0）；loop next → claim →
 * report → receipt → loop mergeback。
 * 预期：SC-04 合回路径登记方法全部入参且字面量过滤（下列各项逐条成立）。
 * 预期 1（基线）：合回前验证与合回后复验通过、条目正常合回；预期 2：两个登记方法都出现在过滤实参
 * 中（各携带 ATBSwiftLintTests 与方法名的点号连接），不携带 Plugin；预期 3：没有一条实参同时携带
 * 两个方法（字面量匹配下合并必然漏跑）；预期 4：过滤实参为字面量形态。
 * 单号：BUG-20261215-015（EXPECT-04，关联 EXPECT-01 / EXPECT-03）。
 */
test('SC-04 合回路径登记方法全部入参且字面量过滤', async function testMergebackFilterCoversAllMethods(t) {
  // 输入：atb-swift-lint 形态的包，同一 target 下两个登记文件各登记一个方法；swift 装配为通过
  const configFile = 'Tests/Config/ATBLintestTests.swift';
  const { agent, swiftCalls } = f_loopWorld(t, {
    packageSwift: f_MANIFEST_LINT,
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
  // 预期 2：两个登记方法都出现在过滤实参中（目标名取自 Package.swift 声明的 ATBSwiftLintTests；
  // BUG-20261221-011 起登记方法在 struct 内，实参带 suite 链）
  assert.ok(filterArgs.length >= 2, `两个登记方法都应出现在过滤实参中（合回前后两阶段），实际账本 ${JSON.stringify(swiftCalls)}`);
  assert.ok(filterArgs.some((arg) => arg.includes(`${f_TARGET}.ATBLintestNoLitenviCleanupInTestTests/${f_METHOD}`)), `过滤实参应包含 ${f_TARGET}.ATBLintestNoLitenviCleanupInTestTests/${f_METHOD}，实际 ${JSON.stringify(filterArgs)}`);
  assert.ok(filterArgs.some((arg) => arg.includes(`${f_TARGET}.ATBLintestTests/testConfigLoads`)), `过滤实参应包含 ${f_TARGET}.ATBLintestTests/testConfigLoads，实际 ${JSON.stringify(filterArgs)}`);
  assert.ok(!filterArgs.some((arg) => arg.includes('Plugin')), `过滤实参不应携带从子目录推导的目标名 Plugin，实际 ${JSON.stringify(filterArgs)}`);
  // 预期 3：没有一条实参同时携带两个方法（字面量匹配下合并必然漏跑）
  assert.ok(!filterArgs.some((arg) => arg.includes(`${f_TARGET}.ATBLintestNoLitenviCleanupInTestTests/${f_METHOD}`) && arg.includes(`${f_TARGET}.ATBLintestTests/testConfigLoads`)), `同一目标的多个登记方法不得合并进一条过滤实参，实际 ${JSON.stringify(filterArgs)}`);
  // 预期 4：过滤实参为字面量形态（带 suite 链时含斜杠）
  for (const arg of filterArgs) {
    assert.match(arg, /^[A-Za-z0-9_.()/]+$/, `过滤实参应为字面量（目标.suite/方法 或 方法），不得含锚点与正则元字符：${arg}`);
  }
});
