// 分析任务在途子代理卡片浏览器功能用例：运行账本播种在途 run 后，任务页 refine 模式面板
// 渲染「在途子代理 N/3」、在途卡片（条目可点跳详情、已用时）与统计「处理中 = 在途数」
//（REQ-20260922-004 P8 页画面；REQ-20261201-012 起无批次账本，在途以 loop 运行账本形态播种）。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_boardData, i_item, i_BOARD_ROOT } from '../../lib/lite-board.mjs';

const f_NOW = '2026-11-03T00:00:00.000Z';

async function f_openRefine(t, options = {}) {
  const f = await i_openBoard(t, options);
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('[data-bmode="refine"]').click();
  await expect(f.page.locator('#batchDrawer'), "检查当前操作结果：f.page.locator('#batchDrawer')").toBeVisible();
  return f;
}

/** 场景：在途子代理卡片与统计联动——页面开出分析 loop 后按生产账本形态播种一条在途 run
 *（REQ-20261201-012：无批次账本，运行态由运行账本推导），面板显示「在途子代理 1/3」、
 * 在途卡片带条目跳转（data-goto-item）与已用时，统计行「处理中 1」= 在途数；点击
 * 条目编号跳转详情抽屉。
 * 输入：【数据】两个已接受条目；【界面】开出分析 loop、播种在途 run 后重进 refine 模式，点
 * 在途卡片条目编号。
 * 预期：面板显示「在途子代理 1/3」；在途卡片渲染条目跳转、子代理会话与已用时；统计行
 * 「处理中」等于在途数；点击条目编号切回需求视图并打开该条目详情抽屉。
 * 单号：REQ-20260922-004（来源 req-20260922-004.test.mjs）。 */
test('SC-TASK-REFINE-01 在途卡片与统计联动', async function test_SC_TASK_REFINE_01_在途卡片与统计联动(t) {
  // 输入：两个已接受条目，页面开出分析 loop
  const items = [i_item(1, { status: 'accepted' }), i_item(2, { status: 'accepted' })];
  const f = await f_openRefine(t, i_boardData({ items }));
  await expect(f.page.locator('#refineCreate'), "SC-TASK-REFINE-01 在途卡片与统计联动：f.page.locator('#refineCreate')").toBeEnabled();
  const created = f.page.waitForResponse((r) => r.url().includes('/api/refine/create') && r.request().method() === 'POST');
  await f.page.locator('#refineCreate').click();
  assert.equal((await created).status(), 200, '装配：开出分析 loop 应成功');
  // 输入：播种一条在途 loop run（对齐 refine-store 生产账本形态：相位 reserved 非终态、无批次编号）
  const runId = 'run-20261103-000000-0abc';
  f.environment.fs.writeTextFile(`${i_BOARD_ROOT}/runtime/refine/runs/${runId}/run.json`, JSON.stringify({
    version: 1, runId, itemId: items[0].id, itemTitle: items[0].title,
    owner: 'worker-1', mode: 'subagent', phase: 'reserved',
    createdAt: f_NOW, startedAt: f_NOW, finishedAt: null, threadId: null, reason: null, summary: null, attempts: [],
  }));
  // 输入：重进 refine 模式触发面板重读运行账本
  await f.page.locator('[data-bmode="refine"]').click();
  // 预期 1：在途子代理标题计数 1/3
  await expect(f.page.locator('.refine-active-head'), "在途子代理标题计数 1/3：f.page.locator('.refine-active-head')").toContainText('在途子代理');
  await expect(f.page.locator('.refine-active-head'), "在途子代理标题计数 1/3：f.page.locator('.refine-active-head')").toContainText('1/3');
  // 预期 2：在途卡片渲染——条目单号可点跳转、子代理会话与已用时在位
  const card = f.page.locator('.refine-run-card', { has: f.page.locator(`[data-goto-item="${items[0].id}"]`) });
  await expect(card, "在途卡片渲染——条目单号可点跳转、子代理会话与已用时在位：card").toBeVisible();
  await expect(card, "在途卡片渲染——条目单号可点跳转、子代理会话与已用时在位：card").toContainText('子代理会话 worker-1');
  await expect(card, "在途卡片渲染——条目单号可点跳转、子代理会话与已用时在位：card").toContainText('已用时');
  // 预期 3：统计行「处理中 1」= 在途数
  await expect(f.page.locator('#batchDrawer'), "统计行「处理中 1」= 在途数：f.page.locator('#batchDrawer')").toContainText('处理中');
  const stats = await f.page.locator('#batchDrawer .task-stats').innerText();
  assert.match(stats, /处理中\s*1/, `统计行处理中应等于在途数 1：${stats.replace(/\n/g, ' ')}`);
  // 输入：点击在途卡片条目编号（跳转 span 本体）
  await card.locator(`[data-goto-item="${items[0].id}"]`).click();
  // 预期 4：切回需求视图并打开该条目详情抽屉
  await expect(f.page.locator('#drawer .cid').first(), "切回需求视图并打开该条目详情抽屉：f.page.locator('#drawer .cid').first()").toHaveText(items[0].id, { timeout: 10_000 });
});
