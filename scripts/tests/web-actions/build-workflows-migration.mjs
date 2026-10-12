import assert from 'node:assert/strict';
import { actionFixture, reply, deferred, plain } from '../lib/action-fixture.mjs';
import { migratedCase, runMigratedCases } from '../lib/migrated-cases.mjs';

const OLD = 'build-ui.test.mjs';
const H1 = '01'.repeat(20), H2 = '02'.repeat(20);
const version = { id: 'BLD-20261008-001', name: 'v1.0', version: '1.0.0', status: 'draft', items: [{ itemId: 'REQ-20261008-001', commits: [H1] }] };
async function fixture(extra = {}, components = {}) {
    const versions = [structuredClone(version), { ...structuredClone(version), id: 'BLD-20261008-002', items: [] }];
    const state = { project: '/p/a', data: { initialized: true, isRepo: true, currentBranch: 'main', versions }, selVerId: 'BLD-20261008-001', step: 'plan',
        logBranch: 'dev', logPage: 1, logPageSize: 50, logSearchMode: 'highlight', logQuery: '', logPhase: 'idle', ...extra };
    const f = await actionFixture({ domain: 'build', state, components, seed(fs, root) {
            const data = root + '/agent-team-board';
            for (let n = 1; n <= 4; n++) {
                const id = `REQ-20261008-00${n}`, dir = data + '/data/requirements/' + id;
                fs.mkdirSync(dir, { recursive: true });
                fs.writeFileSync(dir + '/README.md', '# 候选');
                fs.writeFileSync(data + '/runtime/status/' + id + '.json', JSON.stringify({ id, title: '候选' + n, type: 'requirement', status: n === 4 ? 'in-progress' : 'done', updatedAt: `2026-10-08T04:00:0${n}Z`, history: [] }));
            }
            for (const v of state.data.versions) {
                const dir = data + '/runtime/builds/versions/' + v.id;
                fs.mkdirSync(dir, { recursive: true });
                fs.writeFileSync(dir + '/version.json', JSON.stringify({ merge: {}, ...v }));
            }
        }, setup(env) { for (let n = 0; n < 137; n++)
            env.git.run(['commit', '--only', '-m', n < 2 ? 'feat: alice 候选提交 REQ-20261008-002' : 'chore: alice 日志 ' + n, '--', '.gitignore']); env.git.run(['branch', 'dev', env.git.log()[0].hash]); env.git.run(['switch', 'dev']); } });
    return Object.assign(f, { failLog: value => { if (value)
            f.routes['GET /api/build/branch-log'] = { status: 500, body: { error: 'boom' } };
        else
            delete f.routes['GET /api/build/branch-log']; },
        failDelete: value => { if (value)
            f.routes['POST /api/build/version/delete'] = { status: 409, body: { error: '版本合并中' } };
        else
            delete f.routes['POST /api/build/version/delete']; },
        gateCreate: () => { const gate = deferred(); f.routes['POST /api/build/version'] = { phase: 'response', wait: gate.promise }; return gate; } });
}
const cases = [], add = (sources, name, run) => cases.push(migratedCase(sources, name, run));

add([`${OLD}#N7b`, 'bug-build-candidate-occupied-20260914-004.test.mjs#F1', 'bug-build-candidates-done-only-20260913-001.test.mjs#F1'], 'candidateEligibilityAndAllSelection', async () => {
  const f = await fixture();
  try {
    await f.action.openCreatePanel();
    assert.deepEqual(plain(f.state.createPanel.candidates).map((item) => item.itemId), ['REQ-20261008-002', 'REQ-20261008-003']);
    assert.equal(f.state.createPanel.totalDone, 3);
    f.action.pickAll('createPanel', true);
    assert.equal(f.state.createPanel.picked.size, 2);
    assert.ok(f.state.createPanel.picked.has('REQ-20261008-003'), '空提交的 done 条目仍可选择');
    f.action.pickAll('createPanel', false);
    assert.equal(f.state.createPanel.picked.size, 0);
    f.action.pickItem('createPanel', 'REQ-20261008-002', true);
    assert.equal(f.state.createPanel.picked.size, 1);
  } finally { await f.dispose(); }
});

add(['bug-build-candidate-occupied-20260914-004.test.mjs#F2'], 'addCandidatesExcludeEveryVersionOccupancy', async () => {
  const f = await fixture();
  try {
    await f.action.openAddPanel();
    assert.equal(f.state.addPanel.verId, 'BLD-20261008-001');
    assert.deepEqual(plain(f.state.addPanel.candidates).map((item) => item.itemId), ['REQ-20261008-002', 'REQ-20261008-003']);
    f.action.pickAll('addPanel', true);
    await f.action.submitAdd();
    const request = f.requests.find((r) => r.path === '/api/build/version/items');
    assert.deepEqual(request.body, { id: 'BLD-20261008-001', action: 'add', items: [{ itemId: 'REQ-20261008-002', commits: [H1, H2] }, { itemId: 'REQ-20261008-003', commits: [] }] });
  } finally { await f.dispose(); }
});

add(['req-20260927-002.test.mjs#F1', `${OLD}#N7b`], 'creationAssociatesWholeCommitGroup', async () => {
  const f = await fixture();
  try {
    await f.action.openCreatePanel();
    f.action.pickAll('createPanel', true);
    await f.action.submitCreate({ name: '新版本', version: '1.1.0' });
    const request = f.requests.find((r) => r.path === '/api/build/version');
    assert.equal(request.body.name, '新版本');
    assert.equal(request.body.version, '1.1.0');
    assert.deepEqual(request.body.items, [{ itemId: 'REQ-20261008-002', commits: [H1, H2] }, { itemId: 'REQ-20261008-003', commits: [] }]);
    assert.equal(f.state.createPanel, null);
    assert.equal(f.state.selVerId, request.response.json.version.id);
  } finally { await f.dispose(); }
});

add(`${OLD}#N7b`, 'emptySelectionDoesNotCreate', async () => {
  const f = await fixture();
  try {
    await f.action.openCreatePanel();
    await f.action.submitCreate({ name: '空选择', version: '1.1.0' });
    assert.equal(f.state.createPanel.error, '请至少勾选一个条目');
    assert.equal(f.requests.filter((r) => r.method === 'POST').length, 0);
  } finally { await f.dispose(); }
});

add('build-ui.test.mjs#N9c', 'deleteVersionRefreshesSelectionAndEmptyState', async () => {
  const f = await fixture();
  try {
    f.action.openDeleteConfirm('BLD-20261008-001');
    await f.action.doDelete();
    assert.deepEqual(f.requests.find((r) => r.path.endsWith('/delete')).body, { id: 'BLD-20261008-001' });
    assert.equal(f.state.selVerId, 'BLD-20261008-002');
    assert.equal(f.state.data.versions.length, 1);
    assert.equal(f.state.deleteBusy, false);
    f.action.openDeleteConfirm('BLD-20261008-002'); await f.action.doDelete();
    assert.equal(f.state.selVerId, null);
    assert.equal(f.state.data.versions.length, 0);
  } finally { await f.dispose(); }
});

add('build-ui.test.mjs#N9c', 'failedDeletionKeepsVersionAndAllowsRetry', async () => {
  const f = await fixture();
  try {
    f.failDelete(true); f.action.openDeleteConfirm('BLD-20261008-001'); await f.action.doDelete();
    assert.equal(f.state.data.versions.length, 2);
    assert.equal(f.state.deleteBusy, false);
    assert.ok(f.events.some((e) => e.name === 'toast' && e.args[0] === '✕ 删除失败：版本合并中' && e.args[1] === true));
    f.failDelete(false); f.action.openDeleteConfirm('BLD-20261008-001'); await f.action.doDelete();
    assert.equal(f.state.data.versions.length, 1);
  } finally { await f.dispose(); }
});

add('bug-build-merge-click-feedback-20260920-006.test.mjs#M5', 'mergeFeedbackAndDuplicateGuard', async () => {
  const f = await fixture();
  try {
    f.action.openMergeConfirm('BLD-20261008-001');
    await f.action.doMerge();
    assert.deepEqual(f.requests.find((r) => r.path.endsWith('/merge')).body, { id: 'BLD-20261008-001' });
    assert.equal(f.state.mergeBusy, false);
    assert.ok(f.events.some((e) => e.name === 'toast' && e.args[0] === '✓ 已合并入 main（BLD-20261008-001）'),JSON.stringify(f.requests.find(r=>r.path.endsWith('/merge')).response));
    f.state.mergeBusy = true; // 外部组件公布其他合并正在占用，不替换被测方法。
    await f.action.doMerge();
    assert.equal(f.requests.filter((r) => r.path.endsWith('/merge')).length, 1);
    assert.ok(f.events.some((e) => e.name === 'toast' && e.args[0] === '合并中，请勿重复触发'));
  } finally { await f.dispose(); }
});

add('bug-20260929-001.test.mjs', 'publishedVersionRejectsWrites', async () => {
  const locked = { ...structuredClone(version), release: { published: true } };
  const f = await fixture({ data: { versions: [locked] } });
  try {
    f.action.openPlanEdit(); f.action.openAddPanel(); f.action.openAnswerModal('BLD-20261008-001');
    assert.equal(f.state.planEdit, undefined);
    assert.equal(f.state.addPanel, undefined);
    assert.equal(f.state.answer, undefined);
    assert.equal(f.requests.length, 0);
    assert.ok(f.events.every((e) => e.name !== 'toast' || /仅可查看/.test(e.args[0])));
  } finally { await f.dispose(); }
});

add(`${OLD}#N7e`, 'logPagingFailureKeepsLoadedDataAndRetriesTarget', async () => {
  const f = await fixture();
  try {
    await f.action.loadLog(1);
    assert.deepEqual(f.requests[0].query, { branch: 'dev', limit: '50', offset: '0', project: '/p/a' });
    await f.action.gotoLogPage(3); await f.until(() => f.state.logPhase === 'idle' && f.state.logPage === 3);
    assert.equal(f.state.branchLog.commits.length, 37);
    const old = f.state.branchLog;
    f.failLog(true); await f.action.gotoLogPage(2); await f.until(() => !!f.state.logError);
    assert.equal(f.state.branchLog, old);
    assert.equal(f.state.logPage, 3);
    assert.equal(f.state.logRetryTarget, 2);
    assert.equal(f.state.logPhase, 'idle');
    assert.equal(f.state.logError, 'boom');
    f.failLog(false); await f.action.retryLogPage(); await f.until(() => !f.state.logError && f.state.logPhase === 'idle');
    assert.equal(f.state.logPage, 2);
    assert.equal(f.state.branchLog.offset, 50);
    assert.equal(f.state.logRetryTarget, null);
  } finally { await f.dispose(); }
});

add(`${OLD}#N7g`, 'searchModesPreserveQueryAndPagination', async () => {
  const f = await fixture({ logQueryInput: 'alice' });
  try {
    await f.action.submitLogSearch();
    assert.equal(f.requests.at(-1).query.q, 'alice');
    assert.equal(f.requests.at(-1).query.mode, 'highlight');
    await f.action.setLogSearchMode('filter');
    assert.equal(f.requests.at(-1).query.q, 'alice');
    assert.equal(f.requests.at(-1).query.mode, 'filter');
    await f.action.gotoLogPage(2); await f.until(() => f.state.logPhase === 'idle');
    assert.equal(f.requests.at(-1).query.offset, '50');
    assert.equal(f.requests.at(-1).query.q, 'alice');
    await f.action.clearLogSearch();
    assert.equal(f.requests.at(-1).query.q, undefined);
    assert.equal(f.state.logQuery, '');
  } finally { await f.dispose(); }
});

add([`${OLD}#N7e`, `${OLD}#N7g`], 'branchChangeResetsSearchButPreservesMode', async () => {
  const f = await fixture({ logQuery: 'bob', logQueryInput: 'bob', logPage: 3, logSearchMode: 'filter', logSelected: H1 });
  try {
    await f.action.selectBranch('main');
    assert.equal(f.state.logQuery, '');
    assert.equal(f.state.logQueryInput, '');
    assert.equal(f.state.logSelected, null);
    assert.equal(f.state.logSearchMode, 'filter');
    assert.equal(f.requests.at(-1).query.branch, 'main');
    assert.equal(f.requests.at(-1).query.offset, '0');
  } finally { await f.dispose(); }
});

add('new:build-create-single-flight', 'creationIsSingleFlight', async () => {
  const f = await fixture();
  let gate, first, second;
  try {
    await f.action.openCreatePanel();
    f.action.pickItem('createPanel', 'REQ-20261008-002', true);
    gate = f.gateCreate();
    first = f.action.submitCreate({ name: '只创建一次', version: '1.1.0' });
    second = f.action.submitCreate({ name: '不应覆盖', version: '2.0.0' });
    assert.equal(f.requests.filter((r) => r.path === '/api/build/version').length, 1, '在途重复意图不得创建第二个版本');
    assert.equal(f.state.createPanel.name, '只创建一次');
  } finally {
    gate?.resolve();
    await Promise.allSettled([first, second]);
    await f.dispose();
  }
});

await runMigratedCases(cases);
