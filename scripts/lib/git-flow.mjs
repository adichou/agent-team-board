// REQ-20260911-009 dev 分支开发 + 到待测试自动 commit —— Git 工作流数据层。
// 三个职责：
//   1. 初始化：ensureDevWorkflow —— 按需 `git init`（-b main）、按需创建 dev 分支并把
//      工作区切到 dev（幂等；空仓库走「未出生分支改名」等价路径），并幂等补建本地 main
//      （BUG-20260914-003：该路径下 main 从未出生，详见 ensureMainBranch；REQ-20260916-005：
//      历史仓库本地仅有 master 时主分支解析为 master，不补建 main）。只做本地分支
//      操作，不 push、不配置远端、不执行丢弃/还原/暂存无关改动。
//   2. 自动提交：autoCommitForRun —— 批量开发回执核验通过（reported）后，以
//      「领取时工作区快照 → 收尾时差集」做确定性归因，把本单改动按 doc / test /
//      业务三组提交（git add -A 指定路径 + git commit --only，只 commit 不 push）。
//      REQ-20260923-002：本单条目目录（工程单据、用户数据）文档随 doc 组提交；
//      仓库根第一层文档文件（AGENTS.md / README.md 等发布协作文档）不随收口提交、
//      不触发 pendingManual 暂扣（记入 ignoredDocs 保留在工作区，由人工 / 发布文档
//      流程处理）；板级共享路径仍随 doc 组收纳。
//   2b. 分析产出的系统收纳（BUG-20261125-001）：完善回执核验通过后 commitRefineOutputs
//      把本单条目文档（doc 组）、用例文档登记引用的测试及其可达装配（test 组）提交入库；
//      提交走异步子进程，等待期间运行被释放 / 终止时迟到结果不再回写。
//      由 atb 进程内部 spawnSync 执行，不经 Agent Bash 工具，天然不受 state-guard
//      拦截（REQ-20260911-009 授权口径：批量批次内 = 视同人工授权）。
//   3. 索引：itemCommitLog / itemOfCommit —— 条目 ↔ commit 双向关联；正向与看板
//      「已提交」徽标同源（账本 committedItemIndex + git 历史消息含单号扫描）。

import crypto from 'node:crypto';
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { setTimeout } from 'litenvi-node/lite-timer.mjs';
import {
  i_AtbError,
  i_writeJsonAtomic,
  i_resolveItemDir,
  i_readStatus,
  i_ensureRuntimeIgnore,
  i_projectRootOfBoard,
  i_LEGACY_DATA_REL_DIR,
  i_acquireLock,
  i_releaseLock,
} from './core-base.mjs';
import {
  i_isTestPath,
  i_resolveTestDirs,
  i_validateCommitSubject,
  i_itemCommittedInGit,
  i_committedItemIndex,
} from './commit-store.mjs';
import { i_captureTestBaseline } from './test-baseline.mjs';
// BUG-20261219-013：异步 git 查询降级为仅账本聚合时在 perf.log 留痕（诊断日志不影响服务）
import { i_noteQueryDegradation } from './perf-log.mjs';
// REQ-20261215-003：收口落账成功那一刻自动把条目置为已合入（SPEC-01，系统专用通路）
import { i_markItemMerged, i_runPostMergeHooks } from './merged-status.mjs';

// 复导出：发布隔离一键加入（BUG-20260926-003 归因证据 a）经 gitFlow 命名空间取提交账本索引
//（commit-store 不被服务端直接引用，REQ-20260911-010 分层口径不变）。


export const i_DEV_BRANCH = 'dev';
export const i_MAIN_BRANCH = 'main';
// REQ-20260916-005 历史仓库主分支回退名：本地 main 不存在而 master 存在时以 master 为主分支。
const f_FALLBACK_MAIN_BRANCH = 'master';
// 快照/提交时路径分块上限（防超长命令行）
const PATH_CHUNK = 200;
const GIT_TIMEOUT_MS = 60_000;

const f_nowIso = () => new Date().toISOString();

// BUG-20260918-001：只读 git 命令统一注入 --no-optional-locks——git status / diff 等读取类
// 命令默认做「机会性刷新 index stat 缓存」的可选写，须先创建 .git/index.lock；serve 轮询链路
// （/api/confirms 清单 / 详情 / 单文件差异 → listConfirms / confirmDetail / fileDiffText
// → confirmScopeForRun / pathStates → workingTreeSnapshot → git status --porcelain -uall）
// 每 2 秒全量扫描，脏路径越多持锁窗口越长，与终端 git add/commit 的持锁窗口重叠即互相
// fatal: index.lock: File exists。显式全局选项优先于仓库 core.optionalLocks 配置与
// GIT_OPTIONAL_LOCKS 环境，保证轮询扫描在任何环境下都不创建/持有 index.lock。写命令
// （init / switch / branch / add / commit）不注入：其锁为本职所需，report 收口等写链路
// 行为保持不变。
const GIT_READONLY_SUBCOMMANDS = new Set([
  'status', 'diff', 'log', 'show', 'ls-files', 'rev-parse', 'rev-list',
  'symbolic-ref', 'for-each-ref', 'describe', 'merge-base', 'cat-file', 'remote',
  'diff-tree',
]);

// BUG-20261217-012：列路径的读取命令（status --porcelain / diff --name-only / log --name-only）
// 统一加 -c core.quotepath=false——真实 git 在默认 core.quotepath（未设置）下会把含非 ASCII
// 字符的路径输出成「双引号 + 八进制转义」的假路径，快照解析只去引号不还原转义，快照键与
// 磁盘路径对不上会让内容哈希基线静默缺失、自动提交归因失效。该临时配置让 git 直接输出原始
// 字符路径，只改输出显示形态，不改仓库内容与行为，对已设置该配置的仓库同样成立（临时配置
// 优先于仓库配置）。其余读取与写命令保持原形态（含路径的输出才需要）。与 worktree.mjs 的
// 同名注入同一口径。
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

// BUG-20261125-001：可等待的 git 执行面。完善回执的系统提交在等待期间允许运行被释放 /
// 终止，迟到结果不得再记完成——同步面没有在途取消点，故提交走异步子进程。
// 私有：异步执行 git 命令，只读子命令同样注入 --no-optional-locks；结算形态与 f_gitRaw 一致，
// 另带 signal（超时或被杀时非空）与 error（启动失败）。
function f_gitAsync(root, args, opts = {}) {
  // BUG-20261219-013：提交状态索引的异步 git log 走 opts.injectLocks=false——`git log`
  // 纯读历史、不触及 index.lock，且调用形态保持「log 子命令开头」（测试闸门与调用账本
  // 按子命令识别注入前的 argv）；其余只读子命令维持统一注入。
  const injectLocks = opts.injectLocks !== false;
  const argv = injectLocks && GIT_READONLY_SUBCOMMANDS.has(String(args[0] || ''))
    ? ['--no-optional-locks', ...args]
    : args;
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let child;
    const finish = (result) => resolve({ stdout, stderr, ...result });
    try {
      child = liteChildProcess.spawn('git', argv, { cwd: root, timeout: GIT_TIMEOUT_MS });
    } catch (error) {
      finish({ status: null, signal: null, error });
      return;
    }
    child.stdout.on('data', (chunk) => { stdout += String(chunk); });
    child.stderr.on('data', (chunk) => { stderr += String(chunk); });
    child.on('error', (error) => finish({ status: null, signal: null, error }));
    child.on('close', (status, signal) => finish({ status, signal, error: null }));
  });
}

// 私有：f_gitOk 的异步孪生——非 0 退出、被信号终止、启动失败都抛错并带出仓库返回的细节。
async function f_gitOkAsync(root, args, label) {
  const r = await f_gitAsync(root, args);
  if (r.error || r.status !== 0) {
    const detail = r.signal
      ? `被信号 ${r.signal} 终止`
      : String(r.stderr || r.stdout || (r.error && r.error.message) || '').split('\n').filter(Boolean).slice(0, 3).join('；');
    throw new i_AtbError(`${label || `git ${args[0]}`}失败${detail ? `：${detail}` : ''}`);
  }
  return String(r.stdout || '');
}

// ---------- 1. 分支初始化（initData / 设置页按钮共用） ----------

function f_isGitRepo(root) {
  const r = f_gitRaw(root, ['rev-parse', '--is-inside-work-tree']);
  return r.status === 0 && String(r.stdout).trim() === 'true';
}

// 只读分支状态（设置页加载用）：branch 在非仓库/detached 时为 null。
// devExists：refs/heads/dev 存在，或当前就在 dev（空仓库未出生的 dev 也算已就绪）。
// mainBranch（REQ-20260916-005）：主分支解析结果——优先 main；本地 main 不存在而
// master 存在时回退 master；两者皆无 / 非仓库为 null。仅以本地 refs 判定，不读远端。
export function i_gitBranchState(root) {
  if (!f_isGitRepo(root)) return { isRepo: false, branch: null, devExists: false, mainBranch: null };
  const branch = String(f_gitRaw(root, ['branch', '--show-current']).stdout || '').trim() || null;
  const devExists = branch === i_DEV_BRANCH
    || f_gitRaw(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${i_DEV_BRANCH}`]).status === 0;
  return { isRepo: true, branch, devExists, mainBranch: i_resolveMainBranch(root) };
}

// REQ-20260916-005 统一主分支解析：优先 main；本地 main 不存在而 master 存在时以
// master 为主分支（兼容默认分支为 master 的历史仓库）；两者皆无返回 null（维持现状：
// 新项目 git init -b main / ensureMainBranch 根提交补建口径）。main 与 master 并存时
// 一律取 main（与既有行为一致，无回归）。只读本地 refs/heads，不读远端、不重命名分支。
export function i_resolveMainBranch(root) {
  if (f_gitRaw(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${i_MAIN_BRANCH}`]).status === 0) {
    return i_MAIN_BRANCH;
  }
  if (f_gitRaw(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${f_FALLBACK_MAIN_BRANCH}`]).status === 0) {
    return f_FALLBACK_MAIN_BRANCH;
  }
  return null;
}

// 幂等初始化：非 git 项目 → git init -b main；随后按需创建 dev 并切换工作区。
// 空仓库（尚无任何提交）：HEAD 未出生，`git switch -c dev` 等价于把未出生分支改名，
// 首个提交自然落在 dev（README「待确认」的等价方案结论）。
// BUG-20260914-003：该路径使 `refs/heads/main` 从未出生（构建模块「合并入 main」与
// 分支浏览均以本地 main 存在为前提）——收尾调用 ensureMainBranch 幂等补建。
export function i_ensureDevWorkflow(root) {
  if (!f_isGitRepo(root)) {
    f_gitOk(root, ['init', '-q', '-b', i_MAIN_BRANCH], 'git init');
  }
  const before = i_gitBranchState(root);
  let devCreated = false;
  let switched = false;
  if (!before.devExists) {
    // 空仓库（HEAD 未出生）时等价于把未出生分支改名为 dev，首个提交自然落在 dev
    f_gitOk(root, ['switch', '-q', '-c', i_DEV_BRANCH], '创建 dev 分支');
    devCreated = true;
    switched = true;
  } else if (before.branch !== i_DEV_BRANCH) {
    f_gitOk(root, ['switch', '-q', i_DEV_BRANCH], '切换到 dev 分支');
    switched = true;
  }
  const after = i_gitBranchState(root);
  if (after.branch !== i_DEV_BRANCH) {
    throw new i_AtbError(`初始化后当前分支应为 ${i_DEV_BRANCH}（实际 ${after.branch || '未知'}）`);
  }
  const mainCreated = f_ensureMainBranch(root);
  return { isRepo: true, gitInited: !before.isRepo, devCreated, switched, mainCreated, before, after };
}

// BUG-20260914-003 main 出生保障（幂等补建，ensureDevWorkflow 收尾调用）：
// 仓库已有提交且 `refs/heads/main` 缺失时，在当前分支历史的根提交
// （`git rev-list --max-parents=0 HEAD` 首行；多根历史取首行，罕见场景）上
// `git branch main <root>` 补建本地 main——只创建分支，不切换、不推送、不触碰工作区。
// 空仓库（HEAD 未出生，尚无基点）跳过不报错；main 已存在不动。补建后本地 main 作为
// 版本合并目标累积合并提交，口径与 build-git precheckMerge「main 分支不存在」一致。
// REQ-20260916-005 历史仓库回退：本地 main 不存在而 master 存在时主分支已解析为
// master——此时不补建 main（补建会凭空多出一个与远端 origin/master 不对应的分支，
// 后续版本合并 / 发布与用户实际主干脱节），dev 分支照常创建/切换。
function f_ensureMainBranch(root) {
  if (f_gitRaw(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${i_MAIN_BRANCH}`]).status === 0) {
    return false; // main 已存在：幂等不动
  }
  if (f_gitRaw(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${f_FALLBACK_MAIN_BRANCH}`]).status === 0) {
    return false; // 回退命中 master：master 即主分支，不补建 main
  }
  const roots = f_gitRaw(root, ['rev-list', '--max-parents=0', 'HEAD']);
  if (roots.status !== 0) return false; // HEAD 未出生（尚无提交）：无补建基点
  const first = String(roots.stdout || '').trim().split('\n').map((s) => s.trim()).filter(Boolean)[0];
  if (!first) return false;
  f_gitOk(root, ['branch', i_MAIN_BRANCH, first], '补建 main 分支');
  return true;
}

// ---------- 2. 工作区快照与归因 ----------
// BUG-20260913-006：预留时已脏的已跟踪文件也记录内容哈希（trackedHashes）；差集区分
// changed（可归因）与 dirtyTouched（预留前已脏且本单动过——无法安全归因，待人工），
// 收尾不再静默留脏。

const f_sha1Of = (file) => {
  try {
    return crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex');
  } catch {
    return null;
  }
};

// 工作区快照：porcelain 条目 path→XY 码；未跟踪文件（??）与预留时已脏的已跟踪文件
// 都记录内容哈希——这两类的 porcelain 码不随内容修改变化，必须以内容哈希探测变更。
// BUG-20260913-006：预留时已脏的已跟踪文件原先只有状态码（如 ' M'），运行期再改仍同码，
// 差集永远看不到 → 改动永久无归属、静默留脏；比照未跟踪文件补记内容哈希作识别基线。
// 旧快照（无 trackedHashes 字段）没有内容基线：差集维持升级前行为，不做猜测归因。
// 非 git 项目返回 null（自动提交跳过）。
export function i_workingTreeSnapshot(root) {
  if (!f_isGitRepo(root)) return null;
  const out = f_gitRaw(root, ['status', '--porcelain', '-uall']);
  if (out.status !== 0) return null;
  const entries = {};
  const untracked = {};
  const trackedHashes = {};
  for (const line of String(out.stdout || '').split('\n')) {
    if (!line) continue;
    const code = line.slice(0, 2);
    let p = line.slice(3).trim();
    if (p.startsWith('"') && p.endsWith('"')) p = p.slice(1, -1);
    if (p.includes(' -> ')) p = p.split(' -> ').pop().trim(); // 重命名取目标路径
    if (!p) continue;
    entries[p] = code;
    const h = f_sha1Of(path.join(root, p));
    if (code === '??') {
      if (h != null) untracked[p] = h;
    } else if (h != null) {
      trackedHashes[p] = h; // 预留时已脏的已跟踪文件（含暂存/工作区任一位脏）
    }
  }
  return { entries, untracked, trackedHashes, at: f_nowIso() };
}

// 快照 → 现在的差集（BUG-20260913-006 细化口径）：
//   changed      —— 状态码变化或未跟踪内容哈希变化的路径（可确定性归因，进本单 test/业务组）；
//   dirtyTouched —— 预留时已脏（快照有 trackedHashes 基线）且状态码不变但内容哈希变化的
//                   路径：无法区分「预留前改动」与「本单改动」，不得整文件自动提交 → 待人工。
// 已被提交的路径退出 porcelain（不再脏）→ 不再计入（重试不重复提交）；
// 预留前就脏且运行期间未动过的路径保持同码同哈希 → 不计入（不卷入无关改动）。
function f_diffWorkingTree(root, snapshot) {
  const now = i_workingTreeSnapshot(root);
  if (!now || !snapshot) return null;
  const changed = [];
  const dirtyTouched = [];
  for (const [p, code] of Object.entries(now.entries)) {
    const beforeCode = snapshot.entries ? snapshot.entries[p] : undefined;
    if (code === '??') {
      const beforeHash = snapshot.untracked ? snapshot.untracked[p] : undefined;
      const nowHash = now.untracked[p];
      if (beforeHash !== nowHash) changed.push(p); // 新未跟踪文件（beforeHash=undefined）或内容已变
      continue;
    }
    if (beforeCode !== code) { changed.push(p); continue; }
    const beforeHash = snapshot.trackedHashes ? snapshot.trackedHashes[p] : undefined;
    if (beforeHash == null) continue; // 旧快照无哈希基线 / 预留时该路径未脏：无可比内容
    const nowHash = now.trackedHashes ? now.trackedHashes[p] : undefined;
    if (nowHash !== beforeHash) dirtyTouched.push(p); // 同码但内容变：预留前已脏且本单动过
  }
  return { changed, dirtyTouched };
}

// 兼容口径：快照以来发生变化的全部路径（含待人工的 dirtyTouched）。


// REQ-20260916-007 忽略规则极简化：全部运行账本已随 runtime/ 整目录被根 .gitignore 忽略
// （唯一规则 agent-team-board/runtime/），此处仅幂等保证根规则存在（自动提交/手动收口前兜底）。
// 旧逐文件账本规则（commits/runs、dispatch/runs 等）随板内 .gitignore 废弃。
function f_ensureLedgerIgnore(dataDir) {
  return i_ensureRuntimeIgnore(i_projectRootOfBoard(dataDir));
}

// ---------- 2b. BUG-20260915-007 手动 /dev 收口 run 记录 ----------
// 无 run 的手动开发（/dev claim → report）与批量 run 同口径系统收口提交：归因基线是
// 认领（或例外 status → in-progress，dev-closeout 例外授权分支）时捕获的工作区快照。
// 记录落 dispatch/runs/manual-<itemId>/run.json：executor='manual'、batchId=null——与
// 批量（batchRuns 按 batchId 过滤）/Codex（myRuns 按 executor 过滤）同目录互不误读；
// 每个条目一条，新一轮认领周期覆盖。目录由 ensureLedgerIgnore 排除在版本控制外。

function f_manualRunIdOf(itemId) {
  return `manual-${itemId}`;
}

function f_manualRunPath(dataDir, itemId) {
  return path.join(dataDir, 'runtime', 'dispatch', 'runs', f_manualRunIdOf(itemId), 'run.json');
}

const f_readJsonFile = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

export function i_readManualRun(dataDir, itemId) {
  const rec = f_readJsonFile(f_manualRunPath(dataDir, itemId));
  return rec && rec.itemId === itemId && rec.executor === 'manual' ? rec : null;
}

// 私有：条目当前在途的 loop 运行（无批次编号、非手工归因、未收尾）——认领快照的承接目标。
function f_inflightLoopRunOf(dataDir, itemId) {
  const runsDir = path.join(dataDir, 'runtime', 'dispatch', 'runs');
  let entries;
  try { entries = fs.readdirSync(runsDir); } catch { return null; }
  const f_FINAL = new Set(['reported', 'blocked', 'failed', 'returned', 'interrupted', 'skipped']);
  for (const n of entries) {
    const r = f_readJsonFile(path.join(runsDir, n, 'run.json'));
    if (r && r.runId && !r.batchId && r.executor !== 'manual' && r.itemId === itemId && !f_FINAL.has(r.phase)) return r;
  }
  return null;
}

// ---------- 2b-2. BUG-20261101-002 撤单重排遗留基线 ----------
// 撤单重排（in-progress → planned，REQ-20260927-003）清 owner / 认领锁 / 实施占用，但保留
// run 记录与工作区：重新认领（batch 每次预留重拍快照；manual 上一周期非 reserved 终态时覆写
// 新建）会把上一轮未 report 未收口的改动吸收为「预留前已脏」基线——差集 changed 与
// dirtyTouched 都看不到，收口误报 committed、确认候选面板零候选（本 Bug 现场）。留续归因记忆：
//   · manual 通道覆写上一周期记录前，把未收口周期（非 reported）的预留快照归档进
//     runtime/dispatch/lineage/<ID>.json；上一周期已收口（reported）则清账（周期边界——
//     该轮收口 / 确认闭环已处理其遗留）；
//   · 收口 / 确认候选扫描时，取「同条目全部可比快照（runs 账本 + lineage 归档）按创建时间
//     新 → 旧回溯、越过最近一次 reported 即止」的链上最早快照为基线：当前仍脏、本轮差集
//     不可见、且在该基线中干净的路径 = 撤单重排遗留 → 归属待确认（pendingManual / uncertain），
//     经「待人工确认 → 确认补交」通道整文件入库，不再静默当作与本单无关的预存改动；
//   · 与本单历史无关的真·预存脏（基线快照中已脏）不卷入（BUG-20260913-006 口径不变）；
//     根第一层文档（REQ-20260923-002）与他条目目录的排除由收口 / 候选既有分支保证。

const f_lineageFilePath = (dataDir, itemId) =>
  path.join(dataDir, 'runtime', 'dispatch', 'lineage', `${itemId}.json`);

// runs 账本目录 + 遗留账本 mtime 为键的条目链索引缓存：Status Board 轮询链路
//（/api/confirms → confirmScopeForRun）每 2 秒全量扫描，逐次全读 runs/*.json 不可承受；
// 运行目录内容变更（预留建目录、回执 / 收口落账）都会推动目录 mtime，缓存不会漏更新。
let lineageChainIndexCache = null;

function f_lineageChainEntries(dataDir, itemId) {
  const i_runsDir = path.join(dataDir, 'runtime', 'dispatch', 'runs');
  let dirMtime;
  try {
    dirMtime = fs.statSync(i_runsDir).mtimeMs;
  } catch {
    return []; // 无运行账本目录：无可比对历史
  }
  let ledgerMtime = 0;
  try {
    ledgerMtime = fs.statSync(f_lineageFilePath(dataDir, itemId)).mtimeMs;
  } catch {
    ledgerMtime = 0; // 无遗留账本
  }
  const key = `${dataDir}:${dirMtime}:${ledgerMtime}`;
  if (lineageChainIndexCache && lineageChainIndexCache.key === key) {
    return lineageChainIndexCache.byItem.get(itemId) || [];
  }
  const byItem = new Map();
  for (const name of fs.readdirSync(i_runsDir)) {
    const r = f_readJsonFile(path.join(i_runsDir, name, 'run.json'));
    if (!r || !r.itemId) continue; // 损坏账本 / 非运行记录
    if (!r.treeSnapshot || !r.treeSnapshot.entries) continue; // 无可比对快照（非 git 预留等）
    const entry = {
      at: String(r.createdAt || ''),
      reported: r.phase === 'reported',
      snapshot: r.treeSnapshot,
      runId: String(r.runId || ''),
    };
    const list = byItem.get(r.itemId);
    if (list) list.push(entry);
    else byItem.set(r.itemId, [entry]);
  }
  const ledger = f_readJsonFile(f_lineageFilePath(dataDir, itemId));
  const cycles = ledger && Array.isArray(ledger.cycles) ? ledger.cycles : [];
  for (const c of cycles) {
    if (!c || !c.snapshot || !c.snapshot.entries) continue; // 损坏归档条目
    const entry = {
      at: String(c.at || ''),
      reported: false, // 归档即未收口周期（reported 覆写时已清账）
      snapshot: c.snapshot,
      runId: `ledger:${c.at || ''}`,
    };
    const list = byItem.get(itemId);
    if (list) list.push(entry);
    else byItem.set(itemId, [entry]);
  }
  lineageChainIndexCache = { key, byItem };
  return byItem.get(itemId) || [];
}

// 未收口链基线：同条目全部可比快照按创建时间新 → 旧回溯，越过最近一次 reported（该周期
// 已收口，遗留已由其收口 / 确认闭环处理）即止，取链上最早快照；无链返回 null。
function f_unclosedChainBaseline(dataDir, itemId, currentRunId = null) {
  const cands = f_lineageChainEntries(dataDir, itemId)
    .filter((e) => e.runId !== String(currentRunId || ''))
    .sort((a, b) => b.at.localeCompare(a.at));
  let baseline = null;
  for (const c of cands) {
    if (c.reported) break;
    baseline = c.snapshot;
  }
  return baseline;
}

// 撤单重排遗留路径：当前仍脏（nowSnap 在列）且在未收口链基线中干净的路径。
// 「本轮差集不可见（不在 changed / dirtyTouched）」由调用方分支结构保证，此处不重复过滤。
function f_pendingLineagePaths({ dataDir, itemId, run, nowSnap }) {
  const baseline = f_unclosedChainBaseline(dataDir, itemId, run ? run.runId : null);
  if (!baseline) return new Set();
  if (!nowSnap) return new Set();
  return new Set(Object.keys(nowSnap.entries).filter((p) => baseline.entries[p] == null));
}

// manual 覆写上一周期记录前的归档：上一周期已收口（reported）→ 清账（周期边界）；未收口 →
// 预留快照入账本（无可比对快照则跳过，不猜测归因）。
function f_archiveManualCycleSnapshot(dataDir, itemId, cur) {
  const file = f_lineageFilePath(dataDir, itemId);
  if (cur.phase === 'reported') {
    try {
      fs.unlinkSync(file);
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn(`归档清账失败（忽略）：${error.message}`); // 无账本可清（ENOENT）属常态，其余失败记录不阻断
    }
    return null;
  }
  if (!cur.treeSnapshot || !cur.treeSnapshot.entries) return null;
  const prev = f_readJsonFile(file);
  const cycles = prev && Array.isArray(prev.cycles) ? prev.cycles : [];
  cycles.push({ at: f_nowIso(), phase: cur.phase, snapshot: cur.treeSnapshot });
  const rec = { version: 1, itemId, cycles };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  i_writeJsonAtomic(file, rec);
  return rec;
}

// 认领 / 例外进入开发时捕获归因快照（幂等）：
//   同一认领周期（phase='reserved'）重复调用保留最早快照——认领锁过期重认等场景不丢
//   前段改动的归因连续性；上一周期已收口（phase='reported'）则刷新快照开启新周期。
// 非 git 项目 treeSnapshot=null（report 收口按「非 git」既有跳过口径处理）。
// cycleStart（BUG-20261124-001）：调用点是否为开发周期起点（认领 / 例外进入开发 / 驳回重开
// ——状态刚流转为 in-progress）。为真时在同一时刻留存测试基线（测试目录现存文件的工作区
// 内容，供代码检视区分分析阶段已有用例与开发后净变化、供上报拦截已确认用例改动）；同状态
// 续认不带此标记，不在开发中途补拍基线。基线留存失败不影响本函数的快照与记录行为。
// worktreePath（REQ-20261125-001）：条目独立工作区路径。有可用工作区时，测试基线从工作区
// 留存（确认用例与开发改动都在工作区里，项目根看不到分析阶段修订）；工作区失效或未传时
// 回落项目根。归因快照（treeSnapshot）仍按项目根口径，仅供无工作区收口归因使用。
export function i_captureManualTreeSnapshot({ dataDir, projectRoot, itemId, owner = null, note = null, cycleStart = false, worktreePath = null, baselineSync = null }) {
  // REQ-20261201-012：loop 预留的在途运行承接认领快照——不再另写 manual-<ID> 归因记录，
  // 快照与测试基线直接记到该 loop 运行上（回执收口经 run receipt 走同一运行）。
  const loopRun = f_inflightLoopRunOf(dataDir, itemId);
  if (loopRun) {
    if (!loopRun.treeSnapshot) loopRun.treeSnapshot = i_workingTreeSnapshot(projectRoot);
    if (owner && !loopRun.owner) loopRun.owner = owner;
    i_writeJsonAtomic(path.join(dataDir, 'runtime', 'dispatch', 'runs', loopRun.runId, 'run.json'), loopRun);
    if (cycleStart) {
      const baselineRoot0 = f_baselineRootOf(projectRoot, worktreePath);
      i_captureTestBaseline({ dataDir, projectRoot: baselineRoot0, itemId, owner, snapshot: i_workingTreeSnapshot(baselineRoot0), baselineSync });
    }
    return loopRun;
  }
  const cur = i_readManualRun(dataDir, itemId);
  if (cur && cur.phase === 'reserved') {
    if (cycleStart) {
      const baselineRoot = f_baselineRootOf(projectRoot, worktreePath);
      i_captureTestBaseline({ dataDir, projectRoot: baselineRoot, itemId, owner, snapshot: i_workingTreeSnapshot(baselineRoot), baselineSync });
    }
    return cur;
  }
  f_ensureLedgerIgnore(dataDir);
  // BUG-20261101-002：覆写上一周期记录前归档未收口周期快照（撤单重排遗留基线）；
  // reserved 同周期幂等保留最早快照（BUG-20260915-007）不回退。
  if (cur) f_archiveManualCycleSnapshot(dataDir, itemId, cur);
  const now = f_nowIso();
  const rec = {
    version: 1,
    runId: f_manualRunIdOf(itemId),
    batchId: null,
    itemId,
    executor: 'manual',
    owner: owner || null,
    createdAt: now,
    updatedAt: now,
    startedAt: null,
    finishedAt: null,
    phase: 'reserved',
    reason: null,
    reportRef: null,
    ...(note ? { snapshotNote: String(note) } : {}),
    treeSnapshot: i_workingTreeSnapshot(projectRoot),
    autoCommit: null,
  };
  fs.mkdirSync(path.dirname(f_manualRunPath(dataDir, itemId)), { recursive: true });
  i_writeJsonAtomic(f_manualRunPath(dataDir, itemId), rec);
  if (cycleStart) {
    const baselineRoot = f_baselineRootOf(projectRoot, worktreePath);
    i_captureTestBaseline({ dataDir, projectRoot: baselineRoot, itemId, owner, snapshot: i_workingTreeSnapshot(baselineRoot), baselineSync });
  }
  return rec;
}

// 私有：测试基线的留存根——工作区路径可用（目录存在且为 git 工作树）时用工作区，否则回落
// 项目根。只做存在性判断，不读看板工作区记录（worktree.mjs 反向依赖本模块，避免循环导入）。
function f_baselineRootOf(projectRoot, worktreePath) {
  if (worktreePath && fs.existsSync(path.join(worktreePath, '.git'))) return worktreePath;
  return projectRoot;
}

// report 收口结果落账：phase='reported'（本轮上报已完成系统收口尝试），autoCommit 供
// 重复上报的幂等判定与失败续传读取（autoCommitForRun 的 prevFailed 口径）。
export function i_saveManualRunResult(dataDir, itemId, autoCommit, worktree = null) {
  const cur = i_readManualRun(dataDir, itemId);
  if (!cur) return null;
  const next = {
    ...cur,
    phase: 'reported',
    finishedAt: f_nowIso(),
    updatedAt: f_nowIso(),
    autoCommit,
    ...(worktree ? { worktree: { path: worktree.path, state: worktree.state } } : {}),
  };
  i_writeJsonAtomic(f_manualRunPath(dataDir, itemId), next);
  return next;
}

// 内部：包内协作——按字段更新 manual 运行记录（REQ-20261201-011 MD-4 延后合回标记的写入与
// 清除；其余字段原样保留），无记录返回 null。
export function i_updateManualRun(dataDir, itemId, patch) {
  const cur = i_readManualRun(dataDir, itemId);
  if (!cur) return null;
  const next = { ...cur, ...patch, updatedAt: f_nowIso() };
  i_writeJsonAtomic(f_manualRunPath(dataDir, itemId), next);
  return next;
}

// ---------- 3. 到待测试自动提交 ----------

// 条目目录相对路径归属解析（REQ-20260916-007 新口径）：
//   新板根前缀（agent-team-board/）下仅 data/(requirements|bugs)/<ID>/… 归属该单
//   （runtime/ 整目录被忽略，理论上不出现脏路径）；
//   过渡期旧前缀（docs/agent-team-board/）下 requirements|bugs/<ID>/… 的**文档**归属该单，
//   旧 status.json（应用数据退出跟踪的删除）归板级共享，随本单 doc 组整体收纳。
//   BUG-20260918-003：confirmations.md / decisions.md 属应用数据（留痕迁 runtime 后出库），
//   其删除/变更同样归板级共享——出库迁移随执行迁移的单收口提交（主题带迁移单单号），
//   不得因原路径在他条目目录而被排除在外。
const TRACE_DOC_BASENAMES = new Set(['confirmations.md', 'decisions.md']);

// REQ-20260923-002 根第一层文档判定：相对仓库根不含目录分隔符且以 .md 结尾的文档文件
//（AGENTS.md / README.md / CHANGELOG.md / FEATURES.md / DESIGN.md 及根目录其他 .md，含
// 语言变体 <KEY>_<lang>.md——根第一层文档一律由人工 / 发布文档流程管理；
// 根目录非 .md 文件不在此列，走常规归因）。git status --porcelain 路径恒相对仓库根
//（与 cwd 无关），「无分隔符」即根第一层。收口归因与人工确认候选范围对根文档一律忽略：
// 不进任何提交分组（doc / test / 业务均不含）、不触发 pendingManual 暂扣、不做确认候选；
// 差异保留在工作区（不提交、不还原）。未跟踪（??）的根 .md 同样忽略（新写的根文档也是根文档）。
// REQ-20261220-007：许可证文件恒为根第一层无扩展名的 LICENSE（唯一例外，同口径忽略）。
const f_isRootLevelDoc = (p) => {
  const rel = String(p || '');
  return rel !== '' && !rel.includes('/') && (rel.toLowerCase().endsWith('.md') || rel === 'LICENSE');
};

function f_owningItemIdOf(boardRel, p) {
  const pref = boardRel ? boardRel + '/' : 'agent-team-board/';
  const legacyPref = i_LEGACY_DATA_REL_DIR.split(path.sep).join('/') + '/';
  let rest = null;
  let legacy = false;
  if (p.startsWith(pref)) rest = p.slice(pref.length);
  else if (p.startsWith(legacyPref)) { rest = p.slice(legacyPref.length); legacy = true; }
  if (rest == null) return null;
  const dataM = /^data\/(?:requirements|bugs)\/((?:REQ|BUG)-\d{8}-\d{3,})(?:\/|$)/.exec(rest);
  if (dataM) {
    const tail = rest.slice(dataM[0].length);
    if (tail && TRACE_DOC_BASENAMES.has(tail)) return null; // 留痕文档出库迁移：板级共享
    return dataM[1];
  }
  if (!legacy) return null;
  const m = /^(?:requirements|bugs)\/((?:REQ|BUG)-\d{8}-\d{3,})(?:\/|$)/.exec(rest);
  if (!m) return null;
  if (rest === `requirements/${m[1]}/status.json` || rest === `bugs/${m[1]}/status.json`) return null;
  return m[1];
}

function f_commitSubjectOf(type, desc, itemId) {
  return `${type}: ${desc} ${itemId}`;
}

// BUG-20260917-002：pathspec「无匹配」的跳过判定不得依赖错误文案——git 输出随 LC_ALL
// 本地化（zh_CN 下 fatal 为「致命错误：路径规格 '…' 未匹配任何文件」），英文正则匹配不到
// 会把已整体暂存删除的路径重新毒死。改结构化判定：路径在索引（ls-files --error-unmatch）
// 与磁盘均不存在 ⇒ git add 对其无事可做（git rm 等已整体暂存的删除），跳过该路径的 add，
// 删除由下方 commit --only 以 HEAD 跟踪记录为准一并提交；可匹配路径的 add 失败属真实
// git 错误（index.lock、钩子等），照常上抛、不吞错。
function f_pathspecMatchable(root, p) {
  if (fs.existsSync(path.join(root, p))) return true;
  return f_gitRaw(root, ['ls-files', '--error-unmatch', '--', p]).status === 0;
}

// 内部：包内协作（worktree 合回 / 报告补交复用同一收口内核）——指定路径 git add -A 后
// git commit --only，只 commit 不 push；「索引与磁盘均无」的路径跳过 add（已整体暂存的
// 删除由 commit --only 一并提交）。
export function i_commitPaths(root, paths, subject) {
  for (let i = 0; i < paths.length; i += PATH_CHUNK) {
    const chunk = paths.slice(i, i + PATH_CHUNK);
    // REQ-20260916-007 迁移期容错 / BUG-20260917-002 结构化判定：整块 add 失败时逐路径
    // 重试，「索引与磁盘均无」的路径跳过 add（已整体暂存的删除由 commit --only 一并提交）。
    try {
      f_gitOk(root, ['add', '-A', '--', ...chunk], 'git add');
    } catch {
      for (const p of chunk) {
        if (!f_pathspecMatchable(root, p)) continue;
        f_gitOk(root, ['add', '-A', '--', p], 'git add');
      }
    }
  }
  // --only：只提交指定路径的工作区内容，不卷入预留前已暂存的其他内容
  //（路径已在索引删除且磁盘不存在时，--only 以 HEAD 跟踪记录为准提交该删除）
  for (let i = 0; i < paths.length; i += PATH_CHUNK) {
    f_gitOk(root, ['commit', '-q', '--only', '-m', subject, '--', ...paths.slice(i, i + PATH_CHUNK)], 'git commit');
  }
  const hash = f_gitOk(root, ['rev-parse', 'HEAD'], '读取提交号').trim();
  return { hash, subject };
}

// 私有：f_commitPaths 的异步孪生（BUG-20261125-001 完善回执的系统提交用）：
// 指定路径 git add -A 后 git commit --only，只 commit 不 push；整块 add 失败时逐路径重试、
// 「索引与磁盘均无」的路径跳过 add，口径与同步版一致。
async function f_commitPathsAsync(root, paths, subject) {
  for (let i = 0; i < paths.length; i += PATH_CHUNK) {
    const chunk = paths.slice(i, i + PATH_CHUNK);
    try {
      await f_gitOkAsync(root, ['add', '-A', '--', ...chunk], 'git add');
    } catch {
      for (const p of chunk) {
        if (!f_pathspecMatchable(root, p)) continue;
        await f_gitOkAsync(root, ['add', '-A', '--', p], 'git add');
      }
    }
  }
  for (let i = 0; i < paths.length; i += PATH_CHUNK) {
    await f_gitOkAsync(root, ['commit', '-q', '--only', '-m', subject, '--', ...paths.slice(i, i + PATH_CHUNK)], 'git commit');
  }
  const hash = (await f_gitOkAsync(root, ['rev-parse', 'HEAD'], '读取提交号')).trim();
  return { hash, subject };
}

// 已删除目录的真实路径：目录本体不存在时逐级上溯取最近存在祖先的真实路径后回接
// 剩余段（macOS 临时目录 /var → /private/var 等符号链接前缀会让 path.relative 逃逸
// 出仓库根，porcelain pathspec 静默落空——先归一再求相对，对齐测试与服务端的
// realpath 口径）。
function f_realpathDeep(dir) {
  const abs = path.resolve(dir);
  let real = null;
  try { real = fs.realpathSync(abs); } catch { real = null; } // 目录已删除：按未解析处理，走下方祖先上溯回接
  if (real !== null) return real;
  const parent = path.dirname(abs);
  const base = parent === abs ? abs : f_realpathDeep(parent);
  return path.join(base, path.basename(abs));
}

// ---------- REQ-20260923-004 删除待接受条目的同步提交 ----------
// 「删除即留痕」：core.deleteItem 物理移除条目目录后，由 CLI（atb delete）与网页端
//（DELETE /api/item/:id）两条通道调用，把该目录的删除差异立即入库——消息含被删单号
//（git 历史可检索），路径 --only 限定绝不卷入工作区其他脏改动，只 commit、不 push、
// 不切分支（与 autoCommitForRun 同收口内核 commitPaths + 消息规范核验）。
// BUG-20261124-002：extraPaths 带上本次一并删除的测试产物（仓库相对路径，相对 projectRoot），
// 与条目目录进同一条留痕提交；越出仓库根、解析不了或与条目目录重复的路径跳过。
// 永不抛错：提交失败不回滚删除（目录已移除的事实保持），差异保留在工作区，reason
// 携带人工补提交指引，不静默吞错。不写 commits 账本（committedItemIndex）：被删条目
// 已不在看板，「已提交」徽标无从挂靠，只留 git 历史。
export function i_commitItemDeletion({ projectRoot, itemId, itemDir, extraPaths = [] }) {
  try {
    if (!f_isGitRepo(projectRoot)) {
      return { status: 'skipped', commit: null, reason: '非 git 仓库，无法同步提交' };
    }
    const repoTop = fs.realpathSync(f_gitOk(projectRoot, ['rev-parse', '--show-toplevel'], '定位仓库根').trim());
    const itemRel = path.relative(repoTop, f_realpathDeep(itemDir)).split(path.sep).join('/');
    if (!itemRel || itemRel === '..' || itemRel.startsWith('../')) {
      return { status: 'skipped', commit: null, reason: '被删条目目录不在当前 git 仓库内，无法同步提交' };
    }
    const extraRels = [];
    for (const p of (Array.isArray(extraPaths) ? extraPaths : [])) {
      if (typeof p !== 'string' || !p.trim()) continue;
      const rel = path.relative(repoTop, f_realpathDeep(path.resolve(projectRoot, p))).split(path.sep).join('/');
      if (!rel || rel === '..' || rel.startsWith('../') || rel === itemRel || extraRels.includes(rel)) continue;
      extraRels.push(rel);
    }
    const paths = [itemRel, ...extraRels];
    // 无差异（条目目录与测试产物均从未入库，如新建即删）→ 跳过，不产生空提交
    const dirty = String(f_gitRaw(projectRoot, ['status', '--porcelain', '--', ...paths]).stdout || '');
    if (!dirty.trim()) {
      return { status: 'skipped', commit: null, reason: '被删条目目录无 git 差异（从未入库），无需同步提交' };
    }
    // 消息不含标题：恒过 validateCommitSubject（描述 ≤120 字），前缀 doc = 工程单据口径
    const subject = f_commitSubjectOf('doc', '删除待接受条目', itemId);
    const commit = i_commitPaths(projectRoot, paths, subject);
    const err = i_validateCommitSubject(commit.subject, itemId);
    if (err) throw new i_AtbError(`删除提交消息不合规：${err}`);
    return { status: 'committed', commit, shortHash: String(commit.hash).slice(0, 7), reason: null };
  } catch (e) {
    const msg = String(e && e.message ? e.message : e).slice(0, 120);
    return {
      status: 'failed',
      commit: null,
      reason: `同步提交失败：${msg}；请在终端人工补提交该删除差异（消息含单号 ${itemId}）`,
    };
  }
}

// ---------- REQ-20260927-001 创建条目的同步提交 ----------
// 「创建即留痕」：core.createItem 成功落盘后，由全部创建通道（终端 atb new、网页端
// POST /api/new、值班批量登记 oncall.createItems、营销创建开发需求 marketing.linkActivityReq）
// 在创建成功后调用，把新条目目录立即入库——消息含新单号（git 历史可检索），路径 --only
// 限定绝不卷入工作区其他脏改动，只 commit、不 push、不切分支（与 autoCommitForRun /
// commitItemDeletion 同收口内核 commitPaths + 消息规范核验）。
// 永不抛错：提交失败不回滚创建（条目目录已落盘的事实保持），差异保留在工作区，reason
// 携带人工补提交指引，不静默吞错。通道在 createItem 抛错（含 --accept 回滚）时不会调用
// 本函数——结构上保证「创建失败不产生残留创建提交」。
// 不写 commits 账本（committedItemIndex）：账本语义是「开发到待测试自动提交 / 人工批量
// commit」，创建留痕不是收口；atb commit log <ID> 经 git 历史消息扫描仍可检索到本提交。
// 提交主题不含标题（与删除留痕取舍一致）：恒过 validateCommitSubject（描述 ≤120 字），
// 且 subject 形态确定，可被 isItemTraceCommitSubject 精确识别供 rebuild 排除。
export function i_commitItemCreation({ projectRoot, itemId, itemDir }) {
  try {
    if (!f_isGitRepo(projectRoot)) {
      return { status: 'skipped', commit: null, reason: '非 git 仓库，无法同步提交' };
    }
    if (!itemDir || !fs.existsSync(itemDir)) {
      return { status: 'skipped', commit: null, reason: `条目目录不存在（创建可能已回滚），跳过创建提交：${itemId}` };
    }
    const repoTop = fs.realpathSync(f_gitOk(projectRoot, ['rev-parse', '--show-toplevel'], '定位仓库根').trim());
    const itemRel = path.relative(repoTop, fs.realpathSync(itemDir)).split(path.sep).join('/');
    if (!itemRel || itemRel === '..' || itemRel.startsWith('../')) {
      return { status: 'skipped', commit: null, reason: '条目目录不在当前 git 仓库内，无法同步提交' };
    }
    // 无差异（如 data/ 被 .gitignore 忽略）→ 跳过，不产生空提交
    const dirty = String(f_gitRaw(projectRoot, ['status', '--porcelain', '--', itemRel]).stdout || '');
    if (!dirty.trim()) {
      return { status: 'skipped', commit: null, reason: '条目目录无 git 差异（可能被 .gitignore 忽略），跳过创建提交' };
    }
    const subject = f_commitSubjectOf('doc', '创建条目', itemId);
    const commit = i_commitPaths(projectRoot, [itemRel], subject);
    const err = i_validateCommitSubject(commit.subject, itemId);
    if (err) throw new i_AtbError(`创建提交消息不合规：${err}`);
    return { status: 'committed', commit, shortHash: String(commit.hash).slice(0, 7), reason: null };
  } catch (e) {
    const msg = String(e && e.message ? e.message : e).slice(0, 120);
    return {
      status: 'failed',
      commit: null,
      reason: `同步提交失败：${msg}；请在终端人工补提交该条目目录（消息含单号 ${itemId}）`,
    };
  }
}

// ---------- REQ-20261128-001 源头闸：移入计划时条目文档落盘 ----------
// 「计划即落盘」：人工把条目 accepted → planned（终端 atb status 与网页端均经 i_setStatus）
// 时，系统先把条目目录内当前有差异的文档入库——目录即归属，与创建/删除留痕同款
// commitPaths 通道（pathspec 限定条目目录，绝不卷入目录外改动），主题「doc: 标题 单号」。
// 与创建/删除留痕不同：本提交是移入计划的闸门——提交失败抛错阻止状态流转（SPEC-03：
// 条目保持已接受、文档现场原样，人工修正后重试），不静默吞掉。执行者从此拿到干净的
// 认领基线（BUG-20261125-001 的「领取时干净」归因机制无需改动，两机制共存）。
// 非 git 仓库 / 条目目录无差异 → 跳过放行，不产生空提交；只 commit 不 push、不切分支。
export function i_commitItemDocumentsForPlan({ projectRoot, itemId, itemDir, title }) {
  if (!f_isGitRepo(projectRoot)) return null;
  if (!itemDir || !fs.existsSync(itemDir)) return null;
  const repoTop = fs.realpathSync(f_gitOk(projectRoot, ['rev-parse', '--show-toplevel'], '定位仓库根').trim());
  const itemRel = path.relative(repoTop, fs.realpathSync(itemDir)).split(path.sep).join('/');
  if (!itemRel || itemRel === '..' || itemRel.startsWith('../')) return null;
  const dirty = String(f_gitRaw(projectRoot, ['status', '--porcelain', '-uall', '--', itemRel]).stdout || '');
  if (!dirty.trim()) return null;
  const subject = f_commitSubjectOf('doc', String(title || '').trim() || '条目文档', itemId);
  const commit = i_commitPaths(projectRoot, [itemRel], subject);
  const err = i_validateCommitSubject(commit.subject, itemId);
  if (err) throw new i_AtbError(`条目文档提交消息不合规：${err}`);
  return commit;
}

// ---------- REQ-20261201-001 分析上报的条目分支提交与提交版文档读取 ----------

// 内部：包内协作——带独立工作区的条目在分析上报时，把本轮条目目录的文档提交到条目分支
//（工作区自己检出的分支，REQ-20261201-001 SPEC-03）：pathspec 限定条目目录、只 commit
// 不 push、不切分支；无差异不产生空提交（重报时上一轮退回提交已在分支上，天然不重复）。
// 只在工作区内提交，来源分支哈希保持原值，开发收口合回时随工作区改动一并并入。提交失败
// 抛 i_AtbError——SPEC-04 要求保留现场、映射核对不进入成功状态，修正后用原 RUN-ID 重报。
// 返回形态与 i_commitRefineOutputs 对齐：{ status: committed|skipped, commits, leftOver,
// reason?, reasonText? }。
export async function i_commitAnalysisDocumentsToWorkBranch({ worktreePath, itemDir, itemId, title }) {
  if (!f_isGitRepo(worktreePath)) {
    return { status: 'skipped', commits: {}, leftOver: [], reason: 'no-git', reasonText: '工作区不是 git 目录，本轮条目文档未提交' };
  }
  const repoTop = fs.realpathSync(f_gitOk(worktreePath, ['rev-parse', '--show-toplevel'], '定位工作区仓库根').trim());
  const itemRel = path.relative(repoTop, fs.realpathSync(itemDir)).split(path.sep).join('/');
  if (!itemRel || itemRel === '..' || itemRel.startsWith('../')) {
    return { status: 'skipped', commits: {}, leftOver: [], reason: 'item-dir-outside', reasonText: '条目目录不在工作区仓库内，本轮条目文档未提交' };
  }
  const dirty = String(f_gitRaw(worktreePath, ['status', '--porcelain', '-uall', '--', itemRel]).stdout || '');
  if (!dirty.trim()) {
    return { status: 'skipped', commits: {}, leftOver: [], reason: 'nothing-to-commit', reasonText: '本轮条目文档相对条目分支无差异，未产生新提交（核对按分支头提交版本进行）' };
  }
  const subject = f_commitSubjectOf('doc', String(title || '').trim() || '条目文档', itemId);
  const invalid = i_validateCommitSubject(subject, itemId);
  if (invalid) throw new i_AtbError(`条目分支提交消息不合规：${invalid}`);
  try {
    const commit = await f_commitPathsAsync(worktreePath, [itemRel], subject);
    return {
      status: 'committed',
      commits: { doc: commit },
      leftOver: [],
      reason: 'worktree-branch',
      reasonText: '带独立工作区的条目：本轮条目文档已提交到条目分支（只 commit 不 push），开发收口合回来源分支时一并并入',
    };
  } catch (error) {
    throw new i_AtbError(
      `条目分支提交失败（${itemRel}）：${error.message}；` +
      '条目分支与来源分支保持原状，本轮条目文档改动原样保留在工作区；' +
      '处理 Git 问题后用原 RUN-ID 重试 refine done，或改用 refine fail 登记原因',
    );
  }
}

// 内部：包内协作——从指定提交读取条目目录里的 README 与用例文档原文（REQ-20261201-001
// SPEC-03：规格映射核对以成功提交的版本为准）。root 是执行 git 命令的目录（主仓库或条目
// 工作区）；rev 是提交号或 HEAD。提交里没有的文档返回空串——无编号文档按「没有映射要求」
// 处理，不在这里报缺失（README 缺失由候选与领取口径先行暴露）。
export function i_readAnalysisDocumentsAt({ root, itemDir, rev = 'HEAD' }) {
  const repoTop = fs.realpathSync(f_gitOk(root, ['rev-parse', '--show-toplevel'], '定位仓库根').trim());
  const itemRel = path.relative(repoTop, fs.realpathSync(itemDir)).split(path.sep).join('/');
  const readAt = (name) => {
    const result = f_gitRaw(root, ['show', `${rev}:${itemRel}/${name}`]);
    return result.status === 0 ? String(result.stdout || '') : '';
  };
  return {
    readme: readAt('README.md'),
    cases: readAt('test-cases.md') || readAt('testcase.md'),
  };
}

// ---------- REQ-20261107-001 测试覆盖率报告留痕提交 ----------
// 「生成即留痕」：测试用例页签「生成覆盖率报告」把条目目录内 coverage-report.md 立即入库
//（仅该文件 pathspec、消息含单号、只 commit 不 push；多次生成覆盖原文件后再次提交，内容
// 无差异则跳过、不产生空提交）。永不抛错：提交失败不回滚已生成的报告文件，reason 携带
// 人工补提交指引。不写 commits 账本（同创建/删除留痕取舍——git 历史可检索）。
// desc（REQ-20261031-001）：提交描述文案，供同类条目证据文件（如开发代码变更报告）复用
// 同一通道，缺省保持「测试覆盖率报告」。
export function i_commitCoverageReport({ projectRoot, itemId, itemDir, fileName, desc = '测试覆盖率报告' }) {
  try {
    if (!f_isGitRepo(projectRoot)) {
      return { status: 'skipped', commit: null, reason: '非 git 仓库，无法同步提交' };
    }
    if (!itemDir || !fs.existsSync(itemDir)) {
      return { status: 'skipped', commit: null, reason: `条目目录不存在，跳过覆盖率报告提交：${itemId}` };
    }
    const repoTop = fs.realpathSync(f_gitOk(projectRoot, ['rev-parse', '--show-toplevel'], '定位仓库根').trim());
    const itemRel = path.relative(repoTop, fs.realpathSync(itemDir)).split(path.sep).join('/');
    if (!itemRel || itemRel === '..' || itemRel.startsWith('../')) {
      return { status: 'skipped', commit: null, reason: '条目目录不在当前 git 仓库内，无法同步提交' };
    }
    const fileRel = `${itemRel}/${fileName}`;
    // 无差异（重复生成内容相同）→ 跳过，不产生空提交
    const dirty = String(f_gitRaw(projectRoot, ['status', '--porcelain', '--', fileRel]).stdout || '');
    if (!dirty.trim()) {
      return { status: 'skipped', commit: null, reason: '覆盖率报告内容无差异，跳过重复提交' };
    }
    const subject = f_commitSubjectOf('doc', desc, itemId);
    const commit = i_commitPaths(projectRoot, [fileRel], subject);
    const err = i_validateCommitSubject(commit.subject, itemId);
    if (err) throw new i_AtbError(`覆盖率报告提交消息不合规：${err}`);
    return { status: 'committed', commit, shortHash: String(commit.hash).slice(0, 7), reason: null };
  } catch (e) {
    const msg = String(e && e.message ? e.message : e).slice(0, 120);
    return {
      status: 'failed',
      commit: null,
      reason: `同步提交失败：${msg}；请在终端人工补提交该报告（消息含单号 ${itemId}）`,
    };
  }
}

// 创建/删除留痕提交标记（REQ-20260927-001）：subject 精确形如
// 「doc: 创建条目 <单号>」/「doc: 删除待接受条目 <单号>」。留痕提交只证明「创建/删除
// 发生过」，不证明开发完成——rebuild 据此把留痕提交排除出 done 判定，避免「仅创建过」
// 的条目被误判 done（其余形态如开发收口提交、正文含单号提交判定不变）。
// BUG-20261125-001：AI 分析阶段的系统提交（「doc: AI 分析文档 <单号>」/「test: AI 分析用例
// <单号>」，见 i_commitRefineOutputs）同样只证明分析产出已交接、不证明业务已实现——并入
// 同一排除口径，只做过分析的条目不得被 rebuild 判 done。
const ITEM_TRACE_SUBJECT_RE = /^(?:doc: (?:创建条目|删除待接受条目|AI 分析文档)|test: AI 分析用例) ((?:REQ|BUG)-\d{8}-\d{3,})$/;

export function i_isItemTraceCommitSubject(subject) {
  return ITEM_TRACE_SUBJECT_RE.test(String(subject || '').trim());
}

// ---------- BUG-20261125-001 分析产出的系统收纳 ----------
// 完善回执核验通过后、记完善成功之前调用：由系统把本单分析产出分组提交（只 commit 不 push），
// 不让 Agent 手工 commit。此前分析写的测试与文档没有任何环节提交，开发收口又只认「认领后
// 变过的文件」，分析产出长期滞留工作区并被卷进其他条目。
// 产出集合只认有归属依据的路径（路径里的单号、时间戳都不足以证明归属）：
//   · doc 组  = 本单条目目录内当前有差异的路径（目录即归属，与开发收口 doc 组同口径）；
//   · test 组 = 条目用例文档 code-ref-js 引用块登记的测试文件，加上这些测试经相对 import
//               可达的装配文件（夹具、helper）；两者都要求「领取时干净、现在有差异」。
// 领取前已是脏文件、本轮又改过的产出无法区分归属 → 抛错且不提交任何组（条目与运行保持
// 原状，由人工处理后用原 RUN-ID 重试）。领取后新增但无归属依据的文件（如其他条目的在途
// 文件）保留在工作区，只随结果回报。已入库路径不再出现在差异里，重试天然不重复提交。
const REFINE_COMMIT_LOCK_WAIT_MS = 10_000;   // 等待其他完善回执释放提交锁的上限
const REFINE_COMMIT_LOCK_STALE_MS = 120_000; // 持锁进程异常退出后的过期判定
const REFINE_COMMIT_LOCK_POLL_MS = 50;
const REFINE_REACH_LIMIT = 200;              // import 可达文件数上限（防异常环导致无界遍历）
const REFINE_SHOWN_PATHS = 5;                // 回报里列出的路径数上限

// 私有：条目用例文档里 code-ref-js 引用块登记的测试文件（仓库根相对路径）。引用是否可解析
// 由核验门槛负责报错，这里只取可用路径；声明无红灯的回执没有引用块，返回空集。
function f_referencedTestPaths(projectRoot, repoTop, itemDir) {
  const casesFile = ['test-cases.md', 'testcase.md']
    .map((name) => path.join(itemDir, name))
    .find((file) => fs.existsSync(file));
  const text = casesFile ? fs.readFileSync(casesFile, 'utf8') : '';
  const out = new Set();
  for (const block of text.matchAll(/```code-ref-js[ \t]*\r?\n([\s\S]*?)```/g)) {
    let ref = null;
    try { ref = JSON.parse(block[1]); } catch { continue; }
    if (!ref || typeof ref.path !== 'string' || path.isAbsolute(ref.path)) continue;
    const rel = path.relative(repoTop, path.resolve(projectRoot, ref.path)).split(path.sep).join('/');
    if (rel && rel !== '..' && !rel.startsWith('../')) out.add(rel);
  }
  return out;
}

// 私有：从给定文件出发，沿相对 import / export from / 动态 import() / require 可达的项目内
// 文件（仓库根相对路径，不含 node_modules）。只跟进脚本文件；不带扩展名的说明符不跟进。
function f_reachableFiles(repoTop, starts) {
  const seen = new Set();
  const queue = [...starts];
  while (queue.length && seen.size < REFINE_REACH_LIMIT) {
    const rel = queue.pop();
    if (seen.has(rel) || rel.includes('node_modules/')) continue;
    seen.add(rel);
    if (!/\.[cm]?js$/.test(rel)) continue;
    const file = path.join(repoTop, rel);
    if (!fs.existsSync(file)) continue;
    const source = fs.readFileSync(file, 'utf8');
    for (const match of source.matchAll(/(?:\bfrom|\bimport|\brequire)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const target = path.relative(repoTop, path.resolve(path.dirname(file), match[1])).split(path.sep).join('/');
      if (target && target !== '..' && !target.startsWith('../')) queue.push(target);
    }
  }
  return seen;
}

// 私有：单个路径相对领取基线的归属。clean = 领取时干净（现有差异都产生于领取之后）；
// untouched = 领取前已有且本轮未动；conflict = 领取前已脏、本轮又改过，或旧基线无内容哈希可比。
function f_ownershipSinceReserve(snapshot, now, p) {
  const before = snapshot.entries[p];
  if (before === undefined) return 'clean';
  const hashOf = (snap, code) => (code === '??' ? snap.untracked?.[p] : snap.trackedHashes?.[p]);
  const beforeHash = hashOf(snapshot, before);
  return before === now.entries[p] && beforeHash != null && beforeHash === hashOf(now, now.entries[p])
    ? 'untouched'
    : 'conflict';
}

// 私有：串行化同一项目内的分析系统提交（并行完善多路同时回执时不互相抢 index.lock）；
// 最多等待 REFINE_COMMIT_LOCK_WAIT_MS，仍被占用则明确报错，不静默失败。
async function f_acquireCommitLock(lockPath, payload) {
  const deadline = Date.now() + REFINE_COMMIT_LOCK_WAIT_MS;
  for (;;) {
    try {
      i_acquireLock(lockPath, REFINE_COMMIT_LOCK_STALE_MS, payload);
      return;
    } catch (error) {
      if (Date.now() >= deadline) {
        throw new i_AtbError(`系统提交正被其他完善回执占用，等待 ${REFINE_COMMIT_LOCK_WAIT_MS / 1000} 秒仍未释放：${error.message}`);
      }
      await new Promise((resolve) => setTimeout(resolve, REFINE_COMMIT_LOCK_POLL_MS));
    }
  }
}

// 私有：回报用的路径清单（最多列 REFINE_SHOWN_PATHS 个，其余以数量带过）。
function f_shownPaths(paths) {
  const shown = paths.slice(0, REFINE_SHOWN_PATHS).join('、');
  return paths.length > REFINE_SHOWN_PATHS ? `${shown} 等 ${paths.length} 个` : shown;
}

// 内部：包内协作——完善回执的系统收纳，返回 { status, commits, leftOver, reason?, reasonText? }：
//   status  = committed（至少提交一组）/ skipped（无领取基线，或本单产出无待提交差异）；
//   commits = { doc?: { hash, subject }, test?: { hash, subject } }；
//   leftOver = 领取后新增、无归属依据而保留在工作区的路径（看板数据目录外的文件）；
//   reason / reasonText = 未自动提交的原因，前者是回执里的短代码（控回执体积），后者是完整说明。
// 归属冲突与 Git 失败抛 i_AtbError——调用方不得记完善成功，处理后的重试不会重复提交。
// guard：调用方的在途检查，提交前与每次等待后调用；运行已被释放 / 终止时由它抛错中止。
export async function i_commitRefineOutputs({ dataDir, projectRoot, itemId, itemDir, snapshot, guard = null }) {
  if (!snapshot || !snapshot.entries) {
    return {
      status: 'skipped',
      commits: {},
      leftOver: [],
      reason: 'no-baseline',
      reasonText: '缺少领取时的工作区基线（非 git 项目，或领取发生在本功能上线前），分析产出未自动提交',
    };
  }
  const repoTop = fs.realpathSync(f_gitOk(projectRoot, ['rev-parse', '--show-toplevel'], '定位仓库根').trim());
  const itemRel = path.relative(repoTop, fs.realpathSync(itemDir)).split(path.sep).join('/');
  const boardRel = `${path.relative(repoTop, dataDir).split(path.sep).join('/')}/`;
  const lockPath = path.join(dataDir, 'runtime', '.locks', 'refine-commit.lock');
  await f_acquireCommitLock(lockPath, { kind: 'refine-commit', itemId, at: f_nowIso() });
  try {
    const now = i_workingTreeSnapshot(projectRoot);
    if (!now) throw new i_AtbError('无法读取当前工作区状态（git status 失败），分析产出未提交');
    const dirty = Object.keys(now.entries);
    const docPaths = itemRel && !itemRel.startsWith('../') ? dirty.filter((p) => p.startsWith(`${itemRel}/`)) : [];
    const referenced = f_referencedTestPaths(projectRoot, repoTop, itemDir);
    const testPaths = [];
    const supportPaths = [];
    const conflicts = [];
    for (const p of f_reachableFiles(repoTop, referenced)) {
      if (!Object.hasOwn(now.entries, p)) continue; // 无差异：本轮未改动，或已经入库
      const ownership = f_ownershipSinceReserve(snapshot, now, p);
      if (ownership === 'conflict') conflicts.push(p);
      else if (ownership === 'clean') (referenced.has(p) ? testPaths : supportPaths).push(p);
    }
    if (conflicts.length) {
      throw new i_AtbError(
        `分析产出归属冲突，未提交：${f_shownPaths(conflicts)} 在领取前已有未提交改动、本轮又修改过，无法区分归属；` +
        '请人工核对处理（按单号提交或还原）后用原 RUN-ID 重试 refine done，或改用 refine fail 登记原因'
      );
    }
    const claimed = new Set([...docPaths, ...testPaths, ...supportPaths]);
    const leftOver = dirty
      .filter((p) => !claimed.has(p) && !p.startsWith(boardRel) && f_ownershipSinceReserve(snapshot, now, p) === 'clean')
      .sort();
    const commits = {};
    const groups = [['doc', 'AI 分析文档', docPaths], ['test', 'AI 分析用例', [...testPaths, ...supportPaths]]];
    for (const [group, desc, paths] of groups) {
      if (!paths.length) continue;
      if (guard) guard();
      const subject = f_commitSubjectOf(group, desc, itemId);
      const invalid = i_validateCommitSubject(subject, itemId);
      if (invalid) throw new i_AtbError(`${group} 组提交消息不合规：${invalid}`);
      try {
        commits[group] = await f_commitPathsAsync(projectRoot, paths, subject);
      } catch (error) {
        const landed = Object.keys(commits).map((g) => `${g} 组 ${String(commits[g].hash).slice(0, 7)}`).join('、');
        throw new i_AtbError(
          `系统提交失败（${group} 组，${f_shownPaths(paths)}）：${error.message}；` +
          `${landed ? `已提交的组保留（${landed}），` : ''}未提交的分析产出保留在工作区；` +
          '处理 Git 问题后用原 RUN-ID 重试 refine done，重试不会重复提交已入库的组'
        );
      }
      if (guard) guard();
    }
    const committed = Object.keys(commits).length > 0;
    return {
      status: committed ? 'committed' : 'skipped',
      commits,
      leftOver,
      ...(!committed ? { reason: 'nothing-to-commit', reasonText: '本单分析产出无待提交差异' } : {}),
    };
  } finally {
    i_releaseLock(lockPath);
  }
}

// 自动提交主入口（永不抛错：失败原样记录，改动保留在工作区，可 atb run autocommit 重试）。
// run 需携带预留时的工作区快照（batch.nextItem 写入 run.treeSnapshot）。
export function i_autoCommitForRun({ dataDir, projectRoot, run }) {
  const itemId = run.itemId;
  try {
    if (!f_isGitRepo(projectRoot)) {
      return { status: 'skipped', commits: [], reason: '项目不是 git 仓库，无法自动提交' };
    }
    // 幂等：git 历史已含单号 → 整单跳过（重复上报/回执重放不产生新提交）。
    // REQ-20260914-001：仅当本单无未入库的可归因改动时才可信——历史含单号但预留快照以来
    // 仍有本单改动（如早前轮次只提交了文档）时不得凭任意带单号 commit 判完整，继续按差集
    // 归因（已提交路径已退出脏集合，天然去重不重复提交）。
    // 例外：上次尝试 failed（可能已有部分组提交落历史）时按差集续传，不做整单跳过——
    // 否则部分失败的单永远补不齐剩余分组。
    const prevFailed = run.autoCommit && run.autoCommit.status === 'failed';
    if (!prevFailed && i_itemCommittedInGit(projectRoot, itemId)) {
      const diffNow = run.treeSnapshot && run.treeSnapshot.entries
        ? f_diffWorkingTree(projectRoot, run.treeSnapshot)
        : null;
      // BUG-20261101-002：撤单重排遗留仍留在工作区时不得按「历史含单号」判完整跳过——
      // 继续进入归因流程，由 pendingManual 挂起待人工确认后经确认补交入库。
      const hasWork = Boolean(diffNow && (diffNow.changed.length || diffNow.dirtyTouched.length))
        || f_pendingLineagePaths({ dataDir, itemId, run, nowSnap: i_workingTreeSnapshot(projectRoot) }).size > 0;
      if (!hasWork) {
        return { status: 'skipped', commits: [], reason: 'git 历史已含该单号提交且本单无可归因改动（幂等跳过）' };
      }
    }
    if (!run.treeSnapshot || !run.treeSnapshot.entries) {
      return { status: 'skipped', commits: [], reason: '缺少预留时工作区快照（旧版本预留），不做猜测归因；可人工核对后经批量 commit 提交' };
    }
    f_ensureLedgerIgnore(dataDir);
    const nowSnap = i_workingTreeSnapshot(projectRoot);
    if (!nowSnap) {
      return { status: 'skipped', commits: [], reason: '无法读取当前工作区状态，跳过自动提交' };
    }
    // BUG-20260913-006：diff 细化为 changed（可归因）与 dirtyTouched（预留前已脏且本单
    // 动过、同码内容变——无法区分预留前/本单改动，不得整文件自动提交）。
    // diff 在此处不可能为 null（快照与当前状态均已核验非空；内部二次状态读取的竞态失效
    // 由外层兜底按 failed 落账，不再以空集猜测归因）。
    const diff = f_diffWorkingTree(projectRoot, run.treeSnapshot);
    const changed = diff.changed;
    const dirtyTouched = diff.dirtyTouched;
    // BUG-20261101-002：撤单重排遗留路径集合（本轮差集不可见 + 未收口链基线中干净 + 当前仍脏）。
    const lineageSet = f_pendingLineagePaths({ dataDir, itemId, run, nowSnap });
    if (!changed.length && !dirtyTouched.length && !Object.keys(nowSnap.entries).length) {
      return { status: 'skipped', commits: [], reason: '本单无待提交改动（工作区相对预留时无变化）' };
    }

    const itemDir = i_resolveItemDir(dataDir, itemId).dir;
    const title = i_readStatus(itemDir).title || itemId;
    // BUG-20260914-021：描述完整保留条目标题，不再截断——核验上限（DESC_MAX_CHARS=120）
    // 已与条目标题上限对齐，标题合规则消息必然过核验；超限（遗留脏数据）走显式报错。
    const desc = String(title);
    const repoTop = f_gitOk(projectRoot, ['rev-parse', '--show-toplevel'], '定位仓库根').trim();
    const itemRel = path.relative(repoTop, itemDir);
    const boardRel = path.relative(repoTop, dataDir);
    const legacyBoardRel = path.relative(repoTop, path.join(repoTop, i_LEGACY_DATA_REL_DIR));
    const isBoardPath = (p) => p.startsWith(boardRel + '/')
      || p.startsWith(legacyBoardRel + '/')
      || (itemRel && (p === itemRel || p.startsWith(itemRel + '/')));

    // 归因集合（design 定稿口径；REQ-20260916-007 新布局；REQ-20260923-002 文档口径）：
    //   doc 组 = 看板板根（agent-team-board/，实际脏路径来自 data/）与过渡期旧前缀
    //            （docs/agent-team-board/，存量迁移产生的删除/搬移）内当前全部脏路径，
    //            排除其他条目目录；看板共享文件随本单 doc 提交收纳；本单条目目录
    //            （工程单据、用户数据）文档恢复随收口提交（REQ-20260923-002 回退
    //            REQ-20260922-007 的忽略口径）；重命名（R 码，git mv 位置搬移）一律
    //            视为板级共享：纯搬移不按单排除，保证迁移成对入库（git log --follow
    //            历史可循）；
    //   ignoredDocs（REQ-20260923-002）= 仓库根第一层文档文件（isRootLevelDoc）——
    //            无论认领前是否已脏、运行期是否被本单修改，一律不随收口提交、不触发
    //            pendingManual 暂扣、不进任何分组；差异保留在工作区（不提交、不还原），
    //            由人工 / 发布文档流程处理（REQ-20260918-002 提交通道不受影响）；
    //   test / 业务组 = 严格按快照差集（非看板路径）——预留前已存在的无关改动绝不卷入。
    //   BUG-20260913-006：非看板路径若「预留前已脏且本单动过」（同码内容变，或码也变
    //   但快照有预留前内容基线——整文件提交会连带预留前旧脏内容），不自动归因，列入
    //   pendingManual 待人工核对，不再静默留脏。根第一层文档例外：即便「预留前已脏 +
    //   本单动过」也不进 pendingManual（根文档不归收口管，REQ-20260923-002）。
    const groups = { doc: [], test: [], biz: [] };
    const excluded = [];
    const pendingManual = [];
    const ignoredDocs = [];
    const preReservedDirty = (p) => Boolean(
      run.treeSnapshot.trackedHashes && run.treeSnapshot.trackedHashes[p] != null,
    );
    const allDirty = new Set([...Object.keys(nowSnap.entries), ...changed, ...dirtyTouched]);
    for (const p of allDirty) {
      if (f_isRootLevelDoc(p)) { ignoredDocs.push(p); continue; } // REQ-20260923-002：根第一层文档不随收口提交、不暂扣
      const inItem = p.startsWith(itemRel + '/'); // 条目目录恒为仓库内非空相对路径（porcelain 只列文件路径）
      if (isBoardPath(p)) {
        // 差集与当前快照两次读取间的竞态缺项 → 'undefined'，不命中 R 判定，安全降级为常规码处理
        const code = String(nowSnap.entries[p]);
        const renamed = code.startsWith('R') || code.includes('R');
        const owner = renamed ? null : f_owningItemIdOf(boardRel, p);
        if (owner && owner !== itemId && !inItem) { excluded.push(p); continue; }
        groups.doc.push(p);
        continue;
      }
      if (dirtyTouched.includes(p) || (changed.includes(p) && preReservedDirty(p))) {
        pendingManual.push(p); // 预留前已脏且本单动过：无法安全归因 → 待人工
        continue;
      }
      if (!changed.includes(p)) {
        // BUG-20261101-002：撤单重排遗留（同条目上一轮未收口产出、本轮差集不可见且预留前
        // 已脏）：同样无法安全自动归因 → 待人工，经确认候选面板「确认补交」整文件入库。
        if (lineageSet.has(p)) pendingManual.push(p);
        continue; // 看板外路径只认快照差集（同条目历史 run 遗留例外见上）
      }
      // REQ-20261203-001：测试组判定与复验同口径——统一解析的测试目录（项目配置声明与任务
      // 设置取并集，都解析不到回落 scripts/tests，BUG-20261217-019）
      if (i_isTestPath(p, i_resolveTestDirs(projectRoot))) groups.test.push(p);
      else groups.biz.push(p);
    }

    const bizType = itemId.startsWith('REQ') ? 'feat' : 'fix';
    let i_plan = [
      ['doc', groups.doc, f_commitSubjectOf('doc', desc, itemId)],
      ['test', groups.test, f_commitSubjectOf('test', desc, itemId)],
      ['biz', groups.biz, f_commitSubjectOf(bizType, desc, itemId)],
    ].filter(([, paths]) => paths.length);

    // BUG-20260913-006 历史自洽：存在待人工的非看板路径时，本单 test/业务组一并暂扣——
    // 待人工路径可能正是被测实现（本 Bug 即 build.js），单独提交 test 会重演「测试已
    // 提交、被测代码未提交」的矛盾历史。doc 组（看板数据，整目录归属本单）照常提交。
    const heldGroups = pendingManual.length
      ? { test: groups.test.slice(), biz: groups.biz.slice() }
      : null;
    if (pendingManual.length) i_plan = i_plan.filter(([kind]) => kind === 'doc');

    if (!i_plan.length) {
      // 无可自动提交分组（可能仍有待人工路径 / 仅剩被忽略的根目录文档差异）：
      // 明细如实落盘，不误报 committed、不产生空提交
      const reason = pendingManual.length
        ? f_manualPendingReason(pendingManual, heldGroups)
        : (ignoredDocs.length ? f_docsIgnoredReason(ignoredDocs) : '变更均不归属本单（其他条目/账本文件），已保留在工作区');
      if (pendingManual.length || ignoredDocs.length) {
        f_writeAutoCommitLedger(dataDir, {
          run, itemId, title, commits: [], excluded, pendingManual, heldGroups,
          ...(ignoredDocs.length ? { ignoredDocs } : {}),
          ...(!pendingManual.length
            ? { summaryNote: '收口跳过：仅根目录文档改动（不随收口提交，保留在工作区走人工/发布文档流程）' }
            : {}),
        });
      }
      return pendingManual.length
        ? {
          status: 'skipped', commits: [], excluded, pendingManual, heldGroups,
          ...(ignoredDocs.length ? { ignoredDocs } : {}),
          reason,
        }
        : (ignoredDocs.length
          ? { status: 'skipped', commits: [], ignoredDocs, reason }
          : { status: 'skipped', commits: [], reason: '变更均不归属本单（其他条目/账本文件），已保留在工作区' });
    }

    const commits = [];
    try {
      for (const [kind, paths, subject] of i_plan) {
        const c = i_commitPaths(projectRoot, paths, subject);
        const err = i_validateCommitSubject(c.subject, itemId);
        if (err) throw new i_AtbError(`${kind} 组提交消息不合规：${err}`);
        commits.push(c);
      }
    } catch (e) {
      // REQ-20260914-001 C02：分组提交失败时保留已成功提交的 hash（不丢账）——失败结果
      // 携带 partial commits，人工确认补交时据此不重复提交（已提交路径已退出脏集合）。
      // BUG-20260915-003：失败明细必须落盘（含 0 组提交失败），errorFull 保留完整原始错误
      // （回执 reason 截断 160 字会把仓库路径后的关键信息截掉）；已归因的 pendingManual /
      // heldGroups 随结果显式上抛（否则挂起面板误显示「待人工 0 路径」）。
      const errorFull = String(e); // AtbError/Error 均含 message；非 Error 抛出物原样字符串化
      f_writeAutoCommitLedger(dataDir, {
        run, itemId, title, commits, excluded, pendingManual, heldGroups,
        statusOverride: 'failed', errorFull,
      });
      return {
        status: 'failed',
        commits,
        pendingManual,
        heldGroups,
        reason: `${errorFull.slice(0, 160)}（已成功提交 ${commits.length} 组，hash 已保留，不重复提交）`,
        errorFull: errorFull.slice(0, 4000),
      };
    }

    // 账本登记（与人工批量 commit 的 committedItemIndex 同源 → 看板「已提交」徽标点亮）
    f_writeAutoCommitLedger(dataDir, {
      run, itemId, title, commits, excluded, pendingManual, heldGroups,
      ...(ignoredDocs.length ? { ignoredDocs } : {}),
    });
    return pendingManual.length
      ? {
        status: 'committed', // 部分提交（doc 组）；待人工路径与暂扣组显式携带，不表现为全量
        commits,
        excluded,
        pendingManual,
        heldGroups,
        ...(ignoredDocs.length ? { ignoredDocs } : {}),
        reason: f_manualPendingReason(pendingManual, heldGroups),
      }
      : (ignoredDocs.length
        ? {
          status: 'committed', // 源码/测试/条目文档照常收口；根目录文档差异被忽略（REQ-20260923-002），如实携带
          commits,
          excluded,
          ignoredDocs,
          reason: f_docsIgnoredReason(ignoredDocs),
        }
        : { status: 'committed', commits, excluded, reason: null });
  } catch (e) {
    // BUG-20260915-003：归因阶段意外失败同样保留完整错误并落明细账（status=failed），
    // 不再只留截断 reason——现场可诊断、面板可展示。
    const errorFull = String(e); // AtbError/Error 均含 message；非 Error 抛出物原样字符串化
    let title = itemId;
    try { title = i_readStatus(i_resolveItemDir(dataDir, itemId).dir).title || itemId; } catch { title = itemId; } // 条目不可读（已删/损坏）：按单号兜底
    try {
      f_writeAutoCommitLedger(dataDir, {
        run, itemId, title, commits: [], excluded: [], pendingManual: [], heldGroups: null,
        statusOverride: 'failed', errorFull,
      });
    } catch (error) {
      console.error(`auto-commit 明细账写入失败（不影响返回）：${error.message}`); // 失败容忍：主返回已是 status=failed 的完整错误
    }
    return {
      status: 'failed', commits: [], pendingManual: [], heldGroups: null,
      reason: errorFull.slice(0, 200), errorFull: errorFull.slice(0, 4000),
    };
  }
}

// BUG-20260913-006 待人工路径的处理建议（落 auto-commit.json 明细）：
// 不做 hunk 级 diff 归属拆分（无法可靠归因）；人工核对后整文件提交（消息带单号），
// 再补提交暂扣的 test/业务路径。
const PENDING_MANUAL_ADVICE =
  '人工核对该路径中「预留前改动 / 本单改动」的归属后整文件提交（提交消息带单号），'
  + '再补提交暂扣的 test/业务路径；自动提交不做猜测归属，也不会拆分 hunk。';

// 待人工原因短句（≤200 字）：列路径与暂扣计数，供回执与账本引用。
function f_manualPendingReason(pendingManual, heldGroups) {
  const shown = pendingManual.slice(0, 5).join('、')
    + (pendingManual.length > 5 ? ` 等 ${pendingManual.length} 个` : '');
  const held = heldGroups ? heldGroups.test.length + heldGroups.biz.length : 0;
  return `预留前已脏且本单运行期被修改、无法安全归因，待人工核对提交：${shown}`
    + (held ? `；本单 test/业务 ${held} 个路径已一并暂扣待人工处理后补提交` : '');
}

// REQ-20260923-002 根第一层文档差异被忽略的原因短句（≤200 字）：committed 时为随行说明，
// 仅根文档改动时为 skipped 原因——均如实注明「不随收口提交、保留在工作区走人工/发布文档流程」。
function f_docsIgnoredReason(ignoredDocs) {
  return `根目录文档 ${ignoredDocs.length} 个路径按约定不随收口提交，已保留在工作区，由人工/发布文档流程处理`;
}

// 自动提交账本：写入 commits/runs/（runId 采用 commit 账本形态），phase=committed 供
// committedItemIndex 收录；完整明细另落 dispatch 运行目录 auto-commit.json。
// BUG-20260913-006：仅有待人工路径、无实际提交时不写 commits/runs（徽标不误点亮），
// 但明细仍落盘如实记录 pendingManual（路径 + 建议）与 heldGroups。
function f_writeAutoCommitLedger(dataDir, { run, itemId, title, commits, excluded, pendingManual, heldGroups, ignoredDocs = [], summaryNote = null, statusOverride = null, errorFull = null }) {
  const d = new Date();
  const p2 = (n) => String(n).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex');
  const runId = `run-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}-${rand}`;
  const pending = Array.isArray(pendingManual) ? pendingManual : [];
  const record = {
    version: 1,
    runId,
    batchId: `auto:${run.runId}`,
    itemId,
    itemTitle: title,
    owner: 'auto-commit',
    phase: 'committed',
    createdAt: f_nowIso(),
    finishedAt: f_nowIso(),
    reason: null,
    summary: summaryNote || (pending.length
      ? `到待测试自动提交（部分提交 ${commits.length} 组，${pending.length} 个路径待人工处理）`
      : '到待测试自动提交（AI 开发回执核验通过）'),
    commits,
    autoForRun: run.runId,
  };
  if (commits.length) {
    const dir = path.join(dataDir, 'runtime', 'commits', 'runs', runId);
    fs.mkdirSync(dir, { recursive: true });
    i_writeJsonAtomic(path.join(dir, 'run.json'), record);
    // REQ-20261215-003 SPEC-01：收口完整落账（全部分组提交成功、无待人工路径、无失败覆写）
    // 那一刻，把条目从开发中自动置为已合入，历史留痕「代码合回 dev，自动置为已合入」。
    // 部分提交（pendingManual 非空）与提交失败（statusOverride=failed）属于「待人工确认提交」
    // 挂起形态，条目保持开发中，待人工补交完整落账时（同函数重入）再置；幂等，置状态失败
    // 不阻断收口结果（启动存量迁移兜底补齐）。
    // BUG-20261219-001：真实置为已合入后（幂等跳过不触发）经登记钩子刷新版本稳定性——快照
    // 归因收口同样不经网页状态流转接口，未发布版本的旧未稳定判定在落账这一刻补上首次重判；
    // 刷新失败只留警告，不改变收口结果（失败遗留的旧判定由下一次读取补判定自愈）。
    if (!statusOverride && !pending.length) {
      try {
        const merged = i_markItemMerged(dataDir, itemId);
        if (merged.changed) i_runPostMergeHooks(dataDir, itemId);
      } catch (error) {
        console.warn(`收口落账后置为已合入失败（${itemId}，启动迁移兜底）：${error.message}`);
      }
    }
  }
  // 明细（运行目录，dispatch/runs 已被 .gitignore 排除）
  // BUG-20260915-003：提交失败也必须落明细（含 0 组提交失败）——status 如实标记 failed，
  // errorFull 保留完整原始错误供挂起确认面板展示与诊断（回执 reason 短句不再是无处可查的唯一线索）。
  try {
    const i_runDir = path.join(dataDir, 'runtime', 'dispatch', 'runs', run.runId);
    fs.mkdirSync(i_runDir, { recursive: true });
    i_writeJsonAtomic(path.join(i_runDir, 'auto-commit.json'), {
      ...record,
      status: statusOverride || (commits.length ? 'committed' : 'skipped'),
      excluded: excluded || [],
      pendingManual: pending,
      pendingManualAdvice: pending.length ? PENDING_MANUAL_ADVICE : undefined,
      ...(heldGroups ? { heldGroups } : {}),
      // REQ-20260923-002：被忽略的根第一层文档差异如实入明细（不提交、保留在工作区走人工/发布文档流程）
      ...(Array.isArray(ignoredDocs) && ignoredDocs.length ? { ignoredDocs } : {}),
      ...(errorFull ? { errorFull: String(errorFull).slice(0, 4000) } : {}),
    });
  } catch (error) {
    console.error(`auto-commit 明细账写入失败（不影响主流程）：${error.message}`); // 失败容忍：run.json 主记录已落盘
  }
  return record;
}

// ---------- 3b. REQ-20260914-001 人工确认补交与差异呈现 ----------

// 指定路径的当前工作区状态：porcelain 在列即脏（带内容 sha1），不在列即 clean。
// 人工确认的指纹比对口径：脏→clean = 人工已在终端补交（允许方向）；脏→脏但内容变 = 内容已变（过期确认）。
export function i_pathStates(root, paths) {
  const out = {};
  const want = new Set((paths || []).filter(Boolean));
  if (!want.size || !f_isGitRepo(root)) {
    for (const p of want) out[p] = 'clean';
    return out;
  }
  const snap = i_workingTreeSnapshot(root);
  for (const p of want) {
    const code = snap.entries ? snap.entries[p] : undefined;
    if (code == null) { out[p] = 'clean'; continue; }
    if (code === '??') out[p] = snap.untracked[p] || 'dirty';
    else out[p] = (snap.trackedHashes && snap.trackedHashes[p]) || 'dirty';
  }
  return out;
}

// 单文件差异文本（UI「查看差异」用）：已跟踪走 git diff HEAD -- path；
// 未跟踪与新增文件给出全文（标记为新文件）。只读操作。
export function i_fileDiffText(root, p) {
  if (!f_isGitRepo(root)) return null;
  const rel = String(p || '').replace(/^\/+/, '');
  const tracked = f_gitRaw(root, ['ls-files', '--', rel]).status === 0
    && String(f_gitRaw(root, ['ls-files', '--', rel]).stdout || '').trim() !== '';
  if (tracked) {
    const r = f_gitRaw(root, ['diff', 'HEAD', '--', rel]);
    if (r.status === 0 && String(r.stdout || '').trim()) return String(r.stdout);
    // 已跟踪但工作区与 HEAD 一致（如已补交）：给 staged/工作区均无差异的空结果
    return r.status === 0 ? '' : null;
  }
  let content = null;
  try { content = fs.readFileSync(path.join(root, rel), 'utf8'); } catch { return null; }
  return `（新文件，未纳入版本控制）\n${'='.repeat(60)}\n${content}`;
}

// 两提交间单文件差异文本（BUG-20261224-001：受保护挂起的「查看差异」基线兜底）——受保护挂起
// 前现场保存已把工作区改动收编进工作分支，工作区相对 HEAD 干净，i_fileDiffText 会误报「无
// 差异」；此时按「指定基点（认领基点）→ HEAD」读该路径的完整差异，人工看到的就是挂起的本单
// 改动。只读操作；读不到（非 git 仓库 / git 执行失败）返回 null。
export function i_fileDiffTextBetween(root, fromRev, p) {
  if (!f_isGitRepo(root)) return null;
  const rel = String(p || '').replace(/^\/+/, '');
  const r = f_gitRaw(root, ['diff', String(fromRev || 'HEAD'), 'HEAD', '--', rel]);
  return r.status === 0 ? String(r.stdout || '') : null;
}

// 候选路径的变更类型（porcelain XY 码）：?? 新增、含 D 删除、其余修改。
function f_changeKindOf(code) {
  if (code === '??') return '新增';
  if (code && code.includes('D')) return '删除';
  return '修改';
}

// BUG-20260915-003 挂起确认候选范围（唯一口径：清单计数 / 文件表 / 核验 / 补交共用）。
// 以「预留快照 → 现在」差集 + 当前 porcelain 把仍留在工作区、可归因本条目的候选路径分为：
//   attributed（本单可归属）—— 条目目录内路径（本单条目文档整体归属）；非看板路径中快照
//     差集确定性归因（状态码变化 / 未跟踪内容哈希变化）且预留前未脏的路径（即自动提交
//     test/业务组的归因口径）；
//   uncertain（归属待确认）—— 看板共享/全局文件（看板前缀且非本条目目录：文件级差异可能
//     混有系统计数器、其他任务写入，不得只因出现在工作区差集中就归为本单）；非看板
//     「预留前已脏且本单动过」路径（原 pendingManual 口径，无法安全区分归属）；
//   excluded —— 其他条目目录路径（不越权收纳他人单据）。
// REQ-20260923-002：根第一层文档（isRootLevelDoc）不进入任何候选——确认闭环的授权补交
//   不把根文档当候选（既不自动提交，也不要求人工逐项排除）；根文档由人工 / 发布文档流程处理。
// 预留前已脏且运行期未动的非看板路径与本单无关，不计入。返回 null 表示无法扫描
// （非 git / 无快照 / 状态不可读）——呈现层显示「待核对」，不得显示误导性 0。
export function i_confirmScopeForRun({ dataDir, projectRoot, run }) {
  if (!f_isGitRepo(projectRoot)) return null;
  if (!run.treeSnapshot || !run.treeSnapshot.entries) return null;
  const nowSnap = i_workingTreeSnapshot(projectRoot);
  if (!nowSnap) return null;
  // diff 在此处不可能为 null（快照与当前状态均已核验非空；内部二次状态读取的竞态失效
  // 由调用方按「无法扫描 → null」容错呈现，不再以空集猜测）。
  const diff = f_diffWorkingTree(projectRoot, run.treeSnapshot);
  const changed = diff.changed;
  const dirtyTouched = diff.dirtyTouched;
  // BUG-20261101-002：撤单重排遗留路径集合（与 autoCommitForRun 同构口径）。
  const lineageSet = f_pendingLineagePaths({ dataDir, itemId: run.itemId, run, nowSnap });
  const preReservedDirty = (p) => Boolean(
    run.treeSnapshot.trackedHashes && run.treeSnapshot.trackedHashes[p] != null,
  );
  const itemDir = i_resolveItemDir(dataDir, run.itemId).dir;
  const repoTop = f_gitOk(projectRoot, ['rev-parse', '--show-toplevel'], '定位仓库根').trim();
  const itemRel = path.relative(repoTop, itemDir);
  const boardRel = path.relative(repoTop, dataDir);
  const legacyBoardRel = path.relative(repoTop, path.join(repoTop, i_LEGACY_DATA_REL_DIR));
  const boardPref = boardRel + '/';
  const attributed = [];
  const uncertain = [];
  const excluded = [];
  const allDirty = new Set([...Object.keys(nowSnap.entries), ...changed, ...dirtyTouched]);
  for (const p of [...allDirty].sort()) {
    if (f_isRootLevelDoc(p)) continue; // REQ-20260923-002：根第一层文档不做确认候选
    const kind = f_changeKindOf(nowSnap.entries[p]);
    const inItem = p.startsWith(itemRel + '/'); // 条目目录恒为仓库内非空相对路径（porcelain 只列文件路径）
    if (p.startsWith(boardPref) || p.startsWith(legacyBoardRel + '/') || inItem) {
      const code = String(nowSnap.entries[p]); // 同 autoCommitForRun：竞态缺项安全降级
      const renamed = code.startsWith('R') || code.includes('R');
      const owner = renamed ? null : f_owningItemIdOf(boardRel, p);
      if (owner && owner !== run.itemId && !inItem) { excluded.push(p); continue; }
      if (inItem) attributed.push({ path: p, kind });
      else uncertain.push({ path: p, kind, why: '看板共享/全局文件：可能混有其他任务或系统写入，不能只因出现在差集中就归为本单' });
      continue;
    }
    if (changed.includes(p) && !preReservedDirty(p)) attributed.push({ path: p, kind });
    else if (changed.includes(p) || dirtyTouched.includes(p)) {
      uncertain.push({ path: p, kind, why: '预留前已脏且本单动过：无法安全区分预留前与本单改动' });
    } else if (lineageSet.has(p)) {
      // BUG-20261101-002：撤单重排遗留（同条目上一轮未收口产出、本轮差集不可见）：归属
      // 待确认，人工核对后经「确认补交」整文件入库。
      uncertain.push({ path: p, kind, why: '同条目历史运行周期遗留（撤单重排未收口）：需人工确认归属后计入补交' });
    }
  }
  return { attributed, uncertain, excluded };
}

// 人工确认后的授权补交（REQ-20260914-001 C05/C08；BUG-20260915-003 范围收口）：
// 人工已核对差异并确认归属后，把「本单可归属 + 归属待确认中显式计入」的路径整文件提交
// （预留前已脏混合路径与暂扣 test/业务组按确认范围收纳）；不做 hunk 拆分。归属待确认中
// 未计入的路径保留在工作区（全局文件不得静默整批并入）。doc 组照常 doc 前缀，其余统一
// fix 前缀「fix: 人工确认补交 <单号>」。幂等：无可归因脏路径时不产生提交。
export function i_supplementCommitForRun({ dataDir, projectRoot, run, include = [], summaryNote = null }) {
  const itemId = run.itemId;
  try {
    const scope = i_confirmScopeForRun({ dataDir, projectRoot, run });
    if (scope == null) {
      return { status: 'skipped', commits: [], reason: '无法归因补交（非 git 仓库 / 缺少预留快照 / 状态不可读）；请人工在终端提交' };
    }
    f_ensureLedgerIgnore(dataDir);
    const itemDir = i_resolveItemDir(dataDir, itemId).dir;
    const title = i_readStatus(itemDir).title || itemId;
    // BUG-20260914-021：与 autoCommitForRun 同口径——描述完整保留标题，不截断。
    const desc = String(title);
    const repoTop = f_gitOk(projectRoot, ['rev-parse', '--show-toplevel'], '定位仓库根').trim();
    const boardPref = path.relative(repoTop, dataDir) + '/';
    const legacyBoardPref = path.relative(repoTop, path.join(repoTop, i_LEGACY_DATA_REL_DIR)) + '/';
    const isDoc = (p) => p.startsWith(boardPref) || p.startsWith(legacyBoardPref);
    const includeSet = new Set((Array.isArray(include) ? include : []).filter(Boolean));
    const docPaths = [];
    const fixPaths = [];
    for (const f of scope.attributed) (isDoc(f.path) ? docPaths : fixPaths).push(f.path);
    for (const p of includeSet) {
      if (!scope.uncertain.some((x) => x.path === p)) continue; // 现场已变（如已入库）：忽略
      (isDoc(p) ? docPaths : fixPaths).push(p);
    }
    let i_plan = [
      ['doc', docPaths, f_commitSubjectOf('doc', desc, itemId)],
      ['fix', fixPaths, f_commitSubjectOf('fix', '人工确认补交', itemId)],
    ].filter(([, paths]) => paths.length);
    if (!i_plan.length) {
      return { status: 'skipped', commits: [], excluded: scope.excluded, reason: '无可归因待补交路径（可能已全部入库）' };
    }
    const commits = [];
    for (const [kind, paths, subject] of i_plan) {
      const err0 = i_validateCommitSubject(subject, itemId);
      if (err0) throw new i_AtbError(`${kind} 组补交消息不合规：${err0}`);
      const c = i_commitPaths(projectRoot, paths, subject);
      commits.push(c);
    }
    f_writeAutoCommitLedger(dataDir, {
      run, itemId, title, commits, excluded: scope.excluded, pendingManual: [], heldGroups: null,
      summaryNote: summaryNote || '人工确认补交（确认归属后授权整文件提交；按显式归属范围）',
    });
    return { status: 'committed', commits, excluded: scope.excluded, reason: null };
  } catch (e) {
    const errorFull = String(e && e.message ? e.message : e);
    return { status: 'failed', commits: [], reason: errorFull.slice(0, 200), errorFull: errorFull.slice(0, 4000) };
  }
}



// 正向：条目 → 全部提交。账本（经核验）与 git 历史（消息含单号）合并去重，按时间升序。
export function i_itemCommitLog(dataDir, projectRoot, itemId) {
  const byHash = new Map();
  const rec = i_committedItemIndex(dataDir).get(itemId);
  if (rec) {
    for (const h of rec.commits || []) byHash.set(h, { hash: h, subject: '', via: 'ledger' });
  }
  if (f_isGitRepo(projectRoot)) {
    const r = f_gitRaw(projectRoot, ['log', '--format=%H%x09%s']);
    if (r.status === 0) {
      for (const line of String(r.stdout || '').split('\n')) {
        if (!line.includes(itemId)) continue;
        const [h, ...rest] = line.split('\t');
        const subject = rest.join('\t');
        if (h && !byHash.has(h)) byHash.set(h, { hash: h, subject, via: 'git' });
        else if (h && byHash.has(h)) byHash.get(h).subject = subject;
      }
    }
  }
  return [...byHash.values()];
}

// REQ-20261110-002 条目提交触及的文件（只读）：提交消息（主题或正文）含单号的每个提交，经
// diff-tree 列出变更文件（仓库根相对路径），去重后排序返回。人工确认提交时的测试复验据此找出
// 「本单涉及用例」。单号在本地按消息全文比对（不用 log --grep：口径与「git 历史已含该单号」的
// 幂等判定同源）；只读查询统一带 --no-optional-locks 前缀（f_gitRaw）。非 git / git 命令失败
// 一律返回空集合，不抛错（调用方最多退化为「无涉及用例、跳过测试」，不阻断确认）。
// 合并提交 diff-tree 缺省无路径输出（组合差异为空）→ 不贡献文件。
export function i_itemTouchedPaths(projectRoot, itemId) {
  const id = String(itemId || '');
  if (!id || !f_isGitRepo(projectRoot)) return [];
  // 记录分隔：\x01 打头一条提交（哈希 \0 消息全文）——两个分隔符都不会出现在哈希与消息里
  const log = f_gitRaw(projectRoot, ['log', '--format=%x01%H%x00%B']);
  if (log.status !== 0) return [];
  const paths = new Set();
  for (const record of String(log.stdout || '').split('\x01').slice(1)) {
    const at = record.indexOf('\0');
    if (at <= 0 || !record.slice(at + 1).includes(id)) continue;
    const tree = f_gitRaw(projectRoot, ['diff-tree', '--no-commit-id', '--name-only', '-r', record.slice(0, at)]);
    if (tree.status !== 0) continue;
    for (const p of String(tree.stdout || '').split('\n')) if (p) paths.add(p);
  }
  return [...paths].sort();
}

// 反向：commit（hash 或消息文本）→ 条目。提取消息中的 REQ-/BUG- 单号并核验条目存在。
export function i_itemOfCommit(dataDir, projectRoot, hashOrText) {
  let text = String(hashOrText || '').trim();
  if (/^[0-9a-f]{7,40}$/i.test(text) && f_isGitRepo(projectRoot)) {
    const r = f_gitRaw(projectRoot, ['show', '-s', '--format=%B', text]);
    if (r.status !== 0) return null;
    text = String(r.stdout || '');
  }
  const ids = text.match(/(?:REQ|BUG)-\d{8}-\d{3,}/g) || [];
  for (const id of [...new Set(ids)]) {
    try {
      const st = i_readStatus(i_resolveItemDir(dataDir, id).dir);
      return { itemId: id, title: st.title };
    } catch {
      continue; // 编号不在本看板（条目已删或外部引用）：跳过继续找下一个
    }
  }
  return null;
}

// 批量版正向索引（REQ-20260911-010 已完成列表提交状态徽标的数据源，itemCommitLog 的
// 一次 git log 服务全部条目版本）：账本（committedItemIndex，含自动提交记录）∪ git 历史
// （消息含单号即关联）合并去重。一个 commit 消息含多个单号时自然关联多条目（一个 commit
// 可以关联多个单号）；一个单号可关联多个 commit（自动提交 doc/test/业务分组）。
// 非 git 项目退化为仅账本聚合。返回 Map<itemId, { itemId, commits, lastCommittedAt }>。
// BUG-20261219-013：原同步版（每次请求全量 spawnSync git log）已由下方异步缓存版整体取代
// 并删除——它挂在「已完成 / 已合入」档 2 秒轮询链上，仓库大时单次秒级 CPU 占满事件循环，
// git 子进程挂起时按 60 秒超时冻结整个服务。

// 异步缓存版（/api/commit/item-status 轮询链唯一通道，server.mjs handler await 调用）。
// 相对被删除的同步版四点不同：
//   ① git 扫描走异步子进程（f_gitAsync 同源通道），挂起 / 超时只影响本请求，失败降级为仅
//      账本聚合并在 perf.log 留痕（kind:"degrade"）；
//   ② git log 扫描结果进程内缓存，按 HEAD（rev-parse HEAD，毫秒级，远轻于全量 log）变化失效
//      + 固定有效期兜底——缓存命中路径零 git log；HEAD 未出生（空仓库）同样命中缓存不再重试；
//      有效期只兜 rev-parse 检测不到的罕见形态（徽标为参考信息，秒级~分钟级延迟可接受）；
//   ③ 同一仓库的并发重建合并为一次扫描（在途 Promise 去重），异步化后接口可并发不再放大扫描量；
//   ④ BUG-20261220-019：后台轮询请求（handler 按 poll=1 查询参数识别）的失效重建带限频预算
//      （ITEM_COMMIT_SCAN_POLL_BUDGET_MS）——真实仓库单次全量扫描秒级，「每两拍轮询之间都有
//      新提交」时按 HEAD 失效逐拍全量重扫会把开销放大到每拍秒级；预算期内后台请求直接复用
//      既有索引（徽标延迟秒级~分钟级，口径同②）。用户主动请求（切档立即拉取 / 重试 / 详情
//      展开，不带 poll=1）不受预算约束，失效即时重建。
// 响应口径不变：账本（committedItemIndex，每次请求现读现合并）∪ git 历史合并去重；
// 返回 Map<itemId, { itemId, commits, lastCommittedAt }>。
const f_itemCommitScanCache = new Map(); // projectRoot → { head, builtAt, byItem }
const f_itemCommitScanInflight = new Map(); // projectRoot → Promise<byItem>（在途重建去重）
const ITEM_COMMIT_SCAN_TTL_MS = 60_000;
const ITEM_COMMIT_SCAN_POLL_BUDGET_MS = 15_000;

// 私有：git 历史扫描（缓存命中零 git log；未命中在途去重后异步重建）。失败不缓存——
// 下次请求重试，避免把「降级空索引」钉死一个有效期。opts.background 标记后台轮询请求，
// 失效重建受限频预算约束（见上④）；用户主动请求缺省即时重建。
async function f_itemCommitGitScanAsync(projectRoot, opts = {}) {
  const background = opts.background === true;
  const headR = f_gitRaw(projectRoot, ['rev-parse', 'HEAD']);
  const head = headR.status === 0 ? String(headR.stdout || '').trim() : null;
  const cached = f_itemCommitScanCache.get(projectRoot);
  if (cached && cached.head === head && Date.now() - cached.builtAt < ITEM_COMMIT_SCAN_TTL_MS) {
    return cached.byItem;
  }
  const inflight = f_itemCommitScanInflight.get(projectRoot);
  if (inflight) return inflight;
  // 轮询预算（上④）：后台请求在预算期内遇到失效时不重扫，复用既有索引（builtAt 由
  // 下方重建成功时刷新——预算因此天然限频：重建后至少间隔一个预算期才可能再次重扫）。
  if (background && cached && Date.now() - cached.builtAt < ITEM_COMMIT_SCAN_POLL_BUDGET_MS) {
    return cached.byItem;
  }
  const build = (async () => {
    const byItem = new Map();
    if (head !== null) {
      const r = await f_gitAsync(projectRoot, ['log', '--format=%H%x09%cI%x09%s'], { injectLocks: false });
      if (r.status === 0 && !r.signal && !r.error) {
        for (const line of String(r.stdout || '').split('\n')) {
          const [hash, at, ...rest] = line.split('\t');
          if (!hash) continue;
          const subject = rest.join('\t');
          const ids = subject.match(/(?:REQ|BUG)-\d{8}-\d{3,}/g) || [];
          for (const id of new Set(ids)) {
            const rec = byItem.get(id) || { itemId: id, commits: [], lastCommittedAt: null };
            if (!rec.commits.includes(hash)) rec.commits.push(hash);
            if (at && String(at) > String(rec.lastCommittedAt || '')) rec.lastCommittedAt = at;
            byItem.set(id, rec);
          }
        }
        f_itemCommitScanCache.set(projectRoot, { head, builtAt: Date.now(), byItem });
      } else {
        i_noteQueryDegradation(
          'git log --format=%H%x09%cI%x09%s',
          r.signal ? `被信号 ${r.signal} 终止（超时或被杀），降级为仅账本聚合`
            : (r.error ? `启动失败：${r.error.message}，降级为仅账本聚合` : `退出码 ${r.status}，降级为仅账本聚合`),
        );
      }
    } else {
      // HEAD 未出生（空仓库或非 git 目录）：空索引同样进缓存，后续轮询不再反复探测
      f_itemCommitScanCache.set(projectRoot, { head, builtAt: Date.now(), byItem });
    }
    return byItem;
  })();
  f_itemCommitScanInflight.set(projectRoot, build);
  build.finally(() => f_itemCommitScanInflight.delete(projectRoot));
  return build;
}

// 包内接口：itemCommitStatusIndex 的异步缓存版（server.mjs 轮询 handler await 调用，
// BUG-20261219-013 起为 /api/commit/item-status 唯一数据通道）。opts.background 标记
// 后台轮询请求（BUG-20261220-019，handler 按 poll=1 查询参数识别），失效重建受限频
// 预算约束；缺省（用户主动请求）即时重建。
export async function i_itemCommitStatusIndexAsync(dataDir, projectRoot, opts = {}) {
  const byItem = new Map();
  const merge = (itemId, hash, at) => {
    const rec = byItem.get(itemId) || { itemId, commits: [], lastCommittedAt: null };
    if (hash && !rec.commits.includes(hash)) rec.commits.push(hash);
    if (at && String(at) > String(rec.lastCommittedAt || '')) rec.lastCommittedAt = at;
    byItem.set(itemId, rec);
  };
  for (const rec of i_committedItemIndex(dataDir).values()) {
    for (const h of rec.commits || []) merge(rec.itemId, h, rec.lastCommittedAt);
  }
  const scan = await f_itemCommitGitScanAsync(projectRoot, opts);
  for (const rec of scan.values()) {
    for (const h of rec.commits) merge(rec.itemId, h, rec.lastCommittedAt);
  }
  return byItem;
}

// 主题归属单号提取（BUG-20260926-003 归因证据 b）：提交规范「类型: 描述 单号」把归属单号
// 放在主题末尾，正文（含括号补充说明）里的单号多为引用而非归属。取「括号外最后一个单号」
// 作为归属候选：既覆盖规范主题（末尾单号），也兼容条目标题自带括号引用的收口提交
// （「doc: 标题 REQ-A（引用 REQ-B）」归属 REQ-A 而非 REQ-B）。无候选返回 null。
// 注意：与 itemCommitStatusIndex 的宽口径「主题含单号即关联」（看板徽标 / 候选发现用）不同，
// 本函数是归因证据，供发布隔离一键加入判定真实归属。
function f_subjectAttributionItemId(subject) {
  const outside = String(subject || '').replace(/（[^（）]*）|\([^()]*\)/g, ' ');
  const ids = outside.match(/(?:REQ|BUG)-\d{8}-\d{3,}/g) || [];
  return ids.length ? ids[ids.length - 1] : null;
}

// REQ-20260927-002 条目 → 提交三口径索引（版本计划「选择条目和提交」面板整组自动关联的
// 数据源，纯只读）：单次 git log 扫描 + 收口账本（committedItemIndex）聚合，返回
// Map<itemId, { auto: [{ hash, subject, source }], broad: [{ hash, subject }] }>：
//   - auto（自动关联集）= 账本核验提交（source 'ledger'，强证据，同 hash 既有归属标注被
//     升级为 ledger）∪ 主题末尾单号严格归属提交（subjectAttributionItemId 命中，source
//     'attribution'）；
//   - broad（宽口径命中）= 主题任意位置含单号、但未进自动集的提交（如大杂烩批量提交对
//     中段单号只算宽口径关联，不自动归属——与 subjectAttributionItemId 归因口径一致）；
//   - 排序：两类均按 git 历史位置旧→新；账本登记但历史缺失的 hash 稳定排末尾（主题留空）。
// 与 itemCommitStatusIndex（看板「已提交」徽标宽口径同源）相互独立，不改动其既有语义。
export function i_autoAssociationIndex(dataDir, projectRoot) {
  const byItem = new Map();
  const recOf = (itemId) => {
    let r = byItem.get(itemId);
    if (!r) { r = { auto: [], broad: [] }; byItem.set(itemId, r); }
    return r;
  };
  // 1) git 历史：单次 log 拿全量（hash → 位置与主题），log 为新→旧，反转为旧→新
  const gitCommits = [];
  if (f_isGitRepo(projectRoot)) {
    const r = f_gitRaw(projectRoot, ['log', '--format=%H%x09%s']);
    if (r.status === 0) {
      for (const line of String(r.stdout || '').split('\n')) {
        const [hash, ...rest] = line.split('\t');
        if (!hash) continue;
        gitCommits.push({ hash, subject: rest.join('\t') });
      }
      gitCommits.reverse();
    }
  }
  const pos = new Map(gitCommits.map((c, i) => [c.hash, i]));
  const subjectOf = new Map(gitCommits.map((c) => [c.hash, c.subject]));
  for (const c of gitCommits) {
    const ids = c.subject.match(/(?:REQ|BUG)-\d{8}-\d{3,}/g) || [];
    if (!ids.length) continue;
    const attr = f_subjectAttributionItemId(c.subject);
    for (const id of new Set(ids)) {
      const r = recOf(id);
      if (id === attr) {
        if (!r.auto.some((x) => x.hash === c.hash)) r.auto.push({ hash: c.hash, subject: c.subject, source: 'attribution' });
      } else if (!r.broad.some((x) => x.hash === c.hash)) {
        r.broad.push({ hash: c.hash, subject: c.subject });
      }
    }
  }
  // 2) 收口账本 → 自动关联（账本核验为强证据：覆盖 attribution 标注；宽口径中的同 hash
  //    移入自动集；历史缺失的 hash 先追加，排序步骤统一收口到末尾）
  for (const lr of i_committedItemIndex(dataDir).values()) {
    const r = recOf(lr.itemId);
    for (const h of lr.commits || []) {
      const hash = String(h || '').toLowerCase();
      if (!hash) continue;
      r.broad = r.broad.filter((x) => x.hash !== hash);
      const hit = r.auto.find((x) => x.hash === hash);
      if (hit) { hit.source = 'ledger'; continue; }
      r.auto.push({ hash, subject: subjectOf.get(hash) || '', source: 'ledger' });
    }
  }
  // 3) 排序：auto / broad 均按 git 历史位置旧→新（Array#sort 稳定）；无位置的提交排末尾
  const orderKey = (x) => (pos.has(x.hash) ? pos.get(x.hash) : Number.MAX_SAFE_INTEGER);
  for (const r of byItem.values()) {
    r.auto.sort((a, b) => orderKey(a) - orderKey(b));
    r.broad.sort((a, b) => orderKey(a) - orderKey(b));
  }
  return byItem;
}

// REQ-20261210-003 发布候选「已合入」判定（只读）：条目关联提交（自动关联集 = 合回账本
// phase=committed 核验 ∪ 主题末尾单号归属，与 REQ-20261210-002 已合入徽标同源，不另造口径）
// 核对其已包含在 dev 分支历史中——全部包含才算已合入；无关联提交（自动集为空）视为未合入。
// BUG-20261219-009 起批量判定：一次 git rev-list refs/heads/dev 取得 dev 可达提交集合后在内存
// 比对（判定只需要「哪些提交在 dev 上」这个集合），Git 查询次数从逐提交一次收敛为常数 1 次，
// 不再随关联提交数线性增长、不再以同步子进程阻塞看板请求。rev-list 命令失败视为全部未合入
// （安全侧不静默放行，与原逐提交 merge-base 失败口径一致；build-publish 条目包含性核验同口径）。
// 返回 Map<itemId, boolean>（未出现在索引里的条目按未合入处理，读取方 get() === true 才算已合入）。
// 可选项 { assoc, devSet } 供同一次请求内多版本共用已算好的关联索引与可达集合（release-stability
// 的项目级判定上下文传入），避免同一请求内重复执行 Git 查询。
export function i_itemMergedIntoDev(dataDir, projectRoot, { assoc, devSet } = {}) {
  const index = assoc || i_autoAssociationIndex(dataDir, projectRoot);
  const set = devSet !== undefined ? devSet : f_devReachableSet(projectRoot);
  const merged = new Map();
  for (const [itemId, rec] of index) {
    const hashes = (rec.auto || []).map((x) => x.hash).filter(Boolean);
    merged.set(itemId, hashes.length > 0 && hashes.every((h) => f_commitReachableFromDev(h, set)));
  }
  return merged;
}

// 私有：一次 rev-list 取 refs/heads/dev 可达提交集合（BUG-20261219-009 批量判定）；
// 命令失败返回 null（调用方按全部不可达处理，安全侧）。
function f_devReachableSet(projectRoot) {
  const r = f_gitRaw(projectRoot, ['rev-list', `refs/heads/${i_DEV_BRANCH}`]);
  if (r.status !== 0) return null;
  const set = new Set();
  for (const line of String(r.stdout || '').split('\n')) {
    const h = line.trim().toLowerCase();
    if (/^[0-9a-f]{40}$/.test(h)) set.add(h);
  }
  return set;
}

// 私有：commit 是否可从 refs/heads/dev 可达——在批量取得的可达集合里比对（BUG-20261219-009
// 起不再逐提交起 merge-base 子进程）；集合缺失（rev-list 失败）或 hash 非法一律不可达。
function f_commitReachableFromDev(hash, devSet) {
  const h = String(hash || '').trim().toLowerCase();
  if (!/^[0-9a-f]{4,40}$/.test(h) || !devSet) return false;
  return devSet.has(h);
}

// 提交变更路径的条目归属（BUG-20260926-003 归因证据 c）：diff-tree 列出该提交变更文件，
// 统计命中看板条目目录（<板根>/data/requirements|bugs/<单号>/…，兼容旧布局前缀）的单号集合。
// 变更同时触及多个条目目录 = 真实混合提交（安全保护依据，优先于账本 / 主题证据）；
// 仅触及单一条目目录时作为账本 / 主题证据缺失时的兜底归属。非 git / 非法 hash / 异常返回
// 空集合，不阻塞归因链其余证据；合并提交 diff-tree 缺省无路径输出（组合差异为空）→ 视为无路径证据。

