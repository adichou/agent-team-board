// REQ-20261208-006 定时任务到期检查不再空转的黑盒用例（分析阶段登记：登记时调度器按固定间隔
// 轮询，红灯实测拨快一小时触发约 36000 次；第 1 次开发交回分析后修订场景与断言口径，修订依据
// 见条目 test-cases.md「用例影响」与本文件场景注释）。
// 真实页面与生产前后端，环境边界使用 litenvi-node（lite 链）：npm 用户命令替身控制 npm test 的
// 输出/退出码（命令边界，不替换调度与执行逻辑）；服务端到期检查的时钟边界经 node:module register
// hook 向 scripts/lib/cron-tasks.mjs 注入 lite-timer 遮蔽绑定（与 cron-run-trigger 用例同型装配），
// 并在注入时给定时器回调包一层计数壳——只统计调度模块自己创建的定时器被触发的次数，不改时钟语义；
// 到期节奏沿用原生环境旋钮 ATB_CRON_TICK_MS=100（缺省 30000；按下一到点时刻调度后只在无已知到点
// 时兜底，固定间隔空转的旧行为下它决定触发次数——登记时红灯正是 100 毫秒一查触发约 36000 次）。
// 场景口径（REQ-20261208-006 开发交回修订）：断言「拨快一小时触发 ≤10 次」用「每小时至多一个
// 到点分钟」的 cron（7 * * * *）验证——每分钟到点的任务（* * * * *）一小时合法到点 60 次，按
// 下一到点时刻调度的实现每个到点分钟各触发一次检查（停放实现实测 120 次），对它设 10 次上限与
// 「到点任务照常启动」前提结构性冲突；每分钟任务的到点检查次数由既有启动/延后/终止断言口径守护，
// 本用例不设上限。
// 用例注释格式：用例上方一段「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（含触发计数）：cron-tasks.mjs 的时间绑定改走注入模块——lite-timer 之上只加
// 「每次定时回调执行把全局计数器 +1」的观测壳；计时、推进与 Date 语义全部仍是 lite-timer 原接口。
const f_CRON_MODULE = new URL('../../../lib/cron-tasks.mjs', import.meta.url).href;
const f_TIMER_SOURCE = import.meta.resolve('litenvi-node/lite-timer.mjs');
const f_timerPrepend = `
import liteTimer from ${JSON.stringify(f_TIMER_SOURCE)};
const f_counting = (timer) => (callback, delay, ...args) => timer((...cbArgs) => {
  globalThis.__cronTimerFires = (globalThis.__cronTimerFires || 0) + 1;
  return callback(...cbArgs);
}, delay, ...args);
export const setTimeout = f_counting(liteTimer.setTimeout);
export const clearTimeout = liteTimer.clearTimeout;
export const setInterval = f_counting(liteTimer.setInterval);
export const clearInterval = liteTimer.clearInterval;
export const Date = liteTimer.Date;
`;
register('data:text/javascript,' + encodeURIComponent(`
export async function load(url, context, next) {
  const result = await next(url, context);
  if (url === ${JSON.stringify(f_CRON_MODULE)}) return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });

// 到期节奏加速：服务端原生环境旋钮（创建期读取）；收尾恢复原值。
const f_originalTick = process.env.ATB_CRON_TICK_MS;
after(() => {
  delete globalThis.__cronTimerFires;
  if (f_originalTick === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_originalTick;
});
process.env.ATB_CRON_TICK_MS = '100';

const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_EPOCH = Date.parse('2026-11-25T10:00:30.000Z'); // 创建任务时刻 10:00:30；7 * * * * 在拨快窗口内的到点分钟为 10:07（创建分钟 10:00 无到点、不回溯触发）
const f_TAP_OK = ['TAP version 13', 'ok 1 - a', 'ok 2 - b', '1..2', '# tests 2', '# pass 2', '# fail 0', ''].join('\n');

// npm 用户命令替身：记录每次 argv 并立即正常退出（命令边界替身，不替换调度逻辑）。
// REQ-20261209-001 两段编排：启动前检查 lint 与 test:coverage 脚本配置——npm 替身必须补种子
// （两脚本齐全），缺种子时运行按 SPEC-04 记失败且不派生任何进程，calls 恒 0（2026-12-10
// 分析续轮适配：只补替身装配，用例断言不变）。
function f_setupNpm(fs, calls) {
  fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // REQ-20261209-001 两段编排：启动前检查 lint 与 test:coverage 脚本配置
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      calls.push([...argv]);
      proc.stdout.write(f_TAP_OK);
      proc.emit('exit', 0, null);
      proc.emit('close', 0, null);
    },
  });
}

// 创建每小时单到点分钟的定时任务（POST 公开接口，与既有定时任务用例同入口；7 * * * * 表示
// 每小时第 7 分钟触发——任一小时窗口内至多一个到点分钟，见文件头场景口径）。
const f_createTask = (f) =>
  f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { name: '夜间全量测试', cron: '7 * * * *', enabled: true });

/**
 * 场景：虚拟时钟拨快一小时时，到期检查不再按固定间隔空转（SPEC-04）——「每小时至多一个到点
 * 分钟」的任务（7 * * * *）在拨快窗口里只有一个到点时刻，按下一到点时刻调度的实现至多触发
 * 个位数检查，到点任务照常启动且断言口径不变（启动并落执行账本）。
 * 输入：【时钟】lite-timer 从固定纪元起 mock（cron-tasks.mjs 的时间绑定经遮蔽注入落到虚拟时钟）；
 *       【页面】打开看板并经公开接口创建 7 * * * * 定时任务（创建时刻 10:00:30，窗口内到点分钟
 *       为 10:07）；清零触发计数后 t_advanceMs 拨快一小时（登记时固定间隔 100 毫秒一查，同样
 *       窗口触发约 36000 次——红灯；每分钟任务场景停放实现实测 120 次属合法到点检查，不适用
 *       本断言，见文件头场景口径）。
 * 预期：拨快后到点任务照常启动（启动口径与既有定时任务用例一致）；调度定时器触发次数不超过
 *       10 次（个位数）——按下一到点时刻调度后，到点分钟之外不再按固定节奏空转探测。
 * 单号：REQ-20261208-006（SPEC-04；登记时红灯：固定间隔空转，一小时触发约 36000 次）。
 */
test('拨快一小时到期检查触发降到个位数且任务照常启动', async function testCronDueCheckIdleEliminated(t) {
  // 输入：虚拟时钟纪元固定；npm 替身就位；看板打开并创建每小时单到点分钟任务
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
  const calls = [];
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)], setup({ fs }) { f_setupNpm(fs, calls); } }));
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建任务接口应成功：${created.status}`);

  // 输入：清零触发计数，虚拟时钟拨快一小时
  globalThis.__cronTimerFires = 0;
  await liteTimer.t_advanceMs(3_600_000);

  // 预期 1：到点任务照常启动（启动行为不变；启动次数口径由既有定时任务用例守护）
  await expect.poll(() => calls.length, { timeout: 10_000, message: '到点任务应启动 npm' }).toBeGreaterThanOrEqual(1);
  assert.ok(f.environment.fs.exists(f_RUNS_FILE), '启动应落执行账本');

  // 预期 2（本单新行为）：调度定时器触发次数不超过 10 次——到点分钟之外不再按固定间隔空转
  const fires = globalThis.__cronTimerFires || 0;
  assert.ok(fires <= 10, `拨快一小时的到期检查触发应不超过 10 次（实际 ${fires} 次——调度器仍在固定间隔空转）`);
});
