// REQ-20261107-001 方法源码解析（code-ref 引用块的服务端合同层）。
// 输入 path（相对看板当前所选项目根）+ method + lang，返回当前源码中该方法的原文切片与
// 紧邻方法级注释；不执行、不导入目标模块。定位方式按文件扩展名分派到栈目录的 code-parser
//（REQ-20261218-004：scripts/lib/stack-support/<lang>/code-parser.mjs，经 lang-router 静态
// 路由取栈对象；SPEC-05 现有调用方改走栈解析）：
//   - JS 栈（.js/.mjs/.cjs）：espree AST；
//   - TS 栈（.ts/.mts/.cts）：官方 typescript 解析器 AST（依赖引入，License Apache-2.0，见
//     条目 licenses.md）；
//   - Swift 栈（.swift）：注释与字符串感知的结构掩码扫描（Swift 块注释支持嵌套、三引号字符
//     串按整体跳过）；
//   - Java（前端本地豁免语言，栈清单暂无 Java parser，SPEC-02）：结构掩码扫描兜底，仅展示。
// 兼容口径（SPEC-06）：旧 code-ref-js 围栏指向 .ts 文件继续有效——按扩展名分派到 TS 解析。
// 目标必须唯一：0 个报「未找到方法」、多个报「方法不唯一」，不任取第一处；歧义与缺失只影响
// 当前引用块（调用方按块展示错误），不抛异常。
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import { i_stackOf, i_stackLanguagePattern } from './stack-support/lang-router.mjs';
import { i_maskStructure, i_scanDeclarations, i_matchPair, i_skipSignature, i_adjacentComment } from './code-scan.mjs';

const MAX_BYTES = 2 * 1024 * 1024;
// 前端本地豁免语言（SPEC-02）：栈清单未包含 Java parser 时，已有 code-ref-java 围栏保留现有
// 展示卡片与反馈（结构扫描兜底），不退回普通 Markdown 代码块。
const f_LOCAL_EXEMPT_LANGS = new Set(['java']);
const f_LOCAL_EXEMPT_EXTS = { java: ['.java'] };

// 方法引用解析主入口。恒返回结果对象（ok + 载荷 / ok:false + error），不抛异常。
export function i_resolveCaseRef({ root, path: rel, method, lang }) {
  const langStack = i_stackOf(lang);
  const langParser = langStack ? langStack['code-parser'] : null;
  if (!langParser && !f_LOCAL_EXEMPT_LANGS.has(lang)) return { ok: false, error: `不支持的语言：${lang}` };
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
  const tsParser = i_stackOf('ts')['code-parser'];
  const langExts = langParser ? langParser.extensions() : [];
  // SPEC-06 兼容：旧 js 围栏指向 .ts 文件继续有效（按扩展名分派到 TS 解析），不要求迁移。
  const legacyExts = lang === 'js' ? tsParser.extensions() : [];
  const exemptExts = f_LOCAL_EXEMPT_EXTS[lang] || [];
  if (!langExts.includes(ext) && !legacyExts.includes(ext) && !exemptExts.includes(ext)) return { ok: false, error: `扩展名与语言不符：${rel}（${lang}）` };
  const parseLang = tsParser.extensions().includes(ext) ? 'ts' : lang;
  let parsed;
  const parseStack = i_stackOf(parseLang);
  const parseParser = parseStack ? parseStack['code-parser'] : null;
  if (parseLang === 'ts') parsed = tsParser.locate(source, method);
  else if (parseParser) parsed = parseParser.locate(source, method);
  else parsed = f_resolveStructured(source, method, parseLang); // 豁免语言（java）走结构扫描兜底
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const comment = i_adjacentComment(source, parsed.comments || [], parsed.start);
  const methodText = source.slice(parsed.start, parsed.end);
  const code = comment ? source.slice(comment.start, comment.end) + '\n' + methodText : methodText;
  return { ok: true, lang, path: rel, method, caseName: parsed.caseName ?? null, runnable: parsed.runnable === true, code };
}

// 内部：包内协作——从用例文档原文提取 code-ref-<语言> 围栏引用（JSON 的 path/method 字段，
// lang 为围栏语言；语言清单取自栈目录，不再各写一份，SPEC-02）。坏块（JSON 解析失败、缺 path）
// 整块跳过；同一引用保序返回、不在此去重（文件级去重与引用级去重口径不同，由调用方按用途
// 选择）。覆盖率运行范围与检视用例总数共用同一解析。
// 内部（BUG-20261226-004）：写法不合规的引用块的拦截文案——raw 为围栏内原文，index 为它在用例
// 文档里的序号（从 0 起），docName 为用例文档文件名。不是合法 JSON、不是对象、或 path / method
// 缺失或为空时返回一行点名文案（文档、第几个引用块、块内原文首行、原因与正确写法），写法合规
// 返回 null。上报 / 回执的用例登记检查与分析回执的引用核验共用同一份文案。
export function i_badCodeRefLine(docName, index, raw) {
  let ref = null;
  let problem = null;
  try {
    ref = JSON.parse(raw);
  } catch (error) {
    problem = '不是合法 JSON';
  }
  if (!problem && (!ref || typeof ref !== 'object' || Array.isArray(ref))) problem = '不是一个 JSON 对象';
  if (!problem && (typeof ref.path !== 'string' || !ref.path.trim())) problem = '缺少 "path" 字段或它不是非空字符串';
  if (!problem && (typeof ref.method !== 'string' || !ref.method.trim())) problem = '缺少 "method" 字段或它不是非空字符串';
  if (!problem) return null;
  const firstLine = String(raw ?? '').split(/\r?\n/).map((l) => l.trim()).find(Boolean) || '(空)';
  return `${docName} · 引用块 ${index + 1}：写法不合规（${problem}）。块内原文首行：${firstLine}`
    + '。正确写法（键与值都加双引号的 JSON，含 "path" 与 "method"）：'
    + '{"path": "scripts/tests/示例.test.mjs", "method": "test示例用例"}';
}

export function i_codeRefJsBlocks(text) {
  const refs = [];
  const fenceRe = new RegExp(`\`\`\`code-ref-(${i_stackLanguagePattern()})[ \\t]*\\r?\\n([\\s\\S]*?)\`\`\``, 'g');
  for (const m of String(text ?? '').matchAll(fenceRe)) {
    let ref = null;
    try { ref = JSON.parse(m[2]); } catch { continue; }
    if (!ref || typeof ref !== 'object' || Array.isArray(ref)) continue;
    if (typeof ref.path !== 'string' || !ref.path.trim()) continue;
    refs.push({ path: ref.path, method: typeof ref.method === 'string' ? ref.method : '', lang: m[1] });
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
    const lang = ref.lang === 'swift' ? 'swift' : (ref.lang || 'js');
    const resolved = ref.method
      ? i_resolveCaseRef({ root, path: ref.path, method: ref.method, lang })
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
// 方法名以 test 开头（XCTest 与 Swift Testing 惯例），或紧邻上一非空行以 @Test 属性开头。
// 辅助方法不列为用例；同一方法只出现一次。实现委托 Swift 栈 code-parser（SPEC-05）。
export function i_swiftTestMethods(source) {
  return i_stackOf('swift')['code-parser'].listMethods(source);
}

// 内部：包内协作——TypeScript 测试文件里的具名用例清单（登记检查用，与具名注册同一口径）：
// test()/it() 及其修饰形式（test.skip / test.todo）且首参为字符串字面量；回调具名时带回方法名。
// 解析失败（真实 TS 语法错误）返回 ok:false，调用方按「无法按用例区分」处理，不猜测、不拦截。
// 实现委托 TS 栈 code-parser（SPEC-05）。
export function i_tsTestCases(source) {
  const parsed = i_stackOf('ts')['code-parser'].cases(source);
  return { ok: parsed.ok, cases: parsed.ok ? parsed.cases.map((c) => ({ title: c.title, method: c.method })) : [] };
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
      const close = i_matchPair(line, i, '(', ')');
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
  // 带体声明：签名区自名字后按 i_skipSignature 白名单字符走到 `{`（以下一个声明关键字为界，
  // 协议方法等无体声明不会吞并后续声明的花括号体）；走不到 `{` 按无体声明处理（片段截到行尾）。
  const sigFrom = nameAt + name.length;
  f_SWIFT_DECL_WORD_RE.lastIndex = sigFrom;
  const nextDecl = f_SWIFT_DECL_WORD_RE.exec(text);
  const limit = nextDecl ? nextDecl.index : text.length;
  const bodyOpen = i_skipSignature(text.slice(0, limit), sigFrom, true);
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
    const text = i_maskStructure(String(source ?? ''), [], 'swift');
    const re = /\bpublic\b/g;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const lineEndRaw = text.indexOf('\n', m.index);
      const lineEnd = lineEndRaw === -1 ? text.length : lineEndRaw;
      const decl = f_swiftDeclAt(text, m.index, lineEnd);
      if (!decl) continue;
      let end = -1;
      if (decl.bodyOpen !== -1) {
        const bodyClose = i_matchPair(text, decl.bodyOpen, '{', '}');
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

// ---------- Java（结构掩码扫描兜底，前端本地豁免语言） ----------

function f_resolveStructured(source, method, lang) {
  const comments = [];
  const masked = i_maskStructure(source, comments, lang);
  const found = i_scanDeclarations(masked, method, lang === 'swift');
  if (!found.length) return { ok: false, error: `未找到方法：${method}` };
  if (found.length > 1) return { ok: false, error: `方法不唯一：${method}（${found.length} 处）` };
  return { ok: true, start: found[0].start, end: found[0].end, caseName: null, runnable: false, comments };
}
