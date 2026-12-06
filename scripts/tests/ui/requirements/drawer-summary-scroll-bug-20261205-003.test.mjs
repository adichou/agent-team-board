// BUG-20261205-003 条目详情抽屉整抽屉重建后的滚动位置恢复：基本信息摘要区（代码检视报告摘要）
// 由异步装载——重建时摘要区还是隐藏空壳，抽屉渲染末尾的同步回写被当时的短内容钳低，摘要装载
// 完成内容长高后没有再次回填，页面跳动、原阅读位置丢失（实测 923 被钳到 253）。
// 本文件用真实页面与生产前后端验证：同条目整抽屉重建后，摘要区装载落定时滚动位置应恢复重建前
// 值。看板服务经 i_openReqBoard 启动真实 atb serve 并导航首页；页面周期轮询挂起（timerMock），
// 用 i_tickIntervals() 手动推进以确定重建时机，摘要文档读取经响应闸门控制装载时机。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openReqBoard, i_boardData, i_item, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_openItem, i_SEL } from '../../lib/req-selectors.mjs';

// 私有：预置检视报告文档——摘要区探测到任一份即显示并装载；开发代码变更用真实围栏载荷
//（渲染为配置变更清单行），覆盖率报告带长表格围栏，保证小视口下摘要装载后的抽屉正文必然
// 溢出可滚动（滚动位置恢复才有可分辨的钳位差）。
const f_DEV_CHANGES_PAYLOAD = JSON.stringify({
  config: [{ path: 'scripts/lib/example.mjs', status: 'M', added: ['export function demo() {', '  return 1;', '}'], removed: [], addedOmitted: 0, removedOmitted: 0 }],
  tests: [],
  api: [],
  deps: { added: [], changed: [], removed: [] },
}, null, 2);
const f_DEV_CHANGES_REPORT = `# 开发代码变更\n\n\`\`\`dev-changes-json\n${f_DEV_CHANGES_PAYLOAD}\n\`\`\`\n`;
const f_COVERAGE_REPORT = [
  '## 用例统计',
  '',
  '- 用例总数：2',
  '- 通过：2',
  '- 本单新增行覆盖：54/56（96.43%）',
  '',
  '## 测试用例覆盖率',
  '',
  '```text',
  '# file                     | uncovered lines',
  '# -------------------------|----------------',
  ...Array.from({ length: 48 }, (_, i) => `# scripts/lib/module-${i + 1}.mjs | ${i + 10}`),
  '```',
  '',
].join('\n');

// 私有：等摘要区装载落定——变更块出现真实配置变更行、覆盖率块出现真实表格内容（可观察完成点），
// 两块内容都就位后再断言。只等待不断言：装载完成是渲染进度条件，不是被测业务规格，断言全部
// 留在各用例体内。
async function f_waitSummarySettled(f) {
  await expect(f.page.locator('#reportSummary [data-summary-changes]'), '摘要区关键代码变更块应完成装载').toContainText('配置变更');
  await expect(f.page.locator('#reportSummary [data-summary-block="runs"] .coverage-report'), '摘要区覆盖率块应完成装载').toContainText('module-48.mjs');
}

// 私有：改条目更新时间（看板与详情签名随之变化）并推进一轮轮询，驱动提交状态轮询同款的
// 整抽屉重建（看板签名变化 → refreshDrawer → renderDrawer）；等待旧正文脱离文档确认重建发生。
async function f_rebuildByPoll(f, it) {
  f.environment.fs.writeTextFile(`${i_BOARD_ROOT}/runtime/status/${it.id}.json`, JSON.stringify({ ...it, updatedAt: '2026-10-01T09:00:00.000Z' }));
  const staleBody = await f.page.locator('#drawer .drawer-body').elementHandle();
  await f.environment.timers.i_tickIntervals();
  await f.page.waitForFunction(handle => !handle.isConnected, staleBody, { timeout: 10_000 });
}

/**
 * 场景：复现回归——提交状态轮询发现变化触发整抽屉重建，摘要区异步装载完成后滚动位置应恢复
 * 重建前位置（不页面跳动、原阅读位置不丢）。
 * 输入：【界面】小视口打开已生成检视报告条目的详情，摘要区装载完成后滚到底部；【数据】条目
 * 更新时间变化后推进一轮轮询（整抽屉重建）。
 * 预期：重建后摘要区重新装载落定，抽屉正文滚动位置等于重建前记录的位置；摘要区内容完整不丢。
 * 单号：BUG-20261205-003。
 */
test('SC-REBUILD-SCROLL-01 轮询重建后摘要区装载完成恢复滚动位置', async function testPollRebuildRestoresScrollAfterSummarySettles(t) {
  // 输入：已生成检视报告的条目（目录里已有两份报告文档，摘要区随详情打开装载）
  const it = i_item(1, { docs: { 'dev-changes.md': f_DEV_CHANGES_REPORT, 'coverage-report.md': f_COVERAGE_REPORT } });
  const f = await i_openReqBoard(t, i_boardData({ items: [it], timerMock: true }));
  await i_openItem(f, it.id);
  await f_waitSummarySettled(f);
  // 小视口滚到底部：记录重建前阅读位置（内容含摘要区，必然溢出）
  await f.page.setViewportSize({ width: 900, height: 400 });
  const scrolled = await f.page.locator('#drawer .drawer-body').evaluate(el => { el.scrollTop = 999999; return el.scrollTop; });
  assert.ok(scrolled > 0, '小视口下含摘要区的内容应溢出可滚动');
  // 操作：条目更新 → 轮询重建（提交状态轮询同款整抽屉重建路径）
  await f_rebuildByPoll(f, it);
  // 预期 1：重建后摘要区重新装载，报告内容完整不丢失
  await f_waitSummarySettled(f);
  // 预期 2：摘要区装载完成后滚动位置恢复重建前位置——同步回写在摘要装载前发生时会被短内容
  // 钳低（实测 923 → 253），装载落定后必须回填到原位
  const restored = await f.page.locator('#drawer .drawer-body').evaluate(el => el.scrollTop);
  assert.equal(restored, scrolled, `抽屉重建且摘要区装载完成后应恢复重建前滚动位置（不页面跳动）：期望 ${scrolled}，实际 ${restored}`);
});

/**
 * 场景：竞态——摘要区探测响应被挂起，装载晚于重建与同步回写完成；放行后摘要装载落定时仍应
 * 恢复滚动位置（装载完成点与重建完成点之间的时间窗不导致位置丢失）。
 * 输入：【界面】同上滚到底部后重建；【网络】重建后两份报告文档的读取在响应阶段等待放行。
 * 预期：放行前摘要区保持隐藏（重建完成时内容仍短）；放行装载落定后滚动位置恢复重建前值。
 * 单号：BUG-20261205-003。
 */
test('SC-REBUILD-SCROLL-02 摘要装载晚于重建完成仍恢复滚动位置', async function testGatedSummaryLoadRestoresScrollAfterRebuild(t) {
  const it = i_item(1, { docs: { 'dev-changes.md': f_DEV_CHANGES_REPORT, 'coverage-report.md': f_COVERAGE_REPORT } });
  const f = await i_openReqBoard(t, i_boardData({ items: [it], timerMock: true }));
  await i_openItem(f, it.id);
  await f_waitSummarySettled(f);
  await f.page.setViewportSize({ width: 900, height: 400 });
  const scrolled = await f.page.locator('#drawer .drawer-body').evaluate(el => { el.scrollTop = 999999; return el.scrollTop; });
  assert.ok(scrolled > 0, '小视口下含摘要区的内容应溢出可滚动');
  // 输入：挂起重建后的摘要探测与装载读取（响应阶段闸门），把装载完成点推到重建完成点之后
  const gate = Promise.withResolvers();
  for (const name of ['dev-changes.md', 'coverage-report.md']) {
    f.environment.http.injectFault({ method: 'GET', path: `/api/item/${encodeURIComponent(it.id)}/doc/${name}`, phase: 'response', wait: gate.promise });
  }
  await f_rebuildByPoll(f, it);
  // 放行前：摘要区保持隐藏（探测未返回），此时同步回写的位置正处在被钳低的问题窗口
  await expect(f.page.locator('#reportSummary'), '放行前摘要区应保持隐藏（探测响应未返回）').toBeHidden();
  gate.resolve();
  await f_waitSummarySettled(f);
  // 预期：装载落定后滚动位置恢复重建前位置，不被装载前的短内容钳位值定格
  const restored = await f.page.locator('#drawer .drawer-body').evaluate(el => el.scrollTop);
  assert.equal(restored, scrolled, `摘要装载晚于重建完成时仍应恢复重建前滚动位置：期望 ${scrolled}，实际 ${restored}`);
});

// ---------- QA 补充用例（BUG-20261205-003 AI 测试轮）：路径分支 ----------

// 私有：只有开发代码变更报告时的长内容——配置变更条目足够多，保证小视口下摘要区装载后
// 抽屉正文溢出可滚动（没有覆盖率报告时靠这一块撑高）。
const f_TALL_DEV_CHANGES_REPORT = `# 开发代码变更\n\n\`\`\`dev-changes-json\n${JSON.stringify({
  config: Array.from({ length: 80 }, (_, i) => ({ path: `scripts/lib/config-${i + 1}.mjs`, status: 'M', added: [`export function option${i + 1}() {`, '  return 1;', '}'], removed: [], addedOmitted: 0, removedOmitted: 0 })),
  tests: [],
  api: [],
  deps: { added: [], changed: [], removed: [] },
}, null, 2)}\n\`\`\`\n`;

// 私有：按指定更新时间改条目状态文件并推进一轮轮询（整抽屉重建），等旧正文脱离文档。
async function f_rebuildAt(f, it, stamp) {
  f.environment.fs.writeTextFile(`${i_BOARD_ROOT}/runtime/status/${it.id}.json`, JSON.stringify({ ...it, updatedAt: stamp }));
  const staleBody = await f.page.locator('#drawer .drawer-body').elementHandle();
  await f.environment.timers.i_tickIntervals();
  await f.page.waitForFunction(handle => !handle.isConnected, staleBody, { timeout: 10_000 });
}

// 私有：小视口下把抽屉正文滚到底并返回位置；内容不足以滚动时直接判失败（前置不成立）。
async function f_scrollToBottom(f, min) {
  await f.page.setViewportSize({ width: 900, height: 400 });
  const scrolled = await f.page.locator('#drawer .drawer-body').evaluate(el => { el.scrollTop = 999999; return el.scrollTop; });
  assert.ok(scrolled >= min, `小视口下含摘要区的内容应溢出可滚动（至少 ${min}）：实际 ${scrolled}`);
  return scrolled;
}

async function f_readScrollTop(f) {
  return f.page.locator('#drawer .drawer-body').evaluate(el => el.scrollTop);
}

// 私有：给两份报告文档的读取挂响应闸门，返回放行函数。
function f_gateSummaryDocs(f, it) {
  const gate = Promise.withResolvers();
  for (const name of ['dev-changes.md', 'coverage-report.md']) {
    f.environment.http.injectFault({ method: 'GET', path: `/api/item/${encodeURIComponent(it.id)}/doc/${name}`, phase: 'response', wait: gate.promise });
  }
  return () => gate.resolve();
}

/**
 * 场景：分支——条目只有覆盖率报告、没有开发代码变更报告（摘要区仍显示，关键代码变更块是
 * 空态说明）；重建后摘要装载完成同样应恢复滚动位置。
 * 输入：【界面】小视口滚到底部；【数据】条目更新时间变化后推进一轮轮询（整抽屉重建）。
 * 预期：重建后摘要区显示空态说明与覆盖率内容，滚动位置等于重建前记录的位置。
 * 单号：BUG-20261205-003。
 */
test('SC-REBUILD-SCROLL-03 只有覆盖率报告时重建后恢复滚动位置', async function testRebuildRestoresScrollWithCoverageOnly(t) {
  const it = i_item(1, { docs: { 'coverage-report.md': f_COVERAGE_REPORT } });
  const f = await i_openReqBoard(t, i_boardData({ items: [it], timerMock: true }));
  await i_openItem(f, it.id);
  await expect(f.page.locator('#reportSummary [data-summary-block="runs"] .coverage-report'), '首次打开摘要区覆盖率块应完成装载').toContainText('module-48.mjs');
  const scrolled = await f_scrollToBottom(f, 300);
  await f_rebuildAt(f, it, '2026-10-01T09:00:00.000Z');
  await expect(f.page.locator('#reportSummary [data-summary-block="runs"] .coverage-report'), '重建后摘要区覆盖率块应重新装载').toContainText('module-48.mjs');
  await expect(f.page.locator('#reportSummary [data-dev-changes-empty]'), '没有开发代码变更报告时关键代码变更块显示空态说明').toHaveCount(1);
  const restored = await f_readScrollTop(f);
  assert.equal(restored, scrolled, `只有覆盖率报告时重建后应恢复重建前滚动位置：期望 ${scrolled}，实际 ${restored}`);
});

/**
 * 场景：分支——条目只有开发代码变更报告、没有覆盖率报告（覆盖率块是空态指引）；重建后
 * 关键代码变更块装载完成同样应恢复滚动位置。
 * 输入：【界面】小视口滚到底部；【数据】条目更新时间变化后推进一轮轮询（整抽屉重建）。
 * 预期：重建后关键代码变更块重新装载，滚动位置等于重建前记录的位置。
 * 单号：BUG-20261205-003。
 */
test('SC-REBUILD-SCROLL-04 只有开发代码变更报告时重建后恢复滚动位置', async function testRebuildRestoresScrollWithChangesOnly(t) {
  const it = i_item(1, { docs: { 'dev-changes.md': f_TALL_DEV_CHANGES_REPORT } });
  const f = await i_openReqBoard(t, i_boardData({ items: [it], timerMock: true }));
  await i_openItem(f, it.id);
  await expect(f.page.locator('#reportSummary [data-summary-changes]'), '首次打开摘要区关键代码变更块应完成装载').toContainText('配置变更');
  const scrolled = await f_scrollToBottom(f, 300);
  await f_rebuildAt(f, it, '2026-10-01T09:00:00.000Z');
  await expect(f.page.locator('#reportSummary [data-summary-changes]'), '重建后摘要区关键代码变更块应重新装载').toContainText('配置变更');
  await expect(f.page.locator('#reportSummary [data-coverage-empty]'), '没有覆盖率报告时覆盖率块显示空态指引').toHaveCount(1);
  const restored = await f_readScrollTop(f);
  assert.equal(restored, scrolled, `只有开发代码变更报告时重建后应恢复重建前滚动位置：期望 ${scrolled}，实际 ${restored}`);
});

/**
 * 场景：竞态——摘要装载被挂起期间连续发生两次整抽屉重建（轮询在慢响应窗口内又发现变化）；
 * 用户全程没有滚动，重建前记录的阅读位置不能因为中间一次重建被短内容钳低而丢失。
 * 输入：【界面】小视口滚到底部；【网络】两份报告文档读取在响应阶段等待放行；【数据】放行前
 * 条目连续两次更新并各推进一轮轮询。
 * 预期：放行并装载落定后，滚动位置等于第一次重建前记录的位置。
 * 单号：BUG-20261205-003。
 */
test('SC-REBUILD-SCROLL-05 摘要装载窗口内连续两次重建仍恢复原滚动位置', async function testDoubleRebuildInLoadWindowRestoresScroll(t) {
  const it = i_item(1, { docs: { 'dev-changes.md': f_DEV_CHANGES_REPORT, 'coverage-report.md': f_COVERAGE_REPORT } });
  const f = await i_openReqBoard(t, i_boardData({ items: [it], timerMock: true }));
  await i_openItem(f, it.id);
  await f_waitSummarySettled(f);
  const scrolled = await f_scrollToBottom(f, 300);
  const release = f_gateSummaryDocs(f, it);
  await f_rebuildAt(f, it, '2026-10-01T09:00:00.000Z');
  await f_rebuildAt(f, it, '2026-10-01T09:05:00.000Z');
  release();
  await f_waitSummarySettled(f);
  const restored = await f_readScrollTop(f);
  assert.equal(restored, scrolled, `摘要装载窗口内连续两次重建后仍应恢复第一次重建前的滚动位置：期望 ${scrolled}，实际 ${restored}`);
});

/**
 * 场景：竞态与隔离——条目 A 的摘要装载被挂起时切换到条目 B；A 的待恢复位置不能作用到 B，
 * B 从顶部开始；再切回 A 时属于换条目，同样从顶部开始。
 * 输入：【界面】A 滚到底部后重建并挂起摘要读取 → 点列表行打开 B → 放行 → 再点列表行回到 A。
 * 预期：B 打开后摘要区保持隐藏（B 无报告）、滚动位置为 0；A 再次打开并装载完成后滚动位置为 0。
 * 单号：BUG-20261205-003。
 */
test('SC-REBUILD-SCROLL-06 摘要装载窗口内切换条目不受待恢复位置影响', async function testSwitchItemInLoadWindowKeepsZeroTop(t) {
  const a = i_item(1, { docs: { 'dev-changes.md': f_DEV_CHANGES_REPORT, 'coverage-report.md': f_COVERAGE_REPORT } });
  const b = i_item(2);
  const f = await i_openReqBoard(t, i_boardData({ items: [a, b], timerMock: true }));
  await i_openItem(f, a.id);
  await f_waitSummarySettled(f);
  await f_scrollToBottom(f, 300);
  const release = f_gateSummaryDocs(f, a);
  await f_rebuildAt(f, a, '2026-10-01T09:00:00.000Z');
  // 宽视口下抽屉不覆盖列表，列表行才可点（900 宽是覆盖层布局）
  await f.page.setViewportSize({ width: 1400, height: 600 });
  await i_openItem(f, b.id);
  const settled = f.page.waitForResponse(response => response.url().includes(`${encodeURIComponent(a.id)}/doc/dev-changes.md`));
  release();
  await settled;
  await expect(f.page.locator(i_SEL.drawerItemId).first(), '条目 B 详情保持打开').toHaveText(b.id);
  assert.equal(await f.page.locator('#reportSummary').evaluate(el => el.hidden), true, '条目 B 没有检视报告，摘要区应保持隐藏');
  await f.page.setViewportSize({ width: 900, height: 400 });
  assert.equal(await f_readScrollTop(f), 0, '切换到条目 B 时抽屉正文应从顶部开始');
  await f.page.setViewportSize({ width: 1400, height: 600 });
  await i_openItem(f, a.id);
  await f.page.setViewportSize({ width: 900, height: 400 });
  await f_waitSummarySettled(f);
  assert.equal(await f_readScrollTop(f), 0, '换条目后重新打开条目 A 时抽屉正文应从顶部开始，不回到之前的阅读位置');
});

/**
 * 场景：外部环境异常——重建后两份报告文档读取失败（服务端 503）；摘要区保持隐藏、不闪现，
 * 抽屉正文滚动位置维持同步回写值，不出现额外跳动或异常。
 * 输入：【界面】小视口滚到底部；【网络】重建后两份报告文档的读取返回 503；【数据】推进一轮轮询。
 * 预期：两次失败读取都返回后摘要区隐藏，滚动位置不大于重建前位置（内容变短只可能被钳低）。
 * 单号：BUG-20261205-003。
 */
test('SC-REBUILD-SCROLL-07 重建后报告读取失败时摘要区隐藏且位置无异常', async function testRebuildWithProbeFailureKeepsSummaryHidden(t) {
  const it = i_item(1, { docs: { 'dev-changes.md': f_DEV_CHANGES_REPORT, 'coverage-report.md': f_COVERAGE_REPORT } });
  const f = await i_openReqBoard(t, i_boardData({ items: [it], timerMock: true }));
  await i_openItem(f, it.id);
  await f_waitSummarySettled(f);
  const scrolled = await f_scrollToBottom(f, 300);
  const removers = ['dev-changes.md', 'coverage-report.md'].map(name => f.environment.http.injectFault({ method: 'GET', path: `/api/item/${encodeURIComponent(it.id)}/doc/${name}`, status: 503, body: { error: '检视报告暂不可读（用例注入）' } }));
  t.after(() => { for (const remove of removers) remove(); });
  const failed = name => f.page.waitForResponse(response => response.url().includes(`${encodeURIComponent(it.id)}/doc/${name}`) && response.status() === 503);
  const changesFailed = failed('dev-changes.md');
  const coverageFailed = failed('coverage-report.md');
  await f_rebuildAt(f, it, '2026-10-01T09:00:00.000Z');
  await Promise.all([changesFailed, coverageFailed]);
  assert.equal(await f.page.locator('#reportSummary').evaluate(el => el.hidden), true, '报告读取失败时摘要区应保持隐藏');
  const restored = await f_readScrollTop(f);
  assert.ok(restored >= 0 && restored <= scrolled, `报告读取失败时滚动位置应维持同步回写值（0 到 ${scrolled} 之间）：实际 ${restored}`);
});
