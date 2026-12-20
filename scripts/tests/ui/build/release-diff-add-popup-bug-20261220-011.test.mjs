// BUG-20261220-011 清单对比「添加文件」改为弹层呈现（页面契约）：真实页面与生产前后端的黑盒
// 用例，经 lite 链装配（spawn atb serve + 共享浏览器）。覆盖：点「添加文件」后添加界面以居中
// 遮罩弹层（rel-modal-wrap + role=dialog）呈现、不再内嵌在清单对比分栏下方（EXPECT-01）；
// 取消与添加成功都关闭弹层且清单结果与既有口径一致（EXPECT-02）。
// 实现前红灯：添加界面是内嵌 section（role=group），没有 role=dialog 弹层容器。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

// 修复后的弹层定位：与删除 / 推送确认同形态的 dialog 容器，aria-label 沿用面板原值。
const ADD_DIALOG = '[role="dialog"][aria-label="添加文件到清单"]';

// 打开指定版本的清单对比页签（等「添加文件」入口出现，即清单对比数据已加载）。
async function f_openDiffTab(f) {
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="diff"]').click();
  await f.page.locator('[data-diff-addopen]').waitFor();
}

// JS 项目通用基线：根清单 + 产品文档（写入 seed，随基线提交进 main 与 dev）。
function f_seedJsBase(fs) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({ name: 'add-popup-demo', version: '1.0.0' }, null, 2)}\n`);
  fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
}

// 装配一个带未归类候选的构建视图：dev 相对 main 新增 tools/gen-docs.mjs（默认规则未归类）。
async function f_openBuildWithCandidate(t) {
  return i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2' }],
    ...i_boardData({
      seed: f_seedJsBase,
      async setup(env) {
        env.fs.writeTextFile(`${i_PROJECT_ROOT}/tools/gen-docs.mjs`, 'export const gen = 2;\n');
        assert.equal(env.git.i_run(['add', '--', 'tools']).status, 0, '夹具变更应实际暂存');
        assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 BUG-20261220-011']).status, 0, '夹具应实际提交到 dev');
      },
    }),
  });
}

/** 场景：点页签右上「添加文件」后，添加界面以居中遮罩弹层呈现，不再内嵌在清单对比分栏下方（EXPECT-01）。
 * 输入：【数据】JS 项目，dev 相对 main 新增 tools/gen-docs.mjs（默认规则未归类）；
 * 【操作】打开清单对比 → 点「添加文件」。
 * 预期 1：出现 role=dialog 且 aria-label 为「添加文件到清单」的弹层，内含未归类候选与三个分类单选。
 * 预期 2：弹层使用遮罩容器（rel-modal-wrap）且不在 .bld-diff-pane 分栏内（不再是内嵌面板）。
 * 单号：BUG-20261220-011
 */
test('SC-01 添加文件界面以居中弹层呈现', async function testAddFilesOpensAsModal(t) {
  const f = await f_openBuildWithCandidate(t);
  await f_openDiffTab(f);
  // 输入：点页签右上「添加文件」
  await f.page.locator('[data-diff-addopen]').click();
  // 预期 1：弹层容器可见，内容完整（候选 + 三分类）
  const dialog = f.page.locator(ADD_DIALOG);
  assert.equal(await dialog.count(), 1, '点「添加文件」后应以 role=dialog 弹层呈现添加界面');
  await expect(dialog.locator('[data-diff-add-file="tools/gen-docs.mjs"]'), '弹层内应列出未归类候选 tools/gen-docs.mjs').toHaveCount(1);
  assert.equal(await dialog.locator('[name="bldDiffAddCat"]').count(), 3, '弹层内应保留三个分类单选');
  // 预期 2：弹层形态——遮罩容器、不在清单对比分栏内
  await expect(dialog, '弹层应使用 rel-modal-wrap 遮罩容器居中呈现').toHaveClass(/rel-modal-wrap/);
  await expect(f.page.locator('.bld-diff-pane').locator(ADD_DIALOG), '添加界面不应再内嵌在清单对比分栏（.bld-diff-pane）内').toHaveCount(0);
});

/** 场景：弹层关闭时机正确且添加结果不变（EXPECT-02）：取消关闭且清单不变；添加成功自动关闭并落分组。
 * 输入：【数据】同 SC-01；【操作】点「添加文件」→「取消」→ 再次打开 → 勾选候选选分类 →「添加」。
 * 预期 1：取消后弹层收起，清单无变化（无补充行、无移出按钮）。
 * 预期 2：再次打开仍为弹层；添加成功后弹层自动收起，文件进产品文档分组并带「补充」标记与「移出」按钮。
 * 单号：BUG-20261220-011
 */
test('SC-02 取消与添加成功都关闭弹层且清单结果正确', async function testAddModalClosePaths(t) {
  const f = await f_openBuildWithCandidate(t);
  await f_openDiffTab(f);
  // 输入：打开弹层后点「取消」
  await f.page.locator('[data-diff-addopen]').click();
  const dialog = f.page.locator(ADD_DIALOG);
  assert.equal(await dialog.count(), 1, '点「添加文件」后应以弹层呈现');
  await dialog.locator('[data-diff-add-cancel]').click();
  // 预期 1：取消后弹层收起且清单不变
  await expect(dialog, '点「取消」后弹层应收起').toHaveCount(0);
  assert.equal(await f.page.locator('[data-diff-remove]').count(), 0, '取消不应改动清单（无移出按钮）');
  await expect(f.page.locator('.bld-diff-manual'), '取消不应产生补充标记').toHaveCount(0);
  // 输入：再次打开（仍为弹层），勾选候选、选「产品文档变更」、点「添加」
  await f.page.locator('[data-diff-addopen]').click();
  assert.equal(await dialog.count(), 1, '再次点「添加文件」仍应以弹层呈现');
  await dialog.locator('[data-diff-add-file="tools/gen-docs.mjs"]').check();
  await dialog.locator('[name="bldDiffAddCat"][value="docs"]').check();
  await dialog.locator('[data-diff-add-go]').click();
  // 预期 2：添加成功后弹层自动收起，结果与既有口径一致
  await expect(dialog, '添加成功后弹层应自动收起').toHaveCount(0);
  await expect(f.page.locator('.bld-diff-manual'), '添加后左栏应出现「补充」标记').toHaveText('补充');
  assert.equal(await f.page.locator('[data-diff-remove]').count(), 1, '补充行应带「移出」按钮');
});
