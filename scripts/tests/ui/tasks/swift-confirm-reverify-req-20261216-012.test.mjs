// REQ-20261216-012 统一接入 ATB 各测试场景的 Swift V1/V2 执行与覆盖率：待人工确认的重新核验按模式
// 执行本单涉及的测试（SPEC-04）。入口为真实页面与生产前后端（lite 链：lite-board 装配 + 开发确认
// 种子 + 「重新核验」真实按钮 → /api/confirms/<ID>/verify 异步任务）；swift 在外部命令边界装配输出
// 与退出码，命令账本（argv、cwd）作路由观测面。覆盖面：两依赖齐备的 Swift V2 项目重新核验走插件
// 范围入口（SC-04，登记红灯）；V1 项目保持 swift test --filter（护栏，不登记）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_CONFIRM_ID, i_confirmTaskRecord, i_openConfirmation } from '../../lib/confirms-util.mjs';
import { i_seedDevelopConfirm } from '../../lib/confirm-data.mjs';

const f_TARGET = 'ExampleTests';
const f_SWIFT_FILE = 'Tests/ExampleTests/ExampleTests.swift';
const f_VERIFY = `/api/confirms/${i_CONFIRM_ID}/verify`;

// 两依赖齐备的清单（Swift V2 判定依据）：litenvi-swift 依赖 + atb-lintest 命令插件。
const f_PACKAGE_BOTH = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")',
  '    ],',
  '    targets: [',
  `        .testTarget(name: "${f_TARGET}", dependencies: [], path: "Tests")`,
  '        ,.plugin(name: "ATBLintest", capability: .command(intent: .custom(verb: "atb-lintest", description: "运行测试和静态检查")))',
  '    ]',
  ')',
].join('\n');

// 只声明 litenvi-swift 的清单（Swift V1）。
const f_PACKAGE_LITENVI = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")',
  '    ],',
  '    targets: [',
  `        .testTarget(name: "${f_TARGET}", dependencies: [], path: "Tests")`,
  '    ]',
  ')',
].join('\n');

const f_SWIFT_SOURCE = [
  'struct ExampleTests {',
  '    /// 保存用例',
  '    func testSave() {',
  '        #expect(Bool(true))',
  '    }',
  '}',
  '',
].join('\n');

// swift 命令替身：按 --filter 实参查表回输出与退出码；账本（argv、cwd）作路由观测面。
function f_installSwift(calls, responses) {
  mgr.t_defineUserCommand('swift', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '样例世界只装配了 swift 过滤运行\n' }),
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

// 装配开发确认世界：种子之外补清单、Swift 测试文件与任务设置 testDirs；涉及 Swift 文件以含单号
// 消息入库（核验范围的识别口径），swift 边界在 setup 承接。
async function f_openConfirmWorld(t, { packageSwift, swiftCalls, responses }) {
  const item = i_item(1, { docs: {} });
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) {
      i_seedDevelopConfirm(fs);
      fs.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, packageSwift);
      fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/runtime/tasks/settings.json`, JSON.stringify({ version: 1, testing: { testDirs: ['Tests'] } }));
    },
    setup(env) {
      // 涉及文件经环境面写入并对 Git 可见，再以含单号消息入库（核验范围识别口径）。
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/${f_SWIFT_FILE}`, f_SWIFT_SOURCE);
      const added = env.git.i_run(['add', '--', f_SWIFT_FILE]);
      const committed = env.git.i_run(['commit', '-m', `feat: 涉及 Swift 用例 ${i_CONFIRM_ID}`]);
      assert.equal(added.status, 0, `涉及 Swift 文件应成功暂存：${added.stderr || added.stdout}`);
      assert.equal(committed.status, 0, `涉及 Swift 文件应以含单号消息入库：${committed.stderr || committed.stdout}`);
      f_installSwift(swiftCalls, responses);
    },
  });
  return { f, itemId: item.id };
}

/**
 * 场景：SC-04 Swift V2 项目的挂起确认重新核验按插件范围入口执行本单涉及的测试。
 * 输入：【文件】两依赖齐备的清单、Tests/ExampleTests.swift 以含单号消息入库、任务设置 testDirs 声明
 * Tests；【界面】任务页确认卡点「重新核验」；【命令】目标过滤实参装配为通过。
 * 预期 1：核验任务完成且核验测试结论为通过；预期 2：swift 调用为 swift package --disable-sandbox
 * atb-lintest --filter ExampleTests（修复前固定 swift test --filter → 断言红灯）；预期 3：调用
 * 在项目根执行、恰一次（本单只涉及一个 Swift 目标）。
 * 单号：REQ-20261216-012（SPEC-04）。
 */
test('SC-04 确认重新核验按插件范围入口执行', async function testConfirmReverifyUsesModeEntry(t) {
  const swiftCalls = [];
  const { f } = await f_openConfirmWorld(t, {
    packageSwift: f_PACKAGE_BOTH,
    swiftCalls,
    responses: { [f_TARGET]: { status: 0, stdout: `✔ Test testSave passed after 0.001 seconds\n✔ Test run with 1 test passed after 0.001 seconds\n` } },
  });
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => f.requests('POST', f_VERIFY).length, { message: '重新核验请求应已发出' }).toBe(1);
  await expect.poll(() => i_confirmTaskRecord(f)?.status, { timeout: 20_000, message: '核验任务应落定' }).toBe('done');
  const record = i_confirmTaskRecord(f);
  // 预期 1：核验完成且测试结论为通过
  assert.equal(record?.result?.test?.ok, true, `核验测试应通过：${JSON.stringify(record?.result)?.slice(0, 400)}`);
  // 预期 2：经插件范围入口执行本单涉及的 Swift 目标（修复前固定 swift test --filter → 断言红灯）
  const rangeCalls = swiftCalls.filter((c) => c.argv[0] === 'package' && c.argv.includes('atb-lintest') && c.argv.includes('--filter'));
  assert.ok(rangeCalls.length >= 1, `V2 重新核验应经 swift package atb-lintest --filter 执行：${JSON.stringify(swiftCalls)}`);
  assert.ok(rangeCalls[0].argv.includes(f_TARGET), `范围实参应限定本单涉及的测试目标：${JSON.stringify(rangeCalls[0].argv)}`);
  // 预期 3：在项目根执行、恰一次
  assert.equal(rangeCalls.length, 1, `本单涉及一个目标应恰一次范围执行：${JSON.stringify(swiftCalls)}`);
  assert.equal(rangeCalls[0].cwd, i_PROJECT_ROOT, '重新核验命令应在项目根执行');
});

/**
 * 场景（护栏，不登记）：Swift V1 项目的确认重新核验保持 swift test --filter。
 * 输入：【文件】只声明 litenvi-swift 的清单，涉及文件同样入库；【界面】点「重新核验」；【命令】
 * 目标过滤实参装配为通过。
 * 预期：核验通过，swift 调用为 swift test --filter ExampleTests 字面量、项目根执行。
 * 单号：REQ-20261216-012（SPEC-04 对照）。
 */
test('SC-GUARD-02 V1 项目确认重新核验保持 swift test', async function testConfirmReverifyV1KeepsSwiftTest(t) {
  const swiftCalls = [];
  const { f } = await f_openConfirmWorld(t, {
    packageSwift: f_PACKAGE_LITENVI,
    swiftCalls,
    responses: { [f_TARGET]: { status: 0, stdout: `✔ Test testSave passed after 0.001 seconds\n✔ Test run with 1 test passed after 0.001 seconds\n` } },
  });
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => i_confirmTaskRecord(f)?.status, { timeout: 20_000, message: '核验任务应落定' }).toBe('done');
  const record = i_confirmTaskRecord(f);
  assert.equal(record?.result?.test?.ok, true, `V1 核验测试应通过：${JSON.stringify(record?.result)?.slice(0, 400)}`);
  assert.deepEqual(swiftCalls[0]?.argv, ['test', '--filter', f_TARGET], `V1 应保持 swift test --filter 目标实参：${JSON.stringify(swiftCalls)}`);
  assert.equal(swiftCalls[0]?.cwd, i_PROJECT_ROOT, 'V1 重新核验命令应在项目根执行');
});
