// REQ-20261218-005 lintest-info 统一 lint 与测试命令模板：六个用例断言三栈模块的命令形态、
// 结果解析与安全约束（实现已落地，随用例真实跑绿）。清单与包配置落在 lite 内存卷，不触真实盘
// ——夹具必须在世界装配（fs.t_mock）之后落内存卷，t_mock 之前经直通写真实盘的文件内存卷读不到。
// bin 分区入口：每例先经模拟 Agent 宿主终端真实启动 `atb --help`——这同时是 SPEC-10 的启动加载
// 核验（栈目录文件缺失或必选模板不齐时，CLI 启动加载栈目录应报错）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import path from 'node:path';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));

// 文件私有：按语言加载栈目录的 lintest-info 模块；实现未落地（文件不存在）时返回 null，
// 由用例以 ERR_ASSERTION 红灯登记——不冒充绿灯，也不让模块加载失败冒充断言红灯。
async function f_loadLintestInfo(lang) {
  try {
    return await import(`../../../../scripts/lib/stack-support/${lang}/lintest-info.mjs`);
  } catch {
    return null;
  }
}

// 文件私有：项目根路径（纯内存卷路径，不触真实盘；在世界装配后由 f_makeProjectRoot / f_bootAtbEntry 就位）。
function f_rootPath(label) {
  return `/atb-lintest-info-${label}`;
}

// 文件私有：在内存卷建一个项目根并按需写入 package.json（仿 swift-mode-routing 的
// f_prepareRoots 口径：必须在世界装配（fs.t_mock）之后调用——清单经 lite-fs 落内存卷，
// 被测模板才读得到；t_mock 之前经直通写真实盘的文件，内存卷不可见，lintestAll 永远读不到清单）。
function f_makeProjectRoot(label, manifest) {
  const root = f_rootPath(label);
  fs.mkdirSync(root, { recursive: true });
  if (manifest) fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify(manifest));
  return root;
}

// 真实形状的 TAP 输出样例（REQ-20261218-005 用例数据）：先有版本行与计划行噪声，中间夹
// 诊断注释与转义名用例，末尾有汇总行——parseResults 要在噪声中取到三条执行记录。
const f_TAP_SAMPLE = [
  'TAP version 13',
  '# Subtest: demoCaseOne',
  'ok 1 - demoCaseOne',
  '  ---',
  '  duration_ms: 1.2',
  '  ...',
  '# Subtest: demoCaseTwo',
  'not ok 2 - demoCaseTwo',
  '  ---',
  '  code: ERR_ASSERTION',
  '  message: 状态应真实落为 accepted',
  '  ...',
  '# Subtest: demo\\#Case \\三',
  'ok 3 - demo\\#Case \\三',
  '1..3',
  '# tests 3',
  '# pass 2',
  '# fail 1',
].join('\n');

// 文件私有：bin 分区入口驱动——lite 世界就位后经模拟 Agent 宿主终端真实启动 `atb --help`，
// 返回退出码与输出（SPEC-10 启动加载核验：栈目录文件加载报错会在这里暴露）。
// manifest 可选：世界装配后在内存卷为项目根写入 package.json（夹具须在 t_mock 之后落内存卷）。
async function f_bootAtbEntry(t, root, manifest) {
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  liteChildProcess.t_mock();
  t.after(() => { liteChildProcess.t_unmock(); fs.t_unmock(); });
  fs.mkdirSync(root, { recursive: true }); // 项目根在内存卷里就位（真实盘目录对内存世界不可见）
  if (manifest) fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify(manifest));
  const agent = i_createMockAgent({ projectRoot: root });
  return agent.run(['--help']);
}

/**
 * 场景：JS 栈 lintest-info 模板按 SPEC-01 / SPEC-07 生成单条与整文件命令；CLI 启动加载栈目录不报错（REQ-20261218-005 SPEC-01/SPEC-07/SPEC-10）。
 * 输入：内存卷 JS 项目根（package.json 含 test 与 lint 脚本）；真实 `atb --help`；调用 testOne / testFile / lintestAll。
 * 预期：CLI 退出码 0；模块导出 version 与六个模板；testOne 生成 `node --test --test-name-pattern ^方法名$ 文件`，testFile 生成 `node --test 文件`；lintestAll 两步（lint → 全量）且用到清单脚本。
 * 单号：REQ-20261218-005
 */
test('SC-01 JS 模板生成单条、整文件与 lint→全量命令', async function testJsTemplatesFollowSpecCommandShapes(t) {
  const root = f_rootPath('js');
  const boot = await f_bootAtbEntry(t, root, { scripts: { test: 'npm run unit', lint: 'npm run lint:all' } });
  assert.equal(boot.code, 0, `atb --help 应退出码 0（栈目录启动加载不报错，SPEC-10）：${boot.err.slice(-400)}`);
  const mod = await f_loadLintestInfo('js');
  assert.ok(mod, 'scripts/lib/stack-support/js/lintest-info.mjs 尚未实现（分析阶段红灯，REQ-20261218-005）');
  assert.equal(mod.version, 1, '栈文件应导出 version = 1（SPEC-04）');
  for (const name of ['testOne', 'testFile', 'testAll', 'lintestAll', 'lintestAllWithCoverage', 'parseResults']) {
    assert.equal(typeof mod[name], 'function', `模板 ${name} 应为可调用方法（SPEC-01）`);
  }
  const one = mod.testOne({ root, file: 'scripts/tests/demo.test.mjs', method: 'demoCaseOne' });
  assert.deepEqual(one, {
    command: 'node',
    args: ['--test', '--test-name-pattern', '^demoCaseOne$', 'scripts/tests/demo.test.mjs'],
  }, 'testOne 应生成 node --test --test-name-pattern ^方法$ 文件（SPEC-07 JS）');
  const whole = mod.testFile({ root, file: 'scripts/tests/demo.test.mjs' });
  assert.deepEqual(whole, { command: 'node', args: ['--test', 'scripts/tests/demo.test.mjs'] }, 'testFile 应生成 node --test 文件（SPEC-07 JS）');
  const all = mod.lintestAll({ root });
  assert.ok(Array.isArray(all) && all.length === 2, `清单有 lint 与 test 脚本时 lintestAll 应为 lint → 全量两步，实际：${JSON.stringify(all)}`);
  assert.ok(JSON.stringify(all[0]).includes('lint:all'), '第一步应为清单的 lint 脚本');
  assert.ok(JSON.stringify(all[1]).includes('unit'), '第二步应为清单的 test 脚本');
});

/**
 * 场景：JS 栈 parseResults 从真实形状的 TAP 输出解析执行记录（REQ-20261218-005 SPEC-02 / SPEC-04）。
 * 输入：真实 `atb --help` 启动核验；带版本行、诊断、转义名与汇总噪声的 TAP 文本；以及只有包装 ok 行的零匹配输出。
 * 预期：CLI 退出码 0；解析出三条记录且 passed 与 ok/not ok 一致；零匹配输出解析为空数组。
 * 单号：REQ-20261218-005
 */
test('SC-02 parseResults 从真实 TAP 解析执行记录且零匹配为空', async function testJsParseResultsReadsRealShapedTap(t) {
  const root = f_rootPath('parse');
  const boot = await f_bootAtbEntry(t, root);
  assert.equal(boot.code, 0, `atb --help 应退出码 0（栈目录启动加载不报错，SPEC-10）：${boot.err.slice(-400)}`);
  const mod = await f_loadLintestInfo('js');
  assert.ok(mod, 'scripts/lib/stack-support/js/lintest-info.mjs 尚未实现（分析阶段红灯，REQ-20261218-005）');
  const rows = mod.parseResults(f_TAP_SAMPLE);
  assert.ok(Array.isArray(rows), 'parseResults 应返回数组');
  assert.deepEqual(rows.map((row) => row.name), ['demoCaseOne', 'demoCaseTwo', 'demo#Case 三'], '应按 TAP 反转义取到三条用例名');
  assert.deepEqual(rows.map((row) => row.passed), [true, false, true], 'passed 应与 ok / not ok 一致');
  assert.equal(rows[1].name, 'demoCaseTwo', '失败用例同样要有执行记录（SPEC-04 依赖它识别执行）');
  const zeroMatch = mod.parseResults('TAP version 13\n1..0\nok 1 - scripts/tests/demo.test.mjs\n# tests 0\n');
  assert.deepEqual(zeroMatch, [], '只有文件级包装 ok 行、没有用例执行记录时解析为空数组（SPEC-04 零匹配依据）');
});

/**
 * 场景：TS 栈运行器推导——任务设置声明优先，清单声明次之，都没有时点名 tsx（REQ-20261218-005 SPEC-07/SPEC-11）。
 * 输入：真实 `atb --help` 启动核验；三个内存卷 TS 项目根：未声明 tsx 也未声明命令；声明 tsTestCommand；清单声明 tsx。
 * 预期：CLI 退出码 0；未声明时 unavailable 且 reason 含 tsx；声明 tsTestCommand 时按声明生成带 --import tsx 与精确过滤的命令；清单声明 tsx 时按默认形态 node --import tsx --test。
 * 单号：REQ-20261218-005
 */
test('SC-03 TS 运行器按声明优先推导且缺 tsx 时点名原因', async function testTsRunnerPrefersDeclaredCommandAndNamesMissingTsx(t) {
  const bare = f_rootPath('ts-bare');
  const boot = await f_bootAtbEntry(t, bare);
  assert.equal(boot.code, 0, `atb --help 应退出码 0（栈目录启动加载不报错，SPEC-10）：${boot.err.slice(-400)}`);
  const mod = await f_loadLintestInfo('ts');
  assert.ok(mod, 'scripts/lib/stack-support/ts/lintest-info.mjs 尚未实现（分析阶段红灯，REQ-20261218-005）');
  const missing = mod.testOne({ root: bare, file: 'scripts/tests/demo.test.ts', method: 'demoCaseOne' });
  assert.equal(missing.unavailable, true, '未声明 tsx 与命令时应返回 unavailable');
  assert.ok(String(missing.reason).includes('tsx'), `无法运行的原因应点名 tsx，实际：${missing.reason}`);
  const declared = f_makeProjectRoot('ts-declared', { dependencies: {} });
  const bySettings = mod.testOne({ root: declared, file: 'scripts/tests/demo.test.ts', method: 'demoCaseOne', settings: { tsTestCommand: 'node --import tsx --test' } });
  assert.equal(bySettings.unavailable, undefined, '声明 tsTestCommand 后应可运行（SPEC-11 优先）');
  assert.equal(bySettings.command, 'node', '按声明命令执行');
  const argsText = bySettings.args.join(' ');
  assert.ok(argsText.includes('--import tsx'), `声明命令应带 --import tsx，实际：${argsText}`);
  assert.ok(argsText.includes('--test-name-pattern') && argsText.includes('^demoCaseOne$'), '保留精确单用例过滤参数（SPEC-07 TS）');
  assert.ok(argsText.includes('scripts/tests/demo.test.ts'), '命令应包含目标测试文件');
  const withTsx = f_makeProjectRoot('ts-tsx', { devDependencies: { tsx: '^4.0.0' } });
  const inferred = mod.testOne({ root: withTsx, file: 'scripts/tests/demo.test.ts', method: 'demoCaseOne' });
  assert.equal(inferred.command, 'node', '清单声明 tsx 时按默认形态 node 执行（SPEC-07 TS）');
  assert.ok(inferred.args.join(' ').includes('--import tsx'), '默认形态带 --import tsx');
});

/**
 * 场景：覆盖率模板采用内置默认命令，不要求项目配置 npm 脚本（REQ-20261218-005 SPEC-07，人工作答回填）。
 * 输入：真实 `atb --help` 启动核验；无 scripts 的 JS 清单；声明 tsx 的 TS 清单；未声明 tsx 的 TS 清单；普通与声明 atb-lintest 插件的 Swift 项目。
 * 预期：CLI 退出码 0；JS 覆盖率模板为 node --test --experimental-test-coverage；TS 加 --import tsx，缺 tsx 时点名原因；Swift V1 为 swift test --enable-code-coverage，声明插件才走 V2。
 * 单号：REQ-20261218-005
 */
test('SC-04 覆盖率模板用内置默认命令不依赖清单脚本', async function testCoverageTemplatesUseBuiltinDefaultsWithoutNpmScripts(t) {
  const jsRoot = f_rootPath('cov-js');
  const boot = await f_bootAtbEntry(t, jsRoot);
  assert.equal(boot.code, 0, `atb --help 应退出码 0（栈目录启动加载不报错，SPEC-10）：${boot.err.slice(-400)}`);
  const js = await f_loadLintestInfo('js');
  assert.ok(js, 'scripts/lib/stack-support/js/lintest-info.mjs 尚未实现（分析阶段红灯，REQ-20261218-005）');
  const jsCoverage = js.lintestAllWithCoverage({ root: jsRoot });
  const jsText = JSON.stringify(jsCoverage);
  assert.ok(jsText.includes('--experimental-test-coverage'), `JS 覆盖率模板应内置 --experimental-test-coverage，实际：${jsText}`);
  assert.ok(!jsText.includes('test:coverage'), 'JS 覆盖率模板不依赖清单的覆盖率脚本（人工作答回填）');
  const ts = await f_loadLintestInfo('ts');
  assert.ok(ts, 'scripts/lib/stack-support/ts/lintest-info.mjs 尚未实现（分析阶段红灯，REQ-20261218-005）');
  const tsRoot = f_makeProjectRoot('cov-ts', { devDependencies: { tsx: '^4.0.0' } });
  const tsCoverage = ts.lintestAllWithCoverage({ root: tsRoot });
  const tsText = tsCoverage.map((step) => step.args.join(' ')).join(' / ');
  assert.ok(tsText.includes('--import tsx'), `TS 覆盖率模板应带 --import tsx，实际：${JSON.stringify(tsCoverage)}`);
  assert.ok(tsText.includes('--experimental-test-coverage'), 'TS 覆盖率模板内置 --experimental-test-coverage');
  const tsBare = f_makeProjectRoot('cov-ts-bare', { dependencies: {} });
  const tsMissing = ts.lintestAllWithCoverage({ root: tsBare });
  assert.equal(tsMissing.unavailable, true, 'TS 缺 tsx 时覆盖率模板应 unavailable');
  assert.ok(String(tsMissing.reason).includes('tsx'), `覆盖率无法运行的原因应点名 tsx，实际：${tsMissing.reason}`);
  const swift = await f_loadLintestInfo('swift');
  assert.ok(swift, 'scripts/lib/stack-support/swift/lintest-info.mjs 尚未实现（分析阶段红灯，REQ-20261218-005）');
  const swiftRoot = f_makeProjectRoot('cov-swift');
  fs.writeFileSync(path.join(swiftRoot, 'Package.swift'), '// swift-tools-version:5.9\n');
  const v1Coverage = swift.lintestAllWithCoverage({ root: swiftRoot });
  assert.deepEqual(v1Coverage, [{ command: 'swift', args: ['test', '--enable-code-coverage'] }], 'Swift 覆盖率 V1 为 swift test --enable-code-coverage，不需要 atb-lintest（人工作答回填）');
  fs.writeFileSync(path.join(swiftRoot, 'Package.swift'), [
    '// swift-tools-version:5.9',
    'let package = Package(',
    '  dependencies: [ .package(url: "https://example.com/litenvi-swift.git", from: "1.0.0") ],',
    '  targets: [ .plugin(capability: .command(name: "atb-lintest")) ]',
    ')',
  ].join('\n'));
  const v2Coverage = swift.lintestAllWithCoverage({ root: swiftRoot });
  const v2Text = JSON.stringify(v2Coverage);
  assert.ok(v2Text.includes('atb-lintest') && v2Text.includes('--enable-code-coverage'), `声明插件时覆盖率走 V2 插件命令，实际：${v2Text}`);
});

/**
 * 场景：Swift 栈模板——无 lint、testAll 按 V1/V2 切换、testOne 按字面量过滤实参（REQ-20261218-005 SPEC-05/SPEC-07）。
 * 输入：真实 `atb --help` 启动核验；普通 SwiftPM 项目与声明 atb-lintest 插件的项目（Package.swift 落内存卷），测试文件位于声明的 testTarget path 下。
 * 预期：CLI 退出码 0；swift 栈文件没有 lint 模板；V1 testAll 为 swift test、V2 为 swift package --disable-sandbox atb-lintest；testOne 过滤实参为「目标.方法」字面量，不加锚点不转义。
 * 单号：REQ-20261218-005
 */
test('SC-05 Swift 模板按插件声明切换且过滤实参为字面量', async function testSwiftTemplatesSwitchByPluginAndDeriveTarget(t) {
  const plainRoot = f_rootPath('swift-v1');
  const boot = await f_bootAtbEntry(t, plainRoot);
  fs.writeFileSync(path.join(plainRoot, 'Package.swift'), '// swift-tools-version:5.9\nlet package = Package()\n');
  assert.equal(boot.code, 0, `atb --help 应退出码 0（栈目录启动加载不报错，SPEC-10）：${boot.err.slice(-400)}`);
  const swift = await f_loadLintestInfo('swift');
  assert.ok(swift, 'scripts/lib/stack-support/swift/lintest-info.mjs 尚未实现（分析阶段红灯，REQ-20261218-005）');
  assert.ok(swift.lint === undefined || swift.lint === null, 'Swift 栈不提供 lint 模板（SPEC-05 / SPEC-07）');
  assert.deepEqual(swift.testAll({ root: plainRoot }), { command: 'swift', args: ['test'] }, 'V1 全量为 swift test（SPEC-07 Swift）');
  const pluginRoot = f_makeProjectRoot('swift-v2');
  fs.writeFileSync(path.join(pluginRoot, 'Package.swift'), [
    '// swift-tools-version:5.9',
    'let package = Package(',
    '  dependencies: [ .package(url: "https://example.com/litenvi-swift.git", from: "1.0.0") ],',
    '  targets: [',
    '    .plugin(capability: .command(name: "atb-lintest")),',
    '    .testTarget(name: "BoardTests")',
    '  ]',
    ')',
  ].join('\n'));
  assert.deepEqual(
    swift.testAll({ root: pluginRoot }),
    { command: 'swift', args: ['package', '--disable-sandbox', 'atb-lintest'] },
    '声明 atb-lintest 插件时全量为 swift package --disable-sandbox atb-lintest（SPEC-07 Swift）',
  );
  const one = swift.testOne({ root: pluginRoot, file: 'Tests/BoardTests/DemoTests.swift', method: 'demoCaseOne' });
  const filterArg = one.args[one.args.indexOf('--filter') + 1];
  assert.equal(filterArg, 'BoardTests.demoCaseOne', `过滤实参应为「目标.方法」字面量，实际：${JSON.stringify(one.args)}`);
  assert.ok(one.command === 'swift' && one.args[0] === 'test', 'testOne 以 swift test --filter 执行（SPEC-07 Swift）');
});

/**
 * 场景：模板安全约束——方法名正则元字符转义、项目根外文件路径拒绝（REQ-20261218-005 SPEC-12）。
 * 输入：真实 `atb --help` 启动核验；含正则元字符的方法名；指向项目根外的测试文件路径。
 * 预期：CLI 退出码 0；过滤模式为转义后的字面量（^…$ 锚定）；根外路径返回 unavailable 且原因点名项目根。
 * 单号：REQ-20261218-005
 */
test('SC-06 模板转义方法名并拒绝项目根外路径', async function testTemplatesRejectUnsafePathsAndEscapeMethodNames(t) {
  const root = f_rootPath('safe-js');
  const boot = await f_bootAtbEntry(t, root, { scripts: { test: 'npm test' } });
  assert.equal(boot.code, 0, `atb --help 应退出码 0（栈目录启动加载不报错，SPEC-10）：${boot.err.slice(-400)}`);
  const js = await f_loadLintestInfo('js');
  assert.ok(js, 'scripts/lib/stack-support/js/lintest-info.mjs 尚未实现（分析阶段红灯，REQ-20261218-005）');
  const escaped = js.testOne({ root, file: 'scripts/tests/demo.test.mjs', method: 'demoCase(?:.*)$' });
  assert.deepEqual(
    escaped.args[2],
    '^demoCase\\(\\?:\\.\\*\\)\\$$',
    '方法名拼入过滤实参前应转义正则元字符，锚点 ^ $ 不转义（实参下标与 SC-01 确认的 args=[--test,--test-name-pattern,模式,文件] 一致，SPEC-12）',
  );
  const outside = js.testOne({ root, file: '../outside.test.mjs', method: 'demoCaseOne' });
  assert.equal(outside.unavailable, true, '项目根外路径应拒绝执行（SPEC-12）');
  assert.ok(String(outside.reason).includes('项目根'), `拒绝原因应点名项目根，实际：${outside.reason}`);
});
