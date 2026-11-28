// BUG-20260916-001：构建发布执行器。所有变更仅在确认计划后执行，预检只读。
// REQ-20260929-002：发布删除全部执行阶段（源码推送 / Web App 构建与回验 / 官网构建与回验）
// 与构建识别（profile）——发布收敛为「检查 → 二次确认 → 更新版本计划状态」：确认通过后仅
// 将版本计划置为「已发布」（发布时间取确认时点），全程无 git push、无官网仓库构建、无本机
// 回验；发布不再要求源码远端与官网仓库配置。存量旧运行（含阶段 / 目标 / 目录数据）原样兼容。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
const { execFile } = liteChildProcess;
import { promisify } from 'node:util';
import { i_AtbError, i_listItems } from './core.mjs';
import { i_MAIN_BRANCH, i_resolveMainBranch } from './git-flow.mjs';
import { i_createRun, i_directoryInfo, i_fingerprint, i_listRuns, i_readConfig, i_readRun, i_releaseTargetOf, i_runDir, i_updateRun } from './build-publish-store.mjs';
import { i_occupiedItemMap, i_readVersion, i_recordReleaseConfirm, i_rollbackReleaseConfirm } from './build-store.mjs';
import { i_DOCS_FLOW_LABEL, i_evaluateDocsFlow, i_evaluateDocsState } from './publish-flow.mjs';
import { i_createBetaAdapter } from './beta-flow.mjs';
import { i_summaryMarksForVer } from './docs-summary-store.mjs';
import { i_translateMarksForVer } from './docs-translate-store.mjs';
import { i_scanLocalDeps, i_localDepsMessage } from './build-local-deps.mjs';
const exec=promisify(execFile);
const active=new Map();
// git 一律经 lite-git 门面（默认原样本机 spawnSync，测试可 mock 换内存实现）；口径与 command
// 的 execFile 相同——失败带 stderr 抛错、成功取 stdout（调用侧 await 兼容同步返回）
const f_git=(root,...args)=>{const r=liteChildProcess.spawnSync('git', args,{cwd:root,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});if(r.status!==0)throw new i_AtbError(`git ${args[0]} 失败：${String(r.stderr||r.error||'').slice(0,1000)}`);return String(r.stdout||'').trim();};
// BUG-20260929-003：主分支名统一按 resolveMainBranch() 解析取用（REQ-20260916-005 的
// main→master 回退，git-flow 同源）；解析为 null（空仓库等无基点）时回退 main——维持既有
// rev-parse refs/heads/main 报错路径不变。覆盖冻结 mainSha、文档合并核验与条目包含性核验。
const f_mainBranchOf=(root)=>i_resolveMainBranch(root)||i_MAIN_BRANCH;
const f_mainRef=(root)=>`refs/heads/${f_mainBranchOf(root)}`;
// REQ-20261116-003 main 本地依赖预检：读 main 引用上的 package.json（经 lite-git 只读，不读
// dev 工作区——dev 分支的 file:/link: 联调形态不受影响）。git show 失败（main 无清单，含非
// Node 项目）返回 null，如实放行；读到内容按 JSON 解析，解析失败抛错（清单损坏按检查不
// 通过，安全侧不静默放行）。存在性判定口径与 case-dev-changes.f_fileAt 一致（状态码判缺失）。
function f_mainManifestOf(root){
 const r=liteChildProcess.spawnSync('git',['show',`${f_mainRef(root)}:package.json`],{cwd:root,encoding:'utf8',timeout:60000});
 if(r.status!==0)return null;
 try{return JSON.parse(String(r.stdout||''));}catch(e){throw new i_AtbError(`main 分支 package.json 解析失败：${String(e.message||e).slice(0,200)}`);}
}
// REQ-20261127-003 npm 发布项目识别（SPEC-01）：项目根 package.json 配置 publishConfig.registry
// 才启用 npm 发布；缺清单 / 未配置 / 读取失败一律按未配置处理——发布行为与现状完全一致（零回归）。
const f_npmConfigOf=(root)=>{try{const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));const registry=String(pkg?.publishConfig?.registry||'').trim();return pkg.name&&registry?{name:String(pkg.name),version:String(pkg.version||''),registry}:null;}catch(e){console.warn(`npm 发布配置读取失败（按未配置处理）：${e.message}`);return null;}};
// 内部：面向 state 接口的项目 npm 发布配置（前端据此显示「发布到 npm」入口）。
export function i_npmPublishConfigOf(root){const npm=f_npmConfigOf(root);return npm?{configured:true,...npm}:{configured:false};}
// 私有：npm 发布检查（SPEC-01）——核对包名 / 版本 / 目标仓库并 npm pack 生成待发布产物
//（快照落在发布运行目录内，确认后原样提交该产物）；各项不合格抛错列为不通过项，修正后可重试。
async function f_checkNpmPackage(dataDir,root,run){
 let pkg;try{pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));}catch(e){throw new i_AtbError(`无法读取项目 package.json：${e.message}`);}
 const registry=String(pkg?.publishConfig?.registry||'').trim();
 if(!registry)throw new i_AtbError('package.json 未配置 publishConfig.registry：请先配置 npm 发布仓库');
 if(pkg.private===true)throw new i_AtbError('package.json 标记 private:true：私有包不能发布到 npm');
 let origin;try{origin=new URL(registry);}catch{throw new i_AtbError(`npm 仓库地址无效（需要 HTTP(S) URL）：${registry}`);}
 if(!['http:','https:'].includes(origin.protocol)||origin.username||origin.password||origin.search||origin.hash)throw new i_AtbError(`npm 仓库地址无效（需要不含凭据、查询和片段的 HTTP(S) URL）：${registry}`);
 const version=String(pkg.version||'');
 if(version!==run.version)throw new i_AtbError(`包版本与发行号不一致：package.json 为 ${version||'（缺失）'}，发行号为 ${run.version}`);
 const dest=i_runDir(dataDir,run.id);fs.mkdirSync(dest,{recursive:true});
 let packed;try{packed=JSON.parse((await exec('npm',['pack','--json','--pack-destination',dest],{cwd:root,encoding:'utf8',timeout:600000,maxBuffer:8*1024*1024})).stdout);}catch(e){throw new i_AtbError(`npm pack 失败：${String(e.stderr||e.message||'').trim().slice(0,500)}`);}
 const info=Array.isArray(packed)?packed[0]:null;
 if(!info?.filename||info.name!==pkg.name||info.version!==version)throw new i_AtbError('npm pack 产物校验失败：包名或版本与清单不一致');
 if(!fs.statSync(path.join(dest,info.filename),{throwIfNoEntry:false})?.isFile())throw new i_AtbError(`npm pack 产物缺失：${info.filename}`);
 return {name:String(pkg.name),version,registry:origin.href,filename:info.filename,tarball:path.join(dest,info.filename)};
}
// REQ-20261127-003 结果不明识别（SPEC-04）：npm 超时 / 连接中断类错误代表响应未达、上传结果
// 未知；其余（E403 禁止、EPUBLISHCONFLICT 冲突等）为仓库明确拒绝——保持未发布并展示原因（SPEC-03）。
const f_NPM_UNKNOWN_RE=/ETIMEDOUT|ECONNRESET|ECONNREFUSED|ECONNABORTED|EAI_AGAIN|EPIPE|socket hang up|network/i;
// 私有：npm 错误摘要（多行 stderr 取末两行，进度噪声不进界面）。
const f_npmReason=(stderr)=>{const lines=String(stderr||'').split('\n').map((l)=>l.trim()).filter(Boolean);return (lines.slice(-2).join('；')||'未提供错误信息').slice(0,300);};
// 私有：执行 npm 命令（异步 execFile 门面，命令账本可观测）；非零回包不抛出，由调用方按
// 明确失败 / 结果不明分派。
async function f_npmExec(root,args){
 try{const r=await exec('npm',args,{cwd:root,encoding:'utf8',timeout:600000,maxBuffer:8*1024*1024});return {status:0,stdout:String(r.stdout||''),stderr:''};}
 catch(e){return {status:1,stdout:String(e.stdout||''),stderr:String(e.stderr||e.message||'').trim().slice(0,1000)};}
}
// 私有：对账主体（不加锁检查——由调用方持锁；start 对账段与 query 接口共用）。向同一仓库
// 查询同一精确版本（SPEC-04）：查到即视为已发布（补确认落账）；确认不存在才允许重新提交；
// 查询失败保留「待核对」——不再次提交，可再次查询。
async function f_npmReconcile(dataDir,root,id){
 const run=i_readRun(dataDir,id),npm=run.npm;
 const view=await f_npmExec(root,['view',`${npm.name}@${npm.version}`,'version','--registry',npm.registry]);
 if(view.status===0){
  try{if(run.bldId)i_recordReleaseConfirm(dataDir,run.bldId,{runId:run.id});}
  catch(e){return i_updateRun(dataDir,id,r=>{r.status='failed';r.npmPending=true;r.error={message:`版本已在仓库，但发布确认落账失败（${e.message}）：请稍后再次查询`};});}
  return i_updateRun(dataDir,id,r=>{r.status='succeeded';r.npmPending=false;r.error=null;});
 }
 if(/E404|NOT_FOUND/i.test(view.stderr))return i_updateRun(dataDir,id,r=>{r.status='failed';r.npmPending=false;r.error={message:`仓库确认该版本尚未发布（${f_npmReason(view.stderr)}）：可修正后重新发布`};});
 return i_updateRun(dataDir,id,r=>{r.status='failed';r.npmPending=true;r.error={message:`npm 发布结果待核对：仓库查询失败（${f_npmReason(view.stderr)}）；请稍后再次查询，确认前不会重复提交`};});
}
// 内部：结果待核对出口（发布确认弹窗「查询版本」与结果面板共用）——只查询、不提交。
export async function i_npmReconcile(dataDir,root,id){
 f_assertIdle(dataDir,id);
 const run=i_readRun(dataDir,id);
 if(!run.npm)throw new i_AtbError('该发布未配置 npm 仓库，无需查询');
 if(run.status==='succeeded')throw new i_AtbError('该版本已发布，无需查询');
 return f_npmReconcile(dataDir,root,id);
}
// 私有：npm 发布执行（SPEC-02/03/04）——提交预检打包产物恰好一次；仓库确认成功即落账
// 已发布；明确失败保持未发布；响应丢失等结果不明交仓库对账（不重复提交）。
async function f_publishNpm(dataDir,root,id){
 const run=i_readRun(dataDir,id),npm=run.npm;
 const pub=await f_npmExec(root,['publish',npm.tarball,'--registry',npm.registry]);
 if(pub.status!==0&&!f_NPM_UNKNOWN_RE.test(pub.stderr))return i_updateRun(dataDir,id,r=>{r.status='failed';r.error={message:`npm 发布失败：${f_npmReason(pub.stderr)}`};});
 if(pub.status===0){
  try{if(run.bldId)i_recordReleaseConfirm(dataDir,run.bldId,{runId:run.id});}
  catch(e){console.warn(`npm 上传成功但发布确认落账失败，转入仓库对账：${e.message}`);return f_npmReconcile(dataDir,root,id);}
  return i_updateRun(dataDir,id,r=>{r.status='succeeded';r.error=null;});
 }
 console.warn('npm 发布响应不明（超时 / 中断），转入仓库对账');
 return f_npmReconcile(dataDir,root,id);
}
export async function i_inputs(root,run){
 // REQ-20260929-002：冻结输入收敛为本地只读 refs——不再解析源码远端、不读官网配置与物料
 //（未配置官网仓库乃至无 origin 远端的项目均可发布；发布成败与源码构建形态无关）。
 const mainBranch=f_mainBranchOf(root);
 return {mainBranch,mainSha:await f_git(root,'rev-parse',`refs/heads/${mainBranch}`),devSha:await f_git(root,'rev-parse','refs/heads/dev'),version:run.version};
}
// REQ-20260920-003：包含性检验适配重放证据——隔离合并以 cherry-pick 重放提交进 main，原始
// commit 不再是 main 祖先；认可「原始提交为祖先」或「记录的重放提交为祖先」两种证据。
// BUG-20260921-015：一条目多提交——条目的全部提交逐一核验（旧单提交形态兜底 [commit]），
// 与隔离分析 / 合并执行使用同一提交集合；任一提交缺失即报错。
const f_itemCommitsAll=(items)=>(Array.isArray(items)?items:[]).flatMap((it)=>[...new Set((Array.isArray(it?.commits)&&it.commits.length?it.commits:[it?.commit]).map((h)=>String(h||'').toLowerCase()).filter(Boolean))]);
async function f_isAncestor(root,commit,mainSha){
 try{await f_git(root,'merge-base','--is-ancestor',commit,mainSha);return true;}catch{return false;}
}
async function f_assertItemsIncluded(root, items, mainSha, replays = []) {
  const rs = (replays || []).map((r) => ({ ...r, original: String(r.original || '').toLowerCase() }));
  const included = async (commit) => {
    if (await f_isAncestor(root, commit, mainSha)) return true;
    const r = rs.find((x) => x.original === String(commit).toLowerCase());
    if (!r) return false;
    return f_isAncestor(root, r.replayed, mainSha);
  };
  for (const item of items) {
    const commits = f_itemCommitsAll([item]);
    for (const commit of commits) {
      if (!(await included(commit))) {
        throw new i_AtbError(`条目 ${item.itemId} 的提交（${String(commit).slice(0, 12)}）未包含在主分支（含重放证据核对）`);
      }
    }
  }
}
export async function i_create(dataDir,root,bld,version){
 if(bld.status!=='merged'||!bld.items?.length)throw new i_AtbError('仅已合并且包含条目的版本可创建发布');
 const seed={productId:path.basename(root),bldId:bld.id,bldName:bld.name,version};
 const current=await i_inputs(root,seed);
 await f_assertItemsIncluded(root,bld.items,current.mainSha,bld.merge?.replays);
 const extra=await f_git(root,'log',current.mainSha,'--not',...f_itemCommitsAll(bld.items),...(bld.merge?.replays||[]).map(r=>r.replayed),'--format=%H %s');
 return i_createRun(dataDir,{...seed,frozen:{...current,items:bld.items,replays:bld.merge?.replays||[],extraCommits:extra.split('\n').filter(Boolean)}});
}
function f_assertIdle(dataDir,id){
 if(active.has(`${dataDir}:${id}`)||i_listRuns(dataDir).some(r=>r.id!==id&&['running','prechecking'].includes(r.status)))throw new i_AtbError('项目已有活动发布，请等待结束');
}
// BUG-20260928-011 预检口径重构：必选 2 项（①发布文档审核 / 提交 / 合并 main、②挑选条目
// 合并 main——沿用 assertItemsIncluded 的重放证据口径）+ 可选提醒 1 项（已完成未挑选条目，
// 不阻塞）。REQ-20260929-002：构建识别（profile）计算与落库整体移除——预检结果不再含
// profile 字段，预检通过与否与源码构建形态无关；冻结输入仍照实计算，作为预检新鲜度指纹
//（plan 校验）。
const f_docReadFile=(root)=>(f)=>{try{return fs.readFileSync(path.join(root,f),'utf8');}catch{return null;}};
const f_docStatFile=(root)=>(f)=>{try{return fs.statSync(path.join(root,f)).mtimeMs;}catch{return null;}};
// 必选①：复用发布文档两阶段既有事实源（publish-flow 求值 + docs-summary / docs-translate
// 账本标记 + 版本记录 docs / docsMerge 落账与重放证据），不重新发明判定。
async function f_assertDocsReady(dataDir,root,run){
 const v=i_readVersion(dataDir,run.bldId); // 版本记录缺失 → 找不到版本计划，安全侧不通过
 const read=f_docReadFile(root);
 const marks={...i_summaryMarksForVer(dataDir,v.id),...i_translateMarksForVer(dataDir,v.id)};
 const flowEval=i_evaluateDocsFlow(v,read,marks,{statFile:f_docStatFile(root)});
 if(flowEval.missing.length)throw new i_AtbError(`发布文档未全部审核通过：缺 ${flowEval.missing.length} 个（${flowEval.missing.map((m)=>`${m.file}（${i_DOCS_FLOW_LABEL[m.state]||m.state}）`).join('、')}）`);
 const docsEval=i_evaluateDocsState(v,read);
 if(docsEval.overall!=='committed')throw new i_AtbError(`发布文档未提交或已变化：${docsEval.reasons[0]||'请先提交发布文档'}`);
 // 已合并入 main：认可「文档提交在 main」或「记录的重放提交在 main」两种证据（与条目包含性同口径）
 const docCommit=String(v.docs?.commitHash||'').toLowerCase();
 const replay=(v.docsMerge?.replays||[]).find((r)=>String(r.original||'').toLowerCase()===docCommit)?.replayed;
 const mainSha=await f_git(root,'rev-parse',f_mainRef(root));
 if(!(await f_isAncestor(root,String(replay||docCommit),mainSha)))throw new i_AtbError(`发布文档尚未合并到 main：请先完成「文档合并」步（文档提交 ${docCommit.slice(0,12)} 不在 main 历史中）`);
}
// 提醒项：当前项目已完成（done）但未纳入任何版本计划（任意状态均视为已挑选——含已发布
// 版本，跨版本不重复提醒）的条目差集；读取失败不产生提醒（提醒不阻塞，宁可漏提不误拦）。
function f_unpickedDoneItems(dataDir){
 try{
  const occupied=i_occupiedItemMap(dataDir);
  return i_listItems(dataDir).filter((i)=>i.status==='done'&&!occupied.has(i.id)).map((i)=>i.id);
 }catch{return[];}
}
// REQ-20260929-004 上架目标 / ASC 适配器缺省解析：precheck / plan 的可选 opts 注入（测试
// 用模拟适配器）；生产缺省按全局配置按项目读取（releaseTargetOf），适配器用真实实现
//（外部系统隔离）。目标为「不涉及」时输出与现状完全一致（零回归）。
const f_resolveTargetOf=(root,releaseTarget)=>{
 if(releaseTarget!=null)return releaseTarget==='app-store'?'app-store':'none';
 try{return i_releaseTargetOf(i_readConfig(),path.basename(root||''));}catch{return 'none';}
};
// 必选③（REQ-20260929-004，仅目标为 App Store 时）：ASC 上架状态——版本在 ASC 上架成功
//（已上线 / READY_FOR_SALE）才通过；未通过给出当前 ASC 状态与处理指引（阻塞发布）。
async function f_assertStorefrontLive(dataDir,run,adapter){
 const v=i_readVersion(dataDir,run.bldId); // 版本记录缺失 → 未内测，安全侧不通过
 const beta=v.beta||{};
 if(!beta.sku)throw new i_AtbError('尚未完成内测推送（未定位到应用）：请先在「内测」页签推送本版构建到 TestFlight');
 const cred=await adapter.checkCredentials();
 if(!cred.configured){
  throw new i_AtbError(`ASC 凭据未配置：${(cred.issues||[]).join('；')||'未找到凭据'}。请参考 ~/.appstoreconnect/config.json 完成配置（凭据内容不会进入看板数据或日志）`);
 }
 const st=await adapter.fetchReleaseStatus({sku:beta.sku,version:run.version});
 if(!st||st.reviewState!=='released'){
  const label=(st&&(st.reviewStateLabel||st.reviewState))||'未知';
  const entry=(st&&st.ascEntry)||'https://appstoreconnect.apple.com';
  throw new i_AtbError(`ASC 上架未完成（当前状态：${label}）：请在 App Store Connect 完成提审与上架（${entry}）；上架成功（已上线 / Ready for Sale）后才能发布`);
 }
}
export async function i_precheck(dataDir,root,id,opts={}){
 f_assertIdle(dataDir,id);
 let run=i_readRun(dataDir,id);
 if(!['draft','failed','canceled'].includes(run.status))throw new i_AtbError('当前状态不可预检');
 const releaseTarget=f_resolveTargetOf(root,opts.releaseTarget);
 const key=`${dataDir}:${id}`;active.set(key,true);
 i_updateRun(dataDir,id,r=>{r.status='prechecking';});
 const checks=[];
 const check=async(label,fn)=>{try{await fn();checks.push({label,ok:true});}catch(e){checks.push({label,ok:false,detail:e.message});}};
 let current=null;
 let npmInfo=null;
 try{
  // 冻结输入：只算检查，不作为口径——失败不阻塞预检（plan 阶段反馈）。
  try{current=await i_inputs(root,run);}catch(e){console.warn(`冻结输入读取失败（不阻塞预检，分支缺失等问题交由 plan 阶段反馈）：${e.message}`);} // current 保持未取到，指纹差异如实反映
  await check('发布文档',()=>f_assertDocsReady(dataDir,root,run));
  await check('挑选条目',async()=>{
   let v=null;try{v=i_readVersion(dataDir,run.bldId);}catch{v=null;} // 版本记录缺失：按空态回退下方冻结快照核验
   // 按版本计划当前清单核验（运行冻结后补入的条目同样覆盖；版本记录缺失回退冻结快照）
   await f_assertItemsIncluded(root,v?.items?.length?v.items:run.frozen.items,await f_git(root,'rev-parse',f_mainRef(root)),v?.merge?.replays||run.frozen.replays||[]);
  });
  // REQ-20261116-003：main 本地依赖检查（报警兜底）——读 main 引用上的清单并扫描四个依赖
  // 分组的 file:/link: 本地依赖：无清单如实放行（非 Node 项目）；有检出列为不通过项（明细含
  // 分组 / 包名 / 原始 spec 与替换指引），替换后可重新检查；检查只读，不写任何引用与文件。
  try{
   const manifest=f_mainManifestOf(root);
   if(!manifest)checks.push({label:'main 本地依赖',ok:true,detail:'无 package.json（非 Node 项目），未检测清单依赖'});
   else{
    const found=i_scanLocalDeps(manifest);
    checks.push(found.length?{label:'main 本地依赖',ok:false,detail:i_localDepsMessage(found)}:{label:'main 本地依赖',ok:true,detail:'main 清单四分组无 file:/link: 本地依赖'});
   }
  }catch(e){checks.push({label:'main 本地依赖',ok:false,detail:e.message});}
  if(releaseTarget==='app-store'){
   const adapter=opts.adapter||i_createBetaAdapter();
   await check('ASC 上架状态',()=>f_assertStorefrontLive(dataDir,run,adapter));
  }
  // REQ-20261127-003：npm 发布项目（package.json 配置 publishConfig.registry）追加「npm 发布」
  // 检查项（SPEC-01：核对包名 / 版本 / 仓库并打包产物）——未配置项目跳过，行为与现状一致；
  // 不通过列为失败项（SPEC-03：展示失败环节与原因，修正后可重试）。
  if(f_npmConfigOf(root)){
   try{npmInfo=await f_checkNpmPackage(dataDir,root,run);checks.push({label:'npm 发布',ok:true,detail:`${npmInfo.name}@${npmInfo.version} → ${npmInfo.registry}（${npmInfo.filename}）`});}
   catch(e){checks.push({label:'npm 发布',ok:false,detail:e.message});}
  }
  const remind=f_unpickedDoneItems(dataDir);
  if(remind.length)checks.push({label:'已完成未挑选条目',ok:true,advisory:true,detail:`存在 ${remind.length} 个已完成但未纳入任何版本计划的条目：${remind.join('、')}（不阻塞本次发布，可考虑纳入后续版本）`});
  return i_updateRun(dataDir,id,r=>{
   r.status=run.status==='failed'?'failed':'draft';if(npmInfo)r.npm=npmInfo;else delete r.npm;r.precheck={ok:checks.every(c=>c.ok),checks,inputs:current,fingerprint:i_fingerprint(current),at:new Date().toISOString()};
  });
 }finally{active.delete(key);}
}
export async function i_refreeze(dataDir,root,id){
 f_assertIdle(dataDir,id);const run=i_readRun(dataDir,id);
 if(!['draft','failed','canceled'].includes(run.status))throw new i_AtbError('当前状态不可重新冻结');
 // REQ-20260929-002：新发布运行无 stages（执行阶段已删除）；存量旧运行有执行证据仍不可替换冻结。
 if((run.stages||[]).some(s=>s.status==='done'))throw new i_AtbError('已有执行证据，请创建新发行版本，不能替换历史冻结');
 const current=await i_inputs(root,run);
 await f_assertItemsIncluded(root,run.frozen.items,current.mainSha,run.frozen.replays);
 const extra=await f_git(root,'log',current.mainSha,'--not',...f_itemCommitsAll(run.frozen.items),...(run.frozen.replays||[]).map(r=>r.replayed),'--format=%H %s');
 return i_updateRun(dataDir,id,r=>{r.frozen={...r.frozen,...current,extraCommits:extra.split('\n').filter(Boolean)};r.precheck=null;r.status='draft';});
}
export async function i_plan(dataDir,root,id,opts={}){
 const run=i_readRun(dataDir,id),current=await i_inputs(root,run);
 if(!run.precheck?.ok||run.precheck.fingerprint!==i_fingerprint(current))throw new i_AtbError('预检未通过或已失效，请重新预检');
 // REQ-20260929-002：发布计划收敛为 1 条——确认后仅更新版本计划状态（原 3 条：原子推送
 // master/dev、构建 Web App 并本机回验、官网仓库 npm install / npm run build 并回验，全删）。
 // REQ-20260929-004：目标为 App Store 时追加 1 条上架状态说明行（二次确认弹窗与发布计划
 // 呈现上架状态说明；检测结果以预检「ASC 上架状态」项为准，本行只做口径说明不重复检测）。
 const releaseTarget=f_resolveTargetOf(root,opts.releaseTarget);
 const steps=[`将版本计划 ${run.bldName||run.bldId} 状态更新为「已发布」（v${run.version}；发布时间取确认时点，不推送远端、不构建官网仓库）`];
 if(releaseTarget==='app-store')steps.push('上架状态说明：上架目标为 App Store，发布检测已确认 ASC 上架成功（已上线 / Ready for Sale；上架信息随发布结果保留在版本计划）');
 // REQ-20261127-003：npm 发布项目首步上传检查过的包（SPEC-01/02）——计划明示包、仓库与产物。
 if(run.npm)steps.unshift(`将包 ${run.npm.name}@${run.npm.version}（${run.npm.filename}）发布到 npm 仓库 ${run.npm.registry}`);
 return {token:run.precheck.fingerprint,frozen:run.frozen,steps,warning:run.frozen.extraCommits?.length?`冻结范围含额外提交：${run.frozen.extraCommits.join('；')}`:null,npm:run.npm||null};
}
// BUG-20260928-015 确认锁回退：发布运行以失败 / 取消终态收尾时调用（取消 ≠ 发布成功）。
// 仅当该运行的确认仍挂账（confirmedRunId 匹配）且按失败口径判定时清除确认锁（成功不可逆）；
// 版本记录缺失 / 写入失败不阻断发布收尾（与 start 处确认落账同宽口径）。
const f_rollbackConfirm=(dataDir,run)=>{if(run?.bldId){try{i_rollbackReleaseConfirm(dataDir,run.bldId,{runId:run.id});}catch(e){console.error(`确认锁回退失败（不阻断发布收尾）：${e.message}`);}}};
export async function i_start(dataDir,root,id,token){
 f_assertIdle(dataDir,id);const run=i_readRun(dataDir,id);
 if(!['draft','failed','canceled'].includes(run.status))throw new i_AtbError('当前状态不可发布');
 // REQ-20261127-003（SPEC-04）：结果待核对的运行必须先查询仓库定论——确认前不再次提交。
 if(run.npmPending)throw new i_AtbError('npm 发布结果待核对：请先查询仓库确认版本状态，确认前不会再次提交');
 const p=await i_plan(dataDir,root,id);
 if(!token||token!==p.token)throw new i_AtbError('请先预览并确认当前发布计划');
 // await 后重新抢占，防两个同时通过新鲜度检查的启动重复执行。
 f_assertIdle(dataDir,id);const key=`${dataDir}:${id}`;active.set(key,true);
 try{
  i_updateRun(dataDir,id,r=>{r.status='running';r.cancelRequested=false;r.error=null;});
  // REQ-20261127-003：npm 发布项目先上传（SPEC-02）——仓库确认成功（或对账确认版本已在
  // 仓库）才落账已发布；明确失败 / 结果不明保持未发布（SPEC-03/04）。
  if(run.npm)return {run:await f_publishNpm(dataDir,root,id)};
  // REQ-20260929-002 发布动作收敛为状态更新：确认落账即正式发布（version.json
  // release.confirmedAt 幂等首认固化，releasedAt 取确认时点）——状态更新是唯一动作，落账
  // 失败即发布失败（不再吞错：run 置 failed 并回退确认锁，反馈原因可重试，不产生假成功）。
  try{
   if(run.bldId)i_recordReleaseConfirm(dataDir,run.bldId,{runId:run.id});
  }catch(e){
   const failed=i_updateRun(dataDir,id,r=>{r.status='failed';r.error={message:e.message};});
   f_rollbackConfirm(dataDir,failed);
   throw e;
  }
  // 无执行阶段：确认成功即终态 succeeded（不产生 stages / targets / directories）。
  const fin=i_updateRun(dataDir,id,r=>{r.status='succeeded';});
  return {run:fin};
 }finally{active.delete(key);}
}
export function i_cancel(dataDir,id){const run=i_updateRun(dataDir,id,r=>{if(['running','prechecking'].includes(r.status))r.cancelRequested=true;else if(r.status!=='succeeded')r.status='canceled';});if(run.status==='canceled')f_rollbackConfirm(dataDir,run);return run;}
export function i_recover(dataDir){for(const r of i_listRuns(dataDir))if(['running','prechecking'].includes(r.status)&&!active.has(`${dataDir}:${r.id}`)){i_updateRun(dataDir,r.id,x=>{x.status='failed';if(r.npm){x.npmPending=true;x.error={message:'npm 发布结果待核对：服务中断导致上传结果不明，请查询仓库确认版本状态'};}else{x.error={message:'服务中断，请重新预检并确认重试'};}});f_rollbackConfirm(dataDir,r);}}
export async function i_openDirectory(dataDir,id,target,{platform=process.platform,open=p=>exec('/usr/bin/open',['-a','Finder',p])}={}){
 // REQ-20260929-002：目录查看仅对存量旧运行有意义（新发布不产生目录数据），保留既有读取。
 const info=i_directoryInfo(i_readRun(dataDir,id),target);
 if(!info.available)throw new i_AtbError(info.reason);
 if(platform!=='darwin')throw new i_AtbError('Finder 仅在 macOS 本机可用');
 await open(info.path);return {message:'已请求 Finder 打开'};
}
