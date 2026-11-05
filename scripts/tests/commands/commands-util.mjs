// commands 模块 lite 工具：openCommands/pickCommand 用例面不变，底层走 lite-board 内存后端
// ——不经旧 utils→litenvi 链（backend: 'process' 契约随 lite 化退役，进程内 serveCmd 直服务）。
import { expect } from '@playwright/test';
import { openBoard } from '../lite-board.mjs';

export async function openCommands(t, options = {}) {
  const fixture = await openBoard(t, options);
  await fixture.page.getByRole('button', { name: '命令', exact: true }).click();
  await expect(fixture.page.locator('#commandsView')).toBeVisible();
  await fixture.page.locator('#commandsView [data-tab="all"]').click();
  return fixture;
}

export async function pickCommand(fixture, name) {
  await fixture.page.locator(`#commandsView .cmd-list[aria-label="命令列表"] [data-c="${name}"]`).click();
  await expect(fixture.page.locator('.cmd-title')).toHaveText(`atb ${name}`);
}
