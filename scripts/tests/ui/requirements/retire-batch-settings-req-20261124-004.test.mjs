// REQ-20261124-004：下线详情页「批量执行设置」（依赖与 Codex 本项模型），并在原位置增加
// 「代码检视报告摘要」区。真实页面与生产前后端，环境边界使用 litenvi-node（lite 链）。
// 覆盖面：详情页不再出现该块（需求与 Bug、中英文）、条目策略接口删除、policies.json 不再新建
// 且旧文件被清理、检视报告摘要区的位置 / 内容 / 交互 / 生成中状态 / 与页签同源。
// 用例注释格式：用例上方「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_itemDirectory, i_clipboard, i_openReqBoard } from '../../lib/lite-board.mjs';
import { i_drawerTab, i_lane, i_openItem } from '../../lib/req-selectors.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_DISPATCH_DIR = `${i_BOARD_ROOT}/runtime/dispatch`;
const f_POLICIES_PATH = `${f_DISPATCH_DIR}/policies.json`;
const f_INFO_PANE = '#drawer [data-pane="info"]';
const f_SUMMARY = '#reportSummary';

const f_REMOVED_TEXTS = ['批量执行设置', '保存依赖', '最近 Zcode 执行', '最近 Codex 执行', '模型配置待处理', 'Codex 模型', '保存本项模型设置'];
const f_REMOVED_TEXTS_EN = ['Batch execution settings', 'Save dependencies', 'Codex model'];

const f_SOURCE = '// 上下文起点\nexport const first = 1;\n// 中间上下文\nexport const second = 2;\nexport const third = 3;\n// 上下文终点\n';
const f_DEMO_TEST_FILE = 'scripts/tests/demo.test.mjs';

// 私有：展开详情后等基本信息各块就绪——元信息、操作按钮行、页签行都已渲染，再做「不出现」的判断。
async function f_infoReady(f) {
  await expect(f.page.locator(`${f_INFO_PANE} .meta-grid`), '基本信息元信息应已渲染').toBeVisible();
  await expect(f.page.locator(`${f_INFO_PANE} .drawer-actions`), '操作按钮行应已渲染').toBeVisible();
  await expect(f.page.locator('#drawer .drawer-tab').first(), '文档页签行应已渲染').toBeVisible();
}

// 私有：折叠空白后的可见文字（摘要区与页签分属两个容器，缩进与换行不同，比较前统一）。
function f_flat(text) {
  return text.replace(/\s+/g, ' ').trim();
}

// 私有：逐行读取「关键代码变更」各行的文字，用于摘要区与页签逐行比对。
async function f_rowTexts(f, rowsSelector) {
  return (await f.page.locator(rowsSelector).allInnerTexts()).map(f_flat);
}

// 私有：构造一份「上一次生成」的检视报告（关键代码变更）。只作为初始输入，不预置本次被测的展示结果。
function f_staleChanges(itemId) {
  const payload = {
    itemId, commits: 2, excluded: 1,
    config: [{ path: '过期配置文件.mjs', status: 'A', added: ['rules'], changed: [], removed: [] }],
    tests: [{ path: f_DEMO_TEST_FILE, status: 'M', harness: false, added: ['过期新增用例'], modified: [], removed: [], unchanged: [] }],
    api: [], unreadable: [],
  };
  return ['# 代码检视报告', '', '\x60\x60\x60dev-changes-json', JSON.stringify(payload), '\x60\x60\x60', ''].join('\n');
}

// 私有：构造覆盖率报告，沿用 REQ-20261110-001 的格式（统计 + 未覆盖行清单）。
function f_report(rows) {
  const lines = rows.length
    ? ['# file | uncovered lines', ...rows.map(([file, ranges]) => '# ' + file + ' | ' + ranges)]
    : ['（无未覆盖行——本单新增行均已覆盖或无本单新增行）'];
  return ['# 测试覆盖率报告', '', '## 用例统计', '', '- 用例总数：2', '- 通过：2', '- 失败：0',
    '', '## 覆盖率', '', '\x60\x60\x60text', ...lines, '\x60\x60\x60', ''].join('\n');
}

// 私有：带「上一次」检视报告的条目看板——摘要区应直接读到报告；源码供「查看代码」读取。
async function f_openWithReports(t, { status = 'accepted', extra = {} } = {}) {
  const item = i_item(1, { status, docs: {
    'dev-changes.md': f_staleChanges('REQ-20261001-001'),
    'coverage-report.md': f_report([['scripts/demo.mjs', '2']]),
  } });
  const f = await i_openReqBoard(t, i_boardData({ items: [item], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/scripts/demo.mjs`, f_SOURCE);
    Object.assign(volume, extra);
  } }));
  await i_lane(f, status === 'in-progress' ? 'confirming' : 'accepted');
  await i_openItem(f, item.id);
  return { ...f, item };
}

/**
 * 场景：需求与 Bug 的详情页「基本信息」不再出现「批量执行设置」整块，其余区域照常。
 * 输入：【文件】一条带下属 Bug 的需求、一条 Bug；存量 policies.json 给需求配了未完成的前置条目和本项模型。
 * 预期：基本信息里没有该块的任何文字与控件；元信息、下属 Bug 列表、操作按钮行、文档页签正常；
 * 切到英文同样不出现；整个过程不请求条目策略接口。
 * 单号：REQ-20261124-004（SPEC-01）。
 */
test('SC-01 详情页不再出现批量执行设置', async function testBatchSettingsRemovedFromDetail(t) {
  // 输入：一条带下属 Bug 的需求与一条 Bug，存量策略文件里给需求配了依赖和本项模型
  const requirement = i_item(1, { status: 'accepted' });
  const bug = i_item(2, { id: 'BUG-20261001-001', type: 'bug', status: 'accepted', parent: requirement.id });
  const f = await i_openReqBoard(t, i_boardData({ items: [requirement], seed(volume) {
    // 下属 Bug 按产品布局放在需求目录下的 bugs/ 子目录
    const bugDirectory = `${i_itemDirectory(requirement)}/bugs/${bug.id}`;
    volume.mkdirSync(bugDirectory, { recursive: true });
    volume.writeFileSync(`${bugDirectory}/README.md`, `# ${bug.id} ${bug.title}\n\n## 现象\n\n${bug.description}\n`);
    volume.writeFileSync(`${i_BOARD_ROOT}/runtime/status/${bug.id}.json`, JSON.stringify(bug));
    volume.mkdirSync(f_DISPATCH_DIR, { recursive: true });
    volume.writeFileSync(f_POLICIES_PATH, JSON.stringify({ version: 1, items: {
      [requirement.id]: { dependsOn: ['REQ-20260901-009'], modelSelection: { mode: 'explicit', modelId: 'fake-mini', reasoningEffort: 'medium' } },
    } }));
  } }));
  await i_lane(f, 'accepted');
  await i_openItem(f, requirement.id);
  await f_infoReady(f);
  await expect(f.page.locator(`${f_INFO_PANE} .bug-list`), '下属 Bug 列表应照常显示').toContainText(bug.id);

  // 预期 1：需求详情的基本信息里没有「批量执行设置」的容器与任何一行文字
  assert.equal(await f.page.locator('#depSettings').count(), 0, '需求详情不应再有「批量执行设置」容器');
  const infoText = f_flat(await f.page.locator(f_INFO_PANE).innerText());
  for (const text of f_REMOVED_TEXTS) assert.equal(infoText.includes(text), false, `需求详情基本信息不应出现「${text}」，实际文字：${infoText}`);

  // 预期 2：英文界面同样不出现
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('html'), '切换后页面语言应为英文').toHaveAttribute('lang', 'en');
  await f_infoReady(f);
  const infoTextEn = f_flat(await f.page.locator(f_INFO_PANE).innerText());
  for (const text of f_REMOVED_TEXTS_EN) assert.equal(infoTextEn.includes(text), false, `英文详情基本信息不应出现「${text}」，实际文字：${infoTextEn}`);
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('html'), '切回后页面语言应为中文').toHaveAttribute('lang', 'zh-CN');

  // 输入：再打开 Bug 详情
  await i_openItem(f, bug.id);
  await f_infoReady(f);

  // 预期 3：Bug 详情同样没有该块
  assert.equal(await f.page.locator('#depSettings').count(), 0, 'Bug 详情不应再有「批量执行设置」容器');
  const bugText = f_flat(await f.page.locator(f_INFO_PANE).innerText());
  for (const text of f_REMOVED_TEXTS) assert.equal(bugText.includes(text), false, `Bug 详情基本信息不应出现「${text}」，实际文字：${bugText}`);

  // 预期 4：整个过程没有请求条目策略接口
  assert.equal(f.requests('GET', /\/api\/item\/[^/]+\/policy/).length, 0, '打开详情不应再读取条目策略');
  assert.equal(f.requests('POST', /\/api\/item\/[^/]+\/policy/).length, 0, '打开详情不应再写入条目策略');
});

/**
 * 场景：条目策略接口随功能下线，读写都按未知接口返回。
 * 输入：【接口】对已存在的条目请求 GET / POST /api/item/{编号}/policy。
 * 预期：两者均返回 404 且错误说明是未知接口；POST 不产生任何落盘。
 * 单号：REQ-20261124-004（SPEC-02）。
 */
test('SC-02 条目策略接口按未知接口返回', async function testItemPolicyApiRemoved(t) {
  // 输入：一条已存在的条目
  const item = i_item(1, { status: 'accepted' });
  const f = await i_openReqBoard(t, i_boardData({ items: [item] }));
  const query = `project=${encodeURIComponent(i_PROJECT_ROOT)}`;

  // 预期 1：读取返回 404 且说明是未知接口
  const read = await f.environment.http.request('GET', `/api/item/${item.id}/policy?${query}`);
  assert.equal(read.status, 404, `读取条目策略应 404，实际 ${read.status} ${read.text}`);
  assert.match(read.json.error, /未知接口/, '错误说明应指明是未知接口');

  // 预期 2：写入返回 404 且说明是未知接口
  const write = await f.environment.http.request('POST', `/api/item/${item.id}/policy?${query}`, { dependsOn: [] });
  assert.equal(write.status, 404, `写入条目策略应 404，实际 ${write.status} ${write.text}`);
  assert.match(write.json.error, /未知接口/, '错误说明应指明是未知接口');

  // 预期 3：写入请求没有在派发目录留下策略文件
  assert.equal(f.environment.fs.exists(f_POLICIES_PATH), false, '策略接口下线后不应再生成 policies.json');
});

/**
 * 场景：全新项目初始化派发目录时不再新建 policies.json。
 * 输入：【文件】一条已计划条目，派发目录尚不存在；【命令】atb batch create。
 * 预期：批次创建成功，计数器文件与执行规范照常生成，policies.json 不存在，输出不含「受依赖阻塞」。
 * 单号：REQ-20261124-004（SPEC-03-1）。
 */
test('SC-03 派发目录初始化不再新建策略文件', async function testDispatchInitNoLongerCreatesPolicies(t) {
  // 输入：全新看板只有一条已计划条目
  const item = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [item] }));
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  assert.equal(f.environment.fs.exists(f_DISPATCH_DIR), false, '基线：操作前派发目录不存在');

  // 输入：经真实 CLI 创建批次
  const created = await agent.run(['batch', 'create']);

  // 预期 1：批次创建成功
  assert.equal(created.code, 0, `创建批次应成功，实际输出：${created.out} ${created.err}`);
  // 预期 2：派发目录里仍有计数器文件与执行规范，但没有策略文件
  assert.equal(f.environment.fs.exists(`${f_DISPATCH_DIR}/settings.json`), true, '计数器文件应照常生成');
  assert.equal(f.environment.fs.exists(`${f_DISPATCH_DIR}/worker-spec.md`), true, '执行规范应照常生成');
  assert.equal(f.environment.fs.exists(f_POLICIES_PATH), false, '初始化派发目录不应再新建 policies.json');
  // 预期 3：输出不再提「受依赖阻塞」
  assert.doesNotMatch(created.out, /受依赖阻塞/, `创建输出不应再提受依赖阻塞，实际输出：${created.out}`);
});

/**
 * 场景：存量项目里旧的 policies.json 在派发目录初始化时被清理。
 * 输入：【文件】一条已计划条目，策略文件里给它配了未完成的前置条目；【命令】atb batch create。
 * 预期：批次创建成功，候选数仍为 1（不被依赖排除），旧策略文件被删除，输出不含「受依赖阻塞」。
 * 单号：REQ-20261124-004（SPEC-03-2）。
 */
test('SC-04 旧策略文件在初始化时被删除', async function testLegacyPoliciesFileRemovedOnInit(t) {
  // 输入：已计划条目 + 旧策略文件（依赖一条未完成的前置条目）
  const item = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [item], seed(volume) {
    volume.mkdirSync(f_DISPATCH_DIR, { recursive: true });
    volume.writeFileSync(f_POLICIES_PATH, JSON.stringify({ version: 1, items: { [item.id]: { dependsOn: ['REQ-20260901-009'] } } }));
  } }));
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  assert.equal(f.environment.fs.exists(f_POLICIES_PATH), true, '基线：操作前旧策略文件存在');

  // 输入：经真实 CLI 创建批次（触发派发目录初始化）
  const created = await agent.json(['batch', 'create']);

  // 预期 1：条目进入候选，不再被依赖排除
  assert.equal(created.counts.candidates, 1, `已计划条目应进入候选，实际：${JSON.stringify(created.counts)}`);
  // 预期 2：旧策略文件被删除
  assert.equal(f.environment.fs.exists(f_POLICIES_PATH), false, '初始化后旧 policies.json 应被删除');
  // 预期 3：结果里不再有受阻计数
  assert.equal('blocked' in created.counts, false, `创建结果不应再带受阻计数，实际：${JSON.stringify(created.counts)}`);
});

/**
 * 场景：已生成检视报告的条目，基本信息里出现「代码检视报告摘要」，内容与「代码检视」页签一致。
 * 输入：【文件】条目目录已有 dev-changes.md 与 coverage-report.md；【界面】打开详情基本信息，再切到页签比对。
 * 预期：摘要区位于操作按钮行之后、文档区域之前；含报告生成时间、关键代码变更各行、测试用例覆盖率，
 * 文字与页签逐行一致；页签保留；比对过程不重新生成报告。
 * 单号：REQ-20261124-004（SPEC-06-1）。
 */
test('SC-05 检视报告摘要区与页签内容一致', async function testReportSummaryMatchesTab(t) {
  // 输入：带检视报告与覆盖率报告的条目，打开详情
  const f = await f_openWithReports(t);
  const changesPath = `${i_itemDirectory(f.item)}/dev-changes.md`;
  const before = f.environment.fs.readTextFile(changesPath);
  assert.equal(await f.page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).count(), 3, '基本信息应在原「批量执行设置」位置显示检视报告摘要（关键代码变更各行）');
  await expect(f.page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).first(), '摘要区应显示关键代码变更各行').toBeVisible({ timeout: 15_000 });

  // 预期 1：摘要区在基本信息页签内，位于操作按钮行之后、文档区域之前
  assert.equal(await f.page.locator(`${f_INFO_PANE} ${f_SUMMARY}`).count(), 1, '摘要区应位于基本信息页签内');
  const ordered = await f.page.evaluate(([info, summary]) => {
    const pane = document.querySelector(info);
    const target = pane.querySelector(summary);
    const actions = pane.querySelector('.drawer-actions');
    const docPane = document.querySelector('#drawer [data-pane="doc"]');
    // 两段位置关系分别取布尔再相与：元素直接参与位运算会得到 0，让结果恒为 false
    return Boolean(actions && target && docPane)
      && Boolean(actions.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING)
      && Boolean(target.compareDocumentPosition(docPane) & Node.DOCUMENT_POSITION_FOLLOWING);
  }, [f_INFO_PANE, f_SUMMARY]);
  assert.equal(ordered, true, '摘要区应在操作按钮行之后、文档区域之前');

  // 预期 2：摘要区含报告生成时间、关键代码变更三类与测试用例覆盖率统计
  const meta = f_flat(await f.page.locator(`${f_SUMMARY} [data-summary-meta]`).innerText());
  assert.match(meta, /检视报告生成时间：/, `摘要区应显示报告生成时间，实际：${meta}`);
  const summaryRows = await f_rowTexts(f, `${f_SUMMARY} [data-summary-changes] .report-row`);
  for (const label of ['配置变更', '测试用例变更', '公开接口变更']) {
    assert.equal(summaryRows.some(row => row.startsWith(label)), true, `摘要区应有「${label}」一行，实际：${summaryRows.join(' / ')}`);
  }
  const summaryRuns = f_flat(await f.page.locator(`${f_SUMMARY} [data-summary-runs]`).innerText());
  assert.match(summaryRuns, /用例总数 2/, `摘要区应显示用例总数，实际：${summaryRuns}`);

  // 预期 3：切到「代码检视」页签，页签保留且逐行文字与摘要区一致
  await f.page.locator(i_drawerTab('coverage')).click();
  await expect(f.page.locator('#docView [data-report-changes-host] .report-list'), '页签应照常显示关键代码变更').toBeVisible({ timeout: 15_000 });
  const tabRows = await f_rowTexts(f, '#docView [data-report-changes-host] .report-row');
  assert.deepEqual(tabRows, summaryRows, '页签与摘要区的关键代码变更各行文字应一致');
  const tabMeta = f_flat(await f.page.locator('#docView [data-report-meta]').innerText());
  assert.equal(tabMeta, meta, '页签与摘要区的报告生成时间应一致');
  const tabRuns = f_flat(await f.page.locator('#docView [data-report-block="runs"] .block-body').innerText());
  assert.equal(tabRuns, summaryRuns, '页签与摘要区的测试用例覆盖率文字应一致');

  // 预期 4：查看与比对不重新生成报告
  assert.equal(f.environment.fs.readTextFile(changesPath), before, '查看摘要区与页签不应改写检视报告');
});

/**
 * 场景：在摘要区点「详情」「复制」「查看代码」，效果与在页签里点相同。
 * 输入：【文件】报告含 demo.mjs 第 2 行未覆盖；【界面】摘要区依次点三个按钮，再在页签点「复制」比对。
 * 预期：详情弹层与查看代码弹层都能在当前页面打开并显示对应内容；摘要区与页签复制出的文本相同。
 * 单号：REQ-20261124-004（SPEC-06-2）。
 */
test('SC-06 摘要区按钮与页签按钮效果相同', async function testReportSummaryActionsMatchTab(t) {
  // 输入：带检视报告（含未覆盖行）的条目，打开详情并等摘要区就绪
  const f = await f_openWithReports(t);
  const tips = f.page.locator(`${f_SUMMARY} [data-summary-tips="1"]`);
  assert.equal(await tips.count(), 1, '摘要区「测试用例变更」一行应有「详情」按钮');
  await expect(tips, '摘要区「测试用例变更」一行应有「详情」按钮').toBeVisible({ timeout: 15_000 });

  // 预期 1：点「详情」在当前页面打开变更明细弹层
  await tips.click();
  const detail = f.page.getByRole('dialog');
  await expect(detail, '摘要区的「详情」应打开变更明细弹层').toContainText(f_DEMO_TEST_FILE);
  await detail.locator('.close').click();
  await expect(f.page.getByRole('dialog'), '关闭后弹层应消失').toHaveCount(0);

  // 预期 2：点「查看代码」在当前页面打开未覆盖源码弹层
  await f.page.locator(`${f_SUMMARY} [data-summary-view-uncovered]`).click();
  const source = f.page.getByRole('dialog', { name: '查看未覆盖源码' });
  await expect(source, '摘要区的「查看代码」应打开未覆盖源码弹层').toContainText('export const first = 1;');
  await source.locator('.close').click();
  await expect(f.page.getByRole('dialog'), '关闭后弹层应消失').toHaveCount(0);

  // 预期 3：摘要区与页签的「复制」写出同一份文本
  await f.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await f.page.locator(`${f_SUMMARY} [data-summary-copy]`).click();
  await expect.poll(() => i_clipboard(f), { message: '摘要区复制后应取得未覆盖行清单' }).toContain('scripts/demo.mjs');
  const summaryCopy = await i_clipboard(f);
  assert.match(summaryCopy, /REQ-20261001-001/, '复制内容应带上点击时所看条目的编号');
  await f.page.evaluate(() => navigator.clipboard.writeText('sentinel-before-tab-copy'));
  await f.page.locator(i_drawerTab('coverage')).click();
  await expect(f.page.locator('#docView [data-copy-uncovered]'), '页签应照常提供「复制」').toBeVisible({ timeout: 15_000 });
  await f.page.locator('#docView [data-copy-uncovered]').click();
  await expect.poll(() => i_clipboard(f), { message: '页签复制后剪贴板应被改写' }).not.toBe('sentinel-before-tab-copy');
  assert.equal(await i_clipboard(f), summaryCopy, '页签与摘要区复制出的文本应相同');
});

// 私有：真实生成检视报告的命令边界——用例执行与覆盖率命令由环境提供输出；gate 挂起覆盖率命令制造生成中窗口。
function f_installGenerationCommands() {
  const outputs = { coverage: null, gate: null };
  const entry = mgr.command('node');
  entry.t_onRun(async (call) => {
    if (call.argv[0] !== '--test' || call.options.cwd !== i_PROJECT_ROOT) return undefined;
    const gate = outputs.gate;
    outputs.gate = null;
    if (gate) await gate.wait;
    if (call.argv.includes('--experimental-test-coverage')) {
      if (!outputs.coverage) throw new Error('未配置本次覆盖率命令的原始输出');
      return outputs.coverage;
    }
    return { status: 0, stdout: 'TAP version 13\nok 1 - 演示用例\n# tests 1\n# pass 1\n# fail 0\n', stderr: '' };
  });
  return outputs;
}

// 私有：待测试条目（开发中且 Agent 已上报）看板——基本信息的「代码检视」按钮会出现；用例引用一条演示用例。
async function f_openPendingTestItem(t, { withStaleReports = false } = {}) {
  const cases = ['# 测试用例', '', '\x60\x60\x60code-ref-js', JSON.stringify({ path: f_DEMO_TEST_FILE, method: '演示用例' }), '\x60\x60\x60', ''].join('\n');
  const item = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-21T00:00:00.000Z', docs: withStaleReports
    ? { 'test-cases.md': cases, 'dev-changes.md': f_staleChanges('REQ-20261001-001'), 'coverage-report.md': f_report([]) }
    : { 'test-cases.md': cases } });
  const f = await i_openReqBoard(t, i_boardData({ items: [item], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/${f_DEMO_TEST_FILE}`, 'import { test } from "node:test";\nimport assert from "node:assert/strict";\n\ntest("演示用例", () => {\n  assert.ok(true);\n});\n');
    volume.writeFileSync(`${i_PROJECT_ROOT}/scripts/demo.mjs`, f_SOURCE);
  } }));
  const outputs = f_installGenerationCommands();
  t.after(() => { outputs.gate?.release(); mgr.command('node').t_onRun(null); });
  const probeLine = f_SOURCE.split('\n').findIndex(line => line.includes('second')) + 1;
  outputs.coverage = { status: 0, stdout: [
    'TAP version 13', 'ok 1 - 演示用例', '# tests 1', '# pass 1', '# fail 0',
    '# start of coverage report',
    '# file                     | line % | branch % | funcs % | uncovered lines',
    '# -------------------------|--------|----------|---------|----------------',
    '# scripts                  |        |          |         |',
    `#     demo.mjs             | 90.00  | 80.00    | 70.00   | 3 ${probeLine}`,
    '# all files                | 90.00  | 80.00    | 70.00   |',
    '# end of coverage report', '',
  ].join('\n'), stderr: '' };
  await i_lane(f, 'confirming');
  await i_openItem(f, item.id);
  return { ...f, item, outputs };
}

// 私有：构造一个挂在下一次覆盖率命令上的闸门——命令开始后等待，直到 release 被调用。
function f_gate() {
  const gate = {};
  gate.wait = new Promise((resolve) => { gate.release = resolve; });
  return gate;
}

/**
 * 场景：还没生成检视报告时，摘要区提供生成入口；生成期间两处按钮同步忙态，完成后就地填入内容。
 * 输入：【文件】待测试条目，尚无检视报告；【界面】在摘要区点「代码检视」，覆盖率命令挂起后再放行。
 * 预期：先显示「尚未生成代码检视报告」与按钮；生成中摘要区与基本信息两处按钮都显示「检视中…」并禁用；
 * 完成后摘要区自动出现报告内容、两处按钮恢复、页面不刷新也不跳页签，页签内容与摘要区一致。
 * 单号：REQ-20261124-004（SPEC-06-3）。
 */
test('SC-07 未生成报告时从摘要区生成并就地填入', async function testGenerateFromSummaryFillsInPlace(t) {
  // 输入：待测试条目，尚无检视报告
  const f = await f_openPendingTestItem(t);
  const changesPath = `${i_itemDirectory(f.item)}/dev-changes.md`;
  assert.equal(f.environment.fs.exists(changesPath), false, '基线：操作前尚无检视报告');
  const summaryButton = f.page.locator(`${f_SUMMARY} [data-summary-gen]`);
  assert.equal(await summaryButton.count(), 1, '未生成报告时摘要区应提供「代码检视」按钮');
  await expect(summaryButton, '未生成报告时摘要区应提供「代码检视」按钮').toBeVisible();

  // 预期 1：摘要区说明尚未生成报告
  await expect(f.page.locator(`${f_SUMMARY} [data-summary-empty]`), '未生成报告时摘要区应给出说明').toContainText('尚未生成代码检视报告');

  // 输入：挂起覆盖率命令后，点摘要区的「代码检视」
  const pending = f_gate();
  f.outputs.gate = pending;
  await f.page.evaluate(() => { window.__atbSummaryMarker = 'kept'; });
  await summaryButton.click();

  // 预期 2：生成中两处按钮都显示「检视中…」并禁用
  await expect(summaryButton, '生成中摘要区按钮应显示检视中').toHaveText('检视中…');
  await expect(summaryButton, '生成中摘要区按钮应禁用').toBeDisabled();
  const infoButton = f.page.locator('#drawer [data-report-gen]');
  await expect(infoButton, '生成中基本信息按钮应同步显示检视中').toHaveText('检视中…');
  await expect(infoButton, '生成中基本信息按钮应同步禁用').toBeDisabled();

  // 输入：放行覆盖率命令
  pending.release();

  // 预期 3：完成后摘要区自动填入报告内容，两处按钮恢复
  await expect(f.page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).first(), '完成后摘要区应自动显示关键代码变更').toBeVisible({ timeout: 30_000 });
  assert.equal(await f.page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).count() > 0, true, '完成后摘要区应自动显示关键代码变更');
  await expect(summaryButton, '完成后摘要区按钮应恢复').toHaveText('代码检视');
  await expect(summaryButton, '完成后摘要区按钮应可用').toBeEnabled();
  await expect(infoButton, '完成后基本信息按钮应恢复').toHaveText('代码检视');
  assert.equal(f.environment.fs.exists(changesPath), true, '完成后检视报告应真实落盘');

  // 预期 4：没有刷新页面，也仍停留在基本信息页签
  assert.equal(await f.page.evaluate(() => window.__atbSummaryMarker), 'kept', '摘要区生成完成不应刷新页面');
  await expect(f.page.locator(i_drawerTab('info')), '从摘要区生成后应仍停留在基本信息页签').toHaveClass(/active/);

  // 预期 5：页签与摘要区读同一份报告
  const summaryRows = await f_rowTexts(f, `${f_SUMMARY} [data-summary-changes] .report-row`);
  await f.page.locator(i_drawerTab('coverage')).click();
  await expect(f.page.locator('#docView [data-report-changes-host] .report-list'), '页签应显示同一份报告').toBeVisible({ timeout: 15_000 });
  assert.deepEqual(await f_rowTexts(f, '#docView [data-report-changes-host] .report-row'), summaryRows, '页签与摘要区应显示同一份报告');
});

/**
 * 场景：摘要区与页签读同一份报告，在基本信息重新生成后摘要区随之更新。
 * 输入：【文件】待测试条目带着一份「上一次」的检视报告；【界面】点基本信息的「代码检视」重新生成。
 * 预期：生成前摘要区显示旧报告；重新生成后摘要区换成新报告，旧文件名不再出现，与页签逐行一致。
 * 单号：REQ-20261124-004（SPEC-06-4）。
 */
test('SC-08 重新生成后摘要区与页签同步更新', async function testSummaryFollowsRegeneration(t) {
  // 输入：待测试条目带旧报告，打开详情
  const f = await f_openPendingTestItem(t, { withStaleReports: true });
  const summaryRowsBefore = f.page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`);
  assert.equal(await summaryRowsBefore.count() > 0, true, '生成前基本信息应在原「批量执行设置」位置显示旧报告摘要');
  await expect(summaryRowsBefore.first(), '摘要区应先显示旧报告').toBeVisible({ timeout: 15_000 });
  // 旧报告的「配置变更」行是新增 1（过期配置文件.mjs）；本项目没有任何配置文件变更，真实生成的新报告
  // 该行为新增 0。行文字只含类别与计数，所以用这一行的计数区分新旧报告。
  const staleRows = await f_rowTexts(f, `${f_SUMMARY} [data-summary-changes] .report-row`);
  assert.equal(staleRows.some(row => row.startsWith('配置变更 · 新增 1')), true, `基线：生成前摘要区显示的是旧报告（配置变更新增 1），实际：${staleRows.join(' / ')}`);

  // 输入：点基本信息的「代码检视」重新生成
  const pending = f_gate();
  f.outputs.gate = pending;
  await f.page.locator('#drawer [data-report-gen]').click();
  await expect(f.page.locator('#drawer [data-report-gen]'), '生成中基本信息按钮应显示检视中').toHaveText('检视中…');
  pending.release();

  await expect(f.page.locator(i_drawerTab('coverage')), '基本信息按钮生成完成后应切到代码检视页签').toHaveClass(/active/, { timeout: 30_000 });
  await expect(f.page.locator('#drawer [data-report-gen]'), '完成后按钮应恢复').toHaveText('代码检视', { timeout: 30_000 });
  // 预期 2：页签显示新报告
  await expect(f.page.locator('#docView [data-report-changes-host] .report-list'), '页签应显示新报告').toBeVisible({ timeout: 15_000 });
  const tabRows = await f_rowTexts(f, '#docView [data-report-changes-host] .report-row');

  // 从基本信息按钮生成会切到页签（基本信息页签随之隐藏）；切回基本信息再读摘要区
  await f.page.locator(i_drawerTab('info')).click();
  await expect(summaryRowsBefore.first(), '重新生成后摘要区仍应显示报告').toBeVisible({ timeout: 15_000 });
  // 预期 1：重新生成后摘要区换成新报告
  const summaryRows = await f_rowTexts(f, `${f_SUMMARY} [data-summary-changes] .report-row`);
  assert.equal(summaryRows.some(row => row.startsWith('配置变更 · 新增 0')), true, `重新生成后摘要区应换成新报告（配置变更新增 0），实际：${summaryRows.join(' / ')}`);
  assert.equal(JSON.stringify(summaryRows) === JSON.stringify(staleRows), false, `重新生成后摘要区应换成新报告，实际仍为：${summaryRows.join(' / ')}`);

  // 预期 3：摘要区与页签逐行一致
  assert.deepEqual(summaryRows, tabRows, '重新生成后页签与摘要区应显示同一份新报告');
});
