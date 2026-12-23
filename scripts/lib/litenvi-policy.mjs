// 项目级 litenvi 提示词策略：模式与技术栈判定只有一处，提示词只给判定结果、技术栈与技能文件路径
//（REQ-20261211-010 SPEC-04/16——策略文字移入技能的 v1/v2 与 tech/ 文件，提示词与技能不重复）。
// 生效模式 = 人工指定值（任务设置 litenvi 分区，REQ-20261214-004）优先，未人工指定回落项目清单
// 实际声明推导（REQ-20261031-001 起清单是缺省事实源）：Node 看 package.json、Swift 看 Package.swift，
// Xcode 工程看 project.pbxproj 的 litenvi-swift 包引用（BUG-20261222-010，三路并列互不屏蔽）；
// 依赖解析、安装与测试由后续 AI 任务在目标项目中执行。
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import { i_BOARD_REL_DIR } from './core-base.mjs';
import { i_loadTaskSettings } from './task-settings.mjs';
import { i_lintRuleInstructions } from './eslint-policy.mjs';
import { i_getLanguage, i_getLanguages, i_stackOf } from './stack-support/lang-router.mjs';
// REQ-20261222-003 SPEC-01：生效判定的 Swift 清单来源经 Swift 栈目录唯一事实源取用（与其余
// 六类场景调用方同一直接导入形态，不经栈对象中转）。
import { i_swiftModeOf } from './stack-support/swift/lintest-info.mjs';

// 私有：语言路由语言名到现行技术栈标注名的映射（REQ-20261218-002 SPEC-03）：识别统一收敛到
// lang-router 后，本模块只做语言名（js / ts / swift）回标注名（node / typescript / swift）的
// 一步映射，输出给 Agent 的技术栈标注文字不变（映射只在此一处，防止扩散）。
const f_LANGUAGE_TO_STACK = { js: 'node', ts: 'typescript', swift: 'swift' };

// 私有：从项目根识别支持的技术栈（改走语言路由 i_getLanguages，REQ-20261218-002 SPEC-03；
// REQ-20261218-011 起识别导出为 i_ 前缀，引用同步调整），混合项目保留全部栈，输出顺序与
// 识别顺序一致（node → typescript → swift 对应 js → ts → swift）。
function f_detectStacks(projectRoot) {
  return i_getLanguages(projectRoot).map(language => f_LANGUAGE_TO_STACK[language]);
}

// 私有：按语言名经 lang-router 静态路由取 package-info 栈对象（REQ-20261218-003「导出与调用
// 方式」口径：调用方经路由取得的栈对象使用栈能力，方法名保持裸名，不直接导入契约文件取用
// i_ 导出）；未登记语言返回 null，本模块只用 js / swift 两个已登记语言。
function f_packageInfoOf(language) {
  return i_stackOf(language)['package-info'];
}

// 私有：pbxproj 单趟扫描（BUG-20261222-010，口径与 swift 栈清单扫描同量级——不 import 其他
// 文件的文件私有函数）——注释（/* */ 支持嵌套、// 行注释）置换为空格，字符串字面量原样保留
//（relativePath / repositoryURL 的值就在引号里；先识别字符串再判注释，repositoryURL 的
// https:// 不会被行注释规则吃掉）。换行一律保留。
function f_stripPbxprojComments(text) {
  const out = text.split('');
  const n = text.length;
  let i = 0;
  let blockDepth = 0;
  while (i < n) {
    if (blockDepth > 0) {
      if (text[i] === '/' && text[i + 1] === '*') { blockDepth++; i += 2; continue; }
      if (text[i] === '*' && text[i + 1] === '/') { i += 2; blockDepth--; continue; }
      if (text[i] !== '\n') out[i] = ' ';
      i++;
      continue;
    }
    if (text[i] === '/' && text[i + 1] === '/') {
      while (i < n && text[i] !== '\n') { out[i] = ' '; i++; }
      continue;
    }
    if (text[i] === '/' && text[i + 1] === '*') { blockDepth = 1; i += 2; continue; }
    if (text[i] === '"') {
      i++;
      while (i < n) {
        if (text[i] === '\\') { i += 2; continue; }
        i++;
        if (text[i - 1] === '"') break;
      }
      continue;
    }
    i++;
  }
  return out.join('');
}

// 私有：在剥注释文本里定位 isa 为指定类型的对象块（XCLocalSwiftPackageReference /
// XCRemoteSwiftPackageReference），返回各块文本（整块含 relativePath / repositoryURL 与
// requirement 等嵌套块）。块开口取 isa 之前最近的未配对「{」（向回配对，兼容 isa 不是块首键的
// 写法），块终点自开口向后花括号配对（引号字符串里的花括号不参与配对）；截断损坏（配不上）
// 的块跳过。
function f_swiftPackageRefBlocks(stripped, isaName) {
  const blocks = [];
  const isaRe = new RegExp(`\\bisa\\s*=\\s*${isaName}\\b`, 'g');
  let match;
  while ((match = isaRe.exec(stripped)) !== null) {
    let open = -1;
    let pending = 0;
    for (let i = match.index; i >= 0; i--) {
      if (stripped[i] === '}') pending++;
      else if (stripped[i] === '{') {
        if (pending === 0) { open = i; break; }
        pending--;
      }
    }
    if (open < 0) continue;
    let depth = 0;
    let end = -1;
    for (let i = open; i < stripped.length; i++) {
      if (stripped[i] === '"') {
        i++;
        while (i < stripped.length && stripped[i] !== '"') { if (stripped[i] === '\\') i++; i++; }
        continue;
      }
      if (stripped[i] === '{') depth++;
      else if (stripped[i] === '}') { depth--; if (depth === 0) { end = i; break; } }
    }
    if (end < 0) continue;
    blocks.push(stripped.slice(open, end + 1));
  }
  return blocks;
}

// 私有：读块内 `label = 值;` 声明的值——带引号（按 \ 转义解出）与不带引号（分号前原文去首尾
// 空白）两种真实写法都识别，没有返回 null。
function f_pbxprojValue(block, label) {
  const m = block.match(new RegExp(`\\b${label}\\s*=\\s*(?:"((?:[^"\\\\]|\\\\.)*)"|([^\\n;]*));`));
  if (!m) return null;
  return m[1] !== undefined ? m[1] : m[2].trim();
}

// 私有：包引用值（本地 relativePath 或远程 repositoryURL）的末段名——忽略结尾斜杠、去 .git
// 后缀，与 swift 栈依赖名提取口径一致（stack-support/swift/package-info.mjs 的
// f_nameFromUrl / f_nameFromPath）；../litenvi-swift-kit 等相近名不算。
function f_referenceLastName(value) {
  const trimmed = String(value).replace(/\/+$/, '');
  return trimmed.slice(trimmed.lastIndexOf('/') + 1).replace(/\.git$/, '');
}

// 私有：项目根目录下各 .xcodeproj 的 project.pbxproj 实际声明 litenvi-swift 包引用时返回 true
//（BUG-20261222-010：Xcode 工程的包依赖声明此前不在任何读取路径上）。枚举项目根目录下的
// .xcodeproj（readdirSync 失败按无工程处理，不抛错），逐个读 project.pbxproj（缺失或不可读按
// 未声明处理，宽松读与清单口径一致）；剥注释后扫 XCLocalSwiftPackageReference 块的
// relativePath 与 XCRemoteSwiftPackageReference 块的 repositoryURL（值带引号与不带引号都
// 识别），末段名精确等于 litenvi-swift 才算声明——注释文本不参与判定，XCSwiftPackageProduct
// Dependency 的产品名不参与（声明以包引用本体为准）。判定只读 pbxproj，不写任何文件。
function f_xcodeprojDeclaresLitenvi(projectRoot) {
  let entries;
  try {
    entries = fs.readdirSync(projectRoot, { withFileTypes: true });
  } catch {
    return false;
  }
  for (const entry of entries) {
    if (!entry.isDirectory() || !entry.name.endsWith('.xcodeproj')) continue;
    let text;
    try {
      text = fs.readFileSync(path.join(projectRoot, entry.name, 'project.pbxproj'), 'utf8');
    } catch {
      continue;
    }
    const stripped = f_stripPbxprojComments(text);
    for (const block of f_swiftPackageRefBlocks(stripped, 'XCLocalSwiftPackageReference')) {
      const value = f_pbxprojValue(block, 'relativePath');
      if (value !== null && f_referenceLastName(value) === 'litenvi-swift') return true;
    }
    for (const block of f_swiftPackageRefBlocks(stripped, 'XCRemoteSwiftPackageReference')) {
      const value = f_pbxprojValue(block, 'repositoryURL');
      if (value !== null && f_referenceLastName(value) === 'litenvi-swift') return true;
    }
  }
  return false;
}

// 私有：项目声明 litenvi 依赖，或清单名称表明项目就是对应的 litenvi 库时，启用 v2。
// 根清单读取经 stack-support 的 package-info（REQ-20261218-003 起统一入口，经 lang-router
// 静态路由取得栈对象）：Node 看根 package.json 的包名与 dependencies / devDependencies 两组
// 声明，Swift 看 Package.swift 的包名与 .package 声明（依赖名取声明实参范围内的名字，注释里
// 的同名文本不参与）。清单缺失或损坏一律按未引入处理（package-info 按未声明返回空，不抛错，
// 沿策略层的宽松读口径）。
// REQ-20261222-003 SPEC-01：Swift 项目声明 atb-swift-lint 依赖或 .plugin 声明 atb-lintest
// （已接入 atb-lintest，经 Swift 栈 swiftModeOf 判定）同样按「litenvi 生效」处理——测试命令
// 插件的接入状态即可承载 litenvi 的 v2 核验合同，litenvi-swift 测试库依赖不再是唯一门槛。
// REQ-20261214-004 起本判定只服务「生效模式」解析（i_effectiveLitenviEnabled）与代办方向判定，
// 不再单独导出（此前各调用点统一改走生效模式判定）。
function f_declaredInPackageManifests(projectRoot) {
  const jsInfo = f_packageInfoOf('js');
  const jsName = jsInfo.getName(projectRoot);
  const jsDeps = jsInfo.getDependencies(projectRoot);
  // 现状口径（迁移前后断言不变，REQ-20261218-002 SC-02-04 锁定）：package.json 存在而读不出
  // 可用内容（损坏、不可读）时，整个清单推导按未引入处理，不再看 Swift 声明——损坏的 Node
  // 清单短路判定。package-info 对损坏按未声明返回空，「存在但包名与依赖皆空」即该口径经栈
  // 能力的可观察形态（合法清单至少有包名或依赖其一；npm 包要求 name，无名且无依赖的清单属
  // 退化形态，与损坏同样按未引入处理）。
  if (jsInfo.hasManifest(projectRoot) && jsName === '' && jsDeps.length === 0) return false;
  const nodeDeps = jsDeps
    .filter((dep) => dep.group === 'dependencies' || dep.group === 'devDependencies')
    .map((dep) => dep.name);
  if (jsName === 'litenvi-node') return true;
  if (nodeDeps.includes('litenvi-node') || nodeDeps.includes('litenvi-swift')) return true;
  const swiftInfo = f_packageInfoOf('swift');
  if (swiftInfo.getName(projectRoot) === 'litenvi-swift') return true;
  if (swiftInfo.getDependencies(projectRoot).some((dep) => dep.name === 'litenvi-swift')) return true;
  // REQ-20261222-003 SPEC-01：声明 atb-swift-lint 依赖或 .plugin 声明 atb-lintest 的 Swift 项目
  // 同样按「litenvi 生效」处理（经 Swift 栈的执行模式判定取用，判定来源单一事实源）——红灯核验
  // 合同照常执行，不再因缺 litenvi-swift 声明整体跳过；非 SwiftPM 清单（mode null）不命中。
  return i_swiftModeOf(projectRoot).mode === 'v2';
}

// 私有：清单推导总入口（BUG-20261222-010 起三路并列，任一处命中即 v2、互不屏蔽）——
// package.json / Package.swift 的清单声明之外，并列读取项目根目录下各 .xcodeproj 的
// project.pbxproj 实际声明的 litenvi-swift 包引用（本地 relativePath / 远程 repositoryURL）。
// 真实案例 cam-media-man：根 Package.swift 是工具清单（未声明 litenvi-swift），Xcode 工程经
// XCLocalSwiftPackageReference 声明 ../litenvi-swift，iOS 测试真实消费其产品——只读前两路
// 时该形态被误判 v1。
function f_litenviEnabledFromManifest(projectRoot) {
  return f_declaredInPackageManifests(projectRoot) || f_xcodeprojDeclaresLitenvi(projectRoot);
}

// ---------- 生效模式与代办判定（REQ-20261214-004 设置模块提供 ATB V1/V2 模式开关） ----------

// 私有：读任务设置里的人工指定值（true=V2 / false=V1 / null=未人工指定）。任务设置缺失或
// 损坏时 i_loadTaskSettings 按默认值处理（enabled=null），不在此放大故障。
function f_taskLitenviEnabled(projectRoot) {
  return i_loadTaskSettings(path.join(projectRoot, i_BOARD_REL_DIR)).litenvi.enabled;
}

// 内部：当前生效的 litenvi 模式开关——人工指定值（任务设置 litenvi 分区 enabled）优先，
// 未人工指定（null / 未传）回落清单推导。提示词装配、领取工作区与回执门槛统一走本判定，
// 人工指定后无需等待清单变化，下一次创建的分析 / 开发任务即按新生效模式装配。
// manualEnabled 显式传值时以传入值为准（保存响应等已知人工值、不想再读设置的场合）。
export function i_effectiveLitenviEnabled(projectRoot, manualEnabled) {
  const manual = manualEnabled === undefined ? f_taskLitenviEnabled(projectRoot) : manualEnabled;
  if (manual === true || manual === false) return manual;
  return f_litenviEnabledFromManifest(projectRoot);
}

// 内部：API 展示分区（GET / POST /api/tasks/settings 的 settings.litenvi）——enabled 是人工指定
// 值（null=跟随依赖），mode 是当前生效模式（v1/v2），source 标注生效值来源（manifest=按项目
// 依赖推导 / manual=人工指定）。存储分区只持久化 enabled；mode / source 由清单现算、不落盘。
export function i_litenviPartitionView(projectRoot, manualEnabled) {
  const manual = manualEnabled === true || manualEnabled === false ? manualEnabled : null;
  const mode = i_effectiveLitenviEnabled(projectRoot, manual) ? 'v2' : 'v1';
  return { enabled: manual, mode, source: manual === null ? 'manifest' : 'manual' };
}

// 内部：方向判定与代办需求草稿（保存人工指定值后调用；打开设置页 / 读取设置不调用）——
// 以「保存后的生效模式」对照「清单实际」：生效 V2 而清单未声明 = 需引入代办（add）；生效 V1
// 而清单仍声明 = 需移除代办（remove）；一致 = 无代办（null，零创建）。草稿按检测到的技术栈
// 写明涉及的依赖：Node 栈为 litenvi-node 与 atb-eslint-plugin（npm 最新正式版本）、Swift 栈为
// litenvi-swift 与 atb-swift-lint（SwiftPM 引入），混合栈两者都写明。
export function i_litenviRequirementResult(projectRoot, manualEnabled) {
  const effective = i_effectiveLitenviEnabled(projectRoot, manualEnabled);
  const declared = f_litenviEnabledFromManifest(projectRoot);
  if (effective === declared) return null;
  const stacks = f_detectStacks(projectRoot);
  const nodeLine = stacks.includes('node')
    ? (effective
      ? 'Node.js 栈：在 package.json 中按 npm 最新正式版本引入 litenvi-node（litenvi Node 测试门面）与 atb-eslint-plugin（ATB lint 规则库）。'
      : 'Node.js 栈：从 package.json 移除 litenvi-node 与 atb-eslint-plugin。')
    : '';
  const swiftLine = stacks.includes('swift')
    ? (effective
      ? 'Swift 栈：在 Package.swift 中以 SwiftPM 引入 litenvi-swift（litenvi Swift 测试门面）与 atb-swift-lint（ATB Swift lint 规则库）。'
      : 'Swift 栈：从 Package.swift 移除 litenvi-swift 与 atb-swift-lint 的 SwiftPM 声明。')
    : '';
  const stackLines = [nodeLine, swiftLine].filter(Boolean).join('')
    || (effective
      ? '未识别到 Node.js 或 Swift 技术栈：请按 ATB 技能文件指引补齐对应依赖，不在看板内自行安装。'
      : '未识别到 Node.js 或 Swift 技术栈：请按 ATB 技能文件指引核对依赖清单。');
  const title = effective ? '引入 litenvi 测试基建' : '移除 litenvi 测试基建';
  const description = effective
    ? `项目已在看板把 ATB 工作模式人工指定为 V2（litenvi 测试驱动），但项目清单还没有声明对应的依赖，AI 分析与 AI 开发暂无法按 V2 运行。请按技术栈补齐依赖：${stackLines}装好后本项目即按 V2 模式工作。`
    : `项目已在看板把 ATB 工作模式人工指定为 V1（仅文档完善），项目清单里仍声明着 litenvi 相关依赖。请按技术栈移除依赖：${stackLines}移除后本项目按 V1 模式工作。`;
  return { needsRequirement: effective ? 'add' : 'remove', requirementDraft: { title, description } };
}

// 私有：技能文件的项目根相对运行时路径（agent-team-board/runtime/skills/<skill>/<rel>，rel 缺省为
// 入口 SKILL.md）。技能运行时唯一位置在项目看板目录内，由各命令入口先刷新再执行；提示词同时给出
// 「项目：<项目根>」，读者按项目根拼出完整路径。不再按插件安装目录拼绝对路径（随宿主安装方式漂移）。
function f_skillFile(skill, rel = 'SKILL.md') {
  return `${i_BOARD_REL_DIR}/runtime/skills/${skill}/${rel}`;
}

// 内部：包内协作——主调度、领取结果与单项执行者共用的阶段要求：判定结果 + 技术栈 + 应读技能
// 文件路径，另附上报/登记的机器核验合同与 lint 规则指引（后者独立于 litenvi 引入状态，
// 按栈通用化见 REQ-20261218-008：文字由 eslint-policy 按主栈与项目实际 lint 配置装配）。
// phase：refine = AI 分析，develop = AI 开发（其余阶段按开发侧处理）。
// 判定按「生效模式」（REQ-20261214-004）：人工指定值优先，未人工指定回落清单推导。
export function i_litenviInstructions(projectRoot, phase) {
  const refine = phase === 'refine';
  const skill = refine ? 'atb-refine' : 'atb-dev';
  const entryPath = f_skillFile(skill);
  const manual = !projectRoot ? null : f_taskLitenviEnabled(projectRoot);
  const manualOn = manual === true || manual === false;
  if (!projectRoot || !i_effectiveLitenviEnabled(projectRoot)) {
    // 未启用（v1）：给入口与 v1 路径，不要求任何 litenvi 依赖，不给 v2 / tech 路径。
    const v1Path = f_skillFile(skill, 'v1.md');
    return [
      `litenvi 引入判定：${manualOn ? '人工指定关闭 litenvi' : '项目清单未声明 litenvi 依赖'}（v1 模式）。`,
      `执行前阅读 ${skill} 技能：入口 ${entryPath}；未引入 litenvi 的做法见 ${v1Path}（分析方法 / 开发方法在其 core.md，技术栈文件不适用于本模式）。本模式不引入任何 litenvi 依赖，也不读取 v2 文件。`,
      ...i_lintRuleInstructions(projectRoot),
    ];
  }
  // 已启用（v2）：给入口、v2 与对应技术栈文件路径。
  const stacks = f_detectStacks(projectRoot);
  const v2Path = f_skillFile(skill, 'v2.md');
  const techPaths = [];
  if (stacks.includes('node')) techPaths.push(f_skillFile(skill, 'tech/node.md'));
  if (stacks.includes('swift')) techPaths.push(f_skillFile(skill, 'tech/swift.md'));
  // 技术栈标注（REQ-20261216-008）：TypeScript 参与标注、与 Node.js / Swift 并列互不覆盖；
  const stackLabels = { node: 'Node.js', typescript: 'TypeScript', swift: 'Swift' };
  const lines = [
    `litenvi 引入判定：${manualOn ? '人工指定启用 litenvi' : '项目清单符合启用条件'}（v2 模式${stacks.length ? `；技术栈：${stacks.map(s => stackLabels[s]).join(' + ')}` : ''}）。`,
    `执行前必须阅读并应用 ${skill} 技能：入口 ${entryPath}，已引入 litenvi 的做法见 ${v2Path}${techPaths.length ? `；技术栈文件 ${techPaths.join(' 与 ')}` : ''}。主调度须把这些路径传给每个执行者；宿主未索引技能时直接读取上述文件，不能因未出现在技能列表中而跳过。`,
  ];
  // TypeScript 生成约定（REQ-20261216-008 SPEC-02）：识别为 TS 的项目（含混合栈）写明生成文件
  // 扩展名口径；测试形态与目录布局沿用 tech/node.md 既有口径，不因扩展名改变。
  if (stacks.includes('typescript')) {
    lines.push('TypeScript 生成约定：AI 生成的源文件按 TypeScript 编写（.ts 扩展名），测试用例文件用 .test.ts 命名；测试形态与目录布局沿用 tech/node.md 既有口径，不因扩展名改变。');
  }
  // 未识别判定走主栈语言路由（002 SPEC-08）：i_getLanguage 返回空 = 未识别到支持的技术栈，
  // 与 f_detectStacks 空数组同口径（识别规则与提示文字不变，REQ-20261218-011 引用同步调整）。
  if (!i_getLanguage(projectRoot)) lines.push('未识别到支持的 Node.js 或 Swift 技术栈：按技能文件完成分析与开发，不在本项目自行安装依赖；明确报告原因并请求确认，不编造库、安装结果或测试结果。');
  if (refine) lines.push(
    '分析上报核验合同（细则见技能文件）：分析只登记本单新行为的红灯用例，每例用 code-ref-js / code-ref-swift 引用块（path、method）登记，JS 用例回调具名，Swift 方法无需 Node 注册形态；护栏用例不登记；skills、commands、hooks 的内容属于可测行为，不能因纯文档而免测；领取时已有的引用块（与领取记录逐字一致）不再要求红灯，本轮新登记的照旧要求核验通过与有效断言红灯（JS 另要求 lint 通过）；确实无红灯用例用 --no-red-tests --reason 声明原因；其中发布检查类条目（仅限看板自动创建、创建方标记 release-check、标题形如「<版本号> 发布检查第 X 次」的检查记录单）按人工检查口径声明：reason 写明属发布检查类条目、以人工检查为验收方式并给具体原因，人工核对通过后移入计划；范围外条目照常登记红灯用例，不得套用。',
  );
  else lines.push(
    '开发上报核验合同（细则见技能文件）：目标为 lint 静态扫描与本单关联用例通过；开发阶段每新增一个用例，必须同步登记到条目 test-cases.md（code-ref-js / code-ref-swift 引用块，JS 回调具名）并更新用例统计；上报（atb report 与 run receipt）会检查登记并核对规格映射，未登记或对不上会被拦下并列出清单，补齐后重新上报；开发阶段新增或修改 README 规格的，同样要有同编号用例对应。不允许删改用例或调整 lint 规则换取通过，用例问题交回分析。',
  );
  return [...lines, ...i_lintRuleInstructions(projectRoot)];
}

// 内部：附加项目阶段规则；只有 litenvi 生效（V2）时改写测试流程，已冻结快照保持原样。
// 改写分支按「生效模式」判定（人工指定优先，REQ-20261214-004），与 i_litenviInstructions 同口径。
export function i_applyLitenviPrompt(prompt, projectRoot, phase, instructions = null) {
  const lines = instructions ?? i_litenviInstructions(projectRoot, phase);
  if (!lines.length) return prompt;
  if (prompt.includes('JS 项目规范（任务创建时快照）：')) return prompt;
  if (!i_effectiveLitenviEnabled(projectRoot)) return `${prompt}\n\n${lines.join('\n')}`;
  let next = prompt;
  if (phase === 'refine') {
    next = next.replaceAll('需求只补 README：', '需求补 README 与测试用例：')
      .replaceAll('描述 + 验收标准；', '背景、痛点、规格（正常流程在前、异常流程在后，含可验证验收条件）；')
      .replaceAll('design/test-cases 留待开发阶段；', '补充测试设计与可执行用例；')
      .replaceAll('只编辑条目目录下的 markdown', '可编辑条目文档、测试文件、测试环境装配和依赖清单/锁文件')
      .replaceAll('只编辑条目目录下 markdown', '可编辑条目文档、测试文件、测试环境装配和依赖清单/锁文件')
      .replaceAll('直接编辑条目目录下的 markdown 补全', '补全文档并编写测试');
  } else if (phase !== 'test') next = next.replaceAll('npm test 全量通过', 'lint 静态扫描和本单关联测试通过')
    .replaceAll('test-cases.md 补用例跑红 → 实现 → 跑绿 → 重构', '按 AI 分析确认的用例跑红 → 修改业务实现 → 跑绿 → 重构')
    .replaceAll('先补用例跑红 → 实现 → 跑绿 → 重构', '先运行 AI 分析确认的用例验证红灯 → 修改业务实现 → 跑绿 → 重构');
  return `${next}\n\n${lines.join('\n')}`;
}
