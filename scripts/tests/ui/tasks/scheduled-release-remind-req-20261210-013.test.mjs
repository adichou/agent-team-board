// REQ-20261210-013 定时发布提醒（SC-5 / SC-6 / SC-7）：真实页面与生产前后端的黑盒用例，
// 经 lite 链（lite-board → atb serve）驱动，页面时钟用统一入口 pageClock 控制（轮询推进用
// lite-board 的 i_runPollCycle）。覆盖：存在未发布定时发布计划时点击「开始」弹出「定时发布
// 提醒」且不阻塞启动；看板外启动的在途 AI 分析运行经轮询检测弹出、同一（计划, 运行）只弹
// 一次；提醒状态接口按未发布定时计划与在途运行返回 pending / plan / activeRun，计划发布后
// 不再提醒。分析阶段登记：实现前（提醒与状态接口均未实现）以下用例均为有效断言红灯——
// SC-5 / SC-6 红在提示框永不出现，SC-7 红在接口不存在（404 / 非约定载荷）。
// 种子口径：定时发布计划 = runtime/builds/versions/<BLD>/version.json 且 by=scheduled-release；
// 未发布 = 无 release.confirmedAt（i_isReleased 口径）；已发布 = 带 release.confirmedAt。
// 用例注释格式：用例上方「场景：」「输入：」「预期：」「单号：」四要素；用例体内
// 「// 输入：」与「// 预期 N：」逐项标注。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_boardData, i_item, i_runPollCycle, i_BOARD_ROOT } from '../../lib/lite-board.mjs';

const f_VERSIONS_DIR = `${i_BOARD_ROOT}/runtime/builds/versions`;

// 播种定时发布设置（默认启用、每 1 周）。
function f_seedSettings(fs) {
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
  fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({ scheduledRelease: { enabled: true, intervalWeeks: 1 } }));
}

// 播种一条定时发布计划；released=true 时带 release.confirmedAt（按 i_isReleased 口径已发布）。
function f_seedScheduledVersion(fs, { id, name, released = false }) {
  fs.writeTextFile(`${f_VERSIONS_DIR}/${id}/version.json`, JSON.stringify({
    schema: 1, id, version: '0.1.0', name, status: 'draft', targetBranch: 'main',
    items: [{ itemId: 'REQ-20261001-001', commits: ['01'.repeat(20)], title: '需求 1' }],
    guide: true, createdAt: '2026-12-12T01:00:00.000Z', updatedAt: '2026-12-12T01:00:00.000Z',
    by: 'scheduled-release',
    ...(released ? { release: { confirmedAt: '2026-12-12T02:00:00.000Z' } } : {}),
    merge: { startedAt: null, finishedAt: null, error: null, baseBranch: null, mainSha: null },
  }));
}

// 「定时发布提醒」提示框定位（role=dialog，aria-label=定时发布提醒；README 界面设计口径）。
const f_remindDialog = (f) => f.page.getByRole('dialog', { name: '定时发布提醒' });

/** 场景：启动 AI 分析前弹出提醒且不阻塞（SC-5）——存在未发布定时发布计划时点击「开始」，
 * 弹出「定时发布提醒」（含计划编号与名称、去发布 / 知道了按钮），任务照常创建；点「知道了」
 * 仅关闭提示框。实现前红灯：提示框不存在，可见断言超时失败。
 * 输入：【数据】一条已接受条目（AI 分析候选）+ 未发布定时发布计划 BLD-20261212-001 +
 * 启用的定时发布设置；【操作】任务页 AI 分析面板点「开始」。
 * 预期：弹出「定时发布提醒」对话框，正文含计划编号 BLD-20261212-001 与名称。
 * 预期 2：启动不被阻塞——/api/refine/create 请求成功（200）。
 * 预期 3：对话框提供「去发布」与「知道了」按钮；点「知道了」后对话框关闭（页面无残留弹窗）。
 * 单号：REQ-20261210-013（SC-5）
 */
test('SC-SR-09 启动 AI 分析前弹提醒且不阻塞', async function testScheduledReleaseReminderOnLaunch(t) {
  // 输入：已接受条目 + 未发布定时发布计划 + 页面开出 AI 分析面板
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' })], seed: f_seedSettings, pageClock: true }));
  f_seedScheduledVersion(f.environment.fs, { id: 'BLD-20261212-001', name: '定时发布 2026-12-12' });
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('[data-bmode="refine"]').click();
  await expect(f.page.locator('#refineCreate'), '分析启动区「开始」按钮应可用').toBeEnabled();

  // 输入：点「开始」
  const created = f.page.waitForResponse((r) => r.url().includes('/api/refine/create') && r.request().method() === 'POST').catch(() => null);
  await f.page.locator('#refineCreate').click();

  // 预期 1：弹出「定时发布提醒」，含计划编号与名称
  const dialog = f_remindDialog(f);
  await dialog.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
  assert.equal(await dialog.count(), 1, `存在未发布定时发布计划时启动应弹出提醒，实得：${await dialog.count()} 个对话框`);
  await expect(dialog, '提醒正文应含计划编号').toContainText('BLD-20261212-001', { timeout: 3000 });
  await expect(dialog, '提醒正文应含计划编号').toContainText('BLD-20261212-001', { timeout: 3000 });
  await expect(dialog, '提醒正文应含计划名称').toContainText('定时发布 2026-12-12', { timeout: 3000 });

  // 预期 2：启动不被阻塞（创建请求成功）
  const createdResp = await created;
  assert.ok(createdResp, '创建请求应已发出并有响应');
  assert.equal(createdResp.status(), 200, '提醒不得阻塞 AI 分析任务创建');

  // 预期 3：去发布 / 知道了按钮在位；点知道了仅关闭
  await expect(dialog.getByRole('button', { name: '去发布', exact: true }), '提醒应提供去发布按钮').toBeVisible();
  await expect(dialog.getByRole('button', { name: '知道了', exact: true }), '提醒应提供知道了按钮').toBeVisible();
  await dialog.getByRole('button', { name: '知道了', exact: true }).click();
  await expect(dialog, '点「知道了」后提醒应关闭').toBeHidden({ timeout: 3000 });
});

/** 场景：在途运行检测提醒且同（计划, 运行）只弹一次（SC-6）——看板外（Agent 会话直接认领
 * 等）启动的 AI 分析运行在账（预留相位、非终态、带运行编号）后，看板轮询检测到在途运行且
 * 存在未发布定时发布计划 → 弹出提醒；继续轮询不重复弹。实现前红灯：提示框不存在。
 * 输入：【数据】未发布定时发布计划 + 启用的定时发布设置；【操作】播种一条预留（reserved）
 * 在途 AI 分析运行记录（对齐 refine-store 认领落账与 refine-panel 既有用例的生产账本形态，
 * 等价看板外认领后的在途运行；开发交回分析修订：POST /api/refine/create 不落运行账，
 * 不能作为「在途」装配前提），随后推进两轮页面轮询。
 * 预期：首轮轮询后弹出「定时发布提醒」（检测到在途运行）。
 * 预期 2：再推进一轮轮询，对话框仍只有 1 个实例（同一计划与运行不重复弹、不叠加）。
 * 单号：REQ-20261210-013（SC-6）
 */
test('SC-SR-10 在途运行检测提醒且不重复弹', async function testScheduledReleaseReminderOnInflightRun(t) {
  // 输入：种子计划与设置；播种一条在途 AI 分析运行（看板外认领后账本口径：预留相位、非终态、带 runId）
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' })], seed: f_seedSettings, pageClock: true }));
  f_seedScheduledVersion(f.environment.fs, { id: 'BLD-20261212-001', name: '定时发布 2026-12-12' });
  const runId = 'run-20261212-000000-sr1';
  f.environment.fs.writeTextFile(`${i_BOARD_ROOT}/runtime/refine/runs/${runId}/run.json`, JSON.stringify({
    version: 1, runId, itemId: 'REQ-20261001-001', itemTitle: '需求 1',
    owner: 'worker-1', mode: 'subagent', phase: 'reserved',
    createdAt: '2026-12-12T02:00:00.000Z', startedAt: '2026-12-12T02:00:00.000Z',
    finishedAt: null, threadId: null, reason: null, summary: null, attempts: [],
  }));

  // 预期 1：轮询检测到在途运行后弹出提醒
  await i_runPollCycle(f);
  const dialog = f_remindDialog(f);
  await dialog.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
  assert.equal(await dialog.count(), 1, `轮询检测到在途 AI 分析运行且存在未发布定时计划应弹出提醒，实得：${await dialog.count()} 个对话框`);

  // 预期 2：继续轮询不重复弹（仍恰 1 个对话框实例）
  await i_runPollCycle(f);
  await expect(f_remindDialog(f), '同一计划与运行不得重复弹（仍恰 1 个实例）').toHaveCount(1, { timeout: 3000 });
});

/** 场景：提醒状态接口与消失条件（SC-7）——GET /api/scheduled-release/state：未发布定时计划
 * 在场时 pending=true 且 plan 携带编号 / 名称 / 创建时间（在途运行时 activeRun 非空）；计划
 * 已发布后 pending=false、plan=null。实现前红灯：接口不存在（非 200 / 无约定字段）。
 * 输入：场景 A——未发布定时发布计划；场景 B——同计划带 release.confirmedAt（已发布）。
 * 预期：SC-SR-11 提醒状态查询与发布后消失（下列各项逐条成立）。
 * 预期 1（A）：接口 200，pending=true，plan.id=BLD-20261212-001、plan.name 与 createdAt 在位。
 * 预期 2（B）：接口 200，pending=false、plan=null（已发布不再提醒）。
 * 单号：REQ-20261210-013（SC-7）
 */
test('SC-SR-11 提醒状态查询与发布后消失', async function testScheduledReleaseReminderStateQuery(t) {
  // 场景 A：未发布定时发布计划
  const fA = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' })], seed: f_seedSettings }));
  f_seedScheduledVersion(fA.environment.fs, { id: 'BLD-20261212-001', name: '定时发布 2026-12-12' });
  const resA = await fA.environment.http.request('GET', '/api/scheduled-release/state');

  // 预期 1：pending=true 且 plan 携带编号 / 名称 / 创建时间
  assert.equal(resA.status, 200, `提醒状态接口应存在且可用，实得：${resA.status} ${JSON.stringify(resA.json)}`);
  assert.equal(resA.json?.pending, true, `未发布定时计划应 pending=true，实得：${JSON.stringify(resA.json)}`);
  assert.equal(resA.json?.plan?.id, 'BLD-20261212-001', `plan 应携带计划编号，实得：${JSON.stringify(resA.json?.plan)}`);
  assert.equal(resA.json?.plan?.name, '定时发布 2026-12-12', `plan 应携带计划名称，实得：${JSON.stringify(resA.json?.plan)}`);
  assert.ok(resA.json?.plan?.createdAt, `plan 应携带创建时间，实得：${JSON.stringify(resA.json?.plan)}`);

  // 场景 B：同一计划已发布（release.confirmedAt 在账）
  const fB = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' })], seed: f_seedSettings }));
  f_seedScheduledVersion(fB.environment.fs, { id: 'BLD-20261212-001', name: '定时发布 2026-12-12', released: true });
  const resB = await fB.environment.http.request('GET', '/api/scheduled-release/state');

  // 预期 2：pending=false、plan=null（已发布不再提醒）
  assert.equal(resB.status, 200, `提醒状态接口应存在且可用，实得：${resB.status} ${JSON.stringify(resB.json)}`);
  assert.deepEqual(resB.json?.pending, false, `已发布计划应 pending=false，实得：${JSON.stringify(resB.json)}`);
  assert.deepEqual(resB.json?.plan ?? null, null, `已发布计划应 plan=null，实得：${JSON.stringify(resB.json)}`);
});
