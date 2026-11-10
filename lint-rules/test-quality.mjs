// atb/test-quality — node:test 测试质量约束（REQ-20261031-001 R5 七类 + 五项细化）。
// eslint-node-test 插件要求 ESLint >=10.4（Node 22.12.0 不满足，见条目选型记录），故本规则
// 自研承接其已确认检查目标：only/skip/todo 缩减执行、TestContext 跳过、缺断言、恒真断言、
// 缺少诊断消息、throws/rejects 的 async 回调与预期错误匹配、rejects/子测试未等待、回调与
// Promise 混用、未知测试选项、空/注释空 catch 与 Promise.catch 吞错（清理角色放行）、
// setTimeout 固定睡眠、故障注入缺少移除登记。全部按真实绑定归因，不按变量名全局禁词。
import path from 'node:path';
import { minimatch } from './lib/attributions.mjs';

const MESSAGE_ARG_INDEX = {
  ok: 1, equal: 2, notEqual: 2, deepEqual: 2, notDeepEqual: 2, strictEqual: 2, notStrictEqual: 2,
  deepStrictEqual: 2, notDeepStrictEqual: 2, match: 2, doesNotMatch: 2, throws: 2, doesNotThrow: 2,
  rejects: 2, doesNotReject: 2, fail: 0, ifError: 1,
};
const ASSERT_EQUALS = new Set(['equal', 'notEqual', 'deepEqual', 'notDeepEqual', 'strictEqual', 'notStrictEqual', 'deepStrictEqual', 'notDeepStrictEqual']);
const HOOK_NAMES = new Set(['before', 'after', 'beforeEach', 'afterEach']);

function f_isCommentOnlyBody(body, sourceCode) {
  const between = sourceCode.text.slice(body.range[0] + 1, body.range[1] - 1);
  if (between.trim() !== '') {
    const stripped = between.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').trim();
    if (stripped !== '') return false;
  }
  return true;
}

function f_isTruthyLiteral(node) {
  return node.type === 'Literal' && Boolean(node.value) || node.type === 'TemplateLiteral' && node.expressions.length === 0;
}

function f_staticPropertyName(member) {
  if (!member.computed && member.property.type === 'Identifier') return member.property.name;
  if (member.computed && member.property.type === 'Literal' && typeof member.property.value === 'string') return member.property.value;
  return null;
}

export default {
  meta: {
    type: 'problem',
    docs: { description: 'node:test 测试质量约束：执行完整性、可诊断断言、异常断言用法、等待语义、吞错、睡眠与资源登记（REQ-20261031-001 R5）' },
    schema: [{
      type: 'object',
      properties: {
        repoRoot: { type: 'string' },
        testRunnerSource: { type: 'string' },
        testNames: { type: 'array', items: { type: 'string' } },
        hookNames: { type: 'array', items: { type: 'string' } },
        assertSource: { type: 'string' },
        expectSource: { type: 'string' },
        allowedTestOptions: { type: 'array', items: { type: 'string' } },
        sleepWrapperNames: { type: 'array', items: { type: 'string' } },
        assertionHelperNames: { type: 'array', items: { type: 'string' } },
        injectMemberName: { type: 'string' },
        skipFlaggedAssertMethods: { type: 'array', items: { type: 'string' } },
        exceptionFiles: { type: 'array', items: { type: 'string' } },
      },
      additionalProperties: false,
    }],
    messages: {
      reducedExecution: "node:test 用例不得用 {{form}} 缩减执行（R5）：修复或删除该用例",
      testContextSkip: "TestContext 的 t.{{method}}() 缩减执行（R5）",
      missingAssertion: "用例缺少可诊断断言（assert/expect/认可断言 helper）（R5）",
      constantAssertion: '明显恒真断言（{{detail}}）：断言不能证明任何业务预期（R5）',
      missingAssertMessage: '断言缺少诊断消息（{{method}}）：失败时无法定位业务预期（R5）',
      throwsAsync: 'assert.{{method}} 不接收 async 回调：异步异常断言应使用 assert.rejects/doesNotReject 并等待（R5）',
      throwsExpectation: 'assert.{{method}} 必须校验预期错误（错误构造、验证对象、消息正则或验证函数），诊断字符串不能替代错误匹配（R5）',
      unawaitedRejects: 'assert.rejects/doesNotReject 返回的 Promise 须 await/return 或经认可 Promise 聚合（R5）',
      unawaitedSubtest: 't.test 返回的 Promise 不得丢弃：请 await/return 或经认可 Promise 聚合（void 不算等待）（R5）',
      callbackAndPromise: '测试{{kind}}同时使用 done 回调与 async/Promise 完成机制（R5）：单一风格完成',
      unknownTestOption: "未知测试选项 '{{key}}'（{{allowed}}）：按 test/suite/hook 与目标 Node 版本核对拼写（R5）",
      unresolvableTestOptions: '测试选项对象含 spread/动态键，无法静态核验（R5）：请改为明确的静态键',
      swallowCatch: '空 catch{{context}}吞掉失败（R5）：预期失败须显式断言，清理角色请使用 finally/t.after/after 登记',
      swallowPromiseCatch: 'Promise.catch 空回调吞掉失败（R5）',
      fixedSleep: 'setTimeout 固定睡眠猜测完成（R5）：请等待可观察条件或使用认可 timer 门面控制',
      unregisteredInject: '故障注入返回的移除函数被丢弃且未声明 once：请在 finally/t.after 登记释放（R5）',
    },
  },

  create(context) {
    const options = context.options[0] || {};
    const repoRoot = path.resolve(options.repoRoot || process.cwd());
    const filename = path.resolve(context.filename || context.getFilename());
    const relative = path.relative(repoRoot, filename).split(path.sep).join('/');
    const isException = (options.exceptionFiles || []).some((pattern) => minimatch(relative, pattern));
    const sourceCode = context.sourceCode || context.getSourceCode();
    const testNames = new Set(options.testNames || ['test', 'it', 'describe']);
    const hookNames = new Set(options.hookNames || ['before', 'after', 'beforeEach', 'afterEach']);
    const allowedOptions = new Set(options.allowedTestOptions || ['concurrency', 'timeout', 'skip', 'todo', 'only', 'signal', 'plan']);
    const sleepWrappers = new Set(options.sleepWrapperNames || []);
    const assertionHelpers = new Set(options.assertionHelperNames || []);
    const injectMember = options.injectMemberName || 't_inject';

    const runnerBindings = new Set();   // node:test 绑定（按名字与绑定对象双登记）
    const assertBindings = new Set();   // node:assert(/strict) 绑定
    const expectBindings = new Set();   // @playwright/test expect 绑定
    const testContextParams = new Set(); // TestContext 参数绑定（tracked 回调首参）
    const testCallbacks = new Map();    // FunctionExpression/ArrowFunctionExpression 节点 → tracked 注册种类
    const skipFlagged = new Set(options.skipFlaggedAssertMethods || []);

    function bindingOf(identifier) {
      return sourceCode.getScope(identifier).references.find((r) => r.identifier === identifier)?.resolved || null;
    }

    // 按作用域绑定对象登记（引用归因以 binding 为键），改名导入仍命中
    function addBinding(set, identifier) {
      set.add(sourceCode.getScope(identifier).set.get(identifier.name));
    }

    function registerImport(node) {
      const spec = node.source.value;
      for (const s of node.specifiers) {
        if (spec === (options.testRunnerSource || 'node:test')) addBinding(runnerBindings, s.local);
        if (spec === (options.assertSource || 'node:assert/strict') || spec === 'node:assert') {
          if (s.type === 'ImportDefaultSpecifier' || s.type === 'ImportNamespaceSpecifier') addBinding(assertBindings, s.local);
          else if (s.imported.name === 'default') addBinding(assertBindings, s.local);
        }
        if (spec === (options.expectSource || '@playwright/test') && s.imported && s.imported.name === 'expect') addBinding(expectBindings, s.local);
      }
    }

    function trackedCall(node) {
      if (node.callee.type !== 'Identifier' && node.callee.type !== 'MemberExpression') return null;
      let name = null;
      let binding = null;
      if (node.callee.type === 'Identifier') {
        name = node.callee.name;
        binding = bindingOf(node.callee);
      } else {
        // test.only / describe.skip 等形态
        name = node.callee.object.type === 'Identifier' ? node.callee.object.name : null;
        binding = name ? bindingOf(node.callee.object) : null;
        const form = f_staticPropertyName(node.callee);
        if (form && ['only', 'skip', 'todo'].includes(form) && binding && runnerBindings.has(binding)) {
          context.report({ node: node.callee.property, messageId: 'reducedExecution', data: { form: `${name}.${form}()` } });
          return null;
        }
      }
      if (!binding || !runnerBindings.has(binding)) return null;
      return { name, binding };
    }

    function checkTestOptions(args, node) {
      for (const arg of args) {
        if (arg.type !== 'ObjectExpression') continue;
        for (const prop of arg.properties) {
          if (prop.type === 'SpreadElement') {
            context.report({ node: prop, messageId: 'unresolvableTestOptions' });
            continue;
          }
          if (prop.computed || prop.key.type !== 'Identifier') {
            context.report({ node: prop, messageId: 'unresolvableTestOptions' });
            continue;
          }
          const key = prop.key.name;
          if (['only', 'skip', 'todo'].includes(key) && f_isTruthyLiteral(prop.value)) {
            context.report({ node: prop.key, messageId: 'reducedExecution', data: { form: `选项 { ${key}: … }` } });
            continue;
          }
          if (!allowedOptions.has(key)) {
            context.report({ node: prop.key, messageId: 'unknownTestOption', data: { key, allowed: [...allowedOptions].join(', ') } });
          }
        }
      }
    }

    function functionArgs(node) {
      return node.arguments.filter((a) => a.type === 'ArrowFunctionExpression' || a.type === 'FunctionExpression');
    }

    function isAwaitedOrReturned(node) {
      let current = node.parent;
      while (current) {
        if (current.type === 'AwaitExpression' || current.type === 'ReturnStatement') return true;
        if (current.type === 'ArrowFunctionExpression' && current.body === node) return true;
        current = current.parent;
      }
      return false;
    }

    const CLEANUP_CALL = /^(rmSync|rmdirSync|unlinkSync|rm|rmdir|unlink|kill|killSync|close|closeSync|end)$/;

    function isCleanupContext(node) {
      // 清理角色：t.after/after 钩子回调、process.on('exit'|信号) 处理器，以及 try 体调用
      // 清理型 API（rm/kill/close 族）的容错 catch——合法清理不误报（R5）。
      let current = node.parent;
      while (current) {
        if (current.type === 'CallExpression' && current.callee.type === 'MemberExpression') {
          const member = f_staticPropertyName(current.callee);
          if (member === 'after') return true;
          if (member === 'on' && current.arguments[0] && current.arguments[0].type === 'Literal' && ['exit', 'SIGINT', 'SIGTERM', 'beforeExit'].includes(current.arguments[0].value)) return true;
        }
        if (current.type === 'CallExpression' && current.callee.type === 'Identifier' && HOOK_NAMES.has(current.callee.name)) {
          const binding = bindingOf(current.callee);
          if (binding && runnerBindings.has(binding)) return true;
        }
        current = current.parent;
      }
      // CatchClause 的父节点必为 TryStatement 且 block 必存在；仅 try 体调用清理型 API 的
      // 容错 catch 放行（R5）
      const scan = (n) => {
        if (n.type === 'CallExpression') {
          const name = n.callee.type === 'Identifier' ? n.callee.name : (n.callee.type === 'MemberExpression' ? f_staticPropertyName(n.callee) : null);
          if (name && CLEANUP_CALL.test(name)) return true;
        }
        for (const key of Object.keys(n)) {
          if (['parent', 'loc', 'range', 'tokens'].includes(key)) continue;
          const value = n[key];
          if (Array.isArray(value) && value.some(scan)) return true;
          if (value && typeof value === 'object' && typeof value.type === 'string' && scan(value)) return true;
        }
        return false;
      };
      return scan(node.parent.block);
    }

    function containsAssertion(fnNode) {
      let found = false;
      const visit = (n) => {
        if (!n || typeof n.type !== 'string' || found) return;
        if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.object.type === 'Identifier') {
          const binding = bindingOf(n.callee.object);
          if (binding && (assertBindings.has(binding) || expectBindings.has(binding))) { found = true; return; }
        }
        if (n.type === 'CallExpression' && n.callee.type === 'Identifier') {
          const binding = bindingOf(n.callee);
          if (binding && expectBindings.has(binding)) { found = true; return; }
          if (assertionHelpers.has(n.callee.name)) { found = true; return; }
        }
        for (const key of Object.keys(n)) {
          if (['parent', 'loc', 'range', 'tokens'].includes(key)) continue;
          const value = n[key];
          if (Array.isArray(value)) value.forEach(visit);
          else if (value && typeof value === 'object' && typeof value.type === 'string') visit(value);
        }
      };
      visit(fnNode.body);
      return found;
    }

    function checkTrackedBody(node, kind) {
      const fns = functionArgs(node);
      checkTestOptions(node.arguments, node);
      for (const fn of fns) {
        testCallbacks.set(fn, kind);
        const asyncCallback = fn.params.length >= 2 && fn.async;
        if (asyncCallback) {
          context.report({ node: fn.params[1], messageId: 'callbackAndPromise', data: { kind: kind === 'hook' ? '钩子' : '回调' } });
        }
        if (fn.params.length >= 1 && fn.params[0].type === 'Identifier') {
          const scope = sourceCode.getScope(fn.params[0]);
          const binding = scope.set.get(fn.params[0].name);
          testContextParams.add(sourceCode.getScope(fn.params[0]).set.get(fn.params[0].name));
        }
        if (kind === 'test' && fn.body && fn.body.type === 'BlockStatement' && !containsAssertion(fn)) {
          context.report({ node, messageId: 'missingAssertion' });
        }
      }
    }

    function literalDetail(node) {
      // 恒真报告涉及的实参只可能是字面量／标识符／无插值模板（sameStatic 与 isTruthyLiteral 限定）
      if (node.type === 'Literal') return JSON.stringify(node.value);
      if (node.type === 'Identifier') return node.name;
      return '`…`';
    }

    function sameStatic(a, b) {
      if (a.type === 'Literal' && b.type === 'Literal') return JSON.stringify(a.value) === JSON.stringify(b.value);
      if (a.type === 'Identifier' && b.type === 'Identifier') return a.name === b.name;
      return false;
    }

    return {
      ImportDeclaration: registerImport,

      CallExpression(node) {
        if (isException) return;
        const callee = node.callee;

        // assert.* 检查（绑定归因；改名导入仍命中）
        if (callee.type === 'MemberExpression' && callee.object.type === 'Identifier' && !callee.computed && callee.property.type === 'Identifier') {
          const objBinding = bindingOf(callee.object);
          const method = callee.property.name;
          if (objBinding && assertBindings.has(objBinding) && method) {
            const args = node.arguments;
            if (method === 'throws' || method === 'doesNotThrow' || method === 'rejects' || method === 'doesNotReject') {
              const fn = args[0];
              if (fn && (fn.type === 'ArrowFunctionExpression' || fn.type === 'FunctionExpression') && fn.async && (method === 'throws' || method === 'doesNotThrow')) {
                context.report({ node, messageId: 'throwsAsync', data: { method } });
              }
              if (method === 'throws' || method === 'rejects') {
                const matcher = args[1];
                const isMatcher = matcher && !(matcher.type === 'Literal' && typeof matcher.value === 'string')
                  && !(matcher.type === 'TemplateLiteral' && matcher.expressions.length === 0);
                if (!matcher || !isMatcher) {
                  context.report({ node, messageId: 'throwsExpectation', data: { method } });
                }
              }
              if (method === 'rejects' || method === 'doesNotReject') {
                if (!isAwaitedOrReturned(node)) context.report({ node, messageId: 'unawaitedRejects' });
              }
            }
            if (!skipFlagged.has(method) && MESSAGE_ARG_INDEX[method] !== undefined) {
              const msgArg = args[MESSAGE_ARG_INDEX[method]];
              if (!msgArg) context.report({ node, messageId: 'missingAssertMessage', data: { method } });
            }
            if (ASSERT_EQUALS.has(method) && args.length >= 2 && sameStatic(args[0], args[1])) {
              context.report({ node, messageId: 'constantAssertion', data: { detail: `${literalDetail(args[0])} vs ${literalDetail(args[1])}` } });
            }
            if (method === 'ok' && args[0] && (args[0].type === 'Literal' ? Boolean(args[0].value) : f_isTruthyLiteral(args[0]))) {
              context.report({ node, messageId: 'constantAssertion', data: { detail: `ok(${literalDetail(args[0])})` } });
            }
            return;
          }
        }

        // expect(…).matcher 恒真形态（callee.object 为 expect(...) 调用）
        if (callee.type === 'MemberExpression' && !callee.computed && callee.object.type === 'CallExpression' && callee.object.callee.type === 'Identifier') {
          const expectBinding = bindingOf(callee.object.callee);
          if (expectBinding && expectBindings.has(expectBinding)) {
            const matcher = callee.property.name;
            if (matcher && ['toBe', 'toEqual', 'toStrictEqual'].includes(matcher) && node.arguments.length === 1 && sameStatic(callee.object.arguments[0], node.arguments[0])) {
              context.report({ node, messageId: 'constantAssertion', data: { detail: `expect(${literalDetail(callee.object.arguments[0])}).${matcher}(同值)` } });
            }
            if (matcher === 'toBeTruthy' && callee.object.arguments[0] && callee.object.arguments[0].type === 'Literal' && callee.object.arguments[0].value === true) {
              context.report({ node, messageId: 'constantAssertion', data: { detail: 'expect(true).toBeTruthy()' } });
            }
            // 异步 matcher 未等待由 playwright/missing-playwright-await 承接
          }
        }

        // t.test 子测试等待 / TestContext 跳过（t 为 tracked 回调首参）
        if (callee.type === 'MemberExpression' && !callee.computed && callee.object.type === 'Identifier' && callee.property.type === 'Identifier') {
          const tBinding = bindingOf(callee.object);
          if (tBinding && testContextParams.has(tBinding)) {
            if (['skip', 'todo'].includes(callee.property.name) && node.parent.type !== 'MemberExpression') {
              context.report({ node: callee.property, messageId: 'testContextSkip', data: { method: callee.property.name } });
            }
            if (callee.property.name === 'test' && !isAwaitedOrReturned(node)) {
              context.report({ node, messageId: 'unawaitedSubtest' });
            }
          }
        }

        // tracked 注册（含 only/skip/todo 成员形态）
        const tracked = trackedCall(node);
        if (tracked) {
          checkTrackedBody(node, HOOK_NAMES.has(tracked.name) ? 'hook' : 'test');
        }

        // sleep 包装调用（配置名单）
        if (callee.type === 'Identifier' && sleepWrappers.has(callee.name)) {
          context.report({ node, messageId: 'fixedSleep' });
        }

        // 故障注入移除函数丢弃检查
        if (callee.type === 'MemberExpression' && !callee.computed && callee.property.type === 'Identifier' && callee.property.name === injectMember) {
          if (node.parent.type === 'ExpressionStatement') {
            const arg = node.arguments[0];
            const hasOnce = arg && arg.type === 'ObjectExpression' && arg.properties.some((p) => p.type === 'Property' && !p.computed && p.key.type === 'Identifier' && p.key.name === 'once' && f_isTruthyLiteral(p.value));
            if (!hasOnce) context.report({ node, messageId: 'unregisteredInject' });
          }
        }

        // Promise.catch 空回调吞错
        if (callee.type === 'MemberExpression' && !callee.computed && callee.property.type === 'Identifier' && callee.property.name === 'catch') {
          const fn = node.arguments.find((a) => a.type === 'ArrowFunctionExpression' || a.type === 'FunctionExpression');
          if (fn && fn.body && fn.body.type === 'BlockStatement' && f_isCommentOnlyBody(fn.body, sourceCode)) {
            context.report({ node, messageId: 'swallowPromiseCatch' });
          }
        }
      },

      NewExpression(node) {
        // new Promise(executor) 内以 setTimeout 唤醒 resolve 的固定睡眠形态
        if (isException) return;
        if (node.callee.type !== 'Identifier' || node.callee.name !== 'Promise') return;
        const executor = node.arguments[0];
        if (!executor || (executor.type !== 'ArrowFunctionExpression' && executor.type !== 'FunctionExpression')) return;
        const params = executor.params.map((p) => (p.type === 'Identifier' ? p.name : null)).filter(Boolean);
        const visit = (n) => {
          if (!n || typeof n.type !== 'string') return false;
          if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === 'setTimeout') {
            const first = n.arguments[0];
            const referenced = first && (first.type === 'Identifier' && params.includes(first.name)
              || (first.type === 'ArrowFunctionExpression' || first.type === 'FunctionExpression') && JSON.stringify(sourceCode.getText(first)).includes('resolve'));
            if (referenced) return true;
          }
          for (const key of Object.keys(n)) {
            if (['parent', 'loc', 'range', 'tokens'].includes(key)) continue;
            const value = n[key];
            if (Array.isArray(value) && value.some(visit)) return true;
            if (value && typeof value === 'object' && typeof value.type === 'string' && visit(value)) return true;
          }
          return false;
        };
        if (visit(executor.body)) context.report({ node, messageId: 'fixedSleep' });
      },

      CatchClause(node) {
        if (isException) return;
        if (!node.body || !f_isCommentOnlyBody(node.body, sourceCode)) return;
        if (isCleanupContext(node)) return;
        context.report({ node, messageId: 'swallowCatch', data: { context: node.param ? `（${node.param.name}）` : '' } });
      },
    };
  },
};
