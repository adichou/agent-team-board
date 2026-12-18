// REQ-20261218-004 JS 栈 code-parser：测试源码的统一用例定位合同（SPEC-01）。
// 导出 i_version、i_locate(source, method)、i_listMethods(source)、i_extensions()（模块导出统一
// i_ 前缀，REQ-20261218-011；lang-router.mjs 静态导入后在栈对象上装配为裸名方法）：
//   - extensions：JS 测试文件扩展名（.js / .mjs / .cjs）；
//   - locate：espree AST 解析（函数声明 / 类方法与字段 / 对象方法与函数值属性 / 变量绑定函数 /
//     test()/it() 具名回调注册——注册形态返回实际用例名并标记可运行）；目标必须唯一，0 个报
//     「未找到方法」、多个报「方法不唯一」，不任取第一处；成功返回 ok 与 start / end 偏移
//     （原文切片下标，含可见注释清单 comments 供紧邻注释提取）；
//   - listMethods：源码里全部具名 test()/it() 回调方法名（含 skip / todo 修饰形式），辅助函数
//     不列入；解析失败返回空清单（调用方按「无法按用例区分」处理）。
// 本文件是栈目录契约文件（lang-router.mjs 静态导入，调用方经路由取栈对象使用，不直接导入本
// 文件），保持无副作用、无文件访问。
import { parse as espreeParse } from 'espree';

export const i_version = 1;

export function i_extensions() {
  return ['.js', '.mjs', '.cjs'];
}

// locate 主实现：与 case-source 的 JS 解析同一形态（唯一命中；test()/it() 注册形态返回首参
// 字符串用例名并标记可运行）。返回 { ok, start, end, caseName, runnable, comments } 或
// { ok:false, error }。
export function i_locate(source, method) {
  let ast = null;
  try {
    ast = espreeParse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true, loc: true, comment: true });
  } catch (e) {
    return { ok: false, error: `源码解析失败：${f_firstLine(e && e.message)}` };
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
  if (!found.length) return { ok: false, error: `未找到方法：${method}` };
  if (found.length > 1) return { ok: false, error: `方法不唯一：${method}（${found.length} 处）` };
  const { node, kind } = found[0];
  const start = node.range[0];
  let end = node.range[1];
  if (kind === 'test' && source[end] === ';') end += 1;
  const first = kind === 'test' ? node.arguments[0] : null;
  const caseName = first && first.type === 'Literal' && typeof first.value === 'string' && first.value.trim() ? first.value : null;
  return { ok: true, start, end, caseName, runnable: caseName != null, comments };
}

// 具名 test()/it() 回调方法名清单（含 skip / todo 修饰形式）；解析失败返回空清单。
export function i_listMethods(source) {
  let ast = null;
  try {
    ast = espreeParse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true, loc: true, comment: true });
  } catch {
    return []; // 解析失败：无法按用例区分，不猜测
  }
  const methods = [];
  f_walkAstNodes(ast, (node) => {
    if (node.type !== 'CallExpression') return;
    const callee = node.callee;
    const isTestCallee = (callee.type === 'Identifier' && ['test', 'it'].includes(callee.name))
      || (callee.type === 'MemberExpression' && ['test', 'it'].includes(callee.object.name) && ['skip', 'todo'].includes(callee.property.name));
    if (!isTestCallee) return;
    const fn = node.arguments.find((a) => f_isFunction(a) && a.id && a.id.name);
    const name = fn && fn.id.name;
    if (name && !methods.includes(name)) methods.push(name);
  });
  return methods;
}

function f_isFunction(node) {
  return !!node && (node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression');
}

function f_keyName(key) {
  if (key.type === 'Identifier') return key.name;
  if (key.type === 'Literal') return String(key.value);
  return null;
}

// 递归遍历 AST 节点（loc/range/regex 等元属性不入访，visit 按节点分发）。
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

// 首行截取（解析错误信息回传用）。
function f_firstLine(text) {
  const s = String(text ?? '');
  const cut = s.indexOf('\n');
  return cut === -1 ? s : s.slice(0, cut);
}
