import assert from 'node:assert/strict';
import { actionFixture, reply, deferred } from '../lib/action-fixture.mjs';
import { migratedCase, runMigratedCases } from '../lib/migrated-cases.mjs';
const OLD = 'bug-confirm-panel-close-20260923-001.test.mjs';
async function fixture(options = {}) {
  const confirmSide = { open: true, id: 'BUG-1', seq: 3, busy: false, attr: new Map(), needsReverify: false, ...options.side };
  const f = await actionFixture({ domain: 'confirms', state: { project: '/p', confirms: { busyId: null, detail: new Map() } },
    components: { confirmSide, collectAnalysisAnswers: () => [{ q: 'Q1', text: '按推荐执行' }], readConfirmNote: () => '人工确认',
      refreshConfirms: async () => {}, loadConfirmDetail: async () => {}, poll: async () => {}, ...options.components }, routes: options.routes || {} });
  return Object.assign(f, { confirmSide });
}
const cases = [], add = (source, name, fn) => cases.push(migratedCase(source, name, fn));
add(`${OLD}#W1`, 'stopPredicateEndsObservationAfterExactlyOneRead', async () => {
  const f = await fixture({ routes: { 'GET /api/confirms/BUG-1/task': reply({ task: { status: 'running' } }) } });
  try {
    let checks = 0; const pending = f.action.watchConfirmTask('BUG-1', 2500, () => ++checks >= 2);
    await f.clock.tickAsync(1000); const r = await pending;
    assert.equal(r, null, '停止谓词触发 → 返回 null（交还主轮询接管呈现）');
    assert.equal(f.requests.length, 1, '停止前仅观察一轮，不继续空转');
  } finally { await f.dispose(); }
});
add(`${OLD}#W2`, 'defaultObserverReturnsTerminalTask', async () => {
  const f = await fixture({ routes: { 'GET /api/confirms/BUG-1/task': reply({ task: { status: 'done', result: { ok: true } } }) } });
  try {
    const pending = f.action.watchConfirmTask('BUG-1', 5000); await f.clock.tickAsync(1000); const r = await pending;
    assert.equal(r.status, 'done'); assert.equal(r.result.ok, true);
  } finally { await f.dispose(); }
});
add(`${OLD}#B1`, 'closingDuringRealTaskReadDoesNotPublishLateSuccess', async () => {
  const gate = deferred(); let refresh = 0;
  const f = await fixture({ components: { refreshConfirms: async () => { refresh++; } }, routes: {
    'POST /api/confirms/BUG-1/continue': reply({ accepted: true, task: { timeoutMs: 1000 } }),
    'GET /api/confirms/BUG-1/task': () => gate.promise,
  } });
  try {
    const pending = f.action.confirmContinueAction({ itemId: 'BUG-1', kind: 'develop', fingerprint: 'fp', files: [] });
    await f.until(() => refresh === 1); await f.clock.tickAsync(1000);
    assert.equal(f.confirmSide.busy, true); assert.equal(f.requests[1].path, '/api/confirms/BUG-1/task');
    // View 的关闭边界：复位本地面板并推进代号，不中断服务端任务。
    f.confirmSide.open = false; f.confirmSide.busy = false; f.confirmSide.seq++;
    const refreshAtClose = refresh;
    gate.resolve(reply({ task: { status: 'done', result: { ok: true, supplementCommits: [] } } })); await pending;
    assert.equal(f.confirmSide.busy, false, '迟到终态不把 busy 滞留为 true');
    assert.ok(!f.events.some((e) => e.name === 'confirmPanelMsg' && /已确认恢复/.test(e.args[0])));
    assert.ok(!f.events.some((e) => e.name === 'toast' && /已确认恢复/.test(e.args[0])));
    assert.ok(refresh >= refreshAtClose, '任务页卡片的全局刷新保留');
  } finally { gate.resolve(reply({ task: null })); await f.dispose(); }
});
add(`${OLD}#B2`, 'actualSixtySecondTimeoutReleasesBusyAndMakesRetryPossible', async () => {
  const gate = deferred(); const f = await fixture({ side: { id: 'REQ-1' }, routes: {
    'POST /api/confirms/REQ-1/answer': reply({ ready: true }),
    'POST /api/confirms/REQ-1/continue': () => gate.promise,
  } });
  try {
    const pending = f.action.confirmContinueAction({ itemId: 'REQ-1', kind: 'analyze', questionsVersion: 'v1', questions: [{ id: 'Q1', required: true }] });
    await f.until(() => f.requests.length === 2);
    assert.ok(f.requests.every((r) => r.signal), '作答保存与确认均有超时信号');
    await f.clock.tickAsync(59_999); assert.equal(f.confirmSide.busy, true);
    await f.clock.tickAsync(1); await pending;
    assert.ok(f.events.some((e) => e.name === 'confirmPanelMsg' && /确认失败：请求超时（60 秒无响应）（可重试）/.test(e.args[0])));
    assert.equal(f.confirmSide.busy, false);
    assert.equal(f.events.filter((e) => e.name === 'setConfirmButtonsDisabled').at(-1).args[0], false);
  } finally { gate.resolve(reply({ ok: true })); await f.dispose(); }
});
add(`${OLD}#B3`, 'oldDraftCompletionDoesNotReleaseNewPanelBusy', async () => {
  const first = deferred(), second = deferred(); let calls = 0;
  const f = await fixture({ routes: { 'POST /api/confirms/BUG-1/answer': () => (++calls === 1 ? first.promise : second.promise) } });
  try {
    const old = f.action.confirmDraftAction({ itemId: 'BUG-1' }); await f.until(() => f.requests.length === 1);
    f.confirmSide.seq++; f.confirmSide.busy = false;
    const current = f.action.confirmDraftAction({ itemId: 'BUG-1' }); await f.until(() => f.requests.length === 2);
    first.resolve(reply({ ready: true })); await old;
    assert.equal(f.confirmSide.busy, true, '旧动作迟到 finally 不复位新面板的 busy');
    assert.equal(f.events.some((e) => e.name === 'confirmPanelMsg'), false);
    second.resolve(reply({ ready: true })); await current; assert.equal(f.confirmSide.busy, false);
    assert.ok(f.events.some((e) => e.name === 'confirmPanelMsg' && /草稿已保存/.test(e.args[0])));
  } finally { first.resolve(reply({ ready: true })); second.resolve(reply({ ready: true })); await f.dispose(); }
});
add('new:confirm-explicit-file-attribution', 'fileAttributionRequiresEveryUndeterminedPathAndSendsOnlyIncludedOnes', async () => {
  const f = await fixture({ routes: { 'POST /api/confirms/BUG-1/continue': reply({ ok: false, reasons: ['内容指纹已变，请重新核验'] }) } });
  try {
    const d = { itemId: 'BUG-1', kind: 'develop', fingerprint: 'seen', files: [{ path: 'a', group: 'undetermined' }, { path: 'b', group: 'undetermined' }] };
    await f.action.confirmContinueAction(d); assert.equal(f.requests.length, 0);
    f.confirmSide.attr.set('a', 'include'); f.confirmSide.attr.set('b', 'exclude'); await f.action.confirmContinueAction(d);
    assert.deepEqual(f.requests[0].body, { fingerprint: 'seen', note: '人工确认', include: ['a'] });
    assert.equal(f.confirmSide.needsReverify, true); assert.equal(f.confirmSide.busy, false);
  } finally { await f.dispose(); }
});
add('bug-20260920-003.test.mjs', 'analysisSavesAnswersThenConfirmsAndCopiesResumeOnce', async () => {
  let copies = 0; const f = await fixture({ side: { id: 'REQ-1' }, components: { fetchAndCopyResumePrompt: () => { copies++; } }, routes: {
    'POST /api/confirms/REQ-1/answer': reply({ ready: true }), 'POST /api/confirms/REQ-1/continue': reply({ ok: true, batchId: 'batch-9' }),
  } });
  try {
    const d = { itemId: 'REQ-1', kind: 'analyze', questionsVersion: 'v1', questions: [{ id: 'Q1', required: true }] };
    await f.action.confirmContinueAction(d);
    assert.deepEqual(f.requests.map((r) => r.path), ['/api/confirms/REQ-1/answer', '/api/confirms/REQ-1/continue']);
    assert.deepEqual(f.requests[1].body, { version: 'v1' }); assert.equal(copies, 1); assert.equal(f.confirmSide.busy, false);
    f.routes['POST /api/confirms/REQ-1/continue'] = reply({ ok: false, reasons: ['未齐备'] });
    await f.action.confirmContinueAction(d); assert.equal(copies, 1, '确认失败不再次复制');
  } finally { await f.dispose(); }
});
await runMigratedCases(cases);
