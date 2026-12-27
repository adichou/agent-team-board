// BUG-20261225-010 Swift 用例断言失败被误报为「编译失败（未进入用例执行）」：SC-02（条目测试卡
// 单方法运行；SC-01 合回失败结论分类在 bin 分区兄弟文件）。同一识别缺口的另一使用点：iOS
// xcodebuild 任务的插件范围执行 stdout 只有「筛选用例 …：passed（任务 …，显示名 …）」摘要行形式
// 的逐用例记录（无 ✔/✘ 逐条行），i_swiftRangeExecuted 认不出该形态 → 退出码 0 的真实通过被判
// 「零匹配不假通过」而报失败（case-run 经共享执行记录识别核对证据）。SC-02 按插件 digestLines
// 真实格式装配通过输出，核验通过单跑判通过；执行记录识别修复须落在共享识别（lintest-info 的
// i_swiftRangeExecuted），使合回零匹配拦截、全量重跑执行确认等使用点一并受益。
// 入口为真实页面与生产前后端（lite 链：lite-board 装配 + /api/testing/case-run 真实路由，与页面
// 「运行」按钮同一接口）；swift 命令在外部命令边界装配输出与退出码，命令账本作路由观测面。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_item, i_openBoard, i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_TARGET = 'LiteUITests';
// 登记方法的包裹 suite 类型名（struct 声明，实参带链：目标.suite/方法）。
const f_SUITE = 'LiteFolderPickerTests';
const f_METHOD = 'testLaunchFolderSelectionPathsRestoresOriginalPicker';
const f_SWIFT_FILE = 'Tests/LiteUITests/LiteFolderPickerTests.swift';
const f_FILTER_ARG = `${f_TARGET}.${f_SUITE}/${f_METHOD}`;
const f_PROJECT_Q = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;

// litenvi-swift 现场形态：声明 atb-swift-lint 本地目录依赖，判 V2 已接入；声明 path 的测试目录。
const f_PACKAGE = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(path: "../atb-swift-lint")',
  '    ],',
  '    targets: [',
  `        .testTarget(name: "${f_TARGET}", dependencies: [], path: "Tests/LiteUITests")`,
  '    ]',
  ')',
].join('\n');

// Swift 测试文件夹具：struct 内 @Test 展示名用例，紧邻注释供卡片源码展示与引用定位。
const f_SWIFT_SOURCE = [
  'import Testing',
  '',
  `struct ${f_SUITE} {`,
  '    /// 场景：BUG-20261225-010 夹具 Swift 用例，供引用定位。',
  '    /// 输入：必然通过的断言（运行通过响应经命令边界装配）。',
  '    /// 预期：手动运行经所用形态范围入口真实执行。',
  '    /// 单号：BUG-20261225-010。',
  '    @Test("iOS 启动参数临时覆盖选盘序列")',
  `    func ${f_METHOD}() {`,
  '        #expect(Bool(true))',
  '    }',
  '}',
  '',
].join('\n');

// iOS xcodebuild 任务的通过输出（插件 digestLines 真实格式，与 BUG-20261224-001 失败现场同构）：
// stdout 只有「筛选用例 …」摘要行形式的逐用例记录，无 ✔/✘ 逐条行；stderr 是正常构建进度。
const f_DIGEST_PASS_STDOUT = [
  '本轮按用例筛选执行，跳过 lint。',
  '构建索引任务 macos（编译 SwiftPM 测试并生成 macOS 索引）',
  '构建索引任务 ios（编译 LiteUITests 并生成 iOS 模拟器索引）',
  '运行测试任务 ios（在 iOS 模拟器上运行 LiteUITests）…',
  '实际执行范围：LiteUITests',
  '筛选用例定性：passed',
  `筛选用例 ${f_FILTER_ARG} → LiteUITests/LiteFolderPickerTests/${f_METHOD}：passed（任务 ios，引擎 swiftpm，框架 swift-testing，显示名 iOS 启动参数临时覆盖选盘序列）`,
  'atb-lintest 总体结果：通过',
  '模式：配置任务',
  '索引任务 macos：通过',
  '索引任务 ios：通过',
  '测试任务 macos：未执行',
  '测试任务 ios：通过',
  'XCTest：本轮未运行 XCTest 用例。',
  'Swift Testing：✔ Test run with 4 tests in 1 suite passed after 3.324 seconds.',
  '总耗时：131.309688167 seconds',
].join('\n') + '\n';
const f_BUILD_STDERR = [
  'Building for debugging...',
  '[Using on-disk description]',
  '[1 / 2] _SwiftSyntaxCShims',
  'Build complete! (0.41秒)',
].join('\n') + '\n';

// swift 命令替身：记录每次调用（argv、cwd），按 --filter 实参查表回输出与退出码；查不到的实参回失败。
function f_installSwift(swiftCalls, responses) {
  mgr.t_defineUserCommand('swift', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '样例世界只装配了 swift 范围运行\n' }),
    i_run(argv, ctx, proc) {
      swiftCalls.push({ argv: [...argv], cwd: String(ctx?.options?.cwd ?? '') });
      const at = argv.indexOf('--filter');
      const arg = at >= 0 ? String(argv[at + 1] ?? '') : '';
      const hit = responses[arg] ?? { status: 1, stdout: '', stderr: `未装配的过滤实参：${arg}\n` };
      if (hit.stdout) proc.stdout.write(hit.stdout);
      if (hit.stderr) proc.stderr?.write(hit.stderr);
      proc.emit('exit', hit.status, null);
      proc.emit('close', hit.status, null);
    },
  });
}

// 条目用例文档：一张 code-ref-swift 卡（登记方法）。
const f_CASES_MD = [
  '# 测试用例',
  '',
  '### EXPECT-02 摘要行构成执行记录，通过单跑不误报零匹配',
  '',
  '##### SC-02 手动测试卡单跑认摘要行通过记录',
  '',
  '```code-ref-swift',
  JSON.stringify({ path: f_SWIFT_FILE, method: f_METHOD }),
  '```',
  '',
].join('\n');

// 装配共享入口：内存卷里播种 atb-swift-lint 依赖形态的 SwiftPM 包与条目（test-cases.md 含 Swift 引用卡），
// swift 边界在 setup 承接。
async function f_openLintestBoard(t, { swiftCalls, responses }) {
  const item = i_item(1, { docs: { 'test-cases.md': f_CASES_MD } });
  const f = await i_openBoard(t, i_boardData({
    items: [item],
    seed(fs) {
      fs.mkdirSync(`${i_PROJECT_ROOT}/Tests/LiteUITests`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, f_PACKAGE);
      fs.writeFileSync(`${i_PROJECT_ROOT}/${f_SWIFT_FILE}`, f_SWIFT_SOURCE);
    },
    setup() { f_installSwift(swiftCalls, responses); },
  }));
  return { f, itemId: item.id };
}

/**
 * 场景：SC-02 iOS xcodebuild 任务的摘要行通过记录应构成执行证据——退出码 0、stdout 只有
 * 「筛选用例 …：passed（任务 …，显示名 …）」摘要行（无 ✔/✘ 逐条行，插件 digestLines 真实格式）时，
 * 条目测试卡单方法运行应判通过，不得按「零匹配不假通过」误报失败（修复前 i_swiftRangeExecuted
 * 认不出摘要行形态 → 断言红灯）。
 * 输入：【文件】f_PACKAGE 清单、f_SWIFT_FILE 内 struct LiteFolderPickerTests 带展示名登记方法；
 * 【接口】POST /api/testing/case-run 单跑登记方法（页面「运行」同一接口）；【命令】swift 装配为
 * 上述摘要行通过输出（退出码 0）。
 * 预期：单跑判通过（下列各项逐条成立）。预期 1：passed 为 true（修复前误判零匹配 → 断言红灯）；
 * 预期 2（基线）：恰一次 swift 调用，argv 为插件范围入口字面量实参、cwd 为项目根。
 * 单号：BUG-20261225-010（EXPECT-02）。
 */
test('SC-02 手动测试卡单跑认摘要行通过记录', async function testCardRunRecognizesDigestPassRecord(t) {
  const swiftCalls = [];
  const { f } = await f_openLintestBoard(t, {
    swiftCalls,
    responses: { [f_FILTER_ARG]: { status: 0, stdout: f_DIGEST_PASS_STDOUT, stderr: f_BUILD_STDERR } },
  });
  // 输入：单用例运行入口直调 Swift 文件（与页面「运行」同一接口）
  const r = await f.environment.http.request('POST', `/api/testing/case-run${f_PROJECT_Q}`, { path: f_SWIFT_FILE, method: f_METHOD });
  assert.equal(r.status, 200, `Swift 用例应可运行：${JSON.stringify(r.json)}`);
  // 预期 1：摘要行通过记录构成执行证据，退出码 0 判通过（修复前认不出摘要行 → 零匹配不假通过 → 断言红灯）
  assert.equal(r.json.passed, true, `摘要行「筛选用例 …：passed」应构成执行记录并判通过：${JSON.stringify(r.json)}`);
  // 预期 2（基线）：恰一次 swift 调用，argv 为插件范围入口字面量实参、在项目根执行
  assert.equal(swiftCalls.length, 1, `应恰一次 swift 调用：${JSON.stringify(swiftCalls)}`);
  assert.deepEqual(swiftCalls[0].argv, ['package', '--disable-sandbox', 'atb-lintest', '--filter', f_FILTER_ARG], `单跑应经插件范围入口：${JSON.stringify(swiftCalls[0].argv)}`);
  assert.equal(swiftCalls[0].cwd, i_PROJECT_ROOT, `范围执行应在项目根执行：${swiftCalls[0].cwd}`);
});
