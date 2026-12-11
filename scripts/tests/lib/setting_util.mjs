// setting 模块 lite 工具：openSettings 用例面不变，底层走 lite-board
// 内存后端——不经旧 utils→litenvi 链（backend: 'process' 契约随 lite 化退役）。
// REQ-20261031-001 起设置页为左栏分类 + 单屏面板：options.panel 指定打开后切入的面板名；
// REQ-20261210-006 起「官网配置」面板随页面下线移除，i_openHomepageSettings 装配退役。
import { expect } from '@playwright/test';
import { i_openBoard } from './lite-board.mjs';

// 在设置页左栏切换到指定面板（面板名与导航按钮文案一致）。
export async function i_switchSettingsPanel(page, panel) {
  await page.getByRole('navigation', { name: '设置分区', exact: true }).getByRole('button', { name: panel, exact: true }).click();
  await expect(page.locator('.settings-panel:not([hidden])'), `应切换到 ${panel} 面板`).toBeVisible();
}

export async function i_openSettings(t, options = {}) {
  const { faults = [], panel, ...rest } = options;
  const f = await i_openBoard(t, rest);
  const removers = [];
  for (const fault of faults) removers.push(f.environment.http.injectFault(fault));
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(f.page.locator('#settingsView'), "检查当前操作结果：f.page.locator('#settingsView')").toBeVisible();
  if (panel) await i_switchSettingsPanel(f.page, panel);
  return { ...f, clearFaults: () => removers.forEach(remove => remove()) };
}
