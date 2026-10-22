// 真实浏览器页面 → 生产前端 → 内存 HTTP → 生产服务端 → 内存文件/Git。
// 运行：node scripts/tests/blackbox.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { PROJECT_ROOT } from '../utils.mjs';
import { openHomepageSettings } from './setting_util.mjs';
import { CONFIG_FILE, INITIAL_CONFIG, UPDATED_ROOT, seedHomepageData } from '../baord-data.mjs';

/**
 * 编号：SC-HOMEPAGE-01
 * 场景：初始化查看官网仓库设置。
 * 输入：内存配置中的官网目录和当前项目产品 id；从真实页面点击“设置”。
 * 预期：显示官网仓库说明和已保存字段，表单可用，无错误或写入，原配置保持不变。
 * 单号：REQ-20261020-001
 * 方法：app.setView → settings.renderSettingsView → homepageRepo.load/getStatus；
 *       app.js homepageSettingsHtml/bindHomepageSettings；buildPublishApi GET config。
 */
test('SC-HOMEPAGE-01 初始化查看官网仓库设置', { timeout: 30_000 }, async t => {
  const { page, environment, homepageRequests } = await openHomepageSettings(t, { seed: seedHomepageData });
  assert.equal(environment.runtime, 'process', '官网设置应通过原生模块 Mock 独立进程执行');
  const section = page.locator('#settingsView .homepage');

  await expect(section.getByRole('heading', { name: '官网仓库', exact: true })).toBeVisible();
  await expect(section).toContainText('所有项目全局共享');
  await expect(section).toContainText('Vite + Vue');
  await expect(page.getByLabel('官网仓库根目录', { exact: true })).toHaveValue(INITIAL_CONFIG.homepageRepoRoot);
  await expect(page.getByLabel('官网产品 id 映射（当前项目）', { exact: true })).toHaveValue(INITIAL_CONFIG.productIds.project);
  await expect(section.getByRole('button', { name: '保存', exact: true })).toBeEnabled();
  await expect(page.locator('#homepageLoading')).toBeHidden();
  await expect(page.locator('#homepageRetry')).toBeHidden();
  await expect(page.locator('#homepageStatus')).toBeEmpty();

  const reads = homepageRequests('GET');
  assert.ok(reads.length > 0, '真实页面应通过后端读取官网配置');
  assert.ok(reads.every(request => new URLSearchParams(request.query).get('project') === PROJECT_ROOT), '读取请求应绑定当前项目');
  assert.ok(reads.every(request => request.serverResponse.status === 200), '读取结果必须由真实服务端成功生成');
  assert.equal(homepageRequests('POST').length, 0, '初始化查看不能隐式保存');
  assert.deepEqual(JSON.parse(environment.fs.readTextFile(CONFIG_FILE)), INITIAL_CONFIG, '初始化查看不能修改配置文件');
});

/**
 * 编号：SC-HOMEPAGE-02
 * 场景：修改并保存官网仓库设置。
 * 输入：独立初始环境，填写带首尾空格的新官网目录和产品 id，并点击“保存”。
 * 预期：仅发送一次保存；后端校验内存 Git 仓库、归一并持久化字段、递增修订；
 *       其他项目配置保留，显示成功，刷新完整页面后仍显示新值。
 * 单号：REQ-20261020-001
 * 方法：app.js bindHomepageSettings → settings.saveHomepageSettings → homepageRepo.save；
 *       buildPublishApi POST config → build-publish-store.validateRepo/saveConfig/saveProductId。
 */
test('SC-HOMEPAGE-02 修改保存官网仓库设置', { timeout: 30_000 }, async t => {
  const { page, environment, homepageRequests } = await openHomepageSettings(t, { seed: seedHomepageData });
  const root = page.getByLabel('官网仓库根目录', { exact: true });
  const productId = page.getByLabel('官网产品 id 映射（当前项目）', { exact: true });

  await root.fill(` ${UPDATED_ROOT} `);
  await productId.fill(' official-site ');
  assert.deepEqual(JSON.parse(environment.fs.readTextFile(CONFIG_FILE)), INITIAL_CONFIG, '编辑表单不应提前持久化');
  assert.equal(homepageRequests('POST').length, 0, '编辑字段不应自动提交');
  await page.locator('#settingsView .homepage').getByRole('button', { name: '保存', exact: true }).click();

  await expect(page.locator('#homepageStatus')).toHaveText('已保存。旧预检已失效，请返回发布重新预检。');
  await expect(root).toHaveValue(UPDATED_ROOT);
  await expect(productId).toHaveValue('official-site');
  await expect(page.locator('#homepageSave')).toBeEnabled();

  const saves = homepageRequests('POST');
  assert.equal(saves.length, 1, '一次点击只能产生一次保存请求');
  assert.equal(new URLSearchParams(saves[0].query).get('project'), PROJECT_ROOT, '保存请求应绑定当前项目');
  assert.deepEqual(JSON.parse(saves[0].body), { homepageRepoRoot: ` ${UPDATED_ROOT} `, productId: ' official-site ' }, '提交真实表单原始输入，由生产后端归一');
  assert.equal(saves[0].serverResponse.status, 200, '成功响应必须来自真实服务端');
  const expected = {
    ...INITIAL_CONFIG, homepageRepoRoot: UPDATED_ROOT, revision: INITIAL_CONFIG.revision + 1,
    productIds: { ...INITIAL_CONFIG.productIds, project: 'official-site' },
  };
  assert.deepEqual(JSON.parse(environment.fs.readTextFile(CONFIG_FILE)), expected, '真实后端应持久化新字段并保留其他设置');

  const readsBeforeReload = homepageRequests('GET').length;
  await page.reload();
  await expect(root).toHaveValue(UPDATED_ROOT);
  await expect(productId).toHaveValue('official-site');
  await expect(page.locator('#homepageSave')).toBeEnabled();
  assert.ok(homepageRequests('GET').length > readsBeforeReload, '刷新后应重新从后端读取，不能仅靠页面旧状态');
  assert.equal(homepageRequests('POST').length, 1, '刷新不能重复提交保存');
  assert.deepEqual(JSON.parse(environment.fs.readTextFile(CONFIG_FILE)), expected, '刷新后配置保持一致');
});
