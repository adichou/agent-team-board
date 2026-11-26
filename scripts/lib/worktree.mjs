// REQ-20261125-005 独立工作区（git worktree）生命周期数据层。
// 每张开发中的条目在自己的 git worktree（「工作区」）里开发：认领时以 dev 最新提交为起点创建
// （或复用同名工作区并同步 dev），改动只落工作区；收口时把工作区改动整理成标准分组提交、
// 只快进合回 dev（合回 = merge-back），随后删除工作区；无法正常收口时把现场提交到书签分支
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
import {
  i_AtbError,
  i_ID_RE,
  i_writeJsonAtomic,
  i_projectRootOfBoard,
  i_resolveItemDir,
  i_readStatus,
} from './core-base.mjs';
import { i_commitPaths } from './git-flow.mjs';
import { i_TEST_PATH_PREFIX, i_validateCommitSubject } from './commit-store.mjs';

const DEV_BRANCH = 'dev';
// 工作分支与书签分支命名（README「待确认」第 5 项的【推导】默认值）。
const f_workBranchOf = (itemId) => `atb/${itemId}`;
const f_bookmarkBranchOf = (itemId) => `atb/parked/${itemId}`;

const GIT_TIMEOUT_MS = 60_000;
const REASON_MAX_CHARS = 200;
const PATH_CHUNK = 200;

const f_nowIso = () => new Date().toISOString();
const f_clip = (s, n) => String(s ?? '').slice(0, n);

// 会创建并持有 .git/index.lock 的只读例外同 git-flow 口径：status/diff/log 等读取命令注入
// --no-optional-locks；写命令不注入（锁为本职所需）。
const GIT_READONLY_SUBCOMMANDS = new Set([
  'status', 'diff', 'log', 'show', 'ls-files', 'rev-parse', 'rev-list',
  'symbolic-ref', 'for-each-ref', 'describe', 'merge-base', 'cat-file', 'remote',
  'diff-tree', 'branch', 'worktree', 'switch',
]);

function f_gitRaw(root, args) {
  const argv = GIT_READONLY_SUBCOMMANDS.has(String(args[0] || ''))
    ? ['--no-optional-locks', ...args]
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

// 私有：目录是否还是一个有效的工作区（.git 指针文件存在）。
function f_isValidWorktreeDir(projectRoot, wt) {
  return Boolean(wt && wt.path && fs.existsSync(path.join(wt.path, '.git')));
}

// 内部：包内协作（供 core / atb / server 读取）——条目详情 / 界面用的工作区视图。没有记录时为 null；
// 目录被合回删除、损坏或残留时 valid=false（界面据此提示「工作区目录无效」）。
export function i_worktreeView(dataDir, itemId) {
  const rec = i_readWorktree(dataDir, itemId);
  if (!rec) return null;
  return {
    path: rec.path,
    branch: rec.branch || null,
    state: rec.state || 'active',
    reason: rec.reason || null,
    bookmark: rec.bookmark || null,
    syncConflicts: Array.isArray(rec.syncConflicts) ? rec.syncConflicts : [],
    valid: f_isValidWorktreeDir(i_projectRootOfBoard(dataDir), rec),
  };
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
// 冲突抛 i_AtbError（消息含「同步 dev 冲突」与冲突文件），不改动任何文件——由开发子代理
// 在工作区里解决后重试（SPEC-07）。
export function i_syncWorktreeToDev(projectRoot, wt) {
  const r = f_gitRaw(wt.path, ['merge', DEV_BRANCH]);
  if (r.status === 0) return { ok: true, output: String(r.stdout || '') };
  const files = f_conflictFilesOf(`${r.stdout || ''}\n${r.stderr || ''}`);
  const detail = String(r.stderr || r.stdout || '').split('\n').filter(Boolean).slice(0, 3).join('；');
  throw new i_AtbError(
    `同步 dev 冲突${files.length ? `：${files.join('、')}` : detail ? `：${detail}` : ''}` +
    '——请在工作区里解决冲突（重跑 lint 与关联用例）后重新上报；系统未改动任何文件'
  );
}

// 内部：包内协作——认领时确保工作区存在（创建或复用）并同步 dev。
// 返回 { path, branch, state:'active', bookmark, syncConflicts }。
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
  const branchTip = f_gitRaw(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`]);
  const branchExists = branchTip.status === 0;
  const devTip = f_gitOk(root, ['rev-parse', DEV_BRANCH], '读取 dev 提交').trim();

  if (fs.existsSync(wtPath)) {
    const validDir = f_isValidWorktreeDir(root, { path: wtPath });
    if (!validDir && fs.readdirSync(wtPath).length > 0) {
      throw new i_AtbError(`工作区目录无效：${wtPath} 里残留了非工作区内容；请人工清理该目录后重新认领`);
    }
    if (validDir && prev) {
      // 复用：状态回在途，同步 dev（冲突不阻断认领——由子代理解决，SPEC-07 异常）
      prev.state = 'active';
      prev.baseCommit = devTip;
      delete prev.reason;
      let syncConflicts = [];
      try {
        i_syncWorktreeToDev(root, prev);
      } catch (e) {
        syncConflicts = f_conflictFilesOf(String(e.message || e));
        prev.syncConflicts = syncConflicts;
      }
      f_saveWorktree(dataDir, prev);
      return { path: wtPath, branch, state: 'active', bookmark: prev.bookmark || null, syncConflicts };
    }
  }
  // 新建（或目录缺失后的重建）：工作分支缺失先建；已存在（上一轮合回后清理失败的残留）
  // 则建完工作区后硬重置到 dev 最新提交（SPEC-12：从 dev 最新提交重建）。
  if (!branchExists) {
    f_gitOk(root, ['branch', branch, DEV_BRANCH], `创建工作分支 ${branch}`);
  }
  const add = f_gitRaw(root, ['worktree', 'add', wtPath, branch]);
  if (add.status !== 0) {
    const detail = String(add.stderr || add.stdout || '').split('\n').filter(Boolean).slice(0, 3).join('；');
    throw new i_AtbError(`创建工作区失败：${detail || `git worktree add 退出码 ${add.status}`}`);
  }
  if (branchExists) {
    f_gitOk(wtPath, ['reset', '--hard', DEV_BRANCH], '工作分支重置到 dev 最新提交');
  }
  // 依赖链接：工作区的 node_modules 指向看板目录的那一份（SPEC-01）。安装依赖会穿透
  // 链接改到看板目录的那一份——这是用户确认的做法（design.md「安装依赖会穿透链接」）。
  const linkTarget = path.join(root, 'node_modules');
  const linkPath = path.join(wtPath, 'node_modules');
  if (fs.existsSync(linkTarget) && !fs.existsSync(linkPath)) {
    try {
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
    bookmark: prev && prev.bookmark ? prev.bookmark : null,
    state: 'active',
    reason: null,
    baseCommit: devTip,
    createdAt: prev && prev.createdAt ? prev.createdAt : f_nowIso(),
  };
  let syncConflicts = [];
  try {
    i_syncWorktreeToDev(root, rec);
  } catch (e) {
    syncConflicts = f_conflictFilesOf(String(e.message || e));
    rec.syncConflicts = syncConflicts;
  }
  f_saveWorktree(dataDir, rec);
  return { path: wtPath, branch, state: 'active', bookmark: rec.bookmark, syncConflicts };
}

// 私有：删除工作区记录（合回成功后调用；目录与分支清理由 i_mergeBack 负责）。
function f_deleteWorktreeRecord(dataDir, itemId) {
  try {
    fs.unlinkSync(f_recordPath(dataDir, itemId));
  } catch (e) {
    if (e.code !== 'ENOENT') console.warn(`工作区记录删除失败（忽略）：${e.message}`); // 无记录（ENOENT）属幂等常态
  }
}

// ---------- 停放（SPEC-04） ----------

// 内部：包内协作——把工作区里的全部改动（含未跟踪、不含被忽略文件）提交到书签分支。
// 永不抛错：提交失败时工作区与文件原样保留（未提交改动还在磁盘上），返回 ok:false 与原因，
// 由回执 / 提示如实说明（SPEC-04 异常）。
export function i_parkWorktree({ dataDir, projectRoot, itemId, reason }) {
  const rec = i_readWorktree(dataDir, itemId);
  const root = path.resolve(projectRoot);
  if (!rec || !f_isValidWorktreeDir(root, rec)) return { ok: false, bookmark: null, error: '工作区不存在或已失效，无需停放' };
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

// ---------- 合回（SPEC-03、SPEC-05） ----------

// 仓库根第一层文档判定（与 git-flow 收口同口径）：相对仓库根无目录分隔且 .md 结尾。
const f_isRootLevelDoc = (p) => String(p || '') !== '' && !p.includes('/') && p.toLowerCase().endsWith('.md');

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

// 汇总工作区相对 dev 的全部改动路径：未提交改动（porcelain）+ 工作分支上的草稿提交
//（dev..HEAD 里非合并提交的路径）。书签停放过的现场以草稿提交形态存在，必须计入。
function f_changedPathsOf(wtPath) {
  const paths = new Set();
  const st = f_gitOk(wtPath, ['status', '--porcelain', '-uall'], '读取工作区改动');
  for (const line of String(st || '').split('\n')) {
    if (!line) continue;
    let p = line.slice(3).trim();
    if (p.startsWith('"') && p.endsWith('"')) p = p.slice(1, -1);
    if (p.includes(' -> ')) p = p.split(' -> ').pop().trim();
    if (p) paths.add(p);
  }
  const log = f_gitRaw(wtPath, ['log', '--format=%H', '--name-only', `${DEV_BRANCH}..HEAD`]);
  if (log.status === 0) {
    for (const line of String(log.stdout || '').split('\n')) {
      const t = line.trim();
      if (t && !/^[0-9a-f]{40}$/.test(t)) paths.add(t);
    }
  }
  return [...paths];
}

// 分组（与收口规范一致）：根第一层发布文档带回看板目录不提交；看板数据路径（含本单条目
// 目录）→ doc；scripts/tests/ → test；其余 → 业务组。别的条目目录里的改动不卷入本单提交，
// 原样带回看板目录保持未提交（不丢失）。
function f_groupChangedPaths(projectRoot, itemId, paths) {
  const groups = { doc: [], test: [], biz: [], rootDocs: [], returned: [] };
  for (const p of paths) {
    if (f_isRootLevelDoc(p)) { groups.rootDocs.push(p); continue; }
    if (p.startsWith('agent-team-board/') || p.startsWith('docs/agent-team-board/')) {
      const owner = f_owningItemIdOf(p);
      if (owner && owner !== itemId) { groups.returned.push(p); continue; }
      groups.doc.push(p);
      continue;
    }
    if (p.startsWith(i_TEST_PATH_PREFIX)) groups.test.push(p);
    else groups.biz.push(p);
  }
  for (const key of Object.keys(groups)) groups[key].sort();
  return groups;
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
    summary: '独立工作区收口合回 dev（REQ-20261125-005）',
    commits,
    autoForRun: runId || null,
  });
  return ledgerRunId;
}

// 把工作区里的文件差异带回看板目录（根第一层发布文档、被排除的他单条目路径），
// 保持未提交。删除差异同样带回（看板目录里删掉对应文件）。
function f_copyBackToBoard(projectRoot, wtPath, rels) {
  for (const rel of rels) {
    const src = path.join(wtPath, rel);
    const dest = path.join(projectRoot, rel);
    if (fs.existsSync(src)) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(src, dest);
    } else {
      try { fs.rmSync(dest, { force: true }); } catch (e) { console.warn(`差异带回删除失败（保留看板目录现状）：${e.message}`); }
    }
  }
}

// 内部：包内协作——收口合回（SPEC-03 第 3–7 步）。永不抛错：任何失败都以
// { status:'failed', reason, errorFull } 返回，工作区原样保留并记为「合回失败」；
// dev 与看板目录里的文件不变。重试只补做没完成的步骤（dev 没进过的提交不重复）。
// 返回 { status:'committed'|'failed', commits, reason, errorFull, conflictFiles, worktreeState }。
export function i_mergeBack({ dataDir, projectRoot, itemId, run = null }) {
  const root = path.resolve(projectRoot);
  const rec = i_readWorktree(dataDir, itemId);
  const f_fail = (reason, errorFull = null, conflictFiles = []) => {
    if (rec) {
      rec.state = 'merge-failed';
      rec.reason = f_clip(reason, REASON_MAX_CHARS);
      delete rec.syncConflicts;
      f_saveWorktree(dataDir, rec);
    }
    return { status: 'failed', commits: [], reason, ...(errorFull ? { errorFull } : {}), conflictFiles, worktreeState: 'merge-failed' };
  };
  try {
    if (!rec || !f_isValidWorktreeDir(root, rec)) {
      return f_fail('工作区不存在或已失效，无法合回');
    }
    // 前置检查（任何一项不过就不动任何东西，SPEC-03 第 3 步）
    const branchNow = f_gitOk(root, ['branch', '--show-current'], '读取看板目录分支').trim();
    if (branchNow !== DEV_BRANCH) {
      return f_fail(`合回失败：看板目录当前在分支 ${branchNow || '（detached）'}，合回要求 dev；请切回 dev 后在任务页「待人工确认」点「确认并继续」重试`);
    }
    const changed = f_changedPathsOf(rec.path);
    const groups = f_groupChangedPaths(root, itemId, changed);
    const willTouch = [...groups.doc, ...groups.test, ...groups.biz, ...groups.rootDocs];
    if (willTouch.length) {
      // 看板目录未提交改动与合回内容冲突检查（含根目录发布文档，SPEC-03 异常）
      const boardStatus = f_gitOk(root, ['status', '--porcelain', '-uall'], '读取看板目录状态');
      const boardDirty = new Set();
      for (const line of String(boardStatus || '').split('\n')) {
        if (!line) continue;
        let p = line.slice(3).trim();
        if (p.includes(' -> ')) p = p.split(' -> ').pop().trim();
        if (p) boardDirty.add(p);
      }
      const conflicts = willTouch.filter((p) => boardDirty.has(p));
      if (conflicts.length) {
        return f_fail(
          `合回失败：看板目录里有会冲突的未提交改动（${conflicts.slice(0, 5).join('、')}${conflicts.length > 5 ? ` 等 ${conflicts.length} 个` : ''}）；` +
          '不覆盖人工改动，请人工核对这些改动的归属（该提交的提交、该丢弃的丢弃）后重试',
          null,
          conflicts,
        );
      }
    }
    let title = itemId;
    try {
      title = i_readStatus(i_resolveItemDir(dataDir, itemId).dir).title || itemId;
    } catch { title = itemId; }

    // 整理提交：工作分支软重置到 dev 最新提交，再按 doc / test / 业务重新分组提交
    //（dev 历史保持线性；草稿与停放提交不进 dev）。提交全部成功后才允许快进。
    f_gitOk(rec.path, ['reset', '--soft', DEV_BRANCH], '工作分支软重置到 dev');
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
    // 只允许快进：先判祖先关系，可快进才 merge --ff-only（内存 Git 的 --ff-only 不可靠，
    // 不能只靠它失败兜底）
    if (commits.length) {
      const anc = f_gitRaw(root, ['merge-base', '--is-ancestor', DEV_BRANCH, rec.branch]);
      if (anc.status !== 0) {
        return f_fail('合回失败：dev 在整理提交后又前进，工作分支已不可快进；请重新上报以再次同步 dev');
      }
      try {
        f_gitOk(root, ['merge', '--ff-only', rec.branch], '快进 dev');
      } catch (e) {
        return f_fail(
          `合回失败：快进 dev 被 Git 拒绝：${f_clip(String(e && e.message ? e.message : e), 120)}；故障排除后重试合回`,
          String(e).slice(0, 4000),
        );
      }
    }
    // 根目录发布文档与他单路径的差异带回看板目录，保持未提交（SPEC-03 第 6 步）
    f_copyBackToBoard(root, rec.path, [...groups.rootDocs, ...groups.returned]);
    // 收尾：登记提交账本 → 记运行账本工作区状态 → 删除工作区与记录（分支清理失败不影响结果）
    f_writeMergeLedger(dataDir, { itemId, title, commits, runId: run && run.runId });
    const cleanupNotes = [];
    try {
      const rm = f_gitRaw(root, ['worktree', 'remove', '--force', rec.path]);
      if (rm.status !== 0) cleanupNotes.push(`工作区目录删除失败：${String(rm.stderr || rm.stdout || '').trim()}`);
    } catch (e) {
      cleanupNotes.push(`工作区目录删除失败：${String(e && e.message ? e.message : e)}`);
    }
    for (const b of [rec.branch, rec.bookmark]) {
      if (!b) continue;
      const r = f_gitRaw(root, ['branch', '-d', b]);
      if (r.status !== 0) cleanupNotes.push(`分支 ${b} 删除失败（不影响合回）`);
    }
    f_deleteWorktreeRecord(dataDir, itemId);
    return {
      status: 'committed',
      commits,
      reason: cleanupNotes.length ? f_clip(cleanupNotes.join('；'), REASON_MAX_CHARS) : null,
      conflictFiles: [],
      worktreeState: 'merged',
      removed: !fs.existsSync(rec.path),
    };
  } catch (e) {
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

// 内部：包内协作——看板目录里本单条目目录的未提交改动（工作区模式下不会被合回，
// 上报时提醒，SPEC-02 异常）。
export function i_strayBoardChangesOf(projectRoot, itemId) {
  const root = path.resolve(projectRoot);
  try {
    const { dir } = i_resolveItemDir(f_dataDirOf(root), itemId);
    const repoTop = f_gitOk(root, ['rev-parse', '--show-toplevel'], '定位仓库根').trim();
    const rel = path.relative(repoTop, fs.realpathSync(dir)).split(path.sep).join('/');
    const out = String(f_gitRaw(root, ['status', '--porcelain', '-uall', '--', rel]).stdout || '');
    return out.split('\n').map((line) => line.slice(3).trim()).filter(Boolean);
  } catch {
    return [];
  }
}
