// 通过设置页和 Agent CLI 核验开启后的测试范围要求，以及默认关闭的兼容行为。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { openBoard, boardData, item, PROJECT_ROOT } from '../lite-board.mjs';
import { createMockAgent } from '../mock-agent.mjs';

/**
 * 场景：用户选择是否引入 litenvi 后，开发主调度和领取规范明确对应的测试范围。
 * 输入：【文件】Node 项目与一条 planned 需求；【界面】分别关闭、开启 litenvi 并保存；【Agent】创建和领取开发任务。
 * 预期：开启明确无需运行全量用例，同时保留 lint 与本单测试要求；关闭不增加全量豁免。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-SCOPE-01 开启后明确无需运行全量用例', async function testLitenviExplicitTestScope(t) {
  // 输入：两个独立内存世界分别验证关闭和开启。
  for (const enabled of [false, true]) {
    const f = await openBoard(t, boardData({ items: [item(1, { status: 'planned' })], seed(fs) {
      fs.writeFileSync(`${PROJECT_ROOT}/package.json`, '{"name":"node-app"}');
    } }));
    await f.page.locator('.view-tab[data-view="settings"]').click();
    await f.page.locator('#tsLitenvi').selectOption(String(enabled));
    await f.page.locator('#tsSave').click();
    await f.page.locator('#tsStatus').filter({ hasText: '已保存' }).waitFor();
    const agent = createMockAgent({ projectRoot: PROJECT_ROOT });
    const batch = await agent.json(['batch', 'create']);
    const run = await agent.json(['batch', 'next', '--by', 'litenvi-test-scope']);
    const spec = f.environment.fs.readTextFile(run.workerSpec);

    // 预期 1：两处真正交付给执行者的文本遵循同一范围。
    if (enabled) {
      assert.match(batch.prompt, /只运行 lint 静态扫描和本需求或 Bug 所涉及的测试用例，无需运行全量用例/, '开启后的主调度应明确无需全量，仅运行 lint 和本单测试');
      assert.match(spec, /只运行 lint 静态扫描和本需求或 Bug 所涉及的测试用例，无需运行全量用例/, '开启后的开发执行规范应明确无需全量，仅运行 lint 和本单测试');
    } else {
      assert.doesNotMatch(batch.prompt, /无需运行全量用例/, '关闭时主调度不能获得全量测试豁免');
      assert.doesNotMatch(spec, /无需运行全量用例/, '关闭时开发执行规范不能获得全量测试豁免');
    }
  }
});

/**
 * 场景：开启 litenvi 后，AI 分析领取规格变更需求时收到受影响用例说明与直接修订要求。
 * 输入：【文件】Node 项目与一条 accepted 需求；【界面】开启 litenvi；【Agent】创建并领取分析任务。
 * 预期：主调度与领取指令要求先在用例文档说明影响，再直接修改受影响用例。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-SCOPE-02 分析说明规格影响并直接修改用例', async function testAnalysisRevisesAffectedCases(t) {
  // 输入：从真实设置入口开启后创建分析任务。
  const f = await openBoard(t, boardData({ items: [item(1, { status: 'accepted' })], seed(fs) {
    fs.writeFileSync(`${PROJECT_ROOT}/package.json`, '{"name":"node-app"}');
  } }));
  await f.page.locator('.view-tab[data-view="settings"]').click();
  await f.page.locator('#tsLitenvi').selectOption('true');
  await f.page.locator('#tsSave').click();
  await f.page.locator('#tsStatus').filter({ hasText: '已保存' }).waitFor();
  const agent = createMockAgent({ projectRoot: PROJECT_ROOT });
  const batch = await agent.json(['refine', 'create']);
  const run = await agent.json(['refine', 'next', '--by', 'analysis-case-impact']);

  // 预期 1：两个执行入口均明确记录受影响用例及变更依据。
  assert.match(batch.prompt, /规格影响.*用例.*test-cases\.md.*用例编号.*影响.*修订原因/, '分析主调度应要求在用例文档逐项说明规格影响与修订依据');
  assert.match(run.testingInstructions, /规格影响.*用例.*test-cases\.md.*用例编号.*影响.*修订原因/, '分析领取结果应包含同一影响说明要求');

  // 预期 2：影响说明后直接修订用例，不将实际修改推到开发阶段。
  assert.match(batch.prompt, /随后直接修改受影响的可执行用例/, '分析主调度应要求直接修改受影响的可执行用例');
  assert.match(run.testingInstructions, /随后直接修改受影响的可执行用例/, '分析执行者应实际修订用例，不能只写说明');
});

/**
 * 场景：开启 litenvi 后，AI 开发收到禁止篡改用例与 lint 规则的明确约束。
 * 输入：【文件】Node 项目与一条 planned 需求；【界面】开启 litenvi；【Agent】创建并领取开发任务。
 * 预期：主调度与 worker 规范均禁止为通过而删改用例、调整 lint 规则；用例问题返回分析处理。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-SCOPE-03 开发不得删改用例或修改lint规则换取通过', async function testDevelopmentPreservesCasesAndLint(t) {
  // 输入：从真实设置入口开启后创建开发任务。
  const f = await openBoard(t, boardData({ items: [item(1, { status: 'planned' })], seed(fs) {
    fs.writeFileSync(`${PROJECT_ROOT}/package.json`, '{"name":"node-app"}');
  } }));
  await f.page.locator('.view-tab[data-view="settings"]').click();
  await f.page.locator('#tsLitenvi').selectOption('true');
  await f.page.locator('#tsSave').click();
  await f.page.locator('#tsStatus').filter({ hasText: '已保存' }).waitFor();
  const agent = createMockAgent({ projectRoot: PROJECT_ROOT });
  const batch = await agent.json(['batch', 'create']);
  const run = await agent.json(['batch', 'next', '--by', 'development-integrity']);
  const spec = f.environment.fs.readTextFile(run.workerSpec);

  // 预期 1：为通过而篡改用例或 lint 规则的路径被明确禁止。
  assert.match(batch.prompt, /绝对不允许通过删减或修改用例.*让用例通过/, '开发主调度应明确禁止删改用例换取通过');
  assert.match(spec, /绝对不允许通过删减或修改用例.*让用例通过/, '开发执行规范应明确禁止删改用例换取通过');
  assert.match(batch.prompt, /绝对不允许通过修改.*lint 规则.*让 lint 通过/, '开发主调度应明确禁止调整 lint 规则换取通过');
  assert.match(spec, /绝对不允许通过修改.*lint 规则.*让 lint 通过/, '开发执行规范应明确禁止调整 lint 规则换取通过');

  // 预期 2：用例问题归分析修订，开发不再被指示自行补齐或删改已确认用例。
  assert.match(spec, /用例缺失.*先返回 AI 分析阶段.*用例修订.*继续开发/, '用例缺失或规格不一致应先返回分析修订后再开发');
  assert.doesNotMatch(spec, /缺失或不完整的用例先补齐并跑红/, '开发执行规范不能残留自行补齐用例的旧要求');
  assert.doesNotMatch(spec, /test-cases\.md 补用例跑红|先补用例跑红/, '开启后的开发规范不能继续指示开发执行者修改用例');
});

/**
 * 场景：开启 litenvi 后，两阶段任务指向可直接读取的各自技能文件；关闭保持原提示词。
 * 输入：【文件】Node 项目、accepted 需求和 planned Bug；【界面】分别关闭、开启 litenvi；【Agent】创建并领取两阶段任务。
 * 预期：分析引用 litenvi-refine，开发引用 litenvi-dev，路径来自当前插件且文件可读；关闭不新增技能指令。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-SCOPE-04 按阶段接入可读取的技能入口', async function testLitenviPhaseSkillEntrypoints(t) {
  // 输入：从真实页面保存模式，实际创建、领取任务。
  for (const enabled of [false, true]) {
    const f = await openBoard(t, boardData({ items: [item(1, { status: 'accepted' }), item(2, { id: 'BUG-20261001-002', type: 'bug', status: 'planned' })], seed(fs) {
      fs.writeFileSync(`${PROJECT_ROOT}/package.json`, '{"name":"node-app"}');
    } }));
    await f.page.locator('.view-tab[data-view="settings"]').click();
    await f.page.locator('#tsLitenvi').selectOption(String(enabled));
    await f.page.locator('#tsSave').click();
    await f.page.locator('#tsStatus').filter({ hasText: '已保存' }).waitFor();
    const agent = createMockAgent({ projectRoot: PROJECT_ROOT });
    const analysis = await agent.json(['refine', 'create']);
    const analysisRun = await agent.json(['refine', 'next', '--by', 'skill-analysis']);
    const development = await agent.json(['batch', 'create']);
    const developmentRun = await agent.json(['batch', 'next', '--by', 'skill-development']);
    const spec = f.environment.fs.readTextFile(developmentRun.workerSpec);
    const refinePath = fileURLToPath(new URL('../../../skills/litenvi-refine/SKILL.md', import.meta.url));
    const devPath = fileURLToPath(new URL('../../../skills/litenvi-dev/SKILL.md', import.meta.url));

    // 预期 1：技能路由属于实际阶段，主调度与执行者拿到相同且可读取的插件资源。
    if (enabled) {
      assert.ok(analysis.prompt.includes(`litenvi-refine skill：${refinePath}`), '分析主调度应给出当前插件的 refine 技能路径');
      assert.ok(analysisRun.testingInstructions.includes(`litenvi-refine skill：${refinePath}`), '分析领取指令应携带相同 refine 技能路径');
      assert.ok(development.prompt.includes(`litenvi-dev skill：${devPath}`), '开发主调度应给出当前插件的 dev 技能路径');
      assert.ok(spec.includes(`litenvi-dev skill：${devPath}`), '开发执行规范应携带相同 dev 技能路径');
      assert.doesNotThrow(() => f.environment.fs.readTextFile(refinePath), undefined, '分析提示词引用的技能文件必须可读取');
      assert.doesNotThrow(() => f.environment.fs.readTextFile(devPath), undefined, '开发提示词引用的技能文件必须可读取');
    } else {
      assert.doesNotMatch(analysis.prompt, /litenvi-refine skill：/, '关闭时分析不能新增 litenvi 技能要求');
      assert.doesNotMatch(development.prompt + spec, /litenvi-dev skill：/, '关闭时开发及执行规范不能新增 litenvi 技能要求');
    }
  }
});
