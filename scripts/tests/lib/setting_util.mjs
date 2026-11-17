// setting 模块 lite 工具：openSettings/openHomepageSettings 用例面不变，底层走 lite-board
// 内存后端——不经旧 utils→litenvi 链（backend: 'process' 契约随 lite 化退役）。
import { expect } from '@playwright/test';
import { t_openBoard } from './lite-board.mjs';

export async function t_openSettings(t, options = {}) {
  const { faults = [], ...rest } = options;
  const f = await t_openBoard(t, rest);
  const removers = [];
  for (const fault of faults) removers.push(f.environment.http.injectFault(fault));
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(f.page.locator('#settingsView'), "检查当前操作结果：f.page.locator('#settingsView')").toBeVisible();
  return { ...f, clearFaults: () => removers.forEach(remove => remove()) };
}

// 官网设置复用同一装配；初始数据由调用方显式提供。
export async function t_openHomepageSettings(t, options) {
  const fixture = await t_openBoard(t, { viewport: { width: 1280, height: 720 }, ...options });
  await fixture.page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(fixture.page.locator('#homepageRoot'), "检查当前操作结果：fixture.page.locator('#homepageRoot')").toBeEnabled();
  return { ...fixture, homepageRequests: method => fixture.requests(method, '/api/build-publish/config') };
}
