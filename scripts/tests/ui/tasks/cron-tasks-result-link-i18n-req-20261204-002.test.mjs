// REQ-20261204-002 定时测试运行结果在任务模块页面展示（Bug 直达与中英文）：浏览器黑盒用例（lite 链：真实页面 +
// 生产前后端）。入口：顶栏「任务」→「定时任务」页签 → 任务卡片下方的运行结果区。覆盖面：自动提 / 追加的 Bug 编号
// 用鼠标和键盘（回车、空格）直达条目详情，最近一次与历史明细里都可点（SPEC-04 正常）；已不存在的 Bug 编号沿用
// 条目详情既有的打开失败反馈（SPEC-04 异常）；切英文后结果区新增文案全部显示英文、账本数据不翻译（SPEC-08）。
// 展示面见 cron-tasks-result；运行态与明细读取见 cron-tasks-result-run。不 Mock 任何自研业务函数。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_BOARD_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_T0 = '2026-12-01T00:00:00.000Z';
// 读取某一轮明细的请求路径（README SPEC-02：/api/cron-tasks/<任务id>/runs/<运行id>）
const f_DETAIL_PATH = /^\/api\/cron-tasks\/[^/]+\/runs\/[^/]+$/;
// 汉字（英文界面下结果区不应残留；口径同 BUG-20261201-004 的页脚用例）
const f_HAN = /[\u4e00-\u9fff]/;
// 种子里的三条定时任务（英文用例用 ASCII 任务名，账本数据不翻译，便于判断残留的是界面文案）
const f_TASKS = [
  { id: 'ct-seed-1', name: '夜间全量测试', cron: '30 2 * * *', enabled: true },
  { id: 'ct-en-1', name: 'Nightly full test', cron: '30 2 * * *', enabled: true },
  { id: 'ct-en-2', name: 'Weekly regression', cron: '0 12 * * 1-5', enabled: true },
  { id: 'ct-en-3', name: 'Smoke check', cron: '15 8 * * *', enabled: true },
];
const f_BUG_A = 'BUG-20261120-001';
const f_BUG_B = 'BUG-20261120-002';
// 账本里记着、但看板里已经不存在的一个 Bug 编号
const f_BUG_GONE = 'BUG-20261120-009';
const f_ERROR_TEXT = 'SERVICE_UNAVAILABLE_MARKER';

// 私有：写任务配置（给定的任务）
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
    summary: `npm test 通过（通过 312 · 失败 0）_${id}`, failures: [], excludedCount: 0, bugIds: [],
    ...overrides,
  };
}

// 私有：一条任务 + 两轮带 Bug 的运行（最近一次自动提了两个 Bug；更早一轮追加到了既有 Bug）
const f_seedWithBugs = (fs) => {
  f_seedTasks(fs, [f_TASKS[0]]);
  f_seedRuns(fs, [
    f_run('cr-new', {
      trigger: 'manual', status: 'failed', exitCode: 1, bugIds: [f_BUG_A, f_BUG_B],
      test: { ran: true, pass: 311, fail: 3, output: 'OUTPUT_OF_cr-new' },
      failures: [1, 2].map((n) => ({ name: `SC-N-0${n} 失败用例`, file: 'scripts/tests/orphan-case.test.mjs', message: 'AssertionError', itemId: null, itemStatus: null, excluded: false, excludeReason: '' })),
    }),
    f_run('cr-old', { triggerAt: '2026-12-02T02:30:00.000Z', status: 'failed', exitCode: 1, durationMs: 60_000, bugIds: [f_BUG_A] }),
  ]);
};

// 私有：一条任务 + 一轮运行，关联的 Bug 编号在看板里已不存在
const f_seedWithGoneBug = (fs) => {
  f_seedTasks(fs, [f_TASKS[0]]);
  f_seedRuns(fs, [f_run('cr-new', { status: 'failed', exitCode: 1, bugIds: [f_BUG_GONE] })]);
};

// 私有：三条 ASCII 任务名的定时任务——两轮运行（最近一次手动失败、保留 2 条失败用例）、一轮运行、没有运行
function f_seedEnglish(fs) {
  f_seedTasks(fs, f_TASKS.slice(1));
  f_seedRuns(fs, [
    f_run('en-new', {
      taskId: 'ct-en-1', taskName: 'Nightly full test', trigger: 'manual', status: 'failed', exitCode: 1,
      test: { ran: true, pass: 310, fail: 4, output: 'OUTPUT_EN_NEW' },
      summary: 'npm test failed (2 kept failures); rerun round 1: 2 cases passed on rerun',
      failures: [1, 2].map((n) => ({ name: `SC-EN-0${n} failure case`, file: 'scripts/tests/orphan-case.test.mjs', message: 'AssertionError', itemId: null, itemStatus: null, excluded: false, excludeReason: '' })),
      rerun: { rounds: 1, passedOnRerun: [1, 2].map((n) => ({ name: `SC-FLK-0${n} flaky case`, file: 'scripts/tests/orphan-case.test.mjs', firstMessage: 'AssertionError', round: 1 })), output: '' },
    }),
    f_run('en-old', { taskId: 'ct-en-1', taskName: 'Nightly full test', triggerAt: '2026-12-02T02:30:00.000Z', durationMs: 60_000, test: { ran: true, pass: 312, fail: 0, output: 'OUTPUT_EN_OLD' }, summary: 'npm test passed (312 passed, 0 failed)' }),
    f_run('en-w1', { taskId: 'ct-en-2', taskName: 'Weekly regression', triggerAt: '2026-12-02T04:00:00.000Z', durationMs: 60_000, test: { ran: true, pass: 312, fail: 0, output: 'OUTPUT_EN_W1' }, summary: 'npm test passed' }),
  ]);
}

// 私有：等两帧渲染落定（只等待，不判定；加载是否完成由调用方的 waitFor 给出信号）
async function f_settle(f) {
  await f.page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

// 私有：顶栏「任务」→「定时任务」页签；loaded 是「列表已加载完成」的可观察信号（任务行）
async function f_openCronTab(f, loaded) {
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#runsView').waitFor({ state: 'visible' });
  await f.page.locator('#runsView [data-bmode="cron"]').click();
  await loaded.waitFor({ state: 'visible' });
  await f_settle(f);
}

// 私有：种子任务 ct-seed-1 的任务行（列表加载完成的信号）
const f_seededRow = (f) => f.page.locator('#runsView [data-task-id="ct-seed-1"]');
// 私有：某条任务的运行结果区（README 界面设计的定位契约：data-cron-result="<任务id>"）
const f_region = (f, taskId = 'ct-seed-1') => f.page.locator(`#runsView [data-cron-result="${taskId}"]`);
// 私有：结果区里某一轮历史行（README 界面设计的定位契约：data-run-id="<运行id>"）
const f_historyRow = (f, id) => f_region(f).locator(`[data-run-id="${id}"]`);
// 私有：条目详情抽屉的标题；给了标题文字时只匹配这条条目的详情（用来等详情打开）
const f_drawerTitle = (f, title) => f.page.locator('#drawer .drawer-title-row h2', title === undefined ? {} : { hasText: title });
// 私有：条目详情抽屉顶部的条目编号
const f_drawerId = (f) => f.page.locator('#drawer .card-top .cid').first();
// 私有：读取某一轮明细的请求（请求账本只读）
const f_detailRequests = (f) => f.requests('GET', f_DETAIL_PATH);

// 私有：尽力等待某个可观察条件；等不到不抛错，交给随后的断言给出结论
async function f_tryWait(locator, options = {}) {
  await locator.waitFor({ timeout: 2_000, ...options }).catch(() => { void 0; /* 等不到：由随后的断言报告 */ });
}

// 私有：读定位钩子的可见文字（空白归一）；钩子不存在或不唯一返回 null，由用例断言——读取处不等待、不判定
async function f_text(locator) {
  if (await locator.count() !== 1) return null;
  return (await locator.innerText()).replace(/\s+/g, ' ').trim();
}

// 私有：详情抽屉是否处于打开状态（打开时 #drawer 带 has-item，且渲染了标题行）
async function f_drawerOpen(f) {
  const cls = await f.page.locator('#drawer').getAttribute('class');
  return cls.includes('has-item') && (await f_drawerTitle(f).count()) > 0;
}

/**
 * 场景：最近一次运行自动提了两个 Bug，更早一轮追加到了既有 Bug——结果区里的 Bug 编号用鼠标点、用键盘回车都能打开
 * 这条 Bug 的条目详情，不新开浏览器页签。
 * 输入：【文件】一条任务 + 两轮带 Bug 的运行；看板里有这两个 Bug 条目；【界面】点最近一次摘要里的 BUG-20261120-002 →
 * 回到任务页 → 展开历史 → 点开 cr-old 的「查看输出」→ 聚焦 BUG-20261120-001 按回车。
 * 预期：编号是 role=button、tabindex=0 的链接，文字就是编号；点击后切到需求看板并弹出这条 Bug 的详情（编号与标题
 * 对得上），浏览器页签数不变；历史明细里的编号同样可点，回车打开对应的 Bug 详情。
 * 单号：REQ-20261204-002（SPEC-04）。
 * 结果：实现前红灯（登记时已实测）；实现后跑绿（2026-12-05 实测）。 */
test('SC-12 Bug编号鼠标点击与键盘回车都可直达条目详情', async function testBugLinkOpensItemDrawer(t) {
  const f = await i_openBoard(t, i_boardData({
    items: [
      i_item(1, { type: 'bug', id: f_BUG_A, title: '自动提的排序错误' }),
      i_item(2, { type: 'bug', id: f_BUG_B, title: '自动提的超时用例' }),
    ],
    seed: f_seedWithBugs,
  }));
  await f_openCronTab(f, f_seededRow(f));
  const region = f_region(f);
  assert.equal(await region.count(), 1, '任务卡片应有运行结果区（当前未实现）');
  // 预期 1：最近一次摘要里的 Bug 编号是链接——按钮语义、可聚焦，文字就是编号
  const linkB = region.locator(`[data-goto-item="${f_BUG_B}"]`);
  assert.equal(await linkB.count(), 1, `最近一次摘要里应有自动提的 Bug 链接 ${f_BUG_B}`);
  assert.equal(await linkB.getAttribute('role'), 'button', 'Bug 编号应按按钮语义提供给读屏（role=button）');
  assert.equal(await linkB.getAttribute('tabindex'), '0', 'Bug 编号应可用键盘聚焦（tabindex=0）');
  assert.equal(await f_text(linkB), f_BUG_B, 'Bug 链接的文字就是编号本身');
  // 基线：停留在任务页，详情抽屉未打开；记下浏览器页签数
  const pagesBefore = f.context.pages().length;
  assert.equal((await f.page.locator('#runsView').getAttribute('class')).includes('hidden'), false, '操作前应停留在任务模块页面');
  assert.equal(await f_drawerOpen(f), false, '操作前条目详情抽屉未打开');
  // 输入：鼠标点最近一次摘要里的 Bug 编号
  await linkB.click();
  await f_tryWait(f_drawerTitle(f, '自动提的超时用例'));
  await f_settle(f);
  // 预期 2：切到需求看板并弹出这条 Bug 的详情抽屉；不新开浏览器页签
  assert.equal(await f_drawerOpen(f), true, '点 Bug 编号后应打开条目详情抽屉');
  assert.equal(await f_text(f_drawerId(f)), f_BUG_B, '详情抽屉打开的应是点的这条 Bug');
  assert.equal(await f_text(f_drawerTitle(f)), '自动提的超时用例', '详情抽屉标题应是这条 Bug 的标题');
  assert.equal((await f.page.locator('#runsView').getAttribute('class')).includes('hidden'), true, '打开条目详情后应离开任务模块页面（切到需求看板）');
  assert.equal(await f.page.locator('#reqView').isVisible(), true, '需求看板应可见');
  assert.equal(f.context.pages().length, pagesBefore, '点 Bug 编号不应新开浏览器页签');
  // 输入：回到任务模块（页签仍停在「定时任务」），展开历史并点开 cr-old 的明细
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#runsView').waitFor({ state: 'visible' });
  await f_seededRow(f).waitFor({ state: 'visible' });
  await f_settle(f);
  const row = f_historyRow(f, 'cr-old');
  if (!(await row.isVisible())) await region.getByRole('button', { name: '历史运行（1 轮）', exact: true }).click();
  await row.waitFor({ state: 'visible' });
  if ((await row.locator('.cron-run-detail').count()) === 0) await row.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_tryWait(row.locator('.cron-run-detail'));
  const linkA = row.locator(`[data-goto-item="${f_BUG_A}"]`);
  assert.equal(await linkA.count(), 1, `历史明细里的 Bug 编号 ${f_BUG_A} 也应是可以打开条目详情的链接`);
  // 输入：键盘——聚焦历史明细里的 Bug 编号后按回车
  await linkA.focus();
  await f.page.keyboard.press('Enter');
  await f_tryWait(f_drawerTitle(f, '自动提的排序错误'));
  await f_settle(f);
  // 预期 3：回车等同于点击，打开的是这条既有 Bug 的详情
  assert.equal(await f_drawerOpen(f), true, '聚焦 Bug 编号按回车应打开条目详情抽屉');
  assert.equal(await f_text(f_drawerId(f)), f_BUG_A, '回车打开的应是聚焦的这条 Bug');
  assert.equal(await f_text(f_drawerTitle(f)), '自动提的排序错误', '回车打开的详情标题应是这条 Bug 的标题');
  assert.equal(f.context.pages().length, pagesBefore, '键盘打开条目详情同样不应新开浏览器页签');
});

/**
 * 场景：账本里记着的 Bug 编号在看板里已经不存在——点这个编号沿用条目详情既有的打开失败反馈。
 * 输入：【文件】一条任务 + 一轮运行，关联 BUG-20261120-009；看板里没有这条 Bug；【界面】聚焦该编号按空格。
 * 预期：提示「找不到 BUG-20261120-009（可用 atb list 查看全部条目）」；详情抽屉保持关闭（没有加载中残影、没有标题）；
 * 需求看板可见，页面照常可用。
 * 单号：REQ-20261204-002（SPEC-04）。
 * 结果：实现前红灯（登记时已实测）；实现后跑绿（2026-12-05 实测）。 */
test('SC-13 已不存在的Bug编号给出既有提示并保持详情关闭', async function testBugLinkToDeletedBugShowsNotFound(t) {
  const f = await i_openBoard(t, { seed: f_seedWithGoneBug });
  await f_openCronTab(f, f_seededRow(f));
  const region = f_region(f);
  assert.equal(await region.count(), 1, '任务卡片应有运行结果区（当前未实现）');
  // 基线：结果区里有这个编号的链接；详情抽屉未打开；没有提示在显示
  const link = region.locator(`[data-goto-item="${f_BUG_GONE}"]`);
  assert.equal(await link.count(), 1, `结果区应带账本里记录的 Bug 链接 ${f_BUG_GONE}`);
  assert.equal(await f_drawerOpen(f), false, '操作前条目详情抽屉未打开');
  assert.equal(await f.page.locator('#toast').isVisible(), false, '操作前没有提示在显示');
  // 输入：键盘——聚焦该编号后按空格
  await link.focus();
  await f.page.keyboard.press(' ');
  await f_tryWait(f.page.locator('#toast:not(.hidden)'));
  await f_settle(f);
  // 预期 1：沿用条目详情既有的打开失败提示
  const toast = await f_text(f.page.locator('#toast'));
  assert.equal(toast?.includes(`找不到 ${f_BUG_GONE}（可用 atb list 查看全部条目）`), true, `点已不存在的 Bug 编号应提示找不到该编号：${toast}`);
  // 预期 2：详情抽屉保持关闭
  assert.equal(await f_drawerOpen(f), false, '打开失败时详情抽屉应保持关闭');
  // 预期 3：页面照常可用——需求看板可见
  assert.equal(await f.page.locator('#reqView').isVisible(), true, '打开失败后页面照常可用（需求看板可见）');
});

/**
 * 场景：界面切到英文后，结果区的新增文案（历史运行、查看 / 收起输出、读取中、读取失败与重试、保留失败用例计数、
 * 空态、读屏名称）全部显示英文；账本数据（任务名、用例名、输出、运行摘要）保持原样。
 * 输入：【文件】三条 ASCII 任务名的定时任务——两轮运行、一轮运行、没有运行；【界面】进入页签 → 点顶栏语言按钮切英文 →
 * 展开历史 → 读取明细失败一次（【HTTP】503 注入一次）→ 重试（【HTTP】请求先挂起再放行）→ 展开最近一次输出。
 * 预期：读屏名称为「Run results: Nightly full test」；最近一次摘要、历史行、读取中、读取失败、重试后的明细与最近一次
 * 明细都是英文（按 README 界面设计的英文写法），没有汉字；一轮运行的任务提示「No earlier run records」；没有运行的
 * 任务显示「No run records yet」；输出等账本数据原样显示。
 * 单号：REQ-20261204-002（SPEC-08）。
 * 结果：实现前红灯（登记时已实测）；2026-12-05 修订定位与任务名预期后仍红一处——明细块「保留失败：」引导词
 * 未独占文本节点、英文残留中文（实现缺口，交回开发，见 design.md「分析裁定」），其余断言全部通过。 */
test('SC-14 切换英文后结果区新增文案全部显示英文', async function testResultRegionEnglishCopy(t) {
  const f = await i_openBoard(t, { seed: f_seedEnglish });
  await f_openCronTab(f, f.page.locator('#runsView [data-task-id="ct-en-1"]'));
  // 本例种子只有 ct-en-1/2/3 三条任务（f_TASKS.slice(1)），结果区定位到 ct-en-1
  const region = f_region(f, 'ct-en-1');
  assert.equal(await region.count(), 1, '任务卡片应有运行结果区（当前未实现）');
  assert.equal(f_detailRequests(f).length, 0, '操作前不应有读取明细的请求');
  // 输入：点顶栏语言按钮切英文；页签文字变成英文即语言切换已生效
  await f.page.locator('#btnLang').click();
  await f.page.locator('#runsView [data-bmode="cron"]', { hasText: 'Scheduled tests' }).waitFor({ state: 'visible' });
  await f_settle(f);
  // 预期 1：读屏名称与最近一次摘要是英文；任务名（账本数据）不翻译、只在读屏名称里出现
  assert.equal(await region.getAttribute('aria-label'), 'Run results: Nightly full test', '英文下结果区的读屏名称应为「Run results: <任务名>」');
  const latestText = await f_text(region);
  for (const line of ['Failed', 'Manual run', 'Retained failures: 2 case(s)', 'npm test failed (2 kept failures)']) {
    assert.equal(latestText.includes(line), true, `英文下最近一次摘要应包含「${line}」：${latestText}`);
  }
  assert.equal(latestText.includes('Nightly full test'), false, '结果区可见文字不应重复显示任务名（任务名只在读屏名称里）');
  assert.equal(/Triggered \d{2}-\d{2} \d{2}:\d{2} · duration 12m3s/.test(latestText), true, `英文下触发时间与耗时一行应为「Triggered … · duration …」：${latestText}`);
  assert.equal(f_HAN.test(latestText), false, `英文下最近一次摘要不应残留汉字：${latestText}`);
  // 输入：展开历史
  await region.getByRole('button', { name: 'Run history (1)', exact: true }).click();
  const row = region.locator('[data-run-id="en-old"]');
  await row.waitFor({ state: 'visible' });
  await f_tryWait(row.getByRole('button', { name: 'View output', exact: true }));
  await f_settle(f);
  // 预期 2：历史行是英文
  const rowText = await f_text(row);
  assert.equal(rowText.includes('Passed') && rowText.includes('duration 1m0s'), true, `英文下历史行应显示结果徽标与耗时：${rowText}`);
  assert.equal(f_HAN.test(rowText), false, `英文下历史行不应残留汉字：${rowText}`);
  // 输入：读取这一轮明细失败一次（服务暂时不可用）
  await f.environment.http.injectFault({ method: 'GET', path: f_DETAIL_PATH, status: 503, body: { error: f_ERROR_TEXT }, once: true });
  await row.getByRole('button', { name: 'View output', exact: true }).click();
  await f_tryWait(row.getByRole('button', { name: 'Retry', exact: true }));
  // 预期 3：读取失败的提示与「重试」是英文，原因（服务端数据）原样显示
  const failedText = await f_text(row);
  assert.equal(failedText.includes(`Failed to load run details: ${f_ERROR_TEXT}`), true, `英文下读取失败提示应为「Failed to load run details: <原因>」：${failedText}`);
  assert.equal(f_HAN.test(failedText), false, `英文下读取失败时不应残留汉字：${failedText}`);
  // 输入：点「重试」，请求先被闸门挂起再放行（故障由夹具随例卸载；闸门在用例结束时兜底放行）
  const gate = Promise.withResolvers();
  t.after(() => gate.resolve());
  await f.environment.http.injectFault({ method: 'GET', path: f_DETAIL_PATH, wait: gate.promise, once: true });
  await row.getByRole('button', { name: 'Retry', exact: true }).click();
  await f_tryWait(row.getByText('Loading output…', { exact: true }));
  // 预期 4：读取中的提示是英文
  const loadingText = await f_text(row);
  assert.equal(loadingText.includes('Loading output…'), true, `英文下读取期间应显示「Loading output…」：${loadingText}`);
  assert.equal(f_HAN.test(loadingText), false, `英文下读取期间不应残留汉字：${loadingText}`);
  const late = f.page.waitForResponse((response) => response.request().method() === 'GET' && f_DETAIL_PATH.test(new URL(response.url()).pathname));
  gate.resolve();
  await late;
  await f_tryWait(row.locator('.cron-run-detail'));
  await f_tryWait(row.getByRole('button', { name: 'Hide output', exact: true }));
  await f_settle(f);
  // 预期 5：重试成功后该行显示明细，按钮变为「Hide output」；输出（账本数据）原样显示
  const detailText = await f_text(row.locator('.cron-run-detail'));
  assert.equal((detailText ?? '').includes('OUTPUT_EN_OLD'), true, `英文下重试成功后应显示这一轮的输出：${detailText}`);
  assert.equal(await row.getByRole('button', { name: 'Hide output', exact: true }).count(), 1, '英文下展开后历史行的按钮应变为「Hide output」');
  assert.equal(await row.getByRole('button', { name: 'Retry', exact: true }).count(), 0, '重试成功后不再显示「Retry」');
  // 输入：展开最近一次的输出
  await region.getByRole('button', { name: 'View output', exact: true }).click();
  await f_tryWait(region.getByRole('button', { name: 'Hide output', exact: true }).nth(1));
  await f_settle(f);
  // 预期 6：最近一次明细是英文（保留失败清单的引导词沿用既有词条），输出原样显示
  const expandedText = await f_text(region);
  assert.equal(expandedText.includes('Kept failures: '), true, `英文下最近一次明细应显示「Kept failures: 」：${expandedText}`);
  assert.equal(expandedText.includes('SC-EN-01 failure case') && expandedText.includes('OUTPUT_EN_NEW'), true, `明细里的用例名与输出（账本数据）应原样显示：${expandedText}`);
  assert.equal(await region.getByRole('button', { name: 'Hide output', exact: true }).count(), 2, '英文下最近一次与历史行的按钮都应是「Hide output」');
  assert.equal(f_HAN.test(expandedText), false, `英文下展开后的结果区不应残留汉字：${expandedText}`);
  // 预期 7：一轮运行与没有运行两种情况的英文
  const single = f_region(f, 'ct-en-2');
  const empty = f_region(f, 'ct-en-3');
  assert.equal(await single.count(), 1, '一轮运行的任务也应有运行结果区');
  assert.equal(await empty.count(), 1, '没有运行的任务也应有运行结果区（空态说明）');
  const singleText = await f_text(single);
  assert.equal(singleText.includes('No earlier run records'), true, `英文下只有一轮运行时应提示「No earlier run records」：${singleText}`);
  assert.equal(await f_text(empty), 'No run records yet', '英文下没有运行记录时应显示「No run records yet」');
  // 预期 8：三块结果区的文字与读屏名称都没有汉字
  const regions = f.page.locator('#runsView [data-cron-result]');
  assert.equal(await regions.count(), 3, '三条任务各有一块结果区');
  const texts = await regions.evaluateAll((nodes) => nodes.map((node) => `${node.getAttribute('aria-label') || ''} | ${node.innerText.replace(/\s+/g, ' ')}`));
  texts.forEach((text, index) => {
    assert.equal(f_HAN.test(text), false, `英文下第 ${index + 1} 块结果区（文字与读屏名称）不应残留汉字：${text}`);
  });
});
