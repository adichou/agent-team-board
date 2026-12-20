// BUG-20261220-012 清单对比「添加文件到清单」面板：候选列表较多时勾选一个文件不应跳回顶部。
// 实现前红灯：勾选复选框经 toggleDiffAddFile 触发整页重绘，候选列表（.bld-diff-add-list，
// max-height 220px 的独立滚动容器）没有 BUG-20261219-005 式的滚动保持，scrollTop 被重置为 0。
// 同面板的分类单选 / 手填输入只改 state 不重绘（护栏范围，见条目 test-cases.md 豁免说明）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

// 候选数量：面板列表 max-height 220px、每行约 20px，30 行足以出现滚动条并让首行滚出可视区。
// 目录名带进程号：lite 子进程的真实落盘目录可能残留上一轮文件，唯一目录保证 30 个文件
// 相对 main 全部是新增（A），稳定出现在未归类候选里。
const f_DIR = `tools-addscroll-${process.pid}`;
const f_CANDIDATES = Array.from({ length: 30 }, (i_unused, i_index) => `${f_DIR}/gen-${String(i_index + 1).padStart(2, '0')}.mjs`);

// 行的可见性按「与列表滚动视口相交」判断：Playwright 的 visible/hidden 不考虑 overflow 裁剪，
// 滚出容器的行仍会被判为 visible，必须用几何相交核对「跳顶后第一个文件重新可见」。
function f_inViewport(list, row) {
  return Promise.all([list.evaluate((el) => el.getBoundingClientRect()), row.evaluate((el) => el.getBoundingClientRect())])
    .then(([listRect, rowRect]) => rowRect.top < listRect.bottom && rowRect.bottom > listRect.top);
}

async function f_openAddPanel(t) {
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2' }],
    ...i_boardData({
      seed(fs) {
        fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({ name: 'add-scroll-demo', version: '1.0.0' }, null, 2)}\n`);
        fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
      },
      async setup(env) {
        for (const path of f_CANDIDATES) env.fs.writeTextFile(`${i_PROJECT_ROOT}/${path}`, 'export const demo = 1;\n');
        assert.equal(env.git.i_run(['add', '--', f_DIR]).status, 0, '夹具变更应实际暂存');
        assert.equal(env.git.i_run(['commit', '-m', 'feat: 生成添加面板滚动测试输入']).status, 0, '夹具应实际提交到 dev');
      },
    }),
  });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="diff"]').click();
  await f.page.locator('[data-diff-addopen]').waitFor();
  await f.page.locator('[data-diff-addopen]').click();
  const panel = f.page.locator('[aria-label="添加文件到清单"]');
  await expect(panel, '点「添加文件」后应出现添加面板').toBeVisible();
  const list = panel.locator('.bld-diff-add-list');
  await expect(list.locator('[data-diff-add-file]').first(), '面板候选列表应列出未归类候选').toBeVisible();
  return { f, panel, list };
}

function f_top(list) {
  return list.evaluate((element) => element.scrollTop);
}

/** 场景：候选列表出现滚动条时，勾选中后部文件后列表保持滚动位置（EXPECT-01）。
 * 输入：真实分支差异含 30 个未归类候选，滚动面板列表让首行滚出可视区后勾选第 25 个。
 * 预期：勾选生效且列表 scrollTop 不变，被勾选的复选框仍在可视区内、第一个文件不回来。
 * 单号：BUG-20261220-012
 */
test('SC-01 勾选候选后面板列表不跳顶', async function testAddListKeepsScrollOnCheck(t) {
  // 输入：打开面板并滚动到列表中后部。
  const { panel, list } = await f_openAddPanel(t);
  const target = panel.locator(`[data-diff-add-file="${f_CANDIDATES[24]}"]`);
  const first = panel.locator(`[data-diff-add-file="${f_CANDIDATES[0]}"]`);
  await target.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const before = await f_top(list);
  // 预期 1：测试输入确实产生了滚动（首行已滚出可视区）。
  assert.ok(before > 0, `测试输入需产生非零滚动位置，实际为 ${before}`);
  assert.ok(await f_inViewport(list, target), '滚动后目标复选框应在可视区内');
  assert.ok(!(await f_inViewport(list, first)), '滚动后第一个文件不应在可视区内');
  // 输入：勾选当前可见的第 25 个候选，等待重绘后勾选态生效。
  await target.check();
  await expect(target, '勾选后复选框应保持选中').toBeChecked();
  // 预期 2：列表保持原滚动位置，目标复选框仍可见，没有跳回第一个文件。
  assert.equal(await f_top(list), before, '勾选一个候选后面板列表应保持原滚动位置');
  assert.ok(await f_inViewport(list, target), '勾选后刚操作的文件应仍在可视区内');
  assert.ok(!(await f_inViewport(list, first)), '勾选后第一个文件不应重新出现在可视区内（跳顶即缺陷）');
});

/** 场景（护栏，不作为红灯登记）：切换归入分类的单选不重置候选列表滚动（EXPECT-02）。
 * 输入：滚动面板列表后点击「产品文档变更」单选。
 * 预期：单选生效且列表 scrollTop 不变，首行仍在可视区外。
 * 单号：BUG-20261220-012
 */
test('SC-02 切换分类单选后面板列表不跳顶（护栏）', async function testAddListKeepsScrollOnCategoryChange(t) {
  // 输入：打开面板并滚动到中后部。
  const { panel, list } = await f_openAddPanel(t);
  await panel.locator(`[data-diff-add-file="${f_CANDIDATES[24]}"]`).evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const before = await f_top(list);
  const first = panel.locator(`[data-diff-add-file="${f_CANDIDATES[0]}"]`);
  // 预期 1：测试输入确实产生了滚动。
  assert.ok(before > 0, `测试输入需产生非零滚动位置，实际为 ${before}`);
  // 输入：切换归入分类。
  await panel.locator('[name="bldDiffAddCat"][value="docs"]').check();
  await expect(panel.locator('[name="bldDiffAddCat"][value="docs"]'), '分类单选应生效').toBeChecked();
  // 预期 2：候选列表保持原滚动位置，首行不重新出现。
  assert.equal(await f_top(list), before, '切换分类后面板列表应保持原滚动位置');
  assert.ok(!(await f_inViewport(list, first)), '切换分类后第一个文件不应重新出现在可视区内');
});
