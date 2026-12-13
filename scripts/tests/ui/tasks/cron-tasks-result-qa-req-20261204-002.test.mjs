// REQ-20261204-002 定时测试运行结果在任务模块页面展示（AI 测试补路径分支）：浏览器黑盒用例（lite 链：真实页面 +
// 生产前后端）。入口：顶栏「任务」→「定时任务」页签 → 任务卡片下方的运行结果区。覆盖面：lint 失败与计数未知、
// 空摘要的旧记录（SPEC-01）；英文下 lint 失败 / 排除计数 / 覆盖率下降 / 耗时告警各行不残留中文（SPEC-08）；
// 运行记录被裁剪时服务端真实拒绝（SPEC-10）；重试再次失败后仍可重试（SPEC-10）；两行同时读取互不干扰
//（SPEC-11）；运行期间上一轮明细可读、结束后不重复读取与首次运行没有历史（SPEC-09）；改名与删除任务时
// 展开状态与归属（SPEC-05 / SPEC-12）。装配口径同本单另三个文件：npm 用户命令替身、lite-timer 时钟注入、
// HTTP 门面故障注入、账本文件在用例内改写（文件系统边界）。不 Mock 任何自研业务函数。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_BOARD_ROOT, i_openBoard, i_runPollCycle } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（仅 cron-tasks.mjs；与本单 cron-tasks-result-run 同型装配）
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
const f_COUNTS = /\d+ 通过 \/ \d+ 失败|\d+ passed \/ \d+ failed/;
const f_HAN = /[\u4e00-\u9fff]/;
const f_TAP_OK = ['TAP version 13', 'ok 1 - a', 'ok 2 - b', 'ok 3 - c', '# tests 3', '# pass 3', '# fail 0', ''].join('\n');
const f_ERROR_TEXT = 'SERVICE_UNAVAILABLE_QA';

// 私有：一条已结束运行的账本记录（字段口径同 REQ-20261030-001 SPEC-03）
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
function f_seed(fs, runs, tasks = [f_SEED_TASK]) {
  fs.writeFileSync(f_TASKS_FILE, JSON.stringify({
    version: 1, tasks: tasks.map((task) => ({ createdAt: f_T0, updatedAt: f_T0, activatedAt: f_T0, lastHandledAt: null, ...task })),
  }));
  fs.writeFileSync(f_RUNS_FILE, JSON.stringify({
    version: 1, runs, deferrals: [], skipped: [], trimmed: { runs: 0, deferrals: 0, lastTrimmedAt: null },
  }));
}

// 私有：一条任务 + 上一轮已通过的运行（cr-old）
const f_seedOldRun = (fs) => f_seed(fs, [f_run('cr-old')]);

// 私有：一条任务 + 三轮运行（最近一次 cr-new，其后 cr-mid、cr-old）
const f_seedThreeRuns = (fs) => f_seed(fs, [
  f_run('cr-new', { triggerAt: '2026-12-03T02:30:00.000Z' }),
  f_run('cr-mid', { triggerAt: '2026-12-02T02:30:00.000Z' }),
  f_run('cr-old', { triggerAt: '2026-12-01T02:30:00.000Z' }),
]);

// 私有：一条任务；最近一次 lint 失败（测试没跑），其后是计数未知的 cr-unknown 与没有摘要的 cr-nosum
const f_seedLintAndOddRecords = (fs) => f_seed(fs, [
  f_run('cr-lint', {
    triggerAt: '2026-12-03T02:30:00.000Z', status: 'failed', exitCode: 1,
    lint: { ok: false, error: 'LINT_ERROR_MARKER' }, test: { ran: false, output: '' },
    summary: 'lint 失败，测试未运行', bugIds: [],
  }),
  f_run('cr-unknown', { triggerAt: '2026-12-02T02:30:00.000Z', test: { ran: true, pass: null, fail: null, output: 'OUTPUT_CR-UNKNOWN_MARKER' } }),
  f_run('cr-nosum', { triggerAt: '2026-12-01T02:30:00.000Z', summary: '' }),
]);

// 私有：英文用例种子——ASCII 任务名；第一条任务最近一次带排除 1 条、覆盖率下降、1 条耗时告警，其后一轮通过；
// 第二条任务只有一轮 lint 失败（测试没跑）
const f_seedEnglish = (fs) => f_seed(fs, [
  f_run('en-new', {
    taskId: 'ct-en-1', taskName: 'Nightly full test', status: 'failed', exitCode: 1, trigger: 'manual',
    test: { ran: true, pass: 3, fail: 2, output: 'OUTPUT_EN_NEW' },
    summary: 'npm test failed (1 kept failure)', excludedCount: 1,
    failures: [{ name: 'SC-EN-01 failure case', file: 'scripts/tests/a.test.mjs', message: 'AssertionError', itemId: null, itemStatus: null, excluded: false, excludeReason: '' }],
    coverage: { branch: 50, alert: true, baseline: { branch: 52 } },
    slowCases: [{ name: 'SC-SLOW-01 slow case', file: 'scripts/tests/a.test.mjs', durationMs: 2345 }],
    bugIds: [],
  }),
  f_run('en-old', {
    taskId: 'ct-en-1', taskName: 'Nightly full test', triggerAt: '2026-12-02T02:30:00.000Z',
  }),
  f_run('en-lint', {
    taskId: 'ct-en-2', taskName: 'Lint guard', triggerAt: '2026-12-03T02:30:00.000Z', status: 'failed', exitCode: 1,
    lint: { ok: false, error: 'LINT_ERROR_MARKER' }, test: { ran: false, output: '' }, summary: 'lint failed, tests not run',
  }),
], [
  { id: 'ct-en-1', name: 'Nightly full test', cron: '30 2 * * *', enabled: true },
  { id: 'ct-en-2', name: 'Lint guard', cron: '30 2 * * *', enabled: true },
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

// 私有：等两帧渲染落定（只等待，不判定）。
// REQ-20261208-006 陷阱 2：page.clock 暂停后接管主世界 rAF，帧观察改由时钟推进驱动（两个帧窗口）。
async function f_settle(f) {
  await f.page.clock.runFor(32);
}

// 私有：顶栏「任务」→「定时任务」页签；页面周期定时已挂起，手动推进一轮轮询后等种子任务行出现
async function f_openCronTab(f, taskId = 'ct-seed-1') {
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#runsView').waitFor({ state: 'visible' });
  await f.page.locator('#runsView [data-bmode="cron"]').click();
  await i_runPollCycle(f);
  await f_row(f, taskId).waitFor({ state: 'visible' });
  await f_settle(f);
}

// 私有：某条任务的任务行 / 运行结果区 / 结果区里某一轮历史行
const f_row = (f, taskId = 'ct-seed-1') => f.page.locator(`#runsView [data-task-id="${taskId}"]`);
const f_region = (f, taskId = 'ct-seed-1') => f.page.locator(`#runsView [data-cron-result="${taskId}"]`);
const f_historyRow = (f, id, taskId = 'ct-seed-1') => f_region(f, taskId).locator(`[data-run-id="${id}"]`);
// 私有：读取某一轮明细的请求（请求账本只读）
const f_detailRequests = (f) => f.requests('GET', f_DETAIL_PATH);

// 私有：尽力等待某个可观察条件；等不到不抛错，交给随后的断言给出结论
async function f_tryWait(locator, options = {}) {
  await locator.waitFor({ timeout: 2_000, ...options }).catch(() => { void 0; /* 等不到：由随后的断言报告 */ });
}

// 私有：读定位钩子的可见文字（空白归一）；钩子不存在或不唯一返回 null，由用例断言
async function f_text(locator) {
  if (await locator.count() !== 1) return null;
  return (await locator.innerText()).replace(/\s+/g, ' ').trim();
}

// 私有：等「读取明细的请求数」达到给定值（装配等待；读取确实在途后再做下一步）
async function f_waitDetailRequests(f, count) {
  await expect.poll(() => f_detailRequests(f).length, { message: '等待读取明细的请求发出（装配等待）' }).toBe(count);
}

// 私有：等新产生的那一轮运行落入终态（装配等待）
async function f_waitFreshRunFinished(f) {
  await expect.poll(() => f_runs(f).some((run) => !['cr-old', 'cr-new', 'cr-mid'].includes(run.id) && /^(ok|failed|aborted)$/.test(run.status)), { message: '等待这一轮运行结束（装配等待）' }).toBe(true);
}

// 私有：读当前账本里的运行记录
const f_runs = (f) => JSON.parse(f.environment.fs.readTextFile(f_RUNS_FILE)).runs;

/**
 * 场景：最近一次 lint 失败（测试没跑），更早的记录里有「汇总行被截断、通过 / 失败总数未知」的一轮和没有摘要的一轮。
 * 输入：【文件】一条任务 + 三轮运行（cr-lint / cr-unknown / cr-nosum）。
 * 预期：最近一次显示「lint 失败：<原因>，测试未运行」，不显示用例计数；没有摘要的 cr-nosum 行不显示
 * 「undefined」「null」这类占位；点开 cr-unknown 的明细也不显示用例计数、输出照常显示。
 * 单号：REQ-20261204-002（SPEC-01）。
 * 结果：AI 测试补路径分支用例（2026-12-06）。 */
test('SC-QA-01 lint失败与计数未知及空摘要的运行记录不显示占位和错误计数', async function testLintFailedUnknownCountsAndEmptySummary(t) {
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedLintAndOddRecords });
  await f_openCronTab(f);
  const region = f_region(f);
  assert.equal(await region.count(), 1, '任务卡片应有运行结果区');
  // 预期 1：lint 失败的最近一次给出说明，不显示用例计数
  const latestText = await f_text(region);
  assert.equal(latestText.includes('lint 失败：LINT_ERROR_MARKER，测试未运行'), true, `lint 失败应在最近一次摘要里说明：${latestText}`);
  assert.equal(f_COUNTS.test(latestText), false, `lint 失败、测试没跑时不应显示用例计数：${latestText}`);
  // 输入：展开历史，点开计数未知的 cr-unknown
  await region.getByRole('button', { name: '历史运行（2 轮）', exact: true }).click();
  const unknownRow = f_historyRow(f, 'cr-unknown');
  const noSumRow = f_historyRow(f, 'cr-nosum');
  await unknownRow.waitFor({ state: 'visible' });
  // 预期 2：没有摘要的历史行不显示占位文字
  const noSumText = await f_text(noSumRow);
  assert.equal(/undefined|null/.test(noSumText ?? 'null'), false, `没有摘要的运行记录不应显示占位文字：${noSumText}`);
  await unknownRow.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_tryWait(unknownRow.locator('.cron-run-detail'));
  // 预期 3：总数未知的一轮不拿 0 冒充计数，输出照常显示
  const unknownText = await f_text(unknownRow);
  assert.equal((unknownText ?? '').includes('OUTPUT_CR-UNKNOWN_MARKER'), true, `计数未知的一轮也应能读到输出：${unknownText}`);
  assert.equal(f_COUNTS.test(unknownText ?? '0 通过 / 0 失败'), false, `总数未知时明细里不应显示用例计数：${unknownText}`);
});

/**
 * 场景：切到英文后，结果区里 lint 失败说明、排除计数、覆盖率下降告警、耗时告警首行与逐条明细都要显示英文。
 * 输入：【文件】ASCII 任务名的两条任务（第一条两轮运行，第二条只有一轮 lint 失败）；
 * 【界面】切英文 → 展开最近一次输出 → 展开历史并点开更早一轮。
 * 预期：各行按 README 的英文写法显示，结果区可见文字与读屏名称不残留汉字；lint 错误、用例名等账本数据原样。
 * 单号：REQ-20261204-002（SPEC-08）；BUG-20261212-008（耗时告警英文随 REQ-20261211-004 随迁）。
 * 结果：AI 测试补路径分支用例（2026-12-06）。 */
test('SC-QA-02 英文下lint失败排除计数覆盖率与耗时告警都不残留中文', async function testEnglishCopyForLintExcludedCoverageAndSlowCases(t) {
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedEnglish });
  await f_openCronTab(f, 'ct-en-1');
  const region = f_region(f, 'ct-en-1');
  assert.equal(await region.count(), 1, '任务卡片应有运行结果区');
  await f.page.locator('#btnLang').click();
  await f.page.locator('#runsView [data-bmode="cron"]', { hasText: 'Scheduled tests' }).waitFor({ state: 'visible' });
  await f_settle(f);
  // 预期 1：最近一次摘要各行是英文（排除 1 条后「3 通过 / 1 失败」）
  const latestText = await f_text(region);
  for (const line of [
    '3 passed / 1 failed',
    '1 expected red lights of not-yet-developed items excluded',
    'Branch coverage 50.00%, down 2.00% from baseline 52.00%, alert',
    'Slow-case alert: 1 case(s) over the limit', // REQ-20261211-004：耗时告警改按上限与登记例外表述
  ]) {
    assert.equal(latestText.includes(line), true, `英文下最近一次摘要应包含「${line}」：${latestText}`);
  }
  assert.equal(f_HAN.test(latestText), false, `英文下最近一次摘要不应残留汉字：${latestText}`);
  // 输入：展开最近一次输出；展开历史并点开 lint 失败的 en-old
  //（每次渲染会重建结果区、重挂中文模板——暂停时钟下 i18n 重翻译的 setTimeout(0) 需推进冲刷，
  // REQ-20261208-006 陷阱 2）
  await region.getByRole('button', { name: 'View output', exact: true }).click();
  await f_tryWait(region.locator('.cron-summary-card .cron-run-detail, .cron-run-detail'));
  await f_settle(f);
  await region.getByRole('button', { name: /^Run history \(\d+\)$/ }).click();
  const oldRow = f_historyRow(f, 'en-old', 'ct-en-1');
  await oldRow.waitFor({ state: 'visible' });
  await f_settle(f); // 历史行渲染重挂中文模板——先冲刷 i18n 重翻译再按英文按钮名点击
  await oldRow.getByRole('button', { name: 'View output', exact: true }).click();
  await f_tryWait(oldRow.locator('.cron-run-detail'));
  await f_settle(f);
  // 预期 2：明细逐条是英文，账本数据原样
  const regionText = await f_text(region);
  for (const line of ['SC-SLOW-01 slow case · 2345ms', 'SC-EN-01 failure case', 'Passed']) {
    assert.equal(regionText.includes(line), true, `英文下明细应包含「${line}」：${regionText}`);
  }
  assert.equal(f_HAN.test(regionText), false, `英文下展开后的结果区不应残留汉字：${regionText}`);
  assert.equal(f_HAN.test((await region.getAttribute('aria-label')) ?? ''), false, '英文下读屏名称不应残留汉字');
  // 预期 3：lint 失败的最近一次在英文下也给出英文说明，不显示用例计数
  const lintRegion = f_region(f, 'ct-en-2');
  const lintText = await f_text(lintRegion);
  assert.equal((lintText ?? '').includes('lint failed: LINT_ERROR_MARKER; tests were not run'), true, `英文下 lint 失败说明应为英文：${lintText}`);
  assert.equal(f_COUNTS.test(lintText ?? ''), false, `lint 失败、测试没跑时不应显示用例计数：${lintText}`);
  assert.equal(f_HAN.test(lintText ?? ''), false, `英文下 lint 失败的结果区不应残留汉字：${lintText}`);
});

/**
 * 场景：展开历史后，某一轮的运行记录已经不在账本里（被裁剪）——读取明细由服务端真实拒绝，不注入假故障。
 * 输入：【文件】一条任务 + 三轮运行；展开历史后从账本里删掉 cr-old（文件系统边界）；【界面】点 cr-old 的「查看输出」。
 * 预期：cr-old 行留在原位，显示「运行明细读取失败：<服务端原因>」和「重试」，不显示空白输出块；
 * 最近一次摘要与其余历史行照常显示、照常可读。
 * 单号：REQ-20261204-002（SPEC-10）。
 * 结果：AI 测试补路径分支用例（2026-12-06）。 */
test('SC-QA-03 运行记录被裁剪时明细读取失败由服务端给出原因并可重试', async function testTrimmedRunIsRejectedByServerWithReason(t) {
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedThreeRuns });
  await f_openCronTab(f);
  const region = f_region(f);
  const row = f_historyRow(f, 'cr-old');
  await region.getByRole('button', { name: '历史运行（2 轮）', exact: true }).click();
  await row.waitFor({ state: 'visible' });
  // 输入：账本里裁剪掉 cr-old（不推进轮询，页面列表尚未刷新），再点它的「查看输出」
  f.environment.fs.writeTextFile(f_RUNS_FILE, JSON.stringify({ version: 1, runs: f_runs(f).filter((run) => run.id !== 'cr-old'), deferrals: [], skipped: [], trimmed: { runs: 1, deferrals: 0, lastTrimmedAt: '2026-12-04T00:00:00.000Z' } }));
  await row.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_tryWait(row.getByRole('button', { name: '重试', exact: true }));
  // 预期 1：服务端的可读原因显示在原行，附「重试」，不显示空白输出块
  const rowText = await f_text(row);
  assert.equal((rowText ?? '').includes('运行明细读取失败：运行记录不存在或已被裁剪：cr-old'), true, `被裁剪的运行应显示服务端给出的原因：${rowText}`);
  assert.equal(await row.getByRole('button', { name: '重试', exact: true }).count(), 1, '读取失败时应提供「重试」');
  assert.equal(await row.locator('.cron-run-output').count(), 0, '读取失败时不应显示空白的输出块');
  assert.equal(f_detailRequests(f).length, 1, '这一次读取只发出一个请求');
  // 预期 2：最近一次摘要与其余历史行照常显示、照常可读
  const midRow = f_historyRow(f, 'cr-mid');
  await midRow.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_tryWait(midRow.locator('.cron-run-detail'));
  assert.equal((await f_text(midRow.locator('.cron-run-detail')) ?? '').includes('OUTPUT_CR-MID_MARKER'), true, '被裁剪的一轮不影响其余历史行读取明细');
  assert.equal((await f_text(region))?.includes('SUMMARY_CR-NEW_MARKER'), true, '被裁剪的一轮不影响最近一次摘要');
  assert.equal(await row.getByRole('button', { name: '重试', exact: true }).count(), 1, '读取其余行后失败的那一行仍保留重试入口');
});

/**
 * 场景：点「重试」后服务仍不可用，再次失败；之后服务恢复，再点一次「重试」读到明细。
 * 输入：【HTTP】读取 cr-old 明细的请求前两次都返回 503（各注入一次）；【界面】点 cr-old「查看输出」→「重试」→「重试」。
 * 预期：第一次重试失败后该行仍留在原位，显示失败原因与「重试」，不显示空白输出块；第二次重试成功后显示
 * 这一轮的输出，不再有「重试」；读取请求共三次。
 * 单号：REQ-20261204-002（SPEC-10）。
 * 结果：AI 测试补路径分支用例（2026-12-06）。 */
test('SC-QA-04 重试再次失败仍留在原行并可继续重试', async function testRetryFailsAgainThenSucceeds(t) {
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedThreeRuns });
  await f_openCronTab(f);
  const region = f_region(f);
  const row = f_historyRow(f, 'cr-old');
  await region.getByRole('button', { name: '历史运行（2 轮）', exact: true }).click();
  await row.waitFor({ state: 'visible' });
  await f.environment.http.injectFault({ method: 'GET', path: f_DETAIL_PATH, status: 503, body: { error: f_ERROR_TEXT }, once: true });
  await row.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_tryWait(row.getByRole('button', { name: '重试', exact: true }));
  assert.equal(f_detailRequests(f).length, 1, '第一次读取应只发出一个请求');
  // 输入：第一次重试仍然失败（服务还没恢复）
  await f.environment.http.injectFault({ method: 'GET', path: f_DETAIL_PATH, status: 503, body: { error: f_ERROR_TEXT }, once: true });
  // 第二次的 503 响应到达后才可能出现新的「重试」按钮（第一次的按钮在重试点击后随读取中重绘消失）
  const secondFail = f.page.waitForResponse((response) => response.request().method() === 'GET' && response.status() === 503);
  await row.getByRole('button', { name: '重试', exact: true }).click();
  await secondFail;
  await f_tryWait(row.getByRole('button', { name: '重试', exact: true }));
  // 预期 1：再次失败仍留在原行，原因与重试都在
  const failedText = await f_text(row);
  assert.equal((failedText ?? '').includes(`运行明细读取失败：${f_ERROR_TEXT}`), true, `重试失败后应继续显示失败原因：${failedText}`);
  assert.equal(await row.getByRole('button', { name: '重试', exact: true }).count(), 1, '重试失败后应仍可重试');
  assert.equal(await row.locator('.cron-run-output').count(), 0, '重试失败时不应显示空白的输出块');
  assert.equal((await row.getByText('输出加载中…', { exact: true }).count()), 0, '响应到达后不应一直停在读取中');
  // 输入：第二次重试（服务恢复）
  await row.getByRole('button', { name: '重试', exact: true }).click();
  await f_tryWait(row.locator('.cron-run-detail'));
  // 预期 2：读到明细
  const okText = await f_text(row.locator('.cron-run-detail'));
  assert.equal((okText ?? '').includes('OUTPUT_CR-OLD_MARKER'), true, `第二次重试成功后应显示这一轮的输出：${okText}`);
  assert.equal(await row.getByRole('button', { name: '重试', exact: true }).count(), 0, '重试成功后不再显示「重试」');
  assert.equal(f_detailRequests(f).length, 3, '读取请求共三次（首次、两次重试）');
});

/**
 * 场景：两轮历史的明细同时读取，服务先回后发的那一轮、后回先发的那一轮。
 * 输入：【HTTP】cr-old 与 cr-mid 的读取请求各被一个闸门挂起；【界面】依次点开两行的「查看输出」→ 先放行 cr-mid → 再放行 cr-old。
 * 预期：cr-mid 的明细先到先显示，此时 cr-old 仍显示「输出加载中…」；cr-old 的明细随后显示；两行各只发一次请求。
 * 单号：REQ-20261204-002（SPEC-11）。
 * 结果：AI 测试补路径分支用例（2026-12-06）。 */
test('SC-QA-05 两行明细同时读取时先后到达互不干扰', async function testTwoRowsLoadingConcurrentlyResolveIndependently(t) {
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedThreeRuns });
  await f_openCronTab(f);
  const region = f_region(f);
  const oldRow = f_historyRow(f, 'cr-old');
  const midRow = f_historyRow(f, 'cr-mid');
  await region.getByRole('button', { name: '历史运行（2 轮）', exact: true }).click();
  await oldRow.waitFor({ state: 'visible' });
  const gateOld = Promise.withResolvers();
  const gateMid = Promise.withResolvers();
  t.after(() => { gateOld.resolve(); gateMid.resolve(); });
  // 输入：cr-old 的读取被第一个闸门挂起，确认请求在途后再挂第二个闸门
  await f.environment.http.injectFault({ method: 'GET', path: f_DETAIL_PATH, wait: gateOld.promise, once: true });
  await oldRow.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_waitDetailRequests(f, 1);
  await f.environment.http.injectFault({ method: 'GET', path: f_DETAIL_PATH, wait: gateMid.promise, once: true });
  await midRow.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_waitDetailRequests(f, 2);
  await f_tryWait(midRow.getByText('输出加载中…', { exact: true }));
  // 预期 1：两行都在读取中，都没有空白输出块
  assert.equal((await f_text(oldRow))?.includes('输出加载中…'), true, 'cr-old 读取期间应显示读取中');
  assert.equal((await f_text(midRow))?.includes('输出加载中…'), true, 'cr-mid 读取期间应显示读取中');
  assert.equal(await region.locator('.cron-run-output').count(), 0, '两行都没读到之前不应显示空白输出块');
  // 输入：先放行后发的 cr-mid
  const midDone = f.page.waitForResponse((response) => response.request().method() === 'GET' && new URL(response.url()).pathname.endsWith('/runs/cr-mid'));
  gateMid.resolve();
  await midDone;
  await f_tryWait(midRow.locator('.cron-run-detail'));
  // 预期 2：先到的只展开自己那一行
  const midText = await f_text(midRow.locator('.cron-run-detail'));
  assert.equal((midText ?? '').includes('OUTPUT_CR-MID_MARKER'), true, `cr-mid 的明细应显示在 cr-mid 行：${midText}`);
  assert.equal(await oldRow.locator('.cron-run-detail').count(), 0, 'cr-old 还没读到时不应显示明细');
  assert.equal((await f_text(oldRow))?.includes('输出加载中…'), true, 'cr-mid 到达后 cr-old 仍应显示读取中');
  // 输入：再放行 cr-old
  const oldDone = f.page.waitForResponse((response) => response.request().method() === 'GET' && new URL(response.url()).pathname.endsWith('/runs/cr-old'));
  gateOld.resolve();
  await oldDone;
  await f_tryWait(oldRow.locator('.cron-run-detail'));
  const oldText = await f_text(oldRow.locator('.cron-run-detail'));
  assert.equal((oldText ?? '').includes('OUTPUT_CR-OLD_MARKER'), true, `cr-old 的明细应显示在 cr-old 行：${oldText}`);
  assert.equal(f_detailRequests(f).length, 2, '两行各只发一次读取请求');
});

/**
 * 场景：定时测试运行期间，上一轮的明细仍可在「历史运行」里读取；运行结束后它保持展开、不重复读取。
 * 输入：【文件】一条任务 + 上一轮已通过的运行；【命令】npm 替身挂起后以通过的 TAP 结束；
 * 【界面】「立即运行」→ 展开历史 → 点 cr-old「查看输出」→ 释放闸门 → 推进一轮轮询。
 * 预期：运行期间点开 cr-old 能读到明细，读取请求一次；最近一次位置仍是运行中、没有用例计数；运行结束后
 * cr-old 的明细保持显示，读取请求仍是一次。
 * 单号：REQ-20261204-002（SPEC-09）。
 * 结果：AI 测试补路径分支用例（2026-12-06）。 */
test('SC-QA-06 运行期间上一轮明细可读取且结束后保持展开不重复读取', async function testPreviousRunDetailReadableWhileRunningAndKeptAfter(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => f_release(gate));
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedOldRun, setup({ fs }) { f_setupNpm({ fs, stdout: f_TAP_OK, calls, gate }); } });
  await f_openCronTab(f);
  const region = f_region(f);
  const row = f_row(f);
  await row.getByRole('button', { name: `立即运行：${f_TASK_NAME}`, exact: true }).click();
  await row.getByRole('button', { name: '终止', exact: true }).waitFor({ state: 'visible' });
  // 输入：运行期间展开历史并点开上一轮
  await region.getByRole('button', { name: '历史运行（1 轮）', exact: true }).click();
  const oldRow = f_historyRow(f, 'cr-old');
  await oldRow.waitFor({ state: 'visible' });
  await oldRow.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_tryWait(oldRow.locator('.cron-run-detail'));
  // 预期 1：运行期间上一轮明细可读；最近一次位置仍是运行中
  const runningText = await f_text(region);
  assert.equal((await f_text(oldRow.locator('.cron-run-detail')) ?? '').includes('OUTPUT_CR-OLD_MARKER'), true, `运行期间应能读到上一轮的明细：${runningText}`);
  assert.equal(f_detailRequests(f).length, 1, '运行期间读取上一轮明细应只发一次请求');
  assert.equal(runningText.includes('运行中') && runningText.includes('手动触发'), true, `运行期间最近一次位置应显示运行中：${runningText}`);
  assert.equal(f_COUNTS.test(runningText), false, `运行期间最近一次位置不应显示用例计数：${runningText}`);
  assert.equal(await region.locator('[data-cron-latest]').count(), 0, '运行期间最近一次位置不应显示上一轮的结果卡');
  // 输入：释放闸门让这一轮跑完，推进一轮轮询
  f_release(gate);
  await f_waitFreshRunFinished(f);
  await i_runPollCycle(f);
  await f_tryWait(region.locator('[data-cron-latest]'));
  // 预期 2：结束后 cr-old 的明细保持展开，不重复读取
  const doneText = await f_text(region);
  assert.equal(doneText.includes('3 通过 / 0 失败') && doneText.includes('运行中') === false, true, `运行结束后最近一次位置应显示这一轮结果：${doneText}`);
  assert.equal((await f_text(oldRow.locator('.cron-run-detail')) ?? '').includes('OUTPUT_CR-OLD_MARKER'), true, `运行结束后上一轮的明细应保持展开：${doneText}`);
  assert.equal(f_detailRequests(f).length, 1, '运行结束后不应重复读取上一轮的明细');
});

/**
 * 场景：这条任务第一次运行（之前没有任何运行记录）。运行期间结果区只有运行中的这一轮；结束后可以查看输出。
 * 输入：【文件】一条任务、没有运行账本；【命令】npm 替身挂起后以通过的 TAP 结束；
 * 【界面】「立即运行」→ 释放闸门 → 推进一轮轮询 → 点「查看输出」。
 * 预期：运行期间显示「运行中」和手动触发，没有历史按钮，提示「没有更早的运行记录」，不报错；结束后最近一次
 * 显示「通过」与用例计数；点「查看输出」直接展开带输出的明细，不向服务端读取（明细随任务列表自带）。
 * 单号：REQ-20261204-002（SPEC-09）。
 * 结果：AI 测试补路径分支用例（2026-12-06）。 */
test('SC-QA-07 首次运行期间没有历史结束后可直接查看输出', async function testFirstEverRunHasNoHistoryAndOutputIsViewableAfter(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => f_release(gate));
  const f = await i_openBoard(t, { pageClock: true, seed: (fs) => f_seed(fs, []), setup({ fs }) { f_setupNpm({ fs, stdout: f_TAP_OK, calls, gate }); } });
  await f_openCronTab(f);
  const region = f_region(f);
  assert.equal(await f_text(region), '暂无运行记录', '还没有运行记录时应显示空态说明');
  const row = f_row(f);
  await row.getByRole('button', { name: `立即运行：${f_TASK_NAME}`, exact: true }).click();
  await row.getByRole('button', { name: '终止', exact: true }).waitFor({ state: 'visible' });
  // 预期 1：首次运行期间
  const runningText = await f_text(region);
  assert.equal(runningText.includes('运行中') && runningText.includes('手动触发'), true, `首次运行期间应显示运行中与手动触发：${runningText}`);
  assert.equal(runningText.includes('暂无运行记录'), false, `运行开始后不应再显示空态说明：${runningText}`);
  assert.equal(await region.getByRole('button', { name: /^历史运行/ }).count(), 0, '首次运行期间没有历史按钮');
  assert.equal((await f_text(region.locator('.cron-history-empty')) ?? '').includes('没有更早的运行记录'), true, `首次运行期间应提示没有更早的运行记录：${runningText}`);
  assert.equal(await region.getByRole('button', { name: '查看输出', exact: true }).count(), 0, '首次运行期间没有可查看的输出');
  // 输入：释放闸门，推进一轮轮询，点「查看输出」
  f_release(gate);
  await f_waitFreshRunFinished(f);
  await i_runPollCycle(f);
  await f_tryWait(region.getByRole('button', { name: '查看输出', exact: true }));
  const doneText = await f_text(region);
  assert.equal(doneText.includes('3 通过 / 0 失败') && doneText.includes('运行中') === false, true, `首次运行结束后应显示这一轮结果：${doneText}`);
  await region.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_tryWait(region.locator('.cron-run-detail'));
  // 预期 2：明细随列表自带，展开不发读取请求
  const detailText = await f_text(region.locator('.cron-run-detail'));
  assert.equal(await region.locator('.cron-run-detail').count(), 1, '点「查看输出」后应展开最近一次的明细');
  assert.equal(typeof detailText, 'string', '最近一次应有一块明细');
  assert.equal(f_detailRequests(f).length, 0, '最近一次的明细随列表自带，展开不应发读取请求');
});

/**
 * 场景：任务改过名——在任务页用「编辑」把任务改名，此前已展开它的历史运行和某一轮明细。
 * 输入：【文件】一条任务 + 两轮运行；【界面】展开历史并点开 cr-old 的明细 → 任务行「编辑」→ 改名保存。
 * 预期：改名后运行记录仍归在这条任务下（历史与明细照旧）；读屏名称用新名字；历史保持展开、cr-old 的明细保持
 * 显示且不重复读取；任务卡片不显示旧名字。
 * 单号：REQ-20261204-002（SPEC-05 / SPEC-12）。
 * 结果：AI 测试补路径分支用例（2026-12-06）。 */
test('SC-QA-08 任务改名后运行记录仍归属且展开状态保持', async function testRenamedTaskKeepsRunsAndExpandedState(t) {
  const newName = '夜间全量测试（改名后）';
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedThreeRuns });
  await f_openCronTab(f);
  const region = f_region(f);
  await region.getByRole('button', { name: '历史运行（2 轮）', exact: true }).click();
  const row = f_historyRow(f, 'cr-old');
  await row.waitFor({ state: 'visible' });
  await row.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_tryWait(row.locator('.cron-run-detail'));
  assert.equal(f_detailRequests(f).length, 1, '操作前只读取了 cr-old 的明细');
  // 输入：编辑任务名并保存
  await f_row(f).getByRole('button', { name: '编辑', exact: true }).click();
  await f.page.locator('#runsView [data-cron-form]').waitFor({ state: 'visible' });
  await f.page.locator('#cronFormName').fill(newName);
  await f.page.locator('#runsView #cronFormSave').click();
  await f.page.locator('#runsView [data-cron-form]').waitFor({ state: 'detached' });
  await f_settle(f);
  // 预期 1：改名生效，运行记录仍归在这条任务下
  assert.equal((await f_text(f_row(f)))?.includes(newName), true, '任务卡片应显示新名字');
  assert.equal(await region.getAttribute('aria-label'), `运行结果：${newName}`, '读屏名称应使用新名字');
  assert.deepEqual(await region.locator('[data-run-id]').evaluateAll((nodes) => nodes.map((node) => node.dataset.runId)), ['cr-mid', 'cr-old'], '改名后历史运行仍应是这条任务的两轮');
  assert.equal((await f_text(region))?.includes('SUMMARY_CR-NEW_MARKER'), true, '改名后最近一次摘要仍是这条任务的运行');
  // 预期 2：展开状态保持，不重复读取
  assert.equal((await f_text(row.locator('.cron-run-detail')) ?? '').includes('OUTPUT_CR-OLD_MARKER'), true, '改名后 cr-old 已读到的明细应保持显示');
  assert.equal(f_detailRequests(f).length, 1, '改名后不应重复读取 cr-old 的明细');
});

/**
 * 场景：删除一条已经展开历史运行和明细的任务，另一条任务不受影响。
 * 输入：【文件】两条任务（甲带两轮运行，乙带一轮运行）；【界面】展开甲的历史并点开明细 → 甲任务行「删除」→ 确认。
 * 预期：甲的任务卡片和结果区一起消失，页面不报错；乙的任务卡片与结果区照常显示乙的运行；账本里甲的运行记录
 * 保留（删除任务不删运行记录）；期间没有读取明细以外的写请求之外的多余读取。
 * 单号：REQ-20261204-002（SPEC-05 / SPEC-12）。
 * 结果：AI 测试补路径分支用例（2026-12-06）。 */
test('SC-QA-09 删除任务后其结果区消失且不影响其它任务', async function testDeletedTaskRemovesItsRegionWithoutAffectingOthers(t) {
  const f_seedTwoTasks = (fs) => f_seed(fs, [
    f_run('cr-new', { triggerAt: '2026-12-03T02:30:00.000Z' }),
    f_run('cr-old', { triggerAt: '2026-12-02T02:30:00.000Z' }),
    f_run('cr-b1', { taskId: 'ct-seed-2', taskName: '乙任务', triggerAt: '2026-12-03T03:00:00.000Z' }),
  ], [
    f_SEED_TASK,
    { id: 'ct-seed-2', name: '乙任务', cron: '0 3 2 1 *', enabled: true },
  ]);
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTwoTasks });
  await f_openCronTab(f);
  const region = f_region(f);
  await region.getByRole('button', { name: '历史运行（1 轮）', exact: true }).click();
  const row = f_historyRow(f, 'cr-old');
  await row.waitFor({ state: 'visible' });
  await row.getByRole('button', { name: '查看输出', exact: true }).click();
  await f_tryWait(row.locator('.cron-run-detail'));
  const runsBefore = f_runs(f).length;
  // 输入：删除甲任务并确认
  await f_row(f).getByRole('button', { name: '删除', exact: true }).click();
  await f.page.getByRole('dialog').getByRole('button', { name: '删除', exact: true }).click();
  await f_region(f, 'ct-seed-2').waitFor({ state: 'visible' });
  await i_runPollCycle(f); // 删除后的任务列表随主轮询收敛（REQ-20261208-006：推进触发并等落定，替代两帧真实渲染窗口）
  // 预期 1：甲的任务卡片与结果区一起消失，页面不报错
  assert.equal(await f_row(f).count(), 0, '删除后甲的任务卡片应消失');
  assert.equal(await region.count(), 0, '删除后甲的结果区应消失');
  assert.equal(await f.page.locator('#runsView [data-cron-result]').count(), 1, '删除后应只剩乙的结果区');
  assert.equal(await f.page.locator('#toast').isVisible(), false, '删除已展开结果区的任务不应报错');
  // 预期 2：乙照常，账本里甲的运行记录保留
  const otherText = await f_text(f_region(f, 'ct-seed-2'));
  assert.equal((otherText ?? '').includes('SUMMARY_CR-B1_MARKER'), true, `乙的结果区应照常显示乙的运行：${otherText}`);
  assert.equal((otherText ?? '').includes('SUMMARY_CR-NEW_MARKER'), false, `乙的结果区不应显示甲的运行：${otherText}`);
  assert.equal(f_runs(f).length, runsBefore, '删除任务不应删除运行账本里的记录');
});
