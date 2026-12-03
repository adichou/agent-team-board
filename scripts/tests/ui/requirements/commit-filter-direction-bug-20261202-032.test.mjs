// BUG-20261202-032 回归：变更详细弹层左栏只列本分类有变更文件的提交；超过一笔提交时标明排序方向。
// 真实页面黑盒：虚拟 Agent 执行真实 CLI 认领与上报，开发改动在真实内存 Git 里逐笔提交，再从条目
// 详情基本信息页点「代码检视」生成报告、留在基本信息读摘要区并打开分类「详情」弹层（BUG-20261202-005 EXPECT-12）。
// 只在覆盖率 Node 命令边界供应 TAP，不替换报告生成业务。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test'; // 仅用于等待就绪信号，决定性断言一律 node:assert
import fs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_boardData, i_item, i_itemDirectory, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_drawerTab, i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_ANALYSIS_TEST = 'scripts/tests/analysis.test.mjs';
const f_ANALYSIS_SOURCE = 'import { test } from "node:test";\nimport assert from "node:assert/strict";\ntest("分析用例甲", function caseAlpha() { assert.equal(1, 1); });\ntest("分析用例乙", function caseBeta() { assert.equal(2, 2); });\n';
const f_DEV_TEST = 'scripts/tests/dev-added.test.mjs';
const f_DEV_FIRST = 'import { test } from "node:test";\nimport assert from "node:assert/strict";\ntest("开发新增用例", function devCase() { assert.equal(1, 1); });\n';
const f_DEV_SECOND = 'import { test } from "node:test";\nimport assert from "node:assert/strict";\ntest("开发新增用例", function devCase() { assert.equal(2, 2); });\ntest("开发补充用例", function devExtra() { assert.equal(3, 3); });\n';
// 排序方向标注的固定文案（README EXPECT-03），实现须登记 i18n.js 英文词条。
const f_ORDER_LABEL = '按提交时间从旧到新排列';

// 私有：在主仓写入文件并提交（主题带单号，进入本单关联提交），返回短编号。
function f_commit(f, subject, files) {
  for (const [file, contents] of Object.entries(files)) {
    const target = `${i_PROJECT_ROOT}/${file}`;
    if (contents === null) fs.rmSync(target);
    else fs.writeFileSync(target, contents);
  }
  const git = f.environment.git;
  const stage = git.i_run(['add', '--', ...Object.keys(files)]);
  assert.equal(stage.status, 0, `暂存应成功：${stage.stderr}`);
  const commit = git.i_run(['commit', '-m', subject]);
  assert.equal(commit.status, 0, `提交应成功：${commit.stderr}`);
  return git.i_run(['rev-parse', 'HEAD']).stdout.trim().slice(0, 7);
}

// 私有：播种分析用例（主题不带单号，不进入关联提交）、真实认领并在开发工作区改一处生产代码后真实上报。
async function f_claim(t) {
  const refs = ['caseAlpha', 'caseBeta'].map(method => `\x60\x60\x60code-ref-js\n${JSON.stringify({ path: f_ANALYSIS_TEST, method })}\n\x60\x60\x60`).join('\n');
  const a = i_item(1, { status: 'planned', docs: { 'test-cases.md': refs } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/lib`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
    volume.writeFileSync(`${i_PROJECT_ROOT}/eslint.config.mjs`, 'export default [];\n');
    volume.writeFileSync(`${i_PROJECT_ROOT}/production.mjs`, 'export const value = 1;\n');
  } }));
  const node = mgr.command('node');
  node.t_onRun(call => {
    if (call.argv[0] !== '--test' || call.options.cwd !== i_PROJECT_ROOT) return undefined;
    return { status: 0, stdout: 'TAP version 13\nok 1 - 分析用例甲\nok 2 - 分析用例乙\n# tests 2\n# pass 2\n# fail 0\n', stderr: '' };
  });
  t.after(() => node.t_onRun(null));
  fs.writeFileSync(`${i_PROJECT_ROOT}/${f_ANALYSIS_TEST}`, f_ANALYSIS_SOURCE);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const devGit = f.environment.git;
  devGit.i_run(['add', '--', f_ANALYSIS_TEST]);
  devGit.i_run(['commit', '-m', 'test: 分析阶段用例入库']);
  await agent.call(['claim', a.id, '--by', 'test-bug-20261202-032']);
  const worktree = (await agent.json(['show', a.id])).worktree;
  assert.equal(typeof worktree?.path, 'string', '认领后 atb show --json 应给出工作区路径');
  fs.writeFileSync(`${worktree.path}/production.mjs`, 'export const value = 2;\n');
  await agent.call(['report', a.id, '--summary', '测试弹层过滤与排序标注的开发输入', '--by', 'test-bug-20261202-032']);
  return { ...f, a };
}

// 私有：上报后的后续提交进入主仓关联提交；从基本信息页点「代码检视」生成报告并等待摘要区出现。
async function f_review(f) {
  await i_lane(f, 'confirming');
  await i_openItem(f, f.a.id);
  await f.page.locator('#drawer [data-report-gen]').click();
  // BUG-20261202-005 EXPECT-12：「代码检视」页签已取消，报告生成后留在基本信息、摘要区就地重读
  await expect(f.page.locator('#drawer [data-report-gen]'), '生成结束后基本信息按钮应恢复可用').toBeEnabled({ timeout: 30000 });
  // 生成期间若停在别的页签，回到基本信息再读摘要区
  if (!(await f.page.locator(i_drawerTab('info')).getAttribute('class')).includes('active')) await f.page.locator(i_drawerTab('info')).click();
  await f.page.locator('#reportSummary [data-summary-changes] .report-list').waitFor();
}

// 私有：摘要行（按分类文字定位）。
function f_row(f, category) {
  return f.page.locator('#reportSummary .report-row').filter({ hasText: category });
}

// 私有：从摘要行打开弹层，返回弹层与左右两栏定位器。
async function f_openTips(f, category) {
  await f_row(f, category).locator('[data-summary-tips]').click();
  const dialog = f.page.getByRole('dialog');
  await dialog.locator('.case-tips-split-left').waitFor();
  return { dialog, left: dialog.locator('.case-tips-split-left'), right: dialog.locator('.case-tips-split-right') };
}

// 私有：读落盘报告的界面数据围栏，用于确认输入事实（不预置结果）。
function f_payload(f) {
  const content = f.environment.fs.readTextFile(`${i_itemDirectory(f.a)}/dev-changes.md`);
  return JSON.parse(/```dev-changes-json\s*\n([\s\S]*?)```/.exec(content)[1]);
}

// 私有：等待元素出现后读取可见文字。
async function f_text(locator) {
  await locator.first().waitFor();
  return (await locator.allTextContents()).join('\n');
}

// 私有：等待元素出现后读取属性。
async function f_attr(locator, name) {
  await locator.first().waitFor();
  return locator.first().getAttribute(name);
}

// 私有：等待可见并点击。
async function f_click(locator) {
  await locator.first().waitFor();
  await locator.first().click();
}

// 私有：三笔关联提交（第一笔新增测试、第二笔只改配置、第三笔修改测试），返回各笔短编号。
async function f_threeCommits(f) {
  const first = f_commit(f, `test: 新增开发用例 ${f.a.id}`, { [f_DEV_TEST]: f_DEV_FIRST });
  const middle = f_commit(f, `doc: 调整 lint 配置 ${f.a.id}`, { 'eslint.config.mjs': 'export default [{ rules: { eqeqeq: "error" } }];\n' });
  const last = f_commit(f, `test: 修改开发用例 ${f.a.id}`, { [f_DEV_TEST]: f_DEV_SECOND });
  return { first, middle, last };
}

/** 场景：三笔关联提交各触达不同分类（测试 / 配置 / 测试），分别打开两个分类的「详情」弹层。
 * 输入：【文件】分析阶段 2 个登记用例；【Git】上报后主仓三笔提交：第一笔新增 dev-added.test.mjs、
 * 第二笔只改 eslint.config.mjs、第三笔修改 dev-added.test.mjs；【界面】条目详情点「代码检视」，
 * 打开「测试用例变更」与「配置变更」的「详情」。
 * 预期：测试弹层左栏只列第一、三笔（第二笔在本分类没有文件，不显示，弹层里没有「无变更」空提交容器），
 * 默认展开第一笔并选中其文件；配置弹层只列第二笔；落盘逐笔数据仍保留全部三笔（过滤只在弹层渲染层）；
 * 两行摘要计数保持逐笔文件口径不变。
 * 单号：BUG-20261202-032。 */
test('SC-BUG-32-01 弹层只列本分类有变更文件的提交', async function testPerCommitPopupHidesEmptyCommits(t) {
  // 输入：真实认领与上报后，在主仓提交三笔触达不同分类的提交。
  const f = await f_claim(t);
  const { first, middle, last } = await f_threeCommits(f);
  await f_review(f);

  // 预期 1（输入事实）：落盘逐笔数据三笔齐全，第二笔只在配置分类有文件。
  const payload = f_payload(f);
  assert.deepEqual(payload.timeline.map(entry => entry.short), [first, middle, last], '落盘逐笔数据应保留全部三笔提交');
  assert.equal(payload.timeline.find(entry => entry.short === middle).tests.length, 0, '第二笔在测试分类下应没有文件');
  assert.equal(payload.timeline.find(entry => entry.short === middle).config.length, 1, '第二笔的 eslint.config.mjs 应归配置分类');

  // 预期 2：测试弹层只列有测试文件的第一、三笔，第二笔不显示。
  const tests = await f_openTips(f, '测试用例变更');
  const commits = tests.left.locator('[data-split-commit]');
  assert.deepEqual(await commits.evaluateAll(els => els.map(el => el.dataset.splitCommit)), [first, last], '测试弹层左栏应只列有测试文件的第一、三笔');
  assert.equal(await tests.left.locator(`[data-split-commit="${middle}"]`).count(), 0, '本分类没有文件的第二笔不应显示');
  assert.equal(await tests.left.locator('.case-tips-empty').count(), 0, '弹层里不应有「无变更」的空提交容器');

  // 预期 3：默认展开第一笔并选中它的首个文件（过滤后每笔都有文件，行为不变）。
  assert.equal(await f_attr(commits.nth(0), 'data-open'), 'true', '第一笔默认展开');
  assert.equal(await tests.left.locator('[data-split-file].active').count(), 1, '第一笔的首个文件应默认选中');
  await f_click(tests.dialog.getByRole('button', { name: '关闭' }));

  // 预期 4：配置弹层只列有配置文件的第二笔。
  const config = await f_openTips(f, '配置变更');
  const configCommits = config.left.locator('[data-split-commit]');
  assert.deepEqual(await configCommits.evaluateAll(els => els.map(el => el.dataset.splitCommit)), [middle], '配置弹层左栏应只列有配置文件的第二笔');
  assert.equal(await config.left.locator('.case-tips-empty').count(), 0, '配置弹层里也不应有「无变更」的空提交容器');
  assert.equal(await f_attr(configCommits.nth(0), 'data-open'), 'true', '唯一一笔默认展开');
  await f_click(config.dialog.getByRole('button', { name: '关闭' }));

  // 预期 5：摘要行计数保持逐笔文件口径，不因过滤提交容器而变化。
  assert.match(await f_text(f_row(f, '测试用例变更')), /新增 1 · 修改 1 · 删除 0/, '测试行摘要计数应不变（新增与修改各一）');
  assert.match(await f_text(f_row(f, '配置变更')), /新增 0 · 修改 1 · 删除 0/, '配置行摘要计数应不变（修改一）');
});

/** 场景：测试分类弹层列出两笔提交、配置分类弹层只有一笔，核对排序方向标注的出现条件与位置。
 * 输入：同 SC-BUG-32-01 的三笔关联提交；【界面】打开「测试用例变更」与「配置变更」的「详情」。
 * 预期：测试弹层左栏第一个提交容器之前显示「按提交时间从旧到新排列」，且提交仍按从旧到新排列；
 * 配置弹层只有一笔提交，不显示该标注。
 * 单号：BUG-20261202-032。 */
test('SC-BUG-32-02 超过一笔提交时标明排序方向', async function testPerCommitPopupShowsSortDirection(t) {
  // 输入：与 SC-BUG-32-01 相同的三笔关联提交。
  const f = await f_claim(t);
  const { first, middle, last } = await f_threeCommits(f);
  await f_review(f);

  // 预期 1：测试弹层（两笔提交）显示排序方向标注，且位于左栏第一个提交容器之前。
  const tests = await f_openTips(f, '测试用例变更');
  const note = tests.left.getByText(f_ORDER_LABEL);
  assert.equal(await note.count(), 1, `左栏应显示排序方向标注「${f_ORDER_LABEL}」`);
  const positions = await tests.left.evaluate((el, labelText) => ({
    label: el.innerHTML.indexOf(labelText),
    firstCommit: el.innerHTML.indexOf('data-split-commit'),
  }), f_ORDER_LABEL);
  assert.ok(positions.label >= 0 && positions.label < positions.firstCommit, `排序标注应位于左栏第一个提交容器之前，实际位置：${JSON.stringify(positions)}`);

  // 预期 2：标注只说明方向，提交顺序保持从旧到新（第一笔最早、第三笔最新）。
  const commits = tests.left.locator('[data-split-commit]');
  assert.deepEqual(await commits.evaluateAll(els => els.map(el => el.dataset.splitCommit)), [first, last], '标注不得改变排序：提交仍按从旧到新排列');
  await f_click(tests.dialog.getByRole('button', { name: '关闭' }));

  // 预期 3：配置弹层只有一笔提交，不显示方向标注。
  const config = await f_openTips(f, '配置变更');
  assert.equal(await config.left.locator('[data-split-commit]').count(), 1, '配置弹层只有第二笔提交');
  assert.equal(await config.left.getByText(f_ORDER_LABEL).count(), 0, '只有一笔提交时不应显示排序标注');
  await f_click(config.dialog.getByRole('button', { name: '关闭' }));
  assert.equal(await f.page.locator('.case-tips-overlay').count(), 0, '关闭后弹层应移除');
});
