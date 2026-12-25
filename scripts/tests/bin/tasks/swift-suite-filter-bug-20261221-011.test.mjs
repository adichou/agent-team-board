// BUG-20261221-011 修复 ATB 收口复验漏选 Swift Testing suite 内用例：本单 5 个关联用例（SC-01～SC-05），
// 全部登记为红灯，修复前首个失败断言均为 node:assert 断言失败。缺陷形态（当前实现）：过滤实参恒为
// 「目标.方法」（i_swiftFilterArg 只收目标名与方法名），而方法被 @Suite 类型或 XCTestCase 类包裹时
// 真实测试 ID 是「目标.类型链/方法()」（本机 Swift 6.4.4 实测），字面量对不上 → swift test --filter
// 零匹配且退出码 0，零匹配拦截判失败 → 收口复验 / 红灯核验 / 失败重跑全部受阻。
// 覆盖面：分析红灯核验路径 suite 内用例实参带 suite 链（SC-01，EXPECT-01）；合回前验证与合回后复验
// 同一实参形态（SC-02，EXPECT-01）；嵌套 suite 实参带完整类型链（SC-03，EXPECT-02）；XCTestCase 类
// 方法同规则（SC-04，EXPECT-04）；全量失败显式重跑（batch 内联拼装点收编统一构造）实参带链（SC-05，
// EXPECT-06）。顶层用例保持「目标.方法」与零匹配拦截口径为既有护栏，不另立用例（README EXPECT-03 / 05）。
// 业务真实执行：模拟 Agent 经宿主终端工具完整执行 atb.mjs（refine next/done、loop next/claim/report/
// receipt/mergeback/fulltest）；看板数据与项目文件落 lite 内存卷，Git 用真 Git（lite-cmd-git）；swift 在
// 外部命令边界承接——按场景装配输出与退出码，命令账本（argv、cwd）作过滤实参形态的观测面。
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
// 假世界条目编号（内存世界夹具，非看板真实条目）。
const f_ID = 'REQ-20261221-901';
// 复刻 litenvi-swift 真实形态：目标 LiteUITests（声明 path Tests/Library/LiteUITests）、suite 类型
// LiteAppTests、方法 testLaunchWithoutTasksAllowsOmittingAssertion（BUG-20261221-001 卡死现场）。
const f_TARGET = 'LiteUITests';
const f_TARGET_PATH = 'Tests/Library/LiteUITests';
const f_SUITE = 'LiteAppTests';
const f_METHOD = 'testLaunchWithoutTasksAllowsOmittingAssertion';
const f_SUITE_FILE = `${f_TARGET_PATH}/LiteAppTests.swift`;
// 修复后的实参形态：目标与最外层类型点号连接、类型链层级与方法名斜杠分隔、不带括号（README EXPECT-01）。
const f_EXPECTED_SUITE_ARG = `${f_TARGET}.${f_SUITE}/${f_METHOD}`;

// 声明了测试目标 litenvi-swift 依赖、未声明 atb-lintest 插件（V1 模式）的 Package.swift：真实形态
// 为声明 path 的嵌套目录，登记文件在 path 子目录（目标名推导 BUG-20261215-015 已验收口径照常生效）。
const f_MANIFEST_V1 = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")',
  '    ],',
  '    targets: [',
  `        .testTarget(name: "${f_TARGET}", dependencies: [], path: "${f_TARGET_PATH}")`,
  '    ]',
  ')',
].join('\n');

// 同时声明 litenvi-swift 依赖与 atb-lintest 命令插件（V2 判定两要素齐备，SC-05 重跑世界用）。
const f_MANIFEST_V2 = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")',
  '    ],',
  '    targets: [',
  '        .testTarget(name: "DemoTests", dependencies: []),',
  '        .plugin(name: "ATBLintest", capability: .command(intent: .custom(verb: "atb-lintest", description: "运行测试和静态检查")))',
  '    ]',
  ')',
].join('\n');

// 套件样例：@Suite 带显示名 + serialized（与 litenvi-swift LiteAppTests 同形态；显示名不进真实 ID）。
const f_suiteSample = (suite, methods) => [
  'import Testing',
  '',
  '@Suite("样例套件显示名", .serialized)',
  `struct ${suite} {`,
  ...methods.flatMap((method) => [
    '    /// 场景：BUG-20261221-011 样例 Swift 用例（suite 内），供引用定位。',
    '    /// 输入：必然失败的断言（红灯输入，样例内容不真实执行，swift 命令经边界承接）。',
    '    /// 预期：核验按 swift test --filter 装配执行并确认记录。',
    '    /// 单号：BUG-20261221-011。',
    `    @Test func ${method}() {`,
    '        #expect(Bool(false), "ATB-SAMPLE-ASSERT-FAIL")',
    '    }',
    '',
  ]),
  '}',
].join('\n');

// 嵌套套件样例：外层 suite 内嵌内层 suite（真实 ID 形如 目标.外层/内层/方法()，README EXPECT-02）。
const f_nestedSample = () => [
  'import Testing',
  '',
  `struct ${f_SUITE} {`,
  '    struct EndpointSuite {',
  '        /// 场景：BUG-20261221-011 样例 Swift 用例（嵌套 suite），供引用定位。',
  '        /// 输入：必然失败的断言（红灯输入，样例内容不真实执行）。',
  '        /// 预期：核验按所用模式真实执行并确认记录。',
  '        /// 单号：BUG-20261221-011。',
  '        @Test func testHubKeepsOrder() {',
  '            #expect(Bool(false), "ATB-SAMPLE-ASSERT-FAIL")',
  '        }',
  '    }',
  '}',
].join('\n');

// XCTestCase 样例：类内 test 前缀方法（真实 ID 目标.类名/方法 无括号，README EXPECT-04）。
const f_xctSample = () => [
  'import XCTest',
  '',
  'final class LiteAppXCTests: XCTestCase {',
  '    /// 场景：BUG-20261221-011 样例 Swift 用例（XCTestCase 类内），供引用定位。',
  '    /// 输入：必然失败的断言（红灯输入，样例内容不真实执行）。',
  '    /// 预期：核验按所用模式真实执行并确认记录。',
  '    /// 单号：BUG-20261221-011。',
  '    func testLaunchRecordsEmpty() {',
  '        XCTFail("ATB-SAMPLE-ASSERT-FAIL")',
  '    }',
  '}',
].join('\n');

// code-ref-swift 引用块（块内 JSON 含 path 与 method）。
const f_ref = (rel, method) => '```code-ref-swift\n' + JSON.stringify({ path: rel, method }) + '\n```';

// 假世界条目文档：README 规格与用例文档共用同一规格文字（逐字一致），登记 refs 中的 Swift 引用块。
function f_itemDocs(refs) {
  const specText = '登记的 Swift 用例引用按 Swift 语言解析并按真实测试 ID 形态构造过滤实参执行。';
  return {
    readme: [
      `# ${f_ID} Swift suite 用例过滤修复`, '', '## 背景', 'Swift 条目登记 Swift 用例引用。', '',
      '## 痛点', '过滤实参对 suite 内用例零匹配。', '', '## 规格', '', `- **SPEC-01 ${specText}**`, '',
    ].join('\n'),
    cases: [
      '# 测试用例', '', '## 具体用例', '', `### SPEC-01 ${specText}`, '',
      '##### SC-01 登记的 Swift 用例按真实测试 ID 形态构造过滤实参执行', '', refs.join('\n'), '',
    ].join('\n'),
  };
}

// 真实插件协议的结构化结果文件（atb-lintest-filter-result/1，上游 FilterResultReport.Document 形态；
// BUG-20261225-001 起夹具按真实契约装配）：identifier 保留请求原始实参形态（点号）、resolved 为斜杠
// 规范形态；缺省全通过。本文件世界为单一测试目标，任务统一 macos。
const f_slashOf = (arg) => {
  const at = arg.indexOf('.');
  return at < 0 ? arg : `${arg.slice(0, at)}/${arg.slice(at + 1)}`;
};
const f_realReport = (filters) => ({
  schema: 'atb-lintest-filter-result/1',
  outcome: 'passed',
  requested: filters,
  tasks: [{ task: 'macos', engine: 'swiftpm', destination: '' }],
  counts: { passed: filters.length, failed: 0, skipped: 0, 'not-executed': 0, 'not-found': 0 },
  cases: filters.map((id) => ({
    identifier: id,
    resolved: f_slashOf(id),
    task: 'macos',
    engine: 'swiftpm',
    destination: '',
    framework: 'swift-testing',
    status: 'passed',
    displayName: null,
    failure: null,
  })),
});
// 真实插件终端摘要（digestLines 形态）：只有筛选用例定性与逐用例行，无 ✔/✘ 逐条通过行。
const f_realDigest = (filters) => [
  '筛选用例定性：passed',
  ...filters.map((id) => `筛选用例 ${id} → ${f_slashOf(id)}：passed（任务 macos，引擎 swiftpm，框架 swift-testing）`),
].join('\n') + '\n';

// swift 命令边界：每次调用记入账本（argv、cwd），响应由状态槽位提供（槽位可为函数，入参 argv 按
// 调用序返回）；装配 i_runSync 与 i_run 两种形态（同步验证与异步合回验证两条执行面都要拿到响应）。
// REQ-20261224-005 起合回验证的 Swift 登记方法在 V2 清单世界合并为一次批量调用（带多个 --filter 与
// 结果文件实参；BUG-20261225-001 起按真实插件契约修订：结果文件实参为 --result-json、结果文件为对象
// 协议 atb-lintest-filter-result/1；原登记的 --filter-result-json 并非插件支持参数，真实插件对未知
// 参数按配置错误拒绝，夹具照实装配）：批量调用缺省按请求写全通过的结构化结果文件并回终端摘要输出，
// SC-05 的全量失败重跑仍走逐方法槽位（实参断言不受影响）。
function f_installSwift(calls, state) {
  const handle = (argv, ctx) => {
    calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
    if (argv.includes('--result-json')) {
      const filters = [];
      for (let i = 0; i < argv.length; i++) {
        if (argv[i] === '--filter' && i + 1 < argv.length) filters.push(String(argv[i + 1]));
      }
      const resultPath = String(argv[argv.indexOf('--result-json') + 1] ?? '');
      fs.mkdirSync(path.dirname(resultPath), { recursive: true });
      fs.writeFileSync(resultPath, JSON.stringify(f_realReport(filters)), 'utf8');
      return { status: 0, stdout: f_realDigest(filters), stderr: '' };
    }
    if (argv.includes('--filter-result-json')) {
      return { status: 1, stdout: '', stderr: 'error: 新版配置使用 lint [任务名]、test [任务名]、test [任务名] --only-testing <用例> 或 --filter <用例标识>。（outcome=config-error）\n' };
    }
    const slot = argv[0] === 'test' && argv.includes('--filter') ? state.filter
      : argv[0] === 'package' ? state.lintest
        : argv[0] === 'test' ? state.fulltest : null;
    if (slot) return typeof slot === 'function' ? slot(argv) : slot;
    return { status: 1, stdout: '', stderr: '样例世界只装配了 swift test / swift package\n' };
  };
  mgr.t_defineUserCommand('swift', {
    i_runSync(argv, ctx) { return handle(argv, ctx); },
    i_run(argv, ctx, proc) {
      const r = handle(argv, ctx);
      if (r.stdout) proc.stdout.write(r.stdout);
      if (r.stderr) proc.stderr?.write(r.stderr);
      proc.emit('exit', r.status, null);
      proc.emit('close', r.status, null);
    },
  });
  return state;
}

// 分析核验要求的红灯响应：✘ 执行记录 + 退出码 1（f_checkSwiftRed 的有效红灯输入）。
const f_redFilter = (methods) => ({
  status: 1,
  stdout: methods.map((m) => `✘ Test ${m} recorded an issue (0.001 seconds)`).join('\n') + '\n✘ Test run with 1 test failed\n',
  stderr: '',
});

// 合回验证的通过响应：✔ 执行记录含登记方法名 + 退出码 0（零匹配判定放行）。
const f_passFilter = (methods) => ({
  status: 0,
  stdout: methods.map((m) => `✔ Test ${m} passed (0.001 seconds)`).join('\n') + '\n✔ Test run finished\n',
  stderr: '',
});

// 观测面：从 swift 命令账本提取全部 --filter 实参；只做观测提取，断言留在用例内。
function f_filterArgsOf(calls) {
  const args = [];
  for (const call of calls) {
    for (let i = 0; i < call.argv.length; i++) {
      if (call.argv[i] === '--filter' && i + 1 < call.argv.length) args.push(String(call.argv[i + 1]));
    }
  }
  return args;
}

// ---------- AI 分析世界（SC-01）：refine next → 写文档 → refine done ----------

// 私有：装配独立 Swift 项目并领取分析运行。packageSwift 为 Package.swift 内容；seedFiles 为提交进
// Git 的文件清单（[相对路径, 内容]）；refs 是写入条目用例文档的 code-ref-swift 引用块；filter 为
// swift --filter 的装配响应（分析核验要求红灯输入）。条目工作区是项目同级目录：依赖链接放在共同
// 物理父目录上（t_mock 前经 lite-fs 直通创建）。
async function f_refineWorld(t, { packageSwift, seedFiles, refs, filter }) {
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-swift-suite-')));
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
  fs.writeFileSync(`${f_DOC}/README.md`, `# ${f_ID} Swift suite 用例过滤修复\n\n## 描述\n\n待完善。\n`);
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
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, status: 'accepted', title: 'Swift suite 用例过滤修复', createdAt: '2026-12-21T00:00:00Z', history: [] }));
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'hooks', 'scripts', 'Package.swift', 'Tests', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 REQ-20261221-901']);
  const agent = i_createMockAgent({ projectRoot: f_ROOT });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1', '--json']);
  const run = JSON.parse(next.out.trim());
  const docs = f_itemDocs(refs);
  fs.writeFileSync(`${run.itemDir}/README.md`, docs.readme);
  fs.writeFileSync(`${run.itemDir}/test-cases.md`, docs.cases);
  return { agent, run, swiftCalls };
}

// ---------- 开发 loop 世界（SC-02 ～ SC-05）：loop next → claim → report/receipt → loop mergeback ----------

// 私有：装配独立 SwiftPM 项目并返回 Agent 与命令账本。packageSwift 为 Package.swift 内容；seedFiles
// 为提交进 Git 的文件清单（[相对路径, 内容]）；slots 覆盖默认 swift 槽位（filter / lintest / fulltest，
// 槽位可为函数，入参 argv 按调用序返回）。
function f_loopWorld(t, { packageSwift, seedFiles, slots = {} }) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-swift-suite-merge-')));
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
    filter: f_passFilter(['testExample']),
    lintest: { status: 0, stdout: '✔ Test run with 2 tests passed\n', stderr: '' },
    fulltest: { status: 0, stdout: '✔ Test run with 2 tests passed\n', stderr: '' },
    ...slots,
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
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'requirement', status: 'planned', title: 'Swift suite 用例过滤修复', createdAt: '2026-12-21T00:00:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${f_ID}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_ID} Swift suite 用例过滤修复\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${f_ID}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\n.build/\n');
  git.i_run(['add', '--', '.gitignore', 'hooks', 'scripts', 'Package.swift', 'Tests', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 REQ-20261221-901']);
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

// 私有：合回并返回 mergeback 结果（合回后全量验证结论在 merge.fulltest）。
async function f_mergeback(agent) {
  return agent.json(['loop', 'mergeback', '--by', 'merger', '--json']);
}

// ---------- SC-01：分析红灯核验路径（refine done） ----------

/**
 * 场景：SC-01 分析红灯核验路径下，suite 内登记用例的过滤实参带 suite 链（复刻 litenvi-swift
 * BUG-20261221-001 卡死现场：目标 LiteUITests、suite LiteAppTests、方法 testLaunch…）。
 * 输入：【文件】f_MANIFEST_V1 的 Package.swift、f_SUITE_FILE 内 @Suite struct LiteAppTests 带登记
 * 方法；【命令】swift 装配为红灯；refine next 写文档后 refine done。
 * 预期：SC-01 分析核验对 suite 内用例生成带链过滤实参（下列各项逐条成立）。
 * 预期 1（基线）：refine done 核验流程成功且 Swift 用例真实经 swift --filter 执行；预期 2：过滤实参
 * 恰为「目标.suite/方法」（LiteUITests.LiteAppTests/testLaunch…，点号接目标、斜杠接类型链与方法、
 * 不带括号），不再是现行「目标.方法」零匹配形态。
 * 单号：BUG-20261221-011（EXPECT-01）。
 */
test('SC-01 分析核验对 suite 内用例生成带链过滤实参', async function testRefineFilterUsesSuiteChain(t) {
  // 输入：litenvi-swift 真实形态的包与登记文件；swift 装配为红灯；refine done 完成分析核验
  const { agent, run, swiftCalls } = await f_refineWorld(t, {
    packageSwift: f_MANIFEST_V1,
    seedFiles: [[f_SUITE_FILE, f_suiteSample(f_SUITE, [f_METHOD])]],
    refs: [f_ref(f_SUITE_FILE, f_METHOD)],
    filter: f_redFilter([f_METHOD]),
  });
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全 Swift suite 过滤装配规格']);
  // 预期 1（基线）：核验流程成功且 swift --filter 真实发起
  assert.equal(result.code, 0, `装配基线：refine done 应成功，实际 ${String(result.err || result.out).slice(0, 300)}`);
  const filterArgs = f_filterArgsOf(swiftCalls);
  assert.ok(filterArgs.length >= 1, `登记的 Swift 用例应经 swift --filter 执行，实际账本 ${JSON.stringify(swiftCalls)}`);
  // 预期 2：实参恰为「目标.suite/方法」形态（修复前是「目标.方法」零匹配形态 → 断言红灯）
  assert.deepEqual(filterArgs, [f_EXPECTED_SUITE_ARG], `过滤实参应为带 suite 链的 ${f_EXPECTED_SUITE_ARG}，实际 ${JSON.stringify(filterArgs)}`);
});

// ---------- SC-02 ～ SC-04：合回路径（report 合回前验证 + loop mergeback 合回后复验） ----------

/**
 * 场景：SC-02 合回路径下（合回前验证在工作区、合回后复验在 dev 检出，两阶段各执行一轮），suite 内
 * 登记用例的过滤实参均带 suite 链。
 * 输入：【文件】f_MANIFEST_V1 的 Package.swift、f_SUITE_FILE 内 @Suite struct LiteAppTests 带登记
 * 方法；【命令】swift 装配为通过（✔ + 退出码 0）；loop next → claim → report → receipt → mergeback。
 * 预期：SC-02 合回验证对 suite 内用例生成带链过滤实参（下列各项逐条成立）。
 * 预期 1（基线）：合回前验证与合回后复验通过、条目正常合回；预期 2：两阶段的过滤实参均为
 * 「目标.suite/方法」形态（每阶段各一条、逐方法一条命令）。
 * 单号：BUG-20261221-011（EXPECT-01）。
 */
test('SC-02 合回验证对 suite 内用例生成带链过滤实参', async function testMergebackFilterUsesSuiteChain(t) {
  const { agent, swiftCalls } = f_loopWorld(t, {
    packageSwift: f_MANIFEST_V1,
    seedFiles: [[f_SUITE_FILE, f_suiteSample(f_SUITE, [f_METHOD])]],
    slots: { filter: f_passFilter([f_METHOD]) },
  });
  const docs = f_itemDocs([f_ref(f_SUITE_FILE, f_METHOD)]);
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(agent);
  // 预期 1（基线）：装配响应使合回前后验证通过、条目正常合回
  assert.equal(merge.failed, 0, `装配基线：合回应成功，实际失败原因 ${JSON.stringify(merge.results)}`);
  assert.equal(merge.merged, 1, `条目应合回 1 条，实际 ${JSON.stringify(merge.results)}`);
  const filterArgs = f_filterArgsOf(swiftCalls);
  assert.ok(filterArgs.length >= 2, `合回前后两阶段各应有过滤命令，实际账本 ${JSON.stringify(swiftCalls)}`);
  // 预期 2：两阶段实参均为「目标.suite/方法」形态（修复前是「目标.方法」零匹配形态 → 断言红灯）
  assert.deepEqual(filterArgs, [f_EXPECTED_SUITE_ARG, f_EXPECTED_SUITE_ARG], `两阶段过滤实参均应为 ${f_EXPECTED_SUITE_ARG}，实际 ${JSON.stringify(filterArgs)}`);
});

/**
 * 场景：SC-03 嵌套 suite 内登记用例的过滤实参带完整类型链（外层与目标点号连接、内层与方法名斜杠
 * 连接）。
 * 输入：【文件】f_MANIFEST_V1 的 Package.swift、f_SUITE_FILE 内 struct LiteAppTests 嵌套
 * EndpointSuite 带登记方法 testHubKeepsOrder；【命令】swift 装配为通过；合回流程同 SC-02。
 * 预期：SC-03 嵌套 suite 用例实参带完整类型链（下列各项逐条成立）。
 * 预期 1（基线）：合回成功；预期 2：过滤实参恰为「目标.外层/内层/方法」。
 * 单号：BUG-20261221-011（EXPECT-02）。
 */
test('SC-03 嵌套 suite 用例实参带完整类型链', async function testMergebackFilterUsesNestedChain(t) {
  const nestedMethod = 'testHubKeepsOrder';
  const nestedArg = `${f_TARGET}.${f_SUITE}/EndpointSuite/${nestedMethod}`;
  const { agent, swiftCalls } = f_loopWorld(t, {
    packageSwift: f_MANIFEST_V1,
    seedFiles: [[f_SUITE_FILE, f_nestedSample()]],
    slots: { filter: f_passFilter([nestedMethod]) },
  });
  const docs = f_itemDocs([f_ref(f_SUITE_FILE, nestedMethod)]);
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(agent);
  // 预期 1（基线）：合回成功
  assert.equal(merge.merged, 1, `装配基线：条目应合回 1 条，实际 ${JSON.stringify(merge.results)}`);
  const filterArgs = f_filterArgsOf(swiftCalls);
  assert.ok(filterArgs.length >= 2, `合回前后两阶段各应有过滤命令，实际账本 ${JSON.stringify(swiftCalls)}`);
  // 预期 2：实参恰为「目标.外层/内层/方法」形态（修复前是「目标.方法」零匹配形态 → 断言红灯）
  assert.deepEqual(filterArgs, [nestedArg, nestedArg], `嵌套 suite 过滤实参应为 ${nestedArg}，实际 ${JSON.stringify(filterArgs)}`);
});

/**
 * 场景：SC-04 XCTestCase 类内登记用例按同一包裹类型链规则构造实参「目标.类名/方法」（真实 ID 无
 * 括号；全点号形态实测不命中，统一规则必须点号接目标、斜杠接类型链与方法）。
 * 输入：【文件】f_MANIFEST_V1 的 Package.swift、f_SUITE_FILE 内 final class LiteAppXCTests
 * (XCTestCase) 带登记方法 testLaunchRecordsEmpty；【命令】swift 装配为通过；合回流程同 SC-02。
 * 预期：SC-04 XCTestCase 类方法实参同规则覆盖（下列各项逐条成立）。
 * 预期 1（基线）：合回成功；预期 2：过滤实参恰为「目标.类名/方法」。
 * 单号：BUG-20261221-011（EXPECT-04）。
 */
test('SC-04 XCTestCase 类方法实参同规则覆盖', async function testMergebackFilterUsesXCTestChain(t) {
  const xctMethod = 'testLaunchRecordsEmpty';
  const xctArg = `${f_TARGET}.LiteAppXCTests/${xctMethod}`;
  const { agent, swiftCalls } = f_loopWorld(t, {
    packageSwift: f_MANIFEST_V1,
    seedFiles: [[f_SUITE_FILE, f_xctSample()]],
    slots: { filter: f_passFilter([xctMethod]) },
  });
  const docs = f_itemDocs([f_ref(f_SUITE_FILE, xctMethod)]);
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(agent);
  // 预期 1（基线）：合回成功
  assert.equal(merge.merged, 1, `装配基线：条目应合回 1 条，实际 ${JSON.stringify(merge.results)}`);
  const filterArgs = f_filterArgsOf(swiftCalls);
  assert.ok(filterArgs.length >= 2, `合回前后两阶段各应有过滤命令，实际账本 ${JSON.stringify(swiftCalls)}`);
  // 预期 2：实参恰为「目标.类名/方法」形态（修复前是「目标.方法」零匹配形态 → 断言红灯）
  assert.deepEqual(filterArgs, [xctArg, xctArg], `XCTestCase 过滤实参应为 ${xctArg}，实际 ${JSON.stringify(filterArgs)}`);
});

// ---------- SC-05：全量失败显式重跑（batch 内联拼装点收编统一构造，EXPECT-06） ----------

/**
 * 场景：SC-05 批次全量失败后的显式重跑对 suite 内失败方法发起带链范围执行（batch 现内联拼
 * 「目标.方法」的构造点收编统一构造）。
 * 输入：【文件】f_MANIFEST_V2 的 Package.swift（V2 双要素）、Tests/DemoTests/DemoSuite.swift 内
 * struct DemoSuite 带登记方法 testSave / testDelete；【命令】swift 的 atb-lintest 槽装配为——全量
 * 调用前两轮返回 ✘ testSave / ✘ testDelete（合回首轮与显式重跑的全量各失败一次），带 --filter 的
 * 范围调用按实参内方法名回显 ✔ 通过；完成上报与合回（首轮全量失败）后执行 loop fulltest --rerun。
 * 预期：SC-05 全量失败重跑实参带 suite 链（下列各项逐条成立）。
 * 预期 1（基线）：首轮全量按真实失败留痕、重跑转通过留痕 passed；预期 2：重跑对两个失败方法发起的
 * 过滤实参恰为「目标.suite/方法」形态。
 * 单号：BUG-20261221-011（EXPECT-06）。
 */
test('SC-05 全量失败重跑实参带 suite 链', async function testBatchRerunUsesSuiteChain(t) {
  const rerunFile = 'Tests/DemoTests/DemoSuite.swift';
  const rerunMethods = ['testSave', 'testDelete'];
  let lintestRound = 0;
  const { agent, swiftCalls } = f_loopWorld(t, {
    packageSwift: f_MANIFEST_V2,
    seedFiles: [[rerunFile, f_suiteSample('DemoSuite', rerunMethods)]],
      slots: {
      lintest: (argv) => {
        if (argv.includes('--filter')) {
          const method = String(argv[argv.indexOf('--filter') + 1] ?? '').split('/').pop().replace(/\(\)$/, '');
          return { status: 0, stdout: `✔ Test ${method} passed (0.001 seconds)\n✔ Test run with 1 test passed (0.001 seconds)\n`, stderr: '' };
        }
        lintestRound += 1;
        return lintestRound <= 2
          ? { status: 1, stdout: '✘ Test testSave recorded an issue (0.001 seconds)\n✘ Test testDelete recorded an issue (0.001 seconds)\n✘ Test run with 2 tests failed (0.001 seconds)\n', stderr: '' }
          : { status: 0, stdout: '✔ Test run with 2 tests passed (0.001 seconds)\n', stderr: '' };
      },
    },
  });
  const refs = rerunMethods.map((m) => f_ref(rerunFile, m));
  const docs = f_itemDocs(refs);
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(agent);
  assert.equal(merge.merged, 1, `装配基线：合回应成功（全量失败不阻断合回本身），实际 ${JSON.stringify(merge.results)}`);
  assert.ok(merge.fulltest && merge.fulltest.status === 'failed', `装配基线：首轮全量应按真实失败留痕：${JSON.stringify(merge.fulltest)}`);
  const callsBeforeRerun = swiftCalls.length;
  const rerun = await agent.json(['loop', 'fulltest', '--rerun', '--json']);
  // 预期 1（基线）：失败方法重跑转通过后按真实结果留痕通过
  assert.ok(rerun.fulltest && rerun.fulltest.status === 'passed', `装配基线：重跑转通过应留痕 passed：${JSON.stringify(rerun.fulltest)}`);
  // 预期 2：重跑实参恰为「目标.suite/方法」形态（修复前内联拼「目标.方法」零匹配 → 断言红灯）。
  // 只统计重跑阶段发起的调用：合回前验证与合回后复验的范围调用已在基线阶段消费。
  const rerunArgs = f_filterArgsOf(swiftCalls.slice(callsBeforeRerun));
  assert.deepEqual(rerunArgs, ['DemoTests.DemoSuite/testSave', 'DemoTests.DemoSuite/testDelete'], `重跑过滤实参应为带 suite 链形态，实际 ${JSON.stringify(rerunArgs)}`);
});

/**
 * 场景：收口复验识别 Swift Testing 的自定义显示名。
 * 输入：suite 内具名用例，Swift 输出仅有中文标题。
 * 预期：匹配标题通过，其他标题仍判零匹配。
 * 单号：BUG-20261222-005。
 */
test('显示名可作为 Swift 收口复验的执行证据', async function testMergebackRecognizesSwiftDisplayName(t) {
  const merge = await f_runDisplayNameMerge(t, '无后台任务时可以省略任务断言');
  // 预期 1：匹配的显示名允许合回。
  assert.equal(merge.merged, 1, JSON.stringify(merge.results));
});

/**
 * 场景：Swift 输出其他用例的显示名。
 * 输入：退出码 0，输出标题与登记方法不符。
 * 预期：收口仍判零匹配。
 * 单号：BUG-20261222-005。
 */
test('其他显示名不能放行 Swift 收口', async function testMergebackRejectsOtherSwiftDisplayName(t) {
  const merge = await f_runDisplayNameMerge(t, '另一个测试');
  // 预期 1：不匹配的显示名仍按零匹配拦截。
  assert.equal(merge.merged, 0, JSON.stringify(merge.results));
  assert.match(JSON.stringify(merge.results), /零匹配/, "不同显示名应保留零匹配诊断");
});

async function f_runDisplayNameMerge(t, reportedTitle) {
  // 输入：登记方法名与 Swift Testing 显示名不同。
  const title = '无后台任务时可以省略任务断言';
  const source = f_suiteSample(f_SUITE, [f_METHOD]).replace('@Test', `@Test("${title}")`);
  const { agent } = f_loopWorld(t, {
    packageSwift: f_MANIFEST_V1,
    seedFiles: [[f_SUITE_FILE, source]],
    slots: { filter: { status: 0, stdout: `✔ Test "${reportedTitle}" passed after 0.001 seconds.\n`, stderr: '' } },
  });
  const docs = f_itemDocs([f_ref(f_SUITE_FILE, f_METHOD)]);
  await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  return f_mergeback(agent);
}
