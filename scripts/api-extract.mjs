// api-extract：API 参考提取器——扫描目标目录的 .mjs 导出面，按访问级别分组输出 Markdown。
// 只收录公开可用（外部接口）与测试专用（t_）两类；pkg_（包内专用）、f_（文件私有）与
// 未导出符号不进 API 文档。提取内核在 scripts/lib/api-extract-core.mjs（REQ-20261201-006
// 下沉共用：API 文档初稿生成复用同一提取结果）；本文件负责目录扫描与 Markdown 渲染。
// 静态边界（如实声明）：export-from 转发面只标注来源不展开定义；对象/类导出面的方法键
// 不展开（其导出决定发生在对象层面）。
// 用法：node scripts/api-extract.mjs <目录> [--out <文件.md>]（缺省输出 stdout）。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { i_extractFileEntries } from './lib/api-extract-core.mjs';

const GROUP_ORDER = ['公开可用', '测试专用'];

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
        // REQ-20261201-006：报错说明——@throws 标签与函数体 throw 字面量合并展示。
        const throwParts = [];
        if (entry.throws && (entry.throws.description || entry.throws.type)) throwParts.push(entry.throws.type ? `\`${entry.throws.type}\` ${entry.throws.description}`.trim() : entry.throws.description);
        for (const msg of entry.thrownMessages || []) if (!throwParts.some((p) => p.includes(msg))) throwParts.push(`throw 字面量：${msg}`);
        if (throwParts.length) lines.push(`报错说明：${throwParts.join('；')}`, '');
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
  const entries = files.flatMap((absFile) => i_extractFileEntries(absFile, path.relative(rootDir, absFile).split(path.sep).join('/')));
  const markdown = f_render(target, entries);
  if (outFile) {
    fs.writeFileSync(outFile, `${markdown}\n`);
    console.error(`已写出 ${outFile}（${entries.length} 个导出条目）`);
  } else {
    console.log(markdown);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) f_main();
