import assert from 'node:assert/strict';
import { actionFixture, reply, plain } from '../lib/action-fixture.mjs';
import { migratedCase, runMigratedCases } from '../lib/migrated-cases.mjs';
const id = 'DISC-1', reqId = 'REQ-1';
const discussion = { id, reqId, projectRoot: '/p', readmeVersion: 2, rounds: [{ no: 2 }], outcome: { draft: { round: 2, changes: [{ id: 'c1' }, { id: 'c2' }] } } };
async function fixture(options = {}) {
  return actionFixture({ domain: 'reqDiscussion', state: { project: '/p', reqId, data: discussion, checked: new Set(['c1']), reader: { blocks: null, sig: '' }, ...options.state },
    components: { readerActive: () => true, copyPlain: async () => false, ...options.components }, routes: {
      'GET /api/req-disc': reply({ discussion }), 'GET /api/item/REQ-1/doc/README.md': reply({ content: '# 需求\n\n说明\n' }), ...options.routes,
    } });
}
const cases = [], add = (source, name, fn) => cases.push(migratedCase(source, name, fn));
add('req-disc-ui.test.mjs#U1', 'unchangedDraftPreservesUncheckedItemsAndNewDraftResetsSelection', async () => {
  const f = await fixture(); try {
    await f.action.refresh(); assert.deepEqual([...f.state.checked], ['c1', 'c2']);
    f.state.checked.delete('c2'); const chosen = f.state.checked;
    await f.action.refresh(); assert.equal(f.state.checked, chosen); assert.deepEqual([...f.state.checked], ['c1']);
    f.routes['GET /api/req-disc'] = reply({ discussion: { ...discussion, outcome: { draft: { round: 3, changes: [{ id: 'c3' }] } } } });
    await f.action.refresh(); assert.deepEqual([...f.state.checked], ['c3']);
    assert.deepEqual(f.requests[0].query, { req: reqId, project: '/p' });
  } finally { await f.dispose(); }
});
add('req-disc-ui.test.mjs#U1', 'readerParsesRealSourceLinesAndRetainsBlocksOnFailure', async () => {
  const f = await fixture(); try {
    await f.action.loadReader(); assert.equal(f.state.reader.error, null); assert.ok(f.state.reader.blocks.length);
    assert.deepEqual(plain(f.state.reader.blocks), plain(f.exports.items.reqDiscParseBlocks('# 需求\n\n说明\n')));
    const blocks = f.state.reader.blocks; f.routes['GET /api/item/REQ-1/doc/README.md'] = reply({ error: '网络断开' }, 503);
    await f.action.loadReader(); assert.equal(f.state.reader.blocks, blocks); assert.equal(f.state.reader.loading, false); assert.equal(f.state.reader.error, '网络断开');
  } finally { await f.dispose(); }
});
add('req-disc-ui.test.mjs#U1', 'quoteSnapshotPrecedesClipboardAndFallbackContainsExactSource', async () => {
  let copied; const f = await fixture({ state: { quote: { startLine: 3, endLine: 5, text: '原文\n第二行' } },
    components: { copyPlain: async (text) => { copied = text; return false; } }, routes: { 'POST /api/req-disc/DISC-1/quote': reply({ ok: true }) } });
  try {
    await f.action.onCopyQuote(); assert.deepEqual(f.requests[0].body, { doc: 'README.md', startLine: 3, endLine: 5, version: 2, text: '原文\n第二行' });
    assert.match(copied, /REQ-1 \/ DISC-1（第 2 轮）/); assert.match(copied, /源行：3–5；版本：v2/);
    assert.ok(copied.endsWith('我的问题：'));
    const prompt = f.events.find((e) => e.name === 'openPrompt'); assert.deepEqual(prompt.args, ['quote', copied]);
  } finally { await f.dispose(); }
});
add('req-disc-ui.test.mjs#U1', 'failedQuoteSnapshotDoesNotBlockCopyFallback', async () => {
  let copied = 0; const f = await fixture({ state: { quote: { startLine: 1, endLine: 1, text: '原文' } },
    components: { copyPlain: async () => { copied++; return false; } }, routes: { 'POST /api/req-disc/DISC-1/quote': reply({ error: '写入失败' }, 500) } });
  try {
    await f.action.onCopyQuote(); assert.equal(copied, 1);
    assert.ok(f.events.some((e) => e.name === 'toast' && /引用快照保存失败：写入失败/.test(e.args[0])));
    assert.ok(f.events.some((e) => e.name === 'openPrompt'));
  } finally { await f.dispose(); }
});
add('req-disc-ui.test.mjs#U1', 'archiveNeverAppliesREADMEChangesAndApplyIsExplicitAndIdempotent', async () => {
  const f = await fixture({ routes: {
    'POST /api/req-disc/DISC-1/archive': reply({ discussion: { ...discussion, archivedAt: 'now' } }),
    'POST /api/req-disc/DISC-1/apply': reply({ applied: { beforeVersion: 2, afterVersion: 3 } }),
  } });
  try {
    await f.action.onArchive(); assert.equal(f.requests.some((r) => r.path.endsWith('/apply')), false);
    assert.equal(f.state.data.archivedAt, 'now'); assert.equal(f.state.busy, false);
    await f.action.onApply(); assert.deepEqual(f.requests.find((r) => r.path.endsWith('/apply')).body, { selected: ['c1'] });
    assert.equal(f.state.tab, 'minutes'); assert.ok(f.events.some((e) => e.name === 'toast' && /v2 → v3/.test(e.args[0])));
    await f.until(() => f.state.reader.loading === false);
    f.routes['POST /api/req-disc/DISC-1/apply'] = reply({ applied: { alreadyApplied: true } });
    await f.action.onApply(); assert.ok(f.events.some((e) => e.name === 'toast' && /未重复写入/.test(e.args[0])));
    f.state.checked.clear(); const n = f.requests.filter((r) => r.method === 'POST').length;
    await f.action.onApply(); assert.equal(f.requests.filter((r) => r.method === 'POST').length, n);
  } finally { await f.clock.tickAsync(0); await f.dispose(); }
});
add('new:req-discussion-error-dedup', 'refreshFailureKeepsResultsAndOnlyRendersChangedError', async () => {
  const f = await fixture({ routes: { 'GET /api/req-disc': reply({ error: '离线' }, 503) } });
  try {
    await f.action.refresh(); await f.action.refresh(); assert.equal(f.state.data, discussion);
    assert.equal(f.events.filter((e) => e.name === 'render').length, 1);
    f.routes['GET /api/req-disc'] = reply({ discussion }); await f.action.refresh(); assert.equal(f.state.actionError, null);
  } finally { await f.dispose(); }
});
await runMigratedCases(cases);
