// REQ-20261216-018 清单对比识别规则（服务端契约）：黑盒用例经 lite 链驱动生产前后端，直接请求
// 生产 HTTP 接口观察，不开页面。覆盖：三来源合并与用户分类优先（SPEC-01）、按项目清单文件选
// 技术栈与多栈并存（SPEC-02）、JS / SwiftPM 默认规则（SPEC-03 / SPEC-04）、未识别技术栈如实
// 提示（SPEC-08）、解析失败保留手动结果（异常流程）、补充声明增删改与跨版本沿用（SPEC-05 ～
// SPEC-07）、写死路径表删除后旧白名单不再默认归类（SPEC-09）。
// 实现前红灯：清单对比接口只有写死的三类白名单（commands/ 恒进 api、无 extra / manual / stack
// 字段、补充声明接口 404）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_boardData, i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_VERSION = '2.0.2';

// JS 项目通用基线：根清单 + 产品文档 + 内部实现各一枚（写入 seed，随基线提交进 main 与 dev）。
function f_seedJsBase(fs) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({ name: 'rules-demo', version: '1.0.0' }, null, 2)}\n`);
  fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
  fs.mkdirSync(`${i_PROJECT_ROOT}/scripts/lib`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/lib/inner.mjs`, 'export const inner = 1;\n');
}

async function f_createVersion(f, version) {
  const res = await f.environment.http.request('POST', '/api/build/version', { version });
  assert.equal(res.status, 200, `只填版本号应能创建版本计划，实得：${res.status} ${JSON.stringify(res.json)}`);
  return res;
}

async function f_versionId(f, version) {
  const res = await f.environment.http.request('GET', '/api/build/state');
  assert.equal(res.status, 200, `版本清单接口应可用，实得：${res.status}`);
  const found = (res.json.versions || []).find((v) => v.version === version);
  assert.ok(found, `应存在版本号为 ${version} 的版本计划，实得：${JSON.stringify((res.json.versions || []).map((v) => v.version))}`);
  return found.id;
}

async function f_releaseDiff(f, id) {
  const res = await f.environment.http.request('GET', `/api/build/release-diff?id=${encodeURIComponent(id)}`);
  assert.equal(res.status, 200, `清单对比接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  return res.json;
}

async function f_declare(f, paths, category) {
  return f.environment.http.request('POST', '/api/build/release-diff/declare', { paths, category });
}

async function f_undeclare(f, paths) {
  return f.environment.http.request('POST', '/api/build/release-diff/undeclare', { paths });
}

const f_pathsOf = (rows) => (rows || []).map((row) => `${row.status || ''} ${row.path || ''}`);
// extra 断言过滤看板自身数据目录：创建版本计划会自动创建「发布检查需求」，其条目文档随
// 系统提交进入 dev（REQ-20260927-001），这些路径默认未归类、如实出现在 extra 候选里；
// 与本单无关，断言前过滤（生产界面上它们就是普通候选，不影响三类分组）。
const f_extraOf = (data) => (data.extra || []).map((x) => x.path).filter((p) => !p.startsWith('agent-team-board/'));

/** 场景：三个来源按优先级合并，手动补充的分类优先于默认规则（SPEC-01）。
 * 输入：【数据】JS 项目（package.json 无 bin / files）；dev 相对 main：改 package.json（默认规则
 * 归配置）、新增 tools/gen-docs.mjs（默认规则不识别）；【操作】把 package.json 补充为「产品文档」、
 * tools/gen-docs.mjs 补充为「公开接口」，再请求清单对比。
 * 预期 1：package.json 只出现一次且在产品文档变更（用户分类优先）；配置变更为空。
 * 预期 2：tools/gen-docs.mjs 出现在公开接口变更；补充清单 manual 列出两条路径与分类。
 * 单号：REQ-20261216-018
 */
test('SC-01 三来源合并且用户分类优先', async function testMergePrefersManualCategory(t) {
  const f = await i_openBoard(t, i_boardData({
    seed: f_seedJsBase,
    async setup(env) {
      const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
      w('package.json', `${JSON.stringify({ name: 'rules-demo', version: '2.0.2' }, null, 2)}\n`);
      w('tools/gen-docs.mjs', 'export const gen = 1;\n');
      assert.equal(env.git.i_run(['add', '--', 'package.json', 'tools']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261216-018']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  await f_createVersion(f, f_VERSION);
  const id = await f_versionId(f, f_VERSION);
  const added = await f_declare(f, ['package.json'], 'docs');
  assert.equal(added.status, 200, `补充声明应成功，实得：${added.status} ${JSON.stringify(added.json)}`);
  const added2 = await f_declare(f, ['tools/gen-docs.mjs'], 'api');
  assert.equal(added2.status, 200, `补充声明应成功，实得：${added2.status} ${JSON.stringify(added2.json)}`);
  const data = await f_releaseDiff(f, id);
  // 预期 1：用户分类优先且同一路径只出现一次
  assert.deepEqual(f_pathsOf(data.groups.docs), ['M package.json'], `package.json 应按补充分类进产品文档，实得：${JSON.stringify(data.groups)}`);
  assert.deepEqual(data.groups.config, [], '同一文件命中默认规则与补充时只算一次，配置变更应为空');
  assert.equal(JSON.stringify(data.groups).split('package.json').length - 1, 1, 'package.json 在三组里只应出现一次');
  // 预期 2：补充的文件按指定分类出现；manual 覆盖两条
  assert.deepEqual(f_pathsOf(data.groups.api), ['A tools/gen-docs.mjs'], `补充文件应进公开接口变更，实得：${JSON.stringify(data.groups.api)}`);
  assert.deepEqual((data.manual || []).map((x) => `${x.path}:${x.category}`).sort(),
    ['package.json:docs', 'tools/gen-docs.mjs:api'], `补充清单应逐条带分类，实得：${JSON.stringify(data.manual)}`);
});

/** 场景：JS 项目默认规则从 package.json 读公开接口与配置清单（SPEC-03）。
 * 输入：【数据】package.json 声明 bin（bin/cli）、main（lib/main.js）、exports（./dist/index.js）；
 * dev 相对 main：改 bin/cli、新增 dist/index.js、package-lock.json、eslint.config.mjs、
 * .prettierrc.yml、tsconfig.json、.mcp.json 与内部实现 src/inner.js；【操作】请求清单对比。
 * 预期 1：公开接口变更 = bin/cli（M）与 dist/index.js（A）；配置变更含 package.json 与四个配置文件。
 * 预期 2：内部实现 src/inner.js 不入三组，留在 extra 候选里。
 * 单号：REQ-20261216-018
 */
test('SC-02 JS 默认规则读 bin main exports 与配置名单', async function testJsDefaultRulesApiAndConfig(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      f_seedJsBase(fs);
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({
        name: 'rules-demo', version: '1.0.0',
        bin: { cli: 'bin/cli' }, main: 'lib/main.js',
        exports: { '.': './dist/index.js', './sub': './dist/sub.js' },
      }, null, 2)}\n`);
      fs.mkdirSync(`${i_PROJECT_ROOT}/bin`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/bin/cli`, '#!/usr/bin/env node\nconsole.log("v1");\n');
    },
    async setup(env) {
      const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
      w('package.json', `${JSON.stringify({
        name: 'rules-demo', version: '2.0.2',
        bin: { cli: 'bin/cli' }, main: 'lib/main.js',
        exports: { '.': './dist/index.js', './sub': './dist/sub.js' },
      }, null, 2)}\n`);
      w('bin/cli', '#!/usr/bin/env node\nconsole.log("v2");\n');
      w('dist/index.js', 'export default 1;\n');
      w('package-lock.json', '{"lockfileVersion": 3}\n');
      w('eslint.config.mjs', 'export default [];\n');
      w('.prettierrc.yml', 'singleQuote: true\n');
      w('tsconfig.json', '{"compilerOptions": {}}\n');
      w('.mcp.json', '{}\n');
      w('src/inner.js', 'export const inner = 2;\n');
      assert.equal(env.git.i_run(['add', '--', '.']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261216-018']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  await f_createVersion(f, f_VERSION);
  const id = await f_versionId(f, f_VERSION);
  const data = await f_releaseDiff(f, id);
  // 预期 1：bin / exports 指向的文件进公开接口；清单与配置候选进配置变更
  assert.deepEqual(f_pathsOf(data.groups.api).sort(), ['A dist/index.js', 'M bin/cli'], `公开接口变更应含 bin 与 exports 入口，实得：${JSON.stringify(data.groups.api)}`);
  assert.deepEqual(f_pathsOf(data.groups.config).sort(), [
    'A .mcp.json', 'A .prettierrc.yml', 'A eslint.config.mjs', 'A package-lock.json', 'A tsconfig.json', 'M package.json',
  ], `配置变更应含 JS 配置候选名单，实得：${JSON.stringify(data.groups.config)}`);
  // 预期 2：内部实现不列入，但留在 extra 候选里（添加面板数据源）
  assert.ok(!JSON.stringify(data.groups).includes('src/inner.js'), '内部实现不得列入三类');
  assert.deepEqual(f_extraOf(data), ['src/inner.js'], `未归类文件应留在 extra，实得：${JSON.stringify(data.extra)}`);
});

/** 场景：产品文档优先取 files 里列出的 Markdown，七类文档名回退仅在无 files 文档时生效（SPEC-03）。
 * 输入：【数据】package.json 的 files = ["README.md", "docs/guide.md", "dist", "!secret.md"]；
 * dev 相对 main：改 README.md、新增 docs/guide.md 与 GUIDE.md；【操作】请求清单对比。
 * 预期 1：README.md 与 docs/guide.md 进产品文档变更（files 优先）。
 * 预期 2：GUIDE.md 虽属七类文档名但不在 files 里，不再回退命中，留在 extra。
 * 单号：REQ-20261216-018
 */
test('SC-03 JS 文档优先取 files 里的 Markdown', async function testJsDocsPreferFilesField(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      f_seedJsBase(fs);
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({
        name: 'rules-demo', version: '1.0.0',
        files: ['README.md', 'docs/guide.md', 'dist', '!secret.md'],
      }, null, 2)}\n`);
    },
    async setup(env) {
      const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
      w('README.md', '# demo\n\n新版说明\n');
      w('docs/guide.md', '# 指南\n');
      w('GUIDE.md', '# 根指南\n');
      assert.equal(env.git.i_run(['add', '--', '.']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261216-018']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  await f_createVersion(f, f_VERSION);
  const id = await f_versionId(f, f_VERSION);
  const data = await f_releaseDiff(f, id);
  // 预期 1：files 里列出的 Markdown 进产品文档变更
  assert.deepEqual(f_pathsOf(data.groups.docs).sort(), ['A docs/guide.md', 'M README.md'], `files 里的 Markdown 应进产品文档变更，实得：${JSON.stringify(data.groups.docs)}`);
  // 预期 2：files 优先时不再回退七类文档名，GUIDE.md 留在 extra
  assert.ok(!JSON.stringify(data.groups).includes('GUIDE.md'), 'files 已给文档时七类文档名不得回退命中');
  assert.deepEqual(f_extraOf(data), ['GUIDE.md'], `未列进 files 的七类文档应留在 extra，实得：${JSON.stringify(data.extra)}`);
});

/** 场景：没有 files 或其中没有文档时，产品文档回退 npm 默认与现行七类文档名（SPEC-03）。
 * 输入：【数据】package.json 无 files 字段；dev 相对 main：改 README.md、CHANGELOG.md、
 * AGENTS.md，新增 LICENSE.txt；【操作】请求清单对比。
 * 预期：四个文件都进产品文档变更（README* / CHANGELOG* / LICENSE* 命中 npm 默认，
 * AGENTS.md 命中七类文档名回退）。
 * 单号：REQ-20261216-018
 */
test('SC-04 无 files 文档时回退 npm 默认与七类文档名', async function testJsDocsFallbackChain(t) {
  const f = await i_openBoard(t, i_boardData({
    seed: f_seedJsBase,
    async setup(env) {
      const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
      w('README.md', '# demo\n\n新版说明\n');
      w('CHANGELOG.md', '# 更新日志\n\n## 2.0.2\n\n- 变更\n');
      w('AGENTS.md', '# 协作规则\n');
      w('LICENSE.txt', 'MIT\n');
      assert.equal(env.git.i_run(['add', '--', '.']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261216-018']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  await f_createVersion(f, f_VERSION);
  const id = await f_versionId(f, f_VERSION);
  const data = await f_releaseDiff(f, id);
  assert.deepEqual(f_pathsOf(data.groups.docs).sort(), [
    'A AGENTS.md', 'A CHANGELOG.md', 'A LICENSE.txt', 'M README.md',
  ], `回退链应覆盖 npm 默认与七类文档名，实得：${JSON.stringify(data.groups.docs)}`);
});

/** 场景：SwiftPM 项目默认规则读 Package.swift（SPEC-04）。
 * 输入：【数据】根 Package.swift 声明 executableTarget tool（path Sources/Tool）、库 target Lib
 * 与 .product(name: "Lib", targets: ["Lib"])；dev 相对 main：改 Package.swift、新增
 * Package.resolved、Sources/Tool/main.swift、Sources/Lib/Core.swift、README.md、CHANGELOG.md、
 * LICENSE 与未纳入任何 target 的 Sources/Extra/x.swift；【操作】请求清单对比。
 * 预期 1：公开接口变更 = Sources/Tool/main.swift（A）与 Sources/Lib/Core.swift（A）。
 * 预期 2：配置变更 = Package.swift（M）与 Package.resolved（A）；产品文档 = README / CHANGELOG / LICENSE。
 * 预期 3：未纳入 target 的 Sources/Extra/x.swift 留在 extra。
 * 单号：REQ-20261216-018
 */
test('SC-05 SwiftPM 默认规则读目标目录与库产品', async function testSwiftPmDefaultRules(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, [
        '// swift-tools-version:5.9',
        'import PackageDescription',
        'let package = Package(',
        '    name: "demo",',
        '    targets: [',
        '        .executableTarget(name: "tool", path: "Sources/Tool"),',
        '        .target(name: "Lib"),',
        '    ],',
        '    products: [',
        '        .product(name: "Lib", targets: ["Lib"]),',
        '    ]',
        ')',
        '',
      ].join('\n'));
      fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
    },
    async setup(env) {
      const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
      w('Package.swift', env.fs.readTextFile(`${i_PROJECT_ROOT}/Package.swift`).replace('name: "demo"', 'name: "demo2"'));
      w('Package.resolved', '{"pins": []}\n');
      w('Sources/Tool/main.swift', 'print("v2")\n');
      w('Sources/Lib/Core.swift', 'let core = 2;\n');
      w('README.md', '# demo\n\n新版说明\n');
      w('CHANGELOG.md', '# 更新日志\n\n## 2.0.2\n\n- 变更\n');
      w('LICENSE', 'MIT\n');
      w('Sources/Extra/x.swift', 'let extra = 1;\n');
      assert.equal(env.git.i_run(['add', '--', '.']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261216-018']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  await f_createVersion(f, f_VERSION);
  const id = await f_versionId(f, f_VERSION);
  const data = await f_releaseDiff(f, id);
  // 预期 1：可执行目标目录与库产品对应目录都进公开接口
  assert.deepEqual(f_pathsOf(data.groups.api).sort(), ['A Sources/Lib/Core.swift', 'A Sources/Tool/main.swift'], `可执行目标与库产品目录应进公开接口变更，实得：${JSON.stringify(data.groups.api)}`);
  // 预期 2：清单与解析文件进配置；SwiftPM 随包三类进产品文档
  assert.deepEqual(f_pathsOf(data.groups.config).sort(), ['A Package.resolved', 'M Package.swift'], `Package.swift 与 Package.resolved 应进配置变更，实得：${JSON.stringify(data.groups.config)}`);
  assert.deepEqual(f_pathsOf(data.groups.docs).sort(), ['A CHANGELOG.md', 'A LICENSE', 'M README.md'], `SwiftPM 文档应含 README / CHANGELOG / LICENSE，实得：${JSON.stringify(data.groups.docs)}`);
  // 预期 3：未纳入 target 的源码不列入
  assert.deepEqual(f_extraOf(data), ['Sources/Extra/x.swift'], `未纳入 target 的源码应留在 extra，实得：${JSON.stringify(data.extra)}`);
});

/** 场景：清单声明 atb-lintest 依赖时，lint 配置文件计入配置变更（SPEC-04）。
 * 输入：【数据】Package.swift 带 .package(url: ".../atb-lintest.git")；dev 相对 main：新增
 * .atb-lintest.yml 与 .swiftlint.yml；【操作】请求清单对比。
 * 预期：两个配置文件都进配置变更。
 * 单号：REQ-20261216-018
 */
test('SC-06 声明 atb-lintest 时 lint 配置计入配置变更', async function testAtbLintestDepAddsLintConfigs(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, [
        '// swift-tools-version:5.9',
        'import PackageDescription',
        'let package = Package(',
        '    name: "demo",',
        '    dependencies: [',
        '        .package(url: "https://example.com/atb-lintest.git", from: "1.0.0"),',
        '    ],',
        '    targets: [',
        '        .executableTarget(name: "tool"),',
        '    ]',
        ')',
        '',
      ].join('\n'));
    },
    async setup(env) {
      const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
      w('.atb-lintest.yml', 'rules: []\n');
      w('.swiftlint.yml', 'rules: []\n');
      assert.equal(env.git.i_run(['add', '--', '.']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261216-018']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  await f_createVersion(f, f_VERSION);
  const id = await f_versionId(f, f_VERSION);
  const data = await f_releaseDiff(f, id);
  assert.deepEqual(f_pathsOf(data.groups.config).sort(), ['A .atb-lintest.yml', 'A .swiftlint.yml'], `atb-lintest 依赖应把 lint 配置计入配置变更，实得：${JSON.stringify(data.groups.config)}`);
});

/** 场景：未声明 atb-lintest 依赖时，lint 配置文件不计入配置变更（SPEC-04）。
 * 输入：【数据】Package.swift 不含 atb-lintest 依赖；dev 相对 main：新增同名两个配置文件；
 * 【操作】请求清单对比。
 * 预期：配置变更为空；两个文件留在 extra。
 * 单号：REQ-20261216-018
 */
test('SC-07 未声明 atb-lintest 时 lint 配置不进配置变更', async function testNoLintestDepKeepsConfigsOut(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, [
        '// swift-tools-version:5.9',
        'import PackageDescription',
        'let package = Package(',
        '    name: "demo",',
        '    targets: [',
        '        .executableTarget(name: "tool"),',
        '    ]',
        ')',
        '',
      ].join('\n'));
    },
    async setup(env) {
      const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
      w('.atb-lintest.yml', 'rules: []\n');
      w('.swiftlint.yml', 'rules: []\n');
      assert.equal(env.git.i_run(['add', '--', '.']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261216-018']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  await f_createVersion(f, f_VERSION);
  const id = await f_versionId(f, f_VERSION);
  const data = await f_releaseDiff(f, id);
  assert.deepEqual(data.groups.config, [], '未声明依赖时 lint 配置不得进配置变更');
  assert.deepEqual(f_extraOf(data).sort(), ['.atb-lintest.yml', '.swiftlint.yml'], `lint 配置应留在 extra，实得：${JSON.stringify(data.extra)}`);
});

/** 场景：根目录 package.json 与子目录 Package.swift 并存时两种默认规则都适用（SPEC-02）。
 * 输入：【数据】根 package.json（bin demo → bin/demo）与 sub/Pkg/Package.swift（executableTarget
 * app → Sources/App）；dev 相对 main：改 bin/demo、新增 sub/Pkg/Sources/App/Run.swift、改
 * sub/Pkg/Package.swift；【操作】请求清单对比。
 * 预期 1：三个文件都进公开接口变更（两套规则同时生效，子目录清单的路径带包目录前缀）。
 * 预期 2：配置变更同时含根 package.json 与 sub/Pkg/Package.swift。
 * 单号：REQ-20261216-018
 */
test('SC-08 多栈并存时两种默认规则都适用', async function testMultiStackRulesApplyTogether(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({ name: 'mixed', version: '1.0.0', bin: { demo: 'bin/demo' } }, null, 2)}\n`);
      fs.mkdirSync(`${i_PROJECT_ROOT}/bin`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/bin/demo`, '#!/usr/bin/env node\nconsole.log("v1");\n');
      fs.mkdirSync(`${i_PROJECT_ROOT}/sub/Pkg`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/sub/Pkg/Package.swift`, [
        '// swift-tools-version:5.9',
        'import PackageDescription',
        'let package = Package(',
        '    name: "pkg",',
        '    targets: [',
        '        .executableTarget(name: "app", path: "Sources/App"),',
        '    ]',
        ')',
        '',
      ].join('\n'));
    },
    async setup(env) {
      const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
      w('bin/demo', '#!/usr/bin/env node\nconsole.log("v2");\n');
      w('sub/Pkg/Sources/App/Run.swift', 'print("v2")\n');
      w('sub/Pkg/Package.swift', env.fs.readTextFile(`${i_PROJECT_ROOT}/sub/Pkg/Package.swift`).replace('name: "pkg"', 'name: "pkg2"'));
      assert.equal(env.git.i_run(['add', '--', '.']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261216-018']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  await f_createVersion(f, f_VERSION);
  const id = await f_versionId(f, f_VERSION);
  const data = await f_releaseDiff(f, id);
  // 预期 1：JS 入口与子目录 SwiftPM 可执行目标目录都进公开接口
  assert.deepEqual(f_pathsOf(data.groups.api).sort(), [
    'A sub/Pkg/Sources/App/Run.swift', 'M bin/demo',
  ], `多栈并存时两套公开接口规则都应生效，实得：${JSON.stringify(data.groups.api)}`);
  // 预期 2：本场景只改了子目录清单，它应进配置变更（带包目录前缀）；JS 配置规则由 bin/demo 进公开接口佐证
  assert.deepEqual(f_pathsOf(data.groups.config), ['M sub/Pkg/Package.swift'], `子目录清单文件应进配置变更，实得：${JSON.stringify(data.groups.config)}`);
  assert.equal(data.stack?.js, true, '应识别到 JS 技术栈');
  assert.equal(data.stack?.swift, true, '应识别到 SwiftPM 技术栈');
});

/** 场景：识别不到项目配置文件时如实提示，三类只列手动添加（SPEC-08）。
 * 输入：【数据】项目里没有 package.json 与 Package.swift，只有 README.md；dev 相对 main：改
 * README.md；【操作】先请求清单对比，再把 README.md 补充为产品文档后重新请求。
 * 预期 1：补充前三类全空，README.md 留在 extra；stack.recognized=false 且 hint 为提示文案
 * （BUG-20261217-024 修订：文案改为「未识别到项目清单文件；配置文件按共享扩展名清单自动归类，
 * 其余文件只列出你手动添加的。」）。
 * 预期 2：补充后 README.md 出现在产品文档变更。
 * 单号：REQ-20261216-018
 */
test('SC-09 未识别技术栈时如实提示并只列手动添加', async function testUnknownStackShowsHint(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
    },
    async setup(env) {
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n新版说明\n');
      assert.equal(env.git.i_run(['add', '--', 'README.md']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'docs: dev 发布变更 REQ-20261216-018']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  await f_createVersion(f, f_VERSION);
  const id = await f_versionId(f, f_VERSION);
  const before = await f_releaseDiff(f, id);
  // 预期 1：无配置文件时三类全空、README 在 extra、给出指定提示
  assert.deepEqual(f_pathsOf(before.groups.docs), [], '未识别技术栈时 README 不得默认归入产品文档');
  assert.deepEqual(f_extraOf(before), ['README.md'], `README 应留在 extra 候选，实得：${JSON.stringify(before.extra)}`);
  assert.equal(before.stack?.recognized, false, '应如实标记未识别技术栈');
  assert.equal(before.stack?.hint, '未识别到项目清单文件；配置文件按共享扩展名清单自动归类，其余文件只列出你手动添加的。', `应返回 SPEC-08 提示文案（BUG-20261217-024 修订后口径），实得：${JSON.stringify(before.stack)}`);
  // 预期 2：手动补充后 README 进产品文档
  const added = await f_declare(f, ['README.md'], 'docs');
  assert.equal(added.status, 200, `补充声明应成功，实得：${added.status} ${JSON.stringify(added.json)}`);
  const after = await f_releaseDiff(f, id);
  assert.deepEqual(f_pathsOf(after.groups.docs), ['M README.md'], `手动补充后 README 应进产品文档变更，实得：${JSON.stringify(after.groups.docs)}`);
});

/** 场景：清单解析失败时该栈默认规则整体不生效并提示，手动补充不受影响（异常流程）。
 * 输入：【数据】package.json 为损坏 JSON、Package.swift 为无 tools-version 声明的文本；dev 相对
 * main：改 Package.swift、新增 bin/x.js 与 Sources/x.swift；【操作】请求清单对比，再把 bin/x.js
 * 补充为公开接口后重新请求。
 * 预期 1：notices 同时含 package.json 与 Package.swift 两条失败提示；三份变更文件都留在 extra。
 * 预期 2：补充 bin/x.js 后它出现在公开接口变更（手动结果保留）。
 * 单号：REQ-20261216-018
 */
test('SC-10 清单解析失败时规则不生效并保留手动结果', async function testBrokenManifestsKeepManualDeclarations(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, '{ broken json');
      fs.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, 'this is not a manifest');
    },
    async setup(env) {
      const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
      w('bin/x.js', '#!/usr/bin/env node\nconsole.log("v2");\n');
      w('Sources/x.swift', 'let x = 2;\n');
      w('Package.swift', 'let broken = Package(Nope');
      assert.equal(env.git.i_run(['add', '--', '.']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261216-018']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  await f_createVersion(f, f_VERSION);
  const id = await f_versionId(f, f_VERSION);
  const data = await f_releaseDiff(f, id);
  // 预期 1：两个清单各自给出失败提示；默认规则整体未应用
  assert.deepEqual((data.stack?.notices || []).sort(), [
    '读取 Package.swift 失败，默认规则未应用。', '读取 package.json 失败，默认规则未应用。',
  ], `应逐清单给出解析失败提示，实得：${JSON.stringify(data.stack)}`);
  assert.deepEqual(f_extraOf(data).sort(), ['Package.swift', 'Sources/x.swift', 'bin/x.js'], `默认规则未应用时变更文件应留在 extra，实得：${JSON.stringify(data.extra)}`);
  // 预期 2：手动补充不受解析失败影响
  const added = await f_declare(f, ['bin/x.js'], 'api');
  assert.equal(added.status, 200, `解析失败下补充声明仍应成功，实得：${added.status} ${JSON.stringify(added.json)}`);
  const after = await f_releaseDiff(f, id);
  assert.deepEqual(f_pathsOf(after.groups.api), ['A bin/x.js'], `手动补充应在解析失败下仍生效，实得：${JSON.stringify(after.groups.api)}`);
});

/** 场景：补充声明校验只收仓库根相对路径，未入库路径允许添加并如实标注（异常流程）。
 * 输入：【数据】JS 项目基线；【操作】分别提交绝对路径、含 .. 段、空清单与非法分类的补充，
 * 再补充一个仓库里不存在的 future.txt 后读取清单对比与补充清单。
 * 预期 1：前四种请求全部 400，错误信息说明只能填仓库根相对路径 / 分类不合法 / 至少一个路径。
 * 预期 2：future.txt 添加成功且 exists=false；三组不出现该文件（本次没有变更）。
 * 单号：REQ-20261216-018
 */
test('SC-11 补充声明校验与未入库路径标注', async function testDeclareValidationAndMissingPath(t) {
  const f = await i_openBoard(t, i_boardData({ seed: f_seedJsBase }));
  await f_createVersion(f, f_VERSION);
  const id = await f_versionId(f, f_VERSION);
  // 预期 1：非法输入在写入前拒绝
  const abs = await f_declare(f, ['/etc/passwd'], 'api');
  assert.equal(abs.status, 400, `绝对路径应被拒绝，实得：${abs.status}`);
  assert.match(abs.json?.error || '', /只能填仓库根相对路径/, '绝对路径报错应说明只收仓库根相对路径');
  const dotdot = await f_declare(f, ['../outside.txt'], 'api');
  assert.equal(dotdot.status, 400, `含 .. 段的路径应被拒绝，实得：${dotdot.status}`);
  assert.match(dotdot.json?.error || '', /只能填仓库根相对路径/, '含 .. 段报错应说明只收仓库根相对路径');
  const empty = await f_declare(f, [], 'api');
  assert.equal(empty.status, 400, `空清单应被拒绝，实得：${empty.status}`);
  assert.match(empty.json?.error || '', /至少勾选一个文件或手填一个路径/, '空清单报错应说明需要一个路径');
  const badCat = await f_declare(f, ['a.txt'], 'other');
  assert.equal(badCat.status, 400, `非法分类应被拒绝，实得：${badCat.status}`);
  assert.match(badCat.json?.error || '', /分类不合法/, '非法分类报错应说明分类不合法');
  // 预期 2：仓库里不存在的路径允许添加（后续版本才出现），exists 如实标注
  const ok = await f_declare(f, ['future.txt'], 'api');
  assert.equal(ok.status, 200, `未入库路径应允许添加，实得：${ok.status} ${JSON.stringify(ok.json)}`);
  const entry = (ok.json?.files || []).find((x) => x.path === 'future.txt');
  assert.ok(entry, `补充清单应含 future.txt，实得：${JSON.stringify(ok.json)}`);
  assert.equal(entry.exists, false, '仓库里不存在的路径应标注 exists=false');
  const data = await f_releaseDiff(f, id);
  assert.ok(!JSON.stringify(data.groups).includes('future.txt'), '本次无变更的补充路径不得出现在三组里');
  assert.equal((data.manual || []).find((x) => x.path === 'future.txt')?.exists, false, '清单对比的补充清单应带 exists=false');
});

/** 场景：补充声明按项目保存、跨版本沿用，移出后失效（SPEC-06 / SPEC-07）。
 * 输入：【数据】JS 项目，dev 相对 main 改 tools/gen.mjs；【操作】在 2.0.2 期间补充 tools/gen.mjs
 * 为公开接口 → 新建 3.0.0 版本并读取对比 → 改判为产品文档再读取 → 移出后再读取。
 * 预期 1：3.0.0 的清单对比同样列出 tools/gen.mjs 在公开接口变更（跨版本沿用）。
 * 预期 2：重新添加到产品文档后，该文件在两个版本的对比里都改归产品文档（重新添加等于改分类）。
 * 预期 3：移出后补充清单清空，文件回到未归类（extra）。
 * 单号：REQ-20261216-018
 */
test('SC-12 补充跨版本沿用、改判与移出', async function testDeclareLivesAcrossVersions(t) {
  const f = await i_openBoard(t, i_boardData({
    seed: f_seedJsBase,
    async setup(env) {
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/tools/gen.mjs`, 'export const gen = 2;\n');
      assert.equal(env.git.i_run(['add', '--', 'tools']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261216-018']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  await f_createVersion(f, f_VERSION);
  const id1 = await f_versionId(f, f_VERSION);
  const added = await f_declare(f, ['tools/gen.mjs'], 'api');
  assert.equal(added.status, 200, `补充声明应成功，实得：${added.status} ${JSON.stringify(added.json)}`);
  // 预期 1：新建版本立即带上补充（补充不绑定版本）
  const created2 = await f_createVersion(f, '3.0.0');
  assert.equal(created2.status, 200, `第二个版本应创建成功，实得：${created2.status}`);
  const id2 = await f_versionId(f, '3.0.0');
  const inV2 = await f_releaseDiff(f, id2);
  assert.deepEqual(f_pathsOf(inV2.groups.api), ['A tools/gen.mjs'], `新版本的对比应沿用补充声明，实得：${JSON.stringify(inV2.groups)}`);
  // 预期 2：重新添加到另一分类等于改分类（两个版本同时生效）
  const recat = await f_declare(f, ['tools/gen.mjs'], 'docs');
  assert.equal(recat.status, 200, `改分类应成功，实得：${recat.status} ${JSON.stringify(recat.json)}`);
  const afterRecat1 = await f_releaseDiff(f, id1);
  const afterRecat2 = await f_releaseDiff(f, id2);
  assert.deepEqual(f_pathsOf(afterRecat1.groups.docs), ['A tools/gen.mjs'], `改判后旧版本应按新分类展示，实得：${JSON.stringify(afterRecat1.groups)}`);
  assert.deepEqual(afterRecat2.groups.api, [], '改判后公开接口变更不应再列该文件');
  // 预期 3：移出后回到默认规则归类（不再列出），补充清单清空
  const removed = await f_undeclare(f, ['tools/gen.mjs']);
  assert.equal(removed.status, 200, `移出应成功，实得：${removed.status} ${JSON.stringify(removed.json)}`);
  assert.deepEqual(removed.json?.files || [], [], '移出后补充清单应为空');
  const afterRemove = await f_releaseDiff(f, id1);
  assert.deepEqual(f_extraOf(afterRemove), ['tools/gen.mjs'], `移出后文件应回到 extra，实得：${JSON.stringify(afterRemove.extra)}`);
  assert.equal(JSON.stringify(afterRemove.groups).includes('tools/gen.mjs'), false, '移出后三组不得再列该文件');
});

/** 场景：写死路径表删除后，旧白名单路径不再按路径默认归类（SPEC-09）。
 * 输入：【数据】最小 JS 项目（package.json 无 bin / files）；dev 相对 main：新增 hooks/hooks.json、
 * commands/release.md、scripts/atb.mjs、skills/a/SKILL.md、.claude-plugin/plugin.json 与 API-bin.md；
 * 【操作】请求清单对比。
 * 预期：四个非配置扩展名文件（commands/release.md、scripts/atb.mjs、skills/a/SKILL.md、API-bin.md）
 *       不出现在三组里、留在 extra——不再由仓库写死的路径表决定（SPEC-09 主断言）；
 *       BUG-20261217-024 断言校准：hooks/hooks.json 与 .claude-plugin/plugin.json 是 .json，按
 *       BUG-20261217-023 确认的共享配置扩展名清单（按扩展名、任意目录）进配置变更分组——归类
 *       依据是扩展名而非旧路径白名单，SPEC-09「不按路径默认归类」的意图不变。
 * 单号：REQ-20261216-018（关联 BUG-20261217-024）
 */
test('SC-13 旧白名单路径不再默认归类', async function testLegacyWhitelistGone(t) {
  const f = await i_openBoard(t, i_boardData({
    seed: f_seedJsBase,
    async setup(env) {
      const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
      w('hooks/hooks.json', '{}\n');
      w('commands/release.md', '# release 命令\n');
      w('scripts/atb.mjs', 'console.log("atb");\n');
      w('skills/a/SKILL.md', '# skill\n');
      w('.claude-plugin/plugin.json', '{}\n');
      w('API-bin.md', '# API\n');
      assert.equal(env.git.i_run(['add', '--', '.']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261216-018']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  await f_createVersion(f, f_VERSION);
  const id = await f_versionId(f, f_VERSION);
  const data = await f_releaseDiff(f, id);
  const grouped = JSON.stringify(data.groups);
  // 预期 1：非配置扩展名的旧白名单路径不得按路径默认归类（SPEC-09）
  for (const p of ['commands/release.md', 'scripts/atb.mjs', 'skills/a/SKILL.md', 'API-bin.md']) {
    assert.ok(!grouped.includes(p), `旧白名单路径 ${p} 不得再默认归类（SPEC-09）`);
  }
  // 预期 2：.json 两个文件按共享配置扩展名清单进配置变更（BUG-20261217-024 校准后口径）
  assert.deepEqual(f_pathsOf(data.groups.config).sort(), ['A .claude-plugin/plugin.json', 'A hooks/hooks.json'],
    `共享扩展名 .json 应进配置变更，实得：${JSON.stringify(data.groups.config)}`);
  // 预期 3：其余旧白名单路径留在 extra 候选
  assert.deepEqual(f_extraOf(data).sort(), [
    'API-bin.md', 'commands/release.md', 'scripts/atb.mjs', 'skills/a/SKILL.md',
  ], `非配置扩展名的旧白名单路径应留在 extra，实得：${JSON.stringify(data.extra)}`);
});
