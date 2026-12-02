// BUG-20261201-005 回归：代码检视页四行摘要与「详情」弹层全部读逐笔数据，弹层左栏按提交时间线组织。
// 真实页面黑盒：虚拟 Agent 执行真实 CLI 认领与上报，开发改动在真实内存 Git 里逐笔提交，再从条目
// 详情点「代码检视」。只在覆盖率 Node 命令边界供应 TAP，不替换报告生成业务。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test'; // 仅用于等待就绪信号，决定性断言一律 node:assert
import fs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_boardData, i_clipboard, i_item, i_itemDirectory, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_drawerTab, i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_ANALYSIS_TEST = 'scripts/tests/analysis.test.mjs';
const f_ANALYSIS_SOURCE = 'import { test } from "node:test";\nimport assert from "node:assert/strict";\ntest("分析用例甲", function caseAlpha() { assert.equal(1, 1); });\ntest("分析用例乙", function caseBeta() { assert.equal(2, 2); });\n';
const f_DEV_TEST = 'scripts/tests/dev-added.test.mjs';
const f_DEV_FIRST = 'import { test } from "node:test";\nimport assert from "node:assert/strict";\ntest("开发新增用例", function devCase() { assert.equal(1, 1); });\n';
const f_DEV_SECOND = 'import { test } from "node:test";\nimport assert from "node:assert/strict";\ntest("开发新增用例", function devCase() { assert.equal(2, 2); });\ntest("开发补充用例", function devExtra() { assert.equal(3, 3); });\n';
const f_DEV_LIB = 'scripts/lib/dev-new.mjs';
const f_DEV_LIB_SOURCE = 'export function devFirst() { return 1; }\nexport function devSecond() { return 2; }\n';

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
  await agent.call(['claim', a.id, '--by', 'test-per-commit']);
  const worktree = (await agent.json(['show', a.id])).worktree;
  assert.equal(typeof worktree?.path, 'string', '认领后 atb show --json 应给出工作区路径');
  fs.writeFileSync(`${worktree.path}/production.mjs`, 'export const value = 2;\n');
  await agent.call(['report', a.id, '--summary', '测试逐笔检视的开发输入', '--by', 'test-per-commit']);
  return { ...f, a, itemReadme: `${i_itemDirectory(a).slice(i_PROJECT_ROOT.length + 1)}/README.md` };
}

// 私有：上报后的后续提交进入主仓关联提交；从页面生成代码检视并等待报告区出现。
async function f_review(f) {
  await i_lane(f, 'confirming');
  await i_openItem(f, f.a.id);
  await f.page.locator('#drawer [data-report-gen]').click();
  await expect(f.page.locator("#drawer [data-report-gen]"), "生成结束后基本信息按钮应恢复可用").toBeEnabled({ timeout: 30000 });
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示；修复前生成会切到该页签，这里回到基本信息再读摘要区
  if (!(await f.page.locator(i_drawerTab("info")).getAttribute("class")).includes("active")) await f.page.locator(i_drawerTab("info")).click();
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

// 私有：等待元素出现后读取可见文字（就绪信号用 Playwright expect，断言交回调用处）。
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

/** 场景：开发先新增一个测试文件、再把它删除，聚合的测试变更因此为空，逐笔数据里却有两笔。
 * 输入：【文件】分析阶段 2 个登记用例；【Git】上报后主仓先新增 dev-added.test.mjs 并提交，再删除并提交，第三笔提交的文件清单读取失败；【界面】待确认泳道打开条目，点「代码检视」。
 * 预期：测试用例变更行显示逐笔的 新增 1 · 修改 0 · 删除 1 并带「详情」；弹层左栏按从旧到新列出两笔可读提交，能选到该文件并看到这一笔的行级差异；
 * 用例总数与 AI 开发后变更计数保持登记口径；读不到的提交在摘要行下方标明且不进左栏；没有文件的分类仍有「详情」并显示「本分类无变更」
 *（BUG-20261202-005 修订：文案由「无变更」改为「本分类无变更」）。
 * 单号：BUG-20261201-005。 */
test('SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情', async function testTestsRowReadsPerCommit(t) {
  // 输入：真实认领与上报后，在主仓逐笔提交；第三笔注入文件清单读取失败。
  const f = await f_claim(t);
  const first = f_commit(f, `test: 开发新增临时用例 ${f.a.id}`, { [f_DEV_TEST]: f_DEV_FIRST });
  const second = f_commit(f, `test: 撤回临时用例 ${f.a.id}`, { [f_DEV_TEST]: null });
  const third = f_commit(f, `test: 读不到的一笔 ${f.a.id}`, { 'scripts/tests/unread.test.mjs': 'export const sample = 1;\n' });
  const command = mgr.command('git');
  command.t_onRun(call => {
    if (call.argv[0] === 'diff-tree' && call.argv.some(arg => arg.startsWith(third))) {
      return { status: 128, stdout: '', stderr: 'fatal: unable to read tree' };
    }
    return undefined;
  });
  t.after(() => command.t_onRun(null));
  await f_review(f);

  // 预期 1（输入事实）：聚合的测试变更为空，逐笔数据保留两笔测试提交，第三笔读不到。
  const payload = f_payload(f);
  assert.equal(payload.testBaseline.state, 'ok', '开发基线应可用（修复前页面因此走聚合口径）');
  assert.deepEqual(payload.tests, [], '相对开发开始的净测试变更应为空');
  assert.deepEqual(payload.timeline.filter(entry => entry.tests.length).map(entry => entry.short), [first, second], '逐笔数据应保留新增与撤回两笔测试提交');
  assert.deepEqual(payload.unreadable.map(entry => entry.short), [third], '第三笔应如实标为读不到');

  // 预期 2：测试用例变更行按逐笔数据显示（每笔提交里每个文件各算一次），并带「详情」按钮。
  const testsRow = f_row(f, '测试用例变更');
  await testsRow.waitFor();
  const testsRowText = await testsRow.innerText();
  assert.match(testsRowText, /新增 1 · 修改 0 · 删除 1/, `测试用例变更行应按逐笔显示新增与撤回各一个文件，实际：${testsRowText}`);
  assert.equal(await testsRow.locator('[data-summary-tips]').count(), 1, '聚合为空时也应有「详情」按钮');

  // 预期 3：弹层左栏按从旧到新列出两笔可读提交，默认只展开第一笔；读不到的第三笔不进左栏。
  const { left, right } = await f_openTips(f, '测试用例变更');
  const commits = left.locator('[data-split-commit]');
  assert.deepEqual(await commits.evaluateAll(els => els.map(el => el.dataset.splitCommit)), [first, second], '左栏应按从旧到新列出两笔可读提交');
  assert.equal(await f_attr(commits.nth(0), 'data-open'), 'true', '第一笔默认展开');
  assert.equal(await f_attr(commits.nth(1), 'data-open'), 'false', '第二笔默认收起');
  assert.equal(await left.locator(`[data-split-commit="${third}"]`).count(), 0, '读不到的提交不进左栏');

  // 预期 4：第一笔下的文件带「新增」标记，点选后右栏显示这一笔的行级差异与提交编号。
  const addedFile = left.locator(`[data-split-commit="${first}"] [data-split-file="${f_DEV_TEST}"]`);
  assert.equal(await f_attr(addedFile, 'data-split-status'), 'A', '第一笔的测试文件应标为新增');
  assert.match(await f_text(addedFile), /新增/, '状态标记文字应为新增');
  await f_click(addedFile);
  assert.match(await f_attr(commits.nth(0), 'class'), /active/, '选中的提交应高亮');
  const rightFirst = await f_text(right);
  assert.ok(rightFirst.includes(f_DEV_TEST) && rightFirst.includes(first), `右栏应显示这一笔的测试文件路径与提交编号，实际：${rightFirst}`);
  assert.match(await f_text(right.locator('.dv-line.add')), /test\("开发新增用例"/, '新增文件的行级差异应为加行');
  assert.equal(await right.locator('.dv-line.del').count(), 0, '新增文件不应有减行');
  assert.equal(await left.locator('[data-split-file].active').count(), 1, '同一时间只有一个文件处于选中态');

  // 预期 4b：测试行右栏保留两个分框（人工确认，EXPECT-01-3）——用例明细按这一笔计算，代码框标题为「相对上一笔」。
  const regionsFirst = right.getByRole('region');
  assert.deepEqual(await regionsFirst.evaluateAll(els => els.map(el => el.getAttribute('aria-label'))), ['用例明细', '代码变更（相对上一笔）'], `右栏应先「用例明细」后「代码变更（相对上一笔）」，实际：${rightFirst}`);
  assert.match(await f_text(regionsFirst.nth(0)), /新增：开发新增用例/, '第一笔的用例明细应列出这一笔新增的用例');
  assert.doesNotMatch(await f_text(regionsFirst.nth(0)), /const |test\(/, '用例明细框不能混入代码正文');
  assert.match(await f_text(regionsFirst.nth(1)), /test\("开发新增用例"/, '代码变更框应只放这一笔的逐行差异');
  assert.doesNotMatch(await f_text(regionsFirst.nth(1)), /新增：开发新增用例/, '代码变更框不能混入用例名单');

  // 预期 5：展开第二笔，文件标为「删除」，右栏切为这一笔的差异。
  await f_click(left.locator(`[data-split-commit="${second}"] [data-split-commit-toggle]`));
  const removedFile = left.locator(`[data-split-commit="${second}"] [data-split-file="${f_DEV_TEST}"]`);
  assert.equal(await f_attr(removedFile, 'data-split-status'), 'D', '第二笔的测试文件应标为删除');
  await f_click(removedFile);
  assert.match(await f_attr(commits.nth(1), 'class'), /active/, '切换后选中的提交改为第二笔');
  assert.doesNotMatch(await f_attr(commits.nth(0), 'class'), /active/, '第一笔不再高亮');
  const rightSecond = await f_text(right);
  assert.ok(rightSecond.includes(second), `右栏应切到第二笔的提交编号，实际：${rightSecond}`);
  assert.match(await f_text(right.locator('.dv-line.del')), /test\("开发新增用例"/, '撤回的文件应显示被删代码行');
  // 预期 5b：切到第二笔后两个分框都以第二笔为准——用例明细变为这一笔删除的用例，不残留第一笔的内容。
  const regionsSecond = right.getByRole('region');
  assert.match(await f_text(regionsSecond.nth(0)), /删除：开发新增用例/, '第二笔的用例明细应列出这一笔删除的用例');
  assert.doesNotMatch(await f_text(regionsSecond.nth(0)), /新增：开发新增用例/, '切到第二笔后不应残留第一笔的用例明细');
  assert.equal(await right.locator('[data-split-copy]').count(), 1, '右栏保留复制按钮');
  await f_click(f.page.getByRole('dialog').getByRole('button', { name: '关闭' }));
  assert.equal(await f.page.locator('.case-tips-overlay').count(), 0, '关闭后弹层应移除');

  // 预期 6：用例总数与 AI 开发后变更计数保持登记口径，不随改读逐笔变化。
  const rowAfter = await testsRow.innerText();
  assert.match(rowAfter, /用例总数 2/, '用例总数应按登记口径显示 2');
  assert.match(rowAfter, /AI 开发后变更：新增 0 · 修改 0 · 删除 0/, 'AI 开发后变更仍按开发开始基线显示三个 0，不被逐笔文件数替代');

  // 预期 7：读不到的提交在摘要行下方如实标明。
  assert.match(await f_text(f.page.locator('#reportSummary [data-summary-block="changes"]')), new RegExp(`无法读取 ${third}`), '摘要行下方应标明读不到的提交');

  // 预期 8：没有文件的分类仍保留「详情」，点开显示「本分类无变更」（BUG-20261202-005）。
  for (const [category, label] of [['配置变更', /新增 0 · 修改 0 · 删除 0/], ['需求说明文档变更', /无变更/]]) {
    const row = f_row(f, category);
    assert.match(await f_text(row), label, `${category}行计数应为空`);
    assert.equal(await row.locator('[data-summary-tips]').count(), 1, `${category}行应保留「详情」按钮`);
    const empty = await f_openTips(f, category);
    assert.match(await f_text(empty.left), /本分类无变更/, `${category}弹层应显示「本分类无变更」`);
    assert.equal(await empty.left.locator('[data-split-file]').count(), 0, `${category}弹层不应有文件行`);
    await f_click(f.page.getByRole('dialog').getByRole('button', { name: '关闭' }));
  }
  assert.equal(fs.readFileSync(`${i_PROJECT_ROOT}/${f_ANALYSIS_TEST}`, 'utf8'), f_ANALYSIS_SOURCE, '检视不得改动测试文件');
});

/** 场景：一笔提交同时改配置、公开接口、条目 README 并新增测试文件，随后第二笔只改测试文件。
 * 输入：【文件】eslint.config.mjs 改写、新增 dev-new.mjs（两个导出）、条目 README 改写、新增 dev-added.test.mjs；【Git】第二笔修改 dev-added.test.mjs；【界面】点「代码检视」并逐个打开四类「详情」。
 * 预期：四行摘要的新增 / 修改 / 删除都等于各自弹层文件行按状态分组的数量；公开接口行按文件计（新增 1）而弹层文件行仍显示「新增 2」；
 * 配置与需求说明文档行按逐笔文件计数；点文件后右栏头部带该笔提交编号，复制结果带分类名、文件路径与提交编号。
 * 单号：BUG-20261201-005。 */
test('SC-BUG-05-02 四行摘要与各自弹层同源且公开接口按文件计数', async function testSummaryRowsFollowPerCommitFiles(t) {
  // 输入：上报后的两笔关联提交，第一笔跨四类文件。
  const f = await f_claim(t);
  const readmeBefore = fs.readFileSync(`${i_PROJECT_ROOT}/${f.itemReadme}`, 'utf8');
  const first = f_commit(f, `feat: 四类文件同改 ${f.a.id}`, {
    'eslint.config.mjs': 'export default [{ rules: { eqeqeq: "error" } }];\n',
    [f_DEV_LIB]: f_DEV_LIB_SOURCE,
    [f.itemReadme]: `${readmeBefore}\n## 开发补充\n这一段是开发时补的说明。\n`,
    [f_DEV_TEST]: f_DEV_FIRST,
  });
  const second = f_commit(f, `test: 调整开发新增用例 ${f.a.id}`, { [f_DEV_TEST]: f_DEV_SECOND });
  await f_review(f);

  // 预期 1：四行摘要的数字（每笔提交里每个文件各算一次）。
  await f_row(f, '配置变更').waitFor();
  assert.match(await f_text(f_row(f, '配置变更')), /新增 0 · 修改 1 · 删除 0/, '配置行按逐笔文件计数');
  assert.match(await f_text(f_row(f, '公开接口变更')), /新增 1 · 修改 0 · 删除 0/, '公开接口行应按文件计数，不再按接口数');
  assert.match(await f_text(f_row(f, '需求说明文档变更')), /新增 0 · 修改 1 · 删除 0/, '需求说明文档行按逐笔文件计数');
  assert.match(await f_text(f_row(f, '测试用例变更')), /新增 1 · 修改 1 · 删除 0/, '测试用例行按逐笔文件计数（新增一次、修改一次）');

  // 预期 2：公开接口弹层——文件行仍显示接口数，状态标记为新增，右栏列两个新导出。
  const api = await f_openTips(f, '公开接口变更');
  const apiFile = api.left.locator(`[data-split-file="${f_DEV_LIB}"]`);
  assert.equal(await api.left.locator('[data-split-file]').count(), 1, '摘要行「新增 1」应等于弹层文件行数');
  assert.equal(await f_attr(apiFile, 'data-split-status'), 'A', '接口文件行应标为新增');
  assert.match(await f_text(apiFile), /新增 2/, '文件行应显示这一笔新增的接口数');
  await f_click(apiFile);
  const apiRight = await f_text(api.right);
  assert.ok(apiRight.includes('devFirst') && apiRight.includes('devSecond'), `右栏应列出两个新导出，实际：${apiRight}`);
  assert.ok(apiRight.includes(first), `右栏头部应带提交编号 ${first}，实际：${apiRight}`);
  await f_click(f.page.getByRole('dialog').getByRole('button', { name: '关闭' }));

  // 预期 3：配置弹层——只列出有配置文件的第一笔；第二笔在该分类下没有文件，不列出
  //（BUG-20261202-005 修订：原为两笔都列出、第二笔展开显示「无变更」）。
  const config = await f_openTips(f, '配置变更');
  assert.equal(await config.left.locator('[data-split-file][data-split-status="M"]').count(), 1, '配置弹层应有一个修改文件行');
  const configFile = config.left.locator(`[data-split-commit="${first}"] [data-split-file="eslint.config.mjs"]`);
  await configFile.waitFor();
  assert.deepEqual(
    await config.left.locator('[data-split-commit]').evaluateAll(els => els.map(el => el.dataset.splitCommit)),
    [first],
    '配置弹层左栏应只列出有配置文件的提交',
  );
  assert.equal(await config.left.locator(`[data-split-commit="${second}"]`).count(), 0, '没有配置文件的提交不应列出');
  // 配置弹层是全屏遮罩，不关闭会挡住背后摘要行的点击（BUG-20261201-005 开发交回修订：补关闭步骤）。
  await f_click(f.page.getByRole('dialog').getByRole('button', { name: '关闭' }));

  // 预期 4：需求说明文档弹层——README 归第一笔，右栏显示新增段落。
  const docs = await f_openTips(f, '需求说明文档变更');
  assert.equal(await docs.left.locator('[data-split-file][data-split-status="M"]').count(), 1, '文档弹层应有一个修改文件行');
  // data-split-file 按约定存完整路径（同预期 2 的定位口径），不存文件名。
  await f_click(docs.left.locator(`[data-split-commit="${first}"] [data-split-file="${f.itemReadme}"]`));
  assert.match(await f_text(docs.right.locator('.dv-line.add')), /这一段是开发时补的说明。/, '右栏应显示 README 新增段落');
  const docsRight = await f_text(docs.right);
  assert.ok(docsRight.includes(first), `右栏头部应带提交编号 ${first}，实际：${docsRight}`);
  await f_click(f.page.getByRole('dialog').getByRole('button', { name: '关闭' }));

  // 预期 5：测试弹层——复制结果带分类名、文件路径与提交编号（右栏口径不变）。
  const tests = await f_openTips(f, '测试用例变更');
  await f_click(tests.left.locator(`[data-split-commit="${second}"] [data-split-commit-toggle]`));
  await f_click(tests.left.locator(`[data-split-commit="${second}"] [data-split-file="${f_DEV_TEST}"]`));
  await f.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await f_click(tests.right.locator('[data-split-copy]'));
  await expect.poll(() => i_clipboard(f), { message: '复制异步完成后应取得所选测试文件的文本' }).toContain(f_DEV_TEST);
  const copied = await i_clipboard(f);
  assert.match(copied, /【测试用例变更】scripts\/tests\/dev-added\.test\.mjs/, '复制结果应带分类名与文件路径');
  assert.ok(copied.includes(second), `复制结果应带这一笔提交编号 ${second}，实际：${copied}`);
  assert.ok(!copied.includes(first), `复制结果不应混入别的提交编号 ${first}，实际：${copied}`);
  await f_click(f.page.getByRole('dialog').getByRole('button', { name: '关闭' }));
  assert.equal(await f.page.locator('.case-tips-overlay').count(), 0, '关闭后弹层应移除');
});

/** 场景：同一分类跨三笔提交，其中只有两笔有文件。
 * 输入：【Git】第一笔新增 dev-added.test.mjs，第二笔只改 eslint.config.mjs，第三笔修改 dev-added.test.mjs；【界面】打开测试用例变更「详情」。
 * 预期：左栏从旧到新列出有测试文件的两笔提交，短编号与主题齐全；只改配置的第二笔不列出
 *（BUG-20261202-005 修订：原为三笔全部列出、第二笔展开显示「无变更」）；默认展开并选中第一笔，右栏显示它的第一个文件；
 * 文件行按状态分组的数量等于摘要行数字；再点第一笔的切换按钮可收起。
 * 单号：BUG-20261201-005。 */
test('SC-BUG-05-03 左栏按提交时间线列出有文件的提交', async function testTimelineLeftPanel(t) {
  // 输入：三笔关联提交，中间一笔与测试无关。
  const f = await f_claim(t);
  const first = f_commit(f, `test: 新增开发用例 ${f.a.id}`, { [f_DEV_TEST]: f_DEV_FIRST });
  const middle = f_commit(f, `doc: 调整 lint 配置 ${f.a.id}`, { 'eslint.config.mjs': 'export default [{ rules: { eqeqeq: "error" } }];\n' });
  const last = f_commit(f, `test: 修改开发用例 ${f.a.id}`, { [f_DEV_TEST]: f_DEV_SECOND });
  await f_review(f);

  // 预期 1：有测试文件的两笔提交从旧到新排列，每笔都带短编号与主题；只改配置的一笔不列出。
  const { left, right } = await f_openTips(f, '测试用例变更');
  const commits = left.locator('[data-split-commit]');
  assert.deepEqual(await commits.evaluateAll(els => els.map(el => el.dataset.splitCommit)), [first, last], '左栏应按从旧到新只列出有测试文件的两笔提交');
  assert.match(await f_text(commits.nth(0)), /新增开发用例/, '第一笔应显示提交主题');
  assert.match(await f_text(commits.nth(1)), /修改开发用例/, '第二笔应显示提交主题');
  assert.equal(await left.locator(`[data-split-commit="${middle}"]`).count(), 0, '只改配置的提交不应出现在测试弹层');

  // 预期 2：默认展开并选中第一笔有文件的提交，右栏显示它的第一个文件。
  assert.equal(await f_attr(commits.nth(0), 'data-open'), 'true', '第一笔默认展开');
  assert.match(await f_attr(commits.nth(0), 'class'), /active/, '第一笔默认选中');
  assert.equal(await f_attr(commits.nth(1), 'data-open'), 'false', '第二笔默认收起');
  const rightFirst = await f_text(right);
  assert.ok(rightFirst.includes(f_DEV_TEST) && rightFirst.includes(first), `右栏默认显示第一笔的测试文件与提交编号，实际：${rightFirst}`);

  // 预期 3：再点第一笔的切换按钮可收起。
  await f_click(commits.nth(0).locator('[data-split-commit-toggle]'));
  assert.equal(await f_attr(commits.nth(0), 'data-open'), 'false', '再点切换按钮应收起');

  // 预期 4：文件行按状态分组的数量等于摘要行数字（新增 1 · 修改 1 · 删除 0）。
  assert.match(await f_text(f_row(f, '测试用例变更')), /新增 1 · 修改 1 · 删除 0/, '摘要行应按逐笔显示新增一次、修改一次');
  assert.deepEqual(
    await left.locator('[data-split-file]').evaluateAll(els => els.map(el => el.dataset.splitStatus).sort()),
    ['A', 'M'],
    '弹层文件行的状态标记应为新增一个、修改一个',
  );
});
