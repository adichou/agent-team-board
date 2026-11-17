// 通过设置页和 Agent CLI 核验开启后的测试范围要求，以及默认关闭的兼容行为。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { t_openBoard, t_boardData, t_item, t_PROJECT_ROOT, t_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { t_createMockAgent, t_hookPluginRoot } from '../../lib/mock-agent.mjs';

/**
 * 场景：用户选择是否引入 litenvi 后，开发主调度和领取规范明确对应的测试范围。
 * 输入：【文件】Node 项目与一条 planned 需求；【界面】分别关闭、开启 litenvi 并保存；【Agent】创建和领取开发任务。
 * 预期：开启明确无需运行全量用例，同时保留 lint 与本单测试要求；关闭不增加全量豁免。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-SCOPE-01 开启后明确无需运行全量用例', async function testLitenviExplicitTestScope(t) {
  // 输入：两个独立内存世界分别验证关闭和开启。
  for (const enabled of [false, true]) {
    const f = await t_openBoard(t, t_boardData({ items: [t_item(1, { status: 'planned' })], seed(fs) {
      fs.writeFileSync(`${t_PROJECT_ROOT}/package.json`, '{"name":"node-app"}');
    } }));
    await f.page.locator('.view-tab[data-view="settings"]').click();
    await f.page.locator('#tsLitenvi').selectOption(String(enabled));
    await f.page.locator('#tsSave').click();
    await f.page.locator('#tsStatus').filter({ hasText: '已保存' }).waitFor();
    const agent = t_createMockAgent({ projectRoot: t_PROJECT_ROOT });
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
  const f = await t_openBoard(t, t_boardData({ items: [t_item(1, { status: 'accepted' })], seed(fs) {
    fs.writeFileSync(`${t_PROJECT_ROOT}/package.json`, '{"name":"node-app"}');
  } }));
  await f.page.locator('.view-tab[data-view="settings"]').click();
  await f.page.locator('#tsLitenvi').selectOption('true');
  await f.page.locator('#tsSave').click();
  await f.page.locator('#tsStatus').filter({ hasText: '已保存' }).waitFor();
  const agent = t_createMockAgent({ projectRoot: t_PROJECT_ROOT });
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
  const f = await t_openBoard(t, t_boardData({ items: [t_item(1, { status: 'planned' })], seed(fs) {
    fs.writeFileSync(`${t_PROJECT_ROOT}/package.json`, '{"name":"node-app"}');
  } }));
  await f.page.locator('.view-tab[data-view="settings"]').click();
  await f.page.locator('#tsLitenvi').selectOption('true');
  await f.page.locator('#tsSave').click();
  await f.page.locator('#tsStatus').filter({ hasText: '已保存' }).waitFor();
  const agent = t_createMockAgent({ projectRoot: t_PROJECT_ROOT });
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
    const f = await t_openBoard(t, t_boardData({ items: [t_item(1, { status: 'accepted' }), t_item(2, { id: 'BUG-20261001-002', type: 'bug', status: 'planned' })], seed(fs) {
      fs.writeFileSync(`${t_PROJECT_ROOT}/package.json`, '{"name":"node-app"}');
    } }));
    await f.page.locator('.view-tab[data-view="settings"]').click();
    await f.page.locator('#tsLitenvi').selectOption(String(enabled));
    await f.page.locator('#tsSave').click();
    await f.page.locator('#tsStatus').filter({ hasText: '已保存' }).waitFor();
    const agent = t_createMockAgent({ projectRoot: t_PROJECT_ROOT });
    const analysis = await agent.json(['refine', 'create']);
    const analysisRun = await agent.json(['refine', 'next', '--by', 'skill-analysis']);
    const development = await agent.json(['batch', 'create']);
    const developmentRun = await agent.json(['batch', 'next', '--by', 'skill-development']);
    const spec = f.environment.fs.readTextFile(developmentRun.workerSpec);
    const refinePath = fileURLToPath(new URL('../../../../skills/litenvi-refine/SKILL.md', import.meta.url));
    const devPath = fileURLToPath(new URL('../../../../skills/litenvi-dev/SKILL.md', import.meta.url));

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

/**
 * 场景：litenvi 分析任务按背景、痛点、规格顺序完善，并对缺失用户信息发起引导。
 * 输入：【文件】Node 项目与 accepted 需求；【界面】开启 litenvi；【Agent】创建和领取分析任务。
 * 预期：两个入口要求引导补充、正常流程先于异常流程、提供界面设计，再按规格维度统计和分组用例。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-SCOPE-05 分析三段式及规格到用例的顺序', async function testStructuredAnalysisInstructions(t) {
  // 输入：真实保存设置后读取实际交付的分析指令。
  const f = await t_openBoard(t, t_boardData({ items: [t_item(1, { status: 'accepted' })], seed(fs) {
    fs.writeFileSync(`${t_PROJECT_ROOT}/package.json`, '{"name":"node-app"}');
  } }));
  await f.page.locator('.view-tab[data-view="settings"]').click();
  await f.page.locator('#tsLitenvi').selectOption('true');
  await f.page.locator('#tsSave').click();
  await f.page.locator('#tsStatus').filter({ hasText: '已保存' }).waitFor();
  const agent = t_createMockAgent({ projectRoot: t_PROJECT_ROOT });
  const batch = await agent.json(['refine', 'create']);
  const run = await agent.json(['refine', 'next', '--by', 'structured-analysis']);

  // 预期 1：主调度与领取要求明确相同的文档和引导顺序。
  assert.match(batch.prompt, /背景 → 痛点 → 规格/, '主调度应明确三段式分析顺序');
  assert.match(run.testingInstructions, /背景 → 痛点 → 规格/, '分析执行者应收到同一三段式要求');
  assert.match(run.testingInstructions, /用户输入.*不足.*引导.*refine hold/, '背景或痛点不足应通过现有引导通道补充用户信息');
  assert.match(batch.prompt, /先正常流程，后异常流程/, '规格必须先正常流程、后异常流程');
  assert.match(run.testingInstructions, /涉及界面调整.*界面设计.*ui-demo\.html/, '涉及界面调整应要求设计与可交互演示');
  assert.match(run.testingInstructions, /先写用例统计，再按规格维度分组.*用例/, '用例文档必须先统计、再按规格维度组织用例');
});

/**
 * 场景：分析任务读取三段式需求/Bug，保持缺失信息提示和嵌套界面演示门槛。
 * 输入：【文件】完整三段式需求/Bug、各主段待补需求、缺演示的界面需求和标题表明界面的 Bug；【Agent】逐项领取并完成。
 * 预期：完整文档无旧标题缺失误报；缺背景仍提示；缺演示拒绝完成，工具补齐后实际收口。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-SCOPE-06 三段式正文与界面演示检查兼容', async function testStructuredAnalysisDocumentCompatibility(t) {
  const complete = '# 条目\n\n## 背景\n用户每天通过命令导出指定范围的记录，用于已有的离线核对工作。\n\n## 痛点\n用户反馈空记录时没有明确退出结果，无法区分无数据与执行失败。\n\n## 规格\n### 正常流程\n命令导出选择范围内的记录，保留顺序并写入指定输出文件。\n### 异常流程\n无记录时返回明确提示；写入失败时保留原有输出内容。\n';
  const ids = ['REQ-20261001-001', 'BUG-20261001-002', 'REQ-20261001-003', 'REQ-20261001-004', 'BUG-20261001-005', 'REQ-20261001-006', 'REQ-20261001-007'];
  const uiText = complete + '\n### 界面设计\n保存按钮在请求期间置灰。\n#### 界面展示\n[交互演示](./ui-demo.html)\n';
  // 输入：真实候选文档使用新的三段式，保留一个用户信息缺口和一个 UI 产物缺口。
  const f = await t_openBoard(t, t_boardData({ sourceDirectories: [t_hookPluginRoot()], items: [
    t_item(1, { status: 'accepted', docs: { 'README.md': complete } }),
    t_item(2, { id: ids[1], type: 'bug', status: 'accepted', docs: { 'README.md': complete } }),
    t_item(3, { status: 'accepted', docs: { 'README.md': complete.replace('用户每天通过命令导出指定范围的记录，用于已有的离线核对工作。', '（待补充）') } }),
    t_item(4, { status: 'accepted', docs: { 'README.md': uiText } }),
    t_item(5, { id: ids[4], type: 'bug', status: 'accepted', docs: { 'README.md': complete.replace('# 条目', '# 导出按钮反馈缺失') } }),
    t_item(6, { status: 'accepted', docs: { 'README.md': complete.replace('用户反馈空记录时没有明确退出结果，无法区分无数据与执行失败。', '（待补充）') } }),
    t_item(7, { status: 'accepted', docs: { 'README.md': complete.split('## 规格')[0] + '## 规格\n### 正常流程\n（待补充）\n### 异常流程\n（待补充）\n' } }),
  ], seed(fs) {
    fs.writeFileSync(`${t_PROJECT_ROOT}/package.json`, '{"name":"node-app"}');
  } }));
  await f.page.locator('.view-tab[data-view="settings"]').click();
  await f.page.locator('#tsLitenvi').selectOption('true');
  await f.page.locator('#tsSave').click();
  await f.page.locator('#tsStatus').filter({ hasText: '已保存' }).waitFor();
  const agent = t_createMockAgent({ projectRoot: t_PROJECT_ROOT });
  await agent.json(['refine', 'create']);
  const observations = new Map();
  for (let i = 0; i < ids.length; i++) {
    const run = await agent.json(['refine', 'next', '--by', `structured-doc-${i}`]);
    observations.set(run.itemId, run);
    if (run.itemId !== ids[3]) await agent.call(['refine', 'release', run.runId, '--reason', '仅核对结构化缺失原因']);
  }

  // 预期 1：需求与 Bug 的新结构完整性检查可用，缺背景仍是实际缺失原因。
  assert.deepEqual(observations.get(ids[0]).reasons, [], '完整三段式需求不能误报缺少旧验收标题');
  assert.deepEqual(observations.get(ids[1]).reasons, [], '完整三段式 Bug 不能误报缺少旧四节标题');
  assert.ok(observations.get(ids[2]).reasons.some(reason => reason.includes('背景')), '背景待补时必须提示信息缺失，不能假定已完整');
  assert.ok(observations.get(ids[5]).reasons.some(reason => reason.includes('痛点')), '痛点待补时必须提示信息缺失，不能假定已完整');
  assert.ok(observations.get(ids[6]).reasons.some(reason => reason.includes('规格')), '只有正常异常标题与占位内容不能视为规格已完整');
  assert.ok(observations.get(ids[3]).reasons.some(reason => reason.includes('ui-demo.html')), '规格中的嵌套界面展示应检查实际演示文件');
  assert.ok(observations.get(ids[4]).reasons.some(reason => reason.includes('界面展示')), '三段式 Bug 标题中的界面信息仍须触发设计与演示检查');

  // 输入：分析工具实际修改文档，再提交缺演示的完成回执。
  const uiRun = observations.get(ids[3]);
  const write = await agent.write(`${t_BOARD_ROOT}/data/requirements/${ids[3]}/README.md`, uiText + '\n补充设计：失败后恢复保存入口，并保留当前草稿。\n');
  assert.equal(write.blocked, false, '分析工具应能写入条目设计文档');
  const rejected = await agent.run(['refine', 'done', uiRun.runId, '--summary', '三段式界面设计']);
  // 预期 2：不能因采用新结构而绕过原有界面演示门槛。
  assert.notEqual(rejected.code, 0, '三段式界面需求缺演示时也不得完成');
  assert.match(rejected.out + rejected.err, /ui-demo\.html/, '拒绝原因应指明缺少演示文件');
  assert.notEqual(JSON.parse(f.environment.fs.readTextFile(`${t_BOARD_ROOT}/runtime/refine/runs/${uiRun.runId}/run.json`)).phase, 'done', '缺少演示时分析运行不能被提前记为完成');
  const demoWrite = await agent.write(`${t_BOARD_ROOT}/data/requirements/${ids[3]}/ui-demo.html`, '<!doctype html><button onclick="this.disabled=true">保存</button>');
  assert.equal(demoWrite.blocked, false, '分析工具应能补齐条目内的可交互演示');
  const done = await agent.json(['refine', 'done', uiRun.runId, '--summary', '补齐三段式设计与演示']);
  assert.equal(done.result, 'done', '补齐实际演示后应正常完成分析');
  assert.ok(f.environment.fs.readTextFile(`${t_BOARD_ROOT}/data/requirements/${ids[3]}/ui-demo.html`).includes('<button'), '完成应有实际演示产物，不能只依赖成功回执');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${t_BOARD_ROOT}/runtime/refine/runs/${uiRun.runId}/run.json`)).phase, 'done', '补齐演示后完成结果应真实落入运行账本');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${t_BOARD_ROOT}/runtime/status/${ids[3]}.json`)).status, 'accepted', '分析完成不能代替人工变更条目状态');
});
