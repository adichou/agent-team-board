// REQ-20261222-003 ATB 通过 atb-lintest 统一执行和核验 Swift 范围测试：本文件 7 个红灯用例
//（SC-01 / SC-02 / SC-06 ～ SC-10，SC-03 / SC-04 / SC-05 在 ui 分区两份文件），全部经模拟 Agent 驱动
// 真实 atb.mjs（refine next/done、loop next/claim/report/receipt/mergeback/fulltest --rerun）。
// 覆盖面：已接入判定扩展——Package.swift 声明 atb-swift-lint 依赖（litenvi-swift / cam-media-man 现场
// 形态，无 .plugin 挂载、无 litenvi-swift 依赖）即按已接入形态走插件范围入口（SC-01 分析红灯核验、
// SC-02 合回前验证与合回后复验、SC-06 全量失败显式复跑）；结构化结果逐条核验——正数轮次汇总不再
// 冒充单方法执行证据（SC-07）；五类结论分类——编译失败（SC-08）、断言失败（SC-09）在合回验证失败
// 原因中显式分类，插件能力缺失（SC-10）在红灯核验拒绝文案中分类且不静默回退主机 swift test。
// 业务真实执行：看板数据与项目文件落 lite 内存卷，Git 用真 Git（lite-cmd-git）；swift 在外部命令边界
// 承接——按场景装配输出与退出码，命令账本（argv、cwd）作路由与分类观测面。
// 真实形态依据（2026-12-22 只读核实）：litenvi-swift 与 cam-media-man 的 Package.swift 均为
// `.package(path: "../atb-swift-lint")`；atb-swift-lint 自身以 `.plugin` 声明 atb-lintest 命令插件；
// 已交付插件（dev b9b4f08）裸跑拒绝 --filter、范围入口为 `test <任务名> --only-testing <用例>`。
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
// 假世界条目编号（内存世界夹具，非看板真实条目；兄弟文件 swift-suite-filter 用 901）。
const f_ID = 'REQ-20261221-902';
const f_TARGET = 'DemoTests';
const f_TARGET_PATH = 'Tests/DemoTests';
const f_SUITE = 'DemoTests';
const f_METHOD = 'testExample';
const f_SWIFT_FILE = `${f_TARGET_PATH}/DemoTests.swift`;
// 已接入判定的实参形态：目标与类型点号连接、类型链与方法斜杠分隔（BUG-20261221-011 口径不变）。
const f_EXPECTED_ARG = `${f_TARGET}.${f_SUITE}/${f_METHOD}`;

// litenvi-swift / cam-media-man 现场形态：声明 atb-swift-lint 本地目录依赖（atb-lintest 命令插件随之
// 可用），无 .plugin 声明、无 litenvi-swift 依赖——现行 i_swiftModeOf 误判 V1 的真实清单形态（SPEC-01）。
const f_MANIFEST_LINTEST_DEP = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(path: "../atb-swift-lint")',
  '    ],',
  '    targets: [',
  `        .testTarget(name: "${f_TARGET}", dependencies: [], path: "${f_TARGET_PATH}")`,
  '    ]',
  ')',
].join('\n');

// 既有 V2 双要素形态（litenvi-swift 依赖 + .plugin atb-lintest 插件声明）：结构化结果与分类规格
//（SC-07 ～ SC-10）用它在现行已判定 V2 的形态上隔离观察，不与判定扩展（SPEC-01）混杂。
const f_MANIFEST_BOTH = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")',
  '    ],',
  '    targets: [',
  `        .testTarget(name: "${f_TARGET}", dependencies: [], path: "${f_TARGET_PATH}")`,
  '        ,.plugin(name: "ATBLintest", capability: .command(intent: .custom(verb: "atb-lintest", description: "运行测试和静态检查")))',
  '    ]',
  ')',
].join('\n');

// 登记样例：struct DemoTests 内 @Test 用例（链推导与引用定位的既有口径，四要素注释齐全）。
const f_swiftSample = (suite, methods) => [
  'import Testing',
  '',
  `struct ${suite} {`,
  ...methods.flatMap((method) => [
    '    /// 场景：REQ-20261222-003 样例 Swift 用例，供引用定位。',
    '    /// 输入：必然失败的断言（红灯输入，样例内容不真实执行，swift 命令经边界承接）。',
    '    /// 预期：核验按所用形态真实执行并确认记录。',
    '    /// 单号：REQ-20261222-003。',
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
  const specText = '已接入 atb-lintest 的项目 Swift 范围执行经插件入口逐方法执行，ATB 传登记用例标识并按结构化结果逐条核验每条登记用例的执行证据。';
  return {
    readme: [
      `# ${f_ID} atb-lintest 范围执行`, '', '## 背景', 'Swift 条目登记 Swift 用例引用。', '',
      '## 痛点', '已接入插件的项目被误判 V1。', '', '## 规格', '', `- **SPEC-01 ${specText}**`, '',
    ].join('\n'),
    cases: [
      '# 测试用例', '', '## 具体用例', '', `### SPEC-01 ${specText}`, '',
      '##### SC-01 登记的 Swift 用例经插件范围入口执行并逐条核验', '', refs.join('\n'), '',
    ].join('\n'),
  };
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

// swift 命令边界：每次调用记入账本（argv、cwd），响应由槽位提供（槽位可为函数，入参 argv）。装配
// i_runSync 与 i_run 两种形态（同步合回验证 / 异步红灯核验与手动执行两条执行面都要拿到响应）。
// REQ-20261224-005 起合回验证的 Swift 登记方法合并为一次批量调用（带多个 --filter 与结果文件实参；
// BUG-20261225-001 起按真实插件契约修订：结果文件实参为 --result-json、结果文件为对象协议
// atb-lintest-filter-result/1；原登记的 --filter-result-json 并非插件支持参数，真实插件对未知参数按
// 配置错误拒绝，夹具照实装配）：批量调用优先走 batch 槽；静态 range 槽原样回放（SC-07 ～ SC-09
// 的阻断场景夹具不写结果文件，按无可信证据 / 执行失败阻断）；函数型 range 槽是逐方法响应形态、不认作
// 批量槽，缺省按请求写全通过的结构化结果文件并回终端摘要输出（插件从 .xcresult 取证、终端可无逐条
// 通过行的现场形态）。
function f_installSwift(calls, slots) {
  const handle = (argv, ctx) => {
    calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
    if (argv.includes('--result-json')) {
      const filters = [];
      for (let i = 0; i < argv.length; i++) {
        if (argv[i] === '--filter' && i + 1 < argv.length) filters.push(String(argv[i + 1]));
      }
      const resultPath = String(argv[argv.indexOf('--result-json') + 1] ?? '');
      const batchSlot = slots.batch ?? (typeof slots.range === 'function' ? null : slots.range);
      if (batchSlot) return typeof batchSlot === 'function' ? batchSlot({ argv: [...argv], filters, resultPath }) : batchSlot;
      fs.mkdirSync(path.dirname(resultPath), { recursive: true });
      fs.writeFileSync(resultPath, JSON.stringify(f_realReport(filters)), 'utf8');
      return { status: 0, stdout: f_realDigest(filters), stderr: '' };
    }
    if (argv.includes('--filter-result-json')) {
      return { status: 1, stdout: '', stderr: 'error: 新版配置使用 lint [任务名]、test [任务名]、test [任务名] --only-testing <用例> 或 --filter <用例标识>。（outcome=config-error）\n' };
    }
    const filtered = argv.includes('--filter');
    const slot = filtered ? slots.range : argv[0] === 'package' ? slots.lintest : argv[0] === 'test' ? slots.fulltest : null;
    if (slot) return typeof slot === 'function' ? slot(argv) : slot;
    return { status: 1, stdout: '', stderr: '样例世界只装配了 swift 范围与全量槽位\n' };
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

// 分析核验要求的红灯响应：✘ 执行记录 + 退出码 1（f_checkSwiftRed 的有效红灯输入，两种形态同形）。
const f_redResponse = (methods) => ({
  status: 1,
  stdout: methods.map((m) => `✘ Test ${m} recorded an issue (0.001 seconds)`).join('\n') + '\n✘ Test run with 1 test failed\n',
  stderr: '',
});

// 合回验证的通过响应：✔ 执行记录含登记方法名 + 退出码 0（逐用例证据口径，不依赖轮次汇总放行）。
const f_passResponse = (methods) => ({
  status: 0,
  stdout: methods.map((m) => `✔ Test ${m} passed (0.001 seconds)`).join('\n') + '\n✔ Test run finished\n',
  stderr: '',
});

// 范围槽位按 --filter 实参回响应（实参内方法名查表），供多方法场景（SC-06 复跑）共用。
const f_rangeByArg = (respond) => (argv) => {
  const arg = String(argv[argv.indexOf('--filter') + 1] ?? '');
  const method = arg.split('/').pop().replace(/\(\)$/, '');
  return respond(method, arg);
};

// 观测面：从 swift 命令账本提取全部 --filter 实参（只做观测提取，断言留在用例内）。
function f_filterArgsOf(calls) {
  const args = [];
  for (const call of calls) {
    for (let i = 0; i < call.argv.length; i++) {
      if (call.argv[i] === '--filter' && i + 1 < call.argv.length) args.push(String(call.argv[i + 1]));
    }
  }
  return args;
}

// 观测面：已接入形态的插件范围调用（swift package --disable-sandbox atb-lintest --filter …）。
const f_pluginRangeCalls = (calls) => calls.filter((c) => c.argv[0] === 'package' && c.argv.includes('atb-lintest') && c.argv.includes('--filter'));

// ---------- 世界装配基础设施 ----------

// 私有：在真实盘预创建世界根（lite-fs 未装配时可直通），门面装配后读写全部落内存卷；本文件每用例
// 独立一个世界，清理由各装配函数的 t.after 兜底（先解除门面再删真实盘根目录）。
function f_prepareRoots(t, count, prefix) {
  return Array.from({ length: count }, () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix))));
}

// ---------- AI 分析世界（SC-01 / SC-10）：refine next → 写文档 → refine done ----------

// 私有：装配独立 Swift 项目（node_modules 链接放共同物理父目录）并领取分析运行。packageSwift 为清单
// 内容；seedFiles 提交进 Git 的文件清单（[相对路径, 内容]）；rangeSlot 覆盖 swift 范围槽位。
async function f_refineWorld(t, { rootParent, packageSwift, seedFiles, refs, rangeSlot }) {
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
  fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(rootParent, 'node_modules'), 'dir');
  fs.t_mock({ exclude: i_sourceExcludeRoots() });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  const swiftCalls = [];
  f_installSwift(swiftCalls, {
    range: rangeSlot,
    lintest: { status: 0, stdout: '✔ Test run with 1 test passed\n', stderr: '' },
    fulltest: { status: 0, stdout: '✔ Test run with 1 test passed\n', stderr: '' },
  });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(f_DOC, { recursive: true });
  fs.writeFileSync(`${f_DOC}/README.md`, `# ${f_ID} atb-lintest 范围执行\n\n## 描述\n\n待完善。\n`);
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
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ version: 1, refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, status: 'accepted', title: 'atb-lintest 范围执行', createdAt: '2026-12-22T00:00:00Z', history: [] }));
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'hooks', 'scripts', 'Package.swift', 'Tests', 'agent-team-board/data']);
  git.i_run(['commit', '-m', `chore: 测试基线 ${f_ID}`]);
  const agent = i_createMockAgent({ projectRoot: f_ROOT });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1', '--json']);
  assert.equal(next.code, 0, `装配：refine next 应成功：${String(next.err || next.out).slice(0, 300)}`);
  const run = JSON.parse(next.out.trim());
  const docs = f_itemDocs(refs);
  fs.writeFileSync(`${run.itemDir}/README.md`, docs.readme);
  fs.writeFileSync(`${run.itemDir}/test-cases.md`, docs.cases);
  return { agent, run, swiftCalls };
}

// ---------- 开发 loop 世界（SC-02 / SC-06 ～ SC-09）：loop next → claim → report/receipt → mergeback ----------

// 私有：装配独立 SwiftPM 项目并返回 Agent 与命令账本。packageSwift 为清单内容；seedFiles 提交进 Git 的
// 文件清单；slots 覆盖 swift 槽位（range / lintest / fulltest，槽位可为函数）。
function f_loopWorld(t, { root, packageSwift, seedFiles, slots = {} }) {
  const f_BOARD = `${root}/agent-team-board`;
  t.after(() => {
    mgr.command('git').t_onRun(null);
    mgr.command('node').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
  });
  t.after(() => { fs.rmSync(root, { recursive: true, force: true }); });
  fs.t_mock({ exclude: i_sourceExcludeRoots() });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: root });
  const swiftCalls = [];
  f_installSwift(swiftCalls, {
    range: f_rangeByArg((method) => f_passResponse([method])),
    lintest: { status: 0, stdout: '✔ Test run with 2 tests passed\n', stderr: '' },
    fulltest: { status: 0, stdout: '✔ Test run with 2 tests passed\n', stderr: '' },
    ...slots,
  });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${root}/hooks`, { recursive: true });
  fs.mkdirSync(`${root}/scripts`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${root}/hooks/${name}`);
  fs.writeFileSync(`${root}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${root}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  fs.writeFileSync(`${root}/Package.swift`, packageSwift);
  for (const [rel, content] of seedFiles) {
    fs.mkdirSync(path.join(root, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), content);
  }
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'requirement', status: 'planned', title: 'atb-lintest 范围执行', createdAt: '2026-12-22T00:00:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${f_ID}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_ID} atb-lintest 范围执行\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${f_ID}\n`);
  const git = i_gitFace(root);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${root}/.gitignore`, 'agent-team-board/runtime/\n.build/\n');
  git.i_run(['add', '--', '.gitignore', 'hooks', 'scripts', 'Package.swift', 'Tests', 'agent-team-board/data']);
  git.i_run(['commit', '-m', `chore: 测试基线 ${f_ID}`]);
  return { agent: i_createMockAgent({ projectRoot: root }), swiftCalls };
}

// 私有：模拟开发子代理领取并上报（docs 写入工作区条目目录，作为登记用例的载体）。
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

// 私有：合回并返回 mergeback 结果（合回后全量验证结论在 merge.fulltest）。
async function f_mergeback(agent) {
  return agent.json(['loop', 'mergeback', '--by', 'merger', '--json']);
}

// ---------- SC-01：分析红灯核验按已接入判定路由插件范围入口 ----------

/**
 * 场景：SC-01 分析红灯核验对「Package.swift 声明 atb-swift-lint 依赖」的项目（litenvi-swift /
 * cam-media-man 现场形态，无 .plugin 挂载、无 litenvi-swift 依赖）经插件范围入口真实执行登记用例。
 * 输入：【文件】f_MANIFEST_LINTEST_DEP 清单、f_SWIFT_FILE 内 struct DemoTests 带登记方法；【命令】
 * swift 范围槽装配为红灯；refine next 写文档登记 code-ref-swift 引用后 refine done。
 * 预期：SC-01 分析核验对 atb-swift-lint 依赖项目走插件范围入口（下列各项逐条成立）。
 * 预期 1（基线）：refine done 核验流程成功且登记用例经 swift --filter 真实执行；预期 2：范围调用为
 * 已接入形态 swift package --disable-sandbox atb-lintest --filter「目标.suite/方法」（修复前按 V1 走
 * 裸 swift test --filter → 断言红灯）。
 * 单号：REQ-20261222-003（SPEC-01 / SPEC-02）。
 */
test('SC-01 分析核验对 atb-swift-lint 依赖项目走插件范围入口', async function testRefineVerificationRoutesPluginEntryForLintestDependency(t) {
  const { agent, run, swiftCalls } = await f_refineWorld(t, {
    rootParent: f_prepareRoots(t, 1, 'atb-lintest-range-refine-')[0],
    packageSwift: f_MANIFEST_LINTEST_DEP,
    seedFiles: [[f_SWIFT_FILE, f_swiftSample(f_SUITE, [f_METHOD])]],
    refs: [f_ref(f_SWIFT_FILE, f_METHOD)],
    rangeSlot: f_rangeByArg((method) => f_redResponse([method])),
  });
  const done = await agent.run(['refine', 'done', run.runId, '--summary', '补全 atb-lintest 范围执行规格']);
  // 预期 1（基线）：核验流程成功且登记用例经 swift --filter 真实执行（红灯装配为有效断言红灯）
  assert.equal(done.code, 0, `装配基线：refine done 应成功，实际 ${String(done.err || done.out).slice(0, 300)}`);
  const filterArgs = f_filterArgsOf(swiftCalls);
  assert.ok(filterArgs.length >= 1, `登记的 Swift 用例应经 swift --filter 执行，实际账本 ${JSON.stringify(swiftCalls)}`);
  // 预期 2：范围调用为已接入形态（修复前按 V1 走裸 swift test --filter → 断言红灯）
  const pluginCalls = f_pluginRangeCalls(swiftCalls);
  assert.ok(pluginCalls.length >= 1, `已接入项目核验应经 swift package atb-lintest --filter 执行（修复前误判 V1），实际账本 ${JSON.stringify(swiftCalls)}`);
  assert.deepEqual(pluginCalls[0].argv, ['package', '--disable-sandbox', 'atb-lintest', '--filter', f_EXPECTED_ARG], `范围入口形态应为已接入约定形态：${JSON.stringify(pluginCalls[0].argv)}`);
});

// ---------- SC-02：合回前验证与合回后复验按已接入判定路由插件范围入口 ----------

/**
 * 场景：SC-02 合回路径（合回前验证在工作区、合回后复验在 dev 检出，两阶段各执行一轮）对
 * atb-swift-lint 依赖形态项目经插件范围入口执行登记用例；REQ-20261224-005 起同一阶段的登记方法
 * 合并为一次批量调用并携带独立结果文件实参。
 * 输入：【文件】f_MANIFEST_LINTEST_DEP 清单、f_SWIFT_FILE 内 struct DemoTests 带登记方法；【命令】
 * swift 范围槽装配为通过；loop next → claim → report → receipt → mergeback。
 * 预期：SC-02 合回验证对 atb-swift-lint 依赖项目走插件范围入口（下列各项逐条成立）。
 * 预期 1（基线）：合回前验证与合回后复验通过、条目正常合回；预期 2：两阶段各一次批量调用，实参携带
 * 「目标.suite/方法」字面量与 --result-json 结果文件实参（路径在运行记录目录内；REQ-20261224-005
 * 合并前的逐方法四段实参形态已随批量合并修订，BUG-20261225-001 起结果文件实参按插件真实契约）。
 * 单号：REQ-20261222-003（SPEC-01 / SPEC-06）；实参形态修订登记：REQ-20261224-005（SPEC-01）。
 */
test('SC-02 合回验证对 atb-swift-lint 依赖项目走插件范围入口', async function testMergebackRoutesPluginEntryForLintestDependency(t) {
  const { agent, swiftCalls } = f_loopWorld(t, {
    root: f_prepareRoots(t, 1, 'atb-lintest-range-merge-')[0],
    packageSwift: f_MANIFEST_LINTEST_DEP,
    seedFiles: [[f_SWIFT_FILE, f_swiftSample(f_SUITE, [f_METHOD])]],
  });
  const docs = f_itemDocs([f_ref(f_SWIFT_FILE, f_METHOD)]);
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(agent);
  // 预期 1（基线）：装配响应使合回前后验证通过、条目正常合回
  assert.equal(merge.merged, 1, `装配基线：合回应成功，实际 ${JSON.stringify(merge.results)}`);
  const pluginCalls = f_pluginRangeCalls(swiftCalls);
  assert.equal(pluginCalls.length, 2, `合回前后两阶段各应一次插件范围调用（合并后），实际账本 ${JSON.stringify(swiftCalls)}`);
  // 预期 2：两阶段实参携带「目标.suite/方法」字面量与独立结果文件实参（REQ-20261224-005 批量合并形态，
  // BUG-20261225-001 起结果文件实参为插件真实支持的 --result-json；逐方法四段实参的旧断言已随合并修订）
  for (const call of pluginCalls) {
    assert.deepEqual(call.argv.slice(0, 5), ['package', '--disable-sandbox', 'atb-lintest', '--filter', f_EXPECTED_ARG], `范围入口应携带登记方法字面量实参：${JSON.stringify(call.argv)}`);
    const resultAt = call.argv.indexOf('--result-json');
    assert.ok(resultAt >= 0 && typeof call.argv[resultAt + 1] === 'string' && call.argv[resultAt + 1].includes(path.join('runtime', 'commits', 'verification')), `批量调用应携带运行记录目录下的独立结果文件实参（--result-json）：${JSON.stringify(call.argv)}`);
  }
});

// ---------- SC-06：全量失败显式复跑按已接入判定路由插件范围入口 ----------

/**
 * 场景：SC-06 atb-swift-lint 依赖形态项目全量失败后的显式重跑（loop fulltest --rerun）对失败方法
 * 经插件范围入口逐方法执行。
 * 输入：【文件】f_MANIFEST_LINTEST_DEP 清单、Tests/DemoTests/DemoSuite.swift 内 struct DemoSuite 带
 * testSave / testDelete；【命令】swift 范围槽按方法回通过；全量槽首轮返回 ✘ 两方法（退出码 1）、其后
 * 通过；完成上报与合回（首轮全量失败）后执行 loop fulltest --rerun。
 * 预期：SC-06 全量失败重跑对 atb-swift-lint 依赖项目走插件范围入口（下列各项逐条成立）。
 * 预期 1（基线）：首轮全量按真实失败留痕、重跑转通过留痕 passed；预期 2：重跑对两个失败方法发起的
 * 范围调用均为 swift package --disable-sandbox atb-lintest --filter（修复前按 V1 走裸 swift test
 * --filter → 断言红灯）。
 * 单号：REQ-20261222-003（SPEC-01 / SPEC-05）。
 */
test('SC-06 全量失败重跑对 atb-swift-lint 依赖项目走插件范围入口', async function testBatchRerunRoutesPluginEntryForLintestDependency(t) {
  const rerunFile = `${f_TARGET_PATH}/DemoSuite.swift`;
  const rerunMethods = ['testSave', 'testDelete'];
  // 全量槽首轮失败（✘ 两方法 + 退出码 1）、其后通过；fulltest（V1 形态）与 lintest（已接入形态）共用
  // 同一计数器——两种判定形态下首轮全量都按真实失败留痕，重跑断言不随形态漂移。
  let fullRounds = 0;
  const f_fullOnceFail = () => {
    fullRounds += 1;
    return fullRounds === 1
      ? { status: 1, stdout: `${rerunMethods.map((m) => `✘ Test ${m} recorded an issue (0.001 seconds)`).join('\n')}\n✘ Test run with 2 tests failed (0.001 seconds)\n`, stderr: '' }
      : { status: 0, stdout: '✔ Test run with 2 tests passed (0.001 seconds)\n', stderr: '' };
  };
  const { agent, swiftCalls } = f_loopWorld(t, {
    root: f_prepareRoots(t, 1, 'atb-lintest-range-rerun-')[0],
    packageSwift: f_MANIFEST_LINTEST_DEP,
    seedFiles: [[rerunFile, f_swiftSample('DemoSuite', rerunMethods)]],
    slots: {
      fulltest: f_fullOnceFail,
      lintest: f_fullOnceFail,
    },
  });
  const docs = f_itemDocs(rerunMethods.map((m) => f_ref(rerunFile, m)));
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：上报周期应成功');
  const merge = await f_mergeback(agent);
  // 预期 1（基线）：合回成功（全量失败不阻断合回本身）、首轮全量按真实失败留痕
  assert.equal(merge.merged, 1, `装配基线：合回应成功，实际 ${JSON.stringify(merge.results)}`);
  assert.ok(merge.fulltest && merge.fulltest.status === 'failed', `装配基线：首轮全量应按真实失败留痕：${JSON.stringify(merge.fulltest)}`);
  const callsBeforeRerun = swiftCalls.length;
  const rerun = await agent.json(['loop', 'fulltest', '--rerun', '--json']);
  assert.ok(rerun.fulltest && rerun.fulltest.status === 'passed', `装配基线：重跑转通过应留痕 passed：${JSON.stringify(rerun.fulltest)}`);
  // 预期 2：重跑阶段发起的范围调用均为已接入形态（修复前按 V1 走裸 swift test --filter → 断言红灯）。
  const rerunCalls = swiftCalls.slice(callsBeforeRerun).filter((c) => c.argv.includes('--filter'));
  const rerunArgs = f_filterArgsOf(rerunCalls);
  assert.ok(rerunCalls.length >= 2, `重跑应对失败方法逐方法发起范围执行：${JSON.stringify(rerunArgs)}`);
  assert.ok(rerunArgs.includes('DemoTests.DemoSuite/testSave') && rerunArgs.includes('DemoTests.DemoSuite/testDelete'), `重跑实参应覆盖两个失败方法：${JSON.stringify(rerunArgs)}`);
  assert.ok(rerunCalls.every((c) => c.argv[0] === 'package' && c.argv.includes('atb-lintest')), `重跑范围调用应为已接入形态 swift package atb-lintest --filter（修复前误判 V1），实际 ${JSON.stringify(rerunCalls.map((c) => c.argv))}`);
});

// ---------- SC-07：结构化结果逐条核验（汇总不冒充单方法执行证据） ----------

/**
 * 场景：SC-07 已接入项目范围执行只有正数轮次汇总（如 Test run with 2 tests passed）、没有登记用例的
 * 执行记录时，合回前验证不得按通过放行（部分未执行不得报通过；修复前 V2 汇总口径按已执行放行）。
 * 输入：【文件】既有 V2 双要素清单、f_SWIFT_FILE 内 struct DemoTests 带登记方法；【命令】swift 范围槽
 * 装配为退出码 0、输出只有轮次汇总无任何用例记录；loop 上报后 mergeback。
 * 预期：合回被零匹配 / 部分未执行拦截（merged 为 0，修复前汇总放行合回成功 → 断言红灯）；预期 2：
 * 失败结论注明零匹配或未执行与登记方法。
 * 单号：REQ-20261222-003（SPEC-07）。
 */
test('SC-07 汇总不能冒充登记用例的执行证据', async function testMergebackRejectsSummaryOnlyEvidence(t) {
  const { agent, swiftCalls } = f_loopWorld(t, {
    root: f_prepareRoots(t, 1, 'atb-lintest-range-summ-')[0],
    packageSwift: f_MANIFEST_BOTH,
    seedFiles: [[f_SWIFT_FILE, f_swiftSample(f_SUITE, [f_METHOD])]],
    slots: {
      range: { status: 0, stdout: '✔ Test run with 2 tests passed (0.001 seconds)\n', stderr: '' },
    },
  });
  const docs = f_itemDocs([f_ref(f_SWIFT_FILE, f_METHOD)]);
  await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  const merge = await f_mergeback(agent);
  const rangeCalls = swiftCalls.filter((c) => c.argv.includes('--filter'));
  // 预期 1：只有轮次汇总、无登记用例执行记录时合回被拦截（修复前 V2 汇总放行 merged=1 → 断言红灯）
  assert.ok(rangeCalls.length >= 1, `装配基线：合回前验证应发起范围执行：${JSON.stringify(swiftCalls)}`);
  assert.equal(merge.merged, 0, `无登记用例执行证据时合回应被拦截（修复前按轮次汇总放行），实际 ${JSON.stringify(merge.results)}`);
  // 预期 2：失败结论注明零匹配 / 部分未执行（结构化结果缺失时按插件能力缺失归类亦可定位）
  assert.match(JSON.stringify(merge.results), /零匹配|未执行|插件能力缺失/, `失败结论应可定位到执行证据缺失：${JSON.stringify(merge.results)}`);
});

// ---------- SC-08 / SC-09：五类结论分类（编译失败 / 断言失败） ----------

/**
 * 场景：SC-08 插件范围执行编译失败（非零退出 + 构建错误输出、无用例记录）时，合回验证失败结论显式
 * 分类「编译失败」并注明失败阶段（修复前只回显退出码与原始输出）。
 * 输入：【文件】既有 V2 双要素清单、f_SWIFT_FILE 内 struct DemoTests 带登记方法；【命令】swift 范围槽
 * 装配为退出码 1、stderr 为英文构建错误；loop 上报后 mergeback。
 * 预期：SC-08 合回失败结论分类编译失败（下列各项逐条成立）。
 * 预期 1（基线）：合回被拦截（merged 为 0）；预期 2：失败结论含「编译失败」分类（修复前无分类 →
 * 断言红灯）。
 * 单号：REQ-20261222-003（SPEC-08）。
 */
test('SC-08 合回失败结论分类编译失败', async function testMergebackClassifiesBuildFailure(t) {
  const { agent } = f_loopWorld(t, {
    root: f_prepareRoots(t, 1, 'atb-lintest-range-build-')[0],
    packageSwift: f_MANIFEST_BOTH,
    seedFiles: [[f_SWIFT_FILE, f_swiftSample(f_SUITE, [f_METHOD])]],
    slots: {
      range: { status: 1, stdout: 'Compiling DemoSwift DemoTests.swift\n', stderr: 'error: Build input file cannot be found; compilation terminated with exit code 65\n' },
    },
  });
  const docs = f_itemDocs([f_ref(f_SWIFT_FILE, f_METHOD)]);
  await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  const merge = await f_mergeback(agent);
  // 预期 1（基线）：合回被拦截
  assert.equal(merge.merged, 0, `装配基线：范围执行失败应拦截合回，实际 ${JSON.stringify(merge.results)}`);
  // 预期 2：失败结论显式分类「编译失败」（修复前只回显退出码与原始输出 → 断言红灯）
  assert.match(JSON.stringify(merge.results), /编译失败/, `失败结论应分类编译失败并注明阶段：${JSON.stringify(merge.results)}`);
});

/**
 * 场景：SC-09 插件范围执行断言失败（✘ 执行记录 + 退出码 1）时，合回验证失败结论显式分类「断言失败」
 * 并点名用例（修复前只回显原始输出）。
 * 输入：【文件】既有 V2 双要素清单、f_SWIFT_FILE 内 struct DemoTests 带登记方法；【命令】swift 范围槽
 * 装配为退出码 1 + ✘ 记录（记录文案不含分类词，避免断言撞上装配文本）；loop 上报后 mergeback。
 * 预期：SC-09 合回失败结论分类断言失败（下列各项逐条成立）。
 * 预期 1（基线）：合回被拦截（merged 为 0）；预期 2：失败结论含「断言失败」分类并点名登记用例
 * （修复前无分类 → 断言红灯）。
 * 单号：REQ-20261222-003（SPEC-08）。
 */
test('SC-09 合回失败结论分类断言失败', async function testMergebackClassifiesAssertionFailure(t) {
  const { agent } = f_loopWorld(t, {
    root: f_prepareRoots(t, 1, 'atb-lintest-range-assert-')[0],
    packageSwift: f_MANIFEST_BOTH,
    seedFiles: [[f_SWIFT_FILE, f_swiftSample(f_SUITE, [f_METHOD])]],
    slots: {
      range: { status: 1, stdout: `✘ Test ${f_METHOD} recorded an issue after 0.001 seconds\n    ATB-SAMPLE-ASSERT-FAIL: expectation failed\n✘ Test run with 1 test failed after 0.001 seconds\n`, stderr: '' },
    },
  });
  const docs = f_itemDocs([f_ref(f_SWIFT_FILE, f_METHOD)]);
  await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  const merge = await f_mergeback(agent);
  // 预期 1（基线）：合回被拦截
  assert.equal(merge.merged, 0, `装配基线：范围执行失败应拦截合回，实际 ${JSON.stringify(merge.results)}`);
  // 预期 2：失败结论显式分类「断言失败」并点名登记用例（修复前只回显原始输出 → 断言红灯）
  const verdict = JSON.stringify(merge.results);
  assert.match(verdict, /断言失败/, `失败结论应分类断言失败：${verdict}`);
  assert.match(verdict, new RegExp(f_METHOD), `断言失败结论应点名登记用例 ${f_METHOD}：${verdict}`);
});

// ---------- SC-10：插件能力缺失分类且不静默回退 ----------

/**
 * 场景：SC-10 插件拒绝范围契约（已交付插件 b9b4f08 形态：裸跑拒绝 --filter）时，红灯核验拒绝且诊断
 * 分类「插件能力缺失」、点名所用命令与参数，且不静默改走主机 swift test（修复前无分类措辞 → 断言红灯）。
 * 输入：【文件】既有 V2 双要素清单、f_SWIFT_FILE 内 struct DemoTests 带登记方法；【命令】swift 范围槽
 * 装配为退出码 1、stderr 为插件拒绝范围参数的诊断；refine done。
 * 预期：SC-10 插件拒绝范围契约分类能力缺失且不回退（下列各项逐条成立）。
 * 预期 1（基线）：refine done 被拒；预期 2：全程无裸 swift test --filter 回退调用（既有护栏）；预期 3：
 * 拒绝文案含「插件能力缺失」分类（修复前只有「可能零匹配或编译失败」猜测 → 断言红灯）。
 * 单号：REQ-20261222-003（SPEC-08）。
 */
test('SC-10 插件拒绝范围契约分类能力缺失且不回退', async function testRefineVerificationClassifiesPluginCapabilityMissing(t) {
  const { agent, run, swiftCalls } = await f_refineWorld(t, {
    rootParent: f_prepareRoots(t, 1, 'atb-lintest-range-cap-')[0],
    packageSwift: f_MANIFEST_BOTH,
    seedFiles: [[f_SWIFT_FILE, f_swiftSample(f_SUITE, [f_METHOD])]],
    refs: [f_ref(f_SWIFT_FILE, f_METHOD)],
    rangeSlot: { status: 1, stdout: '', stderr: 'error: 不支持的范围参数 --filter（新版配置使用 lint [任务名] 或 test [任务名] [--only-testing 用例]）\n' },
  });
  const done = await agent.run(['refine', 'done', run.runId, '--summary', '插件能力缺失诊断']);
  const verdict = String(done.err || done.out);
  // 预期 1（基线）：插件拒绝范围参数时核验拒绝
  assert.notEqual(done.code, 0, `装配基线：插件拒绝范围契约时 refine done 应失败，实际 ${verdict.slice(0, 300)}`);
  // 预期 2：全程无裸 swift test --filter 回退调用（既有护栏，修复后保持）
  const fallback = swiftCalls.filter((c) => c.argv[0] === 'test' && c.argv.includes('--filter'));
  assert.equal(fallback.length, 0, `插件能力缺失不得静默回退主机 swift test：${JSON.stringify(swiftCalls)}`);
  // 预期 3：拒绝文案含「插件能力缺失」分类（修复前无分类措辞 → 断言红灯）
  assert.match(verdict, /插件能力缺失/, `诊断应分类插件能力缺失并注明所用命令与参数：${verdict.slice(0, 500)}`);
});

/**
 * 场景：CLI 合回前验证及合回后复验识别 Swift 插件长输出末尾的登记用例记录。
 * 输入：【文件】登记一个 Swift 用例；【命令】插件在索引和检查日志之后输出登记方法的通过行，退出码为 0
 * （REQ-20261224-005 起批量调用经 batch 槽装配：结构化结果文件带登记标识通过记录，长输出原文保留）。
 * 预期：条目合回成功，合回前后均以登记方法运行。
 * 单号：BUG-20261223-005；夹具装配修订登记：REQ-20261224-005（批量调用走 batch 槽写结果文件）。
 */
test('SC-02 CLI 合回识别长输出末尾的登记方法', async function testMergebackRecognizesLateSwiftEvidence(t) {
  // 输入：插件先输出约 18 KB 索引和检查日志，最后才报告测试结果。
  const noise = '构建索引任务 macos（编译 SwiftPM 测试并生成 macOS 索引）…\n'
    + '/checkout/Sources/Checkers/CheckerRunner.swift:416:1: warning: File Length Violation (file_length)\n'.repeat(185);
  const passed = f_passResponse([f_METHOD]);
  const { agent, swiftCalls } = f_loopWorld(t, {
    root: f_prepareRoots(t, 1, 'atb-swift-long-merge-')[0],
    packageSwift: f_MANIFEST_LINTEST_DEP,
    seedFiles: [[f_SWIFT_FILE, f_swiftSample(f_SUITE, [f_METHOD])]],
    slots: {
      batch: ({ filters, resultPath }) => {
        fs.mkdirSync(path.dirname(resultPath), { recursive: true });
        fs.writeFileSync(resultPath, JSON.stringify(f_realReport(filters)), 'utf8');
        return { ...passed, stdout: noise + '运行测试任务 macos…\n' + passed.stdout };
      },
    },
  });
  const docs = f_itemDocs([f_ref(f_SWIFT_FILE, f_METHOD)]);
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '装配：应成功领取并上报条目');
  const merge = await f_mergeback(agent);
  // 预期 1：有效的末尾记录允许正常合回。
  assert.equal(merge.merged, 1, `完整输出含已登记用例的通过记录，应合回成功：${JSON.stringify(merge.results).slice(-800)}`);
  // 预期 2：合回前后都按登记方法过滤。
  assert.deepEqual(f_filterArgsOf(f_pluginRangeCalls(swiftCalls)), [f_EXPECTED_ARG, f_EXPECTED_ARG],
    '合回前验证与合回后复验均应执行已登记 Swift 方法');
});

/**
 * 场景：Swift 合回前验证的编译失败与多条零匹配同轮发生。
 * 输入：使用真实 loop 合回，批量调用槽装配为旧插件参数拒绝（REQ-20261224-005 起先试批量调用，
 * 明确拒绝后回退既有逐方法路径——本单的混合失败场景即逐方法路径），回退后首个方法的 Swift 命令
 * 返回构建错误，另外两个返回零用例及构建进度。
 * 预期：阻断合回，CLI 结果分别列出编译失败与零匹配，且完整列出两个零匹配筛选标识。
 * 单号：BUG-20261224-007；夹具装配修订登记：REQ-20261224-005（先试批量、旧插件拒绝回退逐方法）。
 */
test('Swift 合回 CLI 分别列出编译失败及后续零匹配', async function testMergebackListsMixedSwiftFailures(t) {
  const build = 'testFirstBuildFailure';
  const missing = ['testCopy', 'testMove'];
  const methods = [build, ...missing];
  const { agent, swiftCalls } = f_loopWorld(t, {
    root: f_prepareRoots(t, 1, 'atb-swift-mixed-')[0],
    packageSwift: f_MANIFEST_BOTH,
    seedFiles: [[f_SWIFT_FILE, f_swiftSample(f_SUITE, methods)]],
    slots: {
      batch: { status: 1, stdout: '', stderr: 'error: Unknown option --result-json（样例旧版插件不支持结果文件参数）\n' },
      range: f_rangeByArg((method) => method === build
        ? { status: 1, stdout: 'Building for debugging...\n', stderr: 'error: compilation terminated\n' }
        : { status: 0, stdout: 'Building for debugging...\n✔ Test run with 0 tests passed after 0.001 seconds\n', stderr: '' }),
    },
  });
  const docs = f_itemDocs(methods.map((method) => f_ref(f_SWIFT_FILE, method)));
  const { claim } = await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
  assert.ok(claim, '前置：模拟条目应成功领取和上报');
  const merge = await f_mergeback(agent);
  const identifiers = missing.map((method) => `${f_TARGET}.${f_SUITE}/${method}`);
  assert.ok(identifiers.every((identifier) => f_filterArgsOf(swiftCalls).includes(identifier)), '前置：零匹配用例都应实际发起范围核验');
  assert.equal(merge.merged, 0, '同轮 Swift 核验失败应继续阻断合回');
  const verdict = JSON.stringify(merge.results);
  assert.match(verdict, /编译失败/, `应保留真实编译失败分类：${verdict}`);
  assert.match(verdict, /筛选零匹配/, `首条编译失败不应遮住零匹配类别：${verdict}`);
  for (const identifier of identifiers) {
    assert.ok(verdict.includes(identifier), `CLI 应显示完整零匹配标识 ${identifier}：${verdict}`);
  }
});
