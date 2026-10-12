import assert from 'node:assert/strict';
import { actionFixture, reply } from '../lib/action-fixture.mjs';
import { migratedCase, runMigratedCases } from '../lib/migrated-cases.mjs';

const OLD = 'bug-20260921-010.test.mjs';
const SHOW = { name: 'show', args: [{ label: '条目 ID', required: true }] };
async function fixture(options = {}) {
    const state = { project: '/p', phase: 'idle', groups: [{ label: '条目', commands: [SHOW, { name: 'list', args: [] }] }],
        vals: { 'show|条目 ID': 'REQ-20260921-001' }, extra: '--json', recents: [], history: [], ...options.state };
    return actionFixture({ domain: 'commands', state, ...(Object.hasOwn(options, 'storage') ? { storage: options.storage } : {}),
        seed(fs, root) { const id = 'REQ-20260921-001', dir = root + '/agent-team-board/data/requirements/' + id; fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(dir + '/README.md', '# 命令测试\n## 描述\n真实详情'); fs.writeFileSync(root + '/agent-team-board/runtime/status/' + id + '.json', JSON.stringify({ id, type: 'requirement', title: '命令测试', status: 'submitted', history: [] })); }, components: options.components || {}, routes: {
            ...(options.result ? { 'GET /api/cli/run-status': options.result } : {}),
            ...options.routes,
        } });
}
async function complete(f, pending) { let done = false; pending = Promise.resolve(pending); pending.finally(() => { done = true; }); for (let n = 0; n < 100 && !done; n++) {
    await f.clock.tickAsync(1000);
} assert.ok(done, '命令应在真实子进程结果到达后收敛'); return pending; }
async function run(f, spec) { return complete(f, f.action.onRun(spec)); }
const cases = [], add = (sources, name, run) => cases.push(migratedCase(sources, name, run));

add([`${OLD}#T1`, `${OLD}#T2`], 'reloadRestoresRecentAndItsArguments', async () => {
  const first = await fixture(); let second;
  try {
    await run(first,SHOW);
    assert.deepEqual(first.requests.find((r) => r.path === '/api/cli/run').body, { command: 'show', args: ['REQ-20260921-001', '--json'] });
    assert.equal(first.state.result.ok, true,JSON.stringify(first.state.result));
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
    await run(first,SHOW);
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
    await run(first,SHOW);
    assert.equal(first.state.recents.length, 1);
    assert.equal(first.state.result.ok, true,JSON.stringify(first.state.result));
    second = await fixture({ storage: null }); await second.action.enter('/p');
    assert.equal(second.state.recents.length, 0);
  } finally { await first.dispose(); await second?.dispose(); }
});

add(`${OLD}#T5`, 'corruptStorageIsIgnored', async () => {
  for (const value of ['{broken', '{"name":"show"}', '[{"name":"show","vals":[],"extra":"","at":"x"}]']) {
    const f = await fixture({storage:{local:{'atb.cmd.recents:/p':value}}});
    try {
      await f.action.enter('/p');
      assert.equal(f.state.recents.length, 0);
      assert.equal(f.state.phase, 'ready');
    } finally { await f.dispose(); }
  }
});

add(`${OLD}#T6`, 'sameCommandDeduplicatesAndFailuresDoNotEnterRecent', async () => {
  const f = await fixture();
  try {
    await run(f,SHOW); await run(f,SHOW);
    assert.equal(f.state.recents.length, 1);
    assert.equal(f.state.history.length, 2);
    f.routes['GET /api/cli/run-status']={status:500,body:{error:'命令查询失败'}};
    await run(f,{ name: 'list', args: [] });
    assert.equal(f.state.result.ok, false);
    assert.equal(f.state.recents.length, 1);
    assert.equal(f.state.recents[0].name, 'show');
  } finally { await f.dispose(); }
});

add('req-20260920-004.test.mjs#C3c', 'requiredArgumentsDoNotRunAndPreviewMatchesPayload', async () => {
  const f = await fixture({ state: { vals: {} } });
  try {
    await run(f,SHOW);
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
    await f.action.onRun(spec); await complete(f,confirm.accept());
    assert.equal(f.requests.filter((r) => r.path === '/api/cli/run').length, 1);
  } finally { await f.dispose(); }
});

add('req-20260920-004.test.mjs#C3c', 'lostExecutionRecordIsUnknownRatherThanSuccess', async () => {
  const f = await fixture({ result: reply({ error: '记录丢失' }, 404) });
  try {
    await run(f,SHOW);
    assert.equal(f.state.result.unknown, true);
    assert.equal(f.state.result.ok, false);
    assert.equal(f.state.recents.length, 0);
    assert.equal(f.state.running, false);
  } finally { await f.dispose(); }
});

await runMigratedCases(cases);
