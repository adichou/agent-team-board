// 历史运行的处理证据独立存档；Git 验证证明的身份与覆盖，内容归属须由登记者逐项审阅。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import crypto from 'node:crypto';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
const { spawnSync } = liteChildProcess;
import { i_AtbError } from './core-base.mjs';

export function i_legacyPaths(ac) {
  return [...new Set([...(ac.pendingManual || []), ...(ac.heldGroups?.test || []), ...(ac.heldGroups?.biz || [])])].sort();
}
function f_files(dataDir, runId) {
  if (!/^run-[a-zA-Z0-9-]+$/.test(runId)) throw new i_AtbError('无效运行编号');
  return { ledger:path.join(dataDir,'runtime','dispatch','runs',runId,'auto-commit.json'), run:path.join(dataDir,'runtime','dispatch','runs',runId,'run.json'), record:path.join(dataDir,'runtime','confirms','recoveries',`${runId}.json`) }; // REQ-20260916-007：应用数据
}
function f_digest(text) { return crypto.createHash('sha256').update(text).digest('hex'); }
function f_git(root, args) {
  const r=spawnSync('git',args,{cwd:root,encoding:'utf8',timeout:10000});
  return r.status===0 ? r.stdout.trim() : null;
}
function f_validate(root, runId, run, ac, raw, rec) {
  if (rec.version!==1 || rec.runId!==runId || rec.itemId!==ac.itemId || run.itemId!==ac.itemId || run.runId!==runId || run.phase!=='reported' || rec.ledgerDigest!==f_digest(raw)) return '处理记录与原运行/账本不匹配';
  if (!['committed','withdrawn'].includes(rec.type) || !rec.note?.trim() || !rec.reviewedBy?.trim() || !Number.isFinite(Date.parse(rec.reviewedAt))) return '缺少处理类型或逐项核验说明';
  const expected=i_legacyPaths(ac);
  if (!expected.length || !Array.isArray(rec.paths) || rec.paths.length!==expected.length || new Set(rec.paths.map(p=>p.path)).size!==expected.length || rec.paths.some(p=>!expected.includes(p.path))) return '处理证据未完整覆盖遗留路径与暂扣路径';
  const anchors=(ac.commits || []).map(c=>c.hash);
  for (const proof of rec.paths) {
    if (!proof.note?.trim() || !/^[a-f0-9]{40,64}$/.test(proof.commit || '') || !(proof.blob===null || /^[a-f0-9]{40,64}$/.test(proof.blob || ''))) return `路径 ${proof.path} 缺少内容证明`;
    if (f_git(root,['merge-base','--is-ancestor',proof.commit,'HEAD'])===null) return `路径 ${proof.path} 的证明提交不在当前历史`;
    if (anchors.some(hash=>!/^[a-f0-9]{7,64}$/.test(hash) || f_git(root,['merge-base','--is-ancestor',hash,proof.commit])===null)) return `路径 ${proof.path} 的证明早于原运行提交或历史不相容`;
    const blob=f_git(root,['rev-parse','--verify',`${proof.commit}:${proof.path}`]);
    if (blob!==proof.blob) return `路径 ${proof.path} 内容指纹不匹配`;
    // 补交必须有该路径的真实变更；撤销可以证明回到已有基线或删除，仍需逐路径审阅说明。
    if (rec.type==='committed') {
      const changed=f_git(root,['diff-tree','--root','--no-commit-id','--name-only','-r',proof.commit,'--',proof.path]);
      if (!changed || anchors.includes(proof.commit)) return `路径 ${proof.path} 缺少补交改动证明`;
    }
  }
  return null;
}

// BUG-20261207-005：历史证据验证的进程内缓存——验证结论只取决于「HEAD + 运行账本 / 运行记录 /
// 证据文件」的内容，但该函数位于每 2 秒轮询的 /api/confirms 读取链上（confirm-store
// i_legacyConfirmViews 逐运行调用），未变化输入每轮全量重跑每路径 3-4 次 git 子进程（11 份
// 证据实测每轮约 100 次、约 1.57 秒，阻塞单线程服务，人工决策面板被排队卡在读取中）。
// 缓存键 = dataDir + runId + HEAD + 三份文件的内容摘要：任一变化即失效重验（EXPECT-02）；
// 读取失败 / 证据损坏的结论按当时文件内容参与键判定，人工修复后摘要变化自然重算，不固化
// （EXPECT-03）；缓存仅在服务进程内存活，重启后首轮照常验证。人工核验 / 确认链路
// （i_recordLegacyRecovery → f_validate）不经此缓存，行为不变；git 不可用（rev-parse 失败）
// 时不读缓存，与现状一样走全量验证给出真实原因。
const recoveryCache = new Map();

export function i_legacyRecoveryStatus(dataDir, root, runId) {
  const f=f_files(dataDir,runId);
  if (!fs.existsSync(f.record)) return {exists:false,valid:false};
  let key = null;
  try {
    const head = f_git(root, ['rev-parse', 'HEAD']); // 毫秒级；不属于 f_validate 验证调用面
    if (head !== null) {
      key = `${dataDir}\u0000${runId}\u0000${head}\u0000${f_digest(fs.readFileSync(f.ledger,'utf8'))}\u0000${f_digest(fs.readFileSync(f.run,'utf8'))}\u0000${f_digest(fs.readFileSync(f.record,'utf8'))}`;
      const hit = recoveryCache.get(runId);
      if (hit && hit.key === key) return hit.status;
    }
  } catch { key = null; } // 键材料读失败不读缓存：走全量路径按现状口径给结论
  try {
    const raw=fs.readFileSync(f.ledger,'utf8');
    const reason=f_validate(root,runId,JSON.parse(fs.readFileSync(f.run,'utf8')),JSON.parse(raw),raw,JSON.parse(fs.readFileSync(f.record,'utf8')));
    const status={exists:true,valid:!reason,reason};
    if (key) recoveryCache.set(runId,{key,status});
    return status;
  } catch {
    const status={exists:true,valid:false,reason:'历史处理证据无法读取或格式损坏'};
    if (key) recoveryCache.set(runId,{key,status});
    return status;
  }
}

export function i_recordLegacyRecovery(dataDir,root,runId,evidence) {
  const f=f_files(dataDir,runId);
  const raw=fs.readFileSync(f.ledger,'utf8');
  const ac=JSON.parse(raw), run=JSON.parse(fs.readFileSync(f.run,'utf8'));
  if (evidence.ledgerDigest && evidence.ledgerDigest !== f_digest(raw)) throw new i_AtbError('审阅时的原账本已变化，请重新核验');
  const rec={...evidence,version:1,runId,itemId:ac.itemId,ledgerDigest:f_digest(raw),reviewedAt:new Date().toISOString()};
  const reason=f_validate(root,runId,run,ac,raw,rec);
  if(reason) throw new i_AtbError(reason);
  fs.mkdirSync(path.dirname(f.record),{recursive:true});
  const temp=`${f.record}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  try {fs.writeFileSync(temp,JSON.stringify(rec,null,2)+'\n',{flag:'wx'});fs.renameSync(temp,f.record);}
  finally {fs.rmSync(temp,{force:true});}
  return rec;
}
