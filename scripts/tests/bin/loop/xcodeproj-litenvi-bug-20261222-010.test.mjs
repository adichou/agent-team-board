// BUG-20261222-010 Xcode 工程仅在 project.pbxproj 声明 litenvi-swift 时可能被判为 v1（本单红灯用例）。
// 覆盖面：v1/v2 判定对 project.pbxproj 实际声明的本地与远程 litenvi-swift 包引用的识别——
// 仅 Xcode 工程（SC-01 本地引用、SC-02 远程引用）、工具 Package.swift 与 .xcodeproj 并存
// （SC-03，真实案例 cam-media-man 形态）都应进入 v2；只有注释、无关名称或未声明依赖的工程
// 沿用原判定（SC-04 护栏 + 真实声明翻转对照）。
// 实现前红灯：判定只读 package.json 与 Package.swift（scripts/lib/litenvi-policy.mjs 的
// f_litenviEnabledFromManifest），从不读 pbxproj——SC-01 ～ SC-03 红在 v2 判定缺失（当前判 v1）；
// SC-04 红在翻转对照（真实声明应判 v2，当前判 v1），注释与无关名称的护栏断言当前即绿、随本例
// 一并锁定，防止修复用全文子串匹配把注释或相近名称误翻成 v2。
// 驱动边界：真实 atb CLI（模拟 Agent 经宿主终端工具执行）在 lite 内存世界执行；独立观测为
// atb refine next 与 atb loop prompt 输出原文中的「litenvi 引入判定」行。
// 依据（只读样例）：cam-media-man 根 Package.swift 为工具清单（CamMediaManTooling，仅依赖
// ../atb-swift-lint），cam-media-man.xcodeproj/project.pbxproj 经 XCLocalSwiftPackageReference
// 声明 ../litenvi-swift（packageReferences 与 XCLocalSwiftPackageReference 节），其 iOS 测试真实
// 消费 litenvi-swift 的 LiteUITesting；2026-12-22 实测 ATB 判定 v1。夹具 pbxproj 按其真实结构仿造。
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
const f_ID = 'BUG-20261222-010';

// ---------- pbxproj 夹具（结构仿造 cam-media-man.xcodeproj/project.pbxproj，只保留关键节） ----------

// 真实声明本地包：XCLocalSwiftPackageReference "../litenvi-swift"（quoted 与 unquoted 两种真实
// 写法并存），与无关本地包 ../CamMediaKit、无关远程包 SwiftLintPlugins 及产品依赖
//（XCSwiftPackageProductDependency 经 package = <uuid> 指向包引用）并存——判定须按声明本体精确
// 识别，不按注释字样、不按产品名。
const f_PBX_LOCAL_LITENVI = [
  '// !$*UTF8*$!',
  '{',
  '\tarchiveVersion = 1;',
  '\tclasses = {};',
  '\tobjectVersion = 77;',
  '\tobjects = {',
  '',
  '/* Begin PBXProject section */',
  '\t\t2875DEF72FB19655008A2EFB /* Project object */ = {',
  '\t\t\tisa = PBXProject;',
  '\t\t\tattributes = {',
  '\t\t\t\tBuildIndependentTargetsInParallel = 1;',
  '\t\t\t\tLastSwiftUpdateCheck = 7710;',
  '\t\t\t};',
  '\t\t\tdevelopmentRegion = en;',
  '\t\t\thasScannedForEncodings = 0;',
  '\t\t\tknownRegions = (',
  '\t\t\t\t"zh-Hans",',
  '\t\t\t\ten,',
  '\t\t\t\tBase,',
  '\t\t\t);',
  '\t\t\tmainGroup = 2875DEF72FB19655008A2EFB;',
  '\t\t\tminimizedProjectReferenceProxies = 1;',
  '\t\t\tpackageReferences = (',
  '\t\t\t\tA7B510000000000000000001 /* XCRemoteSwiftPackageReference "SwiftLintPlugins" */,',
  '\t\t\t\tC0DEB0002FBD000000000000 /* XCLocalSwiftPackageReference "../litenvi-swift" */,',
  '\t\t\t\tC0DEC0000000000000000000 /* XCLocalSwiftPackageReference "../CamMediaKit" */,',
  '\t\t\t);',
  '\t\t\tpreferredProjectObjectVersion = 77;',
  '\t\t\tprojectDirPath = "";',
  '\t\t\tprojectRoot = "";',
  '\t\t};',
  '/* End PBXProject section */',
  '',
  '/* Begin XCLocalSwiftPackageReference section */',
  '\t\tC0DEB0002FBD000000000000 /* XCLocalSwiftPackageReference "../litenvi-swift" */ = {',
  '\t\t\tisa = XCLocalSwiftPackageReference;',
  '\t\t\trelativePath = "../litenvi-swift";',
  '\t\t};',
  '\t\tC0DEC0000000000000000000 /* XCLocalSwiftPackageReference "../CamMediaKit" */ = {',
  '\t\t\tisa = XCLocalSwiftPackageReference;',
  '\t\t\trelativePath = ../CamMediaKit;',
  '\t\t};',
  '/* End XCLocalSwiftPackageReference section */',
  '',
  '/* Begin XCRemoteSwiftPackageReference section */',
  '\t\tA7B510000000000000000001 /* XCRemoteSwiftPackageReference "SwiftLintPlugins" */ = {',
  '\t\t\tisa = XCRemoteSwiftPackageReference;',
  '\t\t\trequirement = {',
  '\t\t\t\tkind = upToNextMajorVersion;',
  '\t\t\t\tminimumVersion = 0.6.0;',
  '\t\t\t};',
  '\t\t\trepositoryURL = "https://github.com/SwiftLint/SwiftLintPlugins";',
  '\t\t};',
  '/* End XCRemoteSwiftPackageReference section */',
  '',
  '/* Begin XCSwiftPackageProductDependency section */',
  '\t\t2827BF183090210B00267009 /* LiteUITesting */ = {',
  '\t\t\tisa = XCSwiftPackageProductDependency;',
  '\t\t\tpackage = C0DEB0002FBD000000000000 /* XCLocalSwiftPackageReference "../litenvi-swift" */;',
  '\t\t\tproductName = LiteUITesting;',
  '\t\t};',
  '/* End XCSwiftPackageProductDependency section */',
  '\t};',
  '\trootObject = 2875DEF72FB19655008A2EFB /* Project object */;',
  '}',
].join('\n');

// 真实声明远程包：XCRemoteSwiftPackageReference 的 repositoryURL 指向 litenvi-swift.git
//（末段名去 .git 后为 litenvi-swift），工程里没有任何本地 litenvi-swift 引用。
const f_PBX_REMOTE_LITENVI = [
  '// !$*UTF8*$!',
  '{',
  '\tarchiveVersion = 1;',
  '\tclasses = {};',
  '\tobjectVersion = 77;',
  '\tobjects = {',
  '',
  '/* Begin PBXProject section */',
  '\t\t2875DEF72FB19655008A2EFB /* Project object */ = {',
  '\t\t\tisa = PBXProject;',
  '\t\t\tdevelopmentRegion = en;',
  '\t\t\tmainGroup = 2875DEF72FB19655008A2EFB;',
  '\t\t\tpackageReferences = (',
  '\t\t\t\tA7B510000000000000000002 /* XCRemoteSwiftPackageReference "litenvi-swift" */,',
  '\t\t\t);',
  '\t\t\tprojectDirPath = "";',
  '\t\t\tprojectRoot = "";',
  '\t\t};',
  '/* End PBXProject section */',
  '',
  '/* Begin XCRemoteSwiftPackageReference section */',
  '\t\tA7B510000000000000000002 /* XCRemoteSwiftPackageReference "litenvi-swift" */ = {',
  '\t\t\tisa = XCRemoteSwiftPackageReference;',
  '\t\t\trequirement = {',
  '\t\t\t\tkind = upToNextMajorVersion;',
  '\t\t\t\tminimumVersion = 1.3.0;',
  '\t\t\t};',
  '\t\t\trepositoryURL = "https://github.com/adichou/litenvi-swift.git";',
  '\t\t};',
  '/* End XCRemoteSwiftPackageReference section */',
  '\t};',
  '\trootObject = 2875DEF72FB19655008A2EFB /* Project object */;',
  '}',
].join('\n');

// 只有注释：litenvi-swift 字样（含 relativePath = "../litenvi-swift" 原文）只出现在 /* */ 注释里，
// 工程实际只声明 ../CamMediaKit——按声明本体判定时不得翻转；全文子串匹配会被此处绊倒。
const f_PBX_COMMENT_ONLY = [
  '// !$*UTF8*$!',
  '{',
  '\tarchiveVersion = 1;',
  '\tclasses = {};',
  '\tobjectVersion = 77;',
  '\tobjects = {',
  '',
  '/* Begin PBXProject section */',
  '\t\t2875DEF72FB19655008A2EFB /* Project object */ = {',
  '\t\t\tisa = PBXProject;',
  '\t\t\tmainGroup = 2875DEF72FB19655008A2EFB;',
  '\t\t\tpackageReferences = (',
  '\t\t\t\tC0DEC0000000000000000000 /* XCLocalSwiftPackageReference "../CamMediaKit" */,',
  '\t\t\t);',
  '\t\t\tprojectDirPath = "";',
  '\t\t\tprojectRoot = "";',
  '\t\t};',
  '/* End PBXProject section */',
  '',
  '/* 暂停使用：XCLocalSwiftPackageReference "../litenvi-swift"（relativePath = "../litenvi-swift"）',
  '   待本地包恢复后再重新引入，恢复前不参与依赖判定 */',
  '',
  '/* Begin XCLocalSwiftPackageReference section */',
  '\t\tC0DEC0000000000000000000 /* XCLocalSwiftPackageReference "../CamMediaKit" */ = {',
  '\t\t\tisa = XCLocalSwiftPackageReference;',
  '\t\t\trelativePath = ../CamMediaKit;',
  '\t\t};',
  '/* End XCLocalSwiftPackageReference section */',
  '\t};',
  '\trootObject = 2875DEF72FB19655008A2EFB /* Project object */;',
  '}',
].join('\n');

// 无关名称：实际声明的本地包是 ../CamMediaKit 与 ../litenvi-swift-kit（名称相近但末段名不是
// litenvi-swift），远程包 SwiftLintPlugins 与 litenvi-swift 无关——末段名精确比对时都不算声明。
const f_PBX_UNRELATED = [
  '// !$*UTF8*$!',
  '{',
  '\tarchiveVersion = 1;',
  '\tclasses = {};',
  '\tobjectVersion = 77;',
  '\tobjects = {',
  '',
  '/* Begin PBXProject section */',
  '\t\t2875DEF72FB19655008A2EFB /* Project object */ = {',
  '\t\t\tisa = PBXProject;',
  '\t\t\tmainGroup = 2875DEF72FB19655008A2EFB;',
  '\t\t\tpackageReferences = (',
  '\t\t\t\tA7B510000000000000000001 /* XCRemoteSwiftPackageReference "SwiftLintPlugins" */,',
  '\t\t\t\tC0DEC0000000000000000000 /* XCLocalSwiftPackageReference "../CamMediaKit" */,',
  '\t\t\t\tC0DED0000000000000000000 /* XCLocalSwiftPackageReference "../litenvi-swift-kit" */,',
  '\t\t\t);',
  '\t\t\tprojectDirPath = "";',
  '\t\t\tprojectRoot = "";',
  '\t\t};',
  '/* End PBXProject section */',
  '',
  '/* Begin XCLocalSwiftPackageReference section */',
  '\t\tC0DED0000000000000000000 /* XCLocalSwiftPackageReference "../litenvi-swift-kit" */ = {',
  '\t\t\tisa = XCLocalSwiftPackageReference;',
  '\t\t\trelativePath = "../litenvi-swift-kit";',
  '\t\t};',
  '\t\tC0DEC0000000000000000000 /* XCLocalSwiftPackageReference "../CamMediaKit" */ = {',
  '\t\t\tisa = XCLocalSwiftPackageReference;',
  '\t\t\trelativePath = ../CamMediaKit;',
  '\t\t};',
  '/* End XCLocalSwiftPackageReference section */',
  '',
  '/* Begin XCRemoteSwiftPackageReference section */',
  '\t\tA7B510000000000000000001 /* XCRemoteSwiftPackageReference "SwiftLintPlugins" */ = {',
  '\t\t\tisa = XCRemoteSwiftPackageReference;',
  '\t\t\trepositoryURL = "https://github.com/SwiftLint/SwiftLintPlugins";',
  '\t\t};',
  '/* End XCRemoteSwiftPackageReference section */',
  '\t};',
  '\trootObject = 2875DEF72FB19655008A2EFB /* Project object */;',
  '}',
].join('\n');

// 工具 Package.swift（仿 cam-media-man 根清单）：包名 CamMediaManTooling，只声明工具依赖
// ../atb-swift-lint，不含 litenvi-swift——判定不得凭这份清单翻成 v2。
const f_TOOL_SWIFT_MANIFEST = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  '',
  'let package = Package(',
  '    name: "CamMediaManTooling",',
  '    dependencies: [',
  '        .package(path: "../atb-swift-lint")',
  '    ],',
  '    targets: [',
  '        .testTarget(name: "ConfigTests", path: "Tests/Config")',
  '    ]',
  ')',
].join('\n');

// 私有：装配独立项目世界并返回模拟 Agent。projectFiles 的键值对（项目根相对路径 → 内容）在
// Git 基线提交前写入项目根。项目根默认不带 package.json——litenvi 判定的信号只来自夹具清单
// 本身；装配与 bin/loop 既有世界一致：看板数据落 lite 内存卷，Git 用真 Git（lite-cmd-git），
// CLI 经模拟 Agent 的宿主终端工具完整执行。同一测试内的多个世界（SC-04）顺序装配：真实临时
// 目录与 node_modules 链接在内存卷卸载态下经门面直通创建（mkdtempSync 无内存实现、卷内符号
// 链接对真实模块解析不可见），随后重装内存卷写入项目文件；先完成的世界此后不再读取，卷随
// 重装清空互不串场，lite-process 世界随装配切换 cwd。
function f_seedWorld(t, projectFiles) {
  fs.t_unmock();
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-pbxproj-litenvi-')));
  const f_ROOT = path.join(f_TEMP, 'project');
  fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP, 'node_modules'), 'dir');
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  const f_DOC = `${f_BOARD}/data/bugs/${f_ID}`;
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
  liteProcess.t_unmock();
  liteProcess.t_mock({ cwd: f_ROOT });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.mkdirSync(f_DOC, { recursive: true });
  fs.writeFileSync(`${f_DOC}/README.md`, `# ${f_ID} 样例条目\n\n## 现象\n\n待完善。\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({
    id: f_ID, type: 'bug', title: 'Xcode 工程仅在 project.pbxproj 声明 litenvi-swift 时可能被判为 v1',
    status: 'accepted', parent: null, owner: null,
    createdAt: '2026-12-22T00:00:00.000Z', updatedAt: '2026-12-22T00:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [],
  }));
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  for (const [rel, content] of Object.entries(projectFiles)) {
    fs.mkdirSync(path.join(f_ROOT, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(`${f_ROOT}/${rel}`, content);
  }
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return i_createMockAgent({ projectRoot: f_ROOT });
}

/**
 * 场景：SC-01 仅 Xcode 工程的项目，project.pbxproj 实际声明本地 litenvi-swift 包引用时判 v2，
 * 分析领取提示与开发调度提示词一致装配。
 * 实现前红灯：判定只读 package.json 与 Package.swift，从不读 pbxproj，当前判 v1。
 * 输入：【文件】根目录只有 cam-media-man.xcodeproj/project.pbxproj（XCLocalSwiftPackageReference
 * "../litenvi-swift"，与无关本地/远程包引用及产品依赖并存），无 package.json、无 Package.swift；
 * 【Agent】atb refine next 与 atb loop prompt。
 * 预期：SC-01 仅Xcode工程声明本地litenvi-swift包引用进入v2且提示一致（下列各项逐条成立）。
 * 预期 1（红灯断言）：refine next 的「litenvi 引入判定」行为 v2 模式。
 * 预期 2：同一行技术栈标注含 Swift（仅 Xcode 工程按 Swift 栈提示）。
 * 预期 3（红灯断言）：开发调度提示词（loop prompt）的判定行同样为 v2 模式。
 * 单号：BUG-20261222-010（EXPECT-01）
 */
test('SC-01 仅Xcode工程声明本地litenvi-swift包引用进入v2且提示一致', async function testXcodeOnlyPbxprojLocalLitenviReferenceEntersV2(t) {
  // 输入：仅有声明本地 litenvi-swift 的 Xcode 工程的项目世界，领取 AI 分析
  const agent = f_seedWorld(t, { 'cam-media-man.xcodeproj/project.pbxproj': f_PBX_LOCAL_LITENVI });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1']);
  assert.equal(next.code, 0, `领取应成功：${next.err || next.out}`);
  const text = `${next.out}\n${next.err}`;
  // 预期 1：判定行为 v2 模式（当前实现判 v1，红灯落点）
  assert.match(text, /litenvi 引入判定：[^\n]*v2 模式/, '仅 Xcode 工程实际声明 litenvi-swift 本地包引用时，分析领取提示应判 v2 模式');
  // 预期 2：技术栈标注含 Swift
  assert.match(text, /litenvi 引入判定：[^\n]*技术栈：[^\n]*Swift/, '仅 Xcode 工程的分析领取提示技术栈标注应含 Swift');
  // 预期 3：开发调度提示词与分析提示一致判 v2
  const prompt = await agent.run(['loop', 'prompt']);
  assert.equal(prompt.code, 0, `调度提示词应成功生成：${prompt.err || prompt.out}`);
  const promptText = `${prompt.out}\n${prompt.err}`;
  assert.match(promptText, /litenvi 引入判定：[^\n]*v2 模式/, '开发调度提示词应与分析领取提示一致判 v2 模式');
});

/**
 * 场景：SC-02 仅 Xcode 工程的项目，project.pbxproj 实际声明远程 litenvi-swift 包引用
 *（XCRemoteSwiftPackageReference，repositoryURL 末段名去 .git 后为 litenvi-swift）时判 v2。
 * 实现前红灯：判定不读 pbxproj，当前判 v1。
 * 输入：【文件】根目录只有 cam-media-man.xcodeproj/project.pbxproj，包引用只有远程
 * litenvi-swift；【Agent】atb refine next。
 * 预期：SC-02 仅Xcode工程声明远程litenvi-swift包引用进入v2（下列各项逐条成立）。
 * 预期 1（红灯断言）：判定行为 v2 模式。
 * 预期 2：技术栈标注含 Swift。
 * 单号：BUG-20261222-010（EXPECT-01）
 */
test('SC-02 仅Xcode工程声明远程litenvi-swift包引用进入v2', async function testXcodeOnlyPbxprojRemoteLitenviReferenceEntersV2(t) {
  // 输入：仅有声明远程 litenvi-swift 的 Xcode 工程的项目世界，领取 AI 分析
  const agent = f_seedWorld(t, { 'cam-media-man.xcodeproj/project.pbxproj': f_PBX_REMOTE_LITENVI });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1']);
  assert.equal(next.code, 0, `领取应成功：${next.err || next.out}`);
  const text = `${next.out}\n${next.err}`;
  // 预期 1：判定行为 v2 模式（当前实现判 v1，红灯落点）
  assert.match(text, /litenvi 引入判定：[^\n]*v2 模式/, '仅 Xcode 工程实际声明 litenvi-swift 远程包引用时，分析领取提示应判 v2 模式');
  // 预期 2：技术栈标注含 Swift
  assert.match(text, /litenvi 引入判定：[^\n]*技术栈：[^\n]*Swift/, '仅 Xcode 工程远程包引用的分析领取提示技术栈标注应含 Swift');
});

/**
 * 场景：SC-03 工具 Package.swift 与 Xcode 工程并存（cam-media-man 形态）：Package.swift 不声明
 * litenvi-swift 而 pbxproj 实际声明本地 litenvi-swift 时判 v2，Package.swift 的未声明不屏蔽
 * pbxproj 的实际声明。
 * 实现前红灯：判定只看 Package.swift 的声明（不含 litenvi-swift），当前判 v1。
 * 输入：【文件】根 Package.swift 为工具清单（CamMediaManTooling，仅依赖 ../atb-swift-lint）+
 * cam-media-man.xcodeproj/project.pbxproj 声明 "../litenvi-swift"；【Agent】atb refine next。
 * 预期：SC-03 工具Package.swift与Xcode工程并存时pbxproj声明不屏蔽判v2（下列各项逐条成立）。
 * 预期 1（红灯断言）：判定行为 v2 模式。
 * 预期 2：技术栈标注含 Swift。
 * 单号：BUG-20261222-010（EXPECT-02）
 */
test('SC-03 工具Package.swift与Xcode工程并存时pbxproj声明不屏蔽判v2', async function testToolManifestWithXcodeprojLocalReferenceEntersV2(t) {
  // 输入：工具清单 + 声明 litenvi-swift 的 Xcode 工程并存的项目世界（cam-media-man 形态）
  const agent = f_seedWorld(t, {
    'Package.swift': f_TOOL_SWIFT_MANIFEST,
    'cam-media-man.xcodeproj/project.pbxproj': f_PBX_LOCAL_LITENVI,
  });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1']);
  assert.equal(next.code, 0, `领取应成功：${next.err || next.out}`);
  const text = `${next.out}\n${next.err}`;
  // 预期 1：判定行为 v2 模式——pbxproj 的实际声明不被 Package.swift 的未声明屏蔽（红灯落点）
  assert.match(text, /litenvi 引入判定：[^\n]*v2 模式/, '工具 Package.swift 未声明而 pbxproj 声明 litenvi-swift 时，分析领取提示应判 v2 模式');
  // 预期 2：技术栈标注含 Swift
  assert.match(text, /litenvi 引入判定：[^\n]*技术栈：[^\n]*Swift/, '并存形态的分析领取提示技术栈标注应含 Swift');
});

/**
 * 场景：SC-04 只有注释、无关名称或未声明依赖的工程沿用原判定，真实声明才翻转。
 * 护栏断言（注释、无关名称）当前即绿，随本例一并锁定——防止修复按全文子串匹配把注释字样或
 * 相近名称（../litenvi-swift-kit）误翻成 v2；翻转对照（真实声明应判 v2）当前判 v1，是红灯落点。
 * 输入：【文件】三个项目世界依次为——① pbxproj 的 litenvi-swift 字样只在块注释里、实际
 * 只声明 ../CamMediaKit；② 只声明 ../CamMediaKit、../litenvi-swift-kit 与无关远程包；
 * ③（翻转对照）实际声明 "../litenvi-swift"；【Agent】各自 atb refine next。
 * 预期：SC-04 注释无关名称或未声明依赖沿用原判定且真实声明才翻转（下列各项逐条成立）。
 * 预期 1（护栏）：只有注释的世界判定行仍为 v1 模式且不出现 v2。
 * 预期 2（护栏）：无关名称的世界判定行仍为 v1 模式且不出现 v2。
 * 预期 3（红灯断言）：翻转对照世界判定行为 v2 模式。
 * 单号：BUG-20261222-010（EXPECT-03）
 */
test('SC-04 注释无关名称或未声明依赖沿用原判定且真实声明才翻转', async function testCommentsUnrelatedNamesKeepOriginalVerdict(t) {
  // 输入 1：litenvi-swift 字样只在注释里的工程世界，领取 AI 分析
  const agentA = f_seedWorld(t, { 'cam-media-man.xcodeproj/project.pbxproj': f_PBX_COMMENT_ONLY });
  const nextA = await agentA.run(['refine', 'next', '--by', 'refine-1']);
  assert.equal(nextA.code, 0, `注释世界领取应成功：${nextA.err || nextA.out}`);
  const textA = `${nextA.out}\n${nextA.err}`;
  // 预期 1：只有注释沿用 v1 判定，注释字样不得翻转判定
  assert.match(textA, /litenvi 引入判定：[^\n]*项目清单未声明 litenvi 依赖（v1 模式）/, 'pbxproj 注释里的 litenvi-swift 字样不参与判定，工程应沿用 v1 判定');
  assert.doesNotMatch(textA, /litenvi 引入判定：[^\n]*v2 模式/, '只有注释的工程不得被判为 v2 模式');
  // 输入 2：只声明无关名称（CamMediaKit、litenvi-swift-kit、SwiftLintPlugins）的工程世界
  const agentB = f_seedWorld(t, { 'cam-media-man.xcodeproj/project.pbxproj': f_PBX_UNRELATED });
  const nextB = await agentB.run(['refine', 'next', '--by', 'refine-1']);
  assert.equal(nextB.code, 0, `无关名称世界领取应成功：${nextB.err || nextB.out}`);
  const textB = `${nextB.out}\n${nextB.err}`;
  // 预期 2：无关名称沿用 v1 判定，末段名不是 litenvi-swift 的引用不算声明
  assert.match(textB, /litenvi 引入判定：[^\n]*项目清单未声明 litenvi 依赖（v1 模式）/, '只声明无关名称（含相近名 litenvi-swift-kit）的工程应沿用 v1 判定');
  assert.doesNotMatch(textB, /litenvi 引入判定：[^\n]*v2 模式/, '无关名称的工程不得被判为 v2 模式');
  // 输入 3：真实声明 "../litenvi-swift" 的翻转对照世界——证明护栏世界不是因判定失效而恒 v1
  const agentC = f_seedWorld(t, { 'cam-media-man.xcodeproj/project.pbxproj': f_PBX_LOCAL_LITENVI });
  const nextC = await agentC.run(['refine', 'next', '--by', 'refine-1']);
  assert.equal(nextC.code, 0, `翻转对照世界领取应成功：${nextC.err || nextC.out}`);
  const textC = `${nextC.out}\n${nextC.err}`;
  // 预期 3：同一识别规则下真实声明判 v2（当前判 v1，红灯落点）
  assert.match(textC, /litenvi 引入判定：[^\n]*v2 模式/, '同一判定规则下真实声明 "../litenvi-swift" 应判 v2 模式');
});
