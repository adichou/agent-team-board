// AI 开发任务模块（批量实施）页面黑盒：任务视图展示（进度/结果/存量兼容/契约行为面）。
// 断言口径：用户可见的业务规格；页面与模拟 Agent 联动场景见 batch-agent.test.mjs。
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openDevelop, i_openPane, i_seedBatch, i_seedRun, i_boardData, i_item } from '../../lib/batch-util.mjs';

/**
 * 场景：进度与结果集中展示。
 * 输入：【文件】已结束批次 + 两条运行（一条已回执、一条环境错误失败）；【界面】概况与记录分区。
 * 预期：概况计数行显示已处理 1、异常 1；记录表两行各含条目号，状态 chip 分别为已回执与失败。
 * 单号：REQ-20261031-004；来源batch-core.test.mjs 全批完成、REQ-20260908-001（CLI 孪生 SC-BATCH-22/32）。
 */
test('SC-BATCH-08 进度计数与记录明细', async function test_SC_BATCH_08_进度计数与记录明细(t) {
  // 输入：装载已结束批次与两条运行种子
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1), i_item(2)], seed(fs) {
    i_seedBatch(fs, { status: 'finished', currentRunId: 'run-20261101-040000-00a1' });
    i_seedRun(fs, { itemId: 'REQ-20261001-001', phase: 'reported' });
    i_seedRun(fs, { runId: 'run-20261101-040000-00a2', itemId: 'REQ-20261001-002', phase: 'failed', reason: '环境错误' });
  } }));
  // 预期 1：概况计数行按运行结果统计
  await expect(f.page.locator('#batchDrawer .task-stats'), "概况计数行按运行结果统计：f.page.locator('#batchDrawer .task-stats')").toContainText('已处理 1');
  await expect(f.page.locator('#batchDrawer .task-stats'), "概况计数行按运行结果统计：f.page.locator('#batchDrawer .task-stats')").toContainText('异常 1');
  // 输入：切到记录分区
  const records = await i_openPane(f, 'records');
  // 预期 2：两行记录各含条目号，状态 chip 对应
  await expect(records.locator('.attempt-table tbody tr', { hasText: 'REQ-20261001-001' }), "两行记录各含条目号，状态 chip 对应：records.locator('.attempt-table tbody tr', { hasText: 'REQ-20261001-001' })").toHaveCount(1);
  await expect(records.locator('.attempt-table tbody tr', { hasText: 'REQ-20261001-002' }), "两行记录各含条目号，状态 chip 对应：records.locator('.attempt-table tbody tr', { hasText: 'REQ-20261001-002' })").toHaveCount(1);
  await expect(records.locator('.attempt-table .chip.rs-reported'), "两行记录各含条目号，状态 chip 对应：records.locator('.attempt-table .chip.rs-reported')").toHaveCount(1);
  await expect(records.locator('.attempt-table .chip.rs-failed'), "两行记录各含条目号，状态 chip 对应：records.locator('.attempt-table .chip.rs-failed')").toHaveCount(1);
});

/**
 * 场景：存量账本缺终止字段时按未终止渲染。
 * 输入：【文件】running 批次账本不含 abortRequested/pauseRequested 字段（旧版本存量）。
 * 预期：状态 chip 非已终止；暂停按钮显示「暂停后续领取」而非「恢复后续领取」。
 * 单号：REQ-20261031-004；来源batch-abort-view.test.mjs 存量缺字段面。
 */
test('SC-BATCH-09 存量账本缺终止字段按未终止渲染', async function test_SC_BATCH_09_存量账本缺终止字段按未终止渲染(t) {
  // 输入：装载缺终止字段的存量账本
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedBatch(fs, { status: 'running', omitFields: ['abortRequested', 'pauseRequested'] });
  } }));
  // 预期 1：不误标已终止
  await expect(f.page.locator('#batchDrawer .chip.batch-st'), "不误标已终止：f.page.locator('#batchDrawer .chip.batch-st')").not.toContainText('已终止');
  // 预期 2：暂停按钮为初始口径
  await expect(f.page.locator('#batchPause'), "暂停按钮为初始口径：f.page.locator('#batchPause')").toContainText('暂停后续领取');
});

/**
 * 场景：排队能力退役——后位账本不渲染，页面全程无排队文案。
 * 输入：【文件】两个未结束批次账本（历史排队数据形态）；【界面】任务模块面板。
 * 预期：只渲染队首一轮的状态 chip；面板不含「排队」字样。
 * 单号：REQ-20261031-004；来源batch-queue.test.mjs#Q4/Q5（源码面剥离至 REQ-20261031-001 R6）。
 */
test('SC-BATCH-10 后位账本不渲染且无排队文案', async function test_SC_BATCH_10_后位账本不渲染且无排队文案(t) {
  // 输入：装载两轮未结束存量账本
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedBatch(fs, { status: 'running' });
    i_seedBatch(fs, { batchId: 'batch-20261101-040000-00c2', status: 'prepared' });
  } }));
  // 预期 1：只渲染队首一轮
  await expect(f.page.locator('#batchDrawer .chip.batch-st'), "只渲染队首一轮：f.page.locator('#batchDrawer .chip.batch-st')").toContainText('执行中');
  await expect(f.page.locator('#batchDrawer .chip.batch-st'), "只渲染队首一轮：f.page.locator('#batchDrawer .chip.batch-st')").toHaveCount(1);
  // 预期 2：面板无排队字样
  await expect(f.page.locator('#batchDrawer'), "面板无排队字样：f.page.locator('#batchDrawer')").not.toContainText('排队');
});

/**
 * 场景：头部契约行为面——任务模块无模块大标题，语义锚点保留。
 * 输入：【界面】AI 开发与 AI 分析两个子面板。
 * 预期：面板内无 h2；#runsView/#batchDrawer 的 aria 语义标签保留；页签可来回切换。
 * 单号：REQ-20261031-004；来源batch-title-removed.test.mjs#T1/T2/T4 动态面（源码面剥离至 REQ-20261031-001 R6）。
 */
test('SC-BATCH-11 无模块大标题且语义锚点保留', async function test_SC_BATCH_11_无模块大标题且语义锚点保留(t) {
  // 输入：打开 AI 开发面板
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned', title: '批量条目一' })] }));
  // 预期 1：面板内无 h2 大标题
  await expect(f.page.locator('#batchDrawer h2'), "面板内无 h2 大标题：f.page.locator('#batchDrawer h2')").toHaveCount(0);
  // 预期 2：语义锚点保留
  await expect(f.page.locator('#runsView'), "语义锚点保留：f.page.locator('#runsView')").toHaveAttribute('aria-label', '任务');
  await expect(f.page.locator('#batchDrawer'), "语义锚点保留：f.page.locator('#batchDrawer')").toHaveAttribute('aria-label', '任务面板');
  // 输入：切换到 AI 分析面板
  await f.page.locator('.batch-modes .tab[data-bmode="refine"]').click();
  // 预期 3：AI 分析面板同口径无 h2
  await expect(f.page.locator('#batchDrawer h2'), "AI 分析面板同口径无 h2：f.page.locator('#batchDrawer h2')").toHaveCount(0);
});

/**
 * 场景：开发人员字段零透出。
 * 输入：【文件】含遗留 developer 字段的批次账本；【界面】面板与空候选启动区。
 * 预期：面板不出现遗留值与「开发人员」字样；启动区无开发人员预填。
 * 单号：REQ-20261031-004；来源batch-serve.test.mjs、batch-cli.test.mjs#REQ-20260910-027（CLI 孪生 SC-BATCH-35）。
 */
test('SC-BATCH-12 开发人员字段零透出', async function test_SC_BATCH_12_开发人员字段零透出(t) {
  // 输入：装载含遗留 developer 字段的批次
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedBatch(fs, { developer: '张三' });
  } }));
  // 预期 1：面板不透出遗留值与开发人员概念
  await expect(f.page.locator('#batchDrawer'), "面板不透出遗留值与开发人员概念：f.page.locator('#batchDrawer')").not.toContainText('张三');
  await expect(f.page.locator('#batchDrawer'), "面板不透出遗留值与开发人员概念：f.page.locator('#batchDrawer')").not.toContainText('开发人员');
  // 输入：打开无批次的启动区对照
  const empty = await i_openDevelop(t);
  // 预期 2：启动区无开发人员预填
  await expect(empty.page.locator('#batchDrawer .dev-start'), "启动区无开发人员预填：empty.page.locator('#batchDrawer .dev-start')").not.toContainText('开发人员');
});
