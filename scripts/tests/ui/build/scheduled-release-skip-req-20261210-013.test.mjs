// REQ-20261210-013 定时发布到点跳过路径（SC-8 / SC-9 / SC-10）：真实页面与生产前后端的黑盒
// 用例，经 lite 链驱动；服务端定时触发逻辑（scripts/lib/scheduled-release.mjs）的时钟边界经
// node:module register 钩子注入 lite-timer 遮蔽绑定（与 cron-run-trigger 用例同型装配；实现前
// 模块不存在、钩子不命中，服务端按原生时钟运行，用例在断言处红灯）。
// 覆盖三种「不创建」的边界：无候选条目留痕跳过（SC-8）、已有未发布定时发布计划去重跳过（SC-9）、
// 错过触发点不补跑（SC-10）。种子口径：定时发布计划 = runtime/builds/versions/<BLD>/version.json
// 且 by=scheduled-release、无 release 确认 = 未发布；设置分区 runtime/tasks/settings.json 的
// scheduledRelease { enabled, intervalWeeks }；留痕 runtime/scheduled-release/state.json。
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
const f_VERSIONS_DIR = `${i_BOARD_ROOT}/runtime/builds/versions`;

// 锚点 2026-01-03 09:00:00（周六，当地时间；README SC-3/SC-4 口径）。
const f_ANCHOR = new Date(2026, 0, 3, 9, 0, 0, 0);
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

// 播种定时发布设置与触发留痕基线（back=2 时基线再退一个周期，用于「错过」场景）。
function f_seedReleaseSettings(fs, weeks, nowMs, back = 1) {
  let prev = f_prevTrigger(nowMs, weeks);
  for (let i = 1; i < back && prev; i += 1) prev = f_prevTrigger(prev - 1000, weeks);
  fs.writeTextFile(f_SETTINGS_FILE, JSON.stringify({ scheduledRelease: { enabled: true, intervalWeeks: weeks } }));
  fs.writeTextFile(f_STATE_FILE, JSON.stringify({ version: 1, lastHandledMinute: prev ? new Date(prev).toISOString() : null }));
}

// 播种一条未发布的定时发布计划（by=scheduled-release、无 release 确认 = 未发布口径）。
function f_seedScheduledVersion(fs, { id, name = '定时发布 2026-12-12' }) {
  fs.writeTextFile(`${f_VERSIONS_DIR}/${id}/version.json`, JSON.stringify({
    schema: 1, id, version: '0.1.0', name, status: 'draft', targetBranch: 'main',
    items: [{ itemId: 'REQ-20261001-001', commits: ['01'.repeat(20)], title: '需求 1' }],
    guide: true, createdAt: '2026-12-12T01:00:00.000Z', updatedAt: '2026-12-12T01:00:00.000Z',
    by: 'scheduled-release',
    merge: { startedAt: null, finishedAt: null, error: null, baseBranch: null, mainSha: null },
  }));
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

/** 场景：无候选不创建（SC-8）——触发点没有候选条目（只有待接受需求）时不创建空计划，
 * 留痕「无候选条目」并把触发分钟标记已处理。实现前红灯：留痕不会更新（断言红灯）。
 * 输入：【时钟】lite-timer mock 于 2026-12-11 08:00；【数据】周期=每 1 周、唯一条目为待接受
 * （不在候选口径）；【操作】推进到周六 09:00:30 并经版本清单接口触发检查。
 * 预期 1：版本清单不出现任何 by=scheduled-release 计划。
 * 预期 2：留痕 lastSkip.reason 含「无候选条目」，lastHandledMinute 更新为触发点（该分钟已处理）。
 * 单号：REQ-20261210-013（SC-8）
 */
test('SC-SR-06 无候选条目不创建', async function testScheduledReleaseNoCandidatesSkips(t) {
  // 输入：周期=每 1 周；唯一条目为待接受（无候选）
  liteTimer.t_unmock();
  liteTimer.t_mock({ now: new Date(2026, 11, 11, 8, 0, 0, 0).getTime() });
  t.after(() => { liteTimer.t_unmock(); });
  const epochMs = new Date(2026, 11, 11, 8, 0, 0, 0).getTime();
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'submitted' })] }));
  f_seedReleaseSettings(f.environment.fs, 1, epochMs);
  const triggerMs = f_nextTrigger(epochMs, 1) + 30_000;

  // 输入：推进到触发分钟并触发检查
  await f_advanceTo(triggerMs);
  const versions = await f_readVersions(f);

  // 预期 1：不创建任何定时发布计划
  assert.equal(versions.filter((v) => v.by === 'scheduled-release').length, 0, `无候选不得创建计划，实得：${JSON.stringify(versions.map((v) => ({ id: v.id, by: v.by })))}`);

  // 预期 2：留痕跳过原因与已处理分钟
  const state = JSON.parse(f.environment.fs.readTextFile(f_STATE_FILE));
  assert.match(String(state.lastSkip?.reason || ''), /无候选条目/, `应留痕无候选跳过原因，实得：${JSON.stringify(state)}`);
  assert.equal(state.lastHandledMinute, new Date(triggerMs - 30_000).toISOString(), `触发分钟应标记已处理，实得：${JSON.stringify(state)}`);
});

/** 场景：已有未发布定时计划不重复创建（SC-9）——触发点时已存在未发布的定时发布计划，则不再
 * 新建，留痕跳过原因并注明既有计划编号。实现前红灯：留痕不会更新（断言红灯）。
 * 输入：【时钟】lite-timer mock 于 2026-12-11 08:00；【数据】周期=每 1 周、种子一条未发布的
 * 定时发布计划 BLD-20261212-001、一条候选条目；【操作】推进到周六 09:00:30 并触发检查。
 * 预期 1：版本清单仍只有那 1 条定时发布计划（未新建）。
 * 预期 2：留痕 lastSkip.reason 含「已有未发布的定时发布计划」与既有计划编号。
 * 单号：REQ-20261210-013（SC-9）
 */
test('SC-SR-07 已有未发布定时计划不重复创建', async function testScheduledReleaseDedupUnreleasedPlan(t) {
  // 输入：播种未发布定时计划 + 候选条目
  liteTimer.t_unmock();
  liteTimer.t_mock({ now: new Date(2026, 11, 11, 8, 0, 0, 0).getTime() });
  t.after(() => { liteTimer.t_unmock(); });
  const epochMs = new Date(2026, 11, 11, 8, 0, 0, 0).getTime();
  const candidate = i_item(2, { status: 'in-progress', agentCompletedAt: '2026-12-10T08:00:00.000Z' });
  const f = await i_openBoard(t, i_boardData({ items: [candidate], setup: f_seedCandidateSetup(candidate) }));
  f_seedReleaseSettings(f.environment.fs, 1, epochMs);
  f_seedScheduledVersion(f.environment.fs, { id: 'BLD-20261212-001' });
  const triggerMs = f_nextTrigger(epochMs, 1) + 30_000;

  // 输入：推进到触发分钟并触发检查
  await f_advanceTo(triggerMs);
  const versions = await f_readVersions(f);
  const planned = versions.filter((v) => v.by === 'scheduled-release');

  // 预期 1：仍只有种子的那条定时发布计划
  assert.equal(planned.length, 1, `不得重复创建，实得：${JSON.stringify(versions.map((v) => ({ id: v.id, by: v.by })))}`);
  assert.equal(planned[0].id, 'BLD-20261212-001', '既有计划应保持不变');

  // 预期 2：留痕跳过原因注明既有计划编号
  const state = JSON.parse(f.environment.fs.readTextFile(f_STATE_FILE));
  assert.match(String(state.lastSkip?.reason || ''), /已有未发布的定时发布计划/, `应留痕去重跳过原因，实得：${JSON.stringify(state)}`);
  assert.match(String(state.lastSkip?.reason || ''), /BLD-20261212-001/, `跳过原因应注明既有计划编号，实得：${JSON.stringify(state)}`);
});

/** 场景：错过触发点不补跑（SC-10）——触发分钟内服务未运行（时钟已在触发点之后），恢复后的
 * 检查发现错过：不补建计划、留痕「错过跳过」、把该触发点标记已处理，等下一个触发点。
 * 实现前红灯：留痕不会更新（断言红灯）。
 * 输入：【时钟】lite-timer mock 于 2026-12-14（周一）08:00（周六 09:00 触发点已过）；【数据】
 * 周期=每 1 周、留痕基线停在 12-05、一条候选条目；【操作】直接触发检查（无需推进时钟），
 * 再推进到下一个触发点 12-19 09:00:30 复查。
 * 预期 1：不创建任何定时发布计划（错过不补跑）。
 * 预期 2：留痕 lastSkip.reason 含「错过」；lastHandledMinute 更新为被错过的 12-12 触发点。
 * 预期 3：下一个触发点 12-19 照常创建计划（错过不影响后续触发点）。
 * 单号：REQ-20261210-013（SC-10）
 */
test('SC-SR-08 错过触发点不补跑', async function testScheduledReleaseMissedTriggerNotCaughtUp(t) {
  // 输入：虚拟时钟停在错过窗口之后（周一 08:00）
  liteTimer.t_unmock();
  liteTimer.t_mock({ now: new Date(2026, 11, 14, 8, 0, 0, 0).getTime() });
  t.after(() => { liteTimer.t_unmock(); });
  const epochMs = new Date(2026, 11, 14, 8, 0, 0, 0).getTime();
  // REQ-20261215-003：候选口径为「已合入」独立状态
  const candidate = i_item(1, { status: 'merged', agentCompletedAt: '2026-12-10T08:00:00.000Z' });
  const f = await i_openBoard(t, i_boardData({ items: [candidate], setup: f_seedCandidateSetup(candidate) }));
  f_seedReleaseSettings(f.environment.fs, 1, epochMs, 2); // 基线退到 12-05：12-12 触发点处于「错过」窗口

  // 输入：直接触发检查（时钟已在触发点之后，无需推进）
  await f_readVersions(f);
  const versions = await f_readVersions(f);

  // 预期 1：错过不补建计划
  assert.equal(versions.filter((v) => v.by === 'scheduled-release').length, 0, `错过触发点不得补建计划，实得：${JSON.stringify(versions.map((v) => ({ id: v.id, by: v.by })))}`);

  // 预期 2：留痕错过跳过并把错过触发点标记已处理
  const state = JSON.parse(f.environment.fs.readTextFile(f_STATE_FILE));
  assert.match(String(state.lastSkip?.reason || ''), /错过/, `应留痕错过跳过，实得：${JSON.stringify(state)}`);
  const missed = f_prevTrigger(epochMs, 1); // 2026-12-12 09:00
  assert.equal(state.lastHandledMinute, new Date(missed).toISOString(), `错过的触发点应标记已处理，实得：${JSON.stringify(state)}`);

  // 输入：推进到下一个触发点 12-19
  const next = f_nextTrigger(epochMs, 1) + 30_000;
  await f_advanceTo(next);
  const versions2 = await f_readVersions(f);

  // 预期 3：下一个触发点照常创建（错过不影响后续触发点）
  const planned2 = versions2.filter((v) => v.by === 'scheduled-release');
  assert.equal(planned2.length, 1, `下一个触发点应照常创建，实得：${JSON.stringify(versions2.map((v) => ({ id: v.id, by: v.by })))}`);
});
