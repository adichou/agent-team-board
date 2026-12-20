import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const BOARD_FILE = 'agent-team-board/data/notes/release.md';
const GUIDE_FILE = 'docs/guide/index.md';
const SUB_FILE = 'docs/guide/ref/options.md';

async function f_openPanel(t) {
  const fixture = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2' }],
    ...i_boardData({
      seed(fs) {
        fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, '{"name":"release-demo","version":"1.0.0"}');
        fs.mkdirSync(`${i_PROJECT_ROOT}/docs/unchanged`, { recursive: true });
        fs.writeFileSync(`${i_PROJECT_ROOT}/docs/unchanged/index.md`, '# 已有文档');
      },
      async setup(env) {
        for (const file of [BOARD_FILE, GUIDE_FILE, SUB_FILE, 'tools/extra.mjs']) {
          env.fs.writeTextFile(`${i_PROJECT_ROOT}/${file}`, 'dev change\n');
        }
        if (env.git.i_run(['add', '--', BOARD_FILE, 'docs', 'tools']).status !== 0 ||
            env.git.i_run(['commit', '-m', 'docs: 发布变更 REQ-20261218-017']).status !== 0) {
          throw new Error('发布对比夹具未能提交 dev 文件变更');
        }
      },
    }),
  });
  await fixture.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await fixture.page.locator('[data-step="diff"]').click();
  await fixture.page.locator('[data-diff-addopen]').click();
  return fixture.page;
}

/** 场景：添加面板不接受看板条目文档。
 * 输入：对比内同时存在看板路径和普通路径，从列表及手填入口检查。
 * 预期：普通文件仍可选择，看板路径不显示且手填时报错。
 * 单号：REQ-20261218-017
 */
test('SC-01 过滤看板候选并拒绝手填看板路径', async function testBoardEntriesExcluded(t) {
  // 输入：打开混合候选的版本，随后手填看板文档。
  const page = await f_openPanel(t);
  const panel = page.getByRole('dialog', { name: '添加文件到清单' });
  // 预期 1：只过滤看板数据目录。
  await expect(panel.locator('[data-diff-add-file="tools/extra.mjs"]'), '普通未归类文件应仍是候选').toBeVisible();
  assert.equal(await panel.locator(`[data-diff-add-file="${BOARD_FILE}"]`).count(), 0, '看板数据目录下的变更不能出现在候选中');
  await panel.locator('#bldDiffAddManual').fill(BOARD_FILE);
  await panel.locator('[name="bldDiffAddCat"][value="docs"]').check();
  await panel.locator('[data-diff-add-go]').click();
  // 预期 2：手填同一路径应失败。
  await expect(panel.getByRole('alert'), '手填看板条目路径时应说明排除原因').toContainText('看板');
});

/** 场景：递归预览目录并确认登记。
 * 输入：docs/guide 下包含两个层级的变更，分类选择产品文档。
 * 预期：预览含两个文件，确认后两条路径都写入历史。
 * 单号：REQ-20261218-017
 */
test('SC-02 预览目录与子目录并确认登记', async function testDirectoryPreviewAndAdd(t) {
  // 输入：选择分类与目录，打开预览。
  const page = await f_openPanel(t);
  const panel = page.getByRole('dialog', { name: '添加文件到清单' });
  await panel.locator('[name="bldDiffAddCat"][value="docs"]').check();
  const directory = panel.getByRole('textbox', { name: '目录路径' });
  // 预期 1：面板提供目录输入，预览包含直接和嵌套变更。
  assert.equal(await directory.count(), 1, '添加面板应提供目录路径输入框');
  await directory.fill('docs/guide');
  await panel.getByRole('button', { name: '预览目录' }).click();
  const preview = panel.getByRole('region', { name: '目录预览' });
  await expect(preview, '预览应显示目录匹配的文件总数').toContainText('2 个文件');
  await expect(preview, '预览应包含目录下的直接文件').toContainText(GUIDE_FILE);
  await expect(preview, '预览应包含嵌套子目录下的文件').toContainText(SUB_FILE);
  await panel.getByRole('button', { name: '确认添加' }).click();
  await expect(panel, '成功添加后应关闭面板').toHaveCount(0);
  await page.locator('[data-diff-addopen]').click();
  // 预期 2：重新打开面板时历史已经保存两个路径。
  await expect(panel.locator('.bld-diff-add-history'), '确认后应保存直接文件').toContainText(GUIDE_FILE);
  await expect(panel.locator('.bld-diff-add-history'), '确认后应保存子目录文件').toContainText(SUB_FILE);
});

/** 场景：非法目录与无变更目录不会进入确认。
 * 输入：存在但未变更的目录、越界目录和看板根目录。
 * 预期：逐项反馈原因，确认按钮不可用。
 * 单号：REQ-20261218-017
 */
test('SC-03 目录无变更或路径无效时不能确认', async function testDirectoryValidation(t) {
  // 输入：打开面板并选择分类。
  const page = await f_openPanel(t);
  const panel = page.getByRole('dialog', { name: '添加文件到清单' });
  await panel.locator('[name="bldDiffAddCat"][value="docs"]').check();
  const directory = panel.getByRole('textbox', { name: '目录路径' });
  // 预期 1：目录入口具备独立输入。
  assert.equal(await directory.count(), 1, '应通过目录输入框验证目录路径');
  for (const [path, message] of [
    ['docs/unchanged', '没有符合条件的变更'],
    ['../outside', '仓库相对路径'],
    ['agent-team-board/data', '看板'],
  ]) {
    await directory.fill(path);
    await panel.getByRole('button', { name: '预览目录' }).click();
    // 预期 2：不同问题给出可操作反馈，同时禁止确认。
    await expect(panel.getByRole('status'), `应解释 ${path} 无法添加的原因`).toContainText(message);
    await expect(panel.getByRole('button', { name: '确认添加' }), `不能确认 ${path} 的无效预览`).toBeDisabled();
  }
});
