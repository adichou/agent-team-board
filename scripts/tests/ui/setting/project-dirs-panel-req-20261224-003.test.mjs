// REQ-20261224-003 红灯用例：设置页新增「项目目录」面板骨架，「受保护路径」分区迁入新面板、
// 「任务流程」原分区移除。真实页面黑盒：lite 装配（内存卷 + 真实服务端），经 i_openSettings
// 打开设置页观察左栏导航、面板切换与分区内容。当前现状：「项目目录」面板不存在（左栏仅六
// 入口），受保护路径分区仍挂在「任务流程」面板末尾——四条用例均为红灯（定位新面板的断言
// 置于切换面板之前，红灯以 AssertionError 快速收口，不靠点击超时兜底）。
// 分区计数与清单断言随 BUG-20261225-002 由七修订为八（REQ-20261219-004 按其 SPEC-04 在
// 「数据布局」之后无条件新增「模块开关」第八分区，实现为设计内行为；依据见该单文档）。
// BUG-20261225-004：分区入口文案「模块开关」改为「特性开关」（只改用户可见文案，存储键 / 面板 id
// / 开关选择器不变），本文件中文清单断言与消息文字同步修订；历史注记保留原文。
// 等待一律用定位器自动等待（真实完成信号），不使用页面内 document 回调，无需浏览器全局声明。
// 绘制完成信号：设置分区导航的「任务流程」按钮可见——导航与全部面板由同一次 innerHTML 装配，
// 按钮可见即面板分区已落 DOM，其后的同步计数不再有抢跑窗口（#settingsView 可见早于内容绘制）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openSettings, i_switchSettingsPanel } from '../../lib/setting_util.mjs';
import { i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

// 准备：打开设置页并等设置分区导航绘制完成（后续同步计数的确定性前置）。
async function f_openPaintedSettings(t, options = {}) {
  const f = await i_openSettings(t, options);
  await expect(f.page.getByRole('navigation', { name: '设置分区', exact: true }).getByRole('button', { name: '任务流程', exact: true }),
    '设置分区导航应绘制完成（任务流程入口可见）').toBeVisible();
  return f;
}

/** 场景：设置导航新增「项目目录」面板——恰八个入口、「项目目录」插在「任务流程」之后（第二位），
 * 默认面板仍为任务流程，点按可切换且英文界面同步为 Project directories。
 * 输入：【界面】打开设置页清点左栏入口并切换面板；切英文界面核对导航。
 * 预期：默认面板为任务流程；左栏恰八个入口且顺序 任务流程/项目目录/定时发布/依赖库调试/上架目标/Git 工作流/数据布局/特性开关；
 * 点「项目目录」切到 #settings-dirs 且分区内容可见、任务流程面板隐藏；英文导航出现 Project directories。
 * 单号：REQ-20261224-003（SPEC-01）；单号：BUG-20261225-002（REQ-20261219-004 按其 SPEC-04 在「数据布局」之后
 * 无条件新增「模块开关」第八分区，分区计数与清单断言 7→8 属确认布局的如实更新，本例其余断言原样保留）；
 * 单号：BUG-20261225-004（分区入口文案「模块开关」改为「特性开关」，清单断言与消息同步修订，计数与次序断言不变）。
 */
test('SC-01 设置导航新增项目目录面板且默认面板不变', async function testProjectDirsPanelAddedAndSwitchable(t) {
  // 输入：标准看板进入设置页（默认任务流程面板）；先等导航绘制完成再清点
  const f = await f_openPaintedSettings(t);
  const nav = f.page.getByRole('navigation', { name: '设置分区', exact: true });
  await expect(nav.getByRole('button').first(), '设置分区导航应渲染出分类入口').toBeVisible();
  // 预期 1：默认面板仍为任务流程（新增面板不得改变默认落点）
  await expect(f.page.locator('#settings-flow'), '默认面板应仍为任务流程').toBeVisible();
  // 预期 2：左栏恰八个入口且「项目目录」插在「任务流程」之后、「特性开关」插在「数据布局」之后
  // （REQ-20261224-003：原红灯为六入口无项目目录；BUG-20261225-002：计数 7→8，模块开关为第八分区；
  // BUG-20261225-004：第八分区入口文案改为「特性开关」）
  const names = await nav.getByRole('button').allTextContents();
  assert.equal(names.length, 8, `设置分区应恰为八类入口，实际 ${names.length} 个：${names.join(' / ')}`);
  assert.deepEqual(names, ['任务流程', '项目目录', '定时发布', '依赖库调试', '上架目标', 'Git 工作流', '数据布局', '特性开关'],
    `分类入口应为 任务流程/项目目录/定时发布/依赖库调试/上架目标/Git 工作流/数据布局/特性开关，实际：${names.join(' / ')}`);
  // 预期 3：点「项目目录」切到 #settings-dirs，分区内容可见、任务流程面板隐藏
  await i_switchSettingsPanel(f.page, '项目目录');
  await expect(f.page.locator('#settings-dirs'), '应切换到项目目录面板').toBeVisible();
  await expect(f.page.locator('#settings-dirs .cx-config'), '项目目录面板应展示分区内容').toBeVisible();
  await expect(f.page.locator('#settings-flow'), '切换后任务流程面板应隐藏').toBeHidden();
  // 预期 4：英文界面入口为 Project directories（i18n 静态词条两语言同步；定位器自动等待翻译重绘完成）
  await f.page.locator('#btnLang').click();
  await expect(f.page.getByRole('navigation', { name: 'Settings sections', exact: true }).getByRole('button', { name: 'Project directories', exact: true }),
    '英文界面应出现 Project directories 入口').toBeVisible();
});

/** 场景：「受保护路径」分类迁入「项目目录」面板——清单正常时显示文件位置与生效模式列表，读取恰好一次。
 * 输入：【文件】仓库根 arch/protected-paths.json 声明 paths: ["hooks/**", "arch/**"]；【界面】打开设置页切到「项目目录」面板。
 * 预期：分区在项目目录面板内渲染且离开占位语，显示清单文件 arch/protected-paths.json、当前生效 2 条模式及两条模式本身；
 * GET /api/protected-paths 恰好发出一次。
 * 单号：REQ-20261224-003（SPEC-02）
 */
test('SC-02 受保护路径分类在项目目录面板展示清单与模式', async function testProtectedPathsCategoryInProjectDirsPanel(t) {
  // 输入：种子一份合法清单并打开设置页
  const f = await f_openPaintedSettings(t, { seed(fs) {
    fs.mkdirSync(`${i_PROJECT_ROOT}/arch`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/arch/protected-paths.json`,
      JSON.stringify({ version: 1, paths: ['hooks/**', 'arch/**'] }));
  } });
  // 预期 1：项目目录面板内渲染受保护路径分区（红灯：分区仍在任务流程面板，新面板不存在；
  // 分区壳随设置页同步渲染，用 node:assert 计数收口 ERR_ASSERTION，不用等待失败充当红灯）
  const section = f.page.locator('#settings-dirs section[aria-label="受保护路径"]');
  assert.equal(await section.count(), 1, '项目目录面板应渲染受保护路径分区（REQ-20261224-003：分区迁入新面板，当前仍留在任务流程面板）');
  await i_switchSettingsPanel(f.page, '项目目录');
  await expect(section, '切到项目目录面板后受保护路径分区应可见').toBeVisible();
  const block = section.locator('#protectedPathsBlock');
  // 预期 2：分区按接口结果回填，显示清单文件位置与生效模式列表
  await expect(block, '分区应离开占位语按接口结果回填').not.toContainText('正在读取受保护路径清单…');
  await expect(block, '分区应显示清单文件位置').toContainText('清单文件：');
  await expect(block, '分区应显示清单文件 arch/protected-paths.json').toContainText('arch/protected-paths.json');
  await expect(block, '分区应显示生效模式条数').toContainText('当前生效 2 条模式');
  await expect(block, '分区应列出模式 hooks/**').toContainText('hooks/**');
  await expect(block, '分区应列出模式 arch/**').toContainText('arch/**');
  // 预期 3：打开设置页受保护路径读取恰好一次
  assert.equal(f.requests('GET', '/api/protected-paths').length, 1, '打开设置页应恰好发起一次受保护路径读取请求');
});

/** 场景：「任务流程」面板不再渲染「受保护路径」分区，其余分区不受影响、读取不重复。
 * 输入：【文件】仓库根 arch/protected-paths.json 声明合法清单；【界面】打开设置页（默认任务流程面板）。
 * 预期：任务流程面板内无 section[aria-label="受保护路径"]；任务设置分区照常渲染（保存按钮可用）；
 * 受保护路径读取仍恰好一次（分区迁移不得产生重复读取）。
 * 单号：REQ-20261224-003（SPEC-03）
 */
test('SC-03 任务流程面板不再渲染受保护路径分区', async function testProtectedPathsRemovedFromFlowPanel(t) {
  // 输入：种子一份合法清单并打开设置页（默认任务流程面板）
  const f = await f_openPaintedSettings(t, { seed(fs) {
    fs.mkdirSync(`${i_PROJECT_ROOT}/arch`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/arch/protected-paths.json`,
      JSON.stringify({ version: 1, paths: ['hooks/**'] }));
  } });
  // 预期 1：任务流程面板加载完成——任务设置分区保存按钮可见（分区挂在任务设置区域末尾，
  // 加载骨架阶段分区尚未渲染，必须等加载完成再计数，否则移除断言会假绿）
  await expect(f.page.locator('#settings-flow #tsSave'), '任务流程面板的任务设置分区应加载完成（保存按钮可见）').toBeVisible();
  // 预期 2：任务流程面板内不再有受保护路径分区（红灯：当前分区仍挂在任务流程面板末尾；
  // 用 node:assert 计数收口 ERR_ASSERTION）
  assert.equal(await f.page.locator('#settings-flow section[aria-label="受保护路径"]').count(), 0,
    '任务流程面板不应再渲染受保护路径分区（REQ-20261224-003：原分区移除，当前仍在）');
  // 预期 3：受保护路径读取仍恰好一次（分区随面板装配渲染，迁移不产生重复读取）
  assert.equal(f.requests('GET', '/api/protected-paths').length, 1, '打开设置页应恰好发起一次受保护路径读取请求（迁移不得产生重复读取）');
});

/** 场景：清单未配置时「项目目录」面板内如实提示且分区保持只读；面板往返内容保留、读取不重复。
 * 输入：【文件】不放置 arch/protected-paths.json；【界面】打开设置页切到「项目目录」面板，往返其他面板再回来。
 * 预期：分区块显示未配置提示与行为说明；分区内无输入框、文本域或按钮（只读展示）；
 * 往返后未配置提示保留；受保护路径读取累计仍恰好一次。
 * 单号：REQ-20261224-003（SPEC-04）
 */
test('SC-04 项目目录面板内未配置提示与只读形态', async function testProtectedPathsUnconfiguredReadOnlyInProjectDirs(t) {
  // 输入：无清单项目，直接打开设置页
  const f = await f_openPaintedSettings(t);
  // 预期 1：项目目录面板内渲染受保护路径分区（红灯：新面板不存在；
  // 分区壳随设置页同步渲染，用 node:assert 计数收口 ERR_ASSERTION）
  const section = f.page.locator('#settings-dirs section[aria-label="受保护路径"]');
  assert.equal(await section.count(), 1, '项目目录面板应渲染受保护路径分区（REQ-20261224-003：分区迁入新面板，当前仍留在任务流程面板）');
  await i_switchSettingsPanel(f.page, '项目目录');
  const block = section.locator('#protectedPathsBlock');
  // 预期 2：分区块显示未配置提示与上报行为说明
  await expect(block, '未配置时分区块应显示未配置提示').toContainText('未配置（仓库根没有 arch/protected-paths.json）');
  await expect(block, '未配置提示应说明上报行为不变').toContainText('所有上报照常自动合回');
  // 预期 3：分区保持只读——无输入框、文本域或按钮等编辑控件
  assert.equal(await section.locator('input, textarea, button').count(), 0, '受保护路径分区内不应出现任何编辑控件（只读展示）');
  // 输入：切到其他面板再回到项目目录（左栏切换只翻可见性、不重绘）
  await i_switchSettingsPanel(f.page, '定时发布');
  await i_switchSettingsPanel(f.page, '项目目录');
  // 预期 4：往返后未配置提示保留（面板切换不重绘、分区块内容不丢）
  await expect(block, '面板往返后未配置提示应保留').toContainText('未配置（仓库根没有 arch/protected-paths.json）');
  // 预期 5：读取请求累计仍恰好一次（往返不重复读取）
  assert.equal(f.requests('GET', '/api/protected-paths').length, 1, '面板往返不得重复发起受保护路径读取请求');
});
