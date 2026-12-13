// REQ-20261213-006 行覆盖率统计（基准比较与下降告警）：
// 浏览器黑盒用例（lite 链：真实页面 + 生产前后端）。装配与 cron-coverage-duration-req-20261203-003.test.mjs
// 同型：npm 用户命令替身返回受控 TAP 输出与退出码（命令边界替身，不替换解析、比较、落账与展示
// 逻辑）；时钟边界经 node:module register hook 向 scripts/lib/cron-tasks.mjs 注入 lite-timer 遮蔽
// 绑定；ATB_CRON_TICK_MS=100 加速到期检查；历史运行经内存卷 runs.json 预置（coverage 字段按
// REQ-20261213-006 规格的账本口径，含行覆盖率字段）。
// 覆盖面：行覆盖率基准比较下降告警与持平未下降（SPEC-03）、基准按指标独立选取与两指标互不影响
//（SPEC-03 / SCEN-01 / SCEN-02）、摘要卡行覆盖告警行与历史展开行覆盖告警行（SPEC-04 告警态）。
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
const f_EPOCH = Date.parse('2026-12-13T10:00:30.000Z');

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_runs = (f) => (f.environment.fs.exists(f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);

async function f_mockClock(t) {
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
}

// npm 用户命令替身：lint 段即时通过；测试段返回受控 TAP 输出与退出码（REQ-20261209-001 两段编排）
function f_setupNpm({ fs, stdout, exitCode = 0 }) {
  (fs.writeTextFile ?? fs.writeFileSync.bind(fs))('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // REQ-20261209-001 两段编排：lint 与 test:coverage 脚本配置
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (argv[0] === 'run' && argv[1] === 'lint') { proc.emit('exit', 0, null); proc.emit('close', 0, null); return; } // REQ-20261209-001 两段编排：lint 段即时通过
      if (stdout) proc.stdout.write(stdout);
      proc.emit('exit', exitCode, null);
      proc.emit('close', exitCode, null);
    },
  });
}

// 一条全量通过的 TAP 输出；columns 为 all files 行的三个百分比字符串 [行%, 分支%, 函数%]
function f_passOutput({ cases, columns }) {
  const lines = ['TAP version 13', ...cases];
  lines.push('1..1', '# tests 1', '# pass 1', '# fail 0');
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
const f_case = (name, durationMs) => `ok 1 - ${name}\n  ---\n  duration_ms: ${durationMs}\n  ...`;

// 种子历史运行：runs.json 里预置账本（coverage 字段按 REQ-20261213-006 规格的账本口径，含行覆盖率字段）
function f_seedRuns(fs, runs) {
  fs.writeFileSync(f_RUNS_FILE, JSON.stringify({
    version: 1,
    runs,
    deferrals: [],
    skipped: [],
    trimmed: { runs: 0, deferrals: 0, lastTrimmedAt: null },
  }, null, 2));
}
const f_historyRun = (id, triggerAt, { coverage = null } = {}) => ({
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
});

const f_createTask = (f) =>
  f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { name: '夜间全量测试', cron: '* * * * *', enabled: true });

async function f_openGlobalRegion(f) {
  await f.page.locator('#btnGlobal').click();
  return f.page.locator('[aria-label="定时测试结果"]');
}

/**
 * 场景：账本已有两条成功运行（较近一条 cr-lc-mid：分支 76 / 行 70，相对更早一条均为下降告警态；
 * 更早一条 cr-lc-old：分支 80 / 行 75），本次全量通过且行覆盖列 65.00、分支列 80.00——
 * 行覆盖率较较近一条（70）下降，分支高于其基准（76）。
 * 输入：【文件】两条历史 ok 运行；【命令】npm 替身退出码 0、行/分支两列分别为 65.00 / 80.00 的
 * 覆盖率报告；【时钟】推进到触发分钟。
 * 预期（SPEC-03 / SPEC-04 告警态 / SCEN-01 / SCEN-02）：行覆盖基准取最近一次成功且采集到行覆盖率
 * 的运行（cr-lc-mid，行 70），65 < 70 判下降——coverage.lineBaseline = { runId: 'cr-lc-mid', line: 70 }、
 * coverage.lineAlert = true，摘要含「行覆盖率 65.00%（较基准 70.00% 下降 5.00%，告警）」；分支 80
 * 不低于其基准 76，coverage.alert = false、分支句写「基准 76.00%，未下降」——两个指标互不影响；
 * 界面摘要卡显示行覆盖告警行（.cron-coverage-line-alert）且无分支告警行；历史展开 cr-lc-mid 按其
 * 账本快照渲染「行覆盖率 70.00%，较基准 75.00% 下降 5.00%，告警」。
 * 单号 REQ-20261213-006（SPEC-03 / SPEC-04）。
 * 当前红灯原因：无行覆盖基准比较与告警，账本无 lineBaseline / lineAlert，摘要与界面无行覆盖告警。 */
test('LC-02 行覆盖率低于基准时告警且与分支结论互不影响', async function testCronLineCoverageDropAlert(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { seed: (fs) => {
    f_seedRuns(fs, [
      f_historyRun('cr-lc-mid', '2026-12-02T12:00:00.000Z', { coverage: { branch: 76, line: 70, baseline: { runId: 'cr-lc-old', branch: 80 }, alert: true, lineBaseline: { runId: 'cr-lc-old', line: 75 }, lineAlert: true } }),
      f_historyRun('cr-lc-old', '2026-12-02T10:00:00.000Z', { coverage: { branch: 80, line: 75, baseline: null, alert: false, lineBaseline: null, lineAlert: false } }),
    ]);
    f_setupNpm({ fs, stdout: f_passOutput({ cases: [f_case('LC-OK-02 行覆盖下降用例', 10)], columns: ['65.00', '80.00', '80.00'] }) });
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f).filter((r) => !String(r.id).startsWith('cr-lc-')).at(-1)?.status,
    { timeout: 30_000, message: '本单新运行应落入通过终态' }).toBe('ok');
  const run = f_runs(f).filter((r) => !String(r.id).startsWith('cr-lc-')).at(-1);
  assert.equal(run.coverage?.line, 65, `账本应记录行覆盖率：${JSON.stringify(run.coverage)}`);
  assert.deepEqual(run.coverage?.lineBaseline, { runId: 'cr-lc-mid', line: 70 }, `行覆盖基准应取最近一次成功且采集到行覆盖率的运行：${JSON.stringify(run.coverage)}`);
  assert.equal(run.coverage?.lineAlert, true, '行覆盖率下降应记告警');
  assert.equal(run.coverage?.alert, false, '分支不低于基准不告警——两个指标互不影响');
  assert.match(run.summary, /行覆盖率 65\.00%（较基准 70\.00% 下降 5\.00%，告警）/m, `摘要应带行覆盖下降告警：${run.summary}`);
  assert.match(run.summary, /分支覆盖率 80\.00%（基准 76\.00%，未下降）/m, `摘要分支句应保持未下降结论：${run.summary}`);
  const region = await f_openGlobalRegion(f);
  const lineAlert = region.locator('.cron-coverage-line-alert');
  await expect(lineAlert, '摘要卡应显示行覆盖告警行').toBeVisible();
  await expect(lineAlert, '行覆盖告警应含本次值').toContainText('行覆盖率 65.00%');
  await expect(lineAlert, '行覆盖告警应含基准值与降幅').toContainText('较基准 70.00% 下降 5.00%');
  await expect(region.locator('.cron-coverage-alert'), '分支未下降时不应有分支告警行').toHaveCount(0);
  await region.locator('[data-cron-expand="cr-lc-mid"]').click();
  const detail = region.locator('.cron-run-detail').first();
  await expect(detail, '历史运行的展开应出现').toBeVisible();
  const historyLineAlert = detail.locator('.cron-coverage-line-alert');
  await expect(historyLineAlert, '历史展开应显示该轮的行覆盖告警行').toBeVisible();
  await expect(historyLineAlert, '历史行覆盖告警应取该轮账本快照的值').toContainText('行覆盖率 70.00%，较基准 75.00% 下降 5.00%');
});

/**
 * 场景：账本已有一条成功运行（cr-lc-base：分支 80 / 行 75），本次全量通过且行覆盖列 75.00、
 * 分支列 80.00——两个指标都与各自基准持平。
 * 输入：【文件】一条历史 ok 运行；【命令】npm 替身退出码 0、行/分支两列分别为 75.00 / 80.00 的
 * 覆盖率报告；【时钟】推进到触发分钟。
 * 预期（SPEC-03）：相等不算下降——coverage.lineBaseline 照记基准 { runId: 'cr-lc-base', line: 75 }、
 * coverage.lineAlert = false，摘要含「行覆盖率 75.00%（基准 75.00%，未下降）」与分支句未下降结论；
 * 界面只有行覆盖说明行（.cron-coverage-line-note），没有行覆盖告警行。
 * 单号 REQ-20261213-006（SPEC-03）。
 * 当前红灯原因：无行覆盖基准记录（LC-02 同源缺口）。 */
test('LC-03 行覆盖率与基准持平不算下降', async function testCronLineCoverageNoDrop(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { seed: (fs) => {
    f_seedRuns(fs, [f_historyRun('cr-lc-base', '2026-12-02T10:00:00.000Z', { coverage: { branch: 80, line: 75, baseline: null, alert: false, lineBaseline: null, lineAlert: false } })]);
    f_setupNpm({ fs, stdout: f_passOutput({ cases: [f_case('LC-OK-03 行覆盖持平用例', 10)], columns: ['75.00', '80.00', '80.00'] }) });
  } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f).filter((r) => r.id !== 'cr-lc-base').at(-1)?.status,
    { timeout: 30_000, message: '运行应落入通过终态' }).toBe('ok');
  const run = f_runs(f).filter((r) => r.id !== 'cr-lc-base').at(-1);
  assert.equal(run.coverage?.line, 75, `账本应记录行覆盖率：${JSON.stringify(run.coverage)}`);
  assert.deepEqual(run.coverage?.lineBaseline, { runId: 'cr-lc-base', line: 75 }, `持平也应记录基准：${JSON.stringify(run.coverage)}`);
  assert.equal(run.coverage?.lineAlert, false, '相等不算下降');
  assert.match(run.summary, /行覆盖率 75\.00%（基准 75\.00%，未下降）/m, `摘要应写未下降：${run.summary}`);
  assert.match(run.summary, /分支覆盖率 80\.00%（基准 80\.00%，未下降）/m, `摘要分支句照常：${run.summary}`);
  const region = await f_openGlobalRegion(f);
  await expect(region.locator('.cron-coverage-line-alert'), '持平时不显示行覆盖告警行').toHaveCount(0);
  await expect(region.locator('.cron-coverage-line-note'), '持平时显示行覆盖说明行').toContainText('行覆盖率 75.00%（基准 75.00%，未下降）');
});
