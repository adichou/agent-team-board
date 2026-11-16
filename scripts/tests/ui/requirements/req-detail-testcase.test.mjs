// REQ-20261107-001 测试用例页签页面 blackbox 用例：真实页面与生产前后端（lite 世界，经
// lite-board 装配），覆盖 Markdown 渲染、code-ref 引用卡片、JS 单用例运行状态机、块级错误隔离
// 与空态。服务端解析经真实 /api/testing/case-source；node --test 经 lite-cmd-node 执行真实
// 夹具，运行中中间态由夹具握手闸门稳定呈现，不回放 TAP，不依赖固定时长。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import realFs from 'node:fs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { t_openReqBoard as openBaseBoard, t_boardData as baseBoardData, t_item, t_itemDirectory as baseItemDirectory } from '../../lite-board.mjs';
import { t_openItem, t_SEL, t_drawerTab } from '../../requirements/req-selectors.mjs';

const f_DEMO_TEST_FILE = 'scripts/tests/demo.test.mjs';
const f_RULE_FIXTURE_FILE = 'scripts/tests/requirements/fixtures/coverage-rule.fixture.mjs';

// 私有：仅测试源码留真实磁盘；项目的看板、Git 与报告数据仍由 lite-fs 写入内存卷。
const f_PROJECT_ROOT = realFs.realpathSync(realFs.mkdtempSync(path.join(os.tmpdir(), 'atb-case-execution-')));
const f_SOURCE_DIRECTORY = path.join(f_PROJECT_ROOT, 'scripts/tests');
realFs.mkdirSync(f_SOURCE_DIRECTORY, { recursive: true });
realFs.copyFileSync(new URL('../../requirements/fixtures/case-execution.fixture.mjs', import.meta.url), path.join(f_PROJECT_ROOT, f_DEMO_TEST_FILE));
// TAB-07：覆盖率归属夹具复制进临时项目（覆盖率端点按项目根解析引用路径）；临时项目无
// node_modules——把真实仓库 node_modules 逐包软链镜像过来（按 realpath，各包自身依赖回到
// 真实仓库解析），夹具的 litenvi / eslint 引擎 / 配置插件导入均可解析。
const f_REPOSITORY_ROOT = realFs.realpathSync(new URL('../../../../', import.meta.url));
realFs.mkdirSync(path.join(f_PROJECT_ROOT, 'scripts/tests/requirements/fixtures'), { recursive: true });
realFs.copyFileSync(new URL('../../requirements/fixtures/coverage-rule.fixture.mjs', import.meta.url), path.join(f_PROJECT_ROOT, f_RULE_FIXTURE_FILE));
realFs.mkdirSync(path.join(f_PROJECT_ROOT, 'node_modules'), { recursive: true });
for (const entry of realFs.readdirSync(path.join(f_REPOSITORY_ROOT, 'node_modules'))) {
  if (entry === '.bin') continue;
  realFs.symlinkSync(realFs.realpathSync(path.join(f_REPOSITORY_ROOT, 'node_modules', entry)),
    path.join(f_PROJECT_ROOT, 'node_modules', entry), 'dir');
}
after(() => realFs.rmSync(f_PROJECT_ROOT, { recursive: true, force: true }));

// 私有：准备项目路径及每例独立的真实计算输入，不包装断言。
const f_boardData = provided => baseBoardData({ ...provided, projectRoot: f_PROJECT_ROOT, sourceDirectories: [f_SOURCE_DIRECTORY] });
const f_itemDirectory = entry => baseItemDirectory(entry, f_PROJECT_ROOT);
async function f_openReqBoard(t, provided) {
  const inputs = { alphaInput: 2, marker: '真实夹具执行', repositoryRoot: f_REPOSITORY_ROOT, gate: null };
  const channel = new BroadcastChannel(`atb-case-inputs:${f_PROJECT_ROOT}`);
  let pending = null;
  channel.onmessage = event => {
    if (event.data.type !== 'inputs') return;
    const respond = () => {
      channel.postMessage({ id: event.data.id, alphaInput: inputs.alphaInput, marker: inputs.marker, repositoryRoot: inputs.repositoryRoot });
      pending = null;
    };
    if (inputs.gate) {
      const gate = inputs.gate;
      inputs.gate = null;
      gate.respond = respond;
      pending = respond;
      gate.resolveReady();
    } else respond();
  };
  t.after(() => { pending?.(); channel.close(); });
  const fixture = await openBaseBoard(t, provided);
  return { ...fixture, caseInputs: inputs };
}

const f_JAVA_SOURCE = [
  'public class ExampleTest {',
  '  /** 保存用例 */',
  '  public void testSave() {',
  '    doSave(1);',
  '  }',
  '}',
  '',
].join('\n');

const f_SWIFT_SOURCE = [
  'struct ExampleTests {',
  '  /// 保存用例',
  '  func testSave() {',
  '    print(1)',
  '  }',
  '}',
  '',
].join('\n');

const f_CASES_MD = [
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
  JSON.stringify({ path: f_DEMO_TEST_FILE, method: 'passCase' }, null, 2),
  '```',
  '',
  '### 用例 2（JS，失败反馈）',
  '',
  '```code-ref-js',
  JSON.stringify({ path: f_DEMO_TEST_FILE, method: 'failCase' }, null, 2),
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

function f_seedFixture(filesystem) {
  filesystem.writeFileSync(`${f_PROJECT_ROOT}/src/ExampleTest.java`, f_JAVA_SOURCE);
  filesystem.writeFileSync(`${f_PROJECT_ROOT}/Tests/ExampleTests.swift`, f_SWIFT_SOURCE);
}

// 私有：真实夹具请求输入时进入闸门，放行后继续执行真实断言，不提供模拟结果。
function f_executionGate(t, inputs) {
  let resolveReady, rejectReady;
  const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  const signal = AbortSignal.timeout(10000);
  const failed = () => rejectReady(new Error('真实测试夹具未到达执行闸门'));
  signal.addEventListener('abort', failed, { once: true });
  const gate = { resolveReady() { signal.removeEventListener('abort', failed); resolveReady(); }, respond: null };
  inputs.gate = gate;
  const releaseGate = () => { gate.respond?.(); gate.respond = null; };
  t.after(() => { signal.removeEventListener('abort', failed); releaseGate(); });
  return { ready, releaseGate };
}

// 私有：只读取公共子进程账本，不重写命令实现或生成预期结果。
const f_nodeCalls = () => liteChildProcess.t_calls().filter(call => call.command === 'node').map(call => call.args.join(' '));

// REQ-20261107-001 运行全部工具栏是 #docView 内新增 div，会占用 nth-of-type 位——改用与
// 元素类型无关的 nth= 引擎按 .coderef 匹配序定位卡片。
const f_cardOf = (n) => `#docView .coderef >> nth=${n - 1}`;

// 等待测试用例页签渲染落定：「加载中…」占位被真实内容整块替换（从 DOM 消失）后再断言。
// 只等待不断言：占位消失是渲染完成的可观察条件，不是被测业务规格——用 waitFor(detached)
// 而非 expect，等待超时不冒充断言失败，断言全部留在各用例体内。
const f_awaitCasesRendered = async (f) => {
  await f.page.locator(`${t_SEL.docView} p.muted`, { hasText: '加载中…' }).waitFor({ state: 'detached' });
};

/** 场景：测试用例页签按 Markdown 渲染文档，code-ref-js/java/swift 渲染为引用卡片且仅 JS 有运行按钮。
 * 单号 REQ-20261107-001。 */
test('SC-CASES-TAB-01 测试用例页签 Markdown 与引用卡片渲染', async function testCasesTabRendersMarkdownAndRefCards(t) {
  // 输入：含标题/列表/表格/行内代码/普通围栏与三种 code-ref 围栏的 test-cases.md；项目根含对应源码文件
  const a = t_item(1, { docs: { 'test-cases.md': f_CASES_MD } });
  const f = await f_openReqBoard(t, f_boardData({ items: [a], seed: f_seedFixture }));
  await t_openItem(f, a.id);
  await f.page.locator(t_drawerTab('cases')).click();
  await f_awaitCasesRendered(f);
  const doc = f.page.locator(t_SEL.docView);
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
  await expect(doc.locator('.coderef').first().locator('.cr-path')).toHaveText(f_DEMO_TEST_FILE);
  await expect(doc.locator('.coderef').first().locator('.cr-method')).toHaveText('passCase');
  await expect(doc.locator('.coderef .cr-run')).toHaveCount(2);
  await expect(doc.locator('.coderef').nth(2).locator('.cr-lang')).toHaveText('Java');
  await expect(doc.locator('.coderef').nth(2).locator('.cr-run')).toHaveCount(0);
  await expect(f.page.locator(f_cardOf(4)).locator('.cr-code code.language-swift')).toContainText('func testSave()');
  await expect(f.page.locator(f_cardOf(4)).locator('.cr-run')).toHaveCount(0);
  // 预期 3：卡片源码来自服务端解析（含紧邻注释与完整方法），非文档内文本
  await expect(f.page.locator(f_cardOf(1)).locator('.cr-code')).toContainText('目标：运行状态机');
  await expect(f.page.locator(f_cardOf(1)).locator('.cr-code')).toContainText('test("通过用例α", function passCase()');
  assert.ok(f.requests('GET', /\/api\/testing\/case-source/).length >= 4, '每个引用块应向服务端请求解析');
});

/** 场景：JS 单用例运行状态机——运行中禁用防重复、通过提勾、失败 tips 详情、再次运行以新结果替换
 * 旧结果、两块互不串联。
 * 单号 REQ-20261107-001。 */
test('SC-CASES-TAB-02 JS 单用例运行状态机与结果归属', async function testSingleCaseRunStateMachineAndResultOwnership(t) {
  // 输入：两个可运行 JS 引用块；真实夹具 α 首次经闸门等待后通过，改变计算输入后再次运行失败；β 的真实断言失败。
  const a = t_item(1, { docs: { 'test-cases.md': f_CASES_MD } });
  const f = await f_openReqBoard(t, f_boardData({ items: [a], seed: f_seedFixture }));
  const gate = f_executionGate(t, f.caseInputs);
  await t_openItem(f, a.id);
  await f.page.locator(t_drawerTab('cases')).click();
  await f_awaitCasesRendered(f);
  const first = f.page.locator(f_cardOf(1)).locator('.cr-run');
  const second = f.page.locator(f_cardOf(2)).locator('.cr-run');
  // 预期 1：运行中按钮禁用防重复（闸门挂起期间稳定可断言），放行后显示绿色提勾且可再次运行
  await first.click();
  await gate.ready;
  await expect(first).toBeDisabled();
  await expect(first).toHaveText('运行中…');
  gate.releaseGate();
  await expect(f.page.locator(f_cardOf(1)).locator('.badge-ok')).toHaveText('✓');
  await expect(first).toBeEnabled();
  await expect(first).toHaveText('运行');
  // 预期 2：失败块显示错误详情 tips 且不出现提勾
  await second.click();
  await expect(f.page.locator(f_cardOf(2)).locator('.badge-ok')).toHaveCount(0);
  await f.page.locator(f_cardOf(2)).locator('.tips-btn').click();
  const tips = f.page.locator('.case-tips');
  await expect(tips).toContainText('失败用例β');
  await expect(tips).toContainText(f_DEMO_TEST_FILE);
  await expect(tips).toContainText('node --test --test-name-pattern');
  await expect(tips).toContainText('断言失败说明');
  await tips.locator('.close').click();
  await expect(tips).toHaveCount(0);
  // 预期 3：改变实际计算输入后再次运行，真实失败替换旧结果，两块状态互不串联。
  f.caseInputs.alphaInput = 3;
  await first.click();
  await expect(f.page.locator(f_cardOf(1)).locator('.badge-ok')).toHaveCount(0);
  await expect(f.page.locator(f_cardOf(1)).locator('.tips-btn')).toHaveCount(1);
  await expect(f.page.locator(f_cardOf(2)).locator('.tips-btn')).toHaveCount(1);
  // 命令形态：node --test --test-name-pattern 精确锚定用例名 + 测试文件
  const nodeCalls = f_nodeCalls();
  assert.ok(nodeCalls.length >= 3, '至少三次经 lite-cmd-node 真实派发');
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
    JSON.stringify({ path: f_DEMO_TEST_FILE, method: 'passCase' }),
    '```',
    '',
  ].join('\n');
  const a = t_item(1, { docs: { 'test-cases.md': brokenMd } });
  const b = t_item(2);
  const f = await f_openReqBoard(t, f_boardData({ items: [a, b], seed: f_seedFixture }));
  await t_openItem(f, a.id);
  await f.page.locator(t_drawerTab('cases')).click();
  await f_awaitCasesRendered(f);
  const doc = f.page.locator(t_SEL.docView);
  // 预期 1：坏块显示块级错误（JSON 提示 / 引用错误），正常块继续渲染，整页不空白；
  // 文档一级标题同样被剥除，不影响错误隔离
  await expect(doc.locator('.coderef')).toHaveCount(3);
  await expect(doc.locator('.coderef').first().locator('.cr-error')).toContainText('path 与 method');
  await expect(doc.locator('.coderef').nth(1).locator('.cr-error')).toContainText('无法解析方法源码');
  await expect(doc.locator('.coderef').nth(2).locator('.cr-run')).toHaveCount(1);
  await expect(doc.locator('h1')).toHaveCount(0);
  // 预期 2：无 test-cases.md 的条目显示「暂无测试用例文档」空态而非占位提示
  await t_openItem(f, b.id);
  await f.page.locator(t_drawerTab('cases')).click();
  await f_awaitCasesRendered(f);
  await expect(f.page.locator(`${t_SEL.docView} [data-cases-empty]`)).toHaveText('暂无测试用例文档');
});

/** 场景：「运行全部」逐个真实运行页签内全部可运行 JS 用例（Java／Swift 卡不参与），运行中
 * 工具栏与各卡按钮禁用防重复、进度逐卡推进，完成后结果逐卡归属，出现失败时显示失败导航；
 * 工具栏位于条目详情头部需求标题行右侧（靠右对齐），页签切换清空、切回随重渲染恢复。
 * 单号 REQ-20261107-001。 */
test('SC-CASES-TAB-04 运行全部状态机与逐卡结果归属', async function testRunAllStateMachineAndPerCardResults(t) {
  // 输入：CASES_MD（α、β 两个可运行 JS 块 + Java／Swift 仅展示块）；真实夹具 α 通过（闸门观察运行中中间态）、β 的真实断言失败
  const a = t_item(1, { docs: { 'test-cases.md': f_CASES_MD } });
  const f = await f_openReqBoard(t, f_boardData({ items: [a], seed: f_seedFixture }));
  const gate = f_executionGate(t, f.caseInputs);
  await t_openItem(f, a.id);
  await f.page.locator(t_drawerTab('cases')).click();
  await f_awaitCasesRendered(f);
  const toolbar = f.page.locator('#drawer .drawer-title-row .cr-toolbar');
  const runAll = toolbar.locator('.cr-runall');
  // 预期 1：存在可运行 JS 用例时，工具栏出现在头部需求标题行内右侧（不在文档内容区）；
  // 点击后按钮禁用、显示进度，当前卡显示运行中、其余卡按钮同时禁用防并发单跑
  await expect(toolbar).toHaveCount(1);
  await expect(f.page.locator(`${t_SEL.docView} .cr-toolbar`)).toHaveCount(0);
  await expect(runAll).toBeEnabled();
  await expect(runAll).toHaveText('运行全部');
  await runAll.click();
  await gate.ready;
  await expect(runAll).toBeDisabled();
  await expect(runAll).toHaveText('运行中…');
  await expect(toolbar.locator('.cr-runall-status')).toHaveText('运行全部进行中：0/2');
  await expect(f.page.locator(f_cardOf(1)).locator('.cr-run')).toBeDisabled();
  await expect(f.page.locator(f_cardOf(1)).locator('.cr-run')).toHaveText('运行中…');
  await expect(f.page.locator(f_cardOf(2)).locator('.cr-run')).toBeDisabled();
  await expect(f.page.locator(f_cardOf(2)).locator('.cr-run')).toHaveText('运行');
  // 预期 2：放行后逐卡出结果——α 绿勾、β 失败 tips；完成后按钮全部恢复可再次运行
  gate.releaseGate();
  await expect(f.page.locator(f_cardOf(1)).locator('.badge-ok')).toHaveText('✓');
  await expect(f.page.locator(f_cardOf(2)).locator('.badge-ok')).toHaveCount(0);
  await expect(f.page.locator(f_cardOf(2)).locator('.tips-btn')).toHaveCount(1);
  await expect(runAll).toBeEnabled();
  await expect(runAll).toHaveText('运行全部');
  await expect(f.page.locator(f_cardOf(1)).locator('.cr-run')).toBeEnabled();
  await expect(f.page.locator(f_cardOf(2)).locator('.cr-run')).toBeEnabled();
  // 预期 3：存在失败时显示失败导航（↑／↓ 与失败计数）；恰好派发两次 node 命令（仅可运行 JS 块），
  // Java／Swift 块不发起任何运行请求
  await expect(toolbar.locator('.cr-nav')).toBeVisible();
  await expect(toolbar.locator('.cr-nav-status')).toHaveText('失败 1');
  const nodeCalls = f_nodeCalls();
  assert.equal(nodeCalls.length, 2, '运行全部应恰好派发两次 node 命令（两个可运行 JS 用例）');
  assert.match(nodeCalls[0], /--test-name-pattern \^通过用例α\$/, '首个命令应精确锚定 α 用例');
  assert.match(nodeCalls[1], /--test-name-pattern \^失败用例β\$/, '第二个命令应精确锚定 β 用例');
  assert.equal(f.requests('POST', /\/api\/testing\/case-run/).length, 2, 'Java/Swift 块不应发起运行请求');
  // 预期 4：切走页签即清空头部工具栏，切回「测试用例」随重渲染重新出现，不残留旧工具栏
  await f.page.locator(t_drawerTab('info')).click();
  await expect(f.page.locator('#drawer .cr-toolbar')).toHaveCount(0);
  await f.page.locator(t_drawerTab('cases')).click();
  await f_awaitCasesRendered(f);
  await expect(toolbar).toHaveCount(1);
});

/** 场景：运行全部出现失败后，↑／↓ 在失败用例卡片间循环导航并高亮定位（wrap-around，↑ 反向）；
 * 全部通过时不显示失败导航并显示全部通过计数；不同条目结果互不串联。
 * 单号 REQ-20261107-001。 */
test('SC-CASES-TAB-05 失败用例上下导航与全部通过态', async function testFailedCaseNavigationAndAllPassedState(t) {
  // 输入：条目 A 三张 JS 卡（α 通过、β 失败、β 再失败）；条目 B 单张 α 卡（全部通过对照）
  const refBlock = (method) => ['```code-ref-js', JSON.stringify({ path: f_DEMO_TEST_FILE, method }, null, 2), '```', ''].join('\n');
  const navMd = ['# 测试用例', '', refBlock('passCase'), refBlock('failCase'), refBlock('failCase')].join('\n');
  const allPassMd = ['# 测试用例', '', refBlock('passCase')].join('\n');
  const a = t_item(1, { docs: { 'test-cases.md': navMd } });
  const b = t_item(2, { docs: { 'test-cases.md': allPassMd } });
  const f = await f_openReqBoard(t, f_boardData({ items: [a, b], seed: f_seedFixture }));
  await t_openItem(f, a.id);
  await f.page.locator(t_drawerTab('cases')).click();
  await f_awaitCasesRendered(f);
  const toolbarA = f.page.locator('#drawer .drawer-title-row .cr-toolbar');
  await toolbarA.locator('.cr-runall').click();
  // 预期 1：三卡结果各自归属（α 绿勾、两张 β 卡均失败 tips），导航计数为「失败 2」
  await expect(f.page.locator(f_cardOf(1)).locator('.badge-ok')).toHaveText('✓');
  await expect(f.page.locator(f_cardOf(2)).locator('.tips-btn')).toHaveCount(1);
  await expect(f.page.locator(f_cardOf(3)).locator('.tips-btn')).toHaveCount(1);
  await expect(toolbarA.locator('.cr-nav-status')).toHaveText('失败 2');
  // 预期 2：↓ 依次定位第一、第二张失败卡并高亮（cr-flash，旧高亮同步清除），计数 1/2 → 2/2；
  // 再 ↓ 从末尾循环回第一张
  await toolbarA.locator('.cr-nav-next').click();
  await expect(f.page.locator(f_cardOf(2))).toHaveClass(/cr-flash/);
  await expect(toolbarA.locator('.cr-nav-status')).toHaveText('失败 2 · 1/2');
  await toolbarA.locator('.cr-nav-next').click();
  await expect(f.page.locator(f_cardOf(3))).toHaveClass(/cr-flash/);
  await expect(f.page.locator(f_cardOf(2))).not.toHaveClass(/cr-flash/);
  await expect(toolbarA.locator('.cr-nav-status')).toHaveText('失败 2 · 2/2');
  await toolbarA.locator('.cr-nav-next').click();
  await expect(f.page.locator(f_cardOf(2))).toHaveClass(/cr-flash/);
  await expect(toolbarA.locator('.cr-nav-status')).toHaveText('失败 2 · 1/2');
  // 预期 3：↑ 反向回到上一张失败卡，计数同步回退
  await toolbarA.locator('.cr-nav-prev').click();
  await expect(f.page.locator(f_cardOf(3))).toHaveClass(/cr-flash/);
  await expect(toolbarA.locator('.cr-nav-status')).toHaveText('失败 2 · 2/2');
  // 预期 4：条目 B 单卡全部通过——状态显示全部通过计数，失败导航隐藏，不出现任何 tips
  await t_openItem(f, b.id);
  await f.page.locator(t_drawerTab('cases')).click();
  await f_awaitCasesRendered(f);
  const toolbarB = f.page.locator('#drawer .drawer-title-row .cr-toolbar');
  await toolbarB.locator('.cr-runall').click();
  await expect(f.page.locator(f_cardOf(1)).locator('.badge-ok')).toHaveText('✓');
  await expect(toolbarB.locator('.cr-runall-status')).toHaveText('全部通过（1 个用例）');
  await expect(toolbarB.locator('.cr-nav')).toBeHidden();
  await expect(f.page.locator(`${t_SEL.docView} .tips-btn`)).toHaveCount(0);
  const nodeCalls = f_nodeCalls();
  assert.equal(nodeCalls.length, 4, '条目 A 三次 + 条目 B 一次共应派发 4 次 node 命令');
});

/** 场景：「测试覆盖率」页签头部提供「生成覆盖率报告」——服务端按条目 test-cases.md 的
 * code-ref-js 引用解析涉及文件（同文件去重、不用名称模式、Node 内置覆盖率机制整体运行），
 * 报告（Markdown：头部元信息 + 输出代码围栏）落条目目录 coverage-report.md 并经系统通道
 * 自动提交（仅报告文件 pathspec、不卷入范围外脏改动、消息带单号），页签按 Markdown 预览
 * 渲染报告；再次生成覆盖原文件并再次提交；测试用例页签工具栏不提供该按钮。
 * 单号 REQ-20261107-001。 */
test('SC-CASES-TAB-06 覆盖率页签生成报告落盘留痕与重复生成覆盖', async function testCoverageReportGenerationAndCommit(t) {
  // 输入：test-cases.md 引用同一测试文件的两个方法（去重为一次运行）；原生覆盖率运行两次并输出不同输入标记；首次经真实夹具闸门观察生成中态，预置板外脏文件作对照
  const covMd = [
    '# 测试用例',
    '',
    '```code-ref-js',
    JSON.stringify({ path: f_DEMO_TEST_FILE, method: 'passCase' }, null, 2),
    '```',
    '',
    '```code-ref-js',
    JSON.stringify({ path: f_DEMO_TEST_FILE, method: 'failCase' }, null, 2),
    '```',
    '',
  ].join('\n');
  const a = t_item(1, { docs: { 'test-cases.md': covMd } });
  const f = await f_openReqBoard(t, f_boardData({ items: [a], seed(fs) {
    f_seedFixture(fs);
    fs.writeFileSync(`${f_PROJECT_ROOT}/docs/notes.md`, '板外零散笔记\n');
  }, gitChanges: ['?? docs/notes.md'] }));
  f.caseInputs.marker = '首次生成';
  const gate = f_executionGate(t, f.caseInputs);
  await t_openItem(f, a.id);
  // 预期 1：测试用例页签工具栏不提供覆盖率按钮；「测试覆盖率」页签头部提供该按钮，未生成时
  // 页签显示空态指引
  await f.page.locator(t_drawerTab('cases')).click();
  await f_awaitCasesRendered(f);
  await expect(f.page.locator('#drawer .drawer-title-row .cr-toolbar .cr-coverage')).toHaveCount(0);
  await f.page.locator(t_drawerTab('coverage')).click();
  await f_awaitCasesRendered(f);
  const toolbar = f.page.locator('#drawer .drawer-title-row .cr-toolbar');
  const covBtn = toolbar.locator('.cr-coverage');
  await expect(covBtn).toHaveText('生成覆盖率报告');
  await expect(toolbar.locator('.cr-coverage-status')).toHaveCount(0); // 状态并入按钮文案，无侧边提示条
  await expect(f.page.locator(`${t_SEL.docView} [data-coverage-empty]`)).toHaveText('尚未生成覆盖率报告');
  // 范围锚定（未覆盖行只显示本单变更代码）：基线提交（主题不含单号）先纳入必然未覆盖的
  // neverBase；条目提交（主题含单号）追加 scopeProbe——两函数都未被执行，覆盖率表未覆盖行
  // 应含 scopeProbe（本单变更）、不含 neverBase（非本单变更）
  const demoReal = path.join(f_PROJECT_ROOT, f_DEMO_TEST_FILE);
  const originalSource = realFs.readFileSync(demoReal, 'utf8');
  const withBase = `${originalSource.replace(/\n+$/, '\n')}export function neverBase(n) {\n  return n * 7;\n}\n`;
  f.environment.fs.writeTextFile(demoReal, withBase);
  f.environment.git.t_run(['add', f_DEMO_TEST_FILE]);
  const baseCommit = f.environment.git.t_run(['commit', '-m', 'chore: 覆盖率范围基线（不含单号）']);
  assert.equal(baseCommit.status, 0, `基线提交应成功：${baseCommit.stderr}`);
  const withScope = `${withBase}export function scopeProbe(n) {\n  return n * 5;\n}\n`;
  f.environment.fs.writeTextFile(demoReal, withScope);
  f.environment.git.t_run(['add', f_DEMO_TEST_FILE]);
  const scopeCommit = f.environment.git.t_run(['commit', '-m', `feat: 覆盖率范围验证 ${a.id}`]);
  assert.equal(scopeCommit.status, 0, `条目提交应成功：${scopeCommit.stderr}`);
  const baseLine = withBase.split('\n').findIndex(l => l.includes('return n * 7;')) + 1;
  const scopeLine = withScope.split('\n').findIndex(l => l.includes('return n * 5;')) + 1;
  const before = f.environment.git.t_log().length;
  // 预期 2：点击后按钮禁用且文案切换为生成中；服务端按 test-cases.md 引用去重后以
  // node --test --experimental-test-coverage 整体运行——无名称模式，同文件恰派发一次，
  // 且带范围排除旗标（node_modules 依赖 + 测试门面 litenvi-node），不统计项目外代码
  await covBtn.click();
  await gate.ready;
  await expect(covBtn).toBeDisabled();
  await expect(covBtn).toHaveText('生成中…');
  gate.releaseGate();
  const covCalls = f_nodeCalls().filter((c) => c.includes('--experimental-test-coverage'));
  assert.equal(covCalls.length, 1, '同文件多卡应去重为一次覆盖率运行');
  assert.match(covCalls[0], /^--test --experimental-test-coverage --test-coverage-exclude=\*\*\/node_modules\/\*\* --test-coverage-exclude=\S*litenvi-node\//, '命令应先带依赖排除再带测试门面排除旗标');
  assert.match(covCalls[0], /\S*demo\.test\.mjs$/, '命令应以测试文件收尾');
  assert.ok(!covCalls[0].includes('--test-name-pattern'), '覆盖率运行不应带用例名模式');
  // 预期 3：完成回执并入按钮文案（无空格紧贴短哈希）且按钮恢复可点击；页签按 Markdown 预览
  // 渲染报告；报告文件（.md，无 h1 标题与覆盖机制行，运行输出仅保留末尾原生覆盖率表）落
  // 条目目录，恰一次留痕提交且 pathspec 仅报告文件；板外脏文件不被卷入
  await expect(covBtn).toBeEnabled();
  await expect(covBtn).toContainText('已生成并提交');
  const oldToolbar = await toolbar.elementHandle(); // 重建信号锚点（提交状态轮询将触发整抽屉重建）
  const reportView = f.page.locator(`${t_SEL.docView} .coverage-report`);
  await expect(reportView.locator('pre').first()).toContainText('# start of coverage report');
  const reportPath = `${f_itemDirectory(a)}/coverage-report.md`;
  assert.ok(f.environment.fs.exists(reportPath), '覆盖率报告应落条目目录');
  const report1 = f.environment.fs.readTextFile(reportPath);
  assert.match(report1, /````text\n/, '运行输出应以代码围栏包裹（Markdown 预览）');
  assert.doesNotMatch(report1, /# 测试覆盖率报告/, '报告不应含 h1 标题（与页签上下文重复）');
  assert.doesNotMatch(report1, /生成时间|测试文件（|命令：|退出结果：|覆盖机制/, '报告仅含运行输出与标准错误输出两节（元信息列表整体去掉）');
  assert.doesNotMatch(report1, /TAP version 13/, '运行输出应仅保留覆盖率表（TAP 过程输出不进报告）');
  assert.match(report1, /# start of coverage report/, '报告应保留原生运行器实际生成的覆盖率表');
  assert.match(report1, /line %.*branch %.*funcs %/, '实际覆盖率表应包含行、分支和函数指标');
  assert.match(report1, /demo\.test\.mjs\s*\|/, '覆盖率表应包含项目内测试文件的统计行');
  const table1 = report1.split('# start of coverage report')[1]?.split('# end of coverage report')[0] || '';
  assert.doesNotMatch(table1, /litenvi-node/, '覆盖率表不应统计测试门面（litenvi-node）模块');
  assert.doesNotMatch(table1, /\n# \.\.\n/, '覆盖率表不应出现项目外路径（.. 段）条目');
  // 未覆盖行范围限定本单变更代码（人工反馈）：解析覆盖率树还原文件路径，与本单关联提交
  // （主题含单号）的变更行求交——scopeProbe 行（本单提交新增、未执行）保留，neverBase 行
  //（基线提交纳入、非本单变更）被过滤
  const demoRow = /demo\.test\.mjs[^\n]*/.exec(report1)?.[0] || '';
  const uncoveredCol = demoRow.split('|').pop() || '';
  assert.ok(uncoveredCol.trim(), `demo 行应有未覆盖行：${demoRow}`);
  assert.match(uncoveredCol, new RegExp(`\\b${scopeLine}\\b`), `未覆盖行应含条目提交新增的 scopeProbe 行（${scopeLine}）：${demoRow}`);
  assert.doesNotMatch(uncoveredCol, new RegExp(`\\b${baseLine}\\b`), `未覆盖行不应含基线纳入的 neverBase 行（${baseLine}）——范围限定本单变更代码：${demoRow}`);
  assert.equal(realFs.existsSync(path.join(f_PROJECT_ROOT, 'agent-team-board')), false, '报告和看板数据应留在内存卷，不能写入真实夹具项目');
  assert.equal(realFs.existsSync(path.join(f_PROJECT_ROOT, '.git')), false, 'Git 留痕应留在内存卷，不能在真实夹具项目创建仓库');
  const log1 = f.environment.git.t_log();
  assert.equal(log1.length, before + 1, '生成应恰产生一次留痕提交');
  const covCommit = log1.at(-1);
  assert.match(covCommit.subject, new RegExp(`^doc: 测试覆盖率报告 ${a.id}$`), `留痕提交主题应带单号：${covCommit.subject}`);
  assert.deepEqual(covCommit.paths, [`agent-team-board/data/requirements/${a.id}/coverage-report.md`], '留痕提交 pathspec 应仅覆盖率报告文件');
  assert.match(f.environment.git.t_run(['status', '--porcelain']).stdout, /docs\/notes\.md/, '板外脏文件不应被卷入提交');
  // 回执文案并入按钮且无空格紧贴短哈希（人工反馈措辞）：「已生成并提交292a4c7」
  await expect(covBtn).toHaveText(`已生成并提交${covCommit.hash.slice(0, 7)}`);
  // 预期 3.5：提交状态轮询发现新提交（提交索引实时扫 git log）触发整抽屉重建——旧工具栏
  // 元素被替换是可观察的重建信号；覆盖率页签须自动重新装载：新工具栏从会话恢复回执文案、
  // 报告预览不丢失（重建即空白即用户所见「生成后不显示」缺陷）；且重建不得把滚动位置拽回
  // 顶部（人工反馈「点击后页面跳动」）：小视口使报告内容必然溢出，滚动到底部后重建，位置
  // 应恢复
  await f.page.setViewportSize({ width: 900, height: 400 });
  const scrolled = await f.page.locator('#drawer .drawer-body').evaluate(el => {
    el.scrollTop = 99999;
    return el.scrollTop;
  });
  assert.ok(scrolled > 0, '小视口下报告内容应溢出可滚动');
  await f.page.waitForFunction(h => !h.isConnected, oldToolbar, { timeout: 15000 });
  await expect(covBtn).toHaveText(`已生成并提交${covCommit.hash.slice(0, 7)}`);
  await expect(reportView.locator('pre').first()).toContainText('# start of coverage report');
  const restored = await f.page.locator('#drawer .drawer-body').evaluate(el => el.scrollTop);
  assert.equal(restored, scrolled, '抽屉重建后应恢复重建前的滚动位置（不页面跳动）');
  // 预期 4：生成期间页签被重装载（切走再切回）——新工具栏从会话恢复「生成中」态并禁用防
  // 重复触发；放行后再次生成：报告（仅两节，内容确定）与上轮完全相同——覆盖原文件后无差异，
  // 按既有口径跳过留痕提交（不产生空提交），按钮显示无差异回执，页签预览保持最新报告
  f.caseInputs.marker = '二次生成';
  const gate2 = f_executionGate(t, f.caseInputs);
  await covBtn.click();
  await gate2.ready;
  await f.page.locator(t_drawerTab('info')).click();
  await f.page.locator(t_drawerTab('coverage')).click();
  await f_awaitCasesRendered(f);
  await expect(covBtn).toBeDisabled();
  await expect(covBtn).toHaveText('生成中…');
  gate2.releaseGate();
  await expect(covBtn).toContainText('已生成（内容无差异，未重复提交）');
  const report2 = f.environment.fs.readTextFile(reportPath);
  assert.equal(report2, report1, '再次生成覆盖原文件；内容确定（仅两节）时与上轮完全一致');
  await expect(reportView.locator('pre').first()).toContainText('# start of coverage report');
  const log2 = f.environment.git.t_log();
  assert.equal(log2.length, before + 1, '内容无差异的再次生成不产生空提交（跳过留痕）');
});

/** 场景：覆盖率报告的源码文件归属——以真实路径引用的自研规则模块（atb-eslint-plugin，
 * 经 node_modules 符号链接解析为真实路径）经
 * 官方 Linter 执行时按源码路径进入覆盖率表，覆盖率页签生成的报告
 * 含 atb-eslint-plugin 条目与原生覆盖率表。
 * 单号 REQ-20261107-001。 */
test('SC-CASES-TAB-07 覆盖率报告按源码文件归属真实规则模块', async function testCoverageReportAttributesRealRuleModules(t) {
  // 输入：test-cases.md 引用 fixtures/coverage-rule.fixture.mjs（真实仓库路径，测试体内经
  // 官方 Linter 执行真实配置检查——规则按真实路径加载执行）；覆盖率页签生成报告
  const ruleFixture = 'scripts/tests/requirements/fixtures/coverage-rule.fixture.mjs';
  const md = [
    '# 测试用例',
    '',
    '```code-ref-js',
    JSON.stringify({ path: ruleFixture, method: 'testCoverageRuleFixtureRunsRealConfig' }, null, 2),
    '```',
    '',
  ].join('\n');
  const a = t_item(1, { docs: { 'test-cases.md': md } });
  const f = await f_openReqBoard(t, f_boardData({ items: [a], seed: f_seedFixture }));
  await t_openItem(f, a.id);
  await f.page.locator(t_drawerTab('coverage')).click();
  await f_awaitCasesRendered(f);
  const toolbar = f.page.locator('#drawer .drawer-title-row .cr-toolbar');
  const covBtn = toolbar.locator('.cr-coverage');
  await expect(covBtn).toHaveText('生成覆盖率报告');
  const before = f.environment.git.t_log().length;
  // 预期 1：生成（真实执行，无闸门）完成后提交回执并入按钮文案、报告落盘，恰一次留痕提交且仅报告文件
  await covBtn.click();
  await expect(covBtn).toContainText('已生成并提交');
  const report = f.environment.fs.readTextFile(`${f_itemDirectory(a)}/coverage-report.md`);
  assert.match(report, /# start of coverage report/, '报告应含原生运行器覆盖率表');
  assert.doesNotMatch(report, new RegExp(a.id), '报告不应含条目单号（条目归属由留痕提交主题承载）');
  const log = f.environment.git.t_log();
  assert.equal(log.length, before + 1, '生成应恰产生一次留痕提交');
  assert.deepEqual(log.at(-1).paths, [`agent-team-board/data/requirements/${a.id}/coverage-report.md`], '留痕提交 pathspec 应仅覆盖率报告文件');
  // 预期 2：真实规则模块按源码文件进入覆盖率表——配置引用的 atb-eslint-plugin 规则经
  // node_modules 符号链接以真实路径执行（sourceURL 归属），报告覆盖率树含 atb-eslint-plugin
  // 目录与规则文件行覆盖数据（树形对中间目录折叠显示，目录名后直接跟规则文件行）
  assert.match(report, /# +atb-eslint-plugin +\|/, '覆盖率树应包含 atb-eslint-plugin 目录行');
  assert.match(report, /no-out-of-level-access.mjs\s*\|\s*[\d.]+/, '真实规则模块应按源码路径进入覆盖率表并含行覆盖数据');
  assert.match(report, /line %.*branch %.*funcs %/, '覆盖率表应包含行、分支和函数指标');
  await expect(f.page.locator(`${t_SEL.docView} .coverage-report pre`).first()).toContainText('atb-eslint-plugin');
});
