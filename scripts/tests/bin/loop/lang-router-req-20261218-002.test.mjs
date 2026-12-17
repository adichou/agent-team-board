// REQ-20261218-002 红灯用例：scripts/lib/stack-support/lang-router.mjs 语言路由（SPEC-01 / SPEC-02 / SPEC-08）。
// 覆盖面：getLanguages / getLanguage 对纯 JS、TS、Swift、混合、清单损坏、未识别六类项目夹具的
// 识别结果；每例先经真实 atb CLI 生成 loop prompt，同时核对该夹具类型的技术栈标注维持现状
// （SPEC-03 回归随例守护，不另登记红灯）。
// 实现前红灯：lang-router.mjs 尚不存在——经 f_loadRouter 守护式动态导入，加载失败返回 null，
// 各用例红在「模块可加载」存在性断言（ERR_ASSERTION），不是模块加载错误。
// 驱动边界：识别逻辑只读项目清单文件，夹具播种与读取全部经 litenvi-node lite-fs 内存世界；
// 世界装配沿用 stack-aware-prompts（REQ-20261216-008）的既有口径。注释按四要素，断言逐条带诊断。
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

// 样例 Swift 清单：声明 litenvi-swift 依赖（识别按清单文本与文件存在性，不需要真实 Swift 工具链）。
const f_SWIFT_MANIFEST = [
  '// swift-tools-version:5.9',
  'import PackageDescription',
  'let package = Package(',
  '  name: "demo",',
  '  dependencies: [.package(url: "https://github.com/example/litenvi-swift.git", from: "1.0.0")],',
  ')',
].join('\n');

// 守护式动态导入：模块不存在时返回 null，把「未实现」转成断言红灯而不是加载错误。
async function f_loadRouter() {
  try {
    return await import(new URL('../../../../scripts/lib/stack-support/lang-router.mjs', import.meta.url).href);
  } catch {
    return null;
  }
}

// 私有：装配独立项目世界并返回模拟 Agent（复用 REQ-20261216-008 用例的装配口径）。typescript /
// swift 控制项目清单内容；brokenManifest 把 package.json 写成非法 JSON（清单损坏夹具）。
function f_seedWorld(t, { typescript = false, swift = false, brokenManifest = false } = {}) {
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-lang-router-')));
  const f_ROOT = path.join(f_TEMP, 'project');
  fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP, 'node_modules'), 'dir');
  const f_BOARD = `${f_ROOT}/agent-team-board`;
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
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  const manifest = { ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), bin: { atb: 'scripts/atb.mjs' } };
  if (typescript) manifest.devDependencies = { ...manifest.devDependencies, typescript: '5.9.3' };
  fs.writeFileSync(`${f_ROOT}/package.json`, brokenManifest ? '{ broken json' : `${JSON.stringify(manifest, null, 2)}\n`);
  if (swift) fs.writeFileSync(`${f_ROOT}/Package.swift`, f_SWIFT_MANIFEST);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return i_createMockAgent({ projectRoot: f_ROOT });
}

// 私有：在内存世界创建一个项目夹具根并返回路径，files 为相对根的文件名到内容映射。
function f_makeFixture(files) {
  const f_ROOT = `/mock/lang-router-fixture/${Math.random().toString(36).slice(2)}`;
  fs.mkdirSync(f_ROOT, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.join(f_ROOT, path.dirname(name)), { recursive: true });
    fs.writeFileSync(path.join(f_ROOT, name), content);
  }
  return f_ROOT;
}

// 私有：各识别夹具的项目文件清单（纯 JS / TS / Swift / 混合 / 清单损坏共用）。
const f_JS_ONLY = { 'package.json': '{"name":"demo","dependencies":{}}' };
const f_TS = { 'package.json': '{"name":"demo","devDependencies":{"typescript":"5.9.3"}}' };
const f_SWIFT = { 'Package.swift': f_SWIFT_MANIFEST };
const f_MIXED = {
  'package.json': '{"name":"demo","devDependencies":{"typescript":"5.9.3"}}',
  'Package.swift': f_SWIFT_MANIFEST,
};
const f_BROKEN = { 'package.json': '{ broken json', 'Package.swift': f_SWIFT_MANIFEST };

// 私有：护栏公共尾部——经真实 atb CLI 生成 loop prompt，断言该夹具类型下技术栈标注维持现状
// （SPEC-03 回归），再返回输出原文供用例做附加核对。
async function f_expectPromptStackLabel(t, agent, expectedLabel) {
  const prompt = await agent.run(['loop', 'prompt']);
  assert.equal(prompt.code, 0, `调度提示词应成功生成：${prompt.err || prompt.out}`);
  const text = `${prompt.out}\n${prompt.err}`;
  assert.match(text, new RegExp(`litenvi 引入判定：[^\\n]*技术栈：[^\\n]*${expectedLabel}`),
    `调度提示词技术栈标注应维持现状（${expectedLabel}）`);
  return text;
}

/** 场景：SPEC-01 纯 JS 项目（有 package.json、未声明 typescript）识别为 js；CLI 标注维持 Node.js。
 * 实现前红灯：scripts/lib/stack-support/lang-router.mjs 尚不存在。
 * 输入：内存世界里的纯 JS 项目夹具；【Agent】atb loop prompt；【公开接口】getLanguages / getLanguage。
 * 预期：loop prompt 标注 Node.js；getLanguages 返回 ['js']；getLanguage 返回 'js'。
 * 单号：REQ-20261218-002（SPEC-01 / SPEC-02 / SPEC-03）
 */
test('SC-01-01 纯JS项目识别为js', async function testPureJsProjectRoutesToJs(t) {
  // 输入：lang-router 模块、纯 JS 项目世界与夹具
  const router = await f_loadRouter();
  assert.ok(router, 'scripts/lib/stack-support/lang-router.mjs 应存在并可加载（骨架未实现，红灯）');
  const agent = f_seedWorld(t);
  await f_expectPromptStackLabel(t, agent, 'Node\\.js');
  const root = f_makeFixture(f_JS_ONLY);
  // 预期：纯 JS 项目只命中 js，主栈为 js
  assert.deepEqual(router.getLanguages(root), ['js'], '纯 JS 项目的 getLanguages 应为 [\'js\']');
  assert.equal(router.getLanguage(root), 'js', '纯 JS 项目的 getLanguage 应为 js');
});

/** 场景：SPEC-02 声明 typescript 依赖的项目同时命中 ts 与 js，主栈取 ts；CLI 标注含 TypeScript。
 * 实现前红灯：lang-router.mjs 尚不存在。
 * 输入：devDependencies 声明 typescript 的项目世界与夹具；【Agent】atb loop prompt；
 *       【公开接口】getLanguages / getLanguage。
 * 预期：loop prompt 标注 TypeScript；getLanguages 含 ts 与 js；getLanguage 返回 'ts'。
 * 单号：REQ-20261218-002（SPEC-02 / SPEC-03）
 */
test('SC-02-01 TS项目命中js与ts且主栈为ts', async function testTypeScriptProjectHitsBoth(t) {
  // 输入：lang-router 模块、声明 typescript 的项目世界与夹具
  const router = await f_loadRouter();
  assert.ok(router, 'scripts/lib/stack-support/lang-router.mjs 应存在并可加载（骨架未实现，红灯）');
  const agent = f_seedWorld(t, { typescript: true });
  await f_expectPromptStackLabel(t, agent, 'TypeScript');
  const root = f_makeFixture(f_TS);
  // 预期：ts 与 js 同时命中，主栈按 swift → ts → js 取 ts
  assert.deepEqual([...router.getLanguages(root)].sort(), ['js', 'ts'], 'TS 项目的 getLanguages 应含 js 与 ts');
  assert.equal(router.getLanguage(root), 'ts', 'TS 项目的 getLanguage 应为 ts');
});

/** 场景：SPEC-02 只有 Package.swift 的 SwiftPM 项目识别为 swift；CLI 标注含 Swift。
 * 实现前红灯：lang-router.mjs 尚不存在。
 * 输入：仅含 Package.swift 的项目世界与夹具；【Agent】atb loop prompt；
 *       【公开接口】getLanguages / getLanguage。
 * 预期：loop prompt 标注 Swift；getLanguages 返回 ['swift']；getLanguage 返回 'swift'。
 * 单号：REQ-20261218-002（SPEC-02 / SPEC-03）
 */
test('SC-02-02 Swift项目识别为swift', async function testSwiftProjectRoutesToSwift(t) {
  // 输入：lang-router 模块、仅含 Package.swift 的项目世界与夹具
  const router = await f_loadRouter();
  assert.ok(router, 'scripts/lib/stack-support/lang-router.mjs 应存在并可加载（骨架未实现，红灯）');
  const agent = f_seedWorld(t, { swift: true, typescript: false });
  await f_expectPromptStackLabel(t, agent, 'Swift');
  const root = f_makeFixture(f_SWIFT);
  // 预期：Swift 项目只命中 swift
  assert.deepEqual(router.getLanguages(root), ['swift'], 'Swift 项目的 getLanguages 应为 [\'swift\']');
  assert.equal(router.getLanguage(root), 'swift', 'Swift 项目的 getLanguage 应为 swift');
});

/** 场景：SPEC-02 混合项目（package.json 声明 typescript + Package.swift）三门语言全部命中，
 * 主栈按 swift → ts → js 取 swift；CLI 标注 TypeScript 与 Swift 并存。
 * 实现前红灯：lang-router.mjs 尚不存在。
 * 输入：同时含两类清单的混合项目世界与夹具；【Agent】atb loop prompt；
 *       【公开接口】getLanguages / getLanguage。
 * 预期：loop prompt 同时标注 TypeScript 与 Swift；getLanguages 恰含 js / ts / swift；getLanguage
 *       返回 'swift'。
 * 单号：REQ-20261218-002（SPEC-02 / SPEC-03）
 */
test('SC-02-03 混合项目全部命中且主栈为swift', async function testMixedProjectHitsAll(t) {
  // 输入：lang-router 模块、混合栈项目世界与夹具
  const router = await f_loadRouter();
  assert.ok(router, 'scripts/lib/stack-support/lang-router.mjs 应存在并可加载（骨架未实现，红灯）');
  const agent = f_seedWorld(t, { typescript: true, swift: true });
  const text = await f_expectPromptStackLabel(t, agent, 'TypeScript');
  assert.match(text, /litenvi 引入判定：[^\n]*技术栈：[^\n]*Swift/, '混合栈提示的技术栈标注应保留 Swift');
  const root = f_makeFixture(f_MIXED);
  // 预期：三门语言全部命中，主栈取 swift
  assert.deepEqual([...router.getLanguages(root)].sort(), ['js', 'swift', 'ts'], '混合项目的 getLanguages 应恰含 js / swift / ts');
  assert.equal(router.getLanguage(root), 'swift', '混合项目的 getLanguage 应按 swift → ts → js 取 swift');
});

/** 场景：SPEC-02 清单文件解析失败按「未声明」处理且不抛错——package.json 为非法 JSON 时
 * typescript 不命中，但 package.json 文件存在仍命中 js，Package.swift 存在命中 swift。
 * 实现前红灯：lang-router.mjs 尚不存在。
 * 输入：非法 package.json + 合法 Package.swift 的项目世界与夹具；【Agent】atb loop prompt；
 *       【公开接口】getLanguages / getLanguage。
 * 预期：loop prompt 成功（清单损坏不炸提示词）；识别不抛错；getLanguages 为 ['js','swift']；
 *       getLanguage 返回 'swift'。
 * 单号：REQ-20261218-002（SPEC-02 / SPEC-03）
 */
test('SC-02-04 清单损坏按未声明处理且不抛错', async function testBrokenManifestTreatedAsUndeclared(t) {
  // 输入：lang-router 模块、清单损坏的项目世界与夹具
  const router = await f_loadRouter();
  assert.ok(router, 'scripts/lib/stack-support/lang-router.mjs 应存在并可加载（骨架未实现，红灯）');
  const agent = f_seedWorld(t, { swift: true, brokenManifest: true });
  const prompt = await agent.run(['loop', 'prompt']);
  assert.equal(prompt.code, 0, `清单损坏时调度提示词仍应成功生成：${prompt.err || prompt.out}`);
  const root = f_makeFixture(f_BROKEN);
  // 预期：识别不抛错，损坏清单只影响 typescript 命中
  assert.deepEqual([...router.getLanguages(root)].sort(), ['js', 'swift'], '清单损坏时应命中 js 与 swift、不命中 ts');
  assert.equal(router.getLanguage(root), 'swift', '清单损坏项目的 getLanguage 仍应为 swift');
});

/** 场景：SPEC-08 空目录（无任何清单）未识别——getLanguages 返回空、getLanguage 返回空，
 * 不抛错（调用方据此走 V1 模式提示，不报错）；CLI 标注维持 Node.js 现状。
 * 实现前红灯：lang-router.mjs 尚不存在。
 * 输入：未声明 typescript 的项目世界与空夹具；【Agent】atb loop prompt；
 *       【公开接口】getLanguages / getLanguage。
 * 预期：loop prompt 标注 Node.js；getLanguages 返回 []；getLanguage 返回 ''。
 * 单号：REQ-20261218-002（SPEC-08 / SPEC-03）
 */
test('SC-08-01 未识别项目返回空且不抛错', async function testUnrecognizedProjectReturnsEmpty(t) {
  // 输入：lang-router 模块、项目世界与空目录夹具
  const router = await f_loadRouter();
  assert.ok(router, 'scripts/lib/stack-support/lang-router.mjs 应存在并可加载（骨架未实现，红灯）');
  const agent = f_seedWorld(t);
  await f_expectPromptStackLabel(t, agent, 'Node\\.js');
  const root = f_makeFixture({});
  // 预期：未识别返回空值且不抛错
  assert.deepEqual(router.getLanguages(root), [], '未识别项目的 getLanguages 应为空数组');
  assert.equal(router.getLanguage(root), '', '未识别项目的 getLanguage 应为空字符串');
});
