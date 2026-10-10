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
