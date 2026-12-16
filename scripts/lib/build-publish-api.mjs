// BUG-20260916-001：新构建发布路由，不依赖旧发布模块初始化。
// REQ-20260916-004：config 接口支持按项目覆盖官网产品 id 映射（productIds）。
// REQ-20260929-004：config 接口支持按项目保存上架目标位置（releaseTargets 映射，仅
// App Store / 不涉及，默认不涉及）并透出 ascConfigured（仅检测 ~/.appstoreconnect/config.json
// 存在性，不读内容）——设置页「上架目标」分区读写共用本接口。
// REQ-20261210-009：上架目标增加 NPM（releaseTargets 可落 npm）；GET / POST 响应附带
// npmPublishConfigured（项目 package.json 是否已配置 npm 发布，REQ-20261127-003 口径），
// 设置页据此默认选中 NPM 并锁定其他选项。
import path from 'node:path';
import { i_ascConfigured, i_directoryInfo, i_fingerprint, i_listRuns, i_readConfig, i_readRun, i_releaseTargetOf, i_resolveProductId, i_saveConfig, i_saveProductId, i_saveReleaseTarget, i_saveWebAuthTimeout } from './build-publish-store.mjs';
import { i_cancel, i_cancelNpmLogin, i_create, i_inputs, i_npmLoginStateOf, i_npmPublishConfigOf, i_npmReconcile, i_openDirectory, i_otpStateOf, i_plan, i_precheck, i_recover, i_refreeze, i_start, i_startNpmLogin, i_startNpmWebAuth, i_verifyNpmOtp } from './build-publish.mjs';
// REQ-20260929-002：已发布写守卫迁至 build-store（确认动作直接写版本计划发布态）。
import { i_readVersion, i_assertUnpublished } from './build-store.mjs';
import { i_AtbError } from './core.mjs';
// REQ-20261210-005（SC-4）：网页验证等待中的运行附带内存里的验证网址（otp 字段——网址未解析出
// 时为空对象）；运行结束 / 服务重启后不再附带，任何磁盘文件都不含网址。
const f_attachOtp=(run)=>{if(run?.status!=='running')return run;const otp=i_otpStateOf(run.id);return otp?{...run,otp}:run;};
export async function i_buildPublishApi({method,pathname,body={},root,dataDir}){
 if(pathname==='/api/build-publish/config'){
  const current=i_readConfig();
  // REQ-20261210-009：附带项目 npm 发布配置是否就绪（package.json 的 name + publishConfig.registry，
  // 读取失败一律按未配置——REQ-20261127-003 既有口径）；设置页据此锁定 NPM 并优先于历史存储映射。
  const npmConfigured=()=>!!root&&i_npmPublishConfigOf(root).configured===true;
  if(method==='GET')return {config:current,projectProductId:i_resolveProductId(current,path.basename(root||'')),projectReleaseTarget:i_releaseTargetOf(current,path.basename(root||'')),ascConfigured:i_ascConfigured(),npmPublishConfigured:npmConfigured()};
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
   // REQ-20261210-005（SC-8）：网页验证等待上限（毫秒），正整数，缺省 600000 由读取侧兜底。
   if(body.npmWebAuthTimeoutMs!==undefined)next=i_saveWebAuthTimeout(body.npmWebAuthTimeoutMs);
   return {config:next,projectProductId:i_resolveProductId(next,path.basename(root||'')),projectReleaseTarget:i_releaseTargetOf(next,path.basename(root||'')),ascConfigured:i_ascConfigured(),npmPublishConfigured:npmConfigured()};
  }
 }
 if(!dataDir)throw new i_AtbError('请先初始化项目看板');
 if(method==='GET'&&pathname==='/api/build-publish/state'){
  // REQ-20261127-003：附带项目 npm 发布配置（package.json publishConfig.registry）——前端
  // 据此为已配置项目显示「发布到 npm」入口。
  i_recover(dataDir,root);return {runs:i_listRuns(dataDir).map((r)=>f_attachOtp(r)),config:i_readConfig(),npm:i_npmPublishConfigOf(root)};
 }
 if(method==='POST'&&body.bldId)i_assertUnpublished(dataDir,body.bldId);
 if(method==='POST'&&pathname==='/api/build-publish/from-build')return {run:await i_create(dataDir,root,i_readVersion(dataDir,body.bldId),body.version)};
 const match=pathname.match(/^\/api\/build-publish\/run\/(BPUB-[a-f0-9-]{36})(?:\/([a-z-]+))?$/);
 if(!match)throw new i_AtbError('未知构建发布接口');
 const [,id,action]=match;
 if(method==='GET'&&!action){
  i_recover(dataDir,root);let run=i_readRun(dataDir,id);
  let current;try{current=await i_inputs(root,run);}catch(e){console.warn(`冻结输入读取失败（新鲜度核对按失配处理）：${e.message}`);} // current 保持未取到，指纹比对如实反映
  if(run.precheck?.ok&&i_fingerprint(current)!==run.precheck.fingerprint)run.precheck={...run.precheck,ok:false,stale:true};
  run=f_attachOtp(run);
  return {run,logs:run.logs,directories:{webapp:i_directoryInfo(run,'webapp'),site:i_directoryInfo(run,'site')}};
 }
 if(method==='GET'&&action==='plan')return {plan:await i_plan(dataDir,root,id)};
 // BUG-20261215-009（EXPECT-03）：在途 npm 登录的状态查询（登录网址与账号只在内存，经本接口
 // 返回；不在等待 / 已取消返回 null）——只读，不触发登录。
 if(method==='GET'&&action==='login-state')return {login:i_npmLoginStateOf(dataDir,id)};
 if(method==='POST'){
  if(action!=='open')i_assertUnpublished(dataDir,i_readRun(dataDir,id).bldId);
  if(action==='precheck')return {run:await i_precheck(dataDir,root,id)};
  if(action==='refreeze')return {run:await i_refreeze(dataDir,root,id)};
  if(action==='start'||action==='retry'){const {run}=await i_start(dataDir,root,id,body.token);return {run};}
  // REQ-20261127-003：结果待核对出口——只查询目标仓库是否已有该版本，不重新提交（SPEC-04）。
  if(action==='query')return {run:await i_npmReconcile(dataDir,root,id)};
  // REQ-20261210-005：两步验证出口——验证器验证码重跑 npm 步（SC-2 / SC-5）与网页验证
  //（SC-3 / SC-6 / SC-7 / SC-8）；等待期间的取消沿用既有 cancel 动作。
  if(action==='verify-otp')return {run:await i_verifyNpmOtp(dataDir,root,id,body.otp)};
  if(action==='web-auth')return {run:await i_startNpmWebAuth(dataDir,root,id)};
  // BUG-20261215-009（EXPECT-03）：看板内 npm 登录——伪终端执行 npm login（登录成功后 npm
  // 一步仍是失败态，点「重试」才补做 npm 一步）；取消只终止登录进程，不改写运行记录。
  if(action==='login')return {run:await i_startNpmLogin(dataDir,root,id)};
  if(action==='login-cancel')return {run:i_cancelNpmLogin(dataDir,id)};
  if(action==='cancel')return {run:i_cancel(dataDir,id)};
  if(action==='open')return i_openDirectory(dataDir,id,body.target);
 }
 throw new i_AtbError('未知构建发布操作');
}
