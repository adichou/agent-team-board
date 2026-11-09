// REQ-20261031-001：真实内置及第三方规则的项目配置集成，不提供第三方结果代理。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { t_install } from 'litenvi-node/lite-cmd-eslint.mjs';
import { t_seedNativeConfig, t_runEslint, t_cleanupNativeConfigs } from './native-eslint-fixture.mjs';

// 私有：只复用内存世界装配和完整配置装载，不包装断言或生成预期诊断。自研规则不复制卷内
// 副本——配置的 lint-rules import 改写为排除目录真实路径，加载器经 passthrough 读取真实
// 规则源码执行并以 sourceURL 按源码文件归属进 V8 覆盖率（NODE_V8_COVERAGE 归集面）。
function f_seed(projectRoot) {
  const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
  liteChildProcess.t_unmock();
  liteFs.t_unmock();
  liteFs.t_mock({ exclude: [repositoryRoot] });
  liteChildProcess.t_mock();
  t_install();
  t_seedNativeConfig(repositoryRoot, projectRoot);
}

// 私有：只复用写入输入与运行公开命令，返回实际命令结果，不接收预期值。
async function f_run(projectRoot, relativeFile, source) {
  const file = path.join(projectRoot, relativeFile);
  liteFs.mkdirSync(path.dirname(file), { recursive: true });
  liteFs.writeFileSync(file, source);
  return (await t_runEslint([relativeFile, '--max-warnings', '0', '--format', 'json'], {
    cwd: projectRoot, encoding: 'utf8',
  }));
}

/**
 * 场景：通过真实项目配置单独验证 no-restricted-imports 按原导出名检查内部导入。
 * 输入：【文件】测试、生产及工具目录中的消费文件直接或改名导入 _commandContext、publicContext，另有同名局部变量。
 * 预期：各类文件的内部原名和改名导入均由 no-restricted-imports 报 error；公开导入和无关变量零诊断。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-IMPORT-001 生产、测试及工具代码均禁止内部原名与改名导入', async function testRestrictedImportsRejectOriginalNamesAndAliases() {
  // 输入：完整配置、规则及源码均经公开内存命令加载，不替换真实规则返回。
  const projectRoot = '/mock/lint-imports';
  const consumers = ['scripts/tests/lint/consumer.mjs', 'scripts/lib/consumer.mjs', 'scripts/lib/consumer.js', 'lint-rules/consumer.mjs'];
  const inputs = [
    { source: "import { _commandContext } from './fixture.mjs';\nconsole.log(_commandContext);", invalid: true },
    { source: "import { _commandContext as context } from './fixture.mjs';\nconsole.log(context);", invalid: true },
    { source: "import { publicContext } from './fixture.mjs';\nconsole.log(publicContext);", invalid: false },
    { source: "import { publicContext as context } from './fixture.mjs';\nconsole.log(context);", invalid: false },
    { source: "const _commandContext = 'local';\nconsole.log(_commandContext);", invalid: false },
  ];
  try {
    f_seed(projectRoot);
    for (const relative of consumers) {
      liteFs.mkdirSync(path.dirname(path.join(projectRoot, relative)), { recursive: true });
      liteFs.writeFileSync(path.join(projectRoot, path.dirname(relative), 'fixture.mjs'),
        'export const _commandContext = {};\nexport const publicContext = {};');
      for (const input of inputs) {
        const result = (await f_run(projectRoot, relative, input.source));
        // 预期 1：检查真实目标并明确失败来源，不能由其他规则或 fatal 代替导入限制。
        assert.equal(result.status, input.invalid ? 1 : 0, `导入检查退出码应符合 ${relative} 的输入：${input.source}；${result.stderr}`);
        assert.equal(result.stderr, '', '导入检查不应出现配置加载错误');
        const reports = JSON.parse(result.stdout);
        assert.equal(reports.length, 1, '导入检查应只返回指定消费文件');
        assert.equal(reports[0].filePath, path.join(projectRoot, relative), '导入诊断应定位到消费文件');
        assert.ok(reports[0].messages.every(message => !message.fatal), '导入检查不能以解析 fatal 冒充成功检出');
        const messages = reports[0].messages.filter(message => message.ruleId === 'no-restricted-imports');
        assert.equal(messages.length, input.invalid ? 1 : 0, `${relative} 的内部导入应由 no-restricted-imports 按原导出名检查`);
        for (const message of messages) {
          assert.equal(message.severity, 2, '内部导入规则应按 error 启用');
          assert.equal(message.line, 1, '内部导入诊断应定位到导入行');
          assert.ok(message.column > 0, '内部导入诊断应包含有效列号');
          assert.match(message.message, /_commandContext/, '诊断应指出原始内部导出名');
        }
        // 预期 2：公开接口和同名局部变量不被任意规则误报。
        if (!input.invalid) assert.deepEqual(reports[0].messages, [], '公开导入与无关局部变量应零诊断');
      }
    }
  } finally {
    t_cleanupNativeConfigs();
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  }
});

/**
 * 场景：直接加载真实 Playwright 插件，验证本项目三条规则接线。
 * 输入：【文件】helper 含固定睡眠、漏等待操作或断言、force 点击，以及合法 await/return/Promise.all 和普通 force 数据。
 * 预期：四个违规输入由指定 playwright 规则报 error；四个合法输入零诊断，不启动真实浏览器或睡眠。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-PLUGIN-001 Playwright 真实规则直接参与项目检查', async function testPlaywrightPluginUsesRealProjectConfiguration() {
  // 输入：代码仅为检查载荷；第三方规则在真实引擎中执行，不通过代理预置结果。
  const projectRoot = '/mock/lint-playwright';
  const relative = 'scripts/tests/lint/helper.mjs';
  const inputs = [
    { source: 'export async function checkPage(fixture) { await fixture.page.waitForTimeout(10); }', rule: 'playwright/no-wait-for-timeout' },
    { source: "export async function checkPage(page) { page.click('button'); }", rule: 'playwright/missing-playwright-await' },
    { source: "import { expect } from '@playwright/test';\nexport function checkPage(page) { expect(page.locator('button')).toBeVisible(); }", rule: 'playwright/missing-playwright-await' },
    { source: "export async function checkPage(page) { await page.locator('button').click({ force: true }); }", rule: 'playwright/no-force-option' },
    { source: "export async function checkPage(page) { await page.click('button'); await page.waitForSelector('button'); }", rule: null },
    { source: "export function checkPage(page) { return page.click('button'); }", rule: null },
    { source: "export async function checkPage(page) { await Promise.all([page.click('button'), page.waitForResponse('**/api')]); }", rule: null },
    { source: 'export const settings = { force: true };', rule: null },
  ];
  try {
    f_seed(projectRoot);
    for (const input of inputs) {
      const result = (await f_run(projectRoot, relative, input.source));
      // 预期 1：真实插件决定退出码和目标诊断，不能用加载错误冒充规则生效。
      assert.equal(result.status, input.rule ? 1 : 0, `Playwright 配置应实际检查输入：${input.source}；${result.stderr}`);
      assert.equal(result.stderr, '', 'Playwright 插件不应有加载或执行错误');
      const reports = JSON.parse(result.stdout);
      assert.equal(reports.length, 1, 'Playwright 检查应实际报告指定 helper');
      const report = reports[0];
      assert.equal(report.filePath, path.join(projectRoot, relative), 'Playwright 诊断应归属目标 helper');
      assert.ok(report.messages.every(message => !message.fatal), 'Playwright 规则不能以 fatal 冒充检出');
      // 预期 2：指定第三方规则明确报 error；合法等待和普通数据零误报。
      if (input.rule) {
        const messages = report.messages.filter(message => message.ruleId === input.rule);
        assert.equal(messages.length, 1, `输入应由 ${input.rule} 给出一条诊断`);
        assert.equal(messages[0].severity, 2, 'Playwright 规则应以 error 启用');
        assert.ok(messages[0].line > 0 && messages[0].column > 0, 'Playwright 诊断应包含有效位置');
      } else assert.deepEqual(report.messages, [], '合法等待及普通 force 数据应零诊断');
    }
  } finally {
    t_cleanupNativeConfigs();
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  }
});

/**
 * 场景：真实 package-json 插件按项目 JSON 分区检查已启用字段。
 * 输入：【文件】所有字段合法的私有清单；分别令 name/version/type/scripts/四组依赖/exports/files 格式错误，另有 JSON 语法错误。
 * 预期：合法清单零诊断，字段错误来自各自规则；JSON 语法错误单独报 fatal，恢复后再次通过。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-PLUGIN-002 清单字段规则通过真实项目配置接线', async function testManifestFieldsUseRealProjectConfiguration() {
  // 输入：每个已启用字段规则取一个反例，不复刻第三方全部 schema 测试。
  const projectRoot = '/mock/lint-manifest-fields';
  const baseline = {
    name: 'lint-manifest-fixture', version: '1.0.0', type: 'module', private: true,
    scripts: { test: 'node --test' }, dependencies: { runtime: '1.2.3' },
    devDependencies: { development: '1.2.3' }, optionalDependencies: { optional: '1.2.3' },
    peerDependencies: { peer: '1.2.3' }, exports: { '.': './index.mjs' }, files: ['index.mjs'],
  };
  const inputs = [
    { field: 'name', value: 42 }, { field: 'version', value: 'not-semver' },
    { field: 'type', value: 'invalid' }, { field: 'scripts', value: 42 },
    ...['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'].map(field => ({ field, value: { broken: 42 } })),
    { field: 'exports', value: 42 }, { field: 'files', value: 42 },
  ];
  try {
    f_seed(projectRoot);
    liteFs.writeFileSync(path.join(projectRoot, 'index.mjs'), 'export const value = 1;');
    const clean = (await f_run(projectRoot, 'package.json', JSON.stringify(baseline)));
    // 预期 1：所有合法字段经过 JSON 分区，不被套用 JS 测试规范。
    assert.equal(clean.status, 0, `合法清单应通过：${clean.stderr}`);
    assert.equal(clean.stderr, '', '合法清单不应有配置加载错误');
    const cleanReports = JSON.parse(clean.stdout);
    assert.equal(cleanReports.length, 1, '合法清单应实际进入检查');
    assert.equal(cleanReports[0].filePath, path.join(projectRoot, 'package.json'), '清单报告应定位到内存文件');
    assert.deepEqual(cleanReports[0].messages, [], '全部合法字段应零诊断');
    for (const input of inputs) {
      const result = (await f_run(projectRoot, 'package.json', JSON.stringify({ ...baseline, [input.field]: input.value })));
      // 预期 2：逐字段验证对应真实规则已启用，不以其他错误或 fatal 代替。
      assert.equal(result.status, 1, `${input.field} 格式错误应失败：${result.stderr}`);
      assert.equal(result.stderr, '', `${input.field} 不应导致插件加载失败`);
      const reports = JSON.parse(result.stdout);
      assert.equal(reports.length, 1, `${input.field} 检查应返回目标清单`);
      assert.ok(reports[0].messages.every(message => !message.fatal), `${input.field} 不能以解析错误代替字段规则`);
      const messages = reports[0].messages.filter(message => message.ruleId === `package-json/valid-${input.field}`);
      assert.ok(messages.length > 0, `${input.field} 应由对应字段规则报告`);
      for (const message of messages) {
        assert.equal(message.severity, 2, `${input.field} 规则应按 error 启用`);
        assert.ok(message.line > 0 && message.column > 0, `${input.field} 诊断应提供有效位置`);
      }
    }
    const malformed = (await f_run(projectRoot, 'package.json', '{'));
    // 预期 3：单独识别 JSON 语法错误，修复后报告回到基线。
    assert.equal(malformed.status, 1, '非法 JSON 应退出失败');
    assert.equal(malformed.stderr, '', 'JSON 语法错误应输出文件诊断');
    assert.ok(JSON.parse(malformed.stdout)[0].messages.some(message => message.fatal && message.ruleId === null), '语法错误应与字段规则诊断区分');
    const recovered = (await f_run(projectRoot, 'package.json', JSON.stringify(baseline)));
    assert.equal(recovered.status, 0, `合法清单恢复后应通过：${recovered.stderr}`);
    assert.deepEqual(JSON.parse(recovered.stdout), cleanReports, '恢复后报告应与基线一致');
  } finally {
    t_cleanupNativeConfigs();
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  }
});

/**
 * 场景：真实版本范围规则和自研标签规则共同执行四类直接依赖政策。
 * 输入：【文件】四组依赖各含 1.2.3、^1.2.3、~1.2.3、*、latest、team-preview 的独立清单。
 * 预期：精确版本通过；范围由 package-json 规则拒绝，标签由 atb/manifest-sources 拒绝。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-PLUGIN-003 四类依赖的版本与标签政策真实执行', async function testManifestVersionsAndTagsUseActualRules() {
  // 输入：检查项目已配置政策，不扩展为 semver 算法穷举。
  const projectRoot = '/mock/lint-manifest-versions';
  const inputs = [
    { version: '1.2.3', rule: null },
    ...['^1.2.3', '~1.2.3', '*'].map(version => ({ version, rule: 'package-json/restrict-dependency-ranges' })),
    ...['latest', 'team-preview'].map(version => ({ version, rule: 'atb/manifest-sources' })),
  ];
  try {
    f_seed(projectRoot);
    for (const group of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
      for (const input of inputs) {
        const result = (await f_run(projectRoot, 'package.json', JSON.stringify({ name: 'lint-version-fixture', version: '1.0.0', private: true, [group]: { fixture: input.version } })));
        // 预期 1：四组使用同一政策，诊断来自各自真实规则，不由代理预设。
        assert.equal(result.status, input.rule ? 1 : 0, `${group}/${input.version} 应遵守项目政策：${result.stderr}`);
        assert.equal(result.stderr, '', `${group}/${input.version} 不应有配置加载错误`);
        const reports = JSON.parse(result.stdout);
        assert.equal(reports.length, 1, `${group}/${input.version} 应实际检查清单`);
        assert.equal(reports[0].filePath, path.join(projectRoot, 'package.json'), '版本诊断应归属清单');
        assert.ok(reports[0].messages.every(message => !message.fatal), '版本政策不能以 fatal 冒充检出');
        if (input.rule) {
          const messages = reports[0].messages.filter(message => message.ruleId === input.rule);
          assert.ok(messages.length > 0, `${group}/${input.version} 应由 ${input.rule} 报告`);
          for (const message of messages) assert.equal(message.severity, 2, '范围或标签禁令应按 error 启用');
        } else assert.deepEqual(reports[0].messages, [], `${group} 精确版本应零诊断`);
      }
    }
  } finally {
    t_cleanupNativeConfigs();
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  }
});

/**
 * 场景：真实重复依赖规则保留合法 peer+dev 配套及可选元信息缺省。
 * 输入：【文件】合法 peer+dev、dependencies+dev 重复、同组重复键三份清单，均未声明 engines/packageManager/license。
 * 预期：合法配套零诊断；不合理重复由 unique-dependencies 报 error，不强制增加元信息。
 * 单号：REQ-20261031-001
 */
test('SC-LINT-PLUGIN-004 重复依赖规则符合项目配套政策', async function testManifestDuplicatesKeepPeerDevelopmentPairs() {
  // 输入：只核对项目实际需要的重复政策和合法例外。
  const projectRoot = '/mock/lint-manifest-duplicates';
  const baseline = { name: 'lint-duplicate-fixture', version: '1.0.0', private: true };
  const inputs = [
    { source: JSON.stringify({ ...baseline, peerDependencies: { shared: '1.2.3' }, devDependencies: { shared: '1.2.3' } }), duplicate: false },
    { source: JSON.stringify({ ...baseline, dependencies: { shared: '1.2.3' }, devDependencies: { shared: '1.2.3' } }), duplicate: true },
    { source: '{"name":"lint-duplicate-fixture","version":"1.0.0","private":true,"dependencies":{"shared":"1.2.3","shared":"1.2.3"}}', duplicate: true },
  ];
  try {
    f_seed(projectRoot);
    for (const input of inputs) {
      const result = (await f_run(projectRoot, 'package.json', input.source));
      // 预期 1：同包名出现两次不必然违规，实际分组决定真实规则结果。
      assert.equal(result.status, input.duplicate ? 1 : 0, `重复依赖检查应符合分组政策：${result.stderr}`);
      assert.equal(result.stderr, '', '重复依赖检查不应有配置加载错误');
      const reports = JSON.parse(result.stdout);
      assert.equal(reports.length, 1, '重复依赖检查应返回目标清单');
      assert.ok(reports[0].messages.every(message => !message.fatal), '不能以 JSON 解析失败代替重复依赖检查');
      const messages = reports[0].messages.filter(message => message.ruleId === 'package-json/unique-dependencies');
      assert.equal(messages.length, input.duplicate ? 1 : 0, '重复必须由 unique-dependencies 明确报告');
      for (const message of messages) assert.equal(message.severity, 2, '重复依赖应以 error 报告');
      // 预期 2：合法 peer+dev 和可选元信息缺省不误报。
      if (!input.duplicate) assert.deepEqual(reports[0].messages, [], '合法配套且缺省元信息应零诊断');
    }
  } finally {
    t_cleanupNativeConfigs();
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  }
});
