// BUG-20261204-009 文档右键「💬 讨论」菜单：QA 补充用例（SC-07 起），只增用例、不改业务实现。
// 本文件接续 doc-ctx-menu-bug-20261204-009.test.mjs（SC-01～06），补的是规格里已有、但既有用例没走到的
// 路径和分支：不选文字按落点块取行范围、段内只选部分文字、列表选区、全部收起通道、视口贴边内收、
// 图片放行、Bug 条目两种路径、用例页签的文件名、剪贴板降级成功、切页签收起、工作区与看板目录不串源。
// 装配口径与 SC-01～06 相同：真实页面 + 生产前后端（i_openReqBoard），期望值只由种子文档推导。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { i_clipboard, i_openReqBoard, i_boardData, i_item, i_PROJECT_ROOT, i_runPollCycle } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_SEL, i_lane, i_openItem, i_drawerTab } from '../../lib/req-selectors.mjs';

const f_mockAgent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'ctx-qa';

// 私有：自定义菜单与菜单项（与 SC-01～06 同口径）
const f_menu = (f) => f.page.getByRole('menu');
const f_menuItem = (f) => f.page.getByRole('menuitem', { name: '💬 讨论', exact: true });

// 私有：打开详情并切到指定文档页签，等文档块标注渲染完成
async function f_openDocTab(f, id, tab = 'README.md') {
  await i_openItem(f, id);
  await f.page.locator(i_drawerTab(tab)).click();
  await f.page.locator(`${i_SEL.docView} [data-doc-start]`).first().waitFor({ timeout: 10_000 });
}

// 私有：清掉文字选区（「不选文字直接右键」用例的前置）
async function f_clearSelection(f) {
  await f.page.evaluate(() => window.getSelection().removeAllRanges());
}

// 私有：给同步弹出的菜单最多 2 秒宽限，再读菜单项当前计数——有无菜单由用例本体的 assert 判定
async function f_menuCountWithGrace(f) {
  await f.page.waitForFunction(() => Boolean(document.querySelector('[role="menuitem"]')), null, { timeout: 2000 }).catch(() => {});
  return f_menuItem(f).count();
}

// 私有：等容器的平滑滚动停下来——以「连续多帧滚动位置不变」为完成信号（逐帧观察，不按时间等待）。
// REQ-20261208-006 陷阱 2：page.clock 暂停后接管主世界 rAF——观察循环照常启动，帧推进由页面时钟供
// 给（平滑滚动本体走合成器实时进行，不依赖暂停的时钟）。
async function f_pageScrollSettled(f, scroller) {
  const settled = scroller.evaluate((el) => new Promise((resolve) => {
    let last = el.scrollTop, still = 0;
    const tick = () => {
      if (el.scrollTop === last) { if (++still >= 10) { resolve(true); return; } } else { still = 0; last = el.scrollTop; }
      requestAnimationFrame(tick);
    };
    tick();
  }));
  await f.page.clock.runFor(1_000);
  await settled;
}

// 私有：右键并确认菜单弹出，返回菜单当前外框
async function f_rightClickOpen(f, target) {
  await target.click({ button: 'right' });
  assert.equal(await f_menuCountWithGrace(f), 1, '右键应弹出「💬 讨论」自定义菜单');
  const box = await f_menu(f).boundingBox();
  assert.ok(box, '菜单应有外框');
  return box;
}

// 私有：剪贴板预置旧内容（REQ-20261208-005：经剪贴板门面 t_mock 内存实现，并登记随例卸载）
async function f_presetClipboard(t, f, text = '复制前的旧内容') {
  await liteBrowser.t_clipboard.t_mock({ text });
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); }); // 本例装配的内存剪贴板随例卸载
  assert.equal(await i_clipboard(f), text, '操作前剪贴板应为预置旧内容（基线）');
}

// 私有：等剪贴板离开旧值后读回全文
async function f_readCopied(f, previous) {
  await expect.poll(() => i_clipboard(f), { message: '复制后剪贴板应离开旧值' }).not.toBe(previous);
  return i_clipboard(f);
}

// 私有：把元素全文置为 Range 选区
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

// 私有：经 lite-browser 事件观察门面记录 contextmenu 最终有没有被页面阻止默认行为
// （window 冒泡监听后跑，读到的 defaultPrevented 即页面处理结果；REQ-20261208-005 起不再
// 自装 window 监听器与临时对象），并登记随例停观察清账本。
// 读取为「读即清账」（t_calls 后 t_reset，对齐原 window.__qaCtxPrevented.splice(0) 的语义）：
// 每次读取返回自上次读取以来的事件，多段输入的逐段断言互不串账。
async function f_watchDefaultPrevented(t, f) {
  await liteBrowser.t_events.t_watch(['contextmenu']);
  t.after(async () => { await liteBrowser.t_events.t_unwatch(); }); // 本例装配的观察随例停止并清账本
  return async () => {
    const calls = await liteBrowser.t_events.t_calls();
    await liteBrowser.t_events.t_reset();
    return calls.map((call) => call.defaultPrevented);
  };
}

// 私有：非工作区引用的删除前逐字格式（与 SC-01～06 文件内模板同口径）
function f_expectedBoardRef({ id, name, lineLabel, path, text }) {
  const lines = ['【文档讨论引用】', `${id} / ${name} ${lineLabel}`, `文档：${path}`];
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

// 私有：工作区版引用的删除前逐字格式（工作区两行 + 工作区专用讨论要求一段话）
function f_expectedWorktreeRef({ id, name, lineLabel, document, root, text }) {
  const lines = ['【文档讨论引用】', `${id} / ${name} ${lineLabel}`, `文档：${document}`, `工作区：${root}`, `工作区文档：${document}`];
  if (text != null && text !== '') lines.push('原文：', text);
  lines.push('', '【讨论要求】以该工作区里的代码和文档为准。若上方引用来自看板目录，先在工作区文档核对对应段落；确认后的修改写回该工作区，由条目流程统一停放或收口。');
  return lines.join('\n') + '\n';
}

// 私有：注入剪贴板故障——只令门面写入失败（页面生产代码经门面写剪贴板，门面拒绝即触发页面
// 既定的 execCommand 降级；门面不接管 execCommand，降级通道保持浏览器原生）。
async function f_injectWriteTextRejection() {
  await liteBrowser.t_clipboard.t_mock({ writeError: new Error('剪贴板权限被拒绝') });
}

// 种子文档（多块类型；行号是物理行，1 基）：1 标题 / 3 二级标题 / 5–6 两行段落 / 8–9 列表 /
// 11 引用 / 13–15 表格 / 17 图片 / 19 分隔线 / 21 尾段
function f_richDoc(title) {
  return [
    `# ${title}`, '', '## 描述', '', '第一行正文', '第二行正文', '', '- 项目一', '- 项目二', '', '> 引用一', '',
    '| 甲 | 乙 |', '| - | - |', '| 1 | 2 |', '', '![配图](/static/qa-a.png)', '', '---', '', '尾部段落', '',
  ].join('\n');
}

const f_boardDocPath = (id, name = 'README.md') => path.join(i_PROJECT_ROOT, 'agent-team-board', 'data', 'requirements', id, name);

/**
 * 场景：EXPECT-02 不选文字直接右键，按落点块的行范围出引用（规格：未选中时按落点块的行范围）。
 * 输入：多块文档；分别在单行标题、两行段落、列表块上不选文字右键并点「💬 讨论」。
 * 预期：引用第二行为落点块的行范围（单行「第 3 行」、跨行「第 5–6 行」「第 8–9 行」）；没有选中文字时
 * 不出现「原文：」行；文件名是页签背后的 README.md。单号：BUG-20261204-009。
 */
test('SC-07 不选文字右键按落点块取行范围且不带原文', async function testNoSelectionUsesBlockRangeWithoutQuote(t) {
  const a = i_item(1, { docs: { 'README.md': f_richDoc('多块文档') } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await f_presetClipboard(t, f);
  await f_openDocTab(f, a.id);
  const view = f.page.locator(i_SEL.docView);
  const cases = [
    { target: view.locator('h2').filter({ hasText: '描述' }), lineLabel: '第 3 行' },
    { target: view.locator('p').filter({ hasText: '第一行正文' }), lineLabel: '第 5–6 行' },
    { target: view.locator('ul'), lineLabel: '第 8–9 行' },
  ];
  let previous = '复制前的旧内容';
  for (const [index, item] of cases.entries()) {
    // 输入：清掉上一轮可能残留的选区，直接在块上右键
    await f_clearSelection(f);
    await f_rightClickOpen(f, item.target);
    await f_menuItem(f).click();
    // 预期：行范围 = 落点块；无「原文：」行；讨论要求段紧跟文档路径
    const copied = await f_readCopied(f, previous);
    const lines = copied.split('\n');
    assert.equal(lines[1], `${a.id} / README.md ${item.lineLabel}`, `第 ${index + 1} 次右键的行范围应为落点块 ${item.lineLabel}`);
    assert.equal(lines[2], `文档：${f_boardDocPath(a.id)}`, '文档路径应为看板目录里的 README.md');
    assert.equal(lines.includes('原文：'), false, '没有选中文字时不应出现「原文：」行');
    assert.equal(copied, f_expectedBoardRef({ id: a.id, name: 'README.md', lineLabel: item.lineLabel, path: f_boardDocPath(a.id), text: null }), '引用应逐字等于删除前格式');
    await expect(f.page.locator(i_SEL.toast), '成功提示应带落点块行范围').toContainText(`已复制 引用：README.md ${item.lineLabel}`);
    previous = copied;
  }
});

/**
 * 场景：EXPECT-02 段内只选部分文字时行号精确到所选行；列表里选文字时取整块覆盖范围。
 * 输入：两行段落里只选「行」到「第二行正文」结尾；再全选两行列表块。
 * 预期：段落选区为「第 5–6 行」且原文是所选文字；列表选区为「第 8–9 行」且原文含两个列表项文字、
 * 原文与讨论要求段之间空一行。单号：BUG-20261204-009。
 */
test('SC-08 段内部分选区与列表选区的行范围', async function testPartialParagraphAndListSelection(t) {
  const a = i_item(1, { docs: { 'README.md': f_richDoc('多块文档') } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await f_presetClipboard(t, f);
  await f_openDocTab(f, a.id);
  const view = f.page.locator(i_SEL.docView);
  // 输入①：两行段落里，从「第一行正文」的第 3 个字起选到段落末尾
  const paragraph = view.locator('p').filter({ hasText: '第一行正文' });
  const partialText = await paragraph.evaluate((el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    const range = document.createRange();
    range.setStart(nodes[0], 2);
    range.setEnd(nodes[nodes.length - 1], nodes[nodes.length - 1].length);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return selection.toString();
  });
  await paragraph.click({ button: 'right' });
  assert.equal(await f_menuCountWithGrace(f), 1, '段落选区右键应弹出「💬 讨论」自定义菜单');
  await f_menuItem(f).click();
  // 预期①：行范围从所选的行起算到段落末行，原文是实际选中的文字
  const partial = await f_readCopied(f, '复制前的旧内容');
  assert.equal(partial.split('\n')[1], `${a.id} / README.md 第 5–6 行`, '段内部分选区应为所选行范围 第 5–6 行');
  assert.equal(partial, f_expectedBoardRef({ id: a.id, name: 'README.md', lineLabel: '第 5–6 行', path: f_boardDocPath(a.id), text: partialText }), '段内部分选区引用应逐字等于删除前格式');
  // 输入②：全选两行列表块后右键
  await f_selectAll(view.locator('ul'));
  await view.locator('ul').click({ button: 'right' });
  assert.equal(await f_menuCountWithGrace(f), 1, '列表选区右键应弹出「💬 讨论」自定义菜单');
  await f_menuItem(f).click();
  // 预期②：列表按整块覆盖 第 8–9 行；原文含两个列表项；空行后接讨论要求
  const listed = await f_readCopied(f, partial);
  const lines = listed.split('\n');
  assert.equal(lines[1], `${a.id} / README.md 第 8–9 行`, '列表选区应取整块覆盖范围 第 8–9 行');
  const quoteStart = lines.indexOf('原文：') + 1;
  const requirementStart = lines.indexOf('【讨论要求】请在本轮及后续讨论中遵守：');
  assert.ok(quoteStart > 0 && requirementStart > quoteStart, '列表引用应有原文行和讨论要求段');
  assert.equal(lines[requirementStart - 1], '', '原文与讨论要求段之间应空一行');
  const quote = lines.slice(quoteStart, requirementStart - 1).join('\n');
  assert.ok(quote.includes('项目一') && quote.includes('项目二'), '列表引用的原文应含所选的两个列表项');
  assert.equal(lines[2], `文档：${f_boardDocPath(a.id)}`, '文档路径应为看板目录里的 README.md');
});

/**
 * 场景：EXPECT-01 菜单的全部收起通道——点菜单外部、文档区滚动、视口变化都会关闭且不复制；
 * 在另一处再次右键时旧菜单关闭、新菜单位置跟随（不叠加第二个菜单）。
 * 输入：长文档（抽屉正文区可滚动）；依次做「换一处右键 → 点外部 → 右键后在文档上滚动 → 右键后改视口」。
 * 预期：每次收起后菜单计数 0；重复右键时 role=menu 始终只有 1 个且外框位置变了；剪贴板保持旧值；
 * 全程零页面错误。单号：BUG-20261204-009。
 */
test('SC-09 点外部滚动视口变化收起菜单且重复右键不叠加', async function testCloseChannelsAndReopenFollows(t) {
  const paragraphs = Array.from({ length: 60 }, (_, n) => `第 ${n + 1} 段用于滚动的正文。`).join('\n\n');
  const a = i_item(1, { docs: { 'README.md': `# 长文档\n\n${paragraphs}\n` } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await f_presetClipboard(t, f);
  const errors = f_watchPageErrors(f, t);
  await f_openDocTab(f, a.id);
  const view = f.page.locator(i_SEL.docView);
  const scrollable = await f.page.locator('.drawer-body').evaluate((el) => el.scrollHeight > el.clientHeight);
  assert.ok(scrollable, '前置：长文档应让抽屉正文区可滚动');
  const near = view.locator('p').filter({ hasText: '第 1 段' });
  const far = view.locator('p').filter({ hasText: '第 3 段' });
  // 输入①：先在一处右键，再到另一处右键
  const first = await f_rightClickOpen(f, near);
  const second = await f_rightClickOpen(f, far);
  // 预期①：仍然只有一个菜单，位置跟着新落点走
  assert.equal(await f_menu(f).count(), 1, '再次右键应先关旧菜单，不叠加第二个菜单');
  assert.ok(second.x !== first.x || second.y !== first.y, '再次右键后菜单位置应跟随新落点');
  // 输入②：点菜单外部（抽屉标题）
  await f.page.locator(i_SEL.drawerHeadTitle).click();
  await expect(f_menu(f), '点击菜单外部应收起菜单').toHaveCount(0);
  // 输入③：右键后在文档区滚动
  await f_rightClickOpen(f, far);
  const scrolledFrom = await f.page.locator('.drawer-body').evaluate((el) => el.scrollTop);
  await view.hover();
  await f.page.mouse.wheel(0, 300);
  await expect.poll(() => f.page.locator('.drawer-body').evaluate((el) => el.scrollTop), { message: '前置：滚轮应让抽屉正文区滚动' }).toBeGreaterThan(scrolledFrom);
  await expect(f_menu(f), '文档区滚动应收起菜单').toHaveCount(0);
  // 前置：等平滑滚动停下来（连续多帧位置不变）——下一步右键的落点须静止在视野内，点击自身不再触发滚动。
  // 滚轮滚动是带动画的：滚动未停就右键，迟到的滚动事件会在菜单弹出后把它收起
  await f_pageScrollSettled(f, f.page.locator('.drawer-body'));
  // 输入④：右键后改变视口大小（落点取滚动后仍在视野内的段落，点击不需要再滚动）
  await f_rightClickOpen(f, view.locator('p').filter({ hasText: '第 12 段' }));
  await f.page.setViewportSize({ width: 1100, height: 800 });
  await expect(f_menu(f), '视口变化应收起菜单').toHaveCount(0);
  // 预期②：四组收起都不执行复制；全程零页面错误
  assert.equal(await i_clipboard(f), '复制前的旧内容', '各收起通道都不应写剪贴板');
  assert.deepEqual(errors, [], '收起通道全程页面零报错');
});

/**
 * 场景：EXPECT-01 菜单贴近视口右缘、下缘时自动内收，完整落在视口内且距边至少 8px（界面设计口径）。
 * 输入：在正文段落上按右下角贴边坐标（视口右缘、下缘各留 2px）触发右键。
 * 预期：菜单四边都在视口内，且与右缘、下缘、左缘、上缘的距离都不小于 8px。单号：BUG-20261204-009。
 */
test('SC-10 菜单贴近视口右下缘时内收且距边至少 8px', async function testViewportEdgeInsetKeepsEightPixelMargin(t) {
  const a = i_item(1);
  const f = await i_openReqBoard(t, i_boardData({ items: [a], viewport: { width: 900, height: 700 } }));
  await f_openDocTab(f, a.id);
  const paragraph = f.page.locator(i_SEL.docParagraph).filter({ hasText: a.description });
  // 输入：按贴边坐标在段落上触发右键（坐标取视口右缘、下缘各留 2px）
  await paragraph.evaluate((el) => {
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: window.innerWidth - 2, clientY: window.innerHeight - 2, button: 2 }));
  });
  assert.equal(await f_menuCountWithGrace(f), 1, '贴边右键也应弹出「💬 讨论」自定义菜单');
  // 预期：四边都在视口内，距边不小于 8px（设计：右缘、下缘内收后距边至少 8px；左侧、上方下限同为 8px）
  const box = await f_menu(f).boundingBox();
  const viewport = f.page.viewportSize();
  assert.ok(box, '菜单应有外框');
  const gaps = { right: viewport.width - (box.x + box.width), bottom: viewport.height - (box.y + box.height), left: box.x, top: box.y };
  assert.ok(Object.values(gaps).every((gap) => gap >= 8), `菜单距视口四边都应不小于 8px，实际 ${JSON.stringify(gaps)}`);
});

/**
 * 场景：EXPECT-04 文档页签里右键图片放行原生菜单，全程零报错；放行时不阻止默认行为，
 * 出菜单时才阻止（原生菜单与自定义菜单互斥）。
 * 输入：先在图片上右键，再在正文段落上右键。
 * 预期：图片右键后菜单计数 0、contextmenu 默认行为未被阻止；正文右键后菜单计数 1、默认行为被阻止；
 * 零页面错误。单号：BUG-20261204-009。
 */
test('SC-11 图片右键放行原生且不阻止默认行为', async function testImageRightClickPassesThrough(t) {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jGd0AAAAASUVORK5CYII=', 'base64');
  const a = i_item(1, { docs: { 'README.md': f_richDoc('多块文档').replace('![配图](/static/qa-a.png)', '![配图](attachments/qa-a.png)') } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed: (filesystem) => { filesystem.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/${a.id}/attachments/qa-a.png`, png); } }));
  const errors = f_watchPageErrors(f, t);
  await f_openDocTab(f, a.id);
  const prevented = await f_watchDefaultPrevented(t, f);
  const image = f.page.locator(`${i_SEL.docView} img[alt="配图"]`);
  await expect(image, '文档里的图片应渲染为 img 元素').toHaveCount(1);
  // 输入①：图片上右键
  await image.click({ button: 'right' });
  await expect(f_menuItem(f), '图片右键不应出现自定义菜单').toHaveCount(0);
  // 预期①：自定义菜单不出现，原生右键能力保留（默认行为未被阻止）
  assert.deepEqual(await prevented(), [false], '图片右键应放行原生菜单（不阻止默认行为）');
  // 输入②：正文段落上右键
  await f.page.locator(i_SEL.docParagraph).filter({ hasText: '第一行正文' }).click({ button: 'right' });
  // 预期②：出自定义菜单并阻止原生菜单
  assert.equal(await f_menuCountWithGrace(f), 1, '正文右键应弹出「💬 讨论」自定义菜单');
  assert.deepEqual(await prevented(), [true], '出自定义菜单时应阻止原生菜单');
  await f.page.keyboard.press('Escape');
  await expect(f_menu(f), 'Esc 应关闭菜单').toHaveCount(0);
  assert.deepEqual(errors, [], '图片右键与正文右键全程页面零报错');
});

/**
 * 场景：EXPECT-02 / EXPECT-04 Bug 详情与需求详情同口径——独立 Bug 与归属需求的 Bug 两种引用路径。
 * 输入：一个独立 Bug、一个归属需求的 Bug；分别在 Bug 详情的说明页签选中描述右键点「💬 讨论」。
 * 预期：独立 Bug 路径为 agent-team-board/data/bugs/<ID>/README.md；归属 Bug 路径为
 * agent-team-board/data/requirements/<父需求ID>/bugs/<ID>/README.md；行号为描述所在行、零页面错误。
 * 单号：BUG-20261204-009。
 */
test('SC-12 Bug 详情右键出菜单且独立与归属两种路径正确', async function testBugDrawerReferencePathMatrix(t) {
  const req = i_item(1);
  const childBug = i_item(2, { id: 'BUG-20261001-002', type: 'bug', parent: req.id, title: '归属需求的缺陷' });
  const loneBug = i_item(3, { id: 'BUG-20261001-003', type: 'bug', title: '独立缺陷' });
  const f = await i_openReqBoard(t, i_boardData({ items: [req, childBug, loneBug] }));
  await f_presetClipboard(t, f);
  const errors = f_watchPageErrors(f, t);
  const cases = [
    { item: loneBug, rel: ['bugs', 'BUG-20261001-003'] },
    { item: childBug, rel: ['requirements', req.id, 'bugs', 'BUG-20261001-002'] },
  ];
  let previous = '复制前的旧内容';
  for (const entry of cases) {
    // 输入：打开 Bug 详情说明页签，选中描述右键
    await f_openDocTab(f, entry.item.id);
    const paragraph = f.page.locator(i_SEL.docParagraph).filter({ hasText: entry.item.description });
    await f_selectAll(paragraph);
    await f_rightClickOpen(f, paragraph);
    await f_menuItem(f).click();
    // 预期：路径按条目形态取真实磁盘位置；行号为描述行；逐字等于删除前格式
    const readme = `# ${entry.item.id} ${entry.item.title}\n\n## 现象\n\n${entry.item.description}\n\n## 验收标准\n\n- 页面操作符合预期。\n`;
    const line = readme.split('\n').indexOf(entry.item.description) + 1;
    const expectedPath = path.join(i_PROJECT_ROOT, 'agent-team-board', 'data', ...entry.rel, 'README.md');
    const copied = await f_readCopied(f, previous);
    assert.equal(copied, f_expectedBoardRef({ id: entry.item.id, name: 'README.md', lineLabel: `第 ${line} 行`, path: expectedPath, text: entry.item.description }), `${entry.item.id} 的引用路径与行号应按条目形态取值`);
    await expect(f.page.locator(i_SEL.toast), 'Bug 详情复制成功也应提示已复制').toContainText(`已复制 引用：README.md 第 ${line} 行`);
    previous = copied;
  }
  assert.deepEqual(errors, [], 'Bug 详情右键复制全程页面零报错');
});

/**
 * 场景：EXPECT-02 文件名是页签背后的实际 Markdown 文件，不是页签显示名——用例页签写 test-cases.md，
 * 且行号等于所选文字在源文件里的真实行号（用例页签渲染时会处理首标题，行号不得偏移）。
 * 输入：看板目录里带 test-cases.md 的需求；切「测试用例」页签选中一段正文右键点「💬 讨论」。
 * 预期：引用第二行为「<条目号> / test-cases.md 第 3 行」，文档路径以 test-cases.md 结尾，原文为所选正文。
 * 单号：BUG-20261204-009。
 */
test('SC-13 用例页签引用写 test-cases.md 且行号不偏移', async function testCasesTabUsesRealFileNameAndLine(t) {
  const a = i_item(1, { docs: { 'test-cases.md': '# 测试用例\n\n用例正文甲\n\n用例正文乙\n' } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await f_presetClipboard(t, f);
  await f_openDocTab(f, a.id, 'cases');
  const paragraph = f.page.locator(i_SEL.docParagraph).filter({ hasText: '用例正文甲' });
  await expect(paragraph, '用例页签应显示看板目录的 test-cases.md').toBeVisible();
  await f_selectAll(paragraph);
  await f_rightClickOpen(f, paragraph);
  await f_menuItem(f).click();
  // 预期：文件名 test-cases.md；行号是源文件真实行（正文甲在第 3 行）；原文为所选正文
  const copied = await f_readCopied(f, '复制前的旧内容');
  assert.equal(copied, f_expectedBoardRef({ id: a.id, name: 'test-cases.md', lineLabel: '第 3 行', path: f_boardDocPath(a.id, 'test-cases.md'), text: '用例正文甲' }), '用例页签引用应写 test-cases.md 且行号为真实行');
  // 预期：提示条写实际文件名（读取提示条当前文字交 assert 判定，红灯必须是断言失败）
  const toastText = (await f.page.locator(i_SEL.toast).textContent()) ?? '';
  assert.ok(toastText.includes('已复制 引用：test-cases.md 第 3 行'), `成功提示应写实际文件名 test-cases.md，实际「${toastText}」`);
});

/**
 * 场景：EXPECT-05 剪贴板首选拒绝、execCommand 降级成功时按成功处理（只有两条路都失败才降级手动复制）。
 * 输入：writeText 抛 NotAllowedError、execCommand('copy') 保持浏览器原生；选中正文右键点「💬 讨论」。
 * 预期：提示「已复制 引用：README.md 第 5 行」；不弹「手动复制讨论引用」；剪贴板换成引用全文；
 * 撤销注入后 writeText 恢复为原生方法。单号：BUG-20261204-009。
 */
test('SC-14 首选复制被拒但降级复制成功时按成功处理', async function testFallbackCopySuccessIsReportedAsCopied(t) {
  const a = i_item(1);
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await f_presetClipboard(t, f);
  await f_openDocTab(f, a.id);
  const paragraph = f.page.locator(i_SEL.docParagraph).filter({ hasText: a.description });
  await f_selectAll(paragraph);
  await f_rightClickOpen(f, paragraph);
  // 输入：故障注入（门面写入失败；门面不接管 execCommand，降级通道保持浏览器原生）
  await f_injectWriteTextRejection();
  // 输入：故障注入后点「💬 讨论」
  await f_menuItem(f).click();
  // 预期：降级成功按成功反馈，不弹手动复制框
  await expect(f.page.locator(i_SEL.toast), '降级复制成功应提示已复制').toContainText('已复制 引用：README.md 第 5 行');
  await expect(f.page.locator('.modal.confirm-box'), '降级复制成功不应弹手动复制框').toHaveCount(0);
  // 预期：降级通道（execCommand）写的是真实剪贴板——卸载内存剪贴板回到透传后读取即为注入撤销的证据
  await liteBrowser.t_clipboard.t_unmock();
  const readme = `# ${a.id} ${a.title}\n\n## 描述\n\n${a.description}\n\n## 验收标准\n\n- 页面操作符合预期。\n`;
  const expected = f_expectedBoardRef({ id: a.id, name: 'README.md', lineLabel: '第 5 行', path: f_boardDocPath(a.id), text: a.description });
  assert.equal(await i_clipboard(f), expected, '降级复制成功时剪贴板应为引用全文（读到真实剪贴板即注入已撤销）');
});

/**
 * 场景：EXPECT-01 菜单打开期间切换抽屉页签，菜单收起且不执行复制；收起后再右键可正常再开。
 * 输入：说明页签右键出菜单 → 点「基本信息」页签 → 回说明页签再右键。
 * 预期：切页签后菜单计数 0、剪贴板仍是旧内容、零页面错误；回来再右键菜单计数 1。
 * 单号：BUG-20261204-009。
 */
test('SC-15 菜单打开时切换页签会收起且不复制', async function testTabSwitchClosesMenuWithoutCopy(t) {
  const a = i_item(1);
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await f_presetClipboard(t, f);
  const errors = f_watchPageErrors(f, t);
  await f_openDocTab(f, a.id);
  const paragraph = f.page.locator(i_SEL.docParagraph).filter({ hasText: a.description });
  // 输入①：右键出菜单后点「基本信息」页签
  await f_rightClickOpen(f, paragraph);
  await f.page.locator('[data-tab="info"]').click();
  await expect(f.page.locator(i_SEL.drawerInfoPane), '应切到基本信息页签').toBeVisible();
  // 预期①：菜单收起、不复制
  await expect(f_menu(f), '切换页签应收起菜单').toHaveCount(0);
  assert.equal(await i_clipboard(f), '复制前的旧内容', '切换页签收起菜单不应写剪贴板');
  // 输入②：回说明页签再右键
  await f.page.locator(i_drawerTab('README.md')).click();
  await f.page.locator(`${i_SEL.docView} [data-doc-start]`).first().waitFor({ timeout: 10_000 });
  await f_clearSelection(f);
  await f_rightClickOpen(f, paragraph);
  await f.page.keyboard.press('Escape');
  // 预期②：可正常再开；全程零页面错误
  await expect(f_menu(f), 'Esc 应关闭菜单').toHaveCount(0);
  assert.deepEqual(errors, [], '切页签与再开菜单全程页面零报错');
});

/**
 * 场景：EXPECT-03 看板目录与工作区两边内容不同时，引用的路径和「原文」取当前显示的那一边，不串源。
 * 输入：已认领条目（有工作区）；工作区与看板目录的说明不同。先在默认显示的工作区说明上复制；
 * 点「切回看板目录」后在看板说明上复制；再切回工作区复制。
 * 预期：工作区侧的「文档：」是工作区路径、原文是工作区正文；看板侧的「文档：」是看板目录路径、原文是
 * 看板正文；两侧都带工作区两行与工作区专用讨论要求（删除前实现口径）；切回工作区后路径回到工作区。
 * 单号：BUG-20261204-009。
 */
test('SC-16 工作区与看板目录两边内容不同时引用不串源', async function testWorktreeAndBoardSourcesNotMixed(t) {
  const worktreeBody = '工作区里的描述内容：尚未合回的版本。';
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], pageClock: true }));
  await f_presetClipboard(t, f);
  await f_mockAgent.call(['claim', a.id, '--by', f_OWNER]);
  const worktree = (await f_mockAgent.json(['show', a.id])).worktree;
  assert.ok(worktree?.path, '认领后 atb show --json 应给出工作区路径');
  const worktreeReadme = path.join(worktree.path, 'agent-team-board', 'data', 'requirements', a.id, 'README.md');
  liteFs.writeFileSync(worktreeReadme, `# ${a.id} ${a.title}\n\n## 描述\n\n${worktreeBody}\n\n## 验收标准\n\n- 文档内容符合预期。\n`);
  // 输入①：默认显示工作区说明，选中正文右键复制
  await i_runPollCycle(f);
  await i_lane(f, 'developing');
  await f_openDocTab(f, a.id);
  const switchButton = f.page.locator('#drawer [data-wt-switch]');
  const notice = f.page.locator('#drawer [data-wt-notice="active"]');
  await expect(notice, '有工作区时默认显示工作区内容').toBeVisible();
  const worktreeParagraph = f.page.locator(i_SEL.docParagraph).filter({ hasText: worktreeBody });
  await f_selectAll(worktreeParagraph);
  await f_rightClickOpen(f, worktreeParagraph);
  await f_menuItem(f).click();
  // 预期①：路径与原文都来自工作区
  const fromWorktree = await f_readCopied(f, '复制前的旧内容');
  assert.equal(fromWorktree, f_expectedWorktreeRef({ id: a.id, name: 'README.md', lineLabel: '第 5 行', document: worktreeReadme, root: worktree.path, text: worktreeBody }), '工作区侧引用的路径与原文应取工作区');
  // 输入②：切回看板目录，在看板说明上复制
  await switchButton.click();
  await expect(notice, '切回看板目录后常驻提示应消失').toHaveCount(0);
  const boardParagraph = f.page.locator(i_SEL.docParagraph).filter({ hasText: a.description });
  await expect(boardParagraph, '切回后应显示看板目录的说明').toBeVisible();
  await f_clearSelection(f);
  await f_selectAll(boardParagraph);
  await f_rightClickOpen(f, boardParagraph);
  await f_menuItem(f).click();
  // 预期②：路径与原文都来自看板目录；工作区两行仍在（删除前实现：条目有工作区即带）
  const fromBoard = await f_readCopied(f, fromWorktree);
  const expectedBoard = [
    '【文档讨论引用】',
    `${a.id} / README.md 第 5 行`,
    `文档：${f_boardDocPath(a.id)}`,
    `工作区：${worktree.path}`,
    `工作区文档：${worktreeReadme}`,
    '原文：',
    a.description,
    '',
    '【讨论要求】以该工作区里的代码和文档为准。若上方引用来自看板目录，先在工作区文档核对对应段落；确认后的修改写回该工作区，由条目流程统一停放或收口。',
  ].join('\n') + '\n';
  assert.equal(fromBoard, expectedBoard, '看板侧引用的路径与原文应取看板目录，不串成工作区内容');
  // 输入③：再切回工作区复制
  await switchButton.click();
  await expect(notice, '再切一次应回到工作区内容').toBeVisible();
  await expect(worktreeParagraph, '应重新显示工作区说明').toBeVisible();
  await f_clearSelection(f);
  await f_selectAll(worktreeParagraph);
  await f_rightClickOpen(f, worktreeParagraph);
  await f_menuItem(f).click();
  // 预期③：路径回到工作区
  assert.equal(await f_readCopied(f, fromBoard), fromWorktree, '切回工作区后引用路径应回到工作区');
});
