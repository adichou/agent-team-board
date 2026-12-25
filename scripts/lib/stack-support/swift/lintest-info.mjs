// REQ-20261218-005 Swift 栈 lintest-info：Swift 的 lint 与测试命令模板与 V1/V2 执行判定、
// 目标推导的唯一事实源（README SPEC-05 / SPEC-07）。原 scripts/lib/swift-cases.mjs 与
// scripts/lib/swift-mode.mjs 的推导逻辑（SPEC-08）搬进本栈目录：i_ 协作函数沿既有口径导出，
// 供单条运行、合回验证、确认复验、批次全量、定时测试与发布前验证共用。
// Swift 栈的 lintestAll 与覆盖率模板不含 lint 步骤（README SPEC-05）；lintest-info 另有独立的
// 静态检查方法 i_lint（REQ-20261218-006：V1 swift build / V2 插件一次完成，unavailable）与覆盖率
// 运行方法 i_coverageRun（本栈覆盖率能力声明），均为可选方法（arch/ 清单标 false 非必选，
// REQ-20261221-005）。
// 命令形态（README SPEC-07）：
//   · testOne：`swift test --filter <目标>.<方法>`（V2 插件入口 `swift package --disable-sandbox
//     atb-lintest --filter …`）；目标名推导顺序——Package.swift 声明的测试 target → 任务设置
//     settings.swiftTargets → settings.testDirs → 既有缺省约定（只对纯 SwiftPM 工程生效：根下有
//     Xcode 工程文件时缺省档不产出目录名，BUG-20261225-011），推导不出时过滤实参退化为省略
//     target 的「类型/方法」形态（类型链仍在，不拿登记路径的目录段编造 target 名，
//     BUG-20261225-011）；过滤实参按真实
//     测试 ID 字面量，不加 ^ $ 锚点、不转义正则元字符；方法声明在类型内时实参带包裹类型链
//     「目标.类型链/方法」（BUG-20261221-011：suite 内真实 ID 是「目标.类型/方法()」，顶层
//     用例保持「目标.方法」不变）。
//   · testAll：V1 `swift test`；清单声明 atb-lintest 插件时 V2 `swift package --disable-sandbox
//     atb-lintest`。
//   · lintestAllWithCoverage：V1 `swift test --enable-code-coverage`（不需要 atb-lintest）；
//     声明插件时才走 V2 `swift package --disable-sandbox atb-lintest --enable-code-coverage`。
//   · 输出按 `✔` / `✘` 行解析（i_parseResults）；退出码 0 但输出没有该用例执行记录（零匹配）
//     时解析不到记录，调用方判失败不按通过处理（README SPEC-04）。
// REQ-20261218-011：模块导出统一 i_ 前缀（包内协作）——由 lang-router 静态导入并装配成
// 裸名方法的栈对象，取消运行时动态加载（人工决策 2026-12-18）。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
// BUG-20261221-011：包裹类型链推导复用注释与字符串感知的结构掩码扫描公共层（声明定位与
// code-parser 同源，不引入第二套扫描）。
import { i_maskStructure, i_matchPair, i_scanDeclarations } from '../../code-scan.mjs';

// 内部导出：栈文件版本。
export const i_version = 1;

// ─── 私有：Package.swift 声明解析（原 swift-cases.mjs，BUG-20261215-015 / 017 口径不变）───

// 私有：在实参文本里取某个标签的字符串值（name: "X" / path: "Tests"）。只认「实参位置」的
// 标签——文本开头，或顶层逗号之后（嵌套括号内的逗号不算）；依赖数组里嵌套调用的 `name:`
// （如 .product(name: "Yams")）不在实参位置，取不到。扫描跳过字符串字面量；标签实参解析
// 不出返回 null，由调用方按「推导不出」既有口径退化，不猜名字。
function f_labeledArgValue(body, label) {
  const re = new RegExp(`^${label}:\\s*"((?:[^"\\\\]|\\\\.)*)"`);
  let depth = 0, argStart = true;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '"') { i++; while (i < body.length && body[i] !== '"') { if (body[i] === '\\') i++; i++; } argStart = false; continue; }
    if (ch === '(' || ch === '[' || ch === '{') { depth++; argStart = false; continue; }
    if (ch === ')' || ch === ']' || ch === '}') { depth--; argStart = false; continue; }
    if (ch === ',' && depth === 0) { argStart = true; continue; }
    if (depth === 0 && argStart && !/\s/.test(ch)) {
      const hit = re.exec(body.slice(i));
      if (hit) return hit[1];
      argStart = false;
    }
  }
  return null;
}

// 内部导出（包内协作，BUG-20261217-019）：读 Package.swift 里声明的测试 target 清单
//（[{ name, path }]）。逐个 `.testTarget(` 取括号平衡的实参文本（扫描时跳过字符串字面量），
// 再在实参位置提取 name / path 字符串值；未写 path 时按 SwiftPM 缺省约定取 Tests/<name>。
// 文件不存在或内容不可读时返回空数组。测试目录的统一解析（commit-store i_resolveTestDirs）
// 以此为 SwiftPM 声明来源。
export function i_manifestTestTargets(root) {
  if (!root) return [];
  let text;
  try { text = fs.readFileSync(path.join(root, 'Package.swift'), 'utf8'); } catch { return []; }
  const targets = [];
  for (let at = text.indexOf('.testTarget'); at >= 0; at = text.indexOf('.testTarget', at + 11)) {
    const open = text.indexOf('(', at);
    if (open < 0) continue;
    let depth = 0, end = -1;
    for (let i = open; i < text.length; i++) {
      const ch = text[i];
      if (ch === '"') { i++; while (i < text.length && text[i] !== '"') { if (text[i] === '\\') i++; i++; } continue; }
      if (ch === '(') depth++;
      else if (ch === ')' && --depth === 0) { end = i; break; }
    }
    if (end < 0) continue;
    const body = text.slice(open + 1, end);
    const name = f_labeledArgValue(body, 'name');
    if (!name) continue;
    const declaredPath = f_labeledArgValue(body, 'path');
    const targetPath = String(declaredPath ?? `Tests/${name}`).replace(/\\/g, '/').replace(/\/+$/, '');
    targets.push({ name, path: targetPath });
  }
  return targets;
}

// ─── 私有：V1/V2 模式判定（原 swift-mode.mjs，REQ-20261216-012 口径不变）───

// 私有：单趟扫描（注释与字符串同时判别，两份等长输出按下标对齐）：
//   · noComments：注释置换为空格、字符串原样保留——供声明体提取时读回名字；
//   · masked：注释与字符串内容（含引号）都置换为空格——供括号配对与声明定位。
// 支持 \ 转义与 """ 三引号字符串；换行一律保留。
function f_scanSwift(text) {
  const keep = text.split('');
  const masked = text.split('');
  const n = text.length;
  let i = 0;
  const blankTo = (arr, from, to) => { for (let k = from; k < to; k++) if (text[k] !== '\n') arr[k] = ' '; };
  while (i < n) {
    if (text[i] === '/' && text[i + 1] === '/') {
      const start = i;
      while (i < n && text[i] !== '\n') i++;
      blankTo(keep, start, i);
      blankTo(masked, start, i);
      continue;
    }
    if (text[i] === '/' && text[i + 1] === '*') {
      const start = i;
      let depth = 0;
      while (i < n) {
        if (text[i] === '/' && text[i + 1] === '*') { depth++; i += 2; continue; }
        if (text[i] === '*' && text[i + 1] === '/') { i += 2; depth--; if (depth <= 0) break; continue; }
        i++;
      }
      blankTo(keep, start, Math.min(i, n));
      blankTo(masked, start, Math.min(i, n));
      continue;
    }
    if (text[i] === '"') {
      const triple = text.startsWith('"""', i);
      const quote = triple ? '"""' : '"';
      const start = i;
      i += quote.length;
      while (i < n) {
        if (text[i] === '\\') { if (i + 1 < n && text[i + 1] !== '\n') masked[i + 1] = ' '; i += 2; continue; }
        if (text.startsWith(quote, i)) { i += quote.length; break; }
        i++;
      }
      blankTo(masked, start, Math.min(i, n));
      continue;
    }
    i++;
  }
  return { noComments: keep.join(''), masked: masked.join('') };
}

// 私有：掩码文本的括号配对检查。
function f_bracketsBalanced(masked) {
  const pairs = { ')': '(', ']': '[', '}': '{' };
  const stack = [];
  for (const ch of masked) {
    if (ch === '(' || ch === '[' || ch === '{') stack.push(ch);
    else if (ch === ')' || ch === ']' || ch === '}') {
      if (stack.pop() !== pairs[ch]) return false;
    }
  }
  return stack.length === 0;
}

// 私有：在掩码文本上找 head（如 '.package' / '.plugin'）调用的实参文本——按下标回到未掩码
// 文本切片（字符串内容可读）。返回按出现顺序的实参文本清单；括号不配对的声明跳过。
function f_declArgBodies(masked, readable, head) {
  const bodies = [];
  for (let at = masked.indexOf(head); at >= 0; at = masked.indexOf(head, at + head.length)) {
    const open = masked.indexOf('(', at);
    if (open < 0) break;
    let depth = 0, end = -1;
    for (let i = open; i < masked.length; i++) {
      if (masked[i] === '(') depth++;
      else if (masked[i] === ')') { depth--; if (depth === 0) { end = i; break; } }
    }
    if (end < 0) continue;
    bodies.push(readable.slice(open + 1, end));
  }
  return bodies;
}

// 私有：受检目录的 Swift 执行模式（README SPEC-07 / 原 swift-mode SPEC-01；REQ-20261222-003
// SPEC-01 起判定来源修订）：非 SwiftPM 目录按 V1 形态执行（既有行为）；清单 `.package` 参数体
// 含 atb-swift-lint 依赖声明（本地 path 与远端 url 形态等价）或 `.plugin` 参数体含 atb-lintest
// 即判 V2（已接入 atb-lintest）——litenvi-swift 依赖不再是判定要素（测试库依赖与是否接入测试
// 命令插件无关）；清单无法读取或解析时按 V1 继续执行（既有口径）。
function f_swiftMode(projectRoot) {
  const manifest = path.join(projectRoot, 'Package.swift');
  if (!fs.existsSync(manifest)) return 'v1';
  let text;
  try {
    text = fs.readFileSync(manifest, 'utf8');
  } catch {
    return 'v1';
  }
  const { noComments, masked } = f_scanSwift(text);
  if (!f_bracketsBalanced(masked)) return 'v1';
  return f_swiftModeFromBody(masked, noComments);
}

// 私有（REQ-20261222-003 SPEC-01）：在已扫描的清单掩码/可读文本上判「已接入 atb-lintest」——
// `.package` 参数体含 atb-swift-lint 依赖或 `.plugin` 参数体含 atb-lintest，任一命中即 V2。
// f_swiftMode 与 i_swiftModeOf 共用同一来源，判定口径只此一处。
function f_swiftModeFromBody(masked, noComments) {
  const hasLintestDep = f_declArgBodies(masked, noComments, '.package').some((body) => body.includes('atb-swift-lint'));
  const hasLintestPlugin = f_declArgBodies(masked, noComments, '.plugin').some((body) => body.includes('atb-lintest'));
  return hasLintestDep || hasLintestPlugin ? 'v2' : 'v1';
}

// 私有：测试文件路径安全检查（README SPEC-12）：文件必须位于项目根内，根外路径拒绝执行。
function f_safeRelFile(root, file) {
  const rootAbs = path.resolve(root);
  const abs = path.resolve(rootAbs, String(file ?? ''));
  if (abs !== rootAbs && !abs.startsWith(rootAbs + path.sep)) return null;
  return path.relative(rootAbs, abs).replace(/\\/g, '/');
}

// ─── 内部导出：lint 与测试命令模板（README SPEC-01 / SPEC-05 / SPEC-07）───

// 内部导出：跑单条用例（README SPEC-07 Swift：`swift test --filter <目标>.<方法>`）。目标名按
// Package.swift 声明 → 任务设置 swiftTargets → testDirs → 缺省约定（Xcode 混合工程缺省档不产出）
// 推导；过滤实参为「目标.方法」字面量（目标推导不出时退化为省略 target 的「类型/方法」形态），
// 不加锚点、不转义正则元字符。V2 插件的范围入口（swift package --disable-sandbox atb-lintest
// --filter …）由调用方经 i_swiftModeOf + i_swiftRangeArgsOf 路由，模板保持规格规定的形态。
export function i_testOne({ root, file, method, settings } = {}) {
  const rel = f_safeRelFile(root, file);
  if (!rel) return { unavailable: true, reason: `测试文件不在项目根内，拒绝执行：${file}（文件路径必须位于项目根内）` };
  const target = i_swiftTestTargetOf(rel, { root, testDirs: settings?.testDirs, swiftTargets: settings?.swiftTargets });
  // BUG-20261221-011：按登记文件源码推导包裹类型链（suite / XCTestCase 形态实参带链）。
  const chain = i_swiftChainOf(root, rel, method);
  return { command: 'swift', args: ['test', '--filter', i_swiftFilterArg(target, method, chain)] };
}

// 内部导出：跑整个测试文件：Swift 工具链没有整文件单命令形态，整文件运行按文件内方法逐方法
// 经 i_testOne 执行（与「运行整个文件」既有口径一致）；模板层明示 unavailable，不猜命令。
export function i_testFile({ file } = {}) {
  return { unavailable: true, reason: `Swift 用例没有整文件单命令形态（${file}）：整文件运行请按文件内测试方法逐方法经 testOne 执行` };
}

// 内部导出：全量测试（README SPEC-07）：V1 swift test；声明 atb-lintest 插件时 V2 插件命令。
export function i_testAll({ root } = {}) {
  const mode = f_swiftMode(root);
  return mode === 'v2'
    ? { command: 'swift', args: ['package', '--disable-sandbox', 'atb-lintest'] }
    : { command: 'swift', args: ['test'] };
}

// 内部导出：lint → 全量测试（README SPEC-05）：Swift 栈不提供 lint，模板只含全量一步。
export function i_lintestAll({ root } = {}) {
  return [i_testAll({ root })];
}

// 内部导出：lint → 带覆盖率的全量测试（README SPEC-07，人工作答回填）：V1 swift test
// --enable-code-coverage（不需要 atb-lintest）；声明插件才走 V2 插件覆盖率命令；不含 lint。
export function i_lintestAllWithCoverage({ root } = {}) {
  return [{ command: 'swift', args: f_swiftCoverageArgsOf(f_swiftMode(root)) }];
}

// ─── 静态检查与覆盖率能力（REQ-20261218-006 SPEC-03 / SPEC-05，可选方法不进门禁必选表）───

// 内部导出：只跑静态检查（REQ-20261218-006 SPEC-03，定时覆盖率「静态检查」段的命令来源）：
// V1 先 `swift build`（既有口径：build 通过后才发起覆盖率命令）；V2 插件命令一次完成检查与
// 覆盖率测试，无独立静态检查段——按既有模板口径返回 unavailable，调用方据此把该段记未执行，
// 不伪造独立结论。
export function i_lint({ root } = {}) {
  return f_swiftMode(root) === 'v1'
    ? { command: 'swift', args: ['build'] }
    : { unavailable: true, reason: 'SwiftPM 项目已声明 atb-lintest 插件：插件覆盖率命令一次完成静态检查与覆盖率测试，无独立静态检查段' };
}

// 内部导出：覆盖率运行命令（REQ-20261218-006 SPEC-03 / SPEC-05，本栈覆盖率能力的声明）：
// 沿用既有 Swift 覆盖率通路——V1 `swift test --enable-code-coverage`（之后由调用方经 xcrun
// xccov 读同轮产物）、V2 插件覆盖率命令；覆盖率输出本身是可读表格，本栈不提供
// extractCoverageTable 转表。覆盖率按 SwiftPM 包整体运行，不接受文件范围入参。
export function i_coverageRun({ root } = {}) {
  return { command: 'swift', args: f_swiftCoverageArgsOf(f_swiftMode(root)) };
}

// 内部导出：读输出（README SPEC-02 / SPEC-07）：按 `✔` / `✘` 行解析为
// [{ name, file, line, passed }]；位置字段输出带不出，返回 null 不猜值；没有用例执行记录的
// 输出解析为空数组（零匹配判失败依据，README SPEC-04）。
export function i_parseResults(output) {
  const rows = [];
  for (const line of String(output ?? '').split('\n')) {
    const m = /^\s*([✔✘])\s+(.+?)\s*(?:\((.*)\))?\s*$/.exec(line);
    if (!m) continue;
    // 带引号的失败记录形态（`✘ Test "name" recorded …`）取引号内方法名；其余取行内首段文本。
    const quoted = /Test\s+"([^"]+)"/.exec(m[2]);
    const name = quoted ? quoted[1] : m[2];
    if (!name) continue;
    rows.push({ name, file: null, line: null, passed: m[1] === '✔' });
  }
  return rows;
}

// ─── 导出：包内协作（原 swift-cases.mjs / swift-mode.mjs 的 i_ 口径，逐一迁入不改行为）───

// 内部（BUG-20261225-011）：项目根下是否存在 Xcode 工程文件（名字以 .xcodeproj / .xcworkspace
// 结尾的条目，存在性判定、不解析工程内容）。根未提供或不可读时返回 false——缺省推导按纯
// SwiftPM 口径不变。Xcode 混合工程里 Tests/ 下的同步目录由测试计划声明 target，SwiftPM 缺省
// 约定「Tests/<首段> 即 target」在这类目录上不成立，推导与诊断都以本判定为守卫。
export function i_hasXcodeProjectAt(root) {
  if (!root) return false;
  let entries;
  try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { return false; }
  return entries.some((entry) => /\.(?:xcodeproj|xcworkspace)$/.test(entry.name));
}

// 内部：从测试文件路径推导 Swift 测试目标名；推导不出返回 null（过滤实参退化为省略 target 的
//「类型/方法」形态）。推导顺序（四档）：Package.swift 声明 → 任务设置 swiftTargets → testDirs →
// SwiftPM 缺省约定（只对纯 SwiftPM 工程生效——根下有 Xcode 工程文件时缺省档不再产出目录名，
// 如实返回 null，BUG-20261225-011）。
export function i_swiftTestTargetOf(relPath, { root = null, testDirs = [], swiftTargets = [] } = {}) {
  const norm = String(relPath ?? '').replace(/\\/g, '/');
  // Package.swift 声明的测试 target——声明 path（缺省 Tests/<名>）目录含全部子目录；多个命中
  // 取声明 path 最长（最具体）的 target（BUG-20261215-015 EXPECT-01）。
  const covered = i_manifestTestTargets(root)
    .filter((target) => target.path && norm.startsWith(`${target.path}/`))
    .sort((a, b) => b.path.length - a.path.length);
  if (covered.length) return covered[0].name;
  // Package.swift 推导不出时取任务设置 testing.swiftTargets 声明（BUG-20261215-015 EXPECT-02）。
  const declared = (Array.isArray(swiftTargets) ? swiftTargets : []).map((item) => String(item ?? '').trim()).filter(Boolean);
  if (declared.length) return declared[0];
  // 既有口径：任务设置 testing.testDirs 声明目录下第一段即目标名。
  for (const dir of Array.isArray(testDirs) ? testDirs : []) {
    const prefix = `${String(dir ?? '').replace(/\\/g, '/').replace(/\/+$/, '')}/`;
    if (!norm.startsWith(prefix)) continue;
    const seg = norm.slice(prefix.length).split('/')[0];
    return seg && !seg.endsWith('.swift') ? seg : null;
  }
  // 既有口径：SwiftPM 缺省测试目录约定 Tests/<Target>/<File>.swift；Xcode 混合工程（根下有
  // .xcodeproj / .xcworkspace）不适用——同步目录的 target 由测试计划声明，缺省目录名不成立，
  // 如实返回 null（BUG-20261225-011 EXPECT-02），过滤实参退化为省略 target 的「类型/方法」形态。
  const m = /^Tests\/([^/]+)\//.exec(norm);
  if (m && !i_hasXcodeProjectAt(root)) return m[1];
  return null;
}

// 内部：.swift 文件是否位于测试目录（登记检查判定 Swift 测试文件用）：任务设置
// testing.testDirs 声明的目录，或 SwiftPM 缺省约定目录 Tests/。
export function i_isSwiftTestFilePath(relPath, testDirs = []) {
  const norm = String(relPath ?? '').replace(/\\/g, '/');
  if (!/\.swift$/i.test(norm)) return false;
  if (norm.startsWith('Tests/')) return true;
  return (Array.isArray(testDirs) ? testDirs : []).some((dir) => {
    const prefix = `${String(dir ?? '').replace(/\\/g, '/').replace(/\/+$/, '')}/`;
    return norm.startsWith(prefix);
  });
}

// 内部：swift test --filter 的过滤实参（字面量，每个登记方法一条）：不加 ^ $ 锚点、不转义
// 正则元字符（BUG-20261215-015 EXPECT-03）。chain（BUG-20261221-011）为方法的包裹类型链
//（i_swiftTypeChainOf 的返回，最外层在前）：有链时实参为「目标.T1/T2/…/方法」——点号接目标、
// 斜杠接类型链与方法，是真实测试 ID「目标.T1/T2/…/方法()」（Swift Testing）与「目标.类名/方法」
//（XCTestCase，无括号）的字面量形态，实测命中；无链（null、[] 或不可解析）保持现行「目标.方法」；
// 目标推导不出时（BUG-20261225-011）退化为省略 target 的「类型/方法」形态——类型链仍在
//（T1/T2/…/方法，插件按「省略 target 写法为首段 suite」解析；看板不编造 target，绝不拿登记
// 路径的目录段拼 target 名），链也为空时仅方法名（既有兜底）。
export function i_swiftFilterArg(target, method, chain = null) {
  const name = String(method ?? '').trim();
  const types = (Array.isArray(chain) ? chain : []).filter((item) => typeof item === 'string' && item);
  if (!target) return types.length ? `${types.join('/')}/${name}` : name;
  return types.length ? `${target}.${types.join('/')}/${name}` : `${target}.${name}`;
}

// 内部（BUG-20261221-011）：从 Swift 测试源码推导方法的包裹类型链——沿方法声明处向外逐层收集
// struct / class / actor / enum 类型名，extension 归属其类型名后继续向外收集（extension 内声明的
// 用例真实 ID 归所属类型）；@Suite 显示名（如 @Suite("样例")）与泛型参数不进链，一律取类型名。
// 返回最外层在前的类型名数组；顶层用例（无包裹类型）返回 []；方法不唯一或找不到（与 locate 的
// 唯一性口径一致）返回 null，调用方按「推导不出」既有口径退化，不猜链。
export function i_swiftTypeChainOf(source, method) {
  const masked = i_maskStructure(String(source ?? ''), [], 'swift');
  const found = i_scanDeclarations(masked, String(method ?? '').trim(), true);
  if (found.length !== 1) return null;
  return f_enclosingTypes(masked, found[0].start);
}

// 内部（BUG-20261221-011）：读登记文件源码推导方法的包裹类型链（i_swiftTypeChainOf 的文件
// 包装，供有明确登记文件的通路使用）；文件不可读时返回 null，按「推导不出」既有口径退化。
export function i_swiftChainOf(root, relFile, method) {
  let source;
  try { source = fs.readFileSync(path.join(root, relFile), 'utf8'); } catch { return null; }
  return i_swiftTypeChainOf(source, method);
}

// 内部（BUG-20261221-011）：为方法名清单逐个推导包裹类型链（全量失败重跑通路没有登记文件
// 信息，按 Package.swift 声明的测试 target 目录、缺省 Tests/ 扫描源码）。同一方法在不同文件
// 命中不一致的链时视为歧义置 null（同名方法实参无法区分来源，退化既有形态）；文件内唯一性由
// i_swiftTypeChainOf 保证（不唯一返回 null，不覆盖）。返回 Map<方法名, 链|null>。
export function i_swiftMethodChainsOf(root, methods) {
  const chains = new Map((Array.isArray(methods) ? methods : []).map((item) => [String(item), null]));
  if (!chains.size) return chains;
  const targets = i_manifestTestTargets(root);
  const dirs = (targets.length ? targets.map((target) => target.path) : ['Tests'])
    .map((dir) => String(dir ?? '').replace(/\\/g, '/').replace(/\/+$/, ''))
    .filter(Boolean);
  for (const dir of dirs) {
    for (const file of f_swiftFilesUnder(path.join(root, dir))) {
      let source;
      try { source = fs.readFileSync(file, 'utf8'); } catch { continue; }
      for (const [method, current] of chains) {
        const chain = i_swiftTypeChainOf(source, method);
        if (!chain || !chain.length) continue;
        chains.set(method, current && current.join('/') !== chain.join('/') ? null : chain);
      }
    }
  }
  return chains;
}

// 私有：目录下全部 .swift 文件（递归，文件名字典序稳定遍历）；目录不可读返回空。
function f_swiftFilesUnder(dir) {
  const files = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return files; }
  for (const entry of entries.slice().sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...f_swiftFilesUnder(full));
    else if (/\.swift$/i.test(entry.name)) files.push(full);
  }
  return files;
}

// 私有（BUG-20261221-011）：offset 之前打开且尚未关闭的类型声明名（最外层在前）。单趟花括号
// 扫描：类型声明头（struct / class / actor / enum / extension + 名字，名字到声明体 { 之间只允许
// 继承子句、泛型参数、where 约束等类型头字符）的花括号按类型名入栈，其余花括号（方法体、闭包、
// 语句块）按 null 入栈占位，保证嵌套配对不串层；extension 入栈其归属类型名。
function f_enclosingTypes(masked, offset) {
  const namesByBrace = new Map();
  const re = /\b(?:struct|class|actor|enum|extension)[ \t]+([A-Za-z_$][A-Za-z0-9_$]*)/g;
  for (const m of masked.matchAll(re)) {
    let at = m.index + m[0].length;
    while (at < masked.length && masked[at] !== '{' && /[A-Za-z0-9_$<>,.?:&()[\] \t\r\n]/.test(masked[at])) at++;
    if (at >= masked.length || masked[at] !== '{') continue;
    namesByBrace.set(at, m[1]);
  }
  const stack = [];
  for (let i = 0; i < offset && i < masked.length; i++) {
    if (masked[i] === '{') stack.push(namesByBrace.get(i) ?? null);
    else if (masked[i] === '}') stack.pop();
  }
  return stack.filter((name) => name);
}

// 内部：swift test 输出里有没有该方法的执行记录（✔ / ✘ 用例行且行内含方法名）。
// 从唯一声明附近读取 @Test 的首个字符串参数，避免把相邻用例的标题当作证据。
export function i_swiftDisplayNameOf(root, file, method) {
  let source;
  try { source = fs.readFileSync(path.join(root, file), 'utf8'); } catch { return null; }
  const masked = i_maskStructure(source, [], 'swift');
  const declarations = i_scanDeclarations(masked, method, true);
  if (declarations.length !== 1) return null;
  const start = declarations[0].start;
  const func = masked.indexOf('func', start);
  const prefix = masked.slice(0, func);
  const attribute = [...prefix.matchAll(/@(?:Testing\.)?Test\s*\(/g)].at(-1);
  if (!attribute) return null;
  const open = attribute.index + attribute[0].length - 1;
  const close = i_matchPair(masked, open, '(', ')');
  if (close < 0 || !/^(?:\s|@[\w.]+|\b(?:private|fileprivate|internal|package|public|static|final|class|nonisolated)\b)*$/.test(prefix.slice(close + 1))) {
    return null;
  }
  const match = source.slice(open + 1, close).match(/^\s*("(?:[^"\\]|\\.)*")\s*(?:,|$)/);
  if (!match) return null;
  try { return JSON.parse(match[1]); } catch { return null; }
}

export function i_swiftCaseExecuted(output, method) {
  return String(output ?? '').split('\n').some((line) => /^\s*[✔✘]\s+/.test(line) && line.includes(method));
}

// 内部：受检目录的 Swift 执行模式判定（恒返回 { swiftpm, mode, note }，原 swift-mode 口径；
// REQ-20261222-003 SPEC-01 起判定来源与 f_swiftMode 同步修订——atb-swift-lint 依赖或
// .plugin atb-lintest 任一命中即 V2，litenvi-swift 要素移除）。
export function i_swiftModeOf(projectRoot) {
  const manifest = path.join(projectRoot, 'Package.swift');
  if (!fs.existsSync(manifest)) return { swiftpm: false, mode: null, note: null };
  let text;
  try {
    text = fs.readFileSync(manifest, 'utf8');
  } catch (e) {
    return { swiftpm: true, mode: 'v1', note: `Package.swift 无法解析：读取失败（${e && e.message ? e.message : e}），按 V1 执行` };
  }
  const { noComments, masked } = f_scanSwift(text);
  if (!f_bracketsBalanced(masked)) {
    return { swiftpm: true, mode: 'v1', note: 'Package.swift 无法解析：括号不配对，按 V1 执行' };
  }
  const mode = f_swiftModeFromBody(masked, noComments);
  return { swiftpm: true, mode, note: null };
}

// 内部：全量验证命令实参（返回 { args, label }，command 恒 'swift'）。
export function i_swiftFullCommandOf(mode) {
  return mode === 'v2'
    ? { args: ['package', '--disable-sandbox', 'atb-lintest'], label: 'swift package --disable-sandbox atb-lintest' }
    : { args: ['test'], label: 'swift test' };
}

// 内部：逐方法范围执行实参（在所用模式的全量形态后接 --filter <字面量>）。
export function i_swiftRangeArgsOf(mode, filter) {
  return mode === 'v2'
    ? ['package', '--disable-sandbox', 'atb-lintest', '--filter', String(filter)]
    : ['test', '--filter', String(filter)];
}

// 私有：覆盖率命令实参（V1 不需要 atb-lintest；声明插件才走 V2）。原 i_swiftCoverageArgsOf
//（REQ-20261216-012）自 REQ-20261218-006 起调用面收敛到本文件（覆盖率命令经 i_coverageRun
// 对外提供），降为私有实现。
function f_swiftCoverageArgsOf(mode) {
  return mode === 'v2'
    ? ['package', '--disable-sandbox', 'atb-lintest', '--enable-code-coverage']
    : ['test', '--enable-code-coverage'];
}

// 内部：命令展示文本（账本、报告与诊断里的人读形态）。
export function i_swiftLabel(args) {
  return ['swift', ...args].join(' ');
}

// 内部：swift 输出里的 ✘ 用例行解析（去重保序返回失败方法名）。
export function i_parseSwiftFailures(output) {
  const names = [];
  for (const m of String(output ?? '').matchAll(/^\s*✘\s+Test\s+"?([A-Za-z0-9_$][A-Za-z0-9_$]*)"?\s+recorded\b/gm)) {
    const name = m[1];
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

// 内部：失败方法重跑的过滤目标（清单恰声明一个测试 target 时用它拼「目标.方法」，多个或
// 零个声明时实参经 i_swiftFilterArg 退化为省略 target 的「类型/方法」形态，BUG-20261225-011）。
export function i_swiftRangeTargetOf(projectRoot) {
  const targets = i_manifestTestTargets(projectRoot);
  return targets.length === 1 ? targets[0].name : null;
}

// 私有（BUG-20261222-013）：把展示名转成正则字面（转义元字符）——展示名与登记方法源码
// @Test("…") 字面比对，不做模糊匹配；含正则元字符的名字（括号、点等）按字面参与前缀比对。
function f_escapeRe(text) {
  return String(text ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 私有（BUG-20261225-010）：V2 插件范围执行的逐用例摘要行（终端摘要 digestLines，atb-swift-lint
// REQ-20261222-001 起）的状态解析——行形「筛选用例 <请求标识> → <规范标识>：passed|failed|
// not-executed|not-found（任务 …，引擎 …，显示名 …）」。iOS xcodebuild 任务的逐用例结果经结果包
// 取证后只以此形态向终端回显（无 ✔/✘ 原生行）。返回行内状态词形，非逐用例摘要行返回 null；
// 「筛选用例定性：…」总行与「筛选用例整体定性 …」汇总行不带「：状态（」词形，不误命中。
function f_swiftDigestStatusOf(line) {
  const m = /筛选用例\s+\S.*[：:]\s*(passed|failed|not-executed|not-found)\s*（/.exec(String(line ?? ''));
  return m ? m[1] : null;
}

// 私有（BUG-20261225-010）：该方法 failed 摘要行随附的断言信息——摘要行之后、下一条摘要行或
// 非缩进行之前的首条「失败（assertion）：<断言信息>」缩进行内容（超 300 字符截断留「…」）；
// 没有随附断言行返回 null。
function f_swiftDigestAssertionOf(text, method) {
  const lines = String(text ?? '').split('\n');
  for (let at = 0; at < lines.length; at++) {
    if (f_swiftDigestStatusOf(lines[at]) !== 'failed' || !lines[at].includes(method)) continue;
    for (let k = at + 1; k < lines.length; k++) {
      const line = lines[k];
      if (!line.trim() || !/^\s/.test(line) || f_swiftDigestStatusOf(line)) break;
      const m = /^失败（assertion）：\s*(.+?)\s*$/.exec(line.trim());
      if (m) {
        const message = m[1];
        return message.length > 300 ? `${message.slice(0, 300)}…` : message;
      }
    }
  }
  return null;
}

// 内部：范围执行输出是否确认方法已执行（退出码 0 的放行前提，零匹配不假通过）：认该方法的
// ✔/✘ 执行记录（方法名行内匹配，或中文显示名关联——BUG-20261222-005 口径不变）。REQ-20261222-003
// SPEC-07 起移除 V2「正数轮次汇总放行」过渡分支：插件结果中没有该登记用例的执行记录时，不得以
// 「✔ Test run with N tests passed」汇总冒充执行证据——汇总只能作辅助信息，请求的用例未执行
// （零匹配 / 部分未执行）整体判失败。mode 参数沿既有调用面保留（不再参与判定）。
// 展示名分支（BUG-20261222-013）确认形态四种——参数化用例（@Test(arguments:)）汇总行在
// 展示名之后多「with N test cases」段，✔/✘ 与通过/失败组合全认：
//   ✔ Test "展示名" passed / ✔ Test "展示名" with N test cases passed
//   ✘ Test "展示名" failed / ✘ Test "展示名" with N test cases failed
// 「已执行」与「通过与否」解耦，失败由命令退出码表达；整行前缀精确比对，N 为正整数，
// `✘ Test case … recorded an issue` 单条行不满足任何前缀、不误当整例执行确认。
// BUG-20261225-010 起第三形态：插件逐用例摘要行（f_swiftDigestStatusOf）同样构成执行记录——
// passed / failed 都算已执行（解耦口径不变，failed 也算已执行）；not-executed / not-found 是
// 插件对请求的处理记录、不是已执行证据，不计（零匹配不假通过的既有口径不变）。方法名行内匹配，
// 与 i_swiftCaseExecuted 同口径，不引入跨用例串认。
export function i_swiftRangeExecuted(output, method, mode, displayName = null) {
  const text = String(output ?? '');
  if (i_swiftCaseExecuted(text, method)) return true;
  if (displayName) {
    const name = f_escapeRe(displayName);
    const summary = new RegExp(
      `^✔ Test "${name}" (?:with [1-9]\\d* test cases )?passed`
        + `|^✘ Test "${name}" (?:with [1-9]\\d* test cases )?failed`,
    );
    if (text.split('\n').some((line) => summary.test(line.trimStart()))) return true;
  }
  return text.split('\n').some((line) => {
    const status = f_swiftDigestStatusOf(line);
    return (status === 'passed' || status === 'failed') && line.includes(method);
  });
}

// ---------- REQ-20261222-003 SPEC-08：五类结论分类（断言失败 / 编译失败 / 零匹配 / 部分未执行 / 插件能力缺失）----------

// 私有：输出里有没有「用例执行记录」行（✔/✘ 行级记录；`✔ Test run with N tests …` 的轮次汇总
// 不是用例记录，SPEC-07 口径——汇总只能作辅助信息，不冒充执行证据）。
function f_hasSwiftCaseRecords(text) {
  return String(text ?? '').split('\n').some((line) => /^\s*[✔✘]\s+/.test(line) && !/Test run with/.test(line));
}

// 私有：五类分类的中文结论名。
function f_categoryLabel(category) {
  return {
    assertion: '断言失败',
    build: '编译失败',
    'zero-match': '零匹配',
    partial: '部分未执行',
    capability: '插件能力缺失',
  }[category] ?? '零匹配';
}

// 内部（SPEC-08）：插件范围执行失败结论的五类分类——按输出形态归类（结构化结果字段随上游
// atb-swift-lint REQ-20261222-001 契约定案后优先接入，当前按可观测输出判定）：
//   · assertion 断言失败——输出有请求方法的 ✘ 执行记录或 failed 摘要行记录（用例已执行且
//     断言/测试失败；BUG-20261225-010 起 detail 附摘要行随附断言信息，排查直接定位断言本身）；
//   · capability 插件能力缺失——无用例记录且输出点名拒绝范围契约（Unknown option /
//     unexpected argument / unrecognized / 点名 --filter 的参数拒绝），诊断注明所用命令；
//   · build 编译失败——无用例记录且输出呈索引/构建阶段失败（error:/warning: 诊断词形 +
//     build/compil/clang/swiftc/link 词形），诊断注明失败阶段；诊断词形不限行首：swiftc /
//     xcodebuild 常见诊断是「文件路径:行:列: error: 描述」（error: 在行中），标记前缀形态
//    （如 ATB-SAMPLE-COMPILE-ERROR:）同样计入（BUG-20261225-003）；

//   · partial 部分未执行——请求多个用例、部分有记录部分没有（一个请求内请求的用例未全部执行）；
//   · zero-match 零匹配——其余形态（请求的用例标识没有匹配或没有执行记录）。
// 返回 { category, label, detail }：label 为中文分类名，detail 附可定位诊断（原始输出尾部由
// 调用方按各自落痕口径附加）。分类只在失败结论处调用；成功结论不经本函数。
export function i_swiftRangeVerdict(output, { methods = [], displayNameOf = null, commandText = '' } = {}) {
  const text = String(output ?? '');
  const names = (Array.isArray(methods) ? methods : []).map((item) => String(item ?? '').trim()).filter(Boolean);
  const executed = (name) => i_swiftRangeExecuted(text, name, 'v2', displayNameOf ? displayNameOf(name) : null);
  const hit = names.filter(executed);
  const missing = names.filter((name) => !executed(name));
  // 断言失败：请求方法里有 ✘ 执行记录（方法名或中文显示名关联）或 failed 摘要行记录
  //（BUG-20261225-010）——用例已执行且断言/测试失败。
  const failedRecorded = hit.filter((name) => {
    const display = displayNameOf ? displayNameOf(name) : null;
    return text.split('\n').some((line) => {
      if (/^\s*✘/.test(line) && line.includes(name)) return true;
      if (Boolean(display) && line.trimStart().startsWith(`✘ Test "${display}" failed`)) return true;
      return f_swiftDigestStatusOf(line) === 'failed' && line.includes(name);
    });
  });
  if (failedRecorded.length) {
    // BUG-20261225-010：detail 附摘要行随附的断言信息（如 Caught error: .deliveryTimedOut(…)），
    // 排查可直接定位断言本身；单一失败用例不重复点名，多个失败用例逐个冠名区分。
    const assertionParts = failedRecorded.map((name) => {
      const message = f_swiftDigestAssertionOf(text, name);
      return message ? (failedRecorded.length > 1 ? `${name}：${message}` : message) : null;
    }).filter(Boolean);
    const assertionText = assertionParts.length ? `；断言信息：${assertionParts.join('；')}` : '';
    return { category: 'assertion', label: f_categoryLabel('assertion'), detail: `用例 ${failedRecorded.join('、')} 已执行且断言/测试失败${assertionText}` };
  }
  if (!hit.length) {
    // 无任何请求方法的执行记录：先判插件能力缺失（拒绝范围契约），再判编译失败，其余零匹配。
    // BUG-20261225-010：有 passed/failed 摘要行记录的方法已在 hit 里、不再落入本分支——用例已
    // 执行的输出不再因构建进度与「error: 测试任务 …」汇总词形被误归编译失败。
    const rejected = /unknown option|unexpected argument|unrecognized|unsupported|does not support/i.test(text)
      || (/--filter/.test(text) && /\berror\b|不支持|无法|invalid|reject/i.test(text));
    if (rejected) {
      return { category: 'capability', label: f_categoryLabel('capability'), detail: `插件拒绝范围契约或结构化结果不可解析${commandText ? `（所用命令：${commandText}）` : ''}` };
    }
    // BUG-20261225-003：诊断词形不再要求行首——「文件路径:行:列: error: 描述」这类中位词形
    // （swiftc / xcodebuild 真实输出）与样例标记前缀此前都被误归零匹配。零匹配输出（构建进度、
    // 零用例汇总）不含这些词形，不受放宽影响；构建进度仍不误报（需 error:/warning: 与 build 类
    // 词形同时出现）。
    if (/(?:error|fatal error|warning):/i.test(text) && /build|compil|clang|swiftc|linking|linker|xcodebuild/i.test(text)) {
      return { category: 'build', label: f_categoryLabel('build'), detail: '索引/构建阶段失败（未进入用例执行）' };
    }
    return { category: 'zero-match', label: f_categoryLabel('zero-match'), detail: `请求的用例标识没有匹配或没有执行记录${names.length ? `（${names.join('、')}）` : ''}` };
  }
  // 部分有记录且无 ✘ 记录：请求的用例未全部执行（一个请求内部分用例未执行，整体不得报通过）。
  if (missing.length) {
    return { category: 'partial', label: f_categoryLabel('partial'), detail: `一个请求内请求的用例未全部执行：${missing.join('、')} 无执行记录` };
  }
  // 全部有记录且全为 ✔ 而执行仍按失败处理（退出码非 0 的罕见形态）：给可定位的兜底结论，
  // 不虚构失败类别。
  return { category: 'assertion', label: f_categoryLabel('assertion'), detail: '执行记录与退出码不一致，请核对输出原文' };
}

// 内部（SPEC-04）：输出有没有任何用例执行记录（✔/✘ 行级、轮次汇总不算）——重新核验入口的
// 零匹配拦截与 i_swiftRangeVerdict 同一识别口径。
export function i_swiftHasCaseRecords(output) {
  return f_hasSwiftCaseRecords(output);
}
