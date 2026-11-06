// atb/blackbox-page — 页面黑盒形态禁令与业务捷径检查（REQ-20261031-001 R1/R5）。
// 黑盒分区内：禁用标识符（actionFixture/bootBoardActionEnvironment 等）按名称绊线并覆盖导入
// 改名与成员访问；禁 .action./.exports. 成员、route 桩、页面业务动作层直取；evaluate 回调与
// 字符串脚本内的业务捷径（ATBActions、写方法 fetch）识别；合成 click 伪装真实交互按例外登记。
// 字符串脚本采用已知业务标记扫描，不宣称解析任意脚本语义（静态边界按文档口径记录）。
import path from 'node:path';
import { minimatch } from './lib/attributions.mjs';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const BUSINESS_MARKERS = ['ATBActions'];

export default {
  meta: {
    type: 'problem',
    docs: { description: '页面黑盒形态禁令与业务捷径检查（REQ-20261031-001 R1/R5）' },
    schema: [{
      type: 'object',
      properties: {
        repoRoot: { type: 'string' },
        forbiddenIdentifiers: { type: 'array', items: { type: 'string' } },
        forbiddenMemberNames: { type: 'array', items: { type: 'string' } },
        routeStub: { type: 'boolean' },
        businessEntryNames: { type: 'array', items: { type: 'string' } },
        fetchWriteInEvaluate: { type: 'boolean' },
        banDirectHttp: { type: 'boolean' },
        syntheticClick: { type: 'boolean' },
        exceptionFiles: { type: 'array', items: { type: 'string' } },
      },
      additionalProperties: false,
    }],
    messages: {
      forbiddenIdentifier: "黑盒边界禁用标识符 '{{name}}'（R1）：生产 action 装配不得进入页面用例，别名引用同样命中",
      forbiddenMember: "黑盒边界禁用成员访问 '.{{name}}'（R1）",
      routeStub: '黑盒边界禁止 route 桩调用（R1）：页面请求须经真实服务或认可门面注入',
      businessEntry: "黑盒边界禁止直取页面业务动作层 '{{name}}'（R5）：业务须经真实页面交互驱动",
      fetchWrite: 'evaluate 内使用写方法 fetch 代替用户操作（R5）：业务写入须经真实页面交互；如属明确既有场景请登记例外',
      directHttp: '测试边界：禁止以原生 {{name}} 直接发请求触发业务（R7）；请使用认可门面或按文件登记例外',
      syntheticClick: "合成事件 'click' 不得冒充真实页面交互（R5）；边界输入既有场景请按文件登记例外",
      evaluateStringBusiness: 'evaluate 字符串脚本包含业务捷径标记（{{marker}}），无法静态核验请改为可检查形式（R5）',
    },
  },

  create(context) {
    const options = context.options[0] || {};
    const repoRoot = path.resolve(options.repoRoot || process.cwd());
    const filename = path.resolve(context.filename || context.getFilename());
    const relative = path.relative(repoRoot, filename).split(path.sep).join('/');
    const isException = (options.exceptionFiles || []).some((pattern) => minimatch(relative, pattern));
    const sourceCode = context.sourceCode || context.getSourceCode();
    const forbiddenIdentifiers = new Set(options.forbiddenIdentifiers || []);
    const forbiddenMembers = new Set(options.forbiddenMemberNames || []);
    const businessNames = new Set(options.businessEntryNames || []);

    // evaluate 回调/脚本标记：向上找 .evaluate( 调用
    function insideEvaluate(node) {
      let current = node.parent;
      while (current) {
        if (current.type === 'CallExpression' && current.callee.type === 'MemberExpression'
          && !current.callee.computed && current.callee.property.type === 'Identifier' && current.callee.property.name === 'evaluate') return true;
        current = current.parent;
      }
      return false;
    }

    function checkStringScript(node) {
      if (typeof node.value !== 'string') return;
      for (const marker of BUSINESS_MARKERS) {
        if (node.value.includes(marker)) {
          context.report({ node, messageId: 'evaluateStringBusiness', data: { marker } });
          return;
        }
      }
      if (options.fetchWriteInEvaluate && /fetch\s*\([\s\S]{0,200}?method\s*:\s*['"`](?:POST|PUT|PATCH|DELETE)/.test(node.value)) {
        context.report({ node, messageId: 'fetchWrite' });
      }
    }

    return {
      Identifier(node) {
        if (!forbiddenIdentifiers.has(node.name)) return;
        // 声明位置（import 默认/局部重命名）同样禁用：黑盒分区内该名字不应出现
        context.report({ node, messageId: 'forbiddenIdentifier', data: { name: node.name } });
      },
      MemberExpression(node) {
        if (node.computed) {
          if (node.property.type === 'Literal' && forbiddenMembers.has(String(node.property.value))) {
            context.report({ node: node.property, messageId: 'forbiddenMember', data: { name: String(node.property.value) } });
          }
          return;
        }
        if (node.property.type !== 'Identifier') return;
        const name = node.property.name;
        if (forbiddenMembers.has(name)) {
          context.report({ node: node.property, messageId: 'forbiddenMember', data: { name } });
          return;
        }
        if (businessNames.has(name)) {
          context.report({ node: node.property, messageId: 'businessEntry', data: { name } });
          return;
        }
        const parent = node.parent;
        if (options.routeStub && parent && parent.type === 'CallExpression' && parent.callee === node && name === 'route' && !isException) {
          context.report({ node: node.property, messageId: 'routeStub' });
        }
        if (options.syntheticClick && name === 'dispatchEvent' && parent && parent.type === 'CallExpression' && parent.callee === node && !isException) {
          const first = parent.arguments[0];
          if (first && first.type === 'Literal' && first.value === 'click') {
            context.report({ node: node.property, messageId: 'syntheticClick' });
          }
        }
      },
      Literal(node) {
        if (!insideEvaluate(node)) return;
        checkStringScript(node);
      },
      TemplateLiteral(node) {
        if (!insideEvaluate(node) || node.expressions.length > 0) return;
        const cooked = node.quasis[0].value.cooked;
        for (const marker of BUSINESS_MARKERS) {
          if (cooked.includes(marker)) {
            context.report({ node, messageId: 'evaluateStringBusiness', data: { marker } });
            return;
          }
        }
        if (options.fetchWriteInEvaluate && /fetch\s*\([\s\S]{0,200}?method\s*:\s*['"`](?:POST|PUT|PATCH|DELETE)/.test(cooked)) {
          context.report({ node, messageId: 'fetchWrite' });
        }
      },
      CallExpression(node) {
        if (isException) return;
        // 全局 fetch 直接调用触发业务（R7）：Node 侧禁令；evaluate 内属页面上下文，
        // 写方法由 fetchWrite 检查承接，只读观测放行（R5）
        if (node.callee.type === 'Identifier' && (node.callee.name === 'fetch' || node.callee.name === 'XMLHttpRequest') && options.banDirectHttp && !insideEvaluate(node)) {
          context.report({ node, messageId: 'directHttp', data: { name: node.callee.name } });
        }
        // evaluate 函数回调内的写方法 fetch（R5）
        if (!options.fetchWriteInEvaluate) return;
        if (node.callee.type !== 'Identifier' || node.callee.name !== 'fetch') return;
        if (!insideEvaluate(node)) return;
        const init = node.arguments[1];
        if (!init || init.type !== 'ObjectExpression') return;
        for (const prop of init.properties) {
          if (prop.type !== 'Property' || prop.computed || prop.key.type !== 'Identifier' || prop.key.name !== 'method') continue;
          const value = prop.value;
          if (value.type === 'Literal' && WRITE_METHODS.has(String(value.value))) {
            context.report({ node, messageId: 'fetchWrite' });
          }
        }
      },
      NewExpression(node) {
        if (isException) return;
        // 原生 XMLHttpRequest 构造（R7）：Node 侧直接实例化客户端触发业务
        if (options.banDirectHttp && node.callee.type === 'Identifier' && node.callee.name === 'XMLHttpRequest' && !insideEvaluate(node)) {
          context.report({ node, messageId: 'directHttp', data: { name: 'XMLHttpRequest' } });
        }
        // evaluate 回调内的合成 MouseEvent('click')（R5）
        if (!options.syntheticClick) return;
        if (node.callee.type !== 'Identifier' || node.callee.name !== 'MouseEvent') return;
        if (!insideEvaluate(node)) return;
        const type = node.arguments[0];
        if (type && type.type === 'Literal' && type.value === 'click') {
          context.report({ node, messageId: 'syntheticClick' });
        }
      },
    };
  },
};
