// 待人工决策（hold）域 action：聚合清单 / 详情读取，与逐题作答、答齐复工、作废。
import { fetchApiResponse } from './http.mjs';

const call = (components, pathname, opts = {}) =>
  fetchApiResponse(pathname, opts, components.state.project);
const post = (components, pathname, payload) => call(components, pathname, { method: 'POST', body: payload ?? {} });
const withQuery = (pathname, key, value) => (value == null ? pathname : `${pathname}?${key}=${encodeURIComponent(value)}`);

export const fetchHolds = (components, all) => call(components, withQuery('/api/holds', 'all', all ? '1' : null));
export const fetchHold = (components, id) => call(components, `/api/hold/${encodeURIComponent(id)}`);
export const answerHold = (components, id, payload) => post(components, `/api/hold/${encodeURIComponent(id)}/answer`, payload);
export const resumeHold = (components, id) => post(components, `/api/hold/${encodeURIComponent(id)}/resume`);
export const cancelHold = (components, id, payload) => post(components, `/api/hold/${encodeURIComponent(id)}/cancel`, payload);
