// BUG-20261204-010 设置页「上架目标」分区读取与保存通道恢复：黑盒回归用例。
// 修复前（当前）：面板调用已删除的 window.ATBActions.release 域——读取请求发不出、保存恒禁用；
// 修复后：读取/保存真实打到 /api/build-publish/config 并回显、落盘一致，失败有业务原因文案。
// 三例当前均为红灯（缺陷未修复），修复后应转绿；断言以 README 预期行为 EXPECT-01/02/04 为依据
//（EXPECT-03 读取失败反馈与重试由既有用例 SC-SETTING-05 覆盖，本轮保留不重复登记）。
// 等待与断言分离：页面状态用 waitForFunction 等可观察完成信号等待（阶段二重绘完成/状态文案落定），
// 结果一律用 node assert 断言——红灯即有效断言红灯（ERR_ASSERTION），不用 Playwright expect 代替断言。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_CONFIG_FILE, i_seedHomepageData, i_INITIAL_CONFIG, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_openSettings, i_switchSettingsPanel } from '../../lib/setting_util.mjs';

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
 * 预期：对该接口恰有一次 GET（上架目标读取；官网配置读取随 REQ-20261210-006 页面下线移除）；
 * 回显 App Store、ASC 凭据提示出现、保存可用；全程无「上架目标读取失败」与脚本错误文案；刷新后回显一致。
 * 单号：BUG-20261204-010；单号：REQ-20261210-006（读取次数预期 2→1）。 */
test('SC-RT-01 上架目标面板真实读取并回显当前项目配置', async function test_SC_RT_01_上架目标面板真实读取并回显当前项目配置(t) {
  // 输入：【文件】判别种子配置；【界面】打开设置页并切入上架目标面板，等面板读取落定。
  const f = await i_openSettings(t, { seed(fs) { fs.writeFileSync(i_CONFIG_FILE, JSON.stringify(SEED_CONFIG)); }, panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  // 预期 1：设置页对该接口恰好一次 GET——上架目标读取（当前官网面板仍多发一次，红灯）
  assert.equal(f.requests('GET', '/api/build-publish/config').length, 1, 'SC-RT-01 读取通道：设置页应只发出上架目标的一次 GET /api/build-publish/config（官网配置读取已随页面下线移除）');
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

// ---------- QA 补充用例（BUG-20261204-010，SC-RT-04～11）：对照 EXPECT-01～04 补空态、重试、忙态、
// 草稿与迟到读取等路径分支；只经 i_openSettings 装配环境（内存卷 + lite-server / lite-http 故障注入），
// 用例内闸门与故障由夹具按例清理，不 Mock 业务函数。expect.poll 只用于等待可观察完成信号，结果一律 assert。

const f_RADIO = (page, value) => page.locator(`input[name="releaseTarget"][value="${value}"]`);
const f_STATUS = (page) => page.locator('.release-target .dep-toolbar [role="status"]');
// 可观察完成信号：状态区文案离开指定片段（「重新读取」点击后重绘发生在读取完成之后，
// 点击后 DOM 仍是旧失败态，不能以「不在加载中」判定落定）。
function f_waitStatusLeaves(f, fragment) {
  return f.page.waitForFunction((text) => {
    const status = document.querySelector('.release-target .dep-toolbar [role="status"]');
    return !!status && !status.textContent.includes(text);
  }, fragment, { timeout: 20_000 });
}
const f_CONFIG = (f) => JSON.parse(f.environment.fs.readTextFile(i_CONFIG_FILE));

/** 场景：EXPECT-01 空态——发布配置文件不存在时读取回默认「不涉及」，不报错、不产生写请求。
 * 输入：【文件】不播种发布配置文件；【界面】打开上架目标面板。
 * 预期：读取成功（该接口一次 GET；官网配置读取随 REQ-20261210-006 页面下线移除）、回显不涉及、保存可用、
 * 无读取失败与脚本错误文案、零 POST。单号：BUG-20261204-010；单号：REQ-20261210-006（读取次数预期 2→1）。 */
test('SC-RT-04 无配置文件时读取回默认不涉及且不报错', async function test_SC_RT_04_无配置文件时读取回默认不涉及且不报错(t) {
  // 输入：【文件】不播种配置文件；【界面】打开上架目标面板，等读取落定
  const f = await i_openSettings(t, { panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  // 预期 1：读取请求真实发出且成功落定——回显默认不涉及、保存可用（当前官网面板仍多发一次，红灯）
  assert.equal(f.requests('GET', '/api/build-publish/config').length, 1, 'SC-RT-04 空态：设置页应对该接口发出上架目标的一次 GET（官网配置读取已随页面下线移除）');
  assert.equal(await f_RADIO(f.page, 'none').isChecked(), true, 'SC-RT-04 空态：无配置文件时应回显默认「不涉及」');
  assert.equal(await f.page.locator('#rtSave').isEnabled(), true, 'SC-RT-04 空态：读取成功后保存按钮应可用');
  // 预期 2：空态不是错误——不得出现读取失败、重新读取入口与脚本错误文案
  const panelText = await f.page.locator('.release-target').textContent();
  assert.ok(!panelText.includes('上架目标读取失败'), `SC-RT-04 空态：无配置文件不得显示读取失败，实际面板文案：${panelText}`);
  assert.ok(!panelText.includes('Cannot read properties of undefined'), `SC-RT-04 空态：不得出现脚本错误，实际面板文案：${panelText}`);
  assert.equal(await f.page.locator('#rtRetry').count(), 0, 'SC-RT-04 空态：读取成功时不应出现「重新读取」按钮');
  // 预期 3：读取只读不写
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 0, 'SC-RT-04 空态：读取不得产生写请求');
});

/** 场景：EXPECT-03 读取故障持续期间反复点「重新读取」——每次重试都真实重读并继续显示服务端原因，恢复后一次重试即回显。
 * 输入：【网络】该接口 GET 持续 503「目标不可读」；【界面】打开面板、点两次重新读取，清除故障后再点一次。
 * 预期：失败态文案恒为「上架目标读取失败：目标不可读」且无脚本错误；单选与保存禁用；每次重试恰增一次 GET
 *（打开设置页对该接口恰一次 GET；官网配置读取随 REQ-20261210-006 页面下线移除）；
 * 故障解除后重试回显配置文件真实值、保存恢复可用；全程零 POST、配置文件逐项不变。
 * 单号：BUG-20261204-010；单号：REQ-20261210-006（读取次数预期 2→1）。 */
test('SC-RT-05 读取故障持续时反复重新读取保持失败态且解除后恢复', async function test_SC_RT_05_读取故障持续时反复重新读取保持失败态且解除后恢复(t) {
  // 输入：【文件】当前项目为 App Store 的判别种子；【网络】GET 持续 503；【界面】打开面板
  const f = await i_openSettings(t, { seed(fs) { fs.writeFileSync(i_CONFIG_FILE, JSON.stringify(SEED_CONFIG)); }, faults: [{ method: 'GET', path: '/api/build-publish/config', status: 503, body: { error: '目标不可读' } }], panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  // 预期 1：失败态——服务端原因、无脚本错误、入口禁用
  const f_assertFailedState = async (step) => {
    const statusText = await f_STATUS(f.page).textContent();
    assert.ok(statusText.includes('上架目标读取失败：目标不可读'), `SC-RT-05 ${step}：状态区应显示带服务端原因的读取失败文案，实际：${statusText}`);
    assert.ok(!statusText.includes('Cannot read properties of undefined'), `SC-RT-05 ${step}：失败文案不得是脚本错误，实际：${statusText}`);
    assert.equal(await f.page.locator('#rtSave').isEnabled(), false, `SC-RT-05 ${step}：读取失败时保存按钮应禁用`);
    assert.equal(await f_RADIO(f.page, 'none').isEnabled(), false, `SC-RT-05 ${step}：读取失败时单选应禁用`);
    assert.equal(await f_RADIO(f.page, 'app-store').isEnabled(), false, `SC-RT-05 ${step}：读取失败时单选应禁用`);
  };
  await f_assertFailedState('首次失败');
  // 预期 2：打开设置页对该接口恰好一次 GET（当前官网读取仍在，红灯）
  assert.equal(f.requests('GET', '/api/build-publish/config').length, 1, 'SC-RT-05 首次失败：设置页应对该接口只发出上架目标的一次 GET（官网配置读取已随页面下线移除）');
  // 输入：故障持续期间连点两次「重新读取」
  for (const round of [1, 2]) {
    await f.page.locator('#rtRetry').click();
    await expect.poll(() => f.requests('GET', '/api/build-publish/config').length, { message: `SC-RT-05 第 ${round} 次重试：应补发一次读取` }).toBe(1 + round);
    // 预期 3：每次重试真实重读一次，仍是同一服务端原因，不退化成脚本错误
    assert.equal(f.requests('GET', '/api/build-publish/config').length, 1 + round, `SC-RT-05 第 ${round} 次重试：应恰好补发一次 GET`);
    await f_assertFailedState(`第 ${round} 次重试`);
  }
  // 输入：故障解除后再点一次「重新读取」
  f.clearFaults();
  await f.page.locator('#rtRetry').click();
  await f_waitStatusLeaves(f, '目标不可读');
  // 预期 4：恢复——回显配置文件真实值、保存可用、失败入口消失
  assert.equal(f.requests('GET', '/api/build-publish/config').length, 4, 'SC-RT-05 恢复：故障解除后的重试应恰好补发一次 GET');
  assert.equal(await f_RADIO(f.page, 'app-store').isChecked(), true, 'SC-RT-05 恢复：重试成功后应回显配置文件中的 App Store');
  assert.equal(await f.page.locator('#rtSave').isEnabled(), true, 'SC-RT-05 恢复：重试成功后保存按钮应恢复可用');
  assert.equal(await f.page.locator('#rtRetry').count(), 0, 'SC-RT-05 恢复：读取成功后「重新读取」按钮应消失');
  const recoveredText = await f.page.locator('.release-target').textContent();
  assert.ok(!recoveredText.includes('上架目标读取失败'), `SC-RT-05 恢复：面板不得残留读取失败文案，实际：${recoveredText}`);
  // 预期 4：重试只读不写，配置文件逐项不变
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 0, 'SC-RT-05 恢复：重试全程不得产生写请求');
  assert.deepEqual(f_CONFIG(f), SEED_CONFIG, 'SC-RT-05 恢复：读取重试不得修改配置文件');
});

/** 场景：EXPECT-02 保存忙态——请求在途时按钮显示「保存中…」并禁用、单选禁用，完成后回到正常态。
 * 输入：【网络】挂起当前项目的保存回包；【界面】选择 App Store 并保存，放行回包。
 * 预期：在途期间按钮文字为「保存中…」且禁用、两个单选禁用、恰一次 POST；放行后按钮文字恢复「保存」并可用、
 * 状态「已保存」、配置文件仅当前项目键更新。单号：BUG-20261204-010。 */
test('SC-RT-06 保存忙态按钮显示保存中并禁用完成后恢复', async function test_SC_RT_06_保存忙态按钮显示保存中并禁用完成后恢复(t) {
  // 输入：【文件】默认配置；【界面】打开上架目标面板，等读取落定
  const f = await i_openSettings(t, { seed: i_seedHomepageData, panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  // 输入：【网络】挂起保存回包；选择 App Store 并保存
  const gate = Promise.withResolvers();
  const remove = f.environment.http.injectFault({ method: 'POST', path: '/api/build-publish/config', query: { project: i_PROJECT_ROOT }, phase: 'response', wait: gate.promise, once: true });
  try {
    await f_RADIO(f.page, 'app-store').check();
    await f.page.locator('#rtSave').click();
    // 预期 1：忙态——按钮「保存中…」且禁用、单选禁用、请求已发出恰一次
    await expect.poll(() => f.requests('POST', '/api/build-publish/config').length, { message: 'SC-RT-06 忙态：保存请求应已发出' }).toBe(1);
    assert.equal(await f.page.locator('#rtSave').textContent(), '保存中…', 'SC-RT-06 忙态：保存期间按钮文字应显示「保存中…」');
    assert.equal(await f.page.locator('#rtSave').isEnabled(), false, 'SC-RT-06 忙态：保存期间按钮应禁用');
    assert.equal(await f_RADIO(f.page, 'app-store').isEnabled(), false, 'SC-RT-06 忙态：保存期间单选应禁用');
    assert.equal(await f_RADIO(f.page, 'none').isEnabled(), false, 'SC-RT-06 忙态：保存期间单选应禁用');
    assert.equal(await f_RADIO(f.page, 'app-store').isChecked(), true, 'SC-RT-06 忙态：保存期间单选应保持所选 App Store');
    // 输入：放行回包
    gate.resolve();
    await f_waitStatusText(f, '已保存');
    // 预期 2：完成后回到正常态并真实落盘
    assert.equal(await f.page.locator('#rtSave').textContent(), '保存', 'SC-RT-06 完成：保存结束后按钮文字应恢复「保存」');
    assert.equal(await f.page.locator('#rtSave').isEnabled(), true, 'SC-RT-06 完成：保存结束后按钮应恢复可用');
    assert.equal(f.requests('POST', '/api/build-publish/config').length, 1, 'SC-RT-06 完成：保存应恰好一次 POST');
    assert.deepEqual(f_CONFIG(f).releaseTargets, { project: 'app-store', other: 'app-store' }, 'SC-RT-06 完成：仅当前项目键更新为 App Store');
  } finally { gate.resolve(); remove(); }
});

/** 场景：EXPECT-04 保存失败后用户改了草稿再重试——重试按最新草稿落盘，旧失败反馈清除。
 * 输入：【网络】保存 POST 一次 400「目录不可用」；【界面】选 App Store 保存失败 → 改选「不涉及」→ 再保存。
 * 预期：首次失败显示「保存失败：目录不可用」、配置不变；改选后重试的 POST 载荷为新草稿 none、恰两次 POST；
 * 状态「已保存」、失败文案清除、配置文件当前项目键按存储口径清除（none 不落盘）、其他键不变、刷新回显不涉及。单号：BUG-20261204-010。 */
test('SC-RT-07 保存失败后更改草稿重试按新草稿落盘', async function test_SC_RT_07_保存失败后更改草稿重试按新草稿落盘(t) {
  // 输入：【文件】默认配置（当前项目不涉及、其他项目 App Store）；【界面】打开面板
  const f = await i_openSettings(t, { seed: i_seedHomepageData, panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  // 输入：保存一次 400；选 App Store 保存失败
  await f.environment.http.injectFault({ method: 'POST', path: '/api/build-publish/config', status: 400, body: { error: '目录不可用' }, once: true });
  await f_RADIO(f.page, 'app-store').check();
  await f.page.locator('#rtSave').click();
  await f_waitStatusText(f, '保存失败');
  assert.ok((await f_STATUS(f.page).textContent()).includes('保存失败：目录不可用'), 'SC-RT-07 首次失败：状态区应显示「保存失败：目录不可用」');
  assert.deepEqual(f_CONFIG(f), i_INITIAL_CONFIG, 'SC-RT-07 首次失败：保存失败不能修改配置文件');
  // 输入：更改草稿为「不涉及」后重试保存
  await f_RADIO(f.page, 'none').check();
  assert.equal(await f_RADIO(f.page, 'none').isChecked(), true, 'SC-RT-07 改草稿：失败后仍可改选目标');
  await f.page.locator('#rtSave').click();
  await f_waitStatusText(f, '已保存');
  // 预期 1：重试载荷是最新草稿 none，恰两次 POST
  const posts = f.requests('POST', '/api/build-publish/config');
  assert.equal(posts.length, 2, 'SC-RT-07 重试：失败一次加重试一次共两次 POST');
  const body = posts[1].body;
  assert.deepEqual(typeof body === 'string' ? JSON.parse(body) : body, { releaseTarget: 'none' }, `SC-RT-07 重试：重试保存的载荷应为最新草稿 none，实际：${JSON.stringify(body)}`);
  // 预期 2：成功反馈替换失败反馈，落盘与草稿一致
  const statusText = await f_STATUS(f.page).textContent();
  assert.ok(statusText.includes('已保存'), `SC-RT-07 重试：成功后状态区应显示已保存，实际：${statusText}`);
  assert.ok(!statusText.includes('保存失败'), `SC-RT-07 重试：成功后不得残留保存失败文案，实际：${statusText}`);
  // 存储口径（build-publish-store：none 不落盘、清除项目映射回到默认）：当前项目键被清除，其他键不变；刷新回显一致
  assert.deepEqual(f_CONFIG(f).releaseTargets, { other: 'app-store' }, 'SC-RT-07 重试：按新草稿 none 保存后当前项目键应清除，其他键不变');
  await f.page.reload();
  await f.page.locator('.release-target').waitFor({ state: 'attached', timeout: 20_000 });
  await f_waitReleasePanelSettled(f);
  assert.equal(await f_RADIO(f.page, 'none').isChecked(), true, 'SC-RT-07 重试：刷新后应回显已保存的不涉及');
  assert.equal(await f.page.locator('#rtSave').isEnabled(), true, 'SC-RT-07 重试：保存完成后按钮应可用');
});

/** 场景：EXPECT-01/02 未保存草稿只停在界面——改选后不自动落盘，刷新后回显配置文件真实值。
 * 输入：【界面】改选 App Store 但不点保存，然后刷新页面。
 * 预期：改选后状态区提示「有未保存的更改」、零 POST、配置文件逐项不变；刷新后回显配置文件的不涉及。单号：BUG-20261204-010。 */
test('SC-RT-08 未保存草稿不落盘且刷新后回显配置文件真实值', async function test_SC_RT_08_未保存草稿不落盘且刷新后回显配置文件真实值(t) {
  // 输入：【文件】默认配置；【界面】打开面板，改选 App Store 不保存
  const f = await i_openSettings(t, { seed: i_seedHomepageData, panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  await f_RADIO(f.page, 'app-store').check();
  await f_waitStatusText(f, '有未保存的更改');
  // 预期 1：草稿只在界面
  assert.equal(await f_RADIO(f.page, 'app-store').isChecked(), true, 'SC-RT-08 草稿：改选后单选应为 App Store');
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 0, 'SC-RT-08 草稿：改选不得自动保存');
  assert.deepEqual(f_CONFIG(f), i_INITIAL_CONFIG, 'SC-RT-08 草稿：未保存的改选不得修改配置文件');
  // 输入：刷新页面重新读取
  await f.page.reload();
  await f.page.locator('.release-target').waitFor({ state: 'attached', timeout: 20_000 });
  await f_waitReleasePanelSettled(f);
  // 预期 2：刷新后回显配置文件真实值
  assert.equal(await f_RADIO(f.page, 'none').isChecked(), true, 'SC-RT-08 刷新：未保存草稿不应落盘，刷新后应回显配置文件的不涉及');
  assert.equal(await f_RADIO(f.page, 'app-store').isChecked(), false, 'SC-RT-08 刷新：未保存的 App Store 草稿不应被回显');
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 0, 'SC-RT-08 刷新：全程不得产生写请求');
});

/** 场景：EXPECT-02 不改目标直接保存——按当前回显值真实发一次 POST，其他项目与文件其余字段不变。
 * 输入：【界面】打开面板后不改选直接点「保存」。
 * 预期：恰一次 POST 且载荷为配置文件当前值 none；状态「已保存」；当前项目键按存储口径清除（none 不落盘）、其他项目键不变、
 * 配置文件其余字段逐项不变。单号：BUG-20261204-010。 */
test('SC-RT-09 不改目标直接保存按当前值落盘且内容不变', async function test_SC_RT_09_不改目标直接保存按当前值落盘且内容不变(t) {
  // 输入：【文件】默认配置；【界面】打开面板后直接点保存
  const f = await i_openSettings(t, { seed: i_seedHomepageData, panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  await f.page.locator('#rtSave').click();
  await f_waitStatusText(f, '已保存');
  // 预期：恰一次 POST、载荷为当前值、状态已保存、配置不变
  const posts = f.requests('POST', '/api/build-publish/config');
  assert.equal(posts.length, 1, 'SC-RT-09 同值保存：应恰好一次 POST');
  const body = posts[0].body;
  assert.deepEqual(typeof body === 'string' ? JSON.parse(body) : body, { releaseTarget: 'none' }, `SC-RT-09 同值保存：载荷应为当前值 none，实际：${JSON.stringify(body)}`);
  assert.ok((await f_STATUS(f.page).textContent()).includes('已保存'), 'SC-RT-09 同值保存：状态区应显示已保存');
  // 存储口径（none 不落盘、清除项目映射）：种子里的 project:'none' 被清除，其他键不变；文件其余字段逐项不变
  const { releaseTargets, ...rest } = f_CONFIG(f);
  const { releaseTargets: seedTargets, ...seedRest } = i_INITIAL_CONFIG;
  assert.deepEqual(releaseTargets, { other: 'app-store' }, 'SC-RT-09 同值保存：按当前值 none 保存后当前项目键应清除，其他键不变');
  assert.deepEqual(rest, seedRest, 'SC-RT-09 同值保存：配置文件其余字段应逐项不变');
});

/** 场景：同一项目内离开设置页再回来会重新读取；较早那次读取迟到的失败回包不得覆盖新一轮读取成功的结果。
 * 输入：【网络】挂起首轮读取回包并改为 503「迟到的读取失败」；【界面】打开设置页 → 离开 → 重新进入（第二轮读取正常）→ 放行首轮回包。
 * 预期：重入后真实重读一次（共两次 GET；每次打开设置一次，官网配置读取随 REQ-20261210-006 页面下线移除）、
 * 回显配置文件的不涉及、保存可用；首轮迟到失败落定后仍无读取失败文案、「重新读取」不出现、保存可用；全程零 POST。
 * 单号：BUG-20261204-010；单号：REQ-20261210-006（读取次数预期 4→2）。 */
test('SC-RT-10 同项目重入设置后迟到的读取失败不覆盖新结果', async function test_SC_RT_10_同项目重入设置后迟到的读取失败不覆盖新结果(t) {
  // 输入：【文件】默认配置；【网络】首轮读取回包挂起并改为 503；【界面】打开设置页
  const gate = Promise.withResolvers();
  const f = await i_openSettings(t, { seed: i_seedHomepageData, panel: '上架目标', faults: [{ method: 'GET', path: '/api/build-publish/config', phase: 'response', wait: gate.promise, status: 503, body: { error: '迟到的读取失败' }, once: true }] });
  try {
    // 输入：离开设置页再重新进入——新一轮读取不受故障影响（once 已被首轮领取）
    await f.page.locator('[data-view="commands"]').first().click();
    await f.page.getByRole('button', { name: '设置', exact: true }).click();
    await f.page.locator('#settingsView').waitFor({ state: 'visible', timeout: 20_000 });
    await i_switchSettingsPanel(f.page, '上架目标');
    await f_waitReleasePanelSettled(f);
    // 预期 1：新一轮读取成功（当前官网读取仍在，红灯）
    assert.equal(f.requests('GET', '/api/build-publish/config').length, 2, 'SC-RT-10 重入：重入设置页应只新增上架目标的一次读取（共两次；官网配置读取已随页面下线移除）');
    assert.equal(await f_RADIO(f.page, 'none').isChecked(), true, 'SC-RT-10 重入：新一轮读取应回显配置文件的不涉及');
    assert.equal(await f.page.locator('#rtSave').isEnabled(), true, 'SC-RT-10 重入：新一轮读取成功后保存应可用');
    // 输入：放行首轮迟到回包，等账本记到回包
    gate.resolve();
    await expect.poll(() => f.requests('GET', '/api/build-publish/config').filter(r => r.response).length, { message: 'SC-RT-10 迟到回包：首轮读取回包应已落账' }).toBe(2);
    // 预期 2：迟到的失败不覆盖新结果
    const panelText = await f.page.locator('.release-target').textContent();
    assert.ok(!panelText.includes('上架目标读取失败'), `SC-RT-10 迟到隔离：迟到的失败回包不得覆盖已成功的读取，实际面板文案：${panelText}`);
    assert.ok(!panelText.includes('迟到的读取失败'), `SC-RT-10 迟到隔离：不得显示旧一轮的失败原因，实际面板文案：${panelText}`);
    assert.equal(await f.page.locator('#rtRetry').count(), 0, 'SC-RT-10 迟到隔离：读取已成功时不应出现「重新读取」按钮');
    assert.equal(await f.page.locator('#rtSave').isEnabled(), true, 'SC-RT-10 迟到隔离：迟到的失败不得禁用保存');
    assert.equal(await f_RADIO(f.page, 'none').isChecked(), true, 'SC-RT-10 迟到隔离：迟到的失败不得改动已回显的目标');
    assert.equal(f.requests('POST', '/api/build-publish/config').length, 0, 'SC-RT-10 迟到隔离：全程不得产生写请求');
  } finally { gate.resolve(); }
});

/** 场景：EXPECT-04 保存失败后点「重新读取」——放弃草稿回到配置文件真实值并清除失败反馈，不产生写请求。
 * 输入：【网络】保存 POST 一次 400「目录不可用」；【界面】选 App Store 保存失败 → 点「重新读取」。
 * 预期：失败后出现「重新读取」按钮；点击后恰增一次 GET、POST 仍为一次；状态区不再显示保存失败；
 * 单选回显配置文件的不涉及；保存可用；配置文件逐项不变。单号：BUG-20261204-010。 */
test('SC-RT-11 保存失败后重新读取回到已落盘值并清除失败反馈', async function test_SC_RT_11_保存失败后重新读取回到已落盘值并清除失败反馈(t) {
  // 输入：【文件】默认配置；【界面】打开面板
  const f = await i_openSettings(t, { seed: i_seedHomepageData, panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  const readsBefore = f.requests('GET', '/api/build-publish/config').length;
  // 输入：保存一次 400；选 App Store 保存失败
  await f.environment.http.injectFault({ method: 'POST', path: '/api/build-publish/config', status: 400, body: { error: '目录不可用' }, once: true });
  await f_RADIO(f.page, 'app-store').check();
  await f.page.locator('#rtSave').click();
  await f_waitStatusText(f, '保存失败');
  assert.equal(await f.page.locator('#rtRetry').count(), 1, 'SC-RT-11 失败态：保存失败后应出现「重新读取」按钮');
  // 输入：点「重新读取」放弃草稿
  await f.page.locator('#rtRetry').click();
  await f_waitStatusLeaves(f, '保存失败');
  await expect.poll(() => f.requests('GET', '/api/build-publish/config').length, { message: 'SC-RT-11 重新读取：应补发一次读取' }).toBe(readsBefore + 1);
  // 预期：回到已落盘值、失败反馈清除、只读不写
  assert.equal(await f_RADIO(f.page, 'none').isChecked(), true, 'SC-RT-11 重新读取：应回显配置文件已落盘的不涉及');
  assert.equal(await f_RADIO(f.page, 'app-store').isChecked(), false, 'SC-RT-11 重新读取：未保存的草稿不应继续回显');
  const statusText = await f_STATUS(f.page).textContent();
  assert.ok(!statusText.includes('保存失败'), `SC-RT-11 重新读取：重新读取后不应残留保存失败文案，实际：${statusText}`);
  assert.equal(await f.page.locator('#rtRetry').count(), 0, 'SC-RT-11 重新读取：读取成功后「重新读取」按钮应消失');
  assert.equal(await f.page.locator('#rtSave').isEnabled(), true, 'SC-RT-11 重新读取：重新读取成功后保存应可用');
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 1, 'SC-RT-11 重新读取：重新读取不得产生写请求');
  assert.deepEqual(f_CONFIG(f), i_INITIAL_CONFIG, 'SC-RT-11 重新读取：配置文件应逐项不变');
});
