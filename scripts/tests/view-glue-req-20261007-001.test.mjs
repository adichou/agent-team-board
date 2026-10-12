import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const ts = createRequire(import.meta.url)('typescript');
const view = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
const source = ts.createSourceFile('app.js', view, ts.ScriptTarget.Latest, true);
const unnecessary = ['appActions', 'boardInteractionActions', 'itemInteractionActions', 'confirmInteractionActions', 'taskInteractionActions', 'fileInteractionActions', 'settingsInteractionActions', 'setView', 'poll', 'visibleItems', 'plannedQueue', 'submitEditPanel', 'deleteItem', 'gotoRuns', 'createBatchAndCopy', 'refreshRefine', 'refreshSummary', 'refreshTranslate'];
const names = source.statements.filter(ts.isFunctionDeclaration).map(n => n.name?.text);
assert.deepEqual(names.filter(name => unnecessary.includes(name)), [], 'View 不保留工厂装配与纯业务转发薄壳');
const events = [];
const selectors = new Map();
function scan(node) {
  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && /querySelector\(/.test(node.initializer.getText(source))) selectors.set(node.name.text, node.initializer.getText(source));
  if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'addEventListener') events.push(node.getText(source) + (ts.isIdentifier(node.expression.expression) ? selectors.get(node.expression.expression.text) || '' : ''));
  ts.forEachChild(node, scan);
}
scan(source);
for (const id of ['#filterBar', '#editRetry', '#selectOperable', '#refineCreate', '#cxResumeItem']) {
  assert.ok(events.some(text => text.includes(id) && text.includes('applicationActions()')), `${id} 事件直接触发 application action`);
}
console.log('✓ 业务转发薄壳移除与直接事件接线');
