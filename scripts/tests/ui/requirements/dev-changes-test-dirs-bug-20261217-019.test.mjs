import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_item, i_itemDirectory, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_eslint = "import { createConfig } from 'atb-eslint-plugin/config.mjs';\nexport default createConfig({ testDir: 'tests' });\n";
const f_cases = 'import { test } from "node:test";\ntest("fixture", function fixtureCase() {});\n';
const f_package = '// swift-tools-version: 6.0\nimport PackageDescription\nlet package = Package(name: "Fixture", targets: [.testTarget(name: "Standard"), .testTarget(name: "Custom", path: "Verification/Custom")])\n';

async function f_generate(t, configFiles, changedFiles) {
  const item = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-17T00:00:00.000Z' });
  const fixture = await i_openReqBoard(t, i_boardData({
    items: [item],
    seed(volume) {
      for (const [relative, contents] of Object.entries(configFiles)) {
        const target = path.join(i_PROJECT_ROOT, relative);
        volume.mkdirSync(path.dirname(target), { recursive: true });
        volume.writeFileSync(target, contents);
      }
    },
  }));
  for (const [relative, contents] of Object.entries(changedFiles)) {
    fixture.environment.fs.writeTextFile(path.join(i_PROJECT_ROOT, relative), contents);
  }
  const git = fixture.environment.git;
  const stage = git.i_run(['add', '--', ...Object.keys(changedFiles)]);
  const commit = git.i_run(['commit', '-m', `test: 测试目录报告样本 ${item.id}`]);
  await i_lane(fixture, 'developing');
  await i_openItem(fixture, item.id);
  const response = fixture.page.waitForResponse((result) => result.url().includes('/api/testing/case-report'));
  await fixture.page.locator('#drawer [data-report-gen]').click();
  return { fixture, item, response: await response, stage, commit };
}

function f_timeline(result) {
  const markdown = result.fixture.environment.fs.readTextFile(path.join(i_itemDirectory(result.item), 'dev-changes.md'));
  const payload = /\x60\x60\x60dev-changes-json\s*\n([\s\S]*?)\x60\x60\x60/.exec(markdown);
  return JSON.parse(payload[1]).timeline;
}

/** 场景：Node 项目配置和任务设置同时声明了不同的测试目录。
 * 输入：改动项目配置目录、设置目录和历史默认目录，在页面点击代码检视。
 * 预期：前两组出现在同一提交的测试分类，历史默认目录不入类。
 * 单号：BUG-20261217-019
 */
test('SC-01 项目声明和任务设置合并分类', async function testCombinedDeclaredDirs(t) {
  // 输入：分别播种三个目录中的测试文件。
  const result = await f_generate(t, {
    'eslint.config.mjs': f_eslint,
    'package.json': JSON.stringify({ name: 'fixture', devDependencies: { 'atb-eslint-plugin': '1.2.0' } }),
    'agent-team-board/runtime/tasks/settings.json': JSON.stringify({ version: 1, testing: { testDirs: ['verification'] } }),
  }, { 'tests/ui/site.test.mjs': f_cases, 'verification/cli.test.mjs': f_cases, 'scripts/tests/legacy.test.mjs': f_cases });
  // 预期 1：关联提交与报告生成成功。
  assert.equal(result.stage.status, 0, `样本文件应可暂存：${result.stage.stderr}`);
  assert.equal(result.commit.status, 0, `样本提交应创建成功：${result.commit.stderr}`);
  assert.equal(result.response.status(), 200, '页面生成报告应收到成功响应');
  const timeline = f_timeline(result);
  assert.equal(timeline.length, 1, '逐笔报告应包含样本的关联提交');
  // 预期 2：报告只把两个已声明目录下的文件列入测试分类。
  assert.deepEqual(timeline[0].tests.map(({ path: name }) => name).sort(), ['tests/ui/site.test.mjs', 'verification/cli.test.mjs'], '测试分类应合并两处声明并排除未声明的历史默认目录');
  // 输入：打开该报告的测试分类详情。
  const row = result.fixture.page.locator('#reportSummary .report-row').filter({ hasText: '测试用例变更' });
  await row.locator('[data-summary-tips]').click();
  // 预期 3：弹层可查看该笔测试提交。
  await expect(result.fixture.page.getByRole('dialog').locator('[data-split-commit]'), '测试详情应列出该笔提交').toHaveCount(1);
});

/** 场景：SwiftPM 同时声明自定义路径与默认路径的测试目标。
 * 输入：分别改动两个测试目标的文件，打开看板生成代码检视。
 * 预期：两个目标的改动都进入测试用例变更。
 * 单号：BUG-20261217-019
 */
test('SC-02 Swift 测试目标路径进入报告', async function testSwiftTargetDirs(t) {
  // 输入：一条使用默认目录的目标与一条指定其他目录的目标。
  const result = await f_generate(t, { 'Package.swift': f_package }, {
    'Tests/Standard/Standard.swift': 'import Testing\n@Test func standard() {}\n',
    'Verification/Custom/Custom.swift': 'import Testing\n@Test func custom() {}\n',
  });
  // 预期 1：关联提交和报告可用。
  assert.equal(result.stage.status, 0, `Swift 样本应可暂存：${result.stage.stderr}`);
  assert.equal(result.commit.status, 0, `Swift 样本应可提交：${result.commit.stderr}`);
  assert.equal(result.response.status(), 200, 'Swift 项目应生成开发代码变更报告');
  const timeline = f_timeline(result);
  assert.equal(timeline.length, 1, 'Swift 样本应有一笔关联提交');
  // 预期 2：两个 Swift 目标的测试文件都显示在报告测试分类。
  assert.deepEqual(timeline[0].tests.map(({ path: name }) => name).sort(), ['Tests/Standard/Standard.swift', 'Verification/Custom/Custom.swift'], '测试分类应同时识别 SwiftPM 默认目录与自定义目录');
});

/** 场景：项目配置没有可用的测试目录声明。
 * 输入：任务设置指定 qa 目录，提交 qa 文件与历史默认目录文件。
 * 预期：只有 qa 文件进入测试分类。
 * 单号：BUG-20261217-019
 */
test('SC-03 项目声明缺失时采用任务设置', async function testSettingsOnlyDir(t) {
  // 输入：任务设置有效，项目 ESLint 配置不含 testDir。
  const result = await f_generate(t, {
    'eslint.config.mjs': 'export default [];\n',
    'agent-team-board/runtime/tasks/settings.json': JSON.stringify({ version: 1, testing: { testDirs: ['qa'] } }),
  }, { 'qa/cli.test.mjs': f_cases, 'scripts/tests/legacy.test.mjs': f_cases });
  // 预期 1：样本提交和报告存在。
  assert.equal(result.stage.status, 0, `样本文件应可暂存：${result.stage.stderr}`);
  assert.equal(result.commit.status, 0, `样本提交应创建成功：${result.commit.stderr}`);
  assert.equal(result.response.status(), 200, '项目配置没有测试目录声明时仍应生成报告');
  const timeline = f_timeline(result);
  assert.equal(timeline.length, 1, '应显示任务设置场景的关联提交');
  // 预期 2：报告采用任务设置的有效路径。
  assert.deepEqual(timeline[0].tests.map(({ path: name }) => name), ['qa/cli.test.mjs'], '任务设置已声明目录时不应使用历史默认目录');
});
