import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from '@babel/parser';

const root = path.dirname(fileURLToPath(import.meta.url));
const ledger = JSON.parse(fs.readFileSync(path.join(root, 'lib/blackbox-migration-ledger.json'), 'utf8'));
const identities = ledger.files.flatMap(file => file.cases.map(entry => `${file.source}#${entry.name}`));
assert.equal(ledger.files.length, 87, '原87个测试文件均须有迁移或保留结论');
assert.equal(identities.length, 377, '原377个注册场景均须逐项登记');
assert.equal(new Set(identities).size, identities.length, '原场景不得重复登记');
const targetCases = new Map();
for (const name of fs.readdirSync(path.join(root, 'blackbox'), { recursive: true }).filter(name => name.endsWith('.mjs'))) {
  const source = fs.readFileSync(path.join(root, 'blackbox', name), 'utf8');
  assert.equal(/actionFixture|bootBoardActionEnvironment|\.action\.|\.exports\.|fixture\.evaluate|\.route\(|from ['"][^'"]*web\/actions\//.test(source), false, `${name} 公共方法也必须遵守页面黑盒边界`);
}
for (const name of fs.readdirSync(path.join(root, 'blackbox'), { recursive: true }).filter(name => name.endsWith('.test.mjs'))) {
  const source = fs.readFileSync(path.join(root, 'blackbox', name), 'utf8');
  const ast = parse(source, { sourceType: 'module' });
  const titles = ast.program.body.filter(node => node.type === 'ExpressionStatement' && node.expression.type === 'CallExpression' && node.expression.callee.name === 'test').map(node => node.expression.arguments[0].value);
  targetCases.set(name, titles.map(title => title.split(' ')[0]));
  assert.equal(/actionFixture|bootBoardActionEnvironment|\.action\.|\.exports\.|fixture\.evaluate|\.route\(/.test(source), false, `${name} 应通过真实页面，不可替换业务逻辑或注入成功回包`);
}
for (const file of ledger.files) {
  const original = path.join(root, 'web-actions', file.source);
  if (file.removed) assert.equal(fs.existsSync(original), false, `${file.source} 已完成替换，应移除旧文件`);
  else {
    const bytes = fs.readFileSync(original);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), file.sha256, `${file.source} 保留部分的原输入与断言不得删减`);
  }
  for (const entry of file.cases) {
    assert.ok(['requirements', 'tasks', 'build', 'commands', 'project', 'setting', 'files', 'discussion', 'marketing', 'release', 'shared'].includes(entry.module), `${entry.name} 必须归属业务模块`);
    assert.ok(entry.targets.length || entry.retainedReason, `${entry.name} 不得未处理`);
    if (!file.removed) assert.ok(entry.retainedReason, `${entry.name} 保留原测试必须说明具体原因`);
    else assert.ok(entry.targets.length && !entry.retainedReason, `${entry.name} 删除原测试必须已映射黑盒`);
    for (const target of entry.targets) {
      const [destination, id] = target.split('#');
      assert.ok(targetCases.get(destination)?.includes(id), `${file.source}#${entry.name} 黑盒目标不存在：${target}`);
      assert.equal(destination.split('/')[0], entry.module === 'shared' ? destination.split('/')[0] : entry.module, `${entry.name} 黑盒目录应与业务归属一致`);
    }
  }
}
const registered = fs.readdirSync(path.join(root, 'web-actions')).filter(name => name.endsWith('.mjs') && name !== 'utils.mjs').sort();
assert.deepEqual(registered, ledger.files.filter(file => !file.removed).map(file => file.source).sort(), 'web-actions 增删必须同步逐项清单');
console.log(`✓ 黑盒迁移清单：${identities.length} 场景，${ledger.files.filter(file => file.removed).length} 旧文件完成替换，其余原断言保留`);
