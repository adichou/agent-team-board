// build 模块工具：经 lite-board 装配页面、版本种子及内存后端。
import { expect } from '@playwright/test';
import { i_openBoard, i_BOARD_ROOT } from './lite-board.mjs';

export const i_VERSION = { id: 'BLD-20261008-001', name: 'v1.0', description: '原始版本说明', status: 'draft', items: [] };
export const i_versionFile = (id) => `${i_BOARD_ROOT}/runtime/builds/versions/${id}/version.json`;

export async function i_openBuild(t, options = {}) {
  // storageSeed 缺省显式开启发布模块（REQ-20261219-004）：标准模式（测试世界经安装包装器启动，
  // /api/health mode=default）下开关默认为关、「发布」页签不渲染——本工具的所有调用方测的是发布
  // 模块功能本身，统一以显式开启进入；调用方显式传入 storageSeed 时不覆盖。
  const { versions = [i_VERSION], seed = () => {}, storageSeed = { 'atb.moduleFlags.build': 'on' }, ...rest } = options;
  const fixture = await i_openBoard(t, { ...rest, storageSeed, seed(fs) {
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
