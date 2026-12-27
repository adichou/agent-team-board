// REQ-20261107-001 测试用例页签：真实页面与生产前后端，覆盖源码卡片、运行状态和报告留痕。
// 外部 Node 命令通过 t_onRun 提供原始 TAP、标准错误和退出码；ATB 真实解析并展示结果。
// 引用源码与全部项目数据位于内存卷，运行中状态由显式闸门控制，不启动测试 Worker。
// 例外（REQ-20261116-002）：SC-CASES-TAB-07 的覆盖率命令不经 t_onRun 回放——经 lite-cmd-node
// 真实执行临时项目内的官方 Linter 夹具，验证真实规则源码归属；该用例的项目源码留真实磁盘。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import os from 'litenvi-node/lite-os.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_openReqBoard as openBaseBoard, i_boardData as baseBoardData, i_clipboard, i_item, i_itemDirectory as baseItemDirectory } from '../../lib/lite-board.mjs';
import { i_openItem, i_SEL, i_drawerTab, i_lane } from '../../lib/req-selectors.mjs';
import { i_dependencyRoot } from '../../lib/installed-atb.mjs';

const f_DEMO_TEST_FILE = 'scripts/tests/demo.test.mjs';
const f_RULE_FIXTURE_FILE = 'scripts/tests/requirements/fixtures/coverage-rule.fixture.mjs';
const f_PROJECT_ROOT = '/mock/case-results-project';
// 只读取测试展示所需的源码文本；源码提取仍由 ATB 服务端真实解析。
const f_DEMO_SOURCE = liteFs.readFileSync(fileURLToPath(new URL('../../lib/fixtures/case-execution.fixture.mjs', import.meta.url)), 'utf8');
const f_RULE_SOURCE = liteFs.readFileSync(fileURLToPath(new URL('../../lib/fixtures/coverage-rule.fixture.mjs', import.meta.url)), 'utf8');

// 私有：项目与源码均留在内存卷，不再向原生模块加载器提供真实临时目录。
const f_boardData = provided => baseBoardData({ ...provided, projectRoot: f_PROJECT_ROOT });
const f_itemDirectory = entry => baseItemDirectory(entry, f_PROJECT_ROOT);

// 私有：装配外部命令输出；不替换 ATB 路由、解析、报告生成或页面逻辑。
async function f_openReqBoard(t, provided) {
  const fixture = await openBaseBoard(t, provided);
  const outputs = {
    alpha: { status: 0, stdout: 'TAP version 13\nok 1 - 通过用例α\n1..1\n', stderr: '' },
    beta: { status: 1, stdout: 'TAP version 13\nnot ok 1 - 失败用例β\n  ---\n  error: 断言失败说明\n  ...\n1..1\n', stderr: '' },
    coverage: null,
    gate: null,
  };
  const entry = mgr.command('node');
  entry.t_onRun(async call => {
    if (call.argv[0] !== '--test' || call.options.cwd !== f_PROJECT_ROOT) return undefined;
    const gate = outputs.gate;
    outputs.gate = null;
    if (gate) { gate.entered(); await gate.wait; }
    if (call.argv.includes('--experimental-test-coverage')) {
      if (!outputs.coverage) throw new Error('未配置本次覆盖率命令的原始输出');
      return outputs.coverage;
    }
    const pattern = call.argv[call.argv.indexOf('--test-name-pattern') + 1];
    if (pattern === '^通过用例α$') return outputs.alpha;
    if (pattern === '^失败用例β$') return outputs.beta;
    throw new Error(`未配置命令名称筛选：${pattern}`);
  });
  t.after(() => { outputs.gate?.release(); entry.t_onRun(null); });
  return { ...fixture, commandOutputs: outputs };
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
  '### 其他语言（Java 仅展示源码，Swift 可运行）',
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
  // REQ-20261218-006 SPEC-06 覆盖率闸门：识别不出技术栈（项目根没有 package.json）判「不支持
  // 覆盖率」不跑命令——夹具项目补种可识别的清单（写法同目录 case-count 一致；不声明 test 脚本，
  // 用例运行维持裸 node --test 形态，不改变既有命令断言）
  filesystem.writeFileSync(`${f_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', dependencies: {} }, null, 2) + '\n');
  filesystem.writeFileSync(`${f_PROJECT_ROOT}/${f_DEMO_TEST_FILE}`, f_DEMO_SOURCE);
  filesystem.writeFileSync(`${f_PROJECT_ROOT}/${f_RULE_FIXTURE_FILE}`, f_RULE_SOURCE);
  filesystem.writeFileSync(`${f_PROJECT_ROOT}/src/ExampleTest.java`, f_JAVA_SOURCE);
  filesystem.writeFileSync(`${f_PROJECT_ROOT}/Tests/ExampleTests.swift`, f_SWIFT_SOURCE);
}

// REQ-20261116-002 SC-CASES-TAB-07 真实归属装配：真实临时项目承载可被原生加载器执行的
// 夹具（受检项目数据仍在夹具内的内存卷）；node_modules 逐包软链镜像仓库依赖实际所在的那份
//（镜像源经共享助手 i_dependencyRoot() 定位，与运行布局无关——BUG-20261227-004；按 realpath，
// 各包自身依赖回到真实依赖解析），覆盖率命令经 lite-cmd-node 真实执行；真实仓库根经
// BroadcastChannel 输入通道提供给夹具（临时项目无根文档，按位置推不出；夹具只从仓库根读
// eslint.config.mjs，其自身依赖沿父目录解析，两种布局都能命中）。磁盘操作经
// lite-fs 门面（模块加载时尚未 mock，原生透传）。
const f_ATTR_ROOT = liteFs.realpathSync(liteFs.mkdirSync(path.join(os.tmpdir(), `atb-coverage-attr-${crypto.randomUUID()}`), { recursive: true }));
const f_ATTR_SOURCE_DIRECTORY = path.join(f_ATTR_ROOT, 'scripts/tests');
liteFs.mkdirSync(path.join(f_ATTR_SOURCE_DIRECTORY, 'requirements/fixtures'), { recursive: true });
liteFs.copyFileSync(fileURLToPath(new URL('../../lib/fixtures/coverage-rule-attribution.fixture.mjs', import.meta.url)), path.join(f_ATTR_ROOT, f_RULE_FIXTURE_FILE));
const f_REPOSITORY_ROOT = liteFs.realpathSync(fileURLToPath(new URL('../../../../', import.meta.url)));
liteFs.mkdirSync(path.join(f_ATTR_ROOT, 'node_modules'), { recursive: true });
for (const pkg of liteFs.readdirSync(i_dependencyRoot(), { withFileTypes: true })) {
  if (pkg.name === '.bin') continue;
  liteFs.symlinkSync(liteFs.realpathSync(path.join(i_dependencyRoot(), pkg.name)),
    path.join(f_ATTR_ROOT, 'node_modules', pkg.name));
}
const f_attrInputs = new BroadcastChannel(`atb-case-inputs:${f_ATTR_ROOT}`);
f_attrInputs.onmessage = event => {
  if (event.data.type !== 'inputs') return;
  f_attrInputs.postMessage({ id: event.data.id, repositoryRoot: f_REPOSITORY_ROOT });
};
after(() => {
  f_attrInputs.close();
  liteFs.t_unmock(); // 清理真实临时目录须回到原生透传（宿主用例可能残留 mock 状态）
  liteFs.rmSync(f_ATTR_ROOT, { recursive: true, force: true });
});

// 私有：命令钩子到达后保持运行，页面完成中间态断言后由用例显式放行。
function f_executionGate(t, outputs) {
  let resolveReady, rejectReady, release;
  const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  const signal = AbortSignal.timeout(10000);
  const failed = () => rejectReady(new Error('Node 测试命令未到达结果闸门'));
  signal.addEventListener('abort', failed, { once: true });
  const entered = () => { signal.removeEventListener('abort', failed); resolveReady(); };
  const wait = new Promise(resolve => { release = resolve; });
  outputs.gate = { entered, wait, release };
  t.after(() => { signal.removeEventListener('abort', failed); release(); });
  return { ready, releaseGate: release };
}

// 私有：读取真实命令调用账本，参数断言仍在各用例内。
const f_nodeCalls = () => liteChildProcess.t_calls().filter(call => call.command === 'node').map(call => call.args.join(' '));

// REQ-20261107-001 运行全部工具栏是 #docView 内新增 div，会占用 nth-of-type 位——改用与
// 元素类型无关的 nth= 引擎按 .coderef 匹配序定位卡片。
const f_cardOf = (n) => `#docView .coderef >> nth=${n - 1}`;

// 等待测试用例页签渲染落定：「加载中…」占位被真实内容整块替换（从 DOM 消失）后再断言。
// 只等待不断言：占位消失是渲染完成的可观察条件，不是被测业务规格——用 waitFor(detached)
// 而非 expect，等待超时不冒充断言失败，断言全部留在各用例体内。
const f_awaitCasesRendered = async (f) => {
  await f.page.locator(`${i_SEL.docView} p.muted`, { hasText: '加载中…' }).waitFor({ state: 'detached' });
};

/** 场景：测试用例页签按 Markdown 渲染文档，code-ref-js/java/swift 渲染为引用卡片，运行按钮出现在
 * JS 与 Swift 卡片（BUG-20261215-018 起 Swift 卡补上单跑入口），Java 卡仍仅展示源码。
 * 输入：【数据】含标题/列表/表格/行内代码/普通围栏与三种 code-ref 围栏的 test-cases.md，项目根
 * 含对应源码文件；【界面】打开详情切「测试用例」页签。
 * 预期：文档自带一级标题被剥除、其余 Markdown 结构齐全且普通围栏不转卡片；四张引用卡片头部含
 * 路径与方法、源码高亮；运行按钮出现在 JS 与 Swift 卡（Java 卡没有）；卡片源码来自服务端解析。
 * 单号：REQ-20261107-001、BUG-20261215-018。 */
test('SC-CASES-TAB-01 测试用例页签 Markdown 与引用卡片渲染', async function testCasesTabRendersMarkdownAndRefCards(t) {
  // 输入：含标题/列表/表格/行内代码/普通围栏与三种 code-ref 围栏的 test-cases.md；项目根含对应源码文件
  const a = i_item(1, { docs: { 'test-cases.md': f_CASES_MD } });
  const f = await f_openReqBoard(t, f_boardData({ items: [a], seed: f_seedFixture }));
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('cases')).click();
  await f_awaitCasesRendered(f);
  const doc = f.page.locator(i_SEL.docView);
  // 预期 1：文档自带一级标题被剥除（与页签名、条目标题重复，h1 不出现），其余 Markdown 结构
  // 齐全（小节标题/列表/表格/行内代码/普通围栏），且普通围栏不转为引用卡片
  await expect(doc.locator('h1'), "文档自带一级标题被剥除（与页签名、条目标题重复，h1 不出现），其余 Markdown 结构：doc.locator('h1')").toHaveCount(0);
  await expect(doc.locator('h3').first(), "文档自带一级标题被剥除（与页签名、条目标题重复，h1 不出现），其余 Markdown 结构：doc.locator('h3').first()").toHaveText('用例 1（JS，可运行）');
  await expect(doc.locator('li').first(), "文档自带一级标题被剥除（与页签名、条目标题重复，h1 不出现），其余 Markdown 结构：doc.locator('li').first()").toContainText('用例清单见下表');
  await expect(doc.locator('table td').first(), "文档自带一级标题被剥除（与页签名、条目标题重复，h1 不出现），其余 Markdown 结构：doc.locator('table td').first()").toContainText('1');
  await expect(doc.locator('code').filter({ hasText: 'npm test' }), "文档自带一级标题被剥除（与页签名、条目标题重复，h1 不出现），其余 Markdown 结构：doc.locator('code').filter({ hasText: 'npm test' })").toHaveCount(1);
  await expect(doc.locator('pre:not(.cr-code) code.language-bash'), "文档自带一级标题被剥除（与页签名、条目标题重复，h1 不出现），其余 Markdown 结构：doc.locator('pre:not(.cr-code) code.language-bash')").toHaveCount(1);
  // 预期 2：四张引用卡片头部含路径与方法，源码高亮，运行按钮出现在 JS 与 Swift 卡片（Java 卡没有）
  await expect(doc.locator('.coderef'), "四张引用卡片头部含路径与方法，源码高亮，运行按钮出现在 JS 与 Swift 卡片（Java 卡没有）：doc.locator('.coderef')").toHaveCount(4);
  await expect(doc.locator('.coderef').first().locator('.cr-path'), "四张引用卡片头部含路径与方法，源码高亮，运行按钮出现在 JS 与 Swift 卡片（Java 卡没有）：doc.locator('.coderef').first().locator('.cr-path')").toHaveText(f_DEMO_TEST_FILE);
  await expect(doc.locator('.coderef').first().locator('.cr-method'), "四张引用卡片头部含路径与方法，源码高亮，运行按钮出现在 JS 与 Swift 卡片（Java 卡没有）：doc.locator('.coderef').first().locator('.cr-method')").toHaveText('passCase');
  await expect(doc.locator('.coderef .cr-run'), "四张引用卡片头部含路径与方法，源码高亮，运行按钮出现在 JS 与 Swift 卡片（Java 卡没有）：doc.locator('.coderef .cr-run')").toHaveCount(3);
  await expect(doc.locator('.coderef').nth(2).locator('.cr-lang'), "四张引用卡片头部含路径与方法，源码高亮，运行按钮出现在 JS 与 Swift 卡片（Java 卡没有）：doc.locator('.coderef').nth(2).locator('.cr-lang')").toHaveText('Java');
  await expect(doc.locator('.coderef').nth(2).locator('.cr-run'), "四张引用卡片头部含路径与方法，源码高亮，运行按钮出现在 JS 与 Swift 卡片（Java 卡没有）：doc.locator('.coderef').nth(2).locator('.cr-run')").toHaveCount(0);
  await expect(f.page.locator(f_cardOf(4)).locator('.cr-code code.language-swift'), "四张引用卡片头部含路径与方法，源码高亮，运行按钮出现在 JS 与 Swift 卡片（Java 卡没有）：f.page.locator(f_cardOf(4)).locator('.cr-code code.language-swift')").toContainText('func testSave()');
  await expect(f.page.locator(f_cardOf(4)).locator('.cr-run'), "四张引用卡片头部含路径与方法，源码高亮，运行按钮出现在 JS 与 Swift 卡片（Java 卡没有）：f.page.locator(f_cardOf(4)).locator('.cr-run')").toHaveCount(1);
  // 预期 3：卡片源码来自服务端解析（含紧邻注释与完整方法），非文档内文本
  await expect(f.page.locator(f_cardOf(1)).locator('.cr-code'), "卡片源码来自服务端解析（含紧邻注释与完整方法），非文档内文本：f.page.locator(f_cardOf(1)).locator('.cr-code')").toContainText('目标：运行状态机');
  await expect(f.page.locator(f_cardOf(1)).locator('.cr-code'), "卡片源码来自服务端解析（含紧邻注释与完整方法），非文档内文本：f.page.locator(f_cardOf(1)).locator('.cr-code')").toContainText('test("通过用例α", function passCase()');
  assert.ok(f.requests('GET', /\/api\/testing\/case-source/).length >= 4, '每个引用块应向服务端请求解析');
});

/** 场景：JS 单用例运行状态机——运行中禁用防重复、通过提勾、失败 tips 详情、再次运行以新结果替换
 * 旧结果、两块互不串联。
 * 输入：【数据】两个可运行 JS 引用块，命令钩子首跑 α 通过、再跑 α 失败、β 恒失败；【界面】
 * 测试用例页签分别点两块「运行」，α 通过后改命令输出再跑一次。
 * 预期：运行中按钮禁用防重复，放行后绿勾且可复跑；失败块出错误详情 tips、不出现提勾；再次运行
 * 即使退出码 0 也按 TAP 失败替换旧结果且两块互不串联；命令为 node --test 精确锚定用例名 + 文件。
 * 单号：REQ-20261107-001。 */
test('SC-CASES-TAB-02 JS 单用例运行状态机与结果归属', async function testSingleCaseRunStateMachineAndResultOwnership(t) {
  // 输入：两个可运行 JS 引用块；命令钩子首次返回 α 通过、再次返回 α 失败，β 始终失败；首次经闸门等待。
  const a = i_item(1, { docs: { 'test-cases.md': f_CASES_MD } });
  const f = await f_openReqBoard(t, f_boardData({ items: [a], seed: f_seedFixture }));
  const gate = f_executionGate(t, f.commandOutputs);
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('cases')).click();
  await f_awaitCasesRendered(f);
  const first = f.page.locator(f_cardOf(1)).locator('.cr-run');
  const second = f.page.locator(f_cardOf(2)).locator('.cr-run');
  // 预期 1：运行中按钮禁用防重复（闸门挂起期间稳定可断言），放行后显示绿色提勾且可再次运行
  await first.click();
  await gate.ready;
  await expect(first, "运行中按钮禁用防重复（闸门挂起期间稳定可断言），放行后显示绿色提勾且可再次运行：first").toBeDisabled();
  await expect(first, "运行中按钮禁用防重复（闸门挂起期间稳定可断言），放行后显示绿色提勾且可再次运行：first").toHaveText('运行中…');
  gate.releaseGate();
  await expect(f.page.locator(f_cardOf(1)).locator('.badge-ok'), "运行中按钮禁用防重复（闸门挂起期间稳定可断言），放行后显示绿色提勾且可再次运行：f.page.locator(f_cardOf(1)).locator('.badge-ok')").toHaveText('✓');
  await expect(first, "运行中按钮禁用防重复（闸门挂起期间稳定可断言），放行后显示绿色提勾且可再次运行：first").toBeEnabled();
  await expect(first, "运行中按钮禁用防重复（闸门挂起期间稳定可断言），放行后显示绿色提勾且可再次运行：first").toHaveText('运行');
  // 预期 2：失败块显示错误详情 tips 且不出现提勾
  await second.click();
  await expect(f.page.locator(f_cardOf(2)).locator('.badge-ok'), "失败块显示错误详情 tips 且不出现提勾：f.page.locator(f_cardOf(2)).locator('.badge-ok')").toHaveCount(0);
  await f.page.locator(f_cardOf(2)).locator('.tips-btn').click();
  const tips = f.page.locator('.case-tips');
  await expect(tips, "失败块显示错误详情 tips 且不出现提勾：tips").toContainText('失败用例β');
  await expect(tips, "失败块显示错误详情 tips 且不出现提勾：tips").toContainText(f_DEMO_TEST_FILE);
  await expect(tips, "失败块显示错误详情 tips 且不出现提勾：tips").toContainText('node --test --test-name-pattern');
  await expect(tips, "失败块显示错误详情 tips 且不出现提勾：tips").toContainText('断言失败说明');
  await tips.locator('.close').click();
  await expect(tips, "失败块显示错误详情 tips 且不出现提勾：tips").toHaveCount(0);
  // 预期 3：改变命令输出后再次运行；即使退出码为 0，TAP 失败仍应替换旧结果，两块互不串联。
  f.commandOutputs.alpha = { status: 0, stdout: 'TAP version 13\nnot ok 1 - 通过用例α\n  ---\n  error: 二次运行失败说明\n  ...\n1..1\n', stderr: '再次运行的标准错误\n' };
  await first.click();
  await expect(f.page.locator(f_cardOf(1)).locator('.badge-ok'), "改变命令输出后再次运行；即使退出码为 0，TAP 失败仍应替换旧结果，两块互不串联。：f.page.locator(f_cardOf(1)).locator('.badge-ok')").toHaveCount(0);
  await expect(f.page.locator(f_cardOf(1)).locator('.tips-btn'), "改变命令输出后再次运行；即使退出码为 0，TAP 失败仍应替换旧结果，两块互不串联。：f.page.locator(f_cardOf(1)).locator('.tips-btn')").toHaveCount(1);
  await expect(f.page.locator(f_cardOf(2)).locator('.tips-btn'), "改变命令输出后再次运行；即使退出码为 0，TAP 失败仍应替换旧结果，两块互不串联。：f.page.locator(f_cardOf(2)).locator('.tips-btn')").toHaveCount(1);
  await f.page.locator(f_cardOf(1)).locator('.tips-btn').click();
  await expect(tips, '二次运行应展示本次 TAP 诊断').toContainText('二次运行失败说明');
  await expect(tips, '二次运行应展示命令的标准错误').toContainText('再次运行的标准错误');
  await tips.locator('.close').click();
  // 命令形态：node --test --test-name-pattern 精确锚定用例名 + 测试文件
  const nodeCalls = f_nodeCalls();
  assert.ok(nodeCalls.length >= 3, '至少三次经公共命令边界派发');
  assert.match(nodeCalls[0], /^--test --test-name-pattern \^通过用例α\$ .*demo\.test\.mjs$/, '命令应为 node --test 精确模式');
});

/** 场景：JSON 无效与文件缺失的块级错误只影响对应块；缺 test-cases.md 显示明确空态。
 * 输入：【数据】坏 JSON 块 + 指向不存在文件的块 + 正常块同页的 test-cases.md；对照条目无
 * test-cases.md；【界面】分别打开两条目切「测试用例」页签。
 * 预期：坏块显示块级错误（JSON 提示 / 引用错误），正常块继续渲染、整页不空白；无文档条目显示
 * 「暂无测试用例文档」空态。
 * 单号：REQ-20261107-001。 */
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
  const a = i_item(1, { docs: { 'test-cases.md': brokenMd } });
  const b = i_item(2);
  const f = await f_openReqBoard(t, f_boardData({ items: [a, b], seed: f_seedFixture }));
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('cases')).click();
  await f_awaitCasesRendered(f);
  const doc = f.page.locator(i_SEL.docView);
  // 预期 1：坏块显示块级错误（JSON 提示 / 引用错误），正常块继续渲染，整页不空白；
  // 文档一级标题同样被剥除，不影响错误隔离
  await expect(doc.locator('.coderef'), "坏块显示块级错误（JSON 提示 / 引用错误），正常块继续渲染，整页不空白；：doc.locator('.coderef')").toHaveCount(3);
  await expect(doc.locator('.coderef').first().locator('.cr-error'), "坏块显示块级错误（JSON 提示 / 引用错误），正常块继续渲染，整页不空白；：doc.locator('.coderef').first().locator('.cr-error')").toContainText('path 与 method');
  await expect(doc.locator('.coderef').nth(1).locator('.cr-error'), "坏块显示块级错误（JSON 提示 / 引用错误），正常块继续渲染，整页不空白；：doc.locator('.coderef').nth(1).locator('.cr-error')").toContainText('无法解析方法源码');
  await expect(doc.locator('.coderef').nth(2).locator('.cr-run'), "坏块显示块级错误（JSON 提示 / 引用错误），正常块继续渲染，整页不空白；：doc.locator('.coderef').nth(2).locator('.cr-run')").toHaveCount(1);
  await expect(doc.locator('h1'), "坏块显示块级错误（JSON 提示 / 引用错误），正常块继续渲染，整页不空白；：doc.locator('h1')").toHaveCount(0);
  // 预期 2：无 test-cases.md 的条目显示「暂无测试用例文档」空态而非占位提示
  await i_openItem(f, b.id);
  await f.page.locator(i_drawerTab('cases')).click();
  await f_awaitCasesRendered(f);
  await expect(f.page.locator(`${i_SEL.docView} [data-cases-empty]`), "无 test-cases.md 的条目显示「暂无测试用例文档」空态而非占位提示：f.page.locator(`${t_SEL.docView} [data-cases-empty]`)").toHaveText('暂无测试用例文档');
});

/** 场景：「运行全部」逐个运行页签内全部可运行 JS 用例（Java／Swift 卡不参与），运行中
 * 工具栏与各卡按钮禁用防重复、进度逐卡推进，完成后结果逐卡归属，出现失败时显示失败导航；
 * 工具栏位于条目详情头部需求标题行右侧（靠右对齐），页签切换清空、切回随重渲染恢复。
 * 输入：【数据】α、β 两个可运行 JS 块 + Java／Swift 仅展示块，α 通过（闸门观察运行中）、β 失败；
 * 【界面】点「运行全部」，完成后切走页签再切回。
 * 预期：工具栏在头部需求标题行内右侧；运行中工具栏与各卡按钮禁用、进度逐卡推进；完成后 α 绿勾、
 * β 失败 tips、按钮恢复；失败导航显示失败计数；仅派发两次 node 命令；切走清空、切回恢复。
 * 单号：REQ-20261107-001。 */
test('SC-CASES-TAB-04 运行全部状态机与逐卡结果归属', async function testRunAllStateMachineAndPerCardResults(t) {
  // 输入：CASES_MD（α、β 两个可运行 JS 块 + Java／Swift 仅展示块）；命令输出 α 通过（闸门观察运行中中间态）、β 失败
  const a = i_item(1, { docs: { 'test-cases.md': f_CASES_MD } });
  const f = await f_openReqBoard(t, f_boardData({ items: [a], seed: f_seedFixture }));
  const gate = f_executionGate(t, f.commandOutputs);
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('cases')).click();
  await f_awaitCasesRendered(f);
  const toolbar = f.page.locator('#drawer .drawer-title-row .cr-toolbar');
  const runAll = toolbar.locator('.cr-runall');
  // 预期 1：存在可运行 JS 用例时，工具栏出现在头部需求标题行内右侧（不在文档内容区）；
  // 点击后按钮禁用、显示进度，当前卡显示运行中、其余卡按钮同时禁用防并发单跑
  await expect(toolbar, "存在可运行 JS 用例时，工具栏出现在头部需求标题行内右侧（不在文档内容区）；：toolbar").toHaveCount(1);
  await expect(f.page.locator(`${i_SEL.docView} .cr-toolbar`), "存在可运行 JS 用例时，工具栏出现在头部需求标题行内右侧（不在文档内容区）；：f.page.locator(`${t_SEL.docView} .cr-toolbar`)").toHaveCount(0);
  await expect(runAll, "存在可运行 JS 用例时，工具栏出现在头部需求标题行内右侧（不在文档内容区）；：runAll").toBeEnabled();
  await expect(runAll, "存在可运行 JS 用例时，工具栏出现在头部需求标题行内右侧（不在文档内容区）；：runAll").toHaveText('运行全部');
  await runAll.click();
  await gate.ready;
  await expect(runAll, "存在可运行 JS 用例时，工具栏出现在头部需求标题行内右侧（不在文档内容区）；：runAll").toBeDisabled();
  await expect(runAll, "存在可运行 JS 用例时，工具栏出现在头部需求标题行内右侧（不在文档内容区）；：runAll").toHaveText('运行中…');
  await expect(toolbar.locator('.cr-runall-status'), "存在可运行 JS 用例时，工具栏出现在头部需求标题行内右侧（不在文档内容区）；：toolbar.locator('.cr-runall-status')").toHaveText('运行全部进行中：0/2');
  await expect(f.page.locator(f_cardOf(1)).locator('.cr-run'), "存在可运行 JS 用例时，工具栏出现在头部需求标题行内右侧（不在文档内容区）；：f.page.locator(f_cardOf(1)).locator('.cr-run')").toBeDisabled();
  await expect(f.page.locator(f_cardOf(1)).locator('.cr-run'), "存在可运行 JS 用例时，工具栏出现在头部需求标题行内右侧（不在文档内容区）；：f.page.locator(f_cardOf(1)).locator('.cr-run')").toHaveText('运行中…');
  await expect(f.page.locator(f_cardOf(2)).locator('.cr-run'), "存在可运行 JS 用例时，工具栏出现在头部需求标题行内右侧（不在文档内容区）；：f.page.locator(f_cardOf(2)).locator('.cr-run')").toBeDisabled();
  await expect(f.page.locator(f_cardOf(2)).locator('.cr-run'), "存在可运行 JS 用例时，工具栏出现在头部需求标题行内右侧（不在文档内容区）；：f.page.locator(f_cardOf(2)).locator('.cr-run')").toHaveText('运行');
  // 预期 2：放行后逐卡出结果——α 绿勾、β 失败 tips；完成后按钮全部恢复可再次运行
  gate.releaseGate();
  await expect(f.page.locator(f_cardOf(1)).locator('.badge-ok'), "放行后逐卡出结果——α 绿勾、β 失败 tips；完成后按钮全部恢复可再次运行：f.page.locator(f_cardOf(1)).locator('.badge-ok')").toHaveText('✓');
  await expect(f.page.locator(f_cardOf(2)).locator('.badge-ok'), "放行后逐卡出结果——α 绿勾、β 失败 tips；完成后按钮全部恢复可再次运行：f.page.locator(f_cardOf(2)).locator('.badge-ok')").toHaveCount(0);
  await expect(f.page.locator(f_cardOf(2)).locator('.tips-btn'), "放行后逐卡出结果——α 绿勾、β 失败 tips；完成后按钮全部恢复可再次运行：f.page.locator(f_cardOf(2)).locator('.tips-btn')").toHaveCount(1);
  await expect(runAll, "放行后逐卡出结果——α 绿勾、β 失败 tips；完成后按钮全部恢复可再次运行：runAll").toBeEnabled();
  await expect(runAll, "放行后逐卡出结果——α 绿勾、β 失败 tips；完成后按钮全部恢复可再次运行：runAll").toHaveText('运行全部');
  await expect(f.page.locator(f_cardOf(1)).locator('.cr-run'), "放行后逐卡出结果——α 绿勾、β 失败 tips；完成后按钮全部恢复可再次运行：f.page.locator(f_cardOf(1)).locator('.cr-run')").toBeEnabled();
  await expect(f.page.locator(f_cardOf(2)).locator('.cr-run'), "放行后逐卡出结果——α 绿勾、β 失败 tips；完成后按钮全部恢复可再次运行：f.page.locator(f_cardOf(2)).locator('.cr-run')").toBeEnabled();
  // 预期 3：存在失败时显示失败导航（↑／↓ 与失败计数）；恰好派发两次 node 命令（仅可运行 JS 块），
  // Java／Swift 块不发起任何运行请求
  await expect(toolbar.locator('.cr-nav'), "存在失败时显示失败导航（↑／↓ 与失败计数）；恰好派发两次 node 命令（仅可运行 JS 块），：toolbar.locator('.cr-nav')").toBeVisible();
  await expect(toolbar.locator('.cr-nav-status'), "存在失败时显示失败导航（↑／↓ 与失败计数）；恰好派发两次 node 命令（仅可运行 JS 块），：toolbar.locator('.cr-nav-status')").toHaveText('失败 1');
  const nodeCalls = f_nodeCalls();
  assert.equal(nodeCalls.length, 2, '运行全部应恰好派发两次 node 命令（两个可运行 JS 用例）');
  assert.match(nodeCalls[0], /--test-name-pattern \^通过用例α\$/, '首个命令应精确锚定 α 用例');
  assert.match(nodeCalls[1], /--test-name-pattern \^失败用例β\$/, '第二个命令应精确锚定 β 用例');
  assert.equal(f.requests('POST', /\/api\/testing\/case-run/).length, 2, 'Java/Swift 块不应发起运行请求');
  // 预期 4：切走页签即清空头部工具栏，切回「测试用例」随重渲染重新出现，不残留旧工具栏
  await f.page.locator(i_drawerTab('info')).click();
  await expect(f.page.locator('#drawer .cr-toolbar'), "切走页签即清空头部工具栏，切回「测试用例」随重渲染重新出现，不残留旧工具栏：f.page.locator('#drawer .cr-toolbar')").toHaveCount(0);
  await f.page.locator(i_drawerTab('cases')).click();
  await f_awaitCasesRendered(f);
  await expect(toolbar, "切走页签即清空头部工具栏，切回「测试用例」随重渲染重新出现，不残留旧工具栏：toolbar").toHaveCount(1);
});

/** 场景：运行全部出现失败后，↑／↓ 在失败用例卡片间循环导航并高亮定位（wrap-around，↑ 反向）；
 * 全部通过时不显示失败导航并显示全部通过计数；不同条目结果互不串联。
 * 输入：【数据】条目 A 三张 JS 卡（α 通过、β 失败、β 再失败），条目 B 单张 α 卡；【界面】A 跑
 * 运行全部后用失败导航 ↑／↓，B 跑运行全部。
 * 预期：结果逐卡归属、导航计数「失败 2」；↓ 逐张定位并高亮、计数 1/2→2/2、末尾循环回第一张；
 * ↑ 反向回退；全部通过显示通过计数、失败导航隐藏、无 tips；两条目共派发 4 次 node 命令。
 * 单号：REQ-20261107-001。 */
test('SC-CASES-TAB-05 失败用例上下导航与全部通过态', async function testFailedCaseNavigationAndAllPassedState(t) {
  // 输入：条目 A 三张 JS 卡（α 通过、β 失败、β 再失败）；条目 B 单张 α 卡（全部通过对照）
  const refBlock = (method) => ['```code-ref-js', JSON.stringify({ path: f_DEMO_TEST_FILE, method }, null, 2), '```', ''].join('\n');
  const navMd = ['# 测试用例', '', refBlock('passCase'), refBlock('failCase'), refBlock('failCase')].join('\n');
  const allPassMd = ['# 测试用例', '', refBlock('passCase')].join('\n');
  const a = i_item(1, { docs: { 'test-cases.md': navMd } });
  const b = i_item(2, { docs: { 'test-cases.md': allPassMd } });
  const f = await f_openReqBoard(t, f_boardData({ items: [a, b], seed: f_seedFixture }));
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('cases')).click();
  await f_awaitCasesRendered(f);
  const toolbarA = f.page.locator('#drawer .drawer-title-row .cr-toolbar');
  await toolbarA.locator('.cr-runall').click();
  // 预期 1：三卡结果各自归属（α 绿勾、两张 β 卡均失败 tips），导航计数为「失败 2」
  await expect(f.page.locator(f_cardOf(1)).locator('.badge-ok'), "三卡结果各自归属（α 绿勾、两张 β 卡均失败 tips），导航计数为「失败 2」：f.page.locator(f_cardOf(1)).locator('.badge-ok')").toHaveText('✓');
  await expect(f.page.locator(f_cardOf(2)).locator('.tips-btn'), "三卡结果各自归属（α 绿勾、两张 β 卡均失败 tips），导航计数为「失败 2」：f.page.locator(f_cardOf(2)).locator('.tips-btn')").toHaveCount(1);
  await expect(f.page.locator(f_cardOf(3)).locator('.tips-btn'), "三卡结果各自归属（α 绿勾、两张 β 卡均失败 tips），导航计数为「失败 2」：f.page.locator(f_cardOf(3)).locator('.tips-btn')").toHaveCount(1);
  await expect(toolbarA.locator('.cr-nav-status'), "三卡结果各自归属（α 绿勾、两张 β 卡均失败 tips），导航计数为「失败 2」：toolbarA.locator('.cr-nav-status')").toHaveText('失败 2');
  // 预期 2：↓ 依次定位第一、第二张失败卡并高亮（cr-flash，旧高亮同步清除），计数 1/2 → 2/2；
  // 再 ↓ 从末尾循环回第一张
  await toolbarA.locator('.cr-nav-next').click();
  await expect(f.page.locator(f_cardOf(2)), "↓ 依次定位第一、第二张失败卡并高亮（cr-flash，旧高亮同步清除），计数 1/2 → 2/2；：f.page.locator(f_cardOf(2))").toHaveClass(/cr-flash/);
  await expect(toolbarA.locator('.cr-nav-status'), "↓ 依次定位第一、第二张失败卡并高亮（cr-flash，旧高亮同步清除），计数 1/2 → 2/2；：toolbarA.locator('.cr-nav-status')").toHaveText('失败 2 · 1/2');
  await toolbarA.locator('.cr-nav-next').click();
  await expect(f.page.locator(f_cardOf(3)), "↓ 依次定位第一、第二张失败卡并高亮（cr-flash，旧高亮同步清除），计数 1/2 → 2/2；：f.page.locator(f_cardOf(3))").toHaveClass(/cr-flash/);
  await expect(f.page.locator(f_cardOf(2)), "↓ 依次定位第一、第二张失败卡并高亮（cr-flash，旧高亮同步清除），计数 1/2 → 2/2；：f.page.locator(f_cardOf(2))").not.toHaveClass(/cr-flash/);
  await expect(toolbarA.locator('.cr-nav-status'), "↓ 依次定位第一、第二张失败卡并高亮（cr-flash，旧高亮同步清除），计数 1/2 → 2/2；：toolbarA.locator('.cr-nav-status')").toHaveText('失败 2 · 2/2');
  await toolbarA.locator('.cr-nav-next').click();
  await expect(f.page.locator(f_cardOf(2)), "↓ 依次定位第一、第二张失败卡并高亮（cr-flash，旧高亮同步清除），计数 1/2 → 2/2；：f.page.locator(f_cardOf(2))").toHaveClass(/cr-flash/);
  await expect(toolbarA.locator('.cr-nav-status'), "↓ 依次定位第一、第二张失败卡并高亮（cr-flash，旧高亮同步清除），计数 1/2 → 2/2；：toolbarA.locator('.cr-nav-status')").toHaveText('失败 2 · 1/2');
  // 预期 3：↑ 反向回到上一张失败卡，计数同步回退
  await toolbarA.locator('.cr-nav-prev').click();
  await expect(f.page.locator(f_cardOf(3)), "↑ 反向回到上一张失败卡，计数同步回退：f.page.locator(f_cardOf(3))").toHaveClass(/cr-flash/);
  await expect(toolbarA.locator('.cr-nav-status'), "↑ 反向回到上一张失败卡，计数同步回退：toolbarA.locator('.cr-nav-status')").toHaveText('失败 2 · 2/2');
  // 预期 4：条目 B 单卡全部通过——状态显示全部通过计数，失败导航隐藏，不出现任何 tips
  await i_openItem(f, b.id);
  await f.page.locator(i_drawerTab('cases')).click();
  await f_awaitCasesRendered(f);
  const toolbarB = f.page.locator('#drawer .drawer-title-row .cr-toolbar');
  await toolbarB.locator('.cr-runall').click();
  await expect(f.page.locator(f_cardOf(1)).locator('.badge-ok'), "条目 B 单卡全部通过——状态显示全部通过计数，失败导航隐藏，不出现任何 tips：f.page.locator(f_cardOf(1)).locator('.badge-ok')").toHaveText('✓');
  await expect(toolbarB.locator('.cr-runall-status'), "条目 B 单卡全部通过——状态显示全部通过计数，失败导航隐藏，不出现任何 tips：toolbarB.locator('.cr-runall-status')").toHaveText('全部通过（1 个用例）');
  await expect(toolbarB.locator('.cr-nav'), "条目 B 单卡全部通过——状态显示全部通过计数，失败导航隐藏，不出现任何 tips：toolbarB.locator('.cr-nav')").toBeHidden();
  await expect(f.page.locator(`${i_SEL.docView} .tips-btn`), "条目 B 单卡全部通过——状态显示全部通过计数，失败导航隐藏，不出现任何 tips：f.page.locator(`${t_SEL.docView} .tips-btn`)").toHaveCount(0);
  const nodeCalls = f_nodeCalls();
  assert.equal(nodeCalls.length, 4, '条目 A 三次 + 条目 B 一次共应派发 4 次 node 命令');
});

/** 场景：基本信息「代码检视」按钮一键生成测试报告——服务端按条目 test-cases.md 的 code-ref-js
 * 引用解析涉及文件（同文件去重、不用名称模式、Node 内置覆盖率机制整体运行），覆盖率报告
 * 落条目目录 coverage-report.md 并经系统通道自动提交（仅该文件 pathspec、消息带单号），
 * 开发代码变更报告同步落盘留痕；测试报告页签只读渲染，不再提供生成按钮（REQ-20261031-001：
 * 生成统一由「代码检视」按钮触发）；重复生成内容无差异时跳过留痕（命令输出相同时报告内容确定；
 * 报告里的执行日期行已由 REQ-20261126-006 取消，报告不含任何元信息行）；块头「复制」写入剪贴板
 * 的内容带条目编号、标题与「未覆盖」说明，清单部分仍是「路径: 行号」（BUG-20261126-009）。
 * 输入：【数据】test-cases.md 引用同一测试文件的两个方法（去重为一次运行）、命令返回相同覆盖率
 * 表、预置板外脏文件对照；【界面】已合入档打开详情点基本信息「代码检视」，再重复生成一次。
 * 预期：覆盖率报告落条目目录并经系统通道自动提交（仅该文件 pathspec、消息带单号），开发代码
 * 变更报告同步落盘；测试报告页签只读无生成按钮；重复生成无差异时跳过留痕；块头「复制」内容带
 * 条目编号、标题与「未覆盖」说明。
 * 单号：REQ-20261107-001、REQ-20261031-001、BUG-20261126-009。 */
test('SC-CASES-TAB-06 测试按钮一键生成覆盖率报告落盘留痕与重复生成跳过', async function testCoverageReportGenerationAndCommit(t) {
  // 输入：test-cases.md 引用同一测试文件的两个方法（去重为一次运行）；命令返回相同覆盖率表；预置板外脏文件作对照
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
  // REQ-20261215-003：提交状态轮询触发抽屉重建的现场随分栏口径搬迁——提交状态在已完成 /
  // 已合入档拉取（已合入为独立状态 merged），条目按已合入播种并打开已合入档。
  const a = i_item(1, { status: 'merged', agentCompletedAt: '2026-11-21T00:00:00.000Z', docs: { 'test-cases.md': covMd } });
  const f = await f_openReqBoard(t, f_boardData({ items: [a], seed(fs) {
    f_seedFixture(fs);
    fs.writeFileSync(`${f_PROJECT_ROOT}/docs/notes.md`, '板外零散笔记\n');
  }, gitChanges: ['?? docs/notes.md'] }));
  const gate = f_executionGate(t, f.commandOutputs);
  await i_lane(f, 'merged');
  // 等摘要区读取报告文件结束，再判断它显示与否
  const summarySettled = f.page.waitForResponse(response => response.url().includes('dev-changes.md'));
  await i_openItem(f, a.id);
  await summarySettled;
  // 预期 1：不再有「代码检视」页签（BUG-20261202-005：报告只在基本信息摘要区显示）；生成统一由基本信息
  // 「代码检视」按钮触发；未生成时不显示摘要区，头部也不挂覆盖率工具栏
  await f_awaitCasesRendered(f);
  await expect(f.page.locator('#drawer .drawer-title-row .cr-toolbar .cr-coverage'), "测试报告页签不再提供生成按钮：f.page.locator('#drawer .drawer-title-row .cr-toolbar .cr-coverage')").toHaveCount(0);
  await expect(f.page.locator('#drawer [data-cr-toolbar]'), "头部不再挂覆盖率工具栏：f.page.locator('#drawer [data-cr-toolbar]')").toHaveCount(0);
  await expect(f.page.locator('#drawer [data-tab="coverage"]'), '「代码检视」页签已去掉').toHaveCount(0);
  assert.equal(await f.page.locator('#reportSummary').evaluate(el => !el || el.getClientRects().length > 0), false, '尚未生成检视报告时不应显示摘要区');
  // 范围锚定（未覆盖行只显示本单变更代码）：基线提交（主题不含单号）先纳入必然未覆盖的
  // neverBase；条目提交（主题含单号）追加 scopeProbe——报告未覆盖行应含 scopeProbe、不含 neverBase
  const demoPath = path.join(f_PROJECT_ROOT, f_DEMO_TEST_FILE);
  const originalSource = f.environment.fs.readTextFile(demoPath);
  const withBase = `${originalSource.replace(/\n+$/, '\n')}export function neverBase(n) {\n  return n * 7;\n}\n`;
  f.environment.fs.writeTextFile(demoPath, withBase);
  f.environment.git.i_run(['add', f_DEMO_TEST_FILE]);
  const baseCommit = f.environment.git.i_run(['commit', '-m', 'chore: 覆盖率范围基线（不含单号）']);
  assert.equal(baseCommit.status, 0, `基线提交应成功：${baseCommit.stderr}`);
  const withScope = `${withBase}export function scopeProbe(n) {\n  return n * 5;\n}\n`;
  f.environment.fs.writeTextFile(demoPath, withScope);
  f.environment.git.i_run(['add', f_DEMO_TEST_FILE]);
  const scopeCommit = f.environment.git.i_run(['commit', '-m', `feat: 覆盖率范围验证 ${a.id}`]);
  assert.equal(scopeCommit.status, 0, `条目提交应成功：${scopeCommit.stderr}`);
  const baseLine = withBase.split('\n').findIndex(l => l.includes('return n * 7;')) + 1;
  const scopeLine = withScope.split('\n').findIndex(l => l.includes('return n * 5;')) + 1;
  f.commandOutputs.coverage = { status: 1, stderr: '覆盖率命令的标准错误\n', stdout: [
    'TAP version 13', 'not ok 1 - 失败用例β',
    '# start of coverage report',
    '# file                     | line % | branch % | funcs % | uncovered lines',
    '# -------------------------|--------|----------|---------|----------------',
    '# scripts                  |        |          |         |',
    '#   tests                  |        |          |         |',
    `#     demo.test.mjs         | 80.00  | 75.00    | 50.00   | ${baseLine} ${scopeLine}`,
    '# all files                | 80.00  | 75.00    | 50.00   |',
    '# end of coverage report', '',
  ].join('\n') };
  const before = f.environment.git.i_log().length;
  // 预期 2：基本信息「测试」按钮一键生成——覆盖率命令去重后整体运行（无名称模式，带范围排除旗标）
  await f.page.locator(i_drawerTab('info')).click();
  await f.page.locator('#drawer [data-report-gen]').click();
  await gate.ready;
  const genBtn = f.page.locator('#drawer [data-report-gen]');
  await expect(genBtn, "检查中按钮禁用并显示检查中：genBtn").toBeDisabled();
  await expect(genBtn, "检视中按钮禁用并显示检视中：genBtn").toHaveText('检视中…');
  gate.releaseGate();
  const covCalls = f_nodeCalls().filter((c) => c.includes('--experimental-test-coverage'));
  assert.equal(covCalls.length, 1, '同文件多卡应去重为一次覆盖率运行');
  assert.match(covCalls[0], /^--test --experimental-test-coverage --test-coverage-exclude=\*\*\/node_modules\/\*\* --test-coverage-exclude=\S*litenvi-node\//, '命令应先带依赖排除再带测试门面排除旗标');
  assert.match(covCalls[0], /\S*demo\.test\.mjs$/, '命令应以测试文件收尾');
  assert.ok(!covCalls[0].includes('--test-name-pattern'), '覆盖率运行不应带用例名模式');
  // 预期 3：完成后应留在基本信息页签；报告按 Markdown 预览渲染；两份报告各一次留痕提交
  // 且 pathspec 各自仅报告文件；板外脏文件不被卷入
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示；等生成结束后回到基本信息再读摘要区
  await expect(f.page.locator("#drawer [data-report-gen]"), "生成结束后基本信息按钮应恢复可用").toBeEnabled({ timeout: 30000 });
  if (!(await f.page.locator(i_drawerTab("info")).getAttribute("class")).includes("active")) await f.page.locator(i_drawerTab("info")).click();
  const reportView = f.page.locator(`#reportSummary [data-summary-block="runs"] .coverage-report`);
  await expect(reportView.locator('pre').first(), "报告按 Markdown 预览渲染：reportView.locator('pre').first()").toContainText('uncovered lines');
  const reportPath = `${f_itemDirectory(a)}/coverage-report.md`;
  assert.ok(f.environment.fs.exists(reportPath), '覆盖率报告应落条目目录');
  const report1 = f.environment.fs.readTextFile(reportPath);
  assert.match(report1, /````text\n/, '运行输出应以代码围栏包裹（Markdown 预览）');
  assert.doesNotMatch(report1, /# 测试覆盖率报告/, '报告不应含 h1 标题（与页签上下文重复）');
  assert.doesNotMatch(report1, /生成时间|测试文件（|命令：|退出结果：|覆盖机制/, '报告不回流任何元信息列表（执行日期行已由 REQ-20261126-006 取消）');
  assert.doesNotMatch(report1, /TAP version 13/, '运行输出应仅保留覆盖率表（TAP 过程输出不进报告）');
  assert.match(report1, /## 标准错误输出\n[\s\S]*覆盖率命令的标准错误/, '报告应保存命令返回的标准错误');
  assert.match(report1, /# file\s*\|\s*uncovered lines/, '覆盖率表为未覆盖行清单（两列：文件 | 未覆盖行）');
  // diff coverage 汇总行（用户口径）：本单新增 3 行（scopeProbe 块）、其中未覆盖 1 行 → 2/3（66.67%）
  assert.match(report1, /本单新增行覆盖：2\/3（66\.67%）/, '顶部应呈现本单新增行覆盖汇总');
  // 未覆盖行范围限定本单变更代码：scopeProbe 行（本单提交新增、未执行）保留，neverBase 行
  //（基线提交纳入、非本单变更）被过滤；无未覆盖行的文件不入清单
  const demoRow = /# scripts\/tests\/demo\.test\.mjs[^\n]*/.exec(report1)?.[0] || '';
  assert.ok(demoRow, 'demo 行应在未覆盖清单中');
  assert.match(demoRow, /^# scripts\/tests\/demo\.test\.mjs\s*\|/, `清单行为完整相对路径两列格式：${demoRow}`);
  const uncoveredCol = demoRow.split('|').pop() || '';
  assert.ok(uncoveredCol.trim(), `demo 行应有未覆盖行：${demoRow}`);
  assert.match(uncoveredCol, new RegExp(`\\b${scopeLine}\\b`), `未覆盖行应含条目提交新增的 scopeProbe 行（${scopeLine}）：${demoRow}`);
  assert.doesNotMatch(uncoveredCol, new RegExp(`\\b${baseLine}\\b`), `未覆盖行不应含基线纳入的 neverBase 行（${baseLine}）——范围限定本单变更代码：${demoRow}`);
  // 复制未覆盖按钮：复制内容带条目编号、标题与「未覆盖」说明（BUG-20261126-009），清单部分仍是
  // 「路径: 行号」且只列本单新增行中的未覆盖行（scopeProbe 行，不含 neverBase 行），文件恰好一个
  await f.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await f.page.locator('[data-summary-copy]').click();
  await f.page.locator(i_SEL.toast, { hasText: '已复制' }).waitFor({ state: 'visible' });
  const copiedUncovered = await i_clipboard(f); // REQ-20261208-005：读取经剪贴板门面透传读真实剪贴板
  assert.ok(copiedUncovered.includes(a.id), `复制内容应包含条目完整编号 ${a.id}：${copiedUncovered}`);
  assert.ok(copiedUncovered.includes(a.title), `复制内容应包含条目标题原文「${a.title}」：${copiedUncovered}`);
  assert.ok(copiedUncovered.includes('未覆盖'), `复制内容应说明清单是未覆盖行：${copiedUncovered}`);
  const copiedLines = copiedUncovered.split('\n').filter((line) => /^(?:# )?\S+\.[a-z]+:\s+[\d,\s-]+$/i.test(line));
  assert.deepEqual(copiedLines, [`scripts/tests/demo.test.mjs: ${scopeLine}`], `复制内容的清单应只有「路径: 行号」一行且列本单新增的未覆盖行（不含 neverBase 行 ${baseLine}）：${copiedUncovered}`);
  assert.equal(liteFs.t_isPassthrough(reportPath), false, '报告路径必须属于内存域');
  assert.equal(liteFs.t_isPassthrough(path.join(f_PROJECT_ROOT, '.git')), false, 'Git 数据路径必须属于内存域');
  const log1 = f.environment.git.i_log();
  assert.equal(log1.length, before + 2, '一键生成应产生两次留痕提交（开发代码变更 + 覆盖率）');
  const covCommit = log1.at(-1);
  assert.match(covCommit.subject, new RegExp(`^doc: 测试覆盖率报告 ${a.id}$`), `覆盖率留痕提交主题应带单号：${covCommit.subject}`);
  assert.deepEqual(covCommit.paths, [`agent-team-board/data/requirements/${a.id}/coverage-report.md`], '覆盖率留痕提交 pathspec 应仅覆盖率报告文件');
  const changeCommit = log1.at(-2);
  assert.match(changeCommit.subject, new RegExp(`^doc: 开发代码变更报告 ${a.id}$`), `开发代码变更留痕提交主题应带单号：${changeCommit.subject}`);
  assert.deepEqual(changeCommit.paths, [`agent-team-board/data/requirements/${a.id}/dev-changes.md`], '开发代码变更留痕提交 pathspec 应仅变更报告文件');
  assert.match(f.environment.git.i_run(['status', '--porcelain']).stdout, /docs\/notes\.md/, '板外脏文件不应被卷入提交');
  // 预期 3.5：提交状态轮询发现新提交触发整抽屉重建——测试报告页签自动重新装载：报告预览
  // 不丢失；重建不得把滚动位置拽回顶部（小视口使报告内容必然溢出，滚动到底部后重建，位置应恢复）
  await f.page.setViewportSize({ width: 900, height: 400 });
  const scrolled = await f.page.locator('#drawer .drawer-body').evaluate(el => {
    el.scrollTop = 99999;
    return el.scrollTop;
  });
  assert.ok(scrolled > 0, '小视口下报告内容应溢出可滚动');
  const oldGenBtn = await genBtn.elementHandle();
  await f.page.waitForFunction(h => !h.isConnected, oldGenBtn, { timeout: 30000 });
  await expect(reportView.locator('pre').first(), "重建后报告预览不丢失：reportView.locator('pre').first()").toContainText('uncovered lines');
  const restored = await f.page.locator('#drawer .drawer-body').evaluate(el => el.scrollTop);
  assert.equal(restored, scrolled, '抽屉重建后应恢复重建前的滚动位置（不页面跳动）');
  // 预期 4：再次一键生成——报告内容（命令输出相同即确定；不含执行日期行——REQ-20261126-006）
  // 与上轮完全相同，两份报告均无差异，按既有口径跳过留痕提交（不产生空提交），页签预览
  // 保持最新报告
  const gate2 = f_executionGate(t, f.commandOutputs);
  await f.page.locator(i_drawerTab('info')).click();
  await f.page.locator('#drawer [data-report-gen]').click();
  await gate2.ready;
  gate2.releaseGate();
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示；等生成结束后回到基本信息再读摘要区
  await expect(f.page.locator("#drawer [data-report-gen]"), "生成结束后基本信息按钮应恢复可用").toBeEnabled({ timeout: 30000 });
  if (!(await f.page.locator(i_drawerTab("info")).getAttribute("class")).includes("active")) await f.page.locator(i_drawerTab("info")).click();
  const report2 = f.environment.fs.readTextFile(reportPath);
  assert.equal(report2, report1, '再次生成覆盖原文件；命令输出相同时内容与上轮完全一致');
  await expect(reportView.locator('pre').first(), "再次生成后页签预览保持最新报告：reportView.locator('pre').first()").toContainText('uncovered lines');
  const log2 = f.environment.git.i_log();
  // 预期：重复生成无需重复提交覆盖率，首轮的纯报告留痕不能成为逐笔检视的内容。
  assert.equal(log2.filter(commit => commit.subject === covCommit.subject).length, 1, '覆盖率内容不变时不应追加覆盖率留痕');
  const devChangesNow = f.environment.fs.readTextFile(`${f_itemDirectory(a)}/dev-changes.md`);
  assert.ok(!devChangesNow.includes(covCommit.hash.slice(0, 7)), '纯覆盖率留痕不得作为检视提交');
  assert.ok(!devChangesNow.includes(changeCommit.hash.slice(0, 7)), '纯代码检视留痕不得作为检视提交');
});

/** 场景：覆盖率页签经真实页面一键生成——覆盖率命令经 lite-cmd-node 真实执行官方 Linter
 * 夹具（真实配置 + 真实规则，REQ-20261116-002 迁移口径，不经内存 ESLint 命令）；覆盖率只算
 * 当前仓库自己的代码，依赖包（atb-eslint-plugin、litenvi-node）是第三方，不属于被测范围；
 * 报告生成、Git 留痕与页签展示口径保持。
 * 输入：【数据】真实临时项目内夹具（官方 Linter + 真实配置执行真实规则）经 code-ref 引用，
 * 条目开发提交向夹具追加探针行；【界面】开发中档点「代码检视」一键生成。
 * 预期：覆盖率命令真实执行（TAP 汇总与原生覆盖率表）、依赖包整包排除；报告落盘留痕、用例统计
 * 与未覆盖行按当前仓库源码归属（未覆盖行只列真实未覆盖的探针函数体）。
 * 单号：REQ-20261107-001、REQ-20261031-001、REQ-20261116-002。 */
test('SC-CASES-TAB-07 覆盖率报告按源码文件归属真实规则模块', async function testCoverageReportAttributesRealRuleModules(t) {
  // 输入：真实临时项目内夹具（官方 Linter + 真实配置执行真实规则）经 code-ref 引用；条目
  // 开发提交（feat，主题含单号）向夹具追加一行探针——本单新增行范围与未覆盖行号据此生效。
  const ruleFixture = 'scripts/tests/requirements/fixtures/coverage-rule.fixture.mjs';
  const md = [
    '# 测试用例',
    '',
    '```code-ref-js',
    JSON.stringify({ path: ruleFixture, method: 'testCoverageRuleFixtureRunsRealConfig' }, null, 2),
    '```',
    '',
  ].join('\n');
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-21T00:00:00.000Z', docs: { 'test-cases.md': md } });
  // REQ-20261218-006 SPEC-06 覆盖率闸门：夹具项目根补种 package.json（写法同 case-count 一致），
  // 栈识别放行后覆盖率命令才真实执行；归属逻辑与断言不变
  const f = await f_openReqBoard(t, baseBoardData({ items: [a], projectRoot: f_ATTR_ROOT, sourceDirectories: [f_ATTR_SOURCE_DIRECTORY], seed(fs) {
    fs.writeFileSync(path.join(f_ATTR_ROOT, 'package.json'), JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', dependencies: {} }, null, 2) + '\n');
  } }));
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  const ruleAbs = path.join(f_ATTR_ROOT, ruleFixture);
  const ruleOld = f.environment.fs.readTextFile(ruleAbs);
  // 探针为未被调用的多行具名函数：模块求值只覆盖签名行，函数体两行在真实运行中保持未覆盖
  const ruleNext = `${ruleOld}export function ruleAddedProbe() {\n  return 2;\n}\n`;
  f.environment.fs.writeTextFile(ruleAbs, ruleNext);
  f.environment.git.i_run(['add', ruleFixture]);
  assert.equal(f.environment.git.i_run(['commit', '-m', `feat: 规则夹具补充探针 ${a.id}`]).status, 0, '条目开发提交应成功');
  const addedLine = ruleNext.split('\n').findIndex(l => l.includes('return 2;')) + 1;
  const before = f.environment.git.i_log().length;
  // 预期 1：一键生成真实执行——路由响应含测试真实执行的 TAP 汇总与原生覆盖率表
  const reportDone = f.page.waitForResponse(r => r.url().includes('/api/testing/case-report'), { timeout: 120000 });
  await f.page.locator('#drawer [data-report-gen]').click();
  const payload = await (await reportDone).json();
  const stdout = String(payload?.coverage?.stdout ?? '');
  assert.match(stdout, /# tests 1/, '夹具用例应真实执行（TAP 汇总 1 例）');
  assert.match(stdout, /# pass 1/, '夹具用例应全部通过');
  assert.match(stdout, /# start of coverage report/, '真实运行应产生原生覆盖率表');
  assert.doesNotMatch(stdout, /litenvi-node/, '测试门面按命令排除项整包排除，不进覆盖率表');
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示；等生成结束后回到基本信息再读摘要区
  await expect(f.page.locator("#drawer [data-report-gen]"), "生成结束后基本信息按钮应恢复可用").toBeEnabled({ timeout: 30000 });
  if (!(await f.page.locator(i_drawerTab("info")).getAttribute("class")).includes("active")) await f.page.locator(i_drawerTab("info")).click();
  // 预期 2：报告落盘留痕（两份报告各一次提交、pathspec 仅报告文件）；用例统计与未覆盖行清单口径
  const report = f.environment.fs.readTextFile(`${baseItemDirectory(a, f_ATTR_ROOT)}/coverage-report.md`);
  assert.match(report, /- 用例总数：1/, '用例统计来自真实 TAP 汇总（总数 1）');
  assert.match(report, /- 通过：1/, '用例统计来自真实 TAP 汇总（通过 1）');
  // 汇总口径：临时项目基线不含夹具（lite 卷内 walk 看不到真实盘脚本目录），条目首触提交
  // 即夹具首次入库——整文件计入本单新增（43 行原有代码 + 3 行探针 = 46），其中函数体 2 行
  // 未覆盖 → 44/46（95.65%）；未覆盖行清单只列真实未覆盖的探针函数体两行。
  assert.match(report, /本单新增行覆盖：44\/46（95\.65%）/, '顶部汇总：整文件 46 行新增代码、2 行未覆盖 → 44/46');
  assert.match(report, new RegExp(`# ${ruleFixture.replaceAll('.', '\\.')}\\s*\\|\\s*${addedLine}-${addedLine + 1}`), '扁平布局：目录并入文件行显示完整相对路径与未覆盖行号');
  assert.doesNotMatch(report, new RegExp(a.id), '报告不应含条目单号（条目归属由留痕提交主题承载）');
  const log = f.environment.git.i_log();
  assert.equal(log.length, before + 2, '一键生成应产生两次留痕提交（开发代码变更 + 覆盖率）');
  assert.deepEqual(log.at(-1).paths, [`agent-team-board/data/requirements/${a.id}/coverage-report.md`], '覆盖率留痕提交 pathspec 应仅覆盖率报告文件');
  assert.deepEqual(log.at(-2).paths, [`agent-team-board/data/requirements/${a.id}/dev-changes.md`], '开发代码变更留痕提交 pathspec 应仅变更报告文件');
  // 预期 3：页签按 Markdown 预览最新报告，夹具路径行可见
  await expect(f.page.locator(`#reportSummary [data-summary-block="runs"] .coverage-report pre`).first(), "页签渲染应保留规则模块路径：f.page.locator(`#reportSummary [data-summary-block=\"runs\"] .coverage-report pre`).first()").toContainText('coverage-rule.fixture.mjs');
});

/** 场景：本单新增行范围不受关联提交条数限制，并按「最早触达前 → 工作区」的净新增代码行计算。
 * 输入：【Git】条目提交追加带注释行与空行的 earlyProbe；随后两条条目提交先加后删 churnProbe；
 * 再追加 52 条只动板外文档的条目提交（把早期源码提交挤出「最近 50 条」窗口）；【命令】覆盖率表
 * 仅 demo.test.mjs 的 earlyProbe 返回行未覆盖。
 * 预期：汇总为本单新增行覆盖 2/3（66.67%）——注释行与空行不计入、churnProbe 净变化为零不计入、
 * 早期源码提交不因提交条数被漏算；未覆盖清单含 earlyProbe 返回行，不含已删除的 churnProbe。
 * 单号：REQ-20261031-001。 */
test('SC-CASES-TAB-08 本单范围不限提交条数并按净新增代码行计算', async function testCoverageScopeNetAddedCodeLines(t) {
  const covMd = ['# 测试用例', '', '```code-ref-js', JSON.stringify({ path: f_DEMO_TEST_FILE, method: 'passCase' }, null, 2), '```', ''].join('\n');
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-21T00:00:00.000Z', docs: { 'test-cases.md': covMd } });
  const f = await f_openReqBoard(t, f_boardData({ items: [a], seed: f_seedFixture }));
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  // 输入：早期源码提交（上方空行 + 注释行 + 3 行代码）；先加后删的 churnProbe；52 条板外文档提交
  const demoPath = path.join(f_PROJECT_ROOT, f_DEMO_TEST_FILE);
  const originalSource = f.environment.fs.readTextFile(demoPath);
  const f_commit = (message) => {
    f.environment.git.i_run(['add', f_DEMO_TEST_FILE]);
    const result = f.environment.git.i_run(['commit', '-m', message]);
    assert.equal(result.status, 0, `提交应成功（${message}）：${result.stderr || result.stdout}`);
  };
  const withEarly = `${originalSource.replace(/\n+$/, '\n')}\n// 说明：早期探针（注释行与上方空行均不计入）\nexport function earlyProbe(n) {\n  return n * 9;\n}\n`;
  f.environment.fs.writeTextFile(demoPath, withEarly);
  f_commit(`feat: 早期探针 ${a.id}`);
  f.environment.fs.writeTextFile(demoPath, `${withEarly}export function churnProbe() {}\n`);
  f_commit(`feat: 先加 ${a.id}`);
  f.environment.fs.writeTextFile(demoPath, withEarly);
  f_commit(`refactor: 后删 ${a.id}`);
  for (let i = 1; i <= 52; i++) {
    f.environment.fs.writeTextFile(`${f_PROJECT_ROOT}/docs/round-${i}.md`, `# 第 ${i} 轮\n`);
    f.environment.git.i_run(['add', `docs/round-${i}.md`]);
    const result = f.environment.git.i_run(['commit', '-m', `doc: 第 ${i} 轮讨论 ${a.id}`]);
    assert.equal(result.status, 0, `板外文档提交 ${i} 应成功：${result.stderr || result.stdout}`);
  }
  const probeLine = withEarly.split('\n').findIndex(l => l.includes('return n * 9;')) + 1;
  f.commandOutputs.coverage = { status: 0, stderr: '', stdout: [
    'TAP version 13', 'ok 1 - 通过用例α',
    '# start of coverage report',
    '# file                     | line % | branch % | funcs % | uncovered lines',
    '# -------------------------|--------|----------|---------|----------------',
    '# scripts                  |        |          |         |',
    '#   tests                  |        |          |         |',
    `#     demo.test.mjs         | 80.00  | 75.00    | 50.00   | ${probeLine}`,
    '# all files                | 80.00  | 75.00    | 50.00   |',
    '# end of coverage report', '',
  ].join('\n') };
  await f.page.locator('#drawer [data-report-gen]').click();
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示；等生成结束后回到基本信息再读摘要区
  await expect(f.page.locator("#drawer [data-report-gen]"), "生成结束后基本信息按钮应恢复可用").toBeEnabled({ timeout: 30000 });
  if (!(await f.page.locator(i_drawerTab("info")).getAttribute("class")).includes("active")) await f.page.locator(i_drawerTab("info")).click();
  // 预期：本单新增代码行 = earlyProbe 的 3 行代码（2/3 覆盖）；早期源码提交不因 52 条后续
  // 文档提交被挤出范围；净变化为零的 churnProbe 与注释行、空行均不计入
  const report = f.environment.fs.readTextFile(`${f_itemDirectory(a)}/coverage-report.md`);
  assert.match(report, /本单新增行覆盖：2\/3（66\.67%）/, `汇总应为本单净新增代码行口径：${report}`);
  assert.match(report, new RegExp(`# scripts/tests/demo\\.test\\.mjs\\s*\\|\\s*${probeLine}\\s*\\n`), `未覆盖清单应仅含 earlyProbe 返回行：${report}`);
  assert.doesNotMatch(report, /churnProbe/, '净变化为零的行不属本单新增行');
});

/** 场景：大文件的净新增行精确计算——行比对规模超限时按「两侧唯一的相同行」锚点切分，不整段计入。
 * 输入：【Git】基线提交纳入 2100 行的大文件（每行唯一）；条目提交改其首行、中部插入 1 行代码 +
 * 1 空行、改其末行——改动分散在整文件，中段规模超出精确比对上限；【命令】覆盖率表把该文件
 * 既有的第 5 行（非本单新增）与新增的代码行都列为未覆盖。
 * 预期：本单新增代码行 = 3（首行、中部插入行、末行；空行不计）、未覆盖 2 → 1/3（33.33%）；
 * 未覆盖清单只含两行新增代码——既有的第 5 行不属本单新增行（若整段计入会把第 5 行也算进来）。
 * 单号：REQ-20261031-001。 */
test('SC-CASES-TAB-09 大文件净新增行精确计算', async function testCoverageScopeLargeFileExactDiff(t) {
  const bigRel = 'scripts/lib/big-fixture.mjs';
  const covMd = ['# 测试用例', '', '```code-ref-js', JSON.stringify({ path: f_DEMO_TEST_FILE, method: 'passCase' }, null, 2), '```', ''].join('\n');
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-21T00:00:00.000Z', docs: { 'test-cases.md': covMd } });
  const f = await f_openReqBoard(t, f_boardData({ items: [a], seed: f_seedFixture }));
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  // 输入：2100 行每行唯一的大文件入基线；条目提交改首行、中部插入、改末行
  const bigPath = path.join(f_PROJECT_ROOT, bigRel);
  const baseLines = Array.from({ length: 2100 }, (_, i) => `export const bigValue${i + 1} = ${i + 1};`);
  f.environment.fs.writeTextFile(bigPath, `${baseLines.join('\n')}\n`);
  f.environment.git.i_run(['add', bigRel]);
  assert.equal(f.environment.git.i_run(['commit', '-m', 'chore: 大文件基线（不含单号）']).status, 0, '大文件基线提交应成功');
  const nextLines = [...baseLines];
  nextLines[0] = 'export const bigValue1 = 1000001;';
  nextLines.push('export const bigValue2100 = 1002100;');
  nextLines.splice(1050, 0, "export const bigInserted = 'x';", '');
  f.environment.fs.writeTextFile(bigPath, `${nextLines.join('\n')}\n`);
  f.environment.git.i_run(['add', bigRel]);
  assert.equal(f.environment.git.i_run(['commit', '-m', `feat: 大文件首中末改动 ${a.id}`]).status, 0, '条目提交应成功');
  const insertedLine = nextLines.findIndex((l) => l.includes('bigInserted')) + 1;
  const lastLine = nextLines.length;
  f.commandOutputs.coverage = { status: 0, stderr: '', stdout: [
    'TAP version 13', 'ok 1 - 通过用例α',
    '# start of coverage report',
    '# file                     | line % | branch % | funcs % | uncovered lines',
    '# -------------------------|--------|----------|---------|----------------',
    '# scripts                  |        |          |         |',
    '#   lib                    |        |          |         |',
    `#     big-fixture.mjs      | 50.00  | 100.00   | 100.00  | 5 ${insertedLine} ${lastLine}`,
    '# all files                | 50.00  | 100.00   | 100.00  |',
    '# end of coverage report', '',
  ].join('\n') };
  await f.page.locator('#drawer [data-report-gen]').click();
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示；等生成结束后回到基本信息再读摘要区
  await expect(f.page.locator("#drawer [data-report-gen]"), "生成结束后基本信息按钮应恢复可用").toBeEnabled({ timeout: 30000 });
  if (!(await f.page.locator(i_drawerTab("info")).getAttribute("class")).includes("active")) await f.page.locator(i_drawerTab("info")).click();
  // 预期：只认 3 行新增代码（首行已覆盖；中部插入行与末行未覆盖）；既有的第 5 行不入清单
  const report = f.environment.fs.readTextFile(`${f_itemDirectory(a)}/coverage-report.md`);
  assert.match(report, /本单新增行覆盖：1\/3（33\.33%）/, `大文件应只计入真实新增代码行：${report}`);
  assert.match(report, new RegExp(`# scripts/lib/big-fixture\\.mjs\\s*\\|\\s*${insertedLine} ${lastLine}\\s*\\n`), `未覆盖清单应只含两行新增代码：${report}`);
});

/**
 * 场景：从测试用例页打开运行错误弹窗并关闭。
 * 输入：【界面】运行失败用例 β，再打开错误详情；外部命令返回退出码 1。
 * 预期：可访问的关闭按钮显示叉号；关闭后保留失败入口且不重跑。
 * 单号：BUG-20261125-004
 */
test('SC-ERR-CLOSE-01 错误弹窗使用看板关闭图标', async function testErrorDialogCloseIcon(t) {
  // 输入：预置含失败用例 β 的测试用例页。
  const item = i_item(1, { docs: { 'test-cases.md': f_CASES_MD } });
  const f = await f_openReqBoard(t, f_boardData({ items: [item], seed: f_seedFixture }));
  await i_openItem(f, item.id);
  await f.page.locator(i_drawerTab('cases')).click();
  await f_awaitCasesRendered(f);
  const card = f.page.locator(f_cardOf(2));
  await card.locator('.cr-run').click();
  const details = card.locator('.tips-btn');
  await details.click();

  // 预期 1：失败详情显示诊断，关闭按钮采用看板的叉号图标。
  const dialog = f.page.getByRole('dialog').filter({ hasText: '当前用例运行错误' });
  await expect(dialog, '错误弹窗应展示失败用例 β 的诊断').toContainText('断言失败说明');
  const close = dialog.getByRole('button', { name: '关闭', exact: true });
  assert.equal(await close.textContent(), '✕', '错误弹窗的关闭按钮应显示与看板同类弹窗一致的叉号');

  // 预期 2：关闭仅影响当前弹窗，失败结果仍可查看。
  await close.click();
  await expect(dialog, '点击关闭后应退出错误弹窗').toHaveCount(0);
  await expect(details, '关闭弹窗后应保留用例失败入口').toBeVisible();
  assert.equal(f.requests('POST', /\/api\/testing\/case-run/).length, 1, '关闭弹窗应保留唯一一次运行请求');
});
