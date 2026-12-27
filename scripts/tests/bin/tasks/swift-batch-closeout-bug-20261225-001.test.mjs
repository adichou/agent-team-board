// BUG-20261225-001 合回复验批量筛选调用的结果参数与文件格式对齐 atb-lintest 真实契约：本文件 6 个
// 红灯用例（SC-01 ～ SC-06），全部经模拟 Agent 驱动真实 atb.mjs（loop next/claim/report/receipt/
// mergeback，合回前验证与合回后复验两阶段各执行一轮）。覆盖面：批量调用结果文件实参为插件真实支持的
// --result-json、全程无 --filter-result-json（SC-01，EXPECT-01）；按真实协议结构化结果（对象
// atb-lintest-filter-result/1）逐方法核对、终端无逐条通过行凭结构化结果放行（SC-02，EXPECT-02）；
// failed 记录阻断并分类断言失败点名（SC-03，EXPECT-03）；not-found 记录只对涉事方法报告无执行证据
// 并阻断（SC-04，EXPECT-04）；非真实协议形态（数组）的结果文件判损坏阻断不回退（SC-05，EXPECT-05）；
// 旧插件拒绝 --result-json 回退逐方法并留痕（SC-06，EXPECT-06）。
// 业务真实执行：看板数据与项目文件落 lite 内存卷，Git 用真 Git（lite-cmd-git）；swift 在外部命令边界
// 承接——夹具按真实插件契约装配：只认 --result-json 并写对象形态结果文件（上游 FilterResultReport.
// Document：identifier 保原始实参形态、resolved 为斜杠规范形态、status 为 passed/failed/skipped/
// not-executed/not-found），对未知参数 --filter-result-json 按插件共享入口真实形态报配置错误（BUG
// 现场形态：批量调用被拒、看板回退逐方法），逐方法调用按 --filter 实参回 ✔ 记录；命令账本（argv、
// cwd）作参数形态与留痕观测面，结果文件内容作逐方法证据观测面。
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
// 假世界条目编号（内存世界夹具，非看板真实条目；兄弟文件 swift-suite-filter 用 901、lintest-range 用
// 902、swift-batch-closeout 用 905）。
const f_ID = 'REQ-20261221-906';
const f_TARGET = 'ConfigTests';
const f_SUITE = 'ConfigTests';
const f_FILE = 'Tests/ConfigTests/ConfigTests.swift';
// 登记标识（点号形态「目标.类型链/方法」，i_swiftFilterArg 口径）。
const f_ARGS = ['first', 'second', 'third'].map((method) => `${f_TARGET}.${f_SUITE}/${method}`);
// 结果记录 resolved 的斜杠规范形态（首个点号 ↔ 斜杠，真实插件 FilterIdentifierParts.normalized）。
const f_slashOf = (arg) => {
  const at = arg.indexOf('.');
  return at < 0 ? arg : `${arg.slice(0, at)}/${arg.slice(at + 1)}`;
};

// 已接入判定的实参形态：Package.swift 声明 atb-swift-lint 本地目录依赖（atb-lintest 命令插件随之
// 可用，REQ-20261222-003 SPEC-01 口径）；单一测试目标。
const f_MANIFEST = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(path: "../atb-swift-lint")',
  '    ],',
  '    targets: [',
  `        .testTarget(name: "${f_TARGET}", dependencies: [], path: "Tests/${f_TARGET}")`,
  '    ]',
  ')',
].join('\n');

// 登记样例：struct 内 @Test 用例（链推导与引用定位的既有口径，四要素注释齐全）。
const f_swiftSample = (suite, methods) => [
  'import Testing',
  '',
  `struct ${suite} {`,
  ...methods.flatMap((method) => [
    '    /// 场景：BUG-20261225-001 样例 Swift 用例，供引用定位。',
    '    /// 输入：必然失败的断言（红灯输入，样例内容不真实执行，swift 命令经边界承接）。',
    '    /// 预期：核验按真实契约批量筛选装配执行并按结构化结果确认记录。',
    '    /// 单号：BUG-20261225-001。',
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
  const specText = '已接入 atb-lintest 的项目合回验证把同项目、同受检提交的登记 Swift 方法合并为一次批量筛选调用，结果文件参数与结构化结果消费按插件真实契约执行并逐条核对每条登记方法的执行证据。';
  return {
    readme: [
      `# ${f_ID} 合回复验批量筛选调用（真实契约）`, '', '## 背景', 'Swift 条目登记 Swift 用例引用。', '',
      '## 痛点', '合回验证批量调用的参数与结果格式须与插件真实契约一致。', '', '## 规格', '', `- **SPEC-01 ${specText}**`, '',
    ].join('\n'),
    cases: [
      '# 测试用例', '', '## 具体用例', '', `### SPEC-01 ${specText}`, '',
      '##### SC-01 批量调用与结构化结果核对按真实契约执行', '', refs.join('\n'), '',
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
    task: 'macos',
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
    tasks: [{ task: 'macos', engine: 'swiftpm', destination: '' }],
    counts,
    cases,
  };
};

// 真实插件终端摘要（digestLines 形态）：只有筛选用例定性与逐用例行，无 ✔/✘ 逐条通过行——插件从
// .xcresult 取证、终端可无逐条通过行的现场形态。
const f_realDigest = (filters, outcome = 'passed') => [
  `筛选用例定性：${outcome}`,
  ...filters.map((id) => `筛选用例 ${id} → ${f_slashOf(id)}：passed（任务 macos，引擎 swiftpm，框架 swift-testing）`),
].join('\n') + '\n';

// swift 命令边界：每次调用记入账本（argv、cwd）。批量调用（带 --result-json）走 batch 槽——缺省按
// 请求标识写对象形态结构化结果文件并回终端摘要输出；带旧参数名 --filter-result-json 的调用按真实插件
// 共享入口形态拒绝（未知参数配置错误，BUG-20261225-001 现场）；逐方法调用走 range 槽（按 --filter
// 实参回 ✔ 记录）；全量验证走 lintest / fulltest 槽。装配 i_runSync 与 i_run 两种形态（同步 / 异步
// 两条执行面都要拿到响应）。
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

// 私有：装配独立 SwiftPM 项目并返回 Agent、命令账本与板根。seedFiles 提交进 Git 的文件清单；slots
// 覆盖 swift 槽位（batch / range / lintest / fulltest，槽位可为函数）。
function f_loopWorld(t, { seedFiles, slots = {} }) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-swift-batch-real-')));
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
  fs.writeFileSync(`${f_ROOT}/Package.swift`, f_MANIFEST);
  for (const [rel, content] of seedFiles) {
    fs.mkdirSync(path.join(f_ROOT, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(f_ROOT, rel), content);
  }
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'requirement', status: 'planned', title: '合回复验批量筛选调用（真实契约）', createdAt: '2026-12-25T00:00:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${f_ID}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_ID} 合回复验批量筛选调用（真实契约）\n`);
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

// ---------- SC-01：批量调用结果文件实参为 --result-json，全程无 --filter-result-json ----------

/**
 * 场景：SC-01 同一测试目标下三条登记方法（first / second / third）在合回前验证与合回后复验各合并为
 * 一次插件批量调用，结果文件实参为插件真实支持的 --result-json（BUG-20261225-001：原参数名
 * --filter-result-json 并非插件支持参数，发出即被插件按配置错误拒绝、回退逐方法）；全程无任何调用
 * 携带 --filter-result-json。
 * 输入：【文件】单一测试目标清单 + struct ConfigTests 三条 @Test 方法并登记引用；【命令】批量槽
 * （--result-json）缺省写全通过结果文件、逐方法槽回 ✔ 记录；loop 上报后 mergeback。
 * 预期：SC-01 真实参数形态批量调用（下列各项逐条成立）。
 * 预期 1：两阶段各恰好一次带 --result-json 的批量调用，携带全部三条登记标识的 --filter 实参（修复前
 * 发出的批量调用带 --filter-result-json、被夹具按插件真实形态拒绝 → 断言红灯）；预期 2：结果文件实参
 * 路径在该次验证的运行记录目录内；预期 3：全程无调用携带 --filter-result-json（修复前每阶段一次
 * → 断言红灯）。
 * 单号：BUG-20261225-001（EXPECT-01）。
 */
test('SC-01 批量调用带插件真实的 --result-json 实参且无旧参数名', async function testBatchCallCarriesPluginResultJsonArgument(t) {
  // 输入：单一测试目标三条登记方法；批量槽缺省写全通过结果文件并回终端摘要输出
  const world = f_loopWorld(t, {
    seedFiles: [[f_FILE, f_swiftSample(f_SUITE, ['first', 'second', 'third'])]],
  });
  const docs = f_itemDocs(f_ARGS.map((arg) => {
    const method = arg.split('/').pop();
    return f_ref(f_FILE, method);
  }));
  const { claim } = await f_reportCycle(world.agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(world.agent);
  // 预期 1：两阶段各恰好一次带 --result-json 的批量调用（修复前批量调用带旧参数名、被插件拒绝 → 断言红灯）
  const batch = f_batchCalls(world.swiftCalls);
  assert.equal(batch.length, 2, `两阶段各应恰好一次带 --result-json 的批量调用，实际账本 ${JSON.stringify(world.swiftCalls)}`);
  for (const call of batch) {
    assert.deepEqual(call.argv.slice(0, 3), ['package', '--disable-sandbox', 'atb-lintest'], `批量调用应为插件入口形态：${JSON.stringify(call.argv)}`);
    assert.deepEqual(f_sorted(f_filterArgsOf(call.argv)), f_sorted(f_ARGS), `批量调用应携带全部登记标识实参且不合并：${JSON.stringify(call.argv)}`);
    // 预期 2：结果文件实参路径在该次验证的运行记录目录内
    const resultPath = f_resultPathOf(call.argv);
    assert.ok(resultPath.includes(path.join('runtime', 'commits', 'verification')), `结果文件应保存在该次验证的运行记录目录内：${JSON.stringify(call.argv)}`);
  }
  // 预期 3：全程无调用携带 --filter-result-json（修复前两阶段各一次被拒调用 → 断言红灯）
  const stale = world.swiftCalls.filter((c) => c.argv.includes('--filter-result-json'));
  assert.equal(stale.length, 0, `不得再发出插件不认识的 --filter-result-json 参数，实际 ${JSON.stringify(stale.map((c) => c.argv))}`);
  assert.equal(merge.merged, 1, `真实契约批量调用结果齐全时应放行合回，实际 ${JSON.stringify(merge.results)}`);
});

// ---------- SC-02：真实协议结构化结果逐方法核对、终端只有摘要行仍放行 ----------

/**
 * 场景：SC-02 批量调用按真实协议写出对象形态结构化结果文件（schema atb-lintest-filter-result/1，
 * cases 记录 identifier 保原始实参形态、resolved 为斜杠规范形态、status passed），终端只有「筛选用例
 * 定性」摘要行、没有逐条 ✔ 通过行（插件从 .xcresult 取证的现场形态）——看板按真实协议逐方法核对后
 * 放行合回，不补记零匹配。
 * 输入：【文件】单一测试目标清单 + 三条登记方法；【命令】批量槽缺省写真实协议结果文件并回摘要输出、
 * 退出码 0；loop 上报后 mergeback。
 * 预期：SC-02 真实协议结构化证据放行（下列各项逐条成立）。
 * 预期 1：存在带 --result-json 的批量调用（修复前批量被拒、从不按真实协议发起 → 断言红灯）；预期 2：
 * 结果文件为对象协议：schema、cases 三条与请求一一对应（identifier 原始形态）、status 全 passed；
 * 预期 3：合回放行（merged 1——修复前看板按数组契约解析对象必然判损坏阻断，或回退逐方法 → 断言红灯）；
 * 预期 4：账本无零匹配补记条目。
 * 单号：BUG-20261225-001（EXPECT-02）。
 */
test('SC-02 真实协议结构化结果逐方法核对后放行且无零匹配补记', async function testStructuredReportOfRealContractPassesMergeback(t) {
  // 输入：批量槽缺省写真实协议结果文件并回摘要输出（无逐条 ✔ 通过行的现场形态）
  const world = f_loopWorld(t, {
    seedFiles: [[f_FILE, f_swiftSample(f_SUITE, ['first', 'second', 'third'])]],
  });
  const docs = f_itemDocs(f_ARGS.map((arg) => {
    const method = arg.split('/').pop();
    return f_ref(f_FILE, method);
  }));
  const { claim } = await f_reportCycle(world.agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(world.agent);
  // 预期 1：存在带 --result-json 的批量调用（修复前批量被拒 → 断言红灯）
  const batch = f_batchCalls(world.swiftCalls);
  assert.ok(batch.length >= 2, `应按真实契约发起批量调用（两阶段），实际账本 ${JSON.stringify(world.swiftCalls)}`);
  // 预期 2：结果文件为对象协议，cases 三条与请求一一对应（identifier 原始形态）、status 全 passed
  const report = JSON.parse(fs.readFileSync(f_resultPathOf(batch[0].argv), 'utf8'));
  assert.equal(report.schema, 'atb-lintest-filter-result/1', `结果文件应为真实协议对象（schema atb-lintest-filter-result/1），实际 ${JSON.stringify(report)}`);
  assert.deepEqual(f_sorted(report.cases.map((r) => r.identifier)), f_sorted(f_ARGS), `结果记录应与请求标识一一对应（identifier 原始形态）：${JSON.stringify(report)}`);
  assert.ok(report.cases.every((r) => r.status === 'passed'), `三条登记方法都应有通过证据：${JSON.stringify(report)}`);
  // 预期 3：终端只有摘要行仍凭结构化结果放行合回（修复前按数组契约解析失败阻断 → 断言红灯）
  assert.equal(merge.merged, 1, `真实协议结构化结果齐全时应放行合回，实际 ${JSON.stringify(merge.results)}`);
  // 预期 4：账本无零匹配补记条目（凭结构化结果确认执行，不按输出补零匹配）
  const zeroMatch = f_ledgerEntriesOf(world.board, f_ID).filter((e) => e.args.includes('--result-json') && (e.exitCode !== 0 || String(e.stderr).includes('零匹配')));
  assert.equal(zeroMatch.length, 0, `结构化结果齐全时不得补记零匹配条目，实际 ${JSON.stringify(zeroMatch)}`);
});

// ---------- SC-03：failed 记录阻断合回并分类断言失败点名 ----------

/**
 * 场景：SC-03 批量调用的真实协议结果中 third 的记录 status 为 failed（failure 明细为断言失败）、终端
 * 有 ✘ 记录与「筛选用例定性：assertion-failure」、退出码 1——合回被拦截，失败结论分类「断言失败」
 * 点名 third，通过方法证据保留；失败不解释成版本不兼容、不自动回退逐方法重跑。
 * 输入：【文件】单一测试目标清单 + 三条登记方法；【命令】批量槽写真实协议结果（third failed）、回 ✘
 * 输出与退出码 1；逐方法槽回 ✔ 记录（修复前逐方法路径下三条全通过）；loop 上报后 mergeback。
 * 预期：SC-03 失败记录阻断（下列各项逐条成立）。
 * 预期 1：存在按真实契约发起的批量调用（修复前批量被拒回退 → 断言红灯）；预期 2：合回被拦截
 * （merged 0——修复前逐方法三条全通过放行 → 断言红灯）；预期 3：失败结论分类「断言失败」并点名
 * third；预期 4：全程无逐方法回退调用；预期 5：结果文件保留两条通过记录与一条失败记录。
 * 单号：BUG-20261225-001（EXPECT-03）。
 */
test('SC-03 真实协议 failed 记录阻断合回并分类断言失败', async function testFailedCaseRecordBlocksMergebackWithPerMethodVerdict(t) {
  // 输入：批量槽写 third 失败记录（真实协议）并回 ✘ 输出、退出码 1；逐方法槽回 ✔（修复前形态）
  const failed = `${f_TARGET}.${f_SUITE}/third`;
  const world = f_loopWorld(t, {
    seedFiles: [[f_FILE, f_swiftSample(f_SUITE, ['first', 'second', 'third'])]],
    slots: {
      batch: ({ filters, resultPath }) => {
        fs.mkdirSync(path.dirname(resultPath), { recursive: true });
        fs.writeFileSync(resultPath, JSON.stringify(f_realReport(filters, {
          outcome: 'assertion-failure',
          caseOverrides: {
            [failed]: { status: 'failed', failure: { kind: 'assertion', message: 'ATB-SAMPLE-ASSERT-FAIL', location: `${f_FILE}:9` } },
          },
        })), 'utf8');
        return { status: 1, stdout: `✘ Test ${failed} recorded an issue after 0.001 seconds\n${f_realDigest(filters, 'assertion-failure')}`, stderr: '' };
      },
    },
  });
  const docs = f_itemDocs(f_ARGS.map((arg) => {
    const method = arg.split('/').pop();
    return f_ref(f_FILE, method);
  }));
  const { claim } = await f_reportCycle(world.agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(world.agent);
  // 预期 1：存在按真实契约发起的批量调用（修复前批量被拒 → 断言红灯）
  const batch = f_batchCalls(world.swiftCalls);
  assert.ok(batch.length >= 1, `应按真实契约发起批量调用并按结构化结果核对，实际账本 ${JSON.stringify(world.swiftCalls)}`);
  // 预期 2：failed 记录时合回被拦截（修复前逐方法全通过放行 merged 1 → 断言红灯）
  assert.equal(merge.merged, 0, `登记方法断言失败时应阻断合回，实际 ${JSON.stringify(merge.results)}`);
  // 预期 3：失败结论分类断言失败并点名 third（保留插件报告的实际失败；点号 / 斜杠形态任一可定位）
  const reason = JSON.stringify(merge.results);
  assert.match(reason, /断言失败/, `失败结论应分类断言失败：${reason}`);
  assert.match(reason, /third/, `断言失败结论应点名 third：${reason}`);
  // 预期 4：失败不得解释成版本不兼容、不自动回退逐方法重跑（修复前全为逐方法调用 → 断言红灯）
  assert.equal(f_perMethodCalls(world.swiftCalls).length, 0, `真实失败不得自动回退逐方法重跑，实际 ${JSON.stringify(world.swiftCalls)}`);
  // 预期 5：结果文件保留两条通过记录与一条失败记录（identifier 原始形态、真实协议字段）
  const report = JSON.parse(fs.readFileSync(f_resultPathOf(batch[0].argv), 'utf8'));
  assert.ok(report.cases.filter((r) => r.identifier === failed).every((r) => r.status === 'failed'), `失败方法的记录应为失败：${JSON.stringify(report)}`);
  assert.ok(report.cases.filter((r) => r.identifier !== failed).every((r) => r.status === 'passed'), `通过方法的证据应保留：${JSON.stringify(report)}`);
});

// ---------- SC-04：not-found 记录只对涉事方法报告无执行证据并阻断 ----------

/**
 * 场景：SC-04 批量调用的真实协议结果中 third 的记录 status 为 not-found（requested 仍含 third，插件
 * 对匹配不到的请求标识如实记录），first / second 为 passed——只对 third 报告无执行证据并阻断合回，
 * 不因其他方法通过而放行；不回退逐方法路径。
 * 输入：【文件】单一测试目标清单 + 三条登记方法；【命令】批量槽写真实协议结果（third not-found、
 * outcome zero-match）、回摘要输出与退出码 0；逐方法槽回 ✔ 记录（修复前逐方法路径下三条全通过）；
 * loop 上报后 mergeback。
 * 预期：SC-04 未执行记录阻断（下列各项逐条成立）。
 * 预期 1：存在按真实契约发起的批量调用（修复前批量被拒回退 → 断言红灯）；预期 2：合回被拦截
 * （merged 0——修复前逐方法全通过放行 → 断言红灯）；预期 3：失败结论只点名 third 并注明未执行 /
 * 零匹配类词形，不点名通过方法缺证据；预期 4：全程无逐方法回退调用。
 * 单号：BUG-20261225-001（EXPECT-04）。
 */
test('SC-04 not-found 记录只对涉事方法报告并阻断不回退', async function testNotFoundCaseRecordBlocksMergebackWithoutFallback(t) {
  // 输入：批量槽写 third not-found 记录（真实协议）并回摘要输出、退出码 0；逐方法槽回 ✔（修复前形态）
  const missing = `${f_TARGET}.${f_SUITE}/third`;
  const world = f_loopWorld(t, {
    seedFiles: [[f_FILE, f_swiftSample(f_SUITE, ['first', 'second', 'third'])]],
    slots: {
      batch: ({ filters, resultPath }) => {
        fs.mkdirSync(path.dirname(resultPath), { recursive: true });
        fs.writeFileSync(resultPath, JSON.stringify(f_realReport(filters, {
          outcome: 'zero-match',
          caseOverrides: { [missing]: { status: 'not-found' } },
        })), 'utf8');
        return { status: 0, stdout: f_realDigest(filters.filter((id) => id !== missing), 'zero-match'), stderr: '' };
      },
    },
  });
  const docs = f_itemDocs(f_ARGS.map((arg) => {
    const method = arg.split('/').pop();
    return f_ref(f_FILE, method);
  }));
  const { claim } = await f_reportCycle(world.agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(world.agent);
  // 预期 1：存在按真实契约发起的批量调用（修复前批量被拒 → 断言红灯）
  const batch = f_batchCalls(world.swiftCalls);
  assert.ok(batch.length >= 1, `应按真实契约发起批量调用并核对结构化结果，实际账本 ${JSON.stringify(world.swiftCalls)}`);
  assert.deepEqual(f_sorted(f_filterArgsOf(batch[0].argv)), f_sorted(f_ARGS), `批量调用应携带全部登记标识实参：${JSON.stringify(batch[0].argv)}`);
  // 预期 2：third 为 not-found 时合回被拦截（修复前逐方法全通过放行 merged 1 → 断言红灯）
  assert.equal(merge.merged, 0, `登记方法无执行证据时应阻断合回，实际 ${JSON.stringify(merge.results)}`);
  // 预期 3：失败结论只点名 third 并注明未执行 / 零匹配类词形
  const reason = JSON.stringify(merge.results);
  assert.match(reason, /third/, `失败结论应点名未执行方法 third：${reason}`);
  assert.match(reason, /未执行|零匹配/, `失败结论应注明无执行证据类别：${reason}`);
  // 预期 4：全程无逐方法回退调用（修复前批量被拒后回退逐方法 → 断言红灯）
  assert.equal(f_perMethodCalls(world.swiftCalls).length, 0, `结构化结果可核时不得回退逐方法路径，实际 ${JSON.stringify(world.swiftCalls)}`);
});

// ---------- SC-05：非真实协议形态（数组）的结果文件判损坏阻断不回退 ----------

/**
 * 场景：SC-05 批量调用退出码 0、摘要输出正常，但结果文件内容不是真实协议对象而是旧夹具契约的数组
 * 形态（本 Bug 的「格式不符」现场反演：只改参数名不消费对象协议时读到的正是这种形态）——各登记方法
 * 无可信通过证据，合回被拦截并注明结构化结果损坏；损坏不是旧版本能力不足（无能力缺失形态输出），
 * 不得回退逐方法路径。
 * 输入：【文件】单一测试目标清单 + 三条登记方法；【命令】批量槽写数组形态文件、回摘要输出与退出码 0；
 * 逐方法槽回 ✔ 记录（修复前逐方法路径下三条全通过）；loop 上报后 mergeback。
 * 预期：SC-05 损坏形态阻断（下列各项逐条成立）。
 * 预期 1：存在按真实契约发起的批量调用（修复前批量被拒回退 → 断言红灯）；预期 2：合回被拦截
 * （merged 0——修复前逐方法全通过放行 → 断言红灯）；预期 3：失败结论注明结构化结果损坏 / 不可解析
 * 与未执行 / 零匹配类词形；预期 4：全程无逐方法回退调用。
 * 单号：BUG-20261225-001（EXPECT-05）。
 */
test('SC-05 数组形态结果文件判损坏阻断且不回退逐方法', async function testLegacyArrayShapedResultFileBlocksAsUnparsable(t) {
  // 输入：批量槽写数组形态文件（旧夹具契约形态，非真实协议对象）并回摘要输出、退出码 0
  const world = f_loopWorld(t, {
    seedFiles: [[f_FILE, f_swiftSample(f_SUITE, ['first', 'second', 'third'])]],
    slots: {
      batch: ({ filters, resultPath }) => {
        fs.mkdirSync(path.dirname(resultPath), { recursive: true });
        fs.writeFileSync(resultPath, JSON.stringify(filters.map((id) => ({ id: f_slashOf(id), executed: true, passed: true, task: 'macos' }))), 'utf8');
        return { status: 0, stdout: f_realDigest(filters), stderr: '' };
      },
    },
  });
  const docs = f_itemDocs(f_ARGS.map((arg) => {
    const method = arg.split('/').pop();
    return f_ref(f_FILE, method);
  }));
  const { claim } = await f_reportCycle(world.agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(world.agent);
  // 预期 1：存在按真实契约发起的批量调用（修复前批量被拒 → 断言红灯）
  const batch = f_batchCalls(world.swiftCalls);
  assert.ok(batch.length >= 1, `应按真实契约发起批量调用并核对结果文件，实际账本 ${JSON.stringify(world.swiftCalls)}`);
  // 预期 2：非真实协议形态的结果文件时合回被拦截（修复前逐方法全通过放行 merged 1 → 断言红灯）
  assert.equal(merge.merged, 0, `结果文件形态不符（无可信证据）时应阻断合回，实际 ${JSON.stringify(merge.results)}`);
  // 预期 3：失败结论注明结构化结果损坏 / 不可解析与未执行 / 零匹配类词形
  const reason = JSON.stringify(merge.results);
  assert.match(reason, /结构化结果|结果文件/, `失败结论应注明结构化结果不可用：${reason}`);
  assert.match(reason, /损坏|不可解析|与请求不符/, `失败结论应注明损坏类别：${reason}`);
  assert.match(reason, /未执行|零匹配/, `失败结论应注明无执行证据类别：${reason}`);
  // 预期 4：全程无逐方法回退调用（损坏不是能力缺失，不得回退；修复前全为逐方法 → 断言红灯）
  assert.equal(f_perMethodCalls(world.swiftCalls).length, 0, `结果文件损坏不得回退逐方法路径，实际 ${JSON.stringify(world.swiftCalls)}`);
});

// ---------- SC-06：旧插件拒绝 --result-json 回退逐方法、留痕并放行 ----------

/**
 * 场景：SC-06 旧版插件明确拒绝结果文件参数（Unknown option --result-json，可确认为旧版本能力不足）
 * ——先按真实契约发起批量调用被拒，回退既有逐方法路径（每方法一条范围命令、按输出核对），合回放行；
 * 被拒调用原文随命令账本留痕。
 * 输入：【文件】单一测试目标清单 + 三条登记方法；【命令】批量槽回参数拒绝（退出码 1）、逐方法槽回
 * ✔ 记录；loop 上报后 mergeback。
 * 预期：SC-06 回退与留痕（下列各项逐条成立）。
 * 预期 1：两阶段各先发起一次带 --result-json 的批量调用再回退（修复前批量带旧参数名、从不按真实契约
 * 发起 → 断言红灯）；预期 2：回退对三条登记方法逐方法执行、标识齐备且合回放行（merged 1）；预期 3：
 * 账本留有被拒批量调用条目（退出码 1、stderr 含 Unknown option、args 含 --result-json，原文留痕）。
 * 单号：BUG-20261225-001（EXPECT-06）。
 */
test('SC-06 旧插件拒绝 --result-json 回退逐方法路径并留痕', async function testOldPluginRejectionOfResultJsonFallsBackPerMethod(t) {
  // 输入：批量槽回「Unknown option --result-json」参数拒绝；逐方法槽回 ✔ 记录
  const world = f_loopWorld(t, {
    seedFiles: [[f_FILE, f_swiftSample(f_SUITE, ['first', 'second', 'third'])]],
    slots: {
      batch: { status: 1, stdout: '', stderr: 'error: Unknown option --result-json（样例旧版插件不支持结果文件参数）\n' },
    },
  });
  const docs = f_itemDocs(f_ARGS.map((arg) => {
    const method = arg.split('/').pop();
    return f_ref(f_FILE, method);
  }));
  const { claim } = await f_reportCycle(world.agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(world.agent);
  // 预期 1：两阶段各先发起一次带 --result-json 的批量调用（修复前从不按真实契约发起 → 断言红灯），被拒后回退
  const batch = f_batchCalls(world.swiftCalls);
  assert.equal(batch.length, 2, `应先按真实契约尝试批量调用再回退（两阶段各一次），实际账本 ${JSON.stringify(world.swiftCalls)}`);
  // 预期 2：回退按既有逐方法路径执行，三条登记方法标识齐备且合回放行
  const perMethod = f_perMethodCalls(world.swiftCalls);
  assert.equal(perMethod.length, 6, `回退应逐方法执行（两阶段各三条），实际账本 ${JSON.stringify(world.swiftCalls)}`);
  for (const arg of f_ARGS) {
    assert.ok(perMethod.filter((c) => f_filterArgsOf(c.argv)[0] === arg).length >= 2, `登记方法 ${arg} 应在两阶段回退中各执行一次：${JSON.stringify(world.swiftCalls)}`);
  }
  assert.equal(merge.merged, 1, `回退路径全部通过时应放行合回，实际 ${JSON.stringify(merge.results)}`);
  // 预期 3：被拒调用原文随命令账本留痕（退出码 1、stderr 含 Unknown option、args 含 --result-json）
  const entries = f_ledgerEntriesOf(world.board, f_ID).filter((e) => e.args.includes('--result-json'));
  assert.ok(entries.length >= 2, `被拒的批量调用应随命令账本留痕：${JSON.stringify(entries)}`);
  assert.ok(entries.every((e) => e.exitCode === 1 && String(e.stderr).includes('Unknown option')), `留痕应保留被拒原文（退出码与 stderr）：${JSON.stringify(entries)}`);
});
