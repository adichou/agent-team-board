// 全局布局（site 模块，与 build / setting 平行）浏览器功能用例：REQ-20261124-001 界面布局优化。
// 真实页面 + 生产前后端，环境边界使用 litenvi-node（lite 链）。覆盖面：模块副标题与副标题行收起、
// 左下角固定悬浮的搜索工具条（展开 / 收起 / 快捷键 / 跨模块 / 刷新恢复 / 失败与竞态）、筛选栏底部的
// 排序入口（位置 / 菜单 / 选择记忆 / 显隐 / 收起 / 自动刷新）、窄屏详情覆盖层之上的搜索图标。
// 搜索与排序的行为本身不变，由修订后的既有用例经新入口继续验证（见条目 test-cases.md）。
// 用例注释格式：用例上方「场景 / 输入 / 预期」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_item, i_itemDirectory, i_openBoard, i_readState } from '../../lib/lite-board.mjs';
import { i_checkedSort, i_hitsItself, i_openItem, i_openSearch, i_pickSort, i_row, i_SEL, i_panelText } from '../../lib/req-selectors.mjs';

// 模块页签的 data-view → 该模块内容区的编号
const f_VIEW_CONTAINER = { status: 'reqView', build: 'buildView', runs: 'runsView', commands: 'commandsView', settings: 'settingsView' };

// 点模块页签，等该模块的内容区显示出来
async function f_switchModule(f, view) {
  await f.page.locator(`.module-nav [data-view="${view}"]`).click();
  await expect(f.page.locator(`#${f_VIEW_CONTAINER[view]}`), `检查当前操作结果：${view} 模块应已显示`).toBeVisible();
}

// 当前列表行的条目单号顺序
const f_rowIds = f => f.page.locator(i_SEL.reqRows).evaluateAll(nodes => nodes.map(n => n.dataset.id));

// 三个条目的创建 / 更新时间刻意交错，让五种排序的期望顺序互不相同
const f_sortItems = () => [
  i_item(1, { createdAt: '2026-10-01T01:00:00Z', updatedAt: '2026-10-03T01:00:00Z' }),
  i_item(2, { createdAt: '2026-10-02T01:00:00Z', updatedAt: '2026-10-01T01:00:00Z' }),
  i_item(3, { createdAt: '2026-10-03T01:00:00Z', updatedAt: '2026-10-02T01:00:00Z' }),
];

/** 场景：SPEC-01 需求、发布、任务三个模块不再显示模块副标题，副标题行整行收起、不占高度；英文界面一致；
 * 设置模块的空行同样收起；命令模块的副标题行保留。
 * 输入：【界面】依次进入需求 / 发布 / 任务 / 设置 / 命令模块，切英文再走一遍三个模块。
 * 预期：需求 / 发布 / 任务不再显示副标题、副标题行整行收起且内容区顶边紧贴顶栏；设置模块空
 * 副标题行同样收起；命令模块副标题行保留；英文界面一致。
 * 单号：REQ-20261124-001。 */
test('SC-01 需求发布任务不再显示副标题且副标题行不占高度', async function testSubtitlesRemovedAndHeadCollapsed(t) {
  // 输入：一条待接受条目，依次进入需求 / 发布 / 任务模块（REQ-20261219-004 修订：发布模块受特性开关控制、标准模式默认关，显式开启保持本例原口径）
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)], storageSeed: { 'atb.moduleFlags.build': 'on' } }));
  for (const view of ['status', 'build', 'runs']) {
    await f_switchModule(f, view);
    // 预期 1：模块副标题不再出现，副标题行不显示
    assert.equal(await f.page.getByText('从想法到验收，跟进每一项工作').count(), 0, `${view} 模块不应再显示模块副标题`);
    assert.equal(await f.page.locator('#pageHead').isVisible(), false, `${view} 模块的副标题行应整行收起`);
    // 预期 2：内容区顶边紧贴顶栏底边——副标题行不再占用页面高度
    const [bar, area] = await Promise.all([f.page.locator('.topbar').boundingBox(), f.page.locator(`#${f_VIEW_CONTAINER[view]}`).boundingBox()]);
    assert.ok(bar && area && Math.abs(area.y - (bar.y + bar.height)) <= 1,
      `${view} 模块内容区顶边应紧贴顶栏底边（内容区 ${area?.y}，顶栏底边 ${bar ? bar.y + bar.height : null}）`);
  }
  // 预期 3：设置模块原本没有副标题，空的这一行同样收起
  await f_switchModule(f, 'settings');
  assert.equal(await f.page.locator('#pageHead').isVisible(), false, '设置模块的空副标题行应整行收起');
  // 预期 4：命令模块不在改动范围，副标题行保留
  await f_switchModule(f, 'commands');
  assert.equal(await f.page.locator('#pageHead').isVisible(), true, '命令模块的副标题行应保留');
  // 输入：切到英文界面，再走一遍三个模块
  await f.page.locator('#btnLang').click();
  for (const view of ['status', 'build', 'runs']) {
    await f_switchModule(f, view);
    // 预期 5：英文界面同样没有副标题翻译句，副标题行仍收起
    assert.equal(await f.page.getByText('From idea to acceptance, track every piece of work').count(), 0, `英文界面下 ${view} 模块不应显示副标题`);
    assert.equal(await f.page.locator('#pageHead').isVisible(), false, `英文界面下 ${view} 模块的副标题行应整行收起`);
  }
});

/** 场景：SPEC-02 搜索入口固定悬浮在窗口左下角，默认只显示图标；列表滚动、切换模块时位置不变；
 * 命令、设置模块不显示。
 * 输入：【界面】三十条条目下列表滚动、切换模块，观察窗口左下角搜索入口。
 * 预期：搜索入口固定悬浮窗口左下角、默认只显示图标；列表滚动与切换模块位置不变；命令、设置
 * 模块不显示。
 * 单号：REQ-20261124-001。 */
test('SC-02 搜索入口固定在窗口左下角且默认收起', async function testSearchDockPinnedBottomLeft(t) {
  // 输入：三十条待接受条目（列表足够长，可以滚动）
  const items = Array.from({ length: 30 }, (_, n) => i_item(n + 1));
  const f = await i_openBoard(t, i_boardData({ items }));
  const toggle = f.page.locator(i_SEL.searchToggle), input = f.page.locator(i_SEL.searchInput);
  // 预期 1：窗口左下角有一个搜索图标按钮，输入框默认收起
  assert.equal(await toggle.count(), 1, '窗口左下角应有搜索图标按钮');
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false', '搜索工具条默认应收起');
  assert.equal(await input.isVisible(), false, '搜索输入框默认不应显示');
  const viewport = f.page.viewportSize();
  const first = await toggle.boundingBox();
  assert.ok(first && first.x >= 0 && first.x < 80, `搜索图标应靠近窗口左缘（实得 x=${first?.x}）`);
  const fromBottom = viewport.height - (first.y + first.height);
  assert.ok(fromBottom >= 0 && fromBottom < 80, `搜索图标应靠近窗口下缘（距下缘 ${fromBottom}px）`);
  // 预期 2：固定悬浮——不挂在顶栏、副标题行或内容区里
  assert.equal(await f.page.locator(i_SEL.searchDock).evaluate(el => getComputedStyle(el).position), 'fixed', '搜索工具条应固定悬浮在窗口上');
  assert.equal(await toggle.evaluate(el => !!el.closest('.topbar, #pageHead, #reqView')), false, '搜索工具条不应挂在顶栏、副标题行或内容区里');
  // 输入：鼠标放在列表上向下滚动
  await f.page.locator(i_SEL.reqList).hover();
  await f.page.mouse.wheel(0, 600);
  await f.page.waitForFunction(selector => document.querySelector(selector)?.scrollTop > 0, i_SEL.reqList);
  // 预期 3：列表确实滚动了，搜索图标位置分毫未动
  assert.ok(await f.page.locator(i_SEL.reqList).evaluate(el => el.scrollTop) > 0, '列表应已向下滚动');
  const scrolled = await toggle.boundingBox();
  assert.ok(scrolled && Math.abs(scrolled.x - first.x) < 1 && Math.abs(scrolled.y - first.y) < 1,
    `列表滚动后搜索图标应原地不动（前 ${JSON.stringify(first)}，后 ${JSON.stringify(scrolled)}）`);
  // 预期 4：切到任务模块位置不变；命令、设置模块不显示
  await f_switchModule(f, 'runs');
  assert.equal(await toggle.isVisible(), true, '任务模块应显示搜索入口');
  const inRuns = await toggle.boundingBox();
  assert.ok(inRuns && Math.abs(inRuns.x - first.x) < 1 && Math.abs(inRuns.y - first.y) < 1,
    `切换模块后搜索图标应原地不动（前 ${JSON.stringify(first)}，后 ${JSON.stringify(inRuns)}）`);
  await f_switchModule(f, 'commands');
  assert.equal(await toggle.isVisible(), false, '命令模块不应显示搜索入口');
  await f_switchModule(f, 'settings');
  assert.equal(await toggle.isVisible(), false, '设置模块不应显示搜索入口');
});

/** 场景：SPEC-02 点击搜索图标展开搜索框并把焦点放进输入框；范围标签、占位提示与清除按钮沿用原样；
 * 再点图标收起。
 * 输入：【界面】点击搜索图标展开，输入关键词后再点图标。
 * 预期：展开后焦点进输入框；范围标签、占位提示与清除按钮沿用原样；再点图标收起。
 * 单号：REQ-20261124-001。 */
test('SC-03 点击搜索图标展开输入框并聚焦', async function testSearchToggleExpandsInput(t) {
  // 输入：一条待接受条目
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  const toggle = f.page.locator(i_SEL.searchToggle), input = f.page.locator(i_SEL.searchInput);
  assert.equal(await toggle.count(), 1, '窗口左下角应有搜索图标按钮');
  assert.equal(await toggle.getAttribute('aria-label'), '搜索当前模块', '搜索图标应带读屏名称');
  // 输入：点击搜索图标
  await toggle.click();
  // 预期 1：搜索框展开，焦点进入输入框
  await expect(input, 'SC-03 点击搜索图标展开输入框并聚焦：输入框应展开').toBeVisible();
  await expect(input, 'SC-03 点击搜索图标展开输入框并聚焦：焦点应进入输入框').toBeFocused();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true', '点击后搜索图标应标记为已展开');
  // 预期 2：范围标签、占位提示与调整前一致；没有关键词时清除按钮不显示
  assert.equal(await f.page.locator('#searchScope').textContent(), '需求', '需求模块的范围标签应是「需求」');
  assert.equal(await input.getAttribute('placeholder'), '搜需求 / Bug / 文档…', '占位提示应与调整前一致');
  assert.equal(await f.page.locator(i_SEL.searchClear).isVisible(), false, '没有关键词时不应显示清除按钮');
  // 输入：输入关键词
  await input.fill('需求');
  // 预期 3：有词后清除按钮出现
  assert.equal(await f.page.locator(i_SEL.searchClear).isVisible(), true, '输入关键词后应显示清除按钮');
  // 输入：再点一次图标
  await toggle.click();
  // 预期 4：搜索框收起
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false', '再点图标应收起搜索框');
  assert.equal(await input.isVisible(), false, '收起后输入框不应显示');
});

/** 场景：SPEC-02 非输入状态按「/」展开搜索并聚焦；输入框为空时按 Esc 收起并把焦点交还搜索图标；
 * 设置模块不显示搜索，按「/」也不展开。
 * 输入：【界面】非输入状态按「/」；输入框为空时按 Esc；切设置模块再按「/」。
 * 预期：按「/」展开搜索并聚焦；空输入 Esc 收起且焦点交还搜索图标；设置模块不显示搜索、按
 * 「/」不展开。
 * 单号：REQ-20261124-001。 */
test('SC-04 快捷键斜杠展开搜索且Esc收起', async function testSlashShortcutExpandsSearch(t) {
  // 输入：一条待接受条目；先点一下页面标题，让焦点落在非输入区域
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  const toggle = f.page.locator(i_SEL.searchToggle), input = f.page.locator(i_SEL.searchInput);
  assert.equal(await toggle.count(), 1, '窗口左下角应有搜索图标按钮');
  await f.page.locator('h1').click();
  await f.page.keyboard.press('/');
  // 预期 1：按「/」展开搜索框并聚焦
  await expect(input, 'SC-04 快捷键斜杠展开搜索且Esc收起：按斜杠后输入框应展开').toBeVisible();
  await expect(input, 'SC-04 快捷键斜杠展开搜索且Esc收起：按斜杠后焦点应进入输入框').toBeFocused();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true', '按斜杠后搜索图标应标记为已展开');
  // 输入：输入框为空时按 Esc
  await f.page.keyboard.press('Escape');
  // 预期 2：收起，焦点回到搜索图标
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false', '空输入框按 Esc 应收起搜索框');
  await expect(toggle, 'SC-04 快捷键斜杠展开搜索且Esc收起：收起后焦点应回到搜索图标').toBeFocused();
  // 预期 3：设置模块不显示搜索，按「/」也不会展开
  await f_switchModule(f, 'settings');
  await f.page.locator('h1').click();
  await f.page.keyboard.press('/');
  assert.equal(await toggle.isVisible(), false, '设置模块按斜杠不应出现搜索入口');
});

/** 场景：SPEC-02 需求、发布、任务共用同一个搜索入口：切换模块时位置不变、保持展开、关键词保留，
 * 范围标签与占位提示随模块变化。单号 REQ-20261124-001。
 * REQ-20261207-002（命中移入结果面板，列表不随搜索收窄）。
 * 输入：【界面】需求模块搜命中词后，带关键词依次切发布、任务模块再切回需求。
 * 预期：入口位置不变、保持展开、关键词保留；范围标签与占位提示随模块变化；结果面板与命中
 * 跟随（列表保持全量）。
 * 单号：REQ-20261124-001；REQ-20261207-002（命中移入结果面板，列表不随搜索收窄）。 */
test('SC-05 三个模块共用同一搜索入口且关键词保留', async function testSearchDockSharedByModules(t) {
  // 输入：两个标题不同的待接受条目；在需求模块搜索只命中第一条的关键词
  const a = i_item(1, { title: '甲模块条目' }), b = i_item(2, { title: '乙模块条目' });
  // REQ-20261219-004 修订：本例轮询三个模块（含发布），显式开启发布模块保持原口径
  const f = await i_openBoard(t, i_boardData({ items: [a, b], storageSeed: { 'atb.moduleFlags.build': 'on' } }));
  const toggle = f.page.locator(i_SEL.searchToggle), input = f.page.locator(i_SEL.searchInput);
  assert.equal(await toggle.count(), 1, '窗口左下角应有搜索图标按钮');
  await i_openSearch(f);
  await input.fill('甲模块');
  await input.press('Enter');
  // 预期：搜索应命中甲——结果面板打开且回显关键词，甲的命中行在面板；列表保持全量两行（SC-02）
  const panelText05 = await i_panelText(f);
  assert.ok(panelText05.includes('「甲模块」'), `SC-05 搜索应打开结果面板并回显关键词（实得：${panelText05.slice(0, 120)}）`);
  await expect(f.page.locator(`#searchPanel .hit-row.item[data-hit-id="${a.id}"]`), 'SC-05 三个模块共用同一搜索入口且关键词保留：命中甲应出现在面板').toHaveCount(1);
  await expect(f.page.locator(i_SEL.reqRows), 'SC-05 三个模块共用同一搜索入口且关键词保留：列表应保持全量两行（REQ-20261207-002）').toHaveCount(2);
  const origin = await toggle.boundingBox();
  // 输入：带着关键词依次切到发布、任务模块
  for (const [view, scope, placeholder] of [['build', '发布', '搜版本 / 单号 / 分支…'], ['runs', '任务', '搜任务、编号或执行器…']]) {
    await f_switchModule(f, view);
    // 预期 1：入口位置不变、保持展开、关键词保留
    const box = await toggle.boundingBox();
    assert.ok(box && Math.abs(box.x - origin.x) < 1 && Math.abs(box.y - origin.y) < 1,
      `${view} 模块下搜索图标应原地不动（前 ${JSON.stringify(origin)}，后 ${JSON.stringify(box)}）`);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true', `${view} 模块下有关键词应保持展开`);
    assert.equal(await input.inputValue(), '甲模块', `${view} 模块下关键词应保留`);
    // 预期 2：范围标签与占位提示随模块变化
    assert.equal(await f.page.locator('#searchScope').textContent(), scope, `${view} 模块的范围标签应是「${scope}」`);
    assert.equal(await input.getAttribute('placeholder'), placeholder, `${view} 模块的占位提示应随模块变化`);
  }
  // 预期 3：切回需求模块，关键词仍在，结果照旧只命中甲——面板保持打开并展示甲的命中，列表保持全量两行（SC-02）
  await f_switchModule(f, 'status');
  assert.equal(await input.inputValue(), '甲模块', '切回需求模块后关键词应保留');
  await expect(f.page.locator(i_SEL.searchPanel), 'SC-05 三个模块共用同一搜索入口且关键词保留：切回后结果面板应保持打开').toBeVisible();
  await expect(f.page.locator(`#searchPanel .hit-row.item[data-hit-id="${a.id}"]`), 'SC-05 三个模块共用同一搜索入口且关键词保留：切回后命中仍为甲').toHaveCount(1);
  await expect(f.page.locator(i_SEL.reqRows), 'SC-05 三个模块共用同一搜索入口且关键词保留：切回后列表应保持全量两行（REQ-20261207-002）').toHaveCount(2);
});

/** 场景：SPEC-02 收起规则——输入框为空时点击工具条以外收起；有内容时点击外面不收起；
 * Esc 先清空搜索（结果面板关闭、保持展开），再按一次才收起并把焦点交还图标；全程只读。
 * 输入：【界面】空输入点工具条以外；有内容时点外面；按 Esc 一次与两次。
 * 预期：空输入点外部收起；有内容点外面不收起且关键词保留；Esc 先清空（面板关、保持展开、
 * 焦点留输入框）再按才收起且焦点回图标；全程零写请求、条目状态不变。
 * 单号：REQ-20261124-001；REQ-20261207-002（命中移入结果面板，列表不随搜索收窄）。 */
test('SC-06 空输入点击外部或Esc收起而有内容时不收起', async function testSearchDockCollapseRules(t) {
  // 输入：两个待接受条目
  const a = i_item(1), b = i_item(2);
  const f = await i_openBoard(t, i_boardData({ items: [a, b] }));
  const toggle = f.page.locator(i_SEL.searchToggle), input = f.page.locator(i_SEL.searchInput);
  assert.equal(await toggle.count(), 1, '窗口左下角应有搜索图标按钮');
  // 输入：展开后不输入，直接点页面标题（工具条以外）
  await toggle.click();
  await expect(input, 'SC-06 空输入点击外部或Esc收起而有内容时不收起：输入框应展开').toBeVisible();
  await f.page.locator('h1').click();
  // 预期 1：输入框为空，点击外面后收起
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false', '输入框为空时点击工具条以外应收起');
  // 输入：重新展开，搜索只命中甲的关键词，再点页面标题
  await i_openSearch(f);
  await input.fill('需求 1');
  await input.press('Enter');
  const panelText06 = await i_panelText(f);
  assert.ok(panelText06.includes('「需求 1」'), `SC-06 搜索应打开结果面板（实得：${panelText06.slice(0, 120)}）`);
  await expect(f.page.locator(i_SEL.reqRows), 'SC-06 空输入点击外部或Esc收起而有内容时不收起：列表应保持全量两行').toHaveCount(2);
  await f.page.locator('h1').click();
  // 预期 2：有内容时点击外面不收起
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true', '输入框有内容时点击工具条以外不应收起');
  assert.equal(await input.inputValue(), '需求 1', '输入框有内容时点击外面关键词应保留');
  // 输入：回到输入框按 Esc
  await input.click();
  await f.page.keyboard.press('Escape');
  // 预期 3：先清空——面板关闭、列表保持两行、焦点留在输入框、工具条保持展开
  assert.equal(await input.inputValue(), '', '有内容时按 Esc 应先清空关键词');
  await expect(f.page.locator(i_SEL.reqRows), 'SC-06 空输入点击外部或Esc收起而有内容时不收起：清空后列表应保持两行').toHaveCount(2);
  assert.equal(await f.page.locator(i_SEL.searchPanel).isVisible(), false, '清空后搜索结果面板应关闭');
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true', '清空后工具条应保持展开');
  await expect(input, 'SC-06 空输入点击外部或Esc收起而有内容时不收起：清空后焦点应留在输入框').toBeFocused();
  // 输入：再按一次 Esc
  await f.page.keyboard.press('Escape');
  // 预期 4：收起，焦点回到搜索图标
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false', '空输入框再按 Esc 应收起搜索框');
  await expect(toggle, 'SC-06 空输入点击外部或Esc收起而有内容时不收起：收起后焦点应回到搜索图标').toBeFocused();
  // 预期 5：收起与展开只是界面状态——全程零写请求，条目状态不变
  assert.equal(f.requests('POST', /./).length, 0, '展开与收起搜索不应产生写请求');
  assert.equal(i_readState(f, a.id).status, 'submitted', '展开与收起搜索不应改变条目状态');
});

/** 场景：SPEC-02 刷新页面后，上一次有关键词则搜索工具条直接展开、恢复关键词并重开结果面板；清除后刷新则保持收起。
 * 单号：REQ-20261124-001；REQ-20261207-002（恢复的关键词让结果面板重新打开，列表不随搜索收窄）。
 * 输入：【界面】搜关键词后整页刷新；点清除按钮后再整页刷新。
 * 预期：有关键词刷新后工具条直接展开、恢复关键词并重开结果面板（列表保持全量）；清除后
 * 刷新保持收起。 */
test('SC-07 刷新后有关键词直接展开而无关键词保持收起', async function testSearchDockRestoresWithKeyword(t) {
  // 输入：两个待接受条目；搜索只命中甲的关键词
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1), i_item(2)] }));
  const toggle = f.page.locator(i_SEL.searchToggle), input = f.page.locator(i_SEL.searchInput);
  assert.equal(await toggle.count(), 1, '窗口左下角应有搜索图标按钮');
  await i_openSearch(f);
  await input.fill('需求 1');
  await input.press('Enter');
  const panelText07 = await i_panelText(f);
  assert.ok(panelText07.includes('「需求 1」'), `SC-07 搜索应打开结果面板（实得：${panelText07.slice(0, 120)}）`);
  // 输入：整页刷新
  await f.page.reload();
  // 预期 1：结果面板随恢复词重新打开（面板出现即代表 boot 恢复与重搜已完成，等待语义由该断言承担），
  // 随后工具条直接展开、关键词恢复（REQ-20261207-002：列表保持全量两行，不再以「列表收窄到 1 行」作等待信号）
  await expect(f.page.locator(i_SEL.searchPanel), '刷新后结果面板应随恢复词重开').toBeVisible();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true', '刷新后有关键词应直接展开搜索框');
  assert.equal(await input.inputValue(), '需求 1', '刷新后关键词应恢复');
  await expect(f.page.locator(i_SEL.reqRows), '刷新后列表应保持全量两行').toHaveCount(2);
  // 输入：点清除按钮，再整页刷新
  await f.page.locator(i_SEL.searchClear).click();
  await expect(f.page.locator(i_SEL.searchPanel), '清除后结果面板应关闭').toBeHidden();
  await expect(f.page.locator(i_SEL.reqRows), '清除后列表应保持两行').toHaveCount(2);
  await f.page.reload();
  await expect(f.page.locator(i_SEL.reqRows), '再次刷新后列表应为两行').toHaveCount(2);
  // 预期 2：没有关键词，保持收起
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false', '清除后刷新应保持收起');
  assert.equal(await input.isVisible(), false, '清除后刷新输入框不应显示');
});

/** 场景：SPEC-02 搜索请求失败——结果面板内显示失败原因和重试，工具条保持展开、关键词保留；点重试后恢复。
 * 单号：REQ-20261124-001；REQ-20261207-002（失败与重试移入结果面板）。
 * 输入：【接口】搜索注入一次 503 故障；【界面】搜索触发失败后点面板内重试。
 * 预期：结果面板显示失败原因与重试、工具条保持展开、关键词保留；重试后恢复命中；只多发一次
 * 搜索请求、无写请求。 */
test('SC-08 搜索失败保留关键词并保持展开且重试后恢复', async function testSearchFailureKeepsDockExpanded(t) {
  // 输入：一条待接受条目；注入一次性故障（搜索接口返回 503），再经新入口搜索
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  const toggle = f.page.locator(i_SEL.searchToggle), input = f.page.locator(i_SEL.searchInput);
  assert.equal(await toggle.count(), 1, '窗口左下角应有搜索图标按钮');
  await f.environment.http.injectFault({ method: 'GET', path: '/api/search', status: 503, body: { error: '搜索服务暂不可用' }, once: true });
  await i_openSearch(f);
  await input.fill('需求');
  await input.press('Enter');
  // 预期 1：面板内显示失败原因和重试；工具条保持展开，关键词保留（面板缺失时先由 assert 判定红灯）
  const panelText08 = await i_panelText(f);
  assert.ok(panelText08.includes('搜索服务暂不可用'), `SC-08 面板应显示失败原因（实得：${panelText08.slice(0, 120)}）`);
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true', '搜索失败时工具条应保持展开');
  assert.equal(await input.inputValue(), '需求', '搜索失败时关键词应保留');
  assert.equal(await f.page.locator(i_SEL.searchRetry).isVisible(), true, '搜索失败时应显示重试按钮');
  // 输入：点面板里的重试
  await f.page.locator(i_SEL.searchRetry).click();
  // 预期 2：重试后不再显示失败，命中进面板，工具条仍展开
  await expect(f.page.locator(i_SEL.searchPanel), 'SC-08 搜索失败保留关键词并保持展开且重试后恢复：重试后不应再显示失败').not.toContainText('搜索服务暂不可用');
  await expect(f.page.locator('#searchPanel .hit-row.item'), '重试后命中应出现在面板').toHaveCount(1);
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true', '重试后工具条应保持展开');
  // 预期 3：只多发了一次搜索请求，全程没有写请求
  assert.equal(f.requests('GET', '/api/search').length, 2, '失败后重试应恰好多发一次搜索请求');
  assert.equal(f.requests('POST', /./).length, 0, '搜索失败与重试不应产生写请求');
});

/** 场景：SPEC-02 竞态——搜索请求还没有返回时切到任务模块，迟到的旧响应不改变搜索入口的展开状态、
 * 关键词和当前模块的范围标签。
 * 输入：【界面】搜索响应挂起期间切到任务模块，放行迟到旧响应。
 * 预期：工具条保持展开、关键词保留、范围标签是当前模块；迟到旧响应不改变入口状态。
 * 单号：REQ-20261124-001。 */
test('SC-09 搜索在途时切换模块迟到的旧响应不改变入口状态', async function testLateSearchResponseAfterModuleSwitch(t) {
  // 输入：两个待接受条目；搜索「迟到词甲」的响应被闸门挂起
  const a = i_item(1, { title: '迟到词甲' }), b = i_item(2, { title: '迟到词乙' });
  const f = await i_openBoard(t, i_boardData({ items: [a, b] })), gate = Promise.withResolvers();
  const toggle = f.page.locator(i_SEL.searchToggle), input = f.page.locator(i_SEL.searchInput);
  assert.equal(await toggle.count(), 1, '窗口左下角应有搜索图标按钮');
  await f.environment.http.injectFault({ method: 'GET', path: '/api/search', phase: 'response', wait: gate.promise, once: true });
  try {
    // 输入：经新入口搜索，响应挂起期间切到任务模块
    await i_openSearch(f);
    await input.fill('迟到词甲');
    await input.press('Enter');
    await expect.poll(() => f.requests('GET', '/api/search').length, { message: 'SC-09 搜索在途时切换模块迟到的旧响应不改变入口状态：搜索请求应已发出' }).toBe(1);
    await f_switchModule(f, 'runs');
    // 预期 1：切换模块后工具条仍展开、关键词保留、范围标签是当前模块
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true', '在途搜索时切换模块，工具条应保持展开');
    assert.equal(await input.inputValue(), '迟到词甲', '在途搜索时切换模块，关键词应保留');
    assert.equal(await f.page.locator('#searchScope').textContent(), '任务', '切换模块后范围标签应是当前模块');
    // 输入：放行迟到的旧响应
    gate.resolve();
    await expect.poll(() => f.requests('GET', '/api/search').filter(r => r.response).length, { message: 'SC-09 搜索在途时切换模块迟到的旧响应不改变入口状态：旧响应应已返回' }).toBe(1);
    // 预期 2：旧响应到达后入口状态不变
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true', '迟到的旧响应不应让工具条收起');
    assert.equal(await input.inputValue(), '迟到词甲', '迟到的旧响应不应改写关键词');
    assert.equal(await f.page.locator('#searchScope').textContent(), '任务', '迟到的旧响应不应改写范围标签');
    // 预期 3：竞态搜索始终只读
    assert.equal(f.requests('POST', /./).length, 0, '在途搜索与切换模块不应产生写请求');
  } finally { gate.resolve(); }
});

/** 场景：SPEC-03 排序图标位于筛选栏内、六档筛选下方并贴着栏底；筛选栏仍是 64px 窄条；
 * 图标与档位按钮同轴、不是档位按钮；悬浮提示带当前排序。
 * 输入：【界面】看筛选栏排序图标位置，压矮窗口观察贴底距离与可点性。
 * 预期：排序图标位于筛选栏内六档下方贴栏底、与档位同轴、不是档位按钮；筛选栏保持 64px；
 * 悬浮提示带当前排序；窗口很矮时图标仍完整可点、到栏底距离不变。
 * 单号：REQ-20261124-001。 */
test('SC-10 排序图标位于筛选栏底部六档之下', async function testSortToggleAtRailBottom(t) {
  // 输入：一条待接受、一条已完成条目（六档中两档有计数）
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1), i_item(2, { status: 'done' })] }));
  const toggle = f.page.locator(i_SEL.sortToggle);
  assert.equal(await toggle.count(), 1, '筛选栏内应有排序图标按钮');
  assert.equal(await toggle.evaluate(el => !!el.closest('#filterBar')), true, '排序图标应位于筛选栏内');
  // 预期 1：筛选栏仍是 64px 窄条；排序图标在六档之后、与档位按钮同一条中轴线上
  const rail = await f.page.locator('#filterBar').boundingBox();
  assert.equal(Math.round(rail.width), 64, `筛选栏宽度应保持 64px（实得 ${rail.width}）`);
  const chipBottoms = await f.page.locator(i_SEL.laneChips).evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().bottom));
  assert.equal(chipBottoms.length, 6, '筛选栏应仍是六档');
  const box = await toggle.boundingBox();
  const lastChip = Math.max(...chipBottoms);
  assert.ok(box.y >= lastChip - 1, `排序图标应位于六档下方（图标顶边 ${box.y}，最后一档底边 ${lastChip}）`);
  const chip = await f.page.locator(i_SEL.laneChips).first().boundingBox();
  assert.ok(Math.abs(box.x + box.width / 2 - (chip.x + chip.width / 2)) <= 2, '排序图标应与档位按钮同一条中轴线');
  // 预期 2：贴着栏底——窗口变矮时，图标到筛选栏底边的距离不变
  const f_gapToRailBottom = async () => {
    const [bar, icon] = await Promise.all([f.page.locator('#filterBar').boundingBox(), toggle.boundingBox()]);
    return bar.y + bar.height - (icon.y + icon.height);
  };
  const tall = await f_gapToRailBottom();
  await f.page.setViewportSize({ width: 1440, height: 700 });
  const short = await f_gapToRailBottom();
  assert.ok(Math.abs(tall - short) <= 1, `排序图标应贴着筛选栏底部，不随窗口高度变化（高窗口 ${tall}px，矮窗口 ${short}px）`);
  // 预期 3：排序图标不是档位按钮
  assert.equal(await toggle.getAttribute('data-filter'), null, '排序图标不应带档位属性');
  assert.equal(await toggle.evaluate(el => el.classList.contains('filter-chip')), false, '排序图标不应是档位按钮');
  // 预期 4：读屏名称与悬浮提示带着当前排序
  assert.equal(await toggle.getAttribute('aria-label'), '排序：最新更新', '排序图标应提示当前排序');
  // 输入：把窗口压到很矮（560px），六档放不下，在栏内滚动；再把最后一档滚进可视范围
  await f.page.setViewportSize({ width: 1440, height: 560 });
  await f.page.locator(i_SEL.laneChips).last().scrollIntoViewIfNeeded();
  // 预期 5：排序图标仍贴着栏底、完整可点；被滚动的档位仍能到达；搜索图标位置不受窗口高度影响
  assert.equal(await i_hitsItself(toggle), true, '窗口很矮时排序图标仍应完整可点');
  assert.equal(await i_hitsItself(f.page.locator(i_SEL.laneChips).last()), true, '窗口很矮时滚动的档位仍应可以点到');
  assert.equal(await f_gapToRailBottom(), short, '窗口很矮时排序图标到栏底的距离应不变');
});

/** 场景：SPEC-03 点击排序图标展开五项菜单，顺序与文案与原下拉一致，当前项选中；
 * 菜单完整落在视口内、每一项都能点到（没有被筛选栏裁切或遮挡）。
 * 输入：【界面】点击筛选栏底部的排序图标展开菜单。
 * 预期：菜单展开且图标标记已展开；五项文字与顺序和排序键与原下拉一致；默认选中「最新更新」；
 * 菜单完整落在视口内、每项可点。
 * 单号：REQ-20261124-001。 */
test('SC-11 点击排序图标展开五项菜单且当前项选中', async function testSortMenuListsFiveOptions(t) {
  // 输入：一条待接受条目，点击筛选栏底部的排序图标
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  const toggle = f.page.locator(i_SEL.sortToggle), menu = f.page.locator(i_SEL.sortMenu);
  assert.equal(await toggle.count(), 1, '筛选栏内应有排序图标按钮');
  assert.equal(await menu.isVisible(), false, '排序菜单默认应收起');
  await toggle.click();
  // 预期 1：菜单展开，图标标记为已展开
  await expect(menu, 'SC-11 点击排序图标展开五项菜单且当前项选中：菜单应展开').toBeVisible();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true', '点击后排序图标应标记为已展开');
  // 预期 2：五项的文字与顺序与原下拉一致，排序键不变
  assert.deepEqual(await menu.locator('label').allTextContents(), ['最新更新', '最早更新', '最新创建', '最早创建', '单号'], '排序菜单应是原有的五项，顺序不变');
  assert.deepEqual(await menu.locator('input[data-sort]').evaluateAll(nodes => nodes.map(n => n.dataset.sort)),
    ['updated-desc', 'updated-asc', 'created-desc', 'created-asc', 'id-asc'], '排序键应与调整前一致');
  // 预期 3：默认选中「最新更新」
  assert.equal(await i_checkedSort(f), 'updated-desc', '默认排序应是最新更新');
  // 预期 4：菜单完整落在视口内，每一项的中心点都能点到自己
  const viewport = f.page.viewportSize(), box = await menu.boundingBox();
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width && box.y + box.height <= viewport.height,
    `排序菜单应完整落在视口内（实得 ${JSON.stringify(box)}）`);
  for (const value of ['updated-desc', 'updated-asc', 'created-desc', 'created-asc', 'id-asc']) {
    assert.equal(await i_hitsItself(f.page.locator(i_SEL.sortOptionOf(value)).locator('..')), true, `排序选项 ${value} 应完整可见、可以点到`);
  }
});

/** 场景：SPEC-03 选择排序后列表重排、菜单收起、图标提示更新；刷新后记住选择。
 * 输入：【界面】展开排序菜单点选「最早更新」，再整页刷新。
 * 预期：列表按所选排序重排、看板请求带新排序键；菜单收起、图标提示更新；刷新后记住选择。
 * 单号：REQ-20261124-001。 */
test('SC-12 选择排序后列表重排菜单收起并记住选择', async function testPickSortReordersAndCloses(t) {
  // 输入：三个条目的更新时间交错，默认按最新更新排列
  const [a, b, c] = f_sortItems();
  const f = await i_openBoard(t, i_boardData({ items: [a, b, c] }));
  const toggle = f.page.locator(i_SEL.sortToggle), menu = f.page.locator(i_SEL.sortMenu);
  assert.equal(await toggle.count(), 1, '筛选栏内应有排序图标按钮');
  await expect.poll(() => f_rowIds(f), { message: 'SC-12 选择排序后列表重排菜单收起并记住选择：默认应按最新更新排列' }).toEqual([a.id, c.id, b.id]);
  // 输入：展开菜单，点选「最早更新」
  await i_pickSort(f, 'updated-asc');
  // 预期 1：列表按最早更新重排，看板请求带上新的排序键
  await expect.poll(() => f_rowIds(f), { message: 'SC-12 选择排序后列表重排菜单收起并记住选择：应按最早更新重排' }).toEqual([b.id, c.id, a.id]);
  assert.equal(await f.requests('GET', '/api/board').some(r => new URLSearchParams(r.query).get('sort') === 'updated-asc'), true, '看板请求应带上新的排序键');
  // 预期 2：菜单收起，图标提示更新为当前排序
  assert.equal(await menu.isVisible(), false, '选择后排序菜单应收起');
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false', '选择后排序图标应标记为已收起');
  assert.equal(await toggle.getAttribute('aria-label'), '排序：最早更新', '排序图标的提示应更新为当前排序');
  // 输入：整页刷新
  await f.page.reload();
  await expect.poll(() => f_rowIds(f), { message: 'SC-12 选择排序后列表重排菜单收起并记住选择：刷新后应仍按最早更新排列' }).toEqual([b.id, c.id, a.id]);
  // 预期 3：刷新后记住选择——图标提示和菜单选中项都是「最早更新」
  assert.equal(await toggle.getAttribute('aria-label'), '排序：最早更新', '刷新后排序图标的提示应保持');
  await toggle.click();
  await expect(menu, 'SC-12 选择排序后列表重排菜单收起并记住选择：刷新后菜单应能展开').toBeVisible();
  assert.equal(await i_checkedSort(f), 'updated-asc', '刷新后菜单选中项应保持');
});

/** 场景：SPEC-03 排序入口只在需求模块、且看板已初始化时显示：切到任务模块隐藏、切回恢复；
 * 未初始化的项目不显示排序入口，但搜索入口仍在（与调整前一致）。
 * 输入：【界面】需求模块切任务再切回；换未初始化项目看入口。
 * 预期：排序入口只在需求模块显示（切任务隐藏、切回恢复）；未初始化项目不显示排序入口但
 * 搜索入口仍在。
 * 单号：REQ-20261124-001。 */
test('SC-13 排序入口只在需求模块且看板已初始化时显示', async function testSortToggleVisibility(t) {
  // 输入：一条待接受条目
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  const toggle = f.page.locator(i_SEL.sortToggle);
  assert.equal(await toggle.count(), 1, '筛选栏内应有排序图标按钮');
  // 输入：切到任务模块再切回需求模块
  await f_switchModule(f, 'runs');
  // 预期 1：任务模块不显示排序入口
  assert.equal(await toggle.isVisible(), false, '任务模块不应显示排序入口');
  await f_switchModule(f, 'status');
  // 预期 2：切回需求模块恢复显示
  await expect(toggle, 'SC-13 排序入口只在需求模块且看板已初始化时显示：切回需求后排序入口应恢复').toBeVisible();
  // 输入：换成一个尚未初始化看板的项目
  const g = await i_openBoard(t, i_boardData({ uninitializedBoard: true }));
  await expect(g.page.locator(i_SEL.initCard), 'SC-13 排序入口只在需求模块且看板已初始化时显示：应显示初始化引导卡').toBeVisible();
  // 预期 3：未初始化时筛选栏不显示，排序入口也不显示；搜索入口仍在
  assert.equal(await g.page.locator(i_SEL.sortToggle).isVisible(), false, '未初始化看板不应显示排序入口');
  assert.equal(await g.page.locator(i_SEL.searchToggle).isVisible(), true, '未初始化看板仍应显示搜索入口');
});

/** 场景：SPEC-03 点击排序菜单以外的位置或按 Esc，只收起菜单，排序与列表顺序不变，也不重新拉取看板；
 * Esc 后焦点回到排序图标。
 * 输入：【界面】选非默认排序后展开菜单，点菜单以外与按 Esc 分别收起。
 * 预期：只收起菜单，排序与列表顺序不变、不重新拉取看板；Esc 后焦点回到排序图标。
 * 单号：REQ-20261124-001。 */
test('SC-14 点击菜单外或Esc只收起菜单不改变排序', async function testSortMenuDismissKeepsSort(t) {
  // 输入：三个更新时间交错的条目，先选一个非默认排序（最新创建）
  const [a, b, c] = f_sortItems();
  const f = await i_openBoard(t, i_boardData({ items: [a, b, c] }));
  const toggle = f.page.locator(i_SEL.sortToggle), menu = f.page.locator(i_SEL.sortMenu);
  assert.equal(await toggle.count(), 1, '筛选栏内应有排序图标按钮');
  await i_pickSort(f, 'created-desc');
  await expect.poll(() => f_rowIds(f), { message: 'SC-14 点击菜单外或Esc只收起菜单不改变排序：应按最新创建排列' }).toEqual([c.id, b.id, a.id]);
  // 只统计不是当前排序的看板请求：收起菜单不应该触发这类请求
  const f_otherSortReads = () => f.requests('GET', '/api/board').filter(r => new URLSearchParams(r.query).get('sort') !== 'created-desc').length;
  const before = f_otherSortReads();
  // 输入：展开菜单后点击页面标题（菜单以外）
  await toggle.click();
  await expect(menu, 'SC-14 点击菜单外或Esc只收起菜单不改变排序：菜单应展开').toBeVisible();
  await f.page.locator('h1').click();
  // 预期 1：菜单收起，排序与列表顺序不变
  assert.equal(await menu.isVisible(), false, '点击菜单以外应收起排序菜单');
  assert.deepEqual(await f_rowIds(f), [c.id, b.id, a.id], '点击菜单以外不应改变列表顺序');
  assert.equal(await toggle.getAttribute('aria-label'), '排序：最新创建', '点击菜单以外不应改变排序');
  // 输入：再展开菜单，按 Esc
  await toggle.click();
  await expect(menu, 'SC-14 点击菜单外或Esc只收起菜单不改变排序：菜单应再次展开').toBeVisible();
  await f.page.keyboard.press('Escape');
  // 预期 2：菜单收起，焦点回到排序图标，排序与选中项不变
  assert.equal(await menu.isVisible(), false, '按 Esc 应收起排序菜单');
  await expect(toggle, 'SC-14 点击菜单外或Esc只收起菜单不改变排序：Esc 后焦点应回到排序图标').toBeFocused();
  assert.deepEqual(await f_rowIds(f), [c.id, b.id, a.id], '按 Esc 不应改变列表顺序');
  assert.equal(await i_checkedSort(f), 'created-desc', '按 Esc 不应改变选中的排序');
  // 预期 3：两次收起都没有重新拉取其他排序的看板数据
  assert.equal(f_otherSortReads(), before, '收起排序菜单不应重新拉取看板数据');
});

/** 场景：SPEC-03 排序菜单展开期间遇到看板自动刷新（别的会话新增了一条条目），菜单保持展开、
 * 选中项不变，仍然可以点选。
 * 输入：【界面】展开排序菜单期间在看板数据新增一条条目，等自动刷新渲染。
 * 预期：菜单保持展开、选中项不变；仍可点选（列表按所选排序重排、菜单收起）。
 * 单号：REQ-20261124-001。 */
test('SC-15 排序菜单展开时自动刷新不重建入口', async function testSortMenuSurvivesBoardRefresh(t) {
  // 输入：两条待接受条目，展开排序菜单
  const a = i_item(1), b = i_item(2);
  const f = await i_openBoard(t, i_boardData({ items: [a, b] }));
  const toggle = f.page.locator(i_SEL.sortToggle), menu = f.page.locator(i_SEL.sortMenu);
  assert.equal(await toggle.count(), 1, '筛选栏内应有排序图标按钮');
  await toggle.click();
  await expect(menu, 'SC-15 排序菜单展开时自动刷新不重建入口：菜单应展开').toBeVisible();
  // 输入：菜单展开期间，往看板数据里新增一条条目，等自动刷新把它渲染出来
  const late = i_item(3, { title: '刷新期间新增的条目' });
  f.environment.fs.writeTextFile(`${i_itemDirectory(late)}/README.md`, `# ${late.id} ${late.title}\n`);
  f.environment.fs.writeTextFile(`${i_BOARD_ROOT}/runtime/status/${late.id}.json`, JSON.stringify(late));
  await expect(i_row(f, late.id), 'SC-15 排序菜单展开时自动刷新不重建入口：自动刷新后新条目应出现在列表里').toBeVisible({ timeout: 10_000 });
  // 预期 1：菜单仍然展开，选中项不变
  assert.equal(await menu.isVisible(), true, '看板自动刷新不应收起排序菜单');
  assert.equal(await i_checkedSort(f), 'updated-desc', '看板自动刷新不应改变选中的排序');
  // 输入：点选「单号」
  await f.page.locator(i_SEL.sortOptionOf('id-asc')).locator('..').click();
  // 预期 2：仍然可以点选——列表按单号重排，菜单收起
  await expect.poll(() => f_rowIds(f), { message: 'SC-15 排序菜单展开时自动刷新不重建入口：点选后应按单号排列' }).toEqual([a.id, b.id, late.id]);
  assert.equal(await menu.isVisible(), false, '点选后排序菜单应收起');
});

/** 场景：SPEC-04 窄屏打开条目详情时出现覆盖层，搜索图标仍浮在覆盖层之上、可见可点，点了能展开。
 * 输入：【界面】760×900 窄视口打开条目详情（覆盖层出现）后点搜索图标。
 * 预期：搜索图标未被覆盖层挡住（可见可点）；点击后搜索框展开、详情覆盖层不受影响。
 * 单号：REQ-20261124-001。 */
test('SC-16 窄屏详情覆盖层出现时搜索图标仍可见可点', async function testSearchToggleStaysAboveNarrowDrawer(t) {
  // 输入：760×900 的窄视口（详情以覆盖层呈现），打开一条待接受条目的详情
  const a = i_item(1);
  const f = await i_openBoard(t, i_boardData({ items: [a], viewport: { width: 760, height: 900 } }));
  const toggle = f.page.locator(i_SEL.searchToggle);
  assert.equal(await toggle.count(), 1, '窗口左下角应有搜索图标按钮');
  await i_openItem(f, a.id);
  await expect(f.page.locator(i_SEL.narrowMask), 'SC-16 窄屏详情覆盖层出现时搜索图标仍可见可点：详情覆盖层的遮罩应可见').toBeVisible();
  // 预期 1：搜索图标没有被覆盖层挡住——中心点能点到自己
  assert.equal(await toggle.isVisible(), true, '详情覆盖层出现时搜索图标应仍然可见');
  assert.equal(await i_hitsItself(toggle), true, '详情覆盖层出现时搜索图标应可以被点到');
  // 输入：点击搜索图标
  await toggle.click();
  // 预期 2：搜索框展开，详情覆盖层不受影响
  await expect(f.page.locator(i_SEL.searchInput), 'SC-16 窄屏详情覆盖层出现时搜索图标仍可见可点：点击后搜索框应展开').toBeVisible();
  await expect(f.page.locator(i_SEL.drawerTitle), 'SC-16 窄屏详情覆盖层出现时搜索图标仍可见可点：详情应仍然打开').toBeVisible();
});

/** 场景：界面文案中英文同步——英文界面下，搜索图标与排序图标的读屏名称和悬浮提示、范围标签、
 * 占位提示、排序选项都显示英文。
 * 输入：【界面】切英文界面后展开搜索与排序入口，点选排序选项。
 * 预期：搜索 / 排序图标的读屏名称与悬浮提示、范围标签、占位提示、排序选项均为英文；切换
 * 排序后英文提示跟着更新。
 * 单号：REQ-20261124-001。 */
test('SC-17 英文界面下新入口的文案同步', async function testEnglishCopyOfNewEntries(t) {
  // 输入：一条待接受条目，切到英文界面
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  const searchToggle = f.page.locator(i_SEL.searchToggle), sortToggle = f.page.locator(i_SEL.sortToggle);
  assert.equal(await searchToggle.count(), 1, '窗口左下角应有搜索图标按钮');
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('.module-nav .view-tab').first(), 'SC-17 英文界面下新入口的文案同步：页签应已切成英文').toHaveText('Requirements');
  // 预期 1：搜索图标的读屏名称与悬浮提示是英文
  assert.equal(await searchToggle.getAttribute('aria-label'), 'Search this module', '英文界面下搜索图标的读屏名称应是英文');
  assert.equal(await searchToggle.getAttribute('title'), 'Search this module', '英文界面下搜索图标的悬浮提示应是英文');
  // 输入：展开搜索
  await searchToggle.click();
  // 预期 2：范围标签与占位提示是英文
  assert.equal(await f.page.locator('#searchScope').textContent(), 'Requirements', '英文界面下范围标签应是英文');
  assert.equal(await f.page.locator(i_SEL.searchInput).getAttribute('placeholder'), 'Search reqs / bugs / docs…', '英文界面下占位提示应是英文');
  // 预期 3：排序图标的读屏名称与悬浮提示是英文，并带着当前排序
  assert.equal(await sortToggle.getAttribute('aria-label'), 'Sort: Recently updated', '英文界面下排序图标的读屏名称应是英文');
  assert.equal(await sortToggle.getAttribute('title'), 'Sort: Recently updated', '英文界面下排序图标的悬浮提示应是英文');
  // 输入：展开排序菜单
  await sortToggle.click();
  await expect(f.page.locator(i_SEL.sortMenu), 'SC-17 英文界面下新入口的文案同步：排序菜单应展开').toBeVisible();
  // 预期 4：五个选项是英文，顺序不变
  assert.deepEqual(await f.page.locator('#reqSortMenu label').allTextContents(), ['Recently updated', 'Oldest updated', 'Newest created', 'Oldest created', 'ID'], '英文界面下排序选项应是英文');
  // 输入：点选「ID」
  await f.page.locator(i_SEL.sortOptionOf('id-asc')).locator('..').click();
  // 预期 5：排序图标的提示跟着换成英文的新排序
  assert.equal(await sortToggle.getAttribute('aria-label'), 'Sort: ID', '切换排序后英文提示应跟着更新');
});
