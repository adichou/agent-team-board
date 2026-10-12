// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/task-entry-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
/**
 * 场景：会话打开保持先复制后导航及读取失败降级。
 * 输入：首次提示词读取成功，再返回离线错误，分别打开两个会话链接。
 * 预期：成功先复制原文再打开；失败仍请求打开会话，并反馈提示词获取失败。
 * 单号：REQ-20261007-001
 */
async function copyPrecedesSessionOpenAndFetchFailureStillOpens(){const order=[];const f=await actionFixture({domain:'tasks',factory:'createTaskInteractionActions',state:{project:'/p',batch:{mode:'develop'}},components:{copyDispatchText:async(text)=>{order.push(`copy:${text}`);return true;},requestSessionOpen:url=>order.push(`open:${url}`)},setup(env,exports,root){const data=root+'/agent-team-board';const item=exports.core.createItem(data,{type:'requirement',title:'任务条目',accept:true});if(exports.core.readStatus(exports.core.resolveItemDir(data,item.id).dir).status==='accepted'&&env.global('state').batch?.mode==='develop'){exports.core.setStatus(data,item.id,'planned',{by:'test'});exports.batch.createBatch(data,{projectRoot:root});}},routes:{}});try{
 await f.action.copyPromptAndOpenSession('codex','codex://new');assert.deepEqual(order,['copy:'+f.requests[0].response.json.prompt,'open:codex://new']);assert.match(order[0],/开发|batch/);assert.equal(f.requests.length,1);
 f.routes['GET /api/batch/prompt']=reply({error:'离线'},503);await f.action.copyPromptAndOpenSession('codex','codex://retry');assert.equal(order.at(-1),'open:codex://retry');assert.ok(f.events.some(e=>e.name==='toast'&&/提示词获取失败/.test(e.args[0])));
}finally{await f.dispose();}}
/**
 * 场景：已接受档快捷入口创建完善任务且保留复制失败反馈。
 * 输入：已接受档，创建接口成功返回提示词，复制返回失败。
 * 预期：调用完善创建接口，释放快捷入口忙态，提示任务已创建但复制失败。
 * 单号：REQ-20261007-001
 */
async function laneQuickEntryDispatchesByLaneAndReleasesBusy(){const f=await actionFixture({domain:'tasks',factory:'createTaskInteractionActions',state:{project:'/p',reqFilter:'accepted',laneQuick:{pending:false},refine:{}},components:{setQuickEntryBusy:()=>{},syncAcceptance:()=>{},copyDispatchText:async()=>false},setup(env,exports,root){const data=root+'/agent-team-board';const item=exports.core.createItem(data,{type:'requirement',title:'任务条目',accept:true});if(exports.core.readStatus(exports.core.resolveItemDir(data,item.id).dir).status==='accepted'&&env.global('state').batch?.mode==='develop'){exports.core.setStatus(data,item.id,'planned',{by:'test'});exports.batch.createBatch(data,{projectRoot:root});}},routes:{}});try{
 await f.action.laneQuickCreate();assert.equal(f.requests[0].path,'/api/refine/create');assert.equal(f.state.laneQuick.pending,false);assert.ok(f.events.some(e=>e.name==='toast'&&/任务已创建，但复制失败/.test(e.args[0])));
}finally{await f.dispose();}}
await runCases([copyPrecedesSessionOpenAndFetchFailureStillOpens,laneQuickEntryDispatchesByLaneAndReleasesBusy]);
