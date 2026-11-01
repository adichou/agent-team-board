import assert from 'node:assert/strict';
import { actionFixture, reply } from '../lib/action-fixture.mjs';
import { migratedCase, runMigratedCases } from '../lib/migrated-cases.mjs';
const activity = { id: 'act-1', revision: 1, title: '演示视频', status: 'draft', contentDraft: '' };
const board = (item = activity) => ({ initialized: true, channels: [], experiments: [], activities: [item] });
async function fixture(options = {}) {
    return actionFixture({ domain: 'marketing', state: { project: '/p', board: board(), effectPhase: 'idle', boardPhase: 'ready', ...options.state },
        seed(fs, root) { const dir = root + '/agent-team-board/runtime/marketing'; fs.mkdirSync(dir + '/activities', { recursive: true }); fs.mkdirSync(dir + '/channels', { recursive: true }); fs.writeFileSync(dir + '/profile.json', JSON.stringify({ schemaVersion: 1, revision: 1, positioning: {}, evidence: [], currentPricing: null })); fs.writeFileSync(dir + '/channels/chan-1.json', JSON.stringify({ id: 'chan-1', revision: 1, name: '测试渠道' })); fs.writeFileSync(dir + '/activities/act-1.json', JSON.stringify({ ...activity, channelId: 'chan-1', contentDraft: '正式文案', revision: options.conflict ? 7 : 1 })); }, setup(env,exports,root){if(options.observation)exports['marketing-store'].recordObservation(root+'/agent-team-board',{data:{metricKey:'subsNew',value:2,dateStart:'2026-09-01',dateEnd:'2026-09-07',source:'手工记录',timezone:'UTC+8'}});},components: options.components || {}, routes: { ...options.routes } });
}
const cases = [], add = (source, name, fn) => cases.push(migratedCase(source, name, fn));
add('marketing-board-ui.test.mjs#W4', 'activityTransitionValidatesAndDoesNotSendContent', async () => {
  const f = await fixture();
  try {
    f.action.openDrawer('act-1'); assert.equal(await f.action.drawerTransition('pending'), false);
    assert.equal(f.requests.length, 0); assert.match(f.state.drawer.fieldErrors.contentDraft, /内容|草稿/);
    f.state.drawer.draft.contentDraft = '正式文案'; await f.action.drawerTransition('pending');
    const pending = f.requests[0]; assert.equal(pending.body.to, 'pending');
    assert.equal('contentDraft' in pending.body, false); assert.equal('contentDraft' in pending.body.payload, false);
    await f.action.drawerTransition('published'); assert.equal(f.requests.length, 1); assert.match(f.state.drawer.fieldErrors.publishedAt, /发布时间/);
    f.state.drawer.draft.publishedAt = '2026-09-10T09:30'; await f.action.drawerTransition('published'); assert.equal(f.requests.length, 1);
    f.state.drawer.draft.publishUrl = 'https://x.com/p1'; await f.action.drawerTransition('published');
    assert.equal(f.requests[1].body.payload.publishedAt, '2026-09-10T09:30'); assert.equal(f.requests[1].body.payload.publishUrl, 'https://x.com/p1');
  } finally { await f.dispose(); }
});
add('marketing-board-ui.test.mjs#W8', 'activityConflictReloadsBaselineWithoutOverwritingDraft', async () => {
  const f = await fixture({conflict:true});
  try {
    f.action.openDrawer('act-1'); f.state.drawer.draft.title = '本地草稿'; f.action.drawerMarkDirty(); const draft = f.state.drawer.draft;
    assert.equal(await f.action.saveDrawerNow(), false); assert.equal(f.state.drawer.conflict, true); assert.equal(f.state.drawer.saving, false);assert.equal(f.requests[0].serverResponse.status,409,'实际修订冲突由存储规则产生');
    await f.action.drawerReload(); assert.equal(f.state.drawer.baseRevision, 7); assert.equal(f.state.drawer.draft, draft);
    assert.equal(f.state.drawer.draft.title, '本地草稿'); assert.equal(f.state.drawer.dirty, true); assert.equal(f.state.drawer.conflict, false);
  } finally { await f.dispose(); }
});
add('marketing-metrics-ui.test.mjs#U3', 'observationValidationAndRevisionRetryKeepInputs', async () => {
  const f = await fixture({observation:true});
  try {
    const m = f.action.blankObservationModal(); f.state.modal = m;
    Object.assign(m, { metricKey: 'subsNew', value: '-1', dateStart: '2026-09-01', dateEnd: '2026-09-07' });
    await f.action.submitObservationModal(); assert.equal(f.requests.length, 0); assert.match(m.fieldErrors.value, /负|数字|不小于/);
    m.value = '3'; m.dateEnd = '2026-09-32'; await f.action.submitObservationModal(); assert.equal(f.requests.length, 0);
    m.dateEnd = '2026-09-07'; await f.action.submitObservationModal();
    assert.equal(f.requests[0].body.data.metricKey, 'subsNew'); assert.equal(f.requests[0].body.data.value, 3); assert.equal(f.requests[0].body.data.dateStart, '2026-09-01');
    assert.equal(f.state.modal, m); assert.equal(m.saving, false); assert.match(m.fieldErrors.reason, /修改理由/);
    m.value = '5'; m.reason = '重新统计'; delete f.routes['POST /api/marketing/observation'];
    await f.action.submitObservationModal(); assert.equal(f.requests.filter((r) => r.method === 'POST').length, 2); assert.equal(f.state.modal, null);assert.equal(f.requests.filter(r=>r.path==='/api/marketing/observation').at(-1).response.json.revised,true);assert.equal(f.requests.filter(r=>r.path==='/api/marketing/observation').at(-1).response.json.observation.revision,2,'真实观察记录完成修订');
  } finally { await f.dispose(); }
});
add('marketing-metrics-ui.test.mjs#U6', 'effectQueryPreservesEveryFilterAndProject', async () => {
  const f = await fixture({ state: { effFrom: '2026-09-01', effTo: '2026-09-07', effChan: 'c1', effExp: 'e1' } });
  try {
    await f.action.refreshEffect(); assert.deepEqual(f.requests[0].query, { from: '2026-09-01', to: '2026-09-07', channel: 'c1', experiment: 'e1', project: '/p' });
    assert.equal(f.state.effectPhase, 'ready');
  } finally { await f.dispose(); }
});
add('marketing-growth-ui.test.mjs#U2', 'aiRegistrationCopiesPromptAndNeverExecutesIt', async () => {
  const copied = []; const f = await fixture({ components: { copyTextGrowth: (text, label) => copied.push({ text, label }) }, routes: {
  } });
  try {
    f.action.openAiPanel('positioning'); await f.until(() => f.state.aiPanel.inputsPhase === 'ready');
    assert.deepEqual(f.requests[0].query, { type: 'positioning', project: '/p' });
    await f.action.aiCopyPrompt(); assert.deepEqual(f.requests.find((r) => r.method === 'POST').body, { type: 'positioning' });
    assert.equal(copied.length, 1); assert.match(copied[0].text, /project-growth/); assert.match(copied[0].text, /growth receipt/);
    assert.equal(f.state.aiPanel.created.status, 'waiting'); assert.equal(f.requests.some((r) => /\/cli\//.test(r.path)), false);
    await f.action.aiCopyPrompt(); assert.equal(copied.length, 2); assert.equal(f.requests.filter((r) => r.method === 'POST').length, 1, '重复制不登记第二个任务');
  } finally { await f.clock.tickAsync(0); await f.dispose(); }
});
await runMigratedCases(cases);
