// 项目与全局域 action：健康探测、工作区扫描、文件浏览、注册表闭环、看板迁移与初始化。
import { fetchApiResponse } from './http.mjs';

const call = (components, pathname, opts = {}) =>
  fetchApiResponse(pathname, opts, components.state.project);
const post = (components, pathname, payload) => call(components, pathname, { method: 'POST', body: payload ?? {} });
const withQuery = (pathname, key, value) => (value == null ? pathname : `${pathname}?${key}=${encodeURIComponent(value)}`);

export const fetchHealth = (components) => call(components, '/api/health');
export const fetchWorkspaceApps = (components) => call(components, '/api/workspace/apps');
export const scanProjects = (components) => post(components, '/api/project/scan');
export const browseProjectDir = (components, path) => call(components, withQuery('/api/fs', 'path', path));
export const readProjectFile = (components, path) => call(components, withQuery('/api/fs/file', 'path', path));
export const readProjectRaw = (components, path) => call(components, withQuery('/api/fs/raw', 'path', path));
export const registerProject = (components, payload) => post(components, '/api/register', payload);
export const previewProject = (components, payload) => post(components, '/api/project/preview', payload);
export const removeProject = (components, payload) => post(components, '/api/project/remove', payload);
export const removeMissingProjects = (components, payload) => post(components, '/api/project/remove-missing', payload);
export const migrateBoard = (components, payload) => post(components, '/api/migrate', payload);
export const initBoard = (components, payload) => post(components, '/api/init', payload);
