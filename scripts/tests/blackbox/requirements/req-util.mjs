// 需求页面公共方法：条目定位、状态读取与页面操作。
import { expect } from '@playwright/test';
import { BOARD_ROOT } from '../utils.mjs';

export function itemDirectory(it) {
  const folder = it.type === 'bug' ? 'bugs' : 'requirements';
  return `${BOARD_ROOT}/data/${folder}/${it.id}`;
}

export async function lane(fixture, key) {
  const button = fixture.page.locator(`#filterBar [data-filter="${key}"]`);
  await button.click();
  await expect(button).toHaveClass(/active/);
}

export function row(fixture, id) {
  return fixture.page.locator(`#reqList .req-row[data-id="${id}"]`);
}

export function readState(fixture, id) {
  return JSON.parse(fixture.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/status/${id}.json`));
}

export function readItems(fixture) {
  return fixture.environment.fs.listDir(`${BOARD_ROOT}/runtime/status`).map(name =>
    JSON.parse(fixture.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/status/${name}`)));
}

export async function openItem(fixture, id) {
  await row(fixture, id).click();
  await expect(fixture.page.locator('#drawer h2')).toBeVisible();
  await expect(fixture.page.locator('#drawer .cid').first()).toHaveText(id);
}
