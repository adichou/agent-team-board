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
import { i_applyLitenviPrompt, i_effectiveLitenviEnabled, i_litenviInstructions } from './litenvi-policy.mjs';
import { i_manifestLanguageWarning } from './stack-support/lang-router.mjs';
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
import { i_verifySpecMapping, i_readmeSpecIds, i_caseSpecScIds } from './refine-spec-mapping.mjs';
// REQ-20261211-006 SPEC-01/02/03：done 记完成前核验悬空待确认项清零、未覆盖范围用户结论与「做」转规格
import { i_verifyPendingGate } from './refine-pending-gate.mjs';
// REQ-20261212-003 SPEC-04：done 记完成前核验「场景登记」登记项的闭合标记与引用、处置目标存在性
// （BUG-20261215-002：Bug 条目的对应标记认 EXPECT 编号，README 预期行为清单由 i_readmeExpectIds 提取）
import { i_verifyScenarioGate, i_readmeExpectIds } from './refine-scenario-gate.mjs';
// REQ-20261125-005 独立工作区：带工作区的条目在停放的工作区里重新分析——分析目录指向
// 工作区、领取时由系统发放该条目的认领锁（回执释放）、done 核验按工作区口径且不向 dev 提交。
import { i_ensureWorktreeForClaim, i_parkWorktree, i_readWorktree, i_worktreeItemDirOf, i_worktreeView } from './worktree.mjs';
// REQ-20261218-004 SPEC-02：围栏语言清单取自栈目录（registry），不再各写一份
// REQ-20261218-004 SPEC-02：围栏语言清单取自栈目录静态路由，不再各写一份
import { i_stackLanguagePattern } from './stack-support/lang-router.mjs';

const f_REASON_MAX_CHARS = 200;   // fail reason / done summary 上限（与批次回执口径一致）
const f_RECEIPT_MAX_BYTES = 2048; // 回执/check 协议载荷上限
// REQ-20261216-003：AI 分析并行子代理上限（同时在途运行数）改为按任务设置「AI 分析并发度」生效
//（i_refineParallelLimit，缺省 3）；REQ-20260922-004 时代的固定值 3 保留为缺省口径。codex 后台
// 执行器不并行化（维持并发 1）的口径不变（UC-01 不做）。
export function i_refineParallelLimit(dataDir) {
  // 宽松读归一（task-settings 的 concurrency 分区）：未保存 / 损坏形态回默认 3；分析侧没有
  // 旧通道，无需派发设置回退。
  return i_loadTaskSettings(dataDir).concurrency.refine;
}
// REQ-20261125-005：重新分析期间为条目发放的认领锁过期时间（与开发认领锁同口径 24h）。
const f_REFINE_ITEM_LOCK_STALE_MS = 24 * 60 * 60 * 1000;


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

// 幂等初始化：目录 + 计数器 + .gitignore（执行账本不进版本控制）。
// REQ-20261201-012：分析 loop 不再有批次账本——batches 目录不在初始化时创建，
// 仅存量批次写入路径（i_createRefineBatch）按需建目录。
function f_ensureRefine(dataDir) {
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

// BUG-20261215-003：测试语境的「UI」不算界面关键词。本仓测试目录 scripts/tests/ui（口语「UI 分区」）
// 让测试类条目高频出现「UI」，这些写法描述的是测试分区与目录，不是界面改动；关键词匹配前先剔除
// 两类测试语境（词表本身不动，REQ-20260908-015 的大写匹配定案与既有断言保持有效），剔除后其余
// 关键词照常全量匹配，「UI」脱离测试语境照常命中（如「页面 UI 文字重叠」）。两类语境：
// 1) 路径形态：路径串中以 ui 为路径段（大小写不敏感），如 scripts/tests/ui、tests/ui/tasks/foo.test.mjs——
//    只处理含路径分隔符的路径串，段界按 / 或 \ 精确匹配 ui 段，不动 build 等段内子串；
// 2) 指称形态：「UI」后紧跟 分区/用例/目录/测试（中间允许空白），如「UI 分区」「UI 用例」。
// 取舍见本单 design.md「风险与边界」：「UI 测试」按测试语境放行属定向漏报（演示缺席可由人工核对补回），
// 代价低于误报（不涉及界面的条目被打回、阻塞回执，BUG-20261215-001 的实际受害形态）。
function f_stripTestContextUi(text) {
  return text
    .replace(/[A-Za-z0-9._\-]*(?:[/\\][A-Za-z0-9._\-]+)+/g, (m) => m.replace(/(^|[/\\])ui(?=[/\\]|$)/gi, '$1'))
    .replace(/UI\s*(分区|用例|目录|测试)/g, '$1');
}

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
  // BUG-20261215-003：匹配前剔除测试语境的「UI」（见 stripTestContextUi 注释），两条调用通道
  // （领取缺失原因、done 三查门槛）共用本函数，一处剔除同时生效。
  const probe = f_stripTestContextUi(probeText);
  const isUiItem = UI_KEYWORDS.some((k) => probe.includes(k))
    || demoText.includes(UI_DEMO_FILE); // 节内自行链接演示文件亦视为 UI 单
  const declaredNonUi = demo !== undefined && demoText.includes('不涉及界面改动');
  if (demo === undefined) {
    if (UI_KEYWORDS.some((k) => probe.includes(k))) reasons.push('涉及 UI 需界面展示');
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

function f_getRefineBatch(dataDir, batchId) {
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

function f_unfinishedRefineBatches(dataDir) {
  return f_listRefineBatches(dataDir)
    .filter((b) => b.status !== 'finished')
    .sort((a, b) =>
      String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
      String(a.batchId).localeCompare(String(b.batchId)));
}
function f_buildRefinePrompt({ projectRoot, batchId = null, developer = null, agent = null, modelSource = null, model = null, level = null, autoPlan = false, atbPath = ATB_PATH, parallelLimit = 3 }) {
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
    `在当前项目的 Agent 会话中执行本提示词：可同时展开最多 ${parallelLimit} 个子代理并行完善，各自领取不同的已接受条目补全文档。`,
    `实时取单：任一子代理回执后立即核对（refine check），在途不足 ${parallelLimit} 且队列有余即补派下一项（需求优先、最旧优先）；运行中新接受的单立即可领取，无需任何并入操作；实时队列取空即本轮结束。`,
    '子代理会话命名统一为：<条目编号>（与主调度会话区分）。',
    `每个子代理只做一项、只领取一项；同时最多 ${parallelLimit} 个子代理并行、各自领取不同条目；不要让子代理再派发子代理。`,
    'CLI 约定：atb 指 node 运行参数「CLI 入口」给出的命令（下同）。',
    '',
    '子代理流程（每项一个）：',
    '1. 领取：atb refine next --by refine-<序号> --dir <项目根>。若返回 worktree.path，在该目录读取代码、分析、修改用例和验证；条目文档用 itemDir，工作区失效时先恢复。',
    `   （返回条目、目录、缺失原因；返回 busy（在途已达 ${parallelLimit}，等待回执）或 stop 时按提示结束本轮，把提示返回主会话）`,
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
    '   注明现有用例的可定位引用或新增用例，每项规格至少一个 code-ref-js 用例引用，且该规格条目内',
    '   要写「##### SC-数字」用例说明块（确无必要配专用用例的，在条目内写一行「豁免专用用例：理由」，',
    '   全角冒号、理由非空）。无编号的旧 README 在形成规格时补齐编号；回执时 ATB 从本次提交的版本',
    '   核对映射，缺项、多项、重复编号、规格文字不一致、没有用例引用或没有专用用例（只有引用块没有',
    '   说明块）都会退回，以 README 规格清单为准修订后重新上报。',
    '3. 回执：atb refine done <RUN-ID> --summary "<补全要点>"（须真实改过文档）；',
    '   无法完善用 atb refine fail <RUN-ID> --reason "<短句>"；认领冲突用 atb refine release。',
    '   遇到必须人工确认的问题用 atb refine hold <RUN-ID> --reason "<短句>" --question "<问题>"：',
    '   声明后只挂起当前条目（不占并行名额、不再领取它），队列继续领取后面的条目；人工在看板作答并确认后，该条目优先续跑、答案随续跑回传。',
    i_REFINE_DEMO_PERMIT_LINE,
    '4. 主会话核对：atb refine check --dir <项目根>',
    `   nextAction=continue 时在途不足 ${parallelLimit} 且队列有余，补派下一个子代理；needs_attention 时等待在途子代理回执后再核对；stop 时结束。主会话只接收规定的短回执，不复制子代理的完整文档内容。`,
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

// REQ-20261125-004 SPEC-05：条目用例文档（test-cases.md，存量名 testcase.md）里 code-ref-js /
// code-ref-swift 引用块的原文清单（REQ-20261215-002 起含 Swift 块）——领取时记入运行记录，回执
// 核验只对「本轮新登记」（原文不在清单里）的引用块要求红灯；原文逐字一致即领取时已有，不执行、
// 不 lint。围栏正则与 refine-verification 一致，保证原文比对逐字相同。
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
  return [...text.matchAll(new RegExp('```code-ref-(?:' + i_stackLanguagePattern() + ')[ \\t]*\\r?\\n([\\s\\S]*?)```', 'g'))].map((m) => m[1]);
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

// REQ-20261201-012（SPEC-05-1）：批次概念取消后 loop 运行不再传 batchId——运行记录里不写批次编号
// 字段（传了才写，仅为兼容历史调用面）；升级前旧记录里已有的 batchId 原样保留、继续可读（SPEC-11）。
function f_newRefineRun(dataDir, { batchId = null, item, owner, mode = 'zcode', phase = 'reserved', prompt = null, executor = null, snapshot = null }) {
  f_ensureRefine(dataDir);
  const runId = f_newRunId(dataDir);
  const run = {
    version: 1,
    runId,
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
  if (batchId) run.batchId = batchId;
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
  const candidates = f_effectiveRefineCandidates(dataDir, batch);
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
function f_effectiveRefineCandidates(dataDir, batch) {
  const known = new Set((batch.candidates || []).map((c) => c.id));
  for (const other of f_unfinishedRefineBatches(dataDir)) {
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
  const fresh = f_effectiveRefineCandidates(dataDir, batch).filter((c) => !known.has(c.id));
  if (fresh.length) {
    batch.candidates.push(...fresh);
    f_saveRefineBatch(dataDir, batch);
  }
}
export function i_declareRefineHold(dataDir, runId, { reason = '', background = '', questions = [], by = null } = {}) {
  const run = f_getRefineRun(dataDir, runId);
  if (f_FINAL_REFINE_PHASES.has(run.phase)) {
    throw new i_AtbError(`运行 ${runId} 已收尾（${run.phase}）：不能声明挂起，请核对后换单或重建任务`);
  }
  // REQ-20260922-004：并行下任一在途运行可声明挂起（旧口径要求 = currentRunId 单值已移除；
  // 终态校验在前，声明只影响自身条目，其他在途不受影响）
  const batch = run.batchId ? f_getRefineBatch(dataDir, run.batchId) : null;
  const { dir } = i_resolveItemDir(dataDir, run.itemId);
  const st = i_readStatus(dir);
  if (st.status !== 'accepted' && st.status !== 'planned') {
    throw new i_AtbError(`${run.itemId} 当前状态 ${st.status}，不属于分析阶段（accepted），不能声明分析挂起`);
  }
  const rec = i_declareAnalysisConfirm(dataDir, {
    itemId: run.itemId,
    runId,
    batchId: batch ? batch.batchId : null,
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
// （注明人工已确认，并打 continuationHandoff 交接标记——REQ-20261201-012 起批次账本取消，
// 交接形态改记在运行账本自身，供回执侧识别「interrupted 但非真终态」），按当前文档重冻结基线
// ——下一次 refine next 优先领取该条目并携带人工答案（continuation）继续未完成步骤。
// REQ-20261129-001：批次取消后不再有人工暂停标志，确认即续跑。
// 幂等：重复调用不产生重复启动（run 已 interrupted 且带交接标记直接返回）。
export function i_resumeAfterAnalysisConfirm(dataDir, runId) {
  const run = f_getRefineRun(dataDir, runId);
  const batch = run.batchId ? f_getRefineBatch(dataDir, run.batchId) : null;
  if (run.phase === 'interrupted' && run.continuationHandoff === true) {
    return { ok: true, idempotent: true, runId, itemId: run.itemId, ...(batch ? { batchId: batch.batchId } : {}) };
  }
  if (f_FINAL_REFINE_PHASES.has(run.phase)) {
    throw new i_AtbError(`运行 ${runId} 已收尾（${run.phase}）：不能按确认续跑，请核对当前执行`);
  }
  // REQ-20260922-004：并行下按运行自身判定（旧「= currentRunId」单值检查已移除；终态校验在前）
  run.phase = 'interrupted';
  run.reason = '人工确认分析：答案已回传，重排队首续跑';
  run.finishedAt = f_nowIso();
  // BUG-20261204-001：批次账本取消后交接形态（interrupted 但非真终态）改记在运行账本自身——
  // 回执侧据此允许原运行补记失败回执（BUG-20261128-004 口径），确认记录不被改写。
  run.continuationHandoff = true;
  f_saveRefineRun(dataDir, run);
  i_setRefineItemState(dataDir, run.itemId, 'unrefined', { runId });
  const { dir } = i_resolveItemDir(dataDir, run.itemId);
  if (batch) {
    const cand = batch.candidates.find((c) => c.id === run.itemId);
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
  }
  // BUG-20261127-005：确认续跑时随之释放本条目的分析认领锁（REQ-20261125-005 领取时发放，
  // 原先只在回执/释放/终止路径释放——续跑路径漏了，锁留存到过期或人工清锁，续跑领取被自己
  // 上一轮的锁挡住）。只释放仍归本轮运行持有者的锁；工作区现场保持原状（active），供下一次
  // refine next 复用并由新运行重新持有锁。等待人工确认期间锁照旧占用（本函数仅在确认后调用）。
  f_releaseRefineItemLockIf(dataDir, run.itemId, `refine:${run.owner}`);
  f_releaseRefineLockIf(dataDir, (l) => l.runId === runId || l.owner === run.owner);
  return { ok: true, runId, itemId: run.itemId, ...(batch ? { batchId: batch.batchId } : {}) };
}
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
// 编号与原因，写明豁免的规格编号（如有，REQ-20260916-008），指明以提交版 README 为准修订用例
// 文档后用原 RUN-ID 重报。抛错即退回——运行不记完成（同轮可原 RUN-ID 重报），本次提交按
// SPEC-04 保留，由调用方保证抛错前已完成提交。
function f_rejectSpecMapping(problems, place, exempted = []) {
  const exemptNote = exempted.length ? `已豁免专用用例：${exempted.join('、')}。` : '';
  throw new i_AtbError(
    `规格映射核验未通过（${place}）：${problems.join('；')}。${exemptNote}` +
    '请以提交版 README 的规格清单为准修订用例文档——逐项列出同编号条目与完整规格文字，每项至少一个 code-ref-js 用例引用，'
    + '并在该规格条目内写「##### SC-数字」用例说明块（确无必要的写一行「豁免专用用例：理由」豁免）；' +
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
    f_rejectSpecMapping(verdict.problems, place, verdict.exempted);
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
    f_rejectSpecMapping(verdict.problems, place, verdict.exempted);
  }
}

export async function i_finishRefineRun(dataDir, runId, { result, summary = '', reason = '', noRedTests = false } = {}) {
  const run = f_getRefineRun(dataDir, runId);
  // REQ-20261201-012：loop 运行不再挂批次账本——batch 为 null，基线改用领取时记录在运行上的快照
  const batch = run.batchId ? f_getRefineBatch(dataDir, run.batchId) : null;
  const phaseBeforeDone = run.phase; // BUG-20261129-004：自动转入计划的提交失败时运行退回这个阶段，便于原 RUN-ID 重试
  // BUG-20261128-004：确认续跑交接形态的 interrupted（运行自身带 continuationHandoff 标记；
  // REQ-20261201-012 前该标记在批次账本 retryItems，现改记在运行账本）不是真正收尾——续跑一直
  // 没被领取、条目已被人工直接排期时，原运行仍可补记失败回执（受理但不改写已随进入已计划闭环
  // 的确认记录）；其余终态照旧拒绝重复回执。
  const continuationHandoff = run.phase === 'interrupted' && run.continuationHandoff === true;
  if (f_FINAL_REFINE_PHASES.has(run.phase) && !continuationHandoff) {
    throw new i_AtbError(`运行 ${runId} 已收尾（${run.phase}），同一运行不得重复回执`);
  }
  const cand = batch ? batch.candidates.find((c) => c.id === run.itemId) : null;
  const claimBaseline = cand ? cand.baseline : run.claimBaseline;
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
    // REQ-20261211-006 SPEC-01/02/03：悬空待确认项必须清零、未覆盖范围必须有用户结论——扫描
    // 条目文档（README.md、design.md、用例文档；带工作区条目按工作区条目目录口径）的「待人工
    // 确认」与「未覆盖范围」登记项，凡悬空（待答复／缺结论字段／结论缺要素）、无结论或「做」
    // 引用了规格清单之外的编号，一律拒绝完成；修正后用原 RUN-ID 重试即可。
    const readItemDoc = (name) => {
      try {
        return fs.readFileSync(path.join(dir, name), 'utf8');
      } catch {
        return null; // 无此文档：按无登记项处理
      }
    };
    const casesDocName = ['test-cases.md', 'testcase.md'].find((name) => fs.existsSync(path.join(dir, name))) || 'test-cases.md';
    const pendingReadme = readItemDoc('README.md');
    const pendingProblems = i_verifyPendingGate({
      pendingDocs: [
        { file: 'README.md', text: pendingReadme },
        { file: 'design.md', text: readItemDoc('design.md') },
        { file: casesDocName, text: readItemDoc(casesDocName) },
      ],
      casesDoc: { file: casesDocName, text: readItemDoc(casesDocName) },
      readmeSpecIds: i_readmeSpecIds(pendingReadme),
    });
    if (pendingProblems.length) {
      throw new i_AtbError(
        `完成核验未通过（悬空待确认项／未覆盖范围结论，${pendingProblems.length} 项）：\n  - ${pendingProblems.join('\n  - ')}`
        + '\n  待确认项三种出路：「已答复——<答复要点>；落实：<如何落实>」／「另立单——<新条目编号>」／「不处理——<原因>」；'
        + '悬空项与无结论的未覆盖项请经 refine hold 声明问题由人工作答后回写结论（「做」的未覆盖项先在 README 规格清单落规格），再重试 refine done',
      );
    }
    // REQ-20261212-003 SPEC-04：场景登记核验与悬空项核验并列叠加——用例文档「场景登记」节有
    // SCEN 登记项时，逐项校验闭合标记（对应／处置）与引用目标存在性：需求条目对应引用的 SPEC
    // 编号须在 README 规格清单、Bug 条目对应引用的 EXPECT 编号须在 README 预期行为清单
    //（BUG-20261215-002）、SC 编号须是对应规格／预期条目内的用例说明块，处置引用的 UC 编号须在
    //「未覆盖范围」节有登记；编号重复一并点名。无登记项不新增输入要求；修正后用原 RUN-ID 重试。
    const scenarioCasesDoc = readItemDoc(casesDocName);
    const scenarioProblems = i_verifyScenarioGate({
      casesDoc: { file: casesDocName, text: scenarioCasesDoc },
      readmeSpecIds: i_readmeSpecIds(pendingReadme),
      readmeExpectIds: i_readmeExpectIds(pendingReadme),
      caseScIds: i_caseSpecScIds(scenarioCasesDoc),
      itemType,
    });
    if (scenarioProblems.length) {
      // 整体提示按条目类型出文案：Bug 条目不再出现「（对应：SPEC-xx SC-xx）」字样（BUG-20261215-002）。
      const scenarioHint = itemType === 'bug'
        ? '\n  场景每项以「（对应：EXPECT-xx SC-xx）」对应到预期行为与用例，或以「（处置：UC-xx）」交接到未覆盖范围登记项；'
          + '引用的编号先在 README 预期行为清单、对应预期条目（##### SC-数字 用例说明块）或「未覆盖范围」节落实，再重试 refine done'
        : '\n  场景每项以「（对应：SPEC-xx SC-xx）」对应到规格与用例，或以「（处置：UC-xx）」交接到未覆盖范围登记项；'
          + '引用的编号先在 README 规格清单、对应规格条目（##### SC-数字 用例说明块）或「未覆盖范围」节落实，再重试 refine done';
      throw new i_AtbError(
        `完成核验未通过（场景登记引用与处置，${scenarioProblems.length} 项）：\n  - ${scenarioProblems.join('\n  - ')}`
        + scenarioHint,
      );
    }
    // REQ-20260909-010：done 核验允许 accepted | planned——人工提前移入计划（planned）时完善结果
    // 仍有效：done 成功记账、跳过自动流转（回执说明原因）；其余状态维持拒绝（人工核对，改用 refine fail）。
    if (st.status !== 'accepted' && st.status !== 'planned') {
      throw new i_AtbError(`条目已离开已接受状态（当前 ${st.status}）：完善结果请人工核对，改用 refine fail 登记原因`);
    }
    // REQ-20260908-025：按基线自带版本口径重算比对（cand 缺失仍按「一致」拒绝，语义不变；
    // loop 运行基线取领取时记录的 run.claimBaseline）
    if (claimBaseline ? f_docsUnchangedSince(dir, claimBaseline) : true) {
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
        '或改用 refine fail 登记原因；' +
        // BUG-20261215-003：保护写法写进拒绝信息，用户按提示即可自助放行，无需读源码找写法
        '如条目实际不涉及界面改动，可在界面展示节写明「不涉及界面改动」放行',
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
      // REQ-20261214-004：红灯门槛按「生效模式」装配——人工指定 V1 时不作红灯核验，
      // 人工指定 V2 时照常核验（未人工指定回落清单推导，行为不变）
      litenviEnabled: i_effectiveLitenviEnabled(i_projectRootOfBoard(dataDir)),
      // REQ-20261125-004 SPEC-05：领取时已有的引用块（原文一致）不再要求红灯、不执行、不 lint
      existingRefs: Array.isArray(run.existingCaseRefs) ? run.existingCaseRefs : [],
      // REQ-20261215-002：Swift 用例的测试目标推导按任务设置声明的测试目录
      testDirs: i_loadTaskSettings(dataDir).testing.testDirs,
      // BUG-20261215-015：Package.swift 推导不出测试 target 时，目标名取任务设置 swiftTargets 声明
      swiftTargets: i_loadTaskSettings(dataDir).testing.swiftTargets,
      // BUG-20261218-011：JS 用例红灯核验运行器的显式声明与登记用例运行入口同源（任务设置 testing 分区）
      tsTestCommand: i_loadTaskSettings(dataDir).testing.tsTestCommand,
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
      ...(run.batchId ? { batchId: run.batchId } : {}),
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
    receipt = { version: 1, ...(run.batchId ? { batchId: run.batchId } : {}), runId, itemId: run.itemId, title: f_titleOfRun(dataDir, run), result: 'failed', reason };
  } else {
    throw new i_AtbError(`result 必须是 done | failed，得到：${result}`);
  }
  run.finishedAt = f_nowIso();
  f_saveRefineRun(dataDir, run);

  // REQ-20260908-020：done 核验通过置「已完善」；fail 回置「未完善」（可被下一轮重新领取）。
  // REQ-20261125-005：交回分析的工作区条目 fail 时按「可重新领取」标记（不带 runId，
  // reacceptedForRerun 识别）——人工或下一轮 refine next 可立即重新分析。
  // BUG-20261204-001：交接运行（确认续跑后 interrupted + continuationHandoff）的迟到失败回执——
  // 续跑已被新运行接手（分析索引已指向别的运行且处于完善中）时不得改写条目分析状态：
  // 旧会话补账只落运行账本自身，避免把接手中的 refining 覆写成 unrefined、把索引 runId 换回旧运行。
  if (result !== 'done') {
    const stateNow = continuationHandoff ? (i_readRefineStates(dataDir)[run.itemId] || null) : null;
    const takenOver = Boolean(stateNow && stateNow.state === 'refining' && stateNow.runId && stateNow.runId !== runId);
    if (!takenOver) {
      if (run.worktree && run.worktree.path) {
        i_setRefineItemState(dataDir, run.itemId, 'unrefined', { reaccepted: true });
      } else {
        i_setRefineItemState(dataDir, run.itemId, 'unrefined', { runId });
      }
    }
  } else {
    i_setRefineItemState(dataDir, run.itemId, 'refined', { runId });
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
  // REQ-20261201-012：loop 运行没有批次账本——只释放锁，不做批次状态重算
  if (run.batchId) {
    f_removeActiveRunId(batch, runId); // REQ-20260922-004：仅结算自身（currentRunId 等值时重指向剩余最新在途，其余在途不受影响）
    f_absorbNewRefineCandidates(dataDir, batch); // BUG-20260908-010：收尾判定前实时吸收，运行中新接受的单不得漏
    batch.status = f_refineStatusAfter(batch, f_refineBatchState(dataDir, batch));
    f_saveRefineBatch(dataDir, batch);
  }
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
  const batch = run.batchId ? f_getRefineBatch(dataDir, run.batchId) : null;
  if (batch) {
    f_removeActiveRunId(batch, runId); // REQ-20260922-004：仅释放自身，其余在途不受影响
    f_absorbNewRefineCandidates(dataDir, batch); // BUG-20260908-010：收尾判定前实时吸收
    batch.status = f_refineStatusAfter(batch, f_refineBatchState(dataDir, batch));
    f_saveRefineBatch(dataDir, batch);
  }
  f_releaseRefineLockIf(dataDir, (l) => l.runId === runId || l.owner === run.owner);
  return { ok: true, runId, itemId: run.itemId };
}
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
function f_refineLoopStatePath(dataDir) {
  return path.join(f_refineDir(dataDir), 'loop.json');
}

// 私有：读分析 loop 状态。
function f_readRefineLoopState(dataDir) {
  return f_readJson(f_refineLoopStatePath(dataDir)) || { version: 1, aborted: false };
}

// 私有：写分析 loop 状态。
function f_saveRefineLoopState(dataDir, st) {
  i_writeJsonAtomic(f_refineLoopStatePath(dataDir), st);
}

// 内部：包内协作——终止本轮分析（面板「终止」与 CLI 共用）。只写终止标记，在途执行不受影响。
export function i_abortRefineLoop(dataDir) {
  f_ensureRefine(dataDir);
  const st = f_readRefineLoopState(dataDir);
  st.aborted = true;
  st.abortedAt = f_nowIso();
  f_saveRefineLoopState(dataDir, st);
  return { ok: true, aborted: true, notice: '任务已终止：停止派发后续项；在途子代理请在对应子代理会话人工停止' };
}

// 内部：包内协作——重置分析 loop 终止标记（面板「开始新一轮」开出新一轮时调用，BUG-20261204-002）。
// 形态对齐开发侧 batch.mjs 的 i_loopReset：写入缺省形态（aborted: false + startedAt），abortedAt
// 一并移除；只由人工显式开新一轮触发，不放 refine next——后台残留调度不得自行解除人工终止。
export function i_resetRefineLoop(dataDir) {
  const st = f_readRefineLoopState(dataDir);
  if (!st.aborted && !st.startedAt) return { ok: true, changed: false };
  f_saveRefineLoopState(dataDir, { version: 1, aborted: false, startedAt: f_nowIso() });
  return { ok: true, changed: true };
}

// 私有：全部 loop 分析运行（排除批次存量），创建时间倒序。
function f_refineLoopRuns(dataDir) {
  const dir = f_refineRunsDir(dataDir);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .map((n) => f_readJson(path.join(dir, n, 'run.json')))
    .filter((r) => r && r.runId && !r.batchId && r.phase !== 'skipped')
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

// 私有：分析 loop 计数（面板/核对展示用）。
function f_refineLoopCounts(dataDir) {
  const runs = f_refineLoopRuns(dataDir);
  const counts = { total: 0, done: 0, failed: 0, skipped: 0, interrupted: 0, remaining: 0 };
  const finalByItem = new Map();
  for (const r of runs) {
    if (f_FINAL_REFINE_PHASES.has(r.phase) && !finalByItem.has(r.itemId)) finalByItem.set(r.itemId, r);
  }
  for (const r of finalByItem.values()) {
    if (f_reacceptedForRerun(dataDir, r.itemId)) continue;
    if (counts[r.phase] != null) counts[r.phase]++;
  }
  const candidates = i_refineCandidates(dataDir);
  // BUG-20261204-001：本轮已回执失败且未被重新接受的条目已出局（不再领取），不计入待处理；
  // total 按「remaining + 四类终态」恒等（与批次版 f_refineBatchState 同一口径）——失败出局条目
  // 的 status 仍是 accepted、仍在候选队列里，若按候选全量加终态，会在 failed 终态之外再计一次，
  // total 随失败个数膨胀；改从 remaining 侧起算，失败出局项只计一次（failed 终态）。
  const failedItems = f_refineLoopFailedItems(dataDir, runs);
  counts.remaining = candidates.filter((c) => !failedItems.has(c.id)).length;
  counts.total = counts.remaining + counts.done + counts.failed + counts.interrupted;
  return counts;
}

// 分析 loop 最小核对：nextAction（continue/stop/needs_attention/busy 同旧口径语义）+ 在途 + 计数。
export function i_checkRefineLoop(dataDir) {
  f_ensureRefine(dataDir);
  const loop = f_readRefineLoopState(dataDir);
  const heldConfirms = i_waitingAnalyzeConfirms(dataDir);
  const heldByItem = new Set(heldConfirms.map((c) => c.itemId));
  const runs = f_refineLoopRuns(dataDir);
  const activeRuns = runs
    .filter((r) => !f_FINAL_REFINE_PHASES.has(r.phase) && r.phase !== 'interrupted' && !heldByItem.has(r.itemId));
  // BUG-20261204-001：本轮已回执失败且未被重新接受的条目不算可领（与 i_nextRefineItemLoop 同口径，
  // 修复 012 迁移后 check 在「失败出局但无其他候选」时误报 continue 的判定不一致）。
  const failedItems = f_refineLoopFailedItems(dataDir, runs);
  let nextAction = 'continue';
  let notice = '';
  if (loop.aborted) {
    nextAction = 'stop';
    notice = '任务已人工终止：不再派发后续项；在途子代理请在对应子代理会话人工停止';
  } else {
    const busy = new Set([...activeRuns.map((r) => r.itemId), ...heldByItem, ...failedItems]);
    const freeCandidate = i_refineCandidates(dataDir).some((c) => !busy.has(c.id));
    const parallelLimit = i_refineParallelLimit(dataDir); // REQ-20261216-003：按任务设置生效值
    if (activeRuns.length >= parallelLimit) {
      nextAction = 'needs_attention';
      notice = `在途已达 ${parallelLimit}（${activeRuns.map((r) => r.itemId).join('、')}）：等待任一子代理回执并核对后补派`;
    } else if (freeCandidate) {
      nextAction = 'continue';
    } else if (heldConfirms.length) {
      nextAction = 'stop';
      notice = f_waitingAnalysisNotice(heldConfirms);
    } else if (activeRuns.length > 0) {
      // BUG-20261204-001：还有在途未回执时核对应等待回执（needs_attention），不得误报本轮已处理完毕
      nextAction = 'needs_attention';
      notice = `在途 ${activeRuns.length} 项（${activeRuns.map((r) => r.itemId).join('、')}）：等待子代理回执并核对后再补派`;
    } else {
      nextAction = 'stop';
      notice = '本轮队列已处理完毕：实时队列已取空，可启动新一轮';
    }
  }
  return {
    version: 1,
    status: loop.aborted ? 'aborted' : (activeRuns.length ? 'running' : 'idle'),
    currents: activeRuns.map((r) => ({ runId: r.runId, itemId: r.itemId, owner: r.owner, phase: r.phase, at: r.createdAt })),
    counts: f_refineLoopCounts(dataDir),
    nextAction,
    notice: notice || undefined,
  };
}

// 私有：本轮已回执失败且未被人工重新接受的条目集合（每个条目取最近一条 loop 运行判定，
// 与 f_refineLoopCounts 的终态归并同一方向；i_checkRefineLoop / i_nextRefineItemLoop /
// f_refineLoopCounts 共用同一口径）。
function f_refineLoopFailedItems(dataDir, runs) {
  const failed = new Set();
  const lastRunByItem = new Map();
  for (const r of runs) {
    if (!lastRunByItem.has(r.itemId)) lastRunByItem.set(r.itemId, r);
  }
  for (const [itemId, r] of lastRunByItem) {
    if (r.phase === 'failed' && !f_reacceptedForRerun(dataDir, itemId)) failed.add(itemId);
  }
  return failed;
}

// 分析 loop 领取：与批次版 i_nextRefineItem 同一套锁、工作区与基线口径，只是不再有批次账本——
// 候选实时读取「已接受且未完善」队列（需求优先、最旧优先），回执里没有批次编号。
export function i_nextRefineItemLoop(dataDir, { owner = null } = {}) {
  owner = owner || i_actor();
  f_ensureRefine(dataDir);
  const nextLockPath = path.join(dataDir, 'runtime', '.locks', 'refine-next.lock');
  i_acquireLock(nextLockPath, REFINE_ID_LOCK_STALE_MS, { kind: 'refine-loop-next', owner, at: f_nowIso() });
  try {
    const loop = f_readRefineLoopState(dataDir);
    if (loop.aborted) {
      return { stop: 'aborted', counts: f_refineLoopCounts(dataDir), notice: '任务已终止：不再派发后续项' };
    }
    const heldConfirms = i_waitingAnalyzeConfirms(dataDir);
    const heldByItem = new Set(heldConfirms.map((c) => c.itemId));
    const runs = f_refineLoopRuns(dataDir);
    const activeRuns = runs
      .filter((r) => !f_FINAL_REFINE_PHASES.has(r.phase) && r.phase !== 'interrupted' && !heldByItem.has(r.itemId));
    const parallelLimit = i_refineParallelLimit(dataDir); // REQ-20261216-003：按任务设置生效值
    if (activeRuns.length >= parallelLimit) {
      return {
        stop: 'busy',
        counts: f_refineLoopCounts(dataDir),
        notice: `在途已达 ${parallelLimit}（${activeRuns.map((r) => r.itemId).join('、')}）：等待任一子代理回执并核对（atb refine check）后补派`,
      };
    }
    // 本轮已回执失败且未被人工重新接受的条目不再领取（README 待确认第 2 条口径）
    const failedThisLoop = f_refineLoopFailedItems(dataDir, runs);
    const busy = new Set([...activeRuns.map((r) => r.itemId), ...heldByItem]);
    const projectRootForLoop = i_projectRootOfBoard(dataDir);
    const langWarning = i_manifestLanguageWarning(projectRootForLoop);
    const baseTestingInstructions = i_litenviInstructions(projectRootForLoop, 'refine').join('\n');
    const testingInstructions = langWarning
      ? [langWarning, baseTestingInstructions].filter(Boolean).join('\n')
      : baseTestingInstructions;
    // BUG-20261204-001：领取顺序在「需求优先、最旧优先」之上分三档——①有人工确认续跑记录的条目
    // 优先续跑（对齐批次世界 retryItems 重排队首，REQ-20261129-001）；②尚无终态运行的新候选居中；
    // ③已有终态 loop 运行、经人工驳回/移出计划后重新接受的条目靠后（对齐 REQ-20260907-003 /
    // BUG-20260908-010「重新接受不插队」的既有口径；批次账本取消后按最近一次 loop 运行判定）。
    const lastRunByItem = new Map();
    for (const r of [...runs].reverse()) {
      if (!lastRunByItem.has(r.itemId)) lastRunByItem.set(r.itemId, r);
    }
    const orderedCandidates = i_refineCandidates(dataDir)
      .map((cand) => {
        const prior = confirmRecordOf(dataDir, cand.id);
        const latest = lastRunByItem.get(cand.id);
        const priority = prior && prior.kind === 'analyze' && prior.state === 'confirmed'
          ? 0
          : (!latest || !f_FINAL_REFINE_PHASES.has(latest.phase) ? 1 : 2);
        return { cand, priority };
      })
      .sort((a, b) => a.priority - b.priority)
      .map((entry) => entry.cand);
    for (const cand of orderedCandidates) {
      if (busy.has(cand.id) || failedThisLoop.has(cand.id)) continue;
      let st = null;
      let dir = null;
      try {
        dir = i_resolveItemDir(dataDir, cand.id).dir;
        st = i_readStatus(dir);
      } catch {
        continue; // 条目目录损坏：跳过，不派发
      }
      if (st.status !== 'accepted') continue; // 已流转：自然出局
      // 可写测试代码的分析在领取时就取得条目工作区（与批次版同口径）
      // REQ-20261214-004：是否按 V2 装配（领取即建工作区）按「生效模式」判定——人工指定值
      // 优先，未人工指定回落清单推导
      const projectRoot = i_projectRootOfBoard(dataDir);
      let wtRecord = i_readWorktree(dataDir, cand.id);
      let worktreeDir = null;
      if (wtRecord && !i_worktreeView(dataDir, cand.id)?.valid) continue; // 工作区失效：跳过
      if (wtRecord || i_effectiveLitenviEnabled(projectRoot)) {
        const lockFile = path.join(dataDir, 'runtime', '.locks', `${cand.id}.lock`);
        try {
          i_acquireLock(lockFile, f_REFINE_ITEM_LOCK_STALE_MS, { owner: `refine:${owner}`, at: f_nowIso() });
        } catch {
          continue; // 条目认领锁被其他会话持有
        }
        try {
          i_commitItemDocumentsForPlan({ projectRoot, itemId: cand.id, itemDir: dir, title: st.title });
          wtRecord ||= i_ensureWorktreeForClaim({ dataDir, projectRoot, itemId: cand.id });
          if (wtRecord) worktreeDir = i_worktreeItemDirOf(projectRoot, wtRecord.path, dir);
          else i_releaseLock(lockFile);
        } catch {
          i_releaseLock(lockFile);
          continue;
        }
      }
      // 基线在领取时冻结（与批次版同口径）；loop 运行把基线记在运行记录自身（done 核验读取）
      const baseline = f_docsFingerprint(worktreeDir || dir);
      const existingCaseRefs = f_existingCaseRefsForClaim(dataDir, worktreeDir || dir, cand.id);
      let reserveSnapshot = null;
      try { reserveSnapshot = i_workingTreeSnapshot(wtRecord?.path || projectRoot); } catch { reserveSnapshot = null; }
      const run = f_newRefineRun(dataDir, {
        batchId: null,
        item: { id: cand.id, title: st.title },
        owner,
        mode: 'subagent',
        phase: 'reserved',
        snapshot: reserveSnapshot,
      });
      run.claimBaseline = baseline;
      run.reasons = [...cand.reasons];
      run.existingCaseRefs = existingCaseRefs;
      run.specMapping = { version: 1 };
      f_saveRefineRun(dataDir, run);
      if (worktreeDir) {
        run.worktree = { path: wtRecord.path, state: wtRecord.state || 'parked' };
        f_saveRefineRun(dataDir, run);
      }
      i_setRefineItemState(dataDir, cand.id, 'refining', { runId: run.runId });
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
      return {
        runId: run.runId,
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
    const counts = f_refineLoopCounts(dataDir);
    if (heldConfirms.length) {
      return {
        stop: 'confirm',
        counts,
        notice: f_waitingAnalysisNotice(heldConfirms),
        waiting: heldConfirms.slice(0, 20).map((c) => c.itemId),
      };
    }
    return { stop: 'finished', counts };
  } finally {
    i_releaseLock(nextLockPath);
  }
}

// 分析 loop 调度提示词（与批次版同一构建，领取即开新一轮，不含批次号）。
// REQ-20261216-003：并行上限行按任务设置「AI 分析并发度」生效值生成（缺省 3 时输出与旧口径逐字一致）。
export function i_refineLoopPrompt(dataDir, { projectRoot = null, modelSource = 'follow' } = {}) {
  const root = projectRoot || i_projectRootOfBoard(dataDir);
  return f_buildRefinePrompt({
    projectRoot: root,
    modelSource: modelSource === 'follow' ? 'follow' : (modelSource === 'manual' ? 'manual' : null),
    autoPlan: i_refineAutoPlanOn(dataDir),
    parallelLimit: i_refineParallelLimit(dataDir),
  });
}

// 分析 loop 运行记录分页（面板记录页读取；无批次维度，全量 loop 运行倒序）。
export function i_listRefineLoopRuns(dataDir, { offset = 0, limit = 20 } = {}) {
  const runs = f_refineLoopRuns(dataDir);
  const attemptByRun = new Map();
  const seenPerItem = new Map();
  for (const r of [...runs].reverse()) {
    seenPerItem.set(r.itemId, (seenPerItem.get(r.itemId) || 0) + 1);
    attemptByRun.set(r.runId, seenPerItem.get(r.itemId));
  }
  const records = runs.slice(offset, offset + limit).map((r) => ({
    runId: r.runId,
    itemId: r.itemId,
    title: f_titleOfRun(dataDir, r) || '',
    owner: r.owner,
    result: f_FINAL_REFINE_PHASES.has(r.phase) || r.phase === 'interrupted' || r.phase === 'skipped' ? r.phase : 'in-flight',
    reason: r.reason || null,
    summary: r.summary || null,
    ...(r.worktree ? { worktree: r.worktree } : {}),
    at: r.finishedAt || r.createdAt,
    attempt: attemptByRun.get(r.runId) || 1,
  }));
  return { total: runs.length, records };
}

// 全局看板分析 loop 简报（只读）：有在途运行时给一行运行中简报，否则返回 null。
export function i_refineLoopBrief(dataDir) {
  const check = i_checkRefineLoop(dataDir);
  if (!check.currents || !check.currents.length) return null;
  const cur = check.currents[check.currents.length - 1];
  return {
    kind: 'refine',
    mode: 'subagent',
    status: 'running',
    pauseRequested: false,
    abortRequested: Boolean(f_readRefineLoopState(dataDir).aborted),
    aborted: false,
    createdAt: cur.at,
    lastActivityAt: cur.at,
    current: { itemId: cur.itemId, title: f_titleOfRun(dataDir, { itemId: cur.itemId, itemTitle: null }) || '', owner: cur.owner, createdAt: cur.at },
    counts: { ...check.counts },
  };
}
