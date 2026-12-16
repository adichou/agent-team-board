// BUG-20260916-001：构建发布执行器。所有变更仅在确认计划后执行，预检只读。
// REQ-20260929-002：发布删除全部执行阶段（源码推送 / Web App 构建与回验 / 官网构建与回验）
// 与构建识别（profile）——发布收敛为「检查 → 二次确认 → 更新版本计划状态」：确认通过后仅
// 将版本计划置为「已发布」（发布时间取确认时点），全程无 git push、无官网仓库构建、无本机
// 回验；发布不再要求源码远端与官网仓库配置。存量旧运行（含阶段 / 目标 / 目录数据）原样兼容。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
const { execFile } = liteChildProcess;
// REQ-20261214-002：网页验证等待上限的定时器（i_startNpmWebAuth 内 setTimeout/clearTimeout）改走
// lite-timer 门面——未 mock 时原样转发原生定时器（线上行为不变），测试 t_mock 冻结 Node 时钟后
// 等待上限只在测试推进时到时，SC-8-01 不再依赖真实时间竞速。
import { setTimeout, clearTimeout } from 'litenvi-node/lite-timer.mjs';
import { promisify } from 'node:util';
import { i_AtbError, i_completeItemOnRelease, i_listItems } from './core.mjs';
import { i_commitPaths, i_MAIN_BRANCH, i_resolveMainBranch } from './git-flow.mjs';
import { i_createRun, i_directoryInfo, i_fingerprint, i_listRuns, i_readConfig, i_readRun, i_releaseTargetOf, i_runDir, i_updateRun } from './build-publish-store.mjs';
import { i_occupiedItemMap, i_readVersion, i_recordReleaseConfirm, i_rollbackReleaseConfirm } from './build-store.mjs';
import { i_DOCS_FLOW_LABEL, i_evaluateDocsFlow, i_evaluateDocsState } from './publish-flow.mjs';
import { i_createBetaAdapter } from './beta-flow.mjs';
import { i_summaryMarksForVer } from './docs-summary-store.mjs';
import { i_translateMarksForVer } from './docs-translate-store.mjs';
import { i_scanLocalDeps, i_localDepsMessage } from './build-local-deps.mjs';
import { i_changedDeps, i_specKind, i_depPassMessage, i_depMissingMessage, i_depUnverifiableMessage } from './build-dep-versions.mjs';
import { i_removeWorktree, i_runMainTest } from './build-main-test.mjs';
import { i_ensureMainTestBug } from './cron-tasks.mjs';
const exec=promisify(execFile);
const active=new Map();
// git 一律经 lite-git 门面（默认原样本机 spawnSync，测试可 mock 换内存实现）；口径与 command
// 的 execFile 相同——失败带 stderr 抛错、成功取 stdout（调用侧 await 兼容同步返回）
// REQ-20261201-010：命令被超时 / 信号打断（没有退出码）时抛出的错误带 unknown=true——推送
// 一侧据此先查远端再决定按成功、重推还是「结果待核对」处理（SPEC-08）。
const f_gitUnknown=(r)=>r.status===null||!!r.signal||['ETIMEDOUT','ESOCKETTIMEDOUT'].includes(String(r.error?.code||'')); // 超时 / 被信号打断：没有可信退出码
// BUG-20261210-004：失败原因摘要以「报错行」为准。npm publish 失败会先把几千字符的 Tarball
// Contents 文件清单打到 stderr、git push 失败先打传输进度行（Enumerating / Writing objects 等），
// 真实报错都排在末尾——旧实现从开头截断正好把报错丢掉，用户看到的是清单中段的两个半行（2.0.0
// 发布现场即「npm notice 9.0kB …」）。提取口径：优先取命中报错前缀的行（npm 的 npm error 行；
// git 的 error: / fatal: / hint: 与 ! 开头的远端拒绝标记），取不到报错行时退回 stderr 末尾内容；
// 超长按现有 300 字摘要上限在末尾截断并以「…」标注（不在半行中间无声截断）；空输出沿用「未提供
// 错误信息」兜底。git 末尾保留 4 行：报错块（拒绝行 / 原因行 / hint 提示）常有 3 行以上。
const f_commandReason=(stderr,reErr,tailLines)=>{const lines=String(stderr||'').split('\n').map((l)=>l.trim()).filter(Boolean);const hits=lines.filter((l)=>reErr.test(l));const text=(hits.length?hits:lines.slice(-tailLines)).join('；')||'未提供错误信息';return text.length>300?`${text.slice(0,297)}…`:text;};
const f_npmReason=(stderr)=>f_commandReason(stderr,/npm error/,2); // npm 报错行优先，取不到退回末两行
const f_gitReason=(stderr)=>f_commandReason(stderr,/^(?:error|fatal|hint):|^! /,4); // git 拒绝块优先，取不到退回末四行
const f_git=(root,...args)=>{const r=liteChildProcess.spawnSync('git', args,{cwd:root,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});if(r.status!==0)throw Object.assign(new i_AtbError(`git ${args[0]} 失败：${f_gitReason(String(r.stderr||r.error||''))}`),{unknown:f_gitUnknown(r)});if(f_gitUnknown(r))throw Object.assign(new i_AtbError(`git ${args[0]} 结果不明：命令超时或被中断`),{unknown:true});return String(r.stdout||'').trim();};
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
// REQ-20261213-004 私有：按提交号读 main 历史（合并前基线）上的 package.json。读不到（提交
// 被改写 / 基线无清单等）或解析失败一律返回 null，由调用方按「无基线」口径回退确认 main 全部
// 依赖——回退的检查范围只多不少，安全侧不是放行。
function f_manifestAt(root,sha){
 const r=liteChildProcess.spawnSync('git',['show',`${String(sha).toLowerCase()}:package.json`],{cwd:root,encoding:'utf8',timeout:60000});
 if(r.status!==0)return null;
 try{return JSON.parse(String(r.stdout||''));}catch{return null;}
}
// REQ-20261213-004 私有：确认一个依赖版本在 npm 仓库存在——在项目根执行 `npm view <包名>@<版本声明>
// version`（SPEC-02），沿用项目自身的 npm 仓库配置（与安装依赖同源，命令里不指定 --registry）。
// 每次查询超时默认 30 秒（SPEC-02），超时按「无法确认」处理。非零回包不抛出，由调用方按
// 「版本不存在 / 无法确认」分派（与 f_npmExec 同模式，命令账本可观测）。
const f_NPM_VIEW_TIMEOUT_MS=30000;
async function f_npmView(root,name,spec){
 try{const r=await exec('npm',['view',`${name}@${spec}`,'version'],{cwd:root,encoding:'utf8',timeout:f_NPM_VIEW_TIMEOUT_MS,maxBuffer:1024*1024});return {status:0,stdout:String(r.stdout||''),stderr:''};}
 catch(e){return {status:1,stdout:String(e.stdout||''),stderr:String(e.stderr||e.message||'').trim()};}
}
// REQ-20261213-004 私有：发布检查项「依赖版本是否存在」——只读：把 main 现清单与版本记录里
// 记的合并前 main 头（merge.baselineMainSha）上的清单对比，凡新增或改过版本声明的依赖逐个
// npm view 确认；只被移除的依赖不查；没有变化不查（明细写明未查询仓库，全程不访问网络）。
// 基线读不到（功能上线前的旧版本计划、提交不可读等）按 main 全部依赖确认并在明细说明；
// file:/link: 交给既有「main 本地依赖」检查项不重复报告；git 地址、workspace:、npm: 别名、
// latest 等形态列入「未校验」不查询。npm 明确答复找不到该版本（E404 / NOT_FOUND）按 SPEC-04
// 抛错（点名依赖并给处理指引）；其余失败与超时按 SPEC-05 抛错（无法确认，带报错摘要）；通过
// 返回明细文案。检查不写任何引用与文件，也不读取发布计划。
async function f_checkDepVersions(dataDir,root,run){
 const manifest=f_mainManifestOf(root);
 if(!manifest)return '无 package.json（非 Node 项目），未检测依赖';
 let baseline=null;
 try{
  const sha=String(i_readVersion(dataDir,run.bldId)?.merge?.baselineMainSha||'');
  if(/^[0-9a-f]{40}$/.test(sha))baseline=f_manifestAt(root,sha);
 }catch{baseline=null;} // 版本记录缺失（旧发布运行等）：按无基线口径回退
 const hasBaseline=!!baseline;
 const changed=i_changedDeps(manifest,hasBaseline?baseline:{});
 const unchecked=changed.filter((d)=>i_specKind(d.spec)==='unchecked');
 const queryable=changed.filter((d)=>i_specKind(d.spec)==='queryable'); // local（file:/link:）不查不列，既有检查项负责
 if(!queryable.length)return i_depPassMessage({hasBaseline,confirmedCount:0,unchecked});
 const results=await Promise.all(queryable.map(async(d)=>({...d,...(await f_npmView(root,d.name,d.spec))})));
 const missing=results.filter((r)=>r.status!==0&&/E404|NOT_FOUND/i.test(r.stderr));
 const unverifiable=results.filter((r)=>r.status!==0&&!/E404|NOT_FOUND/i.test(r.stderr)).map((r)=>({...r,reason:f_npmReason(r.stderr)}));
 if(missing.length)throw new i_AtbError(i_depMissingMessage(missing));
 if(unverifiable.length)throw new i_AtbError(i_depUnverifiableMessage(unverifiable));
 return i_depPassMessage({hasBaseline,confirmedCount:results.length,unchecked});
}
// REQ-20261127-003 npm 发布项目识别（SPEC-01）：项目根 package.json 配置 publishConfig.registry
// 才启用 npm 发布；缺清单 / 未配置 / 读取失败一律按未配置处理——发布行为与现状完全一致（零回归）。
const f_npmConfigOf=(root)=>{try{const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));const registry=String(pkg?.publishConfig?.registry||'').trim();return pkg.name&&registry?{name:String(pkg.name),version:String(pkg.version||''),registry}:null;}catch(e){console.warn(`npm 发布配置读取失败（按未配置处理）：${e.message}`);return null;}};
// 内部：面向 state 接口的项目 npm 发布配置（前端据此显示「发布到 npm」入口）。
export function i_npmPublishConfigOf(root){const npm=f_npmConfigOf(root);return npm?{configured:true,...npm}:{configured:false};}
// REQ-20261201-004：版本号回写与本地版本包。检查阶段只读清单（SPEC-02），不再打包；
// 确认后才回写 package.json / package-lock.json（SPEC-04）并 npm pack（SPEC-05）。
// 发行号按 SemVer 2.0.0「主.次.修订」形式校验（允许预发布号与构建号）。这里没有引入 semver
// 依赖：只有这一处校验，用官方规范的正则即可，避免为单点用法新增依赖和锁文件变更。
const f_SEMVER_RE=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;
const f_manifestFile=(root)=>path.join(root,'package.json');
const f_lockFile=(root)=>path.join(root,'package-lock.json');
// 私有：读项目根 package.json。返回 null 表示没有 package.json（非 Node 项目，不启用版本检查项）；
// 读不到或不是合法 JSON 时抛错，由检查项列为不通过（SPEC-09）。
function f_readManifest(root){
 const file=f_manifestFile(root);
 if(!fs.existsSync(file))return null;
 try{return JSON.parse(fs.readFileSync(file,'utf8'));}
 catch(e){throw new i_AtbError(`无法读取项目 package.json：${e.message}`);}
}
// 私有：项目根是否存在 package-lock.json（存在时回写同步更新，不存在不新建）。
const f_hasLockFile=(root)=>!!fs.statSync(f_lockFile(root),{throwIfNoEntry:false})?.isFile();
// BUG-20261215-012：插件清单（各宿主 plugin.json）——发布写回版本号时与 npm 包一起对齐，
// 否则包升版后宿主市场仍按清单旧版本判断「没有新版」。路径固定为三份标准位置，不做可配置
// 列表（本单范围边界）；清单不存在（多数用 ATB 管理的项目）自然不参与。
const f_PLUGIN_MANIFESTS=['.zcode-plugin/plugin.json','.claude-plugin/plugin.json','.codex-plugin/plugin.json'];
// 私有：项目根里实际存在的插件清单（相对路径，保序）。
const f_existingManifests=(root)=>f_PLUGIN_MANIFESTS.filter((p)=>!!fs.statSync(path.join(root,p),{throwIfNoEntry:false})?.isFile());
// 私有：本次发布要写回的「版本文件」全集——package.json、lock（存在时）与存在的插件清单。
// 写回、脏检查、提交 pathspec 与 main 写回四处共用同一清单，避免再次漏项。
const f_versionFilePaths=(root)=>['package.json'].concat(f_hasLockFile(root)?['package-lock.json']:[]).concat(f_existingManifests(root));
// 私有：npm 产物文件名「<包名>-<版本>.tgz」；scoped 包名去掉 @ 并把 / 换成 -（SPEC-03）。
const f_tarballName=(name,version)=>`${String(name).replace(/^@/,'').replace(/\//g,'-')}-${version}.tgz`;
// 私有：版本检查项（SPEC-02/08/09）——只读：校验发行号形式、清单可用且有包名与版本；带仓库的
// 继续核对 private 与仓库地址。通过时返回确认窗与执行阶段要用的信息；不改动文件、不打包。
function f_checkVersionItem(root,run){
 const release=String(run.version||'');
 if(!f_SEMVER_RE.test(release))throw new i_AtbError(`发行号 ${release||'（空）'} 不是合法版本号（需形如 1.2.0，可带预发布号如 1.2.0-beta.1）`);
 const pkg=f_readManifest(root);
 if(!pkg||typeof pkg!=='object'||Array.isArray(pkg))throw new i_AtbError('package.json 内容不是 JSON 对象');
 if(!pkg.name||typeof pkg.name!=='string')throw new i_AtbError('package.json 缺少包名（name）');
 if(typeof pkg.version!=='string')throw new i_AtbError('package.json 缺少版本号（version）');
 const name=pkg.name,current=pkg.version;
 const registry=String(pkg?.publishConfig?.registry||'').trim();
 if(registry){
  if(pkg.private===true)throw new i_AtbError('package.json 标记 private:true：私有包不能发布到 npm');
  let origin;try{origin=new URL(registry);}catch{throw new i_AtbError(`npm 仓库地址无效（需要 HTTP(S) URL）：${registry}`);}
  if(!['http:','https:'].includes(origin.protocol)||origin.username||origin.password||origin.search||origin.hash)throw new i_AtbError(`npm 仓库地址无效（需要不含凭据、查询和片段的 HTTP(S) URL）：${registry}`);
  return {name,current,version:release,registry:origin.href,local:false,filename:f_tarballName(name,release),hasLock:f_hasLockFile(root)};
 }
 return {name,current,version:release,registry:null,local:true,filename:f_tarballName(name,release),hasLock:f_hasLockFile(root)};
}
// 私有：在已通过 JSON.parse 校验的文本里定位每个值所在的键路径与字符区间（只定位、不改写），
// 供回写时精确替换 version 字面量、其他字节（缩进 / 顺序 / 末尾换行）原样保留。
function f_jsonValueSpans(text){
 const spans=[];let i=0;
 const ws=()=>{while(i<text.length&&/\s/.test(text[i]))i++;};
 // 文本在字符串中途结束（截断 / 缺右引号 / 末尾多逗号后直接结束）时必须抛错：此前扫描会越过
 // 末尾永不停止，确认发布触发回写后服务进程 CPU 占满、无法响应信号（QA run-20261206-120558-caab，
 // 违反 SPEC-11「回写失败要发布失败并显示原因」）。错误经 f_replaceVersionIn 包装为「不是合法 JSON」。
 const str=()=>{const s=i;i++;for(;;){if(i>=text.length)throw new Error('字符串没有闭合');const c=text[i];if(c==='\\'){i+=2;continue;}i++;if(c==='"')break;}return JSON.parse(text.slice(s,i));};
 const value=(p)=>{
  ws();const c=text[i];
  if(c==='{'){i++;ws();if(text[i]!=='}'){for(;;){ws();const k=str();ws();i++;value([...p,k]);ws();if(text[i]===','){i++;continue;}break;}}i++;return;}
  if(c==='['){i++;ws();if(text[i]!==']'){let n=0;for(;;){value([...p,n]);ws();if(text[i]===','){i++;n++;continue;}break;}}i++;return;}
  const s=i;if(c==='"')str();else while(i<text.length&&!/[,\]}\s]/.test(text[i]))i++;
  spans.push({path:p,start:s,end:i});
 };
 value([]);
 return spans;
}
// 私有：把 JSON 文本里指定键路径（如 ['version']、['packages','','version']）的值替换为
// version；路径不存在时跳过（不新增字段）。文本不是合法 JSON 时抛错。
function f_replaceVersionIn(text,paths,version){
 let spans;try{spans=f_jsonValueSpans(text);}catch(e){throw new i_AtbError(`不是合法 JSON（${String(e.message||e).slice(0,200)}）`);}
 const hits=paths.map((p)=>spans.filter(s=>s.path.length===p.length&&s.path.every((k,j)=>k===p[j]))).flat().sort((a,b)=>b.start-a.start);
 let out=text;
 for(const h of hits)out=out.slice(0,h.start)+JSON.stringify(version)+out.slice(h.end);
 return out;
}
// 私有：确认后回写版本号（SPEC-04 / 11 / 14）。顺序：全部版本文件先读入内存算出新内容（任何
// 一份读失败时还没写任何东西）→ 逐个写入；任一文件写失败时把本次已写过的文件恢复原文（恢复
// 也失败时在错误里说明，请手工检查）。版本已一致时新内容等于原文，写入不改变文件内容；没有
// lock 文件不新建。
// BUG-20261215-012：插件清单与 npm 包同一写回口径——存在的清单逐份读入（读取失败与 package.json
// 同口径：整体失败、一个文件都不写，错误点名清单路径）；清单不是合法 JSON 或缺 version 字段时
// 跳过该清单（不改、不新增字段，不因清单问题让写回失败），以 skipped 返回给调用方在步骤说明
// 列明「未更新的清单」；健康清单只精确替换 version 字段，其他内容与格式原样保留。
function f_writeBackVersions(root,release){
 const pkgFile=f_manifestFile(root),lockFile=f_lockFile(root);
 let pkgText;try{pkgText=fs.readFileSync(pkgFile,'utf8');}catch(e){throw new i_AtbError(`无法读取 package.json：${e.message}`);}
 const pkgNew=f_replaceVersionIn(pkgText,[['version']],release);
 const hasLock=f_hasLockFile(root);
 let lockText=null,lockNew=null;
 if(hasLock){
  try{lockText=fs.readFileSync(lockFile,'utf8');}catch(e){throw new i_AtbError(`无法读取 package-lock.json：${e.message}`);}
  lockNew=f_replaceVersionIn(lockText,[['version'],['packages','','version']],release);
 }
 const skipped=[];
 const manifests=f_existingManifests(root).map((rel)=>{
  let text;try{text=fs.readFileSync(path.join(root,rel),'utf8');}catch(e){throw new i_AtbError(`无法读取插件清单 ${rel}：${e.message}`);}
  let parsed;try{parsed=JSON.parse(text);}catch{skipped.push({path:rel,reason:'不是合法 JSON'});return null;}
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||typeof parsed.version!=='string'){skipped.push({path:rel,reason:'缺少 version 字段'});return null;}
  return {rel,text,newText:f_replaceVersionIn(text,[['version']],release)};
 }).filter(Boolean);
 // REQ-20261212-005：内容没变（版本已一致）时不写文件——mtime 与字节都保持原样。
 // BUG-20261215-012：写失败时恢复本次已写过的文件（与既有「lock 写失败恢复 package.json」同口径，
//  推广到插件清单）。
 const written=[];
 const writeOne=(file,content,original,label)=>{
  try{fs.writeFileSync(file,content);}
  catch(e){
   let ok=true;
   for(const w of written){try{fs.writeFileSync(w.file,w.text);}catch{ok=false;}}
   throw new i_AtbError(`无法写入 ${label}：${e.message}${written.length&&!ok?'（已写过的文件恢复失败，请手工检查）':''}`);
  }
  written.push({file,text:original});
 };
 if(pkgNew!==pkgText)writeOne(pkgFile,pkgNew,pkgText,'package.json');
 if(lockNew!==null&&lockNew!==lockText)writeOne(lockFile,lockNew,lockText,'package-lock.json');
 for(const m of manifests)if(m.newText!==m.text)writeOne(path.join(root,m.rel),m.newText,m.text,`插件清单 ${m.rel}`);
 return {pkgFile,lockFile,hasLock,skipped};
}
// 私有：确认后打包（SPEC-05 / 12 / 13）——在项目根 npm pack 到发布运行目录，并核对返回的
// 包名 / 版本 / 文件名与产物文件。非零退出或核对失败均抛错（kind: pack / verify），由调用方把
// 运行置为失败并带上原因。
async function f_packToRunDir(dataDir,root,run){
 const npm=run.npm,dest=i_runDir(dataDir,run.id);fs.mkdirSync(dest,{recursive:true});
 const r=await f_npmExec(root,['pack','--json','--pack-destination',dest]);
 if(r.status!==0)throw Object.assign(new i_AtbError(`npm pack 失败：${f_npmReason(r.stderr)}`),{kind:'pack'});
 let info=null;try{info=JSON.parse(r.stdout);}catch{info=null;} // 输出不是 JSON：按产物核对失败处理
 const first=Array.isArray(info)?info[0]:null;
 const expect=`${npm.name}@${npm.version}（${npm.filename}）`;
 if(!first?.filename||first.name!==npm.name||first.version!==npm.version||first.filename!==npm.filename)throw Object.assign(new i_AtbError(`npm pack 产物校验失败：期望 ${expect}，实际 ${first?.name||'?'}@${first?.version||'?'}（${first?.filename||'无文件名'}）`),{kind:'verify'});
 if(!fs.statSync(path.join(dest,first.filename),{throwIfNoEntry:false})?.isFile())throw Object.assign(new i_AtbError(`npm pack 产物缺失：运行目录里找不到 ${first.filename}`),{kind:'verify'});
 return {...npm,tarball:path.join(dest,first.filename)};
}
// REQ-20261127-003 结果不明识别（SPEC-04）：npm 超时 / 连接中断类错误代表响应未达、上传结果
// 未知；其余（E403 禁止、EPUBLISHCONFLICT 冲突等）为仓库明确拒绝——保持未发布并展示原因（SPEC-03）。
const f_NPM_UNKNOWN_RE=/ETIMEDOUT|ECONNRESET|ECONNREFUSED|ECONNABORTED|EAI_AGAIN|EPIPE|socket hang up|network/i;
// 私有：去除 ANSI 转义序列（网页验证给 npm 套伪终端后 stdout 变终端，npm 会开启颜色输出）。
const f_ANSI_RE=/\u001b\[[0-9;?]*[A-Za-z]/g;
// REQ-20261210-005 两步验证识别：npm 对「需要一次性验证码」的 401 拒绝。属于仓库明确拒绝（不是
// 结果不明），不转入「待核对」对账；失败时给 npm 步骤带 otpRequired 标记，发布页签据此呈现验证
// 面板。验证码值与验证网址不落盘（SC-4）。
// REQ-20261210-005（SC-1 共存轮收窄）：真实 npm 对一切 EOTP 失败输出规范化文案（error-message.js
// 用固定文案替换原始消息）——「code EOTP 行 + 规范句」同时出现才认定两步验证；只有 EOTP 字样 /
// one-time password 文案的输出不可能出自真实 npm，按既有明确失败路径呈现（与 BUG-20261210-004/005
// 已确认用例共存）。
const f_EOTP_CODE_RE=/^npm error code EOTP\b/m;
const f_EOTP_SUMMARY_RE=/^npm error This operation requires a one-time password from your authenticator\./m;
const f_isEotp=(stderr)=>{const s=String(stderr||'').replace(f_ANSI_RE,'');return f_EOTP_CODE_RE.test(s)&&f_EOTP_SUMMARY_RE.test(s);};
// 私有：EOTP 错误摘要——取 npm error 行去前缀、去错误码行，保留完整原句。不沿用「末两行」
// 截断口径：面板错误区需要完整展示「one-time password from your authenticator」与 --otp 指引句
//（自行提取，不依赖失败原因截断的修复进度）。
const f_eotpReason=(stderr)=>{const lines=String(stderr||'').replace(f_ANSI_RE,'').split('\n').map((l)=>l.trim()).filter((l)=>/^npm error/i.test(l)).map((l)=>l.replace(/^npm error/i,'').trim()).filter(Boolean).filter((l)=>!/^code\s/i.test(l));return (lines.join('；')||'npm 需要两步验证').slice(0,600);};
// 私有：EOTP 拒绝收尾（REQ-20261210-005 SC-1）——npm 步骤失败并带 otpRequired 标记（持久化，
// 重开页面面板仍在），运行保持失败终态、版本保持已发布，既有重试资格不变。
function f_markEotp(dataDir,id,stderr){
 const message=`npm 发布需要两步验证：${f_eotpReason(stderr)}`;
 f_stepFailed(dataDir,id,'npm',message);
 f_stepPatch(dataDir,id,'npm',{otpRequired:true});
 return i_updateRun(dataDir,id,r=>{r.status='failed';r.npmPending=false;r.error={message,kind:'eotp'};});
}
// BUG-20261215-009 登录态查询（EXPECT-01）：在 npm 发布将要使用的仓库上执行 `npm whoami
// --registry <仓库>`（与 f_npmExec 同一命令门面，命令账本可观测）。退出 0 → 已登录（stdout 即
// 账号名）；错误码为 E401（含凭证失效）或 ENEEDAUTH（完全未登录）→ 未登录；其余（网络类等）
// → 未能确认，登录态未知。只查询：不上传、不改写 ~/.npmrc。
const f_NPM_AUTH_CODE_RE=/^npm error code (?:E401|ENEEDAUTH)\b/m;
// whoami 与依赖版本查询同一短超时（30 秒）：预检不因网络悬挂拖住整个发布检查
async function f_npmWhoamiState(root,registry){
 const r=await f_npmExec(root,['whoami','--registry',registry],{timeoutMs:30000});
 if(r.status===0){const account=String(r.stdout||'').trim();return account?{state:'logged-in',account}:{state:'unknown'};}
 return f_NPM_AUTH_CODE_RE.test(String(r.stderr||''))?{state:'logged-out'}:{state:'unknown'};
}
// 私有：凭证失效收尾（BUG-20261215-009 EXPECT-02）——npm 步骤失败并带 authRequired 标记
//（与 otpRequired 同构：持久化、失败终态、版本保持已发布、重试资格不变），运行错误
// kind: 'npm-auth'；完整原始 stderr 留痕（BUG-20261210-004 口径不变），发布页签据此呈现
//「登录 npm」入口。
function f_markNpmAuth(dataDir,id,registry,stderr){
 const message=`npm 发布失败：未登录或登录凭证已失效（仓库：${registry}），请登录后重试`;
 f_stepFailed(dataDir,id,'npm',message);
 f_stepPatch(dataDir,id,'npm',{authRequired:true});
 return i_updateRun(dataDir,id,r=>{r.status='failed';r.npmPending=false;r.error={message,stderr,kind:'npm-auth'};});
}
// f_npmReason 摘要函数已上移到文件头部 f_commandReason 处（BUG-20261210-004：npm 报错行优先）。
// 私有：全量测试失败用例名列表（BUG-20261203-010 EXPECT-01：失败原因必须列出失败用例名，
// 只报数量无法另单追踪）。最多列 5 个、超出以「等 N 个」收尾，整体截断到 300 字防刷屏。
const f_failureNames=(failures)=>{
 const names=(Array.isArray(failures)?failures:[]).map((f)=>String(f&&f.name||'').trim()).filter(Boolean);
 if(!names.length)return '';
 const shown=names.slice(0,5).join('、');
 const text=names.length>5?`${shown} 等 ${names.length} 个`:shown;
 return text.length>300?`${text.slice(0,297)}…`:text;
};
// 私有：执行 npm 命令（异步 execFile 门面，命令账本可观测）；非零回包不抛出，由调用方按
// 明确失败 / 结果不明分派。BUG-20261210-004：失败回包不再从开头截断 stderr——npm publish 的
// 真实报错排在输出末尾（前面是几千字符的文件清单），完整 stderr 供「明确拒绝 / 结果不明」判定
//（f_NPM_UNKNOWN_RE）、提示摘要（f_npmReason）与失败运行记录留痕使用。
async function f_npmExec(root,args,{timeoutMs=600000}={}){
 try{const r=await exec('npm',args,{cwd:root,encoding:'utf8',timeout:timeoutMs,maxBuffer:8*1024*1024});return {status:0,stdout:String(r.stdout||''),stderr:''};}
 catch(e){return {status:1,stdout:String(e.stdout||''),stderr:String(e.stderr||e.message||'').trim()};}
}
// REQ-20261201-010（SPEC-06）：发布动作清单的步骤。键与界面 data-rel-step 一一对应；
// status 取 pending / running / done / failed / skipped，detail 是成功或跳过时的说明，
// error 是失败原因。清单记在运行记录里：重试时已成功 / 已跳过的步骤不重做（SPEC-07）。
// REQ-20261212-005：清单由五步扩为七步——main 全量测试之后插入「写回版本号并提交」（writeback）
// 与「打包」（pack）。写回挪到测试通过之后：测试失败时版本文件一个字节都不动，看板目录不留
// 未提交改动；通过后才在看板目录（dev）写回并提交、把同一版本号提交进 main，再用提交后的文件打包。
const f_STEP_KEYS=['main-test','writeback','pack','push-main','push-dev','released','npm'];
const f_STEP_LABELS=(mainBranch)=>({'main-test':'main 全量测试',writeback:'写回版本号并提交',pack:'打包','push-main':`推送 ${mainBranch} 到 origin`,'push-dev':'推送 dev 到 origin','released':'版本计划置为已发布','npm':'发布到 npm'});
// REQ-20261212-005：没有 package.json 的项目，写回并提交、打包两步按跳过展示的说明
const f_SKIP_WRITEBACK='项目没有 package.json，不写回版本号';
const f_SKIP_PACK='项目没有 package.json，不打包';
// 私有：版本文件（package.json、lock、存在的插件清单）相对 HEAD 是否有未提交改动（有才需要
// 提交；版本已一致时不产生空提交）。
function f_versionFilesDirty(root){
 return !!f_git(root,'status','--porcelain','--',...f_versionFilePaths(root));
}
// REQ-20261212-005 私有：在给定检出目录里把版本号写回并提交（恰好一个提交、只含版本文件）。
// 写回沿用 f_writeBackVersions（只替换 version，规则不变）；BUG-20261215-012 起提交范围共用
// f_versionFilePaths——含存在的插件清单（异常清单未被改动，不会进入提交）。版本已一致（版本
// 文件相对 HEAD 没有差异）时不改动、不提交，committed 为 null；有差异时提交，committed 为提交
// 号。两种情况都返回 skipped（写回跳过的异常清单，供步骤说明列明）。
function f_writeBackAndCommit(root,release,subject){
 const {skipped}=f_writeBackVersions(root,release);
 if(!f_versionFilesDirty(root))return {committed:null,skipped};
 return {committed:i_commitPaths(root,f_versionFilePaths(root),subject).hash,skipped};
}
// REQ-20261212-005 私有：版本号提交进 main（方案 A）。main 的历史由版本计划逐条重放形成，
// dev 上的提交不能直接合并进来（会带入无关提交），所以在 main 的临时工作树里对 main 上的版本
// 文件做同样的写回并提交——main 恰好新增一个只改版本号的提交，主题与 dev 上保持一致。
// 全程不切换看板目录所在的分支，结束后清理工作树。
// BUG-20261215-012：main 上的插件清单同一口径——main 与包都已是发行号（且 main 上的清单没有
// 「版本落后」待改）时不提交，committed 为 null；main 上存在的清单在工作树里走同一写回（异常
// 清单同样跳过），skipped 一并返回。main 上没有 package.json 时整步跳过（现状）。
function f_writeBackToMain(root,run,mainBranch,subject){
 const release=run.version;
 const shown=(file)=>{
  const r=liteChildProcess.spawnSync('git',['show',`refs/heads/${mainBranch}:${file}`],{cwd:root,encoding:'utf8',timeout:60000});
  if(r.status!==0)return null;
  try{return JSON.parse(String(r.stdout||''));}catch(e){throw new i_AtbError(`main 分支 ${file} 解析失败：${String(e.message||e).slice(0,200)}`);}
 };
 const pkg=shown('package.json');
 if(!pkg)return {committed:null,skipped:[]};
 const mainLock=shown('package-lock.json');
 const lockCurrent=!mainLock||[mainLock.version,mainLock.packages?.['']?.version].every((v)=>typeof v!=='string'||v===release);
 // main 上的清单版本是否落后（写回可改）——损坏（不是合法 JSON）或缺 version 字段的清单与写回
 // 侧的跳过口径一致：不算「需改动」，留给写回跳过并列明；main 上没有的清单不参与。
 const shownManifest=(file)=>{
  const r=liteChildProcess.spawnSync('git',['show',`refs/heads/${mainBranch}:${file}`],{cwd:root,encoding:'utf8',timeout:60000});
  if(r.status!==0)return null;
  try{return JSON.parse(String(r.stdout||''));}catch{return undefined;} // undefined＝损坏清单
 };
 const manifestStale=f_PLUGIN_MANIFESTS.some((rel)=>{
  const m=shownManifest(rel);
  return !!m&&typeof m==='object'&&!Array.isArray(m)&&typeof m.version==='string'&&m.version!==release;
 });
 if(pkg.version===release&&lockCurrent&&!manifestStale)return {committed:null,skipped:[]};
 // 工作树放在项目目录之外：与 main 全量测试的隔离目录同一父目录（.atb-main-test/<项目名>），结束后一并清理
 const worktree=path.join(path.dirname(root),'.atb-main-test',path.basename(root),`version-${run.bldId||run.id||Date.now()}`);
 const added=liteChildProcess.spawnSync('git',['worktree','add',worktree,mainBranch],{cwd:root,encoding:'utf8',timeout:180000});
 if(added.status!==0)throw new i_AtbError(`创建 main 版本号工作树失败：${f_gitReason(String(added.stderr||added.error||''))}`);
 try{return f_writeBackAndCommit(worktree,release,subject);}
 finally{
  const notes=i_removeWorktree(root,worktree);
  if(notes.length)console.warn(`main 版本号工作树清理有问题（不改变提交结果）：${notes.join('；')}`);
 }
}
// REQ-20261212-005 私有：动作清单②「写回版本号并提交」——先在看板目录（dev）写回并提交，再把
// 版本号提交进 main。返回给界面看的说明（版本变化 / 已一致）。任一环节出错都归为写回失败
//（kind: writeback）：不打包、不推送，这一步记为失败并写明原因；排除故障后重试时，已提交的一侧
// 版本已一致、不会重复提交，只补另一侧。
// BUG-20261215-012：清单不是合法 JSON 或缺 version 字段时跳过并在说明里列明——dev 与 main 两侧
// 的跳过清单合并去重（同一路径只列一次），附在说明末尾：「；未更新的清单：<路径>（原因）…」。
async function f_writeBackStep(root,run){
 const subject=`chore: 写回版本号 ${run.version} ${run.bldId}`;
 let devCommitted=false,mainCommitted=false,skipped=[];
 try{
  const dev=f_writeBackAndCommit(root,run.version,subject);
  devCommitted=!!dev.committed;
  const main=f_writeBackToMain(root,run,f_mainBranchOf(root),subject);
  mainCommitted=!!main.committed;
  const seen=new Map();
  for(const s of [...dev.skipped,...main.skipped])if(!seen.has(s.path))seen.set(s.path,s.reason);
  skipped=[...seen].map(([path,reason])=>({path,reason}));
 }catch(e){
  throw Object.assign(new i_AtbError(`回写版本号失败：${String(e.message||e).replace(/^回写版本号失败：/,'')}`),{kind:'writeback'});
 }
 const notes=skipped.length?`；未更新的清单：${skipped.map((s)=>`${s.path}（${s.reason}）`).join('、')}`:'';
 return devCommitted||mainCommitted?`${run.npm.current} → ${run.version} · 已提交${notes}`:`已是 ${run.version}，不改动${notes}`;
}
// 私有：更新运行记录里某一步的状态（清单不存在或没有该步时不做任何事）。
function f_stepPatch(dataDir,id,key,patch){
 return i_updateRun(dataDir,id,r=>{const s=Array.isArray(r.steps)?r.steps.find(x=>x.key===key):null;if(s)Object.assign(s,patch);});
}
const f_stepRunning=(dataDir,id,key)=>f_stepPatch(dataDir,id,key,{status:'running',detail:null,error:null,at:null});
const f_stepDone=(dataDir,id,key,detail='')=>f_stepPatch(dataDir,id,key,{status:'done',detail,error:null,at:new Date().toISOString()});
const f_stepSkipped=(dataDir,id,key,detail='')=>f_stepPatch(dataDir,id,key,{status:'skipped',detail,error:null,at:null});
const f_stepFailed=(dataDir,id,key,error)=>f_stepPatch(dataDir,id,key,{status:'failed',detail:null,error:String(error||'').slice(0,600),at:new Date().toISOString()});
// 私有：步骤失败时把运行置为失败（extra 并入 error，如 npmPending / kind）。
function f_failRun(dataDir,id,error,extra){
 return i_updateRun(dataDir,id,r=>{r.status='failed';r.error={message:String(error?.message||error||'').slice(0,600),...(extra||{})};});
}
// 私有：对账主体（不加锁检查——由调用方持锁；start 对账段与 query 接口共用）。向同一仓库
// 查询同一精确版本（SPEC-04）：查到即视为已发布（补确认落账）；确认不存在才允许重新提交；
// 查询失败保留「待核对」——不再次提交，可再次查询。REQ-20261201-010 起版本在推送成功时
// 已置为已发布，这里的落账只是兜底，npm 一步的结果单独记在步骤清单里。
async function f_npmReconcile(dataDir,root,id){
 const run=i_readRun(dataDir,id),npm=run.npm;
 const view=await f_npmExec(root,['view',`${npm.name}@${npm.version}`,'version','--registry',npm.registry]);
 if(view.status===0){
  try{if(run.bldId)i_recordReleaseConfirm(dataDir,run.bldId,{runId:run.id});}
  catch(e){f_stepFailed(dataDir,id,'npm',`版本已在仓库，但发布确认落账失败（${e.message}）：请稍后再次查询`);return i_updateRun(dataDir,id,r=>{r.status='failed';r.npmPending=true;r.error={message:`版本已在仓库，但发布确认落账失败（${e.message}）：请稍后再次查询`};});}
  f_stepDone(dataDir,id,'npm','仓库已有该版本');
  return i_updateRun(dataDir,id,r=>{r.status='succeeded';r.npmPending=false;r.error=null;});
 }
 if(/E404|NOT_FOUND/i.test(view.stderr)){
  const message=`npm 发布失败：仓库确认该版本尚未发布（${f_npmReason(view.stderr)}）：可修正后重试`;
  f_stepFailed(dataDir,id,'npm',message);
  return i_updateRun(dataDir,id,r=>{r.status='failed';r.npmPending=false;r.error={message};});
 }
 const pending=`npm 发布结果待核对：仓库查询失败（${f_npmReason(view.stderr)}）；请稍后再次查询，确认前不会重复提交`;
 f_stepFailed(dataDir,id,'npm',pending);
 return i_updateRun(dataDir,id,r=>{r.status='failed';r.npmPending=true;r.error={message:pending};});
}
// 内部：结果待核对出口（发布页签「查询版本」与结果面板共用）——只查询、不提交。
export async function i_npmReconcile(dataDir,root,id){
 f_assertIdle(dataDir,id);
 const run=i_readRun(dataDir,id);
 if(!run.npm?.registry)throw new i_AtbError('该发布未配置 npm 仓库，无需查询');
 if(run.status==='succeeded')throw new i_AtbError('该版本已发布，无需查询');
 return f_npmReconcile(dataDir,root,id);
}
// 私有：npm 发布执行（第⑤步）——提交打包产物恰好一次；成功即本步成功；仓库明确拒绝时本步
// 失败、版本保持已发布（SPEC-05-1）；响应丢失等结果不明交仓库对账（不重复提交，SPEC-05-2）。
// BUG-20261210-005（EXPECT-02）：重试（precheck，npm 一步此前已失败）时上传前先向同一仓库查询
// 同一精确版本——查到即直接收口不再上传（人工已在外部发布的同一版本不重复提交）；确认不存在
// 才上传；查询失败转「待核对」、不提交（沿用 SPEC-05-2：确认不存在才允许重新提交）。
// 首次发布不预查，行为保持不变。
async function f_publishNpm(dataDir,root,id,{precheck=false}={}){
 const run=i_readRun(dataDir,id),npm=run.npm;
 if(precheck){
  const checked=await f_npmReconcile(dataDir,root,id);
  if(checked.status==='succeeded'||checked.npmPending)return {run:checked};
 }
 const pub=await f_npmExec(root,['publish',npm.tarball,'--registry',npm.registry]);
 if(pub.status!==0&&!f_NPM_UNKNOWN_RE.test(pub.stderr)){
  // REQ-20261210-005（SC-1）：两步验证被拒——npm 步骤带 otpRequired 标记，发布页签呈现验证面板；
  // 版本保持已发布、运行失败终态、既有重试资格不变。
  if(f_isEotp(pub.stderr))return f_markEotp(dataDir,id,pub.stderr);
  // BUG-20261215-009（EXPECT-02）：凭证失效与「仓库明确拒绝」区分开——错误码直接是 E401 /
  // ENEEDAUTH 即定性；报 404 时单看输出与「包不存在」不可区分（npm 对带失效凭证的发布故意回
  // 404），补一次登录态查询、答复「未登录」才定性为凭证失效，不臆断。定性后 npm 步骤带
  // authRequired 标记，发布页签呈现「登录 npm」入口。
  const s404=String(pub.stderr||'').replace(f_ANSI_RE,'');
  if(f_NPM_AUTH_CODE_RE.test(s404))return f_markNpmAuth(dataDir,id,npm.registry,pub.stderr);
  if(/^npm error code E404\b/m.test(s404)){
   const auth=await f_npmWhoamiState(root,npm.registry);
   if(auth.state==='logged-out')return f_markNpmAuth(dataDir,id,npm.registry,pub.stderr);
  }
  // BUG-20261210-004（EXPECT-02）：失败运行记录保留原始 stderr（开头清单片段 + 末尾完整报错行），
  // 用户凭运行记录即可定位真实报错，不必另翻 ~/.npm/_logs/；页面提示仍取摘要（f_npmReason）。
  const message=`npm 发布失败：${f_npmReason(pub.stderr)}`;
  f_stepFailed(dataDir,id,'npm',message);
  return i_updateRun(dataDir,id,r=>{r.status='failed';r.npmPending=false;r.error={message,stderr:pub.stderr};});
 }
 if(pub.status===0){
  try{if(run.bldId)i_recordReleaseConfirm(dataDir,run.bldId,{runId:run.id});}
  catch(e){console.warn(`npm 上传成功但发布确认落账失败，转入仓库对账：${e.message}`);return f_npmReconcile(dataDir,root,id);}
  f_stepDone(dataDir,id,'npm',`${npm.name}@${npm.version}`);
  return i_updateRun(dataDir,id,r=>{r.status='succeeded';r.error=null;});
 }
 console.warn('npm 发布响应不明（超时 / 中断），转入仓库对账');
 return f_npmReconcile(dataDir,root,id);
}
// 私有：两步验证重试的公共校验（REQ-20261210-005）——只在 npm 被 EOTP 拒绝后可用；产物沿用
// 同一 tarball（不重新打包）、前四步不重做。校验失败抛错由路由按请求失败反馈。
function f_otpTargetRun(dataDir,id){
 f_assertIdle(dataDir,id);
 const run=i_readRun(dataDir,id);
 if(!run.npm?.registry)throw new i_AtbError('该发布未配置 npm 仓库，无需两步验证');
 if(run.status==='succeeded')throw new i_AtbError('该版本已发布，无需再验证');
 if(!(Array.isArray(run.steps)?run.steps:[]).some((s)=>s.key==='npm'&&s.otpRequired))throw new i_AtbError('本次发布不需要两步验证');
 if(!run.npm.tarball||!fs.statSync(run.npm.tarball,{throwIfNoEntry:false})?.isFile())throw new i_AtbError('发布产物缺失：请重新预检并发布后再完成验证');
 return run;
}
// 私有：验证执行前的运行复位（REQ-20261210-005 SC-2）——运行回到进行中、npm 步骤进行中，
// 结束后进入终态；otpRequired 标记保留在步骤上。
function f_otpRestart(dataDir,id){
 i_updateRun(dataDir,id,r=>{r.status='running';r.error=null;r.npmPending=false;});
 f_stepRunning(dataDir,id,'npm');
 return i_readRun(dataDir,id);
}
// 内部：验证器验证码重试（REQ-20261210-005 SC-2 / SC-5）——以 `--otp=<验证码>` 只重跑 npm 步，
// 不重新预检、不重新二次确认（本运行的确认在发布时已完成）。验证码只进 npm 命令行参数，不写
// 运行记录（SC-4 同口径）；本地仅校验非空，格式由 npm 校验并如实反馈，可换码重试。
export async function i_verifyNpmOtp(dataDir,root,id,otp){
 const code=String(otp||'').trim();
 if(!code)throw new i_AtbError('请输入验证码');
 const run=f_otpTargetRun(dataDir,id);
 const key=`${dataDir}:${id}`;active.set(key,true);
 try{
  f_otpRestart(dataDir,id);
  const npm=i_readRun(dataDir,id).npm;
  const pub=await f_npmExec(root,['publish',npm.tarball,'--registry',npm.registry,`--otp=${code}`]);
  if(pub.status===0){
   try{if(run.bldId)i_recordReleaseConfirm(dataDir,run.bldId,{runId:run.id});}
   catch(e){console.warn(`npm 上传成功但发布确认落账失败，转入仓库对账：${e.message}`);return f_npmReconcile(dataDir,root,id);}
   f_stepDone(dataDir,id,'npm',`${npm.name}@${npm.version}`);
   return i_updateRun(dataDir,id,r=>{r.status='succeeded';r.error=null;});
  }
  if(f_isEotp(pub.stderr))return f_markEotp(dataDir,id,pub.stderr);
  if(!f_NPM_UNKNOWN_RE.test(pub.stderr)){
   const message=`npm 发布失败：${f_npmReason(pub.stderr)}`;
   f_stepFailed(dataDir,id,'npm',message);
   return i_updateRun(dataDir,id,r=>{r.status='failed';r.npmPending=false;r.error={message};});
  }
  console.warn('npm 发布响应不明（超时 / 中断），转入仓库对账');
  return f_npmReconcile(dataDir,root,id);
 }finally{active.delete(key);}
}
// REQ-20261210-005 网页验证（SC-3 / SC-4 / SC-6 / SC-7 / SC-8）：经 macOS script 命令给 npm 套
// 伪终端（stdin/stdout 均为终端时 npm 才会走网页验证），`--browser=false` 让 npm 只交出网址、
// 不自行打开浏览器。执行经 lite-child_process 命令门面（命令账本可观测），不引入进程内 PTY 库。
// 验证网址只保存在内存（f_webAuths），等待期间经状态 / 运行接口附带返回；运行结束、取消或服务
// 重启即消失，任何磁盘文件（run.json、日志）都不含网址与验证码（SC-4 隐私边界）。
const f_webAuths=new Map(); // 运行编号 → { child, timer, url, timedOut }
// 内部：运行在途网页验证的状态（状态 / 运行接口在等待期间附带 otp 字段——网址未解析出时为
// 空对象；不在等待返回 null，运行结束后不再附带）。
export function i_otpStateOf(id){const st=f_webAuths.get(String(id));if(!st)return null;return {...(st.url?{url:st.url}:{})};}
// 私有：从 npm 输出解析「Authenticate your account at:」之后的验证网址（容忍 ANSI 转义）。
const f_authUrlOf=(text)=>{const m=String(text||'').replace(f_ANSI_RE,'').match(/Authenticate your account at:\s*\n?\s*(https?:\/\/\S+)/i);return m?m[1]:null;};
// 私有：落盘用输出清洗——去 ANSI 并丢弃验证网址相关行（SC-4：网址不进运行记录与日志）。
const f_sanitizedOutput=(text)=>String(text||'').replace(f_ANSI_RE,'').split('\n').filter((l)=>!/Authenticate your account at:|https?:\/\//i.test(l)).join('\n');
// 私有：script 自身启动失败判定（BUG-20261215-010）——终端包装命令没把 npm 启动起来就退出：
// stderr 以 script 的报错行开头，且输出里没有任何 npm 标识。与「npm 已启动但没有网址」（账号
// 确实不支持网页验证）分流，避免把包装命令故障误报成账号不支持。判定是启发式：输出含 npm 字样
// 即视为 npm 已启动、退回现行文案（SC-6），不做更强的推断。
const f_scriptStartupFailed=(out,err)=>{
 if(/\bnpm\b/i.test(f_sanitizedOutput(`${out}\n${err}`)))return false;
 return /^script:/im.test(String(err||'').replace(f_ANSI_RE,''));
};
// 私有：网页验证等待上限（毫秒）——发布配置 npmWebAuthTimeoutMs，缺省 600000（与 npm 步既有
// 命令超时一致）。
const f_webAuthTimeoutMs=()=>{let ms;try{ms=Number(i_readConfig().npmWebAuthTimeoutMs);}catch{ms=0;}return Number.isFinite(ms)&&ms>0?ms:600000;};
// 内部：网页验证入口（REQ-20261210-005 SC-3）——以终端方式重新执行 npm 发布并等待用户在浏览器
// 完成安全密钥验证。退出 0 即成功落盘（网页验证中的重试由 npm 内部完成，直接 npm 上传恰好一次）；
// 被取消（信号）置为已取消、超时置为失败、非 0 退出如实反馈 npm 输出：script 自身没启动 npm 就
// 退出时按「终端包装命令启动失败」明确提示（BUG-20261215-010），npm 已启动但没有网址时附「改用
// 验证码」提示（SC-6）。等待期间可取消（SC-7），等待上限可配置（SC-8）。
export async function i_startNpmWebAuth(dataDir,root,id){
 const run=f_otpTargetRun(dataDir,id);
 const key=`${dataDir}:${id}`;active.set(key,true);
 try{
  f_otpRestart(dataDir,id);
  const npm=i_readRun(dataDir,id).npm;
  // BUG-20261215-010：script 的标准输入必须不接管（stdio[0]='ignore'）——Node 默认 stdio 走管道，
  // libuv 在 macOS 上以 Unix 套接字对实现，macOS 27 的 script 对套接字 stdin 启动即报
  // 「tcgetattr/ioctl」退出，npm 根本没被启动。网页验证期间 npm 不从看板接收任何输入
  // （--browser=false 时 npm 只打印网址、没有回车读取），stdin 接 /dev/null 不影响功能；
  // stdout/stderr 仍由看板读取。看板服务自身 stdin 是终端、/dev/null 还是套接字从此不再影响 script 启动。
  const child=liteChildProcess.spawn('script',['-q','/dev/null','npm','publish',npm.tarball,'--registry',npm.registry,'--browser=false'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']});
  const st={child,timer:null,url:null,timedOut:false};
  f_webAuths.set(id,st);
  const finished=new Promise((resolve)=>{
   let out='',err='';
   child.stdout?.on('data',(chunk)=>{out+=chunk;st.url=f_authUrlOf(out)||st.url;});
   child.stderr?.on('data',(chunk)=>{err+=chunk;});
   child.once('error',(e)=>{err+=`\n${String(e?.message||e)}`;});
   child.once('close',(code,signal)=>resolve({code,signal,out,err}));
  });
  st.timer=setTimeout(()=>{st.timedOut=true;try{child.kill('SIGTERM');}catch(e){console.warn(`网页验证超时终止进程失败：${e.message}`);}},f_webAuthTimeoutMs());
  const {code,signal,out,err}=await finished;
  clearTimeout(st.timer);
  f_webAuths.delete(id);
  const cur=i_readRun(dataDir,id);
  if(cur.status!=='running')return cur; // 取消 / 服务恢复已给出定论：不改写终态
  if(st.timedOut){ // SC-8：等待超时——须先于信号分支判定：超时路径 kill('SIGTERM') 后 close 同样带 signal，先判会误落已取消
   const message='验证等待超时：可重试网页验证或改用验证码方式';
   f_stepFailed(dataDir,id,'npm',message);
   return i_updateRun(dataDir,id,r=>{r.status='failed';r.npmPending=false;r.error={message,kind:'otp-timeout'};});
  }
  if(signal){ // 进程被终止（非超时的信号退出）：运行置为已取消；版本保持已发布（released 已完成，确认回退为无操作）
   f_stepFailed(dataDir,id,'npm','网页验证已取消');
   const canceled=i_updateRun(dataDir,id,r=>{r.status='canceled';});
   f_rollbackConfirm(dataDir,canceled);
   return canceled;
  }
  if(code===0){
   try{if(run.bldId)i_recordReleaseConfirm(dataDir,run.bldId,{runId:run.id});}
   catch(e){console.warn(`npm 上传成功但发布确认落账失败，转入仓库对账：${e.message}`);return f_npmReconcile(dataDir,root,id);}
   f_stepDone(dataDir,id,'npm',`${npm.name}@${npm.version}`);
   return i_updateRun(dataDir,id,r=>{r.status='succeeded';r.error=null;});
  }
  // 非 0 退出：npm 输出如实反馈（网址相关行不落盘）。没有给出验证网址时先分流「script 自身
  // 启动失败」（BUG-20261215-010：包装命令没启动 npm 就退出——此时 npm 根本没被运行，与账号
  // 能力无关），给出明确提示与终端替代做法，验证码入口保持可用；其余（npm 已启动但没有网址，
  // 如仅支持验证器验证码的经典 OTP 账号）保持附改用验证码的提示（SC-6）。
  const output=f_sanitizedOutput(`${out}\n${err}`).trim();
  if(!st.url&&f_scriptStartupFailed(out,err)){
   const wrapper=f_commandReason(String(err||'').replace(f_ANSI_RE,''),/^script:/,2);
   const message=`无法启动终端包装命令 script：${wrapper}。请在终端执行 npm publish 完成验证，或在下方输入验证器验证码`;
   f_stepFailed(dataDir,id,'npm',message);
   return i_updateRun(dataDir,id,r=>{r.status='failed';r.npmPending=false;r.error={message,kind:'web-auth'};});
  }
  const reason=output?f_npmReason(output):'npm 未提供错误信息';
  const message=st.url?`网页验证未完成：${reason}`:`网页验证未完成：${reason}。该账号可能仅支持验证器验证码，请改用验证码方式`;
  f_stepFailed(dataDir,id,'npm',message);
  return i_updateRun(dataDir,id,r=>{r.status='failed';r.npmPending=false;r.error={message,kind:'web-auth'};});
 }finally{active.delete(key);}
}
// BUG-20261215-009 看板内 npm 登录（EXPECT-03）：复用网页验证的终端化机制执行 `npm login
// --registry <仓库> --browser=false`（REQ-20261210-005 同口径：macOS script 命令给 npm 套伪终端，
// npm 只交出登录网址、不自行打开浏览器；不引入进程内 PTY 库）。npm 10.9 的 --browser=false
// 行为：打印「Login at: <网址>」后仍提示「Press ENTER to open in the browser…」并等待回车，
// 解析出网址后向子进程 stdin 写入换行（回车不会真的开浏览器，只是继续轮询登录完成）。
// 登录网址只保存在内存（f_npmLogins），等待期间经登录状态接口返回；登录与登录网址不写任何
// 运行记录、日志等落盘文件（与网页验证的隐私边界同口径）；看板不解析、不保存、不代填
// token，凭证由 npm 自己写进 ~/.npmrc。退出 0 即登录完成，随后 whoami 取账号名展示。
const f_npmLogins=new Map(); // `${dataDir}:${运行编号}` → { child, timer, url, phase, account, err }
// 内部：在途 / 刚结束的 npm 登录状态（等待期间经登录状态接口附带——网址未解析出时无 url；
// 不在等待返回 null，取消即清除）。
export function i_npmLoginStateOf(dataDir,id){const st=f_npmLogins.get(`${dataDir}:${String(id)}`);if(!st)return null;return {phase:st.phase,...(st.url?{url:st.url}:{}),...(st.account?{account:st.account}:{}),...(st.err?{err:st.err}:{})};}
// 私有：从 npm 输出解析「Login at:」之后的登录网址（容忍 ANSI 转义；与 f_authUrlOf 同构）。
const f_loginUrlOf=(text)=>{const m=String(text||'').replace(f_ANSI_RE,'').match(/Login at:\s*\n?\s*(https?:\/\/\S+)/i);return m?m[1]:null;};
// 内部：npm 登录入口——以终端方式在发布仓库上执行 npm 登录并等待完成。等待期间可取消
//（login-cancel，经终止信号结束进程）；等待上限与网页验证同一配置项与缺省值。本函数只做
// 登录：不触发上传（npm 一步保持失败态，登录成功后点「重试」才补做 npm 一步），不改写
// 任何运行记录（失败区的运行保持原失败终态；自动检查入口的运行同样不动）。
export async function i_startNpmLogin(dataDir,root,id){
 f_assertIdle(dataDir,id);
 const run=i_readRun(dataDir,id);
 const key=`${dataDir}:${String(id)}`;
 if(f_npmLogins.has(key))throw new i_AtbError('npm 登录已在进行中，请等待完成或先取消');
 // 仓库口径与登录态检查一致：优先本运行记录的发布仓库，其次项目 package.json 的 publishConfig.registry
 const registry=run.npm?.registry||f_npmConfigOf(root)?.registry;
 if(!registry)throw new i_AtbError('未找到 npm 发布仓库：项目 package.json 未配置 publishConfig.registry');
 const child=liteChildProcess.spawn('script',['-q','/dev/null','npm','login','--registry',registry,'--browser=false'],{cwd:root,encoding:'utf8'});
 const st={child,timer:null,url:null,phase:'waiting',account:null,err:null};
 f_npmLogins.set(key,st);
 const finished=new Promise((resolve)=>{
  let out='';
  child.stdout?.on('data',(chunk)=>{out+=chunk;if(!st.url){const url=f_loginUrlOf(out);if(url){st.url=url;try{child.stdin.write('\n');}catch(e){console.warn(`向 npm 登录进程写入回车失败（不阻断等待）：${e.message}`);}}}});
  child.stderr?.on('data',(chunk)=>{out+=chunk;});
  child.once('error',(e)=>{out+=`\n${String(e?.message||e)}`;});
  child.once('close',(code,signal)=>resolve({code,signal,out}));
 });
 st.timer=setTimeout(()=>{try{child.kill('SIGTERM');}catch(e){console.warn(`npm 登录等待超时终止进程失败：${e.message}`);}},f_webAuthTimeoutMs());
 const {code,signal,out}=await finished;
 clearTimeout(st.timer);
 // 落盘口径清洗：去 ANSI 并丢弃登录网址相关行（网址不进任何反馈文本之外的位置——反馈本身
 // 只在内存与页面，这里清洗只为「登录失败如实展示 npm 报错行」时不再夹带网址行）。
 const output=f_sanitizedOutput(out).trim();
 if(signal){f_npmLogins.delete(key);return i_readRun(dataDir,id);}
 if(code===0){
  const auth=await f_npmWhoamiState(root,registry);
  st.phase='done';
  st.account=auth.state==='logged-in'?auth.account:null;
 }else{
  st.phase='failed';
  st.err=output||'npm 未提供错误信息';
 }
 return i_readRun(dataDir,id);
}
// 内部：取消在途 npm 登录——终止登录进程（进程收到 SIGTERM 结束，状态即清除）；不改写任何
// 运行记录（失败区的运行保持失败终态、版本保持已发布，可再次登录或重试）。
export function i_cancelNpmLogin(dataDir,id){
 const st=f_npmLogins.get(`${dataDir}:${String(id)}`);
 if(!st)throw new i_AtbError('当前没有进行中的 npm 登录');
 try{st.child.kill('SIGTERM');}catch(e){console.warn(`终止 npm 登录进程失败（继续取消）：${e.message}`);}
 return i_readRun(dataDir,id);
}
// REQ-20261201-009：动作清单第①步「main 全量测试」的真实执行（替代 REQ-20261201-010 落地时的
// 简化口径）。有没有 test 脚本以 main 引用上的 package.json 为准：没有（含非 Node 项目）按已跳过
// 处理（SPEC-08）。在 main 的隔离工作树里检出、装依赖并跑全量测试（build-main-test.mjs）：
// 通过 / 跳过更新步骤与 mainTest 后返回 null 继续后面的发布动作；失败、超时、作废或环境错误把
// 运行置为失败、回退确认锁并返回最终运行——后面的动作都不执行，版本保持未发布。失败与超时自动
// 提 Bug（同版本未完成的此类 Bug 只追加记录，SPEC-04-1）；main 在测试期间有新提交则作废、不提
// Bug（SPEC-06）。时限取发布配置 mainTestTimeoutMs（缺省 30 分钟）。
const f_mainTestElapsed=(result)=>{
 const secs=Math.max(1,Math.ceil((result.durationMs||0)/1000));
 return secs<60?`${secs}s`:`${Math.floor(secs/60)}m${secs%60}s`;
};
async function f_mainTestStep(dataDir,root,run){
 let timeoutMs;try{timeoutMs=i_readConfig().mainTestTimeoutMs;}catch{timeoutMs=undefined;} // 配置读不到：按默认时限执行，不因此阻断发布
 let result;
 try{
  result=await i_runMainTest({root,runId:run.id,version:run.version,timeoutMs,onProgress:(p)=>{i_updateRun(dataDir,run.id,r=>{r.mainTest={status:'running',phase:'testing',...p};});}});
 }catch(e){
  f_stepFailed(dataDir,run.id,'main-test',e.message);
  const failed=i_updateRun(dataDir,run.id,r=>{r.status='failed';r.error={message:`main 全量测试未能执行：${e.message}`,kind:'main-test'};if(r.mainTest?.phase==='testing')r.mainTest={...r.mainTest,status:'failed',phase:'done'};});
  f_rollbackConfirm(dataDir,failed);
  return {run:failed};
 }
 if(result.status==='passed'||result.status==='skipped'){
  const detail=result.status==='skipped'?result.reason:`通过 · ${result.tests??'—'} 个用例 · 耗时 ${f_mainTestElapsed(result)}`;
  if(result.status==='skipped')f_stepSkipped(dataDir,run.id,'main-test',detail);else f_stepDone(dataDir,run.id,'main-test',detail);
  i_updateRun(dataDir,run.id,r=>{r.mainTest={phase:'done',...result};});
  return null;
 }
 const voided=result.status==='voided',timeout=result.status==='timeout';
 const bug=voided?{bugIds:[],error:null}:i_ensureMainTestBug({dataDir,projectRoot:root,version:run.version,runId:run.id,failures:result.failures||[],timeout});
 // BUG-20261203-010 EXPECT-01：有可列的非空用例名时附名单（只报数量无法另单追踪）；清单为空或
 // 名字全为空（SC-17 / SC-22）说明可列用例数为 0、失败总数未知，回退 npm 错误摘要且不写臆造
 // 的「N 个用例」数量
 const names=f_failureNames(result.failures);
 const message=voided?'main 在测试期间有新提交，本次发布作废，请重新点击「发布」':timeout?'main 全量测试超时未完成':names?`main 全量测试失败 ${result.failures.length} 个用例：${names}`:`main 全量测试失败：${f_npmReason(result.outputTail)}`;
 f_stepFailed(dataDir,run.id,'main-test',message);
 const failed=i_updateRun(dataDir,run.id,r=>{r.status='failed';r.error={message,kind:voided?'main-test-void':'main-test'};r.mainTest={phase:'done',...result,bugIds:bug.bugIds,bugError:bug.error,bugReturnError:bug.returnError||null};});
 f_rollbackConfirm(dataDir,failed);
 return {run:failed};
}
// REQ-20261201-010 第②③步：把本地分支普通推送到 origin（不加任何强制参数；远端有本地没有的
// 提交时由 Git 拒绝）。推送命令结果不明（超时 / 被打断）时先 ls-remote 查远端指向（SPEC-08）：
// 远端已是本地提交按成功处理；远端不是本地提交时重推一次；远端查不到则按「结果待核对」失败。
async function f_pushBranch(root,branch){
 const local=await f_git(root,'rev-parse','--verify',`refs/heads/${branch}`);
 const push=()=>f_git(root,'push','origin',`refs/heads/${branch}:refs/heads/${branch}`);
 const remoteSha=async()=>{
  const out=await f_git(root,'ls-remote','origin',`refs/heads/${branch}`);
  const hit=out.split('\n').map(l=>l.trim()).find(l=>l.endsWith(`\trefs/heads/${branch}`)||l.endsWith(`refs/heads/${branch}`));
  return hit?hit.split(/\s+/)[0]:'';
 };
 const label=`推送 ${branch} 到 origin`;
 let first;
 try{await push();return {sha:local,detail:local.slice(0,8)};}
 catch(e){first=e;}
 if(!first.unknown)throw new i_AtbError(`${label}失败：${first.message}`);
 let seen;
 try{seen=await remoteSha();}
 catch(e){throw new i_AtbError(`${label}结果待核对：推送命令超时或被中断，且无法查询远端（${e.message}）。请到远端确认后再重试`);}
 if(seen===local)return {sha:local,detail:`${local.slice(0,8)}（远端已确认）`};
 try{await push();}
 catch(e){
  if(!e.unknown)throw new i_AtbError(`${label}失败：${e.message}`);
  throw new i_AtbError(`${label}结果待核对：重推后仍超时或被中断。请到远端确认后再重试`);
 }
 return {sha:local,detail:local.slice(0,8)};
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
// BUG-20261215-012 私有：插件清单里 version 与包版本不一致的清单（只读，供发布自动检查提醒）。
// 清单损坏、缺 version 字段或读取失败不列入——这类清单由写回步骤跳过并列明，这里只报告
// 「版本落后」形态；任何读取问题都不让检查失败（提醒不阻塞，宁可漏提不误拦）。
function f_manifestVersionMismatches(root,pkgVersion){
 const rows=[];
 for(const rel of f_existingManifests(root)){
  let parsed=null;
  try{parsed=JSON.parse(fs.readFileSync(path.join(root,rel),'utf8'));}catch{continue;}
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||typeof parsed.version!=='string')continue;
  if(parsed.version!==pkgVersion)rows.push({path:rel,version:parsed.version});
 }
 return rows;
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
  // REQ-20261214-005：main 全量测试检查——发布前把「发布时会不会真的跑 npm test」提前亮出来：
  // 读 main 引用上的清单（复用 f_mainManifestOf，与执行步 build-main-test 同一读取形态），按
  // scripts.test 是否配置（键存在且值为非空字符串，与执行步跳过判定同口径）分三态：已配置 ✓、
  // 未配置 △ 提醒（不阻塞——跳过语义是 REQ-20261201-009 已确认行为，检查环节不加拦截，明细附
  // 补配指引）、无清单 ✓（非 Node 项目本来就没有 npm test，按不适用通过）；清单损坏按 ✕ 不
  // 通过拦住发布（与「main 本地依赖」各自自含报告，安全侧不静默放行）。检测只读：不写
  // package.json、不执行 npm 命令、不建 main 隔离工作树、不改动 main 引用。
  try{
   const manifest=f_mainManifestOf(root);
   if(!manifest)checks.push({label:'main 全量测试',ok:true,detail:'无 package.json（非 Node 项目），发布不执行全量测试'});
   else{
    const configured=typeof manifest.scripts?.test==='string'&&manifest.scripts.test.trim();
    checks.push(configured
     ?{label:'main 全量测试',ok:true,detail:'已配置 test 脚本，发布时将先执行 main 全量测试'}
     :{label:'main 全量测试',ok:true,advisory:true,detail:'未配置 test 脚本，发布时将跳过 main 全量测试；如需发布前跑全量测试，请在 package.json 的 scripts 里配置 test 并合入 main 后重新检查'});
   }
  }catch(e){checks.push({label:'main 全量测试',ok:false,detail:e.message});}
  // REQ-20261213-004：依赖版本是否存在检查——凡新增或改过版本声明的依赖，逐个到 npm 仓库
  // 确认这个版本存在（只在发布自动检查里做，合并这一步仍不访问 npm）。找不到时点名包名与
  // 版本声明并给处理指引；网络不通、仓库报错或超时按「无法确认」拦住发布，可稍后重新检查。
  // 检查只读：不改动 main 引用、package.json 和锁文件，也不读取发布计划。
  try{
   const detail=await f_checkDepVersions(dataDir,root,run);
   checks.push({label:'依赖版本是否存在',ok:true,detail});
  }catch(e){checks.push({label:'依赖版本是否存在',ok:false,detail:e.message});}
  if(releaseTarget==='app-store'){
   const adapter=opts.adapter||i_createBetaAdapter();
   await check('ASC 上架状态',()=>f_assertStorefrontLive(dataDir,run,adapter));
  }
  // REQ-20261127-003 + REQ-20261201-004：项目根有 package.json 才追加版本检查项（带仓库叫
  //「npm 发布」，不带叫「本地版本包」）——只读清单、校验发行号与仓库，不再打包、不改文件；
  // 结果记入运行记录供确认窗展示回写计划。不通过列为失败项，修正后可重试。
  const label=fs.existsSync(f_manifestFile(root))?(f_npmConfigOf(root)?'npm 发布':'本地版本包'):null;
  if(label){
   try{
    npmInfo=f_checkVersionItem(root,run);
    checks.push({label,ok:true,detail:`${npmInfo.name} ${npmInfo.current} → ${npmInfo.version}${npmInfo.registry?` → ${npmInfo.registry}`:''}`});
    // BUG-20261215-012：插件清单版本提醒（非阻断）——包已发新版而清单落后的存量形态（如包
    // 2.0.1、清单 2.0.0）在此列明，用户可在下一次发布时由「写回版本号并提交」自动对齐。放在
    // 版本检查项通过之后：package.json 缺失或损坏时该项已另行报告，不再重复提醒。只读：不改
    // 文件、不执行命令；清单损坏或缺 version 字段不在此提醒（写回步骤会跳过并列明）。
    const mismatched=f_manifestVersionMismatches(root,npmInfo.current);
    if(mismatched.length)checks.push({label:'插件清单版本',ok:true,advisory:true,detail:`插件清单版本与 package.json 不一致：${mismatched.map((m)=>`${m.path} ${m.version} ≠ ${npmInfo.current}`).join('、')}（不阻塞发布；下一次发布的「写回版本号并提交」会把存在的清单一并对齐）`});
   }
   catch(e){checks.push({label,ok:false,detail:e.message});}
  }
  // BUG-20261215-009（EXPECT-01）：发布前检查 npm 登录态（只配置了 npm 仓库的项目）——未登录
  // 或凭证失效时不进入发布（动作清单一步都不跑，避免「六步成功只剩 npm 没传」的半成品状态）；
  // 检查的是 npm 发布将要使用的那个仓库（publishConfig.registry），不是本机默认仓库。查询无
  // 明确答复（网络类失败等）按「未能确认，登录态未知」的既有预检提醒口径放行，不当作已登录
  // 也不阻断用户知情后继续（npm 一步失败时的分类仍会兜底，两处互补）。检查只查询，不改写
  // ~/.npmrc。检查行带 authLogin 标记，界面据此提供「去登录」入口。
  if(npmInfo?.registry){
   try{
    const auth=await f_npmWhoamiState(root,npmInfo.registry);
    if(auth.state==='logged-in')checks.push({label:'npm 登录态',ok:true,detail:`已登录（账号：${auth.account}）`});
    else if(auth.state==='unknown')checks.push({label:'npm 登录态',ok:true,advisory:true,detail:'未能确认，登录态未知'});
    else throw new i_AtbError(`npm 未登录或登录凭证已失效（仓库：${npmInfo.registry}）`);
   }catch(e){checks.push({label:'npm 登录态',ok:false,detail:e.message,authLogin:true});}
  }
  const remind=f_unpickedDoneItems(dataDir);
  if(remind.length)checks.push({label:'已完成未挑选条目',ok:true,advisory:true,detail:`存在 ${remind.length} 个已完成但未纳入任何版本计划的条目：${remind.join('、')}（不阻塞本次发布，可考虑纳入后续版本）`});
  // REQ-20261201-010：重试时保留上一次已打好的产物路径（文件仍在才算）——npm 一步的重试只重新上传，
  // 不重复打包；文件不在（运行目录被清理）时如实丢弃，由 start 重新打包。
  const keptTarball=run.npm?.tarball&&fs.statSync(run.npm.tarball,{throwIfNoEntry:false})?.isFile()?run.npm.tarball:null;
  return i_updateRun(dataDir,id,r=>{
   r.status=run.status==='failed'?'failed':'draft';r.npm=npmInfo?{...(keptTarball?{tarball:keptTarball}:{}),...npmInfo}:null;if(!npmInfo)delete r.npm;r.precheck={ok:checks.every(c=>c.ok),checks,inputs:current,fingerprint:i_fingerprint(current),at:new Date().toISOString()};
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
 const releaseTarget=f_resolveTargetOf(root,opts.releaseTarget);
 const mainBranch=run.frozen?.mainBranch||f_mainBranchOf(root);
 // REQ-20261201-010 起把推送加回来（人工确认保留推送、不构建官网）。
 // REQ-20261212-005：发布计划按动作清单的新顺序列出——main 全量测试 → 写回版本号并提交 → 打包 →
 // 推送主干 → 推送 dev → 置为已发布 → 发布到 npm。写回排在测试通过之后，并由看板提交（只含两个
 // 版本文件，主题带发行号与版本计划编号），同一版本号提交也进 main。REQ-20261127-003：带仓库的
 // 项目再上传这次生成的包（SPEC-07）——计划明示文件、产物与仓库。
 const steps=[
  `运行 main 全量测试（项目配置了 test 脚本时执行，通过后才继续）`,
 ];
 if(run.npm){
  const npm=run.npm,files=npm.hasLock?'package.json 和 package-lock.json':'package.json';
  steps.push(npm.current===npm.version?`回写版本号到 ${files}（已是 ${npm.version}，不改动）`:`回写版本号到 ${files}（${npm.current} → ${npm.version}，由看板提交）`);
  steps.push(`执行 npm pack 生成 ${npm.filename}`);
 }
 steps.push(
  `推送本地 ${mainBranch} 到 origin（普通推送，不强制；远端有新提交时会被拒绝并停止）`,
  `推送本地 dev 到 origin（普通推送，不强制；远端有新提交时会被拒绝并停止）`,
  `将版本计划 ${run.bldName||run.bldId} 状态更新为「已发布」（v${run.version}；发布时间取这一步完成的时点，不构建官网仓库）`,
 );
 if(releaseTarget==='app-store')steps.push('上架状态说明：上架目标为 App Store，发布检测已确认 ASC 上架成功（已上线 / Ready for Sale；上架信息随发布结果保留在版本计划）');
 if(run.npm)steps.push(run.npm.registry?`将包 ${run.npm.name}@${run.npm.version}（${run.npm.filename}）发布到 npm 仓库 ${run.npm.registry}`:'生成本地版本包（未配置 npm 仓库，不上传）');
 // REQ-20261201-009：main 上配置了 test 脚本时，确认后先跑全量测试——只透出「是否配置」，供确认弹窗
 // 与发布页在确认后立刻显示进行中状态；检查清单本身不列这一项（SPEC-01 触发时机在确认之后）。
 let mainTestConfigured=false;
 try{mainTestConfigured=!!String(f_mainManifestOf(root)?.scripts?.test||'').trim();}catch(e){mainTestConfigured=false;}
 return {token:run.precheck.fingerprint,frozen:run.frozen,steps,warning:run.frozen.extraCommits?.length?`冻结范围含额外提交：${run.frozen.extraCommits.join('；')}`:null,npm:run.npm||null,actions:f_STEP_KEYS.map(key=>({key,label:f_STEP_LABELS(mainBranch)[key]})),mainTest:{configured:mainTestConfigured}};
}
// BUG-20260928-015 确认锁回退：发布运行以失败 / 取消终态收尾时调用（取消 ≠ 发布成功）。
// 仅当该运行的确认仍挂账（confirmedRunId 匹配）且按失败口径判定时清除确认锁（成功不可逆）；
// 版本记录缺失 / 写入失败不阻断发布收尾（与 start 处确认落账同宽口径）。
const f_rollbackConfirm=(dataDir,run)=>{if(run?.bldId){try{i_rollbackReleaseConfirm(dataDir,run.bldId,{runId:run.id});}catch(e){console.error(`确认锁回退失败（不阻断发布收尾）：${e.message}`);}}};
// REQ-20261210-003（SC-3）发布成功那一刻的条目自动完成（系统专用通路，尽力而为）；
// REQ-20261215-003（SPEC-07）起自动完成只认「已合入（merged）」条目——merged → done 由
// i_completeItemOnRelease 执行（history 留痕注明由发布自动完成）；已完成条目幂等跳过（决定②）；
// 其他状态（开发中已上报未合入、发布前已退回等）与看板缺失条目（存量版本计划兼容）一律跳过、
// 不流转不阻塞，结果里写明「当前状态 X（非已合入），不流转」。调用点：动作清单「版本计划置为
// 已发布」一步完成之后（此时 main / dev 均已推送成功，满足发布成功判定；重试越过该步时同样
// 补做，幂等）。单条失败（含待人工决策未闭环——按保守口径跳过）只留痕，不回退已发布。结果
// 汇总进运行记录 autoDone 字段供排查，读取 / 写回失败同样只 console 留痕——发布成功事实与
// 已成功的步骤不受影响。
function f_autoCompleteVersionItems(dataDir,run){
 const results={at:new Date().toISOString(),completed:[],skipped:[]};
 try{
  const version=i_readVersion(dataDir,run.bldId);
  const board=new Map(i_listItems(dataDir).map((it)=>[it.id,it]));
  for(const it of version.items||[]){
   const id=String(it?.itemId||'');if(!id)continue;
   const st=board.get(id);
   if(!st){results.skipped.push({itemId:id,reason:'条目不在看板中（存量版本计划兼容），跳过'});continue;}
   if(st.status==='done'){results.skipped.push({itemId:id,reason:'已是已完成，幂等跳过'});continue;}
   if(st.status!=='merged'){results.skipped.push({itemId:id,reason:`当前状态 ${st.status||'未知'}（非已合入），不流转`});continue;}
   try{
    i_completeItemOnRelease(dataDir,id,{by:'release',note:`发布成功自动完成（版本 ${run.bldId} v${run.version}）`});
    results.completed.push(id);
   }catch(e){
    results.skipped.push({itemId:id,reason:String(e.message||e).slice(0,300)});
    console.warn(`发布自动完成跳过 ${id}：${e.message}`);
   }
  }
 }catch(e){
  results.error=String(e.message||e).slice(0,300);
  console.warn(`发布自动完成读取版本计划失败（发布成功事实不变）：${e.message}`);
 }
 try{i_updateRun(dataDir,run.id,r=>{r.autoDone=results;});}
 catch(e){console.warn(`发布自动完成结果写回失败（不影响条目状态）：${e.message}`);}
 return results;
}
export async function i_start(dataDir,root,id,token){
 f_assertIdle(dataDir,id);const run=i_readRun(dataDir,id);
 if(!['draft','failed','canceled'].includes(run.status))throw new i_AtbError('当前状态不可发布');
 // REQ-20261127-003（SPEC-04）：结果待核对的运行必须先查询仓库定论——确认前不再次提交。
 if(run.npmPending)throw new i_AtbError('npm 发布结果待核对：请先查询仓库确认版本状态，确认前不会再次提交');
 // BUG-20261210-005（EXPECT-02）：npm 一步此前已失败的重试（首次发布不计）在上传前先查仓库。
 const retryNpm=(Array.isArray(run.steps)?run.steps:[]).find((s)=>s.key==='npm')?.status==='failed';
 const p=await i_plan(dataDir,root,id);
 if(!token||token!==p.token)throw new i_AtbError('请先预览并确认当前发布计划');
 // await 后重新抢占，防两个同时通过新鲜度检查的启动重复执行。
 f_assertIdle(dataDir,id);const key=`${dataDir}:${id}`;active.set(key,true);
 try{
  // REQ-20261201-010（SPEC-06 / 07）：动作清单随运行记录持久化——首次发布各步都是「未开始」；
  // 重试时已成功 / 已跳过的步骤原样保留，其余（上次失败或没轮到的）回到「未开始」。
  // REQ-20261201-009：重试同时清掉上一轮 mainTest 结果，页面不残留旧状态。
  i_updateRun(dataDir,id,r=>{
   r.status='running';r.cancelRequested=false;r.error=null;r.mainTest=null;
   const labels=f_STEP_LABELS(f_mainBranchOf(root));
   r.steps=f_STEP_KEYS.map((key)=>{const prev=Array.isArray(r.steps)?r.steps.find(s=>s.key===key):null;return prev&&['done','skipped'].includes(prev.status)?prev:{key,label:labels[key],status:'pending',detail:null,error:null,at:null};});
   const skip=(key,detail)=>{const at=r.steps.findIndex(s=>s.key===key);if(at>=0)r.steps[at]={key,label:labels[key],status:'skipped',detail,error:null,at:null};};
   // REQ-20261212-005：项目没有 package.json 时，写回并提交、打包两步与「发布到 npm」一样按跳过展示
   if(!r.npm){skip('writeback',f_SKIP_WRITEBACK);skip('pack',f_SKIP_PACK);}
   // 没有 publishConfig.registry 的本地版本包项目（REQ-20261201-004）不上传，npm 一步同样按已跳过展示
   if(!r.npm?.registry)skip('npm',r.npm?'本地版本包已生成，未配置 npm 仓库':'项目未配置 npm 仓库');
  });
  const ready=i_readRun(dataDir,id);
  // REQ-20261201-010（SPEC-01）：动作串行执行，前一步成功才做下一步；任一步失败即停，
  // 后面的动作都不执行。REQ-20261212-005：写回并提交、打包成为清单里的两步，排在 main 全量测试之后。已成功 / 已跳过的步骤（重试）直接越过。
  for(const key of f_STEP_KEYS){
   // REQ-20261210-003：重试时已成功 / 已跳过的步骤直接越过；越过「版本计划置为已发布」
   // 一步时补做条目自动完成（上轮已发布但自动完成未落地的残差，与 SC-3 同口径、幂等）。
   if(['done','skipped'].includes(ready.steps.find(s=>s.key===key).status)){
    if(key==='released'&&ready.bldId)f_autoCompleteVersionItems(dataDir,ready);
    continue;
   }
   f_stepRunning(dataDir,id,key);
   try{
    if(key==='writeback'){
     // REQ-20261212-005：main 全量测试通过后才写回版本号并提交（dev 与 main 各一个版本号提交）。
     const detail=await f_writeBackStep(root,ready);
     f_stepDone(dataDir,id,key,detail);
    }else if(key==='pack'){
     // REQ-20261212-005：用提交后的文件打包并核对产物；产物信息记回运行记录供上传使用。
     const packed=await f_packToRunDir(dataDir,root,ready);
     i_updateRun(dataDir,id,r=>{r.npm=packed;});
     f_stepDone(dataDir,id,key,packed.filename);
    }else if(key==='main-test'){
     // REQ-20261201-009：真实执行——在 main 的隔离工作树里装依赖并跑全量测试（f_mainTestStep），
     // 通过 / 跳过才继续；失败 / 超时 / 作废到此停止（返回的运行已是 failed 终态）。
     const stopped=await f_mainTestStep(dataDir,root,ready);
     if(stopped)return stopped;
    }else if(key==='push-main'||key==='push-dev'){
     const branch=key==='push-main'?f_mainBranchOf(root):'dev';
     // 没有 origin（或远端配置读不出来）时这一步直接失败并说明，不发推送命令
     let hasOrigin=false;
     try{hasOrigin=(await f_git(root,'remote')).split('\n').map(s=>s.trim()).includes('origin');}
     catch(e){throw new i_AtbError(`推送 ${branch} 到 origin 失败：项目没有可用的 origin 远端（${e.message}）`);}
     if(!hasOrigin)throw new i_AtbError(`推送 ${branch} 到 origin 失败：项目没有名为 origin 的远端，请先添加 origin`);
     const result=await f_pushBranch(root,branch);
     f_stepDone(dataDir,id,key,result.detail);
    }else if(key==='released'){
     // 确认落账即正式发布（version.json release.confirmedAt 幂等首认固化，releasedAt 取这一步的时点）。
     try{if(ready.bldId)i_recordReleaseConfirm(dataDir,ready.bldId,{runId:ready.id});}
     catch(e){f_stepFailed(dataDir,id,key,e.message);const failed=f_failRun(dataDir,id,e);f_rollbackConfirm(dataDir,failed);throw e;}
     f_stepDone(dataDir,id,key);
     // REQ-20261210-003（SC-3）：main / dev 已推送成功且版本计划已置为已发布——发布成功
     // 的那一刻自动完成版本计划内仍处待测试的条目（失败不回退已发布，只留痕）。
     if(ready.bldId)f_autoCompleteVersionItems(dataDir,ready);
    }else if(key==='npm'){
     if(!ready.npm?.registry)f_stepSkipped(dataDir,id,key,ready.npm?'本地版本包已生成，未配置 npm 仓库':'项目未配置 npm 仓库');
     else await f_publishNpm(dataDir,root,id,{precheck:retryNpm});
    }
    // REQ-20261212-005：写回 / 打包失败的 kind（writeback / pack / verify）显式带进运行记录——界面据此
    // 在弹窗里给出处理办法；其余步骤的失败沿用原口径（只带原因）。
    }catch(e){f_stepFailed(dataDir,id,key,e.message);return {run:f_failRun(dataDir,id,e,e?.kind?{kind:e.kind}:undefined)};}
   if(key==='npm'&&ready.npm?.registry){
    const fin=i_readRun(dataDir,id);
    return {run:fin};
   }
  }
  // 全部动作完成：确认成功即终态 succeeded（不产生 stages / targets / directories）。
  const fin=i_updateRun(dataDir,id,r=>{r.status='succeeded';});
  return {run:fin};
 }finally{active.delete(key);}
}
export function i_cancel(dataDir,id){
 // REQ-20261210-005（SC-7）网页验证等待中的取消：终止 npm 进程（进程收到 SIGTERM 结束）、运行
 // 直接置为已取消；已发布的版本不回退（released 步已完成时确认回退为无操作），可从面板重新发起。
 const web=f_webAuths.get(id);
 if(web){
  try{web.child.kill('SIGTERM');}catch(e){console.warn(`终止网页验证进程失败（继续取消流程）：${e.message}`);}
  const run=i_updateRun(dataDir,id,r=>{if(r.status==='running')r.status='canceled';});
  f_stepFailed(dataDir,id,'npm','网页验证已取消');
  f_rollbackConfirm(dataDir,run);
  return i_readRun(dataDir,id);
 }
 const run=i_updateRun(dataDir,id,r=>{if(['running','prechecking'].includes(r.status))r.cancelRequested=true;else if(r.status!=='succeeded')r.status='canceled';});
 if(run.status==='canceled')f_rollbackConfirm(dataDir,run);
 return run;
}
// REQ-20261201-010：服务中断恢复时，动作清单里「进行中」的那一步记为失败（不残留假结果）；
// 已置为已发布而 npm 结果不明的运行保留已发布（确认锁不回退，见 build-store 的失败口径）。
// REQ-20261201-009（SPEC-07）：中断发生在 main 全量测试中时，原因写固定文案、测试项回到未测试
// 状态（不显示用例数），隔离工作树一并清理。
export function i_recover(dataDir,root){for(const r of i_listRuns(dataDir))if(['running','prechecking'].includes(r.status)&&!active.has(`${dataDir}:${r.id}`)){i_updateRun(dataDir,r.id,x=>{x.status='failed';for(const s of x.steps||[])if(s.status==='running'){s.status='failed';s.error='服务中断，这一步没有完成';s.at=new Date().toISOString();}if(x.mainTest?.phase==='testing'){x.mainTest={...x.mainTest,status:'interrupted',phase:'done'};x.error={message:'服务重启，main 全量测试中断，请重新发布',kind:'main-test-interrupted'};if(x.mainTest.worktree){try{i_removeWorktree(root,x.mainTest.worktree);}catch(e){console.warn(`服务重启后清理 main 全量测试隔离目录失败（不阻断恢复）：${e.message}`);}}}else if(r.npm?.registry){x.npmPending=true;x.error={message:'npm 发布结果待核对：服务中断导致上传结果不明，请查询仓库确认版本状态'};}else{x.error={message:'服务中断，请重新预检并确认重试'};}});f_rollbackConfirm(dataDir,r);}}
export async function i_openDirectory(dataDir,id,target,{platform=process.platform,open=p=>exec('/usr/bin/open',['-a','Finder',p])}={}){
 // REQ-20260929-002：目录查看仅对存量旧运行有意义（新发布不产生目录数据），保留既有读取。
 const info=i_directoryInfo(i_readRun(dataDir,id),target);
 if(!info.available)throw new i_AtbError(info.reason);
 if(platform!=='darwin')throw new i_AtbError('Finder 仅在 macOS 本机可用');
 await open(info.path);return {message:'已请求 Finder 打开'};
}
