import assert from 'node:assert/strict';
import { actionFixture, reply, deferred, plain } from '../lib/action-fixture.mjs';
import { migratedCase, runMigratedCases } from '../lib/migrated-cases.mjs';

const run = { id: 'REL-20260910-009', status: 'draft', target: 'git', stages: [{ key: 'plan', status: 'done' }] };
const config = { remote: 'origin', sourceBranch: 'main', targetBranch: 'main', checkCommand: 'npm test' };
async function fixture(options = {}) {
    return actionFixture({ domain: 'release', state: { project: '/p', newPanel: { type: 'git' }, ...options.state },
        seed(fs, root) { fs.mkdirSync('/tmp/homepage/.git/refs/heads', { recursive: true }); fs.writeFileSync('/tmp/homepage/.git/refs/heads/main', '01'.repeat(20)); const dir = root + '/agent-team-board/runtime/releases/product-runs/PREL-20260915-001'; fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(dir + '/run.json', JSON.stringify({ id: 'PREL-20260915-001', status: 'draft', productId: 'p', frozen: { mainBranch: 'main', mainSha: '01'.repeat(20), devSha: '01'.repeat(20), remote: 'origin', version: '1.0.0', homepage: { repoRoot: '', contentDir: null }, items: [] }, targets: {}, stages: [], history: [], evidence: [] })); }, setup(env) { env.git.run(['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']); env.git.run(['branch', 'dev', env.git.log()[0].hash]); }, components: { collectNewValues: () => config, readHomepageRoot: () => '/tmp/homepage', pToast: () => { }, ...options.components }, routes: {
            ...options.routes,
        } });
}
async function complete(f, pending) { let done = false; pending.finally(() => { done = true; }); for (let n = 0; n < 300 && !done; n++)
    await f.clock.tickAsync(500); assert.ok(done, '实际发布预检应收敛'); return pending; }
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
    await complete(f,f.action.submitNew('precheck'));
    const createdId=f.requests.find(r=>r.path==='/api/release/run').response.json.run.id;assert.equal(f.state.newPanel.precheckRun.id,createdId);
    assert.equal(f.state.detail.run.status, 'draft');
    assert.equal(f.state.detailPhase, 'ready');
    assert.equal(f.state.newPanel.busy, false);
    await f.action.openPlanModal(createdId);
    assert.equal(f.state.planModal.run.id,createdId);
    assert.equal(f.requests.some((r) => /\/start$/.test(r.path)), false, '展示计划仍须等待确认');
    delete f.routes['POST /api/release/run/start'];
    await f.action.actionRun(createdId, 'start');
    assert.equal(f.requests.filter((r) => r.path.endsWith('/start')).length, 1);
  } finally { await f.dispose(); }
});
add('release-ui.test.mjs#U4', 'precheckFailureKeepsDraftAndAllowsRetry', async () => {
  const f = await fixture({routes:{'POST /api/release/run/precheck':{status:503,body:{error:'预检失败（计划核验）：无远端'}}}});
  try {
    await complete(f,f.action.submitNew('precheck'));
    assert.equal(f.state.newPanel.error, '预检失败（计划核验）：无远端');
    assert.equal(f.state.newPanel.busy, false);
    assert.deepEqual(plain(f.state.newPanel.values), config);
    assert.equal(f.requests.some((r) => r.path.endsWith('/start')), false);
    delete f.routes['POST /api/release/run/precheck'];
    await complete(f,f.action.submitNew('precheck'));
    assert.equal(f.state.newPanel.error, null);
  } finally { await f.dispose(); }
});
add('new:release-create-single-flight', 'createSingleFlightReleasesBusyAfterCompletion', async () => {
  const gate = deferred(); const f = await fixture({ routes: { 'POST /api/release/run': { phase:'response', wait:gate.promise } } });
  try {
    const pending = f.action.submitNew('save');
    const repeated = f.action.submitNew('save');
    assert.equal(f.requests.filter((r) => r.path === '/api/release/run').length, 1);
    gate.resolve(); await Promise.all([pending, repeated]);
    assert.equal(f.state.newPanel.busy, false);
  } finally { gate.resolve(); await f.dispose(); }
});
add('product-release-ui.test.mjs#H3', 'productConfigTrimsInputAndPreservesDraftOnFailure', async () => {
  const f = await fixture({ components: { readHomepageRoot: () => ' /tmp/homepage ' }, routes: { 'POST /api/product-release/config': reply({ error: '目录不可用' }, 400) } });
  try {
    const draft = f.state.newPanel; const p = f.action.ensureProduct(); p.configOpen = true;
    await f.action.saveProductConfig();
    assert.deepEqual(f.requests[0].body, { homepageRepoRoot: '/tmp/homepage' });
    assert.equal(p.configError, '目录不可用'); assert.equal(p.configBusy, false); assert.equal(p.configOpen, true);
    assert.equal(f.state.newPanel, draft);
    delete f.routes['POST /api/product-release/config'];
    await f.action.saveProductConfig(); assert.equal(p.configOpen, false); assert.equal(p.configError, null);
    assert.equal(f.state.newPanel, draft);
  } finally { await f.dispose(); }
});
add('product-release-ui.test.mjs#H2', 'productPlanIsReadOnlyUntilExplicitConfirmation', async () => {
  const id = 'PREL-20260915-001'; const f = await fixture({ routes: {
  } });
  try {
    await f.action.openProductPlan(id); assert.equal(f.requests[0].path, '/api/product-release/run/'+id+'/plan');assert.deepEqual(plain(f.state.product.planModal),f.requests[0].response.json.plan);
    assert.equal(f.requests.some((r) => r.method === 'POST'), false);
    await f.action.confirmProductStart(id); assert.equal(f.state.product.planModal, null);
    assert.equal(f.requests.filter((r) => r.path.endsWith('/start')).length, 1);
  } finally { await f.dispose(); }
});
add('release-ui.test.mjs#U5', 'refreshFailureRetainsLastReadableList', async () => {
  const data = { runs: [run] }; const f = await fixture({ state: { data }, routes: { 'GET /api/release/state': reply({ error: '离线' }, 503) } });
  try {
    await f.action.refresh(); assert.equal(f.state.data, data); assert.equal(f.state.phase, 'ready'); assert.equal(f.state.error, '离线');
    delete f.routes['GET /api/release/state']; await f.action.refresh(); assert.equal(f.state.error, null);
  } finally { await f.dispose(); }
});
add('release-ui.test.mjs#U2', 'projectResetCancelsOwnedPollAndDrafts', async () => {
  const f = await fixture({ state: { data: { runs: [{ ...run, status: 'running' }] } } });
  try {
    const baseline=f.clock.countTimers();f.action.schedulePoll(); const timer = f.state.pollTimer;
    assert.ok(timer); assert.equal(f.clock.countTimers(), baseline+1);
    f.action.hardReset('/q'); assert.equal(f.clock.countTimers(), baseline); assert.equal(f.state.project, '/q');
    assert.equal(f.state.newPanel, null); assert.equal(f.state.detail, null); assert.equal(f.state.product, null);
  } finally { await f.dispose(); }
});
await runMigratedCases(cases);
