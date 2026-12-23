// BUG-20261215-019 用例：SwiftPM 项目条目的「代码检视」不再报错。本单登记用例（原 SC-01 / SC-02）
// 修复前的红灯点：覆盖率块只认 code-ref-js 引用，对只有 code-ref-swift 登记的 Swift 条目必然抛
// 「test-cases.md 中没有 code-ref-js 引用，无法确定覆盖率运行范围」。BUG-20261215-019 修复时的预期：
// 覆盖率生成识别 SwiftPM 项目，跳过并落盘「暂不支持」说明报告，接口返回明确跳过状态，不发起 Node 覆盖率运行。
// 修订（2026-12-17，REQ-20261216-012 SPEC-09 交回分析轮）：SPEC-09 让 SwiftPM 条目按受检模式走真实
// Swift 覆盖率通路（V1 swift test --enable-code-coverage + xcrun xccov），「暂不支持」跳过分支随之被
// 取代移除——两个用例的覆盖率预期按新行为修订为「走 Swift 覆盖率通路并生成真实覆盖率报告」；
// EXPECT-01（检视全程不报错、开发代码变更报告照常）与「不发起 Node 覆盖率运行」两条回归保留。
// 方法标识符沿用 BUG-20261215-019 的登记（其 test-cases.md 的 code-ref-js 引用不变），仅显示名与断言
// 按新行为修订；修订原因与登记见 REQ-20261216-012 的 test-cases.md 用例影响表（SC-13 / SC-14）。
// 入口为真实页面与生产前后端（lite 链：lite-board 装配 + /api/testing/case-report、
// /api/testing/case-coverage 真实路由）；node 命令账本作「不执行 Node 覆盖率运行」的独立观测面。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test'; // 仅用于等待就绪信号，决定性断言一律 node:assert
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_item, i_itemDirectory, i_openBoard, i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_PROJECT_Q = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;
const f_SWIFT_FILE = 'Tests/CheckTests/CheckTests.swift';

// SwiftPM 包夹具：项目根有 Package.swift（技术栈判定的唯一依据），测试 target 与用例文件真实存在；
// 清单基线版进种子提交，修订版（新增依赖声明）供本单提交。依赖为无关第三方 url，不含 litenvi-swift
// 与 atb-lintest——按 REQ-20261216-012 SPEC-01 判为 Swift V1，覆盖率走 V1 通路。
const f_PACKAGE_SWIFT = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    targets: [',
  '        .testTarget(name: "CheckTests", dependencies: [], path: "Tests")',
  '    ]',
  ')',
].join('\n');
const f_PACKAGE_SWIFT_AFTER = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(url: "https://example.com/CheckKit.git", from: "1.0.0"),',
  '    ],',
  '    targets: [',
  '        .testTarget(name: "CheckTests", dependencies: [], path: "Tests")',
  '    ]',
  ')',
].join('\n');

// Swift 测试文件夹具：两个 @Test 用例方法（test 前缀命名）；基线版进种子提交，修订版供本单提交。
const f_SWIFT_SOURCE = [
  'import Testing',
  '',
  'struct CheckTests {',
  '    @Test func testRuns() {',
  '        #expect(Bool(true))',
  '    }',
  '}',
  '',
].join('\n');
const f_SWIFT_SOURCE_AFTER = [
  'import Testing',
  '',
  'struct CheckTests {',
  '    @Test func testRuns() {',
  '        #expect(Bool(true))',
  '    }',
  '',
  '    @Test func testValidate() {',
  '        #expect(Bool(true))',
  '    }',
  '}',
  '',
].join('\n');

// 条目用例文档：只有 code-ref-swift 登记卡（Swift 条目按登记规范的真实形态，没有 code-ref-js）。
const f_CASES_MD = [
  '# 测试用例',
  '',
  '### EXPECT-01 Swift 用例可运行',
  '',
  '##### SC-01 Swift 卡单跑',
  '',
  '```code-ref-swift',
  JSON.stringify({ path: f_SWIFT_FILE, method: 'testRuns' }),
  '```',
  '',
].join('\n');

// 私有：读可能不存在的观测文件（显式预期失败流程）——缺失返回空串，由断言决定红灯。
function f_readOptional(f, filePath) {
  try {
    return f.environment.fs.readTextFile(filePath);
  } catch {
    return '';
  }
}

// node 命令账本：记录 node --test 调用（「不发起 Node 覆盖率运行」的观测面）；一律透传不替换输出。
// 返回撤销函数供用例收尾。
function f_installNodeLedger(nodeCalls) {
  const entry = mgr.command('node');
  entry.t_onRun(async (call) => {
    if (call.argv.includes('--test')) nodeCalls.push([...call.argv]);
    return undefined; // 透传：真实（内存世界默认）行为不受本账本影响
  });
  return () => entry.t_onRun(null);
}

// swift 与 xcrun 命令替身（修订后的 Swift 覆盖率通路，REQ-20261216-012 SPEC-09）：V1 覆盖率命令
// swift test --enable-code-coverage 在边界内写入同轮 .build/demo.xcresult 产物并输出 testRuns 的
// ✔ 执行记录；xcrun xccov view --report 回真实形态的覆盖率表。记录每次调用（argv、cwd）供断言
// 路由与执行位置；未装配的命令形态按失败回，不冒充通过。
function f_installCoverage(swiftCalls) {
  mgr.t_defineUserCommand('swift', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '样例世界只装配了 swift 覆盖率命令\n' }),
    i_run(argv, ctx, proc) {
      swiftCalls.push({ argv: [...argv], cwd: String(ctx?.options?.cwd ?? '') });
      if (argv[0] === 'test' && argv.includes('--enable-code-coverage')) {
        liteFs.mkdirSync(`${i_PROJECT_ROOT}/.build`, { recursive: true });
        liteFs.writeFileSync(`${i_PROJECT_ROOT}/.build/demo.xcresult`, '样例同轮覆盖率产物');
        proc.stdout.write("Test Suite 'All tests' started\n✔ Test testRuns passed after 0.001 seconds\n✔ Test run with 1 test passed after 0.001 seconds\n");
        proc.emit('exit', 0, null);
        proc.emit('close', 0, null);
        return;
      }
      proc.stderr?.write('样例世界只装配了 swift test --enable-code-coverage\n');
      proc.emit('exit', 1, null);
      proc.emit('close', 1, null);
    },
  });
  mgr.t_defineUserCommand('xcrun', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '样例世界只装配了 xcrun xccov\n' }),
    i_run(argv, ctx, proc) {
      swiftCalls.push({ argv: [...argv], cwd: String(ctx?.options?.cwd ?? '') });
      if (argv[0] === 'xccov') {
        proc.stdout.write('CheckTests.swift:\n  9/10 (90.00%)\n');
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

// 装配共享入口：内存卷播种 SwiftPM 项目与条目（test-cases.md 只有 Swift 登记卡），一笔含单号
// 提交让开发代码变更块有真实关联提交；swift / xcrun 边界在 setup 里承接覆盖率通路。返回条目、
// node 账本撤销函数与 swift 调用账本。
async function f_openSwiftBoard(t, nodeCalls) {
  const item = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-15T00:00:00.000Z', docs: { 'test-cases.md': f_CASES_MD } });
  const swiftCalls = [];
  const f = await i_openBoard(t, i_boardData({
    items: [item],
    seed(volume) {
      volume.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, f_PACKAGE_SWIFT);
      volume.mkdirSync(path.dirname(`${i_PROJECT_ROOT}/${f_SWIFT_FILE}`), { recursive: true });
      volume.writeFileSync(`${i_PROJECT_ROOT}/${f_SWIFT_FILE}`, f_SWIFT_SOURCE);
    },
    setup() {
      f_installCoverage(swiftCalls);
    },
  }));
  t.after(f_installNodeLedger(nodeCalls));
  // 输入事实：一笔含单号提交（开发代码变更块的关联提交来源）——基线文件已在种子提交里，开栏后
  // 写修订版再提交，Package.swift 增依赖声明、测试文件新增用例方法，两文件同笔入库。
  const root = `${i_PROJECT_ROOT}/`;
  liteFs.writeFileSync(`${root}Package.swift`, f_PACKAGE_SWIFT_AFTER);
  liteFs.writeFileSync(`${root}${f_SWIFT_FILE}`, f_SWIFT_SOURCE_AFTER);
  const git = f.environment.git;
  const staged = git.i_run(['add', '--', 'Package.swift', f_SWIFT_FILE]);
  assert.equal(staged.status, 0, `暂存应成功：${staged.stderr}`);
  const committed = git.i_run(['commit', '-m', `feat: Swift 检视说明演示 ${item.id}`]);
  assert.equal(committed.status, 0, `提交应成功：${committed.stderr}`);
  return { f, item, swiftCalls };
}

/**
 * 场景：SwiftPM 项目条目从基本信息「代码检视」按钮生成检视报告（真实页面 + case-report 生产路由），
 * 覆盖率按 Swift 通路生成（REQ-20261216-012 SPEC-09 修订后的预期，取代原「暂不支持」跳过说明）。
 * 输入：【文件】项目根 Package.swift + Tests/CheckTests/CheckTests.swift（两个 @Test 方法）；
 * 【Git】一笔含单号提交入库两文件；【条目】test-cases.md 只有 code-ref-swift 登记卡；【命令】V1
 * 覆盖率命令装配为通过并写入同轮 .xcresult，xcrun xccov 回覆盖率表；【界面】切「开发中」档打开
 * 条目，点基本信息「代码检视」等生成结束。
 * 预期：检视报告照常生成且覆盖率块为真实 Swift 覆盖率（下列各项逐条成立）。
 * 预期 1：无错误提示（BUG-20261215-019 修复前弹「覆盖率生成失败：…code-ref-js…」）；预期 2：开发
 * 代码变更报告照常落盘且含本单关联提交；预期 3：覆盖率报告落盘且为真实 Swift 覆盖率报告（记录
 * 执行命令 swift test --enable-code-coverage 与登记用例 testRuns，不再停留「暂不支持」说明）；
 * 预期 4：摘要区覆盖率块显示覆盖率报告内容、不停留「尚未生成」空态；预期 5：Node 覆盖率运行未
 * 发起（node --test 账本零条）。
 * 单号：REQ-20261216-012（SPEC-09；原登记 BUG-20261215-019 EXPECT-01 / EXPECT-02）。
 */
test('SC-13 Swift 项目点「代码检视」不报错且覆盖率块给出 Swift 覆盖率结果', async function testSwiftReviewSkipsCoverageWithoutError(t) {
  const nodeCalls = [];
  const { f, item } = await f_openSwiftBoard(t, nodeCalls);
  // 输入：打开条目详情，点基本信息「代码检视」，等生成结束（按钮恢复 + 摘要区出现报告行）。
  await i_lane(f, 'developing');
  await i_openItem(f, item.id);
  const button = f.page.locator('#drawer [data-report-gen]');
  await button.click();
  await expect(button, '生成结束后基本信息按钮应恢复可用').toBeEnabled({ timeout: 30_000 });
  await expect(f.page.locator('#reportSummary [data-summary-changes] .report-row').first(), '生成后摘要区应显示报告行').toBeVisible({ timeout: 15_000 });

  // 预期 2（EXPECT-01 保留）：开发代码变更报告照常落盘，含本单关联提交。
  const changes = f.environment.fs.readTextFile(`${i_itemDirectory(item)}/dev-changes.md`);
  assert.match(changes, /feat: Swift 检视说明演示/, `开发代码变更报告应包含本单关联提交：${changes.slice(0, 200)}`);

  // 预期 3（SPEC-09 修订）：覆盖率报告落盘且为真实 Swift 覆盖率报告——记录执行命令与登记用例，
  // 不再是「暂不支持」说明（修订前覆盖率块对 Swift 条目无有效通路）。
  const coverage = f_readOptional(f, `${i_itemDirectory(item)}/coverage-report.md`);
  assert.match(coverage, /swift test --enable-code-coverage/, `覆盖率报告应记录真实执行命令：\n${coverage ? coverage.slice(0, 400) : '（未生成 coverage-report.md）'}`);
  assert.match(coverage, /testRuns/, `覆盖率报告用例统计应含登记用例 testRuns：\n${coverage.slice(0, 400)}`);
  assert.doesNotMatch(coverage, /暂不支持/, 'Swift 条目覆盖率应走真实通路，不再停留「暂不支持」说明');

  // 预期 1（EXPECT-01 保留）：生成全程无错误提示（BUG-20261215-019 修复前此处在 toast 展示期内必为可见）。
  assert.equal(await f.page.locator('#toast.err').isVisible(), false, '生成全程不应出现错误提示（覆盖率生成失败 / 生成失败）');

  // 预期 4（SPEC-09 修订界面可见）：摘要区「测试用例覆盖率」块显示覆盖率报告内容，不停留空态。
  const runsBlock = f.page.locator('#reportSummary [data-summary-block="runs"]');
  await expect(runsBlock, '覆盖率块应随摘要区显示').toBeVisible();
  await expect(runsBlock, '覆盖率块应展示 Swift 覆盖率报告内容').toContainText('swift test --enable-code-coverage', { timeout: 10_000 });
  const runsText = await runsBlock.innerText();
  assert.doesNotMatch(runsText, /尚未生成覆盖率报告/, `覆盖率块不应停留「尚未生成」空态，实际：${runsText.slice(0, 200)}`);
  assert.doesNotMatch(runsText, /暂不支持/, '覆盖率块不应再显示「暂不支持」说明（SPEC-09 后走真实通路）');

  // 预期 5（EXPECT-02 保留）：Swift 条目不发起 Node 覆盖率运行——node --test 账本为零条。
  assert.equal(nodeCalls.length, 0, `Swift 项目不应发起 node --test 覆盖率运行：${JSON.stringify(nodeCalls)}`);
});

/**
 * 场景：覆盖率生成直连接口（页面覆盖率块同一服务端入口）对 Swift 项目条目按 Swift 通路执行
 * （REQ-20261216-012 SPEC-09 修订后的预期，取代原「跳过说明」）。
 * 输入：【接口】POST /api/testing/case-coverage 提交本条目；【文件】同 SC-13 的 SwiftPM 夹具；
 * 【命令】V1 覆盖率命令装配为通过并写入同轮产物，xcrun xccov 回覆盖率表。
 * 预期：覆盖率接口对 Swift 项目按 Swift 通路执行且不发起 Node 运行（下列各项逐条成立）。
 * 预期 1：返回 200 且 ok（修复前 400「…没有 code-ref-js 引用…」→ 状态码断言红灯；原跳过形态已由
 * SPEC-09 取代）；预期 2：V1 覆盖率命令 swift test --enable-code-coverage 在项目根发起并经
 * xcrun xccov 读取同轮产物；预期 3：覆盖率报告落盘，记录真实执行命令与登记用例；预期 4：node
 * --test 账本零条（Node 覆盖率通路不被发起）。
 * 单号：REQ-20261216-012（SPEC-09；原登记 BUG-20261215-019 EXPECT-02）。
 */
test('SC-14 覆盖率生成接口对 Swift 项目按 Swift 通路执行且不发起 Node 运行', async function testSwiftCoverageApiSkipsWithNotice(t) {
  const nodeCalls = [];
  const { f, item, swiftCalls } = await f_openSwiftBoard(t, nodeCalls);
  // 输入：直调覆盖率生成接口（与页面覆盖率块同一服务端入口）。
  const r = await f.environment.http.request('POST', `/api/testing/case-coverage${f_PROJECT_Q}`, { item: item.id });

  // 预期 1（SPEC-09 修订）：不再以 JS 引用口径 400 报错（BUG-20261215-019 修复前红灯点），
  // 也不再返回跳过说明——覆盖率生成实际执行完成。
  assert.equal(r.status, 200, `覆盖率生成对 Swift 项目应成功：${r.status} ${JSON.stringify(r.json)}`);
  // REQ-20261218-006：case-coverage 接口回包统一带 coverage 字段（与 case-report 同形）
  assert.equal(r.json.coverage?.ok, true, `应返回成功结果而非跳过说明：${JSON.stringify(r.json)}`);

  // 预期 2（SPEC-09 修订）：按 V1 发起覆盖率命令并在项目根执行，经 xcrun xccov 读取同轮产物。
  const cov = swiftCalls.filter((c) => c.argv[0] === 'test' && c.argv.includes('--enable-code-coverage'));
  assert.ok(cov.length >= 1, `应发起 swift test --enable-code-coverage：${JSON.stringify(swiftCalls)}`);
  assert.equal(cov[0].cwd, i_PROJECT_ROOT, '覆盖率命令应在项目根执行');
  assert.ok(swiftCalls.some((c) => c.argv[0] === 'xccov'), '应经 xcrun xccov 读取同轮覆盖率产物');

  // 预期 3（SPEC-09 修订）：覆盖率报告落盘，记录真实执行命令与登记用例，不再是「暂不支持」说明。
  const coverage = f.environment.fs.readTextFile(`${i_itemDirectory(item)}/coverage-report.md`);
  assert.match(coverage, /swift test --enable-code-coverage/, `覆盖率报告应记录真实执行命令：\n${coverage.slice(0, 400)}`);
  assert.match(coverage, /testRuns/, `覆盖率报告用例统计应含登记用例 testRuns：\n${coverage.slice(0, 400)}`);
  assert.doesNotMatch(coverage, /暂不支持/, '覆盖率报告不应再是「暂不支持」说明');

  // 预期 4（EXPECT-02 保留）：Swift 条目不发起 Node 覆盖率运行——node --test 账本零条。
  assert.equal(nodeCalls.length, 0, `Swift 项目不应发起 node --test：${JSON.stringify(nodeCalls)}`);
});
