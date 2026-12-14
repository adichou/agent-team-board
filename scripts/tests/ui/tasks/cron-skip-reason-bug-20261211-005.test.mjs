// BUG-20261211-005 定时任务跳过留痕原因写准的黑盒红灯用例（分析阶段登记：功能未实现时目标
// 断言失败，开发实现后跑绿）。场景口径对应 BUG 现象「问题一」的误导形态——服务在运行、检查
// 却没赶上触发分钟（背景实例：旧进程检查循环停摆，07:30 的触发到重启后才被判跳过），留痕却
// 一律写「服务未运行期间错过，跳过不补跑」。虚拟时钟下调度器按下一到点时刻准点落点，
// 「运行中让路」路径会在同一瞬间以 0 延时自排反复检查并在分钟内启动任务，构造不出「分钟内
// 没有任何检查」；因此经文件边界让任务配置在触发分钟前短暂不可读（i_readTaskConfig 对损坏
// JSON 按空配置处理，到期判定看不到任务），触发分钟过后恢复配置，下一次兜底检查即以
// 「触发分钟已过」落跳过留痕——服务全程存活（接口持续应答），现行实现的固定文案即与实际
// 情形相悖，预期 2 断言失败（红灯）。
// 真实页面与生产前后端；环境边界只用 litenvi-node（lite-timer 虚拟时钟经 node:module register
// hook 遮蔽注入 scripts/lib/cron-tasks.mjs，与 cron-tick-idle 用例同型装配；lite-fs 内存卷承载
// 任务配置文件），不替换自研业务函数、不预置业务结果。
// 到期节奏：ATB_CRON_TICK_MS=5000（缺省 30000）——只影响「无已知到点」的兜底检查节奏，把
// 配置不可读窗口内的兜底检查次数压进 tickAsync 的 loopLimit 限额内；到点判定仍按 cron 下一
// 到点时刻准点调度，不受该旋钮影响。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入：cron-tasks.mjs 的时间绑定改走 lite-timer（本用例不统计触发次数，不包计数壳）。
const f_CRON_MODULE = new URL('../../../lib/cron-tasks.mjs', import.meta.url).href;
const f_TIMER_SOURCE = import.meta.resolve('litenvi-node/lite-timer.mjs');
const f_timerPrepend = `
import liteTimer from ${JSON.stringify(f_TIMER_SOURCE)};
export const setTimeout = liteTimer.setTimeout;
export const clearTimeout = liteTimer.clearTimeout;
export const setInterval = liteTimer.setInterval;
export const clearInterval = liteTimer.clearInterval;
export const Date = liteTimer.Date;
`;
register('data:text/javascript,' + encodeURIComponent(`
export async function load(url, context, next) {
  const result = await next(url, context);
  if (url === ${JSON.stringify(f_CRON_MODULE)}) return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });

// 到期节奏加速（服务端每次重排读取的环境旋钮；收尾恢复原值）。
const f_originalTick = process.env.ATB_CRON_TICK_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_originalTick;
});
process.env.ATB_CRON_TICK_MS = '5000';

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_EPOCH = Date.parse('2026-12-11T10:00:30.000Z'); // 创建任务时刻；其后首个到点分钟为本地第 17 分

// 私有：给定时刻之后（含所在分钟）的下一个本地时间第 17 分。cron 表达式按看板服务所在机器
// 的本地时区解释，期望值同口径推算，不硬编码 UTC 时刻。
function f_nextMinute17Slot(ms) {
  const d = new Date(ms);
  d.setMinutes(17, 0, 0);
  return d.getTime() > ms ? d.getTime() : d.getTime() + 3_600_000;
}

/**
 * 场景：服务运行中错过触发分钟的跳过留痕要按实际情形写准（EXPECT-01）——从公开接口创建
 * 定时任务，经文件边界让任务配置在触发分钟内不可读从而错过该分钟，恢复配置后由兜底检查落
 * 跳过留痕；全程服务存活（接口在错过前后都应答 200）。
 * 输入：【时钟】lite-timer 从固定纪元 mock（cron-tasks.mjs 的时间绑定经遮蔽注入落到虚拟
 * 时钟）；【页面】打开看板并经公开接口创建 17 * * * * 定时任务（创建时刻 10:00:30，到点
 * 分钟为其后的第 17 分）；【文件】把任务配置写成非法 JSON（到期判定按空配置处理，10:17 的
 * 准点检查落空），跨过触发分钟后恢复原配置内容。
 * 预期：1. 跳过留痕照常落盘（行为不变）：skipped 记录对应本任务、触发时刻为那一分钟，任务
 *        lastHandledAt 推进到该分钟（跳过不补跑）；2. 本单新行为（登记时红灯）：留痕原因不得
 *        断言「服务未运行」——服务在触发分钟时正在运行（接口持续应答），原因应写明实际情形
 *        或用中性表述。
 * 单号：BUG-20261211-005（EXPECT-01；登记时红灯：现行实现固定写「服务未运行期间错过，
 * 跳过不补跑」，与服务全程运行的事实相悖）。
 */
test('服务运行中错过触发分钟时跳过留痕不断言服务未运行', async function testSkipReasonReflectsRunningService(t) {
  // 输入：虚拟时钟纪元固定；看板打开并创建每小时第 17 分钟到点的启用任务
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  // REQ-20261214-003 影响修订：创建接口启动前检测项目脚本配置，种子补齐全的 lint 与
  // test:coverage（与本文件其余断言无关，环境装配口径对齐 REQ-20261209-001 同族用例）
  f.environment.fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } }));
  const created = await f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { name: '夜间全量测试', cron: '17 * * * *', enabled: true });
  assert.equal(created.status, 201, `创建任务接口应成功：${created.status}`);
  const configBefore = JSON.parse(f.environment.fs.readTextFile(f_TASKS_FILE));
  assert.equal(configBefore.tasks.length, 1, '任务应已落任务配置');
  const taskId = configBefore.tasks[0].id;
  const triggerMs = f_nextMinute17Slot(f_EPOCH);

  // 输入：错过前服务应答正常（服务运行中的前提）；随后让任务配置不可读并跨过触发分钟
  const beforeMiss = await f.environment.http.request('GET', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  assert.equal(beforeMiss.status, 200, '错过触发分钟前服务应答正常');
  f.environment.fs.writeTextFile(f_TASKS_FILE, '{"tasks":'); // 非法 JSON：到期判定按空配置处理
  await liteTimer.t_advanceMs(600_000); // 10:00:30 → 10:10:30，推进到触发分钟之前
  await liteTimer.t_advanceMs(600_000); // 10:10:30 → 10:20:30：配置不可读横跨到点分钟，分钟内没有任何检查

  // 输入：错过触发分钟后服务仍在应答（服务全程运行的事实证据）；恢复任务配置
  const afterMiss = await f.environment.http.request('GET', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  assert.equal(afterMiss.status, 200, '错过触发分钟后服务仍在应答');
  assert.equal((afterMiss.json?.tasks || []).length, 0, '配置不可读窗口内任务对到期判定不可见（窗口生效）');
  f.environment.fs.writeTextFile(f_TASKS_FILE, JSON.stringify(configBefore)); // 恢复原配置内容
  await liteTimer.t_advanceMs(10_000); // 恢复后兜底检查立即补判定：以「触发分钟已过」落跳过留痕

  // 预期 1：跳过留痕照常落盘（行为不变）——对应本任务、触发时刻正确、不补跑（已处理下标推进）
  await expect.poll(() => {
    const j = JSON.parse(f.environment.fs.readTextFile(f_RUNS_FILE));
    return (j.skipped || []).length;
  }, { timeout: 10_000, message: '错过触发分钟应落跳过留痕' }).toBeGreaterThanOrEqual(1);
  const ledger = JSON.parse(f.environment.fs.readTextFile(f_RUNS_FILE));
  const skipEntry = ledger.skipped[ledger.skipped.length - 1];
  assert.equal(skipEntry.taskId, taskId, '跳过留痕应对应本任务');
  assert.equal(skipEntry.at, new Date(triggerMs).toISOString(), '跳过留痕的触发时刻应为错过的那一分钟');
  const configAfter = JSON.parse(f.environment.fs.readTextFile(f_TASKS_FILE));
  assert.equal(configAfter.tasks[0].lastHandledAt, new Date(triggerMs).toISOString(), '跳过不补跑行为不变：已处理下标推进到触发分钟');

  // 预期 2（本单新行为，登记时红灯）：服务在触发分钟时正在运行，留痕原因不得断言「服务未运行」——
  // 应写明实际情形（服务运行但没在那一分钟内检查到）或用中性表述
  assert.ok(String(skipEntry.reason || '').length > 0, '跳过留痕应保留原因说明');
  assert.ok(!String(skipEntry.reason).includes('服务未运行'), `服务运行中错过的留痕原因不应断言「服务未运行」（实际：${skipEntry.reason}）`);
});
