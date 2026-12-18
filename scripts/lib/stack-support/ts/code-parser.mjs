// REQ-20261218-004 TypeScript 栈 code-parser：测试源码的统一用例定位合同（SPEC-01 / SPEC-04）。
// 导出 i_version、i_locate(source, method)、i_listMethods(source)、i_extensions()、i_cases(source)
//（模块导出统一 i_ 前缀，REQ-20261218-011；lang-router.mjs 静态导入后在栈对象上装配为裸名方法）：
//   - extensions：TS 测试文件扩展名（.ts / .mts / .cts）；
//   - locate：官方 typescript 解析器 AST（License Apache-2.0，见条目 licenses.md），定位形态与
//     JS 一致（含 test()/it() 具名回调注册——interface / 类型标注 / import type 等 TS 语法不
//     报解析失败）；目标必须唯一，0 个报「未找到方法」、多个报「方法不唯一」；成功返回 ok 与
//     start / end 偏移（含可见注释清单 comments 供紧邻注释提取）；
//   - listMethods：具名 test()/it() 回调方法名（首参为字符串字面量；interface 不阻塞），解析
//     失败返回空清单；
//   - cases：用例清单（标题 + 方法名 + 调用原文），已确认用例保护的 TS 分派入口（SPEC-05）。
// 本文件是栈目录契约文件（lang-router.mjs 静态导入，调用方经路由取栈对象使用，不直接导入本
// 文件），保持无副作用、无文件访问。
import ts from 'typescript';

export const i_version = 1;

export function i_extensions() {
  return ['.ts', '.mts', '.cts'];
}

// test()/it() 调用形态判定（与 JS 侧同口径：直接调用 + skip / todo 修饰形式）。
function f_isTestCallee(expression) {
  if (ts.isIdentifier(expression)) return expression.text === 'test' || expression.text === 'it';
  if (ts.isPropertyAccessExpression(expression)) {
    return ts.isIdentifier(expression.expression) && ['test', 'it'].includes(expression.expression.text)
      && ['skip', 'todo'].includes(expression.name.text);
  }
  return false;
}

// 声明名取文本（标识符与字符串 / 数字字面量名；计算属性名与私有名不参与匹配，与 JS 侧口径一致）。
function f_nameText(name) {
  if (!name) return null;
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) return name.text;
  return null;
}

// 名字命中的声明形态归类（与 JS 栈 locate 的命中形态一致）：函数声明 / 类方法与访问器 →
// 'decl'；类属性 / 对象属性带函数值 → 'prop'；变量绑定函数 → 'var'。其余返回 null。
function f_declKind(node, method) {
  if ((ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)
    || ts.isGetAccessorDeclaration(node) || ts.isSetAccessorDeclaration(node))
    && !ts.isComputedPropertyName(node.name)
    && f_nameText(node.name) === method) return 'decl';
  if ((ts.isPropertyDeclaration(node) || ts.isPropertyAssignment(node))
    && !ts.isComputedPropertyName(node.name)
    && f_nameText(node.name) === method
    && node.initializer && (ts.isFunctionExpression(node.initializer) || ts.isArrowFunction(node.initializer))) return 'prop';
  if (ts.isVariableDeclaration(node)
    && f_nameText(node.name) === method
    && node.initializer && (ts.isFunctionExpression(node.initializer) || ts.isArrowFunction(node.initializer))) return 'var';
  return null;
}

// 首行截取（解析错误信息回传用）。
function f_firstLine(text) {
  const s = String(text ?? '');
  const cut = s.indexOf('\n');
  return cut === -1 ? s : s.slice(0, cut);
}

// 私有：解析为源文件对象；真实 TS 语法错误返回 null（调用方按解析失败处理，不猜测）。
function f_parseSource(source) {
  const sf = ts.createSourceFile('case.ts', String(source ?? ''), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  return (sf.parseDiagnostics || []).length ? null : sf;
}

// 私有：可见注释清单（方法起始前的 leading 与节点尾随 trailing，去重保序）。
function f_collectComments(sf) {
  const comments = [];
  const seen = new Set();
  const f_visit = (node) => {
    for (const range of ts.getLeadingCommentRanges(sf.text, node.getFullStart()) ?? []) {
      if (!seen.has(range.pos)) { seen.add(range.pos); comments.push({ start: range.pos, end: range.end }); }
    }
    for (const range of ts.getTrailingCommentRanges(sf.text, node.end) ?? []) {
      if (!seen.has(range.pos)) { seen.add(range.pos); comments.push({ start: range.pos, end: range.end }); }
    }
    ts.forEachChild(node, f_visit);
  };
  f_visit(sf);
  return comments;
}

// locate 主实现：唯一命中；test()/it() 注册形态返回首参字符串用例名并标记可运行。
// 返回 { ok, start, end, caseName, runnable, comments } 或 { ok:false, error }。
export function i_locate(source, method) {
  const sf = ts.createSourceFile('case.ts', String(source ?? ''), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const diagnostics = sf.parseDiagnostics || [];
  if (diagnostics.length) {
    return { ok: false, error: `源码解析失败：${f_firstLine(ts.flattenDiagnosticMessageText(diagnostics[0].messageText, '\n'))}` };
  }
  const comments = f_collectComments(sf);
  const found = [];
  const f_visit = (node) => {
    if (ts.isCallExpression(node) && f_isTestCallee(node.expression)) {
      const callback = node.arguments.find((a) => ts.isFunctionExpression(a) && a.name && a.name.text === method);
      if (callback) found.push({ node, kind: 'test' });
    }
    const kind = f_declKind(node, method);
    if (kind) found.push({ node, kind });
    ts.forEachChild(node, f_visit);
  };
  f_visit(sf);
  if (!found.length) return { ok: false, error: `未找到方法：${method}` };
  if (found.length > 1) return { ok: false, error: `方法不唯一：${method}（${found.length} 处）` };
  const { node, kind } = found[0];
  const start = node.getStart(sf);
  let end = node.end;
  if (kind === 'test' && source[end] === ';') end += 1;
  const first = kind === 'test' ? node.arguments[0] : null;
  const caseName = first && ts.isStringLiteralLike(first) && first.text.trim() ? first.text : null;
  return { ok: true, start, end, caseName, runnable: caseName != null, comments };
}

// 用例清单：test()/it() 及其修饰形式且首参为字符串字面量；回调具名时带方法名；text 为调用
// 原文切片（已确认用例保护的逐用例对照用，同一解析口径两侧一致）。解析失败（真实 TS 语法
// 错误）返回 ok:false，调用方按「无法按用例区分」处理，不猜测、不拦截。
export function i_cases(source) {
  const sf = f_parseSource(source);
  if (!sf) return { ok: false, cases: [] };
  const found = [];
  const f_visit = (node) => {
    if (ts.isCallExpression(node) && f_isTestCallee(node.expression)) {
      const first = node.arguments[0];
      if (first && ts.isStringLiteralLike(first) && first.text.trim()) {
        const callback = node.arguments.find((a) => ts.isFunctionExpression(a));
        found.push({ title: first.text, method: callback && callback.name ? callback.name.text : null, text: sf.text.slice(node.getStart(sf), node.end) });
      }
    }
    ts.forEachChild(node, f_visit);
  };
  f_visit(sf);
  return { ok: true, cases: found };
}

// 具名 test()/it() 回调方法名清单（首参为字符串字面量；interface 不阻塞）；解析失败返回空清单。
export function i_listMethods(source) {
  const parsed = i_cases(source);
  if (!parsed.ok) return []; // 解析失败：无法按用例区分，不猜测
  const methods = [];
  for (const c of parsed.cases) {
    if (c.method && !methods.includes(c.method)) methods.push(c.method);
  }
  return methods;
}
