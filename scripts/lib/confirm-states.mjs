// REQ-20260914-001 自动提交不完整挂起 / AI 分析挂起 —— 挂起确认账本原语（confirm-states）。
// 自包含最小实现（仅 fs/path，不 import core），与 hold-states.mjs 同构：本模块被
// core.mjs（claim 防呆钩子）引用，故不得反向 import core / batch / refine（避免循环依赖）。
// 存储：<dataDir>/confirms/confirms.json → { version, items: { [itemId]: rec }, archived: { [itemId]: rec[] } }
// 约束：只落执行账本（confirms/，不进版本控制），不写条目 status.json（状态机铁律）；
// 挂起期间条目保持 in-progress（开发，已上报待人工确认）或 accepted（分析），状态机零改动。
//
// 记录两型（kind / blockType）：
//   develop / commit   —— 自动提交不完整（归属不明 pendingManual、test/业务组暂扣 heldGroups、
//                         提交失败、无快照无法归因等）：只挂起当前条目的收口，队列继续派发
//                         其他条目（REQ-20261129-001），人工「重新核验 / 保持挂起 / 确认并继续」
//                         闭环后该条目从收口环节继续；
//   analyze / analysis —— AI 分析遇到必须人工确认的问题（歧义/方案选择/信息缺失）：只挂起当前
//                         条目，队列继续领取后面的条目（REQ-20261129-001），人工逐项作答
//                         （支持草稿）后「确认并继续」把答案回传、该条目优先续跑。
// 状态机：waiting（活动：待人工确认）→ resolved（开发：确认+补交+核验通过闭环）/
//   confirmed（分析：答案齐备已回传续跑）→ closed-done（分析收尾闭环）；
//   cancelled 为人工作废；closed-deleted 为条目删除后的关闭终态（BUG-20261218-023）。
//   新一轮声明前旧记录整体归档（保留全部历史轮次）。

import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';




export const i_CONFIRM_STATE_LABEL = {
  waiting: '待人工确认',
  confirmed: '已确认续跑',
  resolved: '已确认恢复',
  'closed-done': '随完成闭环',
  cancelled: '已作废',
  'closed-deleted': '条目已删除',
};
export const i_BLOCK_TYPE_LABEL = {
  commit: '待人工确认提交',
  analysis: '待人工确认分析',
};
export const i_KIND_LABEL = { develop: 'AI 开发', analyze: 'AI 分析' };
export const i_REASON_MAX_CHARS = 200; // 挂起原因短句上限（与批次回执 reason 同口径）
export const i_CONFIRM_TEXT_MAX_CHARS = 400; // 问题 / 背景 / 处理说明共用短文本上限
export const i_CONFIRM_MAX_QUESTIONS = 20;

// BUG-20260915-004 挂起原因保头保尾截断：超限时保留头段（现象开头：命令与路径前缀）与
// 尾段（结论段，如 index.lock': File exists / 已提交 N 组），中段以省略号衔接——不再
// slice 拦腰截断把报错中段整段丢掉；完整原文由 errorFull / 运行明细另存，展示层折叠查看。
export function i_clipReasonKeepEnds(text, maxChars) {
  const s = String(text ?? '');
  const chars = [...s];
  const max = Math.max(20, Math.floor(Number(maxChars) || 0));
  if (chars.length <= max) return s;
  const mark = '……';
  const tailLen = Math.max(8, Math.floor((max - mark.length) * 0.4));
  const headLen = max - mark.length - tailLen;
  return `${chars.slice(0, headLen).join('')}${mark}${chars.slice(chars.length - tailLen).join('')}`;
}

function f_confirmsFile(dataDir) {
  return path.join(dataDir, 'runtime', 'confirms', 'confirms.json');
}

function f_writeJsonAtomic(file, obj) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

// 幂等初始化：目录 + .gitignore（执行账本不进版本控制；与 holds/refine 同口径）
function f_ensureLedger(dataDir) {
  fs.mkdirSync(path.join(dataDir, 'runtime', 'confirms'), { recursive: true });
  const gi = path.join(dataDir, 'runtime', '.gitignore');
  let cur = '';
  try { cur = fs.readFileSync(gi, 'utf8'); } catch { cur = ''; } // .gitignore 缺失：视为空文件，由下方统一补写
  if (!cur.split('\n').includes('confirms/')) {
    fs.writeFileSync(gi, cur.replace(/\n*$/, '\n') + 'confirms/\n');
  }
}

export function i_readConfirms(dataDir) {
  try {
    const j = JSON.parse(fs.readFileSync(f_confirmsFile(dataDir), 'utf8'));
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

function f_writeConfirms(dataDir, confirms) {
  f_ensureLedger(dataDir);
  f_writeJsonAtomic(f_confirmsFile(dataDir), confirms);
}

// 条目当前（最近一轮）挂起确认记录；无记录返回 null
export function i_confirmOf(dataDir, itemId) {
  return i_readConfirms(dataDir).items[itemId] || null;
}

// 活动记录（waiting；分析已确认续跑的 confirmed 仍是活动轮——续跑未收尾前不得开新一轮）
export function i_activeConfirmOf(dataDir, itemId) {
  const rec = i_confirmOf(dataDir, itemId);
  return rec && (rec.state === 'waiting' || rec.state === 'confirmed') ? rec : null;
}

// 项目级活动记录（队列守卫用）：按 kind 过滤，最早声明在前






// 队列/认领守卫口径（比 active 更窄）：只看 state=waiting——
//   · develop：resolved 已闭环不阻塞；confirmed 不存在于 develop 轮；
//   · analyze：confirmed 表示答案已回传、条目已重排队首续跑——队列必须能派发该条目
//     （续跑未收尾期间下一条本就轮不到；不能因 confirmed 记录暂停整队）。
function f_waitingConfirms(dataDir, kind = null) {
  let recs = Object.values(i_readConfirms(dataDir).items).filter((r) => r.state === 'waiting');
  if (kind) recs = recs.filter((r) => r.kind === kind);
  recs.sort((a, b) =>
    String(a.declaredAt || '').localeCompare(String(b.declaredAt || '')) ||
    String(a.itemId || '').localeCompare(String(b.itemId || '')));
  return recs;
}

// 内部：全部「待人工确认提交」记录（waiting，最早声明在前）。REQ-20261129-001 起队列派发
// 不再被单条挂起拦住：领取时跳过挂着确认记录的条目，只在没有可派发条目时按这份清单如实
// 提示还剩几项待确认。
export function i_waitingDevelopConfirms(dataDir) {
  return f_waitingConfirms(dataDir, 'develop');
}

// 内部：全部「待人工确认分析」记录（waiting，最早声明在前）——分析队列据此判定哪些条目
// 在等人（不占并行槽位、不可再领取）以及只剩待确认项时的提示。
export function i_waitingAnalyzeConfirms(dataDir) {
  return f_waitingConfirms(dataDir, 'analyze');
}

// 私有：停止提示里的待确认编号清单——「A、B、C」，超过 20 项时只列前 20 项并加「等」
//（核对响应有 2 KiB 上限，挂起条目数不设上限，不能让提示把响应撑爆）。
function f_waitingIdsText(recs) {
  const shown = recs.slice(0, 20).map((r) => r.itemId).join('、');
  return recs.length > 20 ? `${shown} 等` : shown;
}

// 内部：没有可派发条目、只剩待人工确认项时的停止提示（队列 next / check 两处共用，逐字一致）：
// 「<标题>：共 N 项（编号…）；<最早声明一条的原因>；<处理入口>」。
export function i_waitingConfirmNotice(title, recs, entrance) {
  if (!recs.length) return '';
  const first = recs[0];
  return `${title}：共 ${recs.length} 项（${f_waitingIdsText(recs)}）；${first.reason || '存在待人工确认事项'}；${entrance}`;
}

// 保存（整体替换该条目记录；调用方保证结构合法——confirm-store 负责校验）
export function i_saveConfirmRecord(dataDir, itemId, rec) {
  const confirms = i_readConfirms(dataDir);
  confirms.items[itemId] = { ...rec, updatedAt: new Date().toISOString() };
  f_writeConfirms(dataDir, confirms);
  return confirms.items[itemId];
}

// 当前轮终态归档（新一轮声明前调用）：旧记录移入 archived[itemId]
export function i_archiveConfirmRecord(dataDir, itemId) {
  const confirms = i_readConfirms(dataDir);
  const cur = confirms.items[itemId];
  if (!cur) return confirms;
  confirms.archived[itemId] = [...(confirms.archived[itemId] || []), cur];
  delete confirms.items[itemId];
  f_writeConfirms(dataDir, confirms);
  return confirms;
}



// BUG-20261128-004 进入已计划时的分析确认闭环（i_setStatus / 待人工决策复工通路调用）：
// 条目人工进入「已计划」时，本条目「已确认续跑」（confirmed）的分析记录随完成闭环
//（closed-done），事件留痕说明是随进入已计划闭环；问题与作答原样保留可追溯。
// 幂等：非 confirmed（waiting / 已闭环 / 已作废 / 开发类记录）直接返回 false，不写任何东西。
export function i_closeAnalysisConfirmOnPlan(dataDir, itemId, { by = 'human' } = {}) {
  const rec = i_confirmOf(dataDir, itemId);
  if (!rec || rec.kind !== 'analyze' || rec.state !== 'confirmed') return false;
  const closed = {
    ...rec,
    state: 'closed-done',
    events: [...(rec.events || []), {
      at: new Date().toISOString(),
      kind: 'closed-done',
      by: by || 'human',
      note: '人工把条目置为已计划，随进入已计划闭环（续跑分析未收尾的残留闭环出口）',
    }],
  };
  i_saveConfirmRecord(dataDir, itemId, closed);
  i_renderConfirmDoc(dataDir, itemId, closed.title);
  return true;
}

// BUG-20261218-023 条目删除后的确认关闭（core.i_deleteItem 删除成功后调用，终端与看板两个
// 删除入口共用同一实现）：条目名下仍活动（waiting 未作答 / confirmed 已确认续跑未收尾）的
// 挂起确认记录随删除关闭（closed-deleted），不再计入待人工确认活动列表——已删除条目的卡片
// 不能继续出现在面板与 CLI 清单里；问题清单、人工答复与此前事件原样保留可追溯，最后一条
// 事件说明「条目已删除」即关闭原因。记录不删除、不归档，留在 items 里经 --all / 详情可查。
// 幂等：没有记录、或记录已是任一终态（resolved / cancelled / closed-done / closed-deleted）
// 时不写任何东西、不重复追加关闭事件，返回 false；仅本次发生 waiting/confirmed → 关闭时
// 返回 true。本原语不抛业务错误——删除主流程已成功，关闭失败只影响呈现，不回滚删除。
export function i_closeConfirmOnItemDeleted(dataDir, itemId, { by = 'human' } = {}) {
  const rec = i_confirmOf(dataDir, itemId);
  if (!rec) return false;
  if (rec.state !== 'waiting' && rec.state !== 'confirmed') return false;
  const closed = {
    ...rec,
    state: 'closed-deleted',
    events: [...(rec.events || []), {
      at: new Date().toISOString(),
      kind: 'closed-deleted',
      by: by || 'human',
      note: '条目已删除，确认记录随条目删除关闭（历史问题与答复保留）',
    }],
  };
  i_saveConfirmRecord(dataDir, itemId, closed);
  i_renderConfirmDoc(dataDir, itemId, closed.title);
  return true;
}

// BUG-20261128-006 作废一条「待人工确认提交」记录：waiting → cancelled（人工作废终态）。
// 背景：cancelled 终态和「已作废」文案早已定义，却没有任何入口能把记录置为它——条目被退回
// 已计划后挂起记录仍然 waiting，批次核对、派发与认领继续把它当成有效的队列挂起，整个项目的
// 队列被一条已经没人处理的记录卡死。作废只表示「不再阻塞」，不代表提交已完整：原因、Git 失败
// 摘要与完整原文、此前所有事件原样保留，记录不删除、不归档，只追加一条 cancelled 事件。
// 幂等：已是 cancelled 不重复追加事件。本原语不抛业务错误——无记录 / 非提交挂起 / 已闭环时
// 不写任何东西，由返回值的 outcome 说明，调用方（core 退回已计划、服务端解除挂起接口）据此
// 决定如何提示。返回 { outcome, batchId }，outcome 取值：
//   cancelled（本次作废）| already-cancelled（幂等）| missing | not-commit | closed
export function i_cancelCommitConfirm(dataDir, itemId, { by = 'human', note = '' } = {}) {
  const rec = i_confirmOf(dataDir, itemId);
  if (!rec) return { outcome: 'missing', batchId: null };
  if (rec.kind !== 'develop') return { outcome: 'not-commit', batchId: rec.batchId || null };
  if (rec.state === 'cancelled') return { outcome: 'already-cancelled', batchId: rec.batchId || null };
  if (rec.state !== 'waiting') return { outcome: 'closed', state: rec.state, batchId: rec.batchId || null };
  const text = String(note || '').trim();
  const cancelled = {
    ...rec,
    state: 'cancelled',
    events: [...(rec.events || []), {
      at: new Date().toISOString(),
      kind: 'cancelled',
      by: by || 'human',
      note: text || '人工作废：解除挂起，队列恢复派发（未核验、未补交，条目状态不变）',
    }],
  };
  i_saveConfirmRecord(dataDir, itemId, cancelled);
  i_renderConfirmDoc(dataDir, itemId, cancelled.title);
  return { outcome: 'cancelled', batchId: cancelled.batchId || null };
}

// ---------- BUG-20260915-008 核验/确认异步任务账本（服务进程运行态持久化） ----------
// <dataDir>/confirms/tasks.json → { version, tasks: { [itemId]: task } }（每条目仅最近一次任务）。
// 背景：verify/continue 的测试复验原先用 spawnSync 同步执行，测试期间整个服务事件循环
// 停摆（面板冻结数分钟）。改异步后任务运行态落此账本：前端 2 秒轮询读进度（阶段/开始
// 时间/超时上限）；同条目互斥以本账本 running 状态为准；服务重启时遗留 running 任务由
// 恢复逻辑标记 interrupted——不出现「测试跑完但确认没落账」的中间态（挂起保持 waiting）。
// REQ-20261101-001：任务记录可带可选字段 testProgress = { seq, pass, fail, recent: [{ name, ok }] }
//（测试执行器识别到的 TAP 用例进度：seq = 已见用例数，recent 为最近 8 条；首条立即落账、其后
// 节流写入，任务终态时并入同一次写入）。只做展示，不参与互斥、恢复与过期写回守卫的判定。
function f_confirmTasksFile(dataDir) {
  return path.join(dataDir, 'runtime', 'confirms', 'tasks.json');
}

export function i_readConfirmTasks(dataDir) {
  try {
    const j = JSON.parse(fs.readFileSync(f_confirmTasksFile(dataDir), 'utf8'));
    if (j && typeof j === 'object' && j.tasks && typeof j.tasks === 'object') {
      return { version: 1, tasks: j.tasks };
    }
  } catch {
    return { version: 1, tasks: {} }; // 任务账本缺失/损坏：视为无任务
  }
  return { version: 1, tasks: {} };
}

// 保存/覆盖单条任务（整体替换该条目任务记录；调用方保证结构合法）
export function i_saveConfirmTask(dataDir, task) {
  const ledger = i_readConfirmTasks(dataDir);
  ledger.tasks[task.itemId] = task;
  f_ensureLedger(dataDir);
  f_writeJsonAtomic(f_confirmTasksFile(dataDir), ledger);
  return ledger.tasks[task.itemId];
}

// 条目最近一次任务（running / done / failed / interrupted）；无任务返回 null
export function i_confirmTaskOf(dataDir, itemId) {
  return i_readConfirmTasks(dataDir).tasks[itemId] || null;
}

// ---------- 分析问题口径 ----------

export function i_unansweredRequired(rec) {
  if (!rec || !Array.isArray(rec.questions)) return [];
  return rec.questions
    .filter((q) => q.required !== false)
    .filter((q) => q.answer == null || !String(q.answer).trim())
    .map((q) => q.id);
}

export function i_answeredCount(rec) {
  if (!rec || !Array.isArray(rec.questions)) return 0;
  return rec.questions.filter((q) => q.answer != null && String(q.answer).trim()).length;
}

// 问题与文档版本绑定（C19：新一轮声明/文档被改即过期）：轮次 + 声明时间 + 文档指纹
export function i_questionsVersionOf(rec) {
  return `r${rec.round || 1}@${rec.declaredAt}@${rec.docsFingerprint || ''}`;
}

// ---------- 条目确认记录文档（BUG-20260918-003：runtime/confirms/confirmations/<ID>.md） ----------
// 人读留痕属应用数据，迁至 runtime 域（与事实源 confirms.json 同域，不进 git）——事件级留痕
// 每次重写不再产生工作区未提交变更，消除「候选路径永远差一个未入库」的自指循环。
// 由 confirm 机制在声明 / 作答 / 核验 / 确认 / 恢复 / 作废后整体重渲染（与 hold 的 decisions.md 同口径）。

// 留痕文档路径（runtime 域；测试 / CLI 提示与实现共用同一口径）
function f_confirmationsDocFile(dataDir, itemId) {
  return path.join(dataDir, 'runtime', 'confirms', 'confirmations', `${itemId}.md`);
}

function f_eventLine(e) {
  return `- ${String(e.at || '').slice(0, 19).replace('T', ' ')} ${e.kind}${e.by ? `（${e.by}）` : ''}${e.note ? `：${String(e.note).slice(0, 120)}` : ''}`;
}

function f_commitFilesSection(rec) {
  const lines = [];
  if (Array.isArray(rec.committedGroups) && rec.committedGroups.length) {
    lines.push('- 已提交分组：');
    for (const g of rec.committedGroups) {
      lines.push(`  - ${g.kind}：${g.subject || ''}（${(g.hash || '').slice(0, 10)}，${(g.paths || []).length} 个路径）`);
    }
  }
  if (Array.isArray(rec.pendingManual) && rec.pendingManual.length) {
    lines.push(`- 待人工核对路径（${rec.pendingManual.length}）：${rec.pendingManual.join('、')}`);
  }
  if (rec.heldGroups) {
    const held = [...(rec.heldGroups.test || []), ...(rec.heldGroups.biz || [])];
    if (held.length) lines.push(`- 暂扣待补交路径（${held.length}）：${held.join('、')}`);
  }
  if (rec.supplement && Array.isArray(rec.supplement.commits) && rec.supplement.commits.length) {
    lines.push(`- 人工确认补交：${rec.supplement.commits.map((c) => `${(c.hash || '').slice(0, 10)} ${c.subject || ''}`).join('；')}`);
  }
  if (rec.verify && rec.verify.lastCheckAt) {
    lines.push(`- 最近核验：${String(rec.verify.lastCheckAt).slice(0, 19).replace('T', ' ')} ${rec.verify.ok ? '通过' : '未通过'}`);
    for (const r of rec.verify.reasons || []) lines.push(`  - ${r}`);
  }
  if (rec.keepNote) lines.push(`- 保持挂起说明：${rec.keepNote}`);
  // BUG-20260915-003：失败现场保留完整原始错误（截断的历史错误如实说明信息不足）
  if (rec.error) {
    lines.push(`- Git 失败摘要：${rec.error.summary || '（无摘要）'}`);
    lines.push(rec.error.full
      ? `- Git 失败完整错误（保留原始输出用于诊断）：${rec.error.full}`
      : '- Git 失败完整错误：登记前已被截断且无原始日志可回溯（信息不足，不据此推断原因）');
  }
  return lines;
}

function f_analysisQuestionsSection(rec) {
  const lines = [];
  if (rec.background) lines.push(`- 背景：${rec.background}`);
  lines.push(`- 问题 ${rec.questions.length} 项：已答 ${i_answeredCount(rec)} · 必答未答 ${i_unansweredRequired(rec).length}`);
  lines.push('');
  lines.push('| # | 问题 | 必答 | 选项 | 人工答复 | 作答 |');
  lines.push('| -- | ---- | ---- | ---- | -------- | ---- |');
  for (const q of rec.questions) {
    const opts = (q.options || []).map((o) => o.label + (o.recommended ? '（推荐）' : '')).join(' / ');
    const answered = q.answer != null && String(q.answer).trim();
    const cells = [
      q.id,
      String(q.text || ''),
      q.required === false ? '否' : '是',
      opts || '—',
      answered ? String(q.answer) : '（待人工答复）',
      answered ? `${String(q.answeredAt || '').slice(0, 16).replace('T', ' ')} · ${q.answeredBy || '?'}` : '—',
    ];
    lines.push(`| ${cells.join(' | ')} |`);
  }
  return lines;
}

function f_roundSection(rec, { current = false } = {}) {
  const label = i_CONFIRM_STATE_LABEL[rec.state] || rec.state;
  const blockLabel = i_BLOCK_TYPE_LABEL[rec.blockType] || rec.blockType;
  const lines = [];
  lines.push(`## 第 ${rec.round || 1} 轮${current ? '（当前）' : ''} · ${label} · ${blockLabel}`);
  lines.push('');
  lines.push(`- 声明：${rec.declaredAt || '?'}（${rec.declaredBy || '?'}）${rec.runId ? ` · 运行 ${rec.runId}` : ''}${rec.legacy ? ' · 历史账本恢复' : ''}`);
  if (rec.reason) lines.push(`- 原因：${rec.reason}`);
  if (rec.kind === 'develop') {
    lines.push('', ...f_commitFilesSection(rec));
  } else {
    lines.push('', ...f_analysisQuestionsSection(rec));
  }
  if (rec.resolvedAt) lines.push(`- 确认恢复：${rec.resolvedAt}`);
  if (rec.confirmedAt) lines.push(`- 答案确认：${rec.confirmedAt}`);
  lines.push('');
  if (Array.isArray(rec.events) && rec.events.length) {
    lines.push('事件留痕：');
    for (const e of rec.events) lines.push(f_eventLine(e));
    lines.push('');
  }
  return lines.join('\n');
}

export function i_renderConfirmDoc(dataDir, itemId, title) {
  const confirms = i_readConfirms(dataDir);
  const cur = confirms.items[itemId] || null;
  const past = confirms.archived[itemId] || [];
  if (!cur && !past.length) return false;
  const parts = [
    `# 人工确认记录 — ${itemId} ${title || ''}`,
    '',
    '> 由 atb 挂起确认机制维护：自动提交不完整 / 分析问题挂起 → 人工核对与确认 → 恢复闭环全程留痕（属应用数据，落 runtime 不进 git）。请勿手改。',
    '',
  ];
  if (cur) parts.push(f_roundSection(cur, { current: true }));
  if (past.length) {
    parts.push('## 历史轮次', '');
    for (const rec of past) parts.push(f_roundSection(rec), '');
  }
  try {
    const file = f_confirmationsDocFile(dataDir, itemId);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, parts.join('\n').replace(/\n*$/, '\n'));
    return true;
  } catch {
    return false; // 文档写失败不阻断账本操作（账本是事实源）
  }
}
