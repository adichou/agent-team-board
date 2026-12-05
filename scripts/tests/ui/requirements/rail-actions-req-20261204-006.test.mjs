// REQ-20261204-006 需求抽屉栏按钮布局优化：把列表头工具栏里的三组操作按钮迁入左下角筛选栏、
// 在排序按钮上方按固定次序纵排——自下而上为「排序 → AI 快捷入口（▶ AI 分析 / ▶ AI 开发 / ▶ AI 测试，
// 按选中档显示正确按钮）→ 全选 / 全不选 → 选中后的批量动作按钮（接受所选 / 移入计划 / 驳回待接受 /
// 移出计划 + 已选数量）」；列表头不再保留这三组按钮（避免双入口）。
// 现状（调整前）：三组按钮全部渲染在列表头 #reqCaption 的横向工具栏里（#captionActions），
// 不在筛选栏 #filterBar 内，与排序按钮分处两角。
// 黑盒口径：lite 装配开真实页面，播种待接受 / 已接受 / 已计划 / 待测试四档条目，只读测量按钮的
// 归属容器、相对位置、文案与启停；不检查源码字符串、不 Mock 业务函数。按钮点击行为（批量流转、
// 快捷创建任务）由 requirements-batch.test.mjs、requirements-tasks.test.mjs 等既有用例守护，
// 本单只登记「迁位 + 纵排」的新行为红灯。
// 断言约定：本单新行为的判定用 node:assert（红灯必须是断言失败），就绪等待用 expect。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_item, i_openReqBoard } from '../../lib/lite-board.mjs';
import { i_lane, i_row, i_SEL } from '../../lib/req-selectors.mjs';

// 私有：读需求页三组操作按钮与排序按钮的布局事实（真实页面测量）。
// inRail / inCaption 用 closest 判断按钮归属容器（筛选栏 #filterBar / 列表头工具栏 #reqCaption）；
// visible 用客户端矩形判断（display:none 无矩形）；相邻断言的容差 1px 吸收取整误差。
async function f_railFacts(page) {
  return page.evaluate(() => {
    const ids = ['reqSortToggle', 'laneQuickEntry', 'selectOperable', 'selectNone', 'selGroup'];
    const bar = document.querySelector('#filterBar');
    const pick = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      return {
        visible: el.getClientRects().length > 0,
        inRail: !!el.closest('#filterBar'),
        inCaption: !!el.closest('#reqCaption'),
        top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right,
        cx: rect.left + rect.width / 2,
        text: (el.textContent || '').trim(),
        disabled: el.disabled === true,
      };
    };
    const barRect = bar.getBoundingClientRect();
    return {
      bar: { left: barRect.left, right: barRect.right, overflowX: bar.scrollWidth - bar.clientWidth },
      parts: Object.fromEntries(ids.map((id) => [id, pick(`#${id}`)])),
      batchTexts: [...document.querySelectorAll('#selGroup button')]
        .filter((b) => b.getClientRects().length > 0)
        .map((b) => (b.textContent || '').trim()),
    };
  });
}

/**
 * 场景：SC-01 三组操作按钮（AI 快捷入口、全选 / 全不选、批量动作组）渲染在左下角筛选栏内、
 * 按用户要求纵排，列表头工具栏不再保留这三组按钮（SPEC-01）。
 * 输入：【界面】播种待接受 / 已接受 / 已计划各一条，默认「待接受」档打开需求页。
 * 预期：四个控件都在 #filterBar 内、不在 #reqCaption 内；可见控件自上而下按
 * 「全选 → 全不选 → 排序」排列（批量动作组与 AI 入口本档隐藏，位置归 SC-02 / SC-04 验证）。
 * 单号：REQ-20261204-006。
 */
test('SC-01 三组操作按钮迁入左下角筛选栏并按序纵排', async function testRailButtonsRenderInsideFilterBarInStackOrder(t) {
  const items = [i_item(1, { status: 'submitted' }), i_item(2, { status: 'accepted' }), i_item(3, { status: 'planned' })];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  await expect(f.page.locator(i_SEL.board), '需求列表区应可见').toBeVisible();
  const facts = await f_railFacts(f.page);
  for (const id of ['laneQuickEntry', 'selectOperable', 'selectNone', 'selGroup']) {
    assert.equal(facts.parts[id].inRail, true, `#${id} 应渲染在左下角筛选栏 #filterBar 内（现状渲染在列表头工具栏）`);
    assert.equal(facts.parts[id].inCaption, false, `#${id} 不应再保留在列表头工具栏 #reqCaption 内（避免双入口）`);
  }
  assert.ok(facts.parts.selectOperable.visible, '待接受档为可勾选档，「全选」应可见');
  assert.ok(facts.parts.selectOperable.top < facts.parts.selectNone.top, '筛选栏内「全选」应排在「全不选」上方');
  assert.ok(facts.parts.selectNone.top < facts.parts.reqSortToggle.top, '选择按钮组应排在排序按钮上方（排序贴栏底）');
});

/**
 * 场景：SC-02 AI 快捷入口按选中档显示正确按钮，且紧贴排序按钮正上方（SPEC-02）。
 * 输入：【界面】播种待接受 / 已接受 / 已计划 / 待测试各一条，依次切换档位观察快捷入口。
 * 预期：已接受档显示「▶ AI 分析」、已计划档显示「▶ AI 开发」、待测试档显示「▶ AI 测试」，
 * 待接受档无入口；三个档位下入口都在筛选栏内、底边紧贴排序按钮顶边（直接上方，间距 ≤14px）。
 * 单号：REQ-20261204-006。
 */
test('SC-02 AI 快捷入口按选中档显示正确按钮且紧贴排序按钮上方', async function testLaneQuickEntryShowsCorrectLabelPerLaneAboveSortToggle(t) {
  const items = [
    i_item(1, { status: 'submitted' }),
    i_item(2, { status: 'accepted' }),
    i_item(3, { status: 'planned' }),
    i_item(4, { status: 'in-progress', agentCompletedAt: '2026-10-01T08:00:00.000Z' }),
  ];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  await expect(f.page.locator(i_SEL.board), '需求列表区应可见').toBeVisible();
  const factsOf = () => f_railFacts(f.page);
  // 待接受档：无 AI 快捷入口（既有规则保持）
  const initialFacts = await factsOf();
  assert.equal(initialFacts.parts.laneQuickEntry.visible, false, '待接受档不应显示 AI 快捷入口');
  const lanes = [
    ['accepted', '▶ AI 分析'],
    ['planned', '▶ AI 开发'],
    ['confirming', '▶ AI 测试'],
  ];
  for (const [lane, label] of lanes) {
    await i_lane(f, lane);
    await expect(f.page.locator(i_SEL.laneQuickEntry), `${lane} 档 AI 快捷入口应可见`).toBeVisible();
    const facts = await factsOf();
    assert.equal(facts.parts.laneQuickEntry.inRail, true, `${lane} 档：快捷入口应渲染在筛选栏 #filterBar 内`);
    assert.equal(facts.parts.laneQuickEntry.text, label, `${lane} 档：快捷入口文案应为「${label}」`);
    assert.equal(facts.parts.laneQuickEntry.disabled, false, `${lane} 档：有候选时快捷入口应可用`);
    assert.ok(
      facts.parts.laneQuickEntry.bottom <= facts.parts.reqSortToggle.top + 14,
      `${lane} 档：快捷入口应紧贴排序按钮正上方（底边与排序按钮顶边间距应 ≤14px，实际 ${(facts.parts.reqSortToggle.top - facts.parts.laneQuickEntry.bottom).toFixed(1)}px）`,
    );
  }
});

/**
 * 场景：SC-03 全选 / 全不选迁到 AI 快捷入口上方，既有显隐与启停规则不变（SPEC-03）。
 * 输入：【界面】播种待接受 / 已接受各一条；已接受档观察后切「已完成」档再观察。
 * 预期：已接受档两颗选择按钮在筛选栏内、可见，「全选」可用、「全不选」无勾选时禁用，
 * 且整体紧贴 AI 快捷入口上方；已完成档两颗按钮隐藏（非可勾选档）。
 * 单号：REQ-20261204-006。
 */
test('SC-03 全选全不选迁到 AI 快捷入口上方且档位规则不变', async function testSelectButtonsLiveInRailAboveQuickEntryWithLaneRules(t) {
  const items = [i_item(1, { status: 'submitted' }), i_item(2, { status: 'accepted' })];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  await expect(f.page.locator(i_SEL.board), '需求列表区应可见').toBeVisible();
  await i_lane(f, 'accepted');
  await expect(f.page.locator(i_SEL.selectAllButton), '已接受档「全选」应可见').toBeVisible();
  const facts = await f_railFacts(f.page);
  for (const id of ['selectOperable', 'selectNone']) {
    assert.equal(facts.parts[id].inRail, true, `#${id} 应渲染在筛选栏 #filterBar 内（现状渲染在列表头工具栏）`);
    assert.equal(facts.parts[id].inCaption, false, `#${id} 不应再保留在列表头工具栏内`);
  }
  assert.equal(facts.parts.selectOperable.disabled, false, '已接受档有可勾选条目，「全选」应可用');
  assert.equal(facts.parts.selectNone.disabled, true, '尚无勾选时「全不选」应禁用（既有规则保持）');
  assert.ok(
    facts.parts.selectNone.bottom <= facts.parts.laneQuickEntry.top + 1,
    `全选 / 全不选应整体位于 AI 快捷入口上方（「全不选」底边 ${facts.parts.selectNone.bottom.toFixed(1)} 应 ≤ 入口顶边 ${facts.parts.laneQuickEntry.top.toFixed(1)}）`,
  );
  // 已完成档：非可勾选档，选择按钮整体隐藏（既有规则在新位置保持）
  await i_lane(f, 'done');
  const doneFacts = await f_railFacts(f.page);
  assert.equal(doneFacts.parts.selectOperable.visible, false, '已完成档「全选」应隐藏');
  assert.equal(doneFacts.parts.selectNone.visible, false, '已完成档「全不选」应隐藏');
});

/**
 * 场景：SC-04 选中后的批量动作按钮出现在「全选」上方并按档正确（SPEC-04）。
 * 输入：【界面】播种待接受 / 已接受 / 已计划各一条，逐档勾选一条条目后观察批量动作组。
 * 预期：勾选后批量动作组在筛选栏内、整体紧贴「全选」上方；已接受档显示「已选 1 项 +
 * 移入计划 + 驳回待接受」，已计划档显示「移出计划」，待接受档显示「接受所选」；
 * 取消勾选后整组隐藏不占位。单号：REQ-20261204-006。
 */
test('SC-04 批量动作按钮出现在全选上方并按档正确', async function testBatchActionsAppearAboveSelectAllPerLane(t) {
  const items = [i_item(1, { status: 'submitted' }), i_item(2, { status: 'accepted' }), i_item(3, { status: 'planned' })];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  await expect(f.page.locator(i_SEL.board), '需求列表区应可见').toBeVisible();
  // 已接受档：勾选后批量动作组出现且位于全选上方
  await i_lane(f, 'accepted');
  await i_row(f, items[1].id).getByRole('checkbox').check();
  await expect(f.page.locator(i_SEL.selectionBar), '勾选后批量动作组应出现').toBeVisible();
  let facts = await f_railFacts(f.page);
  assert.equal(facts.parts.selGroup.inRail, true, '批量动作组应渲染在筛选栏 #filterBar 内（现状渲染在列表头工具栏）');
  assert.equal(facts.parts.selGroup.inCaption, false, '批量动作组不应再保留在列表头工具栏内');
  assert.ok(
    facts.parts.selGroup.bottom <= facts.parts.selectOperable.top + 1,
    `批量动作组应整体位于「全选」上方（组底边 ${facts.parts.selGroup.bottom.toFixed(1)} 应 ≤ 全选顶边 ${facts.parts.selectOperable.top.toFixed(1)}）`,
  );
  assert.equal(facts.parts.selGroup.text.includes('已选 1 项'), true, '批量动作组应显示「已选 1 项」');
  assert.deepEqual(facts.batchTexts, ['移入计划', '驳回待接受'], '已接受档批量按钮应为「移入计划 / 驳回待接受」，不出其他档按钮');
  // 取消勾选：整组隐藏不占位（既有规则保持）
  await i_row(f, items[1].id).getByRole('checkbox').uncheck();
  await expect(f.page.locator(i_SEL.selectionBar), '取消勾选后批量动作组应隐藏').toBeHidden();
  // 已计划档：移出计划
  await i_lane(f, 'planned');
  await i_row(f, items[2].id).getByRole('checkbox').check();
  await expect(f.page.locator(i_SEL.selectionBar), '已计划档勾选后批量动作组应出现').toBeVisible();
  facts = await f_railFacts(f.page);
  assert.deepEqual(facts.batchTexts, ['移出计划'], '已计划档批量按钮应为「移出计划」');
  assert.ok(
    facts.parts.selGroup.bottom <= facts.parts.selectOperable.top + 1,
    '已计划档批量动作组同样应位于「全选」上方',
  );
  // 待接受档：接受所选
  await i_lane(f, 'submitted');
  await i_row(f, items[0].id).getByRole('checkbox').check();
  await expect(f.page.locator(i_SEL.selectionBar), '待接受档勾选后批量动作组应出现').toBeVisible();
  facts = await f_railFacts(f.page);
  assert.deepEqual(facts.batchTexts, ['接受所选'], '待接受档批量按钮应为「接受所选」');
  assert.ok(
    facts.parts.selGroup.bottom <= facts.parts.selectOperable.top + 1,
    '待接受档批量动作组同样应位于「全选」上方',
  );
});

/**
 * 场景：SC-05 纵排布局规整：栏内不横向溢出、各控件与排序按钮同中轴、排序按钮仍贴栏底（SPEC-05）。
 * 输入：【界面】播种待接受 / 已接受各一条，已接受档勾选一条使批量动作组、选择按钮、AI 入口
 * 同时可见。
 * 预期：筛选栏无横向溢出；五个可见控件（批量动作组、全选、全不选、AI 入口、排序）左右都不越出
 * 筛选栏边界、水平中心与排序按钮偏差 ≤3px（同一纵轴）；排序按钮仍是栏内最底部的操作控件。
 * 单号：REQ-20261204-006。
 */
test('SC-05 纵排控件同轴对齐且筛选栏无横向溢出', async function testRailControlsAlignWithSortToggleWithoutHorizontalOverflow(t) {
  const items = [i_item(1, { status: 'submitted' }), i_item(2, { status: 'accepted' })];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  await expect(f.page.locator(i_SEL.board), '需求列表区应可见').toBeVisible();
  await i_lane(f, 'accepted');
  await i_row(f, items[1].id).getByRole('checkbox').check();
  await expect(f.page.locator(i_SEL.selectionBar), '勾选后批量动作组应出现').toBeVisible();
  const facts = await f_railFacts(f.page);
  assert.ok(facts.bar.overflowX <= 1, `筛选栏不应出现横向溢出（超出 ${facts.bar.overflowX}px）`);
  for (const id of ['selGroup', 'selectOperable', 'selectNone', 'laneQuickEntry', 'reqSortToggle']) {
    const part = facts.parts[id];
    assert.equal(part.visible, true, `#${id} 应可见（已接受档勾选态下五组控件同时在场）`);
    assert.ok(
      part.left >= facts.bar.left - 1 && part.right <= facts.bar.right + 1,
      `#${id} 不应越出筛选栏左右边界（左 ${part.left.toFixed(1)} ≥ ${facts.bar.left}，右 ${part.right.toFixed(1)} ≤ ${facts.bar.right}）`,
    );
    assert.ok(
      Math.abs(part.cx - facts.parts.reqSortToggle.cx) <= 3,
      `#${id} 应与排序按钮同中轴纵排（中心水平偏差 ${Math.abs(part.cx - facts.parts.reqSortToggle.cx).toFixed(1)}px 应 ≤3px）`,
    );
    assert.ok(
      facts.parts.reqSortToggle.bottom >= part.bottom - 1,
      `排序按钮应仍是栏内最底部的操作控件（#${id} 底边 ${part.bottom.toFixed(1)} 不应低于排序按钮底边 ${facts.parts.reqSortToggle.bottom.toFixed(1)}）`,
    );
  }
});
