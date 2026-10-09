// 批量开发域 action：全局汇总 / 当前轮 / 提示词 / 执行记录的读取，与建轮、暂停恢复、终止、删除、重试、续接。
import { fetchApiResponse } from './http.mjs';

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
