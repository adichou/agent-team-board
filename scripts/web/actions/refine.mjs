// 批量完善域 action：候选清单 / 当前轮 / 执行记录的读取，与建轮、暂停恢复、终止、重试。
import { fetchApiResponse } from './http.mjs';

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
