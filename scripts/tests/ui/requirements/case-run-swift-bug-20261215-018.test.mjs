// BUG-20261215-018 Swift 项目条目的测试用例卡不能运行：单跑没有「运行」按钮、「运行整个文件」
// 直接报「暂不支持」。本单 5 个关联用例（SC-01～SC-05）全部登记为红灯，修复前首个失败断言均为
// node:assert 断言失败。覆盖面：Swift 卡出现「运行」按钮且单跑经 swift test --filter「目标.方法」
// 字面量实参真实执行（SC-01）；退出码 0 但输出无该方法执行记录（零匹配）判不通过（SC-02）；
// 「运行整个文件」枚举文件内全部测试方法逐方法一条 swift test 并据实判定（SC-03 全通过 /
// SC-04 部分失败可定位）；方法定位失败不执行命令（SC-05）；开发阶段新增 SC-06 覆盖 EXPECT-02
// 枚举空分支——文件内没有测试方法时整文件运行返回明确提示、不执行命令（写出即绿，不登记红灯）。
// 入口为真实页面与生产前后端（lite 链：
// lite-board 装配 + /api/testing/case-run 真实路由，SC-02 / SC-05 / SC-06 直调页面同一接口）；swift 命令
// 在外部命令边界装配输出与退出码，命令账本（argv、cwd）作运行装配的独立观测面。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_item, i_openBoard, i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_openItem, i_SEL, i_drawerTab } from '../../lib/req-selectors.mjs';

const f_TARGET = 'ATBSwiftLintTests';
// 样例方法的包裹 suite 类型名（BUG-20261221-011 起实参带链：目标.suite/方法）。
const f_SUITE = 'ExampleTests';
const f_SWIFT_FILE = 'Tests/ExampleTests.swift';
const f_PROJECT_Q = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;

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

// Swift 测试文件夹具：两个测试方法（test 前缀），方法带紧邻注释供卡片源码展示。
// （BUG-20261221-011 修订：方法在 struct ExampleTests 内，真实测试 ID 是「目标.suite/方法()」，
// 单跑 / 整文件实参与响应表按键自 BUG-20261221-011 起按「目标.suite/方法」带链形态断言。）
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

// 条目用例文档：一张 code-ref-swift 卡（testSave），整文件运行按文件枚举出 testSave 与 testDelete。
const f_CASES_MD = [
  '# 测试用例',
  '',
  '### SPEC-01 Swift 用例可运行',
  '',
  '##### SC-01 Swift 卡单跑与整文件',
  '',
  '```code-ref-swift',
  JSON.stringify({ path: f_SWIFT_FILE, method: 'testSave' }),
  '```',
  '',
].join('\n');

// swift test 通过响应：✔ 执行记录含方法名 + 退出码 0（执行记录核对口径放行）。
function f_passOutput(methods) {
  return methods.map((method) => `✔ Test ${method} passed after 0.001 seconds\n`).join('')
    + `✔ Test run with ${methods.length} test passed after 0.001 seconds\n`;
}

// swift test 失败响应：失败方法 ✘ 记录 + 退出码 1。
function f_failOutput(methods) {
  return methods.map((method) => `✘ Test ${method} recorded an issue after 0.001 seconds\n`).join('')
    + `✘ Test run with ${methods.length} test failed after 0.001 seconds\n`;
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
// 工作区无本地 node_modules 时依赖沿父目录由存放根共享链接解析（t_mock 前 symlink，见交接说明）。
// swiftSource 可替换播种的测试文件内容（SC-06 播种不含测试方法的文件）。
async function f_openSwiftBoard(t, { swiftCalls, responses, swiftSource = f_SWIFT_SOURCE }) {
  const item = i_item(1, { docs: { 'test-cases.md': f_CASES_MD } });
  const f = await i_openBoard(t, i_boardData({
    items: [item],
    seed(fs) {
      fs.mkdirSync(`${i_PROJECT_ROOT}/Tests`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, f_PACKAGE);
      fs.writeFileSync(`${i_PROJECT_ROOT}/${f_SWIFT_FILE}`, swiftSource);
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
 * 场景：SC-01 Swift 用例卡出现「运行」按钮，点击后按「目标.方法」字面量实参经 swift test 真实运行并通过。
 * 输入：【文件】Package.swift 声明测试目标 ATBSwiftLintTests（path Tests）、Tests/ExampleTests.swift 含
 * testSave / testDelete；【界面】条目「测试用例」页签 Swift 卡点「运行」；【命令】swift 装配为
 * testSave 通过（✔ 记录 + 退出码 0）。
 * 预期：Swift 卡可单跑且真实执行通过（下列各项逐条成立）。
 * 预期 1：Swift 卡出现「运行」按钮（修复前没有该按钮 → 断言红灯）；预期 2：点击后卡片显示绿勾、
 * 按钮恢复可再次运行；预期 3：swift 账本恰一次调用，argv 为 test --filter ATBSwiftLintTests.testSave
 * 字面量、cwd 为项目根。
 * 单号：BUG-20261215-018（EXPECT-01）。
 */
test('SC-01 Swift 卡单跑按字面量实参真实运行并通过', async function testSwiftCardSingleRunExecutesLiteralFilter(t) {
  const swiftCalls = [];
  const { f, itemId } = await f_openSwiftBoard(t, {
    swiftCalls,
    responses: { [`${f_TARGET}.${f_SUITE}/testSave`]: { status: 0, stdout: f_passOutput(['testSave']) } },
  });
  const card = await f_openCasesTab(f, itemId);
  const runBtn = card.locator('.cr-run');
  // 源码切片渲染为既有行为，作为按钮判定前的确定性等待（通过 / 不通过都与本单无关）
  await expect(card.locator('.cr-code'), 'Swift 卡源码切片应渲染').toHaveCount(1);
  // 预期 1：Swift 卡源码解析成功后应出现「运行」按钮（修复前没有 → 断言红灯）
  assert.equal(await runBtn.count(), 1, 'Swift 卡源码解析成功后应出现「运行」按钮');
  // 输入：点「运行」
  await runBtn.click();
  // 预期 2：通过显示绿勾，按钮恢复可再次运行
  await expect(card.locator('.badge-ok'), 'swift test 通过后卡片应显示绿勾').toHaveText('✓');
  await expect(runBtn, '运行结束后按钮应恢复可再次运行').toBeEnabled();
  // 预期 3：swift 账本恰一次调用，实参为「目标.suite/方法」带链字面量（BUG-20261221-011）、执行目录为项目根
  assert.equal(swiftCalls.length, 1, `应恰一次 swift 调用：${JSON.stringify(swiftCalls)}`);
  assert.deepEqual(swiftCalls[0].argv, ['test', '--filter', `${f_TARGET}.${f_SUITE}/testSave`], `过滤实参应为带链字面量：${JSON.stringify(swiftCalls[0].argv)}`);
  assert.equal(swiftCalls[0].cwd, i_PROJECT_ROOT, `swift test 应在项目根执行：${swiftCalls[0].cwd}`);
});

/**
 * 场景：SC-02 零匹配不假通过——swift 退出码 0 但输出没有该方法的 ✔/✘ 执行记录时判不通过。
 * 输入：【接口】POST /api/testing/case-run 单跑 Tests/ExampleTests.swift 的 testSave（页面「运行」
 * 同一接口）；【命令】swift 装配为退出码 0、输出无执行记录。
 * 预期：零匹配不判通过，接口如实回传结果（下列各项逐条成立）。
 * 预期 1：接口完成运行（修复前入口直接 400 拒绝 → 断言红灯）；预期 2：passed 为 false、退出码 0 如实
 * 回传、命令携带字面量实参；预期 3：swift 账本恰一次调用。
 * 单号：BUG-20261215-018（EXPECT-03）。
 */
test('SC-02 零匹配退出码 0 不假通过', async function testSwiftSingleRunZeroMatchFails(t) {
  const swiftCalls = [];
  const { f } = await f_openSwiftBoard(t, {
    swiftCalls,
    responses: { [`${f_TARGET}.${f_SUITE}/testSave`]: { status: 0, stdout: 'Test run finished after 0.001 seconds\n' } },
  });
  // 输入：单用例运行入口直调 Swift 文件（与页面「运行」同一接口）
  const r = await f.environment.http.request('POST', `/api/testing/case-run${f_PROJECT_Q}`, { path: f_SWIFT_FILE, method: 'testSave' });
  // 预期 1：运行完成（修复前 400「暂不支持」→ 断言红灯）
  assert.equal(r.status, 200, `Swift 用例应可运行：${JSON.stringify(r.json)}`);
  // 预期 2：零匹配判不通过，退出码与命令如实回传
  assert.equal(r.json.passed, false, `零匹配应判不通过：${JSON.stringify(r.json)}`);
  assert.equal(r.json.exitCode, 0, `退出码应如实回传：${JSON.stringify(r.json)}`);
  assert.match(String(r.json.command), new RegExp(`--filter ${f_TARGET}\\.${f_SUITE}/testSave`), `命令应携带带链字面量实参：${r.json.command}`);
  // 预期 3：恰一次 swift 调用
  assert.equal(swiftCalls.length, 1, `应恰一次 swift 调用：${JSON.stringify(swiftCalls)}`);
});

/**
 * 场景：SC-03 「运行整个文件」枚举文件内全部测试方法，逐方法一条 swift test，全部通过判通过。
 * 输入：【界面】Swift 卡点「运行整个文件」；【文件】ExampleTests.swift 含 testSave / testDelete 两个
 * 测试方法；【命令】两个方法的过滤实参均装配为通过。
 * 预期：整文件运行逐方法执行并全部通过（下列各项逐条成立）。
 * 预期 1：运行完成且全部通过（修复前 400「暂不支持」→ 断言红灯）；预期 2：卡片显示绿勾；预期 3：
 * swift 账本恰两次调用，两条 --filter 实参分别携带两个方法的字面量，cwd 均为项目根。
 * 单号：BUG-20261215-018（EXPECT-02）。
 */
test('SC-03 整文件运行枚举文件内全部测试方法并通过', async function testSwiftWholeFileRunsAllMethods(t) {
  const swiftCalls = [];
  const { f, itemId } = await f_openSwiftBoard(t, {
    swiftCalls,
    responses: {
      [`${f_TARGET}.${f_SUITE}/testSave`]: { status: 0, stdout: f_passOutput(['testSave']) },
      [`${f_TARGET}.${f_SUITE}/testDelete`]: { status: 0, stdout: f_passOutput(['testDelete']) },
    },
  });
  const card = await f_openCasesTab(f, itemId);
  await expect(card.locator('.cr-code'), 'Swift 卡源码切片应渲染').toHaveCount(1);
  // 输入：点「运行整个文件」，捕获同一请求的响应
  const runResponse = f.page.waitForResponse((r) => r.url().includes('/api/testing/case-run'));
  await card.locator('.cr-runfile').click();
  const r = await runResponse;
  const body = await r.json();
  // 预期 1：运行完成且全部通过（修复前 400「暂不支持」→ 断言红灯）
  assert.equal(r.status(), 200, `整文件运行应完成：${JSON.stringify(body)}`);
  assert.equal(body.passed, true, `文件内全部方法通过应判通过：${JSON.stringify(body)}`);
  // 预期 2：卡片显示绿勾
  await expect(card.locator('.badge-ok'), '整文件全部方法通过应显示绿勾').toHaveText('✓');
  // 预期 3：两个方法各一条 swift test，实参为各方法带链字面量（BUG-20261221-011），均在项目根执行
  assert.equal(swiftCalls.length, 2, `应逐方法各一条 swift test：${JSON.stringify(swiftCalls)}`);
  const args = swiftCalls.map((call) => call.argv[call.argv.indexOf('--filter') + 1]);
  assert.ok(args.includes(`${f_TARGET}.${f_SUITE}/testSave`), `应包含 testSave 的带链实参：${JSON.stringify(args)}`);
  assert.ok(args.includes(`${f_TARGET}.${f_SUITE}/testDelete`), `应包含 testDelete 的带链实参：${JSON.stringify(args)}`);
  assert.deepEqual(swiftCalls.map((call) => call.cwd), [i_PROJECT_ROOT, i_PROJECT_ROOT], `swift test 应在项目根执行：${JSON.stringify(swiftCalls.map((call) => call.cwd))}`);
});

/**
 * 场景：SC-04 整文件运行部分失败判失败且错误详情可定位——testSave 通过、testDelete 失败。
 * 输入：【界面】Swift 卡点「运行整个文件」后打开「错误详情」；【命令】testSave 装配为通过、
 * testDelete 装配为失败（✘ 记录 + 退出码 1）。
 * 预期：部分失败判不通过且错误详情可定位（下列各项逐条成立）。
 * 预期 1：运行完成但判不通过（修复前 400「暂不支持」→ 断言红灯）；预期 2：卡片不出现绿勾、出现
 * 「错误详情」入口；预期 3：弹层能找到失败方法名与 swift test 命令。
 * 单号：BUG-20261215-018（EXPECT-04）。
 */
test('SC-04 整文件部分失败判失败且错误详情可定位', async function testSwiftWholeFilePartialFailureLocatable(t) {
  const swiftCalls = [];
  const { f, itemId } = await f_openSwiftBoard(t, {
    swiftCalls,
    responses: {
      [`${f_TARGET}.${f_SUITE}/testSave`]: { status: 0, stdout: f_passOutput(['testSave']) },
      [`${f_TARGET}.${f_SUITE}/testDelete`]: { status: 1, stdout: f_failOutput(['testSave', 'testDelete']) },
    },
  });
  const card = await f_openCasesTab(f, itemId);
  await expect(card.locator('.cr-code'), 'Swift 卡源码切片应渲染').toHaveCount(1);
  // 输入：点「运行整个文件」，捕获同一请求的响应
  const runResponse = f.page.waitForResponse((r) => r.url().includes('/api/testing/case-run'));
  await card.locator('.cr-runfile').click();
  const r = await runResponse;
  const body = await r.json();
  // 预期 1：运行完成但判不通过（修复前 400「暂不支持」→ 断言红灯）
  assert.equal(r.status(), 200, `整文件运行应完成：${JSON.stringify(body)}`);
  assert.equal(body.passed, false, `有方法失败应判不通过：${JSON.stringify(body)}`);
  // 预期 2：卡片不出现绿勾，出现「错误详情」入口
  await expect(card.locator('.badge-ok'), '有方法失败不得显示绿勾').toHaveCount(0);
  await expect(card.locator('.tips-btn'), '失败应出现错误详情入口').toHaveCount(1);
  // 输入：打开错误详情
  await card.locator('.tips-btn').click();
  const tips = f.page.locator('.case-tips');
  // 预期 3：弹层能定位失败方法与 swift test 命令
  await expect(tips, '错误详情应包含失败方法名').toContainText('testDelete');
  await expect(tips, '错误详情应包含 swift test 命令').toContainText('swift test');
});

/**
 * 场景：SC-05 方法定位失败不执行命令——登记的方法在文件里不存在时返回定位错误，不发起 swift。
 * 输入：【接口】POST /api/testing/case-run 单跑不存在的方法 testGhost（页面「运行」同一接口）。
 * 预期：定位失败即拒绝且不发起 swift（下列各项逐条成立）。
 * 预期 1：返回明确的「未找到方法」定位错误（修复前是「不支持单用例」拒绝文案 → 断言红灯）；预期 2：
 * swift 账本为零条调用。
 * 单号：BUG-20261215-018（EXPECT-05）。
 */
test('SC-05 方法定位失败不执行命令', async function testSwiftRunUnknownMethodExecutesNothing(t) {
  const swiftCalls = [];
  const { f } = await f_openSwiftBoard(t, { swiftCalls, responses: {} });
  // 输入：单跑文件里不存在的方法
  const r = await f.environment.http.request('POST', `/api/testing/case-run${f_PROJECT_Q}`, { path: f_SWIFT_FILE, method: 'testGhost' });
  // 预期 1：定位失败按引用解析口径报错
  assert.equal(r.status, 400, `方法定位失败应拒绝：${JSON.stringify(r.json)}`);
  assert.match(String(r.json.error), /未找到方法/, `错误应指向方法定位失败：${r.json.error}`);
  // 预期 2：不执行任何 swift 命令
  assert.deepEqual(swiftCalls, [], `不应执行 swift 命令：${JSON.stringify(swiftCalls)}`);
});

/**
 * 场景：SC-06 整文件运行枚举不到测试方法不执行命令——文件内没有 test 前缀或 @Test 方法时，
 * 「运行整个文件」返回明确提示、不判通过、不发起任何 swift test（EXPECT-02 枚举空分支，
 * 开发阶段新增用例：随实现写出即绿）。
 * 输入：【文件】ExampleTests.swift 只含非测试辅助方法 save() / remove()（无 test 前缀、无 @Test）；
 * 【接口】POST /api/testing/case-run 整文件运行该文件（页面「运行整个文件」同一接口）。
 * 预期：枚举不到测试方法即拒绝且不发起 swift（下列各项逐条成立）。
 * 预期 1：400 拒绝且错误指向「文件中未发现测试方法」；预期 2：swift 账本为零条调用。
 * 单号：BUG-20261215-018（EXPECT-02）。
 */
test('SC-06 整文件枚举不到测试方法不执行命令', async function testSwiftWholeFileNoMethodsExecutesNothing(t) {
  const swiftCalls = [];
  const { f } = await f_openSwiftBoard(t, {
    swiftCalls,
    responses: {},
    swiftSource: [
      'struct ExampleTests {',
      '    /// 保存（辅助方法，非测试）',
      '    func save() {',
      '        #expect(Bool(true))',
      '    }',
      '',
      '    /// 删除（辅助方法，非测试）',
      '    func remove() {',
      '        #expect(Bool(true))',
      '    }',
      '}',
      '',
    ].join('\n'),
  });
  // 输入：整文件运行不含测试方法的 Swift 文件
  const r = await f.environment.http.request('POST', `/api/testing/case-run${f_PROJECT_Q}`, { path: f_SWIFT_FILE, method: 'testSave', wholeFile: true });
  // 预期 1：枚举不到测试方法返回明确提示，不判通过
  assert.equal(r.status, 400, `枚举不到测试方法应拒绝：${JSON.stringify(r.json)}`);
  assert.match(String(r.json.error), /文件中未发现测试方法/, `错误应指向未发现测试方法：${r.json.error}`);
  // 预期 2：不执行任何 swift 命令
  assert.deepEqual(swiftCalls, [], `不应执行 swift 命令：${JSON.stringify(swiftCalls)}`);
});
