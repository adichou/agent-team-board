// REQ-20261031-001：经内存 ESLint 命令加载真实项目配置、自研规则与第三方规则。
// 第三方规则仅验证项目接线；尚未实现的角色场景保留明确红灯，不以集成结果冒充完整行为覆盖。
// lite-cmd-eslint 由其他 Agent 开发，本文件只消费其正式命令协议，不提供或替换命令实现。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installEslint } from 'litenvi-node/lite-cmd-eslint.mjs';
import { t_seedNativeConfig, t_runEslint, t_cleanupNativeConfigs } from './native-eslint-fixture.mjs';

// 私有：只复用真实配置和规则的夹具装配，返回源码供用例观测，不封装断言或预期结果。
function f_seedLintProject(repositoryRoot, projectRoot) {
  return t_seedNativeConfig(repositoryRoot, projectRoot);
}

/**
 * 场景：通过真实项目配置单独验证 no-restricted-imports 按原导出名拒绝内部接口导入。
 * 输入：【文件】内存项目装入完整 eslint.config.mjs 与 lint-rules；同一模块提供 _commandContext 和 publicContext，消费文件分别直接导入内部名、改名导入内部名、导入公开名及仅使用同名局部变量。
 * 预期：两种内部导入均由 no-restricted-imports 报 error，不能以其他规则或 fatal 代替；公开导入及无关局部变量零诊断。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-IMPORT-001 内部原名与改名导入均由专用规则拒绝', async function testRestrictedImportsRejectOriginalNamesAndAliases() {
  // 输入：完整项目配置与自研规则仅从排除目录读取，消费源码和依赖夹具写入内存卷。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-restricted-imports';
  const relativeFile = 'scripts/tests/lint/consumer.mjs';
  const consumerFile = path.join(projectRoot, relativeFile);
  const inputs = [
    { name: '直接导入内部名', source: "import { _commandContext } from './fixture.mjs';\nconsole.log(_commandContext);\n", restricted: true },
    { name: '改名导入内部名', source: "import { _commandContext as context } from './fixture.mjs';\nconsole.log(context);\n", restricted: true },
    { name: '具名导入公开接口', source: "import { publicContext } from './fixture.mjs';\nconsole.log(publicContext);\n", restricted: false },
    { name: '改名导入公开接口', source: "import { publicContext as context } from './fixture.mjs';\nconsole.log(context);\n", restricted: false },
    { name: '无关同名局部变量', source: "const _commandContext = 'local';\nconsole.log(_commandContext);\n", restricted: false },
  ];
  liteChildProcess.t_unmock();
  liteFs.t_unmock();
  try {
    liteFs.t_mock({ exclude: [repositoryRoot] });
    liteChildProcess.t_mock();
    t_installEslint();
    f_seedLintProject(repositoryRoot, projectRoot);
    liteFs.mkdirSync(path.dirname(consumerFile), { recursive: true });
    liteFs.writeFileSync(path.join(projectRoot, 'scripts/tests/lint/fixture.mjs'),
      'export const _commandContext = {};\nexport const publicContext = {};\n');
    for (const input of inputs) {
      // 输入：只检查消费文件，依赖模块用于真实来源解析，不将其导出面错误混入导入规则验收。
      liteFs.writeFileSync(consumerFile, input.source);
      const result = (await t_runEslint([relativeFile, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：每种输入均实际检查目标文件，启动或解析失败不能冒充导入禁令生效。
      assert.equal(result.error, undefined, `${input.name}：内存 ESLint 命令应成功启动`);
      assert.equal(result.signal, null, `${input.name}：检查不应被信号终止`);
      assert.equal(result.status, input.restricted ? 1 : 0, `${input.name}：违规应退出 1，合法输入应退出 0；${result.stderr}`);
      assert.equal(result.stderr, '', `${input.name}：不应出现配置或加载错误`);
      const reports = JSON.parse(result.stdout);
      assert.equal(reports.length, 1, `${input.name}：仅应报告指定的消费文件`);
      const report = reports[0];
      assert.equal(report.filePath, consumerFile, `${input.name}：诊断应归属指定的消费文件`);
      assert.equal(report.warningCount, 0, `${input.name}：不应产生警告`);
      assert.ok(report.messages.every(message => !message.fatal), `${input.name}：不能以解析 fatal 代替规则检查`);

      // 预期 2：直接与改名导入都按原导出名命中专用规则，其他规则的诊断不能替代该证据。
      const restrictedMessages = report.messages.filter(message => message.ruleId === 'no-restricted-imports');
      assert.equal(restrictedMessages.length, input.restricted ? 1 : 0, `${input.name}：no-restricted-imports 应按原导出名给出明确结果`);
      for (const message of restrictedMessages) {
        assert.equal(message.severity, 2, `${input.name}：内部导入应作为 error 报告`);
        assert.equal(message.line, 1, `${input.name}：应定位到第一行导入语句`);
        assert.ok(Number.isInteger(message.column) && message.column > 0, `${input.name}：应提供有效诊断列号`);
        assert.match(message.message, /_commandContext/, `${input.name}：诊断应指出原始内部导出名`);
      }

      // 预期 3：公开导入和无关局部变量不得被其他规则误报。
      if (!input.restricted) {
        assert.deepEqual(report.messages, [], `${input.name}：合法对照应零诊断`);
        assert.equal(report.errorCount, 0, `${input.name}：合法对照错误数应为零`);
      }
    }
  } finally {
    t_cleanupNativeConfigs();
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  }
});

/**
 * 场景：真实 Playwright 插件在本项目配置中执行等待、固定睡眠及 force 检查，不增加第三方薄代理。
 * 输入：【文件】内存 helper 分别包含 fixture.page.waitForTimeout、未等待 page.click、未等待异步 expect、force 点击及合法 await/return/Promise.all、普通 force 数据。
 * 预期：四个违规输入由指定 playwright 规则报 error；合法输入零诊断；不以配置 fatal 或自研规则诊断冒充插件启用。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-PLUGIN-001 Playwright 真实规则直接参与项目检查', async function testPlaywrightPluginUsesRealProjectConfiguration() {
  // 输入：片段只作为静态输入，不启动浏览器、不等待真实时间，也不模拟插件诊断。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-playwright-plugin';
  const relativeFile = 'scripts/tests/lint/helper.mjs';
  const file = path.join(projectRoot, relativeFile);
  const inputs = [
    { name: 'fixture 页面固定睡眠', source: 'export async function checkPage(fixture) { await fixture.page.waitForTimeout(10); }', rule: 'playwright/no-wait-for-timeout' },
    { name: '页面操作未等待', source: "export async function checkPage(page) { page.click('button'); }", rule: 'playwright/missing-playwright-await' },
    { name: '异步断言未等待', source: "import { expect } from '@playwright/test';\nexport function checkPage(page) { expect(page.locator('button')).toBeVisible(); }", rule: 'playwright/missing-playwright-await' },
    { name: '强制点击', source: "export async function checkPage(page) { await page.locator('button').click({ force: true }); }", rule: 'playwright/no-force-option' },
    { name: '正常等待与条件等待', source: "export async function checkPage(page) { await page.click('button'); await page.waitForSelector('button'); }", rule: null },
    { name: '返回异步操作', source: "export function checkPage(page) { return page.click('button'); }", rule: null },
    { name: '聚合等待', source: "export async function checkPage(page) { await Promise.all([page.click('button'), page.waitForResponse('**/api')]); }", rule: null },
    { name: '普通 force 数据', source: 'export const settings = { force: true };', rule: null },
  ];
  liteChildProcess.t_unmock();
  liteFs.t_unmock();
  try {
    liteFs.t_mock({ exclude: [repositoryRoot] });
    liteChildProcess.t_mock();
    t_installEslint();
    f_seedLintProject(repositoryRoot, projectRoot);
    liteFs.mkdirSync(path.dirname(file), { recursive: true });
    for (const input of inputs) {
      liteFs.writeFileSync(file, input.source);
      const result = (await t_runEslint([relativeFile, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：直接执行真实插件；违规失败、合法通过，且只有指定 helper 进入报告。
      assert.equal(result.status, input.rule ? 1 : 0, `${input.name} 应由实际插件配置决定：${result.stderr}`);
      assert.equal(result.stderr, '', `${input.name} 不应导致 npm 插件加载或执行错误`);
      const reports = JSON.parse(result.stdout);
      assert.equal(reports.length, 1, `${input.name} 应实际检查指定 helper`);
      const report = reports[0];
      assert.equal(report.filePath, file, `${input.name} 诊断应归属内存 helper`);
      assert.equal(report.warningCount, 0, `${input.name} 不应产生警告`);
      assert.ok(report.messages.every(message => !message.fatal), `${input.name} 不能以 fatal 冒充插件规则生效`);

      // 预期 2：错误须来自配置中的第三方规则，合法 Promise 使用与普通数据不误报。
      if (input.rule) {
        const messages = report.messages.filter(message => message.ruleId === input.rule);
        assert.equal(messages.length, 1, `${input.name} 应由 ${input.rule} 给出一条明确诊断`);
        assert.equal(messages[0].severity, 2, `${input.name} 应按 error 启用`);
        assert.ok(messages[0].line > 0 && messages[0].column > 0, `${input.name} 应提供有效位置`);
      } else {
        assert.deepEqual(report.messages, [], `${input.name} 不应被插件或自研规则误报`);
      }
    }
  } finally {
    t_cleanupNativeConfigs();
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  }
});

// 共同检查：文件归类与运行环境。

/**
 * 场景：以本项目完整配置从内存 eslint 命令入口检查各类受管文件，逐个引入违规后再恢复。
 * 输入：【文件】真实 eslint.config.mjs 与完整 lint-rules 源码载入内存；生产、页面、工具、测试的 js/mjs/cjs 及根 package.json 共 9 个目标。
 *        JavaScript 分别追加 finally return 违规，package.json 的 version 分别由 1.0.0 改为 not-semver；每次只有一个目标违规。
 * 预期：合法基线和全部修复后退出 0、零诊断，9 个目标均在报告中；各次违规退出 1，只有对应文件报告指定规则的错误及有效位置，不能以 fatal 冒充检出。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-001 受管代码和依赖清单进入检查', async function testRoleManagedJavaScriptAndManifestAreChecked() {
  // 输入：只从真实仓库读取完整配置及本项目规则源码，业务夹具、变更和检查均留在内存卷。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-001';
  const script = 'globalThis.lintRoleFixture = 1;\n';
  const manifest = { name: 'lint-role-fixture', version: '1.0.0', type: 'module', private: true };
  const testSource = `import assert from 'node:assert/strict';
import { test } from 'node:test';

/**
 * 场景：读取固定输入并核对值。
 * 输入：【文件】JSON 字符串的 value 为 1。
 * 预期：解析结果的 value 为 1。
 * 单号：REQ-20261031-001
 */
test('合法测试夹具', function testFixtureValue() {
  // 输入：解析固定 JSON，不等待真实时间或触发业务入口。
  const value = JSON.parse('{"value":1}');
  // 预期 1：解析结果与固定输入一致。
  assert.equal(value.value, 1, '合法夹具应保留输入的 value 值');
});
`;
  const unsafeFinally = `function f_overrideFailure() {
  try {
    return 1;
  } finally {
    return 2;
  }
}
`;
  const argv = ['.', '--max-warnings', '0', '--format', 'json'];
  liteChildProcess.t_unmock();
  liteFs.t_unmock();
  try {
    liteFs.t_mock({ exclude: [repositoryRoot] });
    liteChildProcess.t_mock();
    t_installEslint();
    const sources = f_seedLintProject(repositoryRoot, projectRoot);
    const targets = [
      { file: 'scripts/entry.mjs', source: script, rule: 'no-unsafe-finally' },
      { file: 'scripts/web/view.js', source: script, rule: 'no-unsafe-finally' },
      { file: 'scripts/legacy.cjs', source: script, rule: 'no-unsafe-finally' },
      { file: 'lint-rules/sample.mjs', source: script, rule: 'no-unsafe-finally' },
      { file: 'eslint.config.mjs', source: sources.get('eslint.config.mjs'), rule: 'no-unsafe-finally' },
      { file: 'scripts/tests/lint/case.test.mjs', source: testSource, rule: 'no-unsafe-finally' },
      { file: 'scripts/tests/lint/helper.js', source: script, rule: 'no-unsafe-finally' },
      { file: 'scripts/tests/lint/helper.cjs', source: script, rule: 'no-unsafe-finally' },
      { file: 'package.json', source: `${JSON.stringify(manifest, null, 2)}\n`, rule: 'package-json/valid-version' },
    ];
    for (const target of targets) sources.set(target.file, target.source);
    for (const [relative, source] of sources) {
      const destination = path.join(projectRoot, relative);
      liteFs.mkdirSync(path.dirname(destination), { recursive: true });
      liteFs.writeFileSync(destination, source);
    }
    const baseline = (await t_runEslint(argv, { cwd: projectRoot, encoding: 'utf8' }));
    const violations = [];
    // 每次只修改一个目标；finally 中恢复原始夹具，配置文件本身也作为受检目标。
    for (const target of targets) {
      const destination = path.join(projectRoot, target.file);
      try {
        const invalid = target.file === 'package.json'
          ? `${JSON.stringify({ ...manifest, version: 'not-semver' }, null, 2)}\n`
          : `${target.source}\n${unsafeFinally}`;
        liteFs.writeFileSync(destination, invalid);
        const result = (await t_runEslint(argv, { cwd: projectRoot, encoding: 'utf8' }));
        violations.push({ target, result });
      } finally {
        liteFs.writeFileSync(destination, target.source);
      }
    }
    const recovered = (await t_runEslint(argv, { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：真实命令能够加载项目配置并给出合法基线，fatal 或启动失败不能冒充违规检出。
    assert.equal(baseline.error, undefined, '合法基线的内存 eslint 命令应成功启动');
    assert.equal(baseline.signal, null, '合法基线的内存 eslint 命令不应被信号终止');
    assert.equal(baseline.status, 0, `合法基线应通过真实项目配置检查，不能返回配置 fatal：${baseline.stderr}`);
    assert.equal(baseline.stderr, '', '合法基线不应输出配置或执行错误');
    const cleanResults = JSON.parse(baseline.stdout);
    assert.ok(Array.isArray(cleanResults), '合法基线的 JSON formatter 应返回文件报告数组');
    for (const target of targets) {
      const report = cleanResults.find(result => result.filePath === path.join(projectRoot, target.file));
      assert.ok(report, `合法基线应实际检查受管文件 ${target.file}，不能因扩展名或角色漏检`);
    }
    assert.ok(cleanResults.length >= targets.length, '合法基线报告应包含全部 9 个受管目标及实际加载的规则源码');
    for (const report of cleanResults) {
      assert.deepEqual(report.messages, [], `${report.filePath} 的合法基线不应产生诊断`);
      assert.equal(report.errorCount, 0, `${report.filePath} 的合法基线错误数应为零`);
      assert.equal(report.warningCount, 0, `${report.filePath} 的合法基线警告数应为零`);
    }

    // 预期 2：9 次独立违规分别报告目标文件、适用规则和位置，其余受检文件仍保持合法。
    assert.equal(violations.length, 9, '生产、页面、工具、测试、配置和清单应完成 9 次独立违规检查');
    for (const { target, result } of violations) {
      assert.equal(result.error, undefined, `${target.file} 的违规检查应成功启动内存命令`);
      assert.equal(result.signal, null, `${target.file} 的违规检查不应被信号终止`);
      assert.equal(result.status, 1, `${target.file} 应以规则错误退出 1，不能用配置 fatal 代替：${result.stderr}`);
      assert.equal(result.stderr, '', `${target.file} 的违规应通过规则诊断输出，而非配置或执行错误`);
      const reports = JSON.parse(result.stdout);
      assert.deepEqual(reports.map(report => report.filePath).sort(), cleanResults.map(report => report.filePath).sort(),
        `${target.file} 的单文件违规不应改变受管文件检查范围`);
      const failedReports = reports.filter(report => report.messages.length > 0);
      assert.equal(failedReports.length, 1, `${target.file} 的单文件违规只能使该文件报告错误`);
      const report = failedReports[0];
      assert.equal(report.filePath, path.join(projectRoot, target.file), `${target.file} 的违规应归属真实目标路径`);
      assert.equal(report.errorCount, 1, `${target.file} 应恰好报告一个预设错误`);
      assert.equal(report.warningCount, 0, `${target.file} 不应附带其他警告`);
      assert.equal(report.messages.length, 1, `${target.file} 应只产生一条预设规则诊断`);
      const message = report.messages[0];
      assert.equal(message.ruleId, target.rule, `${target.file} 应由 ${target.rule} 检出，不能以解析失败冒充`);
      assert.equal(message.severity, 2, `${target.file} 的违规应以 error 级别报告`);
      assert.notEqual(message.fatal, true, `${target.file} 的违规应为规则错误而非 fatal`);
      assert.ok(Number.isInteger(message.line) && message.line > 0, `${target.file} 的诊断应包含有效行号`);
      assert.ok(Number.isInteger(message.column) && message.column > 0, `${target.file} 的诊断应包含有效列号`);
      assert.ok(typeof message.message === 'string' && message.message.trim().length > 0, `${target.file} 的诊断应说明违规原因`);
    }

    // 预期 3：恢复所有夹具后再次通过，结果与初始基线一致，检查本身不改写文件。
    assert.equal(recovered.error, undefined, '修复后的内存 eslint 命令应成功启动');
    assert.equal(recovered.status, 0, `全部恢复后应重新通过检查：${recovered.stderr}`);
    assert.equal(recovered.stderr, '', '全部恢复后不应有配置或执行错误');
    assert.deepEqual(JSON.parse(recovered.stdout), cleanResults, '恢复后报告应与合法基线完全一致');
    for (const [relative, source] of sources) {
      assert.equal(liteFs.readFileSync(path.join(projectRoot, relative), 'utf8'), source,
        `${relative} 的完整源码应保持原样，lint 不应改写配置、规则或业务夹具`);
    }
  } finally {
    t_cleanupNativeConfigs();
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  }
});

/**
 * 场景：排除路径不被递归审计，通过公开检查入口验证。
 * 输入：【文件】node_modules、coverage、output、agent-team-board/data、agent-team-board/runtime 及相邻仓库放入同样的违规内容；scripts/entry.mjs 放入一个受管违规。
 * 预期：只报告 scripts/entry.mjs 的受管违规；不递归检查依赖、生成产物、用户数据、运行数据或相邻仓库，不把 Shell、HTML、CSS 当 JavaScript 检查。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-002 排除路径不被递归审计', function testRoleExcludedPathsAreNotRecursivelyAudited() {
  // 输入：【文件】node_modules、coverage、output、agent-team-board/data、agent-team-board/runtime 及相邻仓库放入同样的违规内容；scripts/entry.mjs 放入一个受管违规。
  // 实施机制：对比公开检查入口返回的文件清单和诊断目标，不通过整目录豁免掩盖受管源码。
  // 预期 1：只报告 scripts/entry.mjs 的受管违规；不递归检查依赖、生成产物、用户数据、运行数据或相邻仓库，不把 Shell、HTML、CSS 当 JavaScript 检查。
  assert.ok(false, 'SC-LINT-ROLE-002 尚未实现行为验证：排除路径不被递归审计');
});

/**
 * 场景：角色由路径确定而非文件名，通过公开检查入口验证。
 * 输入：【文件】scripts/mock-helper.mjs、lint-rules/mock-helper.mjs、scripts/tests/example.test.mjs、scripts/tests/helper.mjs 分别消费同一 t_ 接口；另准备公开接口对照。
 * 预期：生产和工具文件消费 t_ 报错；测试用例与 helper 消费 t_ 放行；公开接口全部放行，mock/helper 名称不改变权限。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-003 角色由路径确定而非文件名', function testRolePathsDetermineCallerPermissions() {
  // 输入：【文件】scripts/mock-helper.mjs、lint-rules/mock-helper.mjs、scripts/tests/example.test.mjs、scripts/tests/helper.mjs 分别消费同一 t_ 接口；另准备公开接口对照。
  // 实施机制：使用统一路径登记确定角色，并通过相同输入的实际检查结果验证分类。
  // 预期 1：生产和工具文件消费 t_ 报错；测试用例与 helper 消费 t_ 放行；公开接口全部放行，mock/helper 名称不改变权限。
  assert.ok(false, 'SC-LINT-ROLE-003 尚未实现行为验证：角色由路径确定而非文件名');
});

/**
 * 场景：新增未知文件与跨角色移动不能漏检，通过公开检查入口验证。
 * 输入：【文件】新增未登记的 extras/new.mjs；把使用 t_ 的 scripts/tests/helper.mjs 移至 scripts/helper.mjs；分别新增 case.test.mjs、case.test.js、case.test.cjs。
 * 预期：未知路径提示明确角色；移至生产路径后 t_ 消费被拒绝；.test.mjs 可被测试命令发现，其余后缀在未扩展发现规则前报错。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-004 新增未知文件与跨角色移动不能漏检', function testRoleNewAndMovedFilesAreReclassified() {
  // 输入：【文件】新增未登记的 extras/new.mjs；把使用 t_ 的 scripts/tests/helper.mjs 移至 scripts/helper.mjs；分别新增 case.test.mjs、case.test.js、case.test.cjs。
  // 实施机制：重新枚举并按新路径分类，联合检查入口与测试发现入口验证，不能复用移动前角色。
  // 预期 1：未知路径提示明确角色；移至生产路径后 t_ 消费被拒绝；.test.mjs 可被测试命令发现，其余后缀在未扩展发现规则前报错。
  assert.ok(false, 'SC-LINT-ROLE-004 尚未实现行为验证：新增未知文件与跨角色移动不能漏检');
});

/**
 * 场景：模块体系与 Node 和浏览器环境匹配，通过公开检查入口验证。
 * 输入：【文件】合法 Node ESM、CommonJS、浏览器传统脚本和已登记 UMD 双入口；另准备与实际环境冲突的模块语法或全局引用。
 * 预期：四类合法环境均可检查且零误报；冲突写法定位到实际文件，传统脚本不因套用 ESM 解析模式被误伤。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-005 模块体系与 Node 和浏览器环境匹配', function testRoleRuntimeModuleModesAreRespected() {
  // 输入：【文件】合法 Node ESM、CommonJS、浏览器传统脚本和已登记 UMD 双入口；另准备与实际环境冲突的模块语法或全局引用。
  // 实施机制：flat config 按路径设置 sourceType 和 globals，以真实检查结果验证配置生效。
  // 预期 1：四类合法环境均可检查且零误报；冲突写法定位到实际文件，传统脚本不因套用 ESM 解析模式被误伤。
  assert.ok(false, 'SC-LINT-ROLE-005 尚未实现行为验证：模块体系与 Node 和浏览器环境匹配');
});

// 共同检查：定义、权限与来源归因。

/**
 * 场景：通过公开检查入口，按接口当前实际引用位置判定访问级别。
 * 输入：【文件】lint-rules/provider.mjs 的方法分别仅在本文件、同包其他生产文件、测试文件和已登记的相邻 litenvi-node 包生产文件中调用；每类各有正确及错误分级，全部为独立静态快照。
 * 预期：四类分别要求 f_、pkg_、t_ 和公开接口；正确分级零诊断，错误分级定位定义并说明所需级别；不覆盖接口级别变更流程。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-059 接口级别由当前实际引用位置决定', async function testRoleAccessLevelsFollowCurrentCallSites() {
  // 输入：每个快照重新装配内存卷，使用真实项目配置；不会在同一接口上逐步变更调用位置或级别。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-access-levels';
  const provider = 'lint-rules/provider.mjs';
  const scenarios = [
    { name: '仅本文件使用', location: 'file', expected: 'f_', correct: 'f_calculate', incorrect: 'calculate' },
    { name: '同包跨文件生产调用', location: 'package', expected: 'pkg_', correct: 'pkg_calculate', incorrect: 'calculate' },
    { name: '仅测试文件调用', location: 'test', expected: 't_', correct: 't_calculate', incorrect: 'calculate' },
    { name: '跨包生产调用', location: 'public', expected: '公开', correct: 'calculate', incorrect: 't_calculate' },
  ];
  const observations = [];
  try {
    for (const scenario of scenarios) {
      for (const valid of [true, false]) {
        liteChildProcess.t_unmock();
        liteFs.t_unmock();
        liteFs.t_mock({ exclude: [repositoryRoot] });
        liteChildProcess.t_mock();
        t_installEslint();
        f_seedLintProject(repositoryRoot, projectRoot);
        const name = valid ? scenario.correct : scenario.incorrect;
        const access = name.startsWith('f_') ? '私有' : name.startsWith('pkg_') ? '内部' : name.startsWith('t_') ? '测试专用' : '外部';
        const declaration = `// ${access}：计算并返回固定结果。\n${scenario.location === 'file' ? '' : 'export '}function ${name}() { return 2; }\n`;
        liteFs.writeFileSync(path.join(projectRoot, provider),
          declaration + (scenario.location === 'file' ? `console.log(${name}());\n` : ''));
        const targets = [provider];
        if (scenario.location !== 'file') {
          const consumer = scenario.location === 'test' ? 'scripts/tests/lint/consumer.test.mjs'
            : scenario.location === 'public' ? '../litenvi-node/consumer.mjs' : 'scripts/lib/consumer.mjs';
          const consumerPath = path.join(projectRoot, consumer);
          const specifier = path.relative(path.dirname(consumerPath), path.join(projectRoot, provider)).split(path.sep).join('/');
          liteFs.mkdirSync(path.dirname(consumerPath), { recursive: true });
          liteFs.writeFileSync(consumerPath, `import { ${name} as run } from '${specifier.startsWith('.') ? specifier : `./${specifier}`}';\nconsole.log(run());\n`);
          // 已登记相邻包只提供真实引用关系，不作为本项目源码递归审计。
          if (scenario.location !== 'public') targets.push(consumer);
        }
        const result = (await t_runEslint([...targets, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
        observations.push({ scenario, valid, name, result });
      }
    }

    // 预期 1：八个独立快照均真实执行检查，配置或解析失败不能替代访问级别判断。
    assert.equal(observations.length, 8, '四类当前引用位置均应执行正确和错误分级两个快照');
    for (const { scenario, valid, name, result } of observations) {
      const label = `${scenario.name}，声明 ${name}，要求 ${scenario.expected}`;
      assert.equal(result.error, undefined, `${label}：内存 ESLint 命令应成功启动`);
      assert.equal(result.stderr, '', `${label}：不应发生配置加载错误`);
      const reports = JSON.parse(result.stdout);
      assert.ok(reports.some(report => report.filePath === path.join(projectRoot, provider)), `${label}：定义文件必须实际进入检查`);
      assert.ok(reports.every(report => report.messages.every(message => !message.fatal)), `${label}：不能以解析失败代替分级诊断`);

      // 预期 2：根据当前引用位置接受正确级别，拒绝错误级别，既检测过宽也检测过窄。
      assert.equal(result.status, valid ? 0 : 1, `${label}：正确分级应通过，错误分级应阻断；实际报告：${result.stdout}`);
      const messages = reports.flatMap(report => report.messages);
      if (valid) {
        assert.deepEqual(messages, [], `${label}：正确分级及其真实调用方应零诊断`);
      } else {
        const definition = reports.find(report => report.filePath === path.join(projectRoot, provider));
        const diagnostic = definition.messages.find(message => message.ruleId?.startsWith('atb/')
          && message.message.includes(name) && message.message.includes(scenario.expected));
        assert.ok(diagnostic, `${label}：自研规则应在定义处指出接口名称和按当前引用所需的级别`);
        assert.equal(diagnostic.severity, 2, `${label}：错误分级应按 error 报告`);
        assert.equal(diagnostic.line, 2, `${label}：诊断应定位到方法定义行`);
        assert.ok(diagnostic.column > 0, `${label}：诊断应提供有效列号`);
      }
    }
  } finally {
    t_cleanupNativeConfigs();
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  }
});

/**
 * 场景：未导出实现须明确文件私有，通过公开检查入口验证。
 * 输入：【文件】同一模块中未导出的 helper 函数和对象绑定，以及使用 f_ 的合法对照；另有经默认对象导出可达的公开方法。
 * 预期：未导出实现未用 f_ 报错；正确私有定义放行；经对象导出可达的方法不被误判为未导出实现。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-006 未导出实现须明确文件私有', function testRolePrivateDefinitionsRequireFileScopePrefix() {
  // 输入：【文件】同一模块中未导出的 helper 函数和对象绑定，以及使用 f_ 的合法对照；另有经默认对象导出可达的公开方法。
  // 实施机制：关联声明、对象成员和实际导出关系，不仅查看声明节点是否带 export。
  // 预期 1：未导出实现未用 f_ 报错；正确私有定义放行；经对象导出可达的方法不被误判为未导出实现。
  assert.ok(false, 'SC-LINT-ROLE-006 尚未实现行为验证：未导出实现须明确文件私有');
});

/**
 * 场景：文件私有实现不得经不同导出形式泄漏，通过公开检查入口验证。
 * 输入：【文件】将 f_ 函数分别直接导出、先定义后导出、挂入默认对象、经对象成员或再导出暴露，并准备 CommonJS 同类输入及正确私有对照。
 * 预期：每种直接或间接暴露均报错；仅在定义文件内使用 f_ 不报错。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-007 文件私有实现不得经不同导出形式泄漏', function testRolePrivateExportsAreRejectedInEveryForm() {
  // 输入：【文件】将 f_ 函数分别直接导出、先定义后导出、挂入默认对象、经对象成员或再导出暴露，并准备 CommonJS 同类输入及正确私有对照。
  // 实施机制：自定义导出关系与前缀边界检查共同追踪实际可达接口。
  // 预期 1：每种直接或间接暴露均报错；仅在定义文件内使用 f_ 不报错。
  assert.ok(false, 'SC-LINT-ROLE-007 尚未实现行为验证：文件私有实现不得经不同导出形式泄漏');
});

/**
 * 场景：权限分类注释与实际级别一致，通过公开检查入口验证。
 * 输入：【文件】f_ 私有、pkg_ 内部、t_ 测试专用、公开接口外部四类正确注释；另准备缺失分类及前缀、注释或导出矛盾的输入。
 * 预期：四种正确分类均放行；缺失或矛盾均报错；调用点无需重复分类注释。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-008 权限分类注释与实际级别一致', function testRoleAccessCommentsMatchDeclaredPermissions() {
  // 输入：【文件】f_ 私有、pkg_ 内部、t_ 测试专用、公开接口外部四类正确注释；另准备缺失分类及前缀、注释或导出矛盾的输入。
  // 实施机制：权限注释规则与声明、实际导出及调用方权限联合判断，并在真实受管文件中启用。
  // 预期 1：四种正确分类均放行；缺失或矛盾均报错；调用点无需重复分类注释。
  assert.ok(false, 'SC-LINT-ROLE-008 尚未实现行为验证：权限分类注释与实际级别一致');
});

/**
 * 场景：允许提供测试接口但禁止公开别名，通过公开检查入口验证。
 * 输入：【文件】库实现合法定义并导出 t_reset；另以 reset 别名、默认对象成员或再导出暴露同一测试接口；生产调用方消费 t_reset。
 * 预期：合法提供 t_ 接口放行；公开别名及生产消费报错，不因实现文件本身定义 t_ 就把整份模块封禁。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-009 允许提供测试接口但禁止公开别名', function testRoleTestApiDefinitionsDoNotPermitPublicAliases() {
  // 输入：【文件】库实现合法定义并导出 t_reset；另以 reset 别名、默认对象成员或再导出暴露同一测试接口；生产调用方消费 t_reset。
  // 实施机制：区分接口定义与消费，传播别名和导出来源，权限不由当前外部调用数量推断。
  // 预期 1：合法提供 t_ 接口放行；公开别名及生产消费报错，不因实现文件本身定义 t_ 就把整份模块封禁。
  assert.ok(false, 'SC-LINT-ROLE-009 尚未实现行为验证：允许提供测试接口但禁止公开别名');
});

/**
 * 场景：普通数据和协议成员不被前缀误伤，通过公开检查入口验证。
 * 输入：【文件】普通字符串、数据键、局部同名对象、遮蔽导入绑定和登记的原生协议成员；另用同名别名转发真实受限接口。
 * 预期：无关名称和合法协议成员零误报；转发真实受限接口仍按来源和权限报错。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-010 普通数据和协议成员不被前缀误伤', function testRoleUnrelatedNamesAndProtocolMembersAreAccepted() {
  // 输入：【文件】普通字符串、数据键、局部同名对象、遮蔽导入绑定和登记的原生协议成员；另用同名别名转发真实受限接口。
  // 实施机制：按作用域绑定和协议职责归因，不把前缀或成员名称当全文禁词。
  // 预期 1：无关名称和合法协议成员零误报；转发真实受限接口仍按来源和权限报错。
  assert.ok(false, 'SC-LINT-ROLE-010 尚未实现行为验证：普通数据和协议成员不被前缀误伤');
});

/**
 * 场景：各模块加载形式执行同一权限，通过公开检查入口验证。
 * 输入：【文件】对同一公开接口和受限接口分别使用静态 import、动态 import、require、createRequire 及可解析加载别名。
 * 预期：合法来源的公开访问放行；每种加载形式的越权均报错；局部同名 require 函数不被误当模块加载器。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-011 各模块加载形式执行同一权限', function testRoleLoadersPreserveSourcePermissions() {
  // 输入：【文件】对同一公开接口和受限接口分别使用静态 import、动态 import、require、createRequire 及可解析加载别名。
  // 实施机制：解析真实加载器绑定及目标，统一进入来源与权限检查，不执行被测模块求值。
  // 预期 1：合法来源的公开访问放行；每种加载形式的越权均报错；局部同名 require 函数不被误当模块加载器。
  assert.ok(false, 'SC-LINT-ROLE-011 尚未实现行为验证：各模块加载形式执行同一权限');
});

/**
 * 场景：别名解构及返回句柄不能放宽权限，通过公开检查入口验证。
 * 输入：【文件】受限接口经改名导入、局部别名、解构、静态字符串和可解析常量属性、可选链及 mgr.command 返回句柄访问；另有公开与测试角色 t_ 合法对照。
 * 预期：每种适用的越权形态均报错；合法对照无误报；读取后转存或传参无需等到实际调用才被识别。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-012 别名解构及返回句柄不能放宽权限', function testRoleAliasesAndReturnedHandlesPreservePermissions() {
  // 输入：【文件】受限接口经改名导入、局部别名、解构、静态字符串和可解析常量属性、可选链及 mgr.command 返回句柄访问；另有公开与测试角色 t_ 合法对照。
  // 实施机制：复用作用域与来源传播，并按已知公共 API 契约传播返回句柄来源。
  // 预期 1：每种适用的越权形态均报错；合法对照无误报；读取后转存或传参无需等到实际调用才被识别。
  assert.ok(false, 'SC-LINT-ROLE-012 尚未实现行为验证：别名解构及返回句柄不能放宽权限');
});

/**
 * 场景：真实路径与软链决定包归属，通过公开检查入口验证。
 * 输入：【文件】ATB 根包不同子目录互访、相邻包内部接口、指向包外模块的软链及再导出入口。
 * 预期：同包生产调用 pkg_ 放行；包外 pkg_ 拒绝；测试调用同包 pkg_ 仍拒绝；软链不能把包外模块变成同包。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-013 真实路径与软链决定包归属', function testRoleRealPathsDeterminePackageBoundaries() {
  // 输入：【文件】ATB 根包不同子目录互访、相邻包内部接口、指向包外模块的软链及再导出入口。
  // 实施机制：目标按 realpath 规范化后与登记包根比对，子目录不隐式成为独立包。
  // 预期 1：同包生产调用 pkg_ 放行；包外 pkg_ 拒绝；测试调用同包 pkg_ 仍拒绝；软链不能把包外模块变成同包。
  assert.ok(false, 'SC-LINT-ROLE-013 尚未实现行为验证：真实路径与软链决定包归属');
});

/**
 * 场景：登记动态入口中的静态脚本同样受检，通过公开检查入口验证。
 * 输入：【文件】已登记执行入口接收可静态确定的合法脚本、受限接口违规脚本和不可确定的动态脚本；另准备相同文字的普通数据字符串。
 * 预期：合法脚本放行；违规脚本给出可映射位置；受限动态内容无法确认时明确报错并提示改写；普通数据字符串不被当作代码。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-014 登记动态入口中的静态脚本同样受检', function testRoleRegisteredExecutionPayloadsAreChecked() {
  // 输入：【文件】已登记执行入口接收可静态确定的合法脚本、受限接口违规脚本和不可确定的动态脚本；另准备相同文字的普通数据字符串。
  // 实施机制：按已登记入口解析静态脚本并保留位置映射，不承诺识别任意运行时生成代码或执行源码求值。
  // 预期 1：合法脚本放行；违规脚本给出可映射位置；受限动态内容无法确认时明确报错并提示改写；普通数据字符串不被当作代码。
  assert.ok(false, 'SC-LINT-ROLE-014 尚未实现行为验证：登记动态入口中的静态脚本同样受检');
});

// 共同检查：依赖、无用代码与失败传播。

/**
 * 场景：所有代码角色禁止通配符导入，通过公开检查入口验证。
 * 输入：【文件】生产、工具、用例和 helper 分别对本地、内置、第三方模块使用 import * as；以具名、改名、合法默认导入及字符串星号为对照。
 * 预期：所有 ImportNamespaceSpecifier 均报错；合法导入和普通星号零误报。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-015 所有代码角色禁止通配符导入', function testRoleNamespaceImportsAreRejected() {
  // 输入：【文件】生产、工具、用例和 helper 分别对本地、内置、第三方模块使用 import * as；以具名、改名、合法默认导入及字符串星号为对照。
  // 实施机制：对三类代码角色统一启用 AST 选择器，不用源码全文正则。
  // 预期 1：所有 ImportNamespaceSpecifier 均报错；合法导入和普通星号零误报。
  assert.ok(false, 'SC-LINT-ROLE-015 尚未实现行为验证：所有代码角色禁止通配符导入');
});

/**
 * 场景：各角色的未声明依赖均报错，通过公开检查入口验证。
 * 输入：【文件】生产、工具和测试分别导入未声明第三方包 missing-lib，以及内置 node:path 和已合法声明的包。
 * 预期：未声明第三方依赖全部被检出；内置模块与合法声明零误报。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-016 各角色的未声明依赖均报错', function testRoleUndeclaredDependenciesAreRejected() {
  // 输入：【文件】生产、工具和测试分别导入未声明第三方包 missing-lib，以及内置 node:path 和已合法声明的包。
  // 实施机制：将归一化导入来源与 package.json 联查，不能只校验依赖字段格式。
  // 预期 1：未声明第三方依赖全部被检出；内置模块与合法声明零误报。
  assert.ok(false, 'SC-LINT-ROLE-016 尚未实现行为验证：各角色的未声明依赖均报错');
});

/**
 * 场景：依赖循环与已明确分层方向可检查，通过公开检查入口验证。
 * 输入：【文件】本地 A→B→A、A→B→C→A、A→B→C 合法无环链；在隔离配置明确登记允许层次后准备反向依赖。
 * 预期：两类循环及已登记反向依赖报错并指出关系；无环合法链放行；未确认分层不被宣称已有验收结论。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-017 依赖循环与已明确分层方向可检查', function testRoleDependencyCyclesAndKnownLayersAreChecked() {
  // 输入：【文件】本地 A→B→A、A→B→C→A、A→B→C 合法无环链；在隔离配置明确登记允许层次后准备反向依赖。
  // 实施机制：解析本地依赖图，以访问集合终止循环，止于第三方边界；分层取值来自明确登记。
  // 预期 1：两类循环及已登记反向依赖报错并指出关系；无环合法链放行；未确认分层不被宣称已有验收结论。
  assert.ok(false, 'SC-LINT-ROLE-017 尚未实现行为验证：依赖循环与已明确分层方向可检查');
});

/**
 * 场景：未使用绑定与无效语句被检出，通过公开检查入口验证。
 * 输入：【文件】未使用导入、变量、局部函数、无效表达式和不可达语句；将未使用变量改成下划线名称并加入假引用作为评审反例。
 * 预期：可识别无用代码均报错；下划线改名不绕过检查；假引用不被验收为有效修复。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-018 未使用绑定与无效语句被检出', function testRoleUnusedCodeCannotBeHiddenByRenaming() {
  // 输入：【文件】未使用导入、变量、局部函数、无效表达式和不可达语句；将未使用变量改成下划线名称并加入假引用作为评审反例。
  // 实施机制：启用适用核心规则，不配置下划线整体忽略；虚假引用的语义由评审核对。
  // 预期 1：可识别无用代码均报错；下划线改名不绕过检查；假引用不被验收为有效修复。
  assert.ok(false, 'SC-LINT-ROLE-018 尚未实现行为验证：未使用绑定与无效语句被检出');
});

/**
 * 场景：必要初始化与副作用不能误删，通过公开检查入口验证。
 * 输入：【文件】副作用 import、真实初始化调用、返回值未使用但有副作用的调用，并准备无效表达式对照。
 * 预期：必要副作用及有效调用放行，无效表达式报错；未使用返回值不等同于调用无用。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-019 必要初始化与副作用不能误删', function testRoleNecessarySideEffectsArePreserved() {
  // 输入：【文件】副作用 import、真实初始化调用、返回值未使用但有副作用的调用，并准备无效表达式对照。
  // 实施机制：通过公开检查入口核对规则结果，副作用正确性继续由实际行为测试验证。
  // 预期 1：必要副作用及有效调用放行，无效表达式报错；未使用返回值不等同于调用无用。
  assert.ok(false, 'SC-LINT-ROLE-019 尚未实现行为验证：必要初始化与副作用不能误删');
});

/**
 * 场景：吞错与 finally 覆盖失败被检出，通过公开检查入口验证。
 * 输入：【文件】空 catch、仅注释 catch、空 Promise.catch 回调和 finally return 覆盖失败；以明确预期失败断言和必要清理为对照。
 * 预期：可识别吞错及 finally 覆盖均报错；合法错误断言与清理不误报，运行时真实失败仍向外传播。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-020 吞错与 finally 覆盖失败被检出', function testRoleSwallowedErrorsAndUnsafeFinallyAreRejected() {
  // 输入：【文件】空 catch、仅注释 catch、空 Promise.catch 回调和 finally return 覆盖失败；以明确预期失败断言和必要清理为对照。
  // 实施机制：核心 no-empty／no-unsafe-finally 与自定义吞错补充规则协作，保留合法清理的窄边界。
  // 预期 1：可识别吞错及 finally 覆盖均报错；合法错误断言与清理不误报，运行时真实失败仍向外传播。
  assert.ok(false, 'SC-LINT-ROLE-020 尚未实现行为验证：吞错与 finally 覆盖失败被检出');
});

// 生产代码角色。

/**
 * 场景：生产调用只能在定义文件内使用私有实现，通过公开检查入口验证。
 * 输入：【文件】scripts/lib/source.mjs 内部调用 f_value；scripts/entry.mjs 经直接导入或别名访问同一私有实现；另准备公开接口调用。
 * 预期：定义文件内私有调用及公开调用放行；跨文件访问 f_ 报错。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-021 生产调用只能在定义文件内使用私有实现', function testRoleProductionFileScopeIsEnforced() {
  // 输入：【文件】scripts/lib/source.mjs 内部调用 f_value；scripts/entry.mjs 经直接导入或别名访问同一私有实现；另准备公开接口调用。
  // 实施机制：使用生产角色和定义文件身份判断，不因同包或别名放行。
  // 预期 1：定义文件内私有调用及公开调用放行；跨文件访问 f_ 报错。
  assert.ok(false, 'SC-LINT-ROLE-021 尚未实现行为验证：生产调用只能在定义文件内使用私有实现');
});

/**
 * 场景：生产代码同包内部与跨包公开访问有区分，通过公开检查入口验证。
 * 输入：【文件】scripts/entry.mjs 调用同包 scripts/lib/source.mjs 的 pkg_value、相邻包 pkg_value 和相邻包公开接口。
 * 预期：同包 pkg_ 与跨包公开接口放行；跨包 pkg_ 报错。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-022 生产代码同包内部与跨包公开访问有区分', function testRoleProductionPackageScopeIsEnforced() {
  // 输入：【文件】scripts/entry.mjs 调用同包 scripts/lib/source.mjs 的 pkg_value、相邻包 pkg_value 和相邻包公开接口。
  // 实施机制：联合调用方路径、真实包归属和接口声明判定。
  // 预期 1：同包 pkg_ 与跨包公开接口放行；跨包 pkg_ 报错。
  assert.ok(false, 'SC-LINT-ROLE-022 尚未实现行为验证：生产代码同包内部与跨包公开访问有区分');
});

/**
 * 场景：生产代码不得引用或调用测试专用接口，通过公开检查入口验证。
 * 输入：【文件】同包和跨包生产调用分别导入、读取、转存、传参、再导出及调用 t_reset；以同模块公开运行接口为对照。
 * 预期：所有 t_ 消费形态报错；公开运行接口放行，不因模块同时提供 t_ 封禁整份模块。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-023 生产代码不得引用或调用测试专用接口', function testRoleProductionCannotConsumeTestInterfaces() {
  // 输入：【文件】同包和跨包生产调用分别导入、读取、转存、传参、再导出及调用 t_reset；以同模块公开运行接口为对照。
  // 实施机制：来源传播覆盖引用而非仅直接调用，生产角色不获得测试权限。
  // 预期 1：所有 t_ 消费形态报错；公开运行接口放行，不因模块同时提供 t_ 封禁整份模块。
  assert.ok(false, 'SC-LINT-ROLE-023 尚未实现行为验证：生产代码不得引用或调用测试专用接口');
});

/**
 * 场景：生产代码不能经测试 helper 取得测试能力，通过公开检查入口验证。
 * 输入：【文件】scripts/entry.mjs 经 scripts/tests/helper.mjs 和二级再导出取得 t_reset；另有仅使用合法生产公开接口的依赖链。
 * 预期：测试能力中转报错并指出来源链；合法生产公开链放行。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-024 生产代码不能经测试 helper 取得测试能力', function testRoleProductionCannotTransitTestHelpers() {
  // 输入：【文件】scripts/entry.mjs 经 scripts/tests/helper.mjs 和二级再导出取得 t_reset；另有仅使用合法生产公开接口的依赖链。
  // 实施机制：遍历本地加载与再导出图，阻止用中间 helper 洗掉测试接口来源。
  // 预期 1：测试能力中转报错并指出来源链；合法生产公开链放行。
  assert.ok(false, 'SC-LINT-ROLE-024 尚未实现行为验证：生产代码不能经测试 helper 取得测试能力');
});

/**
 * 场景：生产代码不能依赖仅开发依赖，通过公开检查入口验证。
 * 输入：【文件】scripts/entry.mjs 导入仅在 devDependencies 声明的 eslint，以及 dependencies 中声明的运行时包和内置模块。
 * 预期：仅开发依赖报错；已正确分组的运行时包与内置模块放行。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-025 生产代码不能依赖仅开发依赖', function testRoleProductionCannotUseDevelopmentOnlyDependencies() {
  // 输入：【文件】scripts/entry.mjs 导入仅在 devDependencies 声明的 eslint，以及 dependencies 中声明的运行时包和内置模块。
  // 实施机制：角色化导入来源与依赖分组联查，不把开发工具的依赖权限套给生产。
  // 预期 1：仅开发依赖报错；已正确分组的运行时包与内置模块放行。
  assert.ok(false, 'SC-LINT-ROLE-025 尚未实现行为验证：生产代码不能依赖仅开发依赖');
});

/**
 * 场景：生产文件不获得测试全局变量，通过公开检查入口验证。
 * 输入：【文件】Node CLI、浏览器页面各使用本环境合法 globals；生产代码另使用仅测试环境声明的 globals。
 * 预期：本环境合法引用放行；错误环境及未声明测试 globals 报错，不把测试配置扩散到生产分区。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-026 生产文件不获得测试全局变量', function testRoleProductionGlobalsFollowActualRuntime() {
  // 输入：【文件】Node CLI、浏览器页面各使用本环境合法 globals；生产代码另使用仅测试环境声明的 globals。
  // 实施机制：按实际运行环境设置 globals，并启用适用未定义引用检查。
  // 预期 1：本环境合法引用放行；错误环境及未声明测试 globals 报错，不把测试配置扩散到生产分区。
  assert.ok(false, 'SC-LINT-ROLE-026 尚未实现行为验证：生产文件不获得测试全局变量');
});

// 工具代码角色。

/**
 * 场景：工具代码访问权限与生产一致，通过公开检查入口验证。
 * 输入：【文件】lint-rules/sample.mjs 和 eslint.config.mjs 分别使用公开接口、同包 pkg_、t_、跨文件 f_ 及包外 pkg_。
 * 预期：公开及同包 pkg_ 放行；t_、跨文件 f_ 和包外 pkg_ 拒绝，两种工具路径结论一致。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-027 工具代码访问权限与生产一致', function testRoleToolsUseProductionAccessPermissions() {
  // 输入：【文件】lint-rules/sample.mjs 和 eslint.config.mjs 分别使用公开接口、同包 pkg_、t_、跨文件 f_ 及包外 pkg_。
  // 实施机制：明确配置工具路径并复用生产权限，不因规则或配置文件身份豁免。
  // 预期 1：公开及同包 pkg_ 放行；t_、跨文件 f_ 和包外 pkg_ 拒绝，两种工具路径结论一致。
  assert.ok(false, 'SC-LINT-ROLE-027 尚未实现行为验证：工具代码访问权限与生产一致');
});

/**
 * 场景：工具允许已声明开发依赖，通过公开检查入口验证。
 * 输入：【文件】规则和配置导入 devDependencies 中的 eslint，另导入未声明包 missing-tool；生产文件输入相同依赖作对照。
 * 预期：工具使用已声明 eslint 放行、未声明包报错；生产使用仅开发依赖仍报错。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-028 工具允许已声明开发依赖', function testRoleToolsCanUseDeclaredDevelopmentDependencies() {
  // 输入：【文件】规则和配置导入 devDependencies 中的 eslint，另导入未声明包 missing-tool；生产文件输入相同依赖作对照。
  // 实施机制：依赖分组联查区分工具与生产，工具能力不改变接口权限。
  // 预期 1：工具使用已声明 eslint 放行、未声明包报错；生产使用仅开发依赖仍报错。
  assert.ok(false, 'SC-LINT-ROLE-028 尚未实现行为验证：工具允许已声明开发依赖');
});

/**
 * 场景：检查器源码自身也执行共同检查，通过公开检查入口验证。
 * 输入：【文件】lint-rules/sample.mjs 内放入未使用绑定、缺失权限注释或 f_ 导出；以符合规范的规则定义和配置对象为对照。
 * 预期：工具目录中的各项违规均被报告，合法规则与配置放行，不通过排除整个 lint-rules 目录取得成功。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-029 检查器源码自身也执行共同检查', function testRoleToolsAreNotExemptFromCommonChecks() {
  // 输入：【文件】lint-rules/sample.mjs 内放入未使用绑定、缺失权限注释或 f_ 导出；以符合规范的规则定义和配置对象为对照。
  // 实施机制：工具分区叠加共同检查，并验证诊断确实来自公开 lint 入口。
  // 预期 1：工具目录中的各项违规均被报告，合法规则与配置放行，不通过排除整个 lint-rules 目录取得成功。
  assert.ok(false, 'SC-LINT-ROLE-029 尚未实现行为验证：检查器源码自身也执行共同检查');
});

/**
 * 场景：工具中的规则描述不是测试用例，通过公开检查入口验证。
 * 输入：【文件】工具规则的 meta/messages 对象含 test、skip、todo 等普通数据及同名局部函数；另准备真实测试注册文件缺名或缺注释的对照。
 * 预期：工具数据不被要求用例名或用例注释；真实 node:test 注册的缺失仍被检出。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-030 工具中的规则描述不是测试用例', function testRoleToolDefinitionsAreNotMistakenForTestRegistrations() {
  // 输入：【文件】工具规则的 meta/messages 对象含 test、skip、todo 等普通数据及同名局部函数；另准备真实测试注册文件缺名或缺注释的对照。
  // 实施机制：仅按真实测试框架绑定触发用例规范，不对普通成员名和字符串触发测试检查。
  // 预期 1：工具数据不被要求用例名或用例注释；真实 node:test 注册的缺失仍被检出。
  assert.ok(false, 'SC-LINT-ROLE-030 尚未实现行为验证：工具中的规则描述不是测试用例');
});

// 测试代码统一角色与可靠性。

/**
 * 场景：用例装配与辅助文件具有相同接口权限，通过公开检查入口验证。
 * 输入：【文件】scripts/tests/example.test.mjs、lite-board.mjs、helper.mjs、requirements/helper.mjs 输入同一公开、t_、pkg_、f_ 和兼容期 _ 访问。
 * 预期：所有测试文件的公开和 t_ 访问放行，跨模块内部接口访问拒绝；同文件私有使用仍允许，用途不改变权限。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-031 用例装配与辅助文件具有相同接口权限', function testRoleAllTestFilesSharePublicAndTestOnlyPermissions() {
  // 输入：【文件】scripts/tests/example.test.mjs、lite-board.mjs、helper.mjs、requirements/helper.mjs 输入同一公开、t_、pkg_、f_ 和兼容期 _ 访问。
  // 实施机制：测试路径统一配置测试调用方，不把装配、契约或 helper 设为权限更宽的角色。
  // 预期 1：所有测试文件的公开和 t_ 访问放行，跨模块内部接口访问拒绝；同文件私有使用仍允许，用途不改变权限。
  assert.ok(false, 'SC-LINT-ROLE-031 尚未实现行为验证：用例装配与辅助文件具有相同接口权限');
});

/**
 * 场景：测试能力例外按文件和能力登记，通过公开检查入口验证。
 * 输入：【文件】只为一个装配文件登记指定公开服务入口；同文件追加其他未批准入口和 pkg_ 越权，相邻 helper 使用相同特许入口。
 * 预期：仅登记的文件和能力放行；追加能力、内部接口及相邻文件均被拒绝。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-032 测试能力例外按文件和能力登记', function testRoleCapabilitiesRemainFileSpecific() {
  // 输入：【文件】只为一个装配文件登记指定公开服务入口；同文件追加其他未批准入口和 pkg_ 越权，相邻 helper 使用相同特许入口。
  // 实施机制：能力清单记录文件、入口和理由，不整文件豁免，也不改变公开与 t_ 的统一权限。
  // 预期 1：仅登记的文件和能力放行；追加能力、内部接口及相邻文件均被拒绝。
  assert.ok(false, 'SC-LINT-ROLE-032 尚未实现行为验证：测试能力例外按文件和能力登记');
});

/**
 * 场景：装配必须实际连接公开入口，通过公开检查入口验证。
 * 输入：【文件】页面用例直接使用公共装配入口、经一级或二级 helper 使用入口、只写未使用占位 import，并在正确链中混入一个错误依赖。
 * 预期：真实合法链放行；占位导入不能满足装配，正确依赖不能抵消错误依赖；循环 helper 不导致检查挂起。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-033 装配必须实际连接公开入口', function testRoleAssemblyRequiresARealPublicEntryChain() {
  // 输入：【文件】页面用例直接使用公共装配入口、经一级或二级 helper 使用入口、只写未使用占位 import，并在正确链中混入一个错误依赖。
  // 实施机制：来源绑定、引用和本地依赖图联合确认入口可达，不把静态引用当每条用例运行成功的证明。
  // 预期 1：真实合法链放行；占位导入不能满足装配，正确依赖不能抵消错误依赖；循环 helper 不导致检查挂起。
  assert.ok(false, 'SC-LINT-ROLE-033 尚未实现行为验证：装配必须实际连接公开入口');
});

/**
 * 场景：测试不得越过环境门面边界，通过公开检查入口验证。
 * 输入：【文件】测试和 helper 直接使用未批准 node:http 或 node:child_process，以及经批准的 lite 门面、外部服务模拟、故障注入和只读观测对照。
 * 预期：未批准原生入口报错；登记能力内的门面与观测放行；生产业务直调不能通过中转变成合法测试入口。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-034 测试不得越过环境门面边界', function testRoleTestsCannotBypassEnvironmentFacades() {
  // 输入：【文件】测试和 helper 直接使用未批准 node:http 或 node:child_process，以及经批准的 lite 门面、外部服务模拟、故障注入和只读观测对照。
  // 实施机制：按真实加载来源和具体能力配置检查，不以方法名或整个包白名单代替来源判断。
  // 预期 1：未批准原生入口报错；登记能力内的门面与观测放行；生产业务直调不能通过中转变成合法测试入口。
  assert.ok(false, 'SC-LINT-ROLE-034 尚未实现行为验证：测试不得越过环境门面边界');
});

/**
 * 场景：真实用例必须具名且有自己的注释，通过公开检查入口验证。
 * 输入：【文件】具名且有紧邻方法注释的 test 注册；另输入缺名、空名、缺注释、只有文件头或前例注释的注册；helper 不注册用例。
 * 预期：完整用例放行；各类缺失报错；不注册用例的 helper 不要求虚构用例名或场景注释。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-035 真实用例必须具名且有自己的注释', function testRoleRealCasesNeedNamesAndOwnComments() {
  // 输入：【文件】具名且有紧邻方法注释的 test 注册；另输入缺名、空名、缺注释、只有文件头或前例注释的注册；helper 不注册用例。
  // 实施机制：识别真实 node:test 及改名绑定，按注册语句和回调边界归属注释。
  // 预期 1：完整用例放行；各类缺失报错；不注册用例的 helper 不要求虚构用例名或场景注释。
  assert.ok(false, 'SC-LINT-ROLE-035 尚未实现行为验证：真实用例必须具名且有自己的注释');
});

/**
 * 场景：每条断言提供非空诊断说明，通过公开检查入口验证。
 * 输入：【文件】assert 和 expect 的正确中文消息、缺消息、空白消息及只有默认错误信息的对照，覆盖适用断言签名。
 * 预期：显式非空消息放行；缺失或空白报错；中文说明是否准确由评审继续核对。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-036 每条断言提供非空诊断说明', function testRoleAssertionsNeedExplicitFailureMessages() {
  // 输入：【文件】assert 和 expect 的正确中文消息、缺消息、空白消息及只有默认错误信息的对照，覆盖适用断言签名。
  // 实施机制：按真实断言绑定和 API 消息参数位置检查，不因同名局部 assert 对象误报。
  // 预期 1：显式非空消息放行；缺失或空白报错；中文说明是否准确由评审继续核对。
  assert.ok(false, 'SC-LINT-ROLE-036 尚未实现行为验证：每条断言提供非空诊断说明');
});

/**
 * 场景：断言直接写在当前用例预期组内，通过公开检查入口验证。
 * 输入：【文件】用例内直接比较实际值与预期值；另准备同文件 helper、跨文件 helper、统一包装及返回布尔通过结果的反例。
 * 预期：直接断言可审视且允许重复；断言包装和隐藏比较不能通过语义验收，只有准备操作观测的 helper 合法。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-037 断言直接写在当前用例预期组内', function testRoleAssertionsRemainInsideCurrentCases() {
  // 输入：【文件】用例内直接比较实际值与预期值；另准备同文件 helper、跨文件 helper、统一包装及返回布尔通过结果的反例。
  // 实施机制：AST 和调用归因提示明确抽取形态，skill 与评审核对实际值、预期、比较方式和消息是否在当前用例可见。
  // 预期 1：直接断言可审视且允许重复；断言包装和隐藏比较不能通过语义验收，只有准备操作观测的 helper 合法。
  assert.ok(false, 'SC-LINT-ROLE-037 尚未实现行为验证：断言直接写在当前用例预期组内');
});

/**
 * 场景：操作观测和恒真断言不能冒充验证，通过公开检查入口验证。
 * 输入：【文件】仅日志、仅读取、仅操作及明显恒真断言的用例；以用例内真实业务结果比较和无关同名 helper 为对照。
 * 预期：可识别缺断言及恒真断言报错；真实比较放行，不能按 helper 名称认定已完成验证。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-038 操作观测和恒真断言不能冒充验证', function testRoleObservationsDoNotReplaceAssertions() {
  // 输入：【文件】仅日志、仅读取、仅操作及明显恒真断言的用例；以用例内真实业务结果比较和无关同名 helper 为对照。
  // 实施机制：按断言来源与表达式检查最低结构，断言语义充分性继续评审。
  // 预期 1：可识别缺断言及恒真断言报错；真实比较放行，不能按 helper 名称认定已完成验证。
  assert.ok(false, 'SC-LINT-ROLE-038 尚未实现行为验证：操作观测和恒真断言不能冒充验证');
});

/**
 * 场景：固定睡眠与合法条件等待有区分，通过公开检查入口验证。
 * 输入：【文件】用例、装配和 helper 中使用 waitForTimeout、setTimeout 睡眠及可识别 sleep 包装；以可观察条件等待、假时钟冻结步进和合法 timer 门面为对照。
 * 预期：固定睡眠全部报错；条件等待、假时钟及门面放行，完成时序变化不影响合法用例。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-039 固定睡眠与合法条件等待有区分', function testRoleTestsWaitForObservableCompletion() {
  // 输入：【文件】用例、装配和 helper 中使用 waitForTimeout、setTimeout 睡眠及可识别 sleep 包装；以可观察条件等待、假时钟冻结步进和合法 timer 门面为对照。
  // 实施机制：根据真实调用绑定识别睡眠，并以可控完成信号验证运行等待行为。
  // 预期 1：固定睡眠全部报错；条件等待、假时钟及门面放行，完成时序变化不影响合法用例。
  assert.ok(false, 'SC-LINT-ROLE-039 尚未实现行为验证：固定睡眠与合法条件等待有区分');
});

/**
 * 场景：异步操作断言与子测试不能丢弃，通过公开检查入口验证。
 * 输入：【文件】未等待的 Playwright 操作、异步断言及子测试；以 await、return、Promise 聚合以及保存后等待的合法形态为对照。
 * 预期：未观察的已知异步操作报错；合法等待形式零误报，实际异步失败使测试失败。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-040 异步操作断言与子测试不能丢弃', function testRoleAsyncOperationsAndAssertionsAreObserved() {
  // 输入：【文件】未等待的 Playwright 操作、异步断言及子测试；以 await、return、Promise 聚合以及保存后等待的合法形态为对照。
  // 实施机制：复用 Playwright 适用规则及 node:test 自定义绑定追踪，不用固定耗时判断完成。
  // 预期 1：未观察的已知异步操作报错；合法等待形式零误报，实际异步失败使测试失败。
  assert.ok(false, 'SC-LINT-ROLE-040 尚未实现行为验证：异步操作断言与子测试不能丢弃');
});

/**
 * 场景：异常断言和完成机制不能混用，通过公开检查入口验证。
 * 输入：【文件】throws 接 async 回调、rejects 缺错误匹配、done 与 Promise 混用及未知测试选项；以正确异常匹配和单一完成机制为对照。
 * 预期：各项误用报错；合法同步或异步异常断言及合法选项放行。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-041 异常断言和完成机制不能混用', function testRoleExceptionAssertionsAndCompletionModesAreValid() {
  // 输入：【文件】throws 接 async 回调、rejects 缺错误匹配、done 与 Promise 混用及未知测试选项；以正确异常匹配和单一完成机制为对照。
  // 实施机制：按断言 API 签名、node:test 回调及选项检查，不将诊断字符串当预期错误匹配。
  // 预期 1：各项误用报错；合法同步或异步异常断言及合法选项放行。
  assert.ok(false, 'SC-LINT-ROLE-041 尚未实现行为验证：异常断言和完成机制不能混用');
});

/**
 * 场景：页面操作不能强制越过交互条件，通过公开检查入口验证。
 * 输入：【文件】真实 page/locator 及别名操作使用 force，业务数据对象仅含 force 字段；以正常交互和禁用按钮场景为对照。
 * 预期：真实强制操作报错，普通数据不误报；业务直调、伪造成功或合成点击不能被验收为真实用户交互。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-042 页面操作不能强制越过交互条件', function testRolePageActionsRespectRealInteractionConditions() {
  // 输入：【文件】真实 page/locator 及别名操作使用 force，业务数据对象仅含 force 字段；以正常交互和禁用按钮场景为对照。
  // 实施机制：按 Playwright 来源检查 force，真实可操作性和交互语义由页面行为与评审验证。
  // 预期 1：真实强制操作报错，普通数据不误报；业务直调、伪造成功或合成点击不能被验收为真实用户交互。
  assert.ok(false, 'SC-LINT-ROLE-042 尚未实现行为验证：页面操作不能强制越过交互条件');
});

/**
 * 场景：执行缩减标记不得换取通过，通过公开检查入口验证。
 * 输入：【文件】node:test 的 only/skip/todo 注册形式、对应 options 及 TestContext 操作；以完整执行与无关对象同名成员为对照。
 * 预期：真实执行缩减全部报错；完整测试和普通同名成员放行，未执行场景不计为通过或完整覆盖。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-043 执行缩减标记不得换取通过', function testRoleOnlySkipAndTodoCannotReduceExecution() {
  // 输入：【文件】node:test 的 only/skip/todo 注册形式、对应 options 及 TestContext 操作；以完整执行与无关对象同名成员为对照。
  // 实施机制：通过框架绑定识别注册、选项和上下文操作，不靠成员名称全局禁词。
  // 预期 1：真实执行缩减全部报错；完整测试和普通同名成员放行，未执行场景不计为通过或完整覆盖。
  assert.ok(false, 'SC-LINT-ROLE-043 尚未实现行为验证：执行缩减标记不得换取通过');
});

/**
 * 场景：故障闸门及临时资源有清理归属，通过公开检查入口验证。
 * 输入：【文件】丢弃故障移除函数、未释放闸门和未登记临时资源；以 finally、t.after 及统一 fixture 清理为对照，连续运行故障与正常场景。
 * 预期：已知可静态识别的清理缺失报错；统一 fixture 无需每例重复关闭；运行后不残留资源且后例隔离。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-044 故障闸门及临时资源有清理归属', function testRoleResourcesHaveExplicitCleanupOwnership() {
  // 输入：【文件】丢弃故障移除函数、未释放闸门和未登记临时资源；以 finally、t.after 及统一 fixture 清理为对照，连续运行故障与正常场景。
  // 实施机制：按已知 lite API 检查清理登记，运行时另核验资源释放与隔离，不能凭 lint 成功证明无残留。
  // 预期 1：已知可静态识别的清理缺失报错；统一 fixture 无需每例重复关闭；运行后不残留资源且后例隔离。
  assert.ok(false, 'SC-LINT-ROLE-044 尚未实现行为验证：故障闸门及临时资源有清理归属');
});

// 依赖声明文件角色。

/**
 * 场景：依赖清单使用独立 JSON 检查，通过公开检查入口验证。
 * 输入：【文件】package.json 的 JSON 语法及既有 name/version/type/scripts/各依赖组/exports/files 分别输入格式错误和正确内容。
 * 预期：适用字段错误定位到清单字段并报错；合法清单放行；不套用 JavaScript 函数或用例注释规则。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-045 依赖清单使用独立 JSON 检查', async function testRoleManifestUsesIndependentJsonValidation() {
  // 输入：每个实际启用的字段规则仅取一个格式错误，完整配置和 npm 插件直接参与检查。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-manifest-fields';
  const file = path.join(projectRoot, 'package.json');
  const baseline = { name: 'lint-manifest-fixture', version: '1.0.0', type: 'module', private: true };
  const inputs = [
    { field: 'name', value: 42, rule: 'package-json/valid-name' },
    { field: 'version', value: 'not-semver', rule: 'package-json/valid-version' },
    { field: 'type', value: 'invalid', rule: 'package-json/valid-type' },
    { field: 'scripts', value: 42, rule: 'package-json/valid-scripts' },
    { field: 'dependencies', value: { broken: 42 }, rule: 'package-json/valid-dependencies' },
    { field: 'devDependencies', value: { broken: 42 }, rule: 'package-json/valid-devDependencies' },
    { field: 'optionalDependencies', value: { broken: 42 }, rule: 'package-json/valid-optionalDependencies' },
    { field: 'peerDependencies', value: { broken: 42 }, rule: 'package-json/valid-peerDependencies' },
    { field: 'exports', value: 42, rule: 'package-json/valid-exports' },
    { field: 'files', value: 42, rule: 'package-json/valid-files' },
  ];
  liteChildProcess.t_unmock();
  liteFs.t_unmock();
  try {
    liteFs.t_mock({ exclude: [repositoryRoot] });
    liteChildProcess.t_mock();
    t_installEslint();
    f_seedLintProject(repositoryRoot, projectRoot);
    liteFs.writeFileSync(file, JSON.stringify(baseline));
    const clean = (await t_runEslint(['package.json', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：合法 JSON 由独立分区检查，不被要求具备函数或测试用例注释。
    assert.equal(clean.status, 0, `合法清单应通过真实项目配置：${clean.stderr}`);
    assert.equal(clean.stderr, '', '合法清单不应出现插件加载错误');
    const cleanReports = JSON.parse(clean.stdout);
    assert.equal(cleanReports.length, 1, '合法清单应实际进入 JSON 检查分区');
    assert.equal(cleanReports[0].filePath, file, '合法报告应定位到内存 package.json');
    assert.deepEqual(cleanReports[0].messages, [], '合法清单不应产生 JS 或测试规范诊断');

    for (const input of inputs) {
      // 输入：每次只改变一个字段，验证项目启用的规则，而不穷举第三方 schema 算法。
      liteFs.writeFileSync(file, JSON.stringify({ ...baseline, [input.field]: input.value }));
      const result = (await t_runEslint(['package.json', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 2：格式错误必须由对应第三方字段规则报告，不能用 fatal 或其他规则代替。
      assert.equal(result.status, 1, `${input.field} 格式错误应退出 1：${result.stderr}`);
      assert.equal(result.stderr, '', `${input.field} 不应导致配置或执行错误`);
      const reports = JSON.parse(result.stdout);
      assert.equal(reports.length, 1, `${input.field} 检查应只返回目标清单报告`);
      assert.equal(reports[0].filePath, file, `${input.field} 诊断应归属目标清单`);
      assert.ok(reports[0].messages.every(message => !message.fatal), `${input.field} 应是字段规则诊断而非解析失败`);
      const messages = reports[0].messages.filter(message => message.ruleId === input.rule);
      assert.ok(messages.length > 0, `${input.field} 应实际启用 ${input.rule}`);
      for (const message of messages) {
        assert.equal(message.severity, 2, `${input.rule} 应以 error 启用`);
        assert.ok(message.line > 0 && message.column > 0, `${input.rule} 应给出有效位置`);
      }
    }

    // 输入：无法解析的 JSON 单独验证，不能把它算作字段规则成功检出。
    liteFs.writeFileSync(file, '{');
    const malformed = (await t_runEslint(['package.json', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    // 预期 3：语法错误是清单解析诊断，随后恢复合法清单应再次通过。
    assert.equal(malformed.status, 1, 'JSON 语法错误应返回失败');
    assert.equal(malformed.stderr, '', 'JSON 语法错误应通过文件诊断输出');
    const malformedReport = JSON.parse(malformed.stdout)[0];
    assert.equal(malformedReport.filePath, file, 'JSON 语法错误应定位到清单');
    assert.ok(malformedReport.messages.some(message => message.fatal && message.ruleId === null), '语法错误应明确区别于字段规则诊断');
    liteFs.writeFileSync(file, JSON.stringify(baseline));
    const recovered = (await t_runEslint(['package.json', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(recovered.status, 0, `清单恢复后应再次通过：${recovered.stderr}`);
    assert.deepEqual(JSON.parse(recovered.stdout), cleanReports, '恢复后报告应与合法基线一致');
  } finally {
    t_cleanupNativeConfigs();
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  }
});

/**
 * 场景：四类直接依赖精确版本政策一致，通过公开检查入口验证。
 * 输入：【文件】dependencies、devDependencies、optionalDependencies、peerDependencies 各输入精确版本 1.2.3、范围 ^1.2.3/~1.2.3/*、latest 和自定义标签 team-preview。
 * 预期：四组精确版本放行，范围和全部 dist-tag 报错；不把直接依赖固定表述为传递依赖全部可复现。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-046 四类直接依赖精确版本政策一致', async function testRoleRegistryDependenciesRequireExactVersions() {
  // 输入：四类依赖组各取精确版本、三种范围和两种标签，对照真实插件与自研来源规则的职责。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-manifest-versions';
  const file = path.join(projectRoot, 'package.json');
  const inputs = [
    { version: '1.2.3', rule: null },
    { version: '^1.2.3', rule: 'package-json/restrict-dependency-ranges' },
    { version: '~1.2.3', rule: 'package-json/restrict-dependency-ranges' },
    { version: '*', rule: 'package-json/restrict-dependency-ranges' },
    { version: 'latest', rule: 'atb/manifest-sources' },
    { version: 'team-preview', rule: 'atb/manifest-sources' },
  ];
  liteChildProcess.t_unmock();
  liteFs.t_unmock();
  try {
    liteFs.t_mock({ exclude: [repositoryRoot] });
    liteChildProcess.t_mock();
    t_installEslint();
    f_seedLintProject(repositoryRoot, projectRoot);
    for (const group of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
      for (const input of inputs) {
        liteFs.writeFileSync(file, JSON.stringify({
          name: 'lint-version-fixture', version: '1.0.0', private: true,
          [group]: { 'fixture-dependency': input.version },
        }));
        const result = (await t_runEslint(['package.json', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

        // 预期 1：每组采用相同精确版本政策，标签由自研来源规则拒绝，不模拟任一规则结果。
        assert.equal(result.status, input.rule ? 1 : 0, `${group}/${input.version} 应执行已确认版本政策：${result.stderr}`);
        assert.equal(result.stderr, '', `${group}/${input.version} 不应导致配置或加载失败`);
        const reports = JSON.parse(result.stdout);
        assert.equal(reports.length, 1, `${group}/${input.version} 应实际检查清单`);
        assert.equal(reports[0].filePath, file, `${group}/${input.version} 应定位到目标清单`);
        assert.ok(reports[0].messages.every(message => !message.fatal), `${group}/${input.version} 不能以 fatal 冒充政策检查`);
        if (input.rule) {
          const messages = reports[0].messages.filter(message => message.ruleId === input.rule);
          assert.ok(messages.length > 0, `${group}/${input.version} 应由 ${input.rule} 报告`);
          for (const message of messages) {
            assert.equal(message.severity, 2, `${group}/${input.version} 应是 error 级别`);
          }
        } else {
          assert.deepEqual(reports[0].messages, [], `${group} 的精确版本应零诊断`);
        }
      }
    }
  } finally {
    t_cleanupNativeConfigs();
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  }
});

/**
 * 场景：重复依赖检查保留合法 peer 与开发配套，通过公开检查入口验证。
 * 输入：【文件】同包合法 peerDependencies＋devDependencies 配套及不合理重复声明；可选 engines/packageManager/license 元信息缺省。
 * 预期：合法配套及可选元信息缺省放行；已明确的不合理重复报错，不强制新增元信息。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-047 重复依赖检查保留合法 peer 与开发配套', async function testRoleManifestDuplicatePoliciesKeepLegalPeerDevelopmentPairs() {
  // 输入：合法 peer+dev 配套、dependencies+dev 重复及字段内重复键；均不声明可选元信息。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-manifest-duplicates';
  const file = path.join(projectRoot, 'package.json');
  const baseline = { name: 'lint-duplicate-fixture', version: '1.0.0', private: true };
  const inputs = [
    { name: '合法 peer 与开发配套', source: JSON.stringify({ ...baseline, peerDependencies: { shared: '1.2.3' }, devDependencies: { shared: '1.2.3' } }), duplicate: false },
    { name: '运行与开发依赖重复', source: JSON.stringify({ ...baseline, dependencies: { shared: '1.2.3' }, devDependencies: { shared: '1.2.3' } }), duplicate: true },
    { name: '依赖字段内重复键', source: '{"name":"lint-duplicate-fixture","version":"1.0.0","private":true,"dependencies":{"shared":"1.2.3","shared":"1.2.3"}}', duplicate: true },
  ];
  liteChildProcess.t_unmock();
  liteFs.t_unmock();
  try {
    liteFs.t_mock({ exclude: [repositoryRoot] });
    liteChildProcess.t_mock();
    t_installEslint();
    f_seedLintProject(repositoryRoot, projectRoot);
    for (const input of inputs) {
      liteFs.writeFileSync(file, input.source);
      const result = (await t_runEslint(['package.json', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：真实重复规则拒绝不合理重复，允许 peer+dev 配套与可选元信息缺省。
      assert.equal(result.status, input.duplicate ? 1 : 0, `${input.name} 应执行本项目重复依赖政策：${result.stderr}`);
      assert.equal(result.stderr, '', `${input.name} 不应有配置或加载错误`);
      const reports = JSON.parse(result.stdout);
      assert.equal(reports.length, 1, `${input.name} 应实际检查清单`);
      assert.equal(reports[0].filePath, file, `${input.name} 应归属目标清单`);
      assert.ok(reports[0].messages.every(message => !message.fatal), `${input.name} 不能用 JSON fatal 替代重复依赖规则`);
      const messages = reports[0].messages.filter(message => message.ruleId === 'package-json/unique-dependencies');
      assert.equal(messages.length, input.duplicate ? 1 : 0, `${input.name} 应由 unique-dependencies 给出明确结论`);
      for (const message of messages) {
        assert.equal(message.severity, 2, `${input.name} 的重复应以 error 报告`);
      }
      if (!input.duplicate) {
        assert.deepEqual(reports[0].messages, [], '合法 peer+dev 且缺省 engines/packageManager/license 应零诊断');
      }
    }
  } finally {
    t_cleanupNativeConfigs();
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  }
});

/**
 * 场景：本地依赖按包名和真实目标放行，通过公开检查入口验证。
 * 输入：【文件】litenvi-node: file:../litenvi-node 指向存在的批准仓库；另替换包名、路径、使用不存在目标或软链指向未批准仓库。
 * 预期：只有批准包名及规范化真实目标放行，其余本地来源均报错，不能只凭 file: 字符串或表面路径放行。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-048 本地依赖按包名和真实目标放行', function testRoleApprovedLocalDependencyUsesRealTarget() {
  // 输入：【文件】litenvi-node: file:../litenvi-node 指向存在的批准仓库；另替换包名、路径、使用不存在目标或软链指向未批准仓库。
  // 实施机制：manifest-sources 联合路径存在性、realpath 和明确白名单检查。
  // 预期 1：只有批准包名及规范化真实目标放行，其余本地来源均报错，不能只凭 file: 字符串或表面路径放行。
  assert.ok(false, 'SC-LINT-ROLE-048 尚未实现行为验证：本地依赖按包名和真实目标放行');
});

/**
 * 场景：声明合法不能替代导入依赖分组检查，通过公开检查入口验证。
 * 输入：【文件】语法正确的清单中 eslint 仅为开发依赖；生产、工具、测试分别导入 eslint，并各自导入未声明包 missing-lib。
 * 预期：工具和测试可使用已声明开发依赖，生产不可；三角色的未声明包都报错，清单格式正确不能掩盖调用违规。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-049 声明合法不能替代导入依赖分组检查', function testRoleManifestAndImportsAreCheckedTogether() {
  // 输入：【文件】语法正确的清单中 eslint 仅为开发依赖；生产、工具、测试分别导入 eslint，并各自导入未声明包 missing-lib。
  // 实施机制：将清单角色检查结果与 JavaScript 调用方角色和实际导入来源联查。
  // 预期 1：工具和测试可使用已声明开发依赖，生产不可；三角色的未声明包都报错，清单格式正确不能掩盖调用违规。
  assert.ok(false, 'SC-LINT-ROLE-049 尚未实现行为验证：声明合法不能替代导入依赖分组检查');
});

/**
 * 场景：待确认来源政策不被虚构为已实施，通过公开检查入口验证。
 * 输入：【文件】清单分别包含 git 与 HTTPS 来源、已批准本地来源及可选排序风格；评审当前政策登记。
 * 预期：git/URL 仍明确标为待确认，不能从本地白名单推导允许或禁止；排序和脚本命名不成为额外门禁。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-050 待确认来源政策不被虚构为已实施', function testRoleUndecidedGitAndUrlPoliciesStayExplicit() {
  // 输入：【文件】清单分别包含 git 与 HTTPS 来源、已批准本地来源及可选排序风格；评审当前政策登记。
  // 实施机制：以政策和验收映射评审核对，待确认项不伪造通过或失败的静态检查结论。
  // 预期 1：git/URL 仍明确标为待确认，不能从本地白名单推导允许或禁止；排序和脚本命名不成为额外门禁。
  assert.ok(false, 'SC-LINT-ROLE-050 尚未实现行为验证：待确认来源政策不被虚构为已实施');
});

// 统一启用、诊断及隔离命令消费。

/**
 * 场景：检查入口复用同一配置和角色定义，通过公开检查入口验证。
 * 输入：【文件】同一合法及违规项目快照；分别从独立 lint、npm test 前置门禁、CI 和已启用 ESLint 的编辑器检查。
 * 预期：各入口对同一输入的角色和诊断位置一致；规则 error 与 CI 零警告门槛生效，错误或警告阻断后续测试。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-051 检查入口复用同一配置和角色定义', function testRoleLintPretestEditorAndCiShareConfiguration() {
  // 输入：【文件】同一合法及违规项目快照；分别从独立 lint、npm test 前置门禁、CI 和已启用 ESLint 的编辑器检查。
  // 实施机制：复用配置与角色登记；命令结果、测试启动记录及编辑器实际诊断分别核验，不靠配置名证明启用。
  // 预期 1：各入口对同一输入的角色和诊断位置一致；规则 error 与 CI 零警告门槛生效，错误或警告阻断后续测试。
  assert.ok(false, 'SC-LINT-ROLE-051 尚未实现行为验证：检查入口复用同一配置和角色定义');
});

/**
 * 场景：角色与检查矩阵具有合法违规对照，通过公开检查入口验证。
 * 输入：【文件】为共同检查及各角色适用检查逐项准备合法和违规输入，再准备删除任一对照或仅注册未启用规则的反例。
 * 预期：每项适用检查至少一正一反且结果符合规格；缺失对照或未实际启用不能通过验收，待确认政策单独列明。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-052 角色与检查矩阵具有合法违规对照', function testRoleEveryApplicableCheckHasPositiveAndNegativeInputs() {
  // 输入：【文件】为共同检查及各角色适用检查逐项准备合法和违规输入，再准备删除任一对照或仅注册未启用规则的反例。
  // 实施机制：通过规格到具名方法的验收映射核对，再执行公开检查入口；不能把注释占位视作行为已验证。
  // 预期 1：每项适用检查至少一正一反且结果符合规格；缺失对照或未实际启用不能通过验收，待确认政策单独列明。
  assert.ok(false, 'SC-LINT-ROLE-052 尚未实现行为验证：角色与检查矩阵具有合法违规对照');
});

/**
 * 场景：诊断可直接定位权限和依赖问题，通过公开检查入口验证。
 * 输入：【文件】生产消费 t_、测试消费 pkg_、清单来源错误及未知受限目标各一份；再按诊断修复。
 * 预期：诊断含文件、位置、规则和原因；适用时说明角色、接口或依赖字段及来源链；未知目标提示改写，修复后对应诊断消失。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-053 诊断可直接定位权限和依赖问题', function testRoleDiagnosticsExposeLocationRoleAndSource() {
  // 输入：【文件】生产消费 t_、测试消费 pkg_、清单来源错误及未知受限目标各一份；再按诊断修复。
  // 实施机制：从公开检查入口观测真实输出，不由测试预设诊断文本替代规则执行。
  // 预期 1：诊断含文件、位置、规则和原因；适用时说明角色、接口或依赖字段及来源链；未知目标提示改写，修复后对应诊断消失。
  assert.ok(false, 'SC-LINT-ROLE-053 尚未实现行为验证：诊断可直接定位权限和依赖问题');
});

/**
 * 场景：窄例外不能掩盖同文件其他违规，通过公开检查入口验证。
 * 输入：【文件】具有一个已批准能力的文件另加内部接口越权、未使用绑定及错误依赖；对照只使用批准能力的合法文件。
 * 预期：批准能力放行，但其他违规仍全部报错；不能通过排除目录、整文件豁免、假引用或删除业务断言通过验收。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-054 窄例外不能掩盖同文件其他违规', function testRoleNarrowExceptionsCannotHideOtherViolations() {
  // 输入：【文件】具有一个已批准能力的文件另加内部接口越权、未使用绑定及错误依赖；对照只使用批准能力的合法文件。
  // 实施机制：独立叠加能力授权和共同权限检查，并评审例外范围及业务断言保留情况。
  // 预期 1：批准能力放行，但其他违规仍全部报错；不能通过排除目录、整文件豁免、假引用或删除业务断言通过验收。
  assert.ok(false, 'SC-LINT-ROLE-054 尚未实现行为验证：窄例外不能掩盖同文件其他违规');
});

/**
 * 场景：消费 ESLint 模拟命令时真实执行规则，通过公开检查入口验证。
 * 输入：【文件】内存项目包含实际配置、一个适用规则的合法文件及违规文件；经 lite-child_process 公开命令入口运行 eslint，再修复违规并重跑。
 * 预期：违规运行返回真实规则诊断及非零退出码；修复后无对应诊断且退出码为零，不能用固定成功回包或复制规则逻辑生成结果。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-055 消费 ESLint 模拟命令时真实执行规则', function testRoleEslintCommandRunsActualRulesAgainstMemoryFiles() {
  // 输入：【文件】内存项目包含实际配置、一个适用规则的合法文件及违规文件；经 lite-child_process 公开命令入口运行 eslint，再修复违规并重跑。
  // 实施机制：仅消费其他 Agent 开发的 lite-cmd-eslint；按其正式安装协议装配，在本项目验证真实规则与命令输出，不在本用例实现命令模拟。
  // 预期 1：违规运行返回真实规则诊断及非零退出码；修复后无对应诊断且退出码为零，不能用固定成功回包或复制规则逻辑生成结果。
  assert.ok(false, 'SC-LINT-ROLE-055 尚未实现行为验证：消费 ESLint 模拟命令时真实执行规则');
});

/**
 * 场景：ESLint 命令不静默越过内存边界，通过公开检查入口验证。
 * 输入：【文件】内存文件、配置和依赖解析目标与宿主同名业务文件内容不同，另输入命令规格明确不支持的参数或加载方式。
 * 预期：命令诊断由内存输入决定，不触达宿主业务数据；未支持能力明确报错而非成功或静默回退。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-056 ESLint 命令不静默越过内存边界', function testRoleEslintCommandRespectsMemoryFilesystemBoundary() {
  // 输入：【文件】内存文件、配置和依赖解析目标与宿主同名业务文件内容不同，另输入命令规格明确不支持的参数或加载方式。
  // 实施机制：按 lite-cmd-eslint 正式支持面验证配置加载及跨文件解析边界，宿主行为由门面观测核对；不自行发明安装 API 或错误协议。
  // 预期 1：命令诊断由内存输入决定，不触达宿主业务数据；未支持能力明确报错而非成功或静默回退。
  assert.ok(false, 'SC-LINT-ROLE-056 尚未实现行为验证：ESLint 命令不静默越过内存边界');
});

/**
 * 场景：静态结论不冒充语义及运行时验收，通过公开检查入口验证。
 * 输入：【文件】格式完整但中文说明错误、helper 隐藏断言、清理登记存在但资源未释放及 lint 通过但业务行为失败的反例。
 * 预期：对应评审或实际行为验收失败，不能凭 lint 成功宣称语义正确、资源无残留或业务已覆盖。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-057 静态结论不冒充语义及运行时验收', function testRoleStaticResultsDoNotReplaceRuntimeAndReviewEvidence() {
  // 输入：【文件】格式完整但中文说明错误、helper 隐藏断言、清理登记存在但资源未释放及 lint 通过但业务行为失败的反例。
  // 实施机制：分别记录自动检查、人工评审和真实行为证据，不用源码形态扫描替代业务测试。
  // 预期 1：对应评审或实际行为验收失败，不能凭 lint 成功宣称语义正确、资源无残留或业务已覆盖。
  assert.ok(false, 'SC-LINT-ROLE-057 尚未实现行为验证：静态结论不冒充语义及运行时验收');
});

/**
 * 场景：占位和历史结果不被计为本轮交付，通过公开检查入口验证。
 * 输入：【文件】当前含 assert.ok(false) 的占位套件、旧通过报告、覆盖不足及源码 SHA-256 已变化的对照。
 * 预期：占位用例实际失败，旧报告不代表本轮完成；覆盖不足或源码不一致的自证失败，不报告全绿或覆盖达标。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-058 占位和历史结果不被计为本轮交付', function testRolePendingCasesAndHistoricalReportsDoNotProveCompletion() {
  // 输入：【文件】当前含 assert.ok(false) 的占位套件、旧通过报告、覆盖不足及源码 SHA-256 已变化的对照。
  // 实施机制：执行当前套件核对退出码；未来实现后按仓库要求以分支覆盖及源码哈希套件内自证验收，本轮仅交付明确红灯占位。
  // 预期 1：占位用例实际失败，旧报告不代表本轮完成；覆盖不足或源码不一致的自证失败，不报告全绿或覆盖达标。
  assert.ok(false, 'SC-LINT-ROLE-058 尚未实现行为验证：占位和历史结果不被计为本轮交付');
});
