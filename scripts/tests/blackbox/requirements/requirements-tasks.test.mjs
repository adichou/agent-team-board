// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard, clipboard, BOARD_ROOT } from '../utils.mjs';
import { row, lane } from './req-util.mjs';
import { boardData, item } from '../baord-data.mjs';

/**
 * 编号：SC-REQ-TASK-01
 * 场景：AI 快捷入口资格和完善徽标跳转。
 * 输入：已接受未完善条目及无已计划候选。
 * 预期：分析可用、开发禁用；点击徽标进入 AI 分析面板。
 * 单号：REQ-20261021-001
 * 方法：app.laneQuickModel/gotoRuns、items.refineBadgeInfo。
 */
test('SC-REQ-TASK-01 AI 快捷入口资格和完善徽标跳转', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'accepted' }), f = await openBoard(t, boardData({ items: [a] }));
  await expect(f.page.locator('#laneQuickEntry')).toBeHidden();
  await lane(f, 'planned');
  await expect(f.page.locator('#laneQuickEntry')).toBeDisabled();
  await lane(f, 'accepted');
  await expect(f.page.locator('#laneQuickEntry')).toBeEnabled();
  await row(f, a.id).locator('[data-goto-refine]').click();
  await expect(f.page.locator('#runsView')).toBeVisible();
  await expect(f.page.locator('#batchDrawer')).toContainText('AI 分析');
});

/**
 * 编号：SC-REQ-TASK-02
 * 场景：AI 分析创建与提示词复制不受搜索勾选收窄。
 * 输入：两个已接受候选，搜索只显示一个并勾选。
 * 预期：创建包含全部候选的分析任务，提示词复制，仍停留需求页。
 * 单号：REQ-20261021-001
 * 方法：tasks.laneQuickCreate/createRefineBatchAndCopy、refineStore.create。
 */
test('SC-REQ-TASK-02 AI 分析创建与提示词复制不受搜索勾选收窄', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'accepted', title: '分析候选甲' }), b = item(2, { status: 'accepted', title: '其他候选乙' });
  const f = await openBoard(t, boardData({ items: [a, b] }));
  await lane(f, 'accepted');
  await f.page.locator('#searchInput').fill('分析候选甲');
  await f.page.locator('#searchInput').press('Enter');
  await expect(f.page.locator('#reqList .req-row')).toHaveCount(1);
  await row(f, a.id).getByRole('checkbox').check();
  await f.page.locator('#laneQuickEntry').click();
  await expect(f.page.locator('#toast')).toContainText('候选 2');
  await expect(f.page.locator('#reqView')).toBeVisible();
  const calls = f.requests('POST', '/api/refine/create');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].serverResponse.status, 200);
  await expect.poll(() => clipboard(f)).toContain('/mock/project');
});

/**
 * 编号：SC-REQ-TASK-03
 * 场景：AI 开发创建与提示词复制。
 * 输入：已计划未认领条目，内存 Git 有 main 和 dev。
 * 预期：创建一轮开发任务并复制提示词，保持需求页，状态仍已计划。
 * 单号：REQ-20261021-001
 * 方法：tasks.laneQuickCreate/createBatchAndCopy、batch.createBatch。
 */
test('SC-REQ-TASK-03 AI 开发创建与提示词复制', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'planned' });
  const f = await openBoard(t, boardData({ items: [a], setup(environment) {
    environment.git.run(['init', '-b', 'main']);
    environment.git.run(['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']);
    environment.git.run(['branch', 'dev']);
  } }));
  await lane(f, 'planned');
  await f.page.locator('#laneQuickEntry').click();
  await expect(f.page.locator('#toast')).toContainText('提示词已复制');
  await expect(f.page.locator('#reqView')).toBeVisible();
  assert.equal(f.requests('POST', '/api/batch/create').length, 1);
  await expect.poll(() => clipboard(f)).toContain('/mock/project');
});

/**
 * 编号：SC-REQ-TASK-04
 * 场景：AI 分析启动失败可恢复。
 * 输入：首次 refine create 返回 503。
 * 预期：错误可见、按钮恢复可用，重试生成真实任务。
 * 单号：REQ-20261021-001
 * 方法：tasks.laneQuickCreate/createRefineBatchAndCopy。
 */
test('SC-REQ-TASK-04 AI 分析启动失败可恢复', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'accepted' }), f = await openBoard(t, boardData({ items: [a] }));
  await lane(f, 'accepted');
  f.environment.http.injectFault({ method: 'POST', path: '/api/refine/create', status: 503, body: { error: '分析任务暂不可创建' }, once: true });
  await f.page.locator('#laneQuickEntry').click();
  await expect(f.page.locator('#toast')).toContainText('分析任务暂不可创建');
  await expect(f.page.locator('#laneQuickEntry')).toBeEnabled();
  await f.page.locator('#laneQuickEntry').click();
  await expect(f.page.locator('#toast')).toContainText('提示词已复制');
  assert.equal(f.requests('POST', '/api/refine/create').length, 2);
});

/**
 * 编号：SC-REQ-TASK-05
 * 场景：全部已完善时分析禁用。
 * 输入：一个已接受且完善完成的条目。
 * 预期：显示已完善徽标且分析入口禁用。
 * 单号：REQ-20261021-001
 * 方法：app.laneQuickModel、refineStates.refineStateOf。
 */
test('SC-REQ-TASK-05 全部已完善时分析禁用', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'accepted' });
  const f = await openBoard(t, boardData({ items: [a], seed(fs) {
    fs.mkdirSync(`${BOARD_ROOT}/runtime/refine`, { recursive: true });
    fs.writeFileSync(`${BOARD_ROOT}/runtime/refine/states.json`, JSON.stringify({ version: 1, items: { [a.id]: { state: 'refined', updatedAt: '2026-10-01T08:00:00Z' } } }));
  } }));
  await lane(f, 'accepted');
  await expect(row(f, a.id).locator('.refine-badge')).toHaveText('已完善');
  await expect(f.page.locator('#laneQuickEntry')).toBeDisabled();
});

