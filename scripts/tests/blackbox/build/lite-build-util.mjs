// build 模块工具：经 lite-board 装配页面、版本种子及内存后端。
import { expect } from '@playwright/test';
import { openBoard, BOARD_ROOT } from '../lite-board.mjs';

export const VERSION = { id: 'BLD-20261008-001', name: 'v1.0', description: '原始版本说明', status: 'draft', items: [] };
export const versionFile = (id) => `${BOARD_ROOT}/runtime/builds/versions/${id}/version.json`;

export async function openBuild(t, options = {}) {
  const { versions = [VERSION], seed = () => {}, ...rest } = options;
  const fixture = await openBoard(t, { ...rest, seed(fs) {
    for (const version of versions) {
      fs.mkdirSync(`${BOARD_ROOT}/runtime/builds/versions/${version.id}`, { recursive: true });
      fs.writeFileSync(versionFile(version.id), JSON.stringify(version));
    }
    seed(fs);
  } });
  await fixture.page.getByRole('button', { name: '发布', exact: true }).click();
  await expect(fixture.page.locator('#buildView')).toBeVisible();
  return fixture;
}

export async function selectVersion(fixture, id = VERSION.id) {
  await fixture.page.locator(`[data-ver-id="${id}"]`).click();
  await expect(fixture.page.locator('#bldEditInfo')).toBeVisible();
}
