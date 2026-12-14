// REQ-20260913-001 构建模块 Git 执行层（build-git）—— server.mjs 使用，git 一律经 lite-child_process 门面
//（默认原样本机 spawnSync，测试可 mock 后由 lite-cmd-git 命令集接管）。
// 只提供 design.md 落定的六类操作：分支列表（只读）、分支提交记录（只读）、同步远端
//（受限写：BUG-20260914-011 起 = fetch --all --prune 后推送除主分支外的本地开发分支，
// 使本地与远端记录一致；主分支归发布模块，不在此推送）、推送分支 push（受限写，首推建立
// 上游）、合并入主分支（受限写：临时工作树隔离执行 + 逐条目 --no-ff 合并 + 冲突即 abort，
// 不触碰当前工作树）。除此外不提供任何 git 写操作（无 pull / rebase / 删分支 / 改历史 / --force）。
// REQ-20260916-005：主分支统一解析（优先 main，本地仅 master 时回退 master）——同步跳过
// 名单与合并目标均按解析结果取用。

import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import crypto from 'node:crypto';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import { i_AtbError } from './core.mjs';
import { i_DEV_BRANCH, i_resolveMainBranch } from './git-flow.mjs';
import { i_docLangsOf, i_customDocsOf } from './publish-flow.mjs';
import { i_scanLocalDeps, i_localDepsMessage } from './build-local-deps.mjs';

const GIT_TIMEOUT_MS = 120_000;
// 临时工作树根：优先系统临时目录；不可用（或挂载不允许执行 git）时回退项目内 .git/atb-tmp
function f_realTmpdir() {
  try {
    const p = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-wt-probe-'));
    fs.rmSync(p, { recursive: true, force: true });
    return os.tmpdir();
  } catch {
    return '.git/atb-tmp';
  }
}
// ref 名校验：防参数注入（不以 - 开头；仅安全字符；不含 .. ；无空白与 git 非法字符）
const REF_RE = /^[A-Za-z0-9][A-Za-z0-9._\/-]*$/;

function f_gitRaw(root, args, timeout = GIT_TIMEOUT_MS) {
  return liteChildProcess.spawnSync('git', args, { cwd: root, encoding: 'utf8', timeout });
}

function f_gitOk(root, args, label) {
  const r = f_gitRaw(root, args);
  if (r.status !== 0) {
    const detail = String(r.stderr || r.stdout || '').split('\n').filter(Boolean).slice(0, 4).join('；');
    throw new i_AtbError(`${label || `git ${args[0]}`}失败${detail ? `：${detail}` : ''}`.slice(0, 400));
  }
  return String(r.stdout || '');
}

export function i_isGitRepo(root) {
  const r = f_gitRaw(root, ['rev-parse', '--is-inside-work-tree']);
  return r.status === 0 && String(r.stdout).trim() === 'true';
}

function f_assertRefName(branch) {
  const name = String(branch || '').trim();
  if (!name || !REF_RE.test(name) || name.includes('..') || name.endsWith('.lock') || name.includes('//')) {
    throw new i_AtbError(`分支名不合法：${branch || '（空）'}`);
  }
  return name;
}

// 只读：当前分支 + 本地分支 + 远端分支（origin/xxx 短名；排除 origin/HEAD 指针）+ 已配置远端名。
// BUG-20260914-006：remotes（git remote，本地配置读、非网络）供前端区分
// 「未配置远端」/「已配置但本地无跟踪引用」/「同步成功后仍为空 = 远端仓库为空」三种空态。
// REQ-20260916-005：mainBranch = 主分支解析结果（优先 main，本地仅有 master 时回退
// master，两者皆无为 null）——前端 main 缺失提示与主分支行推送豁免以此为准。
export function i_listBranches(root) {
  if (!i_isGitRepo(root)) return { isRepo: false, current: null, local: [], remote: [], remotes: [], mainBranch: null };
  const current = String(f_gitRaw(root, ['branch', '--show-current']).stdout || '').trim() || null;
  const local = String(f_gitRaw(root, ['branch', '--format=%(refname:short)']).stdout || '')
    .split('\n').map((s) => s.trim()).filter(Boolean);
  const remote = String(f_gitRaw(root, ['branch', '-r', '--format=%(refname:short)']).stdout || '')
    .split('\n').map((s) => s.trim())
    .filter((s) => s && !s.endsWith('/HEAD'));
  return { isRepo: true, current, local, remote, remotes: f_remoteNames(root), mainBranch: i_resolveMainBranch(root) };
}

// 只读：指定分支提交记录（分页，新→旧）。BUG-20260914-009：放开原「默认 50 / 上限 200 且无翻页」
// 截断——limit 缺省 50、归一 clamp [1,500]；offset 缺省 0、负数归 0（git log -n + --skip 偏移）；
// 附 rev-list --count 总数 total，响应 { branch, commits, total, limit, offset }，
// offset ≥ total 时返回空页（前端按 total 计算页码不会请求，接口层保持宽容不报错）。
// REQ-20260920-001：每条 commit 附 parents（%P 父提交 hash 数组，根提交为 []）——前端拓扑图
// 连线以真实父子关系为据，不得从主题文本 / 行序推测。
// REQ-20260921-002：每条 commit 附 tags（指向该提交的标签名数组；无标签为 []）——提交树
// tag 标签与「message / 分支名 / tag」搜索以此为准。
// BUG-20260921-006：dev 单支口径——浏览 dev 只显示 dev 可达提交（等价 git log dev），
// 不再混入 main 独有提交（含「合并入 main」产生的版本合并提交），也不附并集专属字段。
// BUG-20260921-008：main（含 master 回退）也改回单支口径——回退 BUG-20260920-002 为主分支
// 引入的 main∪dev 双支并集（dualBranchScope / branchUnionLog 随之移除），所有分支一律
// 单支可达集合，响应不再附 heads / mergeBase / side；已并入 main 的 dev 提交经合并提交
// 自然可达，仍会出现在 main 视图。
export function i_branchLog(root, branch, { limit = 50, offset = 0 } = {}) {
  const ref = f_assertRefName(branch);
  if (!i_isGitRepo(root)) throw new i_AtbError('项目不是 git 仓库，无法读取提交记录');
  const n = Math.max(1, Math.min(500, Math.floor(Number(limit) || 50)));
  const skip = Math.max(0, Math.floor(Number(offset) || 0));
  f_gitOk(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${ref}`], '分支不存在');
  const total = Number(f_gitOk(root, ['rev-list', '--count', ref], '统计提交总数').trim()) || 0;
  const out = f_gitOk(root, ['log', ref, '-n', String(n), '--skip', String(skip), '--format=%H%x09%h%x09%an%x09%aI%x09%P%x09%s'], '读取提交记录');
  const tagMap = f_readCommitTags(root);
  const commits = [];
  for (const line of out.split('\n')) {
    if (!line.trim()) continue;
    const row = f_parseLogLine(line);
    commits.push({ ...row, tags: tagMap.get(row.hash) || [] });
  }
  return { branch: ref, commits, total, limit: n, offset: skip };
}

// REQ-20260921-002：log --format 行解析（%H %h %an %aI %P %s，制表符分隔；subject 含余下制表符）。
function f_parseLogLine(line) {
  const [hash, short, author, date, parentsRaw, ...rest] = line.split('\t');
  return { hash, short, author, date, parents: parentsRaw ? parentsRaw.split(' ') : [], subject: rest.join('\t') };
}

// REQ-20260921-002：commit → 标签名数组映射（一次 for-each-ref 只读；annotated tag 以解引用
// %(*objectname) 取实际 commit，lightweight tag 的 objectname 即 commit hash）。
function f_readCommitTags(root) {
  const out = f_gitOk(root, ['for-each-ref', 'refs/tags',
    '--format=%(refname:short)%09%(objectname)%09%(*objectname)'], '读取标签');
  const map = new Map();
  for (const line of out.split('\n')) {
    if (!line.trim()) continue;
    const [name, obj, deref] = line.split('\t');
    const hash = String(deref || obj || '').trim();
    if (!name || !/^[0-9a-f]{7,40}$/i.test(hash)) continue;
    if (!map.has(hash)) map.set(hash, []);
    map.get(hash).push(name.trim());
  }
  return map;
}

// 只读：指定分支提交记录关键词搜索，双模式（REQ-20260914-002 搜索能力，REQ-20260921-002 升级）。
// 匹配字段（大小写不敏感固定子串，非正则）：提交说明 subject / 作者 author / 短 hash / 完整 hash
// / 标签名 tags（REQ-20260921-002）/ 分支名（选中分支名命中 ⇒ 数据集全部提交）。关键词不进
// git 参数（无注入面），一次读全量提交元数据在 Node 侧匹配。
// BUG-20260921-008：随 main 单支口径回退 BUG-20260920-002 的双支并集搜索语义——数据集恒为
// 所选分支单支可达集合（等价 git log <branch>），不再按双支 heads 名命中 side，响应不附
// heads / mergeBase / side（BUG-20260920-002 引入、BUG-20260921-006 起 dev 侧已无）。
// - mode=filter（默认）：保留集 = 匹配 ∪ 祖先闭包（沿 parents 回溯到根），在保留集上分页；
//   响应 { branch, query, mode, commits, total=保留集数, matchedTotal=匹配数, allTotal=全量数,
//   limit, offset }——泳道连通不断线。
// - mode=highlight：数据集与默认分页一致（不过滤），附全量命中清单 matchedHashes（数据集顺序）
//   与 matchedTotal，前端渲染后高亮定位；total 为全量数（分页条口径不变）。
// q 空白（trim 后空）走 branchLog 默认分页；mode 非法值归一为 filter。校验口径与 branchLog
// 一致（assertRefName / 非仓库 / refs/heads/<ref> 存在性），纯只读。
export function i_branchSearchLog(root, branch, { q, mode = 'filter', limit = 50, offset = 0 } = {}) {
  const ref = f_assertRefName(branch);
  if (!i_isGitRepo(root)) throw new i_AtbError('项目不是 git 仓库，无法读取提交记录');
  const kw = String(q || '').trim().slice(0, 200);
  if (!kw) return i_branchLog(root, ref, { limit, offset });
  const n = Math.max(1, Math.min(500, Math.floor(Number(limit) || 50)));
  const skip = Math.max(0, Math.floor(Number(offset) || 0));
  f_gitOk(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${ref}`], '分支不存在');
  // 全量读取（含 parents / tags），匹配与闭包在 Node 侧完成
  const tagMap = f_readCommitTags(root);
  const out = f_gitOk(root, ['log', ref, '--format=%H%x09%h%x09%an%x09%aI%x09%P%x09%s'], '搜索提交记录');
  const all = [];
  for (const line of out.split('\n')) {
    if (!line.trim()) continue;
    const row = f_parseLogLine(line);
    all.push({ ...row, tags: tagMap.get(row.hash) || [] });
  }
  // 匹配集（六字段 + 选中分支名语义）
  const lower = kw.toLowerCase();
  const branchHit = ref.toLowerCase().includes(lower);
  const matched = all.filter((c) => {
    if (branchHit) return true;
    return c.subject.toLowerCase().includes(lower)
      || c.author.toLowerCase().includes(lower)
      || c.short.toLowerCase().includes(lower)
      || c.hash.toLowerCase().includes(lower)
      || (c.tags || []).some((tg) => tg.toLowerCase().includes(lower));
  });
  const matchedHashes = matched.map((c) => c.hash);
  const modeN = mode === 'highlight' ? 'highlight' : 'filter';
  const payload = {
    branch: ref,
    query: kw,
    mode: modeN,
    matchedTotal: matchedHashes.length,
    allTotal: all.length,
    limit: n,
    offset: skip,
  };
  if (modeN === 'highlight') {
    payload.commits = all.slice(skip, skip + n);
    payload.total = all.length;
    payload.matchedHashes = matchedHashes;
    return payload;
  }
  // filter：保留集 = 匹配 ∪ 祖先闭包（沿全量 parents，含不在匹配集内的中间提交）
  const byHash = new Map(all.map((c) => [c.hash, c]));
  const kept = new Set(matchedHashes);
  const stack = [...matchedHashes];
  while (stack.length) {
    const cur = byHash.get(stack.pop());
    if (!cur) continue;
    for (const p of cur.parents) {
      if (!kept.has(p)) { kept.add(p); stack.push(p); }
    }
  }
  const keptList = all.filter((c) => kept.has(c.hash));
  payload.commits = keptList.slice(skip, skip + n);
  payload.total = keptList.length;
  return payload;
}

// （BUG-20260920-002 引入的 main∪dev 双支并集读取——dualBranchScope / branchUnionLog
//  ——已随 BUG-20260921-008「main 单支口径」整段移除：所有分支一律单支可达集合。）

// 受限写：同步远端（fetch --all --prune；附带清理失效远端分支引用——design.md 落定口径）。
function f_fetchRemote(root) {
  if (!i_isGitRepo(root)) throw new i_AtbError('项目不是 git 仓库：请先初始化 git（可经 atb init），再同步远端');
  const r = f_gitRaw(root, ['fetch', '--all', '--prune']);
  const output = String(r.stderr || r.stdout || '').trim();
  if (r.status !== 0) throw new i_AtbError(`同步远端失败：${output.split('\n').filter(Boolean).slice(0, 4).join('；')}`.slice(0, 400));
  return { ok: true, output: output.slice(0, 800) };
}

// 受限写：与远端同步（BUG-20260914-011 design.md 落定口径）——先 fetch --all --prune（失败即
// 整体抛错，不进推送），再推送除主分支外的全部本地分支（主分支归发布模块管理，不在此推送；
// 未建上游的首推 -u 建立跟踪），使本地与远端记录一致。单分支推送失败不中断其他分支，逐条
// 收集结果（failed 含原因）；不用 --force、不强推——远端领先（非快进被拒）时该分支计入
// failed 并携带 git 原因，不自动改写本地历史。远端未显式指定时 origin 优先、否则取已配置
// 远端第一个（与分支行推送确认框默认一致）。
// REQ-20260916-005：受控推送跳过名单与主分支解析结果一致——本地仅有 master 的历史仓库
// 跳过 master（dev 等其余分支照常推送）；main 与 master 并存仍只跳 main（无回归）。
export function i_syncRemote(root, { remote } = {}) {
  f_fetchRemote(root); // 前置校验（非 git 仓库）+ fetch 失败整体报错口径复用
  const remotes = f_remoteNames(root);
  if (!remotes.length) throw new i_AtbError('尚未配置远端（git remote add origin <url>），无法与远端同步');
  const rm = String(remote || '').trim();
  const target = rm && remotes.includes(rm) ? rm : (remotes.includes('origin') ? 'origin' : remotes[0]);
  const mainBranch = i_resolveMainBranch(root);
  const pushed = [];
  const failed = [];
  const skipped = [];
  for (const branch of i_listBranches(root).local) {
    if (mainBranch && branch === mainBranch) { skipped.push(branch); continue; } // 主分支：发布模块受控推送
    try {
      pushed.push({ branch, ...i_pushBranch(root, { remote: target, branch }) });
    } catch (e) {
      failed.push({ branch, error: String(e && e.message ? e.message : e).slice(0, 300) });
    }
  }
  return { ok: failed.length === 0, remote: target, fetch: { ok: true }, pushed, failed, skipped };
}

function f_remoteNames(root) {
  return String(f_gitRaw(root, ['remote']).stdout || '').split('\n').map((s) => s.trim()).filter(Boolean);
}

// 本地分支是否已建立上游跟踪；返回 { remote, merge } 或 null。
function f_upstreamOf(root, branch) {
  const r = f_gitRaw(root, ['rev-parse', '--abbrev-ref', `${branch}@{upstream}`]);
  if (r.status !== 0) return null;
  const full = String(r.stdout || '').trim(); // 形如 origin/dev
  const i = full.indexOf('/');
  if (i <= 0) return null;
  return { remote: full.slice(0, i), merge: full.slice(i + 1) };
}

// 受限写：推送本地分支到远端。未建立上游跟踪的分支首推加 -u 建立跟踪（design.md 落定口径）。
export function i_pushBranch(root, { remote, branch } = {}) {
  if (!i_isGitRepo(root)) throw new i_AtbError('项目不是 git 仓库：请先初始化 git（可经 atb init），再推送分支');
  const ref = f_assertRefName(branch);
  const rm = String(remote || '').trim();
  if (!REF_RE.test(rm)) throw new i_AtbError(`远端名不合法：${rm || '（空）'}`);
  if (!f_remoteNames(root).includes(rm)) throw new i_AtbError(`远端 ${rm} 未配置（git remote add ${rm} <url>）`);
  f_gitOk(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${ref}`], '本地分支不存在');
  const hadUpstream = f_upstreamOf(root, ref);
  const args = hadUpstream && hadUpstream.remote === rm
    ? ['push', rm, ref]
    : ['push', '-u', rm, ref];
  const r = f_gitRaw(root, args);
  if (r.status !== 0) {
    const detail = String(r.stderr || r.stdout || '').split('\n').filter(Boolean).slice(0, 4).join('；');
    throw new i_AtbError(`推送 ${ref} 到 ${rm} 失败：${detail}`.slice(0, 400));
  }
  return { ok: true, setUpstream: !(hadUpstream && hadUpstream.remote === rm), remoteBranch: `${rm}/${ref}`, hadUpstream: !!hadUpstream };
}

// BUG-20260921-015：条目多提交口径——items[].commits（数组）为事实源，旧单提交形态
//（items[].commit）读取时兜底为 [commit]；隔离分析 / 合并重放 / 前置校验均按展开后的
// 提交集合工作（与 build-store.commitsOf 同语义，Git 层不依赖数据层）。
function f_commitsOf(it) {
  const arr = Array.isArray(it?.commits) && it.commits.length
    ? it.commits
    : (it?.commit ? [it.commit] : []);
  return [...new Set(arr.map((h) => String(h || '').trim().toLowerCase()).filter(Boolean))];
}

// 合并前置校验（只读，状态变更前由服务端调用）：非仓库 / 主分支缺失 / 提交缺失 / detached。
// 工作区不再要求干净：合并经临时工作树执行（见 mergeCommitsIntoMain），不触碰当前工作区。
// 返回当前分支（仅用于记录 baseBranch；合并本身不切分支）。
// REQ-20260916-005：合并目标按主分支解析结果取 main 或 master（本地仅 master 的历史
// 仓库以 master 为目标，不再报「main 分支不存在」）；两者皆无（如 dev-only 未补建）
// 时仍按 main 报缺失（与 build.js main 缺失提示口径一致）。
export function i_precheckMerge(root, items = []) {
  if (!i_isGitRepo(root)) throw new i_AtbError('项目不是 git 仓库：请先初始化 git（可经 atb init），再合并入 main');
  const baseBranch = String(f_gitRaw(root, ['branch', '--show-current']).stdout || '').trim();
  if (!baseBranch) throw new i_AtbError('当前处于 detached HEAD，无法自动合并；请先切到一个本地分支');
  f_gitOk(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${i_resolveMainBranch(root) || 'main'}`], 'main 分支不存在');
  for (const it of items) {
    for (const c of f_commitsOf(it)) {
      const r = f_gitRaw(root, ['rev-parse', '--verify', '--quiet', `${c}^{commit}`]);
      if (r.status !== 0) throw new i_AtbError(`提交不存在：${it.itemId} → ${c.slice(0, 12)}`);
    }
  }
  return baseBranch;
}

// BUG-20260921-015：把（条目 × 提交）展开为逐提交行，并按 Git 依赖顺序（祖先在前）排序，
// 供合并重放使用——补入的提交与原关联提交必须按真实父子顺序重放，乱序存储在同文件连续
// 变更场景会冲突。排序实现：rev-list --topo-order --reverse（新→旧反转即父先于子）从全部
// 所选提交出发、排除目标分支可达历史后过滤回所选集合；已在目标分支内的提交不在输出中
//（执行侧 isAncestorOf 幂等跳过），按输入顺序追加在末尾。rev-list 失败时回退输入顺序
//（保留旧行为，不因排序失败阻塞合并）。
function f_replayPairsOrdered(root, items, targetBranch) {
  const pairs = [];
  for (const it of items || []) {
    for (const c of f_commitsOf(it)) pairs.push({ itemId: String(it.itemId || ''), commit: c });
  }
  if (pairs.length < 2) return pairs;
  const unique = [...new Set(pairs.map((p) => p.commit))];
  let seq = [];
  try {
    const out = f_gitOk(root, ['rev-list', '--topo-order', '--reverse', `^${targetBranch}`, ...unique], '依赖排序');
    const inSet = new Set(unique);
    seq = out.split('\n').map((s) => s.trim().toLowerCase()).filter((h) => h && inSet.has(h));
  } catch { seq = []; } // rev-list 排序失败：置空走下方回退补齐，保留输入顺序不阻塞合并
  if (seq.length !== unique.length) {
    const seen = new Set(seq);
    seq = [...seq, ...unique.filter((h) => !seen.has(h))];
  }
  const rank = new Map(seq.map((h, i) => [h, i]));
  return pairs.map((p, i) => ({ ...p, i })).sort((a, b) => (rank.get(a.commit) ?? a.i) - (rank.get(b.commit) ?? b.i))
    .map(({ i, ...p }) => p);
}

// 受限写：把版本所选条目的 commit 逐条合并入主分支（--no-ff 保留合并语义，消息含版本与条目号）。
// 执行隔离（design.md 落定口径）：当前分支非主分支时，在 os.tmpdir() 建临时工作树检出台
// 主分支，逐条 merge 后移除——全程不切换、不触碰用户当前工作区（未提交改动保留、不被卷入，
// 脏工作区不阻塞）；单条失败即中止并 git merge --abort，已成功条目保持已合并（重试只补
// 未合并，幂等续传：已在主分支的提交再合并返回 Already up to date，结果仍为成功）。
// REQ-20260916-005：主分支名按解析结果取 main 或 master（回退 master 场景合并入 master）。


/* ---------- REQ-20260920-003 发布流程：dev 前置 / 隔离合并 / 主分支推送 / 官网读取 ---------- */

// 发布前置（人工确认口径）：当前工作目录必须在 dev——main、其他分支及 detached HEAD 一律
// 阻止合并与推送，提示自行切回 dev 后重试；不自动切分支，也不允许经隔离执行绕过该前置。
export function i_assertOnDev(root) {
  if (!i_isGitRepo(root)) throw new i_AtbError('项目不是 git 仓库：请先初始化 git（可经 atb init）');
  const current = String(f_gitRaw(root, ['branch', '--show-current']).stdout || '').trim();
  if (!current) {
    throw new i_AtbError('当前处于 detached HEAD：请自行切换回 dev 后重试（发布前置：工作目录必须在 dev 分支）');
  }
  if (current !== i_DEV_BRANCH) {
    throw new i_AtbError(`当前分支是 ${current}，不在 dev：请自行切换回 dev 后重试（不自动切分支，也不能绕过该前置）`);
  }
  return current;
}

// 只读：commit 是否为 ref 的祖先（merge-base --is-ancestor）。
function f_isAncestorOf(root, commit, ref) {
  const h = String(commit || '').trim().toLowerCase();
  if (!/^[0-9a-f]{4,40}$/.test(h)) return false;
  return f_gitRaw(root, ['merge-base', '--is-ancestor', h, String(ref || 'HEAD')]).status === 0;
}

// 只读影响分析（合并前展示）：对每个所选提交列出「目标分支可达之外、又不属于所选集合」的
// 祖先提交（普通 merge 会把它们一并带入；隔离合并不带入，若所选改动依赖其内容将在执行时
// 冲突阻止）。REQ-20260926-002：条目与提交是多对多关系——同一 commit 关联多个条目不再判
// 混合提交、不再阻断（blocked 随流程移除），shared 如实记录；执行侧 mergeIsolatedIntoMain
// 按提交 hash 去重，共享提交只 cherry-pick 一次，各关联条目展示一致的合入结果。
// BUG-20260921-015：所选集合 = 全部条目的全部提交（一条目多提交按提交 hash 去重展开，
// 不按条目去重）；perItem 按条目聚合其全部提交的未选祖先（hash 去重），commit 字段保留
// 首个提交（展示兼容）。
// REQ-20260927-004：未选祖先按变更文件静态分类——变更文件全部落在根第一层发布文档集合内
//（README / CHANGELOG / FEATURES / AGENTS / DESIGN 及语言变体、版本 v.customDocs 清单内
// 自定义文档随语言集展开）的提交判定为「发布文档提交」（intermediates 行附 docOnly=true，
// 并单列 docAncestors（按 hash 去重、附归属所选条目）供前端折叠行单独展示「随『文档合并』
// 步处理，不随挑选合并」）；混合变更不分类按现状展示。分类为只读展示：不改变合并执行集合、
// 拓扑排序、共享提交去重与冲突阻止行为；合并提交 / diff-tree 读取失败均按不分类处理（不阻塞）。
// langs / customDocs 由调用方传入版本记录字段（缺省语言集 cn,en、无自定义文档）。
export function i_analyzePublishIsolation(root, items = [], { langs, customDocs } = {}) {
  if (!i_isGitRepo(root)) throw new i_AtbError('项目不是 git 仓库，无法分析发布范围');
  const targetBranch = i_resolveMainBranch(root) || 'main';
  const selected = new Set(items.flatMap((it) => f_commitsOf(it)));
  const docNames = f_publishRootDocNames(langs, customDocs);
  const byCommit = new Map();
  for (const it of items) {
    for (const c of f_commitsOf(it)) {
      if (!byCommit.has(c)) byCommit.set(c, []);
      if (!byCommit.get(c).includes(it.itemId)) byCommit.get(c).push(it.itemId);
    }
  }
  const shared = [...byCommit.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([commit, itemIds]) => ({ commit, itemIds }));
  const perItem = items.map((it) => {
    const intermediates = [];
    const seen = new Set();
    for (const commit of f_commitsOf(it)) {
      try {
        // REQ-20260921-015：intermediates 附提交时间 %cI（date）；字段向后兼容（既有调用方不读）。
        // REQ-20260927-004：每行附 docOnly（发布文档提交分类，静态判定）。
        // BUG-20260930-006：--name-only 随同一 git log 一并带回各提交的变更文件——旧实现为
        // 每个未选祖先再起一个 git diff-tree 子进程，祖先多时（publish-plan 求值：内测页签等
        // 六步装配）git 进程数与耗时线性膨胀；分类口径不变（merge / 空提交两种取法下均无
        // 文件清单 → docOnly=false，与 diff-tree 不带 -m 的行为一致）。--no-renames 关闭
        // porcelain 默认 rename 折叠（遵守用户 diff.renames 配置会改变文件清单口径），
        // 重命名按删除 + 新增两路径展开，与 diff-tree（不带 -M）一致。
        const out = f_gitOk(root, ['log', `${targetBranch}..${commit}`, '--format=%H%x09%cI%x09%s', '--name-only', '--no-renames'], '读取范围提交');
        // 输出按提交分块：<hash>\t<date>\t<subject> 行后跟空行与逐行文件名（文件行不含原始
        // 制表符——git 对含特殊字符路径按 C 风格转义输出，元信息行可凭 40-64 位 hash + \t 识别）。
        const logged = [];
        let cur = null;
        for (const line of out.split('\n')) {
          const meta = /^([0-9a-f]{40,64})\t(.*)$/.exec(line);
          if (meta) {
            const rest = meta[2].split('\t');
            cur = { hash: meta[1], date: rest[0] || '', subject: rest.slice(1).join('\t'), files: [] };
            logged.push(cur);
          } else if (cur && line.trim()) {
            cur.files.push(line.trim());
          }
        }
        for (const c of logged) {
          if (selected.has(c.hash) || seen.has(c.hash)) continue;
          seen.add(c.hash);
          intermediates.push({ hash: c.hash, date: c.date, subject: c.subject, docOnly: f_isReleaseDocCommit(c.files, docNames) });
        }
      } catch (error) {
        console.error(`单条中间提交读取失败（不阻塞整体分析）：${error.message}`); // 该条 intermediates 记空，执行前 precheckMerge 兜底
      }
    }
    return { itemId: it.itemId, commit: f_commitsOf(it)[0] || String(it.commit || '').toLowerCase(), intermediates, count: intermediates.length };
  });
  // REQ-20260927-004：发布文档祖先单列（按 hash 去重、附归属所选条目），M 与源码祖先 X 分开计数
  const docMap = new Map();
  for (const it of perItem) {
    for (const i of it.intermediates) {
      if (!i.docOnly) continue;
      if (!docMap.has(i.hash)) docMap.set(i.hash, { hash: i.hash, subject: i.subject, itemIds: [] });
      const ids = docMap.get(i.hash).itemIds;
      if (!ids.includes(it.itemId)) ids.push(it.itemId);
    }
  }
  const docAncestors = [...docMap.values()];
  const notes = [];
  // REQ-20260926-002：共享提交不再阻断，notes 说明多对多关系下的执行语义（按 hash 去重、
  // 只执行一次、各关联条目结果一致），不静默。
  if (shared.length) {
    notes.push(`共享提交 ${shared.length} 处按提交 hash 去重，挑选合并只执行一次（${shared.map((s) => `${s.commit.slice(0, 12)} → ${s.itemIds.join('、')}`).join('；')}），各关联条目展示一致的合入结果`);
  }
  // REQ-20260927-004：notes 只统计源码祖先（X），发布文档提交（M）单独说明去向
  const totalInter = perItem.reduce((n, x) => n + x.intermediates.filter((i) => !i.docOnly).length, 0);
  if (totalInter) notes.push(`所选提交存在 ${totalInter} 个未选祖先提交：普通 merge 会一并带入 main，隔离合并不带入；若所选改动依赖这些内容，执行时将冲突阻止并说明原因`);
  if (docAncestors.length) notes.push(`另有 ${docAncestors.length} 个发布文档提交（仅触及根第一层发布文档）：不随挑选合并进入 main，随「文档合并」步处理`);
  return { targetBranch, perItem, shared, docAncestors, notes };
}

// REQ-20260927-004：根第一层发布文档文件名集合（发布文档提交分类依据）——
// README / CHANGELOG / FEATURES / AGENTS / DESIGN 五类 × 语言集展开（首语言 <KEY>.md、
// 其余 <KEY>_<lang>.md）+ v.customDocs 清单内自定义文档同构展开（归一复用 publish-flow）。
const ISO_PUBLISH_DOC_KEYS = ['README', 'CHANGELOG', 'FEATURES', 'AGENTS', 'DESIGN'];
function f_publishRootDocNames(langs, customDocs) {
  const ls = i_docLangsOf({ langs });
  const names = new Set();
  for (const key of [...ISO_PUBLISH_DOC_KEYS, ...i_customDocsOf({ customDocs })]) {
    ls.forEach((lang, i) => names.add(`${key}${i === 0 ? '' : `_${lang}`}.md`));
  }
  return names;
}

// REQ-20260927-004：发布文档提交静态判定（纯函数）——变更文件全部为根第一层发布文档时为真
//（文件名精确匹配 = 只认根第一层，子目录同名不算）；无文件清单（merge / 空提交）按不分类
// 处理（不阻塞分析，按现状展示）。BUG-20260930-006：入参改为已取回的文件清单（随
// git log --name-only 批量带回），不再为每个提交单独起 git diff-tree 子进程。
function f_isReleaseDocCommit(files, docNames) {
  if (!files || !files.length) return false;
  return files.every((f) => docNames.has(f));
}

// BUG-20261209-005 条目文档路径判定（纯函数）：文件位于看板条目目录
// agent-team-board/data/{requirements,bugs}/<条目ID>/ 内时为真——条目目录里不只有 .md
//（coverage.json、ui-demo.html、附件图片等都是条目文档的一部分），纯文档判定按路径不按扩展名。
function f_isItemDocPath(file) {
  return /^agent-team-board\/data\/(?:requirements|bugs)\/[^/]+\//.test(String(file || ''));
}

// BUG-20261209-005 纯条目文档提交判定（纯函数）：变更文件全部为 .md 文档（BUG-20261208-004
// 口径，条目文档跟随条目走），或全部位于条目目录内（不论扩展名）时为真；混合提交（条目目录
// 内 + 目录外都有）按代码提交处理。空清单（merge / 空提交形态）返回 false，由调用方按既有
// 口径处置，不在此分类。
function f_isPureItemDocCommit(files) {
  if (!files || !files.length) return false;
  return files.every((f) => String(f).toLowerCase().endsWith('.md'))
    || files.every((f) => f_isItemDocPath(f));
}

// REQ-20261208-003 依赖判定辅助（纯函数）：提交主题归属分类——解析首个 REQ-/BUG- 编号并对照
// 当前看板条目号集合。Git 不记录提交归属，只能按主题编号解析：无编号 → no-ticket（无单号
// 提交）；编号存在 → has-item（有条目归属，不自动纳入，走 SPEC-06 点名诊断）；编号不存在
// → deleted-item（已删除条目，附解析出的 ticket）。knownItems 缺省空集 = 全部按已删除处理。
function f_commitAttribution(subject, knownItems) {
  const m = /((?:REQ|BUG)-\d{8}-\d{3})/.exec(String(subject || ''));
  if (!m) return { origin: 'no-ticket' };
  return (knownItems && knownItems.has(m[1]))
    ? { origin: 'has-item', ticket: m[1] }
    : { origin: 'deleted-item', ticket: m[1] };
}

// REQ-20261208-003 依赖判定辅助：读取某提交相对目标分支的祖先提交清单（hash / 主题 / 变更
// 文件），与 i_analyzePublishIsolation 同一读取方式（git log --name-only --no-renames，按
// 提交分块解析，文件行不含原始制表符）。输出按祖先序（旧→新，git log 新→旧反转）排列，
// 供依赖纳入按依赖顺序插队重放。读取失败返回空数组（best-effort：无候选时维持既有
// 「隔离合并冲突」报错口径，不因读取失败改变冲突语义）。
function f_unselectedAncestors(runRoot, commit, targetBranch) {
  try {
    const out = f_gitOk(runRoot, ['log', `${targetBranch}..${commit}`, '--format=%H%x09%s', '--name-only', '--no-renames'], '读取未选祖先');
    const logged = [];
    let cur = null;
    for (const line of out.split('\n')) {
      const meta = /^([0-9a-f]{40,64})\t(.*)$/.exec(line);
      if (meta) {
        cur = { hash: meta[1].toLowerCase(), subject: meta[2] || '', files: [] };
        logged.push(cur);
      } else if (cur && line.trim()) {
        cur.files.push(line.trim());
      }
    }
    return logged.reverse();
  } catch {
    return [];
  }
}

// REQ-20261208-003 依赖判定辅助：冲突文件清单采集——既有 `diff --name-only
// --diff-filter=U`（真实 git 的精确未合并清单）之外，补解析 cherry-pick 输出里的
// 「CONFLICT …Merge conflict in <路径>」行（git 冲突报告的标准输出，与未合并清单同源，
// 两处取并集去重）。litenvi lite git 无未合并清单模型（--diff-filter=U 恒空），此解析
// 保证依赖判定在真实 git 与 lite git 下口径一致；仅两处都取不到时清单为空（维持既有
// 「无候选 → 真实冲突报错」口径，不改变冲突语义）。
function f_conflictFilesOf(pickResult, runRoot) {
  const unmerged = String(f_gitRaw(runRoot, ['diff', '--name-only', '--diff-filter=U']).stdout || '')
    .split('\n').map((s) => s.trim()).filter(Boolean);
  const reported = [];
  for (const line of `${String(pickResult.stdout || '')}\n${String(pickResult.stderr || '')}`.split('\n')) {
    const m = /^CONFLICT .*Merge conflict in (.+?)\s*$/.exec(line.trim());
    if (m) {
      const p = m[1].trim();
      if (p && !reported.includes(p)) reported.push(p);
    }
  }
  return [...new Set([...unmerged, ...reported])];
}

// BUG-20261208-003 已包含探测辅助：读 <rev>:<file> 的 blob 内容（文件不存在返回 null）。
function f_showFile(root, rev, file) {
  const r = f_gitRaw(root, ['show', `${rev}:${file}`]);
  return r.status === 0 ? String(r.stdout || '') : null;
}

// BUG-20261208-003 已包含探测辅助：提交相对第一父提交的变更文件清单。读取失败返回 null，
// 由调用方从严按「不可核对 → 真实冲突」处理。
function f_changedFilesOf(root, commit) {
  const r = f_gitRaw(root, ['diff-tree', '-r', '--name-only', '--no-commit-id', '--no-renames', commit]);
  if (r.status !== 0) return null;
  return String(r.stdout || '').split('\n').map((s) => s.trim()).filter(Boolean);
}

// BUG-20261208-003 已包含探测辅助：提交父提交清单（%P；根提交为空数组）。
function f_parentsOf(root, commit) {
  const out = String(f_gitRaw(root, ['log', '-1', '--format=%P', commit]).stdout || '').trim();
  return out ? out.split(/\s+/).filter(Boolean) : [];
}

// BUG-20261208-003 行级内容包含判定（按出现次数精确核对，不取子串）：baseText / curText 为
// 提交相对其父提交的两版内容，mainText 为主分支当前内容——X 新增 / 改写后的每一行在 main
// 中数量不减（≥ X 改后的行数）、X 删除的旧行在 main 中不超过 X 改后的剩余行数。任一行对
// 不上即不包含（两边把同一处改成不同内容、改动只有部分在 main 都会命中）。文件缺失（null）
// 按空内容参与核对：X 新建的文件 main 还没有 → 新增行对不上；X 删除的文件 main 已没有 →
// 包含。二进制内容（含 NUL）不做行核对，从严判不包含。
function f_deltaContainedInMain(baseText, curText, mainText) {
  for (const t of [baseText, curText, mainText]) {
    if (t !== null && String(t).includes('\u0000')) return false;
  }
  const f_counts = (text) => {
    const map = new Map();
    for (const line of String(text ?? '').split('\n')) map.set(line, (map.get(line) || 0) + 1);
    return map;
  };
  const base = f_counts(baseText);
  const cur = f_counts(curText);
  const main = f_counts(mainText);
  for (const line of new Set([...base.keys(), ...cur.keys()])) {
    const b = base.get(line) || 0;
    const c = cur.get(line) || 0;
    const m = main.get(line) || 0;
    if (c > b && m < c) return false;
    if (c < b && m > c) return false;
  }
  return true;
}

// BUG-20261208-003 依据提交定位（best-effort，不阻塞已包含判定）：在主分支历史里找「树内容
// 已包含本次提交全部改动」的最早提交——即把这段改动内容带进主分支的提交（期望正是发布
// 文档重放类提交）；找不到（历史读取失败、无命中、超出候选上限）返回 null，依据展示退化
// 为判定事实说明，判定与合入推进本身不依赖它。
function f_locateBasisCommit(root, fileData, targetBranch) {
  let logged = [];
  try {
    const out = f_gitOk(root, ['log', `refs/heads/${targetBranch}`, '--format=%H', '--name-only', '--no-renames'], '读取主分支历史');
    let cur = null;
    for (const line of out.split('\n')) {
      const t = line.trim();
      if (!t) continue;
      if (/^[0-9a-f]{40,64}$/.test(t)) {
        cur = { hash: t.toLowerCase(), files: [] };
        logged.push(cur);
      } else if (cur) cur.files.push(t);
    }
  } catch {
    return null;
  }
  const files = fileData.map((d) => d.file);
  const candidates = logged
    .filter((c) => c.files.some((f) => files.includes(f)))
    .reverse()
    .slice(0, 300); // 旧→新取最早包含者；候选上限 300（best-effort 有界成本）
  for (const c of candidates) {
    if (fileData.every((d) => f_deltaContainedInMain(d.base, d.cur, f_showFile(root, c.hash, d.file)))) return c.hash;
  }
  return null;
}

// BUG-20261208-003 已包含探测：cherry-pick 失败（冲突或「重放结果为空提交」形态）时先判
// 「改动内容是否已在主分支」——提交相对其父提交的每一行新增 / 删除改动都已体现在主分支
// 当前内容中（典型现场：补丁已随发布文档提交先行进入 main，按提交 hash 的两类幂等判定
// 永不命中，cherry-pick 又必冲突，重试死锁），则按「已包含」处理：不报冲突、不为它产生
// 新提交，继续重放后续提交。任一行对不上（互不兼容、部分在 main）或不可行核对（根提交 /
// 合并提交 / 二进制 / 重命名类、子模块等异常形态）返回 null，从严走既有冲突报错与依赖
// 判定路径。返回 { basis }：依据提交 hash（best-effort，可为 null）。
function f_probeContentIncluded(root, commit, targetBranch) {
  const parents = f_parentsOf(root, commit);
  if (parents.length !== 1) return null;
  const files = f_changedFilesOf(root, commit);
  if (files === null) return null;
  const parent = parents[0];
  const fileData = [];
  for (const file of files) {
    const base = f_showFile(root, parent, file);
    const cur = f_showFile(root, commit, file);
    if (base === null && cur === null) return null; // 两版都读不到（子模块等），从严按冲突
    if (!f_deltaContainedInMain(base, cur, f_showFile(root, 'HEAD', file))) return null;
    fileData.push({ file, base, cur });
  }
  return { basis: f_locateBasisCommit(root, fileData, targetBranch) };
}

// BUG-20261208-004 已删除条目「文档 + 代码」混合提交的定向重放（EXPECT-07）：提交归属已删除
// 条目、重放冲突只落在条目文档上时，跳过文档路径只重放代码——已删除条目的条目文档不进
// main，代码变更完整保留（衔接依赖它的后续提交）。BUG-20261209-007 起支持第三个参数 skipExtra
//（文件 → 布尔函数，文档合并托管的文件同样跳过）。BUG-20261209-008 跳过范围收窄：只跳过
// 条目目录内的文件（不论扩展名）与 skipExtra 判定为真的托管文件，不再按「扩展名是 .md」
// 一律跳过——技能文档、命令说明等不是条目文档的 Markdown 按普通文件参与三方核对照常进
// main（原口径把它们悄悄丢下，后续提交再改这些文件时因 main 缺内容报冲突，预演 2.0.0 停在
// f7611d0c）。BUG-20261215-005 起 skipExtra 由调用方按「豁免文件」传入：提交删除的托管文件
// 与 main=提交基线的托管改动不跳过，参与三方核对（删除照常落盘或真实冲突，改动照常应用）。
// 实现先清理冲突现场，再按三方内容逐路径
// 核对（target === base 才应用 change；target === change 视为 main 已含该改动；其余视为真实
// 代码冲突），git add / git rm 落盘后 git commit 复刻 cherry-pick -x 的提交形态（消息带溯源
// 行），不依赖 cherry-pick --continue（litenvi 内存 Git 冲突时无进行中状态模型），真实 Git 与
// 内存 Git 行为一致。返回值形态（BUG-20261209-007 起为对象，取代原先的 hash | null 二态——
// 「无代码可应用」与「真实冲突」此前同为 null，托管路径需要区分两者）：任一路径核对不上或
// git 操作失败 → { status: 'conflict' }（现场已 reset 回退，调用方按既有真实冲突口径报错）；
// 无可应用代码路径（全部已包含 / 全是文档或托管文件）→ { status: 'empty' }（不产生空提交，
// 既有条目文档跳过分支视同冲突落回既有口径，托管分支按已包含留痕）；成功 →
// { status: 'ok', replayed }（重放提交 hash）。
function f_replaySkippingDocs(cwd, commit, skipExtra = null) {
  const parent = String(f_gitRaw(cwd, ['log', '-1', '--format=%P', commit]).stdout || '').trim().split(/\s+/)[0] || '';
  if (!/^[0-9a-f]{40,64}$/.test(parent)) return { status: 'conflict' };
  const files = f_changedFilesOf(cwd, commit);
  if (!files || !files.length) return { status: 'conflict' };
  f_gitRaw(cwd, ['cherry-pick', '--abort']); // 冲突现场清理（内存 Git 冲突本无状态，best-effort）
  const headBefore = String(f_gitRaw(cwd, ['rev-parse', 'HEAD']).stdout || '').trim().toLowerCase();
  const f_giveUp = () => {
    f_gitRaw(cwd, ['reset', '--hard', headBefore]); // 回退半途现场，main 引用与树保持合并前状态
    return { status: 'conflict' };
  };
  let touched = 0;
  for (const file of files) {
    // 条目文档不落地：条目目录内文件不论扩展名（BUG-20261209-005 起，coverage.json 等条目
    // 文档同不落地）都跳过；BUG-20261209-007 文档合并托管的文件（skipExtra 判定为真）同样
    // 跳过——文档部分以文档合并为准。BUG-20261209-008 起不再按扩展名跳过 .md：技能文档、
    // 命令说明等非条目 Markdown 是普通文件，参与三方核对照常进 main。
    if (f_isItemDocPath(file) || (skipExtra && skipExtra(file))) continue;
    const base = f_showFile(cwd, parent, file);
    const change = f_showFile(cwd, commit, file);
    const target = f_showFile(cwd, 'HEAD', file);
    if (target === change) continue; // main 已是该内容，无需动作
    if (target !== base) return f_giveUp(); // 代码路径三方核对不上：真实冲突，交回调用方
    if (change === null) {
      if (f_gitRaw(cwd, ['rm', '--', file]).status !== 0) return f_giveUp();
    } else {
      const abs = path.join(cwd, file);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, change);
      if (f_gitRaw(cwd, ['add', '--', file]).status !== 0) return f_giveUp();
    }
    touched += 1;
  }
  if (!touched) return { status: 'empty' }; // 无可应用代码路径：不产生空提交（幂等 / 冲突判定交回调用方）
  const subject = String(f_gitRaw(cwd, ['log', '-1', '--format=%s', commit]).stdout || '').trim();
  const committed = f_gitRaw(cwd, ['commit', '-m', subject || `pick ${commit.slice(0, 12)}`, '-m', `(cherry picked from commit ${commit})`]);
  if (committed.status !== 0) return f_giveUp();
  return { status: 'ok', replayed: String(f_gitRaw(cwd, ['rev-parse', 'HEAD']).stdout || '').trim().toLowerCase() };
}

// BUG-20261208-004 误标探测（只读，EXPECT-04/05）：条目已标已合并（mergedAt 已写），但其提交
// 既不是 main 祖先、也没有已进 main 的重放记录（原始提交与既有重放提交均不可达）→ 属于历史
// 误标：重开合并 / 重试时这些提交重新入队自动重放，不因「已合并」标记被跳过。返回误标提交
// hash 集合（小写）。merge-base 判定失败（异常仓库）按不可达从严计入。
// 内部：server.mjs 合并接口调用（生产包内跨文件协作）
export function i_findMislabeledCommits(root, items = [], replays = []) {
  const targetBranch = i_resolveMainBranch(root) || 'main';
  const knownReplays = new Map((Array.isArray(replays) ? replays : [])
    .filter((r) => r && r.original && r.replayed)
    .map((r) => [String(r.original).toLowerCase(), String(r.replayed).toLowerCase()]));
  const mislabeled = new Set();
  for (const it of Array.isArray(items) ? items : []) {
    if (!it?.mergedAt) continue;
    for (const c of f_commitsOf(it)) {
      if (f_isAncestorOf(root, c, targetBranch)) continue;
      const replayed = knownReplays.get(c);
      if (replayed && f_isAncestorOf(root, replayed, targetBranch)) continue;
      mislabeled.add(c);
    }
  }
  return mislabeled;
}

// 私有：读目录内 package.json 并解析（REQ-20261116-003 合并结果树扫描用）。文件不存在或
// JSON 解析失败返回 null——清单缺失按无本地依赖放行（非 Node 项目；清单合法性与 dist-tag
// 口径不在此判定，与发布预检「无 package.json 如实放行」一致）。
function f_manifestAt(dir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  } catch {
    return null;
  }
}

// BUG-20261209-002 溯源标记扫描（EXPECT-05，只读 best-effort）：主分支历史提交信息里的
// cherry-pick -x 溯源标记——挑选合并重放的副本提交信息自带「(cherry picked from commit
// <原始 hash>)」行，出现在主分支 log 里的副本天然是主分支祖先，凭标记即可确认原始提交的
// 内容已进主分支。返回 原始 hash → 副本 hash 映射（均小写）：版本计划的重放记录全部读不到
//（记录丢失 / 跨仓迁移）时，该映射作为「已在主分支」的兜底证据。标记里的原始 hash 按
// cherry-pick -x 落笔口径（完整提交号）精确匹配，缩写标记匹配不上视为无证据（不猜测）；
// 历史读取失败返回空映射（从严按无兜底证据处理，不改变冲突语义）。
function f_cherryPickMarkers(root, targetBranch) {
  const markers = new Map();
  try {
    const out = f_gitOk(root, ['log', `refs/heads/${targetBranch}`, '--format=%H%x00%B%x00'], '读取主分支溯源标记');
    const chunks = String(out || '').split('\u0000'); // %H 与 %B 以 NUL 分隔成对出现（提交信息按 git 规则不含 NUL）
    for (let i = 0; i + 1 < chunks.length; i += 2) {
      const replayed = chunks[i].trim().toLowerCase();
      if (!/^[0-9a-f]{40,64}$/.test(replayed)) continue;
      const m = /\(cherry picked from commit ([0-9a-f]{7,64})\)/i.exec(chunks[i + 1] || '');
      if (m) markers.set(m[1].toLowerCase(), replayed);
    }
  } catch {
    return new Map();
  }
  return markers;
}

// BUG-20261209-007 文档合并托管集合（只读）：本版本文档合并已完成时，归文档合并管理的文件 →
// 依据提交映射（Map<路径, 依据提交>）——文档合并已把这些文件的最终版带进 main，挑选合并重放
// 早先改过它们的历史提交只会因「找不到提交当时的旧文字」误报冲突。管理范围 = 发布文档提交
//（docs: 发布文档 <计划号>，v.docsMerge.commitHash）与技能文档提交（docs: 技能文档 <计划号>，
// v.docsSkills.commitHash）的实际变更文件（diff-tree 读取）——按实际提交取文件而不是按发布
// 文档白名单展开，白名单内本次未随文档提交进入 main 的文件（如未纳入的 LICENSE.md）不托管、
// 照常比对（从严，不扩大托管范围）。依据提交 = main 上把该文件最终版带进去的重放提交
//（docsMerge.replays 的 docs 行 / 技能文档行，发布包含性核验可消费）。发布文档提交缺依据
//（重放证据缺失）或变更文件读取失败时返回 null（不托管，行为不变）；技能文档提交读取失败
// 只影响技能文件（文档文件仍托管）。返回 Map 由调用方传入 i_mergeIsolatedIntoMain 的
// docsManaged 入参；合并循环内逐文件再校验依据是 main 祖先（main 回退后旧依据失效的文件
// 降级照常比对，从严不静默丢改动）。
// 内部：server.mjs 合并接口调用（生产包内跨文件协作）
export function i_docsMergeManaged(root, { docsCommitHash, skillsCommitHash = null, docsBasis = null, skillsBasis = null } = {}) {
  const f_hash = (h) => (/^[0-9a-f]{40,64}$/i.test(String(h || '')) ? String(h).toLowerCase() : null);
  const docHash = f_hash(docsCommitHash);
  const docBasis = f_hash(docsBasis);
  if (!docHash || !docBasis) return null;
  const docFiles = f_changedFilesOf(root, docHash);
  if (!docFiles || !docFiles.length) return null;
  const managed = new Map();
  for (const file of docFiles) managed.set(file, docBasis);
  const skillHash = f_hash(skillsCommitHash);
  const skillBasis = f_hash(skillsBasis);
  if (skillHash && skillBasis) {
    const skillFiles = f_changedFilesOf(root, skillHash);
    if (skillFiles) for (const file of skillFiles) if (!managed.has(file)) managed.set(file, skillBasis);
  }
  return managed;
}

// 受限写（隔离合并）：把版本所选条目的 commit 逐条 cherry-pick 重放入主分支（-x 保留原始
// 提交溯源）。与旧 merge --no-ff 的关键差异：cherry-pick 只重放所选提交自身的变更，不把其
// 未选祖先带入 main（共享 dev 上只选 B 不再夹带先前未选 A）。执行隔离：非主分支时在临时
// 工作树检出主分支执行，全程不切换、不触碰用户当前工作区；单条冲突即 cherry-pick --abort
// 并中止（已成功条目保持，重试只补未合并）；返回 replays（original → replayed）作为重放
// 证据，发布包含性检验据此认可（原始 commit 不再是 main 祖先）。
// BUG-20260921-015：一条目多提交逐提交展开重放，且按 Git 依赖顺序（祖先在前）执行；
// replays 为既有重放证据（original → replayed，重试续传时传入）：原始提交或其重放提交
// 已在主分支 → 幂等记成功（alreadyIncluded），不重复 cherry-pick（重复重放会因补丁已
// 应用变成空提交而失败）。
// REQ-20260926-002：条目与提交多对多——一个提交关联多个条目时按提交 hash 去重只执行一次
//（不因多对多关系报混合提交错误），每个关联条目各记一行一致结果；冲突报错附冲突文件清单
// 与该提交主题（可诊断：展示具体提交、文件和原因）。
// REQ-20261116-003：全部提交重放成功后、清理工作树前，扫描合并结果树的 package.json——
// 检出 file:/link: 本地依赖即整批拒绝（reset --hard 回退到合并前主分支头，main 引用零变动、
// 无部分合入），全部提交记失败并附检出明细与替换指引（重试在 dev 替换为正式版本后重开）。
// REQ-20261208-003 依赖自动纳入：重放冲突时不再一律中止——在冲突提交的未选祖先里找无条目
// 归属（已删除条目 / 无单号提交）的代码提交，自动纳入本次合并：按祖先序插队先于依赖它的提交
// 重放（仍走 cherry-pick -x 保留溯源），然后原提交继续重放；纳入本身再遇冲突按同一规则迭代
//（依赖链逐级纳入，候选集合有限且单调消耗，不会死循环）。有条目归属但未入选的祖先不自动纳入：
// 中止置失败并点名缺失前置（短 hash + 主题）与依赖它的所选提交（短 hash + 条目号）；无任何
// 候选（与依赖无关的真实冲突）维持既有冲突报错口径。发布文档祖先不进候选（维持随「文档合并」
// 步处理）。knownItems = 当前看板条目号集合（服务端读出后传入，缺省空集 = 主题带编号也按已
// 删除条目处理）；langs / customDocs 与隔离分析同源传入，发布文档判定按版本口径。返回值新增
// depsIncluded: [{ hash, subject, origin, ticket?, dependedBy, includedAt }]（纳入留账，随
// merge.depsIncluded 落账）；纳入提交的重放行 itemId 记 'dep'，随 merge.replays 追加（发布
// 包含性排除清单自动覆盖）。
// BUG-20261208-003 内容已包含判定：cherry-pick 失败（冲突 / 空提交形态）先做「已包含探测」
// ——提交的行级改动内容已在主分支当前内容（由其他提交先行带入，典型为发布文档重放）时按
// 「已包含」处理：不报冲突、不在 main 产生新提交、继续重放后续提交；结果行带 via='content'
// 与依据提交 basis，merge.replays 追加同源合入证据行（replayed=依据提交，发布包含性核验
// 零改动即可消费）。互不兼容 / 部分在 main / 不可行核对形态从严照旧报冲突。
// BUG-20261208-004 失败不再被吞掉（EXPECT-01/02）：任一提交导致合并循环中止时，队列里尚未
// 处理的所选提交逐个补失败行——被中止依赖提交直接依赖的首个所选提交记「依赖提交 <短 hash>
// 重放失败」，其余记「前序提交失败，未执行」；没有失败行的条目不再被服务端按已有成功行误判
// 为已合并，重试也不会把缺的提交永远排除在外。
// BUG-20261208-004 报错条目号（EXPECT-03）：点名诊断的条目号取提交归属解析结果
//（f_commitAttribution 返回的 ticket），不再出现「其条目 undefined」。
// BUG-20261208-004 误标重放点名（EXPECT-04）：mislabeled = 误标提交集合（服务端经
// i_findMislabeledCommits 读出后传入），集合内提交重放失败时报错写明「此前被误标为已合并」、
// 本次失败原因与所属条目，不再提示「未入选本版本，请把该提交加入版本计划后重试」。
// BUG-20261208-004 全量按序纳入（EXPECT-06/07）：无主代码提交（已删除条目 / 无单号）不再按
// 「改过冲突文件」筛选，全部按 dev 原始顺序纳入重放；纯条目文档提交（变更全部为 .md 文档、
// 归属条目）不纳入——条目文档跟随条目走，未入选 / 已删除条目的文档不进 main；「文档 + 代码」
// 混合提交（归属已删除条目）重放冲突只落在条目文档上时跳过文档只重放代码
//（f_replaySkippingDocs），不阻断代码衔接；有条目归属但未入选的提交不纳入，在无主代码提交
// 用尽仍无法推进时按既有口径点名报错。BUG-20261209-008 收紧该定向重放的进入条件：只有冲突
// 文件全是条目目录内文件才进入（不再把任意 .md 算进来）——非条目 Markdown 冲突按真实冲突
// 报错；跳过范围同步收窄为「条目目录内文件（不论扩展名）+ 托管文件」，技能文档等非条目
// Markdown 按普通文件重放进 main。
// BUG-20261209-002 重放副本不算候选：依赖查找列候选时排除「重放记录副本已是主分支祖先」的
// 提交（原始 hash 是主分支祖先的由 git log 天然排除）——挑选合并的副本已在 main 时该提交
// 内容已进主分支，不纳入重放、不点名「缺少前置提交」假障碍（点名对象只限确实未进 main 的）。
// 证据来源两级（EXPECT-04 / EXPECT-05）：传入 replays 为跨全部版本计划的 merge.replays 汇总
//（服务端聚合，任何计划有记录都算数）；任何计划都读不到记录时以主分支历史 cherry-pick -x
// 溯源标记兜底（计划记录优先，标记只补缺口）。
// BUG-20261209-005 纯文档判定按路径 + 点名前置看相关性（EXPECT-01 ~ EXPECT-04）：纯条目文档
// 提交判定从「变更全部为 .md」扩为「全部为 .md 或全部位于条目目录内（不论扩展名）」——已删除
// 条目文档提交里的 coverage.json 等非 .md 文件不再被当成代码纳入重放；混合提交（条目目录内 +
// 目录外都有）仍按代码提交纳入，重放冲突只落在条目文档部分（.md 或条目目录内文件）时跳过文档
// 只重放代码（口径从已删除条目扩到无主提交）。「缺少前置提交」的 blocker 只取改过本次冲突文件
//（或其改名前旧路径）的现存条目祖先——与冲突无关的未入选祖先不再点名，一个都没有时按真实冲突
// 口径报错（不点名条目、不提示加入版本计划）。
// BUG-20261209-006 已发布条目的漏选提交按被依赖提交自动纳入（EXPECT-01 / EXPECT-02）：归属
// 看板现存条目的候选同时满足四条件——(1) 归属看板现存条目 P；(2) P 已纳入过某个状态为「已合并」
// 或「已发布」的版本计划（当前版本或其他版本都算，服务端读出后经 occupiedItems 传入）；(3) 改过
// 本次的冲突文件或它们的改名前旧路径；(4) 不是主分支祖先、主分支上也没有它的重放副本（上方
// filter 已排除）——时走与无主代码提交同一条自动纳入路径（按祖先序在冲突提交之前重放），
// depsIncluded 记 origin='released-item' 附条目号与原版本编号（releasedIn）；不满足任一条件的
// 仍留作 blocker 点名。点名诊断的条目已纳入其他版本计划时，报错说明「已纳入版本 X，不能重复
// 纳入」并去掉「请把该提交加入版本计划后重试」引导（EXPECT-01：照提示会被条目占用规则拒绝，
// 引导做不到）；条目未纳入任何版本时维持原指引。occupiedItems = Map<条目号, { versionId,
// released }>（服务端构建，released = 所在版本已合并或已发布；缺省 null = 无映射数据，从严
// 不自动纳入、按原口径点名）。
// BUG-20261209-007 文档合并托管（EXPECT-01 / EXPECT-03）：docsManaged = Map<路径, 依据提交>
//（服务端在本版本文档合并已完成——v.docsMerge 落账——时经 i_docsMergeManaged 构建；缺省
// null = 文档合并未做或读取降级，行为不变，EXPECT-02）。归文档合并管理的文件（发布文档提交
// 与技能文档提交带入 main 的文件）不参与三方比对、直接保留 main 版本——文档合并已把更新、
// 更完整的最终版带进 main，重放早先改过这些文件的历史提交只会因「找不到提交当时的旧文字」
// 误报冲突（内容其实早已在 main 上，只是同一行后来又被文档合并带入的更新版改写）。提交的
// 全部变更文件都在托管集合内时短路：不 cherry-pick、不在 main 产生新提交，记成功
// alreadyIncluded + via='docs-merge' + 依据（合入证据行同源落账——「文档部分以文档合并为准」）；
// 混合提交（托管文件 + 代码都有）cherry-pick 成功时把托管文件恢复为合并前 main 版本并 amend
//（重放提交只保留代码部分），冲突时走定向重放（f_replaySkippingDocs + skipFn）——代码部分
// 三方核对照常应用，代码核对不上仍报真实冲突（只有代码部分冲突才算冲突），冲突文件清单剔除
// 已托管的文件（托管文件不是冲突）。留痕：全部提交均纯托管的条目由 i_finishMerge 记
// mergedVia='docs-merge' + mergeBasis；混合提交的重放证据行附 docsManaged: true。依据提交须
// 是 main 祖先才生效（main 回退后失效文件降级照常比对，从严不静默丢改动）。
// BUG-20261215-005 托管豁免前提（EXPECT-01 / EXPECT-02）：豁免逐文件只适用于「main 当前内容
// 与该提交基线不同」的托管文件——main 与基线一致说明文档合并没有携入超出该提交基线的新内容，
// 不存在「以文档合并为准」的依据（晚于文档合并落笔的纯托管提交照常重放落盘，不再记假已包含）；
// 提交删除（含改名迁出的删除半边）的托管文件一律不豁免——保留 main 版本即复活提交明确要移除
// 的路径，删除按未托管文件参与三方核对：main=基线 → 删除干净落盘（合入证据为真实重放行），
// main 已改出基线 → 真实冲突点名旧路径文件、合并停在失败待重试交人工。三条消费路径共同收敛：
// 纯托管短路候选、成功后恢复清单、定向重放 skipExtra 与冲突清单过滤都以 f_managedExemptOf
// 为准；BUG-20261209-007 的既有场景（main 相对提交基线确有文档合并演进）全部照旧豁免。
export function i_mergeIsolatedIntoMain(root, { versionId, versionName, items = [], replays = [], knownItems = null, langs, customDocs, mislabeled = null, occupiedItems = null, docsManaged = null } = {}) {
  const baseBranch = i_precheckMerge(root, items);
  const targetBranch = i_resolveMainBranch(root) || 'main';
  // REQ-20261116-003：合并前主分支头——本地依赖拦截整批回退的基准（回退后 main 引用与合并前一致）
  const mainHeadBefore = String(f_gitRaw(root, ['rev-parse', '--verify', `refs/heads/${targetBranch}`]).stdout || '').trim().toLowerCase();
  const knownReplays = new Map((Array.isArray(replays) ? replays : [])
    .filter((r) => r && r.original && r.replayed)
    .map((r) => [String(r.original).toLowerCase(), String(r.replayed).toLowerCase()]));
  // BUG-20261209-002（EXPECT-05）：计划记录读不到的原始提交以主分支溯源标记兜底——标记副本
  // 出现在主分支 log 里即为主分支祖先，命中后同样不进候选、不重复重放、不点名「缺少前置
  // 提交」；计划记录优先，已有记录的原始提交不被标记覆盖。
  for (const [orig, replayed] of f_cherryPickMarkers(root, targetBranch)) {
    if (!knownReplays.has(orig)) knownReplays.set(orig, replayed);
  }
  const orderedPairs = f_replayPairsOrdered(root, items, targetBranch);
  // 共享提交按 hash 去重：同一提交只进一次执行循环（各关联条目共享同一执行结果）
  const uniqueCommits = [];
  {
    const seen = new Set();
    for (const p of orderedPairs) {
      if (!seen.has(p.commit)) { seen.add(p.commit); uniqueCommits.push(p.commit); }
    }
  }
  const outcome = new Map(); // commit → { ok, error?, alreadyIncluded? }（执行一次，多行复用）
  const replayRows = [];
  const warnings = [];
  // REQ-20261208-003：依赖判定与自动纳入——重放队列改可变（冲突时把被依赖候选按祖先序插队
  // 到当前提交之前、原提交重新排队），dep 行 itemId 记 'dep'；depsIncluded 为纳入留账。
  const docNames = f_publishRootDocNames(langs, customDocs);
  const known = knownItems instanceof Set
    ? knownItems
    : new Set((Array.isArray(knownItems) ? knownItems : []).map((s) => String(s || '')).filter(Boolean));
  // BUG-20261208-004：误标提交集合（小写归一），重放失败时按 EXPECT-04 口径点名误标历史。
  const mislabeledSet = new Set((Array.isArray(mislabeled) ? mislabeled : (mislabeled instanceof Set ? [...mislabeled] : []))
    .map((h) => String(h || '').toLowerCase()).filter(Boolean));
  // BUG-20261209-006：条目占用映射（服务端传入，Map 条目号 → { versionId, released }）——
  // released 标记该条目已纳入状态为已合并或已发布的版本计划（EXPECT-02 条件 2）；缺省 null =
  // 无映射数据，从严不自动纳入（维持点名报错口径）。
  const occupiedMap = occupiedItems instanceof Map ? occupiedItems : null;
  // BUG-20261209-007 文档合并托管：Map<路径, 依据提交>（服务端传入，见上方注释）；缺省 null =
  // 未托管，全部托管分支零进入（读提交文件清单的开销也省去）。依据提交有效性逐文件核验
  //（缓存祖先判定结果）：依据必须是 main 祖先——main 回退后旧依据失效的文件降级照常比对，
  // 从严不静默丢改动。
  const managedDocs = docsManaged instanceof Map ? docsManaged : null;
  const managedBasisAncestry = new Map();
  const f_managedBasisOf = (file) => {
    if (!managedDocs) return null;
    const raw = managedDocs.get(file);
    const basis = raw && /^[0-9a-f]{40,64}$/i.test(String(raw)) ? String(raw).toLowerCase() : null;
    if (!basis) return null;
    if (!managedBasisAncestry.has(basis)) managedBasisAncestry.set(basis, f_isAncestorOf(cwd, basis, targetBranch));
    return managedBasisAncestry.get(basis) ? basis : null;
  };
  // BUG-20261215-005 托管豁免逐文件判据：file 归文档合并管理（依据有效）且「main 当前内容与
  // 该提交父提交（基线）中该文件内容不同」且「提交未删除该文件」三者同时成立才豁免。main 与
  // 基线一致 → 文档合并对该文件没有携入超出基线的新内容，改动照常重放落盘（EXPECT-02）；提交
  // 删除 → 保留 main 版本即复活提交明确要移除的路径，删除参与三方核对（EXPECT-01）。内容读取
  // 以调用时点的 HEAD 为准——各消费点都在 cherry-pick 之前取值（冲突定向重放在 --abort 清理
  // 现场后，HEAD 同为重放前状态），口径一致；父提交解析失败（根提交等）从严不豁免。
  const f_managedExemptOf = (commit, parent, file) => {
    if (!parent || !f_managedBasisOf(file)) return false;
    const base = f_showFile(cwd, parent, file);
    const change = f_showFile(cwd, commit, file);
    if (change === null) return false; // 提交树中已无此文件（删除）；两版都读不到也从严不豁免
    return f_showFile(cwd, 'HEAD', file) !== base;
  };
  const enqueued = new Set(uniqueCommits);
  const selectedSet = new Set(uniqueCommits);
  const queue = uniqueCommits.map((c) => ({ commit: c, dep: false }));
  const depsIncluded = [];
  let qi = 0;
  let loopFailed = null; // BUG-20261208-004：导致合并循环中止的失败（{ commit, dep }），收尾补失败行用
  const inPlace = baseBranch === targetBranch; // 理论上 dev 前置下不出现；保留与旧实现一致的兜底
  let wt = null;
  if (!inPlace) {
    wt = path.join(f_realTmpdir(), `atb-iso-${versionId || 'v'}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    const r = f_gitRaw(root, ['worktree', 'add', wt, targetBranch]);
    if (r.status !== 0) {
      const detail = String(r.stderr || r.stdout || '').split('\n').filter(Boolean).slice(0, 3).join('；');
      throw new i_AtbError(`创建隔离合并工作树失败：${detail}`.slice(0, 300));
    }
  }
  const cwd = inPlace ? root : wt;
  try {
    while (qi < queue.length) {
      const entry = queue[qi];
      const commit = entry.commit;
      // 幂等续传：原始提交已是主分支祖先（旧 --no-ff 版本 / 已并入）→ 记成功不重放
      if (f_isAncestorOf(cwd, commit, targetBranch)) {
        outcome.set(commit, { ok: true, alreadyIncluded: true });
        qi += 1;
        continue;
      }
      // 幂等续传：该提交此前已重放（重放提交在主分支）→ 记成功不重放（补丁已在 main）
      const replayedKnown = knownReplays.get(commit);
      if (replayedKnown && f_isAncestorOf(cwd, replayedKnown, targetBranch)) {
        outcome.set(commit, { ok: true, alreadyIncluded: true });
        qi += 1;
        continue;
      }
      // BUG-20261209-007（EXPECT-01）纯托管短路：提交的全部变更文件都归文档合并管理时，不参与
      // 三方比对——文档合并已把这些文件的最终版带进 main，重放只会产生「找不到当时旧文字」的
      // 误报冲突或把过时文档行覆盖回 main。不 cherry-pick、不在 main 产生新提交，记成功
      // alreadyIncluded + via='docs-merge' + 依据；合入证据行（merge.replays）同源落账——
      // 「文档部分以文档合并为准」。文件清单读不到（diff-tree 失败 / merge 提交空清单）按
      // 不托管处理，走既有路径。
      // BUG-20261215-005：managedFiles 收敛为「豁免文件」——只收 main 已相对该提交基线演进且
      // 提交未删除的托管文件（f_managedExemptOf）；提交删除的托管文件与 main=基线的托管改动
      // 按未托管文件参与三方核对（前者 main=基线干净落盘 / main 已改真实冲突，后者照常应用），
      // 全部变更文件不再豁免的提交走正常重放，不再短路记假已包含（EXPECT-01 / EXPECT-02）。
      const commitFiles = managedDocs ? f_changedFilesOf(cwd, commit) : null;
      const commitParent = commitFiles && commitFiles.length ? ((f_parentsOf(cwd, commit) || [])[0] || null) : null;
      const managedFiles = (commitFiles || []).filter((f) => f_managedExemptOf(commit, commitParent, f));
      if (commitFiles && commitFiles.length && managedFiles.length === commitFiles.length) {
        const basis = f_managedBasisOf(managedFiles[0]);
        outcome.set(commit, { ok: true, alreadyIncluded: true, via: 'docs-merge', basis });
        replayRows.push({ itemId: entry.dep ? 'dep' : (orderedPairs.find((p) => p.commit === commit)?.itemId || ''), original: commit, replayed: basis, via: 'docs-merge' });
        qi += 1;
        continue;
      }
      const r = f_gitRaw(cwd, ['cherry-pick', '-x', commit]);
      if (r.status === 0) {
        let replayed = String(f_gitRaw(cwd, ['rev-parse', 'HEAD']).stdout || '').trim().toLowerCase();
        // BUG-20261209-007（EXPECT-01）混合提交重放成功：把托管文件恢复为合并前 main 版本并
        // amend——文档部分以文档合并为准（重放提交只保留代码部分），留痕 docsManaged。
        // BUG-20261215-005：恢复清单同为豁免文件（managedFiles）——提交删除的托管文件不恢复
        //（删除照常落盘，不再复活旧路径），main=基线的托管改动不恢复（重放落盘的改动保留）。
        let docsSkipped = false;
        if (managedFiles.length) {
          const restore = f_gitRaw(cwd, ['checkout', mainHeadBefore, '--', ...managedFiles]);
          if (restore.status === 0) {
            const amend = f_gitRaw(cwd, ['commit', '--amend', '--no-edit']);
            if (amend.status === 0) {
              replayed = String(f_gitRaw(cwd, ['rev-parse', 'HEAD']).stdout || '').trim().toLowerCase();
              docsSkipped = true;
            } else {
              warnings.push(`提交 ${commit.slice(0, 8)} 的托管文档恢复提交失败（${String(amend.stderr || amend.stdout || '').split('\n').filter(Boolean).slice(0, 2).join('；')}），文档部分保留了重放版本：请手工核对`.slice(0, 300));
            }
          } else {
            warnings.push(`提交 ${commit.slice(0, 8)} 的托管文档恢复失败（${String(restore.stderr || restore.stdout || '').split('\n').filter(Boolean).slice(0, 2).join('；')}），文档部分保留了重放版本：请手工核对`.slice(0, 300));
          }
        }
        outcome.set(commit, docsSkipped ? { ok: true, docsSkipped: true } : { ok: true });
        replayRows.push({ itemId: entry.dep ? 'dep' : (orderedPairs.find((p) => p.commit === commit)?.itemId || ''), original: commit, replayed, ...(docsSkipped ? { docsManaged: true } : {}) });
        qi += 1;
        continue;
      }
      // BUG-20261208-003 已包含探测：内容已在主分支的提交不再报冲突——记成功并留「合入证据」
      // 行（via: 'content'，replayed 指向把内容带进 main 的依据提交），清理失败现场后继续
      // 下一条；依据定位失败不落账（发布核验回退现状报错路径），条目级依据走结果行 basis。
      const contentIncluded = f_probeContentIncluded(cwd, commit, targetBranch);
      if (contentIncluded) {
        f_gitRaw(cwd, ['cherry-pick', '--abort']); // 冲突 / 空提交现场清理（内容与 main 一致，不丢改动）
        outcome.set(commit, { ok: true, alreadyIncluded: true, via: 'content', basis: contentIncluded.basis });
        if (contentIncluded.basis) {
          replayRows.push({ itemId: orderedPairs.find((p) => p.commit === commit)?.itemId || '', original: commit, replayed: contentIncluded.basis, via: 'content' });
        }
        qi += 1;
        continue;
      }
      // REQ-20261208-003 依赖判定：冲突时现场采集冲突文件清单（abort 前，未合并清单 ∪
      // cherry-pick 输出的 CONFLICT 行），在该提交的未选祖先里找尚未纳入 / 重放、非发布文档
      // 的候选，按归属分类处置。
      const conflictFiles = f_conflictFilesOf(r, cwd);
      const subject = String(f_gitRaw(root, ['log', '-1', '--format=%s', commit]).stdout || '').trim();
      const entryItem = orderedPairs.find((p) => p.commit === commit)?.itemId || '';
      // BUG-20261209-007（EXPECT-01 / EXPECT-03）混合提交冲突：文档部分以文档合并为准（定向
      // 重放跳过豁免的托管文件、保留 main 版本），代码部分三方核对照常重放——代码核对不上仍按
      // 真实冲突报错（只有代码部分冲突才算冲突）。定向重放成功 → 记成功 + 重放证据行附
      // docsManaged 留痕；无代码可应用（全部已含 / 全托管豁免）→ 按已包含留痕（via='docs-merge'，
      // EXPECT-03「内容已被更新版本取代」形态由托管覆盖）；代码真实冲突 → 豁免文件从冲突清单
      // 剔除（托管文件不是冲突）后落回既有冲突处理。
      // BUG-20261215-005：skipExtra 与冲突清单过滤都以豁免文件（managedFiles）为准——提交删除
      // 的托管文件与 main=基线的托管改动不跳过（前者参与三方核对：main=基线干净删除、main 已改
      // 真实冲突点名旧路径；后者照常应用落盘），删除不再被「保留 main 版本」吞掉。
      if (managedFiles.length) {
        const docReplay = f_replaySkippingDocs(cwd, commit, (f) => managedFiles.includes(f));
        if (docReplay.status === 'ok') {
          outcome.set(commit, { ok: true, docsSkipped: true });
          replayRows.push({ itemId: entry.dep ? 'dep' : (orderedPairs.find((p) => p.commit === commit)?.itemId || ''), original: commit, replayed: docReplay.replayed, docsManaged: true });
          qi += 1;
          continue;
        }
        if (docReplay.status === 'empty') {
          const basis = f_managedBasisOf(managedFiles[0]);
          outcome.set(commit, { ok: true, alreadyIncluded: true, via: 'docs-merge', basis });
          replayRows.push({ itemId: entry.dep ? 'dep' : (orderedPairs.find((p) => p.commit === commit)?.itemId || ''), original: commit, replayed: basis, via: 'docs-merge' });
          qi += 1;
          continue;
        }
        for (let ci = conflictFiles.length - 1; ci >= 0; ci--) {
          if (managedFiles.includes(conflictFiles[ci])) conflictFiles.splice(ci, 1);
        }
      }
      // BUG-20261208-004 误标注记（EXPECT-04）：误标提交重放失败时报错写明误标历史与本次原因。
      const f_mislabelNote = (base) => (mislabeledSet.has(commit)
        ? `此前被误标为已合并的提交 ${commit.slice(0, 8)}（所属条目 ${entryItem || '未知'}）本次重放失败：${base}`
        : base);
      // BUG-20261208-004（EXPECT-07）已删除条目「文档 + 代码」混合提交：重放冲突只落在条目
      // 文档上时跳过文档只重放代码——文档不进 main，代码变更完整保留（衔接依赖它的后续提交）。
      // BUG-20261209-005（EXPECT-02）：条目文档按路径不论扩展名（coverage.json 等条目目录内
      // 文件同算）；无主提交（已删除条目 / 无单号）口径一致，有条目归属的不在此列（本就不纳入）。
      // BUG-20261209-008 进入条件收紧：只有冲突文件全是条目目录内文件才进入定向重放——不再把
      // 任意 .md 算进来；冲突文件里有非条目 Markdown（技能文档、根目录发布文档等）时按真实冲突
      // 报错（该文件参与三方核对：核对得上在重放里照常应用，核对不上如实报冲突，不再静默丢改动）。
      const selfAtt = f_commitAttribution(subject, known);
      if (entry.dep && (selfAtt.origin === 'deleted-item' || selfAtt.origin === 'no-ticket') && conflictFiles.length
        && conflictFiles.every((f) => f_isItemDocPath(f))) {
        const docSkipped = f_replaySkippingDocs(cwd, commit);
        if (docSkipped.status === 'ok') {
          outcome.set(commit, { ok: true });
          replayRows.push({ itemId: 'dep', original: commit, replayed: docSkipped.replayed });
          qi += 1;
          continue;
        }
      }
      // BUG-20261208-004（EXPECT-06/07）全量按序纳入：候选不再按「改过冲突文件」筛选——无主
      // 代码提交（已删除条目 / 无单号）全部纳入；纯条目文档提交（变更全部为 .md、归属条目）
      // 不纳入（条目文档跟随条目走，未入选 / 已删除条目的文档不带进 main）；有条目归属但未
      // 入选的提交不纳入，留作点名诊断（无主代码提交用尽仍无法推进时触发）。
      // BUG-20261209-002 重放副本排除：候选同时排除两类「已在主分支上」的提交——原始 hash 是
      // 主分支祖先的（git log 主分支..<提交> 天然不含），和重放记录里的副本是主分支祖先的
      // （挑选合并以 cherry-pick 重放，原始提交不进主分支历史，副本可达不改变原始提交的
      // 排除结果）。这类提交内容已在 main 上，既不纳入重放（幂等口径同执行侧），也不算
      // 「缺少前置提交」的 blocker；重放证据为跨全部版本计划的 merge.replays 汇总，计划记录
      // 读不到的提交由主分支 cherry-pick -x 溯源标记兜底（EXPECT-04 / EXPECT-05）。
      // BUG-20261209-006（EXPECT-02）：归属现存条目的候选先判「已发布条目漏选提交」四条件，
      // 满足的进无主代码提交同一条纳入路径（ownerlessCode 按祖先序统一排队，元素统一为
      // { hash, subject, files, origin, ticket?, releasedIn? }），不满足的才留作 blocker。
      const ownerlessCode = [];
      let blocker = null;
      for (const c of f_unselectedAncestors(cwd, commit, targetBranch)
        .filter((c) => !selectedSet.has(c.hash) && !enqueued.has(c.hash))
        .filter((c) => !f_isReleaseDocCommit(c.files, docNames))
        .filter((c) => {
          const replayed = knownReplays.get(c.hash);
          return !replayed || !f_isAncestorOf(cwd, replayed, targetBranch);
        })) {
        const att = f_commitAttribution(c.subject, known);
        if (att.origin === 'has-item') {
          // BUG-20261209-005（EXPECT-03）：blocker 只取改过本次冲突文件的祖先（文件清单按
          // --no-renames 读取，改名提交同时含改名前旧路径）——与冲突无关的未入选祖先不点名，
          // 一个都没有时走下方真实冲突报错口径；REQ-20261208-003 SPEC-06 的点名诊断口径不变。
          const touchedConflict = conflictFiles.length && c.files.some((f) => conflictFiles.includes(f));
          // BUG-20261209-006（EXPECT-02）：已发布条目的漏选提交按被依赖提交自动纳入——归属
          // 看板现存条目（has-item）、条目已纳入已合并/已发布版本、改过本次冲突文件（或改名前
          // 旧路径）、非 main 祖先且无在 main 的重放副本（上方 filter 已排除）四条件同时满足
          // 时，与无主代码提交走同一条纳入路径；depsIncluded 记 origin='released-item' 附
          // 条目号与原版本编号。不满足任一条件的仍留作 blocker 点名（EXPECT-03 口径不变）。
          const occupied = touchedConflict && occupiedMap ? (occupiedMap.get(att.ticket) || null) : null;
          if (occupied && occupied.released) {
            ownerlessCode.push({ hash: c.hash, subject: c.subject, files: c.files, origin: 'released-item', ticket: att.ticket, releasedIn: occupied.versionId });
          } else if (touchedConflict) {
            blocker = blocker || c;
          }
          continue;
        }
        // 纯条目文档提交不纳入：变更全部为 .md（BUG-20261208-004 口径），或全部位于条目目录内
        // （BUG-20261209-005 起不论扩展名——coverage.json、附件等都是条目文档，跟随条目走）；
        // 空清单沿用旧口径跳过（merge 类提交无文件清单）。
        if (!c.files.length || f_isPureItemDocCommit(c.files)) continue;
        ownerlessCode.push({ hash: c.hash, subject: c.subject, files: c.files, origin: att.origin, ticket: att.ticket });
      }
      if (!ownerlessCode.length && blocker) {
        // 有条目归属但未入选的候选不自动纳入：点名缺失前置与依赖它的所选提交后中止（SPEC-06；
        // 条目号取归属解析结果，EXPECT-03 不再出现 undefined）。BUG-20261209-006（EXPECT-01）：
        // 条目已纳入其他版本计划时，提示加入版本计划做不到（被「不可重复纳入」拒绝）——报错
        // 改为说明已纳入的版本编号并去掉引导；条目未纳入任何版本时维持原指引（照提示可加入）。
        f_gitRaw(cwd, ['cherry-pick', '--abort']); // 冲突现场清理（best-effort，不吞并报错）
        const blockerAtt = f_commitAttribution(blocker.subject, known);
        const blockerOcc = blockerAtt.ticket && occupiedMap ? (occupiedMap.get(blockerAtt.ticket) || null) : null;
        const blockerNote = blockerOcc
          ? `（其条目 ${blockerAtt.ticket} 已纳入版本 ${blockerOcc.versionId}，不能重复纳入，不自动纳入）`
          : `（其条目 ${blockerAtt.ticket || '未知'} 仍在看板、未入选本版本，不自动纳入）`;
        const blockerGuide = blockerOcc ? '' : '——请把该提交加入版本计划后重试';
        outcome.set(commit, {
          ok: false,
          error: f_mislabelNote(`缺少前置提交 ${blocker.hash.slice(0, 8)}「${String(blocker.subject || '').slice(0, 80)}」${blockerNote}：被${entry.dep ? '前置提交' : '所选提交'} ${commit.slice(0, 8)}${entryItem ? `（${entryItem}）` : ''}依赖${blockerGuide}`.slice(0, 380)).slice(0, 400),
        });
        loopFailed = { commit, dep: entry.dep === true };
        break; // 逐条推进：一条失败即中止，保留已成功条目供重试续传
      }
      if (!ownerlessCode.length) {
        // 无候选：与依赖无关的真实冲突，维持现有冲突报错口径（提交 + 冲突文件清单 + 原因）
        const detail = String(r.stderr || r.stdout || '').split('\n').filter(Boolean).slice(0, 3).join('；');
        f_gitRaw(cwd, ['cherry-pick', '--abort']);
        outcome.set(commit, {
          ok: false,
          error: f_mislabelNote(`隔离合并冲突（提交 ${commit.slice(0, 12)}${subject ? `「${subject.slice(0, 80)}」` : ''}${conflictFiles.length ? `；冲突文件：${conflictFiles.slice(0, 8).join('、')}` : ''}）：${(detail || '冲突').slice(0, 240)}`.slice(0, 380)).slice(0, 400),
        });
        loopFailed = { commit, dep: entry.dep === true };
        break; // 逐条推进：一条失败即中止，保留已成功条目供重试续传
      }
      // 自动纳入（全量按序，宁多勿缺）：abort 后把无主代码提交与已发布条目漏选提交
      //（BUG-20261209-006，origin='released-item' 附 ticket / releasedIn）按祖先序插队到当前
      // 提交之前，原提交重新排队现场继续重放；纳入本身再遇冲突由同一分支迭代（依赖链逐级纳入）。
      f_gitRaw(cwd, ['cherry-pick', '--abort']);
      const inserts = ownerlessCode.map((c) => {
        enqueued.add(c.hash);
        const row = { hash: c.hash, subject: c.subject || '', origin: c.origin };
        if (c.ticket) row.ticket = c.ticket;
        if (c.releasedIn) row.releasedIn = c.releasedIn;
        row.dependedBy = commit;
        row.includedAt = new Date().toISOString();
        depsIncluded.push(row);
        return { commit: c.hash, dep: true };
      });
      queue.splice(qi, 1, ...inserts, entry); // 原位换入：先重放候选（祖先序），随后原提交重试（qi 不变）
    }
    // BUG-20261208-004 失败不再被吞掉（EXPECT-01/02）：合并循环中止后，队列里尚未处理的所选
    // 提交逐个补失败行——被中止依赖提交直接依赖的首个所选提交记「依赖提交 <短 hash> 重放
    // 失败」，其余记「前序提交失败，未执行」；没有失败行的条目不再被服务端按已有成功行误判
    // 为已合并，版本如实停在失败待重试。
    if (loopFailed) {
      let depFailureMarked = false;
      for (let k = qi; k < queue.length; k++) {
        const pendingEntry = queue[k];
        if (pendingEntry.dep || outcome.has(pendingEntry.commit)) continue;
        if (loopFailed.dep && !depFailureMarked) {
          depFailureMarked = true;
          outcome.set(pendingEntry.commit, { ok: false, error: `依赖提交 ${loopFailed.commit.slice(0, 8)} 重放失败，本次未执行：${outcome.get(loopFailed.commit)?.error || '合并失败'}`.slice(0, 400) });
        } else {
          outcome.set(pendingEntry.commit, { ok: false, error: `前序提交失败，未执行（${loopFailed.commit.slice(0, 8)}）`.slice(0, 400) });
        }
      }
    }
    // REQ-20261116-003：全部提交重放成功（无冲突中止行）后、清理工作树前，扫描合并结果树的
    // package.json（隔离工作树即 main 的合并结果树；main 原本没有清单而重放引入时同样覆盖）。
    // 检出 file:/link: 本地依赖 → 本次合并整批拒绝：reset --hard 回退到合并前主分支头（main
    // 引用零变动、无部分合入），全部提交记失败并附检出明细与替换指引；重放证据一并作废
    //（重放提交已随回退离开 main，重试按原始提交重新重放）。存在失败行（冲突中止）时跳过
    // 扫描，保持冲突结果口径。inPlace 兜底（当前分支即主分支）就地回退，与该路径既有就地
    // 合并口径一致。
    if (![...outcome.values()].some((o) => o.ok === false)) {
      const found = i_scanLocalDeps(f_manifestAt(cwd));
      if (found.length) {
        const guardError = i_localDepsMessage(found);
        const reset = f_gitRaw(cwd, ['reset', '--hard', mainHeadBefore]);
        if (reset.status !== 0) {
          warnings.push(`本地依赖拦截后 ${targetBranch} 回退失败（${String(reset.stderr || reset.stdout || '').split('\n').filter(Boolean).slice(0, 2).join('；')}），main 引用可能已前进：请手工核对`.slice(0, 300));
        }
        for (const commit of uniqueCommits) outcome.set(commit, { ok: false, error: guardError });
        replayRows.length = 0;
        depsIncluded.length = 0; // REQ-20261208-003：整批回退后纳入事实一并作废（重放提交已离开 main）
      }
    }
  } finally {
    if (wt) {
      const rm = f_gitRaw(root, ['worktree', 'remove', '--force', wt]);
      if (rm.status !== 0) {
        f_gitRaw(root, ['worktree', 'prune']);
        warnings.push(`临时隔离合并工作树清理失败（${String(rm.stderr || '').trim().slice(0, 120)}），可忽略或手动 git worktree prune`);
      }
    }
  }
  // 结果按（条目 × 提交）逐行展开：共享提交的执行结果复制到每个关联条目（各条目结果一致）
  const results = [];
  for (const { itemId, commit } of orderedPairs) {
    const o = outcome.get(commit);
    if (o) results.push({ itemId, commit, ...o });
  }
  return { results, replays: replayRows, depsIncluded, baseBranch, warnings };
}

// 受限写（REQ-20260926-002 文档合并）：把审核通过的发布文档提交（dev 上的 docs: 提交）
// cherry-pick 重放入主分支（-x 保留溯源），返回重放提交与重放证据供 build-store.recordDocsMerge
// 落账。幂等：原始提交已是 main 祖先（旧流程文档随功能先合入）或既有重放证据显示已重放且
// 重放提交在 main → alreadyIncluded 不重复执行（重试不产生重复提交）。执行隔离与冲突中止
// 口径同 mergeIsolatedIntoMain；返回 { ok, commitHash, replayedHash, mainSha, replays,
// alreadyIncluded? }。
export function i_mergeDocsCommitIntoMain(root, { versionId, commitHash, replays = [], docFiles = [], extraCommits = [] } = {}) {
  if (!i_isGitRepo(root)) throw new i_AtbError('项目不是 git 仓库：请先初始化 git（可经 atb init），再合并文档');
  const targetBranch = i_resolveMainBranch(root) || 'main';
  const h = String(commitHash || '').trim().toLowerCase();
  if (!/^[0-9a-f]{40}$/.test(h)) throw new i_AtbError('文档合并缺少有效的文档提交号（40 位提交号）');
  f_gitOk(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${targetBranch}`], `${targetBranch} 分支不存在`);
  const probe = f_gitRaw(root, ['rev-parse', '--verify', '--quiet', `${h}^{commit}`]);
  if (probe.status !== 0) throw new i_AtbError(`文档提交不存在：${h.slice(0, 12)}`);
  const knownReplays = (Array.isArray(replays) ? replays : [])
    .filter((r) => r && r.original && r.replayed)
    .map((r) => ({ original: String(r.original).toLowerCase(), replayed: String(r.replayed).toLowerCase() }));
  const known = new Map(knownReplays.map((r) => [r.original, r.replayed]));
  // REQ-20261201-007：随文档提交一起重放进 main 的附加提交（技能文档提交）——[{ hash, files, label }]。
  // 只重放尚不在 main 上的；重放证据并入返回值 replays（itemId = label）。
  const extras = (Array.isArray(extraCommits) ? extraCommits : [])
    .filter((c) => c && /^[0-9a-f]{40}$/i.test(String(c.hash || '')))
    .map((c) => ({ hash: String(c.hash).toLowerCase(), files: (Array.isArray(c.files) ? c.files : []).map(String), label: String(c.label || 'extra') }))
    .filter((c) => !(known.get(c.hash) && f_isAncestorOf(root, known.get(c.hash), targetBranch)) && !f_isAncestorOf(root, c.hash, targetBranch));
  const replayExtras = (wt) => {
    const rows = [];
    for (const c of extras) {
      const knownReplayed = known.get(c.hash);
      if (knownReplayed && f_isAncestorOf(root, knownReplayed, targetBranch)) { rows.push({ itemId: c.label, original: c.hash, replayed: knownReplayed }); continue; }
      const pickExtra = f_gitRaw(wt, ['cherry-pick', '-x', c.hash]);
      if (pickExtra.status === 0) {
        rows.push({ itemId: c.label, original: c.hash, replayed: String(f_gitRaw(wt, ['rev-parse', 'HEAD']).stdout || '').trim().toLowerCase() });
        continue;
      }
      // 冲突兜底：按文件完整路径从该提交树中检出内容（技能文档带目录，不能用 basename），重建重放提交
      f_gitRaw(wt, ['cherry-pick', '--abort']);
      const treeFiles = new Set(String(f_gitRaw(root, ['ls-tree', '--name-only', '-r', c.hash]).stdout || '').split('\n').map((s) => s.trim()).filter(Boolean));
      const files = c.files.filter((f) => treeFiles.has(f));
      if (!files.length) throw new i_AtbError(`附加文档提交重放冲突（提交 ${c.hash.slice(0, 12)}）：${(String(pickExtra.stderr || pickExtra.stdout || '').split('\n').filter(Boolean)[0] || '冲突').slice(0, 200)}`);
      f_gitOk(wt, ['checkout', c.hash, '--', ...files], '检出附加文档内容');
      if (f_gitRaw(wt, ['diff', '--cached', '--quiet']).status !== 0) {
        f_gitOk(wt, ['commit', '-m', `docs: ${c.label} ${versionId || ''}（重放 ${c.hash.slice(0, 12)}）`.trim()], '提交附加文档重放');
      }
      rows.push({ itemId: c.label, original: c.hash, replayed: String(f_gitRaw(wt, ['rev-parse', 'HEAD']).stdout || '').trim().toLowerCase() });
    }
    return rows;
  };
  const withExtras = (r, wt) => {
    const extraRows = replayExtras(wt);
    if (!extraRows.length) return r;
    const mainSha = String(f_gitRaw(wt, ['rev-parse', targetBranch]).stdout || '').trim().toLowerCase();
    return { ...r, mainSha, replays: [...r.replays, ...extraRows] };
  };
  const evidence = () => [{ itemId: 'docs', original: h, replayed: known.get(h) || h }, ...extras.map((c) => ({ itemId: c.label, original: c.hash, replayed: known.get(c.hash) || c.hash }))];
  // 幂等：该文档提交此前已重放且重放提交在 main → 不重复 cherry-pick
  const replayedKnown = known.get(h);
  if (replayedKnown && f_isAncestorOf(root, replayedKnown, targetBranch) && !extras.length) {
    return { ok: true, alreadyIncluded: true, commitHash: h, replayedHash: replayedKnown, replays: evidence() };
  }
  // 幂等：原始文档提交已在 main（旧流程先文档后合并的存量计划）→ 不重放
  if (f_isAncestorOf(root, h, targetBranch) && !extras.length) {
    return { ok: true, alreadyIncluded: true, commitHash: h, replayedHash: h, replays: evidence() };
  }
  const wt = path.join(f_realTmpdir(), `atb-docmerge-${versionId || 'v'}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const r = f_gitRaw(root, ['worktree', 'add', wt, targetBranch]);
  if (r.status !== 0) {
    const detail = String(r.stderr || r.stdout || '').split('\n').filter(Boolean).slice(0, 3).join('；');
    throw new i_AtbError(`创建文档合并工作树失败：${detail}`.slice(0, 300));
  }
  try {
    const pick = f_gitRaw(wt, ['cherry-pick', '-x', h]);
    if (pick.status === 0) {
      const replayedHash = String(f_gitRaw(wt, ['rev-parse', 'HEAD']).stdout || '').trim().toLowerCase();
      const mainSha = String(f_gitRaw(wt, ['rev-parse', targetBranch]).stdout || '').trim().toLowerCase();
      return withExtras({
        ok: true,
        commitHash: h,
        replayedHash,
        mainSha,
        replays: [{ itemId: 'docs', original: h, replayed: replayedHash }],
      }, wt);
    }
    // 冲突兜底（存量「先文档后合并」计划的增量文档提交，其差异基于上一文档提交而 main
    // 尚无基础文件，补丁形态无法直接重放）：abort 后按文档白名单从该提交**树中**检出全部
    // 文档内容（增量提交的树含此前文档提交的全部文件；白名单防止把 dev 上的业务文件带进
    // main）落到 main，并以「docs: 发布文档 <计划号>（重放 <short>）」建重放提交——文档
    // 合并的语义是文档内容进入 main（非逐行补丁），内容与文档提交时点一致，重放证据可溯。
    f_gitRaw(wt, ['cherry-pick', '--abort']);
    const whitelist = (Array.isArray(docFiles) ? docFiles : []).map((f) => path.basename(String(f || ''))).filter(Boolean);
    const treeFiles = new Set(String(f_gitRaw(root, ['ls-tree', '--name-only', '-r', h]).stdout || '')
      .split('\n').map((s) => s.trim()).filter(Boolean));
    const files = (whitelist.length ? whitelist : [...treeFiles]).filter((f) => treeFiles.has(f));
    if (!files.length) {
      const detail = String(pick.stderr || pick.stdout || '').split('\n').filter(Boolean).slice(0, 3).join('；');
      throw new i_AtbError(`文档合并冲突（提交 ${h.slice(0, 12)}）：${(detail || '冲突').slice(0, 300)}`.slice(0, 400));
    }
    f_gitOk(wt, ['checkout', h, '--', ...files], '检出文档内容');
    const diff = f_gitRaw(wt, ['diff', '--cached', '--quiet']);
    if (diff.status === 0) {
      // 内容已与 main 一致（等价已合入）：不制造空提交
      const mainSha = String(f_gitRaw(wt, ['rev-parse', targetBranch]).stdout || '').trim().toLowerCase();
      return withExtras({ ok: true, alreadyIncluded: true, commitHash: h, replayedHash: mainSha, mainSha, replays: [{ itemId: 'docs', original: h, replayed: mainSha }] }, wt);
    }
    f_gitOk(wt, ['commit', '-m', `docs: 发布文档 ${versionId || ''}（重放 ${h.slice(0, 12)}）`.trim()], '提交文档重放');
    const replayedHash = String(f_gitRaw(wt, ['rev-parse', 'HEAD']).stdout || '').trim().toLowerCase();
    const mainSha = String(f_gitRaw(wt, ['rev-parse', targetBranch]).stdout || '').trim().toLowerCase();
    return withExtras({
      ok: true,
      commitHash: h,
      replayedHash,
      mainSha,
      replays: [{ itemId: 'docs', original: h, replayed: replayedHash }],
    }, wt);
  } finally {
    const rm = f_gitRaw(root, ['worktree', 'remove', '--force', wt]);
    if (rm.status !== 0) f_gitRaw(root, ['worktree', 'prune']);
  }
}

// 受限写（正式发布第一步）：把本地主分支（解析结果 main / master）推送到所选远端。
// 只推主分支本身（不推 dev、不强推、不 --force）；失败抛错由调用方保留重试入口。
export function i_pushMainBranch(root, { remote } = {}) {
  if (!i_isGitRepo(root)) throw new i_AtbError('项目不是 git 仓库：请先初始化 git（可经 atb init），再推送主分支');
  const rm = String(remote || '').trim();
  if (!REF_RE.test(rm)) throw new i_AtbError(`远端名不合法：${rm || '（空）'}`);
  if (!f_remoteNames(root).includes(rm)) throw new i_AtbError(`远端 ${rm} 未配置（git remote add ${rm} <url>）`);
  const targetBranch = i_resolveMainBranch(root) || 'main';
  f_gitOk(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${targetBranch}`], `${targetBranch} 分支不存在`);
  const sha = f_gitOk(root, ['rev-parse', `refs/heads/${targetBranch}`], '读取主分支头').trim();
  const r = f_gitRaw(root, ['push', rm, `refs/heads/${targetBranch}:refs/heads/${targetBranch}`]);
  if (r.status !== 0) {
    const detail = String(r.stderr || r.stdout || '').split('\n').filter(Boolean).slice(0, 4).join('；');
    throw new i_AtbError(`推送主分支 ${targetBranch} 到 ${rm} 失败：${detail}`.slice(0, 400));
  }
  return { ok: true, remote: rm, branch: targetBranch, sha };
}

// 只读（官网检测事实源）：读取官网仓库本地主分支提交（新→旧），主分支解析沿用 main 优先、
// 仅无 main 时回退 master 的兼容规则；返回逐提交提交者时间（%cI，降低变基保留旧作者日期的
// 漏检）。不 fetch、不触碰远端。
export function i_siteMainLog(siteRoot, { limit = 200 } = {}) {
  if (!i_isGitRepo(siteRoot)) throw new i_AtbError('官网目录不是 git 仓库，无法读取本地主分支提交');
  const branch = i_resolveMainBranch(siteRoot);
  if (!branch) throw new i_AtbError('官网仓库缺少本地 main / master 分支，无法检测');
  f_gitOk(siteRoot, ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], '官网主分支不存在');
  const n = Math.max(1, Math.min(5000, Math.floor(Number(limit) || 200)));
  const out = f_gitOk(siteRoot, ['log', branch, '-n', String(n), '--format=%H%x09%cI%x09%s'], '读取官网提交记录');
  const commits = [];
  for (const line of out.split('\n')) {
    if (!line.trim()) continue;
    const [hash, committerDate, ...rest] = line.split('\t');
    commits.push({ hash, committerDate, subject: rest.join('\t') });
  }
  return { branch, commits };
}

// 只读：证据有效性（官网历史改写 / 证据被移除后退回等待并解释原因）。
export function i_siteEvidenceReachable(siteRoot, hash, branch) {
  if (!i_isGitRepo(siteRoot) || !hash) return false;
  const b = branch || i_resolveMainBranch(siteRoot);
  if (!b) return false;
  return f_isAncestorOf(siteRoot, hash, b);
}

// ---------- BUG-20260928-003：发布文档引用的本地图片随文档一并提交 ----------
// 口径对齐 BUG-20260927-001（state-guard 静态解析）：仅认相对引用（scheme://、协议相对 //、
// 绝对路径、锚点一律不算，decodeURIComponent 容错），解析须落在项目根内、扩展名在图片白名单
// 内，且不入受保护源码目录与看板目录 agent-team-board/——源码 / 应用数据不能借「文档引用」
// 进入图片通道。与守卫的两点预期差异：① 解析对象是本次提交清单内的全部 .md 文档（含语言
// 变体——它们本就在发布提交范围内，其引用的图片同样需要入库，否则发布渲染破图）；② 仅并入
// 磁盘存在且未被 .gitignore 忽略的文件（缺图不阻断文档提交、被忽略图片不强收入库，均交由
// 用户自查）。正则与白名单同 state-guard 保持一致。
const DOC_IMAGE_EXT_RE = /\.(?:png|jpe?g|gif|webp|svg|avif|ico|bmp|apng)$/i;
const DOC_IMAGE_FORBIDDEN_TOP_DIRS = ['scripts', 'commands', 'skills', 'hooks', '.zcode-plugin', '.codex-plugin', 'assets', 'agent-team-board'];

// 提取文档正文里的本地引用候选：Markdown ![alt](src "title")（src 可 <尖括号> 包裹）与
// HTML <img src=…>（与 state-guard localImageRefsOf 同款正则）。
function f_docLocalImageRefs(text) {
  const refs = [];
  const srcOf = (raw) => {
    const s = String(raw || '').trim();
    return s.startsWith('<') && s.endsWith('>') ? s.slice(1, -1) : s;
  };
  for (const m of String(text || '').matchAll(/!\[[^\]]*\]\(\s*(<[^>]*>|[^)\s]+)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g)) {
    refs.push(srcOf(m[1]));
  }
  for (const m of String(text || '').matchAll(/<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    refs.push(m[1] || m[2] || m[3]);
  }
  return refs.filter(Boolean);
}

// 引用 → 项目根内相对 posix 路径；不是本地图片引用（带 scheme、//、/、# 开头、逃逸项目根、
// 非图片扩展名、落点在受保护源码目录 / 看板目录）返回 null。
function f_docImageRefRel(root, rawRef) {
  let ref = String(rawRef || '').trim();
  if (!ref) return null;
  try { ref = decodeURIComponent(ref); } catch { ref = String(rawRef || '').trim(); } // 含非法 % 序列：保留原文按未解码判定
  if (/^[a-z][a-z0-9+.-]*:/i.test(ref)) return null; // https: / data: / mailto: 等带 scheme
  if (ref.startsWith('//') || ref.startsWith('/') || ref.startsWith('#')) return null;
  const relPosix = path.relative(root, path.resolve(root, ref)).split(path.sep).join('/');
  if (!relPosix || relPosix === '..' || relPosix.startsWith('../')) return null; // 逃逸项目根
  if (!DOC_IMAGE_EXT_RE.test(relPosix)) return null; // 仅图片扩展名
  if (DOC_IMAGE_FORBIDDEN_TOP_DIRS.includes(relPosix.split('/')[0])) return null; // 源码 / 看板数据不入范围
  return relPosix;
}

// 汇总：docFiles（根第一层 .md 清单）正文引用、磁盘存在且未被 .gitignore 忽略的本地图片
// 相对 posix 清单（去重保序）。check-ignore 逐文件按退出码判定（0 = 被忽略 → 跳过，
// 不强收入库、尊重忽略意图，也不因 add 失败阻断整个发布文档提交；其余一律并入）。
function f_docReferencedImages(root, docFiles) {
  const rels = new Set();
  for (const name of docFiles) {
    let text = '';
    try {
      if (!fs.statSync(path.join(root, name)).isFile()) continue;
      text = fs.readFileSync(path.join(root, name), 'utf8');
    } catch { continue; } // 单个文档缺失 / 损坏不影响其余
    for (const raw of f_docLocalImageRefs(text)) {
      const rel = f_docImageRefRel(root, raw);
      if (!rel) continue;
      try { if (fs.statSync(path.join(root, rel)).isFile()) rels.add(rel); } catch { continue; } // 缺图（文档引用但磁盘不存在）：不入清单
    }
  }
  return [...rels].filter((rel) => f_gitRaw(root, ['check-ignore', '--quiet', '--', rel]).status !== 0);
}

// 受限写（REQ-20261201-007 技能文档提交）：把文档合并时已接受的技能文档建议写入磁盘，并在
// 当前分支单独提交一笔（pathspec 限定这些技能文档，不夹带其他改动；无变化不制造空提交，返回
// noop）。changes = [{ file, content }]（file 为项目根内相对路径，带目录）。写入前由调用方
// 完成「原文片段恰好出现一次」的校验，本函数只负责落盘与提交。
export function i_commitSkillDocs(root, { message, changes = [] } = {}) {
  const list = (Array.isArray(changes) ? changes : []).filter((c) => c && typeof c.file === 'string' && c.file && typeof c.content === 'string');
  if (!list.length) return { ok: true, noop: true, files: [] };
  if (!i_isGitRepo(root)) throw new i_AtbError('项目不是 git 仓库：请先初始化 git（可经 atb init），再提交技能文档');
  const files = [...new Set(list.map((c) => c.file))];
  for (const c of list) fs.writeFileSync(path.join(root, c.file), c.content);
  f_gitOk(root, ['add', '--', ...files], '暂存技能文档');
  const diff = f_gitRaw(root, ['diff', '--cached', '--quiet', '--', ...files]);
  if (diff.status === 0) return { ok: true, noop: true, files };
  f_gitOk(root, ['commit', '-m', String(message || 'docs: 技能文档'), '--', ...files], '提交技能文档');
  const commitHash = f_gitOk(root, ['rev-parse', 'HEAD'], '读取技能文档提交').trim();
  return { ok: true, noop: false, files, commitHash };
}

// 受限写（文档提交）：只提交给定清单（REQ-20260921-010 起由调用方按语言集展开，如
// cn,en,fr → 4 × 3 共 12 个 <KEY>[_<lang>].md）中已存在的文件——git add 与 git commit
// 均按 pathspec 限定，绝不夹带业务源码或其他工作区修改；无变化时不制造空提交（noop）。
// BUG-20260928-003：本次提交文档正文引用的本地图片并入 git add / git commit pathspec 与
// noop 判定的 diff 范围（文档无变化但图片新增 / 修改仍产生提交，保证发布渲染不破图）；
// 返回值 images = 并入的图片清单，files / hashes 仍为 .md 文档（recordDocsCommit 对文件名
// 有发布文档白名单校验，图片不得混入）。files 缺省保留旧八字节点号清单（兼容既有调用方）。
// 返回逐文件内容 sha256（供 recordDocsCommit 固化「提交时点磁盘内容」基准）。
export function i_commitPublishDocs(root, { message, files } = {}) {
  const DOC_FILES = Array.isArray(files) && files.length
    ? [...new Set(files.map((f) => path.basename(String(f || ''))))]
    : ['README.md', 'README.en.md', 'CHANGELOG.md', 'CHANGELOG.en.md', 'FEATURES.md', 'FEATURES.en.md', 'AGENTS.md', 'AGENTS.en.md'];
  if (!i_isGitRepo(root)) throw new i_AtbError('项目不是 git 仓库：请先初始化 git（可经 atb init），再提交文档');
  const existing = DOC_FILES.filter((f) => fs.existsSync(path.join(root, f)));
  if (!existing.length) throw new i_AtbError('尚无已编写的发布文档（先保存至少一个文档再提交）');
  const images = f_docReferencedImages(root, existing);
  const scope = [...existing, ...images];
  f_gitOk(root, ['add', '--', ...scope], '暂存发布文档');
  const diff = f_gitRaw(root, ['diff', '--cached', '--quiet', '--', ...scope]);
  if (diff.status === 0) return { ok: true, noop: true, files: existing, images, hashes: null };
  f_gitOk(root, ['commit', '-m', String(message || 'docs: 发布文档'), '--', ...scope], '提交发布文档');
  const commitHash = f_gitOk(root, ['rev-parse', 'HEAD'], '读取文档提交').trim();
  const hashes = {};
  for (const f of existing) {
    hashes[f] = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex');
  }
  return { ok: true, noop: false, commitHash, files: existing, images, hashes };
}
