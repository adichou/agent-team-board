// REQ-20261218-002 语言路由用例（SPEC-01 / SPEC-02 / SPEC-03 / SPEC-08）：当前项目主技术栈
// 语言识别的六类项目夹具回归——纯 JS、TS、Swift、混合、清单损坏、未识别。
// 修订（REQ-20261218-011，分析轮）：栈目录契约与骨架导出统一改 i_ 前缀、package.json exports
// 段移除（人工决策 2026-12-18），lang-router 不再是对外入口面文件，测试不得直接导入该模块或
// 调用其公开接口（atb/no-out-of-level-access）。本组用例改为仅经 CLI 可观测入口断言：在 lite
// 内存世界按夹具类型播种项目根，经真实 atb CLI 生成 loop prompt，核对退出码与技术栈标注文字
// 维持现状（SPEC-03 回归随例守护）；识别结果经标注文字与命令成败间接核验，模块内部返回值不再
// 直接断言。方法名与文件保持不变，REQ-20261218-002 的用例登记引用无需改名。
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

// 私有：装配独立项目世界并返回模拟 Agent（复用 REQ-20261216-008 用例的装配口径）。typescript /
// swift 控制项目清单内容；brokenManifest 把 package.json 写成非法 JSON（清单损坏夹具）；noManifest
// 不写 package.json（未识别夹具，REQ-20261218-011 修订后经 CLI 观察未识别路径）。
function f_seedWorld(t, { typescript = false, swift = false, brokenManifest = false, noManifest = false } = {}) {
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
  if (!noManifest) {
    const manifest = { ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), bin: { atb: 'scripts/atb.mjs' } };
    // 本仓清单自 REQ-20261218-014 起显式声明 atb.language=js，夹具语言只由夹具参数决定，不继承宿主仓的显式声明
    delete manifest.atb;
    // 夹具修订（REQ-20261218-011）：真实清单 dependencies 自带 typescript，复制后「未声明
    // typescript」前提失效（同 BUG-20261218-002 在 stack-aware-prompts 夹具上的问题）——默认
    // 从两个依赖分组剔除 typescript，typescript: true 时再按 devDependencies 显式声明。
    for (const group of ['dependencies', 'devDependencies']) {
      if (manifest[group]) delete manifest[group].typescript;
    }
    if (typescript) manifest.devDependencies = { ...manifest.devDependencies, typescript: '5.9.3' };
    fs.writeFileSync(`${f_ROOT}/package.json`, brokenManifest ? '{ broken json' : `${JSON.stringify(manifest, null, 2)}\n`);
  }
  if (swift) fs.writeFileSync(`${f_ROOT}/Package.swift`, f_SWIFT_MANIFEST);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return i_createMockAgent({ projectRoot: f_ROOT });
}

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
 * REQ-20261218-011 修订：识别结果改经 loop prompt 标注与命令成败核验，不再直接调用 lang-router
 * 公开接口（栈目录导出统一 i_ 前缀后该模块非入口面，测试不得直引）。
 * 输入：内存世界里的纯 JS 项目（package.json 存在、未声明 typescript）；【Agent】atb loop prompt。
 * 预期：loop prompt 退出码 0，技术栈标注含 Node.js（js 命中、且不含 TypeScript 与 Swift 标注）。
 * 单号：REQ-20261218-002（SPEC-01 / SPEC-02 / SPEC-03）
 */
test('SC-01-01 纯JS项目识别为js', async function testPureJsProjectRoutesToJs(t) {
  // 输入：纯 JS 项目世界
  const agent = f_seedWorld(t);
  const text = await f_expectPromptStackLabel(t, agent, 'Node\\.js');
  // 预期：纯 JS 项目只命中 js——标注不含 TypeScript 与 Swift
  assert.doesNotMatch(text, /技术栈：[^\n]*TypeScript/, '纯 JS 项目的标注不应含 TypeScript');
  assert.doesNotMatch(text, /技术栈：[^\n]*Swift/, '纯 JS 项目的标注不应含 Swift');
});

/** 场景：SPEC-02 声明 typescript 依赖的项目同时命中 ts 与 js，主栈取 ts；CLI 标注含 TypeScript。
 * REQ-20261218-011 修订：断言入口同 SC-01-01，改经 loop prompt 标注核验。
 * 输入：devDependencies 声明 typescript 的项目世界；【Agent】atb loop prompt。
 * 预期：loop prompt 退出码 0，标注含 TypeScript（ts 命中）且保留 Node.js 标注（js 同时命中）。
 * 单号：REQ-20261218-002（SPEC-02 / SPEC-03）
 */
test('SC-02-01 TS项目命中js与ts且主栈为ts', async function testTypeScriptProjectHitsBoth(t) {
  // 输入：声明 typescript 的项目世界
  const agent = f_seedWorld(t, { typescript: true });
  const text = await f_expectPromptStackLabel(t, agent, 'TypeScript');
  // 预期：ts 与 js 同时命中——Node.js 标注保留
  assert.match(text, /技术栈：[^\n]*Node\.js/, 'TS 项目的标注应保留 Node.js（js 同时命中）');
});

/** 场景：SPEC-02 只有 Package.swift 的 SwiftPM 项目识别为 swift；CLI 标注含 Swift。
 * REQ-20261218-011 修订：断言入口同 SC-01-01，改经 loop prompt 标注核验。
 * 输入：仅含 Package.swift（另有 atb 运行所需的清单之外文件）的项目世界；【Agent】atb loop prompt。
 * 预期：loop prompt 退出码 0，技术栈标注含 Swift 且不含 TypeScript。
 * 单号：REQ-20261218-002（SPEC-02 / SPEC-03）
 */
test('SC-02-02 Swift项目识别为swift', async function testSwiftProjectRoutesToSwift(t) {
  // 输入：仅含 Package.swift 的项目世界（swift: true 且不声明 typescript）
  const agent = f_seedWorld(t, { swift: true, typescript: false });
  const text = await f_expectPromptStackLabel(t, agent, 'Swift');
  // 预期：Swift 项目不命中 ts——标注不含 TypeScript
  assert.doesNotMatch(text, /技术栈：[^\n]*TypeScript/, 'Swift 项目的标注不应含 TypeScript');
});

/** 场景：SPEC-02 混合项目（package.json 声明 typescript + Package.swift）三门语言全部命中，
 * 主栈按 swift → ts → js 取 swift；CLI 标注 TypeScript 与 Swift 并存。
 * REQ-20261218-011 修订：断言入口同 SC-01-01，改经 loop prompt 标注核验。
 * 输入：同时含两类清单的混合项目世界；【Agent】atb loop prompt。
 * 预期：loop prompt 退出码 0，标注同时含 TypeScript 与 Swift（三门语言全部命中的可观测形态）。
 * 单号：REQ-20261218-002（SPEC-02 / SPEC-03）
 */
test('SC-02-03 混合项目全部命中且主栈为swift', async function testMixedProjectHitsAll(t) {
  // 输入：混合栈项目世界
  const agent = f_seedWorld(t, { typescript: true, swift: true });
  const text = await f_expectPromptStackLabel(t, agent, 'TypeScript');
  // 预期：三门语言全部命中——Swift 标注并存、Node.js 标注保留
  assert.match(text, /技术栈：[^\n]*Swift/, '混合栈提示的技术栈标注应保留 Swift');
  assert.match(text, /技术栈：[^\n]*Node\.js/, '混合栈提示的技术栈标注应保留 Node.js（js 同时命中）');
});

/** 场景：SPEC-02 清单文件解析失败按「未声明」处理且不抛错——package.json 为非法 JSON 时
 * 清单推导按未声明处理，提示词走 V1 装配且不出现技术栈标注。
 * REQ-20261218-011 修订：断言入口同 SC-01-01，改经 loop prompt 命令成败与判定行核验；损坏清单
 * 下识别数组（js / swift）不再可经 CLI 观察标注（V1 判定行无技术栈段），数组级精度转未覆盖范围。
 * 输入：非法 package.json + 合法 Package.swift 的项目世界；【Agent】atb loop prompt。
 * 预期：loop prompt 成功（清单损坏不炸提示词）；判定行为 v1 模式（清单按未声明处理）且技术栈
 *       标注段不出现 TypeScript。
 * 单号：REQ-20261218-002（SPEC-02 / SPEC-03）
 */
test('SC-02-04 清单损坏按未声明处理且不抛错', async function testBrokenManifestTreatedAsUndeclared(t) {
  // 输入：清单损坏的项目世界
  const agent = f_seedWorld(t, { swift: true, brokenManifest: true });
  const prompt = await agent.run(['loop', 'prompt']);
  // 预期：清单损坏不放大故障，命令成功且按未声明走 V1 装配
  assert.equal(prompt.code, 0, `清单损坏时调度提示词仍应成功生成：${prompt.err || prompt.out}`);
  const text = `${prompt.out}\n${prompt.err}`;
  assert.match(text, /litenvi 引入判定：[^\n]*（v1 模式）/, '清单损坏时引入判定应按未声明走 v1 模式');
  assert.doesNotMatch(text, /技术栈：[^\n]*TypeScript/, '清单损坏项目的标注不应含 TypeScript（ts 不命中）');
});

/** 场景：SPEC-08 未识别项目（无任何清单）不报错——调用方按现状走 V1 模式提示，识别返回空值，
 * 命令正常完成；标注不出现任何已识别技术栈。
 * REQ-20261218-011 修订：原「空目录夹具 + getLanguages 返回 []」的直调断言改为无清单项目世界经
 * loop prompt 观察未识别路径（识别函数改 i_ 前缀后无测试可达入口）。
 * 输入：不写 package.json、不含 Package.swift 的项目世界；【Agent】atb loop prompt。
 * 预期：loop prompt 退出码 0（未识别不报错），标注不含 Node.js / TypeScript / Swift 任一。
 * 单号：REQ-20261218-002（SPEC-08 / SPEC-03）
 */
test('SC-08-01 未识别项目返回空且不抛错', async function testUnrecognizedProjectReturnsEmpty(t) {
  // 输入：无清单项目世界
  const agent = f_seedWorld(t, { noManifest: true });
  const prompt = await agent.run(['loop', 'prompt']);
  // 预期：未识别不报错，命令正常完成、按未声明走 V1 装配且标注不含任何已识别技术栈
  assert.equal(prompt.code, 0, `未识别项目调度提示词应成功生成：${prompt.err || prompt.out}`);
  const text = `${prompt.out}\n${prompt.err}`;
  assert.match(text, /litenvi 引入判定：[^\n]*（v1 模式）/, '未识别项目的引入判定应按未声明走 v1 模式');
  assert.doesNotMatch(text, /技术栈：[^\n]*(Node\.js|TypeScript|Swift)/, '未识别项目的技术栈标注不应含任何已识别技术栈');
});
