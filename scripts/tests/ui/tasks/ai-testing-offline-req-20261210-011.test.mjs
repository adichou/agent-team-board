// REQ-20261210-011 AI 测试功能下线（页面黑盒）：任务页签收敛为五个二级页签且全程零 /api/test/* 请求（SC-1）、
// 待测试档无 AI 快捷入口且条目展示回到统一「待测试」标记——历史运行记录保留也不再驱动徽标（SC-2 / SC-5 / SC-6）、
// 服务端 AI 测试五接口注销后统一 404（SC-4）。
// 入口：ui 分区——atb serve 启动生产前后端（入口 ∈ package.json bin 声明），首页 ?project=…；
// helper 链：i_openBoard / i_openDevelop / i_runPollCycle（scripts/tests/lib/lite-board.mjs）
// → litenvi-node lite 链（内存卷 + lite-server + lite-http + lite-browser），项目依赖 litenvi-node 1.1.0。
// 历史运行账本由用例播种到 <看板目录>/runtime/test/runs/<runId>/run.json（生产读取侧字段形状），
// 页面断言一律走真实入口渲染；不 Mock 业务函数、不预置业务结果。
// 断言约定：本单新行为的判定用 node:assert（红灯必须是断言失败），就绪等待用 expect。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_item, i_openBoard, i_runPollCycle } from '../../lib/lite-board.mjs';
import { i_openDevelop } from '../../lib/batch-util.mjs';
import { i_lane, i_openItem, i_row, i_SEL } from '../../lib/req-selectors.mjs';

const f_TEST_DIR = `${i_BOARD_ROOT}/runtime/test`;
const f_RUNS_DIR = `${f_TEST_DIR}/runs`;

// 私有：一条「待测试」条目（开发已上报：in-progress 且有上报时间）。agentCompletedAt 同时是
// AI 测试运行账本的 reportedAt 对齐键（生产 f_testStateOf 按它判定徽标）。
function f_reported(id, title, minute) {
  const reportedAt = `2026-12-11T0${minute}:00:00.000Z`;
  return i_item(1, {
    id, title, status: 'in-progress',
    agentCompletedAt: reportedAt,
    lastReport: { at: reportedAt, coverage: null, framework: 'node:test', summary: '开发自测通过', runId: null },
  });
}

// 私有：写一条 AI 测试运行记录（生产 f_testStateOf / f_latestRunByItem 消费的字段形状）。
function f_seedRun(fs, { runId, itemId, reportedAt, phase, mergeStatus }) {
  const run = {
    runId, itemId, owner: 'qa-seed', createdAt: reportedAt, reportedAt,
    phase, ...(phase === 'done' ? { merge: { status: mergeStatus } } : {}),
  };
  fs.mkdirSync(`${f_RUNS_DIR}/${runId}`, { recursive: true });
  fs.writeFileSync(`${f_RUNS_DIR}/${runId}/run.json`, JSON.stringify(run));
  return JSON.stringify(run);
}

/**
 * 场景：SC-1 任务页签收敛——从任务页签 AI 开发分区真实入口打开任务模块并停留轮询。
 * 输入：一条已计划条目；打开任务页签并推进两个轮询周期；随后切英文。
 * 预期：二级页签恰五个、无「AI 测试」页签按钮与文案、任务页签全程零 /api/test/* 请求；英文无「AI testing」。
 * 单号：REQ-20261210-011。
 */
test('OFFLINE-01 任务页签收敛五个页签且零AI测试请求', async function testOfflineTasksTabHasFiveModesAndZeroTestApiRequests(t) {
  // 输入：一条已计划条目（AI 开发面板有内容可渲染），打开任务页签 AI 开发分区并推进两个轮询周期
  const f = await i_openDevelop(t, i_boardData({
    items: [i_item(1, { status: 'planned' })],
    pageClock: true,
  }));
  // 预期 1：二级页签恰为五个（无序集合比对，页签顺序不在断言意图内；现状六个含「AI 测试」）
  const modes = await f.page.locator('#batchDrawer .batch-modes .tab').allTextContents();
  assert.deepEqual(
    [...modes].sort(),
    ['AI 分析', 'AI 开发', 'AI 总结', 'AI 翻译', '定时任务'].sort(),
    `任务页签应恰为五个且不含「AI 测试」（实得 ${JSON.stringify(modes)}）`,
  );
  // 预期 2：无 data-bmode="test" 页签按钮，面板区无「AI 测试」文案残留
  assert.equal(await f.page.locator('#batchDrawer [data-bmode="test"]').count(), 0, '不应再有「AI 测试」页签按钮');
  assert.equal(await f.page.locator('#batchDrawer').getByText('AI 测试', { exact: false }).count(), 0, '任务面板不应残留「AI 测试」文案');
  // 预期 3：停留两个轮询周期，全程对 /api/test/* 零请求（独立轮询随分区移除）
  await i_runPollCycle(f);
  await i_runPollCycle(f);
  assert.equal(f.requests('GET', /\/api\/test\//).length, 0, `任务页签全程不应请求 /api/test/*（实得 ${f.requests('GET', /\/api\/test\//).length} 次）`);
  // 预期 4（中英文一致）：切英文后页签为五个英文名、页面无「AI testing」文案
  await f.page.locator('#btnLang').click();
  const modesEn = await f.page.locator('#batchDrawer .batch-modes .tab').allTextContents();
  assert.deepEqual(
    [...modesEn].sort(),
    ['AI analysis', 'AI development', 'AI summary', 'AI translation', 'Scheduled tests'].sort(),
    `英文任务页签应恰为五个且不含「AI testing」（实得 ${JSON.stringify(modesEn)}）`,
  );
  assert.equal(await f.page.locator('#batchDrawer').getByText('AI testing', { exact: false }).count(), 0, '英文任务面板不应残留「AI testing」文案');
});

/**
 * 场景：SC-2 / SC-5 / SC-6 已上报条目展示收敛——从看板开发中档切档与条目详情真实入口观察展示。
 * 输入：三条已上报条目，播种两条历史 AI 测试运行记录（在途 / 已合回）与一条损坏 run.json。
 * 预期：开发中档无 AI 快捷入口、列表与详情无「测试中 / 已测试」徽标；REQ-20261215-003 已确认口径
 *       「待测试」整体退出、不另加专门标记——详情状态按开发中显示（原「统一待测试标记」断言随
 *       口径改写），损坏账本不拖累加载；全程历史账本文件字节不变、无新增运行目录。
 * 单号：REQ-20261210-011（展示口径随 REQ-20261215-003 SPEC-14 改写）。
 */
test('OFFLINE-02 开发中档无快捷入口无徽标且历史账本保留', async function testOfflineAwaitingLaneHasNoQuickEntryAndNoBadges(t) {
  const reportedA = '2026-12-11T01:00:00.000Z';
  const reportedB = '2026-12-11T02:00:00.000Z';
  const itemA = f_reported('REQ-20261001-101', '待测试条目 A（历史运行在途）', 1);
  const itemB = f_reported('REQ-20261001-102', '待测试条目 B（历史运行已合回）', 2);
  const itemC = f_reported('REQ-20261001-103', '待测试条目 C（从未进入 AI 测试）', 3);
  // 输入：三条待测试条目 + 历史运行账本（A 在途 reserved、B 已合回 committed、一条损坏 run.json）
  let runARaw = '';
  const f = await i_openBoard(t, i_boardData({
    items: [itemA, itemB, itemC],
    seed(fs) {
      runARaw = f_seedRun(fs, { runId: 'run-20261211-010000-0a01', itemId: itemA.id, reportedAt: reportedA, phase: 'reserved' });
      f_seedRun(fs, { runId: 'run-20261211-020000-0b02', itemId: itemB.id, reportedAt: reportedB, phase: 'done', mergeStatus: 'committed' });
      fs.mkdirSync(`${f_RUNS_DIR}/run-20261211-030000-bad`, { recursive: true });
      fs.writeFileSync(`${f_RUNS_DIR}/run-20261211-030000-bad/run.json`, '{oops');
    },
  }));
  const loopBefore = f.environment.fs.exists(`${f_TEST_DIR}/loop.json`) ? f.environment.fs.readTextFile(`${f_TEST_DIR}/loop.json`) : null;
  // 基线：看板已加载（待测试条目行可见）——账本含损坏文件时页面照常渲染（SC-6 降级基线）
  await i_lane(f, 'developing');
  await expect(i_row(f, itemA.id), '待测试档条目行应可见（账本损坏不拖累看板）').toBeVisible();
  // 预期 1：列表无「测试中 / 已测试」徽标——历史账本存在也不再驱动任何展示
  assert.equal(await f.page.getByText('测试中', { exact: true }).count(), 0, '列表不应再出现「测试中」徽标（历史账本保留也不显示）');
  assert.equal(await f.page.getByText('已测试', { exact: true }).count(), 0, '列表不应再出现「已测试」徽标');
  // 预期 2：待测试档无 AI 快捷入口（整体隐藏，不留灰置占位；现状该档显示「AI 测试」图标入口）。
  // 等待用纯等待原语（切档渲染落定），判定用 node:assert——红灯必须是断言失败
  let quickHiddenObserved = false;
  try {
    await expect.poll(async () => !(await f.page.locator(i_SEL.laneQuickEntry).isVisible()), { timeout: 3000, message: '等待待测试档 AI 快捷入口隐藏' }).toBe(true);
    quickHiddenObserved = true;
  } catch {
    quickHiddenObserved = false; // 到时仍未隐藏：由下方断言给出结论和诊断
  }
  assert.equal(quickHiddenObserved, true, '待测试档不应显示 AI 快捷入口（REQ-20261210-011 下线后整体隐藏，现状可见）');
  // 预期 3：详情按开发中展示（REQ-20261215-003 已确认口径：待测试整体退出、不另加专门标记）
  // ——状态显示「开发中」，无 AI 徽标文案，也不再有「待测试」标记
  await i_openItem(f, itemA.id);
  const drawer = f.page.locator('#drawer');
  await expect(drawer.locator('.meta-grid .state').first(), '详情状态应显示「开发中」').toHaveText('开发中');
  assert.equal(await drawer.getByText('待测试', { exact: true }).count(), 0, '详情不应再出现「待测试」标记（REQ-20261215-003 口径）');
  assert.equal(await drawer.getByText('测试中', { exact: true }).count(), 0, '详情不应再出现「测试中」徽标');
  // 预期 4（SC-5 / SC-6）：操作全程历史账本字节不变——两条 run.json 原样、损坏文件原样、无新增运行目录
  assert.equal(f.environment.fs.readTextFile(`${f_RUNS_DIR}/run-20261211-010000-0a01/run.json`), runARaw, '历史在途运行记录必须字节不变');
  assert.equal(f.environment.fs.readTextFile(`${f_RUNS_DIR}/run-20261211-030000-bad/run.json`), '{oops', '损坏的历史账本同样原样保留');
  assert.deepEqual(
    f.environment.fs.exists(f_RUNS_DIR) ? f.environment.fs.listDir(f_RUNS_DIR).sort() : [],
    ['run-20261211-010000-0a01', 'run-20261211-020000-0b02', 'run-20261211-030000-bad'],
    '看板操作不应新增或删除运行目录',
  );
  if (loopBefore !== null) assert.equal(f.environment.fs.readTextFile(`${f_TEST_DIR}/loop.json`), loopBefore, 'loop 状态文件必须字节不变');
});

/**
 * 场景：SC-4 服务端接口下线——对真实生产 lite-server 直发 AI 测试接口请求。
 * 输入：GET current / prompt / records 与 POST create / abort 五个请求，外加 GET /api/board 对照。
 * 预期：五个 AI 测试端点统一 404 且错误体为「未知接口：…」；既有看板接口仍 200。
 * 单号：REQ-20261210-011。
 */
test('OFFLINE-03 服务端AI测试五接口统一404', async function testOfflineTestApiEndpointsReturn404(t) {
  // 输入：打开看板（lite-server 真实生产服务）
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  // 预期 1：五个 AI 测试端点统一 404，错误体为「未知接口：<METHOD> <path>」
  const probes = [
    ['GET', '/api/test/current'],
    ['GET', '/api/test/prompt'],
    ['GET', '/api/test/records'],
    ['POST', '/api/test/create'],
    ['POST', '/api/test/abort'],
  ];
  for (const [method, path] of probes) {
    const resp = await f.environment.http.request(method, path, method === 'POST' ? {} : undefined);
    assert.equal(resp.status, 404, `${method} ${path} 应随功能下线返回 404（实得 ${resp.status}）`);
    assert.ok(
      typeof resp.json?.error === 'string' && resp.json.error.startsWith('未知接口'),
      `${method} ${path} 的错误体应为未知接口口径（实得 ${JSON.stringify(resp.json)}）`,
    );
  }
  // 预期 2：看板其余接口不受影响（同口径真实请求一个既有接口作对照基线）
  const board = await f.environment.http.request('GET', '/api/board');
  assert.equal(board.status, 200, `既有看板接口应照常可用（实得 ${board.status}）`);
});
