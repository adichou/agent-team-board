// BUG-20260916-001：构建发布独立事实源，无旧配置或运行迁移。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import os from 'litenvi-node/lite-os.mjs';
import crypto from 'node:crypto';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_AtbError, i_writeJsonAtomic } from './core.mjs';
const f_configFile=()=>process.env.ATB_BUILD_PUBLISH_CONFIG || path.join(os.homedir(),'.agent-team-board','build-publish.json');
export function i_readConfig(){
 try{return JSON.parse(fs.readFileSync(f_configFile(),'utf8'));}catch(e){if(e.code==='ENOENT')return {homepageRepoRoot:'',revision:0};throw new i_AtbError(`官网配置读取失败：${e.message}`);}
}
function f_validateRepo(value){
 const root=String(value||'').trim();
 if(!path.isAbsolute(root))throw new i_AtbError('官网仓库必须填写完整绝对路径');
 try{if(!fs.statSync(root).isDirectory())throw Error('不是目录');fs.accessSync(root,fs.constants.R_OK|fs.constants.W_OK|fs.constants.X_OK);}catch(e){throw new i_AtbError(`官网目录不可访问：${e.message}`);}
 try{
  const top=String(liteChildProcess.spawnSync('git', ['rev-parse','--show-toplevel'],{cwd:root,encoding:'utf8'}).stdout||'').trim();
  if(fs.realpathSync(top)!==fs.realpathSync(root))throw Error('必须为仓库根目录');
  if(liteChildProcess.spawnSync('git', ['rev-parse','--verify','refs/heads/main'],{cwd:root}).status!==0)throw Error('main 分支不存在');
 }catch(e){throw new i_AtbError(`官网必须是具有 main 分支的 Git 仓库根目录：${e.message}`);}
 return fs.realpathSync(root);
}
export function i_saveConfig(value){
 const homepageRepoRoot=f_validateRepo(value), old=i_readConfig();
 // REQ-20260916-004：保留 productIds 映射，官网仓库根变更才递增修订。
 const cfg={...old,homepageRepoRoot,revision:old.revision+(old.homepageRepoRoot===homepageRepoRoot?0:1)};
 fs.mkdirSync(path.dirname(f_configFile()),{recursive:true});i_writeJsonAtomic(f_configFile(),cfg);return cfg;
}
// REQ-20260916-004：官网产品 id 默认取项目目录名，按项目覆盖映射（全局共享配置内）。
export function i_resolveProductId(config,projectName){
 const id=(config.productIds||{})[projectName];
 return typeof id==='string'&&id?id:projectName;
}
export function i_saveProductId(projectName,productId){
 const id=String(productId||'').trim(),old=i_readConfig(),map={...(old.productIds||{})};
 if(!id||id===projectName)delete map[projectName];
 else{
  if(!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id))throw new i_AtbError('官网产品 id 非法：仅允许字母、数字与 . _ -，且以字母或数字开头');
  map[projectName]=id;
 }
 const cfg={...old,productIds:map};
 fs.mkdirSync(path.dirname(f_configFile()),{recursive:true});i_writeJsonAtomic(f_configFile(),cfg);return cfg;
}
// REQ-20260929-004 上架目标位置：设置界面按项目保存，仅 App Store / 不涉及，默认不涉及。
// 存储与 productIds 同模式（全局共享配置内按项目目录名映射）；取值 none 不落盘（清除映射，
// 回到默认），非法值整体拒绝（不产生半截配置）。「不涉及」时版本计划 / 发布检查行为与现状
// 完全一致（零回归）。
// REQ-20261210-009：npm 加入合法目标（设置页 NPM 选项落盘）。版本计划 / 发布检查只在目标为
// app-store 时走六步与 ASC 分支（消费方只判 ==='app-store'），npm 与 none 行为一致，五步现状不变。
const f_RELEASE_TARGETS=['app-store','npm','none'];
const f_RELEASE_TARGET_LABEL={'app-store':'App Store',npm:'NPM',none:'不涉及'};
export function i_releaseTargetOf(config,projectName){
 const t=(config&&config.releaseTargets?config.releaseTargets[projectName]:null);
 return f_RELEASE_TARGETS.includes(t)?t:'none';
}
export function i_saveReleaseTarget(projectName,target){
 if(!f_RELEASE_TARGETS.includes(target)){
  throw new i_AtbError(`上架目标位置非法：${target}（只能是 ${f_RELEASE_TARGETS.map((x)=>`${x}（${f_RELEASE_TARGET_LABEL[x]}）`).join(' / ')}）`);
 }
 const name=String(projectName||'').trim();
 if(!name)throw new i_AtbError('缺少项目上下文，无法保存上架目标位置');
 const old=i_readConfig(),map={...(old.releaseTargets||{})};
 if(target==='none')delete map[name];else map[name]=target;
 const cfg={...old,releaseTargets:map};
 fs.mkdirSync(path.dirname(f_configFile()),{recursive:true});i_writeJsonAtomic(f_configFile(),cfg);return cfg;
}
// ASC 凭据仅做存在性检测（设置界面一次性引导提示用）：只判断 ~/.appstoreconnect/config.json
// 是否存在，不读内容（凭据内容不出现在界面与日志）。
export function i_ascConfigured(){
 try{return fs.existsSync(path.join(os.homedir(),'.appstoreconnect','config.json'));}catch{return false;}
}
// REQ-20261210-005 网页验证等待上限（npmWebAuthTimeoutMs，毫秒）：与 productIds / releaseTargets
// 同仓的全局配置单值。正整数校验，非法值整体拒绝（不产生半截配置）；缺省 600000 不落盘，
// 由读取侧（build-publish.f_webAuthTimeoutMs）兜底。
export function i_saveWebAuthTimeout(value){
 const ms=Number(value);
 if(!Number.isInteger(ms)||ms<=0)throw new i_AtbError(`网页验证等待时长非法：需要正整数毫秒 npmWebAuthTimeoutMs（收到 ${value}）`);
 const cfg={...i_readConfig(),npmWebAuthTimeoutMs:ms};
 fs.mkdirSync(path.dirname(f_configFile()),{recursive:true});i_writeJsonAtomic(f_configFile(),cfg);return cfg;
}
const f_runsRoot=dataDir=>path.join(dataDir,'runtime','builds','publish-runs'); // REQ-20260916-007：应用数据
function f_runDir(dataDir,id){if(!/^BPUB-[a-f0-9-]{36}$/.test(id))throw new i_AtbError('构建发布运行编号非法');return path.join(f_runsRoot(dataDir),id);}
// 内部：发布运行目录绝对路径（REQ-20261127-003 npm 发布检查把打包产物快照落在此处，
// 确认后原样提交该产物，不重新打包）。
export function i_runDir(dataDir,id){return f_runDir(dataDir,id);}
export function i_readRun(dataDir,id){try{return JSON.parse(fs.readFileSync(path.join(f_runDir(dataDir,id),'run.json'),'utf8'));}catch(e){throw new i_AtbError(`构建发布运行读取失败：${e.message}`);}}
export function i_listRuns(dataDir,bldId){
 if(!fs.existsSync(f_runsRoot(dataDir)))return [];
 return fs.readdirSync(f_runsRoot(dataDir)).filter(id=>/^BPUB-[a-f0-9-]{36}$/.test(id)).map(id=>i_readRun(dataDir,id)).filter(r=>!bldId||r.bldId===bldId).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}
// REQ-20260929-002：已发布汇总（publishedByBld）/ 写守卫（assertUnpublished）/ 只读口径
//（PUBLISHED_READ_ONLY）迁至 build-store（确认动作直接写版本计划发布态——落账口径随本条目
// 换基准，见 build-store.publishedByBld 并集口径），本文件不再持有，避免 build-store 与本
// 模块双向依赖。
export function i_createRun(dataDir,input){
 if(!/^[A-Za-z0-9][A-Za-z0-9._+-]{0,31}$/.test(input.version||''))throw new i_AtbError('发行版本号非法');
 const runs=i_listRuns(dataDir);
 if(runs.some(r=>['running','prechecking'].includes(r.status)))throw new i_AtbError('当前项目已有活动发布');
 if(runs.some(r=>r.version===input.version&&r.status==='succeeded'))throw new i_AtbError('该发行版本已发布');
 // REQ-20260929-002：执行阶段已删除——新发布运行不再产生 stages / targets / directories
 // 数据（存量旧运行的既有字段原样保留读取，不迁移）。
 const run={...input,id:`BPUB-${crypto.randomUUID()}`,status:'draft',createdAt:new Date().toISOString(),logs:[],precheck:null,cancelRequested:false};
 fs.mkdirSync(f_runDir(dataDir,run.id),{recursive:true});i_writeJsonAtomic(path.join(f_runDir(dataDir,run.id),'run.json'),run);return run;
}
export function i_updateRun(dataDir,id,change){const run=i_readRun(dataDir,id);change(run);run.updatedAt=new Date().toISOString();i_writeJsonAtomic(path.join(f_runDir(dataDir,id),'run.json'),run);return run;}
export function i_fingerprint(value){return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');}
export function i_directoryInfo(run,target){
 if(!['webapp','site'].includes(target))throw new i_AtbError('未知发布目录');
 const saved=run.directories?.[target];
 if(!saved?.path)return {path:null,available:false,reason:run.status==='running'?'生成中':run.status==='succeeded'?'未记录（待确认）':run.status==='failed'?`未生成：${run.error?.message||'阶段未完成'}`:'尚未生成'};
 try{if(!path.isAbsolute(saved.path)||!fs.statSync(saved.path).isDirectory())throw Error('目录不存在');fs.accessSync(saved.path,fs.constants.R_OK|fs.constants.X_OK);return {...saved,available:true,reason:null};}catch(e){return {...saved,available:false,reason:`目录不可访问：${e.message}`};}
}
