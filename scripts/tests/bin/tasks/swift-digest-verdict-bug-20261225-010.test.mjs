// BUG-20261225-010 Swift 用例断言失败被误报为「编译失败（未进入用例执行）」：本单 1 个关联用例
//（SC-01，合回失败结论分类；SC-02 单跑摘要行执行记录在 ui 分区兄弟文件）。缺陷形态（当前实现）：
// V2 插件范围执行失败时，逐用例执行记录以「筛选用例 …：failed（任务 …，显示名 …）」摘要行写在
// stdout（iOS xcodebuild 任务的真实现场形态，无 ✔/✘ 逐条行），i_swiftRangeVerdict 的执行记录
// 识别认不出该形态 → hit 为空；stderr 又同时含正常构建进度（Building / Build complete / xcodebuild）
// 与「error: 测试任务 …」汇总行，同时满足编译失败双词形 → 已执行且断言失败的用例被误报为
// 「编译失败（索引/构建阶段失败（未进入用例执行））」（litenvi-swift BUG-20261224-001 合回现场，
// 留痕 0045.json）。SC-01 按真实现场复刻该形态，核验失败结论归类「断言失败」并带上用例名与断言
// 信息；「真停在索引/构建阶段仍报编译失败」的不回退属性由既有护栏用例守护（lintest-range
// REQ-20261222-003 SC-08），不在本单登记。
// 业务真实执行：模拟 Agent 经宿主终端工具完整执行 atb.mjs（loop next / claim / report / receipt /
// loop mergeback）；看板数据与项目文件落 lite 内存卷，Git 用真 Git（lite-cmd-git）；swift 在
// 外部命令边界承接——批量调用先按旧插件真实形态拒绝 --result-json（回退既有逐方法路径），逐方法
// 调用装配 BUG-20261224-001 现场的真实输出与退出码，合回失败结论作分类观测面。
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

// 假世界条目编号（内存世界夹具，非看板真实条目）。
const f_ID = 'BUG-20261225-901';
// 复刻 BUG-20261224-001 现场：目标 LiteUITests、suite 类型 LiteFolderPickerTests（struct 声明）、
// 方法 testLaunchFolderSelectionPathsRestoresOriginalPicker，@Test 展示名与登记方法不同名。
const f_TARGET = 'LiteUITests';
const f_TARGET_PATH = 'Tests/LiteUITests';
const f_METHOD = 'testLaunchFolderSelectionPathsRestoresOriginalPicker';
const f_FILTER_ARG = `${f_TARGET}.LiteFolderPickerTests/${f_METHOD}`;
const f_SWIFT_FILE = `${f_TARGET_PATH}/LiteFolderPickerTests.swift`;

// litenvi-swift 现场形态：声明 atb-swift-lint 本地目录依赖（atb-lintest 命令插件随之可用），
// 判 V2 已接入（REQ-20261222-003 SPEC-01 口径）。
const f_MANIFEST_V2 = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(path: "../atb-swift-lint")',
  '    ],',
  '    targets: [',
  `        .testTarget(name: "${f_TARGET}", dependencies: [], path: "${f_TARGET_PATH}")`,
  '    ]',
  ')',
].join('\n');

// 登记样例：struct LiteFolderPickerTests 内 @Test 展示名用例（链推导与引用定位的既有口径）。
const f_swiftSample = () => [
  'import Testing',
  '',
  `struct LiteFolderPickerTests {`,
  '    /// 场景：BUG-20261225-010 夹具 Swift 用例，供引用定位。',
  '    /// 输入：必然失败的断言（红灯输入，样例内容不真实执行，swift 命令经边界承接）。',
  '    /// 预期：核验按所用形态真实执行并确认记录。',
  '    /// 单号：BUG-20261225-010。',
  '    @Test("iOS 启动参数临时覆盖选盘序列")',
  `    func ${f_METHOD}() {`,
  '        #expect(Bool(false), "ATB-SAMPLE-ASSERT-FAIL")',
  '    }',
  '}',
].join('\n');

// BUG-20261224-001 合回现场的真实插件输出（只读留痕 0045.json，逐字保留词形）：stdout 只有
// 「筛选用例 …」摘要行形式的逐用例记录（无 ✔/✘ 逐条行），stderr 是正常构建进度 + 测试任务
// 失败汇总——正是当前实现误归编译失败的真实输入形状。
const f_DIGEST_STDOUT = [
  '本轮按用例筛选执行，跳过 lint。',
  '构建索引任务 macos（编译 SwiftPM 测试并生成 macOS 索引）',
  '构建索引任务 ios（编译 LiteUITests 并生成 iOS 模拟器索引）',
  '运行测试任务 ios（在 iOS 模拟器上运行 LiteUITests）…',
  '实际执行范围：LiteUITests',
  '筛选用例定性：assertion-failure',
  `筛选用例 ${f_FILTER_ARG} → LiteUITests/LiteFolderPickerTests/${f_METHOD}：failed（任务 ios，引擎 swiftpm，框架 swift-testing，显示名 iOS 启动参数临时覆盖选盘序列）`,
  '  失败（assertion）：Caught error: .deliveryTimedOut(LiteUI.ViewEndpointID(rawValue: "liteui-tests.ios-folder-picker"))',
  '本轮任务日志：/var/folders/m6/atb-lintest-tasks-487DFF59-9A17-4F3E-96E8-B9F7ADD3A859',
  'atb-lintest 总体结果：失败',
  '模式：配置任务',
  '索引任务 macos：通过',
  '索引任务 ios：通过',
  '测试任务 macos：未执行',
  '测试任务 ios：失败',
  'XCTest：本轮未运行 XCTest 用例。',
  'Swift Testing：✘ Test run with 4 tests in 1 suite failed after 3.324 seconds with 1 issue.',
  '总耗时：131.309688167 seconds',
].join('\n') + '\n';
const f_BUILD_STDERR = [
  'Building for debugging...',
  '[Using on-disk description]',
  '[1 / 2] _SwiftSyntaxCShims',
  'Build complete! (0.41秒)',
  'error: 测试任务 ios：xcodebuild test-without-building 执行失败（65）。已按结果包完成逐用例取证，整轮按失败收口。',
  '筛选用例整体定性 assertion-failure，运行未通过，请核对逐用例明细。',
].join('\n') + '\n';

// 旧插件对批量结构化实参的真实拒绝词形（atb-lintest 对未知参数按配置错误拒绝，bin SC-10 同款），
// 触发合回验证回退既有逐方法路径——正是 BUG-20261224-001 现场（旧看板驱动）的真实执行路径。
const f_BATCH_REJECT_STDERR = 'error: 新版配置使用 lint [任务名]、test [任务名]、test [任务名] --only-testing <用例> 或 --filter <用例标识>。（outcome=config-error）\n';

// 条目文档：BUG 形态（期望行为清单 + 用例文档按预期行为分组），登记 Swift 引用块。
function f_itemDocs() {
  const expectText = '用例已执行且断言失败时，合回失败结论分类「断言失败」并带用例名与断言信息，不报「编译失败（未进入用例执行）」。';
  return {
    readme: [
      `# ${f_ID} 摘要行执行记录识别`, '', '## 期望行为', '', `- **EXPECT-01 ${expectText}**`, '',
    ].join('\n'),
    cases: [
      '# 测试用例', '', '## 具体用例', '', `### EXPECT-01 ${expectText}`, '',
      '##### SC-01 摘要行形态的断言失败归类「断言失败」', '',
      '```code-ref-swift',
      JSON.stringify({ path: f_SWIFT_FILE, method: f_METHOD }),
      '```', '',
    ].join('\n'),
  };
}

// swift 命令边界：每次调用记入账本（argv、cwd），响应由状态槽位提供。装配 i_runSync 与 i_run
// 两种形态（同步合回验证与异步执行两条面都要拿到响应）。
function f_installSwift(calls, state) {
  const handle = (argv, ctx) => {
    calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
    if (argv.includes('--result-json')) return state.batchReject;
    if (argv[0] === 'package' && argv.includes('--filter')) return state.range;
    if (argv[0] === 'package') return state.lintest;
    if (argv[0] === 'test') return state.fulltest;
    return { status: 1, stdout: '', stderr: '样例世界只装配了 swift 批量拒绝 / 逐方法 / 全量槽位\n' };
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

// 真实仓库根：hooks 与 state-guard 的来源（真实盘读取在 lite-fs exclude 黑名单内直通）。
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));

// 私有：装配独立 SwiftPM 项目（atb-swift-lint 依赖形态）并返回 Agent 与 swift 命令账本。条目置为
// planned，条目文档目录就绪，Git 基线提交含播种文件。
function f_loopWorld(t) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-swift-digest-')));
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
    batchReject: { status: 1, stdout: '', stderr: f_BATCH_REJECT_STDERR },
    range: { status: 1, stdout: f_DIGEST_STDOUT, stderr: f_BUILD_STDERR },
    lintest: { status: 0, stdout: 'Swift Testing：✔ Test run with 4 tests passed\natb-lintest 总体结果：通过\n', stderr: '' },
    fulltest: { status: 0, stdout: 'Swift Testing：✔ Test run with 4 tests passed\n', stderr: '' },
  });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/Package.swift`, f_MANIFEST_V2);
  fs.mkdirSync(path.join(f_ROOT, f_TARGET_PATH), { recursive: true });
  fs.writeFileSync(path.join(f_ROOT, f_SWIFT_FILE), f_swiftSample());
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'bug', status: 'planned', title: '摘要行执行记录识别', createdAt: '2026-12-25T00:00:00Z', history: [] }));
  const doc = `${f_BOARD}/data/bugs/${f_ID}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_ID} 摘要行执行记录识别\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${f_ID}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\n.build/\n');
  git.i_run(['add', '--', '.gitignore', 'hooks', 'scripts', 'Package.swift', 'Tests', 'agent-team-board/data']);
  git.i_run(['commit', '-m', `chore: 测试基线 ${f_ID}`]);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), swiftCalls };
}

// 私有：断言消息里只放可打印净化后的文本——合回结论可能含控制字节，原样内嵌断言消息会卡住
// node:test 的失败报告器（BUG-20261217-014 同款实践）。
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

/**
 * 场景：SC-01 V2 插件范围执行里用例已执行且断言失败（iOS xcodebuild 任务的真实现场形态：stdout
 * 只有「筛选用例 …：failed（任务 …，显示名 …）」摘要行形式的逐用例记录与「失败（assertion）：…」
 * 断言行，无 ✔/✘ 逐条行；stderr 含正常构建进度 Building / Build complete 与「error: 测试任务 …」
 * 汇总行），合回验证失败结论应归类「断言失败」并带用例名与断言信息，不得误报「编译失败（未进入
 * 用例执行）」。输入沿 BUG-20261224-001 合回现场留痕（0045.json）逐字复刻；旧插件拒绝批量结构化
 * 实参后回退逐方法路径（该现场的真实执行路径）。
 * 输入：【文件】f_MANIFEST_V2 清单、f_SWIFT_FILE 内 struct LiteFolderPickerTests 带展示名登记方法；
 * 【命令】swift 批量调用装配为旧插件真实拒绝词形、逐方法调用装配为现场失败输出（退出码 1）；
 * loop next → claim → 写文档 → report → receipt → loop mergeback。
 * 预期：合回被拒（基线）；预期 2：失败原因分类「断言失败」（修复前摘要行不被认作执行记录、误归
 * 编译失败 → 断言红灯）；预期 3：失败原因不含「编译失败」（同源红灯）；预期 4：失败原因带断言
 * 信息 deliveryTimedOut（方案「带上断言信息」→ 断言红灯）；预期 5：失败原因点名登记用例。
 * 单号：BUG-20261225-010（EXPECT-01）。
 */
test('SC-01 摘要行形态的断言失败归类断言失败', async function testDigestAssertionFailureClassifiesAsAssertion(t) {
  // 输入：litenvi-swift 现场形态的包、登记文件与 swift 边界响应；完整上报与合回流程。
  const { agent } = f_loopWorld(t);
  const docs = f_itemDocs();
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, `装配：上报周期应成功，实际 ${f_tail(JSON.stringify(claim))}`);
  const merge = await agent.json(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1（基线）：用例失败合回被拒（既有行为，修复不得改变）
  assert.equal(merge.failed, 1, `断言失败时合回应被拒：${f_tail(JSON.stringify(merge.results))}`);
  const reason = String((merge.results[0] || {}).reason || '');
  // 预期 2：失败原因显式分类「断言失败」（修复前摘要行不被认作执行记录、误归编译失败 → 断言红灯）
  assert.match(reason, /断言失败/, `失败原因应分类断言失败：${f_tail(reason)}`);
  // 预期 3：不再误报「编译失败（未进入用例执行）」（修复前 stderr 双词形兜底误判 → 断言红灯）
  assert.ok(!reason.includes('编译失败'), `失败原因不应误报编译失败：${f_tail(reason)}`);
  // 预期 4：失败原因带断言信息（Caught error: .deliveryTimedOut…，修复前原因与尾部均不含 → 断言红灯）
  assert.match(reason, /deliveryTimedOut/, `失败原因应带断言信息：${f_tail(reason)}`);
  // 预期 5：失败原因点名登记用例（命令标签或结论清单承载，既有合同不回退）
  assert.match(reason, new RegExp(f_METHOD), `失败原因应点名登记用例 ${f_METHOD}：${f_tail(reason)}`);
});
