// api-extract-core：API 导出面静态提取内核（REQ-20261201-006 从 scripts/api-extract.mjs 下沉，
// 供提取器 CLI 与 API 文档初稿生成共用）。扫描单个 .mjs 文件的导出面，按访问级别分组输出条目：
// 只保留公开可用（外部接口）与测试专用（t_）两类由渲染侧决定；级别判定与 no-wrong-access-comment /
// no-wrong-access-level 同口径：导出面紧邻「外部：/内部：/私有：/测试专用：」注释为显式声明，无注释按前缀推导。
// 用 espree 解析顶层声明（本仓既有依赖，不新增依赖），不执行被扫描模块。条目带紧邻注释的
// 描述与 @param / @returns / @throws 标签，签名以源码原文为准。
import fs from 'litenvi-node/lite-fs.mjs';
import { parse as f_espreeParse } from 'espree';

const LEVEL_BY_TAG = { 外部: '公开可用', 内部: '包内专用', 私有: '文件私有', 测试专用: '测试专用' };
// 级别标注：行首（含块注释的 * 前缀行）出现级别词紧跟冒号才构成声明，正文偶然出现不算。
const TAG_RE = /(?:^|\n)\s*\*?\s*(外部|内部|私有|测试专用)\s*[：:]/;

// 内部：包内协作。解析单文件的导出条目（名称、签名、级别、描述、参数 / 返回 / 抛出说明、来源行号）。
export function i_extractFileEntries(absFile, relFile) {
  const source = fs.readFileSync(absFile, 'utf8');
  const ast = f_espreeParse(source, { ecmaVersion: 'latest', sourceType: 'module', loc: true, range: true, comment: true });
  const topLevel = new Map(); // 顶层绑定名 → 声明节点（export 名单回查用）
  for (const statement of ast.body) {
    if (statement.type === 'FunctionDeclaration' && statement.id) topLevel.set(statement.id.name, statement);
    if (statement.type === 'VariableDeclaration') {
      for (const declarator of statement.declarations) {
        if (declarator.id.type === 'Identifier') topLevel.set(declarator.id.name, declarator);
      }
    }
  }
  const entries = [];
  const f_add = (exportedName, node) => {
    // export 名单中的转发绑定（本地名来自 import）不在顶层声明表：原样跳过，不展开定义。
    if (!node) return;
    const definition = node.type === 'VariableDeclarator' ? node.init : node;
    if (!definition) return;
    const kind = ['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'].includes(definition.type) ? 'function' : 'data';
    const { level: declaredLevel, declared, description, params, returns, throws } = f_levelAndDescription(source, ast.comments, node, definition);
    // 级别：显式注释声明优先；未声明按前缀推导（与 no-wrong-access-comment 的对账口径一致）。
    const prefixLevel = exportedName.startsWith('pkg_') ? '包内专用'
      : exportedName.startsWith('t_') ? '测试专用'
        : exportedName.startsWith('f_') ? '文件私有' : '公开可用';
    entries.push({
      name: exportedName,
      kind,
      signature: f_signature(source, exportedName, definition, kind),
      level: declaredLevel || prefixLevel,
      declared,
      description,
      params,
      returns,
      throws: throws || null,
      thrownMessages: kind === 'function' ? f_thrownMessages(source, definition) : [],
      paramFacts: f_paramFacts(source, definition),
      relFile,
      line: node.loc.start.line,
    });
  };
  for (const statement of ast.body) {
    if (statement.type === 'ExportNamedDeclaration' && statement.declaration) {
      const declaration = statement.declaration;
      if (declaration.type === 'FunctionDeclaration' && declaration.id) f_add(declaration.id.name, declaration);
      if (declaration.type === 'VariableDeclaration') {
        for (const declarator of declaration.declarations) {
          if (declarator.id.type === 'Identifier') f_add(declarator.id.name, declarator);
        }
      }
      continue;
    }
    if (statement.type === 'ExportNamedDeclaration' && !statement.source) {
      // export { 本地名 as 导出名 }：回查顶层绑定的声明节点。
      for (const specifier of statement.specifiers) f_add(specifier.exported.name, topLevel.get(specifier.local.name));
      continue;
    }
    if (statement.type === 'ExportDefaultDeclaration') f_add('default', statement.declaration);
  }
  return entries;
}

// 私有：定义紧邻的连续注释块（无空行间隔）——拆出级别声明、描述正文与 @param/@returns/@throws 标签。
function f_levelAndDescription(source, comments, node, definition) {
  const anchor = definition.loc.start.line;
  const block = [];
  for (let i = comments.length - 1; i >= 0; i--) {
    const comment = comments[i];
    if (comment.loc.end.line < anchor - 1) break;
    if (comment.loc.end.line >= anchor) continue;
    if (block.length && block[0].loc.start.line - comment.loc.end.line > 1) break;
    block.unshift(comment);
  }
  const text = block.map((c) => (c.type === 'Block' ? c.value.replace(/^[ \t]*\*+[ \t]?/gm, '').trimEnd() : c.value.replace(/^\/\/\s?/gm, ''))).join('\n');
  const match = TAG_RE.exec(`\n${text}`);
  const params = [];
  let returns = null;
  let throws = null;
  for (const line of text.split('\n')) {
    const paramMatch = line.match(/^\s*\*?\s*@param\s+(?:\{([^}]*)\}\s+)?(\S+)(?:\s+([\s\S]*))?/);
    if (paramMatch) {
      params.push({ name: paramMatch[2].replace(/^\[|\]$/g, ''), type: paramMatch[1] || null, description: (paramMatch[3] || '').replace(/^[-–—\s]+/, '').trim() });
      continue;
    }
    const returnMatch = line.match(/^\s*\*?\s*@returns?\s+(?:\{([^}]*)\}\s+)?([\s\S]*)?/);
    if (returnMatch) { returns = { type: returnMatch[1] || null, description: (returnMatch[2] || '').replace(/^[-–—\s]+/, '').trim() }; continue; }
    // @throws 标签 →「报错说明」栏（REQ-20261201-006 API 文档初稿；行内标签形如 @throws {Error} 说明）。
    const throwMatch = line.match(/^\s*\*?\s*@throws?\s+(?:\{([^}]*)\}\s+)?([\s\S]*)?/);
    if (throwMatch) throws = { type: throwMatch[1] || null, description: (throwMatch[2] || '').replace(/^[-–—\s]+/, '').trim() };
  }
  const description = text.split('\n').filter((line) => !new RegExp(`^\\s*\\*?\\s*${match ? match[1] : '($)^'}\\s*[：:]`).test(line) && !/^\s*\*?\s*@param\b/.test(line) && !/^\s*\*?\s*@returns?\b/.test(line) && !/^\s*\*?\s*@throws?\b/.test(line)).join('\n').trim();
  return { level: match ? LEVEL_BY_TAG[match[1]] : null, declared: Boolean(match), description, params, returns, throws };
}

// 私有：渲染单行签名——async/参数取源码原文，折叠空白；数据导出按初始化类型标注。
function f_signature(source, name, definition, kind) {
  if (kind === 'data') {
    const kinds = { ObjectExpression: '对象', ArrayExpression: '数组', Literal: '字面量', TemplateLiteral: '模板串' };
    return `${name}（${kinds[definition.type] || '常量'}）`;
  }
  const isAsync = definition.async === true;
  const params = definition.params.length
    ? source.slice(definition.params[0].range[0], definition.params[definition.params.length - 1].range[1]).replace(/\s+/g, ' ')
    : '';
  return `${isAsync ? 'async ' : ''}${name}(${params})`;
}

// 私有：函数体内 throw new Xxx("消息") 字面量收集（报错说明的事实来源之一，与 @throws 合并展示）。
function f_thrownMessages(source, definition) {
  if (!definition.body || definition.body.range == null) return [];
  const body = source.slice(definition.body.range[0], definition.body.range[1]);
  const out = [];
  for (const m of body.matchAll(/throw\s+(?:new\s+)?[A-Za-z_$][\w$]*\s*\(\s*(['"`])((?:(?!\1)[\s\S])*)\1/g)) {
    const msg = m[2].trim();
    if (msg && !out.includes(msg)) out.push(msg);
  }
  return out;
}

// 私有：从签名参数节点提取参数名与默认值（解构参数取源码原文，其余参数名取默认值源码）。
function f_paramFacts(source, definition) {
  if (!definition.params) return [];
  return definition.params.map((param) => {
    if (param.type === 'Identifier') {
      return { name: param.name, source: param.name, default: param.default ? source.slice(param.default.range[0], param.default.range[1]) : null };
    }
    if (param.type === 'AssignmentPattern' && param.left.type === 'Identifier') {
      return { name: param.left.name, source: `${param.left.name}=${source.slice(param.right.range[0], param.right.range[1])}`, default: source.slice(param.right.range[0], param.right.range[1]) };
    }
    if (param.type === 'RestElement' && param.argument.type === 'Identifier') {
      return { name: `...${param.argument.name}`, source: `...${param.argument.name}`, default: null };
    }
    // 解构参数等复合形态：整体取源码原文折叠空白作为名称骨架。
    const raw = source.slice(param.range[0], param.range[1]).replace(/\s+/g, ' ');
    return { name: raw, source: raw, default: null };
  });
}
