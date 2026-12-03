// BUG-20260916-001：新构建发布路由，不依赖旧发布模块初始化。
// REQ-20260916-004：config 接口支持按项目覆盖官网产品 id 映射（productIds）。
// REQ-20260929-004：config 接口支持按项目保存上架目标位置（releaseTargets 映射，仅
// App Store / 不涉及，默认不涉及）并透出 ascConfigured（仅检测 ~/.appstoreconnect/config.json
// 存在性，不读内容）——设置页「上架目标」分区读写共用本接口。
import path from 'node:path';
import { i_ascConfigured, i_directoryInfo, i_fingerprint, i_listRuns, i_readConfig, i_readRun, i_releaseTargetOf, i_resolveProductId, i_saveConfig, i_saveProductId, i_saveReleaseTarget } from './build-publish-store.mjs';
import { i_cancel, i_create, i_inputs, i_npmPublishConfigOf, i_npmReconcile, i_openDirectory, i_plan, i_precheck, i_recover, i_refreeze, i_start } from './build-publish.mjs';
// REQ-20260929-002：已发布写守卫迁至 build-store（确认动作直接写版本计划发布态）。
import { i_readVersion, i_assertUnpublished } from './build-store.mjs';
import { i_AtbError } from './core.mjs';
export async function i_buildPublishApi({method,pathname,body={},root,dataDir}){
 if(pathname==='/api/build-publish/config'){
  const current=i_readConfig();
  if(method==='GET')return {config:current,projectProductId:i_resolveProductId(current,path.basename(root||'')),projectReleaseTarget:i_releaseTargetOf(current,path.basename(root||'')),ascConfigured:i_ascConfigured()};
  if(method==='POST'){
   let next=current;
   if(body.homepageRepoRoot!==undefined)next=i_saveConfig(body.homepageRepoRoot);
   if(typeof body.productId==='string'){
    if(!root)throw new i_AtbError('缺少项目上下文，无法设置官网产品 id 映射');
    next=i_saveProductId(path.basename(root),body.productId);
   }
   if(body.releaseTarget!==undefined){
    if(!root)throw new i_AtbError('缺少项目上下文，无法保存上架目标位置');
    next=i_saveReleaseTarget(path.basename(root),body.releaseTarget);
   }
   return {config:next,projectProductId:i_resolveProductId(next,path.basename(root||'')),projectReleaseTarget:i_releaseTargetOf(next,path.basename(root||'')),ascConfigured:i_ascConfigured()};
  }
 }
 if(!dataDir)throw new i_AtbError('请先初始化项目看板');
 if(method==='GET'&&pathname==='/api/build-publish/state'){
  // REQ-20261127-003：附带项目 npm 发布配置（package.json publishConfig.registry）——前端
  // 据此为已配置项目显示「发布到 npm」入口。
  i_recover(dataDir,root);return {runs:i_listRuns(dataDir),config:i_readConfig(),npm:i_npmPublishConfigOf(root)};
 }
 if(method==='POST'&&body.bldId)i_assertUnpublished(dataDir,body.bldId);
 if(method==='POST'&&pathname==='/api/build-publish/from-build')return {run:await i_create(dataDir,root,i_readVersion(dataDir,body.bldId),body.version)};
 const match=pathname.match(/^\/api\/build-publish\/run\/(BPUB-[a-f0-9-]{36})(?:\/([a-z]+))?$/);
 if(!match)throw new i_AtbError('未知构建发布接口');
 const [,id,action]=match;
 if(method==='GET'&&!action){
  i_recover(dataDir,root);const run=i_readRun(dataDir,id);
  let current;try{current=await i_inputs(root,run);}catch(e){console.warn(`冻结输入读取失败（新鲜度核对按失配处理）：${e.message}`);} // current 保持未取到，指纹比对如实反映
  if(run.precheck?.ok&&i_fingerprint(current)!==run.precheck.fingerprint)run.precheck={...run.precheck,ok:false,stale:true};
  return {run,logs:run.logs,directories:{webapp:i_directoryInfo(run,'webapp'),site:i_directoryInfo(run,'site')}};
 }
 if(method==='GET'&&action==='plan')return {plan:await i_plan(dataDir,root,id)};
 if(method==='POST'){
  if(action!=='open')i_assertUnpublished(dataDir,i_readRun(dataDir,id).bldId);
  if(action==='precheck')return {run:await i_precheck(dataDir,root,id)};
  if(action==='refreeze')return {run:await i_refreeze(dataDir,root,id)};
  if(action==='start'||action==='retry'){const {run}=await i_start(dataDir,root,id,body.token);return {run};}
  // REQ-20261127-003：结果待核对出口——只查询目标仓库是否已有该版本，不重新提交（SPEC-04）。
  if(action==='query')return {run:await i_npmReconcile(dataDir,root,id)};
  if(action==='cancel')return {run:i_cancel(dataDir,id)};
  if(action==='open')return i_openDirectory(dataDir,id,body.target);
 }
 throw new i_AtbError('未知构建发布操作');
}
