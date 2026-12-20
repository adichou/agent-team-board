// REQ-20261216-008 不同技术栈，生成的源文件和测试用例文件按对应技术栈编写（本单红灯用例）。
// 覆盖面：v2（litenvi 测试驱动）项目的提示词装配——package.json 声明 typescript 时，
// AI 分析领取提示（atb refine next）与 AI 开发调度提示词（atb loop prompt）的技术栈标注
// 应含 TypeScript，并写明「源文件按 TypeScript（.ts）生成、测试用例文件用 .test.ts 命名」；
// 混合栈（Node + TypeScript + Swift）标注并存；未声明 typescript 的项目维持现状不误标（护栏）。
// 实现前红灯：技术栈识别只认 Node.js / Swift（scripts/lib/litenvi-policy.mjs），提示词不含
// TypeScript 标注与生成约定——SC-01 ～ SC-03 红在标注缺失与指引缺失；护栏用例当前即绿，
// 是守护性口径，不随本单登记。
// 驱动边界：真实 atb CLI（模拟 Agent 经宿主终端工具执行，经安装快照入口）在 lite 内存世界执行；
// 独立观测：两条公开入口的命令输出原文。用例注释按四要素，断言逐条带诊断。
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

// 私有：装配独立 v2 项目世界并返回模拟 Agent。typescript 唯一决定种子项目 package.json
// 是否声明 typescript 依赖（BUG-20261217-007：基础清单照抄本仓 package.json，本仓自
// REQ-20261216-009 起自带 typescript，未声明场景必须显式剥除，防止基础清单演变悄悄把
// 「未声明」翻成「已声明」，护栏误报）；swift 控制是否附带声明 litenvi-swift 的
// Package.swift（混合栈场景）。项目与其条目工作区是同级目录：依赖链接放在共同物理父目录上，
// Node 的真实依赖解析同时服务内存项目与其条目工作区。链接必须在 t_mock 前经 lite-fs 的真实直通创建。
function f_seedWorld(t, { typescript = false, swift = false } = {}) {
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-stack-prompts-')));
  const f_ROOT = path.join(f_TEMP, 'project');
  fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP, 'node_modules'), 'dir');
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  const f_ID = 'REQ-20261216-008';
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
    createdAt: '2026-12-16T00:00:00.000Z', updatedAt: '2026-12-16T00:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [],
  }));
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  const manifest = { ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), bin: { atb: 'scripts/atb.mjs' } };
  // 本仓清单自 REQ-20261218-014 起显式声明 atb.language=js，夹具语言只由夹具参数决定，不继承宿主仓的显式声明
  delete manifest.atb;
  manifest.dependencies = { ...manifest.dependencies };
  manifest.devDependencies = { ...manifest.devDependencies };
  if (typescript) {
    manifest.devDependencies.typescript = '5.9.3';
  } else {
    // 未声明场景按夹具契约显式剥除（含本仓清单自带的 dependencies 声明），不留继承残留
    delete manifest.dependencies.typescript;
    delete manifest.devDependencies.typescript;
  }
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
  if (swift) fs.writeFileSync(`${f_ROOT}/Package.swift`, f_SWIFT_MANIFEST);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return i_createMockAgent({ projectRoot: f_ROOT });
}

/** 场景：SC-01 声明 typescript 的 v2 项目，AI 分析领取提示标注 TypeScript 技术栈并写明生成约定。
 * 实现前红灯：识别只认 Node.js / Swift，提示词只有「技术栈：Node.js」且无 TypeScript 生成约定。
 * 输入：package.json devDependencies 声明 typescript 的 v2 项目世界；【Agent】atb refine next。
 * 预期 1：领取成功，输出「litenvi 引入判定」行技术栈标注含 TypeScript。
 * 预期 2：输出写明 AI 生成的源文件按 TypeScript（.ts）编写。
 * 预期 3：输出写明测试用例文件用 .test.ts 命名。
 * 单号：REQ-20261216-008（SPEC-01 / SPEC-02）
 */
test('SC-01 TS项目分析领取提示标注TypeScript并写明生成约定', async function testRefineNextAnnotatesTypeScriptStack(t) {
  // 输入：声明 typescript 的 v2 项目世界，领取 AI 分析
  const agent = f_seedWorld(t, { typescript: true });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1']);
  assert.equal(next.code, 0, `领取应成功：${next.err || next.out}`);
  const text = `${next.out}\n${next.err}`;
  // 预期 1：技术栈标注含 TypeScript
  assert.match(text, /litenvi 引入判定：[^\n]*技术栈：[^\n]*TypeScript/, 'TS 项目的分析领取提示技术栈标注应含 TypeScript');
  // 预期 2：写明源文件按 TypeScript（.ts）生成
  assert.match(text, /[^\n]*源文件[^\n]*\.ts/, '分析领取提示应写明 AI 生成的源文件按 TypeScript（.ts）编写');
  // 预期 3：写明测试用例文件用 .test.ts 命名
  assert.match(text, /[^\n]*\.test\.ts/, '分析领取提示应写明测试用例文件用 .test.ts 命名');
});

/** 场景：SC-02 同一 TS 项目，AI 开发调度提示词写明同一生成约定与技术栈标注。
 * 实现前红灯：loop prompt 装配同一 litenvi 指令来源，同样不含 TypeScript 标注与生成约定。
 * 输入：package.json devDependencies 声明 typescript 的 v2 项目世界；【Agent】atb loop prompt。
 * 预期 1：提示词成功生成，技术栈标注含 TypeScript。
 * 预期 2：提示词写明源文件按 TypeScript（.ts）生成。
 * 预期 3：提示词写明测试用例文件用 .test.ts 命名。
 * 单号：REQ-20261216-008（SPEC-02）
 */
test('SC-02 TS项目开发调度提示词写明同一生成约定', async function testLoopPromptStatesTypeScriptConventions(t) {
  // 输入：声明 typescript 的 v2 项目世界，生成开发主调度提示词
  const agent = f_seedWorld(t, { typescript: true });
  const prompt = await agent.run(['loop', 'prompt']);
  assert.equal(prompt.code, 0, `调度提示词应成功生成：${prompt.err || prompt.out}`);
  const text = `${prompt.out}\n${prompt.err}`;
  // 预期 1：技术栈标注含 TypeScript
  assert.match(text, /litenvi 引入判定：[^\n]*技术栈：[^\n]*TypeScript/, 'TS 项目的开发调度提示词技术栈标注应含 TypeScript');
  // 预期 2：写明源文件按 TypeScript（.ts）生成
  assert.match(text, /[^\n]*源文件[^\n]*\.ts/, '开发调度提示词应写明 AI 生成的源文件按 TypeScript（.ts）编写');
  // 预期 3：写明测试用例文件用 .test.ts 命名
  assert.match(text, /[^\n]*\.test\.ts/, '开发调度提示词应写明测试用例文件用 .test.ts 命名');
});

/** 场景：SC-03 混合栈项目（Node + TypeScript + Swift）技术栈标注并存、生成约定并存。
 * 实现前红灯：TypeScript 不参与识别，技术栈行只有 Node.js 与 Swift。
 * 输入：package.json 声明 typescript 且 Package.swift 声明 litenvi-swift 的 v2 项目世界；
 *       【Agent】atb refine next。
 * 预期 1：领取成功，技术栈行同时标注 TypeScript 与 Swift。
 * 预期 2：输出仍写明测试用例文件用 .test.ts 命名（TypeScript 生成约定在混合栈不缺位）。
 * 单号：REQ-20261216-008（SPEC-01 / SPEC-03）
 */
test('SC-03 混合栈项目技术栈标注并存且生成约定并存', async function testMixedStackAnnotationCoexists(t) {
  // 输入：同时声明 typescript 与 litenvi-swift 的混合栈世界，领取 AI 分析
  const agent = f_seedWorld(t, { typescript: true, swift: true });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1']);
  assert.equal(next.code, 0, `领取应成功：${next.err || next.out}`);
  const text = `${next.out}\n${next.err}`;
  // 预期 1：技术栈行同时标注 TypeScript 与 Swift（并存、不互相覆盖）
  assert.match(text, /litenvi 引入判定：[^\n]*技术栈：[^\n]*TypeScript/, '混合栈提示的技术栈标注应含 TypeScript');
  assert.match(text, /litenvi 引入判定：[^\n]*技术栈：[^\n]*Swift/, '混合栈提示的技术栈标注应保留 Swift');
  // 预期 2：TypeScript 生成约定在混合栈不缺位
  assert.match(text, /[^\n]*\.test\.ts/, '混合栈提示应写明测试用例文件用 .test.ts 命名');
});

/** 场景：护栏——未声明 typescript 的 v2 项目维持现状（不误标、不出现 TypeScript 字样）。
 * 该口径当前实现已满足（识别里没有 TypeScript），属守护性断言，不随本单登记红灯；
 * 防止实现把 TypeScript 标注无差别加给所有 Node 项目。
 * 输入：不声明 typescript 的 v2 项目世界；【Agent】atb refine next 与 atb loop prompt。
 * 预期 1：分析领取提示技术栈标注为 Node.js，全文无 TypeScript 字样。
 * 预期 2：开发调度提示词同样无 TypeScript 字样且标注 Node.js。
 * 单号：REQ-20261216-008（SPEC-03 护栏）
 */
test('SC-04 未声明typescript的项目维持现状不误标', async function testNonTypeScriptProjectsKeepCurrentPrompt(t) {
  // 输入：不声明 typescript 的 v2 项目世界
  const agent = f_seedWorld(t, { typescript: false });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1']);
  assert.equal(next.code, 0, `领取应成功：${next.err || next.out}`);
  const refineText = `${next.out}\n${next.err}`;
  // 预期 1：技术栈标注维持 Node.js，无 TypeScript 字样
  assert.match(refineText, /litenvi 引入判定：[^\n]*技术栈：[^\n]*Node\.js/, '未声明 typescript 项目的技术栈标注应维持 Node.js');
  assert.doesNotMatch(refineText, /TypeScript/, '未声明 typescript 项目的分析提示不应出现 TypeScript 字样');
  const prompt = await agent.run(['loop', 'prompt']);
  assert.equal(prompt.code, 0, `调度提示词应成功生成：${prompt.err || prompt.out}`);
  const promptText = `${prompt.out}\n${prompt.err}`;
  // 预期 2：调度提示词同样无 TypeScript 字样且标注 Node.js
  assert.match(promptText, /litenvi 引入判定：[^\n]*技术栈：[^\n]*Node\.js/, '调度提示词技术栈标注应维持 Node.js');
  assert.doesNotMatch(promptText, /TypeScript/, '未声明 typescript 项目的调度提示词不应出现 TypeScript 字样');
});
