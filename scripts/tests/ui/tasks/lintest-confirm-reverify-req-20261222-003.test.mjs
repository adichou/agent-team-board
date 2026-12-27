// REQ-20261222-003 ATB 通过 atb-lintest 统一执行和核验 Swift 范围测试（待人工确认重新核验场景，
// SC-04 / SC-05）：已接入判定扩展后，Package.swift 声明 atb-swift-lint 依赖的项目（litenvi-swift 现场
// 形态）的挂起确认重新核验经插件范围入口执行（SC-04，修复前误判 V1 走裸 swift test --filter）；
// 重新核验入口补齐零匹配拦截——该次执行结果没有任何用例执行记录时不得按通过写回复核记录
//（SC-05，修复前只看退出码）。
// 入口为真实页面与生产前后端（lite 链：lite-board 装配 + 开发确认种子 + 「重新核验」真实按钮 →
// /api/confirms/<ID>/verify 异步任务）；swift 在外部命令边界装配输出与退出码，命令账本（argv、cwd）
// 作路由观测面。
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

// atb-swift-lint 依赖形态的清单（SC-04 观测对象）：声明 atb-lintest 命令插件的本地目录依赖，
// 无 .plugin 挂载、无 litenvi-swift 依赖——修复前 i_swiftModeOf 误判 V1 的真实清单形态（SPEC-01）。
const f_PACKAGE_LINTEST_DEP = [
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

// 既有 V2 双要素清单（SC-05 观测对象）：litenvi-swift 依赖 + .plugin atb-lintest——在现行已判定 V2 的
// 形态上隔离观察零匹配拦截，不与判定扩展混杂。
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

const f_SWIFT_SOURCE = [
  'struct ExampleTests {',
  '    /// 场景：REQ-20261222-003 样例 Swift 用例，供引用定位。',
  '    /// 输入：必然通过的断言（运行响应经命令边界装配）。',
  '    /// 预期：重新核验按所用形态范围入口真实执行。',
  '    /// 单号：REQ-20261222-003。',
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
async function f_openConfirmWorld(t, { packageSwift, swiftCalls, responses, swiftFile = f_SWIFT_FILE }) {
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
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/${swiftFile}`, f_SWIFT_SOURCE);
      const added = env.git.i_run(['add', '--', swiftFile]);
      const committed = env.git.i_run(['commit', '-m', `feat: 涉及 Swift 用例 ${i_CONFIRM_ID}`]);
      assert.equal(added.status, 0, `涉及 Swift 文件应成功暂存：${added.stderr || added.stdout}`);
      assert.equal(committed.status, 0, `涉及 Swift 文件应以含单号消息入库：${committed.stderr || committed.stdout}`);
      f_installSwift(swiftCalls, responses);
    },
  });
  return { f, itemId: item.id };
}

/**
 * 场景：SC-04 atb-swift-lint 依赖形态项目的挂起确认重新核验经插件范围入口执行本单涉及的 Swift 目标
 * （修复前误判 V1 走裸 swift test --filter → 断言红灯）。
 * 输入：【文件】f_PACKAGE_LINTEST_DEP 清单、Tests/ExampleTests/ExampleTests.swift 以含单号消息入库、
 * 任务设置 testDirs 声明 Tests；【界面】任务页确认卡点「重新核验」；【命令】目标过滤实参装配为通过
 * （✔ 记录 + 退出码 0）。
 * 预期：SC-04 确认重新核验对 atb-swift-lint 依赖项目走插件范围入口（下列各项逐条成立）。
 * 预期 1（基线）：核验任务完成且核验测试结论为通过；预期 2：swift 调用为已接入形态
 * swift package --disable-sandbox atb-lintest --filter ExampleTests，在项目根执行。
 * 单号：REQ-20261222-003（SPEC-04）。
 */
test('SC-04 确认重新核验对 atb-swift-lint 依赖项目走插件范围入口', async function testConfirmReverifyRoutesPluginEntryForLintestDependency(t) {
  const swiftCalls = [];
  const { f } = await f_openConfirmWorld(t, {
    packageSwift: f_PACKAGE_LINTEST_DEP,
    swiftCalls,
    responses: { [f_TARGET]: { status: 0, stdout: `✔ Test testSave passed (0.001 seconds)\n✔ Test run finished\n`, stderr: '' } },
  });
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => f.requests('POST', f_VERIFY).length, { message: '重新核验请求应已发出' }).toBe(1);
  await expect.poll(() => i_confirmTaskRecord(f)?.status, { timeout: 20_000, message: '核验任务应落定' }).toBe('done');
  const record = i_confirmTaskRecord(f);
  // 预期 1（基线）：核验完成且测试结论为通过
  assert.equal(record?.result?.test?.ok, true, `装配基线：核验测试应通过：${JSON.stringify(record?.result)?.slice(0, 400)}`);
  // 预期 2：经已接入形态插件范围入口执行本单涉及的 Swift 目标（修复前误判 V1 → 断言红灯）
  const rangeCalls = swiftCalls.filter((c) => c.argv[0] === 'package' && c.argv.includes('atb-lintest') && c.argv.includes('--filter'));
  assert.ok(rangeCalls.length >= 1, `已接入项目重新核验应经 swift package atb-lintest --filter 执行（修复前误判 V1），实际账本 ${JSON.stringify(swiftCalls)}`);
  assert.ok(rangeCalls[0].argv.includes(f_TARGET), `范围实参应限定本单涉及的测试目标：${JSON.stringify(rangeCalls[0].argv)}`);
  assert.equal(rangeCalls[0].cwd, i_PROJECT_ROOT, '重新核验命令应在项目根执行');
});

/**
 * 场景：SC-05 重新核验的 swift 目标执行退出码 0 但输出没有任何用例执行记录（零匹配）时，核验测试
 * 结论不得按通过写回（修复前只看退出码 → 断言红灯）。
 * 输入：【文件】既有 V2 双要素清单、涉及文件同 SC-04 入库；【界面】点「重新核验」；【命令】目标过滤
 * 实参装配为退出码 0、输出无任何用例记录。
 * 预期：核验任务完成且核验测试结论为不通过（零匹配拦截；修复前退出码 0 按通过写回 → 断言红灯）。
 * 单号：REQ-20261222-003（SPEC-04 零匹配拦截）。
 */
test('SC-05 重新核验零匹配不得按通过写回', async function testConfirmReverifyRejectsTargetZeroMatch(t) {
  const swiftCalls = [];
  const { f } = await f_openConfirmWorld(t, {
    packageSwift: f_PACKAGE_BOTH,
    swiftCalls,
    responses: { [f_TARGET]: { status: 0, stdout: 'Test run finished after 0.001 seconds\n', stderr: '' } },
  });
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => i_confirmTaskRecord(f)?.status, { timeout: 20_000, message: '核验任务应落定' }).toBe('done');
  const record = i_confirmTaskRecord(f);
  const rangeCalls = swiftCalls.filter((c) => c.argv.includes('--filter'));
  // 装配基线：目标范围执行已发起且退出码 0
  assert.ok(rangeCalls.length >= 1, `装配基线：重新核验应发起目标范围执行：${JSON.stringify(swiftCalls)}`);
  // 预期：退出码 0 但输出无用例执行记录（零匹配）时核验测试结论为不通过（修复前按通过写回 → 断言红灯）
  assert.equal(record?.result?.test?.ok, false, `零匹配时核验测试不得按通过写回（修复前只看退出码），实际 ${JSON.stringify(record?.result)?.slice(0, 400)}`);
});

/**
 * 场景：重新核验时 SwiftPM 测试文件目录与清单声明的测试目标不同名。
 * 输入：【文件】清单将 Tests 映射到 ATBSwiftLintTests，涉及 Tests/Plugin 下的 Swift 文件；【界面】点击重新核验。
 * 预期：插件按清单目标运行，任务记录保留通过结论。
 * 单号：BUG-20261223-005。
 */
test('SC-01 看板核验使用清单声明的测试目标', async function testConfirmReverifyUsesManifestTargetForCustomPath(t) {
  const target = 'ATBSwiftLintTests';
  const swiftCalls = [];
  // 输入：清单路径为 Tests，提交涉及其子目录 Plugin 中的测试文件。
  const { f } = await f_openConfirmWorld(t, {
    packageSwift: f_PACKAGE_LINTEST_DEP.replace(f_TARGET, target),
    swiftFile: 'Tests/Plugin/ATBLintestFilterTests.swift',
    swiftCalls,
    responses: { [target]: { status: 0, stdout: '✔ Test testSave passed (0.001 seconds)\n', stderr: '' } },
  });
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => i_confirmTaskRecord(f)?.status, { timeout: 20_000, message: '核验任务应落定' }).toBe('done');
  // 预期 1：按清单选择目标并在项目根运行。
  assert.deepEqual(swiftCalls, [{
    argv: ['package', '--disable-sandbox', 'atb-lintest', '--filter', target],
    cwd: i_PROJECT_ROOT,
  }], '重新核验应在项目根按 Package.swift 目标运行 Swift 插件');
  // 预期 2：独立核验记录保存通过结论。
  const record = i_confirmTaskRecord(f);
  assert.equal(record?.result?.test?.ok, true, `核验记录应为通过，实际 ${JSON.stringify(record?.result)}`);
});
