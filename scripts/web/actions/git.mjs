// Git 工作流域 action：dev 分支工作流与条目提交状态索引。
import { fetchApiResponse } from './http.mjs';

const call = (components, pathname, opts = {}) =>
  fetchApiResponse(pathname, opts, components.state.project);
const post = (components, pathname, payload) => call(components, pathname, { method: 'POST', body: payload ?? {} });

export const fetchBranchState = (components) => call(components, '/api/git/branch-state');
export const initDevBoard = (components) => post(components, '/api/git/init-dev');
export const fetchCommitStatus = (components) => call(components, '/api/commit/item-status');
