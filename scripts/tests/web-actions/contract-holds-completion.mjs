// BUG-20261102-004：用户明确单独排期，本轮保留旧例，暂不改产品。
// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/holds-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, deferred } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
async function fixture(options = {}) {
    const holdSide = { open: true, busy: false, id: 'REQ-20261008-001', project: '/p', seq: 1 };
    const calls = { msgs: [], busy: [], refresh: 0 };
    const f = await actionFixture({ domain: 'holds', factory: 'createHoldInteractionActions', state: { project: '/p', board: { items: [] } }, components: { holdSide,
            collectHoldAnswers: () => [{ q: 'q1', text: '答复', note: '说明' }], holdPanelMsg: (s) => calls.msgs.push(s), setHoldSaveBusy: (on) => calls.busy.push(on),
            renderHoldProgress: () => { }, refreshHolds: async () => { calls.refresh++; }, poll: async () => { }, refreshAfterTransition: async () => { },
            setHoldPanelView: () => { }, renderHoldQuestions: () => { }, uiConfirm: async () => false, ...options.components }, setup(env, exports, root) { const data = root + '/agent-team-board'; const item = exports.core.createItem(data, { type: 'requirement', title: '挂起条目' }); exports.core.setStatus(data, item.id, 'accepted', { by: 'test' }); exports.core.setStatus(data, item.id, 'planned', { by: 'test' }); exports.core.claim(data, item.id, 'test'); exports['hold-store'].declareHold(data, item.id, { questions: ['第一项', '第二项'], by: 'test' }); }, routes: options.routes || {} });
    return Object.assign(f, { holdSide, calls });
}


/**
 * 场景：旧挂起保存不得释放新面板忙态。
 * 输入：答复保存响应延迟，期间增加面板代号并开启新忙态。
 * 预期：迟到响应不写面板消息或释放新忙态；全局清单刷新仍执行。
 * 单号：REQ-20261007-001
 */
async function lateSaveCannotReleaseNewPanelBusy() {
  const gate=deferred(),f=await fixture({routes:{'POST /api/hold/REQ-20261008-001/answer': { phase:'response', wait:gate.promise }}});
  try {const pending=f.action.saveHoldAnswers();await f.until(()=>f.requests.length===1);f.holdSide.seq++;f.holdSide.busy=true;
    gate.resolve();await pending;assert.equal(f.holdSide.busy,true);assert.equal(f.calls.msgs.length,0);assert.equal(f.calls.refresh,1);
  }finally{gate.resolve();await f.dispose();}
}
await runCases([lateSaveCannotReleaseNewPanelBusy]);
