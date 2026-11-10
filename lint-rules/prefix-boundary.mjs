// atb/prefix-boundary — f_/pkg_/t_/_ 方法隔离访问规则（R2/R3/R9/R10 消费侧）。
// 按导入绑定与来源模块归因（不按变量名），覆盖：静态具名/默认/命名空间导入、改名导入、
// 动态 import、require/createRequire 及别名转传、解构改名、静态字符串属性、可解析常量、
// 可选链、命名空间成员、返回句柄传递、再导出与导出面；包归属 realpath 归一判定。
// 静态边界（文档口径）：不分析计算属性拼接、eval 级混淆与跨函数参数传值；受限边界内
// 无法解析的成员访问报错，不静默放行。
import path from 'node:path';
import { evaluateStaticString, minimatch, packageOf, packageNameOf } from './lib/attributions.mjs';

const PREFIX_KINDS = ['filePrivate', 'pkgInternal', 'testOnly', 'internal'];

function f_classify(name, prefixes) {
  for (const kind of PREFIX_KINDS) {
    if (name.startsWith(prefixes[kind])) return kind;
  }
  return null;
}

export default {
  meta: {
    type: 'problem',
    docs: { description: 'f_/pkg_/t_/_ 方法隔离访问边界：跨文件、跨包、测试专用与内部接口访问归因（REQ-20261031-001 R2/R3/R9/R10）' },
    schema: [{
      type: 'object',
      properties: {
        repoRoot: { type: 'string' },
        packageRoots: { type: 'object', additionalProperties: { type: 'string' } },
        filePrivate: { type: 'string' },
        pkgInternal: { type: 'string' },
        testOnly: { type: 'string' },
        internal: { type: 'string' },
        testFiles: { type: 'array', items: { type: 'string' } },
        testFixtures: { type: 'array', items: { type: 'string' } },
      },
      additionalProperties: false,
    }],
    messages: {
      filePrivateAccess: "'{{name}}' 是文件私有接口（{{prefix}}_ 前缀），禁止跨文件导入或经模块对象访问（R2）",
      pkgInternalAccess: "'{{name}}' 是包内协作接口（{{prefix}}_ 前缀），文件 {{file}} 属于包 {{consumer}}，目标包 {{target}}：禁止跨包访问，测试代码亦不得消费包内协作接口（R2）",
      testOnlyAccess: "'{{name}}' 是测试专用接口（{{prefix}}_ 前缀），生产文件 {{file}} 禁止引用或调用（R9）",
      internalAccess: "'{{name}}' 是内部接口（_ 前缀），{{reason}}（R3）",
      unresolvedMember: "受限来源对象上的动态成员访问无法静态解析，请改为明确属性名以便边界检查（R2/R9）",
      filePrivateExport: "'{{name}}' 是文件私有接口，禁止出现在导出面（具名导出或导出对象键，R2/R10）",
      testOnlyExport: "'{{name}}' 是测试专用接口，仅测试文件与库实现可导出；生产文件 {{file}} 禁止导出（R9）",
      internalExport: "'{{name}}' 使用 _ 前缀导出，新增内部前缀导出须按 R2/R3 归位（f_/pkg_/t_/公共），防回潮",
      dynamicRestrictedImport: "受限边界内的动态 import 目标无法静态解析，请改为明确模块路径（R4/R9）",
      unresolvedLoaderCall: "受限边界内的模块加载调用无法静态确定目标，请改为明确路径（R4/R10）",
    },
  },

  create(context) {
    const options = context.options[0] || {};
    const repoRoot = path.resolve(options.repoRoot || process.cwd());
    const prefixes = {
      filePrivate: options.filePrivate || 'f_',
      pkgInternal: options.pkgInternal || 'pkg_',
      testOnly: options.testOnly || 't_',
      internal: options.internal || '_',
    };
    const packageRoots = Object.entries(options.packageRoots || {}).map(([name, root]) => [name, path.resolve(repoRoot, root)]);
    const testPatterns = options.testFiles || [];
    const fixturePatterns = options.testFixtures || [];
    const filename = path.resolve(context.filename || context.getFilename());
    const relative = path.relative(repoRoot, filename).split(path.sep).join('/');
    const isTestFile = testPatterns.some((pattern) => minimatch(relative, pattern));
    const isTestFixture = fixturePatterns.some((pattern) => minimatch(relative, pattern));
    const consumerPackage = packageOf(filename, packageRoots);
    const sourceCode = context.sourceCode || context.getSourceCode();

    // 模块绑定登记：local 名 → { origin, kind: 'named'|'default'|'namespace', imported }
    const moduleBindings = new Map();
    // 加载函数变量（createRequire 结果 / require 别名）与其解析基准
    const loaderBindings = new Map();
    // lite 来源派生变量（绑定对象 → 来源模块绝对路径）
    const liteDerived = new Map();
    // 需要在 Program:exit 报告的动态加载节点（先收集，导出面检查后再统一报）
    const pendingLoadErrors = [];

    // 标识符所在作用域（绑定/引用统一入口）
    function scopeOf(identifier) {
      return sourceCode.getScope(identifier);
    }

    function originPackage(origin) {
      return packageOf(origin, packageRoots);
    }

    // 库实现判定：本文件位于受限包内（R9：库实现可定义并正确导出 t_ 测试接口）
    function isLibraryImplementation() {
      return packageRoots.some(([pkg]) => pkg === consumerPackage);
    }

    function isRestrictedOrigin(origin) {
      // 来源属于配置的受限包，或来源模块位于本仓但被包归属判定为受限包外——本规则只对
      // 配置的 packageRoots 包内模块建立受限归因（R2 的 f_/pkg_/t_ 约定主体）。
      const pkg = packageOf(origin, packageRoots);
      return packageRoots.some(([name]) => name === pkg);
    }

    function reportAccess(node, name, origin) {
      const kind = f_classify(name, prefixes);
      if (!kind) return false;
      if (kind === 'filePrivate') {
        // f_ 只允许定义文件内使用：导入与经模块对象访问一律跨文件，来源不限仓内或受限包（R2/SC-LINT-ROLE-021）。
        context.report({ node, messageId: 'filePrivateAccess', data: { name, prefix: prefixes.filePrivate.replace('_', '') } });
        return true;
      }
      if (kind === 'pkgInternal') {
        const target = originPackage(origin);
        // 跨包访问拒绝；测试角色对任何来源（含同包）的 pkg_ 均禁止（SC-LINT-ROLE-031）。
        if (target !== consumerPackage || isTestFile || isTestFixture) {
          context.report({ node, messageId: 'pkgInternalAccess', data: { name, file: relative, consumer: consumerPackage, target } });
          return true;
        }
        return false;
      }
      if (kind === 'testOnly') {
        if (!isTestFile && !isTestFixture) {
          context.report({ node, messageId: 'testOnlyAccess', data: { name, prefix: prefixes.testOnly.replace('_', ''), file: relative } });
          return true;
        }
        return false;
      }
      // internal '_'
      if (isTestFile || isTestFixture) {
        context.report({ node, messageId: 'internalAccess', data: { name, reason: '测试文件禁止依赖内部导出及内部句柄方法' } });
        return true;
      }
      if (originPackage(origin) !== consumerPackage) {
        context.report({ node, messageId: 'internalAccess', data: { name, reason: `产品外文件 ${relative} 禁止使用内部接口` } });
        return true;
      }
      return false;
    }

    // 成员链根解析：返回 { module: 原始模块路径, origin: 来源模块 } 或 null。
    function resolveBaseExpression(expr) {
      switch (expr.type) {
        case 'Identifier': {
          const scope = sourceCode.getScope(expr);
          const binding = scope.references.find((r) => r.identifier === expr)?.resolved || null;
          if (!binding) return null;
          if (moduleBindings.has(binding)) {
            const info = moduleBindings.get(binding);
            return { origin: info.origin, specifier: info.specifier };
          }
          if (liteDerived.has(binding)) return liteDerived.get(binding);
          return null;
        }
        case 'MemberExpression':
          return resolveBaseExpression(expr.object);
        case 'ChainExpression':
          return resolveBaseExpression(expr.expression);
        case 'CallExpression': {
          // R10：require / createRequire 别名加载与全局 require 直调的返回值即来源模块。
          // 配置声明的 require 全局经 eslint 作用域表现为无定义绑定（defs 为空），同样按加载器识别。
          if (expr.callee.type === 'Identifier') {
            const scope = sourceCode.getScope(expr.callee);
            const binding = scope.references.find((r) => r.identifier === expr.callee)?.resolved || null;
            const isGlobalRequire = expr.callee.name === 'require' && (!binding || binding.defs.length === 0);
            const isLoaderCall = (binding && loaderBindings.has(binding)) || isGlobalRequire;
            if (isLoaderCall) {
              const target = resolveLoadTarget(expr.arguments[0], expr);
              if (target && target.absolute) return { origin: target.absolute, specifier: target.specifier };
            }
          }
          // 仅模块/句柄标识符上的直接调用按 lite 返回句柄契约传播（mgr.command('x')）；
          // 经成员取值或链式调用的返回值（argv.slice(2)、readFileSync().split()）是普通数据，不再归因
          if (expr.callee.type === 'MemberExpression' && expr.callee.object.type === 'Identifier') {
            return resolveBaseExpression(expr.callee.object);
          }
          return null;
        }
        case 'AwaitExpression':
        case 'YieldExpression':
          return resolveBaseExpression(expr.argument);
        case 'ImportExpression': {
          const target = resolveLoadTarget(expr.source, expr);
          if (target && target.absolute) return { origin: target.absolute, specifier: target.specifier };
          return null;
        }
        case 'AssignmentExpression':
          return resolveBaseExpression(expr.right);
        case 'SequenceExpression':
          for (const part of expr.expressions) {
            const base = resolveBaseExpression(part);
            if (base) return base;
          }
          return null;
        default:
          return null;
      }
    }

    // 加载目标解析：字面量/无插值模板/可解析常量 → 绝对路径；node: 内置模块返回 builtin 标记
    // （不受限包归属）；否则 null（由调用方决定报错）。
    function resolveLoadTarget(arg, node) {
      const evaluated = evaluateStaticString(arg, sourceCode);
      if (!evaluated.resolved) return null;
      const specifier = evaluated.value;
      if (specifier.startsWith('node:')) return { specifier, builtin: true };
      if (packageNameOf(specifier) && !specifier.startsWith('.')) {
        const pkgName = packageNameOf(specifier);
        const root = packageRoots.find(([name]) => name === pkgName);
        if (!root) return { specifier, thirdParty: true };
        const subpath = specifier.slice(pkgName.length + 1);
        return { specifier, absolute: path.join(root[1], subpath) };
      }
      if (specifier.startsWith('.')) {
        return { specifier, absolute: path.resolve(path.dirname(filename), specifier) };
      }
      return { specifier, thirdParty: true };
    }

    function checkLoadExpression(arg, node) {
      const target = resolveLoadTarget(arg, node);
      if (target) return target;
      if (isTestFile || isTestFixture) {
        // 页面边界内无法静态确定目标的加载表达式报错（R4）；生产分区按 R10 由具体角色定。
        pendingLoadErrors.push(node);
      }
      return null;
    }

    // 解构属性登记：ObjectPattern 内静态键建立派生归因；silent 用于预扫描只登记不报告。
    function attributePattern(pattern, origin, silent) {
      for (const prop of pattern.properties) {
        if (prop.type === 'RestElement') continue;
        const key = prop.computed ? null : prop.key;
        const keyName = key ? (key.type === 'Identifier' ? key.name : String(key.value)) : null;
        if (prop.value.type === 'Identifier') {
          registerDerived(prop.value, origin);
        } else if (prop.value.type === 'ObjectPattern') {
          attributePattern(prop.value, origin, silent);
        } else if (prop.value.type === 'AssignmentPattern') {
          // 带默认值的解构：左侧为标识符时直接登记，嵌套模式继续递归
          if (prop.value.left.type === 'Identifier') registerDerived(prop.value.left, origin);
          else attributePattern(prop.value.left, origin, silent);
        }
        if (keyName && origin && !silent) {
          // 键名即受限接口名时按访问规则报错（const { _resolve: r } = manager）
          reportAccess(prop.key, keyName, origin);
        }
      }
    }

    function registerDerived(idNode, origin) {
      if (!origin || !isRestrictedOrigin(origin)) return;
      const scope = sourceCode.getScope(idNode);
      const binding = scope.set.get(idNode.name);
      if (binding) liteDerived.set(binding, { origin });
    }

    function attributeDeclarator(node, silent) {
      if (!node.init) return;
      if (node.id.type === 'Identifier') {
        const base = resolveBaseExpression(node.init);
        if (base) registerDerived(node.id, base.origin);
        return;
      }
      if (node.id.type === 'ObjectPattern') {
        const base = resolveBaseExpression(node.init);
        if (base) attributePattern(node.id, base.origin, silent);
      }
    }

    function checkMemberAccess(node) {
      // 数组下标习语：数值字面量下标不是接口名访问（argv[1]、lines[0]），跳过
      if (node.computed && node.property.type === 'Literal' && typeof node.property.value === 'number') return;
      const keyName = node.computed
        ? (() => {
          const evaluated = evaluateStaticString(node.property, sourceCode);
          return evaluated.resolved ? evaluated.value : null;
        })()
        : (node.property.type === 'Identifier' ? node.property.name : null);
      if (keyName === null) {
        // 动态键：受限基上的不可解析访问按口径报错
        const base = resolveBaseExpression(node.object);
        if (base && isRestrictedOrigin(base.origin)) {
          context.report({ node: node.property, messageId: 'unresolvedMember' });
        }
        return;
      }
      const base = resolveBaseExpression(node.object);
      if (base) reportAccess(node.property, keyName, base.origin);
    }

    // R9 间接消费：被调函数的实参若解析为受限来源，将其形参登记为派生绑定（同文件包装函数）。
    function attributeCallArguments(node) {
      if (node.callee.type !== 'Identifier') return;
      const scope = sourceCode.getScope(node.callee);
      const binding = scope.references.find((r) => r.identifier === node.callee)?.resolved || null;
      if (!binding) return;
      // 全局/隐式绑定 defs 可能为空（如内置 String），无可归因定义直接跳过
      const def = binding.defs[0];
      if (!def) return;
      const fnNode = def.type === 'FunctionName' ? def.node
        : (def.type === 'Variable' && def.node.init && (def.node.init.type === 'ArrowFunctionExpression' || def.node.init.type === 'FunctionExpression') ? def.node.init : null);
      if (!fnNode) return;
      node.arguments.forEach((arg, index) => {
        const param = fnNode.params[index];
        if (!param || param.type !== 'Identifier') return;
        const base = resolveBaseExpression(arg);
        if (base) registerDerived(param, base.origin);
      });
    }

    // 导入绑定登记：local 名 → 来源模块（按作用域绑定对象为键，R2/R9）。
    function registerImportDeclaration(node) {
      const specifier = node.source.value;
      const absolute = specifier.startsWith('.')
        ? path.resolve(path.dirname(filename), specifier)
        : (() => {
          const pkgName = packageNameOf(specifier);
          const root = pkgName && packageRoots.find(([name]) => name === pkgName);
          return root ? path.join(root[1], specifier.slice(pkgName.length + 1)) : null;
        })();
      for (const spec of node.specifiers) {
        const info = { origin: absolute, specifier, kind: spec.type === 'ImportDefaultSpecifier' ? 'default' : (spec.type === 'ImportNamespaceSpecifier' ? 'namespace' : 'named'), imported: spec.type === 'ImportDefaultSpecifier' ? 'default' : (spec.imported ? spec.imported.name : spec.local.name) };
        if (absolute) {
          const scope = sourceCode.getScope(spec.local);
          moduleBindings.set(scope.set.get(spec.local.name), info);
        }
      }
    }

    function checkExportedName(node, name, origin, surfaceOverride) {
      const kind = f_classify(name, prefixes);
      if (kind === 'filePrivate') {
        context.report({ node, messageId: 'filePrivateExport', data: { name } });
        return;
      }
      if (kind === 'internal') {
        context.report({ node, messageId: 'internalExport', data: { name } });
        return;
      }
      if (kind === 'testOnly' && !isTestFile && !isTestFixture && !isLibraryImplementation()) {
        // R9 公开别名禁令：t_ 接口以非 t_ 导出名对外暴露即报错；原名导出的 t_ 接口是否
        // 匹配当前调用方级别由 atb/access-levels 按引用位置判定（SC-LINT-ROLE-059）。
        const surface = surfaceOverride ?? name;
        if (!surface.startsWith(prefixes.testOnly)) {
          context.report({ node, messageId: 'testOnlyExport', data: { name, file: relative } });
        }
      }
    }

    // R10：判定赋值目标是否为 CommonJS 导出面，返回导出键
    // （exports.<key> / module.exports / module.exports.<key>；计算键按可解析值核验）
    function exportsFaceKey(left) {
      if (left.type !== 'MemberExpression') return null;
      const key = left.computed
        ? (evaluateStaticString(left.property, sourceCode).resolved ? String(evaluateStaticString(left.property, sourceCode).value) : null)
        : (left.property.type === 'Identifier' ? left.property.name : null);
      if (!key) return null;
      const obj = left.object;
      if (obj.type === 'Identifier') {
        if (obj.name === 'exports') return key;
        if (obj.name === 'module' && key === 'exports') return 'exports';
        return null;
      }
      if (obj.type === 'MemberExpression' && !obj.computed && obj.object.type === 'Identifier' && obj.object.name === 'module' && obj.property.type === 'Identifier' && obj.property.name === 'exports') {
        return key;
      }
      return null;
    }

    function checkIdentifierBindingName(node, name, defaultSurface = false) {
      // 局部声明名前缀检查只在导出面进行；此处不拦非导出局部（设计口径：避免误伤解构占位）。
      const kind = f_classify(name, prefixes);
      if (kind === 'filePrivate' || kind === 'internal') {
        context.report({ node, messageId: kind === 'filePrivate' ? 'filePrivateExport' : 'internalExport', data: { name } });
      } else if (kind === 'testOnly' && defaultSurface && !isTestFile && !isTestFixture && !isLibraryImplementation()) {
        // 默认导出面把 t_ 接口挂到无名默认入口，等同公开别名（R9）；具名 t_ 导出由
        // atb/access-levels 按引用位置判定级别。
        context.report({ node, messageId: 'testOnlyExport', data: { name, file: relative } });
      }
    }

    return {
      // 预扫描：先登记全部导入绑定与派生绑定，再把受限实参归因到被调函数形参（顺序无关，
      // 保证 R9 转调包装在成员访问检查前完成归因）。
      Program(node) {
        const walk = (current, visit) => {
          // 数组属性可含 null 洞（如 ArrayPattern.elements 的省略位），非 AST 节点跳过
          if (!current || typeof current.type !== 'string') return;
          visit(current);
          for (const key of Object.keys(current)) {
            if (['parent', 'loc', 'range', 'tokens'].includes(key)) continue;
            const value = current[key];
            if (Array.isArray(value)) value.forEach((item) => walk(item, visit));
            else if (value && typeof value === 'object' && typeof value.type === 'string') walk(value, visit);
          }
        };
        walk(node, (n) => {
          if (n.type === 'ImportDeclaration') registerImportDeclaration(n);
        });
        walk(node, (n) => {
          if (n.type === 'VariableDeclarator') attributeDeclarator(n, true);
        });
        walk(node, (n) => {
          if (n.type === 'CallExpression') attributeCallArguments(n);
        });
      },

      ImportDeclaration(node) {
        registerImportDeclaration(node);
        const specifier = node.source.value;
        const absolute = specifier.startsWith('.')
          ? path.resolve(path.dirname(filename), specifier)
          : (() => {
            const pkgName = packageNameOf(specifier);
            const root = pkgName && packageRoots.find(([name]) => name === pkgName);
            return root ? path.join(root[1], specifier.slice(pkgName.length + 1)) : null;
          })();
        // 仓内与受限包来源一律按导入名核验：f_ 跨文件、pkg_ 跨包/测试消费、t_ 生产消费与
        // 兼容期 _ 内部导入不再因来源在仓内而放行（SC-LINT-ROLE-021/031）。
        for (const spec of node.specifiers) {
          if (spec.type !== 'ImportSpecifier') continue;
          // 改名导入仍检查原导出名（R2/R3）；三方模块导出名按导出面口径核验
          if (absolute) reportAccess(spec.imported, spec.imported.name, absolute);
          else checkExportedName(spec.imported, spec.imported.name, absolute);
        }
      },

      ExportNamedDeclaration(node) {
        if (node.source) {
          const specifier = node.source.value;
          const pkgName = packageNameOf(specifier);
          const root = pkgName && packageRoots.find(([name]) => name === pkgName);
          const absolute = specifier.startsWith('.') ? path.resolve(path.dirname(filename), specifier) : (root ? path.join(root[1], specifier.slice(pkgName.length + 1)) : null);
          for (const spec of node.specifiers) {
            const exportedName = spec.local.name;
            const surfaceName = spec.exported.name ?? String(spec.exported.value ?? exportedName);
            if (absolute && isRestrictedOrigin(absolute)) reportAccess(spec.local, exportedName, absolute);
            else checkExportedName(spec.exported, exportedName, absolute, surfaceName);
          }
          return;
        }
        for (const spec of node.specifiers) {
          const scope = sourceCode.getScope(spec);
          const binding = scope.set.get(spec.local.name);
          const derived = binding && liteDerived.get(binding);
          const surfaceName = spec.exported.name ?? String(spec.exported.value ?? spec.local.name);
          if (derived) checkExportedName(spec.exported, spec.exported.name, derived.origin, surfaceName);
          else checkExportedName(spec.exported, spec.local.name, filename, surfaceName);
        }
        if (node.declaration) {
          // export 声明只可能是 Function/Class/VariableDeclaration；按声明形态取绑定标识符
          const ids = node.declaration.type === 'VariableDeclaration'
            ? node.declaration.declarations.flatMap((d) => (d.id.type === 'Identifier' ? [d.id] : []))
            : [node.declaration.id];
          for (const id of ids) checkIdentifierBindingName(id, id.name);
        }
      },

      ExportDefaultDeclaration(node) {
        const decl = node.declaration;
        if (decl.type === 'Identifier') {
          const scope = sourceCode.getScope(decl);
          const binding = scope.set.get(decl.name);
          const derived = binding && liteDerived.get(binding);
          if (derived) checkExportedName(decl, decl.name, derived.origin, 'default');
          else checkIdentifierBindingName(decl, decl.name, true);
          return;
        }
        if (decl.type === 'ObjectExpression') {
          for (const prop of decl.properties) {
            if (prop.type !== 'Property') continue;
            const keyName = prop.computed ? null : (prop.key.type === 'Identifier' ? prop.key.name : String(prop.key.value));
            if (keyName) checkExportedName(prop.key, keyName, filename);
            if (prop.value.type === 'Identifier') {
              const scope = sourceCode.getScope(prop.value);
              const binding = scope.set.get(prop.value.name);
              const derived = binding && liteDerived.get(binding);
              checkExportedName(prop.value, prop.value.name, derived ? derived.origin : filename, keyName ?? undefined);
            }
          }
        }
      },

      VariableDeclarator(node) {
        attributeDeclarator(node);
        // 加载函数登记：createRequire(...) 结果与 require 别名（R10：不按变量名认定身份）
        if (node.init && node.id.type === 'Identifier') {
          const init = node.init;
          if (init.type === 'CallExpression' && init.callee.type === 'Identifier') {
            // createRequire 按绑定识别（支持改名导入），不按局部函数名认定身份
            const calleeScope = sourceCode.getScope(init.callee);
            const calleeBinding = calleeScope.references.find((r) => r.identifier === init.callee)?.resolved || null;
            const importedName = calleeBinding && calleeBinding.defs.length > 0 && calleeBinding.defs[0].type === 'ImportBinding'
              ? (calleeBinding.defs[0].node.imported ? calleeBinding.defs[0].node.imported.name : calleeBinding.defs[0].node.local.name)
              : null;
            if (init.callee.name === 'createRequire' || importedName === 'createRequire') {
              const scope = sourceCode.getScope(node.id);
              loaderBindings.set(scope.set.get(node.id.name), { base: 'createRequire' });
              return;
            }
          }
          if (init.type === 'Identifier') {
            const scope = sourceCode.getScope(init);
            const binding = scope.references.find((r) => r.identifier === init)?.resolved || null;
            // 别名转传：既有 loader 再别名，或全局 require 本身转传（R10：const load = require）
            const isLoaderAlias = (binding && loaderBindings.has(binding)) || (!binding && init.name === 'require');
            if (isLoaderAlias) {
              const ownScope = sourceCode.getScope(node.id);
              loaderBindings.set(ownScope.set.get(node.id.name), { base: binding || 'globalRequire' });
            }
          }
        }
      },

      ImportExpression(node) {
        checkLoadExpression(node.source, node);
      },

      CallExpression(node) {
        // R9 转调包装：同文件内以受限绑定实参调用的函数，其对应形参在函数体内按来源归因
        attributeCallArguments(node);
        const callee = node.callee;
        // createRequire 结果调用、require 本体与别名转传调用（R10）
        if (callee.type === 'Identifier') {
          let isLoader = false;
          if (callee.name === 'require') {
            // CommonJS 环境下 require 为内置全局（无绑定或无定义的全局绑定）；module 脚本中的
            // 同名 loader 按登记判断
            const globalBinding = scopeOf(callee).set.get(callee.name);
            const isImplicitRequire = !globalBinding || globalBinding.defs.length === 0;
            isLoader = isImplicitRequire || loaderBindings.has(globalBinding);
          } else {
            isLoader = loaderBindings.has(scopeOf(callee).set.get(callee.name));
          }
          if (isLoader) {
            checkLoadExpression(node.arguments[0], node);
          }
          return;
        }
        if (callee.type === 'MemberExpression') {
          // 数值下标调用（handlers[0]()）不是接口名访问，跳过
          if (callee.computed && callee.property.type === 'Literal' && typeof callee.property.value === 'number') return;
          // require('x').prop 形态与 loader 别名 .call 形态经 resolveBaseExpression 命中
          const base = resolveBaseExpression(callee.object);
          if (base) {
            const evaluated = callee.computed ? evaluateStaticString(callee.property, sourceCode) : { resolved: true, value: callee.property.name };
            if (evaluated.resolved) reportAccess(callee.property, evaluated.value, base.origin);
            else if (isRestrictedOrigin(base.origin)) context.report({ node: callee.property, messageId: 'unresolvedMember' });
            return;
          }
        }
      },

      AssignmentExpression(node) {
        const left = node.left;
        // R9/R10 别名传播：saved = mgr 形式的受限绑定转存同样按来源归因
        if (left.type === 'Identifier' && !left.computed) {
          const base = resolveBaseExpression(node.right);
          if (base) registerDerived(left, base.origin);
        }
        // R10 CommonJS 导出面（exports.* / module.exports = … / module.exports.* = …）
        const faceKey = exportsFaceKey(left);
        if (!faceKey) return;
        const scope = sourceCode.getScope(node);
        if (faceKey !== 'exports') {
          const binding = scope.set.get(faceKey);
          if (binding && liteDerived.has(binding)) {
            checkExportedName(left.property, faceKey, liteDerived.get(binding).origin);
            return;
          }
          checkExportedName(left.property, faceKey, filename);
          return;
        }
        // module.exports = {...|fn}：对象键与函数名均按导出面核验
        if (node.right.type === 'ObjectExpression') {
          for (const prop of node.right.properties) {
            if (prop.type !== 'Property') continue;
            const evaluatedPropKey = prop.computed ? evaluateStaticString(prop.key, sourceCode) : { resolved: true, value: prop.key.name };
            const propKey = evaluatedPropKey.resolved ? String(evaluatedPropKey.value) : null;
            if (propKey) checkExportedName(prop.key, propKey, filename);
            if (prop.value.type === 'Identifier') {
              const valueBinding = scope.set.get(prop.value.name);
              const derived = valueBinding && liteDerived.get(valueBinding);
              checkExportedName(prop.value, prop.value.name, derived ? derived.origin : filename);
            }
          }
          return;
        }
        if (node.right.type === 'Identifier') {
          const valueBinding = scope.set.get(node.right.name);
          const derived = valueBinding && liteDerived.get(valueBinding);
          if (derived) checkExportedName(node.right, node.right.name, derived.origin);
          else checkIdentifierBindingName(node.right, node.right.name);
        }
      },

      MemberExpression(node) {
        // 命名空间/默认对象成员访问与句柄成员访问统一走归因检查；父节点为 CallExpression 时
        // 由 CallExpression 分支处理 callee，避免重复上报。
        if (node.parent && node.parent.type === 'CallExpression' && node.parent.callee === node) return;
        checkMemberAccess(node);
      },

      'Program:exit'() {
        for (const node of pendingLoadErrors) {
          const isImport = node.type === 'ImportExpression';
          context.report({
            node,
            messageId: isImport ? 'dynamicRestrictedImport' : 'unresolvedLoaderCall',
          });
        }
      },
    };
  },
};
