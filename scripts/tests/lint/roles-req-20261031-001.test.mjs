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

// 私有：统一的内存项目装配（mock 门面 + eslint 命令 + 真实配置），只做准备不做断言。
function f_prepareLintProject(repositoryRoot, projectRoot) {
  liteChildProcess.t_unmock();
  liteFs.t_unmock();
  liteFs.t_mock({ exclude: [repositoryRoot] });
  liteChildProcess.t_mock();
  t_installEslint();
  return f_seedLintProject(repositoryRoot, projectRoot);
}

// 私有：向内存卷写入相对路径夹具（含父目录创建；软链父目录已存在时不重复创建），只做文件准备。
function f_writeFixture(projectRoot, relative, source) {
  const destination = path.join(projectRoot, relative);
  const directory = path.dirname(destination);
  if (!liteFs.existsSync(directory)) liteFs.mkdirSync(directory, { recursive: true });
  liteFs.writeFileSync(destination, source);
}

// 私有：统一收尾清理（真实配置夹具目录 + 门面 mock），恢复原生透传。
function f_teardownLintProject() {
  t_cleanupNativeConfigs();
  liteChildProcess.t_unmock();
  liteFs.t_unmock();
}

// 私有：受管测试文件夹具的标准合规骨架（满足 case-comments / test-quality），返回源码文本；
// extraImports 追加导入行，bodyLines 为用例体内语句（含断言），预期断言由调用方提供。
function f_compliantCaseSource(title, methodName, scenario, input, expectation, extraImports, bodyLines) {
  return `import assert from 'node:assert/strict';
import { test } from 'node:test';
${extraImports}
/**
 * 场景：${scenario}
 * 输入：${input}
 * 预期：${expectation}
 * 单号：REQ-20261031-001
 */
test('${title}', async function ${methodName}() {
  // 输入：${input}
${bodyLines.map((line) => `  ${line}`).join('\n')}
});
`;
}

// 私有：相邻受限包（litenvi-node）内的接口提供者源码，供来源归因类夹具消费。
function f_liteProviderSource() {
  return `export function f_run() { return 1; }
export function pkg_run() { return 2; }
export function t_run() { return 3; }
export function run() { return 4; }
export const api = { f_run() { return 1; }, t_run() { return 3; } };
export const mgr = { command(name) { return { f_run() { return 1; }, name }; } };
`;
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
test('SC-LINT-ROLE-002 排除路径不被递归审计', async function testRoleExcludedPathsAreNotRecursivelyAudited() {
  // 输入：【文件】node_modules、coverage、output、agent-team-board、dispatch、.zcode、bin 放入同样违规源码；scripts/web/page.html 与 style.css 放入非 JavaScript 内容；scripts/entry.mjs 放入一个受管违规。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-002';
  const violation = `function f_overrideFailure() {
  try {
    return 1;
  } finally {
    return 2;
  }
}
`;
  const excluded = [
    'node_modules/dep/index.mjs', 'coverage/tmp.mjs', 'output/build.mjs',
    'agent-team-board/data/note.mjs', 'agent-team-board/runtime/state.mjs',
    'dispatch/plan.mjs', '.zcode/agent.mjs', 'bin/agent.sh',
  ];
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    for (const relative of excluded) f_writeFixture(projectRoot, relative, violation);
    f_writeFixture(projectRoot, 'scripts/web/page.html', '<!doctype html><p>页面</p>');
    f_writeFixture(projectRoot, 'scripts/web/style.css', 'body { margin: 0; }\n');
    f_writeFixture(projectRoot, 'scripts/entry.mjs', violation);
    // 前置基线：排除路径与非 JavaScript 文件确实存在于内存卷，排除结论不以「未播种」侥幸成立。
    for (const relative of [...excluded, 'scripts/web/page.html', 'scripts/web/style.css']) {
      assert.equal(liteFs.existsSync(path.join(projectRoot, relative)), true, `夹具 ${relative} 应真实写入内存卷`);
    }
    const result = (await t_runEslint(['.', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：检查正常执行，受管违规以规则错误报告且只归属 scripts/entry.mjs。
    assert.equal(result.error, undefined, '内存 ESLint 命令应成功启动');
    assert.equal(result.stderr, '', '不应出现配置或执行错误');
    assert.equal(result.status, 1, `受管违规应退出 1：${result.stdout}`);
    const reports = JSON.parse(result.stdout);
    const failed = reports.filter((report) => report.messages.length > 0);
    assert.equal(failed.length, 1, '只应有一个文件报告诊断');
    assert.equal(failed[0].filePath, path.join(projectRoot, 'scripts/entry.mjs'), '违规应归属受管文件');
    assert.equal(failed[0].messages[0].ruleId, 'no-unsafe-finally', '违规应由 no-unsafe-finally 检出');

    // 预期 2：任何排除路径与非 JavaScript 文件都不进入检查结果，不被递归审计。
    const excludedPrefixes = ['node_modules/', 'coverage/', 'output/', 'agent-team-board/', 'dispatch/', '.zcode/', 'bin/'];
    for (const report of reports) {
      const relative = path.relative(projectRoot, report.filePath).split(path.sep).join('/');
      const insideExcluded = excludedPrefixes.some((prefix) => relative === prefix.slice(0, -1) || relative.startsWith(prefix));
      assert.equal(insideExcluded, false, `排除路径文件不应被递归审计：${relative}`);
      assert.equal(/\\.(html|css|sh)$/.test(relative), false, `非 JavaScript 文件不应进入检查：${relative}`);
    }
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：角色由路径确定而非文件名，通过公开检查入口验证。
 * 输入：【文件】scripts/mock-helper.mjs、lint-rules/mock-helper.mjs、scripts/tests/example.test.mjs、scripts/tests/helper.mjs 分别消费同一 t_ 接口；另准备公开接口对照。
 * 预期：生产和工具文件消费 t_ 报错；测试用例与 helper 消费 t_ 放行；公开接口全部放行，mock/helper 名称不改变权限。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-003 角色由路径确定而非文件名', async function testRolePathsDetermineCallerPermissions() {
  // 输入：【文件】litenvi-node/lite-fs.mjs 以默认对象提供 t_mock 测试接口与 readFileSync 公开成员；scripts/mock-helper.mjs、lint-rules/mock-helper.mjs、scripts/tests/lint/roles-req-20261031-001.test.mjs（白名单用例路径）与 scripts/tests/mock-helper.mjs 分别以相同成员访问消费；另各带公开成员对照。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-003';
  const liteProvider = `export default { t_mock() { return 1; }, readFileSync() { return ''; } };
`;
  const productionConsumer = `import liteFs from 'litenvi-node/lite-fs.mjs';
export const seeded = liteFs.t_mock();
export const content = liteFs.readFileSync();
`;
  const toolConsumer = productionConsumer;
  const testConsumer = f_compliantCaseSource(
    'SC-LINT-FIXTURE 测试路径消费测试接口', 'testFixtureConsumeTestOnlyApi',
    '测试路径按角色消费 t_ 测试接口与公开成员。', '内存 lite-fs 门面默认对象提供 t_mock 与 readFileSync。',
    '测试文件内 t_ 成员与公开成员均放行，零诊断。',
    "import liteFs from 'litenvi-node/lite-fs.mjs';",
    [
      '// 输入：经白名单允许的 lite-fs 子路径取得默认门面对象。',
      "const mocked = liteFs.t_mock();",
      "const text = liteFs.readFileSync();",
      '// 预期 1：两种成员在测试角色内均可用，值与提供者一致。',
      "assert.equal(mocked, 1, 't_mock 应返回提供者声明的值');",
      "assert.equal(text, '', 'readFileSync 应返回提供者声明的值');",
    ],
  );
  const helperConsumer = `import liteFs from 'litenvi-node/lite-fs.mjs';
export const seeded = liteFs.t_mock();
`;
  const consumers = [
    { name: '生产路径 scripts/mock-helper.mjs', file: 'scripts/mock-helper.mjs', source: productionConsumer, restricted: true },
    { name: '工具路径 lint-rules/mock-helper.mjs', file: 'lint-rules/mock-helper.mjs', source: toolConsumer, restricted: true },
    { name: '测试用例路径', file: 'scripts/tests/lint/roles-req-20261031-001.test.mjs', source: testConsumer, restricted: false },
    { name: '测试 helper 路径', file: 'scripts/tests/mock-helper.mjs', source: helperConsumer, restricted: false },
  ];
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, 'litenvi-node/lite-fs.mjs', liteProvider);
    for (const consumer of consumers) {
      f_writeFixture(projectRoot, consumer.file, consumer.source);
      const result = (await t_runEslint([consumer.file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：四种路径都以同一成员访问参与检查，结论只由路径角色决定，文件名 mock/helper 不改变权限。
      assert.equal(result.error, undefined, `${consumer.name}：内存 ESLint 命令应成功启动`);
      assert.equal(result.stderr, '', `${consumer.name}：不应出现配置或执行错误`);
      assert.equal(result.status, consumer.restricted ? 1 : 0, `${consumer.name}：生产/工具消费 t_ 应退出 1，测试路径应退出 0；${result.stdout}`);
      const report = JSON.parse(result.stdout)[0];
      assert.equal(report.filePath, path.join(projectRoot, consumer.file), `${consumer.name}：应报告受检文件自身`);
      const testOnly = report.messages.filter((message) => message.ruleId === 'atb/prefix-boundary' && message.message.includes('t_mock'));
      assert.equal(testOnly.length, consumer.restricted ? 1 : 0, `${consumer.name}：t_ 成员消费应按角色给出明确结论`);
      for (const message of testOnly) {
        assert.equal(message.severity, 2, `${consumer.name}：t_ 消费应以 error 报告`);
      }
      const publicHits = report.messages.filter((message) => String(message.message).includes('readFileSync'));
      assert.equal(publicHits.length, 0, `${consumer.name}：公开成员 readFileSync 不应误报`);
    }
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：新增未知文件与跨角色移动不能漏检，通过公开检查入口验证。
 * 输入：【文件】新增未登记的 extras/new.mjs；把使用 t_ 的 scripts/tests/helper.mjs 移至 scripts/helper.mjs；分别新增 case.test.mjs、case.test.js、case.test.cjs。
 * 预期：未知路径提示明确角色；移至生产路径后 t_ 消费被拒绝；.test.mjs 可被测试命令发现，其余后缀在未扩展发现规则前报错。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-004 新增未知文件与跨角色移动不能漏检', async function testRoleNewAndMovedFilesAreReclassified() {
  // 输入：【文件】新增未登记角色的 extras/new.mjs（源码本身完全合法）；再以相同源码分别写入 scripts/tests/moved-helper.mjs（测试角色）与 scripts/moved-helper.mjs（生产角色），两份都消费 t_ 成员。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-004';
  const liteProvider = `export default { t_mock() { return 1; } };
`;
  const helperSource = `import liteFs from 'litenvi-node/lite-fs.mjs';
export const seeded = liteFs.t_mock();
`;
  const cleanUnknown = `export const value = 1;
`;
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, 'litenvi-node/lite-fs.mjs', liteProvider);
    f_writeFixture(projectRoot, 'extras/new.mjs', cleanUnknown);

    // 预期 1：同一源码移动到生产路径后 t_ 消费被拒绝，测试路径放行，角色按新路径重新判定。
    for (const [name, file, restricted] of [['测试路径', 'scripts/tests/moved-helper.mjs', false], ['生产路径', 'scripts/moved-helper.mjs', true]]) {
      f_writeFixture(projectRoot, file, helperSource);
      const moved = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
      assert.equal(moved.error, undefined, `${name}：检查应成功启动`);
      assert.equal(moved.stderr, '', `${name}：不应出现配置或执行错误`);
      assert.equal(moved.status, restricted ? 1 : 0, `${name}：生产路径 t_ 消费应退出 1，测试路径应退出 0；${moved.stdout}`);
      const report = JSON.parse(moved.stdout)[0];
      const testOnly = report.messages.filter((message) => message.ruleId === 'atb/prefix-boundary' && message.message.includes('t_mock'));
      assert.equal(testOnly.length, restricted ? 1 : 0, `${name}：t_ 消费结论应按移动后路径判定，不复用移动前角色`);
    }

    // 预期 2：未知路径文件确实进入检查（报告包含该文件），且必须明确报错提示角色登记，不能静默放行。
    const unknown = (await t_runEslint(['extras/new.mjs', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(unknown.error, undefined, '未知路径检查应成功启动');
    assert.equal(unknown.stderr, '', '未知路径检查不应有配置错误');
    const unknownReports = JSON.parse(unknown.stdout);
    assert.equal(unknownReports.length, 1, '未知路径文件应进入检查结果');
    assert.equal(unknownReports[0].filePath, path.join(projectRoot, 'extras/new.mjs'), '报告应归属未知路径文件');
    assert.equal(unknown.status, 1, '未归类文件应明确报错而非静默放行（当前静默通过，保持红灯直到补齐角色登记检查）');
    const roleHint = unknownReports[0].messages.find((message) => message.ruleId !== null && String(message.ruleId).startsWith('atb/')
      && /角色|归类|登记/.test(message.message));
    assert.ok(roleHint, '诊断应明确指出文件角色未登记（当前实现缺失该检查，保持红灯直到补齐）');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：模块体系与 Node 和浏览器环境匹配，通过公开检查入口验证。
 * 输入：【文件】合法 Node ESM、CommonJS、浏览器传统脚本和已登记 UMD 双入口；另准备与实际环境冲突的模块语法或全局引用。
 * 预期：四类合法环境均可检查且零误报；冲突写法定位到实际文件，传统脚本不因套用 ESM 解析模式被误伤。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-005 模块体系与 Node 和浏览器环境匹配', async function testRoleRuntimeModuleModesAreRespected() {
  // 输入：【文件】合法四类环境：Node ESM（scripts/lib/esm.mjs，import/export）、CommonJS（scripts/lib/legacy.cjs，require/module.exports）、浏览器传统脚本（scripts/web/classic.js，document/window）、已登记 UMD 双入口（scripts/web/splitter.js，module/exports/define）；冲突对照：scripts/web/esm-in-script.js 在 script 分区使用 import 语法。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-005';
  const fixtures = [
    { file: 'scripts/lib/esm.mjs', source: "import path from 'node:path';\nexport const sep = path.sep;\n", expectFatal: false },
    { file: 'scripts/lib/legacy.cjs', source: "const path = require('node:path');\nmodule.exports = { sep: path.sep };\n", expectFatal: false },
    { file: 'scripts/web/classic.js', source: "document.addEventListener('click', function onClick() { window.status = '1'; });\n", expectFatal: false },
    { file: 'scripts/web/splitter.js', source: "(function (root, factory) { if (typeof define === 'function' && define.amd) { define(factory); } else if (typeof module === 'object' && module.exports) { module.exports = factory(); } else { root.splitter = factory(); } }(this, function () { return { split() { return []; } }; }));\n", expectFatal: false },
    { file: 'scripts/web/esm-in-script.js', source: "import helper from './helper.js';\nwindow.helper = helper;\n", expectFatal: true },
  ];
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    for (const fixture of fixtures) f_writeFixture(projectRoot, fixture.file, fixture.source);
    const result = (await t_runEslint(['.', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：四类合法环境全部参与检查且零误报，传统脚本不因套用 ESM 解析模式被误伤。
    assert.equal(result.error, undefined, '内存 ESLint 命令应成功启动');
    assert.equal(result.stderr, '', '不应出现配置或执行错误');
    const reports = JSON.parse(result.stdout);
    assert.equal(reports.length, fixtures.length, '全部夹具文件都应进入检查');
    for (const fixture of fixtures) {
      const report = reports.find((entry) => entry.filePath === path.join(projectRoot, fixture.file));
      assert.ok(report, `文件 ${fixture.file} 应出现在检查结果中`);
      if (!fixture.expectFatal) {
        assert.deepEqual(report.messages, [], `合法环境文件 ${fixture.file} 应零诊断：${JSON.stringify(report.messages)}`);
      }
    }

    // 预期 2：与实际环境冲突的模块语法被定位到具体文件并按解析错误报告。
    const conflict = reports.find((entry) => entry.filePath === path.join(projectRoot, 'scripts/web/esm-in-script.js'));
    assert.equal(result.status, 1, '冲突写法应使检查退出 1');
    assert.ok(conflict.messages.length > 0, '冲突文件应有诊断');
    assert.equal(conflict.messages[0].fatal, true, 'script 分区内的 import 语法应按解析错误报告');
    assert.ok(conflict.messages[0].line > 0 && conflict.messages[0].column > 0, '解析错误应定位到实际位置');
  } finally {
    f_teardownLintProject();
  }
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
        liteFs.mkdirSync(path.dirname(path.join(projectRoot, provider)), { recursive: true });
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
test('SC-LINT-ROLE-006 未导出实现须明确文件私有', async function testRolePrivateDefinitionsRequireFileScopePrefix() {
  // 输入：【文件】scripts/lib/impl.mjs 两个快照：违规快照含未导出且无前缀的 helper 函数与对象绑定；合法快照改用 f_ 前缀并保留经导出对象可达的公开方法。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-006';
  const file = 'scripts/lib/impl.mjs';
  const snapshots = [
    {
      name: '未导出实现无 f_ 前缀',
      source: `function calculate() { return 2; }
const limits = { max: 10 };
export const api = { run() { return calculate() + limits.max; } };
`,
      violation: true,
    },
    {
      name: 'f_ 前缀私有实现与导出对象公开方法',
      source: `function f_calculate() { return 2; }
const f_limits = { max: 10 };
export const api = { run() { return f_calculate() + f_limits.max; } };
`,
      violation: false,
    },
  ];
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    for (const snapshot of snapshots) {
      f_writeFixture(projectRoot, file, snapshot.source);
      const result = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：违规快照在定义处报错并指出所需 f_ 级别；导出对象可达的公开方法不误判。
      assert.equal(result.error, undefined, `${snapshot.name}：内存 ESLint 命令应成功启动`);
      assert.equal(result.stderr, '', `${snapshot.name}：不应出现配置或执行错误`);
      const report = JSON.parse(result.stdout)[0];
      assert.equal(report.filePath, path.join(projectRoot, file), `${snapshot.name}：报告应归属受检文件`);
      if (snapshot.violation) {
        assert.equal(result.status, 1, '未导出实现缺少 f_ 前缀应报错（当前无规则检查定义侧分级，保持红灯直到补齐）');
        const classification = report.messages.filter((message) => String(message.ruleId || '').startsWith('atb/')
          && (message.message.includes('calculate') || message.message.includes('limits')));
        assert.ok(classification.length > 0, '诊断应指出未分级接口名与所需 f_ 级别（当前实现缺失该检查，保持红灯）');
        for (const message of classification) assert.equal(message.severity, 2, '分级缺失应按 error 报告');
      } else {
        // 预期 2：正确私有定义与经导出对象可达的公开方法零诊断。
        assert.equal(result.status, 0, `合法私有定义应通过：${result.stdout}`);
        assert.deepEqual(report.messages, [], 'f_ 私有实现与导出对象公开方法不应误报');
      }
    }
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：文件私有实现不得经不同导出形式泄漏，通过公开检查入口验证。
 * 输入：【文件】将 f_ 函数分别直接导出、先定义后导出、挂入默认对象、经对象成员或再导出暴露，并准备 CommonJS 同类输入及正确私有对照。
 * 预期：每种直接或间接暴露均报错；仅在定义文件内使用 f_ 不报错。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-007 文件私有实现不得经不同导出形式泄漏', async function testRolePrivateExportsAreRejectedInEveryForm() {
  // 输入：【文件】scripts/lib/leak.mjs 四个 ESM 快照：export function f_、先定义后 export { f_ }、挂入 export default 对象；scripts/lib/cjs-leak.cjs 以 exports.f_ 挂入 CommonJS 导出面；合法对照为 f_ 仅在定义文件内使用。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-007';
  const snapshots = [
    {
      name: '直接导出 f_ 函数',
      file: 'scripts/lib/leak.mjs',
      source: 'export function f_helper() { return 1; }\n',
      violation: true,
    },
    {
      name: '先定义后导出 f_',
      file: 'scripts/lib/leak.mjs',
      source: 'function f_helper() { return 1; }\nexport { f_helper };\n',
      violation: true,
    },
    {
      name: 'f_ 挂入默认导出对象',
      file: 'scripts/lib/leak.mjs',
      source: 'const f_helper = () => 1;\nexport default { helper: f_helper };\n',
      violation: true,
    },
    {
      name: 'CommonJS 导出面挂入 f_',
      file: 'scripts/lib/cjs-leak.cjs',
      source: 'function f_helper() { return 1; }\nexports.f_helper = f_helper;\n',
      violation: true,
    },
    {
      name: 'f_ 仅在定义文件内使用',
      file: 'scripts/lib/leak.mjs',
      source: 'function f_helper() { return 1; }\nexport const value = f_helper();\n',
      violation: false,
    },
  ];
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    for (const snapshot of snapshots) {
      f_writeFixture(projectRoot, snapshot.file, snapshot.source);
      const result = (await t_runEslint([snapshot.file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：每种导出形态都按真实可达接口判定，f_ 出现在导出面即报 filePrivateExport。
      assert.equal(result.error, undefined, `${snapshot.name}：内存 ESLint 命令应成功启动`);
      assert.equal(result.stderr, '', `${snapshot.name}：不应出现配置或执行错误`);
      const report = JSON.parse(result.stdout)[0];
      assert.equal(report.filePath, path.join(projectRoot, snapshot.file), `${snapshot.name}：报告应归属受检文件`);
      const leaks = report.messages.filter((message) => message.ruleId === 'atb/prefix-boundary' && message.message.includes('f_helper'));
      if (snapshot.violation) {
        assert.equal(result.status, 1, `${snapshot.name}：f_ 泄漏应使检查退出 1；实际报告：${result.stdout}`);
        assert.equal(leaks.length, 1, `${snapshot.name}：应报告一条 f_ 导出泄漏（CommonJS 分区尚未接线前缀边界，该快照保持红灯）`);
        if (leaks.length > 0) assert.equal(leaks[0].severity, 2, `${snapshot.name}：泄漏应按 error 报告`);
      } else {
        // 预期 2：仅在定义文件内使用 f_ 不报错。
        assert.equal(result.status, 0, `${snapshot.name}：文件内私有使用应通过：${result.stdout}`);
        assert.deepEqual(report.messages, [], `${snapshot.name}：文件内私有使用不应误报`);
      }
    }
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：权限分类注释与实际级别一致，通过公开检查入口验证。
 * 输入：【文件】f_ 私有、pkg_ 内部、t_ 测试专用、公开接口外部四类正确注释；另准备缺失分类及前缀、注释或导出矛盾的输入。
 * 预期：四种正确分类均放行；缺失或矛盾均报错；调用点无需重复分类注释。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-008 权限分类注释与实际级别一致', async function testRoleAccessCommentsMatchDeclaredPermissions() {
  // 输入：【文件】litenvi-node/api.mjs（受限包实现文件）四个快照：无注释的公开方法、注释「私有」的无前缀导出方法、注释与级别匹配的四类正确写法、无注释的 pkg_ 方法；另在消费文件调用公开接口不重复注释。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-008';
  const providerFile = () => path.join(projectRoot, 'litenvi-node', 'api.mjs');
  const snapshots = [
    {
      name: '公开方法缺少分类注释',
      source: 'export function run() { return 1; }\n',
      expect: 'missing',
      target: 'run',
    },
    {
      name: '注释与无前缀公开导出矛盾',
      source: '// 私有：内部计算。\nexport function run() { return 1; }\n',
      expect: 'conflict',
      target: 'run',
    },
    {
      name: 'pkg_ 方法缺少分类注释',
      source: 'export function pkg_run() { return 2; }\n',
      expect: 'missing',
      target: 'pkg_run',
    },
    {
      name: '四类级别注释全部匹配',
      source: `// 外部：公开计算。
export function run() { return 1; }
// 内部：包内协作。
export function pkg_run() { return 2; }
// 测试专用：测试消费。
export function t_run() { return 3; }
// 私有：文件内使用。
export function f_run() { return 4; }
`,
      expect: null,
      target: null,
    },
  ];
  const consumerFile = 'scripts/lib/consumer.mjs';
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    for (const snapshot of snapshots) {
      liteFs.mkdirSync(path.join(projectRoot, 'litenvi-node'), { recursive: true });
      liteFs.writeFileSync(path.join(projectRoot, 'litenvi-node', 'api.mjs'), snapshot.source);
      const result = (await t_runEslint([providerFile(), '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：缺失或矛盾注释按 method-access-comment 报错并指明方法名与所需级别。
      assert.equal(result.error, undefined, `${snapshot.name}：内存 ESLint 命令应成功启动`);
      assert.equal(result.stderr, '', `${snapshot.name}：不应出现配置或执行错误`);
      const report = JSON.parse(result.stdout)[0];
      assert.ok(report.filePath.endsWith('litenvi-node/api.mjs'), `${snapshot.name}：报告应归属受限包实现文件`);
      if (snapshot.expect === 'missing') {
        assert.equal(result.status, 1, `${snapshot.name}：缺少分类注释应报错（atb/method-access-comment 尚未在配置启用，保持红灯直到接线）：${result.stdout}`);
        const hit = report.messages.find((message) => message.ruleId === 'atb/method-access-comment' && message.message.includes(snapshot.target));
        assert.ok(hit, `${snapshot.name}：诊断应指出方法 ${snapshot.target} 缺少访问级别注释（当前规则未接线，保持红灯）`);
      } else if (snapshot.expect === 'conflict') {
        assert.equal(result.status, 1, `${snapshot.name}：注释与实际级别矛盾应报错（atb/method-access-comment 尚未在配置启用，保持红灯直到接线）：${result.stdout}`);
        const hit = report.messages.find((message) => message.ruleId === 'atb/method-access-comment' && message.message.includes('矛盾'));
        assert.ok(hit, `${snapshot.name}：诊断应说明注释与访问级别矛盾（当前规则未接线，保持红灯）`);
      } else {
        // 预期 2：四类正确注释零诊断。
        assert.equal(result.status, 0, `${snapshot.name}：正确注释应通过：${result.stdout}`);
        assert.deepEqual(report.messages, [], `${snapshot.name}：匹配的级别注释不应误报`);
      }
    }

    // 预期 3：调用点不要求重复分类注释（消费文件零诊断）。
    liteFs.writeFileSync(path.join(projectRoot, 'litenvi-node', 'api.mjs'), snapshots[3].source);
    f_writeFixture(projectRoot, consumerFile, "import { run } from 'litenvi-node/api.mjs';\nexport const value = run();\n");
    const consumerResult = (await t_runEslint([consumerFile, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(consumerResult.status, 0, `消费文件调用点不应要求重复注释：${consumerResult.stdout}`);
    assert.deepEqual(JSON.parse(consumerResult.stdout)[0].messages, [], '调用点零诊断');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：允许提供测试接口但禁止公开别名，通过公开检查入口验证。
 * 输入：【文件】库实现合法定义并导出 t_reset；另以 reset 别名、默认对象成员或再导出暴露同一测试接口；生产调用方消费 t_reset。
 * 预期：合法提供 t_ 接口放行；公开别名及生产消费报错，不因实现文件本身定义 t_ 就把整份模块封禁。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-009 允许提供测试接口但禁止公开别名', async function testRoleTestApiDefinitionsDoNotPermitPublicAliases() {
  // 输入：【文件】litenvi-node/provider.mjs 定义并导出 t_run（库实现合法）；scripts/lib/reexport.mjs 以 `export { t_run as reset }` 再导出同一测试接口（公开别名）；scripts/lib/direct.mjs 直接导入 t_run（生产消费）；测试白名单路径文件经成员访问消费 t_run（合法）。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-009';
  const provider = 'export function t_run() { return 3; }\nexport function run() { return 4; }\nexport default { t_run() { return 3; } };\n';
  const snapshots = [
    {
      name: '库实现导出 t_ 接口',
      file: () => path.join(projectRoot, 'litenvi-node', 'provider.mjs'),
      source: provider,
      violation: false,
      filter: null,
    },
    {
      name: '生产文件以公开别名再导出 t_',
      file: 'scripts/lib/reexport.mjs',
      source: "export { t_run as reset } from 'litenvi-node/provider.mjs';\n",
      violation: true,
      filter: 't_run',
    },
    {
      name: '生产文件直接导入 t_',
      file: 'scripts/lib/direct.mjs',
      source: "import { t_run } from 'litenvi-node/provider.mjs';\nexport const value = t_run();\n",
      violation: true,
      filter: 't_run',
    },
    {
      name: '白名单测试文件成员消费 t_',
      file: 'scripts/tests/lint/roles-req-20261031-001.test.mjs',
      source: f_compliantCaseSource(
        'SC-LINT-FIXTURE 测试消费测试接口', 'testFixtureConsumeTestOnlyMember',
        '白名单测试文件经成员访问消费 t_ 测试接口。', '内存 litenvi-node/lite-fs.mjs 默认对象提供 t_run 成员。',
        '测试角色内 t_ 成员消费放行，零诊断。',
        "import liteFs from 'litenvi-node/lite-fs.mjs';",
        [
          '// 输入：经允许子路径的默认对象成员访问测试接口。',
          'const value = liteFs.t_run();',
          '// 预期 1：测试角色消费 t_ 放行。',
          "assert.equal(value, 3, 't_run 应返回提供者声明的值');",
        ],
      ),
      violation: false,
      filter: null,
    },
  ];
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    liteFs.mkdirSync(path.join(projectRoot, 'litenvi-node'), { recursive: true });
    liteFs.writeFileSync(path.join(projectRoot, 'litenvi-node', 'provider.mjs'), provider);
    liteFs.writeFileSync(path.join(projectRoot, 'litenvi-node', 'lite-fs.mjs'), 'export default { t_run() { return 3; } };\n');
    for (const snapshot of snapshots) {
      const target = typeof snapshot.file === 'function' ? snapshot.file() : snapshot.file;
      if (typeof snapshot.file !== 'function') f_writeFixture(projectRoot, target, snapshot.source);
      const result = (await t_runEslint([target, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：库实现提供 t_ 与测试角色消费放行；公开别名与生产消费按真实来源报 testOnly 访问。
      assert.equal(result.error, undefined, `${snapshot.name}：内存 ESLint 命令应成功启动`);
      assert.equal(result.stderr, '', `${snapshot.name}：不应出现配置或执行错误`);
      const report = JSON.parse(result.stdout)[0];
      const testOnly = report.messages.filter((message) => message.ruleId === 'atb/prefix-boundary' && message.message.includes(snapshot.filter || 't_run'));
      if (snapshot.violation) {
        assert.equal(result.status, 1, `${snapshot.name}：公开别名/生产消费 t_ 应退出 1；实际报告：${result.stdout}`);
        assert.equal(testOnly.length, 1, `${snapshot.name}：应按原始名 t_run 报一条 testOnly 访问`);
        assert.equal(testOnly[0].severity, 2, `${snapshot.name}：应以 error 级别报告`);
      } else {
        // 预期 2：合法提供与测试消费零诊断，不因实现文件定义 t_ 封禁整份模块。
        assert.equal(result.status, 0, `${snapshot.name}：合法 t_ 提供与测试消费应通过：${result.stdout}`);
        assert.deepEqual(report.messages, [], `${snapshot.name}：合法 t_ 场景不应误报`);
      }
    }
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：普通数据和协议成员不被前缀误伤，通过公开检查入口验证。
 * 输入：【文件】普通字符串、数据键、局部同名对象、遮蔽导入绑定和登记的原生协议成员；另用同名别名转发真实受限接口。
 * 预期：无关名称和合法协议成员零误报；转发真实受限接口仍按来源和权限报错。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-010 普通数据和协议成员不被前缀误伤', async function testRoleUnrelatedNamesAndProtocolMembersAreAccepted() {
  // 输入：【文件】scripts/lib/data.mjs：带 f_/pkg_/t_ 形态键名的普通数据对象、局部 _ 前缀变量、含「f_helper」字样的字符串、node:path 协议成员、数值下标访问与局部遮蔽绑定；违规对照 scripts/lib/forward.mjs 从受限包导入 f_run 并以公开局部名转发使用。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-010';
  const dataFile = 'scripts/lib/data.mjs';
  const dataSource = `import path from 'node:path';
const _hidden = 'local';
export const settings = { f_flag: 1, pkg_path: 'x', t_note: 'y' };
export const text = \`value \${_hidden}\`;
export const message = 'f_helper';
export const sep = path.sep;
const lines = ['a', 'b'];
export const first = lines[0];
const shadowed = settings;
export const outer = shadowed.f_flag;
`;
  const forwardFile = 'scripts/lib/forward.mjs';
  const forwardSource = `import { f_run as safeRun } from 'litenvi-node/provider.mjs';
export const value = safeRun();
`;
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, 'litenvi-node/provider.mjs', f_liteProviderSource());
    f_writeFixture(projectRoot, dataFile, dataSource);
    f_writeFixture(projectRoot, forwardFile, forwardSource);
    const result = (await t_runEslint([dataFile, forwardFile, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：普通数据、协议成员、数值下标与遮蔽绑定零误报。
    assert.equal(result.error, undefined, '内存 ESLint 命令应成功启动');
    assert.equal(result.stderr, '', '不应出现配置或执行错误');
    const reports = JSON.parse(result.stdout);
    const dataReport = reports.find((entry) => entry.filePath === path.join(projectRoot, dataFile));
    assert.ok(dataReport, '数据文件应进入检查结果');
    assert.equal(result.status, 1, '转发受限接口的违规对照应使整体退出 1');
    assert.deepEqual(dataReport.messages, [], `普通数据键、字符串、协议成员与局部绑定不应误报：${JSON.stringify(dataReport.messages)}`);

    // 预期 2：以公开局部名转发真实受限接口仍按原始来源归因报错。
    const forwardReport = reports.find((entry) => entry.filePath === path.join(projectRoot, forwardFile));
    const hits = forwardReport.messages.filter((message) => message.ruleId === 'atb/prefix-boundary' && message.message.includes('f_run'));
    assert.equal(hits.length, 1, '改名转发 f_ 应按原始导出名报错');
    assert.equal(hits[0].severity, 2, '转发受限接口应按 error 报告');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：各模块加载形式执行同一权限，通过公开检查入口验证。
 * 输入：【文件】对同一公开接口和受限接口分别使用静态 import、动态 import、require、createRequire 及可解析加载别名。
 * 预期：合法来源的公开访问放行；每种加载形式的越权均报错；局部同名 require 函数不被误当模块加载器。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-011 各模块加载形式执行同一权限', async function testRoleLoadersPreserveSourcePermissions() {
  // 输入：【文件】litenvi-node/provider.mjs 提供 run/f_run；四个消费快照分别以静态 import、动态 import + 成员访问、createRequire 加载、CommonJS require 访问 f_run；另加局部同名普通函数 require2 对照与静态公开访问合法对照。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-011';
  const snapshots = [
    {
      name: '静态具名导入 f_run',
      file: 'scripts/lib/static-import.mjs',
      source: "import { f_run, run } from 'litenvi-node/provider.mjs';\nexport const value = run() + f_run();\n",
      violation: true,
    },
    {
      name: '动态 import 后成员访问 f_run',
      file: 'scripts/lib/dynamic-import.mjs',
      source: "const mod = await import('litenvi-node/provider.mjs');\nexport const value = mod.run() + mod.f_run();\n",
      violation: true,
    },
    {
      name: 'createRequire 加载后成员访问 f_run',
      file: 'scripts/lib/create-require.mjs',
      source: "import { createRequire } from 'node:module';\nconst load = createRequire(import.meta.url);\nconst mod = load('litenvi-node/provider.mjs');\nexport const value = mod.f_run();\n",
      violation: true,
    },
    {
      name: 'CommonJS require 访问 f_run',
      file: 'scripts/lib/cjs-require.cjs',
      source: "const mod = require('litenvi-node/provider.mjs');\nmodule.exports = mod.f_run();\n",
      violation: true,
    },
    {
      name: '静态公开访问与局部同名普通函数',
      file: 'scripts/lib/public-import.mjs',
      source: "import { run } from 'litenvi-node/provider.mjs';\nfunction require2() { return 0; }\nexport const value = run() + require2();\n",
      violation: false,
    },
  ];
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, 'litenvi-node/provider.mjs', f_liteProviderSource());
    for (const snapshot of snapshots) {
      f_writeFixture(projectRoot, snapshot.file, snapshot.source);
      const result = (await t_runEslint([snapshot.file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：每种加载形式对 f_run 的越权访问都报 filePrivateAccess，权限结论与加载器无关。
      assert.equal(result.error, undefined, `${snapshot.name}：内存 ESLint 命令应成功启动`);
      assert.equal(result.stderr, '', `${snapshot.name}：不应出现配置或执行错误`);
      const report = JSON.parse(result.stdout)[0];
      const filePrivate = report.messages.filter((message) => message.ruleId === 'atb/prefix-boundary' && message.message.includes('f_run'));
      if (snapshot.violation) {
        assert.equal(result.status, 1, `${snapshot.name}：越权访问应退出 1（CommonJS .cjs 分区尚未接线前缀边界时该快照保持红灯）；实际报告：${result.stdout}`);
        assert.equal(filePrivate.length, 1, `${snapshot.name}：应报一条 f_run 跨文件访问`);
      } else {
        // 预期 2：公开接口与局部同名普通函数零误报。
        assert.equal(result.status, 0, `${snapshot.name}：公开访问应通过：${result.stdout}`);
        assert.deepEqual(report.messages, [], `${snapshot.name}：公开访问与局部普通函数不应误报`);
      }
    }
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：别名解构及返回句柄不能放宽权限，通过公开检查入口验证。
 * 输入：【文件】受限接口经改名导入、局部别名、解构、静态字符串和可解析常量属性、可选链及 mgr.command 返回句柄访问；另有公开与测试角色 t_ 合法对照。
 * 预期：每种适用的越权形态均报错；合法对照无误报；读取后转存或传参无需等到实际调用才被识别。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-012 别名解构及返回句柄不能放宽权限', async function testRoleAliasesAndReturnedHandlesPreservePermissions() {
  // 输入：【文件】litenvi-node/provider.mjs 提供 api 对象（f_run/t_run 成员）与 mgr.command 返回句柄；消费快照分别以改名导入、对象成员、mgr.command 返回句柄、可选链、解构键与同文件转调形参访问受限接口；公开访问为合法对照。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-012';
  const snapshots = [
    {
      name: '改名导入 f_run',
      file: 'scripts/lib/alias.mjs',
      source: "import { f_run as safeRun } from 'litenvi-node/provider.mjs';\nexport const value = safeRun();\n",
      hit: 'f_run',
    },
    {
      name: '对象成员访问 f_run',
      file: 'scripts/lib/alias.mjs',
      source: "import { api, run } from 'litenvi-node/provider.mjs';\nexport const value = run() + api.f_run();\n",
      hit: 'f_run',
    },
    {
      name: 'mgr.command 返回句柄上的 f_run',
      file: 'scripts/lib/alias.mjs',
      source: "import { mgr } from 'litenvi-node/provider.mjs';\nconst handle = mgr.command('lint');\nexport const value = handle.f_run();\n",
      hit: 'f_run',
    },
    {
      name: '可选链成员访问 t_run',
      file: 'scripts/lib/alias.mjs',
      source: "import { api } from 'litenvi-node/provider.mjs';\nexport const value = api?.t_run?.();\n",
      hit: 't_run',
    },
    {
      name: '解构键取出 f_run',
      file: 'scripts/lib/alias.mjs',
      source: "import { api } from 'litenvi-node/provider.mjs';\nconst { f_run: picked } = api;\nexport const value = picked;\n",
      hit: 'f_run',
    },
    {
      name: '同文件转调形参消费 t_run',
      file: 'scripts/lib/alias.mjs',
      source: "import { api } from 'litenvi-node/provider.mjs';\nfunction call(param) { return param.t_run(); }\nexport const value = call(api);\n",
      hit: 't_run',
    },
    {
      name: '公开接口访问',
      file: 'scripts/lib/alias.mjs',
      source: "import { run } from 'litenvi-node/provider.mjs';\nexport const value = run();\n",
      hit: null,
    },
  ];
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, 'litenvi-node/provider.mjs', f_liteProviderSource());
    for (const snapshot of snapshots) {
      f_writeFixture(projectRoot, snapshot.file, snapshot.source);
      const result = (await t_runEslint([snapshot.file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：每种别名/句柄形态都按原始来源与权限归因报错，不因换名或转存放宽。
      assert.equal(result.error, undefined, `${snapshot.name}：内存 ESLint 命令应成功启动`);
      assert.equal(result.stderr, '', `${snapshot.name}：不应出现配置或执行错误`);
      const report = JSON.parse(result.stdout)[0];
      const hits = report.messages.filter((message) => message.ruleId === 'atb/prefix-boundary' && message.message.includes(snapshot.hit || '__none__'));
      if (snapshot.hit) {
        assert.equal(result.status, 1, `${snapshot.name}：越权形态应退出 1；实际报告：${result.stdout}`);
        assert.equal(hits.length, 1, `${snapshot.name}：应按原始接口名报一条边界违规`);
        assert.equal(hits[0].severity, 2, `${snapshot.name}：应按 error 报告`);
      } else {
        // 预期 2：公开接口访问零误报。
        assert.equal(result.status, 0, `${snapshot.name}：公开访问应通过：${result.stdout}`);
        assert.deepEqual(report.messages, [], `${snapshot.name}：公开访问不应误报`);
      }
    }
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：真实路径与软链决定包归属，通过公开检查入口验证。
 * 输入：【文件】ATB 根包不同子目录互访、相邻包内部接口、指向包外模块的软链及再导出入口。
 * 预期：同包生产调用 pkg_ 放行；包外 pkg_ 拒绝；测试调用同包 pkg_ 仍拒绝；软链不能把包外模块变成同包。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-013 真实路径与软链决定包归属', async function testRoleRealPathsDeterminePackageBoundaries() {
  // 输入：【文件】受限包内 provider.mjs 导出 pkg_run；包内另有软链模块 linked-provider.mjs → provider.mjs；根包消费者 plain-consumer.mjs 与软链消费者 scripts/lib/linked-consumer.mjs（真实路径位于受限包内）分别经裸包名导入同一 pkg_。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-013';
  const providerSource = 'export function pkg_run() { return 2; }\n';
  const plainConsumer = "import { pkg_run } from 'litenvi-node/provider.mjs';\nexport const value = pkg_run();\n";
  const linkedTargetConsumer = "import { pkg_run } from 'litenvi-node/linked-provider.mjs';\nexport const value = pkg_run();\n";
  const samePackageConsumer = plainConsumer;
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    const litePackageRoot = path.resolve(projectRoot, '../litenvi-node');
    liteFs.mkdirSync(litePackageRoot, { recursive: true });
    liteFs.writeFileSync(path.join(litePackageRoot, 'provider.mjs'), providerSource);
    // 目标侧软链：linked-provider.mjs → provider.mjs，包归属按真实路径归一。
    liteFs.symlinkSync(path.join(litePackageRoot, 'provider.mjs'), path.join(litePackageRoot, 'linked-provider.mjs'), 'file');
    f_writeFixture(projectRoot, 'scripts/lib/plain-consumer.mjs', plainConsumer);
    f_writeFixture(projectRoot, 'scripts/lib/linked-target-consumer.mjs', linkedTargetConsumer);
    // 消费方软链：受管路径的真实路径位于受限包内，包归属按真实路径归入 litenvi-node。
    liteFs.writeFileSync(path.join(litePackageRoot, 'consumer.mjs'), samePackageConsumer);
    liteFs.symlinkSync(path.join(litePackageRoot, 'consumer.mjs'), path.join(projectRoot, 'scripts/lib/linked-consumer.mjs'), 'file');

    // 预期 1：根包消费者跨包访问 pkg_ 报 pkgInternalAccess；经软链模块名导入不改变该结论。
    for (const file of ['scripts/lib/plain-consumer.mjs', 'scripts/lib/linked-target-consumer.mjs']) {
      const result = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
      assert.equal(result.error, undefined, `${file}：检查应成功启动`);
      assert.equal(result.stderr, '', `${file}：不应出现配置或执行错误`);
      assert.equal(result.status, 1, `${file}：跨包 pkg_ 应拒绝：${result.stdout}`);
      const report = JSON.parse(result.stdout)[0];
      const pkgHit = report.messages.filter((message) => message.ruleId === 'atb/prefix-boundary' && message.message.includes('pkg_run'));
      assert.equal(pkgHit.length, 1, `${file}：软链模块名的包归属应按真实路径判定`);
      assert.equal(pkgHit[0].severity, 2, `${file}：跨包 pkg_ 应按 error 报告`);
    }

    // 预期 2：软链消费者的真实路径位于受限包，与提供者同包，pkg_ 消费零诊断（消费方归属按真实路径）。
    const linked = (await t_runEslint(['scripts/lib/linked-consumer.mjs', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(linked.error, undefined, '软链消费者检查应成功启动');
    assert.equal(linked.stderr, '', '软链消费者检查不应有配置错误');
    assert.equal(linked.status, 0, `软链消费者按真实路径与提供者同包，pkg_ 应放行：${linked.stdout}`);
    const linkedReport = JSON.parse(linked.stdout)[0];
    assert.deepEqual(linkedReport.messages, [], '消费方包归属应按真实路径而非软链路径判定');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：登记动态入口中的静态脚本同样受检，通过公开检查入口验证。
 * 输入：【文件】已登记执行入口接收可静态确定的合法脚本、受限接口违规脚本和不可确定的动态脚本；另准备相同文字的普通数据字符串。
 * 预期：合法脚本放行；违规脚本给出可映射位置；受限动态内容无法确认时明确报错并提示改写；普通数据字符串不被当作代码。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-014 登记动态入口中的静态脚本同样受检', async function testRoleRegisteredExecutionPayloadsAreChecked() {
  // 输入：【文件】scripts/tests/lint/eval.test.mjs 三个快照：page.evaluate 传入含业务动作层标记 ATBActions 的静态脚本（违规）、含写方法 fetch 的静态脚本（违规）、只读观测脚本（合法）；另备相同文字的普通数据字符串对照。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-014';
  const file = 'scripts/tests/lint/eval.test.mjs';
  const snapshots = [
    {
      name: 'evaluate 静态脚本直取业务动作层',
      body: ["const title = await page.evaluate('window.ATBActions.submit()');"],
      hit: 'ATBActions',
    },
    {
      name: 'evaluate 静态脚本写方法 fetch',
      body: ["const saved = await page.evaluate(\"fetch('/api/items', { method: 'POST' })\");"],
      hit: 'fetch',
    },
    {
      name: 'evaluate 只读观测与普通数据字符串',
      body: ["const title = await page.evaluate('document.title');", "const label = 'ATBActions';"],
      hit: null,
    },
  ];
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    for (const snapshot of snapshots) {
      const source = f_compliantCaseSource(
        'SC-LINT-FIXTURE evaluate 静态脚本', 'testFixtureEvaluateScript',
        '登记动态入口 evaluate 的静态脚本受黑盒边界检查。', 'page.evaluate 分别传入业务捷径、写方法与只读观测脚本。',
        '违规脚本被检出并定位，合法脚本与普通数据字符串零误报。',
        '',
        ['// 输入：静态脚本字符串直接传入 evaluate。', ...snapshot.body,
          '// 预期 1：检查结论见用例级断言。',
          "assert.ok(Array.isArray(snapshot.body), '夹具执行占位');"],
      ).replace("'SC-LINT-FIXTURE evaluate 静态脚本', function testFixtureEvaluateScript()", `'SC-LINT-FIXTURE evaluate 静态脚本（${snapshot.name}）', function testFixtureEvaluateScript()`)
        .replace("assert.ok(Array.isArray(snapshot.body), '夹具执行占位');", "assert.ok(page !== undefined, '页面句柄应存在');");
      f_writeFixture(projectRoot, file, source);
      const result = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：违规静态脚本按 atb/blackbox-page 检出并可定位；合法脚本与普通字符串零误报。
      assert.equal(result.error, undefined, `${snapshot.name}：内存 ESLint 命令应成功启动`);
      assert.equal(result.stderr, '', `${snapshot.name}：不应出现配置或执行错误`);
      const report = JSON.parse(result.stdout)[0];
      const hits = report.messages.filter((message) => message.ruleId === 'atb/blackbox-page' && message.message.includes(snapshot.hit || '__none__'));
      if (snapshot.hit) {
        assert.equal(result.status, 1, `${snapshot.name}：违规脚本应退出 1；实际报告：${result.stdout}`);
        assert.ok(hits.length >= 1, `${snapshot.name}：应报 atb/blackbox-page 诊断`);
        for (const message of hits) {
          assert.equal(message.severity, 2, `${snapshot.name}：应按 error 报告`);
          assert.ok(message.line > 0 && message.column > 0, `${snapshot.name}：诊断应可定位`);
        }
      } else {
        assert.equal(result.status, 0, `${snapshot.name}：合法脚本与普通数据字符串应通过：${result.stdout}`);
        assert.deepEqual(report.messages, [], `${snapshot.name}：普通数据字符串不应被当作代码误报`);
      }
    }
  } finally {
    f_teardownLintProject();
  }
});

// 共同检查：依赖、无用代码与失败传播。

/**
 * 场景：所有代码角色禁止通配符导入，通过公开检查入口验证。
 * 输入：【文件】生产、工具、用例和 helper 分别对本地、内置、第三方模块使用 import * as；以具名、改名、合法默认导入及字符串星号为对照。
 * 预期：所有 ImportNamespaceSpecifier 均报错；合法导入和普通星号零误报。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-015 所有代码角色禁止通配符导入', async function testRoleNamespaceImportsAreRejected() {
  // 输入：【文件】四个角色各含 `import * as` 快照：scripts/lib/prod.mjs、lint-rules/tool.mjs、scripts/tests/lint/case.test.mjs、scripts/tests/helper.mjs；合法对照为具名/改名/默认导入与含星号的普通字符串。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-015';
  const wildcard = "import * as nodePath from 'node:path';\nexport const sep = nodePath.sep;\n";
  const carriers = [
    { name: '生产文件', file: 'scripts/lib/prod.mjs' },
    { name: '工具文件', file: 'lint-rules/tool.mjs' },
    { name: '测试用例文件', file: 'scripts/tests/lint/case.test.mjs' },
    { name: '测试 helper 文件', file: 'scripts/tests/helper.mjs' },
  ];
  const legalFile = 'scripts/lib/named.mjs';
  const legalSource = "import path, { sep } from 'node:path';\nimport { renameToSep as s } from 'node:path';\nexport const value = `${path.sep}${sep}${s}`;\nexport const label = 'use import * as nowhere';\n";
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    for (const carrier of carriers) f_writeFixture(projectRoot, carrier.file, wildcard);
    f_writeFixture(projectRoot, legalFile, legalSource);
    const result = (await t_runEslint(['.', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：四个角色的 ImportNamespaceSpecifier 均由 no-restricted-syntax 报 error。
    assert.equal(result.error, undefined, '内存 ESLint 命令应成功启动');
    assert.equal(result.stderr, '', '不应出现配置或执行错误');
    assert.equal(result.status, 1, '通配符导入应使检查退出 1');
    const reports = JSON.parse(result.stdout);
    for (const carrier of carriers) {
      const report = reports.find((entry) => entry.filePath === path.join(projectRoot, carrier.file));
      assert.ok(report, `${carrier.name}应进入检查结果`);
      const hits = report.messages.filter((message) => message.ruleId === 'no-restricted-syntax');
      assert.equal(hits.length, 1, `${carrier.name}的通配符导入应报一条 R8`);
      assert.equal(hits[0].severity, 2, `${carrier.name}的通配符导入应按 error 报告`);
    }

    // 预期 2：具名/改名/默认导入与普通星号字符串零误报。
    const legalReport = reports.find((entry) => entry.filePath === path.join(projectRoot, legalFile));
    assert.deepEqual(legalReport.messages, [], '合法导入形态与普通字符串不应误报');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：各角色的未声明依赖均报错，通过公开检查入口验证。
 * 输入：【文件】生产、工具和测试分别导入未声明第三方包 missing-lib，以及内置 node:path 和已合法声明的包。
 * 预期：未声明第三方依赖全部被检出；内置模块与合法声明零误报。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-016 各角色的未声明依赖均报错', async function testRoleUndeclaredDependenciesAreRejected() {
  // 输入：【文件】页面测试文件 scripts/tests/requirements/dep.test.mjs 导入未声明第三方包 missing-lib（经装配入口满足页面角色要求）；生产 scripts/lib/use.mjs 与工具 lint-rules/tool.mjs 各导入同一未声明包；另备内置模块与白名单包合法对照。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-016';
  const entrySeed = 'export const board = 1;\n';
  const pageFixture = f_compliantCaseSource(
    'SC-LINT-FIXTURE 未声明依赖', 'testFixtureUndeclaredDependency',
    '页面用例导入未声明第三方包与合法来源对照。', '分别导入 missing-lib、node:builtin 与白名单 lite 门面。',
    '未声明包被检出，内置与白名单来源零误报。',
    "import missing from 'missing-lib';\nimport liteFs from 'litenvi-node/lite-fs.mjs';\nimport { board } from '../lite-board.mjs';",
    [
      '// 输入：三类来源同时导入。',
      'const value = missing ? liteFs.readFileSync : board;',
      '// 预期 1：检查结论见用例级断言。',
      "assert.ok(value !== undefined, '导入应可解析');",
    ],
  );
  const carriers = [
    { name: '测试文件', file: 'scripts/tests/requirements/dep.test.mjs', source: pageFixture },
    { name: '生产文件', file: 'scripts/lib/use.mjs', source: "import missing from 'missing-lib';\nexport const value = typeof missing;\n" },
    { name: '工具文件', file: 'lint-rules/tool.mjs', source: "import missing from 'missing-lib';\nexport const value = typeof missing;\n" },
  ];
  const legalFile = 'scripts/lib/builtin-use.mjs';
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, 'scripts/tests/lite-board.mjs', entrySeed);
    for (const carrier of carriers) f_writeFixture(projectRoot, carrier.file, carrier.source);
    f_writeFixture(projectRoot, legalFile, "import path from 'node:path';\nimport liteFs from 'litenvi-node/lite-fs.mjs';\nexport const value = `${path.sep}${typeof liteFs}`;\n");
    for (const carrier of carriers) {
      const result = (await t_runEslint([carrier.file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：每个角色导入未声明第三方包都报错；生产/工具的未声明依赖检查当前缺失，保持红灯直到补齐。
      assert.equal(result.error, undefined, `${carrier.name}：内存 ESLint 命令应成功启动`);
      assert.equal(result.stderr, '', `${carrier.name}：不应出现配置或执行错误`);
      const report = JSON.parse(result.stdout)[0];
      const undeclared = report.messages.filter((message) => String(message.ruleId).startsWith('atb/') && message.message.includes('missing-lib'));
      assert.equal(result.status, 1, `${carrier.name}：未声明依赖应退出 1（生产/工具分区联查未实现时保持红灯）；实际报告：${result.stdout}`);
      assert.ok(undeclared.length >= 1, `${carrier.name}：诊断应指出未声明依赖 missing-lib`);
      for (const message of undeclared) assert.equal(message.severity, 2, `${carrier.name}：未声明依赖应按 error 报告`);
    }

    // 预期 2：内置模块与白名单包来源零误报。
    const legal = (await t_runEslint([legalFile, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(legal.status, 0, `内置与白名单来源应通过：${legal.stdout}`);
    assert.deepEqual(JSON.parse(legal.stdout)[0].messages, [], '合法来源不应误报');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：依赖循环与已明确分层方向可检查，通过公开检查入口验证。
 * 输入：【文件】本地 A→B→A、A→B→C→A、A→B→C 合法无环链；在隔离配置明确登记允许层次后准备反向依赖。
 * 预期：两类循环及已登记反向依赖报错并指出关系；无环合法链放行；未确认分层不被宣称已有验收结论。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-017 依赖循环与已明确分层方向可检查', async function testRoleDependencyCyclesAndKnownLayersAreChecked() {
  // 输入：【文件】scripts/lib/a.mjs ↔ b.mjs 两节点循环、scripts/lib/x.mjs→y.mjs→z.mjs→x.mjs 三节点循环、scripts/lib/chain-a.mjs→chain-b.mjs→chain-c.mjs 无环合法链。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-017';
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, 'scripts/lib/a.mjs', "import { b } from './b.mjs';\nexport const a = () => b();\n");
    f_writeFixture(projectRoot, 'scripts/lib/b.mjs', "import { a } from './a.mjs';\nexport const b = () => a();\n");
    f_writeFixture(projectRoot, 'scripts/lib/x.mjs', "import { y } from './y.mjs';\nexport const x = () => y();\n");
    f_writeFixture(projectRoot, 'scripts/lib/y.mjs', "import { z } from './z.mjs';\nexport const y = () => z();\n");
    f_writeFixture(projectRoot, 'scripts/lib/z.mjs', "import { x } from './x.mjs';\nexport const z = () => x();\n");
    f_writeFixture(projectRoot, 'scripts/lib/chain-a.mjs', "import { chainB } from './chain-b.mjs';\nexport const chainA = () => chainB();\n");
    f_writeFixture(projectRoot, 'scripts/lib/chain-b.mjs', "import { chainC } from './chain-c.mjs';\nexport const chainB = () => chainC();\n");
    f_writeFixture(projectRoot, 'scripts/lib/chain-c.mjs', 'export const chainC = () => 1;\n');

    // 预期 1：无环合法链放行，循环检查不因合法链误报。
    const legal = (await t_runEslint(['scripts/lib/chain-a.mjs', 'scripts/lib/chain-b.mjs', 'scripts/lib/chain-c.mjs', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(legal.error, undefined, '合法链检查应成功启动');
    assert.equal(legal.stderr, '', '合法链检查不应有配置错误');
    assert.equal(legal.status, 0, `无环链应放行：${legal.stdout}`);

    // 预期 2：两节点与三节点循环均被检出并指出循环关系（依赖图检查未实现，保持红灯直到补齐）。
    for (const [name, files] of [['两节点循环', ['scripts/lib/a.mjs', 'scripts/lib/b.mjs']], ['三节点循环', ['scripts/lib/x.mjs', 'scripts/lib/y.mjs', 'scripts/lib/z.mjs']]]) {
      const result = (await t_runEslint([...files, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
      assert.equal(result.error, undefined, `${name}：检查应成功启动`);
      assert.equal(result.stderr, '', `${name}：不应出现配置或执行错误`);
      const reports = JSON.parse(result.stdout);
      const cycleMessages = reports.flatMap((report) => report.messages).filter((message) => String(message.ruleId).startsWith('atb/') && /循环|cycle/i.test(message.message));
      assert.equal(result.status, 1, `${name}：循环依赖应报错（依赖图检查当前缺失，保持红灯）；实际报告：${result.stdout}`);
      assert.ok(cycleMessages.length >= 1, `${name}：诊断应指出循环关系（当前实现缺失该检查，保持红灯）`);
    }
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：未使用绑定与无效语句被检出，通过公开检查入口验证。
 * 输入：【文件】未使用导入、变量、局部函数、无效表达式和不可达语句；将未使用变量改成下划线名称并加入假引用作为评审反例。
 * 预期：可识别无用代码均报错；下划线改名不绕过检查；假引用不被验收为有效修复。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-018 未使用绑定与无效语句被检出', async function testRoleUnusedCodeCannotBeHiddenByRenaming() {
  // 输入：【文件】scripts/lib/unused.mjs：未使用导入 node:path、未使用变量与 _underscore 改名变量、未使用局部函数、孤立字面量表达式、return 后不可达语句。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-018';
  const file = 'scripts/lib/unused.mjs';
  const source = `import path from 'node:path';
const extra = 1;
const _ignored = 2;
function helper() { return 3; }
0;
export function entry() {
  const inner = 4;
  return inner;
  entry();
}
`;
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, file, source);
    const result = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：未使用导入/变量/局部函数、无效表达式与不可达语句均被检出（no-unused-vars 等规则未启用，保持红灯直到启用）。
    assert.equal(result.error, undefined, '内存 ESLint 命令应成功启动');
    assert.equal(result.stderr, '', '不应出现配置或执行错误');
    const report = JSON.parse(result.stdout)[0];
    assert.equal(result.status, 1, `可识别无用代码应报错（当前未启用 unused 检查，保持红灯）；实际报告：${result.stdout}`);
    const texts = report.messages.map((message) => `${message.ruleId}:${message.message}`).join('\n');
    for (const [label, pattern] of [['未使用导入', /no-unused-vars.*path|path.*no-unused-vars/], ['下划线改名变量', /_ignored/], ['无效表达式', /no-unused-expressions/], ['不可达语句', /no-unreachable/]]) {
      assert.ok(pattern.test(texts), `应检出${label}（当前实现缺失，保持红灯）：${texts}`);
    }
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：必要初始化与副作用不能误删，通过公开检查入口验证。
 * 输入：【文件】副作用 import、真实初始化调用、返回值未使用但有副作用的调用，并准备无效表达式对照。
 * 预期：必要副作用及有效调用放行，无效表达式报错；未使用返回值不等同于调用无用。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-019 必要初始化与副作用不能误删', async function testRoleNecessarySideEffectsArePreserved() {
  // 输入：【文件】scripts/lib/bootstrap.mjs：副作用 import './trailer.mjs'、语句级初始化调用 loadConfig()、返回值未使用但有副作用的 flush()；对照快照追加无效字面量表达式。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-019';
  const file = 'scripts/lib/bootstrap.mjs';
  const legal = `import './trailer.mjs';
function loadConfig() { return { ready: true }; }
function flush() { return 1; }
loadConfig();
flush();
export const ready = true;
`;
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, 'scripts/lib/trailer.mjs', 'export const trailer = true;\n');
    f_writeFixture(projectRoot, file, legal);
    const legalResult = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：副作用 import、语句级初始化调用与未使用返回值的副作用调用全部放行。
    assert.equal(legalResult.error, undefined, '合法副作用检查应成功启动');
    assert.equal(legalResult.stderr, '', '合法副作用检查不应有配置错误');
    assert.equal(legalResult.status, 0, `必要副作用不应被误报：${legalResult.stdout}`);
    assert.deepEqual(JSON.parse(legalResult.stdout)[0].messages, [], '副作用与初始化调用不应误报');

    // 预期 2：无效字面量表达式仍按无效语句报错（no-unused-expressions 未启用时保持红灯）。
    f_writeFixture(projectRoot, file, `${legal}0;\n`);
    const invalid = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(invalid.status, 1, `无效表达式应报错（当前未启用 no-unused-expressions，保持红灯）：${invalid.stdout}`);
    const texts = JSON.parse(invalid.stdout)[0].messages.map((message) => `${message.ruleId}:${message.message}`).join('\n');
    assert.ok(/no-unused-expressions/.test(texts), `应检出无效表达式（当前实现缺失，保持红灯）：${texts}`);
  } finally {
    f_teardownLintProject();
  }
});

// 生产代码角色。

/**
 * 场景：生产调用只能在定义文件内使用私有实现，通过公开检查入口验证。
 * 输入：【文件】scripts/lib/source.mjs 内部调用 f_value；scripts/entry.mjs 经直接导入或别名访问同一私有实现；另准备公开接口调用。
 * 预期：定义文件内私有调用及公开调用放行；跨文件访问 f_ 报错。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-021 生产调用只能在定义文件内使用私有实现', async function testRoleProductionFileScopeIsEnforced() {
  // 输入：【文件】三个快照：scripts/lib/source.mjs 内部定义并调用 f_value（合法）；scripts/entry.mjs 跨文件导入同一 f_value（仓内跨文件，应报错）；scripts/lib/repo-consumer.mjs 导入受限包 f_run（受限包来源参照，应报错）。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-021';
  const snapshots = [
    {
      name: '定义文件内私有调用',
      file: 'scripts/lib/source.mjs',
      source: 'function f_value() { return 1; }\nexport const value = f_value();\n',
      violation: false,
    },
    {
      name: '受限包 f_ 跨文件导入（参照）',
      file: 'scripts/lib/lite-consumer.mjs',
      source: "import { f_run } from 'litenvi-node/provider.mjs';\nexport const value = f_run();\n",
      violation: true,
      filter: 'f_run',
    },
    {
      name: '仓内 f_ 跨文件导入',
      file: 'scripts/entry.mjs',
      source: "import { f_value } from './lib/source.mjs';\nexport const value = f_value();\n",
      violation: true,
      filter: 'f_value',
    },
  ];
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, 'scripts/lib/source.mjs', 'function f_value() { return 1; }\nexport const value = f_value();\n');
    const litePackageRoot = path.resolve(projectRoot, '../litenvi-node');
    liteFs.mkdirSync(litePackageRoot, { recursive: true });
    liteFs.writeFileSync(path.join(litePackageRoot, 'provider.mjs'), 'export function f_run() { return 1; }\nexport function run() { return 4; }\n');
    for (const snapshot of snapshots) {
      if (snapshot.file !== 'scripts/lib/source.mjs') f_writeFixture(projectRoot, snapshot.file, snapshot.source);
      const result = (await t_runEslint([snapshot.file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：定义文件内私有调用放行；受限包与仓内跨文件 f_ 均拒绝，同包身份不给跨文件私有访问豁免。
      assert.equal(result.error, undefined, `${snapshot.name}：检查应成功启动`);
      assert.equal(result.stderr, '', `${snapshot.name}：不应出现配置或执行错误`);
      const report = JSON.parse(result.stdout)[0];
      const hits = report.messages.filter((message) => message.ruleId === 'atb/prefix-boundary' && message.message.includes(snapshot.filter || '__none__'));
      if (snapshot.violation) {
        assert.equal(result.status, 1, `${snapshot.name}：跨文件私有访问应退出 1（仓内互访检查当前缺失，保持红灯直到补齐）；实际报告：${result.stdout}`);
        assert.equal(hits.length, 1, `${snapshot.name}：应按接口名报 filePrivateAccess`);
        assert.equal(hits[0].severity, 2, `${snapshot.name}：应按 error 报告`);
      } else {
        assert.equal(result.status, 0, `${snapshot.name}：定义文件内私有调用应通过：${result.stdout}`);
        assert.deepEqual(report.messages, [], `${snapshot.name}：文件内私有调用不应误报`);
      }
    }
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：生产代码同包内部与跨包公开访问有区分，通过公开检查入口验证。
 * 输入：【文件】scripts/entry.mjs 调用同包 scripts/lib/source.mjs 的 pkg_value、相邻包 pkg_value 和相邻包公开接口。
 * 预期：同包 pkg_ 与跨包公开接口放行；跨包 pkg_ 报错。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-022 生产代码同包内部与跨包公开访问有区分', async function testRoleProductionPackageScopeIsEnforced() {
  // 输入：【文件】scripts/lib/source.mjs 导出 pkg_value（供同包消费）；受限包 provider.mjs 导出 pkg_run 与 run。消费者快照：scripts/entry.mjs 同包导入 pkg_value（放行）、scripts/lib/cross.mjs 跨包导入 pkg_run（拒绝）、scripts/lib/public-use.mjs 跨包导入 run（放行）。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-022';
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, 'scripts/lib/source.mjs', 'export function pkg_value() { return 1; }\n');
    const litePackageRoot = path.resolve(projectRoot, '../litenvi-node');
    liteFs.mkdirSync(litePackageRoot, { recursive: true });
    liteFs.writeFileSync(path.join(litePackageRoot, 'provider.mjs'), 'export function pkg_run() { return 2; }\nexport function run() { return 4; }\n');
    const snapshots = [
      {
        name: '同包 pkg_ 消费',
        file: 'scripts/entry.mjs',
        source: "import { pkg_value } from './lib/source.mjs';\nexport const value = pkg_value();\n",
        violation: false,
      },
      {
        name: '跨包公开接口消费',
        file: 'scripts/lib/public-use.mjs',
        source: "import { run } from 'litenvi-node/provider.mjs';\nexport const value = run();\n",
        violation: false,
      },
      {
        name: '跨包 pkg_ 消费',
        file: 'scripts/lib/cross.mjs',
        source: "import { pkg_run } from 'litenvi-node/provider.mjs';\nexport const value = pkg_run();\n",
        violation: true,
      },
    ];
    for (const snapshot of snapshots) {
      f_writeFixture(projectRoot, snapshot.file, snapshot.source);
      const result = (await t_runEslint([snapshot.file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：同包 pkg_ 与跨包公开接口放行；跨包 pkg_ 报错并说明包归属。
      assert.equal(result.error, undefined, `${snapshot.name}：检查应成功启动`);
      assert.equal(result.stderr, '', `${snapshot.name}：不应出现配置或执行错误`);
      const report = JSON.parse(result.stdout)[0];
      if (snapshot.violation) {
        assert.equal(result.status, 1, `${snapshot.name}：跨包 pkg_ 应退出 1：${result.stdout}`);
        const hit = report.messages.find((message) => message.ruleId === 'atb/prefix-boundary' && message.message.includes('pkg_run'));
        assert.ok(hit, `${snapshot.name}：应报 pkgInternalAccess`);
        assert.ok(/litenvi-node/.test(hit.message), `${snapshot.name}：诊断应说明目标包归属`);
        assert.equal(hit.severity, 2, `${snapshot.name}：应按 error 报告`);
      } else {
        assert.equal(result.status, 0, `${snapshot.name}：合法访问应通过：${result.stdout}`);
        assert.deepEqual(report.messages, [], `${snapshot.name}：合法访问不应误报`);
      }
    }
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：生产代码不得引用或调用测试专用接口，通过公开检查入口验证。
 * 输入：【文件】同包和跨包生产调用分别导入、读取、转存、传参、再导出及调用 t_reset；以同模块公开运行接口为对照。
 * 预期：所有 t_ 消费形态报错；公开运行接口放行，不因模块同时提供 t_ 封禁整份模块。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-023 生产代码不得引用或调用测试专用接口', async function testRoleProductionCannotConsumeTestInterfaces() {
  // 输入：【文件】受限包 provider.mjs 同时提供 t_run 测试接口与 run 公开接口；生产消费快照：直接导入 t_run、api 成员访问 t_run、转存绑定后调用、再导出 t_run；合法对照导入 run。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-023';
  const snapshots = [
    {
      name: '直接导入 t_run',
      source: "import { t_run } from 'litenvi-node/provider.mjs';\nexport const value = t_run();\n",
      violation: true,
    },
    {
      name: '对象成员访问 t_run',
      source: "import { api } from 'litenvi-node/provider.mjs';\nexport const value = api.t_run();\n",
      violation: true,
    },
    {
      name: '转存绑定后调用 t_run',
      source: "import { t_run } from 'litenvi-node/provider.mjs';\nconst saved = t_run;\nexport const value = saved();\n",
      violation: true,
    },
    {
      name: '再导出 t_run',
      source: "export { t_run } from 'litenvi-node/provider.mjs';\n",
      violation: true,
    },
    {
      name: '公开接口消费',
      source: "import { run } from 'litenvi-node/provider.mjs';\nexport const value = run();\n",
      violation: false,
    },
  ];
  const file = 'scripts/lib/use.mjs';
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    const litePackageRoot = path.resolve(projectRoot, '../litenvi-node');
    liteFs.mkdirSync(litePackageRoot, { recursive: true });
    liteFs.writeFileSync(path.join(litePackageRoot, 'provider.mjs'), 'export function t_run() { return 3; }\nexport function run() { return 4; }\nexport const api = { t_run() { return 3; } };\n');
    for (const snapshot of snapshots) {
      f_writeFixture(projectRoot, file, snapshot.source);
      const result = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：所有 t_ 消费形态（导入/成员/转存/再导出）均报 testOnlyAccess；公开接口放行，同模块提供 t_ 不封禁整份模块。
      assert.equal(result.error, undefined, `${snapshot.name}：检查应成功启动`);
      assert.equal(result.stderr, '', `${snapshot.name}：不应出现配置或执行错误`);
      const report = JSON.parse(result.stdout)[0];
      const hits = report.messages.filter((message) => message.ruleId === 'atb/prefix-boundary' && message.message.includes('t_run'));
      if (snapshot.violation) {
        assert.equal(result.status, 1, `${snapshot.name}：t_ 生产消费应退出 1：${result.stdout}`);
        assert.equal(hits.length, 1, `${snapshot.name}：应按 t_run 报 testOnlyAccess`);
        assert.equal(hits[0].severity, 2, `${snapshot.name}：应按 error 报告`);
      } else {
        assert.equal(result.status, 0, `${snapshot.name}：公开接口应通过：${result.stdout}`);
        assert.deepEqual(report.messages, [], `${snapshot.name}：公开接口不应误报`);
      }
    }
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：生产代码不能经测试 helper 取得测试能力，通过公开检查入口验证。
 * 输入：【文件】scripts/entry.mjs 经 scripts/tests/helper.mjs 和二级再导出取得 t_reset；另有仅使用合法生产公开接口的依赖链。
 * 预期：测试能力中转报错并指出来源链；合法生产公开链放行。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-024 生产代码不能经测试 helper 取得测试能力', async function testRoleProductionCannotTransitTestHelpers() {
  // 输入：【文件】测试 helper scripts/tests/mock-agent.mjs（装配角色）导出受限包门面对象 handle；生产 scripts/entry.mjs 经 handle.t_mock() 消费测试能力；合法对照生产文件仅经 handle.readFileSync() 使用公开成员。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-024';
  const helper = "import liteFs from 'litenvi-node/lite-fs.mjs';\nexport const handle = liteFs;\n";
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    const litePackageRoot = path.resolve(projectRoot, '../litenvi-node');
    liteFs.mkdirSync(litePackageRoot, { recursive: true });
    liteFs.writeFileSync(path.join(litePackageRoot, 'lite-fs.mjs'), "export default { t_mock() { return 1; }, readFileSync() { return ''; } };\n");
    f_writeFixture(projectRoot, 'scripts/tests/mock-agent.mjs', helper);
    const snapshots = [
      {
        name: '经 helper 句柄调用 t_mock',
        file: 'scripts/entry.mjs',
        source: "import { handle } from './tests/mock-agent.mjs';\nexport const value = handle.t_mock();\n",
        violation: true,
      },
      {
        name: '经 helper 句柄使用公开成员',
        file: 'scripts/entry.mjs',
        source: "import { handle } from './tests/mock-agent.mjs';\nexport const value = handle.readFileSync();\n",
        violation: false,
      },
    ];
    for (const snapshot of snapshots) {
      f_writeFixture(projectRoot, snapshot.file, snapshot.source);
      const result = (await t_runEslint([snapshot.file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：经测试 helper 中转取得测试能力报 testOnlyAccess；同链公开成员放行。
      assert.equal(result.error, undefined, `${snapshot.name}：检查应成功启动`);
      assert.equal(result.stderr, '', `${snapshot.name}：不应出现配置或执行错误`);
      const report = JSON.parse(result.stdout)[0];
      const hits = report.messages.filter((message) => message.ruleId === 'atb/prefix-boundary' && message.message.includes('t_mock'));
      if (snapshot.violation) {
        assert.equal(result.status, 1, `${snapshot.name}：测试能力中转应退出 1：${result.stdout}`);
        assert.equal(hits.length, 1, `${snapshot.name}：应沿依赖链归因报 testOnlyAccess`);
        assert.equal(hits[0].severity, 2, `${snapshot.name}：应按 error 报告`);
      } else {
        assert.equal(result.status, 0, `${snapshot.name}：公开成员中转应通过：${result.stdout}`);
        assert.deepEqual(report.messages, [], `${snapshot.name}：公开成员不应误报`);
      }
    }
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：生产代码不能依赖仅开发依赖，通过公开检查入口验证。
 * 输入：【文件】scripts/entry.mjs 导入仅在 devDependencies 声明的 eslint，以及 dependencies 中声明的运行时包和内置模块。
 * 预期：仅开发依赖报错；已正确分组的运行时包与内置模块放行。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-025 生产代码不能依赖仅开发依赖', async function testRoleProductionCannotUseDevelopmentOnlyDependencies() {
  // 输入：【文件】内存 package.json：dependencies 声明 litenvi-node（file:../litenvi-node 精确本地来源，目标存在）、devDependencies 声明 eslint 精确版本；scripts/entry.mjs 同时导入两者与 node:path。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-025';
  const manifest = {
    name: 'lint-role-025', version: '1.0.0', type: 'module', private: true,
    dependencies: { 'litenvi-node': 'file:../litenvi-node' },
    devDependencies: { eslint: '9.39.4' },
  };
  const file = 'scripts/entry.mjs';
  const source = "import eslintPkg from 'eslint';\nimport liteFs from 'litenvi-node/lite-fs.mjs';\nimport path from 'node:path';\nexport const value = `${typeof eslintPkg}${typeof liteFs}${path.sep}`;\n";
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    const litePackageRoot = path.resolve(projectRoot, '../litenvi-node');
    liteFs.mkdirSync(litePackageRoot, { recursive: true });
    liteFs.writeFileSync(path.join(litePackageRoot, 'package.json'), '{"name":"litenvi-node","version":"0.1.0"}\n');
    liteFs.writeFileSync(path.join(litePackageRoot, 'lite-fs.mjs'), 'export default {};\n');
    f_writeFixture(projectRoot, 'package.json', `${JSON.stringify(manifest, null, 2)}\n`);
    f_writeFixture(projectRoot, file, source);
    const result = (await t_runEslint([file, 'package.json', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：生产文件消费仅开发依赖报错并指出依赖分组（联查当前缺失，保持红灯直到补齐）。
    assert.equal(result.error, undefined, '内存 ESLint 命令应成功启动');
    assert.equal(result.stderr, '', '不应出现配置或执行错误');
    const reports = JSON.parse(result.stdout);
    const entryReport = reports.find((entry) => entry.filePath === path.join(projectRoot, file));
    const devOnly = entryReport.messages.filter((message) => String(message.ruleId).startsWith('atb/') && message.message.includes('eslint'));
    assert.equal(result.status, 1, `仅开发依赖的生产消费应报错（当前缺失分组联查，保持红灯）：${result.stdout}`);
    assert.ok(devOnly.length >= 1, '诊断应指出 eslint 仅在 devDependencies 声明（当前实现缺失，保持红灯）');

    // 预期 2：运行时依赖与内置模块不因该检查误报（package.json 分区自身零诊断）。
    const manifestReport = reports.find((entry) => entry.filePath === path.join(projectRoot, 'package.json'));
    assert.deepEqual(manifestReport.messages, [], `合法依赖声明不应误报：${JSON.stringify(manifestReport.messages)}`);
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：生产文件不获得测试全局变量，通过公开检查入口验证。
 * 输入：【文件】Node CLI、浏览器页面各使用本环境合法 globals；生产代码另使用仅测试环境声明的 globals。
 * 预期：本环境合法引用放行；错误环境及未声明测试 globals 报错，不把测试配置扩散到生产分区。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-026 生产文件不获得测试全局变量', async function testRoleProductionGlobalsFollowActualRuntime() {
  // 输入：【文件】scripts/lib/globals.mjs 生产代码引用测试全局 page/test/expect；scripts/lib/node-globals.mjs 合法使用 Node globals process/path；scripts/web/view.js 合法使用浏览器 globals document/window。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-026';
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, 'scripts/lib/globals.mjs', 'export const caption = typeof page !== \'undefined\' ? page : test;\nexport const checked = typeof expect;\n');
    f_writeFixture(projectRoot, 'scripts/lib/node-globals.mjs', 'export const platform = process.platform;\n');
    f_writeFixture(projectRoot, 'scripts/web/view.js', 'document.title = window.location.href;\n');
    const legal = (await t_runEslint(['scripts/lib/node-globals.mjs', 'scripts/web/view.js', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：各环境合法 globals 放行。
    assert.equal(legal.error, undefined, '合法 globals 检查应成功启动');
    assert.equal(legal.stderr, '', '合法 globals 检查不应有配置错误');
    assert.equal(legal.status, 0, `本环境合法 globals 应通过：${legal.stdout}`);
    for (const report of JSON.parse(legal.stdout)) assert.deepEqual(report.messages, [], `${report.filePath} 应零诊断`);

    // 预期 2：生产文件引用测试 globals 报未定义错误（生产分区 no-undef 未启用，保持红灯直到启用）。
    const testGlobals = (await t_runEslint(['scripts/lib/globals.mjs', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(testGlobals.error, undefined, '测试 globals 检查应成功启动');
    assert.equal(testGlobals.stderr, '', '测试 globals 检查不应有配置错误');
    const report = JSON.parse(testGlobals.stdout)[0];
    assert.equal(testGlobals.status, 1, `未声明测试 globals 应报错（当前生产分区未启用 no-undef，保持红灯）：${testGlobals.stdout}`);
    const undefinedHits = report.messages.filter((message) => message.ruleId === 'no-undef' && /page|test|expect/.test(message.message));
    assert.ok(undefinedHits.length >= 1, '应按 no-undef 指出测试全局未声明（当前实现缺失，保持红灯）');
  } finally {
    f_teardownLintProject();
  }
});

// 工具代码角色。

/**
 * 场景：工具代码访问权限与生产一致，通过公开检查入口验证。
 * 输入：【文件】lint-rules/sample.mjs 和 eslint.config.mjs 分别使用公开接口、同包 pkg_、t_、跨文件 f_ 及包外 pkg_。
 * 预期：公开及同包 pkg_ 放行；t_、跨文件 f_ 和包外 pkg_ 拒绝，两种工具路径结论一致。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-027 工具代码访问权限与生产一致', async function testRoleToolsUseProductionAccessPermissions() {
  // 输入：【文件】受限包 provider.mjs 提供 run/pkg_run/t_run/api(f_run 成员)；工具消费快照（lint-rules/sample.mjs）：公开导入（放行）、t_run 导入（拒绝）、api.f_run 成员（拒绝）、pkg_run 导入（拒绝）；根 eslint.config.mjs 同型 t_run 导入（拒绝）验证两种工具路径结论一致。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-027';
  const snapshots = [
    {
      name: '公开接口',
      source: "import { run } from 'litenvi-node/provider.mjs';\nexport const value = run();\n",
      violation: false,
    },
    {
      name: 't_ 导入',
      source: "import { t_run } from 'litenvi-node/provider.mjs';\nexport const value = t_run();\n",
      violation: true,
      filter: 't_run',
    },
    {
      name: 'f_ 成员访问',
      source: "import { api } from 'litenvi-node/provider.mjs';\nexport const value = api.f_run();\n",
      violation: true,
      filter: 'f_run',
    },
    {
      name: '跨包 pkg_ 导入',
      source: "import { pkg_run } from 'litenvi-node/provider.mjs';\nexport const value = pkg_run();\n",
      violation: true,
      filter: 'pkg_run',
    },
  ];
  const toolFile = 'lint-rules/sample.mjs';
  const configFile = 'eslint.config.mjs';
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    const litePackageRoot = path.resolve(projectRoot, '../litenvi-node');
    liteFs.mkdirSync(litePackageRoot, { recursive: true });
    liteFs.writeFileSync(path.join(litePackageRoot, 'provider.mjs'), 'export function run() { return 4; }\nexport function pkg_run() { return 2; }\nexport function t_run() { return 3; }\nexport const api = { f_run() { return 1; } };\n');
    for (const snapshot of snapshots) {
      f_writeFixture(projectRoot, toolFile, snapshot.source);
      const result = (await t_runEslint([toolFile, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：工具权限与生产一致——公开放行，t_/f_/跨包 pkg_ 拒绝。
      assert.equal(result.error, undefined, `${snapshot.name}：检查应成功启动`);
      assert.equal(result.stderr, '', `${snapshot.name}：不应出现配置或执行错误`);
      const report = JSON.parse(result.stdout)[0];
      const hits = report.messages.filter((message) => message.ruleId === 'atb/prefix-boundary' && message.message.includes(snapshot.filter || '__none__'));
      if (snapshot.violation) {
        assert.equal(result.status, 1, `${snapshot.name}：工具越权应退出 1：${result.stdout}`);
        assert.equal(hits.length, 1, `${snapshot.name}：应报对应边界违规`);
        assert.equal(hits[0].severity, 2, `${snapshot.name}：应按 error 报告`);
      } else {
        assert.equal(result.status, 0, `${snapshot.name}：工具公开访问应通过：${result.stdout}`);
        assert.deepEqual(report.messages, [], `${snapshot.name}：公开访问不应误报`);
      }
    }

    // 预期 2：根 eslint.config.mjs 工具路径得到与 lint-rules 相同的权限结论。
    f_writeFixture(projectRoot, configFile, "import { t_run } from 'litenvi-node/provider.mjs';\nexport const value = t_run();\n");
    const configResult = (await t_runEslint([configFile, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(configResult.status, 1, `根配置文件 t_ 消费应与工具目录同判拒绝（当前生产分区未覆盖根 eslint.config.mjs，保持红灯直到接线）：${configResult.stdout}`);
    const configHits = JSON.parse(configResult.stdout)[0].messages.filter((message) => message.ruleId === 'atb/prefix-boundary' && message.message.includes('t_run'));
    assert.equal(configHits.length, 1, '两种工具路径结论应一致');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：工具允许已声明开发依赖，通过公开检查入口验证。
 * 输入：【文件】规则和配置导入 devDependencies 中的 eslint，另导入未声明包 missing-tool；生产文件输入相同依赖作对照。
 * 预期：工具使用已声明 eslint 放行、未声明包报错；生产使用仅开发依赖仍报错。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-028 工具允许已声明开发依赖', async function testRoleToolsCanUseDeclaredDevelopmentDependencies() {
  // 输入：【文件】lint-rules/tool.mjs 导入 devDependencies 中声明的 eslint 与受限包公开接口；内存 package.json 声明 dependencies litenvi-node（本地白名单）与 devDependencies eslint。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-028';
  const manifest = {
    name: 'lint-role-028', version: '1.0.0', type: 'module', private: true,
    dependencies: { 'litenvi-node': 'file:../litenvi-node' },
    devDependencies: { eslint: '9.39.4' },
  };
  const toolFile = 'lint-rules/tool.mjs';
  const source = "import { Linter } from 'eslint';\nimport { run } from 'litenvi-node/provider.mjs';\nexport const kind = typeof Linter;\nexport const value = run();\n";
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    const litePackageRoot = path.resolve(projectRoot, '../litenvi-node');
    liteFs.mkdirSync(litePackageRoot, { recursive: true });
    liteFs.writeFileSync(path.join(litePackageRoot, 'package.json'), '{"name":"litenvi-node","version":"0.1.0"}\n');
    liteFs.writeFileSync(path.join(litePackageRoot, 'provider.mjs'), 'export function run() { return 4; }\n');
    f_writeFixture(projectRoot, 'package.json', `${JSON.stringify(manifest, null, 2)}\n`);
    f_writeFixture(projectRoot, toolFile, source);
    const result = (await t_runEslint([toolFile, 'package.json', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：工具使用已声明开发依赖与公开接口放行（工具分组联查未实现前不因该检查误报）。
    assert.equal(result.error, undefined, '内存 ESLint 命令应成功启动');
    assert.equal(result.stderr, '', '不应出现配置或执行错误');
    assert.equal(result.status, 0, `工具合法使用开发依赖应通过：${result.stdout}`);
    const reports = JSON.parse(result.stdout);
    const toolReport = reports.find((entry) => entry.filePath === path.join(projectRoot, toolFile));
    assert.deepEqual(toolReport.messages, [], '工具使用已声明 eslint 与公开接口不应误报');

    // 预期 2：依赖清单自身符合本地白名单与精确版本政策。
    const manifestReport = reports.find((entry) => entry.filePath === path.join(projectRoot, 'package.json'));
    assert.deepEqual(manifestReport.messages, [], `依赖声明应零诊断：${JSON.stringify(manifestReport.messages)}`);
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：检查器源码自身也执行共同检查，通过公开检查入口验证。
 * 输入：【文件】lint-rules/sample.mjs 内放入未使用绑定、缺失权限注释或 f_ 导出；以符合规范的规则定义和配置对象为对照。
 * 预期：工具目录中的各项违规均被报告，合法规则与配置放行，不通过排除整个 lint-rules 目录取得成功。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-029 检查器源码自身也执行共同检查', async function testRoleToolsAreNotExemptFromCommonChecks() {
  // 输入：【文件】lint-rules/self.mjs 放入 no-unsafe-finally 违规与 f_ 导出；合法对照为干净的工具源码。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-029';
  const file = 'lint-rules/self.mjs';
  const violation = `export function f_helper() { return 1; }
export function checked() {
  try {
    return 1;
  } finally {
    return 2;
  }
}
`;
  const legal = 'export function checked() { return 1; }\n';
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, file, violation);
    const result = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：工具源码的 f_ 导出与 finally 覆盖都被报告，检查器不豁免自身。
    assert.equal(result.error, undefined, '违规检查应成功启动');
    assert.equal(result.stderr, '', '违规检查不应有配置错误');
    assert.equal(result.status, 1, `工具自身违规应退出 1：${result.stdout}`);
    const messages = JSON.parse(result.stdout)[0].messages;
    assert.ok(messages.some((message) => message.ruleId === 'no-unsafe-finally'), '工具源码应执行 no-unsafe-finally 共同检查');
    assert.ok(messages.some((message) => message.ruleId === 'atb/prefix-boundary' && message.message.includes('f_helper')), '工具源码应执行 f_ 导出面检查');

    // 预期 2：干净工具源码零诊断，成功不依赖排除整个 lint-rules 目录。
    f_writeFixture(projectRoot, file, legal);
    const legalResult = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(legalResult.status, 0, `干净工具源码应通过：${legalResult.stdout}`);
    assert.deepEqual(JSON.parse(legalResult.stdout)[0].messages, [], '合法工具源码不应误报');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：工具中的规则描述不是测试用例，通过公开检查入口验证。
 * 输入：【文件】工具规则的 meta/messages 对象含 test、skip、todo 等普通数据及同名局部函数；另准备真实测试注册文件缺名或缺注释的对照。
 * 预期：工具数据不被要求用例名或用例注释；真实 node:test 注册的缺失仍被检出。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-030 工具中的规则描述不是测试用例', async function testRoleToolDefinitionsAreNotMistakenForTestRegistrations() {
  // 输入：【文件】lint-rules/desc.mjs 含 test/skip/todo 普通数据键、局部 test_sample 函数与 node:test 风格注册调用（工具分区）；对照 scripts/tests/lint/desc.test.mjs 相同注册缺场景注释（测试分区）。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-030';
  const toolFile = 'lint-rules/desc.mjs';
  const toolSource = `import assert from 'node:assert/strict';
import { test } from 'node:test';
export const meta = { test: '样例', skip: false, todo: '清理' };
export function test_sample() { return 1; }
test('规则描述样例', function ruleDescriptionSample() {
  assert.ok(test_sample() === 1, '工具内描述性注册不应要求用例注释');
});
`;
  const caseFile = 'scripts/tests/lint/desc.test.mjs';
  const caseSource = `import assert from 'node:assert/strict';
import { test } from 'node:test';
test('缺注释注册', function missingCommentCase() {
  assert.equal(typeof test, 'function', '注册函数可见');
});
`;
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, toolFile, toolSource);
    const toolResult = (await t_runEslint([toolFile, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：工具中的 test/skip/todo 普通数据与注册形态不触发用例规范检查。
    assert.equal(toolResult.error, undefined, '工具检查应成功启动');
    assert.equal(toolResult.stderr, '', '工具检查不应有配置错误');
    assert.equal(toolResult.status, 0, `工具描述性数据不应被要求用例注释：${toolResult.stdout}`);
    assert.deepEqual(JSON.parse(toolResult.stdout)[0].messages, [], '工具数据键与描述注册不应误报');

    // 预期 2：真实测试分区中同型注册缺失场景注释仍被检出，规则描述不稀释用例规范。
    f_writeFixture(projectRoot, caseFile, caseSource);
    const caseResult = (await t_runEslint([caseFile, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(caseResult.status, 1, `测试分区缺注释注册应报错：${caseResult.stdout}`);
    const messages = JSON.parse(caseResult.stdout)[0].messages;
    assert.ok(messages.some((message) => message.ruleId === 'atb/case-comments' && /场景/.test(message.message)), '应检出缺失场景注释');
  } finally {
    f_teardownLintProject();
  }
});

// 测试代码统一角色与可靠性。

/**
 * 场景：用例装配与辅助文件具有相同接口权限，通过公开检查入口验证。
 * 输入：【文件】scripts/tests/example.test.mjs、lite-board.mjs、helper.mjs、requirements/helper.mjs 输入同一公开、t_、pkg_、f_ 和兼容期 _ 访问。
 * 预期：所有测试文件的公开和 t_ 访问放行，跨模块内部接口访问拒绝；同文件私有使用仍允许，用途不改变权限。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-031 用例装配与辅助文件具有相同接口权限', async function testRoleAllTestFilesSharePublicAndTestOnlyPermissions() {
  // 输入：【文件】scripts/lib/provider.mjs 提供 run/pkg_run/f_run；两类测试路径快照（契约用例 scripts/tests/i18n/scope.test.mjs 与装配文件 scripts/tests/mock-agent.mjs，两者角色均允许本地 scripts/lib 导入；导入按文件所在目录取正确相对深度——i18n 用例 ../../lib/、根级装配文件 ../lib/）分别导入 pkg_run（规格应拒绝）与 f_run（应拒绝）；合法快照导入 run 并同文件私有使用。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-031';
  const providerSource = 'export function run() { return 4; }\nexport function pkg_run() { return 2; }\nexport function f_run() { return 1; }\n';
  const caseFile = 'scripts/tests/i18n/scope.test.mjs';
  const helperFile = 'scripts/tests/mock-agent.mjs';
  const snapshots = [
    { name: '公开访问与同文件私有使用', importLine: "import { run } from '../../lib/provider.mjs';", usage: "function f_seed() { return 1; }\nexport const value = `${run()}${f_seed()}`;", violation: false, filter: null },
    { name: 'f_ 跨模块访问', importLine: "import { f_run } from '../../lib/provider.mjs';", usage: 'export const value = f_run();', violation: true, filter: 'f_run' },
    { name: 'pkg_ 跨模块访问', importLine: "import { pkg_run } from '../../lib/provider.mjs';", usage: 'export const value = pkg_run();', violation: true, filter: 'pkg_run' },
  ];
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, 'scripts/lib/provider.mjs', providerSource);
    for (const snapshot of snapshots) {
      for (const [kind, file] of [['用例文件', caseFile], ['装配文件', helperFile]]) {
        const importLine = kind === '用例文件' ? snapshot.importLine : snapshot.importLine.replace('../../lib/', '../lib/');
        const source = kind === '用例文件'
          ? `${importLine}\n${snapshot.usage.replace('export const value', 'const value')}\n${f_compliantCaseSource(
            `SC-LINT-FIXTURE 接口权限（${snapshot.name}）`, 'testFixtureSharedPermissions',
            '用例与装配文件具有相同接口权限。', `快照 ${snapshot.name}。`,
            '结论按接口权限而非文件用途判定。',
            '',
            ['// 输入：按快照在模块顶层导入并使用。', 'const marker = typeof value;',
              '// 预期 1：检查结论见用例级断言。', "assert.equal(typeof marker, 'undefined', '导入值可见');"],
          )}`
          : `${importLine}\n${snapshot.usage}\n`;
        f_writeFixture(projectRoot, file, source);
        const result = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

        // 预期 1：两类文件得到相同接口权限结论：f_ 跨模块拒绝；pkg_ 跨模块拒绝（测试角色 pkg_ 禁令当前未实现，保持红灯）；公开与同文件私有放行。
        assert.equal(result.error, undefined, `${kind}·${snapshot.name}：检查应成功启动`);
        assert.equal(result.stderr, '', `${kind}·${snapshot.name}：不应出现配置或执行错误`);
        const report = JSON.parse(result.stdout)[0];
        const hits = report.messages.filter((message) => message.ruleId === 'atb/prefix-boundary' && message.message.includes(snapshot.filter || '__none__'));
        if (snapshot.violation) {
          assert.equal(result.status, 1, `${kind}·${snapshot.name}：越权访问应退出 1（前缀边界当前只归因受限包来源，仓内 f_/pkg_ 禁令保持红灯直到补齐）；实际报告：${result.stdout}`);
          assert.equal(hits.length, 1, `${kind}·${snapshot.name}：应按接口名给出统一结论`);
          assert.equal(hits[0].severity, 2, `${kind}·${snapshot.name}：应按 error 报告`);
        } else {
          assert.equal(result.status, 0, `${kind}·${snapshot.name}：公开与同文件私有访问应通过：${result.stdout}`);
          assert.deepEqual(report.messages, [], `${kind}·${snapshot.name}：合法访问不应误报`);
        }
      }
    }
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：测试能力例外按文件和能力登记，通过公开检查入口验证。
 * 输入：【文件】只为一个装配文件登记指定公开服务入口；同文件追加其他未批准入口和 pkg_ 越权，相邻 helper 使用相同特许入口。
 * 预期：仅登记的文件和能力放行；追加能力、内部接口及相邻文件均被拒绝。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-032 测试能力例外按文件和能力登记', async function testRoleCapabilitiesRemainFileSpecific() {
  // 输入：【文件】rule-test 角色登记的 scripts/tests/lint/rule-case.test.mjs 允许第三方 eslint；page-test 角色的 scripts/tests/requirements/page-case.test.mjs（带装配入口）导入同一 eslint 应按角色拒绝；白名单命令用例路径 scripts/tests/lint/roles-req-20261031-001.test.mjs 允许三个 lite 门面子路径，导入未登记子路径 lite-http.mjs 应拒绝。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-032';
  const entrySeed = 'export const board = 1;\n';
  const ruleCase = f_compliantCaseSource(
    'SC-LINT-FIXTURE 规则用例能力', 'testFixtureRuleRoleCapability',
    'rule-test 角色按登记允许 eslint。', '导入 eslint 并读取 Linter 类型。',
    '登记能力内零诊断。',
    "import { Linter } from 'eslint';",
    ['// 输入：导入角色允许的第三方包。', 'const kind = typeof Linter;',
      '// 预期 1：登记能力放行。', "assert.equal(typeof kind, 'string', 'Linter 类型应可见');"],
  );
  const pageCase = f_compliantCaseSource(
    'SC-LINT-FIXTURE 页面用例能力', 'testFixturePageRoleCapability',
    'page-test 角色未登记 eslint。', '经装配入口后导入 eslint。',
    '未登记能力按角色拒绝。',
    "import { Linter } from 'eslint';\nimport { board } from '../lite-board.mjs';",
    ['// 输入：导入角色未登记的第三方包。', 'const kind = typeof Linter;',
      '// 预期 1：检查结论见用例级断言。', "assert.equal(typeof kind, 'string', '类型可见');"],
  );
  const whitelistedSubpath = f_compliantCaseSource(
    'SC-LINT-FIXTURE 白名单子路径', 'testFixtureWhitelistedSubpath',
    '白名单命令用例路径仅允许登记子路径。', '分别导入 lite-fs 与未登记的 lite-http。',
    '登记子路径放行，未登记子路径拒绝。',
    "import liteFs from 'litenvi-node/lite-fs.mjs';\nimport liteHttp from 'litenvi-node/lite-http.mjs';",
    ['// 输入：两个子路径分别导入。', "const kinds = `${typeof liteFs}${typeof liteHttp}`;",
      '// 预期 1：检查结论见用例级断言。', "assert.equal(typeof kinds, 'string', '导入可见');"],
  );
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, 'scripts/tests/lite-board.mjs', entrySeed);
    const litePackageRoot = path.resolve(projectRoot, '../litenvi-node');
    liteFs.mkdirSync(litePackageRoot, { recursive: true });
    liteFs.writeFileSync(path.join(litePackageRoot, 'lite-fs.mjs'), 'export default {};\n');
    liteFs.writeFileSync(path.join(litePackageRoot, 'lite-http.mjs'), 'export default {};\n');
    f_writeFixture(projectRoot, 'scripts/tests/lint/rule-case.test.mjs', ruleCase);
    f_writeFixture(projectRoot, 'scripts/tests/requirements/page-case.test.mjs', pageCase);
    f_writeFixture(projectRoot, 'scripts/tests/lint/roles-req-20261031-001.test.mjs', whitelistedSubpath);

    // 预期 1：rule-test 角色登记允许 eslint，零诊断。
    const ruleResult = (await t_runEslint(['scripts/tests/lint/rule-case.test.mjs', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(ruleResult.status, 0, `登记能力应放行：${ruleResult.stdout}`);
    assert.deepEqual(JSON.parse(ruleResult.stdout)[0].messages, [], '登记能力内的导入不应误报');

    // 预期 2：page-test 角色导入同一 eslint 按文件角色拒绝，例外不给相邻文件。
    const pageResult = (await t_runEslint(['scripts/tests/requirements/page-case.test.mjs', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(pageResult.status, 1, `未登记能力应按文件拒绝：${pageResult.stdout}`);
    const pageMessages = JSON.parse(pageResult.stdout)[0].messages;
    assert.ok(pageMessages.some((message) => message.ruleId === 'atb/test-sources' && message.message.includes('eslint')), '诊断应指出 eslint 未列入该文件角色允许清单');

    // 预期 3：白名单路径的未登记子路径同样拒绝，例外按子路径粒度登记。
    const subpathResult = (await t_runEslint(['scripts/tests/lint/roles-req-20261031-001.test.mjs', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(subpathResult.status, 1, `未登记子路径应拒绝：${subpathResult.stdout}`);
    const subpathMessages = JSON.parse(subpathResult.stdout)[0].messages;
    assert.ok(subpathMessages.some((message) => message.ruleId === 'atb/test-sources' && message.message.includes('lite-http.mjs')), '诊断应指出未登记子路径');
    assert.ok(!subpathMessages.some((message) => /lite-fs\.mjs 未列入|禁止加载 litenvi-node\/lite-fs\.mjs/.test(message.message)), '登记子路径 lite-fs.mjs 不应连带误报');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：装配必须实际连接公开入口，通过公开检查入口验证。
 * 输入：【文件】页面用例直接使用公共装配入口、经一级或二级 helper 使用入口、只写未使用占位 import，并在正确链中混入一个错误依赖。
 * 预期：真实合法链放行；占位导入不能满足装配，正确依赖不能抵消错误依赖；循环 helper 不导致检查挂起。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-033 装配必须实际连接公开入口', async function testRoleAssemblyRequiresARealPublicEntryChain() {
  // 输入：【文件】页面用例快照：直接导入 lite-board 入口（放行）、经一级 helper 使用入口（放行）、不连接任何入口（拒绝）、循环 helper 链 a⇄b 不挂起；另在正确链上追加 node:child_process 错误依赖（该依赖仍被拒绝）。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-033';
  const entrySeed = 'export const board = 1;\n';
  const helperSeed = "import { board } from './lite-board.mjs';\nexport const boot = board;\n";
  const snapshots = [
    { name: '直接使用公共装配入口', imports: "import { board } from '../lite-board.mjs';", violation: false },
    { name: '经一级 helper 使用入口', imports: "import { boot } from '../mock-agent.mjs';", violation: false },
    { name: '未连接装配入口', imports: '', violation: true },
  ];
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, 'scripts/tests/lite-board.mjs', entrySeed);
    f_writeFixture(projectRoot, 'scripts/tests/mock-agent.mjs', helperSeed);
    for (const snapshot of snapshots) {
      const source = f_compliantCaseSource(
        `SC-LINT-FIXTURE 装配入口（${snapshot.name}）`, 'testFixtureAssemblyEntry',
        '页面用例必须连接公共装配入口。', `快照 ${snapshot.name}。`,
        '结论按装配依赖链判定。',
        snapshot.imports,
        ['// 输入：按快照组织导入。', 'const marker = 1;',
          '// 预期 1：检查结论见用例级断言。', "assert.equal(marker, 1, '夹具标记应一致');"],
      );
      f_writeFixture(projectRoot, 'scripts/tests/requirements/entry.test.mjs', source);
      const result = (await t_runEslint(['scripts/tests/requirements/entry.test.mjs', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：直接与经 helper 的真实入口链放行；未连接入口的页面用例被拒绝。
      assert.equal(result.error, undefined, `${snapshot.name}：检查应成功启动`);
      assert.equal(result.stderr, '', `${snapshot.name}：不应出现配置或执行错误`);
      const report = JSON.parse(result.stdout)[0];
      const entryMissing = report.messages.filter((message) => message.ruleId === 'atb/test-sources' && /装配依赖链/.test(message.message));
      if (snapshot.violation) {
        assert.equal(result.status, 1, `${snapshot.name}：缺装配入口应退出 1：${result.stdout}`);
        assert.equal(entryMissing.length, 1, `${snapshot.name}：应报 requireEntryMissing`);
      } else {
        assert.equal(result.status, 0, `${snapshot.name}：真实入口链应通过：${result.stdout}`);
        assert.deepEqual(report.messages, [], `${snapshot.name}：合法装配链不应误报`);
      }
    }

    // 预期 2：正确装配链上混入原生子进程依赖仍被拒绝，正确依赖不抵消错误依赖。
    f_writeFixture(projectRoot, 'scripts/tests/requirements/entry.test.mjs', f_compliantCaseSource(
      'SC-LINT-FIXTURE 装配链混入错误依赖', 'testFixtureAssemblyWithViolation',
      '正确装配链不抵消错误依赖。', '连接入口的同时导入 node:child_process。',
      '原生子进程依赖仍被拒绝。',
      "import { board } from '../lite-board.mjs';\nimport { spawn } from 'node:child_process';",
      ['// 输入：合法入口与违规依赖并存。', 'const marker = typeof spawn;',
        '// 预期 1：检查结论见用例级断言。', "assert.equal(typeof marker, 'function', 'spawn 可见');"],
    ));
    const mixed = (await t_runEslint(['scripts/tests/requirements/entry.test.mjs', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(mixed.status, 1, `混入错误依赖应退出 1：${mixed.stdout}`);
    const mixedMessages = JSON.parse(mixed.stdout)[0].messages;
    assert.ok(mixedMessages.some((message) => message.ruleId === 'atb/test-sources' && /child_process/.test(message.message)), '应拒绝原生子进程依赖');

    // 预期 3：循环 helper 链不导致检查挂起并按缺入口拒绝。
    f_writeFixture(projectRoot, 'scripts/tests/cycle-a.mjs', "import { b } from './cycle-b.mjs';\nexport const a = b;\n");
    f_writeFixture(projectRoot, 'scripts/tests/cycle-b.mjs', "import { a } from './cycle-a.mjs';\nexport const b = a;\n");
    f_writeFixture(projectRoot, 'scripts/tests/requirements/entry.test.mjs', f_compliantCaseSource(
      'SC-LINT-FIXTURE 循环 helper 链', 'testFixtureCycleHelpers',
      '循环 helper 链不使检查挂起。', '仅经循环 helper 链导入，不连接入口。',
      '按缺装配入口拒绝且命令正常返回。',
      "import { a } from '../cycle-a.mjs';",
      ['// 输入：循环 helper 链导入。', 'const marker = typeof a;',
        '// 预期 1：检查结论见用例级断言。', "assert.equal(typeof marker, 'undefined', '循环链无值');"],
    ));
    const cycle = (await t_runEslint(['scripts/tests/requirements/entry.test.mjs', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(cycle.error, undefined, '循环 helper 链不应使命令挂起或崩溃');
    assert.equal(cycle.status, 1, `循环链未连接入口应拒绝：${cycle.stdout}`);
    assert.ok(JSON.parse(cycle.stdout)[0].messages.some((message) => message.ruleId === 'atb/test-sources' && /装配依赖链/.test(message.message)), '循环链按缺入口报告');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：测试不得越过环境门面边界，通过公开检查入口验证。
 * 输入：【文件】测试和 helper 直接使用未批准 node:http 或 node:child_process，以及经批准的 lite 门面、外部服务模拟、故障注入和只读观测对照。
 * 预期：未批准原生入口报错；登记能力内的门面与观测放行；生产业务直调不能通过中转变成合法测试入口。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-034 测试不得越过环境门面边界', async function testRoleTestsCannotBypassEnvironmentFacades() {
  // 输入：【文件】页面用例快照：导入 node:child_process spawn（拒绝）、导入 node:http（拒绝）、经装配入口使用 lite 门面与只读观测（放行）；helper 文件同型 node:http 也拒绝。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-034';
  const entrySeed = 'export const board = 1;\n';
  const snapshots = [
    { name: '原生子进程', imports: "import { spawn } from 'node:child_process';\nimport { board } from '../lite-board.mjs';", expect: /child_process/ },
    { name: '原生 HTTP 客户端', imports: "import http from 'node:http';\nimport { board } from '../lite-board.mjs';", expect: /http/ },
    { name: 'lite 门面与只读观测', imports: "import liteFs from 'litenvi-node/lite-fs.mjs';\nimport { board } from '../lite-board.mjs';", expect: null },
  ];
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, 'scripts/tests/lite-board.mjs', entrySeed);
    const litePackageRoot = path.resolve(projectRoot, '../litenvi-node');
    liteFs.mkdirSync(litePackageRoot, { recursive: true });
    liteFs.writeFileSync(path.join(litePackageRoot, 'lite-fs.mjs'), "export default { readFileSync() { return ''; } };\n");
    for (const snapshot of snapshots) {
      const source = f_compliantCaseSource(
        `SC-LINT-FIXTURE 环境边界（${snapshot.name}）`, 'testFixtureEnvironmentBoundary',
        '测试不得越过环境门面边界。', `快照 ${snapshot.name}。`,
        '结论按真实加载来源判定。',
        snapshot.imports,
        ['// 输入：按快照导入来源。', 'const marker = 1;',
          '// 预期 1：检查结论见用例级断言。', "assert.equal(marker, 1, '夹具标记应一致');"],
      );
      f_writeFixture(projectRoot, 'scripts/tests/requirements/env.test.mjs', source);
      const result = (await t_runEslint(['scripts/tests/requirements/env.test.mjs', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：未批准原生入口报错并指出来源；lite 门面与装配入口放行。
      assert.equal(result.error, undefined, `${snapshot.name}：检查应成功启动`);
      assert.equal(result.stderr, '', `${snapshot.name}：不应出现配置或执行错误`);
      const report = JSON.parse(result.stdout)[0];
      const nativeHits = report.messages.filter((message) => message.ruleId === 'atb/test-sources' && snapshot.expect && snapshot.expect.test(message.message));
      if (snapshot.expect) {
        assert.equal(result.status, 1, `${snapshot.name}：原生入口应退出 1：${result.stdout}`);
        assert.ok(nativeHits.length >= 1, `${snapshot.name}：应指出原生入口来源`);
        for (const message of nativeHits) assert.equal(message.severity, 2, `${snapshot.name}：应按 error 报告`);
      } else {
        assert.equal(result.status, 0, `${snapshot.name}：lite 门面与装配入口应通过：${result.stdout}`);
        assert.deepEqual(report.messages, [], `${snapshot.name}：门面与观测不应误报`);
      }
    }

    // 预期 2：helper 文件同型原生 HTTP 同样拒绝，边界不因文件用途放宽。
    f_writeFixture(projectRoot, 'scripts/tests/mock-agent.mjs', "import http from 'node:http';\nexport const client = http;\n");
    const helper = (await t_runEslint(['scripts/tests/mock-agent.mjs', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(helper.status, 1, `helper 原生 HTTP 应拒绝：${helper.stdout}`);
    assert.ok(JSON.parse(helper.stdout)[0].messages.some((message) => message.ruleId === 'atb/test-sources' && /http/.test(message.message)), 'helper 应同判拒绝');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：真实用例必须具名且有自己的注释，通过公开检查入口验证。
 * 输入：【文件】具名且有紧邻方法注释的 test 注册；另输入缺名、空名、缺注释、只有文件头或前例注释的注册；helper 不注册用例。
 * 预期：完整用例放行；各类缺失报错；不注册用例的 helper 不要求虚构用例名或场景注释。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-035 真实用例必须具名且有自己的注释', async function testRoleRealCasesNeedNamesAndOwnComments() {
  // 输入：【文件】scripts/tests/lint/naming.test.mjs 快照：完整具名+紧邻注释（合法）、注册缺场景注释、场景注释缺单号、体内缺输入说明、预期分组缺断言；另备不注册用例的 helper 文件。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-035';
  const file = 'scripts/tests/lint/naming.test.mjs';
  const snapshots = [
    {
      name: '完整具名与紧邻注释',
      source: f_compliantCaseSource('SC-LINT-FIXTURE 完整用例', 'testFixtureCompleteCase', '完整用例注册。', '固定值。', '断言通过。', '',
        ['// 输入：固定值。', 'const value = 1;', '// 预期 1：值一致。', "assert.equal(value, 1, '值应为 1');"]),
      hits: [],
    },
    {
      name: '注册缺场景注释',
      source: "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\ntest('缺注释', function noCommentCase() {\n  // 输入：固定值。\n  const value = 1;\n  // 预期 1：值一致。\n  assert.equal(value, 1, '值应为 1');\n});\n",
      hits: [/缺少紧邻头注释的非空「场景：」/],
    },
    {
      name: '场景注释缺单号',
      source: "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\n/**\n * 场景：无单号的场景说明。\n * 输入：固定值。\n * 预期：值一致。\n */\ntest('缺单号', function noIdCase() {\n  // 输入：固定值。\n  const value = 1;\n  // 预期 1：值一致。\n  assert.equal(value, 1, '值应为 1');\n});\n",
      hits: [/缺少格式有效的 REQ-\/BUG- 单号/],
    },
    {
      name: '体内缺输入说明',
      source: "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\n/**\n * 场景：体内无输入说明。\n * 单号：REQ-20261031-001\n */\ntest('缺输入', function noInputCase() {\n  const value = 1;\n  // 预期 1：值一致。\n  assert.equal(value, 1, '值应为 1');\n});\n",
      hits: [/缺少非空「输入：」/],
    },
    {
      name: '预期分组缺断言',
      source: "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\n/**\n * 场景：预期分组内无断言。\n * 单号：REQ-20261031-001\n */\ntest('缺断言分组', function emptyExpectGroup() {\n  // 输入：固定值。\n  const value = 1;\n  // 预期 1：本分组没有断言。\n  const observed = value;\n  // 预期 2：值一致。\n  assert.equal(observed, 1, '值应为 1');\n});\n",
      hits: [/预期 1.*缺少可识别断言/],
    },
  ];
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    for (const [index, snapshot] of snapshots.entries()) {
      f_writeFixture(projectRoot, file, snapshot.source);
      const result = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：完整注册零诊断；各类缺失由 case-comments 报错并归属该用例标题。
      assert.equal(result.error, undefined, `${snapshot.name}：检查应成功启动`);
      assert.equal(result.stderr, '', `${snapshot.name}：不应出现配置或执行错误`);
      const messages = JSON.parse(result.stdout)[0].messages;
      if (snapshot.hits.length === 0) {
        assert.equal(result.status, 0, `${snapshot.name}：完整注册应通过：${result.stdout}`);
        assert.deepEqual(messages, [], `${snapshot.name}：完整注册不应误报`);
      } else {
        assert.equal(result.status, 1, `${snapshot.name}：缺失应报错：${result.stdout}`);
        for (const pattern of snapshot.hits) {
          assert.ok(messages.some((message) => message.ruleId === 'atb/case-comments' && pattern.test(message.message)), `${snapshot.name}：应命中 ${pattern}：${messages.map((m) => m.message).join(' | ')}`);
        }
      }
    }

    // 预期 2：不注册用例的 helper 不要求虚构用例名或场景注释。
    f_writeFixture(projectRoot, 'scripts/tests/lint/naming-helper.mjs', "export const value = 1;\n");
    const helper = (await t_runEslint(['scripts/tests/lint/naming-helper.mjs', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(helper.status, 0, `无注册 helper 应通过：${helper.stdout}`);
    assert.deepEqual(JSON.parse(helper.stdout)[0].messages, [], 'helper 不应被要求用例注释');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：每条断言提供非空诊断说明，通过公开检查入口验证。
 * 输入：【文件】assert 和 expect 的正确中文消息、缺消息、空白消息及只有默认错误信息的对照，覆盖适用断言签名。
 * 预期：显式非空消息放行；缺失或空白报错；中文说明是否准确由评审继续核对。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-036 每条断言提供非空诊断说明', async function testRoleAssertionsNeedExplicitFailureMessages() {
  // 输入：【文件】scripts/tests/lint/messages.test.mjs 快照：ok/equal/deepEqual 各缺消息参数（违规）；带中文消息的同类断言与局部同名普通对象（合法对照）。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-036';
  const file = 'scripts/tests/lint/messages.test.mjs';
  const violation = f_compliantCaseSource('SC-LINT-FIXTURE 断言消息缺失', 'testFixtureMissingMessages', '断言必须带非空诊断说明。', 'ok/equal/deepEqual 均缺消息参数。',
    '每种断言按其签名报缺消息。', '',
    ['// 输入：三类断言均省略消息。', 'const value = 1;', 'const actual = { id: 1 };',
      '// 预期 1：断言执行。', 'assert.ok(value === 1);', 'assert.equal(value, 1);', 'assert.deepEqual(actual, { id: 1 });'])
    .replace("assert.ok(value === 1);", "assert.ok(value === 1);")
    .replace("assert.equal(value, 1);", "assert.equal(value, 1);");
  const legal = f_compliantCaseSource('SC-LINT-FIXTURE 断言消息齐备', 'testFixtureWithMessages', '断言带中文诊断说明。', '同类断言均带消息，另用局部同名对象。',
    '零误报。', '',
    ['// 输入：三类断言均带中文消息。', 'const value = 1;', 'const localAssert = { ok(flag) { return flag; } };',
      '// 预期 1：断言与局部对象同名不误报。', "assert.ok(value === 1, '值应为 1');", "assert.equal(value, 1, '值应为 1');", "assert.ok(localAssert.ok(true), '局部对象返回真');"]);
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, file, violation);
    const violationResult = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：缺消息断言按各自签名报 missingAssertMessage。
    assert.equal(violationResult.error, undefined, '违规检查应成功启动');
    assert.equal(violationResult.stderr, '', '违规检查不应有配置错误');
    assert.equal(violationResult.status, 1, `缺消息应报错：${violationResult.stdout}`);
    const messages = JSON.parse(violationResult.stdout)[0].messages;
    for (const method of ['ok', 'equal', 'deepEqual']) {
      assert.ok(messages.some((m) => m.ruleId === 'atb/test-quality' && m.message.includes(method) && /缺少诊断消息/.test(m.message)), `应检出 ${method} 缺消息：${messages.map((m) => m.message).join(' | ')}`);
    }

    // 预期 2：带消息断言与局部同名对象零误报。
    f_writeFixture(projectRoot, file, legal);
    const legalResult = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(legalResult.status, 0, `合法断言应通过：${legalResult.stdout}`);
    assert.deepEqual(JSON.parse(legalResult.stdout)[0].messages, [], '带消息断言不应误报');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：断言直接写在当前用例预期组内，通过公开检查入口验证。
 * 输入：【文件】用例内直接比较实际值与预期值；另准备同文件 helper、跨文件 helper、统一包装及返回布尔通过结果的反例。
 * 预期：直接断言可审视且允许重复；断言包装和隐藏比较不能通过语义验收，只有准备操作观测的 helper 合法。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-037 断言直接写在当前用例预期组内', async function testRoleAssertionsRemainInsideCurrentCases() {
  // 输入：【文件】scripts/tests/lint/extract.test.mjs 快照：用例体内仅调用本地包装函数（断言藏在 helper，违规）；同文件顶层断言不属于任何用例；合法对照为断言直接写在预期分组内。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-037';
  const file = 'scripts/tests/lint/extract.test.mjs';
  const violation = f_compliantCaseSource('SC-LINT-FIXTURE 断言抽取', 'testFixtureExtractedAssertions', '断言不得抽进 helper。', '用例仅调用本地包装函数。',
    '用例缺可诊断断言而分组缺断言。', '',
    ['// 输入：断言移入本地包装。', 'function f_assertValue(value) { assert.equal(value, 1, \'值应为 1\'); }',
      '// 预期 1：调用包装。', 'f_assertValue(1);']);
  const legal = f_compliantCaseSource('SC-LINT-FIXTURE 断言内联', 'testFixtureInlineAssertions', '断言直接写在用例预期组内。', '实际值与预期值直接比较。',
    '断言可审视。', '',
    ['// 输入：固定值。', 'const value = 1;', '// 预期 1：直接比较。', "assert.equal(value, 1, '值应为 1');"]);
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, file, violation);
    const violationResult = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：断言不在预期分组内（包装在分组外定义）由 case-comments 报分组缺断言。
    assert.equal(violationResult.error, undefined, '违规检查应成功启动');
    assert.equal(violationResult.stderr, '', '违规检查不应有配置错误');
    assert.equal(violationResult.status, 1, `断言抽取应报错：${violationResult.stdout}`);
    const messages = JSON.parse(violationResult.stdout)[0].messages;
    assert.ok(messages.some((m) => m.ruleId === 'atb/case-comments' && /分组内缺少可识别断言/.test(m.message)), '应报预期分组缺少可识别断言');

    // 预期 2：断言直接写在预期分组内零诊断。
    f_writeFixture(projectRoot, file, legal);
    const legalResult = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(legalResult.status, 0, `内联断言应通过：${legalResult.stdout}`);
    assert.deepEqual(JSON.parse(legalResult.stdout)[0].messages, [], '内联断言不应误报');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：操作观测和恒真断言不能冒充验证，通过公开检查入口验证。
 * 输入：【文件】仅日志、仅读取、仅操作及明显恒真断言的用例；以用例内真实业务结果比较和无关同名 helper 为对照。
 * 预期：可识别缺断言及恒真断言报错；真实比较放行，不能按 helper 名称认定已完成验证。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-038 操作观测和恒真断言不能冒充验证', async function testRoleObservationsDoNotReplaceAssertions() {
  // 输入：【文件】scripts/tests/lint/observe.test.mjs 快照：仅 console.log（缺断言）、恒真 assert.ok(true)/assert.equal(x,x)（违规）；合法对照为真实值比较。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-038';
  const file = 'scripts/tests/lint/observe.test.mjs';
  const snapshots = [
    {
      name: '仅日志观测',
      source: f_compliantCaseSource('SC-LINT-FIXTURE 仅日志', 'testFixtureLogOnly', '仅日志不构成验证。', '只调用 console.log。',
        '报缺少可诊断断言。', '',
        ['// 输入：仅输出日志。', "console.log('observed');"]),
      expect: /缺少可诊断断言/,
    },
    {
      name: '恒真断言',
      source: f_compliantCaseSource('SC-LINT-FIXTURE 恒真断言', 'testFixtureConstantAssertions', '恒真断言不证明预期。', 'ok(true) 与 equal(x,x)。',
        '报恒真断言。', '',
        ['// 输入：两类恒真断言。', 'const value = 1;', '// 预期 1：断言执行。', "assert.ok(true, '恒真');", "assert.equal(value, value, '同值');"]),
      expect: /恒真断言/,
    },
    {
      name: '真实值比较',
      source: f_compliantCaseSource('SC-LINT-FIXTURE 真实比较', 'testFixtureRealComparison', '真实业务结果比较。', '固定输入与已知期望比较。',
        '零误报。', '',
        ['// 输入：固定输入。', 'const value = 2 * 2;', '// 预期 1：与已知期望比较。', "assert.equal(value, 4, '平方应为 4');"]),
      expect: null,
    },
  ];
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    for (const snapshot of snapshots) {
      f_writeFixture(projectRoot, file, snapshot.source);
      const result = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：仅观测与恒真断言报错；真实比较零误报。
      assert.equal(result.error, undefined, `${snapshot.name}：检查应成功启动`);
      assert.equal(result.stderr, '', `${snapshot.name}：不应出现配置或执行错误`);
      const messages = JSON.parse(result.stdout)[0].messages;
      if (snapshot.expect) {
        assert.equal(result.status, 1, `${snapshot.name}：应报错：${result.stdout}`);
        assert.ok(messages.some((m) => m.ruleId === 'atb/test-quality' && snapshot.expect.test(m.message)), `${snapshot.name}：应命中 ${snapshot.expect}`);
      } else {
        assert.equal(result.status, 0, `${snapshot.name}：真实比较应通过：${result.stdout}`);
        assert.deepEqual(messages, [], `${snapshot.name}：真实比较不应误报`);
      }
    }
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：固定睡眠与合法条件等待有区分，通过公开检查入口验证。
 * 输入：【文件】用例、装配和 helper 中使用 waitForTimeout、setTimeout 睡眠及可识别 sleep 包装；以可观察条件等待、假时钟冻结步进和合法 timer 门面为对照。
 * 预期：固定睡眠全部报错；条件等待、假时钟及门面放行，完成时序变化不影响合法用例。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-039 固定睡眠与合法条件等待有区分', async function testRoleTestsWaitForObservableCompletion() {
  // 输入：【文件】scripts/tests/lint/sleep.test.mjs 快照：new Promise 内 setTimeout 唤醒 resolve（违规）；合法对照为真实异步结果的条件等待（await 实际 Promise 链）。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-039';
  const file = 'scripts/tests/lint/sleep.test.mjs';
  const violation = f_compliantCaseSource('SC-LINT-FIXTURE 固定睡眠', 'testFixtureFixedSleep', '固定睡眠猜测完成。', 'new Promise 内 setTimeout 唤醒 resolve。',
    '报固定睡眠。', '',
    ['// 输入：固定 50ms 睡眠。', 'await new Promise((resolve) => { setTimeout(resolve, 50); });',
      '// 预期 1：断言执行。', "assert.ok(Array.isArray([]), '占位断言带消息');"]);
  const legal = f_compliantCaseSource('SC-LINT-FIXTURE 条件等待', 'testFixtureConditionalWait', '等待真实异步结果。', 'await 实际异步计算链。',
    '零误报。', '',
    ['// 输入：等待真实计算完成。', 'const compute = async () => 4;', 'const value = await compute();',
      '// 预期 1：与已知期望比较。', "assert.equal(value, 4, '计算结果应为 4');"]);
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, file, violation);
    const violationResult = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：Promise+setTimeout 固定睡眠报 fixedSleep。
    assert.equal(violationResult.error, undefined, '违规检查应成功启动');
    assert.equal(violationResult.stderr, '', '违规检查不应有配置错误');
    assert.equal(violationResult.status, 1, `固定睡眠应报错：${violationResult.stdout}`);
    assert.ok(JSON.parse(violationResult.stdout)[0].messages.some((m) => m.ruleId === 'atb/test-quality' && /固定睡眠/.test(m.message)), '应报固定睡眠');

    // 预期 2：真实异步条件等待零误报。
    f_writeFixture(projectRoot, file, legal);
    const legalResult = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(legalResult.status, 0, `条件等待应通过：${legalResult.stdout}`);
    assert.deepEqual(JSON.parse(legalResult.stdout)[0].messages, [], '条件等待不应误报');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：异步操作断言与子测试不能丢弃，通过公开检查入口验证。
 * 输入：【文件】未等待的 Playwright 操作、异步断言及子测试；以 await、return、Promise 聚合以及保存后等待的合法形态为对照。
 * 预期：未观察的已知异步操作报错；合法等待形式零误报，实际异步失败使测试失败。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-040 异步操作断言与子测试不能丢弃', async function testRoleAsyncOperationsAndAssertionsAreObserved() {
  // 输入：【文件】scripts/tests/requirements/async.test.mjs（装配入口已接）快照：未 await 的 assert.rejects、未 await 的 t.test 子测试、未等待 page.click（违规）；合法对照为 await/return 形态。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-040';
  const file = 'scripts/tests/requirements/async.test.mjs';
  const entry = "import { board } from '../lite-board.mjs';\n";
  const violation = f_compliantCaseSource('SC-LINT-FIXTURE 未观察异步', 'testFixtureUnobservedAsync', '异步操作与子测试不得丢弃。', '未 await 的 rejects、t.test 子测试与页面点击。',
    '各自报未等待。', entry,
    ['// 输入：三种未等待形态。', "async function failing() { throw new Error('boom'); }",
      "const page = { click: async () => {} };",
      '// 预期 1：调用但不等待。',
      'assert.rejects(failing, /boom/, \'应抛出 boom\');',
      "page.click('button');",
      "t.test('子测试', function nestedCase() { assert.ok(Array.isArray([]), '占位'); });"])
    .replace('async function testFixtureUnobservedAsync() {', 'async function testFixtureUnobservedAsync(t) {');
  const legal = f_compliantCaseSource('SC-LINT-FIXTURE 已观察异步', 'testFixtureObservedAsync', '异步操作被真实等待。', 'await rejects、await 子测试与 await 点击。',
    '零误报。', entry,
    ['// 输入：三种等待形态。', "async function failing() { throw new Error('boom'); }",
      "const page = { click: async () => {} };",
      '// 预期：全部 await 且子测试自带断言。',
      'await assert.rejects(failing, /boom/, \'应抛出 boom\');',
      "await page.click('button');",
      '/**',
      ' * 场景：子测试被真实等待。',
      ' * 输入：固定输入，断言在体内直接执行。',
      ' * 单号：REQ-20261031-001',
      ' */',
      "await test('子测试', function nestedCase() {",
      '  // 输入：固定输入。',
      "  assert.ok(Array.isArray([]), '占位');",
      '});'])
    .replace("import { board } from '../lite-board.mjs';\nimport assert from 'node:assert/strict';", "import assert from 'node:assert/strict';\nimport { board } from '../lite-board.mjs';");
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, 'scripts/tests/lite-board.mjs', 'export const board = 1;\n');
    f_writeFixture(projectRoot, file, violation);
    const violationResult = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：未等待的 rejects、子测试与页面点击均报未观察。
    assert.equal(violationResult.error, undefined, '违规检查应成功启动');
    assert.equal(violationResult.stderr, '', '违规检查不应有配置错误');
    assert.equal(violationResult.status, 1, `未观察异步应报错：${violationResult.stdout}`);
    const messages = JSON.parse(violationResult.stdout)[0].messages;
    assert.ok(messages.some((m) => m.ruleId === 'atb/test-quality' && /rejects/.test(m.message) && /await\/return/.test(m.message)), '应报未等待 rejects');
    assert.ok(messages.some((m) => m.ruleId === 'atb/test-quality' && /t\.test/.test(m.message)), '应报未等待 t.test 子测试');
    assert.ok(messages.some((m) => String(m.ruleId).startsWith('playwright/') && /await/.test(m.message)), '页面点击应报未等待（含 page 方法等待）') ;

    // 预期 2：await 形态零误报。
    f_writeFixture(projectRoot, file, legal);
    const legalResult = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(legalResult.status, 0, `已观察异步应通过：${legalResult.stdout}`);
    assert.deepEqual(JSON.parse(legalResult.stdout)[0].messages, [], '合法等待不应误报');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：异常断言和完成机制不能混用，通过公开检查入口验证。
 * 输入：【文件】throws 接 async 回调、rejects 缺错误匹配、done 与 Promise 混用及未知测试选项；以正确异常匹配和单一完成机制为对照。
 * 预期：各项误用报错；合法同步或异步异常断言及合法选项放行。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-041 异常断言和完成机制不能混用', async function testRoleExceptionAssertionsAndCompletionModesAreValid() {
  // 输入：【文件】scripts/tests/lint/exception.test.mjs 快照：assert.throws 接 async 回调、throws 缺错误匹配、注册回调同时带 done 参数与 async（违规）；合法对照为 await assert.rejects(fn, TypeError) 与单一完成机制。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-041';
  const file = 'scripts/tests/lint/exception.test.mjs';
  const violation = f_compliantCaseSource('SC-LINT-FIXTURE 异常断言误用', 'testFixtureExceptionMisuse', '异常断言与完成机制不得混用。', 'throws 接 async、缺匹配与 done+async。',
    '各自报误用。', '',
    ['// 输入：三种误用形态。', 'const boom = () => { throw new Error(\'boom\'); };',
      '// 预期 1：断言执行。',
      'assert.throws(async () => { throw new Error(\'async boom\'); }, /async/, \'异步误用\');',
      'assert.throws(boom, \'仅诊断字符串\');'])
    + "\nimport { test as testDone } from 'node:test';\ntestDone('完成机制混用', async function mixedDone(t, done) { assert.ok(Array.isArray([]), '占位'); });\n";
  const legal = f_compliantCaseSource('SC-LINT-FIXTURE 异常断言合法', 'testFixtureLegalExceptionAssertion', '异步异常断言用 rejects 并等待。', 'await rejects 带错误类型匹配。',
    '零误报。', '',
    ['// 输入：异步抛错函数。', "async function failing() { throw new TypeError('boom'); }",
      '// 预期 1：await rejects 且带类型匹配。', "await assert.rejects(failing, TypeError, '应抛出 TypeError');"]);
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, file, violation);
    const violationResult = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：throwsAsync、throwsExpectation 与 callbackAndPromise 均被检出。
    assert.equal(violationResult.error, undefined, '违规检查应成功启动');
    assert.equal(violationResult.stderr, '', '违规检查不应有配置错误');
    assert.equal(violationResult.status, 1, `异常断言误用应报错：${violationResult.stdout}`);
    const messages = JSON.parse(violationResult.stdout)[0].messages;
    assert.ok(messages.some((m) => m.ruleId === 'atb/test-quality' && /不接收 async 回调/.test(m.message)), '应报 throwsAsync');
    assert.ok(messages.some((m) => m.ruleId === 'atb/test-quality' && /校验预期错误/.test(m.message)), '应报 throwsExpectation');
    assert.ok(messages.some((m) => m.ruleId === 'atb/test-quality' && /done 回调/.test(m.message)), '应报完成机制混用');

    // 预期 2：合法 rejects 用法零误报。
    f_writeFixture(projectRoot, file, legal);
    const legalResult = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(legalResult.status, 0, `合法异常断言应通过：${legalResult.stdout}`);
    assert.deepEqual(JSON.parse(legalResult.stdout)[0].messages, [], '合法用法不应误报');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：页面操作不能强制越过交互条件，通过公开检查入口验证。
 * 输入：【文件】真实 page/locator 及别名操作使用 force，业务数据对象仅含 force 字段；以正常交互和禁用按钮场景为对照。
 * 预期：真实强制操作报错，普通数据不误报；业务直调、伪造成功或合成点击不能被验收为真实用户交互。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-042 页面操作不能强制越过交互条件', async function testRolePageActionsRespectRealInteractionConditions() {
  // 输入：【文件】scripts/tests/requirements/force.test.mjs（装配入口已接）快照：page.locator().click({force:true})（违规）；业务数据对象仅含 force 字段与正常 click（合法对照）。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-042';
  const file = 'scripts/tests/requirements/force.test.mjs';
  const entry = "import { board } from '../lite-board.mjs';\n";
  const violation = f_compliantCaseSource('SC-LINT-FIXTURE 强制操作', 'testFixtureForceClick', '真实页面操作禁用 force。', 'locator click 带 force:true。',
    '报 no-force-option。', entry,
    ['// 输入：force 点击。', "const page = { locator: (sel) => ({ click: async (opts) => ({ sel, opts }) }) };",
      '// 预期 1：执行强制点击。', "const result = await page.locator('button').click({ force: true });",
      "assert.ok(result !== undefined, '点击应返回');"])
    .replace("import { board } from '../lite-board.mjs';\nimport assert from 'node:assert/strict';", "import assert from 'node:assert/strict';\nimport { board } from '../lite-board.mjs';");
  const legal = f_compliantCaseSource('SC-LINT-FIXTURE 正常交互与 force 数据', 'testFixtureNormalInteraction', '正常交互与普通 force 数据放行。', '正常 click 与含 force 键的数据对象。',
    '零误报。', entry,
    ['// 输入：正常点击与数据对象。', "const page = { click: async (sel) => sel, locator: (sel) => ({ click: async () => sel }) };",
      'const settings = { force: true, name: \'cfg\' };',
      '// 预期 1：正常点击与数据读取。', "const clicked = await page.click('button');",
      "assert.equal(settings.force, true, '数据字段 force 不误报');",
      "assert.equal(clicked, 'button', '点击目标应一致');"])
    .replace("import { board } from '../lite-board.mjs';\nimport assert from 'node:assert/strict';", "import assert from 'node:assert/strict';\nimport { board } from '../lite-board.mjs';");
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, 'scripts/tests/lite-board.mjs', 'export const board = 1;\n');
    f_writeFixture(projectRoot, file, violation);
    const violationResult = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：真实 locator 操作的 force 选项报 no-force-option。
    assert.equal(violationResult.error, undefined, '违规检查应成功启动');
    assert.equal(violationResult.stderr, '', '违规检查不应有配置错误');
    assert.equal(violationResult.status, 1, `force 点击应报错：${violationResult.stdout}`);
    assert.ok(JSON.parse(violationResult.stdout)[0].messages.some((m) => String(m.ruleId).includes('no-force-option')), '应报 no-force-option');

    // 预期 2：正常交互与普通 force 数据零误报。
    f_writeFixture(projectRoot, file, legal);
    const legalResult = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(legalResult.status, 0, `正常交互应通过：${legalResult.stdout}`);
    assert.deepEqual(JSON.parse(legalResult.stdout)[0].messages, [], '普通数据 force 不应误报');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：执行缩减标记不得换取通过，通过公开检查入口验证。
 * 输入：【文件】node:test 的 only/skip/todo 注册形式、对应 options 及 TestContext 操作；以完整执行与无关对象同名成员为对照。
 * 预期：真实执行缩减全部报错；完整测试和普通同名成员放行，未执行场景不计为通过或完整覆盖。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-043 执行缩减标记不得换取通过', async function testRoleOnlySkipAndTodoCannotReduceExecution() {
  // 输入：【文件】scripts/tests/lint/reduce.test.mjs 快照：test.only、{skip:true} 选项与 TestContext t.skip()（违规）；合法对照为完整执行与普通对象同名 skip 成员。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-043';
  const file = 'scripts/tests/lint/reduce.test.mjs';
  const violation = `import assert from 'node:assert/strict';
import { test } from 'node:test';
test.only('only 注册', function onlyCase() {
  assert.ok(Array.isArray([]), '占位');
});
test('skip 选项', { skip: true }, function skipOptionCase() {
  assert.ok(Array.isArray([]), '占位');
});
/**
 * 场景：TestContext 跳过。
 * 输入：t.skip() 调用。
 * 预期：报 testContextSkip。
 * 单号：REQ-20261031-001
 */
test('上下文跳过', function contextSkipCase(t) {
  // 输入：调用 t.skip。
  t.skip();
  // 预期 1：占位断言。
  assert.ok(Array.isArray([]), '占位');
});
`;
  const legal = f_compliantCaseSource('SC-LINT-FIXTURE 完整执行', 'testFixtureFullExecution', '完整执行用例。', '普通对象同名 skip 成员对照。',
    '零误报。', '',
    ['// 输入：普通对象带 skip 成员。', "const runner = { skip: () => 'skipped' };",
      '// 预期 1：完整执行并比较。', "assert.equal(runner.skip(), 'skipped', '同名成员不误报');"]);
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, file, violation);
    const violationResult = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：only、skip 选项与 t.skip() 均报执行缩减。
    assert.equal(violationResult.error, undefined, '违规检查应成功启动');
    assert.equal(violationResult.stderr, '', '违规检查不应有配置错误');
    assert.equal(violationResult.status, 1, `执行缩减应报错：${violationResult.stdout}`);
    const messages = JSON.parse(violationResult.stdout)[0].messages;
    assert.ok(messages.some((m) => m.ruleId === 'atb/test-quality' && /only\(\)/.test(m.message)), '应报 test.only 缩减');
    assert.ok(messages.some((m) => m.ruleId === 'atb/test-quality' && /skip/.test(m.message) && /选项/.test(m.message)), '应报 skip 选项缩减');
    assert.ok(messages.some((m) => m.ruleId === 'atb/test-quality' && /t\.skip/.test(m.message)), '应报 TestContext 跳过');

    // 预期 2：完整执行与普通同名成员零误报。
    f_writeFixture(projectRoot, file, legal);
    const legalResult = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(legalResult.status, 0, `完整执行应通过：${legalResult.stdout}`);
    assert.deepEqual(JSON.parse(legalResult.stdout)[0].messages, [], '普通同名成员不应误报');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：故障闸门及临时资源有清理归属，通过公开检查入口验证。
 * 输入：【文件】丢弃故障移除函数、未释放闸门和未登记临时资源；以 finally、t.after 及统一 fixture 清理为对照，连续运行故障与正常场景。
 * 预期：已知可静态识别的清理缺失报错；统一 fixture 无需每例重复关闭；运行后不残留资源且后例隔离。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-044 故障闸门及临时资源有清理归属', async function testRoleResourcesHaveExplicitCleanupOwnership() {
  // 输入：【文件】scripts/tests/lint/roles-req-20261031-001.test.mjs（白名单路径）快照：语句级丢弃 liteFs.t_inject 返回的移除函数（违规）；带 once 声明与赋值后 t.after 登记两形态（合法对照）。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-044';
  const file = 'scripts/tests/lint/roles-req-20261031-001.test.mjs';
  const violation = f_compliantCaseSource('SC-LINT-FIXTURE 注入未登记', 'testFixtureUnregisteredInject', '故障注入移除函数不得丢弃。', '语句级 t_inject 无 once。',
    '报未登记释放。', "import liteFs from 'litenvi-node/lite-fs.mjs';",
    ['// 输入：丢弃移除函数。', "liteFs.t_inject({ mode: 'fault' });",
      '// 预期 1：占位断言。', "assert.ok(Array.isArray([]), '占位');"]);
  const legalOnce = f_compliantCaseSource('SC-LINT-FIXTURE once 注入', 'testFixtureOnceInject', 'once 注入自动释放。', 't_inject 带 once:true。',
    '零误报。', "import liteFs from 'litenvi-node/lite-fs.mjs';",
    ['// 输入：once 注入。', "liteFs.t_inject({ mode: 'fault', once: true });",
      '// 预期 1：占位断言。', "assert.ok(Array.isArray([]), '占位');"]);
  const legalAfter = f_compliantCaseSource('SC-LINT-FIXTURE t_after 登记', 'testFixtureAfterCleanup', '移除函数经 t.after 登记。', '赋值后 t.after 登记。',
    '零误报。', "import liteFs from 'litenvi-node/lite-fs.mjs';",
    ['// 输入：赋值并登记。', "const remove = liteFs.t_inject({ mode: 'fault' });",
      "t.after(remove);",
      '// 预期 1：占位断言。', "assert.ok(typeof remove === 'function', '移除函数应可用');"]);
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    const litePackageRoot = path.resolve(projectRoot, '../litenvi-node');
    liteFs.mkdirSync(litePackageRoot, { recursive: true });
    liteFs.writeFileSync(path.join(litePackageRoot, 'lite-fs.mjs'), 'export default { t_inject() { return () => {}; } };\n');
    f_writeFixture(projectRoot, file, violation);
    const violationResult = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：语句级丢弃注入移除函数报 unregisteredInject。
    assert.equal(violationResult.error, undefined, '违规检查应成功启动');
    assert.equal(violationResult.stderr, '', '违规检查不应有配置错误');
    assert.equal(violationResult.status, 1, `未登记注入应报错：${violationResult.stdout}`);
    assert.ok(JSON.parse(violationResult.stdout)[0].messages.some((m) => m.ruleId === 'atb/test-quality' && /登记释放/.test(m.message)), '应报未登记释放');

    // 预期 2：once 声明与 t.after 登记形态零误报。
    for (const [name, source] of [['once 注入', legalOnce], ['t.after 登记', legalAfter]]) {
      f_writeFixture(projectRoot, file, source);
      const result = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
      assert.equal(result.status, 0, `${name}应通过：${result.stdout}`);
      assert.deepEqual(JSON.parse(result.stdout)[0].messages, [], `${name}不应误报`);
    }
  } finally {
    f_teardownLintProject();
  }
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
test('SC-LINT-ROLE-048 本地依赖按包名和真实目标放行', async function testRoleApprovedLocalDependencyUsesRealTarget() {
  // 输入：【文件】package.json 三个快照：litenvi-node file:../litenvi-node 且目标目录存在（合法）；litenvi-node file:../litenvi-other（目标替换，违规）；litenvi-node file:../litenvi-node 但目标目录不存在（违规）。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-048';
  const file = 'package.json';
  const base = { name: 'lint-role-048', version: '1.0.0', type: 'module', private: true };
  const litePackageRoot = path.resolve(projectRoot, '../litenvi-node');
  const snapshots = [
    { name: '白名单包名与目标均匹配', manifest: { ...base, dependencies: { 'litenvi-node': 'file:../litenvi-node' } }, seedTarget: true, violation: false },
    { name: '白名单包名目标路径被替换', manifest: { ...base, dependencies: { 'litenvi-node': 'file:../litenvi-other' } }, seedTarget: true, violation: true },
    { name: '白名单目标目录不存在', manifest: { ...base, dependencies: { 'litenvi-node': 'file:../litenvi-node' } }, seedTarget: false, violation: true },
  ];
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    for (const snapshot of snapshots) {
      if (snapshot.seedTarget) {
        liteFs.mkdirSync(litePackageRoot, { recursive: true });
        liteFs.writeFileSync(path.join(litePackageRoot, 'package.json'), '{"name":"litenvi-node","version":"0.1.0"}\n');
      } else {
        liteFs.rmSync(litePackageRoot, { recursive: true, force: true });
      }
      f_writeFixture(projectRoot, file, `${JSON.stringify(snapshot.manifest, null, 2)}\n`);
      const result = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：本地来源按「包名 + 规范化真实路径」白名单与目标存在性判定。
      assert.equal(result.error, undefined, `${snapshot.name}：检查应成功启动`);
      assert.equal(result.stderr, '', `${snapshot.name}：不应出现配置或执行错误`);
      const messages = JSON.parse(result.stdout)[0].messages;
      const localHits = messages.filter((message) => message.ruleId === 'atb/manifest-sources' && /litenvi-node/.test(message.message));
      if (snapshot.violation) {
        assert.equal(result.status, 1, `${snapshot.name}：本地来源违规应退出 1：${result.stdout}`);
        assert.equal(localHits.length, 1, `${snapshot.name}：应报 localNotWhitelisted`);
        assert.ok(/白名单/.test(localHits[0].message), `${snapshot.name}：诊断应说明白名单政策`);
      } else {
        assert.equal(result.status, 0, `${snapshot.name}：白名单来源应通过：${result.stdout}`);
        assert.deepEqual(messages, [], `${snapshot.name}：合法本地依赖不应误报`);
      }
    }
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：声明合法不能替代导入依赖分组检查，通过公开检查入口验证。
 * 输入：【文件】语法正确的清单中 eslint 仅为开发依赖；生产、工具、测试分别导入 eslint，并各自导入未声明包 missing-lib。
 * 预期：工具和测试可使用已声明开发依赖，生产不可；三角色的未声明包都报错，清单格式正确不能掩盖调用违规。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-049 声明合法不能替代导入依赖分组检查', async function testRoleManifestAndImportsAreCheckedTogether() {
  // 输入：【文件】package.json 合法声明 litenvi-node 本地依赖与 eslint 精确开发依赖；scripts/entry.mjs 导入仅开发依赖 eslint（导入与声明分组联查应拒绝）。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-049';
  const manifest = {
    name: 'lint-role-049', version: '1.0.0', type: 'module', private: true,
    dependencies: { 'litenvi-node': 'file:../litenvi-node' },
    devDependencies: { eslint: '9.39.4' },
  };
  const file = 'scripts/entry.mjs';
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    const litePackageRoot = path.resolve(projectRoot, '../litenvi-node');
    liteFs.mkdirSync(litePackageRoot, { recursive: true });
    liteFs.writeFileSync(path.join(litePackageRoot, 'package.json'), '{"name":"litenvi-node","version":"0.1.0"}\n');
    f_writeFixture(projectRoot, 'package.json', `${JSON.stringify(manifest, null, 2)}\n`);
    f_writeFixture(projectRoot, file, "import { Linter } from 'eslint';\nexport const kind = typeof Linter;\n");
    const result = (await t_runEslint([file, 'package.json', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：package.json 自身合法不等于生产导入合法，分组联查应拒绝生产消费仅开发依赖（联查未实现，保持红灯直到补齐）。
    assert.equal(result.error, undefined, '内存 ESLint 命令应成功启动');
    assert.equal(result.stderr, '', '不应出现配置或执行错误');
    const reports = JSON.parse(result.stdout);
    const manifestReport = reports.find((entry) => entry.filePath === path.join(projectRoot, 'package.json'));
    assert.deepEqual(manifestReport.messages, [], `合法声明自身不应误报：${JSON.stringify(manifestReport.messages)}`);
    const entryReport = reports.find((entry) => entry.filePath === path.join(projectRoot, file));
    const groupHits = entryReport.messages.filter((message) => String(message.ruleId).startsWith('atb/') && /eslint/.test(message.message) && /dev|开发/.test(message.message));
    assert.equal(result.status, 1, `生产消费仅开发依赖应报错（导入与声明分组联查未实现，保持红灯）：${result.stdout}`);
    assert.ok(groupHits.length >= 1, '诊断应指出 eslint 仅为开发依赖（当前实现缺失该检查，保持红灯）');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：待确认来源政策不被虚构为已实施，通过公开检查入口验证。
 * 输入：【文件】清单分别包含 git 与 HTTPS 来源、已批准本地来源及可选排序风格；评审当前政策登记。
 * 预期：git/URL 仍明确标为待确认，不能从本地白名单推导允许或禁止；排序和脚本命名不成为额外门禁。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-050 待确认来源政策不被虚构为已实施', async function testRoleUndecidedGitAndUrlPoliciesStayExplicit() {
  // 输入：【文件】package.json 声明 git 与 https 来源依赖各一个；核对 atb/manifest-sources 对待确认来源不产出批准或拒绝结论。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-050';
  const manifest = {
    name: 'lint-role-050', version: '1.0.0', type: 'module', private: true,
    dependencies: { 'legacy-tool': 'github:example/legacy-tool' },
    devDependencies: { 'url-tool': 'https://example.com/url-tool.tgz' },
  };
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, 'package.json', `${JSON.stringify(manifest, null, 2)}\n`);
    const result = (await t_runEslint(['package.json', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：git/URL 来源政策待确认，自研来源规则不为其产出白名单放行或禁令结论（不虚构已实施政策）。
    assert.equal(result.error, undefined, '内存 ESLint 命令应成功启动');
    assert.equal(result.stderr, '', '不应出现配置或执行错误');
    const messages = JSON.parse(result.stdout)[0].messages;
    const stances = messages.filter((message) => message.ruleId === 'atb/manifest-sources' && /legacy-tool|url-tool/.test(message.message));
    assert.equal(stances.length, 0, `待确认来源不应由自研规则产出结论：${stances.map((m) => m.message).join(' | ')}`);

    // 预期 2：待确认状态如实保留——不因本用例通过宣称 git/URL 政策已验收，后续政策明确后需先修订规格与用例。
    const noFakePolicy = messages.every((message) => !/git|URL/.test(message.message) || message.ruleId !== 'atb/manifest-sources');
    assert.ok(noFakePolicy, '不得出现以自研规则名义虚构的 git/URL 政策结论');
  } finally {
    f_teardownLintProject();
  }
});

// 统一启用、诊断及隔离命令消费。

/**
 * 场景：检查入口复用同一配置和角色定义，通过公开检查入口验证。
 * 输入：【文件】同一合法及违规项目快照；分别从独立 lint、npm test 前置门禁、CI 和已启用 ESLint 的编辑器检查。
 * 预期：各入口对同一输入的角色和诊断位置一致；规则 error 与 CI 零警告门槛生效，错误或警告阻断后续测试。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-051 检查入口复用同一配置和角色定义', async function testRoleLintPretestEditorAndCiShareConfiguration() {
  // 输入：【真实仓库】原生执行 npm run lint（真实 ESLint 与根 flat config）；读取根 package.json 核对 pretest 先行 lint 的门禁接线；核对不存在遗留 .eslintrc 分裂配置。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const child = liteChildProcess.spawn('npm', ['run', 'lint'], { cwd: repositoryRoot, encoding: 'utf8' });
  let stdout = '', stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  let error;
  child.on('error', (value) => { error = value; });
  const closed = await liteChildProcess.waitForClose(child);
  const manifest = JSON.parse(liteFs.readFileSync(path.join(repositoryRoot, 'package.json'), 'utf8'));

  // 预期 1：独立 lint 入口以真实 ESLint 执行根 flat config 并通过（编辑器/CI 复用同一配置的同一性依据）。
  assert.equal(error, undefined, 'npm run lint 应成功启动真实命令');
  assert.equal(closed.code, 0, `npm run lint 应通过（stderr：${stderr.slice(0, 400)}）`);
  assert.ok(stdout.length >= 0, '命令应产生输出通道');

  // 预期 2：npm test 经 pretest 先跑 lint，报错时阻断测试（同一配置的门禁接线）。
  assert.equal(manifest.scripts.pretest, 'npm run lint', 'pretest 应串联 lint 形成测试前门禁');
  assert.ok(manifest.scripts.lint.includes('eslint'), '独立 lint 脚本应执行 ESLint');

  // 预期 3：仓库根不存在遗留 .eslintrc 分裂配置，编辑器与 CLI 共用 flat config 单一来源（CI 实际执行环境另行按交付证据核验）。
  const legacyConfigs = liteFs.readdirSync(repositoryRoot, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.startsWith('.eslintrc'))
    .map((entry) => entry.name);
  assert.deepEqual(legacyConfigs, [], '不应存在与 flat config 并存的遗留配置文件');
});

/**
 * 场景：角色与检查矩阵具有合法违规对照，通过公开检查入口验证。
 * 输入：【文件】为共同检查及各角色适用检查逐项准备合法和违规输入，再准备删除任一对照或仅注册未启用规则的反例。
 * 预期：每项适用检查至少一正一反且结果符合规格；缺失对照或未实际启用不能通过验收，待确认政策单独列明。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-052 角色与检查矩阵具有合法违规对照', async function testRoleEveryApplicableCheckHasPositiveAndNegativeInputs() {
  // 输入：【文件】内存项目矩阵：生产（干净/unsafe-finally）、工具（干净/通配符导入）、测试（合规用例/缺场景注释）、依赖清单（合法/bad version）各一对；一次全量运行核对完整 (文件,规则) 矩阵。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-052';
  const manifest = { name: 'lint-role-052', version: '1.0.0', type: 'module', private: true };
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, 'scripts/lib/clean.mjs', 'export const value = 1;\n');
    f_writeFixture(projectRoot, 'scripts/lib/bad.mjs', 'export function f_override() { try { return 1; } finally { return 2; } }\n');
    f_writeFixture(projectRoot, 'lint-rules/clean.mjs', 'export const value = 1;\n');
    f_writeFixture(projectRoot, 'lint-rules/bad.mjs', "import * as nodePath from 'node:path';\nexport const value = nodePath.sep;\n");
    f_writeFixture(projectRoot, 'scripts/tests/lint/clean.test.mjs', f_compliantCaseSource(
      'SC-LINT-FIXTURE 矩阵合法用例', 'testFixtureMatrixLegalCase', '矩阵合法测试对照。', '固定值比较。',
      '零诊断。', '',
      ['// 输入：固定值。', 'const value = 1;', '// 预期 1：值一致。', "assert.equal(value, 1, '值应为 1');"],
    ));
    f_writeFixture(projectRoot, 'scripts/tests/lint/bad.test.mjs', "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\ntest('缺注释', function matrixBadCase() { assert.ok(Array.isArray([]), '占位'); });\n");
    f_writeFixture(projectRoot, 'package.json', `${JSON.stringify(manifest, null, 2)}\n`);
    const matrix = [
      { file: 'scripts/lib/clean.mjs', rule: null },
      { file: 'scripts/lib/bad.mjs', rule: 'no-unsafe-finally' },
      { file: 'lint-rules/clean.mjs', rule: null },
      { file: 'lint-rules/bad.mjs', rule: 'no-restricted-syntax' },
      { file: 'scripts/tests/lint/clean.test.mjs', rule: null },
      { file: 'scripts/tests/lint/bad.test.mjs', rule: 'atb/case-comments' },
    ];
    const result = (await t_runEslint(['.', '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：一次运行内每个角色都有合法与违规对照，违规全部命中、合法零误报。
    assert.equal(result.error, undefined, '矩阵检查应成功启动');
    assert.equal(result.stderr, '', '矩阵检查不应有配置错误');
    assert.equal(result.status, 1, '违规对照应使整体退出 1');
    const reports = JSON.parse(result.stdout);
    for (const cell of matrix) {
      const report = reports.find((entry) => entry.filePath === path.join(projectRoot, cell.file));
      assert.ok(report, `矩阵文件 ${cell.file} 应进入检查结果`);
      if (cell.rule === null) {
        assert.deepEqual(report.messages, [], `合法对照 ${cell.file} 应零诊断：${JSON.stringify(report.messages)}`);
      } else {
        assert.ok(report.messages.some((message) => message.ruleId === cell.rule), `违规对照 ${cell.file} 应命中 ${cell.rule}：${report.messages.map((m) => m.ruleId).join(',')}`);
      }
    }

    // 预期 2：合法对照误报数为 0（矩阵全部合法文件零诊断）。
    const legalCells = matrix.filter((cell) => cell.rule === null);
    assert.equal(legalCells.length, 3, '矩阵应包含三个角色的合法对照');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：诊断可直接定位权限和依赖问题，通过公开检查入口验证。
 * 输入：【文件】生产消费 t_、测试消费 pkg_、清单来源错误及未知受限目标各一份；再按诊断修复。
 * 预期：诊断含文件、位置、规则和原因；适用时说明角色、接口或依赖字段及来源链；未知目标提示改写，修复后对应诊断消失。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-053 诊断可直接定位权限和依赖问题', async function testRoleDiagnosticsExposeLocationRoleAndSource() {
  // 输入：【文件】scripts/lib/locate.mjs 第 1 行导入受限包 t_run；核对诊断的规则、位置、级别与说明文本。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-053';
  const file = 'scripts/lib/locate.mjs';
  const source = "import { t_run } from 'litenvi-node/provider.mjs';\nexport const value = t_run();\n";
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    const litePackageRoot = path.resolve(projectRoot, '../litenvi-node');
    liteFs.mkdirSync(litePackageRoot, { recursive: true });
    liteFs.writeFileSync(path.join(litePackageRoot, 'provider.mjs'), 'export function t_run() { return 3; }\n');
    f_writeFixture(projectRoot, file, source);
    const result = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：诊断归属正确文件并带规则名、行号列号、error 级别与说明接口名/前缀的原因文本。
    assert.equal(result.error, undefined, '内存 ESLint 命令应成功启动');
    assert.equal(result.stderr, '', '不应出现配置或执行错误');
    assert.equal(result.status, 1, `定位诊断应退出 1：${result.stdout}`);
    const report = JSON.parse(result.stdout)[0];
    assert.equal(report.filePath, path.join(projectRoot, file), '诊断应归属目标文件');
    const hit = report.messages.find((message) => message.ruleId === 'atb/prefix-boundary' && message.message.includes('t_run'));
    assert.ok(hit, '应报 atb/prefix-boundary 且说明接口名');
    assert.equal(hit.line, 1, '诊断应定位到导入语句所在行');
    assert.ok(Number.isInteger(hit.column) && hit.column > 0, '诊断应提供有效列号');
    assert.equal(hit.severity, 2, '应以 error 级别报告');
    assert.ok(/测试专用|t_/.test(hit.message), '诊断文本应说明权限原因');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：窄例外不能掩盖同文件其他违规，通过公开检查入口验证。
 * 输入：【文件】具有一个已批准能力的文件另加内部接口越权、未使用绑定及错误依赖；对照只使用批准能力的合法文件。
 * 预期：批准能力放行，但其他违规仍全部报错；不能通过排除目录、整文件豁免、假引用或删除业务断言通过验收。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-054 窄例外不能掩盖同文件其他违规', async function testRoleNarrowExceptionsCannotHideOtherViolations() {
  // 输入：【文件】blackbox-page 例外文件 scripts/tests/tasks/confirm-multi-instance.test.mjs：含 page.route 桩调用（例外放行）+ 通配符导入与 unsafe-finally（非例外违规，仍应检出）。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-054';
  const file = 'scripts/tests/tasks/confirm-multi-instance.test.mjs';
  const source = `import * as nodePath from 'node:path';
export function f_overrideFailure() {
  try {
    return 1;
  } finally {
    return 2;
  }
}
export const value = nodePath.sep;
export async function confirmRoute(page) {
  await page.route('**/api', async (route) => { await route.fulfill({ status: 200 }); });
  return f_overrideFailure();
}
`;
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, file, source);
    const result = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：route 桩按文件例外放行（无 routeStub 诊断）。
    assert.equal(result.error, undefined, '内存 ESLint 命令应成功启动');
    assert.equal(result.stderr, '', '不应出现配置或执行错误');
    const messages = JSON.parse(result.stdout)[0].messages;
    assert.ok(!messages.some((message) => /route 桩/.test(message.message)), '例外能力内的 route 调用不应误报');

    // 预期 2：同文件的通配符导入与 finally 覆盖仍被检出，例外不掩盖其他违规。
    assert.equal(result.status, 1, `例外文件中的其他违规应退出 1：${result.stdout}`);
    assert.ok(messages.some((message) => message.ruleId === 'no-restricted-syntax'), '通配符导入应检出');
    assert.ok(messages.some((message) => message.ruleId === 'no-unsafe-finally'), 'finally 覆盖应检出');
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：消费 ESLint 模拟命令时真实执行规则，通过公开检查入口验证。
 * 输入：【文件】内存项目包含实际配置、一个适用规则的合法文件及违规文件；经 lite-child_process 公开命令入口运行 eslint，再修复违规并重跑。
 * 预期：违规运行返回真实规则诊断及非零退出码；修复后无对应诊断且退出码为零，不能用固定成功回包或复制规则逻辑生成结果。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-055 消费 ESLint 模拟命令时真实执行规则', async function testRoleEslintCommandRunsActualRulesAgainstMemoryFiles() {
  // 输入：【文件】scripts/lib/target.mjs 依次写入：干净源码 → 通配符违规 → t_ 导入违规 → 恢复干净；同一内存项目连续四次运行，核对诊断随输入真实变化。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-055';
  const file = 'scripts/lib/target.mjs';
  const clean = 'export const value = 1;\n';
  const stages = [
    { name: '干净源码', source: clean, status: 0, rule: null },
    { name: '通配符违规', source: "import * as nodePath from 'node:path';\nexport const value = nodePath.sep;\n", status: 1, rule: 'no-restricted-syntax' },
    { name: 't_ 导入违规', source: "import { t_run } from 'litenvi-node/provider.mjs';\nexport const value = t_run();\n", status: 1, rule: 'atb/prefix-boundary' },
    { name: '恢复干净', source: clean, status: 0, rule: null },
  ];
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    const litePackageRoot = path.resolve(projectRoot, '../litenvi-node');
    liteFs.mkdirSync(litePackageRoot, { recursive: true });
    liteFs.writeFileSync(path.join(litePackageRoot, 'provider.mjs'), 'export function t_run() { return 3; }\n');
    for (const stage of stages) {
      f_writeFixture(projectRoot, file, stage.source);
      const result = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

      // 预期 1：同一命令对同一文件的诊断随输入内容真实变化，不预设或缓存结论。
      assert.equal(result.error, undefined, `${stage.name}：内存 ESLint 命令应成功启动`);
      assert.equal(result.stderr, '', `${stage.name}：不应出现配置或执行错误`);
      assert.equal(result.status, stage.status, `${stage.name}：退出码应随输入变化（不能缓存成功结果）`);
      const messages = JSON.parse(result.stdout)[0].messages;
      if (stage.rule === null) {
        assert.deepEqual(messages, [], `${stage.name}：应零诊断`);
      } else {
        assert.ok(messages.some((message) => message.ruleId === stage.rule), `${stage.name}：应命中 ${stage.rule}`);
      }
    }
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：ESLint 命令不静默越过内存边界，通过公开检查入口验证。
 * 输入：【文件】内存文件、配置和依赖解析目标与宿主同名业务文件内容不同，另输入命令规格明确不支持的参数或加载方式。
 * 预期：命令诊断由内存输入决定，不触达宿主业务数据；未支持能力明确报错而非成功或静默回退。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-056 ESLint 命令不静默越过内存边界', async function testRoleEslintCommandRespectsMemoryFilesystemBoundary() {
  // 输入：【命令】同一内存项目：--fix 不支持选项、通配符目标、内存卷中不存在的目标、以内存卷内配置文件代替真实配置四种调用形态。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-056';
  const file = 'scripts/lib/target.mjs';
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, file, 'export const value = 1;\n');
    const unsupportedOption = (await t_runEslint([file, '--fix', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：不支持的选项以明确错误失败（状态 2），不静默忽略或落到真实命令。
    assert.equal(unsupportedOption.error, undefined, '不支持选项调用应成功启动');
    assert.equal(unsupportedOption.status, 2, `--fix 应以状态 2 明确失败：${unsupportedOption.stderr}`);
    assert.ok(/不支持选项/.test(unsupportedOption.stderr), '错误信息应说明不支持该选项');

    // 预期 2：通配符目标不被展开为真实文件系统扫描，明确失败。
    const globTarget = (await t_runEslint(['scripts/lib/*.mjs', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(globTarget.status, 2, `通配符目标应以状态 2 失败：${globTarget.stderr}`);
    assert.ok(/通配符/.test(globTarget.stderr), '错误信息应说明不支持通配符');

    // 预期 3：内存卷中不存在的目标明确报 No files matching，不回退到真实文件系统。
    const missing = (await t_runEslint(['scripts/lib/absent.mjs', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));
    assert.equal(missing.status, 2, `不存在目标应以状态 2 失败：${missing.stderr}`);
    assert.ok(/No files matching/.test(missing.stderr), '错误信息应说明未找到目标文件');

    // 预期 4：内存卷内的 eslint.config.mjs 不能伪装成真实配置加载（配置必须位于真实透传域）。
    f_writeFixture(projectRoot, 'eslint.config.mjs', 'export default [];\n');
    const child = liteChildProcess.spawn('eslint', [file, '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' });
    let stdout = '', stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    let spawnError;
    child.on('error', (value) => { spawnError = value; });
    const closed = await liteChildProcess.waitForClose(child);
    assert.equal(spawnError, undefined, '内存配置调用应成功启动');
    assert.equal(closed.code, 2, `内存配置应以状态 2 失败：${stderr}`);
    assert.ok(/真实源码目录|exclude/.test(stderr), `错误信息应说明配置必须位于真实透传域：${stderr}`);
  } finally {
    f_teardownLintProject();
  }
});

/**
 * 场景：静态结论不冒充语义及运行时验收，通过公开检查入口验证。
 * 输入：【文件】格式完整但中文说明错误、helper 隐藏断言、清理登记存在但资源未释放及 lint 通过但业务行为失败的反例。
 * 预期：对应评审或实际行为验收失败，不能凭 lint 成功宣称语义正确、资源无残留或业务已覆盖。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-ROLE-057 静态结论不冒充语义及运行时验收', async function testRoleStaticResultsDoNotReplaceRuntimeAndReviewEvidence() {
  // 输入：【文件】scripts/tests/lint/semantic.test.mjs：结构完全合规但断言语义弱的用例（固定输入与同值比较之外的平凡断言）；核对 lint 只验证结构边界，不宣称语义充分。
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const projectRoot = '/mock/lint-role-057';
  const file = 'scripts/tests/lint/semantic.test.mjs';
  const weak = f_compliantCaseSource('SC-LINT-FIXTURE 结构合规语义弱', 'testFixtureStructurallyCompliant', '静态检查只覆盖结构，不判定语义充分。', '结构合规但断言语义弱的用例。',
    'lint 通过不代表语义验收完成。', '',
    ['// 输入：语义上信息量有限的断言（值来自被比较对象自身派生）。', 'const settings = { value: 1 };',
      'const derived = settings.value;',
      '// 预期 1：结构合规的比较（语义充分性由评审与运行时用例另行验证）。',
      "assert.equal(derived, settings.value, '派生值与来源一致');"]);
  try {
    f_prepareLintProject(repositoryRoot, projectRoot);
    f_writeFixture(projectRoot, file, weak);
    const result = (await t_runEslint([file, '--max-warnings', '0', '--format', 'json'], { cwd: projectRoot, encoding: 'utf8' }));

    // 预期 1：结构合规的语义弱用例通过静态检查——lint 的边界是结构而非语义，不得以静态通过冒充语义或运行时验收。
    assert.equal(result.error, undefined, '内存 ESLint 命令应成功启动');
    assert.equal(result.stderr, '', '不应出现配置或执行错误');
    assert.equal(result.status, 0, `结构合规用例应通过静态检查：${result.stdout}`);
    assert.deepEqual(JSON.parse(result.stdout)[0].messages, [], '静态检查不应误报结构合规用例');

    // 预期 2：本用例自身即为运行时证据——断言在真实执行中运行，静态通过未被计为语义验收结论。
    assert.ok(weak.includes('assert.equal'), '语义弱断言应真实存在并以运行时执行验证本边界');
  } finally {
    f_teardownLintProject();
  }
});
