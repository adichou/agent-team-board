// 批量 Commit 回退与提交徽标（任务模块 / 全局面板）页面黑盒：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：任务模块无批量 Commit 面板与入口（2026-11-02 承接顶层
// 退役的 commit-rollback-20260911-010 R7~R10 页面等价面）、全局面板无 commit 行且存量账本只读、
// 已完成条目提交徽标换源直显（「未提交」徽标保留；关联提交短号自 BUG-20261129-010 起不在列表
// 卡片展示，详情抽屉仍可查看）。CLI / 服务端 404 / 数据层 / state-guard 等非页面契约不在本面
// （随顶层文件退役剥离）。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openDevelop, i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item } from '../../lib/batch-util.mjs';
import { i_openBoard, i_advancePollUntil } from '../../lib/lite-board.mjs';
import { i_lane, i_row } from '../../lib/req-selectors.mjs';

/** 场景：任务模块无批量 Commit 面板与入口——模式页签不含 commit 模式，页面无「开始
 * Commit / 批量 Commit」残留文案，无 commit 批次数据请求。
 * 输入：【数据】一个已完成条目；【界面】打开任务模块看模式页签与文案。
 * 预期：模式页签恰为 AI 分析 / AI 开发 / AI 总结 / AI 翻译 / 定时任务（无 commit 与 AI 测试页签）；
 * 无「开始 Commit / 批量 Commit」残留文案；无 commit 批次数据请求。
 * 单号：REQ-20260911-010（来源 commit-rollback-20260911-010.test.mjs#R7、R8）。 */
test('SC-BATCH-COMMIT-01 任务模块无批量Commit面板与入口', async function test_SC_BATCH_COMMIT_01_任务模块无批量Commit面板与入口(t) {
  // 输入：一个已完成条目（旧「已完成档快捷入口」场景）打开任务模块
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'done' })] }));
  // 预期 1：模式页签恰为 AI 分析 / AI 开发 / AI 总结 / AI 翻译 + 定时任务（REQ-20261030-001），
  // 无 commit 页签、也无「AI 测试」页签（REQ-20261210-011 AI 测试功能下线；无序集合比对：
  // 本用例守护的是「无 commit / 无 AI 测试残留」，页签顺序不在断言意图内）
  const modes = await f.page.locator('#batchDrawer .batch-modes .tab').allTextContents();
  assert.deepEqual([...modes].sort(), ['AI 分析', 'AI 开发', 'AI 总结', 'AI 翻译', '定时任务'].sort(),
    `模式页签不应包含批量 Commit 或已下线的 AI 测试（实得 ${JSON.stringify(modes)}）`);
  assert.equal(await f.page.locator('#batchDrawer [data-bmode="test"]').count(), 0, '不应再有「AI 测试」页签按钮（REQ-20261210-011）');
  // 预期 2：页面无「开始 Commit / 批量 Commit」残留文案
  assert.equal(await f.page.getByText('开始 Commit').count(), 0, '不应再有「开始 Commit」入口');
  assert.equal(await f.page.getByText('批量 Commit').count(), 0, '不应再有「批量 Commit」面板文案');
  // 预期 3：无 commit 批次数据请求（数据链路回退）
  assert.equal(f.requests('GET', '/api/commit/current').length, 0, '不应再请求 commit 批次接口');
});

/** 场景：全局面板不纳入批量 Commit——存量 CMT 账本（未结束 + 损坏 JSON）不产生任务行、不降级
 * 面板，AI 开发批次照常聚合；聚合只读，存量账本逐字节保留。
 * 输入：【数据】存量 CMT 账本（未结束 + 损坏 JSON 两种形态）；【界面】打开全局面板与 AI 开发
 * 批次面板。
 * 预期：全局面板不产生 commit 任务行、不降级；AI 开发批次照常聚合；聚合只读、存量账本逐字节
 * 保留。
 * 单号：BUG-20260911-006（来源 global-commit-20260911-006.test.mjs#C1、C2、C3）。 */
test('SC-BATCH-COMMIT-02 全局面板无commit行且账本只读', async function test_SC_BATCH_COMMIT_02_全局面板无commit行且账本只读(t) {
  // 输入：仅存量 CMT 账本（一个 running + 一个损坏 JSON），打开全局面板
  const f = await i_openDevelop(t, i_boardData({ seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/commits/batches/CMT-20990909-001`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/commits/batches/CMT-20990909-001/batch.json`, JSON.stringify({ version: 1, batchId: 'CMT-20990909-001', kind: 'commit', status: 'running', projectRoot: i_PROJECT_ROOT, createdAt: '2026-09-10T00:00:00.000Z', lastActivityAt: '2026-09-10T00:00:00.000Z', candidates: [] }));
    fs.mkdirSync(`${i_BOARD_ROOT}/commits/batches/CMT-20990909-002`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/commits/batches/CMT-20990909-002/batch.json`, '{oops');
  } }));
  const legacyBefore = f.environment.fs.readTextFile(`${i_BOARD_ROOT}/commits/batches/CMT-20990909-001/batch.json`);
  await f.page.locator('#btnGlobal').click();
  // 预期 1：存量 CMT 批次不产生任务行，面板呈现收尾空态（存量/损坏账本不降级面板）
  await expect(f.page.locator('.global-task'), "存量 CMT 批次不产生任务行，面板呈现收尾空态（存量/损坏账本不降级面板）：f.page.locator('.global-task')").toHaveCount(0);
  await expect(f.page.locator('.global-empty'), "存量 CMT 批次不产生任务行，面板呈现收尾空态（存量/损坏账本不降级面板）：f.page.locator('.global-empty')").toContainText('均已收尾');
  // 预期 2：筛选档无 commit 类型
  const filters = await f.page.locator('.global-filters [data-gfilter]').allTextContents();
  assert.ok(filters.every(label => !/commit/i.test(label)), `筛选档不应有 commit（实得 ${JSON.stringify(filters)}）`);
  // 输入：关闭面板
  await f.page.keyboard.press('Escape');
  // 预期 3：存量 CMT 账本逐字节不变（聚合只读、不吸收不清理），损坏账本同样保留
  assert.equal(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/commits/batches/CMT-20990909-001/batch.json`), legacyBefore,
    '存量 CMT 批次账本必须保持原样');
  assert.equal(f.environment.fs.exists(`${i_BOARD_ROOT}/commits/batches/CMT-20990909-002/batch.json`), true,
    '损坏的存量账本同样保留');
});

/** 场景：已完成条目「未提交」徽标——提交状态取数走换源后的 /api/commit/item-status（空索引
 * 口径），行内直显「未提交」，不再请求已回退的批量 Commit 端点。REQ-20261211-003（SC-2）起
 * 经页面假时钟统一入口打开，取提交状态请求的发出时刻由测试显式推进页面时间触发（断言内容不变）。
 * 输入：【数据】一个已完成条目（无账本、无关联提交）；【界面】打开需求页切已完成档，推进一个
 * 轮询周期。
 * 预期：行内直显「未提交」徽标；提交状态经 /api/commit/item-status 换源取数；不请求已回退的
 * 批量 Commit 端点。
 * 单号：REQ-20260911-009（来源 commit-rollback-20260911-010.test.mjs#R5、R10）；
 * BUG-20260910-014（来源 commit-serve-20260910-014.test.mjs#S2）。 */
test('SC-BATCH-COMMIT-03 已完成条目未提交徽标', async function test_SC_BATCH_COMMIT_03_已完成条目未提交徽标(t) {
  // 输入：一个已完成条目（无账本、无关联提交），打开需求页并切已完成档（REQ-20261211-003 SC-2：
  // pageClock 统一入口，页面 2 秒轮询由预装暂停时钟驱动）
  const a = i_item(1, { status: 'done' });
  const f = await i_openBoard(t, i_boardData({ items: [a], pageClock: true }));
  await i_lane(f, 'done');
  // 预期 1：行内直显「未提交」徽标（空索引＝全部未提交口径）
  const badge = i_row(f, a.id).locator('.commit-badge');
  await expect(badge, "行内直显「未提交」徽标（空索引＝全部未提交口径）：badge").toHaveText('未提交');
  // 预期 2：提交状态经 /api/commit/item-status 换源取数——推进前先记请求计数基线（页面时钟尚未
  // 推进新轮询周期，计数不因推进新增），再显式推进一个轮询周期（2000 毫秒）断言请求已发出
  //（REQ-20261211-003 SC-2：不再真实等待 2 秒轮询；BUG-20261210-003：在途保护可能跳拍不补发，
  // 沿「推进到观察到为止」口径推进）
  const base = f.requests('GET', '/api/commit/item-status').length;
  await i_advancePollUntil(f, () => f.requests('GET', '/api/commit/item-status').length > base, { message: '推进一个轮询周期后页面应发出取提交状态请求' });
  await expect.poll(() => f.requests('GET', '/api/commit/item-status').length, { message: '应经 item-status 取提交状态' }).toBeGreaterThan(base);
  // 预期 3：不再请求已回退的批量 Commit 端点
  assert.equal(f.requests('GET', /\/api\/commit\/(current|records)/).length, 0, '不应请求已回退端点');
});

/** 场景：已完成条目名下有关联提交时，列表卡片不再直显短号——git 历史中携带条目单号的提交仍进入换源后的提交索引（/api/commit/item-status），但卡片上既没有短号、也没有「未提交」徽标（BUG-20261129-010：卡片只去掉提交号本身；修订前本例断言卡片直显 1 枚短号）。
 * 输入：【数据】一个已完成条目 + 一条携带单号的真实关联提交；【界面】重载页面切已完成档看卡片，并读换源后的提交索引。
 * 预期：列表卡片不直显提交短号也无「未提交」徽标；该提交仍进入 /api/commit/item-status 索引。
 * 单号：REQ-20260911-009（来源 commit-rollback-20260911-010.test.mjs#R5、R10）；BUG-20260912-003（来源 commit-rollback-20260911-010.test.mjs#R10）；BUG-20261129-010。 */
test('SC-BATCH-COMMIT-04 已完成条目关联提交不在卡片直显短号', async function test_SC_BATCH_COMMIT_04_已完成条目关联提交不在卡片直显短号(t) {
  // 输入：一个已完成条目 + 工作区文件；制造一条携带单号的关联提交后重载页面取数
  const a = i_item(1, { status: 'done' });
  const f = await i_openBoard(t, i_boardData({ items: [a], seed(fs) {
    fs.writeFileSync(`${i_PROJECT_ROOT}/src/feature.js`, 'export const x = 1;\n');
  } }));
  f.environment.fs.writeTextFile(`${i_PROJECT_ROOT}/src/feature.js`, 'export const x = 2;\n');
  assert.equal(f.environment.git.i_run(['add', '.']).status, 0, '关联改动应实际暂存');
  assert.equal(f.environment.git.i_run(['commit', '-m', 'feat: 页面用例关联提交 REQ-20261001-001']).status, 0, '应创建可供页面关联的实际提交');
  const hash = f.environment.git.i_log()[0].hash;
  await f.page.reload();
  await i_lane(f, 'done');
  const card = i_row(f, a.id);
  // 等列表按取回的提交状态重绘完成（名下有提交后「未提交」徽标消失），再判定
  await expect(card.locator('.commit-badge'), "列表按取回的提交状态重绘：card.locator('.commit-badge')").toHaveCount(0);
  // 预期 1（BUG-20261129-010）：关联提交不再在列表卡片直显短号
  const shown = await card.locator('.commit-hash, [data-copy-hash]').count();
  assert.equal(shown, 0, `列表卡片不应直显关联提交短号（实得 ${shown} 个）`);
  // 预期 2：这条提交仍进入换源后的提交索引（数据都在，只是卡片不展示）
  await expect.poll(() => f.requests('GET', '/api/commit/item-status').length, { message: '应经 item-status 取提交状态' }).toBeGreaterThan(0);
  const indexed = await f.environment.http.request('GET', '/api/commit/item-status');
  assert.equal(indexed.status, 200, '读取提交索引应成功');
  assert.deepEqual(indexed.json.statuses[a.id].commits, [hash], '提交索引应包含这条携带单号的真实提交');
});
