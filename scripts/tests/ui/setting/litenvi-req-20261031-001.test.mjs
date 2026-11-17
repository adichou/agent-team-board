// 设置页保存项目级 litenvi 开关，Agent 通过真实 CLI 领取分析和开发任务并读取提示词。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { t_openBoard, t_boardData, t_item, t_PROJECT_ROOT, t_BOARD_ROOT, t_REGISTRY_FILE } from '../../lib/lite-board.mjs';
import { t_createMockAgent } from '../../lib/mock-agent.mjs';

const f_SETTINGS = `${t_BOARD_ROOT}/runtime/tasks/settings.json`;
const f_agent = t_createMockAgent({ projectRoot: t_PROJECT_ROOT });

// 私有：经页面设置入口修改草稿并保存，不隐藏断言。
async function f_saveLitenvi(page, enabled) {
  await page.locator('.view-tab[data-view="settings"]').click();
  await page.locator('#tsLitenvi').selectOption(String(enabled));
  await page.locator('#tsSave').click();
  await page.locator('#tsStatus').filter({ hasText: '已保存' }).waitFor();
}

/**
 * 场景：用户在设置页启用、刷新、切换英文并关闭 litenvi。
 * 输入：【文件】空项目配置；【界面】是否引入 litenvi 依赖选择是、保存、刷新两次、切英文、关闭并保存。
 * 预期：默认否；严格布尔持久化；刷新无写副作用；中英文一致且关闭可保存。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-01 默认关闭、保存回显与双语', async function testLitenviSettingsRoundtrip(t) {
  // 输入：空项目打开设置页。
  const f = await t_openBoard(t);
  await f.page.locator('.view-tab[data-view="settings"]').click();
  // 预期 1：新配置默认否。
  await expect(f.page.getByLabel('是否引入 litenvi 依赖'), '新项目应默认不引入 litenvi').toHaveValue('false');
  assert.equal(f.requests('POST', '/api/tasks/settings').length, 0, '初次读取设置不应保存');

  // 输入：开启后保存，两次重新读取。
  await f_saveLitenvi(f.page, true);
  // 预期 2：落盘与刷新回显一致，读取不触发保存。
  assert.equal(JSON.parse(f.environment.fs.readTextFile(f_SETTINGS)).litenvi.enabled, true, '开启应持久化为布尔 true');
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await expect(f.page.locator('#tsLitenvi'), '刷新后应保留开启状态').toHaveValue('true');
  }
  assert.equal(f.requests('POST', '/api/tasks/settings').length, 1, '刷新两次不能产生额外设置写入');

  // 输入：切换英文并关闭。
  await f.page.locator('#btnLang').click();
  // 预期 3：英文标签与选项可读，关闭可保存。
  await expect(f.page.getByLabel('Use litenvi dependencies'), '英文界面应翻译配置标签').toHaveValue('true');
  await expect(f.page.locator('#tsLitenvi option[value="false"]'), '默认选项应翻译为 No').toHaveText('No');
  await f.page.locator('#tsLitenvi').selectOption('false');
  await f.page.locator('#tsSave').click();
  await f.page.locator('#tsStatus').filter({ hasText: 'Saved' }).waitFor();
  assert.equal(JSON.parse(f.environment.fs.readTextFile(f_SETTINGS)).litenvi.enabled, false, '关闭应持久化为布尔 false');
});

/**
 * 场景：Node 项目开启后，Agent 领取需求分析与 Bug 开发任务。
 * 输入：【文件】package.json、一条 accepted 需求、一条 planned Bug；【界面】开启并保存；【Agent】创建两类任务并领取。
 * 预期：分析要求引入 litenvi-node 并编写可执行 Blackbox 用例；开发以 lint 和本单用例通过为目标；子代理规范包含同一要求。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-02 Node 分析与开发提示词贯通', async function testNodeLitenviWorkflow(t) {
  // 输入：真实 CLI 驱动需求分析与独立 Bug 开发。
  const bugId = 'BUG-20261001-002';
  const f = await t_openBoard(t, t_boardData({ items: [t_item(1, { status: 'accepted' }), t_item(2, { id: bugId, type: 'bug', status: 'planned' })], seed(fs) {
    fs.writeFileSync(`${t_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'node-app', version: '1.0.0' }));
  } }));
  await f_saveLitenvi(f.page, true);
  const analysis = await f_agent.json(['refine', 'create']);
  const analysisRun = await f_agent.json(['refine', 'next', '--by', 'litenvi-analysis']);
  const development = await f_agent.json(['batch', 'create']);
  const developmentRun = await f_agent.json(['batch', 'next', '--by', 'litenvi-development']);

  // 预期 1：主调度与领取后的分析要求一致，不再限制为只改 markdown。
  assert.match(analysis.prompt, /litenvi-node/, 'Node 分析应明确引入 litenvi-node');
  assert.match(analysis.prompt, /可执行.*Blackbox/, '分析应编写可执行 Blackbox 测试');
  assert.doesNotMatch(analysis.prompt, /需求只补 README|design\/test-cases 留待开发阶段|只编辑条目目录下 markdown/, '开启后不应残留仅补文档的限制');
  assert.match(analysisRun.testingInstructions, /litenvi-node/, '分析子代理领取结果应携带测试要求');

  // 预期 2：开发主调度与实际 worker 规范都有 lint 和本单测试目标。
  assert.match(development.prompt, /lint 静态扫描.*本需求或 Bug.*测试用例.*通过/, '开发主调度应明确 lint 与本单测试通过目标');
  const spec = f.environment.fs.readTextFile(developmentRun.workerSpec);
  assert.match(spec, /lint 静态扫描.*本需求或 Bug.*测试用例.*通过/, '开发子代理实际读取的执行规范应包含目标');
  assert.match(spec, /litenvi-node/, '开发执行规范应使用对应的 Node 环境库');
  assert.equal(analysisRun.type, 'requirement', '分析应领取需求');
  assert.equal(developmentRun.itemId, bugId, '开发应领取本单独立 Bug');
});

/**
 * 场景：SwiftPM、Xcode 和未知技术栈项目开启分析。
 * 输入：【文件】分别为 Package.swift、App.xcodeproj、无技术栈标记；【界面】开启并保存；【Agent】创建分析。
 * 预期：Swift 项目选择 litenvi-swift 与 SwiftPM；未知技术栈明确说明不支持且不编造库；每项目独立识别。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-03 Swift 与不支持技术栈', async function testLitenviStackSelection(t) {
  // 输入：三个独立的内存项目世界。
  for (const marker of ['Package.swift', 'App.xcodeproj', null]) {
    const f = await t_openBoard(t, t_boardData({ items: [t_item(1, { status: 'accepted' })], seed(fs) {
      if (marker === 'Package.swift') fs.writeFileSync(`${t_PROJECT_ROOT}/${marker}`, '// swift-tools-version: 6.0\n');
      if (marker === 'App.xcodeproj') fs.mkdirSync(`${t_PROJECT_ROOT}/${marker}`);
    } }));
    await f_saveLitenvi(f.page, true);
    const analysis = await f_agent.json(['refine', 'create']);
    // 预期 1：技术栈决定实际依赖，不写死开发机路径。
    if (marker) {
      assert.match(analysis.prompt, /litenvi-swift/, `${marker} 应选择 litenvi-swift`);
      assert.match(analysis.prompt, /SwiftPM/, `${marker} 应按 SwiftPM 引入依赖`);
      assert.doesNotMatch(analysis.prompt, /引入 litenvi-node/, `${marker} 不应要求引入 Node 库`);
    } else {
      assert.match(analysis.prompt, /未识别.*Node.*Swift|暂不支持/, '未知技术栈应明确报告不支持');
    }
    assert.doesNotMatch(analysis.prompt, /\/Users\/adichou\/Documents\/src\/litenvi-/, '项目提示词不能写死本机库绝对路径');
  }
});

/**
 * 场景：旧配置、显式关闭和非法历史值下创建分析与开发任务。
 * 输入：【文件】litenvi 分别缺省、enabled=false、enabled="true"，accepted 需求和 planned Bug；【Agent】创建任务。
 * 预期：三种情况提示词逐字一致，保留原分析文档范围，未注入 litenvi 指令。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-04 关闭时原提示词保持一致', async function testLitenviDisabledCompatibility(t) {
  let baseline;
  // 输入：严格布尔开关的三种关闭形态。
  for (const litenvi of [undefined, { enabled: false }, { enabled: 'true' }]) {
    await t_openBoard(t, t_boardData({ items: [t_item(1, { status: 'accepted' }), t_item(2, { id: 'BUG-20261001-002', type: 'bug', status: 'planned' })], seed(fs) {
      fs.mkdirSync(`${t_BOARD_ROOT}/runtime/tasks`, { recursive: true });
      fs.writeFileSync(f_SETTINGS, JSON.stringify({ version: 1, litenvi }));
    } }));
    const analysis = await f_agent.json(['refine', 'create']);
    const development = await f_agent.json(['batch', 'create']);
    const observed = { analysis: analysis.prompt, development: development.prompt };
    baseline ??= observed;
    // 预期 1：所有关闭形态生成完全相同的原提示词。
    assert.deepEqual(observed, baseline, '缺省、关闭与非法历史值的两类提示词必须逐字一致');
    assert.match(analysis.prompt, /需求只补 README/, '关闭时保留原文档完善要求');
    assert.doesNotMatch(analysis.prompt + development.prompt, /litenvi/, '关闭时不注入 litenvi 要求');
  }
});

/**
 * 场景：设置保存失败后重试，并切换至另一个项目。
 * 输入：【文件】注册两个项目；【网络】首次保存返回 503；【界面】开启、保存失败、重试、切换项目。
 * 预期：失败保留草稿且未写盘；重试成功只影响原项目，新项目默认关闭。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-05 保存失败重试与项目隔离', async function testLitenviSaveFailureAndIsolation(t) {
  const second = '/mock/second-litenvi';
  // 输入：两个注册项目，后端首次保存失败。
  const f = await t_openBoard(t, { seed(fs) {
    fs.mkdirSync(`${second}/agent-team-board/data/requirements`, { recursive: true });
    fs.mkdirSync(`${second}/agent-team-board/runtime`, { recursive: true });
    fs.writeFileSync(t_REGISTRY_FILE, JSON.stringify({ version: 1, projects: [t_PROJECT_ROOT, second] }));
  } });
  await f.page.locator('.view-tab[data-view="settings"]').click();
  await f.page.locator('#tsLitenvi').selectOption('true');
  await f.environment.http.injectFault({ method: 'POST', path: '/api/tasks/settings', phase: 'response', status: 503, body: { error: '保存失败测试' }, once: true });
  await f.page.locator('#tsSave').click();
  // 预期 1：失败后保留草稿，允许重试。
  await expect(f.page.locator('#tsStatus'), '保存失败应显示可重试反馈').toContainText('保存失败');
  await expect(f.page.locator('#tsLitenvi'), '保存失败应保留开启草稿').toHaveValue('true');
  await expect(f.page.locator('#tsSave'), '保存失败后应允许重试').toBeEnabled();
  await f.page.locator('#tsSave').click();
  await f.page.locator('#tsStatus').filter({ hasText: '已保存' }).waitFor();
  // 预期 2：原项目保存成功，新项目仍默认关闭。
  assert.equal(JSON.parse(f.environment.fs.readTextFile(f_SETTINGS)).litenvi.enabled, true, '重试应保存原项目开关');
  await f.page.locator('#projectSel').selectOption(second);
  await expect(f.page.locator('#tsLitenvi'), '项目切换不能继承上个项目开关').toHaveValue('false');
});

/**
 * 场景：两类任务开启后，用户关闭设置，原任务仍领取原策略。
 * 输入：【文件】Node 项目、accepted 需求和 planned Bug；【界面】开启后创建任务，再关闭；【Agent】领取两类任务。
 * 预期：已创建任务的分析指令和开发规范保持开启策略，关闭只影响后续新任务。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-06 任务策略快照不受后续开关影响', async function testLitenviTaskPolicySnapshot(t) {
  // 输入：任务创建后再关闭配置。
  const f = await t_openBoard(t, t_boardData({ items: [t_item(1, { status: 'accepted' }), t_item(2, { id: 'BUG-20261001-002', type: 'bug', status: 'planned' })], seed(fs) {
    fs.writeFileSync(`${t_PROJECT_ROOT}/package.json`, '{"name":"node-app"}');
  } }));
  await f_saveLitenvi(f.page, true);
  await f_agent.json(['refine', 'create']);
  await f_agent.json(['batch', 'create']);
  await f_saveLitenvi(f.page, false);
  const analysis = await f_agent.json(['refine', 'next', '--by', 'snapshot-analysis']);
  const development = await f_agent.json(['batch', 'next', '--by', 'snapshot-development']);
  // 预期 1：任务冻结策略与创建时保持一致。
  assert.match(analysis.testingInstructions, /可执行.*Blackbox/, '已创建分析任务不能丢失 Blackbox 用例要求');
  assert.match(f.environment.fs.readTextFile(development.workerSpec), /lint 静态扫描.*本需求或 Bug/, '已创建开发任务应保持本单测试目标');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(f_SETTINGS)).litenvi.enabled, false, '全局开关实际已关闭，任务仍沿用原快照');
});

/**
 * 场景：包含 Node 与 Swift 的混合项目启动分析。
 * 输入：【文件】package.json、Package.swift 和一条 accepted 需求；【界面】开启并保存；【Agent】创建分析任务。
 * 预期：两个栈都获得对应依赖指令，不将 Node 工具清单误判为整个项目的唯一技术栈。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-07 混合技术栈分别引入对应依赖', async function testLitenviMixedStacks(t) {
  // 输入：同时具有两个技术栈清单的项目。
  const f = await t_openBoard(t, t_boardData({ items: [t_item(1, { status: 'accepted' })], seed(fs) {
    fs.writeFileSync(`${t_PROJECT_ROOT}/package.json`, '{"name":"swift-build-tools"}');
    fs.writeFileSync(`${t_PROJECT_ROOT}/Package.swift`, '// swift-tools-version: 6.0\n');
  } }));
  await f_saveLitenvi(f.page, true);
  const analysis = await f_agent.json(['refine', 'create']);
  // 预期 1：保留两个技术栈的依赖要求。
  assert.match(analysis.prompt, /Node.js：引入 litenvi-node/, 'Node 部分应使用 litenvi-node');
  assert.match(analysis.prompt, /Swift：通过 SwiftPM.*引入 litenvi-swift/, 'Swift 部分应使用 litenvi-swift');
});
