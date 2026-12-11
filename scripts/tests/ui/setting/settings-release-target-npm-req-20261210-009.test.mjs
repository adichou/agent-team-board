// REQ-20261210-009 设置「上架目标」增加 NPM：黑盒用例（分析阶段红灯登记，实现前应失败）。
// 覆盖：npm 已配置项目的默认选中与锁定（SC-01/02）、保存落盘与刷新回显（SC-03）、未配置项目
// 的代创建提示与引导（SC-04/05）、坏 package.json 按未配置处理（SC-07）、取消 / 失败重试 /
// 在途防重复三类异常分支（SC-08/09/10）。SC-06（非 js 项目无 NPM）为护栏边界，不登记用例。
// 入口：ui 分区——经 i_openSettings → i_openBoard 装配（spawn `atb serve` + 浏览器导航首页），
// 内存卷播种项目 package.json 与全局发布配置；等待与断言分离（waitForFunction / expect.poll
// 只做可观察完成信号等待），结果一律 node assert 断言——红灯即有效断言红灯（ERR_ASSERTION）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_CONFIG_FILE, i_INITIAL_CONFIG, i_PROJECT_ROOT, i_seedHomepageData } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';

const f_NPM_REGISTRY = 'https://registry.example.test/';
const f_RADIO = (page, value) => page.locator(`input[name="releaseTarget"][value="${value}"]`);
const f_REQUIREMENTS_DIR = `${i_BOARD_ROOT}/data/requirements`;
// 生产单号日期戳取真实当天（scripts/lib/core.mjs f_reserveItemDir 按日重置计数器），不可硬断言
// 具体单号——状态文件路径按运行时捕获的真实单号构造。
const f_STATUS_FILE = (id) => `${i_BOARD_ROOT}/runtime/status/${id}.json`;
const f_CONFIG = (f) => JSON.parse(f.environment.fs.readTextFile(i_CONFIG_FILE));

// 播种：全局发布配置（i_seedHomepageData）+ 项目根 package.json（npm 发布配置识别的事实源）。
function f_seedWithPackage(seedPkg) {
  return (fs) => {
    i_seedHomepageData(fs);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify(seedPkg));
  };
}
// 播种：全局发布配置当前项目已存 App Store（历史映射判别）+ package.json 已配置 npm 发布。
function f_seedNpmWithStoredAppStore(fs) {
  i_seedHomepageData(fs);
  fs.writeFileSync(i_CONFIG_FILE, JSON.stringify({ ...i_INITIAL_CONFIG, releaseTargets: { project: 'app-store', other: 'none' } }));
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo', version: '0.1.0', publishConfig: { registry: f_NPM_REGISTRY } }));
}
// 播种：全局发布配置 + package.json 内容自定义（坏清单等形态）。
function f_seedRawPackage(content) {
  return (fs) => {
    i_seedHomepageData(fs);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, content);
  };
}

// 可观察完成信号：上架目标面板离开「正在读取上架目标…」加载骨架（阶段二重绘已落定）。
function f_waitReleasePanelSettled(f) {
  return f.page.waitForFunction(() => {
    const panel = document.querySelector('.release-target');
    return !!panel && !panel.textContent.includes('正在读取上架目标');
  }, null, { timeout: 20_000 });
}
// 可观察完成信号：面板底部工具条状态文案包含指定文字（保存反馈已重绘）。
function f_waitStatusText(f, fragment) {
  return f.page.waitForFunction((text) => {
    const status = document.querySelector('.release-target .dep-toolbar [role="status"]');
    return !!status && status.textContent.includes(text);
  }, fragment, { timeout: 20_000 });
}
// 可观察完成信号：面板出现包含指定文字的内容（代创建提示 / 成功单号 / 失败原因）。
function f_waitPanelText(f, fragment) {
  return f.page.waitForFunction((text) => {
    const panel = document.querySelector('.release-target');
    return !!panel && panel.textContent.includes(text);
  }, fragment, { timeout: 20_000 });
}
// 可观察完成信号 + 动态读取：代创建成功回执（「已创建需求条目 <单号>」）落定后，从面板捕获
// 真实单号（生产单号日期戳取真实当天，期望只能动态获取；调用方再以该单号断言落盘事实）。
async function f_waitCreatedId(f) {
  await f.page.waitForFunction(() => {
    const panel = document.querySelector('.release-target');
    return !!panel && /已创建需求条目 REQ-\d{8}-\d{3}/.test(panel.textContent);
  }, null, { timeout: 20_000 });
  const panelText = await f.page.locator('.release-target').textContent();
  const matched = panelText.match(/已创建需求条目 (REQ-\d{8}-\d{3})/);
  return matched[1];
}

/** 场景：SC-01 已配置 npm 发布的项目打开「上架目标」面板，NPM 默认选中且其他选项锁定（页面黑盒）。
 * 输入：【文件】发布配置当前项目不涉及 + 项目根 package.json 配置 name 与 publishConfig.registry；【界面】打开设置页上架目标面板并等读取落定。
 * 预期：NPM 选项存在且默认选中；App Store 与不涉及禁用；保存可用；面板显示锁定原因说明；无读取失败与脚本错误文案。单号：REQ-20261210-009。 */
test('SC-01 已配置npm项目默认选中NPM并锁定其他选项', async function test_SC_01_已配置npm项目默认选中NPM并锁定其他选项(t) {
  // 输入：【文件】发布配置（当前项目不涉及）+ 已配置 npm 发布的 package.json；【界面】打开上架目标面板。
  const f = await i_openSettings(t, { seed: f_seedWithPackage({ name: 'demo', version: '0.1.0', publishConfig: { registry: f_NPM_REGISTRY } }), panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  // 预期 1：NPM 选项存在且默认选中（本单新行为；未实现时此断言红灯）
  assert.equal(await f_RADIO(f.page, 'npm').count(), 1, 'SC-01 锁定默认：已配置 npm 发布的项目应出现 NPM 单选项');
  assert.equal(await f_RADIO(f.page, 'npm').isChecked(), true, 'SC-01 锁定默认：NPM 应默认选中');
  // 预期 2：其他选项禁用不可改选（不允许修改为其他）
  assert.equal(await f_RADIO(f.page, 'app-store').isEnabled(), false, 'SC-01 锁定默认：App Store 应禁用');
  assert.equal(await f_RADIO(f.page, 'none').isEnabled(), false, 'SC-01 锁定默认：不涉及应禁用');
  // 预期 3：保存入口可用，面板出现锁定原因说明
  assert.equal(await f.page.locator('#rtSave').isEnabled(), true, 'SC-01 锁定默认：保存按钮应可用');
  const panelText = await f.page.locator('.release-target').textContent();
  assert.ok(panelText.includes('已检测到 package.json'), `SC-01 锁定说明：面板应显示锁定原因说明，实际面板文案：${panelText}`);
  // 预期 4：无读取失败与脚本错误文案
  assert.ok(!panelText.includes('上架目标读取失败'), `SC-01 反馈：不得出现读取失败文案，实际面板文案：${panelText}`);
  assert.ok(!panelText.includes('Cannot read properties'), `SC-01 反馈：不得出现脚本错误，实际面板文案：${panelText}`);
});

/** 场景：SC-02 已配置 npm 发布但全局配置存有旧映射（App Store）时，仍按 NPM 显示并锁定（页面黑盒）。
 * 输入：【文件】发布配置当前项目已存 app-store + package.json 已配置 npm 发布；【界面】打开上架目标面板。
 * 预期：默认选中 NPM 且锁定；历史存储的 App Store 不回显为当前选择。单号：REQ-20261210-009。 */
test('SC-02 已配置npm项目忽略历史存储映射锁定NPM', async function test_SC_02_已配置npm项目忽略历史存储映射锁定NPM(t) {
  // 输入：【文件】当前项目历史映射 app-store + 已配置 npm 发布的 package.json；【界面】打开上架目标面板。
  const f = await i_openSettings(t, { seed: f_seedNpmWithStoredAppStore, panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  // 预期 1：npm 配置就绪优先于历史存储映射——默认选中 NPM（未实现时此断言红灯）
  assert.equal(await f_RADIO(f.page, 'npm').count(), 1, 'SC-02 优先级：已配置项目应出现 NPM 单选项');
  assert.equal(await f_RADIO(f.page, 'npm').isChecked(), true, 'SC-02 优先级：npm 配置就绪应默认选中 NPM');
  assert.equal(await f_RADIO(f.page, 'app-store').isChecked(), false, 'SC-02 优先级：历史存储的 App Store 不应回显为当前选择');
  // 预期 2：仍处于锁定态
  assert.equal(await f_RADIO(f.page, 'app-store').isEnabled(), false, 'SC-02 锁定：App Store 应禁用');
  assert.equal(await f_RADIO(f.page, 'none').isEnabled(), false, 'SC-02 锁定：不涉及应禁用');
});

/** 场景：SC-03 锁定项目保存上架目标，NPM 真实落盘并刷新回显（页面黑盒 + 配置文件独立观测）。
 * 输入：【文件】当前项目历史映射 app-store + 已配置 npm 发布的 package.json；【界面】打开面板点保存，再刷新页面。
 * 预期：恰一次 POST 载荷 npm；配置文件仅当前项目键更新为 npm；刷新回显 NPM 且仍锁定。单号：REQ-20261210-009。 */
test('SC-03 锁定项目保存NPM目标落盘并刷新回显', async function test_SC_03_锁定项目保存NPM目标落盘并刷新回显(t) {
  // 输入：【文件】当前项目历史映射 app-store + 已配置 npm 发布的 package.json；【界面】打开上架目标面板。
  const f = await i_openSettings(t, { seed: f_seedNpmWithStoredAppStore, panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  // 前置判别（本单新行为；未实现时此断言红灯）
  assert.equal(await f_RADIO(f.page, 'npm').count(), 1, 'SC-03 前置：已配置项目应出现 NPM 单选项');
  assert.equal(await f_RADIO(f.page, 'npm').isChecked(), true, 'SC-03 前置：默认应选中 NPM');
  // 输入：点保存，等保存反馈落定
  await f.page.locator('#rtSave').click();
  await f_waitStatusText(f, '已保存');
  // 预期 1：恰一次 POST，载荷为 npm
  const posts = f.requests('POST', '/api/build-publish/config');
  assert.equal(posts.length, 1, 'SC-03 保存通道：应恰好一次 POST');
  const body = posts[0].body;
  assert.deepEqual(typeof body === 'string' ? JSON.parse(body) : body, { releaseTarget: 'npm' }, `SC-03 保存载荷：应为 npm，实际：${JSON.stringify(body)}`);
  // 预期 2（独立落盘事实）：配置文件仅当前项目键更新为 npm，其他项目键保持
  const saved = f_CONFIG(f);
  assert.equal(saved.releaseTargets.project, 'npm', 'SC-03 持久化：当前项目键应更新为 npm');
  assert.equal(saved.releaseTargets.other, 'none', 'SC-03 持久化：其他项目键应保持不变');
  // 输入：刷新页面重新读取
  await f.page.reload();
  await f.page.locator('.release-target').waitFor({ state: 'attached', timeout: 20_000 });
  await f_waitReleasePanelSettled(f);
  // 预期 3：刷新回显 NPM 且仍锁定
  assert.equal(await f_RADIO(f.page, 'npm').isChecked(), true, 'SC-03 刷新回显：应回显已保存的 NPM');
  assert.equal(await f_RADIO(f.page, 'app-store').isEnabled(), false, 'SC-03 刷新锁定：App Store 仍应禁用');
});

/** 场景：SC-04 未配置 npm 发布的项目点选 NPM，出现代创建提示且不自动创建（页面黑盒 + 请求账本）。
 * 输入：【文件】package.json 仅 name 无 publishConfig.registry；【界面】打开面板、点选 NPM。
 * 预期：默认仍不涉及；NPM 可选；出现代创建提示与「创建需求条目」「暂不」入口；零创建请求；草稿保留并提示未保存。单号：REQ-20261210-009。 */
test('SC-04 未配置项目选择NPM出现代创建提示不自动创建', async function test_SC_04_未配置项目选择NPM出现代创建提示不自动创建(t) {
  // 输入：【文件】package.json 未配置 publishConfig.registry；【界面】打开上架目标面板。
  const f = await i_openSettings(t, { seed: f_seedWithPackage({ name: 'demo', version: '0.1.0' }), panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  // 前置基线：默认仍回显不涉及，且无自动创建请求
  assert.equal(await f_RADIO(f.page, 'none').isChecked(), true, 'SC-04 基线：未配置项目默认应仍为不涉及');
  assert.equal(f.requests('POST', '/api/new').length, 0, 'SC-04 基线：打开面板不得自动创建需求条目');
  // 预期 1：NPM 选项存在且可选（本单新行为；未实现时此断言红灯）
  assert.equal(await f_RADIO(f.page, 'npm').count(), 1, 'SC-04 选项：未配置项目也应出现 NPM 单选项');
  assert.equal(await f_RADIO(f.page, 'npm').isEnabled(), true, 'SC-04 选项：未配置项目 NPM 应可选');
  // 输入：点选 NPM
  await f_RADIO(f.page, 'npm').check();
  // 预期 2：出现代创建提示，且不自动创建
  await f_waitPanelText(f, '需求条目');
  const panelText = await f.page.locator('.release-target').textContent();
  assert.ok(panelText.includes('package.json'), `SC-04 提示：应说明 package.json 未配置 npm 发布，实际面板文案：${panelText}`);
  assert.ok(await f.page.getByRole('button', { name: '创建需求条目', exact: true }).isVisible(), 'SC-04 提示：应提供「创建需求条目」入口');
  assert.equal(f.requests('POST', '/api/new').length, 0, 'SC-04 不自动创建：点选 NPM 不得自动发出创建请求');
  // 预期 3：草稿保留，状态区提示未保存
  assert.equal(await f_RADIO(f.page, 'npm').isChecked(), true, 'SC-04 草稿：NPM 选择应保留');
  await f_waitStatusText(f, '有未保存的更改');
});

/** 场景：SC-05 确认代创建后，看板真实创建需求条目并反馈单号（页面黑盒 + 条目落盘独立观测）。
 * 输入：【文件】package.json 未配置 npm 发布；【界面】点选 NPM 后点「创建需求条目」。
 * 预期：恰一次 POST /api/new（type=req，标题/描述说明补齐 npm 发布配置）；条目目录、README 与状态文件真实创建（submitted）；面板提示成功并显示单号。单号：REQ-20261210-009。 */
test('SC-05 确认后代创建需求条目真实落盘', async function test_SC_05_确认后代创建需求条目真实落盘(t) {
  // 输入：【文件】package.json 未配置 npm 发布；【界面】打开上架目标面板。
  const f = await i_openSettings(t, { seed: f_seedWithPackage({ name: 'demo', version: '0.1.0' }), panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  // 前置基线：需求目录为空（生产单号按真实当天日期与按日重置计数器生成——单号运行时动态读取，不硬断言）
  assert.deepEqual(f.environment.fs.listDir(f_REQUIREMENTS_DIR), [], 'SC-05 基线：需求目录初始应为空');
  // 前置判别（本单新行为；未实现时此断言红灯）
  assert.equal(await f_RADIO(f.page, 'npm').count(), 1, 'SC-05 前置：未配置项目应出现可选的 NPM 单选项');
  // 输入：点选 NPM，等提示出现后点「创建需求条目」，等成功回执落定并捕获面板显示的真实单号
  await f_RADIO(f.page, 'npm').check();
  await f_waitPanelText(f, '需求条目');
  await f.page.getByRole('button', { name: '创建需求条目', exact: true }).click();
  const createdId = await f_waitCreatedId(f);
  // 预期 0：捕获的单号符合生产单号格式（REQ-日期戳-序号）
  assert.match(createdId, /^REQ-\d{8}-\d{3}$/, `SC-05 单号格式：应形如 REQ-YYYYMMDD-NNN，实际：${createdId}`);
  // 预期 1：恰一次创建请求，type 为需求，标题/描述说明补齐 npm 发布配置
  const posts = f.requests('POST', '/api/new');
  assert.equal(posts.length, 1, 'SC-05 创建通道：应恰好一次 POST /api/new');
  const body = typeof posts[0].body === 'string' ? JSON.parse(posts[0].body) : posts[0].body;
  assert.equal(body.type, 'req', `SC-05 创建载荷：类型应为需求（req），实际：${body.type}`);
  assert.ok(/npm/i.test(`${body.title}${body.description}`), `SC-05 创建载荷：标题或描述应说明补齐 npm 发布配置，实际：${body.title} / ${body.description}`);
  // 预期 2（独立落盘事实）：以捕获的真实单号核对——条目目录、README 与状态文件真实创建，状态为待接受
  assert.deepEqual(f.environment.fs.listDir(f_REQUIREMENTS_DIR), [createdId], 'SC-05 持久化：应恰创建一个需求条目目录（与面板单号一致）');
  const readme = f.environment.fs.readTextFile(`${f_REQUIREMENTS_DIR}/${createdId}/README.md`);
  assert.ok(readme.includes(createdId), 'SC-05 持久化：条目 README 应存在且含该单号');
  const st = JSON.parse(f.environment.fs.readTextFile(f_STATUS_FILE(createdId)));
  assert.equal(st.status, 'submitted', `SC-05 持久化：新条目状态应为待接受（submitted），实际：${st.status}`);
  // 预期 3：面板提示创建成功并显示单号
  const panelText = await f.page.locator('.release-target').textContent();
  assert.ok(panelText.includes(`已创建需求条目 ${createdId}`), `SC-05 反馈：面板应显示创建成功与新条目单号，实际面板文案：${panelText}`);
});

/** 场景：SC-07 package.json 内容非法（读取失败）时按未配置处理：不锁定、默认不涉及、NPM 仍可选（页面黑盒）。
 * 输入：【文件】package.json 内容为非法 JSON；【界面】打开上架目标面板。
 * 预期：默认不涉及；NPM 选项出现且可选；App Store 可用；无脚本错误文案。单号：REQ-20261210-009。 */
test('SC-06 坏packagejson按未配置处理不锁定', async function test_SC_06_坏packagejson按未配置处理不锁定(t) {
  // 输入：【文件】package.json 内容为非法 JSON；【界面】打开上架目标面板。
  const f = await i_openSettings(t, { seed: f_seedRawPackage('not-a-json{{{'), panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  // 预期 1：按未配置处理——默认不涉及、NPM 出现且可选（本单新行为；未实现时此断言红灯）
  assert.equal(await f_RADIO(f.page, 'none').isChecked(), true, 'SC-06 未配置处理：坏清单应回退默认不涉及');
  assert.equal(await f_RADIO(f.page, 'npm').count(), 1, 'SC-06 未配置处理：坏清单项目应仍出现 NPM 选项（按未配置处理）');
  assert.equal(await f_RADIO(f.page, 'npm').isEnabled(), true, 'SC-06 未配置处理：坏清单不得锁定 NPM');
  assert.equal(await f_RADIO(f.page, 'app-store').isEnabled(), true, 'SC-06 未配置处理：坏清单不得禁用 App Store');
  // 预期 2：无脚本错误文案（读取失败按未配置处理，不是异常崩溃）
  const panelText = await f.page.locator('.release-target').textContent();
  assert.ok(!panelText.includes('Cannot read properties'), `SC-06 反馈：读取失败应按未配置处理，不得出现脚本错误，实际面板文案：${panelText}`);
});

/** 场景：SC-08 取消代创建后不产生条目，NPM 草稿保留且可保存落盘（页面黑盒 + 请求账本 + 落盘观测）。
 * 输入：【文件】package.json 未配置 npm 发布；【界面】点选 NPM → 点「暂不」→ 点保存。
 * 预期：全程零创建请求；NPM 草稿保留；保存恰一次 POST（载荷 npm）并落盘。单号：REQ-20261210-009。 */
test('SC-07 取消代创建不发请求草稿保留可保存npm', async function test_SC_07_取消代创建不发请求草稿保留可保存npm(t) {
  // 输入：【文件】package.json 未配置 npm 发布；【界面】打开上架目标面板。
  const f = await i_openSettings(t, { seed: f_seedWithPackage({ name: 'demo', version: '0.1.0' }), panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  // 前置判别（本单新行为；未实现时此断言红灯）
  assert.equal(await f_RADIO(f.page, 'npm').count(), 1, 'SC-07 前置：未配置项目应出现可选的 NPM 单选项');
  // 输入：点选 NPM，等提示出现后点「暂不」
  await f_RADIO(f.page, 'npm').check();
  await f_waitPanelText(f, '需求条目');
  await f.page.getByRole('button', { name: '暂不', exact: true }).click();
  // 预期 1：取消不产生创建请求，草稿保留
  assert.equal(f.requests('POST', '/api/new').length, 0, 'SC-07 取消：不得发出创建请求');
  assert.equal(await f_RADIO(f.page, 'npm').isChecked(), true, 'SC-07 草稿：取消后 NPM 选择应保留');
  // 输入：点保存，等成功反馈
  await f.page.locator('#rtSave').click();
  await f_waitStatusText(f, '已保存');
  // 预期 2：服务端接受 npm 值并落盘；全程无创建请求
  const posts = f.requests('POST', '/api/build-publish/config');
  assert.equal(posts.length, 1, 'SC-07 保存通道：应恰好一次 POST');
  const body = posts[0].body;
  assert.deepEqual(typeof body === 'string' ? JSON.parse(body) : body, { releaseTarget: 'npm' }, `SC-07 保存载荷：应为 npm，实际：${JSON.stringify(body)}`);
  assert.equal(f_CONFIG(f).releaseTargets.project, 'npm', 'SC-07 持久化：当前项目键应更新为 npm');
  assert.equal(f.requests('POST', '/api/new').length, 0, 'SC-07 取消：全程不得产生创建请求');
});

/** 场景：SC-09 代创建请求失败时反馈服务端原因、不落半截条目，故障解除后重试成功（页面黑盒 + 故障注入）。
 * 输入：【文件】package.json 未配置 npm 发布；【网络】POST /api/new 一次 400「标题不能为空」；【界面】点选 NPM → 创建 → 失败后再创建。
 * 预期：失败反馈带原因、需求目录不新增；重试成功恰一个新条目、共两次创建请求。单号：REQ-20261210-009。 */
test('SC-08 代创建失败反馈原因可重试', async function test_SC_08_代创建失败反馈原因可重试(t) {
  // 输入：【文件】package.json 未配置 npm 发布；【网络】创建请求一次 400；【界面】打开上架目标面板。
  const f = await i_openSettings(t, { seed: f_seedWithPackage({ name: 'demo', version: '0.1.0' }), faults: [{ method: 'POST', path: '/api/new', status: 400, body: { error: '标题不能为空' }, once: true }], panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  // 前置基线：需求目录为空
  assert.deepEqual(f.environment.fs.listDir(f_REQUIREMENTS_DIR), [], 'SC-08 基线：需求目录初始应为空');
  // 前置判别（本单新行为；未实现时此断言红灯）
  assert.equal(await f_RADIO(f.page, 'npm').count(), 1, 'SC-08 前置：未配置项目应出现可选的 NPM 单选项');
  // 输入：点选 NPM，点「创建需求条目」，等失败反馈落定
  await f_RADIO(f.page, 'npm').check();
  await f_waitPanelText(f, '需求条目');
  await f.page.getByRole('button', { name: '创建需求条目', exact: true }).click();
  await f_waitPanelText(f, '创建失败');
  // 预期 1：失败反馈带服务端原因，不落半截条目
  const panelText = await f.page.locator('.release-target').textContent();
  assert.ok(panelText.includes('标题不能为空'), `SC-08 失败反馈：应显示服务端原因，实际面板文案：${panelText}`);
  assert.deepEqual(f.environment.fs.listDir(f_REQUIREMENTS_DIR), [], 'SC-08 失败保护：失败不得创建半截条目');
  // 输入：故障已消耗，再次点「创建需求条目」，等成功回执落定并捕获面板显示的真实单号
  await f.page.getByRole('button', { name: '创建需求条目', exact: true }).click();
  const createdId = await f_waitCreatedId(f);
  // 预期 2：重试成功——恰一个新条目（与面板单号一致），共两次创建请求
  const posts = f.requests('POST', '/api/new');
  assert.equal(posts.length, 2, 'SC-08 重试：失败一次加重试一次共两次 POST');
  assert.match(createdId, /^REQ-\d{8}-\d{3}$/, `SC-08 单号格式：应形如 REQ-YYYYMMDD-NNN，实际：${createdId}`);
  assert.deepEqual(f.environment.fs.listDir(f_REQUIREMENTS_DIR), [createdId], 'SC-08 重试落盘：应恰创建一个需求条目目录（与面板单号一致）');
});

/** 场景：SC-10 创建请求在途时入口禁用防重复，放行后完成且恰创建一次（页面黑盒 + 响应闸门）。
 * 输入：【文件】package.json 未配置 npm 发布；【网络】挂起 POST /api/new 回包；【界面】点选 NPM → 创建 → 放行回包。
 * 预期：在途期间入口显示「创建中…」并禁用、无重复请求；放行后恰一次请求、恰一个条目。单号：REQ-20261210-009。 */
test('SC-09 创建在途禁用入口不重复创建', async function test_SC_09_创建在途禁用入口不重复创建(t) {
  // 输入：【文件】package.json 未配置 npm 发布；【界面】打开上架目标面板。
  const gate = Promise.withResolvers();
  const f = await i_openSettings(t, { seed: f_seedWithPackage({ name: 'demo', version: '0.1.0' }), panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  const remove = f.environment.http.injectFault({ method: 'POST', path: '/api/new', phase: 'response', wait: gate.promise, once: true });
  try {
    // 前置基线：需求目录为空
    assert.deepEqual(f.environment.fs.listDir(f_REQUIREMENTS_DIR), [], 'SC-09 基线：需求目录初始应为空');
    // 前置判别（本单新行为；未实现时此断言红灯）
    assert.equal(await f_RADIO(f.page, 'npm').count(), 1, 'SC-09 前置：未配置项目应出现可选的 NPM 单选项');
    // 输入：点选 NPM，点「创建需求条目」，等请求发出
    await f_RADIO(f.page, 'npm').check();
    await f_waitPanelText(f, '需求条目');
    await f.page.getByRole('button', { name: '创建需求条目', exact: true }).click();
    await expect.poll(() => f.requests('POST', '/api/new').length, { message: 'SC-09 在途：创建请求应已发出' }).toBe(1);
    // 预期 1：在途期间入口禁用并显示创建中，不可重复触发
    const creatingBtn = f.page.getByRole('button', { name: '创建中…', exact: true });
    await creatingBtn.waitFor({ state: 'visible', timeout: 20_000 });
    assert.equal(await creatingBtn.isDisabled(), true, 'SC-09 在途：创建入口应禁用');
    assert.equal(f.requests('POST', '/api/new').length, 1, 'SC-09 防重复：在途期间不得重复发出创建请求');
    // 输入：放行回包，等成功回执落定并捕获面板显示的真实单号
    gate.resolve();
    const createdId = await f_waitCreatedId(f);
    // 预期 2：完成后恰一次请求、恰一个条目（与面板单号一致）
    assert.equal(f.requests('POST', '/api/new').length, 1, 'SC-09 完成：应恰好一次创建请求');
    assert.match(createdId, /^REQ-\d{8}-\d{3}$/, `SC-09 单号格式：应形如 REQ-YYYYMMDD-NNN，实际：${createdId}`);
    assert.deepEqual(f.environment.fs.listDir(f_REQUIREMENTS_DIR), [createdId], 'SC-09 落盘：应恰创建一个需求条目目录（与面板单号一致）');
  } finally { gate.resolve(); remove(); }
});
