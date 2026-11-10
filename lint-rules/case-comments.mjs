// atb/case-comments — SC 用例注释归属检查（REQ-20261031-001 R5 注释细化表）。
// 通过 node:test 真实绑定取得用例注册调用与回调范围，将注释按位置归属：紧邻头注释须含
// 非空「场景：」与至少一个格式有效的 REQ-/BUG- 单号（兼容「单号 REQ-…」「单号：REQ-…」与
// 多行注释）；体内须有非空「输入：」；预期分组前须有「预期 N：」（从 1 连续递增、不重复
// 不倒序；「1b」等子编号归并到同组）或兼容配置的单组「预期：」，且分组内须有认可断言。
// 占位词（待补充/TODO）不算有效内容；文件头、前一用例与字符串中的标记不判为合规。
// 单号存在性与来源映射由集中核验承担；不自动补写注释内容。
import path from 'node:path';
import { minimatch } from './lib/attributions.mjs';

const ITEM_ID = /\b(?:REQ|BUG)-\d{8}-\d{3}\b/;
const PLACEHOLDERS = ['待补充', 'TODO'];

function f_commentText(comment) {
  return comment.type === 'Block' ? comment.value.replace(/\*/g, ' ') : comment.value;
}

function f_markerContent(text, marker) {
  const index = text.indexOf(marker);
  if (index === -1) return null;
  const rest = text.slice(index + marker.length).replace(/^[:：]?\s*/, '');
  return rest.split('\n').map((line) => line.trim()).filter(Boolean).join(' ').trim();
}

function f_isPlaceholder(content) {
  if (!content) return true;
  const compact = content.replace(/\s/g, '');
  return PLACEHOLDERS.some((word) => compact.startsWith(word) && compact.length <= word.length + 4);
}

export default {
  meta: {
    type: 'problem',
    docs: { description: 'SC 用例注释归属检查：场景/单号/输入/预期的位置、非空内容、编号与断言关联（REQ-20261031-001 R5）' },
    schema: [{
      type: 'object',
      properties: {
        repoRoot: { type: 'string' },
        testRunnerSource: { type: 'string' },
        assertSource: { type: 'string' },
        expectSource: { type: 'string' },
        assertionHelperNames: { type: 'array', items: { type: 'string' } },
        allowSingleUnnumberedExpect: { type: 'boolean' },
        exceptionFiles: { type: 'array', items: { type: 'string' } },
      },
      additionalProperties: false,
    }],
    messages: {
      missingScenario: '用例 {{title}} 缺少紧邻头注释的非空「场景：」说明（R5）：文件头说明不能代替用例头注释',
      missingItemNumber: '用例 {{title}} 的场景注释缺少格式有效的 REQ-/BUG- 单号（R5）',
      missingInput: '用例 {{title}} 体内缺少非空「输入：」说明（R5）',
      expectNumbering: '用例 {{title}} 的预期编号{{detail}}（R5）：采用编号时须从 1 连续递增、不重复不倒序',
      expectGroupNoAssertion: '用例 {{title}} 的{{group}}分组内缺少可识别断言（assert/expect/认可 helper）（R5）',
      expectPlaceholder: '用例 {{title}} 的预期说明为占位内容（R5）',
    },
  },

  create(context) {
    const options = context.options[0] || {};
    const repoRoot = path.resolve(options.repoRoot || process.cwd());
    const filename = path.resolve(context.filename || context.getFilename());
    const relative = path.relative(repoRoot, filename).split(path.sep).join('/');
    const isException = (options.exceptionFiles || []).some((pattern) => minimatch(relative, pattern));
    const sourceCode = context.sourceCode || context.getSourceCode();
    const helpers = new Set(options.assertionHelperNames || []);
    const allowSingle = options.allowSingleUnnumberedExpect !== false;
    const runnerBindings = new Map(); // 绑定 → 导入名（仅 test/it 注册按用例核验，hook 不算用例）
    const assertBindings = new Set();
    const expectBindings = new Set();

    function bindingOf(identifier) {
      return sourceCode.getScope(identifier).references.find((r) => r.identifier === identifier)?.resolved || null;
    }

    // 按作用域绑定对象登记（引用归因以 binding 为键），改名导入仍命中
    function addBinding(set, identifier) {
      set.add(sourceCode.getScope(identifier).set.get(identifier.name));
    }

    function registerImport(node) {
      const spec = node.source.value;
      if (spec === (options.testRunnerSource || 'node:test')) {
        // 记录导入名：test/it 是用例注册；before/after 等 hook 不按用例核验注释
        for (const s of node.specifiers) {
          runnerBindings.set(sourceCode.getScope(s.local).set.get(s.local.name), s.type === 'ImportSpecifier' && s.imported ? s.imported.name : s.local.name);
        }
      }
      if (spec === (options.assertSource || 'node:assert/strict') || spec === 'node:assert') {
        for (const s of node.specifiers) {
          if (s.type === 'ImportDefaultSpecifier' || s.type === 'ImportNamespaceSpecifier') addBinding(assertBindings, s.local);
          else if (s.imported.name === 'default') addBinding(assertBindings, s.local);
        }
      }
      if (spec === (options.expectSource || '@playwright/test')) {
        for (const s of node.specifiers) {
          if (s.type === 'ImportSpecifier' && s.imported.name === 'expect') addBinding(expectBindings, s.local);
        }
      }
    }

    function isAssertionCall(node) {
      if (node.type !== 'CallExpression') return false;
      if (node.callee.type === 'MemberExpression') {
        if (node.callee.object.type === 'Identifier') {
          const binding = bindingOf(node.callee.object);
          if (binding && (assertBindings.has(binding) || expectBindings.has(binding))) return true;
        }
        // expect(...).matcher / assert(...).matcher 链式断言
        if (node.callee.object.type === 'CallExpression' && node.callee.object.callee.type === 'Identifier') {
          const binding = bindingOf(node.callee.object.callee);
          if (binding && (expectBindings.has(binding) || assertBindings.has(binding))) return true;
        }
      }
      if (node.callee.type === 'Identifier') {
        const binding = bindingOf(node.callee);
        if (binding && (expectBindings.has(binding) || assertBindings.has(binding))) return true;
        if (helpers.has(node.callee.name)) return true;
      }
      return false;
    }

    function walkNodes(root, visit) {
      const stack = [root];
      while (stack.length > 0) {
        const node = stack.pop();
        // 数组模式省略位在 AST 中为 null，压栈后需跳过（null.type 会抛错）
        if (!node || typeof node.type !== 'string') continue;
        if (visit(node) === true) return true;
        for (const key of Object.keys(node)) {
          if (['parent', 'loc', 'range', 'tokens', 'comments'].includes(key)) continue;
          const value = node[key];
          if (Array.isArray(value)) {
            for (const item of value) stack.push(item);
          } else if (value && typeof value === 'object') {
            stack.push(value);
          }
        }
      }
      return false;
    }

    // 头注释：紧邻注册语句的连续注释组（允许空行分隔，不跨越代码语句）。
    function headComments(callNode) {
      let statement = callNode;
      while (statement.parent && !['ExpressionStatement', 'VariableDeclaration', 'ReturnStatement'].includes(statement.parent.type)) {
        statement = statement.parent;
      }
      const all = sourceCode.getAllComments();
      if (all.length === 0) return [];
      const last = [...all].reverse().find((c) => c.range[1] <= statement.range[0]);
      if (!last) return [];
      const betweenLast = sourceCode.text.slice(last.range[1], statement.range[0]);
      if (/[^\s/]/.test(betweenLast.replace(/\/\*/g, '').replace(/\*\//g, ''))) return [];
      const group = [last];
      const index = all.indexOf(last);
      for (let i = index - 1; i >= 0; i -= 1) {
        const prev = all[i];
        const between = sourceCode.text.slice(prev.range[1], group[0].range[0]);
        if (/[^\s]/.test(between)) break;
        group.unshift(prev);
      }
      return group;
    }

    function checkCase(node, title) {
      if (isException) return;
      // 1) 场景头注释
      const comments = headComments(node);
      const headText = comments.map(f_commentText).join('\n');
      const scenario = f_markerContent(headText, '场景');
      if (!scenario || f_isPlaceholder(scenario)) {
        context.report({ node, messageId: 'missingScenario', data: { title } });
        return;
      }
      if (!ITEM_ID.test(headText)) {
        context.report({ node, messageId: 'missingItemNumber', data: { title } });
        return;
      }
      // 2) 体内输入（限定回调范围；字符串不判合规）
      const fns = node.arguments.filter((a) => a.type === 'ArrowFunctionExpression' || a.type === 'FunctionExpression');
      const fn = fns[fns.length - 1];
      if (!fn || !fn.body || fn.body.type !== 'BlockStatement') return;
      const inner = sourceCode.getCommentsInside(fn.body);
      const hasInput = inner.some((c) => {
        const content = f_markerContent(f_commentText(c), '输入');
        return content !== null && !f_isPlaceholder(content);
      });
      if (!hasInput) {
        context.report({ node, messageId: 'missingInput', data: { title } });
        return;
      }
      // 3) 预期分组：编号连续性（子编号 a/b 归并同组）+ 占位检查 + 分组内断言
      const expectComments = inner
        .filter((c) => /预期\s*\d*[a-zA-Z]*\s*[:：]/.test(f_commentText(c)))
        .sort((a, b) => a.range[0] - b.range[0]);
      let numbered = 0;
      let unnumbered = 0;
      let previous = 0;
      let previousSub = false;
      for (const comment of expectComments) {
        const text = f_commentText(comment);
        const numberedMatch = text.match(/预期\s*(\d+)([a-zA-Z]*)\s*[:：]/);
        if (numberedMatch) {
          const current = Number(numberedMatch[1]);
          const sub = Boolean(numberedMatch[2]);
          numbered += 1;
          // 顺序递增或同组子编号（1b 等）放行；重复、倒序与跳号均报
          const sequential = current === previous + 1;
          const sameGroup = current === previous && (sub || previousSub);
          if (!sequential && !sameGroup) {
            context.report({ node: comment, messageId: 'expectNumbering', data: { title, detail: `为 ${current}，应为 ${previous + 1}` } });
          }
          previous = Math.max(previous, current);
          previousSub = sub;
        } else {
          unnumbered += 1;
          if (!allowSingle || numbered > 0 || unnumbered > 1) {
            context.report({ node: comment, messageId: 'expectNumbering', data: { title, detail: '混用无编号「预期：」（仅单组兼容）' } });
          }
        }
        if (f_isPlaceholder(numberedMatch
          ? text.slice((numberedMatch.index || 0) + numberedMatch[0].length)
          : f_markerContent(text, '预期'))) {
          context.report({ node: comment, messageId: 'expectPlaceholder', data: { title } });
          continue;
        }
        const laterMarkers = inner.filter((c) => c.range[0] > comment.range[1] && /(?:预期\s*\d*[a-zA-Z]*\s*[:：]|输入\s*[:：])/.test(f_commentText(c))).sort((a, b) => a.range[0] - b.range[0]);
        const groupEnd = laterMarkers.length > 0 ? laterMarkers[0].range[0] : fn.body.range[1] - 1;
        const hasAssertion = walkNodes(fn.body, (n) => {
          if (!n.range || n.range[0] < comment.range[1] || n.range[0] >= groupEnd) return false;
          return isAssertionCall(n) ? true : undefined;
        });
        if (!hasAssertion) {
          const label = numberedMatch ? `预期 ${numberedMatch[1]}${numberedMatch[2]}` : '预期';
          context.report({ node: comment, messageId: 'expectGroupNoAssertion', data: { title, group: label } });
        }
      }
    }

    return {
      ImportDeclaration: registerImport,
      CallExpression(node) {
        if (node.callee.type !== 'Identifier') return;
        const binding = bindingOf(node.callee);
        if (!binding) return;
        const importedName = runnerBindings.get(binding);
        if (importedName !== 'test' && importedName !== 'it') return;
        const titleArg = node.arguments.find((a) => a.type === 'Literal' && typeof a.value === 'string');
        checkCase(node, titleArg ? titleArg.value : '(未命名)');
      },
    };
  },
};
