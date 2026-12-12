import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入：仅 cron-tasks.mjs 的时间绑定落在 lite-timer 门面（进程级幂等注册，须先于服务端
// 动态导入链执行——模块体即执行）。实现侧若将到期循环放在该模块，其定时器与 Date 读取即可被
// 下方 t_mock/t_advanceMs 确定性推进；模块尚未创建时钩子静默不生效（红灯不受影响）。
const f_CRON_MODULE = new URL('../../../lib/cron-tasks.mjs', import.meta.url).href;
const f_timerPrepend = `import { setTimeout, clearTimeout, setInterval, clearInterval, Date } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-timer.mjs'))};\n`;
register('data:text/javascript,' + encodeURIComponent(`
export async function load(url, context, next) {
  const result = await next(url, context);
  if (url === ${JSON.stringify(f_CRON_MODULE)}) return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });

// 到期节奏加速：server/cron 侧原生环境旋钮（创建期读取）——真实时钟的 30s tick 会拖垮用例预算；
// 100ms 档只压缩等待、行为语义不变（与 dispatch-scheduling 的 ATB_TICK_MS 同型用法）。
const f_originalTick = process.env.ATB_CRON_TICK_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_originalTick;
});
process.env.ATB_CRON_TICK_MS = '100';
after(() => {
  liteChildProcess.t_unmock();
  liteHttp.t_unmock();
  liteFs.t_unmock();
});

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_EPOCH = Date.parse('2026-11-25T10:00:30.000Z'); // 创建任务时刻 10:00:30（所在分钟不回溯触发）
const f_FIRST_DUE = f_EPOCH + 30_000; // 下一触发分钟 10:01:00
const f_TAP_OK = ['TAP version 13', 'ok 1 - a', 'ok 2 - b', 'ok 3 - c', '# tests 3', '# pass 3', '# fail 0', ''].join('\n');

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);

// npm 用户命令替身：记录每次 argv；stdout 经 proc.stdout.write 交付（与真实子进程输出流同口径）；
// gate 非空时挂起（不退出）等测试释放——模拟长跑的定时测试。命令边界替身，不替换业务逻辑。
function f_setupNpm(options) {
  let seq = 0;
  const exitCode = options.exitCode ?? 0;
  options.fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // REQ-20261209-001 两段编排：启动前检查 lint 与 test:coverage 脚本配置
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: exitCode, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      seq += 1;
      options.calls.push([...argv]);
      if (argv[0] === 'run' && argv[1] === 'lint') { // REQ-20261209-001 两段编排：lint 段缺省通过、无输出
        const lint = options.lint ?? { exitCode: 0 };
        if (lint.stdout) proc.stdout.write(lint.stdout);
        proc.emit('exit', lint.exitCode ?? 0, null);
        proc.emit('close', lint.exitCode ?? 0, null);
        return;
      }
      const text = typeof options.stdout === 'function' ? options.stdout(seq) : options.stdout;
      if (text) proc.stdout.write(text);
      if (options.gate) { options.gate.push(proc); return; }
      proc.emit('exit', exitCode, null);
      proc.emit('close', exitCode, null);
    },
  });
}
async function f_mockClock(t) {
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => {
    liteTimer.t_unmock();
  });
}

// 创建每分钟触发的定时任务（POST 公开接口，README SPEC-03 契约）
const f_createTask = (f, body = { name: '夜间全量测试', cron: '* * * * *', enabled: true }) =>
  f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, body);

function f_seedDispatchPhase(fs, phase, runId, itemId) {
  const dir = `${i_BOARD_ROOT}/runtime/dispatch/runs/${runId}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/run.json`, JSON.stringify({ itemId, runId, executor: 'codex', batchId: 'batch-004', phase }));
}

function f_seedBothHistories(fs) {
  f_seedDispatchPhase(fs, 'skipped', 'run-004-01', 'REQ-20261001-001');
  f_seedDispatchPhase(fs, 'returned', 'run-004-02', 'REQ-20261001-002');
}

/**
 * 场景：从定时任务公开入口启动到期检查。
 * 输入：【文件】仅播种 skipped；【时钟】推进到 10:01。
 * 预期：仅播种 skipped，任务到期应启动且无延后。
 * 单号：BUG-20261130-004。
 */
test('SC-004-01 仅有批次出局记录时按时启动', async function testCronAllowsSkipped(t) {

  // 输入：播种开发历史并创建每分钟调度任务。
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, i_boardData({
    seed(fs) { f_seedDispatchPhase(fs, 'skipped', 'run-004-01', 'REQ-20261001-001'); },
    setup({ fs }) { f_setupNpm({ fs, stdout: f_TAP_OK, calls }); },
  }));
  const created = await f_createTask(f);
  assert.ok([200, 201].includes(created.status), '公开接口应成功创建定时任务');
  assert.equal(f_exists(f, f_RUNS_FILE), false, '到期前不应创建定时任务账本');
  await liteTimer.t_advanceMs(61_000);

  // 预期 1：到期仅执行一次，且未追加延后。
  assert.equal(f_runs(f).length, 1, '开发历史已终结，定时任务到期应新增一条执行记录');
  // REQ-20261208-006 调度压缩后 test:coverage 段晚账本行一个事件轮拉起：先等两段序列再断言（装配等待，预期值不变）
  await expect.poll(() => calls.length, { timeout: 15_000, message: '两段编排下 test:coverage 段应已拉起（装配等待）' }).toBe(2);
  f_assertTwoSegmentCalls(calls, '定时任务到期应执行两段编排各一次（REQ-20261209-001 修订）');
  assert.deepEqual(f_readJson(f, f_RUNS_FILE).deferrals, [], '开发历史不应触发延后');
});

/**
 * 场景：从定时任务公开入口启动到期检查。
 * 输入：【文件】仅播种 returned；【时钟】推进到 10:01。
 * 预期：仅播种 returned，任务到期应启动且无延后。
 * 单号：BUG-20261130-004。
 */
test('SC-004-02 仅有交回分析记录时按时启动', async function testCronAllowsReturned(t) {

  // 输入：播种开发历史并创建每分钟调度任务。
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, i_boardData({
    seed(fs) { f_seedDispatchPhase(fs, 'returned', 'run-004-02', 'REQ-20261001-002'); },
    setup({ fs }) { f_setupNpm({ fs, stdout: f_TAP_OK, calls }); },
  }));
  const created = await f_createTask(f);
  assert.ok([200, 201].includes(created.status), '公开接口应成功创建定时任务');
  assert.equal(f_exists(f, f_RUNS_FILE), false, '到期前不应创建定时任务账本');
  await liteTimer.t_advanceMs(61_000);

  // 预期 1：到期仅执行一次，且未追加延后。
  assert.equal(f_runs(f).length, 1, '开发历史已终结，定时任务到期应新增一条执行记录');
  // REQ-20261208-006 调度压缩后 test:coverage 段晚账本行一个事件轮拉起：先等两段序列再断言（装配等待，预期值不变）
  await expect.poll(() => calls.length, { timeout: 15_000, message: '两段编排下 test:coverage 段应已拉起（装配等待）' }).toBe(2);
  f_assertTwoSegmentCalls(calls, '定时任务到期应执行两段编排各一次（REQ-20261209-001 修订）');
  assert.deepEqual(f_readJson(f, f_RUNS_FILE).deferrals, [], '开发历史不应触发延后');
});

/**
 * 场景：从定时任务公开入口启动到期检查。
 * 输入：【文件】同时播种 skipped 与 returned；【时钟】推进到 10:01。
 * 预期：同时播种 skipped 与 returned，任务到期应只启动一次且无延后。
 * 单号：BUG-20261130-004。
 */
test('SC-004-03 两类历史共存时按时启动', async function testCronAllowsBothHistories(t) {

  // 输入：播种开发历史并创建每分钟调度任务。
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, i_boardData({
    seed(fs) { f_seedBothHistories(fs); },
    setup({ fs }) { f_setupNpm({ fs, stdout: f_TAP_OK, calls }); },
  }));
  const created = await f_createTask(f);
  assert.ok([200, 201].includes(created.status), '公开接口应成功创建定时任务');
  assert.equal(f_exists(f, f_RUNS_FILE), false, '到期前不应创建定时任务账本');
  await liteTimer.t_advanceMs(61_000);

  // 预期 1：到期仅执行一次，且未追加延后。
  assert.equal(f_runs(f).length, 1, '开发历史已终结，定时任务到期应新增一条执行记录');
  // REQ-20261208-006 调度压缩后 test:coverage 段晚账本行一个事件轮拉起：先等两段序列再断言（装配等待，预期值不变）
  await expect.poll(() => calls.length, { timeout: 15_000, message: '两段编排下 test:coverage 段应已拉起（装配等待）' }).toBe(2);
  f_assertTwoSegmentCalls(calls, '定时任务到期应执行两段编排各一次（REQ-20261209-001 修订）');
  assert.deepEqual(f_readJson(f, f_RUNS_FILE).deferrals, [], '开发历史不应触发延后');
});

/**
 * 场景：从定时任务公开入口启动到期检查。
 * 输入：【文件】历史记录和真实预留共存；【时钟】推进到 10:01。
 * 预期：历史记录和真实预留共存，应延后一小时，原因须指向真实预留。
 * 单号：BUG-20261130-004。
 */
test('SC-004-04 延后原因只指向真实在途运行', async function testCronIdentifiesActiveDispatch(t) {

  // 输入：同时存在两类运行记录。
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      f_seedBothHistories(fs);
      f_seedDispatchPhase(fs, 'reserved', 'run-004-03', 'REQ-20261001-003');
    },
    setup({ fs }) { f_setupNpm({ fs, stdout: f_TAP_OK, calls }); },
  }));
  const created = await f_createTask(f);
  assert.ok([200, 201].includes(created.status), '公开接口应成功创建定时任务');
  assert.equal(f_exists(f, f_RUNS_FILE), false, '触发前无延后账本');
  await liteTimer.t_advanceMs(61_000);

  // 预期 1：只为真实开发运行延后。
  assert.equal(f_runs(f).length, 0, '真实开发未回执时定时任务应继续等待');
  assert.deepEqual(calls, [], '延后期间不能执行 npm test');
  const [deferral] = f_readJson(f, f_RUNS_FILE).deferrals;
  assert.match(deferral.reason, /REQ-20261001-003.*run-004-03/, '延后原因应指向真实的批次开发运行');
  assert.equal(Date.parse(deferral.nextAttemptAt), f_FIRST_DUE + 3_600_000, '下次应在一小时后尝试');
});

/**
 * 场景：从定时任务公开入口启动到期检查。
 * 输入：【文件】历史记录造成过一次延后；【时钟】推进到 10:01。
 * 预期：历史记录造成过一次延后，到重试点应启动原任务，保留历史且清除待重试标记。
 * 单号：BUG-20261130-004。
 */
test('SC-004-05 历史记录不阻挡已延后任务重试', async function testCronRetriesPastDispatchHistories(t) {

  // 输入：09:01 曾被历史运行误挡，10:01 重试。
  await f_mockClock(t);
  const calls = [];
  const at = '2026-11-25T09:01:00.000Z';
  const nextAttemptAt = '2026-11-25T10:01:00.000Z';
  const reason = 'REQ-20261001-001 AI 开发运行在途（run run-004-01）';
  const history = { at, nextAttemptAt, reason, taskId: 'legacy', taskName: '恢复测试' };
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(1, { status: 'done' })],
    seed(fs) {
      f_seedBothHistories(fs);
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/cron`, { recursive: true });
      fs.writeFileSync(f_TASKS_FILE, JSON.stringify({ version: 1, tasks: [{
        id: 'legacy', name: '恢复测试', cron: '1 9 * * *', enabled: true, createdAt: at,
        pendingRetry: { at, reason, nextAttemptAt, count: 1 },
      }] }));
      fs.writeFileSync(f_RUNS_FILE, JSON.stringify({ version: 1, runs: [], deferrals: [history] }));
    },
    setup({ fs }) { f_setupNpm({ fs, stdout: f_TAP_OK, calls }); },
  }));
  assert.equal(f_runs(f).length, 0, '重试时间前无运行记录');
  // 经变更入口拉起到期检查循环：只改任务名，不动开关与待重试标记（GET 只读不拉起循环）。
  const edited = await f.environment.http.request('PUT', `/api/cron-tasks/legacy?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { name: '恢复测试' });
  assert.equal(edited.status, 200, '编辑任务应成功并拉起到期检查');
  await liteTimer.t_advanceMs(61_000);

  // 预期 1：重试执行原任务并保留历史。
  assert.equal(f_runs(f).length, 1, '历史延后任务应在重试时间启动');
  assert.equal(f_runs(f)[0].taskId, 'legacy', '重试应运行原任务');
  assert.deepEqual(f_readJson(f, f_RUNS_FILE).deferrals, [history], '历史延后记录应保留且无新增');
  assert.equal(f_readJson(f, f_TASKS_FILE).tasks[0].pendingRetry ?? null, null, '启动后应清除待重试标记');
  // REQ-20261208-006 调度压缩后 test:coverage 段晚账本行一个事件轮拉起：先等两段序列再断言（装配等待，预期值不变）
  await expect.poll(() => calls.length, { timeout: 15_000, message: '两段编排下 test:coverage 段应已拉起（装配等待）' }).toBe(2);
  f_assertTwoSegmentCalls(calls, '重试应执行两段编排各一次（REQ-20261209-001 修订）');
});

// REQ-20261211-004 SPEC-01 影响修订：test:coverage 段经 npm `--` 附加一路 node:test sidecar
// reporter（tap→stdout 保留，stdout 输出与既有口径一致），所以本文件对 npm 替身 calls 的
// 两段编排断言改为结构化形态：段序列（lint / test:coverage 交替）与段名钉死不变；附加的
// 4 个参数按形态断言——前两个固定（tap→stdout），reporter 模块与事件文件是运行产物
//（runtime/cron 下，文件名含运行 id），按「目录 + 文件名形态」断言，不做完整路径精确相等
//（路径含运行 id 与绝对数据目录，不是用例可预知的稳定契约）。
function f_assertTwoSegmentCalls(calls, message) {
  assert.equal(calls.length % 2, 0, `${message}（段数应为偶数：lint 与 test:coverage 成对）`);
  const expectedPairs = [];
  for (let i = 0; i < calls.length / 2; i++) expectedPairs.push(['run', 'lint'], ['run', 'test:coverage']);
  assert.deepEqual(calls.map((argv) => argv.slice(0, 2)), expectedPairs, message);
  for (const testArgv of calls.filter((argv) => argv[1] === 'test:coverage')) {
    assert.equal(testArgv.length, 7, 'test:coverage 段经 -- 恰附加 4 个 sidecar reporter 参数（REQ-20261211-004 SPEC-01）');
    assert.deepEqual(testArgv.slice(2, 5), ['--', '--test-reporter=tap', '--test-reporter-destination=stdout'], 'test:coverage 段经 -- 先保留 tap→stdout（REQ-20261211-004 SPEC-01）');
    assert.match(String(testArgv[5]), /^--test-reporter=.+\/runtime\/cron\/slow-case-reporter\.mjs$/, '附加 reporter 模块在 runtime/cron 运行产物目录（REQ-20261211-004 SPEC-01）');
    assert.match(String(testArgv[6]), /^--test-reporter-destination=.+\/runtime\/cron\/tmp-case-events-.+\.jsonl$/, '附加事件文件在 runtime/cron 运行产物目录（REQ-20261211-004 SPEC-01）');
  }
}
