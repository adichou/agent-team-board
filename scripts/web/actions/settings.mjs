// 设置域 action：任务设置、派发设置、CLI 命令清单与布局状态探测。
// 两层形态：数据薄壳（fetch* / save* / fetchLayoutState）透传原始响应；
// 业务 action（View–Action 契约，行为覆盖见 web-actions/settings-flow.mjs）承接批量任务
// 设置加载 / 保存收敛与布局检测收敛。设置视图 DOM、toast 与官网 / 上架目标（发布域配置）归 View / 后续迁移。
import { fetchApi, fetchApiResponse } from './http.mjs';

const call = (components, pathname, opts = {}) =>
  fetchApiResponse(pathname, opts, components.state.project);
const post = (components, pathname, payload) => call(components, pathname, { method: 'POST', body: payload ?? {} });

export const fetchTaskSettings = (components) => call(components, '/api/tasks/settings');
export const saveTaskSettings = (components, payload) => post(components, '/api/tasks/settings', payload);
export const fetchDispatchSettings = (components) => call(components, '/api/dispatch/settings');
export const saveDispatchSettings = (components, payload) => post(components, '/api/dispatch/settings', payload);
export const fetchCliCommands = (components) => call(components, '/api/cli/commands');
export const fetchLayoutState = (components, payload) => post(components, '/api/layout/state', payload);

// ---------- 业务 action（View–Action 契约，行为覆盖见 web-actions/settings-flow.mjs） ----------

// components 契约：state（tasks：{ loading, error, settings } / layout：{ loading, data, error }）。

// 批量任务设置加载：加载态 / 错误入状态容器；成功收敛 settings（空对象也视为已加载，
// 避免每轮轮询重复拉取）；失败且从未成功时 settings 置 null（视图渲染错误骨架）。
export async function refreshTaskSettingsData(components) {
  const { state } = components;
  state.tasks.loading = true;
  state.tasks.error = null;
  try {
    const r = await fetchApi('/api/tasks/settings', {}, state.project);
    state.tasks.settings = r.settings || {};
  } catch (e) {
    state.tasks.error = e.message;
    if (state.tasks.settings == null) state.tasks.settings = null;
  } finally {
    state.tasks.loading = false;
  }
  return { settings: state.tasks.settings, error: state.tasks.error };
}

// 保存批量任务设置（完善流转开关等）：非法值服务端整体拒绝不落半截配置（抛错由 View
// 就近提示）；成功后以服务端返回收敛本地设置。
export async function saveTaskSettingsFlow(components, payload) {
  const { state } = components;
  const r = await fetchApi('/api/tasks/settings', { method: 'POST', body: payload }, state.project);
  state.tasks.settings = r.settings;
  return r;
}

// 数据布局检测：legacy / modern / hint 收敛进 state.layout（registry 级探测，body 携带路径；
// 失败记录 error，视图可重试）。busy 标志归 View。
export async function refreshLayoutStateData(components, projectRoot) {
  const { state } = components;
  state.layout.loading = true;
  try {
    const d = await fetchApi('/api/layout/state', { method: 'POST', body: { path: projectRoot } });
    state.layout.loading = false;
    state.layout.data = d;
    return d;
  } catch (e) {
    state.layout.loading = false;
    state.layout.error = e.message;
    throw e;
  }
}
