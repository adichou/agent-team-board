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

add([`${PLAN}#E1`, `${PLAN}#E9`], 'editorOpeningAndValidation', async () => {
  const f = await fixture();
  try {
    assert.equal(typeof f.action.openPlanEdit, 'function', '编辑业务入口必须由 action 暴露');
    f.action.openPlanEdit();
    assert.equal(f.state.planEdit.name, 'v1.0');
    assert.equal(f.state.planEdit.description, '', '空描述保持为空');
    assert.equal(f.state.edit, null, '与旧行内编辑互斥');
    assert.equal(f.action.validateVersionInfo('  ', 'x').error, '版本名称不能为空');
    assert.equal(f.action.validateVersionInfo('', '').error, '版本名称不能为空');
    assert.equal(f.action.validateVersionInfo('名'.repeat(80), '述'.repeat(4000)), null);
    assert.deepEqual(plain(f.action.validateVersionInfo('名'.repeat(81), '')), { field: 'name', error: '版本名称不超过 80 字' });
    assert.deepEqual(plain(f.action.validateVersionInfo('v1', '述'.repeat(4001))), { field: 'desc', error: '版本描述不超过 4000 字' });
    assert.equal(f.action.validateVersionInfo('  v1  ', ''), null);
    assert.equal(f.requests.length, 0);
    assert.ok(f.events.some((event) => event.name === 'focusPlanEditor'));
  } finally { await f.dispose(); }
});

add(`${PLAN}#E2`, 'invalidEditorInputDoesNotSave', async () => {
  const f = await fixture();
  try {
    f.action.openPlanEdit();
    for (const [input, error, field] of [
      [{ name: ' ', description: 'x' }, '版本名称不能为空', 'name'],
      [{ name: '名'.repeat(81), description: '' }, '版本名称不超过 80 字', 'name'],
      [{ name: 'v1', description: '述'.repeat(4001) }, '版本描述不超过 4000 字', 'desc'],
    ]) {
      await f.action.submitPlanEdit(input);
      assert.equal(f.state.planEdit.error, error);
      assert.equal(f.state.planEdit.name, input.name, '非法输入仍保留');
      assert.equal(f.saves().length, 0);
      assert.deepEqual(f.events.filter((e) => e.name === 'focusPlanError').at(-1).args, [field]);
    }
  } finally { await f.dispose(); }
});

add(`${PLAN}#E3`, 'editorSavesBothFieldsAndRefreshes', async () => {
  const f = await fixture();
  try {
    f.action.openPlanEdit();
    await f.action.submitPlanEdit({ name: 'v2.0 手动修订版', description: '经概况页签表单修订的描述。' });
    assert.deepEqual(f.saves()[0].body, { id: VER.id, name: 'v2.0 手动修订版', description: '经概况页签表单修订的描述。' });
    assert.equal(f.saves().length, 1);
    assert.equal(f.saves()[0].query.project, '/p/a');
    assert.equal(f.state.planEdit, null, '成功退出编辑');
    assert.equal(f.state.data.versions[0].name, 'v2.0 手动修订版');
    assert.ok(f.events.some((e) => e.name === 'toast' && e.args[0] === '✓ 已保存版本信息'));
  } finally { await f.dispose(); }
});

add(`${PLAN}#E4`, 'editorConflictPreservesDraftAndRetry', async () => {
  const f = await fixture();
  try {
    f.action.openPlanEdit();
    const input = { name: '失败后保留的名称', description: '失败后保留的说明' };
    f.fail(409, '版本合并中，暂不可修改');
    await f.action.submitPlanEdit(input);
    assert.equal(f.state.planEdit.name, input.name);
    assert.equal(f.state.planEdit.description, input.description);
    assert.equal(f.state.planEdit.error, '版本合并中，暂不可修改');
    assert.equal(f.state.planEdit.busy, false);
    assert.ok(f.events.some((e) => e.name === 'toast' && e.args[0] === '✕ 保存失败：版本合并中，暂不可修改' && e.args[1] === true));
    f.recover();
    await f.action.submitPlanEdit(input);
    assert.equal(f.saves().length, 2);
    assert.equal(f.state.planEdit, null);
  } finally { await f.dispose(); }
});

add(`${PLAN}#E5`, 'editorInFlightBlocksSecondSave', async () => {
  const f = await fixture();
  try {
    f.action.openPlanEdit();
    const gate = f.gateSave();
    const pending = f.action.submitPlanEdit({ name: 'v2', description: 'desc' });
    assert.equal(f.state.planEdit.busy, true);
    await f.action.submitPlanEdit({ name: '不得覆盖', description: '不得覆盖' });
    assert.equal(f.saves().length, 1);
    assert.equal(f.state.planEdit.name, 'v2');
    gate.resolve();
    await pending;
    assert.equal(f.state.planEdit, null);
  } finally { await f.dispose(); }
});

add(`${PLAN}#E6`, 'cancelAndSelectionDiscardEditorWithoutSave', async () => {
  const f = await fixture();
  try {
    f.action.openPlanEdit();
    f.action.cancelPlanEdit();
    assert.equal(f.state.planEdit, null);
    f.action.openPlanEdit();
    f.action.selectVersion('BLD-OTHER');
    assert.equal(f.state.planEdit, null);
    assert.equal(f.state.selVerId, 'BLD-OTHER');
    assert.equal(f.state.itemsPage, 1);
    f.action.selectVersion(VER.id);
    f.action.openPlanEdit();
    // 切到无异步发布数据的无效步骤，仍按生产规则回落 plan；同一步骤不丢稿。
    f.action.setStep('plan');
    assert.ok(f.state.planEdit, '同一步骤重选不丢稿');
    await f.action.enter('/p/b');
    assert.equal(f.state.planEdit, null, '切项目清除编辑态');
    assert.equal(f.state.project, '/p/b');
    assert.equal(f.saves().length, 0);
  } finally { await f.dispose(); }
});

add(`${PLAN}#E7`, 'mergingVersionCannotOpenEditor', async () => {
  const f = await fixture({ data: { versions: [{ ...VER, status: 'merging' }] } });
  try {
    f.action.openPlanEdit();
    assert.equal(f.state.planEdit, undefined);
    assert.ok(f.events.some((e) => e.name === 'toast' && e.args[0] === '版本合并中，暂不可修改'));
    assert.equal(f.saves().length, 0);
  } finally { await f.dispose(); }
});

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

add([`${ANSWER}#E1`, 'build-ui.test.mjs#N7c'], 'answerParsingProducesEditableDraft', async () => {
  const f = await fixture();
  try {
    f.action.openAnswerModal(VER.id);
    f.action.parseAnswerPreview(GOOD);
    assert.equal(f.state.answer.parsed.ok, true);
    assert.equal(f.state.answer.draft.name, 'v2.0 智能润色版');
    assert.equal(f.state.answer.draft.description, '综合本轮条目，支持回填前人工微调。');
    assert.equal(f.state.answer.error, null);
    assert.equal(f.saves().length, 0);
    assert.equal(f.events.filter((e) => e.name === 'render').at(-1).args[0], false, '解析后的渲染不回写旧输入');
  } finally { await f.dispose(); }
});

add(`${ANSWER}#E2`, 'answerAppliesEditedAndUneditedValues', async () => {
  for (const input of [undefined, { name: 'v2.0 人工微调', description: '人工补充说明' }]) {
    const f = await fixture();
    try {
      f.action.openAnswerModal(VER.id);
      f.action.parseAnswerPreview(GOOD);
      const expected = input || plain(f.state.answer.draft);
      await f.action.applyParsed(input);
      assert.deepEqual(f.saves()[0].body, { id: VER.id, ...expected });
      assert.equal(f.state.answer, null);
      assert.ok(f.events.some((e) => e.name === 'toast' && e.args[0] === '✓ 已应用回填：版本名称与描述已更新'));
    } finally { await f.dispose(); }
  }
});

add(`${ANSWER}#E3`, 'emptyAnswerNameDoesNotSave', async () => {
  const f = await fixture();
  try {
    f.action.openAnswerModal(VER.id);
    f.action.parseAnswerPreview('版本描述：先把描述写在前面\n版本名称：\n');
    await f.action.applyParsed();
    assert.equal(f.saves().length, 0);
    assert.ok(f.state.answer);
    await f.action.applyParsed({ name: '恢复非空', description: '可以应用' });
    assert.equal(f.saves().length, 1);
    assert.equal(f.state.answer, null);
  } finally { await f.dispose(); }
});

add(`${ANSWER}#E4`, 'reparseOverwritesDraftAndFailurePreservesRawAnswer', async () => {
  const f = await fixture();
  try {
    f.action.openAnswerModal(VER.id);
    f.action.parseAnswerPreview(GOOD);
    f.action.updateAnswerDraft({ name: '未保存的手工修改', description: '旧内容' });
    f.action.parseAnswerPreview('版本名称：最新名称\n版本描述：最新说明');
    assert.deepEqual(plain(f.state.answer.draft), { name: '最新名称', description: '最新说明' });
    f.action.parseAnswerPreview('未按约定格式回答');
    assert.equal(f.state.answer.text, '未按约定格式回答');
    assert.equal(f.state.answer.parsed, null);
    assert.equal(f.state.answer.draft, null);
    assert.match(f.state.answer.error, /未解析到「版本名称：」/);
    assert.equal(f.saves().length, 0);
  } finally { await f.dispose(); }
});

add(`${ANSWER}#E5`, 'answerFailurePreservesEditsAndRetries', async () => {
  const f = await fixture();
  try {
    f.action.openAnswerModal(VER.id);
    f.action.parseAnswerPreview(GOOD);
    f.fail(500, '磁盘写入失败');
    const input = { name: '失败保留', description: '失败保留说明' };
    await f.action.applyParsed(input);
    assert.deepEqual(plain(f.state.answer.draft), input);
    assert.equal(f.state.answer.busy, false);
    assert.ok(f.events.some((e) => e.name === 'toast' && e.args[0] === '✕ 保存失败：磁盘写入失败'));
    f.recover();
    await f.action.applyParsed({ name: '重试修订', description: '重新保存' });
    assert.equal(f.saves().length, 2);
    assert.equal(f.saves()[1].body.name, '重试修订');
    assert.equal(f.state.answer, null);
  } finally { await f.dispose(); }
});

add(`${ANSWER}#E6`, 'answerApplyAndParseAreSingleFlight', async () => {
  const f = await fixture();
  try {
    f.action.openAnswerModal(VER.id);
    f.action.parseAnswerPreview(GOOD);
    const gate = f.gateSave();
    const pending = f.action.applyParsed();
    assert.equal(f.state.answer.busy, true);
    f.action.parseAnswerPreview('版本名称：不应覆盖');
    await f.action.applyParsed({ name: '不应覆盖', description: '' });
    assert.equal(f.state.answer.draft.name, 'v2.0 智能润色版');
    assert.equal(f.saves().length, 1);
    gate.resolve(); await pending;
    assert.equal(f.state.answer, null);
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
