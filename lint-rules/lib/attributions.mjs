// 共享归因工具（REQ-20261031-001 自研规则库）：来源绑定、加载表达式解析与真实路径归一。
// 设计口径见条目 README R2/R4/R9/R10：按绑定归因而非变量名或全文正则；realpath 判定包归属；
// 解析基准按 import/require 实际上下文，解析失败不静默放行（由调用方决定是否报错）。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';

// minimatch 轻量实现：仅支持 `**`、`*`、`?` 与字面量（含 `/` 结尾目录形态），覆盖本仓配置需要。
// 返回 true 表示 target 匹配 pattern；target/pattern 一律为 posix 相对路径。
export function minimatch(target, pattern) {
  const dirForm = pattern.endsWith('/');
  const normalized = dirForm ? pattern.slice(0, -1) : pattern;
  const regex = f_globToRegExp(normalized);
  if (dirForm) return regex.test(target) || regex.test(`${target}/`) || Boolean(target.startsWith(normalized));
  return regex.test(target);
}

function f_globToRegExp(pattern) {
  let out = '';
  for (let i = 0; i < pattern.length; i += 1) {
    const ch = pattern[i];
    if (ch === '*') {
      if (pattern[i + 1] === '*') {
        out += (pattern[i + 2] === '/' ? '(?:.*/)?' : '.*');
        i += pattern[i + 2] === '/' ? 2 : 1;
      } else out += '[^/]*';
    } else if (ch === '?') out += '[^/]';
    else out += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${out}$`);
}

// realpath 归一：失败（不存在/平台差异）回退原路径，保证判定可用。
export function realpath(target) {
  try {
    return fs.realpathSync(target);
  } catch {
    return target;
  }
}

// 文件的包归属：依次匹配 packageRoots（名称 → 绝对根目录），命中即返回包名；否则返回 'repo'（本仓根）。
// 与 packageRootForResolve（按模块解析目标判定）共用 realpath 归一，软链路径与真实路径结论一致。
export function packageOf(filePath, packageRoots) {
  const real = realpath(filePath);
  for (const [name, root] of packageRoots) {
    const realRoot = realpath(root);
    if (real === realRoot || real.startsWith(`${realRoot}${path.sep}`)) return name;
  }
  return 'repo';
}

// bare specifier → 包名（支持 scoped 包）；node: 前缀返回 null（内置模块无第三方包名）。
export function packageNameOf(specifier) {
  if (specifier.startsWith('node:')) return null;
  const [scopeOrName, maybeName] = specifier.split('/');
  if (scopeOrName.startsWith('@')) return maybeName ? `${scopeOrName}/${maybeName}` : scopeOrName;
  return scopeOrName;
}

// 模块加载目标的仓库相对 posix 路径（本仓内文件）；包外目标返回 null。
export function repoRelative(absolute, repoRoot) {
  const real = realpath(absolute);
  const realRoot = realpath(repoRoot);
  if (real !== realRoot && !real.startsWith(`${realRoot}${path.sep}`)) return null;
  return path.relative(realRoot, real).split(path.sep).join('/');
}

// 可解析常量求值：字面量、无插值模板与 const 字符串变量绑定；不执行模块求值（R10 口径）。
// scope 传入当前引用所在作用域，找不到解析值时返回 { resolved: false }。
export function evaluateStaticString(node, sourceCode) {
  if (!node) return { resolved: false };
  if (node.type === 'Literal' && typeof node.value === 'string') return { resolved: true, value: node.value };
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) return { resolved: true, value: node.quasis[0].value.cooked };
  if (node.type === 'Identifier') {
    const scope = sourceCode.getScope ? sourceCode.getScope(node) : node.parent;
    let current = scope;
    while (current) {
      const binding = current.set && current.set.get(node.name);
      if (binding && binding.defs.length > 0) {
        const def = binding.defs[0];
        if (def.type === 'Variable' && def.parent && def.parent.kind === 'const' && def.node.init) {
          const inner = evaluateStaticString(def.node.init, sourceCode);
          if (inner.resolved) return inner;
        }
        return { resolved: false };
      }
      current = current.upper;
    }
  }
  return { resolved: false };
}
