// REQ-20261216-012 统一接入 ATB 各测试场景的 Swift V1/V2 执行与覆盖率：本文件 4 个红灯用例，
// 全部经模拟 Agent 驱动真实 atb.mjs（refine next/done、loop next/claim/report/receipt/mergeback/fulltest）。
// 覆盖面：批次全量验证的模式判定——`.package` 声明 atb-swift-lint 或 `.plugin` 声明 atb-lintest
// 任一命中即按已接入（V2）走 swift package --disable-sandbox atb-lintest（判定来源经
// REQ-20261222-003 SPEC-01 修订，litenvi-swift 要素移除），仅 litenvi-swift、仅注释出现、清单
// 不可解析与普通 JS 项目各有对照（SC-01）；完善红灯核验按模式路由——
// V2 走插件范围入口、V1 保持 swift test --filter，插件拒绝范围参数时诊断可定位（SC-02）；合回前验证
// 与合回后复验按受检工作区模式路由（SC-03）；批次全量失败后显式重跑经所用模式的范围入口逐方法执行（SC-04）。
// 业务真实执行：看板数据与项目文件落 lite 内存卷，Git 用真 Git（lite-cmd-git）；swift / npm 在外部
// 命令边界承接——按场景装配输出与退出码，命令账本（argv、cwd）作路由观测面；清单判定、命令构造、
// 输出解析与留痕均为 ATB 真实实现。
// 多世界装配约定：lite-fs 的内存卷不随重复 t_mock 重置，mkdtemp 也无内存实现——本文件在一个用例内
// 顺序装配多个世界时，根目录在装配前预创建（此时 lite-fs 直通真实盘），两个世界之间用 f_disposeWorld
// 手动解除全部门面（内存卷随 t_unmock 清零），下一世界重新装配即得全新世界；每个世界的兜底清理按
// 注册顺序先解除门面、再删除真实盘根目录（node:test 的 t.after 按注册顺序执行）。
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
import { i_sourceExcludeRoots } from '../../lib/installed-atb.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_ID = 'REQ-20261216-012';
const f_SWIFT_FILE = 'Tests/DemoTests/DemoTests.swift';
const f_SWIFT_SAMPLE = [
  'import Testing',
  '',
  'struct DemoTests {',
  '    /// 场景：样例 Swift 用例，供核验器定位方法。',
  '    /// 输入：必然失败的断言（红灯输入）。',
  '    /// 预期：核验器按所用模式真实执行并确认断言失败。',
  '    /// 单号：REQ-20261216-012。',
  '    @Test func testExample() {',
  '        #expect(Bool(false), "样例断言失败：红灯输入")',
  '    }',
  '}',
  '',
].join('\n');

// Package.swift 变体：同时声明 litenvi-swift 依赖与 atb-lintest 命令插件（经 `.plugin` 命中已接入
// 判定；litenvi-swift 随 REQ-20261222-003 SPEC-01 不再参与判定）。
const f_SWIFT_BOTH = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")',
  '    ],',
  '    targets: [',
  '        .testTarget(name: "DemoTests", dependencies: []),',
  '        .plugin(name: "ATBLintest", capability: .command(intent: .custom(verb: "atb-lintest", description: "运行测试和静态检查")))',
  '    ]',
  ')',
].join('\n');

// 只声明 atb-lintest 插件、没有 litenvi-swift 依赖（REQ-20261222-003 SPEC-01 起为「已接入」命中
// 形态；两要素时代的 V1 对照口径已随该单修订——见 SC-01 变体②说明）。
const f_SWIFT_LINTEST_ONLY = f_SWIFT_BOTH.replace(/ {4}dependencies: \[\n.*\n {4}\],\n/, '');

// 只声明 litenvi-swift 依赖、没有 atb-lintest 插件（V1；litenvi-swift 不参与已接入判定，本形态
// 不命中任一来源）。
const f_SWIFT_LITENVI_ONLY = [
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

// 两种依赖名只出现在注释里（不得据此判 V2）。
const f_SWIFT_COMMENTS = [
  '// swift-tools-version: 6.0',
  '// 参考：本包将来可引入 litenvi-swift 与 atb-lintest 插件。',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    targets: [',
  '        .testTarget(name: "DemoTests", dependencies: [])',
  '    ]',
  ')',
].join('\n');

// 无法解析的清单内容（按 V1 执行并须在验证记录注明原因）。
const f_SWIFT_BROKEN = 'this is not a valid Package.swift manifest {{{';

// code-ref-swift 引用块（条目用例文档登记形态）。
const f_ref = (rel, method) => '```code-ref-swift\n' + JSON.stringify({ path: rel, method }) + '\n```';

// swift 红灯输出（✘ 执行记录 + 退出码 1，满足核验器的有效断言红灯口径）。
const f_SWIFT_RED = {
  status: 1,
  stdout: '✘ Test testExample recorded an issue after 0.001 seconds\n    样例断言失败：红灯输入\n✘ Test run with 1 test failed after 0.001 seconds\n',
  stderr: '',
};

// ---------- 世界装配基础设施 ----------

// 私有：在真实盘预创建 count 个世界根（lite-fs 未装配时可直通），可选为每个根链接共享 node_modules
//（分析世界的 ESLint 依赖沿真实解析），并登记用例级真实盘清理（优先于各世界的 unmock 兜底执行）。
function f_prepareRoots(t, count, prefix) {
  // 用例开头尚无门面装配：lite-fs 直通真实盘，预创建的世界根为真实目录；
  // 门面装配后对这些路径的读写全部落内存卷，真实目录本身保持空壳。
  const roots = Array.from({ length: count }, () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix))));
  return roots;
}

// 私有：解除一个世界的全部门面（内存卷随 fs.t_unmock 清零；各装配函数里的 t.after 在用例结束
// 仍会兜底再解除一次，均为幂等操作）。
function f_disposeWorld() {
  mgr.command('git').t_onRun(null);
  mgr.command('node').t_onRun(null);
  child.t_unmock();
  liteProcess.t_unmock();
  fs.t_unmock();
}

// 真实插件协议的结构化结果文件（atb-lintest-filter-result/1，上游 FilterResultReport.Document 形态；
// BUG-20261225-001 起夹具按真实契约装配）：identifier 保留请求原始实参形态（点号）、resolved 为斜杠
// 规范形态；缺省全通过。本文件世界为单一测试目标，任务统一 macos。
const f_slashOf = (arg) => {
  const at = arg.indexOf('.');
  return at < 0 ? arg : `${arg.slice(0, at)}/${arg.slice(at + 1)}`;
};
const f_realReport = (filters) => ({
  schema: 'atb-lintest-filter-result/1',
  outcome: 'passed',
  requested: filters,
  tasks: [{ task: 'macos', engine: 'swiftpm', destination: '' }],
  counts: { passed: filters.length, failed: 0, skipped: 0, 'not-executed': 0, 'not-found': 0 },
  cases: filters.map((id) => ({
    identifier: id,
    resolved: f_slashOf(id),
    task: 'macos',
    engine: 'swiftpm',
    destination: '',
    framework: 'swift-testing',
    status: 'passed',
    displayName: null,
    failure: null,
  })),
});
// 真实插件终端摘要（digestLines 形态）：只有筛选用例定性与逐用例行，无 ✔/✘ 逐条通过行。
const f_realDigest = (filters) => [
  '筛选用例定性：passed',
  ...filters.map((id) => `筛选用例 ${id} → ${f_slashOf(id)}：passed（任务 macos，引擎 swiftpm，框架 swift-testing）`),
].join('\n') + '\n';

// swift 命令边界：每次调用记入账本（argv、cwd）。slots.filter = swift test --filter 响应；
// slots.lintest = swift package atb-lintest 响应；slots.fulltest = swift test 全量响应；槽位可为
// 函数（入参 argv，按调用序返回，用于「首轮失败、其后通过」）。装配 i_runSync 与 i_run 两种形态。
// REQ-20261224-005 起合回验证的 Swift 登记方法合并为一次批量调用（带多个 --filter 与结果文件实参；
// BUG-20261225-001 起按真实插件契约修订：结果文件实参为 --result-json、结果文件为对象协议
// atb-lintest-filter-result/1；原登记的 --filter-result-json 并非插件支持参数，真实插件对未知参数按
// 配置错误拒绝，夹具照实装配）：批量调用缺省按请求写全通过的结构化结果文件并回终端摘要输出（插件从
// .xcresult 取证、终端可无逐条通过行的现场形态）；本文件现有槽位均面向逐方法 / 全量形态，批量分支
// 恒走缺省装配。
function f_installSwift(calls, slots) {
  const handle = (argv, ctx) => {
    calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
    if (argv.includes('--result-json')) {
      const filters = [];
      for (let i = 0; i < argv.length; i++) {
        if (argv[i] === '--filter' && i + 1 < argv.length) filters.push(String(argv[i + 1]));
      }
      const resultPath = String(argv[argv.indexOf('--result-json') + 1] ?? '');
      if (slots.batch) return typeof slots.batch === 'function' ? slots.batch({ argv: [...argv], filters, resultPath }) : slots.batch;
      fs.mkdirSync(path.dirname(resultPath), { recursive: true });
      fs.writeFileSync(resultPath, JSON.stringify(f_realReport(filters)), 'utf8');
      return { status: 0, stdout: f_realDigest(filters), stderr: '' };
    }
    if (argv.includes('--filter-result-json')) {
      return { status: 1, stdout: '', stderr: 'error: 新版配置使用 lint [任务名]、test [任务名]、test [任务名] --only-testing <用例> 或 --filter <用例标识>。（outcome=config-error）\n' };
    }
    const slot = argv[0] === 'test' && argv.includes('--filter') ? slots.filter
      : argv[0] === 'package' ? slots.lintest
        : argv[0] === 'test' ? slots.fulltest : null;
    if (slot) return typeof slot === 'function' ? slot(argv) : slot;
    return { status: 1, stdout: '', stderr: '样例世界只装配了 swift test / swift package atb-lintest\n' };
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
}

// npm 命令边界：npm test 的退出码可配置，每次调用记入账本（JS 项目全量验证对照用）。
function f_installNpm(calls, state) {
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv, ctx) {
      calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
      if (argv[0] === 'test') return state.test;
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm test\n' };
    },
  });
}

// ---------- 开发 loop 世界（SC-01 / SC-03 / SC-04） ----------

// 私有：在 root 上装配独立项目，完成一次「领取 → 上报」并返回 Agent 与命令账本。root 为预创建的
// 世界根；packageSwift 为 Package.swift 内容（null = JS 项目：写含 test 脚本的 package.json、不写
// 清单）；swiftSlots 覆盖默认 swift 槽位；seedTests 为提交进 Git 基线的测试文件；docs 为领取后写入
// 工作区条目目录的文件。
async function f_loopWorld(t, { root, packageSwift, swiftSlots = {}, seedTests = [], docs = [] }) {
  const f_ROOT = root;
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => {
    mgr.command('git').t_onRun(null);
    mgr.command('node').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
  });
  t.after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); });
  fs.t_mock({ exclude: i_sourceExcludeRoots() });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  const npmCalls = [];
  const swiftCalls = [];
  f_installSwift(swiftCalls, {
    filter: { status: 0, stdout: '✔ Test testExample passed after 0.001 seconds\n✔ Test run with 1 test passed after 0.001 seconds\n', stderr: '' },
    // REQ-20261222-003 SPEC-07 起范围执行只认方法级 ✔/✘ 记录（轮次汇总不再是执行证据）：
    // 插件范围槽（带 --filter）的默认响应补登记方法的方法级记录，全量槽形态不变。
    lintest: (argv) => argv.includes('--filter')
      ? { status: 0, stdout: '✔ Test DemoTests.DemoTests/testExample passed after 0.001 seconds\n✔ Test run with 1 test passed after 0.001 seconds\n', stderr: '' }
      : { status: 0, stdout: '✔ Test run with 2 tests passed after 0.001 seconds\n', stderr: '' },
    fulltest: { status: 0, stdout: '✔ Test run with 2 tests passed after 0.001 seconds\n', stderr: '' },
    ...swiftSlots,
  });
  f_installNpm(npmCalls, { test: { status: 0, stdout: '', stderr: '' } });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  const baseline = ['.gitignore', 'hooks', 'scripts', 'agent-team-board/data'];
  if (packageSwift === null) {
    fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ name: 'demo-js', version: '1.0.0', scripts: { test: 'node --test' } }, null, 2) + '\n');
    baseline.push('package.json');
  } else {
    fs.writeFileSync(`${f_ROOT}/Package.swift`, packageSwift ?? f_SWIFT_BOTH);
    baseline.push('Package.swift');
  }
  for (const [rel, content] of seedTests) {
    fs.mkdirSync(path.join(f_ROOT, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(f_ROOT, rel), content);
    baseline.push(rel);
  }
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'requirement', status: 'planned', title: '统一接入 Swift V1/V2 执行与覆盖率', createdAt: '2026-12-16T00:00:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${f_ID}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_ID} 统一接入 Swift V1/V2 执行与覆盖率\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${f_ID}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\n.build/\n');
  git.i_run(['add', '--', ...baseline]);
  git.i_run(['commit', '-m', 'chore: 测试基线 REQ-20261216-012']);
  // 领取并上报（docs 写入工作区条目目录，作为登记用例的载体）。
  const agent = i_createMockAgent({ projectRoot: f_ROOT });
  const claimed = await agent.run(['loop', 'next', '--by', 'w1', '--json']);
  const claim = claimed.code === 0 ? JSON.parse(claimed.out.trim()) : null;
  if (claim && claim.itemId) {
    await agent.run(['claim', claim.itemId, '--by', 'w1', '--run', claim.runId]);
    const worktree = (await agent.json(['show', claim.itemId])).worktree;
    const itemDir = path.join(worktree.path, 'agent-team-board', 'data', 'requirements', claim.itemId);
    for (const [rel, content] of docs) {
      fs.mkdirSync(path.join(path.dirname(path.join(itemDir, rel))), { recursive: true });
      fs.writeFileSync(path.join(itemDir, rel), content);
    }
    await agent.run(['report', claim.itemId, '--framework', 'swift test', '--summary', '样例上报', '--by', 'w1', '--run', claim.runId]);
    await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  }
  return { agent, npmCalls, swiftCalls, git, f_ROOT, f_BOARD };
}

// 私有：合回并返回 mergeback 结果（合回后全量验证结论在 merge.fulltest）。
async function f_mergeback(agent) {
  return agent.json(['loop', 'mergeback', '--by', 'merger', '--json']);
}

// ---------- AI 分析世界（SC-02）：refine next → 写文档 → refine done ----------

// 私有：在 rootParent 上装配独立 Swift 项目（project 子目录，node_modules 由 f_prepareRoots 预链接）
// 并领取分析运行；packageSwift 为清单内容，lintestSlot 覆盖 swift package atb-lintest 槽位。清单与
// 样例测试文件提交进 Git 基线，条目 README 与用例文档按规格映射要求登记同一规格文字与 Swift 引用。
async function f_refineWorld(t, { rootParent, packageSwift, lintestSlot = null } = {}) {
  const f_ROOT = path.join(rootParent, 'project');

  const f_BOARD = `${f_ROOT}/agent-team-board`;
  const f_DOC = `${f_BOARD}/data/requirements/${f_ID}`;
  t.after(() => {
    mgr.command('node').t_onRun(null);
    mgr.command('git').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
  });
  t.after(() => { fs.rmSync(rootParent, { recursive: true, force: true }); });
  fs.t_mock({ exclude: i_sourceExcludeRoots() });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  const swiftCalls = [];
  f_installSwift(swiftCalls, {
    filter: f_SWIFT_RED,
    lintest: lintestSlot ?? f_SWIFT_RED,
    fulltest: { status: 0, stdout: 'ok\n', stderr: '' },
  });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(f_DOC, { recursive: true });
  fs.writeFileSync(`${f_DOC}/README.md`, `# ${f_ID} 统一接入 Swift V1/V2 执行与覆盖率\n\n## 描述\n\n待完善。\n`);
  fs.mkdirSync(path.join(f_ROOT, path.dirname(f_SWIFT_FILE)), { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(f_REPOSITORY, 'package.json'), 'utf8')), bin: { atb: 'scripts/atb.mjs' } }, null, 2) + '\n');
  fs.writeFileSync(`${f_ROOT}/eslint.config.mjs`, fs.readFileSync(path.join(f_REPOSITORY, 'eslint.config.mjs'), 'utf8'));
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(path.join(f_REPOSITORY, 'scripts/state-guard.mjs'), 'utf8'));
  fs.writeFileSync(`${f_ROOT}/Package.swift`, packageSwift ?? f_SWIFT_BOTH);
  fs.writeFileSync(`${f_ROOT}/${f_SWIFT_FILE}`, f_SWIFT_SAMPLE);
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ version: 1, refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, status: 'accepted', title: '统一接入 Swift V1/V2 执行与覆盖率', createdAt: '2026-12-16T00:00:00Z', history: [] }));
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'eslint.config.mjs', 'hooks', 'scripts', 'Package.swift', 'Tests', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 REQ-20261216-012']);
  const agent = i_createMockAgent({ projectRoot: f_ROOT });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1', '--json']);
  if (next.code !== 0 || !next.out.trim()) throw new Error(`refine next 失败：code=${next.code} out=${String(next.out).slice(0, 200)} err=${String(next.err).slice(0, 1500)}`);
  const run = JSON.parse(next.out.trim());
  const specText = '需求完善红灯核验按模式执行：Swift V1 用 swift test --filter 目标.方法，Swift V2 用 swift package --disable-sandbox atb-lintest --filter 目标.方法，逐方法真实执行并要求有效断言红灯。';
  fs.writeFileSync(`${run.itemDir}/README.md`, [
    `# ${f_ID} 统一接入 Swift V1/V2 执行与覆盖率`, '', '## 背景', 'Swift 条目登记 Swift 用例引用，核验按模式执行。', '', '## 痛点', '现有核验只有 swift test 一种形态。', '',
    '## 规格', '', `- **SPEC-01 ${specText}**`, '',
  ].join('\n'));
  fs.writeFileSync(`${run.itemDir}/test-cases.md`, [
    '# 测试用例', '', '## 具体用例', '', `### SPEC-01 ${specText}`, '', '登记的 Swift 用例引用按受检模式路由执行。', '',
    '##### SC-01 登记引用按模式核验', '', f_ref(f_SWIFT_FILE, 'testExample'), '',
  ].join('\n'));
  return { agent, run, swiftCalls, f_ROOT };
}

// ---------- SC-01：批次全量验证的模式判定 ----------

/**
 * 场景：SC-01 批次全量验证按受检清单统一判定 Swift V1/V2——V2 判定来源经 REQ-20261222-003
 * SPEC-01 修订：`.package` 声明 atb-swift-lint 依赖或 `.plugin` 声明 atb-lintest 任一命中即按
 * 已接入（V2）执行，litenvi-swift 要素移除；仅注释出现、清单不可解析与 JS 项目各有对照（从
 * loop mergeback 全量验证入口验证；六个项目变体各自装配独立世界，世界间手动解除门面）。
 * 输入：【文件】六种项目变体——①清单同时声明 litenvi-swift 与 atb-lintest 插件；②只有插件；
 * ③只有 litenvi-swift；④两个名字只出现在注释；⑤清单内容无法解析；⑥无清单的 JS 项目（含 test
 * 脚本）；各项目完成一次条目上报与合回；【命令】swift / npm 装配为通过。
 * 预期：变体①②全量验证恰好一次 swift package --disable-sandbox atb-lintest（项目根）且无
 * npm test（变体②原断言「不得判 V2」已按 REQ-20261222-003 SPEC-01 修订为已接入形态）；
 * 预期 2：变体③④全量验证均为 swift test（V1 对照由「仅 litenvi-swift」与「仅注释」承担）；
 * 预期 3：变体⑤按 swift test 执行且验证记录注明清单无法解析；预期 4：变体⑥执行 npm test、无 swift 调用。
 * 单号：REQ-20261216-012（SPEC-01）；变体②断言随 REQ-20261222-003 SPEC-01 修订（登记在案的用例影响）。
 */
test('SC-01 全量验证按两依赖齐备判定模式', async function testFulltestModeRequiresBothDependencies(t) {
  const roots = f_prepareRoots(t, 6, 'atb-swift-mode-');
  // 变体①：两种依赖齐备 → V2（swift package --disable-sandbox atb-lintest）
  {
    const { agent, npmCalls, swiftCalls, f_ROOT } = await f_loopWorld(t, { root: roots[0], packageSwift: f_SWIFT_BOTH });
    const merge = await f_mergeback(agent);
    assert.equal(merge.merged, 1, `变体①合回应成功：${JSON.stringify(merge.results)}`);
    const lintest = swiftCalls.filter((c) => c.argv[0] === 'package' && c.argv.includes('atb-lintest'));
    assert.equal(lintest.length, 1, `变体①应恰好一次 swift package atb-lintest：${JSON.stringify(swiftCalls)}`);
    assert.deepEqual(lintest[0].argv, ['package', '--disable-sandbox', 'atb-lintest'], `V2 全量命令形态应为约定形态：${JSON.stringify(lintest[0].argv)}`);
    assert.equal(lintest[0].cwd, f_ROOT, `V2 全量应在项目根执行：${lintest[0].cwd}`);
    assert.equal(npmCalls.length, 0, `Swift 项目不得执行 npm test：${JSON.stringify(npmCalls)}`);
    assert.ok(merge.fulltest && merge.fulltest.status === 'passed', `V2 全量通过应留痕 passed：${JSON.stringify(merge.fulltest)}`);
    f_disposeWorld();
  }
  // 变体②：只有 atb-lintest 插件（.plugin 声明、无 litenvi-swift）→ 已接入，按 V2 执行
  //（REQ-20261222-003 SPEC-01：.plugin 声明 atb-lintest 单独作为已接入命中来源；原「两要素
  // 才判 V2」时代本变体是误判对照，该单修订后形态改为「已接入」，V1 对照由变体③④承担）。
  {
    const { agent, npmCalls, swiftCalls, f_ROOT } = await f_loopWorld(t, { root: roots[1], packageSwift: f_SWIFT_LINTEST_ONLY });
    const merge = await f_mergeback(agent);
    assert.equal(merge.merged, 1, `变体②合回应成功：${JSON.stringify(merge.results)}`);
    const lintest = swiftCalls.filter((c) => c.argv[0] === 'package' && c.argv.includes('atb-lintest'));
    assert.equal(lintest.length, 1, `.plugin 声明 atb-lintest 即已接入，应按 V2 全量执行：${JSON.stringify(swiftCalls)}`);
    assert.deepEqual(lintest[0].argv, ['package', '--disable-sandbox', 'atb-lintest'], `变体② V2 全量命令形态应为约定形态：${JSON.stringify(lintest[0].argv)}`);
    assert.equal(lintest[0].cwd, f_ROOT, `变体② V2 全量应在项目根执行：${lintest[0].cwd}`);
    assert.equal(npmCalls.length, 0, `Swift 项目不得执行 npm test：${JSON.stringify(npmCalls)}`);
    f_disposeWorld();
  }
  // 变体③：只有 litenvi-swift → V1（swift test）
  {
    const { agent, swiftCalls } = await f_loopWorld(t, { root: roots[2], packageSwift: f_SWIFT_LITENVI_ONLY });
    const merge = await f_mergeback(agent);
    assert.equal(merge.merged, 1, `变体③合回应成功：${JSON.stringify(merge.results)}`);
    const plainTest = swiftCalls.filter((c) => c.argv[0] === 'test' && !c.argv.includes('--filter'));
    assert.equal(plainTest.length, 1, `变体③应按 V1 执行一次 swift test：${JSON.stringify(swiftCalls)}`);
    assert.equal(swiftCalls.filter((c) => c.argv[0] === 'package').length, 0, `变体③不得执行 atb-lintest：${JSON.stringify(swiftCalls)}`);
    f_disposeWorld();
  }
  // 变体④：依赖名只在注释 → V1（swift test）
  {
    const { agent, swiftCalls } = await f_loopWorld(t, { root: roots[3], packageSwift: f_SWIFT_COMMENTS });
    const merge = await f_mergeback(agent);
    assert.equal(merge.merged, 1, `变体④合回应成功：${JSON.stringify(merge.results)}`);
    const plainTest = swiftCalls.filter((c) => c.argv[0] === 'test' && !c.argv.includes('--filter'));
    assert.equal(plainTest.length, 1, `变体④注释不得参与判定，应按 V1 执行 swift test：${JSON.stringify(swiftCalls)}`);
    f_disposeWorld();
  }
  // 变体⑤：清单无法解析 → 按 V1 执行且验证记录注明原因
  {
    const { agent, swiftCalls, f_ROOT } = await f_loopWorld(t, { root: roots[4], packageSwift: f_SWIFT_BROKEN });
    const merge = await f_mergeback(agent);
    assert.equal(merge.merged, 1, `变体⑤合回应成功：${JSON.stringify(merge.results)}`);
    const plainTest = swiftCalls.filter((c) => c.argv[0] === 'test' && !c.argv.includes('--filter'));
    assert.equal(plainTest.length, 1, `变体⑤清单不可解析应按 V1 执行 swift test：${JSON.stringify(swiftCalls)}`);
    // 预期 3：验证记录或其日志应注明清单无法解析（修复前无说明 → 断言红灯）
    const logText = merge.fulltest && merge.fulltest.logPath
      ? fs.readFileSync(path.resolve(f_ROOT, String(merge.fulltest.logPath)), 'utf8')
      : '';
    assert.match(`${JSON.stringify(merge.fulltest)}\n${logText}`, /无法解析/, `清单不可解析时验证记录应注明原因：${JSON.stringify(merge.fulltest)}`);
    f_disposeWorld();
  }
  // 变体⑥：无 Package.swift 的 JS 项目 → 维持 npm test
  {
    const { agent, npmCalls, swiftCalls } = await f_loopWorld(t, { root: roots[5], packageSwift: null });
    const merge = await f_mergeback(agent);
    assert.equal(merge.merged, 1, `变体⑥合回应成功：${JSON.stringify(merge.results)}`);
    const npmTest = npmCalls.filter((c) => c.argv[0] === 'test');
    assert.ok(npmTest.length >= 1, `JS 项目全量验证应执行 npm test：${JSON.stringify(npmCalls)}`);
    assert.equal(swiftCalls.length, 0, `JS 项目不得执行 swift 命令：${JSON.stringify(swiftCalls)}`);
    assert.ok(merge.fulltest && merge.fulltest.status === 'passed', `JS 项目全量通过应留痕 passed：${JSON.stringify(merge.fulltest)}`);
    f_disposeWorld();
  }
});

/**
 * 场景：SC-02 完善红灯核验按模式路由——V2 项目走插件范围入口，V1 项目保持 swift test --filter，
 * 插件拒绝范围参数时诊断可定位（三个项目变体各自装配独立世界，世界间手动解除门面）。
 * 输入：【文件】三个项目变体分别领取分析并登记同一 code-ref-swift 引用后 refine done——①清单声明
 * 两种依赖（V2），swift 的 atb-lintest 槽装配为红灯输出；②只有 litenvi-swift（V1）；③V2 清单但
 * atb-lintest 槽装配为「Unknown option: --filter」（插件能力缺失）。
 * 预期：变体①核验通过且 swift 调用为 swift package --disable-sandbox atb-lintest --filter
 * DemoTests.testExample（修复前固定 swift test --filter → 断言红灯）；预期 2：变体②核验通过且
 * swift 调用为 swift test --filter DemoTests.testExample；预期 3：变体③refine done 被拒且错误
 * 提及所用入口与参数（能力缺失可定位）。
 * 单号：REQ-20261216-012（SPEC-02）。
 */
test('SC-02 完善红灯核验按模式路由', async function testRefineVerificationUsesModeEntry(t) {
  const roots = f_prepareRoots(t, 3, 'atb-swift-refine-');
  // 变体①：V2 项目 → 插件范围入口
  {
    const { agent, run, swiftCalls } = await f_refineWorld(t, { rootParent: roots[0], packageSwift: f_SWIFT_BOTH });
    const done = await agent.run(['refine', 'done', run.runId, '--summary', 'V2 范围入口核验']);
    assert.equal(done.code, 0, `V2 项目登记引用应核验通过：${String(done.err || done.out).slice(0, 300)}`);
    // 预期 1：核验经 swift package --disable-sandbox atb-lintest --filter 执行（修复前固定 swift test → 断言红灯）
    const entry = swiftCalls.filter((c) => c.argv[0] === 'package' && c.argv.includes('atb-lintest') && c.argv.includes('--filter'));
    assert.ok(entry.length >= 1, `V2 核验应经 swift package atb-lintest --filter 执行：${JSON.stringify(swiftCalls)}`);
    assert.deepEqual(entry[0].argv.slice(0, 4), ['package', '--disable-sandbox', 'atb-lintest', '--filter'], `V2 范围入口形态应为约定形态：${JSON.stringify(entry[0].argv)}`);
    // BUG-20261221-011 起登记方法在 struct DemoTests 内，实参带 suite 链（目标.suite/方法）
    assert.ok(entry[0].argv.includes('DemoTests.DemoTests/testExample'), `范围实参应为「目标.suite/方法」字面量：${JSON.stringify(entry[0].argv)}`);
    f_disposeWorld();
  }
  // 变体②：V1 项目 → swift test --filter 保持不变
  {
    const { agent, run, swiftCalls } = await f_refineWorld(t, { rootParent: roots[1], packageSwift: f_SWIFT_LITENVI_ONLY });
    const done = await agent.run(['refine', 'done', run.runId, '--summary', 'V1 核验回归']);
    assert.equal(done.code, 0, `V1 项目登记引用应核验通过：${String(done.err || done.out).slice(0, 300)}`);
    const filtered = swiftCalls.filter((c) => c.argv[0] === 'test' && c.argv.includes('--filter'));
    assert.ok(filtered.length >= 1, `V1 核验应经 swift test --filter 执行：${JSON.stringify(swiftCalls)}`);
    assert.ok(filtered.every((c) => !c.argv.includes('atb-lintest')), `V1 核验不得使用插件入口：${JSON.stringify(swiftCalls)}`);
    f_disposeWorld();
  }
  // 变体③：V2 插件拒绝范围参数 → 诊断可定位
  {
    const { agent, run } = await f_refineWorld(t, {
      rootParent: roots[2],
      packageSwift: f_SWIFT_BOTH,
      lintestSlot: { status: 1, stdout: '', stderr: 'error: Unknown option: --filter（样例插件不支持范围参数）\n' },
    });
    const done = await agent.run(['refine', 'done', run.runId, '--summary', '插件能力缺失诊断']);
    // 预期 3：核验拒绝且错误提及所用入口与参数（修复前固定 swift test、无插件入口诊断 → 断言红灯）
    assert.notEqual(done.code, 0, `插件拒绝范围参数时核验应失败：${String(done.out).slice(0, 300)}`);
    assert.match(String(done.err || done.out), /atb-lintest|--filter|Unknown option/, `诊断应可定位到插件范围入口：${String(done.err || done.out).slice(0, 300)}`);
    f_disposeWorld();
  }
});

/**
 * 场景：SC-03 合回前验证与合回后复验按受检工作区的模式路由。
 * 输入：【文件】两个项目变体（V2 双依赖 / V1 仅 litenvi-swift）各播种 Tests/DemoTests/DemoTests.swift，
 * 条目 test-cases.md 登记 testExample；【命令】swift 各槽装配为通过；完成上报后 loop mergeback
 * （合回前验证在工作区、合回后复验在 dev 检出，两阶段各执行一轮；两变体各自独立世界）。
 * 预期：两变体合回成功；预期 2：V2 变体的合回验证 swift 调用为 swift package --disable-sandbox
 * atb-lintest --filter DemoTests.testExample（修复前固定 swift test → 断言红灯）；预期 3：V1 变体
 * 保持 swift test --filter DemoTests.testExample。
 * 单号：REQ-20261216-012（SPEC-05）。
 */
test('SC-03 合回验证按受检工作区模式路由', async function testMergebackVerificationUsesModeEntry(t) {
  const roots = f_prepareRoots(t, 2, 'atb-swift-mode-');
  const specText = '合回验证按受检目录模式执行登记用例：V1 用 swift test --filter 目标.方法，V2 用 swift package --disable-sandbox atb-lintest --filter 目标.方法。';
  const readme = [`# ${f_ID} 合回验证`, '', '## 背景', 'Swift 条目登记 Swift 用例引用。', '', '## 痛点', '合回验证需按模式路由。', '', '## 规格', '', `- **SPEC-01 ${specText}**`, ''].join('\n');
  const cases = ['# 测试用例', '', '## 具体用例', '', `### SPEC-01 ${specText}`, '', '登记引用按受检工作区模式执行。', '', '##### SC-01 合回验证按模式执行', '', f_ref(f_SWIFT_FILE, 'testExample'), ''].join('\n');
  const docs = [['README.md', readme], ['test-cases.md', cases]];
  // 变体①：V2 项目
  {
    const { agent, swiftCalls } = await f_loopWorld(t, { root: roots[0], packageSwift: f_SWIFT_BOTH, seedTests: [[f_SWIFT_FILE, f_SWIFT_SAMPLE]], docs });
    const merge = await f_mergeback(agent);
    assert.equal(merge.merged, 1, `V2 变体合回应成功：${JSON.stringify(merge.results)}`);
    // 预期 2：合回验证经插件范围入口执行（修复前固定 swift test --filter → 断言红灯）。
    // BUG-20261221-011 起登记方法在 struct DemoTests 内，实参带 suite 链（目标.suite/方法）。
    const entry = swiftCalls.filter((c) => c.argv[0] === 'package' && c.argv.includes('atb-lintest') && c.argv.includes('--filter'));
    assert.ok(entry.length >= 1, `V2 合回验证应经 swift package atb-lintest --filter 执行：${JSON.stringify(swiftCalls)}`);
    assert.ok(entry.every((c) => c.argv.includes('DemoTests.DemoTests/testExample')), `范围实参应为登记方法的字面量：${JSON.stringify(entry.map((c) => c.argv))}`);
    f_disposeWorld();
  }
  // 变体②：V1 项目保持 swift test --filter
  {
    const { agent, swiftCalls } = await f_loopWorld(t, { root: roots[1], packageSwift: f_SWIFT_LITENVI_ONLY, seedTests: [[f_SWIFT_FILE, f_SWIFT_SAMPLE]], docs });
    const merge = await f_mergeback(agent);
    assert.equal(merge.merged, 1, `V1 变体合回应成功：${JSON.stringify(merge.results)}`);
    const filtered = swiftCalls.filter((c) => c.argv[0] === 'test' && c.argv.includes('--filter'));
    assert.ok(filtered.length >= 1, `V1 合回验证应经 swift test --filter 执行：${JSON.stringify(swiftCalls)}`);
    assert.ok(filtered.every((c) => c.argv.includes('DemoTests.DemoTests/testExample')), `过滤实参应为登记方法的字面量：${JSON.stringify(filtered.map((c) => c.argv))}`);
    f_disposeWorld();
  }
});

/**
 * 场景：SC-04 批次全量失败后显式重跑经所用模式的范围入口逐方法执行。
 * 输入：【文件】V2 项目（两种依赖齐备）；【命令】swift 的 atb-lintest 槽装配为——全量调用前两轮
 * 返回 ✘ testSave / ✘ testDelete（退出码 1，合回首轮与显式重跑的全量各失败一次），带 --filter 的
 * 范围调用返回通过；完成上报与合回（首轮全量失败）后执行 loop fulltest --rerun。
 * 预期：重跑对两个失败方法各发起一条 swift package --disable-sandbox atb-lintest --filter
 * 「目标.方法」（修复前 swift 输出不解析、不发起失败用例重跑 → 断言红灯）；预期 2：重跑后全量
 * 验证按真实结果留痕通过。
 * 单号：REQ-20261216-012（SPEC-06）。
 */
test('SC-04 全量失败重跑经模式范围入口逐方法执行', async function testBatchRerunUsesModeEntry(t) {
  const [root] = f_prepareRoots(t, 1, 'atb-swift-mode-');
  let lintestRound = 0;
  const { agent, swiftCalls } = await f_loopWorld(t, {
    root,
    packageSwift: f_SWIFT_BOTH,
    swiftSlots: {
      lintest: (argv) => {
        if (argv.includes('--filter')) {
          const method = String(argv[argv.indexOf('--filter') + 1] ?? '');
          return { status: 0, stdout: `✔ Test ${method} passed after 0.001 seconds\n✔ Test run with 1 test passed after 0.001 seconds\n`, stderr: '' };
        }
        lintestRound += 1;
        return lintestRound <= 2
          ? { status: 1, stdout: '✘ Test testSave recorded an issue after 0.001 seconds\n✘ Test testDelete recorded an issue after 0.001 seconds\n✘ Test run with 2 tests failed after 0.001 seconds\n', stderr: '' }
          : { status: 0, stdout: '✔ Test run with 2 tests passed after 0.001 seconds\n', stderr: '' };
      },
    },
  });
  const merge = await f_mergeback(agent);
  assert.equal(merge.merged, 1, `合回应成功（全量失败不阻断合回本身）：${JSON.stringify(merge.results)}`);
  assert.ok(merge.fulltest && merge.fulltest.status === 'failed', `首轮全量应按真实失败留痕：${JSON.stringify(merge.fulltest)}`);
  const rerun = await agent.json(['loop', 'fulltest', '--rerun', '--json']);
  // 预期 1：重跑对两个失败方法各发起一条插件范围入口调用（修复前不解析 swift 输出、不发起 → 断言红灯）
  const rerunArgs = swiftCalls
    .filter((c) => c.argv[0] === 'package' && c.argv.includes('atb-lintest') && c.argv.includes('--filter'))
    .map((c) => c.argv[c.argv.indexOf('--filter') + 1]);
  assert.ok(rerunArgs.includes('DemoTests.testSave'), `重跑应对 testSave 发起范围执行：${JSON.stringify(swiftCalls)}`);
  assert.ok(rerunArgs.includes('DemoTests.testDelete'), `重跑应对 testDelete 发起范围执行：${JSON.stringify(swiftCalls)}`);
  // 预期 2：失败方法重跑转通过后按真实结果留痕通过
  assert.ok(rerun.fulltest && rerun.fulltest.status === 'passed', `重跑转通过应留痕 passed：${JSON.stringify(rerun.fulltest)}`);
});
