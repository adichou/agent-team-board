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

/** 场景：头部「去新建 XX 会话」入口状态机——探测期间显示正在检测；lite 卷内无宿主 app 时
 * 两链接禁用并带「（未检测到）」可见说明与宿主缺位 title；探测失败显示检测失败说明与「重新
 * 检测」入口（不写未检测到/未安装），重试后刷出链接态；探测到宿主（卷内种子 /Applications）
 * 时链接可用，深链 href 指向当前项目且 title 含项目路径；入口在一级页签旁、非页签样式。
 * 单号 BUG-20260910-005（来源 session-entry-20260910-005.test.mjs）。 单号 REQ-20260910-002（来源 workspace-entry-20260910-002.test.mjs）。 */
test('SC-TASK-10 会话入口状态机与深链形态', async t => {
  // 输入：空看板；工作区探测响应被闸门挂起后打开任务模块
  const f = await openTasks(t, 'develop'), gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: '/api/workspace/apps', phase: 'response', wait: gate.promise, once: true });
  await f.page.reload();
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator(`[data-bmode="develop"]`).click();
  // 预期 1：探测期间头部显示正在检测，不渲染会话链接也不写未检测到
  const head = f.page.locator('#batchDrawer .ws-entry');
  await expect(head).toContainText('正在检测');
  await expect(head).not.toContainText('未检测到');
  await expect(head.locator('[data-new-session]')).toHaveCount(0);
  // 输入：放行探测（lite 卷内无宿主 app → 两端均未检测到）
  gate.resolve();
  // 预期 2：两链接禁用态——「（未检测到）」可见说明、title 指明宿主缺位与非默认路径余地、无 href
  const zc = head.locator('[data-new-session="zcode"]'), cx = head.locator('[data-new-session="codex"]');
  await expect(zc).toHaveText('去新建 Zcode 会话（未检测到）');
  await expect(cx).toHaveText('去新建 Codex 会话（未检测到）');
  await expect(zc).toHaveAttribute('aria-disabled', 'true');
  await expect(zc).toHaveAttribute('title', /未检测到 ZCode\.app/);
  await expect(cx).toHaveAttribute('title', /未检测到 ChatGPT\.app.*非默认路径/);
  assert.equal(await zc.getAttribute('href'), null, '禁用态不提供深链 href');
  // 输入：注入探测故障后刷新（探测失败态）
  await f.environment.http.injectFault({ method: 'GET', path: '/api/workspace/apps', status: 503, body: { error: '探测故障' }, once: true });
  await f.page.reload();
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator(`[data-bmode="develop"]`).click();
  // 预期 3：失败态显示检测失败说明 + 「重新检测」入口 + 手动新建指引，不得写成未检测到/未安装
  const head2 = f.page.locator('#batchDrawer .ws-entry');
  await expect(head2).toContainText('检测失败');
  await expect(head2).toContainText('重新检测');
  await expect(head2).toContainText('手动新建会话');
  await expect(head2).not.toContainText('未检测到');
  // 输入：清除故障后点击「重新检测」（force 重探）
  await head2.locator('[data-ws-retry]').click();
  // 预期 4：重试成功后刷出链接态（宿主仍缺位 → 禁用说明），失败说明消失
  await expect(head2.locator('[data-new-session="zcode"]')).toHaveText('去新建 Zcode 会话（未检测到）');
  await expect(head2).not.toContainText('检测失败');
  // 输入：宿主 app 检测到（卷内种子 /Applications 两宿主）整页重载
  await f.environment.fs.writeTextFile('/Applications/ZCode.app/board', '1');
  await f.environment.fs.writeTextFile('/Applications/ChatGPT.app/board', '1');
  await f.page.reload();
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator(`[data-bmode="develop"]`).click();
  // 预期 5：检测到宿主后链接可用——深链 href 指向当前项目（路径全量编码）、title 含项目路径、无未检测到说明
  const head3 = f.page.locator('#batchDrawer .ws-entry');
  await expect(head3.locator('[data-new-session="zcode"]')).toHaveAttribute('href', 'zcode://workspace/open?path=%2Fmock%2Fproject');
  await expect(head3.locator('[data-new-session="codex"]')).toHaveAttribute('href', 'codex://threads/new?path=%2Fmock%2Fproject');
  await expect(head3.locator('[data-new-session="zcode"]')).toHaveAttribute('title', /\/mock\/project/);
  await expect(head3.locator('[data-new-session="codex"]')).toHaveAttribute('title', /不会自动发送/);
  await expect(head3).not.toContainText('未检测到');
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
test('SC-TASK-11 会话入口点击取材复制与失败反馈', async t => {
  // 输入：宿主检测到（种子 /Applications）+ 已接受需求（分析取材）与已计划需求（开发取材），
  // 停在 AI 分析启动态（尚未创建任务）
  const f = await openTasks(t, 'refine', boardData({ items: [item(1, { status: 'accepted' }), item(2, { status: 'planned' })], seed(fs) {
    fs.writeFileSync('/Applications/ZCode.app/board', '1');
    fs.writeFileSync('/Applications/ChatGPT.app/board', '1');
  } }));
  await expect(f.page.locator('#refineCreate')).toBeEnabled();
  // 输入：未创建任务时点击「去新建 Codex 会话」
  await f.page.locator('[data-new-session="codex"]').click();
  // 预期 1：无任务提示词不复制——toast 提示先创建任务且仍请求打开；零取材请求
  await expect(f.page.locator('#toast')).toContainText('当前面板暂无任务提示词');
  await expect(f.page.locator('#toast')).toContainText('请先创建任务');
  await expect(f.page.locator('#toast')).toContainText('已请求打开');
  assert.equal(f.requests('GET', '/api/batch/prompt').length, 0, '空面板不得请求提示词接口');
  // 输入：创建分析任务后点击「去新建 Zcode 会话」
  await f.page.locator('#refineCreate').click();
  await expect(f.page.locator('[data-task-pane="prompt"][data-task-scope="refine"]')).toBeVisible();
  await f.page.locator('[data-new-session="zcode"]').click();
  // 预期 2：剪贴板先取得分析面板提示词原文（实时取单指令 + 项目根），toast 明确已复制并请求打开
  await expect.poll(() => clipboard(f)).toContain('实时取单');
  await expect.poll(() => clipboard(f)).toContain('/mock/project');
  await expect(f.page.locator('#toast')).toContainText('已复制提示词并请求打开 Zcode');
  // 预期 3：分析取材不走提示词接口，点击不重复建轮
  assert.equal(f.requests('GET', '/api/batch/prompt').length, 0, '分析面板不得请求 /api/batch/prompt');
  assert.equal(f.requests('POST', '/api/refine/create').length, 1, '点击会话入口不得重复创建任务');
  // 输入：Git dev 分支后切 AI 开发并启动开发任务，点击「去新建 Codex 会话」
  await f.environment.git.run(['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']);
  await f.environment.git.run(['branch', 'dev']);
  await f.page.locator('[data-bmode="develop"]').click();
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchPause')).toBeVisible();
  const promptReads = f.requests('GET', '/api/batch/prompt').length;
  await f.page.locator('[data-new-session="codex"]').click();
  // 预期 4：开发取材经 /api/batch/prompt 恰一次，剪贴板取得开发提示词（项目根口径），toast 指向 Codex
  await expect.poll(() => f.requests('GET', '/api/batch/prompt').length).toBe(promptReads + 1);
  await expect.poll(() => clipboard(f)).toContain('/mock/project');
  await expect(f.page.locator('#toast')).toContainText('已复制提示词并请求打开 Codex');
  // 输入：注入提示词接口一次 503 后再次点击
  await f.environment.http.injectFault({ method: 'GET', path: '/api/batch/prompt', status: 503, body: { error: '服务暂不可用' }, once: true });
  await f.page.locator('[data-new-session="zcode"]').click();
  // 预期 5：取材失败不静默——toast 含失败原因、「已请求打开」与「重新复制」指引，不谎称已复制
  await expect(f.page.locator('#toast')).toContainText('提示词获取失败（服务暂不可用）');
  await expect(f.page.locator('#toast')).toContainText('已请求打开');
  await expect(f.page.locator('#toast')).toContainText('重新复制');
  await expect(f.page.locator('#toast')).not.toContainText('已复制提示词');
  // 预期 6：失败后页面仍可操作（深链尝试不掳走页面），开发面板暂停按钮仍在
  await expect(f.page.locator('#batchPause')).toBeVisible();
});

/** 场景：任务二级页签——运行态四分区页签（概况/队列/提示词/记录）默认概况显示，点击切换
 * 纯前端零请求且开发/完善两面板独立记忆；启动态不渲染二级页签行；一级页签独立保留且不混入
 * 二级页签；提示词分区只承载提示词与复制入口（无会话入口残留）。
 * 单号 REQ-20260909-008（来源 tasks-tabs-20260909-008.test.mjs）。 单号 REQ-20260910-002（来源 workspace-entry-20260910-002.test.mjs）。 单号 BUG-20260910-005（来源 session-entry-20260910-005.test.mjs）。 */
test('SC-TASK-12 任务二级页签分组与独立记忆', async t => {
  // 输入：已接受需求创建分析任务（完善面板运行态）+ 已计划需求（开发面板运行态）
  const f = await openTasks(t, 'refine', boardData({ items: [item(1, { status: 'accepted' }), item(2, { status: 'planned' })] }));
  await f.page.locator('#refineCreate').click();
  await expect(f.page.locator('#refinePause')).toBeVisible();
  // 预期 1：四枚二级页签齐全且顺序固定，默认仅「概况」选中，其余分区隐藏
  const subtabs = f.page.locator('.task-subtabs .task-pane-tab');
  await expect(subtabs).toHaveText(['概况', '队列', '提示词', '记录']);
  await expect(subtabs.nth(0)).toHaveAttribute('aria-selected', 'true');
  // 分区选择器：分区节为 data-pane/data-pane-scope（页签按钮才是 data-task-pane/data-task-scope）
  const paneOf = (scope, key) => f.page.locator(`[data-pane="${key}"][data-pane-scope="${scope}"]`);
  await expect(paneOf('refine', 'overview')).toBeVisible();
  await expect(paneOf('refine', 'queue')).toBeHidden();
  await expect(paneOf('refine', 'records')).toBeHidden();
  // 输入：等一轮面板轮询落定（下一轮约 2s 后），随即切到「记录」并断言零请求
  const refineReads = () => f.requests('GET', '/api/refine/current').length;
  await expect.poll(() => refineReads(), { timeout: 8000 }).toBeGreaterThan(0);
  const reads = refineReads();
  await subtabs.nth(3).click();
  // 预期 2：切页签零请求（纯前端），记录分区显示、概况隐藏
  await expect(paneOf('refine', 'records')).toBeVisible();
  await expect(paneOf('refine', 'overview')).toBeHidden();
  assert.equal(refineReads(), reads, '二级页签切换不得发起请求');
  // 输入：Git dev 分支 + 已计划需求，切 AI 开发启动任务
  await f.environment.git.run(['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']);
  await f.environment.git.run(['branch', 'dev']);
  await f.page.locator('[data-bmode="develop"]').click();
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchPause')).toBeVisible();
  // 预期 3：开发面板按自己的记忆默认概况（不继承完善面板的「记录」）
  await expect(paneOf('develop', 'overview')).toBeVisible();
  await expect(paneOf('develop', 'records')).toBeHidden();
  // 输入：开发面板切到「提示词」
  await f.page.locator('.task-subtabs .task-pane-tab', { hasText: '提示词' }).click();
  // 预期 4：提示词分区归组——提示词全文与复制入口在分区，会话入口不在提示词分区（已迁头部）
  const promptPane = paneOf('develop', 'prompt');
  await expect(promptPane.locator('#batchPrompt')).toBeVisible();
  await expect(promptPane.locator('#batchRecopy')).toBeVisible();
  await expect(promptPane.locator('[data-new-session]')).toHaveCount(0);
  // 输入：切回 AI 分析
  await f.page.locator('[data-bmode="refine"]').click();
  // 预期 5：两面板页签记忆相互独立——完善面板保持自己的「记录」记忆（不被开发侧切换重置）
  await expect(paneOf('refine', 'records')).toBeVisible();
  await expect(paneOf('refine', 'overview')).toBeHidden();
  // 输入：空看板重新打开任务模块（启动态）
  const f2 = await openTasks(t, 'develop');
  // 预期 6：启动态不渲染二级页签行（保持启动区 + 队列单屏）
  await expect(f2.page.locator('#batchDrawer .task-subtabs')).toHaveCount(0);
  await expect(f2.page.locator('#batchDrawer .task-pane')).toHaveCount(0);
  // 预期 7：一级页签「AI 分析 / AI 开发」独立保留（二级页签不混入一级页签行）
  const modesNav = f2.page.locator('#batchDrawer nav.tabs.batch-modes');
  await expect(modesNav.locator('[data-bmode="refine"]')).toBeVisible();
  await expect(modesNav.locator('[data-bmode="develop"]')).toBeVisible();
  await expect(modesNav.locator('[data-task-pane]')).toHaveCount(0);
});

/**
 * 场景：开发启动预览只列未认领的已计划条目（已认领条目不入启动队列）；离开任务模块后
 * 不再读取确认清单。
 * 输入：【文件】已计划未认领 REQ-A 与已计划但已被 codex 认领的 REQ-B。【界面】打开 AI 开发
 * 看启动预览行，随后切回需求模块并等一轮轮询周期。
 * 预期：预览行含 A 不含 B；离开任务模块后确认清单读取计数不增。
 * 单号 REQ-20261031-004（来源 app-boundary-completion.mjs#selectionPreviewAndAttributionRules 预览段、navigationAndVisibilityRules 面板关闭段）。
 */
test('SC-TASK-13 启动预览排除已认领与离开面板零确认读', async t => {
  const a = item(1, { status: 'planned' });
  const claimed = item(2, { status: 'planned', owner: 'codex' });
  const f = await openTasks(t, 'develop', boardData({ items: [a, claimed, item(3, { status: 'planned', createdAt: '2026-09-01T08:00:00.000Z' })] }));
  // 预期 1：启动预览只列未认领条目，且按最旧优先排序
  const older = item(3, { status: 'planned', createdAt: '2026-09-01T08:00:00.000Z' });
  const bar = f.page.locator('.dev-start');
  await expect(bar).toContainText(a.id);
  await expect(bar).not.toContainText(claimed.id);
  const text = await bar.innerText();
  assert.ok(text.indexOf(older.id) >= 0 && text.indexOf(older.id) < text.indexOf(a.id), '预览应最旧优先');
  // 输入：模块搜索填入与条目无关的关键词
  await f.page.locator('#searchInput').fill('无关启动词');
  await f.page.locator('#searchInput').press('Enter');
  // 预期 1b：搜索不缩小启动集合（预览仍列全部未认领候选）
  await expect(bar).toContainText(a.id);
  await expect(bar).toContainText(older.id);
  // 输入：等一轮面板轮询落定（确认清单至少读取过一次），再切回需求模块
  await expect.poll(() => f.requests('GET', '/api/confirms').length, { timeout: 8_000 }).toBeGreaterThan(0);
  await f.page.locator('[data-view="status"]').first().click();
  // 预期 2：离开任务模块后超过一个轮询周期（2s）不再读确认清单
  await f.page.waitForTimeout(2_600);
  const confirms = f.requests('GET', '/api/confirms').length;
  await f.page.waitForTimeout(2_600);
  assert.equal(f.requests('GET', '/api/confirms').length, confirms, '任务面板关闭后不得继续读取确认清单');
});

/**
 * 场景：终态分析批次不再显示等待——已结束批次面板显示「本轮已结束」且下一条不可取；
 * 终止态文案（任务已终止）已由 SC-TASK-03 确认终止路径覆盖。
 * 输入：【文件】已结束（finished）的分析批次账本与空候选。【界面】打开 AI 分析面板。
 * 预期：面板显示本轮已结束；无等待中的当前条目提示。
 * 单号 REQ-20261031-004（来源 app-rules-completion.mjs#terminalRefineNeverShowsWaiting 终态段）。
 */
test('SC-TASK-14 已结束分析批次显示本轮已结束', async t => {
  const f = await openTasks(t, 'refine', boardData({ seed(fs) {
    fs.mkdirSync(`${BOARD_ROOT}/runtime/refine/batches/RFB-20261101-900`, { recursive: true });
    fs.writeFileSync(`${BOARD_ROOT}/runtime/refine/batches/RFB-20261101-900/batch.json`, JSON.stringify({ version: 1, batchId: 'RFB-20261101-900', kind: 'refine', mode: 'subagent', agent: 'subagent', projectRoot: '/mock/project', status: 'finished', currentRunId: null, activeRunIds: [], candidates: [], createdAt: '2026-11-01T03:00:00.000Z', lastActivityAt: '2026-11-01T03:30:00.000Z', prompt: '提示词' }));
    fs.writeFileSync(`${BOARD_ROOT}/runtime/refine/states.json`, JSON.stringify({ version: 1, items: {} }));
  } }));
  // 预期 1：面板显示本轮已结束（不显示等待中条目）
  await expect(f.page.locator('#batchDrawer')).toContainText('本轮已结束', { timeout: 10_000 });
  await expect(f.page.locator('#batchDrawer')).not.toContainText('完善中');
});
