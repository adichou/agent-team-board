// BUG-20261204-009 文档右键「💬 讨论」菜单回归：真实页面与生产前后端，环境边界。
// 3d417870（REQ-20261201-005）删除讨论模块时把右键链路的判定、行号修正、路径三态、引用拼装、
// 复制反馈五段实现与菜单容器样式一并删除，但 app.js 的右键功能仍在调用它们。本文件按 README
// 预期行为 EXPECT-01～05 登记红灯用例：修复前右键即抛 TypeError（菜单不出现），修复后应恢复
// 删除前的菜单、引用格式与反馈。曾作为回归锚点的三条既有用例（SC-REQ-DETAIL-09/15、SC-48）已随
// BUG-20261204-005 物理删除，其覆盖意图由本文件 SC-01～06 承接（见条目 test-cases.md 影响表）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { i_clipboard, i_openReqBoard, i_boardData, i_item, i_readState, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_SEL, i_lane, i_openItem, i_drawerTab } from '../../lib/req-selectors.mjs';

const f_mockAgent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'ctx-dev';

// 私有：自定义菜单与菜单项（与既有用例同口径：role=menu / role=menuitem 逐字「💬 讨论」）
const f_menu = (f) => f.page.getByRole('menu');
const f_menuItem = (f) => f.page.getByRole('menuitem', { name: '💬 讨论', exact: true });

// 私有：给同步弹出的菜单最多 2 秒宽限，再读菜单项当前计数——等待只给宽限不产生超时失败，
// 有无菜单的判定一律交给用例本体的 assert（红灯必须是断言失败，不是超时）
async function f_menuCountWithGrace(f) {
  await f.page.waitForFunction(() => Boolean(document.querySelector('[role="menuitem"]')), null, { timeout: 2000 }).catch(() => {});
  return f_menuItem(f).count();
}

// 私有：把元素全文置为 Range 选区（与既有 SC-REQ-DETAIL-09 相同的选择方式）
function f_selectAll(locator) {
  return locator.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });
}

// 私有：收集页面错误的挂载/卸载（负向断言「零报错」的观测面）
function f_watchPageErrors(f, t) {
  const errors = [];
  const collect = (error) => errors.push(error.message);
  f.page.on('pageerror', collect);
  t.after(() => f.page.off('pageerror', collect));
  return errors;
}

// 私有：默认种子 README 里描述段所在的 1 基行号（期望值只由已知输入推导，不经业务函数计算）
function f_lineOf(readme, needle) {
  const index = readme.split('\n').indexOf(needle);
  assert.ok(index >= 0, '期望锚点行必须存在于种子文档里');
  return index + 1;
}

// 私有：非工作区引用的删除前逐字格式（原文独立成行；末尾通用【讨论要求】四条；恰一个尾 LF）
function f_expectedBoardRef({ id, name, lineLabel, path, text }) {
  const lines = [
    '【文档讨论引用】',
    `${id} / ${name} ${lineLabel}`,
    `文档：${path}`,
  ];
  if (text != null && text !== '') lines.push('原文：', text);
  lines.push(
    '',
    '【讨论要求】请在本轮及后续讨论中遵守：',
    '1. 围绕上方引用（文档路径 + 源码行范围）展开讨论与修改。',
    '2. 每轮回答中如需修改相关文件：修改完成后同轮同步执行 git commit，不留未提交改动。',
    `3. commit message 须包含：条目单号（如 ${id}）、本轮用户问题摘要、本轮回答（改动）摘要。`,
    '4. 每轮回答回显本轮 commit log 与 commit 号（短哈希即可）。',
  );
  return lines.join('\n') + '\n';
}

/**
 * 场景：EXPECT-01 文档页签右键弹出自定义讨论菜单，页面零报错。
 * 输入：待接受需求；打开详情切 README 页签，正文段落上右键。
 * 预期：自定义菜单（role=menu）出现且含「💬 讨论」项、fixed 浮层；Esc 关闭且不复制；
 * 右键到收起全程零页面错误（现状：app.js:2970 抛 docContextAvailable TypeError，菜单不出现）。
 * 单号：BUG-20261204-009。
 */
test('SC-01 文档页签右键弹出讨论菜单且零页面报错', async function testDocTabContextMenuOpensWithoutPageError(t) {
  // 输入：一个待接受条目 REQ-20261001-001；剪贴板预置旧内容（收起通道不执行复制的观测基线）
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // REQ-20261208-005：预置旧内容改经剪贴板门面（t_mock 内存实现，不碰真实剪贴板）
  await liteBrowser.t_clipboard.t_mock({ text: '复制前的旧内容' });
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); }); // 本例装配的内存剪贴板随例卸载
  const errors = f_watchPageErrors(f, t);
  // 输入：打开详情切 README 页签；正文段落上右键
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  const paragraph = f.page.locator(i_SEL.docParagraph).filter({ hasText: a.description });
  await paragraph.click({ button: 'right' });
  // 预期 1：自定义菜单出现（现状：TypeError 使菜单计数为 0）
  assert.equal(await f_menuCountWithGrace(f), 1, '文档页签右键应弹出「💬 讨论」自定义菜单');
  // 预期 2：菜单是 fixed 浮层（被删的 .doc-ctx-menu 容器样式恢复），有可见尺寸
  const style = await f.page.locator('.doc-ctx-menu').evaluate((el) => getComputedStyle(el).position);
  assert.equal(style, 'fixed', '菜单容器应为 fixed 定位浮层（.doc-ctx-menu 样式块随 3d417870 被删，须恢复）');
  const box = await f_menu(f).boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, '菜单应有可见尺寸');
  // 输入：按 Escape
  await f.page.keyboard.press('Escape');
  // 预期 3：Esc 关闭菜单且不执行复制（剪贴板保持预置旧内容）
  await expect(f_menu(f), 'Esc 应关闭菜单且不执行复制').toHaveCount(0);
  assert.equal(await i_clipboard(f), '复制前的旧内容', 'Esc 收起不应写剪贴板');
  // 预期 4：右键到收起全程零页面错误（现状：TypeError: docContextAvailable is not a function）
  assert.deepEqual(errors, [], '右键到收起全程页面零报错');
});

/**
 * 场景：EXPECT-02 点击「💬 讨论」复制文档引用，格式与删除前逐字一致。
 * 输入：选中 README 描述段全文后右键，点菜单项。
 * 预期：剪贴板逐字等于删除前格式（原文独立成行、通用讨论要求四条、末尾恰一个 LF），行号=描述段
 * 实际行号；成功提示「已复制 引用：README.md 第 5 行」；菜单关闭；条目状态与文档不变、零写请求。
 * 现状：菜单项不出现，点击超时。 单号：BUG-20261204-009。
 */
test('SC-02 复制引用逐字等于删除前格式且反馈正确', async function testCopyDocReferenceFormatAndFeedback(t) {
  // 输入：一个待接受条目；剪贴板预置旧内容作基线
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // REQ-20261208-005：预置旧内容改经剪贴板门面（t_mock 内存实现，不碰真实剪贴板）
  await liteBrowser.t_clipboard.t_mock({ text: '复制前的旧内容' });
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); }); // 本例装配的内存剪贴板随例卸载
  assert.equal(await i_clipboard(f), '复制前的旧内容', '操作前剪贴板应为预置旧内容（基线）');
  // 输入：打开详情切 README 页签；选中描述段全文后右键，点「💬 讨论」
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  const paragraph = f.page.locator(i_SEL.docParagraph).filter({ hasText: a.description });
  await f_selectAll(paragraph);
  await paragraph.click({ button: 'right' });
  assert.equal(await f_menuCountWithGrace(f), 1, '右键应先弹出「💬 讨论」自定义菜单');
  await f_menuItem(f).click();
  // 预期 1：剪贴板逐字等于删除前格式；行号由种子文档物理行推导（描述段在第 5 行）
  const readme = `# ${a.id} ${a.title}\n\n## 描述\n\n${a.description}\n\n## 验收标准\n\n- 页面操作符合预期。\n`;
  const expectedPath = path.join(i_PROJECT_ROOT, 'agent-team-board', 'data', 'requirements', a.id, 'README.md');
  const expected = f_expectedBoardRef({ id: a.id, name: 'README.md', lineLabel: `第 ${f_lineOf(readme, a.description)} 行`, path: expectedPath, text: a.description });
  await expect.poll(() => i_clipboard(f), { message: '复制后剪贴板应为引用全文' }).not.toBe('复制前的旧内容');
  assert.equal(await i_clipboard(f), expected, '引用应逐字等于删除前格式（末尾恰一个 LF）');
  // 预期 2：成功提示含文件名与行范围
  await expect(f.page.locator(i_SEL.toast), '成功应提示「已复制 引用：README.md 第 5 行」').toContainText('已复制 引用：README.md 第 5 行');
  // 预期 3：菜单关闭；条目状态不变；全程无业务写请求
  await expect(f_menu(f), '复制后菜单应关闭').toHaveCount(0);
  assert.equal(i_readState(f, a.id).status, 'submitted', '复制引用不得改变条目状态');
  assert.equal(f.requests('POST', /./).length, 0, '复制引用不得产生业务写请求');
});

/**
 * 场景：EXPECT-02 代码围栏内选区行号按围栏修正（渲染文本不含围栏行）。
 * 输入：README 含 javascript 围栏（源文件第 7–10 行，代码在第 8–9 行）；选中围栏全文右键点菜单项。
 * 预期：引用行范围为「第 8–9 行」（不是围栏块的 7–10）。现状：菜单不出现。
 * 单号：BUG-20261204-009。
 */
test('SC-03 围栏内选区行号按围栏修正', async function testFenceSelectionLineNumbers(t) {
  // 输入：README 第 7–10 行是 ```javascript 围栏，代码行在第 8–9 行（物理行号 = 数组下标 + 1）
  const fenceDoc = ['# REQ-20261001-001 需求 1', '', '## 描述', '', '看下面的代码：', '', '```javascript', 'const alpha = 1;', 'const beta = 2;', '```', '', '## 验收标准', '', '- 页面操作符合预期。', ''].join('\n');
  const a = i_item(1, { docs: { 'README.md': fenceDoc } }), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await f.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  // 输入：打开详情切 README；选中围栏全文右键，点「💬 讨论」
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  const fence = f.page.locator(`${i_SEL.docView} pre`).filter({ hasText: 'const alpha = 1;' });
  await expect(fence, '围栏应渲染为代码块').toBeVisible();
  await f_selectAll(fence);
  await fence.click({ button: 'right' });
  assert.equal(await f_menuCountWithGrace(f), 1, '右键应先弹出「💬 讨论」自定义菜单');
  await f_menuItem(f).click();
  // 预期 1：引用行范围为代码真实行号 第 8–9 行（docSelLines 围栏偏移恢复；f_lineOf 口径 indexOf + 1）
  const expectedPath = path.join(i_PROJECT_ROOT, 'agent-team-board', 'data', 'requirements', a.id, 'README.md');
  const expected = f_expectedBoardRef({ id: a.id, name: 'README.md', lineLabel: '第 8–9 行', path: expectedPath, text: 'const alpha = 1;\nconst beta = 2;' });
  await expect.poll(() => i_clipboard(f), { message: '复制后剪贴板应为引用全文' }).toContain('【文档讨论引用】');
  assert.equal(await i_clipboard(f), expected, '围栏内选区引用应逐字等于删除前格式且行号为代码真实行号');
});

/**
 * 场景：EXPECT-04 页签失配与链接右键放行原生菜单，全程零报错。
 * 输入：信息页签右键；README 页签里右键演示链接。
 * 预期：两种操作下自定义菜单都不出现、页面零错误（原生放行）。现状：链接右键在判定行抛
 * TypeError（报错发生在 preventDefault 之前）。 单号：BUG-20261204-009。
 */
test('SC-04 页签失配与链接右键放行原生且零报错', async function testMismatchAndLinkPassthroughWithoutError(t) {
  // 输入：README 含一个演示链接的条目
  const a = i_item(1, { docs: { 'README.md': '# 说明\n\n带 [演示](./ui-demo.html) 链接的段落。\n' } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const errors = f_watchPageErrors(f, t);
  await i_openItem(f, a.id);
  // 输入：① 信息页签（非文档页签）里右键
  await f.page.locator('[data-tab="info"]').click();
  await f.page.locator(i_SEL.drawerInfoPane).click({ button: 'right' });
  // 预期 1：自定义菜单不出现（页签失配放行原生）
  await expect(f_menuItem(f), '信息页签右键不应出现自定义菜单').toHaveCount(0);
  // 输入：② 切 README 页签，右键文档内链接
  await f.page.locator(i_drawerTab('README.md')).click();
  const link = f.page.locator(i_SEL.docLink).filter({ hasText: '演示' });
  await expect(link, '演示链接应渲染').toBeVisible();
  await link.click({ button: 'right' });
  // 预期 2：链接右键不出现自定义菜单（复制链接/新标签打开等原生能力保留）
  await expect(f_menuItem(f), '链接右键不应出现自定义菜单').toHaveCount(0);
  await f.page.keyboard.press('Escape');
  // 预期 3：两组操作全程零页面错误（现状：链接右键抛 TypeError）
  assert.deepEqual(errors, [], '页签失配与链接右键全程零报错');
});

/**
 * 场景：EXPECT-03 工作区来源的文档引用指向工作区并带讨论要求。
 * 输入：planned 条目经真实 CLI 认领出工作区；在工作区条目目录写 test-cases.md；开发中档打开
 * 详情切用例页签，选中工作区独有正文右键点菜单项。
 * 预期：剪贴板逐字等于工作区版引用（文档/工作区/工作区文档三行都指工作区、讨论要求为工作区
 * 专用一段话、末尾恰一个 LF）。现状：菜单不出现。 单号：BUG-20261204-009。
 */
test('SC-05 工作区文档引用指向工作区并带讨论要求', async function testWorktreeReferencePointsToWorktree(t) {
  // 输入：planned 条目 + 真实认领工作区 + 工作区内新建用例文档
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], timerMock: true }));
  await f.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await f_mockAgent.call(['claim', a.id, '--by', f_OWNER]);
  const worktree = (await f_mockAgent.json(['show', a.id])).worktree;
  assert.ok(worktree?.path, '认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）');
  const file = path.join(worktree.path, 'agent-team-board', 'data', 'requirements', a.id, 'test-cases.md');
  liteFs.writeFileSync(file, '# 测试用例\n\n工作区独有讨论正文。\n');
  // 输入：推进轮询后到开发中档打开详情，切用例页签；选中工作区正文右键点「💬 讨论」
  await f.environment.timers.i_tickIntervals();
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('cases')).click();
  const paragraph = f.page.locator(i_SEL.docParagraph).filter({ hasText: '工作区独有讨论正文。' });
  await expect(paragraph, '工作区文档应直接可见').toBeVisible();
  await f_selectAll(paragraph);
  await paragraph.click({ button: 'right' });
  assert.equal(await f_menuCountWithGrace(f), 1, '右键应先弹出「💬 讨论」自定义菜单');
  await f_menuItem(f).click();
  // 预期 1：引用逐字等于工作区版格式——三行路径都在工作区、讨论要求为工作区专用段
  const expected = [
    '【文档讨论引用】',
    `${a.id} / test-cases.md 第 3 行`,
    `文档：${file}`,
    `工作区：${worktree.path}`,
    `工作区文档：${file}`,
    '原文：',
    '工作区独有讨论正文。',
    '',
    '【讨论要求】以该工作区里的代码和文档为准。若上方引用来自看板目录，先在工作区文档核对对应段落；确认后的修改写回该工作区，由条目流程统一停放或收口。',
  ].join('\n') + '\n';
  await expect.poll(() => i_clipboard(f), { message: '复制后剪贴板应为工作区版引用' }).not.toBe('');
  assert.equal(await i_clipboard(f), expected, '工作区来源引用应逐字等于删除前工作区版格式');
  // 预期 2：看板目录里的同名文档不被改动（引用只读）
  const boardFile = path.join(i_PROJECT_ROOT, 'agent-team-board', 'data', 'requirements', a.id, 'test-cases.md');
  assert.equal(liteFs.existsSync(boardFile), false, '复制引用不得在看板目录落盘新文件');
});

/**
 * 场景：EXPECT-05 自动复制失败降级手动复制弹窗，恢复后可重试。
 * 输入：剪贴板 writeText 注入 NotAllowedError、execCommand('copy') 注入 false；选中正文右键点
 * 菜单项；随后撤销故障再走一轮。
 * 预期：失败时提示「自动复制失败，请在弹出的文本框中手动复制」并弹出「手动复制讨论引用」框
 * （全文自动全选），剪贴板保留旧内容；恢复后重试成功。现状：菜单不出现，走不到复制分支。
 * 单号：BUG-20261204-009。
 */
test('SC-06 复制失败降级手动复制且恢复后可重试', async function testCopyFailureFallsBackToManualCopy(t) {
  // 输入：一个待接受条目；剪贴板预置旧内容作基线
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // REQ-20261208-005：预置旧内容改经剪贴板门面（t_mock 内存实现，不碰真实剪贴板）
  await liteBrowser.t_clipboard.t_mock({ text: '复制前的旧内容' });
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); }); // 本例装配的内存剪贴板随例卸载
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  const paragraph = f.page.locator(i_SEL.docParagraph).filter({ hasText: a.description });
  await f_selectAll(paragraph);
  await paragraph.click({ button: 'right' });
  // 输入：菜单打开后注入剪贴板故障（门面 writeError 令经门面的写入失败 + execCommand 降级也失败），点「💬 讨论」
  await liteBrowser.t_clipboard.t_mock({ text: '复制前的旧内容', writeError: new Error('剪贴板权限被拒绝') });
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
    assert.equal(await f_menuCountWithGrace(f), 1, '右键应先弹出「💬 讨论」自定义菜单');
    await f_menuItem(f).click();
    // 预期 1：错误态提示 + 手动复制弹窗（标题「手动复制讨论引用」，文本框为引用全文并全选）
    await expect(f.page.locator(i_SEL.toast), '失败应有错误态提示').toContainText('自动复制失败，请在弹出的文本框中手动复制');
    const box = f.page.locator('.modal-wrap.confirm-wrap .modal.confirm-box');
    await expect(box, '失败应弹出手动复制弹窗').toBeVisible();
    await expect(box.locator('.confirm-title'), '弹窗标题应为手动复制讨论引用').toHaveText('手动复制讨论引用');
    const readme = `# ${a.id} ${a.title}\n\n## 描述\n\n${a.description}\n\n## 验收标准\n\n- 页面操作符合预期。\n`;
    const expectedPath = path.join(i_PROJECT_ROOT, 'agent-team-board', 'data', 'requirements', a.id, 'README.md');
    const expected = f_expectedBoardRef({ id: a.id, name: 'README.md', lineLabel: `第 ${f_lineOf(readme, a.description)} 行`, path: expectedPath, text: a.description });
    const textarea = box.locator('textarea');
    await expect(textarea, '文本框应含引用全文且只读').toHaveValue(expected);
    assert.equal(await textarea.evaluate((el) => el.readOnly), true, '文本框应只读（防误改）');
    // 预期 2：故障期间剪贴板保留旧内容（不部分改写）
    assert.equal(await i_clipboard(f), '复制前的旧内容', '复制失败时剪贴板应保留旧内容');
    // 输入：点弹窗「关闭」
    await box.getByRole('button', { name: '关闭', exact: true }).click();
    // 预期 3：弹窗关闭，菜单也已收起
    await expect(box, '关闭后手动复制弹窗应移除').toHaveCount(0);
    await expect(f_menu(f), '点击菜单项后右键菜单应关闭').toHaveCount(0);
  } finally {
    await restore.evaluate((undo) => undo());
  }
  // 输入：撤销故障后重试——先卸载故障注入回透传（同 -qa SC-14 口径：断言/重试前 t_unmock，
  // 用例级清理仍由开例登记的 t.after 承担，不漏清），再重新选中、右键、点「💬 讨论」
  await liteBrowser.t_clipboard.t_unmock();
  await f_selectAll(paragraph);
  await paragraph.click({ button: 'right' });
  assert.equal(await f_menuCountWithGrace(f), 1, '右键应先弹出「💬 讨论」自定义菜单');
  await f_menuItem(f).click();
  // 预期 4：重试成功——剪贴板换成引用全文且提示已复制
  const readme = `# ${a.id} ${a.title}\n\n## 描述\n\n${a.description}\n\n## 验收标准\n\n- 页面操作符合预期。\n`;
  const expectedPath = path.join(i_PROJECT_ROOT, 'agent-team-board', 'data', 'requirements', a.id, 'README.md');
  const expected = f_expectedBoardRef({ id: a.id, name: 'README.md', lineLabel: `第 ${f_lineOf(readme, a.description)} 行`, path: expectedPath, text: a.description });
  await expect.poll(() => i_clipboard(f), { message: '重试后剪贴板应为引用全文' }).not.toBe('复制前的旧内容');
  assert.equal(await i_clipboard(f), expected, '恢复后重试应完整复制引用');
  await expect(f.page.locator(i_SEL.toast), '重试成功应提示已复制').toContainText('已复制 引用：README.md 第 5 行');
});
