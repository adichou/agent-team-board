// 仅保留直接触发生命周期 refresh 的内部契约；页面编辑、应用与在途保护转入 Blackbox。
import assert from 'node:assert/strict';
import { actionFixture, reply, deferred, plain } from '../lib/action-fixture.mjs';
import { migratedCase, runMigratedCases } from '../lib/migrated-cases.mjs';

const PLAN = 'build-plan-edit-req-20260921-014.test.mjs';
const ANSWER = 'build-answer-edit-20260913-006.test.mjs';
const VER = { id: 'BLD-20260921-014', name: 'v1.0', description: '', status: 'draft', items: [] };
const GOOD = '版本名称：v2.0 智能润色版\n版本描述：\n综合本轮条目，支持回填前人工微调。';

async function fixture(extra = {}) {
    const state = { project: '/p/a', phase: 'ready', data: { versions: [structuredClone(VER)] }, selVerId: VER.id,
        edit: {}, step: 'plan', workspaceApps: { loaded: true }, summaryTimer: null, releasePollTimer: null, betaPollTimer: null,
        ...extra };
    const f = await actionFixture({ domain: 'build', state, seed(fs, root) {
            for (const version of state.data.versions) {
                const dir = `${root}/agent-team-board/runtime/builds/versions/${version.id}`;
                fs.mkdirSync(dir, { recursive: true });
                fs.writeFileSync(`${dir}/version.json`, JSON.stringify(version));
            }
        } });
    return Object.assign(f, { saves: () => f.requests.filter((r) => r.path === '/api/build/version/save'),
        fail: (status, error) => { f.routes['POST /api/build/version/save'] = { status, body: { error } }; },
        recover: () => { delete f.routes['POST /api/build/version/save']; },
        gateSave: () => { const gate = deferred(); f.routes['POST /api/build/version/save'] = { phase: 'response', wait: gate.promise }; return gate; },
    });
}

const cases = [];
const add = (sources, name, run) => cases.push(migratedCase(sources, name, run));















add(`${PLAN}#E8`, 'backgroundRefreshKeepsUnsavedEditor', async () => {
  const f = await fixture();
  try {
    f.action.openPlanEdit();
    f.action.updatePlanDraft({ name: 'v2.0 重渲染幸存版', description: '重渲染后仍在的描述。' });
    await f.action.refresh();
    assert.equal(f.state.planEdit.name, 'v2.0 重渲染幸存版');
    assert.equal(f.state.planEdit.description, '重渲染后仍在的描述。');
    await f.action.submitPlanEdit();
    assert.equal(f.saves()[0].body.name, 'v2.0 重渲染幸存版');
  } finally { await f.dispose(); }
});













add(`${ANSWER}#E7`, 'refreshDoesNotLoseEditedAnswer', async () => {
  const f = await fixture();
  try {
    f.action.openAnswerModal(VER.id);
    f.action.parseAnswerPreview(GOOD);
    f.action.updateAnswerDraft({ name: '后台刷新仍保留', description: '已编辑的说明' });
    await f.action.refresh();
    assert.equal(f.state.answer.text, GOOD);
    assert.equal(f.state.answer.draft.name, '后台刷新仍保留');
    await f.action.applyParsed();
    assert.equal(f.saves()[0].body.name, '后台刷新仍保留');
  } finally { await f.dispose(); }
});

await runMigratedCases(cases);
