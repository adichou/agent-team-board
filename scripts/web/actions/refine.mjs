// 批量完善域 action：候选清单 / 当前轮 / 执行记录的读取，与建轮、暂停恢复、终止、重试。
// 两层形态：数据薄壳（fetch* / createRefineRun / pauseRefine / …）透传原始响应；
// 业务 action（View–Action 契约，行为覆盖见 web-actions/batch-flow.mjs）承接当前轮收敛
// （含候选清单拼装、签名变化才重绘）与建轮 / 暂停 / 终止。启动复制提示词与面板编排归 View。
import { fetchApi, fetchApiResponse } from './http.mjs';

const call = (components, pathname, opts = {}) =>
  fetchApiResponse(pathname, opts, components.state.project);
const post = (components, pathname, payload) => call(components, pathname, { method: 'POST', body: payload ?? {} });
const withQuery = (pathname, key, value) => (value == null ? pathname : `${pathname}?${key}=${encodeURIComponent(value)}`);

export const fetchRefineCandidates = (components, ids) => call(components, withQuery('/api/refine/candidates', 'ids', ids));
export const fetchRefineCurrent = (components) => call(components, '/api/refine/current');
export const fetchRefineRecords = (components) => call(components, '/api/refine/records');
export const createRefineRun = (components) => post(components, '/api/refine/create');
export const pauseRefine = (components, payload) => post(components, '/api/refine/pause', payload);
export const abortRefine = (components) => post(components, '/api/refine/abort');
export const retryRefine = (components, payload) => post(components, '/api/refine/retry', payload);

// ---------- 业务 action（View–Action 契约，行为覆盖见 web-actions/batch-flow.mjs refine 用例集） ----------

// components 契约：state（refine：{ data, sig }）+ renderBatchDrawer() 渲染回调。

// 当前轮收敛：并行拉当前轮与候选清单，拼装 data（current + candidates）收敛进 state.refine；
// 签名（批次 / 计数 / 下一动作 / 统计 / 记录数 / 活跃轮 / 候选行 / 记录行）变化才驱动渲染回调。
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

// 建轮（启动完善 = 建轮 + 复制提示词，复制归 View）；同一时间只有一轮执行，重复启动抛错。
export async function createRefineBatchFlow(components) {
  const { state } = components;
  return fetchApi('/api/refine/create', { method: 'POST', body: {} }, state.project);
}

// 暂停 / 恢复后续领取。
export async function pauseRefineFlow(components, paused) {
  const { state } = components;
  return fetchApi('/api/refine/pause', { method: 'POST', body: { paused } }, state.project);
}

// 终止：停止派发后续项（记录保留）。
export async function abortRefineFlow(components) {
  const { state } = components;
  return fetchApi('/api/refine/abort', { method: 'POST', body: {} }, state.project);
}
