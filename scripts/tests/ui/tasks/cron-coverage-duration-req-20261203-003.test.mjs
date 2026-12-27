// REQ-20261203-003 定时任务去掉变异测试、全量测试加分支覆盖率与用例耗时统计：
// 浏览器黑盒用例（lite 链：真实页面 + 生产前后端）。环境边界经 litenvi-node：npm 用户命令替身
// 返回受控 TAP 输出与退出码（命令边界，不替换解析、基准比较、告警与落账逻辑）；时钟边界经
// scripts/lib/cron-tasks.mjs 显式从 litenvi-node/lite-timer.mjs 导入时间绑定（未 t_mock 时透传原生）（与 cron-truncated-output 同型装配）；ATB_CRON_TICK_MS=100 加速到期检查。 覆盖面：覆盖率采集与暂无基准（SPEC-03/SPEC-05 正常）、基准比较下降告警与未下降（SPEC-04）、 基准选取跳过失败与无覆盖率运行（SPEC-04 异常）、本次未采集到覆盖率（SPEC-05 异常）、 用例耗时超 2 秒告警与不超时（SPEC-06）、新运行不再执行变异测试与历史变异记录只读保留
//（SPEC-01/SPEC-02）。页脚文案修订见 cron-footer 两个用例文件（SPEC-07）。
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';

const f_originalTick = process.env.ATB_CRON_TICK_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_originalTick;
});
process.env.ATB_CRON_TICK_MS = '100';

const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_EPOCH = Date.parse('2026-12-03T10:00:30.000Z');

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_runs = (f) => (f.environment.fs.exists(f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);

// npm 用户命令替身：返回受控输出与退出码（命令边界替身，不替换解析/比较/告警逻辑）。
// 修订（REQ-20261211-004 SPEC-01）：按收到的 --test-reporter-destination 参数把 node:test 事件流
//（test:pass 行，带绝对 file 与 durationMs）写成 JSONL 事件文件（options.events 提供，模拟
// sidecar reporter 的真实输出；缺省不写，即回退口径）。
function f_argValueList(argv, name) {
  const out = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === name) { out.push(argv[i + 1]); i += 1; }
    else if (String(argv[i]).startsWith(`${name}=`)) out.push(String(argv[i]).slice(name.length + 1));
  }
  return out;
}

// 栈命令替身（REQ-20261218-006 SPEC-03 两段命令形态）：eslint 替身回应静态检查段（清单声明的
// lint 脚本步骤），node 替身回应覆盖率测试段（栈目录覆盖率命令）；gate 非空时挂起进程不退出，
// 由用例分段写入输出后释放（两段按到达序共用一份 gate）。calls 记录每次 [命令, ...argv] 供命令断言。
function f_setupStackCommands(options) {
  let f_nodeSeq = 0;
  // 内置 node 实现（REQ-20261218-006：node 替身只拦覆盖率测试段形态；CLI 经 node 直拉
  //（spawn node <…>/atb.mjs …）回落内置实现真实执行，不进替身）
  const f_builtinNode = mgr.command('node').t_impl?.() ?? null; // 覆盖率测试段的到达序（函数型 stdout / exitCode 的入参）
  (options.fs.writeTextFile ?? options.fs.writeFileSync.bind(options.fs))('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // REQ-20261209-001 两段编排：启动前检查 lint 与 test:coverage 脚本配置
    mgr.t_defineUserCommand('eslint', {
    i_runSync: () => ({ status: options.lint?.exitCode ?? 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      options.calls?.push(['eslint', ...argv]);
      if (options.spawnError) { queueMicrotask(() => proc.emit('error', options.spawnError)); return; } // 启动失败模拟（REQ-20261208-006：延后一个微任务派发 error 事件）
      const lint = options.lint ?? {};
      if (lint.stdout) proc.stdout.write(lint.stdout);
      proc.emit('exit', lint.exitCode ?? 0, null); // 静态检查段即时通过（原语义：闸门只挂覆盖率测试段）
      proc.emit('close', lint.exitCode ?? 0, null);
    },
  });
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: options.test?.exitCode ?? options.exitCode ?? 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (f_builtinNode && String(argv[0] ?? '').endsWith('atb.mjs')) return f_builtinNode.i_run(argv, ctx, proc); // CLI 直拉回落内置 node
      options.calls?.push(['node', ...argv]);
      if (options.spawnError) { queueMicrotask(() => proc.emit('error', options.spawnError)); return; } // 启动失败模拟（REQ-20261208-006：延后一个微任务派发 error 事件）
      // REQ-20261211-004 SPEC-01：按收到的 --test-reporter-destination 参数把 node:test 事件流
      //（test:pass 行，带绝对 file 与 durationMs）写成 JSONL 事件文件（options.events 提供时）
      const eventsFile = f_argValueList(argv, '--test-reporter-destination').find((d) => d && d !== 'stdout');
      if (eventsFile && Array.isArray(options.events)) {
        const jsonl = options.events.map((e) => JSON.stringify({
          type: 'test:pass', name: e.name, file: `${i_PROJECT_ROOT}/${e.file}`, nesting: 0, durationMs: e.durationMs,
        })).join('\n') + '\n';
        (options.fs.writeTextFile ?? options.fs.writeFileSync.bind(options.fs))(eventsFile, jsonl);
      }
      f_nodeSeq += 1; // 覆盖率测试段到达序（函数型 stdout / exitCode 的入参）
      const f_unwrap = (v) => (typeof v === 'function' ? v(f_nodeSeq) : v);
      const conf = options.test ?? {};
      const out = f_unwrap(conf.stdout ?? options.stdout);
      if (out) proc.stdout.write(out);
      if (options.gateTest ?? options.gate) { (options.gateTest ?? options.gate).push(proc); return; }
      proc.emit('exit', f_unwrap(conf.exitCode ?? options.exitCode) ?? 0, null);
      proc.emit('close', f_unwrap(conf.exitCode ?? options.exitCode) ?? 0, null);
    },
  });
}

async function f_mockClock(t) {
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
}

const f_createTask = (f, body = { name: '夜间全量测试', cron: '* * * * *', enabled: true }) =>
  f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, body);

// 一条全量通过的 TAP 输出；okLines 为完整用例行（含 YAML duration_ms），coverage 为 all files
// 行的三个百分比字符串（无覆盖率时传 null）
function f_passOutput({ cases, coverage }) {
  const lines = ['TAP version 13', ...cases];
  lines.push('1..1', '# tests 1', '# pass 1', '# fail 0');
  if (coverage) {
    lines.push(
      '# start of coverage report',
      '# -----------------------------------------------------------',
      '# file       | line % | branch % | funcs % | uncovered lines',
      '# -----------------------------------------------------------',
      `# a.test.mjs | ${coverage} | ${coverage} | ${coverage} | `,
      '# -----------------------------------------------------------',
      `# all files  | ${coverage} | ${coverage} | ${coverage} | `,
      '# -----------------------------------------------------------',
      '# end of coverage report',
    );
  }
  return `${lines.join('\n')}\n`;
}
const f_case = (name, durationMs) => `ok 1 - ${name}\n  ---\n  duration_ms: ${durationMs}\n  ...`;

// 种子历史运行：runs.json 里预置账本（status / coverage 字段按本单 README 规格的账本口径）
function f_seedRuns(fs, runs) {
  fs.writeFileSync(f_RUNS_FILE, JSON.stringify({
    version: 1,
    runs,
    deferrals: [],
    skipped: [],
    trimmed: { runs: 0, deferrals: 0, lastTrimmedAt: null },
  }, null, 2));
}
const f_historyRun = (id, triggerAt, { status = 'ok', coverage = null, mutation = null } = {}) => ({
  id,
  taskId: 'ct-seed-1',
  taskName: '夜间全量测试',
  triggerAt,
  startedAt: triggerAt,
  status,
  exitCode: status === 'ok' ? 0 : 1,
  durationMs: 60_000,
  lint: { ok: true, error: '' },
  test: { ran: true, pass: 40, fail: 0, output: 'TAP version 13\n# tests 40\n# pass 40\n# fail 0\n' },
  summary: status === 'ok' ? '覆盖率测试通过（通过 40 · 失败 0）' : '覆盖率测试失败（保留 1 条失败用例）',
  failures: [],
  excludedCount: 0,
  bugIds: [],
  rerun: { rounds: 0, passedOnRerun: [], output: '' },
  ...(coverage ? { coverage } : {}),
  ...(mutation ? { mutation } : {}),
});
const f_cov = (branch, { baseline = null, alert = false } = {}) => ({ branch, baseline, alert });
// 历史变异记录样例（本轮需求合入前的账本口径，只读保留对象）
const f_oldMutation = {
  status: 'done',
  reason: '',
  timezone: '',
  windowStart: '2026-12-01T00:00:00.000Z',
  windowEnd: '2026-12-02T00:00:00.000Z',
  baseline: 'abc1234def5678',
  results: [{ file: 'scripts/tests/old-case.test.mjs', status: 'stable-green', itemId: 'REQ-20261127-001', runs: 3, cases: ['旧变异用例'], bugIds: [] }],
};

async function f_openGlobalRegion(f) {
  await f.page.locator('#btnGlobal').click();
  return f.page.locator('[aria-label="定时测试结果"]');
}

/**
 * 场景：首次定时全量测试通过，输出带覆盖率报告（all files 分支覆盖率 76.25%），项目此前没有任何运行。
 * 输入：【命令】npm 替身退出码 0、含覆盖率报告的 TAP；【时钟】推进到触发分钟。
 * 预期：全量命令仍是 npm test（一次）；账本 coverage.branch=76.25、无基准；摘要含
 * 「分支覆盖率 76.25%（暂无比较基准）」；界面摘要卡显示覆盖率说明，不显示下降告警。
 * 单号 REQ-20261203-003（SPEC-03 / SPEC-05b）。
 * 当前红灯原因：代码不解析覆盖率，账本没有 coverage 字段，摘要与界面都没有覆盖率内容。
 * 单号：REQ-20261203-003。 */
test('SC-CV-01 首次运行采集覆盖率并说明暂无比较基准', async function testCronCoverageFirstRunNoBaseline(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupStackCommands({ fs, exitCode: 0, calls, stdout: f_passOutput({ cases: [f_case('SC-OK-01 覆盖率基线用例', 12.3)], coverage: '76.25' }) });
  } });
  assert.deepEqual(f_runs(f), [], '触发前没有运行记录');
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 30_000, message: '运行应落入通过终态' }).toBe('ok');
  f_assertTwoSegmentCalls(calls, '全量命令改为 test:coverage（REQ-20261209-001 修订：先 lint 后 test:coverage 各一次）');
  const run = f_runs(f)[0];
  assert.equal(run.coverage?.branch, 76.25, `账本应记录本次分支覆盖率：${JSON.stringify(run.coverage)}`);
  assert.equal(run.coverage?.baseline, null, '没有历史可比运行时基准为空');
  assert.equal(run.coverage?.alert, false, '暂无比较基准不触发告警');
  assert.match(run.summary, /分支覆盖率 76\.25%（暂无比较基准）/m, `摘要应说明覆盖率与暂无基准：${run.summary}`);
  const region = await f_openGlobalRegion(f);
  await expect(region.locator('.cron-coverage-note'), '摘要卡应显示覆盖率说明').toContainText('分支覆盖率 76.25%');
  await expect(region.locator('.cron-coverage-alert'), '未下降时不显示覆盖率告警').toHaveCount(0);
});

/**
 * 场景：账本里已有一次成功且采集到覆盖率（80）的运行，本次全量通过且覆盖率为 75.50。
 * 输入：【文件】一条历史 ok 运行（coverage.branch=80）；【命令】npm 替身退出码 0、覆盖率 75.50；
 * 【时钟】推进到触发分钟。
 * 预期：账本 coverage.branch=75.50、baseline 指向历史运行、alert=true；摘要含
 * 「分支覆盖率 75.50%（较基准 80.00% 下降 4.50%，告警）」；界面摘要卡以告警样式显示本次值、
 * 基准值与下降幅度。
 * 单号 REQ-20261203-003（SPEC-04 正常）。
 * 当前红灯原因：代码没有覆盖率基准比较与告警，摘要与界面都没有下降告警。
 * 单号：REQ-20261203-003。 */
test('SC-CV-02 覆盖率低于基准时告警', async function testCronCoverageDropAlert(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { seed: (fs) => {
    f_seedRuns(fs, [f_historyRun('cr-seed-a', '2026-12-02T10:00:00.000Z', { coverage: f_cov(80) })]);
    f_setupStackCommands({ fs, exitCode: 0, stdout: f_passOutput({ cases: [f_case('SC-OK-02 下降场景用例', 20)], coverage: '75.50' }) });
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f).filter((r) => r.id !== 'cr-seed-a')[0]?.status, { timeout: 30_000, message: '运行应落入通过终态' }).toBe('ok');
  const run = f_runs(f).filter((r) => r.id !== 'cr-seed-a')[0];
  assert.equal(run.coverage?.branch, 75.5, `账本应记录本次覆盖率：${JSON.stringify(run.coverage)}`);
  assert.deepEqual(run.coverage?.baseline, { runId: 'cr-seed-a', branch: 80 }, '基准应指向最近一次可比运行');
  assert.equal(run.coverage?.alert, true, '覆盖率下降应记告警');
  assert.match(run.summary, /分支覆盖率 75\.50%（较基准 80\.00% 下降 4\.50%，告警）/m, `摘要应说明下降告警：${run.summary}`);
  const region = await f_openGlobalRegion(f);
  const alert = region.locator('.cron-coverage-alert');
  await expect(alert, '下降时应显示覆盖率告警').toBeVisible();
  await expect(alert, '告警应包含本次值').toContainText('75.50%');
  await expect(alert, '告警应包含基准值').toContainText('80.00%');
  await expect(alert, '告警应写明下降').toContainText('告警');
});

/**
 * 场景：基准为 70，本次覆盖率 70.00（相等）。
 * 输入：【文件】一条历史 ok 运行（coverage.branch=70）；【命令】npm 替身退出码 0、覆盖率 70.00。
 * 预期：相等不算下降：摘要写「基准 70.00%，未下降」，账本 alert=false，界面无告警。
 * 单号 REQ-20261203-003（SPEC-04）。
 * 当前红灯原因：无基准比较逻辑，摘要没有未下降说明。
 * 单号：REQ-20261203-003。 */
test('SC-CV-03 覆盖率与基准持平不算下降', async function testCronCoverageEqualNoAlert(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { seed: (fs) => {
    f_seedRuns(fs, [f_historyRun('cr-seed-b', '2026-12-02T10:00:00.000Z', { coverage: f_cov(70) })]);
    f_setupStackCommands({ fs, exitCode: 0, stdout: f_passOutput({ cases: [f_case('SC-OK-03 持平场景用例', 15)], coverage: '70.00' }) });
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f).filter((r) => r.id !== 'cr-seed-b')[0]?.status, { timeout: 30_000, message: '运行应落入通过终态' }).toBe('ok');
  const run = f_runs(f).filter((r) => r.id !== 'cr-seed-b')[0];
  assert.equal(run.coverage?.alert, false, '持平不告警');
  assert.match(run.summary, /分支覆盖率 70\.00%（基准 70\.00%，未下降）/m, `摘要应说明未下降：${run.summary}`);
  const region = await f_openGlobalRegion(f);
  await expect(region.locator('.cron-coverage-alert'), '持平时不显示覆盖率告警').toHaveCount(0);
});

/**
 * 场景：历史账本三条运行（从新到旧）：ok 但没有覆盖率、failed 且有覆盖率 60、ok 且有覆盖率 82.40。
 * 本次覆盖率为 81.90。
 * 输入：【文件】三条历史运行；【命令】npm 替身退出码 0、覆盖率 81.90。
 * 预期：基准选取跳过无覆盖率的 ok 运行与 failed 运行，取更早的 82.40：摘要含「较基准 82.40% 下降」，
 * 界面告警显示基准 82.40%。
 * 单号 REQ-20261203-003（SPEC-04 异常：基准选取）。
 * 当前红灯原因：无基准选取逻辑，无法跳过不可比运行。
 * 单号：REQ-20261203-003。 */
test('SC-CV-04 基准选取跳过失败运行与无覆盖率运行', async function testCronCoverageBaselineSelection(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { seed: (fs) => {
    f_seedRuns(fs, [
      f_historyRun('cr-seed-new', '2026-12-02T12:00:00.000Z'),
      f_historyRun('cr-seed-fail', '2026-12-02T11:00:00.000Z', { status: 'failed', coverage: f_cov(60) }),
      f_historyRun('cr-seed-old', '2026-12-02T10:00:00.000Z', { coverage: f_cov(82.4) }),
    ]);
    f_setupStackCommands({ fs, exitCode: 0, stdout: f_passOutput({ cases: [f_case('SC-OK-04 基准选取场景用例', 18)], coverage: '81.90' }) });
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f).filter((r) => !String(r.id).startsWith('cr-seed')).at(-1)?.status,
    { timeout: 30_000, message: '本单新运行应落入通过终态' }).toBe('ok');
  const run = f_runs(f).filter((r) => !String(r.id).startsWith('cr-seed')).at(-1);
  assert.deepEqual(run.coverage?.baseline, { runId: 'cr-seed-old', branch: 82.4 },
    `基准应取最近一次成功且采集到覆盖率的运行：${JSON.stringify(run.coverage)}`);
  assert.equal(run.coverage?.alert, true, '低于基准应告警');
  assert.match(run.summary, /较基准 82\.40% 下降 0\.50%，告警/m, `摘要应写明基准与下降幅度：${run.summary}`);
  const region = await f_openGlobalRegion(f);
  await expect(region.locator('.cron-coverage-alert'), '界面告警应显示基准值').toContainText('82.40%');
});

/**
 * 场景：全量通过但输出没有覆盖率报告（项目未开覆盖率采集）。
 * 输入：【命令】npm 替身退出码 0、无覆盖率段的 TAP。
 * 预期：账本 coverage 为空；摘要含「本次未采集到分支覆盖率」；无告警；界面无覆盖率告警。
 * 单号 REQ-20261203-003（SPEC-05a）。
 * 当前红灯原因：代码没有覆盖率采集分支，摘要没有未采集说明。
 * 单号：REQ-20261203-003。 */
test('SC-CV-05 未采集到覆盖率时如实说明', async function testCronCoverageNotCollected(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupStackCommands({ fs, exitCode: 0, stdout: f_passOutput({ cases: [f_case('SC-OK-05 无覆盖率用例', 10)], coverage: null }) });
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 30_000, message: '运行应落入通过终态' }).toBe('ok');
  const run = f_runs(f)[0];
  assert.equal(run.coverage ?? null, null, `未采集到覆盖率时账本 coverage 为空：${JSON.stringify(run.coverage)}`);
  assert.match(run.summary, /本次未采集到分支覆盖率/m, `摘要应说明未采集：${run.summary}`);
  assert.doesNotMatch(run.summary, /告警/, `未采集不算问题，不应有告警：${run.summary}`);
  const region = await f_openGlobalRegion(f);
  await expect(region.locator('.cron-coverage-alert'), '未采集时不显示覆盖率告警').toHaveCount(0);
});

/**
 * 场景：全量通过，两条用例的执行耗时分别为 2450.5ms 与 300.5ms（输出含覆盖率，无历史基准）。
 * 输入：【命令】npm 替身退出码 0、含 duration_ms 的 TAP；【命令】sidecar 事件文件带两条用例的
 * 文件与耗时（REQ-20261211-004 SPEC-01）。
 * 预期：账本 slowCases 恰含超 2 秒的那条（文件、名称与 2450.5ms）；摘要含「用例耗时告警：1 条用例
 * 超过上限」并点名用例；界面摘要卡以告警样式列出该用例与耗时。
 * 单号 REQ-20261203-003（SPEC-06 正常）；修订 REQ-20261211-004（SPEC-01 slowCases 带 file、
 * SPEC-03 首行「超过上限」——登记时该断言未执行到，本轮按新规格修订后为红灯）。
 * 当前红灯原因：代码不附加 sidecar 参数、slowCases 不带 file，首行文案仍为「超过 2 秒」。
 * 单号：REQ-20261211-004；REQ-20261203-003。 */
test('SC-DU-01 用例超过 2 秒时告警', async function testCronSlowCaseAlert(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupStackCommands({ fs, exitCode: 0, stdout: f_passOutput({
      cases: [f_case('SC-OK-06 慢用例', 2450.5), f_case('SC-OK-07 快用例', 300.5)],
      coverage: '76.25',
    }), events: [
      { file: 'scripts/tests/dur/slow.test.mjs', name: 'SC-OK-06 慢用例', durationMs: 2450.5 },
      { file: 'scripts/tests/dur/fast.test.mjs', name: 'SC-OK-07 快用例', durationMs: 300.5 },
    ] });
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 30_000, message: '运行应落入通过终态' }).toBe('ok');
  const run = f_runs(f)[0];
  assert.deepEqual(run.slowCases, [{ file: 'scripts/tests/dur/slow.test.mjs', name: 'SC-OK-06 慢用例', durationMs: 2450.5 }],
    `账本应只列超 2 秒的用例且带所在文件：${JSON.stringify(run.slowCases)}`);
  assert.match(run.summary, /用例耗时告警：1 条用例超过上限/m, `摘要应说明耗时告警：${run.summary}`);
  assert.match(run.summary, /SC-OK-06 慢用例/, `摘要应点名超时用例：${run.summary}`);
  assert.match(run.summary, /2450\.5ms/, `摘要应给出耗时数值：${run.summary}`);
  const region = await f_openGlobalRegion(f);
  const alert = region.locator('.cron-slow-cases-alert');
  await expect(alert, '有超时用例时应显示耗时告警').toBeVisible();
  await expect(alert, '告警应列出超时用例名').toContainText('SC-OK-06 慢用例');
  await expect(alert, '告警应给出耗时').toContainText('2450.5ms');
});

/**
 * 场景：全部用例耗时都低于 2 秒（1999ms 与 30ms）。
 * 输入：【命令】npm 替身退出码 0、含 duration_ms 的 TAP。
 * 预期：slowCases 为空、摘要不含耗时告警、界面无耗时告警块。
 * 单号 REQ-20261203-003（SPEC-06）。
 * 当前红灯原因：无耗时统计口径，无法验证不超时分支的账本与界面表现。
 * 单号：REQ-20261203-003。 */
test('SC-DU-02 用例均不超 2 秒时不告警', async function testCronSlowCaseNone(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupStackCommands({ fs, exitCode: 0, stdout: f_passOutput({
      cases: [f_case('SC-OK-08 临界用例', 1999), f_case('SC-OK-09 很快用例', 30)],
      coverage: null,
    }) });
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 30_000, message: '运行应落入通过终态' }).toBe('ok');
  const run = f_runs(f)[0];
  assert.deepEqual(run.slowCases, [], `没有超时用例时 slowCases 为空：${JSON.stringify(run.slowCases)}`);
  assert.doesNotMatch(run.summary, /用例耗时告警/, `不应有耗时告警：${run.summary}`);
  const region = await f_openGlobalRegion(f);
  await expect(region.locator('.cron-slow-cases-alert'), '无超时用例时不显示耗时告警').toHaveCount(0);
});

/**
 * 场景：全量通过（无历史运行）。
 * 输入：【命令】npm 替身退出码 0；【时钟】推进到触发分钟。
 * 预期：本次运行没有 mutation 记录（账本字段缺失、视图为 null），摘要不含「变异测试」；
 * 运行成败只由全量阶段决定。
 * 单号 REQ-20261203-003（SPEC-01）。
 * 当前红灯原因：代码仍执行变异测试阶段，摘要追加「变异测试」行、账本带 mutation 字段。
 * 单号：REQ-20261203-003。 */
test('SC-MU-01 新运行不再执行变异测试', async function testCronNoMutationNewRuns(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupStackCommands({ fs, exitCode: 0, stdout: f_passOutput({ cases: [f_case('SC-OK-10 无变异用例', 12)], coverage: null }) });
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 30_000, message: '运行应落入通过终态' }).toBe('ok');
  const run = f_runs(f)[0];
  assert.equal(run.mutation ?? null, null, `新运行不应再有变异测试记录：${JSON.stringify(run.mutation)}`);
  assert.doesNotMatch(run.summary, /变异测试/, `摘要不应再出现变异测试：${run.summary}`);
  const region = await f_openGlobalRegion(f);
  await expect(region.locator('.cron-mutation-note'), '新运行摘要卡不应有变异测试内容').toHaveCount(0);
});

/**
 * 场景：账本里有一条带历史变异记录的运行，再触发一次新运行（本次通过、无覆盖率）。
 * 输入：【文件】一条历史运行（含 mutation 字段）；【命令】npm 替身退出码 0。
 * 预期：历史运行在界面「查看输出」展开里仍显示变异测试明细（基线、用例结论）——只读保留；
 * 新运行没有 mutation 记录、摘要不含「变异测试」。
 * 单号 REQ-20261203-003（SPEC-02，关联 SPEC-01）。
 * 当前红灯原因：新运行仍执行变异测试并在摘要追加变异行，SPEC-01 部分失败。
 * 单号：REQ-20261203-003。 */
test('SC-MU-02 历史变异记录只读保留且新运行无变异内容', async function testCronMutationHistoryReadOnly(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { seed: (fs) => {
    f_seedRuns(fs, [f_historyRun('cr-seed-mut', '2026-12-02T10:00:00.000Z', { mutation: f_oldMutation })]);
    f_setupStackCommands({ fs, exitCode: 0, stdout: f_passOutput({ cases: [f_case('SC-OK-11 新运行用例', 12)], coverage: null }) });
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f).filter((r) => r.id !== 'cr-seed-mut').at(-1)?.status,
    { timeout: 30_000, message: '本单新运行应落入通过终态' }).toBe('ok');
  const newRun = f_runs(f).filter((r) => r.id !== 'cr-seed-mut').at(-1);
  assert.equal(newRun.mutation ?? null, null, `新运行不应有变异测试记录：${JSON.stringify(newRun.mutation)}`);
  assert.doesNotMatch(newRun.summary, /变异测试/, `新运行摘要不应出现变异测试：${newRun.summary}`);
  // 历史记录只读保留：展开历史运行仍能看到变异明细（基线与用例结论）
  const region = await f_openGlobalRegion(f);
  await region.locator('[data-cron-expand="cr-seed-mut"]').click();
  const detail = region.locator('.cron-run-detail').first();
  await expect(detail, '历史运行的展开应出现').toBeVisible();
  await expect(detail.locator('.cron-mutation-detail'), '历史运行的展开应保留变异明细').toBeVisible();
  await expect(detail.locator('.cron-mutation-detail'), '变异明细应含历史基线').toContainText('abc1234def5678');
  await expect(detail.locator('.cron-mutation-detail'), '变异明细应含历史用例结论').toContainText('旧变异用例');
});

// ---------- 以下为 QA 补充用例（只增不改）：头脑风暴补路径分支 ----------

// not ok 失败用例的 TAP 块（YAML 面带 location / message，可带 duration_ms）
const f_failCase = (name, { location, message, durationMs = null }) => {
  const lines = [`not ok 2 - ${name}`, '  ---', `  location: ${location}`, `  message: ${message}`];
  if (durationMs != null) lines.push(`  duration_ms: ${durationMs}`);
  lines.push('  ...');
  return lines.join('\n');
};

// 失败首轮全量输出：ok / not ok 混合 + 汇总行（可带覆盖率段）；退出码 1 走失败重跑路径
function f_mixedOutput({ cases, coverage = null, failCount = 1 }) {
  const lines = ['TAP version 13', ...cases];
  lines.push('1..2', '# tests 2', '# pass 1', `# fail ${failCount}`);
  if (coverage) {
    lines.push(
      '# start of coverage report',
      `# all files  | ${coverage} | ${coverage} | ${coverage} | `,
      '# end of coverage report',
    );
  }
  return `${lines.join('\n')}\n`;
}

// node 命令替身（REQ-20261218-006 SPEC-03 分流形态）：后注册整体接管 node 命令——覆盖率测试段
// 调用（--experimental-test-coverage，无 --test-name-pattern）按 f_setupStackCommands 传入的
// 同一份 options 回应（输出 / 退出码 / sidecar 事件文件写盘），失败重跑调用（--test-name-pattern）
// 按本替身的 rerun 配置回应（重跑通过 → 用例移出失败清单）；calls 只记重跑调用
function f_setupNodeRerun(options) {
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (argv.includes('--test-name-pattern')) {
        (options.rerun.calls ?? options.calls)?.push([...argv]);
        if (options.rerun.stdout) proc.stdout.write(options.rerun.stdout);
        proc.emit('exit', options.rerun.exitCode ?? 0, null);
        proc.emit('close', options.rerun.exitCode ?? 0, null);
        return;
      }
      const eventsFile = f_argValueList(argv, '--test-reporter-destination').find((d) => d && d !== 'stdout');
      if (eventsFile && Array.isArray(options.events)) {
        const jsonl = options.events.map((e) => JSON.stringify({
          type: 'test:pass', name: e.name, file: `${i_PROJECT_ROOT}/${e.file}`, nesting: 0, durationMs: e.durationMs,
        })).join('\n') + '\n';
        (options.fs.writeTextFile ?? options.fs.writeFileSync.bind(options.fs))(eventsFile, jsonl);
      }
      const conf = options.test ?? {};
      const out = conf.stdout ?? options.stdout;
      if (out) proc.stdout.write(out);
      proc.emit('exit', conf.exitCode ?? options.exitCode ?? 0, null);
      proc.emit('close', conf.exitCode ?? options.exitCode ?? 0, null);
    },
  });
}

/**
 * 场景：基准 70，本次覆盖率 88.00（高于基准）。
 * 输入：【文件】一条历史 ok 运行（coverage.branch=70）；【命令】npm 替身退出码 0、覆盖率 88.00。
 * 预期：高于基准不算下降：账本 alert=false、baseline 指向历史运行；摘要写
 * 「分支覆盖率 88.00%（基准 70.00%，未下降）」；界面无覆盖率告警。
 * 单号 REQ-20261203-003（SPEC-04 头脑风暴：上升分支）。
 * 当前红灯原因：无基准比较逻辑（SC-CV-02/03 同源缺口）。
 * 单号：REQ-20261203-003。 */
test('SC-CV-06 覆盖率高于基准时不算下降', async function testCronCoverageRiseNoAlert(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { seed: (fs) => {
    f_seedRuns(fs, [f_historyRun('cr-seed-c', '2026-12-02T10:00:00.000Z', { coverage: f_cov(70) })]);
    f_setupStackCommands({ fs, exitCode: 0, stdout: f_passOutput({ cases: [f_case('SC-OK-12 上升场景用例', 20)], coverage: '88.00' }) });
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f).filter((r) => r.id !== 'cr-seed-c')[0]?.status, { timeout: 30_000, message: '运行应落入通过终态' }).toBe('ok');
  const run = f_runs(f).filter((r) => r.id !== 'cr-seed-c')[0];
  assert.equal(run.coverage?.branch, 88, `账本应记录本次覆盖率：${JSON.stringify(run.coverage)}`);
  assert.deepEqual(run.coverage?.baseline, { runId: 'cr-seed-c', branch: 70 }, '基准应指向历史可比运行');
  assert.equal(run.coverage?.alert, false, '高于基准不告警');
  assert.match(run.summary, /分支覆盖率 88\.00%（基准 70\.00%，未下降）/m, `摘要应说明未下降：${run.summary}`);
  const region = await f_openGlobalRegion(f);
  await expect(region.locator('.cron-coverage-alert'), '上升时不显示覆盖率告警').toHaveCount(0);
});

/**
 * 场景：覆盖率报告 all files 分支列给出三位小数 76.246，无历史运行。
 * 输入：【命令】npm 替身退出码 0、覆盖率段分支列 76.246。
 * 预期：账本 coverage.branch 落为保留两位的 76.25；摘要写「分支覆盖率 76.25%（暂无比较基准）」。
 * 单号 REQ-20261203-003（SPEC-03 头脑风暴：小数位舍入边界）。
 * 当前红灯原因：无覆盖率解析（SC-CV-01 同源缺口）。
 * 单号：REQ-20261203-003。 */
test('SC-CV-07 覆盖率百分比保留两位小数落账', async function testCronCoverageRoundsTwoDecimals(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupStackCommands({ fs, exitCode: 0, stdout: f_passOutput({ cases: [f_case('SC-OK-13 舍入场景用例', 10)], coverage: '76.246' }) });
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 30_000, message: '运行应落入通过终态' }).toBe('ok');
  const run = f_runs(f)[0];
  assert.equal(run.coverage?.branch, 76.25, `分支覆盖率应保留两位小数：${JSON.stringify(run.coverage)}`);
  assert.match(run.summary, /分支覆盖率 76\.25%（暂无比较基准）/m, `摘要应使用舍入后的值：${run.summary}`);
});

/**
 * 场景：一条用例耗时恰好 2000ms（严格大于才告警的边界值），另一条 50ms。
 * 输入：【命令】npm 替身退出码 0、含 duration_ms 的 TAP。
 * 预期：2000ms 不算超时：slowCases 为空、摘要不含耗时告警、界面无耗时告警块。
 * 单号 REQ-20261203-003（SPEC-06 头脑风暴：恰好 2 秒边界）。
 * 当前红灯原因：无耗时统计口径（SC-DU-01 同源缺口）。
 * 单号：REQ-20261203-003。 */
test('SC-DU-03 恰好 2000ms 不算超时', async function testCronSlowCaseExactBoundary(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupStackCommands({ fs, exitCode: 0, stdout: f_passOutput({
      cases: [f_case('SC-OK-14 边界用例', 2000), f_case('SC-OK-15 很快用例', 50)],
      coverage: null,
    }) });
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 30_000, message: '运行应落入通过终态' }).toBe('ok');
  const run = f_runs(f)[0];
  assert.deepEqual(run.slowCases, [], `恰好 2000ms 不应进耗时告警：${JSON.stringify(run.slowCases)}`);
  assert.doesNotMatch(run.summary, /用例耗时告警/, `边界值不应触发耗时告警：${run.summary}`);
  const region = await f_openGlobalRegion(f);
  await expect(region.locator('.cron-slow-cases-alert'), '边界值不显示耗时告警').toHaveCount(0);
});

/**
 * 场景：首轮全量有一条通过用例耗时 2600ms，另有一条失败用例（不带耗时）；失败用例经重跑
 * 通过后整体终态 ok。
 * 输入：【命令】npm 替身退出码 1、首轮 TAP 含 ok 慢用例与 not ok 用例；【命令】sidecar 事件文件
 * 带首轮两条用例的文件与耗时（REQ-20261211-004 SPEC-01）；node 替身（重跑轮）返回该失败用例
 * 通过的 TAP。
 * 预期：重跑通过不抹掉首轮耗时统计：slowCases 仍含首轮慢用例（文件与 2600ms），摘要同时含
 * 「经重跑与预期红灯排除后无保留失败」与「用例耗时告警：1 条用例超过上限」——重跑轮次不重复计。
 * 单号 REQ-20261203-003（SPEC-06 头脑风暴：失败重跑路径照常统计）；修订 REQ-20261211-004
 *（SPEC-01 slowCases 带 file、SPEC-03 首行「超过上限」——本轮按新规格修订后为红灯）。
 * 当前红灯原因：代码不附加 sidecar 参数、slowCases 不带 file，首行文案仍为「超过 2 秒」。
 * 单号：REQ-20261211-004；REQ-20261203-003。 */
test('SC-DU-04 失败重跑通过后仍按首轮统计耗时', async function testCronSlowCaseWithRerunPass(t) {
  await f_mockClock(t);
  const nodeCalls = [];
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupStackCommands({ fs, exitCode: 1, stdout: f_mixedOutput({
      cases: [
        f_case('SC-OK-16 首轮慢用例', 2600),
        f_failCase('SC-OK-17 首轮失败用例', { location: './scripts/tests/ui/tasks/x.test.mjs:1:1', message: '断言失败' }),
      ],
    }), events: [
      { file: 'scripts/tests/rerun/slow.test.mjs', name: 'SC-OK-16 首轮慢用例', durationMs: 2600 },
      { file: 'scripts/tests/rerun/flaky.test.mjs', name: 'SC-OK-17 首轮失败用例', durationMs: 40 },
    ] });
    f_setupNodeRerun({ fs, exitCode: 1, stdout: f_mixedOutput({
      cases: [
        f_case('SC-OK-16 首轮慢用例', 2600),
        f_failCase('SC-OK-17 首轮失败用例', { location: './scripts/tests/ui/tasks/x.test.mjs:1:1', message: '断言失败' }),
      ],
    }), events: [
      { file: 'scripts/tests/rerun/slow.test.mjs', name: 'SC-OK-16 首轮慢用例', durationMs: 2600 },
      { file: 'scripts/tests/rerun/flaky.test.mjs', name: 'SC-OK-17 首轮失败用例', durationMs: 40 },
    ], rerun: { calls: nodeCalls, stdout: 'TAP version 13\nok 1 - SC-OK-17 首轮失败用例\n1..1\n# pass 1\n# fail 0\n' } });
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 30_000, message: '重跑通过后运行应落通过终态' }).toBe('ok');
  const run = f_runs(f)[0];
  assert.match(run.summary, /经重跑与预期红灯排除后无保留失败/, `失败用例应经重跑转通过：${run.summary}`);
  assert.ok(nodeCalls.length > 0, '失败用例应经 node --test 重跑');
  assert.deepEqual(run.slowCases, [{ file: 'scripts/tests/rerun/slow.test.mjs', name: 'SC-OK-16 首轮慢用例', durationMs: 2600 }],
    `重跑通过后仍应按首轮输出统计耗时且带文件：${JSON.stringify(run.slowCases)}`);
  assert.match(run.summary, /用例耗时告警：1 条用例超过上限/, `摘要应保留首轮耗时告警：${run.summary}`);
});

/**
 * 场景：首轮全量失败的用例自身耗时 3000ms（not ok 块带 duration_ms），重跑通过后终态 ok。
 * 输入：【命令】npm 替身退出码 1、首轮 TAP 的 not ok 块带 duration_ms: 3000；【命令】sidecar
 * 事件文件带两条用例的文件与耗时（REQ-20261211-004 SPEC-01）；node 替身返回通过。
 * 预期：SC-DU-05 失败用例自身超时也应计入耗时告警（下列各项逐条成立）。
 * 预期（按规格「解析每条用例的执行毫秒数」「有任一用例严格大于 2000ms」）：slowCases 应含该
 * 失败慢用例并告警——失败用例同样是「用例」，不因 not ok 形态被排除。
 * 单号 REQ-20261203-003（SPEC-06 头脑风暴：not ok 用例的耗时是否计入）；修订 REQ-20261211-004
 *（SPEC-01 slowCases 带 file、SPEC-03 首行「超过上限」——本轮按新规格修订后为红灯）。
 * 当前红灯原因：代码不附加 sidecar 参数、slowCases 不带 file，首行文案仍为「超过 2 秒」。
 * 单号：REQ-20261211-004；REQ-20261203-003。 */
test('SC-DU-05 失败用例自身超时也应计入耗时告警', async function testCronSlowCaseIncludesFailingCase(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupStackCommands({ fs, exitCode: 1, stdout: f_mixedOutput({
      cases: [
        f_case('SC-OK-18 通过用例', 30),
        f_failCase('SC-OK-19 失败且慢的用例', { location: './scripts/tests/ui/tasks/y.test.mjs:1:1', message: '断言失败', durationMs: 3000 }),
      ],
    }), events: [
      { file: 'scripts/tests/fail/slow-fail.test.mjs', name: 'SC-OK-19 失败且慢的用例', durationMs: 3000 },
      { file: 'scripts/tests/fail/quick.test.mjs', name: 'SC-OK-18 通过用例', durationMs: 30 },
    ] });
    f_setupNodeRerun({ fs, exitCode: 1, stdout: f_mixedOutput({
      cases: [
        f_case('SC-OK-18 通过用例', 30),
        f_failCase('SC-OK-19 失败且慢的用例', { location: './scripts/tests/ui/tasks/y.test.mjs:1:1', message: '断言失败', durationMs: 3000 }),
      ],
    }), events: [
      { file: 'scripts/tests/fail/slow-fail.test.mjs', name: 'SC-OK-19 失败且慢的用例', durationMs: 3000 },
      { file: 'scripts/tests/fail/quick.test.mjs', name: 'SC-OK-18 通过用例', durationMs: 30 },
    ], rerun: { stdout: 'TAP version 13\nok 1 - SC-OK-19 失败且慢的用例\n1..1\n# pass 1\n# fail 0\n' } });
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 30_000, message: '重跑通过后运行应落通过终态' }).toBe('ok');
  const run = f_runs(f)[0];
  assert.deepEqual(run.slowCases, [{ file: 'scripts/tests/fail/slow-fail.test.mjs', name: 'SC-OK-19 失败且慢的用例', durationMs: 3000 }],
    `not ok 用例超 2 秒也应进耗时告警且带文件（按规格每条用例都统计）：${JSON.stringify(run.slowCases)}`);
  assert.match(run.summary, /用例耗时告警：1 条用例超过上限/, `摘要应点名失败慢用例：${run.summary}`);
});

/**
 * 场景：覆盖率测试退出码 1 且输出只有 lint 报错（无 TAP 汇总、无用例行）——lint 失败，测试未运行。
 * 输入：【命令】npm 替身退出码 1、stdout 为 lint 报错文本。
 * 预期：运行按 lint 失败落账（failed）；不采集覆盖率与耗时：账本无 coverage / slowCases 字段，
 * 摘要含「lint 失败，测试未运行」且不含覆盖率与耗时告警内容。
 * 单号 REQ-20261203-003（SPEC-05a / SPEC-06 头脑风暴：测试未运行时不统计）。
 * 当前红灯原因：未采集分支与耗时统计缺失（SC-CV-05 / SC-DU-01 同源缺口）。
 * 单号：REQ-20261203-003。 */
test('SC-DU-06 lint 失败测试未运行时不采集覆盖率与耗时', async function testCronNoStatsWhenLintFailed(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { setup({ fs }) {
    // REQ-20261218-006 SPEC-03：静态检查段为栈目录命令——lint 失败经 options.lint 配置（覆盖率测试段照常配置，
    // 若被调用即证明违反编排）
    f_setupStackCommands({ fs, lint: { exitCode: 1, stdout: 'ESLint found 3 problems.\n/scripts/a.js: error: Unexpected token (no-extra-semi)\n' }, test: { exitCode: 0, stdout: 'TAP version 13\n1..0\n# pass 0\n# fail 0\n' } });
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 30_000, message: 'lint 失败运行应落失败终态' }).toBe('failed');
  const run = f_runs(f)[0];
  assert.match(run.summary, /lint 失败，测试未运行/, `摘要应说明 lint 失败：${run.summary}`);
  assert.equal(run.coverage ?? null, null, `lint 失败不应采集覆盖率：${JSON.stringify(run.coverage)}`);
  assert.equal(run.slowCases ?? null, null, `lint 失败不应统计耗时：${JSON.stringify(run.slowCases)}`);
  assert.doesNotMatch(run.summary, /分支覆盖率|用例耗时告警/, `摘要不应出现覆盖率与耗时内容：${run.summary}`);
});

/**
 * 场景：账本种子一条含 mutation 字段的历史运行，随后触发一次新运行并等待终态 ok。
 * 输入：【文件】一条历史运行（含完整 mutation 字段）；【命令】npm 替身退出码 0。
 * 预期：SC-MU-03 历史 mutation 账本字段不被改写（下列各项逐条成立）。
 * 预期（SPEC-01「历史运行已有的 mutation 记录不被改写、不追加新结论」）：新运行落终态后，
 * 账本里历史运行的 mutation 字段与种子内容逐字深等（results 条数不变、状态不变），不被改写。
 * 单号 REQ-20261203-003（SPEC-01 头脑风暴：账本级不可变校验，SC-MU-02 只验了界面）。
 * 当前红灯原因：当前代码仍执行变异测试阶段（SC-MU-01 同源缺口）。
 * 单号：REQ-20261203-003。 */
test('SC-MU-03 历史 mutation 账本字段不被改写', async function testCronMutationLedgerUntouched(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { seed: (fs) => {
    f_seedRuns(fs, [f_historyRun('cr-seed-mut2', '2026-12-02T10:00:00.000Z', { mutation: f_oldMutation })]);
    f_setupStackCommands({ fs, exitCode: 0, stdout: f_passOutput({ cases: [f_case('SC-OK-20 新运行用例', 12)], coverage: null }) });
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f).filter((r) => r.id !== 'cr-seed-mut2').at(-1)?.status,
    { timeout: 30_000, message: '本单新运行应落入通过终态' }).toBe('ok');
  const seedRun = f_runs(f).find((r) => r.id === 'cr-seed-mut2');
  assert.ok(seedRun, '历史运行记录应仍在账本中');
  assert.deepEqual(seedRun.mutation, f_oldMutation,
    `历史运行 mutation 字段应与种子逐字一致、不被改写：${JSON.stringify(seedRun.mutation)}`);
  assert.equal(seedRun.mutation.results.length, 1, '不追加新结论（逐用例记录条数不变）');
});

// REQ-20261211-004 SPEC-01 影响修订：test:coverage 段经 npm `--` 附加一路 node:test sidecar
// reporter（tap→stdout 保留，stdout 输出与既有口径一致），所以本文件对 npm 替身 calls 的
// 两段编排断言改为结构化形态：段序列（lint / test:coverage 交替）与段名钉死不变；附加的
// 4 个参数按形态断言——前两个固定（tap→stdout），reporter 模块与事件文件是运行产物
//（runtime/cron 下，文件名含运行 id），按「目录 + 文件名形态」断言，不做完整路径精确相等
//（路径含运行 id 与绝对数据目录，不是用例可预知的稳定契约）。
function f_assertTwoSegmentCalls(calls, message) {
  assert.equal(calls.length % 2, 0, `${message}（段数应为偶数：静态检查与覆盖率测试成对）`);
  const expectedCommands = [];
  for (let i = 0; i < calls.length / 2; i++) expectedCommands.push(['eslint'], ['node']);
  assert.deepEqual(calls.map((argv) => argv.slice(0, 1)), expectedCommands, message);
  for (const testArgv of calls.filter((argv) => argv[0] === 'node')) {
    assert.deepEqual(testArgv.slice(1, 3), ['--test', '--experimental-test-coverage'], '覆盖率段为栈目录命令（node --test --experimental-test-coverage，REQ-20261218-006 SPEC-03）');
    assert.match(String(testArgv[3]), /^--test-coverage-exclude=/, '栈命令自带覆盖率统计范围排除旗标（REQ-20261218-006 SPEC-03）');
    const sidecar = testArgv.slice(-4);
    assert.deepEqual(sidecar.slice(0, 2), ['--test-reporter=tap', '--test-reporter-destination=stdout'], 'sidecar 先保留 tap→stdout（REQ-20261211-004 SPEC-01）');
    assert.match(String(sidecar[2]), /^--test-reporter=.+\/runtime\/cron\/slow-case-reporter\.mjs$/, '附加 reporter 模块在 runtime/cron 运行产物目录（REQ-20261211-004 SPEC-01）');
    assert.match(String(sidecar[3]), /^--test-reporter-destination=.+\/runtime\/cron\/tmp-case-events-.+\.jsonl$/, '附加事件文件在 runtime/cron 运行产物目录（REQ-20261211-004 SPEC-01）');
  }
}
