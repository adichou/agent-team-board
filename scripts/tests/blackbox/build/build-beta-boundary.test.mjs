// App Store 内测边界（发布页「内测」步骤）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：内测处理中修复禁用、altool 上传命令认证参数组装
//（BUG-20260930-004）、凭据缺失前置报错不裸调 altool。用例注释格式：用例上方一行
// 「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { generateKeyPairSync } from 'node:crypto';
import { register } from 'node:module';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { openBuild, VERSION, versionFile } from './lite-build-util.mjs';

// 仅在此测试进程为Apple适配器绑定外部边界lite门面，生产模块全文保持原样：
// 1) node:https → lite-http（ASC API 传输层挂闸/观测）；
// 2) litenvi-node/lite-fs.mjs → Dirent 适配包装（lite-fs 的 readdirSync 现不支持 withFileTypes
//    ——litenvi-node 0.1.0 只回名字数组，release-apple 的 findXcodeProject / 构建目录清理 /
//    隐私清单扫描按 Dirent.isDirectory 过滤；包装层按 statSync 补齐 Dirent 形态，其余 fs 面
//    原样委托同一 lite-fs 单例）。
const facade = 'data:text/javascript,' + encodeURIComponent(`export { default } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-http.mjs'))};`);
const apple = new URL('../../../lib/release-apple.mjs', import.meta.url).href;
const fsDirent = 'data:text/javascript,' + encodeURIComponent(`
import liteFs from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-fs.mjs'))};
const readdirSync = (target, options) => {
  const names = liteFs.readdirSync(target);
  if (!options || !options.withFileTypes) return names;
  return names.map((name) => {
    const full = String(target).replace(/\\/+$/, '') + '/' + name;
    let isDirectory = false;
    try { isDirectory = liteFs.statSync(full).isDirectory(); } catch { /* 竞态删除按文件 */ }
    return { name, isDirectory: () => isDirectory, isFile: () => !isDirectory };
  });
};
export default new Proxy({}, { get(_t, prop) {
  if (prop === 'readdirSync') return readdirSync;
  const v = liteFs[prop];
  return typeof v === 'function' ? (...args) => v(...args) : v;
} });
`);
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(specifier, context, next) {
  if (context.parentURL !== ${JSON.stringify(apple)}) return next(specifier, context);
  if (specifier === 'node:https') return { url: ${JSON.stringify(facade)}, shortCircuit: true };
  if (specifier === 'litenvi-node/lite-fs.mjs') return { url: ${JSON.stringify(fsDirent)}, shortCircuit: true };
  return next(specifier, context);
}`), { parentURL: import.meta.url });

const version = { ...VERSION, status: 'merged', version: '1.2.3', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }] };

/**
 * 场景：App Store内测处理中，修复签名能力入口禁用。
 * 输入：【文件】上架目标app-store，失败记录保留uploadId及能力缺口；隔离卷生成测试EC凭据。【界面】正式内测页重试查询旧上传，ASC查询在边界挂起。
 * 预期：真实后端进入processing，显示等待ASC处理，能力缺口可见但修复不可点击；只有一次重试、零能力修复。
 * 单号：REQ-20261031-004；来源build-boundary-completion.mjs#publishAndBetaRulesUseDomainModels。
 */
test('SC-BUILD-BETA-03 内测处理中禁止修复能力', async t => {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const f = await openBuild(t, { versions: [{ ...version, beta: { status: 'failed', uploadId: 'upload-old', sku: 'example.test', version: '1.2.3', build: '1', capabilityCheck: { state: 'failed', missing: [{ capability: 'PUSH_NOTIFICATIONS', label: '推送通知', fixable: true }] } } }], seed(fs) {
    fs.writeFileSync(`${os.homedir()}/.agent-team-board/build-publish.json`, JSON.stringify({ revision: 0, homepageRepoRoot: '', releaseTargets: { project: 'app-store' } }));
    fs.writeFileSync(`${os.homedir()}/.appstoreconnect/config.json`, JSON.stringify({ keyId: 'TESTKEY', issuerId: 'test-issuer', key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }));
  } });
  await f.page.locator(`[data-ver-id="${VERSION.id}"]`).click();
  await f.page.locator('[data-step="docs"]').click();
  await f.page.locator('[data-step="beta"]').click();
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: '/v1/builds', wait: gate.promise, status: 503, body: { error: '测试查询结束' }, once: true });
  try {
    await f.page.locator('[data-beta-push]').click();
    await expect(f.page.locator('.bld-beta-pane')).toContainText('等待 ASC 处理');
    await expect(f.page.locator('.bld-beta-fix')).toContainText('推送通知');
    await expect(f.page.locator('[data-beta-fixcap]')).toBeDisabled();
    assert.equal(JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id))).beta.status, 'processing', '真实重试应进入处理状态');
    assert.equal(f.requests('POST', '/api/build/version/beta/push').length, 1, '重试仅发起一次查询旧上传');
    assert.equal(f.requests('POST', '/api/build/version/beta/fix-capabilities').length, 0, '处理中不能修复能力');
  } finally { gate.reject(new Error('测试结束：ASC查询中断')); }
  await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id))).beta.status).toBe('failed');
});

// 假 Apple 工具链：xcodebuild -version 回版本、-exportArchive 产出 .ipa、其余（archive）静默成功；
// xcrun 静默成功。命令调用与参数统一经 liteChildProcess.calls() 账本断言。
function defineFakeAppleToolchain() {
  mgr.defineUserCommand('xcodebuild', {
    pkg_run(argv, ctx, proc) {
      if (argv.includes('-version')) {
        proc.stdout.write('Xcode 16.2\nBuild version 16C5032a\n');
      } else if (argv.includes('-exportArchive')) {
        const ipaDir = argv[argv.indexOf('-exportPath') + 1];
        liteFs.mkdirSync(ipaDir, { recursive: true });
        liteFs.writeFileSync(path.join(ipaDir, 'DemoApp.ipa'), 'PK-fake-ipa');
      }
      proc.emit('exit', 0, null); proc.emit('close', 0, null);
    },
  });
  mgr.defineUserCommand('xcrun', {
    pkg_run(argv, ctx, proc) { proc.emit('exit', 0, null); proc.emit('close', 0, null); },
  });
  liteFs.chmodSync('/mock/bin/xcodebuild', 0o755);
  liteFs.chmodSync('/mock/bin/xcrun', 0o755);
}

// 最小可解析 pbxproj：单 iOS app target（Release 配置带 Bundle ID 与开发团队，无能力类 entitlements
// ——签名能力预检直通，不触 ASC）。GUID 均为 24 位十六进制（parsePbxprojTargets 的条目识别口径）。
const PBXPROJ = [
  '// !$*UTF8*$!',
  '{',
  '/* Begin PBXNativeTarget section */',
  '\tAAAABBBBCCCCDDDDEEEE9999 /* DemoApp */ = {',
  '\t\tisa = PBXNativeTarget;',
  '\t\tbuildConfigurationList = AAAABBBBCCCCDDDDEEEEFFFF /* Build configuration list for PBXNativeTarget "DemoApp" */;',
  '\t\tname = DemoApp;',
  '\t\tproductType = "com.apple.product-type.application";',
  '\t};',
  '/* End PBXNativeTarget section */',
  '/* Begin XCBuildConfiguration section */',
  '\tAAAABBBBCCCCDDDDEEEE0001 /* Debug */ = {',
  '\t\tisa = XCBuildConfiguration;',
  '\t\tbuildSettings = {',
  '\t\t\tPRODUCT_BUNDLE_IDENTIFIER = com.example.demo;',
  '\t\t\tSDKROOT = iphoneos;',
  '\t\t\tname = Debug;',
  '\t\t};',
  '\t\tname = Debug;',
  '\t};',
  '\tAAAABBBBCCCCDDDDEEEE0002 /* Release */ = {',
  '\t\tisa = XCBuildConfiguration;',
  '\t\tbuildSettings = {',
  '\t\t\tPRODUCT_BUNDLE_IDENTIFIER = com.example.demo;',
  '\t\t\tSDKROOT = iphoneos;',
  '\t\t\tDEVELOPMENT_TEAM = TEAM1234;',
  '\t\t\tCODE_SIGN_STYLE = Automatic;',
  '\t\t\tname = Release;',
  '\t\t};',
  '\t\tname = Release;',
  '\t};',
  '/* End XCBuildConfiguration section */',
  '/* Begin XCConfigurationList section */',
  '\tAAAABBBBCCCCDDDDEEEEFFFF /* Build configuration list for PBXNativeTarget "DemoApp" */ = {',
  '\t\tisa = XCConfigurationList;',
  '\t\tbuildConfigurations = (',
  '\t\t\tAAAABBBBCCCCDDDDEEEE0001 /* Debug */,',
  '\t\t\tAAAABBBBCCCCDDDDEEEE0002 /* Release */,',
  '\t\t);',
  '\t};',
  '/* End XCConfigurationList section */',
  '}',
].join('\n');

/**
 * 场景：凭据就绪的内测推送组装 altool 上传命令——显式带 --api-key/--api-issuer 认证参数与
 * ipa 路径，不显式传 key 文件路径（由 altool 标准目录自动发现）。
 * 输入：【文件】已合并版本（版本计划 1.2.3）、上架目标 app-store、ASC 凭据配置、最小 pbxproj 工程；
 * 【命令】假 xcodebuild/xcrun 工具链；ASC 处理查询挂闸（避免后台轮询穿透用例）。
 * 预期：恰好一次 xcrun altool 上传（--upload-app -f <ipa> --type ios --api-key --api-issuer 成对带值，
 * 无 AuthKey/.p8 路径）；版本进入 processing 且 uploadId 为 ipa: 标识。
 * 单号 REQ-20261031-004；单号 BUG-20260930-004（来源 bug-altool-auth-20260930-004.test.mjs#B1）。
 */
test('SC-BUILD-BETA-04 上传命令显式携带 ASC 认证参数', async t => {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const f = await openBuild(t, { versions: [{ ...version }], seed(fs) {
    fs.writeFileSync(`${os.homedir()}/.agent-team-board/build-publish.json`, JSON.stringify({ revision: 0, homepageRepoRoot: '', releaseTargets: { project: 'app-store' } }));
    fs.writeFileSync(`${os.homedir()}/.appstoreconnect/config.json`, JSON.stringify({ keyId: 'TESTKEY', issuerId: 'test-issuer', key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }));
    fs.mkdirSync('/mock/project/DemoApp.xcodeproj', { recursive: true });
    fs.writeFileSync('/mock/project/DemoApp.xcodeproj/project.pbxproj', PBXPROJ);
  }, setup() { defineFakeAppleToolchain(); } });
  await f.page.locator(`[data-ver-id="${VERSION.id}"]`).click();
  await f.page.locator('[data-step="docs"]').click();
  await f.page.locator('[data-step="beta"]').click();
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: '/v1/builds', wait: gate.promise, status: 503, body: { error: '测试结束' }, once: true });
  const versionRecord = () => JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id)));
  try {
    // 输入：点击推送 TestFlight
    await f.page.locator('[data-beta-push]').click();
    // 预期 1：构建后恰好一次 xcrun altool 上传，整组参数次序稳定：--upload-app/-f <ipa>/
    // --type ios/--api-key/--api-issuer 成对带值，无 key 文件路径（altool 标准目录自动发现）
    await expect.poll(() => liteChildProcess.calls().filter(r => r.command === 'xcrun').length, { timeout: 20_000 }).toBe(1);
    const args = liteChildProcess.calls().find(r => r.command === 'xcrun').args;
    const ipa = args[args.indexOf('-f') + 1];
    assert.ok(ipa.endsWith('DemoApp.ipa'), `ipa 路径进命令：${ipa}`);
    assert.deepEqual(args, ['altool', '--upload-app', '-f', ipa, '--type', 'ios', '--api-key', 'TESTKEY', '--api-issuer', 'test-issuer'], 'altool 参数次序与认证参数对');
    // 预期 2：版本进入 processing，uploadId 为 ipa: 标识、sku 取自工程 Bundle ID
    await expect.poll(() => versionRecord().beta.status).toBe('processing');
    assert.ok(String(versionRecord().beta.uploadId).startsWith('ipa:'), `uploadId 为 ipa: 标识：${versionRecord().beta.uploadId}`);
    assert.equal(versionRecord().beta.sku, 'com.example.demo');
    assert.equal(f.requests('POST', '/api/build/version/beta/push').length, 1, '一次推送仅一次上传请求');
  } finally { gate.reject(new Error('测试结束：ASC查询中断')); }
  await expect.poll(() => versionRecord().beta.status).toBe('failed');
});

/**
 * 场景：ASC 凭据缺失（config.json 不存在 / 字段不全 / 解析失败）时内测推送前置报错，
 * 不裸调 altool（零 xcodebuild/xcrun 调用）。
 * 输入：【文件】三种凭据缺失形态逐一推送（其余铺设同上传用例）。
 * 预期：内测面板显示「ASC 凭据未配置」报错；工具链零调用。
 * 单号 REQ-20261031-004；单号 BUG-20260930-004（来源 bug-altool-auth-20260930-004.test.mjs#B3）。
 */
test('SC-BUILD-BETA-05 凭据缺失前置报错且不裸调 altool', async t => {
  const configs = [
    ['config.json 不存在', null],
    ['字段不全（有 keyId 无 issuer/私钥）', JSON.stringify({ keyId: 'KID-ONLY' })],
    ['JSON 解析失败', '{oops'],
  ];
  for (const [label, content] of configs) {
    const f = await openBuild(t, { versions: [{ ...version }], seed(fs) {
      fs.writeFileSync(`${os.homedir()}/.agent-team-board/build-publish.json`, JSON.stringify({ revision: 0, homepageRepoRoot: '', releaseTargets: { project: 'app-store' } }));
      if (content !== null) fs.writeFileSync(`${os.homedir()}/.appstoreconnect/config.json`, content);
      fs.mkdirSync('/mock/project/DemoApp.xcodeproj', { recursive: true });
      fs.writeFileSync('/mock/project/DemoApp.xcodeproj/project.pbxproj', PBXPROJ);
    } });
    await f.page.locator(`[data-ver-id="${VERSION.id}"]`).click();
    await f.page.locator('[data-step="docs"]').click();
    await f.page.locator('[data-step="beta"]').click();
    // 输入：${label} 形态下点击推送
    await f.page.locator('[data-beta-push]').click();
    // 预期 1：面板前置报「ASC 凭据未配置」
    await expect(f.page.locator('.bld-beta-pane')).toContainText('ASC 凭据未配置');
    // 预期 2：不裸调 altool（零工具链调用）
    assert.equal(liteChildProcess.calls().filter(r => r.command === 'xcrun' || r.command === 'xcodebuild').length, 0, `${label}：凭据缺失不得调用工具链`);
  }
});
