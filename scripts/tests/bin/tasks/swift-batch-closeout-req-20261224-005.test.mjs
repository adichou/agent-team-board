// REQ-20261224-005 Swift 合回复验合并筛选调用以复用索引构建：本文件 6 个红灯用例（SC-01 ～ SC-06），
// 全部经模拟 Agent 驱动真实 atb.mjs（loop next/claim/report/receipt/mergeback，合回前验证与合回后复验
// 两阶段各执行一轮）。覆盖面：同一验证阶段同项目同受检提交的登记 Swift 方法合并为一次插件批量调用
//（SC-01 同目标三条、SC-02 跨目标两条并按标识绑定任务）；按结构化结果逐方法核对——终端无逐条通过行
// 凭结构化结果放行（SC-01）、记录缺失只对缺失方法报告无执行证据并阻断（SC-03）、结果文件缺失无可信
// 证据阻断且不回退（SC-04）、真实断言失败保留失败且不解释成版本不兼容自动重跑（SC-06）；旧插件明确
// 拒绝批量参数回退既有逐方法路径并留痕（SC-05）。
// 业务真实执行：看板数据与项目文件落 lite 内存卷，Git 用真 Git（lite-cmd-git）；swift 在外部命令边界
// 承接——批量调用（带 --result-json，BUG-20261225-001 起按真实插件契约修订：原登记的
// --filter-result-json 并非插件支持参数）写对象形态结构化结果文件（atb-lintest-filter-result/1）并回
// 终端摘要输出（插件从 .xcresult 取证、终端无逐条 ✔ 通过行的现场形态），逐方法调用按 --filter 实参回
// ✔ 记录；命令账本（argv、cwd）作批量形态与留痕观测面，结构化结果文件内容作逐方法证据观测面。
// 结构化结果文件字段形态按上游 atb-lintest 实际协议装配（FilterResultReport.Document：identifier 保
// 原始实参形态、resolved 为斜杠规范形态、status 为 passed/failed/skipped/not-executed/not-found）。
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
// 假世界条目编号（内存世界夹具，非看板真实条目；兄弟文件 swift-suite-filter 用 901、lintest-range 用 902）。
const f_ID = 'REQ-20261221-905';
const f_TARGET_A = 'ConfigTests';
const f_TARGET_B = 'LiteUITests';
const f_SUITE_A = 'ConfigTests';
const f_FILE_A = 'Tests/ConfigTests/ConfigTests.swift';
const f_FILE_B = 'Tests/LiteUITests/PickerTests.swift';
// 已接入判定的实参形态：目标与类型点号连接、类型链与方法斜杠分隔（BUG-20261221-011 口径不变）。
const f_ARGS_A = ['first', 'second', 'third'].map((method) => `${f_TARGET_A}.${f_SUITE_A}/${method}`);
const f_ARG_PICK = `${f_TARGET_B}.PickerTests/pick`;
const f_ARGS_TWO = [`${f_TARGET_A}.${f_SUITE_A}/first`, `${f_TARGET_A}.${f_SUITE_A}/second`, f_ARG_PICK];
// 结果文件的标识为插件斜杠规范形态（`目标/类型链/方法`，条目创建登记的示意命令与 litenvi-swift 现场
// 形态），与登记标识（`目标.类型链/方法` 点号接目标）按等价映射比对（首个点号 ↔ 斜杠）。
const f_slashOf = (arg) => {
  const at = arg.indexOf('.');
  return at < 0 ? arg : `${arg.slice(0, at)}/${arg.slice(at + 1)}`;
};
// litenvi-swift REQ-20261215-002 合回前复验的实况标识（iOS 两条登记方法，SC-07 回归锚）。
const f_IOS_TARGET = 'LiteUITests';
const f_IOS_SUITE = 'LiteFolderPickerTests';
const f_IOS_METHODS = ['testLaunchFolderSelectionPathsRestoresOriginalPicker', 'testLaunchForwardsAppDelegateCallbacksOnlyWhileHosted'];
const f_IOS_ARGS = f_IOS_METHODS.map((method) => `${f_IOS_TARGET}.${f_IOS_SUITE}/${method}`);

// litenvi-swift / cam-media-man 现场形态：声明 atb-swift-lint 本地目录依赖（atb-lintest 命令插件随之
// 可用），即判已接入（REQ-20261222-003 SPEC-01 口径）；单一测试目标（SC-01 / SC-03 ～ SC-06）。
const f_MANIFEST_ONE = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(path: "../atb-swift-lint")',
  '    ],',
  '    targets: [',
  `        .testTarget(name: "${f_TARGET_A}", dependencies: [], path: "Tests/${f_TARGET_A}")`,
  '    ]',
  ')',
].join('\n');

// 两个测试目标的包清单（SC-02：macOS 与 iOS 形态的方法并入同一次批量调用，任务路由由插件承担）。
const f_MANIFEST_TWO = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(path: "../atb-swift-lint")',
  '    ],',
  '    targets: [',
  `        .testTarget(name: "${f_TARGET_A}", dependencies: [], path: "Tests/${f_TARGET_A}")`,
  `        ,.testTarget(name: "${f_TARGET_B}", dependencies: [], path: "Tests/${f_TARGET_B}")`,
  '    ]',
  ')',
].join('\n');

// 登记样例：struct 内 @Test 用例（链推导与引用定位的既有口径，四要素注释齐全）。
const f_swiftSample = (suite, methods) => [
  'import Testing',
  '',
  `struct ${suite} {`,
  ...methods.flatMap((method) => [
    '    /// 场景：REQ-20261224-005 样例 Swift 用例，供引用定位。',
    '    /// 输入：必然失败的断言（红灯输入，样例内容不真实执行，swift 命令经边界承接）。',
    '    /// 预期：核验按批量筛选装配执行并按结构化结果确认记录。',
    '    /// 单号：REQ-20261224-005。',
    `    @Test func ${method}() {`,
    '        #expect(Bool(false), "ATB-SAMPLE-ASSERT-FAIL")',
    '    }',
    '',
  ]),
  '}',
].join('\n');

// code-ref-swift 引用块（条目用例文档登记形态）。
const f_ref = (rel, method) => '```code-ref-swift\n' + JSON.stringify({ path: rel, method }) + '\n```';

// 假世界条目文档：README 规格与用例文档共用同一规格文字（逐字一致），登记 refs 中的 Swift 引用块。
function f_itemDocs(refs) {
  const specText = '已接入 atb-lintest 的项目合回验证把同项目、同受检提交的登记 Swift 方法合并为一次批量筛选调用，并按结构化结果逐条核对每条登记方法的执行证据。';
  return {
    readme: [
      `# ${f_ID} 合回复验批量筛选调用`, '', '## 背景', 'Swift 条目登记 Swift 用例引用。', '',
      '## 痛点', '合回验证逐方法串行发起插件范围命令。', '', '## 规格', '', `- **SPEC-01 ${specText}**`, '',
    ].join('\n'),
    cases: [
      '# 测试用例', '', '## 具体用例', '', `### SPEC-01 ${specText}`, '',
      '##### SC-01 登记的 Swift 方法合并为一次批量筛选调用并逐条核对', '', refs.join('\n'), '',
    ].join('\n'),
  };
}

// 真实插件协议的结构化结果文件（atb-lintest-filter-result/1，上游 FilterResultReport.Document 形态）：
// identifier 保留请求原始实参形态（点号）、resolved 为斜杠规范形态；caseOverrides 可逐标识覆盖
// status / failure 等字段，outcome 可整体覆盖定性。counts 按状态词形计数（真实契约字段）。
const f_realReport = (filters, { outcome = 'passed', caseOverrides = {} } = {}) => {
  const cases = filters.map((id) => ({
    identifier: id,
    resolved: f_slashOf(id),
    task: id.includes(f_TARGET_B) ? 'ios' : 'macos',
    engine: 'swiftpm',
    destination: '',
    framework: 'swift-testing',
    status: 'passed',
    displayName: null,
    failure: null,
    ...(caseOverrides[id] ?? {}),
  }));
  const counts = { passed: 0, failed: 0, skipped: 0, 'not-executed': 0, 'not-found': 0 };
  for (const record of cases) counts[record.status] += 1;
  return {
    schema: 'atb-lintest-filter-result/1',
    outcome,
    requested: filters,
    tasks: [...new Set(cases.map((record) => record.task))].map((task) => ({ task, engine: 'swiftpm', destination: '' })),
    counts,
    cases,
  };
};

// 真实插件终端摘要（FilterResultReport.digestLines 形态）：只有筛选用例定性与逐用例行，无 ✔/✘ 逐条
// 通过行——插件从 .xcresult 取证、终端可无逐条通过行的现场形态。
const f_realDigest = (filters) => [
  '筛选用例定性：passed',
  ...filters.map((id) => `筛选用例 ${id} → ${f_slashOf(id)}：passed（任务 ${id.includes(f_TARGET_B) ? 'ios' : 'macos'}，引擎 swiftpm，框架 swift-testing）`),
].join('\n') + '\n';

// swift 命令边界：每次调用记入账本（argv、cwd）。批量调用（带 --result-json，BUG-20261225-001 起按
// 真实插件契约）优先走 batch 槽——缺省按请求标识写对象形态结构化结果文件并回终端摘要输出；真实插件
// 对未知参数按配置错误拒绝（带旧参数名 --filter-result-json 的调用即此形态，BUG-20261225-001 现场），
// 夹具照实装配；逐方法调用走 range 槽（按 --filter 实参回 ✔ 记录）；全量验证走 lintest / fulltest 槽。
// 装配 i_runSync 与 i_run 两种形态（同步 / 异步两条执行面都要拿到响应）。
function f_installSwift(calls, slots) {
  const handle = (argv, ctx) => {
    calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
    if (argv.includes('--result-json')) {
      const filters = f_filterArgsOf(argv);
      const resultPath = String(argv[argv.indexOf('--result-json') + 1] ?? '');
      if (slots.batch) return typeof slots.batch === 'function' ? slots.batch({ argv, filters, resultPath }) : slots.batch;
      fs.mkdirSync(path.dirname(resultPath), { recursive: true });
      fs.writeFileSync(resultPath, JSON.stringify(f_realReport(filters)), 'utf8');
      return { status: 0, stdout: f_realDigest(filters), stderr: '' };
    }
    if (argv.includes('--filter-result-json')) {
      return { status: 1, stdout: '', stderr: 'error: 新版配置使用 lint [任务名]、test [任务名]、test [任务名] --only-testing <用例> 或 --filter <用例标识>。（outcome=config-error）\n' };
    }
    const slot = argv.includes('--filter') ? slots.range : argv[0] === 'package' ? slots.lintest : argv[0] === 'test' ? slots.fulltest : null;
    if (slot) return typeof slot === 'function' ? slot(argv) : slot;
    return { status: 1, stdout: '', stderr: '样例世界只装配了 swift 批量、范围与全量槽位\n' };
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

// 逐方法范围槽缺省响应：✔ 执行记录含登记标识（方法名行内匹配的既有证据口径）+ 退出码 0。
const f_passByArg = (argv) => {
  const arg = String(argv[argv.indexOf('--filter') + 1] ?? '');
  return { status: 0, stdout: `✔ Test ${arg} passed (0.001 seconds)\n✔ Test run finished\n`, stderr: '' };
};

// 观测面：从一条 argv 提取全部 --filter 实参（只做观测提取，断言留在用例内）。
function f_filterArgsOf(argv) {
  const args = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--filter' && i + 1 < argv.length) args.push(String(argv[i + 1]));
  }
  return args;
}

// 观测面：批量调用（带 --result-json）/ 逐方法调用（带 --filter 且不带结果文件实参）。
const f_batchCalls = (calls) => calls.filter((c) => c.argv.includes('--result-json'));
const f_perMethodCalls = (calls) => calls.filter((c) => c.argv.includes('--filter') && !c.argv.includes('--result-json'));
const f_resultPathOf = (argv) => String(argv[argv.indexOf('--result-json') + 1] ?? '');
const f_sorted = (arr) => [...arr].sort();

// 观测面：读运行记录目录里的命令账本条目（step / args / exitCode / stderr 等字段的命令条目形态）。
// 只读目录与 NNNN.json 命名的账本文件（批量结果文件同目录存放、命名不同不读）；目录不存在时返回
// 空清单，账本文件本身解析失败按真实异常上抛（不为观测吞错）。
function f_ledgerEntriesOf(boardRoot, itemId) {
  const dir = path.join(boardRoot, 'runtime', 'commits', 'verification', itemId);
  if (!fs.existsSync(dir)) return [];
  const entries = [];
  for (const run of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!run.isDirectory()) continue;
    const runDir = path.join(dir, run.name);
    for (const file of fs.readdirSync(runDir)) {
      if (!/^\d{4}\.json$/.test(file)) continue;
      const parsed = JSON.parse(fs.readFileSync(path.join(runDir, file), 'utf8'));
      if (parsed && typeof parsed.step === 'string' && Array.isArray(parsed.args)) entries.push(parsed);
    }
  }
  return entries;
}

// ---------- 开发 loop 世界：loop next → claim → report/receipt → loop mergeback ----------

// 私有：装配独立 SwiftPM 项目并返回 Agent、命令账本与板根。packageSwift 为清单内容；seedFiles 提交进
// Git 的文件清单；slots 覆盖 swift 槽位（batch / range / lintest / fulltest，槽位可为函数）。
function f_loopWorld(t, { packageSwift, seedFiles, slots = {} }) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-swift-batch-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => {
    mgr.command('git').t_onRun(null);
    mgr.command('node').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
    fs.rmSync(f_ROOT, { recursive: true, force: true });
  });
  fs.t_mock({ exclude: i_sourceExcludeRoots() });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  const swiftCalls = [];
  f_installSwift(swiftCalls, {
    range: f_passByArg,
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
  fs.writeFileSync(`${f_ROOT}/Package.swift`, packageSwift);
  for (const [rel, content] of seedFiles) {
    fs.mkdirSync(path.join(f_ROOT, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(f_ROOT, rel), content);
  }
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'requirement', status: 'planned', title: '合回复验批量筛选调用', createdAt: '2026-12-24T00:00:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${f_ID}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_ID} 合回复验批量筛选调用\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${f_ID}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\n.build/\n');
  git.i_run(['add', '--', '.gitignore', 'hooks', 'scripts', 'Package.swift', 'Tests', 'agent-team-board/data']);
  git.i_run(['commit', '-m', `chore: 测试基线 ${f_ID}`]);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), swiftCalls, board: f_BOARD };
}

// 私有：模拟开发子代理领取并上报（docs 写入工作区条目目录，作为登记用例的载体）；收口失败时回执
// 非零退出、由用例自行断言阻断形态（装配辅助不断言）。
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

// 私有：合回并返回 mergeback 结果（合回后复验在 dev 检出执行，结论在 merge.results）。
const f_mergeback = (agent) => agent.json(['loop', 'mergeback', '--by', 'merger', '--json']);

// ---------- SC-01：同项目同提交登记方法合并为一次插件批量调用，凭结构化结果放行 ----------

/**
 * 场景：SC-01 同一测试目标下三条登记方法（first / second / third）在合回前验证与合回后复验各合并为
 * 一次插件批量调用；批量调用终端输出只有任务日志（无逐条通过行，插件从 .xcresult 取证的现场形态），
 * ATB 凭结构化结果确认每条方法执行并通过；账本保留原命令、工作目录与受检提交。
 * 输入：【文件】f_MANIFEST_ONE 清单 + struct ConfigTests 三条 @Test 方法并登记引用；【命令】批量槽缺省
 * 写全通过结果文件、逐方法槽回 ✔ 记录；loop 上报后 mergeback。
 * 预期：SC-01 批量合并与结构化证据放行（下列各项逐条成立）。
 * 预期 1：两阶段各恰好一次批量调用，携带全部三条登记标识的 --filter 实参与一个 --result-json
 * 结果文件实参（路径在运行记录目录内；真实插件契约，BUG-20261225-001 起）——修复前逐方法每阶段
 * 3 次、从不带结果文件实参（断言红灯）；
 * 预期 2：结果文件真实存在、三条记录与请求标识一一对应且全为通过；预期 3：终端无逐条通过行仍放行
 * 合回（merged 1）；预期 4：账本留存两阶段批量调用条目，root 覆盖两个执行目录、revision 为受检提交。
 * 单号：REQ-20261224-005（SPEC-01 / SPEC-02 / SPEC-04 / SPEC-05）。
 */
test('SC-01 合回验证同提交登记方法合并为一次插件批量调用', async function testBatchCloseoutMergesRegisteredMethodsIntoOnePluginCall(t) {
  // 输入：单一测试目标三条登记方法；批量槽缺省写全通过结果文件并回任务日志输出
  const world = f_loopWorld(t, {
    packageSwift: f_MANIFEST_ONE,
    seedFiles: [[f_FILE_A, f_swiftSample(f_SUITE_A, ['first', 'second', 'third'])]],
  });
  const docs = f_itemDocs(f_ARGS_A.map((arg) => {
    const method = arg.split('/').pop();
    return f_ref(f_FILE_A, method);
  }));
  const { claim } = await f_reportCycle(world.agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(world.agent);
  // 预期 1：两阶段各恰好一次批量调用（修复前逐方法共 6 次、无结果文件实参 → 断言红灯）
  const batch = f_batchCalls(world.swiftCalls);
  assert.equal(batch.length, 2, `合回前后两阶段各应恰好一次批量调用，实际账本 ${JSON.stringify(world.swiftCalls)}`);
  for (const call of batch) {
    assert.deepEqual(call.argv.slice(0, 3), ['package', '--disable-sandbox', 'atb-lintest'], `批量调用应为插件入口形态：${JSON.stringify(call.argv)}`);
    assert.deepEqual(f_sorted(f_filterArgsOf(call.argv)), f_sorted(f_ARGS_A), `批量调用应携带全部登记标识实参且不合并：${JSON.stringify(call.argv)}`);
    assert.ok(call.argv.includes('--result-json'), `批量调用应带插件真实支持的结果文件参数 --result-json（真实插件契约）：${JSON.stringify(call.argv)}`);
    assert.ok(!call.argv.includes('--filter-result-json'), `批量调用不得再发出插件不认识的 --filter-result-json：${JSON.stringify(call.argv)}`);
    const resultPath = f_resultPathOf(call.argv);
    assert.ok(resultPath.includes(path.join('runtime', 'commits', 'verification')), `结果文件应保存在该次验证的运行记录目录内：${JSON.stringify(call.argv)}`);
    // 预期 2：结构化结果按真实协议逐方法记录且与请求一一对应（identifier 保原始实参形态）、全为通过
    const report = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
    assert.equal(report.schema, 'atb-lintest-filter-result/1', `结果文件应为插件真实协议对象（schema atb-lintest-filter-result/1），实际 ${JSON.stringify(report)}`);
    assert.equal(report.cases.length, 3, `结构化结果应逐方法记录三条，实际 ${JSON.stringify(report)}`);
    assert.deepEqual(f_sorted(report.cases.map((r) => r.identifier)), f_sorted(f_ARGS_A), `结果记录应与请求标识一一对应（identifier 原始形态）：${JSON.stringify(report)}`);
    assert.ok(report.cases.every((r) => r.status === 'passed'), `三条登记方法都应有通过证据：${JSON.stringify(report)}`);
  }
  // 预期 3：终端输出无逐条通过行，凭结构化结果确认执行并放行合回（修复前零匹配拦截 → 断言红灯）
  assert.equal(merge.merged, 1, `结构化结果齐全时应放行合回，实际 ${JSON.stringify(merge.results)}`);
  // 预期 4：账本保留原命令、工作目录与受检提交（两阶段各自的 root 与 revision）
  const entries = f_ledgerEntriesOf(world.board, f_ID).filter((e) => e.args.includes('--result-json'));
  assert.ok(entries.length >= 2, `批量调用应随命令账本留痕：${JSON.stringify(entries)}`);
  assert.ok(new Set(entries.map((e) => e.root)).size >= 2, `两阶段批量调用应分别记录各自的工作目录：${JSON.stringify(entries.map((e) => e.root))}`);
  assert.ok(entries.every((e) => /^[0-9a-f]{40}$/.test(String(e.revision))), `每条账本应记录受检提交，实际 ${JSON.stringify(entries.map((e) => e.revision))}`);
});

// ---------- SC-02：跨测试目标方法并入同一次批量调用，结果按标识绑定任务 ----------

/**
 * 场景：SC-02 macOS（ConfigTests）与 iOS（LiteUITests/PickerTests）两个测试目标各登记方法（first /
 * second / pick），同一验证阶段三个标识并入同一次批量调用，任务路由由插件承担，结构化结果按标识
 * 绑定各自任务（pick 为 ios、其余 macos）并可回查。
 * 输入：【文件】f_MANIFEST_TWO 清单 + 两个测试文件并登记三条引用；【命令】批量槽缺省写带 task 的
 * 全通过结果文件；loop 上报后 mergeback。
 * 预期：SC-02 跨目标同调用承载与逐方法任务绑定（下列各项逐条成立）。
 * 预期 1：两阶段各恰好一次批量调用，每次同时携带两个目标的三个标识（不按目标拆调用）——修复前按
 * 目标逐方法拆成 3 次/阶段（断言红灯）；预期 2：结果文件三条记录与请求一一对应且 pick 记录 task 为
 * ios、ConfigTests 两条为 macos；预期 3：合回放行（merged 1）。
 * 单号：REQ-20261224-005（SPEC-01 / SPEC-02）。
 */
test('SC-02 跨目标登记方法并入同一次批量调用并按标识绑定任务', async function testBatchCloseoutCarriesCrossTargetFiltersInOneCall(t) {
  // 输入：两个测试目标三条登记方法；批量槽缺省写带 task 标注的全通过结果文件
  const world = f_loopWorld(t, {
    packageSwift: f_MANIFEST_TWO,
    seedFiles: [
      [f_FILE_A, f_swiftSample(f_SUITE_A, ['first', 'second'])],
      [f_FILE_B, f_swiftSample('PickerTests', ['pick'])],
    ],
  });
  const docs = f_itemDocs([f_ref(f_FILE_A, 'first'), f_ref(f_FILE_A, 'second'), f_ref(f_FILE_B, 'pick')]);
  const { claim } = await f_reportCycle(world.agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(world.agent);
  // 预期 1：两阶段各恰好一次批量调用，三个标识（跨两个目标）并入同一次调用（修复前 3 次/阶段 → 断言红灯）
  const batch = f_batchCalls(world.swiftCalls);
  assert.equal(batch.length, 2, `跨目标方法应并入同一次批量调用（两阶段各一次），实际账本 ${JSON.stringify(world.swiftCalls)}`);
  for (const call of batch) {
    assert.deepEqual(f_sorted(f_filterArgsOf(call.argv)), f_sorted(f_ARGS_TWO), `两个目标的登记方法应并入同一次调用：${JSON.stringify(call.argv)}`);
  }
  // 预期 2：结构化结果按标识绑定任务（pick → ios，ConfigTests 两条 → macos），逐方法证据可回查
  //（记录 identifier 保留原始实参形态，resolved 为斜杠规范形态，真实协议字段）
  const report = JSON.parse(fs.readFileSync(f_resultPathOf(batch[0].argv), 'utf8'));
  const byId = new Map(report.cases.map((r) => [r.identifier, r]));
  assert.equal(byId.get(f_ARG_PICK).task, 'ios', `iOS 目标方法的记录应绑定 ios 任务：${JSON.stringify(report)}`);
  assert.equal(byId.get(`${f_TARGET_A}.${f_SUITE_A}/first`).task, 'macos', `ConfigTests 方法记录应绑定 macos 任务：${JSON.stringify(report)}`);
  assert.ok([...byId.values()].every((r) => r.status === 'passed'), `三条登记方法都应有通过证据：${JSON.stringify(report)}`);
  // 预期 3：合回放行
  assert.equal(merge.merged, 1, `跨目标批量调用结果齐全时应放行合回，实际 ${JSON.stringify(merge.results)}`);
});

// ---------- SC-03：记录缺失只对缺失方法报告无执行证据并阻断 ----------

/**
 * 场景：SC-03 批量调用的结构化结果只含三条登记方法中两条的通过记录（third 缺失），终端输出只有任务
 * 日志——只对缺失的 third 报告无执行证据并阻断合回，不因 first / second 通过而放行，通过方法的证据
 * 保留在结果文件中。
 * 输入：【文件】f_MANIFEST_ONE 清单 + 三条登记方法；【命令】批量槽写两条通过记录、回任务日志、退出码 0；
 * 逐方法槽回 ✔ 记录（修复前逐方法路径下三条全通过）；loop 上报后 mergeback。
 * 预期：SC-03 部分缺失阻断（下列各项逐条成立）。
 * 预期 1：存在批量调用且携带全部三条标识（修复前从不发起批量调用 → 断言红灯）；预期 2：合回被拦截
 * （merged 0——修复前逐方法三条全通过放行 → 断言红灯）；预期 3：失败结论点名缺失标识 third 且注明
 * 未执行 / 零匹配类词形，不点名通过方法缺证据；预期 4：结果文件保留两条通过记录。
 * 单号：REQ-20261224-005（SPEC-02）。
 */
test('SC-03 结构化结果缺记录只对缺失方法报告并阻断合回', async function testBatchCloseoutBlocksWhenMethodMissingFromResult(t) {
  // 输入：批量槽写两条通过记录（third 缺失）并回任务日志、退出码 0；逐方法槽回 ✔（修复前形态）
  const missing = `${f_TARGET_A}.${f_SUITE_A}/third`;
  const world = f_loopWorld(t, {
    packageSwift: f_MANIFEST_ONE,
    seedFiles: [[f_FILE_A, f_swiftSample(f_SUITE_A, ['first', 'second', 'third'])]],
    slots: {
      batch: ({ filters, resultPath }) => {
        fs.mkdirSync(path.dirname(resultPath), { recursive: true });
        fs.writeFileSync(resultPath, JSON.stringify(f_realReport(filters.filter((id) => id !== missing))), 'utf8');
        return { status: 0, stdout: f_realDigest(filters.filter((id) => id !== missing)), stderr: '' };
      },
    },
  });
  const docs = f_itemDocs(['first', 'second', 'third'].map((m) => f_ref(f_FILE_A, m)));
  const { claim } = await f_reportCycle(world.agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(world.agent);
  // 预期 1：存在携带全部三条标识的批量调用（修复前从不发起批量调用 → 断言红灯）
  const batch = f_batchCalls(world.swiftCalls);
  assert.ok(batch.length >= 1, `应先发起批量调用再核对结构化结果，实际账本 ${JSON.stringify(world.swiftCalls)}`);
  assert.deepEqual(f_sorted(f_filterArgsOf(batch[0].argv)), f_sorted(f_ARGS_A), `批量调用应携带全部登记标识实参：${JSON.stringify(batch[0].argv)}`);
  // 预期 2：third 记录缺失时合回被拦截（修复前逐方法三条全通过放行 merged 1 → 断言红灯）
  assert.equal(merge.merged, 0, `登记方法缺执行证据时应阻断合回，实际 ${JSON.stringify(merge.results)}`);
  // 预期 3：失败结论只对缺失方法报告无执行证据（点名缺失方法 third——标识点号 / 斜杠形态任一均可
  // 定位，注明未执行 / 零匹配类词形）
  const reason = JSON.stringify(merge.results);
  assert.match(reason, /third/, `失败结论应点名缺失方法 third：${reason}`);
  assert.match(reason, /未执行|零匹配/, `失败结论应注明无执行证据类别：${reason}`);
  // 预期 4：通过方法的证据保留在结果文件中（两条通过记录，identifier 原始形态标识）
  const report = JSON.parse(fs.readFileSync(f_resultPathOf(batch[0].argv), 'utf8'));
  assert.deepEqual(f_sorted(report.cases.map((r) => r.identifier)), f_sorted([`${f_TARGET_A}.${f_SUITE_A}/first`, `${f_TARGET_A}.${f_SUITE_A}/second`]), `通过方法的证据应保留：${JSON.stringify(report)}`);
});

// ---------- SC-04：结果文件缺失无可信证据阻断，不回退逐方法 ----------

/**
 * 场景：SC-04 批量调用退出码 0、任务日志正常，但未写出结构化结果文件（--filter-result-json 指向的
 * 文件不存在）——登记方法无可信通过证据，整体阻断合回；缺失不是旧版本能力不足（无能力缺失形态输出），
 * 不得回退逐方法路径。
 * 输入：【文件】f_MANIFEST_ONE 清单 + 三条登记方法；【命令】批量槽只回任务日志与退出码 0（不写文件）；
 * 逐方法槽回 ✔ 记录（修复前逐方法路径下三条全通过）；loop 上报后 mergeback。
 * 预期：SC-04 无可信证据阻断且不回退（下列各项逐条成立）。
 * 预期 1：存在批量调用且带结果文件实参（修复前从不发起 → 断言红灯）；预期 2：合回被拦截（merged 0
 * ——修复前逐方法全通过放行 → 断言红灯）；预期 3：失败结论注明结构化结果缺失与未执行 / 零匹配类词形；
 * 预期 4：全程无逐方法回退调用（所有带 --filter 的调用都是批量形态）。
 * 单号：REQ-20261224-005（SPEC-02 / SPEC-03）。
 */
test('SC-04 结果文件缺失无可信证据阻断且不回退逐方法', async function testBatchCloseoutBlocksWhenResultFileMissing(t) {
  // 输入：批量槽回退出码 0 但不写结果文件；逐方法槽回 ✔（修复前形态，便于对照「修复前放行」）
  const world = f_loopWorld(t, {
    packageSwift: f_MANIFEST_ONE,
    seedFiles: [[f_FILE_A, f_swiftSample(f_SUITE_A, ['first', 'second', 'third'])]],
    slots: {
      batch: () => ({ status: 0, stdout: '生成索引任务 macos…\n运行测试任务 macos…\n', stderr: '' }),
    },
  });
  const docs = f_itemDocs(['first', 'second', 'third'].map((m) => f_ref(f_FILE_A, m)));
  const { claim } = await f_reportCycle(world.agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(world.agent);
  // 预期 1：存在批量调用（修复前从不发起批量调用 → 断言红灯）
  const batch = f_batchCalls(world.swiftCalls);
  assert.ok(batch.length >= 1, `应发起批量调用并核对结果文件，实际账本 ${JSON.stringify(world.swiftCalls)}`);
  assert.deepEqual(f_sorted(f_filterArgsOf(batch[0].argv)), f_sorted(f_ARGS_A), `批量调用应携带全部登记标识实参：${JSON.stringify(batch[0].argv)}`);
  // 预期 2：结果文件缺失时合回被拦截（修复前逐方法全通过放行 merged 1 → 断言红灯）
  assert.equal(merge.merged, 0, `无可信结构化证据时应阻断合回，实际 ${JSON.stringify(merge.results)}`);
  // 预期 3：失败结论注明结构化结果缺失并与执行失败分类留痕（未执行 / 零匹配类词形）
  const reason = JSON.stringify(merge.results);
  assert.match(reason, /结构化结果|结果文件/, `失败结论应注明结构化结果缺失：${reason}`);
  assert.match(reason, /未执行|零匹配/, `失败结论应注明无执行证据类别：${reason}`);
  // 预期 4：全程无逐方法回退调用（所有带 --filter 的调用都是批量形态；修复前全为逐方法 → 断言红灯）
  assert.equal(f_perMethodCalls(world.swiftCalls).length, 0, `结果文件缺失不得回退逐方法路径，实际 ${JSON.stringify(world.swiftCalls)}`);
});

// ---------- SC-05：旧插件明确拒绝批量参数 → 回退逐方法路径并留痕 ----------

/**
 * 场景：SC-05 旧版插件明确拒绝批量筛选参数（Unknown option --result-json，可确认为旧版本能力
 * 不足）——先发起批量调用被拒，回退既有逐方法路径（每方法一条范围命令、按输出核对），合回放行；被拒
 * 调用原文随命令账本留痕。
 * 输入：【文件】f_MANIFEST_ONE 清单 + 三条登记方法；【命令】批量槽回参数拒绝（退出码 1）、逐方法槽回
 * ✔ 记录；loop 上报后 mergeback。
 * 预期：SC-05 回退与留痕（下列各项逐条成立）。
 * 预期 1：两阶段各先发起一次批量调用再回退（修复前从不发起批量调用 → 断言红灯）；预期 2：回退对三条
 * 登记方法逐方法执行、标识齐备且合回放行（merged 1）；预期 3：账本留有被拒批量调用条目（退出码 1、
 * stderr 含 Unknown option，原文留痕）。
 * 单号：REQ-20261224-005（SPEC-03）。
 */
test('SC-05 旧插件拒绝批量参数回退逐方法路径并留痕', async function testBatchCloseoutFallsBackPerMethodOnPluginRejection(t) {
  // 输入：批量槽回「Unknown option --filter-result-json」参数拒绝；逐方法槽回 ✔ 记录
  const world = f_loopWorld(t, {
    packageSwift: f_MANIFEST_ONE,
    seedFiles: [[f_FILE_A, f_swiftSample(f_SUITE_A, ['first', 'second', 'third'])]],
    slots: {
      batch: { status: 1, stdout: '', stderr: 'error: Unknown option --result-json（样例旧版插件不支持结果文件参数）\n' },
    },
  });
  const docs = f_itemDocs(['first', 'second', 'third'].map((m) => f_ref(f_FILE_A, m)));
  const { claim } = await f_reportCycle(world.agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(world.agent);
  // 预期 1：两阶段各先发起一次批量调用（修复前从不发起 → 断言红灯），被拒后回退
  const batch = f_batchCalls(world.swiftCalls);
  assert.equal(batch.length, 2, `应先尝试批量调用再回退（两阶段各一次），实际账本 ${JSON.stringify(world.swiftCalls)}`);
  // 预期 2：回退按既有逐方法路径执行，三条登记方法标识齐备且合回放行
  const perMethod = f_perMethodCalls(world.swiftCalls);
  assert.equal(perMethod.length, 6, `回退应逐方法执行（两阶段各三条），实际账本 ${JSON.stringify(world.swiftCalls)}`);
  for (const arg of f_ARGS_A) {
    assert.ok(perMethod.filter((c) => f_filterArgsOf(c.argv)[0] === arg).length >= 2, `登记方法 ${arg} 应在两阶段回退中各执行一次：${JSON.stringify(world.swiftCalls)}`);
  }
  assert.equal(merge.merged, 1, `回退路径全部通过时应放行合回，实际 ${JSON.stringify(merge.results)}`);
  // 预期 3：被拒调用原文随命令账本留痕（退出码 1、stderr 含 Unknown option）
  const entries = f_ledgerEntriesOf(world.board, f_ID).filter((e) => e.args.includes('--result-json'));
  assert.ok(entries.length >= 2, `被拒的批量调用应随命令账本留痕：${JSON.stringify(entries)}`);
  assert.ok(entries.every((e) => e.exitCode === 1 && String(e.stderr).includes('Unknown option')), `留痕应保留被拒原文（退出码与 stderr）：${JSON.stringify(entries)}`);
});

// ---------- SC-06：真实断言失败保留失败并阻断，不解释成版本不兼容自动重跑 ----------

/**
 * 场景：SC-06 批量调用返回真实断言失败（third 的结构化记录为失败、终端有 ✘ 记录、退出码 1）——合回
 * 被拦截且结论分类「断言失败」点名 third；失败不得解释成版本不兼容、不得自动回退逐方法重跑（全程无
 * 逐方法调用）。
 * 输入：【文件】f_MANIFEST_ONE 清单 + 三条登记方法；【命令】批量槽写两条通过 + 一条失败记录、回 ✘ 输出
 * 与退出码 1（输出不含能力缺失词形）；逐方法槽回 ✔ 记录（修复前逐方法路径下三条全通过）；loop 上报后
 * mergeback。
 * 预期：SC-06 真实失败保留（下列各项逐条成立）。
 * 预期 1：存在批量调用（修复前从不发起 → 断言红灯）；预期 2：合回被拦截（merged 0——修复前逐方法全
 * 通过放行 → 断言红灯）；预期 3：失败结论分类断言失败并点名 third；预期 4：无逐方法回退重跑调用；
 * 预期 5：结果文件保留两条通过记录与一条失败记录。
 * 单号：REQ-20261224-005（SPEC-02 / SPEC-03）。
 */
test('SC-06 批量下真实断言失败保留失败且不自动重跑', async function testBatchCloseoutKeepsRealFailureWithoutCompatRerun(t) {
  // 输入：批量槽写 third 失败记录并回 ✘ 输出、退出码 1；逐方法槽回 ✔（修复前形态）
  const failed = `${f_TARGET_A}.${f_SUITE_A}/third`;
  const world = f_loopWorld(t, {
    packageSwift: f_MANIFEST_ONE,
    seedFiles: [[f_FILE_A, f_swiftSample(f_SUITE_A, ['first', 'second', 'third'])]],
    slots: {
      batch: ({ filters, resultPath }) => {
        fs.mkdirSync(path.dirname(resultPath), { recursive: true });
        fs.writeFileSync(resultPath, JSON.stringify(f_realReport(filters, {
          outcome: 'assertion-failure',
          caseOverrides: {
            [failed]: { status: 'failed', failure: { kind: 'assertion', message: 'ATB-SAMPLE-ASSERT-FAIL', location: `${f_FILE_A}:9` } },
          },
        })), 'utf8');
        return { status: 1, stdout: `✘ Test ${failed} recorded an issue after 0.001 seconds\n✘ Test run with 3 tests failed after 0.001 seconds\n`, stderr: '' };
      },
    },
  });
  const docs = f_itemDocs(['first', 'second', 'third'].map((m) => f_ref(f_FILE_A, m)));
  const { claim } = await f_reportCycle(world.agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(world.agent);
  // 预期 1：存在批量调用（修复前从不发起批量调用 → 断言红灯）
  const batch = f_batchCalls(world.swiftCalls);
  assert.ok(batch.length >= 1, `应发起批量调用并按结构化结果核对，实际账本 ${JSON.stringify(world.swiftCalls)}`);
  // 预期 2：真实断言失败时合回被拦截（修复前逐方法全通过放行 merged 1 → 断言红灯）
  assert.equal(merge.merged, 0, `登记方法断言失败时应阻断合回，实际 ${JSON.stringify(merge.results)}`);
  // 预期 3：失败结论分类断言失败并点名 third（保留插件报告的实际失败；标识点号 / 斜杠形态任一可定位）
  const reason = JSON.stringify(merge.results);
  assert.match(reason, /断言失败/, `失败结论应分类断言失败：${reason}`);
  assert.match(reason, /third/, `断言失败结论应点名 third：${reason}`);
  // 预期 4：失败不得解释成版本不兼容、不自动回退逐方法重跑（修复前全为逐方法调用 → 断言红灯）
  assert.equal(f_perMethodCalls(world.swiftCalls).length, 0, `真实失败不得自动回退逐方法重跑，实际 ${JSON.stringify(world.swiftCalls)}`);
  // 预期 5：结果文件保留两条通过记录与一条失败记录（通过方法证据保留；identifier 原始形态、真实协议字段）
  const report = JSON.parse(fs.readFileSync(f_resultPathOf(batch[0].argv), 'utf8'));
  assert.equal(report.cases.length, 3, `结构化结果应逐方法记录三条，实际 ${JSON.stringify(report)}`);
  assert.ok(report.cases.filter((r) => r.identifier === failed).every((r) => r.status === 'failed'), `失败方法的记录应为失败（真实协议 status failed）：${JSON.stringify(report)}`);
  assert.ok(report.cases.filter((r) => r.identifier !== failed).every((r) => r.status === 'passed'), `通过方法的证据应保留：${JSON.stringify(report)}`);
});

// ---------- SC-07：litenvi-swift iOS 执行证据误判回归（显示名逐条行缺失凭结构化结果放行） ----------

/**
 * 场景：SC-07 litenvi-swift REQ-20261215-002 合回前复验实况回归——同一批量调用请求两条 iOS 登记方法
 * （登记标识为点号形态 `LiteUITests.LiteFolderPickerTests/方法`），插件从 .xcresult 取证：结果文件两
 * 条记录为斜杠规范形态、task 均为 ios、框架为 swift-testing，终端输出只有筛选结果行与「4 条测试通过」
 * 汇总、没有 `✔ Test "显示名" passed` 逐条行——修复前逐方法输出核对在此形态必然补记零匹配（实况两次
 * 命令均被误补零匹配），本单按结构化结果逐方法核对后应确认两条均执行并通过、零匹配记录数为 0。
 * 输入：【文件】litenvi-swift 清单形态（单一测试 target、path 为 Tests）+ Tests/LiteUITests/ 下
 * struct LiteFolderPickerTests 两条 @Test 方法并登记引用；【命令】批量槽写两条斜杠形态通过记录
 * （task ios、framework swift-testing）、回汇总输出与退出码 0；loop 上报后 mergeback。
 * 预期：SC-07 实况回归放行（下列各项逐条成立）。
 * 预期 1：两阶段各恰好一次批量调用，携带两条点号形态登记标识——修复前逐方法输出核对补零匹配、
 * 从不发起批量调用（断言红灯）；预期 2：结果文件两条记录与请求按点号 ↔ 斜杠等价映射一一对应、
 * task ios、framework swift-testing；预期 3：合回放行（merged 1）且账本无零匹配补记条目。
 * 单号：REQ-20261224-005（SPEC-02，实况锚见 test-cases.md「iOS 执行证据误判回归」）。
 */
test('SC-07 litenvi-swift iOS 实况凭结构化结果放行且零匹配为 0', async function testBatchCloseoutMapsRegisteredIdsToSlashFormRecords(t) {
  // 输入：litenvi-swift 清单形态 + 两条 iOS 登记方法；批量槽写斜杠形态通过记录并回汇总输出
  const f_IOS_MANIFEST = [
    '// swift-tools-version: 6.0',
    'import PackageDescription',
    'let package = Package(',
    '    name: "litenvi-swift",',
    '    dependencies: [',
    '        .package(path: "../atb-swift-lint")',
    '    ],',
    '    targets: [',
    `        .testTarget(name: "${f_IOS_TARGET}", dependencies: [], path: "Tests")`,
    '    ]',
    ')',
  ].join('\n');
  const iosFile = 'Tests/LiteUITests/LiteFolderPickerTests.swift';
  const world = f_loopWorld(t, {
    packageSwift: f_IOS_MANIFEST,
    seedFiles: [[iosFile, f_swiftSample(f_IOS_SUITE, f_IOS_METHODS)]],
    slots: {
      batch: ({ filters, resultPath }) => {
        fs.mkdirSync(path.dirname(resultPath), { recursive: true });
        fs.writeFileSync(resultPath, JSON.stringify(f_realReport(filters)), 'utf8');
        return { status: 0, stdout: `筛选 ${filters.map(f_slashOf).join('、')} → passed\n4 条测试通过\n`, stderr: '' };
      },
    },
  });
  const docs = f_itemDocs(f_IOS_METHODS.map((method) => f_ref(iosFile, method)));
  const { claim } = await f_reportCycle(world.agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(world.agent);
  // 预期 1：两阶段各恰好一次批量调用，携带两条点号形态登记标识（修复前逐方法输出核对误补零匹配 → 断言红灯）
  const batch = f_batchCalls(world.swiftCalls);
  assert.equal(batch.length, 2, `两阶段各应恰好一次批量调用，实际账本 ${JSON.stringify(world.swiftCalls)}`);
  for (const call of batch) {
    assert.deepEqual(f_sorted(f_filterArgsOf(call.argv)), f_sorted(f_IOS_ARGS), `批量调用应携带两条点号形态登记标识：${JSON.stringify(call.argv)}`);
  }
  // 预期 2：结果文件两条记录与请求一一对应（identifier 保原始实参形态、resolved 斜杠规范形态；真实协议字段）
  const report = JSON.parse(fs.readFileSync(f_resultPathOf(batch[0].argv), 'utf8'));
  assert.deepEqual(f_sorted(report.cases.map((r) => r.identifier)), f_sorted(f_IOS_ARGS), `结果记录应与登记标识一一对应（identifier 原始形态）：${JSON.stringify(report)}`);
  assert.ok(report.cases.every((r) => r.task === 'ios' && r.framework === 'swift-testing' && r.status === 'passed'), `两条登记方法都应有 iOS 通过证据：${JSON.stringify(report)}`);
  // 预期 3：合回放行且账本无零匹配补记条目（修复前实况两次命令各被误补一次零匹配 → 断言红灯）
  assert.equal(merge.merged, 1, `结构化结果齐全时应放行合回，实际 ${JSON.stringify(merge.results)}`);
  const zeroMatch = f_ledgerEntriesOf(world.board, f_ID).filter((e) => e.args.includes('--result-json') && (e.exitCode !== 0 || String(e.stderr).includes('零匹配')));
  assert.equal(zeroMatch.length, 0, `结构化结果齐全时不得补记零匹配条目，实际 ${JSON.stringify(zeroMatch)}`);
});
