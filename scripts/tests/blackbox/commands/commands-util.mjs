import { expect } from '@playwright/test';
import { openBoard } from '../utils.mjs';

export async function openCommands(t, options = {}) {
  const fixture = await openBoard(t, { backend: 'process', ...options });
  await fixture.page.getByRole('button', { name: '命令', exact: true }).click();
  await expect(fixture.page.locator('#commandsView')).toBeVisible();
  await fixture.page.locator('#commandsView [data-tab="all"]').click();
  return fixture;
}

export async function pickCommand(fixture, name) {
  await fixture.page.locator(`#commandsView .cmd-list[aria-label="命令列表"] [data-c="${name}"]`).click();
  await expect(fixture.page.locator('.cmd-title')).toHaveText(`atb ${name}`);
}
