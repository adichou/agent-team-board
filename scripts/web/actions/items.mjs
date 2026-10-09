// 条目域 action：创建 / 详情 / 状态流转 / 删除 / 改标题 / 编辑内容 / 文档与附件读取 / 搜索。
// 数据 action 统一返回 { status, ok, body, text, headers }（原始响应形态），由调用方判定契约。
import { fetchApiResponse } from './http.mjs';

const call = (components, pathname, opts = {}) =>
  fetchApiResponse(pathname, opts, components.state.project);
const post = (components, pathname, payload) => call(components, pathname, { method: 'POST', body: payload ?? {} });

export const fetchBoardData = (components) => call(components, '/api/board');
export const createItem = (components, payload) => post(components, '/api/new', payload);
export const fetchItem = (components, id) => call(components, `/api/item/${encodeURIComponent(id)}`);
export const transitionItem = (components, id, payload) => post(components, `/api/item/${encodeURIComponent(id)}/status`, payload);
export const destroyItem = (components, id) => call(components, `/api/item/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const renameItemTitle = (components, id, payload) => post(components, `/api/item/${encodeURIComponent(id)}/title`, payload);
export const editItemContent = (components, id, payload) => post(components, `/api/item/${encodeURIComponent(id)}/content`, payload);
export const fetchItemDoc = (components, id, name) => call(components, `/api/item/${encodeURIComponent(id)}/doc/${encodeURIComponent(name)}`);
export const fetchItemAttachment = (components, id, name) => call(components, `/api/item/${encodeURIComponent(id)}/attachment/${encodeURIComponent(name)}`);
export const searchItems = (components, q) => call(components, `/api/search?q=${encodeURIComponent(q ?? '')}`);
