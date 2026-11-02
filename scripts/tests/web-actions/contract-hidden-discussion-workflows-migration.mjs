import assert from 'node:assert/strict';
import { actionFixture, reply, deferred, plain } from '../lib/action-fixture.mjs';
import { migratedCase, runMigratedCases } from '../lib/migrated-cases.mjs';

const id = 'ASK-20990909-001';
const detail = { id, status: 'discussing', phase: 'drafts', title: '讨论', drafts: [] };
const draft = { id: 'D1', type: 'requirement', title: '原题', description: '原说明', acceptance: '验收' };
async function fixture(options = {}) {
    return actionFixture({ domain: 'discussion', state: { project: '/p', selectedId: id, detail, q: '', filter: 'discussing',
            draftEdits: {}, createResults: {}, ...options.state }, failWrite: options.failWrite, seed(fs, root) { const dir = root + '/agent-team-board/runtime/oncall/tickets/' + id; fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(dir + '/ticket.json', JSON.stringify({ version: 1, id, title: '讨论', status: 'discussing', created: {}, rounds: [], history: [] })); fs.writeFileSync(dir + '/question.md', '背景'); fs.writeFileSync(dir + '/minutes.md', '保留纪要'); fs.writeFileSync(dir + '/candidates.json', JSON.stringify({ discussionId: id, items: [draft, { ...draft, id: 'D2' }] })); fs.writeFileSync(dir + '/PUBLISH.json', JSON.stringify({ discussionId: id })); }, components: { detailEditing: () => false, ...options.components }, routes: { ...options.routes,
        } });
}
const cases = [], add = (source, name, fn) => cases.push(migratedCase(source, name, fn));
add('discussion-ui.test.mjs#U5', 'draftOverridesPreserveFieldsAndSkipUnselectedOrInvalid', async () => {
  const f = await fixture({ state: { draftEdits: { [`${id}/D1`]: { title: ' 改题 ', description: '修改说明', repro: '复现', actual: '实际', expected: '预期', acceptance: '改验收' }, [`${id}/D2`]: { selected: false } } }, routes: {
  } });
  try {
    f.action.doCreate([draft, { ...draft, id: 'D2' }, { ...draft, id: 'D3', title: '' }]);
    await f.until(() => f.state.creating === false);
    assert.deepEqual(f.requests.find((r) => r.method === 'POST').body, { items: [{ id: 'D1', type: 'requirement', title: '改题', description: '修改说明', repro: '复现', actual: '实际', expected: '预期', acceptance: '改验收' }] });
    assert.equal(f.state.tab, 'actions'); assert.equal(f.state.createResults[`${id}/D1`].itemId, f.requests.find(r=>r.method==='POST').response.json.results[0].itemId);
    assert.ok(f.events.some((e) => e.name === 'toast' && /必填字段/.test(e.args[0])));
  } finally { await f.dispose(); }
});
add('discussion-ui.test.mjs#U5', 'emptySelectionAndInvalidDraftNeverWrite', async () => {
  const f = await fixture({ state: { draftEdits: { [`${id}/D1`]: { selected: false } } } });
  try {
    f.action.doCreate([draft]); assert.equal(f.requests.length, 0);
    assert.ok(f.events.some((e) => e.name === 'toast' && /请先勾选/.test(e.args[0])));
    f.state.draftEdits = {}; f.action.doCreate([{ ...draft, description: '' }]); assert.equal(f.requests.length, 0);
    assert.ok(f.events.some((e) => e.name === 'toast' && /必填/.test(e.args[0])));
  } finally { await f.dispose(); }
});
add('discussion-ui.test.mjs#U5', 'partialCreateRetriesOnlyFailedDraftAndSingleFlight', async () => {
  let failSecond=true;const gate = deferred(); const f = await fixture({failWrite:path=>failSecond&&path.includes('/status/REQ-20261008-002'), routes: { [`POST /api/discussion/${id}/create-items`]: { phase:'response', wait:gate.promise } } });
  try {
    f.action.doCreate([draft, { ...draft, id: 'D2' }]); f.action.doCreate([draft]);
    assert.equal(f.requests.length, 1);
    gate.resolve();
    await f.until(() => f.state.creating === false);
    assert.equal(f.state.createResults[`${id}/D1`].ok, true,JSON.stringify(f.state.createResults)); assert.equal(f.state.createResults[`${id}/D2`].ok, false);
    assert.ok(f.events.some((e) => e.name === 'toast' && /成功 1 条，失败 1 条/.test(e.args[0])));
    failSecond=false;delete f.routes[`POST /api/discussion/${id}/create-items`];
    f.action.doCreate([{ ...draft, id: 'D2' }]); await f.until(() => f.state.creating === false);
    assert.deepEqual(f.requests.filter((r) => r.method === 'POST')[1].body.items.map((r) => r.id), ['D2']);
  } finally { gate.resolve(); await f.dispose(); }
});
add('discussion-tabs-20260909-012.test.mjs#T7', 'organizeOnlyOpensPromptAndDoesNotTerminateDiscussion', async () => {
  const f = await fixture(); try {
    f.action.doOrganize(); assert.equal(f.state.prompt.kind, 'organize'); assert.equal(f.state.detail.status, 'discussing');
    assert.equal(f.requests.length, 0);
    assert.ok(f.events.some((e) => e.name === 'toast' && /整理不终止讨论/.test(e.args[0])));
  } finally { await f.dispose(); }
});
add('discussion-ui.test.mjs#U3', 'archiveResumeFollowsFilterAndKeepsPublishedOutcomes', async () => {
  const archived = { ...detail, status: 'archived', outcome: { minutes: '保留纪要' } };
  const f = await fixture({ routes: {} });
  try {
    delete f.routes[`GET /api/discussion/${id}`];
    f.action.doArchiveToggle(); await f.until(() => f.state.filter === 'archived');
    assert.equal(f.state.detail.outcome.minutes, '保留纪要'); assert.ok(f.events.some((e) => e.name === 'emitState'));
    await f.until(() => f.requests.some((r) => r.path === `/api/discussion/${id}`));
    await f.clock.tickAsync(0);
    delete f.routes[`GET /api/discussion/${id}`];
    f.action.doArchiveToggle(); await f.until(() => f.state.filter === 'discussing');
    assert.equal(f.state.detail.outcome.minutes, '保留纪要');
  } finally { await f.clock.tickAsync(0); await f.dispose(); }
});
add('discussion-ui.test.mjs#U4', 'rereadRefreshesDetailAndRequestFailureIsRetryable', async () => {
  const f = await fixture({ routes: { [`POST /api/discussion/${id}/reread`]: reply({ error: '读取失败' }, 500) } });
  try {
    f.action.doReread(); await f.until(() => f.events.some((e) => e.name === 'toast'));
    assert.equal(f.state.detail, detail); assert.equal(f.requests.length, 1);
    delete f.routes[`POST /api/discussion/${id}/reread`];
    f.action.doReread(); await f.until(() => f.requests.some((r) => r.method === 'GET'));
    await f.until(() => f.state.reading === false);
  } finally { await f.dispose(); }
});
add('oncall-view-lean.test.mjs', 'editingRefreshesOnlyListAndDefersDetail', async () => {
  const f = await fixture({components:{detailEditing:()=>true}});
  try {
    await f.action.poll('/p', true); assert.equal(f.state.pendingRefresh, true);
    assert.equal(f.requests.length, 1); assert.ok(f.events.some((e) => e.name === 'renderList'));
    assert.equal(f.events.some((e) => e.name === 'renderDetail'), false);
  } finally { await f.dispose(); }
});
add('new:discussion-stale-detail', 'lateDetailCannotReplaceAnotherSelection', async () => {
  const gate = deferred(); const f = await fixture({ routes: { [`GET /api/discussion/${id}`]: { phase:'response', wait:gate.promise } } });
  try {
    const pending = f.action.refreshDetail(); f.state.selectedId = 'ASK-other'; f.state.detail = { id: 'ASK-other' };
    gate.resolve(); await pending; assert.equal(f.state.detail.id, 'ASK-other');
  } finally { gate.resolve(); await f.dispose(); }
});
add('search-module-20260910-009.test.mjs', 'searchReportsTotalAndCurrentFilterWithoutNetwork', async () => {
  const f = await fixture({ state: { board: { discussions: [detail, { ...detail, id: 'ASK-2', status: 'archived' }, { ...detail, id: 'ASK-3', title: '其他' }] } } });
  try {
    f.action.setQuery('  讨论  '); assert.deepEqual(plain(f.action.searchStats()), { q: '讨论', matched: 2, visible: 1, total: 3 });
    assert.equal(f.requests.length, 0);
  } finally { await f.dispose(); }
});
await runMigratedCases(cases);
