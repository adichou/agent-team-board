// REQ-20261008-0020261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/tasks-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
async function fixture(options = {}) {
    const calls = { copied: [], refreshed: 0 };
    const f = await actionFixture({ domain: 'tasks', factory: 'createTaskInteractionActions', state: {
            project: '/p', refine: { data: { batch: {}, records: [] }, sig: 'old' }, batchData: { batch: {}, records: [] }, batchSig: 'old',
            summary: {}, translate: {}, global: { open: true, data: { projects: ['old'] } }, ...options.state
        },
        components: { copyDispatchText: async (s) => { calls.copied.push(s); return true; }, uiConfirm: async () => false,
            refreshBatch: async () => { calls.refreshed++; }, refreshRefine: async () => { calls.refreshed++; },
            refreshSummary: async () => { }, refreshTranslate: async () => { }, renderGlobalView: () => { }, ...options.components }, seed(fs, root) { const data = root + '/agent-team-board', terminal = options.state?.batchData?.batch?.status === 'finished'; for (const [id, status, owner] of [['REQ-20261008-001', terminal ? 'in-progress' : 'planned', terminal ? '原代理' : null], ['REQ-20261008-002', 'accepted', null]]) {
            const dir = data + '/data/requirements/' + id;
            fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(dir + '/README.md', '# 任务条目\n## 描述\n测试正文');
            fs.writeFileSync(data + '/runtime/status/' + id + '.json', JSON.stringify({ id, type: 'requirement', status, owner, title: '任务条目', history: [] }));
        } const batchId = 'batch-20261008-001', bd = data + '/runtime/dispatch/batches/' + batchId, rd = data + '/runtime/dispatch/runs/R1'; fs.mkdirSync(bd, { recursive: true }); fs.mkdirSync(rd, { recursive: true }); fs.writeFileSync(bd + '/batch.json', JSON.stringify({ batchId, projectRoot: root, status: terminal ? 'finished' : 'prepared', mode: 'zcode', candidates: [{ id: 'REQ-20261008-001', title: '任务条目' }], retryItems: {}, currentRunId: null, createdAt: '2026-10-08T04:00:00Z' })); fs.writeFileSync(rd + '/run.json', JSON.stringify({ runId: 'R1', itemId: 'REQ-20261008-001', batchId, owner: terminal ? '原代理' : null, phase: terminal ? 'blocked' : 'failed', result: terminal ? 'blocked' : 'failed' })); if (options.inflight) {
            const live = data + '/runtime/dispatch/runs/active';
            fs.mkdirSync(live, { recursive: true });
            fs.writeFileSync(live + '/run.json', JSON.stringify({ runId: 'active', itemId: 'REQ-20261008-001', batchId, owner: '原代理', phase: 'running' }));
        } }, routes: options.routes || {} });
    return Object.assign(f, { calls });
}
/**
 * 场景：结束批次的挂起执行沿原身份续接。
 * 输入：已结束开发批次，R1 被挂起，续接接口返回原身份提示词。
 * 预期：只发送携带 R1 的 continue 请求；保存并复制同一提示词，刷新一次，不重建批次。
 * 单号：REQ-20261008-0020261007-001
 */
async function terminalBlockedUsesContinuationAndDoesNotRecreate() {
  const f = await fixture({ state: { batchData: { batch: { status: 'finished' }, records: [{ runId: 'R1', itemId: 'REQ-20261008-0020261008-001', result: 'blocked' }] } },
    routes: {} });
  try { await f.action.retryRunFromRecord('R1', 'develop'); assert.equal(f.requests.length, 1); assert.deepEqual(f.requests[0].body, { runId: 'R1' });
    const prompt=f.requests[0].response.json.prompt;assert.equal(f.state.batchContinue.prompt,prompt);assert.deepEqual(f.calls.copied,[prompt]);assert.match(prompt,/原认领身份.*原代理/); assert.equal(f.calls.refreshed, 1);
  } finally { await f.dispose(); }
}
/**
 * 场景：续接被拒绝且无回退时不继续写或复制。
 * 输入：已结束批次的挂起记录，接口返回 fallback none 和仍在运行。
 * 预期：仅一次续接请求，不复制或额外写入，反馈接口消息。
 * 单号：REQ-20261008-0020261007-001
 */
async function blockedFallbackNoneDoesNotWriteOrCopyAgain() {
  const f = await fixture({inflight:true,state: { batchData: { batch: { status: 'finished' }, records: [{ runId: 'R1', itemId: 'REQ-20261008-0020261008-001', result: 'blocked' }] } },
    routes: {} });
  try { await f.action.retryRunFromRecord('R1', 'develop'); assert.equal(f.requests.length, 1); assert.equal(f.calls.copied.length, 0);
    assert.ok(f.events.some((e) => e.name === 'toast' && e.args[0] === f.requests[0].response.json.message)); } finally { await f.dispose(); }
}
/**
 * 场景：在途开发重试与结束完善重建使用不同载荷。
 * 输入：开发执行 R1，以及已终止完善执行 R2 对应 REQ-20261008-002。
 * 预期：开发重试携带 runId；完善重建仅携带条目 ids，并复制返回的单项提示词。
 * 单号：REQ-20261008-0020261007-001
 */
async function activeRetryAndTerminalRefineHaveDifferentPayloads() {
  const f = await fixture({ routes: {} });
  try { await f.action.retryRunFromRecord('R1', 'develop'); assert.deepEqual(f.requests[0].body, { runId: 'R1' });
    f.state.refine.data = { batch: { aborted: true }, records: [{ runId: 'R2', itemId: 'REQ-20261008-002' }] };
    await f.action.retryRunFromRecord('R2', 'refine'); assert.deepEqual(f.requests[1].body, { ids: ['REQ-20261008-002'] }); assert.deepEqual(f.calls.copied,[f.requests[1].response.json.prompt]);assert.match(f.calls.copied[0],/refine|完善/);
  } finally { await f.dispose(); }
}
/**
 * 场景：开发终止须经显式危险确认。
 * 输入：同一终止入口分别取消和确认，接口成功。
 * 预期：取消零请求且签名不变；确认写一次、清签名并刷新一次。
 * 单号：REQ-20261008-0020261007-001
 */
async function abortRequiresExplicitConfirmation() {
  const f = await fixture({ routes: {} });
  try { await f.action.abortDevTask(); assert.equal(f.requests.length, 0); assert.equal(f.state.batchSig, 'old'); } finally { await f.dispose(); }
  const yes = await fixture({ components: { uiConfirm: async () => true }, routes: {} });
  try { await yes.action.abortDevTask(); assert.equal(yes.requests.length, 1); assert.equal(yes.state.batchSig, ''); assert.equal(yes.calls.refreshed, 1); } finally { await yes.dispose(); }
}
/**
 * 场景：全局任务读取失败保留旧数据，重试清错误。
 * 输入：已有全局数据，首次返回离线，重试返回空项目列表。
 * 预期：失败保留旧对象并记录错误；重试清错误且释放加载态。
 * 单号：REQ-20261008-0020261007-001
 */
async function globalFailureKeepsPreviousDataAndRetryClearsError() {
  const f = await fixture({ routes: { 'GET /api/batch/global': reply({ error: '离线' }, 503) } });
  try { const old = f.state.global.data; await f.action.refreshGlobal(); assert.equal(f.state.global.data, old); assert.equal(f.state.global.error, '离线');
    delete f.routes['GET /api/batch/global']; await f.action.refreshGlobal(); assert.equal(f.state.global.error, null); assert.equal(f.state.global.loading, false);
  } finally { await f.dispose(); }
}
await runCases([terminalBlockedUsesContinuationAndDoesNotRecreate, blockedFallbackNoneDoesNotWriteOrCopyAgain, activeRetryAndTerminalRefineHaveDifferentPayloads, abortRequiresExplicitConfirmation, globalFailureKeepsPreviousDataAndRetryClearsError]);
