import assert from 'node:assert/strict';
import { actionFixture, reply, deferred } from '../lib/action-fixture.mjs';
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
add(`${OLD}#B1`, 'closingDuringRealTaskReadDoesNotPublishLateSuccess', async () => {
  const gate = deferred(); let refresh = 0;
  const f = await fixture({ components: { refreshConfirms: async () => { refresh++; } }, routes: {
    'GET /api/confirms/BUG-20261008-001/task': { phase:'response', wait:gate.promise },
  } });
  try {
    const pending = f.action.confirmContinueAction({ itemId: 'BUG-20261008-001', kind: 'develop', fingerprint: 'fp', files: [] });
    await f.until(() => refresh === 1); await f.clock.tickAsync(1000);
    assert.equal(f.confirmSide.busy, true); assert.equal(f.requests[1].path, '/api/confirms/BUG-20261008-001/task');
    // View 的关闭边界：复位本地面板并推进代号，不中断服务端任务。
    f.confirmSide.open = false; f.confirmSide.busy = false; f.confirmSide.seq++;
    const refreshAtClose = refresh;
    gate.resolve(); await pending;
    assert.equal(f.confirmSide.busy, false, '迟到终态不把 busy 滞留为 true');
    assert.ok(!f.events.some((e) => e.name === 'confirmPanelMsg' && /已确认恢复/.test(e.args[0])));
    assert.ok(!f.events.some((e) => e.name === 'toast' && /已确认恢复/.test(e.args[0])));
    assert.ok(refresh >= refreshAtClose, '任务页卡片的全局刷新保留');
  } finally { gate.resolve(); await f.dispose(); }
});
add(`${OLD}#B2`, 'actualSixtySecondTimeoutReleasesBusyAndMakesRetryPossible', async () => {
  const gate = deferred(); const f = await fixture({ side: { id: 'REQ-20261008-001' }, routes: {
    'POST /api/confirms/REQ-20261008-001/continue': { phase:'response', wait:gate.promise },
  } });
  try {
    const pending = f.action.confirmContinueAction({ itemId: 'REQ-20261008-001', kind: 'analyze', questionsVersion: f.questionsVersion, questions: [{ id: 'Q1', required: true }] });
    await f.until(() => f.requests.length === 2);
    assert.ok(f.requests.every((r) => r.signal), '作答保存与确认均有超时信号');
    await f.clock.tickAsync(59_999); assert.equal(f.confirmSide.busy, true);
    await f.clock.tickAsync(1); await pending;
    assert.ok(f.events.some((e) => e.name === 'confirmPanelMsg' && /确认失败：请求超时（60 秒无响应）（可重试）/.test(e.args[0])));
    assert.equal(f.confirmSide.busy, false);
    assert.equal(f.events.filter((e) => e.name === 'setConfirmButtonsDisabled').at(-1).args[0], false);
  } finally { gate.resolve(); await f.dispose(); }
});
add(`${OLD}#B3`, 'oldDraftCompletionDoesNotReleaseNewPanelBusy', async () => {
  const first = deferred(), second = deferred(); let calls = 0;
  const f = await fixture({kind:'analyze',routes:{'POST /api/confirms/BUG-20261008-001/answer':{phase:'response',wait:first.promise,once:true}}});
  try {
    const old = f.action.confirmDraftAction({ itemId: 'BUG-20261008-001' }); await f.until(() => f.requests.length === 1);
    f.confirmSide.seq++; f.confirmSide.busy = false;
    f.routes['POST /api/confirms/BUG-20261008-001/answer']={phase:'response',wait:second.promise};
    const current = f.action.confirmDraftAction({ itemId: 'BUG-20261008-001' }); await f.until(() => f.requests.length === 2);
    first.resolve(); await old;
    assert.equal(f.confirmSide.busy, true, '旧动作迟到 finally 不复位新面板的 busy');
    assert.equal(f.events.some((e) => e.name === 'confirmPanelMsg'), false);
    second.resolve(); await current; assert.equal(f.confirmSide.busy, false);
    assert.ok(f.events.some((e) => e.name === 'confirmPanelMsg' && /草稿已保存/.test(e.args[0])));
  } finally { first.resolve(); second.resolve(); await f.dispose(); }
});
add('new:confirm-explicit-file-attribution', 'fileAttributionRequiresEveryUndeterminedPathAndSendsOnlyIncludedOnes', async () => {
  const f = await fixture({ reverify:true });
  try {
    const d = { itemId: 'BUG-20261008-001', kind: 'develop', fingerprint: 'seen', files: [{ path: 'a', group: 'undetermined' }, { path: 'b', group: 'undetermined' }] };
    await f.action.confirmContinueAction(d); assert.equal(f.requests.length, 0);
    f.confirmSide.attr.set('a', 'include'); f.confirmSide.attr.set('b', 'exclude'); const pending=f.action.confirmContinueAction(d);await f.clock.tickAsync(2000);await pending;
    assert.deepEqual(f.requests[0].body, { fingerprint: 'seen', note: '人工确认', include: ['a'] });
    assert.equal(f.confirmSide.needsReverify, true); assert.equal(f.confirmSide.busy, false);
  } finally { await f.dispose(); }
});
add('bug-20260920-003.test.mjs', 'analysisSavesAnswersThenConfirmsAndCopiesResumeOnce', async () => {
  let copies = 0; const f = await fixture({ side: { id: 'REQ-20261008-001' }, components: { copyDispatchText: async () => { copies++; return true; } }, routes: {
  } });
  try {
    const d = { itemId: 'REQ-20261008-001', kind: 'analyze', questionsVersion: f.questionsVersion, questions: [{ id: 'Q1', required: true }] };
    await f.action.confirmContinueAction(d);
    await f.until(() => copies === 1);
    assert.deepEqual(f.requests.filter((r) => r.method === 'POST').map((r) => r.path), ['/api/confirms/REQ-20261008-001/answer', '/api/confirms/REQ-20261008-001/continue']);
    assert.equal(f.requests.filter((r) => r.path === '/api/refine/current').length, 1);
    assert.equal(f.requests.at(-1).query.batchId, f.batchId);
    assert.deepEqual(f.requests[1].body, { version: f.questionsVersion });assert.equal(f.exports['refine-store'].getRefineRun('/p/agent-team-board',f.runId).phase,'interrupted','真实确认将原运行加入续跑队列'); assert.equal(copies, 1); assert.equal(f.confirmSide.busy, false);
    f.routes['POST /api/confirms/REQ-20261008-001/continue']={status:409,body:{error:'确认已失效'}};
    await f.action.confirmContinueAction(d); assert.equal(copies, 1, '确认失败不再次复制');
  } finally { await f.dispose(); }
});
await runMigratedCases(cases);
