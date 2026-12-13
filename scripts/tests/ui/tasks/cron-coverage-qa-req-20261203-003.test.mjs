// REQ-20261203-003 AI 测试（QA）补充用例：对照规格补缺失用例 + 头脑风暴补路径分支（只增不改）。
// 装配与 cron-coverage-duration-req-20261203-003.test.mjs 同型：浏览器黑盒用例（lite 链：真实页面 +
// 生产前后端）；npm / node 用户命令经 lite-cmd-mgr 替身返回受控 TAP（命令边界，不替换解析、
// 基准比较、告警与落账逻辑）；时钟边界经 node:module register hook 向 scripts/lib/cron-tasks.mjs
// 注入 lite-timer 遮蔽绑定；ATB_CRON_TICK_MS=100 加速到期检查。
// 覆盖面：覆盖率报告按「分支」列取值（SPEC-03）、0% 与 100% 边界（SPEC-03/SPEC-04）、
// 连续多次真实运行的基准选取（跳过失败运行；失败态照常记录并展示覆盖率与耗时，SPEC-04/SPEC-06）、
// 嵌套（缩进）用例的耗时统计（SPEC-06）、刚超过 2 秒与多条告警（SPEC-06）、历史展开里的覆盖率行
// 与耗时告警块（界面设计）、基准按两位小数比较（SPEC-04）。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（仅 cron-tasks.mjs；与 cron-coverage-duration 同型）
const f_CRON_MODULE = new URL('../../../lib/cron-tasks.mjs', import.meta.url).href;
const f_timerPrepend = `import { setTimeout, clearTimeout, setInterval, clearInterval, Date } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-timer.mjs'))};\n`;
register('data:text/javascript,' + encodeURIComponent(`
export async function load(url, context, next) {
  const result = await next(url, context);
  if (url === ${JSON.stringify(f_CRON_MODULE)}) return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });

const f_originalTick = process.env.ATB_CRON_TICK_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_originalTick;
});
process.env.ATB_CRON_TICK_MS = '100';

const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_EPOCH = Date.parse('2026-12-03T10:00:30.000Z');

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_runs = (f) => (f.environment.fs.exists(f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);

async function f_mockClock(t) {
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
}

const f_createTask = (f) =>
  f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { name: '夜间全量测试', cron: '* * * * *', enabled: true });

// npm 用户命令替身：每次执行依次返回 outputs 队列里的一条输出（用尽后重复最后一条），退出码同取
function f_setupNpmSequence(fs, outputs) {
  (fs.writeTextFile ?? fs.writeFileSync.bind(fs))('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // REQ-20261209-001 两段编排：启动前检查脚本配置
  let index = 0;
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (argv[0] === 'run' && argv[1] === 'lint') { proc.emit('exit', 0, null); proc.emit('close', 0, null); return; } // REQ-20261209-001 两段编排：lint 段即时通过，序列只按测试段消耗
      const item = outputs[Math.min(index, outputs.length - 1)];
      index += 1;
      // REQ-20261211-004 SPEC-01：按收到的 --test-reporter-destination 参数把 node:test 事件流
      //（test:pass 行，带绝对 file 与 durationMs）写成 JSONL 事件文件（item.events 提供时）
      const destinations = [];
      for (let i = 0; i < argv.length; i++) {
        if (argv[i] === '--test-reporter-destination') destinations.push(argv[i + 1]);
        else if (String(argv[i]).startsWith('--test-reporter-destination=')) destinations.push(String(argv[i]).slice('--test-reporter-destination='.length));
      }
      const eventsFile = destinations.find((d) => d && d !== 'stdout');
      if (eventsFile && Array.isArray(item.events)) {
        const jsonl = item.events.map((e) => JSON.stringify({
          type: 'test:pass', name: e.name, file: `${i_PROJECT_ROOT}/${e.file}`, nesting: e.nesting ?? 0, durationMs: e.durationMs,
        })).join('\n') + '\n';
        (fs.writeTextFile ?? fs.writeFileSync.bind(fs))(eventsFile, jsonl);
      }
      if (item.stdout) proc.stdout.write(item.stdout);
      proc.emit('exit', item.exitCode ?? 0, null);
      proc.emit('close', item.exitCode ?? 0, null);
    },
  });
}

// node 用户命令替身（失败重跑轮）：恒返回指定 TAP 与退出码
function f_setupNodeRerun(stdout, exitCode = 0) {
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      proc.stdout.write(stdout);
      proc.emit('exit', exitCode, null);
      proc.emit('close', exitCode, null);
    },
  });
}

// 一条通过的用例块（indent 为缩进层数，模拟嵌套在文件 / 套件下的用例行）
const f_case = (name, durationMs, indent = '') =>
  `${indent}ok 1 - ${name}\n${indent}  ---\n${indent}  duration_ms: ${durationMs}\n${indent}  ...`;
// 一条失败的用例块（YAML 面带 location / message，可带 duration_ms）
const f_failCase = (name, { location, message, durationMs = null }) => {
  const lines = ['not ok 2 - ' + name, '  ---', `  location: ${location}`, `  message: ${message}`];
  if (durationMs != null) lines.push(`  duration_ms: ${durationMs}`);
  lines.push('  ...');
  return lines.join('\n');
};

// 全量输出：用例块 + 汇总行 + 覆盖率报告（columns 为 [行%, 分支%, 函数%]，null 表示没有覆盖率段）
function f_tap({ cases, failCount = 0, columns = null }) {
  const lines = ['TAP version 13', ...cases, '1..1', '# tests 1', `# pass ${failCount ? 0 : 1}`, `# fail ${failCount}`];
  if (columns) {
    lines.push(
      '# start of coverage report',
      '# -----------------------------------------------------------',
      '# file       | line % | branch % | funcs % | uncovered lines',
      '# -----------------------------------------------------------',
      `# a.test.mjs | ${columns.join(' | ')} | `,
      '# -----------------------------------------------------------',
      `# all files  | ${columns.join(' | ')} | `,
      '# -----------------------------------------------------------',
      '# end of coverage report',
    );
  }
  return `${lines.join('\n')}\n`;
}

// 种子历史运行：runs.json 里预置账本（coverage / slowCases 字段按本单 README 规格的账本口径）
function f_seedRuns(fs, runs) {
  fs.writeFileSync(f_RUNS_FILE, JSON.stringify({
    version: 1,
    runs,
    deferrals: [],
    skipped: [],
    trimmed: { runs: 0, deferrals: 0, lastTrimmedAt: null },
  }, null, 2));
}
const f_historyRun = (id, triggerAt, { coverage = null, slowCases = null } = {}) => ({
  id,
  taskId: 'ct-seed-1',
  taskName: '夜间全量测试',
  triggerAt,
  startedAt: triggerAt,
  status: 'ok',
  exitCode: 0,
  durationMs: 60_000,
  lint: { ok: true, error: '' },
  test: { ran: true, pass: 40, fail: 0, output: 'TAP version 13\n# tests 40\n# pass 40\n# fail 0\n' },
  summary: 'npm test 通过（通过 40 · 失败 0）',
  failures: [],
  excludedCount: 0,
  bugIds: [],
  rerun: { rounds: 0, passedOnRerun: [], output: '' },
  ...(coverage ? { coverage } : {}),
  ...(slowCases ? { slowCases } : {}),
});
const f_cov = (branch, { baseline = null, alert = false } = {}) => ({ branch, baseline, alert });

async function f_openGlobalRegion(f) {
  await f.page.locator('#btnGlobal').click();
  return f.page.locator('[aria-label="定时测试结果"]');
}

// 触发一次到点运行并等它落终态：返回本次新出现的运行记录（按触发前后的账本差集识别）
async function f_runOnce(f, statuses) {
  const before = new Set(f_runs(f).map((r) => r.id));
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => {
    const fresh = f_runs(f).filter((r) => !before.has(r.id));
    return fresh.length === 1 && statuses.includes(fresh[0].status) ? fresh[0].status : null;
  }, { timeout: 30_000, message: `本次运行应落入终态（${statuses.join(' / ')}）` }).toBeTruthy();
  return f_runs(f).find((r) => !before.has(r.id));
}

const f_ensureTask = async (f) => {
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
};

/**
 * 场景：全量通过，覆盖率报告「all files」行三列各不相同（行 90.12 / 分支 85.34 / 函数 80.00）。
 * 输入：【命令】npm 替身退出码 0、三列不同的覆盖率报告。
 * 预期（SPEC-03「解析出 all files 行的分支覆盖率百分比」）：账本 coverage.branch 取分支列 85.34，
 * 摘要写「分支覆盖率 85.34%」——不能误取行覆盖列或函数覆盖列。
 * 单号 REQ-20261203-003（SPEC-03 头脑风暴：报告列的取值）。 */
test('QA-CV-08 覆盖率取 all files 行的分支列而不是行覆盖列', async function testCronCoveragePicksBranchColumn(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupNpmSequence(fs, [{ exitCode: 0, stdout: f_tap({ cases: [f_case('QA-OK-01 取列场景用例', 10)], columns: ['90.12', '85.34', '80.00'] }) }]);
  } });
  await f_ensureTask(f);
  const run = await f_runOnce(f, ['ok']);
  assert.equal(run.status, 'ok', `运行应通过：${run.summary}`);
  assert.equal(run.coverage?.branch, 85.34, `账本应记录分支列的值（行 90.12 / 分支 85.34 / 函数 80.00）：${JSON.stringify(run.coverage)}`);
  assert.match(run.summary, /分支覆盖率 85\.34%（暂无比较基准）/m, `摘要应使用分支列的值：${run.summary}`);
});

/**
 * 场景：连续两次全量通过，第一次分支覆盖率 0.00%，第二次 100.00%。
 * 输入：【命令】npm 替身依次返回覆盖率 0.00 与 100.00 的通过 TAP；【时钟】逐次推进到触发分钟。
 * 预期（SPEC-03 / SPEC-04 / SPEC-05）：0% 是有效数值而不是「未采集」——第一次账本 coverage.branch = 0、
 * 摘要写「分支覆盖率 0.00%（暂无比较基准）」；第二次以第一次为基准（基准 0.00%），100% 不算下降。
 * 单号 REQ-20261203-003（SPEC-03 / SPEC-04 头脑风暴：最小值与最大值边界）。 */
test('QA-CV-09 分支覆盖率 0% 与 100% 边界照常记录并可作基准', async function testCronCoverageZeroAndHundredEdges(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupNpmSequence(fs, [
      { exitCode: 0, stdout: f_tap({ cases: [f_case('QA-OK-02 零覆盖用例', 10)], columns: ['0.00', '0.00', '0.00'] }) },
      { exitCode: 0, stdout: f_tap({ cases: [f_case('QA-OK-03 满覆盖用例', 10)], columns: ['100.00', '100.00', '100.00'] }) },
    ]);
  } });
  await f_ensureTask(f);
  const first = await f_runOnce(f, ['ok']);
  assert.equal(first.coverage?.branch, 0, `0% 应作为有效数值落账，不能当成未采集：${JSON.stringify(first.coverage)}`);
  assert.match(first.summary, /分支覆盖率 0\.00%（暂无比较基准）/m, `摘要应如实显示 0%：${first.summary}`);
  const second = await f_runOnce(f, ['ok']);
  // 修订（REQ-20261213-006）：coverage 增加行覆盖率字段（line / lineBaseline / lineAlert），整体断言随新账本口径补行覆盖率字段
  assert.deepEqual(second.coverage, { branch: 100, line: 100, baseline: { runId: first.id, branch: 0 }, alert: false, lineBaseline: { runId: first.id, line: 0 }, lineAlert: false },
    `第二次应以第一次（0%）为基准且不算下降：${JSON.stringify(second.coverage)}`);
  assert.match(second.summary, /分支覆盖率 100\.00%（基准 0\.00%，未下降）/m, `摘要应说明未下降：${second.summary}`);
});

/**
 * 场景：账本基准运行的分支覆盖率带三位小数 80.004，本次覆盖率 80.00。
 * 输入：【文件】一条历史 ok 运行（coverage.branch = 80.004）；【命令】npm 替身退出码 0、覆盖率 80.00。
 * 预期（SPEC-04「保留两位比较」「相等不算下降」）：基准按两位小数即 80.00，与本次持平——
 * 账本 alert = false，摘要写「基准 80.00%，未下降」，界面无覆盖率告警。
 * 单号 REQ-20261203-003（SPEC-04 头脑风暴：按两位小数比较）。 */
test('QA-CV-10 基准带多余小数位时按两位小数比较不算下降', async function testCronCoverageBaselineRoundedCompare(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { seed: (fs) => {
    f_seedRuns(fs, [f_historyRun('cr-seed-rd', '2026-12-02T10:00:00.000Z', { coverage: f_cov(80.004) })]);
    f_setupNpmSequence(fs, [{ exitCode: 0, stdout: f_tap({ cases: [f_case('QA-OK-04 舍入比较用例', 10)], columns: ['80.00', '80.00', '80.00'] }) }]);
  } });
  await f_ensureTask(f);
  const run = await f_runOnce(f, ['ok']);
  assert.equal(run.coverage?.alert, false, `基准按两位小数为 80.00，与本次持平不应告警：${JSON.stringify(run.coverage)}`);
  assert.match(run.summary, /分支覆盖率 80\.00%（基准 80\.00%，未下降）/m, `摘要应说明未下降：${run.summary}`);
  const region = await f_openGlobalRegion(f);
  await expect(region.locator('.cron-coverage-alert'), '按两位小数持平时不显示覆盖率告警').toHaveCount(0);
});

/**
 * 场景：连续三次真实到点运行——第一次通过（覆盖率 80.00）；第二次全量有用例失败且重跑仍失败
 * （终态 failed，覆盖率 60.00，另有一条首轮通过用例耗时 2600ms）；第三次通过（覆盖率 79.00）。
 * 输入：【命令】npm 替身依次返回三种输出；node 重跑替身恒返回该用例仍失败。
 * 预期（SPEC-04 / SPEC-06 / 界面设计「失败态下覆盖率与耗时照常按本次采集结果展示」）：
 * 第二次运行虽然失败，仍如实记录 coverage（含与 80 的比较结论）与 slowCases，摘要同时带覆盖率说明和
 * 耗时告警，界面摘要卡显示这两项；但失败运行不作基准——第三次运行的基准取第一次（80.00），
 * 写「较基准 80.00% 下降 1.00%，告警」。
 * 单号 REQ-20261203-003（SPEC-04 / SPEC-06 头脑风暴：真实失败运行的记录、展示与基准跳过）；
 * 修订 REQ-20261211-004（SPEC-01 slowCases 带 file、SPEC-03 首行「超过上限」——本轮按新规格修订
 * 后为红灯：代码不附加 sidecar 参数、slowCases 不带 file，首行文案仍为「超过 2 秒」）。 */
test('QA-CV-11 失败运行照常记录展示覆盖率与耗时但不作基准', async function testCronFailedRunRecordsStatsButNotBaseline(t) {
  await f_mockClock(t);
  const failingName = 'QA-OK-06 重跑仍失败的用例';
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupNpmSequence(fs, [
      { exitCode: 0, stdout: f_tap({ cases: [f_case('QA-OK-05 第一次用例', 10)], columns: ['80.00', '80.00', '80.00'] }),
        events: [{ file: 'scripts/tests/qa/first.test.mjs', name: 'QA-OK-05 第一次用例', durationMs: 10 }] },
      { exitCode: 1, stdout: f_tap({
        cases: [
          f_case('QA-OK-07 失败轮里的慢用例', 2600),
          f_failCase(failingName, { location: './scripts/tests/ui/tasks/qa-fail.test.mjs:1:1', message: '重跑仍失败' }),
        ],
        failCount: 1,
        columns: ['60.00', '60.00', '60.00'],
      }),
        events: [
          { file: 'scripts/tests/qa/slow.test.mjs', name: 'QA-OK-07 失败轮里的慢用例', durationMs: 2600 },
          { file: 'scripts/tests/qa/fail.test.mjs', name: failingName, durationMs: 50 },
        ] },
      { exitCode: 0, stdout: f_tap({ cases: [f_case('QA-OK-08 第三次用例', 10)], columns: ['79.00', '79.00', '79.00'] }),
        events: [{ file: 'scripts/tests/qa/third.test.mjs', name: 'QA-OK-08 第三次用例', durationMs: 10 }] },
    ]);
    f_setupNodeRerun(`TAP version 13\nnot ok 1 - ${failingName}\n  ---\n  location: './scripts/tests/ui/tasks/qa-fail.test.mjs:1:1'\n  message: 重跑仍失败\n  ...\n1..1\n# pass 0\n# fail 1\n`, 1);
  } });
  await f_ensureTask(f);
  const first = await f_runOnce(f, ['ok']);
  assert.equal(first.coverage?.branch, 80, `第一次运行应记录覆盖率：${JSON.stringify(first.coverage)}`);

  const failed = await f_runOnce(f, ['failed']);
  assert.equal(failed.status, 'failed', `重跑仍失败时运行应落失败终态：${failed.summary}`);
  // 修订（REQ-20261213-006）：coverage 增加行覆盖率字段，整体断言随新账本口径补行覆盖率字段（失败轮行覆盖 60 同样较基准 80 下降）
  assert.deepEqual(failed.coverage, { branch: 60, line: 60, baseline: { runId: first.id, branch: 80 }, alert: true, lineBaseline: { runId: first.id, line: 80 }, lineAlert: true },
    `失败运行也应如实记录本次覆盖率与比较结论：${JSON.stringify(failed.coverage)}`);
  assert.deepEqual(failed.slowCases, [{ file: 'scripts/tests/qa/slow.test.mjs', name: 'QA-OK-07 失败轮里的慢用例', durationMs: 2600 }],
    `失败运行也应统计首轮耗时且带文件：${JSON.stringify(failed.slowCases)}`);
  assert.match(failed.summary, /分支覆盖率 60\.00%（较基准 80\.00% 下降 20\.00%，告警）/m, `失败运行摘要应带覆盖率告警：${failed.summary}`);
  assert.match(failed.summary, /用例耗时告警：1 条用例超过上限/, `失败运行摘要应带耗时告警：${failed.summary}`);
  const region = await f_openGlobalRegion(f);
  const coverageAlert = region.locator('.cron-coverage-alert');
  await expect(coverageAlert, '失败态下摘要卡仍应显示覆盖率告警').toBeVisible();
  await expect(coverageAlert, '覆盖率告警应显示本次值与基准值').toContainText('60.00%');
  await expect(coverageAlert, '覆盖率告警应显示基准值').toContainText('80.00%');
  await expect(region.locator('.cron-slow-cases-alert'), '失败态下摘要卡仍应显示耗时告警').toBeVisible();

  const third = await f_runOnce(f, ['ok']);
  // 修订（REQ-20261213-006）：coverage 增加行覆盖率字段，整体断言随新账本口径补行覆盖率字段（第三次行覆盖 79 同样较基准 80 下降）
  assert.deepEqual(third.coverage, { branch: 79, line: 79, baseline: { runId: first.id, branch: 80 }, alert: true, lineBaseline: { runId: first.id, line: 80 }, lineAlert: true },
    `失败运行不作基准，第三次应以第一次（80.00）为基准：${JSON.stringify(third.coverage)}`);
  assert.match(third.summary, /较基准 80\.00% 下降 1\.00%，告警/m, `摘要应写明基准 80.00：${third.summary}`);
});

/**
 * 场景：全量通过，慢用例写在套件（嵌套子测试）里——node --test 的 TAP 输出中嵌套用例行带缩进
 * （如「    ok 1 - 套件内慢用例」），套件自身耗时不长。
 * 输入：【命令】npm 替身退出码 0、带缩进嵌套用例块（duration_ms 3000）的 TAP。
 * 预期（SPEC-06「解析每条用例的执行毫秒数」「有任一用例严格大于 2000ms 时判为超时告警」）：
 * 嵌套在套件里的用例同样是「用例」，耗时 3000ms 应进 slowCases 并在摘要与界面告警。
 * 单号 REQ-20261203-003（SPEC-06 头脑风暴：缩进的嵌套用例行是否被统计）。 */
test('QA-DU-07 嵌套在套件里的用例超 2 秒同样告警', async function testCronNestedCaseDurationCounted(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupNpmSequence(fs, [{ exitCode: 0, stdout: f_tap({
      cases: [
        '# Subtest: 套件',
        f_case('QA-OK-09 套件内快用例', 20, '    '),
        f_case('QA-OK-10 套件内慢用例', 3000, '    '),
        f_case('套件', 3020.5),
        f_case('QA-OK-11 顶层用例', 15),
      ],
    }) }]);
  } });
  await f_ensureTask(f);
  const run = await f_runOnce(f, ['ok']);
  assert.ok(run.slowCases?.some((c) => c.name === 'QA-OK-10 套件内慢用例' && c.durationMs === 3000),
    `嵌套用例超 2 秒也应进耗时告警（按规格每条用例都统计）：${JSON.stringify(run.slowCases)}`);
  assert.match(run.summary, /QA-OK-10 套件内慢用例/, `摘要应点名嵌套的慢用例：${run.summary}`);
});

/**
 * 场景：连续两轮全量通过（无覆盖率），每轮两条用例耗时分别为 2000.5ms（刚超过 2 秒）与 5000ms；
 * 第二轮只为把第一轮推进历史列表（展开入口在历史行上）。
 * 输入：【命令】npm 替身退出码 0、两条超时用例的 TAP；【命令】sidecar 事件文件带三条用例的文件与
 * 耗时（REQ-20261211-004 SPEC-01）；【时钟】逐次推进到触发分钟。
 * 预期（SPEC-06 / 界面设计）：slowCases 按输出顺序列出两条（带文件）；摘要写「用例耗时告警：2 条
 * 用例超过上限」并逐条点名；摘要卡显示耗时告警首行（2 条）；展开「查看输出」后逐条列出
 * 「用例名 · 耗时ms」（行内含登记入口，按包含断言）。
 * 单号 REQ-20261203-003（SPEC-06 头脑风暴：刚超过边界与多条告警的计数与逐条展示）；修订
 * REQ-20261211-004（SPEC-01 slowCases 带 file、SPEC-03 首行「超过上限」、告警行含登记入口——
 * 本轮按新规格修订后为红灯）。 */
test('QA-DU-08 刚超过 2 秒与多条超时用例逐条告警', async function testCronSlowCaseJustOverAndMultiple(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { setup({ fs }) {
    const events = [
      { file: 'scripts/tests/qa/edge.test.mjs', name: 'QA-OK-12 刚超边界用例', durationMs: 2000.5 },
      { file: 'scripts/tests/qa/quick.test.mjs', name: 'QA-OK-13 快用例', durationMs: 40 },
      { file: 'scripts/tests/qa/very-slow.test.mjs', name: 'QA-OK-14 很慢用例', durationMs: 5000 },
    ];
    f_setupNpmSequence(fs, [{ exitCode: 0, stdout: f_tap({
      cases: [f_case('QA-OK-12 刚超边界用例', 2000.5), f_case('QA-OK-13 快用例', 40), f_case('QA-OK-14 很慢用例', 5000)],
    }), events }]);
  } });
  await f_ensureTask(f);
  const run = await f_runOnce(f, ['ok']);
  // 再跑一轮同样的输出：让前一轮落进历史列表（「查看输出」展开入口在历史行上）
  await f_runOnce(f, ['ok']);
  assert.deepEqual(run.slowCases, [
    { file: 'scripts/tests/qa/edge.test.mjs', name: 'QA-OK-12 刚超边界用例', durationMs: 2000.5 },
    { file: 'scripts/tests/qa/very-slow.test.mjs', name: 'QA-OK-14 很慢用例', durationMs: 5000 },
  ], `超过 2 秒的用例应按输出顺序逐条列出且带文件：${JSON.stringify(run.slowCases)}`);
  assert.match(run.summary, /用例耗时告警：2 条用例超过上限/, `摘要应给出告警条数：${run.summary}`);
  assert.match(run.summary, /QA-OK-12 刚超边界用例 · 2000\.5ms/, `摘要应点名刚超边界的用例：${run.summary}`);
  assert.match(run.summary, /QA-OK-14 很慢用例 · 5000ms/, `摘要应点名列出的第二条用例：${run.summary}`);
  const region = await f_openGlobalRegion(f);
  const head = region.locator('.cron-slow-cases-alert .cron-slow-cases-head');
  await expect(head, '摘要卡应显示耗时告警首行').toContainText('用例耗时告警：2 条用例超过上限');
  await region.locator(`[data-cron-expand="${run.id}"]`).click();
  const detail = region.locator('.cron-run-detail').first();
  await expect(detail, '运行的展开应出现').toBeVisible();
  const lines = detail.locator('.cron-slow-cases-alert .cron-slow-case');
  await expect(lines, '展开后应逐条列出两条超时用例').toHaveCount(2);
  await expect(lines.nth(0), '第一条应列出刚超边界的用例与耗时').toContainText('QA-OK-12 刚超边界用例 · 2000.5ms');
  await expect(lines.nth(1), '第二条应列出很慢的用例与耗时').toContainText('QA-OK-14 很慢用例 · 5000ms');
});

/**
 * 场景：账本里有一条历史运行（覆盖率 75.50，较基准 80.00 下降；一条用例耗时 2450.5ms）。
 * 输入：【文件】三条历史运行（新 → 旧）与一条启用的定时任务：普通运行、带下降告警与耗时告警的运行、覆盖率 80 的运行
 * （告警运行落在历史列表里，有「查看输出」展开入口）。
 * 预期（界面设计「历史运行展开明细中同样展示覆盖率行与耗时告警块（数据取自各运行自身的账本字段）」）：
 * 展开该历史运行后，明细里有覆盖率告警行（含 75.50%、80.00%）与耗时告警块（首行 1 条 +
 * 逐条「用例名 · 耗时ms」），内容与账本一致。
 * 单号 REQ-20261203-003（界面设计头脑风暴：历史展开里的覆盖率行与耗时告警块）；修订
 * REQ-20261211-004（SPEC-03 首行文案「超过 2 秒」→「超过上限」——本轮按新规格修订后为红灯）。 */
test('QA-UI-01 历史运行展开里展示覆盖率行与耗时告警块', async function testCronHistoryDetailShowsStats(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { seed: (fs) => {
    f_seedRuns(fs, [
      f_historyRun('cr-seed-ui-latest', '2026-12-02T13:00:00.000Z'),
      f_historyRun('cr-seed-ui-alert', '2026-12-02T12:00:00.000Z', {
        coverage: { branch: 75.5, baseline: { runId: 'cr-seed-ui-base', branch: 80 }, alert: true },
        slowCases: [{ name: '旧慢用例', durationMs: 2450.5 }],
      }),
      f_historyRun('cr-seed-ui-base', '2026-12-02T10:00:00.000Z', { coverage: f_cov(80) }),
    ]);
    f_setupNpmSequence(fs, [{ exitCode: 0, stdout: f_tap({ cases: [f_case('QA-OK-15 占位用例', 10)] }) }]);
  } });
  // 项目要有配置的定时任务才会出现在「定时测试结果」区（创建后不推进时钟，不再触发新运行）
  await f_ensureTask(f);
  const region = await f_openGlobalRegion(f);
  await region.locator('[data-cron-expand="cr-seed-ui-alert"]').click();
  const detail = region.locator('.cron-run-detail').first();
  await expect(detail, '历史运行的展开应出现').toBeVisible();
  const coverageAlert = detail.locator('.cron-coverage-alert');
  await expect(coverageAlert, '历史展开应有覆盖率告警行').toBeVisible();
  await expect(coverageAlert, '覆盖率告警行应显示本次值').toContainText('75.50%');
  await expect(coverageAlert, '覆盖率告警应显示基准值').toContainText('80.00%');
  await expect(coverageAlert, '覆盖率告警行应写明下降幅度').toContainText('下降 4.50%');
  const slow = detail.locator('.cron-slow-cases-alert');
  await expect(slow, '历史展开应有耗时告警块').toBeVisible();
  assert.equal(await slow.locator('.cron-slow-cases-head').innerText(), '用例耗时告警：1 条用例超过上限', `历史展开首行应为「超过上限」：${await slow.locator('.cron-slow-cases-head').innerText()}`);
  // 种子历史数据不带 file（旧账本兼容口径）：告警行不渲染登记入口，行文本保持「用例名 · 耗时ms」
  await expect(slow.locator('.cron-slow-case'), '耗时告警块应逐条列出用例与耗时').toHaveText('旧慢用例 · 2450.5ms');
});
