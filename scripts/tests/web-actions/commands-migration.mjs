import assert from 'node:assert/strict';
import { actionFixture, reply } from '../lib/action-fixture.mjs';
import { migratedCase, runMigratedCases } from '../lib/migrated-cases.mjs';

const OLD = 'bug-20260921-010.test.mjs';
const SHOW = { name: 'show', args: [{ label: '条目 ID', required: true }] };
async function fixture(options = {}) {
  const state = { project: '/p', phase: 'idle', groups: [{ label: '条目', commands: [SHOW, { name: 'list', args: [] }] }],
    vals: { 'show|条目 ID': 'REQ-20260921-001' }, extra: '--json', recents: [], history: [], ...options.state };
  return actionFixture({ domain: 'commands', state, ...(Object.hasOwn(options, 'storage') ? { storage: options.storage } : {}),
    components: options.components || {}, routes: {
      'GET /api/cli/commands': reply({ groups: state.groups }),
      'GET /api/board': reply({ initialized: true }),
      'POST /api/cli/run': reply({ ok: true }),
      'GET /api/cli/run-status': options.result || reply({ running: false, exitCode: 0, argv: ['atb', 'show', 'REQ-20260921-001'], stdout: 'ok', stderr: '', durationMs: 10 }),
      ...options.routes,
    } });
}
const cases = [], add = (sources, name, run) => cases.push(migratedCase(sources, name, run));

add([`${OLD}#T1`, `${OLD}#T2`], 'reloadRestoresRecentAndItsArguments', async () => {
  const first = await fixture(); let second;
  try {
    await first.action.onRun(SHOW);
    assert.deepEqual(first.requests.find((r) => r.path === '/api/cli/run').body, { command: 'show', args: ['REQ-20260921-001', '--json'] });
    assert.equal(first.state.result.ok, true);
    assert.equal(first.state.history.length, 1);
    assert.equal(first.state.recents.length, 1);
    second = await fixture({ storage: first.localStorage, state: { vals: {}, extra: '' } });
    await second.action.enter('/p');
    assert.equal(second.state.recents.length, 1, '新上下文恢复持久化记录');
    assert.equal(second.action.selectRecent('show'), true);
    assert.equal(second.state.sel, 'show');
    assert.equal(second.state.vals['show|条目 ID'], 'REQ-20260921-001');
    assert.equal(second.state.extra, '--json');
    assert.equal(second.requests.some((r) => r.path === '/api/cli/run'), false, '回填不自动执行');
  } finally { await first.dispose(); await second?.dispose(); }
});

add(`${OLD}#T3`, 'recentStorageIsProjectScoped', async () => {
  const first = await fixture(); let second;
  try {
    await first.action.onRun(SHOW);
    second = await fixture({ storage: first.localStorage, state: { project: '/q' } });
    await second.action.enter('/q');
    assert.equal(second.state.recents.length, 0);
    await second.action.enter('/p');
    assert.equal(second.state.recents.length, 1);
  } finally { await first.dispose(); await second?.dispose(); }
});

add(`${OLD}#T4`, 'unavailableStorageKeepsSessionButNotReload', async () => {
  const first = await fixture({ storage: null }); let second;
  try {
    await first.action.onRun(SHOW);
    assert.equal(first.state.recents.length, 1);
    assert.equal(first.state.result.ok, true);
    second = await fixture({ storage: null }); await second.action.enter('/p');
    assert.equal(second.state.recents.length, 0);
  } finally { await first.dispose(); await second?.dispose(); }
});

add(`${OLD}#T5`, 'corruptStorageIsIgnored', async () => {
  for (const value of ['{broken', '{"name":"show"}', '[{"name":"show","vals":[],"extra":"","at":"x"}]']) {
    const f = await fixture();
    try {
      f.localStorage.setItem('atb.cmd.recents:/p', value);
      await f.action.enter('/p');
      assert.equal(f.state.recents.length, 0);
      assert.equal(f.state.phase, 'ready');
    } finally { await f.dispose(); }
  }
});

add(`${OLD}#T6`, 'sameCommandDeduplicatesAndFailuresDoNotEnterRecent', async () => {
  const f = await fixture();
  try {
    await f.action.onRun(SHOW); await f.action.onRun(SHOW);
    assert.equal(f.state.recents.length, 1);
    assert.equal(f.state.history.length, 2);
    f.routes['GET /api/cli/run-status'] = reply({ running: false, exitCode: 1, stderr: '失败', argv: ['atb', 'list'] });
    await f.action.onRun({ name: 'list', args: [] });
    assert.equal(f.state.result.ok, false);
    assert.equal(f.state.recents.length, 1);
    assert.equal(f.state.recents[0].name, 'show');
  } finally { await f.dispose(); }
});

add('req-20260920-004.test.mjs#C3c', 'requiredArgumentsDoNotRunAndPreviewMatchesPayload', async () => {
  const f = await fixture({ state: { vals: {} } });
  try {
    await f.action.onRun(SHOW);
    assert.equal(f.requests.length, 0);
    assert.ok(f.events.some((e) => e.name === 'setDetailFeedback' && /必填项缺失：条目 ID/.test(e.args[1])));
    assert.equal(f.action.previewText(SHOW), '$ atb show <条目 ID> --json --dir /p');
  } finally { await f.dispose(); }
});

add('req-20260920-004.test.mjs#C3c', 'dangerousCommandRequiresExplicitConfirmation', async () => {
  let confirm;
  const f = await fixture({ components: { confirmCommand: (preview, accept, cancel) => { confirm = { preview, accept, cancel }; } } });
  try {
    const spec = { ...SHOW, danger: true };
    await f.action.onRun(spec);
    assert.equal(f.requests.length, 0);
    assert.equal(confirm.preview, '$ atb show REQ-20260921-001 --json --dir /p');
    confirm.cancel();
    assert.equal(f.state.confirmPending, null);
    assert.equal(f.state.extra, '--json');
    await f.action.onRun(spec); await confirm.accept();
    assert.equal(f.requests.filter((r) => r.path === '/api/cli/run').length, 1);
  } finally { await f.dispose(); }
});

add('req-20260920-004.test.mjs#C3c', 'lostExecutionRecordIsUnknownRatherThanSuccess', async () => {
  const f = await fixture({ result: reply({ error: '记录丢失' }, 404) });
  try {
    await f.action.onRun(SHOW);
    assert.equal(f.state.result.unknown, true);
    assert.equal(f.state.result.ok, false);
    assert.equal(f.state.recents.length, 0);
    assert.equal(f.state.running, false);
  } finally { await f.dispose(); }
});

await runMigratedCases(cases);
