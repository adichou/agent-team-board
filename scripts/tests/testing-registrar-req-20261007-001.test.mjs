// 场景：用例注册器与源码防伪检查——正式分析基线把用例清单绑定到实际测试源码内容哈希；
//       开发补充用例只能经追加冻结登记；执行前后与收口时复核项目归属、清单一致与源码内容。
// 输入：独立临时项目内的完整测试文件、用例清单与注册记录（含伪造、漂移、改绑与越界变体）。
// 链路：纯 Core 合同，直接调用生产公开方法 registerCaseBaseline / appendRegisteredCases /
//       verifyRegisteredSources，并与冻结合同 assertFrozenBaseline / frozenWriteReason 交叉核验兼容。
// 预期：登记绑定内容哈希与指纹且可被冻结合同复核；追加不改动既有登记；伪造摘要、缺用例、
//       多未注册用例、改绑文件、缺失、内容漂移与越界键全部拒绝；本文件不产生任何网络访问。
// 单号：REQ-20261007-001；注册与防伪合同不冒充正式系统账本。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { registerCaseBaseline, appendRegisteredCases, verifyRegisteredSources } from '../lib/testing-registrar.mjs';
import { assertFrozenBaseline, frozenWriteReason } from '../lib/testing-freeze.mjs';

const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const reject = (fn, pattern, label) => assert.throws(fn, pattern, label);
const restore = (file, content) => fs.writeFileSync(file, content);

// 基线清单：AM 方法计划 + 新增/回归两类用例（methods 非空时用例必须携带 methodId）。
const manifest = () => ({
  version: 1,
  methods: [{ id: 'AM-SRC-01', file: 'scripts/lib/testing-registrar.mjs', factory: 'testing-registrar', method: 'registerCaseBaseline', change: 'added' }],
  cases: [
    { id: 'SRC-01', file: 'tests/a.test.mjs', name: 'SRC-01 登记', kind: 'new', scenario: '正式基线登记', input: '清单与测试文件', expected: '内容哈希绑定', methodId: 'AM-SRC-01' },
    { id: 'SRC-02', file: 'tests/a.test.mjs', name: 'SRC-02 回归', kind: 'regression', scenario: '既有行为回归', input: '原断言输入', expected: '语义保留', methodId: 'AM-SRC-01' },
  ],
});
const addedCase = { id: 'SRC-03', file: 'tests/new.test.mjs', name: 'SRC-03 补充', kind: 'new', scenario: '开发补充用例', input: '新文件新用例', expected: '追加冻结登记', methodId: 'AM-SRC-01' };

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-registrar-'));
const escapeFile = path.join(path.dirname(root), 'atb-registrar-escape.mjs');
try {
  fs.mkdirSync(path.join(root, 'tests'), { recursive: true });
  fs.mkdirSync(path.join(root, 'scripts/lib'), { recursive: true });
  fs.writeFileSync(path.join(root, 'tests/a.test.mjs'), '// 用例文件 A\nexport const value = 1;\n');
  fs.writeFileSync(path.join(root, 'package.json'), '{"scripts":{"test":"node tests/a.test.mjs"}}');
  const real = fs.realpathSync(root);
  const aPath = path.join(root, 'tests/a.test.mjs');
  const contentA = fs.readFileSync(aPath);

  // SRC-01 正式分析基线登记：内容哈希、用例绑定与指纹；冻结合同可直接复核同一记录。
  const record = registerCaseBaseline(root, 'REQ-20261007-001', manifest(), ['tests/a.test.mjs', 'package.json']);
  assert.ok(record && record.schema === 1, 'SRC-01 登记必须返回正式记录');
  assert.equal(record.projectRoot, real, 'SRC-01 项目根必须归一为真实路径');
  assert.deepEqual(Object.keys(record.files).sort(), ['package.json', 'tests/a.test.mjs'], 'SRC-01 注册文件按项目相对路径登记');
  assert.equal(record.files['tests/a.test.mjs'], digest(contentA), 'SRC-01 内容哈希必须来自实际文件字节');
  assert.deepEqual(record.cases, { 'SRC-01': 'tests/a.test.mjs', 'SRC-02': 'tests/a.test.mjs' }, 'SRC-01 用例必须绑定到清单文件');
  assert.equal(record.fingerprint, digest(JSON.stringify(record.files)), 'SRC-01 指纹必须覆盖全部注册文件哈希');
  assert.equal(assertFrozenBaseline(root, record), true, 'SRC-01 注册记录必须兼容冻结合同复核');
  assert.match(frozenWriteReason(root, record, ['tests/a.test.mjs']), /冻结/, 'SRC-01 冻结写保护必须覆盖注册测试文件');

  // SRC-02 登记拒绝：编号、清单形态、用例文件未纳入、越界、缺失与重复登记。
  reject(() => registerCaseBaseline(root, 'BAD', manifest(), ['tests/a.test.mjs']), /编号/, 'SRC-02 条目编号非法必须拒绝');
  reject(() => registerCaseBaseline(root, 'REQ-20261007-001', manifest(), 'tests/a.test.mjs'), /清单/, 'SRC-02 非数组清单必须拒绝');
  reject(() => registerCaseBaseline(root, 'REQ-20261007-001', manifest(), []), /清单/, 'SRC-02 空清单必须拒绝');
  reject(() => registerCaseBaseline(root, 'REQ-20261007-001', manifest(), ['package.json']), /未纳入注册/, 'SRC-02 用例文件未纳入注册必须拒绝');
  reject(() => registerCaseBaseline(root, 'REQ-20261007-001', manifest(), ['tests/a.test.mjs', '../outside.mjs']), /越出项目/, 'SRC-02 项目外文件必须拒绝');
  reject(() => registerCaseBaseline(root, 'REQ-20261007-001', manifest(), ['tests/a.test.mjs', 'tests/missing.mjs']), /缺失/, 'SRC-02 缺失文件必须拒绝');
  reject(() => registerCaseBaseline(root, 'REQ-20261007-001', manifest(), ['tests/a.test.mjs', 'package.json', './tests/a.test.mjs']), /重复登记/, 'SRC-02 重复登记必须拒绝');
  reject(() => registerCaseBaseline(root, 'REQ-20261007-001', { version: 1, methods: [], noActionChanges: '无 Action 方法新增或调整。', cases: [] }, ['package.json']), /清单/, 'SRC-02 非法用例清单必须拒绝');

  // SRC-03 追加冻结：开发补充用例登记到新文件，不改动既有登记且返回新记录。
  fs.writeFileSync(path.join(root, 'tests/new.test.mjs'), '// 开发补充用例\nexport const added = 1;\n');
  const grown = { ...manifest(), cases: manifest().cases.concat([addedCase]) };
  const merged = appendRegisteredCases(record, grown, ['tests/new.test.mjs']);
  assert.ok(merged && Object.keys(merged.files).length === 3, 'SRC-03 追加后必须登记三个文件');
  assert.equal(merged.files['tests/a.test.mjs'], record.files['tests/a.test.mjs'], 'SRC-03 既有内容哈希不得重算或改写');
  assert.deepEqual(merged.cases['SRC-03'], 'tests/new.test.mjs', 'SRC-03 新用例必须绑定新文件');
  assert.equal(merged.fingerprint, digest(JSON.stringify(merged.files)), 'SRC-03 追加后指纹必须重新覆盖全量哈希');
  assert.equal(Object.keys(record.files).length, 2, 'SRC-03 原记录不可被追加操作改动');
  assert.equal(Object.keys(record.cases).length, 2, 'SRC-03 原用例绑定不可被追加操作改动');
  assert.deepEqual(verifyRegisteredSources(root, merged, grown), { files: 3, cases: 3 }, 'SRC-03 追加记录必须通过防伪复核');

  // SRC-04 追加拒绝：清单形态、重复登记、移除/改绑旧用例、追加前漂移或缺失、新用例文件未纳入与账本损坏。
  reject(() => appendRegisteredCases(record, grown, []), /追加/, 'SRC-04 空追加清单必须拒绝');
  reject(() => appendRegisteredCases(record, grown, 'tests/new.test.mjs'), /追加/, 'SRC-04 非数组追加清单必须拒绝');
  reject(() => appendRegisteredCases(record, grown, ['tests/a.test.mjs']), /重复登记/, 'SRC-04 已注册文件重复登记必须拒绝');
  const droppedCase = { ...manifest(), cases: [manifest().cases[0]] };
  reject(() => appendRegisteredCases(record, droppedCase, ['tests/new.test.mjs']), /移除/, 'SRC-04 已注册用例不能从清单移除');
  const rebound = { ...manifest(), cases: manifest().cases.map(entry => entry.id === 'SRC-01' ? { ...entry, file: 'tests/new.test.mjs' } : entry) };
  reject(() => appendRegisteredCases(record, rebound, ['tests/new.test.mjs']), /改绑/, 'SRC-04 已注册用例不能改绑文件');
  fs.writeFileSync(aPath, '// 被外部改动\nexport const value = 2;\n');
  reject(() => appendRegisteredCases(record, grown, ['tests/new.test.mjs']), /内容已经变化/, 'SRC-04 追加前基线漂移必须拒绝');
  restore(aPath, contentA);
  fs.unlinkSync(path.join(root, 'package.json'));
  reject(() => appendRegisteredCases(record, grown, ['tests/new.test.mjs']), /缺失/, 'SRC-04 追加前注册文件缺失必须拒绝');
  restore(path.join(root, 'package.json'), '{"scripts":{"test":"node tests/a.test.mjs"}}');
  fs.writeFileSync(path.join(root, 'tests/other.mjs'), '// 未列入追加清单\n');
  reject(() => appendRegisteredCases(record, grown, ['tests/other.mjs']), /未纳入注册/, 'SRC-04 新用例文件未纳入注册必须拒绝');
  reject(() => appendRegisteredCases({ ...record, schema: 2 }, grown, ['tests/new.test.mjs']), /版本/, 'SRC-04 记录版本不支持必须拒绝');
  reject(() => appendRegisteredCases({ ...record, files: undefined }, grown, ['tests/new.test.mjs']), /绑定/, 'SRC-04 缺少文件绑定必须拒绝');
  reject(() => appendRegisteredCases({ ...record, cases: undefined }, grown, ['tests/new.test.mjs']), /绑定/, 'SRC-04 缺少用例绑定必须拒绝');
  reject(() => appendRegisteredCases({ ...record, fingerprint: 'deadbeef' }, grown, ['tests/new.test.mjs']), /指纹/, 'SRC-04 指纹不自洽必须拒绝');
  reject(() => appendRegisteredCases(42, grown, ['tests/new.test.mjs']), /对象/, 'SRC-04 非对象记录必须拒绝');

  // SRC-05 防伪复核：项目归属、指纹、清单一致、改绑、越界键、缺失与内容漂移。
  assert.deepEqual(verifyRegisteredSources(root, record, manifest()), { files: 2, cases: 2 }, 'SRC-05 完整一致的复核必须通过');
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-registrar-other-'));
  try { reject(() => verifyRegisteredSources(other, record, manifest()), /不属于当前项目/, 'SRC-05 其他项目的注册记录必须拒绝'); }
  finally { fs.rmSync(other, { recursive: true, force: true }); }
  reject(() => verifyRegisteredSources(root, { ...record, fingerprint: 'deadbeef' }, manifest()), /指纹/, 'SRC-05 指纹不自洽必须拒绝');
  const dropped = { ...manifest(), cases: manifest().cases.slice(0, 1) };
  reject(() => verifyRegisteredSources(root, record, dropped), /缺少已注册用例/, 'SRC-05 执行清单缺少已注册用例必须拒绝');
  const extra = { ...manifest(), cases: manifest().cases.concat([{ ...addedCase, id: 'SRC-99' }]) };
  reject(() => verifyRegisteredSources(root, record, extra), /未注册用例/, 'SRC-05 执行清单含未注册用例必须拒绝');
  const swapped = { ...manifest(), cases: manifest().cases.map(entry => entry.id === 'SRC-01' ? { ...entry, file: 'package.json' } : entry) };
  reject(() => verifyRegisteredSources(root, record, swapped), /执行文件与注册不一致/, 'SRC-05 用例执行文件改绑必须拒绝');
  fs.writeFileSync(escapeFile, '// 项目外文件\n');
  const escaped = {
    schema: 1, projectRoot: real, itemId: 'REQ-20261007-001',
    files: { ...record.files, '../atb-registrar-escape.mjs': digest(fs.readFileSync(escapeFile)) },
    cases: record.cases,
  };
  escaped.fingerprint = digest(JSON.stringify(escaped.files));
  reject(() => verifyRegisteredSources(root, escaped, manifest()), /越出项目/, 'SRC-05 注册键越出项目范围必须拒绝');
  fs.unlinkSync(aPath);
  reject(() => verifyRegisteredSources(root, record, manifest()), /缺失/, 'SRC-05 注册文件缺失必须拒绝');
  restore(aPath, '// 被外部改动\nexport const value = 2;\n');
  reject(() => verifyRegisteredSources(root, record, manifest()), /内容已经变化/, 'SRC-05 注册内容漂移必须拒绝');
  restore(aPath, contentA);
  assert.equal(verifyRegisteredSources(root, record, manifest()).cases, 2, 'SRC-05 恢复后复核必须重新通过');
  console.log('✓ SRC-01～05：注册器与源码防伪——内容绑定、追加冻结与执行前后复核');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(escapeFile, { force: true });
}
