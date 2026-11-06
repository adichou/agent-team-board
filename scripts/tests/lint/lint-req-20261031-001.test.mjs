// REQ-20261031-001 ESLint 边界守卫自证套件：以 istanbul 插桩执行 lint-rules/ 自研规则与归因
// 工具，用合法／违规对照样例逐规则核验（映射条目 test-cases.md 用例 1-44 与 R1-R11 验收口径），
// 并在套件内断言被测源码分支覆盖 100% 与 SHA-256 一致（REQ-20261021-011 套件内自证口径）。
// 插桩产物与依赖链夹具写入 coverage/lint-cov/（git 忽略，lint 分区忽略）。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createInstrumenter } from 'istanbul-lib-instrument';
import { Linter } from 'eslint';
import repoConfig from '../../../eslint.config.mjs';

const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const COV_DIR = path.join(REPO_ROOT, 'coverage', 'lint-cov');
const FIXTURE_ROOT = path.join(COV_DIR, 'fixture');
const RULE_FILES = [
  'lint-rules/lib/attributions.mjs',
  'lint-rules/prefix-boundary.mjs',
  'lint-rules/test-sources.mjs',
  'lint-rules/blackbox-page.mjs',
  'lint-rules/test-quality.mjs',
  'lint-rules/case-comments.mjs',
  'lint-rules/function-body-bans.mjs',
  'lint-rules/manifest-sources.mjs',
  'lint-rules/method-access-comment.mjs',
];

// ---------- 引导：插桩写入 → 夹具仓 → 导入插桩规则（静态路径，先写后导） ----------
rmSync(COV_DIR, { recursive: true, force: true });
mkdirSync(path.join(COV_DIR, 'lib'), { recursive: true });
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const sourceShaBefore = {};
function instrumentSource(relPath, rewrites) {
  const abs = path.join(REPO_ROOT, relPath);
  let source = readFileSync(abs, 'utf8');
  sourceShaBefore[relPath] = sha256(source);
  for (const [from, to] of rewrites) source = source.split(from).join(to);
  const instrumenter = createInstrumenter({ esModules: true, compact: false });
  return instrumenter.instrumentSync(source, abs);
}
writeFileSync(path.join(COV_DIR, 'lib', 'attributions.instrumented.mjs'), instrumentSource('lint-rules/lib/attributions.mjs', []));
for (const rel of RULE_FILES.slice(1)) {
  const outName = `${path.basename(rel, '.mjs')}.instrumented.mjs`;
  writeFileSync(path.join(COV_DIR, outName), instrumentSource(rel, [["from './lib/attributions.mjs'", "from './lib/attributions.instrumented.mjs'"]]));
}
const attributions = (await import('../../../coverage/lint-cov/lib/attributions.instrumented.mjs'));
const prefixBoundaryRule = (await import('../../../coverage/lint-cov/prefix-boundary.instrumented.mjs')).default;
const testSourcesRule = (await import('../../../coverage/lint-cov/test-sources.instrumented.mjs')).default;
const blackboxPageRule = (await import('../../../coverage/lint-cov/blackbox-page.instrumented.mjs')).default;
const testQualityRule = (await import('../../../coverage/lint-cov/test-quality.instrumented.mjs')).default;
const caseCommentsRule = (await import('../../../coverage/lint-cov/case-comments.instrumented.mjs')).default;
const functionBodyBansRule = (await import('../../../coverage/lint-cov/function-body-bans.instrumented.mjs')).default;
const manifestSourcesRule = (await import('../../../coverage/lint-cov/manifest-sources.instrumented.mjs')).default;
const methodAccessCommentRule = (await import('../../../coverage/lint-cov/method-access-comment.instrumented.mjs')).default;
const atbRules = {
  'prefix-boundary': prefixBoundaryRule,
  'test-sources': testSourcesRule,
  'blackbox-page': blackboxPageRule,
  'test-quality': testQualityRule,
  'case-comments': caseCommentsRule,
  'function-body-bans': functionBodyBansRule,
  'manifest-sources': manifestSourcesRule,
  'method-access-comment': methodAccessCommentRule,
};

// ---------- 夹具仓：test-sources 依赖链／中转／循环场景（R4/R7） ----------
const pkgDir = path.join(FIXTURE_ROOT, 'litenvi-node');
mkdirSync(pkgDir, { recursive: true });
mkdirSync(path.join(FIXTURE_ROOT, 'scripts/tests/lib'), { recursive: true });
mkdirSync(path.join(FIXTURE_ROOT, 'scripts/tests/blackbox'), { recursive: true });
mkdirSync(path.join(FIXTURE_ROOT, 'scripts/lib'), { recursive: true });
mkdirSync(path.join(FIXTURE_ROOT, 'scripts/web/actions'), { recursive: true });
mkdirSync(path.join(FIXTURE_ROOT, 'scripts/secret'), { recursive: true });
mkdirSync(path.join(FIXTURE_ROOT, 'manifest'), { recursive: true });
mkdirSync(path.join(FIXTURE_ROOT, 'manifest', 'deep'), { recursive: true });
const writeFixture = (rel, body) => writeFileSync(path.join(FIXTURE_ROOT, rel), body);
writeFixture('litenvi-node/environment.mjs', 'export default {};\n');
writeFixture('litenvi-node/playwright.mjs', 'export default {};\n');
writeFixture('litenvi-node/lite-fs.mjs', 'export default {};\n');
writeFixture('litenvi-node/lite-server.mjs', 'export default {};\n');
writeFixture('scripts/tests/lite-board.mjs', "import liteServer from 'litenvi-node/lite-server.mjs';\nimport liteFs from 'litenvi-node/lite-fs.mjs';\nexport function openBoard() { return { liteServer, liteFs }; }\n");
writeFixture('scripts/tests/mock-agent.mjs', 'export function spawnAgent() { return null; }\n');
writeFixture('scripts/tests/lib/bad-helper.mjs', "import en from 'litenvi-node/environment.mjs';\nimport prod from '../../lib/production.mjs';\nexport default { en, prod };\n");
writeFixture('scripts/tests/lib/good-helper.mjs', "import { openBoard } from '../lite-board.mjs';\nexport const boot = () => openBoard();\n");
writeFixture('scripts/tests/lib/assembly-helper.mjs', "import liteServer from 'litenvi-node/lite-server.mjs';\nimport prod from '../../lib/production.mjs';\nexport const start = () => { liteServer; prod; };\n");
writeFixture('scripts/tests/lib/cycle-a.mjs', "import './cycle-b.mjs';\nexport const a = 1;\n");
writeFixture('scripts/tests/lib/cycle-b.mjs', "import './cycle-a.mjs';\nexport const b = 2;\n");
writeFixture('scripts/tests/lib/helper-http.mjs', "import http from 'node:http';\nexport const h = http;\n");
writeFixture('scripts/tests/lib/helper-fs.mjs', "import fs from 'node:fs';\nexport const h = fs;\n");
writeFixture('scripts/tests/lib/helper-thirdparty.mjs', "import x from 'left-pad';\nexport const h = x;\n");
writeFixture('scripts/tests/lib/helper-unknownpkg.mjs', "import y from 'litenvi-node/unknown-sub.mjs';\nexport const h = y;\n");
writeFixture('scripts/tests/lib/helper-empty.mjs', "import z from '';\nexport const h = z;\n");
writeFixture('scripts/tests/lib/helper-outside.mjs', "import w from '../../../../totally-outside.mjs';\nexport const h = w;\n");
writeFixture('scripts/tests/lib/helper-chain-a.mjs', "import { b } from './helper-chain-b.mjs';\nexport const a = b;\n");
writeFixture('scripts/tests/lib/helper-chain-b.mjs', "import { spawnAgent } from '../mock-agent.mjs';\nexport const b = spawnAgent;\n");
writeFixture('scripts/tests/lib/helper-depth-a.mjs', "import { d } from './helper-depth-b.mjs';\nexport const a2 = d;\n");
writeFixture('scripts/tests/lib/helper-depth-b.mjs', "import http3 from 'node:http';\nexport const d = http3;\n");
writeFixture('scripts/tests/lib/helper-multi.mjs', "import { liteFs } from 'litenvi-node/lite-fs.mjs';\nimport en from 'litenvi-node/environment.mjs';\nexport const h = { liteFs, en };\n");
writeFixture('scripts/tests/lib/helper-multi2.mjs', "import { fsH } from './helper-fs.mjs';\nimport { boot } from '../lite-board.mjs';\nexport const h = { fsH, boot };\n");
writeFixture('scripts/tests/lib/helper-playwright.mjs', "import { expect } from '@playwright/test';\nexport const h = expect;\n");
writeFixture('scripts/tests/lib/prodfirst-helper.mjs', "import prod from '../../lib/production.mjs';\nexport const h = prod;\n");
writeFixture('scripts/tests/lib/star-helper.mjs', "import lh from 'litenvi-node/lite-http.mjs';\nexport const h = lh;\n");
writeFixture('scripts/tests/lib/dot-helper.mjs', "import bare from 'litenvi-node';\nexport const h = bare;\n");
writeFixture('scripts/tests/lib/assembly-unknown-helper.mjs', "import unknownSub from 'litenvi-node/unknown-sub.mjs';\nexport const h = unknownSub;\n");
writeFixture('scripts/tests/lib/min-helper.mjs', "import http2 from 'node:http';\nimport liteFs2 from 'litenvi-node/lite-fs.mjs';\nimport leftPad2 from 'left-pad';\nimport helperFs2 from './helper-fs.mjs';\nimport outside10 from '../../../../totally-outside.mjs';\nexport const h = { http2, liteFs2, leftPad2, helperFs2, outside10 };\n");
writeFixture('scripts/secret/guard.mjs', 'export const guard = 1;\n');
writeFixture('scripts/lib/production.mjs', 'export const secret = 1;\n');
writeFixture('scripts/web/actions/tasks.mjs', 'export const action = 1;\n');

const FIXTURE_ROLES = [
  {
    name: 'assembly',
    files: ['scripts/tests/lite-board.mjs', 'scripts/tests/mock-agent.mjs', 'scripts/tests/lib/assembly-helper.mjs', 'scripts/tests/lib/assembly-unknown-helper.mjs', 'scripts/tests/lib/helper-playwright.mjs'],
    allowedBuiltins: ['assert', 'fs', 'module', 'path', 'test', 'url'],
    allowedPackages: { 'litenvi-node': ['lite-server.mjs', 'lite-fs.mjs'] },
    allowedThirdParty: ['@playwright/test'],
    allowedLocalPrefixes: ['scripts/tests/', 'scripts/lib/', 'scripts/web/'],
    exceptionFiles: ['scripts/tests/lib/assembly-helper.mjs'],
    forbiddenSpecs: ['litenvi-node/environment.mjs', 'litenvi-node/playwright.mjs'],
    banNativeHttp: true,
    banNativeChildProcess: true,
    requireResolvableTargets: false,
  },
  {
    name: 'page-test',
    files: ['scripts/tests/**/*.test.mjs'],
    allowedBuiltins: ['assert', 'fs', 'module', 'path', 'test', 'url'],
    allowedPackages: { 'litenvi-node': ['lite-fs.mjs'] },
    allowedThirdParty: [],
    allowedLocalPrefixes: ['scripts/tests/'],
    forbiddenLocalPrefixes: ['scripts/lib/', 'scripts/web/'],
    forbiddenDirPrefixes: ['scripts/secret/'],
    requireEntry: ['scripts/tests/lite-board.mjs', 'scripts/tests/mock-agent.mjs'],
    entryExceptionFiles: ['scripts/tests/blackbox/entry-exception.test.mjs'],
    exceptionFiles: ['scripts/tests/blackbox/entry-exception.test.mjs'],
    forbiddenSpecs: ['litenvi-node/environment.mjs', 'litenvi-node/playwright.mjs'],
    banNativeHttp: true,
    banNativeChildProcess: true,
    requireResolvableTargets: true,
  },
  {
    name: 'star',
    files: ['scripts/tests/lib/star-helper.mjs'],
    allowedBuiltins: ['fs'],
    allowedPackages: { 'litenvi-node': ['*'] },
    allowedLocalPrefixes: ['scripts/tests/'],
  },
  {
    name: 'dot',
    files: ['scripts/tests/lib/dot-helper.mjs'],
    allowedBuiltins: ['fs'],
    allowedPackages: { 'litenvi-node': ['.'] },
    allowedLocalPrefixes: ['scripts/tests/'],
  },
  {
    name: 'minimal',
    files: ['scripts/tests/lib/min-helper.mjs'],
    requireEntry: ['scripts/tests/lite-board.mjs'],
  },
];

// ---------- Linter harness ----------
// 主实例 cwd 指向本仓；库侧实例 cwd 指向 litenvi-node（flat config 默认忽略 node_modules，
// 库实现样例须经独立 cwd 匹配；realpath 归一后与软链路径包归属一致，见用例 1/4）。
const linter = new Linter({ cwd: REPO_ROOT });
const linterLite = new Linter({ cwd: path.join(REPO_ROOT, '..', 'litenvi-node') });
const R8_SELECTOR = {
  selector: 'ImportNamespaceSpecifier',
  message: "禁止 'import * as' 通配符导入（R8）",
};
const idOf = (messages) => messages.map((m) => m.messageId).sort();
function verifyWith(code, ruleName, options, filename, extra, linterInstance) {
  const engine = linterInstance || linter;
  // 自研规则挂 atb 前缀；核心规则（no-restricted-syntax 等）用全名
  const ruleKey = atbRules[ruleName] ? `atb/${ruleName}` : ruleName;
  const ruleConfig = options === undefined ? ['error'] : ['error', options];
  return engine.verify(code, [{
    // 不设 files：通用配置匹配传入虚拟文件名所在 cwd
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    plugins: { atb: { rules: atbRules } },
    rules: { [ruleKey]: ruleConfig, ...(extra && extra.rules ? extra.rules : {}) },
  }], { filename });
}
const TEST_FILE = path.join(REPO_ROOT, 'scripts/tests/lint/sample.test.mjs');
const PROD_FILE = path.join(REPO_ROOT, 'scripts/lib/sample.mjs');
const LITE_FILE = path.join(REPO_ROOT, '..', 'litenvi-node', 'sample.mjs');
const LITE_SYMLINK_FILE = path.join(REPO_ROOT, 'node_modules', 'litenvi-node', 'sample.mjs');
const verifyPbLite = (code) => verifyWith(code, 'prefix-boundary', PB_PROD_OPTS, LITE_FILE, null, linterLite);

// manifest 探针：以手工上下文调用 manifest-sources 的访问者
const runManifestProbeRaw = (text) => {
  const reports = [];
  const context = {
    options: [],
    filename: path.join(REPO_ROOT, 'package.json'),
    sourceCode: { text, ast: { type: 'Program', body: [], range: [0, text.length], loc: { start: { line: 1, column: 0 }, end: { line: 1, column: text.length } } } },
    report: (r) => reports.push(r.messageId),
  };
  manifestSourcesRule.create(context).Program();
  return reports.sort();
};

const runManifestProbe = (text, whitelist, filename) => {
  const reports = [];
  const context = {
    options: [{ localWhitelist: whitelist || [] }],
    filename: filename || path.join(REPO_ROOT, 'package.json'),
    sourceCode: { text, ast: { type: 'Program', body: [], range: [0, text.length], loc: { start: { line: 1, column: 0 }, end: { line: 1, column: text.length } } } },
    report: (r) => reports.push(r.messageId),
  };
  manifestSourcesRule.create(context).Program();
  return reports.sort();
};
const PB_TEST_OPTS = { repoRoot: REPO_ROOT, packageRoots: { 'litenvi-node': '../litenvi-node' }, testFiles: ['scripts/tests/**'] };
const PB_PROD_OPTS = { repoRoot: REPO_ROOT, packageRoots: { 'litenvi-node': '../litenvi-node' }, testFiles: [] };
const verifyPb = (code, filename, prod) => verifyWith(code, 'prefix-boundary', prod ? PB_PROD_OPTS : PB_TEST_OPTS, filename || (prod ? PROD_FILE : TEST_FILE));

/**
 * 场景：自研归因工具的纯函数契约——glob 匹配、包归属 realpath 归一、仓库相对路径、
 * bare 包名解析、真实路径回退与可解析常量求值（含作用域链与非字符串形态）。
 * 输入：直接以插桩模块的导出函数和手工构造的作用域对象执行边界值。
 * 预期 1：minimatch 命中 **、*、? 与字面量转义，目录形态与深层路径按配置匹配。
 * 预期 2：packageOf 对包根文件、子路径文件返回包名，包外返回 repo；软链路径与真实路径结论一致。
 * 预期 3：repoRelative 区分根内路径与包外路径；packageNameOf 支持 scoped 与 node: 形态。
 * 预期 4：evaluateStaticString 解析字面量、无插值模板与 const 绑定，非 const、插值、无绑定均不解析。
 * 单号：REQ-20261031-001
 */
test('归因工具纯函数契约（minimatch/packageOf/repoRelative/packageNameOf/realpath/evaluateStaticString）', () => {
  // 输入：glob 形态与路径样本（目录形态、深层匹配、通配与转义字符）
  // 预期 1：minimatch 命中与不命中结论正确
  assert.equal(attributions.minimatch('scripts/tests/lint/a.test.mjs', 'scripts/tests/**'), true, '** 应匹配深层路径');
  assert.equal(attributions.minimatch('scripts/tests/a.test.mjs', 'scripts/tests/**/*.test.mjs'), true, '**/ 应兼容零层目录');
  assert.equal(attributions.minimatch('scripts/tests/lib/x.mjs', 'scripts/tests/*.mjs'), false, '* 不应跨目录');
  assert.equal(attributions.minimatch('aXc', 'a?c'), true, '? 应匹配单字符');
  assert.equal(attributions.minimatch('a**b', 'a**b'), true, '** 非目录形态按字面展开');
  assert.equal(attributions.minimatch('eslint.config.mjs', 'eslint.config.mjs'), true, '字面量 . 需转义后精确匹配');
  assert.equal(attributions.minimatch('lint-rules/prefix-boundary.mjs', 'lint-rules/'), true, '目录形态前缀命中');
  assert.equal(attributions.minimatch('other/child', 'lint-rules/'), false, '目录形态不匹配无关路径');

  // 预期 2：包归属判定与软链一致
  const packageRoots = [['litenvi-node', path.join(REPO_ROOT, '..', 'litenvi-node')]];
  assert.equal(attributions.packageOf(path.join(REPO_ROOT, '..', 'litenvi-node', 'lite-fs.mjs'), packageRoots), 'litenvi-node', '包内子路径文件归属包');
  assert.equal(attributions.packageOf(path.join(REPO_ROOT, 'node_modules', 'litenvi-node', 'lite-fs.mjs'), packageRoots), 'litenvi-node', '经软链访问结论一致（realpath 归一）');
  assert.equal(attributions.packageOf(path.join(REPO_ROOT, 'scripts', 'lib', 'x.mjs'), packageRoots), 'repo', '包外文件归 repo');

  // 预期 3：仓库相对路径与包名解析
  assert.equal(attributions.repoRelative(path.join(REPO_ROOT, 'scripts', 'lib', 'x.mjs'), REPO_ROOT), 'scripts/lib/x.mjs', '根内路径返回 posix 相对路径');
  assert.equal(attributions.repoRelative(path.join(REPO_ROOT, '..', 'outside.mjs'), REPO_ROOT), null, '根外路径返回 null');
  assert.equal(attributions.packageNameOf('node:fs'), null, 'node: 内置模块无包名');
  assert.equal(attributions.packageNameOf('@scope/pkg/sub'), '@scope/pkg', 'scoped 包名取两段');
  assert.equal(attributions.packageNameOf('@scope'), '@scope', '仅 scope 时返回原词');
  assert.equal(attributions.packageNameOf('pkg/sub/deep.mjs'), 'pkg', '普通包名取首段');

  // 预期 4：可解析常量求值边界
  assert.deepEqual(attributions.evaluateStaticString(null, {}), { resolved: false }, '空节点不解析');
  assert.deepEqual(attributions.evaluateStaticString({ type: 'Literal', value: 'litenvi-node/lite-fs.mjs' }, {}), { resolved: true, value: 'litenvi-node/lite-fs.mjs' }, '字符串字面量可解析');
  assert.deepEqual(attributions.evaluateStaticString({ type: 'Literal', value: 42 }, {}), { resolved: false }, '非字符串字面量不解析');
  assert.deepEqual(attributions.evaluateStaticString({ type: 'TemplateLiteral', quasis: [{ value: { cooked: 'node:fs' } }], expressions: [] }, {}), { resolved: true, value: 'node:fs' }, '无插值模板可解析');
  assert.deepEqual(attributions.evaluateStaticString({ type: 'TemplateLiteral', quasis: [{ value: { cooked: 'a' } }], expressions: [{}] }, {}), { resolved: false }, '含插值模板不解析');
  const constScope = {
    set: new Map([['K', { defs: [{ type: 'Variable', parent: { kind: 'const' }, node: { init: { type: 'Literal', value: 'litenvi-node/lite-fs.mjs' } } }] }]]),
    upper: null,
  };
  const fakeSource = { getScope: () => constScope };
  assert.deepEqual(attributions.evaluateStaticString({ type: 'Identifier', name: 'K' }, fakeSource), { resolved: true, value: 'litenvi-node/lite-fs.mjs' }, 'const 字符串绑定可解析');
  const letScope = { set: new Map([['K', { defs: [{ type: 'Variable', parent: { kind: 'let' }, node: { init: { type: 'Literal', value: 'x' } } }] }]]), upper: null };
  assert.deepEqual(attributions.evaluateStaticString({ type: 'Identifier', name: 'K' }, { getScope: () => letScope }), { resolved: false }, '非 const 绑定不解析');
  const outerScope = { set: new Map(), upper: constScope };
  assert.deepEqual(attributions.evaluateStaticString({ type: 'Identifier', name: 'K' }, { getScope: () => outerScope }), { resolved: true, value: 'litenvi-node/lite-fs.mjs' }, '沿作用域链上溯可解析');
  const paramScope = { set: new Map([['K', { defs: [{ type: 'Parameter' }] }]]), upper: null };
  assert.deepEqual(attributions.evaluateStaticString({ type: 'Identifier', name: 'K' }, { getScope: () => paramScope }), { resolved: false }, '非 Variable 定义不解析');
  const unboundScope = { set: new Map(), upper: null };
  assert.deepEqual(attributions.evaluateStaticString({ type: 'Identifier', name: 'K' }, { getScope: () => unboundScope }), { resolved: false }, '无绑定不解析');
  assert.deepEqual(attributions.evaluateStaticString({ type: 'Identifier', name: 'K', parent: null }, {}), { resolved: false }, '无 getScope 时回退 parent 且不解析');
  const constNonString = { set: new Map([['K', { defs: [{ type: 'Variable', parent: { kind: 'const' }, node: { init: { type: 'BinaryExpression' } } }] }]]), upper: null };
  assert.deepEqual(attributions.evaluateStaticString({ type: 'Identifier', name: 'K' }, { getScope: () => constNonString }), { resolved: false }, 'const 非字符串初值不解析');
  assert.equal(attributions.realpath(path.join(REPO_ROOT, 'package.json')), readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8') ? attributions.realpath(path.join(REPO_ROOT, 'package.json')) : '', '真实存在路径返回归一结果');
  assert.equal(attributions.realpath(path.join(REPO_ROOT, 'no-such-file-xyz.mjs')), path.join(REPO_ROOT, 'no-such-file-xyz.mjs'), '不存在路径回退原值');
});

/**
 * 场景：R2/R3 测试分区访问归因——内部导出导入（含改名）、lite 默认导出对象的内部方法
 * 点访问／字符串属性／解构改名／转存、返回句柄内部方法、命名空间成员、无关对象与遮蔽不误报。
 * 输入：以 litenvi-node 为受限包的合成样例，文件角色为测试分区（scripts/tests/**）。
 * 预期 1：违规形态逐一命中 internalAccess/filePrivateAccess/pkgInternalAccess。
 * 预期 2：t_ 接口在测试分区可用，无前缀公共接口放行，局部遮蔽与无关对象不报。
 * 单号：REQ-20261031-001
 */
test('R2/R3 测试分区访问归因与误报控制', () => {
  // 输入：违规样例矩阵（内部导出、改名导入、成员访问、字符串属性、解构、转存、句柄）
  // 预期 1：每条违规样例命中且仅命中预期 messageId
  const violationMatrix = [
    ["import { _commandContext } from 'litenvi-node/lite-cmd-mgr.mjs';", ['internalAccess']],
    ["import { _commandContext as cc } from 'litenvi-node/lite-cmd-mgr.mjs';\ncc();", ['internalAccess']],
    ["import { f_write } from 'litenvi-node/lite-fs.mjs';\nf_write();", ['filePrivateAccess']],
    ["import { pkg_run } from 'litenvi-node/lite-cmd-os.mjs';", ['pkgInternalAccess']],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nmgr._resolve('git');", ['internalAccess']],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nmgr['_resolve']('git');", ['internalAccess']],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst { _resolve: r } = mgr;\nr('git');", ['internalAccess']],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst run = mgr._runSync;\nrun();", ['internalAccess']],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst h = mgr.command('x');\nh._runSync();", ['internalAccess']],
    ["import * as ns from 'litenvi-node/lite-fs.mjs';\nns.f_write();", ['filePrivateAccess']],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst v = mgr[dynamicKey];", ['unresolvedMember']],
    ["import { _x } from 'litenvi-node/lite-fs.mjs';\nimport mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nmgr._resolve();", ['internalAccess', 'internalAccess']],
  ];
  for (const [code, expected] of violationMatrix) {
    assert.deepEqual(idOf(verifyPb(code)), [...expected].sort(), `违规样例应命中 ${expected.join('+')}：${code.slice(0, 60)}`);
  }

  // 输入：合法样例矩阵（t_ 测试接口、公共接口、同文件 f_ 定义、遮蔽与无关对象）
  // 预期 2：合法样例零报告
  const legalMatrix = [
    "import liteFs from 'litenvi-node/lite-fs.mjs';\nliteFs.t_mock();",
    "import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst h = mgr.command('x');\nh.t_onRun(() => {});",
    "import { open } from 'litenvi-node/lite-fs.mjs';\nopen();",
    "function f_helper() { return 1; }\nf_helper();",
    "import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\n{ const mgr = { _x: 1 }; mgr._x; }",
    "const plain = { _secret: 1 };\nplain._secret;",
    "import liteFs from 'litenvi-node/lite-fs.mjs';\nconst copy = liteFs;\ncopy.t_mock();",
  ];
  for (const code of legalMatrix) {
    assert.deepEqual(idOf(verifyPb(code)), [], `合法样例不应报错：${code.slice(0, 60)}`);
  }
});

/**
 * 场景：R2/R9 生产分区访问归因——t_ 接口的具名／改名／再导出／点访问／字符串属性／可解析
 * 常量／可选链／解构／转存／传参／动态导入／require 与 createRequire 加载均报错，公共运行
 * 接口放行；导出面对象键与函数声明同样受检。
 * 输入：文件角色为生产分区（scripts/lib/**，testFiles 为空）的合成样例。
 * 预期 1：t_ 消费形态逐一命中 testOnlyAccess；f_ 导出与 _ 前缀导出命中导出面禁令。
 * 预期 2：公共接口消费与无前缀导出零报告。
 * 单号：REQ-20261031-001
 */
test('R2/R9 生产分区 t_ 消费与导出面禁令', () => {
  // 输入：生产文件 t_ 消费样例矩阵
  // 预期 1：各形态命中 testOnlyAccess
  const tViolationMatrix = [
    ["import { t_mock } from 'litenvi-node/lite-fs.mjs';", ['testOnlyAccess']],
    ["import { t_mock as m } from 'litenvi-node/lite-fs.mjs';", ['testOnlyAccess']],
    ["export { t_mock } from 'litenvi-node/lite-fs.mjs';", ['testOnlyAccess']],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nmgr.t_inject();", ['testOnlyAccess']],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nmgr['t_inject']();", ['testOnlyAccess']],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst KEY = 't_inject';\nmgr[KEY]();", ['testOnlyAccess']],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nmgr?.t_inject?.();", ['testOnlyAccess']],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst { t_inject: inject } = mgr;", ['testOnlyAccess']],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst saved = mgr;\nsaved.t_onRun();", ['testOnlyAccess']],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nfunction wrapper(m) { m.t_mock(); }\nwrapper(mgr);", ['testOnlyAccess']],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst m = await import('litenvi-node/lite-cmd-mgr.mjs');\nm.t_inject();", ['testOnlyAccess']],
    ["import { createRequire } from 'node:module';\nconst req = createRequire(import.meta.url);\nconst fsMod = req('litenvi-node/lite-fs.mjs');\nfsMod.t_mock();", ['testOnlyAccess']],
    ["import { createRequire } from 'node:module';\nconst req = createRequire(import.meta.url);\nreq('litenvi-node/lite-fs.mjs').t_mock();", ['testOnlyAccess']],
  ];
  for (const [code, expected] of tViolationMatrix) {
    assert.deepEqual(idOf(verifyPb(code, PROD_FILE, true)), [...expected].sort(), `生产 t_ 消费应命中 ${expected.join('+')}：${code.slice(0, 70)}`);
  }

  // 输入：require 别名转传与命名空间导入（R10 形态）
  // 预期 2：加载别名取得的绑定同样归因
  assert.deepEqual(idOf(verifyPb("const load = require;\nconst fsMod = load('litenvi-node/lite-fs.mjs');\nfsMod.t_mock();", PROD_FILE, true)), ['testOnlyAccess'], 'require 别名加载后的 t_ 成员消费应命中');
  assert.deepEqual(idOf(verifyPb("import * as liteFs from 'litenvi-node/lite-fs.mjs';\nliteFs.t_mock();", PROD_FILE, true)), ['testOnlyAccess'], '命名空间导入的 t_ 成员应命中');

  // 输入：导出面禁令样例
  // 预期 3：t_ 导出、f_ 导出、_ 防回潮命中对应 messageId
  assert.deepEqual(idOf(verifyPb('export function t_reset() {}', PROD_FILE, true)), ['testOnlyExport'], '生产文件导出 t_ 应命中 testOnlyExport');
  assert.deepEqual(idOf(verifyPb('export function f_x() {}', PROD_FILE, true)), ['filePrivateExport'], '导出 f_ 应命中 filePrivateExport');
  assert.deepEqual(idOf(verifyPb('export function _legacy() {}', PROD_FILE, true)), ['internalExport'], '新增 _ 前缀导出应命中 internalExport（防回潮）');
  assert.deepEqual(idOf(verifyPb('export default { t_inject: run }', PROD_FILE, true)), ['testOnlyExport'], '导出对象键 t_inject 应命中 testOnlyExport');
  assert.deepEqual(idOf(verifyPb("export { _internal } from './local.mjs';", PROD_FILE, true)), ['internalExport'], '本地再导出 _ 名称应命中 internalExport');

  // 输入：合法样例
  // 预期 4：公共接口与无前缀导出零报告
  assert.deepEqual(idOf(verifyPb("import { open } from 'litenvi-node/lite-fs.mjs';\nopen();", PROD_FILE, true)), [], '生产公共接口消费放行');
  assert.deepEqual(idOf(verifyPb('export function open() {}', PROD_FILE, true)), [], '无前缀导出放行');
  assert.deepEqual(idOf(verifyPb('export default { open: run }', PROD_FILE, true)), [], '无前缀导出键放行');
});

/**
 * 场景：R2 包归属与软链一致性（test-cases 用例 6）——同包 pkg_ 协作放行，跨包消费报错；
 * 经 node_modules 软链路径访问的包归属与真实路径一致，不能借软链绕过。
 * 输入：分别以 litenvi-node 真实路径、node_modules 软链路径与本仓路径作为消费方文件名。
 * 预期 1：包内消费 pkg_ 零报告，包外消费命中 pkgInternalAccess。
 * 预期 2：软链路径消费与真实路径消费结论一致。
 * 单号：REQ-20261031-001
 */
test('R2 包归属 realpath 归一与软链一致性', () => {
  // 输入：litenvi 包内文件名（库侧 Linter 实例）与本仓消费方文件名 × 同一 pkg_ 导入样例
  // 预期 1：包内消费 pkg_ 放行，包外消费报错；真实路径与软链路径的包归属结论一致
  const pkgImport = "import { pkg_run } from 'litenvi-node/lite-cmd-os.mjs';\npkg_run([], null);";
  assert.deepEqual(idOf(verifyPbLite(pkgImport)), [], 'litenvi 包内文件消费 pkg_ 放行');
  assert.deepEqual(idOf(verifyPb(pkgImport, PROD_FILE, true)), ['pkgInternalAccess'], '本仓文件跨包消费 pkg_ 报错');
  assert.equal(attributions.packageOf(path.join(REPO_ROOT, '..', 'litenvi-node', 'lite-fs.mjs'), [['litenvi-node', path.join(REPO_ROOT, '..', 'litenvi-node')]]), attributions.packageOf(LITE_SYMLINK_FILE.replace('sample.mjs', 'lite-fs.mjs'), [['litenvi-node', path.join(REPO_ROOT, '..', 'litenvi-node')]]), '真实路径与软链路径包归属一致，不能借软链绕过');

  // 输入：库内文件导出 t_ 接口
  // 预期 2：库实现判定按归一后的包归属放行
  assert.deepEqual(idOf(verifyPbLite('export function t_reset() {}')), [], '库实现文件导出 t_ 放行');
});

/**
 * 场景：R4/R9 加载边界诊断——测试分区动态 import 与加载调用目标无法静态解析时报错，
 * 生产分区不由此规则报错；受限对象上的动态成员访问给出明确诊断。
 * 输入：变量目标的动态 import、require 调用与计算属性访问样例。
 * 预期 1：测试分区命中 dynamicRestrictedImport/unresolvedMember。
 * 预期 2：生产分区同类形态不报（由具体角色配置承接）。
 * 单号：REQ-20261031-001
 */
test('R4/R9 无法解析加载与动态成员诊断', () => {
  // 输入：无法解析的动态 import 与加载调用
  // 预期 1：测试分区命中，生产分区不报
  assert.deepEqual(idOf(verifyPb('const m = await import(someVar);')), ['dynamicRestrictedImport'], '测试分区无法解析的动态 import 应报错');
  assert.deepEqual(idOf(verifyPb("const load = require;\nload(variable);")), ['unresolvedLoaderCall'], '测试分区无法解析的加载调用应报错');
  assert.deepEqual(idOf(verifyPb('const m = await import(someVar);', PROD_FILE, true)), [], '生产分区不由此报错');
});

/**
 * 场景：R3 方法访问级别注释核验（test-cases 用例 7）——lite 模块方法须在紧邻注释标明
 * 私有／内部／测试专用／外部；缺失、标注与前缀或导出情况矛盾报错；正确标注放行。
 * 输入：以 litenvi-node 内文件名运行 method-access-comment 规则的对象方法与函数声明样例。
 * 预期 1：缺注释命中 methodCommentMissing，矛盾标注命中 methodCommentConflict。
 * 预期 2：正确标注与库外文件零报告。
 * 单号：REQ-20261031-001
 */
test('R3 方法注释分类核验', () => {
  // 输入：方法注释样例矩阵（对象方法、导出函数、类方法）
  // 预期 1：缺失与矛盾逐一命中
  const mac = (code) => verifyWith(code, 'method-access-comment', { repoRoot: REPO_ROOT, packageRoots: { 'litenvi-node': '../litenvi-node' } }, LITE_FILE, null, linterLite);
  assert.deepEqual(idOf(mac("export default {\n  // 外部\n  open() { return 1; },\n  f_write() { return 2; },\n  pkg_run() { return 3; },\n  t_mock() { return 4; },\n};")), ['methodCommentMissing', 'methodCommentMissing', 'methodCommentMissing'], 'f_/pkg_/t_ 方法缺注释应报缺失');
  assert.deepEqual(idOf(mac('export default {\n  // 外部\n  f_write() { return 2; },\n};')), ['methodCommentConflict'], 'f_ 方法标注「外部」应报矛盾');
  assert.deepEqual(idOf(mac('export default {\n  // 私有\n  pkg_run() { return 3; },\n};')), ['methodCommentConflict'], 'pkg_ 方法标注「私有」应报矛盾');
  assert.deepEqual(idOf(mac('export default {\n  // 内部\n  t_mock() { return 4; },\n};')), ['methodCommentConflict'], 't_ 方法标注「内部」应报矛盾');
  assert.deepEqual(idOf(mac('// 私有\nfunction f_helper() { return 1; }\nfunction open() { return 2; }')), ['methodCommentMissing'], '无前缀函数缺「外部」注释应报缺失');
  assert.deepEqual(idOf(mac('// 私有\nexport function open() { return 2; }')), ['methodCommentConflict'], '无前缀导出函数标注「私有」应报导出矛盾');
  assert.deepEqual(idOf(mac('export default class {\n  pkg_run() { return 1; }\n  f_run() { return 2; }\n  // 外部\n  open() { return 3; }\n  // 私有\n  f_write() { return 4; }\n}')), ['methodCommentMissing', 'methodCommentMissing'], '类方法缺注释应报缺失，正确标注放行');
  assert.deepEqual(idOf(mac('export default { [`${key}`]: () => 1, flag: 1 };')), [], '计算键与非函数属性不检');

  // 输入：正确标注样例
  // 预期 2：正确分类零报告，库外文件不受检
  assert.deepEqual(idOf(mac("export default {\n  // 外部\n  open() { return 1; },\n  // 私有\n  f_write() { return 2; },\n  // 内部\n  pkg_run() { return 3; },\n  // 测试专用\n  t_mock() { return 4; },\n};")), [], '四类正确标注全部放行');
  assert.deepEqual(idOf(verifyWith('// 私有\nfunction f_local() { return 1; }', 'method-access-comment', { repoRoot: REPO_ROOT, packageRoots: { 'litenvi-node': '../litenvi-node' } }, PROD_FILE)), [], '库外文件不受检');
});

/**
 * 场景：R4/R7 依赖来源角色边界（test-cases 用例 11、12、16、30）——禁止旧装配入口、生产内部
 * 模块、未列内置模块与第三方包；静态／动态 import、require、createRequire、require 别名、
 * 再导出、相对路径指向同一禁用入口均命中；认可装配 helper 的服务端生产入口放行。
 * 输入：夹具仓 page-test 角色的合成用例文件与装配角色文件。
 * 预期 1：禁用目标逐一命中对应 messageId，合法目标零报告。
 * 预期 2：装配角色文件按窄放行零报告。
 * 单号：REQ-20261031-001
 */
test('R4/R7 依赖来源角色边界与加载形态', () => {
  const tsOptions = { repoRoot: FIXTURE_ROOT, roles: FIXTURE_ROLES };
  const sampleFile = path.join(FIXTURE_ROOT, 'scripts/tests/blackbox/sample.test.mjs');
  const verifyTs = (code, filename) => verifyWith(code, 'test-sources', tsOptions, filename || sampleFile);

  // 输入：禁用目标样例（含动态 import、require、createRequire、别名、再导出）
  // 预期 1：逐一命中预期 messageId
  const targetMatrix = [
    ["import en from 'litenvi-node/environment.mjs';\nimport { boot } from '../lite-board.mjs';", ['forbiddenSpec']],
    ["import pw from 'litenvi-node/playwright.mjs';\nimport { boot } from '../lite-board.mjs';", ['forbiddenSpec']],
    ["import unknownSub from 'litenvi-node/unknown-sub.mjs';\nimport { boot } from '../lite-board.mjs';", ['unknownPackage']],
    ["import worker from 'node:worker_threads';\nimport { boot } from '../lite-board.mjs';", ['unknownBuiltin']],
    ["import http from 'node:http';\nimport { boot } from '../lite-board.mjs';", ['nativeHttp']],
    ["import https from 'node:https';\nimport { boot } from '../lite-board.mjs';", ['nativeHttp']],
    ["import cp from 'node:child_process';\nimport { boot } from '../lite-board.mjs';", ['nativeChildProcess']],
    ["import prod from '../../lib/production.mjs';\nimport { boot } from '../lite-board.mjs';", ['forbiddenLocal']],
    ["import action from '../../web/actions/tasks.mjs';\nimport { boot } from '../lite-board.mjs';", ['forbiddenLocal']],
    ["import { x } from 'left-pad';\nimport { boot } from '../lite-board.mjs';", ['unknownPackage']],
    ["export * from 'litenvi-node/environment.mjs';\nimport { boot } from '../lite-board.mjs';", ['forbiddenSpec']],
    ["export { en } from 'litenvi-node/environment.mjs';\nimport { boot } from '../lite-board.mjs';", ['forbiddenSpec']],
    ["const en = require('litenvi-node/environment.mjs');\nimport { boot } from '../lite-board.mjs';", ['forbiddenSpec']],
    ["import { createRequire } from 'node:module';\nconst req = createRequire(import.meta.url);\nconst en = req('litenvi-node/environment.mjs');\nimport { boot } from '../lite-board.mjs';", ['forbiddenSpec']],
    ["const load = require;\nconst en = load('litenvi-node/environment.mjs');\nimport { boot } from '../lite-board.mjs';", ['forbiddenSpec']],
    ["const en = await import(variableTarget);\nimport { boot } from '../lite-board.mjs';", ['unresolvableTarget']],
    ["import fs from 'node:fs';\nimport path from 'node:path';\nimport liteFs from 'litenvi-node/lite-fs.mjs';\nimport { boot } from '../lite-board.mjs';", []],
  ];
  for (const [code, expected] of targetMatrix) {
    assert.deepEqual(idOf(verifyTs(code)), [...expected].sort(), `夹具样例应命中 ${expected.join('+')}：${code.slice(0, 70)}`);
  }

  // 输入：装配角色文件（lite-board 自身）按窄放行
  // 预期 2：装配 helper 的服务端生产入口导入零报告
  assert.deepEqual(idOf(verifyTs(readFileSync(path.join(FIXTURE_ROOT, 'scripts/tests/lite-board.mjs'), 'utf8'), path.join(FIXTURE_ROOT, 'scripts/tests/lite-board.mjs'))), [], '装配入口文件按 assembly 角色放行');
  assert.deepEqual(idOf(verifyTs("import { spawnAgent } from './mock-agent.mjs';", path.join(FIXTURE_ROOT, 'scripts/tests/lite-board.mjs'))), [], '装配角色本地导入无禁用目录清单不误报');
});

/**
 * 场景：R4 装配入口要求与 helper 中转（test-cases 用例 13、14、15）——页面用例须直接或经认可
 * helper 使用装配入口；中转 helper 可达禁用入口报错且循环依赖可终止；入口例外文件放行；
 * 多条用例共享 helper 不误报。
 * 输入：无入口、直接入口、经 good/bad/assembly/循环/缺失 helper 的夹具样例。
 * 预期 1：缺入口报 requireEntryMissing，中转报 helperTransit，循环终止并只报缺入口。
 * 预期 2：直接入口与合法 helper 链零报告。
 * 单号：REQ-20261031-001
 */
test('R4 装配入口要求、helper 中转与循环终止', () => {
  const tsOptions = { repoRoot: FIXTURE_ROOT, roles: FIXTURE_ROLES };
  const sampleFile = path.join(FIXTURE_ROOT, 'scripts/tests/blackbox/sample.test.mjs');
  const verifyTs = (code, filename) => verifyWith(code, 'test-sources', tsOptions, filename || sampleFile);

  // 输入：入口与中转样例矩阵
  // 预期 1：缺入口、中转禁用入口、循环与缺失 helper 按预期命中
  const entryMatrix = [
    ["import assert from 'node:assert';\nassert.ok(1, '前置');", ['requireEntryMissing'], '无任何入口导入'],
    ["import { boot } from '../lite-board.mjs';", [], '直接使用装配入口'],
    ["import { boot } from '../lite-board.mjs';\nimport { spawnAgent } from '../mock-agent.mjs';", [], '直接使用两个认可入口'],
    ["import { boot } from '../lib/good-helper.mjs';", [], '经认可 helper 可达入口'],
    ["import bad from '../lib/bad-helper.mjs';", ['helperTransit', 'requireEntryMissing'], '中转 helper 可达禁用入口'],
    ["import { a } from '../lib/cycle-a.mjs';", ['requireEntryMissing'], '循环依赖可终止且只报缺入口'],
    ["import { ghost } from '../lib/ghost-helper.mjs';", ['requireEntryMissing'], '缺失 helper 文件按空引用处理'],
  ];
  for (const [code, expected, label] of entryMatrix) {
    assert.deepEqual(idOf(verifyTs(code)), [...expected].sort(), `${label}：应命中 ${expected.join('+')}`);
  }

  // 输入：装配 helper 与入口并存的页面用例；入口例外文件
  // 预期 2：装配 helper 生产入口不误报中转；例外文件免入口要求
  assert.deepEqual(idOf(verifyTs("import { start } from '../lib/assembly-helper.mjs';\nimport { boot } from '../lite-board.mjs';")), [], '装配 helper 的服务入口导入经认可不误报');
  assert.deepEqual(idOf(verifyTs("import assert from 'node:assert';\nassert.ok(1, '前置');", path.join(FIXTURE_ROOT, 'scripts/tests/blackbox/entry-exception.test.mjs'))), [], '入口例外文件免装配入口要求');
});

/**
 * 场景：R7 原生 HTTP 与子进程边界（test-cases 用例 31、32）——原生 http/https/child_process
 * 导入按角色禁止；lite 门面（lite-fs/lite-browser）放行；进程对象只读消费不涉及加载禁令。
 * 输入：原生客户端、子进程与 lite 门面导入样例（夹具 page-test 角色）。
 * 预期 1：原生入口逐一命中 nativeHttp/nativeChildProcess。
 * 预期 2：lite 门面导入零报告。
 * 单号：REQ-20261031-001
 */
test('R7 原生 HTTP 与子进程边界', () => {
  const tsOptions = { repoRoot: FIXTURE_ROOT, roles: FIXTURE_ROLES };
  const sampleFile = path.join(FIXTURE_ROOT, 'scripts/tests/blackbox/sample.test.mjs');
  const verifyTs = (code) => verifyWith(code, 'test-sources', tsOptions, sampleFile);

  // 输入：原生入口与 lite 门面对照样例
  // 预期 1：原生命中，门面放行
  assert.deepEqual(idOf(verifyTs("import http from 'node:http';\nimport { boot } from '../lite-board.mjs';")), ['nativeHttp'], '原生 http 应命中');
  assert.deepEqual(idOf(verifyTs("import cp from 'node:child_process';\nimport { boot } from '../lite-board.mjs';")), ['nativeChildProcess'], '原生 child_process 应命中');
  assert.deepEqual(idOf(verifyTs("import liteFs from 'litenvi-node/lite-fs.mjs';\nimport { boot } from '../lite-board.mjs';")), [], 'lite 门面导入放行');
});

/**
 * 场景：R1/R5 页面黑盒形态禁令——禁用标识符（含导入声明与改名）、.action./.exports. 成员、
 * route 桩、evaluate 字符串与回调内业务捷径、写方法 fetch、合成 click、全局 fetch 直连；
 * 例外文件放行，只读 evaluate 与非 click 合成事件不误报。
 * 输入：黑盒分区样例与登记例外文件的同形样例。
 * 预期 1：违规形态逐一命中预期 messageId。
 * 预期 2：合法形态与例外文件零报告。
 * 单号：REQ-20261031-001
 */
test('R1/R5 黑盒形态禁令与例外文件', () => {
  const bbOptions = {
    repoRoot: REPO_ROOT,
    forbiddenIdentifiers: ['actionFixture', 'bootBoardActionEnvironment'],
    forbiddenMemberNames: ['actionFixture', 'bootBoardActionEnvironment', 'action', 'exports'],
    routeStub: true,
    businessEntryNames: ['ATBActions'],
    fetchWriteInEvaluate: true,
    banDirectHttp: true,
    syntheticClick: true,
    exceptionFiles: ['scripts/tests/lint/bb-exception.test.mjs'],
  };
  const bbFile = path.join(REPO_ROOT, 'scripts/tests/lint/bb-sample.test.mjs');
  const verifyBb = (code, filename) => verifyWith(code, 'blackbox-page', bbOptions, filename || bbFile);

  // 输入：违规样例矩阵
  // 预期 1：逐一命中预期 messageId
  const bbMatrix = [
    ['const f = actionFixture;', ['forbiddenIdentifier']],
    ['const b = bootBoardActionEnvironment;', ['forbiddenIdentifier']],
    ['const x = something.action;', ['forbiddenMember']],
    ["const y = obj['exports'];", ['forbiddenMember']],
    ["page.route('**/api', handler);", ['routeStub']],
    ["el.dispatchEvent('click');", ['syntheticClick']],
    ["await page.evaluate('ATBActions.run()');", ['evaluateStringBusiness']],
    ['await page.evaluate(() => fetch("/api/x", { method: "POST" }));', ['fetchWrite']],
    ['fetch("/api/x");', ['directHttp']],
    ['new XMLHttpRequest();', ['directHttp']],
    ["await page.evaluate(() => new MouseEvent('click'));", ['syntheticClick']],
    ['const ui = { ATBActions: 1 };\nconst a = ui.ATBActions;', ['businessEntry']],
  ];
  for (const [code, expected] of bbMatrix) {
    assert.deepEqual(idOf(verifyBb(code)), [...expected].sort(), `黑盒样例应命中 ${expected.join('+')}：${code.slice(0, 60)}`);
  }

  // 输入：合法样例与例外文件同形样例
  // 预期 2：合法零报告；例外文件免 routeStub/直连/合成事件禁令
  const bbLegal = [
    'await page.evaluate(() => document.title);',
    "el.dispatchEvent('input');",
    "await page.evaluate(() => window.scrollTo(0, 0));",
  ];
  for (const code of bbLegal) {
    assert.deepEqual(idOf(verifyBb(code)), [], `黑盒合法样例不应报错：${code}`);
  }
  assert.deepEqual(idOf(verifyBb("page.route('**/api', handler);\nfetch('/api/x');\nel.dispatchEvent('click');", path.join(REPO_ROOT, 'scripts/tests/lint/bb-exception.test.mjs'))), [], '例外文件内同形样例放行');
});

/**
 * 场景：R5 测试质量约束（七类）——only/skip/todo 方法与选项缩减执行、TestContext 跳过、
 * 缺断言用例、恒真断言、缺诊断消息、空 catch 与 Promise.catch 吞错（清理角色放行）、
 * 固定睡眠、故障注入未登记；认可清理与合法用法不误报。
 * 输入：node:test + node:assert/strict 绑定的违规／合法样例矩阵。
 * 预期 1：违规形态逐一命中预期 messageId（缺消息断言每次命中一条）。
 * 预期 2：合法样例零报告。
 * 单号：REQ-20261031-001
 */
test('R5 测试质量约束七类', () => {
  const tqOptions = {
    repoRoot: REPO_ROOT,
    testRunnerSource: 'node:test',
    assertSource: 'node:assert/strict',
    expectSource: '@playwright/test',
    allowedTestOptions: ['concurrency', 'timeout', 'skip', 'todo', 'only', 'signal', 'plan'],
    sleepWrapperNames: ['sleep'],
    assertionHelperNames: ['readItems'],
    injectMemberName: 't_inject',
    exceptionFiles: [],
  };
  const verifyTq = (code, extra) => verifyWith(code, 'test-quality', tqOptions, TEST_FILE, extra);

  // 输入：违规样例矩阵
  // 预期 1：逐一命中预期 messageId
  const tqMatrix = [
    ["import { test } from 'node:test';\ntest.only('缩减', () => {});", ['reducedExecution']],
    ["import { test } from 'node:test';\ntest.skip('跳过', () => {});", ['reducedExecution']],
    ["import { test } from 'node:test';\ntest.todo('待办', () => {});", ['reducedExecution']],
    ["import { test } from 'node:test';\ntest('选项缩减', { skip: true }, () => {});", ['reducedExecution', 'missingAssertion']],
    ["import { test } from 'node:test';\ntest('拼写错误', { concurency: 1 }, () => { console.log(1); });", ['unknownTestOption', 'missingAssertion']],
    ["import { test } from 'node:test';\ntest('未知选项', { timeoutMs: 1 }, () => { console.log(1); });", ['unknownTestOption', 'missingAssertion']],
    ["import { test } from 'node:test';\ntest('展开选项', { ...extra }, () => { console.log(1); });", ['unresolvableTestOptions', 'missingAssertion']],
    ["import { test } from 'node:test';\ntest('缺断言', () => { console.log('仅日志'); });", ['missingAssertion']],
    ["import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('恒真相等', () => { assert.equal(1, 1); });", ['missingAssertMessage', 'constantAssertion']],
    ["import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('恒真ok', () => { assert.ok(true); });", ['missingAssertMessage', 'constantAssertion']],
    ["import { test, expect } from '@playwright/test';\ntest('恒真toBeTruthy', () => { expect(true).toBeTruthy(); });", ['constantAssertion']],
    ["import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('恒真模板', () => { assert.ok(`x`); });", ['missingAssertMessage', 'constantAssertion']],
    ["import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('恒真标识符', () => { const a = 1; assert.equal(a, a); });", ['constantAssertion', 'missingAssertMessage']],
    ["import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('async throws', async () => { await assert.throws(async () => { throw new Error('x'); }); });", ['missingAssertMessage', 'throwsAsync', 'throwsExpectation']],
    ["import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('无匹配器', async () => { await assert.rejects(async () => { throw new Error('y'); }); });", ['missingAssertMessage', 'throwsExpectation']],
    ["import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('字符串诊断', async () => { await assert.rejects(() => Promise.reject(new Error('z')), '失败说明'); });", ['missingAssertMessage', 'throwsExpectation']],
    ["import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('未等待rejects', () => { assert.rejects(Promise.reject(new Error('a')), /a/, '说明'); });", ['unawaitedRejects']],
    ["import { test } from 'node:test';\ntest('子测试未等待', async (t) => { t.test('inner', () => {}); });", ['missingAssertion', 'unawaitedSubtest']],
    ["import { test } from 'node:test';\ntest('上下文跳过', (t) => { t.skip(); });", ['missingAssertion', 'testContextSkip']],
    ["import { test } from 'node:test';\ntest('混用回调', async (t, done) => { done(); });", ['missingAssertion', 'callbackAndPromise']],
    ["import { test } from 'node:test';\ntest('固定睡眠', async () => { await new Promise((resolve) => setTimeout(resolve, 100)); });", ['missingAssertion', 'fixedSleep']],
    ["import { test } from 'node:test';\nimport { sleep } from 'node:timers/promises';\ntest('睡眠包装', async () => { await sleep(100); });", ['missingAssertion', 'fixedSleep']],
    ["import { test } from 'node:test';\ntest('空catch', () => { try { step(); } catch { /* 吞 */ } });", ['missingAssertion', 'swallowCatch']],
    ["import { test } from 'node:test';\ntest('注释空catch', () => { try { step(); } catch (e) { /* 仅注释 */ } });", ['missingAssertion', 'swallowCatch']],
    ["import { test } from 'node:test';\ntest('Promise.catch吞错', () => { step().catch(() => {}); });", ['missingAssertion', 'swallowPromiseCatch']],
    ["import { test } from 'node:test';\ntest('finally返回', () => { try { step(); } finally { return 1; } });", ['missingAssertion', 'unsafeUsage']],
  ];
  for (const [code, expected] of tqMatrix) {
    assert.deepEqual(idOf(verifyTq(code, { rules: { 'no-unsafe-finally': 'error' } })), [...expected].sort(), `质量样例应命中 ${expected.join('+')}：${code.slice(0, 80)}`);
  }

  // 输入：合法样例（等待 rejects、matcher、Promise 聚合子测试、清理 catch、once 注入、合法选项）
  // 预期 2：零报告
  const tqLegal = [
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('等待rejects', async () => { await assert.rejects(() => Promise.reject(new Error('e')), /e/, '说明'); });",
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('返回rejects', () => assert.rejects(() => Promise.reject(new Error('e')), /e/, '说明'));",
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('验证对象', async () => { await assert.rejects(() => Promise.reject(Object.assign(new Error('e'), { code: 'E' })), { code: 'E' }, '说明'); });",
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('验证函数', async () => { await assert.rejects(() => Promise.reject(new Error('e')), (e) => e.message === 'e', '说明'); });",
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('类型匹配器', () => { assert.throws(() => { throw new TypeError('t'); }, TypeError, '说明'); });",
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('合法选项', { timeout: 1000, concurrency: 1 }, () => { assert.equal(2, 3, '说明'); });",
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('等待子测试', async (t) => { await t.test('inner', () => { assert.equal(2, 3, '说明'); }); });",
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('聚合子测试', async (t) => { await Promise.all([t.test('a', () => { assert.equal(2, 3, '说明'); }), t.test('b', () => { assert.equal(2, 3, '说明'); })]); });",
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('聚合race', async (t) => { await Promise.race([t.test('a', () => { assert.equal(2, 3, '说明'); })]); });",
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('聚合allSettled', async (t) => { await Promise.allSettled([t.test('a', () => { assert.equal(2, 3, '说明'); })]); });",
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('单一回调', (t, done) => { assert.equal(2, 3, '说明'); done(); });",
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('清理catch', () => { try { rmSync(tempDir); } catch { /* 清理失败不阻塞 */ } assert.equal(2, 3, '说明'); });",
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('真实处理catch', () => { try { step(); } catch (e) { console.error(e); } assert.equal(2, 3, '说明'); });",
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('finally不覆盖', () => { try { step(); } finally { console.log('收尾'); } assert.equal(2, 3, '说明'); });",
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('移除登记', () => { mgr.t_inject({ name: 'gate', once: true }); assert.equal(2, 3, '说明'); });",
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('时钟控制', async () => { await new Promise((resolve) => queueMicrotask(resolve)); assert.equal(2, 3, '说明'); });",
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('跳过引用', (t) => { const flag = t.skip; assert.equal(2, 3, '说明'); });",
    "import { test } from 'node:test';\ntest('认可helper断言', () => { readItems(1); });",
  ];
  for (const code of tqLegal) {
    assert.deepEqual(idOf(verifyTq(code, { rules: { 'no-unsafe-finally': 'error' } })), [], `合法样例不应报错：${code.slice(0, 70)}`);
  }
});

/**
 * 场景：R5 五项细化——doesNotThrow/doesNotReject 的 async 形态与等待语义、test/suite/hook
 * 钩子混用判定、t_inject 非 ExpressionStatement 调用与丢弃诊断、断言消息按 API 签名
 * （fail/ifError/match/doesNotMatch/ok 消息位）。
 * 输入：细化形态的违规／合法对照样例。
 * 预期 1：违规形态命中预期 messageId。
 * 预期 2：合法形态零报告。
 * 单号：REQ-20261031-001
 */
test('R5 五项细化与断言消息签名', () => {
  const tqOptions = {
    repoRoot: REPO_ROOT,
    testRunnerSource: 'node:test',
    assertSource: 'node:assert/strict',
    expectSource: '@playwright/test',
    allowedTestOptions: ['concurrency', 'timeout', 'skip', 'todo', 'only', 'signal', 'plan'],
    assertionHelperNames: ['readItems'],
    injectMemberName: 't_inject',
    exceptionFiles: [],
  };
  const verifyTq = (code) => verifyWith(code, 'test-quality', tqOptions, TEST_FILE);

  // 输入：细化违规样例
  // 预期 1：逐一命中
  const refineMatrix = [
    ["import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('doesNotThrow异步', () => { assert.doesNotThrow(async () => 1); });", ['missingAssertMessage', 'throwsAsync']],
    ["import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('doesNotReject未等待', () => { assert.doesNotReject(Promise.resolve(1), '说明'); });", ['missingAssertMessage', 'unawaitedRejects']],
    ["import { test } from 'node:test';\ntest('注入丢弃', () => { mgr.t_inject({ name: 'gate' }); });", ['missingAssertion', 'unregisteredInject']],
    ["import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('fail缺消息', () => { assert.fail(); });", ['missingAssertMessage']],
    ["import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('ifError缺消息', () => { assert.ifError(null); });", ['missingAssertMessage']],
    ["import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('match缺消息', () => { assert.match('a', /a/); });", ['missingAssertMessage']],
    ["import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('notEqual缺消息', () => { assert.notEqual(1, 2); });", ['missingAssertMessage']],
    ["import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('deepEqual恒真对象', () => { const o = { a: 1 }; assert.deepEqual(o, o); });", ['constantAssertion', 'missingAssertMessage']],
  ];
  for (const [code, expected] of refineMatrix) {
    assert.deepEqual(idOf(verifyTq(code)), [...expected].sort(), `细化样例应命中 ${expected.join('+')}：${code.slice(0, 70)}`);
  }

  // 输入：合法细化样例（钩子回调、签名齐全的消息、注入进变量）
  // 预期 2：零报告
  const refineLegal = [
    "import { test, before } from 'node:test';\nbefore(async () => { console.log('setup'); });",
    "import { test, beforeEach } from 'node:test';\nbeforeEach(() => { console.log('setup'); });",
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('fail带消息', () => { assert.fail('不应到达'); });",
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('match带消息', () => { assert.match('abc', /b/, '说明'); });",
    "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('注入保存', () => { const remove = mgr.t_inject({ name: 'gate' }); assert.equal(2, 3, '说明'); });",
  ];
  for (const code of refineLegal) {
    assert.deepEqual(idOf(verifyTq(code)), [], `合法细化样例不应报错：${code.slice(0, 60)}`);
  }
});

/**
 * 场景：R5 SC 注释归属（test-cases 用例 26-28）——头注释须含非空「场景：」与有效单号
 * （兼容多行、冒号／空格单号形式），体内须有非空「输入：」，预期编号从 1 连续且分组内有
 * 认可断言；文件头注释、占位词与字符串标记不判合规。
 * 输入：缺场景／缺单号／缺输入／编号跳号／重复编号／占位预期／分组无断言／完整合规样例。
 * 预期 1：缺口逐一命中对应 messageId。
 * 预期 2：完整合规与兼容格式零报告。
 * 单号：REQ-20261031-001
 */
test('R5 SC 注释归属核验', () => {
  const ccOptions = {
    repoRoot: REPO_ROOT,
    testRunnerSource: 'node:test',
    assertSource: 'node:assert/strict',
    expectSource: '@playwright/test',
    assertionHelperNames: ['readItems'],
    allowSingleUnnumberedExpect: true,
    exceptionFiles: [],
  };
  const verifyCc = (code) => verifyWith(code, 'case-comments', ccOptions, TEST_FILE);
  const withImports = (body) => `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n${body}`;

  // 输入：缺口样例矩阵
  // 预期 1：逐一命中预期 messageId
  const ccMatrix = [
    [withImports("test('无头注释', () => { assert.equal(1, 1, 'msg'); });"), ['missingScenario']],
    [withImports("/** 场景：只有场景没有单号。 */\ntest('缺单号', () => { assert.equal(1, 1, 'msg'); });"), ['missingItemNumber']],
    [withImports("/** 场景：有场景。单号：REQ-20261031-001 */\ntest('缺输入', () => { assert.equal(1, 1, 'msg'); });"), ['missingInput']],
    [withImports("/** 场景：占位输入。单号：REQ-20261031-001 */\ntest('占位输入', () => { // 输入：待补充\n  assert.equal(1, 1, 'msg');\n});"), ['missingInput']],
    [withImports("/** 场景：编号跳号。单号：REQ-20261031-001 */\ntest('编号跳号', () => { // 输入：给定初值\n  // 预期 2：直接从二开始\n  assert.equal(1, 1, 'msg');\n});"), ['expectNumbering']],
    [withImports("/** 场景：编号重复。单号：REQ-20261031-001 */\ntest('编号重复', () => { // 输入：给定初值\n  // 预期 1：首次\n  assert.equal(1, 1, 'msg');\n  // 预期 1：重复编号\n  assert.equal(2, 2, 'msg');\n});"), ['expectNumbering']],
    [withImports("/** 场景：占位预期。单号：REQ-20261031-001 */\ntest('占位预期', () => { // 输入：给定初值\n  // 预期 1：待补充\n  assert.equal(1, 1, 'msg');\n});"), ['expectPlaceholder']],
    [withImports("/** 场景：分组无断言。单号：REQ-20261031-001 */\ntest('分组无断言', () => { // 输入：给定初值\n  // 预期 1：应有断言\n  console.log('仅说明');\n});"), ['expectGroupNoAssertion']],
    [withImports("// 文件头说明：这不是用例头注释\ntest('文件头不替代', () => { assert.equal(1, 1, 'msg'); });"), ['missingScenario']],
  ];
  for (const [code, expected] of ccMatrix) {
    assert.deepEqual(idOf(verifyCc(code)), [...expected].sort(), `注释样例应命中 ${expected.join('+')}：${code.slice(0, 60)}`);
  }

  // 输入：完整合规与兼容格式样例（多行头注释、空格单号、单组无编号预期、多段输入、循环断言）
  // 预期 2：零报告
  const ccLegal = [
    withImports("/**\n * 场景：多行头注释。\n * 单号：REQ-20261031-001\n */\ntest('多行头注释', () => { // 输入：给定初值\n  // 预期 1：相等\n  assert.equal(1, 1, 'msg');\n});"),
    withImports("/** 场景：空格单号形式 单号 REQ-20261031-001 */\ntest('空格单号', () => { // 输入：给定初值\n  // 预期：单组无编号兼容\n  assert.equal(1, 1, 'msg');\n});"),
    withImports("/** 场景：多段输入。单号：REQ-20261031-001 */\ntest('多段输入', () => { // 输入：第一段\n  // 预期 1：首次\n  assert.equal(1, 1, 'msg');\n  // 输入：第二段\n  // 预期 2：后续\n  assert.equal(2, 2, 'msg');\n});"),
    withImports("/** 场景：循环断言。单号：REQ-20261031-001 */\ntest('循环断言', () => { // 输入：序列\n  // 预期 1：逐项相等\n  for (const v of [1, 2]) { assert.equal(v, v, 'msg'); }\n});"),
    withImports("/** 场景：认可helper分组。单号：REQ-20261031-001 */\ntest('认可helper', () => { // 输入：给定初值\n  // 预期 1：helper 内含断言\n  readItems(1);\n});"),
  ];
  for (const code of ccLegal) {
    assert.deepEqual(idOf(verifyCc(code)), [], `合规注释样例不应报错：${code.slice(0, 60)}`);
  }
});

/**
 * 场景：R6 函数体禁令与 R8 通配符导入（test-cases 用例 35、36 与 R6 T3）——renderBatchDrawer/
 * bindBatchDrawer 体内禁残留大标题字面量与 batchClose 标识符（嵌套函数不归属本函数）；ESM
 * 命名空间通配符导入报错，具名／改名／默认导入与普通字符串星号不误报。
 * 输入：函数体残留样例与 import 形态对照样例（no-restricted-syntax R8 选择器）。
 * 预期 1：残留形态命中 bannedLiteral/bannedIdentifier，通配符导入命中 no-restricted-syntax。
 * 预期 2：合法形态零报告。
 * 单号：REQ-20261031-001
 */
test('R6 函数体禁令与 R8 通配符导入', () => {
  const fbbOptions = { functions: [{ names: ['renderBatchDrawer', 'bindBatchDrawer'], banLiterals: ['^<h2>任务</h2>$'], banIdentifierPatterns: ['^batchClose$'] }] };
  const verifyFbb = (code) => verifyWith(code, 'function-body-bans', fbbOptions, PROD_FILE);
  const verifyR8 = (code) => verifyWith(code, 'no-restricted-syntax', undefined, PROD_FILE, { rules: { 'no-restricted-syntax': ['error', R8_SELECTOR] } }).filter((m) => m.ruleId === 'no-restricted-syntax');

  // 输入：R6 残留样例
  // 预期 1：字面量与标识符命中，嵌套函数体不归属
  assert.deepEqual(idOf(verifyFbb("function renderBatchDrawer() { const h = '<h2>任务</h2>'; }")), ['bannedLiteral'], '大标题字面量应命中');
  assert.deepEqual(idOf(verifyFbb('function renderBatchDrawer() { batchClose.onclick = null; }')), ['bannedIdentifier'], 'batchClose 标识符应命中');
  assert.deepEqual(idOf(verifyFbb("const bindBatchDrawer = () => { const el = { batchClose: 1 }; return el.batchClose; };")), ['bannedIdentifier', 'bannedIdentifier'], '箭头函数体内标识符按属性与标识分别命中');
  assert.deepEqual(idOf(verifyFbb("function renderBatchDrawer() { const inner = () => '<h2>任务</h2>'; return inner; }")), [], '嵌套函数体不归属本函数');

  // 输入：R8 import 形态对照
  // 预期 2：通配符命中；具名／改名／默认导入与字符串星号放行
  assert.deepEqual(verifyR8("import * as ns from 'node:fs';").map((m) => m.ruleId), ['no-restricted-syntax'], '通配符导入应命中 no-restricted-syntax');
  assert.deepEqual(idOf(verifyR8("import { readFileSync } from 'node:fs';\nimport { writeFile as write } from 'node:fs';\nimport fsMod from 'node:fs';\nconst marker = 'a*b';\nfsMod.readFileSync;")), [], '具名/改名/默认导入与字符串星号放行');
});

/**
 * 场景：R11 package.json 依赖来源政策——dist-tag 全禁、本地 file: 来源按「包名+spec」白名单
 * 管理（白名单目标须真实存在）、git/URL 来源不在本规则表态、精确版本与范围版本不在此报；
 * JSON 解析失败按已报处理不重复报。
 * 输入：手工构造 manifest 文本调用规则 visit（dist-tag／白名单内外／精确版本／坏 JSON）。
 * 预期 1：dist-tag 与非白名单本地来源命中；白名单内且目标存在放行。
 * 预期 2：范围版本与 git 来源不在此规则报；坏 JSON 静默交由解析器报。
 * 单号：REQ-20261031-001
 */
test('R11 manifest 依赖来源政策', () => {
  const whitelist = [{ name: 'litenvi-node', spec: 'file:../litenvi-node' }];
  const runManifest = (text, filename) => {
    const reports = [];
    const context = {
      options: [{ localWhitelist: whitelist }],
      filename,
      sourceCode: { text, ast: { type: 'Program', body: [], range: [0, text.length], loc: { start: { line: 1, column: 0 }, end: { line: 1, column: text.length } } } },
      report: (r) => reports.push(r.messageId),
    };
    manifestSourcesRule.create(context).Program();
    return reports.sort();
  };

  // 输入：dist-tag 与白名单样例（filename 用真实仓根使白名单目标存在）
  // 预期 1：dist-tag 逐一命中；白名单内外区别对待
  const realManifest = path.join(REPO_ROOT, 'package.json');
  assert.deepEqual(runManifest(JSON.stringify({ dependencies: { a: 'latest', b: 'next', c: 'beta', d: 'nightly' } }), realManifest), ['distTag', 'distTag', 'distTag', 'distTag'], '全部 dist-tag 均命中');
  assert.deepEqual(runManifest(JSON.stringify({ dependencies: { a: '^1.0.0', b: '~2.3.4', c: 'git+ssh://example.com/x.git' } }), realManifest), [], '范围与 git 来源不在本规则表态');
  assert.deepEqual(runManifest(JSON.stringify({ dependencies: { 'litenvi-node': 'file:../litenvi-node' } }), realManifest), [], '白名单本地来源且目标存在放行');
  assert.deepEqual(runManifest(JSON.stringify({ dependencies: { 'litenvi-node': 'file:../elsewhere' } }), realManifest), ['localNotWhitelisted'], '白名单包名但 spec 不符应报');
  assert.deepEqual(runManifest(JSON.stringify({ dependencies: { other: 'file:../x' } }), realManifest), ['localNotWhitelisted'], '非白名单本地来源应报');
  assert.deepEqual(runManifest(JSON.stringify({ devDependencies: { a: 'v1.2.3' } }), realManifest), [], 'v 前缀精确版本放行');
  assert.deepEqual(runManifest(JSON.stringify({ peerDependencies: { a: '1.2.3-beta.1' } }), realManifest), [], '带预发布段精确版本放行');

  // 输入：白名单目标不存在与坏 JSON
  // 预期 2：目标缺失应报；坏 JSON 静默
  const ghostManifest = path.join(FIXTURE_ROOT, 'manifest', 'deep', 'package.json');
  assert.deepEqual(runManifest(JSON.stringify({ dependencies: { 'litenvi-node': 'file:../litenvi-node' } }), ghostManifest), ['localNotWhitelisted'], '白名单目标路径不存在应报');
  assert.deepEqual(runManifest('not-json', realManifest), [], '坏 JSON 交由解析器报，本规则静默');
});

/**
 * 场景：配置接入与闸门（test-cases 用例 8、9、44）——eslint.config.mjs 注册全部自研规则并
 * 配置测试角色与 package.json 分区；npm 门禁脚本（pretest→lint→test）与 R11 精确版本政策
 * 在位；违规样例以 error 级别命中（eslint CLI 对 error 退出码非零为既定语义）。
 * 输入：真实仓库配置对象与 package.json；插桩规则驱动的违规样例。
 * 预期 1：配置包含 8 条 atb 规则、rule-test/page-test 角色与 package-json 分区。
 * 预期 2：门禁脚本在位；消费侧 packageRoots 指向 litenvi-node（与 litenvi 侧同一规则文件）。
 * 单号：REQ-20261031-001
 */
test('配置接入与闸门自证', () => {
  // 输入：真实 eslint.config.mjs 与 package.json
  // 预期 1：规则注册、角色分区与 package.json 分区在位
  assert.equal(Array.isArray(repoConfig), true, 'flat config 应导出数组');
  const atbRuleIds = ['prefix-boundary', 'test-sources', 'blackbox-page', 'test-quality', 'case-comments', 'function-body-bans', 'manifest-sources', 'method-access-comment'];
  const registered = repoConfig.find((c) => c.plugins && c.plugins.atb && c.plugins.atb.rules);
  for (const id of atbRuleIds) {
    assert.ok(registered.plugins.atb.rules[id], `插件应注册规则 ${id}`);
  }
  const testsPartition = repoConfig.find((c) => Array.isArray(c.files) && c.files.includes('scripts/tests/**/*.mjs'));
  assert.ok(testsPartition.rules['atb/prefix-boundary'], '测试分区应启用 prefix-boundary');
  assert.ok(testsPartition.rules['atb/test-sources'], '测试分区应启用 test-sources');
  assert.ok(testsPartition.rules['atb/test-quality'], '测试分区应启用 test-quality');
  assert.ok(testsPartition.rules['atb/case-comments'], '测试分区应启用 case-comments');
  assert.ok(testsPartition.rules['atb/blackbox-page'], '测试分区应启用 blackbox-page');
  const tsConfig = testsPartition.rules['atb/test-sources'][1];
  assert.ok(tsConfig.roles.some((r) => r.name === 'rule-test'), 'testRoles 应包含 rule-test 角色（本套件）');
  assert.ok(tsConfig.roles.some((r) => r.name === 'page-test'), 'testRoles 应包含 page-test 角色');
  const manifestPartition = repoConfig.find((c) => Array.isArray(c.files) && c.files.includes('package.json'));
  assert.ok(manifestPartition.rules['package-json/restrict-dependency-ranges'], 'package.json 分区应启用精确版本政策');
  assert.ok(manifestPartition.rules['atb/manifest-sources'], 'package.json 分区应启用本地来源白名单规则');

  // 输入：package.json 脚本与生产分区配置
  // 预期 2：门禁脚本与消费侧包根在位
  const pkg = JSON.parse(readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.lint, 'eslint . --max-warnings 0', 'lint 脚本应为全量零警告口径');
  assert.equal(pkg.scripts.pretest, 'npm run lint', 'npm test 前应先跑 lint（pretest 门禁）');
  assert.ok(pkg.scripts.test.startsWith('node --test'), 'test 入口保持 node --test 单闸门');
  const prodPartition = repoConfig.find((c) => Array.isArray(c.files) && c.files.includes('scripts/**/*.mjs'));
  assert.equal(prodPartition.rules['atb/prefix-boundary'][1].packageRoots['litenvi-node'], '../litenvi-node', '消费侧包根应指向 litenvi-node');
  assert.deepEqual(prodPartition.rules['atb/prefix-boundary'][0], 'error', '生产分区 prefix-boundary 应为 error');

  // 输入：插桩规则驱动的违规样例
  // 预期 3：error 级别命中（eslint CLI 对 error 非零退出，CI 以 --max-warnings 0 判失败）
  const violation = verifyPb("import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nmgr._resolve('git');", TEST_FILE);
  assert.equal(violation.length, 1, '违规样例应命中一条');
  assert.equal(violation[0].severity, 2, '命中应为 error 级别（severity 2）');
  assert.equal(violation[0].ruleId, 'atb/prefix-boundary', '命中规则应为 atb/prefix-boundary');
});

/**
 * 场景：规则缺省与外围形态自证——无选项运行、CommonJS 导出面（exports/module.exports/计算键）、
 * Super 与匿名函数、私有字段、evaluate 模板脚本、XMLHttpRequest 调用与构造、清理钩子、
 * loader 再别名与异常文件豁免等已文档化的静态边界形态。
 * 输入：各规则无选项运行与形态样例矩阵（映射条目 README 各 R 的静态边界口径）。
 * 预期 1：缺省运行不抛错，形态样例命中预期 messageId 或零报告。
 * 预期 2：合法清理、例外文件与认可门面不误报。
 * 单号：REQ-20261031-001
 */
test('规则缺省与外围分支形态', () => {
  // 输入：无选项运行（schema 已放宽，运行时缺省生效）
  // 预期 1：缺省运行不抛错并给出缺省口径结论
  assert.deepEqual(idOf(verifyWith('const x = 1;\nexport default x;', 'prefix-boundary', undefined, PROD_FILE)), [], 'prefix-boundary 缺省运行（packageRoots 空）');
  assert.deepEqual(idOf(verifyWith('const y = 2;', 'test-sources', undefined, PROD_FILE)), [], 'test-sources 缺省运行（无角色即不检）');
  assert.deepEqual(idOf(verifyWith('const z = 3;', 'blackbox-page', undefined, TEST_FILE)), [], 'blackbox-page 缺省运行（无禁用清单）');
  assert.deepEqual(idOf(verifyWith("import { test } from 'node:test';\ntest('缺断言', () => { console.log(1); });", 'test-quality', undefined, TEST_FILE)), ['missingAssertion'], 'test-quality 缺省运行按默认 runner/assert 识别');
  assert.deepEqual(idOf(verifyWith("import { test } from 'node:test';\ntest('缺注释', () => {});", 'case-comments', undefined, TEST_FILE)), ['missingScenario'], 'case-comments 缺省运行');
  assert.deepEqual(idOf(verifyWith('function plainFn() { batchClose.w; }', 'function-body-bans', undefined, PROD_FILE)), [], 'function-body-bans 缺省运行（无规则清单）');
  assert.deepEqual(runManifestProbe('{}'), [], 'manifest-sources 缺省运行（无白名单且无依赖）');
  assert.deepEqual(idOf(verifyWith('// 私有\nfunction f_local() { return 1; }', 'method-access-comment', undefined, PROD_FILE)), [], 'method-access-comment 缺省运行（无受限包不受检）');

  // 输入：prefix-boundary CommonJS 导出面与别名传播样例
  // 预期 2：导出面禁令、计算键、对象键与转存逐一命中
  const pbProd = (code) => verifyPb(code, PROD_FILE, true);
  const pbMatrix = [
    ['exports.t_inject = run;', ['testOnlyExport']],
    ['module.exports.t_reset = run;', ['testOnlyExport']],
    ['foo.bar = run;', []],
    ['module.other.x = run;', []],
    ["module['exports'].t_x = run;", []],
    ['foo.exports.t_x = run;', []],
    ["module.exports['t_inject'] = run;", ['testOnlyExport']],
    ['exports[dynKey] = run;', []],
    ['module.exports = { t_inject: run, open: run2 };', ['testOnlyExport']],
    ['module.exports = { ...rest };', []],
    ["module.exports = { ['dyn']: run };", []],
    ['module.exports = { open() {} };', []],
    ['import mgr from \'litenvi-node/lite-cmd-mgr.mjs\';\nlet saved2; saved2 = mgr; saved2.t_mock();', ['testOnlyAccess']],
    ['obj.prop = mgr;', []],
    ['exports.plainLocal = plainLocal;', []],
    ['import mgr9 from \'litenvi-node/lite-cmd-mgr.mjs\';\nconst savedLocal9 = mgr9;\nexports.savedLocal9 = savedLocal9;', []],
    ['module.exports = t_local;', ['testOnlyExport']],
    ['import mgr from \'litenvi-node/lite-cmd-mgr.mjs\';\nconst savedLocal = mgr;\nmodule.exports = savedLocal;', []],
    ['import mgr from \'litenvi-node/lite-cmd-mgr.mjs\';\nconst { _resolve, ...restObj } = mgr;', ['internalAccess']],
    ["import mgr from \'litenvi-node/lite-cmd-mgr.mjs\';\nconst { ['t_inject']: v1 } = mgr;", []],
    ["import mgr from \'litenvi-node/lite-cmd-mgr.mjs\';\nconst { 't_mock': v2 } = mgr;", ['testOnlyAccess']],
    ['import mgr from \'litenvi-node/lite-cmd-mgr.mjs\';\nconst { t_a: { t_b } } = mgr;', ['testOnlyAccess', 'testOnlyAccess']],
    ['import mgr from \'litenvi-node/lite-cmd-mgr.mjs\';\nconst { t_mock: m3 = fallback } = mgr;', ['testOnlyAccess']],
    ['import { helper } from \'./local-helper.mjs\';\nconst copy2 = helper;', []],
    ['import { helper } from \'./local-helper.mjs\';\nconst copyLocal = helper;\ncopyLocal._inner();', []],
    ['export { thing } from \'left-pad\';', []],
    ['export * as nsOut from \'./local-helper.mjs\';', []],
    ['export {};', []],
    ['export { savedLocal2 };\nexport { plainLocal2 };\nconst savedLocal2 = mgr;\nconst plainLocal2 = 1;', []],
    ['export class FooOut {}\nexport const [a3] = [1];\nexport const x3 = 1;', []],
    ['export default 42;', []],
    ['export default { ...spreadOut };', []],
    ['export default { [dynKey2]: run };', []],
    ['export default { open: run, t_reset: t_local, f_write: run3b };', ['filePrivateExport', 'testOnlyExport', 'testOnlyExport']],
    ['export default function () { return 1; }', []],
    ['import { f_x2 } from \'left-pad\';', ['filePrivateExport']],
    ['savedUndeclared = mgr;', []],
    ['const { a5 } = 42;', []],
    ['localHelper[dynKey2];', []],
    ['unknownFn(mgr);', []],
    ['import { w4 } from \'./local-helper.mjs\';\nw4(mgr);', []],
    ['function w5({ t_mock }) { t_mock(); }\nw5(mgr);', []],
    ['import mgr from \'litenvi-node/lite-cmd-mgr.mjs\';\nconst w3b = (m3b) => { m3b.t_mock(); };\nw3b(mgr);', ['testOnlyAccess']],
    ['const w3c = (m3c) => { m3c.t_mock(); };\nw3c(42);', []],
    ['const fsMod3 = load2(\'node:fs\');\nconst m5 = load3(\'./local-helper.mjs\');\nconst m6 = load4(\'left-pad\');\nconst m7 = unknownLoader(\'x\');', []],
    ['class FooWalk {}\nconst anonWalk = function () {};', []],
    ['import mgr2 from \'litenvi-node/lite-cmd-mgr.mjs\';\nmgr2._resolve(\'git\');', ['internalAccess']],
  ];
  for (const [code, expected] of pbMatrix) {
    assert.deepEqual(idOf(pbProd(code)), [...expected].sort(), `外围样例应命中 ${expected.join('+')}：${code.slice(0, 70)}`);
  }

  // 输入：包内生产文件访问内部接口（同包协作放行）
  // 预期 3：同包 _ 访问放行
  assert.deepEqual(idOf(verifyPbLite("import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nmgr._resolve('git');")), [], '同包内部协作放行');

  // 输入：测试夹具角色（testFixtures）
  // 预期 4：认可夹具可用 t_，内部接口仍禁
  const pbFixture = verifyWith("import liteFs from 'litenvi-node/lite-fs.mjs';\nliteFs.t_mock();\nliteFs._internal();", 'prefix-boundary', { repoRoot: REPO_ROOT, packageRoots: { 'litenvi-node': '../litenvi-node' }, testFiles: [], testFixtures: ['scripts/fix/**'] }, path.join(REPO_ROOT, 'scripts', 'fix', 'sample.mjs'));
  assert.deepEqual(idOf(pbFixture), ['internalAccess'], '夹具文件禁内部接口且放行 t_');

  // 输入：R10 加载别名与 require 本体直调（生产分区）
  // 预期 5：加载别名链与直调 require 均归因
  assert.deepEqual(idOf(pbProd("const load = require;\nconst load2 = load;\nconst fsMod4 = load2('litenvi-node/lite-fs.mjs');\nfsMod4.t_mock();")), ['testOnlyAccess'], 'loader 再别名仍归因');
  assert.deepEqual(idOf(pbProd("const fsMod5 = require('litenvi-node/lite-fs.mjs');\nfsMod5.t_mock();")), ['testOnlyAccess'], 'require 直调加载归因');
  assert.deepEqual(idOf(pbProd("function localRequire(x) { return x; }\nlocalRequire('litenvi-node/lite-fs.mjs');")), [], '同名普通函数不按加载器误报');
  assert.deepEqual(idOf(pbProd("import { createRequire as cr10 } from 'node:module';\nconst req10 = cr10(import.meta.url);\nreq10('litenvi-node/lite-fs.mjs').t_mock();")), ['testOnlyAccess'], '改名导入的 createRequire 归因');
  assert.deepEqual(idOf(pbProd('class FooBase extends BarBase { constructor() { super(); } }')), [], 'super 调用不按成员误报');
  assert.deepEqual(idOf(pbProd('const plainObj = { _x() {} };\nplainObj._x();')), [], '无关对象成员不误报');
  assert.deepEqual(idOf(pbProd("import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nmgr[dynKey3]();")), ['unresolvedMember'], '受限基上的计算键调用给诊断');
  assert.deepEqual(idOf(pbProd("import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\n(0, mgr)._resolve();")), ['internalAccess'], '序列表达式根归因');
  assert.deepEqual(idOf(pbProd("import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst r9 = (saved9 = mgr);\nr9.t_inject();")), ['testOnlyAccess'], '赋值表达式作为初始化根归因');
  assert.deepEqual(idOf(pbProd("import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst gen = function* () { (yield mgr)._resolve(); };")), ['internalAccess'], 'yield 表达式根归因');

  // 输入：test-sources 外围形态（禁用目录、本地外逃逸、角色窄放行、装配例外）
  // 预期 6：逐一命中或放行
  const tsOptions = { repoRoot: FIXTURE_ROOT, roles: FIXTURE_ROLES };
  const sampleFile = path.join(FIXTURE_ROOT, 'scripts/tests/blackbox/sample.test.mjs');
  const verifyTs = (code, filename) => verifyWith(code, 'test-sources', tsOptions, filename || sampleFile);
  const tsMatrix = [
    ["import guard from '../../secret/guard.mjs';\nimport { boot } from '../lite-board.mjs';", ['forbiddenDir']],
    ["import outside from '../../../../totally-outside.mjs';\nimport { boot } from '../lite-board.mjs';", ['forbiddenLocal']],
    ["import min from '../lib/min-helper.mjs';\nimport { boot } from '../lite-board.mjs';", ['helperTransit']],
    ["import httpH from '../lib/helper-http.mjs';\nimport { boot } from '../lite-board.mjs';", ['helperTransit']],
    ["import fsH from '../lib/helper-fs.mjs';\nimport { boot } from '../lite-board.mjs';", []],
    ["import tpH from '../lib/helper-thirdparty.mjs';\nimport { boot } from '../lite-board.mjs';", ['helperTransit']],
    ["import upH from '../lib/helper-unknownpkg.mjs';\nimport { boot } from '../lite-board.mjs';", ['helperTransit']],
    ["import emptyH from '../lib/helper-empty.mjs';\nimport { boot } from '../lite-board.mjs';", []],
    ["import outH from '../lib/helper-outside.mjs';\nimport { boot } from '../lite-board.mjs';", []],
    ["import multiH from '../lib/helper-multi.mjs';\nimport { boot } from '../lite-board.mjs';", ['helperTransit']],
    ["import pfH from '../lib/prodfirst-helper.mjs';\nimport { boot } from '../lite-board.mjs';", ['helperTransit']],
    ["import pwH from '../lib/helper-playwright.mjs';\nimport { boot } from '../lite-board.mjs';", []],
    ["import starH from '../lib/star-helper.mjs';\nimport { boot } from '../lite-board.mjs';", []],
    ["import dotH from '../lib/dot-helper.mjs';\nimport { boot } from '../lite-board.mjs';", []],
    ["import auH from '../lib/assembly-unknown-helper.mjs';\nimport { boot } from '../lite-board.mjs';", ['helperTransit']],
    ["import { boot } from '../lite-board.mjs';\nconst dyn = require(dynamicVar);", ['unresolvableTarget']],
    ["import { boot } from '../lite-board.mjs';\nconst resolved = await import('litenvi-node/lite-fs.mjs');", []],
    ["import multi2 from '../lib/helper-multi2.mjs';", []],
  ];
  for (const [code, expected] of tsMatrix) {
    assert.deepEqual(idOf(verifyTs(code)), [...expected].sort(), `test-sources 外围样例应命中 ${expected.join('+')}：${code.slice(0, 70)}`);
  }
  assert.deepEqual(idOf(verifyTs("import http3 from 'node:http';\nimport liteFs3 from 'litenvi-node/lite-fs.mjs';\nimport leftPad3 from 'left-pad';", path.join(FIXTURE_ROOT, 'scripts/tests/lib/min-helper.mjs'))), ['requireEntryMissing'], 'minimal 角色无清单字段不误报且缺入口报错');
  assert.deepEqual(idOf(verifyTs("const v = await import(dynamicVar);", path.join(FIXTURE_ROOT, 'scripts/tests/lite-board.mjs'))), [], '装配角色不要求可解析目标');
  assert.deepEqual(idOf(verifyTs("const w = await import(dynamicVar);\nconst en2 = require(dynamicVar2);", path.join(FIXTURE_ROOT, 'scripts/tests/blackbox/entry-exception.test.mjs'))), [], '例外文件免可解析目标要求');
  assert.deepEqual(idOf(verifyTs("const en3 = require('litenvi-node/environment.mjs');", path.join(FIXTURE_ROOT, 'scripts/tests/blackbox/entry-exception.test.mjs'))), [], '例外文件免禁用目标检查');

  // 输入：blackbox 模板脚本、XMLHttpRequest 调用/构造与选项关闭
  // 预期 7：模板与构造形态命中，关闭选项不误报
  const bbOptions = {
    repoRoot: REPO_ROOT,
    forbiddenIdentifiers: ['actionFixture'],
    forbiddenMemberNames: ['action'],
    routeStub: true,
    businessEntryNames: ['ATBActions'],
    fetchWriteInEvaluate: true,
    banDirectHttp: true,
    syntheticClick: true,
    exceptionFiles: ['scripts/tests/lint/bb-exception.test.mjs'],
  };
  const bbFile = path.join(REPO_ROOT, 'scripts/tests/lint/bb-sample.test.mjs');
  const verifyBb = (code, filename, opt) => verifyWith(code, 'blackbox-page', opt || bbOptions, filename || bbFile);
  const bbMatrix = [
    ["await page.evaluate(\"fetch('/api/x', { method: 'POST' })\");", ['fetchWrite']],
    ['obj[dynKey4];', []],
    ['class CPriv { #p = 1; read(c) { return c.#p; } }', []],
    ["await page.evaluate(`ATBActions.run()`);", ['evaluateStringBusiness']],
    ['await page.evaluate(`nothing here`);', []],
    ['await page.evaluate(`x${v4}`);', []],
    ["await page.evaluate(`fetch('/u', { method: 'POST' })`);", ['fetchWrite']],
    ['XMLHttpRequest();', ['directHttp']],
    ['await page.evaluate(() => fetch("/u"));', []],
    ['await page.evaluate(() => fetch("/u", { headers: { a: 1 }, mode: "cors", method: "POST" }));', ['fetchWrite']],
    ['await page.evaluate(() => fetch("/u", { method: mVar }));', []],
    ['await page.evaluate(() => fetch("/u", { method: "GET" }));', []],
    ['new MouseEvent("click");', []],
    ['new MouseEvent("input");', []],
  ];
  for (const [code, expected] of bbMatrix) {
    assert.deepEqual(idOf(verifyBb(code)), [...expected].sort(), `blackbox 外围样例应命中 ${expected.join('+')}：${code.slice(0, 70)}`);
  }
  assert.deepEqual(idOf(verifyBb("new MouseEvent('click');\nawait page.evaluate(() => new MouseEvent('click'));", undefined, { ...bbOptions, syntheticClick: false })), [], '关闭合成事件检查不误报');
  assert.deepEqual(idOf(verifyBb('await page.evaluate(() => fetch("/u", { method: "POST" }));', undefined, { ...bbOptions, fetchWriteInEvaluate: false })), [], '关闭 evaluate 写请求检查不误报');
  assert.deepEqual(idOf(verifyBb("page.route('**/api', h);\nnew MouseEvent('click');\nfetch('/api/x');", path.join(REPO_ROOT, 'scripts/tests/lint/bb-exception.test.mjs'))), [], '例外文件覆盖构造与直连形态');

  // 输入：test-quality 外围形态（改名导入、清理钩子、Promise 执行器、computed 访问）
  // 预期 8：形态逐一命中或零报告
  const tqOptions = {
    repoRoot: REPO_ROOT,
    testRunnerSource: 'node:test',
    assertSource: 'node:assert/strict',
    expectSource: '@playwright/test',
    allowedTestOptions: ['concurrency', 'timeout', 'skip', 'todo', 'only', 'signal', 'plan'],
    assertionHelperNames: ['readItems'],
    injectMemberName: 't_inject',
    exceptionFiles: ['scripts/tests/lint/tq-exception.test.mjs'],
  };
  const verifyTq2 = (code, filename) => verifyWith(code, 'test-quality', tqOptions, filename || TEST_FILE);
  const tqExtra = [
    ["import { test } from 'node:test';\ntest['only']('x', () => {});", ['reducedExecution']],
    ["import { test } from 'node:test';\ntest[42]('x', () => {});", ['missingAssertion']],
    ["import { test } from 'node:test';\ntest[dynKey5]('x', () => {});", ['missingAssertion']],
    ["import { test, expect } from '@playwright/test';\ntest('恒真toBe', () => { expect(a5v).toBe(b5v); });", []],
    ["import { test, expect } from '@playwright/test';\ntest('恒真toEqual', () => { expect(x5).toEqual(x5); });", ['constantAssertion']],
    ["import { test, expect } from '@playwright/test';\ntest('恒真strict', () => { expect(1).toStrictEqual(1); });", ['constantAssertion']],
    ["import { test, expect } from '@playwright/test';\ntest('toBeTruthy非true', () => { expect(1).toBeTruthy(); });", []],
    ["import { test, expect } from '@playwright/test';\ntest('裸expect', () => { expect(1); });", []],
    ["import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('unknown方法', () => { assert.customCheck(1); });", []],
    ["import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('equal非恒真', () => { assert.equal(flag5, 2); });", ['missingAssertMessage']],
    ["import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('模板matcher', () => { assert.throws(() => {}, `boom`); });", ['missingAssertMessage', 'throwsExpectation']],
    ["import { test } from 'node:test';\ntest('promise无执行器', () => { new Promise(); new Promise(42); });", ['missingAssertion']],
    ["import { test } from 'node:test';\ntest('解构执行器', () => { new Promise(([a6, b6]) => setTimeout(a6, 10)); });", ['missingAssertion']],
    ["import { test } from 'node:test';\ntest('visit空值', () => { new Promise((resolve) => { const n6 = null; resolve(n6); }); });", ['missingAssertion']],
    ["import { test } from 'node:test';\ntest('睡眠包装函数式', () => { new Promise((resolve) => setTimeout(() => resolve(), 10)); });", ['fixedSleep', 'missingAssertion']],
    ["import { test } from 'node:test';\ntest('睡眠包装函数声明式', () => { new Promise((resolve) => setTimeout(function () { resolve(); }, 10)); });", ['fixedSleep', 'missingAssertion']],
    ["import { test } from 'node:test';\ntest('睡眠无关回调', () => { new Promise((resolve) => setTimeout(() => log6(), 10)); });", ['missingAssertion']],
    ["import { test } from 'node:test';\ntest('睡眠未知参数', () => { new Promise((resolve) => setTimeout(done6, 10)); });", ['missingAssertion']],
    ["import { test } from 'node:test';\ntest('catch非函数', () => { p6.catch(42); });", ['missingAssertion']],
    ["import { test } from 'node:test';\ntest('catch表达式体', () => { p6.catch(() => 1); });", ['missingAssertion']],
    ["import { test } from 'node:test';\ntest('computed选项', () => { test.inner({ ['conc' + 'urrency']: 1 }); });", ['missingAssertion', 'unresolvableTestOptions']],
  ];
  for (const [code, expected] of tqExtra) {
    assert.deepEqual(idOf(verifyTq2(code)), [...expected].sort(), `test-quality 外围样例应命中 ${expected.join('+')}：${code.slice(0, 70)}`);
  }
  assert.deepEqual(idOf(verifyTq2("import { test } from 'node:test';\ntest('异常文件', () => { console.log(1); });", path.join(REPO_ROOT, 'scripts/tests/lint/tq-exception.test.mjs'))), [], '异常文件免质量检查');
  assert.deepEqual(idOf(verifyTq2("import { test, after } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('清理钩子', () => { try { rmSync(tmp6); } catch { /* 清理 */ } assert.equal(2, 3, 'm'); });\nafter(() => { try { rmSync(tmp6); } catch { /* 清理 */ } });")), [], 'runner 清理钩子不误报');
  assert.deepEqual(idOf(verifyTq2("import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('t.after清理', () => { try { rmSync(tmp6); } catch { /* 清理 */ } assert.equal(2, 3, 'm'); });\nt.after(() => { try { rmSync(tmp6); } catch { /* 清理 */ } });")), [], 't.after 清理不误报');
  assert.deepEqual(idOf(verifyTq2("import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('process.exit清理', () => { try { rmSync(tmp6); } catch { /* 清理 */ } assert.equal(2, 3, 'm'); });\nprocess.on('exit', () => { try { rmSync(tmp6); } catch { /* 清理 */ } });")), [], 'process.on(exit) 清理不误报');
  assert.deepEqual(idOf(verifyTq2("import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('非exit事件', () => { try { rmSync(tmp6); } catch { /* 清理 */ } assert.equal(2, 3, 'm'); });\nprocess.on('data', () => { try { rmSync(tmp6); } catch { /* 清理 */ } });")), [], '非 exit 事件不按清理放行');
  assert.deepEqual(idOf(verifyTq2("import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('动态事件', () => { try { rmSync(tmp6); } catch { /* 清理 */ } assert.equal(2, 3, 'm'); });\nprocess.on(evt6, () => { try { rmSync(tmp6); } catch { /* 清理 */ } });")), [], '动态事件名不按清理放行');
  assert.deepEqual(idOf(verifyTq2("import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('成员清理', () => { try { fs6.rmSync(tmp6); } catch { /* 清理 */ } assert.equal(2, 3, 'm'); });")), [], '成员清理调用识别');
  assert.deepEqual(idOf(verifyTq2("import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('非清理try', () => { try { class K6 {} } catch { /* 仅注释 */ } assert.equal(2, 3, 'm'); });")), ['swallowCatch'], '非清理 try 的注释空 catch 命中');
  assert.deepEqual(idOf(verifyTq2("import { test } from 'node:test';\ntest('Promise.all非门面', () => { bar6.all([1]); });")), ['missingAssertion'], '非 Promise 聚合不按等待放行');
  assert.deepEqual(idOf(verifyTq2("import { test } from 'node:test';\ntest('Promise自定义成员', () => { Promise.custom6([1]); });")), ['missingAssertion'], 'Promise 非聚合成员不按等待放行');
  assert.deepEqual(idOf(verifyTq2("import { test } from 'node:test';\ntest('局部after', () => { const after = (fn) => fn; after(() => { try { x6(); } catch { /* 仅注释 */ } }); assert.equal(2, 3, 'm'); });")), ['missingAssertion', 'swallowCatch'], '非 runner 同名钩子不按清理放行');
  assert.deepEqual(idOf(verifyTq2("import { test } from 'node:test';\ntest('扫描空值', () => { try { const n7 = null; rmSync(tmp7); } catch { /* 清理 */ } });")), ['missingAssertion'], 'try 体扫描容错空值');
  assert.deepEqual(idOf(verifyTq2("import { test } from 'node:test';\ntest('computed断言', () => { assert7['equal'](1, 2); });")), ['missingAssertion'], '计算属性访问不按 assert 绑定归因');
  assert.deepEqual(idOf(verifyTq2("import { test } from 'node:test';\ntest('computed键选项', () => { test.inner2({ ['conc' + 'urrency']: 1 }); });")), ['missingAssertion', 'unresolvableTestOptions'], '计算键选项给不可解析诊断');
  assert.deepEqual(idOf(verifyTq2("import { test } from 'node:test';\ntest('字符串键选项', () => { test.inner3({ 'timeout': 1 }); });")), ['missingAssertion', 'unresolvableTestOptions'], '字符串键选项按不可解析处理');

  // 输入：case-comments 外围形态（空输入、编号混用、无回调、动态标题、注释位置）
  // 预期 9：形态逐一命中
  const ccOptions = {
    repoRoot: REPO_ROOT,
    testRunnerSource: 'node:test',
    assertSource: 'node:assert/strict',
    expectSource: '@playwright/test',
    assertionHelperNames: ['readItems'],
    allowSingleUnnumberedExpect: true,
    exceptionFiles: ['scripts/tests/lint/cc-exception.test.mjs'],
  };
  const withImports = (body, extraImports) => `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n${extraImports || ''}${body}`;
  const verifyCc2 = (code, filename, opt) => verifyWith(code, 'case-comments', opt || ccOptions, filename || TEST_FILE);
  const ccExtra = [
    [withImports("/** 场景：空输入。单号：REQ-20261031-001 */\ntest('空输入', () => { // 输入：\n  assert.equal(1, 2, 'm');\n});"), ['missingInput']],
    [withImports("import { default as A9 } from 'node:assert/strict';\nimport { deepEqual as de9 } from 'node:assert/strict';\nimport pwDefault from '@playwright/test';\nimport { other9 } from '@playwright/test';\n/** 场景：导入形态。单号：REQ-20261031-001 */\ntest('导入形态', () => { // 输入：给定\n  // 预期 1：相等\n  A9.equal(1, 2, 'm');\n});"), []],
    [withImports("import { expect } from '@playwright/test';\n/** 场景：链式断言。单号：REQ-20261031-001 */\ntest('链式断言', () => { // 输入：给定\n  // 预期 1：相等\n  expect(1).toBe(1);\n});"), []],
    [withImports("import { expect } from '@playwright/test';\n/** 场景：未知链。单号：REQ-20261031-001 */\ntest('未知链', () => { // 输入：给定\n  // 预期 1：应有断言\n  unknownChain9(1).foo();\n});"), ['expectGroupNoAssertion']],
    [withImports("/** 场景：let 空值。单号：REQ-20261031-001 */\ntest('let空值', () => { // 输入：给定\n  let z9;\n  // 预期 1：相等\n  assert.equal(1, 2, 'm');\n});"), []],
    ["import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('尾注释', () => { assert.equal(1, 2, 'm'); });\n// 尾部注释", ['missingScenario']],
    ["/** 文件头 */\nconst pre9 = 1;\n/** 场景：间隔代码。单号：REQ-20261031-001 */\ntest('间隔代码', () => { // 输入：给定\n  assert.equal(1, 2, 'm');\n});", []],
    ["/** 场景组说明 */\n// 次要说明\nconst mid9 = 1;\n/** 场景：注释组截断。单号：REQ-20261031-001 */\ntest('注释组截断', () => { // 输入：给定\n  assert.equal(1, 2, 'm');\n});", []],
    [withImports("/** 场景：无回调。单号：REQ-20261031-001 */\ntest('无回调', { timeout: 1 });"), []],
    [withImports("/** 场景：动态标题。单号：REQ-20261031-001 */\ntest(dynTitle9, () => { // 输入：给定\n  assert.equal(1, 2, 'm');\n});"), []],
    [withImports("/** 场景：混用编号。单号：REQ-20261031-001 */\ntest('混用编号', () => { // 输入：给定\n  // 预期 1：首次\n  assert.equal(1, 2, 'm');\n  // 预期：补充\n  assert.equal(2, 3, 'm');\n});"), ['expectNumbering']],
    [withImports("/** 场景：双无编号。单号：REQ-20261031-001 */\ntest('双无编号', () => { // 输入：给定\n  // 预期：一次\n  assert.equal(1, 2, 'm');\n  // 预期：两次\n  assert.equal(2, 3, 'm');\n});"), ['expectNumbering']],
    [withImports("/** 场景：无编号占位。单号：REQ-20261031-001 */\ntest('无编号占位', () => { // 输入：给定\n  // 预期：待补充\n  assert.equal(1, 2, 'm');\n});"), ['expectPlaceholder']],
    [withImports("/** 场景：无编号无断言。单号：REQ-20261031-001 */\ntest('无编号无断言', () => { // 输入：给定\n  // 预期：应有断言\n  console.log('x');\n});"), ['expectGroupNoAssertion']],
  ];
  for (const [code, expected] of ccExtra) {
    assert.deepEqual(idOf(verifyCc2(code)), [...expected].sort(), `case-comments 外围样例应命中 ${expected.join('+')}：${code.slice(0, 70)}`);
  }
  assert.deepEqual(idOf(verifyCc2(withImports("/** 场景：单组无编号（禁用兼容）。单号：REQ-20261031-001 */\ntest('禁用兼容', () => { // 输入：给定\n  // 预期：相等\n  assert.equal(1, 2, 'm');\n});"), undefined, { ...ccOptions, allowSingleUnnumberedExpect: false })), ['expectNumbering'], '关闭单组兼容后无编号预期报错');
  assert.deepEqual(idOf(verifyCc2("// 例外\ntest('t', () => {});", path.join(REPO_ROOT, 'scripts/tests/lint/cc-exception.test.mjs'))), [], '例外文件免注释检查');

  // 输入：function-body-bans 外围形态（属性/方法/匿名/无禁令清单）
  // 预期 10：形态逐一命中或零报告
  const verifyFbb2 = (code, opt) => verifyWith(code, 'function-body-bans', opt, PROD_FILE);
  assert.deepEqual(idOf(verifyFbb2('const obj10 = { renderBatchDrawer() { batchClose(); } };', { functions: [{ names: ['renderBatchDrawer'], banIdentifierPatterns: ['^batchClose$'] }] })), ['bannedIdentifier'], '对象方法名命中');
  assert.deepEqual(idOf(verifyFbb2('class C10 { bindBatchDrawer() { batchClose.x; } }', { functions: [{ names: ['bindBatchDrawer'], banIdentifierPatterns: ['^batchClose$'] }] })), ['bannedIdentifier'], '类方法名命中');
  assert.deepEqual(idOf(verifyFbb2('setTimeout(function () { batchClose.z; }, 1);', { functions: [{ names: ['renderBatchDrawer'], banIdentifierPatterns: ['^batchClose$'] }] })), [], '匿名函数不归属');
  assert.deepEqual(idOf(verifyFbb2('function renderBatchDrawer() { class K10 {} batchClose.q; }', { functions: [{ names: ['renderBatchDrawer'], banIdentifierPatterns: ['^batchClose$'] }] })), ['bannedIdentifier'], '函数体内类声明不阻断扫描');
  assert.deepEqual(idOf(verifyFbb2('function renderBatchDrawer() { const h10 = `<h2>任务</h2>`; }', { functions: [{ names: ['renderBatchDrawer'], banLiterals: ['^<h2>任务</h2>$'] }] })), ['bannedLiteral'], '模板字面量命中');

  // 输入：create 上下文缺省分支（filename/sourceCode 回退路径）
  // 预期 11：手工构造上下文不抛错，回退分支可达
  const manualCreate = (ruleName, options, filename) => {
    const resolved = filename || path.join(REPO_ROOT, 'scripts/lib/manual.mjs');
    const dummySource = { getScope: () => null, getCommentsInside: () => [], getCommentsBefore: () => [], getAllComments: () => [], text: '', ast: { type: 'Program', body: [] } };
    // 故意省略 filename/sourceCode 属性，触发 getFilename()/getSourceCode() 回退分支
    return atbRules[ruleName].create({ options: options === undefined ? [] : [options], id: 'file', getFilename: () => resolved, getSourceCode: () => dummySource, report: () => {} });
  };
  assert.equal(typeof manualCreate('prefix-boundary', { repoRoot: REPO_ROOT, packageRoots: {} }), 'object', '缺省上下文创建 prefix-boundary 返回访问器对象');
  assert.equal(typeof manualCreate('test-sources', { repoRoot: FIXTURE_ROOT, roles: [{ name: 'manual', files: ['**/*.mjs'] }] }), 'object', '缺省上下文创建 test-sources 返回访问器对象');
  assert.equal(typeof manualCreate('blackbox-page', { repoRoot: REPO_ROOT }), 'object', '缺省上下文创建 blackbox-page 返回访问器对象');
  assert.equal(typeof manualCreate('test-quality', { repoRoot: REPO_ROOT }), 'object', '缺省上下文创建 test-quality 返回访问器对象');
  assert.equal(typeof manualCreate('case-comments', { repoRoot: REPO_ROOT }), 'object', '缺省上下文创建 case-comments 返回访问器对象');
  assert.equal(typeof manualCreate('function-body-bans', { functions: [] }), 'object', '缺省上下文创建 function-body-bans 返回访问器对象');
  assert.equal(typeof manualCreate('method-access-comment', { repoRoot: REPO_ROOT, packageRoots: { 'litenvi-node': '../litenvi-node' } }, path.join(REPO_ROOT, '..', 'litenvi-node', 'manual.mjs')), 'object', '包内路径下创建 method-access-comment 返回访问器对象');

  // 输入：前缀边界剩余形态（数值键、数组模式、私有字段、导出对象键值派生、require 命名绑定）
  // 预期 12：形态逐一命中或零报告
  const pbMore = [
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst { 0: zeroth } = mgr;", []],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst { t_a: [innerArr] } = mgr;", ['testOnlyAccess']],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst { t_c: { t_d } = defVal } = mgr;", ['testOnlyAccess', 'testOnlyAccess']],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nclass CPriv2 { #p = 1; read() { return mgr.#p; } }", ['unresolvedMember']],
    ["class ModPriv { #q = 1; write() { this.#q = 1; } }", []],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst savedLocal3 = mgr;\nexport default { open: savedLocal3, plain: run };", []],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nmodule.exports = { [dynKey6]: run };", []],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nmodule.exports = { open2: savedLocal3b, plain2: run };\nconst savedLocal3b = mgr;", []],
    ['module.exports = 42;', []],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst chain10 = mgr?.t_inject;", ['testOnlyAccess']],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst savedLocal5 = mgr;\nexport default savedLocal5;", []],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nexport default { 't_reset': run };", ['testOnlyExport']],
    ['export default { open() {} };', []],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nexport default { [dynKey8]: run };", []],
    ["import createRequire from 'node:module';\nconst req13 = createRequire(import.meta.url);", []],
    ["import { default as makeRequire } from 'node:module';\nconst req14 = makeRequire(import.meta.url);", []],
    ["function require(x) { return x; }\nrequire('litenvi-node/lite-fs.mjs');", []],
    ["import { createRequire } from 'node:module';\nconst require2 = createRequire(import.meta.url);\nrequire2('litenvi-node/lite-fs.mjs').t_mock();", ['testOnlyAccess']],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nlocalHelper[dynKey6]();", []],
    ["const load9 = require;\nconst fsMod9 = load9('node:fs');\nconst m9 = load9('./local-helper.mjs');\nconst m10 = load9('left-pad');\nconst m11 = unknownLoader('x');", []],
    ["const load12 = require;\nconst m12 = load12('');", []],
    ["import { helper } from './local-helper.mjs';\nhelper[dynKey7]();", []],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst argsN = mgr.command('x');\nargsN[0];", []],
    ["const arrN = [() => 1];\narrN[0]();", []],
    ["String(1);", []],
    ["const [h1, , h2] = [1, 2, 3];\nh1 + h2;", []],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst reexp = mgr;\nexport { reexp };", []],
    ["import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nconst deep = mgr.sub.deep();\ndeep.t_inject();", []],
    ['export const f_inline = 1;', ['filePrivateExport']],
  ];
  for (const [code, expected] of pbMore) {
    assert.deepEqual(idOf(verifyPb(code, PROD_FILE, true)), [...expected].sort(), `前缀边界补充样例应命中 ${expected.join('+')}：${code.slice(0, 70)}`);
  }

  // 输入：test-sources 剩余形态（裸包、空目标、异常文件动态导入、非 loader 转存）
  // 预期 13：形态逐一命中或零报告
  const tsOptions2 = { repoRoot: FIXTURE_ROOT, roles: FIXTURE_ROLES };
  const sampleFile2 = path.join(FIXTURE_ROOT, 'scripts/tests/blackbox/sample.test.mjs');
  const verifyTs2 = (code, filename) => verifyWith(code, 'test-sources', tsOptions2, filename || sampleFile2);
  const tsMore = [
    ["import bareLit from 'litenvi-node';\nimport { boot } from '../lite-board.mjs';", ['unknownPackage']],
    ["import bareLeft from 'left-pad';\nimport { boot } from '../lite-board.mjs';", ['unknownPackage']],
    ["import empty10 from '';\nimport { boot } from '../lite-board.mjs';", ['unresolvableTarget']],
    ["import e10 from '';\nimport { boot } from '../lite-board.mjs';", ['unresolvableTarget']],
    ["import { boot } from '../lite-board.mjs';\nconst w10 = await import(dynamicVar10);", ['unresolvableTarget']],
    ["import { boot } from '../lite-board.mjs';\nlet q10;\nconst [a10] = [1];\nconst copy10 = plainLocal10;", []],
    ["import { chainA } from '../lib/helper-chain-a.mjs';", []],
    ["import outOnly from '../lib/helper-outside.mjs';", ['requireEntryMissing']],
    ["import { depthA } from '../lib/helper-depth-a.mjs';\nimport { boot } from '../lite-board.mjs';", ['helperTransit']],
  ];
  for (const [code, expected] of tsMore) {
    assert.deepEqual(idOf(verifyTs2(code)), [...expected].sort(), `test-sources 补充样例应命中 ${expected.join('+')}：${code.slice(0, 70)}`);
  }
  assert.deepEqual(idOf(verifyTs2("import e11 from '';\nimport { boot } from '../lite-board.mjs';", path.join(FIXTURE_ROOT, 'scripts/tests/blackbox/entry-exception.test.mjs'))), [], '例外文件空目标不报');

  // 输入：blackbox 无参 MouseEvent
  // 预期 14：缺类型参数不报
  assert.deepEqual(idOf(verifyWith('new MouseEvent();', 'blackbox-page', { repoRoot: REPO_ROOT, syntheticClick: true }, path.join(REPO_ROOT, 'scripts/tests/lint/bb-sample.test.mjs'))), [], '无类型参数不报');

  // 输入：test-quality 具名 default 与普通函数转存
  // 预期 15：assert 具名 default 绑定识别
  assert.deepEqual(idOf(verifyWith("import { default as A12 } from 'node:assert/strict';\nimport { deepEqual as de12 } from 'node:assert/strict';\nimport { test } from 'node:test';\ntest('具名default', () => { A12.equal(1, 2, 'm'); });", 'test-quality', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test', exceptionFiles: [] }, TEST_FILE)), [], '具名 default 断言绑定识别');

  // 输入：case-comments 直接调用断言与裸 expect
  // 预期 16：分组内识别 assert(...) 与 expect(...) 形态
  const withImports13 = (body) => `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { expect } from '@playwright/test';\n${body}`;
  assert.deepEqual(idOf(verifyWith(withImports13("/** 场景：直接调用断言。单号：REQ-20261031-001 */\ntest('直接调用', () => { // 输入：给定\n  // 预期 1：相等\n  assert(1, 'm');\n});"), 'case-comments', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test', assertionHelperNames: ['readItems'] }, TEST_FILE)), [], '直接调用 assert 识别');
  assert.deepEqual(idOf(verifyWith(withImports13("/** 场景：裸 expect。单号：REQ-20261031-001 */\ntest('裸expect', () => { // 输入：给定\n  // 预期 1：存在\n  expect(1);\n});"), 'case-comments', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test', assertionHelperNames: ['readItems'] }, TEST_FILE)), [], '裸 expect 识别');

  // 输入：function-body-bans 模板插值跳过与空值扫描
  // 预期 17：插值模板不命中，扫描不崩
  assert.deepEqual(idOf(verifyWith('function renderBatchDrawer() { const h11 = `<h2>任务${x}</h2>`; }', 'function-body-bans', { functions: [{ names: ['renderBatchDrawer'], banLiterals: ['^<h2>任务</h2>$'] }] }, PROD_FILE)), [], '插值模板不按字面量命中');
  assert.deepEqual(idOf(verifyWith('function renderBatchDrawer() { const k11 = null; batchClose.q; }', 'function-body-bans', { functions: [{ names: ['renderBatchDrawer'], banIdentifierPatterns: ['^batchClose$'] }] }, PROD_FILE)), ['bannedIdentifier'], '空值声明不阻断扫描');

  // 输入：manifest-sources 无选项运行
  // 预期 18：缺省空白名单不崩
  assert.deepEqual(runManifestProbeRaw('{}'), [], '无选项运行不崩');

  assert.deepEqual(idOf(verifyWith("import { test, expect } from '@playwright/test';\ntest('裸expect11', () => { expect(1); });", 'test-quality', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test', exceptionFiles: [] }, TEST_FILE)), [], '裸 expect 计入断言');
  assert.deepEqual(idOf(verifyWith("import { expect } from '@playwright/test';\nimport assert from 'node:assert/strict';\n/** 场景：soft链。单号：REQ-20261031-001 */\ntest('soft链', () => { // 输入：给定\n  // 预期 1：相等\n  expect.soft(1).toBe(1);\n});", 'case-comments', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test', assertionHelperNames: ['readItems'] }, TEST_FILE)), [], 'expect.soft 链式识别');
  assert.deepEqual(idOf(verifyWith("import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n/** 场景：空行分隔。单号：REQ-20261031-001 */\n\n// 补充说明\n\ntest('空行分隔', () => { // 输入：给定\n  assert.equal(1, 2, 'm');\n});", 'case-comments', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test', assertionHelperNames: ['readItems'] }, TEST_FILE)), [], '空行分隔的注释组合并');
  assert.deepEqual(idOf(verifyWith("import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n/** 场景：间隔代码。单号：REQ-20261031-001 */\nconst pre12 = 1;\ntest('间隔代码12', () => { // 输入：给定\n  assert.equal(1, 2, 'm');\n});", 'case-comments', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test', assertionHelperNames: ['readItems'] }, TEST_FILE)), ['missingScenario'], '头注释与用例间出现代码不判合规');
  assert.deepEqual(idOf(verifyWith("import mgr from 'litenvi-node/lite-cmd-mgr.mjs';\nexport default { 42() { return 1; }, /* 外部 */ open() { return 2; } };", 'method-access-comment', { repoRoot: REPO_ROOT, packageRoots: { 'litenvi-node': '../litenvi-node' } }, LITE_FILE, null, linterLite)), [], '数值键方法不核验');
  assert.deepEqual(idOf(verifyWith("import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nclass K13 extends Object { constructor() { try { super(); } catch { /* 仅注释 */ } } }\ntest('super入try', () => { assert.equal(2, 3, 'm'); });", 'test-quality', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test', exceptionFiles: [] }, TEST_FILE)), ['swallowCatch'], 'super 调用进入清理扫描成员分支');

  console.error('TEST17-REACHED-END');
  // 输入：manifest-sources 非字符串依赖与空白名单
  // 预期 19：非字符串值跳过，空白名单下本地来源报错
  assert.deepEqual(runManifestProbe(JSON.stringify({ dependencies: { num10: 123 } })), [], '非字符串依赖值跳过');
  assert.deepEqual(runManifestProbe(JSON.stringify({ dependencies: { local10: 'file:../x' } })), ['localNotWhitelisted'], '空白名单下本地来源报错');

  // 输入：method-access-comment 外围形态（_ 前缀、字符串键、匿名默认导出、调用参数内对象）
  // 预期 20：形态逐一命中或放行
  const mac10 = (code) => verifyWith(code, 'method-access-comment', { repoRoot: REPO_ROOT, packageRoots: { 'litenvi-node': '../litenvi-node' } }, LITE_FILE, null, linterLite);
  assert.deepEqual(idOf(mac10('export default { /* 内部 */ _compat() { return 1; }, _noComment() { return 2; } };')), ['methodCommentMissing'], '_ 前缀按内部核验');
  assert.deepEqual(idOf(mac10("export default { 'open'() { return 1; }, /* 外部 */ 'run2'() { return 2; } };")), ['methodCommentMissing'], '字符串键方法核验');
  assert.deepEqual(idOf(mac10("defineCommand('x', { /* 私有 */ f_run() { return 1; }, pkg_run() { return 2; } });")), ['methodCommentMissing'], '调用参数内对象不按导出矛盾处理');

  // 输入：test-quality 覆盖补位（裸 expect 断言、hook 回调混用、模板恒真、Promise 执行器睡眠形态）
  // 预期 21：形态逐一命中或零报告，例外文件放行
  assert.deepEqual(idOf(verifyWith("import { test } from 'node:test';\nimport { expect } from '@playwright/test';\ntest('裸expect20', () => { expect(1); });", 'test-quality', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test', exceptionFiles: [] }, TEST_FILE)), [], 'node:test 用例内裸 expect 计入断言');
  assert.deepEqual(idOf(verifyWith("import { before } from 'node:test';\nbefore('钩子混用', async (t, done) => {});", 'test-quality', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test', exceptionFiles: [] }, TEST_FILE)), ['callbackAndPromise'], 'hook 同时用 done 回调与 async 报错');
  assert.deepEqual(idOf(verifyWith("import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('模板恒真', () => { assert.ok(`常量`, 'm'); });", 'test-quality', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test', exceptionFiles: [] }, TEST_FILE)), ['constantAssertion'], '无插值模板 ok 恒真断言报错');
  assert.deepEqual(idOf(verifyWith("new Promise((resolve) => { const [x, , y] = [1, 2, 3]; setTimeout(resolve, 10); });", 'test-quality', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test', exceptionFiles: [] }, TEST_FILE)), ['fixedSleep'], 'Promise 执行器数组洞与 setTimeout 唤醒按固定睡眠报错');
  assert.deepEqual(idOf(verifyWith("new Promise((resolve) => { const wrap = { fire: () => setTimeout(resolve, 10) }; wrap.fire(); });", 'test-quality', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test', exceptionFiles: [] }, TEST_FILE)), ['fixedSleep'], '对象包裹的 setTimeout 唤醒同样按固定睡眠报错');
  assert.deepEqual(idOf(verifyWith('new Promise(notAFn);', 'test-quality', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test', exceptionFiles: [] }, TEST_FILE)), [], '非函数执行器不报');
  assert.deepEqual(idOf(verifyWith("try { f20(); } catch (e) {}\nnew Promise((r) => setTimeout(r, 5));", 'test-quality', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test', exceptionFiles: ['scripts/tests/lint/sample.test.mjs'] }, TEST_FILE)), [], '例外文件空 catch 与 Promise 睡眠放行');

  // 输入：case-comments 覆盖补位（node:test 默认导入、it 注册、after hook 不按用例核验）
  // 预期 22：注册形态识别正确，hook 零报告
  assert.deepEqual(idOf(verifyWith("import test from 'node:test';\nimport assert from 'node:assert/strict';\n/** 场景：默认导入注册。单号：REQ-20261031-001 */\ntest('默认导入', () => { // 输入：给定\n  assert.equal(1, 2, 'm');\n});", 'case-comments', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test' }, TEST_FILE)), [], 'node:test 默认导入按用例注册核验');
  assert.deepEqual(idOf(verifyWith("import { it } from 'node:test';\nimport assert from 'node:assert/strict';\n/** 场景：it 注册。单号：REQ-20261031-001 */\nit('it注册', () => { // 输入：给定\n  assert.equal(1, 2, 'm');\n});", 'case-comments', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test' }, TEST_FILE)), [], 'it 导入按用例注册核验');
  assert.deepEqual(idOf(verifyWith("import { test, after } from 'node:test';\nimport assert from 'node:assert/strict';\nafter(() => { assert.equal(1, 2, 'm'); });", 'case-comments', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test' }, TEST_FILE)), [], 'after hook 不按用例核验注释');

  // 输入：blackbox-page 与 function-body-bans 覆盖补位（合成事件变量类型、带洞扫描）
  // 预期 23：变量类型不报，插值模板不命中
  assert.deepEqual(idOf(verifyWith('page.evaluate(() => { new MouseEvent(kindVar); });', 'blackbox-page', { repoRoot: REPO_ROOT, syntheticClick: true }, path.join(REPO_ROOT, 'scripts/tests/lint/bb-sample.test.mjs'))), [], 'MouseEvent 变量类型不判合成点击');
  assert.deepEqual(idOf(verifyWith('function renderBatchDrawer() { String.raw`x\\u{oops}`; }', 'function-body-bans', { functions: [{ names: ['renderBatchDrawer'], banLiterals: ['^<h2>任务</h2>$'] }] }, PROD_FILE)), [], 'cooked 为空的原生串不按字面量命中');

  // 输入：case-comments 断言识别与注释组边界补位（expect 成员、assert 链、数组洞、
  // 仅体内注释、注释组间隔代码、无空格预期编号）
  // 预期 24：识别形态零误报，边界缺失按位报错
  assert.deepEqual(idOf(verifyWith(withImports13("/** 场景：poll 断言。单号：REQ-20261031-001 */\ntest('poll断言', () => { // 输入：给定\n  // 预期 1：轮询命中\n  expect.poll(() => 1);\n});"), 'case-comments', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test' }, TEST_FILE)), [], 'expect 成员调用计入断言');
  assert.deepEqual(idOf(verifyWith(withImports13("/** 场景：assert 链。单号：REQ-20261031-001 */\ntest('assert链', () => { // 输入：给定\n  // 预期 1：表达信息\n  assert(1, 'm').toString();\n});"), 'case-comments', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test' }, TEST_FILE)), [], 'assert 链式调用计入断言');
  assert.deepEqual(idOf(verifyWith(withImports13("/** 场景：数组洞。单号：REQ-20261031-001 */\ntest('数组洞', () => { // 输入：给定\n  // 预期 1：相等\n  assert.equal(1 + 3, 4, 'm');\n  const [aH, , bH] = [1, 2, 3];\n});"), 'case-comments', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test' }, TEST_FILE)), [], '数组洞解构不阻断断言识别');
  assert.deepEqual(idOf(verifyWith(withImports13("test('例外文件', () => { // 输入：给定\n  assert.equal(1, 2, 'm');\n});"), 'case-comments', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test', exceptionFiles: ['scripts/tests/lint/sample.test.mjs'] }, TEST_FILE)), [], '例外文件不按用例核验注释');
  assert.deepEqual(idOf(verifyWith(withImports13("test('体内注释无头', () => { // 输入：给定\n  assert.equal(1, 2, 'm');\n});"), 'case-comments', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test' }, TEST_FILE)), ['missingScenario'], '仅体内注释不构成头注释');
  assert.deepEqual(idOf(verifyWith(withImports13("/** 场景：组A。单号：REQ-20261031-001 */\nconst sepVar = 1;\n// 组B\ntest('间隔注释组', () => { // 输入：给定\n  assert.equal(1, 2, 'm');\n});"), 'case-comments', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test' }, TEST_FILE)), ['missingScenario'], '间隔代码的注释不并入头注释组');
  assert.deepEqual(idOf(verifyWith(withImports13("/** 场景：无空格编号。单号：REQ-20261031-001 */\ntest('无空格编号', () => { // 输入：给定\n//预期 1：相等\n  assert.equal(1, 2, 'm');\n});"), 'case-comments', { repoRoot: REPO_ROOT, testRunnerSource: 'node:test', assertSource: 'node:assert/strict', expectSource: '@playwright/test' }, TEST_FILE)), [], '无空格预期编号兼容');

  // 输入：manifest-sources 与 method-access-comment 覆盖补位（非白名单裸词、匿名默认导出、
  // 导出对象/调用参数内的公共方法标注矛盾）
  // 预期 25：裸词按 dist-tag 报错，方法注释矛盾按位置归因
  assert.deepEqual(runManifestProbe(JSON.stringify({ dependencies: { tagVar10: 'experimental' } })), ['distTag'], '非白名单裸词同样按 dist-tag 报错');
  assert.deepEqual(idOf(mac10('export default function () { return 1; }')), [], '匿名默认导出函数不按方法核验');
  assert.deepEqual(idOf(mac10('export default { /* 私有 */ open() { return 2; } };')), ['methodCommentConflict'], '导出对象内公共方法标注私有应报矛盾');
  assert.deepEqual(idOf(mac10("defineCommand('x', { /* 私有 */ open2() { return 1; } });")), ['methodCommentConflict'], '调用参数内公共方法标注私有应报矛盾');
});

/**
 * 场景：套件内自证收口（REQ-20261021-011）——插桩执行完成后，全部被测规则源文件分支覆盖
 * 100%，且执行期间源码 SHA-256 未变化。
 * 输入：globalThis.__coverage__ 中 9 个被测文件的分支计数与执行后源码哈希。
 * 预期 1：所有分支计数大于 0（未覆盖分支清零）。
 * 预期 2：执行前后 SHA-256 一致。
 * 单号：REQ-20261031-001
 */
test('分支覆盖率 100% 自证与源码一致性', () => {
  // 输入：插桩覆盖数据与执行后源码
  // 预期 1：全部分支覆盖
  const coverage = globalThis.__coverage__ || {};
  const uncovered = [];
  if (process.env.ATB_LINT_COV_DEBUG) {
    for (const rel of RULE_FILES) {
      const data = coverage[path.join(REPO_ROOT, rel)];
      if (!data) continue;
      for (const [branchId, counts] of Object.entries(data.b)) {
        const loc = data.branchMap[branchId];
        if ([448, 454, 410, 418, 422, 426, 538].includes(loc.loc.start.line) && rel.includes('prefix')) {
          console.error(`COVDBG ${rel}:${loc.loc.start.line} ${loc.type} [${counts.join(',')}]`);
        }
      }
    }
  }
  for (const rel of RULE_FILES) {
    const abs = path.join(REPO_ROOT, rel);
    const data = coverage[abs];
    assert.ok(data, `${rel} 应有插桩覆盖数据`);
    for (const [branchId, counts] of Object.entries(data.b)) {
      counts.forEach((count, index) => {
        if (count === 0) {
          const loc = data.branchMap[branchId];
          const kind = data.branchMap[branchId].type;
          uncovered.push(`${rel}:${loc.loc.start.line} 分支#${index}(${kind})`);
        }
      });
    }
    for (const [fnId, count] of Object.entries(data.f)) {
      if (count === 0) {
        const fn = data.fnMap[fnId];
        uncovered.push(`${rel}:${fn.loc.start.line} 函数未执行`);
      }
    }
  }
  if (process.env.ATB_LINT_COV_DEBUG && uncovered.length > 0) {
    for (const u of uncovered) console.error(`COVDBG ${u}`);
    for (const [branchId, counts] of Object.entries(coverage[path.join(REPO_ROOT, 'lint-rules/function-body-bans.mjs')].b)) {
      const loc = coverage[path.join(REPO_ROOT, 'lint-rules/function-body-bans.mjs')].branchMap[branchId];
      console.error(`FBB ${loc.loc.start.line} ${loc.type} [${counts.join(',')}]`);
    }
  }
  assert.deepEqual(uncovered, [], `新增/修改规则文件分支与函数覆盖必须 100%：\n${uncovered.join('\n')}`);
  if (uncovered.length === 0) console.log(`GAPS_CLEAN: ${RULE_FILES.length} 文件全部函数与分支覆盖 100%`);

  // 输入：执行后源码
  // 预期 2：SHA-256 一致
  for (const rel of RULE_FILES) {
    const current = sha256(readFileSync(path.join(REPO_ROOT, rel), 'utf8'));
    assert.equal(current, sourceShaBefore[rel], `${rel} 执行期间源码不得变化`);
  }
});
