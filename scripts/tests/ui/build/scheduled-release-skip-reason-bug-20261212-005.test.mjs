// BUG-20261212-005 定时发布错过触发点的留痕原因写准的黑盒红灯用例（分析阶段登记：功能未实现时
// 目标断言失败，开发实现后跑绿）。场景口径对应 BUG 现象——看板服务自模块加载（触发点之前）起
// 持续运行，触发分钟内没有任何看板请求（到期检查挂在请求上，无请求即无检查），触发分钟过后才
// 经公开接口发起检查；现行实现一律留痕「服务未运行期间错过，跳过不补跑」（scripts/lib/
// scheduled-release.mjs 的 i_scheduledReleaseTick 错过分支），与「服务在运行、只是没有请求落在
// 触发分钟内」的实际情形相悖，预期 2 断言失败（红灯）。与 BUG-20261211-005 的 cron 用例不同，
// 定时发布模块无自排定时器、tick 只挂请求：虚拟时钟一步推进期间没有检查落在触发分钟内，构造
// 「服务在运行但分钟内没检查到」无需文件边界注入。
// 真实页面与生产前后端；环境边界只用 litenvi-node（lite-timer 虚拟时钟经 node:module register
// hook 遮蔽注入 scripts/lib/scheduled-release.mjs，与 scheduled-release-skip-req-20261210-013
// 用例同型装配；lite-fs 内存卷承载设置分区与触发留痕），不替换自研业务函数、不预置业务结果。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入：定时发布模块的时间绑定改走注入的 lite-timer（未 t_mock 时与原生一致）。
const f_SR_MODULE = new URL('../../../lib/scheduled-release.mjs', import.meta.url).href;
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
  if (url === ${JSON.stringify(f_SR_MODULE)}) {
    const result = await next(url, context);
    return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  }
  return next(url, context);
}`), { parentURL: import.meta.url });

const f_SETTINGS_FILE = `${i_BOARD_ROOT}/runtime/tasks/settings.json`;
const f_STATE_FILE = `${i_BOARD_ROOT}/runtime/scheduled-release/state.json`;

// 锚点 2026-01-03 09:00:00（周六，当地时间；REQ-20261210-013 SC-3/SC-4 口径），本地日历步进
// 与被测模块 f_latestTriggerBefore 同口径；纪元取周五 2026-12-11 08:00（下一个触发点为周六 09:00）。
const f_ANCHOR = new Date(2026, 0, 3, 9, 0, 0, 0);
const f_EPOCH = new Date(2026, 11, 11, 8, 0, 0, 0).getTime();

// 自锚点起每 weeks 周一个触发点；返回严格晚于 nowMs 的下一个触发点毫秒。
function f_nextTrigger(nowMs, weeks) {
  const d = new Date(f_ANCHOR);
  while (d.getTime() <= nowMs) d.setDate(d.getDate() + 7 * weeks);
  return d.getTime();
}

// 自锚点起每 weeks 周一个触发点；返回最近一个不晚于 nowMs 的触发点毫秒（无则 null）。
function f_prevTrigger(nowMs, weeks) {
  const d = new Date(f_ANCHOR);
  let best = null;
  while (d.getTime() <= nowMs) { best = d.getTime(); d.setDate(d.getDate() + 7 * weeks); }
  return best;
}

// 播种定时发布设置与触发留痕基线：lastHandledMinute 停在纪元之前最近一个已处理触发点（12-05）。
function f_seedReleaseSettings(fs, weeks, nowMs) {
  const prev = f_prevTrigger(nowMs, weeks);
  fs.writeTextFile(f_SETTINGS_FILE, JSON.stringify({ scheduledRelease: { enabled: true, intervalWeeks: weeks } }));
  fs.writeTextFile(f_STATE_FILE, JSON.stringify({ version: 1, lastHandledMinute: prev ? new Date(prev).toISOString() : null }));
}

// 推进 lite-timer 到指定时刻（虚拟时钟冻结推进）。
async function f_advanceTo(ms) {
  await liteTimer.t_advanceMs(ms - liteTimer.now());
}

/**
 * 场景：服务运行中错过定时发布触发点时留痕原因按实际情形写准（EXPECT-01）——看板服务自模块
 * 加载起持续运行，触发分钟内没有任何请求、触发分钟后经公开接口发起检查，从
 * runtime/scheduled-release/state.json 的 lastSkip.reason 独立读取留痕事实。
 * 输入：【时钟】lite-timer 从固定纪元 mock（scheduled-release.mjs 的时间绑定经遮蔽注入落到虚拟
 * 时钟，模块随服务启动加载，加载时刻=纪元早于触发点）；【页面】打开看板（纪元为周五 08:00，
 * 下一个触发点为周六 09:00）；【文件】播种设置分区（每 1 周）与留痕基线（已处理到 12-05）；
 * 【操作】虚拟时钟一步推进到周六 09:05（跨过触发分钟，期间无请求、分钟内无任何检查），再经
 * GET /api/build/state 发起检查（到期 tick 挂在该请求上、先于路由同步执行）。
 * 预期：1. 行为不变：错过不补跑——不创建任何 by=scheduled-release 计划；留痕照常落盘且
 *        lastHandledMinute 推进到错过的触发点；2. 本单新行为（登记时红灯）：留痕原因保留错过
 *        语义且不得断言「服务未运行」——服务自触发点前持续运行（纪元早于触发分钟、接口应答正常），
 *        原因应写明实际情形（服务运行中未在触发分钟内检查到）或用中性表述。
 * 单号：BUG-20261212-005（EXPECT-01；登记时红灯：现行实现固定写「服务未运行期间错过，跳过
 * 不补跑」，与服务全程运行的事实相悖）。
 */
test('服务运行中错过定时发布触发点时留痕原因不断言服务未运行', async function testScheduledReleaseSkipReasonReflectsRunningService(t) {
  // 输入：虚拟时钟纪元固定在触发点前（周五 08:00）；打开看板并播种设置分区与留痕基线
  liteTimer.t_unmock();
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  f_seedReleaseSettings(f.environment.fs, 1, f_EPOCH);
  const missedMs = f_nextTrigger(f_EPOCH, 1); // 周六 09:00 触发点
  const checkMs = missedMs + 5 * 60_000; // 触发分钟后 09:05 才发起检查

  // 输入：一步推进跨过触发分钟（tick 只挂请求、模块无自排定时器，触发分钟内没有任何检查）
  await f_advanceTo(checkMs);

  // 输入：触发分钟后经公开接口发起检查；到期 tick 先于路由执行、同步完成留痕后应答
  const res = await f.environment.http.request('GET', '/api/build/state');
  assert.equal(res.status, 200, '触发分钟后看板接口应正常应答（服务在运行）');

  // 预期 1（行为不变）：错过不补跑、留痕照常落盘且错过的触发点标记已处理
  const versions = res.json.versions || [];
  assert.equal(versions.filter((v) => v.by === 'scheduled-release').length, 0, '错过触发点不得补建定时发布计划');
  const state = JSON.parse(f.environment.fs.readTextFile(f_STATE_FILE));
  assert.equal(state.lastHandledMinute, new Date(missedMs).toISOString(), '错过的触发点应标记已处理（跳过不补跑行为不变）');
  assert.ok(state.lastSkip && typeof state.lastSkip.reason === 'string' && state.lastSkip.reason.length > 0, '错过跳过应留痕原因说明');

  // 预期 2（本单新行为，登记时红灯）：服务自触发点前持续运行，留痕原因不得断言「服务未运行」——
  // 应写明实际情形（服务运行中未在触发分钟内检查到）或用中性表述
  assert.match(String(state.lastSkip.reason), /错过/, `错过跳过留痕应保留错过语义（实得：${state.lastSkip.reason}）`);
  assert.ok(!String(state.lastSkip.reason).includes('服务未运行'), `服务运行中错过的留痕原因不应断言「服务未运行」（实得：${state.lastSkip.reason}）`);
});
