// Git 工作流域 action：dev 分支工作流与条目提交状态索引。
// 两层形态：数据薄壳（fetchBranchState / initDevBoard / fetchCommitStatus）透传原始响应；
// 业务 action（View–Action 契约，行为覆盖见 web-actions/settings-flow.mjs）承接分支状态
// 收敛与切 dev 收敛。设置页 DOM 与确认框归 View。
import { fetchApi, fetchApiResponse } from './http.mjs';

const call = (components, pathname, opts = {}) =>
  fetchApiResponse(pathname, opts, components.state.project);
const post = (components, pathname, payload) => call(components, pathname, { method: 'POST', body: payload ?? {} });

export const fetchBranchState = (components) => call(components, '/api/git/branch-state');
export const initDevBoard = (components) => post(components, '/api/git/init-dev');
export const fetchCommitStatus = (components) => call(components, '/api/commit/item-status');

// ---------- 业务 action（View–Action 契约，行为覆盖见 web-actions/settings-flow.mjs） ----------

// components 契约：state（git：{ loading, data, error }）。

// 分支状态加载（设置页进入 / 切 dev 后刷新）：失败保留上次数据并记录 error（可重试）。
export async function refreshBranchState(components) {
  const { state } = components;
  state.git.loading = true;
  state.git.error = null;
  try {
    const d = await fetchApi('/api/git/branch-state', {}, state.project);
    state.git.loading = false;
    state.git.data = d;
    return d;
  } catch (e) {
    state.git.loading = false;
    state.git.error = e.message;
    throw e;
  }
}

// 切换至 dev 分支：dev 不存在按需创建再切换；仅本地操作不 push（失败保留现场可重试，抛错）。
export async function switchDevBranch(components) {
  const { state } = components;
  return fetchApi('/api/git/init-dev', { method: 'POST', body: {} }, state.project);
}
