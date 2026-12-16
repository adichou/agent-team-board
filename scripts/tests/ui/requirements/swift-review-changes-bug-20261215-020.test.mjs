// BUG-20261215-020 用例：SwiftPM 项目的检视报告纳入 Swift 变更（关键代码变更有数据）。
// 真实页面黑盒：内存 Git 关联提交 + 真实「代码检视」生成管线（服务端逐笔分析 + 留痕提交），
// 不替换报告生成或解析逻辑；决定性断言读界面数据载荷（dev-changes-json 围栏）、落盘报告的
// 配置 / 测试 / 公开接口小节与摘要区分类行。Package.swift 进配置、Tests/*.swift 进测试、
// Sources/*.swift 按 public 声明面进公开接口（实现于开发轮完成，随工作区保留）。
// 2026-12-16 分析修订：REQ-20261215-003 取消「待测试」档（in-progress 一律归「开发中」），
// f_review 档位导航 confirming → developing，断言与夹具未动。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test'; // 仅用于等待就绪信号，决定性断言一律 node:assert
import fs from 'litenvi-node/lite-fs.mjs';
import { i_boardData, i_item, i_itemDirectory, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

// SwiftPM 项目夹具（真实形状）：初版进基线提交，本单提交在其上修改。
const f_PACKAGE_SWIFT_BEFORE = [
  '// swift-tools-version:5.9',
  'import PackageDescription',
  '',
  'let package = Package(',
  '    name: "Check",',
  '    targets: [',
  '        .target(name: "Check"),',
  '        .testTarget(name: "CheckTests"),',
  '    ]',
  ')',
  '',
].join('\n');
const f_PACKAGE_SWIFT_AFTER = [
  '// swift-tools-version:5.9',
  'import PackageDescription',
  '',
  'let package = Package(',
  '    name: "Check",',
  '    dependencies: [',
  '        .package(url: "https://example.com/CheckKit.git", from: "1.0.0"),',
  '    ],',
  '    targets: [',
  '        .target(name: "Check", dependencies: ["CheckKit"]),',
  '        .testTarget(name: "CheckTests"),',
  '    ]',
  ')',
  '',
].join('\n');
const f_PACKAGE_RESOLVED_BEFORE = [
  '{',
  '  "pins" : [',
  '    {',
  '      "identity" : "litenvi-swift",',
  '      "state" : {',
  '        "revision" : "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0",',
  '        "version" : "1.0.0"',
  '      }',
  '    }',
  '  ],',
  '  "version" : 2',
  '}',
  '',
].join('\n');
const f_PACKAGE_RESOLVED_AFTER = [
  '{',
  '  "pins" : [',
  '    {',
  '      "identity" : "checkkit",',
  '      "state" : {',
  '        "revision" : "0f9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b3a2f1e",',
  '        "version" : "1.0.0"',
  '      }',
  '    },',
  '    {',
  '      "identity" : "litenvi-swift",',
  '      "state" : {',
  '        "revision" : "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0",',
  '        "version" : "1.0.0"',
  '      }',
  '    }',
  '  ],',
  '  "version" : 2',
  '}',
  '',
].join('\n');
const f_CHECK_SWIFT_BEFORE = [
  'public struct Check {',
  '    public init() {}',
  '',
  '    public func run() -> String {',
  '        "check-ok"',
  '    }',
  '}',
  '',
].join('\n');
const f_CHECK_SWIFT_AFTER = [
  'public struct Check {',
  '    public init() {}',
  '',
  '    public func run() -> String {',
  '        "check-ok"',
  '    }',
  '',
  '    public func validate() -> Bool {',
  '        true',
  '    }',
  '}',
  '',
].join('\n');
const f_CHECK_TESTS_BEFORE = [
  'import Testing',
  '@testable import Check',
  '',
  'struct CheckTests {',
  '    @Test func testRuns() {',
  '        #expect(Check().run() == "check-ok")',
  '    }',
  '}',
  '',
].join('\n');
const f_CHECK_TESTS_AFTER = [
  'import Testing',
  '@testable import Check',
  '',
  'struct CheckTests {',
  '    @Test func testRuns() {',
  '        #expect(Check().run() == "check-ok")',
  '    }',
  '',
  '    @Test func testValidate() {',
  '        #expect(Check().validate())',
  '    }',
  '}',
  '',
].join('\n');
// SC-02 用的纯辅助测试文件：无 test 方法，只改实现常量（无用例级净变化的触达形态）。
const f_TEST_SUPPORT_BEFORE = [
  'enum TestSupport {',
  '    static let label = "check"',
  '}',
  '',
].join('\n');
const f_TEST_SUPPORT_AFTER = [
  'enum TestSupport {',
  '    static let label = "check-v2"',
  '    static let version = "2"',
  '}',
  '',
].join('\n');

// 私有：在内存仓库写入文件（自动建父目录）并提交（主题含单号才进关联提交），返回短编号。
function f_commit(f, subject, files) {
  const entries = Object.entries(files);
  for (const [file, contents] of entries) {
    const target = `${i_PROJECT_ROOT}/${file}`;
    if (contents === null) {
      fs.rmSync(target);
      continue;
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, contents);
  }
  const git = f.environment.git;
  const stage = git.i_run(['add', '--', ...entries.map(([file]) => file)]);
  assert.equal(stage.status, 0, `暂存应成功：${stage.stderr}`);
  const committed = git.i_run(['commit', '-m', subject]);
  assert.equal(committed.status, 0, `提交应成功：${committed.stderr}`);
  return git.i_run(['rev-parse', 'HEAD']).stdout.trim().slice(0, 7);
}

// 私有：读落盘 dev-changes.md。
function f_report(f, item) {
  return f.environment.fs.readTextFile(`${i_itemDirectory(item)}/dev-changes.md`);
}

// 私有：解析报告内的界面数据围栏（dev-changes-json）。
function f_payload(f, item) {
  return JSON.parse(/```dev-changes-json\s*\n([\s\S]*?)```/.exec(f_report(f, item))[1]);
}

// 私有：截取落盘报告某小节（标题到下一个二级标题为止）。
function f_section(f, item, title) {
  const matched = new RegExp(`## ${title}\\n([\\s\\S]*?)\\n## `).exec(f_report(f, item));
  return matched ? matched[1] : '';
}

// 私有：摘要行定位（按分类文字过滤；行内文字含计数与「详情」按钮）。
function f_row(page, category) {
  return page.locator('#reportSummary [data-summary-changes] .report-row').filter({ hasText: category });
}

// 私有：点基本信息「代码检视」，等生成结束（按钮恢复可用）且摘要区出现报告行。
async function f_generate(page) {
  const button = page.locator('#drawer [data-report-gen]');
  await button.click();
  await expect(button, '生成结束后基本信息按钮应恢复可用').toBeEnabled({ timeout: 30_000 });
  await expect(page.locator('#reportSummary [data-summary-changes] .report-row').first(), '生成后摘要区应显示报告行').toBeVisible({ timeout: 15_000 });
}

// 私有：打开条目并生成检视报告（切「开发中」档位 → 点开条目 → 生成）。REQ-20261215-003 起
// in-progress（含已上报未合入）一律归「开发中」档，「待测试」档已取消（2026-12-16 分析修订）。
async function f_review(f, item) {
  await i_lane(f, 'developing');
  await i_openItem(f, item.id);
  await f_generate(f.page);
}

/**
 * 场景：SwiftPM 项目一笔含单号提交同时更新 Package.swift（新增依赖）、Package.resolved、
 * Sources 源文件（新增 public 方法）与 Tests 测试文件（新增用例），核验三类检视分类都有数据。
 * 输入：【文件】内存仓库种子为 SwiftPM 项目初版（清单、依赖锁、Sources/Check/Check.swift、
 * Tests/CheckTests/CheckTests.swift）；【Git】一笔含单号提交更新四个文件；【界面】点基本信息
 * 「代码检视」生成报告，读摘要区分类行、落盘报告与「详情」数据载荷。
 * 预期：Package.swift 与 Package.resolved 进配置变更（汇总与逐笔），Tests 下 Swift 测试文件进
 * 测试用例变更，Sources 下 Swift 源文件按 public 声明面进公开接口变更（新增接口 validate）；
 * 落盘报告三个小节含对应文件与新增内容；配置行计数两笔修改、接口行计数一笔修改。
 * 单号：BUG-20261215-020（EXPECT-01）。
 */
test('SC-01 Swift 清单、源码与测试变更进三类检视分类', async function testSwiftChangesEnterReviewCategories(t) {
  // 输入：内存仓库种子为 SwiftPM 项目初版，一笔含单号提交同时更新清单、源码与测试。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-15T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, f_PACKAGE_SWIFT_BEFORE);
    volume.writeFileSync(`${i_PROJECT_ROOT}/Package.resolved`, f_PACKAGE_RESOLVED_BEFORE);
    volume.mkdirSync(`${i_PROJECT_ROOT}/Sources/Check`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/Sources/Check/Check.swift`, f_CHECK_SWIFT_BEFORE);
    volume.mkdirSync(`${i_PROJECT_ROOT}/Tests/CheckTests`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/Tests/CheckTests/CheckTests.swift`, f_CHECK_TESTS_BEFORE);
  } }));
  const short = f_commit(f, `feat: 补齐 Swift 检视分类 ${a.id}`, {
    'Package.swift': f_PACKAGE_SWIFT_AFTER,
    'Package.resolved': f_PACKAGE_RESOLVED_AFTER,
    'Sources/Check/Check.swift': f_CHECK_SWIFT_AFTER,
    'Tests/CheckTests/CheckTests.swift': f_CHECK_TESTS_AFTER,
  });
  await f_review(f, a);
  // 预期 0（输入事实）：Swift 清单、源码与测试确实进了本单提交树。
  for (const p of ['Package.swift', 'Sources/Check/Check.swift', 'Tests/CheckTests/CheckTests.swift']) {
    assert.equal(f.environment.git.i_isCommitted(p), true, `输入事实：${p} 应已在提交树中`);
  }

  // 预期 1（EXPECT-01 汇总）：清单进配置、Swift 测试进测试用例、源码进公开接口且含新增 public 名。
  const payload = f_payload(f, a);
  assert.ok(payload.config.some((c) => c.path === 'Package.swift'), `汇总配置清单应包含 Package.swift，实际：${JSON.stringify(payload.config.map((c) => c.path))}`);
  assert.ok(payload.tests.some((x) => x.path === 'Tests/CheckTests/CheckTests.swift'), `汇总测试清单应包含 Swift 测试文件，实际：${JSON.stringify(payload.tests.map((x) => x.path))}`);
  const apiItem = payload.api.find((x) => x.path === 'Sources/Check/Check.swift');
  assert.ok(apiItem, `汇总公开接口清单应包含 Swift 源文件，实际：${JSON.stringify(payload.api.map((x) => x.path))}`);
  assert.ok(apiItem.added.includes('validate'), `新增 public 方法应进入接口明细，实际：${JSON.stringify(apiItem.added)}`);

  // 预期 2（EXPECT-01 逐笔）：该笔提交的逐笔清单三类各自包含对应文件。
  const entry = payload.timeline.find((e) => e.short === short);
  assert.ok(entry, `逐笔清单应包含本单提交 ${short}`);
  assert.ok(entry.config.some((c) => c.path === 'Package.swift'), '逐笔配置清单应包含 Package.swift');
  assert.ok(entry.tests.some((x) => x.path === 'Tests/CheckTests/CheckTests.swift'), '逐笔测试清单应包含 Swift 测试文件');
  assert.ok(entry.api.some((x) => x.path === 'Sources/Check/Check.swift'), '逐笔接口清单应包含 Swift 源文件');

  // 预期 3（EXPECT-01 落盘报告）：三个小节分别含对应文件与新增内容，关键代码变更有数据。
  assert.ok(f_section(f, a, '配置变更').includes('Package.swift'), '落盘报告配置变更小节应包含 Package.swift');
  assert.ok(f_section(f, a, '测试用例变更').includes('Tests/CheckTests/CheckTests.swift'), '落盘报告测试用例变更小节应包含 Swift 测试文件');
  const apiSection = f_section(f, a, '公开接口变更');
  assert.ok(apiSection.includes('Sources/Check/Check.swift'), '落盘报告公开接口变更小节应包含 Swift 源文件');
  assert.ok(apiSection.includes('validate'), '落盘报告应展示新增 public 方法名');

  // 预期 4（EXPECT-01 摘要行）：配置行两笔修改（清单 + 依赖锁），接口行一笔修改（当前实现下
  // 接口分类为空显示 OK、配置只含 JSON 依赖锁一笔修改，均与本断言不符）；测试行受单笔免检
  // 显示 OK，不做计数断言（数据由预期 1-3 决定性覆盖）。
  const configText = await f_row(f.page, '配置变更').innerText();
  assert.match(configText, /修改 2/, `配置变更摘要行应显示两笔修改，实际：${configText}`);
  const apiText = await f_row(f.page, '公开接口变更').innerText();
  assert.match(apiText, /修改 1/, `公开接口变更摘要行应显示一笔修改，实际：${apiText}`);
});

/**
 * 场景：一笔含单号提交在既有 Swift 测试文件新增一个用例方法，同时修改另一个无用例变化的
 * Swift 测试辅助文件，核验用例级净增减与行级兜底两种形态都进测试用例变更。
 * 输入：【文件】种子为 SwiftPM 项目（项目根有 Package.swift）且已有
 * Tests/CheckTests/CheckTests.swift（含 @Test 用例）与 Tests/CheckTests/TestSupport.swift
 * （纯辅助常量）；【Git】一笔含单号提交新增 testValidate
 * 用例并修改 TestSupport 常量；【界面】生成检视报告并读数据载荷。
 * 预期：两个文件都进汇总测试清单；CheckTests.swift 用例明细含新增用例名 testValidate 且无
 * 删除；TestSupport.swift 无用例级变化（added/removed 为空）但行级差异含实际新增行。
 * 单号：BUG-20261215-020（EXPECT-02）。
 */
test('SC-02 Swift 测试用例级净增减与行级兜底', async function testSwiftTestCaseLevelChanges(t) {
  // 输入：一笔含单号提交同时新增用例方法与修改辅助常量。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-15T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    // 前置「同 EXPECT-01」要求 SwiftPM 项目：项目根必须有 Package.swift（2026-12-16 续跑修订补种）。
    volume.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, f_PACKAGE_SWIFT_BEFORE);
    volume.mkdirSync(`${i_PROJECT_ROOT}/Tests/CheckTests`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/Tests/CheckTests/CheckTests.swift`, f_CHECK_TESTS_BEFORE);
    volume.writeFileSync(`${i_PROJECT_ROOT}/Tests/CheckTests/TestSupport.swift`, f_TEST_SUPPORT_BEFORE);
  } }));
  f_commit(f, `feat: 补充 Swift 测试用例明细 ${a.id}`, {
    'Tests/CheckTests/CheckTests.swift': f_CHECK_TESTS_AFTER,
    'Tests/CheckTests/TestSupport.swift': f_TEST_SUPPORT_AFTER,
  });
  await f_review(f, a);
  // 预期 0（输入事实）：两个测试文件都进了本单提交树。
  assert.equal(f.environment.git.i_isCommitted('Tests/CheckTests/CheckTests.swift'), true, '输入事实：用例文件应在提交树中');
  assert.equal(f.environment.git.i_isCommitted('Tests/CheckTests/TestSupport.swift'), true, '输入事实：辅助文件应在提交树中');

  // 预期 1（EXPECT-02）：两个 Swift 测试文件都进汇总测试清单，用例文件明细含新增用例名。
  const payload = f_payload(f, a);
  assert.ok(payload.tests.some((x) => x.path === 'Tests/CheckTests/CheckTests.swift'), `汇总测试清单应包含用例文件，实际：${JSON.stringify(payload.tests.map((x) => x.path))}`);
  const caseItem = payload.tests.find((x) => x.path === 'Tests/CheckTests/CheckTests.swift');
  assert.ok(caseItem.added.includes('testValidate'), `用例明细应包含新增用例 testValidate，实际：${JSON.stringify(caseItem.added)}`);
  assert.equal(caseItem.removed.length, 0, '既有用例未被删除，用例明细不应有删除项');

  // 预期 2（EXPECT-02）：无用例变化的辅助文件仍进测试清单，行级差异含实际新增行、不虚报用例。
  const supportItem = payload.tests.find((x) => x.path === 'Tests/CheckTests/TestSupport.swift');
  assert.ok(supportItem, `无用例变化的 Swift 测试文件不应被静默丢弃，实际：${JSON.stringify(payload.tests.map((x) => x.path))}`);
  assert.equal(supportItem.added.length, 0, '辅助文件无用例新增，不应虚报用例');
  assert.ok(supportItem.lines && supportItem.lines.added.includes('    static let version = "2"'), `辅助文件行级差异应包含新增行，实际：${JSON.stringify(supportItem.lines)}`);

  // 预期 3（EXPECT-02 落盘报告）：测试用例变更小节包含两个文件。
  const section = f_section(f, a, '测试用例变更');
  assert.ok(section.includes('Tests/CheckTests/CheckTests.swift') && section.includes('Tests/CheckTests/TestSupport.swift'), `落盘报告测试用例变更小节应包含两个文件，实际：${section}`);
});
