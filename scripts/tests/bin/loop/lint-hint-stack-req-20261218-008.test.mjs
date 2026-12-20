// REQ-20261218-008 lint 规则指引按技术栈通用化（本单红灯用例）。
// 覆盖面：任务提示词里的「项目规范（任务创建时快照）」两句话不再写死 JS——按语言路由取主技术栈，
// 再经该栈 package-info 的 getLintConfigFile 取项目实际 lint 配置文件；取不到（Swift 栈、项目里
// 没有 eslint.config.*）或未识别技术栈时不加这两句；JS 项目配置为 eslint.config.mjs 时文字与
// 实现前完全一致（回归，护栏）。措辞与括注口径按条目人工作答（q1/q2）执行。
// 实现前红灯：scripts/lib/eslint-policy.mjs 的 i_jsRuleInstructions 只判 package.json 存在即输出
// 写死 eslint.config.mjs 的两句话——SC-01 红在配置名写死、SC-02 红在语言名写死 JS、SC-03 / SC-04
// 红在无配置与主栈 Swift 时仍输出。
// 驱动边界：真实 atb CLI（模拟 Agent 经宿主终端工具执行，经安装快照入口）在 lite 内存世界执行；
// 独立观测：atb refine next 领取回执输出原文。用例注释按四要素，断言逐条带诊断。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));

// 样例 Swift 清单：声明 litenvi-swift 依赖（识别按清单文本，不需要真实 Swift 工具链）。
const f_SWIFT_MANIFEST = [
  '// swift-tools-version:5.9',
  'import PackageDescription',
  'let package = Package(',
  '  name: "demo",',
  '  dependencies: [.package(url: "https://github.com/example/litenvi-swift.git", from: "1.0.0")],',
  ')',
].join('\n');

// 私有：按场景组装项目清单——js 场景去掉 typescript 声明（主栈须为 JS），其余沿用仓库清单
//（仓库清单已声明 typescript，恰好构成 TS / 混合栈场景）。
function f_manifest(stack) {
  const manifest = JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8'));
  manifest.bin = { atb: 'scripts/atb.mjs' };
  // 本仓清单自 REQ-20261218-014 起显式声明 atb.language=js，夹具语言只由夹具参数决定，不继承宿主仓的显式声明
  delete manifest.atb;
  if (stack === 'js') {
    delete manifest.dependencies.typescript;
  }
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

// 私有：装配独立 v2 项目世界并返回模拟 Agent。stack 控制技术栈形态：js（仅 package.json 且
// 未声明 typescript）、ts（package.json 声明 typescript）、mixed（再附 Package.swift，主栈 Swift）、
// swift（无 package.json，仅声明 litenvi-swift 的 Package.swift）。eslint 控制项目 lint 配置：
// 'mjs' | 'js' | null（不写任何 eslint.config.*）；swiftLint 控制是否附带 .swiftlint.yml。
// 项目与其条目工作区是同级目录：依赖链接放在共同物理父目录上，Node 的真实依赖解析同时服务
// 内存项目与其条目工作区。链接必须在 t_mock 前经 lite-fs 的真实直通创建。
function f_seedWorld(t, { stack = 'js', eslint = 'mjs', swiftLint = false } = {}) {
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-lint-hint-')));
  const f_ROOT = path.join(f_TEMP, 'project');
  fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP, 'node_modules'), 'dir');
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  const f_ID = 'REQ-20261218-008';
  t.after(() => {
    mgr.command('node').t_onRun(null);
    mgr.command('git').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
    fs.rmSync(f_TEMP, { recursive: true, force: true });
  });
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.mkdirSync(`${f_BOARD}/data/requirements/${f_ID}`, { recursive: true });
  fs.writeFileSync(`${f_BOARD}/data/requirements/${f_ID}/README.md`, `# ${f_ID} 样例条目\n\n## 描述\n\n待完善。\n`);
  fs.writeFileSync(`${f_BOARD}/data/requirements/${f_ID}/test-cases.md`, `# 测试用例 — ${f_ID}\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({
    id: f_ID, type: 'requirement', title: '样例条目', status: 'accepted', parent: null, owner: null,
    createdAt: '2026-12-18T00:00:00.000Z', updatedAt: '2026-12-18T00:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [],
  }));
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  if (stack !== 'swift' && stack !== 'none') fs.writeFileSync(`${f_ROOT}/package.json`, f_manifest(stack));
  if (stack === 'swift' || stack === 'mixed') fs.writeFileSync(`${f_ROOT}/Package.swift`, f_SWIFT_MANIFEST);
  if (eslint === 'mjs') fs.writeFileSync(`${f_ROOT}/eslint.config.mjs`, 'export default [];\n');
  if (eslint === 'js') fs.writeFileSync(`${f_ROOT}/eslint.config.js`, 'export default [];\n');
  if (swiftLint) fs.writeFileSync(`${f_ROOT}/.swiftlint.yml`, 'disabled_rules:\n  - trailing_whitespace\n');
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return i_createMockAgent({ projectRoot: f_ROOT });
}

/** 场景：SC-01 JS 项目 lint 配置为 eslint.config.js 时，提示词指向该文件而不是写死的 eslint.config.mjs。
 * 实现前红灯：指引只判 package.json 即输出写死 eslint.config.mjs 的句子，指向项目里不存在的文件。
 * 输入：仅 package.json（未声明 typescript）且有 eslint.config.js 的 v2 项目世界；【Agent】atb refine next。
 * 预期 1：领取成功，回执含「JS 项目规范（任务创建时快照）」指路行。
 * 预期 2：检测规则一句写明以项目 eslint.config.js 为准（括注按人工作答 q1 逐字保留）。
 * 预期 3：不再出现「检测规则以项目 eslint.config.mjs」。
 * 单号：REQ-20261218-008（SPEC-01 / SPEC-02）
 */
test('SC-01 JS项目指向实际配置eslint.config.js', async function testJsHintPointsToActualConfigFile(t) {
  // 输入：lint 配置为 eslint.config.js 的 JS 项目世界，领取 AI 分析
  const agent = f_seedWorld(t, { stack: 'js', eslint: 'js' });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1']);
  assert.equal(next.code, 0, `领取应成功：${next.err || next.out}`);
  const text = `${next.out}\n${next.err}`;
  // 预期 1：回执含 JS 项目规范指路行
  assert.match(text, /JS 项目规范（任务创建时快照）：/, 'JS 项目回执应含规范指路行');
  // 预期 2：检测规则指向项目实际配置 eslint.config.js
  assert.match(text, /检测规则以项目 eslint\.config\.js（atb-eslint-plugin createConfig 工厂接线）为准；执行前先运行实际 lint，不得修改规则、配置或忽略项来消除诊断。/, '指路行应指向项目实际的 eslint.config.js');
  // 预期 3：不再指向写死的 eslint.config.mjs
  assert.doesNotMatch(text, /检测规则以项目 eslint\.config\.mjs/, '配置名为 eslint.config.js 时不应再指向 eslint.config.mjs');
});

/** 场景：SC-02 TypeScript 项目提示词写「TypeScript 项目规范」并指向该栈实际 lint 配置。
 * 实现前红灯：语言显示名写死 JS，TS 项目回执仍写「JS 项目规范」。
 * 输入：package.json 声明 typescript 且有 eslint.config.mjs 的 v2 项目世界；【Agent】atb refine next。
 * 预期 1：领取成功，回执含「TypeScript 项目规范（任务创建时快照）」指路行。
 * 预期 2：检测规则一句写明以项目 eslint.config.mjs 为准（TS 栈沿用 eslint.config.mjs → .js → .cjs 查找）。
 * 预期 3：不出现「JS 项目规范」字样（语言显示名按栈取值，不再写死 JS）。
 * 单号：REQ-20261218-008（SPEC-01 / SPEC-02）
 */
test('SC-02 TS项目提示语言显示名与配置按栈取值', async function testTsHintUsesStackDisplayName(t) {
  // 输入：声明 typescript 的 TS 项目世界，领取 AI 分析
  const agent = f_seedWorld(t, { stack: 'ts', eslint: 'mjs' });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1']);
  assert.equal(next.code, 0, `领取应成功：${next.err || next.out}`);
  const text = `${next.out}\n${next.err}`;
  // 预期 1：回执含 TypeScript 项目规范指路行
  assert.match(text, /TypeScript 项目规范（任务创建时快照）：/, 'TS 项目回执应写「TypeScript 项目规范」');
  // 预期 2：检测规则指向 TS 栈实际配置 eslint.config.mjs
  assert.match(text, /检测规则以项目 eslint\.config\.mjs（atb-eslint-plugin createConfig 工厂接线）为准/, 'TS 项目指路行应指向 eslint.config.mjs');
  // 预期 3：语言显示名不再写死 JS
  assert.doesNotMatch(text, /JS 项目规范/, 'TS 项目回执不应再写「JS 项目规范」');
});

/** 场景：SC-03 JS 项目没有任何 eslint.config.* 时不加规范指路行。
 * 实现前红灯：只要 package.json 存在就输出指向不存在配置文件的两句话。
 * 输入：仅 package.json（未声明 typescript）且无任何 eslint.config.* 的 v2 项目世界；【Agent】atb refine next。
 * 预期 1：领取成功不报错（SPEC-04 不抛错）。
 * 预期 2：回执不含「项目规范（任务创建时快照）」指路行。
 * 单号：REQ-20261218-008（SPEC-04）
 */
test('SC-03 无lint配置的JS项目不加指路行', async function testJsProjectWithoutConfigOmitsHint(t) {
  // 输入：无任何 eslint.config.* 的 JS 项目世界，领取 AI 分析
  const agent = f_seedWorld(t, { stack: 'js', eslint: null });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1']);
  assert.equal(next.code, 0, `无 lint 配置时领取应成功不报错：${next.err || next.out}`);
  const text = `${next.out}\n${next.err}`;
  // 预期 1：回执不含规范指路行
  assert.doesNotMatch(text, /项目规范（任务创建时快照）：/, '没有 lint 配置文件的项目不应加规范指路行');
});

/** 场景：SC-04 混合项目主栈为 Swift 时按主栈判定，不加规范指路行（不回落 JS / TS）。
 * 实现前红灯：指引只看 package.json，混合项目仍输出 JS 两句话——主栈 Swift 取不到 lint 配置，
 * 指向一个 ATB 不会运行的检查没有意义（人工作答 q2：Swift 即使有 .swiftlint.yml 也不显示）。
 * 输入：package.json 声明 typescript 且附 Package.swift、有 eslint.config.mjs 的混合栈世界；
 *       【Agent】atb refine next。
 * 预期 1：领取成功，技术栈标注含 Swift（主栈判定生效）。
 * 预期 2：回执不含「项目规范（任务创建时快照）」指路行——主栈 Swift 无 lint 配置时不回落其他栈。
 * 单号：REQ-20261218-008（SPEC-01 / SPEC-04）
 */
test('SC-04 主栈Swift的混合项目不加指路行', async function testSwiftMainStackMixedProjectOmitsHint(t) {
  // 输入：主栈为 Swift 的混合栈世界，领取 AI 分析
  const agent = f_seedWorld(t, { stack: 'mixed', eslint: 'mjs' });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1']);
  assert.equal(next.code, 0, `领取应成功：${next.err || next.out}`);
  const text = `${next.out}\n${next.err}`;
  // 预期 1：技术栈标注含 Swift
  assert.match(text, /litenvi 引入判定：[^\n]*技术栈：[^\n]*Swift/, '混合项目应标注 Swift 技术栈');
  // 预期 2：主栈 Swift 不加规范指路行，即使项目里有 eslint.config.mjs
  assert.doesNotMatch(text, /项目规范（任务创建时快照）：/, '主栈 Swift 不提供 lint 配置时不应加规范指路行，也不回落 JS / TS');
});

/** 场景：SC-05 回归护栏——JS 项目配置为 eslint.config.mjs 时两句话与实现前完全一致。
 * 该口径当前实现已满足（现状即输出这两句），属守护性断言，不随本单登记红灯；
 * 防止通用化改动误改 mjs 场景的文字或括注（验收第一条，人工作答 q1）。
 * 输入：仅 package.json（未声明 typescript）且有 eslint.config.mjs 的 v2 项目世界；【Agent】atb refine next。
 * 预期：回执逐字含实现前的两句话（含「atb-eslint-plugin createConfig 工厂接线」括注）。
 * 单号：REQ-20261218-008（SPEC-02 回归护栏）
 */
test('SC-05 JS项目mjs配置文字与实现前逐字一致', async function testJsMjsHintStaysVerbatim(t) {
  // 输入：配置为 eslint.config.mjs 的 JS 项目世界，领取 AI 分析
  const agent = f_seedWorld(t, { stack: 'js', eslint: 'mjs' });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1']);
  assert.equal(next.code, 0, `领取应成功：${next.err || next.out}`);
  const text = `${next.out}\n${next.err}`;
  // 预期：两句话逐字保留（含括注，与实现前一致）
  assert.match(text, /JS 项目规范（任务创建时快照）：\n检测规则以项目 eslint\.config\.mjs（atb-eslint-plugin createConfig 工厂接线）为准；执行前先运行实际 lint，不得修改规则、配置或忽略项来消除诊断。/, 'mjs 配置的 JS 项目提示词应与实现前逐字一致');
});

/** 场景：SC-06 护栏——纯 Swift 项目即使存在 .swiftlint.yml 也不加规范指路行。
 * 该口径当前实现已满足（Swift-only 项目无 package.json，现状即不输出），属守护性断言，
 * 不随本单登记红灯；人工作答 q2 明确 Swift 不显示这两句。
 * 输入：仅 Package.swift（声明 litenvi-swift）且附 .swiftlint.yml 的 v2 项目世界；【Agent】atb refine next。
 * 预期 1：领取成功，技术栈标注含 Swift。
 * 预期 2：回执不含「项目规范（任务创建时快照）」指路行。
 * 单号：REQ-20261218-008（SPEC-04 护栏）
 */
test('SC-06 纯Swift项目即使有swiftlint配置也不加指路行', async function testSwiftOnlyProjectOmitsHint(t) {
  // 输入：附 .swiftlint.yml 的纯 Swift 项目世界，领取 AI 分析
  const agent = f_seedWorld(t, { stack: 'swift', eslint: null, swiftLint: true });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1']);
  assert.equal(next.code, 0, `领取应成功：${next.err || next.out}`);
  const text = `${next.out}\n${next.err}`;
  // 预期 1：技术栈标注含 Swift
  assert.match(text, /litenvi 引入判定：[^\n]*技术栈：[^\n]*Swift/, '纯 Swift 项目应标注 Swift 技术栈');
  // 预期 2：不加规范指路行
  assert.doesNotMatch(text, /项目规范（任务创建时快照）：/, 'Swift 项目即使有 .swiftlint.yml 也不应加规范指路行');
});

/** 场景：SC-07 护栏——未识别技术栈（无任何清单文件）不加规范指路行。
 * 该口径当前实现已满足（无 package.json 即不输出），属守护性断言，不随本单登记红灯。
 * 输入：无 package.json、无 Package.swift 的项目世界（按 v1 模式处理）；【Agent】atb refine next。
 * 预期 1：领取成功不报错。
 * 预期 2：回执不含「项目规范（任务创建时快照）」指路行。
 * 单号：REQ-20261218-008（SPEC-05 护栏）
 */
test('SC-07 未识别技术栈不加指路行', async function testUnrecognizedStackOmitsHint(t) {
  // 输入：无任何技术栈清单的项目世界，领取 AI 分析
  const agent = f_seedWorld(t, { stack: 'none', eslint: null });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1']);
  assert.equal(next.code, 0, `未识别技术栈时领取应成功不报错：${next.err || next.out}`);
  const text = `${next.out}\n${next.err}`;
  // 预期 1：回执不含规范指路行
  assert.doesNotMatch(text, /项目规范（任务创建时快照）：/, '未识别技术栈不应加规范指路行');
});
