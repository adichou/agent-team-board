import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_item, i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

// BUG-20261102-007 修复回归：旧测试页签快照恢复归一当前页签。
// app.mjs normalizeDrawerTab 此前校验旧值有效却原样保留 test-cases.md，渲染层无任何页签匹配。

// 快照播种 + 刷新恢复：写入 atb.viewstate 后 reload，等待详情抽屉打开。
async function f_restoreDrawer(f, root, id, tab) {
  await f.page.evaluate(([root, id, tab]) => sessionStorage.setItem(`atb.viewstate:${root}`, JSON.stringify({ v: 1, view: 'status', drawer: { id, tab } })), [root, id, tab]);
  await f.page.reload();
  await expect(f.page.locator('#drawer'), "检查当前操作结果：f.page.locator('#drawer')").toBeVisible();
}

/**
 * 场景：旧浏览快照中的测试用例页签恢复到当前测试用例页签。
 * 输入：【文件】一个真实需求；【浏览状态】当前项目的历史快照 drawer.tab 为 test-cases.md；【界面】刷新页面恢复详情。
 * 预期：详情打开，测试用例页签选中并展示当前内容，恢复过程不写条目。
 * 单号：REQ-20261031-004、BUG-20261102-007；来源 testing-domain.mjs#drawerTabRules。
 */
test('SC-REQ-TAB-01 旧测试用例页签快照恢复', async function test_SC_REQ_TAB_01_旧测试用例页签快照恢复(t) {
  // 输入：【文件】一个真实需求；【浏览状态】当前项目的历史快照 drawer.tab 为 test-cases.md；【界面】刷新页面恢复详情。
  const a = i_item(1);
  const f = await i_openBoard(t, i_boardData({ items: [a] }));
  await f_restoreDrawer(f, i_PROJECT_ROOT, a.id, 'test-cases.md');
  const cases = f.page.locator('#drawer [data-tab="cases"]');
  await expect(cases, "SC-REQ-TAB-01 旧测试用例页签快照恢复：cases").toHaveClass(/active/);
  await expect(cases, "SC-REQ-TAB-01 旧测试用例页签快照恢复：cases").toHaveAttribute('aria-selected', 'true');
  await expect(f.page.locator('#drawer [data-pane="doc"]'), "SC-REQ-TAB-01 旧测试用例页签快照恢复：f.page.locator('#drawer [data-pane=\"doc\"]')").toBeVisible(); // 内容区与选中页签一致
  assert.equal(f.requests('POST', /\/api\/item\//).length, 0, '恢复快照不得修改条目');
});

/**
 * 场景：当前值 cases 的快照刷新后同样选中测试用例页签。
 * 输入：【浏览状态】快照 drawer.tab 为 cases；【界面】刷新恢复详情。
 * 预期：测试用例页签唯一选中，内容区可见。
 * 单号：BUG-20261102-007（验收：当前值行为与旧值归一后一致）。
 */
test('SC-REQ-TAB-02 当前 cases 页签快照恢复', async function test_SC_REQ_TAB_02_当前_cases_页签快照恢复(t) {
  // 输入：【浏览状态】快照 drawer.tab 为 cases；【界面】刷新恢复详情。
  const a = i_item(1);
  const f = await i_openBoard(t, i_boardData({ items: [a] }));
  await f_restoreDrawer(f, i_PROJECT_ROOT, a.id, 'cases');
  const cases = f.page.locator('#drawer [data-tab="cases"]');
  await expect(cases, "SC-REQ-TAB-02 当前 cases 页签快照恢复：cases").toHaveClass(/active/);
  await expect(cases, "SC-REQ-TAB-02 当前 cases 页签快照恢复：cases").toHaveAttribute('aria-selected', 'true');
  await expect(f.page.locator('#drawer [data-pane="doc"]'), "SC-REQ-TAB-02 当前 cases 页签快照恢复：f.page.locator('#drawer [data-pane=\"doc\"]')").toBeVisible();
});

/**
 * 场景：失效页签快照回落基本信息。
 * 输入：【浏览状态】快照 drawer.tab 为未知值 unknown.md；【界面】刷新恢复详情。
 * 预期：基本信息页签选中，不把旧页签名显示为额外页签。
 * 单号：BUG-20261102-007（验收：无效值回退到「基本信息」）。
 */
test('SC-REQ-TAB-03 失效页签快照回落基本信息', async function test_SC_REQ_TAB_03_失效页签快照回落基本信息(t) {
  // 输入：【浏览状态】快照 drawer.tab 为未知值 unknown.md；【界面】刷新恢复详情。
  const a = i_item(1);
  const f = await i_openBoard(t, i_boardData({ items: [a] }));
  await f_restoreDrawer(f, i_PROJECT_ROOT, a.id, 'unknown.md');
  const info = f.page.locator('#drawer [data-tab="info"]');
  await expect(info, "SC-REQ-TAB-03 失效页签快照回落基本信息：info").toHaveClass(/active/);
  await expect(info, "SC-REQ-TAB-03 失效页签快照回落基本信息：info").toHaveAttribute('aria-selected', 'true');
  const tabIds = [];
  for (const b of await f.page.locator('#drawer .drawer-tab').all()) tabIds.push(await b.getAttribute('data-tab'));
  assert.ok(!tabIds.includes('unknown.md'), '旧页签名不得显示为额外页签');
});

/**
 * 场景：有效文档页签快照恢复到对应内容。
 * 输入：【文件】条目含 design.md；【浏览状态】快照 drawer.tab 为 design.md；【界面】刷新恢复详情。
 * 预期：设计页签选中，内容区可见（既有恢复行为保持）。
 * 单号：BUG-20261102-007（验收：其他有效页签恢复到对应内容）。
 */
test('SC-REQ-TAB-04 有效文档页签快照恢复', async function test_SC_REQ_TAB_04_有效文档页签快照恢复(t) {
  // 输入：【文件】条目含 design.md；【浏览状态】快照 drawer.tab 为 design.md；【界面】刷新恢复详情。
  const a = i_item(1, { docs: { 'design.md': '# 设计\n\n设计说明内容。\n' } });
  const f = await i_openBoard(t, i_boardData({ items: [a] }));
  await f_restoreDrawer(f, i_PROJECT_ROOT, a.id, 'design.md');
  const design = f.page.locator('#drawer [data-tab="design.md"]');
  await expect(design, "SC-REQ-TAB-04 有效文档页签快照恢复：design").toHaveClass(/active/);
  await expect(design, "SC-REQ-TAB-04 有效文档页签快照恢复：design").toHaveAttribute('aria-selected', 'true');
  await expect(f.page.locator('#drawer [data-pane="doc"]'), "SC-REQ-TAB-04 有效文档页签快照恢复：f.page.locator('#drawer [data-pane=\"doc\"]')").toBeVisible();
});

/**
 * 场景：详情文档页签序列与文案规则（原 contract 单例 drawerTabRules 中无页面等价的排序/文案段）。
 * 输入：【文件】条目含 design.md/licenses.md/test-report.md 三文档（test-report.md 为收口报告，
 * 回归锚点：文档存在但不再设页签）；【界面】打开详情抽屉读取页签序列与文案。
 * 预期：序列为 info、说明、设计、开源许可（插设计之后）、测试用例、代码检视（固定结构化；REQ-20261031-001 起覆盖率页签更名为代码检视）；
 * 「测试报告」页签不渲染（test-report.md 文档存在也不出现，旧快照深链失效回落基本信息）；
 * 页签文案按 DOC_LABEL 中文名展示；disc 页签随讨论模块暂态隐藏不渲染（oncallVisible 恒 false，规则保留在 action 层）。
 * 单号：REQ-20261007-001、BUG-20261102-007；来源 testing-domain.mjs#drawerTabRules。
 */
test('SC-REQ-TAB-05 页签序列与文案规则', async function test_SC_REQ_TAB_05_页签序列与文案规则(t) {
  // 输入：【文件】条目含 design.md/licenses.md/test-report.md 三文档；【界面】打开详情抽屉读取页签序列与文案。
  const a = i_item(1, { docs: {
    'design.md': '# 设计\n\n设计正文。\n',
    'licenses.md': '# 开源许可\n\nMIT 许可。\n',
    'test-report.md': '# 测试报告\n\n报告正文。\n',
  } });
  const f = await i_openBoard(t, i_boardData({ items: [a] }));
  await f_restoreDrawer(f, i_PROJECT_ROOT, a.id, 'design.md');
  // 预期 1：页签序列——info 固定首位，README/design 固定，licenses 插设计之后，cases/coverage
  // 固定结构化页签（证据空态不隐藏）；「测试报告」页签已删除，test-report.md 文档存在也不出现；
  // disc 随讨论模块暂态隐藏不出现在序列中
  const tabIds = [];
  for (const b of await f.page.locator('#drawer .drawer-tab').all()) tabIds.push(await b.getAttribute('data-tab'));
  assert.deepEqual(tabIds, ['info', 'README.md', 'design.md', 'licenses.md', 'cases', 'coverage'],
    `页签序列应为规则序列（实际 ${tabIds.join(' → ')}）`);
  assert.equal(await f.page.locator('#drawer [data-tab="test-report.md"]').count(), 0, 'test-report.md 文档存在也不渲染「测试报告」页签');
  // 预期 2：文案——DOC_LABEL 页名词统一映射中文标签
  const labelOf = async (id) => (await f.page.locator(`#drawer [data-tab="${id}"]`).textContent()).trim();
  assert.equal(await labelOf('info'), '基本信息', '页签序列与文案规则');
  assert.equal(await labelOf('README.md'), '说明', '页签序列与文案规则');
  assert.equal(await labelOf('design.md'), '设计', '页签序列与文案规则');
  assert.equal(await labelOf('licenses.md'), '开源许可', '页签序列与文案规则');
  assert.equal(await labelOf('cases'), '测试用例', '页签序列与文案规则');
  assert.equal(await labelOf('coverage'), '代码检视', '页签序列与文案规则（REQ-20261031-001：覆盖率页签升级为代码检视）');
  // 预期 3：disc 无页面承载点（讨论模块暂态隐藏；drawerTabValid 的 oncallVisible 分支保留在 action 层）
  assert.equal(await f.page.locator('#drawer [data-tab="disc"]').count(), 0, 'disc 页签随讨论模块暂态隐藏，不渲染');
});
