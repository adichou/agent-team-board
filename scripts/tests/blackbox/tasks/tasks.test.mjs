// 任务批量面板（AI 开发/分析/总结/翻译）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：空态防误启动、分析/开发任务创建与提示词复制复用、
// 暂停恢复与显式终止确认、启动失败重试、全局面板搜索过滤与读取失败自动恢复。用例注释格式：
// 用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard, clipboard, BOARD_ROOT, boardData, item } from '../lite-board.mjs';

async function openTasks(t, mode, options = {}) {
  const f = await openBoard(t, options);
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator(`[data-bmode="${mode}"]`).click();
  await expect(f.page.locator('#batchDrawer')).toBeVisible();
  return f;
}

/** 场景：无候选/无任务时各模式空态提示，不能启动开发、不隐式创建任务。单号 REQ-20261025-001（来源 batch-flow.mjs#docsConverge、tasks-completion.mjs）。 单号 REQ-20260906-018（来源 impl-entry-ui.test.mjs）。 */
test('SC-TASK-01 空任务与文档任务空态', async t => {
  // 输入：空看板，依次进入 AI 开发与分析/总结/翻译模式
  const f = await openTasks(t, 'develop');
  // 预期 1：开发启动禁用并提示无已计划候选
  await expect(f.page.locator('#devStart')).toBeDisabled();
  await expect(f.page.locator('#batchDrawer')).toContainText('暂无已计划候选');
  // 预期 2：其余模式均有各自空态内容
  for (const mode of ['refine', 'summary', 'translate']) {
    await f.page.locator(`[data-bmode="${mode}"]`).click();
    await expect(f.page.locator('#batchDrawer')).not.toBeEmpty();
  }
  // 预期 3：浏览零创建请求
  for (const path of ['/api/batch/create', '/api/refine/create', '/api/build/docs-summary/start', '/api/build/docs-translate/start'])
    assert.equal(f.requests('POST', path).length, 0, '浏览空任务不能隐式创建任务');
});

/** 场景：分析任务从页面创建并复制主调度提示词；重新复制不重复建轮、候选状态不动。提示词为
 * 单一通用口径（无执行端分叉）、含实时取单指令与模型跟随主调度会话行。单号 REQ-20261025-001（来源 batch-flow.mjs#refineBatchLifecycle、task-entry-completion.mjs）。 单号 REQ-20260907-003（来源 refine-ui.test.mjs）。 单号 REQ-20260909-011（来源 agent-generic-20260909-011.test.mjs）。 单号 REQ-20260909-005（来源 model-follow-session-20260909-005.test.mjs）。 单号 REQ-20260906-002（来源 batch-ui.test.mjs）。 单号 REQ-20260913-003（来源 realtime-round-20260913-003.test.mjs）。 单号 REQ-20260908-020（来源 tasks-refine.test.mjs）。 单号 BUG-20260914-001（来源 bug-refine-done-notice-dup-20260914-001.test.mjs）。 单号 BUG-20260916-003（来源 bug-20260916-003.test.mjs）。 */
test('SC-TASK-02 创建分析任务与提示词复用', async t => {
  // 输入：两个已接受需求，分析模式点击启动
  const items = [item(1, { status: 'accepted' }), item(2, { status: 'accepted' })];
  const f = await openTasks(t, 'refine', boardData({ items }));
  await expect(f.page.locator('#refineCreate')).toBeEnabled();
  await f.page.locator('#refineCreate').click();
  // 预期 1：任务创建成功，提示词面板可见且指向真实项目根
  await expect(f.page.locator('[data-task-pane="prompt"][data-task-scope="refine"]')).toBeVisible();
  await f.page.locator('[data-task-pane="prompt"][data-task-scope="refine"]').click();
  await expect(f.page.locator('#refinePrompt')).toContainText('/mock/project');
  // 预期 1b：提示词为单一通用口径——含实时取单指令与模型跟随主调度会话行，不点名具体执行端
  await expect(f.page.locator('#refinePrompt')).toContainText('实时取单');
  await expect(f.page.locator('#refinePrompt')).toContainText('跟随主调度会话');
  const promptText = await f.page.locator('#refinePrompt').innerText();
  assert.equal(promptText.includes('codex-refine') || promptText.includes('zcode-refine'), false, '领取前缀应为单一通用口径');
  // 输入：点击重新复制
  await f.page.locator('#refineRecopy').click();
  // 预期 2：剪贴板再次取得提示词（含跟随行）；不重复创建、条目保持 accepted
  await expect.poll(() => clipboard(f)).toContain('跟随主调度会话');
  assert.equal(f.requests('POST', '/api/refine/create').length, 1, '重新复制不能重复创建');
  for (const a of items) assert.equal(JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/status/${a.id}.json`)).status, 'accepted', '启动分析不能改条目状态');
  // 预期 3：运行面板保留运行记录区（创建后任务面板非空、含当前运行信息）
  await expect(f.page.locator('#batchDrawer')).not.toBeEmpty();
});

/** 场景：分析任务暂停/恢复各写一次，终止必须显式确认（取消零请求），确认终止保留记录。单号 REQ-20261025-001（来源 batch-flow.mjs#refineBatchLifecycle、tasks-completion.mjs#abortRequiresExplicitConfirmation）。 单号 REQ-20260907-003（来源 refine-ui.test.mjs）。 单号 REQ-20260924-002（来源 req-20260924-002.test.mjs）。 */
test('SC-TASK-03 分析暂停恢复与终止确认', async t => {
  // 输入：一个已接受需求，创建分析任务后暂停再恢复
  const f = await openTasks(t, 'refine', boardData({ items: [item(1, { status: 'accepted' })] }));
  await f.page.locator('#refineCreate').click();
  await expect(f.page.locator('#refinePause')).toBeVisible();
  await f.page.locator('#refinePause').click();
  await expect(f.page.locator('#refinePause')).toContainText('恢复');
  await f.page.locator('#refinePause').click();
  await expect(f.page.locator('#refinePause')).toContainText('暂停');
  // 预期 1：暂停与恢复各写一次
  assert.equal(f.requests('POST', '/api/refine/pause').length, 2, '暂停恢复各写一次');
  // 输入：点终止但在确认框取消
  await f.page.locator('#refineAbort').click();
  await f.page.locator('.confirm-wrap').getByRole('button', { name: '取消', exact: true }).click();
  // 预期 2：取消零终止请求
  assert.equal(f.requests('POST', '/api/refine/abort').length, 0, '取消确认不能终止');
  // 输入：再次终止并确认
  await f.page.locator('#refineAbort').click();
  await f.page.locator('.confirm-wrap').getByRole('button', { name: '终止任务', exact: true }).click();
  // 预期 3：任务记录保留终止态，仅一次终止请求
  await expect(f.page.locator('#batchDrawer')).toContainText('已终止');
  assert.equal(f.requests('POST', '/api/refine/abort').length, 1, '确认后只终止一次');
});

/** 场景：开发任务真实建轮、暂停恢复、提示词复制复用；创建不改条目状态；启动按钮文案统一
 * 「启动」，模块搜索不过滤运行面板记录（提示词与计数保持）。单号 REQ-20261025-001（来源 batch-flow.mjs#devBatchLifecycle、batch-refine.mjs#batchLifecycle）。 单号 REQ-20260906-018（来源 impl-entry-ui.test.mjs）。 单号 BUG-20260909-006（来源 impl-scope.test.mjs）。 单号 REQ-20260908-026（来源 tasks-panel-26.test.mjs、tasks-retry.test.mjs）。 单号 BUG-20260910-009（来源 batch-search-filter-20260910-009.test.mjs）。 单号 REQ-20260908-026（来源 tasks-panel-26.test.mjs）。 */
test('SC-TASK-04 开发任务生命周期与提示词', async t => {
  // 输入：一个已计划需求；Git 初始提交并建立 dev 分支
  const a = item(1, { status: 'planned' });
  const f = await openTasks(t, 'develop', boardData({ items: [a], async setup(environment) {
    await environment.git.run(['init', '-b', 'main']);
    await environment.git.run(['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']);
    await environment.git.run(['branch', 'dev']);
  } }));
  // 输入：启动开发后暂停再恢复（启动按钮文案统一为「启动」）
  await expect(f.page.locator('#devStart')).toBeEnabled();
  await expect(f.page.locator('#devStart')).toHaveText('启动');
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchPause')).toBeVisible();
  await f.page.locator('#batchPause').click();
  await expect(f.page.locator('#batchPause')).toContainText('恢复');
  await f.page.locator('#batchPause').click();
  await expect(f.page.locator('#batchPause')).toContainText('暂停');
  // 输入：查看并重新复制主调度提示词（含实时取单与跟随行）
  await f.page.locator('[data-task-pane="prompt"][data-task-scope="develop"]').click();
  await expect(f.page.locator('#batchPrompt')).toContainText('/mock/project');
  await expect(f.page.locator('#batchPrompt')).toContainText('实时取单');
  await f.page.locator('#batchRecopy').click();
  await expect.poll(() => clipboard(f)).toContain('/mock/project');
  // 输入：模块搜索填入无关关键词（只影响列表/队列过滤显示）
  await f.page.locator('#searchInput').fill('无关检索词');
  await f.page.locator('#searchInput').press('Enter');
  // 预期：运行面板不受模块搜索过滤——当前提示词分区保持（记录区/概况不重建）
  await expect(f.page.locator('#batchPrompt')).toBeVisible();
  await expect(f.page.locator('#batchDrawer')).toContainText('实时取单');
  // 预期：重复制不建新轮、暂停恢复各一次、条目保持 planned
  assert.equal(f.requests('POST', '/api/batch/create').length, 1, '重复制不能建新轮');
  assert.equal(f.requests('POST', '/api/batch/pause').length, 2, '暂停恢复各一次');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/status/${a.id}.json`)).status, 'planned', '创建任务不自动认领条目');
});

/** 场景：分析任务启动失败明确报错并恢复按钮，重试从真实后端建轮。单号 REQ-20261025-001（来源 tasks-completion.mjs、batch-refine.mjs#refineLifecycle）。 单号 REQ-20260907-003（来源 refine-ui.test.mjs）。 */
test('SC-TASK-05 分析任务启动失败重试', async t => {
  // 输入：一个已接受需求；分析 create 一次 503「启动失败」
  const f = await openTasks(t, 'refine', boardData({ items: [item(1, { status: 'accepted' })] }));
  await expect(f.page.locator('#refineCreate')).toBeEnabled();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/refine/create', status: 503, body: { error: '启动失败' }, once: true });
  // 输入：第一次启动
  await f.page.locator('#refineCreate').click();
  // 预期 1：错误可见、按钮恢复
  await expect(f.page.locator('#toast')).toContainText('启动失败');
  await expect(f.page.locator('#refineCreate')).toBeEnabled();
  // 输入：重试启动
  await f.page.locator('#refineCreate').click();
  // 预期 2：真实建轮进入运行态，失败与重试各一次请求
  await expect(f.page.locator('#refinePause')).toBeVisible();
  assert.equal(f.requests('POST', '/api/refine/create').length, 2, '失败与重试各创建一次请求');
});

/** 场景：全局面板搜索只过滤已读数据（不发搜索 API）且状态汇总保留；读取失败保留旧数据并自动
 * 恢复；面板头部副标题与搜索框同排紧凑，跨项目聚合对未知类型兜底可见。单号 REQ-20261025-001（来源 tasks-completion.mjs#globalFailureKeepsPreviousDataAndRetryClearsError）。 单号 REQ-20260906-015（来源 global-search-ui.test.mjs）。 单号 REQ-20260910-003（来源 global-board-20260910-003.test.mjs）。 单号 BUG-20260911-007（来源 global-kind-fallback-20260911-007.test.mjs）。 单号 BUG-20260910-015（来源 global-panel-head-compact-20260910-015.test.mjs）。 */
test('SC-TASK-06 全局搜索筛选与读取失败恢复', async t => {
  // 输入：一个已接受需求，创建分析任务后打开全局面板
  const f = await openTasks(t, 'refine', boardData({ items: [item(1, { status: 'accepted' })] }));
  await f.page.locator('#refineCreate').click();
  await expect(f.page.locator('#refinePause')).toBeVisible();
  await f.page.locator('#btnGlobal').click();
  // 预期 1：任务行可见；头部副标题与搜索框同排（紧凑头部）
  await expect(f.page.locator('.global-task')).toHaveCount(1);
  const scopeBox = await f.page.locator('.global-panel-scope').boundingBox();
  const searchBox = await f.page.locator('#globalSearchInput').boundingBox();
  assert.ok(Math.abs(scopeBox.y - searchBox.y) < 8, `全局面板副标题与搜索框应同排：${scopeBox.y} vs ${searchBox.y}`);
  // 输入：记录状态汇总基线，搜索不存在的关键词
  const summary = (await f.page.locator('.global-summary-detail').innerText()).replace(/\s+/g, ' ').trim();
  const reads = f.requests('GET', '/api/search').length;
  await f.page.locator('#globalSearchInput').fill('不存在的任务');
  await f.page.locator('#globalSearchInput').press('Enter');
  // 预期 2：任务行隐藏、状态汇总保持、零搜索请求
  await expect(f.page.locator('.global-task')).toHaveCount(0);
  await expect(f.page.locator('.global-summary-detail')).toHaveText(summary);
  assert.equal(f.requests('GET', '/api/search').length, reads, '全局搜索应只过滤已读数据');
  // 输入：Escape 清除搜索
  await f.page.locator('#globalSearchInput').press('Escape');
  // 预期 3：任务行恢复
  await expect(f.page.locator('.global-task')).toHaveCount(1);
  // 输入：global 轮询注入一次 503
  await f.environment.http.injectFault({ method: 'GET', path: '/api/batch/global', status: 503, body: { error: '全局暂时离线' }, once: true });
  // 预期 4：失败轮保留已读任务（下一轮自动恢复）
  await expect.poll(() => f.requests('GET', '/api/batch/global').filter(r => r.response?.status === 503).length).toBe(1);
  await expect(f.page.locator('.global-task')).toHaveCount(1);
  await expect.poll(() => f.requests('GET', '/api/batch/global').at(-1)?.response?.status).toBe(200);
  await expect(f.page.locator('.global-task')).toHaveCount(1);
});

/** 场景：开发终止必须显式确认——取消零请求，确认恰一次并保留终止记录。单号 REQ-20261025-001（来源 tasks-completion.mjs#abortRequiresExplicitConfirmation）。 单号 REQ-20260924-002（来源 req-20260924-002.test.mjs）。 单号 REQ-20260906-022（来源 next-batch-entry.test.mjs）。 */
test('SC-TASK-07 开发终止取消与确认', async t => {
  // 输入：一个已计划需求；Git 初始提交与 dev 分支
  const f = await openTasks(t, 'develop', boardData({ items: [item(1, { status: 'planned' })], async setup(env) {
    await env.git.run(['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']);
    await env.git.run(['branch', 'dev']);
  } }));
  // 输入：启动开发后点终止并在确认框取消
  await expect(f.page.locator('#devStart')).toBeEnabled();
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchAbort')).toBeVisible();
  await f.page.locator('#batchAbort').click();
  await f.page.locator('.confirm-wrap').getByRole('button', { name: '取消', exact: true }).click();
  // 预期 1：取消零终止请求
  assert.equal(f.requests('POST', '/api/batch/abort').length, 0, '取消不能终止开发');
  // 输入：再次终止并确认
  await f.page.locator('#batchAbort').click();
  await f.page.locator('.confirm-wrap').getByRole('button', { name: '终止任务', exact: true }).click();
  // 预期 2：任务保留终止态，恰一次终止请求
  await expect(f.page.locator('#batchDrawer')).toContainText('已终止');
  assert.equal(f.requests('POST', '/api/batch/abort').length, 1, '确认终止一次');
});
