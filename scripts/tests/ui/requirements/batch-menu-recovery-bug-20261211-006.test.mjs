// BUG-20261211-006：批量操作菜单在「上一轮流转收尾」时被收起，测试辅助函数要能自己恢复。
// 真实页面 + 生产前后端（lite 装配）：把流转完成后的看板刷新用闸门扣住，就能确定性地站进
// 「两条已处理完、菜单还开着、刷新一回来菜单就收起」这个时间窗（发布前全量测试偶发失败的现场）。
// 本文件只测辅助函数的恢复行为；批量流转链路本身由 requirements-batch.test.mjs 守护。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_item, i_openReqBoard, i_readState } from '../../lib/lite-board.mjs';
import { i_clickBatchItem, i_openBatchMenu, i_SEL } from '../../lib/req-selectors.mjs';

/**
 * 场景：批量接受部分失败后，看板刷新仍在途时再点「接受所选」；等待点击期间上一轮流转收尾把菜单收起，
 * 辅助函数应重新展开菜单再点一次，重试只补做失败项。
 * 输入：【文件】待接受 A/B；【网络】B 的状态 POST 首次 503，流转完成后的看板刷新 GET /api/board 被闸门挂起；
 * 【界面】批量菜单全选 → 接受所选 → 发起第二次点击的同时放行刷新。
 * 预期：放行前两条已处理完（失败明细已列出）、菜单保持展开且「接受所选」禁用；第二次点击最终发出，B 变 accepted，A 只被请求一次；
 * 收尾后菜单收起、触发按钮回到未展开。
 * 单号：BUG-20261211-006
 */
test('SC-01 流转收尾收起菜单后点菜单项能自动恢复', async function testBatchItemRecoversWhenMenuCloses(t) {
  // 输入：种子待接受 A/B；B 的状态 POST 首次返回 503「第二项暂不可用」
  const a = i_item(1), b = i_item(2), f = await i_openReqBoard(t, i_boardData({ items: [a, b] }));
  const toggle = f.page.locator(i_SEL.batchMenuToggle), accept = f.page.locator(i_SEL.acceptSelectedButton);
  await f.environment.http.injectFault({ method: 'POST', path: `/api/item/${b.id}/status`, status: 503, body: { error: '第二项暂不可用' }, once: true });
  // 输入：看板刷新（GET /api/board；path 只比对路径、忽略查询串）被闸门挂起——流转出结果后收尾卡在刷新上
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: '/api/board', phase: 'response', wait: gate.promise });
  try {
    // 输入：展开菜单点「全选」，再展开点「接受所选」（A 成功、B 失败并保留勾选）
    await i_openBatchMenu(f);
    await f.page.locator(i_SEL.selectAllButton).click();
    await i_openBatchMenu(f);
    await f.page.locator(i_SEL.acceptSelectedButton).click();
    // 预期 1：两条都已处理完（失败明细已列出），但刷新未回——菜单仍展开、「接受所选」因流转进行中而禁用
    await expect(f.page.locator(i_SEL.batchResult), '刷新完成前结果区应已列出失败项').toContainText('第二项暂不可用');
    await expect(toggle, '刷新未回时菜单应保持展开').toHaveAttribute('aria-expanded', 'true');
    await expect(accept, '刷新未回时「接受所选」应因流转进行中而禁用').toBeDisabled();
    // 输入：发起对「接受所选」的点击（等待其恢复可点），随后放行刷新——菜单在等待期间被收起
    const retry = i_clickBatchItem(f, i_SEL.acceptSelectedButton);
    gate.resolve();
    await retry;
    // 预期 2：点击最终发出，B 重试成功变 accepted；A 不重复请求、B 恰好两次
    await expect.poll(() => i_readState(f, b.id).status, { message: '重试后 B 应 accepted' }).toBe('accepted');
    assert.equal(f.requests('POST', `/api/item/${a.id}/status`).length, 1, 'A 成功后不应重复请求');
    assert.equal(f.requests('POST', `/api/item/${b.id}/status`).length, 2, 'B 应恰好重试一次');
    // 预期 3：两轮流转都已收尾——菜单收起、触发按钮回到未展开
    await expect(toggle, '流转收尾后菜单应收起').toHaveAttribute('aria-expanded', 'false');
    await expect(f.page.locator(i_SEL.batchMenu), '流转收尾后菜单应不可见').toBeHidden();
  } finally { gate.resolve(); }
});
