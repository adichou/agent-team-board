#!/usr/bin/env node
// REQ-20260930-001 beta 推送 export 阶段缺省自动生成 ExportOptions（显式文件优先）——
// 测试 C1~C7（C8 回归由全量 npm test 覆盖）：
//   C1 parsePbxprojTargets 解析所选 target 的 DEVELOPMENT_TEAM / CODE_SIGN_STYLE
//      （Release 配置优先；locateApp 一并透出）；
//   C2 deriveDefaultExportOptions：内容五键（method / signingStyle / teamID /
//      uploadSymbols=true / destination=export），method 按 xcodebuild 版本取
//      app-store-connect（Xcode ≥ 15.3）/ app-store（旧版）；
//   C3 DEVELOPMENT_TEAM 缺失 / 工程不可解析 → 明确报错（提示补显式文件或工程签名配置），
//      不静默生成错误配置；
//   C4 真实适配器 build：exportOptions 注入时缺省 ExportOptions 写入构建临时目录
//      （与 xcarchive 同目录；beta 目录名 atb-release-xc-beta-*），export 命令实际引用；
//      显式 exportOptionsPlist 优先（不生成）；
//   C5 pushBetaBuild：项目根显式 ExportOptions.plist 优先（路径透传、内容不改写、不触发生成）；
//   C6 pushBetaBuild：无显式文件 → 自动生成注入 build；上传成功清理本次构建临时目录，
//      使用方项目根零新增；上传失败目录保留；
//   C7 pruneBetaBuildDirs：失败目录保留最近一次供排查，更早清理（只动 beta 目录）。
// 用法：node scripts/tests/req-20260930-001.test.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as betaFlow from '../lib/beta-flow.mjs';
import {
  createRealAdapter, parsePbxprojTargets, deriveDefaultExportOptions, pruneBetaBuildDirs,
} from '../lib/release-apple.mjs';

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

/* ---------- 工具：临时 Xcode 工程 / 命令桩 ---------- */

const G = {
  target: `4A1${'0'.repeat(19)}01`,
  cfgList: `4B2${'0'.repeat(19)}01`,
  cfgDebug: `4F6${'0'.repeat(19)}01`,
  cfgRelease: `4F6${'0'.repeat(19)}02`,
  root: `4A0${'0'.repeat(21)}`,
};

// 最小真实格式 pbxproj（App 单 target；Debug / Release 两配置，字段可裁剪）
function pbxprojText({ team = 'RELTEAM001', style = 'Automatic', debugTeam = 'DEBUGTEAM01', debugStyle = 'Manual' } = {}) {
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
${line('CODE_SIGN_STYLE', debugStyle)}${line('DEVELOPMENT_TEAM', debugTeam)}				PRODUCT_BUNDLE_IDENTIFIER = "com.example.app";
				SDKROOT = iphoneos;
			};
			name = Debug;
		};
		${G.cfgRelease} /* Release */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
${line('CODE_SIGN_STYLE', style)}${line('DEVELOPMENT_TEAM', team)}				PRODUCT_BUNDLE_IDENTIFIER = "com.example.app";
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

function mkProj(name, pbxOpts = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-req-293001-'));
  const root = path.join(tmp, name);
  fs.mkdirSync(path.join(root, 'App.xcodeproj'), { recursive: true });
  fs.writeFileSync(path.join(root, 'App.xcodeproj', 'project.pbxproj'), pbxprojText(pbxOpts));
  fs.writeFileSync(path.join(root, 'App.swift'), 'let x = 1\n');
  return { tmp, root };
}

function stubBin(dir, name, script) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), script);
  fs.chmodSync(path.join(dir, name), 0o755);
}

// xcodebuild 捕获桩：记录每次调用入参；-version 打印版本；-exportArchive 产出假 ipa
function xcCaptureStub(capture, version = 'Xcode 16.0') {
  return `#!/bin/sh
printf '%s\\n' "$@" >> ${JSON.stringify(capture)}
echo '===' >> ${JSON.stringify(capture)}
case " $* " in
  *" -version "*)
    echo '${version}'
    exit 0
    ;;
  *" -exportArchive "*)
    prev=''
    for a in "$@"; do
      if [ "$prev" = "-exportPath" ]; then
        mkdir -p "$a"
        touch "$a/App.ipa"
      fi
      prev=$a
    done
    exit 0
    ;;
  *)
    exit 0
    ;;
esac
`;
}

const readInvocations = (capture) => fs.readFileSync(capture, 'utf8')
  .split('\n===\n')
  .map((block) => block.split('\n').filter(Boolean))
  .filter((a) => a.length);

async function withBin(dir, name, script, fn) {
  stubBin(dir, name, script);
  const prev = process.env.PATH;
  process.env.PATH = `${dir}${path.delimiter}${prev}`;
  try {
    return await fn();
  } finally {
    process.env.PATH = prev;
  }
}

/* ---------- C1 签名信息解析（与所选 target 的 pbxproj 配置一致） ---------- */

t('C1 parsePbxprojTargets 解析 DEVELOPMENT_TEAM / CODE_SIGN_STYLE（Release 配置优先），locateApp 一并透出', async () => {
  const src = pbxprojText({ team: 'RELTEAM001', style: 'Automatic', debugTeam: 'DEBUGTEAM01', debugStyle: 'Manual' });
  const targets = parsePbxprojTargets(src);
  const app = targets.find((x) => x.name === 'App');
  assert.ok(app, '解析出 App target');
  assert.equal(app.developmentTeam, 'RELTEAM001', 'DEVELOPMENT_TEAM 取 Release 配置（非 Debug）');
  assert.equal(app.signingStyle, 'Automatic', 'CODE_SIGN_STYLE 取 Release 配置（非 Debug）');

  // locateApp（真实适配器）透出同口径字段
  const { tmp, root } = mkProj('c1-locate', { team: 'RELTEAM001', style: 'Automatic' });
  try {
    const info = await createRealAdapter({ appRepoPath: path.join(tmp, 'no-app-repo') })
      .locateApp({ projectRoot: root, config: {} });
    assert.equal(info.targets[0].name, 'App');
    assert.equal(info.targets[0].developmentTeam, 'RELTEAM001', 'locate 透出 developmentTeam');
    assert.equal(info.targets[0].signingStyle, 'Automatic', 'locate 透出 signingStyle');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

/* ---------- C2 缺省内容求值（五键 + method 版本兼容） ---------- */

t('C2 deriveDefaultExportOptions：五键内容与所选 target 一致；method 按 xcodebuild 版本取值', async () => {
  const { tmp, root } = mkProj('c2-derive', { team: 'RELTEAM001', style: 'Automatic', debugTeam: 'DEBUGTEAM01', debugStyle: 'Manual' });
  const binDir = path.join(tmp, 'bin');
  try {
    // 现代版本 → app-store-connect
    await withBin(binDir, 'xcodebuild', "#!/bin/sh\necho 'Xcode 16.0'\nexit 0\n", async () => {
      const o = await deriveDefaultExportOptions({ projectRoot: root, project: null, scheme: 'App' });
      assert.deepEqual(o, {
        method: 'app-store-connect', signingStyle: 'automatic', teamID: 'RELTEAM001',
        uploadSymbols: true, destination: 'export',
      }, '缺省内容五键，teamID / signingStyle 取 Release 配置');
    });
    // 旧版（15.2）→ app-store；边界（15.3）→ app-store-connect
    await withBin(binDir, 'xcodebuild', "#!/bin/sh\necho 'Xcode 15.2\nbuild 15C5000'\nexit 0\n", async () => {
      assert.equal((await deriveDefaultExportOptions({ projectRoot: root, project: null, scheme: 'App' })).method, 'app-store',
        'Xcode < 15.3 回退旧值 app-store');
    });
    await withBin(binDir, 'xcodebuild', "#!/bin/sh\necho 'Xcode 15.3'\nexit 0\n", async () => {
      assert.equal((await deriveDefaultExportOptions({ projectRoot: root, project: null, scheme: 'App' })).method, 'app-store-connect',
        'Xcode 15.3 起用新值');
    });
    // 版本探测失败 → 现代缺省值（export 由 xcodebuild 如实执行）
    await withBin(binDir, 'xcodebuild', '#!/bin/sh\nexit 1\n', async () => {
      assert.equal((await deriveDefaultExportOptions({ projectRoot: root, project: null, scheme: 'App' })).method, 'app-store-connect');
    });
    // CODE_SIGN_STYLE 缺失 → 缺省 automatic
    const { tmp: t2, root: noStyle } = mkProj('c2-nostyle', { team: 'RELTEAM001', style: null });
    try {
      await withBin(binDir, 'xcodebuild', "#!/bin/sh\necho 'Xcode 16.0'\nexit 0\n", async () => {
        const o = await deriveDefaultExportOptions({ projectRoot: noStyle, project: null, scheme: 'App' });
        assert.equal(o.signingStyle, 'automatic', 'CODE_SIGN_STYLE 缺失回退 automatic');
        assert.equal(o.teamID, 'RELTEAM001');
      });
    } finally {
      fs.rmSync(t2, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

/* ---------- C3 无法解析时明确报错（不静默生成错误配置） ---------- */

t('C3 DEVELOPMENT_TEAM 缺失 / 工程不可解析 → 明确报错（提示补显式文件或工程签名配置），不静默生成', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-req-293001-'));
  try {
    const empty = path.join(tmp, 'empty');
    fs.mkdirSync(empty);
    await assert.rejects(
      () => deriveDefaultExportOptions({ projectRoot: empty, project: null, scheme: 'App' }),
      /ExportOptions\.plist/,
      '无工程（project.pbxproj）→ 提示补显式文件',
    );
    const { root: noTeam } = mkProj('c3-noteam', { team: null, style: 'Automatic' });
    await assert.rejects(
      () => deriveDefaultExportOptions({ projectRoot: noTeam, project: null, scheme: 'App' }),
      /DEVELOPMENT_TEAM/,
      'teamID 无法解析 → 如实报错',
    );
    const err = await deriveDefaultExportOptions({ projectRoot: noTeam, project: null, scheme: 'App' }).then(() => null, (e) => e);
    assert.match(err.message, /ExportOptions\.plist|签名/, '报错含补救指引（显式文件 / 工程签名配置）');
    // 经真实 pushBetaBuild 透出（不静默生成错误配置）
    await assert.rejects(
      () => betaFlow.createBetaAdapter().pushBetaBuild({
        projectRoot: noTeam, version: '1.0.0', build: '1', sku: 'com.example.app', scheme: 'App',
      }),
      /DEVELOPMENT_TEAM/,
      'beta 推送链路如实报错（不再走到 export 才失败）',
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

/* ---------- C4 真实 build：生成文件写入构建临时目录并被 export 命令引用 ---------- */

t('C4 真实适配器 build：exportOptions 注入 → 缺省 ExportOptions 写入构建临时目录（与 xcarchive 同目录）且 export 命令引用；显式 exportOptionsPlist 优先不生成', async () => {
  const { tmp, root } = mkProj('c4-build', { team: 'RELTEAM001', style: 'Automatic' });
  const binDir = path.join(tmp, 'bin');
  const capture = path.join(tmp, 'xc-capture.txt');
  try {
    const result = await withBin(binDir, 'xcodebuild', xcCaptureStub(capture), async () => {
      const apple = createRealAdapter({ appRepoPath: path.join(tmp, 'no-app-repo') });
      const b = await apple.build({
        config: {
          projectPath: path.join(root, 'App.xcodeproj'), scheme: 'App', version: '1.0.0', build: '7', platform: 'IOS',
          exportOptions: { method: 'app-store-connect', signingStyle: 'automatic', teamID: 'RELTEAM001', uploadSymbols: true, destination: 'export' },
        },
        sourceOid: 'beta', sku: 'com.example.app',
      });
      assert.equal(b.ok, true, JSON.stringify(b.issues));
      return b;
    });
    assert.match(path.basename(result.outDir), /^atb-release-xc-beta-\d+$/, 'beta 构建临时目录命名（atb-release-xc-beta-*）');
    assert.ok(result.artifact.path.endsWith('App.ipa'), 'export 产出 ipa（走通 export 阶段）');
    const exp = readInvocations(capture).filter((a) => a.includes('-exportArchive')).pop();
    const i = exp.indexOf('-exportOptionsPlist');
    assert.ok(i >= 0, 'export 命令带 -exportOptionsPlist');
    const eop = exp[i + 1];
    assert.equal(eop, path.join(result.outDir, 'ExportOptions.plist'), '生成文件与 xcarchive 同目录（构建临时目录内）');
    assert.equal(path.dirname(exp[exp.indexOf('-archivePath') + 1]), result.outDir, 'xcarchive 也在同一临时目录');
    assert.ok(!eop.startsWith(root), '不写进使用方项目');
    const xml = fs.readFileSync(eop, 'utf8');
    for (const [k, v] of [['method', 'app-store-connect'], ['signingStyle', 'automatic'], ['teamID', 'RELTEAM001'], ['destination', 'export']]) {
      assert.ok(xml.includes(`<key>${k}</key><string>${v}</string>`), `生成内容含 ${k}=${v}`);
    }
    assert.ok(xml.includes('<key>uploadSymbols</key><true/>'), '生成内容含 uploadSymbols=true');

    // 显式优先（build 层）：提供 exportOptionsPlist 时不生成、路径透传
    const explicit = path.join(tmp, 'my-export.plist');
    fs.writeFileSync(explicit, '<?xml version="1.0"?><plist version="1.0"><dict><key>method</key><string>enterprise</string></dict></plist>\n');
    const b2 = await withBin(binDir, 'xcodebuild', xcCaptureStub(capture), async () => {
      const apple = createRealAdapter({ appRepoPath: path.join(tmp, 'no-app-repo') });
      return apple.build({
        config: {
          projectPath: path.join(root, 'App.xcodeproj'), scheme: 'App', version: '1.0.0', build: '8', platform: 'IOS',
          exportOptionsPlist: explicit,
        },
        sourceOid: 'beta', sku: 'com.example.app',
      });
    });
    assert.equal(b2.ok, true, JSON.stringify(b2.issues));
    const exp2 = readInvocations(capture).filter((a) => a.includes('-exportArchive')).pop();
    assert.equal(exp2[exp2.indexOf('-exportOptionsPlist') + 1], explicit, '显式文件优先：export 命令引用显式路径');
    assert.equal(fs.existsSync(path.join(b2.outDir, 'ExportOptions.plist')), false, '有显式文件时不生成');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

/* ---------- C5/C6 pushBetaBuild 接线（注入 apple 桩隔离 xcodebuild / 网络） ---------- */

function appleStubOf(tmp, { uploadOk = true } = {}) {
  const seen = [];
  const outDir = path.join(tmp, 'atb-release-xc-beta-4242');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'App.xcarchive'), 'stub');
  const apple = {
    real: true,
    async build({ config, sourceOid, sku }) {
      seen.push({ kind: 'build', config });
      return {
        ok: true,
        artifact: { path: path.join(outDir, 'export', 'App.ipa'), digest: 'sha256:stub', sizeBytes: 1 },
        issues: [], sourceOid, sku, outDir,
      };
    },
    async upload({ artifact }) {
      seen.push({ kind: 'upload', artifact });
      if (!uploadOk) throw new Error('上传失败：桩（simulated）');
      return { uploadId: 'up-stub-1' };
    },
  };
  return { apple, seen, outDir };
}

t('C5 pushBetaBuild：项目根显式 ExportOptions.plist 优先（路径透传、内容不改写、不触发自动生成）', async () => {
  const { tmp, root } = mkProj('c5-explicit', { team: 'RELTEAM001', style: 'Automatic' });
  try {
    const EXPLICIT = '<?xml version="1.0"?><plist version="1.0"><dict><key>method</key><string>enterprise</string></dict></plist>\n';
    fs.writeFileSync(path.join(root, 'ExportOptions.plist'), EXPLICIT);
    const { apple, seen } = appleStubOf(tmp);
    const adapter = betaFlow.createBetaAdapter({ appleAdapter: apple, ascJwtProvider: () => null });
    const up = await adapter.pushBetaBuild({
      projectRoot: root, version: '1.0.0', build: '1', sku: 'com.example.app', scheme: 'App',
    });
    assert.equal(up.uploadId, 'up-stub-1');
    const b = seen.find((x) => x.kind === 'build');
    assert.equal(b.config.exportOptionsPlist, path.join(root, 'ExportOptions.plist'), '显式文件优先：路径透传');
    assert.equal(b.config.exportOptions, undefined, '不触发自动生成');
    assert.equal(fs.readFileSync(path.join(root, 'ExportOptions.plist'), 'utf8'), EXPLICIT, '内容原样（不改写）');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

t('C6 pushBetaBuild：无显式文件 → 自动生成注入 build（五键）；上传成功清理本次构建临时目录，项目根零新增', async () => {
  const { tmp, root } = mkProj('c6-auto', { team: 'RELTEAM001', style: 'Automatic' });
  const binDir = path.join(tmp, 'bin');
  try {
    const { apple, seen, outDir } = appleStubOf(tmp);
    const adapter = betaFlow.createBetaAdapter({ appleAdapter: apple, ascJwtProvider: () => null });
    const up = await withBin(binDir, 'xcodebuild', "#!/bin/sh\necho 'Xcode 16.0'\nexit 0\n", () => adapter.pushBetaBuild({
      projectRoot: root, version: '1.0.0', build: '1', sku: 'com.example.app', scheme: 'App',
    }));
    assert.equal(up.uploadId, 'up-stub-1');
    const b = seen.find((x) => x.kind === 'build');
    assert.equal(b.config.exportOptionsPlist, undefined, '无显式文件时不传 plist 路径');
    assert.deepEqual(b.config.exportOptions, {
      method: 'app-store-connect', signingStyle: 'automatic', teamID: 'RELTEAM001',
      uploadSymbols: true, destination: 'export',
    }, '自动生成内容注入 build（写入构建临时目录由 build 执行，见 C4）');
    assert.equal(fs.existsSync(outDir), false, '上传成功后清理本次构建临时目录');
    assert.deepEqual(fs.readdirSync(root).sort(), ['App.swift', 'App.xcodeproj'], '使用方项目根零新增（不产生 ExportOptions.plist）');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

t('C6b pushBetaBuild 上传失败：本次构建临时目录保留（供排查），错误如实抛出', async () => {
  const { tmp, root } = mkProj('c6b-fail', { team: 'RELTEAM001', style: 'Automatic' });
  const binDir = path.join(tmp, 'bin');
  try {
    const { apple, outDir } = appleStubOf(tmp, { uploadOk: false });
    const adapter = betaFlow.createBetaAdapter({ appleAdapter: apple, ascJwtProvider: () => null });
    await withBin(binDir, 'xcodebuild', "#!/bin/sh\necho 'Xcode 16.0'\nexit 0\n", () => assert.rejects(
      () => adapter.pushBetaBuild({
        projectRoot: root, version: '1.0.0', build: '1', sku: 'com.example.app', scheme: 'App',
      }),
      /上传失败/,
      '上传失败如实抛出',
    ));
    assert.equal(fs.existsSync(outDir), true, '失败构建目录保留供排查（下次构建开始时再按保留策略清理）');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

/* ---------- C7 构建临时目录卫生 ---------- */

t('C7 pruneBetaBuildDirs：失败目录保留最近一次供排查，更早清理；不动非 beta 构建目录', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-req-293001-prune-'));
  try {
    const mk = (name, ageMs) => {
      const p = path.join(tmp, name);
      fs.mkdirSync(p, { recursive: true });
      fs.writeFileSync(path.join(p, 'marker'), 'x');
      const at = new Date(Date.now() - ageMs);
      fs.utimesSync(p, at, at);
      return p;
    };
    const oldest = mk('atb-release-xc-beta-1000', 3 * 3600e3);
    const older = mk('atb-release-xc-beta-2000', 2 * 3600e3);
    const newest = mk('atb-release-xc-beta-3000', 1 * 3600e3);
    const pipeline = mk('atb-release-xc-9999', 30 * 60e3); // 发布流水线构建产物目录（更早）——不得清理
    const unrelated = mk('other-dir', 30 * 60e3);
    pruneBetaBuildDirs({ tmpDir: tmp });
    assert.equal(fs.existsSync(oldest), false, '更早的失败目录清理');
    assert.equal(fs.existsSync(older), false, '更早的失败目录清理');
    assert.equal(fs.existsSync(newest), true, '最近一次失败目录保留供排查');
    assert.equal(fs.existsSync(pipeline), true, '不动发布流水线构建产物目录（atb-release-xc-<ts>）');
    assert.equal(fs.existsSync(unrelated), true, '不动无关目录');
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
