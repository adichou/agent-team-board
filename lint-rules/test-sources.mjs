// atb/test-sources — 测试依赖来源与交互边界（REQ-20261031-001 R4/R7，R1 导入形态）。
// 按文件角色配置允许的包/子路径/内置模块与禁用目标；识别静态导入、再导出、动态 import、
// require/createRequire 别名调用；沿本地 helper 依赖链检查可达禁用入口（循环安全）；
// 页面用例必须经装配入口（直接或经认可 helper）；受限边界内无法解析目标的加载表达式报错；
// 原生 HTTP 客户端与原生子进程入口按角色禁止（明确角色例外按文件登记）。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { evaluateStaticString, minimatch, packageNameOf, realpath, repoRelative } from './lib/attributions.mjs';

// 轻量 import 扫描：仅用于读取本仓 helper 文件的模块引用行（import/export-from/import()/require）。
// helper 均为本仓受检 ESM，行式正则覆盖其全部加载写法；解析失败按无引用处理。
const IMPORT_LINE = /(?:^|\n)\s*(?:import\s+[^;\n]*?from\s*|import\s*|export\s+(?:\*|\{[^}\n]*\})\s*from\s*|const\s+[^=;\n]+=\s*(?:await\s+)?import\(|require\()\s*['"]([^'"]+)['"]/g;

export function scanSpecifierSet(source) {
  const found = new Set();
  for (const match of source.matchAll(IMPORT_LINE)) found.add(match[1]);
  return found;
}

export default {
  meta: {
    type: 'problem',
    docs: { description: '测试依赖来源角色边界与装配入口要求（REQ-20261031-001 R4/R7）' },
    schema: [{
      type: 'object',
      properties: {
        repoRoot: { type: 'string' },
        roles: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              files: { type: 'array', items: { type: 'string' } },
              forbiddenSpecs: { type: 'array', items: { type: 'string' } },
              forbiddenDirPrefixes: { type: 'array', items: { type: 'string' } },
              forbiddenPackages: { type: 'array', items: { type: 'string' } },
              allowedBuiltins: { type: 'array', items: { type: 'string' } },
              allowedPackages: { type: 'object', additionalProperties: { type: 'array', items: { type: 'string' } } },
              allowedThirdParty: { type: 'array', items: { type: 'string' } },
              allowedLocalPrefixes: { type: 'array', items: { type: 'string' } },
              forbiddenLocalPrefixes: { type: 'array', items: { type: 'string' } },
              requireEntry: { type: 'array', items: { type: 'string' } },
              entryExceptionFiles: { type: 'array', items: { type: 'string' } },
              banNativeHttp: { type: 'boolean' },
              banNativeChildProcess: { type: 'boolean' },
              requireResolvableTargets: { type: 'boolean' },
              exceptionFiles: { type: 'array', items: { type: 'string' } },
            },
            required: ['name', 'files'],
            additionalProperties: false,
          },
        },
      },
      additionalProperties: false,
    }],
    messages: {
      forbiddenSpec: '测试依赖来源检查（{{role}}）：禁止加载 {{specifier}}（R4）',
      forbiddenDir: '测试依赖来源检查（{{role}}）：{{specifier}} 落入禁用目录 {{dir}}（R4/R7）',
      unknownBuiltin: '测试依赖来源检查（{{role}}）：内置模块 {{specifier}} 未列入角色允许清单（R4）',
      unknownPackage: '测试依赖来源检查（{{role}}）：包 {{specifier}} 未列入角色允许清单（{{allowed}}）（R4）',
      forbiddenLocal: '测试依赖来源检查（{{role}}）：{{specifier}} 落入禁用本地区域 {{dir}}（R7）',
      requireEntryMissing: '页面用例缺少正确装配依赖链：须直接使用 {{entry}} 公共入口，或经认可业务 helper 使用（R4）',
      unresolvableTarget: '页面边界内无法静态确定目标的加载表达式，请改为明确模块路径（R4/R10）',
      nativeHttp: '测试边界（{{role}}）：禁止以原生 HTTP 客户端 {{specifier}} 直接发请求触发业务；请使用认可门面或登记明确例外（R7）',
      nativeChildProcess: '测试边界（{{role}}）：禁止以原生子进程 {{specifier}} 启动真实命令；请使用 lite 门面或登记明确例外（R7）',
      helperTransit: '本地 helper {{helper}} 可达禁用入口 {{specifier}}，页面依赖链不得中转旧链（R4）',
    },
  },

  create(context) {
    const options = context.options[0] || {};
    const repoRoot = path.resolve(options.repoRoot || process.cwd());
    const filename = path.resolve(context.filename || context.getFilename());
    const relative = path.relative(repoRoot, filename).split(path.sep).join('/');
    const role = (options.roles || []).find((r) => r.files.some((pattern) => minimatch(relative, pattern)));
    if (!role) return {};
    const isException = (role.exceptionFiles || []).some((pattern) => minimatch(relative, pattern));
    const sourceCode = context.sourceCode || context.getSourceCode();

    // 本地依赖图缓存（进程级）：helper 相对路径 → 其引用的 specifier 集合
    const graphCache = globalThis.__atbTestSourceGraph || (globalThis.__atbTestSourceGraph = new Map());
    // 加载函数绑定（R10）：createRequire 返回值与 require 别名，不按变量名认定身份
    const loaderBindings = new Set();

    function helperSpecifiers(helperRel) {
      if (graphCache.has(helperRel)) return graphCache.get(helperRel);
      const absolute = path.join(repoRoot, helperRel);
      let specifiers = new Set();
      try {
        const source = fs.readFileSync(absolute, 'utf8');
        specifiers = scanSpecifierSet(source);
      } catch {
        specifiers = new Set();
      }
      graphCache.set(helperRel, specifiers);
      return specifiers;
    }

    // 解析加载目标 → { kind: 'builtin'|'package'|'local', name, subpath, localPath }
    function resolveTarget(specifier) {
      if (specifier.startsWith('node:')) return { kind: 'builtin', name: specifier.slice('node:'.length).split('/')[0] };
      const pkgName = packageNameOf(specifier);
      if (pkgName && !specifier.startsWith('.')) {
        const rest = specifier.slice(pkgName.length);
        const allowed = (role.allowedPackages || {})[pkgName];
        if (allowed) return { kind: 'package', name: pkgName, subpath: rest.startsWith('/') ? rest.slice(1) : rest };
        return { kind: 'third-party', name: pkgName };
      }
      if (specifier.startsWith('.')) {
        const absolute = path.resolve(path.dirname(filename), specifier);
        return { kind: 'local', name: specifier, localPath: repoRelative(absolute, repoRoot) || realpath(absolute) };
      }
      return null;
    }

    function reportTarget(node, specifier, extra) {
      const target = resolveTarget(specifier);
      const exceptionFree = !isException;
      if (!target) {
        if (exceptionFree && role.requireResolvableTargets) {
          context.report({ node, messageId: 'unresolvableTarget', data: { role: role.name } });
        }
        return;
      }
      if (!exceptionFree) return;
      if (role.forbiddenSpecs && role.forbiddenSpecs.includes(specifier)) {
        context.report({ node, messageId: 'forbiddenSpec', data: { role: role.name, specifier } });
        return;
      }
      if (target.kind === 'builtin') {
        if (target.name === 'http' || target.name === 'https') {
          if (role.banNativeHttp) {
            context.report({ node, messageId: 'nativeHttp', data: { role: role.name, specifier } });
            return;
          }
        }
        if (target.name === 'child_process' && role.banNativeChildProcess) {
          context.report({ node, messageId: 'nativeChildProcess', data: { role: role.name, specifier } });
          return;
        }
        if (role.allowedBuiltins && !role.allowedBuiltins.includes(target.name)) {
          context.report({ node, messageId: 'unknownBuiltin', data: { role: role.name, specifier } });
        }
        return;
      }
      if (target.kind === 'package') {
        const allowed = role.allowedPackages[target.name];
        if (allowed.includes('*') || allowed.includes(target.subpath) || (target.subpath === '' && allowed.includes('.'))) return;
        context.report({ node, messageId: 'unknownPackage', data: { role: role.name, specifier, allowed: `${target.name} → [${allowed.join(', ')}]` } });
        return;
      }
      if (target.kind === 'third-party') {
        if (role.allowedThirdParty && !role.allowedThirdParty.includes(target.name)) {
          context.report({ node, messageId: 'unknownPackage', data: { role: role.name, specifier, allowed: role.allowedThirdParty.join(', ') } });
        }
        return;
      }
      // local
      const localPath = target.localPath;
      if (role.forbiddenLocalPrefixes && role.forbiddenLocalPrefixes.some((prefix) => localPath.startsWith(prefix))) {
        context.report({ node, messageId: 'forbiddenLocal', data: { role: role.name, specifier, dir: localPath } });
        return;
      }
      const forbiddenDir = (role.forbiddenDirPrefixes || []).find((prefix) => localPath.startsWith(prefix));
      if (forbiddenDir) {
        context.report({ node, messageId: 'forbiddenDir', data: { role: role.name, specifier, dir: forbiddenDir } });
        return;
      }
      if (role.allowedLocalPrefixes && !role.allowedLocalPrefixes.some((prefix) => localPath.startsWith(prefix))) {
        context.report({ node, messageId: 'forbiddenLocal', data: { role: role.name, specifier, dir: localPath } });
      }
    }

    // 页面用例装配入口检查：直接 import 任一认可入口，或沿本地 helper 依赖链可达入口。
    function checkEntryRequirement() {
      const entries = role.requireEntry || [];
      if (entries.length === 0) return;
      const entryException = (role.entryExceptionFiles || []).some((pattern) => minimatch(relative, pattern));
      if (entryException) return;
      const direct = sourceCode.ast.body.some((stmt) => {
        if (stmt.type !== 'ImportDeclaration' || !stmt.source.value.startsWith('.')) return false;
        return entries.includes(repoRelative(path.resolve(path.dirname(filename), stmt.source.value), repoRoot));
      });
      if (direct) return;
      const reachable = (rel, seen) => {
        if (seen.has(rel)) return false;
        seen.add(rel);
        for (const spec of helperSpecifiers(rel)) {
          if (!spec.startsWith('.')) continue;
          const nextRel = repoRelative(path.resolve(path.dirname(path.join(repoRoot, rel)), spec), repoRoot);
          if (!nextRel) continue;
          if (entries.includes(nextRel)) return true;
          if (reachable(nextRel, seen)) return true;
        }
        return false;
      };
      for (const stmt of sourceCode.ast.body) {
        if (stmt.type !== 'ImportDeclaration' || !stmt.source.value.startsWith('.')) continue;
        const rel = repoRelative(path.resolve(path.dirname(filename), stmt.source.value), repoRoot);
        if (rel && reachable(rel, new Set())) return;
      }
      context.report({ node: sourceCode.ast, messageId: 'requireEntryMissing', data: { entry: entries.join(' / ') } });
    }

    // 本地 helper 中转检查：helper 依赖链按 helper 自身角色策略判定禁用入口（装配 helper 的
    // 生产入口窄放行不误报），可达禁用目标时报错（R4 防中转旧链）。
    function bannedForRole(roleObj, spec) {
      const target = resolveTarget(spec);
      if (roleObj.forbiddenSpecs && roleObj.forbiddenSpecs.includes(spec)) return true;
      if (target.kind === 'local' && roleObj.forbiddenLocalPrefixes && roleObj.forbiddenLocalPrefixes.some((p) => target.localPath.startsWith(p))) return true;
      if (target.kind === 'package') {
        const allowed = (roleObj.allowedPackages || {})[target.name];
        return !allowed || (!allowed.includes('*') && !allowed.includes(target.subpath) && !(target.subpath === '' && allowed.includes('.')));
      }
      if (target.kind === 'builtin' && roleObj.allowedBuiltins && !roleObj.allowedBuiltins.includes(target.name)) return true;
      if (target.kind === 'third-party' && roleObj.allowedThirdParty && !roleObj.allowedThirdParty.includes(target.name)) return true;
      return false;
    }

    function checkHelperTransit(specifier, node) {
      if (!specifier.startsWith('.') || isException) return;
      const rel = repoRelative(path.resolve(path.dirname(filename), specifier), repoRoot);
      // 中转检查只审计测试本地 helper；生产文件由各自分区检查（装配 helper 的生产入口窄放行
      // 不经本检查重复归因）
      if (!rel || !rel.startsWith('scripts/tests/')) return;
      const walk = (rel, seen) => {
        if (seen.has(rel)) return null;
        seen.add(rel);
        // create 未提前返回即说明 roles 非空（role 已命中）；helper 自身无角色时回退当前角色
        const helperRole = options.roles.find((r) => r.files.some((pattern) => minimatch(rel, pattern))) || role;
        const helperException = (helperRole.exceptionFiles || []).some((pattern) => minimatch(rel, pattern));
        for (const spec of helperSpecifiers(rel)) {
          if (!helperException && bannedForRole(helperRole, spec)) return spec;
          if (spec.startsWith('.')) {
            const nextRel = repoRelative(path.resolve(path.dirname(path.join(repoRoot, rel)), spec), repoRoot);
            // 只沿测试本地 helper（scripts/tests/ 内）下钻；生产文件由各自分区检查，不在此审计
            if (nextRel && nextRel.startsWith('scripts/tests/')) {
              const hit = walk(nextRel, seen);
              if (hit) return hit;
            }
          }
        }
        return null;
      };
      const hit = walk(rel, new Set());
      if (hit) context.report({ node, messageId: 'helperTransit', data: { helper: rel, specifier: hit } });
    }

    function checkStaticSource(node, specifier) {
      reportTarget(node, specifier);
      checkHelperTransit(specifier, node.source);
    }

    return {
      Program: checkEntryRequirement,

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
        if (evaluated.resolved) {
          reportTarget(node, evaluated.value);
          checkHelperTransit(evaluated.value, node);
        } else if (role.requireResolvableTargets && !isException) {
          context.report({ node, messageId: 'unresolvableTarget', data: { role: role.name } });
        }
      },
      CallExpression(node) {
        if (node.callee.type !== 'Identifier') return;
        const scope = sourceCode.getScope(node.callee);
        const binding = scope.set.get(node.callee.name);
        const isGlobalRequire = node.callee.name === 'require' && !binding;
        // R10：普通 require、require 别名转传与 createRequire 返回的加载函数同口径检查
        if (!isGlobalRequire && !(binding && loaderBindings.has(binding))) return;
        const evaluated = evaluateStaticString(node.arguments[0], sourceCode);
        if (evaluated.resolved) {
          reportTarget(node, evaluated.value);
          checkHelperTransit(evaluated.value, node);
        } else if (role.requireResolvableTargets && !isException) {
          context.report({ node, messageId: 'unresolvableTarget', data: { role: role.name } });
        }
      },
      VariableDeclarator(node) {
        // 登记 createRequire(...) 结果与 require 别名转传（R10）
        if (!node.init || node.id.type !== 'Identifier') return;
        const ownBinding = sourceCode.getScope(node.id).set.get(node.id.name);
        const init = node.init;
        if (init.type === 'CallExpression' && init.callee.type === 'Identifier' && init.callee.name === 'createRequire') {
          loaderBindings.add(ownBinding);
          return;
        }
        if (init.type === 'Identifier') {
          const scope = sourceCode.getScope(init);
          const binding = scope.references.find((r) => r.identifier === init)?.resolved || null;
          if (loaderBindings.has(binding) || (!binding && init.name === 'require')) loaderBindings.add(ownBinding);
        }
      },
    };
  },
};
