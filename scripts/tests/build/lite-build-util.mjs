// build 模块工具：经 lite-board 装配页面、版本种子及内存后端。
import { expect } from '@playwright/test';
import { openBoard, BOARD_ROOT, PROJECT_ROOT } from '../lite-board.mjs';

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

/** 装配「已合并版本 + 五份默认语言文档」并进入发布页文档与翻译步骤（英文份未创建）。
 * options.version 覆写版本记录字段（如预置语言集与英文份已审核记录）；其余选项透传 openBuild。 */
export async function openDocuments(t, options = {}) {
  // 输入：已合并版本 + 五份默认语言文档（英文份未创建；version 可覆写版本记录字段，
  // 如预置语言集与英文份已审核记录——提交门禁「语言集内全部已审核」口径的页面等价铺设）
  const { seed = () => {}, version = {}, ...rest } = options;
  const f = await openBuild(t, { versions: [{ ...VERSION, ...version, status: 'merged' }], ...rest, seed(fs) {
    for (const name of ['README', 'CHANGELOG', 'FEATURES', 'AGENTS', 'LICENSE']) fs.writeFileSync(`${PROJECT_ROOT}/${name}.md`, `# ${name}\n\n原始正文\n`);
    seed(fs);
  } });
  await selectVersion(f);
  await f.page.locator('[data-step="docs"]').click();
  await expect(f.page.locator('#bldDocLangs')).toBeEnabled();
  return f;
}
