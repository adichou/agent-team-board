import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard, clipboard, BOARD_ROOT } from '../utils.mjs';
import { boardData, item } from '../baord-data.mjs';

async function openTasks(t, mode, options = {}) {
  const f = await openBoard(t, { backend: 'process', ...options });
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator(`[data-bmode="${mode}"]`).click();
  await expect(f.page.locator('#batchDrawer')).toBeVisible();
  return f;
}

/**
 * 编号：SC-TASK-01
 * 场景：无候选任务空态与总结翻译空态。
 * 输入：【文件】空看板。【界面】依次进入 AI 开发、分析、总结、翻译。
 * 预期：显示各自无任务/候选提示，不能启动开发，不自动创建任何任务。
 * 单号：REQ-20261025-001；来源：batch-flow.mjs#docsConverge、tasks-completion.mjs
 */
test('SC-TASK-01 空任务与文档任务空态', { timeout: 30_000 }, async t => {
  const f = await openTasks(t, 'develop');
  await expect(f.page.locator('#devStart')).toBeDisabled();
  await expect(f.page.locator('#batchDrawer')).toContainText('暂无已计划候选');
  for (const mode of ['refine', 'summary', 'translate']) {
    await f.page.locator(`[data-bmode="${mode}"]`).click();
    await expect(f.page.locator('#batchDrawer')).not.toBeEmpty();
  }
  for (const path of ['/api/batch/create', '/api/refine/create', '/api/build/docs-summary/start', '/api/build/docs-translate/start'])
    assert.equal(f.requests('POST', path).length, 0, '浏览空任务不能隐式创建任务');
});

/**
 * 编号：SC-TASK-02
 * 场景：分析任务从页面创建，复制提示词不重复建轮。
 * 输入：【文件】两个已接受需求。【界面】分析→启动→提示词→重新复制。
 * 预期：真实任务创建成功，剪贴板含项目；重复制不追加创建，候选仍已接受。
 * 单号：REQ-20261025-001；来源：batch-flow.mjs#refineBatchLifecycle、task-entry-completion.mjs
 */
test('SC-TASK-02 创建分析任务与提示词复用', { timeout: 30_000 }, async t => {
  const items = [item(1, { status: 'accepted' }), item(2, { status: 'accepted' })];
  const f = await openTasks(t, 'refine', boardData({ items }));
  await expect(f.page.locator('#refineCreate')).toBeEnabled();
  await f.page.locator('#refineCreate').click();
  await expect(f.page.locator('[data-task-pane="prompt"][data-task-scope="refine"]')).toBeVisible();
  await f.page.locator('[data-task-pane="prompt"][data-task-scope="refine"]').click();
  await expect(f.page.locator('#refinePrompt')).toContainText('/mock/project');
  await f.page.locator('#refineRecopy').click();
  await expect.poll(() => clipboard(f)).toContain('/mock/project');
  assert.equal(f.requests('POST', '/api/refine/create').length, 1, '重新复制不能重复创建');
  for (const a of items) assert.equal(JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/status/${a.id}.json`)).status, 'accepted', '启动分析不能改条目状态');
});

/**
 * 编号：SC-TASK-03
 * 场景：分析任务暂停、恢复及确认终止。
 * 输入：【文件】一个已接受需求。【界面】启动分析→暂停→恢复→终止（先取消再确认）。
 * 预期：暂停恢复请求各一次、取消终止不写；确认终止保留任务记录。
 * 单号：REQ-20261025-001；来源：batch-flow.mjs#refineBatchLifecycle、tasks-completion.mjs#abortRequiresExplicitConfirmation
 */
test('SC-TASK-03 分析暂停恢复与终止确认', { timeout: 30_000 }, async t => {
  const f = await openTasks(t, 'refine', boardData({ items: [item(1, { status: 'accepted' })] }));
  await f.page.locator('#refineCreate').click();
  await expect(f.page.locator('#refinePause')).toBeVisible();
  await f.page.locator('#refinePause').click();
  await expect(f.page.locator('#refinePause')).toContainText('恢复');
  await f.page.locator('#refinePause').click();
  await expect(f.page.locator('#refinePause')).toContainText('暂停');
  assert.equal(f.requests('POST', '/api/refine/pause').length, 2, '暂停恢复各写一次');
  await f.page.locator('#refineAbort').click();
  await f.page.locator('.confirm-wrap').getByRole('button', { name: '取消', exact: true }).click();
  assert.equal(f.requests('POST', '/api/refine/abort').length, 0, '取消确认不能终止');
  await f.page.locator('#refineAbort').click();
  await f.page.locator('.confirm-wrap').getByRole('button', { name: '终止任务', exact: true }).click();
  await expect(f.page.locator('#batchDrawer')).toContainText('已终止');
  assert.equal(f.requests('POST', '/api/refine/abort').length, 1, '确认后只终止一次');
});

/**
 * 编号：SC-TASK-04
 * 场景：开发任务建轮、暂停恢复与提示词复用。
 * 输入：【文件】一个已计划需求。【Git】main 初始提交并建立 dev。【界面】AI 开发→启动→暂停恢复→复制提示词。
 * 预期：真实建轮、暂停恢复各一次；重复制不建轮，候选保持 planned。
 * 单号：REQ-20261025-001；来源：batch-flow.mjs#devBatchLifecycle、batch-refine.mjs#batchLifecycle
 */
test('SC-TASK-04 开发任务生命周期与提示词', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'planned' });
  const f = await openTasks(t, 'develop', boardData({ items: [a], async setup(environment) {
    await environment.git.run(['init', '-b', 'main']);
    await environment.git.run(['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']);
    await environment.git.run(['branch', 'dev']);
  } }));
  await expect(f.page.locator('#devStart')).toBeEnabled();
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchPause')).toBeVisible();
  await f.page.locator('#batchPause').click();
  await expect(f.page.locator('#batchPause')).toContainText('恢复');
  await f.page.locator('#batchPause').click();
  await expect(f.page.locator('#batchPause')).toContainText('暂停');
  await f.page.locator('[data-task-pane="prompt"][data-task-scope="develop"]').click();
  await expect(f.page.locator('#batchPrompt')).toContainText('/mock/project');
  await f.page.locator('#batchRecopy').click();
  await expect.poll(() => clipboard(f)).toContain('/mock/project');
  assert.equal(f.requests('POST', '/api/batch/create').length, 1, '重复制不能建新轮');
  assert.equal(f.requests('POST', '/api/batch/pause').length, 2, '暂停恢复各一次');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/status/${a.id}.json`)).status, 'planned', '创建任务不自动认领条目');
});

/**
 * 编号：SC-TASK-05
 * 场景：任务启动失败可重试。
 * 输入：【文件】一个已接受需求；分析 create 一次 503「启动失败」。【界面】启动失败后再次启动。
 * 预期：错误可见、按钮恢复，重试从真实后端建轮。
 * 单号：REQ-20261025-001；来源：tasks-completion.mjs、batch-refine.mjs#refineLifecycle
 */
test('SC-TASK-05 分析任务启动失败重试', { timeout: 30_000 }, async t => {
  const f = await openTasks(t, 'refine', boardData({ items: [item(1, { status: 'accepted' })] }));
  await expect(f.page.locator('#refineCreate')).toBeEnabled();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/refine/create', status: 503, body: { error: '启动失败' }, once: true });
  await f.page.locator('#refineCreate').click();
  await expect(f.page.locator('#toast')).toContainText('启动失败');
  await expect(f.page.locator('#refineCreate')).toBeEnabled();
  await f.page.locator('#refineCreate').click();
  await expect(f.page.locator('#refinePause')).toBeVisible();
  assert.equal(f.requests('POST', '/api/refine/create').length, 2, '失败与重试各创建一次请求');
});

/**
 * 编号：SC-TASK-06
 * 场景：全局任务筛选搜索保留状态汇总，读取失败可自动恢复。
 * 输入：【文件】一个已接受需求。【界面】启动分析后打开全局面板，搜索不存在项并清除；GET global一次503再等待轮询。
 * 预期：搜索隐藏任务但状态汇总保留，不发送搜索API；失败保留已读任务，下一轮恢复。
 * 单号：REQ-20261025-001；来源：tasks-completion.mjs#globalFailureKeepsPreviousDataAndRetryClearsError
 */
test('SC-TASK-06 全局搜索筛选与读取失败恢复', { timeout: 30_000 }, async t => {
  const f = await openTasks(t, 'refine', boardData({ items: [item(1, { status: 'accepted' })] }));
  await f.page.locator('#refineCreate').click();
  await expect(f.page.locator('#refinePause')).toBeVisible();
  await f.page.locator('#btnGlobal').click();
  await expect(f.page.locator('.global-task')).toHaveCount(1);
  const summary = (await f.page.locator('.global-summary-detail').innerText()).replace(/\s+/g, ' ').trim();
  const reads = f.requests('GET', '/api/search').length;
  await f.page.locator('#globalSearchInput').fill('不存在的任务');
  await f.page.locator('#globalSearchInput').press('Enter');
  await expect(f.page.locator('.global-task')).toHaveCount(0);
  await expect(f.page.locator('.global-summary-detail')).toHaveText(summary);
  assert.equal(f.requests('GET', '/api/search').length, reads, '全局搜索应只过滤已读数据');
  await f.page.locator('#globalSearchInput').press('Escape');
  await expect(f.page.locator('.global-task')).toHaveCount(1);
  await f.environment.http.injectFault({ method: 'GET', path: '/api/batch/global', status: 503, body: { error: '全局暂时离线' }, once: true });
  await expect.poll(() => f.requests('GET', '/api/batch/global').filter(r => r.response?.status === 503).length).toBe(1);
  await expect(f.page.locator('.global-task')).toHaveCount(1);
  await expect.poll(() => f.requests('GET', '/api/batch/global').at(-1)?.response?.status).toBe(200);
  await expect(f.page.locator('.global-task')).toHaveCount(1);
});

/**
 * 编号：SC-TASK-07
 * 场景：开发终止必须明确确认。
 * 输入：【文件】一个已计划需求。【Git】初始提交与dev。【界面】启动开发，终止先取消后确认。
 * 预期：取消零终止请求，确认恰一次，任务保留终止记录。
 * 单号：REQ-20261025-001；来源：tasks-completion.mjs#abortRequiresExplicitConfirmation
 */
test('SC-TASK-07 开发终止取消与确认', { timeout: 30_000 }, async t => {
  const f = await openTasks(t, 'develop', boardData({ items: [item(1, { status: 'planned' })], async setup(env) {
    await env.git.run(['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']);
    await env.git.run(['branch', 'dev']);
  } }));
  await expect(f.page.locator('#devStart')).toBeEnabled();
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchAbort')).toBeVisible();
  await f.page.locator('#batchAbort').click();
  await f.page.locator('.confirm-wrap').getByRole('button', { name: '取消', exact: true }).click();
  assert.equal(f.requests('POST', '/api/batch/abort').length, 0, '取消不能终止开发');
  await f.page.locator('#batchAbort').click();
  await f.page.locator('.confirm-wrap').getByRole('button', { name: '终止任务', exact: true }).click();
  await expect(f.page.locator('#batchDrawer')).toContainText('已终止');
  assert.equal(f.requests('POST', '/api/batch/abort').length, 1, '确认终止一次');
});
