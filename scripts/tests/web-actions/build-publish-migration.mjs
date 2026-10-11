import assert from 'node:assert/strict';
import { actionFixture, reply, deferred } from '../lib/action-fixture.mjs';
import { migratedCase, runMigratedCases } from '../lib/migrated-cases.mjs';
async function fixture(options = {}) {
  const v = { id: 'BLD-1', version: 'v1.2.3', status: 'merged', items: [], ...options.version };
  const f = await actionFixture({ domain: 'build', state: { project: '/p/a', selVerId: v.id, step: 'release', data: { versions: [v] }, ...options.state },
    components: { readPublishVersion: () => '1.2.3' }, routes: {
      'POST /api/build-publish/from-build': reply({ run: { id: 'PUB-1' } }),
      'POST /api/build-publish/run/PUB-1/precheck': reply({ run: { precheck: { ok: true, fingerprint: 'fp-seen', checks: [] } } }),
      'GET /api/build-publish/run/PUB-1/plan': reply({ plan: { steps: [{ label: '更新版本计划状态' }] } }),
      'POST /api/build-publish/run/PUB-1/start': reply({ run: { id: 'PUB-1', status: 'succeeded' } }),
      'GET /api/build-publish/state': reply({ runs: [] }),
      'GET /api/build/state': reply({ versions: [v] }), ...options.routes,
    } });
  return f;
}
const cases = [], add = (source, name, fn) => cases.push(migratedCase(source, name, fn));
add('build-publish-20260929-002.test.mjs#E10b', 'mergedVersionChecksThenWaitsForExplicitConfirmation', async () => {
  const f = await fixture(); try {
    f.action.openPublishConfirm('BLD-1'); await f.until(() => f.state.releaseFlow?.phase === 'confirm' && !f.state.releaseFlow.busy);
    assert.equal(f.requests.length, 3); assert.ok(f.requests.every((r) => r.query.project === '/p/a'));
    assert.deepEqual(f.requests[0].body, { bldId: 'BLD-1', version: '1.2.3' });
    assert.equal(f.state.releaseFlow.fingerprint, 'fp-seen'); assert.equal(f.requests.some((r) => r.path.endsWith('/start')), false);
    await f.action.doPublishConfirm(); assert.deepEqual(f.requests.find((r) => r.path.endsWith('/start')).body, { token: 'fp-seen' });
    assert.equal(f.state.releaseFlow, null); assert.equal(f.state.step, 'release');
  } finally { await f.dispose(); }
});
add('build-publish-20260929-002.test.mjs#E10b', 'checkFailureNeverReadsPlanOrStartsAndRetryChecksAgain', async () => {
  const f = await fixture({ routes: { 'POST /api/build-publish/run/PUB-1/precheck': reply({ run: { precheck: { ok: false, checks: [{ ok: false, label: '未通过' }] } } }) } });
  try {
    f.action.openPublishConfirm('BLD-1'); await f.until(() => f.state.releaseFlow?.phase === 'failed-check' && !f.state.releaseFlow.busy);
    assert.equal(f.requests.length, 2); await f.action.doPublishConfirm(); assert.equal(f.requests.length, 2);
    f.action.closePublishFlow(); assert.equal(f.state.releaseFlow, null);
    f.routes['POST /api/build-publish/run/PUB-1/precheck'] = reply({ run: { precheck: { ok: true, fingerprint: 'new-fp' } } });
    f.action.retryPublish(); await f.until(() => f.state.releaseFlow?.phase === 'confirm' && !f.state.releaseFlow.busy);
    assert.equal(f.state.releaseFlow.fingerprint, 'new-fp'); assert.equal(f.requests.some((r) => r.path.endsWith('/start')), false);
  } finally { await f.dispose(); }
});
add('product-release-ui.test.mjs#H1', 'unmergedAndPublishedVersionsNeverCreatePublishRun', async () => {
  for (const version of [{ status: 'draft' }, { release: { published: true } }]) {
    const f = await fixture({ version }); try {
      f.action.openPublishConfirm('BLD-1'); assert.equal(f.requests.length, 0); assert.equal(f.state.releaseFlow, undefined);
      assert.ok(f.events.some((e) => e.name === 'toast' && /仅已合并|仅可查看/.test(e.args[0])));
    } finally { await f.dispose(); }
  }
});
add('bug-20260928-012.test.mjs', 'busyCheckCannotCloseOrCreateDuplicateFlow', async () => {
  const gate = deferred(); const f = await fixture({ routes: { 'POST /api/build-publish/from-build': () => gate.promise } });
  try {
    f.action.openPublishConfirm('BLD-1'); const flow = f.state.releaseFlow;
    f.action.openPublishConfirm('BLD-1'); f.action.closePublishFlow(); await f.action.doPublishCheck();
    assert.equal(f.requests.length, 1); assert.equal(f.state.releaseFlow, flow);
    gate.resolve(reply({ run: { id: 'PUB-1' } })); await f.until(() => !flow.busy); assert.equal(flow.phase, 'confirm');
  } finally { gate.resolve(reply({ run: { id: 'PUB-1' } })); await f.dispose(); }
});
await runMigratedCases(cases);
