// REQ-20261214-004 设置模块提供 ATB V1/V2 模式开关（一）：模式分区渲染与读写黑盒用例
//（分析阶段红灯登记，实现前应失败）。覆盖：模式默认按清单推导并随读取带出（SC-01）、任务流程
// 面板模式分区渲染与说明（SC-02）、保存人工指定并刷新回显（SC-03）、非法载荷整体拒绝（SC-04）、
// 改回跟随依赖恢复清单推导（SC-05）。
// 入口：ui 分区——经 i_openSettings → i_openBoard 装配（spawn `atb serve` + 浏览器导航首页），
// 内存卷播种项目 package.json；等待与断言分离（等待只做可观察完成信号，分区缺失的红灯先布尔化
// 转成 ERR_ASSERTION），结果一律 node assert 断言——红灯即有效断言红灯（ERR_ASSERTION）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_BOARD_ROOT, i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';

const f_SETTINGS_FILE = `${i_BOARD_ROOT}/runtime/tasks/settings.json`;
const f_SECTION_SEL = '.litenvi-mode-settings';
const f_RADIO = (page, value) => page.locator(`input[name="litenviMode"][value="${value}"]`);

// 播种形态：Node 项目清单（dependencies 是否声明 litenvi-node 是模式推导的事实源）。
const f_PKG = (deps) => JSON.stringify({ name: 'demo', version: '1.0.0', ...(deps ? { dependencies: deps } : {}) });
const f_SEED_PKG = (deps) => (fs) => { fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, f_PKG(deps)); };

// 可观察完成信号：模式分区出现与否布尔化——实现缺失时红灯为 ERR_ASSERTION 而非等待超时；
// 红灯等待预算取短值（控制整文件红灯执行时长），刷新等实现后路径用更长预算。
async function f_waitModeSection(f, timeout = 6_000) {
  const appeared = await f.page.locator(f_SECTION_SEL)
    .waitFor({ state: 'attached', timeout }).then(() => true, () => false);
  assert.equal(appeared, true, '任务流程面板应出现「V1 / V2 模式」分区（.litenvi-mode-settings）');
}
// 可观察完成信号：分区状态文字包含指定片段（保存反馈已重绘）。
function f_waitStatus(f, fragment) {
  return f.page.locator('#lvStatus').filter({ hasText: fragment }).waitFor({ state: 'visible', timeout: 15_000 });
}
// 请求账本体读适配：lite-server 账本里 body 可能是字符串或对象，统一成对象。
const f_bodyOf = (row) => (typeof row.body === 'string' ? JSON.parse(row.body) : row.body);

/**
 * 场景：SC-01 模式默认按项目依赖推导，读取任务设置带出三态分区。
 * 输入：【文件】两个内存世界——package.json 未声明 litenvi-node、已声明 litenvi-node；【接口】GET /api/tasks/settings。
 * 预期：设置数据带出 litenvi 分区；从未人工指定时 enabled=null、source=manifest；生效 mode 未声明为 v1、已声明为 v2。
 * 单号：REQ-20261214-004。
 */
test('SC-01 模式默认按项目依赖推导并随读取带出', async function test_SC_01_模式默认按项目依赖推导并随读取带出(t) {
  const cases = [
    ['未声明 litenvi 依赖', f_SEED_PKG({ express: '^4.0.0' }), 'v1'],
    ['已声明 litenvi-node', f_SEED_PKG({ 'litenvi-node': '^1.0.0' }), 'v2'],
  ];
  for (const [label, seed, expectedMode] of cases) {
    // 输入：按清单形态装配世界并打开看板。
    const f = await i_openBoard(t, { seed });
    const r = await f.environment.http.request('GET', '/api/tasks/settings');
    assert.equal(r.status, 200, `${label}：读取任务设置应成功`);
    // 本单新行为：设置数据带出 litenvi 分区（未实现时红灯）。
    const litenvi = r.json.settings.litenvi;
    assert.ok(litenvi && typeof litenvi === 'object', `${label}：设置数据应带出 litenvi 分区，实际：${JSON.stringify(r.json.settings)}`);
    assert.equal(litenvi.enabled, null, `${label}：从未人工指定时 enabled 应为 null`);
    assert.equal(litenvi.mode, expectedMode, `${label}：生效模式应为 ${expectedMode}`);
    assert.equal(litenvi.source, 'manifest', `${label}：来源应标注按项目依赖推导（manifest）`);
  }
});

/**
 * 场景：SC-02 任务流程面板渲染「V1 / V2 模式」分区：三选项、生效标注与说明折叠。
 * 输入：【文件】package.json 未声明 litenvi-node；【界面】打开设置页并切入「任务流程」面板。
 * 预期：分区含 follow/v1/v2 三个单选且默认选中跟随依赖；生效标注「当前生效：V1（按项目依赖推导）」；
 * 说明折叠包含「只补条目文档」「红灯用例」「atb-eslint-plugin」事实词；保存按钮与状态文字就位。
 * 单号：REQ-20261214-004。
 */
test('SC-02 任务流程面板渲染模式分区说明与生效标注', async function test_SC_02_任务流程面板渲染模式分区说明与生效标注(t) {
  // 输入：未声明依赖项目打开设置页的任务流程面板。
  const f = await i_openSettings(t, { seed: f_SEED_PKG({ express: '^4.0.0' }), panel: '任务流程' });
  await f_waitModeSection(f);
  // 预期 1：三个单选项齐全，默认选中「跟随项目依赖」（本单新行为；未实现时分区断言已红灯）。
  for (const value of ['follow', 'v1', 'v2']) {
    assert.equal(await f_RADIO(f.page, value).count(), 1, `模式分区应出现 ${value} 单选项`);
  }
  assert.equal(await f_RADIO(f.page, 'follow').isChecked(), true, '从未人工指定时应默认选中「跟随项目依赖」');
  // 预期 2：生效标注当前生效 V1 且来源为按项目依赖推导。
  const effective = f.page.locator('#lvEffective');
  assert.equal(await effective.count(), 1, '模式分区应有生效标注元素 #lvEffective');
  const effectiveText = await effective.textContent();
  assert.ok(effectiveText.includes('当前生效：V1'), `未声明依赖项目应标注生效 V1，实际：${effectiveText}`);
  assert.ok(effectiveText.includes('按项目依赖推导'), `生效标注应注明来源，实际：${effectiveText}`);
  // 预期 3：说明折叠存在且涵盖两模式原理与依赖要求事实词。
  const fold = f.page.locator(`${f_SECTION_SEL} details.settings-fold`);
  assert.equal(await fold.count(), 1, '模式分区应有「V1 / V2 模式说明」折叠');
  const foldText = await fold.textContent();
  assert.ok(foldText.includes('模式说明'), `折叠摘要应为模式说明，实际：${foldText.slice(0, 200)}`);
  assert.ok(foldText.includes('只补条目文档'), `说明应讲 V1 原理（只补条目文档），实际：${foldText}`);
  assert.ok(foldText.includes('红灯用例'), `说明应讲 V2 原理（红灯用例），实际：${foldText}`);
  assert.ok(foldText.includes('atb-eslint-plugin'), `说明应写明 V2 的 lint 规则库要求，实际：${foldText}`);
  // 预期 4：保存按钮与状态文字就位。
  assert.equal(await f.page.locator('#lvSave').count(), 1, '模式分区应有保存按钮 #lvSave');
  assert.equal(await f.page.locator('#lvStatus').count(), 1, '模式分区应有状态文字 #lvStatus');
});

/**
 * 场景：SC-03 保存人工指定 V2：载荷局部提交、设置文件落盘、读取回人工指定、刷新回显。
 * 输入：【文件】package.json 未声明 litenvi-node；【界面】点选 V2 → 状态区提示未保存 → 点保存 → 刷新页面。
 * 预期：恰一次 POST /api/tasks/settings 且载荷为 litenvi 局部分区；settings.json litenvi.enabled=true；
 * 读取返回 source=manual、mode=v2；刷新后回显选中 V2。
 * 单号：REQ-20261214-004。
 */
test('SC-03 保存人工指定V2落盘并刷新回显', async function test_SC_03_保存人工指定V2落盘并刷新回显(t) {
  // 输入：未声明依赖项目打开任务流程面板。
  const f = await i_openSettings(t, { seed: f_SEED_PKG({ express: '^4.0.0' }), panel: '任务流程' });
  await f_waitModeSection(f);
  // 输入：草稿改为 V2，状态区提示未保存，再点保存。
  await f_RADIO(f.page, 'v2').check();
  await f_waitStatus(f, '有未保存的更改');
  await f.page.locator('#lvSave').click();
  await f_waitStatus(f, '已保存');
  // 预期 1：恰一次保存请求，载荷为 litenvi 局部分区。
  const posts = f.requests('POST', '/api/tasks/settings');
  assert.equal(posts.length, 1, `应恰好一次任务设置保存请求，实际：${posts.length}`);
  assert.deepEqual(f_bodyOf(posts[0]), { litenvi: { enabled: true } }, `保存载荷应为 litenvi 局部分区，实际：${JSON.stringify(f_bodyOf(posts[0]))}`);
  // 预期 2（独立落盘事实）：设置文件写入人工指定值。
  const saved = JSON.parse(f.environment.fs.readTextFile(f_SETTINGS_FILE));
  assert.equal(saved.litenvi.enabled, true, '设置文件 litenvi.enabled 应为 true');
  // 预期 3：读取回人工指定与生效 V2。
  const back = await f.environment.http.request('GET', '/api/tasks/settings');
  assert.equal(back.json.settings.litenvi.source, 'manual', '保存后生效值来源应为人工指定（manual）');
  assert.equal(back.json.settings.litenvi.mode, 'v2', '保存后生效模式应为 v2');
  // 输入：刷新页面，等设置视图恢复后回看分区（实现后路径，预算放宽）。
  await f.page.reload();
  await f_waitModeSection(f, 20_000);
  // 预期 4：刷新回显人工指定的 V2。
  assert.equal(await f_RADIO(f.page, 'v2').isChecked(), true, '刷新后应回显人工指定的 V2');
  assert.equal(await f_RADIO(f.page, 'follow').isChecked(), false, '刷新后不应回显跟随依赖');
});

/**
 * 场景：SC-04 非法 litenvi 载荷整体拒绝，不产生半截配置。
 * 输入：【文件】package.json 未声明 litenvi-node；【接口】POST /api/tasks/settings 携带 litenvi.enabled='yes'，随后 GET 回读。
 * 预期：保存请求返回 400；回读仍带出 litenvi 分区且 enabled 保持 null（未写入人工指定值）。
 * 单号：REQ-20261214-004。
 */
test('SC-04 非法litenvi载荷整体拒绝不落半截配置', async function test_SC_04_非法litenvi载荷整体拒绝不落半截配置(t) {
  // 输入：未声明依赖项目打开看板，直发带非法值的保存请求。
  const f = await i_openBoard(t, { seed: f_SEED_PKG({ express: '^4.0.0' }) });
  const r = await f.environment.http.request('POST', '/api/tasks/settings', { litenvi: { enabled: 'yes' } });
  // 本单新行为：enabled 非布尔应整体拒绝（未实现时服务端忽略 litenvi 键返回 200 → 红灯）。
  assert.equal(r.status, 400, `enabled 非布尔应整体拒绝（400），实际返回：${r.status}`);
  // 预期 2：拒绝后无半截配置——回读分区 enabled 仍为 null。
  const back = await f.environment.http.request('GET', '/api/tasks/settings');
  const litenvi = back.json.settings.litenvi;
  assert.ok(litenvi && typeof litenvi === 'object', `回读应仍带出 litenvi 分区，实际：${JSON.stringify(back.json.settings)}`);
  assert.equal(litenvi.enabled, null, '拒绝后不得写入人工指定值（enabled 应保持 null）');
});

/**
 * 场景：SC-05 人工指定后改回「跟随项目依赖」，生效模式恢复清单推导。
 * 输入：【文件】package.json 已声明 litenvi-node；【接口】先 POST 保存 enabled=false（人工 V1），再 POST 保存 enabled=null（跟随）。
 * 预期：改回后 enabled=null、mode 回到 v2、source 回到 manifest。
 * 单号：REQ-20261214-004。
 */
test('SC-05 人工指定后改回跟随依赖恢复清单推导', async function test_SC_05_人工指定后改回跟随依赖恢复清单推导(t) {
  // 输入：已声明依赖项目（清单推导为 V2）先人工指定 V1，再改回跟随依赖。
  const f = await i_openBoard(t, { seed: f_SEED_PKG({ 'litenvi-node': '^1.0.0' }) });
  const first = await f.environment.http.request('POST', '/api/tasks/settings', { litenvi: { enabled: false } });
  assert.equal(first.status, 200, '保存人工指定 V1 应成功');
  const second = await f.environment.http.request('POST', '/api/tasks/settings', { litenvi: { enabled: null } });
  assert.equal(second.status, 200, '改回跟随依赖应保存成功');
  // 本单新行为：enabled=null 表达「跟随依赖」（未实现时 null 会被忽略或拒绝 → 红灯）。
  const litenvi = second.json.settings.litenvi;
  assert.ok(litenvi && typeof litenvi === 'object', `保存响应应带出归一后的 litenvi 分区，实际：${JSON.stringify(second.json.settings)}`);
  assert.equal(litenvi.enabled, null, '改回跟随依赖后 enabled 应为 null');
  assert.equal(litenvi.mode, 'v2', '清单已声明依赖，生效模式应回到 v2');
  assert.equal(litenvi.source, 'manifest', '生效值来源应回到按项目依赖推导（manifest）');
});
