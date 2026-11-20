// setting 模块 lite 工具：openSettings/openHomepageSettings 用例面不变，底层走 lite-board
// 内存后端——不经旧 utils→litenvi 链（backend: 'process' 契约随 lite 化退役）。
// REQ-20261031-001 起设置页为左栏分类 + 单屏面板：options.panel 指定打开后切入的面板名。
import { expect } from '@playwright/test';
import { t_openBoard } from './lite-board.mjs';

// 在设置页左栏切换到指定面板（面板名与导航按钮文案一致）。
export async function t_switchSettingsPanel(page, panel) {
  await page.getByRole('navigation', { name: '设置分区', exact: true }).getByRole('button', { name: panel, exact: true }).click();
  await expect(page.locator('.settings-panel:not([hidden])'), `应切换到 ${panel} 面板`).toBeVisible();
}

export async function t_openSettings(t, options = {}) {
  const { faults = [], panel, ...rest } = options;
  const f = await t_openBoard(t, rest);
  const removers = [];
  for (const fault of faults) removers.push(f.environment.http.injectFault(fault));
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(f.page.locator('#settingsView'), "检查当前操作结果：f.page.locator('#settingsView')").toBeVisible();
  if (panel) await t_switchSettingsPanel(f.page, panel);
  return { ...f, clearFaults: () => removers.forEach(remove => remove()) };
}

// 官网设置复用同一装配；初始数据由调用方显式提供。官网字段在「官网配置」面板内。
export async function t_openHomepageSettings(t, options) {
  const fixture = await t_openBoard(t, { viewport: { width: 1280, height: 720 }, ...options });
  await fixture.page.getByRole('button', { name: '设置', exact: true }).click();
  await t_switchSettingsPanel(fixture.page, '官网配置');
  await expect(fixture.page.locator('#homepageRoot'), "检查当前操作结果：fixture.page.locator('#homepageRoot')").toBeEnabled();
  return { ...fixture, homepageRequests: method => fixture.requests(method, '/api/build-publish/config') };
}
