// REQ-20261215-002 ATB 支持 Swift 技术栈优化：本单 9 个关联用例。上一轮分析登记时实现未落地，
// 9 例全部以有效断言红灯（ERR_ASSERTION）通过分析上报核验；开发轮已在条目工作区落地实现并交回
// 分析修订 3 例装配缺陷——SC-01 断言读取装配未返回的 swift 账本、SC-05 互异性断言未区分合回必经
// 的前后两个验证阶段、SC-06 / SC-07 场景只登记 Alpha 却登记 Beta 引用且未播种该文件（本轮修订），
// 修订后 9 例对工作区实现全部通过。
// 覆盖面：规格映射与分析上报核验识别 code-ref-swift、按 Swift 运行器要求有效红灯（SC-01）；
// 多语言并存时 Swift 引用也被逐条校验（SC-02）；code-ref-swift 指向非 .swift 文件报「扩展名与
// 语言不符」（SC-03）；开发上报拦截未登记的 Swift 用例（SC-04）；合回前验证按 swift test --filter
// 运行登记方法并区分不同目标的同名方法（SC-05）；编译失败与断言失败的原因可定位（SC-06）；空匹配
// 不按退出码 0 放行（SC-07）；具备 atb-lintest 的 Swift 包全量验证执行 swift package --disable-sandbox
// atb-lintest、真实结果留痕可复测（SC-08）；普通 Swift 包全量验证执行 swift test（SC-09）。
// 业务真实执行：模拟 Agent 经宿主终端工具完整执行 atb.mjs（refine next/done、loop next/claim/report/
// receipt/mergeback/fulltest）；看板数据与项目文件落 lite 内存卷，Git 用真 Git（lite-cmd-git）；
// node --test / ESLint / swift / npm 在外部命令边界承接——ESLint 用仓库真实配置检查样例 JS 文件，
// swift / npm 按场景装配输出与退出码，命令账本（argv、cwd）作外部命令观测面。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import os from 'litenvi-node/lite-os.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import path from 'node:path';
import { Linter } from 'eslint';
import { createConfig } from '../../../../eslint.config.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
// 工作区布局适配（BUG-20261221-012 同款）：fs 模拟透传存放根共享 node_modules，避免依赖检查误判缺失。
import { i_dependencyExcludeRoots } from '../../lib/installed-atb.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_ID = 'REQ-20261215-002';

// 样例 Swift 测试文件：方法 testExample 供 code-ref-swift 引用定位；断言构造为必然失败（红灯输入）。
const f_SWIFT_SAMPLE = [
  'import Testing',
  '',
  'struct DemoTests {',
  '    /// 场景：REQ-20261215-002 样例 Swift 用例，供核验器定位方法。',
  '    /// 输入：必然失败的断言（红灯输入）。',
  '    /// 预期：核验器按 Swift 运行器真实执行并确认断言失败。',
  '    /// 单号：REQ-20261215-002。',
  '    @Test func testExample() {',
  '        #expect(Bool(false), "ATB-SAMPLE-ASSERT-FAIL")',
  '    }',
  '}',
].join('\n');

// 声明 litenvi-swift 的包清单（litenvi 生效判定的 Swift 依据）。
const f_SWIFT_LITENVI = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")',
  '    ],',
  '    targets: [',
  '        .testTarget(name: "DemoTests", dependencies: [])',
  '    ]',
  ')',
].join('\n');

// 声明 atb-lintest 命令插件的包清单（atb-swift-lint 的真实形态）。REQ-20261216-012 起全量验证的
// V2 判定要求 litenvi-swift 与 atb-lintest 两依赖齐备，故夹具同时声明 litenvi-swift 依赖，
// 使该用例在新判定下仍验证「V2 包全量验证执行 swift package --disable-sandbox atb-lintest」。
const f_SWIFT_LINTEST = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")',
  '    ],',
  '    products: [',
  '        .plugin(name: "ATBLintest", targets: ["ATBLintest"])',
  '    ],',
  '    targets: [',
  '        .plugin(name: "ATBLintest", capability: .command(intent: .custom(verb: "atb-lintest", description: "运行测试和静态检查")))',
  '    ]',
  ')',
].join('\n');

// 普通 SwiftPM 包清单（无插件、无 litenvi）。
const f_SWIFT_PLAIN = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    targets: [',
  '        .testTarget(name: "DemoTests", dependencies: [])',
  '    ]',
  ')',
].join('\n');

// 样例 JS 测试文件（多语言并存场景的 JS 侧引用目标）：真实帮助命令成功但样本期望退出码 1，构造红灯。
const f_JS_FILE = 'scripts/tests/bin/tasks/sample.test.mjs';
const f_JS_CASE = { title: '新行为', name: 'testNewBehavior' };
const f_JS_SOURCE = `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import child from 'litenvi-node/lite-child_process.mjs';
import { t_install } from 'litenvi-node/lite-cmd-node.mjs';
/** 场景：给核验器提供 JS 侧红灯输入，真实帮助命令成功但样本期望退出码 1。 输入：样本 CLI 的 --help 命令，经 mock agent 命令通道真实执行。 预期：退出码 1，样本期望与实际不符（红灯输入）。 单号：REQ-20261215-002 */
test('${f_JS_CASE.title}', async function ${f_JS_CASE.name}(t) {
  child.t_mock();
  t_install();
  t.after(() => { child.t_unmock(); });
  const task = child.spawn('node', [fileURLToPath(new URL('../../../atb.mjs', import.meta.url)), '--help']);
  const closed = await child.waitForClose(task);
  assert.equal(closed.code, 1, '红灯输入：帮助命令成功时，期望退出码 1 应产生断言失败');
});
`;

// code-ref 引用块（围栏语言为参数，块内 JSON 含 path 与 method）。
const f_ref = (lang, rel, method) => '```code-ref-' + lang + '\n' + JSON.stringify({ path: rel, method }) + '\n```';

// node 命令边界：node --test 回答样例红灯 TAP；ESLint 用仓库真实配置检查目标文件；其余调用回落内置实现。
function f_nodeBoundary(call) {
  if (call.argv.includes('--test')) {
    return {
      status: 1,
      stdout: `TAP version 13\nnot ok 1 - ${f_JS_CASE.title}\n  ---\n  code: 'ERR_ASSERTION'\n  ...\n1..1\n`,
      stderr: '',
    };
  }
  if (!String(call.argv[0] || '').includes('eslint')) return undefined;
  const cwd = call.options.cwd;
  const files = call.argv.filter((arg) => arg.endsWith('.mjs') && !arg.includes('eslint'));
  const results = files.map((file) => {
    const filename = path.resolve(cwd, file);
    const messages = new Linter({ cwd }).verify(fs.readFileSync(filename, 'utf8'), createConfig(), { filename });
    return { filePath: filename, messages, errorCount: messages.filter((m) => m.severity === 2).length, warningCount: messages.filter((m) => m.severity === 1).length };
  });
  return { status: results.some((r) => r.errorCount || r.warningCount) ? 1 : 0, stdout: JSON.stringify(results), stderr: '' };
}

// swift 命令边界：每次调用记入账本（argv、cwd），响应由 state 提供——filter / fulltest / lintest
// 三类调用分别取对应槽位结果；状态可在用例中途改写以模拟修复后复测。
function f_installSwift(calls, state) {
  mgr.t_defineUserCommand('swift', {
    i_runSync(argv, ctx) {
      calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
      if (argv[0] === 'test' && argv.includes('--filter')) return state.filter;
      if (argv[0] === 'package') return state.lintest;
      if (argv[0] === 'test') return state.fulltest;
      return { status: 1, stdout: '', stderr: '样例世界只装配了 swift test / swift package atb-lintest\n' };
    },
  });
  return state;
}

// npm 命令边界：npm test 的退出码与输出可配置（Swift 世界真实 npm 必然 Missing script），每次调用记入账本。
function f_installNpm(calls, state) {
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv, ctx) {
      calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
      if (argv[0] === 'test') return state.test;
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm test\n' };
    },
  });
  return state;
}

// ---------- AI 分析世界（SC-01 / SC-02 / SC-03）：refine next → 写文档 → refine done ----------

// 私有：装配独立 Swift 项目（清单声明 litenvi-swift、样例 Swift 与 JS 测试文件）并领取分析运行。
// refs 是写入条目用例文档的引用块清单；README 规格与用例条目共用同一规格文字。
async function f_refineWorld(t, refs) {
  // 项目与条目工作区是同级目录：依赖链接放在共同物理父目录上，Node 的真实依赖解析同时服务
  // 内存项目与其条目工作区（ESLint 核验会在工作区解析 eslint）。链接必须在 t_mock 前经
  // lite-fs 的真实直通创建——t_mock 后符号链接是内存卷条目，真实模块解析看不见。
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-swift-refine-')));
  const f_ROOT = path.join(f_TEMP, 'project');
  fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP, 'node_modules'), 'dir');
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  const f_DOC = `${f_BOARD}/data/requirements/${f_ID}`;
  t.after(() => {
    mgr.command('node').t_onRun(null);
    mgr.command('git').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
    fs.rmSync(f_TEMP, { recursive: true, force: true });
  });
  // 排除清单附存放根依赖链接（i_dependencyExcludeRoots，BUG-20261222-017）：工作区布局下依赖
  // 在存放根 node_modules 链接里，清单不含该链接会被内存卷遮住，依赖检查误报缺失。
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs'))), ...i_dependencyExcludeRoots()] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  mgr.command('node').t_onRun(f_nodeBoundary);
  const swiftCalls = [];
  const swiftState = f_installSwift(swiftCalls, {
    filter: { status: 1, stdout: "Test Suite 'DemoTests' started\n✘ Test testExample recorded an issue\n    ATB-SAMPLE-ASSERT-FAIL: Expectation failed\n✘ Test run with 1 test failed\n", stderr: '' },
    fulltest: { status: 0, stdout: 'ok', stderr: '' },
    lintest: { status: 0, stdout: 'ok', stderr: '' },
  });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(f_DOC, { recursive: true });
  fs.writeFileSync(`${f_DOC}/README.md`, `# ${f_ID} ATB 支持 Swift 技术栈优化\n\n## 描述\n\n待完善。\n`);
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/Tests/DemoTests`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/tasks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), bin: { atb: 'scripts/atb.mjs' } }, null, 2) + '\n');
  fs.writeFileSync(`${f_ROOT}/eslint.config.mjs`, fs.readFileSync(`${f_REPOSITORY}eslint.config.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/Package.swift`, f_SWIFT_LITENVI);
  fs.writeFileSync(`${f_ROOT}/Tests/DemoTests/DemoTests.swift`, f_SWIFT_SAMPLE);
  fs.writeFileSync(`${f_ROOT}/${f_JS_FILE}`, f_JS_SOURCE);
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ version: 1, refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, status: 'accepted', title: 'ATB 支持 Swift 技术栈优化', createdAt: '2026-12-15T00:00:00Z', history: [] }));
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'eslint.config.mjs', 'hooks', 'scripts', 'Package.swift', 'Tests', f_JS_FILE, 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 REQ-20261215-002']);
  const agent = i_createMockAgent({ projectRoot: f_ROOT });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1', '--json']);
  const run = JSON.parse(next.out.trim());
  const specText = '支持 Swift 用例引用。分析、开发上报和规格映射识别 code-ref-swift，保留测试文件与方法的对应关系。支持同一条目中的合法多语言引用，按各自语言校验。';
  fs.writeFileSync(`${run.itemDir}/README.md`, [
    '# ATB 支持 Swift 技术栈优化', '', '## 背景', 'Swift 条目登记 Swift 用例引用。', '', '## 痛点', '现有核验只识别 code-ref-js。', '',
    '## 规格', '', `- **SPEC-01 ${specText}**`, '',
  ].join('\n'));
  fs.writeFileSync(`${run.itemDir}/test-cases.md`, [
    '# 测试用例 — ' + f_ID, '', '## 具体用例', '', `### SPEC-01 ${specText}`, '', '登记的 Swift 用例引用按 Swift 语言解析与执行。', '',
    '##### SC-01 Swift 引用按 Swift 语言核验', '', refs.join('\n'), '',
  ].join('\n'));
  return { agent, run, f_ROOT, f_BOARD, swiftState, swiftCalls };
}

// ---------- 开发 loop 世界（SC-04 ～ SC-09）：loop next → claim → report/receipt → mergeback ----------

// 私有：装配独立 SwiftPM 项目并返回 Agent、命令账本与可改写的 swift 响应状态。packageSwift 为
// Package.swift 内容；seedTests 为提交进 Git 的测试文件清单（[相对路径, 内容]）。
function f_loopWorld(t, { packageSwift, seedTests = [] } = {}) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-swift-loop-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => {
    mgr.command('git').t_onRun(null);
    mgr.command('node').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
    fs.rmSync(f_ROOT, { recursive: true, force: true });
  });
  // 排除清单附存放根依赖链接（i_dependencyExcludeRoots，BUG-20261222-017）：工作区布局下依赖
  // 在存放根 node_modules 链接里，清单不含该链接会被内存卷遮住，依赖检查误报缺失。
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs'))), ...i_dependencyExcludeRoots()] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  const npmCalls = [];
  const swiftCalls = [];
  const swiftState = f_installSwift(swiftCalls, {
    filter: { status: 0, stdout: "Test Suite 'All' started\n✔ Test testExample passed (0.001s)\n✔ Test run with 1 test passed\n", stderr: '' },
    fulltest: { status: 0, stdout: "✔ Test run with 56 tests passed\nATB-SWIFT-FULLTEST-RUN\n", stderr: '' },
    lintest: { status: 0, stdout: 'ATB-LINTEST-RUN: all checks passed\n', stderr: '' },
  });
  f_installNpm(npmCalls, { test: { status: 1, stdout: '', stderr: 'npm error Missing script: "test"\n' } });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/Package.swift`, packageSwift);
  for (const [rel, content] of seedTests) {
    fs.mkdirSync(path.join(f_ROOT, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(f_ROOT, rel), content);
  }
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'requirement', status: 'planned', title: 'ATB 支持 Swift 技术栈优化', createdAt: '2026-12-15T00:00:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${f_ID}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_ID} ATB 支持 Swift 技术栈优化\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${f_ID}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\n.build/\n');
  git.i_run(['add', '--', '.gitignore', 'hooks', 'scripts', 'Package.swift', ...(seedTests.map(([rel]) => rel)), 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 REQ-20261215-002']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), npmCalls, swiftCalls, swiftState, git, f_ROOT, f_BOARD };
}

// 私有：模拟开发子代理领取并上报。docs 为领取后写入工作区条目目录的文件清单（[相对路径, 内容]）；
// 失败时返回空 claim / null receipt，断言留在用例内。
async function f_reportCycle(agent, owner, docs = []) {
  const claimed = await agent.run(['loop', 'next', '--by', owner, '--json']);
  if (claimed.code !== 0) return { claim: null, receipt: null };
  const claim = JSON.parse(claimed.out.trim());
  if (!claim.itemId) return { claim: null, receipt: null };
  const claimedNow = await agent.run(['claim', claim.itemId, '--by', owner, '--run', claim.runId]);
  if (claimedNow.code !== 0) return { claim: null, receipt: null };
  const worktree = (await agent.json(['show', claim.itemId])).worktree;
  const itemDir = path.join(worktree.path, 'agent-team-board', 'data', 'requirements', claim.itemId);
  for (const [rel, content] of docs) {
    fs.mkdirSync(path.join(path.dirname(path.join(itemDir, rel))), { recursive: true });
    fs.writeFileSync(path.join(itemDir, rel), content);
  }
  const reportRun = await agent.run(['report', claim.itemId, '--framework', 'swift test', '--summary', '样例上报', '--by', owner, '--run', claim.runId]);
  if (reportRun.code !== 0) return { claim, receipt: null, reportRun, worktree };
  const receiptRun = await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  const receipt = receiptRun.code === 0 ? JSON.parse(receiptRun.out.trim()) : null;
  return { claim, receipt, worktree };
}

// ---------- SC-01 ～ SC-03：AI 分析上报识别 code-ref-swift ----------

/**
 * 场景：SC-01 只有 code-ref-swift 引用时分析上报按 Swift 语言核验并通过。
 * 输入：【文件】声明 litenvi-swift 的 Swift 项目、含方法 testExample 的样例 Swift 测试、条目 README
 * 带编号规格与 code-ref-swift 引用块；【命令】swift 装配为断言失败（✘ + 退出码 1，红灯输入）；
 * refine next 写入文档后 refine done。
 * 预期：refine done 成功（规格映射把 code-ref-swift 计为用例引用、核验按 Swift 语言解析并确认有效红灯）；
 * 预期 2：条目自动转入 planned；预期 3：swift 运行器真实被调用（--filter 账本至少一次）。
 * 单号：REQ-20261215-002（SPEC-01 / SPEC-01-1 / SPEC-01-2）。
 */
test('SC-01 分析上报识别 code-ref-swift 并按 Swift 语言核验', async function testRefineDoneAcceptsSwiftReferences(t) {
  const refs = [f_ref('swift', 'Tests/DemoTests/DemoTests.swift', 'testExample')];
  const { agent, run, f_BOARD, swiftCalls } = await f_refineWorld(t, refs);
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全 Swift 用例引用规格']);
  // 预期 1：核验通过、完成回执成功
  assert.equal(result.code, 0, `code-ref-swift 引用应被识别并核验通过：${String(result.err || result.out).slice(0, 300)}`);
  // 预期 2：条目自动转入计划
  const state = JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, 'utf8'));
  assert.equal(state.status, 'planned', `完成核验通过后条目应转入 planned，实际 ${state.status}`);
  // 预期 3：Swift 运行器真实执行登记用例
  const filterCalls = swiftCalls.filter((call) => call.argv[0] === 'test' && call.argv.includes('--filter'));
  assert.ok(filterCalls.length >= 1, `登记的 Swift 用例应经 swift test --filter 真实执行，实际账本 ${JSON.stringify(swiftCalls)}`);
});

/**
 * 场景：SC-02 多语言并存时 Swift 引用同样被逐条校验（方法不存在整次核验拒绝）。
 * 输入：同 SC-01 的项目与文档，但引用块为一个合法 JS 引用加一个 method 写错的 code-ref-swift
 * 引用（testMissing 在样例 Swift 文件中不存在）；refine done。
 * 预期：refine done 被拒（不得因 JS 引用合法而放行未校验的 Swift 引用）；预期 2：错误信息可定位到
 * 缺失的方法名。
 * 单号：REQ-20261215-002（SPEC-01-4）。
 */
test('SC-02 多语言并存时 Swift 引用按各自语言校验', async function testRefineDoneChecksSwiftRefInMixedDocument(t) {
  const refs = [
    f_ref('js', f_JS_FILE, f_JS_CASE.name),
    f_ref('swift', 'Tests/DemoTests/DemoTests.swift', 'testMissing'),
  ];
  const { agent, run } = await f_refineWorld(t, refs);
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '多语言引用核验']);
  // 预期 1：Swift 引用错误时整次核验拒绝
  assert.notEqual(result.code, 0, `Swift 引用方法不存在时核验应拒绝（不得忽略 code-ref-swift 块）：${String(result.out).slice(0, 300)}`);
  // 预期 2：错误信息可定位
  assert.match(String(result.err || result.out), /testMissing|未找到方法/, `错误应指出缺失的 Swift 方法：${String(result.err || result.out).slice(0, 300)}`);
});

/**
 * 场景：SC-03 code-ref-swift 指向非 .swift 文件时报「扩展名与语言不符」。
 * 输入：同 SC-01 的项目与文档，但 code-ref-swift 引用的 path 指向样例 .mjs 文件；refine done。
 * 预期：refine done 被拒；预期 2：错误信息包含「扩展名与语言不符」。
 * 单号：REQ-20261215-002（SPEC-01-5）。
 */
test('SC-03 扩展名与语言不符时分析上报被拒', async function testRefineDoneRejectsExtensionMismatch(t) {
  const refs = [
    f_ref('js', f_JS_FILE, f_JS_CASE.name),
    f_ref('swift', f_JS_FILE, f_JS_CASE.name),
  ];
  const { agent, run } = await f_refineWorld(t, refs);
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '扩展名不符核验']);
  // 预期 1：引用与语言不符时核验拒绝
  assert.notEqual(result.code, 0, `code-ref-swift 指向 .mjs 文件应被拒绝：${String(result.out).slice(0, 300)}`);
  // 预期 2：错误信息点名语言与扩展名不符
  assert.match(String(result.err || result.out), /扩展名与语言不符/, `错误应包含「扩展名与语言不符」：${String(result.err || result.out).slice(0, 300)}`);
});

// ---------- SC-04：开发上报登记检查识别 code-ref-swift ----------

/**
 * 场景：SC-04 开发新增的 Swift 测试方法未登记时上报被拦下。
 * 输入：【文件】声明 litenvi-swift 的 Swift 项目、任务设置 testing.testDirs 声明 Tests；领取后在
 * 工作区新增未登记的 Swift 测试文件 Tests/NewTests/NewTests.swift（方法 testFreshCase）；atb report。
 * 预期：上报被拒并列出未登记的 Swift 用例；预期 2：拦截信息可定位到新增文件。
 * 单号：REQ-20261215-002（SPEC-01-3）。
 */
test('SC-04 未登记的 Swift 用例拦下开发上报', async function testReportBlocksUnregisteredSwiftCases(t) {
  const { agent, f_ROOT } = f_loopWorld(t, { packageSwift: f_SWIFT_LITENVI });
  // 输入：任务设置声明 Swift 测试目录
  fs.writeFileSync(`${f_ROOT}/agent-team-board/runtime/tasks/settings.json`, JSON.stringify({ version: 1, testing: { testDirs: ['Tests'] } }));
  const owner = 'w1';
  const claimed = await agent.run(['loop', 'next', '--by', owner, '--json']);
  const claim = JSON.parse(claimed.out.trim());
  await agent.run(['claim', claim.itemId, '--by', owner, '--run', claim.runId]);
  const worktree = (await agent.json(['show', claim.itemId])).worktree;
  fs.mkdirSync(path.join(worktree.path, 'Tests/NewTests'), { recursive: true });
  fs.writeFileSync(path.join(worktree.path, 'Tests/NewTests/NewTests.swift'), f_SWIFT_SAMPLE.replace('DemoTests', 'NewTests'));
  const reportRun = await agent.run(['report', claim.itemId, '--framework', 'swift test', '--summary', '样例上报', '--by', owner, '--run', claim.runId]);
  // 预期 1：未登记的 Swift 用例拦下上报
  assert.notEqual(reportRun.code, 0, `开发新增 Swift 用例未登记时 report 应被拦下：${String(reportRun.out || reportRun.err).slice(0, 300)}`);
  // 预期 2：拦截信息可定位到新增文件与登记写法
  const message = String(reportRun.err || reportRun.out);
  assert.match(message, /未登记/, `拦截反馈应说明用例未登记：${message.slice(0, 300)}`);
  assert.match(message, /NewTests/, `拦截反馈应列出新增 Swift 测试文件：${message.slice(0, 300)}`);
});

// ---------- SC-05 ～ SC-07：合回前验证运行 Swift 关联用例 ----------

// 私有：SC-05 ～ SC-07 共用的条目文档构造——README 与用例文档登记 targets 各目标的同名方法
// 引用（SC-05 登记两个目标验证同名区分；SC-06 / SC-07 按场景只登记 Alpha，与播种文件一致）。
function f_mergeDocs(targets = ['Alpha', 'Beta']) {
  const specText = '合回验证按 Swift 语言运行登记用例。登记的 Swift 用例按 swift test --filter 真实执行，退出码与输出记入验证记录。';
  const readme = [
    `# ${f_ID} 合回验证示例`, '', '## 背景', 'Swift 条目登记 Swift 用例引用。', '', '## 痛点', '现有合回验证按 JavaScript 解析 .swift 引用。', '',
    '## 规格', '', `- **SPEC-01 ${specText}**`, '',
  ].join('\n');
  const cases = [
    '# 测试用例 — ' + f_ID, '', '## 具体用例', '', `### SPEC-01 ${specText}`, '',
    targets.length === 2 ? '两个测试目标中的同名方法分别过滤执行。' : '登记的同名方法按测试目标过滤执行。', '',
    targets.map((name, index) => [`##### SC-0${index + 1} ${name} 目标的同名方法`, '', f_ref('swift', `Tests/${name}Tests/${name}Tests.swift`, 'testExample'), ''].join('\n')).join('\n'),
    '',
  ].join('\n');
  return { readme, cases };
}

// 私有：SC-05 ～ SC-07 两个目标的同名 Swift 测试样例。
const f_ALPHA = f_SWIFT_SAMPLE.replace('DemoTests', 'AlphaTests').replace('struct DemoTests', 'struct AlphaTests');
const f_BETA = f_SWIFT_SAMPLE.replace('DemoTests', 'BetaTests').replace('struct DemoTests', 'struct BetaTests');

/**
 * 场景：SC-05 合回前验证按 swift test --filter 运行登记方法，同名方法在不同目标分别可定位。
 * 输入：【文件】普通 SwiftPM 包、AlphaTests 与 BetaTests 两个目标各含同名方法 testExample 且均已
 * 登记；【命令】swift 装配为通过（✔ + 退出码 0）；report → receipt → loop mergeback。
 * 预期：合回成功（不再按 JavaScript 解析 .swift 报「扩展名与语言不符」）；预期 2：swift --filter
 * 调用至少两条，过滤表达式按登记集合去重后互不相同（合回前验证与合回后复验两阶段各执行一轮，
 * 同一表达式按阶段重复属预期）、各自带测试目标限定。
 * 单号：REQ-20261215-002（SPEC-02 / SPEC-02-1 / SPEC-02-2）。
 */
test('SC-05 合回验证按目标过滤运行登记的 Swift 用例', async function testMergebackRunsSwiftCaseFilters(t) {
  const { agent, swiftCalls } = f_loopWorld(t, {
    packageSwift: f_SWIFT_PLAIN,
    seedTests: [['Tests/AlphaTests/AlphaTests.swift', f_ALPHA], ['Tests/BetaTests/BetaTests.swift', f_BETA]],
  });
  const docs = f_mergeDocs();
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await agent.json(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1：登记的 Swift 用例不再阻塞合回
  assert.equal(merge.failed, 0, `合回应成功，实际失败原因 ${JSON.stringify(merge.results)}`);
  assert.equal(merge.merged, 1, `条目应合回 1 条，实际 ${JSON.stringify(merge.results)}`);
  // 预期 2：过滤调用按目标区分
  const filterArgs = swiftCalls
    .filter((call) => call.argv[0] === 'test' && call.argv.includes('--filter'))
    .map((call) => call.argv[call.argv.indexOf('--filter') + 1]);
  assert.ok(filterArgs.length >= 2, `应至少发起两条 swift test --filter，实际 ${JSON.stringify(swiftCalls)}`);
  // 预期 2（续）：同名方法的过滤表达式按登记集合去重后互不相同、各带测试目标限定——合回前验证
  // 与合回后复验是合回必经的两个阶段，同一表达式按阶段重复出现属预期，不构成混淆或合并
  const uniqueFilters = [...new Set(filterArgs)];
  assert.equal(uniqueFilters.length, 2, `两个目标的同名方法应各生成一条互不相同的过滤表达式，实际 ${JSON.stringify(uniqueFilters)}`);
  assert.ok(uniqueFilters.some((arg) => String(arg).includes('AlphaTests')), `过滤表达式应限定 AlphaTests 目标：${JSON.stringify(uniqueFilters)}`);
  assert.ok(uniqueFilters.some((arg) => String(arg).includes('BetaTests')), `过滤表达式应限定 BetaTests 目标：${JSON.stringify(uniqueFilters)}`);
});

/**
 * 场景：SC-06 编译失败与断言失败时合回被拒且原因可定位。
 * 输入：同 SC-05 结构但只登记 Alpha 目标；swift 先装配为编译失败（退出码 1、错误输出带样例标记），
 * loop mergeback 被拒后改为断言失败（✘ testExample、错误详情带样例标记），经系统登记的合回重试
 * 入口 atb run autocommit 重新合回（失败条目不再进待合回清单、本轮全量测试已留真实结果，
 * loop mergeback 不再受理）。
 * 预期：编译失败合回被拒且原因含编译错误输出；预期 2：断言失败重试合回仍被拒且原因含失败
 * 用例名与错误详情。
 * 单号：REQ-20261215-002（SPEC-02-3）。
 */
test('SC-06 Swift 用例编译与断言失败的原因可定位', async function testMergebackReportsSwiftRunFailures(t) {
  const { agent, swiftState } = f_loopWorld(t, {
    packageSwift: f_SWIFT_PLAIN,
    seedTests: [['Tests/AlphaTests/AlphaTests.swift', f_ALPHA]],
  });
  const docs = f_mergeDocs(['Alpha']);
  swiftState.filter = { status: 1, stdout: '', stderr: 'ATB-SAMPLE-COMPILE-ERROR: cannot build DemoSwift' };
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const first = await agent.json(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1：编译失败可定位
  assert.equal(first.failed, 1, `编译失败时合回应被拒：${JSON.stringify(first.results)}`);
  const compileReason = String((first.results[0] || {}).reason || '');
  assert.match(compileReason, /ATB-SAMPLE-COMPILE-ERROR/, `失败原因应包含编译错误输出：${compileReason.slice(0, 300)}`);
  // 输入：改为断言失败后经系统重试入口重新合回
  swiftState.filter = { status: 1, stdout: '✘ Test testExample recorded an issue\n    ATB-SAMPLE-ASSERT-FAIL: Expectation failed\n', stderr: '' };
  const retry = await agent.json(['run', 'autocommit', claim.runId]);
  const retryCommit = retry.autoCommit || {};
  // 预期 2：断言失败时重试合回仍被拒
  assert.equal(retryCommit.status, 'failed', `断言失败时重试合回应被拒：${JSON.stringify(retryCommit)}`);
  const assertReason = String(retryCommit.reason || '');
  // 预期 2（续）：失败原因包含登记方法名与断言错误详情
  assert.match(assertReason, /testExample/, `失败原因应包含登记的用例方法名：${assertReason.slice(0, 300)}`);
  assert.match(assertReason, /ATB-SAMPLE-ASSERT-FAIL/, `失败原因应包含断言错误输出：${assertReason.slice(0, 300)}`);
});

/**
 * 场景：SC-07 空匹配不按退出码 0 放行——输出中没有登记方法的执行记录时合回被拒。
 * 输入：同 SC-06 结构；swift 装配为退出码 0 但输出不含登记方法的 ✔ 记录；loop mergeback。
 * 预期：合回被拒且原因指明登记方法未被执行（不得凭退出码 0 判通过）。
 * 单号：REQ-20261215-002（SPEC-02-3）。
 */
test('SC-07 空匹配不按退出码放行', async function testMergebackRejectsZeroMatchRun(t) {
  const { agent, swiftState } = f_loopWorld(t, {
    packageSwift: f_SWIFT_PLAIN,
    seedTests: [['Tests/AlphaTests/AlphaTests.swift', f_ALPHA]],
  });
  const docs = f_mergeDocs(['Alpha']);
  swiftState.filter = { status: 0, stdout: "Test Suite 'All tests' passed\n", stderr: '' };
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await agent.json(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期：零匹配时验证失败、合回被拒，原因可定位到登记方法
  assert.equal(merge.failed, 1, `输出无登记方法执行记录时合回应被拒：${JSON.stringify(merge.results)}`);
  const reason = String((merge.results[0] || {}).reason || '');
  assert.match(reason, /testExample|未执行|零匹配|未匹配/, `失败原因应指明登记方法未被执行：${reason.slice(0, 300)}`);
});

// ---------- SC-08 ～ SC-09：合回后全量验证按技术栈选命令 ----------

/**
 * 场景：SC-08 具备 atb-lintest 的 Swift 包全量验证执行 swift package --disable-sandbox atb-lintest，
 * 不执行 npm test；真实结果、被测提交与日志留痕可查，失败可复测且不一致申报被拒。
 * 输入：【文件】Package.swift 声明 ATBLintest 命令插件的 Swift 包；【命令】swift 的 lintest 槽先装配
 * 为通过、复测前改为失败；report → receipt → loop mergeback → loop fulltest --rerun → 手填 pass。
 * 预期：全量验证恰好发起一次 swift package --disable-sandbox atb-lintest（项目根）且 npm test 未发起；
 * 预期 2：fulltest 留痕 passed、被测提交为合回后 dev 提交、日志含真实输出；预期 3：复测按真实失败留痕，
 * 与真实结果不一致的手填通过被拒。
 * 单号：REQ-20261215-002（SPEC-03 / SPEC-03-1 / SPEC-03-3）。
 */
test('SC-08 atb-lintest 包全量验证选 swift package 并真实留痕', async function testFulltestUsesAtbLintestForSwiftPackage(t) {
  const { agent, npmCalls, swiftCalls, swiftState, git, f_ROOT } = f_loopWorld(t, { packageSwift: f_SWIFT_LINTEST });
  const { claim } = await f_reportCycle(agent, 'w1', []);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await agent.json(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1：命令选择——swift package atb-lintest 恰好一次且在项目根，npm test 未发起
  const lintestCalls = swiftCalls.filter((call) => call.argv[0] === 'package' && call.argv.includes('--disable-sandbox') && call.argv.includes('atb-lintest'));
  assert.equal(lintestCalls.length, 1, `全量验证应恰好发起一次 swift package --disable-sandbox atb-lintest，实际 ${JSON.stringify(swiftCalls)}`);
  assert.equal(lintestCalls[0].cwd, f_ROOT, `全量验证应在项目根发起（期望 ${f_ROOT}，实际 ${lintestCalls[0].cwd}）`);
  assert.equal(npmCalls.filter((call) => call.argv[0] === 'test').length, 0, `Swift 项目不得执行 npm test：${JSON.stringify(npmCalls)}`);
  // 预期 2：真实结果与日志留痕
  assert.ok(merge.fulltest, `loop mergeback 应带 fulltest 留痕：${JSON.stringify(merge)}`);
  assert.equal(merge.fulltest.status, 'passed', `swift package atb-lintest 退出码 0 应留痕通过：${JSON.stringify(merge.fulltest)}`);
  const devHead = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  assert.equal(merge.fulltest.commit, devHead, `被测提交应为合回后的 dev 提交（期望 ${devHead}）`);
  const logPath = path.resolve(f_ROOT, String(merge.fulltest.logPath || ''));
  assert.ok(String(merge.fulltest.logPath) && fs.existsSync(logPath), `日志应落盘可查：${merge.fulltest.logPath}`);
  assert.match(fs.readFileSync(logPath, 'utf8'), /ATB-LINTEST-RUN/, `日志原文应含 swift 命令真实输出：${logPath}`);
  // 输入：lintest 改为失败后显式复测
  swiftState.lintest = { status: 1, stdout: '', stderr: 'ATB-LINTEST-FAIL: 1 violation' };
  const rerun = await agent.json(['loop', 'fulltest', '--rerun', '--json']);
  // 预期 3：复测按真实失败留痕、不一致申报被拒
  assert.ok(rerun.fulltest && rerun.fulltest.status === 'failed', `复测真实失败应留痕 failed：${JSON.stringify(rerun.fulltest)}`);
  assert.equal(npmCalls.filter((call) => call.argv[0] === 'test').length, 0, `复测仍不得执行 npm test：${JSON.stringify(npmCalls)}`);
  const recorded = await agent.run(['loop', 'fulltest', '--result', 'pass', '--summary', '手填通过（样例）', '--json']);
  assert.notEqual(recorded.code, 0, `真实失败时手填通过应被拒绝：${String(recorded.out || recorded.err).slice(0, 200)}`);
});

/**
 * 场景：SC-09 普通 SwiftPM 包（无 atb-lintest）全量验证执行 swift test，不执行 npm test。
 * 输入：【文件】无插件的 Package.swift；【命令】swift 的 fulltest 槽装配为通过；
 * report → receipt → loop mergeback。
 * 预期：全量验证在项目根恰好发起一次 swift test；预期 2：npm test 未发起且 fulltest 留痕通过。
 * 单号：REQ-20261215-002（SPEC-03-2）。
 */
test('SC-09 普通 Swift 包全量验证选 swift test', async function testFulltestUsesSwiftTestForPlainPackage(t) {
  const { agent, npmCalls, swiftCalls, git, f_ROOT } = f_loopWorld(t, { packageSwift: f_SWIFT_PLAIN });
  const { claim } = await f_reportCycle(agent, 'w1', []);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await agent.json(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1：全量验证恰好发起一次 swift test 且在项目根
  const testCalls = swiftCalls.filter((call) => call.argv[0] === 'test' && !call.argv.includes('--filter'));
  assert.equal(testCalls.length, 1, `普通 Swift 包全量验证应恰好发起一次 swift test，实际 ${JSON.stringify(swiftCalls)}`);
  assert.equal(testCalls[0].cwd, f_ROOT, `swift test 应在项目根发起（期望 ${f_ROOT}，实际 ${testCalls[0].cwd}）`);
  // 预期 2：npm test 未发起、真实通过留痕
  assert.equal(npmCalls.filter((call) => call.argv[0] === 'test').length, 0, `Swift 项目不得执行 npm test：${JSON.stringify(npmCalls)}`);
  assert.ok(merge.fulltest && merge.fulltest.status === 'passed', `swift test 通过应留痕 passed：${JSON.stringify(merge.fulltest)}`);
  assert.equal(merge.fulltest.commit, git.i_run(['rev-parse', 'HEAD']).stdout.trim(), '被测提交应为合回后的 dev 提交');
});
