// REQ-20260906-002 Zcode 批量开发 —— 共用批次/执行账本核心层。
// 与 REQ-20260906-003（Codex 自动派发）共用：存储规范、项目实施互斥与回执协议。
// REQ-20260908-010：选单口径从 accepted 切换为 planned（已计划），领取时实时吸收新置计划条目。
// 事实源：<dataDir>/dispatch/{settings.json, worker-spec.md, batches/<batchId>/batch.json, runs/<runId>/run.json}
// 全部 JSON 经本模块原子写入；Agent 不手写。条目业务状态仍走 core.claim/report 状态机。

import fs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import path from 'node:path';
import { promisify } from 'node:util';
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
  // REQ-20261212-001：开发并发（实施互斥的计数信号量）
  i_devConcurrency,
  i_acquireImplSlot,
  i_listImplSlots,
  i_releaseImplSlots,
  i_implAttentionError,
  i_stampImplSlot,
} from './core-base.mjs';
import { i_FOLLOW_SESSION_PROMPT_LINE } from './task-settings.mjs';
import { i_applyLitenviPrompt, i_effectiveLitenviEnabled } from './litenvi-policy.mjs';
import { i_autoCommitForRun, i_workingTreeSnapshot } from './git-flow.mjs';
// REQ-20261125-004 用例登记检查：reported 回执在自动提交前再查一次（与 atb report 同一判定）
import { i_checkCaseRegistration } from './case-registration.mjs';
// REQ-20261201-003 规格映射核对：reported 回执在自动提交前再核对 README 规格与用例文档（与 atb report 同一判定）
import { i_checkReportSpecMapping } from './report-spec-mapping.mjs';
// REQ-20261125-001 已确认用例保护：reported 回执在自动提交前核对认领基线（与 atb report 同一判定）
import { i_checkConfirmedCases } from './case-protection.mjs';
import { i_commitIncompleteReason, i_declareCommitConfirm, i_resolveConfirmAfterMerge } from './confirm-store.mjs';
import { i_waitingAnalyzeConfirms, i_waitingDevelopConfirms, i_waitingConfirmNotice, i_clipReasonKeepEnds } from './confirm-states.mjs';
// 合回后全量测试的失败用例重跑：TAP 解析与重跑核心与发版侧共用同一实现（重跑口径与定时任务
// 一致）。两者都是叶子模块（不回引 core / batch），batch 经它们接入不构成依赖循环。
import { i_rerunTestFailures } from './test-rerun.mjs';
import { i_parseTapFailures } from './tap-parse.mjs';
// REQ-20261215-001 重跑转通过的用例自动提 Bug：与定时任务通路共用同一叶子实现（识别标记与
// 去重键共用），本模块静态接入不构成依赖循环（rerun-pass-bug 不回引 core / batch）
import { i_ensureRerunPassBug } from './rerun-pass-bug.mjs';
// BUG-20261215-004 依赖一致性防御预检：项目根实装依赖与锁文件不一致时，发起全量测试与合回前拦下。
// 叶子模块（不回引 core / batch），接入不构成依赖循环。
import { i_DEPS_CONSISTENCY_PREFIX, i_depsConsistencyMessage, i_depsConsistencyOf } from './deps-consistency.mjs';
// REQ-20261216-012 Swift V1/V2 执行模式判定与命令构造、✘ 用例行解析：批次全量验证与失败显式
// 重跑按受检目录模式路由。叶子模块（只引 lite-fs / node:path / 栈目录 lintest-info），不构成依赖循环。
import { i_swiftModeOf, i_swiftFullCommandOf, i_swiftLabel, i_parseSwiftFailures, i_swiftRangeTargetOf, i_swiftRangeExecuted, i_swiftRangeVerdict, i_swiftFilterArg, i_swiftMethodChainsOf } from './stack-support/swift/lintest-info.mjs';
// BUG-20261218-013 调度执行构建一致性校验：四个调度执行入口（loop mergeback / run autocommit /
// 串行上报即合回的回执 / loop fulltest --rerun）在执行任何验证或 git 写操作前校验「执行构建与
// 项目（或承载它的看板服务）同源」。叶子模块（core-base + litenvi 门面），接入不构成依赖循环。
import { i_assertDispatchBuildConsistency } from './build-consistency.mjs';

// REQ-20261125-005 独立工作区：批量回执改走合回 / 停放 / 交回分析；领取返回带工作区路径。
// core 为调用期依赖（ESM 循环导入安全，见 core 顶部说明）。
import { i_mergeBack, i_parkWorktree, i_predictWorktree, i_rootDocDestinationsOf, i_readWorktree, i_worktreeItemDirOf, i_worktreeView } from './worktree.mjs';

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
function f_generatePrompt({ projectRoot, workerSpecPath, batchId = null, developer = null, agent = null, modelSource = null, model = null, level = null, atbPath = ATB_PATH, devConcurrency = 1 }) {
  void batchId; // REQ-20260913-003：调度不依赖批次标识，参数仅作兼容
  void agent; // REQ-20260909-011：执行端无关，参数仅作兼容
  void developer; // REQ-20260910-027：开发人员已移除，参数仅作兼容
  const modelLine = modelSource === 'follow' || modelSource === 'manual' || model || level
    ? [i_FOLLOW_SESSION_PROMPT_LINE]
    : [];
  const common = [
    '你是当前项目的 AI 开发调度员，只负责派发与接收短回执。',
    // REQ-20261216-011 SPEC-01：并发模式（N>1）头部并行句；串行模式（N=1）不出现（现行文本零变化）
    ...(devConcurrency > 1
      ? [`在当前项目的 Agent 会话中执行本提示词：可同时展开最多 ${devConcurrency} 个子代理并行开发，各自领取不同的已计划条目。`]
      : []),
    '工作目录规则：子代理领取条目后，先进入领取回执给出的条目工作区（cd <工作区绝对路径>）；文件操作一律使用该工作区下的绝对路径，不要写进主仓；执行 Git、测试等命令时显式指定工作目录。',
    // REQ-20261216-011 SPEC-02：并发模式用「启动时派满 + 回执后补派」取单规则替换串行旧句
    //（「每轮新启动一个子代理…」「每完成一项领取下一项…」「nextAction=continue 时启动下一个新子代理」
    // 三类字样不再出现，continue 分支按本句补派口径表述）；串行模式逐字保留现行两句
    ...(devConcurrency > 1
      ? [
          `实时取单：启动时一次派出 min(${devConcurrency}, 已计划队列待处理数) 个子代理；任一子代理回执后立即核对（loop check），nextAction=continue 且在途不足 ${devConcurrency}、队列有余时，一次补派至在途满 ${devConcurrency} 或队列取空；运行中新移入计划的单立即可领取，无需任何并入操作；实时队列取空即本轮结束。`,
          // REQ-20261216-011 SPEC-03：busy 处理说明（在途已满属预期调度态；合回 / 全量测试进行中不补派）
          '领取返回 busy 时把提示返回主会话：在途已满则等回执；串行合回或全量测试进行中则不补派，等 loop check 回到空闲后再补满。',
        ]
      : [
          '每轮新启动一个子代理，按执行规范领取当前队列中最早的一个可实施条目，认领、实施、测试并上报。',
          '实时取单：每完成一项，立即核对并从当前已计划队列（最旧优先）领取下一项；运行中新移入计划的条目立即可领取，无需任何并入操作；实时队列取空即本轮结束。',
        ]),
    '每个子代理只做一项；子代理会话命名统一为：<条目编号>（与主调度会话区分）。',
    // REQ-20261212-001：并发度 = 1 保持「同一时间只运行一个」；> 1 按并发度同时在途，合回由合回子代理串行做
    //（REQ-20261216-011 SPEC-05：并行上限数字按并发度生效值插值，不写死）
    ...(devConcurrency > 1 ? [
      `同一项目至多 ${devConcurrency} 个开发子代理同时在途（领取返回「并发已满」时等在途子代理回执后再领取）；不要让子代理再派发子代理。`,
      '并发期间子代理上报只登记待合回，不直接合回 dev；dev 的合回统一由合回子代理串行执行，其他子代理不要自行 git commit 或合回。',
    ] : ['同一时间只运行一个；不要让子代理再派发子代理。']),
    '只传项目根与规范路径，不复制本会话的历史实施记录。',
    '',
    '完整需求、代码、测试日志、报告均由子代理按需读取或落盘。',
    '主会话只接收规定的短回执，并调用最小核对入口（命令见运行参数）。',
    // REQ-20261216-011 SPEC-02：并发模式的 continue 分支已并入上方补派口径，此处只保留 stop 分支
    ...(devConcurrency > 1
      ? ['nextAction=stop 时结束；']
      : ['nextAction=continue 时启动下一个新子代理；stop 时结束；']),
    ...(devConcurrency > 1 ? [
      // BUG-20261218-013：合回 / 全量测试指令统一为 node <生成方构建 scripts/atb.mjs 绝对路径>
      // 形态（与「调度核对入口」行同源）——裸 atb 经 PATH 解析到哪份构建全凭机器安装状态，
      // 同机多构建并存时会把子代理引导到错误构建执行合回与测试判定。
      `nextAction=mergeback 时启动一个合回子代理（只做合回）：在项目根执行 node ${atbPath} loop mergeback，逐条串行合回待合回条目（单条失败不阻塞后续，失败原因看输出）。`,
      `合回完成后由 ATB 自身在项目根发起一次全量测试（npm test）并留痕真实结果，无需子代理运行 npm test；启动失败或进程中断时重新执行 node ${atbPath} loop mergeback 可重试发起。`,
      `合回完成后 nextAction=fulltest：核对 loop check 的 fulltest 字段（真实结果、被测提交、日志路径）；真实通过时用 node ${atbPath} loop fulltest --result pass --summary "摘要" 留痕归档；真实失败时红灯能直接修复的就地修复并经 node ${atbPath} loop fulltest --rerun 复测（ATB 重新发起并留新结果），需要人工确认或重新分析的登记 Bug，不把已合入 dev 的条目退回；`,
      '留痕申报必须与真实结果一致（不一致会被拒绝），归档后 loop 回到空闲再继续核对。',
      // REQ-20261216-011 SPEC-04：合回批次说明（与 mergeback / fulltest 动作行同区生成）
      '在途清零后待合回条目攒成一批，由一次 mergeback 串行合回、一次全量测试；减少全量测试次数靠开始时把在途派满，不要在合回期间派发。',
    ] : []),
    'needs_attention 时说明简短原因和记录入口，等待人工处理。',
    '不要重复读取全队列、完整报告，不逐项输出长总结，不高频轮询。',
    '收尾只给本轮计数和异常入口。不得代替人工接受需求或确认完成。',
    // REQ-20261211-010 SPEC-17：批量路线必须确定读到 atb-req 的流程与收尾规则。
    // REQ-20261215-008 SPEC-01：技能路径统一为项目内 runtime 位置（路径为项目根相对路径，项目根见运行参数）。
    '流程与收尾：需求管理流程、数据规范与状态机见 agent-team-board/runtime/skills/atb-req/SKILL.md，上报后的收尾规则见 agent-team-board/runtime/skills/atb-req/closeout.md（与执行规范同目录，均为项目根相对路径）。',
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

// 私有：占用实施互斥（REQ-20261212-001）。并发度 = 1 沿用现行流程——整轮持有单一 impl.lock；
// 并发度 > 1 改占一个「并发位」（至多 N 个在途）。返回占用句柄；并发已满或别的实施入口
//（手工 /dev 认领、Codex 派发）持有单一实施锁时返回 full=true 与持有者清单，不抛错。
function f_acquireImplLock(dataDir, payload) {
  i_assertNoImplAttention(dataDir); // 失败待核对期间其他批次同样不得开工（BUG-20260906-003）
  const limit = i_devConcurrency(dataDir);
  if (limit <= 1) {
    i_acquireLock(f_implLockPath(dataDir), Infinity, payload); // Infinity：不因过期自动接管
    return { concurrent: false, token: null, full: false };
  }
  const impl = i_readImplLockIfExists(dataDir);
  if (impl) return { concurrent: true, token: null, full: true, holders: [impl] };
  const { slot, holders } = i_acquireImplSlot(dataDir, { owner: payload.owner, limit });
  if (!slot) return { concurrent: true, token: null, full: true, holders };
  return { concurrent: true, token: slot.token, full: false };
}

// 私有：并发已满的占用说明（在途 N / 并发度 N + 持有者）。
function f_implFullNotice(dataDir, holders) {
  const who = holders
    .map((h) => `${h.runId || '（未登记运行编号）'}（${h.itemId || '条目'}，owner ${h.owner || '未知'}）`)
    .join('、');
  return `并发已满（在途 ${holders.length}/并发度 ${i_devConcurrency(dataDir)}）：${who}。` +
    (i_readImplLockIfExists(dataDir)
      ? '项目实施互斥被其他实施入口占用，请先到 Status Board「AI 开发」核对执行状态'
      : '等待任一在途子代理回执后再领取');
}

// 预留成功后补写锁内容（runId/itemId），供 claim 冲突提示指明在实施哪一条
function f_stampImplLock(dataDir, extra, token = null) {
  if (token) { // 并发模式：补写到本次占用的并发位（认领时据此放行属主本人）
    i_stampImplSlot(dataDir, token, extra);
    return;
  }
  try {
    const cur = i_readImplLockIfExists(dataDir) || {};
    fs.writeFileSync(f_implLockPath(dataDir), JSON.stringify({ ...cur, ...extra }));
  } catch (error) {
    console.warn(`实施锁补写失败（忽略）：${error.message}`); // 尽力而为的锁信息补写：失败只影响冲突提示详略，不影响互斥本身
  }
}

// 失败待核对占用（BUG-20260906-003）：本运行的失败无法确认工作区可继续时，
// 不释放实施互斥，改为在锁上标记 attention（项目暂停），其他入口一律被拒；
// 人工核对遗留改动后执行 atb loop resume 解除（BUG-20261216-004；批次时代的 pauseBatch
// 解除口已随批次机制移除）。
// REQ-20261212-001：并发模式下该运行占的是并发位——把并发位的归属写到单一实施锁并标 attention
//（所有实施入口照旧按 impl.lock 的 attention 拒绝），再释放它的并发位。
function f_holdImplAttention(dataDir, run, reason) {
  const attention = { attention: true, attentionReason: reason, attentionAt: f_nowIso() };
  if (run.slotToken) {
    const slot = i_listImplSlots(dataDir).find((s) => s.token === run.slotToken);
    if (!slot) return;
    try {
      fs.writeFileSync(f_implLockPath(dataDir), JSON.stringify({
        kind: slot.kind, owner: slot.owner, runId: slot.runId, itemId: slot.itemId, at: slot.at, ...attention,
      }));
    } catch (error) {
      console.error(`实施互斥 attention 标记写入失败（项目暂停可能未生效，请人工核对实施锁）：${error.message}`); // 安全标记写失败不抛错（不改变返回面），但必须显式留痕
      return;
    }
    i_releaseImplSlots(dataDir, (s) => s.token === run.slotToken);
    return;
  }
  const lock = i_readImplLockIfExists(dataDir);
  if (lock && (lock.runId === run.runId || lock.owner === run.owner)) {
    try {
      fs.writeFileSync(f_implLockPath(dataDir), JSON.stringify({ ...lock, ...attention }));
    } catch (error) {
      console.error(`实施互斥 attention 标记写入失败（项目暂停可能未生效，请人工核对实施锁）：${error.message}`); // 安全标记写失败不抛错（不改变返回面），但必须显式留痕
    }
  }
}

// REQ-20260914-001 提交不完整挂起占用（attentionKind='confirm'）：旧版「待人工确认提交」会把项目
// 实施占用标成待核对、挡住后续领取。REQ-20261129-001 起挂起只针对该条目的收口，不再写这种
// 占用（收尾照常释放实施锁）；这里只保留对存量占用标记的识别与解除（resumeAfterConfirm /
// pauseBatch）。REQ-20261212-001：谓词同时作用于单一实施锁与并发位。
function f_releaseImplLockIf(dataDir, pred) {
  const lock = i_readImplLockIfExists(dataDir);
  if (lock && pred(lock)) {
    try { fs.unlinkSync(f_implLockPath(dataDir)); } catch (error) { if (error.code !== 'ENOENT') console.warn(`实施锁释放失败（忽略）：${error.message}`); } // 已不存在视为已释放
  }
  i_releaseImplSlots(dataDir, pred);
}

// 私有（REQ-20261212-001）：这条运行自己的占用是否满足谓词——并发模式只认自己的并发位
//（同一主会话派发的多次运行 owner 相同，不能按 owner 一概匹配）。
function f_ownLockPred(run) {
  if (run && run.slotToken) return (l) => l.token === run.slotToken;
  return (l) => l.runId === run.runId || l.owner === run.owner;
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
  f_releaseImplLockIf(dataDir, f_ownLockPred(run));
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
  f_releaseImplLockIf(dataDir, run.slotToken ? f_ownLockPred(run) : (l) => l.runId === runId || (l.runId == null && l.owner === run.owner));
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

// 私有（REQ-20261212-001）：reported 回执的核对——证据关联、已确认用例保护、用例登记、规格映射。
// 回执当时与串行合回当时（loop mergeback）各核对一次，同一判定；不通过即抛错拦下。
async function f_verifyReportedRun(dataDir, run, receipt) {
  const flowProjectRoot = f_runProjectRoot(dataDir, run);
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
  const refAbs = path.resolve(refItemAbs, receipt.reportRef);
  if (!(refAbs + path.sep).startsWith(refItemAbs + path.sep) || !fs.existsSync(refAbs)) {
    throw new i_AtbError(`reportRef 不在条目目录内或不存在：${receipt.reportRef}`);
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
  const registration = i_checkCaseRegistration({ dataDir, itemId: run.itemId, litenviEnabled: i_effectiveLitenviEnabled(i_projectRootOfBoard(dataDir)) });
  if (registration.kind === 'blocked') {
    // BUG-20261227-003：坏引用块拦下时并排给出同一份文档的规格映射判定（只读核对，不提交），
    // REQ-20260916-008 的规格编号、「登记内容不可解析」与豁免形态不因写法前置拦截丢失；
    // 「未登记开发新增用例」的拦下维持现状（先登记问题、不做映射核对）。
    let blockedLines = registration.lines;
    if (registration.badRefs) {
      const mapping = await i_checkReportSpecMapping({ dataDir, itemId: run.itemId, dryRun: true });
      if (mapping.kind === 'blocked') blockedLines = [...registration.lines, ...mapping.lines];
    }
    throw new i_AtbError(`用例登记检查未通过，已拦下回执（运行不记 reported、不自动提交）：\n${blockedLines.join('\n')}\n请在条目用例文档补登记后，用原来的运行重新交回执。`);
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
  return flowProjectRoot;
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
  if (result === 'reported') await f_verifyReportedRun(dataDir, run, receipt);

  // REQ-20260911-009 到待测试自动 commit：回执核验通过即把本单改动按现行分组规范提交
  // （doc/test/业务，消息「类型: 描述 单号」，只 commit 不 push）。在批量批次内执行，
  // 视同人工授权；由 atb 进程内部执行 git，不经 Agent Bash 工具，不受 state-guard 拦截。
  // 自动提交失败不阻断回执：改动保留在工作区，可 atb run autocommit <RUN-ID> 重试。
  let autoCommit = null;
  let suspendReason = null; // REQ-20260914-001：提交不完整 → 挂起当前条目并暂停队列
  // REQ-20261212-001 SPEC-03/04：并发度 = 1 保持「上报即合回」；> 1 上报只登记待合回
  const deferMerge = result === 'reported' && i_devConcurrency(dataDir) > 1;
  if (result === 'reported') {
    // REQ-20261125-005：工作区条目的收口 = 合回 dev（前置检查 → 整理分组提交 → 只快进 →
    // 根目录发布文档带回看板目录 → 删除工作区）。失败时工作区保留并记「合回失败」，经下方
    // suspendReason 通道声明待人工确认；没有工作区的运行保留既有快照归因。
    const wtRecord = i_readWorktree(dataDir, run.itemId);
    if (deferMerge) {
      // REQ-20261212-001 SPEC-04：并发度 > 1 时上报不内联合回——运行只标「已上报待合回」，
      // 工作区现场原样保留，等在途清零且无活跃分析后由 atb loop mergeback 串行合回。
      // BUG-20261221-008（EXPECT-03）→ BUG-20261222-015：延迟合回的回执在报告时预判根文档
      // 去向（本单改动差集——此刻未提交改动已被 report 收编为现场保存提交，porcelain 恒近空，
      // 集合改取自认领基点以来的分支最终差异；去向恒 dev-doc-group；提交尚不存在不带 hash，
      // 准确去向随合回结果与 atb commit log <单号> 可查）。
      autoCommit = { status: 'deferred', commits: [], reason: '并发模式下延迟合回：在途清零后由 atb loop mergeback 串行合回' };
      if (wtRecord) {
        run.worktree = { path: wtRecord.path, state: wtRecord.state };
        const deferredRootDocs = i_rootDocDestinationsOf({ wtPath: wtRecord.path, base: wtRecord.baseCommit });
        if (deferredRootDocs.length) autoCommit.rootDocs = deferredRootDocs;
      }
    } else if (wtRecord) {
      // BUG-20261218-013：i_mergeBack 为 async（合回体在验证通过后做构建同源校验）——构建
      // 不一致的拒绝从校验点重抛到这里（回执整体拒绝、非 0 退出），工作区保留、运行可重试。
      const merged = await i_mergeBack({ dataDir, projectRoot: flowProjectRoot, itemId: run.itemId, run });
      autoCommit = {
        status: merged.status,
        commits: (merged.commits || []).map((c) => ({ hash: c.hash, subject: c.subject })),
        ...(merged.reason ? { reason: merged.reason } : {}),
        ...(merged.conflictFiles && merged.conflictFiles.length ? { conflictFiles: merged.conflictFiles } : {}),
        ...(merged.errorFull ? { errorFull: merged.errorFull } : {}),
        // REQ-20261220-004：受保护路径拦截随收口结果上抛（批量通道与单条同口径，SPEC-07）。
        ...(merged.protectedBlock ? { protectedBlock: merged.protectedBlock } : {}),
        // BUG-20261221-008（EXPECT-03）：根文档去向清单随收口结果上抛
        ...(Array.isArray(merged.rootDocs) && merged.rootDocs.length ? { rootDocs: merged.rootDocs.slice(0, 10) } : {}),
      };
      run.worktree = { path: wtRecord.path, state: merged.worktreeState };
    } else if (run.worktree && run.worktree.state === 'merged') {
      autoCommit = { status: 'skipped', commits: [], reason: '工作区已合回并删除：回执重放不重复提交' };
    } else {
      // BUG-20261218-013：无工作区运行的串行上报同样在回执内自动提交（写 dev）——提交前
      // 校验执行构建与项目（或承载服务）同源，不一致时回执拒绝（非 0 退出）。有工作区的
      // 合回由 i_mergeBack 在「合回前验证通过、即将写 dev」的点位校验（worktree.mjs）。
      await i_assertDispatchBuildConsistency(dataDir, { action: '上报即自动提交' });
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
      // BUG-20261221-008（EXPECT-03）→ BUG-20261222-015：根文档去向清单随回执上抛——去向恒
      // dev-doc-group（随本单文档组进 dev；「暂不进 dev」取值 held 已随反向声明下线），
      // 调度员可逐文件核对承载提交
      ...(Array.isArray(autoCommit.rootDocs) && autoCommit.rootDocs.length
        ? { rootDocs: autoCommit.rootDocs.slice(0, 10) }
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
  // REQ-20261212-001：待合回标记（loop 合回清单的观测面；mergeback 逐条更新为 merged / failed）
  if (deferMerge) run.merge = { state: 'pending', deferredAt: f_nowIso() };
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
      f_releaseImplLockIf(dataDir, f_ownLockPred(run));
    } else if (result === 'reported' || result === 'returned' || safe) {
      f_releaseImplLockIf(dataDir, f_ownLockPred(run));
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
    // 手工 claim / 其他批次 / Codex 派发一律被拒，直到人工核对遗留改动后
    // 执行 atb loop resume 解除（BUG-20261216-004）。
    f_holdImplAttention(dataDir, run, reason);
  }
  return { ok: true, receipt };
}

// REQ-20260911-009 自动提交重试入口：自动提交失败的已上报运行，人工/流程可重试
// （幂等：git 历史已含单号或工作区无归属改动时按 skipped 返回，不产生重复提交）。
// REQ-20260914-001：该条目已声明「待人工确认提交」挂起时，补交走确认闭环
// （重新核验 / 确认并继续的授权补交），重试入口不越过人工确认直接提交。
export async function i_retryAutoCommit(dataDir, runId) {
  // BUG-20261218-013：重试合回前校验执行构建与项目（或承载服务）同源——校验先于合回前验证
  //（不重复执行 npm run lint 等验证）与任何 git 写操作，不一致拒绝（非 0 退出），工作区保留。
  await i_assertDispatchBuildConsistency(dataDir, { action: '重试合回' });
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
  // BUG-20261219-001：state='merged' 表示工作区已合回并删除（清理完成）——运行账本里的
  // path 只是残留记录，不能据此再进合回（会对已删除目录误报「工作区不存在或已失效」失败），
  // 改走快照归因的幂等跳过（git 历史已含本单提交 → skipped），与 README EXPECT-04
  //「合回重试（幂等跳过，不重复落账）」口径一致。
  const wtRecord = i_readWorktree(dataDir, run.itemId);
  if (wtRecord || (run.worktree && run.worktree.path && run.worktree.state !== 'merged')) {
    const merged = await i_mergeBack({ dataDir, projectRoot: flowProjectRoot, itemId: run.itemId, run });
    const autoCommit = {
      status: merged.status,
      commits: (merged.commits || []).map((c) => ({ hash: c.hash, subject: c.subject })),
      ...(merged.reason ? { reason: merged.reason } : {}),
      ...(merged.conflictFiles && merged.conflictFiles.length ? { conflictFiles: merged.conflictFiles } : {}),
      ...(merged.errorFull ? { errorFull: merged.errorFull } : {}),
      // REQ-20261220-004：重试合回遇受保护拦截同样上抛——重试不越过人工确认（无 allowProtected）。
      ...(merged.protectedBlock ? { protectedBlock: merged.protectedBlock } : {}),
      // BUG-20261221-008（EXPECT-03）：根文档去向清单随重试合回结果透出（与上报回执同一口径）
      ...(Array.isArray(merged.rootDocs) && merged.rootDocs.length ? { rootDocs: merged.rootDocs.slice(0, 10) } : {}),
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
      notice: '批次账本已随批次机制取消：按已收尾处理，仅解除旧版待核对占用',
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

// 内部（BUG-20261216-004）：人工核对失败遗留改动后解除项目暂停占用（atb loop resume，
// 与 loop abort 对称的 loop 专用解除入口）。只解除 loop 运行留下的暂停——带 attention、
// 非「待人工确认提交」挂起（attentionKind=confirm，由确认闭环自己解除）、无批次编号
// （批次时代的遗留暂停属升级前存量，本入口不碰）的占用；单一实施锁与并发位按同一谓词处理。
// 解除幂等：没有暂停时正常结束、无副作用。不改写任何运行账本（run.json / receipt.json），
// 已收尾失败运行的留痕原样保留。
export function i_loopResume(dataDir, { reason = '' } = {}) {
  f_ensureDispatch(dataDir);
  const trimmed = String(reason || '').trim();
  if (!trimmed) {
    throw new i_AtbError('缺少解除原因：请先人工核对失败遗留改动，再用 --reason "核对结论" 说明后解除');
  }
  const pred = (l) => l && l.attention === true && l.attentionKind !== 'confirm' && !l.batchId;
  const lock = i_readImplLockIfExists(dataDir);
  const paused = (lock && pred(lock)) || i_listImplSlots(dataDir).some(pred);
  f_releaseImplLockIf(dataDir, pred);
  return {
    ok: true,
    changed: paused,
    notice: paused
      ? `项目暂停已解除（核对结论：${trimmed}）：实施入口与队列领取恢复`
      : '当前没有 loop 留下的项目暂停占用：无需解除',
  };
}

// 私有：重置终止标记（开新一轮时调用；原 i_loopReset，自 i_loopStart 收敛启动判定后仅本文件使用，降级文件私有）。
function f_loopReset(dataDir) {
  const st = f_readLoopState(dataDir);
  if (!st.aborted && !st.startedAt) return { ok: true, changed: false };
  // REQ-20261212-001：上一轮的全量测试归档记录跨轮保留；被人工终止时停在合回 / 待全量相位的那一轮
  // 随之作废（BUG-20261212-010：该轮的运行记录一并清除，避免新一轮被旧结果挡住发起）
  const { phase, mergebackFinishedAt, fulltestRun, ...rest } = st;
  void mergebackFinishedAt;
  void fulltestRun;
  f_saveLoopState(dataDir, { ...rest, ...(phase && !st.aborted ? { phase } : {}), version: 1, aborted: false, startedAt: f_nowIso() });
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
  if (!st.aborted && (check.currents?.length || (st.startedAt && remaining > 0))) {
    throw new i_AtbError('已有进行中的任务：同一时间只有一轮执行');
  }
  // REQ-20261212-001：上一轮串行合回后的全量测试还没留痕时不开新一轮（新改动会混进这一轮的全量结果）
  if (!st.aborted && ['mergeback', 'fulltest'].includes(st.phase)) {
    throw new i_AtbError(st.phase === 'mergeback'
      ? '上一轮的串行合回尚未结束：请先由合回子代理执行 atb loop mergeback，再开新一轮'
      : '上一轮合回后的全量测试尚未记录：请先在项目根运行 npm test 并用 atb loop fulltest --result pass|fail --summary "摘要" 留痕，再开新一轮');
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
function f_loopActiveRuns(dataDir) {
  return f_loopRuns(dataDir).filter((r) =>
    !f_FINAL_RUN_PHASES.has(r.phase) && r.phase !== 'interrupted' && r.phase !== 'skipped');
}

// 私有：loop 在途运行里最早的一条（并发度 = 1 的现行口径；面板单运行视图同此）。
function f_loopActiveRun(dataDir) {
  return f_loopActiveRuns(dataDir)[0] || null;
}

// 私有（REQ-20261212-001 SPEC-08）：运行在观测面的相位。loop 运行的账本相位自预留起一直是
// reserved，是否已认领看条目归属——已认领的呈现为 running，未认领的保留 reserved（卡单待核对）。
function f_runViewPhase(dataDir, run) {
  if (run.phase !== 'reserved') return run.phase;
  return f_runClaimedItem(dataDir, run) ? 'running' : 'reserved';
}

// 私有（REQ-20261212-001 SPEC-08 ②；BUG-20261216-004 修订）：需要人工核对的异常运行——账本
// 停在真未收尾的相位（cleanup_pending / needs_attention，没有回执，run receipt 是真实出口）。
// 已收尾的失败运行（phase=failed，无论 safeToContinue）是账本已关闭的历史记录：有回执、
// 有 finishedAt、工作区已停放，没有任何待执行的收尾动作，不再列为异常相位（此前把
// failed+safeToContinue=false 一并列入，核对被已关账的历史运行永久挡住且提示出口必然被拒）；
// 它遗留的项目暂停由 i_checkLoop 的暂停检查呈现、atb loop resume 解除。
function f_loopAbnormalRuns(dataDir) {
  return f_loopRuns(dataDir).filter((r) => ['cleanup_pending', 'needs_attention'].includes(r.phase));
}

// 私有（REQ-20261212-001）：本轮待合回 / 已合回 / 合回失败的运行（并发模式上报延迟合回的运行）。
// 全量测试留痕时这些运行记 closed，不再进合回清单与计数。
function f_mergeRuns(dataDir) {
  return f_loopRuns(dataDir)
    .filter((r) => r.phase === 'reported' && r.merge && !r.merge.closed)
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

// 私有（REQ-20261212-001 SPEC-05）：是否有活跃的 AI 分析运行——runtime/refine/runs/ 下存在
// 未到终态的分析运行（等人工确认分析的条目不算活跃：它的子代理已交回执离场）。
function f_activeRefineRuns(dataDir) {
  const dir = path.join(dataDir, 'runtime', 'refine', 'runs');
  if (!fs.existsSync(dir)) return [];
  const done = new Set(['done', 'failed', 'skipped', 'interrupted', 'blocked', 'returned']);
  const held = new Set(i_waitingAnalyzeConfirms(dataDir).map((c) => c.itemId));
  return fs.readdirSync(dir)
    .map((n) => f_readJson(path.join(dir, n, 'run.json')))
    .filter((r) => r && r.runId && !done.has(r.phase) && !held.has(r.itemId))
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

// 私有（REQ-20261212-001）：合回清单条目（runId + 条目号 + owner + 状态 + 失败原因）。
function f_mergeQueueView(dataDir) {
  return f_mergeRuns(dataDir).slice(0, 20).map((r) => ({
    runId: r.runId, itemId: r.itemId, owner: r.owner, state: r.merge.state,
    ...(r.merge.state === 'failed' && r.merge.reason ? { reason: r.merge.reason } : {}),
  }));
}

// 私有（BUG-20261217-014）：合回失败未处理的运行视图（runId + 条目号 + 失败原因截尾）——
// mergeback 返回与 check notice 点名未合回条目的共同数据源；条数口径仍以 f_loopCounts 的
// mergeFailed 计数为准（两者同源于 f_mergeRuns，输出与计数天然一致）。
function f_unmergedView(dataDir) {
  return f_mergeRuns(dataDir)
    .filter((r) => r.merge.state === 'failed')
    .map((r) => ({
      runId: r.runId, itemId: r.itemId, state: 'failed',
      ...(r.merge.reason ? { reason: i_clipReasonKeepEnds(r.merge.reason, 80) } : {}),
      // BUG-20261226-004：完整原因（含堆栈）随清单带出，合回输出据此打印
      ...(r.merge.errorFull ? { errorFull: r.merge.errorFull } : {}),
    }));
}

// 私有（REQ-20261212-001）：运行清单的一行文字（编号、条目、属主、观测相位）。
function f_runsLine(dataDir, runs) {
  return runs
    .map((r) => `${r.runId}（${r.itemId}，owner ${r.owner}，${f_runViewPhase(dataDir, r)}）`)
    .join('、');
}

// 私有：loop 计数（面板/核对展示用；队列只看条目状态，终态计数仅作留痕汇总）。
function f_loopCounts(dataDir) {
  const runs = f_loopRuns(dataDir);
  // REQ-20261212-001 SPEC-08：pendingMerge 待合回数、mergeFailed 合回失败数（并发模式延迟合回的运行）
  const counts = {
    total: 0, reported: 0, blocked: 0, failed: 0, returned: 0, remaining: 0,
    pendingMerge: 0, mergeFailed: 0,
  };
  for (const r of f_mergeRuns(dataDir)) {
    if (r.merge.state === 'pending') counts.pendingMerge++;
    else if (r.merge.state === 'failed') counts.mergeFailed++;
  }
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
  // REQ-20261212-001 SPEC-01/02/03：并发度 = 1 保持现行串行互斥；> 1 为计数信号量——
  // 至多 N 个开发子代理同时在途，第 N+1 个领取被拒并说明并发已满。
  const concurrent = i_devConcurrency(dataDir) > 1;
  // REQ-20261212-001：同一会话同一时刻只认领一个条目——并发下该属主已有在途运行时，再次领取
  // 原样返回它已有的预留（中断后重试不会多占一条、多占一个并发位）。
  const own = concurrent ? f_loopActiveRuns(dataDir).find((r) => r.owner === owner) : null;
  if (own) {
    const ownDir = i_resolveItemDir(dataDir, own.itemId).dir;
    const ownRec = i_readWorktree(dataDir, own.itemId);
    const ownItemDir = ownRec && i_worktreeView(dataDir, own.itemId)?.valid
      ? i_worktreeItemDirOf(i_projectRootOfBoard(dataDir), ownRec.path, ownDir)
      : ownDir;
    return {
      runId: own.runId,
      itemId: own.itemId,
      title: i_readStatus(ownDir).title,
      itemDir: ownItemDir,
      docs: i_orderedDocs(ownItemDir),
      workerSpec: path.join(f_dispatchDir(dataDir), 'worker-spec.md'),
      owner,
      resumed: true,
      ...(ownRec ? { worktree: { path: ownRec.path, targetBranch: ownRec.targetBranch } } : {}),
    };
  }
  const active = f_loopActiveRun(dataDir);
  if (concurrent && ['mergeback', 'fulltest'].includes(loop.phase)) {
    // SPEC-05/07：串行合回与随后的全量测试期间实施信号量被合回占用，不派新项
    return {
      stop: 'busy',
      counts: f_loopCounts(dataDir),
      notice: loop.phase === 'mergeback'
        ? '串行合回进行中：合回子代理正在逐条合回待合回条目，结束后先记录全量测试再领取新项'
        : '合回后的全量测试尚未记录：请在项目根运行 npm test，并用 atb loop fulltest --result pass|fail --summary "摘要" 留痕后再领取新项',
    };
  }
  if (active && (!concurrent || f_loopCounts(dataDir).remaining === 0)) {
    const counts0 = f_loopCounts(dataDir);
    if (counts0.remaining > 0) {
      return {
        stop: 'busy',
        counts: counts0,
        // REQ-20261216-003：串行口径下第二个领取被拒的说明补「实施互斥占用」措辞——
        // 拒绝原因显式指明占用（既有「当前执行未收尾」前缀与护栏用例断言保持不变）
        notice: `当前执行未收尾：${active.runId}（${active.itemId}，owner ${active.owner}，${active.phase}），实施互斥占用中。先核对旧子 Agent 是否结束，不得创建第二个实施任务`,
      };
    }
    return { stop: 'finished', counts: counts0 };
  }
  // 项目实施互斥：预留 → 认领 → 实施 → 收尾核对 全程持有（与批次 next 同口径）
  const holder = f_acquireImplLock(dataDir, { kind: 'loop', owner, at: f_nowIso() });
  if (holder.full) {
    return { stop: 'busy', counts: f_loopCounts(dataDir), notice: f_implFullNotice(dataDir, holder.holders) };
  }
  // REQ-20261129-001 沿用：挂着「待人工确认提交」的条目在确认闭环前不派发
  const confirmItemIds = new Set(i_waitingDevelopConfirms(dataDir).map((c) => c.itemId));
  // REQ-20261212-001：并发下已有在途运行预留（尚未认领）的条目不再派给第二个子代理
  const reservedItemIds = new Set(f_loopActiveRuns(dataDir).map((r) => r.itemId));
  const projectRoot = i_projectRootOfBoard(dataDir);
  for (const item of i_candidateItems(dataDir)) {
    if (confirmItemIds.has(item.id)) continue;
    if (reservedItemIds.has(item.id)) continue;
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
    // REQ-20261212-001：并发模式下记住自己占的并发位，收尾只释放这一位
    if (holder.token) run.slotToken = holder.token;
    f_saveRun(dataDir, run);
    f_stampImplLock(dataDir, { runId, itemId: item.id }, holder.token);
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
  f_releaseImplLockIf(dataDir, holder.token ? (l) => l.token === holder.token : () => true);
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

// loop 最小核对（数据入口）：nextAction（continue/stop/needs_attention/mergeback/fulltest）
// + 在途运行 + 计数 + 合回清单，永远返回完整状态（BUG-20261217-001：本函数不再做整体字节
// 检查——命令行输出的 2048 字节协议上限由 i_checkLoopCli 的裁剪层承担，面板读取、开新一轮、
// 全局简报三条看板通道拿完整状态，不再被字节错误拦下）。
// REQ-20261212-001：并发度 = 1 保持现行口径（任何在途运行都需人工核对）；并发度 > 1 时正常在途
//（running / 已上报待合回）不触发 needs_attention，由 currents 呈现，只有未认领的预留运行与
// 异常相位才待核对；在途清零、无活跃分析且有待合回时给出 mergeback，合回完成后进入 fulltest。
export function i_checkLoop(dataDir) {
  f_ensureDispatch(dataDir);
  const loop = f_readLoopState(dataDir);
  const concurrent = i_devConcurrency(dataDir) > 1;
  const actives = f_loopActiveRuns(dataDir);
  const current = actives[0] || null;
  const view = (r) => ({ runId: r.runId, itemId: r.itemId, owner: r.owner, phase: f_runViewPhase(dataDir, r), at: r.createdAt });
  let nextAction = 'continue';
  let notice = '';
  let status = loop.aborted ? 'aborted' : (current ? 'running' : 'idle');
  if (!concurrent) {
    const pausedLock = i_readImplLockIfExists(dataDir);
    if (current) {
      nextAction = 'needs_attention';
      // REQ-20261206-001：提示保留原文，后面带上这条运行的两条命令行收尾写法（另可在任务面板「强制收尾」）
      notice = `当前执行未收尾（${current.runId} ${current.itemId} owner ${current.owner}），执行状态待核对`
        + `；可在任务面板「强制收尾」，或命令行收尾：未认领时 atb run release ${current.runId}；`
        + `已认领时 atb run receipt ${current.runId} --result failed --reason "原因"`;
    } else if (pausedLock?.attention && pausedLock.attentionKind !== 'confirm') {
      // BUG-20261216-004：串行核对如实呈现项目暂停——暂停真实存在、全部实施入口被拒时
      // 不再谎报 continue；提示与实施入口被拒说明同源（i_implAttentionError，含来源运行
      // 与解除入口 atb loop resume）。升级前遗留的「提交挂起」（attentionKind=confirm）
      // 仍交给挂起确认闭环自己呈现，不在此处理。
      nextAction = 'needs_attention';
      notice = i_implAttentionError(pausedLock).message;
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
  } else {
    // SPEC-08：needs_attention 只保留两处——未认领的预留运行、异常运行 / 项目暂停
    const reserved = actives.filter((r) => f_runViewPhase(dataDir, r) === 'reserved');
    const abnormal = f_loopAbnormalRuns(dataDir);
    const paused = i_readImplLockIfExists(dataDir);
    const mergeRuns = f_mergeRuns(dataDir);
    const counts = f_loopCounts(dataDir);
    //（升级前遗留的「提交挂起」占用与现行 check 一样不算待核对，交给挂起确认闭环自己呈现）
    if (reserved.length || abnormal.length || (paused?.attention && paused.attentionKind !== 'confirm')) {
      nextAction = 'needs_attention';
      const first = reserved[0];
      // REQ-20261206-001：未认领在途的提示保留原文与两条命令行收尾写法（另可在任务面板「强制收尾」）
      notice = first
        ? `当前执行未收尾（${first.runId} ${first.itemId} owner ${first.owner}），执行状态待核对`
          + `；可在任务面板「强制收尾」，或命令行收尾：未认领时 atb run release ${first.runId}；`
          + `已认领时 atb run receipt ${first.runId} --result failed --reason "原因"`
          + (reserved.length > 1 ? `；另有 ${reserved.length - 1} 条未认领预留运行` : '')
        : paused?.attention && paused.attentionKind !== 'confirm'
          ? i_implAttentionError(paused).message
          : `运行 ${f_runsLine(dataDir, abnormal)} 处于收尾未完成的异常相位，执行状态待核对；请到任务面板核对，或命令行收尾：atb run receipt <RUN-ID> --result failed --reason "原因"`;
    } else if (loop.aborted) {
      nextAction = 'stop';
      notice = '任务已人工终止：不再派发后续项；在途子代理请在对应子代理会话人工停止';
    } else if (loop.phase === 'fulltest') {
      // SPEC-07 + BUG-20261212-010：待合回清单处理完毕后 ATB 已自动发起全量测试并留真实结果，
      // 剩下的是红灯处置与按真实结果留痕归档；启动失败 / 中断时重新 mergeback 可重试发起。
      // BUG-20261217-014：还有合回失败的运行未处理时，「已逐条处理完」不成立——notice 与
      // mergeback 返回共用同一文案函数，在此同样点名未合回条目并给处理入口。
      nextAction = 'fulltest';
      notice = f_fulltestNotice(loop.fulltestRun || { status: null }, f_unmergedView(dataDir));
    } else if (mergeRuns.length) {
      // SPEC-05：有待合回时，等在途清零且无活跃分析才触发串行合回
      const refine = f_activeRefineRuns(dataDir);
      if (actives.length) {
        notice = `有待合回 ${mergeRuns.length} 条，在途未清（${f_runsLine(dataDir, actives)}）：等待在途子代理全部回执后触发串行合回`;
      } else if (refine.length) {
        notice = `有待合回 ${mergeRuns.length} 条，AI 分析活跃（${f_runsLine(dataDir, refine)}）：等待分析运行结束后触发串行合回`;
      } else {
        // BUG-20261217-014：合回清单里混有失败运行时分开说——待合回条数只数 pending
        //（与 counts.pendingMerge 同一口径），失败运行逐条点名并给处理入口（mergeback
        // 不自动重试失败条目，说「串行合回 N 条」不包含它们）。
        nextAction = 'mergeback';
        const unmerged = f_unmergedView(dataDir);
        const pendingCount = counts.pendingMerge;
        notice = `在途已清、无活跃分析：启动合回子代理执行 atb loop mergeback，串行合回 ${pendingCount} 条待合回条目`
          + (unmerged.length
            ? `；另有 ${unmerged.length} 条合回失败未处理（${unmerged.map((r) => `${r.itemId}（${r.runId}）`).join('、')}）：用 atb run autocommit <RUN-ID> 逐条重试合回，或到任务页「待人工确认」确认并继续，处理完后重新执行 atb loop mergeback`
            : '');
      }
    } else if (counts.remaining === 0) {
      nextAction = 'stop';
      const waiting = i_waitingDevelopConfirms(dataDir);
      notice = waiting.length
        ? i_waitingConfirmNotice('待人工确认提交', waiting, '请到 Status Board 任务页「待人工确认」核对差异并确认后继续')
        : (loop.fulltest
          ? `上一轮合回后的全量测试已记录（${loop.fulltest.result}）：${loop.fulltest.summary}。本轮队列已处理完毕，可开新一轮`
          : '本轮队列已处理完毕：实时队列已取空，可启动新一轮');
    } else if (actives.length) {
      notice = `在途 ${actives.length}/并发度 ${i_devConcurrency(dataDir)}（${f_runsLine(dataDir, actives)}）：在途未满时可继续领取`;
    }
    if (!loop.aborted) {
      status = loop.phase === 'fulltest' ? 'fulltest'
        : nextAction === 'mergeback' ? 'mergeback'
          : (actives.length ? 'running' : 'idle');
    }
  }
  const mergeRunsOut = f_mergeRuns(dataDir);
  const payload = {
    version: 1,
    status,
    // SPEC-08：currents 为在途运行列表；current 保留为首项（兼容面板与既有用例）
    currents: actives.map(view),
    current: current ? view(current) : null,
    counts: f_loopCounts(dataDir),
    nextAction,
    // BUG-20261212-010：本轮全量测试的运行状态留痕（真实结果 / 被测提交 / 日志路径），归档后清空
    ...(loop.fulltestRun ? { fulltest: f_fulltestView(loop.fulltestRun) } : {}),
    // mergeQueue：有待合回，或处于合回 / 待全量测试相位时给出
    ...(mergeRunsOut.some((r) => r.merge.state === 'pending') || ['mergeback', 'fulltest'].includes(loop.phase)
      ? { mergeQueue: f_mergeQueueView(dataDir) }
      : {}),
    notice: notice || undefined,
  };
  return payload;
}

// 私有（BUG-20261217-001）：按 UTF-8 字节数截断字符串（按码点截，不截半个多字节字符）。
function f_truncateUtf8(text, maxBytes) {
  const s = String(text);
  if (Buffer.byteLength(s, 'utf8') <= maxBytes) return s;
  let out = '';
  for (const ch of s) {
    if (Buffer.byteLength(out + ch, 'utf8') > maxBytes) break;
    out += ch;
  }
  return out;
}

// 命令行核对输出的裁剪入口（BUG-20261217-001）：仅 atb loop check 使用——给调度子代理的核对
// 输出有 2048 字节协议上限（f_CHECK_MAX_BYTES），数据函数 i_checkLoop 永远完整，超限时由本
// 入口在输出副本上按固定优先级裁剪：① 去掉合回清单每条的失败原因 → ② notice 截断（保头、
// 省略号衔接）→ ③ 从队尾减少合回清单条数 → ④ 整段去掉合回清单；极端情况兜底「保字段、去
// 内容」。实际展示条数少于全部合回运行条数（counts.pendingMerge + counts.mergeFailed，含
// f_mergeQueueView 固有 20 条上限截掉的部分）时，以 mergeQueueNote 字段注明「另有 N 条」；
// 未超限时原样返回，不裁剪、不注明、不下发注明字段。裁剪只发生在本函数内，不写回任何账本。
export function i_checkLoopCli(dataDir) {
  const payload = i_checkLoop(dataDir);
  if (Buffer.byteLength(JSON.stringify(payload), 'utf8') <= f_CHECK_MAX_BYTES) return payload;
  const out = {
    ...payload,
    mergeQueue: Array.isArray(payload.mergeQueue)
      ? payload.mergeQueue.map((e) => ({ ...e }))
      : payload.mergeQueue,
  };
  const total = (payload.counts?.pendingMerge ?? 0) + (payload.counts?.mergeFailed ?? 0);
  const fit = () => Buffer.byteLength(JSON.stringify(out), 'utf8') <= f_CHECK_MAX_BYTES;
  const note = () => {
    const shown = Array.isArray(out.mergeQueue) ? out.mergeQueue.length : 0;
    if (shown < total) out.mergeQueueNote = `另有 ${total - shown} 条`;
    else delete out.mergeQueueNote;
  };
  if (Array.isArray(out.mergeQueue)) {
    out.mergeQueue = out.mergeQueue.map(({ reason, ...rest }) => rest);
    note();
  }
  if (!fit() && typeof out.notice === 'string' && out.notice) {
    const over = Buffer.byteLength(JSON.stringify(out), 'utf8') - f_CHECK_MAX_BYTES;
    const head = f_truncateUtf8(out.notice, Math.max(0, Buffer.byteLength(out.notice, 'utf8') - over - 3));
    if (head) out.notice = `${head}…`;
    else delete out.notice;
  }
  if (!fit() && Array.isArray(out.mergeQueue)) {
    while (out.mergeQueue.length && !fit()) out.mergeQueue.pop();
    if (!out.mergeQueue.length) delete out.mergeQueue;
    note();
  }
  if (!fit()) {
    delete out.notice;
    delete out.fulltest;
    out.currents = [];
    out.current = null;
  }
  return out;
}

// 私有（REQ-20261212-001）：串行合回逐条处理——与上报即合回同一条收口合回路径。先按回执口径
// 再核对一次（证据、已确认用例、用例登记、规格映射），再合回 dev；合回没完成时与现行上报
// 一样声明「待人工确认提交」。返回 { state: 'merged' | 'failed', reason?, commits }，不抛错。
async function f_mergebackOne(dataDir, run) {
  try {
    await f_verifyReportedRun(dataDir, run, f_buildReceipt(run, { result: 'reported', reportRef: run.reportRef }));
    const { autoCommit } = await i_retryAutoCommit(dataDir, run.runId);
    const fresh = f_getRun(dataDir, run.runId);
    if (autoCommit.status === 'committed') {
      // BUG-20261221-008（EXPECT-03）：串行合回的逐条结果带根文档去向清单（与回执同一口径）
      return { state: 'merged', commits: autoCommit.commits,
        ...(Array.isArray(autoCommit.rootDocs) && autoCommit.rootDocs.length ? { rootDocs: autoCommit.rootDocs } : {}),
        worktree: fresh.worktree || null };
    }
    const suspendReason = i_commitIncompleteReason(autoCommit);
    if (suspendReason) {
      try {
        i_declareCommitConfirm(dataDir, { run: fresh, batch: null, autoCommit, projectRoot: f_runProjectRoot(dataDir, fresh) });
      } catch (e) {
        console.warn(`合回失败后的挂起声明失败（不影响留痕）：${e.message}`);
      }
    }
    return { state: 'failed', reason: autoCommit.reason || suspendReason || '合回未完成', worktree: fresh.worktree || null,
      // BUG-20261226-004：完整原因（含异常堆栈）随逐条结果带回，合回输出与清单都带上它
      ...(autoCommit.errorFull ? { errorFull: autoCommit.errorFull } : {}) };
  } catch (e) {
    return { state: 'failed', reason: String(e && e.message ? e.message : e).slice(0, f_REASON_MAX_CHARS),
      ...(e && e.stack ? { errorFull: String(e.stack).slice(0, 4000) } : {}) };
  }
}

// ---------- BUG-20261212-010：合回后由 ATB 自动发起全量测试并留痕真实结果 ----------

// 私有：全量测试默认时限 30 分钟（与发布 main 全量测试同口径）；输出上限与留尾一致。
const f_EXEC_FULLTEST = promisify(liteChildProcess.execFile);
const f_FULLTEST_TIMEOUT_MS = 1_800_000;
const f_FULLTEST_MAX_BYTES = 64 * 1024 * 1024;

// 私有：全量验证命令选择（REQ-20261215-002 SPEC-03；REQ-20261216-012 SPEC-01 起判定统一收口）：
// 项目根有 Package.swift 的 SwiftPM 项目按受检目录的清单判定 Swift 执行模式——litenvi-swift 依赖
// 与 atb-lintest 插件两依赖齐备判 V2（swift package --disable-sandbox atb-lintest），其余（含清单
// 无法读取或解析，判定 note 随结果带出供验证记录注明）判 V1（swift test）；非 SwiftPM 项目沿用
// npm test（Node 项目行为不变）。返回值带 swift 判定结果，供调用方把模式与注明写进留痕。
function f_fulltestCommandOf(projectRoot) {
  const swift = i_swiftModeOf(projectRoot);
  if (swift.swiftpm) {
    const cmd = i_swiftFullCommandOf(swift.mode);
    return { command: 'swift', args: cmd.args, label: cmd.label, swift };
  }
  return { command: 'npm', args: ['test'], label: 'npm test', swift };
}

// 私有：在项目根执行全量测试命令（命令按技术栈选择，REQ-20261215-002）——启动失败（spawn
// 错误，如命令不存在）与非零退出分开返回；非零退出 / 超时按真实退出结果处理（超时视为失败），
// 不抛错。
async function f_runFullTestCommand(cwd, cmd) {
  try {
    const r = await f_EXEC_FULLTEST(cmd.command, cmd.args, { cwd, encoding: 'utf8', timeout: f_FULLTEST_TIMEOUT_MS, maxBuffer: f_FULLTEST_MAX_BYTES });
    return { status: 0, stdout: String(r.stdout || ''), stderr: String(r.stderr || '') };
  } catch (e) {
    if (typeof e?.code === 'string') {
      return { startFailed: true, reason: `${cmd.label} 进程无法启动（${e.code}）：${String(e?.message || '').slice(0, 160)}` };
    }
    return {
      status: typeof e?.code === 'number' ? e.code : 1,
      stdout: String(e?.stdout || ''),
      stderr: String(e?.stderr || e?.message || ''),
    };
  }
}

// 私有：读被测提交——合回后 dev 工作区（项目根）的 HEAD；读不到时留空，不阻塞留痕。
function f_devHeadCommit(projectRoot) {
  try {
    const r = liteChildProcess.spawnSync('git', ['rev-parse', 'HEAD'], { cwd: projectRoot, encoding: 'utf8', timeout: 60_000, maxBuffer: 1024 * 1024 });
    return r.status === 0 ? String(r.stdout || '').trim() : null;
  } catch {
    return null;
  }
}

// 私有：全量测试日志落盘（runtime/dispatch/ 下，原文含输出尾部不设截断——账本与 check 响应只留路径）。
// 返回相对项目根的路径，便于跨机留痕查看。label 为本次实际执行的全量测试命令（REQ-20261215-002 起
// 按技术栈选择，如 npm test / swift test / swift package --disable-sandbox atb-lintest）。
// modeNote（REQ-20261216-012）：Swift 执行模式判定的注明（清单无法读取或解析时按 V1 执行的原因），
// 写进日志头供验证记录回查；无注明时不输出该行。
// note（BUG-20261218-012）：本轮留痕的补充注记（如「测试未执行」——npm test 非 0 退出且输出无任何
// TAP 用例结果，测试进程未启动），写进日志头让调度方不读输出原文也能识别这类轮次；无注记时不输出。
function f_writeFullTestLog(dataDir, { commit, startedAt, stdout, stderr, label, modeNote, note = null }) {
  const endedAt = f_nowIso();
  const file = path.join(f_dispatchDir(dataDir), `fulltest-${endedAt.replace(/[:.]/g, '-')}.log`);
  const head = [
    `命令：${label}（ATB 自动发起，BUG-20261212-010）`,
    `开始：${startedAt} · 结束：${endedAt}`,
    `被测提交：${commit || '未知（dev HEAD 读取失败）'}`,
    `工作目录：${i_projectRootOfBoard(dataDir)}`,
    ...(modeNote ? [`模式判定：${modeNote}`] : []),
    ...(note ? [`注记：${note}`] : []),
    '',
  ].join('\n');
  fs.writeFileSync(file, `${head}${stdout}\n${stderr}`);
  return path.relative(i_projectRootOfBoard(dataDir), file);
}

// 私有：输出里有没有任何 TAP 用例行（ok / not ok）——判定口径与定时任务通路一致
//（cron-tasks.mjs 的 hasCaseLines）：一行都没有且退出码非 0，说明测试进程没有启动
//（常见为 pretest 阶段失败），属于「测试未执行」轮次（BUG-20261218-012）。
function f_isTestsNotRun(r, cmd) {
  if (cmd.command !== 'npm') return false;
  if (!r || typeof r.status !== 'number' || r.status === 0) return false;
  return !/^\s*(?:not )?ok\s+\d+\s+-/m.test(`${r.stdout || ''}\n${r.stderr || ''}`);
}

// 私有：失败轮次的留痕 reason——保留「命令 退出码 N」既有前缀（BUG-20261217-013 口径）；
// 「测试未执行」轮次追加说明（BUG-20261218-012），与「有用例失败」可区分。
function f_fulltestFailReason(cmd, r) {
  const prefix = `${cmd.label} 退出码 ${r.status}`;
  return f_isTestsNotRun(r, cmd)
    ? `${prefix}，测试未执行（输出里没有任何 TAP 用例结果，测试进程未启动，常见为 pretest 阶段失败）`
    : prefix;
}

// 私有：全量测试日志头的注记行——目前只有「测试未执行」轮次需要注明（BUG-20261218-012），
// 其余轮次不注记、日志头保持既有形态。
function f_fulltestTraceNote(r, cmd) {
  return f_isTestsNotRun(r, cmd)
    ? '测试未执行：进程非 0 退出且输出里没有任何 TAP 用例结果，测试阶段没有执行'
    : null;
}

// 私有：发起一轮全量测试并等待结束，真实结果写 loop.fulltestRun。同一轮已有运行中记录或已完成
// 结果时不再发起（运行中窗口防重复发起靠先写记录后执行；进程内由 await 串行天然不重复）；
// force=true（--rerun 显式复测）无视既有记录强制重新发起，新结果取代旧结果。
// 启动失败记 start-failed 与原因（相位保持 fulltest，重新 mergeback 可重试）；正常结束按真实
// 退出码记 passed / failed，日志原文落 runtime/dispatch/ 下。首轮失败且解析出带文件位置的失败
// 用例时，按文件分组在项目根重跑失败用例（与发版侧 main 全量测试共用同一重跑核心，口径与定时
// 任务一致：最多两轮、只重跑失败用例、30 分钟总时限的剩余预算内执行）——两轮内全部转通过整轮
// 按通过留痕，两轮后仍有失败按失败留痕；重跑轮次、转通过名单与注记随 fulltestRun 留痕
//（rerun 子对象），重跑期间进度先落账再执行（loop check 可见轮次与文件进度）。
// REQ-20261216-012 SPEC-01 / SPEC-06：SwiftPM 项目按受检目录模式执行全量命令；模式判定注明
//（清单无法读取或解析）随日志与留痕记录带出。首轮 swift 全量失败时解析输出中的 ✘ 用例行得到
// 失败方法清单随留痕记录（swiftFailures）；显式重跑（--rerun）对每个失败方法经所用模式的范围
// 入口逐方法执行（README SPEC-06 命令形态），重跑轮次、逐方法命令与结果记入留痕与日志，全部
// 转通过整轮按通过留痕、仍失败按真实退出码留痕失败（f_rerunSwiftMethods）。
// BUG-20261218-012：npm 分支非 0 退出且输出没有任何 TAP 用例行（测试进程未启动，如 pretest
// lint 失败）的轮次，留痕加「测试未执行」标记——reason 保留「命令 退出码 N」前缀并追加说明，
// notice 与日志头随之写明「测试未执行」（f_fulltestNotice / f_writeFullTestLog）。
async function f_runRoundFullTest(dataDir, { force = false } = {}) {
  const existing = f_readLoopState(dataDir).fulltestRun;
  if (!force && existing && ['running', 'passed', 'failed'].includes(existing.status)) return existing;
  const projectRoot = i_projectRootOfBoard(dataDir);
  // BUG-20261215-004：发起项目根全量测试前先核对依赖一致性——实装版本与锁文件声明不一致（含未
  // 安装）时不拉起测试进程，按既有 start-failed 口径留痕原因（点名包、两个版本与修复命令）；
  // 一致或项目无清单 / 无锁文件时静默放行（EXPECT-04 / EXPECT-05）。SwiftPM 项目无 npm 清单时
  // 判定一致，静默放行。
  const deps = i_depsConsistencyOf(projectRoot);
  if (!deps.ok) {
    const reason = i_depsConsistencyMessage(deps.problems);
    const record = { status: 'start-failed', startedAt: f_nowIso(), endedAt: f_nowIso(), reason: reason.slice(0, f_REASON_MAX_CHARS) };
    f_saveLoopState(dataDir, { ...f_readLoopState(dataDir), fulltestRun: record });
    return record;
  }
  const startedAt = f_nowIso();
  const commit = f_devHeadCommit(projectRoot);
  const running = { status: 'running', commit, startedAt };
  f_saveLoopState(dataDir, { ...f_readLoopState(dataDir), fulltestRun: running });
  // REQ-20261216-012 SPEC-06：Swift 项目的显式重跑不经全量命令——对上一轮留痕的失败方法逐方法
  // 经所用模式的范围入口执行（真实重跑，不重复拉起刚失败过的全量）。
  const swift = i_swiftModeOf(projectRoot);
  if (swift.swiftpm && force && existing && existing.status === 'failed' && Array.isArray(existing.swiftFailures) && existing.swiftFailures.length) {
    return await f_rerunSwiftMethods(dataDir, { projectRoot, running, mode: swift.mode, methods: existing.swiftFailures, prevLogPath: existing.logPath || null });
  }
  const firstStartedMs = Date.now();
  const cmd = f_fulltestCommandOf(projectRoot);
  const modeNote = cmd.swift && cmd.swift.note ? cmd.swift.note : null;
  const r = await f_runFullTestCommand(projectRoot, cmd);
  if (r.startFailed) {
    const record = { ...running, status: 'start-failed', endedAt: f_nowIso(), reason: String(r.reason || '').slice(0, f_REASON_MAX_CHARS) };
    f_saveLoopState(dataDir, { ...f_readLoopState(dataDir), fulltestRun: record });
    return record;
  }
  const logPath = f_writeFullTestLog(dataDir, { commit, startedAt, stdout: r.stdout, stderr: r.stderr, label: cmd.label, modeNote, note: f_fulltestTraceNote(r, cmd) });
  if (r.status === 0) {
    const record = { ...running, status: 'passed', endedAt: f_nowIso(), logPath, ...(modeNote ? { modeNote } : {}) };
    f_saveLoopState(dataDir, { ...f_readLoopState(dataDir), fulltestRun: record });
    return record;
  }
  // 首轮失败：Node 项目解析 TAP 失败用例并发起失败用例重跑（清单为空或全都没有文件位置时不发起，
  // 按首轮失败留痕）；Swift 项目解析 ✘ 用例行得到失败方法清单随留痕记录，逐方法重跑在显式
  // --rerun 时发起（SPEC-06），首轮按真实失败留痕。
  const swiftMethods = cmd.command === 'swift' ? i_parseSwiftFailures(`${r.stdout}\n${r.stderr}`) : [];
  const failures = cmd.command === 'npm' ? i_parseTapFailures(`${r.stdout}\n${r.stderr}`) : [];
  let rerun = null;
  if (failures.length && failures.some((f) => f && f.file)) {
    rerun = await i_rerunTestFailures({
      projectRoot,
      failures,
      budgetLeftMs: f_FULLTEST_TIMEOUT_MS - (Date.now() - firstStartedMs),
      onProgress: (progress) => {
        // 先落账再执行：重跑进行中 loop check 即可读到轮次与文件进度
        const st = f_readLoopState(dataDir);
        if (st.fulltestRun && st.fulltestRun.status === 'running') {
          f_saveLoopState(dataDir, { ...st, fulltestRun: { ...st.fulltestRun, rerun: progress } });
        }
      },
    });
    f_appendRerunLog(projectRoot, logPath, rerun, failures);
  }
  // 整轮按通过处理的唯一形态：发起过失败用例重跑且重跑后清单清空（全部转通过）；npm 分支其余
  // 非 0 退出一律按失败留痕——含解析不出任何 TAP 失败用例的轮次（如 pretest lint 失败，测试进程
  // 未启动），不得凭「无失败用例清单」伪装成通过（REQ-20261215-002；BUG-20261217-013）；
  // swift 命令的输出不解析 TAP，按真实退出码留痕。
  const passed = cmd.command === 'npm' ? Boolean(rerun && !failures.length) : r.status === 0;
  const rerunTrace = rerun
    ? { rounds: rerun.rounds, passedOnRerun: rerun.passedOnRerun, notes: rerun.notes, stillFailed: failures.length }
    : null;
  // REQ-20261215-001 SPEC-02 / SPEC-04 / SPEC-06：整轮按通过处理且有用例重跑转通过时，收尾为
  // 每个转通过用例登记（或追加）一条转通过自动 Bug（与定时任务通路共用同一实现）；结论不改判
  //（SPEC-05），关联单号并入 fulltestRun 留痕（经 loop check 的 fulltest 字段可读），登记 /
  // 退回失败原因一并留痕。当次运行编号取全量测试日志文件名（SPEC-04 完善口径：与日志位置
  // 同源，不新增字段）；被测提交用首轮发起时捕获的 dev HEAD（commit），日志路径为相对项目根
  // 的留痕路径原文。
  let bugRegistration = null;
  if (passed && rerun && Array.isArray(rerun.passedOnRerun) && rerun.passedOnRerun.length) {
    bugRegistration = i_ensureRerunPassBug({
      dataDir,
      projectRoot,
      intro: '看板在开发合回 dev 后自动发起的全量测试中，该用例首轮失败、失败用例重跑时转通过，整轮按通过处理，由看板自动登记。',
      runRef: path.basename(logPath),
      outputLine: `- 输出位置：全量测试日志 ${logPath}`,
      commit,
      cases: rerun.passedOnRerun,
    });
  }
  const record = {
    ...running,
    status: passed ? 'passed' : 'failed',
    endedAt: f_nowIso(),
    logPath,
    ...(rerunTrace ? { rerun: rerunTrace } : {}),
    ...(modeNote ? { modeNote } : {}),
    ...(swiftMethods.length ? { swiftFailures: swiftMethods } : {}),
    ...(bugRegistration && bugRegistration.bugIds.length ? { bugIds: bugRegistration.bugIds } : {}),
    ...(bugRegistration && bugRegistration.error ? { bugError: bugRegistration.error } : {}),
    ...(bugRegistration && bugRegistration.returnError ? { bugReturnError: bugRegistration.returnError } : {}),
    ...(passed ? {} : { reason: f_fulltestFailReason(cmd, r) }),
    // BUG-20261218-012：npm 分支非 0 退出且输出没有任何 TAP 用例行（测试进程未启动，如 pretest
    // lint 失败）时加「测试未执行」标记——留痕 reason、notice（f_fulltestNotice）与日志头注记
    // 据此写明「测试未执行」，与「有用例失败」的轮次可区分；其余失败轮次不带标记，文案不变。
    ...(!passed && f_isTestsNotRun(r, cmd) ? { testsNotRun: true } : {}),
  };
  f_saveLoopState(dataDir, { ...f_readLoopState(dataDir), fulltestRun: record });
  return record;
}

// 私有（REQ-20261216-012 SPEC-06）：Swift 项目全量失败后的显式重跑——对上一轮留痕的失败方法
// 逐方法经所用模式的范围入口执行（V1 `swift test --filter <实参>`、V2 `swift package
// --disable-sandbox atb-lintest --filter <实参>`，实参经 i_swiftFilterArg 统一构造（BUG-20261221-011
// 收编原内联拼装：顶层用例「目标.方法」、类型内用例「目标.类型链/方法」按测试目录源码推导，
// 目标推导不出时实参退化为省略 target 的「类型/方法」形态，BUG-20261225-011）。最多两轮、
// 只重跑仍失败的方法；判定不只看退出码——输出
// 无该方法 ✔/✘ 执行记录仍判失败（零匹配不假通过，与合回验证同口径）。重跑轮次、逐方法命令与
// 结果追加进上一轮全量日志（无上一轮日志时新建），随留痕记录 rerun 子对象留痕；全部转通过整轮
// 按通过留痕，仍失败按真实退出码留痕失败。
async function f_rerunSwiftMethods(dataDir, { projectRoot, running, mode, methods, prevLogPath }) {
  const prefix = i_swiftFullCommandOf(mode).args; // 所用模式的全量形态（后接 --filter 构成范围入口）
  const target = i_swiftRangeTargetOf(projectRoot);
  // BUG-20261221-011：重跑通路没有登记文件信息，按测试目录扫描源码为各失败方法推导包裹类型链。
  const chains = i_swiftMethodChainsOf(projectRoot, methods);
  const passedOnRerun = [];
  const commandLines = [];
  const notes = [];
  let pending = [...methods];
  let rounds = 0;
  let lastExitCode = null;
  const maxRounds = 2;
  while (rounds < maxRounds && pending.length) {
    rounds += 1;
    const stillFailed = [];
    for (const method of pending) {
      const filter = i_swiftFilterArg(target, method, chains.get(method));
      const args = [...prefix, '--filter', filter];
      const label = i_swiftLabel(args);
      const r = await f_runFullTestCommand(projectRoot, { command: 'swift', args, label });
      commandLines.push(label);
      lastExitCode = r.startFailed ? null : r.status;
      const executed = i_swiftRangeExecuted(`${r.stdout}\n${r.stderr}`, method, mode);
      if (!r.startFailed && r.status === 0 && executed) {
        passedOnRerun.push({ name: filter, round: rounds });
      } else {
        stillFailed.push(method);
        // REQ-20261222-003 SPEC-08：注记按五类结论分类（断言失败 / 编译失败 / 零匹配 / 部分
        // 未执行 / 插件能力缺失），不再只有退出码与零匹配两种形态；「退出码 N」前缀保留。
        const verdict = i_swiftRangeVerdict(`${r.stdout}\n${r.stderr}`, { methods: [method], commandText: label });
        notes.push(r.startFailed
          ? `${label} 进程无法启动：${String(r.reason || '').slice(0, 120)}`
          : `${label} 退出码 ${r.status}（${verdict.label}：${verdict.detail}）`);
      }
    }
    pending = stillFailed;
  }
  const stillFailedCount = pending.length;
  const summaryLines = [
    '',
    `---- Swift 失败方法重跑（显式 --rerun，${rounds} 轮，转通过 ${passedOnRerun.length} 个，仍失败 ${stillFailedCount} 个）----`,
    ...passedOnRerun.map((c) => `转通过：${c.name} · 第 ${c.round} 轮`),
    ...commandLines.map((line) => `重跑命令：${line}`),
    ...notes.map((n) => `注记：${n}`),
    '',
  ];
  // 重跑结论追加进上一轮全量日志；上一轮日志缺失（异常清理）时新建一份重跑日志，逐方法命令与
  // 结果仍有原文可查。
  let logPath = prevLogPath;
  try {
    if (logPath) fs.appendFileSync(path.join(projectRoot, logPath), summaryLines.join('\n'));
    else {
      logPath = f_writeFullTestLog(dataDir, { commit: running.commit, startedAt: running.startedAt, stdout: summaryLines.join('\n'), stderr: '', label: 'swift 失败方法重跑（逐方法范围执行）', modeNote: null });
    }
  } catch (e) {
    console.warn(`Swift 重跑摘要追加日志失败（不改变留痕结果）：${e && e.message ? e.message : e}`);
  }
  const passed = stillFailedCount === 0;
  const record = {
    ...running,
    status: passed ? 'passed' : 'failed',
    endedAt: f_nowIso(),
    logPath,
    rerun: { rounds, passedOnRerun, notes: notes.map((n) => i_clipReasonKeepEnds(n, 160)), stillFailed: stillFailedCount },
    ...(passed ? {} : { reason: `失败方法重跑 ${rounds} 轮后仍失败 ${stillFailedCount} 个（${i_swiftLabel([...prefix, '--filter'])}… 最后退出码 ${lastExitCode ?? '无'}）` }),
  };
  f_saveLoopState(dataDir, { ...f_readLoopState(dataDir), fulltestRun: record });
  return record;
}

// 私有：把重跑结论摘要追加到全量测试日志尾部（轮次、逐个转通过用例的首轮错误、未取得结果
// 注记），供从日志原文排查负载敏感用例；追加失败不改变测试结果。
function f_appendRerunLog(projectRoot, logPath, rerun, stillFailed) {
  try {
    const lines = [
      '',
      `---- 失败用例重跑（${rerun.rounds} 轮，转通过 ${rerun.passedOnRerun.length} 个，仍失败 ${stillFailed.length} 个）----`,
      ...rerun.passedOnRerun.map((c) => `转通过：${c.name}（${c.file}）· 第 ${c.round} 轮 · 首轮错误：${String(c.firstMessage || '').split('\n')[0]}`),
      ...rerun.notes.map((n) => `注记：${n}`),
      '',
    ];
    fs.appendFileSync(path.join(projectRoot, logPath), lines.join('\n'));
  } catch (e) {
    console.warn(`全量测试重跑摘要追加日志失败（不改变留痕结果）：${e && e.message ? e.message : e}`);
  }
}

// 私有：全量测试留痕记录的重跑视图（≤2KiB 口径：运行中只留轮次与文件进度原样；结束后轮次、
// 转通过名单只留用例名与轮次、注记截断——完整首轮错误信息在日志原文里）。
function f_rerunView(rerun, status) {
  if (!rerun || typeof rerun !== 'object') return null;
  if (status === 'running' && Number.isFinite(Number(rerun.round))) {
    return { round: Number(rerun.round), fileIndex: Number(rerun.fileIndex), fileCount: Number(rerun.fileCount) };
  }
  if (!Array.isArray(rerun.passedOnRerun)) return null;
  return {
    rounds: Number(rerun.rounds) || 0,
    passedOnRerun: rerun.passedOnRerun.map((c) => ({ name: String(c && c.name || ''), round: Number(c && c.round) || 0 })),
    notes: (rerun.notes || []).map((n) => i_clipReasonKeepEnds(String(n || ''), 120)),
  };
}

// 私有：全量测试留痕记录的核对响应视图（≤2KiB 口径：只留状态、被测提交、原因摘要、日志路径
// 与重跑信息——重跑经 f_rerunView 截断；modeNote 为 Swift 模式判定的注明，REQ-20261216-012）。
function f_fulltestView(record) {
  const rerun = f_rerunView(record.rerun, record.status);
  return {
    status: record.status,
    ...(record.commit ? { commit: record.commit } : {}),
    ...(record.reason ? { reason: i_clipReasonKeepEnds(record.reason, 120) } : {}),
    ...(record.logPath ? { logPath: record.logPath } : {}),
    ...(record.startedAt ? { startedAt: record.startedAt } : {}),
    ...(record.modeNote ? { modeNote: i_clipReasonKeepEnds(record.modeNote, 160) } : {}),
    ...(Array.isArray(record.swiftFailures) && record.swiftFailures.length ? { swiftFailures: record.swiftFailures.slice(0, 8) } : {}),
    ...(rerun ? { rerun } : {}),
    // REQ-20261215-001 SPEC-04：本轮为重跑转通过用例登记 / 追加的 Bug 单号与失败原因，经
    // loop check 的 fulltest 字段直接可读（无登记时不出字段，与既有留痕形态兼容）
    ...(Array.isArray(record.bugIds) && record.bugIds.length ? { bugIds: record.bugIds } : {}),
    ...(record.bugError ? { bugError: i_clipReasonKeepEnds(record.bugError, 120) } : {}),
    ...(record.bugReturnError ? { bugReturnError: i_clipReasonKeepEnds(record.bugReturnError, 120) } : {}),
  };
}

// 私有：重跑信息的人话尾巴（mergeback 返回与 check notice 共用口径）：运行中带轮次 / 文件进度，
// 结束后写明转通过数量或仍失败数量（无重跑返回空串）。
function f_rerunNoticeTail(record) {
  const rerun = record && record.rerun;
  if (!rerun || typeof rerun !== 'object') return '';
  if (record.status === 'running' && Number.isFinite(Number(rerun.round))) {
    return `；正在重跑 · 第 ${rerun.round} 轮 · 文件 ${rerun.fileIndex}/${rerun.fileCount}`;
  }
  if (!Array.isArray(rerun.passedOnRerun)) return '';
  if (record.status === 'passed' && rerun.passedOnRerun.length) {
    return `；重跑 ${rerun.rounds} 轮后 ${rerun.passedOnRerun.length} 个用例转通过`;
  }
  if (record.status === 'failed' && Number(rerun.rounds) > 0) {
    return `；重跑 ${rerun.rounds} 轮后仍失败 ${Number(rerun.stillFailed) || 0} 个用例`;
  }
  return '';
}

// 私有：全量测试留痕状态的人话说明（mergeback 返回与 check notice 共用口径）。
// BUG-20261217-014：unmerged 传入非空的「合回失败未处理」运行视图时，「待合回条目已逐条处理完」
// 不成立——优先点名未合回条目（条目号 / 运行号可对上）、说明被测 dev 不含这些条目，并给出处理入口
// （atb run autocommit / 任务页确认）；共用本函数的两处出口（mergeback 返回与 loop check）同时如实。
// 不传或传空数组时保持既有文案（此时无遗留失败条目，原话为真）。
function f_fulltestNotice(record, unmerged = null) {
  const status = record ? record.status : null;
  const rerunTail = f_rerunNoticeTail(record);
  // BUG-20261218-012：「测试未执行」轮次（非 0 退出且无任何 TAP 用例结果，测试进程未启动）的
  // notice 在「真实失败」后附说明，调度方不读日志原文也能识别这轮没有跑测试；不带标记的失败
  // 轮次 notice 一字不变。
  const notRunTail = status === 'failed' && record && record.testsNotRun
    ? '（测试未执行：输出里没有任何 TAP 用例结果，测试进程未启动）'
    : '';
  if (Array.isArray(unmerged) && unmerged.length) {
    const list = unmerged.map((r) => `${r.itemId}（${r.runId}）${r.reason ? `：${r.reason}` : ''}`).join('、');
    const entry = '用 atb run autocommit <RUN-ID> 逐条重试合回，或到任务页「待人工确认」确认并继续，处理完后重新执行 atb loop mergeback';
    if (status === 'start-failed') {
      return `${unmerged.length} 条合回失败未处理（${list}）：全量测试启动失败（${record.reason}），合回清单未归档；${entry}`;
    }
    if (status === 'failed') {
      return `${unmerged.length} 条合回失败未处理（${list}）：已留痕的全量测试真实失败${notRunTail}且被测 dev 不含这些条目，合回尚未完成；${entry}`;
    }
    if (status === 'passed') {
      return `${unmerged.length} 条合回失败未处理（${list}）：已留痕的全量测试真实通过但被测 dev 不含这些条目，合回尚未完成；${entry}`;
    }
    if (status === 'running') {
      return `${unmerged.length} 条合回失败未处理（${list}）：运行中的全量测试不含这些条目，合回尚未完成；${entry}`;
    }
    return `${unmerged.length} 条合回失败未处理（${list}）：全量测试未发起，被测 dev 不含这些条目，合回尚未完成；${entry}`;
  }
  if (status === 'start-failed') {
    return `全量测试启动失败（${record.reason}）：本轮保持待全量测试，合回清单未归档；重新执行 atb loop mergeback 可重试启动`;
  }
  if (status === 'failed') {
    return `待合回条目已逐条处理完，全量测试已由 ATB 自动发起并真实失败${notRunTail}${rerunTail}：红灯能直接修复的就地修复后经 atb loop fulltest --rerun 复测，需要人工确认或重新分析的登记 Bug；处置后按真实结果用 atb loop fulltest --result pass|fail --summary "摘要" 留痕归档`;
  }
  if (status === 'passed') {
    return `待合回条目已逐条处理完，全量测试已由 ATB 自动发起并真实通过${rerunTail}：用 atb loop fulltest --result pass --summary "摘要" 留痕归档，loop 回空闲后可开新一轮`;
  }
  if (status === 'running') {
    return `全量测试已由 ATB 发起、运行中${rerunTail}：等待测试结束后按真实结果处置；进程中断时重新执行 atb loop mergeback 可重试发起`;
  }
  return '待合回条目已逐条处理完：ATB 将在项目根自动发起一次全量测试并留痕真实结果（重新执行 atb loop mergeback 可触发）';
}

// REQ-20261212-001 SPEC-06：串行合回入口（合回子代理执行）。在途清零且无活跃分析才开始
//（否则按 stop 返回等待原因，不改动账本）；开始后把 loop 置为合回相位（实施信号量被合回
// 占用，新的开发领取被拒），逐条处理待合回清单——一条失败不阻塞后续，失败原因留痕在
// 运行账本（run.merge）与 loop 合回清单。
// BUG-20261212-010：待合回清单处理完毕即由 ATB 自身在项目根发起一次全量测试并等待结束
//（不再要求合回子代理自己跑 npm test），真实结果留痕在 loop.fulltestRun。
export async function i_loopMergeback(dataDir, { owner = null } = {}) {
  owner = owner || i_actor();
  // BUG-20261218-013：合回执行前校验执行构建与项目（或承载服务）同源，不一致拒绝（非 0 退出）
  // 且不动账本与 loop 相位；校验先于任何合回动作。
  await i_assertDispatchBuildConsistency(dataDir, { action: '合回' });
  f_ensureDispatch(dataDir);
  i_assertNoImplAttention(dataDir);
  const lockPath = path.join(dataDir, 'runtime', '.locks', 'impl-sem.lock');
  i_acquireLock(lockPath, DISPATCH_LOCK_STALE_MS, { pid: process.pid, at: f_nowIso() });
  try {
    const loop = f_readLoopState(dataDir);
    if (loop.phase === 'fulltest') {
      // BUG-20261212-010：同一轮已有完成的真实测试结果时不再发起（重复 / 恢复调度原样返回）；
      // 无已完成结果（未发起、启动失败或中断残留）时继续走合回路径重试发起。
      if (loop.fulltestRun && ['passed', 'failed'].includes(loop.fulltestRun.status)) {
        // BUG-20261217-014：还有合回失败的条目挂着时不能说「合回已完成」——本轮一条未碰，
        // 返回点名这些条目与处理入口，说明已留痕的测试结果不含它们；无遗留失败时保持既有文案。
        const unmerged = f_unmergedView(dataDir);
        if (unmerged.length) {
          return {
            stop: 'fulltest',
            unmerged,
            unmergedCount: unmerged.length,
            notice: f_fulltestNotice(loop.fulltestRun, unmerged),
          };
        }
        return { stop: 'fulltest', notice: '合回已完成，本轮全量测试已由 ATB 发起并留有真实结果：用 atb loop check 查看 fulltest 字段，处置后用 atb loop fulltest --result pass|fail --summary "摘要" 留痕归档' };
      }
    }
    const actives = f_loopActiveRuns(dataDir);
    if (actives.length) {
      return { stop: 'busy', notice: `在途未清（${f_runsLine(dataDir, actives)}）：等待在途子代理全部回执后再合回` };
    }
    const refine = f_activeRefineRuns(dataDir);
    if (refine.length) {
      return { stop: 'busy', notice: `AI 分析活跃（${f_runsLine(dataDir, refine)}）：等待分析运行结束后再合回` };
    }
    f_saveLoopState(dataDir, { ...loop, phase: 'mergeback', mergeback: { by: owner, at: f_nowIso() } });
  } finally {
    i_releaseLock(lockPath);
  }
  const results = [];
  try {
    for (const run of f_mergeRuns(dataDir).filter((r) => r.merge.state === 'pending')) {
      const outcome = await f_mergebackOne(dataDir, run);
      results.push({ runId: run.runId, itemId: run.itemId, owner: run.owner, ...outcome });
      const fresh = f_getRun(dataDir, run.runId);
      fresh.merge = {
        ...fresh.merge,
        state: outcome.state,
        at: f_nowIso(),
        ...(outcome.reason ? { reason: outcome.reason } : {}),
        ...(outcome.errorFull ? { errorFull: outcome.errorFull } : {}),
        ...(outcome.commits ? { commits: outcome.commits.map((c) => c.hash) } : {}),
      };
      if (outcome.worktree) fresh.worktree = outcome.worktree;
      f_saveRun(dataDir, fresh);
    }
  } finally {
    f_saveLoopState(dataDir, { ...f_readLoopState(dataDir), phase: 'fulltest', mergebackFinishedAt: f_nowIso() });
  }
  // BUG-20261212-010：合回结束即由 ATB 在项目根（合回后的 dev 版本）发起一次全量测试并等待结束，
  // 真实退出结果 / 被测提交 / 日志路径留痕在 loop.fulltestRun；启动失败保留待全量测试相位。
  // BUG-20261217-014：本轮没有处理任何待合回条目（重跑场景）而仍有合回失败的运行在场时，
  // 「已逐条处理完」不成立——返回点名这些条目（unmerged 字段）与处理入口，notice 说明被测
  // dev 不含这些条目。
  // BUG-20261226-004：本轮确实处理过、但其中有合回失败时同样「不成立」——清单取账本上现存的
  // 全部合回失败运行（本轮失败的已在上面逐条写回 run.merge，加上往轮遗留的失败条目），notice
  // 点名它们；本轮全部合回成功且无遗留失败时清单为空，说明文字保持现状。
  const unmerged = f_unmergedView(dataDir);
  const fulltest = await f_runRoundFullTest(dataDir);
  return {
    ok: true,
    phase: 'fulltest',
    merged: results.filter((r) => r.state === 'merged').length,
    failed: results.filter((r) => r.state === 'failed').length,
    results: results.map((r) => ({ runId: r.runId, itemId: r.itemId, state: r.state,
      ...(r.reason ? { reason: r.reason } : {}),
      ...(r.errorFull ? { errorFull: r.errorFull } : {}),
      // BUG-20261221-008（EXPECT-03）：逐条结果带根文档去向清单（atb loop mergeback 可核对）
      ...(Array.isArray(r.rootDocs) && r.rootDocs.length ? { rootDocs: r.rootDocs } : {}) })),
    ...(unmerged.length ? { unmerged, unmergedCount: unmerged.length } : {}),
    ...(fulltest ? { fulltest: f_fulltestView(fulltest) } : {}),
    notice: f_fulltestNotice(fulltest, unmerged),
  };
}

// REQ-20261212-001 SPEC-07 + BUG-20261212-010：合回后全量测试留痕。--rerun 是显式复测入口——
// 由 ATB 在项目根重新发起一次 npm test 并留真实结果（新结果取代旧结果）；不带 --rerun 是处置
// 完毕后的归档留痕——必须有已完成的真实测试结果支撑，且申报 result 与最近一次真实结果一致，
// 否则拒绝（不合回清单归档、不回空闲）。归档后合回清单计数清零，loop 回 idle、可开新一轮。
// BUG-20261217-015：不经串行合回的合入（run autocommit 重试、并发度 1 上报即合回、确认补交）也要
// 有对「合入后 dev」的全量测试留痕入口——空闲下的 --rerun 放行为补测：账本无待合回 / 合回失败的
// 未归档运行，且 dev 与最近一次全量测试留痕的被测提交不一致（留痕缺失本身视为有未覆盖合入，允许
// 首次补测）时，相位先置待全量测试再走同一发起核心；dev 与留痕被测提交一致（无新合入）时维持拒绝，
// 不发起无意义复测。归档留痕（--result）仍只在待全量测试相位；待全量测试相位内的现行行为一律不变。
export async function i_loopFulltest(dataDir, { result = null, summary = '', by = null, rerun = false } = {}) {
  // BUG-20261218-013：--rerun 会真实发起全量测试并写判定留痕——发起前校验执行构建与项目
  //（或承载服务）同源，不一致拒绝且不推进 loop 相位、不发起测试进程。归档留痕（--result）
  // 不发起测试进程，不在校验范围。
  if (rerun) {
    await i_assertDispatchBuildConsistency(dataDir, { action: '全量测试复测' });
  }
  f_ensureDispatch(dataDir);
  const loop = f_readLoopState(dataDir);
  if (loop.phase !== 'fulltest') {
    if (!rerun) {
      throw new i_AtbError('当前不在「待全量测试」相位：全量测试留痕只在串行合回（atb loop mergeback）处理完待合回条目之后记录');
    }
    // 合回相位或账本还有待合回 / 合回失败的未归档运行时不补测：合回流程收尾会自动发起全量测试
    const openMergeRuns = f_mergeRuns(dataDir).filter((r) => r.merge.state === 'pending' || r.merge.state === 'failed');
    if (loop.phase === 'mergeback' || openMergeRuns.length) {
      const why = loop.phase === 'mergeback' ? '串行合回尚未结束' : `账本还有 ${openMergeRuns.length} 条待合回 / 合回失败的未归档运行`;
      throw new i_AtbError(`当前不在「待全量测试」相位：${why}，请先执行 atb loop mergeback（合回完成后 ATB 会自动发起全量测试）`);
    }
    // 空闲且合回清单已清：dev 与最近一次留痕的被测提交一致（无新合入）时维持拒绝；被测提交读不到
    // 时不阻塞（与留痕「读不到时留空」同口径），放行补测
    const traced = (loop.fulltestRun && loop.fulltestRun.commit) ? loop.fulltestRun
      : (loop.fulltest && loop.fulltest.commit) ? loop.fulltest : null;
    const head = traced ? f_devHeadCommit(i_projectRootOfBoard(dataDir)) : null;
    if (traced && head && head === traced.commit) {
      throw new i_AtbError(`当前不在「待全量测试」相位：dev（${head.slice(0, 12)}）与最近一次全量测试留痕的被测提交一致，没有未覆盖的新合入，无需补测`);
    }
    f_saveLoopState(dataDir, { ...loop, phase: 'fulltest' });
  }
  if (rerun) {
    const record = await f_runRoundFullTest(dataDir, { force: true });
    // BUG-20261215-004：复测被依赖一致性核对拦下时（测试进程未发起），CLI 以失败结束并点名
    // 四要素；留痕已按 start-failed + reason 记入 loop 状态（loop check 可见）。
    if (record.status === 'start-failed' && String(record.reason || '').startsWith(i_DEPS_CONSISTENCY_PREFIX)) {
      throw new i_AtbError(record.reason);
    }
    // BUG-20261217-014：显式复测时若仍有合回失败的运行在场，notice 同样如实点名（被测 dev 不含这些条目）。
    return { ok: true, rerun: true, fulltest: f_fulltestView(record), notice: f_fulltestNotice(record, f_unmergedView(dataDir)) };
  }
  if (result !== 'pass' && result !== 'fail') {
    throw new i_AtbError('fulltest 的 --result 必须是 pass 或 fail');
  }
  const text = String(summary || '').trim();
  if (!text) throw new i_AtbError('fulltest 必须携带 --summary（全量测试结果摘要，如通过项数、红灯处置情况）');
  if ([...text].length > f_REASON_MAX_CHARS) {
    throw new i_AtbError(`summary 超过 ${f_REASON_MAX_CHARS} 字：请缩短摘要，完整输出写入 agent-team-board/runtime/dispatch/ 后引用`);
  }
  // BUG-20261212-010：放行门槛升级为「有真实结果且申报一致」——未执行、运行中、启动失败或申报
  // 与真实结果不一致时拒绝留痕，不合回清单归档、loop 不回空闲、新一轮不能开启。
  const real = loop.fulltestRun;
  if (!real || !['passed', 'failed'].includes(real.status)) {
    throw new i_AtbError(`该轮还没有已完成的真实全量测试结果（当前状态：${real ? real.status : '未发起'}）：留痕必须有 ATB 真实发起并结束的测试结果支撑；重新执行 atb loop mergeback 可触发或重试发起`);
  }
  const realResult = real.status === 'passed' ? 'pass' : 'fail';
  if (result !== realResult) {
    throw new i_AtbError(`申报结果（${result}）与该轮最近一次真实全量测试结果（${realResult}）不一致：实跑${realResult === 'fail' ? '失败' : '通过'}不能申报为${result === 'pass' ? '通过' : '失败'}；红灯请修复后经 atb loop fulltest --rerun 复测，再按真实结果留痕`);
  }
  for (const run of f_mergeRuns(dataDir)) {
    run.merge = { ...run.merge, closed: true, closedAt: f_nowIso() };
    f_saveRun(dataDir, run);
  }
  // 合回相位、完成时间与本轮运行记录随留痕一并收起，账本只留本轮全量测试归档记录
  //（含被测提交与日志路径，供上一轮结果回看；新一轮发起时写入新的 fulltestRun）
  const { phase, mergebackFinishedAt, fulltestRun, ...rest } = loop;
  void phase;
  void mergebackFinishedAt;
  void fulltestRun;
  f_saveLoopState(dataDir, { ...rest, fulltest: { result, summary: text, at: f_nowIso(), by: by || i_actor(), ...(real.commit ? { commit: real.commit } : {}), ...(real.logPath ? { logPath: real.logPath } : {}) } });
  return { ok: true, result, summary: text, notice: '全量测试结果已按真实结果留痕归档：loop 回到空闲，可开新一轮' };
}

// loop 调度提示词（SPEC-07）：只含核对入口与启动下一项两个动作及必要纪律，不含批次编号。
export function i_loopPrompt(dataDir, { projectRoot = null, modelSource = 'follow' } = {}) {
  f_ensureDispatch(dataDir);
  const root = projectRoot || i_projectRootOfBoard(dataDir);
  const workerSpecPath = path.join(f_dispatchDir(dataDir), 'worker-spec.md');
  return f_generatePrompt({ projectRoot: root, workerSpecPath, modelSource, devConcurrency: i_devConcurrency(dataDir) });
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
