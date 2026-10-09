// 挂起确认域 action：聚合清单 / 详情 / 差异 / 任务状态读取，与已答确认、保留挂起、
// 重新核验（异步任务）与指纹确认继续。
import { fetchApiResponse } from './http.mjs';

const call = (components, pathname, opts = {}) =>
  fetchApiResponse(pathname, opts, components.state.project);
const post = (components, pathname, payload) => call(components, pathname, { method: 'POST', body: payload ?? {} });
const withQuery = (pathname, key, value) => (value == null ? pathname : `${pathname}?${key}=${encodeURIComponent(value)}`);

export const fetchConfirms = (components, all) => call(components, withQuery('/api/confirms', 'all', all ? '1' : null));
export const fetchConfirm = (components, id) => call(components, `/api/confirms/${encodeURIComponent(id)}`);
export const fetchConfirmDiff = (components, id) => call(components, `/api/confirms/${encodeURIComponent(id)}/diff`);
export const answerConfirm = (components, id, answers) => post(components, `/api/confirms/${encodeURIComponent(id)}/answer`, { answers });
export const keepConfirm = (components, id, payload) => post(components, `/api/confirms/${encodeURIComponent(id)}/keep`, payload ?? {});
export const fetchConfirmTask = (components, id) => call(components, `/api/confirms/${encodeURIComponent(id)}/task`);
export const triggerConfirmVerify = (components, id, payload) => post(components, `/api/confirms/${encodeURIComponent(id)}/verify`, payload ?? {});
export const confirmContinue = (components, id, payload) => post(components, `/api/confirms/${encodeURIComponent(id)}/continue`, payload ?? {});
