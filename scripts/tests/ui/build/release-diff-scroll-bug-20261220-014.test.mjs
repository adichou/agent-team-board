// BUG-20261220-014 清单对比左栏在增删操作后保持滚动位置：真实页面与生产前后端的黑盒用例，
// 经 lite 链装配（spawn atb serve + 共享浏览器）。覆盖：移出补充文件成功后左栏不跳顶（EXPECT-02）。
// REQ-20261220-009 起「添加文件」页签入口撤除、添加迁设置分区，原 SC-01（页签内添加后不跳顶）
// 随入口撤除删除；REQ-20261221-004 起补充条目迁移至设置「项目目录」catalog，本用例改经 catalog
// 装配期预置手动条目，再回页签核验移出后滚动保持。
// 实现前红灯：移出刷新清单后左栏滚动位置被重置回顶部（内容签名变化导致恢复分支不命中）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBuild, i_VERSION } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

// 2026-12-25 开发随动修正：滚动目标原指 Sources/App/File35.swift（依赖页签 Swift target
// 自动归类，REQ-20261221-004 撤除该规则后不再列入），改用 catalog 预置的 55 条文档条目中的
// 中段一条承担长清单滚动目标（断言与滚动行为不变）。
const f_target = 'Notes/pages/p35.md';
const f_manualPath = 'Notes/release-notes.md';

async function f_openLongDiff(t) {
  const fixture = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2' }],
    ...i_boardData({
      seed(volume) {
        volume.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, '// swift-tools-version: 5.9\nimport PackageDescription\nlet package = Package(name: "ReleaseSample", targets: [.executableTarget(name: "App")])\n');
        // 手动补充用的文档条目经项目目录 catalog 预置（REQ-20261221-004）：主路径 Notes/release-notes.md
        // 用于移出操作；另预置 55 条文件条目，保证「项目目录」口径下左栏仍有足够长的清单可滚动。
        const docs = [f_manualPath, ...Array.from({ length: 55 }, (_, i) => `Notes/pages/p${String(i + 1).padStart(2, '0')}.md`)];
        volume.mkdirSync(`${i_BOARD_ROOT}/runtime/project-dirs`, { recursive: true });
        volume.writeFileSync(`${i_BOARD_ROOT}/runtime/project-dirs/catalog.json`, JSON.stringify({
          version: 1, updatedAt: '2026-12-25T00:00:00.000Z', migratedAt: '2026-12-25T00:00:00.000Z',
          manual: {
            allCode: [], tests: [], build: [], ui: [], skills: [], config: [],
            docs: docs.map((p) => ({ path: p, type: 'file' })),
            api: [],
          },
        }));
        // 过渡期兼容：改造前页签读旧声明存储，主路径同步预置一条旧声明（REQ-20261221-004 合入后
        // catalog 存在即不再迁移、旧文件仅留存），两个世界都能看到同一条手动条目。
        volume.mkdirSync(`${i_BOARD_ROOT}/runtime/builds`, { recursive: true });
        volume.writeFileSync(`${i_BOARD_ROOT}/runtime/builds/release-diff-declares.json`, JSON.stringify({
          updatedAt: '2026-12-25T00:00:00.000Z',
          files: { [f_manualPath]: { category: 'docs', addedAt: '2026-12-25T00:00:00.000Z' } },
        }));
      },
      setup(environment) {
        for (let index = 1; index <= 55; index += 1) {
          const name = String(index).padStart(2, '0');
          environment.fs.writeTextFile(`${i_PROJECT_ROOT}/Sources/App/File${name}.swift`, `func example${name}() -> Int { ${index} }\n`);
        }
        // 手动补充用的文档文件：不在 Swift 默认规则内，以 catalog 手动条目参与归类。
        environment.fs.writeTextFile(`${i_PROJECT_ROOT}/${f_manualPath}`, '# release notes\n');
        for (let index = 1; index <= 55; index += 1) {
          const name = String(index).padStart(2, '0');
          environment.fs.writeTextFile(`${i_PROJECT_ROOT}/Notes/pages/p${name}.md`, `# page ${name}\n`);
        }
        const staged = environment.git.i_run(['add', '--', 'Sources/App', 'Notes']);
        if (staged.status !== 0) throw new Error(`测试文件暂存失败：${staged.stderr}`);
        const committed = environment.git.i_run(['commit', '-m', 'feat: 生成清单对比滚动测试输入']);
        if (committed.status !== 0) throw new Error(`测试文件提交失败：${committed.stderr}`);
      },
    }),
  });
  return fixture;
}

// 从发布视图打开清单对比页签，等左栏清单渲染。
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
  // 输入：打开发布视图（手动条目已经 catalog 预置），回页签等它出现在清单里。
  const fixture = await f_openLongDiff(t);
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
