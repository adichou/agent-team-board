// build 模块工具：经 lite-board 装配页面、版本种子及内存后端。
import { expect } from '@playwright/test';
import { t_openBoard, t_BOARD_ROOT, t_PROJECT_ROOT } from './lite-board.mjs';

export const t_VERSION = { id: 'BLD-20261008-001', name: 'v1.0', description: '原始版本说明', status: 'draft', items: [] };
export const t_versionFile = (id) => `${t_BOARD_ROOT}/runtime/builds/versions/${id}/version.json`;

export async function t_openBuild(t, options = {}) {
  const { versions = [t_VERSION], seed = () => {}, ...rest } = options;
  const fixture = await t_openBoard(t, { ...rest, seed(fs) {
    for (const version of versions) {
      fs.mkdirSync(`${t_BOARD_ROOT}/runtime/builds/versions/${version.id}`, { recursive: true });
      fs.writeFileSync(t_versionFile(version.id), JSON.stringify(version));
    }
    seed(fs);
  } });
  await fixture.page.getByRole('button', { name: '发布', exact: true }).click();
  await expect(fixture.page.locator('#buildView'), "检查当前操作结果：fixture.page.locator('#buildView')").toBeVisible();
  return fixture;
}

export async function t_selectVersion(fixture, id = t_VERSION.id) {
  await fixture.page.locator(`[data-ver-id="${id}"]`).click();
  await expect(fixture.page.locator('#bldEditInfo'), "检查当前操作结果：fixture.page.locator('#bldEditInfo')").toBeVisible();
}

/** 装配「已合并版本 + 五份默认语言文档」并进入发布页文档与翻译步骤（英文份未创建）。
 * options.version 覆写版本记录字段（如预置语言集与英文份已审核记录）；其余选项透传 openBuild。 */
export async function t_openDocuments(t, options = {}) {
  // 输入：已合并版本 + 五份默认语言文档（英文份未创建；version 可覆写版本记录字段，
  // 如预置语言集与英文份已审核记录——提交门禁「语言集内全部已审核」口径的页面等价铺设）
  const { seed = () => {}, version = {}, ...rest } = options;
  const f = await t_openBuild(t, { versions: [{ ...t_VERSION, ...version, status: 'merged' }], ...rest, seed(fs) {
    for (const name of ['README', 'CHANGELOG', 'FEATURES', 'AGENTS', 'LICENSE']) fs.writeFileSync(`${t_PROJECT_ROOT}/${name}.md`, `# ${name}\n\n原始正文\n`);
    seed(fs);
  } });
  await t_selectVersion(f);
  await f.page.locator('[data-step="docs"]').click();
  await expect(f.page.locator('#bldDocLangs'), "检查当前操作结果：f.page.locator('#bldDocLangs')").toBeEnabled();
  return f;
}
