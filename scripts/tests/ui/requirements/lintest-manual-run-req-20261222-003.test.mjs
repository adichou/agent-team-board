// REQ-20261222-003 ATB 通过 atb-lintest 统一执行和核验 Swift 范围测试（手动测试场景，SC-03）：
// 已接入判定扩展后，Package.swift 声明 atb-swift-lint 依赖的项目（litenvi-swift / cam-media-man 现场
// 形态，无 .plugin 挂载、无 litenvi-swift 依赖）的条目测试卡单方法运行经插件范围入口
// （swift package --disable-sandbox atb-lintest --filter）执行，修复前误判 V1 走裸 swift test --filter。
// 入口为真实页面与生产前后端（lite 链：lite-board 装配 + /api/testing/case-run 真实路由，与页面
// 「运行」按钮同一接口）；swift 命令在外部命令边界装配输出与退出码，命令账本（argv、cwd）作路由观测面。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_item, i_openBoard, i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_TARGET = 'ExampleTests';
// 样例方法的包裹 suite 类型名（BUG-20261221-011 起实参带链：目标.suite/方法）。
const f_SUITE = 'ExampleTests';
const f_SWIFT_FILE = 'Tests/ExampleTests.swift';
const f_FILTER_ARG = `${f_TARGET}.${f_SUITE}/testSave`;
const f_PROJECT_Q = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;

// atb-swift-lint 依赖形态的最小 SwiftPM 包（atb-lintest 命令插件经依赖可用，无需 .plugin 挂载）：
// 单一测试 target、path 为 Tests，测试文件在其下——修复前 i_swiftModeOf 误判 V1 的真实清单形态。
const f_PACKAGE = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(path: "../atb-swift-lint")',
  '    ],',
  '    targets: [',
  `        .testTarget(name: "${f_TARGET}", dependencies: [], path: "Tests")`,
  '    ]',
  ')',
].join('\n');

// Swift 测试文件夹具：testSave 带紧邻注释供卡片源码展示与引用定位。
const f_SWIFT_SOURCE = [
  'struct ExampleTests {',
  '    /// 场景：REQ-20261222-003 样例 Swift 用例，供引用定位。',
  '    /// 输入：必然通过的断言（运行通过响应经命令边界装配）。',
  '    /// 预期：手动运行经所用形态范围入口真实执行。',
  '    /// 单号：REQ-20261222-003。',
  '    func testSave() {',
  '        #expect(Bool(true))',
  '    }',
  '',
  '    /// 删除用例',
  '    func testDelete() {',
  '        #expect(Bool(true))',
  '    }',
  '}',
  '',
].join('\n');

// 条目用例文档：一张 code-ref-swift 卡（testSave）。
const f_CASES_MD = [
  '# 测试用例',
  '',
  '### SPEC-03 看板手动测试按已接入形态执行',
  '',
  '##### SC-03 手动测试卡单跑经插件范围入口',
  '',
  '```code-ref-swift',
  JSON.stringify({ path: f_SWIFT_FILE, method: 'testSave' }),
  '```',
  '',
].join('\n');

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

// 装配共享入口：内存卷里播种 atb-swift-lint 依赖形态的 SwiftPM 包与条目（test-cases.md 含 Swift 引用卡），
// swift 边界在 setup 承接。
async function f_openLintestBoard(t, { swiftCalls, responses }) {
  const item = i_item(1, { docs: { 'test-cases.md': f_CASES_MD } });
  const f = await i_openBoard(t, i_boardData({
    items: [item],
    seed(fs) {
      fs.mkdirSync(`${i_PROJECT_ROOT}/Tests`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, f_PACKAGE);
      fs.writeFileSync(`${i_PROJECT_ROOT}/${f_SWIFT_FILE}`, f_SWIFT_SOURCE);
    },
    setup() { f_installSwift(swiftCalls, responses); },
  }));
  return { f, itemId: item.id };
}

/**
 * 场景：SC-03 atb-swift-lint 依赖形态项目的测试卡单方法运行经插件范围入口执行（修复前误判 V1 走
 * 裸 swift test --filter → 断言红灯）。
 * 输入：【文件】f_PACKAGE 清单、Tests/ExampleTests.swift 含 testSave；【接口】POST /api/testing/case-run
 * 单跑 testSave（页面「运行」同一接口）；【命令】swift 装配为该实参通过（✔ 记录 + 退出码 0）。
 * 预期：单跑经插件范围入口执行且通过（下列各项逐条成立）。
 * 预期 1（基线）：运行完成且通过；预期 2：swift 账本恰一次调用，argv 为已接入形态
 * swift package --disable-sandbox atb-lintest --filter「目标.suite/方法」字面量、cwd 为项目根。
 * 单号：REQ-20261222-003（SPEC-03）。
 */
test('SC-03 手动测试卡单跑走插件范围入口', async function testManualCardRunRoutesPluginEntryForLintestDependency(t) {
  const swiftCalls = [];
  const { f } = await f_openLintestBoard(t, {
    swiftCalls,
    responses: { [f_FILTER_ARG]: { status: 0, stdout: `✔ Test testSave passed (0.001 seconds)\n✔ Test run finished\n`, stderr: '' } },
  });
  // 输入：单用例运行入口直调 Swift 文件（与页面「运行」同一接口）
  const r = await f.environment.http.request('POST', `/api/testing/case-run${f_PROJECT_Q}`, { path: f_SWIFT_FILE, method: 'testSave' });
  // 预期 1（基线）：运行完成且通过（通过响应经命令边界装配）
  assert.equal(r.status, 200, `Swift 用例应可运行：${JSON.stringify(r.json)}`);
  assert.equal(r.json.passed, true, `装配基线：装配的通过响应应判通过：${JSON.stringify(r.json)}`);
  // 预期 2：恰一次 swift 调用，argv 为已接入形态字面量实参（修复前裸 swift test --filter → 断言红灯）
  assert.equal(swiftCalls.length, 1, `应恰一次 swift 调用：${JSON.stringify(swiftCalls)}`);
  assert.deepEqual(swiftCalls[0].argv, ['package', '--disable-sandbox', 'atb-lintest', '--filter', f_FILTER_ARG], `已接入项目手动运行应经插件范围入口（修复前误判 V1）：${JSON.stringify(swiftCalls[0].argv)}`);
  assert.equal(swiftCalls[0].cwd, i_PROJECT_ROOT, `范围执行应在项目根执行：${swiftCalls[0].cwd}`);
});
