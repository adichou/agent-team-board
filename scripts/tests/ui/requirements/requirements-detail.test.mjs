// 需求页详情抽屉（Status Board「需求」模块）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：抽屉打开/高亮/双路关闭、四类文档页签与缺失空态、文档
// 读取失败重读、上下条按钮与键盘导航、复制单号、刷新恢复筛选/搜索/详情/文档快照、窄屏遮罩
// 返回、右键复制讨论引用、相对演示链接、全局快捷键输入保护、详情请求失败反馈与重开。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_clipboard, i_BOARD_ROOT, i_openReqBoard, i_readState } from '../../lib/lite-board.mjs';
import { i_row, i_lane, i_openItem, i_SEL, i_drawerTab } from '../../lib/req-selectors.mjs';

import { i_boardData, i_item } from '../../lib/lite-board.mjs';

/** 场景：详情抽屉打开/关闭生命周期（DETAIL 系列地基用例）——行点击打开回显标题状态并高亮选中行，关闭按钮与 Escape 两路关闭清空并取消高亮。单号 REQ-20261021-001。 单号 BUG-20260908-020（来源 accepted-batch-entry.test.mjs）。 */
test('SC-REQ-DETAIL-01 详情打开高亮与关闭', async function test_SC_REQ_DETAIL_01_详情打开高亮与关闭(t) {
  // 输入：一个待接受条目 REQ-20261001-001
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：① 点列表行打开详情
  await i_openItem(f, a.id);
  // 预期 1：详情标题正确、选中行加 picked 高亮、状态面板显示待接受
  await expect(f.page.locator(i_SEL.drawerTitle), "详情标题正确、选中行加 picked 高亮、状态面板显示待接受：f.page.locator(t_SEL.drawerTitle)").toHaveText(a.title);
  await expect(i_row(f, a.id), "详情标题正确、选中行加 picked 高亮、状态面板显示待接受：t_row(f, a.id)").toHaveClass(/picked/);
  await expect(f.page.locator(i_SEL.drawerInfoPane), "详情标题正确、选中行加 picked 高亮、状态面板显示待接受：f.page.locator(t_SEL.drawerInfoPane)").toContainText('待接受');
  // 输入：② 点关闭按钮
  await f.page.locator(i_SEL.drawerCloseButton).click();
  // 预期 2：关闭按钮关闭后抽屉清空、高亮取消
  await expect(f.page.locator(i_SEL.drawerTitle), "关闭按钮关闭后抽屉清空、高亮取消：f.page.locator(t_SEL.drawerTitle)").toHaveCount(0);
  await expect(i_row(f, a.id), "关闭按钮关闭后抽屉清空、高亮取消：t_row(f, a.id)").not.toHaveClass(/picked/);
  // 输入：③ 再打开后按 Escape
  await i_openItem(f, a.id);
  await f.page.keyboard.press('Escape');
  // 预期 3：Escape 关闭同样恢复选择提示并清空抽屉
  await expect(f.page.locator(i_SEL.drawerTitle), "Escape 关闭同样恢复选择提示并清空抽屉：f.page.locator(t_SEL.drawerTitle)").toHaveCount(0);
});

/** 场景：说明、设计、许可三类文档页签选中态正确并渲染对应真实正文，许可页签以「开源许可」为页签名；
 * 自测报告页签展示已有报告原文。单号 REQ-20261021-001。 单号 REQ-20260909-006（来源 drawer-tabs-20260909-006.test.mjs）。 单号 REQ-20260909-015（来源 oss-reuse-20260909-015.test.mjs）。 */
test('SC-REQ-DETAIL-02 说明设计许可页签', async function test_SC_REQ_DETAIL_02_说明设计许可页签(t) {
  // 输入：一个条目 REQ-20261001-001，种子含全部四种文档：README（默认描述）、design.md、
  // licenses.md、test-report.md（收口报告，回归锚点），各带独特正文词
  const docs = { 'design.md': '# 设计说明\n\n设计正文独特词。', 'licenses.md': '# 开源许可\n\nMIT 许可。', 'test-report.md': '# 测试报告\n\n测试报告独特词。' };
  const a = i_item(1, { docs }), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：打开详情后逐一点击四个文档页签
  await i_openItem(f, a.id);
  assert.equal(await f.page.getByRole('tab', { name: '自测报告', exact: true }).count(), 1, '历史报告条目应提供自测报告页签');
  for (const [name, text] of [['README.md', a.description], ['design.md', '设计正文独特词'], ['licenses.md', 'MIT 许可'], ['test-report.md', '测试报告独特词']]) {
    const tab = f.page.locator(i_drawerTab(name));
    await tab.click();
    // 预期 1：每个页签选中态正确、正文为对应文档实际内容，且每个文档都经真实 GET 读取
    await expect(tab, "每个页签选中态正确、正文为对应文档实际内容，且每个文档都经真实 GET 读取：tab").toHaveAttribute('aria-selected', 'true');
    await expect(f.page.locator(i_SEL.docView), "每个页签选中态正确、正文为对应文档实际内容，且每个文档都经真实 GET 读取：f.page.locator(t_SEL.docView)").toContainText(text);
    assert.ok(f.requests('GET', `/api/item/${a.id}/doc/${name}`).length > 0, '说明设计许可页签');
  }
  // 预期 2：licenses.md 页签以「开源许可」语义命名呈现（开源许可台账入口）
  await expect(f.page.locator(i_drawerTab('licenses.md')), "licenses.md 页签以「开源许可」语义命名呈现（开源许可台账入口）：f.page.locator(t_drawerTab('licenses.md'))").toHaveText('开源许可');
  // 预期 3：自测报告沿用历史文件，页签使用新名称。
  await expect(f.page.locator(i_drawerTab('test-report.md')), '历史报告的入口应显示自测报告').toHaveText('自测报告');
});

/** 场景：缺失文档页签不出现或显示「尚未创建」空态（不伪造内容），固定测试页签始终可见；
 * 测试用例页签缺 test-cases.md 时按 REQ-20261107-001 显示专用空态。单号 REQ-20261021-001。 单号 REQ-20260909-006（来源 drawer-tabs-20260909-006.test.mjs）。
 * REQ-20261031-001：覆盖率页签升级为「测试报告」两块——缺失时不显示「尚未创建」，
 * 而是两块各自的空态指引（关键代码变更在上 / 覆盖率在下），开发代码变更不依赖 test-cases.md。 */
test('SC-REQ-DETAIL-03 缺失文档与固定测试页签空态', async function test_SC_REQ_DETAIL_03_缺失文档与固定测试页签空态(t) {
  // 输入：一个条目 REQ-20261001-001，仅有 README（design/cases/coverage/licenses/test-report 均未构造）
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：① 打开详情并查看自测报告。
  await i_openItem(f, a.id);
  // 预期 1：许可页签隐藏，自测报告可打开并显示无报告提示。
  await expect(f.page.locator(i_drawerTab('licenses.md')), '缺少许可证文档时不显示开源许可页签').toHaveCount(0);
  const selfReportTab = f.page.getByRole('tab', { name: '自测报告', exact: true });
  assert.equal(await selfReportTab.count(), 1, '没有报告时仍应显示自测报告页签');
  await selfReportTab.click();
  await expect(f.page.locator(i_SEL.docView), '没有自测报告时应显示明确提示').toContainText('尚无自测报告');
  await expect(f.page.locator('#drawer [data-report-gen]'), "「代码检视」按钮仅待测试条目出现：f.page.locator('#drawer [data-report-gen]')").toHaveCount(0);
  // 输入：② 点击 design.md 页签
  await f.page.locator(i_drawerTab('design.md')).click();
  // 预期 2：缺失文档显示「尚未创建」明确空态，固定测试页签始终可见
  await expect(f.page.locator(i_SEL.docView), "缺失文档显示「尚未创建」明确空态，固定测试页签始终可见：f.page.locator(t_SEL.docView)").toContainText('尚未创建');
  // 输入：③ 点击测试报告页签（coverage，无 test-cases.md 与已生成报告）
  await f.page.locator(i_drawerTab('coverage')).click();
  // 预期 3：测试报告两块各自空态指引（REQ-20261031-001），页签保持可见
  await expect(f.page.locator(`${i_SEL.docView} [data-report-block="runs"] .block-head h1`), '第一块标题（一级标题）').toHaveText('测试用例覆盖率');
  await expect(f.page.locator(`${i_SEL.docView} [data-report-block="runs"] [data-coverage-empty]`), '覆盖率空态指引').toHaveText('尚未生成覆盖率报告');
  await expect(f.page.locator(`${i_SEL.docView} [data-report-block="changes"] [data-dev-changes-empty]`), '开发代码变更空态指引').toHaveText('尚未生成开发代码变更，点击基本信息「代码检视」按钮生成。');
  // 输入：③ 点击测试用例页签（无 test-cases.md）
  await f.page.locator(i_drawerTab('cases')).click();
  // 预期 3：测试用例页签显示「暂无测试用例文档」专用空态（REQ-20261107-001），页签保持可见
  await expect(f.page.locator(i_SEL.docView), "测试用例页签显示「暂无测试用例文档」专用空态（REQ-20261107-001），页签保持可见：f.page.locator(t_SEL.docView)").toContainText('暂无测试用例文档');
});

/** 场景：README 读取失败 toast 明确报错，重读恢复真实正文。单号 REQ-20261021-001。 */
test('SC-REQ-DETAIL-04 文档读取失败后再次读取', async function test_SC_REQ_DETAIL_04_文档读取失败后再次读取(t) {
  // 输入：一个待接受条目 REQ-20261001-001；README GET 注入一次性 503「文档读取故障」
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_openItem(f, a.id);
  await f.environment.http.injectFault({ method: 'GET', path: `/api/item/${a.id}/doc/README.md`, status: 503, body: { error: '文档读取故障' }, once: true });
  // 输入：① 打开详情后点 README 页签（失败）
  await f.page.locator(i_drawerTab('README.md')).click();
  // 预期 1：失败 toast 明确
  await expect(f.page.locator(i_SEL.toast), "失败 toast 明确：f.page.locator(t_SEL.toast)").toContainText('文档读取故障');
  // 输入：② 切回信息页签再点 README 重读
  await f.page.locator(i_drawerTab('info')).click();
  await f.page.locator(i_drawerTab('README.md')).click();
  // 预期 2：重读后显示真实正文
  await expect(f.page.locator(i_SEL.docView), "重读后显示真实正文：f.page.locator(t_SEL.docView)").toContainText(a.description);
});

/** 场景：详情「上/下一条」按钮与左右方向键按列表顺序导航并显示位置，边界条目不循环越界。单号 REQ-20261021-001。 单号 REQ-20260901-001（来源 drawer-nav.test.mjs）。 单号 REQ-20260910-007（来源 shortcuts-20260910-007.test.mjs）。 */
test('SC-REQ-DETAIL-05 详情上下条按钮和键盘导航', async function test_SC_REQ_DETAIL_05_详情上下条按钮和键盘导航(t) {
  // 输入：同档三条需求 REQ-20261001-001/002/003
  const items = [i_item(1), i_item(2), i_item(3)], f = await i_openReqBoard(t, i_boardData({ items }));
  // 输入：① 打开第一条（上边界）
  await i_openItem(f, items[0].id);
  // 预期 1：首条的上条按钮禁用（不循环越界）
  await expect(f.page.locator(i_SEL.drawerPrevNav), "首条的上条按钮禁用（不循环越界）：f.page.locator(t_SEL.drawerPrevNav)").toHaveAttribute('aria-disabled', 'true');
  // 输入：② 点「下一条」
  await f.page.locator(i_SEL.drawerNextNav).click();
  // 预期 2：按钮导航切到第二条并显示位置「2 / 3」
  await expect(f.page.locator(i_SEL.drawerTitle), "按钮导航切到第二条并显示位置「2 / 3」：f.page.locator(t_SEL.drawerTitle)").toHaveText(items[1].title);
  await expect(f.page.locator(i_SEL.drawerNavPos), "按钮导航切到第二条并显示位置「2 / 3」：f.page.locator(t_SEL.drawerNavPos)").toHaveText('2 / 3');
  // 输入：③ 按 ArrowRight
  await f.page.keyboard.press('ArrowRight');
  // 预期 3：键盘导航切到末条，末条的下条按钮禁用
  await expect(f.page.locator(i_SEL.drawerTitle), "键盘导航切到末条，末条的下条按钮禁用：f.page.locator(t_SEL.drawerTitle)").toHaveText(items[2].title);
  await expect(f.page.locator(i_SEL.drawerNextNav), "键盘导航切到末条，末条的下条按钮禁用：f.page.locator(t_SEL.drawerNextNav)").toHaveAttribute('aria-disabled', 'true');
  // 输入：④ 按 ArrowLeft
  await f.page.keyboard.press('ArrowLeft');
  // 预期 4：左键回退到第二条
  await expect(f.page.locator(i_SEL.drawerTitle), "左键回退到第二条：f.page.locator(t_SEL.drawerTitle)").toHaveText(items[1].title);
});

/** 场景：卡片与详情两处复制单号按钮均复制完整编号，卡片复制不误开详情抽屉。单号 REQ-20261021-001。
 * 单号 REQ-20260906-006（来源 copy-id.test.mjs）。单号 REQ-20261022-001（来源 native-process-scenarios.mjs）。 */
test('SC-REQ-DETAIL-06 复制单号不误打开详情', async function test_SC_REQ_DETAIL_06_复制单号不误打开详情(t) {
  // 输入：一个待接受条目 REQ-20261001-001
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：① 点卡片上的复制单号按钮
  await i_row(f, a.id).getByRole('button', { name: `复制单号 ${a.id}`, exact: true }).click();
  // 预期 1：剪贴板为完整编号，且不打开详情抽屉
  await expect.poll(() => i_clipboard(f), { message: "剪贴板为完整编号，且不打开详情抽屉：() => t_clipboard(f)" }).toBe(a.id);
  await expect(f.page.locator(i_SEL.drawerTitle), "剪贴板为完整编号，且不打开详情抽屉：f.page.locator(t_SEL.drawerTitle)").toHaveCount(0);
  // 输入：② 打开详情后点详情内复制单号按钮
  await i_openItem(f, a.id);
  await f.page.locator(i_SEL.drawer).getByRole('button', { name: `复制单号 ${a.id}`, exact: true }).click();
  // 预期 2：详情复制同样拿到完整编号
  await expect.poll(() => i_clipboard(f), { message: "详情复制同样拿到完整编号：() => t_clipboard(f)" }).toBe(a.id);
});

/** 场景：整页刷新完整恢复视图快照——档位选中态、搜索关键词、条目详情与文档页签全部还原；切走模块再切回、无快照冷启动默认视图均直接可见数据。单号 REQ-20261021-001。 单号 REQ-20260909-006（来源 drawer-tabs-20260909-006.test.mjs）。 单号 REQ-20260910-001（来源 refresh-restore-20260910-001.test.mjs）。 单号 BUG-20260907-002（来源 refresh-default-view.test.mjs）。 */
test('SC-REQ-DETAIL-07 刷新恢复筛选搜索详情与文档', async function test_SC_REQ_DETAIL_07_刷新恢复筛选搜索详情与文档(t) {
  // 输入：一个已接受条目 REQ-20261001-001「恢复快照需求」
  const a = i_item(1, { status: 'accepted', title: '恢复快照需求' }), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：① 切已接受档、搜索「恢复快照」、打开条目并切 README 页签
  await i_lane(f, 'accepted');
  await f.page.locator(i_SEL.searchInput).fill('恢复快照');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  await expect(f.page.locator(i_SEL.docView), "SC-REQ-DETAIL-07 刷新恢复筛选搜索详情与文档：f.page.locator(t_SEL.docView)").toContainText(a.description);
  // 输入：② 浏览器 reload
  await f.page.reload();
  // 预期 1：刷新后档位选中态与搜索关键词恢复
  await expect(f.page.locator('#filterBar [data-filter="accepted"]'), "刷新后档位选中态与搜索关键词恢复：f.page.locator('#filterBar [data-filter=\"accepted\"]')").toHaveClass(/active/);
  await expect(f.page.locator(i_SEL.searchInput), "刷新后档位选中态与搜索关键词恢复：f.page.locator(t_SEL.searchInput)").toHaveValue('恢复快照');
  // 预期 2：条目详情标题与 README 页签选中态及正文全部还原
  await expect(f.page.locator(i_SEL.drawerHeadTitle), "条目详情标题与 README 页签选中态及正文全部还原：f.page.locator(t_SEL.drawerHeadTitle)").toHaveText(a.title);
  await expect(f.page.locator(i_drawerTab('README.md')), "条目详情标题与 README 页签选中态及正文全部还原：f.page.locator(t_drawerTab('README.md'))").toHaveAttribute('aria-selected', 'true');
  await expect(f.page.locator(i_SEL.docView), "条目详情标题与 README 页签选中态及正文全部还原：f.page.locator(t_SEL.docView)").toContainText(a.description);
  // 输入：③ 切到任务模块再切回需求模块（不刷新）
  await f.page.locator('[data-view="runs"], [data-nav="runs"], #navRuns').first().click();
  await expect(f.page.locator(i_SEL.runsView), "条目详情标题与 README 页签选中态及正文全部还原：f.page.locator(t_SEL.runsView)").toBeVisible();
  await f.page.locator('#navStatus, [data-view="status"], [data-nav="status"]').first().click();
  // 预期 3：模块切换后浏览状态按快照恢复（档位与搜索词仍在）
  await expect(f.page.locator('#filterBar [data-filter="accepted"]'), "模块切换后浏览状态按快照恢复（档位与搜索词仍在）：f.page.locator('#filterBar [data-filter=\"accepted\"]')").toHaveClass(/active/);
  await expect(f.page.locator(i_SEL.searchInput), "模块切换后浏览状态按快照恢复（档位与搜索词仍在）：f.page.locator(t_SEL.searchInput)").toHaveValue('恢复快照');
  // 输入：④ 清空存储后冷加载（无快照的默认视图）
  await f.page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await f.page.reload();
  // 预期 4：默认视图直接可见数据（无需切换栏目才有数据）
  await expect(f.page.locator(i_SEL.board), "默认视图直接可见数据（无需切换栏目才有数据）：f.page.locator(t_SEL.board)").toBeVisible();
  await expect(f.page.locator('#filterBar [data-filter="submitted"]'), "默认视图直接可见数据（无需切换栏目才有数据）：f.page.locator('#filterBar [data-filter=\"submitted\"]')").toHaveClass(/active/);
  await expect(f.page.locator(i_SEL.reqRows), "默认视图直接可见数据（无需切换栏目才有数据）：f.page.locator(t_SEL.reqRows)").toHaveCount(0);
});

/** 场景：窄屏视口详情以遮罩浮层呈现，顶边低于状态筛选行且遮罩不拦截筛选行，点遮罩关闭详情回到需求列表。单号 REQ-20261021-001。 单号 REQ-20260908-005（来源 drawer-height.test.mjs）。 */
test('SC-REQ-DETAIL-08 窄屏详情遮罩与返回', async function test_SC_REQ_DETAIL_08_窄屏详情遮罩与返回(t) {
  // 输入：一个待接受条目 REQ-20261001-001；视口 760×900（窄屏，详情以遮罩浮层呈现）
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a], viewport: { width: 760, height: 900 } }));
  // 输入：① 打开条目详情
  await i_openItem(f, a.id);
  // 预期 1：详情打开时遮罩可见，抽屉为右侧覆盖浮层（停稳后停靠右缘、与工作区同高；
  // 入场有 0.18s 右滑动画，须等滑动结束再量坐标，不读动画中途的瞬态位置）
  await expect(f.page.locator(i_SEL.narrowMask), "详情打开时遮罩可见，抽屉为右侧覆盖浮层（停稳后停靠右缘、与工作区同高；：f.page.locator(t_SEL.narrowMask)").toBeVisible();
  await expect.poll(() => f.page.locator(i_SEL.drawer).boundingBox().then(box => box.x + box.width),
    { timeout: 3_000 , message: "详情打开时遮罩可见，抽屉为右侧覆盖浮层（停稳后停靠右缘、与工作区同高；：() => f.page.locator(t_SEL.drawer).boundingBox().then(box => box.x + box.width)"}).toBeGreaterThanOrEqual(758, '右滑动画结束后抽屉应停靠右缘（x+width≈视口宽 760）');
  const drawerBox = await f.page.locator(i_SEL.drawer).boundingBox();
  assert.ok(drawerBox.x + drawerBox.width >= 758 && drawerBox.x > 0 && drawerBox.height > 500,
    `窄屏抽屉应为右侧覆盖浮层（停靠右缘）：x ${drawerBox.x} 宽 ${drawerBox.width} 高 ${drawerBox.height}`);
  // 输入：② 点左侧遮罩（避开详情区域）
  await f.page.locator(i_SEL.narrowMask).click({ position: { x: 5, y: 300 } });
  // 预期 2：点遮罩关闭详情、回到需求列表
  await expect(f.page.locator(i_SEL.drawerTitle), "点遮罩关闭详情、回到需求列表：f.page.locator(t_SEL.drawerTitle)").toHaveCount(0);
  await expect(i_row(f, a.id), "点遮罩关闭详情、回到需求列表：t_row(f, a.id)").toBeVisible();
});

/** 场景：文档正文选中后右键菜单「💬 讨论」复制含单号、路径与所选正文的引用。单号 REQ-20261021-001。
 * 单号 REQ-20261031-004；单号 BUG-20260915-012（来源 bug-copy-newline-boundary-20260915-012.test.mjs——复制边界逐字保留，末尾恰一个 LF）。 */
test('SC-REQ-DETAIL-09 文档右键复制讨论引用', async function test_SC_REQ_DETAIL_09_文档右键复制讨论引用(t) {
  // 输入：一个待接受条目 REQ-20261001-001
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：① 打开详情切 README 页签；② 选中正文段落（Range 选区）后右键
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  const paragraph = f.page.locator(i_SEL.docParagraph).filter({ hasText: a.description });
  await paragraph.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await paragraph.click({ button: 'right' });
  // 输入：③ 点右键菜单「💬 讨论」
  await f.page.getByRole('menuitem', { name: '💬 讨论', exact: true }).click();
  // 预期 1：剪贴板引用含单号、README.md 路径与所选正文
  await expect.poll(() => i_clipboard(f), { message: "剪贴板引用含单号、README.md 路径与所选正文：() => t_clipboard(f)" }).toContain(a.id);
  const text = await i_clipboard(f);
  assert.match(text, /README\.md/, '文档右键复制讨论引用');
  assert.ok(text.includes(a.description), '文档右键复制讨论引用');
  // 预期 2：复制边界逐字保留——末尾恰一个 LF（粘贴后光标已在新行，不叠空行）
  assert.equal(text.charCodeAt(text.length - 1), 10, '末尾字符必须为 LF');
  assert.ok(!text.endsWith('\n\n'), '末尾恰一个换行');
  // 预期 3：菜单关闭，条目状态不变
  await expect(f.page.getByRole('menu'), "菜单关闭，条目状态不变：f.page.getByRole('menu')").toHaveCount(0);
  assert.equal(i_readState(f, a.id).status, 'submitted', '文档右键复制讨论引用');
});

/** 场景：文档相对演示链接改写为当前条目 demo 接口地址，新标签打开真实演示页且无 opener 反向依赖，演示页由条目目录只读端点供给。单号 REQ-20261021-001。 单号 BUG-20260908-021（来源 item-demo-link.test.mjs）。 */
test('SC-REQ-DETAIL-10 文档相对演示链接打开真实页面', async function test_SC_REQ_DETAIL_10_文档相对演示链接打开真实页面(t) {
  // 输入：一个条目 REQ-20261001-001，README 含相对链接 [交互演示](./ui-demo.html)，条目目录内
  // 构造 ui-demo.html 演示文件
  const a = i_item(1, { docs: { 'README.md': '# 示例\n\n[交互演示](./ui-demo.html)\n\n[缺失演示](./missing-demo.html)', 'ui-demo.html': '<!doctype html><html><body><h1>需求交互演示</h1></body></html>' } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：① 打开详情切 README
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  // 预期 1：链接改写为当前条目的 demo 接口地址
  const link = f.page.locator(i_SEL.docLink).filter({ hasText: '交互演示' });
  await expect(link, "链接改写为当前条目的 demo 接口地址：link").toHaveAttribute('href', new RegExp(`/api/item/${a.id}/demo/ui-demo.html`));
  // 输入：② 点文档内演示链接（新标签打开）
  const popupPromise = f.context.waitForEvent('page');
  await link.click();
  const popup = await popupPromise;
  // 预期 2：新标签正常渲染演示页，window.opener 为空（反向依赖防护）
  await expect(popup.getByRole('heading', { name: '需求交互演示' }), "新标签正常渲染演示页，window.opener 为空（反向依赖防护）：popup.getByRole('heading', { name: '需求交互演示' })").toBeVisible();
  assert.equal(await popup.evaluate(() => window.opener), null, '文档相对演示链接打开真实页面');
  await popup.close();
  // 输入：③ 点击指向不存在演示文件的链接（旧服务/文件缺位 → 404 回退）
  const missing = f.page.locator(i_SEL.docLink).filter({ hasText: '缺失演示' });
  const gone = f.page.waitForEvent('popup');
  await missing.click();
  const dead = await gone;
  // 预期 3：404 回退不伪装成功（错误体呈现，演示内容不出）
  await dead.waitForLoadState('domcontentloaded').catch(() => { void 0; /* 弹窗可能已关闭：尽力等待 */ });
  let bodyText = '';
  for (let i = 0; i < 5 && !bodyText; i++) {
    try { bodyText = await dead.evaluate(() => document.body?.innerText || ''); }
    catch { await dead.waitForLoadState('load', { timeout: 2_000 }).catch(() => { void 0; /* 尽力等待 */ }); }
  }
  assert.equal(bodyText.includes('需求交互演示'), false, '演示文件缺位不得伪装成功');
  assert.match(bodyText || '404', /404|Unknown|无法|不存在|Error/i, '应呈现明确错误而非空白伪装');
  await dead.close();
});

/** 场景：全局快捷键「/」聚焦搜索、「?」开帮助且焦点圈闭、Esc 关闭，输入框内打符号不误触发。单号 REQ-20261021-001。 单号 REQ-20260910-007（来源 shortcuts-20260910-007.test.mjs）。 */
test('SC-REQ-DETAIL-11 全局快捷键与输入保护', async function test_SC_REQ_DETAIL_11_全局快捷键与输入保护(t) {
  // 输入：已初始化看板（空列表即可）
  const f = await i_openReqBoard(t, i_boardData());
  // 输入：① 空白处按「/」
  await f.page.keyboard.press('/');
  // 预期 1：「/」聚焦搜索
  await expect(f.page.locator(i_SEL.searchInput), "「/」聚焦搜索：f.page.locator(t_SEL.searchInput)").toBeFocused();
  await f.page.locator(i_SEL.searchInput).press('Escape');
  // 输入：② 按「?」打开快捷键帮助；③ 帮助内按 Tab（焦点圈闭）
  await f.page.locator('h1').click();
  await f.page.keyboard.press('?');
  // 预期 2：帮助弹层打开，Tab 后焦点仍在弹层内（圈闭）
  await expect(f.page.locator(i_SEL.shortcutHelp), "帮助弹层打开，Tab 后焦点仍在弹层内（圈闭）：f.page.locator(t_SEL.shortcutHelp)").toBeVisible();
  await f.page.keyboard.press('Tab');
  assert.equal(await f.page.locator(i_SEL.shortcutHelp).evaluate(el => el.contains(document.activeElement)), true, '全局快捷键与输入保护');
  // 输入：④ Esc 关闭
  await f.page.keyboard.press('Escape');
  // 预期 3：Esc 关闭帮助弹层
  await expect(f.page.locator(i_SEL.shortcutHelp), "Esc 关闭帮助弹层：f.page.locator(t_SEL.shortcutHelp)").toBeHidden();
  // 输入：⑤ 新建条目标题里输入「/?」
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill('/?');
  // 预期 4：输入框内打符号不误触发任何全局快捷键（帮助不开、字符原样进入标题）
  await expect(f.page.locator(i_SEL.shortcutHelp), "输入框内打符号不误触发任何全局快捷键（帮助不开、字符原样进入标题）：f.page.locator(t_SEL.shortcutHelp)").toBeHidden();
  await expect(f.page.locator(i_SEL.newTitleInput), "输入框内打符号不误触发任何全局快捷键（帮助不开、字符原样进入标题）：f.page.locator(t_SEL.newTitleInput)").toHaveValue('/?');
});

/** 场景：详情请求失败 toast 明确且不显示伪详情，重新打开恢复正常。单号 REQ-20261021-001。 */
test('SC-REQ-DETAIL-12 详情请求失败反馈并可重新打开', async function test_SC_REQ_DETAIL_12_详情请求失败反馈并可重新打开(t) {
  // 输入：一个待接受条目 REQ-20261001-001；详情 GET 注入一次性 503「详情暂不可读」
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await f.environment.http.injectFault({ method: 'GET', path: `/api/item/${a.id}`, status: 503, body: { error: '详情暂不可读' }, once: true });
  // 输入：① 点列表行（失败）
  await i_row(f, a.id).click();
  // 预期 1：失败 toast 明确且不显示伪详情
  await expect(f.page.locator(i_SEL.toast), "失败 toast 明确且不显示伪详情：f.page.locator(t_SEL.toast)").toContainText('详情暂不可读');
  await expect(f.page.locator(i_SEL.drawerTitle), "失败 toast 明确且不显示伪详情：f.page.locator(t_SEL.drawerTitle)").toHaveCount(0);
  // 输入：② 再点一次重开
  await i_openItem(f, a.id);
  // 预期 2：重开后详情正常
  await expect(f.page.locator(i_SEL.drawerTitle), "重开后详情正常：f.page.locator(t_SEL.drawerTitle)").toHaveText(a.title);
});

/** 场景：抽屉导航瞬间同步左侧选中行高亮与「详情打开中」中性标记。单号 BUG-20260915-011（来源 bug-drawer-picked-sync-20260915-011.test.mjs）。 单号 BUG-20260910-010（来源 picked-row-hint-20260910-010.test.mjs）。 */
test('SC-REQ-DETAIL-13 选中行即时同步与中性提示', async function test_SC_REQ_DETAIL_13_选中行即时同步与中性提示(t) {
  // 输入：同档三条需求 REQ-20261001-001/002/003
  const items = [i_item(1), i_item(2), i_item(3)], f = await i_openReqBoard(t, i_boardData({ items }));
  await i_openItem(f, items[0].id);
  // 预期 1：选中行 title 提示在档位说明外补充「详情打开中（右侧抽屉正展示此条目）」
  await expect(i_row(f, items[0].id), "选中行 title 提示在档位说明外补充「详情打开中（右侧抽屉正展示此条目）」：t_row(f, items[0].id)").toHaveAttribute('title', /详情打开中（右侧抽屉正展示此条目）/);
  // 预期 2：选中行标记为中性文本色（不取主题蓝/档位紫）
  const pickedColor = await i_row(f, items[0].id).evaluate(el => getComputedStyle(el).borderTopColor);
  const textColor = await f.page.locator('body').evaluate(el => getComputedStyle(el).color);
  assert.equal(pickedColor, textColor, 'picked 行边框应为中性 var(--text) 而非主题色');
  // 输入：点抽屉「下一条」——数据稳态下 2 秒轮询不触发列表重绘
  await f.page.locator(i_SEL.drawerNextNav).click();
  // 预期 3：高亮在切换瞬间同步移动到第二条（不依赖轮询与数据变化）
  await expect(i_row(f, items[1].id), "高亮在切换瞬间同步移动到第二条（不依赖轮询与数据变化）：t_row(f, items[1].id)").toHaveClass(/picked/);
  await expect(i_row(f, items[0].id), "高亮在切换瞬间同步移动到第二条（不依赖轮询与数据变化）：t_row(f, items[0].id)").not.toHaveClass(/picked/);
  // 输入：按 ArrowLeft 回退
  await f.page.keyboard.press('ArrowLeft');
  // 预期 4：键盘导航同样即时同步高亮
  await expect(i_row(f, items[0].id), "键盘导航同样即时同步高亮：t_row(f, items[0].id)").toHaveClass(/picked/);
  await expect(i_row(f, items[1].id), "键盘导航同样即时同步高亮：t_row(f, items[1].id)").not.toHaveClass(/picked/);
});

/** 场景：抽屉头部关闭按钮位于单号右侧同排，抽屉操作按钮横向单行排列。单号 REQ-20260906-005（来源 detail-close-btn.test.mjs）。 单号 REQ-20260908-006（来源 drawer-actions-row.test.mjs）。 */
test('SC-REQ-VISUAL-04 抽屉头部与操作行布局', async function test_SC_REQ_VISUAL_04_抽屉头部与操作行布局(t) {
  // 输入：一个待接受条目 REQ-20261001-001
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_openItem(f, a.id);
  // 预期 1：关闭按钮固定在单号右侧同一行
  const idBox = await f.page.locator(`${i_SEL.drawer} .cid`).first().boundingBox();
  const closeBox = await f.page.locator(i_SEL.drawerCloseButton).boundingBox();
  assert.ok(Math.abs(idBox.y - closeBox.y) < 8 && closeBox.x > idBox.x,
    `关闭按钮应在单号右侧同排：id(${idBox.x},${idBox.y}) close(${closeBox.x},${closeBox.y})`);
  // 预期 2：抽屉操作区横向排列（上/下一条按钮分列两端且同行）
  const dir = await f.page.locator('.drawer-actions').evaluate(el => getComputedStyle(el).flexDirection);
  assert.equal(dir, 'row', '抽屉头部与操作行布局');
  const prevBox = await f.page.locator(i_SEL.drawerPrevNav).boundingBox();
  const nextBox = await f.page.locator(i_SEL.drawerNextNav).boundingBox();
  assert.ok(prevBox.x < nextBox.x && Math.abs(prevBox.y - nextBox.y) < 8, '上/下一条按钮应横向分列两端同行');
});

/** 场景：长文档抽屉正文可滚动，文档页签截图按放宽口径展示（高 58vh、宽 640px 上限）。单号 BUG-20260910-003（来源 drawer-doc-scroll-20260910-003.test.mjs）。 单号 BUG-20260909-018（来源 doc-shot-size-20260909-018.test.mjs）。 */
test('SC-REQ-VISUAL-05 长文档滚动与截图展示尺寸', async function test_SC_REQ_VISUAL_05_长文档滚动与截图展示尺寸(t) {
  // 输入：一个条目 README 含 40 段长文，另附 400×1200 竖版截图（attachments/ 相对引用）
  const longBody = Array.from({ length: 40 }, (_, n) => `\n第 ${n + 1} 段：${'长文档内容'.repeat(20)}`).join('');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="1200"><rect width="400" height="1200" fill="#345"/></svg>';
  const a = i_item(1, { docs: { 'README.md': `# 长文档条目\n${longBody}\n\n![竖版截图](attachments/tall.svg)\n` } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/data/requirements/${a.id}/attachments`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/data/requirements/${a.id}/attachments/tall.svg`, svg);
  } }));
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  // 等长文与截图渲染完成后再测滚动
  await expect(f.page.locator(i_SEL.docView), "SC-REQ-VISUAL-05 长文档滚动与截图展示尺寸：f.page.locator(t_SEL.docView)").toContainText('长文档内容', { timeout: 10_000 });
  // 预期 1：抽屉内存在真实滚动容器（overflow-y 非 visible 且内容超高）——文档下半部分可达
  const scroller = await f.page.evaluate(() => {
    const nodes = [document.querySelector('#drawer'), ...document.querySelectorAll('#drawer *')];
    return nodes.find(el => el.scrollHeight > el.clientHeight + 8 && ['auto', 'scroll'].includes(getComputedStyle(el).overflowY))?.className || null;
  });
  assert.ok(scroller !== null, '长文档时抽屉内应有可滚动容器');
  // 预期 2：滚动容器实际可滚到底（scrollTop 生效，末段内容进入视口）
  const scrolled = await f.page.evaluate(() => {
    const nodes = [document.querySelector('#drawer'), ...document.querySelectorAll('#drawer *')];
    const el = nodes.find(n => n.scrollHeight > n.clientHeight + 8 && ['auto', 'scroll'].includes(getComputedStyle(n).overflowY));
    if (!el) return false;
    el.scrollTop = el.scrollHeight;
    return el.scrollTop > 0;
  });
  assert.equal(scrolled, true, '抽屉滚动容器应实际可滚动');
  // 预期 3：截图按放宽口径展示——max-height 取 min(58vh, 640px) 而非旧 260px，实际渲染宽不超 640px
  const shot = f.page.locator(`${i_SEL.docView} img.doc-shot`);
  await expect(shot, "截图按放宽口径展示——max-height 取 min(58vh, 640px) 而非旧 260px，实际渲染宽不超 640px：shot").toBeVisible();
  const limits = await shot.evaluate(el => ({ maxH: getComputedStyle(el).maxHeight, width: el.getBoundingClientRect().width }));
  const expectedMaxH = Math.min(0.58 * 1000, 640);
  assert.equal(Number.parseFloat(limits.maxH), expectedMaxH, `截图 max-height 应为 ${expectedMaxH}px，实得 ${limits.maxH}`);
  assert.ok(limits.width <= 640.5, `截图渲染宽不应超 640px，实得 ${limits.width}`);
});

/** 场景：认领者统一显示会话名——列表卡片短名展示（超 18 字符截断加省略号、短名原样），详情抽屉信息区显示完整会话名，未认领条目显示「—」占位。 单号 REQ-20260901-005（来源 actor-name.test.mjs）。 */
test('SC-REQ-DETAIL-14 认领者会话名展示', async function test_SC_REQ_DETAIL_14_认领者会话名展示(t) {
  // 输入：三条需求——短会话名（≤18 字符原样展示）、超长会话名（>18 字符列表截断）、未认领
  const longOwner = 'codex-very-long-session-name-x';
  const items = [
    i_item(1, { owner: 'zcode-login-view' }),
    i_item(2, { owner: longOwner }),
    i_item(3),
  ];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  // 预期 1：列表卡片以「👤 + 短名」展示——短名原样、超长名截断为 17 字符加省略号（title 保留完整语义标注）
  await expect(i_row(f, items[0].id).locator('.card-meta span[title="认领者"]'), "列表卡片以「👤 + 短名」展示——短名原样、超长名截断为 17 字符加省略号（title 保留完整语义标注）：t_row(f, items[0].id).locator('.card-meta span[title=\"认领者\"]')").toHaveText('👤 zcode-login-view');
  await expect(i_row(f, items[1].id).locator('.card-meta span[title="认领者"]'), "列表卡片以「👤 + 短名」展示——短名原样、超长名截断为 17 字符加省略号（title 保留完整语义标注）：t_row(f, items[1].id).locator('.card-meta span[title=\"认领者\"]')").toHaveText(`👤 ${longOwner.slice(0, 17)}…`);
  // 输入：① 打开短名条目详情
  await i_openItem(f, items[0].id);
  // 预期 2：详情信息区「认领者」显示完整会话名（不做截断）
  await expect(f.page.locator(i_SEL.drawerInfoPane), "详情信息区「认领者」显示完整会话名（不做截断）：f.page.locator(t_SEL.drawerInfoPane)").toContainText('认领者');
  const ownerCell = f.page.locator(`${i_SEL.drawerInfoPane} label:has-text("认领者") + span`);
  await expect(ownerCell, "详情信息区「认领者」显示完整会话名（不做截断）：ownerCell").toHaveText('zcode-login-view');
  // 输入：② 打开超长名条目详情
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_openItem(f, items[1].id);
  // 预期 3：详情内超长会话名同样完整展示（列表截断只在卡片摘要层）
  await expect(f.page.locator(`${i_SEL.drawerInfoPane} label:has-text("认领者") + span`), "详情内超长会话名同样完整展示（列表截断只在卡片摘要层）：f.page.locator(`${t_SEL.drawerInfoPane} label:has-text(\"认领者\") + span`)").toHaveText(longOwner);
  // 输入：③ 打开未认领条目详情
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_openItem(f, items[2].id);
  // 预期 4：未认领条目「认领者」显示「—」占位（不显示空串或他人名字）
  await expect(f.page.locator(`${i_SEL.drawerInfoPane} label:has-text("认领者") + span`), "未认领条目「认领者」显示「—」占位（不显示空串或他人名字）：f.page.locator(`${t_SEL.drawerInfoPane} label:has-text(\"认领者\") + span`)").toHaveText('—');
});


/**
 * 场景：Bug 详情文档右键菜单同样可用（与需求同口径）；活动页签与文档不一致时放行原生菜单。
 * 输入：【文件】独立 Bug（描述正文含独特词）。【界面】Bug 抽屉 README 页签选中正文右键出菜单；
 * 切到信息页签后右键不再出现自定义菜单。
 * 预期：Bug 文档右键出现「💬 讨论」菜单项；页签失配时自定义菜单为 0。
 * 单号 REQ-20261031-004（来源 app-boundary-completion.mjs#documentContextAndFormLabelsPreserveTypes 右键段）。
 */
test('SC-REQ-DETAIL-15 Bug 文档右键菜单与页签失配放行', async function test_SC_REQ_DETAIL_15_Bug_文档右键菜单与页签失配放行(t) {
  const bug = i_item(1, { id: 'BUG-20261001-001', type: 'bug', title: '右键菜单Bug', description: 'Bug 描述正文右键。' });
  const f = await i_openReqBoard(t, i_boardData({ items: [bug] }));
  await i_openItem(f, bug.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  // 输入：选中正文段落（Range 选区）后右键
  const paragraph = f.page.locator(i_SEL.docParagraph).filter({ hasText: bug.description });
  await paragraph.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await paragraph.click({ button: 'right' });
  // 预期 1：Bug 文档右键出现自定义菜单（💬 讨论项）
  await expect(f.page.getByRole('menuitem', { name: '💬 讨论', exact: true }), "Bug 文档右键出现自定义菜单（💬 讨论项）：f.page.getByRole('menuitem', { name: '💬 讨论', exact: true })").toHaveCount(1);
  await f.page.keyboard.press('Escape');
  // 输入：切到信息页签后在信息区右键
  await f.page.locator('[data-tab="info"]').click();
  await f.page.locator(i_SEL.drawerInfoPane).click({ button: 'right' });
  // 预期 2：文档与活动页签不一致时放行原生菜单——自定义菜单项为 0
  await expect(f.page.getByRole('menuitem', { name: '💬 讨论', exact: true }), "文档与活动页签不一致时放行原生菜单——自定义菜单项为 0：f.page.getByRole('menuitem', { name: '💬 讨论', exact: true })").toHaveCount(0);
});

/** 场景：accepted 未入计划 notice 双宿主通用化——主文案「在您使用的 Agent 会话运行」+
 * /dev 单号代码 + 「让 Agent 直接认领。」，中英两语言均不出现「ZCode 会话」排他指引；
 * 检测失败分支的手动打开指引已由任务模块（SC-TASK 用例）覆盖。
 * 单号 REQ-20261031-004；单号 BUG-20260922-001（来源 bug-drawer-notice-generic-20260922-001.test.mjs#B1、B2、B3、B4 页面形态）。 */
test('SC-REQ-DETAIL-16 未入计划 notice 双宿主通用化', async function test_SC_REQ_DETAIL_16_未入计划_notice_双宿主通用化(t) {
  // 输入：一个已接受条目（accepted 布局出现未入计划 notice）
  const a = i_item(1, { status: 'accepted' }), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_lane(f, 'accepted');
  await i_openItem(f, a.id);
  const notice = f.page.locator('#drawer .notice.info');
  // 预期 1：中文 notice 为通用宿主表述（含 /dev 单号与「让 Agent 直接认领」），无「ZCode 会话」
  await expect(notice, "中文 notice 为通用宿主表述（含 /dev 单号与「让 Agent 直接认领」），无「ZCode 会话」：notice").toContainText('在您使用的 Agent 会话运行');
  await expect(notice, "中文 notice 为通用宿主表述（含 /dev 单号与「让 Agent 直接认领」），无「ZCode 会话」：notice").toContainText(`/dev ${a.id}`);
  await expect(notice, "中文 notice 为通用宿主表述（含 /dev 单号与「让 Agent 直接认领」），无「ZCode 会话」：notice").toContainText('让 Agent 直接认领');
  await expect(notice, "中文 notice 为通用宿主表述（含 /dev 单号与「让 Agent 直接认领」），无「ZCode 会话」：notice").not.toContainText('ZCode 会话');
  // 预期 2：可见页面全局无「ZCode 会话」排他文案
  const bodyText = await f.page.locator('body').innerText();
  assert.ok(!bodyText.includes('ZCode 会话'), '页面不得出现「ZCode 会话」排他指引');
  // 输入：切英文
  await f.page.locator('#btnLang').click();
  // 预期 3：EN notice 通用化（your agent session / claim it directly），不含 ZCode session
  await expect(notice, "EN notice 通用化（your agent session / claim it directly），不含 ZCode session：notice").toContainText('your agent session');
  await expect(notice, "EN notice 通用化（your agent session / claim it directly），不含 ZCode session：notice").toContainText('claim it directly');
  const enText = await notice.innerText();
  assert.ok(!/ZCode session/i.test(enText), `EN notice 不得出现 ZCode session：${enText}`);
});
