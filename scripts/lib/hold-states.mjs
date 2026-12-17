// REQ-20260911-007 受阻待人工决策条目的执行层账本（hold 三段：声明 → 人工决策 → 复工）。
// 存储：<dataDir>/holds/holds.json → { version, items: { [itemId]: rec }, archived: { [itemId]: rec[] } }
// 约束：只落执行账本（holds/，不进版本控制），不写条目 status.json（状态机铁律，state-guard 保护）；
// 条目状态保持 in-progress，复工（in-progress → planned）走 hold-store → core.resumeItemToPlanned
// 专用通路（人工触发，不进通用 TRANSITIONS）。本模块被 core.mjs 引用（claim / 确认完成防呆钩子），
// 故不得反向 import core（避免循环依赖）——与 refine-states.mjs 同构的最小自包含实现。

import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';

// 记录状态：holding=活动（待人工决策）→ resumed（已复工）/ cancelled（已作废）/ closed-done（答完或 force 后随确认完成闭环）

export const i_HOLD_STATE_LABEL = {
  holding: '待人工决策',
  resumed: '已复工',
  cancelled: '已作废',
  'closed-done': '随完成闭环',
};
export const i_HOLD_MAX_QUESTIONS = 20;
export const i_HOLD_TEXT_MAX_CHARS = 200; // 问题 / 原因 / 补充说明等短文本上限（与 REASON_MAX_CHARS 同口径）
export const i_HOLD_ANSWER_MAX_CHARS = 2000; // REQ-20261217-011：单题人工答复上限（同一题保留更长决策答复）

function f_holdsFile(dataDir) {
  return path.join(dataDir, 'runtime', 'holds', 'holds.json');
}

function f_writeJsonAtomic(file, obj) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

// 幂等初始化：目录 + .gitignore（执行账本不进版本控制；与 refine 同口径）
function f_ensureLedger(dataDir) {
  fs.mkdirSync(path.join(dataDir, 'runtime', 'holds'), { recursive: true });
  const gi = path.join(dataDir, 'runtime', '.gitignore');
  let cur = '';
  try { cur = fs.readFileSync(gi, 'utf8'); } catch { cur = ''; } // .gitignore 缺失：视为空文件，由下方统一补写
  if (!cur.split('\n').includes('holds/')) {
    fs.writeFileSync(gi, cur.replace(/\n*$/, '\n') + 'holds/\n');
  }
}

export function i_readHolds(dataDir) {
  try {
    const j = JSON.parse(fs.readFileSync(f_holdsFile(dataDir), 'utf8'));
    if (j && typeof j === 'object') {
      return {
        version: 1,
        items: j.items && typeof j.items === 'object' ? j.items : {},
        archived: j.archived && typeof j.archived === 'object' ? j.archived : {},
      };
    }
  } catch {
    return { version: 1, items: {}, archived: {} }; // 账本缺失/损坏：视为无记录
  }
  return { version: 1, items: {}, archived: {} };
}

function f_writeHolds(dataDir, holds) {
  f_ensureLedger(dataDir);
  f_writeJsonAtomic(f_holdsFile(dataDir), holds);
}

// 条目当前（最近一轮）hold 记录；无记录返回 null
export function i_holdOf(dataDir, itemId) {
  return i_readHolds(dataDir).items[itemId] || null;
}

// 活动记录（state=holding）：claim 防呆 / 确认完成防呆 / 聚合视图的判定口径
export function i_activeHoldOf(dataDir, itemId) {
  const rec = i_holdOf(dataDir, itemId);
  return rec && rec.state === 'holding' ? rec : null;
}

export function i_unansweredCount(rec) {
  if (!rec || !Array.isArray(rec.questions)) return 0;
  return rec.questions.filter((q) => q.answer == null || !String(q.answer).trim()).length;
}

export function i_unansweredIds(rec) {
  if (!rec || !Array.isArray(rec.questions)) return [];
  return rec.questions.filter((q) => q.answer == null || !String(q.answer).trim()).map((q) => q.id);
}

// 保存（整体替换该条目记录；调用方保证结构合法——hold-store 负责校验）
export function i_saveHoldRecord(dataDir, itemId, rec) {
  const holds = i_readHolds(dataDir);
  holds.items[itemId] = { ...rec, updatedAt: new Date().toISOString() };
  f_writeHolds(dataDir, holds);
  return holds.items[itemId];
}

// 当前轮终态归档（新一轮声明前调用）：旧记录移入 archived[itemId]（保留全部历史轮次）
export function i_archiveHoldRecord(dataDir, itemId) {
  const holds = i_readHolds(dataDir);
  const cur = holds.items[itemId];
  if (!cur) return holds;
  holds.archived[itemId] = [...(holds.archived[itemId] || []), cur];
  delete holds.items[itemId];
  f_writeHolds(dataDir, holds);
  return holds;
}

// 活动记录条数（聚合视图计数用）


// ---------- 条目决策记录文档（BUG-20260918-003：runtime/holds/decisions/<ID>.md） ----------
// 人读留痕属应用数据，迁至 runtime 域（与事实源 holds.json 同域，不进 git）；由 hold 机制在
// 每次声明 / 作答 / 复工 / 作废 / 闭环后整体重渲染。本模块保持自包含不 import core。

// 留痕文档路径（runtime 域；测试 / CLI 提示与实现共用同一口径）
function f_decisionsDocFile(dataDir, itemId) {
  return path.join(dataDir, 'runtime', 'holds', 'decisions', `${itemId}.md`);
}

function f_questionRow(q) {
  const answered = q.answer != null && String(q.answer).trim();
  const cells = [
    q.id,
    String(q.text || ''),
    answered ? '✓ 已答' : '○ 未答',
    answered ? String(q.answer) : '（待人工答复）',
    q.note ? String(q.note) : '—',
    answered ? `${String(q.answeredAt || '').slice(0, 16).replace('T', ' ')} · ${q.answeredBy || '?'}` : '—',
  ];
  return `| ${cells.join(' | ')} |`;
}

function f_roundSection(rec, { current = false } = {}) {
  const lines = [];
  const label = i_HOLD_STATE_LABEL[rec.state] || rec.state;
  lines.push(`## 第 ${rec.round || 1} 轮${current ? '（当前）' : ''} · ${label}`);
  lines.push('');
  lines.push(`- 声明：${rec.declaredAt || '?'}（${rec.declaredBy || '?'}）${rec.runId ? ` · 运行 ${rec.runId}` : ''}`);
  if (rec.reason) lines.push(`- 原因：${rec.reason}`);
  const n = i_unansweredCount(rec);
  lines.push(`- 问题 ${rec.questions.length} 项：已答 ${rec.questions.length - n} · 未答 ${n}`);
  lines.push('');
  lines.push('| # | 问题 | 状态 | 人工答复 | 补充说明 | 作答 |');
  lines.push('| -- | ---- | ---- | -------- | -------- | ---- |');
  for (const q of rec.questions) lines.push(f_questionRow(q));
  lines.push('');
  if (Array.isArray(rec.events) && rec.events.length) {
    lines.push('事件留痕：');
    for (const e of rec.events) {
      lines.push(`- ${String(e.at || '').slice(0, 19).replace('T', ' ')} ${e.kind}${e.by ? `（${e.by}）` : ''}${e.note ? `：${e.note}` : ''}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

export function i_renderDecisionsDoc(dataDir, itemId, title) {
  const holds = i_readHolds(dataDir);
  const cur = holds.items[itemId] || null;
  const past = holds.archived[itemId] || [];
  if (!cur && !past.length) return false;
  const parts = [
    `# 人工决策记录 — ${itemId} ${title || ''}`,
    '',
    '> 由 atb hold 机制维护：worker 声明待人工决策 → 人工补决策 → 复工 / 闭环全程留痕（属应用数据，落 runtime 不进 git）。请勿手改。',
    '',
  ];
  if (cur) parts.push(f_roundSection(cur, { current: true }));
  if (past.length) {
    parts.push('## 历史轮次');
    parts.push('');
    for (const rec of past) parts.push(f_roundSection(rec), '');
  }
  try {
    const file = f_decisionsDocFile(dataDir, itemId);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, parts.join('\n').replace(/\n*$/, '\n'));
    return true;
  } catch {
    return false; // 文档写失败不阻断账本操作（账本是事实源）
  }
}
