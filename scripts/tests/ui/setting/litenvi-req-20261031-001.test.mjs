// 项目清单推导 litenvi 引入状态（REQ-20261031-001 去配置化）：调度提示词经任务页同一 HTTP 创建入口读取
//（REQ-20261201-012 后 CLI 不再有 refine/batch create），领取与回执仍经真实 CLI（refine next / loop next）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { i_openBoard, i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
// 仓库根（读取随插件分发的技能说明）。
const f_REPO_ROOT = fileURLToPath(new URL('../../../..', import.meta.url));

// 私有：经任务页同一公开入口开出分析一轮，返回含调度提示词的回包。
async function f_createRefine(f) {
  const created = await f.environment.http.request('POST', '/api/refine/create', {});
  assert.equal(created.status, 200, `任务页开出分析一轮应成功：${JSON.stringify(created.json)}`);
  return created.json;
}
// 私有：经任务页同一公开入口开出开发一轮，返回含调度提示词的回包。
async function f_createDev(f) {
  const created = await f.environment.http.request('POST', '/api/batch/create', {});
  assert.equal(created.status, 200, `任务页开出开发一轮应成功：${JSON.stringify(created.json)}`);
  return created.json;
}

// 私有：Node 清单形态——dependencies / devDependencies 是否声明 litenvi-node。
const f_nodeManifest = (deps, devDeps) => JSON.stringify({
  name: 'node-app', version: '1.0.0',
  ...(deps ? { dependencies: deps } : {}),
  ...(devDeps ? { devDependencies: devDeps } : {}),
});
// 私有：Swift 清单——dependencies 声明 litenvi-swift。
const f_swiftManifest = '// swift-tools-version: 6.0\n'
  + 'let package = Package(name: "App", dependencies: [\n'
  + '  .package(url: "https://github.com/adichou/litenvi-swift.git", from: "1.0.0"),\n])\n';

/**
 * 场景：litenvi 引入状态由项目清单推导，dependencies 与 devDependencies 等效。
 * 输入：【文件】三个内存世界——dependencies 声明、devDependencies 声明、未声明 litenvi-node；【Agent】创建分析任务。
 * 预期：两种声明形态均注入 litenvi 策略并要求引入 litenvi-node；未声明时不注入任何 litenvi 指令。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-01 清单依赖推导引入状态', async function testLitenviManifestDerivation(t) {
  const cases = [
    ['dependencies 声明', f_nodeManifest({ 'litenvi-node': '^1.0.0' }), true],
    ['devDependencies 声明', f_nodeManifest(null, { 'litenvi-node': '^1.0.0' }), true],
    ['未声明', f_nodeManifest({ express: '^4.0.0' }), false],
  ];
  for (const [label, manifest, expected] of cases) {
    // 输入：按声明形态装配清单后经真实 CLI 创建分析任务。
    const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' })], seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, manifest);
    } }));
    const analysis = await f_createRefine(f);
    // 预期 1：声明即开启——策略注入且指明 Node 库；未声明即关闭——提示词不出现 litenvi。
    if (expected) {
      assert.match(analysis.prompt, /litenvi 项目测试策略（项目清单已引入 litenvi 依赖）/, `${label} 应视为已引入并注入策略`);
      assert.match(analysis.prompt, /引入 litenvi-node/, `${label} 应要求引入 Node 库`);
    } else {
      assert.doesNotMatch(analysis.prompt, /litenvi/, `${label} 未引入时提示词不出现 litenvi`);
    }
  }
});

/**
 * 场景：Node 项目引入 litenvi-node 后，Agent 领取需求分析与 Bug 开发任务。
 * 输入：【文件】package.json（dependencies 声明 litenvi-node）、一条 accepted 需求、一条 planned Bug；【Agent】创建两类任务并领取。
 * 预期：分析要求引入 litenvi-node 并编写可执行 Blackbox 用例；开发以 lint 和本单用例通过为目标；子代理规范包含同一要求。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-02 Node 分析与开发提示词贯通', async function testNodeLitenviWorkflow(t) {
  // 输入：真实 CLI 驱动需求分析与独立 Bug 开发。
  const bugId = 'BUG-20261001-002';
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' }), i_item(2, { id: bugId, type: 'bug', status: 'planned' })], seed(fs) {
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, f_nodeManifest({ 'litenvi-node': '^1.0.0' }));
  } }));
  const analysis = await f_createRefine(f);
  const analysisRun = await f_agent.json(['refine', 'next', '--by', 'litenvi-analysis']);
  const development = await f_createDev(f);
  const developmentRun = await f_agent.json(['loop', 'next', '--by', 'litenvi-development']);

  // 预期 1：主调度与领取后的分析要求一致，不再限制为只改 markdown。
  assert.match(analysis.prompt, /litenvi-node/, 'Node 分析应明确引入 litenvi-node');
  assert.match(analysis.prompt, /可执行.*Blackbox/, '分析应编写可执行 Blackbox 测试');
  assert.doesNotMatch(analysis.prompt, /需求只补 README|design\/test-cases 留待开发阶段|只编辑条目目录下 markdown/, '引入后不应残留仅补文档的限制');
  assert.match(analysisRun.testingInstructions, /litenvi-node/, '分析子代理领取结果应携带测试要求');

  // 预期 2：开发主调度与交付给开发执行者的技能说明都有 lint 和本单测试目标
  //（REQ-20261201-012 后目标合同由提示词的 litenvi 指引与 litenvi-dev 技能承载，执行规范快照不再重复）。
  assert.match(development.prompt, /lint 静态扫描.*本需求或 Bug.*测试用例.*通过/, '开发主调度应明确 lint 与本单测试通过目标');
  const skill = f.environment.fs.readTextFile(`${f_REPO_ROOT}skills/litenvi-dev/SKILL.md`);
  assert.match(skill, /lint 静态扫描.*本需求或 Bug.*测试用例.*通过/, '交付给开发执行者的技能说明应包含目标');
  assert.match(skill, /litenvi-node/, '开发技能说明应使用对应的 Node 环境库');
  assert.equal(analysisRun.type, 'requirement', '分析应领取需求');
  assert.equal(developmentRun.itemId, bugId, '开发应领取本单独立 Bug');
});

/**
 * 场景：SwiftPM、Xcode 和无清单项目的分析指令。
 * 输入：【文件】分别为含 litenvi-swift 的 Package.swift、含 litenvi-swift 的 Package.swift 加 App.xcodeproj、无技术栈清单；【Agent】创建分析。
 * 预期：Swift 清单声明即选择 litenvi-swift 与 SwiftPM；无清单项目不注入 litenvi 指令；提示词不写死开发机路径。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-03 Swift 清单声明与无清单项目', async function testLitenviStackSelection(t) {
  // 输入：三个独立的内存项目世界。
  for (const marker of ['Package.swift', 'App.xcodeproj', null]) {
    const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' })], seed(fs) {
      if (marker === 'Package.swift') fs.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, f_swiftManifest);
      if (marker === 'App.xcodeproj') {
        fs.mkdirSync(`${i_PROJECT_ROOT}/App.xcodeproj`);
        fs.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, f_swiftManifest);
      }
    } }));
    const analysis = await f_createRefine(f);
    // 预期 1：Swift 清单声明决定实际依赖，不写死开发机路径。
    if (marker) {
      assert.match(analysis.prompt, /litenvi-swift/, `${marker} 应选择 litenvi-swift`);
      assert.match(analysis.prompt, /SwiftPM/, `${marker} 应按 SwiftPM 引入依赖`);
      assert.doesNotMatch(analysis.prompt, /引入 litenvi-node/, `${marker} 不应要求引入 Node 库`);
    } else {
      assert.doesNotMatch(analysis.prompt, /litenvi/, '无清单项目不注入 litenvi 指令');
    }
    assert.doesNotMatch(analysis.prompt, /\/Users\/adichou\/Documents\/src\/litenvi-/, '项目提示词不能写死本机库绝对路径');
  }
});

/**
 * 场景：未引入 litenvi 的 JS 项目只获得规范指路行，规则事实指向项目自身配置。
 * 输入：【文件】无 litenvi 依赖的 package.json 与无清单文件两种形态；【Agent】创建分析与开发任务。
 * 预期：不注入 litenvi 策略；有清单的 JS 项目注入「JS 项目规范」指路行并指向 eslint.config.mjs；无清单项目提示词原样。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-04 未引入时保持原提示词并指向项目配置', async function testLitenviDisabledCompatibility(t) {
  // 输入：两种未引入形态——清单无 litenvi 依赖、无清单文件。
  for (const withManifest of [true, false]) {
    const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' }), i_item(2, { id: 'BUG-20261001-002', type: 'bug', status: 'planned' })], seed(fs) {
      if (withManifest) fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, f_nodeManifest({ express: '^4.0.0' }));
    } }));
    const analysis = await f_createRefine(f);
    const development = await f_createDev(f);
    // 预期 1：未引入时不注入 litenvi 要求，保留原分析文档范围。
    assert.doesNotMatch(analysis.prompt + development.prompt, /litenvi/, '未引入时两类提示词都不出现 litenvi');
    assert.match(analysis.prompt, /需求只补 README/, '未引入时保留原分析文档完善要求');
    if (withManifest) {
      // 预期 2：JS 项目在未引入时仅注入规范指路行，规则事实以项目 eslint.config.mjs 为准。
      assert.match(analysis.prompt, /JS 项目规范（任务创建时快照）：/, 'JS 项目应注入规范指路行');
      assert.match(analysis.prompt, /eslint\.config\.mjs/, '规则事实指向项目 eslint.config.mjs');
    } else {
      assert.doesNotMatch(analysis.prompt, /JS 项目规范/, '无清单项目不注入规范指路行');
    }
  }
});

/**
 * 场景：SC-LITENVI-05（已随 REQ-20261201-012 淘汰，留此说明避免编号断档）。
 * 淘汰依据：「创建任务时冻结策略快照」属批次机制——loop 世界没有创建态任务，策略（litenvi 指令、
 * worker 规范）一律在领取时按项目当期清单计算；「领取即得当期策略」由 SC-LITENVI-01～04、06 覆盖。
 * 单号：REQ-20261031-001（淘汰记录见 BUG-20261204-001 test-cases.md）。
 */

/**
 * 场景：包含 Node 与 Swift 的混合项目启动分析。
 * 输入：【文件】package.json 声明 litenvi-node、Package.swift 声明 litenvi-swift 和一条 accepted 需求；【Agent】创建分析任务。
 * 预期：两个栈都获得对应依赖指令，不将 Node 工具清单误判为整个项目的唯一技术栈。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-06 混合技术栈分别引入对应依赖', async function testLitenviMixedStacks(t) {
  // 输入：同时具有两个技术栈清单的项目。
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' })], seed(fs) {
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, f_nodeManifest({ 'litenvi-node': '^1.0.0' }));
    fs.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, f_swiftManifest);
  } }));
  const analysis = await f_createRefine(f);
  // 预期 1：保留两个技术栈的依赖要求。
  assert.match(analysis.prompt, /Node.js：引入 litenvi-node/, 'Node 部分应使用 litenvi-node');
  assert.match(analysis.prompt, /Swift：通过 SwiftPM.*引入 litenvi-swift/, 'Swift 部分应使用 litenvi-swift');
});
