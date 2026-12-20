// BUG-20261220-014 清单对比左栏在增删操作后保持滚动位置：真实页面与生产前后端的黑盒用例，
// 经 lite 链装配（spawn atb serve + 共享浏览器）。覆盖：移出补充文件成功后左栏不跳顶（EXPECT-02）。
// REQ-20261220-009 起「添加文件」页签入口撤除、添加迁设置分区，原 SC-01（页签内添加后不跳顶）
// 随入口撤除删除；补充文件先经设置分区手填路径添加，再回页签核验移出后滚动保持。
// 实现前红灯：移出刷新清单后左栏滚动位置被重置回顶部（内容签名变化导致恢复分支不命中）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBuild, i_VERSION } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_switchSettingsPanel } from '../../lib/setting_util.mjs';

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
        // 手动补充用的文档文件：不在 Swift 默认规则内，经设置分区手填路径添加。
        environment.fs.writeTextFile(`${i_PROJECT_ROOT}/${f_manualPath}`, '# release notes\n');
        const staged = environment.git.i_run(['add', '--', 'Sources/App', 'Notes']);
        if (staged.status !== 0) throw new Error(`测试文件暂存失败：${staged.stderr}`);
        const committed = environment.git.i_run(['commit', '-m', 'feat: 生成清单对比滚动测试输入']);
        if (committed.status !== 0) throw new Error(`测试文件提交失败：${committed.stderr}`);
      },
    }),
  });
  return fixture;
}

// 经设置分区（任务流程面板「清单对比补充文件」）手填路径补充一个文档文件，归入「产品文档变更」。
async function f_addManualFileViaSettings(fixture) {
  await fixture.page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(fixture.page.locator('#settingsView'), '应进入设置视图').toBeVisible();
  await i_switchSettingsPanel(fixture.page, '任务流程');
  await expect(fixture.page.locator('#settings-flow section.test-runner-settings'), '任务流程面板应渲染就绪').toBeVisible();
  const section = fixture.page.locator('#settings-flow section[aria-label="清单对比补充文件"]');
  await expect(section, '设置应出现「清单对比补充文件」分区').toHaveCount(1);
  await section.locator('#rdDeclareManual').fill(f_manualPath);
  await section.locator('[name="rdDeclareCat"][value="docs"]').check();
  await section.locator('#rdDeclareAdd').click();
  await expect(section.locator('#rdDeclareStatus'), '添加成功后应出现状态提示').toContainText('已添加 1 个文件');
}

// 从设置页切回发布视图并打开清单对比页签，等左栏清单渲染。
async function f_gotoDiffTab(fixture) {
  await fixture.page.getByRole('button', { name: '发布', exact: true }).click();
  await expect(fixture.page.locator('#buildView'), '应进入发布视图').toBeVisible();
  await fixture.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await fixture.page.locator('[data-step="diff"]').click();
  const list = fixture.page.getByRole('navigation', { name: '发布文件清单' });
  await list.waitFor();
  await expect(fixture.page.locator(`[data-diff-file="${f_manualPath}"]`), '设置添加的补充文件应出现在左栏清单').toHaveCount(1);
  return list;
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

/** 场景：滚到中段后点「补充」行的「移出」，清单刷新后左栏保持滚动位置。
 * 输入：先经设置分区补充一个文件并回页签确认它在清单里，滚到中段，再点该行的「移出」按钮。
 * 预期：该行从清单消失，左栏保持移出操作前的滚动位置，不跳回顶部。
 * 单号：BUG-20261220-014
 */
test('SC-02 移出补充文件成功后左栏不跳顶', async function testKeepsScrollAfterRemove(t) {
  // 输入：打开发布视图，经设置分区补充一个文件，回页签等它出现在清单里。
  const fixture = await f_openLongDiff(t);
  await f_addManualFileViaSettings(fixture);
  const list = await f_gotoDiffTab(fixture);
  // 输入：滚到中段记录位置，点补充行的「移出」。
  const before = await f_scrollMiddle(list);
  // 用 el.click 原地派发点击：locator.click 会在派发前把视口外按钮自动滚入视野，
  // 点击时刻的真实滚动位置就不再是 before，保持原位断言会失真（交回分析结论）。
  await list.locator(`[data-diff-remove="${f_manualPath}"]`).evaluate((element) => element.click());
  // 预期：该行消失且左栏保持原滚动位置。
  await expect(fixture.page.locator(`[data-diff-file="${f_manualPath}"]`), '移出后该行应从清单消失').toHaveCount(0);
  assert.equal(await f_top(list), before, '移出补充文件刷新清单后左栏应保持原滚动位置');
});
