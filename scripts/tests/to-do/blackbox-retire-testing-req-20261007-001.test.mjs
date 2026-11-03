#!/usr/bin/env node
// REQ-20261007-001 testing 域收编守卫：台账完整性 + 退役/保留核验 + 承接与回填核验。
// 用法：node scripts/tests/to-do/blackbox-retire-testing-req-20261007-001.test.mjs
// 台账：scripts/tests/lib/retired-testing-contracts-req-20261007-001.json（22 条）。
// 与 -002～-005 守卫同口径，放 to-do/ 手工执行（npm test 不执行 to-do）：
//   · G1 台账完整性：22 条、name 唯一、单号/模块/处置词表合法、保留条目必须给 retainedFile；
//   · G2 退役与保留核验：removed=true 文件不存在（防回潮）；removed=false 文件存在且
//     sha256 与处置前指纹一致（防漂移——保留文件被改动时台账必须同步更新）；
//   · G3 承接核验：targets 逐条「文件#SC」真实存在且该 SC 用例在文件内定义；
//   · G4 回填核验：每个带 targets 的条目，其旧文件名以「来源 <name>-req-20261007-001.test.mjs」
//     形态出现在至少一个承接用例的场景注释中；
//   · G5 一致性核验：承接文件全部 test() 用例紧邻注释含「场景」与「单号」。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const testsDir = path.dirname(path.dirname(fileURLToPath(import.meta.url))); // scripts/tests/
const ledgerPath = new URL('../lib/retired-testing-contracts-req-20261007-001.json', import.meta.url);
const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8'));
const contractFile = 'testing-service-contract-req-20261007-001.test.mjs';
const contractPath = path.join(testsDir, contractFile);
const contractSource = readFileSync(contractPath, 'utf8');
const sha256Of = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
// 用例与其紧邻注释配对：注释块（/** … */）紧贴 test( 声明视为该用例的场景注释
const caseComments = [...contractSource.matchAll(/\/\*\*([^*]*(?:\*(?!\/)[^*]*)*)\*\/\s*\ntest\('([^']+)'/g)]
  .map((m) => ({ name: m[2], comment: m[1] }));

test('G1 台账完整性：22 条、name 唯一、字段与处置词表合法', () => {
  assert.equal(ledger.requirement, 'REQ-20261007-001');
  assert.equal(ledger.files.length, 22, '台账必须恰好 22 条');
  const names = ledger.files.map((f) => f.name);
  assert.equal(new Set(names).size, 22, '退役文件名不得重复');
  for (const file of ledger.files) {
    assert.match(file.name, /^testing-[a-z-]+$/, `条目名非法：${file.name}`);
    assert.match(file.sha256, /^[0-9a-f]{64}$/, `指纹缺失：${file.name}`);
    assert.equal(file.item, 'REQ-20261007-001');
    assert.equal(file.module, 'testing');
    assert.ok(['service-contract', 'non-page-contracts'].includes(file.disposition), `处置词表外：${file.disposition}`);
    assert.equal(typeof file.removed, 'boolean');
    assert.ok(Array.isArray(file.gist) === false && typeof file.gist === 'string' && file.gist.length > 0);
    if (file.removed === false) {
      assert.equal(file.retainedFile, `${file.name}-req-20261007-001.test.mjs`, `保留条目必须给 retainedFile：${file.name}`);
    }
  }
});

test('G2 退役与保留核验：删除文件不回潮，保留文件指纹一致', () => {
  for (const file of ledger.files) {
    const legacyPath = path.join(testsDir, `${file.name}-req-20261007-001.test.mjs`);
    if (file.removed) {
      assert.equal(existsSync(legacyPath), false, `${file.name} 应已退役删除（防回潮）`);
    } else {
      assert.equal(existsSync(legacyPath), true, `${file.name} 登记为保留但文件缺失`);
      assert.equal(sha256Of(legacyPath), file.sha256, `${file.name} 内容与处置前指纹不一致——改动保留文件须同步更新台账`);
    }
  }
});

test('G3 承接核验：targets 逐条真实存在且 SC 用例已定义', () => {
  const definedCases = caseComments.map((c) => c.name);
  const caseById = (id) => definedCases.find((n) => n === id || n.startsWith(`${id} `));
  for (const file of ledger.files) {
    if (file.disposition === 'non-page-contracts') continue; // 纯内部合同保留原文件自证，无承接目标
    assert.ok(Array.isArray(file.targets) && file.targets.length > 0, `条目必须有承接目标：${file.name}`);
    for (const target of file.targets) {
      const at = target.lastIndexOf('#');
      assert.ok(at > 0, `承接目标形态非法：${target}`);
      const [fileName, caseId] = [target.slice(0, at), target.slice(at + 1)];
      assert.ok(fileName === contractFile, `承接目标应指向服务合同文件：${target}`);
      assert.ok(caseById(caseId), `承接用例未定义：${target}`);
    }
  }
});

test('G4 回填核验：旧文件名以「来源」形态出现在承接用例注释', () => {
  const definedCases = caseComments.map((c) => c.name);
  for (const file of ledger.files) {
    if (file.disposition === 'non-page-contracts') continue; // 纯内部合同无承接目标，不要求回填
    const needle = `来源 ${file.name}-req-20261007-001.test.mjs`;
    const hit = file.targets.some((t) => {
      const id = t.slice(t.lastIndexOf('#') + 1);
      const c = caseComments.find((cc) => definedCases.includes(cc.name) && (cc.name === id || cc.name.startsWith(`${id} `)));
      return c && c.comment.includes(needle);
    });
    assert.ok(hit, `承接用例注释缺少回填：${needle}`);
  }
});

test('G5 一致性核验：承接文件全部用例注释含场景与单号', () => {
  assert.equal(caseComments.length, 12, '服务合同文件应恰好 12 个用例');
  for (const { name, comment } of caseComments) {
    assert.match(comment, /场景：/, `用例注释缺「场景」：${name}`);
    assert.match(comment, /单号 REQ-20261007-001/, `用例注释缺「单号」：${name}`);
    assert.match(name, /^SC-DEVTEST-API-\d{2} /, `用例名应使用 SC-DEVTEST-API 编号：${name}`);
  }
});
