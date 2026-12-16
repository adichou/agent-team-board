// REQ-20261201-011 手工 /dev 认领中的条目也算在途：定时测试运行中收口不合回、结束后自动补做
// ——浏览器黑盒用例（lite 链：真实页面 + 生产前后端）。环境边界经 litenvi-node：npm 用户命令
// 替身（命令边界）；cron-tasks.mjs 的时钟经 node:module register hook 注入 lite-timer 遮蔽绑定
// （与 cron-run-trigger 同型装配）；ATB_CRON_TICK_MS=100 加速到期检查；「定时测试正在运行」
// 经 cron 账本（runtime/cron/runs.json）播种 running 记录、结束后改写终态（账本为跨进程事实
// 来源，播种属环境边界状态控制，不替换业务逻辑）。手工认领与上报经真实 atb CLI。
// 覆盖面（README 规格 MD-4）：定时测试运行中 atb report——上报照常完成（条目进入待测试、
// 认领锁释放），但 dev 不前进、工作区保留、上报输出写明延后；运行结束后空闲检查自动补做合回
//（dev 前进、工作区清理），无需人工干预。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { fileURLToPath } from 'node:url';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入：仅 cron-tasks.mjs 的时间绑定落在 lite-timer 门面（与 cron-run-trigger 同型装配）。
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
const f_WORKSPACE_FILE = `${i_BOARD_ROOT}/runtime/workspaces/REQ-20261001-001.json`;
const f_ATB_CLI = fileURLToPath(new URL('../../../atb.mjs', import.meta.url));
const f_EPOCH = Date.parse('2026-12-01T10:00:30.000Z');
const f_TAP_OK = ['TAP version 13', 'ok 1 - a', 'ok 2 - b', 'ok 3 - c', '# tests 3', '# pass 3', '# fail 0', ''].join('\n');
const f_ITEM = 'REQ-20261001-001';

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);

function f_setupNpm(options) {
    options.fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // REQ-20261209-001 两段编排：启动前检查脚本配置
mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: options.exitCode ?? 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (argv[0] === 'run' && argv[1] === 'lint') { // REQ-20261209-001 两段编排：lint 段缺省即时通过
        const lint = options.lint ?? { exitCode: 0 };
        if (lint.stdout) proc.stdout.write(lint.stdout);
        proc.emit('exit', lint.exitCode ?? 0, null);
        proc.emit('close', lint.exitCode ?? 0, null);
        return;
      }
      options.calls.push([...argv]);
      if (options.stdout) proc.stdout.write(options.stdout);
      proc.emit('exit', options.exitCode ?? 0, null);
      proc.emit('close', options.exitCode ?? 0, null);
    },
  });
}

async function f_mockClock(t) {
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
}

// 经真实 CLI 入口执行 atb 命令。
async function f_spawnAtb(args) {
  const child = liteChildProcess.spawn('node', [f_ATB_CLI, ...args], { cwd: i_PROJECT_ROOT });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += String(chunk); });
  child.stderr.on('data', (chunk) => { stderr += String(chunk); });
  const closed = await liteChildProcess.waitForClose(child);
  return { ...closed, stdout, stderr };
}

// 私有：播种一条运行中的定时测试记录（跨进程账本事实——report 的合回判定与到期检查都读它）。
function f_seedRunningCron(f, taskId) {
  const startedAt = new Date(f_EPOCH).toISOString();
  f.environment.fs.writeTextFile(f_RUNS_FILE, JSON.stringify({
    version: 1,
    runs: [{
      id: 'cr-seeded-manual-dev', taskId, taskName: '夜间全量测试',
      triggerAt: startedAt, startedAt, status: 'running', exitCode: null, durationMs: null,
      lint: null, test: null, summary: '', failures: [], excludedCount: 0, bugIds: [],
      rerun: { rounds: 0, passedOnRerun: [], output: '' },
    }],
    deferrals: [], skipped: [],
    trimmed: { runs: 0, deferrals: 0, lastTrimmedAt: null },
  }));
}

// 私有：把播种的运行改写为终态（模拟定时测试跑完的账本事实）。
function f_finishSeededCron(f) {
  const ledger = f_readJson(f, f_RUNS_FILE);
  const run = ledger.runs.find((row) => row.id === 'cr-seeded-manual-dev');
  run.status = 'ok';
  run.finishedAt = new Date(f_EPOCH + 60_000).toISOString();
  run.exitCode = 0;
  run.durationMs = 60_000;
  f.environment.fs.writeTextFile(f_RUNS_FILE, JSON.stringify(ledger));
}

/**
 * 场景：手工开发（工作区在途）期间定时测试正在运行（cron 账本有 running 记录）时收口上报——
 * 上报本身照常完成（报告写入、条目进入待测试、认领锁释放），但工作区合回 dev 延后：dev 分支
 * 不前进、工作区记录保留、上报输出写明「定时测试」延后原因；播种的运行落终态后，空闲检查自动
 * 补做合回：dev 前进到含本单改动、工作区记录清理，全程无需人工干预、不新增定时运行。
 * 输入：【命令】真实 CLI 认领（建工作区）→ 播种 running 运行 → 真实 CLI report → 账本终态；
 * npm 替身成功；【界面/API】创建任务拉起到期检查循环（cron 2:30，测试窗口内不触发）。
 * 预期：report 退出码 0；运行中 dev 哈希不变、工作区记录保留；终态后工作区记录删除、dev 前进。
 * 单号：REQ-20261201-011（README 规格 MD-4）。
 * 当前红灯原因：收口合回不避让定时测试（i_closeoutManualReport 直接合回），运行中 dev 即前进、
 * 工作区即删除，「运行中不合回」断言失败。 */
test('SC-MD-05 定时测试运行中收口不合回结束后自动补做', async function test_SC_MD_05_定时测试运行中收口不合回结束后自动补做(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(1, { status: 'accepted' })],
    setup({ fs }) { f_setupNpm({ fs, exitCode: 0, stdout: f_TAP_OK, calls }); },
  }));
  // 输入：手工 /dev 认领（真实 CLI，git 项目建独立工作区），工作区里写本单改动
  const claim = await f_spawnAtb(['claim', f_ITEM, '--by', 'md-dev']);
  assert.equal(claim.code, 0, `手工认领应成功：${claim.stdout} ${claim.stderr}`);
  const workspace = f_readJson(f, f_WORKSPACE_FILE);
  assert.ok(workspace.path && f_exists(f, `${workspace.path}/.git`), `认领应建独立工作区：${JSON.stringify(workspace).slice(0, 200)}`);
  f.environment.fs.writeTextFile(`${workspace.path}/src/feat.js`, 'export const feat = 1;\n');
  const devBefore = f.environment.git.i_run(['rev-parse', 'dev']).stdout.trim();
  // 输入：创建任务（拉起到期检查循环；2:30 的 cron 在测试窗口内不触发），播种运行中的定时测试
  const created = await f.environment.http.request(
    'POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`,
    { name: '夜间全量测试', cron: '30 2 * * *', enabled: true });
  assert.ok([200, 201].includes(created.status), `创建定时任务接口应成功：HTTP ${created.status}`);
  f_seedRunningCron(f, created.json.task.id);
  // 输入：定时测试运行中收口上报（真实 CLI）
  const report = await f_spawnAtb(['report', f_ITEM, '--framework', 'node:test', '--summary', '完成', '--by', 'md-dev']);
  assert.equal(report.code, 0, `运行中上报应照常完成：${report.stdout} ${report.stderr}`);
  const state = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${f_ITEM}.json`));
  assert.equal(state.status, 'in-progress', '上报后条目保持开发中（待人工确认完成）');
  assert.ok(state.agentCompletedAt, '上报应标记待人工确认完成');
  assert.equal(f_exists(f, `${i_BOARD_ROOT}/runtime/.locks/${f_ITEM}.lock`), false, '上报应释放认领锁');
  // 预期 1（红灯点）：运行中不合回——dev 不前进、工作区保留、延后原因可见
  const devDuring = f.environment.git.i_run(['rev-parse', 'dev']).stdout.trim();
  assert.equal(devDuring, devBefore, `定时测试运行中不得合回 dev（分支头应保持不变）：${devDuring} vs ${devBefore}`);
  assert.equal(f_exists(f, f_WORKSPACE_FILE), true, '合回延后时工作区记录应保留');
  const workspaceDuring = f_readJson(f, f_WORKSPACE_FILE);
  assert.equal(workspaceDuring.cleanup ?? null, null, '合回延后不是清理待处理：工作区仍可用');
  assert.match(report.stdout, /定时测试/, `上报输出应写明延后与定时测试有关：${report.stdout.slice(0, 400)}`);
  assert.match(report.stdout, /延后|暂缓|等待/, `上报输出应写明合回延后：${report.stdout.slice(0, 400)}`);
  // 输入：定时测试结束（账本落终态）
  f_finishSeededCron(f);
  // 预期 2：空闲检查自动补做合回——dev 前进、工作区清理，无需人工干预
  await expect.poll(() => f_exists(f, f_WORKSPACE_FILE), { timeout: 15_000, message: '运行结束后应自动补做合回并清理工作区记录' }).toBe(false);
  const devAfter = f.environment.git.i_run(['rev-parse', 'dev']).stdout.trim();
  assert.notEqual(devAfter, devBefore, '补做合回后 dev 应前进');
  assert.match(f.environment.git.i_run(['show', 'dev:src/feat.js']).stdout, /export const feat = 1;/, '补做合回后 dev 应包含本单改动');
  const stateAfter = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${f_ITEM}.json`));
  // REQ-20261215-003：补做合回落账成功那一刻，条目自动从开发中置为已合入（历史留痕）
  assert.equal(stateAfter.status, 'merged', '补做合回落账后条目应自动置为已合入（REQ-20261215-003）');
  const lastNote = String(((stateAfter.history || []).slice(-1)[0] || {}).note || '');
  assert.match(lastNote, /代码合回 dev，自动置为已合入/, '历史应留痕自动置为已合入');
  assert.equal(calls.length, 0, '延后与补做全程不应执行定时 npm test');
});
