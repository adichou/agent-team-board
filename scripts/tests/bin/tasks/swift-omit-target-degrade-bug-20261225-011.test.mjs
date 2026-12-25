// BUG-20261225-011 Swift 用例登记路径推导测试 target 时按 SwiftPM 目录约定取名，Xcode 工程的
// iOS 测试被推成不存在的 target：本单 3 个红灯用例 + 1 个护栏用例。
// 方案（2026-12-25 人工决策收窄）：看板不编造 target、不解析 Xcode 工程文件——推导不出测试
// target 时筛选标识退化为省略 target 的「类型/方法」形态（类型链仍在，i_swiftFilterArg target
// 为空分支），绝不拿登记路径的目录段（如 Tests/iOS 的 iOS）拼出 target；根下有 Xcode 工程文件
// 时缺省档不产出目录名（守卫）；零匹配诊断如实说明看板未推导出 target、已按省略 target 传给
// atb-lintest。
// 覆盖面：合回路径退化形态（SC-01）；分析核验路径退化形态（SC-02）；零匹配诊断如实说明
//（SC-03）；护栏：纯 SwiftPM 工程（根无 .xcodeproj）缺省口径不变（不登记，修复不得破坏既有
// 行为）。
// 业务真实执行：模拟 Agent 经宿主终端工具完整执行 atb.mjs（refine next/done、loop next/claim/
// report/receipt/mergeback）；看板数据与项目文件落 lite 内存卷，Git 用真 Git（lite-cmd-git）；
// swift 在外部命令边界承接——按场景装配输出与退出码，命令账本（argv、cwd）作过滤实参观测面。
// Package.swift 用真实 cam-media-man 的声明形态（仅 ConfigTests path Tests/Config）。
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
// 世界内种子条目（被验证 Swift 项目里登记的需求），与本单条目无关；用例注释单号为本单编号。
const f_SEED_ID = 'REQ-20261215-002';
const f_METHOD = 'transferExports';
const f_CONFIG_METHOD = 'configLoads';
const f_IOS_FILE = 'Tests/iOS/TransferTests.swift';
const f_CONFIG_FILE = 'Tests/Config/PackageConfigTests.swift';
const f_XCODE_PROJ_FILE = 'DemoApp.xcodeproj/project.pbxproj';
// 期望的退化形态：省略 target、保留套件类型链（方案定稿形态；现实现为仅方法名 → 红灯落点）。
const f_OMITTED_ARG = `TransferTests/${f_METHOD}`;

// 混合工程清单（真实 cam-media-man 形态）：SwiftPM 只声明 ConfigTests path Tests/Config；
// Tests/iOS 不在声明内（由 Xcode 测试计划声明 target）。声明 litenvi-swift 依赖使 litenvi
// 判定为生效（v2），refine done 的红灯核验合同照常执行（判定来源 litenvi-policy 清单推导）。
const f_MANIFEST_MIXED = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoMixed",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")',
  '    ],',
  '    targets: [',
  '        .testTarget(name: "ConfigTests", path: "Tests/Config", dependencies: [])',
  '    ]',
  ')',
].join('\n');

// 纯 SwiftPM 清单（护栏用例）：无 Xcode 工程，Tests/<首段> 缺省约定成立；同样声明 litenvi-swift
// 依赖使分析核验合同生效。
const f_MANIFEST_PLAIN = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoPlain",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")',
  '    ],',
  '    targets: [',
  '        .testTarget(name: "AlphaTests", dependencies: [])',
  '    ]',
  ')',
].join('\n');

// 样例 Swift 测试文件：方法带 @Test 属性、声明在 struct 内（供包裹类型链推导），内容不真实执行
//（swift 命令经边界承接），仅作为登记解析的定位目标。
const f_swiftSample = (type, methods) => [
  'import Testing',
  '',
  `struct ${type} {`,
  ...methods.flatMap((method) => [
    '    /// 场景：BUG-20261225-011 样例 Swift 用例，供引用定位。',
    '    /// 输入：必然失败的断言（样例内容不真实执行，swift 命令经边界承接）。',
    '    /// 预期：核验按 swift 筛选命令装配执行并确认记录。',
    '    /// 单号：BUG-20261225-011。',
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

// 分析核验要求的红灯响应：✘ 执行记录 + 退出码 1（有效红灯输入）。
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

// 零匹配响应：退出码 0 但没有任何用例执行记录（✔/✘ 行只有轮次汇总，不算记录）——合回验证
// 按零匹配判失败，用于 SC-03 的失败诊断断言。
const f_zeroMatchFilter = {
  status: 0,
  stdout: 'Building for production...\n✔ Test run with 0 tests passed\n',
  stderr: '',
};

// 假世界条目文档：README 规格与用例文档共用同一规格文字，登记 refs 中的 Swift 引用块。
function f_itemDocs(refs) {
  const specText = '登记的 Swift 用例引用按 Swift 语言解析并真实执行。';
  return {
    readme: [
      `# ${f_SEED_ID} ATB 支持 Swift 技术栈优化`, '', '## 背景', 'Swift 条目登记 Swift 用例引用。', '',
      '## 痛点', '现有核验只识别 code-ref-js。', '', '## 规格', '', `- **SPEC-01 ${specText}**`, '',
    ].join('\n'),
    cases: [
      '# 测试用例 — ' + f_SEED_ID, '', '## 具体用例', '', `### SPEC-01 ${specText}`, '',
      '##### SC-01 登记的 Swift 用例按 swift 筛选命令执行', '', refs.join('\n'), '',
    ].join('\n'),
  };
}

// 观测面：从 swift 命令账本提取全部 --filter 实参；只做观测提取，断言留在用例内。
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

// ---------- 分析世界（SC-02）：refine next → 写文档 → refine done ----------

// 私有：装配独立 Xcode 混合工程（或纯 SwiftPM）项目并领取分析运行。packageSwift 为 Package.swift
// 内容；seedFiles 为提交进 Git 的文件清单（[相对路径, 内容]）；settings 为 runtime/tasks/settings.json
// 内容对象；refs 是写入条目用例文档的 code-ref-swift 引用块；filter 为 swift --filter 的装配响应。
async function f_refineWorld(t, { packageSwift, seedFiles, settings, refs, filter }) {
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-xcode-target-')));
  const f_ROOT = path.join(f_TEMP, 'project');
  fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP, 'node_modules'), 'dir');
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  const f_DOC = `${f_BOARD}/data/requirements/${f_SEED_ID}`;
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
  fs.writeFileSync(`${f_DOC}/README.md`, `# ${f_SEED_ID} ATB 支持 Swift 技术栈优化\n\n## 描述\n\n待完善。\n`);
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
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify(settings));
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_SEED_ID}.json`, JSON.stringify({ id: f_SEED_ID, status: 'accepted', title: 'ATB 支持 Swift 技术栈优化', createdAt: '2026-12-15T00:00:00Z', history: [] }));
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  // Xcode 工程文件按 seed 实际内容加入 pathspec：git add 对不存在的 pathspec 报错且不添加任何文件。
  const xcodeSeeded = seedFiles.some(([rel]) => rel.startsWith('DemoApp.xcodeproj'));
  git.i_run(['add', '--', '.gitignore', 'hooks', 'scripts', 'Package.swift', 'Tests', 'agent-team-board/data', ...(xcodeSeeded ? ['DemoApp.xcodeproj'] : [])]);
  git.i_run(['commit', '-m', 'chore: 测试基线 REQ-20261215-002']);
  const agent = i_createMockAgent({ projectRoot: f_ROOT });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1', '--json']);
  const run = JSON.parse(next.out.trim());
  const docs = f_itemDocs(refs);
  fs.writeFileSync(`${run.itemDir}/README.md`, docs.readme);
  fs.writeFileSync(`${run.itemDir}/test-cases.md`, docs.cases);
  return { agent, run, swiftCalls };
}

// ---------- 开发 loop 世界（SC-01 / SC-03）：loop next → claim → report/receipt → loop mergeback ----------

// 私有：装配独立 Xcode 混合工程项目并返回 Agent、命令账本。seedFiles / settings 同分析世界；
// filter 为 swift --filter 的装配响应（通过或零匹配），filterMethods 为通过响应中出现的方法名。
function f_loopWorld(t, { seedFiles, settings, filter, filterMethods = [f_METHOD, f_CONFIG_METHOD] }) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-xcode-merge-')));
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
    filter,
    fulltest: { status: 0, stdout: '✔ Test run with 1 test passed\n', stderr: '' },
    lintest: { status: 0, stdout: 'ok\n', stderr: '' },
  });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/Package.swift`, f_MANIFEST_MIXED);
  for (const [rel, content] of seedFiles) {
    fs.mkdirSync(path.join(f_ROOT, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(f_ROOT, rel), content);
  }
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify(settings));
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_SEED_ID}.json`, JSON.stringify({ id: f_SEED_ID, type: 'requirement', status: 'planned', title: 'ATB 支持 Swift 技术栈优化', createdAt: '2026-12-15T00:00:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${f_SEED_ID}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_SEED_ID} ATB 支持 Swift 技术栈优化\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${f_SEED_ID}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\n.build/\n');
  git.i_run(['add', '--', '.gitignore', 'hooks', 'scripts', 'Package.swift', 'Tests', 'DemoApp.xcodeproj', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 REQ-20261215-002']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), swiftCalls };
}

// 私有：模拟开发子代理领取并上报。docs 为领取后写入工作区条目目录的文件清单（[相对路径, 内容]）。
async function f_reportCycle(agent, owner, docs = []) {
  const claimed = await agent.run(['loop', 'next', '--by', owner, '--json']);
  if (claimed.code !== 0) return { claim: null, report: null };
  const claim = JSON.parse(claimed.out.trim());
  if (!claim.itemId) return { claim: null, report: null };
  const claimedNow = await agent.run(['claim', claim.itemId, '--by', owner, '--run', claim.runId]);
  if (claimedNow.code !== 0) return { claim: null, report: null };
  const worktree = (await agent.json(['show', claim.itemId])).worktree;
  const itemDir = path.join(worktree.path, 'agent-team-board', 'data', 'requirements', claim.itemId);
  for (const [rel, content] of docs) {
    fs.mkdirSync(path.dirname(path.join(itemDir, rel)), { recursive: true });
    fs.writeFileSync(path.join(itemDir, rel), content);
  }
  const report = await agent.run(['report', claim.itemId, '--framework', 'swift test', '--summary', '样例上报', '--by', owner, '--run', claim.runId]);
  // 合回前验证在 receipt 后的自动收口执行：验证失败时 receipt 报错退出，错误文本带验证诊断。
  const receipt = await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  return { claim, report, receipt };
}

// ---------- 红灯用例：SC-01 ～ SC-03 ----------

/**
 * 场景：SC-01 合回路径下（report 合回前验证 + loop mergeback 合回后复验），Xcode 混合工程
 *（Package.swift 仅声明 ConfigTests path Tests/Config，根下有 .xcodeproj，Tests/iOS 由测试
 * 计划声明 target）且任务设置无任何 target 声明：Tests/iOS 登记方法的筛选实参应退化为省略
 * target 的「类型/方法」形态（TransferTests/transferExports，类型链仍在），绝不拿目录段 iOS
 * 当 target（BUG-20261225-011 现实现产出 iOS.TransferTests/方法，恒零匹配；退化形态定稿前的
 * 现场实现只发方法名，两条都不是「类型/方法」形态 → 红灯落点）。
 * 输入：【文件】f_MANIFEST_MIXED 清单、f_XCODE_PROJ_FILE、f_IOS_FILE 与 f_CONFIG_FILE 两个登记
 * 文件；【设置】仅 version 分区（无任何 target 声明）；【命令】swift 装配为通过（✔ + 退出码 0）；
 * loop next → claim → report → receipt → mergeback。
 * 预期：SC-01 推导不出时筛选实参为省略 target 的「类型/方法」形态（下列各项逐条成立）。
 * 预期 1（基线）：装配响应使合回前验证与合回后复验通过、条目正常合回（实参形态不影响看板侧
 * 按登记方法名核对执行记录）；
 * 预期 2：Tests/iOS 登记方法实参恰为「TransferTests/transferExports」（省略 target、保留套件
 * 类型链），且任何实参不带目录名 target 头 iOS.；
 * 预期 3：Tests/Config 登记方法实参恰为「ConfigTests.PackageConfigTests/configLoads」——
 * Package.swift 声明档优先，推导行为不受退化形态影响。
 * 单号：BUG-20261225-011（EXPECT-01）。
 */
test('SC-01 推导不出时合回筛选实参退化为省略target的类型方法形态', async function testMergebackOmittedTargetKeepsTypeChain(t) {
  // 输入：混合工程无任何 target 声明；swift 装配为通过
  const { agent, swiftCalls } = f_loopWorld(t, {
    seedFiles: [
      [f_IOS_FILE, f_swiftSample('TransferTests', [f_METHOD])],
      [f_CONFIG_FILE, f_swiftSample('PackageConfigTests', [f_CONFIG_METHOD])],
      [f_XCODE_PROJ_FILE, '// 演示工程文件：存在性判定用\n'],
    ],
    settings: { version: 1 },
    filter: f_passFilter([f_METHOD, f_CONFIG_METHOD]),
  });
  const docs = f_itemDocs([f_ref(f_IOS_FILE, f_METHOD), f_ref(f_CONFIG_FILE, f_CONFIG_METHOD)]);
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await agent.json(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1（基线）：装配响应使合回前后验证通过、条目正常合回
  assert.equal(merge.failed, 0, `装配基线：合回应成功，实际失败原因 ${JSON.stringify(merge.results)}`);
  assert.equal(merge.merged, 1, `条目应合回 1 条，实际 ${JSON.stringify(merge.results)}`);
  const filterArgs = f_filterArgsOf(swiftCalls);
  // 预期 2：Tests/iOS 登记方法实参为省略 target 的「类型/方法」形态（修复前是目录名 iOS. 头、
  // 退化形态定稿前是裸方法名 → 断言红灯）
  assert.ok(filterArgs.some((arg) => arg === f_OMITTED_ARG), `Tests/iOS 登记方法的筛选实参应为省略 target 的类型/方法形态 ${f_OMITTED_ARG}，实际 ${JSON.stringify(filterArgs)}`);
  assert.ok(!filterArgs.some((arg) => arg.startsWith('iOS.')), `筛选实参不得携带目录名 target 头 iOS.，实际 ${JSON.stringify(filterArgs)}`);
  // 预期 3：Package.swift 声明的 Tests/Config 仍按声明推导，不受退化形态影响
  assert.ok(filterArgs.some((arg) => arg === `ConfigTests.PackageConfigTests/${f_CONFIG_METHOD}`), `Tests/Config 登记方法应仍按 Package.swift 声明推导为 ConfigTests.PackageConfigTests/${f_CONFIG_METHOD}，实际 ${JSON.stringify(filterArgs)}`);
});

/**
 * 场景：SC-02 分析核验路径下（refine done 红灯核验），同一 Xcode 混合工程、任务设置无任何
 * target 声明，Tests/iOS 登记方法不被任何声明覆盖：分析核验发起的 swift 筛选实参应同样退化为
 * 省略 target 的「类型/方法」形态（所有 target 推导通路一致，BUG-20261225-011 现实现产出
 * iOS.TransferTests/方法 → 红灯落点）。
 * 输入：【文件】f_MANIFEST_MIXED 清单、f_XCODE_PROJ_FILE、f_IOS_FILE 登记文件；【设置】仅
 * version 与 refine 分区（无任何 target 声明）；【命令】swift 装配为红灯；refine next 写文档后
 * refine done。
 * 预期：SC-02 分析核验通路退化形态一致（下列各项逐条成立）。
 * 预期 1（基线）：refine done 核验流程成功且 swift 筛选命令真实发起；
 * 预期 2：筛选实参恰为「TransferTests/transferExports」（省略 target、保留套件类型链），且任何
 * 实参不带目录名 target 头 iOS.。
 * 单号：BUG-20261225-011（EXPECT-01）。
 */
test('SC-02 分析核验筛选实参同样退化为省略target形态', async function testRefineOmittedTargetKeepsTypeChain(t) {
  // 输入：混合工程无任何 target 声明；登记文件 Tests/iOS/TransferTests.swift；swift 装配为红灯
  const { agent, run, swiftCalls } = await f_refineWorld(t, {
    packageSwift: f_MANIFEST_MIXED,
    seedFiles: [
      [f_IOS_FILE, f_swiftSample('TransferTests', [f_METHOD])],
      [f_XCODE_PROJ_FILE, '// 演示工程文件：存在性判定用\n'],
    ],
    settings: { version: 1, refine: { autoPlanAfterDone: true } },
    refs: [f_ref(f_IOS_FILE, f_METHOD)],
    filter: f_redFilter([f_METHOD]),
  });
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全 Swift 目标名推导规格']);
  // 预期 1（基线）：核验流程成功且 swift 筛选命令真实发起
  assert.equal(result.code, 0, `装配基线：refine done 应成功，实际 ${String(result.err || result.out).slice(0, 300)}`);
  const filterArgs = f_filterArgsOf(swiftCalls);
  assert.ok(filterArgs.length >= 1, `登记的 Swift 用例应经 swift 筛选命令执行，实际账本 ${JSON.stringify(swiftCalls)}`);
  // 预期 2：推导不出目标时实参为省略 target 的「类型/方法」形态，不携带目录名 iOS（修复前是
  // iOS.TransferTests/方法 → 断言红灯）
  assert.ok(filterArgs.some((arg) => arg === f_OMITTED_ARG), `推导不出目标时筛选实参应为省略 target 的类型/方法形态 ${f_OMITTED_ARG}，实际 ${JSON.stringify(filterArgs)}`);
  assert.ok(!filterArgs.some((arg) => arg.startsWith('iOS.')), `推导不出目标时不得产出目录名 target 头 iOS.，实际 ${JSON.stringify(filterArgs)}`);
});

/**
 * 场景：SC-03 合回路径下（report 合回前验证），同一 Xcode 混合工程、任务设置无任何 target 声明、
 * swift 装配为零匹配输出（退出码 0 但无用例执行记录）：合回前验证按零匹配判失败，失败诊断在
 * 既有零匹配结论之外如实说明「看板未推导出 target，已按省略 target 传给 atb-lintest」并点名
 * Xcode 混合工程；诊断不得再出现「任务设置映射」类指引（方案收窄后映射口径已撤，现实现诊断
 * 带映射指引 → 红灯落点）。
 * 输入：【文件】f_MANIFEST_MIXED 清单、f_XCODE_PROJ_FILE、f_IOS_FILE 登记文件；【设置】仅
 * version 分区；【命令】swift 装配为零匹配响应；loop next → claim → report（合回前验证失败）。
 * 预期：SC-03 零匹配失败诊断如实说明省略 target（下列各项逐条成立）。
 * 预期 1（基线）：合回前验证按零匹配判失败（条目未合回）且诊断保留既有零匹配结论；
 * 预期 2：诊断文本含「未推导出」「省略 target」与「Xcode」（如实说明与混合工程点名）；
 * 预期 3：诊断不含「映射」（任务设置映射指引已随方案收窄撤掉）。
 * 单号：BUG-20261225-011（EXPECT-03）。
 */
test('SC-03 零匹配诊断如实说明未推导出target并省略target传给插件', async function testZeroMatchDiagnosisNamesOmittedTarget(t) {
  // 输入：混合工程无 target 声明；swift 装配为零匹配响应
  const { agent } = f_loopWorld(t, {
    seedFiles: [
      [f_IOS_FILE, f_swiftSample('TransferTests', [f_METHOD])],
      [f_XCODE_PROJ_FILE, '// 演示工程文件：存在性判定用\n'],
    ],
    settings: { version: 1 },
    filter: f_zeroMatchFilter,
  });
  const docs = f_itemDocs([f_ref(f_IOS_FILE, f_METHOD)]);
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：领取周期应成功');
  // 并发模式收口延迟：合回前验证由 loop mergeback 串行执行，零匹配在 mergeback 结果中体现。
  const merge = await agent.json(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1（基线）：合回前验证按零匹配判失败（条目未合回），诊断保留既有零匹配结论
  assert.equal(merge.merged, 0, `零匹配下条目不应合回，实际 ${JSON.stringify(merge.results)}`);
  const diagnosis = JSON.stringify(merge.results);
  assert.match(diagnosis, /零匹配/, `失败诊断应保留零匹配结论，实际 ${diagnosis.slice(0, 500)}`);
  // 预期 2：诊断如实说明看板未推导出 target、已按省略 target 传给插件，并点名 Xcode 混合工程
  //（现实现诊断只有映射指引文案，不含这些说明 → 断言红灯）
  assert.match(diagnosis, /未推导出/, `失败诊断应说明看板未推导出 target，实际 ${diagnosis.slice(0, 500)}`);
  assert.match(diagnosis, /省略 target/, `失败诊断应说明已按省略 target 形态传给 atb-lintest，实际 ${diagnosis.slice(0, 500)}`);
  assert.match(diagnosis, /Xcode/, `失败诊断应点名 Xcode 混合工程，实际 ${diagnosis.slice(0, 500)}`);
  // 预期 3：诊断不含「映射」指引（现实现诊断带「路径段=target名」映射指引 → 断言红灯）
  assert.doesNotMatch(diagnosis, /映射/, `诊断不得再出现任务设置映射指引，实际 ${diagnosis.slice(0, 500)}`);
});

// ---------- 护栏用例（不登记进条目用例）：修复不得破坏纯 SwiftPM 缺省口径 ----------

/**
 * 场景：护栏——纯 SwiftPM 工程（根无 .xcodeproj/.xcworkspace）Tests/<首段> 缺省约定仍成立：
 * 登记文件 Tests/AlphaTests/DemoTests.swift（struct AlphaTests 包裹）推导出目标 AlphaTests，
 * 实参为「AlphaTests.AlphaTests/方法」（该用例修复前后都应为绿灯，不作为红灯登记）。
 * 输入：【文件】f_MANIFEST_PLAIN 清单（无 Xcode 工程文件）、Tests/AlphaTests/ 登记文件；
 * 【设置】无任何 target 声明；【命令】swift 装配为红灯；refine done。
 * 预期：护栏 纯 SwiftPM 缺省口径不变（下列各项逐条成立）。
 * 预期 1（基线）：refine done 核验流程成功；预期 2：筛选实参恰为「AlphaTests.AlphaTests/方法」
 * 带链字面量。
 * 单号：BUG-20261225-011（EXPECT-02 护栏）。
 */
test('护栏 纯SwiftPM工程缺省口径不变', async function testPlainSwiftPMKeepsDefaultTarget(t) {
  const method = 'methodOne';
  const testFile = 'Tests/AlphaTests/DemoTests.swift';
  const { agent, run, swiftCalls } = await f_refineWorld(t, {
    packageSwift: f_MANIFEST_PLAIN,
    seedFiles: [[testFile, f_swiftSample('AlphaTests', [method])]],
    settings: { version: 1, refine: { autoPlanAfterDone: true } },
    refs: [f_ref(testFile, method)],
    filter: f_redFilter([method]),
  });
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全 Swift 目标名推导规格']);
  // 预期 1（基线）：refine done 核验流程成功
  assert.equal(result.code, 0, `装配基线：refine done 应成功，实际 ${String(result.err || result.out).slice(0, 300)}`);
  const filterArgs = f_filterArgsOf(swiftCalls);
  assert.ok(filterArgs.length >= 1, `登记的 Swift 用例应经 swift 筛选命令执行，实际账本 ${JSON.stringify(swiftCalls)}`);
  // 预期 2：纯 SwiftPM 工程（无 Xcode 工程文件）缺省约定不变
  assert.ok(filterArgs.some((arg) => arg === `AlphaTests.AlphaTests/${method}`), `纯 SwiftPM 工程 Tests/AlphaTests/ 登记应仍按缺省约定推导为 AlphaTests.AlphaTests/${method}，实际 ${JSON.stringify(filterArgs)}`);
});
