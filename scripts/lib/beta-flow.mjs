// REQ-20260929-004 版本计划内测（TestFlight）与上架（App Store Connect）流程 —— beta-flow。
// 把 Apple 系应用的内测 / 上架能力接入版本计划（六步页签「内测」+ 发布页上架区域）：
//   - 内测状态机（v.beta，版本记录落账，服务重启可恢复）：
//     idle → pushing（构建 → 上传）→ processing（等待 ASC 处理）→ testing（VALID）
//     → done（用户点击「内测完成」，completedAt 落账）；任一阶段失败 → failed（原因保留、
//     uploadId 保留——重试先查询已有上传，不重复上传）；
//   - REQ-20260930-004 重新上传（新构建号）：testing / failed 态经 rebuild 语义重新走完整
//     「构建 → 上传 → 等待处理」流程（构建号必异于旧值、上一构建号 / uploadId 落
//     v.beta.buildHistory 留痕）；「重试推送」的既有恢复语义（查询既有上传、不重复上传）不变；
//   - 上架自动化（v.storefront）：ASC API 可自动化的配置项清单逐项执行（重试只执行未完成项），
//     全项完成后经 fetchReleaseStatus 刷新上架状态（仅已上线 / READY_FOR_SALE 视为成功）；
//   - 外部系统（xcodebuild / ASC API）全部经适配器隔离；模拟适配器运行显式标注 simulated，
//     不表述为真实上传成功；凭据只引用 ~/.appstoreconnect/config.json（内容不落盘、不进日志，
//     scrubSecrets 兜底脱敏）；最终 Submit for Review 由用户在 ASC 手动操作，模块不调用提审接口。
// 数据落点：版本记录（build-store 的 version.json，runtime 应用数据），随版本计划保留。

import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import { i_AtbError } from './core.mjs';
import { i_listVersions, i_mutateVersion, i_readVersion } from './build-store.mjs';
import { i_versionNumberOf } from './publish-flow.mjs';
import { i_scrubSecrets } from './beta-store.mjs';
import { i_createRealAdapter as createRealAppleAdapter, i_findXcodeProject, i_makeAscJwt, i_ascGet, i_ascRequest, i_readAscCredentials, i_deriveDefaultExportOptions, i_pruneBetaBuildDirs, i_parsePbxprojTargets, i_parseEntitlementsCapabilities, i_reconcileCapabilities, i_ASC_FIXABLE_CAPABILITIES } from './beta-apple.mjs';
// 定时器显式走 lite-timer 门面（REQ-20261212-004）：未 t_mock 时原样转发原生，测试冻结时钟后由测试推进。
import { setTimeout } from 'litenvi-node/lite-timer.mjs';

const f_nowIso = () => new Date().toISOString();
const f_sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const f_head = (s, n = 4) => String(s || '').trim().split('\n').filter(Boolean).slice(0, n).join('\n');
const f_defaultBuildNo = () => String(Math.floor(Date.now() / 1000));

// REQ-20260930-004：重新上传的新构建号——沿用时间戳秒口径自动生成（不提供手填），且必不
// 同于上一构建号：同一秒内重传（生成值恰等于 prevBuild）时数字 +1 递增直至不同；prevBuild
// 缺省 / 非数字时直接取当前时间戳（必然不同）。
function f_nextBuildNoOf(prevBuild) {
  let n = f_defaultBuildNo();
  const prev = String(prevBuild ?? '');
  if (prev && prev === n) {
    const base = Number(prev);
    n = Number.isFinite(base) ? String(base + 1) : `${n}1`;
  }
  return n;
}

// 模块级活动执行索引（防重复触发；服务重启即空 → recoverBeta 判定中断）。
const active = new Set();

/* ---------- 状态与标签（前端复用同口径渲染） ---------- */

const f_BETA_STATUS_LABEL = {
  idle: '未开始', pushing: '推送中', processing: '等待处理', testing: '内测中', done: '已完成', failed: '失败',
};
const f_BETA_STAGE_LABEL = { build: '构建', upload: '上传', wait: 'ASC 处理' };

// 上架自动化配置项清单（依 app-store-release skill 流程划分的 API 可自动化部分）。
const f_STOREFRONT_ITEMS = [
  { key: 'version-create', label: '创建 ASC 版本并填写元信息' },
  { key: 'encryption', label: '加密合规声明' },
  { key: 'privacy', label: 'App 隐私信息' },
  { key: 'build-link', label: '构建关联' },
];
const f_STOREFRONT_STATUS_LABEL = {
  idle: '未上架', running: '配置中', partial: '部分失败', ready: '待提审', released: '已上线',
};

const f_betaLinks = (b) => ({
  ascEntry: b?.ascEntry || 'https://appstoreconnect.apple.com',
  testFlight: b?.testFlightUrl || 'https://appstoreconnect.apple.com',
});

// REQ-20260930-003：版本计划版本号（单一来源）——x.y.z 字段优先，存量计划回退计划编号
// 派生口径（与 publish-plan 的 versionNumber 同链）；均无 → null（调用方明确报错指引先
// 在版本计划填写版本号，不再提供手填入口）。
export function i_planVersionOf(v) {
  const ver = String(v?.version ?? '').trim();
  if (ver) return ver;
  return i_versionNumberOf(v?.id) || null;
}

// REQ-20260930-003：推送 / 同步请求的版本号锁定——请求体携带非空 version 且与版本计划
// 值不同 → 拒绝（服务端强制取计划值，防绕过界面直改）；一致 / 缺省 / 空串放行。
export function i_assertPlanVersion({ given, plan: i_plan }) {
  const g = String(given ?? '').trim();
  if (g && g !== i_plan) {
    throw new i_AtbError(`内测版本号已锁定为版本计划值 ${i_plan}：请求携带的版本号（${g}）不一致，已拒绝`);
  }
}

// REQ-20260930-003：CHANGELOG 小节解析（纯函数，规则见条目 design.md）——
//   标题层级：ATX `#`~`###`（1–3 级）行首匹配；
//   版本 token：标题文本中允许 `v` 前缀 / 可选方括号 `[1.1.0]`，前后边界为非
//     [A-Za-z0-9._-] 字符（1.1.0 不误命中 11.1.0 / 1.1.0-beta.1 / 1.1.01）；
//   小节文本：命中标题之后到下一个 ≤ 该层级标题之前（更深层子标题保留），剥离尾部
//     空行与 Markdown 链接引用定义（`[x]: url`）；多处命中取首个；空小节视为未命中。
//   REQ-20261001-002：解析不再截断——4000 上限的截断挪到 Markdown 转换之后
//   （见 i_markdownToPlainText 调用方），避免先截断源码、再转换出残缺语法符号。
const CHANGELOG_HEADING_RE = /^(#{1,3})\s+(.+?)\s*$/;
const CHANGELOG_LINK_DEF_RE = /^\[[^\]]+\]:\s*\S/;
const f_WHATS_NEW_MAX = 4000;

function f_parseChangelogSection(md, version) {
  const ver = String(version ?? '').trim();
  if (!ver || !md) return { found: false, text: null };
  const esc = ver.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tokenRe = new RegExp(`(?<![\\w.-])v?\\[?${esc}\\]?(?![\\w.-])`);
  const lines = String(md).split('\n');
  let i_start = -1;
  let level = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = CHANGELOG_HEADING_RE.exec(lines[i]);
    if (!m) continue;
    if (tokenRe.test(m[2])) { i_start = i; level = m[1].length; break; }
  }
  if (i_start < 0) return { found: false, text: null };
  const out = [];
  for (let i = i_start + 1; i < lines.length; i++) {
    const m = CHANGELOG_HEADING_RE.exec(lines[i]);
    if (m && m[1].length <= level) break;
    out.push(lines[i]);
  }
  while (out.length) {
    const last = out[out.length - 1];
    if (!last.trim() || CHANGELOG_LINK_DEF_RE.test(last)) out.pop();
    else break;
  }
  const text = out.join('\n').trim();
  if (!text) return { found: false, text: null };
  return { found: true, text };
}

// ---------- REQ-20261001-002：更新说明 Markdown 判定与转换 ----------

// 私有：行首构造判定（判定与转换同源，命中任一即视为 Markdown 整段进入转换）。
const WN_HEADING_LINE_RE = /^#{1,6}(?:\s|$)/;
const WN_ULIST_LINE_RE = /^[-*+]\s/;
const WN_OLIST_LINE_RE = /^\d+\.\s/;
const WN_QUOTE_LINE_RE = /^>/;
const WN_FENCE_LINE_RE = /^```|^~~~/;
const WN_HR_LINE_RE = /^-{3,}$|^\*{3,}$|^_{3,}$/;
// 私有：行内构造（图片先于链接；强调类下划线只在词边界外侧匹配——`SC_CASE_01` 类
// 蛇形命名标识符中的下划线不当作强调，纯文本整段透传因此不受影响）。
const WN_IMAGE_RE = /!\[([^\]]*)\]\(([^)]*)\)/g;
const WN_LINK_RE = /\[([^\]]+)\]\(([^)]*)\)/g;
const WN_CODE_RE = /`([^`]*)`/g;
const WN_EMPHASIS_RES = [
  /\*\*([^*]+)\*\*/g,
  /(?<![\w])__([^_]+)__(?![\w])/g,
  /~~([^~]+)~~/g,
  /\*([^*\s][^*]*)\*/g,
  /(?<![\w])_([^_\s][^_]*)_(?![\w])/g,
];

// 私有：单行不在围栏内时的行级与行内转换（引用前缀先剥，块级标记随后，行内最后）。
function f_convertWhatsNewLine(line) {
  let s = line;
  if (WN_QUOTE_LINE_RE.test(s)) s = s.replace(/^>\s?/, '');
  if (WN_HEADING_LINE_RE.test(s)) s = s.replace(/^#{1,6}\s+/, '');
  if (WN_ULIST_LINE_RE.test(s)) s = s.replace(/^[-*+]\s+/, '');
  else if (WN_OLIST_LINE_RE.test(s)) s = s.replace(/^\d+\.\s+/, '');
  s = s.replace(WN_IMAGE_RE, '$1').replace(WN_LINK_RE, '$1 ($2)').replace(WN_CODE_RE, '$1');
  for (const re of WN_EMPHASIS_RES) s = s.replace(re, '$1');
  return s;
}

// 私有：判定文本是否含 Markdown 构造，命中则整段转换为 ASC What's New 可读的普通文本；
// 未命中任何构造则原样透传（逐字节不变）。转换规则表见条目 README SPEC-02：按行处理，
// 行序、换行与空行结构保持；围栏行删除、块内文字原样保留；水平分割线整行删除；连续空行
// 压缩为一个；未列出的构造原样保留。仅本文件消费（黑盒用例经页面驱动），不导出。
// 开源选型结论（REQ-20260909-015）：strip-markdown@6 会整体删除代码块内容、默认丢弃链接
// 地址并按段落重排换行，与规则表相悖，故自研。
function f_markdownToPlainText(text) {
  const source = String(text ?? '');
  const lines = source.split('\n');
  let markdown = false;
  for (const line of lines) {
    if (WN_HEADING_LINE_RE.test(line) || WN_ULIST_LINE_RE.test(line) || WN_OLIST_LINE_RE.test(line)
      || WN_QUOTE_LINE_RE.test(line) || WN_FENCE_LINE_RE.test(line) || WN_HR_LINE_RE.test(line)) {
      markdown = true;
      break;
    }
  }
  if (!markdown) {
    markdown = [WN_IMAGE_RE, WN_LINK_RE, WN_CODE_RE, ...WN_EMPHASIS_RES].some((re) => re.test(source));
    [WN_IMAGE_RE, WN_LINK_RE, WN_CODE_RE, ...WN_EMPHASIS_RES].forEach((re) => re.lastIndex = 0);
    if (!markdown) return { markdown: false, text: source };
  }
  const converted = [];
  let inFence = false;
  for (const line of lines) {
    if (inFence) {
      if (WN_FENCE_LINE_RE.test(line)) inFence = false; // 围栏闭合行删除，块内文字行原样保留
      else converted.push(line);
      continue;
    }
    if (WN_FENCE_LINE_RE.test(line)) {
      inFence = true; // 围栏开启行删除
      continue;
    }
    if (WN_HR_LINE_RE.test(line)) continue; // 水平分割线整行删除（整行仅为 --- / *** / ___）
    converted.push(f_convertWhatsNewLine(line));
  }
  const collapsed = [];
  let prevBlank = false;
  for (const line of converted) {
    const blank = line.trim() === '';
    if (blank && prevBlank) continue; // 整行构造删除后不残留空行堆积：连续空行压缩为一个
    collapsed.push(line);
    prevBlank = blank;
  }
  return { markdown: true, text: collapsed.join('\n') };
}

// REQ-20260930-003：What's New 自动取 CHANGELOG 同步——解析项目根 CHANGELOG.md 当前版本
// 小节，经既有 syncBetaInfo / updateBetaInfo 链路写入 ASC What to Test。结果全部落
// v.beta.infoSync（不抛错、不阻塞推送主流程）：synced（含 source 来源标注）/ missing
//（CHANGELOG 缺失或无对应版本小节——如实提示、不写空文本）/ failed（含错误摘要，可重试）。
export async function i_syncWhatsNewFromChangelog({ dataDir, verId, projectRoot, version, adapter, retryMark }) {
  if (!adapter) adapter = i_createBetaAdapter();
  const v0 = i_readVersion(dataDir, verId);
  const b0 = v0.beta || {};
  const ver = String(version ?? b0.version ?? '').trim() || i_planVersionOf(v0);
  if (!ver) throw new i_AtbError('版本计划缺少版本号（x.y.z），无法同步 What\'s New');
  const patch = (fn) => i_mutateVersion(dataDir, verId, (r) => {
    if (!r.beta) r.beta = {};
    fn(r.beta);
  });
  if (!b0.sku) {
    patch((b) => {
      b.infoSync = { state: 'failed', error: '尚未定位到应用：请先「推送到 TestFlight」完成构建上传后再同步 What\'s New', at: f_nowIso() };
    });
    return i_readVersion(dataDir, verId).beta;
  }
  let md = null;
  try {
    md = fs.readFileSync(path.join(projectRoot || '.', 'CHANGELOG.md'), 'utf8');
  } catch {
    md = null;
  }
  const parsed = md ? f_parseChangelogSection(md, ver) : { found: false, text: null };
  if (!parsed.found) {
    const error = md
      ? `未找到 CHANGELOG 对应版本小节（版本 ${ver}）：不写空文本；可在项目根 CHANGELOG.md 增加 ${ver} 小节后重试`
      : '未找到项目根 CHANGELOG.md（What\'s New 自动同步依赖该文件）：请先创建 CHANGELOG.md';
    patch((b) => { b.infoSync = { state: 'missing', error, at: f_nowIso() }; });
    return i_readVersion(dataDir, verId).beta;
  }
  // REQ-20261001-002：发送前判定 Markdown 并转换为普通文本（SPEC-01/02）；截断在转换之后
  //（SPEC-03，口径 3999 字符 + `…` 沿用）。板内 v.beta.whatsNew 落账与实际发往 ASC 同为转换后文本。
  const plain = f_markdownToPlainText(parsed.text);
  const whatsNew = plain.text.length > f_WHATS_NEW_MAX ? `${plain.text.slice(0, f_WHATS_NEW_MAX - 1)}…` : plain.text;
  return f_syncBetaInfo({
    dataDir, verId, version: ver, whatsNew,
    source: plain.markdown ? `CHANGELOG · ${ver} 小节（Markdown 转普通文本）` : `CHANGELOG · ${ver} 小节`,
    adapter,
    ...(retryMark ? { retryMark } : {}),
  });
}

// BUG-20260930-009：瞬时型同步失败判定——「未在 ASC 查到构建」（构建刚上传时 ASC 索引延迟，
// 暂不可查）与网络 / 5xx 类（ASC API 超时、连接失败、HTTP 5xx）等待后重试即可成功；
// 鉴权失败、4xx 写入拒绝、CHANGELOG 缺小节（missing）等如实终态不在此列（重试无益，交人工
// 判断 / 手动重试）。注：主因端点修正后（What's New 经 betaBuildLocalizations 写入，见
// updateBetaInfo），旧缺陷错误「构建无 TestFlight 明细资源」不再产生、不列入瞬时集合。
const WN_TRANSIENT_RE = /未在 ASC 查到构建|HTTP 5\d\d|超时|ECONNRESET|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|EPIPE/;
// What to Test 写入 locale：内容来自中文 CHANGELOG → zh-Hans（无既有 zh-Hans localization 时
// 创建用；已有其他语种时更新既有展示位，见 updateBetaInfo）。
const WN_LOCALE = 'zh-Hans';


// BUG-20260930-009：What's New 自动同步带延迟重试——首次失败若属瞬时型（构建暂不可查 /
// 网络·5xx，见 transientWhatsNewFailure），按固定间隔自动补写（默认共 6 次、间隔 30s，
// 约 2.5 分钟窗口）。
// 瞬时失败经 syncBetaInfo 的 retryMark 直接落 syncing + retry 进度（attempt / maxAttempts /
// lastError）——中间失败不落终态 failed（否则前端轮询会在微任务间隙读到 failed 提前停摆），
// 前端据 state==='syncing' 持续轮询、进度与结果均可见；成功 → synced；非瞬时失败 / missing
// 不重试（如实终态）；重试耗尽仍瞬时失败 → 收口落 failed（错误为上次原因，可经界面手动重试）。
// sleep 可注入（测试用小间隔）；attempts 含首次，<1 视为 1。
async function f_autoSyncWhatsNew({
  dataDir, verId, projectRoot, version, adapter,
  attempts = 6, intervalMs = 30000, sleep: sleepFn = f_sleep,
}) {
  const maxAttempts = Math.max(1, Number(attempts) || 1);
  const run = (nextAttempt) => i_syncWhatsNewFromChangelog({
    dataDir, verId, projectRoot, version, adapter,
    retryMark: (lastError) => ({ attempt: nextAttempt, maxAttempts, lastError, at: f_nowIso() }),
  });
  let beta = await run(2);
  for (let attempt = 2; attempt <= maxAttempts && beta.infoSync?.state === 'syncing' && beta.infoSync?.retry; attempt += 1) {
    await sleepFn(intervalMs);
    beta = await run(attempt + 1);
  }
  if (beta.infoSync?.state === 'syncing' && beta.infoSync?.retry) {
    const error = String(beta.infoSync.retry.lastError || '同步失败（重试耗尽）');
    i_mutateVersion(dataDir, verId, (r) => {
      if (!r.beta) r.beta = {};
      r.beta.infoSync = { state: 'failed', error, at: f_nowIso() };
    });
    beta = i_readVersion(dataDir, verId).beta;
  }
  return beta;
}


// 内测任务视图（纯函数求值，publish-plan 装配 / 前端渲染共用）。
export function i_betaView(v) {
  const b = v?.beta || null;
  if (!b) {
    return {
      status: 'idle', statusLabel: f_BETA_STATUS_LABEL.idle, stage: null, stageLabel: null,
      version: null, build: null, whatsNew: null, uploadId: null, sku: null,
      simulated: false, startedAt: null, completedAt: null, error: null,
      errorGuide: null, errorDetail: null, capabilityCheck: null, capabilityFix: null,
      button: 'push', canComplete: false, infoSync: null, links: f_betaLinks(null),
      nextStep: null, rebuildable: false, buildHistory: [],
    };
  }
  const status = b.status || 'idle';
  // 主按钮：未开始 / 失败 → 推送（失败即重试）；内测中（VALID）→ 内测完成；其余（推送中 /
  // 等待处理 / 已完成）→ 无按钮（完成态不可重复提交）。
  const button = status === 'testing' ? 'complete' : (status === 'idle' || status === 'failed') ? 'push' : 'none';
  // REQ-20260930-003：上传成功后的下一步指引——构建已上传（processing）/ 处理完成
  //（testing）且 build 已知时透出（原始记录值，不做兜底拼接；入口回退由前端 links 口径
  // 处理）；done（内测完成）后隐藏。
  const nextStep = (status === 'processing' || status === 'testing') && b.build
    ? { build: b.build, testFlightUrl: b.testFlightUrl || null, ascEntry: b.ascEntry || null }
    : null;
  // REQ-20260930-004：重新上传入口口径——testing（内测中发现 bug 修复后换新构建再测）/ failed
  //（ASC 处理失败 INVALID 等旧构建已失效、或明确想换构建）且推送过（有 build 或 uploadId）、
  // 未完成（done 后不提供，按条目默认口径）才透出 rebuildable；idle 直接首推、pushing /
  // processing 执行中防重复、done 已结束。
  const rebuildable = (status === 'testing' || status === 'failed')
    && !b.completedAt && !!(b.build || b.uploadId);
  return {
    status,
    statusLabel: f_BETA_STATUS_LABEL[status] || status,
    stage: b.stage || null,
    stageLabel: b.stage ? (f_BETA_STAGE_LABEL[b.stage] || b.stage) : null,
    version: b.version || null,
    build: b.build || null,
    whatsNew: b.whatsNew || null,
    uploadId: b.uploadId || null,
    sku: b.sku || null,
    simulated: b.simulated === true,
    startedAt: b.startedAt || null,
    completedAt: b.completedAt || null,
    error: b.error?.message || null,
    // REQ-20260930-002：签名错误指引（guide 首屏、原文不改写）与原始错误详情（可展开）
    errorGuide: b.error?.guide || null,
    errorDetail: b.error?.detail || null,
    // REQ-20260930-002：签名能力预检状态（failed 含缺失清单 → 前端一键修复入口）与修复结果
    capabilityCheck: b.capabilityCheck || null,
    capabilityFix: b.capabilityFix || null,
    button,
    canComplete: status === 'testing',
    infoSync: b.infoSync || null,
    links: f_betaLinks(b),
    nextStep,
    rebuildable,
    // REQ-20260930-004：构建历史留痕（重新上传轮替的上一构建号 / uploadId），界面展示当前
    // 有效构建号（build 字段），历史仅透传不参与状态判定。
    buildHistory: Array.isArray(b.buildHistory) ? b.buildHistory : [],
  };
}

// 上架区域视图（纯函数求值）。
export function i_storefrontView(v) {
  const s = v?.storefront || null;
  const emptyItems = f_STOREFRONT_ITEMS.map((x) => ({ ...x, state: 'pending', detail: null }));
  if (!s) {
    return {
      status: 'idle', statusLabel: f_STOREFRONT_STATUS_LABEL.idle, simulated: false,
      items: emptyItems, ascEntry: null, reviewState: null, reviewStateLabel: null, updatedAt: null,
    };
  }
  return {
    status: s.status || 'idle',
    statusLabel: f_STOREFRONT_STATUS_LABEL[s.status] || s.status || f_STOREFRONT_STATUS_LABEL.idle,
    simulated: s.simulated === true,
    items: Array.isArray(s.items) && s.items.length ? s.items : emptyItems,
    ascEntry: s.ascEntry || null,
    reviewState: s.reviewState || null,
    reviewStateLabel: s.reviewStateLabel || null,
    updatedAt: s.updatedAt || null,
  };
}

/* ---------- 内测推送（TestFlight） ---------- */

// 推送前校验：执行中防重复触发；已完成不可再推。
function f_assertBetaIdle(dataDir, verId) {
  if (active.has(`${dataDir}:${verId}`)) throw new i_AtbError('内测推送执行中，请勿重复触发');
  const b = i_readVersion(dataDir, verId).beta;
  if (b?.completedAt) throw new i_AtbError('内测任务已完成，不可重复推送');
}

// REQ-20260930-004 重新上传前校验（服务端路由与 runBetaPush 双重执行，防绕过界面直调）：
// 执行中拒绝（与推送同一把 active 锁互斥）；已完成拒绝（done 后不提供重新上传——条目默认
// 口径）；从未推送过（无 build 且无 uploadId）拒绝并指引直接首推（无「重新」可言）。
export function i_assertBetaRebuildable(dataDir, verId) {
  if (active.has(`${dataDir}:${verId}`)) throw new i_AtbError('内测推送执行中，请勿重复触发');
  const b = i_readVersion(dataDir, verId).beta;
  if (b?.completedAt) throw new i_AtbError('内测任务已完成，不可重新上传（如需再测请新建版本计划）');
  if (!b || (!b.build && !b.uploadId)) {
    throw new i_AtbError('尚未推送过构建：无需重新上传，请直接「推送到 TestFlight」');
  }
}

// REQ-20260930-002：能力预检失败信息（首屏指引）——缺失能力 / 容器名 + 两条处理路径。
function f_capabilityPrecheckMessage(bundleId, missing) {
  const lines = missing.map((m) => {
    const vals = (m.values || []).filter(Boolean);
    return `- ${m.label || m.capability}（${m.capability}）${vals.length ? `：${vals.join('、')}` : ''}`;
  });
  return [
    `签名能力预检未通过：App ID（${bundleId}）未启用工程 entitlements 声明的能力：`,
    ...lines,
    '处理路径（二选一）：',
    '1. Xcode → 选中 target → Signing & Capabilities → 添加对应 Capability（自动签名会自动注册 iCloud 容器）；',
    '2. developer.apple.com → Certificates, Identifiers & Profiles → Identifiers → 选中该 App ID → 开启对应能力并勾选容器。',
    '预检为只读对账（未修改开发者账号任何配置）；ASC API 可修复能力可在内测页经确认后一键修复并自动重试。',
  ].join('\n');
}

// 推送本版构建到 ASC TestFlight 并等待处理结果。resolve { ok, beta }（阶段失败不 reject，
// 失败详情落 v.beta.error，供前端轮询读取）；仅入参 / 状态机错误 reject。
// 恢复语义：已有 uploadId（上次推送已上传）时跳过构建与上传，直接查询处理结果——重试
// 不重复上传；等待超时同样保持可恢复（uploadId 保留）。
// REQ-20260930-004：rebuild=true 走「重新上传新构建」——忽略既有 uploadId 的跳过语义，
// 重新走完整「构建 → 上传 → 等待处理」流程；新构建号经 nextBuildNoOf 自动生成（必异于
// 上一构建号，忽略外部 build 参数）；新构建号延迟到上传成功才写账（构建 / 上传失败时
// b.build / b.uploadId 仍指向旧构建，与「重试推送」语义自洽，不展示未上 ASC 的构建号）；
// 上一构建号 / uploadId 在轮替成功时落 v.beta.buildHistory 留痕（不静默丢弃）。
export async function i_runBetaPush({
  dataDir, verId, projectRoot, version, build = null, whatsNew = null, rebuild = false, adapter,
  wait = { pollMs: 2000, maxMs: 600000 },
  // BUG-20260930-009：What's New 自动同步重试配置（attempts / intervalMs / sleep），透传
  // autoSyncWhatsNew；缺省走内置默认（6 次 / 30s）。
  syncRetry,
}) {
  if (!adapter) adapter = i_createBetaAdapter();
  if (rebuild) i_assertBetaRebuildable(dataDir, verId);
  else f_assertBetaIdle(dataDir, verId);
  const prev = i_readVersion(dataDir, verId).beta || {};
  const ver = String(version ?? prev.version ?? '').trim();
  if (!ver) throw new i_AtbError('请填写内测版本号（默认带入发行版本号）');
  const buildNo = rebuild ? f_nextBuildNoOf(prev.build) : String(build || prev.build || f_defaultBuildNo());
  const patch = (fn) => i_mutateVersion(dataDir, verId, (r) => {
    if (!r.beta) r.beta = {};
    fn(r.beta);
  });
  const readBeta = () => i_readVersion(dataDir, verId).beta;
  const fail = (e) => {
    const msg = i_scrubSecrets(String(e?.message || e));
    // REQ-20260930-002：签名错误指引不吞不改写——message 恒为原始错误；guide（首屏指引）与
    // detail（原始 stderr，详情展开）独立落账（未携带则不写字段）。
    const guide = e?.guide ? i_scrubSecrets(String(e.guide)) : null;
    const detail = e?.detail ? i_scrubSecrets(String(e.detail)) : null;
    patch((b) => {
      b.status = 'failed';
      b.error = { message: msg, ...(guide ? { guide } : {}), ...(detail ? { detail } : {}), at: f_nowIso() };
    });
    return { ok: false, beta: readBeta() };
  };

  const key = `${dataDir}:${verId}`;
  active.add(key);
  try {
    const skipBuildUpload = prev.uploadId && !rebuild;
    patch((b) => {
      b.status = skipBuildUpload ? 'processing' : 'pushing';
      b.stage = skipBuildUpload ? 'wait' : 'build';
      b.version = ver;
      if (!rebuild) b.build = buildNo; // rebuild：新构建号延迟到上传成功写账（失败不错位）
      if (whatsNew != null) b.whatsNew = String(whatsNew);
      b.error = null;
      b.startedAt = b.startedAt || f_nowIso();
      b.simulated = adapter.real === true ? false : true; // 模拟运行显式标注 simulated
    });
    if (!skipBuildUpload) {
      const cred = await adapter.checkCredentials();
      if (!cred.configured) {
        return fail(new i_AtbError(`ASC 凭据未配置：${(cred.issues || []).join('；') || '未找到凭据'}。请参考 ~/.appstoreconnect/config.json（含 key id / issuer id / 私钥路径）完成配置；凭据内容不会进入看板数据或日志`));
      }
      const info = await adapter.locateApp({ projectRoot, config: {} });
      const targets = Array.isArray(info.targets) ? info.targets : [];
      if (!targets.length) {
        return fail(new i_AtbError('未在工程中定位到任何 target（Bundle ID 解析失败）：无法推送 TestFlight，请确认工程为 Apple 应用工程'));
      }
      // 多 target 按 app 优先规则选取（productType application 且优先 iOS——内测为 TestFlight
      // iOS 链路；测试 / watch / widget 扩展不作为推送目标；无 sdk 信息时视为可选）
      const apps = targets.filter((tt) => tt.productType === 'com.apple.product-type.application');
      const chosen = apps.find((tt) => !tt.sdk || tt.sdk === 'iphoneos') || apps[0] || targets[0];
      const sku = info.matchedSku || chosen.bundleId;
      patch((b) => {
        b.sku = sku;
        b.bundleId = chosen.bundleId;
        b.target = chosen.name; // REQ-20260930-002：记录所选 target（预检失败后一键修复重新定位用）
      });
      // REQ-20260930-002：签名能力预检（凭据 / locate 之后、build 之前）——所选 target 的
      // entitlements 能力声明 vs App ID（bundleIdCapabilities）已启用能力只读对账；不一致即在
      // 构建开始前失败（不浪费数分钟 archive），错误含缺失能力 / 容器名与两条处理路径；ASC API
      // 不可达降级为警告不阻塞（保持离线可用性）；预检不产生任何 ASC 变更。适配器未实现该
      // 方法（既有模拟适配器）→ 跳过（零回归）。
      if (typeof adapter.checkSigningCapabilities === 'function') {
        const cap = await adapter.checkSigningCapabilities({
          projectRoot, project: info.project || null, target: chosen, bundleId: chosen.bundleId,
        });
        if (cap && cap.ok === false) {
          patch((b) => { b.capabilityCheck = { state: 'failed', missing: cap.missing || [], checkedAt: f_nowIso() }; });
          return fail(new i_AtbError(f_capabilityPrecheckMessage(chosen.bundleId, cap.missing || [])));
        }
        patch((b) => {
          b.capabilityCheck = cap && cap.degraded
            ? { state: 'degraded', warning: cap.warning || '签名能力预检降级为警告（ASC 不可核验，风险自担）', checkedAt: f_nowIso() }
            : { state: 'passed', checkedAt: f_nowIso() };
        });
      }
      patch((b) => { b.stage = 'upload'; });
      // BUG-20260930-002：locate 发现的 .xcodeproj 路径带回给构建（xcodebuild -project 指向工程）
      const up = await adapter.pushBetaBuild({ projectRoot, project: info.project || null, version: ver, build: buildNo, sku, scheme: chosen.name });
      patch((b) => {
        // REQ-20260930-004：重新上传轮替成功——上一构建号 / uploadId 落 buildHistory 留痕
        //（不静默丢弃），当前有效构建号 / uploadId 切到新构建（此时才写账，失败不错位）。
        if (rebuild && (prev.build || prev.uploadId)) {
          b.buildHistory = [
            ...(Array.isArray(prev.buildHistory) ? prev.buildHistory : []),
            { ...(prev.build ? { build: prev.build } : {}), ...(prev.uploadId ? { uploadId: prev.uploadId } : {}), replacedAt: f_nowIso() },
          ];
        }
        b.build = buildNo;
        b.uploadId = up.uploadId;
        b.stage = 'wait';
        if (up.ascEntry) b.ascEntry = up.ascEntry;
        if (up.testFlightUrl) b.testFlightUrl = up.testFlightUrl;
      });
    }
    patch((b) => { b.status = 'processing'; b.stage = 'wait'; });
    const cur = readBeta();
    const { pollMs = 2000, maxMs = 600000 } = wait || {};
    const deadline = Date.now() + maxMs;
    for (;;) {
      const q = await adapter.queryBetaProcessing({ sku: cur.sku, version: ver, build: buildNo, uploadId: cur.uploadId });
      if (q.state === 'VALID') {
        patch((b) => { b.status = 'testing'; b.stage = null; });
        // REQ-20260930-003：处理完成后自动从 CHANGELOG 同步 What's New——fire-and-forget
        //（不阻塞推送返回；结果落 v.beta.infoSync 经 publish-plan 轮询透出，失败不影响已推送
        // 构建；函数自身处理业务错误，此处 catch 记录未预期异常，避免静默丢弃）。
        // BUG-20260930-009：一次性同步升级为带延迟重试（autoSyncWhatsNew）——构建刚转 VALID
        // 时 ASC 侧构建记录可能暂不可查（索引延迟，瞬时失败），自动按间隔补写，等待与结果均
        // 落 infoSync 透出。
        void f_autoSyncWhatsNew({
          dataDir, verId, projectRoot, version: ver, adapter,
          ...(syncRetry || {}),
        }).catch(error => { console.warn(`内测更新说明自动同步异常（${verId}）：`, error); });
        return { ok: true, beta: readBeta() };
      }
      if (q.state === 'INVALID') {
        return fail(new i_AtbError(`ASC 处理失败（INVALID）：${q.reason || '未知原因（详见 ASC 后台）'}`));
      }
      if (Date.now() >= deadline) {
        return fail(new i_AtbError('等待 ASC 处理超时：保持可恢复状态，可重试（重试将先查询已有上传，不重复上传）'));
      }
      await f_sleep(pollMs);
    }
  } catch (e) {
    return fail(e);
  } finally {
    active.delete(key);
  }
}

// 内测完成：仅本版构建处理为 VALID（testing）后可点击；点击后任务结束并记录完成时点；
// done 幂等（重复调用不抛错、不重复改写时点）。
export function i_completeBeta(dataDir, verId) {
  const v = i_readVersion(dataDir, verId);
  const b = v.beta;
  if (b?.completedAt) return v; // 幂等
  if (!b || b.status !== 'testing') {
    throw new i_AtbError('本版构建处理为 VALID（内测中）后才能点击「内测完成」');
  }
  return i_mutateVersion(dataDir, verId, (r) => {
    r.beta.status = 'done';
    r.beta.completedAt = f_nowIso();
  });
}

// 版本信息同步到 ASC（版本号 / What's New 等）：成功 / 失败反馈落 v.beta.infoSync。
// REQ-20260930-003：可选 source——同步来源标注（CHANGELOG 自动同步传「CHANGELOG · <版本号>
// 小节」），synced 时落 infoSync.source 供前端展示；未传不落字段。
// BUG-20260930-009：可选 retryMark(error)——autoSyncWhatsNew 自动重试链路传入；结果为瞬时型
// 失败时不落终态 failed，而是落 syncing + retry 进度（自动重试的中间失败对轮询不可见，前端
// 据 syncing 持续刷新直至 synced / 重试耗尽落 failed）；未传（手动 /beta/info）瞬时失败照常
// 落 failed（即时反馈，可手动重试）。
async function f_syncBetaInfo({ dataDir, verId, version, whatsNew, source = null, adapter, retryMark }) {
  if (!adapter) adapter = i_createBetaAdapter();
  const v0 = i_readVersion(dataDir, verId);
  const b0 = v0.beta || {};
  const ver = String(version ?? b0.version ?? '').trim();
  if (!ver) throw new i_AtbError('请填写内测版本号');
  const patch = (fn) => i_mutateVersion(dataDir, verId, (r) => {
    if (!r.beta) r.beta = {};
    fn(r.beta);
  });
  if (!b0.sku) {
    patch((b) => {
      b.version = ver;
      if (whatsNew != null) b.whatsNew = String(whatsNew);
      b.infoSync = { state: 'failed', error: '尚未定位到应用：请先「推送到 TestFlight」完成构建上传后再同步版本信息', at: f_nowIso() };
    });
    return i_readVersion(dataDir, verId).beta;
  }
  patch((b) => {
    b.version = ver;
    if (whatsNew != null) b.whatsNew = String(whatsNew);
    b.infoSync = { state: 'syncing', at: f_nowIso() };
  });
  const cur = i_readVersion(dataDir, verId).beta;
  try {
    const r = await adapter.updateBetaInfo({ sku: b0.sku, version: ver, build: cur.build, whatsNew: cur.whatsNew });
    if (r && r.ok) {
      patch((b) => { b.infoSync = { state: 'synced', at: f_nowIso(), ...(source ? { source } : {}) }; });
    } else {
      const error = `同步失败：${(r && Array.isArray(r.issues) && r.issues.length ? r.issues.join('；') : '未知原因')}`;
      if (typeof retryMark === 'function' && WN_TRANSIENT_RE.test(error)) {
        patch((b) => { b.infoSync = { state: 'syncing', at: f_nowIso(), retry: retryMark(error) }; });
      } else {
        patch((b) => { b.infoSync = { state: 'failed', error, at: f_nowIso() }; });
      }
    }
  } catch (e) {
    const error = `同步失败：${i_scrubSecrets(String(e?.message || e))}`;
    if (typeof retryMark === 'function' && WN_TRANSIENT_RE.test(error)) {
      patch((b) => { b.infoSync = { state: 'syncing', at: f_nowIso(), retry: retryMark(error) }; });
    } else {
      patch((b) => { b.infoSync = { state: 'failed', error, at: f_nowIso() }; });
    }
  }
  return i_readVersion(dataDir, verId).beta;
}

// REQ-20260930-002：缺失能力一键修复（经用户显式确认执行，confirm !== true 一律拒绝——
// 不默认静默修改开发者账号）。流程：重新预检取当前缺失清单 → 仅 bundleIdCapabilities 白名单
// 内能力 POST 启用 → 自动重跑预检；iCloud 容器注册与关联（无 API）与 APP_GROUPS 等枚举外
// 能力如实标注需人工（needsManual / unfixable），指引 Xcode Signing & Capabilities 或网页
// Identifiers 勾选；预检通过且无人工项 / 失败项才置 autoContinue（服务端据此自动续跑推送，
// 避免容器未关联时 export 阶段再失败）。结果落 v.beta.capabilityFix / 更新 capabilityCheck。
export async function i_fixBetaCapabilities({ dataDir, verId, projectRoot, confirm, adapter }) {
  if (confirm !== true) {
    throw new i_AtbError('一键修复将修改开发者账号（为 App ID 启用能力）：需在看板确认弹窗中显式确认后执行，不默认静默修改');
  }
  if (!adapter) adapter = i_createBetaAdapter();
  const v0 = i_readVersion(dataDir, verId);
  const b0 = v0.beta || {};
  if (!b0.bundleId) throw new i_AtbError('尚未定位到应用（bundleId）：请先发起内测推送，预检失败后再一键修复');
  const patch = (fn) => i_mutateVersion(dataDir, verId, (r) => {
    if (!r.beta) r.beta = {};
    fn(r.beta);
  });
  const info = await adapter.locateApp({ projectRoot, config: {} });
  const capArgs = {
    projectRoot, project: info.project || null,
    target: { name: b0.target || null, bundleId: b0.bundleId }, bundleId: b0.bundleId,
  };
  const pre = typeof adapter.checkSigningCapabilities === 'function'
    ? await adapter.checkSigningCapabilities(capArgs)
    : { ok: true, note: '适配器不支持预检' };
  if (!pre || pre.ok !== false) {
    // 当前已通过（或不可复核）：如实说明，不做任何 ASC 写操作
    patch((b) => {
      b.capabilityCheck = pre && pre.degraded
        ? { state: 'degraded', warning: pre.warning || '签名能力预检降级为警告', checkedAt: f_nowIso() }
        : { state: 'passed', checkedAt: f_nowIso() };
    });
    return { enabled: [], failed: [], unfixable: [], needsManual: [], recheck: pre, autoContinue: false, note: '预检当前已通过（或不可复核）：无需修复，可直接重试推送。' };
  }
  const missing = pre.missing || [];
  const fixable = missing.filter((m) => m.fixable);
  const unfixable = missing.filter((m) => !m.fixable);
  const enabled = [];
  const failed = [];
  if (fixable.length) {
    const r = await adapter.enableBundleCapabilities({ bundleId: b0.bundleId, capabilities: fixable.map((m) => m.capability) });
    enabled.push(...(r?.enabled || []));
    failed.push(...(r?.failed || []));
  }
  // 修复后自动重跑预检（只读）
  const recheck = typeof adapter.checkSigningCapabilities === 'function'
    ? await adapter.checkSigningCapabilities(capArgs)
    : { ok: true, note: '适配器不支持预检' };
  // iCloud 容器注册与关联无 ASC API：能力级启用后容器仍需人工关联——如实告知，不自动续跑
  const needsManual = fixable
    .filter((m) => m.capability === 'ICLOUD' && (m.values || []).length)
    .map((m) => ({
      capability: m.capability,
      reason: `iCloud 容器注册与关联无 ASC API：${m.values.join('、')} 需经 Xcode Signing & Capabilities 或网页 Identifiers 勾选关联`,
    }));
  const recheckOk = recheck && recheck.ok === true;
  const autoContinue = recheckOk && !needsManual.length && !failed.length;
  const noteParts = [];
  if (enabled.length) noteParts.push(`已启用：${enabled.join('、')}`);
  if (failed.length) noteParts.push(`启用失败（如实回报）：${failed.map((f) => `${f.capability}（${f.error}）`).join('；')}`);
  if (needsManual.length) noteParts.push(`仍需人工：${needsManual.map((m) => m.reason).join('；')}`);
  if (unfixable.length) noteParts.push(`API 不可修复（走 Xcode Signing & Capabilities 或网页 Identifiers 人工开启）：${unfixable.map((m) => m.label || m.capability).join('、')}`);
  if (autoContinue) noteParts.push('预检通过：已自动继续内测推送');
  else if (recheckOk) noteParts.push('能力级预检已通过：上列人工项完成后点「重试推送」继续');
  else noteParts.push('预检仍未通过：处理上列人工项后重试推送');
  const note = `${noteParts.join('；')}。`;
  patch((b) => {
    b.capabilityCheck = recheck && recheck.ok === false
      ? { state: 'failed', missing: recheck.missing || [], checkedAt: f_nowIso() }
      : recheck && recheck.degraded
        ? { state: 'degraded', warning: recheck.warning || '签名能力预检降级为警告', checkedAt: f_nowIso() }
        : { state: 'passed', checkedAt: f_nowIso() };
    b.capabilityFix = {
      at: f_nowIso(), enabled, failed,
      unfixable: unfixable.map((m) => ({ capability: m.capability, label: m.label || m.capability })),
      needsManual, note,
    };
  });
  return { enabled, failed, unfixable, needsManual, recheck, autoContinue, note };
}

// 服务重启恢复：pushing / processing 且无内存活动（服务重启后 active 为空）→ 置 failed
//（服务中断，可重试；uploadId 保留，重试不重复上传）；不自动重跑已开始的阶段。
export function i_recoverBeta(dataDir) {
  for (const v of i_listVersions(dataDir)) {
    const b = v.beta;
    if (b && (b.status === 'pushing' || b.status === 'processing') && !active.has(`${dataDir}:${v.id}`)) {
      i_mutateVersion(dataDir, v.id, (r) => {
        r.beta.status = 'failed';
        r.beta.error = { message: '服务中断，请重试内测推送（重试将先查询已有上传，不重复上传）', at: f_nowIso() };
      });
    }
  }
}

/* ---------- 上架自动化（App Store Connect） ---------- */

// 自动配置上架：逐项执行 ASC 可自动化配置项（STOREFRONT_ITEMS），逐项落 pending → running →
// done / failed；重试只执行未完成项（已 done 项不重复操作）；全项完成后经 fetchReleaseStatus
// 刷新上架状态（released → 已上线；否则按审核状态展示「待提审」等，最终提审仍由用户在 ASC
// 手动操作）。执行前须已完成内测推送（v.beta.sku 定位应用）。
export async function i_runStorefront({ dataDir, verId, adapter }) {
  if (!adapter) adapter = i_createBetaAdapter();
  const key = `${dataDir}:${verId}:sf`;
  if (active.has(key)) throw new i_AtbError('上架自动化执行中，请勿重复触发');
  const v0 = i_readVersion(dataDir, verId);
  const beta = v0.beta || {};
  if (!beta.sku) throw new i_AtbError('尚未定位到应用：请先完成「内测」推送（推送到 TestFlight）后再自动配置上架');
  active.add(key);
  const patch = (fn) => i_mutateVersion(dataDir, verId, (r) => {
    if (!r.storefront) r.storefront = {};
    fn(r.storefront);
  });
  try {
    // 初始化清单：保留既有 done 项（只重试未完成项）
    patch((s) => {
      const prev = new Map((s.items || []).map((x) => [x.key, x]));
      s.status = 'running';
      s.simulated = adapter.real === true ? false : true; // 模拟运行显式标注 simulated
      s.updatedAt = f_nowIso();
      s.items = f_STOREFRONT_ITEMS.map((it) => {
        const p = prev.get(it.key);
        return p && p.state === 'done'
          ? { ...it, state: 'done', detail: p.detail || null }
          : { ...it, state: 'pending', detail: null };
      });
    });
    for (const item of f_STOREFRONT_ITEMS) {
      const cur = i_readVersion(dataDir, verId).storefront;
      const slot = (cur.items || []).find((x) => x.key === item.key);
      if (slot && slot.state === 'done') continue; // 已成功项不重复操作
      patch((s) => {
        const t = s.items.find((x) => x.key === item.key);
        t.state = 'running';
      });
      try {
        const r = await adapter.runStorefrontItem({ key: item.key, sku: beta.sku, version: beta.version, build: beta.build, ascEntry: cur.ascEntry });
        patch((s) => {
          const t = s.items.find((x) => x.key === item.key);
          t.state = 'done';
          t.detail = (r && r.detail) || null;
          if (r && r.ascEntry) s.ascEntry = r.ascEntry;
        });
      } catch (e) {
        patch((s) => {
          const t = s.items.find((x) => x.key === item.key);
          t.state = 'failed';
          t.detail = i_scrubSecrets(String(e?.message || e));
        });
      }
      patch((s) => { s.updatedAt = f_nowIso(); });
    }
    // 全项执行完刷新上架状态（released 才算成功）
    let review = null;
    try {
      review = await adapter.fetchReleaseStatus({ sku: beta.sku, version: beta.version });
    } catch (error) {
      console.warn(`上架状态刷新失败（不改变清单结果）：${error.message}`); // review 保持 null，状态按清单汇总
    }
    let status;
    let final = i_readVersion(dataDir, verId).storefront;
    const allDone = (final.items || []).every((x) => x.state === 'done');
    if (!allDone) status = 'partial';
    else status = review && review.reviewState === 'released' ? 'released' : 'ready';
    patch((s) => {
      s.status = status;
      s.updatedAt = f_nowIso();
      if (review) {
        s.reviewState = review.reviewState || null;
        s.reviewStateLabel = review.reviewStateLabel || review.reviewState || null;
        if (review.ascEntry) s.ascEntry = review.ascEntry;
      }
    });
    final = i_readVersion(dataDir, verId).storefront;
    return i_storefrontView({ storefront: final });
  } finally {
    active.delete(key);
  }
}

/* ---------- 真实适配器（用户环境执行；测试注入模拟适配器） ---------- */

const ASC_HOST = 'api.appstoreconnect.apple.com';
const ASC_CONFIG_PATH = path.join(os.homedir(), '.appstoreconnect', 'config.json');

// BUG-20260930-005：复用 release-apple 统一凭据读取（readAscCredentials）——此前此处是
// 独立重复实现（只认驼峰 cfg.keyId / cfg.issuerId，未走 ~ / 相对路径规范化），收敛后下划线
// 字段（key_id / issuer_id / key_path）与路径规范化同步生效，消除两处漂移隐患；
// config 路径可注入（默认 ~/.appstoreconnect/config.json）供测试隔离真实用户目录。
function f_ascJwtOf(ascConfigPath = ASC_CONFIG_PATH) {
  // 只读取必要字段生成 JWT；内容永不进入看板数据或日志
  try {
    const cred = i_readAscCredentials(ascConfigPath);
    return cred ? i_makeAscJwt(cred) : null;
  } catch {
    return null;
  }
}

// 按应用定位（bundleId == sku 优先，找不到报错——不误选第一个之外静默继续）。
async function f_ascFindApp(jwt, sku) {
  const r = await i_ascGet(ASC_HOST, jwt, '/v1/apps?limit=200');
  if (r.status !== 200 || !r.json?.data) throw new Error(`ASC 应用查询失败（HTTP ${r.status}）`);
  const app = r.json.data.find((a) => a.attributes && a.attributes.bundleId === sku);
  if (!app) throw new Error(`未在 ASC 定位到应用（Bundle ID ${sku}）：请检查 SKU 与 Bundle ID 映射`);
  return app;
}

// 按版本号 + build 号查构建（内测 What's New / 加密声明 / 构建关联共用）。
// BUG-20260930-009：抽出可注入 getter 版本（updateBetaInfo 经适配器 ascHttp 走注入端点，
// 测试可隔离 ASC 网络；默认实现与 ascFindBuild 等价）。
async function f_ascFindBuildVia(get, { version, build }) {
  const r = await get(`/v1/builds?filter[preReleaseVersion.version]=${encodeURIComponent(version)}&filter[version]=${encodeURIComponent(build)}&limit=1`);
  if (r.status !== 200) throw new Error(`ASC 构建查询失败（HTTP ${r.status}）`);
  return r.json?.data?.[0] || null;
}

async function f_ascFindBuild(jwt, { version, build }) {
  return f_ascFindBuildVia((p) => i_ascGet(ASC_HOST, jwt, p), { version, build });
}

// 真实适配器：包装既有 Apple 流水线适配器（凭据 / 定位 / 构建 / 上传 / 处理轮询 / 审核状态
// 复用同一实现），补版本计划内测 / 上架所需的 ASC 写操作（版本创建 / What's New / 加密声明 /
// 构建关联，经 ascRequest）；所有失败如实回报，绝不表述为成功。
// REQ-20260930-001：可选注入 appleAdapter（build/upload 桩）与 ascJwtProvider（JWT 桩）——
// 供测试隔离 xcodebuild 与 ASC 网络（生产调用不传，行为不变）。
// REQ-20260930-002：新增可选注入 ascHttp（ASC HTTP 桩：get(path) / request(path, method, body)，
// 与 ascGet / ascRequest 同响应形态）——供测试隔离签名能力预检 / 一键修复的 ASC 网络调用。
export function i_createBetaAdapter({ appleAdapter = null, ascJwtProvider = null, ascHttp = null } = {}) {
  const apple = appleAdapter || createRealAppleAdapter();
  const jwtOf = ascJwtProvider || f_ascJwtOf;
  const http = ascHttp || {
    get: (p) => i_ascGet(ASC_HOST, jwtOf(), p),
    request: (p, method, body) => i_ascRequest(ASC_HOST, jwtOf(), p, method, body),
  };
  // App ID（bundleId）定位：identifier 过滤查询（只读）。
  const bundleIdIdOf = async (bundleId) => {
    const r = await http.get(`/v1/bundleIds?filter[identifier]=${encodeURIComponent(bundleId)}`);
    if (r.status !== 200 || !r.json?.data) throw new Error(`ASC App ID 查询失败（HTTP ${r.status}）`);
    const rec = r.json.data.find((x) => x.attributes?.identifier === bundleId);
    if (!rec) throw new Error(`未在 ASC 定位到 App ID（${bundleId}）：请确认 App ID 已注册`);
    return rec.id;
  };
  // App ID 已启用能力（bundleIdCapabilities 关系端点；不支持 limit 参数——2026-09-30 现场验证，
  // 不带分页参数）。
  const bundleCapabilitiesOf = async (bundleId) => {
    const id = await bundleIdIdOf(bundleId);
    const r = await http.get(`/v1/bundleIds/${id}/bundleIdCapabilities`);
    if (r.status !== 200 || !r.json?.data) throw new Error(`ASC 能力查询失败（HTTP ${r.status}）`);
    return r.json.data.map((d) => d.attributes?.capabilityType).filter(Boolean);
  };
  return {
    real: apple.real === true,

    checkCredentials: (args) => apple.checkCredentials(args),
    locateApp: (args) => apple.locateApp(args),

    // REQ-20260930-002：签名能力预检（只读对账，不产生任何 ASC 变更）——
    //   1) 解析所选 target 的 CODE_SIGN_ENTITLEMENTS（与 locate 同一 pbxproj 解析口径，
    //      Release 配置优先），提取能力类声明（iCloud 容器 / App Groups / Push 等，容器 /
    //      组名随行保留）；路径相对 SRCROOT（.xcodeproj 所在目录）；
    //   2) 经 ASC bundleIdCapabilities 查询 App ID 实际已启用能力并对账；
    //   3) 无能力类声明 → 直通（不查 ASC）；ASC 凭据不可用 / API 不可达 → 降级为警告不阻塞
    //      （ok=true + degraded + warning，风险自担，保持离线可用性）；
    //   4) 不一致 → ok=false + missing（含 fixable 标注），由调用方在 build 前失败。
    async checkSigningCapabilities({ projectRoot, project, target, bundleId }) {
      const base = project || projectRoot || '.';
      const abs = path.isAbsolute(base) ? base : path.resolve(projectRoot || '.', base);
      const xcodeproj = i_findXcodeProject(abs);
      const pbxPath = xcodeproj && path.join(xcodeproj, 'project.pbxproj');
      let declared = [];
      if (pbxPath && fs.existsSync(pbxPath)) {
        const targets = i_parsePbxprojTargets(fs.readFileSync(pbxPath, 'utf8'));
        const tt = (target?.name && targets.find((x) => x.name === target.name))
          || targets.find((x) => x.bundleId === bundleId)
          || null;
        const entRel = tt?.entitlements;
        if (entRel) {
          const entPath = path.resolve(path.dirname(xcodeproj), entRel);
          if (fs.existsSync(entPath)) declared = i_parseEntitlementsCapabilities(fs.readFileSync(entPath, 'utf8'));
        }
      }
      if (!declared.length) return { ok: true, declared: [], note: '未声明能力类 entitlements：预检直通' };
      const jwt = jwtOf();
      if (!jwt) {
        return { ok: true, degraded: true, warning: 'ASC 凭据不可用：签名能力预检降级为警告（App ID 能力未核验，风险自担）', declared };
      }
      let enabled = null;
      try {
        enabled = await bundleCapabilitiesOf(bundleId);
      } catch (e) {
        return { ok: true, degraded: true, warning: `ASC API 不可达：签名能力预检降级为警告（${f_head(e.message, 1)}，风险自担）`, declared };
      }
      const missing = i_reconcileCapabilities({ declared, enabled });
      if (missing.length) return { ok: false, missing, declared, enabled };
      return { ok: true, declared, enabled };
    },

    // REQ-20260930-002：缺失能力一键修复（写操作，必须经用户显式确认后由 fixBetaCapabilities
    // 调用）——仅 bundleIdCapabilities 白名单内能力 POST 启用；白名单外（APP_GROUPS 等）不
    // 发请求、如实标注需人工；API 拒绝如实回报，不误报成功。iCloud 容器注册与关联无 API
    //（cloudContainers 不可用），由流程层如实告知需人工路径。
    async enableBundleCapabilities({ bundleId, capabilities }) {
      const jwt = jwtOf();
      if (!jwt) throw new Error('ASC 凭据不可用：无法自动启用能力（请检查 ~/.appstoreconnect/config.json 与 API 密钥权限）');
      const id = await bundleIdIdOf(bundleId);
      const enabled = [];
      const failed = [];
      for (const capability of capabilities || []) {
        if (!i_ASC_FIXABLE_CAPABILITIES.includes(capability)) {
          failed.push({ capability, error: '不在 ASC API 可自动修复白名单（bundleIdCapabilities 枚举外）：请走 Xcode Signing & Capabilities 或网页 Identifiers 人工开启' });
          continue;
        }
        const r = await http.request('/v1/bundleIdCapabilities', 'POST', {
          data: {
            type: 'bundleIdCapabilities',
            attributes: { capabilityType: capability, settings: [] },
            relationships: { bundleId: { data: { type: 'bundleIds', id } } },
          },
        });
        if (r.status === 201 || r.status === 200) enabled.push(capability);
        else failed.push({ capability, error: `ASC API 拒绝（HTTP ${r.status}）：请检查 API 密钥权限，或走 Xcode / 网页 Identifiers 人工开启` });
      }
      return { enabled, failed };
    },

    async pushBetaBuild({ projectRoot, project, version, build, sku, scheme }) {
      // REQ-20260930-001：exportOptionsPlist 显式文件优先（项目根 ExportOptions.plist 存在即用、
      // 内容透传——手动签名 profile / Enterprise 分发等特殊场景保持显式覆盖入口）；缺失时从
      // 工程信息推导缺省 ExportOptions（teamID / signingStyle 取所选 target 的 pbxproj 配置，
      // teamID 无法解析时如实报错——不静默生成错误配置），由 build 写入构建临时目录（与
      // xcarchive 同目录，不进使用方项目）。
      const eop = path.join(projectRoot || '.', 'ExportOptions.plist');
      const explicit = fs.existsSync(eop) ? eop : null;
      const exportOptions = explicit
        ? null
        : await i_deriveDefaultExportOptions({ projectRoot: projectRoot || '.', project: project || null, scheme });
      // REQ-20260930-001：构建临时目录卫生——本次构建开始前清理更早的失败目录（保留最近一次
      // 供排查）；本次目录在上传成功后清理（ipa 已上送 ASC）。
      i_pruneBetaBuildDirs();
      // BUG-20260930-002：xcodebuild -project 必须指向 .xcodeproj 路径（locate 发现结果优先；
      // 缺失时在项目根就地重新发现；仍找不到回退 '.' 由 xcodebuild 如实报错——不伪造工程路径）
      const xcodeproj = project || i_findXcodeProject(projectRoot || '.') || '.';
      const b = await apple.build({
        config: {
          projectPath: xcodeproj, scheme, version, build, platform: 'IOS',
          exportOptionsPlist: explicit || undefined,
          exportOptions: exportOptions || undefined,
        },
        sourceOid: 'beta', sku,
      });
      if (!b.ok) {
        // REQ-20260930-002：签名错误翻译指引——message 保留原始错误（不吞不改写）；guide
        //（命中常见签名错误模式的中文操作指引，首屏展示）与 detail（原始 stderr，详情展开）
        // 独立附带，由 runBetaPush 落 v.beta.error。
        const issues = b.issues || [];
        const err = new Error(`构建失败：\n- ${issues.join('\n- ') || '未知问题'}`);
        if (b.guide) {
          err.guide = b.guide;
          err.detail = issues.join('\n') || null;
        }
        throw err;
      }
      const up = await apple.upload({ artifact: b.artifact, config: {}, sku });
      // 上传成功：本次构建临时目录使命完成（ipa 已上送 ASC）→ 即时清理；失败目录保留供排查。
      if (b.outDir) {
        try { fs.rmSync(b.outDir, { recursive: true, force: true }); } catch (error) { console.warn(`构建临时目录清理失败（不阻塞结果）：${error.message}`); }
      }
      // 链接：构建归属应用的 ASC 入口（查询失败不阻塞推送，链接回退通用入口）
      let ascEntry = null;
      try {
        const jwt = jwtOf();
        if (jwt) {
          const app = await f_ascFindApp(jwt, sku);
          ascEntry = `https://appstoreconnect.apple.com/apps/${app.id}`;
        }
      } catch { ascEntry = null; } // ASC 入口查询失败：保持空，链接回退通用入口
      return { uploadId: up.uploadId, ascEntry, testFlightUrl: ascEntry ? `${ascEntry}/testflight` : null };
    },

    queryBetaProcessing: (args) => apple.queryProcessing(args),

    async updateBetaInfo({ sku, version, build, whatsNew }) {
      const jwt = jwtOf();
      if (!jwt) return { ok: false, issues: ['ASC 凭据不可用（无法写入版本信息）'] };
      if (build == null || whatsNew == null || String(whatsNew).trim() === '') {
        return { ok: true, issues: [] }; // 无可写内容视为同步成功（不产生空写）
      }
      try {
        // BUG-20260930-009 根因修正：What to Test 的正确通路是 betaBuildLocalizations
        //（attributes: locale / whatsNew）——ASC Build 资源上不存在本实现曾误用的
        // betaBuildDetails relationship（恒失败、What's New 永远写不进 ASC，实测证据见条目
        // design.md 根因分析）。构建查询与本地化读写均经可注入 ascHttp（测试隔离 ASC 网络）。
        const bd = await f_ascFindBuildVia(http.get, { version, build });
        if (!bd) return { ok: false, issues: [`未在 ASC 查到构建 ${version} (${build})：请先推送构建`] };
        const lr = await http.get(`/v1/builds/${bd.id}/betaBuildLocalizations`);
        if (lr.status !== 200 || !lr.json || !Array.isArray(lr.json.data)) {
          return { ok: false, issues: [`查询构建 TestFlight 本地化失败（HTTP ${lr.status}）：可在 ASC TestFlight 页人工填写`] };
        }
        // 既有 localization 命中规则：zh-Hans 优先（内容来自中文 CHANGELOG），无中文取首个——
        // 更新既有展示位，不另建重复 localization；集合为空才 POST 创建（locale 取 zh-Hans）。
        const locs = lr.json.data;
        const hit = locs.find((x) => x.attributes?.locale === WN_LOCALE) || locs[0] || null;
        if (hit && hit.id) {
          const r = await http.request(`/v1/betaBuildLocalizations/${hit.id}`, 'PATCH', {
            data: { type: 'betaBuildLocalizations', id: hit.id, attributes: { whatsNew: String(whatsNew) } },
          });
          if (r.status !== 200 && r.status !== 201) {
            return { ok: false, issues: [`写入 What's New 失败（HTTP ${r.status}）：可在 ASC TestFlight 页人工填写`] };
          }
          return { ok: true, issues: [] };
        }
        const r = await http.request('/v1/betaBuildLocalizations', 'POST', {
          data: {
            type: 'betaBuildLocalizations',
            attributes: { locale: WN_LOCALE, whatsNew: String(whatsNew) },
            relationships: { build: { data: { type: 'builds', id: bd.id } } },
          },
        });
        if (r.status !== 200 && r.status !== 201) {
          return { ok: false, issues: [`创建 What's New 本地化失败（HTTP ${r.status}）：可在 ASC TestFlight 页人工填写`] };
        }
        return { ok: true, issues: [] };
      } catch (e) {
        return { ok: false, issues: [f_head(e.message, 2)] };
      }
    },

    async runStorefrontItem({ key, sku, version, build }) {
      const jwt = jwtOf();
      if (!jwt) throw new Error('ASC 凭据不可用：请先配置 ~/.appstoreconnect/config.json');
      const app = await f_ascFindApp(jwt, sku);
      const appEntry = `https://appstoreconnect.apple.com/apps/${app.id}`;
      // 版本记录（创建 / 复用）
      const ensureVersion = async () => {
        const vr = await i_ascGet(ASC_HOST, jwt, `/v1/apps/${app.id}/appStoreVersions?filter[version]=${encodeURIComponent(version)}&limit=1`);
        if (vr.status !== 200) throw new Error(`版本查询失败（HTTP ${vr.status}）`);
        let vid = vr.json?.data?.[0]?.id || null;
        let created = false;
        if (!vid) {
          const cr = await i_ascRequest(ASC_HOST, jwt, `/v1/apps/${app.id}/appStoreVersions`, 'POST', {
            data: { type: 'appStoreVersions', attributes: { version, platform: 'IOS' } },
          });
          if (cr.status !== 201 || !cr.json?.data?.id) {
            throw new Error(`创建版本 ${version} 失败（HTTP ${cr.status}）：可到 ASC 版本页人工创建（${appEntry}）`);
          }
          vid = cr.json.data.id;
          created = true;
        }
        return { vid, created };
      };
      if (key === 'version-create') {
        const { vid, created } = await ensureVersion();
        return { ok: true, detail: created ? `版本 ${version} 已创建（元信息基线就位；What's New 经内测「同步到 ASC」维护）` : `版本 ${version} 复用已存在（What's New 经内测「同步到 ASC」维护）`, ascEntry: appEntry, versionId: vid };
      }
      if (key === 'encryption') {
        const bd = await f_ascFindBuild(jwt, { version, build });
        if (!bd) throw new Error(`未查到构建 ${version} (${build})：加密声明需构建就位后执行`);
        const r = await i_ascRequest(ASC_HOST, jwt, `/v1/builds/${bd.id}`, 'PATCH', {
          data: { type: 'builds', id: bd.id, attributes: { usesNonStandardEncryption: false } },
        });
        if (r.status !== 200 && r.status !== 201) {
          throw new Error(`加密合规声明失败（HTTP ${r.status}）：请在 ASC 版本页人工声明（${appEntry}）`);
        }
        return { ok: true, detail: '已声明不含非标准加密（usesNonStandardEncryption=false）', ascEntry: appEntry };
      }
      if (key === 'privacy') {
        const url = app.attributes?.privacyPolicyUrl;
        if (url) return { ok: true, detail: `隐私政策 URL 已配置（${url}）`, ascEntry: appEntry };
        throw new Error(`隐私政策 URL 未配置：请在 ASC App 信息页填写后重试（${appEntry}/app-information）`);
      }
      if (key === 'build-link') {
        const bd = await f_ascFindBuild(jwt, { version, build });
        if (!bd) throw new Error(`未查到构建 ${version} (${build})：请先完成内测推送`);
        const { vid } = await ensureVersion();
        const vr = await i_ascGet(ASC_HOST, jwt, `/v1/appStoreVersions/${vid}?include=builds`);
        const bound = (vr.json?.included || []).some((b) => b.id === bd.id);
        if (bound) return { ok: true, detail: `构建 ${build} 已关联到版本 ${version}`, ascEntry: appEntry };
        const r = await i_ascRequest(ASC_HOST, jwt, `/v1/appStoreVersions/${vid}`, 'PATCH', {
          data: { type: 'appStoreVersions', id: vid, relationships: { builds: { data: [{ type: 'builds', id: bd.id }] } } },
        });
        if (r.status !== 200 && r.status !== 201) {
          throw new Error(`构建关联失败（HTTP ${r.status}）：请在 ASC 版本页人工选择构建（${appEntry}）`);
        }
        return { ok: true, detail: `构建 ${build} 已关联到版本 ${version}`, ascEntry: appEntry };
      }
      throw new Error(`未知上架自动化配置项：${key}`);
    },

    fetchReleaseStatus: (args) => apple.fetchReleaseStatus(args),
  };
}
