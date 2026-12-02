import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import fs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_boardData, i_clipboard, i_item, i_itemDirectory, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_drawerTab, i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_MIXED = 'scripts/tests/mixed.test.mjs';
const f_SETUP = 'scripts/tests/setup-only.test.mjs';
const f_SETUP_ONLY = 'scripts/tests/only-setup.test.mjs';
const f_CASES = 'scripts/tests/cases-only.test.mjs';
const f_HELPER = 'scripts/tests/fixture-data.mjs';
const f_CONFIG = 'review.config.mjs';
const f_ADDED = 'scripts/tests/added.test.mjs';
const f_REMOVED = 'scripts/tests/removed.test.mjs';
// BUG-20261201-005（人工确认）：测试行右栏切到逐笔后保留两个分框，第二个分框改为「相对上一笔」
const f_CODE_TITLE = '代码变更（相对上一笔）';

const f_IMPORTS = 'import { test } from "node:test";\nimport assert from "node:assert/strict";\n';
const f_KEPT = 'test("保持的用例", function kept() { assert.equal(1, 1); });';
const f_CHANGED = 'test("修改的用例", function modified() { assert.equal(2, 2); });';
const f_OLD = 'test("删除的用例", function removed() { assert.equal(3, 3); });';
const f_NEW = 'test("新增的用例", function added() { assert.equal(4, 4); });';
const f_MIXED_SOURCE = [
  f_IMPORTS.trimEnd(),
  'const early = 10;',
  '// 用于定位前一处测试文件改动',
  f_KEPT,
  f_CHANGED,
  f_OLD,
  '// 用于定位后一处测试文件改动',
  'const late = 20;',
  '',
].join('\n');
const f_MIXED_NEXT = f_MIXED_SOURCE
  .replace('early = 10', 'early = 11')
  .replace('assert.equal(2, 2)', 'assert.equal(5, 5)')
  .replace(f_OLD, f_NEW)
  .replace('late = 20', 'late = 21');
const f_SETUP_SOURCE = `${f_IMPORTS}const setup = 10;\n${f_KEPT}\n`;
const f_CONFIG_SOURCE = 'export const first = 10;\n// 用于定位配置改动\nexport const last = 20;\n';
const f_CONFIG_NEXT = f_CONFIG_SOURCE.replace('first = 10', 'first = 11').replace('last = 20', 'last = 21');

// 私有：从内存仓库真实认领和上报，再从页面生成报告。只在外部 Node 命令边界供应 TAP。
async function f_review(t, { longDiff = false } = {}) {
  const refs = ['kept', 'modified'].map(method => [
    '\x60\x60\x60code-ref-js', JSON.stringify({ path: f_MIXED, method }), '\x60\x60\x60', '',
  ].join('\n')).join('\n');
  const a = i_item(1, { status: 'planned', docs: { 'test-cases.md': refs } });
  const initial = {
    [f_MIXED]: f_MIXED_SOURCE,
    [f_SETUP]: f_SETUP_SOURCE,
    [f_SETUP_ONLY]: f_SETUP_SOURCE,
    [f_CASES]: `${f_IMPORTS}${f_KEPT}\n`,
    [f_HELPER]: 'export const fixtureValue = 10;\n',
    [f_CONFIG]: f_CONFIG_SOURCE,
    [f_REMOVED]: `${f_IMPORTS}${f_OLD}\n`,
    'package.json': '{"name":"review-fixture","type":"module"}',
  };
  const f = await i_openReqBoard(t, i_boardData({
    items: [a],
    seed(volume) {
      volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
      for (const [file, content] of Object.entries(initial)) {
        volume.writeFileSync(`${i_PROJECT_ROOT}/${file}`, content);
      }
    },
  }));
  const node = mgr.command('node');
  node.t_onRun(call => {
    if (call.argv[0] !== '--test' || call.options.cwd !== i_PROJECT_ROOT) return undefined;
    return { status: 0, stdout: 'TAP version 13\nok 1 - 保持的用例\nok 2 - 修改的用例\n# tests 2\n# pass 2\n# fail 0\n', stderr: '' };
  });
  t.after(() => node.t_onRun(null));

  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  await agent.call(['claim', a.id, '--by', 'test-review']);
  const { worktree } = await agent.json(['show', a.id]);
  const root = worktree.path;
  const helperNext = longDiff
    ? Array.from({ length: 2010 }, (_, index) => `// 新增差异行 ${index + 1}`).join('\n')
    : 'export const fixtureValue = 20;\n';
  const changes = {
    [f_MIXED]: f_MIXED_NEXT,
    [f_SETUP]: f_SETUP_SOURCE.replace('setup = 10', 'setup = 20') + f_NEW + '\n',
    [f_SETUP_ONLY]: f_SETUP_SOURCE.replace('setup = 10', 'setup = 20'),
    [f_CASES]: initial[f_CASES] + f_NEW + '\n',
    [f_HELPER]: helperNext,
    [f_CONFIG]: f_CONFIG_NEXT,
    [f_ADDED]: `${f_IMPORTS}${f_NEW}\n`,
  };
  for (const [file, content] of Object.entries(changes)) {
    fs.writeFileSync(`${root}/${file}`, content);
  }
  fs.rmSync(`${root}/${f_REMOVED}`);
  const git = i_gitFace(root);
  git.i_run(['add', '--', ...Object.keys(changes), f_REMOVED]);
  git.i_run(['commit', '-m', `test: 开发检视输入 ${a.id}`]);
  await agent.call(['report', a.id, '--summary', '生成检视报告用的开发输入']);

  const reportPath = `${i_itemDirectory(a)}/dev-changes.md`;
  const beforeReport = f.environment.fs.exists(reportPath);
  await i_lane(f, 'confirming');
  await i_openItem(f, a.id);
  await f.page.locator('#drawer [data-report-gen]').click();
  await expect(f.page.locator("#drawer [data-report-gen]"), "生成结束后基本信息按钮应恢复可用").toBeEnabled({ timeout: 30000 });
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示；修复前生成会切到该页签，这里回到基本信息再读摘要区
  if (!(await f.page.locator(i_drawerTab("info")).getAttribute("class")).includes("active")) await f.page.locator(i_drawerTab("info")).click();
  await f.page.locator('#reportSummary [data-summary-changes] .report-list').waitFor();
  const report = f.environment.fs.readTextFile(reportPath);
  const payload = JSON.parse(/\x60{3}dev-changes-json\s*\n([\s\S]*?)\x60{3}/.exec(report)[1]);
  return { ...f, beforeReport, reportPath, report, payload };
}

// 私有：从用户可见的报告条目打开弹层；按需用文件名选中右侧详情。
// BUG-20261201-005：左栏改为「提交 → 目录 → 文件」，不再有「新增组默认折叠」——先逐笔展开
// 收起的提交，再按文件名点选（目录默认展开）。
async function f_details(f, category, file) {
  await f.page.locator('#reportSummary .report-row').filter({ hasText: category })
    .locator('[data-summary-tips]').click();
  const dialog = f.page.getByRole('dialog');
  const left = dialog.locator('.case-tips-split-left');
  const button = left.getByRole('button', { name: new RegExp(file.replaceAll('.', '\\.')) });
  await left.locator('[data-split-commit]').first().waitFor();
  for (const toggle of await left.locator('[data-split-commit-toggle][aria-expanded="false"]').all()) {
    await toggle.click();
  }
  await button.click();
  return dialog.locator('.case-tips-split-right');
}

/** 场景：真实生成报告核对用例外代码判定。
 * 输入：【文件】辅助函数单独变更、辅助函数与用例同改、独立辅助文件变更、只新增用例四种数据；【Git】均随本单入库；【界面】从基本信息生成检视。
 * 预期：报告准确区分四类场景并保留计数，独立辅助文件也有提示。单号：REQ-20261125-002。 */
test('用例外代码判定护栏保留文件归类和计数', async function testExistingOutsideCaseClassification(t) {
  // 输入：真实上报后的多类测试文件，从页面生成报告。
  const f = await f_review(t);
  assert.equal(f.beforeReport, false, '生成前尚无检视报告，后续报告须由页面触发生成');
  assert.equal(f.payload.testBaseline.state, 'ok', '四类文件均以当轮认领的开发开始版本为准');
  const reportLines = f.report.split('\n');
  const fileLine = name => reportLines.find(line => line.includes(`\x60${name}\x60`)) || '';

  // 预期 1：两个只改用例外代码的文件都归修改；独立辅助文件的用例计数为零。
  const setupOnly = f.payload.tests.find(row => row.path === f_SETUP_ONLY);
  assert.deepEqual([setupOnly.status, setupOnly.harness, setupOnly.added, setupOnly.modified, setupOnly.removed, setupOnly.unchanged],
    ['M', true, [], [], [], ['保持的用例']], '只改同文件的装配时应保留原用例并提示用例外变化');
  assert.match(fileLine(f_SETUP_ONLY), /未改 1 个；用例正文未变，用例外代码有变更/, '只改装配的报告应同时写明未改总数及用例外代码提示');
  const helper = f.payload.tests.find(row => row.path === f_HELPER);
  assert.deepEqual([helper.status, helper.harness, helper.added, helper.modified, helper.removed, helper.unchanged],
    ['M', true, [], [], [], []], '独立辅助文件已入库，应为修改、有用例外代码变化且四个计数均为零');
  assert.match(fileLine(f_HELPER), /用例正文未变，用例外代码有变更/, '独立辅助文件在落盘文字报告中应有提示');

  // 预期 2：新增一个用例同时修改装配，新增一条，原用例未变，文字报告提示用例外代码变更。
  const combined = f.payload.tests.find(row => row.path === f_SETUP);
  assert.deepEqual([combined.status, combined.harness, combined.added, combined.modified, combined.removed, combined.unchanged],
    ['M', true, ['新增的用例'], [], [], ['保持的用例']], '装配和用例同改应保持新增一条、未改一条，其余为零');
  assert.match(fileLine(f_SETUP), /新增用例「新增的用例」；未改 1 个；用例外代码有变更/, '装配与用例同改时，文字报告应同时列用例变化和装配提示');

  // 预期 3：只有用例新增时，无用例外代码提示。
  const casesOnly = f.payload.tests.find(row => row.path === f_CASES);
  assert.deepEqual([casesOnly.harness, casesOnly.added, casesOnly.unchanged],
    [false, ['新增的用例'], ['保持的用例']], '只新增用例不应误算成装配变化');
  assert.doesNotMatch(fileLine(f_CASES), /用例外代码/, '只新增用例的报告不应有用例外代码提示');

  // 预期 4：详情中两个只改辅助代码的文件都提示原因。
  const detail = await f_details(f, '测试用例变更', f_SETUP_ONLY);
  const outsideNote = detail.getByText('用例正文未变，用例外代码（导入 / 辅助函数 / 装配）有变更', { exact: true });
  await expect(outsideNote, '同文件仅辅助代码变化时右侧详情给出完整提示').toBeVisible();
  await f.page.getByRole('dialog').locator('.case-tips-split-left').getByRole('button', { name: /fixture-data\.mjs/ }).click();
  await expect(outsideNote, '独立辅助文件虽无测试用例也应保留完整提示').toBeVisible();
});

/** 场景：检查同时有四类用例和装配改动的文件。
 * 输入：【文件】新增、修改、删除、未改各一例并改前后两处装配；【界面】从代码检视打开测试详情并选择 mixed.test.mjs。
 * 预期：两个带标题的独立区域，四类用例为普通标签，混合场景提示在用例区。单号：REQ-20261125-002。 */
test('SC-01 用例明细分框并提示用例外代码变化', async function testCaseDetailsSections(t) {
  // 输入：一份同时有四种用例状态和装配改动的报告。
  const f = await f_review(t);
  const detail = await f_details(f, '测试用例变更', f_MIXED);
  const cases = detail.getByRole('region', { name: '用例明细' });
  const code = detail.getByRole('region', { name: f_CODE_TITLE });

  // 预期 1：用例名单独立显示，名单只用状态标签，不使用代码行。
  assert.equal(await cases.isVisible(), true, '混合改动文件应有具名的用例明细区域');
  for (const label of ['新增：新增的用例', '修改：修改的用例（标题未变）', '删除：删除的用例', '未改：保持的用例']) {
    await expect(cases.getByText(label, { exact: true }), `用例明细应显示原名及状态 ${label}`).toBeVisible();
  }
  await expect(cases.locator('.dv-line.add, .dv-line.del'), '用例名称不能画成绿色或红色的代码差异行').toHaveCount(0);
  await expect(cases.getByText('用例外代码有变更', { exact: true }), '用例同步变化时仍应提示辅助代码变更').toBeVisible();

  // 预期 2：源码仅出现在差异区，且静态提示来自真实生成的报告内容。
  // BUG-20261201-005：夹具只有一笔提交，相对上一笔与相对开发开始的差异相同，差异行断言不变。
  await expect(code, '右栏应独立呈现这一笔相对上一笔的代码框').toContainText('const early = 11;');
  await expect(cases, '用例明细框不能混入代码正文').not.toContainText('const early = 11;');
  assert.match(f.report, /用例外代码有变更/, '代码检视的文本产物应同步记录用例外代码变化');
});

/** 场景：检视同一测试文件中相距多行的两处替换。
 * 输入：【文件】early 从 10 换 11，late 从 20 换 21，中间保留定位行；【界面】打开测试文件详情。
 * 预期：两个替换按文件顺序，旧行紧邻新行且在上，保留中性上下文。单号：REQ-20261125-002。 */
test('SC-02 测试差异把同处旧行和新行放在一起', async function testOrderedTestDiff(t) {
  // 输入：已真实生成的测试文件差异。
  const f = await f_review(t);
  const detail = await f_details(f, '测试用例变更', f_MIXED);
  const changes = detail.locator('.dv-line.add, .dv-line.del').filter({ hasText: /const (early|late) =/ });

  // 预期 1：从文件前部到后部按删除、增加成对显示。
  const rows = (await changes.allTextContents()).map(line => line.replace(/^([+−-])\s*/, '$1 ').replace(/^-/, '−'));
  assert.deepEqual(rows, [
    '− const early = 10;', '+ const early = 11;',
    '− const late = 20;', '+ const late = 21;',
  ], '两处装配差异应先 early 后 late，各自旧行紧贴新行');
  await expect(detail.getByText('// 用于定位前一处测试文件改动', { exact: true }), '差异附近应呈现原样的中性上下文').toBeVisible();
  assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${f_MIXED}`), f_MIXED_NEXT, '查看差异后存储中的测试文件仍是开发版本');
});

/** 场景：配置详情检视两处改写。
 * 输入：【文件】review.config.mjs 中 first 从 10 换 11，last 从 20 换 21；【界面】打开配置变更详情。
 * 预期：按文件顺序贴合展示旧行与新行。单号：REQ-20261125-002。 */
test('SC-03 配置差异沿用同一种文件内顺序', async function testOrderedConfigurationDiff(t) {
  // 输入：一个有两处改写、改动之间有定位注释的配置文件。
  const f = await f_review(t);
  const detail = await f_details(f, '配置变更', f_CONFIG);

  // 预期 1：两个改写块从头到尾排列，每块先减后加。
  const rows = (await detail.locator('.dv-line.add, .dv-line.del').allTextContents())
    .map(line => line.replace(/^([+−-])\s*/, '$1 ').replace(/^-/, '−'));
  assert.deepEqual(rows, [
    '− export const first = 10;', '+ export const first = 11;',
    '− export const last = 20;', '+ export const last = 21;',
  ], '配置差异应显示 first 旧新，再显示 last 旧新');
  assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${f_CONFIG}`), f_CONFIG_NEXT, '在界面检视配置文件不应更改磁盘内容');
});

/** 场景：复制测试文件的两个详情区。
 * 输入：【文件】混合用例与装配差异；【界面】打开详情并点击右侧「复制」。
 * 预期：剪贴板保留两区标题、提示及顺序，报告文本原样保留。单号：REQ-20261125-002。 */
test('SC-04 复制结果保留区域标题提示和差异顺序', async function testCopyCaseAndDiffDetails(t) {
  // 输入：用户选中文件后复制其整个右栏。
  const f = await f_review(t);
  const detail = await f_details(f, '测试用例变更', f_MIXED);
  await f.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await detail.locator('[data-split-copy]').click();

  // 预期 1：异步复制完成后，两区标题、提示及差异风格与页面顺序一致。
  await expect.poll(() => i_clipboard(f), { message: '复制异步完成后，应取得所选测试文件的文本' }).toContain(f_MIXED);
  assert.match(
    await i_clipboard(f),
    new RegExp(`用例明细[\\s\\S]*新增：新增的用例[\\s\\S]*用例外代码有变更[\\s\\S]*${f_CODE_TITLE}[\\s\\S]*[−-] const early = 10;\\n\\+ const early = 11;[\\s\\S]*[−-] const late = 20;\\n\\+ const late = 21;`),
    '复制结果应依次含用例明细、混合提示和从旧到新的代码差异',
  );
  assert.equal(f.environment.fs.readTextFile(f.reportPath), f.report, '复制只读，应保留同一份报告文字与数据');
});

/** 场景：来回选择新增、删除及大量改动的测试文件。
 * 输入：【文件】新建一份、删除一份、独立夹具改为 2010 行；【界面】打开测试详情并逐个选择。
 * 预期：全新增、全删除方向正确，长文件在独立代码区提示省略且保持可读。单号：REQ-20261125-002。 */
test('SC-05 新增删除和长差异在独立代码区展示', async function testDiffFileBoundaries(t) {
  // 输入：报告中的新增、删除及超长三个文件。
  const f = await f_review(t, { longDiff: true });
  const detail = await f_details(f, '测试用例变更', f_ADDED);
  const code = detail.getByRole('region', { name: f_CODE_TITLE });
  const dialog = f.page.getByRole('dialog');
  const left = dialog.locator('.case-tips-split-left');

  // 预期 1：整个新增文件有加行且没有减行，删除文件反向。
  assert.equal(await code.isVisible(), true, '新增文件依旧应有独立的代码变更区域');
  await expect(code.locator('.dv-line.add').filter({ hasText: '新增的用例' }), '新增文件的实际测试定义应是绿底加号代码行').toBeVisible();
  await expect(code.locator('.dv-line.del'), '新增文件不能冒出旧版删除行').toHaveCount(0);
  await left.getByRole('button', { name: /removed\.test\.mjs/ }).click();
  await expect(code.locator('.dv-line.del').filter({ hasText: '删除的用例' }), '删除文件的实际测试定义应是红底减号代码行').toBeVisible();
  await expect(code.locator('.dv-line.add'), '已删除文件不能冒出新版新增行').toHaveCount(0);

  // 预期 2：超长差异仍保留可读开头和正数省略行提示。
  await left.getByRole('button', { name: /fixture-data\.mjs/ }).click();
  await expect(code, '长差异开头应正常呈现').toContainText('新增差异行 1');
  await expect(code, '代码区应保留新增行省略数').toContainText(/新增另有 [1-9]\d* 行省略/);
  assert.equal(f.environment.fs.readTextFile(f.reportPath), f.report, '切换多个文件详情后原报告应保持完整');
});
