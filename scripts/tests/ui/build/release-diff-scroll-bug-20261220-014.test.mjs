// BUG-20261220-014 清单对比左栏在增删操作后保持滚动位置：真实页面与生产前后端的黑盒用例，
// 经 lite 链装配（spawn atb serve + 共享浏览器）。覆盖：添加文件成功后左栏不跳顶（EXPECT-01）、
// 移出补充文件成功后左栏不跳顶（EXPECT-02）。实现前红灯：添加 / 移出刷新清单后左栏滚动位置
// 被重置回顶部（内容签名变化导致恢复分支不命中）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBuild, i_VERSION } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_target = 'Sources/App/File35.swift';
const f_manualPath = 'Notes/release-notes.md';

async function f_openLongDiff(t) {
  const fixture = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2' }],
    ...i_boardData({
      seed(volume) {
        volume.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, '// swift-tools-version: 5.9\nimport PackageDescription\nlet package = Package(name: "ReleaseSample", targets: [.executableTarget(name: "App")])\n');
      },
      setup(environment) {
        for (let index = 1; index <= 55; index += 1) {
          const name = String(index).padStart(2, '0');
          environment.fs.writeTextFile(`${i_PROJECT_ROOT}/Sources/App/File${name}.swift`, `func example${name}() -> Int { ${index} }\n`);
        }
        // 手动补充用的文档文件：不在 Swift 默认规则内，经面板手填路径添加。
        environment.fs.writeTextFile(`${i_PROJECT_ROOT}/${f_manualPath}`, '# release notes\n');
        const staged = environment.git.i_run(['add', '--', 'Sources/App', 'Notes']);
        if (staged.status !== 0) throw new Error(`测试文件暂存失败：${staged.stderr}`);
        const committed = environment.git.i_run(['commit', '-m', 'feat: 生成清单对比滚动测试输入']);
        if (committed.status !== 0) throw new Error(`测试文件提交失败：${committed.stderr}`);
      },
    }),
  });
  await fixture.page.getByRole('tab', { name: '清单对比' }).click();
  const list = fixture.page.getByRole('navigation', { name: '发布文件清单' });
  await list.waitFor();
  return { fixture, list };
}

function f_top(list) {
  return list.evaluate((element) => element.scrollTop);
}

async function f_scrollMiddle(list) {
  await list.locator(`[data-diff-file="${f_target}"]`).evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const top = await list.evaluate((element) => element.scrollTop);
  assert.ok(top > 0, `测试输入需产生非零滚动位置，实际为 ${top}`);
  return top;
}

async function f_addManualFile(fixture) {
  await fixture.page.locator('[data-diff-addopen]').click();
  const panel = fixture.page.locator('[aria-label="添加文件到清单"]');
  await expect(panel, '点「添加文件」后应出现添加面板').toBeVisible();
  await panel.locator('#bldDiffAddManual').fill(f_manualPath);
  await panel.locator('[name="bldDiffAddCat"][value="docs"]').check();
  await panel.locator('[data-diff-add-go]').click();
  // 等添加落定：新文件行出现在左栏清单里。
  await expect(fixture.page.locator(`[data-diff-file="${f_manualPath}"]`), '添加成功后左栏应列出补充文件').toHaveCount(1);
}

/** 场景：滚到中段后经「添加文件」面板成功补充一个路径，清单刷新后左栏保持滚动位置。
 * 输入：真实分支差异包含 55 个文件的长列表，滚到中段后手填路径添加一个补充文件。
 * 预期：新文件行出现在清单里，左栏保持添加操作前的滚动位置，不跳回顶部。
 * 单号：BUG-20261220-014
 */
test('SC-01 添加文件成功后左栏不跳顶', async function testKeepsScrollAfterAdd(t) {
  // 输入：打开长列表并滚动至中段，记录操作前位置。
  const { fixture, list } = await f_openLongDiff(t);
  const before = await f_scrollMiddle(list);
  // 输入：经面板手填路径并提交添加。
  await f_addManualFile(fixture);
  // 预期：清单已更新且左栏保持原滚动位置。
  assert.equal(await f_top(list), before, '添加文件刷新清单后左栏应保持原滚动位置');
});

/** 场景：滚到中段后点「补充」行的「移出」，清单刷新后左栏保持滚动位置。
 * 输入：先经面板添加一个补充文件，滚到中段，再点该行的「移出」按钮。
 * 预期：该行从清单消失，左栏保持移出操作前的滚动位置，不跳回顶部。
 * 单号：BUG-20261220-014
 */
test('SC-02 移出补充文件成功后左栏不跳顶', async function testKeepsScrollAfterRemove(t) {
  // 输入：先补充一个文件并等它出现在清单里。
  const { fixture, list } = await f_openLongDiff(t);
  await f_addManualFile(fixture);
  // 输入：滚到中段记录位置，点补充行的「移出」。
  const before = await f_scrollMiddle(list);
  // 用 el.click 原地派发点击：locator.click 会在派发前把视口外按钮自动滚入视野，
  // 点击时刻的真实滚动位置就不再是 before，保持原位断言会失真（交回分析结论）。
  await list.locator(`[data-diff-remove="${f_manualPath}"]`).evaluate((element) => element.click());
  // 预期：该行消失且左栏保持原滚动位置。
  await expect(fixture.page.locator(`[data-diff-file="${f_manualPath}"]`), '移出后该行应从清单消失').toHaveCount(0);
  assert.equal(await f_top(list), before, '移出补充文件刷新清单后左栏应保持原滚动位置');
});
