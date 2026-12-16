// REQ-20260913-001 构建模块 Git 执行层（build-git）—— server.mjs 使用，git 一律经 lite-child_process 门面
//（默认原样本机 spawnSync，测试可 mock 后由 lite-cmd-git 命令集接管）。
// 只提供 design.md 落定的六类操作：分支列表（只读）、分支提交记录（只读）、同步远端
//（受限写：BUG-20260914-011 起 = fetch --all --prune 后推送除主分支外的本地开发分支，
// 使本地与远端记录一致；主分支归发布模块，不在此推送）、推送分支 push（受限写，首推建立
// 上游）、发布文档提交重放入主分支（受限写：临时工作树隔离 cherry-pick -x 重放 + 冲突即 abort，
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

/* ---------- REQ-20260920-003 发布流程：dev 前置 / 主分支推送 / 官网读取 ---------- */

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
// 受限写（REQ-20260926-002 文档合并）：把审核通过的发布文档提交（dev 上的 docs: 提交）
// cherry-pick 重放入主分支（-x 保留溯源），返回重放提交与重放证据供 build-store.recordDocsMerge
// 落账。幂等：原始提交已是 main 祖先（旧流程文档随功能先合入）或既有重放证据显示已重放且
// 重放提交在 main → alreadyIncluded 不重复执行（重试不产生重复提交）。执行隔离与冲突中止
// 口径同隔离工作树执行；返回 { ok, commitHash, replayedHash, mainSha, replays,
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
