import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const ts=createRequire(import.meta.url)('typescript');
// 场景：四个 View 不再直接更新业务数据或判断发布就绪。
// 输入：实际生产 View 源码；预期：业务写入与规则归对应 action；单号：REQ-20261007-001。
for(const name of ['commands','release','build']) {
 const text=fs.readFileSync(new URL(`../web/${name}.js`,import.meta.url),'utf8'),src=ts.createSourceFile(name+'.js',text,ts.ScriptTarget.Latest,true),bad=[];
 function walk(node){if(ts.isBinaryExpression(node)&&node.operatorToken.kind>=ts.SyntaxKind.FirstAssignment&&node.operatorToken.kind<=ts.SyntaxKind.LastAssignment){const left=node.left.getText(src);if(/^(state|pf|p)\./.test(left)&&!/(?:rendered|pendingFocus|chkAnchor|chkScrollReset|focus)$/.test(left))bad.push(node.getText(src));}ts.forEachChild(node,walk);}walk(src);assert.deepEqual(bad,[],`${name} 不直接写业务状态`);
}
const release=fs.readFileSync(new URL('../web/release.js',import.meta.url),'utf8');assert.doesNotMatch(release,/stages\.filter\([\s\S]{0,180}\.every\(/,'发布资格由 action 模型返回');
const doc=fs.readFileSync(new URL('../web/doc-view.js',import.meta.url),'utf8');assert.doesNotMatch(doc,/headers\.get|未知接口：|\.json\(/,'演示预检响应分类属于 action');
console.log('✓ 四个模块的业务边界');
