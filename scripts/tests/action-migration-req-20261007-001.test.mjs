import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 单号入口只检查迁移完整性；真实业务用例统一由 action.test.mjs 执行，避免重复运行。
const testsRoot = path.dirname(fileURLToPath(import.meta.url));
const ledger = JSON.parse(fs.readFileSync(path.join(testsRoot, 'lib/action-migration-ledger.json'), 'utf8'));
const destinations = [...new Set(ledger.cases.map((c) => c.destination))].sort();
const registered = fs.readdirSync(path.join(testsRoot, 'web-actions')).filter((name) => name.endsWith('-migration.mjs')).sort();
assert.deepEqual(destinations, registered, '每个迁移文件均须登记来源，不能遗漏或留空壳');
const identities = ledger.cases.map((c) => `${c.destination}#${c.name}`);
assert.equal(new Set(identities).size, identities.length, '迁移场景不得重复登记');
for (const c of ledger.cases) {
  assert.ok(c.sources.length, `${c.name} 缺少旧用例来源或新增场景标记`);
  for (const source of c.sources.filter((s) => !s.startsWith('new:'))) {
    assert.ok(fs.existsSync(path.join(testsRoot, source.split('#')[0])), `${c.name} 来源不存在：${source}`);
  }
  const code = fs.readFileSync(path.join(testsRoot, 'web-actions', c.destination), 'utf8');
  assert.equal(/viewAndActions|functionSource|extractFn|installViewActions|vm\.runInContext/.test(code), false,
    `${c.destination} 应加载真实 action，不应截取 View 业务源码`);
}
for (const c of [...ledger.fullMoves, ...ledger.additionalFullMoves]) {
  assert.equal(c.assertionExpressions.length, c.assertions, `${c.title} 原断言数必须保留`);
  const code = fs.readFileSync(path.join(testsRoot, 'web-actions', c.destination), 'utf8');
  for (const expression of c.assertionExpressions) {
    assert.ok(code.includes(expression), `${c.title} 遗失或改变了原断言：${expression}`);
  }
  if (c.title) {
    const oldCode = fs.readFileSync(path.join(testsRoot, c.source), 'utf8');
    assert.equal(oldCode.includes(`t('${c.title}'`), false, `${c.title} 纯业务场景须实际移出旧文件`);
  }
}
assert.equal(ledger.fullMoves.reduce((n, c) => n + c.assertions, 0), 83, '10 组纯业务用例的 83 条原断言不得缩减');
const retainedAssertions = [...ledger.fullMoves, ...ledger.additionalFullMoves].reduce((n, c) => n + c.assertions, 0);
assert.equal(retainedAssertions, 119, '完整移植的业务用例不得缩减原断言');
console.log(`✓ 迁移完整性：${destinations.length} 个 action 文件，${ledger.cases.length} 个场景，${retainedAssertions} 条原断言`);
