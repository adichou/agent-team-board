// build 模块工具：经 lite-board 装配页面、版本种子及内存后端。
import { expect } from '@playwright/test';
import { i_openBoard, i_BOARD_ROOT } from './lite-board.mjs';

export const i_VERSION = { id: 'BLD-20261008-001', name: 'v1.0', description: '原始版本说明', status: 'draft', items: [] };
export const i_versionFile = (id) => `${i_BOARD_ROOT}/runtime/builds/versions/${id}/version.json`;

export async function i_openBuild(t, options = {}) {
  const { versions = [i_VERSION], seed = () => {}, ...rest } = options;
  const fixture = await i_openBoard(t, { ...rest, seed(fs) {
    for (const version of versions) {
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${version.id}`, { recursive: true });
      fs.writeFileSync(i_versionFile(version.id), JSON.stringify(version));
    }
    seed(fs);
  } });
  await fixture.page.getByRole('button', { name: '发布', exact: true }).click();
  await expect(fixture.page.locator('#buildView'), "检查当前操作结果：fixture.page.locator('#buildView')").toBeVisible();
  return fixture;
}
