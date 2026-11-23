// 分析任务在途子代理卡片浏览器功能用例：批次账本播种在途 run 后，任务页 refine 模式面板
// 渲染「在途子代理 N/3」、在途卡片（条目可点跳详情、已用时）与统计「处理中 = 在途数」
//（REQ-20260922-004 P8 页画面；领取经 CLI 无 HTTP 路由，在途以生产账本形态播种）。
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

/** 场景：在途子代理卡片与统计联动——批次创建后账本播种一条在途 run，面板显示「在途子代理
 * 1/3」、在途卡片带条目跳转（data-goto-item）与已用时，统计行「处理中 1」= 在途数；点击
 * 条目编号跳转详情抽屉。 单号 REQ-20260922-004（来源 req-20260922-004.test.mjs）。 */
test('SC-TASK-REFINE-01 在途卡片与统计联动', async function test_SC_TASK_REFINE_01_在途卡片与统计联动(t) {
  // 输入：两个已接受条目，页面创建分析批次
  const items = [i_item(1, { status: 'accepted' }), i_item(2, { status: 'accepted' })];
  const f = await f_openRefine(t, i_boardData({ items }));
  await expect(f.page.locator('#refineCreate'), "SC-TASK-REFINE-01 在途卡片与统计联动：f.page.locator('#refineCreate')").toBeEnabled();
  await f.page.locator('#refineCreate').click();
  await expect(f.page.locator('[data-task-pane="prompt"][data-task-scope="refine"]'), "SC-TASK-REFINE-01 在途卡片与统计联动：f.page.locator('[data-task-pane=\"prompt\"][data-task-scope=\"refine\"]')").toBeVisible();
  // 输入：读取批次账本，播种一条在途 run（对齐 refine-store 生产账本形态：相位 reserved 非终态）
  const batches = f.environment.fs.listDir(`${i_BOARD_ROOT}/runtime/refine/batches`);
  assert.equal(batches.length, 1, '页面创建应落一个批次账本');
  const batchId = batches[0];
  const batchPath = `${i_BOARD_ROOT}/runtime/refine/batches/${batchId}/batch.json`;
  const batch = JSON.parse(f.environment.fs.readTextFile(batchPath));
  const runId = 'run-20261103-000000-0abc';
  f.environment.fs.writeTextFile(`${i_BOARD_ROOT}/runtime/refine/runs/${runId}/run.json`, JSON.stringify({
    version: 1, runId, batchId, itemId: items[0].id, itemTitle: items[0].title,
    owner: 'worker-1', mode: batch.agent || batch.mode, phase: 'reserved',
    createdAt: f_NOW, startedAt: f_NOW, finishedAt: null, threadId: null, reason: null, summary: null, attempts: [],
  }));
  batch.activeRunIds = [runId];
  batch.currentRunId = runId;
  batch.status = 'running';
  f.environment.fs.writeTextFile(batchPath, JSON.stringify(batch));
  // 输入：重进 refine 模式触发面板重读账本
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
