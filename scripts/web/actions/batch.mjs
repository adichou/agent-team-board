// 批量开发域 action：全局汇总 / 当前轮 / 提示词 / 执行记录的读取，与建轮、暂停恢复、终止、删除、重试、续接。
// 两层形态：数据薄壳（fetch* / createBatchRun / pauseBatch / …）透传原始响应；
// 业务 action（View–Action 契约，行为覆盖见 web-actions/batch-flow.mjs）承接当前轮收敛
// （签名变化才重绘，避免打断点击 / 勾选）与建轮 / 暂停 / 终止。启动复制提示词、确认框、
// toast 与面板编排归 View。
import { fetchApi, fetchApiResponse } from './http.mjs';

const call = (components, pathname, opts = {}) =>
  fetchApiResponse(pathname, opts, components.state.project);
const post = (components, pathname, payload) => call(components, pathname, { method: 'POST', body: payload ?? {} });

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

// ---------- 业务 action（View–Action 契约，行为覆盖见 web-actions/batch-flow.mjs） ----------

// components 契约：state（batchData / batchSig）+ renderBatchDrawer() 渲染回调。

// 当前轮收敛：GET → 载荷收敛进 state.batchData；签名（批次 / 当前项 / 计数 / 统计 / 待处理 /
// 记录数 / 记录行）变化才驱动渲染回调。失败抛错由调用方（轮询编排）容错。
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

// 建轮（启动开发 = 建轮 + 复制提示词，复制归 View）：ids 缺省即已计划队列全量候选；
// 同一时间只有一轮执行，重复启动服务端 400 明确提示（抛错）。
export async function createBatchFlow(components, ids) {
  const { state } = components;
  return fetchApi('/api/batch/create', { method: 'POST', body: ids && ids.length ? { ids } : {} }, state.project);
}

// 暂停 / 恢复后续领取：当前项继续执行，完成后暂停，不再领取下一项。
export async function pauseBatchFlow(components, paused) {
  const { state } = components;
  return fetchApi('/api/batch/pause', { method: 'POST', body: { paused } }, state.project);
}

// 终止：停止派发后续项；剩余项出局、在途项标记人工终止并释放占用（执行记录保留）。
export async function abortBatchFlow(components) {
  const { state } = components;
  return fetchApi('/api/batch/abort', { method: 'POST', body: {} }, state.project);
}
