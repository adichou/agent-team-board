// REQ-20261201-011 手工 /dev 认领中的条目也算在途：收尾与中断后的解除——浏览器黑盒用例
// （lite 链：真实页面 + 生产前后端）。环境边界经 litenvi-node：npm 用户命令替身（命令边界）；
// cron-tasks.mjs 的时钟经 node:module register hook 注入 lite-timer 遮蔽绑定（与 cron-run-trigger
// 同型装配）；ATB_CRON_TICK_MS=100 加速到期检查；认领锁文件的过期经 lite-fs utimesSync 把
// mtime 拨到虚拟时钟 24 小时之前（环境边界状态播种，不改业务逻辑）。
// 上报（atb report）、交回分析（atb return-analysis）、手工认领（atb claim）经真实 CLI。
// 覆盖面（README 规格 MD-2 / MD-3）：report 收尾后解除；return-analysis 交回后解除（manual
// 记录仍 reserved 但认领锁已释放，不算在途）；认领会话中断残留（认领锁过期）自动解除，无死锁。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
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
const f_LOCK_FILE = `${i_BOARD_ROOT}/runtime/.locks/REQ-20261001-001.lock`;
const f_ATB_CLI = fileURLToPath(new URL('../../../atb.mjs', import.meta.url));
const f_EPOCH = Date.parse('2026-12-01T10:00:30.000Z'); // 创建任务时刻 10:00:30（所在分钟不回溯触发）
const f_FIRST_DUE = f_EPOCH + 30_000; // 下一触发分钟 10:01:00
const f_TAP_OK = ['TAP version 13', 'ok 1 - a', 'ok 2 - b', 'ok 3 - c', '# tests 3', '# pass 3', '# fail 0', ''].join('\n');

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);
const f_deferrals = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).deferrals : []);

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

const f_createTask = (f, body = { name: '夜间全量测试', cron: '* * * * *', enabled: true }) =>
  f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, body);

async function f_spawnAtb(args) {
  const child = liteChildProcess.spawn('node', [f_ATB_CLI, ...args], { cwd: i_PROJECT_ROOT });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += String(chunk); });
  child.stderr.on('data', (chunk) => { stderr += String(chunk); });
  const closed = await liteChildProcess.waitForClose(child);
  return { ...closed, stdout, stderr };
}

/**
 * 场景：手工开发走完 atb report（进入待测试）——认领锁释放、运行记录落 reported，空闲判定不再
 * 算在途：到点被延后一次后上报，下一个待重试时间（触发分钟 + 1 小时）空闲即正常启动一次运行，
 * 且不再追加延后留痕。
 * 输入：【命令】真实 CLI 认领 → 到点延后（断言见 SC-MD-01 文件）→ 真实 CLI report 上报；npm
 * 替身成功；【时钟】推进 61 秒触发延后，上报后再推进一小时。
 * 预期：上报退出码 0、条目进入待测试（in-progress + agentCompletedAt）、认领锁释放；一小时后
 * 恰一次运行（ok）、npm 恰一次、deferrals 仍是 1 条。
 * 单号：REQ-20261201-011（README 规格 MD-2 report 收尾分支）。
 * 当前红灯原因：空闲判定不认手工认领，第一次到点直接启动运行（预期应延后），断言失败。 */
test('SC-MD-02 上报收尾后定时任务可启动', async function test_SC_MD_02_上报收尾后定时任务可启动(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(1, { status: 'accepted' })],
    setup({ fs }) { f_setupNpm({ fs, exitCode: 0, stdout: f_TAP_OK, calls }); },
  }));
  const claim = await f_spawnAtb(['claim', 'REQ-20261001-001', '--by', 'md-dev']);
  assert.equal(claim.code, 0, `手工认领应成功：${claim.stdout} ${claim.stderr}`);
  const created = await f_createTask(f);
  assert.ok([200, 201].includes(created.status), `创建定时任务接口应成功：HTTP ${created.status}`);
  // 第一次到点（10:01）：手工开发在途 → 延后（红灯点）
  await liteTimer.t_advanceMs(61_000);
  assert.equal(f_runs(f).length, 0, `手工开发在途时不得启动运行：${JSON.stringify(f_runs(f)).slice(0, 200)}`);
  assert.equal(f_deferrals(f).length, 1, '延后应留痕');
  // 输入：手工开发收尾上报（真实 CLI，不带 --run 的手工通道）
  const report = await f_spawnAtb(['report', 'REQ-20261001-001', '--framework', 'node:test', '--summary', '完成', '--by', 'md-dev']);
  assert.equal(report.code, 0, `上报应成功：${report.stdout} ${report.stderr}`);
  const state = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/REQ-20261001-001.json`));
  assert.equal(state.status, 'merged', '上报收口合回落账后条目自动置为已合入（REQ-20261215-003）');
  assert.ok(state.agentCompletedAt, '上报应标记待人工确认完成');
  assert.equal(f_exists(f, f_LOCK_FILE), false, '上报应释放认领锁');
  // 下一个待重试时间（11:01）：已收尾 → 空闲即启动
  await liteTimer.t_advanceMs(3_600_000);
  await expect.poll(() => f_runs(f).length, { timeout: 15_000, message: '收尾后到点应启动运行' }).toBe(1);
  // REQ-20261208-006 调度压缩后终态晚于账本行一个事件轮：改为对状态本身轮询等待（预期值不变，下同）
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '解除后运行应成功（轮询等待终态）' }).toBe('ok');
  assert.equal(f_runs(f)[0].status, 'ok', `解除后运行应成功：${JSON.stringify(f_runs(f)[0]).slice(0, 200)}`);
  assert.equal(f_runs(f)[0].triggerAt, new Date(f_FIRST_DUE + 3_600_000).toISOString(),
    `启动应发生在待重试时刻：${f_runs(f)[0].triggerAt}`);
  assert.equal(calls.length, 1, '解除后应恰执行一次 npm test');
  assert.equal(f_deferrals(f).length, 1, '收尾后不应再追加延后留痕');
});

/**
 * 场景：手工开发经 atb return-analysis 交回分析——认领锁释放、manual 运行记录仍为 reserved
 * （归因记录不随交回收尾），空闲判定不得凭记录误判在途：到点被延后一次后交回分析，下一个待
 * 重试时间空闲即正常启动。
 * 输入：【命令】真实 CLI 认领 → 到点延后 → 真实 CLI return-analysis（--by 原会话）；npm 替身
 * 成功；【时钟】推进 61 秒触发延后，交回后再推进一小时。
 * 预期：交回退出码 0、条目回已接受、认领锁释放；一小时后恰一次运行（ok）、npm 恰一次、
 * deferrals 仍是 1 条。
 * 单号：REQ-20261201-011（README 规格 MD-2 return-analysis 分支；同时覆盖 MD-3「只有记录没有
 * 锁不算在途」的边界）。
 * 当前红灯原因：空闲判定不认手工认领，第一次到点直接启动运行（预期应延后），断言失败。 */
test('SC-MD-03 交回分析后定时任务可启动', async function test_SC_MD_03_交回分析后定时任务可启动(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(1, { status: 'accepted' })],
    setup({ fs }) { f_setupNpm({ fs, exitCode: 0, stdout: f_TAP_OK, calls }); },
  }));
  const claim = await f_spawnAtb(['claim', 'REQ-20261001-001', '--by', 'md-dev']);
  assert.equal(claim.code, 0, `手工认领应成功：${claim.stdout} ${claim.stderr}`);
  const created = await f_createTask(f);
  assert.ok([200, 201].includes(created.status), `创建定时任务接口应成功：HTTP ${created.status}`);
  // 第一次到点（10:01）：延后（红灯点）
  await liteTimer.t_advanceMs(61_000);
  assert.equal(f_runs(f).length, 0, `手工开发在途时不得启动运行：${JSON.stringify(f_runs(f)).slice(0, 200)}`);
  assert.equal(f_deferrals(f).length, 1, '延后应留痕');
  // 输入：交回分析（真实 CLI，原会话身份）
  const back = await f_spawnAtb(['return-analysis', 'REQ-20261001-001', '--reason', 'SC-MD-03 断言与规格不符', '--by', 'md-dev']);
  assert.equal(back.code, 0, `交回分析应成功：${back.stdout} ${back.stderr}`);
  const state = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/REQ-20261001-001.json`));
  assert.equal(state.status, 'accepted', '交回分析后条目应回已接受');
  assert.equal(f_exists(f, f_LOCK_FILE), false, '交回分析应释放认领锁');
  const manual = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/runs/manual-REQ-20261001-001/run.json`));
  assert.equal(manual.phase, 'reserved', 'manual 归因记录不随交回收尾（仍是 reserved）——空闲判定不得凭它误判');
  // 下一个待重试时间（11:01）：只有记录没有锁 → 不算在途 → 启动
  await liteTimer.t_advanceMs(3_600_000);
  await expect.poll(() => f_runs(f).length, { timeout: 15_000, message: '交回分析后到点应启动运行' }).toBe(1);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '解除后运行应成功（轮询等待终态）' }).toBe('ok');
  assert.equal(f_runs(f)[0].status, 'ok', `解除后运行应成功：${JSON.stringify(f_runs(f)[0]).slice(0, 200)}`);
  assert.equal(calls.length, 1, '解除后应恰执行一次 npm test');
  assert.equal(f_deferrals(f).length, 1, '解除后不应再追加延后留痕');
});

/**
 * 场景：认领会话异常退出未收尾（认领锁残留）——认领锁过期阈值（与认领锁一致的 24 小时未续认
 * 即过期）到后，空闲判定不再算在途，定时任务可启动，不永久阻塞。认领锁 mtime 经 lite-fs
 * utimesSync 拨到虚拟时钟 25 小时前（锁内容 at 字段同步改旧，兼容任一过期实现口径）。
 * 输入：【命令】真实 CLI 认领 → 到点延后；【文件】锁文件 mtime 与内容拨旧 25 小时；npm 替身
 * 成功；【时钟】推进 61 秒触发延后，再推进一小时到待重试时间。
 * 预期：待重试时间到点时锁已过期 → 恰一次运行（ok）、npm 恰一次、deferrals 仍是 1 条。
 * 单号：REQ-20261201-011（README 规格 MD-3 中断残留过期解除）。
 * 当前红灯原因：空闲判定不认手工认领，第一次到点直接启动运行（预期应延后），断言失败。 */
test('SC-MD-04 会话中断认领锁过期后定时任务可启动', async function test_SC_MD_04_会话中断认领锁过期后定时任务可启动(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(1, { status: 'accepted' })],
    setup({ fs }) { f_setupNpm({ fs, exitCode: 0, stdout: f_TAP_OK, calls }); },
  }));
  const claim = await f_spawnAtb(['claim', 'REQ-20261001-001', '--by', 'md-dev']);
  assert.equal(claim.code, 0, `手工认领应成功：${claim.stdout} ${claim.stderr}`);
  const created = await f_createTask(f);
  assert.ok([200, 201].includes(created.status), `创建定时任务接口应成功：HTTP ${created.status}`);
  // 第一次到点（10:01）：延后（红灯点）
  await liteTimer.t_advanceMs(61_000);
  assert.equal(f_runs(f).length, 0, `手工开发在途时不得启动运行：${JSON.stringify(f_runs(f)).slice(0, 200)}`);
  assert.equal(f_deferrals(f).length, 1, '延后应留痕');
  // 输入：模拟会话中断残留——认领锁停留 25 小时无人续认（mtime 与内容同时拨旧）
  const staleMs = f_EPOCH - 25 * 3_600_000;
  const staleDate = new Date(staleMs);
  f.environment.fs.writeTextFile(f_LOCK_FILE, JSON.stringify({ owner: 'md-dev', at: staleDate.toISOString() }));
  liteFs.utimesSync(f_LOCK_FILE, staleDate, staleDate);
  // 下一个待重试时间（11:01）：锁已过期 → 不算在途 → 启动
  await liteTimer.t_advanceMs(3_600_000);
  await expect.poll(() => f_runs(f).length, { timeout: 15_000, message: '锁过期后到点应启动运行' }).toBe(1);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '锁过期后运行应成功（轮询等待终态）' }).toBe('ok');
  assert.equal(f_runs(f)[0].status, 'ok', `锁过期后运行应成功：${JSON.stringify(f_runs(f)[0]).slice(0, 200)}`);
  assert.equal(calls.length, 1, '锁过期后应恰执行一次 npm test');
  assert.equal(f_deferrals(f).length, 1, '过期解除后不应再追加延后留痕');
});
