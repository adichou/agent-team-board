// 【已退役】原 scripts/tests/bug-20260930-002.test.mjs —— ASC / Xcode 内测链 lib 级语义（pbxproj 发现解析），无浏览器承载点，后续处理
#!/usr/bin/env node
// BUG-20260930-002 beta locate/build 链路无法定位真实 Xcode 工程 ——
// pbxproj 发现与解析三重缺陷修复测试：
//   1. findXcodeProject：projDir 内自动发现 *.xcodeproj（显式 .xcodeproj / pbxproj 直接用；
//      无工程返回 null，不静默降级）；
//   2. parsePbxprojTargets：真实 pbxproj 格式（/* Begin PBXNativeTarget section */ 标记、
//      target → XCConfigurationList → XCBuildConfiguration 关联链）两遍解析；
//      PRODUCT_BUNDLE_IDENTIFIER 位于 XCBuildConfiguration 段（不在 target 块内）；
//      Release 配置优先；多 target 区分 app / 测试扩展，app 优先排序；
//   3. locateApp（真实适配器）：对含 .xcodeproj 子目录的临时工程返回非空 targets 与工程路径；
//   4. pushBetaBuild：xcodebuild -project 参数为 .xcodeproj 路径（命令捕获桩断言），
//      runBetaPush 把 locate 发现的工程路径带给 pushBetaBuild，多 target 按 app 优先选取。
// 用法：node scripts/tests/bug-20260930-002.test.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as buildStore from '../lib/build-store.mjs';
import * as betaFlow from '../lib/beta-flow.mjs';
import {
  createRealAdapter, findXcodeProject, parsePbxprojTargets,
} from '../lib/release-apple.mjs';

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

const H1 = 'a'.repeat(40);

/* ---------- 真实格式 pbxproj 样本（Xcode 实际输出形态，制表符缩进） ---------- */

const PBXPROJ_SAMPLE = `// !$*UTF8*$!
{
	archiveVersion = 1;
	objectVersion = 56;
	objects = {

/* Begin PBXNativeTarget section */
		4A1000000000000000000001 /* cam-media-man-mobile */ = {
			isa = PBXNativeTarget;
			buildConfigurationList = 4B2000000000000000000001 /* Build configuration list for PBXNativeTarget "cam-media-man-mobile" */;
			buildPhases = (
				4C3000000000000000000001 /* Sources */,
				4C3000000000000000000002 /* Frameworks */,
				4C3000000000000000000003 /* Resources */,
			);
			dependencies = (
			);
			name = cam-media-man-mobile;
			productName = cam-media-man-mobile;
			productReference = 4D4000000000000000000001 /* cam-media-man-mobile.app */;
			productType = "com.apple.product-type.application";
		};
		4A1000000000000000000002 /* cam-media-man-mobileTests */ = {
			isa = PBXNativeTarget;
			buildConfigurationList = 4B2000000000000000000002 /* Build configuration list for PBXNativeTarget "cam-media-man-mobileTests" */;
			buildPhases = (
				4C3000000000000000000004 /* Sources */,
			);
			dependencies = (
				4E5000000000000000000001 /* PBXTargetDependency */,
			);
			name = cam-media-man-mobileTests;
			productName = cam-media-man-mobileTests;
			productReference = 4D4000000000000000000002 /* cam-media-man-mobileTests.xctest */;
			productType = "com.apple.product-type.bundle.unit-test";
		};
		4A1000000000000000000003 /* ShareWidget */ = {
			isa = PBXNativeTarget;
			buildConfigurationList = 4B2000000000000000000003 /* Build configuration list for PBXNativeTarget "ShareWidget" */;
			buildPhases = (
			);
			dependencies = (
			);
			name = ShareWidget;
			productName = ShareWidget;
			productReference = 4D4000000000000000000003 /* ShareWidget.appex */;
			productType = "com.apple.product-type.app-extension";
		};
		4A1000000000000000000004 /* cam-media-man */ = {
			isa = PBXNativeTarget;
			buildConfigurationList = 4B2000000000000000000004 /* Build configuration list for PBXNativeTarget "cam-media-man" */;
			buildPhases = (
			);
			dependencies = (
			);
			name = cam-media-man;
			productName = cam-media-man;
			productReference = 4D4000000000000000000004 /* cam-media-man.app */;
			productType = "com.apple.product-type.application";
		};
		4A1000000000000000000005 /* cam-media-man-watch */ = {
			isa = PBXNativeTarget;
			buildConfigurationList = 4B2000000000000000000005 /* Build configuration list for PBXNativeTarget "cam-media-man-watch" */;
			buildPhases = (
			);
			dependencies = (
			);
			name = cam-media-man-watch;
			productName = cam-media-man-watch;
			productReference = 4D4000000000000000000005 /* cam-media-man-watch.app */;
			productType = "com.apple.product-type.application";
		};
/* End PBXNativeTarget section */

/* Begin XCBuildConfiguration section */
		4F6000000000000000000001 /* Debug */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				CODE_SIGN_STYLE = Automatic;
				DEVELOPMENT_TEAM = ALDISTUDIO01;
				PRODUCT_BUNDLE_IDENTIFIER = "aldistudio.cam-media-man-mobile";
				SDKROOT = iphoneos;
				TARGETED_DEVICE_FAMILY = "1,2";
			};
			name = Debug;
		};
		4F6000000000000000000002 /* Release */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				CODE_SIGN_STYLE = Manual;
				DEVELOPMENT_TEAM = ALDISTUDIO01;
				PRODUCT_BUNDLE_IDENTIFIER = "aldistudio.cam-media-man-mobile";
				SDKROOT = iphoneos;
				TARGETED_DEVICE_FAMILY = "1,2";
			};
			name = Release;
		};
		4F6000000000000000000003 /* Debug */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				PRODUCT_BUNDLE_IDENTIFIER = "aldistudio.cam-media-man-mobile-tests.debug";
			};
			name = Debug;
		};
		4F6000000000000000000004 /* Release */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				PRODUCT_BUNDLE_IDENTIFIER = "aldistudio.cam-media-man-mobile-tests";
			};
			name = Release;
		};
		4F6000000000000000000005 /* Debug */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				PRODUCT_BUNDLE_IDENTIFIER = "aldistudio.cam-media-man-mobile.sharewidget";
			};
			name = Debug;
		};
		4F6000000000000000000006 /* Release */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				PRODUCT_BUNDLE_IDENTIFIER = "aldistudio.cam-media-man-mobile.sharewidget";
			};
			name = Release;
		};
		4F6000000000000000000007 /* Release */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				PRODUCT_BUNDLE_IDENTIFIER = "aldistudio.cam-media-man";
				SDKROOT = macosx;
			};
			name = Release;
		};
		4F6000000000000000000008 /* Release */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				PRODUCT_BUNDLE_IDENTIFIER = "aldistudio.cam-media-man-mobile.watchkitapp";
				SDKROOT = watchos;
			};
			name = Release;
		};
/* End XCBuildConfiguration section */

/* Begin XCConfigurationList section */
		4B2000000000000000000001 /* Build configuration list for PBXNativeTarget "cam-media-man-mobile" */ = {
			isa = XCConfigurationList;
			buildConfigurations = (
				4F6000000000000000000001 /* Debug */,
				4F6000000000000000000002 /* Release */,
			);
			defaultConfigurationIsVisible = 0;
			defaultConfigurationName = Release;
		};
		4B2000000000000000000002 /* Build configuration list for PBXNativeTarget "cam-media-man-mobileTests" */ = {
			isa = XCConfigurationList;
			buildConfigurations = (
				4F6000000000000000000003 /* Debug */,
				4F6000000000000000000004 /* Release */,
			);
			defaultConfigurationIsVisible = 0;
			defaultConfigurationName = Release;
		};
		4B2000000000000000000003 /* Build configuration list for PBXNativeTarget "ShareWidget" */ = {
			isa = XCConfigurationList;
			buildConfigurations = (
				4F6000000000000000000005 /* Debug */,
				4F6000000000000000000006 /* Release */,
			);
			defaultConfigurationIsVisible = 0;
			defaultConfigurationName = Release;
		};
		4B2000000000000000000004 /* Build configuration list for PBXNativeTarget "cam-media-man" */ = {
			isa = XCConfigurationList;
			buildConfigurations = (
				4F6000000000000000000007 /* Release */,
			);
			defaultConfigurationIsVisible = 0;
			defaultConfigurationName = Release;
		};
		4B2000000000000000000005 /* Build configuration list for PBXNativeTarget "cam-media-man-watch" */ = {
			isa = XCConfigurationList;
			buildConfigurations = (
				4F6000000000000000000008 /* Release */,
			);
			defaultConfigurationIsVisible = 0;
			defaultConfigurationName = Release;
		};
/* End XCConfigurationList section */
	};
	rootObject = 4A0000000000000000000000 /* Project object */;
}
`;

/* ---------- 1. parsePbxprojTargets：真实格式两遍解析 ---------- */

t('B1 parsePbxprojTargets 解析真实格式：target 名 + Bundle ID（经 buildConfigurationList 关联链），Release 配置优先', () => {
  const targets = parsePbxprojTargets(PBXPROJ_SAMPLE);
  assert.equal(targets.length, 5, JSON.stringify(targets));
  const byName = Object.fromEntries(targets.map((x) => [x.name, x]));
  // app target：name 与 Bundle ID 均来自真实格式字段
  assert.equal(byName['cam-media-man-mobile'].bundleId, 'aldistudio.cam-media-man-mobile');
  assert.equal(byName['cam-media-man-mobile'].productType, 'com.apple.product-type.application');
  assert.equal(byName['cam-media-man-mobile'].sdk, 'iphoneos', 'SDKROOT 一并解析（平台区分依据）');
  // 测试扩展：Debug 与 Release 的 Bundle ID 不同 → 取 Release（优先规则）
  assert.equal(byName['cam-media-man-mobileTests'].bundleId, 'aldistudio.cam-media-man-mobile-tests',
    'Release 配置优先（非 .debug 后缀）');
  assert.equal(byName['cam-media-man-mobileTests'].productType, 'com.apple.product-type.bundle.unit-test');
  // widget 扩展：区分非 app target
  assert.equal(byName.ShareWidget.bundleId, 'aldistudio.cam-media-man-mobile.sharewidget');
  assert.equal(byName.ShareWidget.productType, 'com.apple.product-type.app-extension');
  // 同为 application 的 macOS / watch app：按 SDKROOT 区分（bundle 后缀 .watchkitapp）
  assert.equal(byName['cam-media-man'].sdk, 'macosx');
  assert.equal(byName['cam-media-man-watch'].sdk, 'watchos');
  assert.equal(byName['cam-media-man-watch'].bundleId, 'aldistudio.cam-media-man-mobile.watchkitapp');
});

t('B2 parsePbxprojTargets 多 target 按 app 优先排序（同类保持文件出现顺序）；非工程文本返回空', () => {
  const targets = parsePbxprojTargets(PBXPROJ_SAMPLE);
  assert.equal(targets[0].name, 'cam-media-man-mobile', 'app target 排最前');
  assert.deepEqual(targets.map((x) => x.name), [
    'cam-media-man-mobile', 'cam-media-man', 'cam-media-man-watch', 'cam-media-man-mobileTests', 'ShareWidget',
  ]);
  // 非真实格式的旧标记（/* Begin PBXNativeTarget */，无 section 字样）不再命中 → 空（如实暴露解析失败）
  const legacy = '/* Begin PBXNativeTarget */\nname = Old;\n/* End PBXNativeTarget */\n';
  assert.deepEqual(parsePbxprojTargets(legacy), [], '解析不到 target 时返回空（不虚构）');
  assert.deepEqual(parsePbxprojTargets(''), []);
  assert.deepEqual(parsePbxprojTargets(null), []);
});

/* ---------- 2. findXcodeProject：.xcodeproj 发现 ---------- */

t('B3 findXcodeProject：含 .xcodeproj 子目录命中；显式 .xcodeproj / pbxproj 路径直接用；无工程返回 null', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-bug-293002-'));
  try {
    // 无工程目录 → null（不静默降级）
    assert.equal(findXcodeProject(tmp), null);
    assert.equal(findXcodeProject(path.join(tmp, 'not-exists')), null);
    // 一层目录内发现 *.xcodeproj/project.pbxproj
    const proj = path.join(tmp, 'cam-media-man.xcodeproj');
    fs.mkdirSync(proj, { recursive: true });
    fs.writeFileSync(path.join(proj, 'project.pbxproj'), PBXPROJ_SAMPLE);
    assert.equal(findXcodeProject(tmp), proj, '在 projDir 一层目录内发现 .xcodeproj');
    // 显式指向 .xcodeproj 目录 → 直接用
    assert.equal(findXcodeProject(proj), proj);
    // 显式指向 project.pbxproj 文件 → 归位到 .xcodeproj 目录
    assert.equal(findXcodeProject(path.join(proj, 'project.pbxproj')), proj);
    // 显式指向 .xcodeproj 但 pbxproj 缺失 → 按显式意图直接用（locate 阶段如实报无 target）
    const emptyProj = path.join(tmp, 'Empty.xcodeproj');
    fs.mkdirSync(emptyProj);
    assert.equal(findXcodeProject(emptyProj), emptyProj, '显式 .xcodeproj 直接用（不擅自换工程）');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

/* ---------- 3. locateApp（真实适配器）：临时工程返回非空 targets 与工程路径 ---------- */

function mkXcodeProject(name) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-bug-293002-'));
  const root = path.join(tmp, name);
  fs.mkdirSync(path.join(root, 'cam-media-man.xcodeproj'), { recursive: true });
  fs.writeFileSync(path.join(root, 'cam-media-man.xcodeproj', 'project.pbxproj'), PBXPROJ_SAMPLE);
  fs.writeFileSync(path.join(root, 'App.swift'), 'let x = 1\n');
  return { tmp, root };
}

t('B4 locateApp（真实适配器）：config 为空时自动发现 .xcodeproj，解析出 app target（推送目标只取 app），带回工程路径', async () => {
  const { tmp, root } = mkXcodeProject('locate');
  try {
    const adapter = createRealAdapter({ appRepoPath: path.join(tmp, 'no-app-repo') });
    // beta 链路口径：config 为空对象（BUG 现场）
    const info = await adapter.locateApp({ projectRoot: root, config: {} });
    assert.ok(Array.isArray(info.targets) && info.targets.length >= 1,
      `targets 非空：${JSON.stringify(info)}`);
    // 多 app target（iOS + macOS + watch）时推送目标只取 iOS app（TestFlight 为 iOS 链路）
    assert.deepEqual(info.targets.map((x) => x.name), ['cam-media-man-mobile'], JSON.stringify(info.targets));
    assert.equal(info.targets[0].bundleId, 'aldistudio.cam-media-man-mobile');
    assert.ok(info.targets.every((x) => x.productType === 'com.apple.product-type.application'),
      '推送目标不含测试 / 扩展 target');
    assert.equal(info.matchedSku, null, '无 app.yaml 映射时 matchedSku 为 null');
    assert.equal(info.project, path.join(root, 'cam-media-man.xcodeproj'), '带回 .xcodeproj 路径供 build 使用');

    // config.projectPath 显式指向 .xcodeproj：同样命中
    const info2 = await adapter.locateApp({
      projectRoot: root,
      config: { projectPath: path.join(root, 'cam-media-man.xcodeproj') },
    });
    assert.equal(info2.targets[0].bundleId, 'aldistudio.cam-media-man-mobile');

    // 非 Xcode 工程目录：空 targets（维持「未定位到任何 target」如实报错口径）
    const none = await adapter.locateApp({ projectRoot: path.join(tmp, 'not-a-repo'), config: {} });
    assert.deepEqual(none.targets, []);
    // 显式指向空 .xcodeproj（无 pbxproj）：不抛异常，如实返回空 targets
    const emptyProj = path.join(root, 'Empty.xcodeproj');
    fs.mkdirSync(emptyProj);
    const empty = await adapter.locateApp({ projectRoot: root, config: { projectPath: emptyProj } });
    assert.deepEqual(empty.targets, []);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

/* ---------- 4. pushBetaBuild：xcodebuild -project 传 .xcodeproj 路径 ---------- */

t('B5 pushBetaBuild（真实适配器）：xcodebuild -project 参数为 .xcodeproj 路径（命令捕获桩断言，不真实构建）', async () => {
  const { tmp, root } = mkXcodeProject('build');
  const binDir = path.join(tmp, 'bin');
  const capture = path.join(tmp, 'xcodebuild-args.txt');
  fs.mkdirSync(binDir, { recursive: true });
  // 捕获桩：记录入参后以非零退出（构建如实失败即止——不真实执行 xcodebuild）
  fs.writeFileSync(path.join(binDir, 'xcodebuild'), `#!/bin/sh\nprintf '%s\\n' "$@" > ${JSON.stringify(capture)}\nexit 1\n`);
  fs.chmodSync(path.join(binDir, 'xcodebuild'), 0o755);
  const prevPath = process.env.PATH;
  process.env.PATH = `${binDir}${path.delimiter}${prevPath}`;
  try {
    const adapter = betaFlow.createBetaAdapter();
    await assert.rejects(
      () => adapter.pushBetaBuild({
        projectRoot: root, version: '1.0.0', build: '1', sku: 'aldistudio.cam-media-man-mobile', scheme: 'cam-media-man-mobile',
      }),
      /构建失败/,
      '捕获桩非零退出 → 构建失败如实抛错（不伪造成功）',
    );
    const args = fs.readFileSync(capture, 'utf8').split('\n').filter(Boolean);
    const i = args.indexOf('-project');
    assert.ok(i >= 0, `xcodebuild 参数含 -project：${JSON.stringify(args)}`);
    assert.equal(args[i + 1], path.join(root, 'cam-media-man.xcodeproj'),
      '-project 指向 locate 发现的 .xcodeproj 路径（不再是仓库根 "."）');
  } finally {
    process.env.PATH = prevPath;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

/* ---------- 5. runBetaPush 接线：工程路径传递与 app 优先选取 ---------- */

t('B6 runBetaPush：locate 的 .xcodeproj 路径透传 pushBetaBuild；多 target 按 app 优先选取（不选测试扩展）', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-bug-293002-'));
  try {
    const db = path.join(tmp, 'agent-team-board');
    const v = buildStore.createVersion(db, {
      name: '内测版本', version: '1.0.1',
      items: [{ itemId: 'REQ-20260929-004', commits: [H1] }],
    });
    const seen = [];
    const xcodeproj = path.join(tmp, 'proj', 'App.xcodeproj');
    const ad = {
      real: false,
      async checkCredentials() { return { configured: true, issues: [], reference: '~/.appstoreconnect/config.json' }; },
      async locateApp() {
        // 故意让测试扩展排在 app 之前（app 优先规则须选中 app）
        return {
          targets: [
            { name: 'AppTests', bundleId: 'com.example.app.tests', productType: 'com.apple.product-type.bundle.unit-test' },
            { name: 'App', bundleId: 'com.example.app', productType: 'com.apple.product-type.application' },
          ],
          matchedSku: null,
          project: xcodeproj,
        };
      },
      async pushBetaBuild(args) { seen.push(args); return { uploadId: 'sim-1' }; },
      async queryBetaProcessing() { return { state: 'VALID' }; },
    };
    const final = await betaFlow.runBetaPush({
      dataDir: db, verId: v.id, projectRoot: path.join(tmp, 'proj'), version: '1.0.1',
      adapter: ad, wait: { pollMs: 5, maxMs: 2000 },
    });
    assert.equal(final.ok, true, JSON.stringify(final.beta));
    assert.equal(seen.length, 1);
    assert.equal(seen[0].scheme, 'App', '多 target 按 app 优先选取（非测试扩展）');
    assert.equal(seen[0].sku, 'com.example.app');
    assert.equal(seen[0].project, xcodeproj, 'locate 发现的 .xcodeproj 路径透传给 pushBetaBuild');
    assert.equal(final.beta.bundleId, 'com.example.app');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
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
