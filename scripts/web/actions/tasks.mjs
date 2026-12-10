// 任务模块域 action：批量开发轮与批量完善轮的全套能力（全局汇总 / 当前轮 / 提示词 /
// 执行记录的读取，建轮、暂停恢复、终止、删除、重试、续接；候选清单与完善对账），
// AI 测试 loop（REQ-20260908-024：待测试条目只补用例的第三套实时 loop）的当前轮收敛、开一轮、终止，
// 以及发布文档 AI 总结 / 翻译收敛（任务模块子面板数据源，REQ-20260921-008 / -012）。
// 两层形态：数据薄壳（fetch* / createBatchRun / createRefineRun / …）透传原始响应；
// 业务 action（View–Action 契约，行为覆盖见 web-actions/batch-flow.mjs）承接当前轮收敛
// （签名变化才重绘，避免打断点击 / 勾选）与建轮 / 暂停 / 终止。启动复制提示词、确认框、
// toast 与面板编排归 View。
import { i_fetchApi, i_fetchApiResponse } from './http.mjs';

const f_call = (components, pathname, opts = {}) =>
  i_fetchApiResponse(pathname, opts, components.state.project);
const f_post = (components, pathname, payload) => f_call(components, pathname, { method: 'POST', body: payload ?? {} });

// ---------- 批量开发轮：数据薄壳 ----------

const f_fetchBatchGlobal = (components) => f_call(components, '/api/batch/global');
const f_fetchBatchCurrent = (components) => f_call(components, '/api/batch/current');
const f_fetchBatchPrompt = (components) => f_call(components, '/api/batch/prompt');
const f_fetchBatchRecords = (components) => f_call(components, '/api/batch/records');
const f_createBatchRun = (components) => f_post(components, '/api/batch/create');
const f_pauseBatch = (components, payload) => f_post(components, '/api/batch/pause', payload);
const f_retryBatch = (components, payload) => f_post(components, '/api/batch/retry', payload);
const f_continueBatch = (components, payload) => f_post(components, '/api/batch/continue', payload);
const f_abortBatch = (components) => f_post(components, '/api/batch/abort');
const f_deleteBatch = (components, payload) => f_post(components, '/api/batch/delete', payload);

// ---------- 批量完善轮：数据薄壳 ----------

const f_withQuery = (pathname, key, value) => (value == null ? pathname : `${pathname}?${key}=${encodeURIComponent(value)}`);

const f_fetchRefineCandidates = (components, ids) => f_call(components, f_withQuery('/api/refine/candidates', 'ids', ids));
const f_fetchRefineCurrent = (components) => f_call(components, '/api/refine/current');
const f_fetchRefineRecords = (components) => f_call(components, '/api/refine/records');
const f_createRefineRun = (components) => f_post(components, '/api/refine/create');
const f_pauseRefine = (components, payload) => f_post(components, '/api/refine/pause', payload);
const f_abortRefine = (components) => f_post(components, '/api/refine/abort');
const f_retryRefine = (components, payload) => f_post(components, '/api/refine/retry', payload);

// BUG-20261206-002：启动被拒的服务端原因前缀——「同一轮还没结束」（在途运行未收尾，或本轮已开始、
// 等待调度会话领取）。只有这种拒绝才在提示后拷贝本轮提示词。
const f_BUSY_ROUND_PREFIX = '已有进行中的任务：同一时间只有一轮执行';

// ---------- AI 测试 loop（REQ-20260908-024）：数据薄壳 ----------

const f_fetchTestCurrent = (components) => f_call(components, '/api/test/current');
const f_fetchTestPrompt = (components) => f_call(components, '/api/test/prompt');
const f_fetchTestRecords = (components) => f_call(components, '/api/test/records');
const f_createTestRun = (components) => f_post(components, '/api/test/create');
const f_abortTest = (components) => f_post(components, '/api/test/abort');

// ---------- 任务模块散点通道（View 直调；fetchApi 语义：解析载荷 + 非 2xx 抛错） ----------

// 确认流程恢复提示词：当前完善轮提示词（可按批次号定位历史轮）
function f_resumeRefinePrompt(components, batchId) {
  return i_fetchApi(f_withQuery('/api/refine/current', 'batchId', batchId), {}, components.state.project);
}

// 终态记录单条重建（完善轮）：只带条目，提示词单一通用版
function f_createRefineForItems(components, ids) {
  return i_fetchApi('/api/refine/create', { method: 'POST', body: { ids } }, components.state.project);
}

// blocked 终态记录续接提示词（沿用原认领身份幂等续认；fallback 由响应体指示）
function f_continueBlockedBatch(components, runId) {
  return i_fetchApi('/api/batch/continue', { method: 'POST', body: { runId } }, components.state.project);
}

// 在途执行单条重试（完善轮 / 开发轮）
function f_retryRefineRun(components, runId) {
  return i_fetchApi('/api/refine/retry', { method: 'POST', body: { runId } }, components.state.project);
}
function f_retryDevelopRun(components, runId) {
  return i_fetchApi('/api/batch/retry', { method: 'POST', body: { runId } }, components.state.project);
}

// 全局总览面板汇总（状态 / 类型聚合 + 双轮计数）
function f_fetchGlobalBatchOverview(components) {
  return i_fetchApi('/api/batch/global', {}, components.state.project);
}

// 当前开发轮提示词（重复获取同一批次提示词，不新建批次）
function f_fetchDevelopPrompt(components) {
  return i_fetchApi('/api/batch/prompt', {}, components.state.project);
}

// ---------- 定时任务（REQ-20261030-001）：数据薄壳（列表 / 全局聚合 / CRUD / 终止） ----------

const f_fetchCronTasks = (components) => i_fetchApi('/api/cron-tasks', {}, components.state.project);
const f_fetchCronGlobal = (components) => i_fetchApi('/api/cron/global', {}, components.state.project);
// REQ-20261204-002 运行结果区：按需读取某一轮运行的完整明细（历史行点「查看输出」时调用；
// 非 2xx 抛错、文案取服务端 error——读取失败提示与「重试」由 View 层承接）
const f_fetchCronRunDetail = (components, taskId, runId) => i_fetchApi(`/api/cron-tasks/${encodeURIComponent(taskId)}/runs/${encodeURIComponent(runId)}`, {}, components.state.project);
const f_createCronTask = (components, payload) => i_fetchApi('/api/cron-tasks', { method: 'POST', body: payload ?? {} }, components.state.project);
const f_updateCronTask = (components, id, payload) => i_fetchApi(`/api/cron-tasks/${encodeURIComponent(id)}`, { method: 'PUT', body: payload ?? {} }, components.state.project);
const f_deleteCronTask = (components, id) => i_fetchApi(`/api/cron-tasks/${encodeURIComponent(id)}`, { method: 'DELETE' }, components.state.project);
const f_triggerCronRun = (components, id) => i_fetchApi(`/api/cron-tasks/${encodeURIComponent(id)}/run`, { method: 'POST', body: {} }, components.state.project);
const f_abortCronRun = (components, id) => i_fetchApi(`/api/cron-tasks/${encodeURIComponent(id)}/abort`, { method: 'POST', body: {} }, components.state.project);

// 发布文档 AI 总结 / 翻译任务终止（中断收尾：残留回退待处理，独立锁释放）
function f_abortDocsSummaryRun(components, runId) {
  return i_fetchApi('/api/build/docs-summary/abort', { method: 'POST', body: { runId } }, components.state.project);
}
function f_abortDocsTranslateRun(components, runId) {
  return i_fetchApi('/api/build/docs-translate/abort', { method: 'POST', body: { runId } }, components.state.project);
}

// ---------- 业务 action（View–Action 契约，行为覆盖见 web-actions/batch-flow.mjs） ----------

// components 契约：state（batchData / batchSig；refine：{ data, sig }）+ renderBatchDrawer() 渲染回调。

// 批量开发当前轮收敛：GET → 载荷收敛进 state.batchData；签名（批次 / 当前项 / 计数 / 统计 /
// 待处理 / 记录数 / 记录行）变化才驱动渲染回调。读取失败不抛给轮询：失败原因记入 state.batch.error、
// 保留上一次结果，面板据此显示「读取失败」而不是空白或误导性的运行中（REQ-20261201-012，README
// 界面展示 · 读取失败；与 f_refreshTestData 同一模式）；下一次读取成功清除错误。
async function f_refreshBatchData(components) {
  const { state } = components;
  let data;
  try {
    data = await i_fetchApi('/api/batch/current', {}, state.project);
  } catch (e) {
    state.batch.error = e.message;
    components.renderBatchDrawer?.();
    return { changed: true, data: state.batchData, error: state.batch.error };
  }
  state.batch.error = null;
  state.batchData = data;
  const sig = JSON.stringify({
    b: data.batch, c: data.current, n: data.counts, s: data.stats,
    p: data.pending, rt: data.recordsTotal,
    // BUG-20261203-010：记录行的工作区状态（确认并继续完成合回只改 worktree.state）也要进签名，
    // 否则「合回失败」→「已合回并删除」的变化不会触发抽屉重绘，记录格停在旧状态
    r: (data.records || []).map((x) => x.runId + x.result + x.attempt + (x.worktree ? x.worktree.state : '')),
    // REQ-20261129-001：概况区待确认提交横幅按确认账本和核对结论显示数量与「后续继续派发」；
    // 人工确认只改确认账本、不改批次账本，这两项不进签名时横幅会停留在旧数量
    a: data.nextAction,
    q: (state.confirms?.data?.items || [])
      .filter((c) => c.kind === 'develop' && (c.state === 'waiting' || c.state === 'confirmed'))
      .map((c) => c.itemId + c.state),
  });
  const changed = sig !== state.batchSig;
  if (changed) state.batchSig = sig;
  if (changed) components.renderBatchDrawer?.();
  return { changed, data };
}

// 批量开发建轮（启动开发 = 建轮 + 复制提示词，复制归 View）：ids 缺省即已计划队列全量候选；
// 同一时间只有一轮执行，重复启动服务端 400 明确提示（抛错）。
async function f_createBatchFlow(components, ids) {
  const { state } = components;
  return i_fetchApi('/api/batch/create', { method: 'POST', body: ids && ids.length ? { ids } : {} }, state.project);
}

// 批量开发暂停 / 恢复后续领取：当前项继续执行，完成后暂停，不再领取下一项。
async function f_pauseBatchFlow(components, paused) {
  const { state } = components;
  return i_fetchApi('/api/batch/pause', { method: 'POST', body: { paused } }, state.project);
}

// 批量开发终止：停止派发后续项；剩余项出局、在途项标记人工终止并释放占用（执行记录保留）。
async function f_abortBatchFlow(components) {
  const { state } = components;
  return i_fetchApi('/api/batch/abort', { method: 'POST', body: {} }, state.project);
}

// REQ-20261206-001 强制收尾在途运行（人工，二次确认 + 必填原因归 View）：POST 收尾接口，
// 成功返回 { ok, runId, itemId, phase, worktree? }；失败抛错由确认框就地显示、保留已填原因可重试。
async function f_forceCloseoutFlow(components, runId, reason) {
  const { state } = components;
  return i_fetchApi('/api/batch/run/force-closeout', { method: 'POST', body: { runId, reason } }, state.project);
}

// 批量完善当前轮收敛：并行拉当前轮与候选清单，拼装 data（current + candidates）收敛进
// state.refine；签名（批次 / 计数 / 下一动作 / 统计 / 记录数 / 活跃轮 / 候选行 / 记录行）
// 变化才驱动渲染回调。读取失败不抛给轮询：失败原因记入 state.refine.error、保留上一次结果
// （REQ-20261201-012，README 界面展示 · 读取失败；与 f_refreshTestData 同一模式）；
// 下一次读取成功清除错误。
async function f_refreshRefineData(components) {
  const { state } = components;
  let cur, cands;
  try {
    [cur, cands] = await Promise.all([
      i_fetchApi('/api/refine/current', {}, state.project),
      i_fetchApi('/api/refine/candidates', {}, state.project),
    ]);
  } catch (e) {
    state.refine.error = e.message;
    components.renderBatchDrawer?.();
    return { changed: true, data: state.refine.data, error: state.refine.error };
  }
  state.refine.error = null;
  const data = { ...cur, candidates: cands.candidates || [] };
  state.refine.data = data;
  const sig = JSON.stringify({
    b: data.batch, c: data.counts, n: data.nextAction, t: data.stats, rt: data.recordsTotal,
    a: (data.activeRuns || []).map((x) => x.runId + x.itemId + x.owner + x.phase),
    d: (data.candidates || []).map((x) => x.id + (x.reasons || []).join()),
    // BUG-20261203-010：同批量开发——工作区状态变化（如确认并继续完成合回）也要驱动重绘
    r: (data.records || []).map((x) => x.runId + x.result + x.attempt + (x.summary || '') + (x.reason || '')
      + (x.worktree ? x.worktree.state : '')),
  });
  const changed = sig !== state.refine.sig;
  if (changed) state.refine.sig = sig;
  if (changed) components.renderBatchDrawer?.();
  return { changed, data };
}

// 批量完善建轮（启动完善 = 建轮 + 复制提示词，复制归 View）；同一时间只有一轮执行，
// 重复启动抛错。
async function f_createRefineBatchFlow(components) {
  const { state } = components;
  return i_fetchApi('/api/refine/create', { method: 'POST', body: {} }, state.project);
}

// 批量完善暂停 / 恢复后续领取。
async function f_pauseRefineFlow(components, paused) {
  const { state } = components;
  return i_fetchApi('/api/refine/pause', { method: 'POST', body: { paused } }, state.project);
}

// 批量完善终止：停止派发后续项（记录保留）。
async function f_abortRefineFlow(components) {
  const { state } = components;
  return i_fetchApi('/api/refine/abort', { method: 'POST', body: {} }, state.project);
}

// AI 测试当前轮收敛：GET /api/test/current → 载荷收敛进 state.test；签名（本轮状态 / 当前项 / 计数 / 运行记录 /
// 队列）变化才驱动渲染回调。读取失败不抛给轮询：失败原因记入 state.test.error、保留上一次结果，面板据此显示
// 「读取失败」而不是空白或误导性的运行中；下一次读取成功清除错误。
async function f_refreshTestData(components) {
  const { state } = components;
  const store = state.test;
  let data;
  try {
    data = await i_fetchApi('/api/test/current', {}, state.project);
  } catch (e) {
    store.error = e.message;
    components.renderBatchDrawer?.();
    return { changed: true, data: store.data, error: store.error };
  }
  store.data = data;
  store.error = null;
  const sig = JSON.stringify({
    b: data.batch, c: data.current, n: data.counts, s: data.stats, a: data.nextAction,
    q: (data.queue || []).map((x) => x.id).join(),
    k: (data.skipped || []).map((x) => x.id + x.reason).join(),
    rt: data.recordsTotal,
    // 记录行：结果、逐条绿红、合回与流转结论、工作区状态——任一变化都要重绘（合回补做后才会从「合回待补做」变「已合回」）
    r: (data.records || []).map((x) => x.runId + x.result + x.attempt + (x.summary || '') + (x.reason || '')
      + JSON.stringify([x.counts, x.merge, x.transition, x.cases]) + (x.worktree ? x.worktree.state : '')),
  });
  const changed = sig !== store.sig;
  if (changed) store.sig = sig;
  if (changed) components.renderBatchDrawer?.();
  return { changed, data };
}

// AI 测试开一轮（开始 = 开一轮 + 复制调度提示词，复制归 View）。服务端两道准入都以 400 明确提示：
// 队列已空（当前没有待测试条目）、本轮仍在进行（同一时间只有一轮执行）。
// REQ-20260908-024 规格 8 第 4 条：itemId 非空 = 「按条目发起」——为该条目开指定轮，提示词带该条目编号。
async function f_createTestFlow(components, itemId = null) {
  const { state } = components;
  return i_fetchApi('/api/test/create', { method: 'POST', body: itemId ? { itemId } : {} }, state.project);
}

// AI 测试终止本轮：停止派发后续项（在途运行不受影响，记录保留）。
async function f_abortTestFlow(components) {
  const { state } = components;
  return i_fetchApi('/api/test/abort', { method: 'POST', body: {} }, state.project);
}

// ---------- 发布文档 AI 总结 / 翻译（任务模块子面板数据源，REQ-20260921-008 / -012） ----------
// components 契约：state（summary / translate：{ data, sig }）+ renderBatchDrawer() 渲染回调。

// AI 总结当前运行收敛：载荷收敛进 state.summary，签名变化才驱动渲染回调（仅总结子面板
// 打开时）。失败抛错由轮询编排容错。
async function f_refreshDocsSummaryData(components) {
  const { state } = components;
  const data = await i_fetchApi('/api/build/docs-summary/current', {}, state.project);
  state.summary.data = data;
  const sig = JSON.stringify(data);
  const changed = sig !== state.summary.sig;
  if (changed) state.summary.sig = sig;
  if (changed) components.renderBatchDrawer?.();
  return { changed, data };
}

// AI 翻译当前运行收敛：载荷收敛进 state.translate，签名变化才驱动渲染回调（仅翻译子面板
// 打开时）。失败抛错由轮询编排容错。
async function f_refreshDocsTranslateData(components) {
  const { state } = components;
  const data = await i_fetchApi('/api/build/docs-translate/current', {}, state.project);
  state.translate.data = data;
  const sig = JSON.stringify(data);
  const changed = sig !== state.translate.sig;
  if (changed) state.translate.sig = sig;
  if (changed) components.renderBatchDrawer?.();
  return { changed, data };
}

// ---------- 任务域纯规则（状态 / 结果 / 类型文案与计数口径；无状态，View 留同名薄壳委托） ----------

function f_batchStatusLabel(s) {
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
function f_taskAgentModeText(b) {
  const agent = b && b.agent;
  return agent === 'zcode' || agent === 'codex'
    ? `执行 Agent ${agent}（子代理模式）`
    : '子代理模式（提示词通用，任意 Agent 会话可执行）';
}

const f_RUN_RESULT_LABEL = {
  reported: '已上报', blocked: '受阻', failed: '失败', returned: '交回分析',
  interrupted: '已释放', skipped: '已出局', 'in-flight': '进行中', reserved: '进行中',
};

// 需求完善运行结果（REQ-20260907-003）：done 表示文档已补全（条目保持待接受）
const f_REFINE_RESULT_LABEL = {
  done: '已完成', failed: '失败', skipped: '已出局', interrupted: '已释放',
  'in-flight': '进行中', queued: '排队中', reserved: '进行中', running: '进行中',
};

// 条目类型标签（需求 / Bug）：按编号前缀判定，本轮处理记录据此区分
function f_itemKindLabel(id) {
  return String(id || '').startsWith('BUG-') ? 'Bug' : '需求';
}

// 自动转入计划注记文案：按回执 reason 归成人话结论（未开启不标注；失败给人工移入计划指引）。
function f_autoPlanNoteOf(plan) {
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

// ---------- AI 测试 loop 纯规则（运行状态 / 合回 / 流转 / 新增用例结论文案与计数口径；无状态） ----------

// REQ-20260908-024：AI 测试本轮状态词表（面板状态 chip）。running = 有在途运行或本轮已开始等待领取；
// merging = 新用例已核验、合回待补做；finished = 本轮取空结束；aborted = 本轮被人工终止。
function f_testStatusLabel(s) {
  const LABELS = { running: '执行中', merging: '合回待补做', finished: '已结束', aborted: '已终止' };
  return LABELS[s] || s;
}

// REQ-20260908-024：运行记录里「合回」一格的结论词表（无合回步骤 = 非 Git 项目；未到合回一步显示「—」）。
function f_testMergeLabel(merge) {
  if (!merge) return '—';
  const LABELS = { committed: '已合回', deferred: '合回待补做', failed: '合回失败', skipped: '无合回步骤' };
  return LABELS[merge.status] || merge.status;
}

// REQ-20260908-024：运行记录里「流转」一格的结论词表（红灯退回已计划 / 全绿停在待测试）。
function f_testTransitionLabel(transition) {
  if (!transition) return '—';
  const LABELS = { 'returned-to-planned': '已退回已计划', 'stayed-in-test': '停在待测试', failed: '退回失败' };
  return LABELS[transition.status] || transition.status;
}

// REQ-20260908-024：面板计数口径。可领 = 此刻能领取的待测试条目；已处理 = 最新一次运行已核验（done）的条目；
// 异常 = 最新一次运行交了失败回执；处理中 = 在途运行数；绿 / 红 = 全部运行里新用例的绿灯、红灯总条数。
function f_testCountsParts(counts) {
  const c = counts || {};
  return {
    remaining: c.remaining ?? 0,
    done: c.done ?? 0,
    abnormal: c.failed ?? 0,
    active: c.active ?? 0,
    green: c.greenCases ?? 0,
    red: c.redCases ?? 0,
  };
}

// ---------- 全局任务总览：类型 / 状态 / 计数口径（BUG-20260911-007 词表家族） ----------

const f_GLOBAL_KIND_FILTERS = [
  { key: 'all', label: '全部类型' },
  { key: 'develop', label: 'AI 开发' },
  { key: 'refine', label: 'AI 分析' },
  { key: 'summary', label: 'AI 总结' },
  { key: 'translate', label: 'AI 翻译' },
  // REQ-20260924-001：AI 校对（默认语言文档错别字与行文规范核查；BUG-20260926-002 起随第三阶段去除重新挂靠）
  { key: 'docscheck', label: 'AI 校对' },
];
const f_GLOBAL_KIND_LABEL = { develop: 'AI 开发', refine: 'AI 分析', summary: 'AI 总结', translate: 'AI 翻译', docscheck: 'AI 校对' };
// BUG-20260911-007：kind 兜底前缀表——账本目录前缀与任务类型的固定对应（refine-store RFB- /
// dispatch batch-）。前端实时读盘而看板服务为常驻进程（路由启动时固化，
// BUG-20260907-017 同型机制），旧服务进程可能返回缺 kind / 未知 kind 的旧口径简报。
// REQ-20260911-010：CMT- 前缀随批量 Commit 回退移除（服务端不再产出 CMT 简报行）。
// REQ-20260921-008：docs-summary sum- 前缀（AI 总结 run）。
const f_GLOBAL_KIND_PREFIXES = [['RFB-', 'refine'], ['batch-', 'develop'], ['sum-', 'summary'], ['tr-', 'translate'], ['chk-', 'docscheck']];

// BUG-20260911-007：任务行类型兜底。原始 kind 缺失 / 不在词表时按简报携带的账本标识前缀推断
function f_globalTaskKind(task) {
  const rawKind = task && task.kind;
  // Object.prototype.hasOwnProperty：词表对象键不得混入原型链键（如 'toString'）
  if (Object.prototype.hasOwnProperty.call(f_GLOBAL_KIND_LABEL, rawKind)) return { kind: rawKind, inferred: false };
  const id = String((task && task.batchId) || '');
  const hit = f_GLOBAL_KIND_PREFIXES.find(([p]) => id.startsWith(p));
  return { kind: hit ? hit[1] : 'unknown', inferred: true };
}

// 任务行的状态归类键（筛选与 chip 共用）：排队中的 prepared 归「待启动」档参与筛选
function f_globalTaskStatusKey(task) {
  if (task.aborted) return 'aborted';
  return task.status || 'prepared';
}

// 计数行口径与项目内任务面板 taskStatsLine 一致：develop 异常 = 失败 + 受阻回执 + 中断账，
// refine 异常 = 失败 + 中断；已上报 / 已完成键随类型区分（服务端 brief 透传各自面板原始计数）
// REQ-20260911-010：commit（已提交键）分支随 CMT 简报回退移除
function f_globalCountsParts(task) {
  const c = task.counts || {};
  const kind = f_globalTaskKind(task).kind; // BUG-20260911-007：先兜底再分支（缺 kind 的旧口径简报按推断类型计数）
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
function f_globalTaskMatches(task, projRow, q) {
  if (!q) return true;
  const cur = task.current || {};
  return [projRow.name, projRow.root, cur.itemId, cur.title, cur.owner]
    .some((x) => String(x || '').toLowerCase().includes(q));
}

// 全局汇总条：只按本轮执行状态计数（REQ-20260913-003 去批次概念，不再统计排队中）。
function f_globalSummaryText(projects) {
  const tasks = projects.flatMap((p) => p.tasks || []);
  const by = { running: 0, prepared: 0, paused: 0, needs_attention: 0 };
  for (const t of tasks) {
    if (by[t.status] != null) by[t.status]++;
  }
  return `执行中 <b>${by.running}</b> · 待启动 <b>${by.prepared}</b> · 已暂停 <b>${by.paused}</b> · 待核对 <b>${by.needs_attention}</b>`;
}

// 模型目录查询：按 slug 取当前项目 Codex 模型元数据（模型表随项目状态，无 DOM）。
function f_cxModelInfo(components, modelId) {
  const models = components.state.codex?.models?.ok ? components.state.codex.models.models : [];
  return models.find((m) => m.slug === modelId) || null;
}

// ---------- 项目内任务面板纯规则（本轮处理记录词表与资格口径；View 留薄壳委托） ----------

// 本轮处理记录结果词表（runAttemptsHtml 状态 chip）：与 RUN_RESULT_LABEL 家族同源，
// 面向项目内任务面板行文——reported / done 归并为「已处理」，reserved / in-flight / running
// 归并为「处理中」。
// REQ-20261125-005：运行记录工作区状态词表（SPEC-11，与条目详情 worktree.state 同取值）
const f_WORKTREE_STATE_LABEL = {
  active: '在途', parked: '已停放', 'merge-failed': '合回失败', 'cleanup-pending': '已合回，清理待处理', merged: '已合回并删除',
};

const f_ATTEMPT_RESULT_LABEL = {
  reported: '已处理', done: '已处理', failed: '异常', blocked: '受阻', returned: '交回分析', interrupted: '已中断',
  skipped: '已出局', 'in-flight': '处理中', reserved: '处理中', running: '处理中', queued: '排队中',
};
// BUG-20260916-003：已取消的受阻回执标注（后端 listRuns 的 cancelled.kind）——
// item-done = 随条目确认完成关闭（有留痕）；item-done-legacy = 条目已完成的存量未标记回执。
// chip 保持「受阻」形态（不抹除回执历史），标注行说明取消原因。
const f_CANCELLED_NOTE_LABEL = {
  'item-done': '已取消（随条目完成关闭）',
  'item-done-legacy': '已取消（条目已完成）',
};

// 运行记录可重试资格：终态失败 / 中断 / 受阻且未被取消。BUG-20260916-003：已取消的受阻回执
// 不再提供「重新执行」——其条目已 done，续接/重建必然报「均不可入队」，是死路；保留
// failed / interrupted / 未取消 blocked 的既有入口。
function f_runRecordRetryable(r) {
  return ['failed', 'interrupted', 'blocked'].includes(r.result) && !r.cancelled;
}

// 全局总览状态筛选档（与 GLOBAL_KIND_FILTERS 同族词表；执行状态五档）。与批次状态词表
// 对齐（aborted/finished 不出现——接口侧已排除；queued 并入待启动口径展示）。
const f_GLOBAL_STATUS_FILTERS = [
  { key: 'all', label: '全部' },
  { key: 'running', label: '执行中' },
  { key: 'prepared', label: '待启动' },
  { key: 'paused', label: '已暂停' },
  { key: 'needs_attention', label: '待核对' },
];

// View 只提供输入、确认和展示能力；业务分支与请求收敛由 action 管理。
function f_createTaskInteractionActions(components) {
  const { requestSessionOpen, setQuickEntryBusy, syncAcceptance, state, toast, copyDispatchText, uiConfirm, refreshBatch, refreshRefine, refreshSummary, refreshTranslate, refreshTest, gotoRuns, renderGlobalView } = components;
  async function retryRunFromRecord(runId, kind) {
    if (!runId) return;
    const isRefine = kind === 'refine';
    const b = isRefine ? state.refine.data?.batch : state.batchData?.batch;
    const terminal = !!(b && (b.aborted || b.status === 'finished'));
    try {
      if (terminal) {
        const rec = (isRefine ? state.refine.data?.records : state.batchData?.records || []).find((x) => x.runId === runId);
        if (!rec) { toast('未找到该执行记录，请刷新后重试', true); return; }
        if (isRefine) {
          // REQ-20260909-011：去 Agent 化——重建只带条目（提示词单一通用版，mode 不再提交）；
          // REQ-20260910-027：开发人员设置已移除，请求不再携带该值
          const res = await window.ATBActions.tasks.createRefineForItems({ state }, [rec.itemId]);
          const copied = await copyDispatchText(res.prompt);
          toast(copied
            ? `任务已创建、提示词已复制，请在对应项目会话粘贴发送（条目 ${rec.itemId}；状态：待启动）`
            : '任务已创建，但复制失败：请展开提示词手动复制', !copied);
        } else {
          // BUG-20260916-002：blocked 终态记录且条目仍被原认领身份持有（in-progress）→ 生成续接
          // 提示词（同 owner 幂等续认 + 单项 /dev 流程承接），不再走普通新批次重建入队——该路径
          // 经 createBatch「已计划且未认领」候选过滤，对已认领条目必然报「均不可入队」。
          // 不满足续接条件时由后端指示回退：fallback=none（在途防线）直接给指引；
          // fallback=rebuild（人工已处理 / 身份变化）维持既有重建路径与报错口径。
          if (rec.result === 'blocked') {
            const c = await window.ATBActions.tasks.continueBlockedBatch({ state }, runId);
            if (c.ok) {
              state.batchContinue = { runId: c.runId, itemId: c.itemId, title: c.title, owner: c.owner, prompt: c.prompt };
              const copied = await copyDispatchText(c.prompt);
              toast(copied
                ? `✓ 已复制续接提示词（条目 ${c.itemId}，沿用原认领身份 ${c.owner}）：请先确认旧子代理已停止，再到原项目会话粘贴发送`
                : '已生成续接提示词，但复制失败：请在「记录」分区的续接提示词面板手动复制', !copied);
              return;
            }
            if (c.fallback === 'none') { toast(c.message, true); return; }
            // fallback === 'rebuild'：条件不符，走下方既有重建路径
          }
          await createBatchAndCopy({ ids: [rec.itemId] });
        }
        return;
      }
      const r = await (isRefine
        ? window.ATBActions.tasks.retryRefineRun({ state }, runId)
        : window.ATBActions.tasks.retryDevelopRun({ state }, runId));
      toast(`✓ ${r.notice || '已加入本轮重试队列'}`);
    } catch (e) {
      toast(e.message, true); // 不可重试：后端给出具体原因与人工处理指引
    } finally {
      if (isRefine) { state.refine.sig = ''; await refreshRefine(); }
      else { state.batchSig = ''; await refreshBatch(); }
    }
  }

  async function createRefineBatchAndCopy(opts = {}) {
    // REQ-20260917-001：fromLane = 需求页快捷入口就地创建——不切视图、不刷任务面板
    // （面板打开时由轮询吸收新任务），复制失败指引指向任务页「提示词」页签
    const fromLane = opts.fromLane === true;
    try {
      // 建轮委托 action（幂等返回与复制归 View）
      const res = await window.ATBActions.tasks.createRefineBatchFlow({ state });
      if (res.created === false) {
        const copied = await copyDispatchText(res.prompt);
        toast(`未新建完善任务：已有未结束的完善任务（幂等返回）${copied ? '，已复制其提示词' : ''}`, true);
      } else {
        const copied = await copyDispatchText(res.prompt);
        // REQ-20260908-026：统一成功口径——任务已创建、提示词已复制（复制成功 ≠ 执行中）
        if (copied) toast(`✓ 任务已创建、提示词已复制，请在对应项目会话粘贴发送（候选 ${res.counts.candidates}，子代理模式；状态：待启动）`);
        else if (fromLane) toast('任务已创建，但复制失败：请到「任务」页 AI 分析面板「提示词」页签手动复制（不会产生新任务）', true);
        else toast('任务已创建，但复制失败：请展开提示词手动复制，或点「重新复制」（不会创建新任务）', true);
      }
      if (!fromLane) { state.refine.sig = ''; await refreshRefine(); }
    } catch (e) {
      toast(e.message, true);
    }
  }

  // BUG-20261206-002：启动被拒的原因是不是「同一轮还没结束」。按服务端原因的开头识别——
  // 队列已空等其他原因不走拷贝，保持只提示原因的现状。
  // 私有：启动被拒后取本轮调度提示词——与「复制调度提示词」按钮同一接口（不新建任务）。
  // 都走会抛错的 i_fetchApi：非 2xx 抛出，交由「提示词获取失败」分支承接。
  // BUG-20261206-003 起「复制调度提示词 / 重新复制」按钮也经 f_rejectedTestPrompt 取提示词
  // （AI 测试分区复制路径不再走原始响应薄壳 fetchTestPrompt，见 copyTestPrompt 注释）。
  const f_rejectedDevelopPrompt = () => f_fetchDevelopPrompt(components);
  const f_rejectedTestPrompt = () => i_fetchApi('/api/test/prompt', {}, state.project);

  function f_isBusyRoundRejection(e) {
    return typeof e?.message === 'string' && e.message.startsWith(f_BUSY_ROUND_PREFIX);
  }

  // 私有：启动被拒且原因是「同一轮还没结束」时的反馈——保留被拒绝原因，并顺手把本轮的调度提示词
  // 拷贝到剪贴板（与「复制调度提示词」按钮同一接口），省得用户再去点一次。
  // 拷不出来时如实说明是「复制失败」还是「提示词获取失败」，并指引手动复制的位置；不说成已复制。
  // fetchPrompt：取本轮提示词；where：手动复制指引里的位置说明。返回给提示条的文字。
  async function f_busyRoundFeedback(e, fetchPrompt, where) {
    if (!f_isBusyRoundRejection(e)) return e.message; // 其他原因被拒：只提示原因，不取提示词、不动剪贴板
    let outcome;
    try {
      const res = await fetchPrompt();
      outcome = await copyDispatchText(res.prompt)
        ? '，已复制本轮提示词：请在当前项目的 Agent 会话粘贴发送，继续本轮'
        : `；复制失败，请${where}「复制调度提示词」手动复制`;
    } catch {
      outcome = `；提示词获取失败，请${where}「复制调度提示词」手动复制`;
    }
    return `${e.message}${outcome}`;
  }

  async function createBatchAndCopy(opts = {}) {
    // REQ-20260908-019：上限设置已移除，创建请求只带范围
    // REQ-20260909-011：去 Agent 化——不再提交执行 Agent（提示词单一通用版，可在任意一种
    // Agent 会话粘贴执行；服务端忽略遗留的 agent 入参）
    // REQ-20260910-027：开发人员设置已移除——不再提交该值、无 localStorage 记忆回退
    // REQ-20260908-026：opts.ids 显式范围（终态任务重试以单条目重建新任务）；
    // BUG-20260909-006：列表勾选集合回退已移除——缺省即为已计划队列全量候选
    // REQ-20260913-003：去批次概念——重复启动由服务端 400 明确提示（同一时间只有一轮执行），
    // 不再存在排队/幂等返回分支；成功回执不携带批次号。
    // REQ-20260917-001：opts.fromLane = 需求页快捷入口就地创建（不刷任务面板、复制失败
    // 指引指向任务页「提示词」页签），详见 laneQuickCreate 注释。
    const fromLane = opts.fromLane === true;
    const ids = (opts.ids && opts.ids.length) ? [...opts.ids] : null;
    try {
      // 建轮请求归 action（缺省即已计划队列全量候选）；复制提示词 / toast / 面板刷新归 View
      const res = await window.ATBActions.tasks.createBatchFlow({ state }, ids);
      if (res.created === false) {
        // 幂等返回旧轮（并发窗口）：如实说明未新建，不宣称「已创建」（REQ-20260906-022）
        const copied0 = await copyDispatchText(res.prompt);
        toast(`未新建任务：当前任务尚未结束${copied0 ? '，已复制其提示词' : '；复制失败请在下方手动复制'}`, true);
      } else {
        const copied = await copyDispatchText(res.prompt);
        if (copied) {
          // REQ-20260908-026：统一成功口径——任务已创建、提示词已复制
          toast(`✓ 任务已创建、提示词已复制，请在对应项目会话粘贴发送（候选 ${res.counts.candidates}；状态：待启动）`);
        } else if (fromLane) {
          toast('任务已创建，但复制失败：请到「任务」页 AI 开发面板「提示词」页签手动复制（不会产生新任务）', true);
        } else {
          toast('任务已创建，但复制失败：请在下方选中提示词手动复制，或点「重新复制」（不会产生新任务）', true);
        }
      }
      if (!fromLane) { state.batchSig = ''; await refreshBatch(); }
    } catch (e) {
      // BUG-20261206-002：同一轮还没结束被拒时，提示后直接拷贝本轮提示词（失败指引指向任务页 AI 开发面板）
      const where = fromLane ? '到「任务」页 AI 开发面板点' : '点';
      toast(await f_busyRoundFeedback(e, f_rejectedDevelopPrompt, where), true);
    }
  }

  async function copyBatchPrompt(okMsg) {
    try {
      const res = await window.ATBActions.tasks.fetchDevelopPrompt({ state }); // 重复获取同一轮任务提示词，不新建任务
      const copied = await copyDispatchText(res.prompt);
      if (copied) toast(`✓ ${okMsg}`);
      else toast('复制失败：请手动选中提示词文本复制', true);
      // REQ-20261201-012（README 界面展示）：回传复制结果，View 层据此给按钮「已复制」短暂反馈
      return copied;
    } catch (e) {
      toast(e.message, true);
      return false;
    }
  }

  async function toggleRefinePause() {
    const b = state.refine.data?.batch;
    if (!b) return;
    try {
      // REQ-20260913-003：缺省解析队首账本，前端不再传批次号
      await window.ATBActions.tasks.pauseRefineFlow({ state }, !b.pauseRequested);
      state.refine.sig = '';
      await refreshRefine();
    } catch (e) {
      toast(e.message, true);
    }
  }

  async function toggleBatchPause() {
    const b = state.batchData?.batch;
    if (!b) return;
    try {
      // REQ-20260913-003：缺省解析队首账本，前端不再传批次号
      await window.ATBActions.tasks.pauseBatchFlow({ state }, !b.pauseRequested);
      state.batchSig = '';
      await refreshBatch();
    } catch (e) {
      toast(e.message, true);
    }
  }

  async function abortRefineTask() {
    const b = state.refine.data?.batch;
    if (!b) return;
    const ok = await uiConfirm({
      title: '终止 AI 分析任务？',
      message: '确认后停止派发后续项：不再领取下一项，本轮全部处理记录保留；在途分析不受影响。在途子代理需在对应 Agent 会话人工停止。终止后可立即「启动新一轮」。',
      confirmText: '终止任务',
      danger: true,
    });
    if (!ok) return;
    try {
      // 终止委托 action（确认框归 View）
      const r = await window.ATBActions.tasks.abortRefineFlow({ state });
      toast(`✓ 已终止完善任务：${r.notice || ''}`);
      state.refine.sig = '';
      await refreshRefine();
    } catch (e) {
      toast(e.message, true);
    }
  }

  async function abortDevTask() {
    const b = state.batchData?.batch;
    if (!b) return;
    const ok = await uiConfirm({
      title: '终止 AI 开发任务？',
      message: '确认后停止派发后续项：不再领取下一项，本轮全部处理记录保留；在途执行不受影响，实施锁保留给在途运行。在途子代理需在对应 Agent 会话人工停止。终止后可立即「启动新一轮」。',
      confirmText: '终止任务',
      danger: true,
    });
    if (!ok) return;
    try {
      // 终止委托 action（确认框归 View）
      const r = await window.ATBActions.tasks.abortBatchFlow({ state });
      toast(`✓ 已终止开发任务：${r.notice || ''}`);
      state.batchSig = '';
      await refreshBatch();
    } catch (e) {
      toast(e.message, true);
    }
  }

  async function abortSummaryTask() {
    const run = state.summary.data?.run;
    if (!run || run.phase !== 'running') return;
    const ok = await uiConfirm({
      title: '终止 AI 总结任务？',
      message: '确认后本轮任务中断收尾：残留「正在总结」回退待处理、已总结文件保留，独立锁释放，可立即重新启动续跑。在途执行子代理需在对应 Agent 会话人工停止。',
      confirmText: '终止任务',
      danger: true,
    });
    if (!ok) return;
    try {
      const r = await window.ATBActions.tasks.abortDocsSummaryRun({ state }, run.runId);
      toast(`✓ 已终止 AI 总结任务：${r.notice || ''}`);
      state.summary.sig = '';
      await refreshSummary();
    } catch (e) {
      toast(e.message, true);
    }
  }

  async function abortTranslateTask() {
    const run = state.translate.data?.run;
    if (!run || run.phase !== 'running') return;
    const ok = await uiConfirm({
      title: '终止 AI 翻译任务？',
      message: '确认后本轮任务中断收尾：残留「正在翻译」回退待处理、已翻译文件保留，独立锁释放，可立即重新启动续跑。在途执行子代理需在对应 Agent 会话人工停止。',
      confirmText: '终止任务',
      danger: true,
    });
    if (!ok) return;
    try {
      const r = await window.ATBActions.tasks.abortDocsTranslateRun({ state }, run.runId);
      toast(`✓ 已终止 AI 翻译任务：${r.notice || ''}`);
      state.translate.sig = '';
      await refreshTranslate();
    } catch (e) {
      toast(e.message, true);
    }
  }

  // REQ-20260908-024：AI 测试开一轮 = 开一轮 + 复制调度提示词（复制归 View）。队列已空 / 本轮仍在进行时
  // 服务端 400 明确提示，面板保持原状（不开新一轮）。队列已空只提示原因；本轮仍在进行时
  // 提示后直接拷贝本轮提示词（BUG-20261206-002）。
  async function createTestAndCopy() {
    try {
      const res = await window.ATBActions.tasks.createTestFlow({ state });
      const copied = await copyDispatchText(res.prompt);
      if (copied) {
        toast(`✓ AI 测试任务已创建、提示词已复制，请在当前项目的 Agent 会话粘贴发送（待测试候选 ${res.counts.candidates}；状态：待启动）`);
      } else {
        toast('任务已创建，但复制失败：请在下方选中提示词手动复制，或点「重新复制」（不会产生新任务）', true);
      }
      state.test.sig = '';
      await refreshTest();
    } catch (e) {
      // BUG-20261206-002：同一轮还没结束被拒时，提示后直接拷贝本轮提示词
      toast(await f_busyRoundFeedback(e, f_rejectedTestPrompt, '点'), true);
    }
  }

  // REQ-20260908-024 规格 8 第 4 条：按条目发起 AI 测试 = 为指定条目开指定轮 + 复制带该条目编号的调度
  // 提示词（复制归 View）。同一时间仍只有一轮执行、该条目此刻不可领时，服务端 400 带编号与原因明确提示，
  // 面板保持原状（不开轮）。其中「同一轮还没结束」被拒时提示后直接拷贝本轮提示词（BUG-20261206-002）。
  async function createTestForItemAndCopy(itemId) {
    try {
      const res = await window.ATBActions.tasks.createTestFlow({ state }, itemId);
      const copied = await copyDispatchText(res.prompt);
      if (copied) {
        toast(`✓ 已按条目发起 AI 测试、提示词已复制，请在当前项目的 Agent 会话粘贴发送（本轮只领取并测试 ${itemId}；该条收尾后本轮自动结束）`);
      } else {
        toast('任务已发起，但复制失败：请到提示词分区选中提示词手动复制，或点「重新复制」（不会产生新任务）', true);
      }
      state.test.sig = '';
      await refreshTest();
    } catch (e) {
      // BUG-20261206-002：同一轮还没结束被拒时，拷贝的是本轮通用提示词（指定条目的轮没有开出来）
      toast(await f_busyRoundFeedback(e, f_rejectedTestPrompt, '点'), true);
    }
  }

  // REQ-20260908-024：只复制 AI 测试调度提示词（不开一轮；本轮进行中要在新会话继续时用它）。
  // BUG-20261206-003：取提示词改走会抛错、直接返回载荷的 f_rejectedTestPrompt（同一接口
  // /api/test/prompt，与「开始」被拒后的拷贝同通道，对齐 AI 开发分区 copyBatchPrompt）——
  // 原来走原始响应薄壳 fetchTestPrompt（返回 { status, body, … } 信封、不抛错）却按拆包
  // 写法取 res.prompt，恒为 undefined：剪贴板被写成文字「undefined」还提示已复制。改后
  // 接口失败由 catch 如实提示原因，不写剪贴板、不说已复制。
  async function copyTestPrompt(okMsg) {
    try {
      const res = await f_rejectedTestPrompt();
      const copied = await copyDispatchText(res.prompt);
      if (copied) toast(`✓ ${okMsg}`);
      else toast('复制失败：请手动选中提示词文本复制', true);
    } catch (e) {
      toast(e.message, true);
    }
  }

  // REQ-20260908-024：终止本轮 AI 测试——二次确认（确认框归 View）后只写终止标记：停止派发后续项，
  // 在途运行不受影响（子代理仍可交回执），之后可以再点「开始」开新一轮。
  async function abortTestTask() {
    const b = state.test.data?.batch;
    if (!b) return;
    const ok = await uiConfirm({
      title: '终止 AI 测试任务？',
      message: '确认后停止派发后续项：不再领取下一项，本轮全部处理记录保留；在途测试不受影响（子代理仍可交回执，新用例照常核验、合回）。在途子代理需在对应 Agent 会话人工停止。之后可以再点「开始」开新一轮。',
      confirmText: '终止任务',
      danger: true,
    });
    if (!ok) return;
    try {
      const r = await window.ATBActions.tasks.abortTestFlow({ state });
      toast(`✓ 已终止 AI 测试任务：${r.notice || ''}`);
      state.test.sig = '';
      await refreshTest();
    } catch (e) {
      toast(e.message, true);
    }
  }

  async function refreshGlobal() {
    if (!state.global.open) return;
    if (!state.global.data) {
      state.global.loading = true; // 首载先渲染骨架占位（不阻塞面板关闭）
      renderGlobalView();
    }
    try {
      const data = await window.ATBActions.tasks.fetchGlobalBatchOverview({ state });
      state.global.loading = false;
      state.global.error = null;
      state.global.data = data;
      renderGlobalView();
    } catch (e) {
      state.global.loading = false;
      state.global.error = e.message; // 保留上一次数据（#pollState 口径），下一轮轮询自动重试
      renderGlobalView();
    }
  }
  async function copyPromptAndOpenSession(agent, url) {
    if (state.sessionEntryBusy) return;
    state.sessionEntryBusy = true;
    try {
      const label = agent === 'codex' ? 'Codex 新会话' : 'Zcode 工作区';
      let prompt = null;
      let fetchErr = null;
      if (state.batch.mode === 'refine') {
        prompt = state.refine.data?.batch?.prompt || null;
      } else if (state.batch.mode === 'test') {
        // REQ-20260908-024：AI 测试分区带走本分区的调度提示词（不新建任务）
        try {
          const res = await window.ATBActions.tasks.fetchTestPrompt({ state });
          prompt = res?.prompt || null;
        } catch (e) {
          fetchErr = e;
        }
      } else {
        try {
          const res = await window.ATBActions.tasks.fetchDevelopPrompt({ state }); // 同「重新复制」：重复获取同一批次提示词，不新建批次
          prompt = res?.prompt || null;
        } catch (e) {
          fetchErr = e;
        }
      }
      if (fetchErr) {
        requestSessionOpen(url);
        toast(`提示词获取失败（${fetchErr.message}）：已请求打开 ${label}，请回任务面板点「重新复制」后再粘贴`, true);
        return;
      }
      if (!prompt) {
        requestSessionOpen(url);
        toast(`当前面板暂无任务提示词，请先创建任务；已请求打开 ${label}（${state.project}），可稍后从提示词分区「重新复制」`);
        return;
      }
      const copied = await copyDispatchText(prompt); // 失败时其 toast 由下方完整指引覆盖
      requestSessionOpen(url);
      if (copied) {
        toast(`✓ 已复制提示词并请求打开 ${label}（${state.project}）：请在新建会话中粘贴发送`);
      } else {
        toast(`复制失败：已请求打开 ${label}（${state.project}），请回任务面板点「重新复制」后再粘贴`, true);
      }
    } finally {
      state.sessionEntryBusy = false;
    }
  }

  async function laneQuickCreate(disabled = false) {
    // REQ-20260908-024：待测试档的「AI 测试」入口只跳转到任务页的 AI 测试分区（不就地开一轮）
    if (state.reqFilter === 'confirming') { if (!disabled) gotoRuns('test'); return; }
    if (disabled || state.laneQuick.pending || !['accepted','planned'].includes(state.reqFilter)) return;
    state.laneQuick.pending = true; setQuickEntryBusy(true);
    try { if (state.reqFilter === 'accepted') await createRefineBatchAndCopy({ fromLane: true }); else await createBatchAndCopy({ fromLane: true }); }
    finally { state.laneQuick.pending = false; setQuickEntryBusy(false); syncAcceptance(); }
  }
  return { copyPromptAndOpenSession, laneQuickCreate, retryRunFromRecord, createRefineBatchAndCopy, createBatchAndCopy, copyBatchPrompt, toggleRefinePause, toggleBatchPause, abortRefineTask, abortDevTask, forceCloseoutFlow: f_forceCloseoutFlow, abortSummaryTask, abortTranslateTask, createTestAndCopy, createTestForItemAndCopy, copyTestPrompt, abortTestTask, refreshGlobal };
}

// 内部：聚合本域 action，供同包桥接层通过具名导入使用。
export const i_tasksActions = { fetchBatchGlobal: f_fetchBatchGlobal, fetchBatchCurrent: f_fetchBatchCurrent, fetchBatchPrompt: f_fetchBatchPrompt, fetchBatchRecords: f_fetchBatchRecords, createBatchRun: f_createBatchRun, pauseBatch: f_pauseBatch, retryBatch: f_retryBatch, continueBatch: f_continueBatch, abortBatch: f_abortBatch, deleteBatch: f_deleteBatch, fetchRefineCandidates: f_fetchRefineCandidates, fetchRefineCurrent: f_fetchRefineCurrent, fetchRefineRecords: f_fetchRefineRecords, createRefineRun: f_createRefineRun, pauseRefine: f_pauseRefine, abortRefine: f_abortRefine, retryRefine: f_retryRefine, resumeRefinePrompt: f_resumeRefinePrompt, createRefineForItems: f_createRefineForItems, continueBlockedBatch: f_continueBlockedBatch, retryRefineRun: f_retryRefineRun, retryDevelopRun: f_retryDevelopRun, fetchGlobalBatchOverview: f_fetchGlobalBatchOverview, fetchDevelopPrompt: f_fetchDevelopPrompt, fetchCronTasks: f_fetchCronTasks, fetchCronGlobal: f_fetchCronGlobal, fetchCronRunDetail: f_fetchCronRunDetail, createCronTask: f_createCronTask, updateCronTask: f_updateCronTask, deleteCronTask: f_deleteCronTask, abortCronRun: f_abortCronRun, triggerCronRun: f_triggerCronRun, abortDocsSummaryRun: f_abortDocsSummaryRun, abortDocsTranslateRun: f_abortDocsTranslateRun, refreshBatchData: f_refreshBatchData, createBatchFlow: f_createBatchFlow, pauseBatchFlow: f_pauseBatchFlow, abortBatchFlow: f_abortBatchFlow, refreshRefineData: f_refreshRefineData, createRefineBatchFlow: f_createRefineBatchFlow, pauseRefineFlow: f_pauseRefineFlow, abortRefineFlow: f_abortRefineFlow, fetchTestCurrent: f_fetchTestCurrent, fetchTestPrompt: f_fetchTestPrompt, fetchTestRecords: f_fetchTestRecords, createTestRun: f_createTestRun, abortTest: f_abortTest, refreshTestData: f_refreshTestData, createTestFlow: f_createTestFlow, abortTestFlow: f_abortTestFlow, testStatusLabel: f_testStatusLabel, testMergeLabel: f_testMergeLabel, testTransitionLabel: f_testTransitionLabel, testCountsParts: f_testCountsParts, refreshDocsSummaryData: f_refreshDocsSummaryData, refreshDocsTranslateData: f_refreshDocsTranslateData, batchStatusLabel: f_batchStatusLabel, taskAgentModeText: f_taskAgentModeText, RUN_RESULT_LABEL: f_RUN_RESULT_LABEL, REFINE_RESULT_LABEL: f_REFINE_RESULT_LABEL, itemKindLabel: f_itemKindLabel, autoPlanNoteOf: f_autoPlanNoteOf, GLOBAL_KIND_FILTERS: f_GLOBAL_KIND_FILTERS, GLOBAL_KIND_LABEL: f_GLOBAL_KIND_LABEL, GLOBAL_KIND_PREFIXES: f_GLOBAL_KIND_PREFIXES, globalTaskKind: f_globalTaskKind, globalTaskStatusKey: f_globalTaskStatusKey, globalCountsParts: f_globalCountsParts, globalTaskMatches: f_globalTaskMatches, globalSummaryText: f_globalSummaryText, cxModelInfo: f_cxModelInfo, ATTEMPT_RESULT_LABEL: f_ATTEMPT_RESULT_LABEL, WORKTREE_STATE_LABEL: f_WORKTREE_STATE_LABEL, CANCELLED_NOTE_LABEL: f_CANCELLED_NOTE_LABEL, runRecordRetryable: f_runRecordRetryable, GLOBAL_STATUS_FILTERS: f_GLOBAL_STATUS_FILTERS, createTaskInteractionActions: f_createTaskInteractionActions };
