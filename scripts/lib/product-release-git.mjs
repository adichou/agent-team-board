// REQ-20260915-002 产品发布 Git 执行层（product-release-git）—— server.mjs / 流水线使用。
// 全部本机 git，exec 注入（真实执行器来自 release-git realExec；测试注入同步 wrapper）。
// 口径（README §2~§3）：
//   - 源码远端自动解析：origin 优先 → 唯一远端；多远端无 origin 视为歧义明确阻塞；
//   - 发布源码 SHA 必须与冻结的 main 分支头一致并验证包含计划条目（不冒充、不悄悄换 SHA）；
//   - 额外提交如实归集（main 上不在计划条目祖先内的提交，剔除本 BLD 的 build 合并提交），
//     不隐去合并带入的额外变更；
//   - 切 main 前工作区必须干净（看板数据目录除外，与 REL 口径一致）；不自动暂存/丢弃/强切；
//   - main/dev 双分支一次 --atomic 推送；核验远端两分支 SHA 与冻结值一致；不 force、
//     不回退为可能仅成功一个分支的两次推送；推送超时先查询远端再判定。

import { i_AtbError } from './core.mjs';
import { i_sanitizeRemoteUrl } from './release-store.mjs';

// 阶段级错误（kind 供流水线与前端分流：dirty / occupied / plan-stale / no-remote /
// ambiguous-remote / push-rejected / verify-mismatch / git-error）
class f_ProductGitError extends i_AtbError {
  constructor(message, kind = 'git-error', extra = null) {
    super(message);
    this.kind = kind;
    this.extra = extra;
  }
}

const f_head = (s, n = 4) => String(s || '').trim().split('\n').filter(Boolean).slice(0, n).join('；');
const f_out = (r) => String(r.stdout || '').trim();

async function f_ok(exec, projectRoot, args, label) {
  const r = await exec('git', args, { cwd: projectRoot });
  if (r.code !== 0) {
    throw new f_ProductGitError(`${label || `git ${args[0]}`}失败：${f_head(r.stderr || r.stdout)}`, 'git-error');
  }
  return f_out(r);
}

async function f_maybe(exec, projectRoot, args) {
  try {
    return await f_ok(exec, projectRoot, args, null);
  } catch {
    return null;
  }
}

/* ---------- 只读事实收集 ---------- */

// 源码远端解析：origin 优先 → 唯一远端；无远端 / 多远端无 origin → 明确阻塞（不猜）
export async function i_resolveSourceRemote(projectRoot, exec) {
  const raw = await f_maybe(exec, projectRoot, ['remote']);
  const remotes = f_out({ stdout: raw }).split('\n').map((s) => s.trim()).filter(Boolean);
  if (!remotes.length) {
    throw new f_ProductGitError('产品源码仓库未配置远端（git remote add origin <url>）：发布需将 main/dev 推送到源码远端', 'no-remote');
  }
  let remote = null;
  if (remotes.includes('origin')) remote = 'origin';
  else if (remotes.length === 1) remote = remotes[0];
  if (!remote) {
    throw new f_ProductGitError(
      `源码远端存在歧义：配置了多个远端（${remotes.join('、')}）且无 origin。请在仓库保留唯一远端或配置 origin 后再发布`,
      'ambiguous-remote',
      { candidates: remotes },
    );
  }
  const urlRaw = await f_maybe(exec, projectRoot, ['remote', 'get-url', remote]);
  if (urlRaw == null) {
    throw new f_ProductGitError(`读取远端 ${remote} 地址失败`, 'no-remote');
  }
  return { remote, url: urlRaw, sanitizedUrl: i_sanitizeRemoteUrl(urlRaw) };
}

// 本地分支头（缺失 → null）
export async function i_branchHead(projectRoot, exec, branch) {
  const sha = await f_maybe(exec, projectRoot, ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}^{commit}`]);
  return sha ? sha.toLowerCase() : null;
}

// 条目包含性：每个计划条目的全部 commit 必须是 main 的祖先（发布范围确实包含计划条目）。
// REQ-20260920-003：隔离合并以 cherry-pick 重放提交进入 main，原始 commit 不再是祖先——
// 认可「原始提交为祖先」或「记录的重放提交（replays: original → replayed）为祖先」两种证据。
// BUG-20260921-015：一条目多提交——按 commits 全量逐提交核验（旧快照仅 commit 时兜底
// [commit]），任一提交缺失即该条目计入 missing。
export async function i_verifyItemsOnMain(projectRoot, exec, items, mainSha, replays = []) {
  const rs = new Map((Array.isArray(replays) ? replays : [])
    .filter((r) => r && r.original && r.replayed)
    .map((r) => [String(r.original).toLowerCase(), String(r.replayed).toLowerCase()]));
  const missing = [];
  for (const it of items) {
    const commits = [...new Set((Array.isArray(it?.commits) && it.commits.length ? it.commits : [it?.commit])
      .map((c) => String(c || '').trim().toLowerCase()).filter(Boolean))];
    let f_ok = commits.length > 0;
    for (const c of commits) {
      let one = false;
      try {
        const r = await exec('git', ['merge-base', '--is-ancestor', c, String(mainSha)], { cwd: projectRoot });
        one = r.code === 0;
      } catch { one = false; }
      if (!one && rs.has(c)) {
        try {
          const r2 = await exec('git', ['merge-base', '--is-ancestor', rs.get(c), String(mainSha)], { cwd: projectRoot });
          one = r2.code === 0;
        } catch { one = false; }
      }
      if (!one) { f_ok = false; break; }
    }
    if (!f_ok) missing.push(it.itemId);
  }
  return { ok: missing.length === 0, missing };
}

// 额外提交：main 上不在任何计划条目 commit 祖先内的提交（基线与计划外直接提交均计入，如实展示），
// 剔除本 BLD 的 build 合并提交（build: … 合并 …（BLD-…）——build-git 生成口径）。
export async function i_collectExtraCommits(projectRoot, exec, { mainSha, itemCommits, replayCommits = [], bldId, limit = 50 }) {
  // REQ-20260920-003：重放提交同样从额外提交中剔除（它们就是计划条目本身的重放证据，非范围外变更）
  const args = ['log', mainSha, '--not', ...itemCommits.map(String), ...replayCommits.map(String), '--format=%H%x09%h%x09%an%x09%aI%x09%s'];
  let raw = '';
  try {
    raw = await f_ok(exec, projectRoot, args, '归集额外提交');
  } catch {
    return [];
  }
  const mergePattern = new RegExp(`^build: .+合并 .+（${String(bldId).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}）$`);
  const extras = [];
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    const [hash, short, author, date, ...rest] = line.split('\t');
    const subject = rest.join('\t');
    if (mergePattern.test(subject)) continue; // 本 BLD 合并提交不计入
    extras.push({ hash, short, author, date, subject });
    if (extras.length >= limit) break;
  }
  return extras;
}

// 冻结源码文件读取（预检识别用，只读不建工作树）：返回内容或 null
export async function i_readFrozenFile(projectRoot, exec, sha, relPath) {
  const r = await exec('git', ['show', `${sha}:${relPath}`], { cwd: projectRoot });
  return r.code === 0 ? String(r.stdout || '') : null;
}

// 工作区脏文件（看板数据目录除外，与 REL local-precheck 同口径）。
// 注意：porcelain 首行形如「 M path」（XY 两字符 + 空格），不能对整段 stdout 做 trim
// （会吃掉首行前导空格导致路径错位）——只按行解析。
export async function i_worktreeDirtyFiles(projectRoot, exec) {
  const r = await exec('git', ['status', '--porcelain'], { cwd: projectRoot });
  if (r.code !== 0) {
    throw new f_ProductGitError(`检查工作区失败：${f_head(r.stderr || r.stdout)}`, 'git-error');
  }
  const BOARD_DIR = 'agent-team-board/'; // REQ-20260916-007：新板根（runtime 被忽略，实际豁免 data/ 用户文档与迁移过渡路径）
  return String(r.stdout || '').split('\n').filter(Boolean).filter((line) => {
    let p = line.slice(3).trim();
    if (p.startsWith('"') && p.endsWith('"')) p = p.slice(1, -1);
    if (p.includes(' -> ')) p = p.split(' -> ').pop().trim();
    // 根 .gitignore 豁免：atb 幂等追加的 runtime 忽略行属看板自身写入（与 REL 流水线同口径）
    const boardOwned = p.startsWith(BOARD_DIR) || BOARD_DIR.startsWith(`${p}/`) || p === '.gitignore';
    return !boardOwned;
  }).map((line) => line.slice(3).trim());
}

/* ---------- 写操作（受限） ---------- */

// 切主分支并核对 HEAD：工作区不干净 / 分支被其他 worktree 占用 / 主分支已前进 → 明确阻塞；
// 成功后工作目录保持在主分支（README：发布执行后源码工作目录保持在主分支）。
// REQ-20260916-005：mainBranch 按主分支解析结果传入（仅 master 历史仓库为 'master'）；
// 缺省 'main'（旧调用兼容）。
export async function i_switchMainVerifyHead(projectRoot, exec, { expectedMainSha, mainBranch = 'main' }) {
  const dirty = await i_worktreeDirtyFiles(projectRoot, exec);
  if (dirty.length) {
    throw new f_ProductGitError(
      `工作区有未提交修改（${dirty.slice(0, 5).join('、')}${dirty.length > 5 ? ' 等' : ''}）：请先完成提交后再发布（系统不自动 add/commit/stash/丢弃改动）`,
      'dirty',
      { files: dirty.slice(0, 20) },
    );
  }
  const current = await f_maybe(exec, projectRoot, ['branch', '--show-current']);
  if (current !== mainBranch) {
    const r = await exec('git', ['checkout', mainBranch], { cwd: projectRoot });
    if (r.code !== 0) {
      const text = `${r.stderr || ''}${r.stdout || ''}`;
      const kind = /already (checked out|used)/i.test(text) ? 'occupied' : 'checkout-failed';
      throw new f_ProductGitError(
        kind === 'occupied'
          ? `${mainBranch} 分支正被其他工作树（worktree）占用：请先移除占用的工作树或在其内完成操作（不强切）`
          : `切换 ${mainBranch} 失败：${f_head(text)}`,
        kind,
      );
    }
  }
  const headNow = (await f_ok(exec, projectRoot, ['rev-parse', 'HEAD'], `读取 ${mainBranch} HEAD`)).toLowerCase();
  if (headNow !== String(expectedMainSha).toLowerCase()) {
    throw new f_ProductGitError(
      `${mainBranch} 分支头已前进（当前 ${headNow.slice(0, 8)} ≠ 冻结 ${String(expectedMainSha).slice(0, 8)}）：不能把旧计划 SHA 冒充当前 ${mainBranch} 发布，请重新冻结后再启动`,
      'plan-stale',
      { current: headNow, frozen: String(expectedMainSha).toLowerCase() },
    );
  }
  return { ok: true, previousBranch: current };
}

// 主分支/dev 双分支一次原子推送（--atomic；任一被拒整体失败，不回退为两次推送）
// REQ-20260916-005：mainBranch 按解析结果传入（回退 master 场景推送 master + dev）。
export async function i_atomicPushBranches(projectRoot, exec, { remote, mainBranch = 'main' }) {
  const r = await exec('git', ['push', '--atomic', remote, mainBranch, 'dev'], { cwd: projectRoot, timeoutMs: 300000 });
  if (r.code !== 0) {
    const text = `${r.stderr || ''}${r.stdout || ''}`;
    if (/atomic/i.test(text) && /disable|unsupported|advertise/i.test(text)) {
      throw new f_ProductGitError(`远端不支持 atomic 推送：${mainBranch}/dev 无法原子同批发布，已阻塞（不回退为可能仅成功一个分支的两次推送）`, 'atomic-unsupported');
    }
    throw new f_ProductGitError(`推送被拒（${mainBranch}/dev 原子推送失败，不 force）：${f_head(text)}`, 'push-rejected');
  }
  return { ok: true, note: f_head(r.stderr || r.stdout || '推送完成', 6) };
}

// 远端核验：主分支/dev 两分支 SHA 必须都等于冻结值（单分支一致不算完成）
// REQ-20260916-005：mainBranch 按解析结果传入（回退 master 场景核验 refs/heads/master）。
export async function i_verifyRemoteBranches(projectRoot, exec, { remote, mainSha, devSha, mainBranch = 'main' }) {
  const r = await exec('git', ['ls-remote', remote, `refs/heads/${mainBranch}`, 'refs/heads/dev'], { cwd: projectRoot, timeoutMs: 30000 });
  if (r.code !== 0) {
    throw new f_ProductGitError(`核验读取远端失败：${f_head(r.stderr || r.stdout)}`, 'verify-unreachable');
  }
  const actual = {};
  for (const line of String(r.stdout || '').trim().split('\n').filter(Boolean)) {
    const [oid, ref] = line.split('\t');
    actual[ref] = oid ? oid.toLowerCase() : null;
  }
  const mainOk = actual[`refs/heads/${mainBranch}`] === String(mainSha).toLowerCase();
  const devOk = actual['refs/heads/dev'] === String(devSha).toLowerCase();
  if (!mainOk || !devOk) {
    const bad = [!mainOk && mainBranch, !devOk && 'dev'].filter(Boolean);
    throw new f_ProductGitError(
      `远端核验不一致（${bad.join('、')}）：${mainBranch} 实际 ${actual[`refs/heads/${mainBranch}`] ? actual[`refs/heads/${mainBranch}`].slice(0, 8) : '（不存在）'} / dev 实际 ${actual['refs/heads/dev'] ? actual['refs/heads/dev'].slice(0, 8) : '（不存在）'}。双分支一致才算完成，可重试（重试先查询远端）`,
      'verify-mismatch',
      { actual },
    );
  }
  return { ok: true, actual };
}

// 只读推送预演（预检用：dry-run 不产生远端更新）
// REQ-20260916-005：mainBranch 按解析结果传入（回退 master 场景预演 master + dev）。
export async function i_precheckAtomicPushDryRun(projectRoot, exec, { remote, mainBranch = 'main' }) {
  const r = await exec('git', ['push', '--dry-run', '--atomic', remote, mainBranch, 'dev'], { cwd: projectRoot, timeoutMs: 60000 });
  if (r.code !== 0) {
    const text = `${r.stderr || ''}${r.stdout || ''}`;
    if (/atomic/i.test(text) && /disable|unsupported|advertise/i.test(text)) {
      throw new f_ProductGitError(`远端不支持 atomic 推送（dry-run 探测）：${mainBranch}/dev 无法原子同批发布，预检阻塞`, 'atomic-unsupported');
    }
    throw new f_ProductGitError(`推送预演失败（不推送）：${f_head(text)}`, 'dry-run-failed');
  }
  return { ok: true };
}
