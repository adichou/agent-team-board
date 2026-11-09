// REQ-20261107-001 测试用例页签页面 blackbox 用例：真实页面与生产前后端（lite 世界，经
// lite-board 装配），覆盖 Markdown 渲染、code-ref 引用卡片、JS 单用例运行状态机、块级错误隔离
// 与空态。服务端解析经真实 /api/testing/case-source；node --test 经 lite-cmd 用户命令替身按
// --test-name-pattern 模式回放 TAP，运行中中间态以 Promise 闸门稳定呈现（不依赖固定时长）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { openReqBoard, boardData, item, PROJECT_ROOT } from '../lite-board.mjs';
import { openItem, SEL, drawerTab } from './req-selectors.mjs';

const DEMO_TEST_FILE = 'scripts/tests/demo.test.mjs';

const DEMO_SOURCE = [
  'import { test } from "node:test";',
  'import assert from "node:assert/strict";',
  '',
  '/**',
  ' * 目标：运行状态机',
  ' * 场景：通过用例（自动）',
  ' */',
  'test("通过用例α", function passCase() {',
  '  assert.ok(true, "预期 1：通过");',
  '});',
  '',
  '/**',
  ' * 目标：运行状态机',
  ' * 场景：失败用例（自动）',
  ' */',
  'test("失败用例β", function failCase() {',
  '  assert.ok(false, "断言失败说明");',
  '});',
  '',
].join('\n');

const JAVA_SOURCE = [
  'public class ExampleTest {',
  '  /** 保存用例 */',
  '  public void testSave() {',
  '    doSave(1);',
  '  }',
  '}',
  '',
].join('\n');

const SWIFT_SOURCE = [
  'struct ExampleTests {',
  '  /// 保存用例',
  '  func testSave() {',
  '    print(1)',
  '  }',
  '}',
  '',
].join('\n');

const CASES_MD = [
  '# 测试用例',
  '',
  '- 用例清单见下表',
  '- 引用块展示当前源码',
  '',
  '| # | 用例 | 优先级 |',
  '| - | ---- | ------ |',
  '| 1 | 通过用例α | P0 |',
  '',
  '全量命令：`npm test`',
  '',
  '```bash',
  'node --test scripts/tests/demo.test.mjs',
  '```',
  '',
  '### 用例 1（JS，可运行）',
  '',
  '```code-ref-js',
  JSON.stringify({ path: DEMO_TEST_FILE, method: 'passCase' }, null, 2),
  '```',
  '',
  '### 用例 2（JS，失败反馈）',
  '',
  '```code-ref-js',
  JSON.stringify({ path: DEMO_TEST_FILE, method: 'failCase' }, null, 2),
  '```',
  '',
  '### 其他语言（仅展示源码）',
  '',
  '```code-ref-java',
  JSON.stringify({ path: 'src/ExampleTest.java', method: 'testSave' }, null, 2),
  '```',
  '',
  '```code-ref-swift',
  JSON.stringify({ path: 'Tests/ExampleTests.swift', method: 'testSave' }, null, 2),
  '```',
  '',
].join('\n');

function seedFixture(filesystem) {
  filesystem.writeFileSync(`${PROJECT_ROOT}/${DEMO_TEST_FILE}`, DEMO_SOURCE);
  filesystem.writeFileSync(`${PROJECT_ROOT}/src/ExampleTest.java`, JAVA_SOURCE);
  filesystem.writeFileSync(`${PROJECT_ROOT}/Tests/ExampleTests.swift`, SWIFT_SOURCE);
}

// TAP 回放包构造：与 node --test 单用例运行的真实输出形态对齐（顶层 ok/not ok 行 + 汇总行）。
const TAP_OK = (name) => ({ exit: 0, stdout: `TAP version 13\n# Subtest: ${name}\nok 1 - ${name}\n  ---\n  duration_ms: 0.5\n  ...\n1..1\n# pass 1\n# fail 0\n` });
const TAP_NOT_OK = (name, detail) => ({ exit: 1, stdout: `TAP version 13\n# Subtest: ${name}\nnot ok 1 - ${name}\n  ---\n  duration_ms: 0.5\n  failure: |-\n    ${detail}\n  ...\n1..1\n# pass 0\n# fail 1\n` });

// node 命令替身：lite-cmd 用户命令（/mock/bin/node 遮蔽系统命令，卷复位即清，须在 openReqBoard
// 后定义）。scripts 为「模式 → 回放序列」表（同模式多次运行按序取用，耗尽即抛，防静默漏回放），
// 记录取到的完整 argv；gateFirstPattern 的首次派发挂到闸门 Promise——测试先断言「运行中」中间态
// 再放行，不依赖固定时长睡眠。
function installNodeStub(scripts, gateFirstPattern = null) {
  const calls = [];
  const queues = new Map(scripts.map(([pattern, replays]) => [pattern, [...replays]]));
  let releaseGate = null;
  const gate = new Promise((resolve) => { releaseGate = resolve; });
  let gateUsed = false;
  mgr.t_defineUserCommand('node', {
    pkg_run(argv, ctx, proc) {
      const pattern = argv[argv.indexOf('--test-name-pattern') + 1] ?? '';
      calls.push(argv.join(' '));
      const queue = queues.get(pattern);
      const replay = queue && queue.length ? queue.shift() : null;
      if (!replay) throw new Error(`node 替身未登记模式回放：${pattern}`);
      const fire = () => {
        if (replay.stdout) proc.stdout.write(replay.stdout);
        if (replay.stderr) proc.stderr.write(replay.stderr);
        proc.emit('exit', replay.exit, null);
        proc.emit('close', replay.exit, null);
      };
      if (gateFirstPattern && pattern === gateFirstPattern && !gateUsed) {
        gateUsed = true;
        gate.then(fire);
      } else {
        fire();
      }
    },
  });
  return { calls, releaseGate };
}

// REQ-20261107-001 运行全部工具栏是 #docView 内新增 div，会占用 nth-of-type 位——改用与
// 元素类型无关的 nth= 引擎按 .coderef 匹配序定位卡片。
const cardOf = (n) => `#docView .coderef >> nth=${n - 1}`;

// 等待测试用例页签渲染落定：「加载中…」占位被真实内容整块替换（从 DOM 消失）后再断言。
// 只等待不断言：占位消失是渲染完成的可观察条件，不是被测业务规格——用 waitFor(detached)
// 而非 expect，等待超时不冒充断言失败，断言全部留在各用例体内。
const awaitCasesRendered = async (f) => {
  await f.page.locator(`${SEL.docView} p.muted`, { hasText: '加载中…' }).waitFor({ state: 'detached' });
};

/** 场景：测试用例页签按 Markdown 渲染文档，code-ref-js/java/swift 渲染为引用卡片且仅 JS 有运行按钮。
 * 单号 REQ-20261107-001。 */
test('SC-CASES-TAB-01 测试用例页签 Markdown 与引用卡片渲染', async function testCasesTabRendersMarkdownAndRefCards(t) {
  // 输入：含标题/列表/表格/行内代码/普通围栏与三种 code-ref 围栏的 test-cases.md；项目根含对应源码文件
  const a = item(1, { docs: { 'test-cases.md': CASES_MD } });
  const f = await openReqBoard(t, boardData({ items: [a], seed: seedFixture }));
  await openItem(f, a.id);
  await f.page.locator(drawerTab('cases')).click();
  await awaitCasesRendered(f);
  const doc = f.page.locator(SEL.docView);
  // 预期 1：文档自带一级标题被剥除（与页签名、条目标题重复，h1 不出现），其余 Markdown 结构
  // 齐全（小节标题/列表/表格/行内代码/普通围栏），且普通围栏不转为引用卡片
  await expect(doc.locator('h1')).toHaveCount(0);
  await expect(doc.locator('h3').first()).toHaveText('用例 1（JS，可运行）');
  await expect(doc.locator('li').first()).toContainText('用例清单见下表');
  await expect(doc.locator('table td').first()).toContainText('1');
  await expect(doc.locator('code').filter({ hasText: 'npm test' })).toHaveCount(1);
  await expect(doc.locator('pre:not(.cr-code) code.language-bash')).toHaveCount(1);
  // 预期 2：三个引用卡片头部含路径与方法，源码高亮，运行按钮仅出现在 JS 卡片
  await expect(doc.locator('.coderef')).toHaveCount(4);
  await expect(doc.locator('.coderef').first().locator('.cr-path')).toHaveText(DEMO_TEST_FILE);
  await expect(doc.locator('.coderef').first().locator('.cr-method')).toHaveText('passCase');
  await expect(doc.locator('.coderef .cr-run')).toHaveCount(2);
  await expect(doc.locator('.coderef').nth(2).locator('.cr-lang')).toHaveText('Java');
  await expect(doc.locator('.coderef').nth(2).locator('.cr-run')).toHaveCount(0);
  await expect(f.page.locator(cardOf(4)).locator('.cr-code code.language-swift')).toContainText('func testSave()');
  await expect(f.page.locator(cardOf(4)).locator('.cr-run')).toHaveCount(0);
  // 预期 3：卡片源码来自服务端解析（含紧邻注释与完整方法），非文档内文本
  await expect(f.page.locator(cardOf(1)).locator('.cr-code')).toContainText('目标：运行状态机');
  await expect(f.page.locator(cardOf(1)).locator('.cr-code')).toContainText('test("通过用例α", function passCase()');
  assert.ok(f.requests('GET', /\/api\/testing\/case-source/).length >= 4, '每个引用块应向服务端请求解析');
});

/** 场景：JS 单用例运行状态机——运行中禁用防重复、通过提勾、失败 tips 详情、再次运行以新结果替换
 * 旧结果、两块互不串联。
 * 单号 REQ-20261107-001。 */
test('SC-CASES-TAB-02 JS 单用例运行状态机与结果归属', async function testSingleCaseRunStateMachineAndResultOwnership(t) {
  // 输入：两个可运行 JS 引用块；node 替身按模式回放 TAP（α 首次经闸门挂起观察运行中态，随后通过
  // → 再次运行失败；β 失败）
  const a = item(1, { docs: { 'test-cases.md': CASES_MD } });
  const f = await openReqBoard(t, boardData({ items: [a], seed: seedFixture }));
  const { calls: nodeCalls, releaseGate } = installNodeStub([
    ['^通过用例α$', [TAP_OK('通过用例α'), TAP_NOT_OK('通过用例α', '二次运行失败说明')]],
    ['^失败用例β$', [TAP_NOT_OK('失败用例β', '断言失败说明')]],
  ], '^通过用例α$');
  await openItem(f, a.id);
  await f.page.locator(drawerTab('cases')).click();
  await awaitCasesRendered(f);
  const first = f.page.locator(cardOf(1)).locator('.cr-run');
  const second = f.page.locator(cardOf(2)).locator('.cr-run');
  // 预期 1：运行中按钮禁用防重复（闸门挂起期间稳定可断言），放行后显示绿色提勾且可再次运行
  await first.click();
  await expect(first).toBeDisabled();
  await expect(first).toHaveText('运行中…');
  releaseGate();
  await expect(f.page.locator(cardOf(1)).locator('.badge-ok')).toHaveText('✓');
  await expect(first).toBeEnabled();
  await expect(first).toHaveText('运行');
  // 预期 2：失败块显示错误详情 tips 且不出现提勾
  await second.click();
  await expect(f.page.locator(cardOf(2)).locator('.badge-ok')).toHaveCount(0);
  await f.page.locator(cardOf(2)).locator('.tips-btn').click();
  const tips = f.page.locator('.case-tips');
  await expect(tips).toContainText('失败用例β');
  await expect(tips).toContainText(DEMO_TEST_FILE);
  await expect(tips).toContainText('node --test --test-name-pattern');
  await expect(tips).toContainText('断言失败说明');
  await tips.locator('.close').click();
  await expect(tips).toHaveCount(0);
  // 预期 3：再次运行以新结果替换旧结果（提勾清除、改显失败详情）；两块状态互不串联
  await first.click();
  await expect(f.page.locator(cardOf(1)).locator('.badge-ok')).toHaveCount(0);
  await expect(f.page.locator(cardOf(1)).locator('.tips-btn')).toHaveCount(1);
  await expect(f.page.locator(cardOf(2)).locator('.tips-btn')).toHaveCount(1);
  // 命令形态：node --test --test-name-pattern 精确锚定用例名 + 测试文件
  assert.ok(nodeCalls.length >= 3, '至少三次真实派发 node 替身');
  assert.match(nodeCalls[0], /^--test --test-name-pattern \^通过用例α\$ .*demo\.test\.mjs$/, '命令应为 node --test 精确模式');
});

/** 场景：JSON 无效与文件缺失的块级错误只影响对应块；缺 test-cases.md 显示明确空态。
 * 单号 REQ-20261107-001。 */
test('SC-CASES-TAB-03 引用块错误隔离与缺文档空态', async function testRefBlockErrorIsolationAndEmptyState(t) {
  // 输入：坏 JSON 块 + 指向不存在文件的块 + 正常块同页；对照条目无 test-cases.md
  const brokenMd = [
    '# 测试用例',
    '',
    '```code-ref-js',
    '{ 不是 JSON }',
    '```',
    '',
    '```code-ref-js',
    JSON.stringify({ path: 'scripts/tests/missing.test.mjs', method: 'ghostCase' }),
    '```',
    '',
    '```code-ref-js',
    JSON.stringify({ path: DEMO_TEST_FILE, method: 'passCase' }),
    '```',
    '',
  ].join('\n');
  const a = item(1, { docs: { 'test-cases.md': brokenMd } });
  const b = item(2);
  const f = await openReqBoard(t, boardData({ items: [a, b], seed: seedFixture }));
  await openItem(f, a.id);
  await f.page.locator(drawerTab('cases')).click();
  await awaitCasesRendered(f);
  const doc = f.page.locator(SEL.docView);
  // 预期 1：坏块显示块级错误（JSON 提示 / 引用错误），正常块继续渲染，整页不空白；
  // 文档一级标题同样被剥除，不影响错误隔离
  await expect(doc.locator('.coderef')).toHaveCount(3);
  await expect(doc.locator('.coderef').first().locator('.cr-error')).toContainText('path 与 method');
  await expect(doc.locator('.coderef').nth(1).locator('.cr-error')).toContainText('无法解析方法源码');
  await expect(doc.locator('.coderef').nth(2).locator('.cr-run')).toHaveCount(1);
  await expect(doc.locator('h1')).toHaveCount(0);
  // 预期 2：无 test-cases.md 的条目显示「暂无测试用例文档」空态而非占位提示
  await openItem(f, b.id);
  await f.page.locator(drawerTab('cases')).click();
  await awaitCasesRendered(f);
  await expect(f.page.locator(`${SEL.docView} [data-cases-empty]`)).toHaveText('暂无测试用例文档');
});

/** 场景：「运行全部」逐个真实运行页签内全部可运行 JS 用例（Java／Swift 卡不参与），运行中
 * 工具栏与各卡按钮禁用防重复、进度逐卡推进，完成后结果逐卡归属，出现失败时显示失败导航；
 * 工具栏位于条目详情头部需求标题行右侧（靠右对齐），页签切换清空、切回随重渲染恢复。
 * 单号 REQ-20261107-001。 */
test('SC-CASES-TAB-04 运行全部状态机与逐卡结果归属', async function testRunAllStateMachineAndPerCardResults(t) {
  // 输入：CASES_MD（α、β 两个可运行 JS 块 + Java／Swift 仅展示块）；node 替身 α 通过（闸门
  // 挂起观察运行中中间态）、β 失败
  const a = item(1, { docs: { 'test-cases.md': CASES_MD } });
  const f = await openReqBoard(t, boardData({ items: [a], seed: seedFixture }));
  const { calls: nodeCalls, releaseGate } = installNodeStub([
    ['^通过用例α$', [TAP_OK('通过用例α')]],
    ['^失败用例β$', [TAP_NOT_OK('失败用例β', '断言失败说明')]],
  ], '^通过用例α$');
  await openItem(f, a.id);
  await f.page.locator(drawerTab('cases')).click();
  await awaitCasesRendered(f);
  const toolbar = f.page.locator('#drawer .drawer-title-row .cr-toolbar');
  const runAll = toolbar.locator('.cr-runall');
  // 预期 1：存在可运行 JS 用例时，工具栏出现在头部需求标题行内右侧（不在文档内容区）；
  // 点击后按钮禁用、显示进度，当前卡显示运行中、其余卡按钮同时禁用防并发单跑
  await expect(toolbar).toHaveCount(1);
  await expect(f.page.locator(`${SEL.docView} .cr-toolbar`)).toHaveCount(0);
  await expect(runAll).toBeEnabled();
  await expect(runAll).toHaveText('运行全部');
  await runAll.click();
  await expect(runAll).toBeDisabled();
  await expect(runAll).toHaveText('运行中…');
  await expect(toolbar.locator('.cr-runall-status')).toHaveText('运行全部进行中：0/2');
  await expect(f.page.locator(cardOf(1)).locator('.cr-run')).toBeDisabled();
  await expect(f.page.locator(cardOf(1)).locator('.cr-run')).toHaveText('运行中…');
  await expect(f.page.locator(cardOf(2)).locator('.cr-run')).toBeDisabled();
  await expect(f.page.locator(cardOf(2)).locator('.cr-run')).toHaveText('运行');
  // 预期 2：放行后逐卡出结果——α 绿勾、β 失败 tips；完成后按钮全部恢复可再次运行
  releaseGate();
  await expect(f.page.locator(cardOf(1)).locator('.badge-ok')).toHaveText('✓');
  await expect(f.page.locator(cardOf(2)).locator('.badge-ok')).toHaveCount(0);
  await expect(f.page.locator(cardOf(2)).locator('.tips-btn')).toHaveCount(1);
  await expect(runAll).toBeEnabled();
  await expect(runAll).toHaveText('运行全部');
  await expect(f.page.locator(cardOf(1)).locator('.cr-run')).toBeEnabled();
  await expect(f.page.locator(cardOf(2)).locator('.cr-run')).toBeEnabled();
  // 预期 3：存在失败时显示失败导航（↑／↓ 与失败计数）；恰好派发两次 node 命令（仅可运行 JS 块），
  // Java／Swift 块不发起任何运行请求
  await expect(toolbar.locator('.cr-nav')).toBeVisible();
  await expect(toolbar.locator('.cr-nav-status')).toHaveText('失败 1');
  assert.equal(nodeCalls.length, 2, '运行全部应恰好派发两次 node 命令（两个可运行 JS 用例）');
  assert.match(nodeCalls[0], /--test-name-pattern \^通过用例α\$/, '首个命令应精确锚定 α 用例');
  assert.match(nodeCalls[1], /--test-name-pattern \^失败用例β\$/, '第二个命令应精确锚定 β 用例');
  assert.equal(f.requests('POST', /\/api\/testing\/case-run/).length, 2, 'Java/Swift 块不应发起运行请求');
  // 预期 4：切走页签即清空头部工具栏，切回「测试用例」随重渲染重新出现，不残留旧工具栏
  await f.page.locator(drawerTab('info')).click();
  await expect(f.page.locator('#drawer .cr-toolbar')).toHaveCount(0);
  await f.page.locator(drawerTab('cases')).click();
  await awaitCasesRendered(f);
  await expect(toolbar).toHaveCount(1);
});

/** 场景：运行全部出现失败后，↑／↓ 在失败用例卡片间循环导航并高亮定位（wrap-around，↑ 反向）；
 * 全部通过时不显示失败导航并显示全部通过计数；不同条目结果互不串联。
 * 单号 REQ-20261107-001。 */
test('SC-CASES-TAB-05 失败用例上下导航与全部通过态', async function testFailedCaseNavigationAndAllPassedState(t) {
  // 输入：条目 A 三张 JS 卡（α 通过、β 失败、β 再失败）；条目 B 单张 α 卡（全部通过对照）
  const refBlock = (method) => ['```code-ref-js', JSON.stringify({ path: DEMO_TEST_FILE, method }, null, 2), '```', ''].join('\n');
  const navMd = ['# 测试用例', '', refBlock('passCase'), refBlock('failCase'), refBlock('failCase')].join('\n');
  const allPassMd = ['# 测试用例', '', refBlock('passCase')].join('\n');
  const a = item(1, { docs: { 'test-cases.md': navMd } });
  const b = item(2, { docs: { 'test-cases.md': allPassMd } });
  const f = await openReqBoard(t, boardData({ items: [a, b], seed: seedFixture }));
  const { calls: nodeCalls } = installNodeStub([
    ['^通过用例α$', [TAP_OK('通过用例α'), TAP_OK('通过用例α')]],
    ['^失败用例β$', [TAP_NOT_OK('失败用例β', '断言失败说明'), TAP_NOT_OK('失败用例β', '二次失败说明')]],
  ]);
  await openItem(f, a.id);
  await f.page.locator(drawerTab('cases')).click();
  await awaitCasesRendered(f);
  const toolbarA = f.page.locator('#drawer .drawer-title-row .cr-toolbar');
  await toolbarA.locator('.cr-runall').click();
  // 预期 1：三卡结果各自归属（α 绿勾、两张 β 卡均失败 tips），导航计数为「失败 2」
  await expect(f.page.locator(cardOf(1)).locator('.badge-ok')).toHaveText('✓');
  await expect(f.page.locator(cardOf(2)).locator('.tips-btn')).toHaveCount(1);
  await expect(f.page.locator(cardOf(3)).locator('.tips-btn')).toHaveCount(1);
  await expect(toolbarA.locator('.cr-nav-status')).toHaveText('失败 2');
  // 预期 2：↓ 依次定位第一、第二张失败卡并高亮（cr-flash，旧高亮同步清除），计数 1/2 → 2/2；
  // 再 ↓ 从末尾循环回第一张
  await toolbarA.locator('.cr-nav-next').click();
  await expect(f.page.locator(cardOf(2))).toHaveClass(/cr-flash/);
  await expect(toolbarA.locator('.cr-nav-status')).toHaveText('失败 2 · 1/2');
  await toolbarA.locator('.cr-nav-next').click();
  await expect(f.page.locator(cardOf(3))).toHaveClass(/cr-flash/);
  await expect(f.page.locator(cardOf(2))).not.toHaveClass(/cr-flash/);
  await expect(toolbarA.locator('.cr-nav-status')).toHaveText('失败 2 · 2/2');
  await toolbarA.locator('.cr-nav-next').click();
  await expect(f.page.locator(cardOf(2))).toHaveClass(/cr-flash/);
  await expect(toolbarA.locator('.cr-nav-status')).toHaveText('失败 2 · 1/2');
  // 预期 3：↑ 反向回到上一张失败卡，计数同步回退
  await toolbarA.locator('.cr-nav-prev').click();
  await expect(f.page.locator(cardOf(3))).toHaveClass(/cr-flash/);
  await expect(toolbarA.locator('.cr-nav-status')).toHaveText('失败 2 · 2/2');
  // 预期 4：条目 B 单卡全部通过——状态显示全部通过计数，失败导航隐藏，不出现任何 tips
  await openItem(f, b.id);
  await f.page.locator(drawerTab('cases')).click();
  await awaitCasesRendered(f);
  const toolbarB = f.page.locator('#drawer .drawer-title-row .cr-toolbar');
  await toolbarB.locator('.cr-runall').click();
  await expect(f.page.locator(cardOf(1)).locator('.badge-ok')).toHaveText('✓');
  await expect(toolbarB.locator('.cr-runall-status')).toHaveText('全部通过（1 个用例）');
  await expect(toolbarB.locator('.cr-nav')).toBeHidden();
  await expect(f.page.locator(`${SEL.docView} .tips-btn`)).toHaveCount(0);
  assert.equal(nodeCalls.length, 4, '条目 A 三次 + 条目 B 一次共应派发 4 次 node 命令');
});
