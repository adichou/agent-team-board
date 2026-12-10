// BUG-20261202-005 回归：代码变更详情弹层放宽并只列出有实际变更的提交；详情页去掉「代码检视」页签，
// 摘要区只在已有报告时显示。真实页面黑盒：虚拟 Agent 执行真实 CLI 认领与上报，开发改动在真实内存
// Git 里逐笔提交，再从条目详情生成代码检视。只在覆盖率 Node 命令边界供应 TAP，不替换报告生成业务。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test'; // 仅用于等待就绪信号，决定性断言一律 node:assert
import fs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_boardData, i_item, i_itemDirectory, i_openBoard, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_drawerTab, i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_ANALYSIS_TEST = 'scripts/tests/analysis.test.mjs';
const f_ANALYSIS_SOURCE = 'import { test } from "node:test";\nimport assert from "node:assert/strict";\ntest("分析用例甲", function caseAlpha() { assert.equal(1, 1); });\ntest("分析用例乙", function caseBeta() { assert.equal(2, 2); });\n';
const f_DEV_TEST = 'scripts/tests/dev-added.test.mjs';
const f_DEV_FIRST = 'import { test } from "node:test";\nimport assert from "node:assert/strict";\ntest("开发新增用例", function devCase() { assert.equal(1, 1); });\n';
const f_DEV_LIB = 'scripts/lib/dev-new.mjs';
const f_DEV_LIB_SOURCE = 'export function devFirst() { return 1; }\nexport function devSecond() { return 2; }\n';
const f_ENTRY = 'bin/fixture.mjs';
const f_ENTRY_SOURCE = 'export function cliMain() { return 1; }\n';
const f_PRODUCTION = 'production.mjs';
const f_PRODUCTION_SOURCE = 'export const value = 1;\n';
const f_SUMMARY = '#reportSummary';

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
    volume.mkdirSync(`${i_PROJECT_ROOT}/bin`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module', bin: { 'fixture-cli': f_ENTRY } }));
    volume.writeFileSync(`${i_PROJECT_ROOT}/${f_ENTRY}`, f_ENTRY_SOURCE);
    volume.writeFileSync(`${i_PROJECT_ROOT}/eslint.config.mjs`, 'export default [];\n');
    volume.writeFileSync(`${i_PROJECT_ROOT}/${f_PRODUCTION}`, f_PRODUCTION_SOURCE);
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
  await agent.call(['claim', a.id, '--by', 'test-dev-changes-tips']);
  const worktree = (await agent.json(['show', a.id])).worktree;
  assert.equal(typeof worktree?.path, 'string', '认领后 atb show --json 应给出工作区路径');
  fs.writeFileSync(`${worktree.path}/${f_PRODUCTION}`, 'export const value = 2;\n');
  await agent.call(['report', a.id, '--summary', '弹层布局与提交清单的开发输入', '--by', 'test-dev-changes-tips']);
  const itemRel = i_itemDirectory(a).slice(i_PROJECT_ROOT.length + 1);
  return { ...f, a, itemRel, casesDoc: `${itemRel}/test-cases.md` };
}

// 私有：读落盘报告的界面数据围栏，用于确认输入事实（不预置结果）。
function f_payload(f) {
  const content = f.environment.fs.readTextFile(`${i_itemDirectory(f.a)}/dev-changes.md`);
  return JSON.parse(/```dev-changes-json\s*\n([\s\S]*?)```/.exec(content)[1]);
}

// 私有：待确认泳道打开条目并点基本信息「代码检视」，等生成结束（按钮恢复可用）。
async function f_generate(f) {
  await i_lane(f, 'confirming');
  await i_openItem(f, f.a.id);
  const button = f.page.locator('#drawer [data-report-gen]');
  await button.click();
  await expect(button, '生成结束后基本信息按钮应恢复可用').toBeEnabled({ timeout: 30_000 });
  await f.page.locator(`${f_SUMMARY} .report-list`).waitFor({ state: 'attached', timeout: 15_000 });
}

// 私有：回到基本信息页签。修复后生成不再离开基本信息，这里只在仍停在别的页签时才点一下。
async function f_backToInfo(f) {
  const info = f.page.locator(i_drawerTab('info'));
  if (!(await info.getAttribute('class')).includes('active')) await info.click();
  await expect(f.page.locator(`${f_SUMMARY} .report-row`).first(), '基本信息摘要区应可见').toBeVisible({ timeout: 15_000 });
}

// 私有：从摘要行打开弹层，返回弹层与左右两栏定位器。
async function f_openTips(f, category) {
  await f.page.locator(`${f_SUMMARY} .report-row`).filter({ hasText: category }).locator('[data-summary-tips]').click();
  const dialog = f.page.getByRole('dialog');
  await dialog.locator('.case-tips-split-left').waitFor();
  return { dialog, left: dialog.locator('.case-tips-split-left'), right: dialog.locator('.case-tips-split-right') };
}

// 私有：按摘要行序号打开弹层（界面切换语言后行标签会变，用序号定位），返回弹层与左栏。
async function f_openTipsAt(f, index) {
  await f.page.locator(`${f_SUMMARY} [data-summary-tips="${index}"]`).click();
  const dialog = f.page.getByRole('dialog');
  await dialog.locator('.case-tips-split-left').waitFor();
  return { dialog, left: dialog.locator('.case-tips-split-left') };
}

// 私有：关闭弹层（关闭按钮为 icon-btn ✕，aria-label 随界面语言翻译层变化，按类名定位不依赖语言）。
async function f_closeTips(f) {
  await f.page.locator('.case-tips-overlay .icon-btn.close').click();
  assert.equal(await f.page.locator('.case-tips-overlay').count(), 0, '关闭后弹层应移除');
}

// 私有：左栏列出的提交短编号。
function f_listedCommits(left) {
  return left.locator('[data-split-commit]').evaluateAll(els => els.map(el => el.dataset.splitCommit));
}

// 私有：等待元素出现后读取可见文字。
async function f_text(locator) {
  await locator.first().waitFor();
  return (await locator.allTextContents()).join('\n');
}

// 私有：文件行的几何信息——文件名、状态标记、两个计数组各自的位置与占用行数。
function f_fileGeometry(file) {
  return file.evaluate(el => {
    const rect = node => { const r = node.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height }; };
    const lineCount = node => { const range = document.createRange(); range.selectNodeContents(node); return new Set([...range.getClientRects()].map(x => Math.round(x.top))).size; };
    const name = el.querySelector('.case-tips-file-name');
    const status = el.querySelector('.case-tips-count');
    const groups = [...el.querySelectorAll('.case-tips-cchg, .case-tips-lchg')];
    return {
      name: name ? rect(name) : null,
      status: status ? rect(status) : null,
      groups: groups.map(group => ({ lines: lineCount(group), ...rect(group) })),
    };
  });
}

// 私有：弹层相对视口的位置与计算样式。
function f_dialogBox(dialog) {
  return dialog.evaluate(el => {
    const r = el.getBoundingClientRect();
    return { maxWidth: getComputedStyle(el).maxWidth, top: r.top, bottom: r.bottom, left: r.left, right: r.right, vh: window.innerHeight, vw: window.innerWidth };
  });
}

// 私有：摘要区当前是否对用户可见（不存在或被隐藏都算不可见）。
function f_summaryVisible(f) {
  return f.page.locator(f_SUMMARY).evaluate(el => !el || el.getClientRects().length > 0);
}

/** 场景：带一笔测试提交的条目打开「测试用例变更」详情弹层。
 * 输入：【Git】上报后主仓新增一个测试文件；【界面】待确认泳道打开条目生成代码检视，点测试用例变更「详情」。
 * 预期：弹层最大宽度 1188 像素、高度约为视口的 79%，四边都在视口内。
 * 单号：BUG-20261202-005。 */
test('SC-BUG-005-01 弹层最大宽度 1188 像素高度约 79vh 且不超出视口', async function testDialogSize(t) {
  // 输入：一笔测试提交后生成代码检视并打开测试用例变更弹层。
  const f = await f_claim(t);
  f_commit(f, `test: 新增开发用例 ${f.a.id}`, { [f_DEV_TEST]: f_DEV_FIRST });
  await f_generate(f);
  await f_backToInfo(f);
  const { dialog } = await f_openTips(f, '测试用例变更');

  // 预期 1：最大宽度 1188px。
  const box = await f_dialogBox(dialog);
  assert.equal(box.maxWidth, '1188px', `弹层最大宽度应为 1188px，实际 ${box.maxWidth}`);

  // 预期 2：高度约为视口的 79%。
  const height = box.bottom - box.top;
  assert.ok(Math.abs(height - 0.79 * box.vh) <= 1, `弹层高度应约为视口的 79%（${(0.79 * box.vh).toFixed(1)}px），实际 ${height.toFixed(1)}px`);

  // 预期 3：四边不超出视口。
  assert.ok(box.top >= 0 && box.bottom <= box.vh, `弹层上下应在视口内，实际 ${box.top.toFixed(1)}～${box.bottom.toFixed(1)}（视口高 ${box.vh}）`);
  assert.ok(box.left >= 0 && box.right <= box.vw, `弹层左右应在视口内，实际 ${box.left.toFixed(1)}～${box.right.toFixed(1)}（视口宽 ${box.vw}）`);
});

/** 场景：宽屏下查看测试文件行。
 * 输入：【界面】1440 宽视口打开测试用例变更弹层，读文件行的几何位置。
 * 预期：左栏约占两栏总宽的 40%；文件行第一行是文件名与右侧状态标记，第二行是用例计数与行计数，每个计数组各占一行不拆开。
 * 单号：BUG-20261202-005。 */
test('SC-BUG-005-02 宽屏左栏约四成且文件行分两行显示', async function testWideLayoutFileRows(t) {
  // 输入：宽屏视口下打开弹层。
  const f = await f_claim(t);
  f_commit(f, `test: 新增开发用例 ${f.a.id}`, { [f_DEV_TEST]: f_DEV_FIRST });
  await f_generate(f);
  await f_backToInfo(f);
  const { left, right } = await f_openTips(f, '测试用例变更');

  // 预期 1：左栏约占两栏总宽的 40%。
  const leftWidth = await left.evaluate(el => el.getBoundingClientRect().width);
  const rightWidth = await right.evaluate(el => el.getBoundingClientRect().width);
  const ratio = leftWidth / (leftWidth + rightWidth);
  assert.ok(Math.abs(ratio - 0.4) <= 0.015, `宽屏左栏应约占两栏总宽的 40%，实际 ${(ratio * 100).toFixed(1)}%`);

  // 预期 2：文件名与状态标记在第一行，状态在文件名右侧。
  const file = left.locator(`[data-split-file="${f_DEV_TEST}"]`);
  await file.waitFor();
  const geo = await f_fileGeometry(file);
  assert.ok(geo.name, '文件行应有可定位的文件名元素');
  assert.ok(geo.status, '文件行应有状态标记');
  assert.ok(Math.abs(geo.status.top - geo.name.top) <= 2, `状态标记应与文件名在同一行，实际文件名 top ${geo.name.top.toFixed(1)}、状态 top ${geo.status.top.toFixed(1)}`);
  assert.ok(geo.status.left >= geo.name.right - 1, `状态标记应在文件名右侧，实际文件名右缘 ${geo.name.right.toFixed(1)}、状态左缘 ${geo.status.left.toFixed(1)}`);

  // 预期 3：用例计数与行计数在文件名下方一行，各占一行不拆开。
  assert.equal(geo.groups.length, 2, '文件行应有用例计数、行计数两个计数组');
  for (const [index, group] of geo.groups.entries()) {
    assert.ok(group.top >= geo.name.bottom - 1, `第 ${index + 1} 个计数组应在文件名下方一行，实际 top ${group.top.toFixed(1)}、文件名底 ${geo.name.bottom.toFixed(1)}`);
    assert.equal(group.lines, 1, `第 ${index + 1} 个计数组应占一行、数字和单位不拆开，实际占 ${group.lines} 行`);
  }
});

/** 场景：窄屏下查看测试文件行。
 * 输入：【界面】视口调到 640×800 后打开测试用例变更弹层。
 * 预期：弹层四边都在视口内；文件名与右侧状态标记仍在第一行；两个计数组之间可以换行，但每个计数组各占一行不拆开。
 * 单号：BUG-20261202-005。 */
test('SC-BUG-005-03 窄屏计数组不拆开且弹层不超出视口', async function testNarrowLayoutKeepsCountGroups(t) {
  // 输入：宽屏生成后把视口调窄再打开弹层。
  const f = await f_claim(t);
  f_commit(f, `test: 新增开发用例 ${f.a.id}`, { [f_DEV_TEST]: f_DEV_FIRST });
  await f_generate(f);
  await f_backToInfo(f);
  await f.page.setViewportSize({ width: 640, height: 800 });
  const { dialog, left } = await f_openTips(f, '测试用例变更');

  // 预期 1：弹层不超出窄屏视口。
  const box = await f_dialogBox(dialog);
  assert.ok(box.top >= 0 && box.bottom <= box.vh, `窄屏弹层上下应在视口内，实际 ${box.top.toFixed(1)}～${box.bottom.toFixed(1)}（视口高 ${box.vh}）`);
  assert.ok(box.left >= 0 && box.right <= box.vw, `窄屏弹层左右应在视口内，实际 ${box.left.toFixed(1)}～${box.right.toFixed(1)}（视口宽 ${box.vw}）`);

  // 预期 2：文件名与状态标记仍在第一行；计数组各占一行。
  const geo = await f_fileGeometry(left.locator(`[data-split-file="${f_DEV_TEST}"]`));
  assert.ok(geo.name && geo.status, '文件行应有文件名元素与状态标记');
  assert.ok(Math.abs(geo.status.top - geo.name.top) <= 2, `窄屏状态标记应与文件名在同一行，实际文件名 top ${geo.name.top.toFixed(1)}、状态 top ${geo.status.top.toFixed(1)}`);
  assert.equal(geo.groups.length, 2, '文件行应有用例计数、行计数两个计数组');
  for (const [index, group] of geo.groups.entries()) {
    assert.equal(group.lines, 1, `窄屏第 ${index + 1} 个计数组应占一行、数字和单位不拆开，实际占 ${group.lines} 行`);
  }
});

/** 场景：三笔关联提交分别只改测试文件、只改 lint 配置、只改用例登记文档。
 * 输入：【Git】上报后主仓依次新增测试文件、改写 eslint.config.mjs、只追加 test-cases.md；【界面】生成代码检视并打开测试用例变更、配置变更、需求说明文档变更三个「详情」。
 * 预期：测试弹层只列测试提交，配置弹层只列配置提交；只改用例登记文档的提交不进任何弹层；
 * 需求说明文档分类下没有提交，左栏显示「本分类无变更」、右栏说明左侧没有变更项；英文界面显示对应译文。
 * 单号：BUG-20261202-005。 */
test('SC-BUG-005-04 弹层只列当前分类下有文件的提交', async function testTimelineListsOnlyCommitsWithFiles(t) {
  // 输入：三笔各只触达一类文件的提交。
  const f = await f_claim(t);
  const tests = f_commit(f, `test: 新增开发用例 ${f.a.id}`, { [f_DEV_TEST]: f_DEV_FIRST });
  const config = f_commit(f, `chore: 调整 lint 配置 ${f.a.id}`, { 'eslint.config.mjs': 'export default [{ rules: { eqeqeq: "error" } }];\n' });
  const casesDoc = fs.readFileSync(`${i_PROJECT_ROOT}/${f.casesDoc}`, 'utf8');
  const registration = f_commit(f, `doc: 调整用例登记 ${f.a.id}`, { [f.casesDoc]: `${casesDoc}\n补充说明：只改登记文档的一笔。\n` });
  await f_generate(f);

  // 预期 1（输入事实）：落盘报告里三笔都在逐笔清单，各自只有本类文件有用例条目。
  const payload = f_payload(f);
  const byShort = new Map(payload.timeline.map(entry => [entry.short, entry]));
  assert.deepEqual([...byShort.keys()], [tests, config, registration], '落盘逐笔清单应包含三笔提交');
  assert.equal(byShort.get(tests).tests.length, 1, '测试提交应有 1 个测试文件');
  assert.equal(byShort.get(config).config.length, 1, '配置提交应有 1 个配置文件');
  assert.equal(byShort.get(config).tests.length, 0, '配置提交不应有测试文件');
  const registrationEntry = byShort.get(registration);
  assert.equal(registrationEntry.tests.length + registrationEntry.config.length + registrationEntry.api.length + registrationEntry.docs.length, 0, '只改用例登记文档的提交在四类下都不应有文件');

  // 预期 2：测试弹层只列测试提交。
  await f_backToInfo(f);
  const testsTips = await f_openTips(f, '测试用例变更');
  assert.deepEqual(await f_listedCommits(testsTips.left), [tests], '测试弹层左栏应只列出有测试文件的提交');
  await f_closeTips(f);

  // 预期 3：配置弹层只列配置提交。
  const configTips = await f_openTips(f, '配置变更');
  assert.deepEqual(await f_listedCommits(configTips.left), [config], '配置弹层左栏应只列出有配置文件的提交');
  await f_closeTips(f);

  // 预期 4：只改用例登记文档的提交不进需求说明文档弹层；该分类没有提交时显示「本分类无变更」。
  //（右侧面板初始显示「左侧暂无变更项」是既有空态）
  const docsTips = await f_openTips(f, '需求说明文档变更');
  assert.deepEqual(await f_listedCommits(docsTips.left), [], '只改用例登记文档的提交不应出现在需求说明文档弹层');
  assert.match(await f_text(docsTips.left), /本分类无变更/, '分类下没有提交时左栏应显示「本分类无变更」');
  assert.equal(await docsTips.left.locator('[data-split-file]').count(), 0, '「本分类无变更」时不应有文件行');
  assert.match(await f_text(docsTips.right), /左侧暂无变更项/, '没有提交时右栏应说明左侧没有变更项');
  await f_closeTips(f);

  // 预期 5：英文界面下同一弹层显示对应译文。
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('html'), '切换后界面语言为英文').toHaveAttribute('lang', 'en');
  const englishTips = await f_openTipsAt(f, 3);
  assert.match(await f_text(englishTips.left), /No changes in this category/, '英文界面应显示「本分类无变更」的译文');
  await f_closeTips(f);
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('html'), '切回后界面语言为中文').toHaveAttribute('lang', 'zh-CN');
});

/** 场景：两笔关联提交分别只改非入口的生产代码、只改入口脚本正文，导出面都没变。
 * 输入：【Git】上报后主仓先新增测试文件，再给 production.mjs 加一行注释，再给 package.json bin 登记的 bin/fixture.mjs 加一行注释；
 * 【界面】生成代码检视并打开四个「详情」。
 * 预期：公开接口、配置、需求说明文档三个弹层都不列出这两笔，显示「本分类无变更」；测试弹层只列测试提交。
 * 单号：BUG-20261202-005。 */
test('SC-BUG-005-05 其它代码与导出面未变的入口脚本不进弹层', async function testOtherCodeAndUnchangedExportsStayOut(t) {
  // 输入：一笔测试提交、一笔其它代码、一笔入口脚本正文改动（导出面不变）。
  const f = await f_claim(t);
  const tests = f_commit(f, `test: 新增开发用例 ${f.a.id}`, { [f_DEV_TEST]: f_DEV_FIRST });
  const other = f_commit(f, `chore: 调整内部实现注释 ${f.a.id}`, { [f_PRODUCTION]: `${f_PRODUCTION_SOURCE}// 内部实现注释，不涉及导出\n` });
  const entry = f_commit(f, `chore: 调整入口脚本注释 ${f.a.id}`, { [f_ENTRY]: `${f_ENTRY_SOURCE}// 入口脚本注释，导出面不变\n` });
  await f_generate(f);

  // 预期 1（输入事实）：两笔都在逐笔清单，公开接口条目都为空。
  const payload = f_payload(f);
  const byShort = new Map(payload.timeline.map(entry => [entry.short, entry]));
  assert.deepEqual([byShort.get(other)?.api.length, byShort.get(entry)?.api.length], [0, 0], '其它代码与导出面未变的入口脚本都不应产生公开接口条目');

  // 预期 2：公开接口弹层不列这两笔，显示「本分类无变更」。
  await f_backToInfo(f);
  for (const category of ['公开接口变更', '配置变更', '需求说明文档变更']) {
    const tips = await f_openTips(f, category);
    assert.deepEqual(await f_listedCommits(tips.left), [], `${category}弹层不应列出其它代码与导出面未变的入口脚本提交`);
    assert.match(await f_text(tips.left), /本分类无变更/, `${category}弹层应显示「本分类无变更」`);
    await f_closeTips(f);
  }

  // 预期 3：测试弹层仍只列测试提交。
  const testsTips = await f_openTips(f, '测试用例变更');
  assert.deepEqual(await f_listedCommits(testsTips.left), [tests], '测试弹层左栏应只列出有测试文件的提交');
});

/** 场景：待测试条目从基本信息点「代码检视」生成一次，再点一次重新生成。
 * 输入：【界面】待确认泳道打开条目，点基本信息「代码检视」等生成结束；再点一次基本信息「代码检视」。
 * 预期：详情页没有「代码检视」页签；摘要区不再重复提供「代码检视」按钮（BUG-20261202-033：
 * 生成统一由基本信息按钮触发）；两次生成完成后都留在基本信息，摘要区就地显示最新报告（生成时间、关键代码变更、测试用例覆盖率）。
 * 单号：BUG-20261202-005；预期 3 修订依据：BUG-20261202-033（摘要区去重复生成按钮已确认合入）。 */
test('SC-BUG-005-06 去掉代码检视页签且生成后留在基本信息就地刷新', async function testNoReviewTabAndStayOnInfo(t) {
  // 输入：打开条目，读页签序列。
  const f = await f_claim(t);
  f_commit(f, `feat: 新增开发接口 ${f.a.id}`, { [f_DEV_LIB]: f_DEV_LIB_SOURCE });
  await i_lane(f, 'confirming');
  await i_openItem(f, f.a.id);

  // 预期 1：页签序列里没有「代码检视」。
  const tabIds = [];
  for (const b of await f.page.locator('#drawer .drawer-tab').all()) tabIds.push(await b.getAttribute('data-tab'));
  assert.ok(!tabIds.includes('coverage'), `详情页不应再有「代码检视」页签，实际页签：${tabIds.join(' → ')}`);

  // 预期 2：基本信息点「代码检视」，完成后仍在基本信息，摘要区显示最新报告。
  const infoButton = f.page.locator('#drawer [data-report-gen]');
  await infoButton.click();
  await expect(infoButton, '生成结束后基本信息按钮应恢复可用').toBeEnabled({ timeout: 30_000 });
  assert.match(await infoButton.getAttribute('class'), /(^|\s)btn(\s|$)/, '基本信息应保留「代码检视」按钮');
  assert.match(await f.page.locator(i_drawerTab('info')).getAttribute('class'), /active/, '从基本信息生成后应留在基本信息');
  await expect(f.page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).first(), '生成后摘要区应显示关键代码变更').toBeVisible({ timeout: 15_000 });
  assert.match(await f_text(f.page.locator(`${f_SUMMARY} [data-summary-meta]`)), /检视报告生成时间：/, '摘要区应显示报告生成时间');
  assert.deepEqual(
    await f.page.locator(`${f_SUMMARY} [data-summary-block]`).evaluateAll(els => els.map(el => [el.dataset.summaryBlock, el.querySelector('.block-head h1')?.textContent])),
    [['changes', '关键代码变更'], ['runs', '测试用例覆盖率']],
    '摘要区应包含关键代码变更与测试用例覆盖率两块',
  );

  // 预期 3（按 BUG-20261202-033 确认口径修订）：摘要区不再提供「代码检视」按钮——重新生成
  // 统一从基本信息按钮触发；再次生成后仍留在基本信息，摘要区就地刷新最新报告。
  assert.equal(await f.page.locator(`${f_SUMMARY} [data-summary-gen]`).count(), 0, '摘要区不得再重复提供「代码检视」按钮');
  assert.equal(await f.page.locator('#drawer [data-summary-gen]').count(), 0, '整个详情里不得再有摘要区生成按钮');
  await f.page.locator('#drawer [data-report-gen]').click();
  await expect(f.page.locator('#drawer [data-report-gen]'), '重新生成结束后基本信息按钮应恢复可用').toBeEnabled({ timeout: 30_000 });
  assert.match(await f.page.locator(i_drawerTab('info')).getAttribute('class'), /active/, '重新生成后应留在基本信息');
  await expect(f.page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).first(), '重新生成后摘要区应显示最新报告').toBeVisible({ timeout: 15_000 });
});

/** 场景：浏览快照里停留在这个条目已不存在的「代码检视」页签，刷新页面恢复详情。
 * 输入：【浏览状态】快照 drawer.tab 为 coverage；【界面】刷新恢复详情。
 * 预期：回落到基本信息，不把 coverage 显示为页签，恢复过程不写条目。
 * 单号：BUG-20261202-005。 */
test('SC-BUG-005-07 旧快照停在代码检视页签时回落基本信息', async function testStaleCoverageSnapshotFallsBackToInfo(t) {
  // 输入：写入停在 coverage 页签的快照后刷新。
  const a = i_item(1);
  const f = await i_openBoard(t, i_boardData({ items: [a] }));
  await f.page.evaluate(([root, id]) => sessionStorage.setItem(`atb.viewstate:${root}`, JSON.stringify({ v: 1, view: 'status', drawer: { id, tab: 'coverage' } })), [i_PROJECT_ROOT, a.id]);
  await f.page.reload();
  await expect(f.page.locator("#drawer"), "刷新后详情抽屉应打开").toBeVisible();

  // 预期 1：基本信息页签选中。
  assert.match(await f.page.locator(i_drawerTab('info')).getAttribute('class'), /active/, '停在已删除页签的快照应回落到基本信息');
  assert.equal(await f.page.locator(i_drawerTab('coverage')).count(), 0, '不应把已删除的 coverage 显示为页签');

  // 预期 2：恢复过程不写条目。
  assert.equal(f.requests('POST', /\/api\/item\//).length, 0, '恢复快照不得修改条目');
});

/** 场景：尚无检视报告的待测试条目，生成一次失败后重试成功，再关闭重开条目。
 * 输入：【界面】待确认泳道打开条目；点基本信息「代码检视」时公开接口返回 500；撤销故障后再点一次；关闭条目再重新打开。
 * 预期：没有报告时摘要区不显示，基本信息「代码检视」按钮可用；生成失败时提示「生成失败」、留在基本信息、摘要区仍不显示、按钮恢复；
 * 重试成功后摘要区显示报告且报告落盘；重开条目时直接显示已有报告、不重新生成。
 * 单号：BUG-20261202-005。 */
test('SC-BUG-005-08 无报告时隐藏摘要区且只点按钮才生成', async function testSummaryHiddenWithoutReport(t) {
  // 输入：打开尚无报告的条目，等报告文件读取结束。
  const f = await f_claim(t);
  f_commit(f, `test: 新增开发用例 ${f.a.id}`, { [f_DEV_TEST]: f_DEV_FIRST });
  await i_lane(f, 'confirming');
  const changesPath = `${i_itemDirectory(f.a)}/dev-changes.md`;
  const settled = f.page.waitForResponse(response => response.url().includes('dev-changes.md'));
  await i_openItem(f, f.a.id);
  await settled;

  // 预期 1：没有报告时摘要区不显示，基本信息按钮可用。
  const infoButton = f.page.locator('#drawer [data-report-gen]');
  await expect(infoButton, '基本信息应有「代码检视」按钮').toBeEnabled();
  assert.equal(await f_summaryVisible(f), false, '尚未生成报告时不应显示摘要区');
  assert.equal(f.environment.fs.exists(changesPath), false, '进入详情不得自动生成报告');

  // 输入：公开接口返回 500 时点「代码检视」。
  const removeFault = await f.environment.http.injectFault({ method: 'POST', path: '/api/testing/case-report', status: 500, body: { error: '检视生成故障' } });
  await infoButton.click();
  await expect(infoButton, '生成失败后基本信息按钮应恢复可用').toBeEnabled({ timeout: 15_000 });
  await removeFault();

  // 预期 2：失败时提示、留在基本信息、摘要区仍不显示、没有报告落盘。
  assert.match(await f_text(f.page.locator('#toast')), /生成失败/, '生成失败应提示「生成失败」');
  assert.match(await f.page.locator(i_drawerTab('info')).getAttribute('class'), /active/, '生成失败后应留在基本信息');
  assert.equal(await f_summaryVisible(f), false, '生成失败后摘要区仍不应显示');
  assert.equal(f.environment.fs.exists(changesPath), false, '生成失败不得留下报告文件');

  // 输入：撤销故障后再点一次。
  await infoButton.click();
  await expect(infoButton, '重试成功后基本信息按钮应恢复可用').toBeEnabled({ timeout: 30_000 });

  // 预期 3：重试成功后摘要区显示报告，报告真实落盘。
  await expect(f.page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).first(), '生成成功后摘要区应显示关键代码变更').toBeVisible({ timeout: 15_000 });
  assert.equal(f.environment.fs.exists(changesPath), true, '生成成功后报告应落盘');

  // 输入：关闭条目后重新打开。
  const generated = f.environment.fs.readTextFile(changesPath);
  const postsBefore = f.requests('POST', '/api/testing/case-report').length;
  await f.page.locator('#drawerClose').click();
  // 详情抽屉是常驻栅格元素（不随关闭隐藏），关闭生效以抽屉标题（条目详情内容）移除为准（与 drawer-tabs-row 口径一致）
  await expect(f.page.locator('#drawer h2'), '关闭后详情内容应收起').toHaveCount(0);
  await i_openItem(f, f.a.id);
  await expect(f.page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).first(), '重开后应直接显示已有报告').toBeVisible({ timeout: 15_000 });

  // 预期 4：重开时直接显示已有报告，不重新生成、报告内容不变。
  assert.equal(await f_summaryVisible(f), true, '已有报告时进入详情应显示摘要区');
  assert.equal(f.requests('POST', '/api/testing/case-report').length, postsBefore, '进入详情不得触发生成');
  assert.equal(f.environment.fs.readTextFile(changesPath), generated, '进入详情不得改写已有报告');
});

/** 场景：条目目录只有覆盖率报告、没有开发代码变更报告（例如非 Git 项目，代码变更分析会跳过）。
 * 输入：【文件】待测试条目目录已有 coverage-report.md、没有 dev-changes.md；【界面】待确认泳道打开条目详情。
 * 预期：摘要区显示；「测试用例覆盖率」一块渲染出报告；「关键代码变更」一块显示既有说明「尚未生成开发代码变更，点击基本信息「代码检视」按钮生成。」；
 * 进入详情不触发生成。
 * 单号：BUG-20261202-005。 */
test('SC-BUG-005-09 只有覆盖率报告时摘要区仍显示', async function testSummaryShowsWhenOnlyCoverageReport(t) {
  // 输入：只有覆盖率报告的待测试条目，等两份报告文件的读取结束。
  const report = ['# 测试覆盖率报告', '', '## 用例统计', '', '- 用例总数：1', '- 通过：1', '- 失败：0',
    '', '## 覆盖率', '', '```text', '# file | uncovered lines', '# scripts/demo.mjs | 2', '```', ''].join('\n');
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z', docs: { 'coverage-report.md': report } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_lane(f, 'confirming');
  const changesSettled = f.page.waitForResponse(response => response.url().includes('dev-changes.md'));
  const coverageSettled = f.page.waitForResponse(response => response.url().includes('coverage-report.md'));
  await i_openItem(f, a.id);
  await changesSettled;
  await coverageSettled;

  // 预期 1：摘要区显示，覆盖率一块渲染出报告。
  await f.page.locator('#drawer [data-report-gen]').waitFor();
  assert.equal(await f_summaryVisible(f), true, '只有覆盖率报告时也应显示摘要区');
  assert.equal(await f.page.locator(`${f_SUMMARY} [data-summary-runs] .coverage-report`).count(), 1, '「测试用例覆盖率」一块应渲染出报告');

  // 预期 2：关键代码变更一块显示既有说明，不是整块摘要区被隐藏。
  assert.match(await f_text(f.page.locator(`${f_SUMMARY} [data-summary-changes]`)), /尚未生成开发代码变更，点击基本信息「代码检视」按钮生成。/, '缺少开发代码变更报告时应显示既有的空态说明');

  // 预期 3：进入详情不触发生成。
  assert.equal(f.requests('POST', '/api/testing/case-report').length, 0, '进入详情不得触发生成');
});
