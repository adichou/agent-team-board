import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { actionFixture, reply, deferred } from '../lib/action-fixture.mjs';
import { migratedCase, runMigratedCases } from '../lib/migrated-cases.mjs';
async function fixture(options = {}) {
    const v = { id: 'BLD-20261008-001', version: '1.2.3', status: 'merged', name: '发布版', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], ...options.version };
    const f = await actionFixture({ domain: 'build', state: { project: '/p/a', selVerId: v.id, step: 'release', data: { versions: [v] }, ...options.state },
        seed(fs, root) { for (const file of ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'])
            fs.writeFileSync(root + '/' + file, '# ' + file + '\n'); const dir = root + '/agent-team-board/runtime/builds/versions/' + v.id; fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(dir + '/version.json', JSON.stringify(v)); }, setup(env, exports, root) { const data = root + '/agent-team-board', store = exports['build-store']; env.git.run(['commit', '--only', '-m', 'feat: 发布条目 REQ-20261008-001', '--', 'README.md']); env.git.run(['branch', 'dev', env.git.log()[0].hash]); const hashes = Object.fromEntries(['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'].map(file => [file, crypto.createHash('sha256').update(env.fs.readTextFile(root + '/' + file)).digest('hex')])); if (!v.release?.published) {
            for (const [file, hash] of Object.entries(hashes))
                store.recordDocsReview(data, v.id, { file, hash });
            store.recordDocsCommit(data, v.id, { commitHash: env.git.log()[0].hash, files: hashes, scopeFp: 'test-scope' });
        } }, components: { readPublishVersion: () => '1.2.3' }, routes: { ...options.routes,
        } });
    return f;
}
const cases = [], add = (source, name, fn) => cases.push(migratedCase(source, name, fn));
add('build-publish-20260929-002.test.mjs#E10b', 'mergedVersionChecksThenWaitsForExplicitConfirmation', async () => {
  const f = await fixture(); try {
    f.action.openPublishConfirm('BLD-20261008-001'); await f.until(() => f.state.releaseFlow && !f.state.releaseFlow.busy);assert.equal(f.state.releaseFlow.phase,'confirm',JSON.stringify(f.state.releaseFlow));
    assert.equal(f.requests.length, 3); assert.ok(f.requests.every((r) => r.query.project === '/p/a'));
    assert.deepEqual(f.requests[0].body, { bldId: 'BLD-20261008-001', version: '1.2.3' });
    assert.equal(f.state.releaseFlow.fingerprint, f.requests.find(r=>r.path.endsWith('/plan')).response.json.plan.token); assert.equal(f.requests.some((r) => r.path.endsWith('/start')), false);
    await f.action.doPublishConfirm(); assert.deepEqual(f.requests.find((r) => r.path.endsWith('/start')).body, { token: f.requests.find(r=>r.path.endsWith('/plan')).response.json.plan.token });
    assert.equal(f.state.releaseFlow, null); assert.equal(f.state.step, 'release');
  } finally { await f.dispose(); }
});
add('build-publish-20260929-002.test.mjs#E10b', 'checkFailureNeverReadsPlanOrStartsAndRetryChecksAgain', async () => {
  const f = await fixture();let remove=f.http.injectFault({method:'POST',path:/\/api\/build-publish\/run\/[^/]+\/precheck$/,status:500,body:{error:'检查失败'}});
  try {
    f.action.openPublishConfirm('BLD-20261008-001'); await f.until(() => f.state.releaseFlow?.phase === 'failed-check' && !f.state.releaseFlow.busy);
    assert.equal(f.requests.length, 2); await f.action.doPublishConfirm(); assert.equal(f.requests.length, 2);
    f.action.closePublishFlow(); assert.equal(f.state.releaseFlow, null);
    remove();
    f.action.retryPublish(); await f.until(() => f.state.releaseFlow && !f.state.releaseFlow.busy);assert.equal(f.state.releaseFlow.phase,'confirm',JSON.stringify(f.state.releaseFlow));
    assert.equal(f.state.releaseFlow.fingerprint,f.requests.filter(r=>r.path.endsWith('/plan')).at(-1).response.json.plan.token); assert.equal(f.requests.some((r) => r.path.endsWith('/start')), false);
  } finally { await f.dispose(); }
});
add('product-release-ui.test.mjs#H1', 'unmergedAndPublishedVersionsNeverCreatePublishRun', async () => {
  for (const version of [{ status: 'draft' }, { release: { published: true } }]) {
    const f = await fixture({ version }); try {
      f.action.openPublishConfirm('BLD-20261008-001'); assert.equal(f.requests.length, 0); assert.equal(f.state.releaseFlow, undefined);
      assert.ok(f.events.some((e) => e.name === 'toast' && /仅已合并|仅可查看/.test(e.args[0])));
    } finally { await f.dispose(); }
  }
});
add('bug-20260928-012.test.mjs', 'busyCheckCannotCloseOrCreateDuplicateFlow', async () => {
  const gate = deferred(); const f = await fixture({ routes: { 'POST /api/build-publish/from-build': { phase:'response', wait:gate.promise } } });
  try {
    f.action.openPublishConfirm('BLD-20261008-001'); const flow = f.state.releaseFlow;
    f.action.openPublishConfirm('BLD-20261008-001'); f.action.closePublishFlow(); await f.action.doPublishCheck();
    assert.equal(f.requests.length, 1); assert.equal(f.state.releaseFlow, flow);
    gate.resolve(); await f.until(() => !flow.busy); assert.equal(flow.phase, 'confirm',JSON.stringify(flow));
  } finally { gate.resolve(); await f.dispose(); }
});
await runMigratedCases(cases);
