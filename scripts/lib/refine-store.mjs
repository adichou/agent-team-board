// REQ-20260907-003 需求完善 —— 批量补全文档数据层（refine-store）。
// REQ-20260908-020：候选口径从「待接受（submitted）且文档不全」切换为「已接受（accepted）且未完善」，
// 每轮领取实时读取全部已接受单（新接受的单自动进入本轮候选）；仅子代理模式（执行 Agent = zcode | codex），
// 双 Agent 提示词差异化；单级完善三态（未完善/完善中/已完善）落 refine/states.json（执行账本，不进状态机）。
// 与实施账本（dispatch/）、咨询账本（oncall/）完全隔离：不进 REQ/BUG 状态机、不占 impl.lock，
// 条目全程保持 accepted；默认只补条目文档，litenvi 模式另按阶段技能补测试与依赖；
// 两种模式均不实现业务功能、不调用 claim/report。兼容背景/痛点/规格正文及其中嵌套的界面展示。
// 事实源：<dataDir>/refine/{settings.json, states.json, batches/RFB-YYYYMMDD-NNN/batch.json, runs/<runId>/run.json}
// 全部 JSON 原子写入；候选快照（缺失原因 + 文档指纹基线）按项冻结用于并发/状态保护；
// 文档基线在领取时点重冻结（BUG-20260908-011），仅用于 done 回执「文档确有变更」核验。

import fs from 'litenvi-node/lite-fs.mjs';
import { i_verifyRefineTests } from './refine-verification.mjs';
import { i_applyLitenviPrompt, i_litenviEnabledFromManifest, i_litenviInstructions } from './litenvi-policy.mjs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  i_AtbError,
  i_projectRootOfBoard,
  i_acquireLock,
  i_releaseLock,
  i_resolveItemDir,
  i_readStatus,
  i_writeStatus,
  i_writeJsonAtomic,
  i_listItems,
  i_orderedDocs,
  i_actor,
  i_localDateStamp,
} from './core.mjs';
// REQ-20260910-027：开发人员设置已移除——normalizeDeveloper import 删除；
// developer 入参在 createRefineBatch / buildRefinePrompt 保留但忽略（兼容旧调用）。
import {
  i_FOLLOW_SESSION_PROMPT_LINE,
  i_REFINE_BUG_DOC_LINES,
  i_REFINE_DEMO_PERMIT_LINE,
  i_REFINE_SCHEDULER_AUTO_PLAN_LINES,
  i_REFINE_SCHEDULER_KEEP_ACCEPTED_LINE,
  i_REFINE_UI_DEMO_QUALITY,
  i_autoPlanAfterRefineDone,
  i_loadTaskSettings,
  i_normalizePromptForDisplay,
} from './task-settings.mjs';
import { i_readRefineStates, i_setRefineItemState } from './refine-states.mjs';
import { i_closeAnalysisConfirm, i_declareAnalysisConfirm } from './confirm-store.mjs';
import { i_waitingAnalyzeConfirms, i_waitingConfirmNotice, i_confirmOf as confirmRecordOf } from './confirm-states.mjs';
// BUG-20261125-001：领取时冻结工作区基线、done 核验通过后系统收纳分析产出（git-flow 不反向依赖本模块）
// REQ-20261201-001：带工作区条目上报时把条目文档提交到条目分支，并从提交版本读取两份文档核对规格映射
import {
  i_commitAnalysisDocumentsToWorkBranch,
  i_commitItemDocumentsForPlan,
  i_commitRefineOutputs,
  i_readAnalysisDocumentsAt,
  i_workingTreeSnapshot,
} from './git-flow.mjs';
import { i_verifySpecMapping } from './refine-spec-mapping.mjs';
// REQ-20261125-005 独立工作区：带工作区的条目在停放的工作区里重新分析——分析目录指向
// 工作区、领取时由系统发放该条目的认领锁（回执释放）、done 核验按工作区口径且不向 dev 提交。
import { i_ensureWorktreeForClaim, i_parkWorktree, i_readWorktree, i_worktreeItemDirOf, i_worktreeView } from './worktree.mjs';

const f_REASON_MAX_CHARS = 200;   // fail reason / done summary 上限（与批次回执口径一致）
const f_RECEIPT_MAX_BYTES = 2048; // 回执/check 协议载荷上限
// REQ-20260922-004：AI 分析并行子代理上限（同时在途运行数）。固定值口径（README「待确认」默认）：
// 不在设置「批量任务」分区提供配置项，人工确认后再议；codex 后台执行器不并行化（维持并发 1）。
export const i_REFINE_PARALLEL_LIMIT = 3;
// REQ-20261125-005：重新分析期间为条目发放的认领锁过期时间（与开发认领锁同口径 24h）。
const f_REFINE_ITEM_LOCK_STALE_MS = 24 * 60 * 60 * 1000;
// REQ-20260909-011：通用子代理模式标识 subagent（新建任务缺省）；zcode / codex 为存量值，
// 直连显式传入仍合法（存量语义兼容）。提示词已通用化，不再按 Agent 差异化。
const f_REFINE_MODES = ['zcode', 'codex', 'subagent'];
const f_REFINE_SUBAGENT_MODE = 'subagent';


const f_FINAL_REFINE_PHASES = new Set(['done', 'failed', 'skipped', 'interrupted']);


const REFINE_ID_LOCK_STALE_MS = 30_000;
// REQ-20260908-025：指纹算法版本注册表——口径演进史与旧版本重算依据的唯一事实源。
// ── 升级登记纪律（调整指纹口径必须遵守）：
// 1) 调整参与指纹的文件集（原 DOC_FILES 演进）或哈希构造时，在下方**追加**新版本条目，
//    不得修改/删除既有条目（旧版本重算能力依赖其原始定义）；
// 2) 同步 bump FINGERPRINT_VERSION 指向新条目；
// 3) 在对应看板条目的 design.md 登记演进原因（书面策略副本见 REQ-20260908-025/design.md）。
// ── 旧版本条目的废弃时机：仅当确认不再有任何未结束批次或在途运行可能携带该版本基线
// （含无前缀裸哈希——裸哈希兼容按全部已知口径逐一重算）时方可删除；实践口径：至少保留
// 最近两个版本，且删除历史口径属破坏存量基线可比性的变更，需人工确认。
// v1：三文档口径（REQ-20260908-021 之前的历史口径；上线时无版本前缀，以裸 40 位 sha1 落盘）。
// v2：REQ-20260908-021 起纳入演示文件 ui-demo.html 的四文件口径（v2 起 fingerprint 带 v2: 前缀）。
const FINGERPRINT_VERSIONS = [
  { version: 1, files: ['README.md', 'design.md', 'test-cases.md'] },
  { version: 2, files: ['README.md', 'design.md', 'test-cases.md', 'ui-demo.html'] },
];
const f_FINGERPRINT_VERSION = 2;
const UI_DEMO_FILE = 'ui-demo.html';
// REQ-20260908-021：演示文件质量门槛（提示词口径，双 Agent 提示词与 README/指引共用同一表述）
// BUG-20260910-011：文案收敛到 task-settings（REFINE_UI_DEMO_QUALITY），生成层与展示归一层共用唯一事实源
const UI_DEMO_QUALITY = i_REFINE_UI_DEMO_QUALITY;

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ATB_PATH = path.join(pluginRoot, 'scripts', 'atb.mjs');

const f_readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

const f_nowIso = () => new Date().toISOString();

function f_refineDir(dataDir) {
  return path.join(dataDir, 'runtime', 'refine');
}
function f_refineBatchesDir(dataDir) {
  return path.join(f_refineDir(dataDir), 'batches');
}
function f_refineRunsDir(dataDir) {
  return path.join(f_refineDir(dataDir), 'runs');
}

function f_refineBatchPath(dataDir, batchId) {
  if (!/^RFB-\d{8}-\d{3,}$/.test(String(batchId))) throw new i_AtbError(`非法完善批次号：${batchId}`);
  return path.join(f_refineBatchesDir(dataDir), batchId, 'batch.json');
}

// 幂等初始化：目录 + 计数器 + .gitignore（执行账本不进版本控制）
function f_ensureRefine(dataDir) {
  fs.mkdirSync(f_refineBatchesDir(dataDir), { recursive: true });
  fs.mkdirSync(f_refineRunsDir(dataDir), { recursive: true });
  const settingsPath = path.join(f_refineDir(dataDir), 'settings.json');
  if (!f_readJson(settingsPath)) {
    i_writeJsonAtomic(settingsPath, { version: 1, counters: { batch: 0, run: 0 } });
  }
  const gi = path.join(dataDir, 'runtime', '.gitignore');
  const wanted = ['refine/runs/', 'refine/batches/', 'refine/states.json'];
  let cur = '';
  try { cur = fs.readFileSync(gi, 'utf8'); } catch { cur = ''; } // .gitignore 缺失：视为空文件，由下方统一补写
  const add = wanted.filter((l) => !cur.split('\n').includes(l));
  if (add.length) fs.writeFileSync(gi, cur.replace(/\n*$/, '\n') + add.join('\n') + '\n');
}

function f_nextRefineId(dataDir, kind) {
  const lockPath = path.join(dataDir, 'runtime', '.locks', 'refine-id.lock');
  i_acquireLock(lockPath, REFINE_ID_LOCK_STALE_MS, { pid: process.pid, at: f_nowIso() });
  try {
    f_ensureRefine(dataDir);
    const settingsPath = path.join(f_refineDir(dataDir), 'settings.json');
    const cfg = f_readJson(settingsPath) || { version: 1, counters: {} };
    cfg.counters[kind] = (cfg.counters[kind] || 0) + 1;
    i_writeJsonAtomic(settingsPath, cfg);
    return { seq: cfg.counters[kind], id: `${kind === 'batch' ? 'RFB' : 'run'}-${i_localDateStamp()}-${String(cfg.counters[kind]).padStart(3, '0')}` };
  } finally {
    i_releaseLock(lockPath);
  }
}

// ---------- 完整性分析（启发式，保守报告关键缺失） ----------

// 按 '## ' 标题切节；返回 { heading → 正文行[] }
function f_sectionsOf(text) {
  const out = {};
  let cur = '__head__';
  for (const line of String(text || '').split('\n')) {
    const m = line.match(/^##\s+(.*)$/);
    if (m) {
      cur = m[1].trim();
      out[cur] = [];
    } else {
      (out[cur] = out[cur] || []).push(line);
    }
  }
  return out;
}

function f_findSection(sections, prefix) {
  const key = Object.keys(sections).find((k) => k.startsWith(prefix));
  return key != null ? sections[key] : undefined; // undefined=节缺失；[]=节存在但为空
}

// 私有：按条目类型识别三段正文并索引嵌套界面展示，保留旧文档兼容口径。
function f_analysisDocument(text, type) {
  const top = f_sectionsOf(text);
  const isBugDocument = type === 'bug'
    && ['问题现象', '预期行为'].some(name => f_findSection(top, name) !== undefined);
  const names = isBugDocument ? ['问题现象', '复现步骤', '预期行为'] : ['背景', '痛点', '规格'];
  const parts = names.map(name => f_findSection(top, name));
  if (!isBugDocument && parts.some(part => part === undefined)) return { sections: top, parts: null, names };
  return { sections: f_sectionsOf(String(text).replace(/^#{3,6}(\s+)/gm, '##$1')), parts, names };
}

// 节正文剥空行与「（待补充）」占位后是否有实质内容；bareNumbering 兼容仅编号占位
function f_bodyMeaningful(lines, { bareNumbering = false } = {}) {
  for (const raw of lines || []) {
    let s = raw.trim();
    if (!s) continue;
    s = s.replace(/^-\s*\[[ xX]?\]\s*/, ''); // 剥离开头复选框（- [ ] / - [x]）
    if (/^[（(]?待补充[)）]?$/.test(s)) continue;
    if (bareNumbering && /^\d+[.、)]?\s*$/.test(s)) continue;
    return true;
  }
  return false;
}

// UI 关键词词表（REQ-20260908-015，design.md 定案并固化为 refine-store 测试断言）：
// 用于「描述节命中且 README 无界面展示节」的启发式判定；「UI」按大写原样匹配，
// 避免小写 ui 命中英文单词子串（require/build/guide 等）造成误判。
// BUG-20260910-011：增补「边框」（BUG-20260910-010 实测漏报词，与 按钮/输入框 同级的界面词）。
const UI_KEYWORDS = ['界面', 'UI', '页面', '弹窗', '面板', '按钮', '输入框', '布局', '拖拽', '抽屉', '顶栏', '边框'];

// REQ-20260908-021：ui-demo.html 状态——missing=缺失；placeholder=空/仅注释占位；ok=有实质内容
function f_uiDemoState(dir) {
  let raw = null;
  try { raw = fs.readFileSync(path.join(dir, UI_DEMO_FILE), 'utf8'); } catch { return 'missing'; }
  const stripped = raw.replace(/<!--[\s\S]*?-->/g, '').trim();
  return stripped ? 'ok' : 'placeholder';
}

// BUG-20260908-017：UI 演示检查收敛为需求 / Bug 共用（判定分层与缺失原因文案同需求侧 REQ-20260908-021）：
// 1) 启发式：探测文本（需求=描述节；Bug=现象+期望行为节）命中 UI 关键词且无「界面展示」节 → 涉及 UI 需界面展示；
// 2) 存在性：节已存在但正文剥空行/「（待补充）」占位后为空 → 界面展示待补充；
// 3) 演示三查（节有实质内容且未声明「不涉及界面改动」时）：
//    缺 ui-demo.html → 涉及 UI 缺 ui-demo.html 演示；文件空/仅注释占位 → ui-demo.html 演示待补充；
//    节正文未链接 ./ui-demo.html → 界面展示节未链接 ./ui-demo.html（ASCII 线框降为可选补充）。
//    兜底：节内写明「不涉及界面改动」即视为有效内容，不做演示三查（启发式误判保护，沿用 015）。
function f_uiDemoReasons(secs, probeText, dir) {
  const reasons = [];
  const demo = f_findSection(secs, '界面展示');
  const demoText = demo === undefined ? '' : demo.join('');
  const isUiItem = UI_KEYWORDS.some((k) => probeText.includes(k))
    || demoText.includes(UI_DEMO_FILE); // 节内自行链接演示文件亦视为 UI 单
  const declaredNonUi = demo !== undefined && demoText.includes('不涉及界面改动');
  if (demo === undefined) {
    if (UI_KEYWORDS.some((k) => probeText.includes(k))) reasons.push('涉及 UI 需界面展示');
  } else if (!f_bodyMeaningful(demo)) {
    reasons.push('界面展示待补充');
  } else if (isUiItem && !declaredNonUi) {
    const st = f_uiDemoState(dir);
    if (st === 'missing') reasons.push('涉及 UI 缺 ui-demo.html 演示');
    else if (st === 'placeholder') reasons.push('ui-demo.html 演示待补充');
    else if (!demoText.includes(UI_DEMO_FILE)) reasons.push('界面展示节未链接 ./ui-demo.html');
  }
  return reasons;
}

// BUG-20260910-011：UI 探测文本统一取数——analyzeItemDocs 与 done 回执核验（finishRefineRun 的
// UI 演示三查门槛）共用同一口径，保证「已完善」标记与完整性判定一致。
// 需求 = 描述节正文（口径不变）；Bug = README 一级标题行（条目标题）+ 现象 + 期望行为——标题纳入：
// 登记未带 --desc 时现象/期望为「（待补充）」占位文本，标题中的 UI 关键词（如「操作按钮」）
// 此前不参与探测导致领取漏报（BUG-20260910-011 成因 3）。
// 三段式按正文整体探测，Bug 仍保留标题探测；嵌套界面展示由结构适配器索引。
function f_h1TitleOf(secs) {
  return (secs['__head__'] || []).filter((l) => /^#\s+\S/.test(l.trim())).join('');
}
function f_uiProbeOf(secs, type, parts = null) {
  if (parts) return (type === 'bug' ? f_h1TitleOf(secs) : '') + parts.flat().join('');
  if (type === 'requirement') {
    const desc = f_findSection(secs, '描述');
    return desc === undefined ? '' : desc.join('');
  }
  const phen = f_findSection(secs, '现象');
  const want = f_findSection(secs, '期望');
  return f_h1TitleOf(secs) + [phen, want].map((s) => (s === undefined ? '' : s.join(''))).join('');
}

// BUG-20260910-011：done 回执完整性门槛（范围：UI 演示三查，design.md 定案 1）——只重跑 UI 演示
// 三查而非全量 analyzeItemDocs：节齐备/说明不过简等内容质量启发式历史回执口径从未以其为门槛，
// 存量「短说明即 done」合法形态大量存在；UI 演示是可机械判定的硬性产物（文件存在性/占位/链接）。
// README 读取失败返回空数组（README 缺失由候选/领取口径先行暴露，回执另有指纹「真实变更」门槛）。
function f_uiDemoGateReasons(dir, type) {
  let readme = null;
  try { readme = fs.readFileSync(path.join(dir, 'README.md'), 'utf8'); } catch { return []; }
  const { sections: secs, parts } = f_analysisDocument(readme, type);
  return f_uiDemoReasons(secs, f_uiProbeOf(secs, type, parts), dir);
}

function f_analyzeItemDocs(dir, type) {
  const reasons = [];
  const readme = (() => {
    try { return fs.readFileSync(path.join(dir, 'README.md'), 'utf8'); } catch { return null; }
  })();
  if (readme == null) {
    reasons.push('README 缺失');
  } else {
    const { sections: secs, parts, names } = f_analysisDocument(readme, type);
    if (parts) {
      // 验收条件归入规格或预期行为，不再要求独立验收标题；空编号不能代替复现步骤。
      for (const [i, name] of names.entries()) {
        if (!f_bodyMeaningful((parts[i] || []).filter(line => !/^#{3,6}\s/.test(line)), { bareNumbering: name === '复现步骤' })) reasons.push(`README ${name}待补充`);
      }
      reasons.push(...f_uiDemoReasons(secs, f_uiProbeOf(secs, type, parts), dir));
      const totalLen = parts.flat().join('').replace(/\s/g, '').replace(/[（(]?待补充[)）]?/g, '').length;
      if (totalLen < 30) reasons.push('README 说明过简');
      return { complete: reasons.length === 0, reasons };
    }
    const desc = f_findSection(secs, '描述');
    if (desc !== undefined && !f_bodyMeaningful(desc)) reasons.push('README 描述待补充');
    if (type === 'requirement') {
      const acc = f_findSection(secs, '验收标准');
      if (acc === undefined) reasons.push('缺验收标准');
      else if (!f_bodyMeaningful(acc, { bareNumbering: true })) reasons.push('验收标准待补充');
      // REQ-20260908-015：完善判定收敛到 README——design/test-cases 属开发阶段文档，不再产生缺失原因。
      // REQ-20260908-021：涉及 UI 的需求，界面展示须为条目目录内可交互 html 演示（详见 uiDemoReasons 注释）。
      reasons.push(...f_uiDemoReasons(secs, f_uiProbeOf(secs, 'requirement'), dir));
    } else {
      const phen = f_findSection(secs, '现象');
      if (phen === undefined || !f_bodyMeaningful(phen)) reasons.push('缺现象说明');
      const repro = f_findSection(secs, '复现');
      if (repro === undefined || !f_bodyMeaningful(repro, { bareNumbering: true })) reasons.push('缺复现步骤');
      const want = f_findSection(secs, '期望');
      if (want === undefined || !f_bodyMeaningful(want)) reasons.push('缺期望结果');
      const acc = f_findSection(secs, '验收');
      if (acc === undefined || !f_bodyMeaningful(acc)) reasons.push('缺验收说明');
      // BUG-20260908-017：涉及 UI 的 Bug 与需求同等对待——以 标题+现象+期望行为 节为启发式探测文本
      //（BUG-20260910-011：探测文本纳入 README 一级标题行，见 uiProbeOf 注释），界面展示节 +
      // ui-demo.html 演示三查同需求侧口径（演示内容建议对照缺陷现象与期望修复后状态，见提示词）；
      // 不涉及 UI 的 Bug 不受影响。
      reasons.push(...f_uiDemoReasons(secs, f_uiProbeOf(secs, 'bug'), dir));
    }
    // 说明过简：描述 + 验收（Bug 为现象/复现/期望/验收）实质内容合计 <30 字
    const bodyKeys = Object.keys(secs).filter((k) =>
      type === 'requirement' ? (k.startsWith('描述') || k.startsWith('验收标准')) : true);
    const totalLen = bodyKeys.reduce((n, k) => n + (secs[k] || []).join('').replace(/\s/g, '').replace(/[（(]?待补充[)）]?/g, '').length, 0);
    if (totalLen < 30) reasons.push('README 说明过简');
  }
  return { complete: reasons.length === 0, reasons };
}

// 文档指纹：参与文件内容 sha1（缺失记 <missing>），参与文件集与哈希构造由
// FINGERPRINT_VERSIONS 注册表按版本定义（演进纪律见注册表注释）。
// REQ-20260908-015：完整性判定虽收敛到 README，指纹仍覆盖三文档——worker 只改 README 时必然变化，
// 同时避免「只改 design/test-cases 也记完成」的记账歧义。
// REQ-20260908-021：纳入约定的演示文件 ui-demo.html（存在时计入）——只补交互演示的 done 回执同样可记账。
// REQ-20260908-025：指纹自带算法版本，返回 `v<N>:<40hex>`——四处冻结点（创建/吸收/重排队/领取）
// 均经本函数落盘，基线随冻结时点携带算法版本；比对一律走 docsUnchangedSince（按基线版本口径重算）。
function f_hashFiles(dir, files) {
  const h = crypto.createHash('sha1');
  for (const name of files) {
    let content = null;
    try { content = fs.readFileSync(path.join(dir, name), 'utf8'); } catch { content = null; } // 文件缺失：指纹按 <missing> 口径计入
    h.update(name);
    h.update('\u0000');
    h.update(content == null ? '<missing>' : content);
    h.update('\u0001');
  }
  return h.digest('hex');
}

// 按指定版本口径重算当前文档指纹（裸哈希）；未登记版本抛错（注册表外无重算依据）
function f_docsFingerprintAt(dir, version) {
  const spec = FINGERPRINT_VERSIONS.find((v) => v.version === Number(version));
  if (!spec) throw new i_AtbError(`未知指纹算法版本：v${version}`);
  return f_hashFiles(dir, spec.files);
}

function f_docsFingerprint(dir) {
  return `v${f_FINGERPRINT_VERSION}:${f_docsFingerprintAt(dir, f_FINGERPRINT_VERSION)}`;
}

// REQ-20260908-025 基线比对助手（三处比对点统一入口：finishRefineRun done 核验、
// server codex precheck/settle）——「当前文档相对基线是否未被编辑」：
// - 基线带版本前缀 v<N>: → 按该版本口径重算比对（算法演进后旧版本基线仍可比对，不再误报）；
// - 存量裸 40 位 sha1（版本化上线前冻结）→ 无版本标识、无法区分冻结时口径：按全部已知口径
//   逐一重算，任一匹配即视为未编辑（只对「未编辑」方向放宽；真编辑在任一口径下都不再等于
//   旧哈希，sha1 碰撞忽略）——发布本身不使存量在途批次新增误报出局；
// - 带版本前缀但版本未登记（代码回退读到新基线的异常场景）→ 视为已变更：宁可出局/拒绝，
//   不在无法重算的口径下静默通过「文档确有变更」核验（atb serve 版本检测重启后自愈）；
// - 其他非法形态（null/非哈希串）→ 视为已变更（与旧逻辑「重算≠基线」方向一致）。


// 候选（REQ-20260908-020）：已接受（accepted）且完善状态 ≠ 已完善；
// 完整性启发式保留用于展示缺失原因（不再过滤候选）；req 优先 → 创建早 → 编号（与实施候选同序口径）
export function i_refineCandidates(dataDir) {
  const rank = { requirement: 0, bug: 1 };
  const states = i_readRefineStates(dataDir);
  return i_listItems(dataDir)
    .filter((x) => x.status === 'accepted')
    .filter((x) => !states[x.id] || states[x.id].state !== 'refined')
    .map((x) => {
      let dir = null;
      try { dir = i_resolveItemDir(dataDir, x.id).dir; } catch { return null; }
      const a = f_analyzeItemDocs(dir, x.type);
      return { id: x.id, type: x.type, title: x.title, createdAt: x.createdAt, reasons: a.reasons };
    })
    .filter(Boolean)
    .sort((a, b) =>
      (rank[a.type] - rank[b.type]) ||
      String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
      String(a.id).localeCompare(String(b.id)));
}

// ---------- 批次账本 ----------

export function i_getRefineBatch(dataDir, batchId) {
  const b = f_readJson(f_refineBatchPath(dataDir, batchId));
  if (!b || b.batchId !== batchId) throw new i_AtbError(`找不到完善批次：${batchId}`);
  return b;
}

function f_saveRefineBatch(dataDir, batch) {
  batch.lastActivityAt = f_nowIso();
  i_writeJsonAtomic(f_refineBatchPath(dataDir, batch.batchId), batch);
}

function f_listRefineBatches(dataDir) {
  const dir = f_refineBatchesDir(dataDir);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .map((n) => f_readJson(path.join(dir, n, 'batch.json')))
    .filter(Boolean)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export function i_unfinishedRefineBatches(dataDir) {
  return f_listRefineBatches(dataDir)
    .filter((b) => b.status !== 'finished')
    .sort((a, b) =>
      String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
      String(a.batchId).localeCompare(String(b.batchId)));
}

// 缺省解析目标：最早未结束批次；全部结束回退最新（面板「已结束/创建下一批」语义）
export function i_queueHeadRefineBatch(dataDir) {
  return i_unfinishedRefineBatches(dataDir)[0] || f_listRefineBatches(dataDir)[0] || null;
}

// 主调度提示词（REQ-20260909-011 通用化：单一版本，不再按执行 Agent 分叉——同一份提示词可在
// 任意一种 Agent 会话中直接粘贴执行；调度要素与既有口径完整保留）。
// REQ-20260913-003 去批次化：不含批次号/--batch 核对入口/排队接续，含实时取单指令
// （每完成一项实时从已接受未完善队列领取下一项，队列取空即本轮结束）。
// REQ-20260909-005：modelSource='follow'（默认）→ 注入「与主调度会话保持一致」指令。
// BUG-20260909-017：模型指令行统一跟随口径——manual 或仅传 model/level（兼容旧调用）同样注入
// FOLLOW_SESSION_PROMPT_LINE；均未传 → 不注入（直连调用不变）。agent 参数保留但忽略（兼容旧调用签名）。
// BUG-20260910-008：autoPlan（「完善完成后自动转入计划」开关，默认 false）分态约束段——关闭沿
// REQ-20260908-020 原约束行（零回归）；开启时说明 done 回执后系统自动 accepted → planned 属预期
// 系统行为、不得据此暂停（防严格 Agent 把系统流转当约束违反而中断推进），Agent 纪律不放宽。
// REQ-20260921-006 提示词缓存命中优化：重组为「静态段在前 + 尾部运行参数区」——角色/流程/补全口径/
// 演示门槛/回执语义构成稳定公共前缀（命令以 <项目根>/<RUN-ID> 占位）；项目根、CLI 入口、模型跟随行与
// autoPlan 分态约束段收敛到尾部参数区（条件行不再改变公共前缀；OFF 态全文仍无「自动转入计划」字样，
// ON 态约束段仅尾部追加）。调度/领取/回执/锁语义不变。
function f_buildRefinePrompt({ projectRoot, batchId = null, developer = null, agent = null, modelSource = null, model = null, level = null, autoPlan = false, atbPath = ATB_PATH }) {
  void batchId; // REQ-20260913-003：调度不依赖批次标识，参数仅作兼容
  void agent; // REQ-20260909-011：执行端无关，参数仅作兼容
  void developer; // REQ-20260910-027：开发人员已移除，参数仅作兼容（不再生成会话命名指令）
  const modelLine = modelSource === 'follow' || modelSource === 'manual' || model || level
    ? i_FOLLOW_SESSION_PROMPT_LINE
    : null;
  // REQ-20260909-011：领取前缀固定单一通用前缀（不再 zcode-refine / codex-refine 二选一；
  // 前缀仅为会话标识字符串，不影响锁与账本语义）
  const constraintLines = autoPlan ? i_REFINE_SCHEDULER_AUTO_PLAN_LINES : [i_REFINE_SCHEDULER_KEEP_ACCEPTED_LINE];
  const common = [
    '你是当前项目的 AI 分析调度员，只负责派发与接收短回执。',
    '工作目录规则：子代理领取条目后，先进入领取回执给出的条目工作区（cd <工作区绝对路径>）；文件操作一律使用该工作区下的绝对路径，不要写进主仓；执行 Git、测试等命令时显式指定工作目录。',
    '在当前项目的 Agent 会话中执行本提示词：可同时展开最多 3 个子代理并行完善，各自领取不同的已接受条目补全文档。',
    '实时取单：任一子代理回执后立即核对（refine check），在途不足 3 且队列有余即补派下一项（需求优先、最旧优先）；运行中新接受的单立即可领取，无需任何并入操作；实时队列取空即本轮结束。',
    '子代理会话命名统一为：<条目编号>（与主调度会话区分）。',
    '每个子代理只做一项、只领取一项；同时最多 3 个子代理并行、各自领取不同条目；不要让子代理再派发子代理。',
    'CLI 约定：atb 指 node 运行参数「CLI 入口」给出的命令（下同）。',
    '',
    '子代理流程（每项一个）：',
    '1. 领取：atb refine next --by refine-<序号> --dir <项目根>。若返回 worktree.path，在该目录读取代码、分析、修改用例和验证；条目文档用 itemDir，工作区失效时先恢复。',
    '   （返回条目、目录、缺失原因；返回 busy（在途已达 3，等待回执）或 stop 时按提示结束本轮，把提示返回主会话）',
    '   领取/回执命令在子代理会话内执行（工作目录用 --dir 指定）。',
    '2. 阅读条目现有说明与项目代码/文档，直接编辑条目目录下的 markdown 补全：',
    '   需求只补 README：描述 + 验收标准；涉及 UI 时须含界面布局、交互行为、状态反馈与界面展示——',
    `   界面展示节保留布局/交互/状态反馈的文字说明并链接 ./${UI_DEMO_FILE}，同时在条目目录创建 ${UI_DEMO_FILE}`,
    `   可交互演示：${UI_DEMO_QUALITY}；`,
    // BUG-20260910-011：Bug 分支四行收敛为 task-settings 常量（与展示归一层共用唯一事实源）
    ...i_REFINE_BUG_DOC_LINES,
    '   项目里查不到的事实一律写「待确认」，不要编造。',
    // REQ-20261201-001 SPEC-01/SPEC-02：规格清单与用例映射的统一要求——README 列带编号规格清单，
    // 用例文档按同一编号与完整规格文字逐项映射；refine done 从提交版本核对映射，不一致退回。
    '   规格与用例映射：README 的「规格」节列出带唯一编号的规格清单——能改变结果的环境与操作组合逐项列出',
    '   （等价组合可合并并写明依据，子组合用子编号），每项写明前置环境、用户操作或系统触发、预期结果；',
    '   用例文档（test-cases.md，条目既有 testcase.md 时沿用）按同一编号与完整规格文字逐项列出用例，',
    '   注明现有用例的可定位引用或新增用例，每项规格至少一个 code-ref-js 用例引用。无编号的旧 README',
    '   在形成规格时补齐编号；回执时 ATB 从本次提交的版本核对映射，缺项、多项、重复编号、规格文字',
    '   不一致或没有用例引用都会退回，以 README 规格清单为准修订后重新上报。',
    '3. 回执：atb refine done <RUN-ID> --summary "<补全要点>"（须真实改过文档）；',
    '   无法完善用 atb refine fail <RUN-ID> --reason "<短句>"；认领冲突用 atb refine release。',
    '   遇到必须人工确认的问题用 atb refine hold <RUN-ID> --reason "<短句>" --question "<问题>"：',
    '   声明后只挂起当前条目（不占并行名额、不再领取它），队列继续领取后面的条目；人工在看板作答并确认后，该条目优先续跑、答案随续跑回传（REQ-20260914-001、REQ-20261129-001）。',
    i_REFINE_DEMO_PERMIT_LINE,
    '4. 主会话核对：atb refine check --dir <项目根>',
    '   nextAction=continue 时在途不足 3 且队列有余，补派下一个子代理；needs_attention 时等待在途子代理回执后再核对；stop 时结束。主会话只接收规定的短回执，不复制子代理的完整文档内容。',
  ];
  const params = [
    '运行参数（随项目与任务变化，命令占位符以本区实际值为准）：',
    `项目根：${projectRoot}`,
    `CLI 入口：node ${atbPath}`,
    ...(modelLine ? [modelLine] : []),
    '条目状态约束：',
    ...constraintLines,
  ];
  return i_applyLitenviPrompt([...common, '', ...params].join('\n'), projectRoot, 'refine');
}

// codex 单项提示词：条目目录/缺失原因/执行编号行供测试夹具与运行核验解析，保持整行稳定形态
// BUG-20260910-008：autoPlan 分态第 3 条约束——关闭沿原句（零回归）；开启说明核验记账后系统自动
// accepted → planned 属预期、不得据此暂停，你自身仍不得改状态（纪律不放宽，文案常量见 task-settings）。
// REQ-20260921-006 提示词缓存命中优化：条目编号/标题/目录/缺失原因/执行编号/项目根/CLI 入口等随条目
// 变化的值收敛到尾部「运行参数」区（整行形态不变）；autoPlan 分态约束段随参数区尾部输出（不再改变
// 公共前缀）。补全要求、演示门槛、hold/回执语义等静态段在前；命令占位符（<RUN-ID>/<CLI 入口>/<项目根>）
// 以参数区实际值为准，CLI 与回执语义不变。


// ---------- 完善批次创建 ----------

// BUG-20260910-008：「完善完成后自动转入计划」开关的实时读取（生成层 createRefineBatch /
// newCodexRefineRun 冻结提示词与展示层 refineSummary/publicView 归一共用）。展示/回显按**实时**
// 开关分态（design.md 结论）：自动流转发生在 done 回执时点、按当时设置生效——展示文案与之一致才
// 能防严格 Agent 把 accepted → planned 误判为约束被违反；设置读取异常按默认关闭（与
// autoPlanRefinedItem 的 settings-read-failed 口径一致）。
export function i_refineAutoPlanOn(dataDir) {
  try {
    return i_autoPlanAfterRefineDone(i_loadTaskSettings(dataDir));
  } catch {
    return false;
  }
}

// 启动一轮批量完善（REQ-20260913-003 去批次化）：不再冻结候选快照、不再排队——
// - 账本 candidates 置空（显式 ids 仅作队首种子，供终态任务单条目重建路径），每次领取实时读取
//   当前已接受未完善队列（见 effectiveRefineCandidates / nextRefineItem）；基线指纹沿用
//   「领取时冻结」口径（BUG-20260908-011：创建/吸收到领取之间的人工编辑不作为出局门槛）；
// - 同一项目同一时间只有一轮完善执行：创建前盘点未结束账本，空转（无在途运行且无剩余）账本
//   就地收尾后仍存在未结束账本 → 抛「已有进行中的完善任务」，不产生排队对象；
// - 启动行为保持「复制调度提示词，登记运行后才算执行中」口径。
// REQ-20260909-011 通用子代理模式：mode/agent 缺省记 subagent；显式传 zcode / codex 仍合法。
// REQ-20260909-005：modelSource（follow | manual）来自调用方；follow 时忽略 model/level。
export function i_createRefineBatch(dataDir, { ids = null, mode = f_REFINE_SUBAGENT_MODE, agent = null, developer = null, projectRoot, modelSource = null, model = null, level = null } = {}) {
  if (!f_REFINE_MODES.includes(mode)) throw new i_AtbError(`mode 必须是 ${f_REFINE_MODES.join(' | ')}，得到：${mode}`);
  const execAgent = f_REFINE_MODES.includes(agent) ? agent : mode; // agent 显式指定优先（兼容只传 mode 的旧调用）
  f_ensureRefine(dataDir);
  void developer; // REQ-20260910-027：开发人员设置已移除，入参保留但忽略（不再校验/落账）
  const scoped = ids != null;
  if (scoped && !Array.isArray(ids)) throw new i_AtbError('ids 必须是编号数组');

  // 队列盘点（REQ-20260913-003：先于候选检查——已有进行中的一轮时，即便当前无新增候选
  // 也必须以「重复启动」拒绝，不得误报「没有可完善候选」）：收尾无在途运行且无剩余（实时口径）
  // 的空账本就地 finished，防旧空转轮卡住启动；其余未结束账本即进行中的一轮——
  // 拒绝重复启动（不排队、不新建对象）。
  for (const b of i_unfinishedRefineBatches(dataDir)) {
    const st = f_refineBatchState(dataDir, b);
    const active = st.activeRuns.length > 0; // REQ-20260922-004：多在途口径（相位盘点）
    // REQ-20261129-001：还有条目在等人工确认分析时同样算进行中的一轮，不就地收尾
    if (!active && st.counts.remaining === 0 && st.heldConfirms.length === 0) {
      if (b.status !== 'finished') {
        b.status = 'finished';
        f_saveRefineBatch(dataDir, b);
      }
      continue;
    }
    throw new i_AtbError(
      `已有进行中的完善任务（${b.status === 'prepared' ? '待启动' : '执行中'}）：同一时间只有一轮执行，无需重复启动；` +
      '如需重开请先完成、恢复或终止当前任务',
    );
  }

  let base = i_refineCandidates(dataDir);
  if (scoped) {
    const want = new Set(ids.filter((x) => typeof x === 'string'));
    base = base.filter((x) => want.has(x.id));
    if (!base.length) {
      throw new i_AtbError('勾选的条目均不可完善：可能已完善或不在已接受状态，请重新勾选');
    }
  }
  if (!base.length) throw new i_AtbError('没有可完善候选：已接受条目均已完善（或尚无已接受条目）');

  const { id: batchId } = f_nextRefineId(dataDir, 'batch');
  // REQ-20260913-003：不再冻结候选——缺省 seed 为空（领取时实时读取已接受未完善队列），
  // 仅显式 ids（终态任务单条目重建）作为队首种子落账（带基线/缺失原因快照）。
  const seed = scoped ? base.map((x) => {
    const dir = i_resolveItemDir(dataDir, x.id).dir;
    return { id: x.id, type: x.type, title: x.title, reasons: [...x.reasons], baseline: f_docsFingerprint(dir) };
  }) : [];
  const testingInstructions = i_litenviInstructions(projectRoot, 'refine').join('\n');
  const batch = {
    version: 1,
    batchId,
    kind: 'refine',
    mode,
    agent: execAgent, // REQ-20260908-020：执行 Agent（子代理模式双 Agent 差异化提示词的依据）
    projectRoot,
    // REQ-20260910-027：developer 字段不再写（存量账本保留不迁移，读取侧不透出）
    createdAt: f_nowIso(),
    lastActivityAt: f_nowIso(),
    status: 'prepared',
    pauseRequested: false,
    abortRequested: false,
    currentRunId: null,
    candidates: seed,
    ...(testingInstructions ? { testingInstructions } : {}),
    // BUG-20260910-008：创建时按当前开关分态冻结提示词（关闭=原口径零回归；开启=附系统流转说明，
    // 防止 Agent 把 done 后系统 accepted → planned 误判为约束违反而暂停推进）
    prompt: f_buildRefinePrompt({ projectRoot, agent: execAgent, modelSource: modelSource === 'follow' ? 'follow' : (modelSource === 'manual' ? 'manual' : null), model: modelSource === 'follow' ? null : model, level: modelSource === 'follow' ? null : level, autoPlan: i_refineAutoPlanOn(dataDir) }),
  };
  fs.mkdirSync(path.dirname(f_refineBatchPath(dataDir, batchId)), { recursive: true });
  f_saveRefineBatch(dataDir, batch);
  return { batch, created: true };
}

// ---------- 运行账本 ----------

function f_newRunId(dataDir) {
  // 计数序列只用于落盘目录名唯一；展示形态与 oncall 执行一致 run-<date>-<time>-<rand>
  const d = new Date();
  const p = (n, l = 2) => String(n).padStart(l, '0');
  const rand = crypto.randomBytes(2).toString('hex');
  return `run-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${rand}`;
}



// ---------- refine 运行记录原语（重建：原实现随误删轮丢失，按 dispatch-store 同域镜像 +
// 调用点语义恢复；推断细节见各行注释） ----------
// 私有：refine 运行目录（镜像 dispatch-store 的 i_runDir——refine 域落 refine/runs/<runId>）。
function f_refineRunDir(dataDir, runId) {
  if (!/^run-\d{8}-\d{6}-[0-9a-f]{4}$/.test(String(runId))) throw new i_AtbError(`非法 refine runId：${runId}`);
  return path.join(dataDir, 'runtime', 'refine', 'runs', runId);
}

// 读取一轮完善运行记录（镜像 i_getRun：runId 一致性核验，不一致即账本异常）。
function f_getRefineRun(dataDir, runId) {
  const file = path.join(f_refineRunDir(dataDir, runId), 'run.json');
  let run = null;
  try { run = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {
    throw new i_AtbError(`找不到 refine 运行记录：${runId}`);
  }
  if (!run || run.runId !== runId) throw new i_AtbError(`找不到 refine 运行记录：${runId}`);
  return run;
}

// REQ-20260908-025：按基线自带版本口径重算条目文档指纹与冻结基线比对——一致（未检测到
// 补全变更）返回 true。指纹口径与候选冻结时点一致（f_docsFingerprint）。
function f_docsUnchangedSince(dir, baseline) {
  return f_docsFingerprint(dir) === baseline;
}

// REQ-20260909-010：完善 done 后自动转入计划（系统流转，非 Agent 命令）。返回 plan 对象：
// { transitioned: true } 成功流转；{ reason: 'not-enabled' } 开关关闭；{ reason: 'not-accepted:<状态>' }
// 条目不在 accepted；{ reason: 'status-read-failed' } 状态读取失败。前置读取的异常不阻断回执，由
// 调用方随运行账本落盘。
// BUG-20261129-004：流转前先走人工移入计划同款的「移入计划即落盘」——把看板目录（主工作区）
// 条目目录内有差异的文档以「doc: 标题 单号」提交入库，提交成功才流转；条目目录无差异不产生提交。
// 提交失败抛错（不再静默记为流转异常）：条目保持已接受、待提交文档原样保留，调用方据此让本次
// 回执失败并保持运行未收尾，人工修正后用原 RUN-ID 重试即可只补「提交 → 转入计划」这一步。
function f_autoPlanRefinedItem(dataDir, itemId, runId) {
  if (!i_refineAutoPlanOn(dataDir)) return { reason: 'not-enabled' };
  let st;
  try {
    st = i_readStatus(i_resolveItemDir(dataDir, itemId).dir);
  } catch {
    return { reason: 'status-read-failed' };
  }
  if (st.status !== 'accepted') return { reason: `not-accepted:${st.status}` };
  try {
    i_commitItemDocumentsForPlan({
      projectRoot: i_projectRootOfBoard(dataDir),
      itemId,
      itemDir: i_resolveItemDir(dataDir, itemId).dir,
      title: st.title,
    });
  } catch (error) {
    throw new i_AtbError(
      `自动转入计划失败：条目文档未能入库（${error.message}）。` +
      '请修正 Git 问题后用原 RUN-ID 重新执行 refine done；条目保持已接受，待提交文档改动与分析工作区原样保留'
    );
  }
  const now = new Date().toISOString();
  const next = {
    ...st,
    status: 'planned',
    updatedAt: now,
    history: [...(st.history || []), { at: now, from: 'accepted', to: 'planned', by: 'system', note: `完善 done 回执核验通过，自动转入计划（run ${runId}）` }],
  };
  i_writeStatus(i_resolveItemDir(dataDir, itemId).dir, next);
  return { transitioned: true };
}



function f_saveRefineRun(dataDir, run) {
  run.updatedAt = f_nowIso();
  i_writeJsonAtomic(path.join(f_refineRunDir(dataDir, run.runId), 'run.json'), run);
}

// REQ-20261125-004 SPEC-05：条目用例文档（test-cases.md，存量名 testcase.md）里 code-ref-js
// 引用块的原文清单——领取时记入运行记录，回执核验只对「本轮新登记」（原文不在清单里）的引用块
// 要求红灯；原文逐字一致即领取时已有，不执行、不 lint。围栏正则与 refine-verification 一致，
// 保证原文比对逐字相同。
function f_caseRefBlockTexts(docDir) {
  let text = '';
  for (const name of ['test-cases.md', 'testcase.md']) {
    try {
      text = fs.readFileSync(path.join(docDir, name), 'utf8');
      break;
    } catch {
      text = ''; // 无此文档：尝试存量文件名
    }
  }
  return [...text.matchAll(/```code-ref-js[ \t]*\r?\n([\s\S]*?)```/g)].map((m) => m[1]);
}

// REQ-20261125-004 SPEC-05 续接规则：条目上一次完善运行没有完成（挂起续跑、重新执行、释放、
// 终止——运行账本里最后一轮 phase 不是 done）就再次领取时，沿用那轮领取记下的清单，而不是重读
// 文档——上一轮执行者写进文档、还没通过核验的引用块仍算本轮新登记，仍要过红灯核验。只有上一轮
// 已经 done、条目之后被人工重新接受（或运行账本丢失，可接受降级），才算新的一轮，按当时的文档
// 读取。
// 出局记录（phase skipped）不算一次领取：它是批次终止时给「从未被任何执行者领取」的条目落的账，
// 没有执行者写过登记，也没有领取时的清单；沿用它会把领取前已有的登记错算成本轮新登记（SC-18），
// 或盖过更早那轮真正被领取、还没核验的登记（SC-19）。
// 旧格式记录（清单功能上线前的运行记录，没有 existingCaseRefs 字段）同样没有记过领取时的清单，
// 不能当续接基准（BUG-20261128-008）：此前它被当成空清单，成功完成那轮留下的既有登记全被算成
// 本轮新登记、被要求红灯，开发交回分析后的回执过不了。现在从新到旧找「最近一次记过清单的领取」：
// 未完成且带清单的运行——沿用它的清单；已完成的运行——按当前文档重读。出局记录和旧格式记录跳过。
// 带清单的未完成运行盖在旧格式记录前面时，旧格式记录不改变续接基准，未核验的登记仍要核验。
function f_existingCaseRefsForClaim(dataDir, docDir, itemId) {
  const runs = [];
  try {
    const runsDir = f_refineRunsDir(dataDir);
    for (const name of fs.readdirSync(runsDir)) {
      const r = f_readJson(path.join(runsDir, name, 'run.json'));
      if (!r || r.itemId !== itemId) continue;
      if (r.phase === 'skipped') continue; // 出局记录不是一次领取，不作续接基准（SC-18 / SC-19）
      runs.push(r);
    }
  } catch {
    return f_caseRefBlockTexts(docDir); // 运行账本不可读：按新的一轮处理
  }
  const f_newerFirst = (a, b) => String(b.createdAt).localeCompare(String(a.createdAt))
    || (String(b.createdAt) === String(a.createdAt) ? String(b.runId).localeCompare(String(a.runId)) : 0);
  for (const r of runs.sort(f_newerFirst)) {
    if (r.phase === 'done') break; // 上一轮已成功完成：按当前文档重读
    if (Array.isArray(r.existingCaseRefs)) return r.existingCaseRefs; // 未完成且带清单：沿用
  }
  return f_caseRefBlockTexts(docDir);
}

function f_newRefineRun(dataDir, { batchId, item, owner, mode = 'zcode', phase = 'reserved', prompt = null, executor = null, snapshot = null }) {
  f_ensureRefine(dataDir);
  const runId = f_newRunId(dataDir);
  const run = {
    version: 1,
    runId,
    batchId,
    itemId: item.id,
    owner: owner || i_actor(),
    mode,
    phase,
    createdAt: f_nowIso(),
    startedAt: null,
    finishedAt: null,
    threadId: null,
    reason: null,
    summary: null,
    attempts: [],
  };
  // REQ-20260908-014：领取时快照条目标题，供回执/记录在主调度会话直接显示单号+标题
  if (item.title != null) run.itemTitle = item.title;
  // BUG-20261125-001：领取时的工作区基线（非 git 项目为 null）——done 回执据此区分本单分析产出
  // （领取时干净、领取后新增）与领取前已有的其他改动
  if (snapshot) run.treeSnapshot = snapshot;
  if (prompt) run.prompt = prompt;
  if (executor) run.executor = executor;
  fs.mkdirSync(f_refineRunDir(dataDir, runId), { recursive: true });
  f_saveRefineRun(dataDir, run);
  return run;
}



function f_refineRunsOfBatch(dataDir, batchId) {
  const dir = f_refineRunsDir(dataDir);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .map((n) => f_readJson(path.join(dir, n, 'run.json')))
    .filter((r) => r && r.batchId === batchId)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

// 批次动态状态：终态映射（每条目首个终态）、在途集合、计数、当前运行
// BUG-20260908-010：新增 reacceptable——终态回执后被人工「驳回再接受 / 移出计划回已接受」
// （完善状态被 core.mjs 进入 accepted 钩子重置为「未完善」）的条目集合；计数上不计入
// done/failed/skipped/interrupted 而计入 remaining（total = 四类终态 + remaining 恒等式保持）。
// REQ-20260922-004：新增 activeRuns 多在途集合（批次内相位非终态的运行，createdAt 升序）——
// 事实源为 runs 账本相位（batch.activeRunIds 仅为领取/回执维护的冗余账本，读取以相位为准，
// 存量账本无该字段不迁移不误判）；currentRun = currentRunId 指向且非终态，否则回退最新在途
// （兼容字段：多在途下指向最新领取，供旧读取方 / 全局简报单条展示）。
// REQ-20261129-001：等人工确认分析的条目（heldConfirms / heldByItem）单独盘点——它未收尾的
// 运行不算在途（让出并行槽位，不进 activeRuns / currentRun），但条目仍计入待处理、不可再领取
//（busyByItem = 在途 ∪ 等待确认，领取时据此跳过）。等待事实只认确认账本的 waiting 记录，不靠
// 批次暂停标志；只统计与本批有关的记录（声明属于本批、条目在本批候选里、或本批有它的运行），
// 其他批次遗留的待确认不拖住本批收尾。nextable = 现在就能领取的条目数（待处理里去掉在途和等待确认）。
function f_refineBatchState(dataDir, batch) {
  const runs = f_refineRunsOfBatch(dataDir, batch.batchId);
  const finalByItem = new Map();
  for (const r of runs) {
    if (f_FINAL_REFINE_PHASES.has(r.phase) && !finalByItem.has(r.itemId)) finalByItem.set(r.itemId, r);
  }
  const candidates = i_effectiveRefineCandidates(dataDir, batch);
  const candidateIds = new Set(candidates.map((c) => c.id));
  const runItemIds = new Set(runs.map((r) => r.itemId));
  const heldConfirms = i_waitingAnalyzeConfirms(dataDir).filter((c) =>
    c.batchId === batch.batchId || candidateIds.has(c.itemId) || runItemIds.has(c.itemId));
  const heldByItem = new Set(heldConfirms.map((c) => c.itemId));
  const activeByItem = new Set();
  for (const r of runs) {
    if (!f_FINAL_REFINE_PHASES.has(r.phase) && !heldByItem.has(r.itemId)) activeByItem.add(r.itemId);
  }
  const busyByItem = new Set([...activeByItem, ...heldByItem]);
  const activeRuns = runs
    .filter((r) => activeByItem.has(r.itemId) && !f_FINAL_REFINE_PHASES.has(r.phase))
    .sort((a, b) =>
      String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
      String(a.runId).localeCompare(String(b.runId)));
  const reacceptable = new Set();
  for (const id of finalByItem.keys()) {
    if (f_reacceptedForRerun(dataDir, id)) reacceptable.add(id);
  }
  // REQ-20260908-026：retryItems 标记「异常记录已重新执行」——条目回到待处理（队尾），
  // 不占终态计数；下一轮 next 重新领取产生新执行尝试（保留原记录与失败原因）。
  const retryItems = new Set(Object.keys(batch.retryItems || {}));
  let currentRun = null;
  if (batch.currentRunId) {
    currentRun = runs.find((r) => r.runId === batch.currentRunId) || null;
    if (currentRun && (f_FINAL_REFINE_PHASES.has(currentRun.phase) || heldByItem.has(currentRun.itemId))) currentRun = null;
  }
  if (!currentRun) currentRun = activeRuns[activeRuns.length - 1] || null; // REQ-20260922-004：回退最新在途
  // REQ-20260913-003：候选按实时口径盘点（不再依赖建轮时冻结快照）
  const counts = { total: candidates.length, done: 0, failed: 0, skipped: 0, interrupted: 0, remaining: 0 };
  for (const r of finalByItem.values()) {
    if (reacceptable.has(r.itemId) || retryItems.has(r.itemId)) continue; // 重新排队待处理：不占终态计数
    if (r.phase === 'done') counts.done++;
    else if (r.phase === 'failed') counts.failed++;
    else if (r.phase === 'skipped') counts.skipped++;
    else if (r.phase === 'interrupted') counts.interrupted++;
  }
  let nextable = 0;
  counts.remaining = candidates.filter((c) => {
    if (finalByItem.has(c.id) && !reacceptable.has(c.id) && !retryItems.has(c.id)) return false;
    if (!busyByItem.has(c.id)) nextable++;
    return true;
  }).length;
  return { runs, finalByItem, activeByItem, heldByItem, busyByItem, activeRuns, heldConfirms, reacceptable, retryItems, currentRun, counts, nextable };
}

// REQ-20261129-001：回执 / 释放 / 确认续跑之后重算批次状态——人工暂停照旧生效；还有待处理
// 条目或等人工确认的条目时保持运行中（未结束，可恢复），两者都没有才结束。
function f_refineStatusAfter(batch, state) {
  if (batch.pauseRequested) return 'paused';
  return state.counts.remaining > 0 || state.heldConfirms.length > 0 ? 'running' : 'finished';
}

// REQ-20261129-001：只剩待人工确认分析的条目时的停止提示（next 与 check 共用，逐字一致）
function f_waitingAnalysisNotice(heldConfirms) {
  return i_waitingConfirmNotice('待人工确认分析', heldConfirms, '请到 Status Board 任务页「待人工确认」作答并确认后续跑');
}

// REQ-20260922-004：账本在途 runId 列表（activeRunIds 缺失回退 currentRunId 单值——存量账本兼容）。
// 与 refineBatchState.activeRuns（按 runs 相位盘点的事实源）配合使用：本组只维护账本字段，
// 判定一律以相位为准，冗余差异（异常账本）会被读取侧自然过滤。
function f_activeIdsOfBatch(batch) {
  const ids = Array.isArray(batch.activeRunIds) ? [...batch.activeRunIds] : [];
  if (batch.currentRunId && !ids.includes(batch.currentRunId)) ids.push(batch.currentRunId);
  return ids;
}
// 回执/释放/续跑收尾：仅移除自身 runId；currentRunId 等值时重指向剩余最新领取的在途（或置空），
// 其余在途与计数不受影响（并行多在途隔离）。
function f_removeActiveRunId(batch, runId) {
  const ids = f_activeIdsOfBatch(batch).filter((x) => x !== runId);
  if (ids.length) batch.activeRunIds = ids;
  else delete batch.activeRunIds;
  if (batch.currentRunId === runId) batch.currentRunId = ids.length ? ids[ids.length - 1] : null;
}

// BUG-20260908-010：终态回执后条目被人工重新接受的判定。依据 core.mjs 进入 accepted 钩子置位的
// 确定性事件标记：state=unrefined 且**无 runId** 且 reaccepted=true，且条目当前仍 accepted。
// 三个易混形态必须排除（不用时间戳比较——回执与再接受可能同毫秒，判定不稳定）：
// - fail/release 回置的 unrefined 带 runId（整体替换清除标记）→ 不重领（fail 出局、release 换单语义不变，防无限重领）；
// - skipRun 不写索引：出局条目（目录损坏/状态变化）的 states 仍是首次接受的无标记记录 → 不复活；
// - 已移入计划等非 accepted 状态 → 不重领。
function f_reacceptedForRerun(dataDir, itemId) {
  const rec = i_readRefineStates(dataDir)[itemId];
  if (!rec || rec.state !== 'unrefined' || rec.runId || rec.reaccepted !== true) return false;
  try {
    return i_readStatus(i_resolveItemDir(dataDir, itemId).dir).status === 'accepted';
  } catch {
    return false;
  }
}

// ---------- refine 互斥（.locks/refine.lock；无超时接管，异常走人工核对/释放） ----------

function f_refineLockPath(dataDir) {
  return path.join(dataDir, 'runtime', '.locks', 'refine.lock');
}



function f_readRefineLock(dataDir) {
  try {
    return JSON.parse(fs.readFileSync(f_refineLockPath(dataDir), 'utf8'));
  } catch {
    return null;
  }
}

function f_releaseRefineLockIf(dataDir, pred) {
  const lock = f_readRefineLock(dataDir);
  if (lock && pred(lock)) {
    try {
      fs.unlinkSync(f_refineLockPath(dataDir));
    } catch (error) {
      console.warn('完善锁文件清理失败（不阻断，后续加锁走陈旧锁判定）', error); // 并发下锁可能已被对方释放
    }
  }
}

// 私有（BUG-20261127-005）：按持有者释放条目认领锁。确认续跑只解除自己上一轮领取时发放的锁
// （owner = refine:<run.owner>）；锁已不存在（过期清理等）按已释放幂等返回，持有者不符
// （陈旧锁已被新领取接管）不删除，避免误删新运行的互斥保护。
function f_releaseRefineItemLockIf(dataDir, itemId, owner) {
  const lockPath = path.join(dataDir, 'runtime', '.locks', `${itemId}.lock`);
  let lock = null;
  try {
    lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  } catch {
    return false; // 锁不存在或读取失败：视为已释放（幂等）
  }
  if (!lock || lock.owner !== owner) return false;
  i_releaseLock(lockPath);
  return true;
}

// 供 codex 执行器尝试占用（busy 时由调用方决定等待/跳过）



// ---------- 领取与回执（zcode worker 入口） ----------

// 实时候选（REQ-20260913-003）：本轮执行不再冻结候选快照——每次盘点都实时读取当前已接受
// 未完善队列（需求优先、最旧优先）。返回生效候选 = 账本已登记候选（含显式 ids 队首种子与存量
// 账本，带基线/缺失原因快照）∪ 当前实时候选（物化为候选对象，基线为当前指纹的初始值——
// 领取时按当前文档重冻结，BUG-20260908-011 口径不变；排除其他未结束账本已登记条目，兼容存量数据）。
export function i_effectiveRefineCandidates(dataDir, batch) {
  const known = new Set((batch.candidates || []).map((c) => c.id));
  for (const other of i_unfinishedRefineBatches(dataDir)) {
    if (other.batchId !== batch.batchId) {
      for (const c of other.candidates || []) known.add(c.id);
    }
  }
  const fresh = i_refineCandidates(dataDir).filter((x) => !known.has(x.id));
  const materialized = fresh.map((x) => {
    let baseline = '';
    try { baseline = f_docsFingerprint(i_resolveItemDir(dataDir, x.id).dir); } catch { baseline = ''; } // 条目目录异常：基线留空，领取时再冻结
    return { id: x.id, type: x.type, title: x.title, reasons: [...x.reasons], baseline };
  });
  return [...(batch.candidates || []), ...materialized];
}

// 实时吸收落盘（REQ-20260908-020 沿革）：把实时候选物化进账本（领取核验 done 时要按账本候选的
// 基线比对「文档确有变更」）。调用点：next / check / summary / 回执收尾 / 释放 / 结算——展示层
// 摘要读取同样吸收，保证面板待处理队列实时（新接受的单立即可见、立即可领取）。
function f_absorbNewRefineCandidates(dataDir, batch) {
  const known = new Set(batch.candidates.map((c) => c.id));
  const fresh = i_effectiveRefineCandidates(dataDir, batch).filter((c) => !known.has(c.id));
  if (fresh.length) {
    batch.candidates.push(...fresh);
    f_saveRefineBatch(dataDir, batch);
  }
}

// BUG-20260908-010：把「终态后重新接受」的条目重新入队——移到候选队尾并按**当前文档**
// 重冻结基线、刷新缺失原因（上一轮 done 的修改不视为人工篡改；done 核验「文档确有变更」
// 口径不变，基线即重冻结时点指纹）。重排队只在每轮 next 扫描一次，同轮内一条目的再次领取
// 仅源于「终态回执之后重新接受」这一人工事件，不会无限重领。
function f_requeueReacceptedRefineItems(dataDir, batch) {
  const probe = f_refineBatchState(dataDir, batch);
  const requeue = batch.candidates.filter((c) => probe.reacceptable.has(c.id));
  if (!requeue.length) return;
  const fresh = new Map(i_refineCandidates(dataDir).map((x) => [x.id, x]));
  const requeued = new Set(requeue.map((c) => c.id));
  for (const cand of requeue) {
    const dir = i_resolveItemDir(dataDir, cand.id).dir;
    cand.baseline = f_docsFingerprint(dir);
    const f = fresh.get(cand.id);
    if (f) {
      cand.reasons = [...f.reasons];
      cand.title = f.title;
    }
  }
  batch.candidates = [...batch.candidates.filter((c) => !requeued.has(c.id)), ...requeue];
  f_saveRefineBatch(dataDir, batch);
}

export function i_nextRefineItem(dataDir, batchId, { owner = null } = {}) {
  owner = owner || i_actor();
  f_ensureRefine(dataDir);
  // REQ-20260922-004 锁语义迁移：zcode 领取不再持有全局 refine.lock（旧「领取占用、回执释放」
  // 单锁语义废弃——并行 ≤3 路无法共用单锁；codex 执行器仍以 refine.lock 表示执行占用）。
  // 领取的「读账本→吸收→盘点→选候选→落账」整段改由短临界区锁 refine-next.lock 串行化：
  // 多子代理 CLI 并发领取不丢更新；操作完成即释放（30s 过期仅兜底挂死临界区）。
  // 条目互斥（同一时间一条目单执行者）由锁内重读的 activeByItem 保证，不放宽。
  const nextLockPath = path.join(dataDir, 'runtime', '.locks', 'refine-next.lock');
  i_acquireLock(nextLockPath, REFINE_ID_LOCK_STALE_MS, { kind: 'refine-next', batchId, owner, at: f_nowIso() });
  try {
    const batch = i_getRefineBatch(dataDir, batchId);
    // 存量数据排队保护：存在更早的未结束完善账本时不得越过队首领取
    const prior = i_unfinishedRefineBatches(dataDir).find((b) => b.batchId !== batchId &&
      (String(b.createdAt || '').localeCompare(String(batch.createdAt || '')) < 0 ||
      (String(b.createdAt || '') === String(batch.createdAt || '') && b.batchId < batchId)));
    if (prior) {
      throw new i_AtbError(`完善任务 ${batchId} 排队中：前序任务 ${prior.batchId} 尚未结束，不得抢先领取`);
    }
    if (batch.abortRequested) {
      return { stop: 'aborted', counts: f_refineBatchState(dataDir, batch).counts, notice: '任务已终止：不再派发后续项' };
    }
    f_absorbNewRefineCandidates(dataDir, batch); // 实时队列：先吸收新接受的未完善条目再盘点
    f_requeueReacceptedRefineItems(dataDir, batch); // BUG-20260908-010：终态后重新接受的条目重排队尾并重冻结基线
    const state0 = f_refineBatchState(dataDir, batch);
    // REQ-20261129-001：「待人工确认分析」只挂起当前条目，不再拦住整个队列——等确认的条目
    // 不占并行槽位（见 f_refineBatchState），队列有余、在途不足时照常领取后面的条目；
    // 只在一条都领不到时才停下并如实说明还剩几项待确认（见下方收尾分支）。人工暂停照旧优先。
    if (batch.pauseRequested) {
      return { stop: 'paused', counts: state0.counts, notice: '已暂停后续领取' };
    }
    // REQ-20260922-004 并行领取：在途 < 上限时可领**不同**条目（同条目由 activeByItem 跳过防重复）；
    // 在途已达上限 → 明确提示等待回执（预期调度态，非报错中断——旧串行「当前执行未收尾」抛错移除）。
    if (state0.activeRuns.length >= i_REFINE_PARALLEL_LIMIT) {
      return {
        stop: 'busy',
        counts: state0.counts,
        notice: `在途已达 ${i_REFINE_PARALLEL_LIMIT}（${state0.activeRuns.map((r) => r.itemId).join('、')}）：等待任一子代理回执并核对（atb refine check）后补派`,
      };
    }
    for (const cand of batch.candidates) {
      // BUG-20260908-010：finalByItem 历史终态不排除「终态后重新接受（重排队）」的条目；
      // REQ-20260908-026：retryItems 标记的异常记录同样重新领取（新执行尝试）
      if (state0.finalByItem.has(cand.id) && !state0.reacceptable.has(cand.id) && !state0.retryItems.has(cand.id)) continue;
      // REQ-20261129-001：在途或等人工确认分析的条目都不可再领（等确认的条目确认后重排队首续跑）
      if (state0.busyByItem.has(cand.id)) continue;
      let st = null;
      let dir = null;
      try {
        dir = i_resolveItemDir(dataDir, cand.id).dir;
        st = i_readStatus(dir);
      } catch {
        f_skipRun(dataDir, batch, cand, '条目目录损坏，无法完善');
        continue;
      }
      if (st.status !== 'accepted') {
        f_skipRun(dataDir, batch, cand, `状态已变化（当前 ${st.status}），不再需要本批完善`);
        continue;
      }
      // 可写测试代码的分析在领取时就取得条目工作区，开发复用同一现场。
      const projectRoot = i_projectRootOfBoard(dataDir);
      let wtRecord = i_readWorktree(dataDir, cand.id);
      let worktreeDir = null;
      if (wtRecord && !i_worktreeView(dataDir, cand.id)?.valid) {
        f_skipRun(dataDir, batch, cand, '请先恢复原条目工作区，再重新领取分析');
        continue;
      }
      if (wtRecord || i_litenviEnabledFromManifest(projectRoot)) {
        const lockFile = path.join(dataDir, 'runtime', '.locks', `${cand.id}.lock`);
        try {
          i_acquireLock(lockFile, f_REFINE_ITEM_LOCK_STALE_MS, { owner: `refine:${owner}`, at: f_nowIso() });
        } catch {
          f_skipRun(dataDir, batch, cand, '该条目的认领锁被其他会话持有，暂不能分析');
          continue;
        }
        try {
          // BUG-20261129-004：创建（或同步）条目工作区之前，先把看板目录条目目录里有差异的登记稿
          // 以「doc: 标题 单号」提交到来源分支（只收条目目录内文件、不 push、无差异不提交）——
          // 工作区以登记稿为起点，分析稿是登记稿之后的正常改写，开发收口合回不再因两边各改
          // 模板的同一段而冲突。提交失败按创建工作区失败同口径处理：本次领取不出队，条目保持已接受。
          i_commitItemDocumentsForPlan({ projectRoot, itemId: cand.id, itemDir: dir, title: st.title });
          wtRecord ||= i_ensureWorktreeForClaim({ dataDir, projectRoot, itemId: cand.id });
          if (wtRecord) worktreeDir = i_worktreeItemDirOf(projectRoot, wtRecord.path, dir);
          else i_releaseLock(lockFile); // 非 Git 项目沿用原分析流程。
        } catch (e) {
          i_releaseLock(lockFile);
          f_skipRun(dataDir, batch, cand, `创建分析工作区失败：${e.message}`);
          continue;
        }
      }
      // BUG-20260908-011：文档指纹基线改在领取时冻结（派发该项、写运行前）——创建/吸收到领取
      // 之间的人工编辑（补充背景）不再作为出局门槛；done 回执「文档确有变更」核验沿用
      // cand.baseline，即以领取时点为准：领取后无论子代理还是人工再编辑都算「领取后变更」，
      // 领取后未做任何修改仍拒绝记完成（「基线一致不能记完成」语义不变）。
      cand.baseline = f_docsFingerprint(worktreeDir || dir);
      // REQ-20261125-004 SPEC-05：领取时记下用例文档里已有的引用块原文（续接沿用上一轮清单），
      // 供 done 回执区分「领取时已有的登记」（不再要求红灯）与「本轮新登记」（照旧核验红灯）。
      const existingCaseRefs = f_existingCaseRefsForClaim(dataDir, worktreeDir || dir, cand.id);
      // BUG-20260908-013：领取落账继承批次执行 Agent（batch.agent 缺省回退 batch.mode，兼容旧批次），
      // 与 skipRun()/newCodexRefineRun() 口径一致，codex 批次不得误标 zcode
      // BUG-20261125-001：同时冻结领取时的工作区基线（与开发认领快照同构）——done 回执的系统收纳
      // 据此判断哪些测试与装配是本轮分析产出；读取失败不阻断领取（done 时如实回报未自动提交）。
      let reserveSnapshot = null;
      try { reserveSnapshot = i_workingTreeSnapshot(wtRecord?.path || i_projectRootOfBoard(dataDir)); } catch { reserveSnapshot = null; }
      const run = f_newRefineRun(dataDir, {
        batchId: batch.batchId,
        item: { id: cand.id, title: st.title },
        owner,
        mode: batch.agent || batch.mode,
        phase: 'reserved',
        snapshot: reserveSnapshot,
      });
      run.existingCaseRefs = existingCaseRefs; // REQ-20261125-004 SPEC-05：领取时已有的引用块原文清单
      // REQ-20261201-001 SPEC-06：领取时点切换——领取后的运行在上报时按提交版本核验规格映射；
      // 本功能启用前领取的在途运行没有该标记，沿用原回执规则直至该轮结束（同一轮重报仍是旧规则），
      // 启用后重新领取的条目在新一轮应用映射核验。
      run.specMapping = { version: 1 };
      f_saveRefineRun(dataDir, run);
      if (worktreeDir) {
        run.worktree = { path: wtRecord.path, state: wtRecord.state || 'parked' };
        f_saveRefineRun(dataDir, run);
      }
      // REQ-20260922-004：多在途账本——activeRunIds 追加（存量字段缺失回退 currentRunId 单值），
      // currentRunId 指向最新领取（兼容字段：check.current / 全局简报单条展示）
      batch.activeRunIds = [...f_activeIdsOfBatch(batch), run.runId];
      batch.currentRunId = run.runId;
      batch.status = 'running';
      if (batch.retryItems && batch.retryItems[cand.id]) {
        delete batch.retryItems[cand.id]; // REQ-20260908-026：重试领取成功，清除标记（随下方落盘）
        if (!Object.keys(batch.retryItems).length) delete batch.retryItems;
      }
      f_saveRefineBatch(dataDir, batch);
      // REQ-20260908-020：领取成功置「完善中」（执行账本索引，徽标随轮询可见）
      i_setRefineItemState(dataDir, cand.id, 'refining', { runId: run.runId });
      // REQ-20260914-001：上一轮「待人工确认分析」已确认续跑的条目，把人工答案随领取回传
      // 当前分析任务继续未完成步骤（confirmed 记录保留，done 收尾时闭环）。
      const priorConfirm = confirmRecordOf(dataDir, cand.id);
      const continuation = priorConfirm && priorConfirm.kind === 'analyze' && priorConfirm.state === 'confirmed'
        ? {
          round: priorConfirm.round || 1,
          background: priorConfirm.background || null,
          reason: priorConfirm.reason || null,
          questions: (priorConfirm.questions || []).map((q) => ({
            id: q.id, text: q.text, answer: q.answer || null, note: q.note || null,
          })),
        }
        : null;
      const testingInstructions = batch.testingInstructions;
      return {
        runId: run.runId,
        batchId: batch.batchId,
        itemId: cand.id,
        type: cand.type,
        title: st.title,
        reasons: cand.reasons,
        itemDir: worktreeDir || dir,
        docs: i_orderedDocs(worktreeDir || dir),
        ...(worktreeDir ? { worktree: { path: wtRecord.path, state: wtRecord.state || 'parked' } } : {}),
        owner,
        ...(testingInstructions ? { testingInstructions } : {}),
        ...(continuation ? { continuation } : {}),
      };
    }
    // 无可领取：在途未清零时不收尾落账（等待回执后核对），在途清零才收尾并释放互斥
    const state = f_refineBatchState(dataDir, batch);
    if (state.nextable > 0) {
      // 防御：盘点显示还有可领条目，但本轮一条都没领到——不派空 worker，也不就地收尾
      return { stop: 'blocked', counts: state.counts };
    }
    // REQ-20261129-001：还有条目在等人工确认分析——停止领取并同 check 报同一句提示；批次不收尾
    //（确认后续跑），也不给「队列已取空 / 处理完毕」的误导
    if (state.heldConfirms.length) {
      return {
        stop: 'confirm',
        counts: state.counts,
        notice: f_waitingAnalysisNotice(state.heldConfirms),
        waiting: state.heldConfirms.slice(0, 20).map((c) => c.itemId), // CLI 文本输出逐项指名
      };
    }
    if (state.activeRuns.length > 0) {
      return {
        stop: 'finished',
        counts: state.counts,
        notice: `队列已取空：在途 ${state.activeRuns.length} 项执行中，等待子代理回执后核对（atb refine check）`,
      };
    }
    batch.currentRunId = null;
    delete batch.activeRunIds;
    batch.status = 'finished';
    f_saveRefineBatch(dataDir, batch);
    // REQ-20260922-004：zcode 不再占用 refine.lock，收尾只清非 codex 遗留锁（kind 过滤），
    // 不得误删 codex 执行器占用的执行锁（tryAcquireRefineLock 持有）
    f_releaseRefineLockIf(dataDir, (l) => l.kind !== 'codex-refine');
    return {
      stop: state.counts.remaining > 0 ? 'blocked' : 'finished',
      counts: state.counts,
    };
  } finally {
    i_releaseLock(nextLockPath);
  }
}

// ---------- REQ-20260914-001 分析挂起：声明（worker）/ 确认续跑（人工后回传） ----------

// worker 声明分析挂起（atb refine hold <RUN-ID>）：当前运行遇到必须人工确认的问题
// （需求歧义/方案选择/信息缺失）时调用——记录问题、背景、备选方案及影响，进入
// 「挂起：待人工确认分析」。REQ-20261129-001 起只挂起当前条目：不给批次打暂停标志、
// 不改变批次状态，队列继续领取后面的条目（等确认的条目不占并行槽位、不可再领取，
// 见 f_refineBatchState）；工作区与认领锁在等待期间保留（BUG-20261127-005）。
// 不得用文档已生成/部分分析完成代替人工确认：done 回执在有活动挂起时被拒（见 finishRefineRun）。
export function i_declareRefineHold(dataDir, runId, { reason = '', background = '', questions = [], by = null } = {}) {
  const run = f_getRefineRun(dataDir, runId);
  if (f_FINAL_REFINE_PHASES.has(run.phase)) {
    throw new i_AtbError(`运行 ${runId} 已收尾（${run.phase}）：不能声明挂起，请核对后换单或重建任务`);
  }
  // REQ-20260922-004：并行下任一在途运行可声明挂起（旧口径要求 = currentRunId 单值已移除；
  // 终态校验在前，声明只影响自身条目，其他在途不受影响）
  const batch = i_getRefineBatch(dataDir, run.batchId);
  const { dir } = i_resolveItemDir(dataDir, run.itemId);
  const st = i_readStatus(dir);
  if (st.status !== 'accepted' && st.status !== 'planned') {
    throw new i_AtbError(`${run.itemId} 当前状态 ${st.status}，不属于分析阶段（accepted），不能声明分析挂起`);
  }
  const rec = i_declareAnalysisConfirm(dataDir, {
    itemId: run.itemId,
    runId,
    batchId: batch.batchId,
    reason,
    background,
    questions,
    by: by || run.owner,
  });
  return {
    ok: true,
    runId,
    itemId: run.itemId,
    round: rec.round,
    total: rec.questions.length,
    unansweredRequired: rec.questions.filter((q) => q.required !== false && !(q.answer || '').trim()).length,
    // BUG-20261129-005：本轮逐字相同的问题里沿用上一轮已确认答案的题数
    carried: rec.carriedCount || 0,
    notice: '已挂起该条目待人工确认分析，队列继续领取后面的条目：worker 结束本轮即可（不写 done）；人工在看板作答并确认后答案将随续跑回传',
  };
}

// 人工确认后的续跑（confirmAnalysisContinue 成功后由服务端调用）：当前运行落 interrupted
// （注明人工已确认），条目重排队首并标记 retryItems，按当前文档重冻结基线
// ——下一次 refine next 优先领取该条目并携带人工答案（continuation）继续未完成步骤。
// REQ-20261129-001：不再改写批次的人工暂停标志——等待期间人工点了「暂停后续领取」的，
// 确认后批次仍保持暂停，直到人工恢复领取。
// 幂等：重复调用不产生重复启动（run 已 interrupted 直接返回）。
export function i_resumeAfterAnalysisConfirm(dataDir, runId) {
  const run = f_getRefineRun(dataDir, runId);
  const batch = i_getRefineBatch(dataDir, run.batchId);
  if (run.phase === 'interrupted' && batch.retryItems && batch.retryItems[run.itemId] === runId) {
    return { ok: true, idempotent: true, runId, itemId: run.itemId, batchId: batch.batchId };
  }
  if (f_FINAL_REFINE_PHASES.has(run.phase)) {
    throw new i_AtbError(`运行 ${runId} 已收尾（${run.phase}）：不能按确认续跑，请核对当前执行`);
  }
  // REQ-20260922-004：并行下按运行自身判定（旧「= currentRunId」单值检查已移除；终态校验在前）
  run.phase = 'interrupted';
  run.reason = '人工确认分析：答案已回传，重排队首续跑';
  run.finishedAt = f_nowIso();
  f_saveRefineRun(dataDir, run);
  i_setRefineItemState(dataDir, run.itemId, 'unrefined', { runId });
  const cand = batch.candidates.find((c) => c.id === run.itemId);
  const { dir } = i_resolveItemDir(dataDir, run.itemId);
  if (cand) {
    batch.candidates = [cand, ...batch.candidates.filter((c) => c.id !== run.itemId)];
    cand.baseline = f_docsFingerprint(dir); // 按当前文档重冻结（声明后未再编辑才走到这里）
    const fresh = i_refineCandidates(dataDir).find((x) => x.id === run.itemId);
    if (fresh) {
      cand.reasons = [...fresh.reasons];
      cand.title = fresh.title;
    }
  }
  batch.retryItems = { ...(batch.retryItems || {}), [run.itemId]: runId };
  f_removeActiveRunId(batch, runId); // REQ-20260922-004：仅移除自身（其余在途不受影响）
  batch.status = f_refineStatusAfter(batch, f_refineBatchState(dataDir, batch)); // 人工暂停标志不动，见函数头说明
  f_saveRefineBatch(dataDir, batch);
  // BUG-20261127-005：确认续跑时随之释放本条目的分析认领锁（REQ-20261125-005 领取时发放，
  // 原先只在回执/释放/终止路径释放——续跑路径漏了，锁留存到过期或人工清锁，续跑领取被自己
  // 上一轮的锁挡住）。只释放仍归本轮运行持有者的锁；工作区现场保持原状（active），供下一次
  // refine next 复用并由新运行重新持有锁。等待人工确认期间锁照旧占用（本函数仅在确认后调用）。
  f_releaseRefineItemLockIf(dataDir, run.itemId, `refine:${run.owner}`);
  f_releaseRefineLockIf(dataDir, (l) => l.runId === runId || l.owner === run.owner);
  return { ok: true, runId, itemId: run.itemId, batchId: batch.batchId };
}

// 出局落账（不占 currentRun；直接写终态 run 供记录展示）
function f_skipRun(dataDir, batch, cand, reason) {  const run = f_newRefineRun(dataDir, {
    batchId: batch.batchId,
    item: { id: cand.id, title: cand.title },
    owner: 'refine',
    mode: batch.mode,
    phase: 'reserved',
  });
  run.phase = 'skipped';
  run.reason = String(reason).slice(0, f_REASON_MAX_CHARS);
  run.finishedAt = f_nowIso();
  f_saveRefineRun(dataDir, run);
  return run;
}

// REQ-20260908-014：运行标题——优先领取时快照 run.itemTitle，历史运行缺失时回退实时读条目；
// 条目已被删除等读取失败返回 null（单号仍可追溯，标题缺失不报错）
function f_titleOfRun(dataDir, run) {
  if (run && run.itemTitle != null) return run.itemTitle;
  try {
    return i_readStatus(i_resolveItemDir(dataDir, run.itemId).dir).title ?? null;
  } catch {
    return null;
  }
}

// REQ-20260909-010：完善完成后自动转入计划（配置默认关闭，见 task-settings.mjs refine 分区）。
// 仅由回执处理逻辑内部调用（zcode 路径 finishRefineRun / codex 路径 server settle），是系统行为
// 而非 Agent 命令：不经 CLI status、不写拦截面，Agent 纪律与 state-guard 拦截规则不变。
// 不抛错，返回统一形态：{ transitioned: true } | { transitioned: false, reason, error? }。
// reason：not-enabled（未开启，默认）/ not-accepted:<status>（条目非已接受——如人工已提前移入计划，
// 不重复流转）/ settings-read-failed / status-read-failed（前置读取失败）/ transition-failed（流转异常）。


// 流转结果的可读文案（CLI 输出行 / 面板记录标注共用口径；浏览器端 app.js 另持等价映射）
export function i_autoPlanResultText(i_plan) {
  if (!i_plan) return '';
  if (i_plan.reason === 'no-red-tests') return '未自动转入计划，待人工核对（本单声明没有红灯用例）';
  if (i_plan.transitioned) return '已自动转入计划（planned）';
  const reason = String(i_plan.reason || '');
  if (reason.startsWith('not-accepted:')) {
    const st = reason.slice('not-accepted:'.length);
    return st === 'planned'
      ? '未自动转入计划（条目当前为 planned）：无需自动转入'
      : `未自动转入计划（条目当前为 ${st}）`;
  }
  const label = {
    'not-enabled': '未开启自动转入计划',
    'settings-read-failed': '设置读取失败',
    'status-read-failed': '条目状态读取失败',
    'transition-failed': '流转执行失败',
  }[reason] || reason || '未知原因';
  return `自动转入计划失败（${label}${i_plan.error ? `：${i_plan.error}` : ''}）：请人工移入计划`;
}

// BUG-20261125-001：done 回执里分析产出「未自动提交」的可读文案。回执只带短原因代码
// （i_commitRefineOutputs 的 reason，控回执体积），CLI 输出按代码展开成完整说明。
export function i_refineCommitResultText(commit) {
  const text = {
    'no-baseline': '缺少领取时的工作区基线（非 git 项目，或领取发生在本功能上线前），分析产出未自动提交',
    'nothing-to-commit': '本单分析产出无待提交差异',
  }[(commit && commit.reason) || ''] || (commit && commit.reason) || '未知原因';
  return `分析产出未自动提交：${text}`;
}

// 私有：规格映射核验不通过时的统一退回（REQ-20261201-001 SPEC-03/04）：逐条列出不一致的
// 编号与原因，指明以提交版 README 为准修订用例文档后用原 RUN-ID 重报。抛错即退回——运行
// 不记完成（同轮可原 RUN-ID 重报），本次提交按 SPEC-04 保留，由调用方保证抛错前已完成提交。
function f_rejectSpecMapping(problems, place) {
  throw new i_AtbError(
    `规格映射核验未通过（REQ-20261201-001 SPEC-03，${place}）：${problems.join('；')}。` +
    '请以提交版 README 的规格清单为准修订用例文档——逐项列出同编号条目与完整规格文字，每项至少一个 code-ref-js 用例引用；' +
    '修好后用原 RUN-ID 重新执行 refine done，ATB 从新提交复核',
  );
}

// 私有：带独立工作区条目的分析上报收纳（REQ-20261201-001 SPEC-03/04）：先把本轮条目文档
// 提交到条目分支（工作区自己的分支，不向看板目录、不向来源分支提交），再从这笔提交的版本
// 读取 README 与用例文档核对规格映射；映射不一致抛错退回——提交保留在条目分支、来源分支
// 不动，修正后原 RUN-ID 重报，ATB 从新提交复核。本轮登记的测试与装配文件仍留在工作区，
// 沿用原口径随开发收口合回。无差异（如退回重报但文档未再改动）时按条目分支头的提交版本核对。
async function f_commitWorktreeAnalysisRound({ run, wtRun, dir }) {
  const landed = await i_commitAnalysisDocumentsToWorkBranch({
    worktreePath: wtRun.path,
    itemDir: dir,
    itemId: run.itemId,
    title: run.itemTitle,
  });
  const rev = landed.status === 'committed' ? landed.commits.doc.hash : 'HEAD';
  const docs = i_readAnalysisDocumentsAt({ root: wtRun.path, itemDir: dir, rev });
  const verdict = i_verifySpecMapping({ readme: docs.readme, cases: docs.cases });
  if (!verdict.ok) {
    const place = landed.status === 'committed'
      ? `条目分支提交 ${String(landed.commits.doc.hash).slice(0, 7)}`
      : '条目分支头提交';
    f_rejectSpecMapping(verdict.problems, place);
  }
  return landed;
}

// 私有：不带工作区条目的分析上报映射核验（REQ-20261201-001 SPEC-03/04）：分析产出已由
// i_commitRefineOutputs 提交入库，从 doc 组提交（无差异时为分支头）的版本读取两份文档核对
// 规格映射；不一致抛错退回，运行不记完成，已入库的提交保留（重报只补新差异）。非 git 项目
// 没有提交版本可读，跳过映射核验。
function f_verifyBoardSpecMapping({ dataDir, run, dir, commit }) {
  if (commit.status !== 'committed' && commit.reason !== 'nothing-to-commit') return;
  const rev = commit.commits.doc ? commit.commits.doc.hash : 'HEAD';
  const docs = i_readAnalysisDocumentsAt({ root: i_projectRootOfBoard(dataDir), itemDir: dir, rev });
  const verdict = i_verifySpecMapping({ readme: docs.readme, cases: docs.cases });
  if (!verdict.ok) {
    const place = commit.commits.doc ? `提交 ${String(commit.commits.doc.hash).slice(0, 7)}` : '分支头提交';
    f_rejectSpecMapping(verdict.problems, place);
  }
}

export async function i_finishRefineRun(dataDir, runId, { result, summary = '', reason = '', noRedTests = false } = {}) {
  const run = f_getRefineRun(dataDir, runId);
  const batch = i_getRefineBatch(dataDir, run.batchId);
  const phaseBeforeDone = run.phase; // BUG-20261129-004：自动转入计划的提交失败时运行退回这个阶段，便于原 RUN-ID 重试
  // BUG-20261128-004：确认续跑交接形态的 interrupted（batch.retryItems 指向本运行）不是真正
  // 收尾——续跑一直没被领取、条目已被人工直接排期时，原运行仍可补记失败回执（受理但不改写
  // 已随进入已计划闭环的确认记录）；其余终态照旧拒绝重复回执。
  const continuationHandoff = run.phase === 'interrupted'
    && Boolean(batch.retryItems) && batch.retryItems[run.itemId] === runId;
  if (f_FINAL_REFINE_PHASES.has(run.phase) && !continuationHandoff) {
    throw new i_AtbError(`运行 ${runId} 已收尾（${run.phase}），同一运行不得重复回执`);
  }
  const cand = batch.candidates.find((c) => c.id === run.itemId);
  let receipt;
  if (result === 'done') {
    summary = String(summary || '').trim();
    if (!summary) throw new i_AtbError('done 回执必须携带 summary（补全要点，≤200 字）');
    if ([...summary].length > f_REASON_MAX_CHARS) {
      throw new i_AtbError(`summary 超过 ${f_REASON_MAX_CHARS} 字，请精简（完整内容写进条目文档）`);
    }
    let { dir, type: itemType } = i_resolveItemDir(dataDir, run.itemId);
    // REQ-20261125-005：带工作区的条目，done 的全部核验（基线比对、UI 三查、lint 与红灯）
    // 都按工作区里的条目目录口径（分析产出写在工作区，看板目录保持原样）。
    if (run.worktree) {
      const workspace = i_worktreeView(dataDir, run.itemId);
      if (!workspace?.valid || workspace.path !== run.worktree.path) {
        throw new i_AtbError('请恢复原条目工作区，再重试分析回执');
      }
      dir = i_worktreeItemDirOf(i_projectRootOfBoard(dataDir), run.worktree.path, dir);
    }
    const st = i_readStatus(i_resolveItemDir(dataDir, run.itemId).dir);
    // REQ-20260914-001 C15：有待人工确认的分析问题时不得记完成——文档已生成/部分分析
    // 完成不构成完成依据，必须先由人工作答确认（confirmed）后方可 done。
    const waitingConfirm = confirmRecordOf(dataDir, run.itemId);
    if (waitingConfirm && waitingConfirm.kind === 'analyze' && waitingConfirm.state === 'waiting') {
      const missing = (waitingConfirm.questions || [])
        .filter((q) => q.required !== false && !(q.answer || '').trim()).length;
      throw new i_AtbError(
        `${run.itemId} 待人工确认分析（第 ${waitingConfirm.round} 轮，${missing} 项必答未答）：` +
        '不得以文档生成或部分分析完成代替人工确认；请人工在看板作答并「确认并继续」后续跑，'
        + '或改用 refine fail 登记原因'
      );
    }
    // REQ-20260909-010：done 核验允许 accepted | planned——人工提前移入计划（planned）时完善结果
    // 仍有效：done 成功记账、跳过自动流转（回执说明原因）；其余状态维持拒绝（人工核对，改用 refine fail）。
    if (st.status !== 'accepted' && st.status !== 'planned') {
      throw new i_AtbError(`条目已离开已接受状态（当前 ${st.status}）：完善结果请人工核对，改用 refine fail 登记原因`);
    }
    // REQ-20260908-025：按基线自带版本口径重算比对（cand 缺失仍按「一致」拒绝，语义不变）
    if (cand ? f_docsUnchangedSince(dir, cand.baseline) : true) {
      throw new i_AtbError('文档内容与冻结基线一致：未检测到补全变更，不能记完成');
    }
    // BUG-20260910-011：done 完整性门槛（UI 演示三查）——「已完善」标记与 analyzeItemDocs 的完整性
    // 判定必须一致：涉及 UI 的条目缺界面展示节 / 演示文件 / 链接时拒绝回执，防再现「完善成功记账但
    // 演示缺失」（长跑旧口径批次下的实际形态，003~007 即此成因）。补齐后重试即可；确无法补演示用
    // refine fail 登记原因留痕。门槛范围与探测口径见 uiDemoGateReasons / uiProbeOf 注释（design.md 定案 1）。
    const uiGateReasons = f_uiDemoGateReasons(dir, itemType);
    if (uiGateReasons.length) {
      throw new i_AtbError(
        `完善完整性核验未通过（UI 演示三查）：${uiGateReasons.join('、')}` +
        '——请补齐界面展示节（正文链接 ./ui-demo.html）并在条目目录创建 ui-demo.html 可交互演示后重试，' +
        '或改用 refine fail 登记原因',
      );
    }
    // REQ-20261125-005：带工作区的条目，核验（引用解析、lint、红灯）都在工作区里进行；
    // 工作区的 node_modules 链接到看板目录那份，模块解析与 ESLint 可用。
    const wtRun = run.worktree || null;
    const verifyRoot = wtRun ? wtRun.path : i_projectRootOfBoard(dataDir);
    const declaration = await i_verifyRefineTests({
      root: verifyRoot,
      itemDir: dir,
      noRedTests,
      reason,
      // REQ-20261125-004 SPEC-05：领取时已有的引用块（原文一致）不再要求红灯、不执行、不 lint
      existingRefs: Array.isArray(run.existingCaseRefs) ? run.existingCaseRefs : [],
    });
    // 私有流程：异步核验 / 系统提交期间若运行已结束或条目被人工移走，不得用旧快照覆盖新状态——
    // 核验后与系统提交的每个等待点之后都要复核（BUG-20261125-001：提交在途时被释放的运行，
    // 迟到结果不得复活为完成）。
    const stillOpen = () => {
      if (f_FINAL_REFINE_PHASES.has(f_getRefineRun(dataDir, runId).phase)) throw new i_AtbError(`运行 ${runId} 已收尾，不得重复回执`);
      // 状态永远读看板目录的 status（工作区里没有 runtime）——dir 可能已覆写为工作区条目目录
      const latest = i_readStatus(i_resolveItemDir(dataDir, run.itemId).dir).status;
      if (!['accepted', 'planned'].includes(latest)) throw new i_AtbError(`条目状态已变为 ${latest}，不能完成完善`);
    };
    stillOpen();
    // BUG-20261125-001：核验通过后先由系统收纳本单分析产出（条目文档 doc 组、登记引用的测试及
    // 可达装配 test 组），提交完成才记完善成功与自动计划。归属冲突 / Git 失败在此抛错——运行保持
    // 未收尾、条目保持原状；人工处理后用原 RUN-ID 重试，已入库的组不重复提交。
    const commit = wtRun
      ? (run.specMapping
        ? await f_commitWorktreeAnalysisRound({ run, wtRun, dir })
        : {
          // REQ-20261201-001 SPEC-06：本功能启用前领取的在途运行沿用原回执规则——分析产出留在工作区
          status: 'skipped',
          commits: {},
          leftOver: [],
          reason: 'worktree-deferred',
          reasonText: '带工作区的条目：分析产出留在工作区，待开发收口合回来源分支时一并提交（不向看板目录提交）',
        })
      : await i_commitRefineOutputs({
        dataDir,
        projectRoot: i_projectRootOfBoard(dataDir),
        itemId: run.itemId,
        itemDir: dir,
        snapshot: run.treeSnapshot,
        guard: stillOpen,
      });
    // REQ-20261201-001 SPEC-03/04：不带工作区的运行在系统提交后按提交版文档核对规格映射
    //（带工作区的运行已在条目分支提交后核对过）；非 git 项目没有提交版本，跳过。
    if (!wtRun && run.specMapping) f_verifyBoardSpecMapping({ dataDir, run, dir, commit });
    Object.assign(run, declaration);
    run.phase = 'done';
    run.summary = summary;
    run.analysisCommit = {
      status: commit.status,
      commits: commit.commits,
      leftOver: commit.leftOver,
      ...(commit.reason ? { reason: commit.reasonText } : {}),
    };
    receipt = {
      version: 1,
      batchId: run.batchId,
      runId,
      itemId: run.itemId,
      title: f_titleOfRun(dataDir, run),
      result: 'done',
      summary,
      ...(run.noRedTests ? { noRedTests: true, reason: run.reason } : {}),
      // 提交结果只带短 hash 与原因代码：回执有 2KiB 上限，完整清单在运行账本 analysisCommit
      commit: {
        status: commit.status,
        ...Object.fromEntries(Object.entries(commit.commits).map(([group, landed]) => [group, String(landed.hash).slice(0, 7)])),
        ...(commit.leftOver.length ? { leftOver: commit.leftOver.length } : {}),
        ...(commit.reason ? { reason: commit.reason } : {}),
      },
    };
  } else if (result === 'failed') {
    reason = String(reason || '').trim();
    if (!reason) throw new i_AtbError('failed 回执必须携带简短 reason（≤200 字）');
    if ([...reason].length > f_REASON_MAX_CHARS) {
      throw new i_AtbError(`reason 超过 ${f_REASON_MAX_CHARS} 字：完整错误请写入运行目录文件，回执只留短摘要`);
    }
    run.phase = 'failed';
    run.reason = reason;
    receipt = { version: 1, batchId: run.batchId, runId, itemId: run.itemId, title: f_titleOfRun(dataDir, run), result: 'failed', reason };
  } else {
    throw new i_AtbError(`result 必须是 done | failed，得到：${result}`);
  }
  run.finishedAt = f_nowIso();
  f_saveRefineRun(dataDir, run);

  // REQ-20260908-020：done 核验通过置「已完善」；fail 回置「未完善」（可被下一轮重新领取）。
  // REQ-20261125-005：交回分析的工作区条目 fail 时按「可重新领取」标记（不带 runId，
  // reacceptedForRerun 识别）——人工或下一轮 refine next 可立即重新分析。
  if (result !== 'done' && run.worktree && run.worktree.path) {
    i_setRefineItemState(dataDir, run.itemId, 'unrefined', { reaccepted: true });
  } else {
    i_setRefineItemState(dataDir, run.itemId, result === 'done' ? 'refined' : 'unrefined', { runId });
  }

  // REQ-20260914-001：分析确认续跑后完成收尾——confirmed 记录随完成闭环（closed-done）。
  if (result === 'done') {
    i_closeAnalysisConfirm(dataDir, run.itemId, { by: 'system' });
  }

  // REQ-20260909-010：完善完成后自动转入计划（默认关闭）。done 终态与完善账本先落（完成事实不丢），
  // 流转由回执处理内部系统执行（非 Agent 命令，Agent 纪律与 state-guard 拦截不变）；任何异常都不
  // 阻断回执——结果随运行账本落盘（面板记录标注数据源）并并入回执 JSON。
  // 例外（BUG-20261129-004）：自动转入计划前的条目文档提交失败时，回执必须以失败退出并保持
  // 运行未收尾（回到 done 之前的阶段、条目账本回到完善中），人工修正后用原 RUN-ID 重试只补
  // 「提交 → 转入计划」这一步，不要求重跑分析。
  if (result === 'done') {
    let i_plan;
    try {
      i_plan = run.noRedTests ? { transitioned: false, reason: 'no-red-tests' } : f_autoPlanRefinedItem(dataDir, run.itemId, runId);
    } catch (error) {
      run.phase = phaseBeforeDone;
      delete run.finishedAt;
      delete run.summary;
      delete run.analysisCommit;
      f_saveRefineRun(dataDir, run);
      i_setRefineItemState(dataDir, run.itemId, 'refining', { runId });
      throw error;
    }
    run.autoPlan = i_plan;
    f_saveRefineRun(dataDir, run);
    receipt.autoPlan = i_plan;
  }

  // REQ-20261125-005：重新分析领取时系统发放的认领锁随回执释放（done / fail 同口径）
  f_closeRefineWorkspace(dataDir, run, result === 'done' ? '分析完成，等待开发复用' : '分析未完成，保留现场');
  f_removeActiveRunId(batch, runId); // REQ-20260922-004：仅结算自身（currentRunId 等值时重指向剩余最新在途，其余在途不受影响）
  f_absorbNewRefineCandidates(dataDir, batch); // BUG-20260908-010：收尾判定前实时吸收，运行中新接受的单不得漏
  batch.status = f_refineStatusAfter(batch, f_refineBatchState(dataDir, batch));
  f_saveRefineBatch(dataDir, batch);
  f_releaseRefineLockIf(dataDir, (l) => l.runId === runId || l.owner === run.owner);

  const bytes = Buffer.byteLength(JSON.stringify(receipt), 'utf8');
  if (bytes > f_RECEIPT_MAX_BYTES) {
    throw new i_AtbError(`回执超过 ${f_RECEIPT_MAX_BYTES} 字节（${bytes}）：请缩短 summary/reason`);
  }
  return { ok: true, receipt };
}

// 私有：首次分析创建的工作区停放后供开发或分析续用，释放该轮写入锁。
function f_closeRefineWorkspace(dataDir, run, reason) {
  if (!run.worktree?.path) return;
  try {
    if (run.worktree.state === 'active') {
      const parked = i_parkWorktree({ dataDir, projectRoot: i_projectRootOfBoard(dataDir), itemId: run.itemId, reason });
      if (!parked.ok) console.warn(`分析工作区未能停放，现场仍保留：${parked.error}`);
    }
  } catch (e) {
    console.warn(`记录分析工作区停放失败：${e.message}`);
  } finally {
    i_releaseLock(path.join(dataDir, 'runtime', '.locks', `${run.itemId}.lock`));
  }
}

// 释放未回执的预留（认领冲突换单等）：interrupted 终态 + 释放互斥
export function i_releaseRefineRun(dataDir, runId, { reason = '' } = {}) {
  const run = f_getRefineRun(dataDir, runId);
  if (f_FINAL_REFINE_PHASES.has(run.phase)) {
    throw new i_AtbError(`运行 ${runId} 已收尾（${run.phase}），无需释放`);
  }
  run.phase = 'interrupted';
  run.reason = String(reason || '预留释放').slice(0, f_REASON_MAX_CHARS);
  run.finishedAt = f_nowIso();
  f_saveRefineRun(dataDir, run);
  // REQ-20261125-005：释放重新分析时同步释放系统发放的认领锁；工作区保持停放（SPEC-06 异常）。
  // 交回分析的条目按「可重新领取」标记（不带 runId），下一次 refine next 能立即重新领到。
  const wtReleased = run.worktree && run.worktree.path;
  if (wtReleased) {
    f_closeRefineWorkspace(dataDir, run, '分析运行已释放，保留现场');
    i_setRefineItemState(dataDir, run.itemId, 'unrefined', { reaccepted: true });
  } else {
    i_setRefineItemState(dataDir, run.itemId, 'unrefined', { runId }); // REQ-20260908-020：释放回置未完善
  }
  const batch = i_getRefineBatch(dataDir, run.batchId);
  f_removeActiveRunId(batch, runId); // REQ-20260922-004：仅释放自身，其余在途不受影响
  f_absorbNewRefineCandidates(dataDir, batch); // BUG-20260908-010：收尾判定前实时吸收
  batch.status = f_refineStatusAfter(batch, f_refineBatchState(dataDir, batch));
  f_saveRefineBatch(dataDir, batch);
  f_releaseRefineLockIf(dataDir, (l) => l.runId === runId || l.owner === run.owner);
  return { ok: true, runId, itemId: run.itemId };
}

// REQ-20260908-020 终止完善任务（人工，二次确认后调用）：
// - 停止派发后续项（abortRequested，next 一律 stop=aborted）；
// - 在途运行（含排队）落 interrupted 并注明人工终止，对应条目回置「未完善」；
// - 剩余未领取项落 skipped 出局账；refine 互斥全部释放；批次转 finished + aborted 终止态。
// 在途子代理运行在主调度会话内，看板无法直接停止——notice 提示到对应会话人工停止。
export function i_abortRefineBatch(dataDir, batchId) {
  const batch = i_getRefineBatch(dataDir, batchId);
  if (batch.abortRequested) {
    return { ok: true, batchId, aborted: true, counts: f_refineBatchState(dataDir, batch).counts, notice: '任务已终止（幂等返回）' };
  }
  const state = f_refineBatchState(dataDir, batch);
  for (const r of state.runs) {
    if (f_FINAL_REFINE_PHASES.has(r.phase)) continue;
    r.phase = 'interrupted';
    r.reason = '人工终止任务';
    r.finishedAt = f_nowIso();
    f_saveRefineRun(dataDir, r);
    f_closeRefineWorkspace(dataDir, r, '分析任务已终止，保留现场');
    i_setRefineItemState(dataDir, r.itemId, 'unrefined', r.worktree?.path ? { reaccepted: true } : { runId: r.runId });
  }
  const handled = new Set([...state.finalByItem.keys(), ...state.activeByItem.keys()]);
  // REQ-20260913-003：剩余项按实时口径出局（建轮不冻结——账本 candidates 可能为空，
  // 实时候选同样需要落 skipped 出局账，终止后计数才归零）
  for (const cand of i_effectiveRefineCandidates(dataDir, batch)) {
    if (handled.has(cand.id)) continue;
    f_skipRun(dataDir, batch, cand, '任务终止，剩余项出局');
  }
  batch.abortRequested = true;
  batch.aborted = true;
  batch.currentRunId = null;
  delete batch.activeRunIds; // REQ-20260922-004：多在途在途集合随终止清空
  batch.status = 'finished';
  f_saveRefineBatch(dataDir, batch);
  f_releaseRefineLockIf(dataDir, () => true);
  const counts = f_refineBatchState(dataDir, batch).counts;
  return {
    ok: true,
    batchId,
    aborted: true,
    counts,
    notice: '任务已终止：停止派发后续项，剩余项已出局；在途子代理请在对应子代理会话人工停止',
  };
}

// BUG-20260908-015：终态批次判定——已终止（abortRequested/aborted）或已结束（finished）的完善批次
// 不得再被暂停/恢复改写状态；返回可读原因（供 CLI/HTTP 入口透传明确错误），非终态返回 null
export function i_refineBatchTerminalReason(batch) {
  if (batch.abortRequested || batch.aborted) return '任务已人工终止，不能暂停/恢复';
  if (batch.status === 'finished') return '任务已结束，不能暂停/恢复';
  return null;
}

export function i_pauseRefineBatch(dataDir, batchId, paused) {
  const batch = i_getRefineBatch(dataDir, batchId);
  // BUG-20260908-015：终态批次（已终止/已结束）幂等拒绝——不写 pauseRequested、不改 status，
  // 防止暂停请求把 finished 复活为 paused（恢复方向也不得把终止态翻回 running/prepared）
  if (i_refineBatchTerminalReason(batch)) return batch;
  batch.pauseRequested = Boolean(paused);
  const state = f_refineBatchState(dataDir, batch);
  const active = state.activeRuns.length > 0; // REQ-20260922-004：多在途口径（任一在途即不落 paused，在途继续执行完）
  if (paused && !active) batch.status = 'paused';
  else if (!paused && batch.status === 'paused') {
    batch.status = state.runs.length ? 'running' : 'prepared';
  }
  f_saveRefineBatch(dataDir, batch);
  return batch;
}

// 运行终态后重估批次状态（codex 执行器结算调用；zcode 路径在回执内已处理）


// ---------- 核对与摘要协议 ----------

export function i_checkRefineBatch(dataDir, batchId) {
  const batch = i_getRefineBatch(dataDir, batchId);
  // BUG-20260908-010：核对先实时吸收候选再判定 stop——运行中新接受的单（含同轮重新接受重排队项
  // 经 refineBatchState 计入 remaining）使 nextAction 保持 continue，不得因创建时快照耗尽提前收工。
  f_absorbNewRefineCandidates(dataDir, batch);
  const state = f_refineBatchState(dataDir, batch);
  // REQ-20260922-004 多在途核对协议：current 保留单条（最新在途，兼容旧读取方），currents 为
  // 在途列表（≤ 上限，精简字段控体积）；nextAction 按「在途 < 上限且队列有余 → continue（补派）；
  // 满槽或队列余量全部在途 → needs_attention（等待任一回执）；队列取空且在途清零 → stop」。
  // 可领数 nextable = 待处理 − 在途 − 等人工确认（见 f_refineBatchState）。
  const activeRuns = state.activeRuns;
  const active = activeRuns.length;
  const latest = activeRuns[activeRuns.length - 1] || null;
  const nextable = state.nextable;

  // REQ-20261129-001：判定顺序与 nextRefineItem 同源同序（终止 → 人工暂停 → 有无可领条目）。
  // 「待人工确认分析」以确认账本 waiting 记录为唯一事实源：还有可领条目时照常 continue /
  // needs_attention（挂起不再拦住队列）；一条都领不到且还有条目等确认时才 stop，并与 next
  // 同报「待人工确认分析：共 N 项（…）」——不就地置 finished、不误报处理完毕。人工暂停照旧优先。
  let nextAction = 'continue';
  let notice = '';
  if (batch.abortRequested) {
    nextAction = 'stop';
    notice = '任务已人工终止：不再派发后续项；在途子代理请在对应子代理会话人工停止';
  } else if (batch.pauseRequested) {
    nextAction = 'stop';
    notice = '已暂停后续领取（在途执行不受影响）';
  } else if (nextable <= 0) {
    if (state.heldConfirms.length) {
      nextAction = 'stop';
      notice = f_waitingAnalysisNotice(state.heldConfirms);
    } else if (state.counts.remaining === 0) {
      nextAction = 'stop';
      notice = '本轮完善队列已处理完毕（条目均保持已接受，后续流转由人工判断）';
      if (batch.status !== 'finished') {
        batch.status = 'finished';
        f_saveRefineBatch(dataDir, batch);
      }
    } else {
      // REQ-20260922-004：队列余量全部在途——等待任一子代理回执后核对补派；
      // 单在途串行退化形态（可领数 0）与旧口径 needs_attention 一致，行为零回归。
      nextAction = 'needs_attention';
      notice = `在途 ${active}/${i_REFINE_PARALLEL_LIMIT}：等待任一子代理回执后核对`;
    }
  } else if (active >= i_REFINE_PARALLEL_LIMIT) {
    // REQ-20260922-004：满槽（在途 = 上限）——等待任一子代理回执后核对补派。
    nextAction = 'needs_attention';
    notice = `在途 ${active}/${i_REFINE_PARALLEL_LIMIT}（队列还有可领项）：等待任一子代理回执后核对`;
  }
  const payload = {
    version: 1,
    batchId: batch.batchId,
    mode: batch.mode,
    status: batch.status,
    current: latest
      ? { runId: latest.runId, itemId: latest.itemId, title: f_titleOfRun(dataDir, latest), owner: latest.owner, phase: latest.phase, at: latest.createdAt }
      : null,
    currents: activeRuns.slice(-i_REFINE_PARALLEL_LIMIT).map((r) =>
      ({ runId: r.runId, itemId: r.itemId, owner: r.owner, phase: r.phase, at: r.createdAt })),
    counts: state.counts,
    declarations: state.runs.filter(r => r.noRedTests).slice(-3).map(r => ({ itemId: r.itemId, noRedTests: true, reason: r.reason })),
    nextAction,
    ...(notice ? { notice } : {}),
  };
  while (payload.declarations.length > 1 && Buffer.byteLength(JSON.stringify(payload), 'utf8') > f_RECEIPT_MAX_BYTES) payload.declarations.shift();
  const bytes = Buffer.byteLength(JSON.stringify(payload), 'utf8');
  if (bytes > f_RECEIPT_MAX_BYTES) {
    throw new i_AtbError(`核对响应超过 ${f_RECEIPT_MAX_BYTES} 字节（${bytes}）`);
  }
  return payload;
}

// 内部：包内协作——server 详情路由读取「AI 开发前的用例执行情况」（REQ-20261124-007）。
// 只读扫描运行账本：取该条目最近一次成功上报（phase done）的运行，不按当前文档或条目状态
// 反推历史。有红灯核验证据（analysisTests）返回执行计数与完成时间；声明无红灯（noRedTests）
// 返回声明标记与原始原因；都没有（历史上报未留存可核实结果）返回 null。失败 / 取消 / 在途
// 轮次不参与选择——核验未通过保持最近一次成功上报记录，读取本身不运行测试、不改写账本。
export function i_latestAnalysisTestResult(dataDir, itemId) {
  const dir = f_refineRunsDir(dataDir);
  if (!fs.existsSync(dir)) return null;
  const runs = fs.readdirSync(dir)
    .map((n) => f_readJson(path.join(dir, n, 'run.json')))
    .filter((r) => r && r.itemId === itemId && r.phase === 'done')
    .sort((a, b) =>
      String(b.finishedAt || b.createdAt || '').localeCompare(String(a.finishedAt || a.createdAt || '')) ||
      String(b.runId).localeCompare(String(a.runId)));
  const latest = runs[0];
  if (!latest) return null;
  if (latest.noRedTests) return { kind: 'declared', reason: String(latest.reason || ''), at: latest.finishedAt || null };
  const evidence = latest.analysisTests;
  if (evidence && Number.isInteger(evidence.executed) && evidence.executed > 0) {
    return {
      kind: 'executed',
      executed: evidence.executed,
      expectedRed: Number.isInteger(evidence.expectedRed) ? evidence.expectedRed : evidence.executed,
      at: latest.finishedAt || null,
    };
  }
  return null;
}

export function i_listRefineRuns(dataDir, batchId, { offset = 0, limit = 20 } = {}) {
  const runs = f_refineRunsOfBatch(dataDir, batchId);
  // REQ-20260908-026：attempt = 本任务内该条目的第几次执行（记录「第 N 次」展示）
  const attemptByRun = new Map();
  const seenPerItem = new Map();
  for (const r of [...runs].reverse()) {
    seenPerItem.set(r.itemId, (seenPerItem.get(r.itemId) || 0) + 1);
    attemptByRun.set(r.runId, seenPerItem.get(r.itemId));
  }
  const records = runs.slice(offset, offset + limit).map((r) => ({
    runId: r.runId,
    itemId: r.itemId,
    title: f_titleOfRun(dataDir, r),
    owner: r.owner,
    mode: r.mode,
    result: f_FINAL_REFINE_PHASES.has(r.phase) ? r.phase : 'in-flight',
    ...(r.noRedTests ? { noRedTests: true } : {}),
    summary: r.summary || null,
    reason: r.reason || null,
    at: r.finishedAt || r.createdAt,
    attempt: attemptByRun.get(r.runId) || 1,
    autoPlan: r.autoPlan || null, // REQ-20260909-010：完善后自动流转结果（面板记录标注数据源）
  }));
  return { total: runs.length, records };
}

// 重新执行（REQ-20260908-026）：异常 / 已中断完善记录核验后重排队尾并标记 retryItems——
// 原记录与失败原因保留，计数改记待处理，下一轮 next 重新领取产生新尝试。
// 条目须仍处于已接受（不自动改业务状态）；终态任务由前端以该条目重建新任务承接。
export function i_retryRefineRun(dataDir, runId) {
  const run = f_getRefineRun(dataDir, runId);
  if (run.phase === 'done' || run.phase === 'skipped') {
    throw new i_AtbError(`完善执行 ${runId} 结果为 ${run.phase}（非异常记录），无需重新执行`);
  }
  if (!f_FINAL_REFINE_PHASES.has(run.phase) && run.phase !== 'interrupted') {
    throw new i_AtbError(`完善执行 ${runId} 尚未收尾（${run.phase}）：在途执行不得重复派发`);
  }
  const batch = i_getRefineBatch(dataDir, run.batchId);
  if (batch.abortRequested || batch.status === 'finished') {
    throw new i_AtbError(`完善任务 ${batch.batchId} 已${batch.abortRequested ? '终止' : '结束'}：请通过新一轮任务承接（按该条目重建并复制调度提示词）`);
  }
  const state = f_refineBatchState(dataDir, batch);
  if (state.activeByItem.has(run.itemId)) {
    throw new i_AtbError(`${run.itemId} 已有在途完善执行：不得重复派发`);
  }
  const { dir } = i_resolveItemDir(dataDir, run.itemId);
  const st = i_readStatus(dir);
  if (st.status !== 'accepted') {
    throw new i_AtbError(`${run.itemId} 当前为 ${st.status}：重新执行要求条目仍处于已接受（accepted），不自动修改业务状态`);
  }
  if (!state.finalByItem.has(run.itemId)) {
    return { ok: true, batchId: batch.batchId, itemId: run.itemId, alreadyPending: true, notice: '该条目已在待处理队列中，等待下一轮领取' };
  }
  if (state.retryItems.has(run.itemId)) {
    return { ok: true, batchId: batch.batchId, itemId: run.itemId, alreadyQueued: true, notice: '已在重试队列中（重复点击不产生重复执行）' };
  }
  // 重排队尾 + 按当前文档重冻结基线 / 刷新缺失原因（与终态后重新接受的重排队口径一致）
  const cand = batch.candidates.find((c) => c.id === run.itemId);
  if (cand) {
    batch.candidates = [...batch.candidates.filter((c) => c.id !== run.itemId), cand];
    cand.baseline = f_docsFingerprint(dir);
    const fresh = i_refineCandidates(dataDir).find((x) => x.id === run.itemId);
    if (fresh) {
      cand.reasons = [...fresh.reasons];
      cand.title = fresh.title;
    }
  }
  batch.retryItems = { ...(batch.retryItems || {}), [run.itemId]: runId };
  batch.status = f_refineStatusAfter(batch, f_refineBatchState(dataDir, batch));
  batch.lastActivityAt = f_nowIso();
  f_saveRefineBatch(dataDir, batch);
  const attempt = state.runs.filter((r) => r.itemId === run.itemId).length + 1;
  return {
    ok: true, batchId: batch.batchId, itemId: run.itemId, attempt,
    notice: `已加入本轮重试队列（第 ${attempt} 次尝试），保留原异常记录`,
  };
}

export function i_refineSummary(dataDir, batchId = null) {
  const batch = batchId
    ? i_getRefineBatch(dataDir, batchId)
    : i_queueHeadRefineBatch(dataDir);
  if (!batch) throw new i_AtbError('尚无完善批次：请先在看板创建');
  const state = f_refineBatchState(dataDir, batch);
  // BUG-20260908-018：首屏 5 条（性能口径）保留，但必须带 recordsTotal——
  // 否则面板出现「计数合计 > 5、列表只有 5 且无任何入口」的静默截断
  const { total, records } = i_listRefineRuns(dataDir, batch.batchId, { offset: 0, limit: 5 });
  return {
    batch: i_refineBatchPublicView(batch, { autoPlan: i_refineAutoPlanOn(dataDir) }),
    currentRun: state.currentRun,
    // REQ-20260922-004：多在途透出（面板概况区在途卡片数据源）；currentRun 保留（单条兼容）
    activeRuns: state.activeRuns.map((r) => ({
      runId: r.runId, itemId: r.itemId, title: f_titleOfRun(dataDir, r),
      owner: r.owner, phase: r.phase, createdAt: r.createdAt,
    })),
    counts: state.counts,
    records,
    recordsTotal: total,
    check: i_checkRefineBatch(dataDir, batch.batchId),
  };
}

// 面板/摘要公开视图：冻结候选带缺失原因（结果展示需要），不含运行明细
// BUG-20260909-017：prompt 按当前口径归一（存量账本冻结的旧模型行不再透出；账本文件本身不回写）
// BUG-20260910-001：归一升级为全量口径（执行端段/旧命名行/旧领取前缀一并归一）
// BUG-20260910-008：opts.autoPlan（实时开关，refineAutoPlanOn 读取）——按当前状态把冻结约束段
// 归一到 ON/OFF 文案（两方向，幂等；账本不回写）；缺省不触碰约束行（既有调用零回归）
export function i_refineBatchPublicView(b, { autoPlan = null } = {}) {
  return {
    // REQ-20260913-003：批次号不再透出（面板/全局视图去批次概念；账本内部键保留）
    mode: b.mode,
    agent: b.agent || b.mode, // REQ-20260908-020：执行 Agent（存量批次缺字段回退 mode）
    status: b.status,
    abortRequested: Boolean(b.abortRequested),
    aborted: Boolean(b.aborted),
    pauseRequested: b.pauseRequested,
    // REQ-20260910-027：不再透出 developer（存量账本字段保留不迁移）
    createdAt: b.createdAt,
    lastActivityAt: b.lastActivityAt,
    candidates: (b.candidates || []).map(({ id, type, title, reasons }) => ({ id, type, title, reasons })),
    prompt: i_normalizePromptForDisplay(b.prompt, autoPlan == null ? undefined : { autoPlan }),
  };
}

// REQ-20260910-003 全局看板：完善批次简报（纯只读）。计数与当前项与 /api/refine/current
// 面板同源（refineBatchState 同一函数）；不调用 checkRefineBatch（可能改批次状态与吸收候选）、
// 不写任何账本、不碰锁。queued 由服务端按「非队首的 prepared 批次」补标。
export function i_refineBatchBrief(dataDir, batchOrId) {
  const b = typeof batchOrId === 'string' ? i_getRefineBatch(dataDir, batchOrId) : batchOrId;
  const state = f_refineBatchState(dataDir, b);
  const cur = state.currentRun;
  return {
    kind: 'refine',
    mode: b.mode,
    status: b.status,
    pauseRequested: Boolean(b.pauseRequested),
    abortRequested: Boolean(b.abortRequested),
    aborted: Boolean(b.aborted),
    // REQ-20260910-027：不再透出 developer（存量账本字段保留不迁移）
    createdAt: b.createdAt,
    lastActivityAt: b.lastActivityAt,
    current: cur
      ? { itemId: cur.itemId, title: f_titleOfRun(dataDir, cur), owner: cur.owner, createdAt: cur.createdAt }
      : null,
    counts: { ...state.counts },
  };
}

// ---------- codex 执行账本入口（服务端逐项后台执行） ----------








