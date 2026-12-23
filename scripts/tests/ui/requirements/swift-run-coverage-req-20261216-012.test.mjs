// REQ-20261216-012 统一接入 ATB 各测试场景的 Swift V1/V2 执行与覆盖率：本文件 3 个红灯用例 + 1 个
// 护栏用例（不登记），入口为真实页面与生产前后端（lite 链：lite-board 装配 + /api/testing/case-run、
// /api/testing/case-coverage 真实路由）。覆盖面：条目测试卡的单方法运行与「运行整个文件」在 Swift V2
// 项目按插件范围入口执行（SC-05）；条目覆盖率对 code-ref-swift 引用按 V1 生成并读取同轮产物（SC-08）；
// 产物缺失时以可定位错误结束、不产生通过记录（SC-09）；V2 覆盖率走插件覆盖率入口（SC-10）；
// V1 手动运行保持 swift test --filter（护栏）。
// swift / xcrun 在外部命令边界装配输出与退出码（覆盖率命令边界内写入同轮 .xcresult 产物），
// 命令账本（argv、cwd）作路由观测面；引用解析、命令构造、产物读取、报告生成为 ATB 真实实现。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import fs from 'litenvi-node/lite-fs.mjs';
import { i_item, i_openBoard, i_boardData, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';

const f_TARGET = 'ATBSwiftLintTests';
// 样例方法的包裹 suite 类型名（BUG-20261221-011 起实参带链：目标.suite/方法）。
const f_SUITE = 'ExampleTests';
const f_SWIFT_FILE = 'Tests/ExampleTests.swift';
const f_PROJECT_Q = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;

// 清单变体：普通 SwiftPM 包（V1）、声明 litenvi-swift（V1）、两依赖齐备（V2）。
const f_PACKAGE_PLAIN = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    targets: [',
  `        .testTarget(name: "${f_TARGET}", dependencies: [], path: "Tests")`,
  '    ]',
  ')',
].join('\n');
const f_PACKAGE_LITENVI = f_PACKAGE_PLAIN.replace(
  '    targets: [',
  '    dependencies: [\n        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")\n    ],\n    targets: [',
);
const f_PACKAGE_BOTH = f_PACKAGE_LITENVI.replace(
  '        .testTarget(',
  '        .plugin(name: "ATBLintest", capability: .command(intent: .custom(verb: "atb-lintest", description: "运行测试和静态检查"))),\n        .testTarget(',
);

// 条目用例文档：一张 code-ref-swift 卡（testSave）；覆盖率按该引用定位运行范围。
const f_CASES_MD = [
  '# 测试用例',
  '',
  '### SPEC-01 Swift 用例可运行与覆盖率',
  '',
  '##### SC-01 Swift 卡单跑、整文件与覆盖率',
  '',
  '```code-ref-swift',
  JSON.stringify({ path: f_SWIFT_FILE, method: 'testSave' }),
  '```',
  '',
].join('\n');

// Swift 测试文件夹具（方法带紧邻注释）。
const f_SWIFT_SOURCE = [
  'struct ExampleTests {',
  '    /// 保存用例',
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

// swift test 通过响应（✔ 执行记录 + 退出码 0）。
function f_passOutput(methods) {
  return methods.map((method) => `✔ Test ${method} passed after 0.001 seconds\n`).join('')
    + `✔ Test run with ${methods.length} test passed after 0.001 seconds\n`;
}

// swift 命令替身（手动运行用）：记录每次调用（argv、cwd），按 --filter 实参查表回输出与退出码。
function f_installSwiftRun(calls, responses) {
  mgr.t_defineUserCommand('swift', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '样例世界只装配了 swift test --filter\n' }),
    i_run(argv, ctx, proc) {
      calls.push({ argv: [...argv], cwd: String(ctx?.options?.cwd ?? '') });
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

// swift 与 xcrun 命令替身（覆盖率用）：覆盖率命令（V1 swift test --enable-code-coverage / V2
// swift package --disable-sandbox atb-lintest --enable-code-coverage）在边界内写入同轮 .xcresult
// 产物（writeArtifact=false 时不写，模拟产物缺失）；xcrun xccov 回覆盖率表。
function f_installCoverage(calls, { packageKind = 'litenvi', writeArtifact = true } = {}) {
  mgr.t_defineUserCommand('swift', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '样例世界只装配了 swift 覆盖率命令\n' }),
    i_run(argv, ctx, proc) {
      calls.push({ argv: [...argv], cwd: String(ctx?.options?.cwd ?? '') });
      const isV1Coverage = argv[0] === 'test' && argv.includes('--enable-code-coverage');
      const isV2Coverage = argv[0] === 'package' && argv.includes('atb-lintest') && argv.includes('--enable-code-coverage');
      const expected = packageKind === 'both' ? isV2Coverage : isV1Coverage;
      if (expected) {
        if (writeArtifact) {
          fs.mkdirSync(`${i_PROJECT_ROOT}/.build`, { recursive: true });
          fs.writeFileSync(`${i_PROJECT_ROOT}/.build/demo.xcresult`, '样例同轮覆盖率产物');
        }
        proc.stdout.write("Test Suite 'All tests' started\n✔ Test testSave passed after 0.001 seconds\n✔ Test run with 1 test passed after 0.001 seconds\n");
        proc.emit('exit', 0, null);
        proc.emit('close', 0, null);
        return;
      }
      proc.stderr?.write('样例世界只装配了本模式对应的 swift 覆盖率命令\n');
      proc.emit('exit', 1, null);
      proc.emit('close', 1, null);
    },
  });
  mgr.t_defineUserCommand('xcrun', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '样例世界只装配了 xcrun xccov\n' }),
    i_run(argv, ctx, proc) {
      calls.push({ argv: [...argv], cwd: String(ctx?.options?.cwd ?? '') });
      if (argv[0] === 'xccov') {
        proc.stdout.write('ExampleTests.swift:\n  9/10 (90.00%)\n');
        proc.emit('exit', 0, null);
        proc.emit('close', 0, null);
        return;
      }
      proc.stderr?.write('样例世界只装配了 xcrun xccov\n');
      proc.emit('exit', 1, null);
      proc.emit('close', 1, null);
    },
  });
}

// 装配共享入口：内存卷播种清单与条目（test-cases.md 含 Swift 引用），命令边界在 setup 里承接。
async function f_openSwiftBoard(t, { packageSwift, swiftCalls, responses = {}, coverage = null, seedExtras = () => {} }) {
  const item = i_item(1, { docs: { 'test-cases.md': f_CASES_MD } });
  const f = await i_openBoard(t, i_boardData({
    items: [item],
    seed(fs2) {
      fs2.mkdirSync(`${i_PROJECT_ROOT}/Tests`, { recursive: true });
      fs2.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, packageSwift);
      fs2.writeFileSync(`${i_PROJECT_ROOT}/${f_SWIFT_FILE}`, f_SWIFT_SOURCE);
      seedExtras(fs2);
    },
    setup() {
      if (coverage) f_installCoverage(swiftCalls, coverage);
      else f_installSwiftRun(swiftCalls, responses);
    },
  }));
  return { f, itemId: item.id };
}

/**
 * 场景：SC-05 Swift V2 项目的测试卡单方法运行与「运行整个文件」按插件范围入口执行。
 * 输入：【文件】清单同时声明 litenvi-swift 与 atb-lintest 插件的 SwiftPM 项目、Tests/ExampleTests.swift
 * 含 testSave / testDelete；【接口】POST /api/testing/case-run 单跑 testSave、再整文件运行（页面
 * 「运行」同一接口）；【命令】两个方法的范围实参均装配为通过。
 * 预期：单跑与整文件都按插件范围入口执行（下列各项逐条成立）。
 * 预期 1：单跑完成且 swift 调用为 swift package --disable-sandbox atb-lintest --filter
 * ATBSwiftLintTests.testSave（修复前固定 swift test --filter → 断言红灯）；预期 2：整文件对两个方法
 * 各发起一条插件范围入口调用；预期 3：两次运行均在项目根执行。
 * 单号：REQ-20261216-012（SPEC-03）。
 */
test('SC-05 V2 项目手动运行按插件范围入口执行', async function testManualSwiftV2RunUsesRangeEntry(t) {
  const swiftCalls = [];
  const pass = { status: 0, stdout: f_passOutput(['testSave']) };
  const passDel = { status: 0, stdout: f_passOutput(['testSave', 'testDelete']) };
  const { f, itemId } = await f_openSwiftBoard(t, {
    packageSwift: f_PACKAGE_BOTH,
    swiftCalls,
    responses: { [`${f_TARGET}.${f_SUITE}/testSave`]: pass, [`${f_TARGET}.${f_SUITE}/testDelete`]: passDel },
  });
  // 输入：单跑 testSave
  const single = await f.environment.http.request('POST', `/api/testing/case-run${f_PROJECT_Q}`, { path: f_SWIFT_FILE, method: 'testSave' });
  assert.equal(single.status, 200, `单跑应完成：${JSON.stringify(single.json)}`);
  // 预期 1：V2 项目走插件范围入口（修复前固定 swift test --filter → 断言红灯）。
  // BUG-20261221-011 起登记方法在 struct ExampleTests 内，实参带 suite 链（目标.suite/方法）。
  const rangeCalls = swiftCalls.filter((c) => c.argv[0] === 'package' && c.argv.includes('atb-lintest'));
  assert.ok(rangeCalls.length >= 1, `V2 单跑应经 swift package atb-lintest 执行：${JSON.stringify(swiftCalls)}`);
  assert.ok(rangeCalls[0].argv.includes('--filter') && rangeCalls[0].argv.includes(`${f_TARGET}.${f_SUITE}/testSave`), `范围实参应为「目标.suite/方法」字面量：${JSON.stringify(rangeCalls[0].argv)}`);
  // 输入：整文件运行
  const whole = await f.environment.http.request('POST', `/api/testing/case-run${f_PROJECT_Q}`, { path: f_SWIFT_FILE, method: 'testSave', wholeFile: true });
  // 预期 2：整文件对两个方法各发起一条范围调用
  assert.equal(whole.status, 200, `整文件运行应完成：${JSON.stringify(whole.json)}`);
  const rangeArgs = swiftCalls
    .filter((c) => c.argv[0] === 'package' && c.argv.includes('atb-lintest') && c.argv.includes('--filter'))
    .map((c) => c.argv[c.argv.indexOf('--filter') + 1]);
  assert.ok(rangeArgs.includes(`${f_TARGET}.${f_SUITE}/testDelete`), `整文件应对 testDelete 发起范围执行：${JSON.stringify(swiftCalls)}`);
  // 预期 3：均在项目根执行
  assert.ok(swiftCalls.every((c) => c.cwd === i_PROJECT_ROOT), `swift 命令应在项目根执行：${JSON.stringify(swiftCalls.map((c) => c.cwd))}`);
});

/**
 * 场景：V1 项目手动运行保持 swift test --filter（护栏用例，不登记）。
 * 输入：【文件】只声明 litenvi-swift 的清单；【接口】POST /api/testing/case-run 单跑 testSave；
 * 【命令】该过滤实参装配为通过。
 * 预期：运行通过，swift 调用为 swift test --filter ATBSwiftLintTests.testSave 字面量、项目根执行。
 * 单号：REQ-20261216-012（SPEC-03 对照）。
 */
test('SC-GUARD-01 V1 项目手动运行保持 swift test', async function testManualSwiftV1RunKeepsSwiftTest(t) {
  const swiftCalls = [];
  const { f } = await f_openSwiftBoard(t, {
    packageSwift: f_PACKAGE_LITENVI,
    swiftCalls,
    responses: { [`${f_TARGET}.${f_SUITE}/testSave`]: { status: 0, stdout: f_passOutput(['testSave']) } },
  });
  const r = await f.environment.http.request('POST', `/api/testing/case-run${f_PROJECT_Q}`, { path: f_SWIFT_FILE, method: 'testSave' });
  assert.equal(r.status, 200, `V1 单跑应完成：${JSON.stringify(r.json)}`);
  assert.equal(r.json.passed, true, `V1 单跑应通过：${JSON.stringify(r.json)}`);
  // BUG-20261221-011 起登记方法在 struct ExampleTests 内，实参带 suite 链（目标.suite/方法）
  assert.deepEqual(swiftCalls[0]?.argv, ['test', '--filter', `${f_TARGET}.${f_SUITE}/testSave`], `V1 应保持 swift test --filter 带链字面量实参：${JSON.stringify(swiftCalls)}`);
  assert.equal(swiftCalls[0]?.cwd, i_PROJECT_ROOT, 'V1 单跑应在项目根执行');
});

/**
 * 场景：SC-08 条目覆盖率对 code-ref-swift 引用按 V1 生成并读取同轮产物。
 * 输入：【文件】只声明 litenvi-swift 的清单、条目 test-cases.md 登记 Swift 引用；【接口】POST
 * /api/testing/case-coverage；【命令】swift test --enable-code-coverage 通过并在边界写入同轮
 * .build/demo.xcresult，xcrun xccov 回覆盖率表。
 * 预期：按 V1 生成覆盖率并读取同轮产物（下列各项逐条成立）。
 * 预期 1：覆盖率生成成功（修复前 400「没有 code-ref-js 引用」→ 断言红灯）；预期 2：按 V1 发起
 * swift test --enable-code-coverage 并经 xcrun xccov 读取产物；预期 3：coverage-report.md 落盘且
 * 记录真实命令与登记用例。
 * 单号：REQ-20261216-012（SPEC-09）。
 */
test('SC-08 条目覆盖率按 V1 生成并读取同轮产物', async function testItemCoverageUsesSwiftRunner(t) {
  const swiftCalls = [];
  const { f, itemId } = await f_openSwiftBoard(t, {
    packageSwift: f_PACKAGE_LITENVI,
    swiftCalls,
    coverage: { packageKind: 'litenvi', writeArtifact: true },
  });
  const r = await f.environment.http.request('POST', `/api/testing/case-coverage${f_PROJECT_Q}`, { item: itemId });
  // 预期 1：Swift 引用可生成覆盖率（修复前 400「没有 code-ref-js 引用」→ 断言红灯）
  assert.equal(r.status, 200, `Swift 条目覆盖率应可生成：${JSON.stringify(r.json)}`);
  // 预期 2：按 V1 发起覆盖率命令并读取同轮产物
  const cov = swiftCalls.filter((c) => c.argv[0] === 'test' && c.argv.includes('--enable-code-coverage'));
  assert.ok(cov.length >= 1, `应发起 swift test --enable-code-coverage：${JSON.stringify(swiftCalls)}`);
  assert.equal(cov[0].cwd, i_PROJECT_ROOT, '覆盖率命令应在项目根执行');
  assert.ok(swiftCalls.some((c) => c.argv[0] === 'xccov'), `应经 xcrun xccov 读取同轮产物：${JSON.stringify(swiftCalls)}`);
  // 预期 3：报告落盘且记录真实命令与登记用例
  const report = f.environment.fs.readTextFile(`${i_BOARD_ROOT}/data/requirements/${itemId}/coverage-report.md`);
  assert.match(report, /swift test --enable-code-coverage/, `报告应记录真实执行命令：\n${report.slice(0, 400)}`);
  assert.match(report, /testSave/, `报告用例统计应含登记用例：\n${report.slice(0, 400)}`);
});

/**
 * 场景：SC-09 覆盖率产物缺失时以可定位错误结束，不产生通过记录。
 * 输入：【文件】同 SC-08 的 V1 项目与条目；【命令】swift test --enable-code-coverage 通过但边界
 * 不写产物（模拟同轮产物缺失）；【接口】POST /api/testing/case-coverage。
 * 预期：产物缺失时以可定位错误结束且不产生通过记录（下列各项逐条成立）。
 * 预期 1：运行以错误结束且错误指明覆盖率产物（修复前错误只提 code-ref-js、与产物无关 → 断言红灯）；
 * 预期 2：不生成 coverage-report.md（不产生通过记录）。
 * 单号：REQ-20261216-012（SPEC-09）。
 */
test('SC-09 产物缺失时覆盖率以可定位错误结束', async function testCoverageRejectsMissingArtifacts(t) {
  const swiftCalls = [];
  const { f, itemId } = await f_openSwiftBoard(t, {
    packageSwift: f_PACKAGE_LITENVI,
    swiftCalls,
    coverage: { packageKind: 'litenvi', writeArtifact: false },
  });
  const r = await f.environment.http.request('POST', `/api/testing/case-coverage${f_PROJECT_Q}`, { item: itemId });
  // 预期 1：错误指明覆盖率产物（修复前错误为「没有 code-ref-js 引用，无法确定覆盖率运行范围」→ 断言红灯）
  assert.equal(r.status, 400, `产物缺失应拒绝：${JSON.stringify(r.json)}`);
  assert.match(String(r.json.error), /产物/, `错误应指明覆盖率产物：${r.json.error}`);
  // 预期 2：不生成报告文件（不产生通过记录）
  let exists = true;
  try { f.environment.fs.readTextFile(`${i_BOARD_ROOT}/data/requirements/${itemId}/coverage-report.md`); } catch { exists = false; }
  assert.equal(exists, false, '产物缺失不得生成覆盖率报告');
});

/**
 * 场景：SC-10 V2 项目条目覆盖率走插件覆盖率入口。
 * 输入：【文件】两依赖齐备的清单；【接口】POST /api/testing/case-coverage；【命令】swift package
 * --disable-sandbox atb-lintest --enable-code-coverage 通过并输出插件覆盖率数据。
 * 预期：V2 项目覆盖率走插件覆盖率入口（下列各项逐条成立）。
 * 预期 1：覆盖率生成成功（修复前 400「没有 code-ref-js 引用」→ 断言红灯）；预期 2：按 V2 发起
 * 插件覆盖率命令（项目根）且不执行 swift test。
 * 单号：REQ-20261216-012（SPEC-09）。
 */
test('SC-10 V2 项目覆盖率走插件覆盖率入口', async function testItemCoverageV2UsesPluginCoverage(t) {
  const swiftCalls = [];
  const { f, itemId } = await f_openSwiftBoard(t, {
    packageSwift: f_PACKAGE_BOTH,
    swiftCalls,
    coverage: { packageKind: 'both', writeArtifact: true },
  });
  const r = await f.environment.http.request('POST', `/api/testing/case-coverage${f_PROJECT_Q}`, { item: itemId });
  // 预期 1：覆盖率生成成功（修复前 400「没有 code-ref-js 引用」→ 断言红灯）
  assert.equal(r.status, 200, `V2 条目覆盖率应可生成：${JSON.stringify(r.json)}`);
  // 预期 2：按 V2 发起插件覆盖率命令
  const cov = swiftCalls.filter((c) => c.argv[0] === 'package' && c.argv.includes('atb-lintest') && c.argv.includes('--enable-code-coverage'));
  assert.ok(cov.length >= 1, `V2 应经 swift package atb-lintest --enable-code-coverage 生成覆盖率：${JSON.stringify(swiftCalls)}`);
  assert.equal(cov[0].cwd, i_PROJECT_ROOT, '插件覆盖率命令应在项目根执行');
  assert.equal(swiftCalls.filter((c) => c.argv[0] === 'test').length, 0, `V2 项目不得再执行 swift test：${JSON.stringify(swiftCalls)}`);
});
