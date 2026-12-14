// REQ-20261214-004 设置模块提供 ATB V1/V2 模式开关（二）：切换模式自动创建配套代办需求的黑盒
// 用例（分析阶段红灯登记，实现前应失败）。覆盖：无依赖项目切 V2 自动创建引入代办（SC-06）、
// 有依赖项目切 V1 创建移除代办（SC-07）、一致不创建与打开零创建（SC-08）、创建失败反馈与重试
//（SC-09）、混合技术栈代办判定覆盖两栈（SC-10）。
// 入口：ui 分区——经 i_openSettings → i_openBoard 装配（spawn `atb serve` + 浏览器导航首页），
// 内存卷播种项目 package.json / Package.swift；等待与断言分离（等待只做可观察完成信号，分区缺失
// 的红灯先布尔化转成 ERR_ASSERTION），结果一律 node assert 断言——红灯即有效断言红灯
//（ERR_ASSERTION）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_BOARD_ROOT, i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';

const f_REQUIREMENTS_DIR = `${i_BOARD_ROOT}/data/requirements`;
const f_SETTINGS_FILE = `${i_BOARD_ROOT}/runtime/tasks/settings.json`;
const f_STATUS_FILE = (id) => `${i_BOARD_ROOT}/runtime/status/${id}.json`;
const f_SECTION_SEL = '.litenvi-mode-settings';
const f_RADIO = (page, value) => page.locator(`input[name="litenviMode"][value="${value}"]`);

// 播种形态：Node 项目清单 + Swift 清单（文件存在即视为对应技术栈，依赖声明另行判定）。
const f_PKG = (deps) => JSON.stringify({ name: 'demo', version: '1.0.0', ...(deps ? { dependencies: deps } : {}) });
const f_SEED_PKG = (deps) => (fs) => { fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, f_PKG(deps)); };
const f_SWIFT_MANIFEST = '// swift-tools-version: 6.0\nlet package = Package(name: "App")\n';

// 可观察完成信号：模式分区出现与否布尔化——实现缺失时红灯为 ERR_ASSERTION 而非等待超时；
// 红灯等待预算取短值（控制整文件红灯执行时长在核验预算内）。
async function f_waitModeSection(f) {
  const appeared = await f.page.locator(f_SECTION_SEL)
    .waitFor({ state: 'attached', timeout: 6_000 }).then(() => true, () => false);
  assert.equal(appeared, true, '任务流程面板应出现「V1 / V2 模式」分区（.litenvi-mode-settings）');
}
// 可观察完成信号：分区状态文字包含指定片段（保存反馈已重绘）。
function f_waitStatus(f, fragment) {
  return f.page.locator('#lvStatus').filter({ hasText: fragment }).waitFor({ state: 'visible', timeout: 15_000 });
}
// 可观察完成信号：分区内出现包含指定文字的可见内容（创建失败反馈落定）。
function f_waitSectionText(f, fragment) {
  return f.page.locator(f_SECTION_SEL).getByText(fragment).waitFor({ state: 'visible', timeout: 15_000 });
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
 * 场景：SC-06 无依赖项目切 V2：自动创建「引入 litenvi 测试基建」代办并真实落盘。
 * 输入：【文件】package.json 未声明 litenvi-node、需求目录为空；【界面】点选 V2 → 点保存 → 等成功反馈。
 * 预期：恰一次 POST /api/new（type=req，标题或描述含 litenvi-node、atb-eslint-plugin 与 npm 最新正式版本）；
 * 以反馈单号核验条目目录、状态文件真实创建且为 submitted；模式已落盘 enabled=true。
 * 单号：REQ-20261214-004。
 */
test('SC-06 无依赖项目切V2自动创建引入代办', async function test_SC_06_无依赖项目切V2自动创建引入代办(t) {
  // 输入：未声明依赖项目打开任务流程面板，需求目录基线为空。
  const f = await i_openSettings(t, { seed: f_SEED_PKG({ express: '^4.0.0' }), panel: '任务流程' });
  assert.deepEqual(f.environment.fs.listDir(f_REQUIREMENTS_DIR), [], '基线：需求目录初始应为空');
  await f_waitModeSection(f);
  // 输入：点选 V2 并保存，等创建成功反馈并捕获真实单号。
  await f_RADIO(f.page, 'v2').check();
  await f.page.locator('#lvSave').click();
  const createdId = await f_waitCreatedId(f);
  // 预期 1：恰一次创建请求，内容按 Node 栈写明两件依赖与 npm 最新正式版本。
  const posts = f.requests('POST', '/api/new');
  assert.equal(posts.length, 1, `应恰好一次需求创建请求，实际：${posts.length}`);
  const body = f_bodyOf(posts[0]);
  assert.equal(body.type, 'req', `代办应为需求条目（req），实际：${body.type}`);
  const content = `${body.title}${body.description}`;
  assert.ok(content.includes('litenvi-node'), `代办应写明 litenvi-node，实际：${content}`);
  assert.ok(content.includes('atb-eslint-plugin'), `代办应写明 lint 规则库 atb-eslint-plugin，实际：${content}`);
  assert.ok(content.includes('最新'), `代办应写明按 npm 最新正式版本引入，实际：${content}`);
  // 预期 2（独立落盘事实）：条目目录与状态文件真实创建（submitted）。
  assert.deepEqual(f.environment.fs.listDir(f_REQUIREMENTS_DIR), [createdId], `应恰创建一个需求条目目录（${createdId}）`);
  const st = JSON.parse(f.environment.fs.readTextFile(f_STATUS_FILE(createdId)));
  assert.equal(st.status, 'submitted', `代办条目应为待接受（submitted），实际：${st.status}`);
  // 预期 3：创建代办的同时模式已落盘。
  const saved = JSON.parse(f.environment.fs.readTextFile(f_SETTINGS_FILE));
  assert.equal(saved.litenvi.enabled, true, '创建代办的同时模式应已落盘（enabled=true）');
});

/**
 * 场景：SC-07 已声明依赖项目切 V1：自动创建「移除 litenvi 测试基建」代办。
 * 输入：【文件】package.json 已声明 litenvi-node；【界面】点选 V1 → 点保存 → 等成功反馈。
 * 预期：恰一次 POST /api/new（type=req，标题或描述含「移除」与 litenvi-node、atb-eslint-plugin）；
 * 条目状态文件为 submitted；模式已落盘 enabled=false。
 * 单号：REQ-20261214-004。
 */
test('SC-07 有依赖项目切V1自动创建移除代办', async function test_SC_07_有依赖项目切V1自动创建移除代办(t) {
  // 输入：已声明依赖项目打开任务流程面板。
  const f = await i_openSettings(t, { seed: f_SEED_PKG({ 'litenvi-node': '^1.0.0' }), panel: '任务流程' });
  await f_waitModeSection(f);
  // 输入：点选 V1 并保存，等创建成功反馈并捕获真实单号。
  await f_RADIO(f.page, 'v1').check();
  await f.page.locator('#lvSave').click();
  const createdId = await f_waitCreatedId(f);
  // 预期 1：恰一次创建请求，内容写明移除依赖。
  const posts = f.requests('POST', '/api/new');
  assert.equal(posts.length, 1, `应恰好一次需求创建请求，实际：${posts.length}`);
  const body = f_bodyOf(posts[0]);
  assert.equal(body.type, 'req', `代办应为需求条目（req），实际：${body.type}`);
  const content = `${body.title}${body.description}`;
  assert.ok(content.includes('移除'), `代办应写明移除依赖，实际：${content}`);
  assert.ok(content.includes('litenvi-node'), `移除代办应写明 litenvi-node，实际：${content}`);
  assert.ok(content.includes('atb-eslint-plugin'), `移除代办应写明 atb-eslint-plugin，实际：${content}`);
  // 预期 2（独立落盘事实）：条目状态文件为 submitted。
  const st = JSON.parse(f.environment.fs.readTextFile(f_STATUS_FILE(createdId)));
  assert.equal(st.status, 'submitted', `代办条目应为待接受（submitted），实际：${st.status}`);
  // 预期 3：模式已落盘为人工 V1。
  const saved = JSON.parse(f.environment.fs.readTextFile(f_SETTINGS_FILE));
  assert.equal(saved.litenvi.enabled, false, '创建移除代办的同时模式应已落盘（enabled=false）');
});

/**
 * 场景：SC-08 生效模式与清单一致时保存不创建；打开设置页零创建。
 * 输入：【文件】package.json 已声明 litenvi-node；【界面】打开面板核验生效标注 → 再显式选 V2 保存。
 * 预期：打开页面零创建请求；生效标注「当前生效：V2（按项目依赖推导）」；一致保存后仍零创建，
 * 读取回 source=manual、mode=v2。
 * 单号：REQ-20261214-004。
 */
test('SC-08 一致时保存不创建且打开页面零创建', async function test_SC_08_一致时保存不创建且打开页面零创建(t) {
  // 输入：已声明依赖项目打开任务流程面板。
  const f = await i_openSettings(t, { seed: f_SEED_PKG({ 'litenvi-node': '^1.0.0' }), panel: '任务流程' });
  // 预期 1：打开设置页零创建（代办只在保存时判定）。
  assert.equal(f.requests('POST', '/api/new').length, 0, '打开设置页不得创建需求条目');
  await f_waitModeSection(f);
  // 预期 2：清单已声明依赖 → 生效标注 V2（按项目依赖推导）（本单新行为；未实现时红灯）。
  const effectiveText = await f.page.locator('#lvEffective').textContent();
  assert.ok(effectiveText.includes('当前生效：V2'), `已声明依赖项目应标注生效 V2，实际：${effectiveText}`);
  // 输入：显式再选 V2 并保存（生效模式不变）。
  await f_RADIO(f.page, 'v2').check();
  await f.page.locator('#lvSave').click();
  await f_waitStatus(f, '已保存');
  // 预期 3：生效模式与清单一致时不创建代办。
  assert.equal(f.requests('POST', '/api/new').length, 0, '生效模式与清单一致时保存不得创建代办');
  // 预期 4：保存后生效模式仍 V2、来源为人工指定。
  const back = await f.environment.http.request('GET', '/api/tasks/settings');
  assert.equal(back.json.settings.litenvi.mode, 'v2', '保存 V2 后生效模式应仍为 v2');
  assert.equal(back.json.settings.litenvi.source, 'manual', '显式保存后来源应为人工指定（manual）');
});

/**
 * 场景：SC-09 代办创建失败：反馈原因、模式不回滚，重试创建成功。
 * 输入：【文件】package.json 未声明 litenvi-node；【网络】POST /api/new 一次 400「标题不能为空」；
 * 【界面】点选 V2 → 保存 → 失败反馈 → 点「重试创建」。
 * 预期：失败反馈带服务端原因、需求目录不新增；设置文件 enabled=true（模式不回滚）；重试后恰一个条目。
 * 单号：REQ-20261214-004。
 */
test('SC-09 代办创建失败反馈原因且模式已保存可重试', async function test_SC_09_代办创建失败反馈原因且模式已保存可重试(t) {
  // 输入：未声明依赖项目 + 一次创建失败故障，打开任务流程面板。
  const f = await i_openSettings(t, {
    seed: f_SEED_PKG({ express: '^4.0.0' }),
    faults: [{ method: 'POST', path: '/api/new', status: 400, body: { error: '标题不能为空' }, once: true }],
    panel: '任务流程',
  });
  assert.deepEqual(f.environment.fs.listDir(f_REQUIREMENTS_DIR), [], '基线：需求目录初始应为空');
  await f_waitModeSection(f);
  // 输入：点选 V2 并保存，等失败反馈落定。
  await f_RADIO(f.page, 'v2').check();
  await f.page.locator('#lvSave').click();
  await f_waitSectionText(f, '创建失败');
  // 预期 1：失败反馈带服务端原因，不落半截条目。
  const panelText = await f.page.locator(f_SECTION_SEL).textContent();
  assert.ok(panelText.includes('标题不能为空'), `应展示服务端失败原因，实际分区文案：${panelText.slice(0, 400)}`);
  assert.deepEqual(f.environment.fs.listDir(f_REQUIREMENTS_DIR), [], '创建失败不得落半截条目');
  // 预期 2：创建失败不回滚——模式已落盘。
  const saved = JSON.parse(f.environment.fs.readTextFile(f_SETTINGS_FILE));
  assert.equal(saved.litenvi.enabled, true, '创建失败不回滚：模式应已落盘（enabled=true）');
  // 输入：故障已消耗，点「重试创建」，等成功反馈并捕获真实单号。
  const retry = f.page.locator('#lvRetry');
  assert.equal(await retry.count(), 1, '失败后应出现重试创建入口 #lvRetry');
  await retry.click();
  const createdId = await f_waitCreatedId(f);
  // 预期 3：重试恰创建一个条目（与反馈单号一致）。
  assert.deepEqual(f.environment.fs.listDir(f_REQUIREMENTS_DIR), [createdId], `重试应恰创建一个需求条目目录（${createdId}）`);
});

/**
 * 场景：SC-10 混合技术栈项目（Node + Swift 清单）的引入代办判定覆盖两栈。
 * 输入：【文件】package.json（未声明 litenvi-node）+ Package.swift（未声明 litenvi-swift）；
 * 【接口】POST /api/tasks/settings 保存 enabled=true。
 * 预期：保存响应带出 litenviResult（needsRequirement='add'，requirementDraft 内容同时写明
 * litenvi-node、atb-eslint-plugin 与 litenvi-swift）。
 * 单号：REQ-20261214-004。
 */
test('SC-10 混合技术栈项目的引入代办判定覆盖两栈', async function test_SC_10_混合技术栈项目的引入代办判定覆盖两栈(t) {
  // 输入：混合栈项目（两个清单文件均未声明 litenvi 依赖）打开看板并保存 V2。
  const f = await i_openBoard(t, { seed(fs) {
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, f_PKG({ express: '^4.0.0' }));
    fs.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, f_SWIFT_MANIFEST);
  } });
  const r = await f.environment.http.request('POST', '/api/tasks/settings', { litenvi: { enabled: true } });
  assert.equal(r.status, 200, '保存 V2 应成功');
  // 本单新行为：保存响应带出代办判定与需求草稿（未实现时红灯）。
  const result = r.json.litenviResult;
  assert.ok(result && typeof result === 'object', `保存响应应带出 litenviResult，实际：${JSON.stringify(r.json)}`);
  assert.equal(result.needsRequirement, 'add', `混合栈未声明依赖时判定应为需要引入代办（add），实际：${result.needsRequirement}`);
  const draft = `${result.requirementDraft.title}${result.requirementDraft.description}`;
  assert.ok(draft.includes('litenvi-node'), `代办草稿应写明 litenvi-node，实际：${draft}`);
  assert.ok(draft.includes('atb-eslint-plugin'), `代办草稿应写明 atb-eslint-plugin，实际：${draft}`);
  assert.ok(draft.includes('litenvi-swift'), `混合栈代办草稿还应写明 litenvi-swift，实际：${draft}`);
});
