// 需求页竞态（Status Board「需求」模块）浏览器功能用例：真实页面与生产前后端，环境边界使用
// litenvi-node（lite 链）。覆盖面：旧搜索迟到不覆盖新搜索、清空搜索使在途响应失效、编辑读取
// 迟到不回填重开后的新草稿且零隐式保存、旧详情迟到不替换后打开的条目（响应闸门延迟注入）。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_SEL, i_row } from '../../lib/req-selectors.mjs';
import { i_openReqBoard } from '../../lib/lite-board.mjs';
import { i_boardData, i_item } from '../../lib/lite-board.mjs';

/** 场景：旧搜索迟到不覆盖新搜索。单号 REQ-20261025-001（来源 form-search-migration.mjs#newerSearchWinsAgainstLateResponse）。 */
test('SC-REQ-SEARCH-01 新搜索胜过迟到旧响应', async function test_SC_REQ_SEARCH_01_新搜索胜过迟到旧响应(t) {
  // 输入：旧词甲与新词乙两条需求；旧词搜索的响应被闸门延迟
  const a = i_item(1, { title: '旧词甲' }), b = i_item(2, { title: '新词乙' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a, b] })), gate = Promise.withResolvers();
  await expect(f.page.locator(i_SEL.reqRows), "SC-REQ-SEARCH-01 新搜索胜过迟到旧响应：f.page.locator(t_SEL.reqRows)").toHaveCount(2);
  await f.environment.http.injectFault({ method: 'GET', path: '/api/search', phase: 'response', wait: gate.promise, once: true });
  try {
    // 输入：先搜旧词「旧词甲」，响应挂起期间再搜新词「新词乙」
    await f.page.locator(i_SEL.searchInput).fill('旧词甲');
    await f.page.locator(i_SEL.searchInput).press('Enter');
    await expect.poll(() => f.requests('GET', '/api/search').length, { message: "SC-REQ-SEARCH-01 新搜索胜过迟到旧响应：() => f.requests('GET', '/api/search').length" }).toBe(1);
    await f.page.locator(i_SEL.searchInput).fill('新词乙');
    await f.page.locator(i_SEL.searchInput).press('Enter');
    // 预期 1：新搜索结果显示乙
    await expect(i_row(f, b.id), "新搜索结果显示乙：t_row(f, b.id)").toBeVisible();
    await expect(i_row(f, a.id), "新搜索结果显示乙：t_row(f, a.id)").toHaveCount(0);
    // 输入：释放迟到的旧响应
    gate.resolve();
    await expect.poll(() => f.requests('GET', '/api/search').filter(r => r.response).length, { message: "新搜索结果显示乙：() => f.requests('GET', '/api/search').filter(r => r.response).length" }).toBe(2);
    // 预期 2：旧响应到达仍只显示乙
    await expect(i_row(f, a.id), "旧响应到达仍只显示乙：t_row(f, a.id)").toHaveCount(0);
    await expect(i_row(f, b.id), "旧响应到达仍只显示乙：t_row(f, b.id)").toBeVisible();
    // 预期 3：竞态搜索始终只读（零保存请求）
    assert.equal(f.requests('POST', '/api/new').length, 0, '竞态搜索始终只读');
  } finally { gate.resolve(); }
});

/** 场景：清空搜索使在途响应失效。单号 REQ-20261025-001（来源 form-search-migration.mjs#clearSearchInvalidatesPendingResult）。 */
test('SC-REQ-SEARCH-02 清空搜索使在途响应失效', async function test_SC_REQ_SEARCH_02_清空搜索使在途响应失效(t) {
  // 输入：两条需求；搜索「需求 1」的响应被闸门延迟
  const f = await i_openReqBoard(t, i_boardData({ items: [i_item(1), i_item(2)] })), gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: '/api/search', phase: 'response', wait: gate.promise, once: true });
  try {
    // 输入：搜索「需求 1」（响应挂起中）后点「清空搜索」
    await f.page.locator(i_SEL.searchInput).fill('需求 1');
    await f.page.locator(i_SEL.searchInput).press('Enter');
    await expect.poll(() => f.requests('GET', '/api/search').length, { message: "SC-REQ-SEARCH-02 清空搜索使在途响应失效：() => f.requests('GET', '/api/search').length" }).toBe(1);
    await f.page.locator(i_SEL.searchClear).click();
    // 预期 1：清空立即恢复完整列表
    await expect(f.page.locator(i_SEL.reqRows), "清空立即恢复完整列表：f.page.locator(t_SEL.reqRows)").toHaveCount(2);
    // 输入：释放迟到的旧搜索响应
    gate.resolve();
    await expect.poll(() => f.requests('GET', '/api/search').filter(r => r.response).length, { message: "清空立即恢复完整列表：() => f.requests('GET', '/api/search').filter(r => r.response).length" }).toBe(1);
    // 预期 2：旧搜索完成后仍保留两条完整列表
    await expect(f.page.locator(i_SEL.searchInput), "旧搜索完成后仍保留两条完整列表：f.page.locator(t_SEL.searchInput)").toHaveValue('');
    await expect(f.page.locator(i_SEL.reqRows), "旧搜索完成后仍保留两条完整列表：f.page.locator(t_SEL.reqRows)").toHaveCount(2);
  } finally { gate.resolve(); }
});

/** 场景：编辑读取迟到不能覆盖重开后的新草稿。单号 REQ-20261025-001（来源 items-read-completion.mjs#lateEditReadCannotFillReopenedPanel）。 */
test('SC-REQ-SEARCH-03 旧编辑读取不回填新草稿', async function test_SC_REQ_SEARCH_03_旧编辑读取不回填新草稿(t) {
  // 输入：一条待接受需求；首次编辑 README.md 读取的响应被闸门延迟
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] })), gate = Promise.withResolvers();
  const path = `/api/item/${a.id}/doc/README.md`;
  await f.environment.http.injectFault({ method: 'GET', path, phase: 'response', wait: gate.promise, once: true });
  try {
    // 输入：打开编辑（读取挂起中）后关闭，重开并输入新草稿
    await i_row(f, a.id).locator(i_SEL.renameButton).click();
    await expect(f.page.locator(i_SEL.editLoading), "SC-REQ-SEARCH-03 旧编辑读取不回填新草稿：f.page.locator(t_SEL.editLoading)").toBeVisible();
    await f.page.locator(i_SEL.editCloseButton).click({ timeout: 3_000 });
    await i_row(f, a.id).locator(i_SEL.renameButton).click();
    await expect(f.page.locator(i_SEL.editDescInput), "SC-REQ-SEARCH-03 旧编辑读取不回填新草稿：f.page.locator(t_SEL.editDescInput)").toHaveValue(a.description);
    await f.page.locator(i_SEL.editDescInput).fill('重开的新草稿');
    // 输入：释放迟到的旧读取响应
    gate.resolve();
    await expect.poll(() => f.requests('GET', path).filter(r => r.response).length, { message: "SC-REQ-SEARCH-03 旧编辑读取不回填新草稿：() => f.requests('GET', path).filter(r => r.response).length" }).toBe(2);
    // 预期 1：新草稿保持，不被旧读取回填
    await expect(f.page.locator(i_SEL.editDescInput), "新草稿保持，不被旧读取回填：f.page.locator(t_SEL.editDescInput)").toHaveValue('重开的新草稿');
    // 预期 2：不产生保存请求
    assert.equal(f.requests('POST', `/api/item/${a.id}/content`).length, 0, '读取竞态不能隐式保存草稿');
  } finally { gate.resolve(); }
});

/** 场景：旧详情迟到不能替换后打开的条目。单号 REQ-20261025-001（来源 items-read-completion.mjs#staleDrawerCannotReplaceAnotherItem）。 */
test('SC-REQ-SEARCH-04 旧详情不替换新条目', async function test_SC_REQ_SEARCH_04_旧详情不替换新条目(t) {
  // 输入：两条需求；需求 1 详情响应被闸门延迟
  const a = i_item(1), b = i_item(2), f = await i_openReqBoard(t, i_boardData({ items: [a, b] })), gate = Promise.withResolvers();
  const path = `/api/item/${a.id}`;
  await f.environment.http.injectFault({ method: 'GET', path, phase: 'response', wait: gate.promise, once: true });
  try {
    // 输入：打开需求 1 详情（响应挂起中）后关闭，再打开需求 2
    await i_row(f, a.id).click();
    await expect.poll(() => f.requests('GET', path).length, { message: "SC-REQ-SEARCH-04 旧详情不替换新条目：() => f.requests('GET', path).length" }).toBe(1);
    await i_row(f, b.id).click();
    // 预期 1：详情标题保持需求 2
    await expect(f.page.locator(i_SEL.drawerTitle), "详情标题保持需求 2：f.page.locator(t_SEL.drawerTitle)").toHaveText(b.title);
    // 输入：释放迟到的旧详情响应
    gate.resolve();
    await expect.poll(() => f.requests('GET', path).filter(r => r.response).length, { message: "详情标题保持需求 2：() => f.requests('GET', path).filter(r => r.response).length" }).toBe(1);
    // 预期 2：旧响应到达后详情标题和单号仍保持需求 2
    await expect(f.page.locator(i_SEL.drawerTitle), "旧响应到达后详情标题和单号仍保持需求 2：f.page.locator(t_SEL.drawerTitle)").toHaveText(b.title);
    await expect(f.page.locator(i_SEL.drawerItemId).first(), "旧响应到达后详情标题和单号仍保持需求 2：f.page.locator(t_SEL.drawerItemId).first()").toHaveText(b.id);
  } finally { gate.resolve(); }
});
