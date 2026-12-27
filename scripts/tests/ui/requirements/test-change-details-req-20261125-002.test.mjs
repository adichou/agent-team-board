import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import fs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_boardData, i_clipboard, i_item, i_itemDirectory, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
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
    'production.mjs': 'export const value = 1;\n',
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
  fs.writeFileSync(`${worktree.path}/production.mjs`, 'export const value = 2;\n');
  await agent.call(['report', a.id, '--summary', '生成检视报告用的开发输入']);
  // 在开发上报后制造后续关联提交，避免把变更已保护的用例伪装成可上报改动。
  const root = i_PROJECT_ROOT;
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
  const git = f.environment.git;
  git.i_run(['add', '--', ...Object.keys(changes), f_REMOVED]);
  git.i_run(['commit', '-m', `test: 开发检视输入 ${a.id}`]);
  const reportPath = `${i_itemDirectory(a)}/dev-changes.md`;
  const beforeReport = f.environment.fs.exists(reportPath);
  await i_lane(f, 'developing');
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
  const button = left.getByRole('button', { name: new RegExp(file.split('/').at(-1).replaceAll('.', '\\.')) });
  await left.locator('[data-split-commit]').first().waitFor();
  for (const toggle of await left.locator('[data-split-commit-toggle][aria-expanded="false"]').all()) {
    await toggle.click();
  }
  await button.click();
  return dialog.locator('.case-tips-split-right');
}

/** 场景：真实生成报告核对基线对照取消后的测试文件归类与正文。
 * 输入：【文件】辅助函数单独变更、辅助函数与用例同改、独立辅助文件变更、只新增用例四种数据；【Git】均随本单入库；【界面】从基本信息生成检视。
 * 预期：载荷不再有开发基线对照与基线用例字段，文件仍按提交净状态归类；正文按提交写文件状态与行数，不再有统计口径与用例增删改明细，登记用例总数照常。单号：REQ-20261208-004（原 REQ-20261125-002 用例外代码判定随基线对照取消，文件归类与计数保留）。 */
test('报告不再做基线用例对照并按提交列出测试文件', async function testNoBaselineCaseComparison(t) {
  // 输入：真实上报后的多类测试文件，从页面生成报告。
  const f = await f_review(t);
  assert.equal(f.beforeReport, false, '生成前尚无检视报告，后续报告须由页面触发生成');
  // 预期 0（SPEC-01）：载荷不再有开发基线对照，也不再有按基线配对的用例字段与对照计数。
  assert.equal(f.payload.testBaseline, undefined, '报告载荷不应再有开发基线对照状态');
  assert.equal(f.payload.testCases?.added, undefined, '载荷不应再保留 AI 开发后新增用例计数');
  assert.equal(f.payload.testCases?.modified, undefined, '载荷不应再保留 AI 开发后修改用例计数');
  assert.equal(f.payload.testCases?.removed, undefined, '载荷不应再保留 AI 开发后删除用例计数');
  assert.equal(f.payload.testCases?.unknownFiles, undefined, '载荷不应再保留基线口径的无法按用例区分计数');
  assert.equal(f.payload.testCases?.total, 2, '登记用例总数照常保留（SPEC-05）');
  const reportLines = f.report.split('\n');
  const fileLine = name => reportLines.find(line => line.includes(`\x60${name}\x60`)) || '';
  assert.match(f.report, /用例总数：2/, '正文仍保留登记口径的用例总数（SPEC-05）');
  assert.doesNotMatch(f.report, /统计口径：|AI 开发后变更/, '正文不再有基线对照口径说明（SPEC-01/04）');
  assert.doesNotMatch(f.report, /新增用例「|修改用例「|移除用例「|未改 \d+ 个|用例外代码/, '正文不再展示用例增删改明细（SPEC-04）');
  assert.match(f.report, /[a-f0-9]{7,} test: 开发检视输入/, '正文按提交列出短号与主题（SPEC-02）');

  // 预期 1：只改装配与独立辅助文件都按提交净状态归修改、无用例增删；正文只写文件状态与行数。
  const setupOnly = f.payload.tests.find(row => row.path === f_SETUP_ONLY);
  assert.deepEqual([setupOnly.status, setupOnly.added, setupOnly.removed],
    ['M', [], []], '只改同文件的装配按提交净状态仍归修改，无用例增删');
  assert.equal(setupOnly.harness, undefined, '载荷不应再带基线口径的用例外代码标记');
  assert.match(fileLine(f_SETUP_ONLY), /（修改文件）：行 \+1 −1/, '只改装配的文件按提交写明修改与行数');
  const helper = f.payload.tests.find(row => row.path === f_HELPER);
  assert.deepEqual([helper.status, helper.added, helper.removed],
    ['M', [], []], '独立辅助文件按提交净状态归修改，无用例增删');
  assert.match(fileLine(f_HELPER), /（修改文件）：行 \+1 −1/, '独立辅助文件按提交写明修改与行数');

  // 预期 2：装配与用例同改、只新增用例，正文同样只写文件状态与行数，不再拆用例明细。
  const combined = f.payload.tests.find(row => row.path === f_SETUP);
  assert.deepEqual([combined.status, combined.added, combined.removed],
    ['M', ['新增的用例'], []], '装配和用例同改按提交净状态保留新增用例标题与修改状态');
  assert.match(fileLine(f_SETUP), /（修改文件）：行 \+2 −1/, '装配与用例同改时，正文写明修改与行数');
  const casesOnly = f.payload.tests.find(row => row.path === f_CASES);
  assert.deepEqual([casesOnly.status, casesOnly.added, casesOnly.removed],
    ['M', ['新增的用例'], []], '只新增用例按提交净状态保留新增标题');
  assert.doesNotMatch(fileLine(f_CASES), /用例外代码|用例明细/, '文件行不再有用例级提示');

});

/** 场景：从检视摘要选择同时有用例和装配改动的文件。
 * 输入：【界面】生成检视报告后，在「测试用例变更」详情中选中同时有用例与装配改动的文件。
 * 预期：右栏直接显示逐行差异；文件摘要在左栏，右栏省去用例名单（不重复展示文件摘要与用例明细）。
 * 单号：BUG-20261203-001。 */
test('SC-01 右栏直接显示代码差异', async function testCaseDetailsSections(t) {
  const f = await f_review(t);
  const detail = await f_details(f, '测试用例变更', f_MIXED);
  const code = detail.getByRole('region', { name: f_CODE_TITLE });

  await expect(code, '右栏应呈现这一笔相对上一笔的代码差异').toContainText('const early = 11;');
  await expect(f.page.getByRole('dialog').locator('.case-tips-split-left'), '左栏仍列出所选测试文件').toContainText(f_MIXED.split('/').at(-1));
  assert.deepEqual({
    summary: await detail.getByText(f_MIXED, { exact: false }).count(),
    caseList: await detail.getByRole('region', { name: '用例明细' }).count(),
  }, { summary: 0, caseList: 0 }, '右栏应移除重复的文件摘要和用例名单');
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
  // BUG-20261203-002 修订：复制入口从右栏移到弹层标题行（关闭按钮左侧）并改为图标，定位随之迁到标题行；
  // 复制内容断言不变
  await f.page.getByRole('dialog').locator('.case-tips-head [data-split-copy]').click();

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
