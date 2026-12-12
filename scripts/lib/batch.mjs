// REQ-20260906-002 Zcode 批量开发 —— 共用批次/执行账本核心层。
// 与 REQ-20260906-003（Codex 自动派发）共用：存储规范、项目实施互斥与回执协议。
// REQ-20260908-010：选单口径从 accepted 切换为 planned（已计划），领取时实时吸收新置计划条目。
// 事实源：<dataDir>/dispatch/{settings.json, worker-spec.md, batches/<batchId>/batch.json, runs/<runId>/run.json}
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
  i_projectRootOfBoard,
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
// REQ-20261206-001：强制收尾把条目送回已计划（已上报与未上报走 core 的两条系统专用通路，选择在 core 里做）。
// 与上面同款经注册注入，避免依赖循环；core 装载时注册（见 core.mjs 底部），运行期恒可用。
let f_forceCloseoutToPlannedFn = null;
export function i_registerForceCloseoutTransition(fn) {
  f_forceCloseoutToPlannedFn = fn;
}

export function i_registerItemDocTemplateJudge(fn) {
  f_itemDocTemplateJudgeFn = fn;
}

// REQ-20260908-019：批次上限设置已移除（BATCH_LIMIT_* 常量随之删除）——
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
// REQ-20261211-010：批量真源合并为 skills/atb-req/batch.md（原 worker-spec.md 与 batch-execution.md）；
// 快照目标路径 runtime/dispatch/worker-spec.md 与刷新行为不变。
const WORKER_SPEC_SRC = path.join(pluginRoot, 'skills', 'atb-req', 'batch.md');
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
  // REQ-20261124-004：条目依赖与本项模型已下线，旧策略文件只存这两项设置——存在即清理，不再新建
  fs.rmSync(path.join(f_dispatchDir(dataDir), 'policies.json'), { force: true });
  // 执行规范快照进项目数据目录：提示词引用项目内路径，插件升级不致悬空。
  // BUG-20261202-034：每次初始化都从插件当前规范刷新副本（旧副本只指向 docs 旧布局时会永远
  // 不刷新，新批次继续按旧快照把运行材料写进 docs 旧目录）；批次内快照与历史证据不受影响
  const specDst = path.join(f_dispatchDir(dataDir), 'worker-spec.md');
  try {
    fs.copyFileSync(WORKER_SPEC_SRC, specDst);
  } catch {
    if (!fs.existsSync(specDst)) {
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

function f_getBatch(dataDir, batchId) {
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
function f_unfinishedBatches(dataDir) {
  return f_listBatches(dataDir)
    .filter((b) => b.status !== 'finished')
    .sort((a, b) =>
      String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
      String(a.batchId).localeCompare(String(b.batchId)));
}
function f_getRun(dataDir, runId) {
  const r = f_readJson(f_runPath(dataDir, runId));
  if (!r || !r.runId) throw new i_AtbError(`找不到运行：${runId}`);
  return r;
}

// REQ-20261201-012：loop 运行不再挂批次账本——运行归属的项目根按「批次账本 → 数据目录父目录」
// 回退解析（与 i_retryAutoCommit 的手工运行回退同口径）。
function f_runProjectRoot(dataDir, run) {
  try {
    return f_getBatch(dataDir, run.batchId).projectRoot;
  } catch {
    return i_projectRootOfBoard(dataDir);
  }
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
  const candidates = f_effectiveCandidates(dataDir, batch);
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
    // REQ-20261211-010 SPEC-17：批量路线必须确定读到 atb-req 的流程与收尾规则。
    '流程与收尾：需求管理流程、数据规范与状态机见 skills/atb-req/SKILL.md，上报后的收尾规则见 skills/atb-req/closeout.md（与执行规范同目录随插件分发）。',
  ];
  const params = [
    '运行参数（随项目与任务变化，命令占位符以本区实际值为准）：',
    `项目：${projectRoot}`,
    `执行规范：${workerSpecPath}`,
    `调度核对入口：node ${atbPath} loop check --dir ${projectRoot}`,
    ...modelLine,
  ];
  return i_applyLitenviPrompt([...common, '', ...params].join('\n'), projectRoot, 'develop');
}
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
function f_effectiveCandidates(dataDir, batch) {
  const known = new Set(batch.candidates);
  for (const other of f_unfinishedBatches(dataDir)) {
    if (other.batchId !== batch.batchId) {
      for (const id of other.candidates || []) known.add(id);
    }
  }
  return [...batch.candidates, ...i_candidateItems(dataDir).filter((x) => !known.has(x.id)).map((x) => x.id)];
}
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
  // REQ-20261201-012：loop 运行没有批次账本——跳过批次状态重算，只释放实施互斥
  if (run.batchId) {
    const batch = f_getBatch(dataDir, run.batchId);
    if (batch.currentRunId === runId) batch.currentRunId = null;
    const state = f_batchState(dataDir, batch);
    if (!batch.pauseRequested) {
      batch.status = state.counts.remaining > 0 ? 'running' : 'finished';
    }
    f_saveBatch(dataDir, batch);
  }
  f_releaseImplLockIf(dataDir, (l) => l.runId === runId || l.owner === run.owner);
  return { ok: true, runId, itemId: run.itemId };
}
// 内部：包内协作——人工在任务面板强制收尾一条在途运行（REQ-20261206-001）。
// 只在确认对应子代理会话已经结束后使用。未认领的运行等同 i_releaseReservation；已认领的运行先让
// 条目回已计划（清空认领者、删除认领锁、已上报的清除上报标记），再按失败回执收尾（停放工作区，
// 已写入的改动保留、不合回）。两种情况都删除这条运行自己的实施锁——只认 runId 相同、或没有
// runId 且 owner 相同的锁；同一个主会话派发的多次运行 owner 相同，不能按 owner 一概删除。
// 运行记录写 manualCloseout（操作人、时间、原因、来源 task-panel）。返回收尾后的运行记录。
export async function i_forceCloseoutRun(dataDir, runId, { reason = '', by = null } = {}) {
  const run = f_getRun(dataDir, runId);
  if (f_FINAL_RUN_PHASES.has(run.phase) || run.phase === 'interrupted') {
    throw new i_AtbError(`运行 ${runId} 已收尾（${run.phase}），无需重复收尾`);
  }
  const text = String(reason ?? '').trim();
  if (!text) throw new i_AtbError('强制收尾必须填写原因');
  if ([...text].length > f_REASON_MAX_CHARS) {
    throw new i_AtbError(`原因超过 ${f_REASON_MAX_CHARS} 字：请缩短后重试`);
  }
  const actor = by || i_actor();
  const claimed = f_runClaimedItem(dataDir, run);
  if (claimed) {
    // 条目先回已计划：这一步被拒（待人工决策未答、分析确认未作答）时尚未写任何数据，直接报错；
    // 而后面的收尾万一失败，重新强制收尾会按「未认领」路径释放预留，不会卡死。
    if (!f_forceCloseoutToPlannedFn) throw new i_AtbError('强制收尾的状态流转未装配（core 未装载）');
    f_forceCloseoutToPlannedFn(dataDir, run.itemId, { by: actor, note: `任务面板人工强制收尾（运行 ${runId}）：${text}` });
    await i_finishRun(dataDir, runId, { result: 'failed', reason: text, safeToContinue: false });
  } else {
    i_releaseReservation(dataDir, runId, { reason: text });
  }
  f_releaseImplLockIf(dataDir, (l) => l.runId === runId || (l.runId == null && l.owner === run.owner));
  const closed = f_getRun(dataDir, runId);
  closed.manualCloseout = { by: actor, at: f_nowIso(), reason: text, source: 'task-panel' };
  f_saveRun(dataDir, closed);
  return { ok: true, run: closed };
}

// 私有：这条运行是否已认领条目（判定与 i_releaseReservation 一致：条目不是 accepted 且 owner 等于运行的 owner）。
function f_runClaimedItem(dataDir, run) {
  const st = i_readStatus(i_resolveItemDir(dataDir, run.itemId).dir);
  return st.status !== 'accepted' && st.owner === run.owner;
}

export function i_cancelBlockedRunsWithItemDone(dataDir, itemId, { by = null, note = '随条目完成关闭' } = {}) {
  const dir = f_runsDir(dataDir);
  if (!fs.existsSync(dir)) return { cancelled: [] };
  const cancelled = [];
  for (const name of fs.readdirSync(dir)) {
    const r = f_readJson(path.join(dir, name, 'run.json'));
    if (!r || r.itemId !== itemId || r.executor === 'manual' || r.phase !== 'blocked' || r.cancelled) continue;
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
  let projectRoot = f_runProjectRoot(dataDir, run);
  if (!projectRoot) return null;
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

  const flowProjectRoot = f_runProjectRoot(dataDir, run);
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

  // REQ-20261201-012：loop 运行没有批次账本——收尾只做占用处理，不重算批次状态
  if (!run.batchId) {
    if (suspendReason) {
      try {
        i_declareCommitConfirm(dataDir, {
          run, batch: null, autoCommit, projectRoot: f_runProjectRoot(dataDir, run),
        });
      } catch (e) {
        suspendReason = `${i_clipReasonKeepEnds(suspendReason, 120)}；挂起登记失败：${String(e.message || e).slice(0, 60)}`;
        console.warn(`提交挂起声明失败（回执照常落账）：${e.message}`);
      }
      f_releaseImplLockIf(dataDir, (l) => l.runId === runId || l.owner === run.owner);
    } else if (result === 'reported' || result === 'returned' || safe) {
      f_releaseImplLockIf(dataDir, (l) => l.runId === runId || l.owner === run.owner);
    } else {
      // 环境级失败：不释放项目实施占用（暂停项目），直到人工核对（面板恢复解除）
      f_holdImplAttention(dataDir, run, reason);
    }
    return { ok: true, receipt };
  }
  const batch = f_getBatch(dataDir, run.batchId);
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
  // BUG-20261202-001：手工 /dev 开发的运行编号形如 manual-<单号>、批次号为空，按批次号取
  // 批次会在路径拼接处拿到 null 直接崩溃（The "path" argument … null）。批次取不到时回退
  // 用看板数据目录的父目录（即项目根）：手工运行没有批次账本，项目根就是看板所在项目，
  // 与批量运行经 batch.projectRoot 拿到的是同一个值。
  const flowProjectRoot = (() => {
    try { return f_getBatch(dataDir, run.batchId).projectRoot; } catch { return path.dirname(path.resolve(dataDir)); }
  })();
  // REQ-20261125-005：工作区运行的重试入口 = 重试合回（SPEC-05）。条目挂着「待人工确认」
  // 时不再拒绝——重试从没完成的步骤接着做，合回成功后这条待人工确认随之关闭
  //（README「待确认」第 9 项）；没有工作区的运行保留既有守卫（确认闭环内授权补交）。
  const wtRecord = i_readWorktree(dataDir, run.itemId);
  if (wtRecord || (run.worktree && run.worktree.path)) {
    const merged = i_mergeBack({ dataDir, projectRoot: flowProjectRoot, itemId: run.itemId, run });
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
  const autoCommit = i_autoCommitForRun({ dataDir, projectRoot: flowProjectRoot, run });
  run.autoCommit = autoCommit;
  f_saveRun(dataDir, run);
  return { ok: true, runId, itemId: run.itemId, autoCommit };
}
function f_batchTerminalReason(batch) {
  if (batch.abortRequested || batch.aborted) return '任务已人工终止，不能暂停/恢复';
  if (batch.status === 'finished') return '任务已结束，不能暂停/恢复';
  return null;
}

function f_pauseBatch(dataDir, batchId, paused) {
  const batch = f_getBatch(dataDir, batchId);
  // BUG-20260908-023：终态批次（已终止/已结束）幂等拒绝——不写 pauseRequested、不改 status，
  // 防止暂停请求把 finished 复活为 paused（恢复方向也不得把终止态翻回 running）；
  // 已终止批次的 attention 占用在 abortBatch 内已全量释放，拒绝不影响恢复解除占用的语义
  if (f_batchTerminalReason(batch)) return batch;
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
// BUG-20261204-001 缺口回补（REQ-20261201-012 迁移回归）：批次账本随批次机制取消后，升级前
// 存量确认记录仍带 batchId，但账本文件不再存在——此前 f_getBatch 直接抛「找不到批次」，调用方
// 按「已删除/终止，占用已释放」跳过，旧版挂起写下的待核对占用（impl.lock attentionKind=confirm）
// 确认后无人解除，loop next 一直报「项目已挂起」。现账本缺失时按已收尾处理：只解除该旧版占用。
export function i_resumeAfterConfirm(dataDir, batchId) {
  const legacyBatch = f_readJson(f_batchPath(dataDir, batchId));
  if (!legacyBatch || !legacyBatch.batchId) {
    f_releaseImplLockIf(dataDir, (l) => l.attentionKind === 'confirm');
    return {
      ok: true,
      batchId,
      alreadyTerminal: true,
      notice: '批次账本已随批次机制取消（REQ-20261201-012）：按已收尾处理，仅解除旧版待核对占用',
    };
  }
  const batch = legacyBatch;
  const term = f_batchTerminalReason(batch);
  if (term) {
    // 已终止/已结束的批次无需恢复：占用已在终止时全量释放，如实返回
    return { ok: true, batchId, alreadyTerminal: true, notice: term };
  }
  const before = i_readImplLockIfExists(dataDir);
  if (before && before.attentionKind === 'confirm') {
    if (batch.pauseRequested) f_pauseBatch(dataDir, batchId, false);
    f_releaseImplLockIf(dataDir, (l) => l.attentionKind === 'confirm');
  }
  const after = i_readImplLockIfExists(dataDir);
  return {
    ok: true,
    batchId,
    released: Boolean(before && (before.attention || before.attentionKind)) && (!after || !after.attention),
    status: batch.status,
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
function f_itemTitleOrEmpty(dataDir, itemId) {
  try {
    return i_readStatus(i_resolveItemDir(dataDir, itemId).dir).title || '';
  } catch {
    return '';
  }
}
function f_loopStatePath(dataDir) {
  return path.join(f_dispatchDir(dataDir), 'loop.json');
}

// 私有：读 loop 状态（缺省未终止）。
function f_readLoopState(dataDir) {
  return f_readJson(f_loopStatePath(dataDir)) || { version: 1, aborted: false };
}

// 私有：写 loop 状态。
function f_saveLoopState(dataDir, st) {
  i_writeJsonAtomic(f_loopStatePath(dataDir), st);
}

// 内部：包内协作——终止本轮（面板「终止本轮」与 atb loop abort 共用）。
// 只写终止标记：之后 loop next 一律返回 stop: aborted；在途执行不受影响，
// 实施锁保留给在途运行；终止后可再开新一轮（clearLoop 重置标记）。
export function i_loopAbort(dataDir) {
  f_ensureDispatch(dataDir);
  const st = f_readLoopState(dataDir);
  st.aborted = true;
  st.abortedAt = f_nowIso();
  f_saveLoopState(dataDir, st);
  return { ok: true, aborted: true, notice: '任务已终止：停止派发后续项；在途子代理请在对应子代理会话人工停止' };
}

// 私有：重置终止标记（开新一轮时调用；原 i_loopReset，自 i_loopStart 收敛启动判定后仅本文件使用，降级文件私有）。
function f_loopReset(dataDir) {
  const st = f_readLoopState(dataDir);
  if (!st.aborted && !st.startedAt) return { ok: true, changed: false };
  f_saveLoopState(dataDir, { version: 1, aborted: false, startedAt: f_nowIso() });
  return { ok: true, changed: true };
}

// 内部：包内协作——开新一轮（面板「开始 / 启动新一轮」共用入口，服务端 /api/batch/create 调用）。
// SPEC-03-2：已有一轮在执行时拒绝重复启动——有在途运行，或本轮已开始（loop.json 写过 startedAt）
// 且未终止、队列里还有可领条目，都算「一轮在执行」，与 loop next 的在途保护同一口径；
// SPEC-03-4：上一轮已人工终止时放行再开（终止态由 f_loopReset 清除）；
// SPEC-03-1：队列已空且无在途时不进入运行态。拒绝时不得改写 loop.json（起点标记保持原样）。
export function i_loopStart(dataDir) {
  f_ensureDispatch(dataDir);
  const st = f_readLoopState(dataDir);
  const check = i_checkLoop(dataDir);
  const remaining = check.counts?.remaining ?? 0;
  if (!st.aborted && (check.current || (st.startedAt && remaining > 0))) {
    throw new i_AtbError('已有进行中的任务：同一时间只有一轮执行');
  }
  if (!check.current && remaining === 0) {
    throw new i_AtbError('当前没有可领条目：请先在看板接受条目并「移入计划」（仅已计划且未被认领的条目进入实时队列）');
  }
  f_loopReset(dataDir);
  return { candidates: i_candidateItems(dataDir).length };
}

// 私有：全部 loop 运行记录（排除批次存量与手工 /dev 归因记录），创建时间倒序。
function f_loopRuns(dataDir) {
  const dir = f_runsDir(dataDir);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .map((n) => f_readJson(path.join(dir, n, 'run.json')))
    .filter((r) => r && r.runId && !r.batchId && r.executor !== 'manual')
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

// 私有：loop 在途运行（未收尾且非中断/出局）。
function f_loopActiveRun(dataDir) {
  return f_loopRuns(dataDir).find((r) =>
    !f_FINAL_RUN_PHASES.has(r.phase) && r.phase !== 'interrupted' && r.phase !== 'skipped') || null;
}

// 私有：loop 计数（面板/核对展示用；队列只看条目状态，终态计数仅作留痕汇总）。
function f_loopCounts(dataDir) {
  const runs = f_loopRuns(dataDir);
  const counts = { total: 0, reported: 0, blocked: 0, failed: 0, returned: 0, remaining: 0 };
  const finalByItem = new Map();
  for (const r of runs) {
    if (f_FINAL_OR_SKIP(r.phase) && !finalByItem.has(r.itemId)) finalByItem.set(r.itemId, r);
  }
  for (const r of finalByItem.values()) {
    if (f_blockedRunCancelled(dataDir, r)) continue;
    if (counts[r.phase] != null) counts[r.phase]++;
  }
  const confirmItemIds = new Set(i_waitingDevelopConfirms(dataDir).map((c) => c.itemId));
  const candidates = i_candidateItems(dataDir).filter((x) => !confirmItemIds.has(x.id));
  counts.remaining = candidates.length;
  counts.total = candidates.length + counts.reported + counts.blocked + counts.failed + counts.returned;
  return counts;
}

// loop 领取：与批次 next 同一套互斥与回执协议，只是不再有批次账本——
// 候选实时读取「已计划、未被认领」队列（最旧优先），没有「本轮已有终态记录就跳过」的判定；
// 预留成功写运行记录（无批次编号字段）并持有实施互斥直到回执收尾。
export function i_loopNext(dataDir, { owner = null } = {}) {
  owner = owner || i_actor();
  f_ensureDispatch(dataDir);
  const loop = f_readLoopState(dataDir);
  if (loop.aborted) {
    return { stop: 'aborted', counts: f_loopCounts(dataDir), notice: '任务已终止：不再派发后续项' };
  }
  // 在途保护（SPEC-01-3 / SC-03）：已有未收尾运行时不重复派发同一条目；同项目串行
  //（实施互斥照旧生效），在途未收尾时不派新项——还有可领条目时提示等待回执，
  // 没有可领条目时按取空收尾（stop finished），不再像批次那样抛错中断。
  const active = f_loopActiveRun(dataDir);
  if (active) {
    const counts0 = f_loopCounts(dataDir);
    if (counts0.remaining > 0) {
      return {
        stop: 'busy',
        counts: counts0,
        notice: `当前执行未收尾：${active.runId}（${active.itemId}，owner ${active.owner}，${active.phase}）。先核对旧子 Agent 是否结束，不得创建第二个实施任务`,
      };
    }
    return { stop: 'finished', counts: counts0 };
  }
  // 项目实施互斥：预留 → 认领 → 实施 → 收尾核对 全程持有（与批次 next 同口径）
  f_acquireImplLock(dataDir, { kind: 'loop', owner, at: f_nowIso() });
  // REQ-20261129-001 沿用：挂着「待人工确认提交」的条目在确认闭环前不派发
  const confirmItemIds = new Set(i_waitingDevelopConfirms(dataDir).map((c) => c.itemId));
  const projectRoot = i_projectRootOfBoard(dataDir);
  for (const item of i_candidateItems(dataDir)) {
    if (confirmItemIds.has(item.id)) continue;
    let st = null;
    try {
      st = i_readStatus(i_resolveItemDir(dataDir, item.id).dir);
    } catch {
      continue; // 条目目录损坏：跳过，不派发
    }
    if (st.status !== 'planned' || st.owner) continue; // 已被认领/流转：自然出局
    const runId = f_nextDispatchId(dataDir, 'run');
    const run = {
      runId,
      itemId: item.id,
      owner,
      executor: 'subagent',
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
    // REQ-20260911-009：预留即拍工作区快照（与批次 next 同口径）
    run.treeSnapshot = i_workingTreeSnapshot(projectRoot);
    f_saveRun(dataDir, run);
    f_stampImplLock(dataDir, { runId, itemId: item.id });
    const boardDir = i_resolveItemDir(dataDir, item.id).dir;
    const worktree = i_predictWorktree(projectRoot, item.id);
    // BUG-20261201-007：条目已有有效工作区时，条目目录与文档清单改取工作区里的
    const worktreeRec = i_readWorktree(dataDir, item.id);
    const usableWorktree = worktreeRec && i_worktreeView(dataDir, item.id)?.valid ? worktreeRec : null;
    const dir = usableWorktree ? i_worktreeItemDirOf(projectRoot, usableWorktree.path, boardDir) : boardDir;
    return {
      runId,
      itemId: item.id,
      title: st.title,
      itemDir: dir,
      docs: i_orderedDocs(dir),
      workerSpec: path.join(f_dispatchDir(dataDir), 'worker-spec.md'),
      owner,
      ...(worktree ? { worktree } : {}),
    };
  }
  // 无可实施候选：释放互斥并按 stop 收尾（不派空 worker）
  const counts = f_loopCounts(dataDir);
  const waiting = i_waitingDevelopConfirms(dataDir);
  f_releaseImplLockIf(dataDir, () => true);
  if (waiting.length) {
    return {
      stop: 'confirm',
      counts,
      notice: `${i_waitingConfirmNotice('待人工确认提交', waiting, '请到 Status Board 任务页「待人工确认」核对差异并确认后继续')}`,
      waiting: waiting.slice(0, 20).map((c) => c.itemId),
    };
  }
  return { stop: 'finished', counts };
}

// loop 最小核对（主调度入口）：nextAction（continue/stop/needs_attention）+ 当前执行 + 计数，≤2 KiB。
export function i_checkLoop(dataDir) {
  f_ensureDispatch(dataDir);
  const loop = f_readLoopState(dataDir);
  const current = f_loopActiveRun(dataDir);
  let nextAction = 'continue';
  let notice = '';
  if (current) {
    nextAction = 'needs_attention';
    // REQ-20261206-001：提示保留原文，后面带上这条运行的两条命令行收尾写法（另可在任务面板「强制收尾」）
    notice = `当前执行未收尾（${current.runId} ${current.itemId} owner ${current.owner}），执行状态待核对`
      + `；可在任务面板「强制收尾」，或命令行收尾：未认领时 atb run release ${current.runId}；`
      + `已认领时 atb run receipt ${current.runId} --result failed --reason "原因"`;
  } else if (loop.aborted) {
    nextAction = 'stop';
    notice = '任务已人工终止：不再派发后续项；在途子代理请在对应子代理会话人工停止';
  } else {
    const counts = f_loopCounts(dataDir);
    if (counts.remaining === 0) {
      nextAction = 'stop';
      const waiting = i_waitingDevelopConfirms(dataDir);
      notice = waiting.length
        ? i_waitingConfirmNotice('待人工确认提交', waiting, '请到 Status Board 任务页「待人工确认」核对差异并确认后继续')
        : '本轮队列已处理完毕：实时队列已取空，可启动新一轮';
    }
  }
  const payload = {
    version: 1,
    status: loop.aborted ? 'aborted' : (current ? 'running' : 'idle'),
    current: current
      ? { runId: current.runId, itemId: current.itemId, owner: current.owner, phase: current.phase, at: current.createdAt }
      : null,
    counts: f_loopCounts(dataDir),
    nextAction,
    notice: notice || undefined,
  };
  const bytes = Buffer.byteLength(JSON.stringify(payload), 'utf8');
  if (bytes > f_CHECK_MAX_BYTES) {
    throw new i_AtbError(`核对响应超过 ${f_CHECK_MAX_BYTES} 字节（${bytes}）：请检查 notice 长度`);
  }
  return payload;
}

// loop 调度提示词（SPEC-07）：只含核对入口与启动下一项两个动作及必要纪律，不含批次编号。
export function i_loopPrompt(dataDir, { projectRoot = null, modelSource = 'follow' } = {}) {
  f_ensureDispatch(dataDir);
  const root = projectRoot || i_projectRootOfBoard(dataDir);
  const workerSpecPath = path.join(f_dispatchDir(dataDir), 'worker-spec.md');
  return f_generatePrompt({ projectRoot: root, workerSpecPath, modelSource });
}

// loop 运行记录分页（面板「本轮记录」读取；无批次维度，全量 loop 运行倒序）。
export function i_listLoopRuns(dataDir, { offset = 0, limit = 20 } = {}) {
  const runs = f_loopRuns(dataDir);
  const attemptByRun = new Map();
  const seenPerItem = new Map();
  for (const r of [...runs].reverse()) {
    seenPerItem.set(r.itemId, (seenPerItem.get(r.itemId) || 0) + 1);
    attemptByRun.set(r.runId, seenPerItem.get(r.itemId));
  }
  const records = runs.slice(offset, offset + limit).map((r) => ({
    runId: r.runId,
    itemId: r.itemId,
    title: f_itemTitleOrEmpty(dataDir, r.itemId),
    owner: r.owner,
    result: f_FINAL_RUN_PHASES.has(r.phase) || r.phase === 'interrupted' || r.phase === 'skipped' ? r.phase : 'in-flight',
    cancelled: r.phase === 'blocked'
      ? (r.cancelled
        ? { kind: r.cancelled.kind || 'item-done', at: r.cancelled.at || null }
        : (f_itemIsDone(dataDir, r.itemId) ? { kind: 'item-done-legacy', at: null } : null))
      : null,
    reason: r.reason || null,
    reportRef: r.reportRef || null,
    // REQ-20261206-001：人工强制收尾的留痕（操作人 / 时间 / 原因 / 来源），面板记录行据此标注
    ...(r.manualCloseout ? { manualCloseout: r.manualCloseout } : {}),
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

// 全局看板 loop 简报（只读）：在途运行存在时给一行运行中简报，否则返回 null。
export function i_loopBrief(dataDir) {
  const check = i_checkLoop(dataDir);
  const cur = check.current;
  if (!cur) return null; // 未运行（idle/aborted 且无在途）：全局总览不显示该行
  return {
    kind: 'develop',
    mode: 'subagent',
    status: 'running',
    pauseRequested: false,
    abortRequested: Boolean(f_readLoopState(dataDir).aborted),
    aborted: false,
    createdAt: cur.at,
    lastActivityAt: cur.at,
    current: { itemId: cur.itemId, title: f_itemTitleOrEmpty(dataDir, cur.itemId), owner: cur.owner, createdAt: cur.at },
    counts: { ...check.counts },
  };
}
