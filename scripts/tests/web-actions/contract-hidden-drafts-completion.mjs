// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/drafts-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
/**
 * 场景：营销输入只更新草稿与未保存标记。
 * 输入：已有定位、证据和价格包，分别修改三个字段。
 * 预期：三种草稿值更新，定位与价格置脏，不发送请求。
 * 单号：REQ-20261007-001
 */
async function marketingInputsOnlyChangeDraftAndDirty(){const f=await actionFixture({domain:'marketing',state:{draft:{positioning:{intro:'原简介'},evidence:[{content:'原证据'}]},priceDraft:{packages:[{name:'基础'}]}}});try{
 f.action.updatePositioning({intro:'改简介'});f.action.updateEvidence(0,{content:'改证据'});f.action.updatePricePackage(0,{name:'专业'});
 assert.equal(f.state.draft.positioning.intro,'改简介');assert.equal(f.state.draft.evidence[0].content,'改证据');assert.equal(f.state.priceDraft.packages[0].name,'专业');assert.equal(f.state.dirty,true);assert.equal(f.state.priceDirty,true);assert.equal(f.requests.length,0);
}finally{await f.dispose();}}
/**
 * 场景：营销 AI 类型变化清旧任务并读取对应素材。
 * 输入：已有旧定位任务及日期范围，切换为复盘类型。
 * 预期：清旧创建结果；读取携带新类型、原日期范围与当前项目。
 * 单号：REQ-20261007-001
 */
async function aiTypeChangeInvalidatesPreviousTaskAndLoadsCorrectInputs(){const f=await actionFixture({domain:'marketing',state:{project:'/p',aiPanel:{type:'positioning',created:{id:'old'},inputs:['old'],from:'2026-09-01',to:'2026-09-07'}},routes:{}});try{
 f.action.updateAiPanel({type:'review'});await f.until(()=>f.state.aiPanel.inputsPhase==='ready');assert.equal(f.state.aiPanel.created,null);assert.deepEqual(f.requests[0].query,{type:'review',from:'2026-09-01',to:'2026-09-07',project:'/p'});
}finally{await f.dispose();}}
/**
 * 场景：讨论草稿按讨论单和草稿项隔离。
 * 输入：两张讨论单拥有同名草稿项，分别更新标题和未选择状态。
 * 预期：两份草稿独立保存，选择状态保持输入值，更新不产生请求。
 * 单号：REQ-20261007-001
 */
async function discussionDraftIsScopedAndBusySelectionIsProtected(){const f=await actionFixture({domain:'discussion',state:{draftEdits:{},creating:false}});try{
 f.action.updateDraft('ASK-1','D1',{title:'第一项'});f.action.updateDraft('ASK-2','D1',{title:'第二项',selected:false});assert.equal(f.state.draftEdits['ASK-1/D1'].title,'第一项');assert.equal(f.state.draftEdits['ASK-2/D1'].selected,false);assert.equal(f.requests.length,0);
}finally{await f.dispose();}}
await runCases([marketingInputsOnlyChangeDraftAndDirty,aiTypeChangeInvalidatesPreviousTaskAndLoadsCorrectInputs,discussionDraftIsScopedAndBusySelectionIsProtected]);
