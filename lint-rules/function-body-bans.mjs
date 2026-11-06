// atb/function-body-bans — 按函数范围限定的残留形态禁令（REQ-20261031-001 R6 T3）。
// esquery 无后代匹配能力，no-restricted-syntax 无法表达「函数体内不得出现 X」；本规则按
// 配置的函数名收集函数体子树，检查其中禁用的字面量（精确/正则）与标识符。
export default {
  meta: {
    type: 'problem',
    docs: { description: '按函数范围限定的 AST 残留禁令（REQ-20261031-001 R6）' },
    schema: [{
      type: 'object',
      properties: {
        functions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              names: { type: 'array', items: { type: 'string' } },
              banLiterals: { type: 'array', items: { type: 'string' } },
              banIdentifierPatterns: { type: 'array', items: { type: 'string' } },
            },
            required: ['names'],
            additionalProperties: false,
          },
        },
      },
      additionalProperties: false,
    }],
    messages: {
      bannedLiteral: "函数 {{fn}} 体内禁用字面量 '{{value}}'（R6）",
      bannedIdentifier: "函数 {{fn}} 体内禁用标识符 '{{name}}'（R6）",
    },
  },

  create(context) {
    const options = context.options[0] || { functions: [] };

    function functionName(fn) {
      if (fn.id && fn.id.name) return fn.id.name;
      const parent = fn.parent;
      if (parent && parent.type === 'VariableDeclarator' && parent.id.type === 'Identifier') return parent.id.name;
      if (parent && parent.type === 'Property' && !parent.computed && parent.key.type === 'Identifier') return parent.key.name;
      if (parent && parent.type === 'MethodDefinition' && !parent.computed && parent.key.type === 'Identifier') return parent.key.name;
      return null;
    }

    return {
      'FunctionDeclaration, FunctionExpression, ArrowFunctionExpression'(node) {
        const name = functionName(node);
        if (!name) return;
        const rule = options.functions.find((r) => r.names.includes(name));
        if (!rule || !node.body) return;
        const literalPatterns = (rule.banLiterals || []).map((p) => new RegExp(p));
        const identifierPatterns = (rule.banIdentifierPatterns || []).map((p) => new RegExp(p));
        const visit = (n) => {
          if (n !== node && ['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'].includes(n.type)) return; // 嵌套函数体不属本函数
          if (n.type === 'Literal' && typeof n.value === 'string' && literalPatterns.some((re) => re.test(n.value))) {
            context.report({ node: n, messageId: 'bannedLiteral', data: { fn: name, value: n.value } });
          }
          // 无插值模板字面量与字符串字面量同口径（R6 T3：生产页面以模板渲染标题）；
          // cooked 在非法转义的原生串中为 undefined，统一归一为空串
          if (n.type === 'TemplateLiteral' && n.expressions.length === 0) {
            const cookedTmpl = n.quasis[0].value.cooked || '';
            if (literalPatterns.some((re) => re.test(cookedTmpl))) {
              context.report({ node: n, messageId: 'bannedLiteral', data: { fn: name, value: cookedTmpl } });
            }
          }
          if (n.type === 'Identifier' && identifierPatterns.some((re) => re.test(n.name))) {
            context.report({ node: n, messageId: 'bannedIdentifier', data: { fn: name, name: n.name } });
          }
          for (const key of Object.keys(n)) {
            if (['parent', 'loc', 'range', 'tokens'].includes(key)) continue;
            const value = n[key];
            if (Array.isArray(value)) value.forEach(visit);
            else if (value && typeof value === 'object' && typeof value.type === 'string') visit(value);
          }
        };
        visit(node.body);
      },
    };
  },
};
