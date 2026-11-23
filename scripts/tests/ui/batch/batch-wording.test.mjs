// 批量任务文案与词条（任务模块 AI 开发 / AI 分析面板）页面黑盒：真实页面与生产前后端，环境
// 边界使用 litenvi-node（lite 链）。覆盖面：面板新文案与旧词零出现、存量冻结提示词读取侧归一
// 且账本不回写、开发人员输入移除且启动区保留、EN 界面词条同步（2026-11-02 承接顶层退役的
// copy-rename-20260913-005 / dev-setting-removed-20260910-027 / prompt-legacy-words-20260910-001
// 的页面等价面；源码负断言 / CLI / 文档契约不在本面，随顶层文件退役剥离）。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openDevelop, i_openPane, i_seedBatch, i_readBatchLedger, i_boardData, i_item } from '../../lib/batch-util.mjs';

/** 场景：任务面板新文案与旧词零出现——AI 开发 / AI 分析两面板说明均为新词口径，页面不出现
 * 「批量开发 / 批量完善」旧词。 单号 REQ-20260913-005（来源 copy-rename-20260913-005.test.mjs#W1a、W1b）。 */
test('SC-BATCH-WORD-01 面板新文案与旧词零出现', async function test_SC_BATCH_WORD_01_面板新文案与旧词零出现(t) {
  // 输入：一个已计划条目，打开 AI 开发面板
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })] }));
  // 预期 1：AI 开发面板可见新词说明
  await expect(f.page.locator('#batchDrawer'), "AI 开发面板可见新词说明：f.page.locator('#batchDrawer')").toContainText('AI 开发');
  // 输入：切 AI 分析面板
  await f.page.locator('#batchDrawer [data-bmode="refine"]').click();
  // 预期 2：AI 分析说明可见，两面板均无旧词
  await expect(f.page.locator('#batchDrawer'), "AI 分析说明可见，两面板均无旧词：f.page.locator('#batchDrawer')").toContainText('AI 分析');
  assert.equal(await f.page.locator('#batchDrawer').getByText(/批量开发|批量完善/).count(), 0,
    '面板不应再出现旧词「批量开发 / 批量完善」');
});

/** 场景：存量冻结提示词读取侧归一且账本不回写——旧口径批次的提示词页签按新词展示，账本文件
 * 逐字节保留。 单号 REQ-20260913-005（来源 copy-rename-20260913-005.test.mjs#C2b）。 单号 REQ-20260910-001（来源 prompt-legacy-words-20260910-001.test.mjs#C2）。 */
test('SC-BATCH-WORD-02 存量提示词归一与账本不回写', async function test_SC_BATCH_WORD_02_存量提示词归一与账本不回写(t) {
  // 输入：种子旧口径提示词的待启动批次，打开 AI 开发面板
  const legacyPrompt = '你是批次调度员，负责批量开发任务；按批冻结的存量提示词正文示例。';
  const f = await i_openDevelop(t, { seed(fs) { i_seedBatch(fs, { status: 'prepared', prompt: legacyPrompt }); } });
  const before = i_readBatchLedger(f);
  // 输入：打开提示词页签
  const pane = await i_openPane(f, 'prompt');
  // 预期 1：存量冻结的旧称呼在展示侧归一为新词（批次调度员 → AI 开发调度员），不再透出旧称呼
  const text = await pane.innerText();
  assert.ok(!/批次调度员/.test(text), `提示词页签不应透出旧称呼「批次调度员」（实得：${text.slice(0, 120)}…）`);
  assert.ok(/AI 开发调度员/.test(text), '存量称呼应归一为「AI 开发调度员」新词');
  // 预期 2：账本文件原样保留（归一只在读取侧，不回写）
  assert.deepEqual(i_readBatchLedger(f), before, '存量批次账本不得被归一改写');
});

/** 场景：开发人员输入移除且启动区保留——AI 开发 / AI 分析启动区均无开发人员输入框与字片段，
 * 启动按钮保留。 单号 REQ-20260910-027（来源 dev-setting-removed-20260910-027.test.mjs#D4、D5、D8）。 */
test('SC-BATCH-WORD-03 开发人员输入移除且启动区保留', async function test_SC_BATCH_WORD_03_开发人员输入移除且启动区保留(t) {
  // 输入：一个已计划条目，打开 AI 开发启动区
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })] }));
  // 预期 1：启动区无开发人员输入框，启动按钮保留
  assert.equal(await f.page.locator('#batchDrawer input[placeholder*="开发人员"]').count(), 0,
    '不应再有开发人员输入框');
  await expect(f.page.locator('#devStart'), "启动区无开发人员输入框，启动按钮保留：f.page.locator('#devStart')").toBeVisible();
  // 预期 2：AI 开发面板无「开发人员」字片段
  assert.equal(await f.page.locator('#batchDrawer').getByText('开发人员').count(), 0,
    '面板不应出现「开发人员」');
  // 输入：切 AI 分析启动区
  await f.page.locator('#batchDrawer [data-bmode="refine"]').click();
  // 预期 3：AI 分析启动区同样无开发人员输入与字片段
  assert.equal(await f.page.locator('#batchDrawer input[placeholder*="开发人员"]').count(), 0,
    'AI 分析不应有开发人员输入');
  assert.equal(await f.page.locator('#batchDrawer').getByText('开发人员').count(), 0,
    'AI 分析面板不应出现「开发人员」');
});

/** 场景：EN 界面词条同步——语言切英文后模式页签为英文新词（AI analysis / AI development）。
 * 单号 REQ-20260913-005（来源 copy-rename-20260913-005.test.mjs#W3）。 单号 REQ-20260911-005（来源 i18n 词典口径）。 */
test('SC-BATCH-WORD-04 EN界面词条同步', async function test_SC_BATCH_WORD_04_EN界面词条同步(t) {
  // 输入：打开任务面板后切换英文
  const f = await i_openDevelop(t);
  await f.page.locator('#btnLang').click();
  // 预期 1：模式页签译为英文新词
  await expect(f.page.locator('#batchDrawer [data-bmode="develop"]'), "模式页签译为英文新词：f.page.locator('#batchDrawer [data-bmode=\"develop\"]')").toHaveText('AI development');
  await expect(f.page.locator('#batchDrawer [data-bmode="refine"]'), "模式页签译为英文新词：f.page.locator('#batchDrawer [data-bmode=\"refine\"]')").toHaveText('AI analysis');
});
