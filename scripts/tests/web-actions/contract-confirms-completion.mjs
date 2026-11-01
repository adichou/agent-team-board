// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/confirms-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply, deferred } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
async function fixture(options = {}) {
    const side = { open: true, id: 'REQ-20261008-001', seq: 1, busy: false };
    const calls = { copies: [], msgs: [], refresh: 0 };
    const f = await actionFixture({ domain: 'confirms', state: { project: '/p', confirms: { resume: new Map() } }, components: { confirmSide: side, readConfirmNote: () => '先保持挂起',
            confirmPanelMsg: (s) => calls.msgs.push(s), refreshConfirms: async () => { calls.refresh++; }, loadConfirmDetail: async () => { },
            renderConfirmResumeCard: () => { }, setResumeBusy: () => { }, copyDispatchText: async (text) => { calls.copies.push(text); return false; }, ...options.components }, setup(env, exports, root) { const data = root + '/agent-team-board', core = exports.core; const item = core.createItem(data, { type: 'requirement', title: '待确认条目', accept: true }); if (options.resume) {
            const batch = exports['refine-store'].createRefineBatch(data, { projectRoot: root });
            options.batchId = batch.batch.batchId;
        } exports['confirm-store'].declareAnalysisConfirm(data, { itemId: item.id, batchId: options.batchId, reason: '方案确认', questions: [{ id: 'Q1', text: '执行方案？' }] }); }, routes: options.routes || {} });
    return Object.assign(f, { side, calls, batchId: options.batchId });
}
/**
 * 场景：保持挂起只提交说明且释放面板忙态。
 * 输入：当前确认项 REQ-20261008-001，处理说明为先保持挂起，接口成功。
 * 预期：一次请求仅含 note；完成后不忙，显示已保持挂起反馈。
 * 单号：REQ-20261007-001
 */
async function keepRetainsQueueAndSendsOnlyNote() {
  const f=await fixture({routes:{}});try{await f.action.confirmKeepAction({itemId:'REQ-20261008-001'});
    assert.deepEqual(f.requests[0].body,{note:'先保持挂起'});assert.equal(f.requests.length,1);assert.equal(f.side.busy,false);assert.match(f.calls.msgs[0],/已保持挂起/);
  }finally{await f.dispose();}
}
/**
 * 场景：续跑提示词读取失败复制后可直接重复制。
 * 输入：指定批次返回带空白的提示词，复制适配返回失败。
 * 预期：查询带批次和原项目；保存去空白提示词与复制失败状态，重复制用同一文本且不再读取。
 * 单号：REQ-20261007-001
 */
async function resumePromptCopiesSameFetchedTextAndRecopyDoesNotRequest() {
  const f=await fixture({resume:true});try{
    await f.action.fetchAndCopyResumePrompt({itemId:'REQ-20261008-001'},f.batchId);assert.deepEqual(f.requests[0].query,{batchId:f.batchId,project:'/p'});
    assert.equal(f.state.confirms.resume.get('REQ-20261008-001').status,'copy-failed');const prompt=f.requests[0].response.json.batch.prompt.trim();assert.deepEqual(f.calls.copies,[prompt]);assert.match(prompt,/refine|完善/);
    await f.action.recopyResumePrompt({itemId:'REQ-20261008-001'});assert.equal(f.requests.length,1);assert.deepEqual(f.calls.copies,[prompt,prompt]);
  }finally{await f.dispose();}
}
/**
 * 场景：续跑提示词读取防重复并识别空文本。
 * 输入：延迟读取期间重复触发，响应提示词只有空白。
 * 预期：只读取一次，不复制空提示词，标记 empty 并释放读取忙态。
 * 单号：REQ-20261007-001
 */
async function resumeFetchSingleFlightAndEmptyPromptNeverCopies() {
  const gate=deferred(),f=await fixture({routes:{'GET /api/refine/current': { phase:'response', wait:gate.promise }}});try{
    const first=f.action.fetchAndCopyResumePrompt({itemId:'REQ-20261008-001'});await f.action.fetchAndCopyResumePrompt({itemId:'REQ-20261008-001'});assert.equal(f.requests.length,1);
    gate.resolve();await first;assert.equal(f.state.confirms.resume.get('REQ-20261008-001').status,'empty');assert.equal(f.calls.copies.length,0);assert.equal(f.state.confirms.resumeBusy,false);
  }finally{gate.resolve();await f.dispose();}
}

/**
 * 场景：旧项目迟到提示词不写剪贴板或新项目状态。
 * 输入：旧项目读取悬挂，切换项目并建立新忙态和提示词后才返回。
 * 预期：不复制旧文本，不覆盖新提示词或释放新忙态；旧操作自己的忙态释放，请求仍绑定原项目。
 * 单号：REQ-20261007-001
 */
async function latePromptCannotCopyOrMutateNewProject() {
  const gate=deferred(), f=await fixture({routes:{'GET /api/refine/current': { phase:'response', wait:gate.promise }}});
  try {
    const previous=f.state.confirms;
    const pending=f.action.fetchAndCopyResumePrompt({itemId:'REQ-20261008-001'});
    f.state.project='/q';
    const current={resumeBusy:true,resume:new Map([['REQ-20261008-001',{status:'fetching',prompt:'新项目提示词'}]])};
    f.state.confirms=current;
    gate.resolve(); await pending;
    assert.equal(f.calls.copies.length,0,'旧项目的迟到提示词不应覆盖剪贴板');
    assert.equal(current.resume.get('REQ-20261008-001').prompt,'新项目提示词');
    assert.equal(current.resumeBusy,true,'旧操作不应释放新项目的忙态');
    assert.equal(previous.resumeBusy,false,'旧操作自身的忙态必须释放');
    assert.equal(f.requests[0].query.project,'/p');
  } finally {gate.resolve();await f.dispose();}
}

await runCases([latePromptCannotCopyOrMutateNewProject,keepRetainsQueueAndSendsOnlyNote,resumePromptCopiesSameFetchedTextAndRecopyDoesNotRequest,resumeFetchSingleFlightAndEmptyPromptNeverCopies]);
