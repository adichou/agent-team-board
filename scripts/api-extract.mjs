// api-extract：API 参考提取器——扫描目标目录的 .mjs 导出面，按访问级别分组输出 Markdown。
// 只收录公开可用（外部接口）与测试专用（t_）两类；pkg_（包内专用）、f_（文件私有）与
// 未导出符号不进 API 文档。级别判定与 no-wrong-access-comment / no-wrong-access-level
// 同口径：导出面紧邻「外部：/内部：/私有：/测试专用：」注释为显式声明，无注释按前缀推导。
// 用 espree 解析顶层声明（本仓既有依赖，不新增依赖），不执行被扫描模块。
// 静态边界（如实声明）：export-from 转发面只标注来源不展开定义；对象/类导出面的方法键
// 不展开（其导出决定发生在对象层面）；不解析 JSDoc 参数标签，签名取参数源码原文。
// 用法：node scripts/api-extract.mjs <目录> [--out <文件.md>]（缺省输出 stdout）。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse as f_espreeParse } from 'espree';

const LEVEL_BY_TAG = { 外部: '公开可用', 内部: '包内专用', 私有: '文件私有', 测试专用: '测试专用' };
const GROUP_ORDER = ['公开可用', '测试专用'];
// 级别标注：行首（含块注释的 * 前缀行）出现级别词紧跟冒号才构成声明，正文偶然出现不算。
const TAG_RE = /(?:^|\n)\s*\*?\s*(外部|内部|私有|测试专用)\s*[：:]/;

// 私有：解析单文件的导出条目（名称、签名、级别、描述、来源行号）。
function f_extractFile(absFile, relFile) {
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
    const { level: declaredLevel, declared, description, params, returns } = f_levelAndDescription(source, ast.comments, node, definition);
    // 级别：显式注释声明优先；未声明按前缀推导（与 no-wrong-access-comment 的对账口径一致）。
    const prefixLevel = exportedName.startsWith('pkg_') ? '包内专用'
      : exportedName.startsWith('t_') ? '测试专用'
        : exportedName.startsWith('f_') ? '文件私有' : '公开可用';
    entries.push({ name: exportedName, kind, signature: f_signature(source, exportedName, definition, kind), level: declaredLevel || prefixLevel, declared, description, params, returns, paramFacts: f_paramFacts(source, definition), relFile, line: node.loc.start.line });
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

// 私有：定义紧邻的连续注释块（无空行间隔）——拆出级别声明、描述正文与 @param/@returns 标签。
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
  for (const line of text.split('\n')) {
    const paramMatch = line.match(/^\s*\*?\s*@param\s+(?:\{([^}]*)\}\s+)?(\S+)(?:\s+([\s\S]*))?/);
    if (paramMatch) {
      params.push({ name: paramMatch[2].replace(/^\[|\]$/g, ''), type: paramMatch[1] || null, description: (paramMatch[3] || '').replace(/^[-–—\s]+/, '').trim() });
      continue;
    }
    const returnMatch = line.match(/^\s*\*?\s*@returns?\s+(?:\{([^}]*)\}\s+)?([\s\S]*)?/);
    if (returnMatch) returns = { type: returnMatch[1] || null, description: (returnMatch[2] || '').replace(/^[-–—\s]+/, '').trim() };
  }
  const description = text.split('\n').filter((line) => !new RegExp(`^\\s*\\*?\\s*${match ? match[1] : '($)^'}\\s*[：:]`).test(line) && !/^\s*\*?\s*@param\b/.test(line) && !/^\s*\*?\s*@returns?\b/.test(line)).join('\n').trim();
  return { level: match ? LEVEL_BY_TAG[match[1]] : null, declared: Boolean(match), description, params, returns };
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

// 私有：渲染参数表——签名事实（名称/默认值）与 @param 描述合并；有未标注参数时保留骨架行。
function f_paramTable(paramFacts, documented) {
  const byName = new Map(documented.map((param) => [param.name, param]));
  const rows = paramFacts.map((fact) => {
    const doc = byName.get(fact.name.split('=')[0]);
    return { name: fact.source, type: doc?.type || '', default: fact.default || '', description: doc?.description || '' };
  });
  if (!rows.length) return [];
  const hasDoc = rows.some((row) => row.description || row.type || row.default);
  if (!hasDoc) return [];
  const lines = ['| 参数 | 类型 | 默认值 | 说明 |', '| --- | --- | --- | --- |'];
  for (const row of rows) lines.push(`| \`${row.name}\` | ${row.type || '—'} | ${row.default ? `\`${row.default}\`` : '—'} | ${row.description || '—'} |`);
  return [...lines, ''];
}

// 私有：递归收集目录下的 .mjs 文件（跳过 node_modules 与点目录）。
function f_collectFiles(directory) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!entry.name.startsWith('.')) files.push(...f_collectFiles(full));
    } else if (entry.name.endsWith('.mjs')) files.push(full);
  }
  return files;
}

// 私有：渲染 Markdown——按文件分章（章内按级别小节组织，组内按行号排序），声明级别与
// 推导级别不一致的条目如实标注（lint 会另行报矛盾）。
function f_render(target, entries) {
  const lines = [`# API 参考 — ${target}`, '', '> 生成自源码扫描（scripts/api-extract.mjs），仅收录公开可用与测试专用两类；pkg_/f_/未导出符号不在本文档。', ''];
  const included = entries.filter((entry) => GROUP_ORDER.includes(entry.level));
  const byFile = new Map();
  for (const entry of included) {
    if (!byFile.has(entry.relFile)) byFile.set(entry.relFile, []);
    byFile.get(entry.relFile).push(entry);
  }
  for (const [relFile, fileEntries] of [...byFile.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(`## ${relFile}（${fileEntries.length}）`, '');
    for (const group of GROUP_ORDER) {
      const groupEntries = fileEntries.filter((entry) => entry.level === group);
      if (!groupEntries.length) continue;
      lines.push(`### ${group}（${groupEntries.length}）`, '');
      for (const entry of groupEntries.sort((a, b) => a.line - b.line)) {
        const declaredNote = entry.declared ? '' : '（级别按前缀推导，未声明注释）';
        lines.push(`#### ${entry.signature}`, '');
        if (entry.description) lines.push(entry.description, '');
        lines.push(...f_paramTable(entry.paramFacts, entry.params));
        if (entry.returns && (entry.returns.description || entry.returns.type)) {
          lines.push(`返回：${entry.returns.type ? `\`${entry.returns.type}\` ` : ''}${entry.returns.description}`, '');
        }
        lines.push(`行 ${entry.line}　级别：${entry.level}${declaredNote}`, '');
      }
    }
  }
  const undeclared = included.filter((entry) => !entry.declared).length;
  const excluded = entries.length - included.length;
  if (undeclared || excluded) lines.push(`---`, '', `共收录 ${included.length} 个导出条目（公开可用/测试专用），排除 ${excluded} 个 pkg_/f_/私有导出；其中 ${undeclared} 个未声明级别注释（按前缀推导入分组）。`, '');
  return lines.join('\n');
}

// 私有：主流程——扫描目录或单文件、逐文件提取、分组渲染、输出到 stdout 或 --out 文件。
function f_main() {
  const target = process.argv[2];
  const outIndex = process.argv.indexOf('--out');
  const outFile = outIndex === -1 ? null : process.argv[outIndex + 1];
  if (!target || (outIndex !== -1 && !outFile)) {
    console.error('用法：node scripts/api-extract.mjs <目录或 .mjs 文件> [--out <文件.md>]');
    process.exit(2);
  }
  const root = path.resolve(target);
  const files = fs.statSync(root).isFile() ? [root] : f_collectFiles(root);
  // 文件路径一律取扫描根下的相对路径（target 为仓库根时即仓库相对路径），目录外的 ../ 段
  // 不进文档；root 自身是文件时用文件名。
  const rootDir = fs.statSync(root).isFile() ? path.dirname(root) : root;
  const entries = files.flatMap((absFile) => f_extractFile(absFile, path.relative(rootDir, absFile).split(path.sep).join('/')));
  const markdown = f_render(target, entries);
  if (outFile) {
    fs.writeFileSync(outFile, `${markdown}\n`);
    console.error(`已写出 ${outFile}（${entries.length} 个导出条目）`);
  } else {
    console.log(markdown);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) f_main();
