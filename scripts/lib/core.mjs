#!/usr/bin/env node
// agent-team-board 核心数据层 —— atb.mjs（CLI）与 server.mjs（Status Board）共用。
// 事实源是项目内 agent-team-board/（REQ-20260916-007 用户数据与应用数据物理分离）：
//   data/    用户条目文档（人读写 markdown，整目录进 git）；
//   runtime/ 运行应用数据（status.json、计数器、锁与各模块账本，整目录被根 .gitignore 忽略）。

import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { i_refineStateOf, i_setRefineItemState } from './refine-states.mjs';
// REQ-20260911-009 dev 分支工作流（initData 自动 git init + 切 dev）。模块间为调用期
// 依赖（互不在此处取值），ESM 循环导入可安全加载。
// BUG-20260915-007：手动 /dev 收口同样以认领时快照为归因基线（report 无 run 分支收口提交）。
import { i_commitItemDocumentsForPlan, i_ensureDevWorkflow, i_captureManualTreeSnapshot, i_commitItemCreation } from './git-flow.mjs';
// REQ-20260911-007 待人工决策账本（执行层索引，不写 status.json）——claim / 确认完成防呆钩子
import {
  i_activeHoldOf, i_unansweredCount, i_saveHoldRecord, i_renderDecisionsDoc,
} from './hold-states.mjs';
// REQ-20260914-001 挂起确认账本（执行层索引，不写 status.json）——claim 项目级挂起防呆钩子。
// confirm-states 自包含（不 import core），此处引用无循环依赖。
// BUG-20261128-006：退回已计划时作废该条目的「待人工确认提交」记录（作废原语同在 confirm-states）。
// BUG-20261218-023：删除条目成功后关闭该条目的活动挂起确认记录（关闭原语同在 confirm-states）。
import { i_confirmOf, i_closeAnalysisConfirmOnPlan, i_cancelCommitConfirm, i_closeConfirmOnItemDeleted } from './confirm-states.mjs';
// BUG-20260916-003：确认完成自动关闭该条目名下仍处 blocked 终态的批次 run（留痕不抹除）。
// 与 git-flow 同款调用期依赖（batch 顶层不取本模块值，本模块仅在 setStatus 内调用），
// ESM 循环导入可安全加载。
// BUG-20261128-006：提交挂起作废后沿用「确认并继续」的队列恢复通路（解除该批次因挂起而设的暂停）。
import { i_cancelBlockedRunsWithItemDone, i_resumeAfterConfirmCancel } from './batch.mjs';
// REQ-20261210-002 已合入 / 未合入判定：合回账本（commits/runs，phase=committed）只读索引
// （commit-store 不 import core，此处引用无循环依赖）。
import { i_committedItemIndex } from './commit-store.mjs';
// REQ-20261107-003：条目界面演示文件判定（getItemDetail 载荷 uiDemo 标记的单一真源）
import { i_hasItemUiDemo } from './item-ui-demo.mjs';
// REQ-20261125-005 独立工作区（git worktree）：认领创建/复用、上报同步 dev、详情视图
// REQ-20261126-005：删除待接受条目前的工作区核对与清理
import { i_checkWorktreeForDelete, i_cleanupWorktreeForDelete, i_ensureWorktreeForClaim, i_readWorktree, i_saveWorktreeScene, i_strayBoardChangesOf, i_syncWorktreeToDev, i_worktreeItemDirOf, i_worktreeView, i_parkWorktreeForReturnToAccepted } from './worktree.mjs';
// BUG-20261124-002 删除条目时同步清理归属本条目的测试产物（盘点 / 预检 / 删除恢复）
import { i_checkTestCleanupConflicts, i_planItemTestCleanup, i_removeOwnedTestFiles } from './item-delete-cleanup.mjs';
import {
  i_AtbError,
  i_BOARD_REL_DIR,
  i_DATA_REL_DIR,
  i_ID_RE,
  i_LEGACY_DATA_REL_DIR,
  i_acquireLock,
  i_actor,
  i_childBugs,
  i_dataDirFrom,
  i_ensureRuntimeIgnore,
  i_implAttentionError,
  i_devConcurrency,
  i_implSlotOf,
  i_listImplSlots,
  i_listItems,
  // 本文件自用：看板初始化写 config.json、编号生成取当日日期段。REQ-20261201-012 去掉批次概念时，
  // 经下方再导出块取用它的 refine-store 与再导出行一并删除，本导入曾跟着被误删（new / init 报未定义）。
  i_localDateStamp,
  i_orderedDocs,
  i_projectRootOfBoard,
  i_readImplLockIfExists,
  i_readJson,
  i_readStatus,
  i_releaseLock,
  i_resolveItemDir,
  i_statusFileOfItemDir,
  i_writeJsonAtomic,
} from './core-base.mjs';
// 依赖循环治理：基础层公开接口经 core 再导出，保持既有消费方（atb.mjs / server.mjs / stores）导入面不变。
export {
  i_AtbError,
  i_BOARD_REL_DIR,
  i_DATA_REL_DIR,
  i_LEGACY_DATA_REL_DIR,
  i_acquireLock,
  i_actor,
  i_dataDirFrom,
  i_ensureRuntimeIgnore,
  i_listItems,
  i_orderedDocs,
  i_projectRootOfBoard,
  i_readImplLockIfExists,
  i_readStatus,
  i_releaseLock,
  i_resolveItemDir,
  i_writeJsonAtomic,
} from './core-base.mjs';

// pending-alignment 仅为存量兼容保留（历史条目仍可人工放行）；主流程不再进入。
// planned（已计划，REQ-20260908-010）：accepted 与 in-progress 之间的人工排期档。
// merged（已合入，REQ-20261215-003）：in-progress 与 done 之间的系统专属状态——代码合回 dev
//（合回落账成功）时由系统自动置入，完成仍由发布流程在发布成功后自动处理。
export const i_STATES = ['submitted', 'accepted', 'planned', 'pending-alignment', 'in-progress', 'merged', 'done'];
// 状态机（REQ-20260903-001 回退单阶段）：单向主干；人工回退边：
// accepted → submitted（驳回接受，REQ-20260907-011）、
// planned → accepted（移出计划，REQ-20260908-010）、
// in-progress → planned（退回已计划/撤单重排，REQ-20260927-003）、
// in-progress → accepted（待测试直退已接受/交回分析，REQ-20261204-005——仅限已上报条目，
// 未上报的开发中条目由 setStatus 内防呆拒绝）。
// REQ-20261215-003：in-progress → merged（合回落账自动置入）与 merged → done（发布成功自动完成）
// 两条边都只有系统出口（merged-status.mjs / i_completeItemOnRelease），不进人工与 Agent 可用的
// 流转表——merged 因此没有任何人工回退边，放弃合入走「取消合入」。
// REQ-20261210-012：done → in-progress（驳回完成）边移除——已完成条目的代码已合入并随版本
// 发布，状态退回去会造成账实不符；回退改由「取消发布」承接（新建回退单 + 复制单，原条目保持已完成）。
const f_TRANSITIONS = {
  submitted: ['accepted'],
  accepted: ['planned', 'in-progress', 'submitted'], // planned = 人工置计划（REQ-20260908-010）；submitted = 人工驳回接受
  planned: ['in-progress', 'accepted'], // in-progress = claim 认领即实施；accepted = 人工移出计划
  'pending-alignment': ['in-progress'], // 存量兼容：旧待对齐条目人工放行
  'in-progress': ['done', 'planned', 'accepted'], // done = 人工确认完成；planned = 人工退回已计划（REQ-20260927-003）；accepted = 待测试直退已接受（REQ-20261204-005，仅已上报条目）；merged 不在表内——系统专属（REQ-20261215-003），由 merged-status.i_markItemMerged 直写
  merged: [], // REQ-20261215-003：已合入无任何退回边；done 只由发布流程自动执行，放弃合入走「取消合入」
  done: [], // REQ-20261210-012：已完成无人工回退边，回退走「取消发布」
};
// accepted / planned / done 仅限人工执行；merged 更严——人工与 Agent 都不能直接置（系统专属）；
// Agent 侧由 hooks/state-guard.mjs 在 PreToolUse 确定性拦截。
export const i_HUMAN_ONLY_TO = new Set(['accepted', 'planned', 'done']);

const CONFIG_LOCK_STALE_MS = 30_000;
const CLAIM_LOCK_STALE_MS = 24 * 60 * 60 * 1000;

function f_padNum(n, len) {
  return String(n).padStart(len, '0');
}

export function i_writeStatus(dir, st) {
  const file = i_statusFileOfItemDir(dir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  i_writeJsonAtomic(file, st);
}

function f_pushHistory(st, from, to, by, note = '') {
  st.history = st.history || [];
  st.history.push({ at: new Date().toISOString(), from, to, by, note });
}

// ---------- 数据目录定位 ----------


export function i_requireDataDir(cwd) {
  const dir = i_dataDirFrom(cwd);
  if (!dir) {
    throw new i_AtbError(
      `未找到 ${i_DATA_REL_DIR}，请先在项目根执行 atb init；旧布局（${i_LEGACY_DATA_REL_DIR}）请先执行 atb migrate 迁移`
    );
  }
  return dir;
}

// REQ-20260910-005：导出供 server 项目管理 preview 使用（初始化实际写入位置口径）
export function i_gitRootFrom(cwd) {
  let dir = path.resolve(cwd);
  for (;;) {
    if (fs.existsSync(path.join(dir, '.git'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

// runtime/README.md 模板（REQ-20260916-007：应用数据说明，整目录本地留存不进 git）
const DATA_README = `# Agent Team Board 运行数据（runtime/）

本目录是「智能体团队看板」的**运行应用数据**：条目实时状态（status/）、编号计数器
（config.json）、锁与各模块执行账本。由 atb 工具维护，**请勿手改**（Agent 写入也会被钩子拦截），
整目录已在项目根 .gitignore 忽略，**不提交进 git**。

用户数据（需求 / Bug 条目文档）在同级 \`../data/\`，整目录随项目代码提交进 git。

单设备约束：本目录不跨设备同步，条目状态与单号计数器以本地文件为准，多设备使用不在支持范围。
本文件由模板生成，可随时重建。
`;


export function i_initData(cwd, { onGitWorkflowError = null } = {}) {
  const existing = i_dataDirFrom(cwd);
  if (existing) throw new i_AtbError(`已初始化：${existing}`);
  // REQ-20260911-009：初始化即落 Git 工作流——项目根不是 git 仓库则自动 \`git init\`，
  // 随后按需创建 dev 分支并把工作区切到 dev（幂等、只本地操作不 push）。
  // BUG-20261014-002：git 环境性失败（Windows 权限/杀软拦截建 .git 等）不再阻断看板
  // 初始化——数据目录照常创建，错误经 onGitWorkflowError 回调显式上报（收口链路本就
  // 有「非 git 项目跳过」降级口径，恢复走终端 git init + 设置页启用）；git 可用时
  // 「初始化后当前分支应为 dev」验收不变。数据目录创建等 fs 失败仍如实抛出。
  try {
    i_ensureDevWorkflow(path.resolve(cwd));
  } catch (e) {
    if (onGitWorkflowError) onGitWorkflowError(e);
  }
  const root = i_gitRootFrom(cwd) || path.resolve(cwd);
  const board = path.join(root, i_BOARD_REL_DIR);
  fs.mkdirSync(path.join(board, 'data', 'requirements'), { recursive: true });
  fs.mkdirSync(path.join(board, 'data', 'bugs'), { recursive: true });
  fs.mkdirSync(path.join(board, 'runtime', 'status'), { recursive: true });
  fs.mkdirSync(path.join(board, 'runtime', '.locks'), { recursive: true });
  i_writeJsonAtomic(path.join(board, 'runtime', 'config.json'), {
    version: 1,
    date: i_localDateStamp(),
    counters: { requirement: 0, bug: 0 },
  });
  fs.writeFileSync(path.join(board, 'runtime', 'README.md'), DATA_README);
  i_ensureRuntimeIgnore(root); // 根 .gitignore 唯一忽略规则：agent-team-board/runtime/
  return board;
}

// ---------- 原子锁（O_EXCL，过期自动接管） ----------
// acquireLock/releaseLock 供 lib/batch.mjs 复用（批次计数器、实施互斥锁）

// ---------- 项目实施互斥（REQ-20260906-002，Zcode 批次 / Codex 派发 / 手工 claim 共用） ----------
// .locks/impl.lock 在「预留 → 认领 → 实施 → 收尾核对」期间持有；无超时自动接管，异常走人工核对。

// 手工/普通认领前检查：批次/Codex/他人手工正在实施时不允许再认领本项目条目（锁属主本人放行）
function f_assertNoImplConflict(dataDir, owner, id) {
  const impl = i_readImplLockIfExists(dataDir);
  if (impl?.attention) throw i_implAttentionError(impl); // 失败待核对：属主本人也不放行（BUG-20260906-003）
  // REQ-20261212-001：并发度 > 1 时 loop 预留不占单一实施锁而占并发位——预留到本条目名下的属主认领放行
  if (f_hasLoopSlot(dataDir, id, owner)) return;
  // REQ-20261212-001：并发模式下 AI 开发 loop 的在途子代理占着并发位时，其他认领同样不得并行开工
  if (!impl && i_devConcurrency(dataDir) > 1 && i_listImplSlots(dataDir).length) {
    throw new i_AtbError(
      `项目实施互斥中：AI 开发 loop 有 ${i_listImplSlots(dataDir).length} 个子代理在途；` +
      '请等在途子代理回执后再认领本项目条目'
    );
  }
  if (!impl) return;
  if (impl.owner && impl.owner === owner) return;
  const who = impl.kind === 'batch' ? `批量批次 ${impl.batchId || ''}`
    : impl.kind === 'codex' ? 'Codex 自动派发'
    : impl.kind === 'manual' ? '手工认领'
    : impl.kind || '实施任务';
  throw new i_AtbError(
    `项目实施互斥中：${who}（owner ${impl.owner || '未知'}）正在实施 ${impl.itemId || '条目'}；` +
    '请先到 Status Board「AI 开发」核对执行状态，不要并行认领本项目条目'
  );
}

// 手工/普通认领占用实施互斥（BUG-20260906-002）：claim 起到 report/确认完成前独占，
// 与批次（batch）/Codex 派发（codex）共用 .locks/impl.lock，生命周期与认领锁对齐。
function f_implLockPathOf(dataDir) {
  return path.join(dataDir, 'runtime', '.locks', 'impl.lock');
}

// 私有（REQ-20261212-001）：并发度 > 1 时，该属主是否已为这条条目预留了开发并发位。
function f_hasLoopSlot(dataDir, id, owner) {
  if (i_devConcurrency(dataDir) <= 1) return false;
  return Boolean(i_implSlotOf(dataDir, id, owner));
}

// 手工认领占用实施互斥：同 owner 同条目幂等（含批次/Codex 属主续认，不覆盖其归属）；
// 同 owner 异条目拒绝——同一时间本项目只能有一个实施任务；异 owner 由 assertNoImplConflict 先行拦截。
function f_acquireImplLockForClaim(dataDir, id, owner, now) {
  // REQ-20261212-001：loop 预留已占并发位的运行，认领不再占用单一实施锁（并发位随回执释放）
  if (f_hasLoopSlot(dataDir, id, owner)) return;
  try {
    i_acquireLock(f_implLockPathOf(dataDir), Infinity, { kind: 'manual', itemId: id, owner, at: now });
    return;
  } catch (e) {
    const holder = i_readImplLockIfExists(dataDir);
    if (holder && holder.owner === owner && (holder.itemId === id || holder.itemId == null)) return; // 幂等补锁
    if (holder && holder.owner === owner) {
      throw new i_AtbError(
        `项目实施互斥：${owner} 正在实施 ${holder.itemId || '其他条目'}；` +
        `同一时间本项目只能有一个实施任务，请先收尾（report）再认领 ${id}`
      );
    }
    throw e; // 异 owner 抢占（竞态兜底）：保持锁占用错误
  }
}

// 释放手工实施占用：仅 kind=manual 且条目匹配时；批次/Codex 锁由各自收尾释放
function f_releaseImplLockForManual(dataDir, id) {
  const impl = i_readImplLockIfExists(dataDir);
  if (impl && impl.kind === 'manual' && impl.itemId === id) {
    i_releaseLock(f_implLockPathOf(dataDir));
  }
}

// BUG-20261128-006 解除项目实施占用上属于该条目的「提交挂起」标记（attentionKind=confirm）。
// 该占用只代表「等人工确认提交」的项目暂停——关联运行已经收尾（reported），它不保护任何在途
// 执行；挂起记录作废后它若还留着，认领会改报「项目已挂起」，队列等于没恢复。只动属于本条目的
// 提交挂起标记：失败待核对等其他标记、别的条目的挂起标记不归本单处理，保持不变。
function f_releaseConfirmAttentionFor(dataDir, id) {
  const impl = i_readImplLockIfExists(dataDir);
  if (impl && impl.attention && impl.attentionKind === 'confirm' && impl.itemId === id) {
    i_releaseLock(f_implLockPathOf(dataDir));
  }
}

// BUG-20261128-006 条目回到已计划（人工退回 / 待人工决策复工）时，作废它名下「待人工确认提交」的挂起。
// 此前这条收尾只清认领者、删认领锁、释放手工实施占用，挂起记录仍是 waiting，批次核对、派发与
// 认领继续把它当成有效的队列挂起——一条已经没人处理的记录卡死整个项目的队列。
// 顺序：先作废落账，再解除实施占用上的提交挂起标记。作废落账失败（例如确认账本写不进去）就
// 抛错，此时调用方还没有写任何状态——退回整体不生效，不会出现「条目已回已计划、挂起还在」的
// 半截状态。名下没有等待中的提交挂起（没有记录 / 分析挂起 / 已作废或已闭环）时返回 null，
// 退回已计划的行为与原先完全一致。返回作废原语的结果（含挂起来源的 batchId，供恢复队列用）。
// BUG-20261217-010 交回分析（in-progress → accepted 重新走分析）复用同一条作废通路：离开开发
// 一律作废名下提交挂起，不让「交回分析」成为第五条漏网通路。动作名与留痕说明参数化（缺省仍是
// 「退回已计划」，既有三个调用点行为与文案不变），报错与事件留痕按实际动作描述，不误述。
function f_cancelCommitConfirmOnReturn(dataDir, id, by, { action = '退回已计划', note = '随退回已计划作废：条目撤单重排，提交挂起不再阻塞队列' } = {}) {
  const rec = i_confirmOf(dataDir, id);
  if (!rec || rec.kind !== 'develop' || rec.state !== 'waiting') return null;
  let cancelled;
  try {
    cancelled = i_cancelCommitConfirm(dataDir, id, { by, note });
  } catch (error) {
    throw new i_AtbError(
      `${id} ${action}被阻止：待人工确认提交记录作废失败（${error.message}）。` +
      `条目保持开发中、挂起记录原样保留；排除故障后重试${action}`
    );
  }
  f_releaseConfirmAttentionFor(dataDir, id);
  return cancelled;
}

// ---------- 编号生成（按日重置的全局计数器） ----------

function f_reserveItemDir(dataDir, type) {
  if (type !== 'requirement' && type !== 'bug') throw new i_AtbError(`非法类型：${type}`);
  const lockPath = path.join(dataDir, 'runtime', '.locks', 'config.lock');
  i_acquireLock(lockPath, CONFIG_LOCK_STALE_MS, { pid: process.pid, at: new Date().toISOString() });
  try {
    const cfgPath = path.join(dataDir, 'runtime', 'config.json');
    const cfg = i_readJson(cfgPath) || { version: 1, counters: {} };
    const today = i_localDateStamp();
    if (cfg.date !== today) {
      cfg.date = today;
      cfg.counters = { requirement: 0, bug: 0 };
    }
    const prefix = type === 'requirement' ? 'REQ' : 'BUG';
    const parentDir = path.join(dataDir, 'data', type === 'requirement' ? 'requirements' : 'bugs');
    fs.mkdirSync(parentDir, { recursive: true });
    let count = cfg.counters[type] || 0;
    let id;
    let dir;
    do {
      count += 1;
      id = `${prefix}-${today}-${f_padNum(count, 3)}`;
      dir = path.join(parentDir, id);
    } while (fs.existsSync(dir));
    cfg.counters[type] = count;
    i_writeJsonAtomic(cfgPath, cfg);
    // 独占创建目录，避免选号后出现的同号目录被覆盖。
    try {
      fs.mkdirSync(dir);
    } catch (error) {
      if (error.code === 'EEXIST') throw new i_AtbError(`单号 ${id} 已有条目`);
      throw error;
    }
    return { id, dir };
  } finally {
    i_releaseLock(lockPath);
  }
}

// ---------- 条目定位 ----------

// ---------- 条目截图附件（REQ-20260909-009：新建需求 / Bug 描述支持截图） ----------
// 校验与落盘口径全面对齐讨论单附件（REQ-20260907-001，oncall-store）：图片后缀白名单、
// 单文件 8MB 上限（与 /api/fs/raw 一致）、防穿越文件名、同名自动加序号不覆盖。
// 截图随条目目录进 git（attachments/ 子目录），README 描述节以相对引用追加，人与 Agent
// 直接读 markdown 也能看到引用关系。常量与工具集中在本模块，oncall-store 复用（单一真源）。

const f_ATTACHMENT_MAX_BYTES = 8 * 1024 * 1024; // 附件（截图）单文件上限，与 /api/fs/raw 一致
const f_ATTACHMENT_IMAGE_MIME = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.bmp': 'image/bmp', '.avif': 'image/avif',
};
const f_ITEM_ATTACHMENTS_MAX = 9; // 新建表单截图张数上限（design.md 定稿：README 建议 ≤9）

export function i_attachmentMime(name) {
  const ext = path.extname(String(name || '')).toLowerCase();
  return f_ATTACHMENT_IMAGE_MIME[ext] || null;
}

// 附件文件名校验：不含路径分隔符/控制字符（含穿越形态直接拒绝，不静默改名），仅白名单图片后缀
function f_safeAttachmentName(name) {
  const base = String(name || '').trim();
  if (!base || base.startsWith('.') || base !== path.basename(base)) {
    throw new i_AtbError(`非法附件文件名：${name}`);
  }
  if (/[\\/:*?"<>|\u0000-\u001f]/.test(base)) throw new i_AtbError(`非法附件文件名：${name}`);
  const ext = path.extname(base).toLowerCase();
  if (!f_ATTACHMENT_IMAGE_MIME[ext]) {
    throw new i_AtbError(`附件仅支持图片（${Object.keys(f_ATTACHMENT_IMAGE_MIME).join(' ')}）：${name}`);
  }
  return base;
}

// 落盘单个附件到 <dir>/attachments/：返回最终文件名（同名单附件自动加序号后缀，不覆盖既有文件）
function f_saveItemAttachment(dir, name, buf) {
  const base = f_safeAttachmentName(name);
  if (!Buffer.isBuffer(buf)) buf = Buffer.from(buf);
  if (buf.length > f_ATTACHMENT_MAX_BYTES) {
    throw new i_AtbError(`附件 ${(buf.length / 1024 / 1024).toFixed(1)}MB 超过 8MB 上限`);
  }
  const attDir = path.join(dir, 'attachments');
  fs.mkdirSync(attDir, { recursive: true });
  let target = path.join(attDir, base);
  if (fs.existsSync(target)) {
    const ext = path.extname(base);
    const stem = base.slice(0, base.length - ext.length);
    let i = 2;
    while (fs.existsSync(path.join(attDir, `${stem}-${i}${ext}`))) i++;
    target = path.join(attDir, `${stem}-${i}${ext}`);
  }
  fs.writeFileSync(target, buf);
  return path.basename(target);
}

// 读取条目附件：白名单 + 防穿越（basename 拒绝 ../）+ 8MB 在线展示上限
export function i_readItemAttachment(dir, name) {
  const base = f_safeAttachmentName(name);
  const attDir = path.join(dir, 'attachments');
  const file = path.resolve(attDir, base);
  if (!(file + path.sep).startsWith(attDir + path.sep) || !fs.existsSync(file)) {
    throw new i_AtbError(`附件不存在：${name}`);
  }
  if (fs.statSync(file).size > f_ATTACHMENT_MAX_BYTES) {
    throw new i_AtbError(`图片超过 8MB 上限，不在线展示`);
  }
  return fs.readFileSync(file);
}

// 解析创建请求附件数组：[{ name, dataBase64 }] → [{ name, buf }]。
// 逐项校验（张数 / 白名单 / 大小 / 数据形态），任一非法抛错——配合 createItem
// 「先全量校验再占号落盘」的原子性口径（对齐 core.editItem，整单拒绝不留半写入目录）。
function f_parseItemAttachments(list) {
  if (list == null) return [];
  if (!Array.isArray(list)) throw new i_AtbError('attachments 必须是数组');
  if (list.length > f_ITEM_ATTACHMENTS_MAX) {
    throw new i_AtbError(`截图最多 ${f_ITEM_ATTACHMENTS_MAX} 张（收到 ${list.length} 张）`);
  }
  return list.map((att) => {
    if (!att || typeof att !== 'object') throw new i_AtbError('附件格式非法（需要 { name, dataBase64 }）');
    const name = f_safeAttachmentName(att.name);
    let buf;
    if (typeof att.dataBase64 === 'string') buf = Buffer.from(att.dataBase64, 'base64');
    else if (Buffer.isBuffer(att.data)) buf = att.data;
    else throw new i_AtbError(`附件 ${att.name} 缺少数据（dataBase64）`);
    if (buf.length > f_ATTACHMENT_MAX_BYTES) {
      throw new i_AtbError(`附件 ${(buf.length / 1024 / 1024).toFixed(1)}MB 超过 8MB 上限`);
    }
    return { name, buf };
  });
}

// ---------- 创建 ----------

function f_reqReadme(id, title, description) {
  return `# ${id} ${title}

- 状态：submitted（待人工接受）
- 创建：${new Date().toISOString()}

## 描述

${description || '（待补充）'}

## 验收标准

- [ ] （待补充）
`;
}

function f_reqDesign(id, title) {
  return `# 设计 — ${id} ${title}

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
`;
}

function f_reqTestCases(id, title) {
  return `# 测试用例 — ${id} ${title}

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
`;
}

// REQ-20260908-009：Bug 一律独立创建，不再有归属需求；源单（引入来源）写 design.md。
function f_bugReadme(id, title, description) {
  return `# ${id} ${title}

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：${new Date().toISOString()}

## 现象

${description || '（待补充）'}

## 复现步骤

1.

## 期望行为
`;
}

// Bug 设计说明书：核心是「引入来源（源单）」节（REQ-20260830-004 归因规范的落点）。
function f_bugDesign(id, title) {
  return `# 设计 — ${id} ${title}

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-… / BUG-…（编号需经 \`atb list\` 核验真实存在）
- 引入来源：未定位（排查过程：…）
- （登记时暂空：尚未排查）

## 根因分析

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
`;
}

// BUG-20261201-007：判断一份条目文档是否仍是登记时生成的模板（批量受阻回执据此核对「设计为空 / 无用例」
// 是否属实）。首行标题会被改名同步改写，不参与比较；Bug 的用例文档等登记时不生成的文档没有模板，恒为 false。
// batch 不能静态导入本模块，运行期经文末注册取得本函数。
function f_isItemDocTemplate({ itemId, type, title, name, text }) {
  const generator = {
    requirement: { 'design.md': f_reqDesign, 'test-cases.md': f_reqTestCases },
    bug: { 'design.md': f_bugDesign },
  }[type]?.[name];
  if (!generator) return false;
  return f_withoutTitleLine(text) === f_withoutTitleLine(generator(itemId, title));
}

// 私有：去掉首行标题后的正文（首尾空白不计）。
function f_withoutTitleLine(text) {
  return String(text ?? '').replace(/^#[^\n]*\n?/, '').trim();
}

// REQ-20260909-009：attachments = [{ name, dataBase64 }]，先全量校验（张数/白名单/大小/数据）
// 再占号落盘——任一附件非法整单拒绝，不留半写入条目目录（对齐 core.editItem 原子性口径）。
// 附件落盘 <条目目录>/attachments/（同名自动加序号不覆盖），README 描述（需求）/ 现象（Bug）
// 节末尾按添加顺序追加 `![截图](attachments/<编码后文件名>)` 引用行；无附件口径与旧版完全一致。
// REQ-20260910-015：accept=true 一步「创建并接受」——创建完成后立即按 setStatus 进 accepted 的
// 同一口径落 accepted（history 追加 submitted → accepted「创建并接受」、refine 索引置未完善），
// 与「先创建再人工接受」完全等价；接受环节写状态失败时回滚删除条目目录，不留半成品
// （单号计数器不回退，对齐 deleteItem 口径）。缺省行为与旧版完全一致（落 submitted）。
export function i_createItem(dataDir, { type, title, description = '', parent = null, by, attachments = [], accept = false }) {
  if (type !== 'requirement' && type !== 'bug') throw new i_AtbError('type 必须是 requirement 或 bug');
  title = String(title || '').trim();
  if (!title) throw new i_AtbError('标题不能为空');
  if ([...title].length > 120) throw new i_AtbError('标题过长（不超过 120 字）');
  description = String(description ?? '');

  if (parent) {
    // REQ-20260908-009：Bug 一律独立创建（归属需求选项已去掉），源单改写 design.md 引入来源节。
    if (type === 'bug') {
      throw new i_AtbError('Bug 不再支持创建时归属需求（一律独立 Bug）；引入来源（源单）请写入 design.md「引入来源」节');
    }
    throw new i_AtbError('需求不能归属其他需求');
  }

  const atts = f_parseItemAttachments(attachments); // 先全量校验再占号（不合规不消耗单号）

  const { id, dir } = f_reserveItemDir(dataDir, type);
  const now = new Date().toISOString();
  const st = {
    id,
    type,
    title,
    status: 'submitted',
    parent: null,
    owner: null,
    createdAt: now,
    updatedAt: now,
    agentCompletedAt: null,
    lastReport: null,
    history: [{ at: now, from: null, to: 'submitted', by: by || i_actor() }],
  };
  i_writeStatus(dir, st);

  // 落盘附件并按最终文件名生成引用行（按添加顺序），追加在描述正文末尾
  const saved = atts.map((a) => f_saveItemAttachment(dir, a.name, a.buf));
  const descBody = saved.length
    ? (description.trim()
        ? `${description.trim()}\n\n${saved.map((n) => `![截图](attachments/${encodeURIComponent(n)})`).join('\n')}`
        : saved.map((n) => `![截图](attachments/${encodeURIComponent(n)})`).join('\n'))
    : description;

  if (type === 'requirement') {
    fs.writeFileSync(path.join(dir, 'README.md'), f_reqReadme(id, title, descBody));
    fs.writeFileSync(path.join(dir, 'design.md'), f_reqDesign(id, title));
    fs.writeFileSync(path.join(dir, 'test-cases.md'), f_reqTestCases(id, title));
  } else {
    fs.writeFileSync(path.join(dir, 'README.md'), f_bugReadme(id, title, descBody));
    fs.writeFileSync(path.join(dir, 'design.md'), f_bugDesign(id, title));  }

  // REQ-20260910-015：创建并接受——文档全部落盘后再接受，失败回滚删除目录（要么完整 accepted、要么不留）
  if (accept) {
    try {
      st.status = 'accepted';
      st.updatedAt = new Date().toISOString();
      f_pushHistory(st, 'submitted', 'accepted', by || i_actor(), '创建并接受');
      i_writeStatus(dir, st);
    } catch (e) {
      fs.rmSync(dir, { recursive: true, force: true });
      throw e;
    }
    // 与 setStatus 进 accepted 同口径：置「未完善」进批量完善候选（首次接受无 reaccepted 标记）；
    // 索引写失败不阻断状态流转（REQ-20260908-020 同口径）
    try { i_setRefineItemState(dataDir, id, 'unrefined', {}); } catch (error) { console.error(`refine 索引写失败（不阻断）：${error.message}`); } // 索引写失败不阻断创建主流程
  }
  return st;
}

// ---------- 改标题（REQ-20260907-011：仅待接受条目，人工修正登记表述） ----------

// 标题同步：条目文档首行形如 `# [设计 — |测试用例 — ]ID 标题`（createItem 生成）。
// 按 ID 定位首行，把 ID 之后的旧标题替换为新标题；首行不含 ID（用户完全改写过）则跳过不视为错误。
function f_syncDocTitles(dir, id, oldTitle, newTitle) {
  for (const name of i_orderedDocs(dir)) {
    const file = path.join(dir, name);
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
    const lines = text.split('\n');
    const head = lines[0] || '';
    const idx = head.indexOf(id);
    if (!head.startsWith('# ') || idx === -1) continue;
    if (head.slice(idx + id.length).trimStart() !== oldTitle) continue; // 首行标题已被改写，保持原样
    lines[0] = `${head.slice(0, idx + id.length)} ${newTitle}`;
    fs.writeFileSync(file, lines.join('\n'));
  }
}

export function i_renameItem(dataDir, id, { title, by } = {}) {
  const { dir } = i_resolveItemDir(dataDir, id);
  const st = i_readStatus(dir);
  if (st.status !== 'submitted') {
    throw new i_AtbError(
      `${id} 当前状态 ${st.status} 不能改标题（仅待接受可改；` +
      '其余状态请直接编辑条目目录下的 markdown 文档，或另立新单）'
    );
  }
  title = String(title ?? '').trim();
  if (!title) throw new i_AtbError('标题不能为空');
  if ([...title].length > 120) throw new i_AtbError('标题过长（不超过 120 字）');
  if (title === st.title) throw new i_AtbError(`新标题与原标题相同（${st.title}），无需修改`);
  const oldTitle = st.title;
  f_syncDocTitles(dir, id, oldTitle, title);
  st.title = title;
  st.updatedAt = new Date().toISOString();
  f_pushHistory(st, st.status, st.status, by || i_actor(), `标题修改：「${oldTitle}」→「${title}」`);
  i_writeStatus(dir, st);
  return st;
}

// ---------- 编辑标题与描述（REQ-20260908-011：仅待接受条目，标题 + 描述一次改完） ----------

// 描述节口径：需求 README「## 描述」、Bug README「## 现象」（与创建模板同一口径）。
const DESC_HEADING = { requirement: '## 描述', bug: '## 现象' };

// 模板尾节标题（与创建模板同源）：需求描述节后是「## 验收标准」；Bug 现象节后是「## 复现步骤」+「## 期望行为」。
// BUG-20261211-007：说明正文自带二级标题（如「## 复现步骤」）时，按「标题行后第一个二级标题」判定节尾会把
// 说明内部标题误当模板尾节，写回只覆盖半截、旧说明整体残留且每写一次叠一份。这里改为各尾节标题在文件中的
// 最后一次出现、从最后一个尾节向前逐个锚定——说明内部的同名标题都位于模板尾节之前，不会误判；任一尾节
// 缺失（非模板生成的手工 README）回退旧口径「第一个二级标题」，既有行为不变。
const DESC_TAIL_HEADINGS = { requirement: ['## 验收标准'], bug: ['## 复现步骤', '## 期望行为'] };

// 私有：定位描述节的真正节尾——模板尾节首行下标；尾节信息不全返回 -1，由调用方回退旧口径。
function f_descriptionTailEnd(lines, i_start, type) {
  const tails = DESC_TAIL_HEADINGS[type] || [];
  let end = -1;
  for (let k = tails.length - 1; k >= 0; k--) {
    const limit = end === -1 ? lines.length : end;
    let found = -1;
    for (let i = limit - 1; i > i_start; i--) {
      if (lines[i].trim() === tails[k]) { found = i; break; }
    }
    if (found === -1) return -1;
    end = found;
  }
  return end;
}

// 私有：旧行为兜底——标题行后的第一个二级标题行下标；没有则到文件尾。
function f_firstHeadingAfter(lines, i_start) {
  for (let i = i_start + 1; i < lines.length; i++) {
    if (/^##\s/.test(lines[i])) return i;
  }
  return lines.length;
}

// 读取 README 描述节当前原文（去首尾空行）；缺节 / 缺 README 返回 null，由调用方决定预填或报错。
function f_readDescriptionSection(dir, type) {
  const heading = DESC_HEADING[type];
  if (!heading) throw new i_AtbError(`类型 ${type} 没有描述节口径`);
  let text;
  try { text = fs.readFileSync(path.join(dir, 'README.md'), 'utf8'); } catch { return null; }
  const lines = text.split('\n');
  const i_start = lines.findIndex((l) => l.trim() === heading);
  if (i_start === -1) return null;
  const tailEnd = f_descriptionTailEnd(lines, i_start, type);
  const end = tailEnd !== -1 ? tailEnd : f_firstHeadingAfter(lines, i_start);
  return lines.slice(i_start + 1, end).join('\n').replace(/^\n+/, '').replace(/\n+$/, '');
}

// 整节替换 README 描述节：保留节标题行与后续章节，节体替换为新描述（空 → 「（待补充）」占位）。
// 缺节时整体报错不落盘——宁可失败不可写错位置（不做模糊匹配兜底）。
function f_writeDescriptionSection(dir, type, desc) {
  const heading = DESC_HEADING[type];
  const file = path.join(dir, 'README.md');
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  const i_start = lines.findIndex((l) => l.trim() === heading);
  if (i_start === -1) throw new i_AtbError(`README.md 缺少「${heading}」节，无法写回描述（不做模糊写入）`);
  const tailEnd = f_descriptionTailEnd(lines, i_start, type);
  const end = tailEnd !== -1 ? tailEnd : f_firstHeadingAfter(lines, i_start);
  const body = String(desc ?? '').trim() || '（待补充）';
  fs.writeFileSync(file, [...lines.slice(0, i_start + 1), '', body, '', ...lines.slice(end)].join('\n'));
}

// 标题 + 描述一次改完（renameItem 的扩展，renameItem 保留兼容不动）：
// - 仅 submitted 可改（与 renameItem 同口径）；
// - 标题未传或与原标题相同、但描述有变化时照常保存；两者均无变化报「无变化」；
// - 描述唯一真源仍是 README 文档（status.json 不新增字段）；history 一次保存一条留痕。
export function i_editItem(dataDir, id, { title, description, by } = {}) {
  const { dir, type } = i_resolveItemDir(dataDir, id);
  const st = i_readStatus(dir);
  if (st.status !== 'submitted') {
    throw new i_AtbError(
      `${id} 当前状态 ${st.status} 不能编辑（仅待接受可改；` +
      '其余状态请直接编辑条目目录下的 markdown 文档，或另立新单）'
    );
  }
  const hasTitle = title != null;
  const hasDesc = description != null;
  if (!hasTitle && !hasDesc) throw new i_AtbError('标题与描述均无变化，无需保存（至少传一项）');
  // 先全量校验再落盘（原子性）：标题非法时描述不得先写，缺节时标题也不得先写
  let newTitle = null;
  if (hasTitle) {
    newTitle = String(title).trim();
    if (!newTitle) throw new i_AtbError('标题不能为空');
    if ([...newTitle].length > 120) throw new i_AtbError('标题过长（不超过 120 字）');
  }
  let descChanged = false;
  if (hasDesc) {
    const current = f_readDescriptionSection(dir, type);
    if (current == null) {
      throw new i_AtbError(`README.md 缺少「${DESC_HEADING[type]}」节，无法写回描述（不做模糊写入）`);
    }
    descChanged = (String(description).trim() || '（待补充）') !== current;
  }
  const titleChanged = hasTitle && newTitle !== st.title;
  if (!titleChanged && !descChanged) throw new i_AtbError('标题与描述均无变化，无需保存');
  const oldTitle = st.title;
  if (titleChanged) f_syncDocTitles(dir, id, oldTitle, newTitle);
  if (descChanged) f_writeDescriptionSection(dir, type, String(description));
  if (titleChanged) st.title = newTitle;
  st.updatedAt = new Date().toISOString();
  const note = titleChanged && descChanged
    ? `标题 + 描述修改：「${oldTitle}」→「${newTitle}」（README「${DESC_HEADING[type]}」节整体替换）`
    : titleChanged
      ? `标题修改：「${oldTitle}」→「${newTitle}」`
      : `描述修改（README「${DESC_HEADING[type]}」节整体替换）`;
  f_pushHistory(st, st.status, st.status, by || i_actor(), note);
  i_writeStatus(dir, st);
  return st;
}

// ---------- 删除条目（REQ-20260908-003：仅待接受，人工清理误登记） ----------

// 物理删除条目目录（条目文档）与 runtime 状态文件。删除后无处留痕，
// 故无 history 记录；追溯依赖 git 历史（data/ 随代码进版本控制）。
// 单号计数器（runtime/config.json）不回退：单号全局唯一不复用，避免与外部引用错位。
// 删除前依次检查关联工作区和专属测试文件。
// force（REQ-20261216-013）：强制删除——只豁免工作区的三类内容级核对（未提交改动 /
// 未合入独有提交 / 目录无效），状态守卫、下属 Bug 守卫、测试文件未提交预检与 Git 硬故障
// 全部照旧；终端 --force 与看板接口 force 参数同走本选项。
export function i_deleteItem(dataDir, id, { by, force = false, projectRoot = i_projectRootOfBoard(dataDir) } = {}) {
  const { dir, type } = i_resolveItemDir(dataDir, id);
  const st = i_readStatus(dir);
  if (st.status !== 'submitted') {
    throw new i_AtbError(
      `${id} 当前状态 ${st.status} 不能删除（仅待接受可删；` +
      '已进入流程的条目请用驳回 / 新单处理）'
    );
  }
  if (type === 'requirement') {
    const bugs = i_childBugs(dir);
    if (bugs.length) {
      throw new i_AtbError(
        `${id} 还有下属 Bug（${bugs.map((b) => b.id).join('、')}）：` +
        '请先删除这些 Bug 或用 atb move 移动归属，再删除需求'
      );
    }
  }
  const worktreePlan = i_checkWorktreeForDelete({ dataDir, projectRoot, itemId: id, force });
  const plan = i_planItemTestCleanup({ projectRoot, itemId: id, itemDir: dir });
  const conflicts = i_checkTestCleanupConflicts(projectRoot, plan.precheck);
  if (conflicts.length) {
    throw new i_AtbError(
      `未删除 ${id}：以下测试文件有未提交改动，请先处理后重试：${conflicts.join('、')}`
    );
  }
  const worktree = i_cleanupWorktreeForDelete({ dataDir, projectRoot, itemId: id, plan: worktreePlan, force });
  const removal = i_removeOwnedTestFiles({ projectRoot, files: plan.owned });
  if (!removal.ok) {
    const unrestoredNote = removal.unrestored.length
      ? `；本次已删除的文件未能恢复：${removal.unrestored.join('、')}，请人工检查`
      : '';
    throw new i_AtbError(
      `未删除 ${id}：测试文件删除失败：${removal.failed}（${removal.reason}）` +
      `${unrestoredNote}；条目与状态保留，排除故障后可重试`
    );
  }
  const cleanup = { removed: removal.removed, manual: plan.manual };
  fs.rmSync(dir, { recursive: true, force: true });
  // 状态文件已不存在（旧布局随条目目录一并删除）则忽略；其余失败记录不阻断删除主流程
  try { fs.unlinkSync(i_statusFileOfItemDir(dir)); } catch (error) { if (error.code !== 'ENOENT') console.error(`状态文件删除失败（不阻断）：${error.message}`); }
  // BUG-20261218-023：删除成功后关闭该条目仍活动（waiting / confirmed）的挂起确认记录——
  // 已删除条目的卡片不得继续出现在待人工确认列表；历史问题与答复保留可追溯。关闭失败不
  // 回滚删除（原语自身不抛业务错误）；上方任一守卫或清理步骤抛错时不会走到这里，确认原样保留。
  i_closeConfirmOnItemDeleted(dataDir, id, { by: by || i_actor() });
  return { id, title: st.title, type, dir, cleanup, ...(worktree ? { worktree: { path: worktree.path } } : {}) };
}

// ---------- 状态流转 ----------

// BUG-20261210-006 完成入口残留防呆（私有）：看板目录里本条目条目目录的未提交文档（含未
// 跟踪文件）相对仓库根路径清单。判定口径与上报提醒一致（i_strayBoardChangesOf：git status
// --porcelain -uall 只看本条目条目目录）；非 Git 项目或 Git 状态读取失败时无法判定，返回空
// 跳过核对不拦（否则非 Git 项目永远无法完成条目）。
function f_strayBoardResidueOf(dataDir, id) {
  return i_strayBoardChangesOf(i_projectRootOfBoard(dataDir), id);
}

// 私有：残留文件提示片段——列出若干个并给总数（与上报提醒同口径）。
function f_strayResidueNote(strays) {
  return `${strays.slice(0, 5).join('、')}${strays.length > 5 ? ` 等 ${strays.length} 个` : ''}`;
}

export function i_setStatus(dataDir, id, to, { by, note = '', force = false } = {}) {
  // REQ-20261215-003 SPEC-02：已合入是系统专属状态——人工终端与看板状态接口都不能直接置
  // （只有系统在合回落账成功或存量迁移时自动置入）。拦截在最前，状态零变化。
  if (to === 'merged') {
    throw new i_AtbError(
      `${id} 已合入是系统专属状态，不能人工置为已合入：只有系统在合回落账成功或存量迁移时自动置入` +
      '（条目代码合回 dev 那一刻由收口流程写入，无需也不会经过本命令）'
    );
  }
  if (!i_STATES.includes(to)) throw new i_AtbError(`非法状态：${to}（合法值：${i_STATES.join(' | ')}）`);
  const { dir } = i_resolveItemDir(dataDir, id);
  const st = i_readStatus(dir);
  if (st.status === to) return { changed: false, status: st };
  const allowed = f_TRANSITIONS[st.status] || [];
  if (!allowed.includes(to)) {
    // REQ-20261210-012：已完成条目不允许驳回完成（状态机边已移除，对所有调用方一致）——
    // 拦截在落盘前，给出专属指引而非通用非法流转文案；回退走「取消发布」。
    if (st.status === 'done' && to === 'in-progress') {
      throw new i_AtbError(
        `${id} 已完成，不允许驳回完成：已完成条目的代码已合入并随版本发布，状态退回去会与代码账实不符；` +
        '如需回退请在看板已完成条目详情使用「取消发布」（新建回退需求与复制需求承接，原条目保持已完成）'
      );
    }
    // REQ-20261215-003 SPEC-03：已合入没有任何退回边（含置为已完成——那只能由发布流程执行）；
    // 放弃本次合入的唯一通道是「取消合入」。给出专属指引而非通用非法流转文案，状态零变化。
    if (st.status === 'merged') {
      throw new i_AtbError(
        `${id} 已合入 dev，不能退回：已合入条目没有退回边，置为已完成也只能由发布流程在发布成功后自动处理；` +
        '如需放弃本次合入，请用「取消合入」（新提一个回退全部提交的需求单，并新建一个复制原条目内容的需求单）'
      );
    }
    throw new i_AtbError(
      `非法流转：${st.status} → ${to}。` +
      `合法路径 submitted → accepted → planned → in-progress → merged → done；人工可回退：accepted → submitted、planned → accepted（移出计划）、in-progress → planned（退回已计划）、in-progress → accepted（直退已接受/交回分析）。` +
      `其中 accepted / planned / done 只能由人工在 Status Board 或终端执行；merged 由系统在合回落账时自动置入，done 由发布流程在发布成功后自动置入。`
    );
  }
  // REQ-20261210-002 待测试条目不再人工确认完成（决定⑤⑥）：完成改由发布流程在发布成功后自动
  // 处理——按钮隐藏只是拦截的一部分，终端命令（atb status <ID> done，--force 亦不例外：待测试
  // 条目没有可越过的人工完成路径）与看板状态接口在此同口径拦截。拦截在状态落盘之前，被拒时
  // 条目状态、上报标记、认领锁与确认记录零附带变化（与既有状态机防呆同口径）。
  if (st.status === 'in-progress' && to === 'done' && st.agentCompletedAt) {
    throw new i_AtbError(
      `${id} 已上报待测试，不再人工确认完成：` +
      '完成由发布流程在发布成功后自动处理；如有问题请退回重新分析和开发' +
      '（退回已计划 / 退回已接受（交回分析）；已合入条目请用「取消合入」）'
    );
  }
  // BUG-20261210-006 完成入口残留防呆：置为完成之前核对看板目录里本条目条目目录的未提交
  // 文档（含未跟踪文件）——收口提交只带走工作区改动，看板目录里的残留随完成静默变成无人
  // 再提示的遗留（2026-12-10 核对：56 个文件、约 27 个已完成条目）。有残留时拒绝完成，拦截
  // 在状态落盘之前——条目状态、history、认领锁零附带变化，残留文件原样保留。报错点名文件
  // 并给处理指引（先收口提交或人工核对移除，再重试完成）。
  if (st.status === 'in-progress' && to === 'done') {
    const strays = f_strayBoardResidueOf(dataDir, id);
    if (strays.length) {
      throw new i_AtbError(
        `${id} 看板目录里有本条目条目目录的未提交文档，不能确认完成：${f_strayResidueNote(strays)}。` +
        '残留不会被任何收口提交带走，会长期留在看板目录；请先收口提交或人工核对移除后重试完成'
      );
    }
  }
  // REQ-20261210-002 已合入条目禁止退回（决定①）：退回与否以「是否真的合回 dev」为准——存在
  // phase=committed 的合回账本留痕即已合入，退回已计划 / 退回已接受均拒绝并指引「取消合入」
  // （未合入条目的退回路径不受影响，REQ-20261204-005 现状保持）。拦截在状态落盘之前。
  if (st.status === 'in-progress' && (to === 'planned' || to === 'accepted') && f_isItemMerged(dataDir, id)) {
    throw new i_AtbError(
      `${id} 已合入 dev，不能退回：合回的代码已在 dev 上，退回会造成看板状态与 dev 代码账实不符；` +
      '如需放弃本次合入，请用「取消合入」（新提一个回退全部提交的需求单，并新建一个复制原条目内容的需求单）'
    );
  }
  // REQ-20260911-007 确认完成防呆：待人工决策未答完的条目确认完成前显式拦截——
  // 补齐决策并复工，或人工显式 force 越过（终端 --force / 网页二次确认）；
  // 决策已答完（或 force）时随确认完成闭环 hold 记录（closed-done）并刷新 runtime 决策留痕。
  if (st.status === 'in-progress' && to === 'done') {
    const hold = i_activeHoldOf(dataDir, id);
    if (hold) {
      const n = i_unansweredCount(hold);
      const who = by || i_actor();
      if (n > 0 && !force) {
        throw new i_AtbError(
          `${id} 尚有 ${n} 项人工决策未答（待人工决策，${hold.declaredBy || 'worker'} 声明）：` +
          '请先在 Status Board「待人工确认」补齐决策并复工；确要按现状完成请显式越过' +
          `（终端 atb status ${id} done --force；网页端二次确认）`
        );
      }
      const closed = {
        ...hold,
        state: 'closed-done',
        events: [...(hold.events || []), {
          at: new Date().toISOString(),
          kind: 'closed-done',
          by: who,
          note: n > 0 ? `人工显式确认完成（越过 ${n} 项未答决策）` : '决策已补齐，随确认完成闭环',
        }],
      };
      i_saveHoldRecord(dataDir, id, closed);
      i_renderDecisionsDoc(dataDir, id, st.title);
    }
  }
  // REQ-20261204-005 待测试直退已接受（SPEC-08）：只有已上报（待测试）的开发中条目才能人工
  // 直退已接受——未上报条目仍在开发，应走「退回已计划」撤单重排，或由认领会话执行
  // atb return-analysis 交回分析。防呆顺序：先「未上报」拒绝，再 hold / 分析确认拒绝，
  // 保证错误文案可区分。
  if (st.status === 'in-progress' && to === 'accepted' && !st.agentCompletedAt) {
    throw new i_AtbError(
      `${id} 仍在开发中未上报，不能直接退回已接受：` +
      `请走「退回已计划」（atb status ${id} planned）撤单重排，或由认领会话执行 atb return-analysis ${id} --reason 交回分析`
    );
  }
  // REQ-20260927-003 退回已计划防呆：有活跃 hold（待人工决策未闭环）的开发中单不得借新边
  // 绕过决策闭环——请在「待人工确认」补齐决策并复工（复工即回已计划），或作废声明后退回；
  // 不提供 force 越过（复工语义即回已计划，退回无增益；默认口径）。
  // REQ-20261204-005：待测试直退已接受（SPEC-05）同口径拦截（复工后可再退回已接受）。
  if (st.status === 'in-progress' && (to === 'planned' || to === 'accepted')) {
    const hold = i_activeHoldOf(dataDir, id);
    if (hold) {
      const n = i_unansweredCount(hold);
      const resumeHint = to === 'accepted' ? '（复工即回已计划，再退回已接受）' : '（复工即回已计划）';
      throw new i_AtbError(
        `${id} 待人工决策中（${n} 项未答，${hold.declaredBy || 'worker'} 声明）：` +
        `请先在 Status Board「待人工确认」补齐决策并复工${resumeHint}，或作废声明后再退回；不得借退回绕过决策闭环`
      );
    }
  }
  // REQ-20260908-020：完善中的已接受单不可驳回回待接受（CLI 与 UI 双侧同口径，防绕过）
  if (st.status === 'accepted' && to === 'submitted' && i_refineStateOf(dataDir, id) === 'refining') {
    throw new i_AtbError(`${id} 完善中，待本轮 AI 分析结束后再驳回回待接受`);
  }
  // BUG-20261128-004 进入已计划防呆与闭环（CLI 与看板双侧同口径）：条目带「待人工确认」
  // （未作答 / 仅草稿）的分析记录时拒绝进入已计划——先作答确认或作废该记录；「已确认续跑」
  // （confirmed）的分析记录则随进入已计划闭环（closed-done），不再残留待人工确认面板。
  // 拦截在状态落盘之前，被拒绝时条目状态、认领锁与确认记录零附带变化。
  if (to === 'planned' && (st.status === 'accepted' || st.status === 'in-progress')) {
    const confirmRec = i_confirmOf(dataDir, id);
    if (confirmRec && confirmRec.kind === 'analyze') {
      if (confirmRec.state === 'waiting') {
        throw new i_AtbError(
          `${id} 有未作答的分析确认记录（待人工确认分析）：` +
          '请先在 Status Board「待人工确认」作答并确认继续，或作废该记录，再置为已计划'
        );
      }
      i_closeAnalysisConfirmOnPlan(dataDir, id, { by: by || i_actor() });
    }
  }
  // REQ-20261204-005 待测试直退已接受防呆（SPEC-06，CLI 与看板双侧同口径）：条目带「待人工
  // 确认」（未作答）的分析记录时拒绝退回——先作答确认或作废该记录（与进入已计划同口径）；
  // 拦截在状态落盘之前，被拒绝时条目状态、上报标记与确认记录零附带变化。
  if (st.status === 'in-progress' && to === 'accepted') {
    const confirmRec = i_confirmOf(dataDir, id);
    if (confirmRec && confirmRec.kind === 'analyze' && confirmRec.state === 'waiting') {
      throw new i_AtbError(
        `${id} 有未作答的分析确认记录（待人工确认分析）：` +
        '请先在 Status Board「待人工确认」作答并确认继续，或作废该记录，再退回已接受'
      );
    }
  }
  // BUG-20261128-006 退回已计划时作废该条目的「待人工确认提交」挂起：记录转 cancelled（原因与
  // 失败原文保留）、项目实施占用上属于它的提交挂起标记一并解除。放在任何状态落盘之前——作废
  // 落账失败则抛错、退回整体不生效。名下没有等待中的提交挂起时什么都不做（护栏：既有行为不变）。
  // REQ-20261204-005：待测试直退已接受（SPEC-07）同口径作废，避免条目离开开发后还挂着无人
  // 处理的提交确认。
  let cancelledConfirm = null;
  if (st.status === 'in-progress' && (to === 'planned' || to === 'accepted')) {
    cancelledConfirm = f_cancelCommitConfirmOnReturn(dataDir, id, by || i_actor());
  }
  const from = st.status;
  const now = new Date().toISOString();
  st.status = to;
  st.updatedAt = now;
  if (from === 'accepted' && to === 'planned') {
    // 人工置计划（REQ-20260908-010）：排入开发计划，等待开发启动后最旧优先处理
    note = note || '人工置为已计划';
  }
  if (from === 'planned' && to === 'accepted') {
    // 人工移出计划（REQ-20260908-010）：退回已接受。已计划本不该带认领现场（置计划与退回
    // 已计划都会清空），但自动退回（REQ-20261207-001）的前置现场可能带残留认领（认领锁 /
    // owner），这里按退回清理口径统一幂等清理：无认领时全部为空操作，行为对既有「人工移出
    // 计划」无感知变化
    st.owner = null;
    st.agentCompletedAt = null;
    st.lastReport = null;
    i_releaseLock(path.join(dataDir, 'runtime', '.locks', `${id}.lock`));
    f_releaseImplLockForManual(dataDir, id);
    note = note || '人工移出计划，退回已接受';
  }
  if (from === 'accepted' && to === 'submitted') {
    // 人工驳回接受（REQ-20260907-011）：退回待接受；accepted 必然无 owner/认领锁，无需清理
    note = note || '人工驳回接受，退回待接受';
  }
  if (from === 'in-progress' && to === 'done') {
    // 人工确认完成：释放认领锁（BUG-20260903-002），有锁=确有会话在开发中；
    // 手工实施占用同步释放（BUG-20260906-002，幂等：report 已释放则无操作）
    i_releaseLock(path.join(dataDir, 'runtime', '.locks', `${id}.lock`));
    f_releaseImplLockForManual(dataDir, id);
    // BUG-20260916-003：自动关闭该条目名下仍处 blocked 终态的批次 run（账本留痕）；
    // 失败不阻断人工确认完成——batchState 读时口径（条目已 done）仍兜底计数归零。
    try {
      i_cancelBlockedRunsWithItemDone(dataDir, id, { by: by || i_actor() });
    } catch (error) {
      console.error(`blocked 批次关闭留痕失败（不阻断）：${error.message}`); // 账本留痕失败：读时口径兜底（条目已 done），不回滚状态流转
    }
    note = note || '人工确认完成';
  }
  if (from === 'in-progress' && to === 'planned') {
    // 人工退回已计划（REQ-20260927-003）：开发启动后撤单重排——清空认领、删除认领锁、
    // 释放手工实施占用（与待人工决策复工同口径，幂等），单回已计划队列
    // 参与最旧优先调度；agentCompletedAt 一并清除（对齐既有退回重开的清理口径，
    // 避免「Agent 已上报完成」残留在已计划条目上）
    st.owner = null;
    st.agentCompletedAt = null;
    i_releaseLock(path.join(dataDir, 'runtime', '.locks', `${id}.lock`));
    f_releaseImplLockForManual(dataDir, id);
    note = note || '人工退回已计划，撤单重排';
  }
  if (from === 'in-progress' && to === 'accepted') {
    // 人工退回已接受、交回分析（REQ-20261204-005）：待测试条目一步退回重新分析——清理口径
    // 与退回已计划一致（清空认领、删除认领锁、释放手工实施占用，幂等），另清除上报标记与
    // 上次上报摘要（agentCompletedAt / lastReport，与系统按测试结果退回通路同口径）；
    // 「进入已接受」钩子随后统一置完善状态未完善并带再接受标记（SPEC-02）。
    // 工作区停放由调用方在流转成功后完成（CLI / 看板服务端共用通道，见 worktree 层）。
    st.owner = null;
    st.agentCompletedAt = null;
    st.lastReport = null;
    i_releaseLock(path.join(dataDir, 'runtime', '.locks', `${id}.lock`));
    f_releaseImplLockForManual(dataDir, id);
    note = note || '人工退回已接受，交回分析';
  }
  // REQ-20261128-001 源头闸：accepted → planned 时系统先提交条目目录内的文档差异
  //（「doc: 标题 单号」，与创建条目留痕同通道，只收条目目录内文件、不碰目录外任何文件）。
  // 提交失败抛错阻止移入计划：条目保持已接受、文档现场原样（SPEC-03），人工修正后重试；
  // 非 git 项目 / 无差异时直接放行，不产生空提交。必须在状态落盘前执行，保证「提交成功才计划」。
  if (from === 'accepted' && to === 'planned') {
    try {
      i_commitItemDocumentsForPlan({
        projectRoot: i_projectRootOfBoard(dataDir),
        itemId: id,
        itemDir: dir,
        title: st.title,
      });
    } catch (error) {
      throw new i_AtbError(
        `${id} 移入计划被阻止：条目文档未能入库（${error.message}）。` +
        '请修正 Git 问题后重试移入计划；条目保持已接受，待提交文档改动原样保留'
      );
    }
  }
  f_pushHistory(st, from, to, by || i_actor(), note);
  i_writeStatus(dir, st);
  // BUG-20261128-006：提交挂起已随退回作废，且没有别的条目还在等人工确认提交时，
  // 解除该挂起给来源批次设下的暂停——队列恢复派发与认领不需要人工再点一次恢复。
  i_resumeAfterConfirmCancel(dataDir, cancelledConfirm);
  // BUG-20260915-007：例外进入开发（认领受阻例外授权 status → in-progress，及驳回重开）
  // 捕获工作区快照，作为 report 无 run 收口提交的归因基线兜底（已 claim 的同周期保留最早快照）。
  if (to === 'in-progress') {
    try {
      // cycleStart：状态刚流转为 in-progress，属开发周期起点——同刻留存测试基线（BUG-20261124-001）；
      // worktreePath（REQ-20261125-001）：有工作区记录时基线从工作区留存（失效由留存方回落项目根）
      i_captureManualTreeSnapshot({ dataDir, projectRoot: i_projectRootOfBoard(dataDir), itemId: id, owner: by || i_actor(), note: 'status → in-progress（例外授权/驳回重开）', cycleStart: true, worktreePath: i_readWorktree(dataDir, id)?.path || null });
    } catch (error) {
      console.warn('工作区快照失败（不阻断状态流转）', error); // report 收口按缺失快照口径处理
    }
  }
  // REQ-20260908-020：任何单进入 accepted（含驳回后再接受、移出计划回已接受）一律置「未完善」，
  // 直到下一轮批量完善任务处理；三态只落执行账本索引（refine/states.json），不写 status.json。
  if (to === 'accepted') {
    // BUG-20260908-010：「再接受」（此前已有索引记录）时带确定性事件标记 reaccepted——
    // 供批量完善识别「终态回执后被重新接受」的条目重新入队；首次接受无记录不带标记。
    const hadRecord = i_refineStateOf(dataDir, id) != null;
    try { i_setRefineItemState(dataDir, id, 'unrefined', hadRecord ? { reaccepted: true } : {}); } catch (error) { console.error(`refine 索引写失败（不阻断状态流转）：${error.message}`); }
  }
  return { changed: true, status: st };
}

// ---------- 已合入 / 未合入判定（REQ-20261210-002，决定①） ----------

// 已合入 = 存在归属该条目、phase=committed 的合回账本运行记录（runtime/commits/runs/<runId>/run.json，
// 含真实进入 dev 的提交）；未合入 = 已上报但无留痕——尚未合回、合回中、合回失败都算。判定只看
// 合回事实，与「是否上报过」解耦（复用 REQ-20260911-009 自动提交账本的 committedItemIndex 只读索引）。
// 私有：仅本文件状态拦截与取消合入校验使用，外部观察面走 i_attachMergeStates 的 mergeState 字段。
function f_isItemMerged(dataDir, id) {
  return i_committedItemIndex(dataDir).has(id);
}

// REQ-20261215-003：已合入 / 未合入徽标随独立状态上线整体取消——已合入由状态本身表达
//（status=merged），未合入就是开发中；i_attachMergeStates 推算字段与看板徽标渲染一并移除。

// ---------- 取消合入（REQ-20261210-002 决定③，人工专属） ----------

// 私有：取消合入原因固定三项（README 决定③，选项固定、默认不选）；服务端校验用，看板弹窗
// 选项文案与清单保持一致（UI 侧为展示文案，各自独立维护）。
const f_CANCEL_MERGE_REASONS = ['需求不合理', '实现不合理', '质量不过关'];

// 私有：条目标题上限（与 i_createItem 一致的 120 字）；拼接超限时从尾部截断，不另抛错
function f_capItemTitle(text) {
  const chars = [...String(text || '')];
  return chars.length > 120 ? chars.slice(0, 120).join('') : String(text);
}

// 私有：「取消合入 / 取消发布」共用的两单创建（REQ-20261210-002 决定③ 与 REQ-20261210-012
// 取消发布同构产物）——① 回退单：回退原条目进入 dev 的全部提交，写明原条目编号与所选原因；
// ② 复制单：复制原条目的内容（标题与描述），并写清楚回退原因。两个新条目都是待接受（submitted）
// 需求单；原条目本身不改动（不退回、不置完成、不删账本）。kind 决定措辞：merge = 已合入待测试
// 条目的「取消合入」，publish = 已完成条目的「取消发布」。
function f_createCancelPair(dataDir, id, dir, type, st, { reason, by, kind }) {
  const isPublish = kind === 'publish';
  const actionLabel = isPublish ? '取消发布' : '取消合入';
  const scopeText = isPublish ? '已发布' : '合回 dev';
  const sourceState = isPublish ? '已完成' : '已合入';
  // 回退单标题：最低要求是含原条目编号（REQ-20261210-012 SC-4）。取消发布不带原标题后缀，
  // 使「标题含原条目标题」成为复制单的确定性识别特征（回退单与复制单不靠内容顺序区分）；
  // 取消合入沿用 REQ-20261210-002 已确认的标题形态不动。
  const revertTitle = isPublish
    ? `回退 ${id} 的发布改动`
    : `回退 ${id} 的开发改动：${st.title}`;
  const merged = i_committedItemIndex(dataDir).get(id);
  const commitLines = ((merged && merged.commits) || []).map((h) => `- ${h}`).join('\n');
  const who = by || i_actor();
  const revert = i_createItem(dataDir, {
    type: 'requirement',
    title: f_capItemTitle(revertTitle),
    description: [
      `本单用于回退原条目${scopeText}的全部提交（${actionLabel}）。回退前请先评估是否涉及其他条目的代码调整；`,
      '回退不能在 AI 分析或开发任务实施中进行，由人工执行。',
      `原条目：${id}「${st.title}」（${sourceState}）。`,
      `${actionLabel}原因：${reason}。`,
      `原条目${scopeText}的提交：`,
      commitLines || '-（合回账本未记录提交号，请按 dev 历史中的单号定位后回退）',
    ].join('\n'),
    by: who,
  });
  const originalDescription = f_readDescriptionSection(dir, type);
  const copy = i_createItem(dataDir, {
    type: 'requirement',
    title: f_capItemTitle(st.title),
    description: [
      `本单由已${actionLabel}的原条目「${st.title}」复制重建，用于重新登记与分析。`,
      `回退原因：${reason}。`,
      '',
      '—— 以下为原条目描述 ——',
      originalDescription == null || !String(originalDescription).trim() ? '（原条目描述缺失）' : String(originalDescription),
    ].join('\n'),
    by: who,
  });
  return {
    source: { id, title: st.title },
    reason,
    revert: { id: revert.id, title: revert.title },
    copy: { id: copy.id, title: copy.title },
  };
}

// 取消合入：已合入条目放弃本次合入的唯一通道（决定③两件事，产物见 f_createCancelPair）。
// REQ-20261215-003：已合入是独立状态（merged），入口按状态判定；迁移期兼容旧推算形态
//（开发中 + 已上报 + 合回落账记录，启动迁移未及处理的瞬间）。
// 校验失败（非已合入 / 原因不合法）整单拒绝、不创建任何条目。
export function i_cancelMerge(dataDir, id, { reason, by } = {}) {
  const { dir, type } = i_resolveItemDir(dataDir, id);
  const st = i_readStatus(dir);
  const legacyMergedShape = st.status === 'in-progress' && st.agentCompletedAt && f_isItemMerged(dataDir, id);
  if (st.status !== 'merged' && !legacyMergedShape) {
    throw new i_AtbError(`${id} 不是已合入条目（当前 ${st.status || '未知'}），没有「取消合入」入口；未合入条目请直接退回重新分析和开发`);
  }
  if (!f_isItemMerged(dataDir, id)) {
    throw new i_AtbError(`${id} 尚未合回 dev（无合回成功留痕），无需取消合入；未合入条目请直接退回重新分析和开发`);
  }
  if (!f_CANCEL_MERGE_REASONS.includes(reason)) {
    throw new i_AtbError(`取消合入原因必须是固定三项之一（${f_CANCEL_MERGE_REASONS.join(' / ')}），得到：${reason || '空'}`);
  }
  return f_createCancelPair(dataDir, id, dir, type, st, { reason, by, kind: 'merge' });
}

// 取消发布（REQ-20261210-012）：已完成条目回退的唯一通道，产物与取消合入同构（回退单 + 复制单，
// 经 f_createCancelPair 复用）。已完成条目的代码已合入并随版本发布，状态不再提供驳回完成的退回边，
// 回退由两条新单按正常流程承接，原条目保持已完成不变。校验失败（非已完成 / 原因不合法）整单拒绝、
// 不创建任何条目；是否确有已发布版本随已完成的产生口径（REQ-20261210-003 发布成功自动完成）为准，
// 存量人工确认完成的已完成条目同样提供本入口，不做发布账本校验。
export function i_cancelPublish(dataDir, id, { reason, by } = {}) {
  const { dir, type } = i_resolveItemDir(dataDir, id);
  const st = i_readStatus(dir);
  if (st.status !== 'done') {
    throw new i_AtbError(`${id} 不是已完成条目，没有「取消发布」入口；待测试条目请用「取消合入」，未合入条目请直接退回`);
  }
  if (!f_CANCEL_MERGE_REASONS.includes(reason)) {
    throw new i_AtbError(`取消发布原因必须是固定三项之一（${f_CANCEL_MERGE_REASONS.join(' / ')}），得到：${reason || '空'}`);
  }
  return f_createCancelPair(dataDir, id, dir, type, st, { reason, by, kind: 'publish' });
}

function f_acquireLockOrOwned(lockPath, staleMs, owner) {
  // 获取锁；若锁已被同一 owner 持有则视为幂等成功
  try {
    i_acquireLock(lockPath, staleMs, { owner, at: new Date().toISOString() });
  } catch (e) {
    let holder = null;
    try { holder = JSON.parse(fs.readFileSync(lockPath, 'utf8')); } catch { holder = null; } // 锁文件读取失败（并发释放或损坏）：按无持有者处理，沿用原锁占用错误上抛
    if (holder && holder.owner === owner) return;
    throw e;
  }
}

// REQ-20261214-016：开发启动（首认与续认共用）先把看板条目目录的未提交文档提交到认领来源
// 分支，再装配工作区——与人工移入计划闸、分析领取（refine next）共用同一落盘通道
// i_commitItemDocumentsForPlan（pathspec 限定条目目录、主题「doc: 标题 单号」、无差异跳过、
// 非 git 项目跳过）。提交失败抛错阻止本轮启动（SPEC-03）：调用方回滚本次占用并让整个认领
// 失败——条目保持原状态、待提交文档原样保留、不建工作区，修正 Git 问题后重新认领即可。
function f_commitItemDocsForClaim(dataDir, id, dir, title) {
  try {
    i_commitItemDocumentsForPlan({ projectRoot: i_projectRootOfBoard(dataDir), itemId: id, itemDir: dir, title });
  } catch (e) {
    throw new i_AtbError(
      `${id} 开发启动被阻止：条目文档未能入库（${e.message}）。` +
      '请修正 Git 问题后重新认领；条目保持原状态，待提交文档改动原样保留'
    );
  }
}

export function i_claim(dataDir, id, owner) {
  owner = owner || i_actor();
  const { dir } = i_resolveItemDir(dataDir, id);
  const st = i_readStatus(dir);
  if (st.status === 'submitted') {
    throw new i_AtbError(`${id} 尚未被人工接受，不能认领（请让用户在 Status Board 上点「接受」）`);
  }
  if (st.status === 'done') throw new i_AtbError(`${id} 已完成，无需认领`);
  // REQ-20261215-003 SPEC-13：已合入条目不能认领——代码已合回 dev，只等随版本发布；
  // 重新开发需先由人工「取消合入」（新建回退单与复制单承接）。
  if (st.status === 'merged') {
    throw new i_AtbError(`${id} 已合入（条目已合入 dev），不能认领：代码已合回 dev，等待随版本发布；` +
      '如需放弃本次合入重新开发，请由人工在看板使用「取消合入」');
  }
  // REQ-20260911-007 认领防呆：待人工决策（holding）期间任何 owner（含原 owner 续认）一律拒绝，
  // 指向待确认原因——不得静默产生第二实施者，也不得绕过人工决策继续开发。
  const hold = i_activeHoldOf(dataDir, id);
  if (hold) {
    const n = i_unansweredCount(hold);
    throw new i_AtbError(
      `${id} 待人工决策（${n} 项未答，${hold.declaredBy || 'worker'} 于 ${String(hold.declaredAt || '').slice(0, 10)} 声明${hold.reason ? `：${hold.reason}` : ''}）：` +
      '请在 Status Board「待人工确认」（或 atb hold list）补齐决策并复工后再实施'
    );
  }
  // REQ-20260914-001 挂起防呆（REQ-20261129-001 收窄到条目自身）：「待人工确认提交」只挂起该
  // 条目的收口，不再暂停整个项目——其他条目照常可认领；本条目在确认闭环前不得再次认领
  //（不绕过人工确认继续往同一现场叠加改动），确认并继续后从收口环节恢复。
  const confirmWaiting = i_confirmOf(dataDir, id);
  if (confirmWaiting && confirmWaiting.kind === 'develop' && confirmWaiting.state === 'waiting') {
    throw new i_AtbError(
      `${id} 待人工确认提交（${confirmWaiting.reason || '自动提交不完整'}），` +
      `确认完成前不能再次认领 ${id}；请到 Status Board 任务页「待人工确认」核对差异并确认后继续。其他条目不受影响`
    );
  }
  // 条目级冲突先行：异 owner 续认同一条目 → 提示指向条目本身
  if ((st.status === 'pending-alignment' || st.status === 'in-progress') && st.owner && st.owner !== owner) {
    throw new i_AtbError(`${id} 已被 ${st.owner} 认领；请用 atb list 另选任务`);
  }
  // 项目实施互斥（REQ-20260906-002）：批次/Codex 派发/他人手工正在实施时拒绝认领（锁属主本人放行）
  f_assertNoImplConflict(dataDir, owner, id);
  const now = new Date().toISOString();
  if (st.status === 'accepted' || st.status === 'planned') {
    // 认领即实施（REQ-20260903-001 单阶段回退）；planned 与 accepted 同等对待
    // （REQ-20260908-010：调度器从已计划队列取单，认领即进入开发中）；
    // 手工/普通认领同样占用项目实施互斥（BUG-20260906-002），其余实施入口一律阻塞
    f_acquireImplLockForClaim(dataDir, id, owner, now);
    let worktree = null;
    try {
      i_acquireLock(path.join(dataDir, 'runtime', '.locks', `${id}.lock`), CLAIM_LOCK_STALE_MS, { owner, at: now });
      // REQ-20261214-016：先落盘看板条目文档（SPEC-01），再从含最新文档的 dev 创建工作区
      //（SPEC-02）；失败由下方 catch 回滚刚拿到的锁并让整个认领失败（SPEC-03）。
      f_commitItemDocsForClaim(dataDir, id, dir, st.title);
      // REQ-20261125-005：认领即确保独立工作区（git 项目创建/复用并同步 dev）。创建失败
      // 整个认领失败并回滚刚拿到的锁——认领成功而工作区没建成，会让改动又落回看板目录。
      // 非 git 项目返回 null，沿用现状。
      worktree = i_ensureWorktreeForClaim({ dataDir, projectRoot: i_projectRootOfBoard(dataDir), itemId: id });
    } catch (e) {
      f_releaseImplLockForManual(dataDir, id); // 工作区失败：回滚实施互斥与认领锁，不留半套占用
      i_releaseLock(path.join(dataDir, 'runtime', '.locks', `${id}.lock`));
      throw e;
    }
    const from = st.status;
    st.status = 'in-progress';
    st.owner = owner;
    st.updatedAt = now;
    f_pushHistory(st, from, 'in-progress', owner, `认领（${owner}）`);
    i_writeStatus(dir, st);
    // BUG-20260915-007：认领即拍工作区快照（与批量预留 nextItem 同构）——report 无 run
    // 收口提交以此为归因基线。快照失败不阻断认领（收口按缺失快照口径处理）。
    // worktreePath（REQ-20261125-001）：测试基线从工作区留存——确认用例与开发改动都在工作区。
    try {
      i_captureManualTreeSnapshot({ dataDir, projectRoot: i_projectRootOfBoard(dataDir), itemId: id, owner, cycleStart: true, worktreePath: worktree?.path || null, baselineSync: worktree?.baselineSync });
    } catch (error) {
      console.warn('工作区快照失败（不阻断认领）', error); // report 收口按缺失快照口径处理
    }
    st.worktree = worktree ? { path: worktree.path, state: worktree.state } : null;
    return st;
  }
  if (st.status === 'pending-alignment' || st.status === 'in-progress') {
    // 存量待对齐/in-progress 续认：同 owner 放行（补锁），异 owner 已被上方条目级检查拒绝
    f_acquireImplLockForClaim(dataDir, id, owner, now);
    f_acquireLockOrOwned(path.join(dataDir, 'runtime', '.locks', `${id}.lock`), CLAIM_LOCK_STALE_MS, owner);
    // REQ-20261125-005：续接同样复用（或补建）工作区；失败回滚本次占用并让认领失败
    try {
      // REQ-20261214-016：续认同属开发启动，落盘口径与首认一致——先把看板条目文档提交
      // 入库，再复用 / 同步工作区（SPEC-01/02）；失败回滚本次占用并让认领失败（SPEC-03）。
      f_commitItemDocsForClaim(dataDir, id, dir, st.title);
      i_ensureWorktreeForClaim({ dataDir, projectRoot: i_projectRootOfBoard(dataDir), itemId: id });
    } catch (e) {
      f_releaseImplLockForManual(dataDir, id);
      i_releaseLock(path.join(dataDir, 'runtime', '.locks', `${id}.lock`));
      throw e;
    }
    if (!st.owner) st.owner = owner;
    i_writeStatus(dir, st);
    // 续认同属同一认领周期：captureManualTreeSnapshot 幂等保留最早快照（上一周期已收口则刷新）
    try {
      i_captureManualTreeSnapshot({ dataDir, projectRoot: i_projectRootOfBoard(dataDir), itemId: id, owner, note: '续认（同周期保留原快照）' });
    } catch (error) {
      console.warn('工作区快照失败（不阻断续认）', error); // 收口按缺失快照口径处理
    }
    st.worktree = null; // 续认的工作区信息以 atb show 的 worktree 字段为准
    return st;
  }
  throw new i_AtbError(`${id} 当前状态 ${st.status} 不能认领`);
}

// REQ-20260911-007 待人工决策复工专用通路：in-progress → planned。
// REQ-20260927-003 起该边同时进通用 TRANSITIONS 供人工退回已计划（撤单重排），但 setStatus
// 对活跃 hold 一律拦截——本通路仍由 hold-store 校验决策齐备后调用，决策闭环口径不回归。
// 与 done → in-progress 驳回同口径清理：owner 清空、认领锁删除、手工实施占用释放；history 留痕。
export function i_resumeItemToPlanned(dataDir, id, { by, note = '' } = {}) {
  const { dir } = i_resolveItemDir(dataDir, id);
  const st = i_readStatus(dir);
  if (st.status !== 'in-progress') {
    throw new i_AtbError(
      `${id} 状态已变化（当前 ${st.status}），不能按原声明复工；` +
      '请核对当前状态后人工处理（如已完成则确认完成，仍需开发请按状态机流转）'
    );
  }
  // BUG-20261128-004 复工不得绕过未作答拦截：条目带「待人工确认」分析记录时，复工（回已计划）
  // 与人工置为已计划同口径拒绝——先作答确认或作废该记录；拦截在任何落盘之前，零附带变化。
  const confirmRec = i_confirmOf(dataDir, id);
  if (confirmRec && confirmRec.kind === 'analyze' && confirmRec.state === 'waiting') {
    throw new i_AtbError(
      `${id} 有未作答的分析确认记录（待人工确认分析）：` +
      '请先在 Status Board「待人工确认」作答并确认继续，或作废该记录，再复工回已计划'
    );
  }
  // BUG-20261128-006：复工回已计划与人工退回同口径——名下有等待中的提交挂起先作废（落账失败
  // 则抛错，此时尚未写任何状态），否则条目回了已计划、挂起还在，整个项目的队列继续被卡住。
  const cancelledConfirm = f_cancelCommitConfirmOnReturn(dataDir, id, by || i_actor());
  const from = st.status;
  const now = new Date().toISOString();
  st.status = 'planned';
  st.owner = null;
  st.updatedAt = now;
  f_pushHistory(st, from, 'planned', by || i_actor(), note || '待人工决策复工（人工补齐决策，回已计划队列）');
  i_writeStatus(dir, st);
  i_releaseLock(path.join(dataDir, 'runtime', '.locks', `${id}.lock`));
  f_releaseImplLockForManual(dataDir, id);
  // BUG-20261128-004：复工回到已计划时，「已确认续跑」的分析记录随进入已计划闭环
  //（幂等：非 confirmed 记录不写任何东西）
  i_closeAnalysisConfirmOnPlan(dataDir, id, { by: by || i_actor() });
  // BUG-20261128-006：提交挂起随复工作废后，解除来源批次的挂起暂停（无其他等待中的挂起时）
  i_resumeAfterConfirmCancel(dataDir, cancelledConfirm);
  return st;
}

// 系统专用通路：已上报待测试（in-progress 且带完成标记）→ planned。由系统在合回后需要把条目
// 送回已计划时调用（如任务面板强制收尾经 f_forceCloseoutItemToPlanned 复用）——与
// i_resumeItemToPlanned 同一种做法：不经通用 setStatus 的 Agent 入口，Agent 仍不能把条目置为已计划
// （atb status <ID> planned 的守卫拦截不变）。前置：条目必须是「待测试」（in-progress 且带上报标记）；
// 待人工决策中、带未作答分析确认记录时拒绝（与人工退回已计划同口径，不得借退回绕过决策闭环）。
// 清理与人工退回同口径：owner 清空、完成标记与测试报告标记清除、认领锁删除、手工实施占用释放、
// history 留痕（by 记调用方给定的 system）。
function f_returnReportedItemToPlanned(dataDir, id, { by = 'system', note = '' } = {}) {
  const { dir } = i_resolveItemDir(dataDir, id);
  const st = i_readStatus(dir);
  if (st.status !== 'in-progress' || !st.agentCompletedAt) {
    throw new i_AtbError(`${id} 不是待测试的条目（当前 ${st.status || '未知'}），不能按系统通路退回已计划`);
  }
  const hold = i_activeHoldOf(dataDir, id);
  if (hold) {
    const n = i_unansweredCount(hold);
    throw new i_AtbError(
      `${id} 待人工决策中（${n} 项未答，${hold.declaredBy || 'worker'} 声明）：` +
      '请先在 Status Board「待人工确认」补齐决策并复工，不得借系统退回绕过决策闭环'
    );
  }
  const confirmRec = i_confirmOf(dataDir, id);
  if (confirmRec && confirmRec.kind === 'analyze' && confirmRec.state === 'waiting') {
    throw new i_AtbError(
      `${id} 有未作答的分析确认记录（待人工确认分析）：` +
      '请先在 Status Board「待人工确认」作答并确认继续，或作废该记录，再退回已计划'
    );
  }
  const cancelledConfirm = f_cancelCommitConfirmOnReturn(dataDir, id, by);
  const from = st.status;
  const now = new Date().toISOString();
  st.status = 'planned';
  st.owner = null;
  st.agentCompletedAt = null;
  st.lastReport = null;
  st.updatedAt = now;
  f_pushHistory(st, from, 'planned', by, note || '系统退回已计划');
  i_writeStatus(dir, st);
  i_releaseLock(path.join(dataDir, 'runtime', '.locks', `${id}.lock`));
  f_releaseImplLockForManual(dataDir, id);
  i_closeAnalysisConfirmOnPlan(dataDir, id, { by });
  i_resumeAfterConfirmCancel(dataDir, cancelledConfirm);
  return st;
}

// REQ-20261210-003 发布成功自动完成专用通路，REQ-20261215-003 起前置改为已合入：merged → done。
// 发布动作把版本计划置为已发布（main / dev 均推送成功）之后由系统调用——通用 setStatus 对
// 「置为 done」整体拦截（条目完成只随发布成功自动处理），本通路是该拦截的配套系统出口：
// 不经 Agent 与人工入口，atb status <ID> done 的守卫拦截不变。清理同口径：释放认领锁、
// 释放手工实施占用、关闭 blocked 批次（留痕失败不阻断）；history 留痕注明由发布自动完成。
// 前置：条目必须是已合入（merged）；存在活跃 hold（待人工决策未闭环）时拒绝——调用方按
// 保守口径跳过该条目并留痕，不阻塞发布。
export function i_completeItemOnRelease(dataDir, id, { by = 'release', note = '' } = {}) {
  const { dir } = i_resolveItemDir(dataDir, id);
  const st = i_readStatus(dir);
  if (st.status !== 'merged') {
    throw new i_AtbError(`${id} 不是已合入条目（当前 ${st.status || '未知'}），不随发布自动完成`);
  }
  const hold = i_activeHoldOf(dataDir, id);
  if (hold) {
    const n = i_unansweredCount(hold);
    throw new i_AtbError(
      `${id} 待人工决策未闭环（${n} 项未答，${hold.declaredBy || 'worker'} 声明）：` +
      '发布自动完成按保守口径跳过，请先在 Status Board「待人工确认」处理该决策'
    );
  }
  // BUG-20261210-006 完成入口残留防呆（发布自动完成与人工确认同口径）：看板目录里本条目
  // 条目目录有未提交文档（含未跟踪文件）时抛错——调用方（发布自动完成）按保守口径只跳过
  // 本条目并把报错原文留痕进 autoDone.skipped（点名残留文件），不阻塞发布、不回退已发布。
  // 判定与跳过口径同 f_strayBoardResidueOf：非 Git 项目或 Git 状态读取失败时返回空不拦。
  // 句尾指引指发布页「补做完成」（BUG-20261221-005）：这句原文会作为跳过原因落进
  // autoDone.skipped 与发布页跳过面板，必须与实际入口相符——补做入口在发布页，发布运行
  // 成功后「重试完成」的路径已不存在。i_setStatus 人工完成路径的同类文案不动：那条路径
  // 的「重试完成」仍然真实存在。
  const strays = f_strayBoardResidueOf(dataDir, id);
  if (strays.length) {
    throw new i_AtbError(
      `${id} 看板目录里有本条目条目目录的未提交文档：${f_strayResidueNote(strays)}。` +
      '残留不会随完成提交带走，发布自动完成按保守口径跳过；请先收口提交或人工核对移除，再在发布页点「补做完成」'
    );
  }
  const from = st.status;
  st.status = 'done';
  st.updatedAt = new Date().toISOString();
  f_pushHistory(st, from, 'done', by, note || '发布成功自动完成');
  i_writeStatus(dir, st);
  i_releaseLock(path.join(dataDir, 'runtime', '.locks', `${id}.lock`));
  f_releaseImplLockForManual(dataDir, id);
  try {
    i_cancelBlockedRunsWithItemDone(dataDir, id, { by });
  } catch (error) {
    console.error(`blocked 批次关闭留痕失败（不阻断）：${error.message}`); // 账本留痕失败：读时口径兜底（条目已 done），不回滚状态流转
  }
  return st;
}

// 私有：任务面板强制收尾时把条目送回已计划（REQ-20261206-001，经注册交给 batch 调用）。
// 已上报的条目走 f_returnReportedItemToPlanned（同时清除上报标记），其余走 i_resumeItemToPlanned；
// 两条都是现成的系统专用通路：清空认领者、删除认领锁、history 留痕，不改 Agent 可用的流转表。
function f_forceCloseoutItemToPlanned(dataDir, id, { by, note = '' } = {}) {
  const st = i_readStatus(i_resolveItemDir(dataDir, id).dir);
  return st.agentCompletedAt
    ? f_returnReportedItemToPlanned(dataDir, id, { by, note })
    : i_resumeItemToPlanned(dataDir, id, { by, note });
}

// REQ-20261125-005 交回分析专用通路：开发中 → 已接受。开发子代理怀疑已确认的用例本身
// 写错时退回本单重新分析——系统自动：停放工作区（调用方在 worktree 层完成）、释放认领锁
// 与实施占用、条目退回「已接受」、完善状态置「未完善」重新排进分析队列。与
// i_resumeItemToPlanned 同一种做法：不经通用 setStatus 流转表，Agent 仍不能把条目置为
// 已接受（atb status <ID> accepted 的守卫拦截不变）。
export function i_returnItemToAnalysis(dataDir, id, { by = null, reason = '' } = {}) {
  const { dir } = i_resolveItemDir(dataDir, id);
  const st = i_readStatus(dir);
  if (st.status === 'merged') {
    // REQ-20261215-003 SPEC-13：已合入条目不能交回分析——代码已合回 dev，放弃合入走「取消合入」。
    throw new i_AtbError(`${id} 已合入（条目已合入 dev），不能交回分析：` +
      '如需放弃本次合入重新登记，请由人工在看板使用「取消合入」');
  }
  if (st.status !== 'in-progress') {
    throw new i_AtbError(`${id} 不是开发中的条目（当前 ${st.status || '未知'}），不能交回分析`);
  }
  const clean = String(reason || '').trim();
  if (!clean) throw new i_AtbError('交回分析必须说明原因：怀疑哪个用例、为什么（--reason 必填，≤200 字）');
  if ([...clean].length > 200) throw new i_AtbError('交回分析的原因超过 200 字，请精简为短摘要');
  // BUG-20261217-010：交回分析也是「条目离开开发」的一条通路（REQ-20261125-005 专用边），与人工
  // 退回已计划同口径——名下有等待中的「待人工确认提交」挂起时先随交回分析作废（落账失败则抛错，
  // 此时尚未写任何状态，交回分析整体不生效），否则条目回了已接受、挂起还在，重新排队后被认领守卫
  // 与派发守卫双重拦截，只能人工到看板「解除挂起」才能继续。作废幂等：已作废 / 已闭环的记录不会被
  // 重新打开；名下无等待中的提交挂起时什么都不做（既有行为不变）。
  const cancelledConfirm = f_cancelCommitConfirmOnReturn(dataDir, id, by || i_actor(), {
    action: '交回分析',
    note: '随交回分析作废：条目退回重新分析，提交挂起不再阻塞队列',
  });
  const from = st.status;
  const now = new Date().toISOString();
  st.status = 'accepted';
  st.owner = null;
  st.agentCompletedAt = null;
  st.updatedAt = now;
  f_pushHistory(st, from, 'accepted', by || i_actor(), `交回分析：${clean}`);
  i_writeStatus(dir, st);
  i_releaseLock(path.join(dataDir, 'runtime', '.locks', `${id}.lock`));
  f_releaseImplLockForManual(dataDir, id);
  // BUG-20261217-010：挂起随交回分析作废后，解除它给来源批次设下的暂停（项目内没有其他等待中的
  // 提交挂起时）——队列恢复派发与认领不依赖人工再点一次恢复，与人工退回 / 复工通路同构。
  i_resumeAfterConfirmCancel(dataDir, cancelledConfirm);
  // 与其他「进入已接受」流转同口径：完善状态置未完善并重新排进分析队列（不写 status.json）
  const hadRecord = i_refineStateOf(dataDir, id) != null;
  try { i_setRefineItemState(dataDir, id, 'unrefined', hadRecord ? { reaccepted: true } : {}); } catch (error) { console.error(`refine 索引写失败（不阻断交回分析）：${error.message}`); }
  return st;
}

// BUG-20261129-006：上报不再记入 Agent 自报的覆盖率——系统不测量、不核对，自报数字（常见的是
// 未测量时顺手填的 0）会被当成实测值展示。覆盖率只认「代码检视」页实际跑出来的报告；
// lastReport.coverage 固定写 null（保留键，旧读取方按 null 判断）。
export function i_report(dataDir, id, { framework = '', summary = '', by, run = null } = {}) {
  const { dir } = i_resolveItemDir(dataDir, id);
  const st = i_readStatus(dir);
  if (st.status === 'merged') {
    // REQ-20261215-003 SPEC-13：已合入条目不能上报——代码已合回 dev，上报只发生在开发中条目。
    throw new i_AtbError(`${id} 已合入（条目已合入 dev），不能上报：代码已合回 dev，等待随版本发布；` +
      '如需放弃本次合入重新开发，请由人工在看板使用「取消合入」');
  }
  if (st.status !== 'in-progress') {
    throw new i_AtbError(`只有 in-progress 的条目才能上报测试报告（${id} 当前是 ${st.status}）`);
  }
  by = by || i_actor();
  // 运行关联（REQ-20260906-002）：批量执行的 report 带 --run 记录 runId，供回执核对排除旧报告重放；
  // 不带 run 的旧调用保持兼容（runId 为 null）。
  const runId = run && run.runId ? String(run.runId) : null;
  const now = new Date().toISOString();
  const md = `# 测试报告 — ${id} ${st.title}

- 时间：${now}
- 执行者：${by}
- 测试框架：${framework || '未填写'}

## 总结

${summary || '（未填写）'}

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）
`;
  // REQ-20261125-005：工作区条目的上报先同步目标分支（SPEC-07）——同步冲突在此抛出，上报
  // 整体不生效（不写报告、不改状态、认领锁原样保留）；报告写进工作区里的条目目录，
  // 合回时随 doc 组入库。没有工作区（非 git / 旧认领 / 已合回）保持看板目录落点。
  const projectRoot = i_projectRootOfBoard(dataDir);
  const worktree = i_readWorktree(dataDir, id);
  if (worktree?.cleanup) throw new i_AtbError('条目已合回，请使用重试清理入口');
  if (worktree) {
    // REQ-20261128-001 SPEC-02：同步前先收编现场——工作区未提交改动按停放待遇提交为
    // 现场保存提交（临时提交不进来源分支历史，合回时软重置后按 doc/test/业务重提），
    // 同步时 Git 里的工作区版本已包含全部现场（BUG-20261125-004 场景）。保存失败不阻断：
    // 继续既有同步，冲突照旧抛错升级人工，未提交改动仍由合回分组提交兜底。
    const scene = i_saveWorktreeScene({ dataDir, projectRoot, itemId: id });
    if (!scene.ok && scene.error) {
      console.warn(`工作区现场保存失败（继续同步，冲突与合回仍按既有口径处理）：${scene.error}`);
    }
    i_syncWorktreeToDev(projectRoot, worktree);
    const wtItemDir = i_worktreeItemDirOf(projectRoot, worktree.path, dir);
    fs.mkdirSync(wtItemDir, { recursive: true });
    fs.writeFileSync(path.join(wtItemDir, 'test-report.md'), md);
  } else {
    fs.writeFileSync(path.join(dir, 'test-report.md'), md);
  }
  st.lastReport = { at: now, coverage: null, framework: framework || '', summary: summary || '', runId };
  st.agentCompletedAt = now;
  st.updatedAt = now;
  f_pushHistory(st, st.status, st.status, by, `上报测试报告，待人工确认完成`);
  i_writeStatus(dir, st);
  // 上报即停止开发：释放认领锁（BUG-20260903-002）。条目仍为 in-progress（待人工确认），
  // 原认领者可随时 claim 续认补锁继续开发；guard 的「有锁=在开发中」放行条件因此重新收紧。
  i_releaseLock(path.join(dataDir, 'runtime', '.locks', `${id}.lock`));
  // 手工实施占用一并释放（BUG-20260906-002）：上报后其余实施入口恢复；
  // 批次（kind=batch）/Codex（kind=codex）占用由各自回执收尾释放，此处不动。
  f_releaseImplLockForManual(dataDir, id);
  return st;
}

// ---------- 认领锁维护（BUG-20260903-002） ----------

// 认领锁生命周期：claim 创建 → report（待人工确认）/ 确认完成（→done）/ 驳回（done→in-progress）即释放。
// 旧版本只驳回才释放，曾积累大量残留锁架空守卫；pruneLocks 一次性清理：
// 仅保留「条目 in-progress 且锁未过期」的认领锁；config.lock 按新鲜度处理；其余（不在办、孤儿、过期）删除。
export function i_pruneLocks(dataDir, { apply = true } = {}) {
  const locksDir = path.join(dataDir, 'runtime', '.locks');
  const kept = [];
  const removed = [];
  const skipped = [];
  if (!fs.existsSync(locksDir)) return { kept, removed, skipped };
  const now = Date.now();
  for (const name of fs.readdirSync(locksDir).sort()) {
    if (!name.endsWith('.lock')) continue;
    const file = path.join(locksDir, name);
    const base = name.slice(0, -'.lock'.length);
    if (base === 'config') {
      // 计数器互斥锁（30s 过期）：新鲜说明可能有进程正在占用，保留
      let ageMs = Infinity;
      try { ageMs = now - fs.statSync(file).mtimeMs; } catch { ageMs = Infinity; } // stat 失败（锁文件刚被并发删除等）：按已过期处理走清理分支
      if (ageMs > CONFIG_LOCK_STALE_MS) {
        if (apply) { try { fs.unlinkSync(file); } catch (error) { console.warn(`清理过期 config.lock 失败（忽略）：${error.message}`); } }
        removed.push({ name, reason: 'config.lock 已过期（>30s）' });
      } else {
        kept.push({ name });
      }
      continue;
    }
    if (!i_ID_RE.test(base)) {
      skipped.push(name);
      continue;
    }
    let keep = false;
    let reason = '';
    try {
      const { dir } = i_resolveItemDir(dataDir, base);
      const st = i_readStatus(dir);
      let ageMs = Infinity;
      try { ageMs = now - fs.statSync(file).mtimeMs; } catch { ageMs = Infinity; } // stat 失败（锁文件刚被并发删除等）：按已过期处理走清理分支
      if (st.status === 'in-progress') {
        if (ageMs < CLAIM_LOCK_STALE_MS) {
          keep = true;
        } else {
          reason = `条目在办但锁已过期（>24h）`;
        }
      } else {
        reason = `条目已 ${st.status}，不在开发中`;
      }
    } catch (e) {
      reason = `找不到条目或状态损坏（${e.message}）`;
    }
    if (keep) {
      kept.push({ name });
      continue;
    }
    if (apply) { try { fs.unlinkSync(file); } catch (error) { console.warn(`清理失效认领锁失败（忽略）：${error.message}`); } }
    removed.push({ name, reason });
  }
  return { kept, removed, skipped };
}

// ---------- 查询 ----------

export function i_getItemDetail(dataDir, id) {
  const { dir } = i_resolveItemDir(dataDir, id);
  const st = i_readStatus(dir);
  const detail = { ...st, docs: i_orderedDocs(dir) };
  // REQ-20261125-005：详情带工作区视图（路径/分支/状态/原因/书签/有效性）；没有记录为 null。
  // BUG-20261130-003：详情首屏不得内联同步 Git（收口待复验的检出核对曾把详情与无关请求一并拖住）——
  // 跳过核对，targetTipPending 标记待前端异步补齐（GET /api/item/<编号>/worktree）。
  detail.worktree = i_worktreeView(dataDir, id, { reverify: false });
  // REQ-20261218-012：详情载荷与列表摘要（f_attachWorktreeSummaries）同一口径带上「交回分析
  // 是否已被重新进计划处理过」的结论——基本信息「工作区状态」行据此决定交回原因是否随行显示，
  // 与卡片标注同词同口径；沿用「前端渲染不读状态历史」的既有原则（BUG-20261212-001），判定
  // 逻辑单一来源在 f_returnReplanned。只附加结论字段，工作区记录不改写，既有展示不受影响。
  if (detail.worktree) detail.worktree.returnReplanned = f_returnReplanned(detail, i_readWorktree(dataDir, id));
  if (detail.worktree?.valid) {
    const worktreeDir = i_worktreeItemDirOf(i_projectRootOfBoard(dataDir), detail.worktree.path, dir);
    detail.worktree.docs = fs.existsSync(worktreeDir) ? i_orderedDocs(worktreeDir) : [];
    // BUG-20261126-007：界面演示显隐按当前查看目录判定——工作区条目目录的演示标记随载荷下发，
    // 前端工作区视图取本标记（看板目录的 detail.uiDemo 语义不变，无工作区条目行为不变）。
    detail.worktree.uiDemo = i_hasItemUiDemo(worktreeDir);
  }
  // REQ-20261107-003：界面演示页签显隐数据源——详情每次打开 / 刷新都重取载荷，天然满足
  // 「重新判断文件存在性」（演示文件增删后刷新即生效）。不动 orderedDocs（ui-demo.html
  // 不是 .md 文档，不入 docs / 全局搜索）。
  detail.uiDemo = i_hasItemUiDemo(dir);
  if (st.type === 'requirement') {
    const bugs = i_childBugs(dir).map((b) => ({
      id: b.id, title: b.title, status: b.status, agentCompletedAt: b.agentCompletedAt,
    }));
    detail.bugs = bugs;
    detail.bugCount = bugs.length;
    detail.openBugCount = bugs.filter((b) => b.status !== 'done').length;
  }
  return detail;
}

export function i_readDoc(dataDir, id, name) {
  if (!/^[\w.-]+\.md$/.test(name)) throw new i_AtbError('只能读取条目目录下的 .md 文档');
  const { dir } = i_resolveItemDir(dataDir, id);
  const file = path.resolve(dir, name);
  if (!(file + path.sep).startsWith(dir + path.sep) || !fs.existsSync(file)) {
    throw new i_AtbError(`文档不存在：${name}`);
  }
  return fs.readFileSync(file, 'utf8');
}

// 文档修改时间（ISO 串；REQ-20261031-001 检视报告生成时间展示——报告工件每次生成重写，
// mtime 即最近一次生成时刻；与 i_readDoc 同一白名单与路径守卫，缺失按 null）。
export function i_readDocMtime(dataDir, id, name) {
  try {
    if (!/^[\w.-]+\.md$/.test(name)) return null;
    const { dir } = i_resolveItemDir(dataDir, id);
    const file = path.resolve(dir, name);
    if (!(file + path.sep).startsWith(dir + path.sep) || !fs.existsSync(file)) return null;
    return fs.statSync(file).mtime.toISOString();
  } catch (error) {
    return null; // 显式预期失败：元数据缺失不阻塞文档读取
  }
}

// ---------- 移动 Bug ----------

export function i_moveBug(dataDir, id, parent) {
  const { dir, type } = i_resolveItemDir(dataDir, id);
  if (type !== 'bug') throw new i_AtbError('只有 Bug 可以移动归属');
  let destDir;
  if (parent) {
    const p = i_resolveItemDir(dataDir, parent);
    if (p.type !== 'requirement') throw new i_AtbError(`归属 ${parent} 不是需求编号`);
    destDir = path.join(p.dir, 'bugs', id);
  } else {
    destDir = path.join(dataDir, 'data', 'bugs', id);
  }
  if (path.resolve(destDir) === path.resolve(dir)) return { moved: false };
  fs.mkdirSync(path.dirname(destDir), { recursive: true });
  fs.renameSync(dir, destDir);
  const st = i_readStatus(destDir);
  const now = new Date().toISOString();
  st.parent = parent || null;
  st.updatedAt = now;
  f_pushHistory(st, st.status, st.status, i_actor(), parent ? `归属变更为 ${parent}` : '改为独立 Bug');
  i_writeStatus(destDir, st);
  return { moved: true };
}

// ---------- 看板聚合 ----------

export function i_boardData(cwd) {
  const dataDir = i_dataDirFrom(cwd);
  if (!dataDir) {
    return { initialized: false, dataDir: null, projectRoot: path.resolve(cwd), generatedAt: new Date().toISOString(), items: [] };
  }
  return {
    initialized: true,
    dataDir,
    projectRoot: i_projectRootOfBoard(dataDir),
    generatedAt: new Date().toISOString(),
    items: f_attachWorktreeSummaries(dataDir, i_listItems(dataDir)),
  };
}

// BUG-20261212-001：判定「这次交回分析是否已被重新进计划处理过」。三个交回通道（atb
// return-analysis、运行回执 returned、待测试条目人工退回已接受）写进状态历史的备注文字并不
// 相同，不按备注文字判断；三者的工作区原因都以「交回分析：」开头，状态流转都是
// 开发中 → 已接受。据此判定：工作区原因是交回分析，且状态历史里最近一次 开发中 → 已接受
// 之后又出现过进入「已计划」的记录，且条目当前不在开发中，视为已重新进过计划——卡片标注
// 届时只显示「已停放」。状态历史缺失或读不到时按「没重新进过」处理：宁可多显示原因，也不
// 把还在等分析的原因藏掉。
function f_returnReplanned(item, rec) {
  if (!item || !rec || rec.state !== 'parked' || item.status === 'in-progress') return false;
  if (!String(rec.reason || '').startsWith('交回分析：')) return false;
  const history = Array.isArray(item.history) ? item.history : [];
  let lastReturn = -1;
  for (let index = 0; index < history.length; index++) {
    if (history[index]?.from === 'in-progress' && history[index]?.to === 'accepted') lastReturn = index;
  }
  return lastReturn >= 0 && history.slice(lastReturn + 1).some((step) => step?.to === 'planned');
}

// REQ-20261125-005：看板列表附工作区摘要（卡片标注与详情切换的数据源）。没有记录的条目
// worktree 为 null；目录已失效（合回删除 / 残留）同样如实给出 valid=false。
function f_attachWorktreeSummaries(dataDir, items) {
  const dir = path.join(dataDir, 'runtime', 'workspaces');
  let names = [];
  try {
    names = fs.readdirSync(dir).filter((n) => n.endsWith('.json'));
  } catch {
    names = [];
  }
  if (!names.length) {
    for (const it of items) it.worktree = null;
    return items;
  }
  const byId = new Map();
  for (const name of names) {
    const rec = i_readWorktree(dataDir, name.replace(/\.json$/, ''));
    if (rec) byId.set(rec.itemId, rec);
  }
  for (const it of items) {
    const rec = byId.get(it.id);
    it.worktree = rec
      ? {
        path: rec.path,
        // BUG-20261204-004：清理记录仍在时一律按「已合回，清理待处理」呈现——旧版本停放已合回
        // 工作区留下的「已停放 + 清理记录」记录（BUG-20261203-006 形态）不能把恢复入口藏起来，
        // 与认领守卫（有没有清理记录）和详情视图 i_worktreeView 同一口径。
        state: rec.cleanup ? 'cleanup-pending' : (rec.state || 'active'),
        reason: rec.reason || null,
        // BUG-20261212-001：这次交回分析之后是否又进过计划——服务端按状态历史算好的结论随
        // 摘要下发，卡片渲染不读状态历史（REQ-20261211-009 起列表接口不带整段历史）。
        returnReplanned: f_returnReplanned(it, rec),
        bookmark: rec.bookmark || null,
        syncConflictAt: rec.syncConflict?.at || null,
        valid: i_worktreeView(dataDir, it.id).valid,
      }
      : null;
  }
  return items;
}

// ---------- 看板列表排序（下沉服务端：View 只传排序键，组装与排序都在 API 层完成） ----------

// 排序键枚举（与前端排序下拉同口径）；时间键同值回退单号，稳定且不改入参。
export const i_BOARD_SORTS = ['updated-desc', 'updated-asc', 'created-desc', 'created-asc', 'id-asc'];

export function i_sortBoardItems(items, sortKey) {
  if (!i_BOARD_SORTS.includes(sortKey)) return items;
  const timeKey = sortKey === 'created-asc' || sortKey === 'created-desc' ? 'createdAt' : 'updatedAt';
  const dir = sortKey === 'updated-asc' || sortKey === 'created-asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    if (sortKey === 'id-asc') return String(a.id || '').localeCompare(String(b.id || ''));
    const d = String(a[timeKey] || '').localeCompare(String(b[timeKey] || '')) * dir;
    return d !== 0 ? d : String(a.id || '').localeCompare(String(b.id || ''));
  });
}

// REQ-20261125-005：向 batch 注册交回分析的状态流转（returned 回执在 finishRun 内调用）。
// batch 不能静态反向导入 core（会构成依赖循环），经此注册注入；core 被全部入口装载，恒生效。
import { i_registerForceCloseoutTransition, i_registerItemDocTemplateJudge, i_registerReturnedItemTransition } from './batch.mjs';
i_registerReturnedItemTransition(i_returnItemToAnalysis);
// REQ-20261206-001：强制收尾的条目回已计划流转同款注册。
i_registerForceCloseoutTransition(f_forceCloseoutItemToPlanned);
// BUG-20261201-007：登记模板的文字在本模块生成，同款注册给 batch 做受阻回执核对。
i_registerItemDocTemplateJudge(f_isItemDocTemplate);
// REQ-20261215-001：转通过自动提 Bug（rerun-pass-bug 叶子模块）所需的建单 / 状态流转 /
// 创建留痕提交 / 开发中退回后工作区停放动作，注册注入给定时测试与合回两条全量测试通路共用。
import { i_registerRerunPassBugActions } from './rerun-pass-bug.mjs';
i_registerRerunPassBugActions({
  createItem: i_createItem,
  setStatus: i_setStatus,
  commitItemCreation: i_commitItemCreation,
  parkWorktree: i_parkWorktreeForReturnToAccepted,
});
