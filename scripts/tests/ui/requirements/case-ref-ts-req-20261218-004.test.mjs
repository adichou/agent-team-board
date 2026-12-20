// REQ-20261218-004 红灯与护栏用例：测试用例页签的栈语言围栏卡片（SPEC-02 / SPEC-04 / SPEC-06 / SPEC-07）。
// 覆盖面：code-ref-ts 围栏在看板「测试用例」页签渲染为引用卡片并展示 TS 源码切片（SC-05，
// SPEC-02 围栏白名单按栈语言清单 + SPEC-04 TS 使用自己的围栏）；ts 围栏方法缺失时显示块级
// 错误且不影响同页其他卡片（SC-06，SPEC-07）；护栏（不登记、不计红灯）——旧 code-ref-js 围栏
// 指向 .ts 文件仍渲染可运行卡片（SPEC-06 兼容）、code-ref-java 保留展示卡片（人工作答第 1 轮
// q1：栈清单未包含 Java parser 时保留现有卡片与反馈）、未登记后缀（python）仍按普通代码块。
// 分区依据：scripts/web 页面行为用例，ui 分区（requirements），经 i_openReqBoard 真实启动
// atb serve 并导航首页；展示型卡片不触发测试命令，无需命令替身。
// 实现前红灯：前端围栏白名单与服务端解析尚未支持 ts——SC-05 / SC-06 红在卡片缺失的行为断言
//（ERR_ASSERTION / toHaveCount 不符）；护栏三条当前即绿，实现后必须保持绿。
import { test } from 'node:test';
import { expect } from '@playwright/test'; // 仅用于等待与页面断言，决定性计数断言留 assert 说明
import assert from 'node:assert/strict';
import { i_openReqBoard, i_boardData, i_item } from '../../lib/lite-board.mjs';
import { i_openItem, i_SEL, i_drawerTab } from '../../lib/req-selectors.mjs';

const f_PROJECT_ROOT = '/mock/case-ref-ts-project';
const f_TS_FILE = 'scripts/tests/home.test.ts';

// 真实 TS 语法形态的最小测试夹具：interface 与类型标注（extensionless 相对导入不在展示路径，
// 不真实执行，node 命令边界由运行用例条目负责）。
const f_TS_SOURCE = [
  'interface PreviewHandle {',
  '  port: number;',
  '  ready(): Promise<boolean>;',
  '}',
  '',
  '// 启动预览后在真实浏览器等待首页完成渲染。',
  "test('首页展示首关按钮', async function testHomeRenders(t): Promise<void> {",
  '  const handle: PreviewHandle = { port: 1 };',
  '});',
  '',
].join('\n');

const f_JAVA_SOURCE = [
  'public class ExampleTest {',
  '  @Test',
  '  public void testSave() {',
  '    doSave(1);',
  '  }',
  '}',
  '',
].join('\n');

// 私有：引用块文本（JSON 两字段，与登记口径一致）。
const f_refBlock = (lang, path, method) => ['```code-ref-' + lang, JSON.stringify({ path, method }), '```'].join('\n');

// 私有：页面项目与全部源码留内存卷；展示路径不触发测试命令。
const f_itemOf = (testCasesMd) => i_item(1, { docs: { 'test-cases.md': testCasesMd } });
const f_boardData = (item) => i_boardData({
  items: [item],
  projectRoot: f_PROJECT_ROOT,
  seed(volume) {
    volume.mkdirSync(`${f_PROJECT_ROOT}/scripts/tests`, { recursive: true });
    volume.writeFileSync(`${f_PROJECT_ROOT}/${f_TS_FILE}`, f_TS_SOURCE);
    volume.writeFileSync(`${f_PROJECT_ROOT}/scripts/tests/other.test.mjs`, "test('另一例', function testOtherCase() {});\n");
    volume.mkdirSync(`${f_PROJECT_ROOT}/src`, { recursive: true });
    volume.writeFileSync(`${f_PROJECT_ROOT}/src/ExampleTest.java`, f_JAVA_SOURCE);
  },
});

// 私有：打开条目并进入测试用例页签，等待渲染落定（加载占位消失）。
async function f_openCasesTab(t, testCasesMd) {
  const item = f_itemOf(testCasesMd);
  const f = await i_openReqBoard(t, f_boardData(item));
  await i_openItem(f, item.id);
  await f.page.locator(i_drawerTab('cases')).click();
  await f.page.locator(`${i_SEL.docView} p.muted`, { hasText: '加载中…' }).waitFor({ state: 'detached' });
  return f;
}

// 私有：与元素类型无关的卡片定位（运行全部工具栏会占用 nth-of-type 位）。
const f_cardOf = (n) => `#docView .coderef >> nth=${n - 1}`;

/** 场景：SC-05 code-ref-ts 围栏渲染为引用卡片并展示 TS 源码切片（SPEC-02 / SPEC-04）。
 * 实现前红灯：前端白名单与服务端解析不支持 ts 围栏，页面不产出引用卡片。
 * 输入：test-cases.md 含一个 code-ref-ts 围栏（指向 .ts 文件的具名回调）；【页面】真实看板。
 * 预期：围栏位置出现引用卡片，头部含文件路径与方法名、语言标注 TS，正文展示服务端解析的
 *       方法切片（含紧邻注释与具名回调原文）。
 * 单号：REQ-20261218-004（SPEC-02 / SPEC-04）
 */
test('SC-05 ts 围栏渲染为引用卡片', async function testTsFenceRendersCaseCard(t) {
  // 输入：仅含一个 ts 围栏的用例文档。
  const md = ['# 测试用例', '', '### 用例 1（TS）', '', f_refBlock('ts', f_TS_FILE, 'testHomeRenders'), ''].join('\n');
  const f = await f_openCasesTab(t, md);
  const doc = f.page.locator(i_SEL.docView);

  // 预期 1：围栏渲染为引用卡片（限界等待渲染落定后以 node:assert 计数裁决——当前白名单不处理
  // ts，卡片缺失，红灯为 ERR_ASSERTION）。
  await doc.locator('.coderef').first().waitFor({ state: 'attached', timeout: 5000 }).catch(() => {});
  assert.equal(await doc.locator('.coderef').count(), 1, 'ts 围栏应渲染一张引用卡片（实际 0 张：白名单不处理 ts）');
  await expect(f.page.locator(f_cardOf(1)).locator('.cr-path'), '卡片头部应含文件路径').toHaveText(f_TS_FILE);
  await expect(f.page.locator(f_cardOf(1)).locator('.cr-method'), '卡片头部应含方法名').toHaveText('testHomeRenders');

  // 预期 2：正文展示服务端解析的切片（含紧邻注释与方法原文），不是文档内文本。
  await expect(f.page.locator(f_cardOf(1)).locator('.cr-code'), '卡片正文应含紧邻方法级注释').toContainText('等待首页完成渲染');
  await expect(f.page.locator(f_cardOf(1)).locator('.cr-code'), '卡片正文应含方法原文').toContainText('async function testHomeRenders');
});

/** 场景：SC-06 ts 围栏方法缺失时块级报错且不影响同页其他卡片（SPEC-07）。
 * 实现前红灯：ts 围栏不进解析路径，错误卡片与隔离行为无从发生。
 * 输入：test-cases.md 含一个指向不存在方法的 ts 围栏与一个正常 js 围栏；【页面】真实看板。
 * 预期：ts 块位置显示「未找到方法」块级错误，js 卡片照常渲染可运行。
 * 单号：REQ-20261218-004（SPEC-07）
 */
test('SC-06 ts 围栏方法缺失块级报错', async function testTsFenceMissingMethodShowsBlockError(t) {
  // 输入：坏方法名 ts 围栏 + 正常 js 围栏同页（js 夹具随项目世界一并播种）。
  const md = [
    '# 测试用例',
    '',
    f_refBlock('ts', f_TS_FILE, 'testNoSuchMethod'),
    '',
    f_refBlock('js', 'scripts/tests/other.test.mjs', 'testOtherCase'),
    '',
  ].join('\n');
  const f = await f_openCasesTab(t, md);
  const doc = f.page.locator(i_SEL.docView);
  // 预期 1：ts 块显示块级错误并点名方法（限界等待 js 卡渲染落定后以 node:assert 计数与文本裁决
  // ——当前 ts 围栏不处理，错误卡缺失，红灯为 ERR_ASSERTION）。
  await f.page.locator(f_cardOf(2)).waitFor({ state: 'attached', timeout: 5000 }).catch(() => {});
  assert.equal(await doc.locator('.coderef').count(), 2, '同页应有两张引用卡（错误卡 + js 卡，实际缺 ts 错误卡）');
  const firstCardText = await f.page.locator(f_cardOf(1)).textContent();
  assert.match(firstCardText ?? '', /testNoSuchMethod/, 'ts 块应显示未找到方法的块级错误并点名方法');
  // 预期 2：同页 js 卡片不受影响、仍可运行。
  await expect(f.page.locator(f_cardOf(2)).locator('.cr-method'), 'js 卡片应照常渲染').toHaveText('testOtherCase');
  await expect(f.page.locator(f_cardOf(2)).locator('.cr-run'), 'js 卡片应保留运行按钮').toHaveCount(1);
});

/** 场景：护栏（不登记）兼容与豁免回归——旧 code-ref-js 围栏指向 .ts 文件仍渲染可运行卡片
 *（SPEC-06）；code-ref-java 保留展示卡片（人工作答 q1）；未登记后缀按普通代码块。
 * 输入：test-cases.md 同页含 js→.ts、java、python 三种围栏；【页面】真实看板。
 * 预期：js 卡渲染可运行并按 TS 解析切片；java 卡仅展示源码无运行按钮；python 围栏不转卡片。
 * 单号：REQ-20261218-004（SPEC-06 / q1 回归护栏）
 */
test('护栏 兼容围栏与未登记后缀', async function testLegacyJsJavaFencesStillWork(t) {
  // 输入：三种围栏同页的用例文档。
  const md = [
    '# 测试用例',
    '',
    f_refBlock('js', f_TS_FILE, 'testHomeRenders'),
    '',
    f_refBlock('java', 'src/ExampleTest.java', 'testSave'),
    '',
    '```code-ref-python',
    JSON.stringify({ path: 'src/x.py', method: 'test_py' }),
    '```',
    '',
  ].join('\n');
  const f = await f_openCasesTab(t, md);
  const doc = f.page.locator(i_SEL.docView);

  // 预期 1：旧 js 围栏指向 .ts 仍渲染可运行卡片，切片按 TS 解析（含方法原文）。
  await expect(doc.locator('.coderef'), 'js 与 java 围栏各渲染一张卡片，python 不转卡片').toHaveCount(2);
  await expect(f.page.locator(f_cardOf(1)).locator('.cr-code'), '旧 js 围栏切片应含 TS 方法原文').toContainText('async function testHomeRenders');
  await expect(f.page.locator(f_cardOf(1)).locator('.cr-run'), '旧 js 围栏卡片应保留运行按钮').toHaveCount(1);

  // 预期 2：java 围栏保留展示卡片（无运行按钮），不退回普通代码块。
  await expect(f.page.locator(f_cardOf(2)).locator('.cr-code'), 'java 卡片应展示源码').toContainText('public void testSave');
  await expect(f.page.locator(f_cardOf(2)).locator('.cr-run'), 'java 卡片应无运行按钮').toHaveCount(0);

  // 预期 3：python 围栏按普通代码块渲染。
  await expect(doc.locator('pre:not(.cr-code)').filter({ hasText: 'test_py' }), '未登记后缀应保持普通代码块').toHaveCount(1);
});
