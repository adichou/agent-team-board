// atb/method-access-comment — lite 模块方法访问级别注释核验（REQ-20261031-001 R3）。
// 受检范围：packageRoots 内的实现文件（测试文件排除）。方法定义（类方法、对象方法、
// 具名函数声明）须在紧邻注释标明访问级别：f_ 前缀对应「私有」、pkg_ 前缀对应「内部」、
// t_ 前缀对应「测试专用」、无前缀公共方法对应「外部」；兼容期 _ 前缀按「内部」核验。
// 缺失分类报错；注释标注与方法名前缀、导出情况矛盾报错（如无前缀导出方法标注「私有」）。
// 同一实现的引用（调用处）不要求重复添加注释；非 lite 模块文件不受检。
import path from 'node:path';
import { minimatch, realpath } from './lib/attributions.mjs';

const DEFAULT_TAGS = { filePrivate: '私有', pkgInternal: '内部', testOnly: '测试专用', public: '外部' };
const DEFAULT_TEST_PATTERNS = ['**/tests/**', '**/*.test.mjs'];

function f_classify(name, prefixes) {
  if (name.startsWith(prefixes.filePrivate)) return 'filePrivate';
  if (name.startsWith(prefixes.pkgInternal)) return 'pkgInternal';
  if (name.startsWith(prefixes.testOnly)) return 'testOnly';
  if (name.startsWith(prefixes.internal)) return 'pkgInternal';
  return 'public';
}

function f_definedName(node) {
  if (node.type === 'MethodDefinition' || node.type === 'Property' || node.type === 'PropertyDefinition') {
    if (node.computed) return null;
    if (node.key.type === 'Identifier') return node.key.name;
    if (node.key.type === 'Literal' && typeof node.key.value === 'string') return node.key.value;
    return null;
  }
  // 仅剩 FunctionDeclaration（调用方为四类 visitor）；匿名导出函数无 id 返回 null
  return node.id ? node.id.name : null;
}

function f_isExportedDefinition(node) {
  let current = node.parent;
  while (current) {
    if (current.type === 'ExportNamedDeclaration' || current.type === 'ExportDefaultDeclaration') return true;
    if (current.type === 'Program' || current.type === 'CallExpression') return false;
    current = current.parent;
  }
  return false;
}

export default {
  meta: {
    type: 'problem',
    docs: { description: 'lite 模块方法访问级别注释核验：私有/内部/测试专用/外部（REQ-20261031-001 R3）' },
    schema: [{
      type: 'object',
      properties: {
        repoRoot: { type: 'string' },
        packageRoots: { type: 'object', additionalProperties: { type: 'string' } },
        tags: {
          type: 'object',
          properties: {
            filePrivate: { type: 'string' },
            pkgInternal: { type: 'string' },
            testOnly: { type: 'string' },
            public: { type: 'string' },
          },
          additionalProperties: false,
        },
        testPatterns: { type: 'array', items: { type: 'string' } },
      },
      additionalProperties: false,
    }],
    messages: {
      methodCommentMissing: "lite 模块方法 '{{name}}' 缺少「{{tag}}」访问级别注释（R3）：方法注释须标明私有／内部／测试专用／外部",
      methodCommentConflict: "lite 模块方法 '{{name}}' 注释标注「{{found}}」与访问级别「{{tag}}」矛盾（{{reason}}）（R3）",
    },
  },

  create(context) {
    const options = context.options[0] || {};
    const repoRoot = path.resolve(options.repoRoot || process.cwd());
    const packageRoots = Object.entries(options.packageRoots || {}).map(([name, root]) => [name, path.resolve(repoRoot, root)]);
    const tags = { ...DEFAULT_TAGS, ...(options.tags || {}) };
    const testPatterns = options.testPatterns || DEFAULT_TEST_PATTERNS;
    const filename = path.resolve(context.filename || context.getFilename());
    const realFile = realpath(filename);
    const inPackage = packageRoots.some(([, root]) => realFile === realpath(root) || realFile.startsWith(`${realpath(root)}${path.sep}`));
    const relative = path.relative(repoRoot, realFile).split(path.sep).join('/');
    if (!inPackage || testPatterns.some((pattern) => minimatch(relative, pattern))) return {};

    const sourceCode = context.sourceCode || context.getSourceCode();
    const allTags = Object.values(tags);

    // 库实现文件（定义并导出 t_ 测试接口，R9）不按本仓消费侧规则要求注释：litenvi-node 仓
    // 双侧部署同规则自行核验其实现注释，本仓侧重复要求会造成双仓口径漂移；未提供 t_ 接口的
    // lite 模块仍按本规则核验（SC-LINT-ROLE-008/009 分工）。
    const source = sourceCode.getText();
    if (/(?:^|\n)\s*(?:export\s+)?(?:async\s+)?function\s+t_|[{,]\s*t_[\w$]+\s*\(/.test(source)) return {};

    function methodNodeName(node) {
      // 方法主体节点：MethodDefinition/Property 的函数值与函数声明本身；
      // 未匹配前三类时到访节点必为 FunctionDeclaration（visitor 只注册四类）
      if (node.type === 'MethodDefinition' || node.type === 'Property' || node.type === 'PropertyDefinition') {
        if (!node.value || !['FunctionExpression', 'ArrowFunctionExpression'].includes(node.value.type)) return null;
        return node;
      }
      return node;
    }

    function checkDefinition(node) {
      const defined = methodNodeName(node);
      if (!defined) return;
      const name = f_definedName(defined);
      if (!name) return;
      const kind = f_classify(name, { filePrivate: 'f_', pkgInternal: 'pkg_', testOnly: 't_', internal: '_' });
      const expectedTag = tags[kind];
      // 导出函数的注释锚点取 export 语句（注释紧邻 export 关键字之前）
      const anchor = defined.type === 'FunctionDeclaration' && node.parent
      && (node.parent.type === 'ExportNamedDeclaration' || node.parent.type === 'ExportDefaultDeclaration') ? node.parent : node;
      const comments = sourceCode.getCommentsBefore(anchor);
      const commentText = comments.map((c) => (c.type === 'Block' ? c.value.replace(/\*/g, ' ') : c.value)).join(' ');
      const present = allTags.filter((tag) => commentText.includes(tag));
      if (present.length === 0) {
        context.report({ node: defined.type === 'FunctionDeclaration' ? defined.id : defined.key, messageId: 'methodCommentMissing', data: { name, tag: expectedTag } });
        return;
      }
      if (!present.includes(expectedTag)) {
        const reason = kind === 'public' && f_isExportedDefinition(defined) ? '无前缀公共方法已对外导出' : '与方法名前缀不符';
        context.report({ node: defined.type === 'FunctionDeclaration' ? defined.id : defined.key, messageId: 'methodCommentConflict', data: { name, found: present.join('／'), tag: expectedTag, reason } });
      }
    }

    return {
      MethodDefinition: checkDefinition,
      Property: checkDefinition,
      PropertyDefinition: checkDefinition,
      FunctionDeclaration: checkDefinition,
    };
  },
};
