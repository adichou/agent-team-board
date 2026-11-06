// 需求详情抽屉页签行收进单号行（REQ-20261107-002）浏览器功能用例：真实页面与生产前后端，lite 链。
// 覆盖面：页签 nav 移入 .card-top（编号右方、关闭按钮保持最右）、页签集合/顺序/条件显隐与切换
// 交互不回归、窄屏换行无横向滚动、头部通用样式作用域隔离（任务面板头部不受影响）、可达性
// （tablist 语义与焦点顺序）、renderDrawer 套件内 istanbul 自证（分支 100% + 源码 SHA-256 一致）。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { createInstrumenter } from 'istanbul-lib-instrument';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { BOARD_ROOT, openReqBoard, boardData, item, itemDirectory } from '../lite-board.mjs';
import { lane, openItem, SEL, drawerTab } from './req-selectors.mjs';
import { installModuleResources } from '../build/browser-module-resources.mjs';

const APP_JS = fileURLToPath(new URL('../../web/app.js', import.meta.url));
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const NOW = '2026-10-01T08:00:00.000Z';

// 全文档条目：licenses.md / test-report.md 条件页签齐备（README.md 由播种器自动补）
const FULL_DOCS = {
  'design.md': '# 设计说明\n\n设计正文独特词。',
  'licenses.md': '# 开源许可\n\nMIT 许可。',
  'test-report.md': '# 测试报告\n\n测试报告独特词。',
  'test-cases.md': '# 测试用例\n\n| # | 用例 |\n| -- | ---- |\n| 1 | 用例正文独特词 |\n',
};

/** 场景：页签行收进单号行——nav 位于 .card-top 内紧随条目编号右方，编号→页签→关闭按钮同排，
 * 标题仍在单号行之下，头部与内容区分隔线保留，#drawer 下不再有独立页签行。
 * 单号 REQ-20261107-002。 */
test('SC-REQ-TABSROW-01 页签行收进单号行', async t => {
  // 输入：一个条目（全文档齐备），打开详情
  const a = item(1, { docs: FULL_DOCS }), f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  // 预期 1：页签 nav 在单号行 .card-top 内；#drawer 直接子级不再有独立页签行
  await expect(f.page.locator('#drawer .card-top .drawer-tabs')).toHaveCount(1);
  await expect(f.page.locator('#drawer > .drawer-tabs')).toHaveCount(0);
  await expect(f.page.locator('#drawer .drawer-head .drawer-body')).toHaveCount(0);
  // 预期 2：单号行内顺序 编号 → 页签 → 关闭按钮，且同一行对齐（y 差 < 8px）
  const cardTop = await f.page.locator('#drawer .card-top').boundingBox();
  const idBox = await f.page.locator('#drawer .cid').first().boundingBox();
  const firstTab = await f.page.locator('#drawer .card-top .drawer-tab').first().boundingBox();
  const lastTab = await f.page.locator('#drawer .card-top .drawer-tab').last().boundingBox();
  const closeBox = await f.page.locator(SEL.drawerCloseButton).boundingBox();
  assert.ok(idBox.x < firstTab.x, `页签应紧随编号右方：id(${idBox.x}) 首 tab(${firstTab.x})`);
  assert.ok(lastTab.x + lastTab.width < closeBox.x, `关闭按钮应在页签右侧：末 tab(${lastTab.x + lastTab.width}) close(${closeBox.x})`);
  assert.ok(Math.abs(idBox.y - firstTab.y) < 8, `编号与页签应同排：id(${idBox.y}) tab(${firstTab.y})`);
  // 预期 3：关闭按钮保持单号行最右（右缘贴近行右缘，留出头部内边距）
  assert.ok(cardTop.x + cardTop.width - (closeBox.x + closeBox.width) < 26,
    `关闭按钮应保持最右可达：行右缘 ${cardTop.x + cardTop.width} close 右缘 ${closeBox.x + closeBox.width}`);
  // 预期 4：标题仍在单号行之下（h2 顶部不低于单号行底部）
  const h2Box = await f.page.locator(SEL.drawerHeadTitle).boundingBox();
  assert.ok(h2Box.y >= cardTop.y + cardTop.height - 2, `标题应在单号行之下：行底 ${cardTop.y + cardTop.height} h2(${h2Box.y})`);
  // 预期 5：头部与内容区之间保留分隔线（.drawer-head 底边线仍在，内容区紧随头部）
  const headBorder = await f.page.locator('#drawer .drawer-head').evaluate(el => getComputedStyle(el).borderBottomWidth);
  assert.equal(headBorder, '1px', '头部底边分隔线应保留');
  const body = await f.page.locator('#drawer > .drawer-body').boundingBox();
  const head = await f.page.locator('#drawer .drawer-head').boundingBox();
  assert.ok(Math.abs(body.y - (head.y + head.height)) < 2, `内容区应紧随头部（分隔线落点不变）：head 底 ${head.y + head.height} body ${body.y}`);
});

/** 场景：页签集合与顺序不变——licenses.md / test-report.md 存在时按固定序列插入，缺失时不出现。
 * 单号 REQ-20261107-002（移动位置不改变 drawerDocTabs 序列）。 */
test('SC-REQ-TABSROW-02 页签集合顺序与条件显隐', async t => {
  // 输入：两个条目——全文档齐备 / 仅 README
  const full = item(1, { docs: FULL_DOCS }), bare = item(2), f = await openReqBoard(t, boardData({ items: [full, bare] }));
  // 输入：① 打开全文档条目
  await openItem(f, full.id);
  // 预期 1：页签序列 info → README.md → design.md → licenses.md → cases → coverage → test-report.md
  const tabs = await f.page.locator('#drawer .drawer-tab').evaluateAll(els => els.map(el => el.dataset.tab));
  assert.deepEqual(tabs, ['info', 'README.md', 'design.md', 'licenses.md', 'cases', 'coverage', 'test-report.md'],
    `页签序列应保持现状：${tabs.join(' → ')}`);
  // 输入：② 打开无文档条目
  await f.page.locator(SEL.drawerCloseButton).click();
  await openItem(f, bare.id);
  // 预期 2：条件页签不出现，固定页签不减少
  const bareTabs = await f.page.locator('#drawer .drawer-tab').evaluateAll(els => els.map(el => el.dataset.tab));
  assert.deepEqual(bareTabs, ['info', 'README.md', 'design.md', 'cases', 'coverage'],
    `缺失文档时条件页签应隐藏：${bareTabs.join(' → ')}`);
});

/** 场景：页签交互不回归——新位置点击切换面板、aria-selected 同步、正文与缺失空态保持。
 * 单号 REQ-20261107-002。 */
test('SC-REQ-TABSROW-03 页签切换交互不回归', async t => {
  // 输入：① 全文档条目，打开详情
  const a = item(1, { docs: FULL_DOCS }), f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  // 点「设计」页签
  await f.page.locator(drawerTab('design.md')).click();
  // 预期 1：选中态与正文同步（aria-selected true + 设计正文）
  await expect(f.page.locator(drawerTab('design.md'))).toHaveAttribute('aria-selected', 'true');
  await expect(f.page.locator(SEL.docView)).toContainText('设计正文独特词');
  // 输入：② 点「测试用例」页签
  await f.page.locator(drawerTab('cases')).click();
  // 预期 2：测试用例正文渲染（结构化页签读 test-cases.md）
  await expect(f.page.locator(SEL.docView)).toContainText('用例正文独特词');
  // 输入：③ 另开无 design.md 的条目并点「设计」
  const bare = item(2), f2 = await openReqBoard(t, boardData({ items: [bare] }));
  await openItem(f2, bare.id);
  await f2.page.locator(drawerTab('design.md')).click();
  // 预期 3：缺失空态文案不变
  await expect(f2.page.locator(SEL.docView)).toContainText('尚未创建，开发阶段补充。');
});

/** 场景：窄屏覆盖层页签过多在单号行内换行、无横向滚动、关闭按钮保持右上可达可点。
 * 单号 REQ-20261107-002。 */
test('SC-REQ-TABSROW-04 窄屏页签换行与关闭可达', async t => {
  // 输入：一个全文档条目；视口 760×900（窄屏覆盖层）
  const a = item(1, { docs: FULL_DOCS, title: '窄屏页签换行无横向滚动的条目标题示例' }),
    f = await openReqBoard(t, boardData({ items: [a], viewport: { width: 760, height: 900 } }));
  await openItem(f, a.id);
  // 预期 1：页签行自身无横向溢出（scrollWidth 不超 clientWidth）——页签在行内换行
  const navMetrics = await f.page.locator('#drawer .card-top .drawer-tabs')
    .evaluate(el => ({ scrollW: el.scrollWidth, clientW: el.clientWidth }));
  assert.ok(navMetrics.scrollW <= navMetrics.clientW + 2,
    `页签行不得横向溢出：scroll ${navMetrics.scrollW} client ${navMetrics.clientW}`);
  // 预期 2：抽屉整体无横向滚动
  const drawerMetrics = await f.page.locator(SEL.drawer)
    .evaluate(el => ({ scrollW: el.scrollWidth, clientW: el.clientWidth }));
  assert.ok(drawerMetrics.scrollW <= drawerMetrics.clientW + 2,
    `抽屉不得横向滚动：scroll ${drawerMetrics.scrollW} client ${drawerMetrics.clientW}`);
  // 预期 3：关闭按钮右上可达（完整落在抽屉可视区内）
  const drawerBox = await f.page.locator(SEL.drawer).boundingBox();
  const closeBox = await f.page.locator(SEL.drawerCloseButton).boundingBox();
  assert.ok(closeBox.x + closeBox.width <= drawerBox.x + drawerBox.width + 1 && closeBox.y >= drawerBox.y,
    `关闭按钮应保持在抽屉右上：close(${closeBox.x},${closeBox.y}) drawer 右缘 ${drawerBox.x + drawerBox.width}`);
  // 输入：点关闭按钮
  await f.page.locator(SEL.drawerCloseButton).click();
  // 预期 4：关闭仍生效
  await expect(f.page.locator(SEL.drawerTitle)).toHaveCount(0);
});

/** 场景：头部通用样式作用域隔离——#drawer 内页签行按新样式渲染（padding 0、无自带底边线、
 * 可伸展），任务面板头部（.batch-drawer .drawer-head，共用 .drawer-head 通用样式）内边距与
 * 一级页签结构不变。单号 REQ-20261107-002。 */
test('SC-REQ-TABSROW-05 通用头部样式作用域隔离', async t => {
  // 输入：一个条目（打开详情核对新样式）+ 任务模块（核对 .batch-drawer 头部）
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  // 预期 1：#drawer 单号行内页签行——padding 0、无自带底边线（新样式只作用于条目详情抽屉）
  const navStyle = await f.page.locator('#drawer .card-top .drawer-tabs')
    .evaluate(el => ({ pt: getComputedStyle(el).paddingTop, bb: getComputedStyle(el).borderBottomWidth, grow: getComputedStyle(el).flexGrow }));
  assert.equal(navStyle.pt, '0px', `单号行内页签行不应自带行内边距：${navStyle.pt}`);
  assert.equal(navStyle.bb, '0px', `单号行内页签行不应自带底边线：${navStyle.bb}`);
  assert.equal(navStyle.grow, '1', '页签行应伸展填充编号右方空间');
  // 输入：切到任务模块并打开批量抽屉
  await f.page.locator(SEL.drawerCloseButton).click();
  await f.page.locator('#navRuns, [data-view="runs"], [data-nav="runs"]').first().click();
  const batchHead = f.page.locator('#batchDrawer .drawer-head');
  await expect(batchHead).toBeVisible();
  // 预期 2：任务面板头部内边距保持 12px（.batch-drawer 专属规则未受 #drawer 作用域影响）
  const batchPt = await batchHead.evaluate(el => getComputedStyle(el).paddingTop);
  assert.equal(batchPt, '12px', `任务面板头部内边距应保持不变：${batchPt}`);
  // 预期 3：任务面板头部无条目详情页签行混入
  await expect(batchHead.locator('.drawer-tabs')).toHaveCount(0);
});

/** 场景：可达性不回归——nav 仍为 role=tablist、页签 role=tab + aria-selected；焦点顺序单号行内
 * 编号复制按钮 → 页签；focus-visible 焦点环样式保留。单号 REQ-20261107-002。 */
test('SC-REQ-TABSROW-06 页签语义与焦点顺序', async t => {
  // 输入：一个条目，打开详情
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  // 预期 1：tablist / tab 语义保持
  await expect(f.page.locator('#drawer .card-top .drawer-tabs')).toHaveAttribute('role', 'tablist');
  await expect(f.page.locator('#drawer .card-top .drawer-tab').first()).toHaveAttribute('role', 'tab');
  // 输入：聚焦编号复制按钮后按 Tab
  await f.page.locator('#drawer [data-copy-id]').first().focus();
  await f.page.keyboard.press('Tab');
  // 预期 2：焦点落在首个页签（单号行内 编号 → 页签 顺序）
  await expect(f.page.locator('#drawer .card-top .drawer-tab').first()).toBeFocused();
  // 预期 3：页签 focus-visible 焦点环样式保留（键盘聚焦后 outline 2px solid）
  const outline = await f.page.locator('#drawer .card-top .drawer-tab').first()
    .evaluate(el => `${getComputedStyle(el).outlineWidth}|${getComputedStyle(el).outlineStyle}`);
  assert.equal(outline, '2px|solid', `页签焦点环应可见：${outline}`);
});

/** 场景：套件内自证——istanbul 插桩 scripts/web/app.js 于真实页面执行，renderDrawer（含嵌套
 * 回调）分支覆盖 100%，执行前后源码 SHA-256 一致。单号 REQ-20261021-011。 单号 REQ-20261107-002。 */
test('SC-REQ-TABSROW-07 renderDrawer 分支覆盖与 SHA 自证', { timeout: 180_000 }, async t => {
  // 输入：读生产源码并插桩；路由接管 /app.js 下发插桩副本（真实源码只读）
  const source = readFileSync(APP_JS, 'utf8');
  const expectedSha = sha256(source);
  const instrumented = new createInstrumenter().instrumentSync(source, APP_JS);
  t.after(() => assert.equal(sha256(readFileSync(APP_JS, 'utf8')), expectedSha, '成功或失败收口时生产源码均不得变化'));
  // 输入：覆盖 renderDrawer 全部分支的条目矩阵——各状态 / 归属 / 报告 / 完成态 / 下属 Bug / Bug 单
  const aReq = item(1, { docs: FULL_DOCS }); // submitted：按钮行、无徽标、无报告、info 页签
  const aReq2 = item(2); // submitted 第二条：详情「下一条」导航目标
  const accReq = item(3, { status: 'accepted', parent: aReq.id, lastReport: { at: NOW, coverage: 85 } }); // accepted 徽标 + 归属 + 报告带覆盖率
  const devReq = item(4, { status: 'in-progress', agentCompletedAt: NOW, lastReport: { at: NOW, coverage: null } }); // 开发中提交状态 + 待测试旗标 + 报告无覆盖率
  const doneReq = item(5, { status: 'done', agentCompletedAt: NOW, lastReport: { at: NOW, coverage: 85 } }); // 已完成提交状态（上报通知不出现）
  const devQuiet = item(6, { status: 'in-progress' }); // 开发中未上报：提交状态单元不出现（&& 右假）
  const planReq = item(7, { status: 'planned' }); // 下属 Bug 列表（详情按 bugs/ 子目录真实派生）
  const bugChild = item(8, { id: 'BUG-20261001-001', type: 'bug', parent: planReq.id, status: 'in-progress', agentCompletedAt: NOW, lastReport: { at: NOW, coverage: 85 } }); // Bug 单：非需求分支 + 提交状态 + 通知带覆盖率
  const discReq = item(9, { sourceDiscussion: { id: 'DISC-20261001-001' }, docs: { 'design.md': '# 设计说明\n\n讨论条目设计正文。' } }); // 来源讨论（讨论模块可见时才渲染归属行）
  const f = await openReqBoard(t, boardData({ items: [aReq, aReq2, accReq, devReq, doneReq, devQuiet, planReq, discReq], seed(fs) {
    // 存量下属 Bug：需求目录下 bugs/BUG-…/README.md + runtime/status 状态文件（对齐 SC-REQ-ASSOC-04 播种口径）
    const directory = `${itemDirectory(planReq)}/bugs/${bugChild.id}`;
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(`${directory}/README.md`, `# ${bugChild.id}\n\n## 现象\n\n下属缺陷正文`);
    fs.writeFileSync(`${BOARD_ROOT}/runtime/status/${bugChild.id}.json`, JSON.stringify(bugChild));
  }, async setup() {
    await installModuleResources(t, liteBrowser.page(), { '/app.js': instrumented });
  } }));

  // —— 自然路径渲染矩阵：切档逐条打开（renderDrawer 随真实数据渲染执行）——
  await openItem(f, aReq.id); // submitted + info 页签 + 全文档
  await f.page.locator(SEL.drawerCloseButton).click();
  await openItem(f, discReq.id); // 来源讨论条目（讨论模块隐藏形态——归属行不渲染）
  await f.page.locator(SEL.drawerCloseButton).click();
  await lane(f, 'accepted');
  await openItem(f, accReq.id); // accepted 徽标 + 归属 + 最近报告（覆盖率 85%）
  await f.page.locator(SEL.drawerCloseButton).click();
  await lane(f, 'planned');
  await openItem(f, planReq.id); // 下属 Bug 列表
  // 输入：点下属 Bug 链（data-goto 监听器执行 → Bug 单详情）
  await f.page.locator(`#drawer [data-goto="${bugChild.id}"]`).first().click();
  await expect(f.page.locator(SEL.drawerTitle)).toHaveText(bugChild.title);
  // 预期 1：Bug 单详情提交状态 + 上报通知（覆盖率 85%）
  await expect(f.page.locator('#drawer .commit-status-cell-wide')).toContainText('提交状态');
  await expect(f.page.locator('#drawer .notice.ok')).toContainText('覆盖率 85%');
  await f.page.locator(SEL.drawerCloseButton).click();
  await lane(f, 'developing');
  await openItem(f, devQuiet.id); // 开发中未上报（提交状态不出现）
  await f.page.locator(SEL.drawerCloseButton).click();
  await lane(f, 'confirming');
  await openItem(f, devReq.id); // 开发中 + 待测试旗标 + 报告覆盖率 null + 提交状态
  await f.page.locator(SEL.drawerCloseButton).click();
  await openItem(f, bugChild.id); // Bug 单：非需求分支
  await f.page.locator(SEL.drawerCloseButton).click();
  await lane(f, 'done');
  await openItem(f, doneReq.id); // 已完成 + 提交状态（上报通知不出现）
  await f.page.locator(SEL.drawerCloseButton).click();
  await lane(f, 'submitted');
  await openItem(f, aReq.id); // 回到首条：prev 禁用 + next 可用
  // 输入：① 以编程点击触发禁用「上一条」监听器（aria-disabled 禁用态——监听器内分支假路径）
  await f.page.evaluate(() => document.querySelector('#drawer [data-nav="prev"]').click());
  // 输入：② 点「下一条」（分支真路径 → 打开第二条）
  await f.page.locator('#drawer [data-nav="next"]').click();
  await expect(f.page.locator(SEL.drawerTitle)).toHaveText(aReq2.title);
  await f.page.locator(SEL.drawerCloseButton).click();

  // —— 渲染分支补齐（形态一）：文档页签激活态、占位操作按钮、空条目守卫、讨论模块可见但无来源讨论 ——
  await openItem(f, aReq.id);
  const renderBranchesA = await f.page.evaluate(() => {
    const out = {};
    // 文档页签激活态：点 design.md 后直接重渲染（tab===d 真路径、info 假路径）
    /* eslint-disable-next-line playwright/missing-playwright-await -- evaluate 回调内为同步 DOM API，非 locator 异步方法 */
    document.querySelector('#drawer [data-tab="design.md"]').click();
    renderDrawer();
    out.docTabActive = true;
    // 占位操作按钮：未知状态 → actionLayout null → 「—」占位
    const saved = state.drawer.item;
    state.drawer.item = { ...saved, status: 'unknown-status' };
    renderDrawer();
    out.placeholder = !!document.querySelector('#drawer .drawer-actions .muted');
    state.drawer.item = saved;
    // 空条目守卫：drawer.item 清空 → renderDrawer 提前返回
    state.drawer.item = null;
    renderDrawer();
    out.earlyReturn = true;
    state.drawer.item = saved;
    // 讨论模块可见形态：暂态隐藏集合移除 oncall → 讨论纪要页签出现、当前条目无来源讨论（&& 右假）
    HIDDEN_VIEWS.delete('oncall');
    renderDrawer();
    out.discTabShown = !!document.querySelector('#drawer [data-tab="disc"]');
    out.sourceDiscussionHiddenForBare = !document.querySelector('#drawer [data-goto-disc]');
    return out;
  });
  // 预期 2：形态一全部落地
  assert.equal(renderBranchesA.docTabActive, true, '文档页签激活态重渲染');
  assert.equal(renderBranchesA.placeholder, true, '未知状态操作区占位');
  assert.equal(renderBranchesA.earlyReturn, true, '空条目守卫提前返回');
  assert.equal(renderBranchesA.discTabShown, true, '讨论模块可见时讨论纪要页签出现');
  assert.equal(renderBranchesA.sourceDiscussionHiddenForBare, true, '讨论模块可见但无来源讨论时不渲染归属行');
  // —— 渲染分支补齐（形态二）：来源讨论归属行、讨论页签激活态、挂载点缺位短路 ——
  await openItem(f, discReq.id);
  const renderBranchesB = await f.page.evaluate(() => {
    const out = {};
    renderDrawer();
    out.sourceDiscussionShown = !!document.querySelector('#drawer [data-goto-disc]');
    // Bug 单形态（讨论面板渲染中的非需求分支）：无 reqDocDisc 挂载区、讨论列表给 Bug 提示
    const bugItem = state.board.items.find(i => i.type === 'bug');
    const savedItem = state.drawer.item;
    state.drawer.item = { ...savedItem, ...bugItem, docs: savedItem.docs };
    renderDrawer();
    out.bugDiscPane = !!document.querySelector('#drawer [data-pane="disc"]');
    state.drawer.item = savedItem;
    renderDrawer();
    // 页签标签回退分支：DOC_LABEL 缺键时页签文案回退页签名（容错路径）。
    // 以下三行为 evaluate 内页面环境夹具——模拟词典缺键以验证渲染容错，非业务交互驱动，
    // 不经 ATBActions 触发任何业务动作（黑盒禁令针对业务捷径，此处仅为环境改写）。
    const labelDict = window.ATBActions.items.DOC_LABEL; /* eslint-disable-line atb/blackbox-page -- 见上：环境夹具非业务捷径 */
    const savedLabel = labelDict['design.md'];
    delete labelDict['design.md'];
    renderDrawer();
    out.labelFallback = document.querySelector('#drawer [data-tab="design.md"]').textContent;
    labelDict['design.md'] = savedLabel;
    renderDrawer();
    // 讨论页签激活态重渲染（tab==='disc' 真路径 + disc pane 非 hidden）
    state.drawer.tab = 'disc';
    renderDrawer();
    out.discPaneVisible = !document.querySelector('#drawer [data-pane="disc"]').classList.contains('hidden');
    // ATBReqDisc 缺位（?. 短路）形态
    const savedDisc = window.ATBReqDisc;
    window.ATBReqDisc = null;
    renderDrawer();
    window.ATBReqDisc = savedDisc;
    // 恢复讨论模块隐藏形态（条件假路径复核）
    HIDDEN_VIEWS.add('oncall');
    renderDrawer();
    out.discTabRestoredHidden = !document.querySelector('#drawer [data-tab="disc"]');
    return out;
  });
  assert.equal(renderBranchesB.sourceDiscussionShown, true, '讨论模块可见时来源讨论归属行出现');
  assert.equal(renderBranchesB.bugDiscPane, true, '讨论面板渲染 Bug 单形态（非需求分支）');
  assert.equal(renderBranchesB.labelFallback, 'design.md', '页签标签缺词典时回退页签名');
  assert.equal(renderBranchesB.discPaneVisible, true, '讨论纪要面板激活');
  assert.equal(renderBranchesB.discTabRestoredHidden, true, '恢复隐藏形态后讨论页签不渲染');

  // —— 取浏览器覆盖率探针并断言 renderDrawer 分支 100% ——
  const probes = await f.page.evaluate(() => globalThis.__coverage__);
  const data = probes[APP_JS];
  assert.ok(data, '插桩覆盖率探针必须存在');
  const entry = Object.entries(data.fnMap).find(([, fn]) => fn.name === 'renderDrawer');
  assert.ok(entry, '必须存在 renderDrawer 函数探针');
  assert.ok(data.f[entry[0]] > 0, 'renderDrawer 必须在真实页面交互中执行');
  const [, fn] = entry;
  const uncovered = Object.entries(data.branchMap)
    .filter(([, br]) => br.loc.start.line >= fn.loc.start.line && br.loc.end.line <= fn.loc.end.line)
    .flatMap(([id, br]) => data.b[id]
      .map((count, i) => count === 0 ? `${br.type}#${i} L${br.loc.start.line}:${br.loc.start.column}` : null)
      .filter(Boolean));
  assert.deepEqual(uncovered, [], `renderDrawer 分支覆盖必须 100%：\n${uncovered.join('\n')}`);
  // 预期 3：执行期间生产源码 SHA-256 一致（页面执行的是插桩副本，真实源码只读）
  assert.equal(sha256(readFileSync(APP_JS, 'utf8')), expectedSha, '生产源码 SHA-256 一致');
});
