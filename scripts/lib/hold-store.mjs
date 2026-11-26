// REQ-20260911-007 待人工决策承接闭环（业务编排层）：
// 声明（declareHold，worker）→ 持久呈现（listHolds / holdDetail，CLI + Status Board）
// → 人工决策（answerHold，人工专属——state-guard 拦 Agent）→ 复工（resumeHold，人工专属）/ 作废（cancelHold）。
// 条目状态机不动：hold 全程条目保持 in-progress；复工经 core.resumeItemToPlanned 专用通路回 planned。
// 事实源：holds/holds.json（hold-states）+ runtime/holds/decisions/<ID>.md（人读留痕，
// BUG-20260918-003 起属应用数据不进 git）。
// 与 blocked/failed 回执正交：worker 声明后仍按既有协议交 blocked 回执，历史语义零改动。

import {
  i_AtbError, i_resolveItemDir, i_readStatus, i_actor, i_resumeItemToPlanned, i_projectRootOfBoard,
} from './core.mjs';
// REQ-20261125-005：声明待人工决策停放工作区（worktree 只依赖 core-base，无循环）
import { i_parkWorktree } from './worktree.mjs';
import {
  i_readHolds, i_holdOf, i_activeHoldOf, i_unansweredCount, i_unansweredIds,
  i_saveHoldRecord, i_archiveHoldRecord, i_renderDecisionsDoc,
  i_HOLD_MAX_QUESTIONS, i_HOLD_TEXT_MAX_CHARS, i_HOLD_STATE_LABEL,
} from './hold-states.mjs';

const f_cleanText = (s) => String(s ?? '').trim();
const f_clipped = (s) => [...f_cleanText(s)].length;

function f_event(kind, by, note = '') {
  return { at: new Date().toISOString(), kind, by: by || 'human', ...(note ? { note } : {}) };
}

// ---------- 声明（worker / 人工均可：存量滞留单由人工补登记） ----------

export function i_declareHold(dataDir, itemId, { questions = [], reason = '', runId = null, by } = {}) {
  const { dir } = i_resolveItemDir(dataDir, itemId); // 不存在在此抛错
  const st = i_readStatus(dir);
  if (st.status !== 'in-progress') {
    throw new i_AtbError(`${itemId} 当前状态 ${st.status} 不能声明待人工决策（仅实施中受阻的 in-progress 条目）`);
  }
  const active = i_activeHoldOf(dataDir, itemId);
  if (active) {
    throw new i_AtbError(
      `${itemId} 已有待人工决策声明（${i_unansweredCount(active)} 项未答，${active.declaredBy || 'worker'} 声明）：` +
      '请先补齐决策并复工，或作废后再声明新一轮'
    );
  }
  const qs = (Array.isArray(questions) ? questions : [questions]).map(f_cleanText).filter(Boolean);
  if (!qs.length) throw new i_AtbError('声明必须携带至少一个决策问题（--question，可重复传入）');
  if (qs.length > i_HOLD_MAX_QUESTIONS) throw new i_AtbError(`决策问题最多 ${i_HOLD_MAX_QUESTIONS} 项（收到 ${qs.length} 项）`);
  for (const q of qs) {
    if (!f_clipped(q)) throw new i_AtbError('决策问题不能为空');
    if (f_clipped(q) > i_HOLD_TEXT_MAX_CHARS) throw new i_AtbError(`决策问题过长（≤${i_HOLD_TEXT_MAX_CHARS} 字）：${q.slice(0, 20)}…`);
  }
  reason = f_cleanText(reason);
  if (f_clipped(reason) > i_HOLD_TEXT_MAX_CHARS) throw new i_AtbError(`reason 过长（≤${i_HOLD_TEXT_MAX_CHARS} 字）`);
  if (runId != null) {
    runId = f_cleanText(runId) || null;
    if (runId && runId.length > 64) throw new i_AtbError('runId 过长（≤64 字符）');
  }
  const who = by || i_actor();
  // 上一轮已终态（resumed/cancelled/closed-done）→ 归档后开新一轮
  if (i_holdOf(dataDir, itemId)) i_archiveHoldRecord(dataDir, itemId);
  const round = (i_readHolds(dataDir).archived[itemId] || []).length + 1;
  const now = new Date().toISOString();
  const rec = {
    state: 'holding',
    round,
    itemId,
    declaredAt: now,
    declaredBy: who,
    runId: runId || null,
    reason: reason || null,
    questions: qs.map((text, i) => ({
      id: `q${i + 1}`, text, answer: null, answeredAt: null, answeredBy: null, note: null,
    })),
    events: [f_event('declared', who, reason || undefined)],
  };
  i_saveHoldRecord(dataDir, itemId, rec);
  i_renderDecisionsDoc(dataDir, itemId, st.title);
  // REQ-20261125-005：声明待人工决策即停放工作区（SPEC-04 手工流程的停放）——改动提交到
  // 书签分支、工作区目录保留，等决策复工后继续。停放失败不阻断声明（现场仍在磁盘上），
  // 原因记入工作区记录，由 CLI / 详情如实呈现。
  try {
    i_parkWorktree({ dataDir, projectRoot: i_projectRootOfBoard(dataDir), itemId, reason: reason || '待人工决策' });
  } catch (e) {
    // park 内部永不抛错；此处兜底防意外形态阻断声明——记录不吞
    console.warn(`待人工决策停放工作区失败（不阻断声明）：${e.message}`);
  }
  return i_saveHoldRecord(dataDir, itemId, rec);
}

// ---------- 人工决策作答（人工专属；支持部分作答草稿） ----------

export function i_answerHold(dataDir, itemId, { answers = [], by } = {}) {
  const { dir } = i_resolveItemDir(dataDir, itemId);
  const st = i_readStatus(dir);
  const rec = i_activeHoldOf(dataDir, itemId);
  if (!rec) throw new i_AtbError(`${itemId} 没有待答的待人工决策声明（atb hold list 查看）`);
  const list = Array.isArray(answers) ? answers : [answers];
  if (!list.length) throw new i_AtbError('作答必须携带 --q <问题号> --text <答复>（可多次调用逐项作答）');
  const who = by || 'human';
  const byId = new Map(rec.questions.map((q) => [q.id, q]));
  for (const a of list) {
    const q = byId.get(String(a.q || ''));
    if (!q) {
      throw new i_AtbError(`未知决策问题：${a.q}（本单问题号：${rec.questions.map((x) => x.id).join(' / ')}）`);
    }
    const text = f_cleanText(a.text);
    if (!text) throw new i_AtbError(`${q.id} 答复不能为空`);
    if (f_clipped(text) > i_HOLD_TEXT_MAX_CHARS) throw new i_AtbError(`${q.id} 答复过长（≤${i_HOLD_TEXT_MAX_CHARS} 字）`);
    const note = f_cleanText(a.note || '');
    if (f_clipped(note) > i_HOLD_TEXT_MAX_CHARS) throw new i_AtbError(`${q.id} 补充说明过长（≤${i_HOLD_TEXT_MAX_CHARS} 字）`);
    q.answer = text;
    q.note = note || null;
    q.answeredAt = new Date().toISOString();
    q.answeredBy = who;
    rec.events.push(f_event('answered', who, `${q.id} 已答`));
  }
  i_saveHoldRecord(dataDir, itemId, rec);
  i_renderDecisionsDoc(dataDir, itemId, st.title);
  const unanswered = i_unansweredCount(rec);
  return {
    ok: true,
    itemId,
    unanswered,
    total: rec.questions.length,
    ...(unanswered ? { missing: i_unansweredIds(rec) } : { ready: true }),
  };
}

// ---------- 复工（人工专属：决策齐备 → 回 planned 队列） ----------

export function i_resumeHold(dataDir, itemId, { by } = {}) {
  i_resolveItemDir(dataDir, itemId);
  const rec = i_activeHoldOf(dataDir, itemId);
  if (!rec) throw new i_AtbError(`${itemId} 没有活动中的待人工决策声明，无需复工（atb hold list 查看）`);
  const missing = i_unansweredIds(rec);
  if (missing.length) {
    throw new i_AtbError(
      `${itemId} 尚有 ${missing.length} 项决策未答（${missing.join(' / ')}），复工前请补齐` +
      `（atb hold answer ${itemId} --q <问题号> --text <答复>；问题清单见 atb hold show ${itemId}）`
    );
  }
  const who = by || 'human';
  const st = i_resumeItemToPlanned(dataDir, itemId, {
    by: who,
    note: `待人工决策复工（第 ${rec.round || 1} 轮决策已补齐，回已计划队列）`,
  });
  rec.state = 'resumed';
  rec.events.push(f_event('resumed', who, '决策补齐，复工回已计划（planned）'));
  i_saveHoldRecord(dataDir, itemId, rec);
  i_renderDecisionsDoc(dataDir, itemId, st.title);
  return { ok: true, itemId, status: st.status, runId: rec.runId || null };
}

// ---------- 作废（人工专属：按其他方式处理，声明闭环、条目状态不动） ----------

export function i_cancelHold(dataDir, itemId, { note = '', by } = {}) {
  const { dir } = i_resolveItemDir(dataDir, itemId);
  const rec = i_activeHoldOf(dataDir, itemId);
  if (!rec) throw new i_AtbError(`${itemId} 没有活动中的待人工决策声明，无需作废`);
  note = f_cleanText(note);
  if (f_clipped(note) > i_HOLD_TEXT_MAX_CHARS) throw new i_AtbError(`note 过长（≤${i_HOLD_TEXT_MAX_CHARS} 字）`);
  const who = by || 'human';
  rec.state = 'cancelled';
  rec.events.push(f_event('cancelled', who, note || '人工作废声明（条目状态不变，按其他方式处理）'));
  i_saveHoldRecord(dataDir, itemId, rec);
  i_renderDecisionsDoc(dataDir, itemId, i_readStatus(dir).title);
  return { ok: true, itemId, state: rec.state };
}

// ---------- 呈现（CLI 清单 / Status Board 聚合，只读） ----------

function f_viewRecord(dataDir, rec) {
  let title = '';
  let status = '';
  try {
    const st = i_readStatus(i_resolveItemDir(dataDir, rec.itemId).dir);
    title = st.title || '';
    status = st.status;
  } catch {
    title = ''; // 条目已删除：标题与状态按账面（空值）呈现
    status = '';
  }
  return {
    itemId: rec.itemId,
    title,
    status,
    state: rec.state,
    stateLabel: i_HOLD_STATE_LABEL[rec.state] || rec.state,
    round: rec.round || 1,
    declaredAt: rec.declaredAt,
    declaredBy: rec.declaredBy,
    runId: rec.runId || null,
    reason: rec.reason || null,
    questions: rec.questions.map((q) => ({
      id: q.id, text: q.text,
      answer: q.answer || null, answeredAt: q.answeredAt || null, answeredBy: q.answeredBy || null, note: q.note || null,
    })),
    total: rec.questions.length,
    unanswered: i_unansweredCount(rec),
    updatedAt: rec.updatedAt || rec.declaredAt,
  };
}

// 活动清单（缺省仅 holding；all=true 含各终态最近一轮），最早声明在前（等待最久优先）
export function i_listHolds(dataDir, { all = false } = {}) {
  const holds = i_readHolds(dataDir);
  let recs = Object.values(holds.items);
  if (!all) recs = recs.filter((r) => r.state === 'holding');
  recs.sort((a, b) => String(a.declaredAt || '').localeCompare(String(b.declaredAt || '')) || String(a.itemId).localeCompare(b.itemId));
  return { count: recs.length, items: recs.map((r) => f_viewRecord(dataDir, r)) };
}

export function i_holdDetail(dataDir, itemId) {
  const rec = i_holdOf(dataDir, itemId);
  if (!rec) throw new i_AtbError(`${itemId} 没有待人工决策记录（atb hold list 查看全部）`);
  const view = f_viewRecord(dataDir, rec);
  const holds = i_readHolds(dataDir);
  view.events = (rec.events || []).slice();
  view.archivedRounds = (holds.archived[itemId] || []).length;
  return view;
}

// 已等待时长的可读文案（CLI / 面板共用口径）
export function i_waitingText(declaredAt, now = new Date()) {
  const t = Date.parse(declaredAt || '');
  if (!Number.isFinite(t)) return '—';
  let s = Math.max(0, Math.floor((now.getTime() - t) / 1000));
  if (s < 60) return '刚刚';
  const m = Math.floor(s / 60); s %= 60;
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  if (d >= 1) return `${d} 天 ${h % 24} 小时`;
  if (h >= 1) return `${h} 小时 ${m % 60} 分`;
  return `${m} 分`;
}
