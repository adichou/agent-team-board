import assert from 'node:assert/strict';
import { actionFixture, reply, deferred } from '../lib/action-fixture.mjs';
import { migratedCase, runMigratedCases } from '../lib/migrated-cases.mjs';

const cases = [], add = (sources, name, run) => cases.push(migratedCase(sources, name, run));
const input = { type: 'req', title: '需求', description: '说明', targetConfirmed: true, attachments: [] };
async function formFixture(options = {}) {
  return actionFixture({ domain: 'items', factory: 'createNewFormActions', state: { project: '/p/a', view: 'status' }, routes: {
    'POST /api/new': reply({ id: 'REQ-1', status: 'submitted' }, 201),
    'POST /api/discussion': reply({ discussion: { id: 'ASK-1' } }, 201),
    ...options.routes,
  }, components: { poll: async () => {}, ...options.components } });
}

add(['req-20260930-006.test.mjs#N7', 'create-accept-ui-20260910-015.test.mjs#U2'], 'targetAndTitleRejectBeforeWrite', async () => {
  const f = await formFixture();
  try {
    await f.action.submit({ ...input, targetConfirmed: false });
    await f.action.submit({ ...input, title: '' });
    assert.equal(f.requests.length, 0);
    assert.deepEqual(f.events.filter((e) => e.name === 'toast').map((e) => e.args[0]), ['目标项目未确认，无法创建', '标题不能为空']);
    assert.equal(f.events.some((e) => e.name === 'setBusy'), false);
  } finally { await f.dispose(); }
});

add(['item-shot-ui.test.mjs#U3', 'create-accept-ui-20260910-015.test.mjs#U2'], 'newItemPayloadAndAcceptedMarker', async () => {
  const f = await formFixture();
  try {
    const attachments = [{ name: 'a.png', base64: 'QUJD' }, { name: 'b.jpg', base64: 'Qg==' }];
    f.routes['GET /api/item/REQ-20990101-999/attachment/probe.png'] = reply({ error: '条目不存在' }, 404);
    await f.action.submit({ ...input, type: 'bug', attachments }, { accept: true });
    const request = f.requests.find((r) => r.path === '/api/new');
    assert.deepEqual(request.body, { type: 'bug', title: '需求', description: '说明', accept: true, attachments: [{ name: 'a.png', dataBase64: 'QUJD' }, { name: 'b.jpg', dataBase64: 'Qg==' }] });
    assert.equal(request.query.project, '/p/a');
    assert.deepEqual(f.events.filter((e) => e.name === 'setBusy').map((e) => e.args[0]), [true, false]);
  } finally { await f.dispose(); }
});

add(['discussion-shot-20260910-028.test.mjs#U2', 'discussion-ui.test.mjs#U6'], 'discussionCreationUsesBackgroundAndRevealsPrompt', async () => {
  const f = await formFixture();
  try {
    await f.action.submit({ ...input, type: 'ask' });
    assert.deepEqual(f.requests[0].body, { title: '需求', background: '说明' });
    assert.equal(f.requests[0].body.attachments, undefined);
    assert.ok(f.events.some((e) => e.name === 'setView' && e.args[0] === 'oncall'));
    assert.ok(f.events.some((e) => e.name === 'revealDiscussion' && e.args[0] === 'ASK-1'));
  } finally { await f.dispose(); }
});

for (const type of ['req', 'ask']) {
  add([`${type === 'ask' ? 'discussion-shot-20260910-028' : 'item-shot-ui'}.test.mjs#${type === 'ask' ? 'U3' : 'U8'}`], `outdatedAttachmentRouteRejects${type}`, async () => {
    const route = type === 'ask' ? '/api/discussion/ASK-20990101-999/attachment/probe.png' : '/api/item/REQ-20990101-999/attachment/probe.png';
    const f = await formFixture({ routes: { [`GET ${route}`]: reply({ error: '未知接口：GET attachment' }, 404) } });
    try {
      await f.action.submit({ ...input, type, attachments: [{ name: 'a.png', base64: 'QUJD' }] });
      assert.equal(f.requests.length, 1);
      assert.equal(f.requests.some((r) => r.method === 'POST'), false);
      assert.equal(f.events.some((e) => e.name === 'closeModal'), false);
      assert.ok(f.events.some((e) => e.name === 'toast' && /atb serve/.test(e.args[0]) && e.args[1] === true));
    } finally { await f.dispose(); }
  });
}

add(['item-shot-ui.test.mjs#U8', 'discussion-shot-20260910-028.test.mjs#U3'], 'attachmentProbeNetworkFailureDoesNotDiscardInput', async () => {
  const f = await formFixture({ routes: { 'GET /api/item/REQ-20990101-999/attachment/probe.png': () => { throw new Error('network down'); } } });
  try {
    await f.action.submit({ ...input, attachments: [{ name: 'c.png', base64: 'QUJD' }] });
    assert.equal(f.requests.filter((r) => r.method === 'POST').length, 1);
    assert.deepEqual(f.requests.at(-1).body.attachments, [{ name: 'c.png', dataBase64: 'QUJD' }]);
    assert.ok(f.events.some((e) => e.name === 'closeModal'));
  } finally { await f.dispose(); }
});

add(['create-accept-ui-20260910-015.test.mjs#U3', 'view-action-boundary-req-20261007-001.test.mjs#newFormProjectIsolation'], 'newFormIsSingleFlightAndProjectBound', async () => {
  const gate = deferred();
  const f = await formFixture({ routes: { 'POST /api/new': () => gate.promise } });
  try {
    const pending = f.action.submit(input);
    await f.action.submit(input);
    assert.equal(f.requests.length, 1);
    // 项目归属是宿主组件的输入；模拟外部项目选择改变，不替换业务实现。
    f.state.project = '/p/b';
    gate.resolve(reply({ id: 'REQ-1' }, 201)); await pending;
    assert.equal(f.requests[0].query.project, '/p/a');
    assert.equal(f.events.some((e) => e.name === 'closeModal'), false);
    assert.deepEqual(f.events.filter((e) => e.name === 'setBusy').map((e) => e.args[0]), [true, false]);
  } finally { await f.dispose(); }
});

add(['item-shot-ui.test.mjs#U3', 'workbench-layout.test.mjs#W7'], 'creationFailureKeepsFormAndCanRetry', async () => {
  const f = await formFixture({ routes: { 'POST /api/new': reply({ error: '写入失败' }, 500) } });
  try {
    await f.action.submit(input);
    assert.equal(f.events.some((e) => e.name === 'closeModal'), false);
    assert.ok(f.events.some((e) => e.name === 'toast' && e.args[0] === '创建失败：写入失败'));
    f.routes['POST /api/new'] = reply({ id: 'REQ-2' }, 201);
    await f.action.submit(input);
    assert.equal(f.requests.length, 2);
    assert.ok(f.events.some((e) => e.name === 'closeModal'));
  } finally { await f.dispose(); }
});

const searchState = () => ({ project: '/p', view: 'status', search: { q: '', seq: 0, res: null, resQ: '', loading: false, error: null },
  drawer: {}, batch: {}, refine: {}, global: {}, banner: { layers: [] } });
async function searchFixture(options = {}) {
  const value = { current: '需求' };
  const f = await actionFixture({ domain: 'board', state: { ...searchState(), ...options.state },
    components: { readSearchQuery: () => value.current, clearSearchInput: () => { value.current = ''; }, ...options.components },
    routes: { 'GET /api/search': reply({ items: ['命中'] }), ...options.routes } });
  return Object.assign(f, { input: value });
}

add('search-module-20260910-009.test.mjs#S6', 'searchLoadingErrorsAndRetryPreserveOldResults', async () => {
  const gate = deferred();
  const f = await searchFixture({ routes: { 'GET /api/search': () => gate.promise } });
  try {
    const old = { items: ['旧结果'] }; f.state.search.res = old; f.state.search.resQ = '旧词';
    const pending = f.action.runSearch();
    assert.equal(f.state.search.loading, true); assert.equal(f.state.search.res, old);
    gate.resolve(reply({ error: '搜索失败' }, 500)); await pending;
    assert.equal(f.state.search.loading, false); assert.equal(f.state.search.error, '搜索失败');
    assert.equal(f.state.search.res, old); assert.equal(f.state.search.resQ, '旧词');
    f.routes['GET /api/search'] = reply({ items: ['新结果'] });
    await f.action.runSearch();
    assert.equal(f.state.search.error, null); assert.equal(f.state.search.resQ, '需求');
    assert.deepEqual(JSON.parse(JSON.stringify(f.state.search.res)), { items: ['新结果'] });
  } finally { await f.dispose(); }
});

add('search-module-20260910-009.test.mjs#S8', 'newerSearchWinsAgainstLateResponse', async () => {
  const old = deferred();
  const f = await searchFixture({ routes: { 'GET /api/search': (request) => request.query.q === '旧词' ? old.promise : reply({ items: ['新结果'] }) } });
  try {
    f.input.current = '旧词'; const pending = f.action.runSearch();
    f.input.current = '新词'; await f.action.runSearch();
    old.resolve(reply({ items: ['迟到旧结果'] })); await pending;
    assert.equal(f.state.search.resQ, '新词');
    assert.deepEqual(JSON.parse(JSON.stringify(f.state.search.res)), { items: ['新结果'] });
  } finally { await f.dispose(); }
});

add('search-module-20260910-009.test.mjs#S8', 'clearSearchInvalidatesPendingResult', async () => {
  const gate = deferred();
  const f = await searchFixture({ routes: { 'GET /api/search': () => gate.promise } });
  try {
    const pending = f.action.runSearch();
    const seq = f.state.search.seq;
    f.action.clearSearch();
    assert.ok(f.state.search.seq > seq);
    gate.resolve(reply({ items: ['迟到结果'] })); await pending;
    assert.equal(f.state.search.q, ''); assert.equal(f.state.search.res, null);
    assert.equal(f.state.search.resQ, ''); assert.equal(f.state.search.error, null);
  } finally { await f.dispose(); }
});

add('batch-search-filter-20260910-009.test.mjs#F1', 'taskSearchDoesNotIssueSearchApi', async () => {
  const f = await searchFixture({ state: { view: 'runs', batchData: { items: [] }, batchSig: '旧签名' } });
  try {
    await f.action.runSearch();
    assert.equal(f.requests.length, 0);
    assert.equal(f.state.batchSig, '');
    assert.ok(f.events.some((e) => e.name === 'renderBatchDrawer'));
  } finally { await f.dispose(); }
});

await runMigratedCases(cases);
