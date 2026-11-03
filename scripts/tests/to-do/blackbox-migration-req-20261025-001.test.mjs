import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from '@babel/parser';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))); // 本文件位于 to-do/，root 仍指向 scripts/tests
const ledger = JSON.parse(fs.readFileSync(path.join(root, 'lib/blackbox-migration-ledger.json'), 'utf8'));
const identities = ledger.files.flatMap(file => file.cases.map(entry => `${file.source}#${entry.name}`));
assert.equal(ledger.files.length, 87, '原87个测试文件均须有迁移或保留结论');
assert.equal(identities.length, 379, '原377项加漏计的循环注册两项均须逐项登记');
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
  const oldPath = path.join(root, 'web-actions', file.source);
  const original = path.join(root, 'web-actions', file.retainedFile || file.source);
  if (file.removed) {
    assert.equal(fs.existsSync(oldPath), false, `${file.source} 已退役，应移除旧文件`);
    if (file.retiredFile) assert.equal(fs.existsSync(path.join(root, 'web-actions', file.retiredFile)), false, `${file.retiredFile} 已按用户决定退役`);
  }
  else {
    if (file.retainedFile) assert.equal(fs.existsSync(oldPath), false, `${file.source} 剩余契约应只从分类文件保留`);
    const bytes = fs.readFileSync(original);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), file.sha256, `${file.source} 保留部分的原输入与断言不得删减`);
  }
  for (const entry of file.cases) {
    assert.ok(['requirements', 'tasks', 'build', 'commands', 'project', 'setting', 'files', 'discussion', 'marketing', 'release', 'shared'].includes(entry.module), `${entry.name} 必须归属业务模块`);
    assert.ok(entry.targets.length || entry.retainedReason || entry.retiredReason, `${entry.name} 不得未处理`);
    if (entry.disposition === 'retired-hidden') {
      assert.ok((file.retiredFile || file.retiredCases?.includes(entry.name)) && entry.migrationScope === 'hidden' && entry.retiredReason, `${entry.name} 退役必须记录隐藏范围与原因`);
    }
    else if (entry.disposition === 'static') assert.ok(entry.staticTarget, `${entry.name} 静态约束必须指向统一文件并由下方正文哈希核验`);
    else if (!file.removed && entry.disposition !== 'blackbox') assert.ok(entry.retainedReason, `${entry.name} 保留原测试必须说明具体原因`);
    else assert.ok(entry.targets.length && !entry.retainedReason, `${entry.name} 删除原测试必须已映射黑盒`);
    for (const target of entry.targets) {
      const [destination, id] = target.split('#');
      assert.ok(targetCases.get(destination)?.includes(id), `${file.source}#${entry.name} 黑盒目标不存在：${target}`);
      assert.equal(destination.split('/')[0], entry.module === 'shared' ? destination.split('/')[0] : entry.module, `${entry.name} 黑盒目录应与业务归属一致`);
    }
  }
}
const registered = fs.readdirSync(path.join(root, 'web-actions')).filter(name => name.endsWith('.mjs') && name !== 'utils.mjs').sort();
assert.ok(registered.every(name => !name.startsWith('contract-hidden-')), '纯隐藏页面旧用例已按用户决定退役');
assert.deepEqual(registered, ledger.files.filter(file => !file.removed).map(file => file.retainedFile || file.source).sort(), 'web-actions 增删必须同步逐项清单');
const staticSource = fs.readFileSync(path.join(root, 'static-constraints-req-20261031-004.test.mjs'), 'utf8');
const staticAst = parse(staticSource, { sourceType: 'module' });
const staticCalls = staticAst.program.body.filter(node => node.type === 'BlockStatement')
  .flatMap(node => node.body).filter(node => node.type === 'ExpressionStatement' && node.expression.type === 'CallExpression' && node.expression.callee.name === 'test');
const movedStatic = ledger.files.flatMap(file => file.cases).filter(entry => entry.disposition === 'static');
assert.equal(movedStatic.length, 16, '静态检查集中16条，不得遗漏');
for (const entry of movedStatic) {
  const title = entry.staticTarget.split('#')[1];
  const call = staticCalls.find(node => node.expression.arguments[0].value === title);
  assert.ok(call, `${entry.name} 静态检查必须真实注册`);
  const callback = call.expression.arguments.at(-1);
  assert.equal(createHash('sha256').update(staticSource.slice(callback.start, callback.end)).digest('hex'), entry.callbackSha256,
    `${entry.name} 静态断言正文必须原样保留`);
}
console.log(`✓ 黑盒迁移清单：${identities.length} 场景，${ledger.files.filter(file => file.removed && !file.retiredFile).length} 旧文件完成替换，${ledger.files.filter(file => file.retiredFile).length} 文件的剩余隐藏用例退役`);
