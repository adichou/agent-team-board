// REQ-20261107-001 测试用例页签页面用例（黑盒）：Markdown 渲染、code-ref 引用卡片、
// JS 单用例运行状态机、块级错误隔离与空态。服务端行为经真实看板服务（lite 世界），
// node --test 命令经 lite-cmd 用户命令替身按模式回放 TAP 输出。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { openReqBoard, boardData, item, PROJECT_ROOT } from '../lite-board.mjs';
import { openItem, SEL, drawerTab } from '../requirements/req-selectors.mjs';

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

// node 命令替身：按 --test-name-pattern 模式回放 TAP（α 通过 / β 失败），并记录收到的 argv。
// delayMs > 0 时异步延迟回包：让「运行中（禁用）」中间态可被稳定断言（同步回包过快会跳过）。
function installNodeStub({ delayMs = 0 } = {}) {
  const calls = [];
  mgr.t_defineUserCommand('node', {
    pkg_run(argv, ctx, proc) {
      calls.push(argv.join(' '));
      const fire = () => {
        if (String(argv).includes('通过用例α')) {
          proc.stdout.write('TAP version 13\n# Subtest: 通过用例α\nok 1 - 通过用例α\n  ---\n  duration_ms: 0.5\n  ...\n1..1\n# pass 1\n# fail 0\n');
          proc.emit('exit', 0, null);
          proc.emit('close', 0, null);
          return;
        }
        if (String(argv).includes('失败用例β')) {
          proc.stdout.write('TAP version 13\n# Subtest: 失败用例β\nnot ok 1 - 失败用例β\n  ---\n  error: |-\n    断言失败说明\n  ...\n1..1\n# pass 0\n# fail 1\n');
          proc.emit('exit', 1, null);
          proc.emit('close', 1, null);
          return;
        }
        proc.stdout.write('TAP version 13\n1..0\n');
        proc.emit('exit', 0, null);
        proc.emit('close', 0, null);
      };
      if (delayMs > 0) setTimeout(fire, delayMs);
      else fire();
    },
  });
  return calls;
}

const cardOf = (n) => `#docView .coderef:nth-of-type(${n})`;

/** 场景：测试用例页签按 Markdown 渲染文档，code-ref-js/java/swift 渲染为引用卡片且仅 JS 有运行按钮。
 * 单号：REQ-20261107-001。 */
test('测试用例页签 Markdown 与引用卡片渲染', async t => {
  // 输入：含标题/列表/表格/行内代码/普通围栏与三种 code-ref 围栏的 test-cases.md；项目根含对应源码文件
  const a = item(1, { docs: { 'test-cases.md': CASES_MD } });
  const f = await openReqBoard(t, boardData({ items: [a], seed: seedFixture }));
  await openItem(f, a.id);
  await f.page.locator(drawerTab('cases')).click();
  const doc = f.page.locator(SEL.docView);
  // 预期 1：Markdown 结构齐全（标题/列表/表格/行内代码/普通围栏），且普通围栏不转为引用卡片
  await expect(doc.locator('h1')).toHaveText('测试用例');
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

/** 场景：JS 单用例运行状态机——运行中禁用、通过提勾、失败 tips 详情、再次运行清除旧结果、两块互不串联。
 * 单号：REQ-20261107-001。 */
test('JS 单用例运行状态机与结果归属', async t => {
  // 输入：两个可运行 JS 引用块；node 替身按用例名回放通过/失败 TAP
  const a = item(1, { docs: { 'test-cases.md': CASES_MD } });
  const f = await openReqBoard(t, boardData({ items: [a], seed: seedFixture }));
  const nodeCalls = installNodeStub({ delayMs: 250 });
  await openItem(f, a.id);
  await f.page.locator(drawerTab('cases')).click();
  const first = f.page.locator(cardOf(1)).locator('.cr-run');
  const second = f.page.locator(cardOf(2)).locator('.cr-run');
  // 预期 1：运行中按钮禁用防重复，通过后显示绿色提勾且可再次运行
  await first.click();
  await expect(first).toBeDisabled();
  await expect(first).toHaveText('运行中…');
  await expect(f.page.locator(cardOf(1)).locator('.badge-ok')).toHaveText('✓');
  await expect(first).toBeEnabled();
  await expect(first).toHaveText('运行');
  // 预期 2：失败块显示错误详情 tips 且不出现提勾；再次运行清除旧结果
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
  // 预期 3：再次运行先清除上次结果；两块状态互不串联
  await first.click();
  await expect(f.page.locator(cardOf(1)).locator('.badge-ok')).toHaveCount(0);
  await expect(f.page.locator(cardOf(1)).locator('.tips-btn')).toHaveCount(0);
  await expect(f.page.locator(cardOf(1)).locator('.badge-ok')).toHaveText('✓');
  await expect(f.page.locator(cardOf(2)).locator('.tips-btn')).toHaveCount(1);
  // 命令形态：node --test --test-name-pattern 精确锚定用例名 + 测试文件
  assert.ok(nodeCalls.length >= 3, '至少三次真实派发 node 替身');
  assert.match(nodeCalls[0], /^--test --test-name-pattern \^通过用例α\$ .*demo\.test\.mjs$/, '命令应为 node --test 精确模式');
});

/** 场景：JSON 无效与文件缺失的块级错误只影响对应块；缺 test-cases.md 显示明确空态。
 * 单号：REQ-20261107-001。 */
test('引用块错误隔离与缺文档空态', async t => {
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
  const doc = f.page.locator(SEL.docView);
  // 预期 1：坏块显示块级错误（JSON 提示 / 引用错误），正常块继续渲染，整页不空白
  await expect(doc.locator('.coderef')).toHaveCount(3);
  await expect(doc.locator('.coderef').first().locator('.cr-error')).toContainText('path 与 method');
  await expect(doc.locator('.coderef').nth(1).locator('.cr-error')).toContainText('无法解析方法源码');
  await expect(doc.locator('.coderef').nth(2).locator('.cr-run')).toHaveCount(1);
  await expect(doc.locator('h1')).toHaveText('测试用例');
  // 预期 2：无 test-cases.md 的条目显示「暂无测试用例文档」空态而非占位提示
  await openItem(f, b.id);
  await f.page.locator(drawerTab('cases')).click();
  await expect(f.page.locator(`${SEL.docView} [data-cases-empty]`)).toHaveText('暂无测试用例文档');
});
