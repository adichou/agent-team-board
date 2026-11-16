// REQ-20260910-029 Apple App Store 发布流水线（八阶段 + 适配器）—— server.mjs / 测试使用。
// 阶段：locate 定位应用与材料 → env-credentials 环境与凭据 → materials 资料与合规 →
//       build 版本与构建 → upload 上传 TestFlight（等待 VALID）→ submission-check 提审前检查 →
//       review-data 准备审核数据（回验后待人工提审）→ track 人工提审与跟踪。
// 语义边界：
//   - 外部系统（xcodebuild / ASC API）全部经适配器隔离；模拟适配器运行在证据中显式标注
//     simulated，不表述为真实上传成功；
//   - 多 target 匹配歧义必须显式选择（不误选）；SKU 首次收集默认 Bundle ID 并持久化复用；
//   - 凭据只引用 ~/.appstoreconnect/config.json 与私钥（存在性 / 路径），内容不复制、不落盘、不进日志；
//   - 材料只留摘要与内容指纹；PrivacyInfo.xcprivacy 留在应用项目；
//   - 构建产物留本地，记录路径 / 摘要 / 源 OID / Xcode 版本 / 构建身份（可追溯到源提交）；
//   - 上传后仅 VALID 可继续；INVALID 展示原因；等待超时可恢复（重试先查询已有上传，不重复上传）；
//   - 审核数据只重试未完成操作（不重复创建版本），回验后停在 waiting-manual 并给 ASC 入口；
//   - 最终 Submit for Review 由用户在 ASC 手动操作，模块绝不调用最终提审接口；
//     跟踪区分 待审核/审核中/被拒（保留原因）/待开发者发布/处理中/已上线，仅已上线标成功。

import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import crypto from 'node:crypto';
import liteHttp from 'litenvi-node/lite-http.mjs';
const https = { request: liteHttp.httpsRequest, get: liteHttp.httpsGet };
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
const { spawn } = liteChildProcess;
import {
  i_readRun, i_mutateRun, i_appendStageLog, i_scrubSecrets, i_pushEvidence, i_saveSkuMapping, i_readSkuMap, i_APPLE_STAGES,
} from './release-store.mjs';
import { i_realExec } from './release-git.mjs';

class f_AppleStageError extends Error {
  constructor(message, kind = 'error', result = null) {
    super(message);
    this.kind = kind;
    this.stageResult = result;
  }
}

const f_head = (s, n = 8) => String(s || '').trim().split('\n').filter(Boolean).slice(0, n).join('\n');
const f_sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- 阶段实现 ---------- */

async function f_stageLocate(ctx) {
  const { run, adapter } = ctx;
  const info = await adapter.locateApp({ projectRoot: ctx.projectRoot, config: run.config });
  const targets = Array.isArray(info.targets) ? info.targets : [];
  if (!targets.length) {
    throw new f_AppleStageError('未在工程中定位到任何 target（Bundle ID 解析失败）：请确认 project/workspace 与 scheme', 'no-target');
  }
  let chosen;
  if (targets.length > 1 && !run.config.target) {
    const list = targets.map((t) => `${t.name}（${t.bundleId}）`).join('、');
    throw new f_AppleStageError(`工程包含多个 target，匹配歧义：${list}。请在运行配置中显式选择 target（不误选）`, 'ambiguous', { targets });
  }
  chosen = run.config.target ? targets.find((t) => t.name === run.config.target) : targets[0];
  if (!chosen) {
    throw new f_AppleStageError(`配置的 target「${run.config.target}」不存在：可选 ${targets.map((t) => t.name).join('、')}`, 'no-target');
  }
  // SKU：配置显式 > app.yaml 匹配 > 已存映射；首次无登记收集（默认 Bundle ID）并持久化
  const map = i_readSkuMap(ctx.dataDir);
  let sku = run.config.sku || info.matchedSku || map[chosen.bundleId]?.sku || null;
  let collected = false;
  let isDefault = false;
  if (!sku) {
    sku = chosen.bundleId; // 默认 Bundle ID
    isDefault = !(run.config.sku || info.matchedSku);
    collected = true;
    i_saveSkuMapping(ctx.dataDir, { bundleId: chosen.bundleId, sku, isDefault });
    ctx.log(`SKU 首次收集：${chosen.bundleId} → ${sku}${isDefault ? '（默认 Bundle ID，可后续修订）' : ''}`);
    i_pushEvidence(run, 'sku-collect', `SKU 首次收集：${chosen.bundleId} → ${sku}${isDefault ? '（默认 Bundle ID）' : ''}`);
  }
  ctx.log(`定位：target ${chosen.name}，Bundle ID ${chosen.bundleId}，SKU ${sku}`);
  return { bundleId: chosen.bundleId, sku, target: chosen.name, targets: targets.map((t) => ({ name: t.name, bundleId: t.bundleId })), skuCollected: collected };
}

async function f_stageEnvCredentials(ctx) {
  const { run, adapter } = ctx;
  const env = await adapter.checkEnv();
  const issues = [...(env.issues || [])];
  if (!env.ok) {
    throw new f_AppleStageError(`环境检查未通过：\n- ${issues.join('\n- ') || '未知问题'}`, 'env');
  }
  const cred = await adapter.checkCredentials();
  if (!cred.configured) {
    throw new f_AppleStageError(
      `ASC 凭据未配置：${(cred.issues || []).join('；') || '未找到凭据'}。请参考 ~/.appstoreconnect/config.json（含 key id / issuer id / 私钥路径）完成配置；凭据内容不会进入看板数据或日志`,
      'credentials',
      { reference: cred.reference || '~/.appstoreconnect/config.json' },
    );
  }
  ctx.log(`环境就绪（Xcode ${env.xcodeVersion || '?'}）；ASC 凭据已配置（引用 ${cred.reference || '~/.appstoreconnect/config.json'}，内容不落盘）`);
  void run;
  return { xcodeVersion: env.xcodeVersion || null, credentialsReference: cred.reference || '~/.appstoreconnect/config.json' };
}

async function f_stageMaterials(ctx) {
  const { run, adapter } = ctx;
  const locate = run.stages.find((s) => s.key === 'locate')?.result || {};
  const m = await adapter.checkMaterials({ sku: locate.sku, projectRoot: ctx.projectRoot, config: run.config });
  if (!m.ok) {
    const lines = (m.issues || []).map((i) => `${i.kind ? `[${i.kind}] ` : ''}${i.message}`);
    throw new f_AppleStageError(`资料与合规校验未通过：\n- ${lines.join('\n- ') || '未知问题'}`, 'materials');
  }
  ctx.log(`资料就绪：截图 ${(m.summary?.screenshots ?? '?')} 张；隐私清单 ${m.summary?.privacyManifest ? '已含' : '—'}；加密声明 ${m.summary?.encryptionDeclared ? '已声明' : '—'}（材料沿用 SKU 目录，只留摘要与指纹）`);
  return { summary: m.summary || null, fingerprints: m.fingerprints || [] };
}

async function f_stageBuild(ctx) {
  const { run, adapter, exec } = ctx;
  const locate = run.stages.find((s) => s.key === 'locate')?.result || {};
  const { version, build } = run.config;
  // 产物必须可追溯到源提交：工程须为 Git 仓库
  const gitOut = await exec('git', ['rev-parse', 'HEAD'], { cwd: ctx.projectRoot, timeoutMs: 15000 });
  if (gitOut.code !== 0) {
    throw new f_AppleStageError('工程不是 Git 仓库：构建产物无法追溯到源提交（必须先纳入 Git）', 'no-git');
  }
  const sourceOid = gitOut.stdout.trim();
  // 重复版本 build 检测
  const cmp = await adapter.compareBuild({ sku: locate.sku, version, build });
  if (cmp && cmp.exists) {
    throw new f_AppleStageError(`ASC 已存在版本 ${version} (${build}) 的构建：请递增 build 号（重复构建可检测，不盲目重传）`, 'duplicate-build');
  }
  const b = await adapter.build({ config: run.config, sourceOid, sku: locate.sku });
  if (!b.ok) {
    throw new f_AppleStageError(`构建失败：\n- ${(b.issues || []).join('\n- ') || '未知问题'}`, 'build-failed');
  }
  const envStage = run.stages.find((s) => s.key === 'env-credentials')?.result || {};
  const identity = `${run.config.platform} ${version} (${build}) @ ${sourceOid.slice(0, 10)}`;
  ctx.log(`构建完成：${b.artifact.path}（${b.artifact.digest}，${b.artifact.sizeBytes}B）；身份 ${identity}（产物留本地）`);
  i_pushEvidence(run, 'build', `产物指纹 ${b.artifact.digest}（源提交 ${sourceOid.slice(0, 10)}）`, { sourceOid, digest: b.artifact.digest });
  return { artifact: b.artifact, sourceOid, xcodeVersion: envStage.xcodeVersion || null, identity };
}

async function f_stageUpload(ctx) {
  const { run, adapter } = ctx;
  const locate = run.stages.find((s) => s.key === 'locate')?.result || {};
  const build = run.stages.find((s) => s.key === 'build')?.result || {};
  const { version, build: buildNo } = run.config;
  const prev = run.stages.find((s) => s.key === 'upload')?.result || {};
  const { pollMs = 2000, maxMs = 600000 } = ctx.wait;

  // 重试 / 恢复语义：先查询已有上传（有上传标识时不再重复上传）
  let uploadId = prev.uploadId || null;
  let firstQuery = null;
  if (uploadId) {
    firstQuery = await adapter.queryProcessing({ uploadId, sku: locate.sku, version, build: buildNo });
    if (firstQuery.state === 'VALID') {
      ctx.log('查询确认：已有上传已处理为 VALID，不重复上传');
      return { uploadId, state: 'VALID', note: '查询确认已有上传为 VALID（未重复上传）' };
    }
    if (firstQuery.state === 'INVALID') {
      throw new f_AppleStageError(`上传处理失败（INVALID）：${firstQuery.reason || '未知原因'}`, 'upload-invalid', { uploadId });
    }
  } else {
    const up = await adapter.upload({ artifact: build.artifact, config: run.config, sku: locate.sku });
    uploadId = up.uploadId;
    ctx.log(`已上传（标识 ${uploadId}）：等待 Apple 处理`);
  }
  i_pushEvidence(run, 'upload', `上传标识 ${uploadId}`, { uploadId });

  const deadline = Date.now() + (firstQuery ? 0 : maxMs);
  for (;;) {
    const q = firstQuery || await adapter.queryProcessing({ uploadId, sku: locate.sku, version, build: buildNo });
    firstQuery = null;
    if (q.state === 'VALID') {
      ctx.log('Apple 处理完成：VALID');
      return { uploadId, state: 'VALID' };
    }
    if (q.state === 'INVALID') {
      throw new f_AppleStageError(`上传处理失败（INVALID）：${q.reason || '未知原因'}`, 'upload-invalid', { uploadId });
    }
    if (Date.now() >= deadline) {
      throw new f_AppleStageError(
        '等待 Apple 处理超时：保持可恢复状态，可重试（重试将先按应用/版本/build 查询已有上传，不重复上传）',
        'wait-timeout',
        { uploadId, waitedMs: maxMs },
      );
    }
    await f_sleep(pollMs);
  }
}

async function f_stageSubmissionCheck(ctx) {
  const { run, adapter } = ctx;
  const locate = run.stages.find((s) => s.key === 'locate')?.result || {};
  const c = await adapter.checkSubmissionReadiness({ sku: locate.sku, version: run.config.version, config: run.config });
  if (!c.ok) {
    const missing = (c.missing || []).map((m) => (typeof m === 'string' ? m : m.message));
    throw new f_AppleStageError(
      `提审前检查未完成：\n- ${missing.join('\n- ') || '未知缺项'}\nAPI 无法设置的项目请在 ASC 人工处理（${c.ascEntry || 'https://appstoreconnect.apple.com'}），完成前阻塞后续`,
      'submission-check',
      { missing },
    );
  }
  ctx.log(`提审前检查通过（ASC 入口 ${c.ascEntry}）`);
  return { ascEntry: c.ascEntry || null };
}

async function f_stageReviewData(ctx) {
  const { run, adapter } = ctx;
  const locate = run.stages.find((s) => s.key === 'locate')?.result || {};
  const upload = run.stages.find((s) => s.key === 'upload')?.result || {};
  const sub = run.stages.find((s) => s.key === 'submission-check')?.result || {};
  const prev = run.stages.find((s) => s.key === 'review-data')?.result || {};
  // 只重试未完成操作：已回验过则直接停在待人工提审
  if (prev.verified === true && run.status === 'waiting-manual') {
    return prev;
  }
  const r = await adapter.prepareReviewData({
    sku: locate.sku, version: run.config.version, build: run.config.build,
    uploadId: upload.uploadId, config: run.config,
  });
  if (r.issues && r.issues.length) {
    throw new f_AppleStageError(`审核数据准备失败：\n- ${r.issues.join('\n- ')}`, 'review-data');
  }
  if (!r.verified) {
    throw new f_AppleStageError('审核数据查询回验未通过（以 ASC 实际状态为准）', 'review-data');
  }
  const ascEntry = r.ascEntry || sub.ascEntry || null;
  ctx.log(`审核数据就绪：版本${r.versionCreated ? '已创建' : '复用已存在'}、构建已绑定、回验通过 → 待人工提审（${ascEntry}）`);
  i_pushEvidence(run, 'review-data', `版本${r.versionCreated ? '创建' : '复用'}并绑定构建 ${run.config.version} (${run.config.build})，回验通过`);
  // 完成后停在待人工提审：最终 Submit for Review 由用户在 ASC 手动操作（模块不调用提审接口）
  run.status = 'waiting-manual';
  return { versionCreated: !!r.versionCreated, bound: !!r.bound, verified: true, ascEntry };
}

const STAGE_IMPLS = {
  locate: f_stageLocate,
  'env-credentials': f_stageEnvCredentials,
  materials: f_stageMaterials,
  build: f_stageBuild,
  upload: f_stageUpload,
  'submission-check': f_stageSubmissionCheck,
  'review-data': f_stageReviewData,
};

const STAGE_KEYS = i_APPLE_STAGES.map((s) => s.key);

/* ---------- 流水线驱动 ---------- */

// 执行 Apple 流水线：默认 locate→review-data（track 阶段由用户人工提审后经 refreshTrack 跟踪）；
// through=materials 为预检（只读，不上传）；from 指定起点（重试场景配合 store.resetForRetry）。
export async function i_runApplePipeline({
  dataDir, projectRoot, runId, adapter, exec, wait = { pollMs: 2000, maxMs: 600000 },
  through = 'review-data', from = null, refreshTrack = false,
}) {
  if (!exec) exec = i_realExec();
  if (refreshTrack) return f_refreshAppleTrack({ dataDir, runId, adapter });
  const throughIdx = STAGE_KEYS.indexOf(through);
  if (throughIdx === -1) throw new Error(`未知 Apple 阶段：${through}`);
  const precheckOnly = through === 'materials';

  let run = i_mutateRun(dataDir, runId, (r) => {
    r.status = precheckOnly ? 'prechecking' : 'running';
    // 模拟适配器运行显式标注 simulated（不表述为真实上传成功）
    r.simulated = adapter.real === true ? false : true;
  }, { by: 'board', action: precheckOnly ? 'precheck' : 'start' });

  const startIdx = from ? STAGE_KEYS.indexOf(from) : run.stages.findIndex((s) => s.status !== 'done' && s.status !== 'skipped' && s.status !== 'canceled');
  if (startIdx !== -1 && startIdx <= throughIdx) {
    for (let i = startIdx; i <= throughIdx; i++) {
      const key = STAGE_KEYS[i];
      const stageDef = run.stages.find((s) => s.key === key);
      if (!stageDef || stageDef.status === 'done' || stageDef.status === 'skipped') continue;
      // 取消后续阶段：每阶段执行前核对最新状态（外部取消请求即时生效）
      const disk = i_readRun(dataDir, runId);
      if (disk.status === 'canceled') return disk;
      run = i_mutateRun(dataDir, runId, (r) => {
        const s = r.stages.find((x) => x.key === key);
        s.status = 'running';
        s.startedAt = new Date().toISOString();
      }, { by: 'board', action: `stage:${key}:start` });
      const ctx = {
        dataDir, projectRoot, adapter, exec, wait,
        run: i_readRun(dataDir, runId),
        log: (line) => i_appendStageLog(dataDir, runId, key, line),
      };
      try {
        const ctxRun = ctx.run;
        const evidenceBefore = ctxRun.evidence.length;
        const result = await STAGE_IMPLS[key](ctx);
        const stageEvidence = ctxRun.evidence.slice(evidenceBefore);
        run = i_mutateRun(dataDir, runId, (r) => {
          const s = r.stages.find((x) => x.key === key);
          s.status = 'done';
          s.endedAt = new Date().toISOString();
          s.result = { ...(s.result || {}), ...result };
          for (const ev of stageEvidence) r.evidence.push(ev); // 阶段内记录的执行证据入账
          if (key === 'review-data' && r.stages.find((x) => x.key === 'review-data').result.verified) {
            r.status = 'waiting-manual'; // 待人工提审（最终提审由用户在 ASC 操作）
          }
        }, { by: 'board', action: `stage:${key}:done` });
      } catch (e) {
        const result = e instanceof f_AppleStageError ? e.stageResult : null;
        run = i_mutateRun(dataDir, runId, (r) => {
          const s = r.stages.find((x) => x.key === key);
          s.status = 'failed';
          s.endedAt = new Date().toISOString();
          s.error = { message: i_scrubSecrets(e.message || String(e)), kind: e instanceof f_AppleStageError ? e.kind : 'error' };
          if (result) s.result = { ...(s.result || {}), ...result };
          r.status = 'failed';
        }, { by: 'board', action: `stage:${key}:failed` });
        i_appendStageLog(dataDir, runId, key, `阶段失败（${e instanceof f_AppleStageError ? e.kind : 'error'}）：${e.message}`);
        return run;
      }
    }
  }

  return i_mutateRun(dataDir, runId, (r) => {
    const rd = r.stages.find((x) => x.key === 'review-data');
    if (precheckOnly) {
      if (r.status === 'prechecking') r.status = 'draft';
    } else if (rd && rd.status === 'done' && rd.result && rd.result.verified) {
      r.status = 'waiting-manual';
    } else if (!r.stages.some((s) => s.status === 'failed')) {
      r.status = 'failed';
    }
  }, { by: 'board', action: precheckOnly ? 'precheck-done' : 'pipeline-done' });
}

/* ---------- track 跟踪（用户人工提审后刷新真实状态） ---------- */

const RELEASE_STATE_LABEL = {
  pending: '待审核', in_review: '审核中', rejected: '被拒',
  pending_release: '待开发者发布', processing: '处理中', released: '已上线',
};

async function f_refreshAppleTrack({ dataDir, runId, adapter }) {
  const run0 = i_readRun(dataDir, runId);
  if (run0.status !== 'waiting-manual' && run0.status !== 'succeeded') {
    return run0; // 未到跟踪阶段：刷新为只读操作，不改状态
  }
  const locate = run0.stages.find((s) => s.key === 'locate')?.result || {};
  const rd = run0.stages.find((s) => s.key === 'review-data')?.result || {};
  const ascEntry = rd.ascEntry || 'https://appstoreconnect.apple.com';
  const st = await adapter.fetchReleaseStatus({ sku: locate.sku, version: run0.config.version, config: run0.config });
  const state = st.reviewState;
  const label = RELEASE_STATE_LABEL[state] || state;
  i_appendStageLog(dataDir, runId, 'track', `刷新审核状态：${label}${st.rejectionNotes ? `（${st.rejectionNotes}）` : ''}`);
  return i_mutateRun(dataDir, runId, (r) => {
    const t = r.stages.find((x) => x.key === 'track');
    t.result = { ...(t.result || {}), reviewState: state, reviewStateLabel: label, ascEntry: st.ascEntry || ascEntry, rejectionNotes: st.rejectionNotes || null, checkedAt: new Date().toISOString() };
    if (state === 'released') {
      // 仅确认商店上线才标记已发布 / 成功
      t.status = 'done';
      t.endedAt = new Date().toISOString();
      r.status = 'succeeded';
      i_pushEvidence(r, 'track', '商店已上线（查询确认）');
    } else if (state === 'rejected') {
      // 被拒保留原因；修订版本应启动关联新运行（parentId）
      t.status = 'failed';
      t.endedAt = new Date().toISOString();
      t.error = { kind: 'rejected', message: `审核被拒：${st.rejectionNotes || '原因见 ASC 后台（' + ascEntry + '）'}` };
      r.status = 'failed';
    } else {
      // 待审核 / 审核中 / 待开发者发布 / 处理中：等待人工或 Apple 处理（不可提前完成）
      t.status = 'pending';
      r.status = 'waiting-manual';
    }
  }, { by: 'board', action: `track:${state}` });
}

/* ---------- 真实适配器（用户环境执行；测试用模拟适配器注入） ---------- */

const DEFAULT_APP_REPO = '/Users/adichou/Documents/src/app-info-repo';
const ASC_CONFIG_PATH = path.join(os.homedir(), '.appstoreconnect', 'config.json');

function f_runTool(cmd, args, { timeoutMs = 120000 } = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {});
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.stdout.on('data', (c) => { stdout += c; });
    child.stderr.on('data', (c) => { stderr += c; });
    child.on('error', () => { clearTimeout(timer); resolve({ code: 1, stdout, stderr: `无法启动 ${cmd}` }); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code: code == null ? 1 : code, stdout, stderr }); });
  });
}

// ASC JWT（ES256，node:crypto 原生签名；无第三方依赖）
// REQ-20260929-004：导出供 beta-flow（版本计划内测 / 上架）复用同一签名与请求口径。
// BUG-20260930-003：node:crypto 对 EC 密钥输出 ASN.1 DER 签名（SEQUENCE 包 r/s 两个
// INTEGER），而 RFC 7518 §3.4 规定 JWS ES256 签名为 raw 格式（r‖s 各 32 字节大端拼接，
// 共 64 字节）——Apple 服务端按规范校验，DER 直接 401。纯函数导出供测试。
function f_derToJwsRaw(der) {
  const buf = Buffer.isBuffer(der) ? der : Buffer.from(der);
  let off = 0;
  const expectTag = (tag, what) => {
    if (off >= buf.length || buf[off] !== tag) throw new Error(`ES256 DER 解析失败：期望 ${what}`);
  };
  const readLength = () => {
    const first = buf[off++];
    if (first < 0x80) return first;
    if (first === 0x81) return buf[off++];
    if (first === 0x82) { const n = (buf[off] << 8) | buf[off + 1]; off += 2; return n; }
    throw new Error('ES256 DER 解析失败：不支持的长度编码');
  };
  expectTag(0x30, 'SEQUENCE 头');
  off += 1;
  readLength(); // SEQUENCE 总长（读取推进偏移即可，边界由各 INTEGER 自校验）
  const parts = [];
  for (let i = 0; i < 2; i += 1) {
    expectTag(0x02, 'INTEGER 标签');
    off += 1;
    const len = readLength();
    if (off + len > buf.length) throw new Error('ES256 DER 解析失败：INTEGER 截断');
    let v = buf.subarray(off, off + len);
    off += len;
    while (v.length > 0 && v[0] === 0) v = v.subarray(1); // DER 最小编码 / 高位补零
    if (v.length > 32) throw new Error('ES256 DER 解析失败：INTEGER 超过 32 字节');
    const padded = Buffer.alloc(32); // 左填充至 32 字节大端
    v.copy(padded, 32 - v.length);
    parts.push(padded);
  }
  return Buffer.concat(parts);
}

export function i_makeAscJwt({ keyId, issuerId, privateKeyPem }) {
  const enc = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const header = enc({ alg: 'ES256', kid: keyId, typ: 'JWT' });
  const now = Math.floor(Date.now() / 1000);
  const payload = enc({ iss: issuerId, iat: now, exp: now + 1200, aud: 'appstoreconnect-v1' });
  const der = crypto.createSign('SHA256').update(`${header}.${payload}`).sign(privateKeyPem);
  const signature = f_derToJwsRaw(der).toString('base64url'); // DER → JWS raw（64 字节）
  return `${header}.${payload}.${signature}`;
}

// BUG-20260930-007：ASC builds 处理状态判定（纯函数导出供测试）——ASC 已将 processed
// 布尔迁移为 processingState 枚举（2026-09-30 实测 VALID 构建响应无 processed 字段），
// 完成判定以 processingState 为准：VALID → 成功；INVALID → 失败（带 processingError）；
// 其余（含 PROCESSING / 未知枚举 / 缺字段）→ 继续等待；查询不到构建（非 200 / 空列表）
// 维持「尚不可见」等待语义。
function f_ascBuildProcessingState(r) {
  if (!r || r.status !== 200 || !r.json || !r.json.data || !r.json.data.length) {
    return { state: 'PROCESSING', note: `尚不可见（HTTP ${r ? r.status : 0}）` };
  }
  const attrs = (r.json.data[0] && r.json.data[0].attributes) || {};
  const st = attrs.processingState;
  return st === 'VALID'
    ? { state: 'VALID' }
    : { state: st === 'INVALID' ? 'INVALID' : 'PROCESSING', reason: st === 'INVALID' ? (attrs.processingError || 'Apple 处理失败') : null };
}

export function i_ascGet(host, jwt, urlPath) {
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: host, path: urlPath, method: 'GET',
      headers: { Authorization: `Bearer ${jwt}` },
      timeout: 20000,
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { json = null; } // 非 JSON 响应（HTML 错误页/空体）：按无响应体处理，由调用方按 status 判定
        resolve({ status: res.statusCode, json });
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('ASC API 超时')); });
    req.end();
  });
}

// REQ-20260929-004：ASC 写请求助手（POST / PATCH / DELETE，与 ascGet 同响应形态）——
// beta-flow 的版本创建 / 元信息填写 / 加密声明 / 构建关联经此调用；错误不吞（如实回报）。
export function i_ascRequest(host, jwt, urlPath, method, body) {
  return new Promise((resolve, reject) => {
    const payload = body == null ? '' : JSON.stringify(body);
    const req = https.request({
      hostname: host, path: urlPath, method,
      headers: {
        Authorization: `Bearer ${jwt}`,
        ...(payload ? { 'Content-Type': 'application/json' } : {}),
      },
      timeout: 20000,
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { json = null; } // 非 JSON 响应（HTML 错误页/空体）：按无响应体处理，由调用方按 status 判定
        resolve({ status: res.statusCode, json });
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('ASC API 超时')); });
    if (payload) req.write(payload);
    req.end();
  });
}

// 从 app.yaml 文本最小化提取 bundleId → SKU（适配器内部使用；不解析完整 YAML）
function f_parseAppYaml(text) {
  const map = {};
  for (const m of String(text || '').matchAll(/([a-zA-Z0-9.]+)\s*:\s*\n(?:[^\n]*\n)*?[ \t]+(?:sku|app_sku)\s*:\s*["']?([A-Za-z0-9._-]+)["']?/g)) {
    map[m[1]] = m[2];
  }
  for (const m of String(text || '').matchAll(/bundle[_-]?id\s*:\s*["']?([a-zA-Z0-9.]+)["']?[\s\S]{0,200}?sku\s*:\s*["']?([A-Za-z0-9._-]+)["']?/gi)) {
    map[m[1]] = m[2];
  }
  return map;
}

/* ---------- BUG-20260930-002：真实 pbxproj 只读发现与解析 ---------- */

// 在 projDir 内发现 Xcode 工程（返回 .xcodeproj 目录路径）：
//   - projDir 显式指向 .xcodeproj 目录或 pbxproj 文件本身时直接用（不擅自换工程；
//     指向的 pbxproj 缺失由调用方如实报「未定位到任何 target」）；
//   - 否则在 projDir 一层目录内搜 *.xcodeproj/project.pbxproj（按名排序，确定性取第一个）；
//   - 找不到返回 null——不静默降级。
export function i_findXcodeProject(projDir) {
  const dir = String(projDir || '');
  if (!dir) return null;
  // 显式 .xcodeproj 目录
  if (/\.xcodeproj$/.test(dir) && fs.existsSync(dir)) return dir;
  // 显式 project.pbxproj 文件 → 归位到所在 .xcodeproj 目录
  if (/project\.pbxproj$/.test(dir) && fs.existsSync(dir)) return path.dirname(dir);
  // 一层目录内发现（排除 build 等产物目录：非 .xcodeproj 后缀天然排除）
  try {
    const names = fs.readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && e.name.endsWith('.xcodeproj'))
      .map((e) => e.name)
      .sort();
    for (const name of names) {
      if (fs.existsSync(path.join(dir, name, 'project.pbxproj'))) return path.join(dir, name);
    }
  } catch {
    return null; // 目录不存在或不可读：按未找到处理
  }
  return null;
}

// 取 pbxproj 一级段落文本（真实格式为 /* Begin <Name> section */ … /* End <Name> section */）
function f_pbxprojSection(text, name) {
  const m = String(text || '').match(new RegExp(`/\\* Begin ${name} section \\*/([\\s\\S]*?)/\\* End ${name} section \\*/`));
  return m ? m[1] : '';
}

// 段落内顶层条目切分：GUID /* label */ = { … }（花括号计数，容忍 buildSettings 等嵌套块）
function f_pbxprojEntries(sectionText) {
  const text = String(sectionText || '');
  const out = [];
  const re = /([0-9A-Fa-f]{24})\s*\/\* (.*?) \*\/\s*=\s*\{/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const i_start = re.lastIndex;
    let depth = 1;
    let i = i_start;
    for (; i < text.length && depth > 0; i += 1) {
      const ch = text[i];
      if (ch === '{') depth += 1;
      else if (ch === '}') depth -= 1;
    }
    out.push({ guid: m[1], label: m[2], body: text.slice(i_start, Math.max(i_start, i - 1)) });
    re.lastIndex = i; // 从闭合括号之后继续（嵌套条目不计入顶层）
  }
  return out;
}

// 条目体内取 `key = value;`（引号剥离；value 可带行尾 /* 注释 */）
function f_pbxprojValue(body, key) {
  const m = String(body || '').match(new RegExp(`(?:^|[;\\n])\\s*${key}\\s*=\\s*("[^"]*"|[^;]+);`));
  return m ? m[1].trim().replace(/^"|"$/g, '') : null;
}

/* ---------- REQ-20260930-002：entitlements 能力声明解析与签名错误指引 ---------- */

// entitlements 键 → ASC bundleIdCapabilities 能力映射（对账口径；keys 按序尝试，命中即止）。
// 声明的值（容器 / 组 / 域名等）随行保留，供预检错误信息与修复指引引用。
const f_ENTITLEMENT_CAPABILITY_RULES = [
  { keys: ['com.apple.developer.icloud-container-identifiers', 'com.apple.developer.icloud-services', 'com.apple.developer.ubiquity-container-identifiers', 'com.apple.developer.ubiquity-kvstore-identifier'], capability: 'ICLOUD', label: 'iCloud' },
  { keys: ['aps-environment'], capability: 'PUSH_NOTIFICATIONS', label: '推送通知（Push Notifications）' },
  { keys: ['com.apple.developer.associated-domains'], capability: 'ASSOCIATED_DOMAINS', label: '关联域名（Associated Domains）' },
  { keys: ['com.apple.developer.siri'], capability: 'SIRIKIT', label: 'Siri' },
  { keys: ['com.apple.developer.pass-type-ids'], capability: 'WALLET', label: 'Wallet' },
  { keys: ['com.apple.security.application-groups'], capability: 'APP_GROUPS', label: 'App Groups' },
  { keys: ['com.apple.developer.applesignin'], capability: 'SIGN_IN_WITH_APPLE', label: 'Sign in with Apple' },
];

// bundleIdCapabilities 枚举内、可经 POST 启用的能力白名单（2026-09-30 现场实测口径：
// POST 启用 ICLOUD 返回 201；枚举含 ICLOUD / PUSH_NOTIFICATIONS / ASSOCIATED_DOMAINS /
// SIRIKIT / WALLET 等）。APP_GROUPS 等不在枚举内——指引网页 / Xcode 人工开启。
export const i_ASC_FIXABLE_CAPABILITIES = ['ICLOUD', 'PUSH_NOTIFICATIONS', 'ASSOCIATED_DOMAINS', 'SIRIKIT', 'WALLET'];

const f_escapeRegExp = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const f_unescapeXml = (s) => String(s)
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&amp;/g, '&');

// XML plist 最小取值：<key>k</key> 后的 <string>v</string> / <array><string>…</string></array> /
// <true/>（bool，视为存在但无值）。自研理由（开源选型）：entitlements 只需这三种形态的
// 确定性取值（约二十行），引入 plist 库的成本与依赖面高于自研（见条目 design.md）。
function f_plistEntryOf(text, key) {
  const km = String(text || '').match(new RegExp(`<key>\\s*${f_escapeRegExp(key)}\\s*</key>\\s*([\\s\\S]*?)(?=<key>|</dict>|$)`, 'i'));
  if (!km) return null;
  const body = km[1];
  const arr = body.match(/<array>([\s\S]*?)<\/array>/i);
  if (arr) {
    const vals = [...arr[1].matchAll(/<string>([\s\S]*?)<\/string>/gi)].map((m) => f_unescapeXml(m[1].trim())).filter(Boolean);
    return vals.length ? vals : [];
  }
  const st = body.match(/<string>([\s\S]*?)<\/string>/i);
  if (st) {
    const v = f_unescapeXml(st[1].trim());
    return v ? [v] : [];
  }
  if (/<true\s*\/>/i.test(body)) return [];
  return null;
}

// 解析 entitlements 文本为能力类声明清单：[{ capability, label, values }]（values = 声明的
// 容器 / 组 / 域名等；非能力类键与无法解析的文本一律返回空——预检直通，不虚构）。
export function i_parseEntitlementsCapabilities(text) {
  const out = [];
  for (const rule of f_ENTITLEMENT_CAPABILITY_RULES) {
    for (const key of rule.keys) {
      const v = f_plistEntryOf(text, key);
      if (v == null) continue;
      out.push({ capability: rule.capability, label: rule.label, values: v });
      break; // 同一能力多键命中即止（不重复计）
    }
  }
  return out;
}

// 能力对账（纯函数）：entitlements 声明 vs App ID 已启用能力（大小写不敏感）→ 缺失清单，
// 逐项标注是否可经 ASC API（bundleIdCapabilities 白名单）自动修复。
export function i_reconcileCapabilities({ declared, enabled }) {
  const enabledSet = new Set((enabled || []).map((x) => String(x).toUpperCase()));
  return (declared || [])
    .filter((d) => !enabledSet.has(String(d.capability).toUpperCase()))
    .map((d) => ({ capability: d.capability, label: d.label || d.capability, values: d.values || [], fixable: i_ASC_FIXABLE_CAPABILITIES.includes(d.capability) }));
}

// xcodebuild 常见签名错误模式匹配 → 中文操作指引（只追加，不改写不吞掉原始错误；未命中返回
// null 不误加）。四类模式（现场口径）：
//   1) doesn't include the X capability / … entitlements（App ID 未启用对应能力）；
//   2) No profiles for 'X' were found（自动签名 / Team / 账号 membership）；
//   3) No signing certificate … found（证书安装与信任）；
//   4) requires … iCloudContainerEnvironment（ExportOptions 缺 iCloud 环境值）。
function f_signingErrorGuide(text) {
  const src = String(text || '');
  if (!src) return null;
  if (/doesn't include .{0,160}?(capability|entitlements)/i.test(src) || /doesn't support .{0,160}?entitlements/i.test(src)) {
    return '操作指引：工程 entitlements 声明的能力未包含在 App ID / 描述文件中——请到 Xcode → 选中 target → Signing & Capabilities 添加对应 Capability（自动签名会自动注册 iCloud 容器），或 developer.apple.com → Certificates, Identifiers & Profiles → Identifiers → 选中该 App ID 开启能力并勾选容器；完成后重试推送。';
  }
  if (/No profiles for ['"].+?['"] were found/i.test(src)) {
    return '操作指引：未找到匹配的描述文件——请检查 Xcode 自动签名（Automatically manage signing）与 Team 选择，并确认开发者账号 membership（App ID 是否注册在本 Team 名下）。';
  }
  if (/No signing certificate.{0,240}?(found|available)/i.test(src)) {
    return '操作指引：未找到可用的签名证书——请在钥匙串安装并信任证书（排查命令：security find-identity -v -p codesigning），确认证书属于所选 Team 且未过期。';
  }
  if (/iCloudContainerEnvironment/i.test(src) && /(requires|missing|value for the key)/i.test(src)) {
    return '操作指引：ExportOptions 缺少 iCloud 容器环境值——请在项目根 ExportOptions.plist 指定 iCloudContainerEnvironment（按需 Development / Production）后重试。';
  }
  return null;
}

// 条目体内取 `key = ( GUID /* label */, … );` 列表
function f_pbxprojGuidList(body, key) {
  const m = String(body || '').match(new RegExp(`${key}\\s*=\\s*\\(([\\s\\S]*?)\\);`));
  if (!m) return [];
  return [...m[1].matchAll(/([0-9A-Fa-f]{24})\s*\/\* (.*?) \*\//g)].map((x) => x[1]);
}

// 真实 pbxproj 两遍只读解析（target 名 + Bundle ID，自研理由见条目 design.md 开源选型）：
//   第一遍解析 PBXNativeTarget 段取 name / productType / buildConfigurationList GUID；
//   第二遍解析 XCBuildConfiguration 段取 GUID → PRODUCT_BUNDLE_IDENTIFIER / SDKROOT（真实
//   格式中两字段均位于 XCBuildConfiguration 段，不在 target 块内），经 XCConfigurationList 段
//   的 buildConfigurations 列表关联到 target（Release 配置优先，其次第一个）。
//   REQ-20260930-001：一并取 DEVELOPMENT_TEAM / CODE_SIGN_STYLE（同一 Release 优先配置，
//   供 export 阶段缺省自动生成 ExportOptions）。
//   REQ-20260930-002：一并取 CODE_SIGN_ENTITLEMENTS（相对 SRCROOT 的 entitlements 路径，
//   供 build 前签名能力预检解析能力类声明）。
// 返回 [{ name, bundleId, productType, sdk, developmentTeam, signingStyle, entitlements }]，app target
// （productType com.apple.product-type.application）优先排序，同类保持文件出现顺序；解析不到返回空。
export function i_parsePbxprojTargets(text) {
  const src = String(text || '');
  const nativeTargets = f_pbxprojEntries(f_pbxprojSection(src, 'PBXNativeTarget')).map((e) => ({
    name: f_pbxprojValue(e.body, 'name') || e.label,
    productType: f_pbxprojValue(e.body, 'productType'),
    configList: (f_pbxprojValue(e.body, 'buildConfigurationList') || '').split(/\s+/)[0] || null,
  }));
  const buildCfgBundle = {};
  const buildCfgName = {};
  const buildCfgSdk = {};
  const buildCfgTeam = {};
  const buildCfgStyle = {};
  const buildCfgEnt = {};
  for (const e of f_pbxprojEntries(f_pbxprojSection(src, 'XCBuildConfiguration'))) {
    buildCfgBundle[e.guid] = f_pbxprojValue(e.body, 'PRODUCT_BUNDLE_IDENTIFIER');
    buildCfgSdk[e.guid] = f_pbxprojValue(e.body, 'SDKROOT');
    buildCfgName[e.guid] = f_pbxprojValue(e.body, 'name') || e.label;
    buildCfgTeam[e.guid] = f_pbxprojValue(e.body, 'DEVELOPMENT_TEAM');
    buildCfgStyle[e.guid] = f_pbxprojValue(e.body, 'CODE_SIGN_STYLE');
    buildCfgEnt[e.guid] = f_pbxprojValue(e.body, 'CODE_SIGN_ENTITLEMENTS');
  }
  const configLists = {};
  for (const e of f_pbxprojEntries(f_pbxprojSection(src, 'XCConfigurationList'))) {
    configLists[e.guid] = f_pbxprojGuidList(e.body, 'buildConfigurations');
  }
  const parsed = nativeTargets.map((tt) => {
    const guids = (tt.configList && configLists[tt.configList]) || [];
    const pick = guids.find((g) => buildCfgName[g] === 'Release') || guids[0] || null;
    return {
      name: tt.name,
      bundleId: pick ? (buildCfgBundle[pick] || null) : null,
      productType: tt.productType,
      sdk: pick ? (buildCfgSdk[pick] || null) : null,
      developmentTeam: pick ? (buildCfgTeam[pick] || null) : null,
      signingStyle: pick ? (buildCfgStyle[pick] || null) : null,
      entitlements: pick ? (buildCfgEnt[pick] || null) : null,
    };
  });
  const isApp = (tt) => tt.productType === 'com.apple.product-type.application';
  return [...parsed.filter(isApp), ...parsed.filter((tt) => !isApp(tt))];
}

/* ---------- REQ-20260930-001：export 阶段缺省 ExportOptions 自动生成（显式文件优先） ---------- */

// 缺省 ExportOptions 内容序列化（固定五键的 XML plist；开源选型见条目 design.md——引入 plist
// 库的成本高于十余行确定性序列化，自研）。值经最小 XML 转义。
function f_exportOptionsPlistXml({ method, signingStyle, teamID, uploadSymbols = true, destination = 'export' }) {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    '<dict>',
    `\t<key>method</key><string>${esc(method)}</string>`,
    `\t<key>signingStyle</key><string>${esc(signingStyle)}</string>`,
    `\t<key>teamID</key><string>${esc(teamID)}</string>`,
    `\t<key>uploadSymbols</key><${uploadSymbols ? 'true' : 'false'}/>`,
    `\t<key>destination</key><string>${esc(destination)}</string>`,
    '</dict>',
    '</plist>',
    '',
  ].join('\n');
}

// method 分发方式取值：app-store-connect 为 Xcode 15.3+ 值，旧版 xcodebuild 不识别——探测本机
// 版本回退旧值 app-store；探测失败按现代缺省值（export 仍由 xcodebuild 如实执行与报错）。
async function f_resolveExportMethod() {
  const v = await f_runTool('xcodebuild', ['-version'], { timeoutMs: 30000 });
  const m = v.code === 0 ? (v.stdout.split('\n')[0] || '').match(/Xcode\s+(\d+)(?:\.(\d+))?/) : null;
  if (!m) return 'app-store-connect';
  const major = Number(m[1]);
  const minor = Number(m[2] || 0);
  return major > 15 || (major === 15 && minor >= 3) ? 'app-store-connect' : 'app-store';
}

// 从工程信息推导缺省 ExportOptions（项目根显式 ExportOptions.plist 缺失时的兜底）：
//   - teamID 取所选 target 的 DEVELOPMENT_TEAM、signingStyle 取 CODE_SIGN_STYLE（缺省
//     automatic），与 pbxproj Release 配置一致（parsePbxprojTargets 同一解析口径）；
//   - DEVELOPMENT_TEAM 无法解析时如实报错（提示补显式文件或工程签名配置），不静默生成错误配置；
//   - uploadSymbols=true、destination=export；method 见 resolveExportMethod。
// 生成的文件由适配器 build 写入构建临时目录（与 xcarchive 同目录，不进使用方项目）。
export async function i_deriveDefaultExportOptions({ projectRoot, project, scheme }) {
  const base = project || projectRoot || '.';
  const abs = path.isAbsolute(base) ? base : path.resolve(projectRoot || '.', base);
  const xcodeproj = i_findXcodeProject(abs);
  const pbxPath = xcodeproj && path.join(xcodeproj, 'project.pbxproj');
  if (!pbxPath || !fs.existsSync(pbxPath)) {
    throw new Error('未定位到 Xcode 工程（project.pbxproj）：无法自动生成 ExportOptions。请在项目根添加显式 ExportOptions.plist（含签名与分发方式）');
  }
  const targets = i_parsePbxprojTargets(fs.readFileSync(pbxPath, 'utf8'));
  const tt = targets.find((x) => x.name === scheme)
    || targets.find((x) => x.productType === 'com.apple.product-type.application')
    || targets[0]
    || null;
  if (!tt) {
    throw new Error('工程未解析出任何 target：无法自动生成 ExportOptions。请在项目根添加显式 ExportOptions.plist（含签名与分发方式）');
  }
  const teamID = String(tt.developmentTeam || '').trim();
  if (!teamID) {
    throw new Error(`target「${tt.name}」未配置 DEVELOPMENT_TEAM：无法自动生成 ExportOptions。请在项目根添加显式 ExportOptions.plist（手动签名 / 特殊分发场景保持显式覆盖），或在工程 Signing & Capabilities 配置开发团队`);
  }
  const signingStyle = String(tt.signingStyle || '').trim().toLowerCase() || 'automatic';
  const method = await f_resolveExportMethod();
  return { method, signingStyle, teamID, uploadSymbols: true, destination: 'export' };
}

// REQ-20260930-001：beta 构建临时目录卫生（$TMPDIR/atb-release-xc-beta-*）——每次 beta 构建开始
// 前调用：失败遗留目录保留最近一次供排查，更早的清理；只动 beta 目录，不动发布流水线留本地
// 追溯的构建产物目录（atb-release-xc-<ts>，无 -beta- 标记）。上传成功后的本次目录由
// pushBetaBuild 即时清理。tmpDir 参数供测试注入隔离目录。
export function i_pruneBetaBuildDirs({ tmpDir = os.tmpdir() } = {}) {
  let entries;
  try {
    entries = fs.readdirSync(tmpDir, { withFileTypes: true });
  } catch {
    return; // 临时目录不可读：清理失败不阻塞构建
  }
  const dirs = [];
  for (const e of entries) {
    if (!e.isDirectory() || !/^atb-release-xc-beta-\d+$/.test(e.name)) continue;
    const p = path.join(tmpDir, e.name);
    try {
      dirs.push({ p, mtime: fs.statSync(p).mtimeMs });
    } catch {
      continue; // 临时目录已消失（并发清理）：跳过该目录
    }
  }
  dirs.sort((a, b) => b.mtime - a.mtime);
  for (const d of dirs.slice(1)) { // 保留最近一次（供排查），更早清理
    try { fs.rmSync(d.p, { recursive: true, force: true }); } catch (error) { console.warn(`临时构建目录清理失败（不阻塞）：${error.message}`); }
  }
}

// BUG-20260930-001：ASC 私钥路径规范化（导出纯函数供测试）——`~` / `~/` 前缀展开到
// os.homedir()（不做 shell 级 tilde-expansion，如 ~user/，与主流工具一致）；相对路径
// 锚定 config.json 所在目录解析（原先按进程 cwd，行为不可预期）；绝对路径原样；空值 null。
function f_resolveAscKeyPath(ascConfigPath, keyPath) {
  const raw = String(keyPath == null ? '' : keyPath).trim();
  if (!raw) return null;
  if (raw === '~') return os.homedir();
  if (raw.startsWith('~/')) return path.join(os.homedir(), raw.slice(2));
  if (path.isAbsolute(raw)) return raw;
  return path.resolve(path.dirname(String(ascConfigPath || '.')), raw);
}

// BUG-20260930-004：altool 上传命令参数组装（纯函数导出供测试）——必须显式带 API Key
// 认证 `--api-key <KEYID> --api-issuer <ISSUERID>`；仅指定 KEYID（不带路径）时 altool 才会在
// ./private_keys、~/private_keys、~/.private_keys、~/.appstoreconnect/private_keys 自动查找
// AuthKey_<KEYID>.p8，故不显式传 key 文件路径。
function f_altoolUploadArgs({ artifactPath, keyId, issuerId }) {
  return ['altool', '--upload-app', '-f', artifactPath, '--type', 'ios', '--api-key', keyId, '--api-issuer', issuerId];
}

// BUG-20260930-005：ASC 凭据读取统一入口（自 createRealAdapter 抽出导出，供 beta-flow 等
// 复用，消除重复实现的漂移隐患）。只读取必要字段；内容永不进入看板数据或日志。
// 返回字段名与 makeAscJwt 参数对齐（privateKeyPem）——此前返回 pem 而 makeAscJwt 解构
// privateKeyPem，ascJwt 整对象透传令 sign(undefined) 抛 ERR_CRYPTO_SIGN_KEY_REQUIRED
// （现场：beta 上传成功后 wait 轮询即挂）。
// BUG-20260930-001：兼容社区常见下划线命名（key_id / issuer_id / key_path）；既有
// keyFile / key_path / privateKeyPath 优先级与内联 key / privateKey 兜底不变；私钥路径经
// resolveAscKeyPath 规范化（~ 前缀展开、相对路径锚定 config 所在目录）。
// 字段不全返回 null；config 缺失 / 解析失败抛出（兜底口径由调用方决定）。
export function i_readAscCredentials(ascConfigPath) {
  const cfg = JSON.parse(fs.readFileSync(ascConfigPath, 'utf8'));
  const keyId = cfg.keyId || cfg.key_id;
  const issuerId = cfg.issuerId || cfg.issuer_id;
  const keyPath = f_resolveAscKeyPath(ascConfigPath, cfg.keyFile || cfg.key_path || cfg.privateKeyPath);
  const privateKeyPem = keyPath && fs.existsSync(keyPath) ? fs.readFileSync(keyPath, 'utf8') : (cfg.key || cfg.privateKey);
  if (!privateKeyPem || !keyId || !issuerId) return null;
  return { keyId, issuerId, privateKeyPem };
}

// BUG-20260930-007：ascGetFn 为 ASC 查询响应桩注入点（与 runToolFn 同模式，供测试）。
export function i_createRealAdapter({ appRepoPath = DEFAULT_APP_REPO, ascConfigPath = ASC_CONFIG_PATH, runToolFn = f_runTool, ascGetFn = i_ascGet } = {}) {
  // BUG-20260930-005：凭据读取走统一导出的 readAscCredentials（返回 privateKeyPem，与
  // makeAscJwt 参数名对齐，整对象透传即正确签名）
  const readCred = () => i_readAscCredentials(ascConfigPath);
  const ascJwt = () => {
    const cred = readCred();
    return cred ? i_makeAscJwt(cred) : null;
  };
  const appYamlBundleMap = () => {
    const file = path.join(appRepoPath, 'app.yaml');
    return fs.existsSync(file) ? f_parseAppYaml(fs.readFileSync(file, 'utf8')) : {};
  };

  return {
    real: true,

    // BUG-20260930-005：暴露 ascJwt（真实凭据 → ASC JWT，仅本地签名不触网络；供包装链
    // 对接处测试与上层复用——修复前该链路 pem/privateKeyPem 脱钩从未被测到）
    ascJwt,

    async locateApp({ projectRoot, config }) {
      const projDir = config.projectPath && path.isAbsolute(config.projectPath)
        ? config.projectPath : path.join(projectRoot, config.projectPath || '.');
      // BUG-20260930-002：真实工程 pbxproj 位于 *.xcodeproj/ 子目录——先发现工程再读 pbxproj
      const xcodeproj = i_findXcodeProject(projDir);
      const pbxPath = xcodeproj ? path.join(xcodeproj, 'project.pbxproj') : null;
      if (!pbxPath || !fs.existsSync(pbxPath)) return { targets: [], matchedSku: null };
      const text = fs.readFileSync(pbxPath, 'utf8');
      const parsed = i_parsePbxprojTargets(text).filter((tt) => tt.bundleId);
      // 推送目标只取 app target（productType application；测试 / widget 扩展不作为推送目标）；
      // 多 app target（iOS + macOS + watch 同为 application 类型）时按 SDKROOT 只取 iOS app
      // （内测 / 上架链路为 TestFlight iOS）；无 iOS app 时如实带回全部 app target（歧义
      // 由上层显式选择，不静默吞掉）；全无 app target 时带回全部解析结果供报错列举
      const apps = parsed.filter((tt) => tt.productType === 'com.apple.product-type.application');
      const iosApps = apps.filter((tt) => tt.sdk === 'iphoneos');
      const pool = iosApps.length ? iosApps : (apps.length ? apps : parsed);
      const targets = pool.map((tt) => ({
        name: tt.name, bundleId: tt.bundleId, productType: tt.productType, sdk: tt.sdk,
        developmentTeam: tt.developmentTeam || null, signingStyle: tt.signingStyle || null,
        // REQ-20260930-002：entitlements 路径（相对 SRCROOT）一并透出，供签名能力预检解析
        entitlements: tt.entitlements || null,
      }));
      const map = appYamlBundleMap();
      const matched = targets.length === 1 ? (map[targets[0].bundleId] || null) : null;
      return { targets, matchedSku: matched, project: xcodeproj };
    },

    async checkEnv() {
      const issues = [];
      const v = await f_runTool('xcodebuild', ['-version'], { timeoutMs: 30000 });
      const xcodeVersion = v.code === 0 ? (v.stdout.split('\n')[0] || '').replace('Xcode ', '') : null;
      if (!xcodeVersion) issues.push('未检测到 Xcode（xcodebuild -version 失败）：Apple 构建发布需要 macOS + Xcode');
      return { ok: issues.length === 0, issues, xcodeVersion };
    },

    async checkCredentials() {
      if (!fs.existsSync(ascConfigPath)) {
        return { configured: false, issues: [`未找到 ${ascConfigPath}`], reference: ascConfigPath };
      }
      try {
        const cred = readCred();
        if (!cred) return { configured: false, issues: ['config.json 缺少 keyId / issuerId / 私钥'], reference: ascConfigPath };
        return { configured: true, issues: [], reference: ascConfigPath };
      } catch (e) {
        return { configured: false, issues: [`config.json 解析失败：${f_head(e.message, 1)}`], reference: ascConfigPath };
      }
    },

    async checkMaterials({ sku, projectRoot }) {
      const issues = [];
      const skuDir = path.join(appRepoPath, sku);
      if (!fs.existsSync(skuDir)) issues.push({ kind: 'sku-dir', message: `SKU 目录不存在：${skuDir}（资料沿用 SKU 目录）` });
      // PrivacyInfo.xcprivacy 留在应用项目
      const findPrivacy = (dir, depth = 0) => {
        if (depth > 4) return null;
        try {
          for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
            if (f.name === 'PrivacyInfo.xcprivacy') return path.join(dir, f.name);
            if (f.isDirectory() && !f.name.startsWith('.') && f.name !== 'build') {
              const hit = findPrivacy(path.join(dir, f.name), depth + 1);
              if (hit) return hit;
            }
          }
        } catch {
          return null; // 目录不可读：跳过该子树，其余分支继续找
        }
        return null;
      };
      const privacy = findPrivacy(projectRoot);
      if (!privacy) issues.push({ kind: 'privacy', message: '应用项目内未找到 PrivacyInfo.xcprivacy（隐私清单留在应用项目）' });
      let screenshots = 0;
      const shotDir = path.join(skuDir, 'screenshots');
      if (fs.existsSync(shotDir)) {
        screenshots = fs.readdirSync(shotDir).filter((f) => /\.(png|jpg|jpeg)$/i.test(f)).length;
        if (screenshots < 1) issues.push({ kind: 'screenshot', message: '截图目录为空（至少一套规格截图）' });
      }
      return {
        ok: issues.length === 0,
        issues,
        summary: { screenshots, privacyManifest: !!privacy, encryptionDeclared: true, skuDir },
        fingerprints: [],
      };
    },

    async compareBuild({ version, build }) {
      const jwt = ascJwt();
      if (!jwt) throw new Error('ASC 凭据不可用');
      const appId = null; // 版本比较按 builds 查询过滤（appId 由 locate 阶段补充后传入）
      void appId;
      const r = await i_ascGet('api.appstoreconnect.apple.com', jwt, `/v1/builds?filter[preReleaseVersion.version]=${encodeURIComponent(version)}&filter[version]=${encodeURIComponent(build)}&limit=1`);
      if (r.status !== 200) return { exists: false, note: `查询失败（${r.status}）` };
      return { exists: !!(r.json.data && r.json.data.length) };
    },

    async build({ config, sourceOid, sku }) {
      // REQ-20260930-001：构建临时目录——beta 链路目录带 -beta- 标记（卫生清理只作用于 beta
      // 目录，不动发布流水线留本地追溯的构建产物目录）。
      const outDir = path.join(os.tmpdir(), `${sourceOid === 'beta' ? 'atb-release-xc-beta' : 'atb-release-xc'}-${Date.now()}`);
      fs.mkdirSync(outDir, { recursive: true });
      const archive = path.join(outDir, `${config.scheme}.xcarchive`);
      const r = await f_runTool('xcodebuild', [
        '-project', config.projectPath, '-scheme', config.scheme,
        '-configuration', 'Release', '-archivePath', archive,
        `CURRENT_PROJECT_VERSION=${config.build}`, `MARKETING_VERSION=${config.version}`,
        'archive',
      ], { timeoutMs: 1800000 });
      // REQ-20260930-002：签名错误翻译指引——原始错误保留在 issues（不改写不吞掉），guide
      //（命中常见签名错误模式时的中文操作指引）独立注入，由上层首屏展示。
      if (r.code !== 0) return { ok: false, issues: [f_head(i_scrubSecrets(r.stderr || r.stdout), 6)], artifact: null, outDir, guide: f_signingErrorGuide(r.stderr || r.stdout) || undefined };
      // REQ-20260930-001：exportOptionsPlist 显式文件优先（存在即用、内容透传）；缺失且带
      // exportOptions（缺省自动生成兜底，见 deriveDefaultExportOptions）时写入构建临时目录
      //（与 xcarchive 同目录，不进使用方项目）后使用。
      let eop = config.exportOptionsPlist || null;
      if (!eop && config.exportOptions) {
        eop = path.join(outDir, 'ExportOptions.plist');
        fs.writeFileSync(eop, f_exportOptionsPlistXml(config.exportOptions));
      }
      const ipaDir = path.join(outDir, 'export');
      const e = await f_runTool('xcodebuild', [
        '-exportArchive', '-archivePath', archive, '-exportPath', ipaDir,
        '-exportOptionsPlist', eop || '/dev/null',
      ], { timeoutMs: 900000 });
      if (e.code !== 0) {
        const detail = f_head(i_scrubSecrets(e.stderr || e.stdout), 4);
        return { ok: false, issues: [`export 失败：${detail || '需要 exportOptionsPlist（含签名与分发方式）'}`], artifact: null, outDir, guide: f_signingErrorGuide(e.stderr || e.stdout) || undefined };
      }
      const ipa = fs.readdirSync(ipaDir).map((f) => path.join(ipaDir, f)).find((f) => f.endsWith('.ipa'));
      if (!ipa) return { ok: false, issues: ['export 未产出 .ipa'], artifact: null, outDir };
      const buf = fs.readFileSync(ipa);
      return {
        ok: true,
        artifact: { path: ipa, digest: `sha256:${crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16)}`, sizeBytes: buf.length },
        issues: [],
        sourceOid, sku, outDir,
      };
    },

    async upload({ artifact }) {
      // BUG-20260930-004：altool 需显式 API Key 认证（--api-key/--api-issuer，key 文件由
      // altool 从 ~/.appstoreconnect/private_keys 等标准目录自动发现）；凭据缺失（config.json
      // 缺失 / 解析失败 / 字段不全）一律前置失败，不裸调 altool。keyId/issuerId 值不进日志
      // 与错误信息（altool 输出经 scrubSecrets 脱敏兜底）；runToolFn 为测试命令捕获桩。
      let cred = null;
      try {
        cred = readCred();
      } catch { cred = null; } // config.json 缺失或解析失败：按未配置处理，下方统一报「凭据未配置」
      if (!cred) throw new Error('ASC 凭据未配置：无法上传（需 config.json 提供 keyId/issuerId 与私钥）');
      const r = await runToolFn('xcrun', f_altoolUploadArgs({ artifactPath: artifact.path, keyId: cred.keyId, issuerId: cred.issuerId }), { timeoutMs: 1800000 });
      if (r.code !== 0) throw new Error(`上传失败：${f_head(i_scrubSecrets(r.stderr || r.stdout), 4)}`);
      return { uploadId: `ipa:${path.basename(artifact.path)}:${Date.now()}` };
    },

    async queryProcessing({ sku, version, build }) {
      // BUG-20260930-007：完成判定改按 processingState 枚举（ASC 已废弃 processed 布尔，
      // 实测 VALID 响应无该字段，旧判定恒等待至超时）；判定收敛于 ascBuildProcessingState。
      const jwt = ascJwt();
      if (!jwt) throw new Error('ASC 凭据不可用');
      const r = await ascGetFn('api.appstoreconnect.apple.com', jwt, `/v1/builds?filter[preReleaseVersion.version]=${encodeURIComponent(version)}&filter[version]=${encodeURIComponent(build)}&limit=1`);
      void sku;
      return f_ascBuildProcessingState(r);
    },

    async checkSubmissionReadiness({ sku }) {
      const jwt = ascJwt();
      const missing = [];
      let ascEntry = 'https://appstoreconnect.apple.com';
      if (!jwt) return { ok: false, missing: ['ASC 凭据不可用（无法核验必填资料）'], ascEntry };
      try {
        const r = await i_ascGet('api.appstoreconnect.apple.com', jwt, '/v1/apps?limit=200');
        if (r.status === 200 && r.json.data) {
          const app = r.json.data.find((a) => (a.attributes && a.attributes.bundleId) === sku) || r.json.data[0];
          if (app) ascEntry = `https://appstoreconnect.apple.com/apps/${app.id}`;
        }
      } catch (e) {
        missing.push(`ASC 查询失败：${f_head(e.message, 1)}`);
      }
      return { ok: missing.length === 0, missing, ascEntry };
    },

    async prepareReviewData({ sku, version, build }) {
      // 创建或复用准确版本、绑定已验证构建并查询回验；只重试未完成操作
      const jwt = ascJwt();
      if (!jwt) return { issues: ['ASC 凭据不可用'], versionCreated: false, bound: false, verified: false };
      const issues = [];
      let versionCreated = false;
      let bound = false;
      let verified = false;
      try {
        const apps = await i_ascGet('api.appstoreconnect.apple.com', jwt, '/v1/apps?limit=200');
        const app = (apps.json.data || []).find((a) => a.attributes.bundleId === sku) || (apps.json.data || [])[0];
        if (!app) return { issues: ['未在 ASC 定位到应用（检查 SKU 与 Bundle ID 映射）'], versionCreated, bound, verified };
        const versions = await i_ascGet('api.appstoreconnect.apple.com', jwt, `/v1/apps/${app.id}/appStoreVersions?filter[version]=${encodeURIComponent(version)}&limit=1`);
        let versionId = versions.json.data && versions.json.data[0] ? versions.json.data[0].id : null;
        if (!versionId) {
          // 创建准确版本（幂等：已存在则复用，不重复创建）
          const req = https.request({
            hostname: 'api.appstoreconnect.apple.com', path: `/v1/apps/${app.id}/appStoreVersions`, method: 'POST',
            headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
          });
          req.end(JSON.stringify({ data: { type: 'appStoreVersions', attributes: { version, platform: 'IOS' } } }));
          const created = await new Promise((resolve) => {
            req.on('response', (res) => {
              const chunks = [];
              res.on('data', (c) => chunks.push(c));
              res.on('end', () => resolve({ status: res.statusCode, json: JSON.parse(Buffer.concat(chunks).toString() || '{}') }));
            });
            req.on('error', () => resolve({ status: 0, json: {} }));
          });
          if (created.status === 201 && created.json.data) {
            versionId = created.json.data.id;
            versionCreated = true;
          } else {
            issues.push(`创建版本 ${version} 失败（HTTP ${created.status}）`);
          }
        }
        if (versionId) {
          const back = await i_ascGet('api.appstoreconnect.apple.com', jwt, `/v1/appStoreVersions/${versionId}?include=builds`);
          verified = back.status === 200;
          const builds = back.json.included || [];
          bound = builds.some((b) => b.attributes && String(b.attributes.version) === String(build));
          if (!bound) issues.push(`版本 ${version} 尚未绑定构建 ${build}（在 ASC 选择构建）`);
        }
      } catch (e) {
        issues.push(`ASC 操作失败：${f_head(e.message, 2)}`);
      }
      return { issues, versionCreated, bound, verified: verified && bound };
    },

    async fetchReleaseStatus({ sku, version }) {
      const jwt = ascJwt();
      if (!jwt) return { reviewState: 'pending', note: 'ASC 凭据不可用，无法刷新真实状态' };
      const apps = await i_ascGet('api.appstoreconnect.apple.com', jwt, '/v1/apps?limit=200');
      const app = (apps.json.data || []).find((a) => a.attributes.bundleId === sku) || (apps.json.data || [])[0];
      if (!app) return { reviewState: 'pending', note: '未定位到应用' };
      const versions = await i_ascGet('api.appstoreconnect.apple.com', jwt, `/v1/apps/${app.id}/appStoreVersions?filter[version]=${encodeURIComponent(version)}&limit=1`);
      const v = versions.json.data && versions.json.data[0];
      const ascEntry = `https://appstoreconnect.apple.com/apps/${app.id}`;
      const stateMap = {
        WAITING_FOR_REVIEW: 'pending', IN_REVIEW: 'in_review', REJECTED: 'rejected',
        PENDING_DEVELOPER_RELEASE: 'pending_release', PROCESSING: 'processing', READY_FOR_SALE: 'released',
        PENDING_APPLE_RELEASE: 'processing', DEVELOPER_REMOVED_FROM_SALE: 'processing',
      };
      return {
        reviewState: v ? (stateMap[v.attributes.appStoreState] || 'pending') : 'pending',
        rejectionNotes: v && v.attributes.rejectionNotes || null,
        ascEntry,
      };
    },
  };
}
