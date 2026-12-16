// REQ-20261215-002 起 Swift 关联用例的运行装配；BUG-20261215-015 修复目标名推导与过滤实参构造；
// BUG-20261215-017 修复清单标签提取——只认实参位置的 name: / path:，多行声明与嵌套 .product(name:)
// 不再把依赖名当成 target 名。
// code-ref-swift 引用块登记的是「测试文件 + 方法」，运行时据此构造 swift test --filter 命令：
//   · 测试目标名推导顺序——① Package.swift 声明的测试 target：登记文件位于其声明 path 目录
//     （未写 path 时按 SwiftPM 缺省约定 Tests/<target 名>）含其全部子目录内时，取该 target 的
//     声明名，不再取 Tests/ 下第一段子目录名（BUG-20261215-015 EXPECT-01）；② Package.swift
//     推导不出时取任务设置 testing.swiftTargets 声明（EXPECT-02）；③ 仍推导不出时沿既有口径
//     （testing.testDirs 声明目录下第一段，或 SwiftPM 缺省约定 Tests/<Target>/ 第一段，
//     REQ-20261215-002 现状保留）；全部落空返回 null——按文件分组，过滤实参退化为仅方法名
//     （EXPECT-04 退化口径）。
//   · 过滤实参按真实测试 ID 形态构造（EXPECT-03）：真实测试 ID 形如 `目标.方法()`，--filter
//     在真实工具链上按字面子串匹配——实参取「目标.方法」字面量（退化场景仅方法名），不加
//     ^ $ 锚点、不转义正则元字符、不用斜杠连接、不用正则量词；每个登记方法一条实参，一条
//     实参不承载多个方法，不同目标的同名方法得到互不相同的实参（EXPECT-04）。
//   · 执行记录判定沿用看板对 swift test 输出的既有识别口径（与 confirm-store 一致）：
//     `✔ 用例行` / `✘ 用例行`，行内含登记方法名才算该方法确实被执行；退出码 0 但输出无登记
//     方法的执行记录仍判零匹配失败（护栏口径不变）。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';

// 私有：在实参文本里取某个标签的字符串值（name: "X" / path: "Tests"）。只认「实参位置」的标签——
// 文本开头，或顶层逗号之后（嵌套括号内的逗号不算）；依赖数组里嵌套调用的 `name:`（如
// .product(name: "Yams")）不在实参位置，取不到。这是 BUG-20261215-017 的缺陷修复点：旧正则
// /(?:^|[,(]\s*)name:…/ 的 ^ 没有 m 标志，多行声明里 name: 前是换行加缩进匹配不上，正则继续向后
// 命中嵌套 .product(name: "Yams")，目标名被解析成依赖名 Yams，swift test --filter Yams.方法 零匹配。
// 扫描跳过字符串字面量；标签实参解析不出（如首实参省略 name: 标签）返回 null，由调用方按
// 「推导不出」既有口径退化，不猜名字（BUG-20261215-017 EXPECT-03）。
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

// 私有：读 Package.swift 里声明的测试 target 清单（[{ name, path }]）。逐个 `.testTarget(` 取
// 括号平衡的实参文本（扫描时跳过字符串字面量），再在实参位置提取 name / path 字符串值（单行与
// 多行声明一致，见 f_labeledArgValue）；未写 path 时按 SwiftPM 缺省约定取 Tests/<name>。文件不存在
// 或内容不可读时返回空数组——目标推导继续走任务设置声明与缺省约定。Package.swift 是 Swift 源码，
// 这里只识别 `.testTarget(name: "…" [, path: "…"])` 声明形态，不做完整语法解析。
function f_manifestTestTargets(root) {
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

// 内部：包内协作——Package.swift 声明的测试 target 清单（[{ name, path }]）对外读取口
//（REQ-20261216-012 起 swift-mode 的失败方法重跑目标推导共用同一清单读取，不复制解析逻辑）。
export function i_swiftManifestTestTargets(root) {
  return f_manifestTestTargets(root);
}

// 内部：包内协作——从测试文件路径推导 Swift 测试目标名；推导不出返回 null（按文件分组，
// 过滤实参退化为仅方法名）。opts.root 为含 Package.swift 的项目根（读声明的测试 target）；
// opts.testDirs / opts.swiftTargets 为任务设置 testing 分区的声明值（仓库根相对路径 / target 名）。
export function i_swiftTestTargetOf(relPath, { root = null, testDirs = [], swiftTargets = [] } = {}) {
  const norm = String(relPath ?? '').replace(/\\/g, '/');
  // BUG-20261215-015 EXPECT-01：Package.swift 声明的测试 target——声明 path（缺省 Tests/<名>）
  // 目录含全部子目录；多个命中取声明 path 最长（最具体）的 target。
  const covered = f_manifestTestTargets(root)
    .filter((target) => target.path && norm.startsWith(`${target.path}/`))
    .sort((a, b) => b.path.length - a.path.length);
  if (covered.length) return covered[0].name;
  // BUG-20261215-015 EXPECT-02：Package.swift 推导不出时取任务设置 testing.swiftTargets 声明。
  const declared = (Array.isArray(swiftTargets) ? swiftTargets : []).map((item) => String(item ?? '').trim()).filter(Boolean);
  if (declared.length) return declared[0];
  // 既有口径（REQ-20261215-002）：任务设置 testing.testDirs 声明目录下第一段即目标名。
  for (const dir of Array.isArray(testDirs) ? testDirs : []) {
    const prefix = `${String(dir ?? '').replace(/\\/g, '/').replace(/\/+$/, '')}/`;
    if (!norm.startsWith(prefix)) continue;
    const seg = norm.slice(prefix.length).split('/')[0];
    return seg && !seg.endsWith('.swift') ? seg : null;
  }
  // 既有口径（REQ-20261215-002）：SwiftPM 缺省测试目录约定 Tests/<Target>/<File>.swift。
  const m = /^Tests\/([^/]+)\//.exec(norm);
  return m ? m[1] : null;
}

// 内部：包内协作——.swift 文件是否位于测试目录（登记检查判定 Swift 测试文件用）：
// 任务设置 testing.testDirs 声明的目录，或 SwiftPM 缺省约定目录 Tests/。
export function i_isSwiftTestFilePath(relPath, testDirs = []) {
  const norm = String(relPath ?? '').replace(/\\/g, '/');
  if (!/\.swift$/i.test(norm)) return false;
  if (norm.startsWith('Tests/')) return true;
  return (Array.isArray(testDirs) ? testDirs : []).some((dir) => {
    const prefix = `${String(dir ?? '').replace(/\\/g, '/').replace(/\/+$/, '')}/`;
    return norm.startsWith(prefix);
  });
}

// 内部：包内协作——swift test --filter 的过滤实参（字面量，每个登记方法一条）：真实测试 ID
// 形如 `目标.方法()`，--filter 按字面子串匹配，实参取「目标.方法」（推导不出目标时仅方法名）；
// 不加 ^ $ 锚点、不转义正则元字符、不用斜杠连接、不用正则量词（BUG-20261215-015 EXPECT-03）。
export function i_swiftFilterArg(target, method) {
  const name = String(method ?? '').trim();
  return target ? `${target}.${name}` : name;
}

// 内部：包内协作——swift test 输出里有没有该方法的执行记录（✔ / ✘ 用例行且行内含方法名）。
export function i_swiftCaseExecuted(output, method) {
  return String(output ?? '').split('\n').some((line) => /^\s*[✔✘]\s+/.test(line) && line.includes(method));
}
