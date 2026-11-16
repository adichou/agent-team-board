// REQ-20260915-002 产品发布流水线（product-release-pipeline）—— server.mjs / 测试使用。
// 六阶段：sync-source（切主分支 + 主分支/dev --atomic 推送 + 远端核验）→ webapp-build
//（冻结源码隔离 worktree 构建）→ webapp-verify（本机部署 + 可用性/版本回验）→ site-materials
//（中英文材料核验）→ site-deploy（官网本机部署）→ site-verify（中英文页面/链接/语言入口回验）。
// REQ-20260916-005：主分支统一解析（优先 main，本地仅 master 的历史仓库以 master 为
// 主分支）——冻结 SHA、切换、原子推送与核验均按解析结果取用（frozen.mainBranch 落库，
// 旧 run 无该字段时缺省 main，行为不变）。
// 语义边界：
//   - 预检全只读（dry-run 不推送、不上传、不部署、不构建）；
//   - 启动前预检必须新鲜（冻结输入变化 → 重新预检并展示新计划；main 前进可重新冻结）；
//   - 构建只使用冻结 main 源码（隔离 worktree），不从 dev 构建；执行后源码工作目录保持在 main；
//   - 部署为本机 127.0.0.1 静态服务（自动分配端口），部署命令成功不等于上线，以本机入口
//     与版本回验结果为准；缺少执行支持明确阻塞，不伪报成功；
//   - 部分成功保留各目标真实状态；重试只补未完成阶段（sync-source 重试先查询远端）；
//   - 取消只停后续阶段，已上线目标保留（不宣称撤回）。

import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import http from 'litenvi-node/lite-http.mjs';
import path from 'node:path';
import { i_AtbError } from './core.mjs';
import { i_readModuleConfig } from './release-store.mjs';
import { i_PREL_STATUS_LABEL, i_PRODUCT_STAGES, i_appendProductRunLog, i_listProductRuns, i_mutateProductRun, i_overallStatus, i_pushProductEvidence, i_readProductRun, i_savePrecheck } from './product-release-store.mjs';
import { i_atomicPushBranches, i_branchHead, i_collectExtraCommits, i_precheckAtomicPushDryRun, i_readFrozenFile, i_resolveSourceRemote, i_switchMainVerifyHead, i_verifyItemsOnMain, i_verifyRemoteBranches, i_worktreeDirtyFiles } from './product-release-git.mjs';
import { i_allocLocalPort, i_detectWebAppProfile, i_detectWebAppProfileFrom, i_startStaticServer } from './webapp-profile.mjs';
import { i_checkSiteMaterials, i_safeContentDir } from './site-materials.mjs';

class f_ProductStageError extends i_AtbError {
  constructor(message, kind = 'error', result = null) {
    super(message);
    this.kind = kind;
    this.stageResult = result;
  }
}

/* ---------- 本机部署注册表（服务进程内持有；重启后由 recoverInterrupted 标记可重试） ---------- */

const deployRegistry = new Map(); // runId → { webapp?: serve, site?: serve }



function f_httpGet(url, timeoutMs = 10000) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', (e) => resolve({ status: 0, body: '', error: e.message }));
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, body: '', error: 'timeout' }); });
    req.setTimeout(timeoutMs);
  });
}

/* ---------- 冻结输入收集（预检 / 启动新鲜度共用） ---------- */

// REQ-20260916-005 统一主分支解析（发布流水线版，exec 注入）：优先 main；本地 main 不存在
// 而 master 存在时以 master 为主分支；两者皆无返回 null。口径与 git-flow.resolveMainBranch
// 一致（仅本地 refs 判定、不读远端、并存取 main）。server.mjs 冻结入口与本流水线共用。
export async function i_resolveMainBranchName(projectRoot, exec) {
  for (const name of ['main', 'master']) {
    if (await i_branchHead(projectRoot, exec, name)) return name;
  }
  return null;
}

export async function i_collectCurrentInputs({ dataDir, projectRoot, run, exec }) {
  const mainBranch = await i_resolveMainBranchName(projectRoot, exec);
  const mainSha = await i_branchHead(projectRoot, exec, mainBranch || 'main');
  const devSha = await i_branchHead(projectRoot, exec, 'dev');
  let remote = null;
  try {
    remote = (await i_resolveSourceRemote(projectRoot, exec)).remote;
  } catch { remote = null; }
  const cfg = i_readModuleConfig(dataDir);
  const repoRoot = cfg.homepageRepoRoot || '';
  let homepage = { repoRoot, branch: 'main', contentDir: null };
  if (repoRoot) {
    try {
      homepage = { repoRoot, branch: 'main', contentDir: i_safeContentDir(repoRoot, run.productId) };
    } catch {
      homepage.contentDir = null; // 项目名不安全：显式保持空 contentDir，预检环节给诊断
    }
  }
  const i_materialsFingerprint = homepage.contentDir ? i_materialsFingerprint(homepage.contentDir) : null;
  return { version: run.frozen.version, mainBranch, mainSha, devSha, remote, homepage, materialsFingerprint: i_materialsFingerprint };
}

/* ---------- 预检（全只读） ---------- */

// 从冻结源码识别 Web App 构建方式（git show 读文件，不建工作树）
async function f_detectFrozenWebApp(projectRoot, exec, mainSha) {
  const pkgText = await i_readFrozenFile(projectRoot, exec, mainSha, 'package.json');
  let packageJson = null;
  if (pkgText != null) {
    try { packageJson = JSON.parse(pkgText); } catch { packageJson = null; } // 冻结源码的 package.json 损坏：按缺失处理，交给 Web App 识别诊断
  }
  const indexHtml = await i_readFrozenFile(projectRoot, exec, mainSha, 'index.html');
  return i_detectWebAppProfileFrom({ packageJson, hasIndexHtml: indexHtml != null });
}

function f_homepageRepoValid(repoRoot) {
  if (!repoRoot) return { ok: false, detail: '官网仓库根目录未设置（首次使用请先在设置中配置，保存后返回继续）' };
  if (!fs.existsSync(repoRoot)) return { ok: false, detail: `官网仓库目录不存在：${repoRoot}` };
  const gitDir = path.join(repoRoot, '.git');
  if (!fs.existsSync(gitDir)) return { ok: false, detail: `配置的目录不是 git 仓库：${repoRoot}` };
  return { ok: true, detail: repoRoot };
}

export async function i_runProductPrecheck({ dataDir, projectRoot, runId, exec }) {
  const run = i_readProductRun(dataDir, runId);
  const checks = [];
  const push = (key, label, ok, detail) => checks.push({ key, label, ok: !!ok, detail: String(detail) });
  i_mutateProductRun(dataDir, runId, (r) => { r.status = 'prechecking'; }, { action: 'precheck:start' });
  try {
    // 产品映射与安全子目录
    try {
      const dir = i_safeContentDir(i_readModuleConfig(dataDir).homepageRepoRoot || '/', run.productId);
      push('product-mapping', '产品映射与子目录', true, `产品内容子目录 ${dir}`);
    } catch (e) {
      push('product-mapping', '产品映射与子目录', false, e.message);
    }
    // 源码远端解析
    let remoteInfo = null;
    try {
      remoteInfo = await i_resolveSourceRemote(projectRoot, exec);
      push('source-remote', '源码远端解析', true, `${remoteInfo.remote} → ${remoteInfo.sanitizedUrl}`);
    } catch (e) {
      push('source-remote', '源码远端解析', false, e.message);
    }
    // 本地双分支（REQ-20260916-005：主分支按解析结果取 main 或 master）
    let mainSha = null;
    let devSha = null;
    let mainBranch = null;
    try {
      mainBranch = await i_resolveMainBranchName(projectRoot, exec);
      mainSha = await i_branchHead(projectRoot, exec, mainBranch || 'main');
      devSha = await i_branchHead(projectRoot, exec, 'dev');
      const missing = [mainSha ? null : mainBranch || 'main', devSha ? null : 'dev'].filter(Boolean);
      if (missing.length) throw new i_AtbError(`本地分支缺失：${missing.join('、')}（${mainBranch || 'main'}/dev 双分支推送前置，缺一不可）`);
      push('branches', '本地双分支', true, `${mainBranch || 'main'} ${mainSha.slice(0, 8)} · dev ${devSha.slice(0, 8)}`);
    } catch (e) {
      push('branches', '本地双分支', false, e.message);
    }
    // 工作区干净
    try {
      const dirty = await i_worktreeDirtyFiles(projectRoot, exec);
      if (dirty.length) throw new i_AtbError(`工作区有未提交修改（${dirty.slice(0, 5).join('、')}${dirty.length > 5 ? ' 等' : ''}）：不自动提交/暂存，请先完成提交`);
      push('worktree-clean', '工作区干净', true, '无未提交修改（看板数据目录除外）');
    } catch (e) {
      push('worktree-clean', '工作区干净', false, e.message);
    }
    // 远端可达 + 原子推送预演（dry-run 不推送）+ 冻结一致
    if (remoteInfo) {
      try {
        if (mainSha !== run.frozen.mainSha || devSha !== run.frozen.devSha) {
          throw new i_AtbError(`分支头与冻结不一致：${mainBranch || 'main'} ${mainSha ? mainSha.slice(0, 8) : '—'}/${run.frozen.mainSha.slice(0, 8)} · dev ${devSha ? devSha.slice(0, 8) : '—'}/${run.frozen.devSha.slice(0, 8)}（${mainBranch || 'main'} 前进可重新冻结）`);
        }
        await i_precheckAtomicPushDryRun(projectRoot, exec, { remote: remoteInfo.remote, mainBranch: mainBranch || 'main' });
        push('remote-push', '远端可达与原子推送预演', true, `${remoteInfo.remote} ${mainBranch || 'main'}+dev dry-run 通过（不推送）`);
      } catch (e) {
        push('remote-push', '远端可达与原子推送预演', false, e.message);
      }
    }
    // 条目包含性（发布范围确实包含计划条目）
    try {
      const v = await i_verifyItemsOnMain(projectRoot, exec, run.frozen.items, run.frozen.mainSha, run.frozen.replays);
      if (!v.ok) throw new i_AtbError(`计划条目不在 ${mainBranch || 'main'} 历史内（含重放证据核对）：${v.missing.join('、')}`);
      push('items-contained', '计划条目包含性', true, `${run.frozen.items.length} 个条目均在冻结 ${mainBranch || 'main'} 历史内`);
    } catch (e) {
      push('items-contained', '计划条目包含性', false, e.message);
    }
    // 官网配置与双语材料
    const cfg = i_readModuleConfig(dataDir);
    const hp = f_homepageRepoValid(cfg.homepageRepoRoot || '');
    push('homepage-config', '官网仓库配置', hp.ok, hp.detail);
    if (hp.ok) {
      let contentDir = null;
      try {
        contentDir = i_safeContentDir(cfg.homepageRepoRoot, run.productId);
      } catch (e) {
        push('site-materials', '官网双语材料', false, e.message);
      }
      if (contentDir) {
        const m = i_checkSiteMaterials(contentDir);
        push('site-materials', '官网双语材料', m.ok, m.ok
          ? `中英文 ${m.files.length} 页齐备（指纹 ${String(m.fingerprint).slice(0, 8)}…）`
          : `缺少必备页面：${m.missing.map((x) => `${x.lang}/${x.page}.html（${x.label}）`).join('、')}`);
      }
    }
    // Web App 自动识别（冻结源码）
    try {
      const p = await f_detectFrozenWebApp(projectRoot, exec, run.frozen.mainSha);
      if (!p.detected) throw new i_AtbError(`${p.reason}；诊断：${p.diagnostics.join('；')}`);
      push('webapp-profile', 'Web App 自动识别', true, p.kind === 'static' ? '静态站点：无构建步骤，直接本机服务' : `${p.framework}：${p.buildCommand} → ${p.outputDir}`);
    } catch (e) {
      push('webapp-profile', 'Web App 自动识别', false, e.message);
    }
    // 版本冲突（同产品同版本不得重复发版；创建时已挡，这里兜底）
    const dup = i_listProductRuns(dataDir).find((r) => r.id !== runId && r.productId === run.productId && r.version === run.frozen.version && r.status === 'succeeded');
    push('version-conflict', '版本冲突', !dup, dup ? `已存在成功发布 ${dup.id}` : `版本 ${run.frozen.version} 无冲突`);

    const ok = checks.every((c) => c.ok);
    const i_inputs = await i_collectCurrentInputs({ dataDir, projectRoot, run, exec });
    return i_savePrecheck(dataDir, runId, { ok, checks, inputs: i_inputs });
  } finally {
    i_mutateProductRun(dataDir, runId, (r) => {
      if (r.status === 'prechecking') r.status = 'draft';
    }, { action: 'precheck:done' });
  }
}

/* ---------- 重新冻结（主分支前进后：用当前主分支重新走冻结，不冒充旧 SHA） ---------- */

export async function i_refreezeProductRun({ dataDir, projectRoot, runId, exec }) {
  const run = i_readProductRun(dataDir, runId);
  if (!['draft', 'failed'].includes(run.status)) {
    throw new i_AtbError(`当前状态（${i_PREL_STATUS_LABEL[run.status] || run.status}）不可重新冻结`);
  }
  const remoteInfo = await i_resolveSourceRemote(projectRoot, exec);
  const mainBranch = (await i_resolveMainBranchName(projectRoot, exec)) || 'main';
  const mainSha = await i_branchHead(projectRoot, exec, mainBranch);
  const devSha = await i_branchHead(projectRoot, exec, 'dev');
  if (!mainSha || !devSha) throw new i_AtbError(`${mainBranch}/dev 分支缺失，无法重新冻结`);
  const v = await i_verifyItemsOnMain(projectRoot, exec, run.frozen.items, mainSha, run.frozen.replays);
  if (!v.ok) throw new i_AtbError(`重新冻结失败：计划条目 ${v.missing.join('、')} 不在当前 ${mainBranch} 历史内（含重放证据核对）`);
  const extras = await i_collectExtraCommits(projectRoot, exec, {
    // BUG-20260921-015：一条目多提交全量参与额外提交剔除（旧快照 commit 兜底）
    mainSha, itemCommits: run.frozen.items.flatMap((x) => ((x.commits && x.commits.length) ? x.commits : [x.commit])), replayCommits: (run.frozen.replays || []).map((r) => r.replayed), bldId: run.bldId,
  });
  return i_mutateProductRun(dataDir, runId, (r) => {
    r.frozen.mainBranch = mainBranch;
    r.frozen.mainSha = mainSha;
    r.frozen.devSha = devSha;
    r.frozen.remote = remoteInfo.remote;
    r.frozen.remoteUrl = remoteInfo.sanitizedUrl;
    r.frozen.extraCommits = extras;
    r.precheck = null; // 旧预检失效：重新冻结后必须重新预检
  }, { action: 'refreeze', note: `重新冻结为当前 ${mainBranch} ${mainSha.slice(0, 8)} / dev ${devSha.slice(0, 8)}（额外提交 ${extras.length}）` });
}

/* ---------- Web App 构建（冻结源码隔离 worktree） ---------- */

const f_copyTree = (from, to) => fs.cpSync(from, to, { recursive: true, filter: (src) => !src.includes(`${path.sep}.git`) });

function f_dirDigest(dir) {
  let files = 0;
  let bytes = 0;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === '.git') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else { files++; bytes += fs.statSync(p).size; }
    }
  };
  try { walk(dir); } catch (error) { if (error.code !== 'ENOENT') console.error(`部署目录统计失败（按已统计部分返回）：${error.message}`); } // 目录缺失按空目录计 0，其余罕见错误留痕
  return { files, bytes };
}

// 冻结 main 源码构建 / 静态复制到本机部署目录（产物与冻结 SHA 一致；不从 dev 构建）
async function f_buildWebAppFromFrozen({ projectRoot, runId, mainSha, exec }) {
  const workDir = path.join(os.tmpdir(), `atb-prel-wt-${runId}-${Date.now()}`);
  const addOut = await exec('git', ['worktree', 'add', '--detach', workDir, String(mainSha)], { cwd: projectRoot, timeoutMs: 60000 });
  if (addOut.code !== 0) {
    throw new f_ProductStageError(`创建冻结源码工作树失败：${String(addOut.stderr || addOut.stdout).split('\n').filter(Boolean).slice(0, 3).join('；')}`, 'worktree');
  }
  const deployDir = path.join(os.tmpdir(), `atb-prel-${runId}-webapp`);
  try {
    const p = i_detectWebAppProfile(workDir);
    if (!p.detected) {
      throw new f_ProductStageError(`Web App 自动识别失败：${p.reason}；诊断：${p.diagnostics.join('；')}（不猜执行，请修正冻结源码后重试）`, 'webapp-undetected', { profile: p });
    }
    if (p.kind === 'package') {
      const hasLock = fs.existsSync(path.join(workDir, 'package-lock.json'));
      const install = await exec(hasLock ? 'npm' : 'npm', hasLock ? ['ci'] : ['install'], { cwd: workDir, timeoutMs: 600000 });
      if (install.code !== 0) {
        throw new f_ProductStageError(`依赖安装失败（exit ${install.code}）：${String(install.stderr || install.stdout).split('\n').filter(Boolean).slice(0, 4).join('；')}`, 'install-failed');
      }
      const build = await exec('npm', ['run', 'build'], { cwd: workDir, timeoutMs: 900000 });
      if (build.code !== 0) {
        throw new f_ProductStageError(`构建失败（exit ${build.code}）：${String(build.stderr || build.stdout).split('\n').filter(Boolean).slice(0, 5).join('；')}`, 'build-failed', { log: String(build.stdout + build.stderr).slice(0, 4000) });
      }
      const outDir = path.join(workDir, p.outputDir);
      if (!fs.existsSync(outDir)) {
        throw new f_ProductStageError(`构建完成但产物目录缺失：${p.outputDir}（框架产物目录与识别不符，阻塞不伪报）`, 'output-missing');
      }
      fs.rmSync(deployDir, { recursive: true, force: true });
      fs.cpSync(outDir, deployDir, { recursive: true });
    } else {
      // 静态项目：无构建步骤，整目录（除 .git）直接作为部署产物
      fs.rmSync(deployDir, { recursive: true, force: true });
      f_copyTree(workDir, deployDir);
    }
    return { sourceSha: String(mainSha).toLowerCase(), deployDir, profile: p, artifact: f_dirDigest(deployDir) };
  } finally {
    const rm = await exec('git', ['worktree', 'remove', '--force', workDir], { cwd: projectRoot, timeoutMs: 60000 });
    if (rm.code !== 0) await exec('git', ['worktree', 'prune'], { cwd: projectRoot });
  }
}

/* ---------- 阶段实现 ---------- */

async function f_stageSyncSource(ctx) {
  const { projectRoot, run, exec, log } = ctx;
  const frozen = run.frozen;
  // REQ-20260916-005：主分支名按冻结记录取用（仅 master 历史仓库冻结时为 'master'；
  // 旧 run 无此字段时缺省 'main'，行为不变）
  const mainBranch = frozen.mainBranch || 'main';
  const dirty = await i_worktreeDirtyFiles(projectRoot, exec);
  if (dirty.length) {
    throw new f_ProductStageError(`工作区有未提交修改（${dirty.slice(0, 5).join('、')}${dirty.length > 5 ? ' 等' : ''}）：请先完成提交（不自动 add/commit/stash）`, 'dirty', { files: dirty.slice(0, 20) });
  }
  const mainSha = await i_branchHead(projectRoot, exec, mainBranch);
  const devSha = await i_branchHead(projectRoot, exec, 'dev');
  if (!mainSha || !devSha) {
    throw new f_ProductStageError(`本地分支缺失：${[mainSha ? null : mainBranch, devSha ? null : 'dev'].filter(Boolean).join('、')}`, 'branch-missing');
  }
  if (mainSha !== frozen.mainSha || devSha !== frozen.devSha) {
    throw new f_ProductStageError(
      `分支头与冻结不一致（${mainBranch} ${mainSha.slice(0, 8)}/${frozen.mainSha.slice(0, 8)} · dev ${devSha.slice(0, 8)}/${frozen.devSha.slice(0, 8)}）：执行前输入已变化，请重新预检（${mainBranch} 前进可重新冻结）`,
      'plan-stale',
      { mainSha, devSha },
    );
  }
  const contain = await i_verifyItemsOnMain(projectRoot, exec, frozen.items, frozen.mainSha, frozen.replays);
  if (!contain.ok) throw new f_ProductStageError(`计划条目不在冻结 ${mainBranch} 历史内（含重放证据核对）：${contain.missing.join('、')}`, 'items-missing');
  const sw = await i_switchMainVerifyHead(projectRoot, exec, { expectedMainSha: frozen.mainSha, mainBranch });
  log(`已切换 ${mainBranch}（原分支 ${sw.previousBranch || mainBranch}），HEAD === 冻结 ${frozen.mainSha.slice(0, 8)}`);
  // 幂等 / 重试语义：先查询远端，双分支已到达目标则不重复推送
  let already = false;
  try {
    await i_verifyRemoteBranches(projectRoot, exec, { remote: frozen.remote, mainSha: frozen.mainSha, devSha: frozen.devSha, mainBranch });
    already = true;
    log(`远端 ${mainBranch}/dev 已与冻结一致（查询确认）：不重复推送`);
  } catch {
    already = false;
  }
  if (!already) {
    log(`执行原子推送：git push --atomic ${frozen.remote} ${mainBranch} dev`);
    try {
      await i_atomicPushBranches(projectRoot, exec, { remote: frozen.remote, mainBranch });
    } catch (e) {
      if (e && e.code === 'ETIMEDOUT') {
        log('推送响应超时（网络响应丢失）：先查询远端实际 ref 再判定，不盲目重推');
        try {
          await i_verifyRemoteBranches(projectRoot, exec, { remote: frozen.remote, mainSha: frozen.mainSha, devSha: frozen.devSha, mainBranch });
          log('超时后查询确认：远端双分支已到达目标，不重复推送');
        } catch (e2) {
          throw new f_ProductStageError(`推送超时且远端未到达目标：${e2.message}`, 'push-timeout');
        }
      } else {
        throw e;
      }
    }
  }
  await i_verifyRemoteBranches(projectRoot, exec, { remote: frozen.remote, mainSha: frozen.mainSha, devSha: frozen.devSha, mainBranch });
  log(`远端核验通过：${mainBranch} ${frozen.mainSha.slice(0, 8)} · dev ${frozen.devSha.slice(0, 8)}`);
  i_pushProductEvidence(run, 'sync-source', `${mainBranch}/dev 原子推送并核验一致（远端 ${frozen.remote}）`, { mainSha: frozen.mainSha, devSha: frozen.devSha });
  return { remote: frozen.remote, mainBranch, mainSha: frozen.mainSha, devSha: frozen.devSha, skippedPush: already };
}

async function f_stageWebappBuild(ctx) {
  const { projectRoot, run, exec, log } = ctx;
  const built = await f_buildWebAppFromFrozen({ projectRoot, runId: run.id, mainSha: run.frozen.mainSha, exec });
  const how = built.profile.kind === 'static' ? '静态直服（无构建步骤）' : `${built.profile.framework} ${built.profile.buildCommand}`;
  log(`Web App 构建完成：${how} → ${built.deployDir}（${built.artifact.files} 文件 / ${built.artifact.bytes} B，源码 ${built.sourceSha.slice(0, 8)}）`);
  ctx.run.webapp = {
    profile: built.profile,
    build: { sourceSha: built.sourceSha, deployDir: built.deployDir, artifact: built.artifact, version: built.profile.version },
  };
  return { sourceSha: built.sourceSha, deployDir: built.deployDir, artifact: built.artifact, profile: built.profile };
}

async function f_stageWebappVerify(ctx) {
  const { run, log } = ctx;
  const buildStage = run.stages.find((s) => s.key === 'webapp-build')?.result || {};
  const deployDir = buildStage.deployDir || ctx.run.webapp?.build?.deployDir;
  if (!deployDir || !fs.existsSync(deployDir)) {
    throw new f_ProductStageError('部署目录缺失（构建阶段未完成或产物被清理）：请重试构建阶段', 'deploy-dir-missing');
  }
  let serve = deployRegistry.get(run.id)?.webapp;
  if (!serve) {
    const port = await i_allocLocalPort();
    serve = await i_startStaticServer(deployDir, port);
    deployRegistry.set(run.id, { ...(deployRegistry.get(run.id) || {}), webapp: serve });
  }
  const res = await f_httpGet(`${serve.url}/`);
  if (res.status !== 200 || !res.body.includes(run.frozen.version)) {
    throw new f_ProductStageError(
      `Web App 回验失败：本机入口 ${serve.url} 返回 ${res.status}${res.status === 200 ? '，页面未包含版本标识 ' + run.frozen.version : ''}（部署命令成功不等于上线，以回验为准）`,
      'webapp-verify-failed',
      { url: serve.url, status: res.status },
    );
  }
  log(`Web App 本机部署回验通过：${serve.url}（含版本标识 ${run.frozen.version}）`);
  i_pushProductEvidence(run, 'webapp-verify', `Web App 已发布（本机 ${serve.url}，版本 ${run.frozen.version}）`, { url: serve.url });
  ctx.run.targets.webapp = { status: 'done', localUrl: serve.url, port: serve.port, checkedAt: new Date().toISOString() };
  return { localUrl: serve.url, port: serve.port, status: res.status };
}

async function f_stageSiteMaterials(ctx) {
  const { run, log } = ctx;
  const contentDir = run.frozen.homepage?.contentDir;
  if (!contentDir) {
    throw new f_ProductStageError('官网内容目录未冻结（官网仓库根目录未配置）：请先在设置中配置并重新预检', 'homepage-missing');
  }
  const m = i_checkSiteMaterials(contentDir);
  if (!m.ok) {
    throw new f_ProductStageError(
      `官网双语材料缺失：${m.missing.map((x) => `${x.lang}/${x.page}.html（${x.label}）`).join('、')}。缺少任一必备译文时阻塞官网发布（不伪造材料）`,
      'site-materials-missing',
      { missing: m.missing },
    );
  }
  log(`官网材料核验通过：中英文 ${m.files.length} 页（指纹 ${String(m.fingerprint).slice(0, 8)}…）`);
  ctx.run.frozen.materialsFingerprint = m.fingerprint;
  return { files: m.files, fingerprint: m.fingerprint };
}

async function f_stageSiteDeploy(ctx) {
  const { run, log } = ctx;
  const contentDir = run.frozen.homepage?.contentDir;
  let serveDir = contentDir;
  // 官网仓库为构建型站点（根含 package.json + scripts.build）时先构建再服务产物目录；
  // 静态内容目录直接服务（独立构建不依赖私有产品源码仓库）
  const repoRoot = run.frozen.homepage?.repoRoot;
  if (repoRoot && fs.existsSync(path.join(repoRoot, 'package.json'))) {
    const p = i_detectWebAppProfile(repoRoot);
    if (p.detected && p.kind === 'package') {
      const build = await ctx.exec('npm', ['run', 'build'], { cwd: repoRoot, timeoutMs: 900000 });
      if (build.code !== 0) {
        throw new f_ProductStageError(`官网仓库构建失败（exit ${build.code}）：${String(build.stderr || build.stdout).split('\n').filter(Boolean).slice(0, 4).join('；')}`, 'site-build-failed');
      }
      serveDir = path.join(repoRoot, p.outputDir);
    }
  }
  if (!serveDir || !fs.existsSync(serveDir)) {
    throw new f_ProductStageError(`官网部署目录缺失：${serveDir || '（未配置）'}（缺少执行支持时明确阻塞，不伪报成功）`, 'site-deploy-missing');
  }
  let serve = deployRegistry.get(run.id)?.site;
  if (!serve) {
    serve = await i_startStaticServer(serveDir);
    deployRegistry.set(run.id, { ...(deployRegistry.get(run.id) || {}), site: serve });
  }
  log(`官网本机部署：${serve.url}（服务 ${serveDir}）`);
  return { localUrl: serve.url, port: serve.port, serveDir };
}

async function f_stageSiteVerify(ctx) {
  const { run, log } = ctx;
  const entry = deployRegistry.get(run.id);
  const siteUrl = entry?.site?.url || run.targets.site?.localUrl;
  if (!siteUrl) {
    throw new f_ProductStageError('官网本机入口缺失（部署阶段未完成）：请重试官网部署阶段', 'site-url-missing');
  }
  const webappUrl = ctx.run.targets.webapp?.localUrl || '';
  const problems = [];
  for (const lang of ['zh', 'en']) {
    const res = await f_httpGet(`${siteUrl}/${lang}/index.html`);
    if (res.status !== 200) {
      problems.push(`${lang}: HTTP ${res.status}`);
      continue;
    }
    if (!res.body.includes(run.frozen.version)) problems.push(`${lang}: 页面缺少版本标识 ${run.frozen.version}`);
    const hasEntry = /data-webapp-entry/.test(res.body) || (webappUrl && res.body.includes(webappUrl));
    if (!hasEntry) problems.push(`${lang}: 缺少 Web App 入口链接`);
    const hasLangSwitch = /data-lang-switch|lang-switch/.test(res.body) || (res.body.includes('中文') && res.body.includes('English'));
    if (!hasLangSwitch) problems.push(`${lang}: 缺少语言切换入口`);
  }
  if (problems.length) {
    throw new f_ProductStageError(`官网回验未通过（两语言均通过才算官网目标完成）：${problems.join('；')}`, 'site-verify-failed', { problems });
  }
  log(`官网中英文回验通过：${siteUrl}/zh / · ${siteUrl}/en /`);
  i_pushProductEvidence(run, 'site-verify', `官网已上线（本机 ${siteUrl}，中英文页面/链接/语言入口回验通过）`, { url: siteUrl });
  ctx.run.targets.site = { status: 'done', localUrl: siteUrl, port: entry?.site?.port ?? null, checkedAt: new Date().toISOString() };
  return { localUrl: siteUrl, langs: ['zh', 'en'] };
}

const STAGE_IMPLS = {
  'sync-source': f_stageSyncSource,
  'webapp-build': f_stageWebappBuild,
  'webapp-verify': f_stageWebappVerify,
  'site-materials': f_stageSiteMaterials,
  'site-deploy': f_stageSiteDeploy,
  'site-verify': f_stageSiteVerify,
};
const STAGE_KEYS = i_PRODUCT_STAGES.map((s) => s.key);

/* ---------- 流水线驱动 ---------- */

export async function i_runProductPipeline({ dataDir, projectRoot, runId, exec }) {
  let run = i_mutateProductRun(dataDir, runId, (r) => { r.status = 'running'; }, { action: 'start' });
  const startIdx = run.stages.findIndex((s) => s.status !== 'done' && s.status !== 'skipped');
  for (let i = Math.max(startIdx, 0); i < STAGE_KEYS.length; i++) {
    const key = STAGE_KEYS[i];
    const stageDef = run.stages.find((s) => s.key === key);
    if (!stageDef || stageDef.status === 'done' || stageDef.status === 'skipped') continue;
    // 取消后续阶段：每阶段执行前核对最新状态（外部取消即时生效）
    const disk = i_readProductRun(dataDir, runId);
    if (disk.status === 'canceled') return disk;
    run = i_mutateProductRun(dataDir, runId, (r) => {
      const s = r.stages.find((x) => x.key === key);
      s.status = 'running';
      s.startedAt = new Date().toISOString();
    }, { action: `stage:${key}:start` });
    const ctx = {
      dataDir, projectRoot, exec,
      run,
      log: (line) => i_appendProductRunLog(dataDir, runId, key, line),
    };
    try {
      const current = i_readProductRun(dataDir, runId);
      ctx.run = current;
      const evidenceBefore = current.evidence.length;
      const result = await STAGE_IMPLS[key](ctx);
      const stageEvidence = ctx.run.evidence.slice(evidenceBefore);
      run = i_mutateProductRun(dataDir, runId, (r) => {
        const s = r.stages.find((x) => x.key === key);
        s.status = 'done';
        s.endedAt = new Date().toISOString();
        s.result = { ...(s.result || {}), ...result };
        // 阶段内更新的派生字段（webapp 构建结果 / 目标卡 / 材料指纹）随阶段落盘
        if (key === 'webapp-build' && ctx.run.webapp) r.webapp = ctx.run.webapp;
        if (key === 'webapp-verify' && ctx.run.targets?.webapp) r.targets.webapp = ctx.run.targets.webapp;
        if (key === 'site-materials' && ctx.run.frozen?.materialsFingerprint) r.frozen.materialsFingerprint = ctx.run.frozen.materialsFingerprint;
        if (key === 'site-verify' && ctx.run.targets?.site) r.targets.site = ctx.run.targets.site;
        for (const ev of stageEvidence) r.evidence.push(ev);
        i_pushProductEvidence(r, key, `阶段完成：${key}`);
      }, { action: `stage:${key}:done` });
    } catch (e) {
      const result = e instanceof f_ProductStageError ? e.stageResult : null;
      run = i_mutateProductRun(dataDir, runId, (r) => {
        const s = r.stages.find((x) => x.key === key);
        s.status = 'failed';
        s.endedAt = new Date().toISOString();
        s.error = { message: String(e && e.message ? e.message : e), kind: e instanceof f_ProductStageError ? e.kind : 'error' };
        if (result) s.result = { ...(s.result || {}), ...result };
        // 失败波及目标卡：只标记本阶段所属目标为 failed，已上线目标保留
        if (key.startsWith('webapp') && r.targets?.webapp?.status !== 'done') r.targets.webapp.status = 'failed';
        if (key.startsWith('site') && r.targets?.site?.status !== 'done') r.targets.site.status = 'failed';
        r.status = 'failed';
      }, { action: `stage:${key}:failed` });
      i_appendProductRunLog(dataDir, runId, key, `阶段失败（${e instanceof f_ProductStageError ? e.kind : 'error'}）：${e && e.message ? e.message : e}`);
      return run;
    }
  }
  // 收敛：全部完成 → succeeded（两目标 + 前置同步全部 done）；取消 / 失败由阶段路径处理
  return i_mutateProductRun(dataDir, runId, (r) => {
    r.status = i_overallStatus(r);
  }, { action: 'pipeline-done' });
}
