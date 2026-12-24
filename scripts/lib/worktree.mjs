// REQ-20261125-005 独立工作区（git worktree）生命周期数据层。
// 每张开发中的条目在自己的 git worktree（「工作区」）里开发：认领时以 dev 最新提交为起点创建
// （或复用同名工作区并同步目标分支），改动只落工作区；收口时把工作区改动整理成标准分组提交、
// 只快进合回来源分支（合回 = merge-back），随后删除工作区；无法正常收口时把现场提交到书签分支
// （停放 = park），工作区保留；怀疑用例有误时交回分析（条目退回已接受，工作区停放待重新分析）。
// 工作区记录落在 <dataDir>/runtime/workspaces/<条目编号>.json（应用数据，不进 git）；
// 运行账本（runtime/dispatch/runs/<RUN-ID>/run.json）里的 worktree 字段由调用方维护。
// 所有 git 只经子进程执行（不经 Agent Bash，不受 state-guard 拦截），只读子命令统一注入
// --no-optional-locks（与 git-flow 同口径，不与页面轮询争用索引锁）。dev 历史保持线性：
// 合回先在工作区「reset --soft dev + 重新分组提交」，再用 merge-base 判定可快进后才 ff。

import crypto from 'node:crypto';
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
// BUG-20261222-014 带回解析的三方合并：主仓在合回后被其他改动修改时，以合回时主仓版本为基线
// 把主仓新改动与工作区未带回改动做纯 JS 行级合并（开源选型见 BUG-20261222-014 design「开源选型」）。
import { diff3Merge } from 'node-diff3';
import {
  i_AtbError,
  i_acquireLock,
  i_releaseLock,
  i_ID_RE,
  i_writeJsonAtomic,
  i_projectRootOfBoard,
  i_resolveItemDir,
  i_readStatus,
} from './core-base.mjs';
import { i_runDevChanges } from './case-dev-changes.mjs';
import {
  i_closeoutCases,
  i_closeoutCommand,
  i_closeoutLintStepOf,
  i_deletedCaseFiles,
  i_deletedCaseFilesReason,
  i_closeoutFailure,
  i_INSTALL_TIMEOUT_MS,
  i_runCloseoutChecks,
  i_runCloseoutChecksAsync,
  i_writeCloseoutReport,
} from './worktree-verification.mjs';
import { i_commitPaths } from './git-flow.mjs';
import { i_declaredSwiftTargets, i_resolveTestDirs, i_declaredTsTestCommand, i_isTestPath, i_validateCommitSubject } from './commit-store.mjs';
// REQ-20261211-007 需求特性开关：合回时自动登记 / 移除登记（识别条目 README 的机器标记行）
import { i_appendFeatureFlag, i_featureFlagMarkOf, i_readFeatureFlagRegistry, i_removeFeatureFlags, i_writeFeatureFlagRegistry } from './feature-flags.mjs';
// REQ-20261215-003：合回落账成功那一刻自动把条目置为已合入（SPEC-01，系统专用通路）
import { i_markItemMerged, i_runPostMergeHooks } from './merged-status.mjs';
// BUG-20261215-004 依赖一致性防御预检：进入合回流程前核对项目根实装依赖与锁文件声明。
// 叶子模块（不回引本模块），接入不构成依赖循环。
import { i_depsConsistencyMessage, i_depsConsistencyOf } from './deps-consistency.mjs';
// BUG-20261218-005 合回后依赖安装自动恢复本地调试链接：安装前取调试库清单、安装成功后经
// 统一应用通道恢复（dep-debug.mjs 只引 core-base 与 task-settings，不回引本模块，无依赖循环）。
import { i_alignWorktreeDepDebug, i_applyDepDebug, i_depDebugView } from './dep-debug.mjs';
// BUG-20261218-013 调度执行构建一致性校验：合回体在「合回前验证通过、即将写 dev」的点位
// 校验执行构建与项目（或承载服务）同源。叶子模块（core-base + litenvi 门面），不构成依赖循环。
import { i_assertDispatchBuildConsistency } from './build-consistency.mjs';
// REQ-20261220-004 受保护路径：清单装载、模式匹配与差异摘要（叶子模块，不构成依赖循环）。
// 合回内核在改动集分组提交前逐路径匹配清单，命中即挂起转人工确认；收口静态检查按目标分支
// 版守卫配置执行（SPEC-06）。
import { i_protectedCheckOf, i_protectedDiffstat, i_protectedListRel } from './protected-paths.mjs';

// 已存在的旧版记录创建于 dev，缺少目标字段时保持原交付目标。
const LEGACY_TARGET = 'dev';
// 工作分支与书签分支命名（README「待确认」第 5 项的【推导】默认值）。
const f_workBranchOf = (itemId) => `atb/${itemId}`;
const f_bookmarkBranchOf = (itemId) => `atb/parked/${itemId}`;

const GIT_TIMEOUT_MS = 60_000;
const REASON_MAX_CHARS = 200;
const PATH_CHUNK = 200;
const CLOSEOUT_LOCK_TTL_MS = 4 * 60 * 60_000;

const f_nowIso = () => new Date().toISOString();
const f_clip = (s, n) => String(s ?? '').slice(0, n);

// 会创建并持有 .git/index.lock 的只读例外同 git-flow 口径：status/diff/log 等读取命令注入
// --no-optional-locks；写命令不注入（锁为本职所需）。
const GIT_READONLY_SUBCOMMANDS = new Set([
  'status', 'diff', 'log', 'show', 'ls-files', 'rev-parse', 'rev-list',
  'symbolic-ref', 'for-each-ref', 'describe', 'merge-base', 'cat-file', 'remote',
  'diff-tree', 'branch', 'worktree', 'switch',
]);

// BUG-20261217-012：列路径的读取命令（status --porcelain / diff --name-only / log --name-only）
// 统一加 -c core.quotepath=false——真实 git 在默认 core.quotepath（未设置）下会把含非 ASCII
// 字符的路径输出成「双引号 + 八进制转义」的假路径，解析只去引号不还原转义，假 pathspec 让
// 收口提交匹配不到任何文件。该临时配置让 git 直接输出原始字符路径，只改输出显示形态，不改
// 仓库内容与行为，对已设置该配置的仓库同样成立（临时配置优先于仓库配置）。其余读取与写
// 命令保持原形态（含路径的输出才需要）。
const f_listsPaths = (args) => {
  const cmd = String(args[0] || '');
  return (cmd === 'status' && args.includes('--porcelain'))
    || (cmd === 'diff' && args.includes('--name-only'))
    || (cmd === 'log' && args.includes('--name-only'));
};

function f_gitRaw(root, args) {
  const argv = GIT_READONLY_SUBCOMMANDS.has(String(args[0] || ''))
    ? ['--no-optional-locks', ...(f_listsPaths(args) ? ['-c', 'core.quotepath=false'] : []), ...args]
    : args;
  return liteChildProcess.spawnSync('git', argv, { cwd: root, encoding: 'utf8', timeout: GIT_TIMEOUT_MS });
}

function f_gitOk(root, args, label) {
  const r = f_gitRaw(root, args);
  if (r.status !== 0) {
    const detail = String(r.stderr || r.stdout || '').split('\n').filter(Boolean).slice(0, 3).join('；');
    throw new i_AtbError(`${label || `git ${args[0]}`}失败${detail ? `：${detail}` : ''}`);
  }
  return String(r.stdout || '');
}

// ---------- 路径与记录 ----------

// 私有：工作区的存放根：<看板目录的上级目录>/<看板目录名>-worktrees/。
// 看板目录是较大仓库子目录时，工作区里对应「仓库根下的同一段路径」，本函数只负责
// 与看板目录同级的外层目录（与仓库布局解耦）。
function f_worktreeRootOf(projectRoot) {
  const root = path.resolve(projectRoot);
  return path.join(path.dirname(root), `${path.basename(root)}-worktrees`);
}

// 私有：某条目工作区的确定路径（目录名即条目编号）。
function f_worktreePathOf(projectRoot, itemId) {
  return path.join(f_worktreeRootOf(projectRoot), itemId);
}

function f_recordPath(dataDir, itemId) {
  return path.join(dataDir, 'runtime', 'workspaces', `${itemId}.json`);
}

function f_readJsonFile(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

// 内部：包内协作——读条目的工作区记录；无记录返回 null。记录不代表目录有效，
// 目录有效性以 i_worktreeView().valid 为准。
export function i_readWorktree(dataDir, itemId) {
  const rec = f_readJsonFile(f_recordPath(dataDir, itemId));
  return rec && rec.itemId === itemId && rec.path ? rec : null;
}

function f_saveWorktree(dataDir, rec) {
  rec.updatedAt = f_nowIso();
  fs.mkdirSync(path.dirname(f_recordPath(dataDir, rec.itemId)), { recursive: true });
  i_writeJsonAtomic(f_recordPath(dataDir, rec.itemId), rec);
  return rec;
}

// 私有：目录是否还是一个有效的工作区——.git 指针文件存在，且它指向的登记目录
// （主仓 .git/worktrees/<名字>/）仍然存在。BUG-20261203-004：git worktree remove 中途
// 失败会留下「登记已删、指针文件仍在」的残留目录，只看指针存在会把它误当成仍有效的
// 工作区，重试清理从此走进核对分支，永远报「工作区或工作分支已变化」；登记已注销即
// 视为无效，残留交由重试清理按「只含已入库或忽略内容」的口径处理。
function f_isValidWorktreeDir(projectRoot, wt) {
  if (!wt || !wt.path) return false;
  const pointer = path.join(wt.path, '.git');
  let stat;
  try { stat = fs.lstatSync(pointer); } catch { return false; }
  if (stat.isDirectory()) return true; // 普通 .git 目录（非 git worktree 形态）沿用原有效口径
  if (!stat.isFile()) return false;
  let text;
  try { text = fs.readFileSync(pointer, 'utf8'); } catch { return false; }
  const match = /^gitdir:[ \t]*(.+?)[ \t]*$/.exec(text.trim());
  if (!match) return false;
  let gitdir = match[1];
  if (/^".*"$/s.test(gitdir)) gitdir = gitdir.slice(1, -1);
  const registrations = path.join(path.resolve(projectRoot), '.git', 'worktrees') + path.sep;
  const resolved = path.resolve(path.resolve(wt.path), gitdir);
  return resolved.startsWith(registrations) && fs.existsSync(resolved);
}

// 内部：包内协作（供 core / atb / server 读取）——条目详情 / 界面用的工作区视图。没有记录时为 null；
// 目录被合回删除、损坏或残留时 valid=false（界面据此提示「工作区目录无效」）。
export function i_worktreeView(dataDir, itemId, { reverify = true } = {}) {
  const rec = i_readWorktree(dataDir, itemId);
  if (!rec) return null;
  // BUG-20261204-004：只要清理记录还在，一律按「已合回，收口待处理」呈现——旧版本停放已合回
  // 工作区时会把状态字段写成 parked（BUG-20261203-006 的真实记录形态），而认领守卫以
  // 「有没有清理记录」为准；视图若按状态字段显示已停放，恢复入口（重试收口 / 重新复验 /
  // 解除清理记录）会从看板上消失，解除与收口都无从发起。
  const hasCleanup = Boolean(rec.cleanup);
  // BUG-20261130-003：收口待复验的目标检出核对（branch/worktree list/rev-parse）是同步 Git，
  // 曾经内联在条目详情读取里，Git 慢时详情与无关请求一并被拖住。reverify:false 供详情首屏使用：
  // 跳过核对、以 targetTipPending 标记待异步补齐（mergedTip 只是记录字段读取，仍然随视图下发）；
  // 默认保持原有同步核对口径，供 CLI show、收口重试等需要即时提交信息的场景使用。
  const pendingVerification = hasCleanup && Boolean(rec.cleanup?.verification);
  return {
    path: rec.path,
    branch: rec.branch || null,
    targetBranch: rec.targetBranch || LEGACY_TARGET,
    baseCommit: rec.baseCommit || null,
    state: hasCleanup ? 'cleanup-pending' : (rec.state || 'active'),
    reason: rec.reason || null,
    ...(rec.releasedCleanup ? { releasedCleanup: rec.releasedCleanup } : {}),
    ...(pendingVerification ? { verificationPending: true } : {}),
    ...(pendingVerification && !reverify
      ? { targetTipPending: true, mergedTip: rec.cleanup.mergedTip || null }
      : {}),
    ...(pendingVerification && reverify ? f_reverifyView(dataDir, rec) : {}),
    bookmark: rec.bookmark || null,
    syncConflicts: Array.isArray(rec.syncConflicts) ? rec.syncConflicts : [],
    syncConflict: rec.syncConflict || null,
    valid: f_isValidWorktreeDir(i_projectRootOfBoard(dataDir), rec),
  };
}

// 私有：收口待处理条目的「在当前 dev 上重新复验」所需信息（BUG-20261129-008）。mergedTip 是原合回提交；
// targetTip 是目标分支检出目录的当前提交，目标分支没有被任何目录检出时为 null（界面据此置灰按钮并说明原因）。
function f_reverifyView(dataDir, rec) {
  const { target, mergedTip } = rec.cleanup;
  const checkout = f_targetCheckout(i_projectRootOfBoard(dataDir), target);
  return { mergedTip, targetTip: checkout ? f_gitOk(checkout, ['rev-parse', 'HEAD'], '核对主工作区提交').trim() : null };
}

// 内部：包内协作——批量领取（batch next）返回用的工作区预测：不创建目录，只给确定路径
// 与当前记录状态（无记录按在途预测；非 git 项目返回 null）。
export function i_predictWorktree(projectRoot, itemId) {
  const probe = f_gitRaw(projectRoot, ['rev-parse', '--is-inside-work-tree']);
  if (!(probe.status === 0 && String(probe.stdout).trim() === 'true')) return null;
  const rec = i_readWorktree(f_dataDirOf(projectRoot), itemId);
  return { path: f_worktreePathOf(projectRoot, itemId), state: rec ? (rec.state || 'active') : 'active' };
}

// 项目根反推看板数据目录（与 core-base 的 i_dataDirFrom 同形，避免反向依赖 core）。
// 项目根反推看板数据目录（与 core-base 的 i_dataDirFrom 同形，避免反向依赖 core）。
function f_dataDirOf(projectRoot) {
  return path.join(path.resolve(projectRoot), 'agent-team-board');
}

// 内部：包内协作——条目目录在工作区里的对应路径（仓库根下的同一段相对路径）。
export function i_worktreeItemDirOf(projectRoot, worktreePath, itemDir) {
  const rel = path.relative(path.resolve(projectRoot), path.resolve(itemDir));
  return path.join(worktreePath, rel);
}

// ---------- 创建 / 复用 / 同步（SPEC-01、SPEC-07） ----------

// 从合并/检出的报错文本里提取冲突文件路径（CONFLICT 行与「would be overwritten」块）。
function f_conflictFilesOf(text) {
  const files = [];
  for (const line of String(text || '').split('\n')) {
    const m = /^CONFLICT\s+\(content\): Merge conflict in (.+)$/.exec(line.trim());
    if (m) files.push(m[1].trim());
  }
  const over = /would be overwritten by (?:merge|checkout):((?:[ \t]*\n[ \t]*[^\n]+)+)/.exec(String(text || ''));
  if (over) {
    for (const line of over[1].split('\n')) {
      const t = line.trim();
      if (t) files.push(t);
    }
  }
  return [...new Set(files)];
}

// 内部：包内协作——把 dev 最新提交并入工作区（快进或在工作分支上产生一次合并）。
// 内容冲突保存在工作区记录里，供详情复制。Git 可能在该目录留下待解决的合并状态。
export function i_syncWorktreeToDev(projectRoot, wt) {
  const dataDir = f_dataDirOf(projectRoot);
  const target = wt.targetBranch || LEGACY_TARGET;
  const r = f_gitRaw(wt.path, ['merge', target]);
  if (r.status === 0) {
    if (wt.syncConflict || wt.syncConflicts?.length) {
      delete wt.syncConflict;
      delete wt.syncConflicts;
      f_saveWorktree(dataDir, wt);
    }
    return { ok: true, output: String(r.stdout || '') };
  }
  const output = [r.stdout, r.stderr].filter(Boolean).join('\n').trim();
  const files = f_conflictFilesOf(output);
  if (/^CONFLICT\s+\(content\):/m.test(output)) {
    wt.syncConflict = { at: f_nowIso(), files, output: f_clip(output, 4000), source: target, target: wt.branch };
    f_saveWorktree(dataDir, wt);
  }
  const detail = String(r.stderr || r.stdout || '').split('\n').filter(Boolean).slice(0, 3).join('；');
  throw new i_AtbError(
    `同步 ${target} 冲突${files.length ? `：${files.join('、')}` : detail ? `：${detail}` : ''}` +
    '——请在工作区里解决冲突（重跑 lint 与关联用例）后重新上报；目标分支未更新'
  );
}

// 内部：包内协作——认领时确保工作区存在（创建或复用）并同步目标分支。
// 返回 { path, branch, state:'active', bookmark, syncConflicts, baselineSync }。
// 失败抛 i_AtbError（调用方回滚认领锁与实施占用）：目录残留无效、git 命令失败等
// （SPEC-01 异常）。非 git 项目返回 null（不创建工作区，沿用现状）。
export function i_ensureWorktreeForClaim({ dataDir, projectRoot, itemId }) {
  const root = path.resolve(projectRoot);
  const probe = f_gitRaw(root, ['rev-parse', '--is-inside-work-tree']);
  if (!(probe.status === 0 && String(probe.stdout).trim() === 'true')) return null; // 非 git 项目
  if (!i_ID_RE.test(itemId)) throw new i_AtbError(`条目编号不合法，无法命名工作区：${itemId}`);
  const wtPath = f_worktreePathOf(root, itemId);
  const branch = f_workBranchOf(itemId);
  const prev = i_readWorktree(dataDir, itemId);
  if (prev?.cleanup) {
    // BUG-20261129-008：复验未通过前不能重新认领；提示指向两条恢复入口——dev 没前进时重试收口，
    // dev 已前进（修复已入库）时在当前 dev 上重新复验。
    // BUG-20261204-004：修复必须重新开发才能进入 dev 时，前两条路都要先复验通过，流程自举死锁；
    // 提示同时指向人工专属的解除入口（带原因解除清理记录，看板条目详情同名按钮）。
    throw new i_AtbError(`已合回但尚未完成清理，请先执行 atb worktree-cleanup ${itemId} 重试收口；`
      + `dev 已前进时用 atb worktree-cleanup ${itemId} --at-current 在当前 dev 上重新复验（看板条目详情同名按钮）；`
      + `修复需要重新开发才能进入 dev 时，请人工执行 atb worktree-cleanup ${itemId} --release --reason "<原因>"`
      + `（看板条目详情「解除清理记录」）`);
  }
  const branchTip = f_gitRaw(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`]);
  const branchExists = branchTip.status === 0;
  const targetBranch = prev ? (prev.targetBranch || LEGACY_TARGET) : f_gitOk(root, ['branch', '--show-current'], '读取认领来源分支').trim();
  if (!targetBranch) throw new i_AtbError('认领需要当前目录检出一个本地分支');
  const targetTip = f_gitOk(root, ['rev-parse', `refs/heads/${targetBranch}`], `读取目标分支 ${targetBranch}`).trim();

  if (fs.existsSync(wtPath)) {
    const validDir = f_isValidWorktreeDir(root, { path: wtPath });
    if (!validDir && fs.readdirSync(wtPath).length > 0) {
      throw new i_AtbError(`工作区目录无效：${wtPath} 里残留了非工作区内容；请人工清理该目录后重新认领`);
    }
    if (validDir && prev) {
      // 复用：状态回在途，同步目标分支（冲突不阻断认领——由子代理解决，SPEC-07 异常）
      prev.state = 'active';
      prev.targetBranch = targetBranch;
      delete prev.reason;
      // BUG-20261210-002：起点提交的语义是「最近一次认领时目标分支最新提交」——退回停放后
      // 重新认领不再沿用首次认领的旧值；同步是否成功不影响起点（认领事实已发生）。
      prev.baseCommit = targetTip;
      const prior = f_gitRaw(wtPath, ['rev-parse', 'HEAD']);
      const priorHead = prior.status === 0 ? prior.stdout.trim() : null;
      let syncConflicts = [];
      let baselineSync = null;
      try {
        i_syncWorktreeToDev(root, prev);
        // BUG-20261201-006：同步成功就把目标分支提交交给基线校正，不再要求「认领时工作区提交确实变了」——
        // 工作区在认领前已与目标分支一致时（priorHead === targetTip）同样需要校正沿用的旧清单。
        if (priorHead) baselineSync = { priorHead, targetTip };
      } catch (e) {
        syncConflicts = f_conflictFilesOf(String(e.message || e));
        prev.syncConflicts = syncConflicts;
      }
      f_saveWorktree(dataDir, prev);
      // BUG-20261222-016：复工复用已有工作区时，工作区自己的 node_modules 实体目录会遮蔽存放根
      // 的共享链接，项目根的调试链接在工作区内不再可见（解析命中已发布版本）——自动把「项目根
      // 处于调试中 ∩ 工作区清单声明」的库经统一应用通道装进工作区。无需对齐（没有自己的
      // node_modules / 根上无调试库 / 交集为空）时零命令静默跳过，不出提示行；对齐失败不阻断
      // 认领，⚠ 行点名库与原因（Agent 可用 atb deps sync <条目ID> 补救）。
      try { i_alignWorktreeDepDebug({ projectRoot: root, worktreePath: wtPath, dataDir }); }
      catch (alignError) { console.warn(`⚠ 工作区依赖库调试对齐失败（不阻断认领）：${alignError.message}`); }
      return { path: wtPath, branch, state: 'active', bookmark: prev.bookmark || null, syncConflicts, baselineSync };
    }
  }
  // 新建（或目录缺失后的重建）：工作分支缺失先建；已存在（上一轮合回后清理失败的残留）
  // 则建完工作区后硬重置到 dev 最新提交（SPEC-12：从 dev 最新提交重建）。
  if (!branchExists) {
    f_gitOk(root, ['branch', branch, targetTip], `创建工作分支 ${branch}`);
  }
  const add = f_gitRaw(root, ['worktree', 'add', wtPath, branch]);
  if (add.status !== 0) {
    const detail = String(add.stderr || add.stdout || '').split('\n').filter(Boolean).slice(0, 3).join('；');
    throw new i_AtbError(`创建工作区失败：${detail || `git worktree add 退出码 ${add.status}`}`);
  }
  if (branchExists) {
    f_gitOk(wtPath, ['reset', '--hard', targetTip], '工作分支重置到目标分支最新提交');
  }
  // 依赖链接：链接建在工作区存放根（工作区上一级）并指向看板目录的那一份（SPEC-01，
  // BUG-20261212-011 起移出工作区）。项目 .gitignore 的 node_modules/ 规则只匹配目录、
  // 不匹配软链接，建在工作区里的链接会以未跟踪形态被「上报前保存现场」收进分支、卡住
  // 合回；放到存放根后工作区内不再出现这个路径，Git 看不到它，依赖解析沿父目录逐级
  // 向上仍命中同一份。幂等：链接已存在则跳过；同一仓库的多个工作区共用同一份。
  const linkTarget = path.join(root, 'node_modules');
  const linkPath = path.join(f_worktreeRootOf(root), 'node_modules');
  if (fs.existsSync(linkTarget) && !fs.existsSync(linkPath)) {
    try {
      fs.mkdirSync(path.dirname(linkPath), { recursive: true });
      fs.symlinkSync(linkTarget, linkPath, 'dir');
    } catch (e) {
      console.warn(`工作区 node_modules 链接失败（不阻断认领）：${e.message}`); // 依赖解析可走绝对路径
    }
  }
  const rec = {
    version: 1,
    itemId,
    path: wtPath,
    branch,
    bookmark: prev?.bookmark || null,
    bookmarkCommit: prev?.bookmarkCommit || null,
    state: 'active',
    reason: null,
    targetBranch,
    // BUG-20261210-002：重建出的工作区内容本就来自 targetTip（工作分支缺失时建在 targetTip、
    // 残留时已硬重置到 targetTip），起点直接取 targetTip，不再沿用旧记录值。
    baseCommit: targetTip,
    createdAt: prev && prev.createdAt ? prev.createdAt : f_nowIso(),
  };
  let syncConflicts = [];
  let baselineSync = null;
  try {
    i_syncWorktreeToDev(root, rec);
    // BUG-20261205-001：重建同步成功后同样交给基线校正——工作区是刚从目标分支最新提交
    // 检出（工作分支缺失时建在 targetTip，残留时已硬重置到 targetTip），同步成功不会产生
    // 新提交，HEAD 必为 targetTip；读当前 HEAD 交出（f_refreshSyncedFiles 只比对 targetTip
    // 与工作区当前提交）。同步失败（冲突）时不交出，与复用分支口径一致。
    const head = f_gitRaw(wtPath, ['rev-parse', 'HEAD']);
    if (head.status === 0) baselineSync = { priorHead: String(head.stdout).trim(), targetTip };
  } catch (e) {
    syncConflicts = f_conflictFilesOf(String(e.message || e));
    rec.syncConflicts = syncConflicts;
  }
  f_saveWorktree(dataDir, rec);
  return { path: wtPath, branch, state: 'active', bookmark: rec.bookmark, syncConflicts, baselineSync };
}

// 私有：删除工作区记录（合回成功后调用；目录与分支清理由 i_mergeBack 负责）。
function f_deleteWorktreeRecord(dataDir, itemId) {
  try {
    fs.unlinkSync(f_recordPath(dataDir, itemId));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e; // 无记录（ENOENT）属幂等常态
  }
}

// ---------- 删除条目前的核对与清理（REQ-20261126-005） ----------

// 私有：删除被阻止的结构化错误——message 供 CLI 直接输出（原因说明、工作区路径与重试指引
// 齐备），blocked 供网页端以 409 回应带回原因代码、工作区路径（与 Git 原文 detail）。
function f_deleteBlockedError(message, reason, wtPath, detail = null) {
  const e = new i_AtbError(message);
  e.blocked = { reason, path: wtPath, ...(detail ? { detail } : {}) };
  return e;
}

// 内部：包内协作——只读核对待接受条目的关联工作区；没有记录时返回 null。
// 核对失败抛出带 blocked 的错误，调用方可在检查测试文件前反馈工作区问题。
// force（REQ-20261216-013）：人工显式声明放弃工作区内容——跳过三类内容级核对
//（目录无效 / 未提交改动 / 未合入独有提交），仍返回清理计划（valid 供清理阶段
// 区分 Git 通道与直接删目录）；Git 硬故障不在此豁免，仍由清理阶段拦截。
export function i_checkWorktreeForDelete({ dataDir, projectRoot, itemId, force = false }) {
  const root = path.resolve(projectRoot);
  const rec = i_readWorktree(dataDir, itemId);
  if (!rec) return null;
  const wtPath = rec.path;
  const dirExists = fs.existsSync(wtPath);
  if (force) {
    return { rec, dirExists, valid: !dirExists || f_isValidWorktreeDir(root, rec) };
  }
  const kept = '条目与工作区均已保留';
  if (dirExists && !f_isValidWorktreeDir(root, rec)) {
    throw f_deleteBlockedError(
      `工作区目录无效（不是有效的 git 工作区），删除已阻止：${wtPath}\n`
      + `  ${kept}；请人工清走该目录后重试删除（遗留的工作分支、书签分支与记录将一并清理）`,
      'invalid-worktree', wtPath,
    );
  }
  if (dirExists) {
    const dirty = String(f_gitRaw(wtPath, ['status', '--porcelain', '-uall']).stdout || '').trim();
    if (dirty) {
      throw f_deleteBlockedError(
        `工作区里有未提交改动，删除已阻止：${wtPath}\n`
        + `  ${kept}；请先处理工作区里的未提交改动（丢弃或提交）后重试删除`,
        'uncommitted-changes', wtPath,
      );
    }
  }
  const target = rec.targetBranch || LEGACY_TARGET;
  const targetRef = `refs/heads/${target}`;
  const unique = [];
  for (const branch of [rec.branch, rec.bookmark]) {
    if (!branch) continue;
    const ref = `refs/heads/${branch}`;
    if (f_gitRaw(root, ['rev-parse', '--verify', '--quiet', ref]).status !== 0) continue;
    if (f_gitRaw(root, ['merge-base', '--is-ancestor', ref, targetRef]).status !== 0) unique.push(branch);
  }
  if (unique.length) {
    throw f_deleteBlockedError(
      `工作区有尚未合入目标分支 ${target} 的独有提交，删除已阻止：${wtPath}\n`
      + `  独有提交所在分支：${unique.join('、')}（书签分支可能存有尚未采纳的分析产出）\n`
      + `  ${kept}；确认放弃这些提交（把工作分支重置到目标分支并删除相应分支）后重试删除`,
      'unique-commits', wtPath,
    );
  }
  return { rec, dirExists };
}

// 内部：包内协作——执行已通过核对的工作区清理。force（REQ-20261216-013）与核对阶段的
// 豁免配套：Git 命令带 --force 让 worktree remove 跳过脏工作区拒绝（Git 硬故障仍照旧
// 阻止）；目录已无效时 Git 拒绝 remove（not a working tree），改为按既有清理口径直接
// 删目录并清走同名的登记元数据（与 worktree remove 的清理范围一致）。
export function i_cleanupWorktreeForDelete({ dataDir, projectRoot, itemId, plan, force = false }) {
  if (!plan) return null;
  const { rec, dirExists, valid } = plan;
  const root = path.resolve(projectRoot);
  const wtPath = rec.path;
  const kept = '条目与工作区均已保留';
  try {
    if (dirExists && force && valid === false) {
      fs.rmSync(wtPath, { recursive: true, force: true });
      // worktree 登记元数据（<项目根>/.git/worktrees/<目录名>）一并清走，与 Git 自己
      // remove 工作区时清理登记的范围一致；目录不存在属幂等常态
      fs.rmSync(path.join(root, '.git', 'worktrees', path.basename(wtPath)), { recursive: true, force: true });
    } else if (dirExists) {
      f_gitOk(root, ['worktree', 'remove', ...(force ? ['--force'] : []), wtPath], '删除工作区目录');
    }
    for (const branch of [rec.branch, rec.bookmark]) {
      if (!branch) continue;
      const ref = `refs/heads/${branch}`;
      const tip = f_gitRaw(root, ['rev-parse', '--verify', '--quiet', ref]);
      if (tip.status !== 0) continue;
      // 旧值作 Git 的原子比较条件（与 f_removeCleanupRef 同口径，防清理期间指向被并发移动）
      f_gitOk(root, ['update-ref', '-d', ref, String(tip.stdout).trim()], `删除分支 ${branch}`);
    }
  } catch (e) {
    throw f_deleteBlockedError(
      `Git 清理工作区失败，删除已阻止：${wtPath}\n`
      + `  Git 返回：${e.message}\n`
      + `  ${kept}；排除 Git 故障后重试删除`,
      'git-failed', wtPath, String(e && e.message ? e.message : e),
    );
  }
  f_deleteWorktreeRecord(dataDir, itemId);
  return { path: wtPath, state: rec.state || 'active' };
}

// ---------- 停放（SPEC-04） ----------

// 内部：包内协作——把工作区里的全部改动（含未跟踪、不含被忽略文件）提交到书签分支。
// 永不抛错：提交失败时工作区与文件原样保留（未提交改动还在磁盘上），返回 ok:false 与原因，
// 由回执 / 提示如实说明（SPEC-04 异常）。
export function i_parkWorktree({ dataDir, projectRoot, itemId, reason }) {
  const rec = i_readWorktree(dataDir, itemId);
  const root = path.resolve(projectRoot);
  if (!rec || !f_isValidWorktreeDir(root, rec)) return { ok: false, bookmark: null, error: '工作区不存在或已失效，无需停放' };
  // BUG-20261204-004：已合回待清理的工作区由清理记录保护，停放对它是纯破坏——追加一笔停放提交
  //（工作分支当前提交不再等于清理记录登记的提交，之后的清理核对必然失败）、把状态改写成已停放、
  // 用受阻原因覆盖复验失败原因（看板恢复入口随之消失）。所有会停放的入口对它一律跳过：
  // 不提交、不建书签、不改状态与原因，工作分支当前提交不动。
  if (rec.cleanup) {
    return { ok: false, skipped: true, bookmark: rec.bookmark || null,
      error: '工作区已合回、清理待处理（清理记录保护中），跳过停放；请先重试收口、重新复验或由人工解除清理记录' };
  }
  const bookmark = rec.bookmark || f_bookmarkBranchOf(itemId);
  let parked = false;
  let error = null;
  // 工作区干净（无改动）时无需停放提交——书签直接指向工作分支当前提交即可
  const dirty = String(f_gitRaw(rec.path, ['status', '--porcelain']).stdout || '').trim();
  if (!dirty) {
    parked = true;
  } else {
    try {
      f_gitOk(rec.path, ['add', '-A', '--', '.'], '暂存工作区改动');
      f_gitOk(rec.path, ['commit', '-q', '-m', `chore: 停放工作区现场 ${itemId}`], '停放提交');
      parked = true;
    } catch (e) {
      // 提交失败：把暂存退掉（改动回到未提交形态，不丢内容），如实回报
      try { f_gitRaw(rec.path, ['reset']); } catch (e2) { console.warn(`停放失败后退暂存失败（忽略，保留现场）：${e2.message}`); } // 不掩盖原始错误
      error = f_clip(String(e && e.message ? e.message : e), REASON_MAX_CHARS);
    }
  }
  if (parked) {
    const sha = f_gitRaw(rec.path, ['rev-parse', 'HEAD']).stdout.trim();
    const exists = f_gitRaw(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${bookmark}`]).status === 0;
    try {
      if (exists) {
        // 重复停放：书签前移到最新提交（内存 Git 不支持 -f 时如实回报，不影响现场保留）
        const mv = f_gitRaw(root, ['branch', '-f', bookmark, sha]);
        if (mv.status !== 0) throw new i_AtbError(`书签分支前移失败：${String(mv.stderr || mv.stdout || '').trim()}`);
      } else {
        f_gitOk(root, ['branch', bookmark, sha], `创建书签分支 ${bookmark}`);
      }
      rec.bookmark = bookmark;
      rec.bookmarkCommit = sha;
    } catch (e) {
      parked = false;
      error = f_clip(String(e && e.message ? e.message : e), REASON_MAX_CHARS);
    }
  }
  if (parked) {
    rec.state = 'parked';
    rec.reason = f_clip(String(reason || ''), REASON_MAX_CHARS) || null;
    delete rec.syncConflicts;
  } else {
    // 停放失败：工作区保持原样（状态仍在途），原因记录供后续停放 / 收口再试
    rec.state = rec.state === 'parked' ? 'parked' : 'active';
    rec.reason = f_clip(`停放失败：${error || '未知原因'}`, REASON_MAX_CHARS);
  }
  f_saveWorktree(dataDir, rec);
  return { ok: parked, bookmark: parked ? bookmark : (rec.bookmark || bookmark), error };
}

// 内部：包内协作——REQ-20261204-005 待测试条目人工直退已接受（交回分析）的工作区停放，
// CLI status 命令与看板服务端共用（避免两处漂移）：条目有工作区记录时按「交回分析：人工
// 退回已接受」原因停放（与 atb return-analysis 同一停放通道 i_parkWorktree）；没有工作区
// 记录时整体跳过（返回 skipped，不新建工作区记录、无残留）。与 i_parkWorktree 同契约：
// 永不抛错，停放失败返回 ok:false 与原因，由调用方如实提示、不阻断已完成的退回流转。
export function i_parkWorktreeForReturnToAccepted({ dataDir, projectRoot, itemId }) {
  if (!i_readWorktree(dataDir, itemId)) return { skipped: true };
  return i_parkWorktree({ dataDir, projectRoot, itemId, reason: '交回分析：人工退回已接受' });
}

// ---------- 上报前现场收编（REQ-20261128-001 SPEC-02） ----------

// 内部：包内协作——上报同步前把工作区里的未提交改动（含未跟踪、不含被忽略文件）按停放
// 待遇提交为现场保存提交。软重置合回会把临时提交重新按 doc / test / 业务分组重提，所以
// 现场提交不进来源分支线性历史。作用：同步（merge 目标分支）不再被未提交改动绊住，同步
// 时 Git 里的工作区版本已包含全部现场（BUG-20261125-004 场景）。工作区干净时无操作。
// 永不抛错：提交失败退掉暂存（改动回到未提交形态，不丢内容），返回 ok:false 与原因，
// 由调用方如实提示——后续同步冲突照旧抛错升级，未提交改动仍由合回分组提交兜底。
export function i_saveWorktreeScene({ dataDir, projectRoot, itemId }) {
  const rec = i_readWorktree(dataDir, itemId);
  const root = path.resolve(projectRoot);
  if (!rec || !f_isValidWorktreeDir(root, rec)) return { ok: false, saved: false, error: '工作区不存在或已失效' };
  const dirty = String(f_gitRaw(rec.path, ['status', '--porcelain']).stdout || '').trim();
  if (!dirty) return { ok: true, saved: false };
  // 未解决冲突（存在未合并路径）时不收编：把冲突标记提交成现场会把半成品固化进 Git。
  // 交由既有冲突流程如实报错（merge 拒绝未完成的合并），由人在工作区解决后重新上报。
  const unmerged = f_gitRaw(rec.path, ['diff', '--name-only', '--diff-filter=U']);
  if (unmerged.status === 0 && String(unmerged.stdout || '').trim()) {
    return { ok: false, saved: false, error: '工作区存在未解决冲突，跳过现场保存；请先在解决冲突后重新上报' };
  }
  try {
    f_gitOk(rec.path, ['add', '-A', '--', '.'], '暂存工作区改动');
    f_gitOk(rec.path, ['commit', '-q', '-m', `chore: 上报前保存现场 ${itemId}`], '现场保存提交');
    return { ok: true, saved: true };
  } catch (e) {
    try { f_gitRaw(rec.path, ['reset']); } catch (e2) { console.warn(`现场保存失败后退暂存失败（忽略，保留现场）：${e2.message}`); } // 不掩盖原始错误
    return { ok: false, saved: false, error: f_clip(String(e && e.message ? e.message : e), REASON_MAX_CHARS) };
  }
}

// ---------- 合回（SPEC-03、SPEC-05） ----------

// 仓库根第一层文档判定（与 git-flow 收口同口径）：相对仓库根无目录分隔且 .md 结尾；
// REQ-20261220-007 起无扩展名的根目录 LICENSE 同口径视为根第一层文档。
const f_isRootLevelDoc = (p) => {
  const rel = String(p || '');
  return rel !== '' && !rel.includes('/') && (rel.toLowerCase().endsWith('.md') || rel === 'LICENSE');
};

// REQ-20261216-001：产品文档名单原为仓库根第一层七类标准键及其语言变体（与守卫
// scripts/state-guard.mjs 的产品文档豁免同一份形态，SPEC-01）。
// BUG-20261217-023：收口侧文档判定改按位置（f_isPositionDocConfigPath），该名单在收口分组
// 中不再使用；守卫侧对 atb 本仓仍按名单口径（SPEC-02）。

// BUG-20261217-023（SPEC-02 / SPEC-03）：文档与配置按位置判定——仓库内任意位置的 .md 与常见
// 配置文件（扩展名 .json、.yaml/.yml、.toml、.ini/.cfg/.conf、.xml/.plist、.properties、
// .editorconfig）都算；唯一排除 agent-team-board/ 目录全部内容（条目数据与应用数据，另有
// 规则）；疑似密钥文件按文件名（basename）强制排除——命中 .env* 前缀、*.pem / *.key 后缀或
// 含 credential 子串即排除，不做目录逐级匹配，排除优先于扩展名白名单（收口不进 doc 组）。
const f_isSecretBaseName = (name) =>
  /^\.env/i.test(String(name || '')) || /\.(?:pem|key)$/i.test(String(name || ''))
  || /credential/i.test(String(name || ''));

const f_CONFIG_EXT_RE = /\.(?:json|ya?ml|toml|ini|cfg|conf|xml|plist|properties)$/i;

function f_isPositionDocConfigPath(p) {
  const rel = String(p || '');
  if (!rel || rel === 'agent-team-board' || rel.startsWith('agent-team-board/')
    || rel === 'docs/agent-team-board' || rel.startsWith('docs/agent-team-board/')) return false;
  const base = rel.split('/').at(-1);
  if (f_isSecretBaseName(base)) return false;
  if (rel.toLowerCase().endsWith('.md')) return true;
  if (base === '.editorconfig') return true;
  return f_CONFIG_EXT_RE.test(base);
}

// 内部：包内协作（BUG-20261221-008 EXPECT-03）——延迟合回模式的上报回执在报告时预判根文档
// 去向，给本单改动的每个根第一层文档一条 { rel, destination }，destination 恒为
// 'dev-doc-group'（BUG-20261222-015：「暂不进 dev」反向声明与带回主仓路径已下线，根第一层
// 文档改动一律随本单文档组进 dev，清单保留只为逐个点名承载提交）。根文档集合不能只读工作区
// porcelain：report 在写报告前已把未提交改动收编为现场保存提交并同步 dev（core.mjs），
// 回执装配时 porcelain 只剩条目目录内报告，读 porcelain 恒为空（重新分析轮定位的机制顺序
// 缺陷）。改取「本单改动差集」的同一来源——当前未提交改动 + 工作分支自认领基点（base，
// 认领时的 baseCommit）以来的最终差异（现场保存提交与普通提交都在分支上，与合回分组
// f_reportedChangeSet 同口径）。此刻合回提交尚不存在，不带 hash；准确去向（含承载提交
// hash 与主题）随串行合回结果与 `atb commit log <单号>` 可查。工作区读取失败按空清单处理，
// 回执不因此失败；无认领基点时退化到只看未提交改动（旧记录兼容，宁可少列不误列）。
export function i_rootDocDestinationsOf({ wtPath, base }) {
  if (!wtPath) return [];
  try {
    const dirty = [...f_porcelainPathsOf(wtPath)];
    const changed = new Set(dirty);
    if (base) for (const p of f_branchDiffPathsOf(wtPath, base)) changed.add(p);
    return [...changed].filter((p) => f_isRootLevelDoc(p)).sort()
      .map((rel) => ({ rel, destination: 'dev-doc-group' }));
  } catch {
    return [];
  }
}

// 条目目录归属（相对仓库根）：agent-team-board/data/{requirements,bugs}/<ID>/ 前缀。
// confirmations.md / decisions.md 是应用数据留痕（已迁 runtime），其删除/变更归板级共享
// ——与 git-flow 收口归属同口径（出库迁移随执行迁移的单收口提交，不因原路径在他条目目录被排除）。
const TRACE_DOC_BASENAMES = new Set(['confirmations.md', 'decisions.md']);

function f_owningItemIdOf(p) {
  const m = /^agent-team-board\/data\/(?:requirements|bugs)\/((?:REQ|BUG)-\d{8}-\d{3,})(?:\/|$)/.exec(String(p || ''));
  if (!m) return null;
  const tail = String(p).slice(m[0].length);
  if (tail && TRACE_DOC_BASENAMES.has(tail)) return null; // 板级共享：随本单 doc 组提交
  return m[1];
}

// 私有：一行 porcelain 状态输出涉及的路径。普通行是一个路径；带箭头的改名行（R  旧 -> 新）是
// 新旧两个路径——改名的一半是删除旧路径，只认新路径旧文件就会留在来源分支、工作区也清不掉
//（BUG-20261202-006）。真实 git 给含特殊字符的路径逐段加引号，箭头两侧分别去引号。
function f_porcelainLinePaths(line) {
  const f_unquote = (raw) => {
    const t = raw.trim();
    return t.length >= 2 && t.startsWith('"') && t.endsWith('"') ? t.slice(1, -1) : t;
  };
  const body = line.slice(3);
  const parts = body.includes(' -> ') ? body.split(' -> ') : [body];
  return parts.map(f_unquote).filter(Boolean);
}

// 私有：工作区当前未提交改动的路径（porcelain，含未跟踪）。
function f_porcelainPathsOf(wtPath) {
  const paths = new Set();
  const st = f_gitOk(wtPath, ['status', '--porcelain', '-uall'], '读取工作区改动');
  for (const line of String(st || '').split('\n')) {
    if (!line) continue;
    for (const p of f_porcelainLinePaths(line)) paths.add(p);
  }
  return paths;
}

// 汇总工作区相对 dev 的全部改动路径：未提交改动（porcelain）+ 工作分支 HEAD 相对目标分支的
// 最终差异（base 与 HEAD 两棵树比较的结果）。合回盘点只关心「合回后真正会落到 dev 上的差异」：
// 中间提交里加过、后来又被移除的路径最终差异为空，不再进入名单——这类路径留在磁盘上的软链接 /
// 目录形态不能卡住合回（BUG-20261212-012）。书签停放过的现场以草稿提交形态存在，其内容变化都
// 体现在最终差异里，不会漏。base 缺省为目标分支提交。
// 列差异时关掉改名识别（--no-renames）：真实 git 对改名只列新路径，旧路径的删除会因此
// 漏出改动清单（BUG-20261202-006）；关掉后改名一律列成「旧路径 + 新路径」两行。
function f_changedPathsOf(wtPath, target, base = target) {
  const paths = f_porcelainPathsOf(wtPath);
  for (const p of f_branchDiffPathsOf(wtPath, base)) paths.add(p);
  return [...paths];
}

// 私有：工作分支 HEAD 相对 base 的最终差异路径（git diff --name-only --no-renames <base> HEAD，
// 见 f_changedPathsOf 说明）。不按提交历史逐个列出：历史名单会把「加过又移除」的路径也收进来，
// 而它们已不在最终差异里（BUG-20261212-012）。
function f_branchDiffPathsOf(wtPath, base) {
  const paths = new Set();
  const diff = f_gitRaw(wtPath, ['diff', '--name-only', '--no-renames', `${base}`, 'HEAD']);
  if (diff.status === 0) {
    for (const line of String(diff.stdout || '').split('\n')) {
      const t = line.trim();
      if (t) paths.add(t);
    }
  }
  return paths;
}

// 私有：合回整理提交的分组依据 = 上报时未提交改动快照 + 工作分支 HEAD 相对 regroupBase 的
// 最终差异（同 f_changedPathsOf 口径，BUG-20261212-012）。不再读取软重置前后工作区的临时未提交
// 形态：现场收编到快进之间新出现的文件不属于已核验内容，不能混进提交计划，由整理提交后的
// 兜底闸拦截（BUG-20261203-006）。最终差异里已不存在的路径没有任何可提交内容，不进计划——
// 否则按路径点名 git add 会被 .gitignore 拒绝、合回改以「整理提交时 Git 写入失败」卡住。
function f_reportedChangeSet(wtPath, base, reportedDirty) {
  const paths = new Set(reportedDirty);
  for (const p of f_branchDiffPathsOf(wtPath, base)) paths.add(p);
  return paths;
}

// 私有：分支上从 dev 最新提交起、排在最前面的连续「系统条目文档提交」（REQ-20261201-003）。
// 上报前的规格映射核对会把本轮条目文档先提交到条目分支，主题固定为「doc: 标题 单号」、路径
// 全在条目目录内——这本身就是合规的 doc 组提交。只有当分支上其余提交（现场保存等）也全都
// 只动条目目录、没有任何源码或测试改动时，这些提交才原样保留，其后的提交软重置后重提：
// 内容与 dev 上原版本相同的文档（例如被拦下后又改回原样）只有这样才能以 doc 提交的形式留在
// 来源分支历史里。分支上一旦有源码 / 测试改动，照旧把全部提交软重置后按 doc / test / 业务
// 各重提一组（REQ-20261125-005 的标准分组不变）。返回按时间升序；不满足时为空表。
function f_keptItemDocCommits(wtPath, target, itemRel, subject) {
  const log = f_gitRaw(wtPath, ['log', '--format=%H%x00%P%x00%s', '--name-only', '--no-renames', `${target}..HEAD`]);
  if (log.status !== 0) return [];
  const commits = []; // 解析期间 [0] 是当前（最新）提交；解析完按时间升序
  for (const line of String(log.stdout || '').split('\n')) {
    if (!line.includes('\0')) {
      const t = line.trim();
      if (t && commits.length) commits[0].paths.push(t);
      continue;
    }
    const [hash, parents, text] = line.split('\0');
    commits.unshift({ hash, parents: parents.trim().split(/\s+/).filter(Boolean), subject: text, paths: [] });
  }
  if (!commits.length) return [];
  // 分支上有合并提交或任何条目目录之外的改动：走标准软重置重提。
  if (commits.some((commit) => commit.parents.length > 1 || !commit.paths.length
    || !commit.paths.every((p) => p.startsWith(`${itemRel}/`)))) return [];
  const kept = [];
  for (const commit of commits) {
    if (commit.subject !== subject) break;
    kept.push(commit);
  }
  return kept;
}

// REQ-20261216-001（SPEC-04 / SPEC-05）：区分「Agent 已提交」与「上报时仍未提交」的文档路径。
// 上报时（i_report）系统先把工作区未提交改动收编为「chore: 上报前保存现场」提交，到合回时
// 这些路径已在工作分支上——不能据此认定是 Agent 的合规提交。判定口径：改动范围
//（regroupBase..HEAD 最终差异）里、上报时快照（reportedDirty）外的文档，只有出现在非现场
// 保存提交（Agent 合规提交的过程提交等）里的才算「已提交」。
// BUG-20261217-023（SPEC-07）：「已提交随收口进 doc 组」的范围为按位置判定的文档与配置
//（f_isPositionDocConfigPath：任意位置 .md 与常见配置文件，排除 agent-team-board/ 目录与
// 疑似密钥文件）——根第一层 .md（含非标准命名如 FEATURE.md）与子目录的文档、配置，凡已在
// 工作分支普通提交里的都进 doc 组。BUG-20261222-015 起根第一层文档的未提交改动同样一律随
// doc 组进 dev（「暂不进 dev」反向声明已下线），本集合对根第一层文档不再有分流作用，仅供
// 子目录文档与配置区分「已提交进 doc 组」与「未提交按业务组随本单提交」。
function f_committedRootDocsOf({ wtPath, base, itemId, reportedDirty, changed }) {
  const sceneSubject = `chore: 上报前保存现场 ${itemId}`;
  const commits = []; // 解析期间 [0] 是当前（最新）提交；解析完按时间升序
  const log = f_gitRaw(wtPath, ['log', '--format=%s%x00', '--name-only', '--no-renames', `${base}..HEAD`]);
  if (log.status === 0) {
    for (const line of String(log.stdout || '').split('\n')) {
      if (!line.includes('\0')) {
        const t = line.trim();
        if (t && commits.length) commits[0].paths.push(t);
        continue;
      }
      const [subject] = line.split('\0');
      commits.unshift({ subject, paths: [] });
    }
  }
  const sceneOnly = new Set();
  const workPaths = new Set();
  for (const commit of commits) {
    const target = commit.subject === sceneSubject ? sceneOnly : workPaths;
    for (const p of commit.paths) target.add(p);
  }
  const dirty = new Set(reportedDirty);
  const committed = new Set();
  for (const p of changed) {
    if (dirty.has(p)) continue;
    if (!f_isRootLevelDoc(p) && !f_isPositionDocConfigPath(p)) continue; // 只看文档与配置（按位置判定）
    if (sceneOnly.has(p) && !workPaths.has(p)) continue; // 仅现场保存提交：上报时仍未提交，不算 Agent 已提交（BUG-20261222-015：根第一层文档去向不再依赖本集合，子目录文档与配置以此区分）
    committed.add(p);
  }
  return committed;
}

// 分组（与收口规范一致）：看板数据路径（含本单条目目录）→ doc；统一解析的测试目录
//（REQ-20261203-001，与确认复验同口径；BUG-20261217-019 起项目配置声明与任务设置经
// i_resolveTestDirs 取并集，都解析不到回落 scripts/tests）→ test；其余 → 业务组。别的条目
// 目录里的改动不卷入本单提交，原样带回看板目录保持未提交（不丢失）。
// BUG-20261221-008（EXPECT-01/02，默认值翻转）→ BUG-20261222-015（声明下线）：根第一层文档
// 改动一律随本单 doc 组进 dev——「暂不进 dev」反向声明与旧「显式进 dev」登记标记均已删除，
// 条目 README 里的同形行只是普通 HTML 注释，不再有解析分支；未提交默认、已提交
//（REQ-20261216-001 / BUG-20261217-023）同归 doc 组，「带回主仓保持未提交」的 rootDocs
// 分组随声明一并下线。
// BUG-20261217-023（SPEC-07）：已提交集合（committedRootDocs）已按位置判定预过滤——工作分支
// 上已合规提交的文档与配置（任意位置 .md 与常见配置文件，排除 agent-team-board/ 目录与疑似
// 密钥文件，含非标准命名的根第一层文档如 FEATURE.md）随收口 doc 组进 dev；根第一层文档去向
// 已不依赖该集合，它只对子目录文档与配置生效。
function f_groupChangedPaths(projectRoot, itemId, paths, committedRootDocs = new Set()) {
  const testDirs = i_resolveTestDirs(projectRoot);
  const groups = { doc: [], test: [], biz: [], returned: [] };
  for (const p of paths) {
    if (f_isRootLevelDoc(p)) {
      // BUG-20261222-015：未提交默认与已提交一律随本单 doc 组进 dev（暂不进 dev 出口已下线）
      groups.doc.push(p);
      continue;
    }
    if (f_isPositionDocConfigPath(p) && committedRootDocs.has(p)) { groups.doc.push(p); continue; } // BUG-20261217-023：已提交子目录文档与配置进 doc 组（疑似密钥不在集合内，排除在源头生效）
    if (p.startsWith('agent-team-board/') || p.startsWith('docs/agent-team-board/')) {
      const owner = f_owningItemIdOf(p);
      if (owner && owner !== itemId) { groups.returned.push(p); continue; }
      groups.doc.push(p);
      continue;
    }
    if (i_isTestPath(p, testDirs)) groups.test.push(p);
    else groups.biz.push(p);
  }
  for (const key of Object.keys(groups)) groups[key].sort();
  return groups;
}

// 私有：主仓（目标分支检出目录）里本单条目目录未提交文档的收编提交（REQ-20261128-001
// SPEC-02 兜底闸）：pathspec 限定条目目录（目录即归属，与合回 doc 组同口径），主题
// 「doc: 标题 单号」，只 commit 不 push。目录外、基线外的文件一律不碰（沿用
// BUG-20261125-001 EXPECT-02 口径）。无差异跳过，不产生空提交；提交失败抛错——由
// f_mergeBack 转为合回失败（现场保留可重试），不静默吞掉。
function f_collectBoardItemDocs(dir, itemRel, itemId, title) {
  const dirty = String(f_gitRaw(dir, ['status', '--porcelain', '-uall', '--', itemRel]).stdout || '');
  if (!dirty.trim()) return null;
  const commit = i_commitPaths(dir, [itemRel], `doc: ${title} ${itemId}`);
  const invalid = i_validateCommitSubject(commit.subject, itemId);
  if (invalid) throw new i_AtbError(`条目文档提交消息不合规：${invalid}`);
  return commit;
}

// 合回账本（与 git-flow 自动提交账本同形：runtime/commits/runs/<runId>/run.json，
// phase=committed 供「已提交」徽标与 atb commit log 使用）。无提交不落账。
function f_writeMergeLedger(dataDir, { itemId, title, commits, runId }) {
  if (!commits.length) return null;
  const d = new Date();
  const p2 = (n) => String(n).padStart(2, '0');
  const ledgerRunId = `run-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}-${crypto.randomBytes(2).toString('hex')}`;
  const dir = path.join(dataDir, 'runtime', 'commits', 'runs', ledgerRunId);
  fs.mkdirSync(dir, { recursive: true });
  i_writeJsonAtomic(path.join(dir, 'run.json'), {
    version: 1,
    runId: ledgerRunId,
    batchId: runId ? `auto:${runId}` : 'auto:worktree-merge',
    itemId,
    itemTitle: title,
    owner: 'auto-commit',
    phase: 'committed',
    createdAt: f_nowIso(),
    finishedAt: f_nowIso(),
    reason: null,
    summary: '独立工作区收口合回来源分支（REQ-20261125-005）',
    commits,
    autoForRun: runId || null,
  });
  // REQ-20261215-003 SPEC-01：合回落账成功（账本落 phase=committed）那一刻，把条目从开发中
  // 自动置为已合入，历史留痕「代码合回 dev，自动置为已合入」——单条上报收口、批量合回、
  // 重试合回与确认补交的合回都经本函数落账，置状态在同一入口接线（幂等：已合入 / 其他状态
  // 原样跳过；置状态失败不阻断合回结果，启动存量迁移兜底补齐）。
  // BUG-20261219-001：真实置为已合入后（幂等跳过不触发）经登记钩子刷新版本稳定性——CLI 合回
  // 不经网页状态流转接口，未发布版本的旧未稳定判定在落账这一刻补上首次重判；刷新失败只留警告，
  // 不改变合回结果（失败遗留的旧判定由下一次读取补判定自愈）。
  try {
    const merged = i_markItemMerged(dataDir, itemId);
    if (merged.changed) i_runPostMergeHooks(dataDir, itemId);
  } catch (error) {
    console.warn(`合回落账后置为已合入失败（${itemId}，启动迁移兜底）：${error.message}`);
  }
  return ledgerRunId;
}

// REQ-20261211-007 特性开关登记：识别本单条目 README 的机器标记行（创建需求单时写入描述），
// 把登记文件（agent-team-board/data/requirements/feature-flags.json）的新增 / 移除落成工作
// 分支上的一笔提交——随后随快进进 dev（提交主题带本单单号，收口规范同口径）。普通条目无
// 标记行时不做任何事、返回 null。抛错由调用方承接（README 异常流程：登记失败不阻断合回
// 主流程，错误在收口输出可见，重复合回按幂等口径补登记）。重试场景（上一轮合回在快进前
// 失败）的软重置会撤销上一笔登记提交，本函数按幂等口径重新计算并重提，不产生重复记录或
// 空提交。
// 私有：只在本文件使用。
function f_syncFeatureFlagRegistry(worktreePath, dataDir, itemRel, itemId) {
  let readme;
  try {
    readme = fs.readFileSync(path.join(worktreePath, itemRel, 'README.md'), 'utf8');
  } catch {
    return null; // 条目 README 读不到（异常目录）：按非特性开关单处理
  }
  const mark = i_featureFlagMarkOf(readme);
  if (!mark) return null;
  const wtBoardDir = path.join(worktreePath, 'agent-team-board');
  const registry = i_readFeatureFlagRegistry(wtBoardDir);
  if (registry.state === 'broken') throw new i_AtbError(`登记文件损坏，无法登记：${registry.reason}`);
  const flags = registry.flags;
  let changed = false;
  if (mark.kind === 'add') {
    let sourceTitle = '';
    try {
      sourceTitle = i_readStatus(i_resolveItemDir(dataDir, mark.sourceReq).dir).title || '';
    } catch { sourceTitle = ''; } // 原单不可读（已删/损坏）：标题留空，登记仍按编号成立
    changed = i_appendFeatureFlag(flags, { sourceReq: mark.sourceReq, sourceTitle, flagReq: itemId, addedAt: f_nowIso() });
    if (!changed) return null; // 幂等：同一需求单重复合回不产生重复记录
  } else {
    changed = i_removeFeatureFlags(flags, mark.removals.map((r) => r.flagReq));
    if (!changed) return null; // 待移除记录不存在时如实跳过（README SC-6 异常流程）
  }
  i_writeFeatureFlagRegistry(wtBoardDir, flags);
  const subject = mark.kind === 'add' ? `chore: 登记特性开关 ${itemId}` : `chore: 移除特性开关登记 ${itemId}`;
  const invalid = i_validateCommitSubject(subject, itemId);
  if (invalid) throw new i_AtbError(`特性开关登记提交消息不合规：${invalid}`);
  return i_commitPaths(worktreePath, ['agent-team-board/data/requirements/feature-flags.json'], subject);
}

// 私有：文件指纹用于核对回带内容和识别等待期间新增的修改。
function f_cleanupFileHash(file) {
  try {
    if (!fs.lstatSync(file).isFile()) throw new i_AtbError(`不是可安全回带的常规文件：${file}`);
    return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}

// 私有：BUG-20261203-004——Git 已注销工作区但残留目录仍在时的重试清理。
// 残留只含与提交快照一致的文件、Git 忽略项或已失效的 .git 指针时，删除整个残留目录；
// 发现未入库的独有文件时抛错并指出路径，保留现场待人工处理。
// Git 的 check-ignore 不认仓库外路径，忽略判定用残留目录内的相对路径在看板目录执行
// （工作区本就是该仓库的检出，忽略规则的相对结构一致）。
function f_pruneUnregisteredResidue(root, rec) {
  const { mergedTip } = rec.cleanup;
  const snapshot = new Map(rec.cleanup.files.map(entry => [entry.rel, entry.source]));
  const unexpected = [];
  const walk = dir => {
    for (const name of fs.readdirSync(dir)) {
      const file = path.join(dir, name);
      const rel = path.relative(rec.path, file);
      // 工作区注销后残留的 .git 指针文件不再指向任何登记，属 Git 自身机械文件，可安全删除。
      if (rel === '.git') continue;
      if (fs.lstatSync(file).isDirectory()) { walk(file); continue; }
      const ignored = f_gitRaw(root, ['check-ignore', '--', rel]).status === 0;
      if (ignored) continue;
      // 基线：合回快照登记的指纹，或合回提交树里的内容（cleanup.files 只登记文档与回带文件）。
      // 非常规文件（软链接等）无法按内容比对，一律视为独有内容。
      const isFile = fs.lstatSync(file).isFile();
      const committed = isFile
        ? (() => { const r = f_gitRaw(root, ['show', `${mergedTip}:${rel}`]); return r.status === 0 ? r.stdout : null; })()
        : null;
      const matches = committed !== null
        && (snapshot.get(rel) === f_cleanupFileHash(file) || committed === fs.readFileSync(file, 'utf8'));
      if (!matches) unexpected.push(rel);
    }
  };
  walk(rec.path);
  if (unexpected.length) throw new i_AtbError(`残留含未入库的独有文件：${unexpected.join('、')}`);
  fs.rmSync(rec.path, { recursive: true, force: true });
}

// 私有：文本内容的 sha256 指纹（带回解析用，与 f_cleanupFileHash 同算法）。
function f_contentHash(text) {
  return crypto.createHash('sha256').update(Buffer.from(String(text ?? ''), 'utf8')).digest('hex');
}

// 私有：按换行切分并保留行尾（带回解析的三方合并输入；末行可能无换行符，合并后 join('') 精确保留）。
const f_splitLines = (text) => String(text ?? '').split(/(?<=\n)/);

// 私有：恢复合并基线（BUG-20261222-014）——带回文件按分组规则不进任何提交，mergedTip 树里该
// 文件即合回时主仓版本；基线指纹必须等于 destination 才可信。destination 为 null（工作区新增
// 文件）时基线为空；git show 取不到或内容指纹对不上（合回时主仓对该文件本就带未提交改动等）
// 返回 null，按冲突处理——宁可让人工看两份内容，不用错误基线合并出错误结果。
function f_cleanupMergeBase(root, rec, entry) {
  if (entry.destination === null) return '';
  const show = f_gitRaw(root, ['show', `${rec.cleanup.mergedTip}:${entry.rel}`]);
  if (show.status !== 0) return null;
  const text = String(show.stdout || '');
  return f_contentHash(text) === entry.destination ? text : null;
}

// 私有：冲突受理时把工作区版本另存备份（BUG-20261222-014，EXPECT-02）——备份在
// runtime/workspaces/<ID>.merge-backup/ 下（应用数据，不进 git，清理完成后保留，人工并入后自行
// 删除）；只写一次，存在即不覆盖。
function f_backupWorktreeVersion(dataDir, rec, entry) {
  const backup = path.join(dataDir, 'runtime', 'workspaces', `${rec.itemId}.merge-backup`, entry.rel);
  if (fs.existsSync(backup)) return backup;
  fs.mkdirSync(path.dirname(backup), { recursive: true });
  fs.copyFileSync(path.join(rec.path, entry.rel), backup);
  return backup;
}

// 私有：带回解析（BUG-20261222-014，重写原「仅在源文件和目的文件仍与合回时一致的情况下执行回带」）。
// 清理记录里每个带回文件按当前指纹状态重新解析决策，重复重试结果一致（幂等）：
// 1. 主仓当前内容等于工作区版本（source）→ 已带回 / 一致，跳过；
// 2. 上轮已标记 conflict 的文件：主仓仍等于冲突时指纹 → 人工未处理，维持冲突（幂等无副作用）；
//    主仓已变 → 视为人工已按指引把合并结果写入主仓，按主仓现状受理该文件（工作区版本另存备份）；
// 3. 上轮已受理（resolvedConflict）的文件：主仓内容归人工所有，跳过不再解析（保证收敛）；
// 4. 工作区版本漂移（正常流程不会发生）→ 保持原口径抛「文件有新的改动，无法安全带回」人工核对；
// 5. 主仓仍等于合回时指纹（destination）→ 原口径带回：删除类删除主仓文件、内容类复制带回；
// 6. 删除类改动遇主仓被改（EXPECT-03）→ 不自动删除，保留主仓内容并点名（keptMain），交复验如实反映；
// 7. 内容改动遇主仓被改（EXPECT-01/02）→ 以合并基线做三方合并（node-diff3 行级合并；基线取不到、
//    二进制含空字节或行级冲突时按冲突处理）：合并结果已包含在主仓现状 → 不写盘直接受理；否则把
//    合并结果写回主仓文件（保持未提交形态，不进任何提交）并记 mergedHash。
// 所有决策写回 rec.cleanup.files 并保存记录（存在冲突时先落地其余文件的决策再统一抛「带回冲突」，
// 不因单个冲突丢掉其余文件的解析结果）。返回 { conflictFiles, keptMainFiles, resolvedConflicts,
// mainExpect }——mainExpect 为脏核对的主仓预期指纹表（Map：rel → 指纹或 null；缺项 = 该文件主仓
// 内容归人工 / 他人所有，跳过指纹核对）。
function f_restoreCleanupFiles(root, rec, dataDir) {
  const conflictFiles = [];
  const keptMainFiles = [];
  const resolvedConflicts = [];
  const mainExpect = new Map();
  for (const entry of rec.cleanup.files) {
    const src = path.join(rec.path, entry.rel);
    const dest = path.join(root, entry.rel);
    const current = f_cleanupFileHash(dest);
    if (current === entry.source) { // 已带回 / 一致（原口径，幂等；删除场景两侧都是 null）
      mainExpect.set(entry.rel, entry.source);
      continue;
    }
    if (entry.conflict) { // 上轮冲突：人工未处理维持失败（幂等），处理过按主仓现状受理
      if (current === entry.conflictHash) { conflictFiles.push(entry.rel); continue; }
      const backup = f_backupWorktreeVersion(dataDir, rec, entry);
      entry.resolvedConflict = { backup, resolvedAt: f_nowIso() };
      entry.resolvedHash = current;
      resolvedConflicts.push({ rel: entry.rel, backup });
      continue;
    }
    if (entry.resolvedConflict) continue; // 已受理：主仓内容归人工，跳过（保证收敛）
    if (f_cleanupFileHash(src) !== entry.source) { // 工作区漂移（原口径）
      throw new i_AtbError(`文件有新的改动，无法安全带回：${entry.rel}`);
    }
    if (current === entry.destination) { // 主仓未被改动：原口径带回
      if (entry.source === null) fs.unlinkSync(dest);
      else {
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(src, dest);
      }
      mainExpect.set(entry.rel, entry.source);
      continue;
    }
    if (entry.source === null) { // 删除遇主仓被改（EXPECT-03）：保留主仓内容并点名
      entry.keptMain = true;
      keptMainFiles.push(entry.rel);
      continue;
    }
    // 内容改动遇主仓被改（EXPECT-01/02）：三方合并
    const baseText = f_cleanupMergeBase(root, rec, entry);
    const mainBuf = current === null ? Buffer.from('') : fs.readFileSync(dest);
    const workBuf = fs.readFileSync(src);
    const binary = [mainBuf, workBuf].some(buf => buf.includes(0))
      || (baseText !== null && baseText.includes('\u0000'));
    if (baseText === null || binary) { // 基线取不到 / 二进制：按冲突处理（主仓零改动）
      entry.conflict = true;
      entry.conflictHash = current;
      conflictFiles.push(entry.rel);
      continue;
    }
    const regions = diff3Merge(f_splitLines(mainBuf.toString('utf8')), f_splitLines(baseText), f_splitLines(workBuf.toString('utf8')));
    if (regions.some(r => r.conflict)) { // 行级冲突：按冲突处理（主仓零改动）
      entry.conflict = true;
      entry.conflictHash = current;
      conflictFiles.push(entry.rel);
      continue;
    }
    const mergedText = regions.map(r => r.ok.join('')).join('');
    const mergedHash = f_contentHash(mergedText);
    if (mergedHash !== current) { // 合并结果 ≠ 主仓现状：写回主仓（保持未提交，不进任何提交）
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, mergedText);
      entry.mergedHash = mergedHash;
    } // else 合并结果已完整包含在主仓现状（后续提交续写了同一批内容）：不重复写盘，直接受理
    mainExpect.set(entry.rel, mergedHash);
  }
  f_saveWorktree(dataDir, rec); // 决策持久化（冲突标记 / 合并指纹 / 保留标记），重试幂等可复算
  return { conflictFiles, keptMainFiles, resolvedConflicts, mainExpect };
}

// 私有：删除引用前核对指向及检出位置；旧值作为 Git 的原子比较条件。
function f_removeCleanupRef(root, branch, expected) {
  if (!branch) return;
  const ref = `refs/heads/${branch}`;
  const actual = f_gitRaw(root, ['rev-parse', '--verify', '--quiet', ref]);
  if (actual.status === 1) return;
  if (actual.status !== 0) throw new i_AtbError(`无法核验分支：${branch}`);
  if (!expected || String(actual.stdout).trim() !== expected) {
    throw new i_AtbError(`分支 ${branch} 的指向无法核对，已保留`);
  }
  if (f_targetCheckout(root, branch)) throw new i_AtbError(`分支 ${branch} 仍被工作区检出`);
  f_gitOk(root, ['update-ref', '-d', ref, expected], `删除分支 ${branch}`);
}

// ---------- REQ-20261220-004 受保护路径拦截与收口守卫版本（同步 / 异步两体共用） ----------

// 私有（SPEC-06 / BUG-20261224-001 修订）：收口守卫配置「暂换对象」判定——验证期间临时换成
// 目标分支版本的文件。范围只剩根目录 package.json（lint 脚本声明；暂换版按
// f_stagedManifestContentOf 合成依赖段）。ESLint 配置（eslint.config.* / .eslintrc*）不再暂换：
// 往配置里加登记（规则选项清单、行内豁免清单）是合法改动，登记只存在于工作区版配置里，暂换成
// dev 版后源码里依赖登记的写法（如已登记的行内豁免注释）必报错、条目永远无法自动合回；配置松紧
// 改由人工确认把关（见 f_eslintConfigPathOf 与 f_protectedInterceptOf）。其余验证命令（登记用例等）
// 不读 package.json，不在恢复范围。
function f_guardConfigPathOf(rel) {
  return String(rel || '').replace(/\\/g, '/') === 'package.json';
}

// 私有（BUG-20261224-001）：ESLint 配置文件判定（任意层级）——这类文件决定规则松紧，本单改动集
// 含它们时合回一律先转人工确认差异（内置判定，不依赖项目是否配置受保护路径清单）；人工确认后
// 合回前验证直接用工作区版配置。范围与原暂换名单一致：eslint.config.(mjs|js|cjs|ts) 与
// .eslintrc（含带后缀变体）。
function f_eslintConfigPathOf(rel) {
  const base = String(rel || '').replace(/\\/g, '/').split('/').pop();
  return /^eslint\.config\.(mjs|js|cjs|ts)$/.test(base) || /^\.eslintrc(\.(js|cjs|mjs|json|yaml|yml))?$/.test(base);
}

// 私有（SPEC-06）：目标分支提交上有没有声明 lint 脚本。工作区删掉 lint 脚本不能让收口静态
// 检查整段消失——收口 lint 是否存在以目标分支声明为准。目标分支读不到清单（无 package.json
// 或读取失败）时按「未声明」处理，与无清单项目的既有口径一致。
function f_targetHasLintScript(root, targetTip) {
  const show = f_gitRaw(root, ['show', `${targetTip}:package.json`]);
  if (show.status !== 0) return false;
  try {
    const manifest = JSON.parse(String(show.stdout || ''));
    return Boolean(manifest && typeof manifest === 'object' && manifest.scripts && manifest.scripts.lint);
  } catch {
    return false;
  }
}

// 私有（BUG-20261223-003 引入、BUG-20261224-003 反转方向）：package.json 的暂换版合成——
// 工作区版整体 + dev 版的 lint 守卫脚本声明（scripts.lint / scripts.pretest）按 dev 覆盖：dev 的
// scripts 对象声明了守卫键时一律取 dev 版（工作区改松或删除不能让收口检查放水，SPEC-06 守卫
// 语义），dev 未声明的键保留工作区声明；其余一切字段（test、test:coverage、scripts 其他项、
// 顶层 "//" 写法登记键、所有非 scripts 字段，含四个依赖段）都按工作区事实核对——守卫键是
// 收口逻辑实际消费的封闭集合，依赖声明是环境事实不是守卫松紧（BUG-20261223-003），测试脚本
// 与登记键同样按本单事实核对，读清单的登记用例不得在验证期间读到 dev 旧内容（BUG-20261224-003）。
// 工作区 scripts 段不是对象（损坏形态）时按「无 scripts」参与合成：守卫键仍按 dev 版写入，
// 其余 scripts 项为空——守卫优先。任一版清单 JSON 解析失败（损坏或不是对象）返回 null，调用方
// 退回整文件暂换口径（守卫优先）。
function f_stagedManifestContentOf(devRaw, workspaceRaw) {
  let dev = null;
  let workspace = null;
  try {
    dev = JSON.parse(String(devRaw ?? ''));
    workspace = JSON.parse(String(workspaceRaw ?? ''));
  } catch {
    return null;
  }
  const plain = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));
  if (!plain(dev) || !plain(workspace)) return null;
  const merged = { ...workspace };
  const devScripts = plain(dev.scripts) ? dev.scripts : {};
  const scripts = plain(merged.scripts) ? { ...merged.scripts } : {};
  for (const key of ['lint', 'pretest']) {
    if (devScripts[key] !== undefined) scripts[key] = devScripts[key];
  }
  merged.scripts = scripts;
  return `${JSON.stringify(merged, null, 2)}\n`;
}

// 私有（SPEC-06）：把本单改动过的守卫配置文件在验证期间暂换成目标分支版本，验证后还原。
// 暂换口径：目标分支上有该文件 → `git checkout <targetTip> -- 路径`（工作区与暂存区临时变为
// dev 版）；目标分支上没有（本单新增）→ 从磁盘临时移走（dev 版语义 = 该文件不存在）。
// 例外（BUG-20261223-003 引入、BUG-20261224-003 反转方向）：根目录 package.json 的暂换版按
// f_stagedManifestContentOf 合成「工作区版整体 + dev 版 lint 守卫脚本声明」——依赖声明与本单
// 改动的测试脚本、顶层 "//" 登记键等其他字段都按工作区事实核对，不再被暂换抹掉而误判；守卫
// 键（scripts.lint / scripts.pretest）仍按 dev 版生效，改松不能放水；清单任一版解析失败时退回
// 整文件暂换。
// 还原口径：磁盘内容按验证前快照写回（或删除），再 `git reset -q HEAD -- 路径` 对齐暂存区
// ——验证时点工作分支已被现场保存收编为干净状态，快照即 HEAD 内容，还原后工作区恢复干净。
// 恢复必须在 finally 中执行；进程中断留下的临时形态会以「未提交改动」出现在兜底闸，由人工
// 核对，不会静默进 dev。单个文件暂换失败不阻断验证（按工作区版本继续并留警告）。
function f_stageGuardConfigsForVerify(wtPath, targetTip, changedPaths) {
  const incoming = Array.isArray(changedPaths) ? changedPaths : [...(changedPaths || [])];
  const files = [...new Set(incoming.filter((p) => f_guardConfigPathOf(p)))];
  const snapshots = files.map((rel) => {
    const abs = path.join(wtPath, rel);
    let content = null;
    try { content = fs.readFileSync(abs, 'utf8'); } catch { content = null; }
    return { rel, abs, content };
  });
  const staged = [];
  for (const snap of snapshots) {
    try {
      // 目标分支上有没有该文件按 `git show <targetTip>:<路径>` 判定（读不到 = 不在那棵树里）。
      const devShow = f_gitRaw(wtPath, ['show', `${targetTip}:${snap.rel}`]);
      // BUG-20261223-003 / BUG-20261224-003：目标分支上有根目录 package.json 时，暂换版合成
      //「工作区版整体 + dev 版 lint 守卫脚本声明」（合成不了任一版清单解析失败时为 null，退回
      // 整文件暂换）；目标分支上没有 package.json（本单新增整个清单）维持「dev 版语义 = 文件
      // 不存在」的暂移口径不变。
      const synthesized = devShow.status === 0 && snap.rel === 'package.json'
        ? f_stagedManifestContentOf(devShow.stdout, snap.content)
        : null;
      if (devShow.status === 0) {
        f_gitOk(wtPath, ['checkout', targetTip, '--', snap.rel], '暂换守卫配置为目标分支版本');
        staged.push(snap);
        if (synthesized !== null) fs.writeFileSync(snap.abs, synthesized);
      } else {
        fs.rmSync(snap.abs, { force: true });
        staged.push(snap);
      }
    } catch (e) {
      console.warn(`守卫配置 ${snap.rel} 未能按目标分支版本验证（继续按工作区版本）：${f_clip(String(e && e.message ? e.message : e), 160)}`);
    }
  }
  return {
    files: staged.map((s) => s.rel),
    restore() {
      for (const snap of staged) {
        try {
          if (snap.content === null) fs.rmSync(snap.abs, { force: true });
          else {
            fs.mkdirSync(path.dirname(snap.abs), { recursive: true });
            fs.writeFileSync(snap.abs, snap.content);
          }
          f_gitRaw(wtPath, ['reset', '-q', 'HEAD', '--', snap.rel]);
        } catch (e) {
          console.warn(`守卫配置 ${snap.rel} 验证后还原失败（请人工核对工作区）：${f_clip(String(e && e.message ? e.message : e), 160)}`);
        }
      }
    },
  };
}

// 私有（SPEC-01/02/05/08 + BUG-20261224-001）：受保护路径拦截判定——改动集逐路径与清单匹配，
// 命中任一模式、清单文件自身被本单改动（含删除，清单内容没把自身登记进去也算），或清单存在但
// 无法解析（宁可误拦：全部改动视为命中）时，返回拦截结果；无清单或未命中返回 null。
// BUG-20261224-001：改动集含 ESLint 配置（任意层级，f_eslintConfigPathOf）时内置转人工确认——
// 配置就是规则松紧，不再由机器在验证期间暂换成 dev 版，改由人看过差异把关；该判定不依赖项目
// 是否配置受保护路径清单，否则没配清单的项目里这类改动会在无人过目的情况下按工作区版配置自动
// 合回。人工确认合回后合回前验证直接用工作区版配置（f_guardConfigPathOf 已不把它列为暂换对象）。
// allowProtected 为人工「确认合回」重入口径：越过本拦截，其余核验照常。
// 返回值带 listPath（命中的清单路径；内置 ESLint 判定无清单时为 null），供确认记录与界面如实
// 区分「清单命中」与「ESLint 配置内置确认」两类来源。
function f_protectedInterceptOf({ rec, changed, base, allowProtected = false }) {
  if (allowProtected) return null;
  const changedPaths = [...changed];
  const check = i_protectedCheckOf(rec.path, changedPaths);
  const eslintFiles = changedPaths.filter((p) => f_eslintConfigPathOf(p));
  if (!check.exists || (!check.unparsable && !check.hits.length)) {
    if (!eslintFiles.length) return null;
    const files = i_protectedDiffstat(rec.path, base, eslintFiles);
    const others = changedPaths.filter((p) => !f_eslintConfigPathOf(p));
    const head = `本次改动触及 ESLint 配置，须人工确认差异后才能合回：${eslintFiles.slice(0, 5).join('、')}${eslintFiles.length > 5 ? ` 等 ${eslintFiles.length} 个文件` : ''}；人工确认后合回前验证按工作区版配置执行`;
    const errorFull = [
      head,
      ...files.map((f) => `  ${f.path}  ${f.kind}${f.adds == null ? '' : `  +${f.adds} −${f.dels}`}`),
      `普通改动（整体一并确认，不拆分合回）：${others.join('、') || '无'}`,
    ].join('\n');
    return { listPath: null, unparsable: false, reason: f_clip(head, REASON_MAX_CHARS), errorFull, files, others };
  }
  const files = check.unparsable
    ? check.hits.map((p) => ({ path: p, adds: null, dels: null, kind: '待核对' }))
    : i_protectedDiffstat(rec.path, base, check.hits);
  // 清单命中或清单损坏的挂起里改动集还含 ESLint 配置时，原因同样点名（确认后不再暂换配置）。
  const eslintNote = eslintFiles.length
    ? `；本单改动触及 ESLint 配置（${eslintFiles.slice(0, 5).join('、')}），人工确认后合回前验证按工作区版配置执行`
    : '';
  const head = check.unparsable
    ? `受保护路径清单无法解析（${f_clip(check.error || '清单不可读', 80)}）：按「宁可误拦、不可漏放」本次改动整体转人工确认，修复清单后再处置${eslintNote}`
    : `本次改动触及受保护路径（清单 ${i_protectedListRel()}），须人工确认差异后才能合回：${check.hits.slice(0, 5).join('、')}${check.hits.length > 5 ? ` 等 ${check.hits.length} 个文件` : ''}${eslintNote}`;
  const errorFull = [
    head,
    ...files.map((f) => `  ${f.path}  ${f.kind}${f.adds == null ? '' : `  +${f.adds} −${f.dels}`}`),
    `普通改动（整体一并确认，不拆分合回）：${check.others.join('、') || '无'}`,
  ].join('\n');
  return { listPath: i_protectedListRel(), unparsable: check.unparsable, reason: f_clip(head, REASON_MAX_CHARS), errorFull, files, others: check.others };
}

// 私有：检查执行前后的输入，包括未暂存和未跟踪的本单文件。
function f_verificationInput(root, targetTip) {
  const sha = f_gitOk(root, ['rev-parse', 'HEAD'], '核对工作区提交').trim();
  const files = f_changedPathsOf(root, targetTip).sort().map(file => [file, f_cleanupFileHash(path.join(root, file))]);
  return JSON.stringify([sha, files]);
}

// 私有：检测合回前后的 Node 依赖输入，路径缺失也计入比较。
function f_dependenciesChanged(root, before, after) {
  return ['package.json', 'package-lock.json', 'npm-shrinkwrap.json'].some(file => {
    const old = f_gitRaw(root, ['show', `${before}:${file}`]);
    const current = f_gitRaw(root, ['show', `${after}:${file}`]);
    return old.status !== current.status || old.stdout !== current.stdout;
  });
}

// 私有：依赖安装前取「要恢复的本地调试库清单」——Node 栈 debug 为 true（node_modules 磁盘链接
// 形态为准，BUG-20261217-027）的库名。必须在安装之前取（BUG-20261218-005）：无参数 npm install
// 会按清单重整 node_modules、把链接换回 npm 版本，安装后磁盘状态已不可还原，事后读取只能得到
// 「全部关闭」。只取 Node 栈：npm install 只影响 node_modules，SwiftPM 的 swift package edit
// 调试不受安装影响；清单为空时调用方不做任何恢复动作，行为与现状完全一致。
function f_debugDepNamesBeforeInstall(checkout, dataDir) {
  return i_depDebugView(checkout, dataDir).deps
    .filter(dep => dep.stack === 'node' && dep.debug === true)
    .map(dep => dep.name);
}

// 私有：主工作区检出停在本次合回提交上，或只多出复验阶段的报告提交
// （BUG-20261128-001：检视报告与复验节会各自提交一次，提交号记在 verification.reportCommits）。
// 没登记到记录里的提交，只有形态是「本单的报告提交」才认（见 f_isReportCommitOf）：
// 提交成功但登记前进程中断、或人工按提示补提交，都属于这种情况。
// 中间夹着别人的提交时返回 false——此时复验结果和报告提交都不能再归到本次合回。
function f_onMergedRevision(root, { mergedTip, verification, itemId }) {
  const head = f_gitOk(root, ['rev-parse', 'HEAD'], '核对主工作区提交').trim();
  if (head === mergedTip) return true;
  if (f_gitRaw(root, ['merge-base', '--is-ancestor', mergedTip, head]).status !== 0) return false;
  const own = new Set(verification?.reportCommits || []);
  const range = f_gitRaw(root, ['rev-list', head, `^${mergedTip}`]);
  if (range.status !== 0) return false;
  const { itemRel } = verification || {};
  return String(range.stdout || '').split('\n').filter(Boolean)
    .every((hash) => own.has(hash) || (itemId && f_isReportCommitOf(root, hash, { itemId, itemRel })));
}

// 私有：判断一笔提交是不是「本单的报告提交」（BUG-20261128-001）。只放行两种形态同时满足的提交：
// 主题含本单单号，且改动的文件全部是本单条目目录里的 test-report.md 或 dev-changes.md、至少一个。
// 改动了别的文件、别的条目或不带单号的提交都不认，照旧当作别人的提交拦下复验。
function f_isReportCommitOf(root, hash, { itemId, itemRel }) {
  if (typeof itemRel !== 'string' || !itemRel) return false;
  const subject = f_gitRaw(root, ['log', '-1', '--format=%s', hash]);
  if (subject.status !== 0 || !String(subject.stdout || '').includes(itemId)) return false;
  const files = f_gitRaw(root, ['diff-tree', '--no-commit-id', '--name-only', '-r', hash]);
  if (files.status !== 0) return false;
  const changed = String(files.stdout || '').split('\n').filter(Boolean);
  const allowed = new Set([`${itemRel}/test-report.md`, `${itemRel}/dev-changes.md`]);
  return changed.length > 0 && changed.every((file) => allowed.has(file));
}

// 私有：从持久化的步骤结果继续，复验红灯仍执行一次代码检视。复验节与检视报告
// 在主工作区生成后各自留痕提交（BUG-20261128-001），主工作区不残留本单报告。
// atCurrent（BUG-20261129-008）：人工明确选定「包含原合回提交的当前 dev 版本」重新复验——
// 在选定提交上重跑 lint 与原登记用例，执行期间 dev 再有提交则本次结果作废。
// 异步孪生（BUG-20261202-007）：lint 与登记用例改经 i_runCloseoutChecksAsync 后台执行（spawn 不阻塞
// 事件循环，看板服务在复验期间照常响应），阶段经 onStage 上报；其余判定、记录与提交口径与下方同步
// 版 f_verifyMergedWorktree 完全一致，仅复验命令的执行方式不同——两体需同步维护。
async function f_verifyMergedWorktreeAsync(dataDir, root, rec, { atCurrent = false, onStage } = {}) {
  const { target, commits, verification } = rec.cleanup;
  if (!verification) return null;
  const { mergedTip } = rec.cleanup;
  const checkout = f_targetCheckout(root, target);
  // 私有：主工作区当前提交。
  const f_head = () => f_gitOk(checkout, ['rev-parse', 'HEAD'], '核对主工作区提交').trim();
  if (!checkout) return `已合回，复验待处理：请在主工作区检出本次合回的 ${mergedTip}`;
  // selected：本次要验证并记入报告的提交。普通重试只认原合回提交（及其后的本单报告提交），
  // 选定值为 null；在当前 dev 上重新复验时为主工作区当前提交。
  let selected = null;
  if (atCurrent) {
    const head = f_head();
    if (f_gitRaw(checkout, ['merge-base', '--is-ancestor', mergedTip, head]).status !== 0) {
      return `已合回，复验待处理：当前提交 ${head} 不包含本次合回的提交 ${mergedTip}，未在该版本上复验`;
    }
    selected = head;
  } else if (!f_onMergedRevision(checkout, { ...rec.cleanup, itemId: rec.itemId })) {
    const head = f_head();
    const advanced = f_gitRaw(checkout, ['merge-base', '--is-ancestor', mergedTip, head]).status === 0;
    if (!advanced) return `已合回，复验待处理：请在主工作区检出本次合回的 ${mergedTip}`;
    return `已合回，复验待处理：主工作区已前进（当前 ${head}，本次合回的 ${mergedTip}）；`
      + `请执行 atb worktree-cleanup ${rec.itemId} --at-current，或在看板点「在当前 dev 上重新复验」`;
  }
  // 记录本次实际核验的提交（重新复验才有；普通重试不保留上一次的值），供命令行与界面回显。
  if (selected) verification.verifiedTip = selected;
  else delete verification.verifiedTip;
  // 私有：每一步执行前后核对主工作区提交没变。重新复验时只认选定提交，变了就作废本次结果。
  const f_unchanged = (stage) => {
    // 重新复验时选定提交之后本来就有别人的提交，只核对当前提交仍等于选定提交。
    if (selected ? f_head() === selected : f_onMergedRevision(checkout, { ...rec.cleanup, itemId: rec.itemId })) return;
    throw new Error(selected
      ? `复验期间 dev 已前进（本次选定 ${selected}，现为 ${f_head()}），本次结果作废，请重新选定版本后再复验`
      : `${stage}期间主工作区提交已变化`);
  };
  const { itemRel, logDir } = verification;
  const itemDir = path.join(checkout, itemRel);
  // 没登记的本单报告提交（提交后登记前中断、人工补提交）在这里补登记，之后按原样识别。
  f_adoptReportCommits(dataDir, checkout, rec);
  if (selected && f_dependenciesChanged(checkout, mergedTip, selected)) {
    // 合回之后依赖清单或锁文件有变化：沿用合回后的依赖安装步骤，在选定提交上重装。
    verification.installRequired = true;
    verification.install = null;
  }
  let failure = null;
  if (verification.installRequired && verification.install?.exitCode !== 0) {
    // BUG-20261218-005：安装前先记下处于本地调试模式的库清单——安装会把链接换回 npm 版本，
    // 事后磁盘不可还原；清单为空时不做任何恢复动作，行为与现状一致。
    const debugDeps = f_debugDepNamesBeforeInstall(checkout, dataDir);
    verification.install = i_closeoutCommand(logDir, '依赖安装', checkout, selected || mergedTip, 'npm', ['install'], { timeoutMs: i_INSTALL_TIMEOUT_MS });
    f_unchanged('安装');
    f_saveWorktree(dataDir, rec);
    const error = i_closeoutFailure([verification.install]);
    if (error) failure = `已合回，依赖安装失败：${error}`;
    else if (debugDeps.length) {
      // 安装成功且清单非空：经统一应用通道按安装前清单自动恢复（单条 npm install --no-save
      // 同时带上全部开发目录并回读校验，逐库多条会互相冲掉——BUG-20261217-022）；恢复成功才
      // 继续合回后复验。恢复失败与依赖安装失败同口径留痕：不静默放过（原因点名库，i_AtbError
      // 自带点名与手动恢复指引），跳过复验，清理待处理、可按指引恢复后重试。
      try { i_applyDepDebug(checkout, dataDir, Object.fromEntries(debugDeps.map(name => [name, true]))); }
      catch (restoreError) { failure = `已合回，调试模式恢复失败：${restoreError.message}`; }
    }
  }
  if (!failure && (!verification.recheck || i_closeoutFailure(verification.recheck) || selected)) {
    // 与合回前共用同一判定和指引（BUG-20261129-003）：代码已合回，只是登记的文件在 dev 上已被删除。
    const deleted = i_deletedCaseFiles(checkout, itemDir, selected || mergedTip);
    if (deleted.length) failure = `已合回，${i_deletedCaseFilesReason(rec.itemId, target, deleted, REASON_MAX_CHARS - '已合回，'.length)}`;
  }
  if (!failure && (!verification.recheck || i_closeoutFailure(verification.recheck) || selected)) {
    const cases = i_closeoutCases(checkout, itemDir, { testDirs: i_resolveTestDirs(root), swiftTargets: i_declaredSwiftTargets(root), tsTestCommand: i_declaredTsTestCommand(root) });
    let recheck;
    try { recheck = await i_runCloseoutChecksAsync(logDir, '合回后复验', checkout, selected || mergedTip, cases, { withLint: Boolean(selected), onStage }); }
    catch (error) {
      if (!selected) throw error;
      // 重新复验时登记用例跑不起来：如实记为本次复验未完成，原结果与现场保留。
      recheck = null;
      failure = `已合回，复验未完成：${error.message}`;
    }
    if (recheck) {
      // 选定提交上复验期间 dev 又前进：结果作废，不落为复验结果，也不进代码检视与清理。
      if (selected && f_head() !== selected) failure = 'void';
      else {
        verification.recheck = recheck;
        f_unchanged('复验');
      }
    }
  }
  f_saveWorktree(dataDir, rec);
  if (failure === 'void') {
    failure = `已合回，复验未完成：复验期间 dev 已前进（本次选定 ${selected}，现为 ${f_head()}），本次结果作废，请重新选定版本后再复验`;
  } else if (!failure) {
    const prefix = '已合回，复验失败：';
    const error = i_closeoutFailure(verification.recheck, REASON_MAX_CHARS - prefix.length);
    if (error) failure = prefix + error;
    if (!verification.review) {
      try {
        // 与非工作区路径一致：检视报告走默认留痕提交，提交失败如实记为检视失败。
        const review = i_runDevChanges({ root: checkout, itemDir, itemId: rec.itemId, dataDir }, { commits });
        if (review.status !== 'generated') throw new Error(review.reason);
        if (review.commit?.status === 'failed') throw new Error(review.commit.reason);
        f_noteReportCommit(dataDir, rec, review.commit?.commit);
        f_unchanged('检视');
        verification.review = true;
        f_saveWorktree(dataDir, rec);
      } catch (error) {
        failure = [failure, `已合回，代码检视失败：${error.message}`].filter(Boolean).join('；');
      }
    }
  }
  i_writeCloseoutReport(itemDir, { ...verification, error: failure });
  try {
    f_noteReportCommit(dataDir, rec, f_commitCloseoutReport(checkout, rec, dataDir));
  } catch (error) {
    failure = [failure, `已合回，测试报告留痕提交失败：${error.message}`].filter(Boolean).join('；');
  }
  return failure;
}

// 私有：从持久化的步骤结果继续，复验红灯仍执行一次代码检视（同步版，命令行与收口合回路径用）。
// atCurrent（BUG-20261129-008）：人工明确选定「包含原合回提交的当前 dev 版本」重新复验——
// 在选定提交上重跑 lint 与原登记用例，执行期间 dev 再有提交则本次结果作废。
function f_verifyMergedWorktree(dataDir, root, rec, { atCurrent = false } = {}) {
  const { target, commits, verification } = rec.cleanup;
  if (!verification) return null;
  const { mergedTip } = rec.cleanup;
  const checkout = f_targetCheckout(root, target);
  // 私有：主工作区当前提交。
  const f_head = () => f_gitOk(checkout, ['rev-parse', 'HEAD'], '核对主工作区提交').trim();
  if (!checkout) return `已合回，复验待处理：请在主工作区检出本次合回的 ${mergedTip}`;
  // selected：本次要验证并记入报告的提交。普通重试只认原合回提交（及其后的本单报告提交），
  // 选定值为 null；在当前 dev 上重新复验时为主工作区当前提交。
  let selected = null;
  if (atCurrent) {
    const head = f_head();
    if (f_gitRaw(checkout, ['merge-base', '--is-ancestor', mergedTip, head]).status !== 0) {
      return `已合回，复验待处理：当前提交 ${head} 不包含本次合回的提交 ${mergedTip}，未在该版本上复验`;
    }
    selected = head;
  } else if (!f_onMergedRevision(checkout, { ...rec.cleanup, itemId: rec.itemId })) {
    const head = f_head();
    const advanced = f_gitRaw(checkout, ['merge-base', '--is-ancestor', mergedTip, head]).status === 0;
    if (!advanced) return `已合回，复验待处理：请在主工作区检出本次合回的 ${mergedTip}`;
    return `已合回，复验待处理：主工作区已前进（当前 ${head}，本次合回的 ${mergedTip}）；`
      + `请执行 atb worktree-cleanup ${rec.itemId} --at-current，或在看板点「在当前 dev 上重新复验」`;
  }
  // 记录本次实际核验的提交（重新复验才有；普通重试不保留上一次的值），供命令行与界面回显。
  if (selected) verification.verifiedTip = selected;
  else delete verification.verifiedTip;
  // 私有：每一步执行前后核对主工作区提交没变。重新复验时只认选定提交，变了就作废本次结果。
  const f_unchanged = (stage) => {
    // 重新复验时选定提交之后本来就有别人的提交，只核对当前提交仍等于选定提交。
    if (selected ? f_head() === selected : f_onMergedRevision(checkout, { ...rec.cleanup, itemId: rec.itemId })) return;
    throw new Error(selected
      ? `复验期间 dev 已前进（本次选定 ${selected}，现为 ${f_head()}），本次结果作废，请重新选定版本后再复验`
      : `${stage}期间主工作区提交已变化`);
  };
  const { itemRel, logDir } = verification;
  const itemDir = path.join(checkout, itemRel);
  // 没登记的本单报告提交（提交后登记前中断、人工补提交）在这里补登记，之后按原样识别。
  f_adoptReportCommits(dataDir, checkout, rec);
  if (selected && f_dependenciesChanged(checkout, mergedTip, selected)) {
    // 合回之后依赖清单或锁文件有变化：沿用合回后的依赖安装步骤，在选定提交上重装。
    verification.installRequired = true;
    verification.install = null;
  }
  let failure = null;
  if (verification.installRequired && verification.install?.exitCode !== 0) {
    // BUG-20261218-005：安装前先记下处于本地调试模式的库清单——安装会把链接换回 npm 版本，
    // 事后磁盘不可还原；清单为空时不做任何恢复动作，行为与现状一致。
    const debugDeps = f_debugDepNamesBeforeInstall(checkout, dataDir);
    verification.install = i_closeoutCommand(logDir, '依赖安装', checkout, selected || mergedTip, 'npm', ['install'], { timeoutMs: i_INSTALL_TIMEOUT_MS });
    f_unchanged('安装');
    f_saveWorktree(dataDir, rec);
    const error = i_closeoutFailure([verification.install]);
    if (error) failure = `已合回，依赖安装失败：${error}`;
    else if (debugDeps.length) {
      // 安装成功且清单非空：经统一应用通道按安装前清单自动恢复（单条 npm install --no-save
      // 同时带上全部开发目录并回读校验，逐库多条会互相冲掉——BUG-20261217-022）；恢复成功才
      // 继续合回后复验。恢复失败与依赖安装失败同口径留痕：不静默放过（原因点名库，i_AtbError
      // 自带点名与手动恢复指引），跳过复验，清理待处理、可按指引恢复后重试。
      try { i_applyDepDebug(checkout, dataDir, Object.fromEntries(debugDeps.map(name => [name, true]))); }
      catch (restoreError) { failure = `已合回，调试模式恢复失败：${restoreError.message}`; }
    }
  }
  if (!failure && (!verification.recheck || i_closeoutFailure(verification.recheck) || selected)) {
    // 与合回前共用同一判定和指引（BUG-20261129-003）：代码已合回，只是登记的文件在 dev 上已被删除。
    const deleted = i_deletedCaseFiles(checkout, itemDir, selected || mergedTip);
    if (deleted.length) failure = `已合回，${i_deletedCaseFilesReason(rec.itemId, target, deleted, REASON_MAX_CHARS - '已合回，'.length)}`;
  }
  if (!failure && (!verification.recheck || i_closeoutFailure(verification.recheck) || selected)) {
    const cases = i_closeoutCases(checkout, itemDir, { testDirs: i_resolveTestDirs(root), swiftTargets: i_declaredSwiftTargets(root), tsTestCommand: i_declaredTsTestCommand(root) });
    let recheck;
    try { recheck = i_runCloseoutChecks(logDir, '合回后复验', checkout, selected || mergedTip, cases, { withLint: Boolean(selected) }); }
    catch (error) {
      if (!selected) throw error;
      // 重新复验时登记用例跑不起来：如实记为本次复验未完成，原结果与现场保留。
      recheck = null;
      failure = `已合回，复验未完成：${error.message}`;
    }
    if (recheck) {
      // 选定提交上复验期间 dev 又前进：结果作废，不落为复验结果，也不进代码检视与清理。
      if (selected && f_head() !== selected) failure = 'void';
      else {
        verification.recheck = recheck;
        f_unchanged('复验');
      }
    }
  }
  f_saveWorktree(dataDir, rec);
  if (failure === 'void') {
    failure = `已合回，复验未完成：复验期间 dev 已前进（本次选定 ${selected}，现为 ${f_head()}），本次结果作废，请重新选定版本后再复验`;
  } else if (!failure) {
    const prefix = '已合回，复验失败：';
    const error = i_closeoutFailure(verification.recheck, REASON_MAX_CHARS - prefix.length);
    if (error) failure = prefix + error;
    if (!verification.review) {
      try {
        // 与非工作区路径一致：检视报告走默认留痕提交，提交失败如实记为检视失败。
        const review = i_runDevChanges({ root: checkout, itemDir, itemId: rec.itemId, dataDir }, { commits });
        if (review.status !== 'generated') throw new Error(review.reason);
        if (review.commit?.status === 'failed') throw new Error(review.commit.reason);
        f_noteReportCommit(dataDir, rec, review.commit?.commit);
        f_unchanged('检视');
        verification.review = true;
        f_saveWorktree(dataDir, rec);
      } catch (error) {
        failure = [failure, `已合回，代码检视失败：${error.message}`].filter(Boolean).join('；');
      }
    }
  }
  i_writeCloseoutReport(itemDir, { ...verification, error: failure });
  try {
    f_noteReportCommit(dataDir, rec, f_commitCloseoutReport(checkout, rec, dataDir));
  } catch (error) {
    failure = [failure, `已合回，测试报告留痕提交失败：${error.message}`].filter(Boolean).join('；');
  }
  return failure;
}

// 私有：把复验阶段的一份报告提交登记到复验记录（BUG-20261128-001），
// 供 f_onMergedRevision 认作本次合回自己的提交。
function f_noteReportCommit(dataDir, rec, commit) {
  if (!commit?.hash) return;
  f_saveReportCommits(dataDir, rec, [commit.hash]);
}

// 私有：合并登记一批报告提交号（去重，保持先后顺序）。
function f_saveReportCommits(dataDir, rec, hashes) {
  const { verification } = rec.cleanup;
  const next = [...new Set([...(verification.reportCommits || []), ...hashes])];
  if (next.length === (verification.reportCommits || []).length) return;
  verification.reportCommits = next;
  f_saveWorktree(dataDir, rec);
}

// 私有：本次合回之后、主工作区最新提交之前，形态上是本单报告提交却还没登记的那些，
// 补登记到复验记录（BUG-20261128-001：提交成功后登记前进程中断，或人工按提示补提交）。
// 只登记，不提交也不改动文件；是不是本单报告提交由 f_isReportCommitOf 判定。
function f_adoptReportCommits(dataDir, checkout, rec) {
  const { mergedTip, verification } = rec.cleanup;
  const own = new Set(verification.reportCommits || []);
  const { itemId } = rec;
  const { itemRel } = verification;
  const known = new Set([mergedTip, ...own]);
  const range = f_gitRaw(checkout, ['rev-list', 'HEAD', `^${mergedTip}`]);
  if (range.status !== 0) return;
  const unregistered = String(range.stdout || '').split('\n').filter(Boolean)
    .filter((hash) => !known.has(hash) && f_isReportCommitOf(checkout, hash, { itemId, itemRel }));
  f_saveReportCommits(dataDir, rec, unregistered);
}

// 私有：合回后复验报告（test-report.md 的复验节）的留痕提交（BUG-20261128-001）。口径与
// 普通路径的报告提交一致：pathspec 只限本单 test-report.md、主题「doc: 标题 单号」、
// 只 commit 不 push；内容无差异时跳过，不产生空提交。提交失败抛错，由调用方记为复验失败。
function f_commitCloseoutReport(checkout, rec, dataDir) {
  const { itemRel } = rec.cleanup.verification;
  const reportRel = `${itemRel}/test-report.md`;
  const dirty = String(f_gitRaw(checkout, ['status', '--porcelain', '--', reportRel]).stdout || '');
  if (!dirty.trim()) return null;
  const itemId = rec.itemId;
  let title = itemId;
  try { title = i_readStatus(i_resolveItemDir(dataDir, itemId).dir).title || itemId; } catch { title = itemId; }
  const commit = i_commitPaths(checkout, [reportRel], `doc: ${title} ${itemId}`);
  const invalid = i_validateCommitSubject(commit.subject, itemId);
  if (invalid) throw new i_AtbError(`条目文档提交消息不合规：${invalid}`);
  return commit;
}

// 私有：同一条目的回执与重试互斥，避免重复安装、检视和清理。
function f_withCloseoutLock(dataDir, itemId, action) {
  if (!i_ID_RE.test(itemId)) throw new i_AtbError(`无效条目编号：${itemId}`);
  const lock = path.join(dataDir, 'runtime', 'workspaces', `${itemId}.closeout.lock`);
  try { i_acquireLock(lock, CLOSEOUT_LOCK_TTL_MS, { pid: process.pid }); }
  catch (error) {
    return { status: 'failed', commits: [], reason: error.message, removed: false,
      conflictFiles: [], worktreeState: i_readWorktree(dataDir, itemId)?.state };
  }
  // BUG-20261218-013：action 现为 async（合回体含异步构建校验）——await 到收口完成再释放，
  // 否则锁会在 Promise 建立即被 finally 提前释放，收口互斥失效。
  return Promise.resolve().then(action).finally(() => i_releaseLock(lock));
}

// 内部：重试已合回条目的验证或清理，不重复快进（同步版，命令行与收口合回路径用）。
// atCurrent 为 true 时在包含原合回提交的当前 dev 版本上重新复验（BUG-20261129-008）。
export function i_retryWorktreeCleanup(options) {
  return f_withCloseoutLock(options.dataDir, options.itemId, () => f_retryWorktreeCleanup(options));
}

// 异步孪生（BUG-20261202-007）：看板服务的后台收口任务专用——复验中的 lint 与登记用例经
// f_verifyMergedWorktreeAsync 以 spawn 后台执行（不阻塞事件循环），onStage（'lint' / 'test'）
// 向任务账本上报当前阶段；其余步骤与结论口径与同步版完全一致，两体需同步维护。
export async function i_retryWorktreeCleanupAsync(options) {
  return f_withCloseoutLock(options.dataDir, options.itemId, () => f_retryWorktreeCleanupAsync(options));
}

// 内部：包内协作——解除已合回条目的残留清理记录（BUG-20261204-004 的人工出口，CLI --release 与
// 看板「解除清理记录」确认框共用；Agent 侧由 state-guard 拦截，这里不做身份判定）。适用场景：
// 合回复验失败且修复必须重新开发才能进入 dev——「重试收口 / 在当前 dev 上重新复验」都要求复验
// 先通过，认领又被清理记录挡住，流程自举死锁。解除只动工作区记录：删除清理记录、记录改为已停放、
// 原因写「清理记录已解除：<原因>」；工作区目录、工作分支、书签分支、dev 与已合回提交都不动，
// 不跑 lint 与关联用例，不改条目状态、认领人与「待人工确认提交」挂起。留痕两份：记录
// releasedCleanup 字段（随下一次正常收口被清理）+ 运行数据账本 <ID>.releases.json（逐次追加，
// 工作区清理后仍保留；运行数据不进 git）。必须写原因（≤200 字）；与重试收口共用收口互斥锁。
export function i_releaseWorktreeCleanup({ dataDir, projectRoot, itemId, reason, by }) {
  const root = path.resolve(projectRoot);
  if (!i_ID_RE.test(itemId)) throw new i_AtbError(`无效条目编号：${itemId}`);
  const text = String(reason ?? '').trim();
  if (!text) {
    throw new i_AtbError(`解除清理记录必须说明原因（--reason，≤${REASON_MAX_CHARS} 字）：`
      + `atb worktree-cleanup ${itemId} --release --reason "<为什么不再复验、要重新开发>"`);
  }
  // 原因缺失、只有空白或超过 200 字都用同一条提示（README EXPECT-01 异常流程：给出完整解除命令）。
  // BUG-20261204-004 第二轮：超长分支此前另用「解除原因过长」短文案，与规格不一致，这里对齐。
  if ([...text].length > REASON_MAX_CHARS) {
    throw new i_AtbError(`解除清理记录必须说明原因（--reason，≤${REASON_MAX_CHARS} 字）：`
      + `atb worktree-cleanup ${itemId} --release --reason "<为什么不再复验、要重新开发>"`);
  }
  const rec = i_readWorktree(dataDir, itemId);
  if (!rec?.cleanup) throw new i_AtbError('该条目没有待重试的合回清理');
  const lock = path.join(dataDir, 'runtime', 'workspaces', `${itemId}.closeout.lock`);
  try { i_acquireLock(lock, CLOSEOUT_LOCK_TTL_MS, { pid: process.pid }); }
  catch {
    // 同一条目的收口处理正在进行（另一进程重试收口 / 重新复验，或看板收口任务）：等它结束再解除
    throw new i_AtbError('该条目的收口处理正在进行中，请等待完成后再解除清理记录');
  }
  try {
    const { target, mergedTip, commits } = rec.cleanup;
    const trace = { at: f_nowIso(), by: String(by || '').trim() || null, reason: text, target, mergedTip, commits };
    const ledgerPath = path.join(dataDir, 'runtime', 'workspaces', `${itemId}.releases.json`);
    const ledger = f_readJsonFile(ledgerPath);
    const releases = Array.isArray(ledger?.releases) ? ledger.releases : [];
    releases.push(trace);
    fs.mkdirSync(path.dirname(ledgerPath), { recursive: true });
    i_writeJsonAtomic(ledgerPath, { version: 1, releases });
    rec.releasedCleanup = trace;
    delete rec.cleanup;
    rec.state = 'parked';
    rec.reason = f_clip(`清理记录已解除：${text}`, REASON_MAX_CHARS);
    f_saveWorktree(dataDir, rec);
    return { status: 'released', reason: null, conflictFiles: [], commits,
      worktreeState: 'parked', removed: !fs.existsSync(rec.path), releasedCleanup: trace };
  } finally { i_releaseLock(lock); }
}

// 私有：只重试已合回条目的本地清理（同步版）。
function f_retryWorktreeCleanup({ dataDir, projectRoot, itemId, atCurrent = false }) {
  const root = path.resolve(projectRoot);
  const rec = i_readWorktree(dataDir, itemId);
  if (!rec?.cleanup) throw new i_AtbError('该条目没有待重试的合回清理');
  const { target, mergedTip, workTip, commits } = rec.cleanup;
  let reason = null;
  // 带回解析结果（BUG-20261222-014）：conflictFiles / keptMainFiles / resolvedConflicts / mainExpect。
  let restore = null;
  // verifiedTip：本次实际核验通过的提交。普通重试就是合回提交；在当前 dev 上重新复验时是选定的提交。
  let verifiedTip = null;
  // BUG-20261222-014：带回解析结果随重试结果透出——conflictFiles 恒有（冲突失败时点名），
  // keptMainFiles / resolvedConflicts 仅在非空时带上；解析抛错（工作区漂移等）时按无解析结果返回。
  const f_restoreFields = () => ({
    conflictFiles: restore ? restore.conflictFiles : [],
    ...(restore && restore.keptMainFiles.length ? { keptMainFiles: restore.keptMainFiles } : {}),
    ...(restore && restore.resolvedConflicts.length ? { resolvedConflicts: restore.resolvedConflicts } : {}),
  });
  // 私有：正式提交必须仍在目标分支上。在当前 dev 上重新复验时先做复验判定，它会说明
  //「当前版本不包含合回提交」这一更具体的原因，所以挪到复验之后再核对。
  const f_assertMerged = () => {
    if (f_gitRaw(root, ['merge-base', '--is-ancestor', mergedTip, `refs/heads/${target}`]).status !== 0) {
      throw new i_AtbError(`无法确认正式提交仍在 ${target}，已保留现场`);
    }
  };
  try {
    if (!(rec.cleanup.verification && atCurrent)) f_assertMerged();
    // BUG-20261221-006：合回后复验在主仓检出目录执行，读不到还没带回的主仓差异——未提交根文档
    // 删除等带回必须先于复验应用，否则依赖「文件不存在」的关联用例必败，复验与两个恢复入口全卡死。
    // 复验失败不回滚（EXPECT-02）：带回后的状态是清理完成后必然到达的最终状态，回滚只会让同一
    // 用例在下次复验再次失败。
    // BUG-20261222-014：带回改为解析（f_restoreCleanupFiles）——主仓未被改动走原口径复制 / 删除
    // 带回；主仓被后续改动时按三方合并带回（干净合并写回、已包含则受理放行、删除保留主仓并点名），
    // 无法自动合并时不覆盖主仓，抛「带回冲突」给可操作指引，人工合并写入主仓后重试按主仓现状受理。
    restore = f_restoreCleanupFiles(root, rec, dataDir);
    if (restore.conflictFiles.length) {
      throw new i_AtbError(`带回冲突：${restore.conflictFiles.join('、')}。主仓在合回后被其他改动修改，自动合并未成功。请比对主仓与工作区两份内容，把合并结果写入主仓后重试 atb worktree-cleanup ${itemId}。`);
    }
    if (rec.cleanup.verification) {
      let failure;
      let verified = null;
      try { failure = f_verifyMergedWorktree(dataDir, root, rec, { atCurrent }); }
      catch (error) { failure = `已合回，复验未完成：${error.message}`; }
      verified = rec.cleanup.verification.verifiedTip || null;
      if (failure) {
        rec.reason = f_clip(failure, REASON_MAX_CHARS);
        f_saveWorktree(dataDir, rec);
        // 失败或作废时带上实际核验过的提交（没有则不带），不把它记成已通过。
        return { status: 'failed', commits, reason: rec.reason, errorFull: failure, ...f_restoreFields(),
          ...(Array.isArray(rec.cleanup.rootDocs) && rec.cleanup.rootDocs.length ? { rootDocs: rec.cleanup.rootDocs } : {}),
          ...(verified ? { verifiedTip: verified } : {}), worktreeState: 'cleanup-pending', removed: false };
      }
      verifiedTip = verified || (atCurrent ? null : mergedTip);
    }
    f_assertMerged();
    if (fs.existsSync(rec.path)) {
      if (!f_isValidWorktreeDir(root, rec)) {
        // BUG-20261203-004：Git 已注销工作区但目录残留（首次删除中途失败）。
        // 残留只含已入库或忽略内容时直接清掉，否则指出独有文件并保留现场。
        f_pruneUnregisteredResidue(root, rec);
      } else {
        if (f_gitOk(rec.path, ['branch', '--show-current'], '核对条目工作分支').trim() !== rec.branch
            || f_gitOk(rec.path, ['rev-parse', 'HEAD'], '核对工作区提交').trim() !== workTip) {
          throw new i_AtbError('工作区或工作分支已变化，已保留');
        }
        const status = f_gitOk(rec.path, ['status', '--porcelain', '-uall'], '核对工作区改动').trimEnd();
        const fileEntries = new Map(rec.cleanup.files.map(entry => [entry.rel, entry]));
        // 路径解析与改动集合同口径（f_porcelainLinePaths，BUG-20261217-012）：中文名路径不再
        // 因转义形态对不上而被误报「工作区存在未交付的改动」卡住清理。
        // BUG-20261222-014：核对按带回解析结果进行——工作区侧仍要求等于登记指纹（source）；
        // 主仓侧要求等于解析结果指纹（正常 / 合并带回），keptMain 与受理的冲突文件主仓内容归
        // 人工 / 他人所有，跳过指纹核对。
        for (const rel of status.split('\n').filter(Boolean).flatMap(f_porcelainLinePaths)) {
          const entry = fileEntries.get(rel);
          if (!entry || f_cleanupFileHash(path.join(rec.path, rel)) !== entry.source
              || (restore.mainExpect.has(rel) && f_cleanupFileHash(path.join(root, rel)) !== restore.mainExpect.get(rel))) {
            throw new i_AtbError(`工作区存在未交付的改动：${rel}`);
          }
        }
        const args = status ? ['worktree', 'remove', '--force', rec.path] : ['worktree', 'remove', rec.path];
        f_gitOk(root, args, '删除工作区目录');
      }
    }
    f_removeCleanupRef(root, rec.branch, workTip);
    f_removeCleanupRef(root, rec.bookmark, rec.bookmarkCommit);
    f_deleteWorktreeRecord(dataDir, itemId);
  } catch (e) {
    reason = f_clip(`已合回，清理待处理：${e.message}`, REASON_MAX_CHARS);
    rec.state = 'cleanup-pending';
    rec.reason = reason;
    f_saveWorktree(dataDir, rec);
  }
  return { status: 'committed', commits, reason, ...f_restoreFields(),
    worktreeState: reason ? 'cleanup-pending' : 'merged', removed: !fs.existsSync(rec.path),
    // BUG-20261221-008：根文档去向清单随收口结果透出（EXPECT-03，合回与清理重试同一口径）。
    ...(Array.isArray(rec.cleanup.rootDocs) && rec.cleanup.rootDocs.length ? { rootDocs: rec.cleanup.rootDocs } : {}),
    ...(rec.cleanup.verification ? { verifiedCloseout: true } : {}),
    ...(verifiedTip ? { verifiedTip } : {}),
    ...(rec.cleanup.verification ? { mergedTip } : {}) };
}

// 私有：只重试已合回条目的本地清理（异步孪生，BUG-20261202-007）——与 f_retryWorktreeCleanup
// 同体，仅复验步骤改走异步检查；两体需同步维护。
async function f_retryWorktreeCleanupAsync({ dataDir, projectRoot, itemId, atCurrent = false, onStage }) {
  const root = path.resolve(projectRoot);
  const rec = i_readWorktree(dataDir, itemId);
  if (!rec?.cleanup) throw new i_AtbError('该条目没有待重试的合回清理');
  const { target, mergedTip, workTip, commits } = rec.cleanup;
  let reason = null;
  // 带回解析结果（BUG-20261222-014）：conflictFiles / keptMainFiles / resolvedConflicts / mainExpect。
  let restore = null;
  // verifiedTip：本次实际核验通过的提交。普通重试就是合回提交；在当前 dev 上重新复验时是选定的提交。
  let verifiedTip = null;
  // BUG-20261222-014：带回解析结果随重试结果透出——conflictFiles 恒有（冲突失败时点名），
  // keptMainFiles / resolvedConflicts 仅在非空时带上；解析抛错（工作区漂移等）时按无解析结果返回。
  const f_restoreFields = () => ({
    conflictFiles: restore ? restore.conflictFiles : [],
    ...(restore && restore.keptMainFiles.length ? { keptMainFiles: restore.keptMainFiles } : {}),
    ...(restore && restore.resolvedConflicts.length ? { resolvedConflicts: restore.resolvedConflicts } : {}),
  });
  // 私有：正式提交必须仍在目标分支上。在当前 dev 上重新复验时先做复验判定，它会说明
  //「当前版本不包含合回提交」这一更具体的原因，所以挪到复验之后再核对。
  const f_assertMerged = () => {
    if (f_gitRaw(root, ['merge-base', '--is-ancestor', mergedTip, `refs/heads/${target}`]).status !== 0) {
      throw new i_AtbError(`无法确认正式提交仍在 ${target}，已保留现场`);
    }
  };
  try {
    if (!(rec.cleanup.verification && atCurrent)) f_assertMerged();
    // BUG-20261221-006：合回后复验在主仓检出目录执行，读不到还没带回的主仓差异——未提交根文档
    // 删除等带回必须先于复验应用，否则依赖「文件不存在」的关联用例必败，复验与两个恢复入口全卡死。
    // 复验失败不回滚（EXPECT-02）：带回后的状态是清理完成后必然到达的最终状态，回滚只会让同一
    // 用例在下次复验再次失败。异步孪生与同步体同步修改，两体需同步维护。
    // BUG-20261222-014：带回改为解析（f_restoreCleanupFiles）——主仓未被改动走原口径复制 / 删除
    // 带回；主仓被后续改动时按三方合并带回（干净合并写回、已包含则受理放行、删除保留主仓并点名），
    // 无法自动合并时不覆盖主仓，抛「带回冲突」给可操作指引，人工合并写入主仓后重试按主仓现状受理。
    restore = f_restoreCleanupFiles(root, rec, dataDir);
    if (restore.conflictFiles.length) {
      throw new i_AtbError(`带回冲突：${restore.conflictFiles.join('、')}。主仓在合回后被其他改动修改，自动合并未成功。请比对主仓与工作区两份内容，把合并结果写入主仓后重试 atb worktree-cleanup ${itemId}。`);
    }
    if (rec.cleanup.verification) {
      let failure;
      let verified = null;
      try { failure = await f_verifyMergedWorktreeAsync(dataDir, root, rec, { atCurrent, onStage }); }
      catch (error) { failure = `已合回，复验未完成：${error.message}`; }
      verified = rec.cleanup.verification.verifiedTip || null;
      if (failure) {
        rec.reason = f_clip(failure, REASON_MAX_CHARS);
        f_saveWorktree(dataDir, rec);
        // 失败或作废时带上实际核验过的提交（没有则不带），不把它记成已通过。
        return { status: 'failed', commits, reason: rec.reason, errorFull: failure, ...f_restoreFields(),
          ...(Array.isArray(rec.cleanup.rootDocs) && rec.cleanup.rootDocs.length ? { rootDocs: rec.cleanup.rootDocs } : {}),
          ...(verified ? { verifiedTip: verified } : {}), worktreeState: 'cleanup-pending', removed: false };
      }
      verifiedTip = verified || (atCurrent ? null : mergedTip);
    }
    f_assertMerged();
    if (fs.existsSync(rec.path)) {
      if (!f_isValidWorktreeDir(root, rec)) {
        // BUG-20261203-004：Git 已注销工作区但目录残留（首次删除中途失败）。
        // 残留只含已入库或忽略内容时直接清掉，否则指出独有文件并保留现场。
        f_pruneUnregisteredResidue(root, rec);
      } else {
        if (f_gitOk(rec.path, ['branch', '--show-current'], '核对条目工作分支').trim() !== rec.branch
            || f_gitOk(rec.path, ['rev-parse', 'HEAD'], '核对工作区提交').trim() !== workTip) {
          throw new i_AtbError('工作区或工作分支已变化，已保留');
        }
        const status = f_gitOk(rec.path, ['status', '--porcelain', '-uall'], '核对工作区改动').trimEnd();
        const fileEntries = new Map(rec.cleanup.files.map(entry => [entry.rel, entry]));
        // 路径解析与改动集合同口径（f_porcelainLinePaths，BUG-20261217-012）：中文名路径不再
        // 因转义形态对不上而被误报「工作区存在未交付的改动」卡住清理。
        // BUG-20261222-014：核对按带回解析结果进行——工作区侧仍要求等于登记指纹（source）；
        // 主仓侧要求等于解析结果指纹（正常 / 合并带回），keptMain 与受理的冲突文件主仓内容归
        // 人工 / 他人所有，跳过指纹核对。
        for (const rel of status.split('\n').filter(Boolean).flatMap(f_porcelainLinePaths)) {
          const entry = fileEntries.get(rel);
          if (!entry || f_cleanupFileHash(path.join(rec.path, rel)) !== entry.source
              || (restore.mainExpect.has(rel) && f_cleanupFileHash(path.join(root, rel)) !== restore.mainExpect.get(rel))) {
            throw new i_AtbError(`工作区存在未交付的改动：${rel}`);
          }
        }
        const args = status ? ['worktree', 'remove', '--force', rec.path] : ['worktree', 'remove', rec.path];
        f_gitOk(root, args, '删除工作区目录');
      }
    }
    f_removeCleanupRef(root, rec.branch, workTip);
    f_removeCleanupRef(root, rec.bookmark, rec.bookmarkCommit);
    f_deleteWorktreeRecord(dataDir, itemId);
  } catch (e) {
    reason = f_clip(`已合回，清理待处理：${e.message}`, REASON_MAX_CHARS);
    rec.state = 'cleanup-pending';
    rec.reason = reason;
    f_saveWorktree(dataDir, rec);
  }
  return { status: 'committed', commits, reason, ...f_restoreFields(),
    worktreeState: reason ? 'cleanup-pending' : 'merged', removed: !fs.existsSync(rec.path),
    // BUG-20261221-008：根文档去向清单随收口结果透出（EXPECT-03，合回与清理重试同一口径）。
    ...(Array.isArray(rec.cleanup.rootDocs) && rec.cleanup.rootDocs.length ? { rootDocs: rec.cleanup.rootDocs } : {}),
    ...(rec.cleanup.verification ? { verifiedCloseout: true } : {}),
    ...(verifiedTip ? { verifiedTip } : {}),
    ...(rec.cleanup.verification ? { mergedTip } : {}) };
}

// 私有：定位已检出目标分支的目录；未检出时返回 null，Git 无法核验时拒绝写入。
function f_targetCheckout(root, target) {
  const current = f_gitOk(root, ['branch', '--show-current'], '读取看板目录分支').trim();
  if (current === target) return root;
  const list = f_gitRaw(root, ['worktree', 'list', '--porcelain', '-z']);
  if (list.status !== 0) {
    throw new i_AtbError(`看板目录当前在分支 ${current || '（detached）'}，无法核验目标分支 ${target} 的检出位置`);
  }
  let checkout = null;
  for (const field of String(list.stdout || '').split('\0')) {
    if (field.startsWith('worktree ')) checkout = field.slice(9);
    if (field === `branch refs/heads/${target}` && checkout) return checkout;
  }
  return null;
}

// 内部：包内协作——收口合回（SPEC-03 第 3–7 步）。永不抛错：任何失败都以
// { status:'failed', reason, errorFull } 返回，工作区原样保留并记为「合回失败」；
// dev 与看板目录里的文件不变。重试只补做没完成的步骤（dev 没进过的提交不重复）。
// 返回 { status:'committed'|'failed', commits, reason, errorFull, conflictFiles, worktreeState,
// rootDocs? }——rootDocs 为 BUG-20261221-008 增加的根文档去向清单（{ rel, destination, hash?,
// subject? }，BUG-20261222-015 起 destination 恒为 'dev-doc-group'），随 rec.cleanup 持久化、
// 清理重试同一口径透出。
// 看板服务的后台路径（确认并继续、cron 空闲补做）走下方异步孪生 i_mergeBackAsync（BUG-20261210-001）：
// 同步版留给 atb CLI 进程，阻塞自身进程不影响看板服务。
export async function i_mergeBack(options) {
  return f_withCloseoutLock(options.dataDir, options.itemId, () => f_mergeBack(options));
}

// 私有：按验证、快进、复验的顺序执行并记录收口。BUG-20261218-013 起为 async：合回前验证
// 通过后、对 dev 产生真实写入前经 i_assertDispatchBuildConsistency 做执行构建同源校验
//（校验是异步服务探测，见插入点注释）。
// REQ-20261220-004：allowProtected 为人工「确认合回」的重入口径——越过受保护路径拦截，
// 其余核验（依赖一致性、合回前验证、兜底闸、快进核对）照常执行。
async function f_mergeBack({ dataDir, projectRoot, itemId, run = null, allowProtected = false }) {
  const root = path.resolve(projectRoot);
  const rec = i_readWorktree(dataDir, itemId);
  const f_fail = (reason, errorFull = null, conflictFiles = []) => {
    if (rec) {
      rec.state = 'merge-failed';
      rec.reason = f_clip(reason, REASON_MAX_CHARS);
      delete rec.syncConflicts;
      delete rec.protectedBlock; // REQ-20261220-004：非受保护失败不留旧轮受保护块（新拦截会重设）
      // 完整原因随记录保存，供看板和人工核对（短原因只有 200 字）。
      if (errorFull) rec.errorFull = String(errorFull);
      else delete rec.errorFull;
      f_saveWorktree(dataDir, rec);
    }
    return { status: 'failed', commits: [], reason, ...(errorFull ? { errorFull } : {}), conflictFiles, worktreeState: 'merge-failed' };
  };
  try {
    if (rec?.cleanup) return f_retryWorktreeCleanup({ dataDir, projectRoot: root, itemId });
    if (!rec || !f_isValidWorktreeDir(root, rec)) {
      return f_fail('工作区不存在或已失效，无法合回');
    }
    // BUG-20261215-004：对将真正执行的合回动作，先核对项目根依赖一致性——实装版本与锁文件声明
    // 不一致（含未安装）时不合回、不动工作区，按合回失败口径留痕点名提示（包、两个版本与修复
    // 命令）；一致或项目无清单 / 无锁文件时静默放行（EXPECT-04 / EXPECT-05）。核对放在清理续做
    // （rec.cleanup）分支之后：该分支是合回已完成后驱动依赖安装 / 复验的续做路径，安装本身就是
    // 对齐实装与锁文件的手段，前置核对会造成「等安装修好才放行、放行才安装」的死锁（SC-09 形态）。
    const deps = i_depsConsistencyOf(root);
    if (!deps.ok) {
      const reason = i_depsConsistencyMessage(deps.problems);
      return f_fail(reason, reason);
    }
    const target = rec.targetBranch || LEGACY_TARGET;
    const ref = `refs/heads/${target}`;
    const checkout = f_targetCheckout(root, target);
    const itemRel = path.relative(root, i_resolveItemDir(dataDir, itemId).dir);
    const itemDir = path.join(rec.path, itemRel);
    // REQ-20261128-001 SPEC-02 兜底闸：同步/合回前先收编现场——
    // 1) 主仓（目标分支检出目录）：补交条目目录内本单未提交文档（doc 组，目录即归属，
    //    目录外旧改动不碰）。提交失败抛错 → 按合回失败处理：现场保留，人工修正后重试，
    //    不静默吞掉。目标分支未检出（checkout 为 null）时跳过——无处落提交，差异照旧
    //    留在看板目录由上报提醒兜底。
    // 2) 工作区：未提交改动按停放待遇提交为现场保存提交（软重置后按 doc/test/业务重提，
    //    临时提交不进来源分支历史）；保存失败如实记录，继续既有合回流程兜底。
    // 3) 条目标题读取前移到收编之前，供本单提交主题使用。
    let title = itemId;
    try {
      title = i_readStatus(i_resolveItemDir(dataDir, itemId).dir).title || itemId;
    } catch { title = itemId; }
    if (checkout) f_collectBoardItemDocs(checkout, itemRel, itemId, title);
    // BUG-20261203-006：上报时的未提交改动快照，在现场收编之前取得。整理提交的分组依据只认
    // 这份快照与工作分支草稿提交的路径（f_reportedChangeSet）——现场保存之后才出现的文件不属于
    // 已核验内容，不进提交计划，由整理提交后的兜底闸点名拦截，避免实现漏在目标分支之外。
    const reportedDirty = f_porcelainPathsOf(rec.path);
    const scene = i_saveWorktreeScene({ dataDir, projectRoot: root, itemId });
    if (!scene.ok && scene.error) {
      console.warn(`工作区现场保存失败（继续合回，未提交改动仍由分组提交兜底）：${scene.error}`);
    }
    const logDir = path.join(dataDir, 'runtime', 'commits', 'verification', itemId, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`);
    let targetTip;
    let verification = null;
    const development = { root: rec.path, revision: f_gitOk(rec.path, ['rev-parse', 'HEAD'], '读取上报时工作区提交').trim() };
    for (let attempt = 0; attempt < 3; attempt++) {
      targetTip = f_gitOk(root, ['rev-parse', ref], `读取目标分支 ${target}`).trim();
      if (f_gitRaw(rec.path, ['merge-base', '--is-ancestor', targetTip, 'HEAD']).status !== 0) {
        try {
          i_syncWorktreeToDev(root, rec);
        } catch (e) {
          return f_fail(String(e.message || e), rec.syncConflict?.output || null, rec.syncConflict?.files || []);
        }
      }
      if (f_gitRaw(rec.path, ['merge-base', '--is-ancestor', targetTip, 'HEAD']).status !== 0) {
        return f_fail(`目标分支 ${target} 未同步，无法安全合回；请重新上报`);
      }
      // 登记文件是被 dev 上别的提交删除时，本单无从修复：不合回，点名文件、方法与删除提交，
      // 指引交回分析修订登记（BUG-20261129-003）。其他缺失仍走下方 i_closeoutCases 的原有报错。
      const deleted = i_deletedCaseFiles(rec.path, itemDir, targetTip);
      if (deleted.length) {
        return f_fail(i_deletedCaseFilesReason(itemId, target, deleted, REASON_MAX_CHARS), i_deletedCaseFilesReason(itemId, target, deleted));
      }
      const cases = i_closeoutCases(rec.path, itemDir, { testDirs: i_resolveTestDirs(root), swiftTargets: i_declaredSwiftTargets(root), tsTestCommand: i_declaredTsTestCommand(root) });
      verification = null;
      // REQ-20261220-004 SPEC-06：收口 lint 按目标分支（dev）上的声明执行——工作区删掉 lint
      // 脚本不能让收口静态检查整段消失（dev 声明了 lint 而工作区推导不出时回退 `npm run lint`
      // 规范形态）；dev 未声明时沿工作区推导（工作区自己加的 lint 照跑，只会更严不更松）。
      const lintStep = f_targetHasLintScript(root, targetTip)
        ? (i_closeoutLintStepOf(rec.path) || { command: 'npm', args: ['run', 'lint'] })
        : i_closeoutLintStepOf(rec.path);
      // SPEC-06（BUG-20261224-001 修订）：本单改动过的守卫配置只剩 package.json 在验证期间暂换为
      // 目标分支版本（lint 脚本声明按 dev 生效、依赖段按工作区事实合成）——ESLint 配置不再暂换，
      // 改动集含它的条目在下方受保护拦截处转人工确认；验证后 finally 还原现场（不把恢复动作写进
      // 归因差集，恢复走内存快照 + reset，见 f_stageGuardConfigsForVerify）。
      const guardStage = f_stageGuardConfigsForVerify(rec.path, targetTip, f_reportedChangeSet(rec.path, targetTip, reportedDirty));
      try {
        if (cases.size || lintStep) {
          const revision = f_gitOk(rec.path, ['rev-parse', 'HEAD'], '核对合回前工作区提交').trim();
          const inputs = f_verificationInput(rec.path, targetTip);
          const before = i_runCloseoutChecks(logDir, '合回前验证', rec.path, revision, cases, { lintStep });
          if (inputs !== f_verificationInput(rec.path, targetTip)) {
            if (attempt === 2) return f_fail('验证期间条目工作区持续变化，未合回；请重试');
            continue;
          }
          const error = i_closeoutFailure(before, Infinity);
          verification = { itemRel, logDir, before, development };
          if (error) {
            const reason = `合回前验证失败：${error}`;
            i_writeCloseoutReport(itemDir, { ...verification, error: reason });
            const prefix = '合回前验证失败：';
            const summary = prefix + i_closeoutFailure(before, REASON_MAX_CHARS - prefix.length);
            return f_fail(f_clip(summary, REASON_MAX_CHARS), reason);
          }
        }
      } finally {
        guardStage.restore();
      }
      if (f_gitOk(root, ['rev-parse', ref], '核对验证期间目标分支').trim() === targetTip) break;
      if (attempt === 2) return f_fail(`目标分支 ${target} 持续前进，未使用旧验证结果合回；请重试`);
    }
    // BUG-20261218-013：验证已通过、即将对 dev 产生真实写入（整理提交 / 快进）——此刻校验
    // 执行构建与项目（或承载服务）同源。放在合回前验证之后是刻意的：验证失败时合回本就不会
    // 发生、没有 dev 写入，异构构建执行一次注定失败的验证不产生留痕（串行回执装配口径依赖
    // 这一点）；只有验证通过、即将真实写 dev 的合回才要求同源。不一致抛带 buildConsistency
    // 标记的 i_AtbError，由外层兜底 catch 重抛（回执拒绝 / 命令非 0），不转合回失败留痕。
    await i_assertDispatchBuildConsistency(dataDir, { action: '合回' });
    if (verification) i_writeCloseoutReport(itemDir, verification);
    // REQ-20261201-003：分支最前面从 dev 起连续的系统条目文档提交（上报前规格映射核对所留）原样
    // 保留——它们本身就是合规的 doc 组提交；只整理其后的草稿 / 现场保存提交与未提交改动。
    const keptDocCommits = f_keptItemDocCommits(rec.path, targetTip, itemRel, `doc: ${title} ${itemId}`);
    const regroupBase = keptDocCommits.length ? keptDocCommits.at(-1).hash : targetTip;
    const changed = f_reportedChangeSet(rec.path, regroupBase, reportedDirty);
    // 合回前验证生成的验证记录随 doc 组入库（REQ-20261215-002）：验证节由 i_writeCloseoutReport
    // 在本函数验证环节写入 test-report.md——它是系统产出的验证记录，不是本单实现，不属于
    // BUG-20261203-006「现场保存之后才出现」的排除对象；此前它不在改动差集里，必被下方兜底闸
    // 拦下（验证真实运行的条目合回必失败）。与合回后复验报告的留痕提交（f_commitCloseoutReport）
    // 同口径：只补条目目录内当前有差异的验证报告。
    for (const rel of [`${itemRel}/test-report.md`]) {
      if (String(f_gitRaw(rec.path, ['status', '--porcelain', '-uall', '--', rel]).stdout || '').trim()) changed.add(rel);
    }
    // REQ-20261220-004 SPEC-01/02/05/07/08 受保护路径拦截：改动集已按 f_reportedChangeSet 口径
    // 算出、尚未产生任何 dev 写入（分组提交与快进都在后面）——逐路径与清单匹配，命中任一模式、
    // 清单文件自身被本单改动（含删除）或清单无法解析（宁可误拦）时，按「合回失败」同形态挂起为
    // 待人工确认：不分组提交、不快进，工作区现场原样保留；普通改动整体一并等确认（SPEC-05，
    // 不拆分）。人工「确认合回」经确认闭环以 allowProtected 重入时越过本拦截，其余核验照常。
    const protectedHit = f_protectedInterceptOf({ rec, changed: [...changed], base: regroupBase, allowProtected });
    if (protectedHit) {
      const failed = f_fail(protectedHit.reason, protectedHit.errorFull, protectedHit.files.map((f) => f.path));
      // 挂起记录补受保护块（f_fail 已按「合回失败」落盘；受保护块随工作区记录保存供看板呈现
      // 受保护文件与差异摘要），并把同一结构随返回值带给收口编排层（→ 确认记录字段）。
      // listPath 取拦截结果自带值：清单命中为清单路径，ESLint 配置内置判定为 null（界面据此
      // 如实区分两类来源，不虚构清单）。
      rec.protectedBlock = {
        listPath: protectedHit.listPath,
        unparsable: protectedHit.unparsable,
        files: protectedHit.files,
        others: protectedHit.others,
        at: f_nowIso(),
      };
      f_saveWorktree(dataDir, rec);
      failed.protectedBlock = { ...rec.protectedBlock };
      return failed;
    }
    // BUG-20261221-008（默认值翻转）→ BUG-20261222-015（声明下线）：根第一层文档改动（未提交
    // 默认与已提交）一律随本单 doc 组进 dev；REQ-20261216-001：工作分支上已提交的文档（最终
    // 差异里有、上报时未提交快照里没有）一并随 doc 组进 dev（提交即视同已登记，SPEC-04）。
    const groups = f_groupChangedPaths(root, itemId, changed,
      f_committedRootDocsOf({ wtPath: rec.path, base: regroupBase, itemId, reportedDirty, changed }));
    const checks = new Map();
    if (checkout) checks.set(checkout, [...groups.doc, ...groups.test, ...groups.biz]);
    checks.set(root, [...(checks.get(root) || []), ...groups.returned]);
    for (const [dir, paths] of checks) {
      if (!paths.length) continue;
      const status = f_gitOk(dir, ['status', '--porcelain', '-uall'], '读取目录状态');
      // 改名行的新旧两个路径都算脏路径：主仓里已暂存改名的旧路径同样会与本次合回冲突（BUG-20261202-006）。
      const dirty = new Set(status.split('\n').filter(Boolean).flatMap(f_porcelainLinePaths));
      const conflicts = paths.filter(p => dirty.has(p));
      if (conflicts.length) {
        return f_fail(`合回失败：看板目录或目标分支检出目录里有会冲突的未提交改动（${conflicts.slice(0, 5).join('、')}）；请核对后重试`, null, conflicts);
      }
    }
    // 整理提交：工作分支软重置到 dev 最新提交（前面有保留的系统文档提交时重置到其最后一笔），再按
    // doc / test / 业务重新分组提交（dev 历史保持线性；草稿与停放提交不进 dev）。提交全部成功后才允许快进。
    f_gitOk(rec.path, ['reset', '--soft', regroupBase], '工作分支软重置到已核验的目标提交');
    f_gitRaw(rec.path, ['reset']); // 对齐暂存区到 dev（草稿差异改为未提交形态，供下方提交读取）
    const bizType = itemId.startsWith('REQ') ? 'feat' : 'fix';
    const plan = [
      ['doc', groups.doc, `doc: ${title} ${itemId}`],
      ['test', groups.test, `test: ${title} ${itemId}`],
      ['biz', groups.biz, `${bizType}: ${title} ${itemId}`],
    ].filter(([, paths]) => paths.length);
    const commits = [];
    try {
      for (const [, paths, subject] of plan) {
        for (let i = 0; i < paths.length; i += PATH_CHUNK) {
          const chunk = paths.slice(i, i + PATH_CHUNK);
          try {
            f_gitOk(rec.path, ['add', '-A', '--', ...chunk], 'git add');
          } catch {
            for (const p of chunk) {
              const matchable = fs.existsSync(path.join(rec.path, p))
                || f_gitRaw(rec.path, ['ls-files', '--error-unmatch', '--', p]).status === 0;
              if (!matchable) continue;
              f_gitOk(rec.path, ['add', '-A', '--', p], 'git add');
            }
          }
        }
        const commit = i_commitPaths(rec.path, paths, subject);
        const invalid = i_validateCommitSubject(commit.subject, itemId);
        if (invalid) throw new i_AtbError(`${subject.split(':')[0]} 组提交消息不合规：${invalid}`);
        commits.push(commit);
      }
    } catch (e) {
      return f_fail(
        `合回失败：整理提交时 Git 写入失败：${f_clip(String(e && e.message ? e.message : e), 120)}；故障排除后重试合回（已进 dev 的提交不会重复）`,
        String(e).slice(0, 4000),
      );
    }
    // REQ-20261211-007：特性开关登记——识别条目 README 的机器标记行，在工作分支落一笔登记 /
    // 移除登记提交（随快进进 dev，计入 landedCommits 如实记账）。失败不阻断合回主流程
    //（README 异常流程），错误经控制台输出可见；重复合回按幂等口径不产生重复记录。
    try {
      const flagCommit = f_syncFeatureFlagRegistry(rec.path, dataDir, itemRel, itemId);
      if (flagCommit) commits.push(flagCommit);
    } catch (e) {
      console.error(`特性开关登记失败（不阻断合回）：${f_clip(String(e && e.message ? e.message : e), 200)}`);
    }
    // BUG-20261203-006 兜底闸：整理提交完成后，工作区里不允许再有提交计划之外的未提交改动——
    // 有即说明本单改动没被分组提交清单覆盖（如清单遗漏的业务实现文件）。此时若继续快进，
    // 实现会留在工作区而 dev 复验必败且无指向原因。按人工决策 q1 的排除口径，按归还规则带回
    // 看板目录、本就不进任何提交的路径不算遗留：别的条目目录文件（groups.returned；根第一层
    // 文档已随 doc 组进 dev，不再有 rootDocs 归还形态——BUG-20261222-015）——排除集合与整理
    // 提交同源（同一次 f_groupChangedPaths 分组结果），无双重归属窗口。排除后仍有剩余时列出
    // 遗留路径、按合回失败停下并保留工作区，交人工核对后再重试；已完成的分组提交保留，重试
    // 不重复。
    const sparePaths = new Set(groups.returned);
    const leftoverPaths = [...f_porcelainPathsOf(rec.path)].filter((p) => !sparePaths.has(p));
    if (leftoverPaths.length) {
      return f_fail(
        `合回失败：整理提交后工作区仍有未提交改动（${leftoverPaths.slice(0, 5).join('、')}${leftoverPaths.length > 5 ? ' 等' : ''}）；这些改动不在本次提交计划里，为避免实现漏在 ${target} 之外已停止合回，工作区原样保留，请核对后重试`,
        `整理提交后工作区未提交改动：\n${leftoverPaths.join('\n')}`,
        leftoverPaths,
      );
    }
    const workTip = f_gitOk(rec.path, ['rev-parse', 'HEAD'], '读取整理后的提交').trim();
    const files = [...groups.returned].map(rel => ({
      rel, source: f_cleanupFileHash(path.join(rec.path, rel)), destination: f_cleanupFileHash(path.join(root, rel)),
    }));
    // 先确认目标仍可快进，再登记已合回后的清理计划。快进对象除了本单新提交，还包括被原样
    // 保留的系统条目文档提交（REQ-20261201-003）——它们已把工作分支头推到 dev 之前；没有
    // 剩余改动可重提时 commits 为空、workTip 仍领先 dev，同样必须快进，否则保留的 doc 提交
    // 随工作区删除一起丢失，dev 上看不到收口文档提交（BUG-20261201-008：长标题提交主题缺失）。
    const advanceTip = workTip !== targetTip ? workTip : null;
    if (advanceTip) {
      const newTip = advanceTip;
      if (f_gitRaw(root, ['merge-base', '--is-ancestor', targetTip, newTip]).status !== 0
          || f_gitOk(root, ['rev-parse', ref], '重新读取目标分支').trim() !== targetTip
          || f_targetCheckout(root, target) !== checkout) {
        return f_fail(`合回失败：目标分支 ${target} 或其检出位置在收口期间变化；请重试`);
      }
      try {
        if (checkout) f_gitOk(checkout, ['merge', '--ff-only', newTip], `快进 ${target}`);
        else f_gitOk(root, ['update-ref', ref, newTip, targetTip], `快进 ${target}`);
      } catch (e) {
        const error = String(e.message || e);
        return f_fail(`合回失败：快进 ${target} 被 Git 拒绝：${f_clip(error, 120)}`, f_clip(error, 4000));
      }
    }
    const mergedTip = advanceTip ? workTip : targetTip;
    // 落在 dev 上的提交如实记账：本单新提交之外，被保留并随本次快进入库的系统条目文档提交
    // 也是本单 doc 组提交（工作分支与来源分支随清理删除，git 历史只在 dev 上可检索）。
    const landedCommits = advanceTip
      ? [...keptDocCommits.map((c) => ({ hash: c.hash, subject: c.subject })), ...commits]
      : [];
    // BUG-20261221-008（EXPECT-03）→ BUG-20261222-015：根文档去向清单随收口结果上抛——本单
    // 改动的每个根第一层文档一条，去向恒为 'dev-doc-group'（随本单 doc 组进 dev；「暂不进
    // dev」取值 held 随反向声明一并下线），附承载提交 hash 与主题——在 regroupBase..HEAD 范围
    // 提交（整理提交计划与被保留的系统条目文档提交）内按「最新一笔触及该路径的提交」定位，
    // 与 dev 上可查的提交一致。
    const rangeCommits = []; // 解析期间 [0] 是当前（最新）提交；解析完按时间升序
    const rangeLog = f_gitRaw(rec.path, ['log', '--format=%H%x00%s', '--name-only', '--no-renames', `${regroupBase}..HEAD`]);
    if (rangeLog.status === 0) {
      for (const line of String(rangeLog.stdout || '').split('\n')) {
        if (!line.includes('\0')) {
          const t = line.trim();
          if (t && rangeCommits.length) rangeCommits[0].paths.push(t);
          continue;
        }
        const [hash, subject] = line.split('\0');
        rangeCommits.unshift({ hash, subject, paths: [] });
      }
    }
    const rootDocs = [...changed].filter((p) => f_isRootLevelDoc(p)).sort()
      .map((rel) => {
        const carrying = rangeCommits.filter((c) => c.paths.includes(rel)).at(-1);
        return { rel, destination: 'dev-doc-group', ...(carrying ? { hash: carrying.hash, subject: carrying.subject } : {}) };
      });
    if (verification) verification.installRequired = f_dependenciesChanged(root, targetTip, mergedTip);
    rec.cleanup = { target, mergedTip, workTip, commits: landedCommits, files,
      ...(rootDocs.length ? { rootDocs } : {}), ...(verification ? { verification } : {}) };
    rec.state = 'cleanup-pending';
    rec.reason = '已合回，清理待处理';
    f_saveWorktree(dataDir, rec);
    f_writeMergeLedger(dataDir, { itemId, title, commits: landedCommits, runId: run && run.runId });
    return f_retryWorktreeCleanup({ dataDir, projectRoot: root, itemId });
  } catch (e) {
    // BUG-20261218-013：构建不一致的拒绝不是「合回失败」——原样上抛给调用方（回执整体拒绝 /
    // 命令非 0 退出），工作区与账本保持拒绝前状态；转成 f_fail 留痕会让回执照常通过。
    if (e && e.buildConsistency === true) throw e;
    return f_fail(
      `合回失败：${f_clip(String(e && e.message ? e.message : e), 150)}`,
      String(e).slice(0, 4000),
    );
  }
}

// 异步孪生（BUG-20261210-001）：看板服务的后台确认任务与 cron 空闲补做专用——合回前验证改经
// i_runCloseoutChecksAsync 以 spawn 后台执行（不阻塞事件循环，看板服务照常响应，阶段经 onStage
// 上报），合回成功后的复验与清理改走 f_retryWorktreeCleanupAsync（其复验同样异步）；其余判定、
// 分组提交与结论口径与同步版 f_mergeBack 完全一致，两体需同步维护。
export async function i_mergeBackAsync(options) {
  return f_withCloseoutLock(options.dataDir, options.itemId, () => f_mergeBackAsync(options));
}

// 私有：按验证、快进、复验的顺序执行并记录收口（f_mergeBack 的异步孪生，BUG-20261210-001）。
// REQ-20261220-004：allowProtected 与同步体同口径（人工「确认合回」重入越过受保护路径拦截）。
async function f_mergeBackAsync({ dataDir, projectRoot, itemId, run = null, onStage = null, allowProtected = false }) {
  const root = path.resolve(projectRoot);
  const rec = i_readWorktree(dataDir, itemId);
  const f_fail = (reason, errorFull = null, conflictFiles = []) => {
    if (rec) {
      rec.state = 'merge-failed';
      rec.reason = f_clip(reason, REASON_MAX_CHARS);
      delete rec.syncConflicts;
      delete rec.protectedBlock; // REQ-20261220-004：非受保护失败不留旧轮受保护块（新拦截会重设）
      // 完整原因随记录保存，供看板和人工核对（短原因只有 200 字）。
      if (errorFull) rec.errorFull = String(errorFull);
      else delete rec.errorFull;
      f_saveWorktree(dataDir, rec);
    }
    return { status: 'failed', commits: [], reason, ...(errorFull ? { errorFull } : {}), conflictFiles, worktreeState: 'merge-failed' };
  };
  try {
    if (rec?.cleanup) return await f_retryWorktreeCleanupAsync({ dataDir, projectRoot: root, itemId, onStage });
    if (!rec || !f_isValidWorktreeDir(root, rec)) {
      return f_fail('工作区不存在或已失效，无法合回');
    }
    // BUG-20261215-004：异步孪生对将真正执行的合回动作同样先核对项目根依赖一致性（与同步版
    // 同一检查、同一口径、同一位置——清理续做分支之后，避免依赖安装续做被前置核对死锁）。
    const deps = i_depsConsistencyOf(root);
    if (!deps.ok) {
      const reason = i_depsConsistencyMessage(deps.problems);
      return f_fail(reason, reason);
    }
    const target = rec.targetBranch || LEGACY_TARGET;
    const ref = `refs/heads/${target}`;
    const checkout = f_targetCheckout(root, target);
    const itemRel = path.relative(root, i_resolveItemDir(dataDir, itemId).dir);
    const itemDir = path.join(rec.path, itemRel);
    // REQ-20261128-001 SPEC-02 兜底闸：同步/合回前先收编现场——
    // 1) 主仓（目标分支检出目录）：补交条目目录内本单未提交文档（doc 组，目录即归属，
    //    目录外旧改动不碰）。提交失败抛错 → 按合回失败处理：现场保留，人工修正后重试，
    //    不静默吞掉。目标分支未检出（checkout 为 null）时跳过——无处落提交，差异照旧
    //    留在看板目录由上报提醒兜底。
    // 2) 工作区：未提交改动按停放待遇提交为现场保存提交（软重置后按 doc/test/业务重提，
    //    临时提交不进来源分支历史）；保存失败如实记录，继续既有合回流程兜底。
    // 3) 条目标题读取前移到收编之前，供本单提交主题使用。
    let title = itemId;
    try {
      title = i_readStatus(i_resolveItemDir(dataDir, itemId).dir).title || itemId;
    } catch { title = itemId; }
    if (checkout) f_collectBoardItemDocs(checkout, itemRel, itemId, title);
    // BUG-20261203-006：上报时的未提交改动快照，在现场收编之前取得。整理提交的分组依据只认
    // 这份快照与工作分支草稿提交的路径（f_reportedChangeSet）——现场保存之后才出现的文件不属于
    // 已核验内容，不进提交计划，由整理提交后的兜底闸点名拦截，避免实现漏在目标分支之外。
    const reportedDirty = f_porcelainPathsOf(rec.path);
    const scene = i_saveWorktreeScene({ dataDir, projectRoot: root, itemId });
    if (!scene.ok && scene.error) {
      console.warn(`工作区现场保存失败（继续合回，未提交改动仍由分组提交兜底）：${scene.error}`);
    }
    const logDir = path.join(dataDir, 'runtime', 'commits', 'verification', itemId, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`);
    let targetTip;
    let verification = null;
    const development = { root: rec.path, revision: f_gitOk(rec.path, ['rev-parse', 'HEAD'], '读取上报时工作区提交').trim() };
    for (let attempt = 0; attempt < 3; attempt++) {
      targetTip = f_gitOk(root, ['rev-parse', ref], `读取目标分支 ${target}`).trim();
      if (f_gitRaw(rec.path, ['merge-base', '--is-ancestor', targetTip, 'HEAD']).status !== 0) {
        try {
          i_syncWorktreeToDev(root, rec);
        } catch (e) {
          return f_fail(String(e.message || e), rec.syncConflict?.output || null, rec.syncConflict?.files || []);
        }
      }
      if (f_gitRaw(rec.path, ['merge-base', '--is-ancestor', targetTip, 'HEAD']).status !== 0) {
        return f_fail(`目标分支 ${target} 未同步，无法安全合回；请重新上报`);
      }
      // 登记文件是被 dev 上别的提交删除时，本单无从修复：不合回，点名文件、方法与删除提交，
      // 指引交回分析修订登记（BUG-20261129-003）。其他缺失仍走下方 i_closeoutCases 的原有报错。
      const deleted = i_deletedCaseFiles(rec.path, itemDir, targetTip);
      if (deleted.length) {
        return f_fail(i_deletedCaseFilesReason(itemId, target, deleted, REASON_MAX_CHARS), i_deletedCaseFilesReason(itemId, target, deleted));
      }
      const cases = i_closeoutCases(rec.path, itemDir, { testDirs: i_resolveTestDirs(root), swiftTargets: i_declaredSwiftTargets(root), tsTestCommand: i_declaredTsTestCommand(root) });
      verification = null;
      // REQ-20261220-004 SPEC-06：lintStep 与守卫配置暂换口径与同步体完全一致（两体同步维护；
      // ESLint 配置不再暂换的修订同口径，见 f_guardConfigPathOf / f_protectedInterceptOf）。
      const lintStep = f_targetHasLintScript(root, targetTip)
        ? (i_closeoutLintStepOf(rec.path) || { command: 'npm', args: ['run', 'lint'] })
        : i_closeoutLintStepOf(rec.path);
      const guardStage = f_stageGuardConfigsForVerify(rec.path, targetTip, f_reportedChangeSet(rec.path, targetTip, reportedDirty));
      try {
        if (cases.size || lintStep) {
          const revision = f_gitOk(rec.path, ['rev-parse', 'HEAD'], '核对合回前工作区提交').trim();
          const inputs = f_verificationInput(rec.path, targetTip);
          const before = await i_runCloseoutChecksAsync(logDir, '合回前验证', rec.path, revision, cases, { onStage, lintStep });
          if (inputs !== f_verificationInput(rec.path, targetTip)) {
            if (attempt === 2) return f_fail('验证期间条目工作区持续变化，未合回；请重试');
            continue;
          }
          const error = i_closeoutFailure(before, Infinity);
          verification = { itemRel, logDir, before, development };
          if (error) {
            const reason = `合回前验证失败：${error}`;
            i_writeCloseoutReport(itemDir, { ...verification, error: reason });
            const prefix = '合回前验证失败：';
            const summary = prefix + i_closeoutFailure(before, REASON_MAX_CHARS - prefix.length);
            return f_fail(f_clip(summary, REASON_MAX_CHARS), reason);
          }
        }
      } finally {
        guardStage.restore();
      }
      if (f_gitOk(root, ['rev-parse', ref], '核对验证期间目标分支').trim() === targetTip) break;
      if (attempt === 2) return f_fail(`目标分支 ${target} 持续前进，未使用旧验证结果合回；请重试`);
    }
    // BUG-20261218-013：验证已通过、即将对 dev 产生真实写入（整理提交 / 快进）——此刻校验
    // 执行构建与项目（或承载服务）同源。放在合回前验证之后是刻意的：验证失败时合回本就不会
    // 发生、没有 dev 写入，异构构建执行一次注定失败的验证不产生留痕（串行回执装配口径依赖
    // 这一点）；只有验证通过、即将真实写 dev 的合回才要求同源。不一致抛带 buildConsistency
    // 标记的 i_AtbError，由外层兜底 catch 重抛（回执拒绝 / 命令非 0），不转合回失败留痕。
    await i_assertDispatchBuildConsistency(dataDir, { action: '合回' });
    if (verification) i_writeCloseoutReport(itemDir, verification);
    // REQ-20261201-003：分支最前面从 dev 起连续的系统条目文档提交（上报前规格映射核对所留）原样
    // 保留——它们本身就是合规的 doc 组提交；只整理其后的草稿 / 现场保存提交与未提交改动。
    const keptDocCommits = f_keptItemDocCommits(rec.path, targetTip, itemRel, `doc: ${title} ${itemId}`);
    const regroupBase = keptDocCommits.length ? keptDocCommits.at(-1).hash : targetTip;
    const changed = f_reportedChangeSet(rec.path, regroupBase, reportedDirty);
    // 合回前验证生成的验证记录随 doc 组入库（REQ-20261215-002）：验证节由 i_writeCloseoutReport
    // 在本函数验证环节写入 test-report.md——它是系统产出的验证记录，不是本单实现，不属于
    // BUG-20261203-006「现场保存之后才出现」的排除对象；此前它不在改动差集里，必被下方兜底闸
    // 拦下（验证真实运行的条目合回必失败）。与合回后复验报告的留痕提交（f_commitCloseoutReport）
    // 同口径：只补条目目录内当前有差异的验证报告。
    for (const rel of [`${itemRel}/test-report.md`]) {
      if (String(f_gitRaw(rec.path, ['status', '--porcelain', '-uall', '--', rel]).stdout || '').trim()) changed.add(rel);
    }
    // REQ-20261220-004 SPEC-01/02/05/07/08 受保护路径拦截：点位与结构同同步体（两体同步维护）。
    const protectedHit = f_protectedInterceptOf({ rec, changed: [...changed], base: regroupBase, allowProtected });
    if (protectedHit) {
      const failed = f_fail(protectedHit.reason, protectedHit.errorFull, protectedHit.files.map((f) => f.path));
      rec.protectedBlock = {
        listPath: protectedHit.listPath,
        unparsable: protectedHit.unparsable,
        files: protectedHit.files,
        others: protectedHit.others,
        at: f_nowIso(),
      };
      f_saveWorktree(dataDir, rec);
      failed.protectedBlock = { ...rec.protectedBlock };
      return failed;
    }
    // BUG-20261221-008（默认值翻转）→ BUG-20261222-015（声明下线）：根第一层文档改动（未提交
    // 默认与已提交）一律随本单 doc 组进 dev；REQ-20261216-001：工作分支上已提交的文档（最终
    // 差异里有、上报时未提交快照里没有）一并随 doc 组进 dev（提交即视同已登记，SPEC-04）。
    const groups = f_groupChangedPaths(root, itemId, changed,
      f_committedRootDocsOf({ wtPath: rec.path, base: regroupBase, itemId, reportedDirty, changed }));
    const checks = new Map();
    if (checkout) checks.set(checkout, [...groups.doc, ...groups.test, ...groups.biz]);
    checks.set(root, [...(checks.get(root) || []), ...groups.returned]);
    for (const [dir, paths] of checks) {
      if (!paths.length) continue;
      const status = f_gitOk(dir, ['status', '--porcelain', '-uall'], '读取目录状态');
      // 改名行的新旧两个路径都算脏路径：主仓里已暂存改名的旧路径同样会与本次合回冲突（BUG-20261202-006）。
      const dirty = new Set(status.split('\n').filter(Boolean).flatMap(f_porcelainLinePaths));
      const conflicts = paths.filter(p => dirty.has(p));
      if (conflicts.length) {
        return f_fail(`合回失败：看板目录或目标分支检出目录里有会冲突的未提交改动（${conflicts.slice(0, 5).join('、')}）；请核对后重试`, null, conflicts);
      }
    }
    // 整理提交：工作分支软重置到 dev 最新提交（前面有保留的系统文档提交时重置到其最后一笔），再按
    // doc / test / 业务重新分组提交（dev 历史保持线性；草稿与停放提交不进 dev）。提交全部成功后才允许快进。
    f_gitOk(rec.path, ['reset', '--soft', regroupBase], '工作分支软重置到已核验的目标提交');
    f_gitRaw(rec.path, ['reset']); // 对齐暂存区到 dev（草稿差异改为未提交形态，供下方提交读取）
    const bizType = itemId.startsWith('REQ') ? 'feat' : 'fix';
    const plan = [
      ['doc', groups.doc, `doc: ${title} ${itemId}`],
      ['test', groups.test, `test: ${title} ${itemId}`],
      ['biz', groups.biz, `${bizType}: ${title} ${itemId}`],
    ].filter(([, paths]) => paths.length);
    const commits = [];
    try {
      for (const [, paths, subject] of plan) {
        for (let i = 0; i < paths.length; i += PATH_CHUNK) {
          const chunk = paths.slice(i, i + PATH_CHUNK);
          try {
            f_gitOk(rec.path, ['add', '-A', '--', ...chunk], 'git add');
          } catch {
            for (const p of chunk) {
              const matchable = fs.existsSync(path.join(rec.path, p))
                || f_gitRaw(rec.path, ['ls-files', '--error-unmatch', '--', p]).status === 0;
              if (!matchable) continue;
              f_gitOk(rec.path, ['add', '-A', '--', p], 'git add');
            }
          }
        }
        const commit = i_commitPaths(rec.path, paths, subject);
        const invalid = i_validateCommitSubject(commit.subject, itemId);
        if (invalid) throw new i_AtbError(`${subject.split(':')[0]} 组提交消息不合规：${invalid}`);
        commits.push(commit);
      }
    } catch (e) {
      return f_fail(
        `合回失败：整理提交时 Git 写入失败：${f_clip(String(e && e.message ? e.message : e), 120)}；故障排除后重试合回（已进 dev 的提交不会重复）`,
        String(e).slice(0, 4000),
      );
    }
    // REQ-20261211-007：特性开关登记——识别条目 README 的机器标记行，在工作分支落一笔登记 /
    // 移除登记提交（随快进进 dev，计入 landedCommits 如实记账）。失败不阻断合回主流程
    //（README 异常流程），错误经控制台输出可见；重复合回按幂等口径不产生重复记录。
    try {
      const flagCommit = f_syncFeatureFlagRegistry(rec.path, dataDir, itemRel, itemId);
      if (flagCommit) commits.push(flagCommit);
    } catch (e) {
      console.error(`特性开关登记失败（不阻断合回）：${f_clip(String(e && e.message ? e.message : e), 200)}`);
    }
    // BUG-20261203-006 兜底闸：整理提交完成后，工作区里不允许再有提交计划之外的未提交改动——
    // 有即说明本单改动没被分组提交清单覆盖（如清单遗漏的业务实现文件）。此时若继续快进，
    // 实现会留在工作区而 dev 复验必败且无指向原因。按人工决策 q1 的排除口径，按归还规则带回
    // 看板目录、本就不进任何提交的路径不算遗留：别的条目目录文件（groups.returned；根第一层
    // 文档已随 doc 组进 dev，不再有 rootDocs 归还形态——BUG-20261222-015）——排除集合与整理
    // 提交同源（同一次 f_groupChangedPaths 分组结果），无双重归属窗口。排除后仍有剩余时列出
    // 遗留路径、按合回失败停下并保留工作区，交人工核对后再重试；已完成的分组提交保留，重试
    // 不重复。
    const sparePaths = new Set(groups.returned);
    const leftoverPaths = [...f_porcelainPathsOf(rec.path)].filter((p) => !sparePaths.has(p));
    if (leftoverPaths.length) {
      return f_fail(
        `合回失败：整理提交后工作区仍有未提交改动（${leftoverPaths.slice(0, 5).join('、')}${leftoverPaths.length > 5 ? ' 等' : ''}）；这些改动不在本次提交计划里，为避免实现漏在 ${target} 之外已停止合回，工作区原样保留，请核对后重试`,
        `整理提交后工作区未提交改动：\n${leftoverPaths.join('\n')}`,
        leftoverPaths,
      );
    }
    const workTip = f_gitOk(rec.path, ['rev-parse', 'HEAD'], '读取整理后的提交').trim();
    const files = [...groups.returned].map(rel => ({
      rel, source: f_cleanupFileHash(path.join(rec.path, rel)), destination: f_cleanupFileHash(path.join(root, rel)),
    }));
    // 先确认目标仍可快进，再登记已合回后的清理计划。快进对象除了本单新提交，还包括被原样
    // 保留的系统条目文档提交（REQ-20261201-003）——它们已把工作分支头推到 dev 之前；没有
    // 剩余改动可重提时 commits 为空、workTip 仍领先 dev，同样必须快进，否则保留的 doc 提交
    // 随工作区删除一起丢失，dev 上看不到收口文档提交（BUG-20261201-008：长标题提交主题缺失）。
    const advanceTip = workTip !== targetTip ? workTip : null;
    if (advanceTip) {
      const newTip = advanceTip;
      if (f_gitRaw(root, ['merge-base', '--is-ancestor', targetTip, newTip]).status !== 0
          || f_gitOk(root, ['rev-parse', ref], '重新读取目标分支').trim() !== targetTip
          || f_targetCheckout(root, target) !== checkout) {
        return f_fail(`合回失败：目标分支 ${target} 或其检出位置在收口期间变化；请重试`);
      }
      try {
        if (checkout) f_gitOk(checkout, ['merge', '--ff-only', newTip], `快进 ${target}`);
        else f_gitOk(root, ['update-ref', ref, newTip, targetTip], `快进 ${target}`);
      } catch (e) {
        const error = String(e.message || e);
        return f_fail(`合回失败：快进 ${target} 被 Git 拒绝：${f_clip(error, 120)}`, f_clip(error, 4000));
      }
    }
    const mergedTip = advanceTip ? workTip : targetTip;
    // 落在 dev 上的提交如实记账：本单新提交之外，被保留并随本次快进入库的系统条目文档提交
    // 也是本单 doc 组提交（工作分支与来源分支随清理删除，git 历史只在 dev 上可检索）。
    const landedCommits = advanceTip
      ? [...keptDocCommits.map((c) => ({ hash: c.hash, subject: c.subject })), ...commits]
      : [];
    // BUG-20261221-008（EXPECT-03）→ BUG-20261222-015：根文档去向清单随收口结果上抛——本单
    // 改动的每个根第一层文档一条，去向恒为 'dev-doc-group'（随本单 doc 组进 dev；「暂不进
    // dev」取值 held 随反向声明一并下线），附承载提交 hash 与主题——在 regroupBase..HEAD 范围
    // 提交（整理提交计划与被保留的系统条目文档提交）内按「最新一笔触及该路径的提交」定位，
    // 与 dev 上可查的提交一致。
    const rangeCommits = []; // 解析期间 [0] 是当前（最新）提交；解析完按时间升序
    const rangeLog = f_gitRaw(rec.path, ['log', '--format=%H%x00%s', '--name-only', '--no-renames', `${regroupBase}..HEAD`]);
    if (rangeLog.status === 0) {
      for (const line of String(rangeLog.stdout || '').split('\n')) {
        if (!line.includes('\0')) {
          const t = line.trim();
          if (t && rangeCommits.length) rangeCommits[0].paths.push(t);
          continue;
        }
        const [hash, subject] = line.split('\0');
        rangeCommits.unshift({ hash, subject, paths: [] });
      }
    }
    const rootDocs = [...changed].filter((p) => f_isRootLevelDoc(p)).sort()
      .map((rel) => {
        const carrying = rangeCommits.filter((c) => c.paths.includes(rel)).at(-1);
        return { rel, destination: 'dev-doc-group', ...(carrying ? { hash: carrying.hash, subject: carrying.subject } : {}) };
      });
    if (verification) verification.installRequired = f_dependenciesChanged(root, targetTip, mergedTip);
    rec.cleanup = { target, mergedTip, workTip, commits: landedCommits, files,
      ...(rootDocs.length ? { rootDocs } : {}), ...(verification ? { verification } : {}) };
    rec.state = 'cleanup-pending';
    rec.reason = '已合回，清理待处理';
    f_saveWorktree(dataDir, rec);
    f_writeMergeLedger(dataDir, { itemId, title, commits: landedCommits, runId: run && run.runId });
    return await f_retryWorktreeCleanupAsync({ dataDir, projectRoot: root, itemId, onStage });
  } catch (e) {
    // BUG-20261218-013：构建不一致的拒绝不是「合回失败」——原样上抛给调用方（回执整体拒绝 /
    // 命令非 0 退出），工作区与账本保持拒绝前状态；转成 f_fail 留痕会让回执照常通过。
    if (e && e.buildConsistency === true) throw e;
    return f_fail(
      `合回失败：${f_clip(String(e && e.message ? e.message : e), 150)}`,
      String(e).slice(0, 4000),
    );
  }
}

// ---------- 合回后的补充上报与看板目录误写提醒 ----------

// 内部：包内协作——合回成功后再次上报：只把看板目录条目目录里的测试报告按 doc 组提交
//（不做快照归因，已合回的代码与测试不重复提交，SPEC-03「合回后再次上报」）。
// 永不抛错，返回 autoCommit 形态结果。
export function i_commitReportDocOnly({ dataDir, projectRoot, itemId }) {
  const root = path.resolve(projectRoot);
  try {
    const { dir } = i_resolveItemDir(dataDir, itemId);
    const title = i_readStatus(dir).title || itemId;
    const repoTop = f_gitOk(root, ['rev-parse', '--show-toplevel'], '定位仓库根').trim();
    const rel = path.relative(repoTop, fs.realpathSync(dir)).split(path.sep).join('/');
    const reportRel = `${rel}/test-report.md`;
    const dirty = String(f_gitRaw(root, ['status', '--porcelain', '--', reportRel]).stdout || '');
    if (!dirty.trim()) {
      return { status: 'skipped', commits: [], reason: '测试报告无差异，无需重复提交' };
    }
    const commit = i_commitPaths(root, [reportRel], `doc: ${title} ${itemId}`);
    const invalid = i_validateCommitSubject(commit.subject, itemId);
    if (invalid) throw new i_AtbError(`提交消息不合规：${invalid}`);
    f_writeMergeLedger(dataDir, { itemId, title, commits: [commit], runId: `manual-${itemId}` });
    return { status: 'committed', commits: [commit], reason: null };
  } catch (e) {
    return { status: 'failed', commits: [], reason: f_clip(`报告补交失败：${String(e && e.message ? e.message : e)}`, 200), errorFull: String(e).slice(0, 4000) };
  }
}

// 内部：包内协作——主仓遗留文件（REQ-20261129-003 SPEC-03）：主仓里不属于任何条目目录、未被 Git
// 忽略的已跟踪改动（已暂存、未暂存、删除）与未跟踪文件，路径相对仓库根。只读扫描，不清理、不提交、
// 不改动这些文件；Git 状态读取失败返回空（提醒静默跳过，不影响上报本身）。
const ITEM_DIR_PATH_RE = /^agent-team-board\/data\/(?:requirements|bugs)\/[^/]+\//;

export function i_mainRepoStrayOf(projectRoot) {
  const root = path.resolve(projectRoot);
  try {
    const repoTop = f_gitOk(root, ['rev-parse', '--show-toplevel'], '定位仓库根').trim();
    const out = String(f_gitRaw(root, ['status', '--porcelain', '-uall']).stdout || '');
    return out.split('\n')
      .filter(Boolean)
      .flatMap(f_porcelainLinePaths) // 路径解析与改动集合同口径（BUG-20261217-012）
      .filter((rel) => !ITEM_DIR_PATH_RE.test(rel));
  } catch {
    return [];
  }
}

// 内部：包内协作——看板目录里本单条目目录的未提交改动（工作区模式下不会被合回，
// 上报时提醒，SPEC-02 异常）。
export function i_strayBoardChangesOf(projectRoot, itemId) {
  const root = path.resolve(projectRoot);
  try {
    const { dir } = i_resolveItemDir(f_dataDirOf(root), itemId);
    const repoTop = f_gitOk(root, ['rev-parse', '--show-toplevel'], '定位仓库根').trim();
    const rel = path.relative(repoTop, fs.realpathSync(dir)).split(path.sep).join('/');
    const out = String(f_gitRaw(root, ['status', '--porcelain', '-uall', '--', rel]).stdout || '');
    return out.split('\n').filter(Boolean).flatMap(f_porcelainLinePaths); // 同口径解析（BUG-20261217-012）
  } catch {
    return [];
  }
}
