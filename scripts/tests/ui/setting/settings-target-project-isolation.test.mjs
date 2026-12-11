import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_PROJECT_ROOT, i_REGISTRY_FILE, i_SCRATCH_ROOT } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';

/**
 * 场景：项目 A 的上架目标保存响应在途时切换项目 B，B 可独立编辑和保存。
 * 输入：【文件】两个已注册的项目；【网络】挂起 A 的目标保存响应；【界面】在 A 选择 App Store 并保存，切换 B 选择并保存目标，再释放 A。
 * 预期：设置页无官网配置入口（REQ-20261210-006 页面下线）；B 的目标控件与保存按钮可用，保存只绑定 B；
 * A 的迟到响应不覆盖 B 的目标或解除 B 的忙态。
 * 单号：REQ-20261031-004、BUG-20261102-006；单号：REQ-20261210-006（官网面板断言随页面下线移除，官网入口存在性断言替换）；
 * 来源 settings-factory-completion.mjs。
 */
test('SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑', async function test_SC_SETTING_TARGET_01_保存中切项目后目标可独立编辑(t) {
  // 输入：【文件】两个已注册的项目；【网络】挂起 A 的目标保存响应；【界面】在 A 选择 App Store 并保存，切换 B 选择并保存目标，再释放 A。
  const second = path.join(i_SCRATCH_ROOT, 'target-second');
  const f = await i_openSettings(t, { seed(fs) {
    for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) fs.mkdirSync(`${second}/agent-team-board/${dir}`);
    fs.writeFileSync(`${second}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
    fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify({ version: 1, projects: [i_PROJECT_ROOT, second] }));
  }, panel: '上架目标' });
  const old = Promise.withResolvers(), current = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/build-publish/config', query: { project: i_PROJECT_ROOT }, phase: 'response', wait: old.promise, once: true });
  try {
    // 预期 0：设置页无「官网配置」入口（REQ-20261210-006 页面下线；当前入口仍在，红灯）
    await f.page.waitForFunction(() => {
      const nav = document.querySelector('nav[aria-label="设置分区"]');
      return !!nav && nav.querySelectorAll('button').length > 0;
    }, null, { timeout: 20_000 });
    assert.equal(await f.page.getByRole('navigation', { name: '设置分区', exact: true }).getByRole('button', { name: '官网配置', exact: true }).count(), 0,
      'SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑：设置页不应再有官网配置入口');
    await expect(f.page.locator('#rtSave'), "SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑：f.page.locator('#rtSave')").toBeEnabled();
    await f.page.locator('input[name="releaseTarget"][value="app-store"]').check();
    await f.page.locator('#rtSave').click();
    await expect(f.page.locator('#rtSave'), "SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑：f.page.locator('#rtSave')").toBeDisabled();
    await f.page.locator('#projectSel').selectOption(second);
    // 预期 1：第二项目目标控件与保存按钮可用
    await expect(f.page.locator('input[name="releaseTarget"][value="app-store"]'), "SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑：f.page.locator('input[name=\"releaseTarget\"][value=\"app-store\"]')").toBeEnabled();
    await expect(f.page.locator('#rtSave'), "SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑：f.page.locator('#rtSave')").toBeEnabled();
    await f.page.locator('input[name="releaseTarget"][value="app-store"]').check();
    await f.environment.http.injectFault({ method: 'POST', path: '/api/build-publish/config', query: { project: second }, phase: 'response', wait: current.promise, once: true });
    await f.page.locator('#rtSave').click();
    await expect.poll(() => f.requests('POST', '/api/build-publish/config').length, { message: "SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑：() => f.requests('POST', '/api/build-publish/config').length" }).toBe(2);
    await expect(f.page.locator('#rtSave'), "SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑：f.page.locator('#rtSave')").toBeDisabled();
    old.resolve();
    await expect.poll(() => f.requests('POST', '/api/build-publish/config').filter(r => new URLSearchParams(r.query).get('project') === i_PROJECT_ROOT && r.response).length, { message: "SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑：() => f.requests('POST', '/api/build-publish/config').filter(r => new URLSearchParams(r.query).get('project') " }).toBe(1);
    await expect(f.page.locator('#rtSave'), "SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑：f.page.locator('#rtSave')").toBeDisabled();
    await expect(f.page.locator('input[name="releaseTarget"][value="app-store"]'), "SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑：f.page.locator('input[name=\"releaseTarget\"][value=\"app-store\"]')").toBeChecked();
    current.resolve();
    await expect(f.page.locator('#rtSave'), "SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑：f.page.locator('#rtSave')").toBeEnabled();
    assert.deepEqual(f.requests('POST', '/api/build-publish/config').map(r => new URLSearchParams(r.query).get('project')), [i_PROJECT_ROOT, second], '两次保存必须分别绑定对应项目');
  } finally { old.resolve(); current.resolve(); }
});
