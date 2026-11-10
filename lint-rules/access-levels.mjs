// atb/access-levels — 定义侧访问级别分级检查（REQ-20261031-001 SC-LINT-ROLE-006/059，R3）。
// 接口级别按当前实际引用位置取最小权限：仅定义文件内使用要求 f_，同包生产/工具跨文件调用
// 要求 pkg_，仅测试文件跨文件调用要求 t_，跨包生产调用要求公开接口；生产与测试共同消费、
// 或测试与页面共同消费时只有公开接口能同时满足双方权限。级别声明过宽（如未导出实现不用
// f_）与过窄（t_ 被跨包生产消费）均报错，诊断定位到定义行。
// 消费方经仓库与登记受限包的真实导入关系归因（静态扫描，不执行模块）；导出接口的级别核验
// 以定义处带访问级别声明注释（行首「私有：/内部：/测试专用：/外部：」）为触发——未声明
// 级别的存量导出待注释补齐后纳入分级迁移，本轮不强制改名；未导出实现一律要求 f_（模块顶层
// 初始化序列豁免除外）；对象/类/默认导出面与测试分区文件不在本规则范围；导出但暂无消费方
// 的接口不在此判定（无用导出由无用代码规则另行检查）。
// 消费索引按仓库根进程级缓存，并以扫描树指纹（路径+大小）校验：文件集变化即重建，防止同
// 进程多次检查之间内存卷被重播种后读到过期归因。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { minimatch, realpath } from './lib/attributions.mjs';

const LEVEL_TEXT = {
  filePrivate: 'f_（文件私有）',
  pkgInternal: 'pkg_（包内协作）',
  testOnly: 't_（测试专用）',
  public: '公开接口',
};
const LEVEL_REASON = {
  filePrivate: '仅定义文件内使用',
  pkgInternal: '同包生产或工具跨文件调用',
  testOnly: '仅测试文件跨文件调用',
  public: '跨包生产调用或生产与测试共同消费',
};
// 访问级别声明注释（与方法级权限注释口径一致）：注释行以「私有：/内部：/测试专用：/外部：」
// 开头才视为显式声明级别；正文偶然出现的内部/外部等词不构成声明。
const LEVEL_TAG_RE = /(?:^|\n)\s*\*?\s*(?:私有|内部|测试专用|外部)\s*[：:]/;

// 跨行安全的具名导入扫描：import { a, b as c } from 'x' / export { a } from 'x'。
const NAMED_IMPORT = /\b(?:import|export)\s+(\{[^}]*\})\s*from\s*['"]([^'"]+)['"]/g;

function f_classifyPrefix(name) {
  if (name.startsWith('f_')) return 'filePrivate';
  if (name.startsWith('pkg_')) return 'pkgInternal';
  if (name.startsWith('t_')) return 'testOnly';
  return 'public';
}

export default {
  meta: {
    type: 'problem',
    docs: { description: '定义侧访问级别分级：按当前引用位置核验 f_/pkg_/t_/公开最小权限（REQ-20261031-001）' },
    schema: [{
      type: 'object',
      properties: {
        repoRoot: { type: 'string' },
        packageRoots: { type: 'object', additionalProperties: { type: 'string' } },
        testPatterns: { type: 'array', items: { type: 'string' } },
        scanRoots: { type: 'array', items: { type: 'string' } },
      },
      additionalProperties: false,
    }],
    messages: {
      levelMismatch: "接口 '{{name}}' 访问级别与当前引用位置不符：按当前调用方应为 {{level}}（{{reason}}），当前声明的级别不满足最小权限，请调整前缀与导出面并同步调用点（REQ-20261031-001）",
    },
  },

  create(context) {
    const options = context.options[0] || {};
    const repoRoot = path.resolve(options.repoRoot || process.cwd());
    const packageRoots = Object.entries(options.packageRoots || {}).map(([name, root]) => [name, path.resolve(repoRoot, root)]);
    const testPatterns = options.testPatterns || ['scripts/tests/**'];
    const scanRoots = (options.scanRoots || ['scripts', 'lint-rules', 'commands', 'hooks']).map((r) => path.resolve(repoRoot, r));
    const filename = path.resolve(context.filename || context.getFilename());
    const relative = path.relative(repoRoot, filename).split(path.sep).join('/');
    const realFile = realpath(filename);

    // 受限包内与仓库根之外的文件由其所属仓库的规则覆盖；测试分区文件不按生产定义分级。
    const inPackage = packageRoots.some(([, root]) => {
      const realRoot = realpath(root);
      return realFile === realRoot || realFile.startsWith(`${realRoot}${path.sep}`);
    });
    if (inPackage || relative.startsWith('../') || testPatterns.some((pattern) => minimatch(relative, pattern))) return {};
    const sourceCode = context.sourceCode || context.getSourceCode();

    // 扫描树指纹（只 stat 不读内容）：文件集或大小变化即失效，供进程级缓存校验。
    function treeFingerprint() {
      const entries = [];
      const statEntry = (file) => {
        try {
          entries.push(`${file}:${fs.statSync(file).size}`);
        } catch {
          entries.push(`${file}:-`);
        }
      };
      const walkStat = (dir) => {
        let listing;
        try {
          listing = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
          entries.push(`${dir}:-`);
          return;
        }
        for (const entry of listing) {
          const p = path.join(dir, entry.name);
          if (entry.isDirectory()) walkStat(p);
          else if (/\.(mjs|cjs|js)$/.test(entry.name)) statEntry(p);
        }
      };
      for (const root of scanRoots) walkStat(root);
      statEntry(path.join(repoRoot, 'eslint.config.mjs'));
      for (const [, root] of packageRoots) walkStat(root);
      return entries.sort().join('|');
    }

    // 消费索引（进程级缓存，按仓库根隔离 + 树指纹校验）：
    // 目标模块绝对路径 → Map(导出名 → Set(导入方绝对路径))。
    const indexCache = globalThis.__atbAccessLevelIndex || (globalThis.__atbAccessLevelIndex = new Map());
    function consumerIndex() {
      const fingerprint = treeFingerprint();
      const cached = indexCache.get(repoRoot);
      if (cached && cached.fingerprint === fingerprint) return cached.index;
      const index = new Map();
      const record = (target, name, importer) => {
        if (!index.has(target)) index.set(target, new Map());
        const names = index.get(target);
        if (!names.has(name)) names.set(name, new Set());
        names.get(name).add(importer);
      };
      const scanFile = (file) => {
        let source;
        try {
          source = fs.readFileSync(file, 'utf8');
        } catch {
          return;
        }
        for (const match of source.matchAll(NAMED_IMPORT)) {
          const specifier = match[2];
          if (!specifier.startsWith('.')) continue;
          const target = path.resolve(path.dirname(file), specifier);
          for (const part of match[1].slice(1, -1).split(',')) {
            const imported = part.split(/\s+as\s+/)[0].trim();
            if (imported) record(target, imported, file);
          }
        }
      };
      const walk = (dir) => {
        let entries;
        try {
          entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
          return;
        }
        for (const entry of entries) {
          const p = path.join(dir, entry.name);
          if (entry.isDirectory()) walk(p);
          else if (/\.(mjs|cjs|js)$/.test(entry.name)) scanFile(p);
        }
      };
      for (const root of scanRoots) walk(root);
      scanFile(path.join(repoRoot, 'eslint.config.mjs'));
      for (const [, root] of packageRoots) walk(root);
      indexCache.set(repoRoot, { fingerprint, index });
      return index;
    }

    function consumerKind(importer) {
      const realImporter = realpath(importer);
      for (const [, root] of packageRoots) {
        const realRoot = realpath(root);
        if (realImporter === realRoot || realImporter.startsWith(`${realRoot}${path.sep}`)) return 'external';
      }
      const importerRel = path.relative(repoRoot, importer).split(path.sep).join('/');
      if (testPatterns.some((pattern) => minimatch(importerRel, pattern))) return 'test';
      return 'production';
    }

    // 按当前引用位置推导最小权限级别。
    function requiredLevel(exported, consumers) {
      if (!exported) return 'filePrivate';
      if (!consumers || consumers.size === 0) return null;
      let hasTest = false;
      let hasProduction = false;
      let hasExternal = false;
      for (const importer of consumers) {
        const kind = consumerKind(importer);
        if (kind === 'external') hasExternal = true;
        else if (kind === 'test') hasTest = true;
        else hasProduction = true;
      }
      if (hasExternal) return 'public';
      if (hasProduction && hasTest) return 'public';
      if (hasProduction) return 'pkgInternal';
      if (hasTest) return 'testOnly';
      return null;
    }

    // 初始化序列豁免（SC-LINT-ROLE-019/011）：模块顶层启动/装配序列直接调用的函数不按接口
    // 分级——引用要么是顶层的裸调用语句（副作用/初始化），要么位于顶层声明初始化表达式内
    // （导出值装配）；实参位置嵌套调用、嵌套函数体内调用与经导出面可达的引用仍要求 f_。
    function isBootstrapReference(identifier) {
      const call = identifier.parent;
      if (!call || call.type !== 'CallExpression' || call.callee !== identifier) return false;
      let current = call.parent;
      while (current && current.type !== 'Program') {
        switch (current.type) {
          case 'FunctionDeclaration':
          case 'FunctionExpression':
          case 'ArrowFunctionExpression':
          case 'CallExpression':
            return false;
          case 'ExpressionStatement':
            return Boolean(current.parent && current.parent.type === 'Program');
          case 'VariableDeclarator': {
            const declaration = current.parent;
            const holder = declaration && declaration.parent;
            return Boolean(holder && (holder.type === 'Program'
              || (holder.type === 'ExportNamedDeclaration' && holder.parent && holder.parent.type === 'Program')));
          }
          default:
            current = current.parent;
        }
      }
      return false;
    }

    function isInitOnlyBinding(scope, name) {
      const binding = scope.set.get(name);
      if (!binding || binding.references.length === 0) return true;
      return binding.references.every((reference) => isBootstrapReference(reference.identifier));
    }

    // 定义处是否带有访问级别声明注释（行首 私有：/内部：/测试专用：/外部：）：导出接口的级别
    // 核验以显式声明为触发，未声明的存量导出待注释补齐后纳入分级迁移。
    function hasLevelAnnotation(anchorNode) {
      const comments = sourceCode.getCommentsBefore(anchorNode);
      return comments.some((comment) => LEVEL_TAG_RE.test(comment.value));
    }

    function checkDefinition(idNode, name, exported, annotated) {
      const declared = f_classifyPrefix(name);
      if (!exported) {
        // 声明标识符沿作用域向上找到实际持有绑定声明的作用域（sourceType module 下顶层绑定
        // 位于 global scope 的 module 子作用域；函数声明 id 的 getScope 返回函数自身作用域）
        let declarationScope = sourceCode.getScope(idNode);
        while (declarationScope && !declarationScope.set.has(name)) declarationScope = declarationScope.upper;
        if (declarationScope && isInitOnlyBinding(declarationScope, name)) return;
      } else if (!annotated) {
        return;
      }
      const consumers = consumerIndex().get(filename)?.get(name);
      const required = requiredLevel(exported, consumers);
      if (!required || required === declared) return;
      context.report({
        node: idNode,
        messageId: 'levelMismatch',
        data: { name, level: LEVEL_TEXT[required], reason: LEVEL_REASON[required] },
      });
    }

    return {
      Program(programNode) {
        // 导出名单：export 列表（无 source）把既有顶层绑定挂入导出面。
        const exportedNames = new Set();
        for (const stmt of programNode.body) {
          if (stmt.type === 'ExportNamedDeclaration' && !stmt.source) {
            for (const spec of stmt.specifiers) exportedNames.add(spec.local.name);
          }
        }
        for (const stmt of programNode.body) {
          const isExported = (name) => exportedNames.has(name);
          if (stmt.type === 'FunctionDeclaration' && stmt.id) {
            checkDefinition(stmt.id, stmt.id.name, isExported(stmt.id.name), isExported(stmt.id.name) && hasLevelAnnotation(stmt));
            continue;
          }
          if (stmt.type === 'ExportNamedDeclaration' && stmt.declaration) {
            const decl = stmt.declaration;
            if (decl.type === 'FunctionDeclaration' && decl.id) {
              checkDefinition(decl.id, decl.id.name, true, hasLevelAnnotation(stmt));
            } else if (decl.type === 'VariableDeclaration') {
              for (const declarator of decl.declarations) {
                if (declarator.id.type === 'Identifier' && declarator.init
                  && ['ArrowFunctionExpression', 'FunctionExpression'].includes(declarator.init.type)) {
                  checkDefinition(declarator.id, declarator.id.name, true, hasLevelAnnotation(stmt));
                }
              }
            }
            continue;
          }
          if (stmt.type === 'VariableDeclaration') {
            for (const declarator of stmt.declarations) {
              if (declarator.id.type === 'Identifier' && declarator.init
                && ['ArrowFunctionExpression', 'FunctionExpression'].includes(declarator.init.type)) {
                checkDefinition(declarator.id, declarator.id.name, isExported(declarator.id.name), isExported(declarator.id.name) && hasLevelAnnotation(stmt));
              }
            }
          }
        }
      },
    };
  },
};
