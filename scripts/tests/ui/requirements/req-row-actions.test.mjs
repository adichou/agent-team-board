// 需求列表行内操作真实页面用例：行操作四按钮（复制图标 → 接受 → 修改 → 删除）平铺单行、
// 仅 submitted 档渲染动作按钮、极窄容器操作区局部横向滚动不折行、详情抽屉头部与 Bug 子项
// 分别使用图标和文字复制按钮，操作真实写入剪贴板。用例注释格式：用例上方一行
// 「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { i_openBoard, i_boardData, i_item, i_itemDirectory, i_BOARD_ROOT, i_clipboard } from '../../lib/lite-board.mjs';
import { i_row, i_lane, i_openItem, i_SEL } from '../../lib/req-selectors.mjs';

/** 场景：submitted 行操作区按钮固定顺序与信息区无复制——复制(图标) → 接受 → 修改 → 删除
 * 依次渲染于同一 .row-acts，单号信息区不再内嵌复制按钮。
 * 输入：【数据】一个 submitted 条目；【界面】看板列表看该行操作区与信息区。
 * 预期：操作区恰四个按钮且顺序 复制 → 接受 → 修改 → 删除；信息区无复制按钮，操作区复制入口为
 * 图标模式（aria-label 复制单号）。
 * 单号：REQ-20260910-006（来源 req-row-actions-inline.test.mjs）。 */
test('SC-REQ-ROW-01 行内按钮顺序与信息区无复制', async function test_SC_REQ_ROW_01_行内按钮顺序与信息区无复制(t) {
  // 输入：一个 submitted 条目
  const items = [i_item(1)];
  const f = await i_openBoard(t, i_boardData({ items }));
  const acts = i_row(f, items[0].id).locator('.row-acts .btn');
  // 预期 1：操作区恰四个按钮，DOM 顺序为 复制 → 接受 → 修改 → 删除
  const order = await acts.evaluateAll((els) => els.map((el) => el.getAttribute('data-copy-id') != null
    ? 'copy' : el.getAttribute('data-accept-id') != null ? 'accept'
    : el.getAttribute('data-rename-id') != null ? 'rename' : el.hasAttribute('data-delete-id') ? 'delete' : 'other'));
  assert.deepEqual(order, ['copy', 'accept', 'rename', 'delete'], '按钮顺序应为 复制 → 接受 → 修改 → 删除');
  // 预期 2：信息区（单号 .item-id）无复制按钮，复制入口只在操作区且为图标模式
  await expect(i_row(f, items[0].id).locator('.item-id [data-copy-id]'), "信息区（单号 .item-id）无复制按钮，复制入口只在操作区且为图标模式：t_row(f, items[0].id).locator('.item-id [data-copy-id]')").toHaveCount(0);
  await expect(i_row(f, items[0].id).locator('.row-acts [data-copy-id]'), "信息区（单号 .item-id）无复制按钮，复制入口只在操作区且为图标模式：t_row(f, items[0].id).locator('.row-acts [data-copy-id]')")
    .toHaveAttribute('aria-label', `复制单号 ${items[0].id}`);
});

/** 场景：接受/修改/删除仅 submitted 档渲染——非 submitted 行操作区只剩复制按钮。
 * 输入：【数据】submitted 与 accepted 条目各一；【界面】分别在待接受档与已接受档看行操作区。
 * 预期：submitted 行有接受/修改/删除；accepted 行操作区仅剩复制按钮（无接受/修改/删除）。
 * 单号：REQ-20260910-006（来源 req-row-actions-inline.test.mjs）。 */
test('SC-REQ-ROW-02 动作按钮仅 submitted 渲染', async function test_SC_REQ_ROW_02_动作按钮仅_submitted_渲染(t) {
  // 输入：submitted 与 accepted 条目各一
  const items = [i_item(1), i_item(2, { status: 'accepted' })];
  const f = await i_openBoard(t, i_boardData({ items }));
  // 预期 1：submitted 行有接受/修改/删除
  await expect(i_row(f, items[0].id).locator('[data-accept-id]'), "submitted 行有接受/修改/删除：t_row(f, items[0].id).locator('[data-accept-id]')").toHaveCount(1);
  // 输入：切到已接受档
  await i_lane(f, 'accepted');
  // 预期 2：accepted 行操作区仅剩复制按钮（无接受/修改/删除）
  const acceptedRow = i_row(f, items[1].id);
  await expect(acceptedRow.locator('.row-acts .btn'), "accepted 行操作区仅剩复制按钮（无接受/修改/删除）：acceptedRow.locator('.row-acts .btn')").toHaveCount(1);
  await expect(acceptedRow.locator('.row-acts .btn[data-copy-id]'), "accepted 行操作区仅剩复制按钮（无接受/修改/删除）：acceptedRow.locator('.row-acts .btn[data-copy-id]')").toHaveCount(1);
  await expect(acceptedRow.locator('[data-accept-id], [data-rename-id], [data-delete-id]'), "accepted 行操作区仅剩复制按钮（无接受/修改/删除）：acceptedRow.locator('[data-accept-id], [data-rename-id], [data-delete-id]')").toHaveCount(0);
});

/** 场景：极窄容器操作区为不可拆分单行——nowrap 不内换行、max-width 100% 不撑破卡片、
 * 溢出由局部横向滚动承接（scrollWidth > clientWidth），四按钮保持同一行。
 * 输入：【数据】submitted 条目；【界面】320×600 窄视口看行操作区。
 * 预期：操作区 nowrap 不换行、整体不压缩、上限 100%、溢出局部横向滚动；四按钮同一行；页面不
 * 产生整体横向溢出。
 * 单号：REQ-20260910-006（来源 req-row-actions-inline.test.mjs）。 */
test('SC-REQ-ROW-03 极窄容器操作区单行局部滚动', async function test_SC_REQ_ROW_03_极窄容器操作区单行局部滚动(t) {
  // 输入：submitted 条目 + 窄视口（320px 手机宽度）
  const items = [i_item(1)];
  const f = await i_openBoard(t, i_boardData({ items }), { viewport: { width: 320, height: 600 } });
  const acts = i_row(f, items[0].id).locator('.row-acts');
  // 预期 1：操作区样式口径——nowrap 不换行、整体不压缩、上限 100%、溢出局部横向滚动
  const style = await acts.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { wrap: cs.flexWrap, flex: cs.flex, max: cs.maxWidth, overflow: cs.overflowX };
  });
  assert.equal(style.wrap, 'nowrap', '四按钮必须同排不换行');
  assert.equal(style.flex, '0 0 auto', '操作区作为整体不被压缩拆分（flex: none 的计算值）');
  assert.equal(style.max, '100%', '操作区不超过卡片宽度');
  assert.equal(style.overflow, 'auto', '极窄容器下操作区应局部横向滚动');
  // 预期 2：四按钮同一行（y 一致），且极窄下页面不产生整体横向溢出（溢出由操作区局部承接）
  const ys = await acts.locator('.btn').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
  assert.ok(Math.max(...ys) - Math.min(...ys) < 2, `按钮应同一行：${ys.join(',')}`);
  const pageOverflow = await f.page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(pageOverflow <= 0, `极窄视口下页面不得整体横向溢出：超出 ${pageOverflow}px`);
});

/**
 * 场景：从需求列表打开需求及下属 Bug 的详情，使用详情头部复制图标。
 * 输入：【文件】需求 REQ-20261001-001、下属 BUG-20261001-002。【界面】点击需求头部的复制按钮，再打开 Bug 详情并用键盘复制。
 * 预期：两份详情显示列表同款图标和当前编号提示，复制对应完整编号，成功反馈显示勾号，下属 Bug 行内按钮仍显示文字。
 * 单号：REQ-20261124-003，承接 REQ-20260910-006。
 */
test('SC-REQ-ROW-04 在需求和 Bug 详情顶部使用列表同款图标', async function test_SC_REQ_ROW_04_抽屉与_Bug_子项内嵌复制(t) {
  // 输入：一个需求 + 其目录下嵌套的存量下属 Bug（不经创建流程，对齐存量数据口径）
  const req = i_item(1);
  const bug = i_item(2, { id: 'BUG-20261001-002', type: 'bug', parent: req.id, title: '下属缺陷' });
  const f = await i_openBoard(t, i_boardData({ items: [req], seed(fs) {
    const directory = `${i_itemDirectory(req)}/bugs/${bug.id}`;
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(`${directory}/README.md`, `# ${bug.id}\n\n## 现象\n\n历史缺陷正文`);
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/status/${bug.id}.json`, JSON.stringify(bug));
  } }));
  const reqCopyName = `复制单号 ${req.id}`;
  const bugCopyName = `复制单号 ${bug.id}`;
  const listIcon = await i_row(f, req.id).getByRole('button', { name: reqCopyName, exact: true }).innerText();
  await liteBrowser.t_clipboard.t_mock({ text: '复制前的内容' }); // REQ-20261208-005：预置内容经剪贴板门面
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); }); // 本例装配的内存剪贴板随例卸载
  // 预期 1：观测列表图标和剪贴板初始内容。
  assert.equal(listIcon, '⧉', '需求列表应提供重叠方框复制图标作为样式参照');
  assert.equal(await i_clipboard(f), '复制前的内容', '打开详情前剪贴板应有与需求单号不同的初始值');
  await i_openItem(f, req.id);
  const drawer = f.page.locator(i_SEL.drawer);
  const head = drawer.locator('.drawer-head');
  const reqCopy = head.locator('.item-id').getByRole('button', { name: reqCopyName, exact: true });
  await expect(reqCopy, '需求详情编号旁只应有一个可访问的复制按钮').toHaveCount(1);
  const reqIcon = await reqCopy.innerText();
  const reqTooltip = await reqCopy.getAttribute('title');

  // 输入：点击需求详情头部复制按钮。
  await reqCopy.click();
  // 预期 2：剪贴板写入需求单号，留在原页签，按钮完成反馈后恢复。
  await expect.poll(() => i_clipboard(f), { message: '需求详情复制应写入需求完整单号' }).toBe(req.id);
  await expect(head.locator('.cid'), '复制后应继续显示当前需求编号').toHaveText(req.id);
  await expect(head.getByRole('tab', { name: '基本信息', exact: true }), '复制后基本信息仍是选中页签').toHaveAttribute('aria-selected', 'true');
  const reqSuccess = await reqCopy.innerText();
  await expect(reqCopy, '复制反馈结束后应重新启用按钮').toBeEnabled();
  const restoredIcon = await reqCopy.innerText();

  // 预期 3：下属 Bug 的行内按钮仍使用文字。
  const children = drawer.locator('.bug-list');
  const bugCopy = children.getByRole('button', { name: bugCopyName, exact: true });
  await expect(bugCopy, '下属 Bug 行内复制继续使用「复制」文字').toHaveText('复制');

  // 输入：点击下属 Bug 标题打开其详情，聚焦顶部按钮并按 Enter。
  await children.getByText(bug.title, { exact: true }).click();
  const bugDetailCopy = head.locator('.item-id').getByRole('button', { name: bugCopyName, exact: true });
  const detailBugIcon = await bugDetailCopy.innerText();
  const bugTooltip = await bugDetailCopy.getAttribute('title');
  await bugDetailCopy.focus();
  await f.page.keyboard.press('Enter');
  // 预期 4：通过键盘复制 Bug 完整单号，两种详情的图标和辅助提示符合规格。
  await expect.poll(() => i_clipboard(f), { message: 'Bug 详情键盘复制应写入 Bug 的完整单号' }).toBe(bug.id);
  assert.deepEqual(
    [reqIcon, detailBugIcon, restoredIcon, reqSuccess, reqTooltip, bugTooltip],
    [listIcon, listIcon, listIcon, '✓', reqCopyName, bugCopyName],
    '需求与 Bug 顶部复制应使用列表图标，复制成功显示勾号并恢复，工具提示含各自的完整单号',
  );
});
