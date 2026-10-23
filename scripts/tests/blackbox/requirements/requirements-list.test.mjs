// 需求列表、筛选、搜索与排序：真实页面操作，所有后端数据由内存环境提供。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard } from '../utils.mjs';
import { lane, row, readState, readItems } from './req-util.mjs';
import { boardData, item } from '../baord-data.mjs';

/**
 * 编号：SC-REQ-LIST-01
 * 场景：初始化后的需求列表空态。
 * 输入：已初始化且无条目的独立项目。
 * 预期：六档数量为零，显示创建引导，详情显示选择提示，无业务写入。
 * 单号：REQ-20261021-001
 * 方法：app.boot、board.fetchBoard、app.js renderBoard/renderDrawerEmpty。
 */
test('SC-REQ-LIST-01 已初始化的空列表', { timeout: 30_000 }, async t => {
  const f = await openBoard(t, boardData());
  await expect(f.page.locator('#filterBar .filter-chip')).toHaveCount(6);
  await expect(f.page.locator('#filterBar .filter-count')).toHaveText(['0', '0', '0', '0', '0', '0']);
  await expect(f.page.locator('#reqList')).toContainText('暂无需求或 Bug');
  await expect(f.page.locator('#drawer')).toContainText('选择左侧列表中的条目查看详情');
  assert.equal(f.environment.http.requests.filter(r => r.method === 'POST').length, 0);
});

/**
 * 编号：SC-REQ-LIST-02
 * 场景：未初始化项目的引导与初始化。
 * 输入：只存在项目目录，无看板数据。
 * 预期：显示初始化卡、隐藏列表；点击初始化后生成内存看板并切换空列表。
 * 单号：REQ-20261021-001
 * 方法：app.initializeBoard、project.runBoardInit、core.initData。
 */
test('SC-REQ-LIST-02 未初始化项目可通过页面初始化', { timeout: 30_000 }, async t => {
  const f = await openBoard(t, boardData({ uninitializedBoard: true }));
  await expect(f.page.locator('#initCard')).toBeVisible();
  await expect(f.page.locator('#board')).toBeHidden();
  await f.page.locator('#btnInit').click();
  await expect(f.page.locator('#board')).toBeVisible();
  assert.ok(f.environment.fs.exists('/mock/project/agent-team-board/runtime/config.json'));
});

/**
 * 编号：SC-REQ-LIST-03
 * 场景：六档筛选与计数。
 * 输入：待接受、已接受、已计划、开发中、已上报、已完成各一条，另含一条 Bug。
 * 预期：每档只显示该档条目，待测试从 in-progress 派生，数量保持正确。
 * 单号：REQ-20261021-001
 * 方法：board.laneOf/laneCounts、app.setReqFilter/visibleItems。
 */
test('SC-REQ-LIST-03 六档状态与 Bug 统一展示', { timeout: 30_000 }, async t => {
  const items = [item(1), item(2, { status: 'accepted' }), item(3, { status: 'planned' }),
    item(4, { status: 'in-progress', owner: 'codex' }),
    item(5, { status: 'in-progress', agentCompletedAt: '2026-10-07T10:00:00.000Z' }),
    item(6, { status: 'done' }), item(7, { id: 'BUG-20261001-007', type: 'bug' })];
  const f = await openBoard(t, boardData({ items }));
  await expect(f.page.locator('#filterBar .filter-count')).toHaveText(['2', '1', '1', '1', '1', '1']);
  for (const [key, ids] of [['submitted', [items[0].id, items[6].id]], ['accepted', [items[1].id]],
    ['planned', [items[2].id]], ['developing', [items[3].id]], ['confirming', [items[4].id]], ['done', [items[5].id]]]) {
    await lane(f, key);
    assert.deepEqual((await f.page.locator('#reqList .req-row').evaluateAll(nodes => nodes.map(n => n.dataset.id))).sort(), ids.sort());
  }
  assert.equal(readItems(f).length, 7);
});

/**
 * 编号：SC-REQ-LIST-04
 * 场景：服务端五种排序与刷新记忆。
 * 输入：创建、更新时间顺序不同的三个条目，逐个切换排序。
 * 预期：列表顺序与排序请求一致，刷新保留所选排序。
 * 单号：REQ-20261021-001
 * 方法：board.setReqSort/loadReqSort、app.setReqSort、server.handleApi /api/board。
 */
test('SC-REQ-LIST-04 排序与浏览器刷新记忆', { timeout: 30_000 }, async t => {
  const a = item(1, { createdAt: '2026-10-01T01:00:00Z', updatedAt: '2026-10-03T01:00:00Z' });
  const b = item(2, { createdAt: '2026-10-02T01:00:00Z', updatedAt: '2026-10-01T01:00:00Z' });
  const c = item(3, { createdAt: '2026-10-03T01:00:00Z', updatedAt: '2026-10-02T01:00:00Z' });
  const f = await openBoard(t, boardData({ items: [a, b, c] }));
  for (const [sort, expected] of [['updated-desc', [a.id, c.id, b.id]], ['updated-asc', [b.id, c.id, a.id]],
    ['created-desc', [c.id, b.id, a.id]], ['created-asc', [a.id, b.id, c.id]], ['id-asc', [a.id, b.id, c.id]]]) {
    await f.page.locator('#reqSort').selectOption(sort);
    await expect.poll(() => f.page.locator('#reqList .req-row').evaluateAll(nodes => nodes.map(n => n.dataset.id))).toEqual(expected);
  }
  assert.ok(f.requests('GET', '/api/board').some(r => new URLSearchParams(r.query).get('sort') === 'id-asc'));
  await f.page.reload();
  await expect(f.page.locator('#reqSort')).toHaveValue('id-asc');
});

/**
 * 编号：SC-REQ-LIST-05
 * 场景：标题、单号搜索及清除。
 * 输入：两个待接受条目，分别按独特标题、单号搜索，再清空。
 * 预期：结果匹配，反馈可见，清除后恢复列表且搜索条件不改变状态。
 * 单号：REQ-20261021-001
 * 方法：app.scheduleSearch、items.searchItems、board.clearSearch。
 */
test('SC-REQ-LIST-05 搜索标题和编号并清除', { timeout: 30_000 }, async t => {
  const a = item(1, { title: '支持星际检索' }), b = item(2, { title: '本地文件管理' });
  const f = await openBoard(t, boardData({ items: [a, b] }));
  for (const query of ['星际', a.id]) {
    await f.page.locator('#searchInput').fill(query);
    await f.page.locator('#searchInput').press('Enter');
    await expect(row(f, a.id)).toBeVisible();
    await expect(row(f, b.id)).toBeHidden();
    await expect(f.page.locator('#searchFeedback')).toBeVisible();
  }
  await f.page.locator('#searchClear').click();
  await expect(f.page.locator('#reqList .req-row')).toHaveCount(2);
  await expect(f.page.locator('#searchInput')).toHaveValue('');
  assert.equal(readState(f, a.id).status, 'submitted');
});

/**
 * 编号：SC-REQ-LIST-06
 * 场景：文档正文搜索与点击命中。
 * 输入：标题不包含关键词、说明正文包含独特词的条目。
 * 预期：服务端搜索返回文档命中，点击打开对应条目及说明正文。
 * 单号：REQ-20261021-001
 * 方法：items.searchItems、app.openDocumentHit、items.loadDoc。
 */
test('SC-REQ-LIST-06 文档命中可打开对应说明', { timeout: 30_000 }, async t => {
  const a = item(1, { description: '说明包含量子桥接关键字。' });
  const f = await openBoard(t, boardData({ items: [a] }));
  await f.page.locator('#searchInput').fill('量子桥接');
  await f.page.locator('#searchInput').press('Enter');
  const hit = f.page.locator(`#searchFeedback [data-hit-id="${a.id}"][data-hit-doc="README.md"]`).first();
  await expect(hit).toBeVisible();
  await hit.click();
  await expect(f.page.locator('#docView')).toContainText('量子桥接');
});

/**
 * 编号：SC-REQ-LIST-07
 * 场景：无结果搜索与失败重试。
 * 输入：不存在的关键词；随后给一次搜索注入 503。
 * 预期：空结果有反馈；失败不伪装空结果，点击重试恢复并保留关键词。
 * 单号：REQ-20261021-001
 * 方法：app.runSearch/retrySearch、app.js renderSearchFeedback。
 */
test('SC-REQ-LIST-07 搜索空态与失败重试', { timeout: 30_000 }, async t => {
  const f = await openBoard(t, boardData({ items: [item(1)] }));
  await f.page.locator('#searchInput').fill('不存在的独特关键词');
  await f.page.locator('#searchInput').press('Enter');
  await expect(f.page.locator('#searchFeedback')).toContainText(/没有|无.*命中|未找到/);
  f.environment.http.injectFault({ method: 'GET', path: '/api/search', status: 503, body: { error: '搜索服务暂不可用' }, once: true });
  await f.page.locator('#searchInput').fill('需求');
  await f.page.locator('#searchInput').press('Enter');
  await expect(f.page.locator('#searchFeedback')).toContainText('搜索服务暂不可用');
  await f.page.locator('#searchFeedback .hits-retry').click();
  await expect(f.page.locator('#searchFeedback')).not.toContainText('搜索服务暂不可用');
  await expect(f.page.locator('#searchInput')).toHaveValue('需求');
});

/**
 * 编号：SC-REQ-LIST-08
 * 场景：已完成列表默认上限与历史搜索。
 * 输入：101 条已完成条目，搜索最早一条的独特标题。
 * 预期：默认最多显示 100 条并说明范围，搜索可找到被截断的历史条目。
 * 单号：REQ-20261021-001
 * 方法：app.visibleItems/boardListExtent、items.searchItems。
 */
test('SC-REQ-LIST-08 已完成上限和历史定位', { timeout: 30_000 }, async t => {
  const items = Array.from({ length: 101 }, (_, n) => item(n + 1, { status: 'done', title: `归档需求${String(n + 1).padStart(3, '0')}`, updatedAt: new Date(Date.UTC(2026, 9, 1, 0, n)).toISOString() }));
  const f = await openBoard(t, boardData({ items }));
  await lane(f, 'done');
  await expect(f.page.locator('#reqList .req-row')).toHaveCount(100);
  await expect(f.page.locator('#reqCount')).toContainText('100');
  await f.page.locator('#searchInput').fill('归档需求001');
  await f.page.locator('#searchInput').press('Enter');
  await expect(row(f, items[0].id)).toBeVisible();
});
