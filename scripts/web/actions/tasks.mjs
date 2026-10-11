// 任务模块域 action：批量开发轮与批量完善轮的全套能力（全局汇总 / 当前轮 / 提示词 /
// 执行记录的读取，建轮、暂停恢复、终止、删除、重试、续接；候选清单与完善对账），
// 以及发布文档 AI 总结 / 翻译收敛（任务模块子面板数据源，REQ-20260921-008 / -012）。
// 两层形态：数据薄壳（fetch* / createBatchRun / createRefineRun / …）透传原始响应；
// 业务 action（View–Action 契约，行为覆盖见 web-actions/batch-flow.mjs）承接当前轮收敛
// （签名变化才重绘，避免打断点击 / 勾选）与建轮 / 暂停 / 终止。启动复制提示词、确认框、
// toast 与面板编排归 View。
import { fetchApi, fetchApiResponse } from './http.mjs';

const call = (components, pathname, opts = {}) =>
  fetchApiResponse(pathname, opts, components.state.project);
const post = (components, pathname, payload) => call(components, pathname, { method: 'POST', body: payload ?? {} });

// ---------- 批量开发轮：数据薄壳 ----------

export const fetchBatchGlobal = (components) => call(components, '/api/batch/global');
export const fetchBatchCurrent = (components) => call(components, '/api/batch/current');
export const fetchBatchPrompt = (components) => call(components, '/api/batch/prompt');
export const fetchBatchRecords = (components) => call(components, '/api/batch/records');
export const createBatchRun = (components) => post(components, '/api/batch/create');
export const pauseBatch = (components, payload) => post(components, '/api/batch/pause', payload);
export const retryBatch = (components, payload) => post(components, '/api/batch/retry', payload);
export const continueBatch = (components, payload) => post(components, '/api/batch/continue', payload);
export const abortBatch = (components) => post(components, '/api/batch/abort');
export const deleteBatch = (components, payload) => post(components, '/api/batch/delete', payload);

// ---------- 批量完善轮：数据薄壳 ----------

const withQuery = (pathname, key, value) => (value == null ? pathname : `${pathname}?${key}=${encodeURIComponent(value)}`);

export const fetchRefineCandidates = (components, ids) => call(components, withQuery('/api/refine/candidates', 'ids', ids));
export const fetchRefineCurrent = (components) => call(components, '/api/refine/current');
export const fetchRefineRecords = (components) => call(components, '/api/refine/records');
export const createRefineRun = (components) => post(components, '/api/refine/create');
export const pauseRefine = (components, payload) => post(components, '/api/refine/pause', payload);
export const abortRefine = (components) => post(components, '/api/refine/abort');
export const retryRefine = (components, payload) => post(components, '/api/refine/retry', payload);

// ---------- 任务模块散点通道（View 直调；fetchApi 语义：解析载荷 + 非 2xx 抛错） ----------

// 确认流程恢复提示词：当前完善轮提示词（可按批次号定位历史轮）
export function resumeRefinePrompt(components, batchId) {
  return fetchApi(withQuery('/api/refine/current', 'batchId', batchId), {}, components.state.project);
}

// 终态记录单条重建（完善轮）：只带条目，提示词单一通用版
export function createRefineForItems(components, ids) {
  return fetchApi('/api/refine/create', { method: 'POST', body: { ids } }, components.state.project);
}

// blocked 终态记录续接提示词（沿用原认领身份幂等续认；fallback 由响应体指示）
export function continueBlockedBatch(components, runId) {
  return fetchApi('/api/batch/continue', { method: 'POST', body: { runId } }, components.state.project);
}

// 在途执行单条重试（完善轮 / 开发轮）
export function retryRefineRun(components, runId) {
  return fetchApi('/api/refine/retry', { method: 'POST', body: { runId } }, components.state.project);
}
export function retryDevelopRun(components, runId) {
  return fetchApi('/api/batch/retry', { method: 'POST', body: { runId } }, components.state.project);
}

// 全局总览面板汇总（状态 / 类型聚合 + 双轮计数）
export function fetchGlobalBatchOverview(components) {
  return fetchApi('/api/batch/global', {}, components.state.project);
}

// 当前开发轮提示词（重复获取同一批次提示词，不新建批次）
export function fetchDevelopPrompt(components) {
  return fetchApi('/api/batch/prompt', {}, components.state.project);
}

// 发布文档 AI 总结 / 翻译任务终止（中断收尾：残留回退待处理，独立锁释放）
export function abortDocsSummaryRun(components, runId) {
  return fetchApi('/api/build/docs-summary/abort', { method: 'POST', body: { runId } }, components.state.project);
}
export function abortDocsTranslateRun(components, runId) {
  return fetchApi('/api/build/docs-translate/abort', { method: 'POST', body: { runId } }, components.state.project);
}

// ---------- 业务 action（View–Action 契约，行为覆盖见 web-actions/batch-flow.mjs） ----------

// components 契约：state（batchData / batchSig；refine：{ data, sig }）+ renderBatchDrawer() 渲染回调。

// 批量开发当前轮收敛：GET → 载荷收敛进 state.batchData；签名（批次 / 当前项 / 计数 / 统计 /
// 待处理 / 记录数 / 记录行）变化才驱动渲染回调。失败抛错由调用方（轮询编排）容错。
export async function refreshBatchData(components) {
  const { state } = components;
  const data = await fetchApi('/api/batch/current', {}, state.project);
  state.batchData = data;
  const sig = JSON.stringify({
    b: data.batch, c: data.current, n: data.counts, s: data.stats,
    p: data.pending, rt: data.recordsTotal,
    r: (data.records || []).map((x) => x.runId + x.result + x.attempt),
  });
  const changed = sig !== state.batchSig;
  if (changed) state.batchSig = sig;
  if (changed) components.renderBatchDrawer?.();
  return { changed, data };
}

// 批量开发建轮（启动开发 = 建轮 + 复制提示词，复制归 View）：ids 缺省即已计划队列全量候选；
// 同一时间只有一轮执行，重复启动服务端 400 明确提示（抛错）。
export async function createBatchFlow(components, ids) {
  const { state } = components;
  return fetchApi('/api/batch/create', { method: 'POST', body: ids && ids.length ? { ids } : {} }, state.project);
}

// 批量开发暂停 / 恢复后续领取：当前项继续执行，完成后暂停，不再领取下一项。
export async function pauseBatchFlow(components, paused) {
  const { state } = components;
  return fetchApi('/api/batch/pause', { method: 'POST', body: { paused } }, state.project);
}

// 批量开发终止：停止派发后续项；剩余项出局、在途项标记人工终止并释放占用（执行记录保留）。
export async function abortBatchFlow(components) {
  const { state } = components;
  return fetchApi('/api/batch/abort', { method: 'POST', body: {} }, state.project);
}

// 批量完善当前轮收敛：并行拉当前轮与候选清单，拼装 data（current + candidates）收敛进
// state.refine；签名（批次 / 计数 / 下一动作 / 统计 / 记录数 / 活跃轮 / 候选行 / 记录行）
// 变化才驱动渲染回调。
export async function refreshRefineData(components) {
  const { state } = components;
  const [cur, cands] = await Promise.all([
    fetchApi('/api/refine/current', {}, state.project),
    fetchApi('/api/refine/candidates', {}, state.project),
  ]);
  const data = { ...cur, candidates: cands.candidates || [] };
  state.refine.data = data;
  const sig = JSON.stringify({
    b: data.batch, c: data.counts, n: data.nextAction, t: data.stats, rt: data.recordsTotal,
    a: (data.activeRuns || []).map((x) => x.runId + x.itemId + x.owner + x.phase),
    d: (data.candidates || []).map((x) => x.id + (x.reasons || []).join()),
    r: (data.records || []).map((x) => x.runId + x.result + x.attempt + (x.summary || '') + (x.reason || '')),
  });
  const changed = sig !== state.refine.sig;
  if (changed) state.refine.sig = sig;
  if (changed) components.renderBatchDrawer?.();
  return { changed, data };
}

// 批量完善建轮（启动完善 = 建轮 + 复制提示词，复制归 View）；同一时间只有一轮执行，
// 重复启动抛错。
export async function createRefineBatchFlow(components) {
  const { state } = components;
  return fetchApi('/api/refine/create', { method: 'POST', body: {} }, state.project);
}

// 批量完善暂停 / 恢复后续领取。
export async function pauseRefineFlow(components, paused) {
  const { state } = components;
  return fetchApi('/api/refine/pause', { method: 'POST', body: { paused } }, state.project);
}

// 批量完善终止：停止派发后续项（记录保留）。
export async function abortRefineFlow(components) {
  const { state } = components;
  return fetchApi('/api/refine/abort', { method: 'POST', body: {} }, state.project);
}

// ---------- 发布文档 AI 总结 / 翻译（任务模块子面板数据源，REQ-20260921-008 / -012） ----------
// components 契约：state（summary / translate：{ data, sig }）+ renderBatchDrawer() 渲染回调。

// AI 总结当前运行收敛：载荷收敛进 state.summary，签名变化才驱动渲染回调（仅总结子面板
// 打开时）。失败抛错由轮询编排容错。
export async function refreshDocsSummaryData(components) {
  const { state } = components;
  const data = await fetchApi('/api/build/docs-summary/current', {}, state.project);
  state.summary.data = data;
  const sig = JSON.stringify(data);
  const changed = sig !== state.summary.sig;
  if (changed) state.summary.sig = sig;
  if (changed) components.renderBatchDrawer?.();
  return { changed, data };
}

// AI 翻译当前运行收敛：载荷收敛进 state.translate，签名变化才驱动渲染回调（仅翻译子面板
// 打开时）。失败抛错由轮询编排容错。
export async function refreshDocsTranslateData(components) {
  const { state } = components;
  const data = await fetchApi('/api/build/docs-translate/current', {}, state.project);
  state.translate.data = data;
  const sig = JSON.stringify(data);
  const changed = sig !== state.translate.sig;
  if (changed) state.translate.sig = sig;
  if (changed) components.renderBatchDrawer?.();
  return { changed, data };
}

// ---------- 任务域纯规则（状态 / 结果 / 类型文案与计数口径；无状态，View 留同名薄壳委托） ----------

export function batchStatusLabel(s) {
  const LABELS = {
    prepared: '待启动',
    running: '执行中',
    paused: '已暂停',
    needs_attention: '执行状态待核对',
    finished: '已结束',
  };
  return LABELS[s] || s;
}

// REQ-20260909-011：运行概况行的模式口径——存量批次（agent=zcode/codex）保持
// 「执行 Agent xxx（子代理模式）」不回溯；新批次（通用标识 subagent / 缺字段）仅展示「子代理模式」。
export function taskAgentModeText(b) {
  const agent = b && b.agent;
  return agent === 'zcode' || agent === 'codex'
    ? `执行 Agent ${agent}（子代理模式）`
    : '子代理模式（提示词通用，任意 Agent 会话可执行）';
}

export const RUN_RESULT_LABEL = {
  reported: '已上报', blocked: '受阻', failed: '失败',
  interrupted: '已释放', skipped: '已出局', 'in-flight': '进行中', reserved: '进行中',
};

// 需求完善运行结果（REQ-20260907-003）：done 表示文档已补全（条目保持待接受）
export const REFINE_RESULT_LABEL = {
  done: '已完成', failed: '失败', skipped: '已出局', interrupted: '已释放',
  'in-flight': '进行中', queued: '排队中', reserved: '进行中', running: '进行中',
};

// 条目类型标签（需求 / Bug）：按编号前缀判定，本轮处理记录据此区分
export function itemKindLabel(id) {
  return String(id || '').startsWith('BUG-') ? 'Bug' : '需求';
}

// 自动转入计划注记文案：按回执 reason 归成人话结论（未开启不标注；失败给人工移入计划指引）。
export function autoPlanNoteOf(plan) {
  if (!plan) return '';
  if (plan.transitioned) return '已自动转入计划（planned）';
  const reason = String(plan.reason || '');
  if (reason === 'not-enabled') return ''; // 未开启（默认）：输出与现状一致，不加标注
  if (reason.startsWith('not-accepted:')) {
    const st = reason.slice('not-accepted:'.length);
    return st === 'planned'
      ? '未自动转入计划（条目当前为 planned）：无需自动转入'
      : `未自动转入计划（条目当前为 ${st}）`;
  }
  const label = {
    'settings-read-failed': '设置读取失败',
    'status-read-failed': '条目状态读取失败',
    'transition-failed': '流转执行失败',
  }[reason] || reason || '未知原因';
  return `自动转入计划失败（${label}${plan.error ? `：${plan.error}` : ''}）：请人工移入计划`;
}

// ---------- 全局任务总览：类型 / 状态 / 计数口径（BUG-20260911-007 词表家族） ----------

export const GLOBAL_KIND_FILTERS = [
  { key: 'all', label: '全部类型' },
  { key: 'develop', label: 'AI 开发' },
  { key: 'refine', label: 'AI 分析' },
  { key: 'summary', label: 'AI 总结' },
  { key: 'translate', label: 'AI 翻译' },
  // REQ-20260924-001：AI 校对（默认语言文档错别字与行文规范核查；BUG-20260926-002 起随第三阶段去除重新挂靠）
  { key: 'docscheck', label: 'AI 校对' },
];
export const GLOBAL_KIND_LABEL = { develop: 'AI 开发', refine: 'AI 分析', summary: 'AI 总结', translate: 'AI 翻译', docscheck: 'AI 校对' };
// BUG-20260911-007：kind 兜底前缀表——账本目录前缀与任务类型的固定对应（refine-store RFB- /
// dispatch batch-）。前端实时读盘而看板服务为常驻进程（路由启动时固化，
// BUG-20260907-017 同型机制），旧服务进程可能返回缺 kind / 未知 kind 的旧口径简报。
// REQ-20260911-010：CMT- 前缀随批量 Commit 回退移除（服务端不再产出 CMT 简报行）。
// REQ-20260921-008：docs-summary sum- 前缀（AI 总结 run）。
export const GLOBAL_KIND_PREFIXES = [['RFB-', 'refine'], ['batch-', 'develop'], ['sum-', 'summary'], ['tr-', 'translate'], ['chk-', 'docscheck']];

// BUG-20260911-007：任务行类型兜底。原始 kind 缺失 / 不在词表时按简报携带的账本标识前缀推断
export function globalTaskKind(task) {
  const rawKind = task && task.kind;
  // Object.prototype.hasOwnProperty：词表对象键不得混入原型链键（如 'toString'）
  if (Object.prototype.hasOwnProperty.call(GLOBAL_KIND_LABEL, rawKind)) return { kind: rawKind, inferred: false };
  const id = String((task && task.batchId) || '');
  const hit = GLOBAL_KIND_PREFIXES.find(([p]) => id.startsWith(p));
  return { kind: hit ? hit[1] : 'unknown', inferred: true };
}

// 任务行的状态归类键（筛选与 chip 共用）：排队中的 prepared 归「待启动」档参与筛选
export function globalTaskStatusKey(task) {
  if (task.aborted) return 'aborted';
  return task.status || 'prepared';
}

// 计数行口径与项目内任务面板 taskStatsLine 一致：develop 异常 = 失败 + 受阻回执 + 中断账，
// refine 异常 = 失败 + 中断；已上报 / 已完成键随类型区分（服务端 brief 透传各自面板原始计数）
// REQ-20260911-010：commit（已提交键）分支随 CMT 简报回退移除
export function globalCountsParts(task) {
  const c = task.counts || {};
  const kind = globalTaskKind(task).kind; // BUG-20260911-007：先兜底再分支（缺 kind 的旧口径简报按推断类型计数）
  if (kind === 'refine') {
    return {
      doneLabel: '已完成',
      done: c.done ?? 0,
      abnormal: (c.failed ?? 0) + (c.interrupted ?? 0),
      remaining: c.remaining ?? 0,
      total: c.total ?? 0,
    };
  }
  if (kind === 'summary') {
    // REQ-20260921-008 AI 总结：done = 已总结文件数；异常恒 0（中断即移出全局面板）
    return {
      doneLabel: '已总结',
      done: c.done ?? 0,
      abnormal: 0,
      remaining: c.remaining ?? 0,
      total: c.total ?? 0,
    };
  }
  if (kind === 'translate') {
    // REQ-20260921-012 AI 翻译：done = 已翻译文件数；异常恒 0（中断即移出全局面板）
    return {
      doneLabel: '已翻译',
      done: c.done ?? 0,
      abnormal: 0,
      remaining: c.remaining ?? 0,
      total: c.total ?? 0,
    };
  }
  if (kind === 'docscheck') {
    // REQ-20260924-001 AI 校对：done = 已回执结果文件数（pass+fail）；异常 = 发现问题的文件数
    return {
      doneLabel: '已核查',
      done: c.done ?? 0,
      abnormal: c.failed ?? 0,
      remaining: c.remaining ?? 0,
      total: c.total ?? 0,
    };
  }
  return {
    doneLabel: '已上报',
    done: c.reported ?? 0,
    abnormal: (c.failed ?? 0) + (c.blocked ?? 0) + (c.interrupted ?? 0),
    remaining: c.remaining ?? 0,
    total: c.total ?? 0,
  };
}

// 关键词过滤（前端，不发请求）：项目名 / 项目路径 / 当前条目编号与标题 / owner
// REQ-20260913-003：去批次概念——批次号不再是匹配字段
// REQ-20260910-027：开发人员不再是匹配字段
export function globalTaskMatches(task, projRow, q) {
  if (!q) return true;
  const cur = task.current || {};
  return [projRow.name, projRow.root, cur.itemId, cur.title, cur.owner]
    .some((x) => String(x || '').toLowerCase().includes(q));
}

// 全局汇总条：只按本轮执行状态计数（REQ-20260913-003 去批次概念，不再统计排队中）。
export function globalSummaryText(projects) {
  const tasks = projects.flatMap((p) => p.tasks || []);
  const by = { running: 0, prepared: 0, paused: 0, needs_attention: 0 };
  for (const t of tasks) {
    if (by[t.status] != null) by[t.status]++;
  }
  return `执行中 <b>${by.running}</b> · 待启动 <b>${by.prepared}</b> · 已暂停 <b>${by.paused}</b> · 待核对 <b>${by.needs_attention}</b>`;
}

// 模型目录查询：按 slug 取当前项目 Codex 模型元数据（模型表随项目状态，无 DOM）。
export function cxModelInfo(components, modelId) {
  const models = components.state.codex?.models?.ok ? components.state.codex.models.models : [];
  return models.find((m) => m.slug === modelId) || null;
}

// ---------- 项目内任务面板纯规则（本轮处理记录词表与资格口径；View 留薄壳委托） ----------

// 本轮处理记录结果词表（runAttemptsHtml 状态 chip）：与 RUN_RESULT_LABEL 家族同源，
// 面向项目内任务面板行文——reported / done 归并为「已处理」，reserved / in-flight / running
// 归并为「处理中」。
export const ATTEMPT_RESULT_LABEL = {
  reported: '已处理', done: '已处理', failed: '异常', blocked: '受阻', interrupted: '已中断',
  skipped: '已出局', 'in-flight': '处理中', reserved: '处理中', running: '处理中', queued: '排队中',
};
// BUG-20260916-003：已取消的受阻回执标注（后端 listRuns 的 cancelled.kind）——
// item-done = 随条目确认完成关闭（有留痕）；item-done-legacy = 条目已完成的存量未标记回执。
// chip 保持「受阻」形态（不抹除回执历史），标注行说明取消原因。
export const CANCELLED_NOTE_LABEL = {
  'item-done': '已取消（随条目完成关闭）',
  'item-done-legacy': '已取消（条目已完成）',
};

// 运行记录可重试资格：终态失败 / 中断 / 受阻且未被取消。BUG-20260916-003：已取消的受阻回执
// 不再提供「重新执行」——其条目已 done，续接/重建必然报「均不可入队」，是死路；保留
// failed / interrupted / 未取消 blocked 的既有入口。
export function runRecordRetryable(r) {
  return ['failed', 'interrupted', 'blocked'].includes(r.result) && !r.cancelled;
}

// 全局总览状态筛选档（与 GLOBAL_KIND_FILTERS 同族词表；执行状态五档）。与批次状态词表
// 对齐（aborted/finished 不出现——接口侧已排除；queued 并入待启动口径展示）。
export const GLOBAL_STATUS_FILTERS = [
  { key: 'all', label: '全部' },
  { key: 'running', label: '执行中' },
  { key: 'prepared', label: '待启动' },
  { key: 'paused', label: '已暂停' },
  { key: 'needs_attention', label: '待核对' },
];
