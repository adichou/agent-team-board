// 检视报告「测试用例覆盖率」块头按钮成组靠右：真实页面与生产前后端，报告只播种初始文档，仅在环境边界装配。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_openReqBoard, i_item, i_boardData } from '../../lib/lite-board.mjs';
import { i_openItem, i_lane } from '../../lib/req-selectors.mjs';

// 私有：构造检视报告（沿用生产覆盖率报告「# file | uncovered lines」表格格式；rows 为空即无未覆盖行）
function f_report(rows) {
  const lines = rows.length
    ? ['# file | uncovered lines', ...rows.map(([file, ranges]) => `# ${file} | ${ranges}`)]
    : ['（无未覆盖行——本单新增行均已覆盖或无本单新增行）'];
  return ['# 测试覆盖率报告', '', '## 用例统计', '', '- 用例总数：1', '- 通过：1', '- 失败：0',
    '', '## 覆盖率', '', '```text', ...lines, '```', ''].join('\n');
}

// 私有：播种一条已接受条目并打开详情，等基本信息摘要区的覆盖率表渲染完成。
async function f_open(t, rows) {
  const item = i_item(1, { status: 'accepted', docs: { 'coverage-report.md': f_report(rows) } });
  const fixture = await i_openReqBoard(t, i_boardData({ items: [item] }));
  await i_lane(fixture, 'accepted');
  await i_openItem(fixture, item.id);
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示，下面的等待即就绪信号。
  await fixture.page.locator('#reportSummary [data-summary-block="runs"] .coverage-report pre').waitFor({ state: 'visible' });
  return { ...fixture, item };
}

/**
 * 场景：报告有未覆盖行时，块头「复制」与「查看代码」按钮成组靠右。
 * 输入：【报告】demo.mjs 第 2 行未覆盖；【界面】打开条目详情基本信息摘要区。
 * 预期：标题贴块头左缘；两按钮在块头内水平并排成一行、垂直居中对齐，组内间距均匀（设计值
 * 8px）且不重叠；最右「查看代码」右缘贴近块头右缘，标题与按钮组之间不留中部空洞。
 * 单号：BUG-20261127-003（EXPECT-01）
 */
test('SC-01 有未覆盖行时块头按钮成组靠右', async function testCoverageHeadButtonsAlignRight(t) {
  const f = await f_open(t, [['scripts/demo.mjs', '2']]);
  const runs = f.page.locator('#reportSummary [data-summary-block="runs"]');
  const head = runs.locator('.block-head');
  const copy = runs.locator('[data-summary-copy]');
  const view = runs.locator('[data-summary-view-uncovered]');
  assert.equal(await copy.count(), 1, '覆盖率块头应有「复制」按钮');
  assert.equal(await view.count(), 1, '报告有未覆盖行时块头应有「查看代码」按钮');
  const headBox = await head.boundingBox();
  const copyBox = await copy.boundingBox();
  const viewBox = await view.boundingBox();
  const titleBox = await head.locator('h1').boundingBox();
  assert.ok(headBox && copyBox && viewBox && titleBox, '块头、标题与两个按钮都应渲染出可测位置');
  // 预期 1：两按钮水平并排且「复制」在左——缺陷形态是 space-between 把中间子项顶到水平中部，
  // 与右缘按钮相距数百像素；成组后组内间距为设计值 8px，断言放宽到 20px 容差以不绑死样式数值。
  // 并排时右缘坐标差=右侧按钮宽+组内间距（约 78px），故判据用「左按钮右缘贴近右按钮左缘」，
  // 不能用两按钮右缘互相对齐（几何上仅垂直堆叠或重叠才可能成立）。
  const gap = viewBox.x - (copyBox.x + copyBox.width);
  assert.ok(gap >= 0,
    `「复制」应整体位于「查看代码」左侧且不重叠：复制右缘 ${copyBox.x + copyBox.width}，查看代码左缘 ${viewBox.x}`);
  assert.ok(gap <= 20,
    `两按钮组内间距应均匀贴近（设计值 8px，容差 20px），不应悬在块头中部：实测间距 ${gap}px`);
  // 预期 2：两按钮同一行且垂直居中对齐（顶、底缘差不大于 2px），不是上下堆叠。
  assert.ok(Math.abs(copyBox.y - viewBox.y) <= 2 && Math.abs(copyBox.height - viewBox.height) <= 2,
    `两按钮应同一行垂直对齐（容差 2px）：复制顶/高 ${copyBox.y}/${copyBox.height}，查看代码顶/高 ${viewBox.y}/${viewBox.height}`);
  // 预期 3：按钮组整体贴近块头右缘，标题贴近块头左缘，块头中部不残留空洞。
  assert.ok(Math.abs((viewBox.x + viewBox.width) - (headBox.x + headBox.width)) <= 4,
    `「查看代码」应贴近块头右缘（容差 4px）：按钮右缘 ${viewBox.x + viewBox.width}，块头右缘 ${headBox.x + headBox.width}`);
  assert.ok(Math.abs(titleBox.x - headBox.x) <= 4,
    `标题应贴近块头左缘（容差 4px）：标题左缘 ${titleBox.x}，块头左缘 ${headBox.x}`);
});

/**
 * 场景：报告无未覆盖行时块头只有「复制」，仍贴右缘（护栏用例，不登记）。
 * 输入：【报告】无未覆盖行；【界面】打开条目详情基本信息摘要区。
 * 预期：无「查看代码」入口，「复制」贴块头右缘，布局调整不改变该行为。
 * 单号：BUG-20261127-003（EXPECT-02）
 */
test('SC-02 无未覆盖行时复制按钮仍贴右缘', async function testCopyStaysRightWithoutUncoveredRows(t) {
  const f = await f_open(t, []);
  const runs = f.page.locator('#reportSummary [data-summary-block="runs"]');
  const head = runs.locator('.block-head');
  const copy = runs.locator('[data-summary-copy]');
  const view = runs.locator('[data-summary-view-uncovered]');
  assert.equal(await copy.count(), 1, '无未覆盖行时块头仍应有「复制」按钮');
  assert.equal(await view.count(), 0, '无未覆盖行时不提供「查看代码」入口');
  const headBox = await head.boundingBox();
  const copyBox = await copy.boundingBox();
  assert.ok(headBox && copyBox, '块头与复制按钮都应渲染出可测位置');
  assert.ok(Math.abs((copyBox.x + copyBox.width) - (headBox.x + headBox.width)) <= 4,
    `「复制」应贴块头右缘（容差 4px）：按钮右缘 ${copyBox.x + copyBox.width}，块头右缘 ${headBox.x + headBox.width}`);
});
