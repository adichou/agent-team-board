// 「已合入（merged）」独立状态共享内核（REQ-20261215-003）。
// 已合入不再由「开发中 + 已上报 + 合回账本」三条件推算，而是状态机里的真实状态：
//   submitted → accepted → planned → in-progress → merged → done
// 本模块只提供两条系统专用通路（与 core 的 i_resumeItemToPlanned / i_completeItemOnRelease
// 同一做法：不经通用 setStatus 流转表，人工与 Agent 都没有入口）：
//   1. i_markItemMerged —— 合回落账成功（合回账本落 phase=committed）那一刻，把开发中条目
//      自动置为已合入，历史留痕「代码合回 dev，自动置为已合入」；由两个落账方调用：
//      worktree.f_writeMergeLedger（工作区合回）与 git-flow.f_writeAutoCommitLedger（快照归因收口）。
//      已合入 / 已完成等状态原样跳过（幂等）；上报信息（上报时间、摘要、认领者）不清理（SPEC-05）。
//   2. i_migrateLegacyMergedItems —— 存量迁移（SPEC-06）：服务与 atb 命令启动时，把「开发中 +
//      已上报 + 合回账本有已提交记录」的存量条目置为已合入，历史留痕「存量迁移：已合入」；
//      可重复执行不重复留痕；合回账本读不到的条目不动。
// 依赖边界：只依赖 core-base（基础读写）与 commit-store（只读合回索引），不反向依赖 core /
// worktree / git-flow，供它们安全导入（core 经 merged-status 也不成环）。
// BUG-20261219-001 增加合回后通路：落账方在置为已合入后经 i_runPostMergeHooks 触发登记的钩子
//（当前唯一用途：release-stability 登记的版本稳定性刷新）；钩子经注册注入，本模块不反向依赖
// release-stability。启动存量迁移（i_migrateLegacyMergedItems）不触发钩子。

import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import {
  i_actor,
  i_ID_RE,
  i_listItems,
  i_readStatus,
  i_resolveItemDir,
  i_statusFileOfItemDir,
  i_writeJsonAtomic,
} from './core-base.mjs';
import { i_committedItemIndex } from './commit-store.mjs';

// 进入已合入的历史留痕文案（SPEC-01 / SPEC-06 两种通路各有固定文案，核验按此断言）。
const f_MERGED_MERGE_NOTE = '代码合回 dev，自动置为已合入';
const f_MERGED_MIGRATE_NOTE = '存量迁移：已合入';

function f_writeStatus(dir, st) {
  const file = i_statusFileOfItemDir(dir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  i_writeJsonAtomic(file, st);
}

function f_pushHistory(st, from, to, by, note) {
  st.history = st.history || [];
  st.history.push({ at: new Date().toISOString(), from, to, by, note });
}

// 合回后钩子（BUG-20261219-001）：登记方经 i_registerPostMergeHook 注入（注册注入，避免
// merged-status → release-stability 的反向依赖，与 core 对 batch 的注册注入同一做法）；落账方
//（worktree.f_writeMergeLedger / git-flow.f_writeAutoCommitLedger）在置为已合入成功后调用
// i_runPostMergeHooks。单个钩子失败只留警告，不影响后续钩子与合回结果（README EXPECT-02）。
const f_postMergeHooks = [];
const f_postMergeHookSeen = new Set();

// 系统专用：登记合回后钩子（幂等，同一函数重复登记只生效一次）。
export function i_registerPostMergeHook(fn) {
  if (typeof fn !== 'function' || f_postMergeHookSeen.has(fn)) return false;
  f_postMergeHookSeen.add(fn);
  f_postMergeHooks.push(fn);
  return true;
}

// 系统专用：条目置为已合入后逐个触发钩子；dataDir 为看板目录，itemId 供钩子定位来源条目。
export function i_runPostMergeHooks(dataDir, itemId) {
  for (const fn of f_postMergeHooks) {
    try {
      fn(dataDir, itemId);
    } catch (error) {
      console.warn(`合回后钩子执行失败（${itemId || '条目编号未知'}，不阻断合回）：${error && error.message ? error.message : error}`);
    }
  }
}

// SPEC-01 合回落账自动置为已合入（系统专用，幂等）：合回落账方在账本写成功后调用。
// 只有「开发中（in-progress）」条目会被置为已合入；已合入（重复落账 / 幂等重试）、已完成、
// 已退回等其他状态一律原样返回不写盘。note 缺省为固定留痕文案；调用失败由调用方决定
// 是否吞错（启动迁移兜底补齐，见条目 README 已确认口径 3）。
export function i_markItemMerged(dataDir, id, { by = 'system', note = '' } = {}) {
  const { dir } = i_resolveItemDir(dataDir, id);
  const st = i_readStatus(dir);
  if (st.status !== 'in-progress') {
    return { changed: false, status: st, skipped: true };
  }
  const from = st.status;
  st.status = 'merged';
  st.updatedAt = new Date().toISOString();
  f_pushHistory(st, from, 'merged', by, note || f_MERGED_MERGE_NOTE);
  f_writeStatus(dir, st);
  return { changed: true, status: st };
}

// SPEC-06 存量迁移（系统专用，幂等）：扫描全部条目，「开发中 + 已上报 + 合回账本有
// phase=committed 记录」的置为已合入并留痕「存量迁移：已合入」。合回账本读不到
//（目录缺失 / 读取失败）时整表跳过、条目保持开发中。返回迁移与跳过清单供调用方留痕；
// 无可迁移条目时零写盘（重复启动不重复留痕由「只迁移 in-progress 条目」天然保证）。
export function i_migrateLegacyMergedItems(dataDir, { by = 'system' } = {}) {
  const migrated = [];
  const skipped = [];
  let items = [];
  try {
    items = i_listItems(dataDir).filter((it) => it && i_ID_RE.test(it.id || ''));
  } catch {
    return { migrated, skipped, ledgerAvailable: false };
  }
  const candidates = items.filter((it) => it.status === 'in-progress' && it.agentCompletedAt);
  if (!candidates.length) return { migrated, skipped, ledgerAvailable: true };
  let mergedIndex;
  try {
    mergedIndex = i_committedItemIndex(dataDir);
  } catch {
    return { migrated, skipped, ledgerAvailable: false }; // 合回账本读不到：全部不动，保持开发中
  }
  for (const it of candidates) {
    if (!mergedIndex.has(it.id)) continue; // 无合回落账记录：未合入，保持开发中
    try {
      const r = i_markItemMerged(dataDir, it.id, { by: by || i_actor(), note: f_MERGED_MIGRATE_NOTE });
      if (r.changed) migrated.push(it.id);
      else skipped.push(it.id);
    } catch (error) {
      skipped.push(it.id);
      console.warn(`存量已合入迁移失败（${it.id}，不阻断启动）：${error.message}`);
    }
  }
  return { migrated, skipped, ledgerAvailable: true };
}
