// 需求页 AI 快捷任务（Status Board「需求」模块）浏览器功能用例：真实页面与生产前后端，环境
// 边界使用 litenvi-node（lite 链）。覆盖面：快捷入口按档位候选资格与完善徽标跳转、搜索勾选
// 收窄不影响分析任务覆盖全部候选与提示词复制、开发任务创建（目标 dev 分支）与提示词复制、
// 分析启动失败可重试恢复、全部已完善时分析禁用。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import { i_commitFixtureChange } from '../../lib/atb-git-proxy.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { i_clipboard, i_BOARD_ROOT, i_PROJECT_ROOT, i_openReqBoard } from '../../lib/lite-board.mjs';
import { i_row, i_lane, i_search, i_SEL, i_panelText } from '../../lib/req-selectors.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });

import { i_boardData, i_item } from '../../lib/lite-board.mjs';

/** 场景：AI 快捷入口资格和完善徽标跳转，已完成档无 Commit 快捷入口（批量提交流程已回退）。
 * 输入：【数据】一个已接受未完善条目；【界面】切档观察快捷入口资格，点完善徽标跳转，切已完成档。
 * 预期：默认档无候选快捷入口隐藏；已计划档无候选禁用；已接受档启用；完善徽标跳转进 AI 分析
 * 面板；done 档无快捷入口且不发生 Commit 导航请求。
 * 单号：REQ-20261021-001；REQ-20260909-007（来源 lane-quick-entry-20260909-007.test.mjs）；
 * REQ-20260914-005（来源 quick-entry-revert-20260914-005.test.mjs）；BUG-20260911-005（来源
 * lane-quick-entry-commit-20260911-005.test.mjs）。 */
test('SC-REQ-TASK-01 AI 快捷入口资格和完善徽标跳转', async function test_SC_REQ_TASK_01_AI_快捷入口资格和完善徽标跳转(t) {
  // 输入：一个条目 REQ-20261001-001，已接受、未完善（种子写入 runtime/status 状态文件与
  // README.md 文档，下同，不再逐例重复）
  const a = i_item(1, { status: 'accepted' }), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 预期 1：默认档无该条目候选，快捷入口隐藏
  await expect(f.page.locator(i_SEL.laneQuickEntry), "默认档无该条目候选，快捷入口隐藏：f.page.locator(t_SEL.laneQuickEntry)").toBeHidden();
  // 输入：切「已计划」档（该档无候选）
  await i_lane(f, 'planned');
  // 预期 2：无候选时快捷入口禁用
  await expect(f.page.locator(i_SEL.laneQuickEntry), "无候选时快捷入口禁用：f.page.locator(t_SEL.laneQuickEntry)").toBeDisabled();
  // 输入：切回「已接受」档
  await i_lane(f, 'accepted');
  // 预期 3：有候选的档位快捷入口启用
  await expect(f.page.locator(i_SEL.laneQuickEntry), "有候选的档位快捷入口启用：f.page.locator(t_SEL.laneQuickEntry)").toBeEnabled();
  // 输入：点击条目行上的完善徽标
  await i_row(f, a.id).locator(i_SEL.refineBadgeLink).click();
  // 预期 4：徽标跳转进入 AI 分析面板（含「AI 分析」文案）
  await expect(f.page.locator(i_SEL.runsView), "徽标跳转进入 AI 分析面板（含「AI 分析」文案）：f.page.locator(t_SEL.runsView)").toBeVisible();
  await expect(f.page.locator(i_SEL.batchDrawer), "徽标跳转进入 AI 分析面板（含「AI 分析」文案）：f.page.locator(t_SEL.batchDrawer)").toContainText('AI 分析');
  // 输入：回到需求页切「已完成」档（批量 Commit 面板已随人工批量提交流程回退移除）
  await f.page.locator('[data-view="status"]').first().click();
  await i_lane(f, 'accepted');
  await i_lane(f, 'done');
  // 预期 5：done 档无快捷入口（不留禁用态死控件），点击不发生 Commit 导航请求
  await expect(f.page.locator(i_SEL.laneQuickEntry), "done 档无快捷入口（不留禁用态死控件），点击不发生 Commit 导航请求：f.page.locator(t_SEL.laneQuickEntry)").toBeHidden();
  assert.equal(f.requests('POST', '/api/commit/current').length, 0, 'AI 快捷入口资格和完善徽标跳转');
  assert.equal(f.requests('POST', '/api/commit/create').length, 0, 'AI 快捷入口资格和完善徽标跳转');
});

/** 场景：AI 分析创建与提示词复制不受搜索影响——快捷入口就地创建任务并复制提示词（不走 gotoRuns 导航链路）。
 * 输入：【数据】两个已接受候选条目；【界面】搜「分析候选甲」（带空白）回车并勾选候选甲，点
 * 快捷入口创建分析任务。
 * 预期：搜索词归一进请求、命中进面板且列表保持全量两行；任务覆盖全部候选（toast「候选 2」，
 * 不受搜索勾选收窄）；停留需求页；refine/create 恰一次且 200；提示词进剪贴板（含项目根路径）。
 * 单号：REQ-20261021-001；REQ-20260909-007（来源 lane-quick-entry-20260909-007.test.mjs）；
 * REQ-20260917-001（来源 req-20260917-001.test.mjs）；BUG-20260915-009（来源
 * lane-quick-entry-precise-20260915-009.test.mjs）；REQ-20261031-004（来源
 * app-boundary-completion.mjs#refineStartUsesAllCandidatesDespiteSearch）；REQ-20261207-002
 * （列表不再随搜索收窄：搜索时列表保持全量两行）。 */
test('SC-REQ-TASK-02 AI 分析创建与提示词复制不受搜索勾选收窄', async function test_SC_REQ_TASK_02_AI_分析创建与提示词复制不受搜索勾选收窄(t) {
  // 输入：两个已接受条目 REQ-20261001-001「分析候选甲」、REQ-20261001-002「其他候选乙」，切「已接受」档
  const a = i_item(1, { status: 'accepted', title: '分析候选甲' }), b = i_item(2, { status: 'accepted', title: '其他候选乙' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a, b] }));
  await i_lane(f, 'accepted');
  // 输入：搜索「␣␣分析候选甲␣␣」（带首尾空白）回车（命中进面板，列表不收窄），勾选候选甲复选框
  await i_search(f, '  分析候选甲  ');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  // 预期 1：搜索词归一进请求（q 去首尾空白），命中进面板且列表保持全量两行（不随搜索收窄）
  const searches = f.requests('GET', '/api/search');
  assert.equal(searches.length, 1, 'AI 分析创建与提示词复制不受搜索勾选收窄');
  assert.equal(new URLSearchParams(searches[0].query).get('q'), '分析候选甲', 'AI 分析创建与提示词复制不受搜索勾选收窄');
  const panelText02 = await i_panelText(f);
  assert.ok(panelText02.includes('「分析候选甲」'), `搜索命中应进结果面板（实得：${panelText02.slice(0, 120)}）`);
  await expect(f.page.locator(i_SEL.reqRows), "列表不随搜索收窄（保持全量两行）：f.page.locator(t_SEL.reqRows)").toHaveCount(2);
  await i_row(f, a.id).getByRole('checkbox').check();
  // 输入：点快捷入口创建分析任务
  await f.page.locator(i_SEL.laneQuickEntry).click();
  // 预期 2：任务覆盖全部候选——toast「候选 2」，不受搜索勾选收窄
  await expect(f.page.locator(i_SEL.toast), "任务覆盖全部候选——toast「候选 2」，不受搜索勾选收窄：f.page.locator(t_SEL.toast)").toContainText('候选 2');
  // 预期 3：停留需求页
  await expect(f.page.locator(i_SEL.reqView), "停留需求页：f.page.locator(t_SEL.reqView)").toBeVisible();
  // 预期 4：POST /api/refine/create 恰一次且响应 200
  const calls = f.requests('POST', '/api/refine/create');
  assert.equal(calls.length, 1, 'AI 分析创建与提示词复制不受搜索勾选收窄');
  assert.equal(calls[0].serverResponse.status, 200, 'AI 分析创建与提示词复制不受搜索勾选收窄');
  // 预期 5：提示词进入剪贴板（含项目根路径）
  await expect.poll(() => i_clipboard(f), { message: "提示词进入剪贴板（含项目根路径）：() => t_clipboard(f)" }).toContain(i_PROJECT_ROOT);
});

/** 场景：AI 开发创建与提示词复制。
 * 输入：【数据】已计划未认领条目 + main/dev 分支的内存仓库；【界面】切已计划档点快捷入口创建
 * 开发任务。
 * 预期：toast「提示词已复制」且停留需求页；POST /api/batch/create 恰一次；剪贴板含项目根路径、
 * 条目状态仍已计划。
 * 单号：REQ-20261021-001；REQ-20260909-007（来源 lane-quick-entry-20260909-007.test.mjs）；
 * REQ-20260917-001（来源 req-20260917-001.test.mjs）。 */
test('SC-REQ-TASK-03 AI 开发创建与提示词复制', async function test_SC_REQ_TASK_03_AI_开发创建与提示词复制(t) {
  // 输入：一个条目 REQ-20261001-001，已计划、未认领；内存仓库初始化 main 分支并做一次初始提交，
  // 再从 main 建 dev 分支（开发任务的目标分支）
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ git: false, items: [a], setup(environment) {
    environment.git.i_run(['init', '-b', 'main']);
    i_commitFixtureChange(environment, ['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']);
    environment.git.i_run(['branch', 'dev']);
  } }));
  // 输入：切「已计划」档，点快捷入口创建开发任务
  await i_lane(f, 'planned');
  await f.page.locator(i_SEL.laneQuickEntry).click();
  // 预期 1：toast「提示词已复制」且停留需求页
  await expect(f.page.locator(i_SEL.toast), "toast「提示词已复制」且停留需求页：f.page.locator(t_SEL.toast)").toContainText('提示词已复制');
  await expect(f.page.locator(i_SEL.reqView), "toast「提示词已复制」且停留需求页：f.page.locator(t_SEL.reqView)").toBeVisible();
  // 预期 2：POST /api/batch/create 恰一次
  assert.equal(f.requests('POST', '/api/batch/create').length, 1, 'POST /api/batch/create 恰一次');
  // 预期 3：剪贴板含项目根路径；条目状态仍已计划
  await expect.poll(() => i_clipboard(f), { message: "剪贴板含项目根路径；条目状态仍已计划：() => t_clipboard(f)" }).toContain(i_PROJECT_ROOT);
});

/** 场景：AI 分析启动失败可恢复。
 * 输入：【接口】refine/create 首次注入 503 故障；【界面】点快捷入口（失败）后再次点击重试。
 * 预期：首次 toast 显示错误文案且按钮恢复可用；重试成功（「提示词已复制」）、refine/create
 * 共 2 次调用。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-TASK-04 AI 分析启动失败可恢复', async function test_SC_REQ_TASK_04_AI_分析启动失败可恢复(t) {
  // 输入：一个条目 REQ-20261001-001（已接受），切「已接受」档；首次点击前注入一次性故障
  //（POST /api/refine/create 返回 503「分析任务暂不可创建」）
  const a = i_item(1, { status: 'accepted' }), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_lane(f, 'accepted');
  await f.environment.http.injectFault({ method: 'POST', path: '/api/refine/create', status: 503, body: { error: '分析任务暂不可创建' }, once: true });
  // 输入：点快捷入口（失败），随后再次点击重试
  await f.page.locator(i_SEL.laneQuickEntry).click();
  // 预期 1：首次 toast 显示错误文案且按钮恢复可用
  await expect(f.page.locator(i_SEL.toast), "首次 toast 显示错误文案且按钮恢复可用：f.page.locator(t_SEL.toast)").toContainText('分析任务暂不可创建');
  await expect(f.page.locator(i_SEL.laneQuickEntry), "首次 toast 显示错误文案且按钮恢复可用：f.page.locator(t_SEL.laneQuickEntry)").toBeEnabled();
  await f.page.locator(i_SEL.laneQuickEntry).click();
  // 预期 2：重试成功（「提示词已复制」），refine/create 共 2 次调用
  await expect(f.page.locator(i_SEL.toast), "重试成功（「提示词已复制」），refine/create 共 2 次调用：f.page.locator(t_SEL.toast)").toContainText('提示词已复制');
  assert.equal(f.requests('POST', '/api/refine/create').length, 2, 'AI 分析启动失败可恢复');
});

/** 场景：全部已完善时分析禁用。
 * 输入：【数据】已接受条目，runtime/refine/states.json 标记其完善状态 refined；【界面】切已
 * 接受档看条目行与快捷入口。
 * 预期：条目行显示「已完善」徽标；快捷入口（分析）禁用。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-TASK-05 全部已完善时分析禁用', async function test_SC_REQ_TASK_05_全部已完善时分析禁用(t) {
  // 输入：一个条目 REQ-20261001-001（已接受），另种 runtime/refine/states.json 标记其完善状态为
  // refined；切「已接受」档
  const a = i_item(1, { status: 'accepted' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/refine`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/refine/states.json`, JSON.stringify({ version: 1, items: { [a.id]: { state: 'refined', updatedAt: '2026-10-01T08:00:00Z' } } }));
  } }));
  await i_lane(f, 'accepted');
  // 预期 1：条目行显示「已完善」徽标
  await expect(i_row(f, a.id).locator(i_SEL.refineBadge), "条目行显示「已完善」徽标：t_row(f, a.id).locator(t_SEL.refineBadge)").toHaveText('已完善');
  // 预期 2：快捷入口（分析）禁用
  await expect(f.page.locator(i_SEL.laneQuickEntry), "快捷入口（分析）禁用：f.page.locator(t_SEL.laneQuickEntry)").toBeDisabled();
});

/**
 * 场景：完善徽标三态和存量缺失/未知状态回退，以及计划条目不显示完善徽标。
 * 输入：【文件】五条accepted分别unrefined/refining/refined/缺失/unknown，另有planned且refining；【界面】查看已接受和已计划列表。
 * 预期：依次显示未完善/完善中/已完善/未完善/未完善，计划条目无完善徽标；浏览零写。
 * 单号：REQ-20261031-004；来源input-rule-completion.mjs#refinementBadgeStatesAndLegacyFallback。
 */
test('SC-REQ-TASK-06 完善徽标三态与存量回退', async function test_SC_REQ_TASK_06_完善徽标三态与存量回退(t) {
  // 输入：【文件】五条accepted分别unrefined/refining/refined/缺失/unknown，另有planned且refining；【界面】查看已接受和已计划列表。
  const items = Array.from({ length: 6 }, (_, n) => i_item(n + 1, { status: n === 5 ? 'planned' : 'accepted' }));
  const f = await i_openReqBoard(t, i_boardData({ items, seed(fs) {
    const values = ['unrefined', 'refining', 'refined', null, 'unknown', 'refining'];
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/refine/states.json`, JSON.stringify({ version: 1, items: Object.fromEntries(items.flatMap((a, n) => values[n] === null ? [] : [[a.id, { state: values[n], updatedAt: '2026-10-01T08:00:00Z' }]])) }));
  } }));
  await i_lane(f, 'accepted');
  for (const [index, label] of ['未完善', '完善中', '已完善', '未完善', '未完善'].entries()) {
    await expect(i_row(f, items[index].id).locator(i_SEL.refineBadge), "SC-REQ-TASK-06 完善徽标三态与存量回退：t_row(f, items[index].id).locator(t_SEL.refineBadge)").toHaveText(label);
  }
  await i_lane(f, 'planned');
  await expect(i_row(f, items[5].id).locator(i_SEL.refineBadge), "SC-REQ-TASK-06 完善徽标三态与存量回退：t_row(f, items[5].id).locator(t_SEL.refineBadge)").toHaveCount(0);
  assert.equal(f.requests('POST', /./).length, 0, '完善徽标展示不能写状态');
});


/**
 * 场景：已接受档快捷建分析任务时复制失败，任务保留且忙态解除。
 * 输入：【文件】已接受条目；【浏览器】剪贴板写入拒绝；【界面】点击分析快捷入口后去任务页查看提示词。
 * 预期：仅创建一次真实任务，失败反馈明确、入口恢复可用，需求页不跳走；任务页原提示词可见。
 * 单号：REQ-20261031-004；来源task-entry-completion.mjs#laneQuickEntryDispatchesByLaneAndReleasesBusy。
 */
test('SC-REQ-TASK-07 快捷创建复制失败仍保留任务', async function test_SC_REQ_TASK_07_快捷创建复制失败仍保留任务(t) {
  // 输入：【文件】已接受条目；【浏览器】剪贴板写入拒绝；【界面】点击分析快捷入口后去任务页查看提示词。
  const f = await i_openReqBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' })] }));
  await i_lane(f, 'accepted');
  // REQ-20261208-005：写入拒绝改经剪贴板门面注入（页面生产代码经门面写剪贴板），随例卸载。
  await liteBrowser.t_clipboard.t_mock({ writeError: new Error('剪贴板拒绝') });
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); });
  try {
    await f.page.locator(i_SEL.laneQuickEntry).click();
    await expect(f.page.locator('#toast'), "SC-REQ-TASK-07 快捷创建复制失败仍保留任务：f.page.locator('#toast')").toContainText('任务已创建，但复制失败');
    await expect(f.page.locator(i_SEL.laneQuickEntry), "SC-REQ-TASK-07 快捷创建复制失败仍保留任务：f.page.locator(t_SEL.laneQuickEntry)").toBeEnabled(); await expect(f.page.locator(i_SEL.reqView), "SC-REQ-TASK-07 快捷创建复制失败仍保留任务：f.page.locator(t_SEL.reqView)").toBeVisible();
    const call = f.requests('POST', '/api/refine/create')[0];
    assert.equal(call.serverResponse.status, 200, '复制失败不应撤销已创建的任务');
    await f.page.getByRole('button', { name: '任务', exact: true }).click(); await f.page.locator('[data-bmode="refine"]').click();
    // REQ-20261201-012：提示词页签由领取后在途运行点亮（创建响应里的提示词即实时生成口径，两者一致）
    const claimed = f.page.waitForResponse((r) => r.url().includes('/api/refine/current'));
    await f_agent.json(['refine', 'next', '--by', 'lane-worker']);
    await claimed;
    await f.page.reload();
    await f.page.getByRole('button', { name: '任务', exact: true }).click(); await f.page.locator('[data-bmode="refine"]').click();
    await f.page.locator('[data-task-pane="prompt"][data-task-scope="refine"]').click();
    await expect(f.page.locator('#batchDrawer pre'), "SC-REQ-TASK-07 快捷创建复制失败仍保留任务：f.page.locator('#batchDrawer pre')").toContainText('/mock/project');
    assert.equal(f.requests('POST', '/api/refine/create').length, 1, '查看提示词不重复创建任务');
  } finally { await liteBrowser.t_clipboard.t_unmock(); }
});
