// REQ-20261204-006 AI 测试（QA）补充用例：对照 README 五项规格补齐缺失路径，并对既有用例做头脑风暴
// 补分支——列表头不留双入口与 DOM 顺序、无候选禁用说明、空档启停、搜索范围叠加、栏高不足让位、
// 轮询刷新不重建、批量在途忙碌态。真实页面 + 生产前后端（lite 装配：i_openReqBoard 启动真实 atb serve），
// 断言全部来自页面实测（归属容器、矩形、disabled、aria-label / title、textContent）。
// 说明：本单实现合回后，BUG-20261206-001 又把全选 / 全不选 / 批量按钮收敛进「批量操作」二级菜单
//（菜单 #batchMenu 在 body 层，触发按钮 #batchMenuToggle 在筛选栏内）。本文件只登记在现行实现下
// 仍可验证的规格部分（入口都在筛选栏内、列表头不留双入口、启停 / 显隐 / 悬浮说明规则、布局与刷新保持）。
// 时钟边界：页面周期定时由预装暂停的页面时钟驱动（REQ-20261208-006），经 i_runPollCycle 推进并等落定，不靠真实睡眠；
// 在途边界经环境 http 门面注入 wait 闸门，不 Mock 自研业务步骤。
// 断言约定：判定用 node:assert（红灯必须是断言失败，不靠等待超时）；就绪等待用 expect。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_item, i_openReqBoard, i_readState, i_runPollCycle } from '../../lib/lite-board.mjs';
import { i_hitsItself, i_openBatchMenu, i_row, i_lane, i_search, i_SEL } from '../../lib/req-selectors.mjs';

// 私有：读筛选栏操作区一个控件的布局事实（是否可见、归属、矩形、读屏名称、悬浮说明、启停）。元素缺失返回 null。
function f_part(page, id) {
  return page.evaluate((partId) => {
    const el = document.querySelector(`#${partId}`);
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    return {
      visible: el.getClientRects().length > 0,
      inRail: !!el.closest('#filterBar'),
      inCaption: !!el.closest('#reqCaption'),
      left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
      cx: rect.left + rect.width / 2,
      label: el.getAttribute('aria-label'),
      title: el.getAttribute('title') || '',
      disabled: el.disabled === true,
    };
  }, id);
}

// 私有：读列表头工具栏与筛选栏的整体事实——列表头内有哪些按钮类控件、#captionActions 是否还在、
// 筛选栏直接子元素 id 顺序、横向溢出量、排序按钮是否为档位区以外最底部的可见控件（档位 chip 在滚动区内，不计入）。
function f_layoutFacts(page) {
  return page.evaluate(() => {
    const bar = document.querySelector('#filterBar');
    const barRect = bar.getBoundingClientRect();
    const sortRect = document.querySelector('#reqSortToggle').getBoundingClientRect();
    const caption = document.querySelector('#reqCaption');
    const buttonIds = ['#selGroup', '#selectOperable', '#selectNone', '#acceptSelected', '#planAdd', '#planReject', '#planRemove', '#laneQuickEntry', '#batchMenuToggle', '#reqSortToggle'];
    const visibleControls = [...bar.children]
      .filter((el) => el.id !== 'filterChips' && el.getClientRects().length > 0);
    return {
      captionButtons: caption ? [...caption.querySelectorAll('button')].map((b) => b.id || b.className) : null,
      captionActionsCount: document.querySelectorAll('#captionActions').length,
      captionChildIds: caption ? [...caption.children].map((c) => `${c.tagName.toLowerCase()}#${c.id}`) : null,
      railChildOrder: [...bar.children].map((c) => (c.id || c.className)),
      controlHomes: Object.fromEntries(buttonIds.map((sel) => {
        const el = document.querySelector(sel);
        return [sel, el ? { inRail: !!el.closest('#filterBar'), inCaption: !!el.closest('#reqCaption'), exists: true } : { exists: false }];
      })),
      overflowX: bar.scrollWidth - bar.clientWidth,
      barLeft: barRect.left, barRight: barRect.right, barTop: barRect.top, barBottom: barRect.bottom,
      lowestControlBottom: Math.max(...visibleControls.map((el) => el.getBoundingClientRect().bottom)),
      sortBottom: sortRect.bottom,
    };
  });
}

// 私有：读批量菜单内一组菜单项的事实（可见、文字、启停）。菜单隐藏时可见性按客户端矩形判断。
function f_menuItems(page, ids) {
  return page.evaluate((partIds) => Object.fromEntries(partIds.map((id) => {
    const el = document.querySelector(`#${id}`);
    if (!el) return [id, null];
    return [id, { visible: el.getClientRects().length > 0, text: (el.textContent || '').trim(), disabled: el.disabled === true }];
  })), ids);
}

/**
 * 场景：SC-06 列表头工具栏不留双入口，筛选栏内控件按 DOM 顺序纵排（SPEC-01 / SPEC-05）。
 * 输入：【界面】播种待接受 / 已接受 / 已计划各一条；已接受档勾选一条，使批量入口、AI 入口、排序同时可见。
 * 预期：列表头 #reqCaption 只剩条件提示 #reqCount（无任何按钮，#captionActions 不存在）；批量入口、AI 入口、
 * 排序按钮都只归属 #filterBar、不在 #reqCaption；档位区 → 批量入口 → AI 入口 → 排序 的 DOM 顺序即纵排顺序
 *（键盘焦点顺序与视觉顺序一致）；筛选栏无横向溢出；排序按钮是栏内最底部的可见控件且贴栏底内距之上。
 * 单号：REQ-20261204-006。
 */
test('SC-06 列表头不留双入口且筛选栏控件 DOM 顺序即纵排顺序', async function testCaptionHasNoDuplicateEntryAndRailOrderMatchesStack(t) {
  const items = [i_item(1), i_item(2, { status: 'accepted' }), i_item(3, { status: 'planned' })];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  await i_lane(f, 'accepted');
  await i_row(f, items[1].id).getByRole('checkbox').check();
  await expect(f.page.locator(i_SEL.batchCountBadge), '勾选后批量入口应显示勾选数').toHaveText('1');
  const facts = await f_layoutFacts(f.page);
  assert.deepEqual(facts.captionChildIds, ['span#reqCount'], '列表头工具栏只应保留条件提示 #reqCount');
  assert.deepEqual(facts.captionButtons, [], '列表头工具栏不应保留任何按钮（不留双入口）');
  assert.equal(facts.captionActionsCount, 0, '旧容器 #captionActions 应随按钮迁出移除');
  for (const sel of ['batchMenuToggle', 'laneQuickEntry', 'reqSortToggle']) {
    const home = facts.controlHomes[`#${sel}`];
    assert.equal(home.inRail, true, `${sel} 应归属筛选栏 #filterBar`);
    assert.equal(home.inCaption, false, `${sel} 不应留在列表头工具栏`);
  }
  assert.equal(facts.controlHomes['#selGroup'].exists, false, '平铺批量动作组 #selGroup 已随 BUG-20261206-001 退场，不应在页面留存');
  const order = facts.railChildOrder;
  const chipsAt = order.findIndex((id) => id === 'filterChips');
  const batchAt = order.findIndex((id) => id.includes('batch-toggle-wrap'));
  const quickAt = order.indexOf('laneQuickEntry');
  const sortAt = order.indexOf('reqSortToggle');
  assert.ok(chipsAt >= 0 && batchAt > chipsAt && quickAt > batchAt && sortAt > quickAt,
    `筛选栏 DOM 顺序应为 档位区 → 批量入口 → AI 入口 → 排序（实际 ${JSON.stringify(order)}）`);
  assert.ok(facts.overflowX <= 1, `筛选栏不应横向溢出（超出 ${facts.overflowX}px）`);
  assert.ok(facts.sortBottom >= facts.lowestControlBottom - 0.5, '排序按钮应是栏内最底部的可见控件');
  // 栏底 60px 内距为左下角悬浮搜索图标留位：排序按钮底边应在内距之上、不越出栏底
  assert.ok(facts.sortBottom <= facts.barBottom, `排序按钮不应越出筛选栏底边（${facts.sortBottom} ≤ ${facts.barBottom}）`);
  assert.ok(facts.barBottom - facts.sortBottom >= 40, `排序按钮应贴在栏底内距之上、为悬浮搜索图标留位（实际留 ${ (facts.barBottom - facts.sortBottom).toFixed(1) }px）`);
});

/**
 * 场景：SC-07 无候选时 AI 快捷入口禁用并说明原因；非入口档隐藏；入口紧贴排序按钮正上方（SPEC-02）。
 * 输入：【文件】完善索引 runtime/refine/states.json 把唯一一条已接受条目标为已完善，无已计划条目；
 * 依次切「已接受」「已计划」「待测试」「开发中」档观察入口。
 * 预期：两个入口档入口都可见、都在筛选栏内、都禁用，悬浮说明分别以「暂无可完善候选」「暂无已计划候选」
 * 开头；入口底边与排序按钮顶边之间没有其他可见控件（间距 ≤14px）；待测试档（REQ-20261210-011 起 AI
 * 测试入口随功能下线取消）与开发中档入口隐藏。
 * 单号：REQ-20261204-006。 单号：REQ-20261210-011（待测试档入口随 AI 测试下线取消，改按非入口档断言）。
 */
test('SC-07 无候选时 AI 快捷入口禁用并保留原因说明、紧贴排序按钮上方', async function testQuickEntryDisabledWithReasonWhenNoCandidates(t) {
  const refined = i_item(1, { status: 'accepted' });
  const f = await i_openReqBoard(t, i_boardData({ items: [refined], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/refine`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/refine/states.json`, JSON.stringify({ version: 1, items: { [refined.id]: { state: 'refined', updatedAt: '2026-10-01T08:00:00Z' } } }));
  } }));
  await expect(f.page.locator(i_SEL.board), '需求列表区应可见').toBeVisible();
  const expected = [
    ['accepted', 'AI 分析', '暂无可完善候选'],
    ['planned', 'AI 开发', '暂无已计划候选'],
  ];
  for (const [lane, label, reason] of expected) {
    await i_lane(f, lane);
    const quick = await f_part(f.page, 'laneQuickEntry');
    const sort = await f_part(f.page, 'reqSortToggle');
    assert.equal(quick.visible, true, `${lane} 档：入口档应显示 AI 快捷入口`);
    assert.equal(quick.inRail, true, `${lane} 档：入口应渲染在筛选栏内`);
    assert.equal(quick.label, label, `${lane} 档：入口读屏名称应为「${label}」`);
    assert.equal(quick.disabled, true, `${lane} 档：无候选时入口应禁用`);
    assert.ok(quick.title.startsWith(reason), `${lane} 档：无候选时悬浮说明应以「${reason}」开头（实际「${quick.title}」）`);
    assert.ok(sort.top - quick.bottom <= 14 && sort.top - quick.bottom >= -0.5,
      `${lane} 档：入口应紧贴排序按钮正上方（间距 ${(sort.top - quick.bottom).toFixed(1)}px 应在 0～14px）`);
  }
  // 待测试档原是「AI 测试」入口档；REQ-20261210-011 AI 测试下线后与开发中档同为非入口档，入口整体隐藏
  await i_lane(f, 'confirming');
  assert.equal((await f_part(f.page, 'laneQuickEntry')).visible, false, '待测试档不再有 AI 快捷入口（REQ-20261210-011 下线），应隐藏而非留禁用死按钮');
  await i_lane(f, 'developing');
  assert.equal((await f_part(f.page, 'laneQuickEntry')).visible, false, '开发中档不是入口档，入口应隐藏而非留禁用死按钮');
});

/**
 * 场景：SC-08 当前档没有可勾选条目时批量入口仍在，全选与流转项禁用（SPEC-03 / SPEC-04）。
 * 输入：【界面】只播种一条待接受条目；切「已计划」档（该档 0 条）展开批量菜单。
 * 预期：批量入口可见（该档本身可勾选）；菜单内全选可见但禁用、全不选禁用、「移出计划」可见但禁用；
 * 勾选数角标隐藏（0 不显示）。
 * 单号：REQ-20261204-006。
 */
test('SC-08 空档下批量入口保留、全选与流转项禁用', async function testEmptyLaneKeepsBatchEntryAndDisablesSelectAll(t) {
  const f = await i_openReqBoard(t, i_boardData({ items: [i_item(1)] }));
  await i_lane(f, 'planned');
  const toggle = await f_part(f.page, 'batchMenuToggle');
  assert.equal(toggle.visible, true, '已计划档是可勾选档，批量入口应显示（即使该档 0 条）');
  await expect(f.page.locator(i_SEL.batchCountBadge), '无勾选时角标应隐藏').toBeHidden();
  await i_openBatchMenu(f);
  const menu = await f_menuItems(f.page, ['selectOperable', 'selectNone', 'planRemove', 'acceptSelected', 'planAdd', 'planReject']);
  assert.equal(menu.selectOperable.visible, true, '全选应作为菜单项在场');
  assert.equal(menu.selectOperable.disabled, true, '当前档无可勾选条目时全选应禁用');
  assert.equal(menu.selectNone.disabled, true, '无勾选时全不选应禁用');
  assert.deepEqual(Object.keys(menu).filter((id) => menu[id].visible), ['selectOperable', 'selectNone', 'planRemove'], '已计划档可见菜单项应恰为 全选 / 全不选 / 移出计划');
  assert.equal(menu.planRemove.disabled, true, '无勾选时移出计划应禁用');
  assert.equal((await f.page.locator(i_SEL.batchSelCount).textContent()).trim(), '已选 0 项', '菜单状态行应显示已选 0 项');
});

/**
 * 场景：SC-09 搜索不收窄列表与全选勾选池（SPEC-03 全选仅当前档；「叠加搜索范围」已随 REQ-20261207-002 取消）。
 * 修订留痕（REQ-20261207-002 SC-02，人工确认 q3=A）：搜索结果只进右侧 #searchPanel，三模块列表
 * 不再按关键词就地收窄，勾选池与批量全选同样不再被搜索收窄——原断言「搜索后列表只剩命中行、
 * 全选只勾命中条目、无命中禁用」的前提已取消，按现行确认口径重写（同 requirements-batch 的
 * SC-REQ-BATCH-02「搜索不收窄列表与勾选池」）；方法名保持不变，维持条目文档 code-ref-js 引用可解析。
 * 输入：【界面】两条已接受条目（标题「需求 1」「需求 2」）；搜索「需求 2」回车后经菜单点全选；
 * 再搜索一个不存在的关键词回车后展开菜单。
 * 预期：「需求 2」命中进面板、列表保持全量 2 行；全选选当前档全部 2 条（角标「2」，不受搜索影响）；
 * 无命中时面板显示空态、列表仍 2 行，全选仍可用。
 * 单号：REQ-20261204-006。
 */
test('SC-09 搜索不收窄列表与全选勾选池', async function testSelectAllHonorsSearchScopeAndDisablesOnNoHit(t) {
  const items = [i_item(1, { status: 'accepted' }), i_item(2, { status: 'accepted' })];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  await i_lane(f, 'accepted');
  // 搜索「需求 2」回车：命中进结果面板（只条目 2），列表按当前档保持全量 2 行（REQ-20261207-002 SC-02）
  await i_search(f, '需求 2');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  const panelItemIds = () => f.page.locator('#searchPanel .hit-row.item').evaluateAll((nodes) => nodes.map((n) => n.dataset.hitId));
  await expect.poll(panelItemIds, { message: '面板应只命中条目 2' }).toEqual([items[1].id]);
  await expect(f.page.locator(i_SEL.reqRows), '搜索后列表应保持全量 2 行（不随搜索收窄）').toHaveCount(2);
  // 全选不受搜索影响：当前档 2 条全部勾选，角标 2
  await i_openBatchMenu(f);
  assert.equal((await f_menuItems(f.page, ['selectOperable'])).selectOperable.disabled, false, '有关键词时全选仍应可用（搜索不收窄勾选池）');
  await f.page.locator(i_SEL.selectAllButton).click();
  await expect(f.page.locator(i_SEL.batchCountBadge), '全选后角标应计当前档全部两条').toHaveText('2');
  // 再搜不存在的关键词回车：面板空态、列表仍全量 2 行，全选仍可用（列表未收窄，当前档仍有可勾选条目）
  await i_search(f, '不存在的关键词');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  await expect(f.page.locator(i_SEL.searchPanelBody), '无命中时面板应显示空态提示').toContainText(/没有|无.*命中|未找到/);
  await expect(f.page.locator('#searchPanel .hit-row.item'), '无命中时面板不应有命中行').toHaveCount(0);
  await expect(f.page.locator(i_SEL.reqRows), '无命中时列表应保持全量 2 行（不随搜索收窄）').toHaveCount(2);
  await i_openBatchMenu(f);
  const menu = await f_menuItems(f.page, ['selectOperable']);
  assert.equal(menu.selectOperable.visible, true, '无命中时全选仍应作为菜单项在场');
  assert.equal(menu.selectOperable.disabled, false, '搜索无命中不再禁用全选（列表未收窄，当前档仍有两条可勾选）');
});

/**
 * 场景：SC-10 栏高不足时档位区滚动让位，迁入的三个入口与排序按钮仍完整可见、可点、贴栏底（SPEC-05）。
 * 输入：【界面】已接受档两条并勾选一条；视口压到 1100×380（矮窗）。
 * 预期：档位区出现竖向滚动（内容高 > 可视高）；批量入口、AI 入口、排序按钮都在筛选栏矩形内、不被裁切
 *（中心点命中自身）、与排序按钮同中轴（偏差 ≤3px）；筛选栏无横向溢出；排序按钮仍是栏内最底部控件。
 * 单号：REQ-20261204-006。
 */
test('SC-10 栏高不足时档位区滚动让位、迁入入口与排序按钮保持可见可点', async function testShortViewportKeepsRailEntriesVisibleWhileChipsScroll(t) {
  const items = [i_item(1, { status: 'accepted' }), i_item(2, { status: 'accepted' })];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  await i_lane(f, 'accepted');
  await i_row(f, items[0].id).getByRole('checkbox').check();
  await f.page.setViewportSize({ width: 1100, height: 380 });
  const facts = await f_layoutFacts(f.page);
  const chips = await f.page.evaluate(() => {
    const el = document.querySelector('#filterChips');
    return { scrollHeight: el.scrollHeight, clientHeight: el.clientHeight };
  });
  assert.ok(chips.scrollHeight > chips.clientHeight, `矮窗下档位区应出现竖向滚动（内容 ${chips.scrollHeight} > 可视 ${chips.clientHeight}）`);
  const sort = await f_part(f.page, 'reqSortToggle');
  for (const id of ['batchMenuToggle', 'laneQuickEntry', 'reqSortToggle']) {
    const part = await f_part(f.page, id);
    assert.equal(part.visible, true, `${id} 应可见`);
    assert.ok(part.left >= facts.barLeft - 0.5 && part.right <= facts.barRight + 0.5, `${id} 不应越出筛选栏左右边界`);
    assert.ok(part.top >= facts.barTop - 0.5 && part.bottom <= facts.barBottom + 0.5, `${id} 不应越出筛选栏上下边界`);
    assert.ok(Math.abs(part.cx - sort.cx) <= 3, `${id} 应与排序按钮同中轴（偏差 ${(part.cx - sort.cx).toFixed(1)}px）`);
    assert.equal(await i_hitsItself(f.page.locator(`#${id}`)), true, `${id} 中心点应可命中（未被裁切或遮挡）`);
  }
  assert.ok(facts.overflowX <= 1, `筛选栏不应横向溢出（超出 ${facts.overflowX}px）`);
  assert.ok(facts.sortBottom >= facts.lowestControlBottom - 0.5, '排序按钮应是栏内最底部的可见控件');
});

/**
 * 场景：SC-11 看板轮询刷新只重写档位区，迁入的入口不随刷新重建，勾选与显隐状态保持；
 * 数据变化后入口启停随刷新同步（SPEC-05 / SPEC-02）。
 * 输入：【界面】已接受档两条，勾选一条，页面周期定时挂起；【时钟】手动推进两拍轮询；
 * 再把勾选条目经完善索引标为「已完善」后推进一拍。
 * 预期：两拍后批量入口、AI 入口与排序按钮仍是同一节点（未被重建）；当前档仍是已接受、角标仍为 1、
 * 入口仍可见可用；完善索引把该条目标为已完善后，入口随刷新转禁用且悬浮说明说明原因（证明刷新确实生效）。
 * 单号：REQ-20261204-006。
 */
test('SC-11 轮询刷新不重建筛选栏入口、勾选与显隐保持', async function testPollRefreshKeepsRailEntriesAndSelection(t) {
  const items = [i_item(1, { status: 'accepted' }), i_item(2, { status: 'accepted' })];
  const f = await i_openReqBoard(t, i_boardData({ items, pageClock: true }));
  await i_lane(f, 'accepted');
  await i_row(f, items[0].id).getByRole('checkbox').check();
  await f.page.evaluate(() => {
    for (const id of ['batchMenuToggle', 'laneQuickEntry', 'reqSortToggle']) document.querySelector(`#${id}`).dataset.qaMark = 'kept';
  });
  await i_runPollCycle(f);
  await i_runPollCycle(f);
  const marks = await f.page.evaluate(() => ({
    entries: ['batchMenuToggle', 'laneQuickEntry', 'reqSortToggle'].map((id) => document.querySelector(`#${id}`).dataset.qaMark || ''),
    activeLane: document.querySelector('#filterChips .filter-chip.active')?.dataset.filter || '',
  }));
  assert.deepEqual(marks.entries, ['kept', 'kept', 'kept'], '轮询刷新不应重建筛选栏内的批量入口 / AI 入口 / 排序按钮');
  assert.equal(marks.activeLane, 'accepted', '轮询刷新后当前档应保持');
  await expect(f.page.locator(i_SEL.batchCountBadge), '轮询刷新后勾选应保持').toHaveText('1');
  let quick = await f_part(f.page, 'laneQuickEntry');
  assert.equal(quick.visible && !quick.disabled, true, '轮询刷新后 AI 入口应仍可见可用');
  // 数据变化：两条都已完善（勾选条目经完善索引标为已完善），刷新后入口应转禁用并说明原因
  const indexFile = `${i_BOARD_ROOT}/runtime/refine/states.json`;
  f.environment.fs.writeTextFile(indexFile, JSON.stringify({ version: 1, items: Object.fromEntries(items.map((it) => [it.id, { state: 'refined', updatedAt: '2026-10-02T08:00:00Z' }])) }));
  await i_runPollCycle(f);
  quick = await f_part(f.page, 'laneQuickEntry');
  assert.equal(quick.disabled, true, '两条都已完善后入口应随刷新转禁用');
  assert.ok(quick.title.startsWith('暂无可完善候选'), `两条都已完善后悬浮说明应说明原因（实际「${quick.title}」）`);
});

/**
 * 场景：SC-12 批量「移入计划」在途时入口区呈现忙碌态——菜单项显示忙碌文案并禁用、全选 / 全不选禁用、
 * 角标保持；放行后恢复且只发一次流转请求（SPEC-04）。
 * 输入：【界面】已接受档一条并勾选；【网络】该条目状态 POST 被 wait 闸门挂起；经菜单点「移入计划」。
 * 预期：在途期间「移入计划」文字为「移入中…」且禁用，「驳回待接受」「全选」「全不选」禁用，角标仍为 1，
 * 批量入口仍可见；放行后条目落盘 planned，菜单项文字恢复、该档角标隐藏，状态 POST 仅 1 次。
 * 单号：REQ-20261204-006。
 */
test('SC-12 移入计划在途时入口区忙碌禁用、放行后恢复且不重复请求', async function testMoveToPlanBusyStateDisablesRailMenuAndRecovers(t) {
  const items = [i_item(1, { status: 'accepted' })];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  await i_lane(f, 'accepted');
  await i_row(f, items[0].id).getByRole('checkbox').check();
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: `/api/item/${items[0].id}/status`, wait: gate.promise, once: true });
  try {
    await i_openBatchMenu(f);
    await f.page.locator(i_SEL.planAddButton).click();
    await expect(f.page.locator(i_SEL.planAddButton), '在途期间移入计划应禁用').toBeDisabled();
    const menu = await f_menuItems(f.page, ['planAdd', 'planReject', 'selectOperable', 'selectNone']);
    assert.equal(menu.planAdd.text, '移入中…', `在途期间应显示忙碌文案「移入中…」（实际「${menu.planAdd.text}」）`);
    assert.equal(menu.planReject.disabled, true, '在途期间驳回待接受应禁用');
    assert.equal(menu.selectOperable.disabled, true, '在途期间全选应禁用');
    assert.equal(menu.selectNone.disabled, true, '在途期间全不选应禁用');
    await expect(f.page.locator(i_SEL.batchCountBadge), '在途期间角标应保持').toHaveText('1');
    assert.equal((await f_part(f.page, 'batchMenuToggle')).visible, true, '在途期间批量入口应保持可见');
  } finally { gate.resolve(); }
  await expect.poll(() => i_readState(f, items[0].id).status, { message: '放行后条目应落盘 planned' }).toBe('planned');
  assert.equal(f.requests('POST', `/api/item/${items[0].id}/status`).length, 1, '移入计划不应重复发送流转请求');
  await expect(f.page.locator(i_SEL.planAddButton), '放行后菜单项应恢复可用文案').toHaveText('移入计划');
  await expect(f.page.locator(i_SEL.batchCountBadge), '流转完成后勾选清除、角标应隐藏').toBeHidden();
});
