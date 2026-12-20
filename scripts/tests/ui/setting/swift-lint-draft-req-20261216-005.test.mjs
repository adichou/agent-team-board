// REQ-20261216-005 设置模块 V2 模式对 Swift PM 项目补齐 lint 规则库 atb-swift-lint 的黑盒
// 用例（分析阶段红灯登记，实现前应失败）。覆盖：Swift 项目切 V2 引入代办写明 litenvi-swift
// 与 atb-swift-lint（SC-01）、切 V1 移除代办同步写明两件（SC-02）、混合栈草稿两栈四件齐全
//（SC-03）、设置页 V2 说明文案写明 Swift 栈 lint 规则库（SC-04）。
// 入口：ui 分区——经 i_openSettings / i_openBoard 装配（spawn `atb serve` + 浏览器导航首页），
// 内存卷播种 package.json / Package.swift；等待与断言分离（等待只做可观察完成信号），
// 结果一律 node assert 断言——红灯即有效断言红灯（ERR_ASSERTION）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_BOARD_ROOT, i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';

const f_REQUIREMENTS_DIR = `${i_BOARD_ROOT}/data/requirements`;
const f_SETTINGS_FILE = `${i_BOARD_ROOT}/runtime/tasks/settings.json`;
const f_STATUS_FILE = (id) => `${i_BOARD_ROOT}/runtime/status/${id}.json`;
const f_SECTION_SEL = '.litenvi-mode-settings';
const f_RADIO = (page, value) => page.locator(`input[name="litenviMode"][value="${value}"]`);

// 播种形态：Swift PM 项目清单（文件存在即视为 Swift 技术栈，依赖声明另行判定）；
// 已声明形态用真实 SwiftPM dependencies 写法（.package(name:path:)，litenvi-policy 清单判定
// 认可的形状）。
const f_SWIFT_MANIFEST = '// swift-tools-version: 6.0\nlet package = Package(name: "App")\n';
const f_SWIFT_WITH_LITENVI = '// swift-tools-version: 6.0\n'
  + 'let package = Package(name: "App", dependencies: [.package(name: "litenvi-swift", path: "../litenvi-swift")])\n';
const f_PKG = (deps) => JSON.stringify({ name: 'demo', version: '1.0.0', ...(deps ? { dependencies: deps } : {}) });

// 可观察完成信号：模式分区出现与否布尔化——实现缺失时红灯为 ERR_ASSERTION 而非等待超时；
// 红灯等待预算取短值（控制整文件红灯执行时长在核验预算内）。
async function f_waitModeSection(f) {
  const appeared = await f.page.locator(f_SECTION_SEL)
    .waitFor({ state: 'attached', timeout: 6_000 }).then(() => true, () => false);
  assert.equal(appeared, true, '任务流程面板应出现「V1 / V2 模式」分区（.litenvi-mode-settings）');
}

// 可观察完成信号 + 动态读取：代办创建成功反馈落定后，从分区捕获真实单号（生产单号按运行当天
// 日期与按日计数器生成，期望动态获取；调用方再以该单号断言落盘事实）。
async function f_waitCreatedId(f) {
  const section = f.page.locator(f_SECTION_SEL);
  await section.getByText(/已创建需求条目 REQ-\d{8}-\d{3}/).waitFor({ state: 'visible', timeout: 15_000 });
  const text = await section.textContent();
  const matched = text.match(/已创建需求条目 (REQ-\d{8}-\d{3})/);
  assert.ok(matched, `创建成功反馈应带单号，实际分区文案：${text.slice(0, 400)}`);
  return matched[1];
}

// 请求账本体读适配：lite-server 账本里 body 可能是字符串或对象，统一成对象。
const f_bodyOf = (row) => (typeof row.body === 'string' ? JSON.parse(row.body) : row.body);

/**
 * 场景：SC-01 Swift PM 项目切 V2：自动创建的引入代办写明 litenvi-swift 与 atb-swift-lint。
 * 输入：【文件】仅 Package.swift（未声明 litenvi-swift）、需求目录为空；【界面】点选 V2 → 点保存 → 等成功反馈。
 * 预期：恰一次 POST /api/new（type=req，内容含 litenvi-swift、atb-swift-lint 与 SwiftPM 口径）；
 * 创建条目的 README 描述同样含两件依赖、状态文件为 submitted；模式已落盘 enabled=true。
 * 单号：REQ-20261216-005。
 */
test('SC-01 Swift项目切V2引入代办写明atbSwiftLint', async function test_SC_01_Swift项目切V2引入代办写明atbSwiftLint(t) {
  // 输入：Swift 单栈项目打开任务流程面板，需求目录基线为空。
  const f = await i_openSettings(t, {
    seed: (fs) => { fs.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, f_SWIFT_MANIFEST); },
    panel: '任务流程',
  });
  assert.deepEqual(f.environment.fs.listDir(f_REQUIREMENTS_DIR), [], '基线：需求目录初始应为空');
  await f_waitModeSection(f);
  // 输入：点选 V2 并保存，等创建成功反馈并捕获真实单号。
  await f_RADIO(f.page, 'v2').check();
  await f.page.locator('#lvSave').click();
  const createdId = await f_waitCreatedId(f);
  // 预期 1：恰一次创建请求，Swift 栈内容写明两件依赖（atb-swift-lint 为本单新行为，未实现时红灯）。
  const posts = f.requests('POST', '/api/new');
  assert.equal(posts.length, 1, `应恰好一次需求创建请求，实际：${posts.length}`);
  const body = f_bodyOf(posts[0]);
  assert.equal(body.type, 'req', `代办应为需求条目（req），实际：${body.type}`);
  const content = `${body.title}${body.description}`;
  assert.ok(content.includes('litenvi-swift'), `Swift 栈代办应写明 litenvi-swift，实际：${content}`);
  assert.ok(content.includes('atb-swift-lint'), `Swift 栈代办应写明 lint 规则库 atb-swift-lint，实际：${content}`);
  assert.ok(content.includes('SwiftPM'), `两件依赖应写明按 SwiftPM 引入，实际：${content}`);
  // 预期 2（独立落盘事实）：条目 README 描述同样含两件依赖；状态文件为 submitted。
  const readme = f.environment.fs.readTextFile(`${f_REQUIREMENTS_DIR}/${createdId}/README.md`);
  assert.ok(readme.includes('atb-swift-lint'), `条目 README 描述应含 atb-swift-lint，实际：${readme.slice(0, 400)}`);
  const st = JSON.parse(f.environment.fs.readTextFile(f_STATUS_FILE(createdId)));
  assert.equal(st.status, 'submitted', `代办条目应为待接受（submitted），实际：${st.status}`);
  // 预期 3：创建代办的同时模式已落盘。
  const saved = JSON.parse(f.environment.fs.readTextFile(f_SETTINGS_FILE));
  assert.equal(saved.litenvi.enabled, true, '创建代办的同时模式应已落盘（enabled=true）');
});

/**
 * 场景：SC-02 Swift 项目切 V1：自动创建的移除代办同步写明 litenvi-swift 与 atb-swift-lint。
 * 输入：【文件】Package.swift 已声明 litenvi-swift；【界面】点选 V1 → 点保存 → 等成功反馈。
 * 预期：恰一次 POST /api/new（type=req，内容含「移除」与 litenvi-swift、atb-swift-lint）；
 * 状态文件为 submitted；模式已落盘 enabled=false。
 * 单号：REQ-20261216-005。
 */
test('SC-02 Swift项目切V1移除代办写明atbSwiftLint', async function test_SC_02_Swift项目切V1移除代办写明atbSwiftLint(t) {
  // 输入：已声明 litenvi-swift 的 Swift 项目打开任务流程面板。
  const f = await i_openSettings(t, {
    seed: (fs) => { fs.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, f_SWIFT_WITH_LITENVI); },
    panel: '任务流程',
  });
  await f_waitModeSection(f);
  // 输入：点选 V1 并保存，等创建成功反馈并捕获真实单号。
  await f_RADIO(f.page, 'v1').check();
  await f.page.locator('#lvSave').click();
  const createdId = await f_waitCreatedId(f);
  // 预期 1：恰一次创建请求，移除方向与引入方向对称（atb-swift-lint 为本单新行为，未实现时红灯）。
  const posts = f.requests('POST', '/api/new');
  assert.equal(posts.length, 1, `应恰好一次需求创建请求，实际：${posts.length}`);
  const body = f_bodyOf(posts[0]);
  assert.equal(body.type, 'req', `代办应为需求条目（req），实际：${body.type}`);
  const content = `${body.title}${body.description}`;
  assert.ok(content.includes('移除'), `移除代办应写明移除依赖，实际：${content}`);
  assert.ok(content.includes('litenvi-swift'), `移除代办应写明 litenvi-swift，实际：${content}`);
  assert.ok(content.includes('atb-swift-lint'), `移除代办应同步写明 atb-swift-lint（不能只删测试门面留下孤儿 lint 库），实际：${content}`);
  // 预期 2（独立落盘事实）：条目状态文件为 submitted。
  const st = JSON.parse(f.environment.fs.readTextFile(f_STATUS_FILE(createdId)));
  assert.equal(st.status, 'submitted', `代办条目应为待接受（submitted），实际：${st.status}`);
  // 预期 3：模式已落盘为人工 V1。
  const saved = JSON.parse(f.environment.fs.readTextFile(f_SETTINGS_FILE));
  assert.equal(saved.litenvi.enabled, false, '创建移除代办的同时模式应已落盘（enabled=false）');
});

/**
 * 场景：SC-03 混合栈项目保存 V2：草稿两栈四件依赖齐全（含 atb-swift-lint）。
 * 输入：【文件】package.json（未声明 litenvi-node）+ Package.swift（未声明 litenvi-swift）；
 * 【接口】POST /api/tasks/settings 保存 enabled=true。
 * 预期：保存响应带出 litenviResult（needsRequirement='add'），requirementDraft 内容同时写明
 * litenvi-node、atb-eslint-plugin、litenvi-swift 与 atb-swift-lint。
 * 单号：REQ-20261216-005。
 */
test('SC-03 混合栈保存V2草稿四件依赖齐全', async function test_SC_03_混合栈保存V2草稿四件依赖齐全(t) {
  // 输入：混合栈项目（两个清单文件均未声明 litenvi 依赖）打开看板并保存 V2。
  const f = await i_openBoard(t, { seed(fs) {
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, f_PKG({ express: '^4.0.0' }));
    fs.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, f_SWIFT_MANIFEST);
  } });
  const r = await f.environment.http.request('POST', '/api/tasks/settings', { litenvi: { enabled: true } });
  assert.equal(r.status, 200, '保存 V2 应成功');
  const result = r.json.litenviResult;
  assert.ok(result && typeof result === 'object', `保存响应应带出 litenviResult，实际：${JSON.stringify(r.json)}`);
  assert.equal(result.needsRequirement, 'add', `混合栈未声明依赖时判定应为需要引入代办（add），实际：${result.needsRequirement}`);
  // 预期：两栈四件依赖齐全（前三件为既有行为，atb-swift-lint 为本单新行为——未实现时红灯）。
  const draft = `${result.requirementDraft.title}${result.requirementDraft.description}`;
  assert.ok(draft.includes('litenvi-node'), `混合栈草稿应写明 litenvi-node，实际：${draft}`);
  assert.ok(draft.includes('atb-eslint-plugin'), `混合栈草稿应写明 atb-eslint-plugin，实际：${draft}`);
  assert.ok(draft.includes('litenvi-swift'), `混合栈草稿应写明 litenvi-swift，实际：${draft}`);
  assert.ok(draft.includes('atb-swift-lint'), `混合栈草稿应写明 Swift lint 规则库 atb-swift-lint，实际：${draft}`);
});

/**
 * 场景：SC-04 设置页「V1 / V2 模式说明」的 V2 段写明 Swift 栈 lint 规则库 atb-swift-lint。
 * 输入：【界面】打开设置页并切入「任务流程」面板（默认项目，无清单播种）。
 * 预期：说明折叠保留既有 V2 原理事实词（红灯用例、litenvi-swift），并写明 Swift 栈两件依赖
 * ——atb-swift-lint（本单新行为，未实现时红灯）与 SwiftPM 口径。
 * 单号：REQ-20261216-005。
 */
test('SC-04 设置页V2说明写明Swift栈lint规则库', async function test_SC_04_设置页V2说明写明Swift栈lint规则库(t) {
  // 输入：默认项目打开设置页的任务流程面板。
  const f = await i_openSettings(t, { panel: '任务流程' });
  await f_waitModeSection(f);
  // 预期 1：说明折叠存在且保留既有 V2 原理事实词。
  const fold = f.page.locator(`${f_SECTION_SEL} details.settings-fold`);
  assert.equal(await fold.count(), 1, '模式分区应有「V1 / V2 模式说明」折叠');
  const foldText = await fold.textContent();
  assert.ok(foldText.includes('红灯用例'), `说明应讲 V2 原理（红灯用例），实际：${foldText}`);
  assert.ok(foldText.includes('litenvi-swift'), `说明应写明 Swift 测试门面 litenvi-swift，实际：${foldText}`);
  // 预期 2（本单新行为）：V2 说明写明 Swift 栈 lint 规则库 atb-swift-lint（与 SwiftPM 口径同句）。
  assert.ok(foldText.includes('atb-swift-lint'), `V2 说明应写明 Swift lint 规则库 atb-swift-lint，实际：${foldText}`);
});
