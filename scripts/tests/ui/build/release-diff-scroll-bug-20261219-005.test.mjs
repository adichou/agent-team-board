import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import fs from 'litenvi-node/lite-fs.mjs';
import { i_openBuild, i_VERSION } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_target = 'Sources/App/File35.swift';

async function f_openLongDiff(t) {
  const fixture = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2' }],
    ...i_boardData({
      seed(volume) {
        volume.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, '// swift-tools-version: 5.9\nimport PackageDescription\nlet package = Package(name: "ReleaseSample", targets: [.executableTarget(name: "App")])\n');
        // 2026-12-25 开发修订（REQ-20261221-004 随动）：页签对外接口组不再按 Swift target
        // 目录自动归类，长清单改经项目目录 catalog 预置「对外接口文件」目录条目承担（断言
        // 与滚动行为不变；同 20261220-014 滚动用例的 catalog 预置修订口径）。
        fs.mkdirSync(`${i_BOARD_ROOT}/runtime/project-dirs`, { recursive: true });
        fs.writeFileSync(`${i_BOARD_ROOT}/runtime/project-dirs/catalog.json`, JSON.stringify({
          version: 1, updatedAt: '2026-12-25T00:00:00.000Z', migratedAt: '2026-12-25T00:00:00.000Z',
          manual: {
            allCode: [], tests: [], build: [], ui: [], skills: [], config: [], docs: [],
            api: [{ path: 'Sources/App', type: 'dir' }],
          },
        }));
      },
      setup(environment) {
        for (let index = 1; index <= 55; index += 1) {
          const name = String(index).padStart(2, '0');
          environment.fs.writeTextFile(`${i_PROJECT_ROOT}/Sources/App/File${name}.swift`, `func example${name}() -> Int { ${index} }\n`);
        }
        const staged = environment.git.i_run(['add', '--', 'Sources/App']);
        if (staged.status !== 0) throw new Error(`测试文件暂存失败：${staged.stderr}`);
        const committed = environment.git.i_run(['commit', '-m', 'feat: 生成清单对比测试输入']);
        if (committed.status !== 0) throw new Error(`测试文件提交失败：${committed.stderr}`);
      },
    }),
  });
  await fixture.page.getByRole('tab', { name: '清单对比' }).click();
  const list = fixture.page.getByRole('navigation', { name: '发布文件清单' });
  await list.waitFor();
  return { fixture, list, file: list.locator(`[data-diff-file="${f_target}"]`) };
}

function f_top(list) {
  return list.evaluate((element) => element.scrollTop);
}

/** 场景：清单对比长列表在点选文件并读取差异后保持滚动位置。
 * 输入：真实分支差异包含 55 个文件，滚动左栏后点选其中一项。
 * 预期：右栏成功呈现选中文件差异，左栏保持点选前的滚动位置。
 * 单号：BUG-20261219-005
 */
test('SC-01 点选文件并加载差异后左栏不跳顶', async function testKeepsScrollOnSelection(t) {
  // 输入：进入有 55 个文件的清单，滚动至中段。
  const { fixture, file, list } = await f_openLongDiff(t);
  await file.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const before = await f_top(list);
  // 预期 1：点击前左栏确实已滚动。
  assert.ok(before > 0, `测试输入需产生非零滚动位置，实际为 ${before}`);
  // 输入：点击当前可见文件，等待真正的差异行完成渲染。
  await file.click();
  await fixture.page.locator('.bld-diff-dd-body .dv-row').first().waitFor();
  // 预期 2：选中正确文件，左栏保持原位。
  await expect(fixture.page.locator('.bld-diff-dd-head'), '右栏差异应属于点选文件').toContainText('File35.swift');
  assert.equal(await file.getAttribute('aria-selected'), 'true', '点选文件应处于选中状态');
  assert.equal(await f_top(list), before, '读取差异成功后左栏应保持原滚动位置');
});

/** 场景：右栏读取失败及重试时不影响左栏滚动。
 * 输入：滚动长列表，点选文件触发一次失败，然后重试。
 * 预期：错误和重试后的成功结果均保留点选时的左栏滚动位置。
 * 单号：BUG-20261219-005
 */
test('SC-02 读取失败及重试保留左栏位置', async function testKeepsScrollOnErrorAndRetry(t) {
  // 输入：将左栏滚动到中段，注入一次真实 GET 边界错误。
  const { fixture, file, list } = await f_openLongDiff(t);
  await file.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const before = await f_top(list);
  const remove = fixture.environment.http.injectFault({ method: 'GET', path: '/api/build/release-diff', once: true, status: 500, body: { error: '测试注入读取失败' } });
  t.after(remove);
  // 预期 1：已建立可观测滚动位置。
  assert.ok(before > 0, `错误场景开始前左栏应已滚动，实际为 ${before}`);
  // 输入：点击文件并等待错误可见。
  await file.click();
  await fixture.page.locator('.bld-diff-dd-err').waitFor();
  // 预期 2：读取失败时仍保持原位。
  const errorPosition = await f_top(list);
  // 输入：重试当前文件。
  remove();
  await fixture.page.locator('[data-diff-retry-file]').click();
  await fixture.page.locator('.bld-diff-dd-body .dv-row').first().waitFor();
  // 预期 3：错误及恢复之后都不重置滚动。
  assert.equal(errorPosition, before, '显示读取失败反馈时左栏应保持原滚动位置');
  assert.equal(await f_top(list), before, '重试成功后左栏应保持原滚动位置');
});
