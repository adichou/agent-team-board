// BUG-20261215-019 用例：SwiftPM 项目条目的「代码检视」不再报错。本单两个登记用例（SC-01 /
// SC-02）均为红灯：覆盖率块只认 code-ref-js 引用，对只有 code-ref-swift 登记的 Swift 条目
// 必然抛「test-cases.md 中没有 code-ref-js 引用，无法确定覆盖率运行范围」——修复前 SC-01 首个
// 失败断言为说明报告缺失（node:assert），SC-02 首个失败断言为状态码 400（node:assert）。
// 预期行为：覆盖率生成识别 SwiftPM 项目（项目根有 Package.swift，与全量验证命令选择同口径），
// 跳过并落盘「暂不支持」说明报告，接口返回明确跳过状态，不发起 Node 覆盖率运行。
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
// 清单基线版进种子提交，修订版（新增依赖声明）供本单提交。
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

// node 命令账本：记录 node --test 调用（覆盖率运行的观测面）；一律透传不替换输出——本单断言的是
// 「不发起」，不是输出形态。返回撤销函数供用例收尾。
function f_installNodeLedger(nodeCalls) {
  const entry = mgr.command('node');
  entry.t_onRun(async (call) => {
    if (call.argv.includes('--test')) nodeCalls.push([...call.argv]);
    return undefined; // 透传：真实（内存世界默认）行为不受本账本影响
  });
  return () => entry.t_onRun(null);
}

// 装配共享入口：内存卷播种 SwiftPM 项目与条目（test-cases.md 只有 Swift 登记卡），一笔含单号
// 提交让开发代码变更块有真实关联提交。返回条目与账本撤销函数。
async function f_openSwiftBoard(t, nodeCalls) {
  const item = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-15T00:00:00.000Z', docs: { 'test-cases.md': f_CASES_MD } });
  const f = await i_openBoard(t, i_boardData({
    items: [item],
    seed(volume) {
      volume.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, f_PACKAGE_SWIFT);
      volume.mkdirSync(path.dirname(`${i_PROJECT_ROOT}/${f_SWIFT_FILE}`), { recursive: true });
      volume.writeFileSync(`${i_PROJECT_ROOT}/${f_SWIFT_FILE}`, f_SWIFT_SOURCE);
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
  return { f, item };
}

/**
 * 场景：SwiftPM 项目条目从基本信息「代码检视」按钮生成检视报告（真实页面 + case-report 生产路由）。
 * 输入：【文件】项目根 Package.swift + Tests/CheckTests/CheckTests.swift（两个 @Test 方法）；
 * 【Git】一笔含单号提交入库两文件；【条目】test-cases.md 只有 code-ref-swift 登记卡；
 * 【界面】切「开发中」档打开条目，点基本信息「代码检视」等生成结束。
 * 预期 1：无错误提示（修复前弹「覆盖率生成失败：…code-ref-js…」）；预期 2：开发代码变更报告照常
 * 落盘且含本单关联提交；预期 3：覆盖率块不再以 JS 口径报错——说明报告落盘 coverage-report.md
 * （含「Swift」「暂不支持」语义）；预期 4：摘要区覆盖率块显示说明、不再停留「尚未生成」空态；
 * 预期 5：Node 覆盖率运行未发起（node --test 账本零条）。
 * 单号：BUG-20261215-019（EXPECT-01 / EXPECT-02）。
 */
test('SC-01 Swift 项目点「代码检视」不报错且覆盖率块给出暂不支持说明', async function testSwiftReviewSkipsCoverageWithoutError(t) {
  const nodeCalls = [];
  const { f, item } = await f_openSwiftBoard(t, nodeCalls);
  // 输入：打开条目详情，点基本信息「代码检视」，等生成结束（按钮恢复 + 摘要区出现报告行）。
  await i_lane(f, 'developing');
  await i_openItem(f, item.id);
  const button = f.page.locator('#drawer [data-report-gen]');
  await button.click();
  await expect(button, '生成结束后基本信息按钮应恢复可用').toBeEnabled({ timeout: 30_000 });
  await expect(f.page.locator('#reportSummary [data-summary-changes] .report-row').first(), '生成后摘要区应显示报告行').toBeVisible({ timeout: 15_000 });

  // 预期 2（EXPECT-01）：开发代码变更报告照常落盘，含本单关联提交。
  const changes = f.environment.fs.readTextFile(`${i_itemDirectory(item)}/dev-changes.md`);
  assert.match(changes, /feat: Swift 检视说明演示/, `开发代码变更报告应包含本单关联提交：${changes.slice(0, 200)}`);

  // 预期 3（EXPECT-02）：覆盖率块不再以 JS 口径报错——「暂不支持」说明报告落盘 coverage-report.md
  //（修复前覆盖率抛错不落盘，本断言为红灯点）。
  const coverage = f_readOptional(f, `${i_itemDirectory(item)}/coverage-report.md`);
  assert.match(coverage, /Swift/, `覆盖率块应落盘含 Swift 语义的说明报告，实际：${coverage ? coverage.slice(0, 200) : '（未生成 coverage-report.md）'}`);
  assert.match(coverage, /暂不支持/, `覆盖率说明应包含「暂不支持」语义，实际：${coverage.slice(0, 200)}`);

  // 预期 1（EXPECT-01）：生成全程无错误提示（修复前此处在 toast 展示期内必为可见）。
  assert.equal(await f.page.locator('#toast.err').isVisible(), false, '生成全程不应出现错误提示（覆盖率生成失败 / 生成失败）');

  // 预期 4（EXPECT-02 界面可见）：摘要区「测试用例覆盖率」块显示说明，不再停留「尚未生成」空态。
  const runsBlock = f.page.locator('#reportSummary [data-summary-block="runs"]');
  await expect(runsBlock, '覆盖率块应随摘要区显示').toBeVisible();
  await expect(runsBlock, '覆盖率块应展示暂不支持说明').toContainText('暂不支持', { timeout: 10_000 });
  const runsText = await runsBlock.innerText();
  assert.match(runsText, /Swift/, `覆盖率块说明应含 Swift 语义，实际：${runsText.slice(0, 200)}`);
  assert.doesNotMatch(runsText, /尚未生成覆盖率报告/, `覆盖率块不应停留「尚未生成」空态，实际：${runsText.slice(0, 200)}`);

  // 预期 5（EXPECT-02）：跳过而不是换一条命令硬跑——Node 覆盖率运行账本为零条。
  assert.equal(nodeCalls.length, 0, `Swift 项目不应发起 node --test 覆盖率运行：${JSON.stringify(nodeCalls)}`);
});

/**
 * 场景：覆盖率生成直连接口（页面覆盖率块同一服务端入口）对 Swift 项目条目返回跳过说明。
 * 输入：【接口】POST /api/testing/case-coverage 提交本条目；【文件】同 SC-01 的 SwiftPM 夹具。
 * 预期 1：返回 200 且状态为 skipped（修复前 400「…没有 code-ref-js 引用…」→ 状态码断言红灯）；
 * 预期 2：跳过原因含「Swift」与「暂不支持」语义、不再出现 JS 引用口径文案；预期 3：说明报告落盘
 * coverage-report.md；预期 4：node --test 账本零条。
 * 单号：BUG-20261215-019（EXPECT-02）。
 */
test('SC-02 覆盖率生成接口对 Swift 项目返回跳过说明且不发起 Node 运行', async function testSwiftCoverageApiSkipsWithNotice(t) {
  const nodeCalls = [];
  const { f, item } = await f_openSwiftBoard(t, nodeCalls);
  // 输入：直调覆盖率生成接口（与页面覆盖率块同一服务端入口）。
  const r = await f.environment.http.request('POST', `/api/testing/case-coverage${f_PROJECT_Q}`, { item: item.id });

  // 预期 1（EXPECT-02）：不再以 JS 引用口径 400 报错，返回 200 与明确跳过状态（修复前 400 → 红灯点）。
  assert.equal(r.status, 200, `覆盖率生成对 Swift 项目应返回跳过而非报错：${r.status} ${JSON.stringify(r.json)}`);
  assert.equal(r.json.status, 'skipped', `应返回 skipped 状态：${JSON.stringify(r.json)}`);

  // 预期 2（EXPECT-02）：原因含「Swift」「暂不支持」语义，不含 JS 引用口径文案。
  const reason = String(r.json.reason || '');
  assert.match(reason, /Swift/, `跳过原因应说明 Swift：${JSON.stringify(r.json)}`);
  assert.match(reason, /暂不支持/, `跳过原因应说明暂不支持：${JSON.stringify(r.json)}`);
  assert.doesNotMatch(reason, /code-ref-js/, `跳过原因不应再出现 JS 引用口径文案：${reason}`);

  // 预期 3（EXPECT-02）：说明报告落盘 coverage-report.md，含「Swift」「暂不支持」语义。
  const coverage = f.environment.fs.readTextFile(`${i_itemDirectory(item)}/coverage-report.md`);
  assert.match(coverage, /Swift[\s\S]*暂不支持|暂不支持[\s\S]*Swift/, `说明报告应包含 Swift 暂不支持语义：${coverage.slice(0, 200)}`);

  // 预期 4（EXPECT-02）：跳过分支不发起 Node 覆盖率运行。
  assert.equal(nodeCalls.length, 0, `Swift 项目不应发起 node --test：${JSON.stringify(nodeCalls)}`);
});
