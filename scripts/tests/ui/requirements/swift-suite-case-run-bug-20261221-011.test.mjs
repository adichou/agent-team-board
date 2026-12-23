// BUG-20261221-011 修复 ATB 收口复验漏选 Swift Testing suite 内用例：看板单跑入口的关联用例
// （SC-06），登记为红灯，修复前首个失败断言为 node:assert 断言失败。缺陷形态（当前实现）：测试用例
// 卡单跑经 i_runCase 构造「目标.方法」过滤实参，而方法被 @Suite 类型包裹时真实测试 ID 是
// 「目标.suite/方法()」（本机 Swift 6.4.4 实测），实参字面量对不上 → swift 零匹配（退出码 0），
// 单跑判不通过。本用例经真实页面与生产前后端驱动（lite 链：lite-board 装配 + /api/testing/case-run
// 真实路由，页面「运行」按钮入口）；swift 命令在外部命令边界按实参查表装配输出与退出码，命令账本
// （argv、cwd）作实参形态的观测面。响应表按键使用修复后的带链实参：修复实现后单跑真实命中并通过。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_item, i_openBoard, i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_openItem, i_SEL, i_drawerTab } from '../../lib/req-selectors.mjs';

const f_TARGET = 'ATBSwiftLintTests';
const f_SUITE = 'ExampleTests';
const f_METHOD = 'testSave';
const f_SWIFT_FILE = 'Tests/ExampleTests.swift';
// 修复后的实参形态：目标.suite/方法（点号接目标、斜杠接类型链与方法，不带括号，README EXPECT-01/06）。
const f_EXPECTED_ARG = `${f_TARGET}.${f_SUITE}/${f_METHOD}`;

// atb-swift-lint 形态的最小 SwiftPM 包：单一测试 target、path 为 Tests，测试文件在其下。
const f_PACKAGE = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    targets: [',
  `        .testTarget(name: "${f_TARGET}", dependencies: [], path: "Tests")`,
  '    ]',
  ')',
].join('\n');

// Swift 测试文件夹具：@Suite struct（类型名与目标名不同）内的测试方法，带紧邻注释供卡片源码展示。
const f_SWIFT_SOURCE = [
  '@Suite("样例套件显示名")',
  `struct ${f_SUITE} {`,
  '    /// 保存用例',
  `    @Test func ${f_METHOD}() {`,
  '        #expect(Bool(true))',
  '    }',
  '}',
  '',
].join('\n');

// 条目用例文档：一张 code-ref-swift 卡（testSave）。
const f_CASES_MD = [
  '# 测试用例',
  '',
  '### SPEC-01 Swift 用例可运行',
  '',
  '##### SC-01 Swift 卡单跑',
  '',
  '```code-ref-swift',
  JSON.stringify({ path: f_SWIFT_FILE, method: f_METHOD }),
  '```',
  '',
].join('\n');

// swift test 通过响应：✔ 执行记录含方法名 + 退出码 0（执行记录核对口径放行）。
function f_passOutput(methods) {
  return methods.map((method) => `✔ Test ${method} passed after 0.001 seconds\n`).join('')
    + `✔ Test run with ${methods.length} test passed after 0.001 seconds\n`;
}

// swift 命令替身：记录每次调用（argv、cwd），按 --filter 实参查表回输出与退出码；查不到的实参回失败。
function f_installSwift(swiftCalls, responses) {
  mgr.t_defineUserCommand('swift', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '样例世界只装配了 swift test --filter\n' }),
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

// 装配共享入口：内存卷里播种 SwiftPM 包与条目（test-cases.md 含 Swift 引用卡），swift 在命令边界承接。
async function f_openSwiftBoard(t, { swiftCalls, responses }) {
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

// 打开条目「测试用例」页签等渲染落定，返回第一张引用卡（加载占位从 DOM 消失后页面渲染完成）。
async function f_openCasesTab(f, itemId) {
  await i_openItem(f, itemId);
  await f.page.locator(i_drawerTab('cases')).click();
  await f.page.locator(`${i_SEL.docView} p.muted`, { hasText: '加载中…' }).waitFor({ state: 'detached' });
  return f.page.locator(`${i_SEL.docView} .coderef >> nth=0`);
}

/**
 * 场景：SC-06 看板测试用例卡单跑 suite 内 Swift 用例时，按「目标.suite/方法」带链实参真实执行并通过。
 * 输入：【文件】Package.swift 声明测试目标 ATBSwiftLintTests（path Tests）、Tests/ExampleTests.swift
 * 内 @Suite struct ExampleTests 带 @Test func testSave；【界面】条目「测试用例」页签 Swift 卡点
 * 「运行」；【命令】swift 按带链实参装配为通过（✔ 记录 + 退出码 0）。
 * 预期：suite 用例按带链实参真实执行并通过（下列各项逐条成立）。
 * 预期 1：单跑完成且判通过（修复前实参为「目标.方法」查不到响应表、零匹配判不通过 → 断言红灯）；
 * 预期 2：卡片显示绿勾、按钮恢复可再次运行；预期 3：swift 账本恰一次调用，argv 为
 * test --filter ATBSwiftLintTests.ExampleTests/testSave 带链实参、cwd 为项目根。
 * 单号：BUG-20261221-011（EXPECT-06，关联 EXPECT-01）。
 */
test('SC-06 看板单跑 suite 用例按带链实参真实运行', async function testCaseRunUsesSuiteChain(t) {
  const swiftCalls = [];
  const { f, itemId } = await f_openSwiftBoard(t, {
    swiftCalls,
    responses: { [f_EXPECTED_ARG]: { status: 0, stdout: f_passOutput([f_METHOD]) } },
  });
  const card = await f_openCasesTab(f, itemId);
  const runBtn = card.locator('.cr-run');
  // 源码切片渲染为既有行为，作为按钮判定前的确定性等待（通过 / 不通过都与本单无关）
  await expect(card.locator('.cr-code'), 'Swift 卡源码切片应渲染').toHaveCount(1);
  // 输入：点「运行」，捕获同一请求的响应
  const runResponse = f.page.waitForResponse((r) => r.url().includes('/api/testing/case-run'));
  await runBtn.click();
  const r = await runResponse;
  const body = await r.json();
  // 预期 1：单跑完成且判通过（修复前实参形态查不到响应表 → 零匹配判不通过 → 断言红灯）
  assert.equal(r.status(), 200, `单跑应完成：${JSON.stringify(body)}`);
  assert.equal(body.passed, true, `suite 内用例单跑应按带链实参通过：${JSON.stringify(body)}`);
  // 预期 2：卡片显示绿勾，按钮恢复可再次运行
  await expect(card.locator('.badge-ok'), '单跑通过后卡片应显示绿勾').toHaveText('✓');
  await expect(runBtn, '运行结束后按钮应恢复可再次运行').toBeEnabled();
  // 预期 3：swift 账本恰一次调用，实参为「目标.suite/方法」带链形态、执行目录为项目根
  assert.equal(swiftCalls.length, 1, `应恰一次 swift 调用：${JSON.stringify(swiftCalls)}`);
  assert.deepEqual(swiftCalls[0].argv, ['test', '--filter', f_EXPECTED_ARG], `过滤实参应为带 suite 链的 ${f_EXPECTED_ARG}：${JSON.stringify(swiftCalls[0].argv)}`);
  assert.equal(swiftCalls[0].cwd, i_PROJECT_ROOT, `swift test 应在项目根执行：${swiftCalls[0].cwd}`);
});
