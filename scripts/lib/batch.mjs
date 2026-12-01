// REQ-20260906-002 Zcode 批量开发 —— 共用批次/执行账本核心层。
// 与 REQ-20260906-003（Codex 自动派发）共用：存储规范、项目实施互斥、依赖策略与回执协议。
// REQ-20260908-010：选单口径从 accepted 切换为 planned（已计划），领取时实时吸收新置计划条目。
// 事实源：<dataDir>/dispatch/{settings.json, policies.json, worker-spec.md, batches/<batchId>/batch.json, runs/<runId>/run.json}
// 全部 JSON 经本模块原子写入；Agent 不手写。条目业务状态仍走 core.claim/report 状态机。

import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  i_AtbError,
  i_acquireLock,
  i_releaseLock,
  i_resolveItemDir,
  i_readStatus,
  i_writeJsonAtomic,
  i_listItems,
  i_orderedDocs,
  i_actor,
  i_localDateStamp,
  i_readImplLockIfExists,
  i_assertNoImplAttention,
} from './core-base.mjs';
import { i_FOLLOW_SESSION_PROMPT_LINE } from './task-settings.mjs';
import { i_applyLitenviPrompt } from './litenvi-policy.mjs';
import { i_autoCommitForRun, i_workingTreeSnapshot } from './git-flow.mjs';
// REQ-20261125-004 用例登记检查：reported 回执在自动提交前再查一次（与 atb report 同一判定）
import { i_checkCaseRegistration } from './case-registration.mjs';
// REQ-20261201-003 规格映射核对：reported 回执在自动提交前再核对 README 规格与用例文档（与 atb report 同一判定）
import { i_checkReportSpecMapping } from './report-spec-mapping.mjs';
// REQ-20261125-001 已确认用例保护：reported 回执在自动提交前核对认领基线（与 atb report 同一判定）
import { i_checkConfirmedCases } from './case-protection.mjs';
import { i_commitIncompleteReason, i_declareCommitConfirm, i_resolveConfirmAfterMerge } from './confirm-store.mjs';
import { i_waitingDevelopConfirms, i_waitingConfirmNotice, i_clipReasonKeepEnds } from './confirm-states.mjs';
// REQ-20261125-005 独立工作区：批量回执改走合回 / 停放 / 交回分析；领取返回带工作区路径。
// core 为调用期依赖（ESM 循环导入安全，见 core 顶部说明）。
import { i_mergeBack, i_parkWorktree, i_predictWorktree, i_readWorktree, i_worktreeItemDirOf, i_worktreeView } from './worktree.mjs';

// REQ-20261125-005：交回分析的条目状态流转（in-progress → accepted）由 core 提供——经注册注入
// 而非静态导入（core 已静态导入本模块，静态反向边会构成依赖循环，atb/no-import-cycles）。
// core 模块装载时即注册（见 core.mjs 底部），全部入口必经 core，运行期恒可用。
let f_returnItemToAnalysisFn = null;
export function i_registerReturnedItemTransition(fn) {
  f_returnItemToAnalysisFn = fn;
}

// BUG-20261201-007：条目文档是否仍是登记模板的判定（登记模板的文字在 core 里生成）——同上经注册注入。
let f_itemDocTemplateJudgeFn = null;
export function i_registerItemDocTemplateJudge(fn) {
  f_itemDocTemplateJudgeFn = fn;
}

// REQ-20260908-019：批次上限设置已移除（BATCH_LIMIT_* 常量随之删除）——
// 上限原本只截断创建时点的初始快照，REQ-20260908-010 实时队列后已无实际约束意义。
// REQ-20260906-023：批次账本保留上限——batches/ 最多保留 100 个批次目录，超出删除最旧的
export const i_BATCH_RETENTION_MAX = 100;
// 协议载荷上限（REQ-20260906-002 §4）：回执与核对响应分别不超过 2 KiB UTF-8
const f_RECEIPT_MAX_BYTES = 2048;
const f_CHECK_MAX_BYTES = 2048;
const f_REASON_MAX_CHARS = 200;
// REQ-20260910-027：批次开发人员设置（REQ-20260907-002）已整体移除——
// 名称规范化校验与长度上限常量删除；createBatch 的同名入参保留但忽略（兼容旧调用）。

// 批次阶段与运行阶段属于执行账本，不写入条目 status
const f_FINAL_RUN_PHASES = new Set(['reported', 'blocked', 'failed', 'returned']);
const f_RESULTS = ['reported', 'blocked', 'failed', 'returned'];

const DISPATCH_LOCK_STALE_MS = 30_000;
const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const WORKER_SPEC_SRC = path.join(pluginRoot, 'skills', 'agent-team-board', 'worker-spec.md');
const ATB_PATH = path.join(pluginRoot, 'scripts', 'atb.mjs');

const f_readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

const f_nowIso = () => new Date().toISOString();

function f_dispatchDir(dataDir) {
  return path.join(dataDir, 'runtime', 'dispatch');
}

function f_batchesDir(dataDir) {
  return path.join(f_dispatchDir(dataDir), 'batches');
}

function f_runsDir(dataDir) {
  return path.join(f_dispatchDir(dataDir), 'runs');
}

// ---------- 初始化（幂等） ----------

function f_ensureDispatch(dataDir) {
  fs.mkdirSync(f_dispatchDir(dataDir), { recursive: true });
  const settingsPath = path.join(f_dispatchDir(dataDir), 'settings.json');
  if (!f_readJson(settingsPath)) {
    // REQ-20260908-019：defaults.batchLimit 随上限设置移除，初始化只写计数器
    i_writeJsonAtomic(settingsPath, { version: 1, counters: { batch: 0, run: 0 } });
  }
  const policiesPath = path.join(f_dispatchDir(dataDir), 'policies.json');
  if (!f_readJson(policiesPath)) {
    i_writeJsonAtomic(policiesPath, { version: 1, items: {} });
  }
  // 执行规范快照进项目数据目录：提示词引用项目内路径，插件升级不致悬空
  const specDst = path.join(f_dispatchDir(dataDir), 'worker-spec.md');
  if (!fs.existsSync(specDst)) {
    try {
      fs.copyFileSync(WORKER_SPEC_SRC, specDst);
    } catch {
      fs.writeFileSync(specDst, '# AI 开发执行规范\n\n（生成时插件规范文件缺失，请更新插件后重新启动任务。）\n');
    }
  }
  // 运行账本不进版本控制；不得误排除既有需求文档
  const gi = path.join(dataDir, 'runtime', '.gitignore');
  const wanted = ['dispatch/runs/', 'dispatch/batches/'];
  let cur = '';
  try { cur = fs.readFileSync(gi, 'utf8'); } catch { cur = ''; } // runtime/.gitignore 不存在：按空文件处理（幂等追加自愈）
  const add = wanted.filter((l) => !cur.split('\n').includes(l));
  if (add.length) fs.writeFileSync(gi, cur.replace(/\n*$/, '\n') + add.join('\n') + '\n');
}

// ---------- 编号（与 config.json 计数器同款互斥，独立序列） ----------

function f_nextDispatchId(dataDir, kind) {
  const lockPath = path.join(dataDir, 'runtime', '.locks', 'dispatch.lock');
  i_acquireLock(lockPath, DISPATCH_LOCK_STALE_MS, { pid: process.pid, at: f_nowIso() });
  try {
    f_ensureDispatch(dataDir);
    const settingsPath = path.join(f_dispatchDir(dataDir), 'settings.json');
    const cfg = f_readJson(settingsPath) || { version: 1, counters: {} };
    cfg.counters[kind] = (cfg.counters[kind] || 0) + 1;
    i_writeJsonAtomic(settingsPath, cfg);
    return `${kind}-${i_localDateStamp()}-${String(cfg.counters[kind]).padStart(3, '0')}`;
  } finally {
    i_releaseLock(lockPath);
  }
}

// ---------- 依赖策略 ----------

// 结构与 REQ-20260906-003 dispatch-store 对齐：{ version, items: { <id>: { dependsOn } } }；
// 读取兼容历史 deps 形态，写入统一 items，避免两个调度器互相清空依赖。
export function i_readPolicies(dataDir) {
  f_ensureDispatch(dataDir);
  const saved = f_readJson(path.join(f_dispatchDir(dataDir), 'policies.json'));
  const items = saved && typeof saved.items === 'object' ? saved.items : (saved && typeof saved.deps === 'object' ? saved.deps : {});
  return { version: 1, items };
}

function f_writePolicies(dataDir, policies) {
  i_writeJsonAtomic(path.join(f_dispatchDir(dataDir), 'policies.json'), policies);
}

// 校验并保存依赖：不存在 / 自依赖 / 成环就地报错（供 UI 400 与 CLI 提示共用）
export function i_setDependencies(dataDir, itemId, dependsOn) {
  try {
    i_resolveItemDir(dataDir, itemId);
  } catch {
    return { ok: false, errors: [`条目不存在：${itemId}`] };
  }
  if (!Array.isArray(dependsOn)) return { ok: false, errors: ['dependsOn 必须是编号数组'] };
  const errors = [];
  const seen = new Set();
  for (const dep of dependsOn) {
    if (typeof dep !== 'string' || !/^(?:REQ|BUG)-\d{8}-\d{3,}$/.test(dep)) {
      errors.push(`非法编号：${dep}`);
      continue;
    }
    if (seen.has(dep)) continue;
    seen.add(dep);
    if (dep === itemId) {
      errors.push(`不能依赖自身：${dep}`);
      continue;
    }
    try {
      i_resolveItemDir(dataDir, dep);
    } catch {
      errors.push(`依赖不存在：${dep}`);
    }
  }
  // 成环检测：以「其余条目现有策略 + 本次改动」构成的图做 DFS
  const policies = i_readPolicies(dataDir);
  const graph = {};
  for (const [id, v] of Object.entries(policies.items)) {
    if (id !== itemId) graph[id] = [...(v.dependsOn || [])];
  }
  graph[itemId] = [...seen];
  const visiting = new Set();
  const done = new Set();
  const visit = (node, trail) => {
    if (done.has(node)) return false;
    if (visiting.has(node)) return trail.slice(trail.indexOf(node)).concat(node).join(' → ');
    visiting.add(node);
    for (const next of graph[node] || []) {
      const cyc = visit(next, [...trail, node]);
      if (cyc) return cyc;
    }
    visiting.delete(node);
    done.add(node);
    return false;
  };
  for (const id of Object.keys(graph)) {
    const cyc = visit(id, []);
    if (cyc) {
      errors.push(`依赖成环：${cyc}`);
      break;
    }
  }
  if (errors.length) return { ok: false, errors };

  const next = { version: 1, items: { ...policies.items } };
  // REQ-20260906-024：保存依赖时保留条目策略的其他字段（如 modelSelection），清空依赖仅移除该键
  if (seen.size) next.items[itemId] = { ...(policies.items[itemId] || {}), dependsOn: [...seen] };
  else if (policies.items[itemId]) {
    const rest = { ...policies.items[itemId] };
    delete rest.dependsOn;
    if (Object.keys(rest).length) next.items[itemId] = rest;
    else delete next.items[itemId];
  } else delete next.items[itemId];
  f_writePolicies(dataDir, next);
  return { ok: true, dependsOn: [...seen] };
}

// REQ-20260906-024：合并写入条目策略的附加字段（如 modelSelection），保留 dependsOn 等既有字段。
// 调用方负责字段校验（dispatch-store.normalizeModelSelection）；此处只做存在性校验与合并落盘。
export function i_saveItemPolicyFields(dataDir, itemId, patch) {
  try {
    i_resolveItemDir(dataDir, itemId);
  } catch {
    return { ok: false, errors: [`条目不存在：${itemId}`] };
  }
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return { ok: false, errors: ['patch 必须是对象'] };
  }
  const policies = i_readPolicies(dataDir);
  const cur = policies.items[itemId] || {};
  const next = { version: 1, items: { ...policies.items, [itemId]: { ...cur, ...patch } } };
  f_writePolicies(dataDir, next);
  return { ok: true, fields: next.items[itemId] };
}

export function i_dependenciesOf(dataDir, itemId) {
  const p = i_readPolicies(dataDir);
  return [...((p.items[itemId] || {}).dependsOn || [])];
}

// 依赖未全部人工验收（done）→ 返回阻塞原因；父子归属不算依赖
export function i_depBlocked(dataDir, itemId, policies = null) {
  const deps = (policies || i_readPolicies(dataDir)).items[itemId];
  const list = (deps && deps.dependsOn) || [];
  if (!list.length) return null;
  for (const dep of list) {
    let st = null;
    try {
      st = i_readStatus(i_resolveItemDir(dataDir, dep).dir);
    } catch {
      return `依赖不存在：${dep}`;
    }
    if (st.status !== 'done') return `依赖未验收：${dep}（当前 ${st.status}，需人工确认 done）`;
  }
  return null;
}

// ---------- 候选选单（REQ-20260908-010：仅 planned 未认领；最旧优先 = 创建时间升序 → 编号） ----------
// 旧口径（accepted 且需求优先于 Bug）已随「已计划」状态退役：需求原文「先处理最旧的单」。

export function i_candidateItems(dataDir) {
  return i_listItems(dataDir)
    .filter((x) => x.status === 'planned' && !x.owner)
    .sort((a, b) =>
      String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
      String(a.id).localeCompare(String(b.id))
    );
}

// ---------- 批次 ----------

function f_batchPath(dataDir, batchId) {
  return path.join(f_batchesDir(dataDir), batchId, 'batch.json');
}

function f_runPath(dataDir, runId) {
  return path.join(f_runsDir(dataDir), runId, 'run.json');
}

export function i_getBatch(dataDir, batchId) {
  const b = f_readJson(f_batchPath(dataDir, batchId));
  if (!b || !b.batchId) throw new i_AtbError(`找不到批次：${batchId}`);
  return b;
}

function f_saveBatch(dataDir, batch) {
  batch.lastActivityAt = f_nowIso();
  i_writeJsonAtomic(f_batchPath(dataDir, batch.batchId), batch);
}

function f_listBatches(dataDir) {
  const dir = f_batchesDir(dataDir);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .map((n) => f_readJson(path.join(dir, n, 'batch.json')))
    .filter(Boolean)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export function i_latestBatch(dataDir, mode = null) {
  const all = f_listBatches(dataDir).filter((b) => !mode || b.mode === mode);
  return all[0] || null;
}

// REQ-20260906-025 批次排队：未结束批次（status !== 'finished'）按创建时间升序构成
// 项目级单队列（次键 batchId 字符串序，与 prune 同口径）；账本无需迁移，原 batch.json 即队列成员。
export function i_unfinishedBatches(dataDir) {
  return f_listBatches(dataDir)
    .filter((b) => b.status !== 'finished')
    .sort((a, b) =>
      String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
      String(a.batchId).localeCompare(String(b.batchId)));
}

// 队首 = 最早未结束批次：next/check/summary 与 serve/UI 的缺省解析目标。
// 无未结束批次时调用方回退 latestBatch（保留「已结束批次面板 / 创建下一批」展示语义）。
export function i_queueHeadBatch(dataDir) {
  return i_unfinishedBatches(dataDir)[0] || null;
}

// 批次保留清理（REQ-20260906-023）：保留最近 keep 个批次目录，更旧的删除。
// 「最旧」按 createdAt（次键 batchId，编号含日期与全局递增序号，字符串序即创建序）；
// 存在未收尾运行（在途执行）的批次跳过不删，防止删除正在执行的批次账本；
// 单个批次删除失败跳过继续，不向调用方抛错。返回 { kept, removed: [batchId…] }（removed 旧→新）。
function f_pruneBatches(dataDir, keep = i_BATCH_RETENTION_MAX) {
  const all = f_listBatches(dataDir)
    .sort((a, b) =>
      String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
      String(a.batchId).localeCompare(String(b.batchId))); // 升序：旧 → 新
  const removed = [];
  for (const b of all.slice(0, Math.max(0, all.length - keep))) {
    if (b.currentRunId) {
      const run = f_readJson(f_runPath(dataDir, b.currentRunId));
      if (run && !f_FINAL_RUN_PHASES.has(run.phase) && run.phase !== 'interrupted' && run.phase !== 'skipped') continue; // 在途保护
    }
    try {
      fs.rmSync(path.join(f_batchesDir(dataDir), b.batchId), { recursive: true, force: true });
      removed.push(b.batchId);
    } catch (error) {
      console.error(`批次目录删除失败（跳过该批次，不中断创建流程）：${error.message}`); // 单个失败不向调用方抛错，removed 不计该批次
    }
  }
  return { kept: all.length - removed.length, removed };
}

function f_getRun(dataDir, runId) {
  const r = f_readJson(f_runPath(dataDir, runId));
  if (!r || !r.runId) throw new i_AtbError(`找不到运行：${runId}`);
  return r;
}

// REQ-20260907-013 删除未在执行的批次：无在途运行且非 needs_attention 才允许。
// 在途判定与 checkBatch 同口径并全量扫描本批运行（不只看 currentRunId，防异常残留）；
// needs_attention 批次承载 attention 项目占用的恢复入口（暂停→恢复），删除会丢失入口，故拒绝。
// 仅移除批次账本目录（与 pruneBatches 同口径）：runs/ 运行记录与条目业务状态不动，
// 被删批次的候选回到可入批候选池；队列为动态计算，删除后位次自动前移、防抢随之解除。
export function i_deleteBatch(dataDir, batchId) {
  const batch = i_getBatch(dataDir, batchId);
  const state = f_batchState(dataDir, batch);
  const open = state.runs.find((r) => !f_FINAL_OR_SKIP(r.phase) && r.phase !== 'interrupted');
  if (open) {
    throw new i_AtbError(`批次 ${batchId} 正在执行（${open.runId} ${open.itemId}，owner ${open.owner}，${open.phase}），不能删除；请先收尾后在途运行`);
  }
  if (batch.status === 'needs_attention') {
    throw new i_AtbError(`批次 ${batchId} 待人工核对（needs_attention），请先到 Status Board 核对并恢复后再删除`);
  }
  fs.rmSync(path.join(f_batchesDir(dataDir), batchId), { recursive: true, force: true });
  return { ok: true, batchId };
}

function f_saveRun(dataDir, run) {
  run.updatedAt = f_nowIso();
  i_writeJsonAtomic(f_runPath(dataDir, run.runId), run);
}

// 本批全部运行（按创建时间倒序）
function f_batchRuns(dataDir, batchId) {
  const dir = f_runsDir(dataDir);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .map((n) => f_readJson(path.join(dir, n, 'run.json')))
    .filter((r) => r && r.batchId === batchId)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

// 批次动态状态：终态运行映射、计数、在途运行
// REQ-20260908-020：skipped（任务终止出局）同为终态——计入 counts.skipped 且不再算待处理。
// REQ-20260908-026：retryItems 标记「异常/已中断记录已重新执行」——该条目回到待处理
// （不计入异常终态计数），下一轮 next 重新领取并产生新执行尝试（保留原记录）。
const f_FINAL_OR_SKIP = (phase) => f_FINAL_RUN_PHASES.has(phase) || phase === 'skipped';
// 批次动态状态：终态运行映射、计数、在途运行（候选按实时口径盘点，REQ-20260913-003）
// REQ-20260908-020：skipped（任务终止出局）同为终态——计入 counts.skipped 且不再算待处理。
// REQ-20260908-026：retryItems 标记「异常/已中断记录已重新执行」——该条目回到待处理
// （不计入异常终态计数），下一轮 next 重新领取并产生新执行尝试（保留原记录）。
// BUG-20260916-003：blocked 终态的「已取消」口径——写时留痕（run.cancelled，随条目
// 确认完成关闭，见 cancelBlockedRunsWithItemDone）或条目当前已 done（存量未标记兜底）
// 均不再计入受阻；finalByItem 终态占位不变（done 条目不在候选池，remaining / next 不受影响）。
function f_itemIsDone(dataDir, itemId) {
  try {
    return i_readStatus(i_resolveItemDir(dataDir, itemId).dir).status === 'done';
  } catch {
    return false; // 条目不可读：按未完成处理，保持计数口径保守
  }
}

function f_blockedRunCancelled(dataDir, r) {
  if (r.phase !== 'blocked') return false;
  if (r.cancelled) return true;
  return f_itemIsDone(dataDir, r.itemId); // 存量兜底：修复前已 done 的历史 run 没机会补标记
}

function f_batchState(dataDir, batch) {
  const runs = f_batchRuns(dataDir, batch.batchId);
  const retryItems = new Set(Object.keys(batch.retryItems || {}));
  const finalByItem = new Map();
  for (const r of runs) {
    if (f_FINAL_OR_SKIP(r.phase) && !finalByItem.has(r.itemId)) finalByItem.set(r.itemId, r);
  }
  let currentRun = null;
  if (batch.currentRunId) {
    currentRun = runs.find((r) => r.runId === batch.currentRunId) || f_readJson(f_runPath(dataDir, batch.currentRunId));
  }
  const candidates = i_effectiveCandidates(dataDir, batch);
  const counts = {
    total: candidates.length,
    reported: 0,
    blocked: 0,
    failed: 0,
    returned: 0, // REQ-20261125-005：交回分析（退回已接受重新分析）
    skipped: 0,
    interrupted: 0, // REQ-20260908-026：中断账计数（面板「异常」口径的组成部分）
    remaining: 0,
  };
  for (const r of runs) {
    if (r.phase === 'interrupted') counts.interrupted++;
  }
  for (const r of finalByItem.values()) {
    if (retryItems.has(r.itemId)) continue; // 重新排队待处理：不占终态计数
    if (f_blockedRunCancelled(dataDir, r)) continue; // BUG-20260916-003：已取消的受阻回执不再计数
    if (r.phase === 'reported') counts.reported++;
    else if (r.phase === 'blocked') counts.blocked++;
    else if (r.phase === 'failed') counts.failed++;
    else if (r.phase === 'returned') counts.returned++;
    else if (r.phase === 'skipped') counts.skipped++;
  }
  counts.remaining = candidates.filter((id) => !finalByItem.has(id) || retryItems.has(id)).length;
  return { runs, finalByItem, retryItems, currentRun, counts };
}

// 剩余候选的当前可派发性盘点（BUG-20260906-001）：与 nextItem 的逐候选出局判定同口径——
// 已有终态运行跳过；目录损坏 / 盘点后被认领或流转（含升级前遗留的 accepted 候选）→ 出局；
// 待人工确认提交（REQ-20261129-001：条目自己挂着确认记录，确认闭环前不派发）→ 待确认；
// 依赖未满足 → 受阻；否则可派发。check 的 stop 判定与 next 的 stop=blocked 收尾共用，保证两处不会口径漂移。
function f_remainingDisposition(dataDir, batch, state, policies = null) {
  const pol = policies || i_readPolicies(dataDir);
  const confirmItemIds = new Set(i_waitingDevelopConfirms(dataDir).map((c) => c.itemId));
  const blockedIds = [];
  const outIds = [];
  const confirmIds = [];
  let dispatchable = 0;
  for (const itemId of i_effectiveCandidates(dataDir, batch)) {
    // REQ-20260908-026：retryItems 标记的条目已回到待处理，按普通候选盘点
    if (state.finalByItem.has(itemId) && !state.retryItems.has(itemId)) continue;
    let st = null;
    try {
      st = i_readStatus(i_resolveItemDir(dataDir, itemId).dir);
    } catch {
      outIds.push(itemId); // 条目目录损坏：不可派发
      continue;
    }
    if (st.status !== 'planned' || st.owner) { outIds.push(itemId); continue; }
    if (confirmItemIds.has(itemId)) { confirmIds.push(itemId); continue; }
    if (i_depBlocked(dataDir, itemId, pol)) { blockedIds.push(itemId); continue; }
    dispatchable++;
  }
  return { dispatchable, blockedIds, outIds, confirmIds };
}

// REQ-20261129-001：本轮没有可派发条目时的停止提示——next 与 check 两处共用（逐字一致）。
// 仍有条目等人工确认提交：批次不就地收尾，提示说明还剩几项待确认；剩余项本身因依赖 / 流转 /
// 待确认不可实施的，先说这一层原因。返回 null 表示与待确认无关（沿用原有收尾口径）。
function f_waitingCommitStop(dataDir, state, dispo) {
  const waiting = i_waitingDevelopConfirms(dataDir);
  if (!waiting.length) return null;
  const parts = [];
  if (dispo.blockedIds.length) parts.push(`依赖受阻 ${dispo.blockedIds.length} 项`);
  if (dispo.outIds.length) parts.push(`已被认领或流转 ${dispo.outIds.length} 项`);
  if (dispo.confirmIds.length) parts.push(`待人工确认提交 ${dispo.confirmIds.length} 项`);
  const undispatchable = parts.length
    ? `本轮剩余 ${state.counts.remaining} 项暂不可实施（${parts.join('，')}），不派空 worker；`
    : '';
  return {
    waiting,
    blocked: parts.length > 0,
    notice: `${undispatchable}${i_waitingConfirmNotice('待人工确认提交', waiting, '请到 Status Board 任务页「待人工确认」核对差异并确认后继续')}`,
  };
}

// 主调度提示词（REQ-20260913-003 去批次化：不含批次号/批次摘要入口/排队接续，核对入口不依赖
// 批次标识；含实时取单指令——每完成一项实时从已计划队列最旧优先领取下一项，队列取空即本轮结束）。
// REQ-20260910-027：开发人员设置已移除——不再生成会话命名指令；developer 参数保留但忽略（兼容旧调用）。
// REQ-20260909-011 通用化：单一版本（agent 参数保留但忽略）——同一份提示词可在任意一种 Agent 会话中
// 直接粘贴执行；调度要素完整保留。
// REQ-20260909-005：modelSource='follow'（默认）→ 注入「与主调度会话保持一致」指令
// （FOLLOW_SESSION_PROMPT_LINE）。
// BUG-20260909-017：模型指令行统一跟随口径——manual 或仅传 model/level（兼容旧调用）同样注入
// 跟随指令；均未传 → 不注入任何行（直连调用行为不变）。
// REQ-20260921-006 提示词缓存命中优化：重组为「静态段在前 + 尾部运行参数区」——角色与调度纪律
// 构成稳定公共前缀；随调用变化的值（项目根 / 规范路径 / atbPath）与条件行（模型跟随行）收敛到
// 尾部参数区，不再出现在前部（条件行不再改变公共前缀）。调度/领取/回执/锁语义不变。
function f_generatePrompt({ projectRoot, workerSpecPath, batchId = null, developer = null, agent = null, modelSource = null, model = null, level = null, atbPath = ATB_PATH }) {
  void batchId; // REQ-20260913-003：调度不依赖批次标识，参数仅作兼容
  void agent; // REQ-20260909-011：执行端无关，参数仅作兼容
  void developer; // REQ-20260910-027：开发人员已移除，参数仅作兼容
  const modelLine = modelSource === 'follow' || modelSource === 'manual' || model || level
    ? [i_FOLLOW_SESSION_PROMPT_LINE]
    : [];
  const common = [
    '你是当前项目的 AI 开发调度员，只负责派发与接收短回执。',
    '工作目录规则：子代理领取条目后，先进入领取回执给出的条目工作区（cd <工作区绝对路径>）；文件操作一律使用该工作区下的绝对路径，不要写进主仓；执行 Git、测试等命令时显式指定工作目录。',
    '每轮新启动一个子代理，按执行规范领取当前队列中最早的一个可实施条目，认领、实施、测试并上报。',
    '实时取单：每完成一项，立即核对并从当前已计划队列（最旧优先）领取下一项；运行中新移入计划的条目立即可领取，无需任何并入操作；实时队列取空即本轮结束。',
    '每个子代理只做一项；子代理会话命名统一为：<条目编号>（与主调度会话区分）。',
    '同一时间只运行一个；不要让子代理再派发子代理。',
    '只传项目根与规范路径，不复制本会话的历史实施记录。',
    '',
    '完整需求、代码、测试日志、报告均由子代理按需读取或落盘。',
    '主会话只接收规定的短回执，并调用最小核对入口（命令见运行参数）。',
    'nextAction=continue 时启动下一个新子代理；stop 时结束；',
    'needs_attention 时说明简短原因和记录入口，等待人工处理。',
    '不要重复读取全队列、完整报告，不逐项输出长总结，不高频轮询。',
    '收尾只给本轮计数和异常入口。不得代替人工接受需求或确认完成。',
  ];
  const params = [
    '运行参数（随项目与任务变化，命令占位符以本区实际值为准）：',
    `项目：${projectRoot}`,
    `执行规范：${workerSpecPath}`,
    `调度核对入口：node ${atbPath} batch check --dir ${projectRoot}`,
    ...modelLine,
  ];
  return i_applyLitenviPrompt([...common, '', ...params].join('\n'), projectRoot, 'develop');
}

// 启动一轮批量开发（REQ-20260913-003 去批次化）：不再冻结候选快照、不再排队——
// - 账本 candidates 置空（显式 ids 仅作队首种子，供终态任务单条目重建路径），每次领取实时读取
//   当前已计划队列（见 effectiveCandidates / nextItem）；
// - 同一项目同一时间只有一轮执行：创建前盘点未结束账本，空转（无在途运行且无剩余）账本就地
//   收尾后仍存在未结束账本（待启动/执行中/暂停/待核对）→ 抛「已有进行中的任务」，不产生排队对象；
// - 启动行为保持「复制调度提示词，登记运行后才算执行中」口径。
// ids（BUG-20260909-006 起语义收敛）：显式指定队首种子——种子 = 规范候选序 ∩ ids；
// 现役调用方为终态任务「按原配置重试本项」的单条目重建（REQ-20260908-026）。
// REQ-20260909-011：agent 缺省记通用子代理模式标识 subagent；mode 维持 'zcode'。
// REQ-20260909-005：modelSource（follow | manual）来自调用方；follow 时忽略 model/level。
export function i_createBatch(dataDir, { ids = null, projectRoot, mode = 'zcode', agent = null, developer = null, modelSource = null, model = null, level = null } = {}) {
  f_ensureDispatch(dataDir);
  void developer; // REQ-20260910-027：开发人员设置已移除，入参保留但忽略（不再校验/落账）
  const execAgent = agent === 'codex' || agent === 'zcode' ? agent : 'subagent';
  if (ids != null && !Array.isArray(ids)) {
    throw new i_AtbError('ids 必须是编号数组');
  }
  const scoped = ids != null;

  // 队列盘点（REQ-20260913-003：先于候选检查——已有进行中的一轮时，即便当前无新增候选
  // 也必须以「重复启动」拒绝，不得误报「没有可实施候选」；盘点不按 mode 区分——同项目
  // 同一时间只有一个执行会话，zcode 轮同样拦下 codex 启动）：无在途运行且无剩余（实时口径）
  // 的未结束账本就地收尾，防旧空转轮卡住启动；待核对（needs_attention）轮承载人工恢复入口，
  // 不自动收尾——按重复启动拒绝；其余未结束账本即进行中的一轮——不排队、不新建对象。
  for (const b of i_unfinishedBatches(dataDir)) {
    const st = f_batchState(dataDir, b);
    const active = st.currentRun && !f_FINAL_RUN_PHASES.has(st.currentRun.phase);
    if (b.status !== 'needs_attention' && !active && st.counts.remaining === 0) {
      if (b.status !== 'finished') {
        b.status = 'finished';
        f_saveBatch(dataDir, b);
      }
      continue;
    }
    throw new i_AtbError(
      `已有进行中的任务（${b.status === 'prepared' ? '待启动' : '执行中'}）：同一时间只有一轮执行，无需重复启动；` +
      '如需重开请先完成、恢复或终止当前任务',
    );
  }

  const want = scoped ? new Set(ids.filter((x) => typeof x === 'string')) : null;
  let base = i_candidateItems(dataDir);
  if (scoped) base = base.filter((x) => want.has(x.id));
  // scoped 空集先报错（显式指定集合无候选，错误信息指向重新指定/置计划）
  if (scoped && !base.length) {
    throw new i_AtbError('指定的条目均不可入队：可能已被认领或不在已计划状态');
  }
  if (!scoped && !base.length) {
    throw new i_AtbError('没有可实施候选：请先在 Status Board 接受条目并「移入计划」（仅 planned 且未被认领的条目会进入实时队列）');
  }

  const batchId = f_nextDispatchId(dataDir, 'batch');
  let workerSpecPath = path.join(f_dispatchDir(dataDir), 'worker-spec.md');
  const originalSpec = fs.readFileSync(workerSpecPath, 'utf8');
  const selectedSpec = i_applyLitenviPrompt(originalSpec, projectRoot, 'develop');
  if (selectedSpec !== originalSpec) {
    // 开启时为本轮冻结规范，避免开关切换污染其他批次或默认关闭的行为。
    workerSpecPath = path.join(path.dirname(f_batchPath(dataDir, batchId)), 'worker-spec.md');
    fs.mkdirSync(path.dirname(workerSpecPath), { recursive: true });
    fs.writeFileSync(workerSpecPath, selectedSpec);
  }
  const prompt = f_generatePrompt({ projectRoot, workerSpecPath, agent: execAgent, modelSource: modelSource === 'follow' ? 'follow' : (modelSource === 'manual' ? 'manual' : null), model: modelSource === 'follow' ? null : model, level: modelSource === 'follow' ? null : level });
  const batch = {
    batchId,
    mode,
    agent: execAgent, // REQ-20260908-020：执行 Agent（存量账本缺字段同义 zcode）
    projectRoot,
    createdAt: f_nowIso(),
    lastActivityAt: f_nowIso(),
    // REQ-20260910-027：developer 字段不再写（存量账本保留不迁移，读取侧不透出）
    // REQ-20260913-003：不再冻结候选——缺省 candidates 为空（领取时实时读取已计划队列），
    // 仅显式 ids（终态任务单条目重建）作为队首种子落账。
    candidates: scoped ? base.map((x) => x.id) : [],
    prompt,
    ...(selectedSpec !== originalSpec ? { workerSpecPath } : {}),
    status: 'prepared',
    pauseRequested: false,
    abortRequested: false,
    currentRunId: null,
  };
  fs.mkdirSync(path.dirname(f_batchPath(dataDir, batchId)), { recursive: true });
  f_saveBatch(dataDir, batch);
  // REQ-20260906-023：新账本落盘后清理超出保留上限的最旧记录
  const pruned = f_pruneBatches(dataDir);
  return { batch, created: true, pruned };
}

// 创建时的受阻计数（供看板展示，依赖后续满足会动态解除；实时口径含未入账候选）
export function i_blockedCountAtCreate(dataDir, batch) {
  const policies = i_readPolicies(dataDir);
  return i_effectiveCandidates(dataDir, batch)
    .filter((id) => {
      try {
        return i_readStatus(i_resolveItemDir(dataDir, id).dir).status === 'planned';
      } catch {
        return false;
      }
    })
    .filter((id) => i_depBlocked(dataDir, id, policies)).length;
}

// ---------- 实施互斥（.locks/impl.lock；无超时接管，异常走人工核对） ----------

function f_implLockPath(dataDir) {
  return path.join(dataDir, 'runtime', '.locks', 'impl.lock');
}

function f_acquireImplLock(dataDir, payload) {
  i_assertNoImplAttention(dataDir); // 失败待核对期间其他批次同样不得开工（BUG-20260906-003）
  i_acquireLock(f_implLockPath(dataDir), Infinity, payload); // Infinity：不因过期自动接管
}

// 预留成功后补写锁内容（runId/itemId），供 claim 冲突提示指明在实施哪一条
function f_stampImplLock(dataDir, extra) {
  try {
    const cur = i_readImplLockIfExists(dataDir) || {};
    fs.writeFileSync(f_implLockPath(dataDir), JSON.stringify({ ...cur, ...extra }));
  } catch (error) {
    console.warn(`实施锁补写失败（忽略）：${error.message}`); // 尽力而为的锁信息补写：失败只影响冲突提示详略，不影响互斥本身
  }
}

// 失败待核对占用（BUG-20260906-003）：本运行的失败无法确认工作区可继续时，
// 不释放实施互斥，改为在锁上标记 attention（项目暂停），其他入口一律被拒；
// 人工在批次上恢复（暂停→恢复）后由 pauseBatch 解除。
function f_holdImplAttention(dataDir, run, reason) {
  const lock = i_readImplLockIfExists(dataDir);
  if (lock && (lock.runId === run.runId || lock.owner === run.owner)) {
    try {
      fs.writeFileSync(f_implLockPath(dataDir), JSON.stringify({
        ...lock, attention: true, attentionReason: reason, attentionAt: f_nowIso(),
      }));
    } catch (error) {
      console.error(`实施互斥 attention 标记写入失败（项目暂停可能未生效，请人工核对实施锁）：${error.message}`); // 安全标记写失败不抛错（不改变返回面），但必须显式留痕
    }
  }
}

// REQ-20260914-001 提交不完整挂起占用（attentionKind='confirm'）：旧版「待人工确认提交」会把项目
// 实施占用标成待核对、挡住后续所有领取。REQ-20261129-001 起挂起只针对该条目的收口，不再写这种
// 占用（收尾照常释放实施锁）；这里只保留对存量占用标记的识别与解除（resumeAfterConfirm /
// pauseBatch），升级前留下的挂起确认后照旧恢复。
function f_releaseImplLockIf(dataDir, pred) {
  const lock = i_readImplLockIfExists(dataDir);
  if (lock && pred(lock)) {
    try { fs.unlinkSync(f_implLockPath(dataDir)); } catch (error) { if (error.code !== 'ENOENT') console.warn(`实施锁释放失败（忽略）：${error.message}`); } // 已不存在视为已释放
  }
}

// ---------- 领取与核对（worker 入口） ----------

// 实时候选（REQ-20260913-003）：批次概念退役后，本轮执行不再冻结候选快照——每次盘点都实时
// 读取当前已计划队列（最旧优先）。返回生效候选 = 账本已登记候选（含显式 ids 队首种子与存量账本）
// ∪ 当前实时候选（排除其他未结束账本已登记条目，兼容存量排队数据，一个条目至多属于一轮）。
export function i_effectiveCandidates(dataDir, batch) {
  const known = new Set(batch.candidates);
  for (const other of i_unfinishedBatches(dataDir)) {
    if (other.batchId !== batch.batchId) {
      for (const id of other.candidates || []) known.add(id);
    }
  }
  return [...batch.candidates, ...i_candidateItems(dataDir).filter((x) => !known.has(x.id)).map((x) => x.id)];
}

export function i_nextItem(dataDir, batchId, { owner = null } = {}) {
  owner = owner || i_actor();
  const batch = i_getBatch(dataDir, batchId);
  if (batch.status === 'needs_attention') {
    throw new i_AtbError(`任务 ${batchId} 待人工核对（needs_attention），请先到 Status Board 查看失败原因`);
  }
  // 存量数据防抢：存在更早的未结束账本时本轮仍在排队，不得越过队首领取；
  // impl 互斥为第二道防线，此检查保证 A 项间空隙 B 也不会被派发。
  const prior = i_unfinishedBatches(dataDir).find((b) => b.batchId !== batchId &&
    (String(b.createdAt || '').localeCompare(String(batch.createdAt || '')) < 0 ||
      (String(b.createdAt || '') === String(batch.createdAt || '') && b.batchId < batchId)));
  if (prior) {
    throw new i_AtbError(`任务 ${batchId} 排队中：前序任务 ${prior.batchId} 尚未结束，当前任务结束后自动接续，不得抢先领取`);
  }
  // REQ-20260908-020：任务已终止——停止派发（在途执行不受影响，需在对应子代理会话人工停止）
  if (batch.abortRequested) {
    return { stop: 'aborted', counts: f_batchState(dataDir, batch).counts, notice: '任务已终止：不再派发后续项' };
  }
  const state0 = f_batchState(dataDir, batch);
  if (state0.currentRun && !f_FINAL_RUN_PHASES.has(state0.currentRun.phase)) {
    const r = state0.currentRun;
    throw new i_AtbError(
      `当前执行未收尾：${r.runId}（${r.itemId}，owner ${r.owner}，${r.phase}）。` +
      '先核对旧子 Agent 是否结束，不得创建第二个实施任务'
    );
  }
  // REQ-20261129-001：「待人工确认提交」只挂起该条目的收口，不再拦住整个队列——后续条目
  // 照常领取（人工暂停 / 终止 / 在途保护的判定都在前面）。条目自己挂着确认记录的不可再派发
  //（下方逐候选跳过）；一条都领不到且还有待确认时才停下并如实说明（见收尾分支）。
  if (batch.pauseRequested) {
    return { stop: 'paused', counts: state0.counts, notice: '已暂停后续领取（在途执行不受影响）' };
  }

  // 项目实施互斥：预留 → 认领 → 实施 → 收尾核对 全程持有（跨进程文件锁），
  // 回执收尾（finishRun/releaseReservation）才释放；获取失败即说明被占用（Z04）
  f_acquireImplLock(dataDir, { kind: 'batch', batchId, owner, at: f_nowIso() });
  const policies = i_readPolicies(dataDir);
  const candidates = i_effectiveCandidates(dataDir, batch);
  // REQ-20261129-001：挂着「待人工确认提交」的条目在确认闭环前不派发（认领入口同样只拦该条目）
  const confirmItemIds = new Set(i_waitingDevelopConfirms(dataDir).map((c) => c.itemId));
  for (const itemId of candidates) {
    // 已有终态运行跳过；REQ-20260908-026：retryItems 标记的条目重新领取（新执行尝试）
    if (state0.finalByItem.has(itemId) && !state0.retryItems.has(itemId)) continue;
    let st = null;
    try {
      st = i_readStatus(i_resolveItemDir(dataDir, itemId).dir);
    } catch {
      continue; // 条目目录损坏：跳过，不派发
    }
    if (st.status !== 'planned' || st.owner) continue; // 已被认领/流转：自然出局
    if (confirmItemIds.has(itemId)) continue; // 待人工确认提交：确认闭环前不派发
    if (i_depBlocked(dataDir, itemId, policies)) continue; // 依赖未满足：本轮跳过
    if (batch.retryItems && batch.retryItems[itemId]) {
      delete batch.retryItems[itemId]; // 重新领取成功：清除重试标记（随下方 saveBatch 落盘）
      if (!Object.keys(batch.retryItems).length) delete batch.retryItems;
    }
    const runId = f_nextDispatchId(dataDir, 'run');
    const run = {
      runId,
      batchId,
      itemId,
      owner,
      executor: batch.mode,
      createdAt: f_nowIso(),
      startedAt: null,
      phase: 'reserved',
      childSessionId: null,
      attempts: 1,
      cancelRequested: false,
      reason: null,
      reportRef: null,
    };
    fs.mkdirSync(path.dirname(f_runPath(dataDir, runId)), { recursive: true });
    // REQ-20260911-009：预留即拍工作区快照——回执核验通过后的自动提交以此为归因基线
    // （期间未变化的预留前脏改动不卷入；非 git 项目为 null，收尾时明确跳过）。
    run.treeSnapshot = i_workingTreeSnapshot(batch.projectRoot);
    f_saveRun(dataDir, run);
    f_stampImplLock(dataDir, { runId, itemId });
    batch.currentRunId = runId;
    batch.status = 'running'; // 有效运行登记：待启动 → 执行中
    f_saveBatch(dataDir, batch);
    const boardDir = i_resolveItemDir(dataDir, itemId).dir;
    // REQ-20261125-005：领取返回带工作区路径（不创建目录——工作区在认领时由 claim 确保存在；
    // 非 git 项目为 null）
    const worktree = i_predictWorktree(batch.projectRoot, itemId);
    // BUG-20261201-007：条目已有有效工作区时，条目目录与文档清单改取工作区里的——分析稿、停放现场的
    // 改动都只在工作区里，看板目录里的同名文档可能还是登记模板；执行者照「条目目录」读到模板会误判受阻。
    const worktreeRec = i_readWorktree(dataDir, itemId);
    const usableWorktree = worktreeRec && i_worktreeView(dataDir, itemId)?.valid ? worktreeRec : null;
    const dir = usableWorktree ? i_worktreeItemDirOf(batch.projectRoot, usableWorktree.path, boardDir) : boardDir;
    return {
      runId,
      batchId,
      itemId,
      title: st.title,
      itemDir: dir,
      docs: i_orderedDocs(dir),
      workerSpec: batch.workerSpecPath || path.join(f_dispatchDir(dataDir), 'worker-spec.md'),
      owner,
      ...(worktree ? { worktree } : {}),
    };
  }
  // 无可实施候选：释放互斥并收尾（含仅余阻塞项——不派空 worker）
  const state = f_batchState(dataDir, batch);
  const dispo = f_remainingDisposition(dataDir, batch, state, policies);
  // REQ-20261129-001：还有条目待人工确认提交时批次不就地收尾（保持可恢复，确认后从收口
  // 环节继续）；提示与 check 逐字一致。没有待确认时沿用原收尾口径。
  const confirmStop = f_waitingCommitStop(dataDir, state, dispo);
  batch.currentRunId = null;
  if (!confirmStop) batch.status = 'finished';
  f_saveBatch(dataDir, batch);
  f_releaseImplLockIf(dataDir, () => true);
  const counts = { ...state.counts };
  if (dispo.blockedIds.length) counts.blockedPending = dispo.blockedIds.length;
  if (confirmStop) {
    return {
      stop: confirmStop.blocked ? 'blocked' : 'confirm',
      counts,
      notice: confirmStop.notice,
      waiting: confirmStop.waiting.slice(0, 20).map((c) => c.itemId), // CLI 文本输出逐项指名
    };
  }
  return {
    stop: state.counts.remaining > 0 ? 'blocked' : 'finished',
    counts,
  };
}

// 预留释放：仅限「尚未认领」或「已被他人认领」的竞态；本运行已认领则拒绝
export function i_releaseReservation(dataDir, runId, { reason = '' } = {}) {
  const run = f_getRun(dataDir, runId);
  if (f_FINAL_RUN_PHASES.has(run.phase) || run.phase === 'interrupted') {
    throw new i_AtbError(`运行 ${runId} 已收尾（${run.phase}），无需释放`);
  }
  const st = i_readStatus(i_resolveItemDir(dataDir, run.itemId).dir);
  if (st.status !== 'accepted' && st.owner === run.owner) {
    throw new i_AtbError(
      `${run.itemId} 已被本运行认领（in-progress，owner ${run.owner}）；` +
      '认领后的失败保持业务状态，请改用 run receipt --result failed 收尾'
    );
  }
  run.phase = 'interrupted';
  run.reason = String(reason || '预留释放').slice(0, f_REASON_MAX_CHARS);
  run.finishedAt = f_nowIso();
  f_saveRun(dataDir, run);
  const batch = i_getBatch(dataDir, run.batchId);
  if (batch.currentRunId === runId) batch.currentRunId = null;
  const state = f_batchState(dataDir, batch);
  if (!batch.pauseRequested) {
    batch.status = state.counts.remaining > 0 ? 'running' : 'finished';
  }
  f_saveBatch(dataDir, batch);
  f_releaseImplLockIf(dataDir, (l) => l.runId === runId || l.owner === run.owner);
  return { ok: true, runId, itemId: run.itemId };
}

// ---------- 重新执行（REQ-20260908-026） ----------

// 异常 / 已中断执行记录的「重新执行」：核验占用后把条目重新纳入本轮待处理
// （标记 retryItems，计数改记待处理、保留原记录与失败原因），下一轮 next 重新领取产生新尝试。
// 不自动修改人工管理的业务状态：被认领条目一律拒绝并给出人工处理指引；
// 终态任务不在此路径——由前端以该条目重建新的待启动任务并复制调度提示词承接。
export function i_retryRun(dataDir, runId) {
  const run = f_getRun(dataDir, runId);
  if (run.phase === 'reported' || run.phase === 'skipped') {
    throw new i_AtbError(`运行 ${runId} 结果为 ${run.phase}（非异常记录），无需重新执行`);
  }
  if (!f_FINAL_RUN_PHASES.has(run.phase) && run.phase !== 'interrupted') {
    throw new i_AtbError(`运行 ${runId} 尚未收尾（${run.phase}）：在途执行不得重复派发，请先核对旧子代理是否结束`);
  }
  const batch = i_getBatch(dataDir, run.batchId);
  if (batch.status === 'needs_attention') {
    throw new i_AtbError(`任务 ${batch.batchId} 待人工核对（needs_attention）：请先在面板恢复领取（暂停→恢复）后再重试`);
  }
  if (batch.abortRequested || batch.status === 'finished') {
    throw new i_AtbError(`任务 ${batch.batchId} 已${batch.abortRequested ? '终止' : '结束'}：请通过新一轮任务承接（按该条目重建并复制调度提示词）`);
  }
  const state = f_batchState(dataDir, batch);
  if (state.runs.some((r) => r.itemId === run.itemId && !f_FINAL_OR_SKIP(r.phase) && r.phase !== 'interrupted')) {
    throw new i_AtbError(`${run.itemId} 已有在途执行：不得重复派发造成双执行`);
  }
  const { dir } = i_resolveItemDir(dataDir, run.itemId);
  const st = i_readStatus(dir);
  if (st.status !== 'planned' || st.owner) {
    throw new i_AtbError(
      `${run.itemId} 当前为 ${st.status}${st.owner ? `（由 ${st.owner} 认领）` : ''}：重新执行不自动修改人工管理的业务状态，` +
      '请先确认旧子代理已停止并在 Status Board 人工处理该条目（回到已计划且未认领），再点「重新执行」',
    );
  }
  if (!state.finalByItem.has(run.itemId)) {
    return { ok: true, batchId: batch.batchId, itemId: run.itemId, alreadyPending: true, notice: '该条目已在待处理队列中，等待下一轮领取' };
  }
  if (state.retryItems.has(run.itemId)) {
    return { ok: true, batchId: batch.batchId, itemId: run.itemId, alreadyQueued: true, notice: '已在重试队列中（重复点击不产生重复执行）' };
  }
  batch.retryItems = { ...(batch.retryItems || {}), [run.itemId]: runId };
  const counts = f_batchState(dataDir, batch).counts;
  batch.status = batch.pauseRequested ? 'paused' : (counts.remaining > 0 ? 'running' : 'finished');
  batch.lastActivityAt = f_nowIso();
  f_saveBatch(dataDir, batch);
  const attempt = state.runs.filter((r) => r.itemId === run.itemId).length + 1;
  return {
    ok: true, batchId: batch.batchId, itemId: run.itemId, attempt,
    notice: `已加入本轮重试队列（第 ${attempt} 次尝试），保留原异常记录；遵守暂停与串行领取规则`,
  };
}

// ---------- 续接（BUG-20260916-002）：blocked 终态记录 + 条目仍被原 owner 认领 ----------

// 该条目当前是否存在在途（非终态）运行：全量扫描运行账本（跨批次，与 nextItem 在途保护同口径）。
// 排除 manual-<itemId> 手动 /dev 归因记录（BUG-20260915-007：executor='manual'、batchId=null，
// 承载认领快照周期而非执行占用；续接流程本身按同 owner 续认复用该周期）。
function f_itemInFlightRun(dataDir, itemId) {
  const dir = f_runsDir(dataDir);
  if (!fs.existsSync(dir)) return null;
  for (const n of fs.readdirSync(dir)) {
    const r = f_readJson(path.join(dir, n, 'run.json'));
    if (r && r.itemId === itemId && r.executor !== 'manual'
      && !f_FINAL_OR_SKIP(r.phase) && r.phase !== 'interrupted') return r;
  }
  return null;
}

// 续接提示词（BUG-20260916-002）：任务记录「重新执行」对 blocked 终态记录的承接——
// 条目业务状态未被 blocked 回执改变（仍 in-progress、原 owner 持有）时，不走普通新批次
// 重建入队（createBatch scoped 候选只收 planned 且未认领，必然报「均不可入队」），而是生成
// 续接提示词：新执行代理沿用原 owner 幂等续认（core.claim 对 in-progress 同 owner 放行），
// 按单项 /dev 流程继续实施、测试、上报。不新建 run 账目、不改人工管理的业务状态。
// 返回：{ ok:true, prompt,… } 或 { ok:false, fallback:'none'|'rebuild', message }——
// fallback=none（在途防线）由前端直接展示指引；fallback=rebuild 维持既有重建路径与报错口径。
export function i_continueRun(dataDir, runId, { projectRoot = null, atbPath = ATB_PATH } = {}) {
  const run = f_getRun(dataDir, runId);
  // 防线优先（防双执行）：该条目存在在途（非终态）运行 → 不得生成续接提示词
  const inflight = f_itemInFlightRun(dataDir, run.itemId);
  if (inflight) {
    return {
      ok: false, fallback: 'none',
      message: `${run.itemId} 已有在途执行（${inflight.runId}，owner ${inflight.owner}）：不得重复派发造成双执行，请先核对旧子代理是否结束`,
    };
  }
  if (run.phase !== 'blocked') {
    return {
      ok: false, fallback: 'rebuild',
      message: `运行 ${runId} 结果为 ${run.phase}（非受阻记录）：续接仅适用于 blocked 回执的记录，请走原「重新执行」路径`,
    };
  }
  const { dir } = i_resolveItemDir(dataDir, run.itemId);
  const st = i_readStatus(dir);
  if (st.status !== 'in-progress' || st.owner !== run.owner) {
    return {
      ok: false, fallback: 'rebuild',
      message: `${run.itemId} 当前为 ${st.status}${st.owner ? `（由 ${st.owner} 认领）` : ''}：不满足续接条件（须仍为 in-progress 且由原认领身份 ${run.owner} 持有），请按原路径处理`,
    };
  }
  const root0 = projectRoot || i_getBatch(dataDir, run.batchId).projectRoot;
  const workerSpecPath = path.join(f_dispatchDir(dataDir), 'worker-spec.md');
  const prompt = [
    '你是本项目的单项续接执行代理，只负责一项，完成后即结束；不得派发新的子代理。',
    '本提示词由任务记录「重新执行」对受阻（blocked）记录生成：条目仍由原认领身份持有（in-progress），请沿用原认领身份续认后继续实施，不走普通新批次入队。',
    '',
    `项目根：${root0}`,
    `条目：${run.itemId} ${st.title || ''}`,
    `原认领身份（owner）：${run.owner}`,
    `条目文档：${path.join(dir, 'README.md')}、${path.join(dir, 'design.md')}（Bug 必读引入来源节）`,
    `执行规范：${workerSpecPath}（事实源 skills/agent-team-board/worker-spec.md，派发时已复制到数据目录）`,
    '',
    '执行步骤：',
    '1. 开工前核对：确认旧 worker 已停止且无活动 worker——后端已核验该条目无在途运行，旧子代理会话是否已停止请与人工确认后再继续。',
    '2. 以原认领身份幂等续认（同 owner 放行补锁，不改动业务状态）：',
    `   node ${atbPath} claim ${run.itemId} --by ${run.owner}`,
    '3. 按单项 /dev 流程继续实施：读条目 README.md 与 design.md → TDD（测试先红后绿，npm test 全量通过）→ 收口上报（report 不带 --run，由系统按认领快照自动收口提交）：',
    `   node ${atbPath} report ${run.itemId} --framework <框架> --summary "<要点>" --by ${run.owner}`,
    '',
    '红线（必须遵守）：',
    '- 不走普通新批次入队（不 batch next / batch create）；',
    '- 不复用终态旧运行、不新建 run 账目、不 run receipt；',
    '- 不代替人工接受条目或确认完成（accepted / planned / done 仅限人工）；',
    '- 不修改人工管理的业务状态（不退回已计划、不清除认领身份）。',
  ].join('\n');
  return { ok: true, runId, itemId: run.itemId, title: st.title || '', owner: run.owner, prompt: i_applyLitenviPrompt(prompt, root0, 'develop') };
}

// ---------- 已取消回执（BUG-20260916-003） ----------

// 条目人工确认完成（in-progress → done）时自动关闭其名下仍处 blocked 终态的批次 run：
// 账本留痕（run.cancelled 记录取消时间 / 路径 / 操作者），phase 保持 'blocked' 不改写——
// 回执历史原样保留，只是叠加取消标记；batchState 计数（checkBatch / batchSummary /
// batchBrief 与面板受阻口径）经 blockedRunCancelled 不再计入。幂等：已标记的 run 跳过。
// 只处理批次账本（batchId 非空）：manual-<ID> 归因记录（executor='manual'）与
// codex-exec 运行（各有独立口径）不改写。由 core.setStatus 在 done 流转时调用；
// 留痕失败不阻断人工确认完成（读时口径按条目 done 兜底）。
export function i_cancelBlockedRunsWithItemDone(dataDir, itemId, { by = null, note = '随条目完成关闭' } = {}) {
  const dir = f_runsDir(dataDir);
  if (!fs.existsSync(dir)) return { cancelled: [] };
  const cancelled = [];
  for (const name of fs.readdirSync(dir)) {
    const r = f_readJson(path.join(dir, name, 'run.json'));
    if (!r || r.itemId !== itemId || !r.batchId || r.phase !== 'blocked' || r.cancelled) continue;
    r.cancelled = { at: f_nowIso(), kind: 'item-done', by: by || i_actor(), note };
    f_saveRun(dataDir, r);
    cancelled.push(r.runId);
  }
  return { cancelled };
}

// ---------- 回执与核对协议 ----------

function f_buildReceipt(run, { result, reportRef, reason, safeToContinue }) {
  const receipt = { version: 1, batchId: run.batchId, runId: run.runId, itemId: run.itemId, result };
  if (result === 'reported') receipt.reportRef = reportRef;
  else {
    receipt.reason = reason;
    receipt.safeToContinue = safeToContinue;
  }
  return receipt;
}

// BUG-20261201-007：受阻原因里指向某份条目文档的说法——说哪份文档空，就对照工作区里的哪一份。
const f_BLOCKED_DOC_CLAIMS = [
  { pattern: /设计为空/, name: 'design.md', label: '设计为空' },
  { pattern: /没有用例|无用例/, name: 'test-cases.md', label: '无用例' },
];

// 私有：受阻回执说「设计为空 / 无用例」，而条目工作区里那份文档存在且不是登记模板时，返回拦截说明；
// 没有工作区、文档不存在或仍是模板、原因不含这些说法时返回 null（回执照常收下）。
function f_blockedReasonDocContradiction(dataDir, run, reason) {
  if (!f_itemDocTemplateJudgeFn) return null;
  const claims = f_BLOCKED_DOC_CLAIMS.filter((claim) => claim.pattern.test(reason));
  if (!claims.length) return null;
  const worktree = i_readWorktree(dataDir, run.itemId);
  if (!worktree || !i_worktreeView(dataDir, run.itemId)?.valid) return null;
  let projectRoot = null;
  try { projectRoot = i_getBatch(dataDir, run.batchId).projectRoot; } catch { return null; }
  const boardDir = i_resolveItemDir(dataDir, run.itemId).dir;
  const worktreeDir = i_worktreeItemDirOf(projectRoot, worktree.path, boardDir);
  const st = i_readStatus(boardDir);
  for (const claim of claims) {
    const file = path.join(worktreeDir, claim.name);
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    if (f_itemDocTemplateJudgeFn({ itemId: run.itemId, type: st.type, title: st.title, name: claim.name, text })) continue;
    return `受阻原因与条目工作区里的文档矛盾，已拦下回执（运行不记受阻、工作区不停放）：原因称「${claim.label}」，但工作区里的 ${claim.name} 不是登记模板：\n  ${file}\n请先进入条目工作区（cd ${worktree.path}）读取文档，核实后用原来的运行重新交回执。`;
  }
  return null;
}

// 内部：包内协作——运行回执收尾（reported / blocked / failed）。异步：reported 回执在自动提交前
// 把本轮条目文档提交到条目分支再核对规格映射（REQ-20261201-003），调用方须 await。
export async function i_finishRun(dataDir, runId, { result, reason = '', reportRef = null, safeToContinue = null } = {}) {
  const run = f_getRun(dataDir, runId);
  if (f_FINAL_RUN_PHASES.has(run.phase)) {
    const same =
      run.phase === result &&
      (result !== 'reported' || run.reportRef === reportRef) &&
      (result === 'reported' || (run.reason || '') === (reason || ''));
    if (!same) throw new i_AtbError(`运行 ${runId} 已有回执（${run.phase}），同一运行不得提交不同回执`);
    return { ok: true, idempotent: true, receipt: f_readJson(path.join(f_runsDir(dataDir), runId, 'receipt.json')) };
  }
  if (!f_RESULTS.includes(result)) {
    throw new i_AtbError(`result 必须是 ${f_RESULTS.join(' | ')}，得到：${result}`);
  }
  if (result === 'reported') {
    if (!reportRef) throw new i_AtbError('reported 回执必须携带 reportRef（条目 test-report 的相对引用），修正示例：atb run receipt <RUN-ID> --result reported --report-ref test-report.md');
    if ([...String(reason || '')].length) throw new i_AtbError('reported 回执不带 reason；异常情况请用 blocked/failed');
  } else {
    reason = String(reason || '').trim();
    if (!reason) throw new i_AtbError(`${result} 回执必须携带简短 reason（详细错误落盘后引用）`);
    if ([...reason].length > f_REASON_MAX_CHARS) {
      throw new i_AtbError(`reason 超过 ${f_REASON_MAX_CHARS} 字：完整错误请写入运行目录文件，回执只留短摘要`);
    }
  }
  const safe = safeToContinue == null ? result === 'blocked' : Boolean(safeToContinue);
  if (result === 'blocked') {
    const contradiction = f_blockedReasonDocContradiction(dataDir, run, reason);
    if (contradiction) throw new i_AtbError(contradiction);
  }
  const receipt = f_buildReceipt(run, { result, reportRef, reason, safeToContinue: safe });

  const flowProjectRoot = (() => {
    try { return i_getBatch(dataDir, run.batchId).projectRoot; } catch { return null; }
  })();
  // 证据核对（Z10）：reported 必须能关联本次 runId/owner/条目与新的上报时间
  if (result === 'reported') {
    const st = i_readStatus(i_resolveItemDir(dataDir, run.itemId).dir);
    if (st.status !== 'in-progress') {
      throw new i_AtbError(`证据不符：${run.itemId} 当前是 ${st.status}（应为 in-progress，即本运行认领后上报）`);
    }
    if (st.owner !== run.owner) {
      throw new i_AtbError(`证据不符：条目 owner 是 ${st.owner}，与运行 owner ${run.owner} 不一致`);
    }
    const rep = st.lastReport;
    if (!rep || rep.runId !== run.runId) {
      throw new i_AtbError('证据不符：本次上报未关联该 runId（atb report 需带 --run；旧报告不能当作本次完成）');
    }
    if (String(rep.at).localeCompare(String(run.createdAt)) < 0) {
      throw new i_AtbError('证据不符：report 时间早于本次运行创建时间，旧报告不能通过核对');
    }
    const itemAbs = i_resolveItemDir(dataDir, run.itemId).dir;
    // REQ-20261125-005：工作区条目的测试报告写在工作区里的条目目录（report 时落盘），
    // reportRef 核对按同一相对路径解析到工作区；没有工作区时保持看板目录口径。
    const wtRecord = i_readWorktree(dataDir, run.itemId);
    // reportRef 相对条目目录解析（工作区条目即工作区里的条目目录）
    const refItemAbs = wtRecord
      ? path.join(wtRecord.path, path.relative(flowProjectRoot, itemAbs))
      : itemAbs;
    const refAbs = path.resolve(refItemAbs, reportRef);
    if (!(refAbs + path.sep).startsWith(refItemAbs + path.sep) || !fs.existsSync(refAbs)) {
      throw new i_AtbError(`reportRef 不在条目目录内或不存在：${reportRef}`);
    }
    // REQ-20261125-001：回执在自动提交之前核对已确认用例——防住「上报之后、交回执之前又改了
    // 已确认用例」的情况，用例改动不得随收口提交入库。拦下时运行不记 reported、不自动提交、
    // 保留已提出的上报记录和工作区，恢复原用例后可用同一运行编号重新交回执；确需改动旧用例，
    // 交回 AI 分析阶段修订。检查先于用例登记检查：整文件删除的现场不进登记检查的逐文件读取。
    const confirmed = i_checkConfirmedCases({ dataDir, itemId: run.itemId });
    if (confirmed.kind === 'blocked') {
      throw new i_AtbError(`已确认用例检查未通过，已拦下回执（运行不记 reported、不自动提交）：\n${confirmed.lines.join('\n')}\n请将用例恢复到认领时的版本后，用原来的运行重新交回执。`);
    }
    if (confirmed.kind === 'unverified') receipt.confirmedCases = { checked: false, note: confirmed.lines[0] };
    // BUG-20261129-002：随目标分支同步被别的条目删除的测试文件不算本单删除，随回执如实注明，
    // 让主会话与人工看到这份文件没有按已确认用例对照。
    if (confirmed.kind === 'pass' && confirmed.targetDeleted?.length) {
      receipt.confirmedCases = { checked: true, targetDeleted: confirmed.targetDeleted.slice(), note: confirmed.lines[1] };
    }
    // REQ-20261125-004：回执在自动提交之前再查一次用例登记——防住「上报之后、交回执之前又加了
    // 未登记用例」的情况，未登记的用例不得随收口提交入库。拦下时运行不记 reported、不自动提交；
    // 未引入 litenvi-node 或没有可用基线时不拦截（skip / unverified，与 atb report 同一判定）。
    const registration = i_checkCaseRegistration({ dataDir, itemId: run.itemId });
    if (registration.kind === 'blocked') {
      throw new i_AtbError(`用例登记检查未通过，已拦下回执（运行不记 reported、不自动提交）：\n${registration.lines.join('\n')}\n请在条目用例文档补登记后，用原来的运行重新交回执。`);
    }
    // REQ-20261201-003 SPEC-01/SPEC-03-4/SPEC-04-2：回执在自动提交之前再核对一次规格映射——防住
    // 「上报之后、交回执之前又改坏了规格与用例的对应」的情况。与 atb report 同一判定：带工作区的
    // 条目先把本轮条目文档提交到条目分支再从该提交核对。拦下时运行不记 reported、不自动提交，
    // 已写入的测试报告原样保留；补齐后用同一运行重新交回执。
    const specMapping = await i_checkReportSpecMapping({ dataDir, itemId: run.itemId });
    if (specMapping.kind === 'blocked') {
      throw new i_AtbError(`${specMapping.lines.join('\n')}\n已拦下回执（运行不记 reported、不自动提交）：补齐后用原来的运行重新交回执。`);
    }
    receipt.specMapping = { checked: specMapping.kind === 'pass', itemCount: specMapping.itemCount, note: specMapping.lines[0] };
  }

  // REQ-20260911-009 到待测试自动 commit：回执核验通过即把本单改动按现行分组规范提交
  // （doc/test/业务，消息「类型: 描述 单号」，只 commit 不 push）。在批量批次内执行，
  // 视同人工授权；由 atb 进程内部执行 git，不经 Agent Bash 工具，不受 state-guard 拦截。
  // 自动提交失败不阻断回执：改动保留在工作区，可 atb run autocommit <RUN-ID> 重试。
  let autoCommit = null;
  let suspendReason = null; // REQ-20260914-001：提交不完整 → 挂起当前条目并暂停队列
  if (result === 'reported') {
    // REQ-20261125-005：工作区条目的收口 = 合回 dev（前置检查 → 整理分组提交 → 只快进 →
    // 根目录发布文档带回看板目录 → 删除工作区）。失败时工作区保留并记「合回失败」，经下方
    // suspendReason 通道声明待人工确认；没有工作区的运行保留既有快照归因。
    const wtRecord = i_readWorktree(dataDir, run.itemId);
    if (wtRecord) {
      const merged = i_mergeBack({ dataDir, projectRoot: flowProjectRoot, itemId: run.itemId, run });
      autoCommit = {
        status: merged.status,
        commits: (merged.commits || []).map((c) => ({ hash: c.hash, subject: c.subject })),
        ...(merged.reason ? { reason: merged.reason } : {}),
        ...(merged.conflictFiles && merged.conflictFiles.length ? { conflictFiles: merged.conflictFiles } : {}),
        ...(merged.errorFull ? { errorFull: merged.errorFull } : {}),
      };
      run.worktree = { path: wtRecord.path, state: merged.worktreeState };
    } else if (run.worktree && run.worktree.state === 'merged') {
      autoCommit = { status: 'skipped', commits: [], reason: '工作区已合回并删除：回执重放不重复提交' };
    } else {
      autoCommit = i_autoCommitForRun({ dataDir, projectRoot: flowProjectRoot, run });
    }
    receipt.autoCommit = {
      status: autoCommit.status,
      commits: (autoCommit.commits || []).map((c) => c.hash),
      // BUG-20260913-006：待人工路径随回执显式上抛（预留前已脏且本单动过，不静默留脏）
      ...(Array.isArray(autoCommit.pendingManual) && autoCommit.pendingManual.length
        ? { pendingManual: autoCommit.pendingManual.slice(0, 20) }
        : {}),
      // REQ-20260923-002：被忽略的根第一层文档差异随回执显式上抛（不随收口提交，保留在工作区）
      //（条目文档已恢复随收口 doc 组提交，不再出现在 ignoredDocs）
      ...(Array.isArray(autoCommit.ignoredDocs) && autoCommit.ignoredDocs.length
        ? { ignoredDocs: autoCommit.ignoredDocs.slice(0, 10) }
        : {}),
      ...(autoCommit.reason ? { reason: autoCommit.reason } : {}),
    };
    // REQ-20260914-001：提交完整性是该条目收尾的前置——归属不明 / 暂扣 / 失败 /
    // 无法确认完整时挂起当前条目（待人工确认提交），文档或部分文件提交成功不得视为
    // 开发完成。REQ-20261129-001：挂起只针对本条目，后续条目继续派发。
    suspendReason = i_commitIncompleteReason(autoCommit);
    if (suspendReason) {
      // BUG-20260915-004：回执挂起原因不再 slice(0, 120) 拦腰截断（会把报错中段关键结论
      // 整段截掉）；保头保尾 + 提高上限至 REASON_MAX_CHARS，超长时中段以省略号衔接。
      receipt.suspended = { itemId: run.itemId, blockType: 'commit', reason: i_clipReasonKeepEnds(suspendReason, f_REASON_MAX_CHARS) };
    }
  }

  const bytes = Buffer.byteLength(JSON.stringify(receipt), 'utf8');
  if (bytes > f_RECEIPT_MAX_BYTES) {
    throw new i_AtbError(`回执超过 ${f_RECEIPT_MAX_BYTES} 字节（${bytes}）：请缩短 reason、用 reportRef 引用详细文件`);
  }

  run.phase = result;
  run.reason = result === 'reported' ? null : reason;
  run.reportRef = result === 'reported' ? reportRef : null;
  run.safeToContinue = result === 'reported' ? null : safe;
  run.finishedAt = f_nowIso();
  if (autoCommit) run.autoCommit = autoCommit;
  // REQ-20261125-005：受阻 / 失败 / 交回分析回执停放工作区（改动提交到书签分支，现场保留，
  // SPEC-04）；书签失败不阻断回执，如实随回执说明（SPEC-04 异常）。交回分析同时把条目
  // 退回「已接受」（历史留痕带原因、释放认领锁、完善状态置未完善），运行记录结果为 returned。
  if (result === 'blocked' || result === 'failed' || result === 'returned') {
    const wtRecord = i_readWorktree(dataDir, run.itemId);
    if (wtRecord) {
      const parkReason = result === 'returned' ? `交回分析：${reason}` : reason;
      const park = i_parkWorktree({ dataDir, projectRoot: flowProjectRoot, itemId: run.itemId, reason: parkReason });
      run.worktree = {
        path: wtRecord.path,
        state: park.ok ? 'parked' : (wtRecord.state || 'active'),
        bookmark: park.bookmark || null,
        ...(park.ok ? {} : { parkError: `停放的书签分支未建立：${park.error || '未知原因'}（工作区目录与改动原样保留）` }),
      };
    }
    if (result === 'returned') {
      f_returnItemToAnalysisFn(dataDir, run.itemId, { by: run.owner || i_actor(), reason });
    }
  }
  f_saveRun(dataDir, run);
  fs.mkdirSync(path.join(f_runsDir(dataDir), runId), { recursive: true });
  // REQ-20261125-005：书签未建立时随回执如实说明（不阻断回执；工作区目录与改动原样保留）
  if (run.worktree && run.worktree.parkError) {
    receipt.worktree = { state: run.worktree.state, bookmark: run.worktree.bookmark || null, parkError: run.worktree.parkError };
  }
  i_writeJsonAtomic(path.join(f_runsDir(dataDir), runId, 'receipt.json'), receipt);

  const batch = i_getBatch(dataDir, run.batchId);
  if (batch.currentRunId === runId) batch.currentRunId = null;
  // BUG-20260919-001：已终止批次不复活——在途子代理被人工终止后仍可能补交回执（interrupted
  // 不在 FINAL_RUN_PHASES，回执不拒绝、上方已照常落账），但收尾重算不得把 abortRequested 终态
  // 批次改回 running/paused/needs_attention：保持 finished 终态（顺带把已被旧缺陷复活的账本就地
  // 修复），不写 pauseRequested、不进入挂起/待核对占用、不触碰项目实施锁（终止时已全量释放，
  // 其后锁可能已归后续批次/手工认领，重放释放会误伤现任持锁者）。
  if (batch.abortRequested) {
    batch.currentRunId = null;
    batch.status = 'finished';
    f_saveBatch(dataDir, batch);
    return { ok: true, receipt };
  }
  const state = f_batchState(dataDir, batch);
  if (suspendReason) {
    // REQ-20260914-001 提交不完整挂起：登记「待人工确认提交」记录，人工「重新核验 / 保持挂起 /
    // 确认并继续」闭环后该条目从收口环节继续。REQ-20261129-001 起只挂起本条目的收口：不再给
    // 批次打暂停标志、不再把项目实施占用标成待核对——后续条目照常领取；这里和正常收尾一样
    // 释放实施锁，批次状态按人工暂停标志重算（有待确认即保持未结束）。
    try {
      i_declareCommitConfirm(dataDir, {
        run, batch, autoCommit, projectRoot: batch.projectRoot,
      });
    } catch (e) {
      // 声明失败（如已有活动记录）不阻断回执落账，如实带入 notice 供人工核对
      // BUG-20260915-004：原因同样保头保尾，不再拦腰截断丢关键段
      suspendReason = `${i_clipReasonKeepEnds(suspendReason, 120)}；挂起登记失败：${String(e.message || e).slice(0, 60)}`;
    }
    batch.status = batch.pauseRequested ? 'paused' : 'running';
    f_saveBatch(dataDir, batch);
    f_releaseImplLockIf(dataDir, (l) => l.runId === runId || l.owner === run.owner);
  } else if (result === 'reported' || result === 'returned' || safe) {
    batch.status = batch.pauseRequested ? 'paused' : (state.counts.remaining > 0 ? 'running' : 'finished');
    f_saveBatch(dataDir, batch);
    f_releaseImplLockIf(dataDir, (l) => l.runId === runId || l.owner === run.owner);
  } else {
    batch.status = 'needs_attention'; // 环境级错误/失败：停止批次，保留未领条目待人工
    f_saveBatch(dataDir, batch);
    // BUG-20260906-003：无法确认工作区可继续时不释放项目实施占用（暂停项目），
    // 手工 claim / 其他批次 / Codex 派发一律被拒，直到人工恢复（暂停→恢复）解除。
    f_holdImplAttention(dataDir, run, reason);
  }
  return { ok: true, receipt };
}

// REQ-20260911-009 自动提交重试入口：自动提交失败的已上报运行，人工/流程可重试
// （幂等：git 历史已含单号或工作区无归属改动时按 skipped 返回，不产生重复提交）。
// REQ-20260914-001：该条目已声明「待人工确认提交」挂起时，补交走确认闭环
// （重新核验 / 确认并继续的授权补交），重试入口不越过人工确认直接提交。
export function i_retryAutoCommit(dataDir, runId) {
  const run = f_getRun(dataDir, runId);
  if (run.phase !== 'reported') {
    throw new i_AtbError(`运行 ${runId} 当前为 ${run.phase}：只有回执核验通过（reported）的运行才能重试自动提交`);
  }
  const flowBatch = i_getBatch(dataDir, run.batchId);
  // REQ-20261125-005：工作区运行的重试入口 = 重试合回（SPEC-05）。条目挂着「待人工确认」
  // 时不再拒绝——重试从没完成的步骤接着做，合回成功后这条待人工确认随之关闭
  //（README「待确认」第 9 项）；没有工作区的运行保留既有守卫（确认闭环内授权补交）。
  const wtRecord = i_readWorktree(dataDir, run.itemId);
  if (wtRecord || (run.worktree && run.worktree.path)) {
    const merged = i_mergeBack({ dataDir, projectRoot: flowBatch.projectRoot, itemId: run.itemId, run });
    const autoCommit = {
      status: merged.status,
      commits: (merged.commits || []).map((c) => ({ hash: c.hash, subject: c.subject })),
      ...(merged.reason ? { reason: merged.reason } : {}),
      ...(merged.conflictFiles && merged.conflictFiles.length ? { conflictFiles: merged.conflictFiles } : {}),
      ...(merged.errorFull ? { errorFull: merged.errorFull } : {}),
    };
    run.worktree = { ...(run.worktree || { path: wtRecord ? wtRecord.path : null }), state: merged.worktreeState };
    run.autoCommit = autoCommit;
    f_saveRun(dataDir, run);
    if (merged.status === 'committed') {
      try {
        i_resolveConfirmAfterMerge(dataDir, run.itemId, {
          by: 'system',
          commits: autoCommit.commits.map((c) => ({ hash: c.hash, subject: c.subject })),
        });
      } catch (e) {
        // 确认关闭失败不影响合回结果：记录保持 waiting 也可人工处理
        console.warn(`合回成功后关闭待人工确认失败（不影响合回）：${e.message}`);
      }
    }
    return { ok: true, runId, itemId: run.itemId, autoCommit };
  }
  const waitingHere = i_waitingDevelopConfirms(dataDir).some((c) => c.itemId === run.itemId);
  if (waitingHere) {
    return {
      ok: true, runId, itemId: run.itemId,
      autoCommit: {
        status: 'skipped', commits: [],
        reason: `${run.itemId} 已挂起待人工确认提交：请到 Status Board 任务页「待人工确认」重新核验并确认后继续（授权补交在确认闭环内执行）`,
      },
    };
  }
  const autoCommit = i_autoCommitForRun({ dataDir, projectRoot: flowBatch.projectRoot, run });
  run.autoCommit = autoCommit;
  f_saveRun(dataDir, run);
  return { ok: true, runId, itemId: run.itemId, autoCommit };
}

// 最小核对（主调度入口）：只含当前执行、计数与 nextAction，≤2 KiB
export function i_checkBatch(dataDir, batchId) {
  const batch = i_getBatch(dataDir, batchId);
  const state = f_batchState(dataDir, batch);
  const currentRun = state.currentRun;
  const active = currentRun && !f_FINAL_RUN_PHASES.has(currentRun.phase) && currentRun.phase !== 'interrupted';

  // REQ-20261129-001：判定顺序与 nextItem 同源同序（在途 → 待核对 → 终止 → 人工暂停 →
  // 有无可派发条目）。「待人工确认提交」只挂起该条目：还有可派发条目时照常 continue；
  // 一条都派不了且还有待确认时才 stop，并与 next 同报「待人工确认提交：共 N 项（…）」——
  // 不就地置 finished、不提示可启动新一轮（BUG-20261025-001）。人工暂停与终止照旧优先。
  let nextAction = 'continue';
  let notice = '';
  let blockedPending = 0;
  if (active) {
    nextAction = 'needs_attention';
    notice = `当前执行未收尾（${currentRun.runId} ${currentRun.itemId} owner ${currentRun.owner}），执行状态待核对`;
  } else if (batch.status === 'needs_attention') {
    nextAction = 'needs_attention';
    const bad = state.runs.find((r) => f_FINAL_RUN_PHASES.has(r.phase) && r.phase !== 'reported');
    notice = `任务待人工核对：${bad ? `${bad.itemId} ${bad.phase}（${bad.reason || ''}）` : '存在失败/受阻运行'}`
      + '；核对遗留改动后通过 暂停→恢复 解除项目占用';
  } else if (batch.abortRequested) {
    nextAction = 'stop';
    notice = '任务已人工终止：不再派发后续项；在途子代理请在对应子代理会话人工停止';
  } else if (batch.pauseRequested) {
    nextAction = 'stop';
    notice = '已暂停后续领取（在途执行不受影响；立即停止请到 Zcode 原生任务界面操作）';
  } else if (state.counts.remaining === 0) {
    const confirmStop = f_waitingCommitStop(dataDir, state, f_remainingDisposition(dataDir, batch, state));
    nextAction = 'stop';
    if (confirmStop) {
      notice = confirmStop.notice;
    } else {
      notice = '本轮队列已处理完毕：实时队列已取空，可启动新一轮';
      if (batch.status !== 'finished') {
        batch.status = 'finished';
        f_saveBatch(dataDir, batch);
      }
    }
  } else {
    // BUG-20260906-001：remaining 只看终态运行，覆盖不了「剩余项当前全部不可派发」——
    // 全部依赖受阻（或盘点后被认领/流转）时若仍返回 continue，主调度会反复派空 worker
    // （next 每轮都 stop=blocked）。须与 next 同口径判 stop，并带准确受阻计数。
    const dispo = f_remainingDisposition(dataDir, batch, state);
    blockedPending = dispo.blockedIds.length;
    if (dispo.dispatchable === 0) {
      nextAction = 'stop';
      const confirmStop = f_waitingCommitStop(dataDir, state, dispo);
      if (confirmStop) {
        notice = confirmStop.notice;
      } else {
        const parts = [];
        if (dispo.blockedIds.length) parts.push(`依赖受阻 ${dispo.blockedIds.length} 项`);
        if (dispo.outIds.length) parts.push(`已被认领或流转 ${dispo.outIds.length} 项`);
        notice = `本轮剩余 ${state.counts.remaining} 项暂不可实施（${parts.join('，')}），不派空 worker`;
        if (batch.status !== 'finished') {
          batch.status = 'finished';
          f_saveBatch(dataDir, batch);
        }
      }
    }
  }

  const payload = {
    version: 1,
    batchId: batch.batchId,
    status: batch.status,
    current: active
      ? { runId: currentRun.runId, itemId: currentRun.itemId, owner: currentRun.owner, phase: currentRun.phase, at: currentRun.createdAt }
      : null,
    counts: blockedPending ? { ...state.counts, blockedPending } : state.counts,
    nextAction,
    notice: notice || undefined,
  };
  const bytes = Buffer.byteLength(JSON.stringify(payload), 'utf8');
  if (bytes > f_CHECK_MAX_BYTES) {
    throw new i_AtbError(`核对响应超过 ${f_CHECK_MAX_BYTES} 字节（${bytes}）：请检查 notice/reason 长度`);
  }
  return payload;
}

// ---------- 暂停/摘要/记录 ----------

// BUG-20260908-023：终态批次判定——已终止（abortRequested/aborted）或已结束（finished）的开发批次
// 不得再被暂停/恢复改写状态；返回可读原因（供 CLI/HTTP 入口透传明确错误），非终态返回 null
export function i_batchTerminalReason(batch) {
  if (batch.abortRequested || batch.aborted) return '任务已人工终止，不能暂停/恢复';
  if (batch.status === 'finished') return '任务已结束，不能暂停/恢复';
  return null;
}

export function i_pauseBatch(dataDir, batchId, paused) {
  const batch = i_getBatch(dataDir, batchId);
  // BUG-20260908-023：终态批次（已终止/已结束）幂等拒绝——不写 pauseRequested、不改 status，
  // 防止暂停请求把 finished 复活为 paused（恢复方向也不得把终止态翻回 running）；
  // 已终止批次的 attention 占用在 abortBatch 内已全量释放，拒绝不影响恢复解除占用的语义
  if (i_batchTerminalReason(batch)) return batch;
  batch.pauseRequested = Boolean(paused);
  const state = f_batchState(dataDir, batch);
  const active = state.currentRun && !f_FINAL_RUN_PHASES.has(state.currentRun.phase);
  if (paused && !active) batch.status = 'paused';
  else if (!paused && batch.status === 'paused') batch.status = 'running';
  f_saveBatch(dataDir, batch);
  // 人工恢复领取 = 已核对失败遗留改动：解除该批次留下的项目暂停占用（BUG-20260906-003）
  if (!paused) f_releaseImplLockIf(dataDir, (l) => l.attention && l.batchId === batchId);
  return batch;
}

// REQ-20260914-001 确认并继续（提交核验通过后恢复）：由服务端在 confirmCommitContinue
// 成功后调用。REQ-20261129-001：挂起不再给批次打暂停标志、不再把项目实施占用标成待核对，
// 所以这里不再解除人工暂停——等待期间人工点了「暂停后续领取」的，确认后批次仍保持暂停，
// 直到人工恢复领取。唯一例外是升级前旧版挂起留下的占用（attentionKind='confirm'）：它和
// 配套写入的旧版暂停标志一起随确认解除，存量挂起确认后照旧恢复派发。
export function i_resumeAfterConfirm(dataDir, batchId) {
  const batch = i_getBatch(dataDir, batchId);
  const term = i_batchTerminalReason(batch);
  if (term) {
    // 已终止/已结束的批次无需恢复：占用已在终止时全量释放，如实返回
    return { ok: true, batchId, alreadyTerminal: true, notice: term };
  }
  const before = i_readImplLockIfExists(dataDir);
  if (before && before.attentionKind === 'confirm') {
    if (batch.pauseRequested) i_pauseBatch(dataDir, batchId, false);
    f_releaseImplLockIf(dataDir, (l) => l.attentionKind === 'confirm');
  }
  const after = i_readImplLockIfExists(dataDir);
  return {
    ok: true,
    batchId,
    released: Boolean(before && (before.attention || before.attentionKind)) && (!after || !after.attention),
    status: i_getBatch(dataDir, batchId).status,
  };
}

// BUG-20261128-006 提交挂起作废后的队列恢复（退回已计划、面板「解除挂起」两个入口共用）：挂起
// 来自某个批次、且项目里已没有其他等待中的提交挂起时，沿用「确认并继续」的恢复通路
//（i_resumeAfterConfirm：解除该批次因挂起而设的暂停），不需要人工再点一次恢复。别的条目确实
// 还在等人工确认提交时不动批次——队列本来就该继续挂起。批次已删除 / 已终止时无需恢复，如实
// 跳过，不阻断调用方。返回是否执行了恢复。
// 内部：包内协作（core 退回已计划收尾、server 解除挂起接口调用）
export function i_resumeAfterConfirmCancel(dataDir, cancelled) {
  if (!cancelled || !cancelled.batchId || i_waitingDevelopConfirms(dataDir).length) return false;
  try {
    i_resumeAfterConfirm(dataDir, cancelled.batchId);
    return true;
  } catch (error) {
    console.warn(`提交挂起作废后队列恢复跳过（批次已删除/终止，不阻断）：${error && error.message ? error.message : error}`);
    return false;
  }
}

// REQ-20260908-020 终止出局账（不占 currentRun；直接写终态 run 供记录展示）
function f_skipBatchRun(dataDir, batch, itemId, reason) {
  const runId = f_nextDispatchId(dataDir, 'run');
  const run = {
    runId,
    batchId: batch.batchId,
    itemId,
    owner: 'batch-abort',
    executor: batch.agent || batch.mode,
    createdAt: f_nowIso(),
    startedAt: null,
    phase: 'skipped',
    childSessionId: null,
    attempts: 0,
    cancelRequested: false,
    reason: String(reason).slice(0, f_REASON_MAX_CHARS),
    reportRef: null,
    finishedAt: f_nowIso(),
  };
  fs.mkdirSync(path.dirname(f_runPath(dataDir, runId)), { recursive: true });
  f_saveRun(dataDir, run);
  return run;
}

// REQ-20260908-020 终止开发任务（人工，二次确认后调用）：
// - 停止派发后续项（abortRequested，next 一律 stop=aborted）；
// - 在途/排队运行落 interrupted 并注明人工终止（已认领条目的业务状态不动，由人工后续处理）；
// - 剩余未领取项落 skipped 出局账；impl 互斥全部释放（含 attention 占用）；批次转 finished + aborted 终止态。
// 在途子代理运行在主调度会话内，看板无法直接停止——notice 提示到对应会话人工停止。
export function i_abortBatch(dataDir, batchId) {
  const batch = i_getBatch(dataDir, batchId);
  if (batch.abortRequested) {
    // BUG-20260919-001：幂等分支不能只返回——账本可能已被在途回执复活（abortRequested=true +
    // status=running 并存，队首永久 stop=aborted 阻塞后续批次派发）。重复终止应具备自愈能力：
    // 在途运行补 interrupted、未出局候选补 skipped 出局账、清 currentRunId、status 重算回 finished。
    // 不触碰项目实施锁：原终止时已全量释放，其后锁可能已归后续批次/手工认领，重放释放会误伤
    // 现任持锁者。
    const state = f_batchState(dataDir, batch);
    for (const r of state.runs) {
      if (f_FINAL_OR_SKIP(r.phase) || r.phase === 'interrupted') continue;
      r.phase = 'interrupted';
      r.reason = '人工终止任务（幂等修复）';
      r.finishedAt = f_nowIso();
      f_saveRun(dataDir, r);
    }
    const handled = new Set(state.runs.filter((r) => f_FINAL_OR_SKIP(r.phase) || r.phase === 'interrupted').map((r) => r.itemId));
    for (const itemId of i_effectiveCandidates(dataDir, batch)) {
      if (handled.has(itemId)) continue;
      f_skipBatchRun(dataDir, batch, itemId, '任务终止，剩余项出局（幂等修复）');
    }
    batch.currentRunId = null;
    if (batch.status !== 'finished') {
      batch.status = 'finished';
      f_saveBatch(dataDir, batch);
    }
    return { ok: true, batchId, aborted: true, counts: f_batchState(dataDir, batch).counts, notice: '任务已终止（幂等返回，账本已核校为终止终态）' };
  }
  const state = f_batchState(dataDir, batch);
  for (const r of state.runs) {
    if (f_FINAL_OR_SKIP(r.phase) || r.phase === 'interrupted') continue;
    r.phase = 'interrupted';
    r.reason = '人工终止任务';
    r.finishedAt = f_nowIso();
    f_saveRun(dataDir, r);
  }
  const handled = new Set(state.runs.filter((r) => f_FINAL_OR_SKIP(r.phase) || r.phase === 'interrupted').map((r) => r.itemId));
  for (const itemId of i_effectiveCandidates(dataDir, batch)) {
    if (handled.has(itemId)) continue;
    f_skipBatchRun(dataDir, batch, itemId, '任务终止，剩余项出局');
  }
  batch.abortRequested = true;
  batch.aborted = true;
  batch.currentRunId = null;
  batch.status = 'finished';
  f_saveBatch(dataDir, batch);
  f_releaseImplLockIf(dataDir, () => true);
  const counts = f_batchState(dataDir, batch).counts;
  return {
    ok: true,
    batchId,
    aborted: true,
    counts,
    notice: '任务已终止：停止派发后续项，剩余项已出局；在途子代理请在对应子代理会话人工停止',
  };
}

export function i_listRuns(dataDir, batchId, { offset = 0, limit = 20 } = {}) {
  const runs = f_batchRuns(dataDir, batchId);
  // REQ-20260908-026：attempt = 本批次内该条目的第几次执行（按创建时间正序计数，供记录「第 N 次」展示）
  const attemptByRun = new Map();
  const seenPerItem = new Map();
  for (const r of [...runs].reverse()) {
    seenPerItem.set(r.itemId, (seenPerItem.get(r.itemId) || 0) + 1);
    attemptByRun.set(r.runId, seenPerItem.get(r.itemId));
  }
  const records = runs.slice(offset, offset + limit).map((r) => ({
    runId: r.runId,
    itemId: r.itemId,
    // REQ-20260908-001：记录带条目标题（看板批次记录单号后展示）；条目已删除等读取失败回退空串
    title: f_itemTitleOrEmpty(dataDir, r.itemId),
    owner: r.owner,
    // REQ-20260908-020：skipped（终止出局）原样透出，其余非终态映射 in-flight
    result: f_FINAL_RUN_PHASES.has(r.phase) || r.phase === 'interrupted' || r.phase === 'skipped' ? r.phase : 'in-flight',
    // BUG-20260916-003：已取消的受阻回执透出标注（写时留痕优先；条目已 done 的存量
    // 未标记 run 就地识别为 legacy），供面板展示「已取消（…）」并收敛「重新执行」入口。
    cancelled: r.phase === 'blocked'
      ? (r.cancelled
        ? { kind: r.cancelled.kind || 'item-done', at: r.cancelled.at || null }
        : (f_itemIsDone(dataDir, r.itemId) ? { kind: 'item-done-legacy', at: null } : null))
      : null,
    reason: r.reason || null,
    reportRef: r.reportRef || null,
    // REQ-20261125-005：工作区信息透出（运行记录「工作区」一格：在途/已停放/合回失败/已合回并删除）
    ...(r.worktree ? { worktree: {
      ...r.worktree,
      state: r.worktree.state === 'cleanup-pending' && !i_readWorktree(dataDir, r.itemId)
        ? 'merged' : r.worktree.state,
    } } : {}),
    at: r.finishedAt || r.createdAt,
    attempt: attemptByRun.get(r.runId) || 1,
  }));
  return { total: runs.length, records };
}

// 条目标题读取（容错）：与 server.mjs /api/batch/current 的 currentRun 同口径
function f_itemTitleOrEmpty(dataDir, itemId) {
  try {
    return i_readStatus(i_resolveItemDir(dataDir, itemId).dir).title || '';
  } catch {
    return '';
  }
}

// 批次摘要（新主会话续接 / 看板展示）：当前执行、计数、最近记录与提示词（候选实时口径）。
// 缺省解析队首（最早未结束账本），排队账本不被最新账本顶掉；
// 全部结束时回退最新账本（已结束面板 / 启动新一轮入口语义）。
export function i_batchSummary(dataDir, batchId = null) {
  const batch = batchId
    ? i_getBatch(dataDir, batchId)
    : (i_queueHeadBatch(dataDir) || i_latestBatch(dataDir));
  if (!batch) throw new i_AtbError('尚无进行中的任务：请先在看板启动');
  const state = f_batchState(dataDir, batch);
  const policies = i_readPolicies(dataDir);
  const blockedIds = i_effectiveCandidates(dataDir, batch)
    .filter((id) => (!state.finalByItem.has(id) || state.retryItems.has(id)) && i_depBlocked(dataDir, id, policies))
    .filter((id) => {
      try {
        return i_readStatus(i_resolveItemDir(dataDir, id).dir).status === 'planned';
      } catch {
        return false;
      }
    });
  const { records, total: recordsTotal } = i_listRuns(dataDir, batch.batchId, { offset: 0, limit: 5 });
  // REQ-20260908-026：待处理队列（按领取顺序，含重试标记条目）——面板仅展示最近 2 条
  const pending = i_effectiveCandidates(dataDir, batch)
    .filter((id) => !state.finalByItem.has(id) || state.retryItems.has(id))
    .map((id) => ({ id, title: f_itemTitleOrEmpty(dataDir, id) }));
  return {
    batch,
    currentRun: state.currentRun,
    counts: state.counts,
    blockedIds,
    records,
    recordsTotal, // REQ-20260908-026：完整账面数（展示上限仅为界面限制）
    pending,
    check: i_checkBatch(dataDir, batch.batchId),
  };
}

// REQ-20260910-003 全局看板：本轮执行简报（纯只读，REQ-20260913-003 起不透出批次号）。
// 计数与当前项与 /api/batch/current 面板同源（batchState 同一函数，实时候选口径）；
// 不调用 checkBatch（它可能改账本状态）、不写任何账本、不碰锁。
export function i_batchBrief(dataDir, batchOrId) {
  const b = typeof batchOrId === 'string' ? i_getBatch(dataDir, batchOrId) : batchOrId;
  const state = f_batchState(dataDir, b);
  const cur = state.currentRun;
  return {
    kind: 'develop',
    mode: b.mode,
    status: b.status,
    pauseRequested: Boolean(b.pauseRequested),
    abortRequested: Boolean(b.abortRequested),
    aborted: Boolean(b.aborted),
    // REQ-20260910-027：不再透出 developer（存量账本字段保留不迁移）
    createdAt: b.createdAt,
    lastActivityAt: b.lastActivityAt,
    current: cur
      ? { itemId: cur.itemId, title: f_itemTitleOrEmpty(dataDir, cur.itemId), owner: cur.owner, createdAt: cur.createdAt }
      : null,
    counts: { ...state.counts },
  };
}

