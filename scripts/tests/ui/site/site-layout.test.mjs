// 全局布局/响应式（site 模块，与 build/setting 平行）浏览器功能用例：真实页面真实渲染，
// 以 setViewportSize 驱动窄窗口/窄屏场景（无头模式默认支持）。覆盖面：窄窗口顶栏降级、
// 窄屏单列列表 + 详情覆盖抽屉、应用重入单轮询、基础布局契约、顶栏模块页签布局、需求纵向
// 筛选栏——承接顶层退役的 layout / layout-topbar-rail-20260910-012 / portrait-board 静态
// 契约的页面等价面（徽标与语言切换分见 site-poll-badge / site-i18n；topbar-overflow 静态
// 约束集中保留）。用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按
// 「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_boardData, i_item, i_waitPollSettled } from '../../lib/lite-board.mjs'; // i_waitPollSettled 随 REQ-20261211-009 修订加入（切档请求落定后再读基线）
import { i_row, i_openItem, i_SEL, i_pausePageClock } from '../../lib/req-selectors.mjs'; // REQ-20261208-006：统一入口随本单加入

const f_styleOf = (page, selector, properties) => page.locator(selector).first().evaluate(
  (el, props) => Object.fromEntries(props.map(p => [p, getComputedStyle(el)[p]])), properties);

/** 场景：窄窗口顶栏降级（真实渲染）——中窄窗口（>640）路径省略号规则生效、模块导航不压缩可
 * 横滑、右侧动作组不被压缩（按钮保持自然宽度、动作组与导航行不互相遮挡）；≤640 顶栏整体换行
 * 降级、路径隐藏、连接指示「●」保留、标题占位伸缩且按钮完整落在视口内真实可点。
 * 输入：【界面】默认视口打开后 setViewportSize 收窄到 720×800 再到 600×800。
 * 预期：中窄窗口路径省略、模块导航可横滑不压缩、动作组不被压缩不遮挡；≤640 顶栏换行降级、
 * 路径隐藏、「●」恢复、标题占位伸缩、按钮完整可点。
 * 单号：BUG-20260830-001（来源 topbar-overflow.test.mjs）。 */
test('SC-SITE-01 窄窗口顶栏降级', async function test_SC_SITE_01_窄窗口顶栏降级(t) {
  // 输入：空看板默认视口打开，setViewportSize 收窄到 720×800（>640 中窄窗口）
  const f = await i_openBoard(t, i_boardData());
  // 预期 1：路径省略号规则生效——.brand-text 可收缩（min-width:0）、.path 100% 上限 + ellipsis
  const brand = await f_styleOf(f.page, '.brand-text', ['minWidth']);
  assert.equal(brand.minWidth, '0px', '路径容器应可收缩（min-width: 0）');
  const pathStyle = await f_styleOf(f.page, '.path', ['maxWidth', 'textOverflow']);
  assert.equal(pathStyle.maxWidth, '100%', '路径不应再用 vw 硬上限');
  assert.equal(pathStyle.textOverflow, 'ellipsis', '路径应可省略号截断');
  // 输入：setViewportSize 收窄到 720×800
  await f.page.setViewportSize({ width: 720, height: 800 });
  // 预期 2：模块导航行不被压缩且可横滑（flex:none + overflow-x:auto），导航项文字不换行
  const nav = await f_styleOf(f.page, '.module-nav', ['flex', 'overflowX']);
  assert.equal(nav.flex, '0 0 auto', '模块导航不应被压缩');
  assert.equal(nav.overflowX, 'auto', '导航项多时横滑不溢出');
  const tabStyle = await f_styleOf(f.page, '.module-nav .view-tab', ['whiteSpace']);
  assert.equal(tabStyle.whiteSpace, 'nowrap', '导航项文字不换行');
  // 预期 3：右侧动作组不被压缩——flex:none、按钮保持自然宽度（与宽视口一致），且动作组与
  // 模块导航按序排布不互相遮挡（boxes 不重叠）
  const actions = await f_styleOf(f.page, '.top-actions', ['flex']);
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
  const topbar = await f_styleOf(f.page, '.topbar', ['flexWrap']);
  assert.equal(topbar.flexWrap, 'wrap', '≤640 顶栏应允许换行降级');
  // 预期 5：项目路径隐藏，连接指示「●」恢复显示（不得再隐藏），标题占位伸缩
  const pathNarrow = await f_styleOf(f.page, '.path', ['display']);
  assert.equal(pathNarrow.display, 'none', '极窄屏项目路径应隐藏');
  await expect(f.page.locator('#pollState'), "项目路径隐藏，连接指示「●」恢复显示（不得再隐藏），标题占位伸缩：f.page.locator('#pollState')").toBeVisible();
  const brandNarrow = await f_styleOf(f.page, '.brand', ['flexGrow', 'flexBasis']);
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
 * 1:2 比例回归。
 * 输入：【界面】桌面视口打开列表，收窄到 760×900 打开详情、点遮罩关闭，恢复桌面宽度。
 * 预期：桌面双栏 1:2；窄屏单列列表、详情覆盖抽屉（遮罩可见、停靠右缘、宽度随视口收缩）；
 * 遮罩关闭后详情清空列表可见；恢复宽度后双栏比例回归。
 * 单号：REQ-20260903-002（来源 portrait-board.test.mjs）；REQ-20260907-004（来源 portrait-board.test.mjs）。 */
test('SC-SITE-02 窄屏单列列表与详情覆盖抽屉', async function test_SC_SITE_02_窄屏单列列表与详情覆盖抽屉(t) {
  // 输入：一个待接受条目，桌面视口（1440）打开需求列表
  const a = i_item(1);
  const f = await i_openBoard(t, i_boardData({ items: [a] }));
  // 预期 1：桌面为列表 + 详情双栏网格（两根轨道，比例 1 : 2）
  assert.equal(await f_styleOf(f.page, '.req-split', ['display']).then(s => s.display), 'grid', '需求工作区应为网格布局');
  const tracks = async () => {
    const cols = (await f_styleOf(f.page, '.req-split', ['gridTemplateColumns'])).gridTemplateColumns.trim().split(/\s+/);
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
  await i_openItem(f, a.id);
  // 预期 3：详情以覆盖式抽屉呈现——遮罩可见，抽屉停靠工作区右缘、宽度随视口收缩 min(560px, 92vw)
  await expect(f.page.locator(i_SEL.narrowMask), "详情以覆盖式抽屉呈现——遮罩可见，抽屉停靠工作区右缘、宽度随视口收缩 min(560px, 92vw)：f.page.locator(t_SEL.narrowMask)").toBeVisible();
  // 等滑入过渡（transform 0.18s ease）落定后再测量（过渡中 getBoundingClientRect 为中间态）
  await expect.poll(() => f.page.locator(i_SEL.drawer).evaluate(el => getComputedStyle(el).transform), { message: "详情以覆盖式抽屉呈现——遮罩可见，抽屉停靠工作区右缘、宽度随视口收缩 min(560px, 92vw)：() => f.page.locator(t_SEL.drawer).evaluate(el => getComputedStyle(el).transform)" }).toBe('none');
  const reqBox = await f.page.locator('.req-view').boundingBox();
  const drawerBox = await f.page.locator(i_SEL.drawer).boundingBox();
  assert.ok(drawerBox, '详情抽屉应可见');
  assert.ok(Math.abs(drawerBox.width - Math.min(560, 0.92 * 760)) < 2,
    `抽屉宽度应随视口收缩为 min(560px, 92vw)（实得 ${drawerBox.width}）`);
  assert.ok(Math.abs((drawerBox.x + drawerBox.width) - (reqBox.x + reqBox.width)) < 2,
    `抽屉应停靠工作区右缘（抽屉右缘 ${drawerBox.x + drawerBox.width}，工作区右缘 ${reqBox.x + reqBox.width}）`);
  assert.ok(drawerBox.height > 500, `抽屉应与工作区同高（实得 ${drawerBox.height}）`);
  // 输入：点左侧遮罩（避开详情区域）关闭
  await f.page.locator(i_SEL.narrowMask).click({ position: { x: 5, y: 300 } });
  // 预期 4：遮罩关闭后详情清空、列表可见
  await expect(f.page.locator(i_SEL.drawerTitle), "遮罩关闭后详情清空、列表可见：f.page.locator(t_SEL.drawerTitle)").toHaveCount(0);
  await expect(i_row(f, a.id), "遮罩关闭后详情清空、列表可见：t_row(f, a.id)").toBeVisible();
  // 输入：恢复桌面视口（1440×1000）
  await f.page.setViewportSize({ width: 1440, height: 1000 });
  // 预期 5：双栏网格回归（两根轨道；1:2 比例与收窄前一致）
  const restored = await tracks();
  assert.equal(restored.length, 2, '恢复桌面宽度后应回到两栏网格');
  assert.ok(restored[1] / restored[0] > 1.8 && restored[1] / restored[0] < 2.2,
    `恢复后列表 : 详情应仍为 1 : 2（实得 ${restored.map(v => v.toFixed(1)).join(' : ')}）`);
});

/**
 * 场景：正式应用重入模块后主轮询只有一条节拍；离开需求模块后主刷新停止、仅徽标独立续拍；
 * 切回需求模块立即拉取一次列表（且只拉列表）；离开页面后不再读取；装载无业务写入。
 * 输入：【文件】REQ-20261001-001（已完成档：提交状态两档之一，随轮询每 2 秒读取）；【界面】
 * 页面时钟安装并冻结（本单 view-poll-stop 用例同口径），重载后轮询注册在冻结时钟下，
 * runFor 逐拍推进：切到命令模块停留一拍、切回需求模块立即拉取、再推进一个节拍，重复两轮，
 * 最后离开页面。
 * 预期：需求模块节拍轮 board、holds、commit/item-status、dispatch/pending 各读一次；命令模块
 * enter 的一次性 /api/board 探测（dev 既有 commands.mjs refreshBoardState：读 initialized，
 * 不属于要停的 2 秒主刷新链）不计入主刷新链断言——读基线前先等它落定，停留期间断言主刷新链
 * 零增量、仅 dispatch/pending 恰读一次；切回当下恰多一次列表拉取、其余链不动；零 POST；离开
 * 页面后无迟到轮询。冻结时钟下 expect.poll 的真实等待窗口内不会有节拍请求，全部断言不依赖
 * 真实时间窗口。
 * 单号：REQ-20261031-004（应用重入单轮询与离开页面停止，来源application-composition.mjs两例及
 * view-boundary-migration.mjs#boardPolling）；REQ-20261211-009（修订依据：SPEC-02 提交状态只在
 * 已完成/已合入两档拉取（REQ-20261215-003）——播种条目改已完成档；SPEC-03 离开需求模块停止主刷新、切回立即拉取；
 * SPEC-03a 徽标独立 2 秒节拍。修订前口径「往返后每轮四链各读一次」与新规格不符。修订版二：
 * 首版修订把命令模块 enter 的一次性 /api/board 探测误计入「离开后应停止」的断言，实得 board
 * 多 1——该探测是 dev 既有行为，经开发交回分析确认不属于主刷新链，改为读基线前先等探测落定、
 * 停留期间断言零增量；同时「切回当下其余链不动」原依赖「保持流动」时钟下等待窗口恰好不跨节拍
 * 的时序巧合（实测 poll 等待跨过下一拍，实得 [2,2,2]），装配改为冻结时钟 + runFor（本单
 * view-poll-stop 同口径），断言确定性成立）。
 */
test('SC-SITE-03 应用重入保持单轮询与离开停止', async function test_SC_SITE_03_应用重入保持单轮询与离开停止(t) {
  // 输入：【文件】REQ-20261001-001（已完成档）；【界面】页面时钟安装并冻结，重载后往返命令/需求两轮，最后离开页面。
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'done' })] }));
  await i_pausePageClock(t, f); // REQ-20261208-006：统一入口安装并冻结页面时钟（reload 后轮询注册在冻结时钟下，runFor 逐拍确定性推进）
  try {
    await f.page.reload();
    // 已完成档看已完成条目：默认档是待接受，先切到「已完成」档再断言列表可见
    await f.page.locator('#filterBar [data-filter="done"]').click();
    await expect(f.page.locator(i_SEL.reqRows), "SC-SITE-03 应用重入保持单轮询与离开停止：f.page.locator(t_SEL.reqRows)").toHaveCount(1);
    await i_waitPollSettled(f); // 切档触发的请求全部落定后再读基线
    const paths = ['/api/board', '/api/holds', '/api/commit/item-status', '/api/dispatch/pending'];
    for (let round = 0; round < 2; round++) {
      // —— 切到命令模块：主刷新链停止，仅徽标按独立 2 秒节拍读取（REQ-20261211-009 SPEC-03 / SPEC-03a）。
      // 命令模块 enter 自带一次性 /api/board 探测（dev 既有 commands.mjs refreshBoardState，读
      // initialized，不属于要停的主刷新链）——读基线前先等这次探测落定，停留期间只断言零增量
      const probeBase = f.requests('GET', paths[0]).length;
      await f.page.getByRole('button', { name: '命令', exact: true }).click();
      await expect.poll(() => f.requests('GET', paths[0]).length, { message: '命令模块 enter 的一次性看板探测应先落定（dev 既有行为，不计入主刷新链断言）' }).toBe(probeBase + 1);
      await i_waitPollSettled(f); // 探测回包落定后再读基线，避免在途请求混淆计数
      const offBefore = paths.map(path => f.requests('GET', path).length);
      await f.page.clock.runFor(2_000);
      await expect.poll(() => f.requests('GET', paths[3]).length, { message: '徽标在命令模块按独立节拍每 2 秒读取' }).toBe(offBefore[3] + 1);
      await i_waitPollSettled(f);
      assert.deepEqual(paths.slice(0, 3).map(path => f.requests('GET', path).length), offBefore.slice(0, 3),
        '离开需求模块后看板列表 / 待人工确认 / 提交状态请求应停止（REQ-20261211-009 SPEC-03）');
      // —— 切回需求模块：立即拉取一次列表，且只拉列表（REQ-20261211-009 SPEC-03）。冻结时钟下
      // 切回动作同步发出的请求就是全部增量，基线在点击前读取，断言确定性成立
      const beforeReturn = paths.map(path => f.requests('GET', path).length);
      await f.page.locator('[data-view="status"]').first().click();
      await expect(f.page.locator(i_SEL.reqRows), "SC-SITE-03 应用重入保持单轮询与离开停止：f.page.locator(t_SEL.reqRows)").toHaveCount(1);
      await expect.poll(() => f.requests('GET', paths[0]).length, { message: '切回需求模块应立即拉取一次列表' }).toBe(beforeReturn[0] + 1);
      await i_waitPollSettled(f);
      const afterReturn = paths.map(path => f.requests('GET', path).length);
      assert.deepEqual(afterReturn, beforeReturn.map((count, index) => index === 0 ? count + 1 : count),
        '切回当下只立即拉取列表，待人工确认 / 提交状态 / 徽标仍按各自节拍（REQ-20261211-009 SPEC-03）');
      // —— 恢复节拍：一个轮询周期内四条链各恰读一次（切回立即拉取已计入基线）
      await f.page.clock.runFor(2_000);
      await i_waitPollSettled(f);
      for (const [index, path] of paths.entries()) {
        await expect.poll(() => f.requests('GET', path).length, { message: `${path}每轮只读一次` }).toBe(afterReturn[index] + 1);
      }
    }
    assert.equal(f.requests('POST', /./).length, 0, '装载和模块重入不得自动执行业务写入');
    await f.page.goto('about:blank');
    const stopped = paths.map(path => f.requests('GET', path).length);
    await f.page.clock.runFor(6_000);
    assert.deepEqual(paths.map(path => f.requests('GET', path).length), stopped, '离开页面后不能继续原页面轮询');
  } finally { await f.page.goto('about:blank'); }
});

/** 场景：基础布局契约（真实渲染）——viewport meta、body 无页面级滚动、需求工作区网格基线
 * （列表容器纵排 + 列表内部滚动 + 行渲染进 #reqList）、顶栏不换行 + 空路径行不占位、抽屉
 * 宽度随视口收缩（92vw 上限生效带）、弹窗宽度 480 上限、看板横滑遗迹不回归。
 * 输入：【界面】默认桌面视口打开，收窄到 580×800 打开详情，恢复桌面打开快捷键弹窗。
 * 预期：viewport meta 在位、body 无页面级滚动；需求工作区网格基线（列表纵排内部滚动、行渲染
 * 进 #reqList）；顶栏不换行、空路径行不占位；抽屉宽度 92vw 上限生效；弹窗带上限；横滑遗迹
 * 不回归。
 * 单号：REQ-20260829-001（来源 layout.test.mjs）；REQ-20260903-002（来源 portrait-board.test.mjs）；
 * REQ-20260907-004（来源 portrait-board.test.mjs）。 */
test('SC-SITE-04 基础布局契约', async function test_SC_SITE_04_基础布局契约(t) {
  // 输入：一个待接受条目，默认桌面视口打开
  const a = i_item(1);
  const f = await i_openBoard(t, i_boardData({ items: [a] }));
  // 预期 1：viewport meta 存在；body 无页面级滚动
  assert.ok(await f.page.evaluate(() => document.querySelector('meta[name="viewport"]')), '应存在 viewport meta');
  assert.equal((await f_styleOf(f.page, 'body', ['overflow'])).overflow, 'hidden', 'body 不应出现页面级滚动');
  // 预期 2：需求工作区为网格；列表容器纵排、列表内部滚动且允许收缩、行渲染进 #reqList
  assert.equal((await f_styleOf(f.page, '.req-split', ['display'])).display, 'grid', '需求工作区应为网格布局');
  const wrap = await f_styleOf(f.page, '.req-list-wrap', ['display', 'flexDirection']);
  assert.deepEqual([wrap.display, wrap.flexDirection], ['flex', 'column'], '列表容器应为纵向 flex');
  const list = await f_styleOf(f.page, '.req-list', ['overflowY', 'minHeight']);
  assert.equal(list.overflowY, 'auto', '列表应内部滚动');
  assert.equal(list.minHeight, '0px', '列表应允许收缩（min-height: 0）');
  await expect(f.page.locator(i_SEL.reqRows), "需求工作区为网格；列表容器纵排、列表内部滚动且允许收缩、行渲染进 #reqList：f.page.locator(t_SEL.reqRows)").toHaveCount(1);
  // 预期 3：顶栏不换行；已初始化项目顶栏路径为空且不占位
  assert.equal((await f_styleOf(f.page, '.topbar', ['flexWrap'])).flexWrap, 'nowrap', '顶栏不应换行');
  assert.equal(await f.page.locator('#dataDir').textContent(), '', '已初始化项目顶栏路径应为空');
  assert.equal((await f_styleOf(f.page, '.path', ['display'])).display, 'none', '空路径行应隐藏不占位');
  // 输入：收窄到 580×800（92vw < 560px，vw 上限生效带）打开详情
  await f.page.setViewportSize({ width: 580, height: 800 });
  await i_openItem(f, a.id);
  await expect.poll(() => f.page.locator(i_SEL.drawer).evaluate(el => getComputedStyle(el).transform), { message: "顶栏不换行；已初始化项目顶栏路径为空且不占位：() => f.page.locator(t_SEL.drawer).evaluate(el => getComputedStyle(el).transform)" }).toBe('none');
  // 预期 4：抽屉宽度为 min(560px, 92vw)=533.6px
  const drawerBox = await f.page.locator(i_SEL.drawer).boundingBox();
  assert.ok(drawerBox && Math.abs(drawerBox.width - 0.92 * 580) < 3,
    `抽屉宽度应为 min(560px, 92vw)=${(0.92 * 580).toFixed(1)}px（实得 ${drawerBox?.width}）`);
  // 输入：点遮罩关闭详情，恢复桌面视口后打开快捷键帮助弹窗
  await f.page.locator(i_SEL.narrowMask).click({ position: { x: 5, y: 300 } });
  await expect(f.page.locator(i_SEL.drawerTitle), "抽屉宽度为 min(560px, 92vw)=533.6px：f.page.locator(t_SEL.drawerTitle)").toHaveCount(0);
  await f.page.setViewportSize({ width: 1440, height: 900 });
  await f.page.locator('#btnShortcuts').click();
  // 预期 5：弹窗宽度带上限（快捷键帮助 .shortcut-help 为 min(600px, 92vw)，宽屏取 600）
  const modalBox = await f.page.locator('#shortcutHelpWrap .modal').boundingBox();
  assert.ok(modalBox && Math.abs(modalBox.width - 600) < 2,
    `帮助弹窗宽度应为 min(600px, 92vw)=600px（实得 ${modalBox?.width}）`);
  await f.page.keyboard.press('Escape');
  await expect(f.page.locator('#shortcutHelpWrap'), "弹窗宽度带上限（快捷键帮助 .shortcut-help 为 min(600px, 92vw)，宽屏取 600）：f.page.locator('#shortcutHelpWrap')").toBeHidden();
  // 预期 6：看板横滑遗迹不回归——无竖 tab 条、列表无横向吸附
  assert.equal(await f.page.locator('.board-tabs').count(), 0, '竖 tab 条遗迹不应存在');
  assert.equal((await f_styleOf(f.page, '.req-list', ['scrollSnapType'])).scrollSnapType, 'none',
    '列表不应残留横向吸附');
});

/** 场景：顶栏模块页签布局——顶栏内 brand → module-nav → top-actions 同行排布；可见页签恰为
 * 需求/发布/任务/命令/设置，讨论/文件/营销/发布(release) 暂态隐藏页签不渲染；导航可横滑
 * 不裁切、页签文字不换行；点击页签真实切换模块。
 * 输入：【界面】空看板默认视口打开，点击「发布」页签再切回需求。
 * 预期：顶栏内 brand → module-nav → top-actions 同行排布；可见页签恰五枚、隐藏模块不渲染；
 * 导航可横滑、页签文字不换行；点击页签真实切换模块。
 * 单号：REQ-20260910-012（来源 layout-topbar-rail-20260910-012.test.mjs）；REQ-20260909-013
 * （来源同前）；REQ-20260911-002（来源同前）。 */
test('SC-SITE-05 顶栏模块页签布局', async function test_SC_SITE_05_顶栏模块页签布局(t) {
  // 输入：空看板默认视口打开（REQ-20261219-004 修订：显式开启发布模块，保持本例五页签布局口径）
  const f = await i_openBoard(t, i_boardData({ storageSeed: { 'atb.moduleFlags.build': 'on' } }));
  // 预期 1：顶栏内 brand → module-nav → top-actions 从左到右且同行
  const layout = await f.page.evaluate(() => {
    const header = document.querySelector('header.topbar');
    const box = sel => header?.querySelector(sel)?.getBoundingClientRect();
    const brand = box('.brand'), nav = box('.module-nav'), actions = box('.top-actions');
    return {
      brand: brand?.left, nav: nav?.left, actions: actions?.left,
      sameRow: !!brand && !!nav && !!actions && Math.abs(brand.top - nav.top) < 40 && Math.abs(nav.top - actions.top) < 40,
    };
  });
  assert.ok(layout.brand < layout.nav && layout.nav < layout.actions,
    `顶栏顺序应为 brand → module-nav → top-actions（实得 ${JSON.stringify(layout)}）`);
  assert.ok(layout.sameRow, '模块页签应并入顶栏与操作区同行');
  // 预期 2：可见页签恰为五枚；隐藏模块页签不渲染
  assert.deepEqual(await f.page.locator('.module-nav .view-tab').allTextContents(),
    ['需求', '发布', '任务', '命令', '设置'], '可见页签应为需求/发布/任务/命令/设置五枚');
  for (const view of ['oncall', 'files', 'marketing', 'release']) {
    assert.equal(await f.page.locator(`.module-nav [data-view="${view}"]`).count(), 0,
      `「${view}」页签应随入口暂态隐藏不渲染`);
  }
  // 预期 3：导航可横滑不裁切、页签文字不换行
  assert.equal((await f_styleOf(f.page, '.module-nav', ['overflowX'])).overflowX, 'auto', '导航多时应可横滑');
  assert.equal((await f_styleOf(f.page, '.module-nav .view-tab', ['whiteSpace'])).whiteSpace, 'nowrap',
    '页签文字不应换行');
  // 输入：点击「发布」页签再切回需求
  await f.page.locator('.module-nav [data-view="build"]').click();
  // 预期 4：真实切换模块——发布视图可见，切回后需求工作区恢复
  await expect(f.page.locator('#buildView'), "真实切换模块——发布视图可见，切回后需求工作区恢复：f.page.locator('#buildView')").toBeVisible();
  await f.page.locator('.module-nav [data-view="status"]').click();
  await expect(f.page.locator('#reqView'), "真实切换模块——发布视图可见，切回后需求工作区恢复：f.page.locator('#reqView')").toBeVisible();
});

/** 场景：需求六档筛选迁为 #reqView 左缘纵向竖排栏——栏为 #reqView 首子元素、纵向排列、
 * 档文字竖直排布；仅需求模块显示（切任务模块隐藏、切回恢复）。
 * 输入：【界面】打开需求模块后切任务模块再切回。
 * 预期：#filterBar 为 #reqView 首子元素、纵向排列、档文字竖直（writing-mode）、六档齐全；
 * 仅需求模块显示（任务模块隐藏、切回恢复）。
 * 单号：REQ-20260910-012（来源 layout-topbar-rail-20260910-012.test.mjs）。 */
test('SC-SITE-06 需求纵向筛选栏', async function test_SC_SITE_06_需求纵向筛选栏(t) {
  // 输入：一个待接受条目打开需求模块
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  // 预期 1：#filterBar 为 #reqView 首子元素（左缘纵向栏位置）
  assert.equal(await f.page.evaluate(() => document.querySelector('#reqView')?.firstElementChild?.id),
    'filterBar', '#filterBar 应为 #reqView 首子元素');
  // 预期 2：六档齐全（chip 文本含计数后缀，剥掉后比对档位），栏纵向排列、档文字竖直
  const chipLabels = (await f.page.locator('#filterBar .filter-chip').allTextContents())
    .map(text => text.replace(/\s*\d+\s*$/, '').trim());
  assert.deepEqual(chipLabels, ['待接受', '已接受', '已计划', '开发中', '已合入', '已完成'], '六档筛选应齐全（REQ-20261215-003 第六档为已合入）');
  assert.equal((await f_styleOf(f.page, '#filterBar', ['flexDirection'])).flexDirection, 'column',
    '筛选栏应纵向排列');
  assert.equal((await f_styleOf(f.page, '#filterBar .filter-chip', ['writingMode'])).writingMode, 'vertical-rl',
    '档文字应竖直排布');
  // 输入：切到任务模块
  await f.page.locator('.module-nav [data-view="runs"]').click();
  // 预期 3：仅需求模块显示纵向栏——任务模块下隐藏，切回需求恢复
  await expect(f.page.locator('#filterBar'), "仅需求模块显示纵向栏——任务模块下隐藏，切回需求恢复：f.page.locator('#filterBar')").toBeHidden();
  await f.page.locator('.module-nav [data-view="status"]').click();
  await expect(f.page.locator('#filterBar'), "仅需求模块显示纵向栏——任务模块下隐藏，切回需求恢复：f.page.locator('#filterBar')").toBeVisible();
});
