// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/restore-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
/**
 * 场景：启动项目和模块按用户意图优先恢复。
 * 输入：URL 项目、已保存项目、服务端默认项目，以及有效和无效模块深链。
 * 预期：项目优先级为 URL、已保存、默认；有效模块深链优先，无效深链使用快照模块。
 * 单号：REQ-20261007-001
 */
async function bootProjectPreferenceAndDeepLinkPrecedence(){const f=await actionFixture({domain:'project',factory:'createProjectBootActions',state:{},components:{}});try{
 f.exports.project.rememberProjectChoice('/saved');assert.equal(f.action.resolveInitialProject(new URLSearchParams('project=/url'),{defaultProject:'/default'}),'/url');
 assert.equal(f.action.resolveInitialProject(new URLSearchParams(''),{defaultProject:'/default'}),'/saved');f.exports.project.rememberProjectChoice(null);assert.equal(f.action.resolveInitialProject(new URLSearchParams(''),{defaultProject:'/default'}),'/default');
 assert.equal(f.action.resolveInitialView(new URLSearchParams('view=build'),{view:'runs'}),'build');assert.equal(f.action.resolveInitialView(new URLSearchParams('view=bogus'),{view:'runs'}),'runs');
}finally{await f.dispose();}}
/**
 * 场景：快照恢复拒绝失效抽屉和旧模式。
 * 输入：无条目看板，非法模块、旧 commit 模式、已删除详情与搜索词。
 * 预期：模块回落 status，开发模式保留，搜索词恢复，不打开失效抽屉或发送请求。
 * 单号：REQ-20261007-001
 */
async function snapshotRejectsDeletedDrawerAndInvalidModes(){const f=await actionFixture({domain:'board',state:{board:{initialized:false,items:[]},search:{},batch:{mode:'develop'},refine:{},global:{},banner:{}},components:{restoreSearchInput:()=>{},restoreGlobalSearchInput:()=>{},restoreModule:()=>{},openDrawer: {disconnect:true},activateDrawerTab:()=>{},HIDDEN_VIEWS:new Set(['oncall','files'])}});try{
 const r=await f.action.applyViewSnapshot({view:'bad',batchMode:'commit',drawer:{id:'deleted'},searchQ:'恢复词'});assert.equal(r.view,'status');assert.equal(r.search,true);assert.equal(f.state.batch.mode,'develop');assert.equal(f.state.search.q,'恢复词');assert.equal(f.requests.length,0);
}finally{await f.dispose();}}
/**
 * 场景：讨论恢复与关闭保留未保存草稿。
 * 输入：快照选中 ASK-1、归档筛选和非法页签，已有未保存草稿。
 * 预期：恢复读取详情并回落纪要页；关闭清选中详情但保留页签和草稿。
 * 单号：REQ-20261007-001
 */
async function discussionRestoreLoadsAndCloseClearsOnlyDetail(){const f=await actionFixture({domain:'discussion',state:{project:'/p',draftEdits:{'ASK-20261008-001/D1':{title:'未保存'}},filter:'discussing'},components:{readListScroll:()=>12,setDetailOpen:()=>{},detailEditing:()=>false},setup(env,exports,root){const d=exports['oncall-store'].createDiscussion(root+'/agent-team-board',{title:'恢复讨论'});exports['oncall-store'].archiveDiscussion(root+'/agent-team-board',d.id);},routes:{}});try{
 await f.action.restoreView({selectedId:'ASK-20261008-001',filter:'archived',tab:'bad'});assert.equal(f.state.filter,'archived');assert.equal(f.state.tab,'minutes');assert.equal(f.state.detail.id,'ASK-20261008-001');
 f.action.closeDetail();assert.equal(f.state.selectedId,null);assert.equal(f.state.tab,'minutes');assert.equal(f.state.draftEdits['ASK-20261008-001/D1'].title,'未保存');
}finally{await f.dispose();}}
/**
 * 场景：需求讨论挂载区分同单复用与跨单重置。
 * 输入：REQ-1 已有选择和讨论数据，先同单挂载，再换为 REQ-2。
 * 预期：同单保留选择对象和数据；跨单清数据与选择并回落文档页，挂载不产生请求。
 * 单号：REQ-20261007-001
 */
async function reqMountPreservesSameRequirementAndResetsChangedOne(){const f=await actionFixture({domain:'reqDiscussion',state:{reqId:'REQ-1',project:'/p',checked:new Set(['c1']),data:{id:'D1'},reader:{blocks:[]}},components:{readerActive:()=>false}});try{
 const chosen=f.state.checked;f.action.mount('REQ-1','/p',true);assert.equal(f.state.checked,chosen);assert.equal(f.state.data.id,'D1');
 f.action.mount('REQ-2','/p',false);assert.equal(f.state.data,null);assert.equal(f.state.checked.size,0);assert.equal(f.state.tab,'doc');assert.equal(f.requests.length,0);
}finally{await f.dispose();}}
await runCases([bootProjectPreferenceAndDeepLinkPrecedence,snapshotRejectsDeletedDrawerAndInvalidModes,discussionRestoreLoadsAndCloseClearsOnlyDetail,reqMountPreservesSameRequirementAndResetsChangedOne]);
