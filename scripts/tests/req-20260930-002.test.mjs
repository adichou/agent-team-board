#!/usr/bin/env node
import { functionSource, viewAndActions } from './view-action-source.mjs';
// REQ-20260930-002 beta 推送签名能力预检与签名错误指引增强 —— 测试 C1~C7（C8 回归由全量
// npm test 覆盖）：
//   C1 entitlements 解析（pbxproj CODE_SIGN_ENTITLEMENTS + XML plist 最小取值 + 规则映射）；
//   C2 能力对账（缺失 / 齐全 / 白名单标注）与真实适配器 ASC 查询（bundleIdCapabilities 端点
//      不带 limit、降级语义）；
//   C3 预检接入 runBetaPush：build 前失败（错误含容器名与两条处理路径、不执行 archive）、
//      能力就位流程继续、ASC 不可达降级警告不阻塞、旧适配器跳过（零回归）；
//   C4 签名错误指引：四种模式匹配 + 不吞不改写原始错误（guide 首屏 / 原文独立保留）；
//   C5 一键修复：确认门槛、POST 形状与白名单、iCloud 容器人工项如实告知（不自动续跑）、
//      APP_GROUPS 指引网页、API 拒绝如实回报；
//   C6 前端渲染与 i18n 中英同步。
// 用法：node scripts/tests/req-20260930-002.test.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as buildStore from '../lib/build-store.mjs';
import * as betaFlow from '../lib/beta-flow.mjs';
import {
  createRealAdapter, parsePbxprojTargets, parseEntitlementsCapabilities,
  reconcileCapabilities, ASC_FIXABLE_CAPABILITIES, signingErrorGuide,
} from '../lib/release-apple.mjs';
import '../web/i18n.js';

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
const buildJs = fs.readFileSync(path.join(webRoot, 'build.js'), 'utf8');
const serverSrc = fs.readFileSync(path.join(webRoot, '..', 'server.mjs'), 'utf8');
const i18nSrc = fs.readFileSync(path.join(webRoot, 'i18n.js'), 'utf8');
const I18N = globalThis.ATBI18N;

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

/* ---------- 工具：临时 Xcode 工程 / entitlements 夹具 ---------- */

const G = {
  target: `5A1${'0'.repeat(19)}01`,
  cfgList: `5B2${'0'.repeat(19)}01`,
  cfgDebug: `5F6${'0'.repeat(19)}01`,
  cfgRelease: `5F6${'0'.repeat(19)}02`,
  root: `5A0${'0'.repeat(21)}`,
};

// 最小真实格式 pbxproj（App 单 target；Debug / Release 两配置；entitlements / team 可裁剪）
function pbxprojText({ ent = 'App/App.entitlements', debugEnt = 'App/Debug.entitlements', team = null } = {}) {
  const line = (k, v) => (v == null ? '' : `\t\t\t\t${k} = ${v};\n`);
  return `// !$*UTF8*$!
{
	archiveVersion = 1;
	objectVersion = 56;
	objects = {

/* Begin PBXNativeTarget section */
		${G.target} /* App */ = {
			isa = PBXNativeTarget;
			buildConfigurationList = ${G.cfgList} /* Build configuration list for PBXNativeTarget "App" */;
			buildPhases = (
			);
			dependencies = (
			);
			name = App;
			productName = App;
			productType = "com.apple.product-type.application";
		};
/* End PBXNativeTarget section */

/* Begin XCBuildConfiguration section */
		${G.cfgDebug} /* Debug */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
${line('CODE_SIGN_ENTITLEMENTS', debugEnt)}				PRODUCT_BUNDLE_IDENTIFIER = "com.example.app";
				SDKROOT = iphoneos;
			};
			name = Debug;
		};
		${G.cfgRelease} /* Release */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
${line('CODE_SIGN_ENTITLEMENTS', ent)}${line('DEVELOPMENT_TEAM', team)}				PRODUCT_BUNDLE_IDENTIFIER = "com.example.app";
				SDKROOT = iphoneos;
			};
			name = Release;
		};
/* End XCBuildConfiguration section */

/* Begin XCConfigurationList section */
		${G.cfgList} /* Build configuration list for PBXNativeTarget "App" */ = {
			isa = XCConfigurationList;
			buildConfigurations = (
				${G.cfgDebug} /* Debug */,
				${G.cfgRelease} /* Release */,
			);
			defaultConfigurationIsVisible = 0;
			defaultConfigurationName = Release;
		};
/* End XCConfigurationList section */
	};
	rootObject = ${G.root} /* Project object */;
}
`;
}

// entitlements 夹具：iCloud 双容器 + Push + App Groups + Sign in with Apple（数组 / 字符串混合形态）
const ENTITLEMENTS_XML = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>com.apple.developer.icloud-container-identifiers</key>
	<array>
		<string>iCloud.aldistudio.cam-media-man-mobile</string>
		<string>iCloud.com.example.app2</string>
	</array>
	<key>aps-environment</key>
	<string>development</string>
	<key>com.apple.security.application-groups</key>
	<array>
		<string>group.com.example.app</string>
	</array>
	<key>com.apple.developer.applesignin</key>
	<array>
		<string>Default</string>
	</array>
</dict>
</plist>
`;

function mkProj(name, { ent = 'App/App.entitlements', withEntFile = true, pbxOpts = {} } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-req-293002-'));
  const root = path.join(tmp, name);
  fs.mkdirSync(path.join(root, 'App.xcodeproj'), { recursive: true });
  fs.writeFileSync(path.join(root, 'App.xcodeproj', 'project.pbxproj'), pbxprojText({ ent, ...pbxOpts }));
  fs.writeFileSync(path.join(root, 'App.swift'), 'let x = 1\n');
  if (withEntFile && ent) {
    fs.mkdirSync(path.join(root, path.dirname(ent)), { recursive: true });
    fs.writeFileSync(path.join(root, ent), ENTITLEMENTS_XML);
  }
  return { tmp, root };
}

// 显式 ExportOptions（绕过缺省推导，聚焦 build 失败注入 guide 的链路）
function withExplicitExportOptions(root) {
  fs.writeFileSync(path.join(root, 'ExportOptions.plist'), '<?xml version="1.0"?><plist version="1.0"><dict><key>method</key><string>app-store-connect</string></dict></plist>\n');
}

function makeBetaVersion(name) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-req-293002-v-'));
  const project = path.join(tmp, name);
  fs.mkdirSync(project, { recursive: true });
  const db = path.join(project, 'agent-team-board');
  const v = buildStore.createVersion(db, {
    name: '内测版本', version: '1.0.1',
    items: [{ itemId: 'REQ-20260930-002', commits: ['a'.repeat(40)] }],
  });
  return { db, v, project };
}

/* ---------- 模拟适配器（外部系统隔离；显式 simulated） ---------- */

function makeCapAdapter({ cap = null, enableResult = null, uploadOk = true } = {}) {
  const calls = { push: 0, cap: 0, enable: 0, capArgs: [] };
  const ad = {
    real: false, calls,
    async checkCredentials() { return { configured: true, issues: [], reference: '~/.appstoreconnect/config.json' }; },
    async locateApp() { return { targets: [{ name: 'App', bundleId: 'com.example.app' }], matchedSku: 'com.example.app', project: null }; },
    async checkSigningCapabilities(args) {
      calls.cap += 1;
      calls.capArgs.push(args);
      return typeof cap === 'function' ? cap(calls.cap) : cap;
    },
    async enableBundleCapabilities(args) {
      calls.enable += 1;
      calls.enableArgs = args;
      return typeof enableResult === 'function' ? enableResult() : enableResult;
    },
    async pushBetaBuild() {
      calls.push += 1;
      if (!uploadOk) throw new Error('上传失败：模拟（simulated）');
      return { uploadId: 'sim-upload-1' };
    },
    async queryBetaProcessing() { return { state: 'VALID' }; },
  };
  return ad;
}

/* ---------- C1 entitlements 解析 ---------- */

t('C1a parsePbxprojTargets 补解析 CODE_SIGN_ENTITLEMENTS（Release 配置优先），locateApp 一并透出', async () => {
  const targets = parsePbxprojTargets(pbxprojText({ ent: 'App/App.entitlements', debugEnt: 'App/Debug.entitlements' }));
  assert.equal(targets[0].entitlements, 'App/App.entitlements', '取 Release 配置的 entitlements（非 Debug）');
  // 无该配置 → null（不虚构）
  const none = parsePbxprojTargets(pbxprojText({ ent: null, debugEnt: 'App/Debug.entitlements' }));
  assert.equal(none[0].entitlements, null, 'Release 无 CODE_SIGN_ENTITLEMENTS → null');
  // 真实适配器 locateApp 透出
  const { tmp, root } = mkProj('c1a-locate');
  try {
    const info = await createRealAdapter({ appRepoPath: path.join(tmp, 'no-repo') }).locateApp({ projectRoot: root, config: {} });
    assert.equal(info.targets[0].entitlements, 'App/App.entitlements', 'locateApp 透出 entitlements 路径');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

t('C1b parseEntitlementsCapabilities：plist 数组（iCloud 多容器）/ 单字符串 / 规则映射到能力类', () => {
  const declared = parseEntitlementsCapabilities(ENTITLEMENTS_XML);
  const byCap = Object.fromEntries(declared.map((d) => [d.capability, d]));
  assert.ok(byCap.ICLOUD, 'iCloud 容器键 → ICLOUD');
  assert.deepEqual(byCap.ICLOUD.values, ['iCloud.aldistudio.cam-media-man-mobile', 'iCloud.com.example.app2'], '容器名随行保留（多容器）');
  assert.ok(byCap.PUSH_NOTIFICATIONS, 'aps-environment（单字符串）→ PUSH_NOTIFICATIONS');
  assert.deepEqual(byCap.PUSH_NOTIFICATIONS.values, ['development']);
  assert.ok(byCap.APP_GROUPS, 'application-groups（数组）→ APP_GROUPS');
  assert.deepEqual(byCap.APP_GROUPS.values, ['group.com.example.app']);
  assert.ok(byCap.SIGN_IN_WITH_APPLE, 'applesignin → SIGN_IN_WITH_APPLE');
  // 无关键不误报
  assert.ok(!declared.some((d) => d.capability === 'ASSOCIATED_DOMAINS'), '未声明的键不出现');
});

t('C1c 无能力类 entitlements / 无 CODE_SIGN_ENTITLEMENTS → 声明为空（预检直通）', () => {
  assert.deepEqual(parseEntitlementsCapabilities('<?xml version="1.0"?><plist version="1.0"><dict><key>UIBackgroundModes</key><array><string>audio</string></array></dict></plist>'), [], '非能力类键 → 空');
  assert.deepEqual(parseEntitlementsCapabilities(''), [], '空文本 → 空');
  assert.deepEqual(parseEntitlementsCapabilities('not a plist at all'), [], '非 plist 文本 → 空（不抛错）');
});

/* ---------- C2 能力对账与真实适配器 ASC 查询 ---------- */

t('C2a reconcileCapabilities：缺失含容器名、齐全通过、已启用能力不误报', () => {
  const declared = parseEntitlementsCapabilities(ENTITLEMENTS_XML);
  // App ID 未启用 iCloud → missing 含 ICLOUD 与容器名
  const miss = reconcileCapabilities({ declared, enabled: ['PUSH_NOTIFICATIONS'] });
  const ic = miss.find((m) => m.capability === 'ICLOUD');
  assert.ok(ic, 'ICLOUD 缺失被检出');
  assert.deepEqual(ic.values, ['iCloud.aldistudio.cam-media-man-mobile', 'iCloud.com.example.app2'], '缺失项带容器名');
  assert.ok(miss.some((m) => m.capability === 'APP_GROUPS'), 'APP_GROUPS 缺失被检出');
  assert.ok(!miss.some((m) => m.capability === 'PUSH_NOTIFICATIONS'), '已启用能力不误报');
  // 全部就位 → 通过（空）
  assert.deepEqual(reconcileCapabilities({
    declared,
    enabled: ['ICLOUD', 'PUSH_NOTIFICATIONS', 'APP_GROUPS', 'SIGN_IN_WITH_APPLE'],
  }), [], '能力齐全 → 无缺失');
  // 大小写不敏感
  assert.deepEqual(reconcileCapabilities({ declared: [{ capability: 'ICLOUD', label: 'iCloud', values: [] }], enabled: ['icloud'] }), [], '大小写不敏感对账');
});

t('C2b 修复白名单标注：ICLOUD/PUSH/ASSOCIATED_DOMAINS/SIRIKIT/WALLET 可修复；APP_GROUPS/SIGN_IN_WITH_APPLE 需人工', () => {
  assert.deepEqual(
    [...ASC_FIXABLE_CAPABILITIES].sort(),
    ['ASSOCIATED_DOMAINS', 'ICLOUD', 'PUSH_NOTIFICATIONS', 'SIRIKIT', 'WALLET'],
    '白名单 = bundleIdCapabilities 枚举内现场验证口径',
  );
  const miss = reconcileCapabilities({
    declared: parseEntitlementsCapabilities(ENTITLEMENTS_XML),
    enabled: [],
  });
  const byCap = Object.fromEntries(miss.map((m) => [m.capability, m]));
  assert.equal(byCap.ICLOUD.fixable, true, 'ICLOUD 可经 API 启用');
  assert.equal(byCap.PUSH_NOTIFICATIONS.fixable, true);
  assert.equal(byCap.APP_GROUPS.fixable, false, 'APP_GROUPS 不在枚举内 → 需人工');
  assert.equal(byCap.SIGN_IN_WITH_APPLE.fixable, false);
});

t('C2c 真实适配器 checkSigningCapabilities：ASC 查询链路正确（bundleIdCapabilities 端点不带 limit）；API 不可达 → 降级警告', async () => {
  const { tmp, root } = mkProj('c2c-cap');
  try {
    const gets = [];
    const ascHttp = {
      async get(p) {
        gets.push(p);
        if (p.startsWith('/v1/bundleIds?')) return { status: 200, json: { data: [{ id: 'BND1', attributes: { identifier: 'com.example.app' } }] } };
        if (p.includes('/bundleIdCapabilities')) return { status: 200, json: { data: [{ attributes: { capabilityType: 'ICLOUD' } }, { attributes: { capabilityType: 'PUSH_NOTIFICATIONS' } }] } };
        return { status: 404, json: {} };
      },
    };
    const ad = betaFlow.createBetaAdapter({ appleAdapter: { real: true }, ascJwtProvider: () => 'jwt-stub', ascHttp });
    const cap = await ad.checkSigningCapabilities({
      projectRoot: root, project: null, target: { name: 'App', bundleId: 'com.example.app' }, bundleId: 'com.example.app',
    });
    assert.deepEqual(gets, ['/v1/bundleIds?filter[identifier]=com.example.app', '/v1/bundleIds/BND1/bundleIdCapabilities']);
    assert.ok(!gets[1].includes('limit'), 'bundleIdCapabilities 端点不支持 limit 参数（不带分页）');
    assert.equal(cap.ok, false, 'APP_GROUPS / SIGN_IN_WITH_APPLE 缺失 → 预检不通过');
    assert.deepEqual(cap.missing.map((m) => m.capability).sort(), ['APP_GROUPS', 'SIGN_IN_WITH_APPLE']);
    assert.ok(!cap.missing.some((m) => m.capability === 'ICLOUD'), 'ICLOUD 已启用不误报');

    // ASC API 不可达（网络错误）→ 降级警告不阻塞
    const ad2 = betaFlow.createBetaAdapter({
      appleAdapter: { real: true }, ascJwtProvider: () => 'jwt-stub',
      ascHttp: { async get() { throw new Error('network down'); } },
    });
    const cap2 = await ad2.checkSigningCapabilities({
      projectRoot: root, project: null, target: { name: 'App', bundleId: 'com.example.app' }, bundleId: 'com.example.app',
    });
    assert.equal(cap2.ok, true, '降级为警告：不阻塞');
    assert.equal(cap2.degraded, true);
    assert.match(cap2.warning, /降级为警告/);
    assert.match(cap2.warning, /network down/);
    // 凭据不可用 → 同样降级
    const ad3 = betaFlow.createBetaAdapter({ appleAdapter: { real: true }, ascJwtProvider: () => null, ascHttp: { async get() { throw new Error('should not call'); } } });
    const cap3 = await ad3.checkSigningCapabilities({
      projectRoot: root, project: null, target: { name: 'App', bundleId: 'com.example.app' }, bundleId: 'com.example.app',
    });
    assert.equal(cap3.degraded, true, '凭据不可用 → 降级警告（不发起 ASC 查询）');

    // 无能力类 entitlements → 直通（不查 ASC）
    const { tmp: t4, root: plain } = mkProj('c2c-plain', { withEntFile: false, pbxOpts: { ent: null, debugEnt: null } });
    try {
      const gets4 = [];
      const ad4 = betaFlow.createBetaAdapter({
        appleAdapter: { real: true }, ascJwtProvider: () => 'jwt-stub',
        ascHttp: { async get(p) { gets4.push(p); return { status: 200, json: { data: [] } }; } },
      });
      const cap4 = await ad4.checkSigningCapabilities({ projectRoot: plain, project: null, target: { name: 'App', bundleId: 'com.example.app' }, bundleId: 'com.example.app' });
      assert.equal(cap4.ok, true);
      assert.deepEqual(gets4, [], '无能力类声明 → 不查询 ASC（直通）');
    } finally {
      fs.rmSync(t4, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

/* ---------- C3 预检接入 runBetaPush ---------- */

t('C3a entitlements 声明 iCloud 容器 + App ID 未启用 → build 前失败：错误含容器名与两条处理路径，全程不执行 archive', async () => {
  const { db, v, project } = makeBetaVersion('c3a');
  const ad = makeCapAdapter({
    cap: { ok: false, missing: [{ capability: 'ICLOUD', label: 'iCloud', values: ['iCloud.aldistudio.cam-media-man-mobile'], fixable: true }] },
  });
  const final = await betaFlow.runBetaPush({ dataDir: db, verId: v.id, projectRoot: project, version: '1.0.1', adapter: ad, wait: { pollMs: 5, maxMs: 500 } });
  assert.equal(final.ok, false);
  assert.equal(final.beta.status, 'failed');
  assert.match(final.beta.error.message, /签名能力预检未通过/);
  assert.match(final.beta.error.message, /iCloud\.aldistudio\.cam-media-man-mobile/, '错误含缺失容器名');
  assert.match(final.beta.error.message, /Signing & Capabilities/, '路径一：Xcode Signing & Capabilities');
  assert.match(final.beta.error.message, /developer\.apple\.com/, '路径二：开发者网站');
  assert.match(final.beta.error.message, /Identifiers/);
  assert.equal(ad.calls.push, 0, 'build 前失败：不执行 archive / 构建 / 上传');
  assert.equal(ad.calls.enable, 0, '预检只读对账：不产生任何 ASC 变更');
  assert.equal(ad.calls.cap, 1);
  // 预检入参：所选 target 与 bundleId
  assert.equal(ad.calls.capArgs[0].target.name, 'App');
  assert.equal(ad.calls.capArgs[0].bundleId, 'com.example.app');
  // capabilityCheck 落账（供前端一键修复）
  const cap = final.beta.capabilityCheck;
  assert.equal(cap.state, 'failed');
  assert.equal(cap.missing[0].capability, 'ICLOUD');
  assert.equal(final.beta.target, 'App', '记录所选 target（一键修复重新定位用）');
  // 视图透出
  const view = betaFlow.betaView(buildStore.readVersion(db, v.id));
  assert.equal(view.capabilityCheck.state, 'failed');
  assert.equal(view.button, 'push', '失败可重试');
});

t('C3b App ID 能力就位 → 预检通过流程继续（build/upload 正常执行），capabilityCheck=passed', async () => {
  const { db, v, project } = makeBetaVersion('c3b');
  const ad = makeCapAdapter({ cap: { ok: true, declared: [{ capability: 'ICLOUD', label: 'iCloud', values: [] }], enabled: ['ICLOUD'] } });
  const final = await betaFlow.runBetaPush({ dataDir: db, verId: v.id, projectRoot: project, version: '1.0.1', adapter: ad, wait: { pollMs: 5, maxMs: 2000 } });
  assert.equal(final.ok, true, JSON.stringify(final.beta));
  assert.equal(final.beta.status, 'testing');
  assert.equal(ad.calls.push, 1, '预检通过 → 正常构建上传');
  assert.equal(final.beta.capabilityCheck.state, 'passed');
});

t('C3c ASC API 不可达 → 预检降级为警告不阻塞（流程继续，风险自担）', async () => {
  const { db, v, project } = makeBetaVersion('c3c');
  const ad = makeCapAdapter({ cap: { ok: true, degraded: true, warning: 'ASC API 不可达：签名能力预检降级为警告（风险自担）' } });
  const final = await betaFlow.runBetaPush({ dataDir: db, verId: v.id, projectRoot: project, version: '1.0.1', adapter: ad, wait: { pollMs: 5, maxMs: 2000 } });
  assert.equal(final.ok, true, '降级不阻塞：推送继续');
  assert.equal(ad.calls.push, 1);
  assert.equal(final.beta.capabilityCheck.state, 'degraded');
  assert.match(final.beta.capabilityCheck.warning, /降级为警告/);
});

t('C3d 适配器未实现 checkSigningCapabilities（既有模拟适配器）→ 跳过预检不报错（零回归）', async () => {
  const { db, v, project } = makeBetaVersion('c3d');
  const ad = {
    real: false,
    async checkCredentials() { return { configured: true, issues: [], reference: '~/.appstoreconnect/config.json' }; },
    async locateApp() { return { targets: [{ name: 'App', bundleId: 'com.example.app' }], matchedSku: 'com.example.app' }; },
    async pushBetaBuild() { return { uploadId: 'sim-upload-1' }; },
    async queryBetaProcessing() { return { state: 'VALID' }; },
  };
  const final = await betaFlow.runBetaPush({ dataDir: db, verId: v.id, projectRoot: project, version: '1.0.1', adapter: ad, wait: { pollMs: 5, maxMs: 2000 } });
  assert.equal(final.ok, true);
  assert.equal(final.beta.capabilityCheck, undefined, '未实现预检 → 不落 capabilityCheck');
});

/* ---------- C4 签名错误翻译指引 ---------- */

t('C4a signingErrorGuide 四种模式匹配；非签名错误不误加', () => {
  const capErr = 'Provisioning profile "iOS Team Provisioning Profile: com.example.app" doesn\'t include the iCloud capability.';
  assert.ok(signingErrorGuide(capErr), 'doesn\'t include the X capability → 指引');
  assert.match(signingErrorGuide(capErr), /Signing & Capabilities|Identifiers/);
  const entErr = 'Provisioning profile "X" doesn\'t include the com.apple.developer.icloud-container-identifiers entitlements.';
  assert.ok(signingErrorGuide(entErr), 'doesn\'t include the … entitlements → 指引');
  assert.match(signingErrorGuide(entErr), /能力/);
  const profErr = "No profiles for 'com.example.app' were found: Xcode couldn't find any iOS App Development provisioning profiles matching 'com.example.app'.";
  assert.ok(signingErrorGuide(profErr), "No profiles for 'X' were found → 指引");
  assert.match(signingErrorGuide(profErr), /自动签名|Team/);
  const certErr = 'No signing certificate "Apple Development" found: No certificates for team ABC123 matching ... are available.';
  assert.ok(signingErrorGuide(certErr), 'No signing certificate … found → 指引');
  assert.match(signingErrorGuide(certErr), /security find-identity/);
  const envErr = 'error: exportArchive: "App" requires a value for the key iCloudContainerEnvironment';
  assert.ok(signingErrorGuide(envErr), 'requires … iCloudContainerEnvironment → 指引');
  assert.match(signingErrorGuide(envErr), /ExportOptions\.plist/);
  assert.match(signingErrorGuide(envErr), /Production|Development/);
  // 非签名错误 → null（不误加指引）
  assert.equal(signingErrorGuide('some unrelated xcodebuild failure: code signature invalid storyboards'), null);
  assert.equal(signingErrorGuide(''), null);
  assert.equal(signingErrorGuide(null), null);
});

t('C4b 真实 build 失败注入 guide 且原文不改写；beta 链路落 v.beta.error（message 原文 / guide 独立），视图透出', async () => {
  const { tmp, root } = mkProj('c4b-build', { withEntFile: false, pbxOpts: { team: 'TEAM001' } });
  withExplicitExportOptions(root);
  const binDir = path.join(tmp, 'bin');
  const SIGN_ERR = "error: Provisioning profile \"X\" doesn't include the iCloud capability. (in target 'App' from project 'App')";
  const stubBin = (dir2, name, script) => {
    fs.mkdirSync(dir2, { recursive: true });
    fs.writeFileSync(path.join(dir2, name), script);
    fs.chmodSync(path.join(dir2, name), 0o755);
  };
  const prevPath = process.env.PATH;
  stubBin(binDir, 'xcodebuild', `#!/bin/sh\ncase " $* " in\n  *" -version "*) echo 'Xcode 16.0'; exit 0;;\n  *) printf '%s\\n' ${JSON.stringify(SIGN_ERR)} >&2; exit 1;;\nesac\n`);
  process.env.PATH = `${binDir}${path.delimiter}${prevPath}`;
  try {
    // 真实适配器 build（archive 失败）：issues 原文保留 + guide 注入
    const apple = createRealAdapter({ appRepoPath: path.join(tmp, 'no-repo') });
    const b = await apple.build({ config: { projectPath: path.join(root, 'App.xcodeproj'), scheme: 'App', version: '1.0.0', build: '1', platform: 'IOS', exportOptionsPlist: path.join(root, 'ExportOptions.plist') }, sourceOid: 'beta', sku: 'com.example.app' });
    assert.equal(b.ok, false);
    assert.match(b.issues.join('\n'), /doesn't include the iCloud capability/, '原始错误保留（不改写）');
    assert.ok(b.guide, 'guide 注入');
    assert.match(b.guide, /Signing & Capabilities|Identifiers/, '指引含处理路径');

    // pushBetaBuild 抛错附带 guide（message 原文不动）
    const err = await betaFlow.createBetaAdapter().pushBetaBuild({
      projectRoot: root, version: '1.0.0', build: '1', sku: 'com.example.app', scheme: 'App',
    }).then(() => null, (e) => e);
    assert.ok(err);
    assert.match(err.message, /构建失败/);
    assert.match(err.message, /doesn't include the iCloud capability/, 'message 含原始错误（不吞）');
    assert.ok(err.guide, '抛错带 guide');
    assert.ok(err.detail, '抛错带 detail（原始 stderr 独立保留）');
  } finally {
    process.env.PATH = prevPath;
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // 流程层：fail() 落 v.beta.error（message 原文 / guide / detail 独立），betaView 透出
  const { db, v, project } = makeBetaVersion('c4b-flow');
  const guideText = '操作指引：工程 entitlements 声明的能力未包含在 App ID / 描述文件中——请到 Xcode → Signing & Capabilities 或 developer.apple.com Identifiers 开启对应能力。';
  const raw = "Provisioning profile \"X\" doesn't include the iCloud capability.";
  const ad = {
    real: false,
    async checkCredentials() { return { configured: true, issues: [] }; },
    async locateApp() { return { targets: [{ name: 'App', bundleId: 'com.example.app' }], matchedSku: 'com.example.app' }; },
    async pushBetaBuild() {
      const e = new Error(`构建失败：\n- ${raw}`);
      e.guide = guideText;
      e.detail = raw;
      throw e;
    },
    async queryBetaProcessing() { return { state: 'VALID' }; },
  };
  const final = await betaFlow.runBetaPush({ dataDir: db, verId: v.id, projectRoot: project, version: '1.0.1', adapter: ad, wait: { pollMs: 5, maxMs: 500 } });
  assert.equal(final.ok, false);
  assert.match(final.beta.error.message, /构建失败/, 'message 保留原始形态');
  assert.equal(final.beta.error.guide, guideText, 'guide 独立落账');
  assert.equal(final.beta.error.detail, raw, 'detail 独立落账');
  const view = betaFlow.betaView(buildStore.readVersion(db, v.id));
  assert.equal(view.errorGuide, guideText, '视图透出 errorGuide（首屏指引依据）');
  assert.equal(view.errorDetail, raw, '视图透出 errorDetail（详情展开依据）');
});

/* ---------- C5 一键修复 ---------- */

function seedFailedBeta(name, { missing }) {
  const fx = makeBetaVersion(name);
  buildStore.mutateVersion(fx.db, fx.v.id, (r) => {
    r.beta = {
      status: 'failed', version: '1.0.1', build: '101', whatsNew: '修复说明',
      sku: 'com.example.app', bundleId: 'com.example.app', target: 'App',
      error: { message: '签名能力预检未通过…', at: '2026-09-30T00:00:00.000Z' },
      capabilityCheck: { state: 'failed', missing, checkedAt: '2026-09-30T00:00:00.000Z' },
    };
  });
  return fx;
}

t('C5a 一键修复确认门槛：未显式确认 → 拒绝执行且零 ASC 写调用；未定位应用 → 指引先推送', async () => {
  const ad = makeCapAdapter({ enableResult: { enabled: [], failed: [] } });
  const fx = seedFailedBeta('c5a', { missing: [{ capability: 'PUSH_NOTIFICATIONS', label: '推送', values: [], fixable: true }] });
  await assert.rejects(
    () => betaFlow.fixBetaCapabilities({ dataDir: fx.db, verId: fx.v.id, projectRoot: fx.project, confirm: false, adapter: ad }),
    /确认/,
    '无确认 → 拒绝（不默认修改开发者账号）',
  );
  await assert.rejects(
    () => betaFlow.fixBetaCapabilities({ dataDir: fx.db, verId: fx.v.id, projectRoot: fx.project, adapter: ad }),
    /确认/,
    '缺省无确认 → 拒绝',
  );
  assert.equal(ad.calls.enable, 0, '零 ASC 写调用');
  // 未定位（无 bundleId）→ 指引先推送
  const fx2 = makeBetaVersion('c5a-nolocate');
  await assert.rejects(
    () => betaFlow.fixBetaCapabilities({ dataDir: fx2.db, verId: fx2.v.id, projectRoot: fx2.project, confirm: true, adapter: ad }),
    /定位/,
  );
});

t('C5b 白名单能力经确认修复：POST 形状正确、仅白名单内能力；修复后自动重跑预检，通过则自动续跑推送', async () => {
  let capCalls = 0;
  const fx = seedFailedBeta('c5b', { missing: [{ capability: 'PUSH_NOTIFICATIONS', label: '推送（Push Notifications）', values: ['development'], fixable: true }] });
  const ad = makeCapAdapter({
    cap: () => {
      capCalls += 1;
      return capCalls === 1
        ? { ok: false, missing: [{ capability: 'PUSH_NOTIFICATIONS', label: '推送（Push Notifications）', values: ['development'], fixable: true }, { capability: 'APP_GROUPS', label: 'App Groups', values: ['group.com.example.app'], fixable: false }] }
        : { ok: true, enabled: ['PUSH_NOTIFICATIONS', 'APP_GROUPS'] };
    },
    enableResult: { enabled: ['PUSH_NOTIFICATIONS'], failed: [] },
  });
  const r = await betaFlow.fixBetaCapabilities({ dataDir: fx.db, verId: fx.v.id, projectRoot: fx.project, confirm: true, adapter: ad });
  assert.deepEqual(r.enabled, ['PUSH_NOTIFICATIONS']);
  assert.equal(ad.calls.enable, 1, '一次写调用');
  assert.deepEqual(ad.calls.enableArgs.capabilities, ['PUSH_NOTIFICATIONS'], '仅白名单内能力被提交启用（APP_GROUPS 过滤）');
  assert.deepEqual(ad.calls.enableArgs.bundleId, 'com.example.app');
  assert.equal(capCalls, 2, '修复后自动重跑预检');
  assert.equal(r.recheck.ok, true);
  assert.equal(r.autoContinue, true, '预检通过且无人工项 → 自动续跑推送');
  assert.match(r.note, /已启用：PUSH_NOTIFICATIONS/, '结果说明含已启用能力');
  assert.match(r.note, /人工/, 'APP_GROUPS 指引人工路径');
  // 落账更新
  const b = buildStore.readVersion(fx.db, fx.v.id).beta;
  assert.equal(b.capabilityCheck.state, 'passed');
  assert.deepEqual(b.capabilityFix.enabled, ['PUSH_NOTIFICATIONS']);
});

t('C5c iCloud 容器项如实告知不可自动修复：启用 ICLOUD 后容器仍需人工（needsManual），不自动续跑', async () => {
  let capCalls = 0;
  const fx = seedFailedBeta('c5c', { missing: [{ capability: 'ICLOUD', label: 'iCloud', values: ['iCloud.aldistudio.cam-media-man-mobile'], fixable: true }] });
  const ad = makeCapAdapter({
    cap: () => {
      capCalls += 1;
      return capCalls === 1
        ? { ok: false, missing: [{ capability: 'ICLOUD', label: 'iCloud', values: ['iCloud.aldistudio.cam-media-man-mobile'], fixable: true }] }
        : { ok: true, enabled: ['ICLOUD'] };
    },
    enableResult: { enabled: ['ICLOUD'], failed: [] },
  });
  const r = await betaFlow.fixBetaCapabilities({ dataDir: fx.db, verId: fx.v.id, projectRoot: fx.project, confirm: true, adapter: ad });
  assert.deepEqual(r.enabled, ['ICLOUD'], '能力级 ICLOUD 经确认启用');
  assert.equal(r.needsManual.length, 1, '容器关联如实标注需人工');
  assert.match(r.needsManual[0].reason, /iCloud\.aldistudio\.cam-media-man-mobile/);
  assert.match(r.needsManual[0].reason, /无 ASC API|人工/);
  assert.equal(r.autoContinue, false, '容器未关联 → 不自动续跑（避免 export 阶段再失败）');
  assert.match(r.note, /重试推送|人工/);
});

t('C5d 仅 APP_GROUPS（枚举外）缺失 → 不 POST、unfixable 指引网页操作', async () => {
  const fx = seedFailedBeta('c5d', { missing: [{ capability: 'APP_GROUPS', label: 'App Groups', values: ['group.com.example.app'], fixable: false }] });
  const ad = makeCapAdapter({
    cap: { ok: false, missing: [{ capability: 'APP_GROUPS', label: 'App Groups', values: ['group.com.example.app'], fixable: false }] },
    enableResult: { enabled: [], failed: [] },
  });
  const r = await betaFlow.fixBetaCapabilities({ dataDir: fx.db, verId: fx.v.id, projectRoot: fx.project, confirm: true, adapter: ad });
  assert.equal(ad.calls.enable, 0, '无 API 可修复项 → 不发生 ASC 写调用');
  assert.equal(r.autoContinue, false);
  assert.equal(r.unfixable.length, 1);
  assert.match(r.note, /Identifiers|人工/);
});

t('C5e ASC API 拒绝 / 凭据不可用 → failed 如实回报，不误报成功', async () => {
  const fx = seedFailedBeta('c5e', { missing: [{ capability: 'ICLOUD', label: 'iCloud', values: [], fixable: true }] });
  const ad = makeCapAdapter({
    cap: { ok: false, missing: [{ capability: 'ICLOUD', label: 'iCloud', values: [], fixable: true }] },
    enableResult: { enabled: [], failed: [{ capability: 'ICLOUD', error: 'ASC API 拒绝（HTTP 403）' }] },
  });
  const r = await betaFlow.fixBetaCapabilities({ dataDir: fx.db, verId: fx.v.id, projectRoot: fx.project, confirm: true, adapter: ad });
  assert.deepEqual(r.enabled, []);
  assert.equal(r.failed.length, 1);
  assert.match(r.failed[0].error, /403/);
  assert.equal(r.autoContinue, false);
  assert.match(r.note, /失败/);

  // 真实适配器：白名单外能力不 POST、如实标注；HTTP 拒绝如实回报
  const posts = [];
  const ascHttp = {
    async get() { return { status: 200, json: { data: [{ id: 'BND1', attributes: { identifier: 'com.example.app' } }] } }; },
    async request(p, method, body) { posts.push({ p, method, body }); return { status: 201, json: { data: { id: 'cap1' } } }; },
  };
  const real = betaFlow.createBetaAdapter({ appleAdapter: { real: true }, ascJwtProvider: () => 'jwt-stub', ascHttp });
  const okFix = await real.enableBundleCapabilities({ bundleId: 'com.example.app', capabilities: ['PUSH_NOTIFICATIONS'] });
  assert.deepEqual(okFix.enabled, ['PUSH_NOTIFICATIONS']);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].p, '/v1/bundleIdCapabilities');
  assert.equal(posts[0].method, 'POST');
  assert.deepEqual(posts[0].body, {
    data: {
      type: 'bundleIdCapabilities',
      attributes: { capabilityType: 'PUSH_NOTIFICATIONS', settings: [] },
      relationships: { bundleId: { data: { type: 'bundleIds', id: 'BND1' } } },
    },
  }, 'POST 请求形状（capabilityType + bundleId 关系）');
  const denied = await real.enableBundleCapabilities({ bundleId: 'com.example.app', capabilities: ['APP_GROUPS'] });
  assert.equal(posts.length, 1, '白名单外不 POST');
  assert.match(denied.failed[0].error, /白名单|人工/);
  const rej = await real.enableBundleCapabilities({ bundleId: 'com.example.app', capabilities: ['ICLOUD'] });
  // 上面的 ascHttp.request 仍返回 201——替换为 403 验证如实回报
  ascHttp.request = async () => ({ status: 403, json: { errors: [] } });
  const rej2 = await real.enableBundleCapabilities({ bundleId: 'com.example.app', capabilities: ['ICLOUD'] });
  assert.deepEqual(rej2.enabled, []);
  assert.match(rej2.failed[0].error, /403/);
  void rej;
});

/* ---------- C6 前端与服务端 / i18n ---------- */

t('C6a 前端与服务端接线：修复入口与确认弹窗、指引首屏与原始错误展开、降级警告、修复端点与确认门槛', () => {
  assert.match(viewAndActions(buildJs, "build"), /data-beta-fixcap/, '一键修复按钮动作');
  assert.match(viewAndActions(buildJs, "build"), /renderBetaFixConfirm/, '修复确认弹窗（防误触）');
  assert.match(viewAndActions(buildJs, "build"), /查看原始错误详情/, '原始错误可展开（details）');
  assert.match(viewAndActions(buildJs, "build"), /errorGuide/, '指引首屏渲染依据');
  assert.match(viewAndActions(buildJs, "build"), /capabilityCheck/, '预检状态渲染依据');
  assert.match(viewAndActions(buildJs, "build"), /fix-capabilities/, '前端调用修复端点');
  assert.match(serverSrc, /beta\/fix-capabilities/, '服务端修复端点');
  assert.match(serverSrc, /fixBetaCapabilities/, '服务端接流程函数');
  assert.match(serverSrc, /confirm: body\.confirm === true/, '确认门槛透传（无确认不发生账号变更）');
});

t('C6b i18n 中英同步：新增词条登记 EN / EN_DYNAMIC，i18n 源含本条目锚点', () => {
  const EN = I18N._dict.EN;
  const need = [
    '签名能力预检未通过：App ID 缺失下列能力',
    '可经 ASC API 自动启用',
    '需人工处理',
    '一键修复（确认后经 ASC API 启用）',
    '一键修复仅启用 ASC API 支持的能力且需确认执行；iCloud 容器注册与关联、App Groups 等无 API 项须人工处理（Xcode Signing & Capabilities 或网页 Identifiers 勾选）。',
    '即将修改开发者账号：为该 App ID 启用上列 ASC API 可修复能力（仅白名单内）。iCloud 容器注册与关联、App Groups 等无 API 项仍需人工处理；不会静默执行任何其他账号变更。',
    '确认修复',
    '修复中…',
    '查看原始错误详情',
    '已执行',
  ];
  const missing = need.filter((k) => !(k in EN));
  assert.deepEqual(missing, [], `EN 缺少词条：${missing.join('、')}`);
  const D = I18N._dict.EN_DYNAMIC;
  for (const k of ['一键修复确认（◇）', '✓ 一键修复完成：◇', '✕ 一键修复失败：◇', '上次修复：◇']) {
    assert.ok(k in D, `EN_DYNAMIC 缺少：${k}`);
  }
  assert.ok(i18nSrc.includes('REQ-20260930-002'), 'i18n 有本条目注释锚点');
});

/* ---------- 运行 ---------- */

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    failed += 1;
    console.error(`✗ ${name}\n    ${String(e && e.message).split('\n')[0]}`);
  }
}
console.log(failed ? `\n${failed} 个用例未通过` : '\n全部通过');
process.exit(failed ? 1 : 0);
