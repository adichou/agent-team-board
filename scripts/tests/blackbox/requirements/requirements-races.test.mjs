import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { SEL, row } from './req-selectors.mjs';
import { openReqBoard } from '../lite-board.mjs';
import { boardData, item } from '../lite-board.mjs';

/**
 * 编号：SC-REQ-SEARCH-01
 * 场景：旧搜索迟到不覆盖新搜索。
 * 输入：【文件】旧词甲与新词乙两条需求。【界面】旧词搜索响应闸门延迟，再搜索新词，释放旧响应。
 * 预期：新搜索结果显示乙，旧响应到达仍只显示乙。
 * 单号：REQ-20261025-001；来源：form-search-migration.mjs#newerSearchWinsAgainstLateResponse
 */
test('SC-REQ-SEARCH-01 新搜索胜过迟到旧响应', { timeout: 30_000 }, async t => {
  const a = item(1, { title: '旧词甲' }), b = item(2, { title: '新词乙' });
  const f = await openReqBoard(t, boardData({ items: [a, b] })), gate = Promise.withResolvers();
  await expect(f.page.locator(SEL.reqRows)).toHaveCount(2);
  await f.environment.http.injectFault({ method: 'GET', path: '/api/search', phase: 'response', wait: gate.promise, once: true });
  try {
    await f.page.locator(SEL.searchInput).fill('旧词甲');
    await f.page.locator(SEL.searchInput).press('Enter');
    await expect.poll(() => f.requests('GET', '/api/search').length).toBe(1);
    await f.page.locator(SEL.searchInput).fill('新词乙');
    await f.page.locator(SEL.searchInput).press('Enter');
    await expect(row(f, b.id)).toBeVisible();
    await expect(row(f, a.id)).toHaveCount(0);
    gate.resolve();
    await expect.poll(() => f.requests('GET', '/api/search').filter(r => r.response).length).toBe(2);
    await expect(row(f, a.id)).toHaveCount(0);
    await expect(row(f, b.id)).toBeVisible();
    assert.equal(f.requests('POST', '/api/new').length, 0, '竞态搜索始终只读');
  } finally { gate.resolve(); }
});

/**
 * 编号：SC-REQ-SEARCH-02
 * 场景：清空搜索使在途响应失效。
 * 输入：【文件】两条需求。【界面】搜索需求1响应延迟，清空后释放。
 * 预期：清空立即恢复完整列表，旧搜索完成后仍保留两条。
 * 单号：REQ-20261025-001；来源：form-search-migration.mjs#clearSearchInvalidatesPendingResult
 */
test('SC-REQ-SEARCH-02 清空搜索使在途响应失效', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t, boardData({ items: [item(1), item(2)] })), gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: '/api/search', phase: 'response', wait: gate.promise, once: true });
  try {
    await f.page.locator(SEL.searchInput).fill('需求 1');
    await f.page.locator(SEL.searchInput).press('Enter');
    await expect.poll(() => f.requests('GET', '/api/search').length).toBe(1);
    await f.page.locator(SEL.searchClear).click();
    await expect(f.page.locator(SEL.reqRows)).toHaveCount(2);
    gate.resolve();
    await expect.poll(() => f.requests('GET', '/api/search').filter(r => r.response).length).toBe(1);
    await expect(f.page.locator(SEL.searchInput)).toHaveValue('');
    await expect(f.page.locator(SEL.reqRows)).toHaveCount(2);
  } finally { gate.resolve(); }
});

/**
 * 编号：SC-REQ-SEARCH-03
 * 场景：编辑读取迟到不能覆盖重开后的新草稿。
 * 输入：【文件】待接受需求。【界面】首次编辑README读取延迟，关闭重开并输入新草稿，再释放旧读取。
 * 预期：新草稿保持，不产生保存请求。
 * 单号：REQ-20261025-001；来源：items-read-completion.mjs#lateEditReadCannotFillReopenedPanel
 */
test('SC-REQ-SEARCH-03 旧编辑读取不回填新草稿', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] })), gate = Promise.withResolvers();
  const path = `/api/item/${a.id}/doc/README.md`;
  await f.environment.http.injectFault({ method: 'GET', path, phase: 'response', wait: gate.promise, once: true });
  try {
    await row(f, a.id).locator(SEL.renameButton).click();
    await expect(f.page.locator(SEL.editLoading)).toBeVisible();
    await f.page.locator(SEL.editCloseButton).click({ timeout: 3_000 });
    await row(f, a.id).locator(SEL.renameButton).click();
    await expect(f.page.locator(SEL.editDescInput)).toHaveValue(a.description);
    await f.page.locator(SEL.editDescInput).fill('重开的新草稿');
    gate.resolve();
    await expect.poll(() => f.requests('GET', path).filter(r => r.response).length).toBe(2);
    await expect(f.page.locator(SEL.editDescInput)).toHaveValue('重开的新草稿');
    assert.equal(f.requests('POST', `/api/item/${a.id}/content`).length, 0, '读取竞态不能隐式保存草稿');
  } finally { gate.resolve(); }
});

/**
 * 编号：SC-REQ-SEARCH-04
 * 场景：旧详情迟到不能替换后打开的条目。
 * 输入：【文件】两条需求。【界面】需求1详情响应延迟，关闭并打开需求2，再释放需求1。
 * 预期：详情标题和单号保持需求2。
 * 单号：REQ-20261025-001；来源：items-read-completion.mjs#staleDrawerCannotReplaceAnotherItem
 */
test('SC-REQ-SEARCH-04 旧详情不替换新条目', { timeout: 30_000 }, async t => {
  const a = item(1), b = item(2), f = await openReqBoard(t, boardData({ items: [a, b] })), gate = Promise.withResolvers();
  const path = `/api/item/${a.id}`;
  await f.environment.http.injectFault({ method: 'GET', path, phase: 'response', wait: gate.promise, once: true });
  try {
    await row(f, a.id).click();
    await expect.poll(() => f.requests('GET', path).length).toBe(1);
    await row(f, b.id).click();
    await expect(f.page.locator(SEL.drawerTitle)).toHaveText(b.title);
    gate.resolve();
    await expect.poll(() => f.requests('GET', path).filter(r => r.response).length).toBe(1);
    await expect(f.page.locator(SEL.drawerTitle)).toHaveText(b.title);
    await expect(f.page.locator(SEL.drawerItemId).first()).toHaveText(b.id);
  } finally { gate.resolve(); }
});
