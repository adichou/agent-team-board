// atb/dependency-groups — 依赖声明联查与本地依赖循环检查（REQ-20261031-001 R4/R11/SC-LINT-ROLE-016/017/025/049）。
// 生产与工具代码的 bare 导入和 package.json 依赖分组联查：未声明第三方依赖报错；生产代码
// 引用仅在 devDependencies 声明的包报错（工具允许已声明开发依赖）；登记的受限包目录
// （packageRoots，与 manifest 本地白名单同源）按本地依赖放行。相对导入构建本地依赖图，
// 受管模块间循环依赖按导入语句报错并指出环链；node: 内置模块不参与该判定。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { evaluateStaticString, minimatch, packageNameOf, realpath, repoRelative } from './lib/attributions.mjs';

// 轻量模块引用扫描（跨行安全）：import … from 'x' / export … from 'x' / import('x') / require('x')。
const MODULE_REF = /\b(?:import\s+[^;'"]*?from\s*|import\s*|export\s+(?:\*|\{[^}]*\})\s*from\s*)['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)|\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

function f_scanSpecifiers(source) {
  const found = new Set();
  for (const match of source.matchAll(MODULE_REF)) found.add(match[1] || match[2] || match[3]);
  return found;
}

export default {
  meta: {
    type: 'problem',
    docs: { description: '依赖声明分组联查与本地依赖循环检查（REQ-20261031-001）' },
    schema: [{
      type: 'object',
      properties: {
        repoRoot: { type: 'string' },
        packageRoots: { type: 'object', additionalProperties: { type: 'string' } },
        toolPatterns: { type: 'array', items: { type: 'string' } },
      },
      additionalProperties: false,
    }],
    messages: {
      undeclared: '未声明依赖：包 {{specifier}} 未在 package.json 任何依赖组声明，生产与工具代码均不得引用未声明第三方依赖（REQ-20261031-001）',
      devOnly: '生产代码不能依赖仅开发依赖：{{specifier}} 仅在 devDependencies 声明，运行时依赖须列入 dependencies（工具代码允许使用已声明开发依赖）',
      dependencyCycle: '依赖循环：{{chain}} 形成环状依赖，受管模块间禁止循环依赖，请下沉共享实现到独立模块（REQ-20261031-001）',
    },
  },

  create(context) {
    const options = context.options[0] || {};
    const repoRoot = path.resolve(options.repoRoot || process.cwd());
    const packageRoots = Object.entries(options.packageRoots || {}).map(([name, root]) => [name, path.resolve(repoRoot, root)]);
    const toolPatterns = options.toolPatterns || ['lint-rules/**'];
    const filename = path.resolve(context.filename || context.getFilename());
    const relative = path.relative(repoRoot, filename).split(path.sep).join('/');
    // 仓库根之外与登记受限包内的文件不按本仓生产/工具角色联查（受限包由其仓库自身规则管理）。
    const consumerPackage = (() => {
      const real = realpath(filename);
      for (const [name, root] of packageRoots) {
        const realRoot = realpath(root);
        if (real === realRoot || real.startsWith(`${realRoot}${path.sep}`)) return name;
      }
      return 'repo';
    })();
    if (relative.startsWith('../') || consumerPackage !== 'repo') return {};
    const isTool = toolPatterns.some((pattern) => minimatch(relative, pattern));
    const sourceCode = context.sourceCode || context.getSourceCode();

    // 依赖清单（进程级缓存）：缺失或解析失败按空清单处理，不阻止未声明判定。
    const manifestCache = globalThis.__atbManifestCache || (globalThis.__atbManifestCache = new Map());
    function manifestOf(root) {
      if (manifestCache.has(root)) return manifestCache.get(root);
      let manifest = { deps: new Set(), devDeps: new Set() };
      try {
        const parsed = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
        manifest = {
          deps: new Set([...Object.keys(parsed.dependencies || {}), ...Object.keys(parsed.optionalDependencies || {}), ...Object.keys(parsed.peerDependencies || {})]),
          devDeps: new Set(Object.keys(parsed.devDependencies || {})),
        };
      } catch {
        manifest = { deps: new Set(), devDeps: new Set() };
      }
      manifestCache.set(root, manifest);
      return manifest;
    }

    // 本地依赖图（进程级缓存）：文件 → 相对引用说明符集合。
    const graphCache = globalThis.__atbDependencyGraph || (globalThis.__atbDependencyGraph = new Map());
    function relativeSpecifiersOf(file) {
      if (graphCache.has(file)) return graphCache.get(file);
      let specifiers = new Set();
      try {
        specifiers = f_scanSpecifiers(fs.readFileSync(file, 'utf8'));
      } catch {
        specifiers = new Set();
      }
      graphCache.set(file, specifiers);
      return specifiers;
    }

    function checkSpecifier(node, specifier) {
      if (!specifier || specifier.startsWith('.') || specifier.startsWith('node:')) return;
      const pkgName = packageNameOf(specifier);
      if (!pkgName) return;
      if (packageRoots.some(([name]) => name === pkgName)) return;
      const { deps, devDeps } = manifestOf(repoRoot);
      if (deps.has(pkgName)) return;
      if (devDeps.has(pkgName)) {
        if (!isTool) context.report({ node, messageId: 'devOnly', data: { specifier: pkgName } });
        return;
      }
      context.report({ node, messageId: 'undeclared', data: { specifier: pkgName } });
    }

    // 循环检查：从导入目标出发沿受管相对依赖回溯，能否回到当前文件。
    function checkCycle(node, specifier) {
      if (!specifier || !specifier.startsWith('.')) return;
      const target = path.resolve(path.dirname(filename), specifier);
      const targetRel = repoRelative(target, repoRoot);
      if (!targetRel) return;
      const display = (file) => repoRelative(file, repoRoot) || path.basename(file);
      const walk = (current, chain, seen) => {
        if (current === filename) {
          context.report({ node, messageId: 'dependencyCycle', data: { chain: [...chain, display(filename)].join(' → ') } });
          return true;
        }
        if (seen.has(current) || chain.length > 80) return false;
        seen.add(current);
        for (const spec of relativeSpecifiersOf(current)) {
          if (!spec.startsWith('.')) continue;
          const next = path.resolve(path.dirname(current), spec);
          if (!repoRelative(next, repoRoot)) continue;
          if (walk(next, [...chain, display(next)], seen)) return true;
        }
        return false;
      };
      walk(target, [display(filename), display(target)], new Set([filename]));
    }

    function checkStaticSource(node, specifier) {
      checkSpecifier(node, specifier);
      checkCycle(node, specifier);
    }

    return {
      ImportDeclaration(node) {
        checkStaticSource(node, node.source.value);
      },
      ExportNamedDeclaration(node) {
        if (node.source) checkStaticSource(node, node.source.value);
      },
      ExportAllDeclaration(node) {
        checkStaticSource(node, node.source.value);
      },
      ImportExpression(node) {
        const evaluated = evaluateStaticString(node.source, sourceCode);
        if (evaluated.resolved) checkStaticSource(node, evaluated.value);
      },
      CallExpression(node) {
        if (node.callee.type !== 'Identifier' || node.callee.name !== 'require') return;
        if (sourceCode.getScope(node.callee).set.has('require')) return;
        const evaluated = evaluateStaticString(node.arguments[0], sourceCode);
        if (evaluated.resolved) checkStaticSource(node, evaluated.value);
      },
    };
  },
};
