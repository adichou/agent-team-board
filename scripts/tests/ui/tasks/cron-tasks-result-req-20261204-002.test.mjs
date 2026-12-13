// REQ-20261204-002 定时测试运行结果在任务模块页面展示（展示面）：浏览器黑盒用例（lite 链：真实页面 +
// 生产前后端，环境边界经 litenvi-node 内存卷控制）。入口：顶栏「任务」→「定时任务」页签 → 任务卡片下方的
// 运行结果区。覆盖面：位置与不新开页签（SPEC-06）、最近一次结果与明细（SPEC-01）、历史运行与按需读取明细
//（SPEC-02）、与全局面板一致（SPEC-03）、多条任务与改名 / 已删除任务的归属（SPEC-05）、无运行记录与
// 无任务两种空态（SPEC-07）。运行中 / 明细读取失败 / 迟到响应 / 轮询保持见 cron-tasks-result-run；
// Bug 直达与英文见 cron-tasks-result-link-i18n。
// 运行历史经 runtime/cron/runs.json 种子预置；读取某一轮明细的请求经真实服务端往返，用请求账本核对次数；
// 不 Mock 任何自研业务函数。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_T0 = '2026-12-01T00:00:00.000Z';
// 读取某一轮明细的请求路径（README SPEC-02：/api/cron-tasks/<任务id>/runs/<运行id>）
const f_DETAIL_PATH = /^\/api\/cron-tasks\/[^/]+\/runs\/[^/]+$/;
// 当前页签集合（REQ-20260908-024 已并入「AI 测试」，本单不为运行结果新开页签；REQ-20261210-011
// AI 测试功能下线后「AI 测试」页签随之移除，页签为五个——BUG-20261212-008 随迁）
const f_TABS_ZH = ['AI 分析', 'AI 开发', 'AI 总结', 'AI 翻译', '定时任务'];
// 一段超过 60 个字符的摘要首句（用来核对历史行的首句截断）
const f_LONG_HEAD = `npm test 失败（${'长'.repeat(70)}）`;

// 私有：写任务配置（一条或多条定时任务）
function f_seedTasks(fs, tasks) {
  fs.writeFileSync(f_TASKS_FILE, JSON.stringify({
    version: 1,
    tasks: tasks.map((task) => ({ createdAt: f_T0, updatedAt: f_T0, lastHandledAt: null, ...task })),
  }));
}

// 私有：写运行账本（给定的运行按新在前排列）
function f_seedRuns(fs, runs) {
  fs.writeFileSync(f_RUNS_FILE, JSON.stringify({
    version: 1, runs, deferrals: [], skipped: [], trimmed: { runs: 0, deferrals: 0, lastTrimmedAt: null },
  }));
}

// 私有：一条已结束运行的账本记录（字段口径同 REQ-20261030-001 SPEC-03）；输出里带运行 id 便于分辨是哪一轮
function f_run(id, overrides) {
  return {
    id, taskId: 'ct-seed-1', taskName: '夜间全量测试',
    triggerAt: '2026-12-03T02:30:00.000Z', startedAt: '2026-12-03T02:30:01.000Z', finishedAt: '2026-12-03T02:42:04.000Z',
    status: 'ok', exitCode: 0, durationMs: 723_000, lint: { ok: true, error: '' },
    test: { ran: true, pass: 312, fail: 0, output: `OUTPUT_OF_${id}` },
    summary: 'npm test 通过（通过 312 · 失败 0）', failures: [], excludedCount: 0, bugIds: [],
    ...overrides,
  };
}

// 私有：一条定时任务（夜间全量测试，启用）
const f_oneTask = () => [{ id: 'ct-seed-1', name: '夜间全量测试', cron: '30 2 * * *', enabled: true }];

// 私有：一条带完整数据的最近一次运行——失败、手动触发、有排除、有覆盖率、有耗时告警、有保留失败与自动提的 Bug
function f_seedRichLatest(fs) {
  f_seedTasks(fs, f_oneTask());
  f_seedRuns(fs, [f_run('cr-latest', {
    trigger: 'manual', status: 'failed', exitCode: 1, durationMs: 723_000,
    test: { ran: true, pass: 310, fail: 5, output: 'TAP version 13\nnot ok 2 - SC-B-01 排序错误\nOUTPUT_TAIL_MARKER' },
    summary: 'npm test 失败（保留 2 条失败用例 · 排除 2 条预期红灯）；第 1 轮重跑：1 条转通过',
    failures: [
      { name: 'SC-A-01 预期红灯', file: 'scripts/tests/req-20261101-003.test.mjs', message: 'AssertionError', itemId: 'REQ-20261101-003', itemStatus: 'planned', excluded: true, excludeReason: '归属条目已计划，预期红灯' },
      { name: 'SC-B-01 排序错误', file: 'scripts/tests/orphan-case.test.mjs', message: 'AssertionError', itemId: null, itemStatus: null, excluded: false, excludeReason: '' },
      { name: 'SC-C-01 超时用例', file: 'scripts/tests/orphan-case.test.mjs', message: 'TimeoutError', itemId: null, itemStatus: null, excluded: false, excludeReason: '' },
    ],
    excludedCount: 2, bugIds: ['BUG-20261120-001', 'BUG-20261120-002'],
    rerun: { rounds: 1, passedOnRerun: [{ name: 'SC-FLK-01 偶发失败', file: 'scripts/tests/orphan-case.test.mjs', firstMessage: 'AssertionError', round: 1 }], output: '' },
    coverage: { branch: 52.42, baseline: null, alert: false },
    slowCases: [{ name: 'SC-SLOW-01 慢用例', durationMs: 2450.5 }, { name: 'SC-SLOW-02 次慢用例', durationMs: 2100 }],
  })]);
}

// 私有：四轮运行（最近一次通过，其后依次是手动失败的 cr-3、摘要首句很长的 cr-2、人工终止的 cr-1）
function f_seedFourRuns(fs) {
  f_seedTasks(fs, f_oneTask());
  f_seedRuns(fs, [
    f_run('cr-4', { triggerAt: '2026-12-04T02:30:00.000Z', durationMs: 60_000 }),
    f_run('cr-3', {
      triggerAt: '2026-12-03T02:30:00.000Z', trigger: 'manual', status: 'failed', exitCode: 1, durationMs: 791_000,
      test: { ran: true, pass: 305, fail: 3, output: 'OUTPUT_CR3' },
      summary: 'npm test 失败（保留 1 条失败用例 · 排除 0 条预期红灯）；第 1 轮重跑未取得结果：相关用例按仍失败处理',
      failures: [{ name: 'SC-X-01 排序错误', file: 'scripts/tests/orphan-case.test.mjs', message: 'AssertionError', itemId: null, itemStatus: null, excluded: false, excludeReason: '' }],
      bugIds: ['BUG-20261124-001'],
    }),
    f_run('cr-2', { triggerAt: '2026-12-02T02:30:00.000Z', status: 'failed', exitCode: 1, durationMs: 60_000, summary: `${f_LONG_HEAD}；第二个分句不应出现在历史行` }),
    f_run('cr-1', { triggerAt: '2026-12-01T02:30:00.000Z', finishedAt: null, status: 'aborted', exitCode: null, durationMs: 192_000, test: { ran: false, pass: 0, fail: 0, output: '' }, summary: '已人工终止' }),
  ]);
}

// 私有：两条任务（甲、乙）与四轮运行——乙一轮、甲两轮（其中一轮记着甲的旧名字）、另有已删除任务的一轮
function f_seedTwoTasks(fs) {
  f_seedTasks(fs, [
    { id: 'ct-a', name: '夜间全量测试', cron: '30 2 * * *', enabled: true },
    { id: 'ct-b', name: '午间回归', cron: '0 12 * * 1-5', enabled: true },
  ]);
  f_seedRuns(fs, [
    f_run('o-1', { taskId: 'ct-deleted', taskName: '已删除任务', triggerAt: '2026-12-04T02:30:00.000Z', summary: 'ORPHAN_SUMMARY_MARKER' }),
    f_run('a-1', { taskId: 'ct-a', taskName: '旧名字任务', triggerAt: '2026-12-03T02:30:00.000Z', status: 'failed', exitCode: 1, durationMs: 300_000, summary: 'A1_SUMMARY_MARKER；第二个分句' }),
    f_run('b-1', { taskId: 'ct-b', taskName: '午间回归', triggerAt: '2026-12-02T02:30:00.000Z', durationMs: 60_000, summary: 'B1_SUMMARY_MARKER' }),
    f_run('a-2', { taskId: 'ct-a', taskName: '夜间全量测试', triggerAt: '2026-12-01T02:30:00.000Z', finishedAt: null, status: 'aborted', exitCode: null, durationMs: 192_000, test: { ran: false, pass: 0, fail: 0, output: '' }, summary: '已人工终止' }),
  ]);
}

// 私有：两轮运行（最近一次手动失败并带自动提的 Bug，更早一轮通过）
function f_seedTwoRuns(fs) {
  f_seedTasks(fs, f_oneTask());
  f_seedRuns(fs, [
    f_run('cr-new', {
      trigger: 'manual', status: 'failed', exitCode: 1,
      test: { ran: true, pass: 305, fail: 3, output: 'OUTPUT_OF_cr-new' },
      summary: 'npm test 失败（保留 3 条失败用例）',
      failures: [1, 2, 3].map((n) => ({ name: `SC-N-0${n} 失败用例`, file: 'scripts/tests/orphan-case.test.mjs', message: 'AssertionError', itemId: null, itemStatus: null, excluded: false, excludeReason: '' })),
      coverage: { branch: 52.42, baseline: null, alert: false },
      slowCases: [{ name: 'SC-SLOW-01 慢用例', durationMs: 2450.5 }],
      bugIds: ['BUG-20261120-001'],
    }),
    f_run('cr-old', { triggerAt: '2026-12-02T02:30:00.000Z', durationMs: 60_000 }),
  ]);
}

// 私有：等两帧渲染落定（只等待，不判定；加载是否完成由调用方的 waitFor 给出信号）
async function f_settle(f) {
  await f.page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

// 私有：顶栏「任务」→「定时任务」页签；loaded 是「列表已加载完成」的可观察信号（任务行或空态卡片）
async function f_openCronTab(f, loaded) {
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#runsView').waitFor({ state: 'visible' });
  await f.page.locator('#runsView [data-bmode="cron"]').click();
  await loaded.waitFor({ state: 'visible' });
  await f_settle(f);
}

// 私有：某条任务的运行结果区（README 界面设计的定位契约：data-cron-result="<任务id>"）
const f_region = (f, taskId) => f.page.locator(`#runsView [data-cron-result="${taskId}"]`);
// 私有：种子任务 ct-seed-1 的任务行（列表加载完成的信号）
const f_seededRow = (f) => f.page.locator('#runsView [data-task-id="ct-seed-1"]');
// 私有：页签底部说明（面板里唯一一段直接挂在 .cron-panel 下的灰色说明）
const f_footer = (f) => f.page.locator('#runsView .cron-panel > p.muted.small');
// 私有：全局面板的「定时测试结果」区
const f_globalRegion = (f) => f.page.locator('#globalPanel [aria-label="定时测试结果"]');

// 私有：尽力等待某个可观察条件；等不到不抛错，交给随后的断言给出结论
async function f_tryWait(locator, options = {}) {
  await locator.waitFor({ timeout: 2_000, ...options }).catch(() => { void 0; /* 等不到：由随后的断言报告 */ });
}

// 私有：读定位钩子的可见文字（空白归一）；钩子不存在或不唯一返回 null，由用例断言——读取处不等待、不判定
async function f_text(locator) {
  if (await locator.count() !== 1) return null;
  return (await locator.innerText()).replace(/\s+/g, ' ').trim();
}

// 私有：一组定位钩子的 data-run-id，按页面顺序
const f_runIds = (locator) => locator.locator('[data-run-id]').evaluateAll((nodes) => nodes.map((node) => node.dataset.runId));

// 私有：读取某一轮明细的请求（请求账本只读）
const f_detailRequests = (f) => f.requests('GET', f_DETAIL_PATH);

/**
 * 场景：进入任务模块「定时任务」页签，查看运行结果区的位置——任务卡片之下、底部说明之上，页签数量不变。
 * 输入：【文件】一条启用的定时任务 + 一条已通过的运行；【界面】顶栏「任务」→「定时任务」页签。
 * 预期：页签仍是既有的五个（「AI 测试」页签已随 REQ-20261210-011 下线移除）；任务卡片下方出现这条任务的运行结果区（data-cron-result=任务 id），
 * 垂直位置在卡片与底部说明之间，读屏名称为「运行结果：<任务名>」；底部说明仍是页签里唯一一段直接挂在面板下的
 * 灰色说明。
 * 单号：REQ-20261204-002（SPEC-06）；BUG-20261212-008（页签集合随 AI 测试下线随迁）。
 * 结果：实现前红灯（登记时已实测）；实现后跑绿（2026-12-05 实测）。 */
test('SC-01 运行结果区位于任务卡片与底部说明之间且不新开页签', async function testResultRegionSitsBetweenTaskCardAndFooter(t) {
  const f = await i_openBoard(t, { seed(fs) {
    f_seedTasks(fs, f_oneTask());
    f_seedRuns(fs, [f_run('cr-1')]);
  } });
  // 输入：【界面】顶栏「任务」→「定时任务」页签
  await f_openCronTab(f, f_seededRow(f));
  const card = f_seededRow(f);
  const footer = f_footer(f);
  const region = f_region(f, 'ct-seed-1');
  // 预期 1：页签仍是既有的五个（「AI 测试」已下线），没有为运行结果新开页签
  const tabs = await f.page.locator('#runsView [data-bmode]').evaluateAll((nodes) => nodes.map((node) => node.textContent.trim()));
  assert.deepEqual(tabs, f_TABS_ZH, `页签应仍是既有的五个，不为运行结果新开页签：${JSON.stringify(tabs)}`);
  // 预期 2：任务卡片下方出现这条任务的运行结果区
  assert.equal(await region.count(), 1, '任务卡片下方应有这条任务的运行结果区（data-cron-result=任务 id；当前未实现）');
  // 预期 3：位置——结果区在任务卡片之下、底部说明之上
  const [cardBox, regionBox, footerBox] = await Promise.all([card.boundingBox(), region.boundingBox(), footer.boundingBox()]);
  assert.ok(regionBox.y >= cardBox.y + cardBox.height - 1, `结果区应位于任务卡片之下：卡片底 ${cardBox.y + cardBox.height}，结果区顶 ${regionBox.y}`);
  assert.ok(footerBox.y >= regionBox.y + regionBox.height - 1, `结果区应位于底部说明之上：结果区底 ${regionBox.y + regionBox.height}，说明顶 ${footerBox.y}`);
  // 预期 4：读屏名称；底部说明仍是页签里唯一一段直接挂在面板下的灰色说明
  assert.equal(await region.getAttribute('aria-label'), '运行结果：夜间全量测试', '结果区的读屏名称应为「运行结果：<任务名>」');
  assert.equal(await footer.count(), 1, '底部说明应仍是页签里唯一一段直接挂在面板下的灰色说明');
  assert.equal((await footer.innerText()).startsWith('任务类型固定'), true, '底部说明应保持在页签最后，内容不变');
});

/**
 * 场景：最近一次运行有完整数据（失败、手动触发、排除、覆盖率、耗时告警、保留失败、自动提的 Bug）时，结果区
 * 常显紧凑摘要；点「查看输出」就地展开明细，再点收起。
 * 输入：【文件】一条任务 + 一条失败的最近一次运行（310 通过 / 5 失败，1 条转通过，2 条预期红灯被排除）；
 * 【界面】查看结果区 → 点「查看输出」→ 点「收起输出」。
 * 预期：摘要含结果徽标、手动触发、耗时 12m3s、「311 通过 / 2 失败」、排除 2 条、覆盖率说明、耗时告警首行、
 * 保留失败用例 2 条、关联 Bug 2 条与摘要首句，不含逐条明细；展开后出现完整摘要、保留失败清单、耗时逐条明细与
 * 输出；收起后明细消失。
 * 单号：REQ-20261204-002（SPEC-01）。
 * 结果：实现前红灯（登记时已实测）；实现后跑绿（2026-12-05 实测）。 */
test('SC-02 最近一次摘要常显且查看输出就地展开明细', async function testLatestRunSummaryAndDetail(t) {
  const f = await i_openBoard(t, { seed: f_seedRichLatest });
  await f_openCronTab(f, f_seededRow(f));
  const region = f_region(f, 'ct-seed-1');
  assert.equal(await region.count(), 1, '任务卡片应有最近一次运行的运行结果区（当前未实现）');
  // 预期 1：摘要各行（数据与账本一致；用例计数为重跑与排除后的口径）。
  // REQ-20261211-004 SPEC-03 修订：耗时告警首行文案统一为「超过上限」，且渲染层按该轮
  // slowCases 数据生成首行（种子 summary 文字不再透传该行）——断言语义不变：摘要仍须
  // 显示耗时告警行且条数为 2（种子 slowCases 两条告警）。
  const summary = await f_text(region);
  const expectedLines = [
    '手动触发', '耗时 12m3s', '311 通过 / 2 失败', '已排除 2 条未开发条目的预期红灯',
    '分支覆盖率 52.42%（暂无比较基准）', '用例耗时告警：2 条用例超过上限', '保留失败用例 2 条',
    '关联 Bug 2 条：BUG-20261120-001、BUG-20261120-002', 'npm test 失败（保留 2 条失败用例 · 排除 2 条预期红灯）',
  ];
  for (const line of expectedLines) assert.equal(summary.includes(line), true, `最近一次摘要应包含「${line}」：${summary}`);
  assert.equal(await region.getByText('失败', { exact: true }).count() >= 1, true, '最近一次摘要应有「失败」结果徽标');
  // 预期 2：摘要保持紧凑——逐条明细不常显
  for (const detail of ['SC-SLOW-01 慢用例 · 2450.5ms', 'SC-B-01 排序错误', '第 1 轮重跑：1 条转通过', 'OUTPUT_TAIL_MARKER']) {
    assert.equal(summary.includes(detail), false, `未展开时摘要不应包含明细「${detail}」`);
  }
  // 输入：点「查看输出」
  const toggle = region.getByRole('button', { name: '查看输出', exact: true });
  assert.equal(await toggle.count(), 1, '最近一次摘要应有「查看输出」按钮');
  await toggle.click();
  await f_tryWait(region.locator('.cron-run-detail'));
  await f_settle(f);
  // 预期 3：明细就地展开
  const detailText = await f_text(region);
  for (const line of ['保留失败：SC-B-01 排序错误、SC-C-01 超时用例', 'SC-SLOW-01 慢用例 · 2450.5ms', 'SC-SLOW-02 次慢用例 · 2100ms', '第 1 轮重跑：1 条转通过', 'OUTPUT_TAIL_MARKER']) {
    assert.equal(detailText.includes(line), true, `展开的明细应包含「${line}」：${detailText}`);
  }
  assert.equal(await region.getByRole('button', { name: '收起输出', exact: true }).count(), 1, '展开后按钮应变为「收起输出」');
  // 输入：点「收起输出」
  await region.getByRole('button', { name: '收起输出', exact: true }).click();
  await f_settle(f);
  // 预期 4：收起后明细消失、摘要仍在
  assert.equal(await region.locator('.cron-run-detail').count(), 0, '收起后明细应消失');
  assert.equal((await f_text(region)).includes('311 通过 / 2 失败'), true, '收起后最近一次摘要仍在');
});

/**
 * 场景：一条任务有四轮运行，结果区里的历史默认收起；点「历史运行（3 轮）」后按时间倒序列出更早三轮；点某一轮
 * 「查看输出」时才向服务端读取这一轮明细，收起后再展开不重复读取。
 * 输入：【文件】一条任务 + 四轮运行（cr-4 通过、cr-3 手动失败、cr-2 摘要首句超长、cr-1 人工终止）；
 * 【界面】点「历史运行（3 轮）」→ 点 cr-3 的「查看输出」→ 收起 → 再展开。
 * 预期：展开前没有历史行；展开后顺序为 cr-3、cr-2、cr-1，各行含时间、徽标、耗时与摘要首句（超长截断加「…」）；
 * 展开某一轮前没有读取明细的请求，任务列表数据里更早各轮不带输出全文、完整摘要和逐条明细；点开后恰好一次
 * GET /api/cron-tasks/ct-seed-1/runs/cr-3 并显示该轮明细；收起再展开仍是这一次请求。
 * 单号：REQ-20261204-002（SPEC-02）。
 * 结果：实现前红灯（登记时已实测）；实现后跑绿（2026-12-05 实测）。 */
test('SC-03 历史运行默认收起且某一轮明细按需读取', async function testRunHistoryLoadsDetailOnDemand(t) {
  const f = await i_openBoard(t, { seed: f_seedFourRuns });
  await f_openCronTab(f, f_seededRow(f));
  const region = f_region(f, 'ct-seed-1');
  assert.equal(await region.count(), 1, '任务卡片应有最近一次运行的运行结果区（当前未实现）');
  // 预期 1：历史默认收起，历史按钮写明轮数
  assert.deepEqual(await f_runIds(region), [], '历史运行应默认收起，展开前没有历史行');
  const historyButton = region.getByRole('button', { name: '历史运行（3 轮）', exact: true });
  assert.equal(await historyButton.count(), 1, '有更早运行时应提供「历史运行（N 轮）」按钮');
  assert.equal(await historyButton.getAttribute('aria-expanded'), 'false', '历史按钮初始应为未展开');
  // 输入：点「历史运行（3 轮）」
  await historyButton.click();
  await f_tryWait(region.locator('[data-run-id="cr-3"]'));
  await f_settle(f);
  // 预期 2：更早三轮按时间倒序，不重复最近一次；各行内容
  assert.deepEqual(await f_runIds(region), ['cr-3', 'cr-2', 'cr-1'], '历史应从新到旧列出最近一次之前的各轮');
  const rowText = async (id) => f_text(region.locator(`[data-run-id="${id}"]`));
  const row3 = await rowText('cr-3');
  for (const line of ['失败', '手动触发', '耗时 13m11s', 'npm test 失败（保留 1 条失败用例 · 排除 0 条预期红灯）']) {
    assert.equal(row3.includes(line), true, `cr-3 行应包含「${line}」：${row3}`);
  }
  assert.equal(row3.includes('第 1 轮重跑未取得结果'), false, `历史行只显示摘要首句：${row3}`);
  const row2 = await rowText('cr-2');
  assert.equal(row2.includes(`${[...f_LONG_HEAD].slice(0, 60).join('')}…`), true, `摘要首句超过 60 个字符应截断并加「…」：${row2}`);
  assert.equal(row2.includes('第二个分句不应出现在历史行'), false, `历史行不应显示首句之后的内容：${row2}`);
  const row1 = await rowText('cr-1');
  assert.equal(row1.includes('已人工终止') && row1.includes('耗时 3m12s'), true, `人工终止的那一轮应显示结果与耗时：${row1}`);
  // 预期 3：展开某一轮之前没有读取明细的请求；任务列表数据里更早各轮只带历史行要显示的字段
  assert.equal(f_detailRequests(f).length, 0, '只展开历史列表不应读取任何一轮的明细');
  const view = await f.environment.http.request('GET', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  assert.equal(view.status, 200, '任务列表接口应可读取（装配护栏）');
  const payload = JSON.stringify(view.json);
  assert.equal(payload.includes('OUTPUT_OF_cr-4'), true, '最近一次的输出仍随任务列表数据下发（现有行为不变）');
  for (const id of ['cr-3', 'cr-2', 'cr-1']) {
    assert.equal(payload.includes(`OUTPUT_OF_${id}`), false, `任务列表数据里不应带更早各轮（${id}）的输出全文`);
  }
  assert.equal(payload.includes('SC-X-01 排序错误'), false, '任务列表数据里不应带更早各轮的逐条明细（保留失败用例名）');
  assert.equal(payload.includes('第二个分句不应出现在历史行'), false, '任务列表数据里不应带更早各轮的完整摘要（首句之后的内容）');
  // 输入：点 cr-3 的「查看输出」
  const row = region.locator('[data-run-id="cr-3"]');
  await row.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_tryWait(row.locator('.cron-run-detail'));
  await f_settle(f);
  // 预期 4：恰好一次读取这一轮明细的请求，明细显示在该行下方
  const requests = f_detailRequests(f);
  assert.deepEqual(requests.map((r) => r.path), ['/api/cron-tasks/ct-seed-1/runs/cr-3'], `点开某一轮才读取这一轮的明细：${JSON.stringify(requests)}`);
  const detail = await f_text(row.locator('.cron-run-detail'));
  assert.equal(detail.includes('OUTPUT_CR3'), true, `cr-3 的明细应显示这一轮的输出：${detail}`);
  assert.equal(detail.includes('保留失败：SC-X-01 排序错误'), true, `cr-3 的明细应显示保留失败的用例名：${detail}`);
  assert.equal(detail.includes('；第 1 轮重跑未取得结果：相关用例按仍失败处理'), true, `明细里应显示完整运行摘要：${detail}`);
  // 输入：收起后再展开
  await row.getByRole('button', { name: '收起输出', exact: true }).click();
  await f_settle(f);
  assert.equal(await row.locator('.cron-run-detail').count(), 0, '点「收起输出」后该行明细应收起');
  await row.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_settle(f);
  // 预期 5：已读到的明细不重复读取
  assert.equal(await row.locator('.cron-run-detail').count(), 1, '再点「查看输出」应直接显示已读到的明细');
  assert.equal(f_detailRequests(f).length, 1, '同一轮的明细读取请求应只有一次');
});

/**
 * 场景：同一轮运行在任务页结果区与「全局」面板之间对照——徽标、触发与耗时、计数、关联 Bug 一致；历史逐轮对应；
 * 同一轮展开的输出相同；全局面板现有展示不变。
 * 输入：【文件】一条任务 + 两轮运行（最近一次带覆盖率与耗时告警数据）；【界面】任务页结果区 → 展开历史 → 点开
 * cr-old；顶栏「全局」→ 展开同一轮。
 * 预期：任务页摘要包含全局面板最近一次摘要卡的徽标、「触发 … · 耗时 …」、计数、覆盖率说明、耗时告警首行与关联 Bug
 * 文字；历史运行 id 顺序与全局面板相同；cr-old 的输出文本两处相同且等于账本记录；全局面板仍有「复制结果与输出」按钮。
 * 单号：REQ-20261204-002（SPEC-03）。
 * 结果：实现前红灯（登记时已实测）；实现后跑绿（2026-12-05 实测）。 */
test('SC-04 任务页结果与全局面板同一轮运行一致', async function testTasksPageMatchesGlobalPanel(t) {
  const f = await i_openBoard(t, { seed: f_seedTwoRuns });
  await f_openCronTab(f, f_seededRow(f));
  const region = f_region(f, 'ct-seed-1');
  assert.equal(await region.count(), 1, '任务页应有这条任务的运行结果区（当前未实现）');
  const tasksText = await f_text(region);
  // 输入：任务页展开历史并点开 cr-old
  await region.getByRole('button', { name: '历史运行（1 轮）', exact: true }).click();
  await f_tryWait(region.locator('[data-run-id="cr-old"]'));
  const row = region.locator('[data-run-id="cr-old"]');
  await row.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_tryWait(row.locator('.cron-run-detail'));
  // 输入：打开全局面板并展开同一轮
  await f.page.locator('#btnGlobal').click();
  const global = f_globalRegion(f);
  await global.waitFor({ state: 'visible' });
  await f_tryWait(global.locator('[data-cron-latest]'));
  const globalRow = global.locator('[data-run-id="cr-old"]');
  await globalRow.getByRole('button', { name: '查看输出' }).click();
  await f_tryWait(globalRow.locator('.cron-run-detail'));
  // 预期 1：最近一次——徽标、「触发 … · 耗时 …」、计数、覆盖率说明、耗时告警首行、关联 Bug 两处一致
  const globalLatest = global.locator('[data-cron-latest]');
  const pieces = await Promise.all([
    f_text(globalLatest.locator('.cron-summary-head .cron-badge').first()),
    f_text(globalLatest.locator('.cron-summary-head .muted.small')),
    f_text(globalLatest.locator('.cron-counts')),
    f_text(globalLatest.locator('.cron-coverage-note')),
    f_text(globalLatest.locator('.cron-slow-cases-head')),
    f_text(globalLatest.locator('.cron-bug-note')),
  ]);
  const names = ['结果徽标', '触发时间与耗时', '用例计数', '覆盖率说明', '耗时告警首行', '关联 Bug'];
  pieces.forEach((piece, index) => {
    assert.equal(piece !== null && piece.length > 0, true, `全局面板的${names[index]}应可读取（护栏：现有展示不变）`);
    assert.equal(tasksText.includes(piece), true, `任务页结果区应包含与全局面板一致的${names[index]}「${piece}」：${tasksText}`);
  });
  // 预期 2：历史运行逐轮对应，顺序相同
  assert.deepEqual(await f_runIds(region), await f_runIds(global), '这条任务的历史运行应与全局面板按相同顺序逐轮对应');
  // 预期 3：同一轮展开的输出文本相同，且等于账本记录
  const [tasksOutput, globalOutput] = await Promise.all([
    f_text(row.locator('.cron-run-output')),
    f_text(globalRow.locator('.cron-run-output')),
  ]);
  assert.equal(tasksOutput, 'OUTPUT_OF_cr-old', `任务页 cr-old 的输出应与账本一致：${tasksOutput}`);
  assert.equal(tasksOutput, globalOutput, '同一轮运行在两处的输出文本应相同');
  // 预期 4：全局面板现有展示不变（护栏）
  assert.equal(await global.getByRole('button', { name: '复制结果与输出', exact: true }).count(), 1, '全局面板应保留「复制结果与输出」按钮');
  assert.equal(await global.locator('[data-cron-latest]').count(), 1, '全局面板应仍只有一张最近一次摘要卡');
});

/**
 * 场景：项目里有两条定时任务，账本里还有一条已删除任务的运行和一轮记着旧名字的运行——各任务的结果区只列自己的
 * 运行，改名前的运行仍归属原任务，已删除任务的运行不在任务页显示。
 * 输入：【文件】任务甲、乙；运行 o-1（已删除任务，最新）、a-1（甲，记着旧名字）、b-1（乙）、a-2（甲）；
 * 【界面】查看两块结果区并展开甲的历史；打开全局面板对照。
 * 预期：两块结果区各一；甲含 a-1（耗时 5m0s）且历史只有 a-2，不含乙的运行、旧名字与已删除任务的运行；乙只有 b-1
 * 且提示没有更早的运行记录；页面没有第三块结果区；已删除任务的那一轮只在全局面板可见。
 * 单号：REQ-20261204-002（SPEC-05）。
 * 结果：实现前红灯（登记时已实测）；实现后跑绿（2026-12-05 实测）。 */
test('SC-05 多条任务的运行各归各且改名与已删除任务不混淆', async function testRunsBelongToTheirOwnTask(t) {
  const f = await i_openBoard(t, { seed: f_seedTwoTasks });
  await f_openCronTab(f, f.page.locator('#runsView [data-task-id="ct-a"]'));
  const regionA = f_region(f, 'ct-a');
  const regionB = f_region(f, 'ct-b');
  assert.equal(await regionA.count(), 1, '任务甲的卡片下方应有运行结果区（当前未实现）');
  // 预期 1：甲的结果区只列甲的运行；记着旧名字的那一轮仍归属甲，但页面不显示旧名字
  const textA = await f_text(regionA);
  assert.equal(textA.includes('A1_SUMMARY_MARKER') && textA.includes('耗时 5m0s'), true, `任务甲的最近一次应是 a-1：${textA}`);
  for (const foreign of ['B1_SUMMARY_MARKER', 'ORPHAN_SUMMARY_MARKER', '旧名字任务']) {
    assert.equal(textA.includes(foreign), false, `任务甲的结果区不应出现「${foreign}」：${textA}`);
  }
  // 输入：展开甲的历史
  await regionA.getByRole('button', { name: '历史运行（1 轮）', exact: true }).click();
  await f_tryWait(regionA.locator('[data-run-id="a-2"]'));
  // 预期 2：甲的历史只有 a-2
  assert.deepEqual(await f_runIds(regionA), ['a-2'], '任务甲的历史应只有甲自己的更早运行 a-2');
  // 预期 3：乙只有一轮，提示没有更早的运行记录
  assert.equal(await regionB.count(), 1, '任务乙的卡片下方应有运行结果区');
  const textB = await f_text(regionB);
  assert.equal(textB.includes('B1_SUMMARY_MARKER'), true, `任务乙的最近一次应是 b-1：${textB}`);
  assert.equal(textB.includes('A1_SUMMARY_MARKER'), false, `任务乙的结果区不应混入任务甲的运行：${textB}`);
  assert.equal(textB.includes('没有更早的运行记录'), true, `只有一轮运行时应提示「没有更早的运行记录」：${textB}`);
  assert.equal(await regionB.getByRole('button', { name: /^历史运行/ }).count(), 0, '只有一轮运行时不应显示历史按钮');
  // 预期 4：页面只有两块结果区；已删除任务的那一轮不在任务页显示
  assert.equal(await f.page.locator('#runsView [data-cron-result]').count(), 2, '页面应只有两条任务各一块结果区，已删除任务没有结果区');
  const runsViewText = (await f.page.locator('#runsView').innerText()).replace(/\s+/g, ' ');
  assert.equal(runsViewText.includes('ORPHAN_SUMMARY_MARKER'), false, '已删除任务的运行记录不在任务页显示');
  // 输入：打开全局面板对照
  await f.page.locator('#btnGlobal').click();
  const global = f_globalRegion(f);
  await global.waitFor({ state: 'visible' });
  await f_tryWait(global.locator('[data-cron-latest]'));
  // 预期 5：已删除任务的那一轮仍可在全局面板查看（边界：任务页不显示，全局面板不变）
  const globalText = await f_text(global);
  assert.equal(globalText !== null && globalText.includes('ORPHAN_SUMMARY_MARKER'), true, '已删除任务的运行记录应仍可在全局面板查看');
});

/**
 * 场景：两种空态——任务还没有任何运行记录；项目里还没有定时任务。
 * 输入：【文件】情况 a：一条任务、没有运行账本；情况 b：没有任务配置；【界面】进入「定时任务」页签。
 * 预期：情况 a，结果区显示「暂无运行记录」，没有「查看输出」「历史运行」按钮，底部说明照常；情况 b，沿用现有空态
 * 卡片与「新建定时任务」入口，页面没有任何结果区，底部说明照常。
 * 单号：REQ-20261204-002（SPEC-07）。
 * 结果：实现前红灯（登记时已实测，情况 a 的结果区数量断言失败）；实现后跑绿（2026-12-05 实测）。 */
test('SC-06 无运行记录与无定时任务两种空态不报错', async function testEmptyStatesForNoRunsAndNoTasks(t) {
  // 输入：情况 a——有任务、没有运行记录
  const noRuns = await i_openBoard(t, { seed(fs) { f_seedTasks(fs, f_oneTask()); } });
  await f_openCronTab(noRuns, f_seededRow(noRuns));
  const region = f_region(noRuns, 'ct-seed-1');
  assert.equal(await region.count(), 1, '任务还没有运行记录时也应显示运行结果区（空态说明；当前未实现）');
  // 预期 1：空态说明，没有操作按钮，底部说明照常
  assert.equal(await f_text(region), '暂无运行记录', '没有运行记录时结果区应显示「暂无运行记录」');
  assert.equal(await region.getByRole('button').count(), 0, '没有运行记录时不应有「查看输出」和「历史运行」按钮');
  assert.equal(await f_footer(noRuns).count(), 1, '情况 a 底部说明应照常显示');
  // 输入：情况 b——没有定时任务
  const noTasks = await i_openBoard(t, {});
  await f_openCronTab(noTasks, noTasks.page.locator('#runsView .cron-panel .empty-card'));
  // 预期 2：沿用现有空态卡片与新建入口，页面没有任何结果区
  assert.equal(await noTasks.page.locator('#runsView [data-cron-result]').count(), 0, '没有定时任务时不应出现任何运行结果区');
  assert.equal(await noTasks.page.locator('#runsView .empty-card').innerText().then((text) => text.includes('还没有定时任务')), true, '没有定时任务时应显示现有空态卡片');
  assert.equal(await noTasks.page.getByRole('button', { name: '新建定时任务', exact: true }).count(), 1, '空态下应保留「新建定时任务」入口');
  assert.equal(await f_footer(noTasks).count(), 1, '情况 b 底部说明应照常显示');
});
