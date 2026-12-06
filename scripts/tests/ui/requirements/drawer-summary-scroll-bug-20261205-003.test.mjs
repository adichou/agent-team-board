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
import { i_openItem } from '../../lib/req-selectors.mjs';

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
