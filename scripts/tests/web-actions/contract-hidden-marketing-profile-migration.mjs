import assert from 'node:assert/strict';
import { actionFixture, reply, deferred, plain } from '../lib/action-fixture.mjs';
import { statePayload } from '../lib/marketing-profile-data.mjs';
import { migratedCase, runMigratedCases } from '../lib/migrated-cases.mjs';

const OLD = 'marketing-ui.test.mjs';
const profile = (revision = 2) => statePayload({ profile: { revision } });
async function fixture(extra = {}) {
    const { empty = false, ...stateOver } = extra;
    const state = { project: '/p', phase: 'ready', data: profile(), baseRevision: 2,
        versionSel: 'v1', tab: 'overview', draft: { positioning: structuredClone(profile().profile.positioning), evidence: structuredClone(profile().profile.evidence) },
        priceDraft: { model: 'free', currency: '', cycle: '', packages: [{ name: '', benefits: '', price: '' }] },
        dirty: false, priceDirty: false, boardPhase: 'idle', effectPhase: 'idle', ...stateOver };
    const f = await actionFixture({ domain: 'marketing', state, seed(fs, root) {
            fs.writeFileSync(root + '/README.md', '# 测试产品\n\nREADME 草稿简介\n');
            if (empty)
                return;
            const data = profile(), dir = root + '/agent-team-board/runtime/marketing';
            fs.mkdirSync(dir + '/pricing', { recursive: true });
            fs.writeFileSync(dir + '/profile.json', JSON.stringify({ schemaVersion: 1, ...data.profile }));
            for (const version of data.versions)
                fs.writeFileSync(dir + '/pricing/' + version.version + '.json', JSON.stringify(version));
        } });
    return Object.assign(f, { saves: () => f.requests.filter((r) => r.path === '/api/marketing/profile'),
        fail: (status, body) => { f.routes['POST /api/marketing/profile'] = { status, body }; },
        recover: () => { delete f.routes['POST /api/marketing/profile']; },
        setServer: (next) => { const store = f.exports['marketing-store'], data = '/p/agent-team-board'; let live = store.readState(data); while (live.profile.revision < next.profile.revision) {
            store.saveProfile(data, { revision: live.profile.revision, positioning: next.profile.positioning, evidence: next.profile.evidence });
            live = store.readState(data);
        } },
        gateSave: () => { const gate = deferred(); f.routes['POST /api/marketing/profile'] = { phase: 'response', wait: gate.promise }; return gate; },
    });
}
const cases = [];
const add = (ids, name, run) => cases.push(migratedCase((Array.isArray(ids) ? ids : [ids]).map((id) => `${OLD}#${id}`), name, run));

add('U3', 'initializeOnlyAfterExplicitIntent', async () => {
  const f = await fixture({empty:true});
  try {
    await f.action.refresh();
    assert.equal(f.state.phase, 'empty');
    assert.equal(f.requests.some((r) => r.path.endsWith('/init')), false, '读取不会自动初始化');
    await f.action.doInit();
    assert.equal(f.requests.filter((r) => r.path.endsWith('/init')).length, 1);
    assert.equal(f.state.phase, 'ready');
    assert.equal(f.state.draft.positioning.intro, 'README 草稿简介');
    assert.equal(f.state.draftFromReadme, true);
    assert.equal(f.state.baseRevision, 1);
  } finally { await f.dispose(); }
});

add('U4', 'savePositioningClearsDirtyAndRecordsTime', async () => {
  const f = await fixture();
  try {
    f.action.updatePositioning({ intro: '新简介' });
    assert.equal(f.exports.marketing.hasUnsaved({ state: f.state }), true);
    assert.equal(await f.action.saveNow(), true);
    assert.equal(f.saves()[0].body.positioning.intro, '新简介');
    assert.equal(f.saves()[0].body.revision, 2);
    assert.equal(f.state.dirty, false);
    assert.equal(f.exports.marketing.hasUnsaved({ state: f.state }), false);
    assert.equal(f.state.savedAt, '2026-10-08T04:00:00.000Z');
  } finally { await f.dispose(); }
});

add('U4', 'conflictAndReloadKeepLocalDraft', async () => {
  const f = await fixture();
  try {
    f.action.updatePositioning({ intro: '冲突版简介' });
    const draft = f.state.draft;
    f.setServer(profile(7));
    assert.equal(await f.action.saveNow(), false);
    assert.equal(f.state.conflict, true);
    assert.equal(f.state.draft, draft);
    assert.equal(f.state.dirty, true);
    f.setServer(profile(7));
    await f.action.reloadFromServer();
    assert.equal(f.state.draft, draft);
    assert.equal(f.state.draft.positioning.intro, '冲突版简介');
    assert.equal(f.state.baseRevision, 7);
    assert.equal(f.state.conflict, false);
    f.recover();
    assert.equal(await f.action.saveNow(), true);
    assert.equal(f.saves()[1].body.revision, 7);
  } finally { await f.dispose(); }
});

add('U5', 'negativeBudgetPreservesDraftWithoutRequest', async () => {
  const draft = { positioning: { budget: '-5' }, evidence: [] };
  const f = await fixture({ draft, dirty: true });
  try {
    assert.equal(await f.action.saveNow(), false);
    assert.match(f.state.fieldErrors['positioning.budget'], /预算不能为负数/);
    assert.equal(f.state.draft, draft);
    assert.equal(f.state.dirty, true);
    assert.equal(f.saves().length, 0);
  } finally { await f.dispose(); }
});

add('U5', 'serverFieldErrorIsPreserved', async () => {
  const f = await fixture();
  try {
    f.action.updatePositioning({ budget: 'abc' });
    f.fail(400, { error: '字段非法', fields: { 'positioning.budget': '预算必须 ≥ 0' } });
    assert.equal(await f.action.saveNow(), false);
    assert.equal(f.state.fieldErrors['positioning.budget'], '预算必须 ≥ 0');
    assert.equal(f.state.draft.positioning.budget, 'abc');
    assert.equal(f.state.dirty, true);
  } finally { await f.dispose(); }
});

add('U5', 'savingIsSingleFlightAndReleasesBusy', async () => {
  const f = await fixture();
  try {
    f.action.updatePositioning({ intro: 'x' });
    const gate = f.gateSave();
    const pending = f.action.saveNow();
    assert.equal(f.state.saving, true);
    assert.equal(await f.action.saveNow(), false);
    assert.equal(f.saves().length, 1);
    gate.resolve(); await pending;
    assert.equal(f.state.saving, false);
  } finally { await f.dispose(); }
});

add('U6', 'versionSelectionDoesNotSetCurrentImplicitly', async () => {
  const f = await fixture();
  try {
    f.action.selectVersion('v2');
    assert.equal(f.state.versionSel, 'v2');
    assert.equal(f.state.data.current, 'v1');
    assert.equal(f.requests.length, 0);
    await f.action.setCurrent('v2');
    assert.deepEqual(f.requests[0].body, { version: 'v2' });
    assert.equal(f.state.data.current, 'v2');
  } finally { await f.dispose(); }
});

add('U6', 'savePricingCreatesCandidateWithoutChangingCurrent', async () => {
  const f = await fixture();
  try {
    assert.equal(await f.action.savePricingNow(), true);
    const request = f.requests.find((r) => r.path === '/api/marketing/pricing');
    assert.ok(request);
    assert.equal(request.body.version, undefined, '版本号由服务端分配');
    assert.equal(f.state.data.current, 'v1', '候选不自动成为当前方案');
    assert.equal(f.state.priceDirty, false);
    assert.ok(f.state.priceSavedAt);
  } finally { await f.dispose(); }
});

add('U7', 'switchCancelKeepsDraft', async () => {
  const f = await fixture();
  try {
    f.action.updatePositioning({ intro: '改过的简介' });
    let applied = 0, cancelled = 0;
    f.action.guardProjectSwitch('/next', () => applied++, () => cancelled++);
    assert.equal(f.state.pendingSwitch.next, '/next');
    f.action.cancelSwitch();
    assert.equal(applied, 0); assert.equal(cancelled, 1);
    assert.equal(f.state.draft.positioning.intro, '改过的简介');
    assert.equal(f.state.dirty, true);
    assert.equal(f.requests.length, 0);
  } finally { await f.dispose(); }
});

add('U7', 'saveAndSwitchWaitsForAllSaves', async () => {
  const f = await fixture();
  try {
    f.action.updatePositioning({ intro: '先保存再切换' });
    let applied = false;
    f.action.guardProjectSwitch('/next', () => { applied = true; }, () => {});
    const gate = f.gateSave();
    const pending = f.action.saveAndSwitch();
    assert.equal(applied, false, '保存尚未完成，不切换');
    gate.resolve(); await pending;
    assert.equal(f.saves()[0].body.revision, 2);
    assert.equal(applied, true);
    assert.equal(f.state.pendingSwitch, null);
    assert.equal(f.state.dirty, false);
  } finally { await f.dispose(); }
});

add('U7', 'failedSaveDoesNotSwitchOrDiscard', async () => {
  const f = await fixture();
  try {
    f.action.updatePositioning({ intro: '失败保留' });
    let applied = false;
    f.action.guardProjectSwitch('/next', () => { applied = true; }, () => {});
    f.fail(500, { error: '网络或磁盘错误' });
    await f.action.saveAndSwitch();
    assert.equal(applied, false);
    assert.equal(f.state.draft.positioning.intro, '失败保留');
    assert.equal(f.state.dirty, true);
    assert.ok(f.state.pendingSwitch);
    assert.ok(f.events.some((e) => e.name === 'showSwitchSaveError'));
  } finally { await f.dispose(); }
});

add('U7', 'discardAndSwitchDoesNotSave', async () => {
  const f = await fixture();
  try {
    f.action.updatePositioning({ intro: '再次修改' });
    let applied = false;
    f.action.guardProjectSwitch('/next', () => { applied = true; }, () => {});
    f.action.discardAndSwitch();
    assert.equal(applied, true);
    assert.equal(f.state.draft.positioning.intro, '一句话介绍');
    assert.equal(f.exports.marketing.hasUnsaved({ state: f.state }), false);
    assert.equal(f.saves().length, 0);
  } finally { await f.dispose(); }
});

add('U2b', 'snapshotContainsBrowsingOnlyAndRestoresVersion', async () => {
  const f = await fixture();
  try {
    const snap = f.action.snapshot();
    assert.equal(snap.tab, 'overview');
    assert.equal(snap.view, 'v1');
    assert.equal(snap.draft, undefined, '未保存表单不进浏览快照');
    f.action.restoreView({ tab: 'overview', view: 'v2' });
    assert.equal(f.state.tab, 'overview');
    assert.equal(f.state.versionSel, 'v2');
    f.action.restoreView({ tab: 'invalid', view: 'missing' });
    assert.equal(f.state.tab, 'overview');
    assert.equal(f.state.versionSel, 'v2');
  } finally { await f.dispose(); }
});

await runMigratedCases(cases);
