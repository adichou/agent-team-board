// BUG-20261204-010 设置页「上架目标」分区读取与保存通道恢复：黑盒回归用例。
// 修复前（当前）：面板调用已删除的 window.ATBActions.release 域——读取请求发不出、保存恒禁用；
// 修复后：读取/保存真实打到 /api/build-publish/config 并回显、落盘一致，失败有业务原因文案。
// 三例当前均为红灯（缺陷未修复），修复后应转绿；断言以 README 预期行为 EXPECT-01/02/04 为依据
//（EXPECT-03 读取失败反馈与重试由既有用例 SC-SETTING-05 覆盖，本轮保留不重复登记）。
// 等待与断言分离：页面状态用 waitForFunction 等可观察完成信号等待（阶段二重绘完成/状态文案落定），
// 结果一律用 node assert 断言——红灯即有效断言红灯（ERR_ASSERTION），不用 Playwright expect 代替断言。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_CONFIG_FILE, i_seedHomepageData, i_INITIAL_CONFIG } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';

// 读取回显的判别种子：当前项目为 App Store（缺陷状态下面板停在默认「不涉及」且禁用，
// 回显断言可判别「读了真实配置」还是「压根没读到」）。
const SEED_CONFIG = { version: 1, revision: 1, productIds: { project: 'demo-product', other: 'other-product' }, releaseTargets: { project: 'app-store', other: 'none' } };

// 可观察完成信号：上架目标面板离开「正在读取上架目标…」加载骨架（阶段二重绘已落定）。
// 读取成功与读取失败两种终态都会移除加载文案，故两种世界都能等到确定的落定点。
function f_waitReleasePanelSettled(f) {
  return f.page.waitForFunction(() => {
    const panel = document.querySelector('.release-target');
    return !!panel && !panel.textContent.includes('正在读取上架目标');
  }, null, { timeout: 20_000 });
}

// 可观察完成信号：面板底部工具条状态文案包含指定文字（保存中结束后的成功/失败反馈已重绘）。
function f_waitStatusText(f, fragment) {
  return f.page.waitForFunction((text) => {
    const status = document.querySelector('.release-target .dep-toolbar [role="status"]');
    return !!status && status.textContent.includes(text);
  }, fragment, { timeout: 20_000 });
}

/** 场景：EXPECT-01 打开设置页「上架目标」面板须真实发出读取请求，回显配置文件当前项目值，保存入口可用。
 * 输入：【文件】配置文件当前项目目标为 App Store、无 ASC 凭据；【界面】打开设置页上架目标面板并刷新。
 * 预期：对该接口恰有两次 GET（官网配置 + 上架目标各自读取）；回显 App Store、ASC 凭据提示出现、保存可用；
 * 全程无「上架目标读取失败」与脚本错误文案；刷新后回显一致。单号：BUG-20261204-010。 */
test('SC-RT-01 上架目标面板真实读取并回显当前项目配置', async function test_SC_RT_01_上架目标面板真实读取并回显当前项目配置(t) {
  // 输入：【文件】判别种子配置；【界面】打开设置页并切入上架目标面板，等面板读取落定。
  const f = await i_openSettings(t, { seed(fs) { fs.writeFileSync(i_CONFIG_FILE, JSON.stringify(SEED_CONFIG)); }, panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  // 预期 1：设置页对该接口恰好两次 GET——缺陷状态下上架目标分区的读取发不出（仅剩官网配置 1 次）
  assert.equal(f.requests('GET', '/api/build-publish/config').length, 2, 'SC-RT-01 读取通道：官网配置与上架目标应各自发出一次 GET /api/build-publish/config');
  // 预期 2：回显配置文件真实值 App Store（缺陷状态停留在默认「不涉及」且禁用）
  assert.equal(await f.page.locator('input[name="releaseTarget"][value="app-store"]').isChecked(), true, 'SC-RT-01 读取回显：单选应回显配置文件中当前项目的 App Store');
  // 预期 3：保存入口可用；凭据缺失提示随读取成功出现
  assert.equal(await f.page.locator('#rtSave').isEnabled(), true, 'SC-RT-01 读取回显：读取成功后保存按钮应可用');
  const panelText = await f.page.locator('.release-target').textContent();
  assert.ok(panelText.includes('未检测到 ASC 凭据'), `SC-RT-01 读取回显：读取成功后应显示 ASC 凭据缺失提示，实际面板文案：${panelText}`);
  // 预期 4：全程无读取失败与脚本错误文案（本缺陷的表象即脚本错误）
  assert.ok(!panelText.includes('上架目标读取失败'), `SC-RT-01 读取回显：面板不得出现读取失败文案，实际面板文案：${panelText}`);
  assert.ok(!panelText.includes('Cannot read properties of undefined'), `SC-RT-01 读取回显：面板不得出现脚本错误，实际面板文案：${panelText}`);
  // 输入：刷新页面重新读取，等面板再次落定
  await f.page.reload();
  await f.page.locator('.release-target').waitFor({ state: 'attached', timeout: 20_000 });
  await f_waitReleasePanelSettled(f);
  // 预期 5：刷新后重新读取并回显一致
  assert.equal(await f.page.locator('input[name="releaseTarget"][value="app-store"]').isChecked(), true, 'SC-RT-01 重新读取：刷新后单选应回显 App Store');
});

/** 场景：EXPECT-02 上架目标保存走真实通道：恰好一次 POST，配置文件仅当前项目键更新，刷新回显一致。
 * 输入：【文件】默认配置（当前项目不涉及、其他项目 App Store）；【界面】打开上架目标面板，选择 App Store 保存并刷新。
 * 预期：保存后状态区显示已保存且按钮恢复；恰好一次 POST；配置文件 releaseTargets 仅当前项目键变为 App Store；
 * 单选保持 App Store；刷新后回显一致。单号：BUG-20261204-010。 */
test('SC-RT-02 上架目标保存真实落盘并刷新回显', async function test_SC_RT_02_上架目标保存真实落盘并刷新回显(t) {
  // 输入：【文件】默认配置；【界面】打开上架目标面板，等读取落定。
  const f = await i_openSettings(t, { seed: i_seedHomepageData, panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  // 前置基线：读取通道正常、当前项目初态为配置文件中的不涉及（缺陷状态下保存按钮恒禁用，在此红灯）
  assert.equal(await f.page.locator('#rtSave').isEnabled(), true, 'SC-RT-02 前置基线：读取成功后保存按钮应可用');
  assert.equal(await f.page.locator('input[name="releaseTarget"][value="none"]').isChecked(), true, 'SC-RT-02 前置基线：当前项目初态应回显配置文件的不涉及');
  // 输入：选择 App Store 并保存，等保存反馈落定
  await f.page.locator('input[name="releaseTarget"][value="app-store"]').check();
  await f.page.locator('#rtSave').click();
  await f_waitStatusText(f, '已保存');
  // 预期 1：状态区确认保存成功，保存按钮恢复可用
  const statusText = await f.page.locator('.release-target .dep-toolbar [role="status"]').textContent();
  assert.ok(statusText.includes('已保存'), `SC-RT-02 保存反馈：保存成功后状态区应显示已保存，实际状态文案：${statusText}`);
  assert.equal(await f.page.locator('#rtSave').isEnabled(), true, 'SC-RT-02 保存反馈：保存完成后保存按钮应恢复可用');
  // 预期 2：恰好一次 POST
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 1, 'SC-RT-02 保存通道：保存应恰好发出一次 POST');
  // 预期 3（独立落盘事实）：配置文件仅当前项目键变化，其他项目键保持
  const saved = JSON.parse(f.environment.fs.readTextFile(i_CONFIG_FILE));
  assert.deepEqual(saved.releaseTargets, { project: 'app-store', other: 'app-store' }, 'SC-RT-02 持久化：仅当前项目键更新为 App Store，其他项目键保持原值');
  assert.equal(await f.page.locator('input[name="releaseTarget"][value="app-store"]').isChecked(), true, 'SC-RT-02 保存反馈：保存后单选应保持 App Store');
  // 输入：刷新页面重新读取，等面板落定
  await f.page.reload();
  await f.page.locator('.release-target').waitFor({ state: 'attached', timeout: 20_000 });
  await f_waitReleasePanelSettled(f);
  // 预期 4：刷新后回显保存后的值（持久化一致）
  assert.equal(await f.page.locator('input[name="releaseTarget"][value="app-store"]').isChecked(), true, 'SC-RT-02 重新读取：刷新后单选应回显已保存的 App Store');
});

/** 场景：EXPECT-04 上架目标保存失败就近反馈业务原因、草稿保留、配置不变，故障解除后重试落盘。
 * 输入：【文件】默认配置（当前项目不涉及）；【网络】保存 POST 一次 400「目录不可用」；【界面】选择 App Store 保存，再重试保存。
 * 预期：状态区显示「保存失败：目录不可用」且不出现脚本错误文案；单选草稿仍为 App Store；配置文件逐项不变；
 * 保存按钮恢复可用；重试成功后配置文件真实更新、共两次 POST。单号：BUG-20261204-010。 */
test('SC-RT-03 上架目标保存失败保留草稿重试落盘', async function test_SC_RT_03_上架目标保存失败保留草稿重试落盘(t) {
  // 输入：【文件】默认配置；【界面】打开上架目标面板，等读取落定。
  const f = await i_openSettings(t, { seed: i_seedHomepageData, panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  // 前置基线（EXPECT-01 读取通道恢复是保存的前提）：读取成功、保存可用、初态不涉及
  assert.equal(await f.page.locator('#rtSave').isEnabled(), true, 'SC-RT-03 前置基线：读取成功后保存按钮应可用（缺陷状态下恒禁用）');
  assert.equal(await f.page.locator('input[name="releaseTarget"][value="none"]').isChecked(), true, 'SC-RT-03 前置基线：当前项目初态应回显配置文件的不涉及');
  // 输入（EXPECT-04）：保存 POST 一次 400「目录不可用」，选择 App Store 并保存，等失败反馈落定
  await f.environment.http.injectFault({ method: 'POST', path: '/api/build-publish/config', status: 400, body: { error: '目录不可用' }, once: true });
  await f.page.locator('input[name="releaseTarget"][value="app-store"]').check();
  await f.page.locator('#rtSave').click();
  await f_waitStatusText(f, '保存失败');
  // 预期 1：失败文案带服务端原因，不得出现脚本错误
  const statusText = await f.page.locator('.release-target .dep-toolbar [role="status"]').textContent();
  assert.ok(statusText.includes('保存失败：目录不可用'), `SC-RT-03 失败反馈：状态区应显示「保存失败：目录不可用」，实际状态文案：${statusText}`);
  const panelText = await f.page.locator('.release-target').textContent();
  assert.ok(!panelText.includes('Cannot read properties of undefined'), `SC-RT-03 失败反馈：保存失败文案不得是脚本错误，实际面板文案：${panelText}`);
  // 预期 2：草稿保留——单选仍为 App Store
  assert.equal(await f.page.locator('input[name="releaseTarget"][value="app-store"]').isChecked(), true, 'SC-RT-03 草稿保留：失败后单选应保持 App Store');
  // 预期 3（独立落盘事实）：配置文件保持操作前原样，不落半截数据
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_CONFIG_FILE)), i_INITIAL_CONFIG, 'SC-RT-03 失败保护：保存失败不能修改配置文件');
  // 预期 4：忙态解除，保存按钮恢复可用，恰好一次 POST
  assert.equal(await f.page.locator('#rtSave').isEnabled(), true, 'SC-RT-03 失败恢复：保存按钮应恢复可用以便重试');
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 1, 'SC-RT-03 请求账本：失败保存应恰好发出一次 POST');
  // 输入：故障已消耗，直接重试保存，等成功反馈落定
  await f.page.locator('#rtSave').click();
  await f_waitStatusText(f, '已保存');
  // 预期 5：重试成功——状态「已保存」，配置文件真实更新，共两次 POST
  const retryStatus = await f.page.locator('.release-target .dep-toolbar [role="status"]').textContent();
  assert.ok(retryStatus.includes('已保存'), `SC-RT-03 重试恢复：重试成功后状态区应显示已保存，实际状态文案：${retryStatus}`);
  const saved = JSON.parse(f.environment.fs.readTextFile(i_CONFIG_FILE));
  assert.deepEqual(saved.releaseTargets, { ...i_INITIAL_CONFIG.releaseTargets, project: 'app-store' }, 'SC-RT-03 重试落盘：仅当前项目键更新为 App Store，其他项目键保持');
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 2, 'SC-RT-03 请求账本：失败一次加重试一次共两次 POST');
});
