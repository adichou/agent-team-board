// BUG-20261222-012 修复收口零匹配确认按目标首个文件查 Swift Testing 展示名：同一测试目标多文件
// 登记时，零匹配判定查展示名只用分组首条登记路径（i_closeoutCases 建组时的 group.file），登记在
// 其他文件里、带 @Test 标题的用例查不到展示名——输出只有「✔ Test "<标题>" passed」没有方法名，
// 实际执行且通过仍被判零匹配，合回被拒（litenvi-swift BUG-20261221-001 现场：ViewEndpointHubTests
// 的 4 例）。本单登记 2 个红灯用例（SC-01 同步合回路径、SC-02 异步确认合回路径，后者在
// swift-display-name-async-bug-20261222-012.test.mjs），修复前首个失败断言均为 node:assert 断言失败。
// SC-01 覆盖面：CLI 同步合回路径——report 收口的合回前验证（i_runCloseoutChecks）与 loop mergeback
// 的合回后复验同一修法（EXPECT-01 / EXPECT-04 同步体）；实参断言兼及 EXPECT-02（类型链与展示名
// 同源取登记文件）。EXPECT-03 为护栏（方法名确认、回退、零匹配拦截口径不变），不登记新用例。
// 业务真实执行：模拟 Agent 经宿主终端工具完整执行 atb.mjs（loop next/claim/report/receipt/mergeback）；
// 看板数据与项目文件落 lite 内存卷，Git 用真 Git（lite-cmd-git）；swift 在外部命令边界承接——按
// --filter 实参查表装配输出与退出码，命令账本（argv、cwd）作实参形态与零匹配判定的观测面。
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
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_dependencyExcludeRoots } from '../../lib/installed-atb.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
// 假世界条目编号（内存世界夹具，非看板真实条目）。
const f_ID = 'REQ-20261222-901';
// 复刻 litenvi-swift BUG-20261221-001 现场：目标 LiteUITests（声明 path Tests/Library/LiteUITests）
// 下两个测试文件；登记顺序 LiteAppTests.swift 在前——分组首文件是它，带标题方法在 ViewEndpointHubTests.swift。
const f_TARGET = 'LiteUITests';
const f_TARGET_PATH = 'Tests/Library/LiteUITests';
const f_METHOD_A = 'testLaunchWithoutTasksAllowsOmittingAssertion';
const f_FILE_A = `${f_TARGET_PATH}/LiteAppTests.swift`;
const f_METHOD_B = 'testUpdateMountAcceptsOnlyCurrentSession';
const f_TITLE_B = '挂载更新仅接受当前会话';
const f_FILE_B = `${f_TARGET_PATH}/ViewEndpointHubTests.swift`;
// 带链实参（类型链按登记文件推导，BUG-20261221-011 已验收口径）：两文件各查各的链。
const f_ARG_A = `${f_TARGET}.LiteAppTests/${f_METHOD_A}`;
const f_ARG_B = `${f_TARGET}.ViewEndpointHubTests/${f_METHOD_B}`;

// 声明了测试目标 litenvi-swift 依赖、未声明 atb-lintest 插件（V1 模式）的 Package.swift。
const f_MANIFEST_V1 = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")',
  '    ],',
  '    targets: [',
  `        .testTarget(name: "${f_TARGET}", dependencies: [], path: "${f_TARGET_PATH}")`,
  '    ]',
  ')',
].join('\n');

// 文件 A（登记顺序在前，分组首文件）：@Suite struct 内无标题用例——展示名查不到，
// 零匹配确认走方法名（既有护栏路径，装配的方法名 ✔ 响应使它放行）。
const f_sourceA = () => [
  'import Testing',
  '',
  '@Suite("样例套件显示名", .serialized)',
  'struct LiteAppTests {',
  '    /// 场景：BUG-20261222-012 样例 Swift 用例（登记顺序在前、无 @Test 标题），供引用定位。',
  '    /// 输入：必然失败的断言（红灯输入，样例内容不真实执行，swift 命令经边界承接）。',
  '    /// 预期：核验按 swift test --filter 装配执行并按方法名确认记录。',
  '    /// 单号：BUG-20261222-012。',
  `    @Test func ${f_METHOD_A}() {`,
  '        #expect(Bool(false), "ATB-SAMPLE-ASSERT-FAIL")',
  '    }',
  '}',
].join('\n');

// 文件 B（同目标其他文件）：struct 内带 @Test 标题的用例——零匹配确认必须按本文件查展示名。
const f_sourceB = () => [
  'import Testing',
  '',
  'struct ViewEndpointHubTests {',
  '    /// 场景：BUG-20261222-012 样例 Swift 用例（同目标其他文件、带 @Test 标题），供引用定位。',
  '    /// 输入：必然失败的断言（红灯输入，样例内容不真实执行）。',
  '    /// 预期：核验按 swift test --filter 装配执行并按展示名确认记录。',
  '    /// 单号：BUG-20261222-012。',
  `    @Test("${f_TITLE_B}") func ${f_METHOD_B}() {`,
  '        #expect(Bool(false), "ATB-SAMPLE-ASSERT-FAIL")',
  '    }',
  '}',
].join('\n');

// code-ref-swift 引用块（块内 JSON 含 path 与 method）。
const f_ref = (rel, method) => '```code-ref-swift\n' + JSON.stringify({ path: rel, method }) + '\n```';

// 假世界条目文档：登记两条 Swift 引用（A 在前——分组首文件是 A），README 无编号规格节。
function f_itemDocs() {
  const refs = [f_ref(f_FILE_A, f_METHOD_A), f_ref(f_FILE_B, f_METHOD_B)];
  return {
    readme: [
      `# ${f_ID} 收口零匹配展示名按登记文件查`, '', '## 背景', 'Swift 条目登记同目标多文件的 Swift 用例引用。', '',
      '## 痛点', '带 @Test 标题的用例被按分组首文件查展示名，误判零匹配。', '',
    ].join('\n'),
    cases: [
      '# 测试用例', '', '## 具体用例', '', '### EXPECT-01 展示名按登记方法自己所在的文件查', '',
      '##### SC-01 同目标多文件时带显示名用例按登记文件确认执行', '', refs.join('\n'), '',
    ].join('\n'),
  };
}

// swift 命令边界：每次调用记入账本（argv、cwd），响应由状态槽位提供（槽位可为函数，入参 argv 按
// 调用序返回）；装配 i_runSync 与 i_run 两种形态（同步验证与异步合回验证两条执行面都要拿到响应）。
function f_installSwift(calls, state) {
  const handle = (argv, ctx) => {
    calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
    const slot = argv[0] === 'test' && argv.includes('--filter') ? state.filter
      : argv[0] === 'package' ? state.lintest
        : argv[0] === 'test' ? state.fulltest : null;
    if (slot) return typeof slot === 'function' ? slot(argv) : slot;
    return { status: 1, stdout: '', stderr: '样例世界只装配了 swift test / swift package\n' };
  };
  mgr.t_defineUserCommand('swift', {
    i_runSync(argv, ctx) { return handle(argv, ctx); },
    i_run(argv, ctx, proc) {
      const r = handle(argv, ctx);
      if (r.stdout) proc.stdout.write(r.stdout);
      if (r.stderr) proc.stderr?.write(r.stderr);
      proc.emit('exit', r.status, null);
      proc.emit('close', r.status, null);
    },
  });
  return state;
}

// 观测面：从 swift 命令账本提取全部 --filter 实参；只做观测提取，断言留在用例内。
function f_filterArgsOf(calls) {
  const args = [];
  for (const call of calls) {
    for (let i = 0; i < call.argv.length; i++) {
      if (call.argv[i] === '--filter' && i + 1 < call.argv.length) args.push(String(call.argv[i + 1]));
    }
  }
  return args;
}

// 私有：装配独立 SwiftPM 项目并返回 Agent 与命令账本。seedFiles 为提交进 Git 的文件清单
//（[相对路径, 内容]）；slots 覆盖默认 swift 槽位（filter / lintest / fulltest，槽位可为函数）。
function f_loopWorld(t, { seedFiles, slots = {} }) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-swift-display-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => {
    mgr.command('git').t_onRun(null);
    mgr.command('node').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
    fs.rmSync(f_ROOT, { recursive: true, force: true });
  });
  // 排除清单附存放根依赖链接（i_dependencyExcludeRoots，BUG-20261221-012）：本文件世界自建
  // fs mock，工作区布局下链接不在清单内会被内存卷遮住，安装测试用 atb 的依赖检查误报缺失。
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs'))), ...i_dependencyExcludeRoots()] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  const swiftCalls = [];
  f_installSwift(swiftCalls, {
    filter: () => ({ status: 0, stdout: '✔ Test testExample passed (0.001 seconds)\n', stderr: '' }),
    lintest: { status: 0, stdout: '✔ Test run with 2 tests passed\n', stderr: '' },
    fulltest: { status: 0, stdout: '✔ Test run with 2 tests passed\n', stderr: '' },
    ...slots,
  });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/Package.swift`, f_MANIFEST_V1);
  for (const [rel, content] of seedFiles) {
    fs.mkdirSync(path.join(f_ROOT, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(f_ROOT, rel), content);
  }
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'requirement', status: 'planned', title: '收口零匹配展示名按登记文件查', createdAt: '2026-12-22T00:00:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${f_ID}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_ID} 收口零匹配展示名按登记文件查\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${f_ID}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\n.build/\n');
  git.i_run(['add', '--', '.gitignore', 'hooks', 'scripts', 'Package.swift', 'Tests', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 REQ-20261222-901']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), swiftCalls };
}

// 私有：模拟开发子代理领取并上报。docs 为领取后写入工作区条目目录的文件清单（[相对路径, 内容]）。
async function f_reportCycle(agent, owner, docs = []) {
  const claimed = await agent.run(['loop', 'next', '--by', owner, '--json']);
  if (claimed.code !== 0) return { claim: null };
  const claim = JSON.parse(claimed.out.trim());
  if (!claim.itemId) return { claim: null };
  const claimedNow = await agent.run(['claim', claim.itemId, '--by', owner, '--run', claim.runId]);
  if (claimedNow.code !== 0) return { claim: null };
  const worktree = (await agent.json(['show', claim.itemId])).worktree;
  const itemDir = path.join(worktree.path, 'agent-team-board', 'data', 'requirements', claim.itemId);
  for (const [rel, content] of docs) {
    fs.mkdirSync(path.dirname(path.join(itemDir, rel)), { recursive: true });
    fs.writeFileSync(path.join(itemDir, rel), content);
  }
  await agent.run(['report', claim.itemId, '--framework', 'swift test', '--summary', '样例上报', '--by', owner, '--run', claim.runId]);
  await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  return { claim };
}

// 私有：合回并返回 mergeback 结果（合回后复验结论在 merged / failed）。
async function f_mergeback(agent) {
  return agent.json(['loop', 'mergeback', '--by', 'merger', '--json']);
}

/**
 * 场景：SC-01 CLI 同步合回路径下（report 收口的合回前验证 + loop mergeback 的合回后复验），
 * 同一测试目标多文件登记时，带 @Test 标题的用例按登记方法自己所在的文件确认执行（复刻
 * litenvi-swift BUG-20261221-001 现场：分组首文件 LiteAppTests.swift 在前，带标题方法在
 * ViewEndpointHubTests.swift，输出只有「✔ Test "<标题>" passed」没有方法名）。
 * 输入：【文件】f_MANIFEST_V1 的 Package.swift、f_FILE_A 内无标题用例与 f_FILE_B 内带标题用例、
 * 条目用例文档按序登记两条 code-ref-swift；【命令】swift 按 --filter 实参查表——A 方法回方法名
 * ✔（既有方法名确认路径）、B 方法回只含展示名的 ✔（现场输出形态），均退出码 0。
 * 预期：SC-01 同目标多文件的带显示名用例按登记文件确认执行（下列各项逐条成立）。
 * 预期 1（红灯断言）：两阶段验证都不补记零匹配失败，条目正常合回（修复前 B 方法的展示名在
 * 分组首文件里查不到，零匹配拦截判失败 → 合回被拒）；预期 2（兼及 EXPECT-02）：两阶段的过滤实参
 * 均逐方法按登记文件推导类型链，恰为「目标.各文件类型/方法」带链形态各两条。
 * 单号：BUG-20261222-012（EXPECT-01 / EXPECT-02 / EXPECT-04 同步体）。
 */
test('SC-01 同目标多文件的带显示名用例按登记文件确认执行', async function testMergebackConfirmsDisplayNameViaRegisteredFile(t) {
  // 输入：litenvi-swift 现场形态的包与双文件登记；swift 按实参查表装配（B 方法只回展示名）。
  const { agent, swiftCalls } = f_loopWorld(t, {
    seedFiles: [[f_FILE_A, f_sourceA()], [f_FILE_B, f_sourceB()]],
    slots: {
      filter: (argv) => {
        const at = argv.indexOf('--filter');
        const arg = at >= 0 ? String(argv[at + 1] ?? '') : '';
        if (arg === f_ARG_A) return { status: 0, stdout: `✔ Test ${f_METHOD_A} passed (0.001 seconds)\n✔ Test run with 1 test passed\n`, stderr: '' };
        if (arg === f_ARG_B) return { status: 0, stdout: `✔ Test "${f_TITLE_B}" passed after 0.001 seconds.\n`, stderr: '' };
        return { status: 1, stdout: '', stderr: `未装配的过滤实参：${arg}\n` };
      },
    },
  });
  const docs = f_itemDocs();
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(agent);
  // 预期 1（红灯断言）：带标题方法按登记文件查到展示名并确认执行，合回前验证与合回后复验都放行
  //（修复前展示名在分组首文件查不到 → 零匹配拦截 → 合回被拒，merged 0）
  assert.equal(merge.failed, 0, `带显示名用例不应被零匹配拦截，实际 ${JSON.stringify(merge.results)}`);
  assert.equal(merge.merged, 1, `条目应合回 1 条，实际 ${JSON.stringify(merge.results)}`);
  // 预期 2（兼及 EXPECT-02）：两阶段（合回前验证 + 合回后复验）的过滤实参逐方法按登记文件推导
  // 类型链——A、B 各自带自己文件的链，且每阶段恰两条
  const filterArgs = f_filterArgsOf(swiftCalls);
  assert.deepEqual(filterArgs, [f_ARG_A, f_ARG_B, f_ARG_A, f_ARG_B], `两阶段过滤实参应为 ${f_ARG_A}、${f_ARG_B} 各两条，实际 ${JSON.stringify(filterArgs)}`);
});
