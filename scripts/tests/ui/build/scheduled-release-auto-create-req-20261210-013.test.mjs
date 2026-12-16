// REQ-20261210-013 定时发布到点自动创建（SC-3 / SC-4）：真实页面与生产前后端的黑盒用例，
// 经 lite 链驱动；服务端定时触发逻辑（scripts/lib/scheduled-release.mjs）的时钟边界经
// node:module register 钩子注入 lite-timer 遮蔽绑定（与 cron-run-trigger 用例同型装配；
// 实现前模块不存在、钩子不命中，服务端按原生时钟运行，用例在断言处红灯）。
// 覆盖：到点自动创建发布计划（纳入候选条目并自动关联 dev 提交、名称 / by 标识 / 留痕落盘）、
// 双周节奏（周期=2 时只在锚点偶数周的周六 09:00 触发，奇数周周六不动）。
// 触发点口径（README SC-3/SC-4）：自锚点 2026-01-03 09:00（周六，当地时间）起每 N 周的
// 周六 09:00；留痕 <板根>/runtime/scheduled-release/state.json；设置分区
// runtime/tasks/settings.json 的 scheduledRelease { enabled, intervalWeeks }。
// 用例注释格式：用例上方「场景：」「输入：」「预期：」「单号：」四要素；用例体内
// 「// 输入：」与「// 预期 N：」逐项标注。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_boardData, i_item, i_openBoard, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';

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

// 锚点 2026-01-03 09:00:00（周六，当地时间；README SC-3/SC-4 口径）。
const f_ANCHOR = new Date(2026, 0, 3, 9, 0, 0, 0);
// 自锚点起每 weeks 周一个触发点；返回严格晚于 nowMs 的下一个触发点毫秒（按日步进，跨时区安全）。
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

// 播种定时发布设置（enabled + intervalWeeks）与触发留痕基线（lastHandledMinute = 最近已过
// 触发点）——把「下一个触发点」钉在虚拟时钟窗口内可推进到达的位置。
function f_seedReleaseSettings(fs, weeks, nowMs) {
  const prev = f_prevTrigger(nowMs, weeks);
  fs.writeTextFile(f_SETTINGS_FILE, JSON.stringify({ scheduledRelease: { enabled: true, intervalWeeks: weeks } }));
  fs.writeTextFile(f_STATE_FILE, JSON.stringify({ version: 1, lastHandledMinute: prev ? new Date(prev).toISOString() : null }));
}

// 候选条目播种：待测试（开发中且已上报）+ dev 上带单号归属提交（与 build-workflows 候选种子同口径）。
function f_seedCandidateSetup(item) {
  return async (env) => {
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/feature.txt`, '需求已合回 dev\n');
    assert.equal(env.git.i_run(['add', '--', 'feature.txt']).status, 0, '候选条目提交应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', `feat: 需求实现 ${item.id}`]).status, 0, '候选条目归属提交应落在 dev');
  };
}

// 推进 lite-timer 到指定时刻（虚拟时钟冻结推进）。
async function f_advanceTo(ms) {
  await liteTimer.t_advanceMs(ms - liteTimer.now());
}

// 读取当前版本清单（GET /api/build/state 生产接口）。
async function f_readVersions(f) {
  const res = await f.environment.http.request('GET', '/api/build/state');
  assert.equal(res.status, 200, `版本清单接口应可用，实得：${res.status}`);
  return res.json.versions || [];
}

/** 场景：到点自动创建发布计划（SC-3）——启用状态下触发分钟内检查，自动创建一个纳入全部候选
 * 条目（自动关联 dev 提交）的版本计划，名称「定时发布 日期」、by=scheduled-release、留痕落盘。
 * 实现前红灯：没有任何自动创建逻辑，版本清单与留痕均不出现（断言红灯）。
 * 输入：【时钟】lite-timer mock 于 2026-12-11（周五）08:00 当地时间，注入模块遮蔽绑定；
 *       【数据】周期=每 1 周（上一触发点已留痕处理）、一条已合入候选（dev 归属提交）；
 *       【操作】推进到下一触发点周六 09:00:30 并经版本清单接口触发检查。
 * 预期 1：版本清单出现恰一个 by=scheduled-release 的计划，版本号 0.1.0（自动分配）、
 *         名称「定时发布 2026-12-12」。
 * 预期 2：该计划 items 恰含候选条目且自动关联其 dev 归属提交（1 个 40 位提交）。
 * 预期 3：留痕 state.json 记 lastTriggerAt（触发点）与 lastCreatedBld=计划编号、无跳过原因。
 * 单号：REQ-20261210-013（SC-3）
 */
test('SC-SR-04 到点自动创建发布计划', async function testScheduledReleaseAutoCreatesVersionAtTrigger(t) {
  // 输入：虚拟时钟纪元 2026-12-11 08:00（周五）；播种设置与候选
  liteTimer.t_unmock();
  liteTimer.t_mock({ now: new Date(2026, 11, 11, 8, 0, 0, 0).getTime() });
  t.after(() => { liteTimer.t_unmock(); });
  // REQ-20261215-003：候选口径为「已合入」独立状态
  const candidate = i_item(1, { status: 'merged', agentCompletedAt: '2026-12-10T08:00:00.000Z' });
  const epochMs = new Date(2026, 11, 11, 8, 0, 0, 0).getTime();
  const f = await i_openBoard(t, i_boardData({ items: [candidate], setup: f_seedCandidateSetup(candidate) }));
  f_seedReleaseSettings(f.environment.fs, 1, epochMs);
  const triggerMs = f_nextTrigger(epochMs, 1) + 30_000; // 落在触发分钟内

  // 输入：推进到触发分钟并触发一次检查（版本清单接口）
  await f_advanceTo(triggerMs);
  const versions = await f_readVersions(f);
  const planned = versions.filter((v) => v.by === 'scheduled-release');

  // 预期 1：恰一个定时发布计划，版本号自动分配、名称带触发日期
  assert.equal(planned.length, 1, `应自动创建恰一个定时发布计划，实得：${JSON.stringify(versions.map((v) => ({ id: v.id, by: v.by })))}`);
  assert.equal(planned[0].version, '0.1.0', `版本号应自动分配为 0.1.0，实得：${planned[0].version}`);
  const day = new Date(triggerMs);
  const expectName = `定时发布 ${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  assert.equal(planned[0].name, expectName, `名称应为「${expectName}」，实得：${planned[0].name}`);

  // 预期 2：纳入候选条目并自动关联其 dev 归属提交
  assert.equal(planned[0].items.length, 1, `应恰纳入 1 个候选条目，实得：${JSON.stringify(planned[0].items)}`);
  assert.equal(planned[0].items[0].itemId, candidate.id, `应纳入候选条目 ${candidate.id}`);
  assert.equal(planned[0].items[0].commits.length, 1, `应自动关联 dev 归属提交，实得：${JSON.stringify(planned[0].items[0].commits)}`);
  assert.match(planned[0].items[0].commits[0], /^[0-9a-f]{40}$/, '关联提交应为 40 位提交号');

  // 预期 3：触发留痕落盘（lastTriggerAt + lastCreatedBld，无跳过原因）
  const state = JSON.parse(f.environment.fs.readTextFile(f_STATE_FILE));
  assert.ok(state.lastTriggerAt, `应留痕触发时刻，实得：${JSON.stringify(state)}`);
  assert.equal(state.lastCreatedBld, planned[0].id, `留痕应记创建的计划编号，实得：${JSON.stringify(state)}`);
  assert.equal(state.lastSkip, undefined, `成功创建不应记跳过原因，实得：${JSON.stringify(state)}`);
});

/** 场景：双周节奏（SC-4）——周期=每 2 周时只在锚点偶数周的周六 09:00 触发：触发周六到点
 * 留痕；下一周六（奇数周）不触发也不留痕；再下一周六（偶数周）再次到点留痕。实现前红灯：
 * 三个时点均无任何留痕变化（断言红灯）。
 * 输入：【时钟】lite-timer mock 于 2026-12-11（周五）08:00（下一双周触发点为 2026-12-19，
 * 锚点偶数周）；【数据】周期=每 2 周、无候选条目（节奏断言只看触发点落点与留痕，无候选按
 * SC-8 口径留痕跳过、不创建）；【操作】依次推进到 12-19、12-26、2027-01-02 三个周六
 * 09:00:30，各经版本清单接口触发一次检查。
 * 预期 1：12-19（双周触发点）到点——留痕更新（lastTriggerAt=12-19 09:00，lastSkip=无候选条目）。
 * 预期 2：12-26（奇数周周六）非触发点——留痕停在 12-19，不产生新留痕、不创建版本。
 * 预期 3：2027-01-02（双周触发点）到点——留痕更新为该时刻，仍按「无候选条目」留痕。
 * 单号：REQ-20261210-013（SC-4）
 */
test('SC-SR-05 双周节奏只在偶数周触发', async function testScheduledReleaseBiweeklyCadence(t) {
  // 输入：周期=每 2 周；虚拟时钟 2026-12-11 08:00；无候选条目
  liteTimer.t_unmock();
  liteTimer.t_mock({ now: new Date(2026, 11, 11, 8, 0, 0, 0).getTime() });
  t.after(() => { liteTimer.t_unmock(); });
  const epochMs = new Date(2026, 11, 11, 8, 0, 0, 0).getTime();
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'submitted' })] }));
  f_seedReleaseSettings(f.environment.fs, 2, epochMs);

  // 输入：推进到双周触发点 12-19
  const trigger1 = f_nextTrigger(epochMs, 2) + 30_000;
  await f_advanceTo(trigger1);
  await f_readVersions(f);
  const state1 = JSON.parse(f.environment.fs.readTextFile(f_STATE_FILE));

  // 预期 1：双周触发点到点（留痕 lastTriggerAt 与跳过原因更新）
  assert.equal(state1.lastTriggerAt, new Date(trigger1 - 30_000).toISOString(), `双周触发点应留痕触发时刻，实得：${JSON.stringify(state1)}`);
  assert.match(String(state1.lastSkip?.reason || ''), /无候选条目/, `无候选应留痕跳过原因，实得：${JSON.stringify(state1)}`);

  // 输入：推进 7 天到奇数周周六 12-26（非触发点）
  const odd = f_nextTrigger(trigger1, 1); // 下一个每周六（= 12-26）
  await f_advanceTo(odd + 30_000);
  await f_readVersions(f);
  const state2 = JSON.parse(f.environment.fs.readTextFile(f_STATE_FILE));

  // 预期 2：奇数周周六不触发——留痕停在上一双周触发点，无新版本
  assert.deepEqual(state2, state1, `非触发周六不得改变留痕，实得：${JSON.stringify(state2)} 基线：${JSON.stringify(state1)}`);
  const versions2 = await f_readVersions(f);
  assert.equal(versions2.filter((v) => v.by === 'scheduled-release').length, 0, '非触发周六不得创建计划');

  // 输入：再推进 7 天到偶数周周六 2027-01-02（双周触发点）
  const trigger2 = f_nextTrigger(trigger1, 2); // 下一个双周触发点
  await f_advanceTo(trigger2 + 30_000);
  await f_readVersions(f);
  const state3 = JSON.parse(f.environment.fs.readTextFile(f_STATE_FILE));

  // 预期 3：双周触发点再次到点并留痕（无候选仍未创建，跳过原因同口径）
  assert.equal(state3.lastTriggerAt, new Date(trigger2).toISOString(), `双周触发点应再次到点留痕，实得：${JSON.stringify(state3)}`);
  assert.match(String(state3.lastSkip?.reason || ''), /无候选条目/, `仍应按无候选留痕，实得：${JSON.stringify(state3)}`);
});
