// BUG-20261206-001 本单新行为红灯用例：需求页筛选栏「AI 开发 / 测试 / 分析」入口改图标按钮，
// 「全选 / 全不选」与批量操作按钮（接受所选 / 移入计划 / 驳回待接受 / 移出计划）收敛为像排序一样的
// 二级菜单（触发按钮 #batchMenuToggle + 浮层菜单 #batchMenu，菜单项保留原按钮 id）。
// 真实页面 + 生产前后端（lite 装配），只测界面新行为；批量流转链路本身由修订后的
// requirements-batch.test.mjs 守护，本文件只登记入口形态、菜单交互、按档集合、动作落盘、
// 布局收敛与中英文同步六组新行为（登记给开发，实现前预期红灯）。
// 断言约定：本单新行为的判定用 node:assert（红灯必须是断言失败）；存在性断言用 locator.count()
// 先行快速判红（元素缺失立即 ERR_ASSERTION，不靠超时）；就绪等待用 expect。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_item, i_openReqBoard, i_readState } from '../../lib/lite-board.mjs';
import { i_openBatchMenu, i_row, i_lane, i_SEL } from '../../lib/req-selectors.mjs';

// 私有：读 AI 快捷入口的图标化事实（真实页面测量）。visible 用客户端矩形判断（display:none 无矩形）。
async function f_quickEntryFacts(page) {
  return page.evaluate(() => {
    const el = document.querySelector('#laneQuickEntry');
    if (!el) return null;
    return {
      visible: el.getClientRects().length > 0,
      text: (el.textContent || '').trim(),
      svg: el.querySelectorAll('svg').length,
      label: el.getAttribute('aria-label'),
      title: el.getAttribute('title') || '',
    };
  });
}

// 私有：读筛选栏操作区的布局事实（可见控件集合、图标化、同轴、溢出）。
async function f_railFacts(page) {
  return page.evaluate(() => {
    const bar = document.querySelector('#filterBar');
    const barRect = bar.getBoundingClientRect();
    const ids = ['batchMenuToggle', 'laneQuickEntry', 'reqSortToggle'];
    const pick = (id) => {
      const el = document.querySelector(`#${id}`);
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      return {
        visible: el.getClientRects().length > 0,
        inRail: !!el.closest('#filterBar'),
        text: (el.textContent || '').trim(),
        svg: el.querySelectorAll('svg').length,
        left: rect.left, right: rect.right, cx: rect.left + rect.width / 2,
      };
    };
    return {
      overflowX: bar.scrollWidth - bar.clientWidth,
      parts: Object.fromEntries(ids.map((id) => [id, pick(id)])),
      flatTextButtons: [...bar.querySelectorAll('button')]
        .filter((b) => b.getClientRects().length > 0 && /移入计划|接受所选|驳回待接受|移出计划|▶ AI/.test((b.textContent || '').trim()))
        .map((b) => (b.textContent || '').trim()),
    };
  });
}

/**
 * 场景：SC-01 AI 快捷入口按档图标化——入口档下不再显示「▶ AI 分析 / ▶ AI 开发」文字，
 * 语义由读屏名称（aria-label）与悬浮提示承载；非入口档隐藏与可用性规则不变（EXPECT-01）。
 * （待测试档原为「AI 测试」入口档，随 REQ-20261210-011 AI 测试功能下线取消，其隐藏断言由
 * rail-actions-paths SC-07 与 ui/tasks/ai-testing-offline-req-20261210-011 承接。）
 * 输入：【界面】播种待接受 / 已接受 / 已计划 / 待测试各一条，依次切档观察入口。
 * 预期：待接受、待测试档无入口；两个入口档可见文本为空、恰含一个内联 SVG、aria-label 分别为
 * 「AI 分析 / AI 开发」、title 沿用既有长说明。
 * 单号：BUG-20261206-001。 单号：REQ-20261210-011（待测试档入口随 AI 测试下线取消，移除该档图例）。
 */
test('SC-01 AI 快捷入口按档图标化且读屏名称按档正确', async function testAiQuickEntryIsIconOnlyWithAriaLabelPerLane(t) {
  const items = [
    i_item(1),
    i_item(2, { status: 'accepted' }),
    i_item(3, { status: 'planned' }),
    i_item(4, { status: 'in-progress', agentCompletedAt: '2026-10-01T08:00:00.000Z' }),
  ];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  await expect(f.page.locator(i_SEL.board), '需求列表区应可见').toBeVisible();
  // 待接受档：无入口（既有规则保持；入口存在但整体隐藏）
  let facts = await f_quickEntryFacts(f.page);
  assert.equal(facts.visible, false, '待接受档不应显示 AI 快捷入口（现状即隐藏，守护不回退）');
  const lanes = [['accepted', 'AI 分析'], ['planned', 'AI 开发']];
  for (const [lane, label] of lanes) {
    await i_lane(f, lane);
    await expect(f.page.locator(i_SEL.laneQuickEntry), `${lane} 档 AI 快捷入口应可见`).toBeVisible();
    facts = await f_quickEntryFacts(f.page);
    assert.equal(facts.text, '', `${lane} 档：入口应图标化（无可见文字；现状为「▶ ${label}」文字按钮）`);
    assert.equal(facts.svg, 1, `${lane} 档：入口应恰含一个内联 SVG 图标`);
    assert.equal(facts.label, label, `${lane} 档：读屏名称应为「${label}」（现状 aria-label 为「▶ ${label}」）`);
    assert.ok(facts.title.includes(label), `${lane} 档：悬浮提示应保留既有说明（含「${label}」）`);
  }
});

/**
 * 场景：SC-02 「批量操作」触发按钮与菜单项一一对应——触发按钮读屏名称 / aria 状态正确，
 * 菜单内保留原按钮 id 与按档集合，无勾选时流转项禁用，「已选 N 项」计数行与触发按钮角标随勾选变化，
 * 非可勾选档触发按钮整体隐藏（EXPECT-02）。
 * 输入：【界面】播种待接受 / 已接受 / 已计划 / 已完成各一条，逐档勾选观察。
 * 预期：已接受档触发按钮可见（aria-label=批量操作、aria-expanded/aria-controls 正确）；菜单内
 * 全选 / 全不选 / 移入计划 / 驳回待接受在场（接受所选 / 移出计划不在），无勾选时流转项禁用、
 * 全不选禁用；勾选后角标「1」、计数行「已选 1 项」、流转项启用；待接受档恰多出「接受所选」；
 * 已计划档恰为「移出计划」；已完成档触发按钮隐藏。
 * 单号：BUG-20261206-001。
 */
test('SC-02 批量操作菜单触发按钮与菜单项按档一一对应', async function testBatchMenuTriggerAndItemsMapOneToOnePerLane(t) {
  const items = [i_item(1), i_item(2, { status: 'accepted' }), i_item(3, { status: 'planned' }), i_item(4, { status: 'done' })];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  await expect(f.page.locator(i_SEL.board), '需求列表区应可见').toBeVisible();
  const toggle = f.page.locator(i_SEL.batchMenuToggle);
  // 已接受档：触发按钮在场且 aria 语义正确
  await i_lane(f, 'accepted');
  assert.equal(await toggle.count(), 1, '筛选栏应有「批量操作」触发按钮（现状无，平铺按钮组未收敛）');
  await expect(toggle, '批量操作触发按钮应可见').toBeVisible();
  assert.equal(await toggle.getAttribute('aria-label'), '批量操作', '触发按钮读屏名称应为「批量操作」');
  assert.equal(await toggle.getAttribute('aria-controls'), 'batchMenu', '触发按钮应通过 aria-controls 指向批量菜单');
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false', '菜单未展开时 aria-expanded 应为 false');
  // 无勾选展开菜单：计数行「已选 0 项」；全选可用、全不选禁用；流转项禁用且无跨档项
  await i_openBatchMenu(f);
  await expect(f.page.locator(i_SEL.batchMenu), '批量菜单应随触发按钮展开').toBeVisible();
  assert.equal(await f.page.locator(i_SEL.batchSelCount).textContent(), '已选 0 项', '菜单状态行应显示「已选 0 项」');
  await expect(f.page.locator(i_SEL.selectAllButton), '全选应为菜单项').toBeVisible();
  await expect(f.page.locator(i_SEL.selectNoneButton), '全不选应为菜单项且无勾选时禁用').toBeDisabled();
  await expect(f.page.locator(i_SEL.planAddButton), '移入计划应为菜单项且无勾选时禁用').toBeDisabled();
  await expect(f.page.locator(i_SEL.planRejectButton), '驳回待接受应为菜单项且无勾选时禁用').toBeDisabled();
  await expect(f.page.locator(i_SEL.acceptSelectedButton), '待接受档的「接受所选」不应出现在已接受档菜单').toBeHidden();
  await expect(f.page.locator(i_SEL.planRemoveButton), '已计划档的「移出计划」不应出现在已接受档菜单').toBeHidden();
  // 勾选一条：角标「1」、计数行与流转项启用同步
  await i_row(f, items[1].id).getByRole('checkbox').check();
  await expect(f.page.locator(i_SEL.batchCountBadge), '触发按钮角标应显示当前档勾选数 1').toHaveText('1');
  await expect(f.page.locator(i_SEL.batchSelCount), '菜单状态行应随勾选更新').toHaveText('已选 1 项');
  await expect(f.page.locator(i_SEL.planAddButton), '有勾选后「移入计划」应启用').toBeEnabled();
  await expect(f.page.locator(i_SEL.planRejectButton), '有勾选后「驳回待接受」应启用').toBeEnabled();
  // 待接受档：集合恰为「全选 / 全不选 / 接受所选」
  await i_lane(f, 'submitted');
  await i_openBatchMenu(f);
  await expect(f.page.locator(i_SEL.acceptSelectedButton), '待接受档菜单应含「接受所选」').toBeVisible();
  await expect(f.page.locator(i_SEL.planAddButton), '待接受档菜单不应含「移入计划」').toBeHidden();
  // 已计划档：集合恰为「全选 / 全不选 / 移出计划」
  await i_lane(f, 'planned');
  await i_openBatchMenu(f);
  await expect(f.page.locator(i_SEL.planRemoveButton), '已计划档菜单应含「移出计划」').toBeVisible();
  await expect(f.page.locator(i_SEL.planRejectButton), '已计划档菜单不应含「驳回待接受」').toBeHidden();
  // 已完成档：非可勾选档，触发按钮整体隐藏
  await i_lane(f, 'done');
  await expect(toggle, '已完成档不应显示批量操作触发按钮').toBeHidden();
});

/**
 * 场景：SC-03 菜单开合与键盘交互对齐排序菜单口径（EXPECT-03）——点击触发开 / 合；展开后焦点
 * 进入菜单；Esc 收起且焦点回触发按钮；焦点移出收起；点击菜单与触发按钮以外收起；收起后可再展开。
 * 输入：【界面】已接受档一条条目。
 * 预期：以上每条收起路径后菜单隐藏、aria-expanded=false；Esc 后 document.activeElement 为触发按钮。
 * 单号：BUG-20261206-001。
 */
test('SC-03 批量菜单开合与键盘交互对齐排序菜单口径', async function testBatchMenuOpenCloseAndKeyboardParityWithSortMenu(t) {
  const f = await i_openReqBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' })] }));
  await expect(f.page.locator(i_SEL.board), '需求列表区应可见').toBeVisible();
  const toggle = f.page.locator(i_SEL.batchMenuToggle);
  assert.equal(await toggle.count(), 1, '筛选栏应有「批量操作」触发按钮（现状无，交互无从谈起）');
  await i_lane(f, 'accepted');
  // 展开：菜单可见、焦点进入菜单、aria-expanded=true
  await i_openBatchMenu(f);
  await expect(f.page.locator(i_SEL.batchMenu), '菜单应展开').toBeVisible();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true', '展开后 aria-expanded 应为 true');
  assert.equal(
    await f.page.evaluate(() => !!(document.activeElement && document.activeElement.closest('#batchMenu'))),
    true, '展开后焦点应进入菜单（首个可用菜单项）',
  );
  // Esc：只收起菜单，焦点回触发按钮
  await f.page.keyboard.press('Escape');
  await expect(f.page.locator(i_SEL.batchMenu), 'Esc 后菜单应收起').toBeHidden();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false', '收起后 aria-expanded 应为 false');
  assert.equal(await f.page.evaluate(() => document.activeElement && document.activeElement.id), 'batchMenuToggle', 'Esc 后焦点应回触发按钮');
  // 焦点移出（Tab 把焦点移到菜单外控件）：菜单收起，不抢焦点
  await i_openBatchMenu(f);
  await f.page.keyboard.press('Tab');
  await expect(f.page.locator(i_SEL.batchMenu), '焦点移出菜单后应收起').toBeHidden();
  // 点击菜单与触发按钮以外：只收起菜单
  await i_openBatchMenu(f);
  await f.page.locator(i_SEL.reqList).click({ position: { x: 200, y: 10 } });
  await expect(f.page.locator(i_SEL.batchMenu), '点击菜单与触发按钮以外后菜单应收起').toBeHidden();
  // 收起后再点触发按钮可重新展开（开合可重复）
  await toggle.click();
  await expect(f.page.locator(i_SEL.batchMenu), '再次点击触发按钮应重新展开菜单').toBeVisible();
  await toggle.click();
  await expect(f.page.locator(i_SEL.batchMenu), '再点触发按钮应收起菜单（开合切换）').toBeHidden();
});

/**
 * 场景：SC-04 菜单项执行原动作且批量行为不回退（EXPECT-04）——菜单「全选」勾选当前档全部条目，
 * 菜单「移入计划」「驳回待接受」走原批量链路，条目状态独立落盘（runtime/status），未勾选条目不受影响。
 * 输入：【界面】三条已接受条目 A/B/C；只勾选 A 经菜单移入计划，再勾选 B 经菜单驳回。
 * 预期：全选后 A/B/C 复选框全部勾选、角标「3」；A 落盘 planned；B 落盘 submitted；C 保持 accepted；
 * 动作执行后菜单收起、勾选清除（角标隐藏）。
 * 单号：BUG-20261206-001。
 */
test('SC-04 经菜单执行全选与流转后状态独立落盘', async function testMenuActionsPersistThroughOriginalBatchPipeline(t) {
  const items = [i_item(1, { status: 'accepted' }), i_item(2, { status: 'accepted' }), i_item(3, { status: 'accepted' })];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  await expect(f.page.locator(i_SEL.board), '需求列表区应可见').toBeVisible();
  const toggle = f.page.locator(i_SEL.batchMenuToggle);
  assert.equal(await toggle.count(), 1, '筛选栏应有「批量操作」触发按钮（现状无，菜单动作无从执行）');
  await i_lane(f, 'accepted');
  // 菜单「全选」：当前档全部勾选、角标 3
  await i_openBatchMenu(f);
  await f.page.locator(i_SEL.selectAllButton).click();
  await expect(f.page.locator(i_SEL.batchMenu), '选择类动作执行后菜单应收起').toBeHidden();
  await expect(f.page.locator(i_SEL.listCheckedInputs), '全选后当前档三条复选框应全部勾选').toHaveCount(3);
  await expect(f.page.locator(i_SEL.batchCountBadge), '全选后角标应显示 3').toHaveText('3');
  // 只勾选 A（先全不选清场）经菜单「移入计划」：A 落盘 planned，B/C 不动
  await i_openBatchMenu(f);
  await f.page.locator(i_SEL.selectNoneButton).click();
  await i_row(f, items[0].id).getByRole('checkbox').check();
  await i_openBatchMenu(f);
  await f.page.locator(i_SEL.planAddButton).click();
  await expect.poll(() => i_readState(f, items[0].id).status, { message: 'A 应经菜单移入计划落盘 planned' }).toBe('planned');
  assert.equal(i_readState(f, items[1].id).status, 'accepted', 'B 不应被移入计划');
  assert.equal(i_readState(f, items[2].id).status, 'accepted', 'C 不应被移入计划');
  // 勾选 B 经菜单「驳回待接受」：B 落盘 submitted
  await i_row(f, items[1].id).getByRole('checkbox').check();
  await i_openBatchMenu(f);
  await f.page.locator(i_SEL.planRejectButton).click();
  await expect.poll(() => i_readState(f, items[1].id).status, { message: 'B 应经菜单驳回落盘 submitted' }).toBe('submitted');
  assert.equal(i_readState(f, items[2].id).status, 'accepted', 'C 不应被驳回');
  // 流转后勾选清除、角标隐藏
  await expect(f.page.locator(i_SEL.batchCountBadge), '流转完成后角标应隐藏（勾选清除）').toBeHidden();
});

/**
 * 场景：SC-05 筛选栏布局收敛（EXPECT-05）——可勾选档勾选态下操作区恰为三个图标按钮
 * （批量操作 → AI 快捷入口 → 排序），图标化、同中轴、不越界、无横向溢出；平铺按钮组退场。
 * 输入：【界面】已接受档两条条目并勾选一条，使触发按钮角标、AI 入口、排序同时可见。
 * 预期：三个可见图标按钮均在筛选栏内、可见文本为空、水平中心与排序按钮偏差 ≤3px；
 * 筛选栏无横向溢出；#selGroup 平铺按钮组不存在；栏内不再有「移入计划 / 接受所选 / ▶ AI」等文字按钮。
 * 单号：BUG-20261206-001。
 */
test('SC-05 筛选栏操作区收敛为三个图标按钮且无平铺文字按钮', async function testRailConvergesToThreeIconButtonsWithoutFlatButtons(t) {
  const items = [i_item(1, { status: 'accepted' }), i_item(2, { status: 'accepted' })];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  await expect(f.page.locator(i_SEL.board), '需求列表区应可见').toBeVisible();
  await i_lane(f, 'accepted');
  await i_row(f, items[0].id).getByRole('checkbox').check();
  const facts = await f_railFacts(f.page);
  assert.ok(facts.parts.batchMenuToggle, '筛选栏应有「批量操作」触发按钮（现状无，布局未收敛）');
  assert.equal(await f.page.locator('#selGroup').count(), 0, '平铺批量动作组 #selGroup 不应再存在');
  assert.deepEqual(facts.flatTextButtons, [], '筛选栏不应再有「移入计划 / 接受所选 / 驳回待接受 / 移出计划 / ▶ AI」平铺文字按钮');
  for (const id of ['batchMenuToggle', 'laneQuickEntry', 'reqSortToggle']) {
    const part = facts.parts[id];
    assert.equal(part.visible, true, `#${id} 应可见（已接受档勾选态下三图标同时在场）`);
    assert.equal(part.inRail, true, `#${id} 应渲染在筛选栏 #filterBar 内`);
    assert.equal(part.text, '', `#${id} 应图标化（无可见文字）`);
    assert.ok(part.left >= facts.parts.reqSortToggle.left - 20 && part.right <= facts.parts.reqSortToggle.right + 20, `#${id} 不应越出筛选栏图标列（与排序按钮水平范围偏差应 ≤20px）`);
    assert.ok(Math.abs(part.cx - facts.parts.reqSortToggle.cx) <= 3, `#${id} 应与排序按钮同中轴纵排（中心水平偏差 ${Math.abs(part.cx - facts.parts.reqSortToggle.cx).toFixed(1)}px 应 ≤3px）`);
  }
  assert.ok(facts.overflowX <= 1, `筛选栏不应出现横向溢出（超出 ${facts.overflowX}px）`);
});

/**
 * 场景：SC-06 中英文界面同步（EXPECT-06）——英文界面下 AI 入口读屏名称为 AI analysis，
 * 批量触发按钮读屏名称为 Batch actions，菜单项与计数行按既有词条显示英文。
 * 输入：【界面】已接受档一条条目，点「中/EN」切换英文后观察。
 * 预期：入口 aria-label=AI analysis；触发按钮 aria-label=Batch actions；菜单内「Select all /
 * Select none」可见；勾选后计数行为「1 selected」。
 * 单号：BUG-20261206-001。
 */
test('SC-06 英文界面入口读屏名称与菜单文案同步翻译', async function testEnglishLocaleTranslatesEntryAriaAndMenuItems(t) {
  const items = [i_item(1, { status: 'accepted' })];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  await expect(f.page.locator(i_SEL.board), '需求列表区应可见').toBeVisible();
  await i_lane(f, 'accepted');
  const toggle = f.page.locator(i_SEL.batchMenuToggle);
  assert.equal(await toggle.count(), 1, '筛选栏应有「批量操作」触发按钮（现状无）');
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('html'), '切换后界面语言为英文').toHaveAttribute('lang', 'en');
  assert.equal(await f.page.locator(i_SEL.laneQuickEntry).getAttribute('aria-label'), 'AI analysis', '英文界面 AI 入口读屏名称应为 AI analysis');
  assert.equal(await toggle.getAttribute('aria-label'), 'Batch actions', '英文界面触发按钮读屏名称应为 Batch actions');
  await i_openBatchMenu(f);
  await expect(f.page.locator(i_SEL.selectAllButton), '英文菜单应含 Select all').toContainText('Select all');
  await expect(f.page.locator(i_SEL.selectNoneButton), '英文菜单应含 Select none').toContainText('Select none');
  await i_row(f, items[0].id).getByRole('checkbox').check();
  await expect(f.page.locator(i_SEL.batchSelCount), '英文菜单计数行应显示 1 selected').toHaveText('1 selected');
});
