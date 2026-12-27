// 需求详情抽屉页签行收进单号行（REQ-20261107-002）浏览器功能用例：真实页面与生产前后端，lite 链。
// 覆盖面：页签 nav 移入 .card-top（编号右方、关闭按钮保持最右）、页签集合/顺序/条件显隐与切换
// 交互不回归、窄屏换行无横向滚动、通用样式作用域隔离（任务模块头部行按 REQ-20261212-002 SPEC-01
// 退场、条目详情页签行不外溢任务模块）、可达性（tablist 语义与焦点顺序）、f_renderDrawer 全形态渲染矩阵。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_openReqBoard, i_boardData, i_item, i_itemDirectory } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem, i_SEL, i_drawerTab } from '../../lib/req-selectors.mjs';

const f_NOW = '2026-10-01T08:00:00.000Z';

// 全文档条目：licenses.md 条件页签齐备（README.md 由播种器自动补）；test-report.md 仍播种
// 进条目目录——回归锚点：收口报告文档存在也不再渲染「测试报告」页签
const f_FULL_DOCS = {
  'design.md': '# 设计说明\n\n设计正文独特词。',
  'licenses.md': '# 开源许可\n\nMIT 许可。',
  'test-report.md': '# 测试报告\n\n测试报告独特词。',
  'test-cases.md': '# 测试用例\n\n| # | 用例 |\n| -- | ---- |\n| 1 | 用例正文独特词 |\n',
};

/** 场景：页签行收进单号行——nav 位于 .card-top 内紧随条目编号右方，编号→页签→关闭按钮同排，
 * 标题仍在单号行之下，头部与内容区分隔线保留，#drawer 下不再有独立页签行。
 * 输入：【数据】一个全文档齐备条目；【界面】打开条目详情抽屉。
 * 预期：页签行在单号行 .card-top 内且 #drawer 直接子级无独立页签行；单号行内顺序为编号 → 页签
 * → 关闭按钮且同排对齐、关闭按钮保持最右；标题保持在单号行之下；头部底边分隔线保留、内容区
 * 紧随头部。
 * 单号：REQ-20261107-002；BUG-20261129-006（上报通知不再带自报覆盖率）。 */
test('SC-REQ-TABSROW-01 页签行收进单号行', async function test_SC_REQ_TABSROW_01_页签行收进单号行(t) {
  // 输入：一个条目（全文档齐备），打开详情
  const a = i_item(1, { docs: f_FULL_DOCS }), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_openItem(f, a.id);
  // 预期 1：页签 nav 在单号行 .card-top 内；#drawer 直接子级不再有独立页签行
  await expect(f.page.locator('#drawer .card-top .drawer-tabs'), "页签 nav 在单号行 .card-top 内；#drawer 直接子级不再有独立页签行：f.page.locator('#drawer .card-top .drawer-tabs')").toHaveCount(1);
  await expect(f.page.locator('#drawer > .drawer-tabs'), "页签 nav 在单号行 .card-top 内；#drawer 直接子级不再有独立页签行：f.page.locator('#drawer > .drawer-tabs')").toHaveCount(0);
  await expect(f.page.locator('#drawer .drawer-head .drawer-body'), "页签 nav 在单号行 .card-top 内；#drawer 直接子级不再有独立页签行：f.page.locator('#drawer .drawer-head .drawer-body')").toHaveCount(0);
  // 预期 2：单号行内顺序 编号 → 页签 → 关闭按钮，且同一行对齐（y 差 < 8px）
  const cardTop = await f.page.locator('#drawer .card-top').boundingBox();
  const idBox = await f.page.locator('#drawer .cid').first().boundingBox();
  const firstTab = await f.page.locator('#drawer .card-top .drawer-tab').first().boundingBox();
  const lastTab = await f.page.locator('#drawer .card-top .drawer-tab').last().boundingBox();
  const closeBox = await f.page.locator(i_SEL.drawerCloseButton).boundingBox();
  assert.ok(idBox.x < firstTab.x, `页签应紧随编号右方：id(${idBox.x}) 首 tab(${firstTab.x})`);
  assert.ok(lastTab.x + lastTab.width < closeBox.x, `关闭按钮应在页签右侧：末 tab(${lastTab.x + lastTab.width}) close(${closeBox.x})`);
  assert.ok(Math.abs(idBox.y - firstTab.y) < 8, `编号与页签应同排：id(${idBox.y}) tab(${firstTab.y})`);
  // 预期 3：关闭按钮保持单号行最右（右缘贴近行右缘，留出头部内边距）
  assert.ok(cardTop.x + cardTop.width - (closeBox.x + closeBox.width) < 26,
    `关闭按钮应保持最右可达：行右缘 ${cardTop.x + cardTop.width} close 右缘 ${closeBox.x + closeBox.width}`);
  // 预期 4：标题仍在单号行之下（h2 顶部不低于单号行底部）
  const h2Box = await f.page.locator(i_SEL.drawerHeadTitle).boundingBox();
  assert.ok(h2Box.y >= cardTop.y + cardTop.height - 2, `标题应在单号行之下：行底 ${cardTop.y + cardTop.height} h2(${h2Box.y})`);
  // 预期 5：头部与内容区之间保留分隔线（.drawer-head 底边线仍在，内容区紧随头部）
  const headBorder = await f.page.locator('#drawer .drawer-head').evaluate(el => getComputedStyle(el).borderBottomWidth);
  assert.equal(headBorder, '1px', '头部底边分隔线应保留');
  const body = await f.page.locator('#drawer > .drawer-body').boundingBox();
  const head = await f.page.locator('#drawer .drawer-head').boundingBox();
  assert.ok(Math.abs(body.y - (head.y + head.height)) < 2, `内容区应紧随头部（分隔线落点不变）：head 底 ${head.y + head.height} body ${body.y}`);
});

/** 场景：页签集合与顺序不变——licenses.md 存在时按固定序列插入，缺失时不出现；
 * 自测报告页签在有报告与无报告时均显示。
 * 输入：【数据】两个条目——全文档齐备（含 test-report.md）与仅 README；【界面】分别打开两个
 * 条目的详情读页签序列。
 * 预期：全文档条目页签序列 info → README.md → design.md → licenses.md → cases → test-report.md；
 * 缺文档条目不出现条件页签（licenses.md）、固定页签不减少。
 * 单号：REQ-20261107-002（移动位置不改变 drawerDocTabs 序列）。 */
test('SC-REQ-TABSROW-02 页签集合顺序与条件显隐', async function test_SC_REQ_TABSROW_02_页签集合顺序与条件显隐(t) {
  // 输入：两个条目——全文档齐备（含 test-report.md）/ 仅 README
  const full = i_item(1, { docs: f_FULL_DOCS }), bare = i_item(2), f = await i_openReqBoard(t, i_boardData({ items: [full, bare] }));
  // 输入：① 打开全文档条目
  await i_openItem(f, full.id);
  // 预期 1：页签序列 info → README.md → design.md → licenses.md → cases → test-report.md；
  // coverage 页签随 BUG-20261202-005 去掉
  const tabs = await f.page.locator('#drawer .drawer-tab').evaluateAll(els => els.map(el => el.dataset.tab));
  assert.deepEqual(tabs, ['info', 'README.md', 'design.md', 'licenses.md', 'cases', 'test-report.md'],
    `页签序列应保持现状（无测试报告页签）：${tabs.join(' → ')}`);
  // 输入：② 打开无文档条目
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_openItem(f, bare.id);
  // 预期 2：条件页签不出现，固定页签不减少
  const bareTabs = await f.page.locator('#drawer .drawer-tab').evaluateAll(els => els.map(el => el.dataset.tab));
  assert.deepEqual(bareTabs, ['info', 'README.md', 'design.md', 'cases', 'test-report.md'],
    `缺失文档时条件页签应隐藏：${bareTabs.join(' → ')}`);
});

/** 场景：页签交互不回归——新位置点击切换面板、aria-selected 同步、正文与缺失空态保持。
 * 输入：【界面】全文档条目详情依次点「设计」「测试用例」页签；另开一个无 design.md 条目点
 * 「设计」页签。
 * 预期：点中的页签 aria-selected 同步为 true，面板渲染对应正文；缺失文档页签显示「尚未创建，
 * 开发阶段补充。」空态文案不变。
 * 单号：REQ-20261107-002。 */
test('SC-REQ-TABSROW-03 页签切换交互不回归', async function test_SC_REQ_TABSROW_03_页签切换交互不回归(t) {
  // 输入：① 全文档条目，打开详情
  const a = i_item(1, { docs: f_FULL_DOCS }), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_openItem(f, a.id);
  // 点「设计」页签
  await f.page.locator(i_drawerTab('design.md')).click();
  // 预期 1：选中态与正文同步（aria-selected true + 设计正文）
  await expect(f.page.locator(i_drawerTab('design.md')), "选中态与正文同步（aria-selected true + 设计正文）：f.page.locator(t_drawerTab('design.md'))").toHaveAttribute('aria-selected', 'true');
  await expect(f.page.locator(i_SEL.docView), "选中态与正文同步（aria-selected true + 设计正文）：f.page.locator(t_SEL.docView)").toContainText('设计正文独特词');
  // 输入：② 点「测试用例」页签
  await f.page.locator(i_drawerTab('cases')).click();
  // 预期 2：测试用例正文渲染（结构化页签读 test-cases.md）
  await expect(f.page.locator(i_SEL.docView), "测试用例正文渲染（结构化页签读 test-cases.md）：f.page.locator(t_SEL.docView)").toContainText('用例正文独特词');
  // 输入：③ 另开无 design.md 的条目并点「设计」
  const bare = i_item(2), f2 = await i_openReqBoard(t, i_boardData({ items: [bare] }));
  await i_openItem(f2, bare.id);
  await f2.page.locator(i_drawerTab('design.md')).click();
  // 预期 3：缺失空态文案不变
  await expect(f2.page.locator(i_SEL.docView), "缺失空态文案不变：f2.page.locator(t_SEL.docView)").toContainText('尚未创建，开发阶段补充。');
});

/** 场景：窄屏覆盖层页签过多在单号行内换行、无横向滚动、关闭按钮保持右上可达可点。
 * 输入：【数据】一个全文档条目（长标题）；【界面】760×900 窄屏打开详情，点关闭按钮。
 * 预期：页签行与抽屉都无横向溢出（scrollWidth 不超 clientWidth）；关闭按钮完整落在抽屉可视区
 * 右上且点击后抽屉关闭。
 * 单号：REQ-20261107-002。 */
test('SC-REQ-TABSROW-04 窄屏页签换行与关闭可达', async function test_SC_REQ_TABSROW_04_窄屏页签换行与关闭可达(t) {
  // 输入：一个全文档条目；视口 760×900（窄屏覆盖层）
  const a = i_item(1, { docs: f_FULL_DOCS, title: '窄屏页签换行无横向滚动的条目标题示例' }),
    f = await i_openReqBoard(t, i_boardData({ items: [a], viewport: { width: 760, height: 900 } }));
  await i_openItem(f, a.id);
  // 预期 1：页签行自身无横向溢出（scrollWidth 不超 clientWidth）——页签在行内换行
  const navMetrics = await f.page.locator('#drawer .card-top .drawer-tabs')
    .evaluate(el => ({ scrollW: el.scrollWidth, clientW: el.clientWidth }));
  assert.ok(navMetrics.scrollW <= navMetrics.clientW + 2,
    `页签行不得横向溢出：scroll ${navMetrics.scrollW} client ${navMetrics.clientW}`);
  // 预期 2：抽屉整体无横向滚动
  const drawerMetrics = await f.page.locator(i_SEL.drawer)
    .evaluate(el => ({ scrollW: el.scrollWidth, clientW: el.clientWidth }));
  assert.ok(drawerMetrics.scrollW <= drawerMetrics.clientW + 2,
    `抽屉不得横向滚动：scroll ${drawerMetrics.scrollW} client ${drawerMetrics.clientW}`);
  // 预期 3：关闭按钮右上可达（完整落在抽屉可视区内）
  const drawerBox = await f.page.locator(i_SEL.drawer).boundingBox();
  const closeBox = await f.page.locator(i_SEL.drawerCloseButton).boundingBox();
  assert.ok(closeBox.x + closeBox.width <= drawerBox.x + drawerBox.width + 1 && closeBox.y >= drawerBox.y,
    `关闭按钮应保持在抽屉右上：close(${closeBox.x},${closeBox.y}) drawer 右缘 ${drawerBox.x + drawerBox.width}`);
  // 输入：点关闭按钮
  await f.page.locator(i_SEL.drawerCloseButton).click();
  // 预期 4：关闭仍生效
  await expect(f.page.locator(i_SEL.drawerTitle), "关闭仍生效：f.page.locator(t_SEL.drawerTitle)").toHaveCount(0);
});

/** 场景：通用样式作用域隔离（BUG-20261213-007 按已确认规格修订为等价断言）——#drawer 单号行内
 * 页签行按作用域新样式渲染（padding 0、无自带底边线、可伸展）；任务模块批量抽屉按
 * REQ-20261212-002 SPEC-01 新结构渲染：原顶部头部行 .drawer-head（横排页签 + 会话链接，连同其
 * 12px 专属内边距规则）退场，接替结构左缘竖向导航 nav.batch-rail 在位且五入口齐备，
 * #batchDrawer 内无条目详情页签行 .drawer-tabs 混入——REQ-20261107-002 的作用域隔离护栏意图
 * （#drawer 专属页签行样式不外溢任务模块）保留。
 * 输入：【界面】打开条目详情核对页签行样式；切到任务模块打开批量抽屉核对导航与旧头部退场。
 * 预期：#drawer 单号行内页签行 padding 0、无底边线且伸展填充；任务模块 nav.batch-rail 可见且
 * 五入口齐备；原头部行 .drawer-head 不再渲染；#batchDrawer 无 .drawer-tabs 混入。
 * 单号：REQ-20261107-002。 */
test('SC-REQ-TABSROW-05 通用头部样式作用域隔离', async function test_SC_REQ_TABSROW_05_通用头部样式作用域隔离(t) {
  // 输入：一个条目（打开详情核对新样式）+ 任务模块（核对新壳与头部行退场断言）
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_openItem(f, a.id);
  // 预期 1：#drawer 单号行内页签行——padding 0、无自带底边线（新样式只作用于条目详情抽屉）
  const navStyle = await f.page.locator('#drawer .card-top .drawer-tabs')
    .evaluate(el => ({ pt: getComputedStyle(el).paddingTop, bb: getComputedStyle(el).borderBottomWidth, grow: getComputedStyle(el).flexGrow }));
  assert.equal(navStyle.pt, '0px', `单号行内页签行不应自带行内边距：${navStyle.pt}`);
  assert.equal(navStyle.bb, '0px', `单号行内页签行不应自带底边线：${navStyle.bb}`);
  assert.equal(navStyle.grow, '1', '页签行应伸展填充编号右方空间');
  // 输入：切到任务模块并打开批量抽屉
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await f.page.locator('#navRuns, [data-view="runs"], [data-nav="runs"]').first().click();
  // 预期 2：左缘竖向导航在位（旧头部行的接替结构，作用域护栏的前提）——nav.batch-rail 可见、五入口齐备
  const rail = f.page.locator('#batchDrawer nav.batch-rail');
  await expect(rail, '任务模块左缘竖向导航 nav.batch-rail 应渲染可见').toBeVisible();
  const modes = await rail.locator('[data-bmode]').evaluateAll(els => els.map(el => el.dataset.bmode));
  assert.deepEqual([...modes].sort(), ['cron', 'develop', 'refine', 'summary', 'translate'],
    `左缘导航五入口 data-bmode 应齐备（实得 ${modes.join(' → ')}）`);
  // 预期 3：原顶部头部行 .drawer-head 不再渲染（REQ-20261212-002 SPEC-01 退场，12px 专属内边距规则随结构一并移除）
  await expect(f.page.locator('#batchDrawer .drawer-head'), '原头部行 .drawer-head 不应再渲染').toHaveCount(0);
  // 预期 4：#batchDrawer 无条目详情页签行 .drawer-tabs 混入（REQ-20261107-002 作用域隔离护栏保留）
  await expect(f.page.locator('#batchDrawer .drawer-tabs'), '条目详情页签行不应混入任务模块').toHaveCount(0);
});

/** 场景：可达性不回归——nav 仍为 role=tablist、页签 role=tab + aria-selected；焦点顺序单号行内
 * 编号复制按钮 → 页签；focus-visible 焦点环样式保留。
 * 输入：【界面】打开条目详情，聚焦编号复制按钮后按 Tab。
 * 预期：nav 为 role=tablist、页签 role=tab；焦点落在首个页签；页签键盘聚焦后 outline 2px solid
 * 焦点环可见。
 * 单号：REQ-20261107-002。 */
test('SC-REQ-TABSROW-06 页签语义与焦点顺序', async function test_SC_REQ_TABSROW_06_页签语义与焦点顺序(t) {
  // 输入：一个条目，打开详情
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_openItem(f, a.id);
  // 预期 1：tablist / tab 语义保持
  await expect(f.page.locator('#drawer .card-top .drawer-tabs'), "tablist / tab 语义保持：f.page.locator('#drawer .card-top .drawer-tabs')").toHaveAttribute('role', 'tablist');
  await expect(f.page.locator('#drawer .card-top .drawer-tab').first(), "tablist / tab 语义保持：f.page.locator('#drawer .card-top .drawer-tab').first()").toHaveAttribute('role', 'tab');
  // 输入：聚焦编号复制按钮后按 Tab
  await f.page.locator('#drawer [data-copy-id]').first().focus();
  await f.page.keyboard.press('Tab');
  // 预期 2：焦点落在首个页签（单号行内 编号 → 页签 顺序）
  await expect(f.page.locator('#drawer .card-top .drawer-tab').first(), "焦点落在首个页签（单号行内 编号 → 页签 顺序）：f.page.locator('#drawer .card-top .drawer-tab').first()").toBeFocused();
  // 预期 3：页签 focus-visible 焦点环样式保留（键盘聚焦后 outline 2px solid）
  const outline = await f.page.locator('#drawer .card-top .drawer-tab').first()
    .evaluate(el => `${getComputedStyle(el).outlineWidth}|${getComputedStyle(el).outlineStyle}`);
  assert.equal(outline, '2px|solid', `页签焦点环应可见：${outline}`);
});

/** 场景：f_renderDrawer 全形态渲染矩阵——各状态 / 归属 / 报告 / 完成态 / 下属 Bug / Bug 单自然路径
 * 逐条渲染，文档页签激活态与未知状态占位经真实条目数据在真实页面执行。
 * REQ-20261208-005 修订：不再借 evaluate 改页面内部状态驱动「空条目守卫」「词典缺键回退」两个
 * 纯内部容错分支——它们无法由真实用户操作到达（见条目 test-cases.md 的不单独要求界面覆盖说明），
 * 原断言意图保留在分支说明里；未知状态占位改用播种特殊状态条目（真实数据夹具）覆盖。
 * 讨论纪要页签、来源讨论归属行与讨论面板随 REQ-20261201-005 删除讨论模块一并移除，
 * 原讨论模块形态分支（HIDDEN_VIEWS 摘除模拟）随模块删除，不再存在。
 * 输入：【数据】覆盖 f_renderDrawer 各分支的条目矩阵（各状态 / 归属 / 报告 / 完成态 / 下属
 * Bug / Bug 单，含词典外未知状态的真实播种）；【界面】切档逐条打开详情，点下属 Bug 链。
 * 预期：各条目按状态渲染对应操作区、徽标、提交状态与上报通知（Bug 单通知不带自报覆盖率）；
 * 未知状态条目操作区渲染「—」占位。
 * 单号：REQ-20261107-002。 */
test('SC-REQ-TABSROW-07 f_renderDrawer 全形态渲染矩阵', { timeout: 180_000 }, async function test_SC_REQ_TABSROW_07_f_renderDrawer_全形态渲染矩阵(t) {
  // 输入：覆盖 f_renderDrawer 全部分支的条目矩阵——各状态 / 归属 / 报告 / 完成态 / 下属 Bug / Bug 单
  //（oddStatus：词典外未知状态，经真实播种覆盖「操作区占位」分支）
  const aReq = i_item(1, { docs: f_FULL_DOCS }); // submitted：按钮行、无徽标、无报告、info 页签
  const aReq2 = i_item(2); // submitted 第二条：详情「下一条」导航目标
  const accReq = i_item(3, { status: 'accepted', parent: aReq.id, lastReport: { at: f_NOW, coverage: 85 } }); // accepted 徽标 + 归属 + 报告带覆盖率
  const devReq = i_item(4, { status: 'in-progress', agentCompletedAt: f_NOW, lastReport: { at: f_NOW, coverage: null } }); // 开发中提交状态 + 待测试旗标 + 报告无覆盖率
  const doneReq = i_item(5, { status: 'done', agentCompletedAt: f_NOW, lastReport: { at: f_NOW, coverage: 85 } }); // 已完成提交状态（上报通知不出现）
  const devQuiet = i_item(6, { status: 'in-progress' }); // 开发中未上报：提交状态单元不出现（&& 右假）
  const planReq = i_item(7, { status: 'planned' }); // 下属 Bug 列表（详情按 bugs/ 子目录真实派生）
  const bugChild = i_item(8, { id: 'BUG-20261001-001', type: 'bug', parent: planReq.id, status: 'in-progress', agentCompletedAt: f_NOW, lastReport: { at: f_NOW, coverage: 85 } }); // Bug 单：非需求分支 + 提交状态 + 通知带覆盖率
  const oddBug = i_item(9, { id: 'BUG-20261001-002', type: 'bug', parent: planReq.id, status: 'unknown-status' }); // 词典外未知状态 Bug：操作区渲染「—」占位（经父需求抽屉 data-goto 打开——未知状态条目不进任何档位列表）
  const f = await i_openReqBoard(t, i_boardData({ items: [aReq, aReq2, accReq, devReq, doneReq, devQuiet, planReq], seed(fs) {
    // 存量下属 Bug：需求目录下 bugs/BUG-…/README.md + runtime/status 状态文件（对齐 SC-REQ-ASSOC-04 播种口径）
    for (const child of [bugChild, oddBug]) {
      const directory = `${i_itemDirectory(planReq)}/bugs/${child.id}`;
      fs.mkdirSync(directory, { recursive: true });
      fs.writeFileSync(`${directory}/README.md`, `# ${child.id}\n\n## 现象\n\n下属缺陷正文`);
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/status/${child.id}.json`, JSON.stringify(child));
    }
  } }));

  // —— 自然路径渲染矩阵：切档逐条打开（f_renderDrawer 随真实数据渲染执行）——
  await i_openItem(f, aReq.id); // submitted + info 页签 + 全文档
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_lane(f, 'accepted');
  await i_openItem(f, accReq.id); // accepted 徽标 + 归属 + 最近报告（覆盖率 85%）
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_lane(f, 'planned');
  await i_openItem(f, planReq.id); // 下属 Bug 列表
  // 输入：点下属 Bug 链（data-goto 监听器执行 → Bug 单详情）
  await f.page.locator(`#drawer [data-goto="${bugChild.id}"]`).first().click();
  await expect(f.page.locator(i_SEL.drawerTitle), "SC-REQ-TABSROW-07 f_renderDrawer 全形态渲染矩阵：f.page.locator(t_SEL.drawerTitle)").toHaveText(bugChild.title);
  // 预期 1：Bug 单详情提交状态 + 上报通知（经 BUG-20261129-006 修订：通知不再带 Agent 自报的覆盖率）
  await expect(f.page.locator('#drawer .commit-status-cell-wide'), "Bug 单详情提交状态 + 上报通知（覆盖率 85%）：f.page.locator('#drawer .commit-status-cell-wide')").toContainText('提交状态');
  await expect(f.page.locator('#drawer .notice.ok'), "Bug 单详情提交状态 + 上报通知（覆盖率 85%）：f.page.locator('#drawer .notice.ok')").toContainText('Agent 已上报完成');
  await expect(f.page.locator('#drawer .notice.ok'), "Bug 单详情提交状态 + 上报通知（覆盖率 85%）：f.page.locator('#drawer .notice.ok')").not.toContainText('覆盖率');
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_lane(f, 'developing');
  await i_openItem(f, devQuiet.id); // 开发中未上报（提交状态不出现）
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_lane(f, 'developing');
  await i_openItem(f, devReq.id); // 开发中 + 待测试旗标 + 报告覆盖率 null + 提交状态
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_openItem(f, bugChild.id); // Bug 单：非需求分支
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_lane(f, 'done');
  await i_openItem(f, doneReq.id); // 已完成 + 提交状态（上报通知不出现）
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_lane(f, 'submitted');
  await i_openItem(f, aReq.id); // 回到首条：prev 禁用 + next 可用
  // 输入：① 按 ←（REQ-20261208-005 第二轮修订：aria-disabled 按钮在 Playwright 1.64 下不可点——
  // 可操作性检查视其为未启用；页面声明的真实用户路径是方向键，按钮 aria-keyshortcuts="ArrowLeft"，
  // 全局键盘处理对边界条目不循环、原样停留在首条——同一「已在第一条时试图上一条」用户场景）
  await f.page.keyboard.press('ArrowLeft');
  // 预期（边界不循环）：详情仍停在首条，未跳到上一条
  await expect(f.page.locator(i_SEL.drawerTitle), "首条按 ← 应停留在当前条目（边界不循环）：f.page.locator(t_SEL.drawerTitle)").toHaveText(aReq.title);
  // 输入：② 点「下一条」（分支真路径 → 打开第二条）
  await f.page.locator('#drawer [data-nav="next"]').click();
  await expect(f.page.locator(i_SEL.drawerTitle), "Bug 单详情提交状态 + 上报通知（覆盖率 85%）：f.page.locator(t_SEL.drawerTitle)").toHaveText(aReq2.title);
  await f.page.locator(i_SEL.drawerCloseButton).click();

  // —— 渲染分支补齐（形态一）：文档页签激活态（真实点击）、未知状态占位（真实播种条目）——
  await i_openItem(f, aReq.id);
  // 输入：点「设计」页签（激活态随真实切换渲染）
  await f.page.locator(i_drawerTab('design.md')).click();
  // 预期 2：设计页签进入选中态并渲染设计正文（页签激活态随切换真实重渲染）
  await expect(f.page.locator(i_drawerTab('design.md')), '文档页签激活态随切换重渲染').toHaveAttribute('aria-selected', 'true');
  await expect(f.page.locator(i_SEL.docView), '设计正文应随激活渲染').toContainText('设计正文独特词');
  // 输入：打开词典外未知状态 Bug（真实数据夹具：actionLayout null → 操作区「—」占位。
  // 未知状态条目不进任何档位列表——真实用户路径是父需求抽屉的「下属 Bug」data-goto 链接）
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_lane(f, 'planned');
  await i_openItem(f, planReq.id);
  await f.page.locator(`#drawer [data-goto="${oddBug.id}"]`).first().click();
  await expect(f.page.locator(i_SEL.drawerTitle), '下属 Bug 链应打开未知状态 Bug 单').toHaveText(oddBug.title);
  // 预期 3：未知状态操作区渲染占位
  await expect(f.page.locator('#drawer .drawer-actions .muted'), '未知状态操作区应渲染占位').toHaveCount(1);
  // —— 纯内部容错分支（不单独要求界面覆盖，原断言意图说明）——
  // 空条目守卫：f_renderDrawer 开头「条目为空就返回」只在「条目 A 的后台轮询在条目 B 尚未加载完
  // 时触发重渲染」的时序窗口才会走到，读取失败时页面会提示并关闭抽屉、不会渲染——真实用户操作
  // 无法把打开中的抽屉置回空条目，不改页面内部状态、不给页面新增对外接口（见 README SPEC-06）。
  // 词典缺键回退：drawerDocTabs 只产出固定页签名，词典对这些键恒在——「DOC_LABEL 缺键」只能在
  // 改写页面内部词典时构造，同上不单独要求界面覆盖。
});
