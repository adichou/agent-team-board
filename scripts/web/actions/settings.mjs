// 设置域 action：任务设置、派发设置、CLI 命令清单与布局状态探测。
import { fetchApiResponse } from './http.mjs';

const call = (components, pathname, opts = {}) =>
  fetchApiResponse(pathname, opts, components.state.project);
const post = (components, pathname, payload) => call(components, pathname, { method: 'POST', body: payload ?? {} });

export const fetchTaskSettings = (components) => call(components, '/api/tasks/settings');
export const saveTaskSettings = (components, payload) => post(components, '/api/tasks/settings', payload);
export const fetchDispatchSettings = (components) => call(components, '/api/dispatch/settings');
export const saveDispatchSettings = (components, payload) => post(components, '/api/dispatch/settings', payload);
export const fetchCliCommands = (components) => call(components, '/api/cli/commands');
export const fetchLayoutState = (components, payload) => post(components, '/api/layout/state', payload);
