// 界面语言切换（site 模块）浏览器功能用例：真实页面真实渲染，顶栏 #btnLang 中英切换，
// 环境边界使用 litenvi-node（lite 链）。覆盖面：静态界面翻译与往返、动态渲染跟译与动态
// 插值回填（已选 N 项）、属性翻译（placeholder / title）与用户内容降级不译、语言记忆刷新
// 保持。用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」
// 逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_boardData, i_item } from '../../lib/lite-board.mjs';
import { i_openBatchMenu, i_row, i_SEL } from '../../lib/req-selectors.mjs';

/** 场景：顶栏语言切换往返——EN 态静态界面被译（页签「需求」→Requirements、「＋ 新建」→
 * + New、筛选档「待接受」→Pending），html lang 属性与按钮态同步；切回 zh 全部还原。
 * 输入：【界面】初始中文打开，点 #btnLang 切英文再切回。
 * 预期：英文态页签 / 新建按钮 / 筛选档被译、html lang=en、按钮 title 同步；切回中文全部还原。
 * 单号：REQ-20260911-005（来源 i18n-runtime.test.mjs；i18n-wiring.test.mjs）。 */
test('SC-SITE-I18N-01 顶栏切换往返', async function test_SC_SITE_I18N_01_顶栏切换往返(t) {
  // 输入：一个待接受条目，初始中文打开
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  // 预期 1：初始中文——#btnLang 显示 EN、title 指向英文、html lang=zh-CN
  await expect(f.page.locator('#btnLang'), "初始中文——#btnLang 显示 EN、title 指向英文、html lang=zh-CN：f.page.locator('#btnLang')").toHaveText('EN');
  assert.equal(await f.page.locator('#btnLang').getAttribute('title'), 'Switch to English · 当前：中文',
    '中文态按钮 title 应指向英文');
  assert.equal(await f.page.evaluate(() => document.documentElement.getAttribute('lang')), 'zh-CN',
    '初始 html lang 应为 zh-CN');
  await expect(f.page.locator('#filterBar .filter-chip').first(), '切换前需求筛选档应显示待接受及条目计数').toHaveText('待接受 1');
  // 输入：点击 #btnLang 切英文
  await f.page.locator('#btnLang').click();
  // 预期 2：静态界面被译——页签、新建按钮、筛选档；html lang=en、按钮变「中」
  await expect(f.page.locator('.module-nav .view-tab').first(), "静态界面被译——页签、新建按钮、筛选档；html lang=en、按钮变「中」：f.page.locator('.module-nav .view-tab').first()").toHaveText('Requirements');
  await expect(f.page.locator(i_SEL.newButton), "静态界面被译——页签、新建按钮、筛选档；html lang=en、按钮变「中」：f.page.locator(t_SEL.newButton)").toHaveText('+ New');
  await expect(f.page.locator('#filterBar .filter-chip').first(), "静态界面被译——页签、新建按钮、筛选档；html lang=en、按钮变「中」：f.page.locator('#filterBar .filter-chip').first()").toHaveText('Pending 1');
  assert.equal(await f.page.evaluate(() => document.documentElement.getAttribute('lang')), 'en',
    '英文态 html lang 应为 en');
  await expect(f.page.locator('#btnLang'), "静态界面被译——页签、新建按钮、筛选档；html lang=en、按钮变「中」：f.page.locator('#btnLang')").toHaveText('中');
  assert.equal(await f.page.locator('#btnLang').getAttribute('title'), '切换到中文 · current: English',
    '英文态按钮 title 应指向中文');
  // 输入：再点 #btnLang 切回中文
  await f.page.locator('#btnLang').click();
  // 预期 3：全部还原——页签、按钮、档位、lang 属性
  await expect(f.page.locator('.module-nav .view-tab').first(), "全部还原——页签、按钮、档位、lang 属性：f.page.locator('.module-nav .view-tab').first()").toHaveText('需求');
  await expect(f.page.locator(i_SEL.newButton), "全部还原——页签、按钮、档位、lang 属性：f.page.locator(t_SEL.newButton)").toHaveText('＋ 新建');
  // 筛选档竖排布局使 innerText 恒含盒间换行（REQ-20261010-012），断言用 toHaveText 空白归一化形态；
  // 预期文本仍是「待接受 1」，切回中文显示「等待中 1」仍失败。
  await expect(f.page.locator('#filterBar .filter-chip').first(), '切回中文后筛选档应恢复原文并保留条目计数').toHaveText('待接受 1');
  assert.equal(await f.page.evaluate(() => document.documentElement.getAttribute('lang')), 'zh-CN',
    '切回应还原 zh-CN');
});

/** 场景：EN 态动态渲染被 MutationObserver 跟译——切换后勾选行触发的批量计数按动态词典插值
 * 回填（已选 ◇ 项 → $1 selected）；用户自拟内容（条目标题）降级不译。
 * 输入：【界面】切英文后勾选行、点全选、等轮询重渲染。
 * 预期：批量计数按动态词典插值回填为英文（1 selected / 2 selected）；条目标题不译；轮询重渲染
 * 后英文界面保持。
 * 单号：REQ-20260911-005（来源 i18n-runtime.test.mjs）。 */
test('SC-SITE-I18N-02 动态渲染跟译与插值回填', async function test_SC_SITE_I18N_02_动态渲染跟译与插值回填(t) {
  // 输入：两个待接受条目，切英文
  const a = i_item(1), b = i_item(2);
  const f = await i_openBoard(t, i_boardData({ items: [a, b] }));
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('.module-nav .view-tab').first(), "SC-SITE-I18N-02 动态渲染跟译与插值回填：f.page.locator('.module-nav .view-tab').first()").toHaveText('Requirements');
  // 输入：EN 态下勾选第一行（动态渲染批量菜单，BUG-20261206-001：计数移入菜单状态行观察）
  await i_row(f, a.id).getByRole('checkbox').check();
  // 预期 1：计数按动态词典插值回填为英文「1 selected」（批量操作菜单状态行）
  await i_openBatchMenu(f);
  await expect(f.page.locator(i_SEL.batchSelCount), "计数按动态词典插值回填为英文「1 selected」：f.page.locator(t_SEL.batchSelCount)").toHaveText('1 selected');
  // 预期 2：用户内容（条目标题）不译，保持原文
  await expect(i_row(f, a.id), "用户内容（条目标题）不译，保持原文：t_row(f, a.id)").toContainText(a.title);
  // 输入：菜单点「全选」再展开看计数（点选执行后菜单收起，计数动态变化）
  await f.page.locator(i_SEL.selectAllButton).click();
  await i_openBatchMenu(f);
  await expect(f.page.locator(i_SEL.batchSelCount), "用户内容（条目标题）不译，保持原文：f.page.locator(t_SEL.batchSelCount)").toHaveText('2 selected');
  // 预期 3：轮询重渲染后英文界面保持（观察者持续跟译，不回退中文）
  await expect.poll(async () => (await f.page.locator('.module-nav .view-tab').first().textContent()), { timeout: 8_000, message: '轮询重渲染后应保持英文' }).toBe('Requirements');
});

/** 场景：EN 态属性翻译——搜索框 placeholder 译为英文、路径行省略提示等属性同口径；
 * 语言选择写入 localStorage，刷新后保持；切回中文刷新同样保持。
 * 输入：【界面】切英文刷新，切回中文再刷新。
 * 预期：搜索框 placeholder 译为英文；刷新后语言记忆生效（英文保持）；切回中文刷新同样保持。
 * 单号：REQ-20260911-005（来源 i18n-runtime.test.mjs；i18n-wiring.test.mjs）。 */
test('SC-SITE-I18N-03 属性翻译与语言记忆', async function test_SC_SITE_I18N_03_属性翻译与语言记忆(t) {
  // 输入：空看板切英文
  const f = await i_openBoard(t, i_boardData());
  await f.page.locator('#btnLang').click();
  // 预期 1：搜索框 placeholder 被译
  await expect(f.page.locator(i_SEL.searchInput), "搜索框 placeholder 被译：f.page.locator(t_SEL.searchInput)").toHaveAttribute('placeholder', 'Search reqs / bugs / docs…');
  // 输入：刷新页面
  await f.page.reload();
  // 预期 2：语言记忆生效——刷新后仍英文（按钮「中」、页签 Requirements）
  await expect(f.page.locator('#btnLang'), "语言记忆生效——刷新后仍英文（按钮「中」、页签 Requirements）：f.page.locator('#btnLang')").toHaveText('中');
  await expect(f.page.locator('.module-nav .view-tab').first(), "语言记忆生效——刷新后仍英文（按钮「中」、页签 Requirements）：f.page.locator('.module-nav .view-tab').first()").toHaveText('Requirements');
  // 输入：切回中文并刷新
  await f.page.locator('#btnLang').click();
  await f.page.reload();
  // 预期 3：中文记忆同样保持
  await expect(f.page.locator('#btnLang'), "中文记忆同样保持：f.page.locator('#btnLang')").toHaveText('EN');
  await expect(f.page.locator('.module-nav .view-tab').first(), "中文记忆同样保持：f.page.locator('.module-nav .view-tab').first()").toHaveText('需求');
});
