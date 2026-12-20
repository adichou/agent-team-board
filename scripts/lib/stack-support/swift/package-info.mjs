// REQ-20261218-003 技术栈单文件接入：Swift 栈的 package-info——SwiftPM 项目（Package.swift）
// 的包配置读取入口。契约（README「文件与方法」）与 js / ts 同形：导出 i_version（=1）与七个
// 方法，入参为项目根目录。清单扫描沿用剥注释单趟扫描口径（原 scripts/lib/swift-mode.mjs
// REQ-20261216-012，REQ-20261218-005 起同口径实现搬入本栈目录 lintest-info.mjs）——不 import
// 其他文件的文件私有函数，此处复制最小实现（来源已在各函数注明）；只认 .package 声明实参
// 范围内的名字，注释里的同名文本不参与。SwiftPM 清单没有版本字段：i_getVersion 恒返回空、
// i_setVersion 明确不支持写回；没有脚本表与 lint 配置文件，相关方法返回空。
// REQ-20261218-011：模块导出统一 i_ 前缀（包内协作），由 lang-router 静态导入并装配成裸名
// 方法的栈对象，调用方经路由取栈对象使用，不直接导入契约文件取用 i_ 导出。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';

// 私有：单趟扫描（口径复制自本栈目录 lintest-info.mjs 的 f_scanSwift，原 swift-mode.mjs；注释与字符串同时判别，
// 两份等长输出按下标对齐）——
//   · noComments：注释（// 与 /* */，支持嵌套）置换为空格、字符串原样保留——供声明体提取时读回
//     依赖 url / path 里的名字（名字就在字符串里）；
//   · masked：注释与字符串内容（含引号）都置换为空格——供括号配对与声明定位不受字面量
//     符号干扰（字符串里的 `//`、括号都不再参与结构判读）。
// 支持 \ 转义与 """ 三引号字符串；换行一律保留（两份文本与原文按下标一一对齐）。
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

// 私有：掩码文本的括号配对检查（口径复制自本栈目录 lintest-info.mjs 的 f_bracketsBalanced（原 swift-mode.mjs））
// ——() [] {} 全部成对闭合且不交叉才算可解析。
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

// 私有：在掩码文本上找 head（如 '.package'）调用的实参文本——按下标回到未掩码文本切片
//（字符串内容可读）。返回按出现顺序的实参文本清单；括号不配对的声明跳过。
//（口径复制自本栈目录 lintest-info.mjs 的 f_declArgBodies，原 swift-mode.mjs。）
function f_declArgBodies(masked, readable, head) {
  const bodies = [];
  for (let at = masked.indexOf(head); at >= 0; at = masked.indexOf(head, at + head.length)) {
    const open = masked.indexOf('(', at);
    if (open < 0) break;
    let depth = 0; let end = -1;
    for (let i = open; i < masked.length; i++) {
      if (masked[i] === '(') depth++;
      else if (masked[i] === ')') { depth--; if (depth === 0) { end = i; break; } }
    }
    if (end < 0) continue;
    bodies.push(readable.slice(open + 1, end));
  }
  return bodies;
}

// 私有：读根目录 Package.swift；缺失或不可读返回 null（按未声明处理，不抛错）。
function f_readManifestText(projectRoot) {
  try {
    return fs.readFileSync(path.join(projectRoot, 'Package.swift'), 'utf8');
  } catch {
    return null;
  }
}

// 私有：清单结构解析——读原文、剥注释、括号配对检查；清单缺失、不可读或括号不配对返回
// null（按未声明处理，i_getName / i_getDependencies 据此返回空）。
function f_parsedManifest(projectRoot) {
  const text = f_readManifestText(projectRoot);
  if (text === null) return null;
  const scanned = f_scanSwift(text);
  return f_bracketsBalanced(scanned.masked) ? scanned : null;
}

// 私有：读实参体里 label: "值" 形态的字符串实参（掩码后的声明体里只有结构字符，字符串在
// 可读切片里），没有返回 null。
function f_stringArg(body, label) {
  const m = body.match(new RegExp(`\\b${label}\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`));
  return m ? m[1] : null;
}

// 私有：依赖名取 url 的末段（去掉 .git 后缀、忽略结尾斜杠）
function f_nameFromUrl(url) {
  const trimmed = String(url).replace(/\/+$/, '');
  const last = trimmed.slice(trimmed.lastIndexOf('/') + 1);
  return last.replace(/\.git$/, '');
}

// 私有：依赖名取 path 声明的目录名（忽略结尾斜杠）
function f_nameFromPath(localPath) {
  const trimmed = String(localPath).replace(/\/+$/, '');
  return trimmed.slice(trimmed.lastIndexOf('/') + 1);
}

// 私有：版本约束的 spec 记法（README「JS / TS 的默认行为」）：from: "X" 记 `from X`、
// "X"..<"Y" 范围记 `X..<Y`（记录实际出现的范围算子）、exact: "X" 记 `X`；branch / revision
// 本期按声明原文记录（未定记法形态，design 未覆盖项）；其他形态记空字符串。
function f_constraintSpec(body) {
  const from = f_stringArg(body, 'from');
  if (from !== null) return `from ${from}`;
  const exact = f_stringArg(body, 'exact');
  if (exact !== null) return exact;
  const range = body.match(/"((?:[^"\\]|\\.)*)"\s*(\.\.\.<|\.\.\.|\.\.<|\.\.)\s*"((?:[^"\\]|\\.)*)"/);
  if (range) return `${range[1]}${range[2]}${range[3]}`;
  const branch = f_stringArg(body, 'branch');
  if (branch !== null) return `branch: "${branch}"`;
  const revision = f_stringArg(body, 'revision');
  if (revision !== null) return `revision: "${revision}"`;
  return '';
}

// 私有：单个 .package 声明 → { name, spec, group }；推不出依赖名（无 url 也无 path）的声明
// 跳过。声明显式带 name: 实参时以它为准（仍在声明实参范围内）；远端 url 依赖按约束形态记
// spec，本地 path 依赖 spec 记空字符串。
function f_dependencyOfDeclaration(body) {
  const url = f_stringArg(body, 'url');
  const localPath = f_stringArg(body, 'path');
  let name;
  let spec;
  if (url !== null) {
    name = f_nameFromUrl(url);
    spec = f_constraintSpec(body);
  } else if (localPath !== null) {
    name = f_nameFromPath(localPath);
    spec = '';
  } else {
    return null;
  }
  const explicitName = f_stringArg(body, 'name');
  if (explicitName !== null) name = explicitName;
  if (!name) return null;
  return { name, spec, group: 'dependencies' };
}

// 内部导出：package-info 接口版本（栈目录契约，REQ-20261218-002 SPEC-04 口径；REQ-20261218-011 起模块导出统一 i_ 前缀）
export const i_version = 1;

// 内部导出：包名——Package 初始化器 name 实参；清单读不到、损坏（括号不配对）或没有 name 返回
// 空字符串
export function i_getName(projectRoot) {
  const scanned = f_parsedManifest(projectRoot);
  if (!scanned) return '';
  const open = scanned.masked.search(/\bPackage\s*\(/);
  if (open < 0) return '';
  const openParen = scanned.masked.indexOf('(', open);
  let depth = 0;
  let end = -1;
  for (let i = openParen; i < scanned.masked.length; i++) {
    if (scanned.masked[i] === '(') depth++;
    else if (scanned.masked[i] === ')') { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end < 0) return '';
  const m = scanned.noComments.slice(openParen + 1, end).match(/\bname\s*:\s*"((?:[^"\\]|\\.)*)"/);
  return m ? m[1] : '';
}

// 内部导出：版本号字符串——SwiftPM 清单没有版本字段，恒返回空字符串
export function i_getVersion() {
  return '';
}

// 内部导出：依赖声明清单 [{ name, spec, group }]——读 Package.swift 的 .package 声明，按声明
// 顺序返回，group 统一为 dependencies；清单读不到或损坏返回空数组
export function i_getDependencies(projectRoot) {
  const scanned = f_parsedManifest(projectRoot);
  const deps = [];
  if (!scanned) return deps;
  for (const body of f_declArgBodies(scanned.masked, scanned.noComments, '.package')) {
    const dep = f_dependencyOfDeclaration(body);
    if (dep) deps.push(dep);
  }
  return deps;
}

// 内部导出：把版本号写回包配置文件——SwiftPM 清单不支持写回（Package.swift 是 Swift 源码文件，
// 现有扫描没有写回能力，保格式写回无可靠方案），恒返回失败原因，不做任何写入
export function i_setVersion() {
  return { ok: false, reason: 'SwiftPM 清单不支持写回' };
}

// 内部导出：本栈 litenvi 库依赖名（栈常量，不读清单——清单缺失或损坏时照常返回固定名）
export function i_getLitenviDependency() {
  return 'litenvi-swift';
}

// 内部导出：本栈 lint 库依赖名（栈常量，不读清单）
export function i_getLintDependency() {
  return 'swiftlint';
}

// 内部导出：项目实际使用的 lint 配置文件——SwiftPM 项目没有 lint 配置文件约定，恒返回空字符串
export function i_getLintConfigFile() {
  return '';
}
