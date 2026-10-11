import assert from 'node:assert/strict';
import { actionFixture, reply, deferred, plain } from '../lib/action-fixture.mjs';
import { migratedCase, runMigratedCases } from '../lib/migrated-cases.mjs';

const run = { id: 'REL-20260910-009', status: 'draft', target: 'git', stages: [{ key: 'plan', status: 'done' }] };
const config = { remote: 'origin', sourceBranch: 'main', targetBranch: 'main', checkCommand: 'npm test' };
async function fixture(options = {}) {
  return actionFixture({ domain: 'release', state: { project: '/p', newPanel: { type: 'git' }, ...options.state },
    components: { collectNewValues: () => config, readHomepageRoot: () => '/tmp/homepage', pToast: () => {}, ...options.components }, routes: {
      'POST /api/release/run': reply({ run }, 201), 'POST /api/release/run/precheck': reply({ run }),
      'GET /api/release/run/REL-20260910-009': reply({ run, logs: {} }),
      'GET /api/release/state': reply({ initialized: true, runs: [] }),
      'GET /api/product-release/state': reply({ initialized: true, runs: [] }),
      ...options.routes,
    } });
}
const cases = [], add = (source, name, fn) => cases.push(migratedCase(source, name, fn));
add('release-ui.test.mjs#U4', 'saveDraftPreservesExactConfiguration', async () => {
  const f = await fixture(); try {
    await f.action.submitNew('save');
    assert.deepEqual(f.requests[0].body, { target: 'git', config });
    assert.equal(f.state.newPanel.busy, false);
    assert.equal(f.requests.some((r) => /precheck|start/.test(r.path)), false);
  } finally { await f.dispose(); }
});
add(['release-ui.test.mjs#U4', 'view-action-boundary-req-20261007-001.test.mjs#releasePrecheck'], 'precheckWaitsForPlanAndNeverStartsAutomatically', async () => {
  const f = await fixture(); try {
    await f.action.submitNew('precheck');
    assert.equal(f.state.newPanel.precheckRun.id, run.id);
    assert.equal(f.state.detail.run.status, 'draft');
    assert.equal(f.state.detailPhase, 'ready');
    assert.equal(f.state.newPanel.busy, false);
    await f.action.openPlanModal(run.id);
    assert.equal(f.state.planModal.run.id, run.id);
    assert.equal(f.requests.some((r) => /\/start$/.test(r.path)), false, '展示计划仍须等待确认');
    f.routes['POST /api/release/run/start'] = reply({ run });
    await f.action.actionRun(run.id, 'start');
    assert.equal(f.requests.filter((r) => r.path.endsWith('/start')).length, 1);
  } finally { await f.dispose(); }
});
add('release-ui.test.mjs#U4', 'precheckFailureKeepsDraftAndAllowsRetry', async () => {
  const f = await fixture({ routes: { 'GET /api/release/run/REL-20260910-009': reply({ run: { ...run, status: 'failed', stages: [{ key: 'plan', label: '计划核验', status: 'failed', error: { message: '无远端' } }] } }) } });
  try {
    await f.action.submitNew('precheck');
    assert.equal(f.state.newPanel.error, '预检失败（计划核验）：无远端');
    assert.equal(f.state.newPanel.busy, false);
    assert.deepEqual(plain(f.state.newPanel.values), config);
    assert.equal(f.requests.some((r) => r.path.endsWith('/start')), false);
    f.routes['GET /api/release/run/REL-20260910-009'] = reply({ run });
    await f.action.submitNew('precheck');
    assert.equal(f.state.newPanel.error, null);
  } finally { await f.dispose(); }
});
add('new:release-create-single-flight', 'createSingleFlightReleasesBusyAfterCompletion', async () => {
  const gate = deferred(); const f = await fixture({ routes: { 'POST /api/release/run': () => gate.promise } });
  try {
    const pending = f.action.submitNew('save');
    const repeated = f.action.submitNew('save');
    assert.equal(f.requests.filter((r) => r.path === '/api/release/run').length, 1);
    gate.resolve(reply({ run }, 201)); await Promise.all([pending, repeated]);
    assert.equal(f.state.newPanel.busy, false);
  } finally { gate.resolve(reply({ run }, 201)); await f.dispose(); }
});
add('product-release-ui.test.mjs#H3', 'productConfigTrimsInputAndPreservesDraftOnFailure', async () => {
  const f = await fixture({ components: { readHomepageRoot: () => ' /tmp/homepage ' }, routes: { 'POST /api/product-release/config': reply({ error: '目录不可用' }, 400) } });
  try {
    const draft = f.state.newPanel; const p = f.action.ensureProduct(); p.configOpen = true;
    await f.action.saveProductConfig();
    assert.deepEqual(f.requests[0].body, { homepageRepoRoot: '/tmp/homepage' });
    assert.equal(p.configError, '目录不可用'); assert.equal(p.configBusy, false); assert.equal(p.configOpen, true);
    assert.equal(f.state.newPanel, draft);
    f.routes['POST /api/product-release/config'] = reply({ ok: true });
    await f.action.saveProductConfig(); assert.equal(p.configOpen, false); assert.equal(p.configError, null);
    assert.equal(f.state.newPanel, draft);
  } finally { await f.dispose(); }
});
add('product-release-ui.test.mjs#H2', 'productPlanIsReadOnlyUntilExplicitConfirmation', async () => {
  const id = 'PREL-20260915-001'; const f = await fixture({ routes: {
    [`GET /api/product-release/run/${id}/plan`]: reply({ plan: { id, steps: ['发布'] } }),
    [`POST /api/product-release/run/${id}/start`]: reply({ run: { id, status: 'running' } }),
  } });
  try {
    await f.action.openProductPlan(id); assert.equal(f.state.product.planModal.id, id);
    assert.equal(f.requests.some((r) => r.method === 'POST'), false);
    await f.action.confirmProductStart(id); assert.equal(f.state.product.planModal, null);
    assert.equal(f.requests.filter((r) => r.path.endsWith('/start')).length, 1);
  } finally { await f.dispose(); }
});
add('release-ui.test.mjs#U5', 'refreshFailureRetainsLastReadableList', async () => {
  const data = { runs: [run] }; const f = await fixture({ state: { data }, routes: { 'GET /api/release/state': reply({ error: '离线' }, 503) } });
  try {
    await f.action.refresh(); assert.equal(f.state.data, data); assert.equal(f.state.phase, 'ready'); assert.equal(f.state.error, '离线');
    f.routes['GET /api/release/state'] = reply({ runs: [] }); await f.action.refresh(); assert.equal(f.state.error, null);
  } finally { await f.dispose(); }
});
add('release-ui.test.mjs#U2', 'projectResetCancelsOwnedPollAndDrafts', async () => {
  const f = await fixture({ state: { data: { runs: [{ ...run, status: 'running' }] } } });
  try {
    f.action.schedulePoll(); const timer = f.state.pollTimer;
    assert.ok(timer); assert.equal(f.clock.countTimers(), 1);
    f.action.hardReset('/q'); assert.equal(f.clock.countTimers(), 0); assert.equal(f.state.project, '/q');
    assert.equal(f.state.newPanel, null); assert.equal(f.state.detail, null); assert.equal(f.state.product, null);
  } finally { await f.dispose(); }
});
await runMigratedCases(cases);
