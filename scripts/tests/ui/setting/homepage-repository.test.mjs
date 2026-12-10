// 官网仓库设置（设置页「官网仓库」分区）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：初始化只读展示与请求绑定、修改保存的服务端校验/
// 归一/修订递增/其他项目键保留/刷新一致性。用例注释格式：用例上方一行「场景」；语句中
// 「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_openHomepageSettings } from '../../lib/setting_util.mjs';
import { i_CONFIG_FILE, i_INITIAL_CONFIG, i_UPDATED_ROOT, i_seedHomepageData } from '../../lib/lite-board.mjs';

/** 场景：初始化查看官网仓库设置——只读展示种子字段、请求绑定当前项目、零写入。单号 REQ-20261020-001。 单号 REQ-20261016-001（来源 homepage-controller-req-20261016-001.test.mjs）。 */
test('SC-HOMEPAGE-01 初始化查看官网仓库设置', async function test_SC_HOMEPAGE_01_初始化查看官网仓库设置(t) {
  // 输入：种子写入内存配置文件与两个内存 Git 仓库引用，从真实页面进入设置
  const { page, environment, homepageRequests } = await i_openHomepageSettings(t, { seed: i_seedHomepageData });
  const section = page.locator('#settingsView .homepage');

  // 预期 1：分区说明与种子字段回显，表单可用、无错误与加载态（REQ-20261031-001 起分区标题由左栏分类承担）
  await expect(section.locator('.settings-fold summary'), "分区说明与种子字段回显，表单可用、无错误与加载态：section.locator('.settings-fold summary')").toContainText('官网仓库同步机制说明');
  await expect(section, "分区说明与种子字段回显，表单可用、无错误与加载态：section").toContainText('所有项目全局共享');
  await expect(section, "分区说明与种子字段回显，表单可用、无错误与加载态：section").toContainText('Vite + Vue');
  await expect(page.getByLabel('官网仓库根目录', { exact: true }), "分区说明与种子字段回显，表单可用、无错误与加载态：page.getByLabel('官网仓库根目录', { exact: true })").toHaveValue(i_INITIAL_CONFIG.homepageRepoRoot);
  await expect(page.getByLabel('官网产品 id 映射（当前项目）', { exact: true }), "分区说明与种子字段回显，表单可用、无错误与加载态：page.getByLabel('官网产品 id 映射（当前项目）', { exact: true })").toHaveValue(i_INITIAL_CONFIG.productIds.project);
  await expect(section.getByRole('button', { name: '保存', exact: true }), "分区说明与种子字段回显，表单可用、无错误与加载态：section.getByRole('button', { name: '保存', exact: true })").toBeEnabled();
  await expect(page.locator('#homepageLoading'), "分区说明与种子字段回显，表单可用、无错误与加载态：page.locator('#homepageLoading')").toBeHidden();
  await expect(page.locator('#homepageRetry'), "分区说明与种子字段回显，表单可用、无错误与加载态：page.locator('#homepageRetry')").toBeHidden();
  await expect(page.locator('#homepageStatus'), "分区说明与种子字段回显，表单可用、无错误与加载态：page.locator('#homepageStatus')").toBeEmpty();
  // 预期 2：读取请求全部绑定当前项目且由真实服务端成功生成
  const reads = homepageRequests('GET');
  assert.ok(reads.length > 0, '真实页面应通过后端读取官网配置');
  assert.ok(reads.every(request => new URLSearchParams(request.query).get('project') === i_PROJECT_ROOT), '读取请求应绑定当前项目');
  assert.ok(reads.every(request => request.serverResponse.status === 200), '读取结果必须由真实服务端成功生成');
  // 预期 3：初始化查看不隐式保存，配置文件原样
  assert.equal(homepageRequests('POST').length, 0, '初始化查看不能隐式保存');
  assert.deepEqual(JSON.parse(environment.fs.readTextFile(i_CONFIG_FILE)), i_INITIAL_CONFIG, '初始化查看不能修改配置文件');
});

/**
 * 场景：修改并保存官网仓库设置——服务端校验/归一/持久化/修订递增，其他项目键保留，刷新一致。
 * 单号 REQ-20261020-001。
 * 种子口径（seedHomepageData）：① 配置文件 <主目录>/.agent-team-board/build-publish.json
 * （lite 卷内真实主目录路径串，与生产 build-publish-store 解析同源；旧链 /mock/home 口径随
 * HOME 假世界退役），内容为生产 schema：官网配置全局共享一份（存用户主目录），
 * productIds/releaseTargets 按项目分键——「双项目」键不是测试杜撰（REQ-20260916-004 产品 id
 * 按项目覆盖映射；REQ-20260929-004 上架目标同模式）。revision 仅在官网仓库根变更时 +1，
 * 本用例改根所以预期 3→4。种子放 other 项目的映射是守卫「保存不误伤其他项目」：saveProductId/
 * saveConfig 均展开旧映射只改本项目键，坏实现整写覆盖丢掉 other 时 expected 断言会失败。
 * ② 两个内存 Git 仓库（各一条 main 引用）：/mock/homepage-before 为配置当前指向，
 * /mock/homepage-after 为本次要改过去的新目录——保存时后端 validateRepo 校验其存在。
 * 单号 REQ-20261016-001（来源 homepage-controller-req-20261016-001.test.mjs）。
 * 单号 REQ-20261022-001（来源 native-process-req-20261022-001.test.mjs）。
 */
test('SC-HOMEPAGE-02 修改保存官网仓库设置', async function test_SC_HOMEPAGE_02_修改保存官网仓库设置(t) {
  const hostDate = Date, hostTimeout = setTimeout;
  // 输入：种子就位断言（配置文件 + 两个仓库引用）
  const { page, environment, homepageRequests } = await i_openHomepageSettings(t, { seed: i_seedHomepageData });
  assert.equal(environment.fs.readTextFile(i_CONFIG_FILE), JSON.stringify(i_INITIAL_CONFIG), '种子已按要求构造官网配置文件');
  for (const repoRoot of [i_INITIAL_CONFIG.homepageRepoRoot, i_UPDATED_ROOT]) {
    assert.match(environment.fs.readTextFile(`${repoRoot}/.git/refs/heads/main`), /^[0-9a-f]{40}\n$/,
        `种子已按要求构造内存 Git 仓库：${repoRoot}`);
  }
  const root = page.getByLabel('官网仓库根目录', { exact: true });
  const productId = page.getByLabel('官网产品 id 映射（当前项目）', { exact: true });
  // 预期 1：表单初值来自种子（修改从已知起点出发）
  await expect(root, "表单初值来自种子（修改从已知起点出发）：root").toHaveValue(i_INITIAL_CONFIG.homepageRepoRoot);
  await expect(productId, "表单初值来自种子（修改从已知起点出发）：productId").toHaveValue(i_INITIAL_CONFIG.productIds.project);
  // 输入：根目录与产品 id 均输入带前后空白的值
  await root.fill(` ${i_UPDATED_ROOT} `);
  await productId.fill(' official-site ');
  // 预期 2：编辑不提前持久化、不自动提交
  assert.deepEqual(JSON.parse(environment.fs.readTextFile(i_CONFIG_FILE)), i_INITIAL_CONFIG, '编辑表单不应提前持久化');
  assert.equal(homepageRequests('POST').length, 0, '编辑字段不应自动提交');
  // 输入：点击保存
  await page.locator('#settingsView .homepage').getByRole('button', { name: '保存', exact: true }).click();
  // 预期 3：成功提示、表单显示归一值、按钮恢复
  await expect(page.locator('#homepageStatus'), "成功提示、表单显示归一值、按钮恢复：page.locator('#homepageStatus')").toHaveText('已保存。旧预检已失效，请返回发布重新预检。');
  await expect(root, "成功提示、表单显示归一值、按钮恢复：root").toHaveValue(i_UPDATED_ROOT);
  await expect(productId, "成功提示、表单显示归一值、按钮恢复：productId").toHaveValue('official-site');
  await expect(page.locator('#homepageSave'), "成功提示、表单显示归一值、按钮恢复：page.locator('#homepageSave')").toBeEnabled();
  // 预期 4：一次点击一次保存，请求绑定当前项目、提交原始输入（归一在生产后端）、真实 200
  const saves = homepageRequests('POST');
  assert.equal(saves.length, 1, '一次点击只能产生一次保存请求');
  assert.equal(new URLSearchParams(saves[0].query).get('project'), i_PROJECT_ROOT, '保存请求应绑定当前项目');
  assert.deepEqual(JSON.parse(saves[0].body), { homepageRepoRoot: ` ${i_UPDATED_ROOT} `, productId: ' official-site ' }, '提交真实表单原始输入，由生产后端归一');
  assert.equal(saves[0].serverResponse.status, 200, '成功响应必须来自真实服务端');
  // 预期 5：持久化 = 新根 + 修订 3→4 + 当前项目键更新，其他项目键保留
  const expected = {
    ...i_INITIAL_CONFIG, homepageRepoRoot: i_UPDATED_ROOT, revision: i_INITIAL_CONFIG.revision + 1,
    productIds: { ...i_INITIAL_CONFIG.productIds, project: 'official-site' },
  };
  assert.deepEqual(JSON.parse(environment.fs.readTextFile(i_CONFIG_FILE)), expected, '真实后端应持久化新字段并保留其他设置');
  for (const round of [1, 2]) {
    const readsBeforeReload = homepageRequests('GET').length;
    await page.reload();
    await expect(root, "持久化 = 新根 + 修订 3→4 + 当前项目键更新，其他项目键保留：root").toHaveValue(i_UPDATED_ROOT);
    await expect(productId, "持久化 = 新根 + 修订 3→4 + 当前项目键更新，其他项目键保留：productId").toHaveValue('official-site');
    await expect(page.locator('#homepageSave'), "持久化 = 新根 + 修订 3→4 + 当前项目键更新，其他项目键保留：page.locator('#homepageSave')").toBeEnabled();
    assert.ok(homepageRequests('GET').length > readsBeforeReload, `第 ${round} 次刷新应从后端重读`);
    assert.equal(homepageRequests('POST').length, 1, `第 ${round} 次刷新不能重复保存`);
    assert.deepEqual(JSON.parse(environment.fs.readTextFile(i_CONFIG_FILE)), expected, `第 ${round} 次重读保持相同持久化结果`);
  }
  assert.equal(Date, hostDate, '浏览器业务不得替换宿主 Date');
  assert.equal(setTimeout, hostTimeout, '浏览器业务不得替换宿主定时器');
});
