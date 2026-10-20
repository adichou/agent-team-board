import 'litenvi-node/network-guard.cjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createFrozenBaseline, assertFrozenBaseline, frozenWriteReason } from '../lib/testing-freeze.mjs';

// 场景：冻结用例、执行配置及证据路径；新文件仍可写，路径别名不可逃逸。
// 输入：独立工作区的完整文件内容与受控基线。
// 预期：任何冻结内容变化均失败，保护在业务分支豁免之前判断。
// 单号：REQ-20261007-001。
function fixture(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-freeze-'));
  fs.mkdirSync(path.join(root, 'tests'));
  fs.writeFileSync(path.join(root, 'tests/a.mjs'), 'export const value=1;');
  fs.writeFileSync(path.join(root, 'package.json'), '{"scripts":{"test":"node tests/a.mjs"}}');
  try { return run(root); } finally { fs.rmSync(root, { recursive: true, force: true }); }
}
test('LOCK-01 文件修改及证据直写在写前拒绝', () => fixture(root => {
  const record = createFrozenBaseline(root, 'REQ-20261007-001', ['tests/a.mjs', 'package.json']);
  assert.equal(assertFrozenBaseline(root, record), true);
  assert.match(frozenWriteReason(root, record, ['tests/a.mjs']), /冻结/);
  assert.match(frozenWriteReason(root, record, ['agent-team-board/runtime/testing/frozen/x.json']), /账本/);
  assert.match(frozenWriteReason(root, record, ['agent-team-board/data/requirements/REQ-20261007-001/coverage/html/index.html']), /证据/);
}));
test('LOCK-02 删除、改名、父目录及 symlink 目标均受保护', () => fixture(root => {
  const record = createFrozenBaseline(root, 'REQ-20261007-001', ['tests/a.mjs']);
  fs.symlinkSync(path.join(root, 'tests'), path.join(root, 'alias'));
  assert.match(frozenWriteReason(root, record, ['alias/a.mjs']), /冻结/);
  assert.match(frozenWriteReason(root, record, ['tests']), /冻结/);
  assert.match(frozenWriteReason(root, record, [root]), /冻结/);
  fs.unlinkSync(path.join(root, 'tests/a.mjs'));
  assert.throws(() => assertFrozenBaseline(root, record), /缺失|变化/);
}));
test('LOCK-03 动态写目标未知须拒绝', () => fixture(root => {
  const record = createFrozenBaseline(root, 'REQ-20261007-001', ['tests/a.mjs']);
  assert.match(frozenWriteReason(root, record, null), /判定/);
  assert.match(frozenWriteReason(root, record, []), /判定/);
  assert.throws(() => createFrozenBaseline(root, 'BAD', ['tests/a.mjs']), /编号/);
  assert.throws(() => createFrozenBaseline(root, 'REQ-20261007-001', []), /清单/);
  assert.throws(() => createFrozenBaseline(root, 'REQ-20261007-001', ['../else']), /范围/);
}));
test('LOCK-04 允许新测试，登记后不能改；其他条目证据也受保护', () => fixture(root => {
  const record = createFrozenBaseline(root, 'REQ-20261007-001', ['tests/a.mjs']);
  assert.equal(frozenWriteReason(root, record, ['tests/new.mjs']), null);
  assert.equal(frozenWriteReason(root, record, ['src/new.mjs']), null);
  fs.writeFileSync(path.join(root, 'tests/new.mjs'), 'export const extra=1;');
  const updated = createFrozenBaseline(root, 'REQ-20261007-001', ['tests/a.mjs', 'tests/new.mjs']);
  assert.match(frozenWriteReason(root, updated, ['tests/new.mjs']), /冻结/);
  assert.match(frozenWriteReason(root, record, ['agent-team-board/data/bugs/BUG-20261013-001/tests/full-results.json']), /证据/);
}));
test('LOCK-09 外部变更及冻结目录失效拒绝收口', () => fixture(root => {
  const record = createFrozenBaseline(root, 'REQ-20261007-001', ['tests/a.mjs']);
  fs.writeFileSync(path.join(root, 'tests/a.mjs'), 'export const value=2;');
  assert.throws(() => assertFrozenBaseline(root, record), /变化/);
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-freeze-other-'));
  try { assert.throws(() => assertFrozenBaseline(other, record), /项目/); }
  finally { fs.rmSync(other, { recursive: true, force: true }); }
}));
