// 需求列表、筛选、搜索与排序：真实页面操作，所有后端数据由内存环境提供。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { lane, row, SEL, searchDocHit } from './req-selectors.mjs';

import { BOARD_ROOT, openReqBoard, readState, readItems } from '../lite-board.mjs';
import { boardData, item } from '../lite-board.mjs';

/**
 * 编号：SC-REQ-LIST-01
 * 场景：初始化后的需求列表空态。
 * 输入：
 * 【文件】已初始化看板的空项目（标准铺设：registry/runtime config/目录骨架，无任何条目）。
 * 【界面】打开首页直接观察，不做任何操作。
 * 预期：六档 chips 齐全且计数全 0；列表显示创建引导；详情显示选择提示；全程无业务 POST。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-LIST-01 已初始化的空列表', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t, boardData());
  await expect(f.page.locator(SEL.laneChips)).toHaveCount(6);
  await expect(f.page.locator(SEL.laneCounts)).toHaveText(['0', '0', '0', '0', '0', '0']);
  await expect(f.page.locator(SEL.reqList)).toContainText('暂无需求或 Bug');
  await expect(f.page.locator(SEL.drawer)).toContainText('选择左侧列表中的条目查看详情');
  assert.equal(f.environment.http.requests.filter(r => r.method === 'POST').length, 0);
});

/**
 * 编号：SC-REQ-LIST-02
 * 场景：未初始化项目的引导与初始化。
 * 输入：
 * 【文件】仅存在空项目目录（lite 真实项目根），无 agent-team-board 数据（uninitializedBoard 跳过
 *   标准铺设）。
 * 【界面】① 观察首页显示初始化卡、看板隐藏；② 点击「初始化」按钮。
 * 预期：初始化后看板可见；内存文件系统中生成 runtime/config.json。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-LIST-02 未初始化项目可通过页面初始化', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t, boardData({ uninitializedBoard: true }));
  await expect(f.page.locator(SEL.initCard)).toBeVisible();
  await expect(f.page.locator(SEL.board)).toBeHidden();
  await f.page.locator(SEL.initButton).click();
  await expect(f.page.locator(SEL.board)).toBeVisible();
  assert.ok(f.environment.fs.exists(`${BOARD_ROOT}/runtime/config.json`));
});

/**
 * 编号：SC-REQ-LIST-03
 * 场景：六档筛选与计数。
 * 输入：
 * 【文件】七个条目覆盖全部档位：待接受（含一条 BUG-20261001-007）、已接受、已计划、
 *   开发中（in-progress 未认领）、待测试（in-progress + agentCompletedAt，即「已上报」）、
 *   已完成各一条——待测试档由 in-progress 派生，不是独立持久状态。
 * 【界面】① 观察六档计数；② 依次切换六个档位，收集每档列表行的条目 id。
 * 预期：计数 [2,1,1,1,1,1]；每档只显示该档条目；磁盘条目共 7 条不变。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-LIST-03 六档状态与 Bug 统一展示', { timeout: 30_000 }, async t => {
  const items = [item(1), item(2, { status: 'accepted' }), item(3, { status: 'planned' }),
    item(4, { status: 'in-progress', owner: 'codex' }),
    item(5, { status: 'in-progress', agentCompletedAt: '2026-10-07T10:00:00.000Z' }),
    item(6, { status: 'done' }), item(7, { id: 'BUG-20261001-007', type: 'bug' })];
  const f = await openReqBoard(t, boardData({ items }));
  await expect(f.page.locator(SEL.laneCounts)).toHaveText(['2', '1', '1', '1', '1', '1']);
  for (const [key, ids] of [['submitted', [items[0].id, items[6].id]], ['accepted', [items[1].id]],
    ['planned', [items[2].id]], ['developing', [items[3].id]], ['confirming', [items[4].id]], ['done', [items[5].id]]]) {
    await lane(f, key);
    assert.deepEqual((await f.page.locator(SEL.reqRows).evaluateAll(nodes => nodes.map(n => n.dataset.id))).sort(), ids.sort());
  }
  assert.equal(readItems(f).length, 7);
});

/**
 * 编号：SC-REQ-LIST-04
 * 场景：服务端五种排序与刷新记忆。
 * 输入：
 * 【文件】三个待接受条目，创建/更新时间刻意交错（a 更新最晚但创建最早，c 创建最晚），
 *   保证五种排序的期望顺序互不相同。
 * 【界面】① 依次在下拉中选 updated-desc/updated-asc/created-desc/created-asc/id-asc，
 *   每次收集列表行 id；② reload 页面。
 * 预期：每种排序的列表顺序与期望一致（排序请求带 sort 参数）；刷新后排序选择保持 id-asc。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-LIST-04 排序与浏览器刷新记忆', { timeout: 30_000 }, async t => {
  const a = item(1, { createdAt: '2026-10-01T01:00:00Z', updatedAt: '2026-10-03T01:00:00Z' });
  const b = item(2, { createdAt: '2026-10-02T01:00:00Z', updatedAt: '2026-10-01T01:00:00Z' });
  const c = item(3, { createdAt: '2026-10-03T01:00:00Z', updatedAt: '2026-10-02T01:00:00Z' });
  const f = await openReqBoard(t, boardData({ items: [a, b, c] }));
  for (const [sort, expected] of [['updated-desc', [a.id, c.id, b.id]], ['updated-asc', [b.id, c.id, a.id]],
    ['created-desc', [c.id, b.id, a.id]], ['created-asc', [a.id, b.id, c.id]], ['id-asc', [a.id, b.id, c.id]]]) {
    await f.page.locator(SEL.sortSelect).selectOption(sort);
    await expect.poll(() => f.page.locator(SEL.reqRows).evaluateAll(nodes => nodes.map(n => n.dataset.id))).toEqual(expected);
  }
  await expect.poll(() => f.requests('GET', '/api/board').some(r => new URLSearchParams(r.query).get('sort') === 'id-asc')).toBe(true);
  await f.page.reload();
  await expect(f.page.locator(SEL.sortSelect)).toHaveValue('id-asc');
});

/**
 * 编号：SC-REQ-LIST-05
 * 场景：标题、单号搜索及清除。
 * 输入：
 * 【文件】两个待接受条目：「支持星际检索」「本地文件管理」。
 * 【界面】① 分别按标题词「星际」与完整单号搜索回车；② 每次断言命中后点「清空搜索」。
 * 预期：两种搜索都只命中目标条目、反馈可见；清除后恢复 2 行、输入框清空、条目状态不变。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-LIST-05 搜索标题和编号并清除', { timeout: 30_000 }, async t => {
  const a = item(1, { title: '支持星际检索' }), b = item(2, { title: '本地文件管理' });
  const f = await openReqBoard(t, boardData({ items: [a, b] }));
  for (const query of ['星际', a.id]) {
    await f.page.locator(SEL.searchInput).fill(query);
    await f.page.locator(SEL.searchInput).press('Enter');
    await expect(row(f, a.id)).toBeVisible();
    await expect(row(f, b.id)).toBeHidden();
    await expect(f.page.locator(SEL.searchFeedback)).toBeVisible();
  }
  await f.page.locator(SEL.searchClear).click();
  await expect(f.page.locator(SEL.reqRows)).toHaveCount(2);
  await expect(f.page.locator(SEL.searchInput)).toHaveValue('');
  assert.equal(readState(f, a.id).status, 'submitted');
});

/**
 * 编号：SC-REQ-LIST-06
 * 场景：文档正文搜索与点击命中。
 * 输入：
 * 【文件】一个条目 REQ-20261001-001：标题不含关键词，描述正文含独特词「量子桥接」
 *   （描述会写入 README.md 正文）。
 * 【界面】① 搜索「量子桥接」回车；② 在反馈区的文档命中条目（data-hit-doc=README.md）上点击。
 * 预期：搜索返回文档级命中；点击后详情打开该条目并显示含关键词的说明正文。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-LIST-06 文档命中可打开对应说明', { timeout: 30_000 }, async t => {
  const a = item(1, { description: '说明包含量子桥接关键字。' });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await f.page.locator(SEL.searchInput).fill('量子桥接');
  await f.page.locator(SEL.searchInput).press('Enter');
  const hit = f.page.locator(searchDocHit(a.id)).first();
  await expect(hit).toBeVisible();
  await hit.click();
  await expect(f.page.locator(SEL.docView)).toContainText('量子桥接');
});

/**
 * 编号：SC-REQ-LIST-07
 * 场景：无结果搜索与失败重试。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001。
 * 【界面】① 搜索不存在的独特关键词（空态）；② 注入一次性故障（搜索 GET 返回 503）后
 *   搜索「需求」；③ 点反馈区重试按钮。
 * 预期：空结果有明确反馈；失败不伪装成空结果（错误文案可见）；重试恢复且关键词保留。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-LIST-07 搜索空态与失败重试', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t, boardData({ items: [item(1)] }));
  await f.page.locator(SEL.searchInput).fill('不存在的独特关键词');
  await f.page.locator(SEL.searchInput).press('Enter');
  await expect(f.page.locator(SEL.searchFeedback)).toContainText(/没有|无.*命中|未找到/);
  await f.environment.http.injectFault({ method: 'GET', path: '/api/search', status: 503, body: { error: '搜索服务暂不可用' }, once: true });
  await f.page.locator(SEL.searchInput).fill('需求');
  await f.page.locator(SEL.searchInput).press('Enter');
  await expect(f.page.locator(SEL.searchFeedback)).toContainText('搜索服务暂不可用');
  await f.page.locator(SEL.searchRetry).click();
  await expect(f.page.locator(SEL.searchFeedback)).not.toContainText('搜索服务暂不可用');
  await expect(f.page.locator(SEL.searchInput)).toHaveValue('需求');
});

/**
 * 编号：SC-REQ-LIST-08
 * 场景：已完成列表默认上限与历史搜索。
 * 输入：
 * 【文件】101 条已完成条目「归档需求001…101」，更新时间自 2026-10-01T00:00 起每分钟递增
 *   （最早一条 = 归档需求001，必然被截断在 100 条之外）。
 * 【界面】① 切「已完成」档看行数与计数提示；② 搜索最早一条的独特标题。
 * 预期：列表恰 100 行且提示条数为 100（截断说明）；搜索可命中被截断的历史条目并显示。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-LIST-08 已完成上限和历史定位', { timeout: 30_000 }, async t => {
  const items = Array.from({ length: 101 }, (_, n) => item(n + 1, { status: 'done', title: `归档需求${String(n + 1).padStart(3, '0')}`, updatedAt: new Date(Date.UTC(2026, 9, 1, 0, n)).toISOString() }));
  const f = await openReqBoard(t, boardData({ items }));
  await lane(f, 'done');
  await expect(f.page.locator(SEL.reqRows)).toHaveCount(100);
  await expect(f.page.locator(SEL.reqCount)).toContainText('100');
  await f.page.locator(SEL.searchInput).fill('归档需求001');
  await f.page.locator(SEL.searchInput).press('Enter');
  await expect(row(f, items[0].id)).toBeVisible();
});
