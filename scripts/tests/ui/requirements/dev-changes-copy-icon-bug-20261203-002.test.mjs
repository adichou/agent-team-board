// BUG-20261203-002 回归：代码检视「详情」弹层里逐文件「复制」从右栏移到弹层标题行（关闭按钮左侧），
// 由文字按钮改为图标按钮，四类分类的逐文件详情一起调整。
// 真实页面黑盒：复用 REQ-20261125-002 的检视装配——虚拟 Agent 真实认领和上报，开发改动在内存 Git 里
// 入库，再从基本信息摘要区打开「详情」。只在覆盖率 Node 命令边界供应 TAP，不替换报告生成业务。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import fs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { i_boardData, i_clipboard, i_item, i_itemDirectory, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_drawerTab, i_lane, i_openItem, i_SEL } from '../../lib/req-selectors.mjs';

const f_MIXED = 'scripts/tests/mixed.test.mjs';
const f_SETUP = 'scripts/tests/setup-only.test.mjs';
const f_SETUP_ONLY = 'scripts/tests/only-setup.test.mjs';
const f_CASES = 'scripts/tests/cases-only.test.mjs';
const f_HELPER = 'scripts/tests/fixture-data.mjs';
const f_CONFIG = 'review.config.mjs';
const f_REMOVED = 'scripts/tests/removed.test.mjs';
const f_CODE_TITLE = '代码变更（相对上一笔）';
// 标题行的复制入口：与关闭按钮同在 .case-tips-head 的操作区内，复制在关闭左侧
const f_HEAD_COPY = '.case-tips-head [data-split-copy]';
const f_HEAD_CLOSE = '.case-tips-head .close';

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
const f_DOC_NOTE = '这一段是开发时补的说明。';

// 私有：从内存仓库真实认领和上报，再从页面生成报告；上报后追加两笔关联提交——一笔改测试与配置文件，
// 一笔改条目 README（进入需求说明文档分类）。只在外部 Node 命令边界供应 TAP。
async function f_review(t) {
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
  const changes = {
    [f_MIXED]: f_MIXED_NEXT,
    [f_SETUP]: f_SETUP_SOURCE.replace('setup = 10', 'setup = 20') + f_NEW + '\n',
    [f_SETUP_ONLY]: f_SETUP_SOURCE.replace('setup = 10', 'setup = 20'),
    [f_CASES]: initial[f_CASES] + f_NEW + '\n',
    [f_HELPER]: 'export const fixtureValue = 20;\n',
    [f_CONFIG]: f_CONFIG_NEXT,
    'scripts/tests/added.test.mjs': `${f_IMPORTS}${f_NEW}\n`,
  };
  for (const [file, content] of Object.entries(changes)) {
    fs.writeFileSync(`${root}/${file}`, content);
  }
  fs.rmSync(`${root}/${f_REMOVED}`);
  const git = f.environment.git;
  git.i_run(['add', '--', ...Object.keys(changes), f_REMOVED]);
  git.i_run(['commit', '-m', `test: 开发检视输入 ${a.id}`]);
  const readme = `${i_itemDirectory(a).slice(root.length + 1)}/README.md`;
  fs.writeFileSync(`${root}/${readme}`, `${fs.readFileSync(`${root}/${readme}`, 'utf8')}\n## 开发补充\n${f_DOC_NOTE}\n`);
  git.i_run(['add', '--', readme]);
  git.i_run(['commit', '-m', `doc: 开发补充说明 ${a.id}`]);
  const reportPath = `${i_itemDirectory(a)}/dev-changes.md`;
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f.page.locator('#drawer [data-report-gen]').click();
  await expect(f.page.locator('#drawer [data-report-gen]'), '生成结束后基本信息按钮应恢复可用').toBeEnabled({ timeout: 30000 });
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示
  if (!(await f.page.locator(i_drawerTab('info')).getAttribute('class')).includes('active')) await f.page.locator(i_drawerTab('info')).click();
  await f.page.locator('#reportSummary [data-summary-changes] .report-list').waitFor();
  const report = f.environment.fs.readTextFile(reportPath);
  const payload = JSON.parse(/\x60{3}dev-changes-json\s*\n([\s\S]*?)\x60{3}/.exec(report)[1]);
  return { ...f, a, readme, reportPath, report, payload };
}

// 私有：从摘要行打开某分类的弹层并等左栏出现，返回弹层、标题行与左右两栏定位器。
async function f_openTips(f, category) {
  await f.page.locator('#reportSummary .report-row').filter({ hasText: category })
    .locator('[data-summary-tips]').click();
  const dialog = f.page.getByRole('dialog');
  const left = dialog.locator('.case-tips-split-left');
  await left.locator('[data-split-commit], .case-tips-empty').first().waitFor();
  return { dialog, left, right: dialog.locator('.case-tips-split-right'), copy: dialog.locator(f_HEAD_COPY), close: dialog.locator(f_HEAD_CLOSE) };
}

// 私有：逐笔展开左栏全部收起的提交（目录默认展开），再按文件名点选文件。
async function f_pick(left, file) {
  for (const toggle of await left.locator('[data-split-commit-toggle][aria-expanded="false"]').all()) {
    await toggle.click();
  }
  await left.getByRole('button', { name: new RegExp(file.split('/').at(-1).replaceAll('.', '\\.')) }).first().click();
}

// 私有：关掉弹层（全屏遮罩不关会挡住背后的摘要行）。按标题行关闭按钮的结构定位，不按名称——
// 英文界面下语言翻译层会把名称「关闭」换成 Close（i18n.js），按中文名称找不到会超时。
async function f_close(f) {
  await f.page.locator('.case-tips-overlay .case-tips-head .close').click();
  assert.equal(await f.page.locator('.case-tips-overlay').count(), 0, '关闭后弹层应移除');
}

/** 场景：打开测试用例变更的测试文件逐笔详情。
 * 输入：【文件】混合用例与装配差异的测试文件；【界面】从基本信息摘要区打开「测试用例变更」详情并选中该文件。
 * 预期：复制入口是弹层标题行里的图标按钮（无文字、悬停提示与读屏名称为「复制」），与关闭按钮同行对齐并在其左侧；
 * 右栏不再有复制按钮，直接从代码差异开始；点它复制的仍是当前文件的全部变更内容并提示已复制。
 * 代码差异的可见说明行隐去。
 * 单号：BUG-20261203-002（EXPECT-01、EXPECT-02、EXPECT-03）、BUG-20261203-008（EXPECT-01）。 */
test('SC-01 测试详情的复制是标题行图标并与关闭同行', async function testHeadCopyIconAlignsWithClose(t) {
  // 输入：真实生成报告后打开测试用例变更，选中 mixed.test.mjs。
  const f = await f_review(t);
  const tips = await f_openTips(f, '测试用例变更');
  await f_pick(tips.left, f_MIXED);
  const copy = tips.copy;

  // 预期 1：标题行有且只有一个图标复制按钮，右栏没有复制按钮。
  assert.equal(await copy.count(), 1, '弹层标题行应有一个复制按钮');
  assert.equal(await tips.right.locator('[data-split-copy]').count(), 0, '右栏不应再放复制按钮');
  assert.equal(await tips.dialog.locator('[data-tips-copy]').count(), 0, '逐文件详情不应冒出分组文字复制按钮');

  // 预期 2：它是图标按钮——带 icon-btn、内含图标、没有「复制」文字，悬停提示与读屏名称都是「复制」。
  assert.match(await copy.getAttribute('class'), /\bicon-btn\b/, '复制按钮应为图标按钮 icon-btn');
  assert.equal((await copy.textContent()).trim(), '', '复制按钮不应再显示「复制」文字');
  assert.equal(await copy.locator('svg').count(), 1, '复制按钮应内含一个图标');
  assert.equal(await copy.getAttribute('title'), '复制', '悬停提示应为「复制」');
  assert.equal(await copy.getAttribute('aria-label'), '复制', '读屏名称应为「复制」');
  assert.equal(await tips.close.getAttribute('title'), '关闭', '关闭按钮的提示保持不变');

  // 预期 3：与关闭按钮同一行对齐，位于关闭按钮左侧、弹层右上方。
  const copyBox = await copy.boundingBox();
  const closeBox = await tips.close.boundingBox();
  const dialogBox = await tips.dialog.boundingBox();
  assert.ok(copyBox && closeBox && dialogBox, '复制、关闭与弹层都应有可见位置');
  assert.ok(Math.abs((copyBox.y + copyBox.height / 2) - (closeBox.y + closeBox.height / 2)) <= 1.5,
    `复制与关闭应在同一行（垂直中心差应不超过 1.5 像素）：复制 ${JSON.stringify(copyBox)}，关闭 ${JSON.stringify(closeBox)}`);
  assert.ok(copyBox.x + copyBox.width <= closeBox.x + 0.5, `复制应在关闭左侧：复制 ${JSON.stringify(copyBox)}，关闭 ${JSON.stringify(closeBox)}`);
  assert.ok(copyBox.x > dialogBox.x + dialogBox.width / 2, `复制应在弹层右半边：复制 ${JSON.stringify(copyBox)}，弹层 ${JSON.stringify(dialogBox)}`);

  // 预期 4：测试文件详情右栏直接从代码差异开始，不留只剩按钮的空头部行（文件级头部）。
  assert.equal(await tips.right.locator(':scope > .case-tips-sec').count(), 0, '测试详情右栏不应保留文件级头部行');
  assert.equal(await tips.right.locator(':scope > .case-tips-file-title').count(), 0, '测试详情右栏不应显示文件级标题');
  assert.equal(await tips.right.locator(':scope > .case-tips-region').count(), 1, '测试详情右栏应直接由代码差异区域开始');
  await expect(tips.right.getByRole('region', { name: f_CODE_TITLE }), '右栏应直接显示代码差异').toContainText('const early = 11;');

  // 预期 5：复制内容与提示沿用现状——仍是当前文件的区域标题与逐行差异。
  await f.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await copy.click();
  await expect(f.page.locator(i_SEL.toast), '复制成功应提示已复制').toContainText('已复制，可粘贴给 Agent 进一步处理');
  await expect.poll(() => i_clipboard(f), { message: '复制异步完成后应取得所选测试文件的文本' }).toContain(f_MIXED);
  assert.match(
    await i_clipboard(f),
    new RegExp(`【测试用例变更】${f_MIXED.replaceAll('.', '\\.')}[\\s\\S]*【用例明细】[\\s\\S]*【${f_CODE_TITLE}】[\\s\\S]*[−-] const early = 10;\\n\\+ const early = 11;`),
    '标题行复制的内容应仍是该文件的区域标题与逐行差异',
  );
  assert.equal(f.environment.fs.readTextFile(f.reportPath), f.report, '复制只读，报告文字应保持原样');
  assert.equal(await tips.right.getByRole('region', { name: f_CODE_TITLE }).locator('.case-tips-sec').isVisible(), false, '代码差异顶部的说明和增删行数应整行隐藏');
});

/** 场景：同一弹层里切换所选文件。
 * 输入：【界面】测试用例变更详情里先选带用例明细的 mixed.test.mjs，再选没有用例的 fixture-data.mjs，再切回。
 * 预期：标题行复制按钮始终只有一个；右栏不出现复制按钮；复制内容随当前所选文件变化，不混入上一个文件。
 * 单号：BUG-20261203-002（EXPECT-03、EXPECT-04）。 */
test('SC-02 切换文件后标题行复制随当前文件变化', async function testCopyFollowsSelectedFile(t) {
  // 输入：先选混合测试文件所在弹层里的独立辅助文件（同为测试分类、没有用例标题），再切回混合测试文件。
  const f = await f_review(t);
  const tips = await f_openTips(f, '测试用例变更');
  await f_pick(tips.left, f_HELPER);
  const copy = tips.copy;

  // 预期 1：复制入口只在标题行且只有一个；右栏照常显示所选文件的代码差异。
  assert.equal(await copy.count(), 1, '切换文件后标题行仍应只有一个复制按钮');
  assert.equal(await tips.right.locator('[data-split-copy]').count(), 0, '切换文件后右栏不应出现复制按钮');
  await expect(tips.right.getByRole('region', { name: f_CODE_TITLE }), '右栏应显示辅助文件的代码差异').toContainText('fixtureValue = 20');

  // 预期 2：复制的是当前所选的辅助文件，不是先前选中的测试文件。
  await f.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await copy.click();
  await expect.poll(() => i_clipboard(f), { message: '复制异步完成后应取得辅助文件的文本' }).toContain(f_HELPER);
  const helperText = await i_clipboard(f);
  assert.ok(helperText.includes('+ export const fixtureValue = 20;'), `应复制辅助文件的新增行，实际：${helperText}`);
  assert.ok(!helperText.includes(f_MIXED), `不应混入别的文件，实际：${helperText}`);

  // 预期 3：切回测试文件后，复制内容随之切回。
  await f_pick(tips.left, f_MIXED);
  assert.equal(await copy.count(), 1, '切回后标题行复制按钮仍只有一个');
  await copy.click();
  await expect.poll(() => i_clipboard(f), { message: '切回后复制应取得测试文件的文本' }).toContain(f_MIXED);
  assert.match(await i_clipboard(f), /【用例明细】/, '切回测试文件后复制内容应带上用例明细区域标题');
});

/** 场景：另外三类分类的逐文件详情。
 * 输入：【文件】配置文件 review.config.mjs、条目 README 各有一笔改动；【界面】依次打开「配置变更」「需求说明文档变更」详情并选中文件。
 * 预期：这两类的复制入口同样在标题行、是同一个图标按钮，右栏不再有复制按钮但仍显示文件名；文档详情复制的是 README 的变更内容。
 * 单号：BUG-20261203-002（EXPECT-01、EXPECT-02、EXPECT-04）。 */
test('SC-03 配置与文档详情的复制同样在标题行', async function testOtherCategoriesUseHeadIcon(t) {
  // 输入：输入事实——配置与需求说明文档分类各有文件；再逐类打开详情。
  const f = await f_review(t);
  const filesOf = kind => f.payload.timeline.flatMap(entry => entry[kind]).map(row => row.path);
  assert.ok(filesOf('config').includes(f_CONFIG), '配置分类应有 review.config.mjs');
  assert.ok(filesOf('docs').includes(f.readme), '需求说明文档分类应有条目 README');

  // 预期 1：配置变更详情——标题行图标复制，右栏无复制、保留文件名。
  const config = await f_openTips(f, '配置变更');
  await f_pick(config.left, f_CONFIG);
  assert.equal(await config.copy.count(), 1, '配置变更详情的标题行应有一个复制按钮');
  assert.equal(await config.right.locator('[data-split-copy]').count(), 0, '配置变更详情右栏不应再有复制按钮');
  assert.match(await config.copy.getAttribute('class'), /\bicon-btn\b/, '配置变更详情的复制应为图标按钮');
  assert.equal((await config.copy.textContent()).trim(), '', '配置变更详情的复制不应显示文字');
  assert.equal(await config.copy.getAttribute('title'), '复制', '配置变更详情复制的悬停提示应为「复制」');
  await expect(config.right.locator('.case-tips-file-title'), '配置详情右栏应保留文件名与计数').toContainText(f_CONFIG);
  await f_close(f);

  // 预期 2：需求说明文档变更详情——同样在标题行；复制得到 README 的变更内容。
  const docs = await f_openTips(f, '需求说明文档变更');
  await f_pick(docs.left, 'README.md');
  assert.equal(await docs.copy.count(), 1, '需求说明文档详情的标题行应有一个复制按钮');
  assert.equal(await docs.right.locator('[data-split-copy]').count(), 0, '需求说明文档详情右栏不应再有复制按钮');
  assert.equal(await docs.copy.locator('svg').count(), 1, '需求说明文档详情的复制应为图标按钮');
  await expect(docs.right.locator('.case-tips-file-title'), '文档详情右栏应保留文件名').toContainText('README.md');
  await f.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await docs.copy.click();
  await expect.poll(() => i_clipboard(f), { message: '复制异步完成后应取得 README 的变更文本' }).toContain(f_DOC_NOTE);
  assert.match(await i_clipboard(f), new RegExp(`【需求说明文档变更】${f.readme.replaceAll('.', '\\.')}`), '文档详情复制内容应带分类名与 README 路径');
  await f_close(f);
  // 预期：点关闭后弹层遮罩真实移除（结果断言，实读 DOM）
  assert.equal(await f.page.locator('.case-tips-overlay').count(), 0, '文档详情关闭后弹层应移除');
});

/** 场景：分类下没有任何文件。
 * 输入：【界面】打开一个没有文件的分类的「详情」。
 * 预期：左栏显示「本分类无变更」、右栏显示「左侧暂无变更项」；标题行不显示复制按钮（没有可复制的内容），关闭按钮照常可用。
 * 单号：BUG-20261203-002（EXPECT-05）。 */
test('SC-04 空分类的标题行不显示复制', async function testEmptyCategoryHasNoCopy(t) {
  // 输入：找出报告里没有任何文件的分类（输入事实），打开它的详情。
  const f = await f_review(t);
  const labels = { config: '配置变更', tests: '测试用例变更', api: '公开接口变更', docs: '需求说明文档变更' };
  const emptyKind = Object.keys(labels).find(kind => f.payload.timeline.every(entry => entry[kind].length === 0));
  assert.ok(emptyKind, `本场景需要一个没有文件的分类，实际各分类文件数：${JSON.stringify(Object.fromEntries(Object.keys(labels).map(kind => [kind, f.payload.timeline.reduce((sum, entry) => sum + entry[kind].length, 0)])))}`);
  const tips = await f_openTips(f, labels[emptyKind]);

  // 预期 1：没有可复制内容时，标题行不显示复制按钮；关闭按钮仍在标题行。
  assert.equal(await tips.copy.count(), 0, '空分类的标题行不应显示复制按钮');
  assert.equal(await tips.close.count(), 1, '空分类的标题行仍应有关闭按钮');
  assert.equal(await tips.dialog.locator('[data-split-copy]').count(), 0, '空分类的弹层里任何位置都不应有复制按钮');

  // 预期 2：空态文字沿用现状，关闭仍可用。
  await expect(tips.left, '左栏应显示本分类无变更').toContainText('本分类无变更');
  await expect(tips.right, '右栏应显示左侧暂无变更项').toContainText('左侧暂无变更项');
  await f_close(f);
  // 预期：空分类详情点关闭后弹层遮罩真实移除（结果断言，实读 DOM）
  assert.equal(await f.page.locator('.case-tips-overlay').count(), 0, '空分类详情关闭后弹层应移除');
});

/** 场景：点标题行复制时剪贴板不可用，恢复后再点一次。
 * 输入：【界面】剪贴板原文「复制前的内容」；【环境】writeText 抛权限异常、execCommand 拦截 copy（一次性故障，finally 恢复）。
 * 预期：提示「复制失败」，剪贴板保留原文；恢复后重试同一按钮提示已复制并写入当前文件内容。
 * 单号：BUG-20261203-002（EXPECT-06）。 */
test('SC-05 标题行复制失败保留原剪贴板且可重试', async function testCopyFailureAndRetry(t) {
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); }); // 本例装配的内存剪贴板随例卸载
  // 输入：测试文件详情、原剪贴板内容与一次性剪贴板故障。
  const f = await f_review(t);
  const tips = await f_openTips(f, '测试用例变更');
  await f_pick(tips.left, f_MIXED);
  assert.equal(await tips.copy.count(), 1, '弹层标题行应有一个复制按钮');
  const baseline = '复制前的内容';
  // REQ-20261208-005：预置与故障注入都走剪贴板门面——t_mock 预置内存内容；writeError 令页面
  // 经门面的写入失败，触发页面既定的 execCommand 降级。门面不接管 execCommand，浏览器原生
  // copy 命令保持原样用 evaluateHandle 拦截（document 为浏览器内置全局）。
  await liteBrowser.t_clipboard.t_mock({ text: baseline });
  assert.equal(await i_clipboard(f), baseline, '操作前剪贴板应为写入的原内容（基线）');
  await liteBrowser.t_clipboard.t_mock({ text: baseline, writeError: new Error('剪贴板权限被拒绝') });
  const restore = await f.page.evaluateHandle(() => {
    const ownExecCommand = Object.getOwnPropertyDescriptor(document, 'execCommand');
    const execCommand = document.execCommand.bind(document);
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: (command, ...args) => command === 'copy' ? false : execCommand(command, ...args),
    });
    return () => {
      if (ownExecCommand) Object.defineProperty(document, 'execCommand', ownExecCommand);
      else delete document.execCommand;
    };
  });
  try {
    // 操作：故障期间点标题行复制。
    await tips.copy.click();
    // 预期 1：失败反馈明确，原剪贴板内容不丢，按钮仍在原位。
    await expect(f.page.locator(i_SEL.toast), '复制失败应提示用户').toContainText('复制失败');
    assert.equal(await i_clipboard(f), baseline, '复制失败时剪贴板应保留原内容');
    assert.equal(await tips.copy.count(), 1, '复制失败后标题行复制按钮应保留');
  } finally {
    await restore.evaluate(reset => reset());
    await restore.dispose();
  }

  // 操作：恢复剪贴板能力（卸载内存剪贴板回到透传）后重试同一按钮。
  await liteBrowser.t_clipboard.t_unmock();
  await tips.copy.click();
  // 预期 2：重试成功——提示已复制，剪贴板写入当前文件内容。
  await expect(f.page.locator(i_SEL.toast), '重试成功应提示已复制').toContainText('已复制');
  await expect.poll(() => i_clipboard(f), { message: '恢复后重试应重新写入剪贴板' }).toContain(f_MIXED);
  assert.match(await i_clipboard(f), /【用例明细】/, '重试复制的内容应是当前测试文件的变更');
});

/** 场景：界面语言为英文时打开详情，再切回中文重新打开。
 * 输入：【界面】先点语言按钮切到英文，打开测试用例变更详情；关闭后切回中文再打开一次。
 * 预期：英文界面下标题行复制按钮的悬停提示与读屏名称显示为 Copy，切回中文后恢复「复制」；按钮位置与形态不随语言变化。
 * 单号：BUG-20261203-002（EXPECT-07）。 */
test('SC-06 标题行复制提示随界面语言切换', async function testEnglishTitle(t) {
  // 输入：切到英文后打开测试用例变更详情（弹层是全屏遮罩，语言按钮要在打开前点）。
  const f = await f_review(t);
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('html'), '切换后界面语言为英文').toHaveAttribute('lang', 'en');
  // 英文界面下摘要行文字已翻译，改按分类序号定位：第 2 行（序号 1）是测试用例变更
  await f.page.locator('#reportSummary [data-summary-tips="1"]').click();
  const dialog = f.page.getByRole('dialog');
  const left = dialog.locator('.case-tips-split-left');
  await left.locator('[data-split-commit]').first().waitFor();
  const tips = { dialog, left, right: dialog.locator('.case-tips-split-right'), copy: dialog.locator(f_HEAD_COPY), close: dialog.locator(f_HEAD_CLOSE) };
  await f_pick(tips.left, f_MIXED);

  // 预期 1：英文界面下提示与读屏名称为 Copy，仍是标题行里关闭左侧的图标按钮。
  assert.equal(await tips.copy.count(), 1, '英文界面弹层标题行应有一个复制按钮');
  assert.equal(await tips.copy.getAttribute('title'), 'Copy', '英文界面悬停提示应为 Copy');
  assert.equal(await tips.copy.getAttribute('aria-label'), 'Copy', '英文界面读屏名称应为 Copy');
  assert.equal((await tips.copy.textContent()).trim(), '', '英文界面复制按钮同样不显示文字');
  assert.equal(await tips.right.locator('[data-split-copy]').count(), 0, '英文界面右栏不应出现复制按钮');
  const copyBox = await tips.copy.boundingBox();
  const closeBox = await tips.close.boundingBox();
  assert.ok(copyBox && closeBox && Math.abs((copyBox.y + copyBox.height / 2) - (closeBox.y + closeBox.height / 2)) <= 1.5, `英文界面复制仍应与关闭同行：复制 ${JSON.stringify(copyBox)}，关闭 ${JSON.stringify(closeBox)}`);
  await f_close(f);

  // 预期 2：切回中文后重新打开，提示还原为「复制」。
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('html'), '切回后界面语言为中文').toHaveAttribute('lang', 'zh-CN');
  const again = await f_openTips(f, '测试用例变更');
  assert.equal(await again.copy.count(), 1, '切回中文后标题行应有一个复制按钮');
  assert.equal(await again.copy.getAttribute('title'), '复制', '切回中文后悬停提示应还原为「复制」');
  assert.equal(await again.copy.getAttribute('aria-label'), '复制', '切回中文后读屏名称应还原为「复制」');
});

/** 场景：BUG-20261203-008 只收窄测试文件详情，配置与文档详情的说明行不受影响。
 * 输入：【文件】配置文件 review.config.mjs 与条目 README 各有一笔改动；【界面】依次打开「配置变更」「需求说明文档变更」详情并选中文件。
 * 预期：这两类非用例明细详情右栏顶部的说明行（.case-tips-sec）仍然可见，带文件名与增删行数计数——隐藏行为不得波及非测试详情。
 * 单号：BUG-20261203-008（EXPECT-01 反向边界）。 */
test('SC-07 配置与文档详情的说明行保持显示', async function testConfigDocDetailKeepsHeaderRow(t) {
  // 输入：输入事实——配置与需求说明文档分类各有文件；再逐类打开详情。
  const f = await f_review(t);
  const filesOf = kind => f.payload.timeline.flatMap(entry => entry[kind]).map(row => row.path);
  assert.ok(filesOf('config').includes(f_CONFIG), '配置分类应有 review.config.mjs');
  assert.ok(filesOf('docs').includes(f.readme), '需求说明文档分类应有条目 README');

  // 预期 1：配置变更详情右栏顶部说明行可见，含文件名与增删行数计数。
  const config = await f_openTips(f, '配置变更');
  await f_pick(config.left, f_CONFIG);
  const configHead = config.right.locator(':scope > .case-tips-sec');
  assert.equal(await configHead.count(), 1, '配置详情右栏应保留一行顶部说明');
  await expect(configHead, '配置详情说明行应可见').toBeVisible();
  await expect(configHead, '配置详情说明行应带文件名').toContainText(f_CONFIG);
  await expect(configHead, '配置详情说明行应带增删行数计数与提交标注').toContainText(/（\+\d+ −\d+） · [0-9a-f]{7,} /);
  await f_close(f);

  // 预期 2：需求说明文档详情同样保留说明行，含文件名与计数。
  const docs = await f_openTips(f, '需求说明文档变更');
  await f_pick(docs.left, 'README.md');
  const docsHead = docs.right.locator(':scope > .case-tips-sec');
  assert.equal(await docsHead.count(), 1, '文档详情右栏应保留一行顶部说明');
  await expect(docsHead, '文档详情说明行应可见').toBeVisible();
  await expect(docsHead, '文档详情说明行应带文件名').toContainText('README.md');
  await expect(docsHead, '文档详情说明行应带增删行数计数').toContainText(/（\+\d+ −\d+）/);
  await f_close(f);
  // 预期：文档详情说明行用例点关闭后弹层遮罩真实移除（结果断言，实读 DOM）
  assert.equal(await f.page.locator('.case-tips-overlay').count(), 0, '说明行用例关闭后弹层应移除');
});

/** 场景：BUG-20261203-008 隐藏说明行的行为在同一弹层切换文件时保持。
 * 输入：【界面】测试用例变更详情里先选混合用例文件 mixed.test.mjs，再选只改装配件、无用例标题变更的 fixture-data.mjs，再切回。
 * 预期：两个测试文件的代码差异区域顶部说明行都不可见（该文件无用例标题变更、只有装配件变更，同属测试文件详情）；差异内容随所选文件切换，切回后说明行仍隐藏。
 * 单号：BUG-20261203-008（EXPECT-01，文件切换分支）。 */
test('SC-08 切换测试文件后代码差异说明行保持隐藏', async function testHeaderHiddenAcrossFileSwitch(t) {
  // 输入：先选混合测试文件，再切到同弹层里只改装配件的辅助文件，再切回。
  const f = await f_review(t);
  const tips = await f_openTips(f, '测试用例变更');
  const hiddenHeader = async () => tips.right.getByRole('region', { name: f_CODE_TITLE }).locator('.case-tips-sec').isVisible();

  await f_pick(tips.left, f_MIXED);
  // 预期 1：混合用例文件的代码差异说明行整行不可见，差异内容直接显示。
  assert.equal(await hiddenHeader(), false, '混合用例文件的代码差异说明行应整行隐藏');
  await expect(tips.right.getByRole('region', { name: f_CODE_TITLE }), '右栏应直接显示混合文件的差异').toContainText('const early = 11;');

  // 预期 2：切到只改装配件的辅助文件后，说明行同样不可见，差异内容随所选文件变化。
  await f_pick(tips.left, f_HELPER);
  await expect(tips.right.getByRole('region', { name: f_CODE_TITLE }), '右栏应显示辅助文件的差异').toContainText('fixtureValue = 20');
  assert.equal(await hiddenHeader(), false, '只改装配件的测试文件说明行也应整行隐藏');

  // 预期 3：切回混合用例文件后，说明行仍隐藏、差异内容切回。
  await f_pick(tips.left, f_MIXED);
  await expect(tips.right.getByRole('region', { name: f_CODE_TITLE }), '切回后右栏应显示混合文件的差异').toContainText('const early = 11;');
  assert.equal(await hiddenHeader(), false, '切回后代码差异说明行应保持隐藏');
});
