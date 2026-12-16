// REQ-20261107-001 方法源码解析（code-ref 引用块的服务端合同层）。
// 输入 path（相对看板当前所选项目根）+ method + lang，返回当前源码中该方法的原文切片与
// 紧邻方法级注释；不执行、不导入目标模块。定位方式：
//   - JS：espree AST（函数声明 / 类方法与字段 / 对象方法与函数值属性 / 变量绑定函数 /
//     test()/it() 具名回调注册——注册形态返回实际用例名并标记可运行）；
//   - TypeScript（REQ-20261216-009）：官方 typescript 解析器 AST（依赖引入，License Apache-2.0，
//     见条目 licenses.md），定位形态与 JS 一致（含 .ts 文件里 test()/it() 具名回调注册——
//     interface / 类型标注 / import type 等 TS 语法不再报解析失败）；引用块仍用 code-ref-js
//     围栏（lang 'js'），按扩展名 .ts 分派到 TS 解析；
//   - Java / Swift：注释与字符串感知的结构掩码扫描 + 括号深度配对（无白名单内 npm 解析器可用，
//     自研结构扫描；Swift 块注释支持嵌套、三引号字符串按整体跳过）。
// 目标必须唯一：0 个报「未找到方法」、多个报「方法不唯一」，不任取第一处；歧义与缺失只影响
// 当前引用块（调用方按块展示错误），不抛异常。
import { parse as espreeParse } from 'espree';
import ts from 'typescript';
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';

const LANG_EXTS = { js: ['.js', '.mjs', '.cjs', '.ts'], java: ['.java'], swift: ['.swift'] };
const MAX_BYTES = 2 * 1024 * 1024;

// 方法引用解析主入口。恒返回结果对象（ok + 载荷 / ok:false + error），不抛异常。
export function i_resolveCaseRef({ root, path: rel, method, lang }) {
  if (!LANG_EXTS[lang]) return { ok: false, error: `不支持的语言：${lang}` };
  if (typeof rel !== 'string' || !rel.trim()) return { ok: false, error: 'path 必须是非空字符串' };
  if (typeof method !== 'string' || !method.trim()) return { ok: false, error: 'method 必须是非空字符串' };
  const rootPrefix = root.endsWith(path.sep) ? root : root + path.sep;
  const abs = path.resolve(root, rel);
  if (!(abs + path.sep).startsWith(rootPrefix)) return { ok: false, error: `路径越出项目根：${rel}` };
  let source = null;
  try {
    const st = fs.statSync(abs);
    if (!st.isFile()) return { ok: false, error: `不是常规文件：${rel}` };
    if (st.size > MAX_BYTES) return { ok: false, error: `文件超过 2MB 上限：${rel}` };
    source = fs.readFileSync(abs, 'utf8');
  } catch (readError) {
    if (readError.code === 'EACCES') return { ok: false, error: `文件不可读：${rel}` };
    return { ok: false, error: `未找到文件：${rel}` };
  }
  const ext = path.extname(abs).toLowerCase();
  if (!LANG_EXTS[lang].includes(ext)) return { ok: false, error: `扩展名与语言不符：${rel}（${lang}）` };
  const parsed = lang === 'js'
    ? (ext === '.ts' ? f_resolveTs(source, method) : f_resolveJs(source, method))
    : f_resolveStructured(source, method, lang);
  if (parsed.error) return { ok: false, error: parsed.error };
  const comment = f_adjacentComment(source, parsed.comments, parsed.start);
  const methodText = source.slice(parsed.start, parsed.end);
  const code = comment ? source.slice(comment.start, comment.end) + '\n' + methodText : methodText;
  return { ok: true, lang, path: rel, method, caseName: parsed.caseName ?? null, runnable: parsed.runnable === true, code };
}

// 内部：包内协作——从用例文档原文提取 code-ref-js 围栏引用（JSON 的 path/method 字段）。
// 坏块（JSON 解析失败、缺 path）整块跳过；同一引用保序返回、不在此去重（文件级去重与
// 引用级去重口径不同，由调用方按用途选择）。覆盖率运行范围与检视用例总数共用同一解析。
export function i_codeRefJsBlocks(text) {
  const refs = [];
  for (const m of String(text ?? '').matchAll(/```code-ref-js[ \t]*\n([\s\S]*?)```/g)) {
    let ref = null;
    try { ref = JSON.parse(m[1]); } catch { continue; }
    if (!ref || typeof ref !== 'object' || Array.isArray(ref)) continue;
    if (typeof ref.path !== 'string' || !ref.path.trim()) continue;
    refs.push({ path: ref.path, method: typeof ref.method === 'string' ? ref.method : '' });
  }
  return refs;
}

// 内部：包内协作——登记引用逐条解析为当前源码中的测试用例（BUG-20261126-001 统一口径的
// 唯一事实源）：同一（文件，方法）引用去重后逐一经 i_resolveCaseRef 解析当前工作区源码；
// 解析到具名 test()/it() 注册（runnable 且有用例名）的记入 cases，其余（文件缺失 / 方法
// 不存在或不唯一 / 解析失败 / 缺 method / 非 Node 用例形态）连同原因记入 invalid，由
// 报告向读者注明。覆盖率用例统计与检视用例总数共用，保证两处数字同一口径。
export function i_resolveRegisteredCases({ root, refs }) {
  const seen = new Set();
  const cases = [];
  const invalid = [];
  for (const ref of Array.isArray(refs) ? refs : []) {
    const key = `${ref.path}\u0000${ref.method}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const resolved = ref.method
      ? i_resolveCaseRef({ root, path: ref.path, method: ref.method, lang: 'js' })
      : { ok: false, error: '引用缺少 method 字段' };
    if (resolved.ok && resolved.runnable && resolved.caseName) {
      cases.push({ path: ref.path, method: ref.method, caseName: resolved.caseName });
    } else {
      invalid.push({
        path: ref.path,
        method: ref.method,
        error: resolved.ok ? '方法无法对应到 Node 测试用例（缺少具名 test()/it() 注册）' : resolved.error,
      });
    }
  }
  return { cases, invalid };
}

// 内部：包内协作——Swift 测试文件里的用例方法名清单（登记检查用，REQ-20261215-002）：
// 注释与字符串掩码后扫描 func 声明；方法名以 test 开头（XCTest 与 Swift Testing 惯例），
// 或紧邻上一非空行以 @Test 属性开头。辅助方法不列为用例；同一方法只出现一次。
export function i_swiftTestMethods(source) {
  const masked = f_maskStructure(String(source ?? ''), [], 'swift');
  const lines = masked.split('\n');
  const methods = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /\bfunc\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/.exec(lines[i]);
    if (!m) continue;
    const name = m[1];
    let isTest = /^test/.test(name);
    if (!isTest) {
      for (let j = i - 1; j >= 0 && i - j <= 4; j--) {
        const prev = lines[j].trim();
        if (!prev) continue;
        if (prev.startsWith('@Test')) isTest = true;
        break;
      }
    }
    if (isTest && !methods.includes(name)) methods.push(name);
  }
  return methods;
}

// Swift 声明关键字（public 之后的定位目标）；class / operator 可兼作修饰符
//（class func / class var / operator func），由 f_swiftDeclAt 向后看一位消歧。
const f_SWIFT_DECL_KEYWORDS = new Set(['func', 'init', 'deinit', 'subscript', 'operator', 'struct', 'class', 'enum', 'protocol', 'actor', 'extension', 'typealias', 'associatedtype', 'var', 'let']);
const f_SWIFT_DECL_WORD_RE = /\b(?:func|init|deinit|subscript|struct|class|enum|protocol|actor|extension|typealias|associatedtype|var|let|operator)\b/g;

// 内部：public 声明起点解析——在 public 所在行内跳过修饰符记号（private(set) 等括号组一并
// 跳过）定位声明关键字与名字；class / operator 后随声明关键字时按修饰符处理。无名字可取
//（如操作符声明）返回 null。返回 { name, bodyOpen }：bodyOpen 为声明体开括号下标（带体声明），
// 无体声明（存储属性等）为 -1。
function f_swiftDeclAt(text, publicStart, lineEnd) {
  const words = [];
  let i = publicStart + 'public'.length;
  const line = text.slice(0, lineEnd);
  while (i < lineEnd) {
    while (i < lineEnd && /\s/.test(text[i])) i++;
    if (i >= lineEnd) break;
    if (text[i] === '(') {
      const close = f_matchPair(line, i, '(', ')');
      if (close === -1) break;
      i = close + 1;
      continue;
    }
    const w = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(text.slice(i, lineEnd));
    if (!w) break;
    words.push({ w: w[0], at: i });
    i += w[0].length;
  }
  const k = words.findIndex((x) => f_SWIFT_DECL_KEYWORDS.has(x.w));
  if (k === -1) return null;
  let ki = k;
  while (ki + 1 < words.length && (words[ki].w === 'class' || words[ki].w === 'operator') && f_SWIFT_DECL_KEYWORDS.has(words[ki + 1].w)) ki++;
  const keyword = words[ki].w;
  let name = null;
  let nameAt = -1;
  if (keyword === 'init' || keyword === 'deinit' || keyword === 'subscript') {
    name = keyword;
    nameAt = words[ki].at;
  } else {
    const next = words[ki + 1];
    if (next && !f_SWIFT_DECL_KEYWORDS.has(next.w)) { name = next.w; nameAt = next.at; }
  }
  if (!name) return null;
  // 带体声明：签名区自名字后按 f_skipSignature 白名单字符走到 `{`（以下一个声明关键字为界，
  // 协议方法等无体声明不会吞并后续声明的花括号体）；走不到 `{` 按无体声明处理（片段截到行尾）。
  const sigFrom = nameAt + name.length;
  f_SWIFT_DECL_WORD_RE.lastIndex = sigFrom;
  const nextDecl = f_SWIFT_DECL_WORD_RE.exec(text);
  const limit = nextDecl ? nextDecl.index : text.length;
  const bodyOpen = f_skipSignature(text.slice(0, limit), sigFrom, true);
  return { name, bodyOpen };
}

// 内部：包内协作——Swift 源码的 public 声明面（检视报告公开接口对比用，BUG-20261215-020）：
// 注释与字符串掩码后扫 public 声明（类型与成员声明逐个计入），返回声明名 → 声明片段的映射。
// 片段自 public 起到声明体闭花括号（带体声明），无体声明截到所在行尾——同名声明前后片段
// 对比判定「修改」，口径与 JS 导出面一致（掩码等长，片段下标在原文对齐）；同一名字只保
// 第一处（重载与 JS 导出名同口径）。扫描异常按空声明面处理（显式预期失败，不阻塞调用方）。
export function i_swiftPublicDeclarations(source) {
  const out = new Map();
  try {
    const text = f_maskStructure(String(source ?? ''), [], 'swift');
    const re = /\bpublic\b/g;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const lineEndRaw = text.indexOf('\n', m.index);
      const lineEnd = lineEndRaw === -1 ? text.length : lineEndRaw;
      const decl = f_swiftDeclAt(text, m.index, lineEnd);
      if (!decl) continue;
      let end = -1;
      if (decl.bodyOpen !== -1) {
        const bodyClose = f_matchPair(text, decl.bodyOpen, '{', '}');
        if (bodyClose !== -1) end = bodyClose + 1;
      }
      if (end === -1) end = lineEnd;
      if (!out.has(decl.name)) out.set(decl.name, text.slice(m.index, end));
    }
  } catch (error) {
    out.clear(); // 显式预期失败：内容异常按空声明面处理，不阻塞报告生成
  }
  return out;
}

// ---------- JS（espree AST） ----------

function f_resolveJs(source, method) {
  let ast = null;
  try {
    ast = espreeParse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true, loc: true, comment: true });
  } catch (e) {
    return { error: `源码解析失败：${f_firstLine(e && e.message)}` };
  }
  const comments = ast.comments.map((c) => ({ start: c.range[0], end: c.range[1] }));
  const found = [];
  f_walkAstNodes(ast, (node) => {
    if (node.type === 'FunctionDeclaration' && node.id && node.id.name === method) {
      found.push({ node, kind: 'decl' });
      return;
    }
    if ((node.type === 'MethodDefinition' || node.type === 'PropertyDefinition') && !node.computed && f_keyName(node.key) === method) {
      found.push({ node, kind: 'method' });
      return;
    }
    if ((node.type === 'Property' || node.type === 'PropertyDefinition') && !node.computed && f_keyName(node.key) === method
      && (node.method === true || f_isFunction(node.value))) {
      found.push({ node, kind: 'prop' });
      return;
    }
    if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && node.id.name === method && f_isFunction(node.init)) {
      found.push({ node, kind: 'var' });
      return;
    }
    if (node.type === 'CallExpression' && ((node.callee.type === 'Identifier' && ['test', 'it'].includes(node.callee.name))
      || (node.callee.type === 'MemberExpression' && ['test', 'it'].includes(node.callee.object.name) && ['skip', 'todo'].includes(node.callee.property.name)))) {
      const fn = node.arguments.find((a) => f_isFunction(a) && a.id && a.id.name === method);
      if (fn) found.push({ node, kind: 'test' });
    }
  });
  if (!found.length) return { error: `未找到方法：${method}` };
  if (found.length > 1) return { error: `方法不唯一：${method}（${found.length} 处）` };
  const { node, kind } = found[0];
  const i_start = node.range[0];
  let end = node.range[1];
  if (kind === 'test' && source[end] === ';') end += 1;
  const first = kind === 'test' ? node.arguments[0] : null;
  const caseName = first && first.type === 'Literal' && typeof first.value === 'string' && first.value.trim() ? first.value : null;
  return { start: i_start, end, comments, caseName, runnable: caseName != null };
}

function f_isFunction(node) {
  return !!node && (node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression');
}

function f_keyName(key) {
  if (key.type === 'Identifier') return key.name;
  if (key.type === 'Literal') return String(key.value);
  return null;
}

// 递归遍历 AST 节点（loc/range/regex 等元属性不入访，visit 按节点分发）。公开纯函数：
// 生产解析与测试（合成节点覆盖防御分支）共用同一实现。
function f_walkAstNodes(node, visit) {
  visit(node);
  for (const key of Object.keys(node)) {
    if (key === 'loc' || key === 'range' || key === 'regex') continue;
    const value = node[key];
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item && typeof item.type === 'string') f_walkAstNodes(item, visit);
      }
    } else if (value && typeof value.type === 'string') {
      f_walkAstNodes(value, visit);
    }
  }
}

// 首行截取（解析错误信息回传用）。公开纯函数。
function f_firstLine(text) {
  const s = String(text ?? '');
  const cut = s.indexOf('\n');
  return cut === -1 ? s : s.slice(0, cut);
}

// ---------- TypeScript（官方 typescript 解析器 AST，REQ-20261216-009） ----------

// 内部：包内协作——TypeScript 测试文件里的具名用例清单（登记检查用，与 f_casesOf 同一口径）：
// test()/it() 及其修饰形式（test.skip / test.todo）且首参为字符串字面量；回调具名时带回方法名。
// 解析失败（真实 TS 语法错误）返回 ok:false，调用方按「无法按用例区分」处理，不猜测、不拦截。
export function i_tsTestCases(source) {
  const sf = ts.createSourceFile('case.ts', String(source ?? ''), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  if ((sf.parseDiagnostics || []).length) return { ok: false, cases: [] };
  const cases = [];
  const f_visit = (node) => {
    if (ts.isCallExpression(node) && f_tsIsTestCallee(node.expression)) {
      const first = node.arguments[0];
      if (first && ts.isStringLiteralLike(first) && first.text.trim()) {
        const callback = node.arguments.find((a) => ts.isFunctionExpression(a));
        cases.push({ title: first.text, method: callback && callback.name ? callback.name.text : null });
      }
    }
    ts.forEachChild(node, f_visit);
  };
  f_visit(sf);
  return { ok: true, cases };
}

// 私有：test()/it() 调用形态判定（与 JS 侧同口径：直接调用 + skip / todo 修饰形式）。
function f_tsIsTestCallee(expression) {
  if (ts.isIdentifier(expression)) return expression.text === 'test' || expression.text === 'it';
  if (ts.isPropertyAccessExpression(expression)) {
    return ts.isIdentifier(expression.expression) && ['test', 'it'].includes(expression.expression.text)
      && ['skip', 'todo'].includes(expression.name.text);
  }
  return false;
}

// 私有：声明名取文本（标识符与字符串 / 数字字面量名；计算属性名与私有名不参与匹配，
// 与 JS 侧 f_keyName 口径一致）。
function f_tsNameText(name) {
  if (!name) return null;
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) return name.text;
  return null;
}

// 私有：名字命中的声明形态归类（与 JS 侧 f_resolveJs 的 found kinds 一致）：函数声明 / 类方法
// 与访问器 → 'decl'；类属性 / 对象属性带函数值 → 'prop'；变量绑定函数 → 'var'。其余返回 null。
function f_tsDeclKind(node, method) {
  if ((ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)
    || ts.isGetAccessorDeclaration(node) || ts.isSetAccessorDeclaration(node))
    && !ts.isComputedPropertyName(node.name)
    && f_tsNameText(node.name) === method) return 'decl';
  if ((ts.isPropertyDeclaration(node) || ts.isPropertyAssignment(node))
    && !ts.isComputedPropertyName(node.name)
    && f_tsNameText(node.name) === method
    && node.initializer && (ts.isFunctionExpression(node.initializer) || ts.isArrowFunction(node.initializer))) return 'prop';
  if (ts.isVariableDeclaration(node)
    && f_tsNameText(node.name) === method
    && node.initializer && (ts.isFunctionExpression(node.initializer) || ts.isArrowFunction(node.initializer))) return 'var';
  return null;
}

// 私有：TypeScript 方法源码解析（i_resolveCaseRef 的 .ts 分派）。解析形态与定位语义同
// f_resolveJs：唯一命中；test()/it() 注册形态返回首参字符串用例名并标记可运行；返回
// start / end 偏移与可见注释（紧邻注释提取共用），解析失败与未命中 / 不唯一返回 error。
function f_resolveTs(source, method) {
  const sf = ts.createSourceFile('case.ts', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const diagnostics = sf.parseDiagnostics || [];
  if (diagnostics.length) {
    return { error: `源码解析失败：${f_firstLine(ts.flattenDiagnosticMessageText(diagnostics[0].messageText, '\n'))}` };
  }
  const comments = [];
  const seen = new Set();
  const f_collect = (node) => {
    for (const range of ts.getLeadingCommentRanges(sf.text, node.getFullStart()) ?? []) {
      if (!seen.has(range.pos)) { seen.add(range.pos); comments.push({ start: range.pos, end: range.end }); }
    }
    for (const range of ts.getTrailingCommentRanges(sf.text, node.end) ?? []) {
      if (!seen.has(range.pos)) { seen.add(range.pos); comments.push({ start: range.pos, end: range.end }); }
    }
  };
  const found = [];
  const f_visit = (node) => {
    f_collect(node);
    if (ts.isCallExpression(node) && f_tsIsTestCallee(node.expression)) {
      const callback = node.arguments.find((a) => ts.isFunctionExpression(a) && a.name && a.name.text === method);
      if (callback) found.push({ node, kind: 'test' });
    }
    const kind = f_tsDeclKind(node, method);
    if (kind) found.push({ node, kind });
    ts.forEachChild(node, f_visit);
  };
  f_visit(sf);
  if (!found.length) return { error: `未找到方法：${method}` };
  if (found.length > 1) return { error: `方法不唯一：${method}（${found.length} 处）` };
  const { node, kind } = found[0];
  const i_start = node.getStart(sf);
  let end = node.end;
  if (kind === 'test' && source[end] === ';') end += 1;
  const first = kind === 'test' ? node.arguments[0] : null;
  const caseName = first && ts.isStringLiteralLike(first) && first.text.trim() ? first.text : null;
  return { start: i_start, end, comments, caseName, runnable: caseName != null };
}

// ---------- Java / Swift（结构掩码扫描） ----------

function f_resolveStructured(source, method, lang) {
  const comments = [];
  const masked = f_maskStructure(source, comments, lang);
  const found = f_scanDeclarations(masked, method, lang === 'swift');
  if (!found.length) return { error: `未找到方法：${method}` };
  if (found.length > 1) return { error: `方法不唯一：${method}（${found.length} 处）` };
  return { start: found[0].start, end: found[0].end, comments, caseName: null, runnable: false };
}

// 注释与字符串按等长掩码（换行保留）：掩码文本上的标识符/括号/花括号扫描不再受字面量干扰。
function f_maskStructure(source, comments, lang) {
  const out = source.split('');
  const isSwift = lang === 'swift';
  const n = source.length;
  let i = 0;
  while (i < n) {
    const ch = source[i];
    if (ch === '/' && source[i + 1] === '/') {
      const i_start = i;
      while (i < n && source[i] !== '\n') { out[i] = ' '; i++; }
      comments.push({ start: i_start, end: i });
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      const i_start = i;
      let depth = 0;
      while (i < n) {
        if (isSwift && source[i] === '/' && source[i + 1] === '*') { out[i] = ' '; out[i + 1] = ' '; depth++; i += 2; continue; }
        if (source[i] === '*' && source[i + 1] === '/') {
          out[i] = ' ';
          out[i + 1] = ' ';
          i += 2;
          depth--;
          if (depth <= 0) break;
          continue;
        }
        if (source[i] !== '\n') out[i] = ' ';
        i++;
      }
      comments.push({ start: i_start, end: Math.min(i, n) });
      continue;
    }
    if (ch === '"' || (!isSwift && ch === "'")) {
      const triple = isSwift && source.startsWith('"""', i);
      const quote = triple ? '"""' : ch;
      i += quote.length;
      while (i < n) {
        if (source[i] === '\\') { out[i] = ' '; if (i + 1 < n && source[i + 1] !== '\n') out[i + 1] = ' '; i += 2; continue; }
        if (source.startsWith(quote, i)) { for (let k = 0; k < quote.length; k++) out[i + k] = ' '; i += quote.length; break; }
        if (source[i] !== '\n') out[i] = ' ';
        i++;
      }
      continue;
    }
    i++;
  }
  return out.join('');
}

// 掩码文本上的方法声明定位：Swift 以 func 关键字引导；Java 以名称 + 括号形态定位
//（排除成员调用 new Foo( / Foo::bar / obj.bar），括号配对后要求签名字符后紧跟方法体花括号。
function f_scanDeclarations(masked, method, isSwift) {
  const found = [];
  const re = isSwift ? /func\s+([A-Za-z_$][A-Za-z0-9_$]*)/g : /([A-Za-z_$][A-Za-z0-9_$]*)[ \t]*\(/g;
  for (let m = re.exec(masked); m; m = re.exec(masked)) {
    if (m[1] !== method) continue;
    if (!isSwift) {
      const prev = masked[m.index - 1];
      if (prev === '.' || prev === ':') continue;
      if (f_prevWord(masked, m.index) === 'new') continue;
    }
    const open = isSwift ? masked.indexOf('(', re.lastIndex) : m.index + m[0].length - 1;
    if (open === -1) continue;
    const closeParen = f_matchPair(masked, open, '(', ')');
    if (closeParen === -1) continue;
    const bodyOpen = f_skipSignature(masked, closeParen + 1, isSwift);
    if (bodyOpen === -1) continue;
    const bodyClose = f_matchPair(masked, bodyOpen, '{', '}');
    if (bodyClose === -1) continue;
    found.push({ start: masked.lastIndexOf('\n', m.index - 1) + 1, end: bodyClose + 1 });
  }
  return found;
}

// 名称前的上一个非空词（new Foo( 归因用）：无则返回空串。
function f_prevWord(text, index) {
  let end = index;
  while (end > 0 && /\s/.test(text[end - 1])) end--;
  const i_start = end - 1;
  if (i_start < 0 || !/[A-Za-z0-9_$]/.test(text[i_start])) return '';
  let begin = i_start;
  while (begin > 0 && /[A-Za-z0-9_$]/.test(text[begin - 1])) begin--;
  return text.slice(begin, end);
}

// 闭括号与参数列表之间的签名区跳过：仅允许空白与类型表达字符，其余（如 `;`、其他语句）拒绝。
function f_skipSignature(text, from, isSwift) {
  const allowed = isSwift ? /[A-Za-z0-9_$<>,.?&:[\]()\- \t\r\n]/ : /[A-Za-z0-9_$.,&<[\] \t\r\n]/;
  let i = from;
  while (i < text.length) {
    const c = text[i];
    if (c === '{') return i;
    if (!allowed.test(c)) return -1;
    i++;
  }
  return -1;
}

// 从开符号起做深度配对，返回匹配闭符号下标；不配对返回 -1。
function f_matchPair(text, openIndex, openCh, closeCh) {
  let depth = 0;
  for (let i = openIndex; i < text.length; i++) {
    if (text[i] === openCh) depth++;
    else if (text[i] === closeCh) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

// ---------- 紧邻注释 ----------

// 紧邻方法级注释：结束行恰为方法起始行前一行、且注释起始行行首仅空白的最后一条注释；无则 null。
function f_adjacentComment(source, comments, i_start) {
  const index = f_lineIndex(source);
  const startLine = f_lineOf(index, i_start);
  let best = null;
  for (const c of comments) {
    if (f_lineOf(index, c.end) !== startLine - 1) continue;
    const lineStartOffset = index[f_lineOf(index, c.start)];
    if (source.slice(lineStartOffset, c.start).trim() !== '') continue;
    best = c;
  }
  return best;
}

function f_lineIndex(source) {
  const index = [0];
  for (let i = 0; i < source.length; i++) {
    if (source[i] === '\n') index.push(i + 1);
  }
  return index;
}

function f_lineOf(index, offset) {
  let low = 0;
  let high = index.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (index[mid] <= offset) low = mid;
    else high = mid - 1;
  }
  return low;
}
