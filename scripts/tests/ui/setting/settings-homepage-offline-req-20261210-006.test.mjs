// 官网配置页面下线（REQ-20261210-006）设置页浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：设置页无官网入口且分区清单与数量与确认后的布局一致
// （中英文；REQ-20261210-013 起左栏为五类分区，REQ-20261216-004 起为六类分区——新增「依赖库
// 调试」插在「定时发布」之后；REQ-20261224-003 起为七类分区——新增「项目目录」插在「任务流程」
// 之后；REQ-20261219-004 起为八类分区——新增「模块开关」插在「数据布局」之后）、设置页不再
// 读取/保存官网配置且历史数据保留、配置读取失败只落在上架目标分区内。
// BUG-20261225-004：分区入口与面板标题文案「模块开关」改为「特性开关」（只改用户可见文案，存储键
// / 面板 id / 开关选择器不变），英文由自造词 Module flags 改为复用既有词条 Feature flags；本文件
// 中文清单 / 面板遍历 / 英文清单三处同步修订，历史注记保留原文。
// 实现前本文件三条用例均为红灯（官网分区仍在、设置页仍多发一次官网读取）；
// 用例注释格式：用例上方多行注释「场景 / 输入 / 预期 / 单号」四要素，断言按「预期 1/2/…」逐条
// 注释。分区计数与清单断言随 BUG-20261212-002 由四修订为五、随 REQ-20261216-004 由五修订为六、
// 随 REQ-20261224-003 由六修订为七、随 BUG-20261225-002 由七修订为八（REQ-20261219-004 按其
// SPEC-04 无条件新增第八分区，测试提交漏改本文件；依据见各自单据文档）；方法名保留
// testSettingsNavHasFiveSectionsWithoutHomepage——多处既有条目文档按名引用，改名须跨条目同步，
// 超出单次修订范围，名实差由注解与断言说明承担。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_CONFIG_FILE, i_INITIAL_CONFIG, i_seedHomepageData } from '../../lib/lite-board.mjs';
import { i_openSettings, i_switchSettingsPanel } from '../../lib/setting_util.mjs';

// 可观察完成信号：上架目标面板离开「正在读取上架目标…」加载骨架（读取成功与失败两种终态
// 都会移除加载文案），用于刷新后等待设置页这轮配置读取落定再清点请求账本。
function f_waitReleasePanelSettled(f) {
  return f.page.waitForFunction(() => {
    const panel = document.querySelector('.release-target');
    return !!panel && !panel.textContent.includes('正在读取上架目标');
  }, null, { timeout: 20_000 });
}

// 可观察完成信号：设置页左栏分类导航渲染落定（面板装配完成），用于清点导航按钮前等待。
function f_waitSettingsNavPainted(f, label) {
  return f.page.waitForFunction((navLabel) => {
    const nav = document.querySelector(`nav[aria-label="${navLabel}"]`);
    return !!nav && nav.querySelectorAll('button').length > 0;
  }, label, { timeout: 20_000 });
}

/**
 * 场景：设置页无官网入口且分区与确认后的八类布局一致——左栏恰 任务流程/项目目录/定时发布/依赖库调试/上架目标/Git 工作流/数据布局/特性开关
 * 八个入口、无「官网配置」，整页无官网面板与文案，八个面板可切换，英文界面同步。
 * 输入：【界面】打开设置页，遍历左栏分类并切到英文界面核对导航。
 * 预期：左栏恰好 任务流程/项目目录/定时发布/依赖库调试/上架目标/Git 工作流/数据布局/特性开关 八个入口且无「官网配置」；无官网面板、字段、按钮；
 * 整页无官网文案；默认面板为任务流程且八面板均可切换展示内容；英文导航为八个入口且无 Website configuration。
 * 单号：REQ-20261210-006；单号：REQ-20261210-013 / BUG-20261212-002（设置页确认布局由四类演进为五类——
 * 「定时发布」分区插在「任务流程」之后，计数与清单断言 4→5 为确认规格的如实更新，官网下线断言原样保留）；
 * 单号：REQ-20261216-004（确认布局演进为六类——「依赖库调试」分区插在「定时发布」之后（SPEC-01），
 * 计数与清单断言 5→6 为确认规格的如实更新，官网下线断言原样保留；方法名保留不改，多处既有条目文档按名引用）；
 * 单号：REQ-20261224-003（确认布局演进为七类——「项目目录」分区插在「任务流程」之后（SPEC-01），
 * 计数与清单断言 6→7 为确认规格的如实更新，官网下线断言原样保留；方法名保留不改）；
 * 单号：REQ-20261219-004 / BUG-20261225-002（确认布局演进为八类——「模块开关」分区插在「数据布局」之后（SPEC-04，
 * 任何模式下恒有），其测试提交漏改本文件致 8 !== 7 稳定红灯，BUG-20261225-002 补修：计数与清单断言 7→8
 * 为确认规格的如实更新，官网下线断言原样保留；方法名保留不改）；
 * 单号：BUG-20261225-004（分区入口与面板标题文案「模块开关」改为「特性开关」、英文由 Module flags 改为复用
 * 既有词条 Feature flags，中文清单 / 面板遍历 / 英文清单三处同步修订，计数与官网下线断言原样保留）。
 */
test('HP-OFFLINE-01 设置页八类分区且无官网入口', async function testSettingsNavHasFiveSectionsWithoutHomepage(t) {
  // 输入：标准看板进入设置页
  const f = await i_openSettings(t);
  await f_waitSettingsNavPainted(f, '设置分区');
  const nav = f.page.getByRole('navigation', { name: '设置分区', exact: true });
  // 预期 1：左栏恰好八个分类入口且顺序与确认布局一致，无「官网配置」入口（BUG-20261212-002：4→5；REQ-20261216-004：5→6；REQ-20261224-003：6→7；BUG-20261225-002：7→8；BUG-20261225-004：第八分区文案改「特性开关」）
  assert.equal(await nav.getByRole('button').count(), 8, '设置分区应恰好为八类入口（官网配置入口已下线；定时发布为第五分区，依赖库调试为第六分区，项目目录为第七分区，特性开关为第八分区）');
  assert.equal(await nav.getByRole('button', { name: '官网配置', exact: true }).count(), 0, '设置页不应再有「官网配置」入口');
  const names = await nav.getByRole('button').allTextContents();
  assert.deepEqual(names, ['任务流程', '项目目录', '定时发布', '依赖库调试', '上架目标', 'Git 工作流', '数据布局', '特性开关'],
    `分类入口应为 任务流程/项目目录/定时发布/依赖库调试/上架目标/Git 工作流/数据布局/特性开关，实际：${names.join(' / ')}`);
  // 预期 2：无官网面板与字段、按钮残留（当前官网面板仍在，红灯）
  for (const selector of ['#settings-homepage', '#homepageRoot', '#homepageProductId', '#homepageSave', '#homepageRetry', '#homepageStatus', '#homepageReturn']) {
    assert.equal(await f.page.locator(selector).count(), 0, `设置页不应再有官网分区元素 ${selector}`);
  }
  // 预期 3：整页无官网文案（含旧错误文案）
  const viewText = await f.page.locator('#settingsView').textContent();
  for (const copy of ['官网仓库根目录', '官网产品 id 映射', '官网仓库同步机制说明', '官网配置读取失败', '返回发布']) {
    assert.ok(!viewText.includes(copy), `设置页不应再有官网文案「${copy}」`);
  }
  // 预期 4：默认面板保持任务流程，其余七个面板（含项目目录、定时发布、依赖库调试与特性开关）均可切换并展示内容
  await expect(f.page.locator('#settings-flow'), '默认面板应保持任务流程').toBeVisible();
  for (const name of ['项目目录', '定时发布', '依赖库调试', '上架目标', 'Git 工作流', '数据布局', '特性开关']) {
    await i_switchSettingsPanel(f.page, name);
    await expect(f.page.locator('.settings-panel:not([hidden]) .cx-config'), `${name}面板应展示内容`).toBeVisible();
  }
  // 输入：切英文界面
  await f.page.locator('#btnLang').click();
  await f.page.waitForFunction(() => document.documentElement.getAttribute('lang') === 'en', null, { timeout: 20_000 });
  await f_waitSettingsNavPainted(f, 'Settings sections');
  const englishNav = f.page.getByRole('navigation', { name: 'Settings sections', exact: true });
  // 预期 5：英文导航为八个入口且无 Website configuration（BUG-20261212-002：清单加入 Scheduled release；REQ-20261216-004：清单加入 Dependency debug；REQ-20261224-003：清单加入 Project directories；BUG-20261225-002：清单加入 Module flags；BUG-20261225-004：第八项改为 Feature flags，复用既有词条）
  assert.equal(await englishNav.getByRole('button', { name: 'Website configuration', exact: true }).count(), 0, '英文界面不应再有 Website configuration 入口');
  const englishNames = await englishNav.getByRole('button').allTextContents();
  assert.deepEqual(englishNames, ['Task workflow', 'Project directories', 'Scheduled release', 'Dependency debug', 'Release target', 'Git workflow', 'Data layout', 'Feature flags'],
    `英文分类入口应为八个且无 Website configuration，实际：${englishNames.join(' / ')}`);
});

/**
 * 场景：设置页不再读取与保存官网配置，既有官网配置数据原样保留——打开、切换面板、刷新三段核对请求账本与配置文件。
 * 输入：【文件】种子官网配置（homepageRepoRoot/productIds/releaseTargets）；【界面】打开设置页遍历四个面板后整页刷新。
 * 预期：打开设置页对该接口恰好一次 GET（上架目标读取）且零 POST；无官网字段回显；切换面板不增请求；
 * 刷新后累计恰好两次 GET（每次打开一次）仍零 POST；全程配置文件逐字段原样（下线不动数据）。
 * 单号：REQ-20261210-006。
 */
test('HP-OFFLINE-02 设置页不再读写官网配置且历史数据保留', async function testSettingsPageStopsReadingHomepageConfig(t) {
  // 输入：种子官网配置后进入设置页
  const f = await i_openSettings(t, { seed: i_seedHomepageData });
  // 预期 1：打开设置页对该接口只发上架目标的一次读取、零保存（当前官网面板多发一次 GET，红灯）
  assert.equal(f.requests('GET', '/api/build-publish/config').length, 1,
    '打开设置页应只发出上架目标的一次配置读取（官网配置读取应随页面下线移除）');
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 0, '打开设置页不得产生保存请求');
  // 预期 2：无官网字段回显（页面不再读取官网配置的可见结果，当前字段仍在，红灯）
  await expect(f.page.locator('#homepageRoot'), '设置页不应再有官网根目录字段').toHaveCount(0);
  // 预期 3：既有官网配置数据保留——打开设置不改动配置文件
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_CONFIG_FILE)), i_INITIAL_CONFIG, '页面下线不得改动既有官网配置数据');
  // 输入：遍历其余三个面板后回到任务流程
  for (const name of ['上架目标', 'Git 工作流', '数据布局', '任务流程']) await i_switchSettingsPanel(f.page, name);
  // 预期 4：切换面板不增加读取也不产生保存
  assert.equal(f.requests('GET', '/api/build-publish/config').length, 1, '面板切换不得重复读取配置');
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 0, '面板切换不得产生保存请求');
  // 输入：整页刷新（设置视图恢复、面板重新装配并重读）
  await f.page.reload();
  await f.page.locator('.release-target').waitFor({ state: 'attached', timeout: 20_000 });
  await f_waitReleasePanelSettled(f);
  // 预期 5：刷新后累计恰好两次 GET（每次打开设置一次）、仍零 POST，数据再次核对原样
  assert.equal(f.requests('GET', '/api/build-publish/config').length, 2,
    '刷新后应只新增上架目标的一次读取（累计两次；官网读取不再发出）');
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 0, '刷新重读不得产生保存请求');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_CONFIG_FILE)), i_INITIAL_CONFIG, '刷新重读不得改动既有官网配置数据');
});

/**
 * 场景：配置读取失败只落在「上架目标」分区内——整页无官网错误文案与字段，故障解除后重试恢复且零写入。
 * 输入：【文件】种子官网配置；【网络】配置读取 GET 持续 503；【界面】打开设置页上架目标面板，解除故障后点重新读取。
 * 预期：失败文案「上架目标读取失败：配置暂不可读」只出现在上架目标分区内；无官网字段与「官网配置读取失败」文案；
 * 该接口恰好一次 GET；恢复后回显种子值、零保存、配置文件原样。
 * 单号：REQ-20261210-006。
 */
test('HP-OFFLINE-03 读取失败只落上架目标分区且恢复零写入', async function testConfigReadFailureStaysInTargetPanel(t) {
  // 输入：种子官网配置；配置读取持续 503；打开设置页上架目标面板
  const f = await i_openSettings(t, {
    seed: i_seedHomepageData,
    faults: [{ method: 'GET', path: '/api/build-publish/config', status: 503, body: { error: '配置暂不可读' } }],
    panel: '上架目标',
  });
  // 预期 1：失败文案带服务端原因，显示在上架目标分区内
  await expect(f.page.locator('.release-target'), '读取失败应显示在上架目标分区内').toContainText('上架目标读取失败：配置暂不可读');
  // 预期 2：整页无官网字段与官网错误文案（当前官网面板同样报错且字段仍在，红灯）
  assert.equal(await f.page.locator('#homepageRoot').count(), 0, '设置页不应再有官网根目录字段');
  const viewText = await f.page.locator('#settingsView').textContent();
  assert.ok(!viewText.includes('官网配置读取失败'), '设置页不应再有「官网配置读取失败」文案');
  // 预期 3：失败场景同样只应有一次配置读取（当前官网读取也在重试通道内，红灯）
  assert.equal(f.requests('GET', '/api/build-publish/config').length, 1, '读取失败场景应只有上架目标的一次配置读取');
  // 输入：解除故障后点「重新读取」
  f.clearFaults();
  await f.page.locator('#rtRetry').click();
  // 预期 4：恢复后回显种子配置的不涉及，零写入，配置文件原样
  await expect(f.page.locator('input[name="releaseTarget"][value="none"]'), '恢复后应回显种子配置的不涉及').toBeChecked();
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 0, '恢复读取不得产生保存请求');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_CONFIG_FILE)), i_INITIAL_CONFIG, '读取失败与恢复全程不得改动既有官网配置数据');
});
