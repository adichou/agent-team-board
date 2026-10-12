import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const ts = createRequire(import.meta.url)('typescript');
const text = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
const source = ts.createSourceFile('app.js', text, ts.ScriptTarget.Latest, true);
const failures = [];
const business = /^(?:state(?:\.[\w$]+|\[[^\]]+\])|(?:projPanel|holdSide|confirmSide|editSide)\.(?:busy|id|project|seq|preview|pendingRemove|scan|batchCandidates|attr|detail|needsReverify))\b/;
function walk(node) {
  const value = node.getText(source);
  if (ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment && business.test(node.left.getText(source))) failures.push(value);
  if ((ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) && [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(node.operator) && business.test(node.operand.getText(source))) failures.push(value);
  if (ts.isCallExpression(node) && business.test(node.expression.getText(source)) && /\.(?:add|delete|set|clear|push)\s*$/.test(node.expression.getText(source))) failures.push(value);
  if (ts.isCallExpression(node) && /^window\.ATBActions\.(?:dispatch|items|project)\.(?:fetch|saveItemPolicy|retryDispatchItem|resumeDispatchItem|probeDispatchModel|toggleCodexDispatch|stopCodexRun|migrateLayout|runBoardInit)/.test(node.expression.getText(source))) failures.push(value);
  ts.forEachChild(node, walk);
}
walk(source);
assert.deepEqual(failures, [], 'app.js 只能读取 action 状态并组装 DOM，不得更新业务状态或编排底层 API');
console.log('✓ app.js 业务状态写入与底层请求边界');
const componentFailures = [];
function checkComponents(node) {
  if (ts.isPropertyAssignment(node) && /^[A-Z][A-Z_]+$/.test(node.name.getText(source)) && ts.isArrowFunction(node.initializer)) componentFailures.push(node.getText(source));
  ts.forEachChild(node, checkComponents);
}
checkComponents(source);
assert.deepEqual(componentFailures, [], '常量必须按值装配，不能作为回调导致防抖时间失效');

// 跟踪状态别名，避免通过 const s = state.search 等局部引用绕过写入边界。
const aliases = new Map();
const aliasFailures = [];
function stateReference(node) {
  if (!node) return false;
  if (ts.isIdentifier(node)) return /^(state|projPanel|editSide|holdSide|confirmSide|homepageSettings|releaseTargetSettings)$/.test(node.text) || aliases.get(node.text) === true;
  if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) return stateReference(node.expression);
  if (ts.isParenthesizedExpression(node)) return stateReference(node.expression);
  if (ts.isCallExpression(node) && /applicationActions\(\)\.(?:app|settings)\.(?:\w*Model|\w*Presentation)\b/.test(node.expression.getText(source))) return true;
  if (ts.isBinaryExpression(node) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind)) return stateReference(node.left) || stateReference(node.right);
  return false;
}
function checkAliases(node) {
  if (ts.isVariableDeclaration(node)) {
    if (ts.isIdentifier(node.name)) aliases.set(node.name.text, stateReference(node.initializer));
    if (ts.isObjectBindingPattern(node.name)) for (const element of node.name.elements) if (ts.isIdentifier(element.name)) aliases.set(element.name.text, stateReference(node.initializer));
  }
  if (ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment && !ts.isIdentifier(node.left) && stateReference(node.left) && !/\.(?:opener|returnFocus)$/.test(node.left.getText(source))) aliasFailures.push(node.getText(source));
  if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && stateReference(node.expression.expression) && /^(add|delete|set|clear|push)$/.test(node.expression.name.text)) aliasFailures.push(node.getText(source));
  if (ts.isCallExpression(node) && node.expression.getText(source) === 'Object.assign' && stateReference(node.arguments[0])) aliasFailures.push(node.getText(source));
  if (ts.isDeleteExpression(node) && stateReference(node.expression)) aliasFailures.push(node.getText(source));
  if ((ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) && [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(node.operator) && !ts.isIdentifier(node.operand) && stateReference(node.operand)) aliasFailures.push(node.getText(source));
  ts.forEachChild(node, checkAliases);
}
checkAliases(source);
assert.deepEqual(aliasFailures, [], 'View 不得经状态别名写业务数据');
assert.doesNotMatch(text, /\[['"]failed['"],\s*['"]blocked['"][^\n]*\.includes\(r\.phase\)/, '执行重试资格必须由 action 计算');
assert.doesNotMatch(text, /cfg\.(?:timeoutMin|retries)\s*\?\?\s*\d+/, '执行配置默认值属于 action 规则');
const actionText = fs.readFileSync(new URL('../web/actions/app.mjs', import.meta.url), 'utf8');
assert.doesNotMatch(actionText, /\bdocument\b|\.(?:innerHTML|querySelector|querySelectorAll|classList)\b|<(?:div|span|button|section|p|table)\b/, '应用 action 不得组装 HTML 或操作 DOM');
assert.doesNotMatch(text, /^(?:const|let) (?:ACTION_UNDO|IMAGE_EXT|MD_EXT|CONFIRM_REQ_TIMEOUT_MS|sessionEntryBusy)\b/m, '迁出的规则与忙态不得在 View 留重复或失效定义');

const residualFailures = [];
const stores = new Set(['projPanel', 'editSide', 'holdSide', 'confirmSide', 'homepageSettings', 'releaseTargetSettings']);
function checkResidualRules(node) {
  if (ts.isVariableDeclaration(node) && stores.has(node.name.getText(source)) && ts.isObjectLiteralExpression(node.initializer) && node.initializer.properties.length) residualFailures.push(node.getText(source));
  if (ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment && /^(homepageSettings|releaseTargetSettings)\./.test(node.left.getText(source))) residualFailures.push(node.getText(source));
  if (ts.isArrowFunction(node) && /window\.ATBActions\.board\.setReq(?:Filter|Sort)/.test(node.body.getText(source)) && /renderBoard\(|saveViewSnapshot\(|poll\(/.test(node.body.getText(source))) residualFailures.push(node.getText(source));
  ts.forEachChild(node, checkResidualRules);
}
checkResidualRules(source);
assert.deepEqual(residualFailures, [], 'View 不得定义业务状态默认值、写发布上下文或编排筛选/排序刷新');
for (const name of ['collectAnalysisAnswers', 'collectHoldAnswers', 'readEditInput', 'readSearchQuery', 'readConfirmNote', 'submitNew']) {
  const fn = source.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name);
  assert.doesNotMatch(fn.getText(source), /\.trim\(|\bmerged\b/, `${name} 只采集原始 DOM 输入，归一和合并属于 action`);
}

assert.doesNotMatch(text, /autoPlanAfterDone\s*===\s*true|settings\s*\|\|\s*\{\s*refine:/, '任务设置的布尔资格和默认值必须来自 action');
assert.doesNotMatch(text, /resolved\s*\|\|\s*busy|busy\s*\|\|\s*resolved/, '确认按钮资格必须读取 action 展示模型');
assert.doesNotMatch(text, /^const SEARCH_DEBOUNCE_MS\b/m, '搜索防抖默认值由 action 持有');

assert.doesNotMatch(text, /REFINE_BADGE\[|recordsTotal\s*\?\?|runs\s*\|\|[^\n]*\.length\s*</, '完善徽标回退、账目默认值与分页资格必须来自 action');
for (const [name, actionName] of [['openModal', 'beginNewForm']]) {
  const fn = source.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name);
  assert.match(fn.getText(source), new RegExp(`applicationActions\\(\\)\\.app\\.${actionName}\\(`), `${name} 必须把业务生命周期交给 action`);
  assert.doesNotMatch(fn.getText(source), /resetShotDraft\(|hideRemoveConfirm\(|hideBatchRemoveConfirm\(/, `${name} 不得自行串联业务草稿和待确认状态清理`);
}

