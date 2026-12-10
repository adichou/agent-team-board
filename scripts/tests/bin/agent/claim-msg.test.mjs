// atb claim 提示与流转一致性（BUG-20260903-004）进程内用例：真实 atb.mjs 经 lite-cmd-node
// 进程内执行（零真实进程），提示文案/实际状态/403 指引全为生产代码产出。承接
// to-do/claim-msg.test.mjs C1/C2/C3。
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';
import { i_seedLedgerItem } from '../../lib/dispatch-world.mjs';

const f_BOARD_ROOT = `${i_PROJECT_ROOT}/agent-team-board`;
const f_statusOf = (f, id) => JSON.parse(f.environment.fs.readTextFile(`${f_BOARD_ROOT}/runtime/status/${id}.json`));
const f_runClaim = async (f, id, by) => {
  const child = liteChildProcess.spawn('atb', ['claim', id, '--by', by], { cwd: i_PROJECT_ROOT, env: i_installedAtbEnv(process.env) });
  let stdout = '', stderr = '';
  child.stdout.on('data', (c) => { stdout += c; });
  child.stderr.on('data', (c) => { stderr += c; });
  const closed = await liteChildProcess.waitForClose(child);
  return { status: closed.code, stdout, stderr };
};

/** 场景：claim 成功提示与实际流转一致——状态 in-progress、可直接实施，无「待对齐」残留措辞。
 * 输入：【文件】accepted 需求；【执行】进程内 atb claim。
 * 预期：- 提示含「状态 in-progress」与「可直接实施」，无对齐措辞
 *       - 状态文件 in-progress + owner=会话名。
 * 单号：BUG-20260903-004（来源 to-do/claim-msg.test.mjs C1）。 */
test('SC-AGENT-01 claim 成功提示与流转一致', async function test_SC_AGENT_01_claim_成功提示与流转一致(t) {
  // 输入：播种 accepted 需求 REQ-20260903-001 后，进程内执行 atb claim --by test-session
  const f = await i_openBoard(t, { seed(fs) { i_seedLedgerItem('/mock/project', { id: 'REQ-20260903-001', title: '提示一致', status: 'accepted' }); } });
  const r = await f_runClaim(f, 'REQ-20260903-001', 'test-session');
  assert.equal(r.status, 0, `claim 应成功：${r.stderr}`);
  assert.match(r.stdout, /状态 in-progress/, '提示应含实际状态');
  assert.match(r.stdout, /可直接实施/, '提示应说明可直接实施');
  assert.ok(!r.stdout.includes('待对齐') && !r.stdout.includes('对齐确认'), '不应残留对齐措辞');
  const st = f_statusOf(f, 'REQ-20260903-001');
  assert.equal(st.status, 'in-progress', '实际状态应为 in-progress');
  assert.equal(st.owner, 'test-session', 'owner 应为会话名');
});

/** 场景：存量 pending-alignment 续认——提示如实反映当前状态，不谎报可直接实施。
 * 输入：【文件】直写 pending-alignment 状态 + legacy owner；【执行】同 owner 续认。
 * 预期：退出 0、提示含 pending-alignment、不含「可直接实施」与对齐措辞。
 * 单号：BUG-20260903-004（来源 to-do/claim-msg.test.mjs C2）。 */
test('SC-AGENT-02 存量续认如实提示状态', async function test_SC_AGENT_02_存量续认如实提示状态(t) {
  // 输入：直写 pending-alignment 状态与 legacy owner，同 owner 进程内续认 atb claim
  const f = await i_openBoard(t, { seed(fs) {
    i_seedLedgerItem('/mock/project', { id: 'REQ-20260903-002', title: '存量续认', status: 'pending-alignment', owner: 'legacy-session' });
  } });
  const r = await f_runClaim(f, 'REQ-20260903-002', 'legacy-session');
  assert.equal(r.status, 0, `续认应成功：${r.stderr}`);
  assert.match(r.stdout, /pending-alignment/, '应如实提示当前状态');
  assert.ok(!r.stdout.includes('可直接实施'), '未人工放行不得提示可直接实施');
  assert.ok(!r.stdout.includes('对齐确认'), '不应引导对齐确认');
});

/** 场景：server 对 accepted→in-progress 的直接状态写回 403，指引走 atb claim（无对齐残留措辞）。
 * 输入：【请求】直调 POST /api/item/<id>/status {to:'in-progress'}。
 * 预期：403 且错误信息含 atb claim 指引、不含对齐措辞。
 * 单号：BUG-20260903-004（来源 to-do/claim-msg.test.mjs C3）。 */
test('SC-AGENT-03 server 403 指引 atb claim', async function test_SC_AGENT_03_server_403_指引_atb_claim(t) {
  // 输入：播种 accepted 需求后直调 POST /api/item/REQ-20260903-003/status 写 in-progress
  const f = await i_openBoard(t, { seed(fs) { i_seedLedgerItem('/mock/project', { id: 'REQ-20260903-003', title: '网页提示', status: 'accepted' }); } });
  const r = await f.environment.http.request('POST', `/api/item/REQ-20260903-003/status?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { to: 'in-progress' });
  assert.equal(r.status, 403, `应 403：${JSON.stringify(r.json)}`);
  const msg = String(r.json.error || '');
  assert.ok(!msg.includes('对齐确认') && !msg.includes('待对齐'), '不应残留对齐措辞');
  assert.match(msg, /atb claim/, '应引导 Agent 走 CLI 认领');
});
