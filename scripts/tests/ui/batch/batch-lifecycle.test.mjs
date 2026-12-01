// AI 开发任务模块（批量实施）页面黑盒：批次生命周期操作（创建/暂停/终止/控制门控）。
// 断言口径：用户可见的业务规格——控件状态、提示文案、面板内容与真实落账；
// 页面与模拟 Agent 联动场景见 batch-agent.test.mjs。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openDevelop, i_seedBatch, i_readBatchLedger, i_BOARD_ROOT, i_boardData, i_item } from '../../lib/batch-util.mjs';

/**
 * 场景：已有待启动批次时不渲染启动区。
 * 输入：【文件】种子 prepared 批次账本；【界面】任务模块「AI 开发」面板。
 * 预期：启动按钮不存在；状态 chip 显示待启动。
 * 单号：REQ-20261031-004；来源batch-cli.test.mjs#Z06、batch-serve.test.mjs 创建幂等（CLI 孪生 SC-BATCH-14/16）。
 */
test('SC-BATCH-01 有待启动任务时不渲染启动区', async function test_SC_BATCH_01_有待启动任务时不渲染启动区(t) {
  // 输入：装载 prepared 批次账本并打开任务面板
  const f = await i_openDevelop(t, { seed(fs) { i_seedBatch(fs, { status: 'prepared' }); } });
  // 预期 1：有批次时不渲染启动区
  await expect(f.page.locator('#devStart'), "有批次时不渲染启动区：f.page.locator('#devStart')").toHaveCount(0);
  // 预期 2：状态 chip 为待启动
  await expect(f.page.locator('#batchDrawer .chip.batch-st'), "状态 chip 为待启动：f.page.locator('#batchDrawer .chip.batch-st')").toContainText('待启动');
});

/**
 * 场景：无已计划候选时启动按钮禁用并给出人工指引。
 * 输入：【文件】空看板（无 planned 条目）；【界面】任务模块「AI 开发」启动区。
 * 预期：启动按钮禁用；悬浮文案指向先接受条目并移入计划。
 * 单号：REQ-20261031-004；来源batch-core.test.mjs#Z02b、batch-serve.test.mjs 参数校验（CLI 孪生 SC-BATCH-15）。
 */
test('SC-BATCH-02 无候选时启动禁用并指引', async function test_SC_BATCH_02_无候选时启动禁用并指引(t) {
  // 输入：空看板打开任务面板
  const f = await i_openDevelop(t);
  const start = f.page.locator('#devStart');
  // 预期 1：启动按钮禁用
  await expect(start, "启动按钮禁用：start").toBeDisabled();
  // 预期 2：悬浮文案指引先移入计划
  await expect(start, "悬浮文案指引先移入计划：start").toHaveAttribute('title', /暂无已计划候选/);
});

/**
 * 场景：存量策略文件给已计划条目配了未完成的前置条目，启动后条目照常进入批次，不再被当作依赖受阻就地收尾。
 * 输入：【文件】planned 条目 + 旧策略文件；【界面】点击启动。
 * 预期：批次状态为待启动（不是已结束）；恰建一轮；批次候选包含该条目。
 * 单号：REQ-20261031-004；来源 batch-core.test.mjs#Z02c；REQ-20261124-004（SPEC-04-1，原「全受阻建轮就地收尾」口径随依赖下线）。
 */
test('SC-BATCH-03 存量依赖条目照常进入批次', async function test_SC_BATCH_03_全受阻建轮就地收尾(t) {
  // 输入：planned 条目 + 旧策略文件，点击启动
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/policies.json`, JSON.stringify({ items: { 'REQ-20261001-001': { dependsOn: ['REQ-20260901-001'] } } }));
  } }));
  await f.page.locator('#devStart').click();
  // 预期 1：批次进入待启动，不再因全部受依赖阻塞而就地结束
  await expect(f.page.locator('#batchDrawer .chip.batch-st'), "存量依赖条目照常进入批次：f.page.locator('#batchDrawer .chip.batch-st')").toContainText('待启动');
  // 预期 2：恰建一轮
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/settings.json`)).counters.batch, 1, '恰建一轮');
  // 预期 3：批次候选包含该条目（独立读取批次账本）
  const ledgerDir = `${i_BOARD_ROOT}/runtime/dispatch/batches`;
  const ledgers = f.environment.fs.listDir(ledgerDir).map(name => JSON.parse(f.environment.fs.readTextFile(`${ledgerDir}/${name}/batch.json`)));
  assert.deepEqual(ledgers.map(batch => batch.candidates), [['REQ-20261001-001']], '已计划条目应进入批次候选');
  assert.equal(ledgers[0].status, 'prepared', '批次账本应为待启动');
});

/**
 * 场景：执行中重复启动不排队且页面无排队文案。
 * 输入：【文件】种子 running 批次 + planned 条目保持实时队列非空；【界面】任务模块「AI 开发」面板。
 * 预期：无启动按钮；状态 chip 显示执行中；面板不出现「排队」字样。
 * 单号：REQ-20261031-004；来源batch-queue.test.mjs#Q1/Q5、batch-delete.test.mjs#C1（CLI 孪生 SC-BATCH-14）。
 */
test('SC-BATCH-04 执行中不排队且无排队文案', async function test_SC_BATCH_04_执行中不排队且无排队文案(t) {
  // 输入：装载 running 批次与 planned 条目
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) { i_seedBatch(fs, { status: 'running' }); } }));
  // 预期 1：执行中不渲染启动区
  await expect(f.page.locator('#devStart'), "执行中不渲染启动区：f.page.locator('#devStart')").toHaveCount(0);
  // 预期 2：状态 chip 为执行中
  await expect(f.page.locator('#batchDrawer .chip.batch-st'), "状态 chip 为执行中：f.page.locator('#batchDrawer .chip.batch-st')").toContainText('执行中');
  // 预期 3：面板无排队字样
  await expect(f.page.locator('#batchDrawer'), "面板无排队字样：f.page.locator('#batchDrawer')").not.toContainText('排队');
});

/**
 * 场景：暂停后续领取与恢复。
 * 输入：【文件】种子 running 批次 + planned 条目；【界面】点「暂停后续领取」再点「恢复后续领取」。
 * 预期：暂停后显示通知、按钮变恢复、账本 pauseRequested=true 且仅一次暂停请求；恢复后全部复位。
 * 单号：REQ-20261031-004；来源batch-serve.test.mjs 暂停、batch-core.test.mjs#Z14（CLI 孪生 SC-BATCH-17）。
 */
test('SC-BATCH-05 暂停后续领取与恢复', async function test_SC_BATCH_05_暂停后续领取与恢复(t) {
  // 输入：running 批次面板，点击暂停
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) { i_seedBatch(fs); } }));
  await f.page.locator('#batchPause').click();
  // 预期 1：暂停通知可见、按钮变恢复
  await expect(f.page.locator('#batchDrawer'), "暂停通知可见、按钮变恢复：f.page.locator('#batchDrawer')").toContainText('已请求暂停后续领取');
  await expect(f.page.locator('#batchPause'), "暂停通知可见、按钮变恢复：f.page.locator('#batchPause')").toContainText('恢复后续领取');
  // 预期 2：真实落账且只发一次暂停请求
  assert.equal(i_readBatchLedger(f).pauseRequested, true, '真实落账且只发一次暂停请求');
  assert.equal(f.requests('POST', '/api/batch/pause').length, 1, '暂停后续领取与恢复');
  // 输入：点击恢复
  await f.page.locator('#batchPause').click();
  // 预期 3：恢复后控件与账本复位
  await expect(f.page.locator('#batchPause'), "恢复后控件与账本复位：f.page.locator('#batchPause')").toContainText('暂停后续领取');
  assert.equal(i_readBatchLedger(f).pauseRequested, false, '暂停后续领取与恢复');
});

/**
 * 场景：终止任务透出终止口径；自然结束批次不误标终止。
 * 输入：【文件】running 批次 + planned 条目；【界面】点「终止任务」并确认弹层。另开自然结束批次对照。
 * 预期：终止后显示人工终止通知、状态 chip 已终止、账本 abortRequested=true；自然结束批次非已终止。
 * 单号：REQ-20261031-004；来源batch-abort-view.test.mjs 双用例（CLI 孪生 SC-BATCH-19）。
 */
test('SC-BATCH-06 终止任务与自然结束对照', async function test_SC_BATCH_06_终止任务与自然结束对照(t) {
  // 输入：running 批次面板，点击终止并确认弹层
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) { i_seedBatch(fs); } }));
  await f.page.locator('#batchAbort').click();
  await f.page.locator('.confirm-box .modal-foot button', { hasText: '终止任务' }).click();
  // 预期 1：人工终止通知与状态 chip
  await expect(f.page.locator('#batchDrawer'), "人工终止通知与状态 chip：f.page.locator('#batchDrawer')").toContainText('任务已人工终止');
  await expect(f.page.locator('#batchDrawer .chip.batch-st'), "人工终止通知与状态 chip：f.page.locator('#batchDrawer .chip.batch-st')").toContainText('已终止');
  // 预期 2：账本落 abortRequested
  assert.equal(i_readBatchLedger(f).abortRequested, true, '账本落 abortRequested');
  // 输入：装载自然结束（finished 无终止标记）批次对照
  const done = await i_openDevelop(t, { seed(fs) { i_seedBatch(fs, { status: 'finished' }); } });
  // 预期 3：自然结束不误标已终止
  await expect(done.page.locator('#batchDrawer .chip.batch-st'), "自然结束不误标已终止：done.page.locator('#batchDrawer .chip.batch-st')").not.toContainText('已终止');
});

/**
 * 场景：已终止批次的控制门控。
 * 输入：【文件】种子已终止（finished + abortRequested）批次；【界面】任务模块概况分区。
 * 预期：暂停与终止按钮退场；「启动新一轮」按钮可见。
 * 单号：REQ-20261031-004；来源batch-serve.test.mjs#BUG-20260908-023（CLI 孪生 SC-BATCH-18）。
 */
test('SC-BATCH-07 已终止批次控制退场', async function test_SC_BATCH_07_已终止批次控制退场(t) {
  // 输入：装载已终止批次
  const f = await i_openDevelop(t, { seed(fs) { i_seedBatch(fs, { status: 'finished', abortRequested: true }); } });
  // 预期 1：暂停与终止控件退场
  await expect(f.page.locator('#batchPause'), "暂停与终止控件退场：f.page.locator('#batchPause')").toHaveCount(0);
  await expect(f.page.locator('#batchAbort'), "暂停与终止控件退场：f.page.locator('#batchAbort')").toHaveCount(0);
  // 预期 2：重开入口可见
  await expect(f.page.locator('#batchNext'), "重开入口可见：f.page.locator('#batchNext')").toBeVisible();
});
