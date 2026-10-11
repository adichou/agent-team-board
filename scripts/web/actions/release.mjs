// 发布域 action：版本计划发布运行账本、SKU 映射、产品发布状态与配置、冻结链路与构建版本
// 账本的读取与写入通道（任务模块子面板的 AI 总结 / 翻译收敛已收归 actions/tasks.mjs）。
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

// 构建发布配置（官网仓库根 / 产品 ID / 上架目标）：设置页读取与保存（View 直调，解析载荷）
export function fetchPublishConfig(components) {
  return fetchApi('/api/build-publish/config', {}, components.state.project);
}
export function savePublishConfig(components, payload) {
  return fetchApi('/api/build-publish/config', { method: 'POST', body: payload ?? {} }, components.state.project);
}

// ---------- 发布域词表与筛选口径（无状态；release.js View 留薄壳 / 经桥取用） ----------

// 发布目标（表单与列表共用顺序）：web / storage 预留未开放。
export const RELEASE_TARGETS = [
  { key: 'git', label: 'Git 远端', enabled: true },
  { key: 'apple', label: 'Apple App Store', enabled: true },
  { key: 'electron', label: '桌面应用（Electron）', enabled: true },
  { key: 'web', label: '网站', enabled: false },
  { key: 'storage', label: '网络存储', enabled: false },
];
export const RELEASE_TARGET_LABEL = Object.fromEntries(RELEASE_TARGETS.map((x) => [x.key, x.label]));
export const RELEASE_PLATFORM_LABEL = { mac: 'macOS', win: 'Windows' };
export const RELEASE_CHIP_CLASS = (target) => (target === 'git' ? 'git' : target === 'apple' ? 'apple' : target === 'electron' ? 'electron' : 'web');
export const RELEASE_STATUS_LABEL = {
  draft: '草稿', prechecking: '预检', running: '进行中', 'waiting-manual': '等待人工',
  succeeded: '成功', failed: '失败', canceled: '已取消',
};
export const RELEASE_STATUS_ORDER = ['draft', 'prechecking', 'running', 'waiting-manual', 'succeeded', 'failed', 'canceled'];

// 产品发布运行状态词表（PREL 二级页签，REQ-20260915-002）：成功态文案为「已发布」。
export const RELEASE_PRODUCT_STATUS_LABEL = {
  draft: '草稿', prechecking: '预检', running: '进行中', 'waiting-manual': '等待人工',
  succeeded: '已发布', failed: '失败', canceled: '已取消',
};
// 产品发布产物目标状态词表（webapp / site 等 targets 键）。
export const RELEASE_TARGET_STATUS_LABEL = { pending: '待执行', running: '进行中', done: '已完成', failed: '失败', canceled: '已取消' };

// 运行列表筛选：目标 + 状态双维（空值 = 不过滤），保序不过滤翻页。
export function filterReleaseRuns(components, runs) {
  const { targetFilter, statusFilter } = components.state;
  return (runs || []).filter((r) => (!targetFilter || r.target === targetFilter)
    && (!statusFilter || r.status === statusFilter));
}
