// REQ-20261204-002 定时测试运行结果在任务模块页面展示（运行态与明细读取）：浏览器黑盒用例（lite 链：真实页面 +
// 生产前后端）。环境边界经 litenvi-node：npm 用户命令替身以闸门挂起或立即返回受控 TAP（命令边界，不替换调度、
// 执行、落账逻辑）；时钟边界经 node:module register hook 向 scripts/lib/cron-tasks.mjs 注入 lite-timer 遮蔽绑定
//（与 cron-run-trigger 同型装配）；页面周期定时由预装暂停的页面时钟驱动（REQ-20261208-006），经 i_runPollCycle 推进并等刷新落定；读取明细的请求失败或
// 迟到经 HTTP 门面故障注入控制。覆盖面：运行中与运行结束（SPEC-09）、明细读取失败与重试（SPEC-10）、读取中的
// 收起 / 迟到响应 / 不重复读取（SPEC-11）、轮询重绘保持展开且查看不产生写请求（SPEC-12）。
// 展示面见 cron-tasks-result；Bug 直达与英文见 cron-tasks-result-link-i18n。不 Mock 任何自研业务函数。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_BOARD_ROOT, i_openBoard, i_runPollCycle } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（仅 cron-tasks.mjs；与 cron-run-trigger 同型装配）
const f_CRON_MODULE = new URL('../../../lib/cron-tasks.mjs', import.meta.url).href;
const f_timerPrepend = `import { setTimeout, clearTimeout, setInterval, clearInterval, Date } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-timer.mjs'))};\n`;
register('data:text/javascript,' + encodeURIComponent(`
export async function load(url, context, next) {
  const result = await next(url, context);
  if (url === ${JSON.stringify(f_CRON_MODULE)}) return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_T0 = '2026-12-01T00:00:00.000Z';
const f_EPOCH = Date.parse('2026-12-04T09:30:05.000Z'); // 虚拟开始时刻 09:30:05（所在分钟不回溯触发）
const f_TASK_NAME = '夜间全量测试';
// 种子任务的 cron 取极少命中的时刻，用例内的时钟推进不会触发了到点运行
const f_SEED_TASK = { id: 'ct-seed-1', name: f_TASK_NAME, cron: '0 3 1 1 *', enabled: true };
// 读取某一轮明细的请求路径（README SPEC-02：/api/cron-tasks/<任务id>/runs/<运行id>）
const f_DETAIL_PATH = /^\/api\/cron-tasks\/[^/]+\/runs\/[^/]+$/;
const f_CRON_WRITE_PATH = /^\/api\/cron-tasks/;
const f_TAP_OK = ['TAP version 13', 'ok 1 - a', 'ok 2 - b', 'ok 3 - c', '# tests 3', '# pass 3', '# fail 0', ''].join('\n');
const f_ERROR_TEXT = '运行明细暂不可用（模拟）';

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_runs = (f) => (f.environment.fs.exists(f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);

// 私有：一条已结束运行的账本记录（字段口径同 REQ-20261030-001 SPEC-03）；输出与摘要里带运行 id 便于分辨
function f_run(id, overrides) {
  return {
    id, taskId: 'ct-seed-1', taskName: f_TASK_NAME,
    triggerAt: '2026-12-03T02:30:00.000Z', startedAt: '2026-12-03T02:30:01.000Z', finishedAt: '2026-12-03T02:42:04.000Z',
    status: 'ok', exitCode: 0, durationMs: 60_000, lint: { ok: true, error: '' },
    test: { ran: true, pass: 3, fail: 0, output: `OUTPUT_${id.toUpperCase()}_MARKER` },
    summary: `SUMMARY_${id.toUpperCase()}_MARKER`, failures: [], excludedCount: 0, bugIds: [],
    ...overrides,
  };
}

// 私有：写任务配置与运行账本
function f_seed(fs, runs) {
  fs.writeFileSync(f_TASKS_FILE, JSON.stringify({
    version: 1, tasks: [{ createdAt: f_T0, updatedAt: f_T0, activatedAt: f_T0, lastHandledAt: null, ...f_SEED_TASK }],
  }));
  fs.writeFileSync(f_RUNS_FILE, JSON.stringify({
    version: 1, runs, deferrals: [], skipped: [], trimmed: { runs: 0, deferrals: 0, lastTrimmedAt: null },
  }));
}

// 私有：一条任务 + 上一轮已通过的运行（cr-old）
const f_seedOldRun = (fs) => f_seed(fs, [f_run('cr-old', { summary: 'npm test 通过（通过 3 · 失败 0）' })]);

// 私有：一条任务 + 两轮运行（最近一次 cr-new 通过，更早一轮 cr-old 失败）
const f_seedTwoRuns = (fs) => f_seed(fs, [
  f_run('cr-new', { triggerAt: '2026-12-03T02:30:00.000Z' }),
  f_run('cr-old', {
    triggerAt: '2026-12-02T02:30:00.000Z', status: 'failed', exitCode: 1,
    test: { ran: true, pass: 2, fail: 1, output: 'OUTPUT_OLD_MARKER' },
    summary: 'npm test 失败（保留 1 条失败用例）；第二个分句 OLD_SECOND',
    failures: [{ name: 'SC-X-01 排序错误', file: 'scripts/tests/orphan-case.test.mjs', message: 'AssertionError', itemId: null, itemStatus: null, excluded: false, excludeReason: '' }],
    bugIds: [],
  }),
]);

// 私有：一条任务 + 三轮运行（最近一次 cr-new，其后 cr-mid、cr-old）
const f_seedThreeRuns = (fs) => f_seed(fs, [
  f_run('cr-new', { triggerAt: '2026-12-03T02:30:00.000Z' }),
  f_run('cr-mid', { triggerAt: '2026-12-02T02:30:00.000Z' }),
  f_run('cr-old', { triggerAt: '2026-12-01T02:30:00.000Z', status: 'failed', exitCode: 1, summary: 'npm test 失败（保留 1 条失败用例）' }),
]);

// npm 用户命令替身：记录每次 argv；gate 非空时挂起等测试释放（模拟长跑的定时测试）
function f_setupNpm(options) {
  options.fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // REQ-20261209-001 两段编排：启动前检查脚本配置
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      options.calls.push([...argv]);
      if (argv[0] === 'run' && argv[1] === 'lint') { // REQ-20261209-001 两段编排：lint 段即时通过
        proc.emit('exit', 0, null);
        proc.emit('close', 0, null);
        return;
      }
      if (options.stdout) proc.stdout.write(options.stdout);
      if (options.gate) { options.gate.push(proc); return; }
      proc.emit('exit', 0, null);
      proc.emit('close', 0, null);
    },
  });
}

// 私有：释放挂起的 npm 替身（按通过结束）
const f_release = (gate) => {
  for (const proc of gate.splice(0)) { proc.emit('exit', 0, null); proc.emit('close', 0, null); }
};

// 私有：虚拟时钟固定在开始时刻；用例结束交还真实时钟
async function f_mockClock(t) {
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
}

// 私有：等两帧渲染落定（只等待，不判定；加载是否完成由调用方的 waitFor 给出信号）。
// REQ-20261208-006 陷阱 2：page.clock 暂停后接管主世界 rAF，帧观察改由时钟推进驱动（两个帧窗口）。
async function f_settle(f) {
  await f.page.clock.runFor(32);
}

// 私有：顶栏「任务」→「定时任务」页签。页面周期定时由预装暂停的页面时钟驱动（REQ-20261208-006），定时任务列表随主轮询加载，
// 所以进入页签后手动推进一轮轮询，再等种子任务行出现（列表加载完成）
async function f_openCronTab(f) {
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#runsView').waitFor({ state: 'visible' });
  await f.page.locator('#runsView [data-bmode="cron"]').click();
  await i_runPollCycle(f);
  await f_row(f).waitFor({ state: 'visible' });
  await f_settle(f);
}

// 私有：种子任务的任务行
const f_row = (f) => f.page.locator('#runsView [data-task-id="ct-seed-1"]');
// 私有：种子任务的运行结果区（README 界面设计的定位契约：data-cron-result="<任务id>"）
const f_region = (f) => f.page.locator('#runsView [data-cron-result="ct-seed-1"]');
// 私有：结果区里某一轮历史行
const f_historyRow = (f, id) => f_region(f).locator(`[data-run-id="${id}"]`);
// 私有：一组定位钩子的 data-run-id，按页面顺序
const f_runIds = (locator) => locator.locator('[data-run-id]').evaluateAll((nodes) => nodes.map((node) => node.dataset.runId));
// 私有：读取某一轮明细的请求（请求账本只读）
const f_detailRequests = (f) => f.requests('GET', f_DETAIL_PATH);
// 私有：点「立即运行」之后新产生的那一轮运行记录（种子运行的 id 是已知的三个）
const f_SEED_RUN_IDS = ['cr-old', 'cr-new', 'cr-mid'];
const f_freshRun = (f) => f_runs(f).filter((run) => !f_SEED_RUN_IDS.includes(run.id))[0];

// 私有：尽力等待某个可观察条件；等不到不抛错，交给随后的断言给出结论
async function f_tryWait(locator, options = {}) {
  await locator.waitFor({ timeout: 2_000, ...options }).catch(() => { void 0; /* 等不到：由随后的断言报告 */ });
}

// 私有：读定位钩子的可见文字（空白归一）；钩子不存在或不唯一返回 null，由用例断言——读取处不等待、不判定
async function f_text(locator) {
  if (await locator.count() !== 1) return null;
  return (await locator.innerText()).replace(/\s+/g, ' ').trim();
}

// 私有：等新产生的那一轮运行落入终态（装配等待）
async function f_waitFreshRunFinished(f) {
  await expect.poll(() => f_freshRun(f)?.status, { message: '等待这一轮运行结束（装配等待）' }).toMatch(/^(ok|failed|aborted)$/);
}

/**
 * 场景：从任务行点「立即运行」，定时测试挂着不结束；结果区显示运行中；结束后同一位置显示这一轮结果。
 * 输入：【文件】一条启用的定时任务 + 上一轮已通过的运行；【命令】npm 替身挂起后以通过的 TAP 结束；
 * 【界面】任务行「立即运行」→ 展开「历史运行」；【时钟】虚拟时钟固定，轮询手动推进。
 * 预期：运行期间结果区的最近一次位置显示「运行中」与手动触发，不显示用例计数和「查看输出」；上一轮进入历史
 * （历史运行（1 轮）里是 cr-old）；运行结束后同一位置显示「通过」、「3 通过 / 0 失败」并恢复「查看输出」。
 * 单号：REQ-20261204-002（SPEC-09）。
 * 结果：实现前红灯（登记时已实测）；实现后跑绿（2026-12-05 实测）。 */
test('SC-07 运行中显示运行状态结束后同一位置显示结果', async function testRunningRunShowsRunningThenResult(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => f_release(gate));
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedOldRun, setup({ fs }) { f_setupNpm({ fs, stdout: f_TAP_OK, calls, gate }); } });
  await f_openCronTab(f);
  const region = f_region(f);
  assert.equal(await region.count(), 1, '任务卡片应有运行结果区（当前未实现）');
  assert.equal(f_runs(f).length, 1, '操作前应只有上一轮运行记录');
  assert.equal(calls.length, 0, '操作前不应调用 npm');
  // 输入：任务行点「立即运行」，npm 替身挂起不结束
  const row = f_row(f);
  await row.getByRole('button', { name: `立即运行：${f_TASK_NAME}`, exact: true }).click();
  await row.getByRole('button', { name: '终止', exact: true }).waitFor({ state: 'visible' });
  assert.equal(f_runs(f).length, 2, '点「立即运行」后应新增一轮运行记录');
  // 预期 1：结果区的最近一次位置显示运行中
  const runningText = await f_text(region);
  assert.equal(runningText.includes('运行中') && runningText.includes('手动触发'), true, `运行期间结果区应显示「运行中」与手动触发：${runningText}`);
  assert.equal(/\d+ 通过 \/ \d+ 失败/.test(runningText), false, `运行期间不应显示用例计数：${runningText}`);
  assert.equal(await region.getByRole('button', { name: '查看输出', exact: true }).count(), 0, '运行期间这一轮没有可查看的输出');
  // 输入：展开历史运行
  await region.getByRole('button', { name: '历史运行（1 轮）', exact: true }).click();
  await f_tryWait(f_historyRow(f, 'cr-old'));
  // 预期 2：上一轮已结束的结果进入历史，仍可查看
  assert.deepEqual(await f_runIds(region), ['cr-old'], '运行期间上一轮结果应在历史运行里');
  // 输入：释放闸门，npm 以通过的 TAP 结束；推进一轮轮询
  f_release(gate);
  await f_waitFreshRunFinished(f);
  await i_runPollCycle(f);
  // 预期 3：同一位置显示这一轮结果，并恢复「查看输出」（最近一次与历史行各一个）
  const doneText = await f_text(region);
  assert.equal(doneText.includes('3 通过 / 0 失败'), true, `运行结束后应显示这一轮的用例计数：${doneText}`);
  assert.equal(await region.getByText('通过', { exact: true }).count() >= 1, true, `运行结束后最近一次应显示「通过」结果徽标：${doneText}`);
  assert.equal(doneText.includes('运行中'), false, `运行结束后不应再显示运行中：${doneText}`);
  assert.equal(await region.getByRole('button', { name: '查看输出', exact: true }).count(), 2, '运行结束后最近一次应恢复「查看输出」（与历史行各一个）');
});

/**
 * 场景：手动运行挂着不结束时，从任务行「终止」并二次确认；结果区显示这一轮已人工终止。
 * 输入：【文件】一条启用的定时任务 + 上一轮已通过的运行；【命令】npm 替身挂起；【界面】「立即运行」→「终止」→ 确认。
 * 预期：终止落账后，结果区的最近一次位置显示「已人工终止」，不再显示运行中；历史里仍是上一轮 cr-old。
 * 单号：REQ-20261204-002（SPEC-09）。
 * 结果：实现前红灯（登记时已实测）；实现后跑绿（2026-12-05 实测）。 */
test('SC-08 运行被人工终止后结果区显示已人工终止', async function testAbortedRunShowsInResultRegion(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => f_release(gate));
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedOldRun, setup({ fs }) { f_setupNpm({ fs, stdout: f_TAP_OK, calls, gate }); } });
  await f_openCronTab(f);
  const region = f_region(f);
  assert.equal(await region.count(), 1, '任务卡片应有运行结果区（当前未实现）');
  assert.equal(f_runs(f).length, 1, '操作前应只有上一轮运行记录');
  const row = f_row(f);
  // 输入：「立即运行」→ 任务行「终止」→ 二次确认
  await row.getByRole('button', { name: `立即运行：${f_TASK_NAME}`, exact: true }).click();
  await row.getByRole('button', { name: '终止', exact: true }).waitFor({ state: 'visible' });
  await row.getByRole('button', { name: '终止', exact: true }).click();
  await f.page.getByRole('dialog').getByRole('button', { name: '终止', exact: true }).click();
  await expect.poll(() => f_freshRun(f)?.status, { message: '等待终止落账（装配等待）' }).toBe('aborted');
  f_release(gate);
  await i_runPollCycle(f);
  // 预期：最近一次位置显示已人工终止，不再显示运行中
  const abortedText = await f_text(region);
  assert.equal(abortedText.includes('已人工终止'), true, `人工终止后结果区应显示「已人工终止」：${abortedText}`);
  assert.equal(abortedText.includes('运行中'), false, `人工终止后不应再显示运行中：${abortedText}`);
});

/**
 * 场景：展开历史后点某一轮「查看输出」，读取明细的请求失败——该行留在原位并给出原因与「重试」；其余行和最近一次
 * 照常可用；点「重试」后读到明细。
 * 输入：【文件】一条任务 + 三轮运行；【HTTP】读取 cr-old 明细的请求第一次返回 503（注入一次）；
 * 【界面】展开历史 → 点 cr-old 的「查看输出」→ 点 cr-mid 的「查看输出」→ 点 cr-old 的「重试」。
 * 预期：cr-old 行显示「运行明细读取失败：<原因>」和「重试」，不显示空白输出块；此时只发出一次读取请求；cr-mid
 * 照常读到明细；最近一次摘要不受影响；重试后 cr-old 的明细显示输出，读取请求共三次。
 * 单号：REQ-20261204-002（SPEC-10）。
 * 结果：实现前红灯（登记时已实测）；实现后跑绿（2026-12-05 实测）。 */
test('SC-09 明细读取失败时留在原行并可重试', async function testDetailLoadFailureOffersRetry(t) {
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedThreeRuns });
  await f_openCronTab(f);
  const region = f_region(f);
  assert.equal(await region.count(), 1, '任务卡片应有运行结果区（当前未实现）');
  assert.equal(f_detailRequests(f).length, 0, '操作前不应有读取明细的请求');
  // 输入：展开历史；读取 cr-old 明细的请求第一次失败（服务暂时不可用）
  await region.getByRole('button', { name: '历史运行（2 轮）', exact: true }).click();
  const row = f_historyRow(f, 'cr-old');
  await row.waitFor({ state: 'visible' });
  await f.environment.http.injectFault({ method: 'GET', path: f_DETAIL_PATH, status: 503, body: { error: f_ERROR_TEXT }, once: true });
  await row.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_tryWait(row.getByRole('button', { name: '重试', exact: true }));
  // 预期 1：该行留在原位，显示失败原因与重试；不显示空白输出块
  const rowText = await f_text(row);
  assert.equal(rowText.includes(`运行明细读取失败：${f_ERROR_TEXT}`), true, `读取失败应在该行显示原因：${rowText}`);
  assert.equal(await row.getByRole('button', { name: '重试', exact: true }).count(), 1, '读取失败时应提供「重试」');
  assert.equal(await row.locator('.cron-run-output').count(), 0, '读取失败时不应显示空白的输出块');
  assert.equal(f_detailRequests(f).length, 1, '失败这一次应只发出一次读取请求');
  assert.equal((await f_text(region))?.includes('SUMMARY_CR-NEW_MARKER'), true, '读取失败不影响最近一次结果的显示');
  // 输入：点 cr-mid 的「查看输出」（其余行照常可用）
  const midRow = f_historyRow(f, 'cr-mid');
  await midRow.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_tryWait(midRow.locator('.cron-run-detail'));
  assert.equal((await f_text(midRow.locator('.cron-run-detail')) ?? '').includes('OUTPUT_CR-MID_MARKER'), true, '读取失败不影响其余历史行查看明细');
  assert.equal(await row.getByRole('button', { name: '重试', exact: true }).count(), 1, '查看其余行后，失败的那一行仍保留重试入口');
  // 输入：点「重试」
  await row.getByRole('button', { name: '重试', exact: true }).click();
  await f_tryWait(row.locator('.cron-run-detail'));
  // 预期 2：重试成功后按正常口径展开明细
  const retried = await f_text(row.locator('.cron-run-detail'));
  assert.equal((retried ?? '').includes('OUTPUT_CR-OLD_MARKER'), true, `重试成功后应显示这一轮的输出：${retried}`);
  assert.equal(await row.getByRole('button', { name: '重试', exact: true }).count(), 0, '重试成功后不再显示「重试」');
  assert.equal(f_detailRequests(f).length, 3, '重试应再读取一次（失败一次、cr-mid 一次、重试一次）');
});

/**
 * 场景：点某一轮「查看输出」后明细还没读到就点「收起输出」；随后迟到的明细不会把已收起的行重新展开；再点开直接
 * 显示已读到的明细，不重复读取。
 * 输入：【文件】一条任务 + 两轮运行；【HTTP】读取 cr-old 明细的请求被闸门挂起，收起后才放行；
 * 【界面】展开历史 → cr-old「查看输出」→「收起输出」→ 放行 → 再点「查看输出」。
 * 预期：读取期间该行显示「输出加载中…」；收起后读取中提示消失；迟到响应到达后该行仍是收起；再点开直接显示
 * 含输出标记的明细；cr-old 的读取请求自始至终只有一次。
 * 单号：REQ-20261204-002（SPEC-11）。
 * 结果：实现前红灯（登记时已实测）；实现后跑绿（2026-12-05 实测）。 */
test('SC-10 读取中收起后迟到响应不重开且不重复读取', async function testLateDetailResponseDoesNotReopenCollapsedRow(t) {
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTwoRuns });
  await f_openCronTab(f);
  const region = f_region(f);
  assert.equal(await region.count(), 1, '任务卡片应有运行结果区（当前未实现）');
  assert.equal(f_detailRequests(f).length, 0, '操作前不应有读取明细的请求');
  await region.getByRole('button', { name: '历史运行（1 轮）', exact: true }).click();
  const row = f_historyRow(f, 'cr-old');
  await row.waitFor({ state: 'visible' });
  // 输入：读取明细的请求被闸门挂起；点「查看输出」（故障由夹具随例卸载；闸门在用例结束时兜底放行）
  const gate = Promise.withResolvers();
  t.after(() => gate.resolve());
  await f.environment.http.injectFault({ method: 'GET', path: f_DETAIL_PATH, wait: gate.promise, once: true });
  await row.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_tryWait(row.getByText('输出加载中…', { exact: true }));
  // 预期 1：读取期间显示「输出加载中…」
  const loadingText = await f_text(row);
  assert.equal(loadingText.includes('输出加载中…'), true, `读取期间该行应显示「输出加载中…」：${loadingText}`);
  assert.equal(await row.locator('.cron-run-output').count(), 0, '读到之前不应显示空白的输出块');
  // 输入：读取中点「收起输出」
  await row.getByRole('button', { name: '收起输出', exact: true }).click();
  await f_settle(f);
  assert.equal(await row.locator('.cron-run-detail').count(), 0, '点「收起输出」后该行应立即收起');
  assert.equal((await f_text(row))?.includes('输出加载中…'), false, '收起后不应再显示读取中提示');
  // 输入：放行被挂起的请求（迟到响应）
  const late = f.page.waitForResponse((response) => response.request().method() === 'GET' && f_DETAIL_PATH.test(new URL(response.url()).pathname));
  gate.resolve();
  await late;
  await f_settle(f);
  // 预期 2：已收起的行不被迟到响应重新展开
  assert.equal(await row.locator('.cron-run-detail').count(), 0, '迟到响应不应把已收起的行重新展开');
  assert.equal(f_detailRequests(f).length, 1, '迟到的这次读取是 cr-old 唯一的一次请求');
  // 输入：再点「查看输出」
  await row.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_tryWait(row.locator('.cron-run-detail'));
  // 预期 3：直接显示已读到的明细，不重复读取
  const reopened = await f_text(row.locator('.cron-run-detail'));
  assert.equal((reopened ?? '').includes('OUTPUT_OLD_MARKER'), true, `再点开应直接显示已读到的明细：${reopened}`);
  assert.equal(f_detailRequests(f).length, 1, '同一轮的明细读取请求应只有一次');
});

/**
 * 场景：已经展开最近一次明细、历史运行和某一轮明细时，面板重绘（数据不变的重绘、轮询刷新、新一轮跑完后的刷新）
 * 都不打断阅读；查看与展开只发读取请求，唯一的写请求是手动点的那次「立即运行」。
 * 输入：【文件】一条任务 + 两轮运行；【命令】npm 替身立即通过；【界面】展开最近一次「查看输出」、
 * 「历史运行」、cr-old「查看输出」→ 打开再取消「新建定时任务」表单 → 推进一轮轮询 → 「立即运行」→ 推进一轮轮询。
 * 预期：每次重绘后历史保持展开、cr-old 的明细保持显示且不重复读取；新一轮成为最近一次（默认收起，显示
 * 「3 通过 / 0 失败」），原来展开的 cr-new 带着明细进入历史；期间 PUT / DELETE 请求为零，POST 只有
 * /api/cron-tasks/ct-seed-1/run 一次。
 * 单号：REQ-20261204-002（SPEC-12）。
 * 结果：实现前红灯（登记时已实测）；实现后跑绿（2026-12-05 实测）。 */
test('SC-11 轮询重绘保持展开状态且查看不产生写请求', async function testPollingKeepsExpandedStateWithoutWrites(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTwoRuns, setup({ fs }) { f_setupNpm({ fs, stdout: f_TAP_OK, calls }); } });
  await f_openCronTab(f);
  const region = f_region(f);
  assert.equal(await region.count(), 1, '任务卡片应有运行结果区（当前未实现）');
  assert.equal(f_detailRequests(f).length, 0, '操作前不应有读取明细的请求');
  // 输入：展开最近一次明细、历史运行与 cr-old 的明细
  await region.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_tryWait(region.locator('.cron-run-detail'));
  await region.getByRole('button', { name: '历史运行（1 轮）', exact: true }).click();
  const row = f_historyRow(f, 'cr-old');
  await row.waitFor({ state: 'visible' });
  await row.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_tryWait(row.locator('.cron-run-detail'));
  // 输入：打开再取消「新建定时任务」表单（整个面板重绘，数据不变）；推进一轮轮询
  await f.page.getByRole('button', { name: '新建定时任务', exact: true }).click();
  await f.page.locator('#runsView [data-cron-form]').waitFor({ state: 'visible' });
  await f.page.locator('#runsView #cronFormCancel').click();
  await f.page.locator('#runsView [data-cron-form]').waitFor({ state: 'detached' });
  await i_runPollCycle(f);
  // 预期 1：重绘后展开状态与已读到的明细保持，不重新读取
  assert.deepEqual(await f_runIds(region), ['cr-old'], '面板重绘后历史运行应保持展开');
  assert.equal((await f_text(row.locator('.cron-run-detail')) ?? '').includes('OUTPUT_OLD_MARKER'), true, '面板重绘后 cr-old 已读到的明细应保持显示');
  assert.equal(await region.locator('.cron-run-detail').count(), 2, '面板重绘后最近一次与 cr-old 的明细都应保持展开');
  assert.equal(f_detailRequests(f).length, 1, '面板重绘不应重新读取 cr-old 的明细');
  // 输入：任务行「立即运行」（新一轮立即通过），推进一轮轮询
  await f_row(f).getByRole('button', { name: `立即运行：${f_TASK_NAME}`, exact: true }).click();
  await f_waitFreshRunFinished(f);
  await i_runPollCycle(f);
  // 预期 2：新一轮成为最近一次且默认收起；原来展开的 cr-new 带着明细进入历史，cr-old 的明细保持且不重复读取
  const afterText = await f_text(region);
  assert.equal(afterText.includes('3 通过 / 0 失败'), true, `新一轮结束后应成为最近一次：${afterText}`);
  assert.deepEqual(await f_runIds(region), ['cr-new', 'cr-old'], '新一轮跑完后历史应从新到旧列出 cr-new 与 cr-old');
  const movedRow = f_historyRow(f, 'cr-new');
  assert.equal((await f_text(movedRow.locator('.cron-run-detail')) ?? '').includes('OUTPUT_CR-NEW_MARKER'), true, '原来展开的 cr-new 应带着明细进入历史');
  assert.equal((await f_text(row.locator('.cron-run-detail')) ?? '').includes('OUTPUT_OLD_MARKER'), true, 'cr-old 已读到的明细应保持显示');
  assert.equal(f_detailRequests(f).filter((request) => request.path.endsWith('/cr-old')).length, 1, 'cr-old 的明细读取请求自始至终只有一次');
  // 预期 3：查看与展开只发读取请求——唯一的写请求是手动点的那次「立即运行」
  assert.equal(f.requests('PUT', f_CRON_WRITE_PATH).length, 0, '查看与展开结果不应发出修改任务的请求');
  assert.equal(f.requests('DELETE', f_CRON_WRITE_PATH).length, 0, '查看与展开结果不应发出删除任务的请求');
  assert.deepEqual(f.requests('POST', f_CRON_WRITE_PATH).map((request) => request.path), ['/api/cron-tasks/ct-seed-1/run'], '唯一的 POST 应是手动点的那次「立即运行」');
});
