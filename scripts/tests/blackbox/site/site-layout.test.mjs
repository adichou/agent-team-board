// 全局布局/响应式（site 模块，与 build/setting 平行）浏览器功能用例：真实页面真实渲染，
// 以 setViewportSize 驱动窄窗口/窄屏场景（无头模式默认支持）。承接顶层静态契约
// topbar-overflow / portrait-board（保留顶层作快速回归层）的真实渲染缺口：
// 窄窗口顶栏降级与窄屏单列列表 + 详情覆盖抽屉。用例注释格式：用例上方一行「场景」；
// 语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard, boardData, item } from '../lite-board.mjs';
import { row, openItem, SEL } from '../requirements/req-selectors.mjs';

const styleOf = (page, selector, properties) => page.locator(selector).first().evaluate(
  (el, props) => Object.fromEntries(props.map(p => [p, getComputedStyle(el)[p]])), properties);

/** 场景：窄窗口顶栏降级（真实渲染）——中窄窗口（>640）路径省略号规则生效、模块导航不压缩可
 * 横滑、右侧动作组不被压缩（按钮保持自然宽度、动作组与导航行不互相遮挡）；≤640 顶栏整体换行
 * 降级、路径隐藏、连接指示「●」保留、标题占位伸缩且按钮完整落在视口内真实可点。
 * 单号 BUG-20260830-001（来源 topbar-overflow.test.mjs）。 */
test('SC-SITE-01 窄窗口顶栏降级', async t => {
  // 输入：空看板默认视口打开，setViewportSize 收窄到 720×800（>640 中窄窗口）
  const f = await openBoard(t, boardData());
  // 预期 1：路径省略号规则生效——.brand-text 可收缩（min-width:0）、.path 100% 上限 + ellipsis
  const brand = await styleOf(f.page, '.brand-text', ['minWidth']);
  assert.equal(brand.minWidth, '0px', '路径容器应可收缩（min-width: 0）');
  const pathStyle = await styleOf(f.page, '.path', ['maxWidth', 'textOverflow']);
  assert.equal(pathStyle.maxWidth, '100%', '路径不应再用 vw 硬上限');
  assert.equal(pathStyle.textOverflow, 'ellipsis', '路径应可省略号截断');
  // 输入：setViewportSize 收窄到 720×800
  await f.page.setViewportSize({ width: 720, height: 800 });
  // 预期 2：模块导航行不被压缩且可横滑（flex:none + overflow-x:auto），导航项文字不换行
  const nav = await styleOf(f.page, '.module-nav', ['flex', 'overflowX']);
  assert.equal(nav.flex, '0 0 auto', '模块导航不应被压缩');
  assert.equal(nav.overflowX, 'auto', '导航项多时横滑不溢出');
  const tabStyle = await styleOf(f.page, '.module-nav .view-tab', ['whiteSpace']);
  assert.equal(tabStyle.whiteSpace, 'nowrap', '导航项文字不换行');
  // 预期 3：右侧动作组不被压缩——flex:none、按钮保持自然宽度（与宽视口一致），且动作组与
  // 模块导航按序排布不互相遮挡（boxes 不重叠）
  const actions = await styleOf(f.page, '.top-actions', ['flex']);
  assert.equal(actions.flex, '0 0 auto', '动作组不应被压缩');
  const btnNewWidth = (await f.page.locator('#btnNew').boundingBox()).width;
  assert.ok(btnNewWidth > 50, `新建按钮应保持自然宽度不被压扁（实得 ${btnNewWidth}）`);
  const navBox = await f.page.locator('.module-nav').boundingBox();
  const actionsBox = await f.page.locator('.top-actions').boundingBox();
  assert.ok(navBox.x + navBox.width <= actionsBox.x + 1 || actionsBox.x + actionsBox.width <= navBox.x + 1,
    `动作组与模块导航不应互相遮挡：nav(${JSON.stringify(navBox)}) actions(${JSON.stringify(actionsBox)})`);
  // 输入：继续收窄到 600×800（≤640 断点）
  await f.page.setViewportSize({ width: 600, height: 800 });
  // 预期 4：顶栏整体换行降级（flex-wrap:wrap）
  const topbar = await styleOf(f.page, '.topbar', ['flexWrap']);
  assert.equal(topbar.flexWrap, 'wrap', '≤640 顶栏应允许换行降级');
  // 预期 5：项目路径隐藏，连接指示「●」恢复显示（不得再隐藏），标题占位伸缩
  const pathNarrow = await styleOf(f.page, '.path', ['display']);
  assert.equal(pathNarrow.display, 'none', '极窄屏项目路径应隐藏');
  await expect(f.page.locator('#pollState')).toBeVisible();
  const brandNarrow = await styleOf(f.page, '.brand', ['flexGrow', 'flexBasis']);
  assert.equal(brandNarrow.flexGrow, '1', '标题占位应伸缩（flex: 1 1 auto）');
  assert.equal(brandNarrow.flexBasis, 'auto', '标题占位应伸缩（flex: 1 1 auto）');
  // 预期 6：换行降级后按钮完整落在视口内且真实可点（中心点命中测试不被遮挡/裁剪）
  const btnNew = f.page.locator('#btnNew');
  const btnBox = await btnNew.boundingBox();
  assert.ok(btnBox && btnBox.x >= 0 && btnBox.x + btnBox.width <= 600.5,
    `≤640 换行降级后按钮应完整在视口内（实得 ${JSON.stringify(btnBox)}）`);
  const hit = await btnNew.evaluate(el => {
    const r = el.getBoundingClientRect();
    const target = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !!(target && (target === el || el.contains(target)));
  });
  assert.equal(hit, true, '换行降级后新建按钮中心点应命中自身（不被遮挡/裁剪）');
});

/** 场景：窄屏需求工作区（真实渲染，setViewportSize 驱动宽→窄→宽）——桌面列表+详情 1:2 双栏；
 * 收窄到 ≤1020 后 .req-split 退化为单列列表，详情打开以工作区为基准的覆盖式抽屉呈现（遮罩
 * 可见、抽屉停靠工作区右缘、宽度随视口收缩），点遮罩关闭回到列表；恢复桌面宽度后双栏与
 * 1:2 比例回归。 单号 REQ-20260903-002（来源 portrait-board.test.mjs）。 单号 REQ-20260907-004（来源 portrait-board.test.mjs）。 */
test('SC-SITE-02 窄屏单列列表与详情覆盖抽屉', async t => {
  // 输入：一个待接受条目，桌面视口（1440）打开需求列表
  const a = item(1);
  const f = await openBoard(t, boardData({ items: [a] }));
  // 预期 1：桌面为列表 + 详情双栏网格（两根轨道，比例 1 : 2）
  assert.equal(await styleOf(f.page, '.req-split', ['display']).then(s => s.display), 'grid', '需求工作区应为网格布局');
  const tracks = async () => {
    const cols = (await styleOf(f.page, '.req-split', ['gridTemplateColumns'])).gridTemplateColumns.trim().split(/\s+/);
    return cols.map(v => Number.parseFloat(v.replace(/[^0-9.]/g, ''))).filter(Number.isFinite);
  };
  const wideTracks = await tracks();
  assert.equal(wideTracks.length, 2, '桌面应为两栏网格');
  assert.ok(wideTracks[1] / wideTracks[0] > 1.8 && wideTracks[1] / wideTracks[0] < 2.2,
    `宽屏列表 : 详情应为 1 : 2（实得 ${wideTracks.map(v => v.toFixed(1)).join(' : ')}）`);
  // 输入：收窄到 760×900（≤1020 窄屏），再打开条目详情
  await f.page.setViewportSize({ width: 760, height: 900 });
  // 预期 2：窄屏退化为单列列表（一根轨道）
  assert.equal((await tracks()).length, 1, '窄屏应为单列列表');
  await openItem(f, a.id);
  // 预期 3：详情以覆盖式抽屉呈现——遮罩可见，抽屉停靠工作区右缘、宽度随视口收缩 min(560px, 92vw)
  await expect(f.page.locator(SEL.narrowMask)).toBeVisible();
  // 等滑入过渡（transform 0.18s ease）落定后再测量（过渡中 getBoundingClientRect 为中间态）
  await expect.poll(() => f.page.locator(SEL.drawer).evaluate(el => getComputedStyle(el).transform)).toBe('none');
  const reqBox = await f.page.locator('.req-view').boundingBox();
  const drawerBox = await f.page.locator(SEL.drawer).boundingBox();
  assert.ok(drawerBox, '详情抽屉应可见');
  assert.ok(Math.abs(drawerBox.width - Math.min(560, 0.92 * 760)) < 2,
    `抽屉宽度应随视口收缩为 min(560px, 92vw)（实得 ${drawerBox.width}）`);
  assert.ok(Math.abs((drawerBox.x + drawerBox.width) - (reqBox.x + reqBox.width)) < 2,
    `抽屉应停靠工作区右缘（抽屉右缘 ${drawerBox.x + drawerBox.width}，工作区右缘 ${reqBox.x + reqBox.width}）`);
  assert.ok(drawerBox.height > 500, `抽屉应与工作区同高（实得 ${drawerBox.height}）`);
  // 输入：点左侧遮罩（避开详情区域）关闭
  await f.page.locator(SEL.narrowMask).click({ position: { x: 5, y: 300 } });
  // 预期 4：遮罩关闭后详情清空、列表可见
  await expect(f.page.locator(SEL.drawerTitle)).toHaveCount(0);
  await expect(row(f, a.id)).toBeVisible();
  // 输入：恢复桌面视口（1440×1000）
  await f.page.setViewportSize({ width: 1440, height: 1000 });
  // 预期 5：双栏网格回归（两根轨道；1:2 比例与收窄前一致）
  const restored = await tracks();
  assert.equal(restored.length, 2, '恢复桌面宽度后应回到两栏网格');
  assert.ok(restored[1] / restored[0] > 1.8 && restored[1] / restored[0] < 2.2,
    `恢复后列表 : 详情应仍为 1 : 2（实得 ${restored.map(v => v.toFixed(1)).join(' : ')}）`);
});
