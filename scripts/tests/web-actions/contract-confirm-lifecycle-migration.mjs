import assert from 'node:assert/strict';
import { actionFixture } from '../lib/action-fixture.mjs';
import { migratedCase, runMigratedCases } from '../lib/migrated-cases.mjs';
const OLD = 'bug-confirm-panel-close-20260923-001.test.mjs';
async function fixture(options = {}) {
    const confirmSide = { open: true, id: 'BUG-20261008-001', seq: 3, busy: false, attr: new Map(), needsReverify: false, ...options.side };
    const f = await actionFixture({ domain: 'confirms', state: { project: '/p', confirms: { busyId: null, detail: new Map() } },
        components: { confirmSide, collectAnalysisAnswers: () => [{ q: 'Q1', text: '按推荐执行' }], readConfirmNote: () => '人工确认',
            refreshConfirms: async () => { }, loadConfirmDetail: async () => { }, poll: async () => { }, ...options.components }, seed(fs, root) { const dir = root + '/agent-team-board/runtime/confirms'; fs.mkdirSync(root + '/agent-team-board/runtime/dispatch/runs/run-1', { recursive: true }); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(dir + '/tasks.json', JSON.stringify({ version: 1, tasks: { 'BUG-20261008-001': { taskId: 'old-task', itemId: 'BUG-20261008-001', status: 'done', result: { ok: true }, startedAt: '2026-10-08T04:00:00Z' } } })); }, setup(env, exports, root) { const data = root + '/agent-team-board', core = exports.core, id = confirmSide.id, type = id.startsWith('BUG') ? 'bug' : 'requirement'; core.createItem(data, { type, title: '确认测试', accept: true }); if (type === 'requirement' || options.kind === 'analyze') {
            const batch = exports['refine-store'].createRefineBatch(data, { projectRoot: root });
            options.batchId = batch.batch.batchId;
            const store = exports['refine-store'];
            const next = store.nextRefineItem(data, batch.batch.batchId, {owner:'分析代理'});
            options.runId = next.runId;
            store.declareRefineHold(data,next.runId,{reason:'等待方案确认',questions:[{id:'Q1',text:'按推荐方案执行？',required:true}]});
            const rec = exports['confirm-store'].confirmOf(data,id);
            options.questionsVersion = rec.questionsVersion;
        }
        else {
            core.writeJsonAtomic(data + '/runtime/confirms/confirms.json', { version: 1, items: { [id]: { itemId: id, kind: 'develop', state: options.reverify ? 'waiting' : 'resolved', batchId: null, runId: 'run-1', title: '确认测试', projectRoot: root, fingerprint: { files: {} }, pendingManual: [], heldPaths: [], events: [] } }, archived: {} });
            const dir = data + '/runtime/dispatch/runs/run-1';
            core.writeJsonAtomic(dir + '/run.json', { runId: 'run-1', itemId: id, phase: 'reported', treeSnapshot: { files: {} } });
        }
        if(options.runningTask)core.writeJsonAtomic(data+'/runtime/confirms/tasks.json',{version:1,tasks:{[id]:{taskId:'active-task',itemId:id,status:'running',startedAt:'2026-10-08T04:00:00Z'}}});
      }, routes: options.routes || {} });
    return Object.assign(f, { confirmSide, batchId: options.batchId, questionsVersion: options.questionsVersion,runId:options.runId });
}
const cases = [], add = (source, name, fn) => cases.push(migratedCase(source, name, fn));
add(`${OLD}#W1`, 'stopPredicateEndsObservationAfterExactlyOneRead', async () => {
  const f = await fixture({runningTask:true});
  try {
    let checks = 0; const pending = f.action.watchConfirmTask('BUG-20261008-001', 2500, () => ++checks >= 2);
    await f.clock.tickAsync(1000); const r = await pending;
    assert.equal(r, null, '停止谓词触发 → 返回 null（交还主轮询接管呈现）');
    assert.equal(f.requests.length, 1, '停止前仅观察一轮，不继续空转');
  } finally { await f.dispose(); }
});
add(`${OLD}#W2`, 'defaultObserverReturnsTerminalTask', async () => {
  const f = await fixture({ routes: {} });
  try {
    const pending = f.action.watchConfirmTask('BUG-20261008-001', 5000); await f.clock.tickAsync(1000); const r = await pending;
    assert.equal(r.status, 'done'); assert.equal(r.result.ok, true);
  } finally { await f.dispose(); }
});
// 页面承接（SC-CONFIRM-02/04/05/10/11/13/14）后仅保留任务观察器内部合同（停止谓词与默认观察器）。
await runMigratedCases(cases);
