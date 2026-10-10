// 发布域 action：版本计划发布运行账本、SKU 映射、产品发布状态与配置、冻结链路与构建版本账本，
// 以及发布文档 AI 总结 / 翻译收敛（任务模块子面板数据源）。
import { fetchApi, fetchApiResponse } from './http.mjs';

const call = (components, pathname, opts = {}) =>
  fetchApiResponse(pathname, opts, components.state.project);
const post = (components, pathname, payload) => call(components, pathname, { method: 'POST', body: payload ?? {} });

export const fetchReleaseState = (components) => call(components, '/api/release/state');
export const fetchReleaseTargets = (components) => call(components, '/api/release/targets');
export const createReleaseRun = (components, payload) => post(components, '/api/release/run', payload);
export const fetchReleaseRun = (components, id) => call(components, `/api/release/run/${encodeURIComponent(id)}`);
export const saveReleaseRun = (components, payload) => post(components, '/api/release/run/save', payload);
export const saveSkuMapping = (components, payload) => post(components, '/api/release/sku', payload);
export const fetchProductReleaseState = (components) => call(components, '/api/product-release/state');
export const saveProductReleaseConfig = (components, payload) => post(components, '/api/product-release/config', payload);
export const freezeFromBuild = (components, payload) => post(components, '/api/product-release/from-build', payload);
export const fetchProductReleaseRun = (components, id) => call(components, `/api/product-release/run/${encodeURIComponent(id)}`);
export const fetchProductReleasePlan = (components, id) => call(components, `/api/product-release/run/${encodeURIComponent(id)}/plan`);
export const createBuildVersion = (components, payload) => post(components, '/api/build/version', payload);
export const deleteBuildVersion = (components, payload) => post(components, '/api/build/version/delete', payload);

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
