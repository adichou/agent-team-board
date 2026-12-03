// REQ-20261201-012 去掉批次概念——任务面板浏览器功能用例：面板改为 loop 视图，不再出现批次入口。
// 用例经真实页面入口（任务页签 → 批量任务分区）渲染断言，不读产品源码、不替换业务函数。
// 用例注释格式：用例上方「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_boardData, i_item } from '../../lib/lite-board.mjs';

// 私有：打开任务页签的 AI 开发分区并等面板就绪（启动区或状态行其一出现）。
async function f_openDevelopPanel(t, options = {}) {
  const f = await i_openBoard(t, options);
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('[data-bmode="develop"]').click();
  await expect(f.page.locator('#batchDrawer'), "检查当前操作结果：f.page.locator('#batchDrawer')").toBeVisible();
  // 就绪信号：启动区或状态行其一出现（轮询落定后再读文本，避免在空面板上做否定断言）
  await f.page.waitForSelector('#batchDrawer .dev-start, #batchDrawer .dev-loop, #batchDrawer .chip.batch-st', { timeout: 10_000 });
  return f;
}

/**
 * 场景：面板以 loop 为中心——没有「创建批次」「重新执行」，标题是「AI 开发 loop」，有开始与复制调度提示词。
 * 输入：【页面】一条已计划条目；打开任务页签的 AI 开发分区。
 * 预期 1：面板文本含「AI 开发 loop」；预期 2：不含「创建批次」「重新执行」；预期 3：有「开始」与「复制调度提示词」按钮。
 * 单号：REQ-20261201-012（SPEC-06-2）。
 */
test('SC-10 任务面板以 loop 为中心且不再出现批次入口', async function test_SC_10_任务面板以_loop_为中心且不再出现批次入口(t) {
  // 输入：一条可领条目
  const f = await f_openDevelopPanel(t, i_boardData({ items: [i_item(1, { status: 'planned' })] }));
  const drawer = f.page.locator('#batchDrawer');
  const text = await drawer.innerText();
  // 预期 1：标题以 loop 命名
  assert.match(text, /AI 开发 loop/, `面板应有「AI 开发 loop」标题：${text.slice(0, 200)}`);
  // 预期 2：没有批次入口
  assert.doesNotMatch(text, /创建批次/, '面板不应再有「创建批次」');
  assert.equal(await drawer.getByRole('button', { name: /重新执行/ }).count(), 0, '面板不应再有「重新执行」按钮');
  // 预期 3：有开始与复制调度提示词
  await expect(drawer.getByRole('button', { name: /^开始/ }), "SC-10 面板应有「开始」按钮").toBeVisible();
  await expect(drawer.getByRole('button', { name: /复制调度提示词/ }), "SC-10 面板应有「复制调度提示词」按钮").toBeVisible();
});
