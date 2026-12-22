// BUG-20261222-013 修复收口零匹配确认不认参数化用例输出：本单 2 个关联用例（SC-01～SC-02），
// 全部登记为红灯，修复前首个失败断言均为 node:assert 断言失败。缺陷形态（当前实现）：
// i_swiftRangeExecuted 的展示名分支只认「✔/✘ Test "展示名" passed|failed」前缀，参数化用例
// （@Test(arguments:)）的汇总行是「✔/✘ Test "展示名" with N test cases passed|failed」，前缀
// 对不上且输出里没有方法名 → 合回前验证 / 合回后复验补记零匹配失败结论，真实执行通过的条目
// 合回被拒（litenvi-swift BUG-20261221-001 现场 3 例）。
// 覆盖面：合回验证对参数化用例的通过输出确认已执行、不补记零匹配（SC-01，EXPECT-01）；✘ 汇总行
// 同样确认已执行、「已执行」与「通过与否」解耦（SC-02，EXPECT-02），确认以带展示名的汇总行为准
// （EXPECT-03，输入含 Test case 单条行 + 汇总行的真实形态）。无 with N test cases 的普通输出、
// 只用方法名确认、零匹配拦截为既有护栏，不另立用例（README EXPECT-04，既有护栏用例覆盖）。
// 业务真实执行：模拟 Agent 经宿主终端工具完整执行 atb（loop next / claim / report / receipt /
// loop mergeback）；看板数据与项目文件落 lite 内存卷，Git 用真 Git（lite-cmd-git）；swift 在
// 外部命令边界承接——按场景装配真实形态的 Swift Testing 输出与退出码，合回结论（merged / 失败
// 原因）作执行确认口径的观测面。SC-02 的退出码取 0 为构造形态：Swift Testing 真实失败退出码非 0、
// 由退出码判失败，不进入零匹配分支；退出码 0 是零匹配确认唯一可达的输入前提，用于在该入口隔离
// 核验「已执行确认与通过与否解耦」的分支合同（EXPECT-02），输出行本身用真实形态。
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
// 假世界条目编号（内存世界夹具，非看板真实条目）。
const f_ID = 'BUG-20261221-902';
// 复刻 litenvi-swift BUG-20261221-001 现场：目标 LiteUITests、suite 类型 LiteAppTests（extension
// 声明）、参数化方法 testClickDeliversMockSelection，展示名与登记方法名不同名（纯展示名输出）。
const f_TARGET = 'LiteUITests';
const f_TARGET_PATH = 'Tests/Library/LiteUITests';
const f_SUITE = 'LiteAppTests';
const f_METHOD = 'testClickDeliversMockSelection';
const f_DISPLAY_NAME = '文件导入按钮交付预设结果';
const f_SUITE_FILE = `${f_TARGET_PATH}/LiteAppTests.swift`;

// 声明了测试目标 litenvi-swift 依赖、未声明 atb-lintest 插件（V1 模式，与 BUG 现场 swift test
// --filter 同形态）的 Package.swift：真实形态为声明 path 的嵌套目录。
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

// 参数化用例样例：@Test 带展示名与 arguments（Swift Testing 参数化形态，声明在 extension 内）。
const f_parameterizedSample = () => [
  'import Testing',
  '',
  `extension ${f_SUITE} {`,
  '    /// 场景：BUG-20261222-013 样例 Swift 参数化用例，供引用定位。',
  '    /// 输入：必然失败的断言（红灯输入，样例内容不真实执行，swift 命令经边界承接）。',
  '    /// 预期：核验按 swift test --filter 装配执行并确认记录。',
  '    /// 单号：BUG-20261222-013。',
  `    @Test("${f_DISPLAY_NAME}", arguments: [FileImporterSelection.success, FileImporterSelection.failure, FileImporterSelection.cancel])`,
  `    func ${f_METHOD}(selection: FileImporterSelection) {`,
  '        #expect(Bool(false), "ATB-SAMPLE-ASSERT-FAIL")',
  '    }',
  '}',
].join('\n');

// code-ref-swift 引用块（块内 JSON 含 path 与 method）。
const f_ref = (rel, method) => '```code-ref-swift\n' + JSON.stringify({ path: rel, method }) + '\n```';

// 假世界条目文档：BUG 形态（期望行为清单 + 用例文档按预期行为分组），登记 refs 中的 Swift 引用块。
function f_itemDocs(refs) {
  const expectText = '收口复验对参数化用例的 Swift Testing 汇总行输出确认已执行，不补记零匹配失败。';
  return {
    readme: [
      `# ${f_ID} 参数化用例输出确认`, '', '## 期望行为', '', `- **EXPECT-01 ${expectText}**`, '',
    ].join('\n'),
    cases: [
      '# 测试用例', '', '## 具体用例', '', `### EXPECT-01 ${expectText}`, '',
      '##### SC-01 参数化用例的汇总行输出确认已执行', '', refs.join('\n'), '',
    ].join('\n'),
  };
}

// swift 命令边界：每次调用记入账本（argv），响应由状态槽位提供（槽位可为函数）；装配 i_runSync
// 与 i_run 两种形态（合回前验证同步体与合回后复验异步体两条执行面都要拿到响应）。
function f_installSwift(calls, state) {
  const handle = (argv, ctx) => {
    calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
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

// 私有：装配独立 SwiftPM 项目（V1 模式）并返回 Agent 与 swift 命令账本。filter 为 swift --filter
// 的装配响应（合回前验证与合回后复验共用同一形态）；条目工作区由 claim 建立，上报周期由
// f_reportCycle 走真实 CLI 完成。
function f_loopWorld(t, { filter }) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-swift-param-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => {
    mgr.command('git').t_onRun(null);
    mgr.command('node').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
    fs.rmSync(f_ROOT, { recursive: true, force: true });
  });
  // 排除清单附存放根依赖链接（i_dependencyExcludeRoots，BUG-20261221-012）：条目工作区布局下
  // 链接不在清单内会被内存卷遮住，安装测试用 atb 的依赖检查误报缺失。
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
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/Package.swift`, f_MANIFEST_V1);
  fs.mkdirSync(path.join(f_ROOT, f_TARGET_PATH), { recursive: true });
  fs.writeFileSync(path.join(f_ROOT, f_SUITE_FILE), f_parameterizedSample());
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'bug', status: 'planned', title: '参数化用例输出确认', createdAt: '2026-12-22T00:00:00Z', history: [] }));
  const doc = `${f_BOARD}/data/bugs/${f_ID}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_ID} 参数化用例输出确认\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${f_ID}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\n.build/\n');
  git.i_run(['add', '--', '.gitignore', 'hooks', 'scripts', 'Package.swift', 'Tests', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 BUG-20261221-902']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), swiftCalls };
}

// 私有：断言消息里只放可打印净化后的文本——合回结论可能含控制字节，原样内嵌断言消息会卡住
// node:test 的失败报告器，统一过 f_tail（BUG-20261217-014 同款实践）。
function f_tail(value) {
  return String(value ?? '').replace(/[^\x20-\x7e\u4e00-\u9fff]/g, ' ').trim().slice(0, 300);
}

// 私有：模拟开发子代理领取并上报（docs 写进工作区条目目录），合回队列留待 loop mergeback 处理。
async function f_reportCycle(agent, owner, docs = []) {
  const claimed = await agent.run(['loop', 'next', '--by', owner, '--json']);
  if (claimed.code !== 0) return { claim: null };
  const claim = JSON.parse(claimed.out.trim());
  if (!claim.itemId) return { claim: null };
  const claimedNow = await agent.run(['claim', claim.itemId, '--by', owner, '--run', claim.runId]);
  if (claimedNow.code !== 0) return { claim: null };
  const worktree = (await agent.json(['show', claim.itemId])).worktree;
  const itemDir = path.join(worktree.path, 'agent-team-board', 'data', 'bugs', claim.itemId);
  for (const [rel, content] of docs) {
    fs.mkdirSync(path.dirname(path.join(itemDir, rel)), { recursive: true });
    fs.writeFileSync(path.join(itemDir, rel), content);
  }
  await agent.run(['report', claim.itemId, '--framework', 'swift test', '--summary', '样例上报', '--by', owner, '--run', claim.runId]);
  await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  return { claim };
}

// ---------- SC-01：参数化用例的通过输出确认已执行（EXPECT-01） ----------

/**
 * 场景：SC-01 合回验证（合回前验证 + 合回后复验）对参数化用例的真实通过输出确认已执行——
 * swift test --filter 退出码 0，输出只有展示名汇总行「✔ Test "展示名" with 3 test cases
 * passed after 0.107 seconds.」（litenvi-swift BUG-20261221-001 现场 3 例同形态），无方法名。
 * 输入：【文件】f_MANIFEST_V1 的 Package.swift、f_SUITE_FILE 内 extension LiteAppTests 带
 * @Test("文件导入按钮交付预设结果", arguments:) 参数化登记方法；【命令】swift --filter 装配为
 * 现场通过输出；loop next → claim → 写文档 → report → receipt → loop mergeback。
 * 预期：两阶段零匹配确认均以 with N test cases 汇总行确认已执行，条目合回（merged = 1）；
 * 修复前展示名前缀对不上、补记零匹配失败，条目合回被拒（merged = 0）→ 断言红灯。
 * 单号：BUG-20261222-013（EXPECT-01）。
 */
test('SC-01 合回验证确认参数化用例的通过输出', async function testCloseoutConfirmsParameterizedPassOutput(t) {
  // 输入：litenvi-swift 现场形态的包、登记文件与 swift --filter 通过响应；完整上报与合回流程。
  const { agent } = f_loopWorld(t, {
    filter: {
      status: 0,
      stdout: `✔ Test "${f_DISPLAY_NAME}" with 3 test cases passed after 0.107 seconds.\n✔ Test run with 1 test in 1 suite passed after 0.107 seconds.\n`,
      stderr: '',
    },
  });
  const docs = f_itemDocs([f_ref(f_SUITE_FILE, f_METHOD)]);
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, `装配：上报周期应成功，实际 ${f_tail(JSON.stringify(claim))}`);
  const merge = await agent.json(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期：with N test cases 汇总行确认已执行，条目合回（修复前零匹配 → 合回被拒 → 断言红灯）。
  assert.equal(merge.merged, 1, `参数化用例的通过输出应确认已执行并合回，实际 ${f_tail(JSON.stringify(merge.results))}`);
  assert.equal(merge.failed, 0, `合回应无失败条目，实际 ${f_tail(JSON.stringify(merge.results))}`);
  assert.ok(!JSON.stringify(merge.results).includes('零匹配'), `不应补记零匹配失败结论，实际 ${f_tail(JSON.stringify(merge.results))}`);
});

// ---------- SC-02：✘ 汇总行同样确认已执行、以汇总行为准（EXPECT-02 / EXPECT-03） ----------

/**
 * 场景：SC-02 合回验证对参数化用例的失败形态输出以带展示名的汇总行确认已执行——输出含两条
 * 「✘ Test case "展示名" recorded an issue」单条行与汇总行「✘ Test "展示名" with 3 test cases
 * failed after 0.107 seconds.」（部分 case 失败的真实输出形态，EXPECT-03）；退出码取 0 为构造
 * 形态（真实失败退出码非 0、由退出码判失败不进入零匹配分支；0 是零匹配确认唯一可达前提），
 * 用于隔离核验「已执行确认与通过与否解耦」的分支合同（EXPECT-02）。
 * 输入：【文件】同 SC-01；【命令】swift --filter 装配为上述输出；流程同 SC-01。
 * 预期：汇总行确认已执行（Test case 单条行不算整例确认、也不拦住汇总行确认），条目合回
 * （merged = 1）；修复前认不出汇总行形态、补记零匹配失败（merged = 0）→ 断言红灯。
 * 单号：BUG-20261222-013（EXPECT-02 / EXPECT-03）。
 */
test('SC-02 合回验证以参数化汇总行为执行确认依据', async function testCloseoutConfirmsParameterizedFailedSummary(t) {
  // 输入：Test case 单条行 + ✘ with N test cases 汇总行的真实形态输出；退出码 0 为构造配对。
  const { agent } = f_loopWorld(t, {
    filter: {
      status: 0,
      stdout: [
        `✘ Test case "${f_DISPLAY_NAME}" recorded an issue (0.001 seconds).`,
        `✘ Test case "${f_DISPLAY_NAME}" recorded an issue (0.001 seconds).`,
        `✘ Test "${f_DISPLAY_NAME}" with 3 test cases failed after 0.107 seconds.`,
        '✔ Test run with 1 test in 1 suite failed after 0.107 seconds.',
      ].join('\n') + '\n',
      stderr: '',
    },
  });
  const docs = f_itemDocs([f_ref(f_SUITE_FILE, f_METHOD)]);
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, `装配：上报周期应成功，实际 ${f_tail(JSON.stringify(claim))}`);
  const merge = await agent.json(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期：✘ with N test cases 汇总行确认已执行（已执行与通过与否解耦），条目合回
  //（修复前认不出汇总行 → 零匹配 → 断言红灯）。
  assert.equal(merge.merged, 1, `✘ 汇总行应确认已执行（Test case 单条行不算整例确认），实际 ${f_tail(JSON.stringify(merge.results))}`);
  assert.equal(merge.failed, 0, `合回应无失败条目，实际 ${f_tail(JSON.stringify(merge.results))}`);
  assert.ok(!JSON.stringify(merge.results).includes('零匹配'), `不应补记零匹配失败结论，实际 ${f_tail(JSON.stringify(merge.results))}`);
});
