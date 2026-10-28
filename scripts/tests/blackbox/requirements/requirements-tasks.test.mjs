// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { clipboard, BOARD_ROOT, PROJECT_ROOT, openReqBoard } from '../lite-board.mjs';
import { row, lane, SEL } from './req-selectors.mjs';

import { boardData, item } from '../lite-board.mjs';

/**
 * 编号：SC-REQ-TASK-01
 * 场景：AI 快捷入口资格和完善徽标跳转。
 * 输入：
 * 【文件】一个条目 REQ-20261001-001：已接受、未完善（种子写入 runtime/status 状态文件
 *   与 README.md 文档，下同，不再逐例重复）。
 * 【界面】① 切「已计划」档（该档无候选）；② 切回「已接受」档；③ 点击条目行上的完善徽标。
 * 预期：已计划档无候选时快捷入口禁用、已接受档启用；徽标跳转进入 AI 分析面板（含「AI 分析」文案）。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-TASK-01 AI 快捷入口资格和完善徽标跳转', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'accepted' }), f = await openReqBoard(t, boardData({ items: [a] }));
  await expect(f.page.locator(SEL.laneQuickEntry)).toBeHidden();
  await lane(f, 'planned');
  await expect(f.page.locator(SEL.laneQuickEntry)).toBeDisabled();
  await lane(f, 'accepted');
  await expect(f.page.locator(SEL.laneQuickEntry)).toBeEnabled();
  await row(f, a.id).locator(SEL.refineBadgeLink).click();
  await expect(f.page.locator(SEL.runsView)).toBeVisible();
  await expect(f.page.locator(SEL.batchDrawer)).toContainText('AI 分析');
});

/**
 * 编号：SC-REQ-TASK-02
 * 场景：AI 分析创建与提示词复制不受搜索勾选收窄。
 * 输入：
 * 【文件】两个已接受条目：REQ-20261001-001「分析候选甲」、REQ-20261001-002「其他候选乙」。
 * 【界面】① 切「已接受」档；② 搜索「分析候选甲」回车（列表只剩 1 行）；③ 勾选候选甲复选框；
 *   ④ 点快捷入口创建分析任务。
 * 预期：任务覆盖全部候选（toast「候选 2」，不受搜索勾选收窄）；POST /api/refine/create 恰一次
 *   且响应 200；提示词进入剪贴板（含项目根路径）；停留需求页。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-TASK-02 AI 分析创建与提示词复制不受搜索勾选收窄', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'accepted', title: '分析候选甲' }), b = item(2, { status: 'accepted', title: '其他候选乙' });
  const f = await openReqBoard(t, boardData({ items: [a, b] }));
  await lane(f, 'accepted');
  await f.page.locator(SEL.searchInput).fill('分析候选甲');
  await f.page.locator(SEL.searchInput).press('Enter');
  await expect(f.page.locator(SEL.reqRows)).toHaveCount(1);
  await row(f, a.id).getByRole('checkbox').check();
  await f.page.locator(SEL.laneQuickEntry).click();
  await expect(f.page.locator(SEL.toast)).toContainText('候选 2');
  await expect(f.page.locator(SEL.reqView)).toBeVisible();
  const calls = f.requests('POST', '/api/refine/create');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].serverResponse.status, 200);
  await expect.poll(() => clipboard(f)).toContain(PROJECT_ROOT);
});

/**
 * 编号：SC-REQ-TASK-03
 * 场景：AI 开发创建与提示词复制。
 * 输入：
 * 【文件】一个条目 REQ-20261001-001：已计划、未认领。
 * 【Git】内存仓库初始化 main 分支并做一次初始提交，再从 main 建 dev 分支（开发任务的目标分支）。
 * 【界面】切「已计划」档，点快捷入口创建开发任务。
 * 预期：toast「提示词已复制」；POST /api/batch/create 恰一次；剪贴板含项目根路径；
 *   停留需求页，条目状态仍已计划。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-TASK-03 AI 开发创建与提示词复制', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'planned' });
  const f = await openReqBoard(t, boardData({ items: [a], setup(environment) {
    environment.git.run(['init', '-b', 'main']);
    environment.git.run(['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']);
    environment.git.run(['branch', 'dev']);
  } }));
  await lane(f, 'planned');
  await f.page.locator(SEL.laneQuickEntry).click();
  await expect(f.page.locator(SEL.toast)).toContainText('提示词已复制');
  await expect(f.page.locator(SEL.reqView)).toBeVisible();
  assert.equal(f.requests('POST', '/api/batch/create').length, 1);
  await expect.poll(() => clipboard(f)).toContain(PROJECT_ROOT);
});

/**
 * 编号：SC-REQ-TASK-04
 * 场景：AI 分析启动失败可恢复。
 * 输入：
 * 【文件】一个条目 REQ-20261001-001：已接受。
 * 【界面】切「已接受」档后点快捷入口；首次点击前注入一次性故障（POST /api/refine/create
 *   返回 503「分析任务暂不可创建」），随后再次点击重试。
 * 预期：首次 toast 显示错误文案且按钮恢复可用；重试成功（「提示词已复制」），
 *   refine/create 共 2 次调用。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-TASK-04 AI 分析启动失败可恢复', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'accepted' }), f = await openReqBoard(t, boardData({ items: [a] }));
  await lane(f, 'accepted');
  await f.environment.http.injectFault({ method: 'POST', path: '/api/refine/create', status: 503, body: { error: '分析任务暂不可创建' }, once: true });
  await f.page.locator(SEL.laneQuickEntry).click();
  await expect(f.page.locator(SEL.toast)).toContainText('分析任务暂不可创建');
  await expect(f.page.locator(SEL.laneQuickEntry)).toBeEnabled();
  await f.page.locator(SEL.laneQuickEntry).click();
  await expect(f.page.locator(SEL.toast)).toContainText('提示词已复制');
  assert.equal(f.requests('POST', '/api/refine/create').length, 2);
});

/**
 * 编号：SC-REQ-TASK-05
 * 场景：全部已完善时分析禁用。
 * 输入：
 * 【文件】一个条目 REQ-20261001-001：已接受，另种 runtime/refine/states.json 标记其
 *   完善状态为 refined。
 * 【界面】切「已接受」档。
 * 预期：条目行显示「已完善」徽标；快捷入口（分析）禁用。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-TASK-05 全部已完善时分析禁用', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'accepted' });
  const f = await openReqBoard(t, boardData({ items: [a], seed(fs) {
    fs.mkdirSync(`${BOARD_ROOT}/runtime/refine`, { recursive: true });
    fs.writeFileSync(`${BOARD_ROOT}/runtime/refine/states.json`, JSON.stringify({ version: 1, items: { [a.id]: { state: 'refined', updatedAt: '2026-10-01T08:00:00Z' } } }));
  } }));
  await lane(f, 'accepted');
  await expect(row(f, a.id).locator(SEL.refineBadge)).toHaveText('已完善');
  await expect(f.page.locator(SEL.laneQuickEntry)).toBeDisabled();
});

