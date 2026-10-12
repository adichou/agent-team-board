import fs from 'node:fs';
import { createRequire } from 'node:module';
const ts = createRequire(import.meta.url)('typescript');
const routes = JSON.parse(fs.readFileSync(new URL('./lib/view-action-routes.json', import.meta.url), 'utf8'));

// 静态契约读取迁移后的真实实现，VM 仍通过生产 action 桥执行完整业务。
export function viewAndActions(view, domains) {
  const requested = Array.isArray(domains) ? domains : [domains];
  const resolved = [...new Set([...requested, 'application', 'app', 'tasks', 'holds', 'settings', 'files', 'project', 'items', 'confirms', 'board', 'git', 'dispatch'])];
  const sources = resolved.map((domain) => fs.readFileSync(new URL(`../web/actions/${domain}.mjs`, import.meta.url), 'utf8'));
  return [view, ...sources.map((source) => source.replace(/^  /gm, '')), ...sources].join('\n');
}

// AST 定位函数，支持单行函数与对象/模板中的同缩进闭括号，不截断真实实现。
export function functionSource(view, domains, name, factory = null) {
  let source = viewAndActions('', domains) + '\n' + view;
  if (factory === 'view') source = view;
  else if (factory) {
    const domain = Array.isArray(domains) ? domains[0] : domains;
    source = fs.readFileSync(new URL(`../web/actions/${domain}.mjs`, import.meta.url), 'utf8');
  }
  const ast = ts.createSourceFile('source.js', source, ts.ScriptTarget.Latest, true);
  let found, inFactory = !factory || factory === 'view';
  function scan(node) {
    if (ts.isFunctionDeclaration(node)) {
      const matchedFactory = node.name?.text === factory;
      const before = inFactory;
      if (matchedFactory) inFactory = true;
      if (!found && inFactory && node.name?.text === name) found = node;
      ts.forEachChild(node, scan);
      inFactory = before;
    } else ts.forEachChild(node, scan);
  }
  scan(ast);
  if (!found && routes[name] && factory !== 'view') {
    const route = routes[name];
    return functionSource(view, [route.domain], route.method, route.kind === 'facade' ? 'createApplicationActions' : null);
  }
  if (!found) throw new Error(`未找到生产函数 ${factory ? `${factory}.` : ''}${name}`);
  const lines = found.getText(ast).replace(/^export /, '').split('\n');
  const indent = lines.at(-1).match(/^ */)[0].length;
  return lines[0] + (lines.length > 1 ? '\n' + lines.slice(1).map((line) => line.slice(Math.min(indent, line.match(/^ */)[0].length))).join('\n') : '');
}
