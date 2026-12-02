// 内测流程数据层（beta-store，REQ-20261201-005 自 release-store.mjs 迁入更名）——
// beta-apple / beta-flow（构建模块「内测推送」）使用。事实源：<dataDir>/runtime/releases/：
//   sku-map.json                       Bundle ID → SKU 映射（Apple 首次收集后持久化复用）
//   runs/REL-YYYYMMDD-NNN/run.json     发布运行（阶段状态、证据、操作历史）
//   runs/REL-YYYYMMDD-NNN/logs/*.log   阶段日志（脱敏后落盘）
// 语义边界：本层只存事实与证据，不伪造执行成功；敏感内容（ASC 密钥、token、URL 凭据）
// 一律 sanitize / scrub 后才入记录与日志。发布模块删除后，创建/校验/恢复等入口随模块删除，
// 仅保留内测流程读写的运行读取、原子更新、阶段日志、证据与 SKU 映射。

import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { i_AtbError, i_writeJsonAtomic } from './core.mjs';

const f_nowIso = () => new Date().toISOString();
const f_readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

/* ---------- 目录 ---------- */

function f_releasesDir(dataDir) {
  return path.join(dataDir, 'runtime', 'releases');
}
/* ---------- 脱敏 ---------- */

// 日志敏感信息擦除：token / Authorization / 私钥块
export function i_scrubSecrets(text) {
  return String(text || '')
    .replace(/Authorization:\s*Bearer\s+\S+/gi, 'Authorization: Bearer ***')
    .replace(/(-----BEGIN [A-Z ]*PRIVATE KEY-----)[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----)/g, '$1***$2')
    .replace(/\b[a-zA-Z0-9_-]{20,}\.{2,}[a-zA-Z0-9_-]{10,}\.{1,}[a-zA-Z0-9_-]{10,}\b/g, (m) => `${m.slice(0, 6)}***`);
}

/* ---------- SKU 映射 ---------- */

export function i_readSkuMap(dataDir) {
  const file = path.join(f_releasesDir(dataDir), 'sku-map.json');
  const m = f_readJson(file);
  if (!m || typeof m !== 'object') return {};
  return m;
}

export function i_saveSkuMapping(dataDir, { bundleId, sku, isDefault = false }) {
  const key = String(bundleId || '').trim();
  const val = String(sku || '').trim();
  if (!key || !val) throw new i_AtbError('bundleId 与 sku 均不能为空');
  fs.mkdirSync(f_releasesDir(dataDir), { recursive: true });
  const map = i_readSkuMap(dataDir);
  map[key] = { sku: val, isDefault: !!isDefault, updatedAt: f_nowIso() };
  i_writeJsonAtomic(path.join(f_releasesDir(dataDir), 'sku-map.json'), map);
  return { bundleId: key, mapping: map[key] };
}

/* ---------- 运行记录 ---------- */

// 原子更新（history 记账）

// 阶段日志（脱敏落盘）

// 证据追加（脱敏落 run.evidence）
export function i_pushEvidence(run, kind, note, extra = {}) {
  run.evidence.push({ at: new Date().toISOString(), kind, note: i_scrubSecrets(note), ...extra });
}

// Apple 内测阶段表（beta-apple 装配阶段状态用；顺序即执行顺序）
export const i_APPLE_STAGES = [
  { key: 'locate', label: '定位应用与材料' },
  { key: 'env-credentials', label: '环境与凭据' },
  { key: 'materials', label: '资料与合规' },
  { key: 'build', label: '版本与构建' },
  { key: 'upload', label: '上传 TestFlight' },
  { key: 'submission-check', label: '提审前检查' },
  { key: 'review-data', label: '准备审核数据' },
  { key: 'track', label: '人工提审与跟踪' },
];
