// REQ-20261213-006 行覆盖率统计（采集 / 摘要 / 界面说明行 / 页面说明文字）：
// 浏览器黑盒用例（lite 链：真实页面 + 生产前后端）。装配与 cron-coverage-duration-req-20261203-003.test.mjs
// 同型：npm 用户命令替身返回受控 TAP 输出与退出码（覆盖率报告三列可各不相同；命令边界替身，
// 不替换解析、落账与展示逻辑）；时钟边界经 node:module register hook 向 scripts/lib/cron-tasks.mjs
// 注入 lite-timer 遮蔽绑定；ATB_CRON_TICK_MS=100 加速到期检查；账本经内存卷 runs.json 独立观测。
// 覆盖面：行覆盖率解析与落账（SPEC-01）、摘要追加行覆盖率句（SPEC-02）、摘要卡行覆盖率说明行
//（SPEC-04 说明态）、任务页说明文字补行覆盖率（SPEC-05）。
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

// npm 用户命令替身：lint 段即时通过；测试段返回受控 TAP 输出与退出码（REQ-20261209-001 两段编排，
// 启动前检查脚本配置，故替身同时写入带 lint 与 test:coverage 脚本的 package.json）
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

// 一条全量通过的 TAP 输出；columns 为 all files 行的三个百分比字符串 [行%, 分支%, 函数%]（无覆盖率时传 null）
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

const f_createTask = (f) =>
  f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { name: '夜间全量测试', cron: '* * * * *', enabled: true });

async function f_openGlobalRegion(f) {
  await f.page.locator('#btnGlobal').click();
  return f.page.locator('[aria-label="定时测试结果"]');
}

// 任务模块入口：顶栏「任务」页签 →「定时任务」页签（与 cron-footer 用例同型）
async function f_openCronPanel(f) {
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await expect(f.page.locator('#runsView'), '点「任务」页签后应进入任务模块').toBeVisible();
  await f.page.locator('#runsView [data-bmode="cron"]').click();
}

/**
 * 场景：首次定时全量测试通过，覆盖率报告 all files 行三列各不相同（行 90.126 / 分支 85.344 / 函数 80.00），
 * 项目此前没有任何运行。
 * 输入：【命令】npm 替身退出码 0、三列不同的覆盖率报告；【时钟】推进到触发分钟。
 * 预期（SPEC-01 / SPEC-02 / SPEC-04 说明态）：账本 coverage.line 取行覆盖列 90.126 保留两位的 90.13，
 * coverage.branch 仍取分支列 85.34（口径不变）；摘要追加「行覆盖率 90.13%（暂无比较基准）」且分支句
 * 保持不变；界面摘要卡在分支覆盖率说明行之后显示行覆盖率说明行（.cron-coverage-line-note）。
 * 单号 REQ-20261213-006（SPEC-01 / SPEC-02 / SPEC-04）。
 * 当前红灯原因：代码不解析行覆盖列，账本没有 coverage.line，摘要与界面都没有行覆盖率内容。 */
test('LC-01 首次运行采集行覆盖率并追加摘要句', async function testCronLineCoverageCollected(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupNpm({ fs, stdout: f_passOutput({ cases: [f_case('LC-OK-01 行覆盖采集用例', 10)], columns: ['90.126', '85.344', '80.00'] }) });
  } });
  assert.deepEqual(f_runs(f), [], '触发前没有运行记录');
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 30_000, message: '运行应落入通过终态' }).toBe('ok');
  const run = f_runs(f)[0];
  assert.equal(run.coverage?.branch, 85.34, `分支覆盖率仍取第二列（护栏，口径不变）：${JSON.stringify(run.coverage)}`);
  assert.equal(run.coverage?.line, 90.13, `账本应记录行覆盖率（第一列 90.126 保留两位）：${JSON.stringify(run.coverage)}`);
  assert.equal(run.coverage?.lineBaseline, null, '没有历史可比运行时行覆盖基准为空');
  assert.equal(run.coverage?.lineAlert, false, '暂无比较基准不触发行覆盖告警');
  assert.match(run.summary, /行覆盖率 90\.13%（暂无比较基准）/m, `摘要应追加行覆盖率句：${run.summary}`);
  assert.match(run.summary, /分支覆盖率 85\.34%（暂无比较基准）/m, `摘要分支句应保持不变：${run.summary}`);
  const region = await f_openGlobalRegion(f);
  const lineNote = region.locator('.cron-coverage-line-note');
  await expect(lineNote, '摘要卡应显示行覆盖率说明行').toBeVisible();
  await expect(lineNote, '行覆盖说明行应带本次值与暂无基准说明').toContainText('行覆盖率 90.13%（暂无比较基准）');
  await expect(region.locator('.cron-coverage-note'), '分支覆盖率说明行照常显示且定位器唯一').toContainText('分支覆盖率 85.34%');
});

/**
 * 场景：定时任务页签已加载、尚无任务时，空状态提示与面板底部说明讲清行覆盖率统计（不触发任何运行）。
 * 输入：【界面】顶栏「任务」→「定时任务」页签（中文，无任务数据）。
 * 预期（SPEC-05）：空状态提示与面板底部说明都写明「行覆盖率」统计口径（含「行覆盖率」字样）；
 * 定稿逐字比对与英文由 cron-footer 两个既有用例文件随迁断言。
 * 单号 REQ-20261213-006（SPEC-05）。
 * 当前红灯原因：两段说明文字仍只写分支覆盖率，没有行覆盖率。 */
test('LC-04 任务页说明文字补行覆盖率', async function testCronPanelHelpMentionsLineCoverage(t) {
  const f = await i_openBoard(t, {});
  await f_openCronPanel(f);
  await expect(f.page.getByText('还没有定时任务'), '列表加载完成后应显示空状态').toBeVisible();
  const hint = await f.page.locator('#runsView .cron-panel .empty-card > p').innerText();
  assert.ok(hint.includes('行覆盖率'), `空状态提示应写明行覆盖率统计：${hint}`);
  const footer = await f.page.locator('#runsView .cron-panel > p.muted.small').filter({ hasText: /^任务类型固定/ }).innerText();
  assert.ok(footer.includes('行覆盖率'), `面板底部说明应写明行覆盖率统计：${footer}`);
});
