// 发布域 action：版本计划发布运行账本、SKU 映射、产品发布状态与配置、冻结链路与构建版本
// 账本的读取与写入通道（任务模块子面板的 AI 总结 / 翻译收敛已收归 actions/tasks.mjs）。
import { fetchApiResponse } from './http.mjs';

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
