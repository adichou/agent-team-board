// 通过项目清单引入状态和 Agent CLI 核验开启后的测试范围要求，以及未引入时的兼容行为（REQ-20261031-001 去配置化）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { i_openBoard, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent, i_hookPluginRoot } from '../../lib/mock-agent.mjs';

// 源码夹具必须先于任何内存卷装配准备，业务数据仍在 mock 世界。
const f_HOOK_ROOT = i_hookPluginRoot();

// 私有：装配 Node 项目清单——dependencies 声明 litenvi-node 即视为引入。
const f_seedNodeProject = (enabled) => (fs) => {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({
    name: 'node-app', version: '1.0.0',
    ...(enabled ? { dependencies: { 'litenvi-node': '^1.0.0' } } : { dependencies: { express: '^4.0.0' } }),
  }));
};

// 私有：经任务页同一公开入口开出开发一轮，返回含调度提示词的回包（REQ-20261201-012 后 CLI 无 batch create）。
async function f_createDev(f) {
  const created = await f.environment.http.request('POST', '/api/batch/create', {});
  assert.equal(created.status, 200, `任务页开出开发一轮应成功：${JSON.stringify(created.json)}`);
  return created.json;
}
// 私有：经任务页同一公开入口开出分析一轮，返回含调度提示词的回包。
async function f_createRefine(f) {
  const created = await f.environment.http.request('POST', '/api/refine/create', {});
  assert.equal(created.status, 200, `任务页开出分析一轮应成功：${JSON.stringify(created.json)}`);
  return created.json;
}
// 私有：开发技能说明的目录（REQ-20261201-012 后目标合同由提示词与技能承载，不再看执行规范快照；
// REQ-20261211-010 技能重组后开发技能改名为 atb-dev 并分文件，登记与验证合同按目录整体核对）。
const f_devSkillDir = () => fileURLToPath(new URL('../../../../skills/atb-dev/', import.meta.url));
// 分析技能目录（真实仓库，经内存卷排除透传读取）。
const f_refineSkillDir = () => fileURLToPath(new URL('../../../../skills/atb-refine/', import.meta.url));
/** 输入：拼接指定技能目录全部 .md 正文。 */
function f_skillDirText(f, root) {
  return f.environment.fs.readdirSync(root, { recursive: true })
    .map((name) => String(name).split('\\').join('/'))
    .filter((name) => name.toLowerCase().endsWith('.md'))
    .sort()
    .map((name) => f.environment.fs.readTextFile(`${root}${name}`))
    .join('\n');
}
/** 输入：拼接 atb-dev 技能目录全部 .md 正文。 */

/**
 * 场景：清单引入 litenvi-node 后，开发主调度和交付技能明确对应的测试范围。
 * 输入：【文件】Node 项目与一条 planned 需求；【文件】分别未引入、引入 litenvi-node；【Agent】创建和领取开发任务。
 * 预期：引入后交付给执行者的技能文件写明无需全量、保留 lint 与本单测试要求，主调度给出 atb-dev
 * 技能文件路径；未引入不增加全量豁免（REQ-20261031-001；修订依据 REQ-20261211-010 SPEC-16：
 * 范围策略文字移入 atb-dev/v2.md，提示词只保留判定结果与技能文件路径）。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-SCOPE-01 引入后明确无需运行全量用例', async function testLitenviExplicitTestScope(t) {
  // 输入：两个独立内存世界分别验证未引入和引入。
  for (const enabled of [false, true]) {
    const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed: f_seedNodeProject(enabled) }));
    const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
    const batch = await f_createDev(f);
    await agent.json(['loop', 'next', '--by', 'litenvi-test-scope']);

    // 预期 1：交付给执行者的文本遵循同一范围（项目级策略在主调度提示词；技能说明始终写明
    // litenvi 场景的范围约定，故只在引入分支核对其内容一致）。
    if (enabled) {
      const skill = f_skillDirText(f, f_devSkillDir());
      assert.ok(batch.prompt.includes('atb-dev/v2.md'), '引入后的主调度应给出 atb-dev/v2.md 技能文件路径');
      assert.match(skill, /lint 静态扫描.*本需求或 Bug 所涉及的测试用例.*无需运行全量用例/, '引入后的开发技能说明应明确无需全量，仅运行 lint 和本单测试');
    } else {
      assert.doesNotMatch(batch.prompt, /无需运行全量用例/, '未引入时主调度不能获得全量测试豁免');
    }
  }
});

/**
 * 场景：引入 litenvi 后，AI 分析的交付技能写明受影响用例说明与直接修订要求。
 * 输入：【文件】引入 litenvi-node 的 Node 项目与一条 accepted 需求；【Agent】创建并领取分析任务。
 * 预期：交付技能（atb-refine/v2.md）要求先在用例文档说明影响、再直接修改受影响用例；主调度与
 * 领取指令给出 atb-refine 技能文件路径（REQ-20261031-001；修订依据 REQ-20261211-010 SPEC-16）。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-SCOPE-02 分析说明规格影响并直接修改用例', async function testAnalysisRevisesAffectedCases(t) {
  // 输入：清单引入 litenvi 后创建分析任务。
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' })], seed: f_seedNodeProject(true) }));
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const batch = await f_createRefine(f);
  const run = await agent.json(['refine', 'next', '--by', 'analysis-case-impact']);

  // 输入：交付给分析执行者的技能文件（atb-refine 目录整体）。
  const skillText = f_skillDirText(f, f_refineSkillDir());

  // 预期 1：主调度与领取指令给出 atb-refine 技能文件路径，影响说明要求在技能文件里。
  assert.ok(batch.prompt.includes('atb-refine/v2.md'), '分析主调度应给出 atb-refine/v2.md 技能文件路径');
  assert.ok(run.testingInstructions.includes('atb-refine/v2.md'), '分析领取结果应携带同一技能文件路径');
  assert.match(skillText, /规格影响.*用例.*test-cases\.md.*用例编号.*影响.*修订原因/, '分析技能应要求在用例文档逐项说明规格影响与修订依据');

  // 预期 2：影响说明后直接修订用例，不将实际修改推到开发阶段。
  assert.match(skillText, /随后直接修改受影响的可执行用例/, '分析技能应要求直接修改受影响的可执行用例');
});

/**
 * 场景：引入 litenvi 后，AI 开发收到禁止篡改用例与 lint 规则的明确约束。
 * 输入：【文件】引入 litenvi-node 的 Node 项目与一条 planned 需求；【Agent】创建并领取开发任务。
 * 预期：主调度与 worker 规范均禁止为通过而删改用例、调整 lint 规则；用例问题返回分析处理。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-SCOPE-03 开发不得删改用例或修改lint规则换取通过', async function testDevelopmentPreservesCasesAndLint(t) {
  // 输入：清单引入 litenvi 后创建开发任务。
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed: f_seedNodeProject(true) }));
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const batch = await f_createDev(f);
  await agent.json(['loop', 'next', '--by', 'development-integrity']);
  const spec = f_skillDirText(f, f_devSkillDir());

  // 预期 1：主调度给出 atb-dev 技能文件路径；禁止篡改用例或 lint 规则的约束在技能文件里。
  assert.ok(batch.prompt.includes('atb-dev/v2.md'), '开发主调度应给出 atb-dev/v2.md 技能文件路径');
  assert.match(spec, /绝对不允许通过删减或修改用例.*让用例通过/, '开发执行规范应明确禁止删改用例换取通过');
  assert.match(spec, /绝对不允许通过修改.*lint 规则.*让 lint 通过/, '开发执行规范应明确禁止调整 lint 规则换取通过');

  // 预期 2：用例问题归分析修订，交付文本不得残留自行补齐或删改已确认用例的旧要求。
  assert.match(spec, /用例缺失.*先(?:返回|交回) AI 分析阶段.*用例修订.*继续开发/, '用例缺失或规格不一致应先返回分析修订后再开发');
  assert.doesNotMatch(spec, /缺失或不完整的用例先补齐并跑红/, '交付给开发的文本不能残留自行补齐用例的旧要求');
  assert.doesNotMatch(spec, /test-cases\.md 补用例跑红|先补用例跑红/, '引入后的开发指引不能继续指示开发执行者修改用例');
});

/**
 * 场景：引入 litenvi 后，两阶段任务指向可直接读取的各自技能文件；未引入给 v1 路径。
 * 输入：【文件】Node 项目、accepted 需求和 planned Bug；【文件】分别未引入、引入 litenvi-node；【Agent】创建并领取两阶段任务。
 * 预期：分析引用 atb-refine，开发引用 atb-dev（入口 SKILL.md 与 v2 / tech 文件路径，路径指向项目
 * agent-team-board/runtime/skills/ 且文件可读）；未引入给 v1 文件路径、不出现 litenvi 依赖要求
 * （REQ-20261031-001；修订依据 REQ-20261211-010 SPEC-01/04/09/16：技能改名、提示词只给判定结果
 * 与文件路径；REQ-20261215-008 SPEC-01：技能路径统一指向项目 runtime/skills，领取与 serve 先刷新）。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-SCOPE-04 按阶段接入可读取的技能入口', async function testLitenviPhaseSkillEntrypoints(t) {
  // 输入：清单实际引入状态驱动任务装配，创建并领取任务。
  for (const enabled of [false, true]) {
    const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' }), i_item(2, { id: 'BUG-20261001-002', type: 'bug', status: 'planned' })], seed: f_seedNodeProject(enabled) }));
    const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
    const analysis = await f_createRefine(f);
    const analysisRun = await agent.json(['refine', 'next', '--by', 'skill-analysis']);
    const development = await f_createDev(f);
    const developmentRun = await agent.json(['loop', 'next', '--by', 'skill-development']);
    const spec = f_skillDirText(f, f_devSkillDir());
    // REQ-20261215-008：提示词路径统一为项目内 runtime 路径；可读性核对同一路径在项目里真实落盘。
    const refinePath = 'agent-team-board/runtime/skills/atb-refine/SKILL.md';
    const devPath = 'agent-team-board/runtime/skills/atb-dev/SKILL.md';

    // 预期 1：技能路由属于实际阶段，主调度给执行者的路径可读取（loop 世界 worker 会话拿到的
    // 就是主调度粘贴的提示词；分析领取指令同样携带同一技能路径）。
    if (enabled) {
      assert.ok(analysis.prompt.includes(refinePath) && analysis.prompt.includes('atb-refine/v2.md'), '分析主调度应给出项目 runtime 的 atb-refine 入口与 v2 技能路径');
      assert.ok(analysisRun.testingInstructions.includes(refinePath), '分析领取指令应携带相同 atb-refine 技能路径');
      assert.ok(development.prompt.includes(devPath) && development.prompt.includes('atb-dev/v2.md'), '开发主调度应给出项目 runtime 的 atb-dev 入口与 v2 技能路径');
      assert.doesNotThrow(() => f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${refinePath}`), undefined, '分析提示词引用的技能文件必须可读取');
      assert.doesNotThrow(() => f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${devPath}`), undefined, '开发提示词引用的技能文件必须可读取');
    } else {
      assert.ok(development.prompt.includes('atb-dev/v1.md'), '未引入时开发提示词应给 atb-dev/v1.md 路径');
      assert.ok(analysisRun.testingInstructions.includes('atb-refine/v1.md'), '未引入时分析领取指令应给 atb-refine/v1.md 路径');
      assert.doesNotMatch(development.prompt, /引入 litenvi-node/, '未引入时开发不能新增 litenvi 依赖要求');
      assert.doesNotMatch(development.prompt + analysisRun.testingInstructions, /skills\/(?:atb-refine|atb-dev)\/v2\.md/, '未引入时不给 v2 技能路径');
    }
  }
});

/**
 * 场景：分析任务按背景、痛点、规格顺序完善，并对缺失用户信息发起引导。
 * 输入：【文件】引入 litenvi-node 的 Node 项目与 accepted 需求；【Agent】创建和领取分析任务。
 * 预期：主调度与领取指令给出 atb-refine 技能文件路径，三段式与用例组织要求在交付技能文件里
 * （REQ-20261031-001；修订依据 REQ-20261211-010 SPEC-16：策略文字移入技能文件）。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-SCOPE-05 分析三段式及规格到用例的顺序', async function testStructuredAnalysisInstructions(t) {
  // 输入：清单引入 litenvi 后读取实际交付的分析指令与技能文件。
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' })], seed: f_seedNodeProject(true) }));
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const batch = await f_createRefine(f);
  const run = await agent.json(['refine', 'next', '--by', 'structured-analysis']);
  const skillText = f_skillDirText(f, f_refineSkillDir());

  // 预期 1：主调度与领取指令给出 atb-refine 技能文件路径；三段式与用例组织要求在交付技能文件里。
  assert.ok(batch.prompt.includes('atb-refine/v2.md'), '分析主调度应给出 atb-refine/v2.md 技能文件路径');
  assert.ok(run.testingInstructions.includes('atb-refine/v2.md'), '分析执行者领取指令应携带同一技能文件路径');
  assert.match(skillText, /背景 → 痛点 → 规格/, '分析技能应明确三段式分析顺序');
  assert.match(skillText, /用户输入.*不足.*引导.*refine hold/, '背景或痛点不足应通过现有引导通道补充用户信息');
  assert.match(skillText, /先正常流程，后异常流程/, '规格必须先正常流程、后异常流程');
  assert.match(skillText, /涉及界面调整.*界面设计.*ui-demo\.html/, '涉及界面调整应要求设计与可交互演示');
  assert.match(skillText, /先写用例统计，再按规格维度分组.*用例/, '用例文档必须先统计、再按规格维度组织用例');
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
  const f = await i_openBoard(t, i_boardData({ sourceDirectories: [f_HOOK_ROOT], items: [
    i_item(1, { status: 'accepted', docs: { 'README.md': complete } }),
    i_item(2, { id: ids[1], type: 'bug', status: 'accepted', docs: { 'README.md': complete } }),
    i_item(3, { status: 'accepted', docs: { 'README.md': complete.replace('用户每天通过命令导出指定范围的记录，用于已有的离线核对工作。', '（待补充）') } }),
    i_item(4, { status: 'accepted', docs: { 'README.md': uiText } }),
    i_item(5, { id: ids[4], type: 'bug', status: 'accepted', docs: { 'README.md': complete.replace('# 条目', '# 导出按钮反馈缺失') } }),
    i_item(6, { status: 'accepted', docs: { 'README.md': complete.replace('用户反馈空记录时没有明确退出结果，无法区分无数据与执行失败。', '（待补充）') } }),
    i_item(7, { status: 'accepted', docs: { 'README.md': complete.split('## 规格')[0] + '## 规格\n### 正常流程\n（待补充）\n### 异常流程\n（待补充）\n' } }),
  ], seed: f_seedNodeProject(true) }));
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  // REQ-20261201-012：loop 世界领取即开一轮，不再有 refine create。观察后让条目让位给后续候选用
  // refine hold（声明挂起只挂起本条目、队列继续；release/fail 在带工作区的 loop 世界里条目都
  // 会被立即重新领取，无法按顺序逐条观察）。
  const observations = new Map();
  for (let i = 0; i < ids.length; i++) {
    const run = await agent.json(['refine', 'next', '--by', `structured-doc-${i}`]);
    observations.set(run.itemId, run);
    if (run.itemId !== ids[3]) {
      await agent.call(['refine', 'hold', run.runId, '--reason', '仅核对结构化缺失原因', '--question', '该条目稍后是否继续完善？']);
    }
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
  // 覆盖已有文件前先经同一实例读取（REQ-20261130-002：宿主文件工具的读取状态检查）。
  await agent.read(`${uiRun.itemDir}/README.md`);
  const write = await agent.write(`${uiRun.itemDir}/README.md`, uiText + '\n补充设计：失败后恢复保存入口，并保留当前草稿。\n');
  assert.equal(write.blocked, false, '分析工具应能写入条目设计文档');
  const rejected = await agent.run(['refine', 'done', uiRun.runId, '--summary', '三段式界面设计']);
  // 预期 2：不能因采用新结构而绕过原有界面演示门槛。
  assert.notEqual(rejected.code, 0, '三段式界面需求缺演示时也不得完成');
  assert.match(rejected.out + rejected.err, /ui-demo\.html/, '拒绝原因应指明缺少演示文件');
  assert.notEqual(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/refine/runs/${uiRun.runId}/run.json`)).phase, 'done', '缺少演示时分析运行不能被提前记为完成');
  const demoWrite = await agent.write(`${uiRun.itemDir}/ui-demo.html`, '<!doctype html><button onclick="this.disabled=true">保存</button>');
  assert.equal(demoWrite.blocked, false, '分析工具应能补齐条目内的可交互演示');
  const done = await agent.json(['refine', 'done', uiRun.runId, '--summary', '补齐三段式设计与演示', '--no-red-tests', '--reason', '只验证分析文档和界面演示约束']);
  assert.equal(done.result, 'done', '补齐实际演示后应正常完成分析');
  assert.ok(f.environment.fs.readTextFile(`${uiRun.itemDir}/ui-demo.html`).includes('<button'), '完成应有实际演示产物，不能只依赖成功回执');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/refine/runs/${uiRun.runId}/run.json`)).phase, 'done', '补齐演示后完成结果应真实落入运行账本');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${ids[3]}.json`)).status, 'accepted', '分析完成不能代替人工变更条目状态');
});
