// 派发 API 独有残余（REQ-20260906-003 / BUG-20260906-008 / REQ-20260907-007）：
// resume-item 拒绝矩阵 + 一键派单端点移除——直调 API 面，页侧流程已由 SC-DISPATCH 系列覆盖。
// T5（SIGTERM 关停）/T6（Electron 壳）为进程生命周期域，显式非目标。
// 承接 to-do/dispatch-api.test.mjs T4b 拒绝矩阵 + T7。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';
import { i_seedLedgerItem } from '../../lib/dispatch-world.mjs';

const f_P = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;

/** 场景：T4b 独有——resume-item 拒绝矩阵——空请求体 400、不存在 runId ok:false + 错误口径。
 * 单号：BUG-20260906-008（来源 dispatch-api.test.mjs T4b 独有段；主流程由 SC-DISPATCH-07/24 覆盖）。 */
test('resume-item 拒绝矩阵：空体 400 / 缺失 runId ok:false', async function test_resume_item_拒绝矩阵_空体_400_缺失_runId_ok_false(t) {
// 输入：打开看板后直调 POST resume-item（空体与不存在 runId）
  const f = await i_openBoard(t, {});
  const post = (body) => f.environment.http.request('POST', `/api/dispatch/codex/resume-item?${f_P}`, body);
  const empty = await post({});
  assert.equal(empty.status, 400, `空请求体必须 400：${JSON.stringify(empty.json)}`);
  const missing = await post({ runId: 'run-not-exist' });
  assert.equal(missing.status, 200, '调度层语义 ok:false 不改 HTTP 状态');
  assert.equal(missing.json.ok, false, '缺失 runId 应 ok:false');
  assert.match(missing.json.error, /执行不存在/, '错误口径应指明执行不存在');
});

/** 场景：T7 一键派单端点已移除——POST /api/dispatch/codex/item 一律 404，不产生执行记录、不改条目状态。
 * 单号：REQ-20260907-007（来源 dispatch-api.test.mjs T7）。 */
test('一键派单端点移除 404', async function test_一键派单端点移除_404(t) {
// 输入：播种 accepted 条目后直调已移除的 POST /api/dispatch/codex/item 矩阵
  const f = await i_openBoard(t, { seed(fs) { i_seedLedgerItem('/mock/project', { id: 'REQ-20260901-001', title: '只能批量开发', status: 'accepted' }); } });
  for (const body of [{ id: 'REQ-20260901-001' }, { id: '../../../etc/passwd' }, { id: 'REQ-19990101-999' }]) {
    const r = await f.environment.http.request('POST', `/api/dispatch/codex/item?${f_P}`, body);
    assert.equal(r.status, 404, `端点已移除应 404：${JSON.stringify(r.json)}`);
    assert.match(r.json.error, /未知接口/, '应是未注册路径 404 语义');
  }
  const runs = await f.environment.http.request('GET', `/api/dispatch/runs?${f_P}`);
  assert.equal((runs.json.items || []).length, 0, '不得创建任何执行记录');
});
