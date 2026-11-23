// 任务批量面板（AI 开发/分析/总结/翻译）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：空态防误启动、分析/开发任务创建与提示词复制复用、
// 暂停恢复与显式终止确认、启动失败重试、全局面板搜索过滤与读取失败自动恢复。用例注释格式：
// 用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import { i_commitFixtureChange } from '../../lib/atb-git-proxy.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_clipboard, i_BOARD_ROOT, i_boardData, i_item } from '../../lib/lite-board.mjs';

async function f_openTasks(t, mode, options = {}) {
  const f = await i_openBoard(t, options);
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator(`[data-bmode="${mode}"]`).click();
  await expect(f.page.locator('#batchDrawer'), "检查当前操作结果：f.page.locator('#batchDrawer')").toBeVisible();
  return f;
}

/** 场景：无候选/无任务时各模式空态提示，不能启动开发、不隐式创建任务。单号 REQ-20261025-001（来源 batch-flow.mjs#docsConverge、tasks-completion.mjs）。 单号 REQ-20260906-018（来源 impl-entry-ui.test.mjs）。 */
test('SC-TASK-01 空任务与文档任务空态', async function test_SC_TASK_01_空任务与文档任务空态(t) {
  // 输入：空看板，依次进入 AI 开发与分析/总结/翻译模式
  const f = await f_openTasks(t, 'develop');
  // 预期 1：开发启动禁用并提示无已计划候选
  await expect(f.page.locator('#devStart'), "开发启动禁用并提示无已计划候选：f.page.locator('#devStart')").toBeDisabled();
  await expect(f.page.locator('#batchDrawer'), "开发启动禁用并提示无已计划候选：f.page.locator('#batchDrawer')").toContainText('暂无已计划候选');
  // 预期 2：其余模式均有各自空态内容
  for (const mode of ['refine', 'summary', 'translate']) {
    await f.page.locator(`[data-bmode="${mode}"]`).click();
    await expect(f.page.locator('#batchDrawer'), "其余模式均有各自空态内容：f.page.locator('#batchDrawer')").not.toBeEmpty();
  }
  // 预期 3：浏览零创建请求
  for (const path of ['/api/batch/create', '/api/refine/create', '/api/build/docs-summary/start', '/api/build/docs-translate/start'])
    assert.equal(f.requests('POST', path).length, 0, '浏览空任务不能隐式创建任务');
});

/** 场景：分析任务从页面创建并复制主调度提示词；重新复制不重复建轮、候选状态不动。提示词为
 * 单一通用口径（无执行端分叉）、含实时取单指令与模型跟随主调度会话行。单号 REQ-20261025-001（来源 batch-flow.mjs#refineBatchLifecycle、task-entry-completion.mjs）。 单号 REQ-20260907-003（来源 refine-ui.test.mjs）。 单号 REQ-20260909-011（来源 agent-generic-20260909-011.test.mjs）。 单号 REQ-20260909-005（来源 model-follow-session-20260909-005.test.mjs）。 单号 REQ-20260906-002（来源 batch-ui.test.mjs）。 单号 REQ-20260913-003（来源 realtime-round-20260913-003.test.mjs）。 单号 REQ-20260908-020（来源 tasks-refine.test.mjs）。 单号 BUG-20260914-001（来源 bug-refine-done-notice-dup-20260914-001.test.mjs）。 单号 BUG-20260916-003（来源 bug-20260916-003.test.mjs）。 */
test('SC-TASK-02 创建分析任务与提示词复用', async function test_SC_TASK_02_创建分析任务与提示词复用(t) {
  // 输入：两个已接受需求，分析模式点击启动
  const items = [i_item(1, { status: 'accepted' }), i_item(2, { status: 'accepted' })];
  const f = await f_openTasks(t, 'refine', i_boardData({ items }));
  await expect(f.page.locator('#refineCreate'), "SC-TASK-02 创建分析任务与提示词复用：f.page.locator('#refineCreate')").toBeEnabled();
  await f.page.locator('#refineCreate').click();
  // 预期 1：任务创建成功，提示词面板可见且指向真实项目根
  await expect(f.page.locator('[data-task-pane="prompt"][data-task-scope="refine"]'), "任务创建成功，提示词面板可见且指向真实项目根：f.page.locator('[data-task-pane=\"prompt\"][data-task-scope=\"refine\"]')").toBeVisible();
  await f.page.locator('[data-task-pane="prompt"][data-task-scope="refine"]').click();
  await expect(f.page.locator('#refinePrompt'), "任务创建成功，提示词面板可见且指向真实项目根：f.page.locator('#refinePrompt')").toContainText('/mock/project');
  // 预期 1b：提示词为单一通用口径——含实时取单指令与模型跟随主调度会话行，不点名具体执行端
  await expect(f.page.locator('#refinePrompt'), "提示词为单一通用口径——含实时取单指令与模型跟随主调度会话行，不点名具体执行端：f.page.locator('#refinePrompt')").toContainText('实时取单');
  await expect(f.page.locator('#refinePrompt'), "提示词为单一通用口径——含实时取单指令与模型跟随主调度会话行，不点名具体执行端：f.page.locator('#refinePrompt')").toContainText('跟随主调度会话');
  const promptText = await f.page.locator('#refinePrompt').innerText();
  assert.equal(promptText.includes('codex-refine') || promptText.includes('zcode-refine'), false, '领取前缀应为单一通用口径');
  // 输入：点击重新复制
  await f.page.locator('#refineRecopy').click();
  // 预期 2：剪贴板再次取得提示词（含跟随行）；不重复创建、条目保持 accepted
  await expect.poll(() => i_clipboard(f), { message: "剪贴板再次取得提示词（含跟随行）；不重复创建、条目保持 accepted：() => t_clipboard(f)" }).toContain('跟随主调度会话');
  assert.equal(f.requests('POST', '/api/refine/create').length, 1, '重新复制不能重复创建');
  for (const a of items) assert.equal(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${a.id}.json`)).status, 'accepted', '启动分析不能改条目状态');
  // 预期 3：运行面板保留运行记录区（创建后任务面板非空、含当前运行信息）
  await expect(f.page.locator('#batchDrawer'), "运行面板保留运行记录区（创建后任务面板非空、含当前运行信息）：f.page.locator('#batchDrawer')").not.toBeEmpty();
});

/** 场景：分析任务暂停/恢复各写一次，终止必须显式确认（取消零请求），确认终止保留记录。单号 REQ-20261025-001（来源 batch-flow.mjs#refineBatchLifecycle、tasks-completion.mjs#abortRequiresExplicitConfirmation）。 单号 REQ-20260907-003（来源 refine-ui.test.mjs）。 单号 REQ-20260924-002（来源 req-20260924-002.test.mjs）。 */
test('SC-TASK-03 分析暂停恢复与终止确认', async function test_SC_TASK_03_分析暂停恢复与终止确认(t) {
  // 输入：一个已接受需求，创建分析任务后暂停再恢复
  const f = await f_openTasks(t, 'refine', i_boardData({ items: [i_item(1, { status: 'accepted' })] }));
  await f.page.locator('#refineCreate').click();
  await expect(f.page.locator('#refinePause'), "SC-TASK-03 分析暂停恢复与终止确认：f.page.locator('#refinePause')").toBeVisible();
  await f.page.locator('#refinePause').click();
  await expect(f.page.locator('#refinePause'), "SC-TASK-03 分析暂停恢复与终止确认：f.page.locator('#refinePause')").toContainText('恢复');
  await f.page.locator('#refinePause').click();
  await expect(f.page.locator('#refinePause'), "SC-TASK-03 分析暂停恢复与终止确认：f.page.locator('#refinePause')").toContainText('暂停');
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
  await expect(f.page.locator('#batchDrawer'), "任务记录保留终止态，仅一次终止请求：f.page.locator('#batchDrawer')").toContainText('已终止');
  assert.equal(f.requests('POST', '/api/refine/abort').length, 1, '确认后只终止一次');
});

/** 场景：开发任务真实建轮、暂停恢复、提示词复制复用；创建不改条目状态；启动按钮文案统一
 * 「启动」，模块搜索不过滤运行面板记录（提示词与计数保持）。单号 REQ-20261025-001（来源 batch-flow.mjs#devBatchLifecycle、batch-refine.mjs#batchLifecycle）。 单号 REQ-20260906-018（来源 impl-entry-ui.test.mjs）。 单号 BUG-20260909-006（来源 impl-scope.test.mjs）。 单号 REQ-20260908-026（来源 tasks-panel-26.test.mjs、tasks-retry.test.mjs）。 单号 BUG-20260910-009（来源 batch-search-filter-20260910-009.test.mjs）。 单号 REQ-20260908-026（来源 tasks-panel-26.test.mjs）。 */
test('SC-TASK-04 开发任务生命周期与提示词', async function test_SC_TASK_04_开发任务生命周期与提示词(t) {
  // 输入：一个已计划需求；Git 初始提交并建立 dev 分支
  const a = i_item(1, { status: 'planned' });
  const f = await f_openTasks(t, 'develop', i_boardData({ git: false, items: [a], async setup(environment) {
    await environment.git.i_run(['init', '-b', 'main']);
    i_commitFixtureChange(environment, ['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']);
    await environment.git.i_run(['branch', 'dev']);
  } }));
  // 输入：启动开发后暂停再恢复（启动按钮文案统一为「启动」）
  await expect(f.page.locator('#devStart'), "SC-TASK-04 开发任务生命周期与提示词：f.page.locator('#devStart')").toBeEnabled();
  await expect(f.page.locator('#devStart'), "SC-TASK-04 开发任务生命周期与提示词：f.page.locator('#devStart')").toHaveText('启动');
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchPause'), "SC-TASK-04 开发任务生命周期与提示词：f.page.locator('#batchPause')").toBeVisible();
  await f.page.locator('#batchPause').click();
  await expect(f.page.locator('#batchPause'), "SC-TASK-04 开发任务生命周期与提示词：f.page.locator('#batchPause')").toContainText('恢复');
  await f.page.locator('#batchPause').click();
  await expect(f.page.locator('#batchPause'), "SC-TASK-04 开发任务生命周期与提示词：f.page.locator('#batchPause')").toContainText('暂停');
  // 输入：查看并重新复制主调度提示词（含实时取单与跟随行）
  await f.page.locator('[data-task-pane="prompt"][data-task-scope="develop"]').click();
  await expect(f.page.locator('#batchPrompt'), "SC-TASK-04 开发任务生命周期与提示词：f.page.locator('#batchPrompt')").toContainText('/mock/project');
  await expect(f.page.locator('#batchPrompt'), "SC-TASK-04 开发任务生命周期与提示词：f.page.locator('#batchPrompt')").toContainText('实时取单');
  await f.page.locator('#batchRecopy').click();
  await expect.poll(() => i_clipboard(f), { message: "SC-TASK-04 开发任务生命周期与提示词：() => t_clipboard(f)" }).toContain('/mock/project');
  // 输入：模块搜索填入无关关键词（只影响列表/队列过滤显示）
  await f.page.locator('#searchInput').fill('无关检索词');
  await f.page.locator('#searchInput').press('Enter');
  // 预期 1：运行面板不受模块搜索过滤——当前提示词分区保持（记录区/概况不重建）
  await expect(f.page.locator('#batchPrompt'), "运行面板不受模块搜索过滤——当前提示词分区保持（记录区/概况不重建）：f.page.locator('#batchPrompt')").toBeVisible();
  await expect(f.page.locator('#batchDrawer'), "运行面板不受模块搜索过滤——当前提示词分区保持（记录区/概况不重建）：f.page.locator('#batchDrawer')").toContainText('实时取单');
  // 预期 2：重复制不建新轮、暂停恢复各一次、条目保持 planned
  assert.equal(f.requests('POST', '/api/batch/create').length, 1, '重复制不能建新轮');
  assert.equal(f.requests('POST', '/api/batch/pause').length, 2, '暂停恢复各一次');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${a.id}.json`)).status, 'planned', '创建任务不自动认领条目');
});

/** 场景：分析任务启动失败明确报错并恢复按钮，重试从真实后端建轮。单号 REQ-20261025-001（来源 tasks-completion.mjs、batch-refine.mjs#refineLifecycle）。 单号 REQ-20260907-003（来源 refine-ui.test.mjs）。 */
test('SC-TASK-05 分析任务启动失败重试', async function test_SC_TASK_05_分析任务启动失败重试(t) {
  // 输入：一个已接受需求；分析 create 一次 503「启动失败」
  const f = await f_openTasks(t, 'refine', i_boardData({ items: [i_item(1, { status: 'accepted' })] }));
  await expect(f.page.locator('#refineCreate'), "SC-TASK-05 分析任务启动失败重试：f.page.locator('#refineCreate')").toBeEnabled();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/refine/create', status: 503, body: { error: '启动失败' }, once: true });
  // 输入：第一次启动
  await f.page.locator('#refineCreate').click();
  // 预期 1：错误可见、按钮恢复
  await expect(f.page.locator('#toast'), "错误可见、按钮恢复：f.page.locator('#toast')").toContainText('启动失败');
  await expect(f.page.locator('#refineCreate'), "错误可见、按钮恢复：f.page.locator('#refineCreate')").toBeEnabled();
  // 输入：重试启动
  await f.page.locator('#refineCreate').click();
  // 预期 2：真实建轮进入运行态，失败与重试各一次请求
  await expect(f.page.locator('#refinePause'), "真实建轮进入运行态，失败与重试各一次请求：f.page.locator('#refinePause')").toBeVisible();
  assert.equal(f.requests('POST', '/api/refine/create').length, 2, '失败与重试各创建一次请求');
});

/** 场景：全局面板搜索只过滤已读数据（不发搜索 API）且状态汇总保留；读取失败保留旧数据并自动
 * 恢复；面板头部副标题与搜索框同排紧凑，跨项目聚合对未知类型兜底可见。单号 REQ-20261025-001（来源 tasks-completion.mjs#globalFailureKeepsPreviousDataAndRetryClearsError）。 单号 REQ-20260906-015（来源 global-search-ui.test.mjs）。 单号 REQ-20260910-003（来源 global-board-20260910-003.test.mjs）。 单号 BUG-20260911-007（来源 global-kind-fallback-20260911-007.test.mjs）。 单号 BUG-20260910-015（来源 global-panel-head-compact-20260910-015.test.mjs）。 */
test('SC-TASK-06 全局搜索筛选与读取失败恢复', async function test_SC_TASK_06_全局搜索筛选与读取失败恢复(t) {
  // 输入：一个已接受需求，创建分析任务后打开全局面板
  const f = await f_openTasks(t, 'refine', i_boardData({ items: [i_item(1, { status: 'accepted' })] }));
  await f.page.locator('#refineCreate').click();
  await expect(f.page.locator('#refinePause'), "SC-TASK-06 全局搜索筛选与读取失败恢复：f.page.locator('#refinePause')").toBeVisible();
  await f.page.locator('#btnGlobal').click();
  // 预期 1：任务行可见；头部副标题与搜索框同排（紧凑头部）
  await expect(f.page.locator('.global-task'), "任务行可见；头部副标题与搜索框同排（紧凑头部）：f.page.locator('.global-task')").toHaveCount(1);
  await expect(f.page.locator('.global-filters [data-gfilter]').filter({ hasText: /^(全部|执行中|待启动|已暂停|待核对)$/ }), "任务行可见；头部副标题与搜索框同排（紧凑头部）：f.page.locator('.global-filters [data-gfilter]').filter({ hasText: /^(全部|执行中|待启动|已暂停|待核对)$/ })").toHaveCount(5);
  await expect(f.page.locator('.global-filters [data-gfilter="all"]').first(), "任务行可见；头部副标题与搜索框同排（紧凑头部）：f.page.locator('.global-filters [data-gfilter=\"all\"]').first()").toHaveClass(/active/);
  const scopeBox = await f.page.locator('.global-panel-scope').boundingBox();
  const searchBox = await f.page.locator('#globalSearchInput').boundingBox();
  assert.ok(Math.abs(scopeBox.y - searchBox.y) < 8, `全局面板副标题与搜索框应同排：${scopeBox.y} vs ${searchBox.y}`);
  // 输入：记录状态汇总基线，搜索不存在的关键词
  const summary = (await f.page.locator('.global-summary-detail').innerText()).replace(/\s+/g, ' ').trim();
  const reads = f.requests('GET', '/api/search').length;
  await f.page.locator('#globalSearchInput').fill('不存在的任务');
  await f.page.locator('#globalSearchInput').press('Enter');
  // 预期 2：任务行隐藏、状态汇总保持、零搜索请求
  await expect(f.page.locator('.global-task'), "任务行隐藏、状态汇总保持、零搜索请求：f.page.locator('.global-task')").toHaveCount(0);
  await expect(f.page.locator('.global-summary-detail'), "任务行隐藏、状态汇总保持、零搜索请求：f.page.locator('.global-summary-detail')").toHaveText(summary);
  assert.equal(f.requests('GET', '/api/search').length, reads, '全局搜索应只过滤已读数据');
  // 输入：Escape 清除搜索
  await f.page.locator('#globalSearchInput').press('Escape');
  // 预期 3：任务行恢复
  await expect(f.page.locator('.global-task'), "任务行恢复：f.page.locator('.global-task')").toHaveCount(1);
  // 输入：global 轮询注入一次 503
  await f.environment.http.injectFault({ method: 'GET', path: '/api/batch/global', status: 503, body: { error: '全局暂时离线' }, once: true });
  // 预期 4：失败轮保留已读任务（下一轮自动恢复）
  await expect.poll(() => f.requests('GET', '/api/batch/global').filter(r => r.response?.status === 503).length, { message: "失败轮保留已读任务（下一轮自动恢复）：() => f.requests('GET', '/api/batch/global').filter(r => r.response?.status === 503).length" }).toBe(1);
  await expect(f.page.locator('.global-task'), "失败轮保留已读任务（下一轮自动恢复）：f.page.locator('.global-task')").toHaveCount(1);
  await expect.poll(() => f.requests('GET', '/api/batch/global').at(-1)?.response?.status, { message: "失败轮保留已读任务（下一轮自动恢复）：() => f.requests('GET', '/api/batch/global').at(-1)?.response?.status" }).toBe(200);
  await expect(f.page.locator('.global-task'), "失败轮保留已读任务（下一轮自动恢复）：f.page.locator('.global-task')").toHaveCount(1);
});

/** 场景：开发终止必须显式确认——取消零请求，确认恰一次并保留终止记录。单号 REQ-20261025-001（来源 tasks-completion.mjs#abortRequiresExplicitConfirmation）。 单号 REQ-20260924-002（来源 req-20260924-002.test.mjs）。 单号 REQ-20260906-022（来源 next-batch-entry.test.mjs）。 */
test('SC-TASK-07 开发终止取消与确认', async function test_SC_TASK_07_开发终止取消与确认(t) {
  // 输入：一个已计划需求；Git 初始提交与 dev 分支
  const f = await f_openTasks(t, 'develop', i_boardData({ items: [i_item(1, { status: 'planned' })], async setup(env) {
    i_commitFixtureChange(env, ['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']);
    await env.git.i_run(['branch', 'dev']);
  } }));
  // 输入：启动开发后点终止并在确认框取消
  await expect(f.page.locator('#devStart'), "SC-TASK-07 开发终止取消与确认：f.page.locator('#devStart')").toBeEnabled();
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchAbort'), "SC-TASK-07 开发终止取消与确认：f.page.locator('#batchAbort')").toBeVisible();
  await f.page.locator('#batchAbort').click();
  await f.page.locator('.confirm-wrap').getByRole('button', { name: '取消', exact: true }).click();
  // 预期 1：取消零终止请求
  assert.equal(f.requests('POST', '/api/batch/abort').length, 0, '取消不能终止开发');
  // 输入：再次终止并确认
  await f.page.locator('#batchAbort').click();
  await f.page.locator('.confirm-wrap').getByRole('button', { name: '终止任务', exact: true }).click();
  // 预期 2：任务保留终止态，恰一次终止请求
  await expect(f.page.locator('#batchDrawer'), "任务保留终止态，恰一次终止请求：f.page.locator('#batchDrawer')").toContainText('已终止');
  assert.equal(f.requests('POST', '/api/batch/abort').length, 1, '确认终止一次');
});

/** 场景：头部「去新建 XX 会话」入口状态机——探测期间显示正在检测；lite 卷内无宿主 app 时
 * 两链接禁用并带「（未检测到）」可见说明与宿主缺位 title；探测失败显示检测失败说明与「重新
 * 检测」入口（不写未检测到/未安装），重试后刷出链接态；探测到宿主（卷内种子 /Applications）
 * 时链接可用，深链 href 指向当前项目且 title 含项目路径；入口在一级页签旁、非页签样式。
 * 单号 BUG-20260910-005（来源 session-entry-20260910-005.test.mjs）。 单号 REQ-20260910-002（来源 workspace-entry-20260910-002.test.mjs）。 */
test('SC-TASK-10 会话入口状态机与深链形态', async function test_SC_TASK_10_会话入口状态机与深链形态(t) {
  // 输入：空看板；工作区探测响应被闸门挂起后打开任务模块
  const f = await f_openTasks(t, 'develop'), gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: '/api/workspace/apps', phase: 'response', wait: gate.promise, once: true });
  await f.page.reload();
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator(`[data-bmode="develop"]`).click();
  // 预期 1：探测期间头部显示正在检测，不渲染会话链接也不写未检测到
  const head = f.page.locator('#batchDrawer .ws-entry');
  await expect(head, "探测期间头部显示正在检测，不渲染会话链接也不写未检测到：head").toContainText('正在检测');
  await expect(head, "探测期间头部显示正在检测，不渲染会话链接也不写未检测到：head").not.toContainText('未检测到');
  await expect(head.locator('[data-new-session]'), "探测期间头部显示正在检测，不渲染会话链接也不写未检测到：head.locator('[data-new-session]')").toHaveCount(0);
  // 输入：放行探测（lite 卷内无宿主 app → 两端均未检测到）
  gate.resolve();
  // 预期 2：两链接禁用态——「（未检测到）」可见说明、title 指明宿主缺位与非默认路径余地、无 href
  const zc = head.locator('[data-new-session="zcode"]'), cx = head.locator('[data-new-session="codex"]');
  await expect(zc, "两链接禁用态——「（未检测到）」可见说明、title 指明宿主缺位与非默认路径余地、无 href：zc").toHaveText('去新建 Zcode 会话（未检测到）');
  await expect(cx, "两链接禁用态——「（未检测到）」可见说明、title 指明宿主缺位与非默认路径余地、无 href：cx").toHaveText('去新建 Codex 会话（未检测到）');
  await expect(zc, "两链接禁用态——「（未检测到）」可见说明、title 指明宿主缺位与非默认路径余地、无 href：zc").toHaveAttribute('aria-disabled', 'true');
  await expect(zc, "两链接禁用态——「（未检测到）」可见说明、title 指明宿主缺位与非默认路径余地、无 href：zc").toHaveAttribute('title', /未检测到 ZCode\.app/);
  await expect(cx, "两链接禁用态——「（未检测到）」可见说明、title 指明宿主缺位与非默认路径余地、无 href：cx").toHaveAttribute('title', /未检测到 ChatGPT\.app.*非默认路径/);
  assert.equal(await zc.getAttribute('href'), null, '禁用态不提供深链 href');
  // 输入：注入探测故障后刷新（探测失败态）
  await f.environment.http.injectFault({ method: 'GET', path: '/api/workspace/apps', status: 503, body: { error: '探测故障' }, once: true });
  await f.page.reload();
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator(`[data-bmode="develop"]`).click();
  // 预期 3：失败态显示检测失败说明 + 「重新检测」入口 + 手动新建指引，不得写成未检测到/未安装
  const head2 = f.page.locator('#batchDrawer .ws-entry');
  await expect(head2, "失败态显示检测失败说明 + 「重新检测」入口 + 手动新建指引，不得写成未检测到/未安装：head2").toContainText('检测失败');
  await expect(head2, "失败态显示检测失败说明 + 「重新检测」入口 + 手动新建指引，不得写成未检测到/未安装：head2").toContainText('重新检测');
  await expect(head2, "失败态显示检测失败说明 + 「重新检测」入口 + 手动新建指引，不得写成未检测到/未安装：head2").toContainText('手动新建会话');
  await expect(head2, "失败态显示检测失败说明 + 「重新检测」入口 + 手动新建指引，不得写成未检测到/未安装：head2").not.toContainText('未检测到');
  // 输入：清除故障后点击「重新检测」（force 重探）
  await head2.locator('[data-ws-retry]').click();
  // 预期 4：重试成功后刷出链接态（宿主仍缺位 → 禁用说明），失败说明消失
  await expect(head2.locator('[data-new-session="zcode"]'), "重试成功后刷出链接态（宿主仍缺位 → 禁用说明），失败说明消失：head2.locator('[data-new-session=\"zcode\"]')").toHaveText('去新建 Zcode 会话（未检测到）');
  await expect(head2, "重试成功后刷出链接态（宿主仍缺位 → 禁用说明），失败说明消失：head2").not.toContainText('检测失败');
  // 输入：宿主 app 检测到（卷内种子 /Applications 两宿主）整页重载
  await f.environment.fs.writeTextFile('/Applications/ZCode.app/board', '1');
  await f.environment.fs.writeTextFile('/Applications/ChatGPT.app/board', '1');
  await f.page.reload();
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator(`[data-bmode="develop"]`).click();
  // 预期 5：检测到宿主后链接可用——深链 href 指向当前项目（路径全量编码）、title 含项目路径、无未检测到说明
  const head3 = f.page.locator('#batchDrawer .ws-entry');
  await expect(head3.locator('[data-new-session="zcode"]'), "检测到宿主后链接可用——深链 href 指向当前项目（路径全量编码）、title 含项目路径、无未检测到说明：head3.locator('[data-new-session=\"zcode\"]')").toHaveAttribute('href', 'zcode://workspace/open?path=%2Fmock%2Fproject');
  await expect(head3.locator('[data-new-session="codex"]'), "检测到宿主后链接可用——深链 href 指向当前项目（路径全量编码）、title 含项目路径、无未检测到说明：head3.locator('[data-new-session=\"codex\"]')").toHaveAttribute('href', 'codex://threads/new?path=%2Fmock%2Fproject');
  await expect(head3.locator('[data-new-session="zcode"]'), "检测到宿主后链接可用——深链 href 指向当前项目（路径全量编码）、title 含项目路径、无未检测到说明：head3.locator('[data-new-session=\"zcode\"]')").toHaveAttribute('title', /\/mock\/project/);
  await expect(head3.locator('[data-new-session="codex"]'), "检测到宿主后链接可用——深链 href 指向当前项目（路径全量编码）、title 含项目路径、无未检测到说明：head3.locator('[data-new-session=\"codex\"]')").toHaveAttribute('title', /不会自动发送/);
  await expect(head3, "检测到宿主后链接可用——深链 href 指向当前项目（路径全量编码）、title 含项目路径、无未检测到说明：head3").not.toContainText('未检测到');
  // 预期 6：入口位置与形态——在头部一级页签之后、先于内容分区，链接不带页签样式类
  const drawerHtml = await f.page.locator('#batchDrawer').innerHTML();
  assert.ok(drawerHtml.indexOf('batch-modes') < drawerHtml.indexOf('ws-entry'), '入口应在一级页签之后');
  assert.ok(drawerHtml.indexOf('ws-entry') < drawerHtml.indexOf('batch-create'), '入口在头部（先于启动区/内容分区）');
  assert.equal(await head3.locator('a.ws-entry-link.tab').count(), 0, '链接不得使用页签样式类');
});

/** 场景：会话入口点击先复制当前面板最新主调度提示词再跳深链——面板无任务时提示先创建任务且
 * 不复制；分析任务取材自面板（零提示词接口请求、不重复建轮）；开发面板经 /api/batch/prompt
 * 恰一次取材；取材失败不静默（toast 给失败原因与「重新复制」指引、不谎称已复制、页面不被深链
 * 掳走）。 单号 REQ-20260911-008（来源 session-entry-copy-20260911-008.test.mjs）。 单号 REQ-20260910-002（来源 workspace-entry-20260910-002.test.mjs）。 */
test('SC-TASK-11 会话入口点击取材复制与失败反馈', async function test_SC_TASK_11_会话入口点击取材复制与失败反馈(t) {
  // 输入：宿主检测到（种子 /Applications）+ 已接受需求（分析取材）与已计划需求（开发取材），
  // 停在 AI 分析启动态（尚未创建任务）
  const f = await f_openTasks(t, 'refine', i_boardData({ items: [i_item(1, { status: 'accepted' }), i_item(2, { status: 'planned' })], seed(fs) {
    fs.writeFileSync('/Applications/ZCode.app/board', '1');
    fs.writeFileSync('/Applications/ChatGPT.app/board', '1');
  } }));
  await expect(f.page.locator('#refineCreate'), "SC-TASK-11 会话入口点击取材复制与失败反馈：f.page.locator('#refineCreate')").toBeEnabled();
  // 输入：未创建任务时点击「去新建 Codex 会话」
  await f.page.locator('[data-new-session="codex"]').click();
  // 预期 1：无任务提示词不复制——toast 提示先创建任务且仍请求打开；零取材请求
  await expect(f.page.locator('#toast'), "无任务提示词不复制——toast 提示先创建任务且仍请求打开；零取材请求：f.page.locator('#toast')").toContainText('当前面板暂无任务提示词');
  await expect(f.page.locator('#toast'), "无任务提示词不复制——toast 提示先创建任务且仍请求打开；零取材请求：f.page.locator('#toast')").toContainText('请先创建任务');
  await expect(f.page.locator('#toast'), "无任务提示词不复制——toast 提示先创建任务且仍请求打开；零取材请求：f.page.locator('#toast')").toContainText('已请求打开');
  assert.equal(f.requests('GET', '/api/batch/prompt').length, 0, '空面板不得请求提示词接口');
  // 输入：创建分析任务后点击「去新建 Zcode 会话」
  await f.page.locator('#refineCreate').click();
  await expect(f.page.locator('[data-task-pane="prompt"][data-task-scope="refine"]'), "无任务提示词不复制——toast 提示先创建任务且仍请求打开；零取材请求：f.page.locator('[data-task-pane=\"prompt\"][data-task-scope=\"refine\"]')").toBeVisible();
  await f.page.locator('[data-new-session="zcode"]').click();
  // 预期 2：剪贴板先取得分析面板提示词原文（实时取单指令 + 项目根），toast 明确已复制并请求打开
  await expect.poll(() => i_clipboard(f), { message: "剪贴板先取得分析面板提示词原文（实时取单指令 + 项目根），toast 明确已复制并请求打开：() => t_clipboard(f)" }).toContain('实时取单');
  await expect.poll(() => i_clipboard(f), { message: "剪贴板先取得分析面板提示词原文（实时取单指令 + 项目根），toast 明确已复制并请求打开：() => t_clipboard(f)" }).toContain('/mock/project');
  await expect(f.page.locator('#toast'), "剪贴板先取得分析面板提示词原文（实时取单指令 + 项目根），toast 明确已复制并请求打开：f.page.locator('#toast')").toContainText('已复制提示词并请求打开 Zcode');
  // 预期 3：分析取材不走提示词接口，点击不重复建轮
  assert.equal(f.requests('GET', '/api/batch/prompt').length, 0, '分析面板不得请求 /api/batch/prompt');
  assert.equal(f.requests('POST', '/api/refine/create').length, 1, '点击会话入口不得重复创建任务');
  // 输入：Git dev 分支后切 AI 开发并启动开发任务，点击「去新建 Codex 会话」
  i_commitFixtureChange(f.environment, ['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']);
  await f.environment.git.i_run(['branch', 'dev']);
  await f.page.locator('[data-bmode="develop"]').click();
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchPause'), "分析取材不走提示词接口，点击不重复建轮：f.page.locator('#batchPause')").toBeVisible();
  const promptReads = f.requests('GET', '/api/batch/prompt').length;
  await f.page.locator('[data-new-session="codex"]').click();
  // 预期 4：开发取材经 /api/batch/prompt 恰一次，剪贴板取得开发提示词（项目根口径），toast 指向 Codex
  await expect.poll(() => f.requests('GET', '/api/batch/prompt').length, { message: "开发取材经 /api/batch/prompt 恰一次，剪贴板取得开发提示词（项目根口径），toast 指向 Codex：() => f.requests('GET', '/api/batch/prompt').length" }).toBe(promptReads + 1);
  await expect.poll(() => i_clipboard(f), { message: "开发取材经 /api/batch/prompt 恰一次，剪贴板取得开发提示词（项目根口径），toast 指向 Codex：() => t_clipboard(f)" }).toContain('/mock/project');
  await expect(f.page.locator('#toast'), "开发取材经 /api/batch/prompt 恰一次，剪贴板取得开发提示词（项目根口径），toast 指向 Codex：f.page.locator('#toast')").toContainText('已复制提示词并请求打开 Codex');
  // 输入：注入提示词接口一次 503 后再次点击
  await f.environment.http.injectFault({ method: 'GET', path: '/api/batch/prompt', status: 503, body: { error: '服务暂不可用' }, once: true });
  await f.page.locator('[data-new-session="zcode"]').click();
  // 预期 5：取材失败不静默——toast 含失败原因、「已请求打开」与「重新复制」指引，不谎称已复制
  await expect(f.page.locator('#toast'), "取材失败不静默——toast 含失败原因、「已请求打开」与「重新复制」指引，不谎称已复制：f.page.locator('#toast')").toContainText('提示词获取失败（服务暂不可用）');
  await expect(f.page.locator('#toast'), "取材失败不静默——toast 含失败原因、「已请求打开」与「重新复制」指引，不谎称已复制：f.page.locator('#toast')").toContainText('已请求打开');
  await expect(f.page.locator('#toast'), "取材失败不静默——toast 含失败原因、「已请求打开」与「重新复制」指引，不谎称已复制：f.page.locator('#toast')").toContainText('重新复制');
  await expect(f.page.locator('#toast'), "取材失败不静默——toast 含失败原因、「已请求打开」与「重新复制」指引，不谎称已复制：f.page.locator('#toast')").not.toContainText('已复制提示词');
  // 预期 6：失败后页面仍可操作（深链尝试不掳走页面），开发面板暂停按钮仍在
  await expect(f.page.locator('#batchPause'), "失败后页面仍可操作（深链尝试不掳走页面），开发面板暂停按钮仍在：f.page.locator('#batchPause')").toBeVisible();
});

/** 场景：任务二级页签——运行态四分区页签（概况/队列/提示词/记录）默认概况显示，点击切换
 * 纯前端零请求且开发/完善两面板独立记忆；启动态不渲染二级页签行；一级页签独立保留且不混入
 * 二级页签；提示词分区只承载提示词与复制入口（无会话入口残留）。
 * 单号 REQ-20260909-008（来源 tasks-tabs-20260909-008.test.mjs）。 单号 REQ-20260910-002（来源 workspace-entry-20260910-002.test.mjs）。 单号 BUG-20260910-005（来源 session-entry-20260910-005.test.mjs）。 */
test('SC-TASK-12 任务二级页签分组与独立记忆', async function test_SC_TASK_12_任务二级页签分组与独立记忆(t) {
  // 输入：已接受需求创建分析任务（完善面板运行态）+ 已计划需求（开发面板运行态）
  const f = await f_openTasks(t, 'refine', i_boardData({ items: [i_item(1, { status: 'accepted' }), i_item(2, { status: 'planned' })] }));
  await f.page.locator('#refineCreate').click();
  await expect(f.page.locator('#refinePause'), "SC-TASK-12 任务二级页签分组与独立记忆：f.page.locator('#refinePause')").toBeVisible();
  // 预期 1：四枚二级页签齐全且顺序固定，默认仅「概况」选中，其余分区隐藏
  const subtabs = f.page.locator('.task-subtabs .task-pane-tab');
  await expect(subtabs, "四枚二级页签齐全且顺序固定，默认仅「概况」选中，其余分区隐藏：subtabs").toHaveText(['概况', '队列', '提示词', '记录']);
  await expect(subtabs.nth(0), "四枚二级页签齐全且顺序固定，默认仅「概况」选中，其余分区隐藏：subtabs.nth(0)").toHaveAttribute('aria-selected', 'true');
  // 分区选择器：分区节为 data-pane/data-pane-scope（页签按钮才是 data-task-pane/data-task-scope）
  const paneOf = (scope, key) => f.page.locator(`[data-pane="${key}"][data-pane-scope="${scope}"]`);
  await expect(paneOf('refine', 'overview'), "四枚二级页签齐全且顺序固定，默认仅「概况」选中，其余分区隐藏：paneOf('refine', 'overview')").toBeVisible();
  await expect(paneOf('refine', 'queue'), "四枚二级页签齐全且顺序固定，默认仅「概况」选中，其余分区隐藏：paneOf('refine', 'queue')").toBeHidden();
  await expect(paneOf('refine', 'records'), "四枚二级页签齐全且顺序固定，默认仅「概况」选中，其余分区隐藏：paneOf('refine', 'records')").toBeHidden();
  // 输入：等一轮面板轮询落定（下一轮约 2s 后），随即切到「记录」并断言零请求
  const refineReads = () => f.requests('GET', '/api/refine/current').length;
  await expect.poll(() => refineReads(), { timeout: 8000 , message: "四枚二级页签齐全且顺序固定，默认仅「概况」选中，其余分区隐藏：() => refineReads()"}).toBeGreaterThan(0);
  const reads = refineReads();
  await subtabs.nth(3).click();
  // 预期 2：切页签零请求（纯前端），记录分区显示、概况隐藏
  await expect(paneOf('refine', 'records'), "切页签零请求（纯前端），记录分区显示、概况隐藏：paneOf('refine', 'records')").toBeVisible();
  await expect(paneOf('refine', 'overview'), "切页签零请求（纯前端），记录分区显示、概况隐藏：paneOf('refine', 'overview')").toBeHidden();
  assert.equal(refineReads(), reads, '二级页签切换不得发起请求');
  // 输入：Git dev 分支 + 已计划需求，切 AI 开发启动任务
  i_commitFixtureChange(f.environment, ['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']);
  await f.environment.git.i_run(['branch', 'dev']);
  await f.page.locator('[data-bmode="develop"]').click();
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchPause'), "切页签零请求（纯前端），记录分区显示、概况隐藏：f.page.locator('#batchPause')").toBeVisible();
  // 预期 3：开发面板按自己的记忆默认概况（不继承完善面板的「记录」）
  await expect(paneOf('develop', 'overview'), "开发面板按自己的记忆默认概况（不继承完善面板的「记录」）：paneOf('develop', 'overview')").toBeVisible();
  await expect(paneOf('develop', 'records'), "开发面板按自己的记忆默认概况（不继承完善面板的「记录」）：paneOf('develop', 'records')").toBeHidden();
  // 输入：开发面板切到「提示词」
  await f.page.locator('.task-subtabs .task-pane-tab', { hasText: '提示词' }).click();
  // 预期 4：提示词分区归组——提示词全文与复制入口在分区，会话入口不在提示词分区（已迁头部）
  const promptPane = paneOf('develop', 'prompt');
  await expect(promptPane.locator('#batchPrompt'), "提示词分区归组——提示词全文与复制入口在分区，会话入口不在提示词分区（已迁头部）：promptPane.locator('#batchPrompt')").toBeVisible();
  await expect(promptPane.locator('#batchRecopy'), "提示词分区归组——提示词全文与复制入口在分区，会话入口不在提示词分区（已迁头部）：promptPane.locator('#batchRecopy')").toBeVisible();
  await expect(promptPane.locator('[data-new-session]'), "提示词分区归组——提示词全文与复制入口在分区，会话入口不在提示词分区（已迁头部）：promptPane.locator('[data-new-session]')").toHaveCount(0);
  // 输入：切回 AI 分析
  await f.page.locator('[data-bmode="refine"]').click();
  // 预期 5：两面板页签记忆相互独立——完善面板保持自己的「记录」记忆（不被开发侧切换重置）
  await expect(paneOf('refine', 'records'), "两面板页签记忆相互独立——完善面板保持自己的「记录」记忆（不被开发侧切换重置）：paneOf('refine', 'records')").toBeVisible();
  await expect(paneOf('refine', 'overview'), "两面板页签记忆相互独立——完善面板保持自己的「记录」记忆（不被开发侧切换重置）：paneOf('refine', 'overview')").toBeHidden();
  // 输入：空看板重新打开任务模块（启动态）
  const f2 = await f_openTasks(t, 'develop');
  // 预期 6：启动态不渲染二级页签行（保持启动区 + 队列单屏）
  await expect(f2.page.locator('#batchDrawer .task-subtabs'), "启动态不渲染二级页签行（保持启动区 + 队列单屏）：f2.page.locator('#batchDrawer .task-subtabs')").toHaveCount(0);
  await expect(f2.page.locator('#batchDrawer .task-pane'), "启动态不渲染二级页签行（保持启动区 + 队列单屏）：f2.page.locator('#batchDrawer .task-pane')").toHaveCount(0);
  // 预期 7：一级页签「AI 分析 / AI 开发」独立保留（二级页签不混入一级页签行）
  const modesNav = f2.page.locator('#batchDrawer nav.tabs.batch-modes');
  await expect(modesNav.locator('[data-bmode="refine"]'), "一级页签「AI 分析 / AI 开发」独立保留（二级页签不混入一级页签行）：modesNav.locator('[data-bmode=\"refine\"]')").toBeVisible();
  await expect(modesNav.locator('[data-bmode="develop"]'), "一级页签「AI 分析 / AI 开发」独立保留（二级页签不混入一级页签行）：modesNav.locator('[data-bmode=\"develop\"]')").toBeVisible();
  await expect(modesNav.locator('[data-task-pane]'), "一级页签「AI 分析 / AI 开发」独立保留（二级页签不混入一级页签行）：modesNav.locator('[data-task-pane]')").toHaveCount(0);
});

/**
 * 场景：开发启动预览只列未认领的已计划条目（已认领条目不入启动队列）；离开任务模块后
 * 不再读取确认清单。
 * 输入：【文件】已计划未认领 REQ-A 与已计划但已被 codex 认领的 REQ-B。【界面】打开 AI 开发
 * 看启动预览行，随后切回需求模块并等一轮轮询周期。
 * 预期：预览行含 A 不含 B；离开任务模块后确认清单读取计数不增。
 * 单号 REQ-20261031-004（来源 app-boundary-completion.mjs#selectionPreviewAndAttributionRules 预览段、navigationAndVisibilityRules 面板关闭段）。
 */
test('SC-TASK-13 启动预览排除已认领与离开面板零确认读', async function test_SC_TASK_13_启动预览排除已认领与离开面板零确认读(t) {
  const a = i_item(1, { status: 'planned' });
  const claimed = i_item(2, { status: 'planned', owner: 'codex' });
  const f = await f_openTasks(t, 'develop', i_boardData({ items: [a, claimed, i_item(3, { status: 'planned', createdAt: '2026-09-01T08:00:00.000Z' })] }));
  // 预期 1：启动预览只列未认领条目，且按最旧优先排序
  const older = i_item(3, { status: 'planned', createdAt: '2026-09-01T08:00:00.000Z' });
  const bar = f.page.locator('.dev-start');
  await expect(bar, "启动预览只列未认领条目，且按最旧优先排序：bar").toContainText(a.id);
  await expect(bar, "启动预览只列未认领条目，且按最旧优先排序：bar").not.toContainText(claimed.id);
  const text = await bar.innerText();
  assert.ok(text.indexOf(older.id) >= 0 && text.indexOf(older.id) < text.indexOf(a.id), '预览应最旧优先');
  // 输入：模块搜索填入与条目无关的关键词
  await f.page.locator('#searchInput').fill('无关启动词');
  await f.page.locator('#searchInput').press('Enter');
  // 预期 1b：搜索不缩小启动集合（预览仍列全部未认领候选）
  await expect(bar, "搜索不缩小启动集合（预览仍列全部未认领候选）：bar").toContainText(a.id);
  await expect(bar, "搜索不缩小启动集合（预览仍列全部未认领候选）：bar").toContainText(older.id);
  // 输入：等一轮面板轮询落定（确认清单至少读取过一次），再切回需求模块
  await expect.poll(() => f.requests('GET', '/api/confirms').length, { timeout: 8_000 , message: "搜索不缩小启动集合（预览仍列全部未认领候选）：() => f.requests('GET', '/api/confirms').length"}).toBeGreaterThan(0);
  await f.page.locator('[data-view="status"]').first().click();
  // 预期 2：离开任务模块后，以全局 /api/board 轮询推进为可观察时钟，确认清单读取停增
  const boardPolls = () => f.requests('GET', '/api/board').length;
  await expect.poll(boardPolls, { timeout: 10_000 , message: "离开任务模块后，以全局 /api/board 轮询推进为可观察时钟，确认清单读取停增：boardPolls"}).toBeGreaterThan(0);
  const pollsMid = boardPolls();
  const confirms = f.requests('GET', '/api/confirms').length;
  await expect.poll(boardPolls, { timeout: 10_000 , message: "离开任务模块后，以全局 /api/board 轮询推进为可观察时钟，确认清单读取停增：boardPolls"}).toBeGreaterThan(pollsMid);
  assert.equal(f.requests('GET', '/api/confirms').length, confirms, '任务面板关闭后不得继续读取确认清单');
});

/**
 * 场景：终态分析批次不再显示等待——已结束批次面板显示「本轮已结束」且下一条不可取；
 * 终止态文案（任务已终止）已由 SC-TASK-03 确认终止路径覆盖。
 * 输入：【文件】已结束（finished）的分析批次账本与空候选。【界面】打开 AI 分析面板。
 * 预期：面板显示本轮已结束；无等待中的当前条目提示。
 * 单号 REQ-20261031-004（来源 app-rules-completion.mjs#terminalRefineNeverShowsWaiting 终态段）。
 */
test('SC-TASK-14 已结束分析批次显示本轮已结束', async function test_SC_TASK_14_已结束分析批次显示本轮已结束(t) {
  // 输入：【文件】已结束（finished）的分析批次账本与空候选。【界面】打开 AI 分析面板。
  const f = await f_openTasks(t, 'refine', i_boardData({ seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/refine/batches/RFB-20261101-900`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/refine/batches/RFB-20261101-900/batch.json`, JSON.stringify({ version: 1, batchId: 'RFB-20261101-900', kind: 'refine', mode: 'subagent', agent: 'subagent', projectRoot: '/mock/project', status: 'finished', currentRunId: null, activeRunIds: [], candidates: [], createdAt: '2026-11-01T03:00:00.000Z', lastActivityAt: '2026-11-01T03:30:00.000Z', prompt: '提示词' }));
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/refine/states.json`, JSON.stringify({ version: 1, items: {} }));
  } }));
  // 预期 1：面板显示本轮已结束（不显示等待中条目）
  await expect(f.page.locator('#batchDrawer'), "面板显示本轮已结束（不显示等待中条目）：f.page.locator('#batchDrawer')").toContainText('本轮已结束', { timeout: 10_000 });
  await expect(f.page.locator('#batchDrawer'), "面板显示本轮已结束（不显示等待中条目）：f.page.locator('#batchDrawer')").not.toContainText('完善中');
});

/**
 * 场景：开发任务记录显示未知取消类型的兜底标签、首次和第二次执行次数，并正确限制重试。
 * 输入：【文件】已结束开发批次，取消条目首次blocked且cancelled.kind=custom；另一条目有两次failed/blocked执行，运行账本均不写attempt字段。
 * 【界面】进入任务的AI开发记录页，切换概况后回记录，再关闭重开复读。
 * 预期：取消行显示“已取消”和“第1次”且无重新执行；未取消行显示“第2次”且可重新执行；复读不改运行账本、不发送写请求。
 * 单号：REQ-20261031-004；来源app-boundary-completion.mjs#timelineAndAttemptRulesPreserveInputs执行记录段。
 */
test('SC-TASK-15 执行次数与取消记录重试资格', async function test_SC_TASK_15_执行次数与取消记录重试资格(t) {
  // 输入：【文件】已结束开发批次，取消条目首次blocked且cancelled.kind=custom；另一条目有两次failed/blocked执行，运行账本均不写attempt字段。  【界面】进入任务的AI开发记录页，切换概况后回记录，…
  const cancelled = i_item(1, { status: 'in-progress', owner: '原代理', title: '取消记录样本' });
  const retryable = i_item(2, { status: 'in-progress', owner: '原代理', title: '重试记录样本' });
  const batchId = 'batch-20261102-015';
  const runs = [
    { runId: 'run-cancelled', itemId: cancelled.id, phase: 'blocked', createdAt: '2026-11-02T04:02:00Z', cancelled: { kind: 'custom', at: '2026-11-02T04:03:00Z' } },
    { runId: 'run-retry-second', itemId: retryable.id, phase: 'blocked', createdAt: '2026-11-02T04:01:00Z' },
    { runId: 'run-retry-first', itemId: retryable.id, phase: 'failed', createdAt: '2026-11-02T04:00:00Z' },
  ];
  const f = await f_openTasks(t, 'develop', i_boardData({ items: [cancelled, retryable], seed(fs) {
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/batches/${batchId}/batch.json`, JSON.stringify({ version: 1, batchId, projectRoot: '/mock/project', mode: 'zcode', status: 'finished', candidates: [cancelled.id, retryable.id], retryItems: {}, currentRunId: null, createdAt: '2026-11-02T04:00:00Z', lastActivityAt: '2026-11-02T04:03:00Z', prompt: '开发任务提示词' }));
    for (const run of runs) fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/runs/${run.runId}/run.json`, JSON.stringify({ version: 1, batchId, owner: '原代理', ...run }));
  } }));
  const before = runs.map(run => f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/runs/${run.runId}/run.json`));
  assert.equal(f.requests('POST', /./).length, 0, '打开现有任务不能隐式创建或重试');

  for (let read = 0; read < 2; read++) {
    await f.page.locator('[data-task-pane="records"][data-task-scope="develop"]').click();
    const table = f.page.locator('#batchDrawer .attempt-table tbody');
    await expect(table.locator('tr'), "SC-TASK-15 执行次数与取消记录重试资格：table.locator('tr')").toHaveCount(2);
    const cancelledRow = table.locator('tr').filter({ hasText: cancelled.id });
    const retryableRow = table.locator('tr').filter({ hasText: retryable.id });
    await expect(cancelledRow.locator('td').nth(1).getByText('已取消', { exact: true }), "SC-TASK-15 执行次数与取消记录重试资格：cancelledRow.locator('td').nth(1).getByText('已取消', { exact: true })").toBeVisible();
    await expect(cancelledRow.locator('td').nth(2), "SC-TASK-15 执行次数与取消记录重试资格：cancelledRow.locator('td').nth(2)").toHaveText('第 1 次');
    await expect(cancelledRow.locator('td').nth(3), "SC-TASK-15 执行次数与取消记录重试资格：cancelledRow.locator('td').nth(3)").toHaveText('—');
    await expect(cancelledRow.locator('[data-retry-run]'), "SC-TASK-15 执行次数与取消记录重试资格：cancelledRow.locator('[data-retry-run]')").toHaveCount(0);
    await expect(retryableRow.locator('td').nth(2), "SC-TASK-15 执行次数与取消记录重试资格：retryableRow.locator('td').nth(2)").toHaveText('第 2 次');
    await expect(retryableRow.locator('[data-retry-run="run-retry-second"]'), "SC-TASK-15 执行次数与取消记录重试资格：retryableRow.locator('[data-retry-run=\"run-retry-second\"]')").toBeEnabled();
    assert.deepEqual(runs.map(run => f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/runs/${run.runId}/run.json`)), before, '显示次数及取消状态不得回写运行账本');
    await f.page.locator('[data-task-pane="overview"][data-task-scope="develop"]').click();
    if (read === 0) {
      await f.page.locator('[data-view="status"]').first().click();
      await f.page.getByRole('button', { name: '任务', exact: true }).click();
      await f.page.locator('[data-bmode="develop"]').click();
    }
  }
  assert.equal(f.requests('POST', /./).length, 0, '切换与重开记录只能读取，不能自动重试');
});

/**
 * 场景：结束开发批次从记录续接原身份；已有在途执行时只提示，不复制或重建。
 * 输入：【文件】结束批次、原代理持有的in-progress条目、blocked运行；第二轮另含running执行；【界面】记录分区点击重新执行。
 * 预期：正常续接只传原runId、复制同一原身份提示词；在途拒绝不覆盖剪贴板，两者都不重建批次。
 * 单号：REQ-20261031-004；来源tasks-completion.mjs#terminalBlockedUsesContinuationAndDoesNotRecreate、blockedFallbackNoneDoesNotWriteOrCopyAgain。
 */
test('SC-TASK-16 终态受阻续接与在途拒绝', async function test_SC_TASK_16_终态受阻续接与在途拒绝(t) {
  // 输入：【文件】结束批次、原代理持有的in-progress条目、blocked运行；第二轮另含running执行；【界面】记录分区点击重新执行。
  for (const inflight of [false, true]) {
    const a = i_item(1, { status: 'in-progress', owner: '原代理' }), batchId = 'batch-20261008-001', runId = 'R1';
    const f = await f_openTasks(t, 'develop', i_boardData({ items: [a], seed(fs) {
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/batches/${batchId}/batch.json`, JSON.stringify({ version: 1, batchId, projectRoot: '/mock/project', status: 'finished', mode: 'zcode', candidates: [a.id], retryItems: {}, currentRunId: null, createdAt: '2026-10-08T04:00:00Z' }));
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/runs/${runId}/run.json`, JSON.stringify({ version: 1, runId, itemId: a.id, batchId, owner: '原代理', phase: 'blocked', result: 'blocked', createdAt: '2026-10-08T04:00:00Z' }));
      if (inflight) fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/runs/active/run.json`, JSON.stringify({ version: 1, runId: 'active', itemId: a.id, batchId, owner: '原代理', phase: 'running', createdAt: '2026-10-08T04:01:00Z' }));
    } }));
    await f.page.evaluate(() => navigator.clipboard.writeText('剪贴板基线'));
    await f.page.locator('[data-task-pane="records"][data-task-scope="develop"]').click();
    await f.page.locator(`[data-retry-run="${runId}"]`).click();
    await expect.poll(() => f.requests('POST', '/api/batch/continue').length, { message: "SC-TASK-16 终态受阻续接与在途拒绝：() => f.requests('POST', '/api/batch/continue').length" }).toBe(1);
    const call = f.requests('POST', '/api/batch/continue')[0];
    assert.deepEqual(JSON.parse(call.body), { runId }, '续接必须绑定原运行');
    if (inflight) {
      await expect(f.page.locator('#toast'), "SC-TASK-16 终态受阻续接与在途拒绝：f.page.locator('#toast')").toContainText(call.serverResponse.json.message);
      assert.equal(await i_clipboard(f), '剪贴板基线', '在途拒绝不能覆盖剪贴板');
      assert.equal(call.serverResponse.json.fallback, 'none', '在途执行应明确禁止回退重建');
    } else {
      await expect.poll(() => i_clipboard(f), { message: "SC-TASK-16 终态受阻续接与在途拒绝：() => t_clipboard(f)" }).toBe(call.serverResponse.json.prompt);
      assert.match(call.serverResponse.json.prompt, /原认领身份.*原代理/, '续接应沿用原身份');
      await expect(f.page.locator('#batchDrawer'), "SC-TASK-16 终态受阻续接与在途拒绝：f.page.locator('#batchDrawer')").toContainText(call.serverResponse.json.prompt);
    }
    assert.equal(f.requests('POST', '/api/batch/create').length, 0, '续接和在途拒绝都不能重建批次');
    assert.equal(f.requests('POST', '/api/batch/retry').length, 0, '结束批次不走本轮重试');
  }
});

/**
 * 场景：未结束开发批次按runId重试，已结束分析批次按条目重建。
 * 输入：【文件】prepared开发批次的failed运行及已接受分析条目；另一轮为aborted分析批次失败记录；【界面】逐轮记录中重新执行。
 * 预期：开发只传runId，分析只传ids；新分析提示词与服务器同文，原运行记录保留。
 * 单号：REQ-20261031-004；来源tasks-completion.mjs#activeRetryAndTerminalRefineHaveDifferentPayloads。
 */
test('SC-TASK-17 活跃开发重试与结束分析重建载荷', async function test_SC_TASK_17_活跃开发重试与结束分析重建载荷(t) {
  // 输入：【文件】prepared开发批次的failed运行及已接受分析条目；另一轮为aborted分析批次失败记录；【界面】逐轮记录中重新执行。
  for (const mode of ['develop', 'refine']) {
    const a = i_item(1, { status: mode === 'develop' ? 'planned' : 'accepted' });
    const base = mode === 'develop' ? 'dispatch' : 'refine', batchId = mode === 'develop' ? 'batch-20261008-001' : 'RFB-20261008-001', second = i_item(2, { status: 'planned' });
    const f = await f_openTasks(t, mode, i_boardData({ items: mode === 'develop' ? [a, second] : [a], seed(fs) {
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/${base}/batches/${batchId}/batch.json`, JSON.stringify({ version: 1, batchId, projectRoot: '/mock/project', status: mode === 'develop' ? 'prepared' : 'aborted', aborted: mode === 'refine', mode: mode === 'develop' ? 'zcode' : 'subagent', candidates: mode === 'develop' ? [a.id, second.id] : [{ id: a.id, title: a.title }], retryItems: {}, currentRunId: null, createdAt: '2026-10-08T04:00:00Z' }));
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/${base}/runs/R1/run.json`, JSON.stringify({ version: 1, runId: 'R1', itemId: a.id, batchId, phase: 'failed', result: 'failed', createdAt: '2026-10-08T04:00:00Z' }));
    } }));
    const file = `${i_BOARD_ROOT}/runtime/${base}/runs/R1/run.json`, original = f.environment.fs.readTextFile(file);
    await f.page.locator(`[data-task-pane="records"][data-task-scope="${mode}"]`).click();
    await f.page.locator('[data-retry-run="R1"]').click();
    const endpoint = mode === 'develop' ? '/api/batch/retry' : '/api/refine/create';
    await expect.poll(() => f.requests('POST', endpoint).filter(r => !!r.serverResponse).length, { message: "SC-TASK-17 活跃开发重试与结束分析重建载荷：() => f.requests('POST', endpoint).filter(r => !!r.serverResponse).length" }).toBe(1);
    const call = f.requests('POST', endpoint)[0];
    assert.deepEqual(JSON.parse(call.body), mode === 'develop' ? { runId: 'R1' } : { ids: [a.id] }, '不同生命周期重试应采用对应公共载荷');
    assert.equal(call.serverResponse.status, 200, `真实服务器应接受${mode}重试或重建：${JSON.stringify(call.serverResponse.json)}`);
    if (mode === 'refine') {
      await expect.poll(() => i_clipboard(f), { message: "SC-TASK-17 活跃开发重试与结束分析重建载荷：() => t_clipboard(f)" }).toBe(call.serverResponse.json.prompt);
      assert.match(await i_clipboard(f), /refine|完善/, '分析重建应复制分析提示词');
      assert.equal(f.environment.fs.readTextFile(file), original, '重建不得删除或改写旧运行记录');
    }
  }
});

/**
 * 场景：开发会话入口必须先完成复制，再请求外部导航；取材失败仍打开并说明失败。
 * 输入：【文件】已计划条目与ChatGPT.app；【Git】已初始化dev；【界面】启动开发、挂起剪贴板写入后点击会话，放行后再注入提示词503点击。
 * 预期：复制未完成零导航，完成后剪贴板等于真实提示词；503仍导航且不谎称复制成功，不重复创建任务。
 * 单号：REQ-20261031-004；来源task-entry-completion.mjs#copyPrecedesSessionOpenAndFetchFailureStillOpens。
 */
test('SC-TASK-18 会话导航等待复制并处理取材失败', async function test_SC_TASK_18_会话导航等待复制并处理取材失败(t) {
  // 输入：【文件】已计划条目与ChatGPT.app；【Git】已初始化dev；【界面】启动开发、挂起剪贴板写入后点击会话，放行后再注入提示词503点击。
  const f = await f_openTasks(t, 'develop', i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) { fs.writeFileSync('/Applications/ChatGPT.app/board', '1'); }, async setup(env) {
    i_commitFixtureChange(env, ['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']); await env.git.i_run(['branch', 'dev']);
  } }));
  await f.page.locator('#devStart').click(); await expect(f.page.locator('#batchPause'), "SC-TASK-18 会话导航等待复制并处理取材失败：f.page.locator('#batchPause')").toBeVisible();
  const protocol = await f.context.newCDPSession(f.page), navigations = [];
  await protocol.send('Page.enable'); protocol.on('Page.frameRequestedNavigation', event => { if (event.url.startsWith('codex:')) navigations.push(event.url); });
  await f.page.evaluate(() => {
    const write = navigator.clipboard.writeText.bind(navigator.clipboard);
    window.taskClipboardBoundary = { pending: [] };
    navigator.clipboard.writeText = text => new Promise(resolve => window.taskClipboardBoundary.pending.push(async () => { await write(text); resolve(); }));
    window.taskClipboardBoundary.restore = () => { navigator.clipboard.writeText = write; };
  });
  try {
    await f.page.locator('[data-new-session="codex"]').click();
    await expect.poll(() => f.page.evaluate(() => window.taskClipboardBoundary.pending.length), { message: "SC-TASK-18 会话导航等待复制并处理取材失败：() => f.page.evaluate(() => window.taskClipboardBoundary.pending.length)" }).toBe(1);
    assert.equal(navigations.length, 0, '复制未完成不能先请求会话');
    await f.page.evaluate(async () => { for (const done of window.taskClipboardBoundary.pending.splice(0)) await done(); window.taskClipboardBoundary.restore(); });
    await expect.poll(() => navigations.length, { message: "SC-TASK-18 会话导航等待复制并处理取材失败：() => navigations.length" }).toBe(1);
    const prompt = f.requests('GET', '/api/batch/prompt').at(-1).serverResponse.json.prompt;
    assert.equal(await i_clipboard(f), prompt, '会话应复制真实开发提示词');
    await f.environment.http.injectFault({ method: 'GET', path: '/api/batch/prompt', status: 503, body: { error: '取材离线' }, once: true });
    await f.page.locator('[data-new-session="codex"]').click();
    await expect.poll(() => navigations.length, { message: "SC-TASK-18 会话导航等待复制并处理取材失败：() => navigations.length" }).toBe(2);
    await expect(f.page.locator('#toast'), "SC-TASK-18 会话导航等待复制并处理取材失败：f.page.locator('#toast')").toContainText('提示词获取失败（取材离线）');
    await expect(f.page.locator('#toast'), "SC-TASK-18 会话导航等待复制并处理取材失败：f.page.locator('#toast')").toContainText('已请求打开');
    assert.equal(await i_clipboard(f), prompt, '取材失败不能覆盖剪贴板');
    assert.equal(f.requests('POST', '/api/batch/create').length, 1, '会话入口不能重建任务');
  } finally { await protocol.detach(); await f.page.evaluate(() => window.taskClipboardBoundary.restore()); }
});

/**
 * 场景：队列搜索保留处理范围，记录搜索保留远端总数及原排序。
 * 输入：【文件】开发批次四条待处理，三条标题needle；七条运行记录首屏五条，最新一条含needle；【界面】搜索带空白和大小写的词，查看队列和记录。
 * 预期：队列显示最近两条逆序及过滤1条，记录仅匹配1条但总数仍7；面板搜索不请求搜索API，不写任务。
 * 单号：REQ-20261031-004；来源app-rules-completion.mjs#queueAndRecordSearchRetainTotals。
 */
test('SC-TASK-19 队列记录搜索保留总数与顺序', async function test_SC_TASK_19_队列记录搜索保留总数与顺序(t) {
  // 输入：【文件】开发批次四条待处理，三条标题needle；七条运行记录首屏五条，最新一条含needle；【界面】搜索带空白和大小写的词，查看队列和记录。
  const pending = Array.from({ length: 4 }, (_, n) => i_item(n + 1, { status: 'planned', title: n ? `needle ${n + 1}` : 'other' }));
  const batchId = 'batch-20261008-001';
  const f = await f_openTasks(t, 'develop', i_boardData({ items: [...pending, i_item(107, { id: 'REQ-20261008-107', status: 'done', title: 'needle record' })], seed(fs) {
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/batches/${batchId}/batch.json`, JSON.stringify({ version: 1, batchId, mode: 'zcode', status: 'paused', pauseRequested: true, candidates: pending.map(a => a.id), currentRunId: null, activeRunIds: [], createdAt: '2026-10-08T04:00:00Z', prompt: '提示词' }));
    for (let n = 1; n <= 7; n++) fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/runs/run-record-${n}/run.json`, JSON.stringify({ version: 1, runId: `run-record-${n}`, batchId, itemId: `REQ-20261008-${100 + n}`, title: n === 7 ? 'needle record' : `other record${n}`, phase: 'reported', createdAt: `2026-10-08T04:0${n}:00Z` }));
  } }));
  await f.page.locator('#searchInput').fill('  NeEdLe  '); await f.page.locator('#searchInput').press('Enter');
  await f.page.locator('[data-task-pane="queue"][data-task-scope="develop"]').click();
  await expect(f.page.locator('.task-queue'), "SC-TASK-19 队列记录搜索保留总数与顺序：f.page.locator('.task-queue')").toContainText('1 条被搜索过滤');
  await expect(f.page.locator('.task-queue'), "SC-TASK-19 队列记录搜索保留总数与顺序：f.page.locator('.task-queue')").toContainText('最近 2 条 / 共 3 条');
  await expect(f.page.locator('.task-queue-item .cid'), "SC-TASK-19 队列记录搜索保留总数与顺序：f.page.locator('.task-queue-item .cid')").toHaveText([pending[3].id, pending[2].id]);
  await f.page.locator('[data-task-pane="records"][data-task-scope="develop"]').click();
  await expect(f.page.locator('.task-records'), "SC-TASK-19 队列记录搜索保留总数与顺序：f.page.locator('.task-records')").toContainText('最近 1 条 / 共 7 条');
  await expect(f.page.locator('.attempt-table tbody tr'), "SC-TASK-19 队列记录搜索保留总数与顺序：f.page.locator('.attempt-table tbody tr')").toHaveCount(1);
  await expect(f.page.locator('.attempt-table'), "SC-TASK-19 队列记录搜索保留总数与顺序：f.page.locator('.attempt-table')").toContainText('needle record');
  assert.equal(f.requests('GET', '/api/search').length, 0, '任务搜索应仅过滤已读数据');
  assert.equal(f.requests('POST', /./).length, 0, '搜索不能改变任务处理范围');
});

/**
 * 场景：仅有分析批次时，搜索与清空立即刷新队列和记录。
 * 输入：【文件】分析批次包含两个已接受候选与两条执行记录；【界面】搜索单号并清空。
 * 预期：队列和记录只显示匹配项，清空恢复全部，不发搜索请求或写请求。
 * 单号：BUG-20261102-009。
 */
test('仅分析批次的队列和记录随搜索及清空刷新', async function test_仅分析批次的队列和记录随搜索及清空刷新(t) {
  // 输入：【文件】分析批次包含两个已接受候选与两条执行记录；【界面】搜索单号并清空。
  const items = [i_item(1, { status: 'accepted' }), i_item(2, { status: 'accepted' })];
  const batchId = 'RFB-20261008-001';
  const f = await f_openTasks(t, 'refine', i_boardData({ items, seed(fs) {
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/refine/batches/${batchId}/batch.json`, JSON.stringify({
      version: 1, batchId, kind: 'refine', mode: 'subagent', agent: 'subagent', projectRoot: '/mock/project',
      status: 'paused', pauseRequested: true, currentRunId: null, activeRunIds: [],
      candidates: items.map(x => ({ id: x.id, type: x.type, title: x.title })), createdAt: '2026-10-08T04:00:00Z', prompt: '提示词',
    }));
    for (let n = 0; n < items.length; n++) fs.writeFileSync(`${i_BOARD_ROOT}/runtime/refine/runs/run-search-${n}/run.json`, JSON.stringify({
      version: 1, runId: `run-search-${n}`, batchId, itemId: items[n].id, itemTitle: items[n].title,
      phase: 'failed', result: 'failed', createdAt: `2026-10-08T04:0${n}:00Z`,
    }));
  } }));
  const queue = f.page.locator('[data-task-pane="queue"][data-task-scope="refine"]');
  const records = f.page.locator('[data-task-pane="records"][data-task-scope="refine"]');
  await queue.click();
  await expect(f.page.locator('.task-queue'), "仅分析批次的队列和记录随搜索及清空刷新：f.page.locator('.task-queue')").toContainText(items[0].id);
  await expect(f.page.locator('.task-queue'), "仅分析批次的队列和记录随搜索及清空刷新：f.page.locator('.task-queue')").toContainText(items[1].id);
  await f.page.locator('#searchInput').fill(items[0].id);
  await f.page.locator('#searchInput').press('Enter');
  await expect(f.page.locator('.task-queue'), "仅分析批次的队列和记录随搜索及清空刷新：f.page.locator('.task-queue')").toContainText(items[0].id);
  await expect(f.page.locator('.task-queue'), "仅分析批次的队列和记录随搜索及清空刷新：f.page.locator('.task-queue')").not.toContainText(items[1].id);
  await records.click();
  await expect(f.page.locator('.attempt-table'), "仅分析批次的队列和记录随搜索及清空刷新：f.page.locator('.attempt-table')").toContainText(items[0].id);
  await expect(f.page.locator('.attempt-table'), "仅分析批次的队列和记录随搜索及清空刷新：f.page.locator('.attempt-table')").not.toContainText(items[1].id);
  await f.page.locator('#searchInput').fill('没有匹配的条目');
  await f.page.locator('#searchInput').press('Enter');
  await expect(f.page.locator('.task-records'), "仅分析批次的队列和记录随搜索及清空刷新：f.page.locator('.task-records')").not.toContainText(items[0].id);
  await queue.click();
  await expect(f.page.locator('.task-queue'), "仅分析批次的队列和记录随搜索及清空刷新：f.page.locator('.task-queue')").not.toContainText(items[0].id);
  await records.click();
  await f.page.locator('#searchClear').click();
  await expect(f.page.locator('.attempt-table'), "仅分析批次的队列和记录随搜索及清空刷新：f.page.locator('.attempt-table')").toContainText(items[1].id);
  await queue.click();
  await expect(f.page.locator('.task-queue'), "仅分析批次的队列和记录随搜索及清空刷新：f.page.locator('.task-queue')").toContainText(items[1].id);
  assert.equal(f.requests('GET', '/api/search').length, 0, '任务搜索应在页面过滤');
  assert.equal(f.requests('POST', /./).length, 0, '搜索不得修改批次');
});

/**
 * 场景：运行记录文案区分分析已处理和随条目完成取消，两者均不提供重试。
 * 输入：【文件】结束分析批次done记录，结束开发批次blocked且cancelled.kind=item-done；【界面】逐轮打开记录分区。
 * 预期：分别显示已处理、已取消（随条目完成关闭），无重新执行按钮；重开只读。
 * 单号：REQ-20261031-004；来源dispatch-flow.mjs#domainVocabsAndRules。
 */
test('SC-TASK-20 已处理与随完成取消记录词表', async function test_SC_TASK_20_已处理与随完成取消记录词表(t) {
  // 输入：【文件】结束分析批次done记录，结束开发批次blocked且cancelled.kind=item-done；【界面】逐轮打开记录分区。
  for (const mode of ['refine', 'develop']) {
    const a = i_item(1, { status: 'done' }), base = mode === 'refine' ? 'refine' : 'dispatch', batchId = mode === 'refine' ? 'RFB-20261008-001' : 'batch-20261008-001';
    const f = await f_openTasks(t, mode, i_boardData({ items: [a], seed(fs) {
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/${base}/batches/${batchId}/batch.json`, JSON.stringify({ version: 1, batchId, status: 'finished', mode: mode === 'refine' ? 'subagent' : 'zcode', candidates: mode === 'refine' ? [{ id: a.id, type: a.type, title: a.title }] : [a.id], currentRunId: null, createdAt: '2026-10-08T04:00:00Z' }));
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/${base}/runs/run-label/run.json`, JSON.stringify({ version: 1, runId: 'run-label', batchId, itemId: a.id, phase: mode === 'refine' ? 'done' : 'blocked', createdAt: '2026-10-08T04:01:00Z', ...(mode === 'develop' ? { cancelled: { kind: 'item-done', at: '2026-10-08T04:02:00Z' } } : {}) }));
    } }));
    await f.page.locator(`[data-task-pane="records"][data-task-scope="${mode}"]`).click();
    await expect(f.page.locator('.attempt-table'), "SC-TASK-20 已处理与随完成取消记录词表：f.page.locator('.attempt-table')").toContainText(mode === 'refine' ? '已处理' : '已取消（随条目完成关闭）');
    await expect(f.page.locator('[data-retry-run]'), "SC-TASK-20 已处理与随完成取消记录词表：f.page.locator('[data-retry-run]')").toHaveCount(0);
    assert.equal(f.requests('POST', /./).length, 0, '展示终态记录不能自动重试');
  }
});

/** 场景：调度提示词不含已回退的暂扣立即报告指令（回退实现残留零透出），提示词主体
 * （实时取单 / 跟随主调度会话 / 短回执 / needs_attention）保持完整。
 * 单号 REQ-20261031-004；单号 BUG-20260914-014（来源 bug-revert-held-notice-20260914-014.test.mjs#B1）。 */
test('SC-TASK-21 调度提示词无暂扣指令残留', async function test_SC_TASK_21_调度提示词无暂扣指令残留(t) {
  // 输入：一个已计划需求，创建开发任务后打开提示词页签
  const a = i_item(1, { status: 'planned' });
  const f = await f_openTasks(t, 'develop', i_boardData({ git: false, items: [a], async setup(environment) {
    await environment.git.i_run(['init', '-b', 'main']);
    i_commitFixtureChange(environment, ['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']);
    await environment.git.i_run(['branch', 'dev']);
  } }));
  await expect(f.page.locator('#devStart'), "SC-TASK-21 调度提示词无暂扣指令残留：f.page.locator('#devStart')").toBeEnabled();
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchPause'), "SC-TASK-21 调度提示词无暂扣指令残留：f.page.locator('#batchPause')").toBeVisible();
  await f.page.locator('[data-task-pane="prompt"][data-task-scope="develop"]').click();
  await expect(f.page.locator('#batchPrompt'), "SC-TASK-21 调度提示词无暂扣指令残留：f.page.locator('#batchPrompt')").toContainText('实时取单');
  const promptText = await f.page.locator('#batchPrompt').innerText();
  // 预期 1：提示词主体保持完整（短回执纪律与 needs_attention 处理）
  assert.ok(promptText.includes('短回执'), '提示词应含短回执纪律');
  assert.ok(promptText.includes('needs_attention'), '提示词应含 needs_attention 处理');
  assert.ok(promptText.includes('跟随主调度会话'), '提示词应含模型跟随主调度会话行');
  // 预期 2：无已回退实现的暂扣指令与字段名残留
  assert.ok(!promptText.includes('暂扣'), '提示词不得含暂扣报告指令');
  assert.ok(!promptText.includes('pendingManual'), '提示词不得点名暂扣字段');
  // 预期 3：无旧模型配置行残留（BUG-20260909-017：统一为跟随主调度会话口径）
  assert.ok(!promptText.includes('子代理模型配置'), '提示词不得含「子代理模型配置」旧行');
  assert.ok(!promptText.includes('设置「批量任务」'), '提示词不得指向设置「批量任务」');
});

/** 场景：完善提示词随「完善完成后自动转入计划」开关关闭态（默认）——提示词无自动转计划
 * 字样（零回归）。 单号 BUG-20260910-008（来源 refine-prompt-autoplan-20260910-008.test.mjs#A1、A3）。 */
test('SC-TASK-22 完善提示词自动转计划关闭态', async function test_SC_TASK_22_完善提示词自动转计划关闭态(t) {
  // 输入：开关显式关闭 + 一个已接受需求，创建分析任务读提示词
  const items = [i_item(1, { status: 'accepted' })];
  const f = await f_openTasks(t, 'refine', i_boardData({ items, seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({ version: 1, refine: { autoPlanAfterDone: false } }));
  } }));
  await f.page.locator('#refineCreate').click();
  await expect(f.page.locator('[data-task-pane="prompt"][data-task-scope="refine"]'), "SC-TASK-22 完善提示词自动转计划关闭态：f.page.locator('[data-task-pane=\"prompt\"][data-task-scope=\"refine\"]')").toBeVisible();
  await f.page.locator('[data-task-pane="prompt"][data-task-scope="refine"]').click();
  // 预期 1：提示词可见且指向真实项目根；关闭态无自动转计划字样
  await expect(f.page.locator('#refinePrompt'), "提示词可见且指向真实项目根；关闭态无自动转计划字样：f.page.locator('#refinePrompt')").toContainText('/mock/project');
  const text = await f.page.locator('#refinePrompt').innerText();
  assert.ok(!/自动转入计划|自动移入计划/.test(text), '关闭态提示词不应含自动转计划字样');
});

/** 场景：完善提示词随开关开启态——提示词含完善完成后系统自动流转计划的说明。
 * 单号 BUG-20260910-008（来源 refine-prompt-autoplan-20260910-008.test.mjs#A2、A3）。 */
test('SC-TASK-23 完善提示词自动转计划开启态', async function test_SC_TASK_23_完善提示词自动转计划开启态(t) {
  // 输入：开关显式开启 + 一个已接受需求，创建分析任务读提示词
  const items = [i_item(1, { status: 'accepted' })];
  const f = await f_openTasks(t, 'refine', i_boardData({ items, seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({ version: 1, refine: { autoPlanAfterDone: true } }));
  } }));
  await f.page.locator('#refineCreate').click();
  await expect(f.page.locator('[data-task-pane="prompt"][data-task-scope="refine"]'), "SC-TASK-23 完善提示词自动转计划开启态：f.page.locator('[data-task-pane=\"prompt\"][data-task-scope=\"refine\"]')").toBeVisible();
  await f.page.locator('[data-task-pane="prompt"][data-task-scope="refine"]').click();
  // 预期 1：开启态提示词含完善完成后系统自动流转计划的说明
  const text = await f.page.locator('#refinePrompt').innerText();
  assert.ok(/自动转入计划|自动移入计划/.test(text), `开启态提示词应含自动流转计划说明（实得末 200 字：${text.slice(-200)}）`);
});

/** 场景：存量旧模型行账本的归一展示与不回写——冻结进账本的「子代理模型配置…（来自设置
 * 「批量任务」…）」旧口径提示词，面板展示与复制源归一为「跟随主调度会话」口径，盘上账本
 * 文件保持历史原样（不回写）。
 * 输入：【文件】已结束分析批次账本（prompt 冻结为旧口径形态，对齐 REQ-20260908-020 时代）；
 * 【界面】打开 AI 分析面板提示词页签。
 * 预期：面板提示词含跟随行、不含旧表述；盘上账本仍保留旧口径原文。
 * 单号 REQ-20261031-004；单号 BUG-20260909-017（来源 bug-model-line-20260909-017.test.mjs#C1、C3）。 */
test('SC-TASK-24 存量旧模型行归一展示且账本不回写', async function test_SC_TASK_24_存量旧模型行归一展示且账本不回写(t) {
  // 输入：已结束分析批次（prompt 冻结旧口径）
  const legacyPrompt = [
    '你是当前项目的批量完善调度员，只负责派发与接收短回执。',
    '项目：/mock/project',
    '完善批次：RFB-20261101-900',
    '子代理模型配置：（默认） · 智能档位 high（来自设置「批量任务」，启动子代理时按此传递）。',
    '',
    '在当前项目的 Agent 会话中执行本提示词：每轮新启动一个子代理，按执行流程完善本批',
    '一个已接受条目的文档。子代理会话命名统一为：<条目编号>（与主调度会话区分）。',
  ].join('\n');
  const f = await f_openTasks(t, 'refine', i_boardData({ seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/refine/batches/RFB-20261101-900`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/refine/batches/RFB-20261101-900/batch.json`, JSON.stringify({ version: 1, batchId: 'RFB-20261101-900', kind: 'refine', mode: 'subagent', agent: 'subagent', projectRoot: '/mock/project', status: 'finished', currentRunId: null, activeRunIds: [], candidates: [], createdAt: '2026-11-01T03:00:00.000Z', lastActivityAt: '2026-11-01T03:30:00.000Z', prompt: legacyPrompt }));
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/refine/states.json`, JSON.stringify({ version: 1, items: {} }));
  } }));
  // 输入：打开分析面板提示词页签
  await f.page.locator('[data-task-pane="prompt"][data-task-scope="refine"]').click();
  const promptText = await f.page.locator('#refinePrompt').innerText();
  // 预期 1：面板展示归一为跟随口径，不透出旧行
  assert.ok(promptText.includes('跟随主调度会话'), '面板提示词应归一为跟随主调度会话口径');
  assert.ok(!promptText.includes('子代理模型配置'), '面板提示词不得透出「子代理模型配置」旧行');
  assert.ok(!promptText.includes('设置「批量任务」'), '面板提示词不得透出设置「批量任务」指向');
  // 预期 2：历史原样——盘上账本文件仍保留旧口径原文（处置口径：不回写）
  const raw = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/refine/batches/RFB-20261101-900/batch.json`));
  assert.ok(raw.prompt.includes('子代理模型配置'), '账本文件应保留旧口径原文（历史不回写）');
  assert.ok(!raw.prompt.includes('跟随主调度会话'), '账本文件不应被改写为新口径');
});

/** 场景：开发主调度提示词静态前缀契约——「运行参数（」标记之前为稳定静态前缀：两轮不同
 * 批次的前缀逐字一致；项目根/执行规范路径/批次号只出现在运行参数区；模型跟随行位于尾区；
 * 首行角色句与关键命令锚点保留。（req-20260921-006 T1/T2/T8：跨项目逐字一致性由同项目两轮
 * 前缀恒等与动态值尾区绑定共同承接，动态值集合即运行参数区全部内容）
 * 单号 REQ-20260921-006（来源 req-20260921-006.test.mjs）。 */
test('SC-TASK-25 开发主调度提示词静态前缀契约', async function test_SC_TASK_25_开发主调度提示词静态前缀契约(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await f_openTasks(t, 'develop', i_boardData({ git: false, items: [a], async setup(environment) {
    await environment.git.i_run(['init', '-b', 'main']);
    i_commitFixtureChange(environment, ['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']);
    await environment.git.i_run(['branch', 'dev']);
  } }));
  const prefixOf = (text) => {
    const i = text.indexOf('运行参数（');
    assert.ok(i > 0, '提示词应含「运行参数（」运行参数区标记');
    return text.slice(0, i);
  };
  // 输入：第一轮启动开发任务，读取主调度提示词
  await expect(f.page.locator('#devStart'), "SC-TASK-25 开发主调度提示词静态前缀契约：f.page.locator('#devStart')").toBeEnabled();
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchPause'), "SC-TASK-25 开发主调度提示词静态前缀契约：f.page.locator('#batchPause')").toBeVisible();
  await f.page.locator('[data-task-pane="prompt"][data-task-scope="develop"]').click();
  const first = await f.page.locator('#batchPrompt').innerText();
  const firstPrefix = prefixOf(first);
  // 预期 1：动态值只出现在运行参数区——静态前缀不含项目根/规范路径/批次号，尾区逐一绑定
  for (const dyn of ['/mock/project', 'worker-spec', 'batch-']) assert.ok(!firstPrefix.includes(dyn), `静态前缀不得含动态值「${dyn}」`);
  const firstTail = first.slice(firstPrefix.length);
  for (const dyn of ['/mock/project', 'worker-spec']) assert.ok(firstTail.includes(dyn), `运行参数区应绑定「${dyn}」`);
  // 预期 2：模型跟随行只出现在尾区（不破坏前缀缓存）
  assert.ok(first.includes('跟随主调度会话'), '应注入跟随指令行');
  assert.ok(firstTail.includes('跟随主调度会话'), '跟随指令行应在运行参数区');
  // 预期 3：关键角色句与命令锚点保留
  assert.ok(first.includes('你是当前项目的 AI 开发调度员，只负责派发与接收短回执。'), '首行角色句');
  assert.ok(first.includes('batch check --dir'), '核对入口命令');
  assert.ok(first.includes('实时取单') && first.includes('最旧优先'), '实时取单指令');
  // 输入：终止本轮（显式确认），启动新一轮并再次读取提示词
  await f.page.locator('[data-task-pane="overview"][data-task-scope="develop"]').click();
  await f.page.locator('#batchAbort').click();
  await f.page.locator('.confirm-wrap').getByRole('button', { name: '终止任务', exact: true }).click();
  await expect(f.page.locator('#batchDrawer'), "关键角色句与命令锚点保留：f.page.locator('#batchDrawer')").toContainText('已终止');
  await f.page.locator('#batchNext').click();
  await expect(f.page.locator('#batchPause'), "关键角色句与命令锚点保留：f.page.locator('#batchPause')").toBeVisible();
  await f.page.locator('[data-task-pane="prompt"][data-task-scope="develop"]').click();
  const second = await f.page.locator('#batchPrompt').innerText();
  // 预期 4：同项目两轮提示词逐字一致（动态值不随轮次/批次变化，前缀与尾区均稳定）
  assert.equal(second, first, '同项目两轮提示词应逐字一致（动态值只随项目变化）');
});

/** 场景：分析主调度提示词静态前缀契约与 autoPlan 分态——OFF/ON 共享同一静态前缀（分态与
 * 开关切换不破坏前缀缓存）；OFF 硬性约束行整行保留且全文无自动转计划说明；ON 段整段替换且
 * 不含 OFF 行；展示层实时归一：开关经设置页切换后同批次提示词即时按当前开关分态展示而账本
 * 不回写。（req-20260921-006 T3a/T3b/T7；跨项目逐字一致性口径同 SC-TASK-25）
 * 单号 REQ-20260921-006（来源 req-20260921-006.test.mjs）。 */
test('SC-TASK-26 分析主调度前缀与 autoPlan 分态展示归一', async function test_SC_TASK_26_分析主调度前缀与_autoPlan_分态展示归一(t) {
  const items = [i_item(1, { status: 'accepted' })];
  const f = await f_openTasks(t, 'refine', i_boardData({ items }));
  const prefixOf = (text) => {
    const i = text.indexOf('运行参数（');
    assert.ok(i > 0, '提示词应含「运行参数（」运行参数区标记');
    return text.slice(0, i);
  };
  // 输入：开关默认关闭，创建分析任务读取提示词
  await f.page.locator('#refineCreate').click();
  await f.page.locator('[data-task-pane="prompt"][data-task-scope="refine"]').click();
  const off = await f.page.locator('#refinePrompt').innerText();
  const offPrefix = prefixOf(off);
  // 预期 1：OFF 态——硬性约束行整行保留、无自动转计划说明；项目根只在尾区
  assert.ok(off.includes('硬性约束：条目全程保持 accepted（已接受）；不要修改业务源码；不要修改条目 status.json；'), 'OFF 约束行整行保留');
  assert.ok(!off.includes('自动转入计划'), 'OFF 全文无自动转入计划说明');
  assert.ok(!offPrefix.includes('/mock/project'), '静态前缀不含项目根');
  assert.ok(off.slice(offPrefix.length).includes('/mock/project'), '项目根应在运行参数区');
  // 输入：经设置页打开「完善完成后自动转入计划」并保存（页面驱动开关，非播种）
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(f.page.locator('#settingsView'), "OFF 态——硬性约束行整行保留、无自动转计划说明；项目根只在尾区：f.page.locator('#settingsView')").toBeVisible();
  await f.page.locator('#tsAutoPlan').check();
  await f.page.locator('#tsSave').click();
  await expect(f.page.locator('#toast'), "OFF 态——硬性约束行整行保留、无自动转计划说明；项目根只在尾区：f.page.locator('#toast')").toContainText('已保存');
  // 输入：回到任务分析面板读取同一批次的提示词展示
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('[data-bmode="refine"]').click();
  await expect(f.page.locator('#batchDrawer'), "OFF 态——硬性约束行整行保留、无自动转计划说明；项目根只在尾区：f.page.locator('#batchDrawer')").toBeVisible();
  await f.page.locator('[data-task-pane="prompt"][data-task-scope="refine"]').click();
  const live = await f.page.locator('#refinePrompt').innerText();
  // 预期 2：展示层实时归一为 ON 段——含自动转计划说明、不含 OFF 约束行，静态前缀与 OFF 展示逐字一致
  const livePrefix = prefixOf(live);
  assert.equal(livePrefix, offPrefix, 'autoPlan 分态不得改变公共前缀');
  assert.ok(live.includes('自动转入计划'), 'ON 展示应含自动转计划说明');
  assert.ok(live.includes('本轮已开启「完善完成后自动转入计划」'), 'ON 约束段整段保留');
  assert.ok(!live.includes('硬性约束：条目全程保持 accepted（已接受）；不要修改业务源码；不要修改条目 status.json；'), 'ON 展示不含 OFF 约束行');
  // 预期 3：账本不回写——盘上批次冻结 prompt 仍为 OFF 原文
  const [batchId] = f.environment.fs.listDir(`${i_BOARD_ROOT}/runtime/refine/batches`);
  const raw = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/refine/batches/${batchId}/batch.json`));
  assert.ok(raw.prompt.includes('硬性约束：条目全程保持 accepted（已接受）；不要修改业务源码；不要修改条目 status.json；'), '账本应保留 OFF 冻结原文');
  assert.ok(!raw.prompt.includes('自动转入计划'), '账本不应被归一改写');
});
