// 语言路由（REQ-20261218-002 SPEC-01 / SPEC-02 / SPEC-03；REQ-20261218-011 SPEC-01 / SPEC-03）：
// 两件事的唯一事实源——① 项目主技术栈语言识别：其他模块按扩展名或清单文件名判断技术栈的口径
// 统一收敛到这里，不再各自判断；② 语言名到栈对象的静态路由：本文件静态导入 js / ts / swift
// 三个栈目录现存的全部契约文件，按语言 switch 固化分发（REQ-20261218-011 人工决策 2026-12-18
// 取消运行时动态加载，原加载器 load-stack-support.mjs 与登记表 registry.mjs 删除）。
// 对外方法的命名约定（REQ-20261221-005 SPEC-05）：栈对象上的对外方法用裸名（testOne、getName
// 这样，i_ 前缀只出现在契约文件的模块导出上，由本路由在装配处摘掉），同一能力在不同语言下同名，
// 调用方按能力名取用、不因语言换方法名；现有接口中带栈名前缀的旧名（如 swiftModeOf）
// 由后继条目统一。契约核对（version 为 1、必选方法齐全、与 arch/stack-public-api.json 清单一致）
// 由 lint 在开发期承担（atb-local/stack-api-manifest-consistency，经 npm run lint 检查），
// 不再设命令入口启动门禁（REQ-20261221-005 SPEC-03）。
// 语言名采用 js / ts / swift（node → js、typescript → ts），与栈目录语言目录同名；输出给 Agent
// 的技术栈标注文字（Node.js / TypeScript / Swift）由调用方（litenvi-policy.mjs）做语言名到标注名
// 的映射，路由本身不输出标注文字（002 SPEC-03，防止映射扩散）。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
// 静态导入各语言栈目录现存的全部契约文件（REQ-20261218-011 SPEC-01 / SPEC-02）：契约导出统一
// i_ 前缀（包内协作），在此摘掉前缀装配成裸名方法的栈对象。新增语言：栈目录加文件后，在这里
// 为该语言各加一行静态导入，并在 i_stackOf 的 switch 加一个 case，同时在 arch/stack-public-api.json
// 清单里登记（一致性由 lint 在开发期核对，REQ-20261221-005）。
// lintest-info（REQ-20261218-005 命令模板 + REQ-20261218-006 覆盖率能力）：覆盖率方法为可选
// 方法（extractCoverageTable / coverageRun，清单标 false 非必选）；Swift 另带使用方协作
// 方法（swiftModeOf / swiftRangeArgsOf / swiftLabel / parseSwiftFailures / swiftCaseExecuted），
// 经栈对象供 case-coverage 与 cron-tasks 取用（SPEC-04 壳与栈分离）。
import { i_version, i_lint, i_testOne, i_testFile, i_testAll, i_lintestAll, i_lintestAllWithCoverage, i_parseResults, i_extractCoverageTable, i_coverageRun, i_jsTestRunnerOf } from './js/lintest-info.mjs';
import { i_version as tsVersion, i_lint as tsLint, i_testOne as tsTestOne, i_testFile as tsTestFile, i_testAll as tsTestAll, i_lintestAll as tsLintestAll, i_lintestAllWithCoverage as tsLintestAllWithCoverage, i_parseResults as tsParseResults, i_extractCoverageTable as tsExtractCoverageTable, i_coverageRun as tsCoverageRun } from './ts/lintest-info.mjs';
import { i_version as swiftVersion, i_testOne as swiftTestOne, i_testFile as swiftTestFile, i_testAll as swiftTestAll, i_lintestAll as swiftLintestAll, i_lintestAllWithCoverage as swiftLintestAllWithCoverage, i_parseResults as swiftParseResults, i_lint as swiftLint, i_coverageRun as swiftCoverageRun, i_swiftModeOf, i_swiftRangeArgsOf, i_swiftLabel, i_parseSwiftFailures, i_swiftCaseExecuted } from './swift/lintest-info.mjs';
// code-parser 栈文件（REQ-20261218-004：用例源码定位合同 locate / listMethods / extensions，
// ts 另有已确认用例清单 cases）按同一口径静态导入并在 i_stackOf 装配；必选信息以
// arch/stack-public-api.json 清单为准（标 true 的方法每种语言都要有），扩展名跨语言不得重复，
// 两项均由 lint 在开发期核对（REQ-20261221-005）。
import { i_version as jsParserVersion, i_locate as jsLocate, i_listMethods as jsListMethods, i_extensions as jsParserExtensions } from './js/code-parser.mjs';
import { i_version as tsParserVersion, i_locate as tsLocate, i_listMethods as tsListMethods, i_extensions as tsParserExtensions, i_cases as tsCases } from './ts/code-parser.mjs';
import { i_version as swiftParserVersion, i_locate as swiftLocate, i_listMethods as swiftListMethods, i_extensions as swiftParserExtensions } from './swift/code-parser.mjs';
// package-info（REQ-20261218-003）：包配置读取（名称、版本、依赖、lint 配置文件）——js / ts
// 同契约（ts 再导出 js 实现），swift 独立实现；i_hasManifest 为包内协作者导出（根清单存在性，
// deps-consistency 经路由栈对象的 hasManifest 取用），随同组装配。
import { i_version as jsPackageVersion, i_getName as jsGetName, i_getVersion as jsGetVersion, i_getDependencies as jsGetDependencies, i_setVersion as jsSetVersion, i_getLitenviDependency as jsGetLitenviDependency, i_getLintDependency as jsGetLintDependency, i_getLintConfigFile as jsGetLintConfigFile, i_hasManifest as jsHasManifest } from './js/package-info.mjs';
import { i_version as tsPackageVersion, i_getName as tsGetName, i_getVersion as tsGetVersion, i_getDependencies as tsGetDependencies, i_setVersion as tsSetVersion, i_getLitenviDependency as tsGetLitenviDependency, i_getLintDependency as tsGetLintDependency, i_getLintConfigFile as tsGetLintConfigFile, i_hasManifest as tsHasManifest } from './ts/package-info.mjs';
import { i_version as swiftPackageVersion, i_getName as swiftGetName, i_getVersion as swiftGetVersion, i_getDependencies as swiftGetDependencies, i_setVersion as swiftSetVersion, i_getLitenviDependency as swiftGetLitenviDependency, i_getLintDependency as swiftGetLintDependency, i_getLintConfigFile as swiftGetLintConfigFile } from './swift/package-info.mjs';
// release-info（REQ-20261218-007）：统一打包命令与上架目标——i_pack()（本地打包命令模板）与
// i_target()（上架目标名，只用于选择上传通道，是否上传仍按项目清单判定）。js / ts 同契约
//（ts 再导出 js 实现）；swift 目录本单不提供 release-info（纯 SwiftPM 项目由发布链路按
// SPEC-04 在流程开始前拦阻），对应 case 不装配该组。
import { i_version as jsReleaseVersion, i_pack, i_target } from './js/release-info.mjs';
import { i_version as tsReleaseVersion, i_pack as tsPack, i_target as tsTarget } from './ts/release-info.mjs';

// 私有：读取 package.json 中的 atb.language 显式声明（REQ-20261218-014）。
// 语言值大小写敏感，只接受小写 "js" / "ts"；未声明返回 declared=null, invalid=false；
// atb 不是普通对象或 atb.language 为非法值时返回 declared=null, invalid=true，由调用方回落自动检测。
function f_readManifestLanguage(projectRoot) {
  try {
    const packageFile = path.join(projectRoot, 'package.json');
    if (!fs.existsSync(packageFile)) return { declared: null, invalid: false };
    const manifest = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
      return { declared: null, invalid: false };
    }
    if (manifest.atb === undefined) return { declared: null, invalid: false };
    if (manifest.atb === null || typeof manifest.atb !== 'object' || Array.isArray(manifest.atb)) {
      return { declared: null, invalid: true };
    }
    if (manifest.atb.language === undefined) return { declared: null, invalid: false };
    if (manifest.atb.language === 'js' || manifest.atb.language === 'ts') {
      return { declared: manifest.atb.language, invalid: false };
    }
    return { declared: null, invalid: true };
  } catch {
    return { declared: null, invalid: false };
  }
}

// 内部：包内协作——读取 package.json 的 atb.language 显式声明状态（REQ-20261218-014），
// 供语言路由、设置页技术栈识别与领取提示共用同一读取口。
export function i_readManifestLanguage(projectRoot) {
  return f_readManifestLanguage(projectRoot);
}

// 内部：包内协作——package.json 的 atb.language 非法时返回给 atb refine next 的提示句（REQ-20261218-014 SPEC-04）。
export function i_manifestLanguageWarning(projectRoot) {
  const info = f_readManifestLanguage(projectRoot);
  if (!info.invalid) return '';
  return '⚠ package.json 的 atb.language 配置无效（允许值：js、ts），已回落自动检测。';
}

// 私有：项目 package.json 的 dependencies 或 devDependencies 是否声明 typescript 依赖。
// 清单读取或解析失败按「未声明」处理，不抛错（与 litenvi-policy.mjs 的宽松读口径一致，
// REQ-20261218-002 SPEC-02：清单损坏只影响 ts 是否命中，不影响 js 与整个识别）。
function f_manifestDeclaresTypeScript(projectRoot) {
  try {
    const packageFile = path.join(projectRoot, 'package.json');
    if (!fs.existsSync(packageFile)) return false;
    const manifest = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
    const deps = { ...manifest.dependencies, ...manifest.devDependencies };
    return Object.hasOwn(deps, 'typescript');
  } catch {
    return false; // 清单读取/解析失败：按未声明处理，不在识别层放大故障
  }
}

// 私有：主栈优先序（002 SPEC-02）：i_getLanguage 按 swift → ts → js 取第一个命中的语言。
const f_MAIN_LANGUAGE_ORDER = ['swift', 'ts', 'js'];

// 内部：包内路由——返回项目根命中的全部技术栈语言（002 SPEC-01 / SPEC-02，识别结果与现行
// litenvi-policy.mjs 一致，仅语言名不同；调用方为生产代码，测试经 CLI 输出观察识别结果）：
//   · 根目录有 package.json → 先看 atb.language 显式声明（js → 仅 js；ts → js + ts）；
//     无声明或非法声明时回落自动检测（命中 js，清单声明 typescript 依赖则同时命中 ts）；
//   · 根目录有 Package.swift 或 .xcodeproj / .xcworkspace → 命中 swift；
//   · 混合项目全部命中；未识别返回空数组。不抛错。
export function i_getLanguages(projectRoot) {
  const languages = [];
  if (fs.existsSync(path.join(projectRoot, 'package.json'))) {
    const { declared } = f_readManifestLanguage(projectRoot);
    if (declared === 'js') {
      languages.push('js');
    } else if (declared === 'ts') {
      languages.push('js', 'ts');
    } else {
      languages.push('js');
      if (f_manifestDeclaresTypeScript(projectRoot)) languages.push('ts');
    }
  }
  let swiftMarker = false;
  try {
    swiftMarker = fs.existsSync(path.join(projectRoot, 'Package.swift'))
      || fs.readdirSync(projectRoot).some(name => /\.(xcodeproj|xcworkspace)$/.test(name));
  } catch {
    swiftMarker = false; // 目录读取失败：Swift 标记按不存在处理，与宽松读口径一致
  }
  if (swiftMarker) languages.push('swift');
  return languages;
}

// 内部：包内路由（REQ-20261218-006 SPEC-02）——测试文件路径按扩展名归属技术栈语言（识别口径
// 收敛到路由，调用方不得在 stack-support 目录外按扩展名分流，002 SPEC-07）：
//   · .ts（含 .tsx / .mts / .cts）→ ts；
//   · .swift → swift；
//   · 其余（.js / .mjs / .cjs 等）→ js——与 case-source 的解析分派一致（code-ref-js 引用块
//     指向 .ts 文件同样按 TS 栈运行）。
export function i_languageOfFilePath(relPath) {
  const ext = path.extname(String(relPath ?? '')).toLowerCase();
  if (ext === '.ts' || ext === '.tsx' || ext === '.mts' || ext === '.cts') return 'ts';
  if (ext === '.swift') return 'swift';
  return 'js';
}

// 内部：包内路由——返回当前项目的主技术栈语言名（002 SPEC-01）：按 swift → ts → js 取第一个
// 命中的；未识别返回空字符串（调用方据此走「未识别到支持的技术栈」提示与 V1 模式，002 SPEC-08）。
export function i_getLanguage(projectRoot) {
  const languages = i_getLanguages(projectRoot);
  return f_MAIN_LANGUAGE_ORDER.find(language => languages.includes(language)) ?? '';
}

// 内部：包内路由（REQ-20261218-011 SPEC-01）——按语言名 switch 固化分发，返回该语言的栈对象：
// 按栈文件类型分组，每组含 version 与该文件的模板方法及使用方经栈对象取用的协作方法，方法名
// 保持裸名（testOne、getName 等），只有契约文件的模块导出名带 i_ 前缀；未登记语言返回 null，
// 调用方按未识别处理，不抛错。
// 生产调用方：package-info 的读取方迁移（REQ-20261218-003：litenvi-policy 与 deps-consistency
// 经本路由取栈对象）与后续使用方接入条目（REQ-20261218-006 / 007 / 008）；一致性核对由 lint
// 经本文件的装配字面量静态进行，不在运行时逐语言核对。REQ-20261218-006 起覆盖率能力（可选方法
// extractCoverageTable / coverageRun / lint，清单标 false 非必选）与 Swift 使用方协作方法
//（swiftModeOf / swiftRangeArgsOf / swiftLabel / parseSwiftFailures / swiftCaseExecuted）随栈
// 对象装配，case-coverage 与 cron-tasks 经此取用、不再直接 import 契约文件（SPEC-04 壳与栈分离）。
// 新增语言只需新增栈目录文件，并按文件头说明增加一行静态导入与一个 case；不得出现运行时目录
// 扫描、动态 require / import() 或语言登记表。
export function i_stackOf(language) {
  switch (language) {
    case 'js':
      return {
        'lintest-info': {
          version: i_version,
          lint: i_lint,
          testOne: i_testOne,
          testFile: i_testFile,
          testAll: i_testAll,
          lintestAll: i_lintestAll,
          lintestAllWithCoverage: i_lintestAllWithCoverage,
          parseResults: i_parseResults,
          extractCoverageTable: i_extractCoverageTable,
          coverageRun: i_coverageRun,
          // BUG-20261218-011：JS 用例运行器推导（唯一事实源，随栈对象供定时重跑等按路由取用）
          testRunner: i_jsTestRunnerOf,
        },
        'code-parser': {
          version: jsParserVersion,
          locate: jsLocate,
          listMethods: jsListMethods,
          extensions: jsParserExtensions,
        },
        'package-info': {
          version: jsPackageVersion,
          getName: jsGetName,
          getVersion: jsGetVersion,
          getDependencies: jsGetDependencies,
          setVersion: jsSetVersion,
          getLitenviDependency: jsGetLitenviDependency,
          getLintDependency: jsGetLintDependency,
          getLintConfigFile: jsGetLintConfigFile,
          hasManifest: jsHasManifest,
        },
        'release-info': {
          version: jsReleaseVersion,
          pack: i_pack,
          target: i_target,
        },
      };
    case 'ts':
      return {
        'lintest-info': {
          version: tsVersion,
          lint: tsLint,
          testOne: tsTestOne,
          testFile: tsTestFile,
          testAll: tsTestAll,
          lintestAll: tsLintestAll,
          lintestAllWithCoverage: tsLintestAllWithCoverage,
          parseResults: tsParseResults,
          extractCoverageTable: tsExtractCoverageTable,
          coverageRun: tsCoverageRun,
        },
        'code-parser': {
          version: tsParserVersion,
          locate: tsLocate,
          listMethods: tsListMethods,
          extensions: tsParserExtensions,
          cases: tsCases,
        },
        'package-info': {
          version: tsPackageVersion,
          getName: tsGetName,
          getVersion: tsGetVersion,
          getDependencies: tsGetDependencies,
          setVersion: tsSetVersion,
          getLitenviDependency: tsGetLitenviDependency,
          getLintDependency: tsGetLintDependency,
          getLintConfigFile: tsGetLintConfigFile,
          hasManifest: tsHasManifest,
        },
        'release-info': {
          version: tsReleaseVersion,
          pack: tsPack,
          target: tsTarget,
        },
      };
    case 'swift':
      return {
        'lintest-info': {
          version: swiftVersion,
          testOne: swiftTestOne,
          testFile: swiftTestFile,
          testAll: swiftTestAll,
          lintestAll: swiftLintestAll,
          lintestAllWithCoverage: swiftLintestAllWithCoverage,
          parseResults: swiftParseResults,
          lint: swiftLint,
          coverageRun: swiftCoverageRun,
          swiftModeOf: i_swiftModeOf,
          swiftRangeArgsOf: i_swiftRangeArgsOf,
          swiftLabel: i_swiftLabel,
          parseSwiftFailures: i_parseSwiftFailures,
          swiftCaseExecuted: i_swiftCaseExecuted,
        },
        'code-parser': {
          version: swiftParserVersion,
          locate: swiftLocate,
          listMethods: swiftListMethods,
          extensions: swiftParserExtensions,
        },
        'package-info': {
          version: swiftPackageVersion,
          getName: swiftGetName,
          getVersion: swiftGetVersion,
          getDependencies: swiftGetDependencies,
          setVersion: swiftSetVersion,
          getLitenviDependency: swiftGetLitenviDependency,
          getLintDependency: swiftGetLintDependency,
          getLintConfigFile: swiftGetLintConfigFile,
        },
      };
    default:
      return null;
  }
}

// 私有：静态路由的语言清单（REQ-20261218-004 SPEC-02）——与上方 i_stackOf 的 case 一一对应，
// 新增语言时随 case 一起追加（本单起清单登记改在 arch/stack-public-api.json，REQ-20261221-005）。
const f_ROUTE_LANGUAGES = ['js', 'ts', 'swift'];

// 内部：包内协作——静态路由的语言名清单副本（如 ['js', 'ts', 'swift']）：六处 code-ref 围栏
// 正则与前端白名单（服务端经 /api/testing/case-languages 注入）向这里取语言清单，不再各写一份
//（SPEC-02）。返回副本，调用方改动不影响路由表。
export function i_stackLanguages() {
  return [...f_ROUTE_LANGUAGES];
}

// 内部：包内协作——围栏语言交替段（正则源码片段，如 'js|ts|swift'）：code-ref 围栏正则统一
// 由本清单拼接（SPEC-02）。
export function i_stackLanguagePattern() {
  return f_ROUTE_LANGUAGES.join('|');
}
