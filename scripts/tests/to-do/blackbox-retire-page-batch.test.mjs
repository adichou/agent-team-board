#!/usr/bin/env node
// 页面收编批次退役守卫：retired-top-tests-page-batch.json 台账 + 单号回填核验。
// 用法：node scripts/tests/to-do/blackbox-retire-page-batch.test.mjs
// 覆盖（对齐 REQ-20261031-002 守卫口径）：
//   · G1 台账完整性（15 条、name 唯一、单号/模块/SC 格式、requirement 常量）；
//   · G2 退役核验（15 文件全部不存在，防回潮）；
//   · G2b 保留核验（B 组 8 个纯内部契约文件仍在顶层，防误删）；
//   · G3 承接核验（台账 SC 目标在 blackbox 真实存在）；
//   · G4 回填核验（「单号 <item>（来源 <name>.test.mjs）」出现在目标用例场景注释；
//     entry.skipAnnotation=true 豁免——目标为前批已回填用例，台账 replacementNote 说明）；
//   · G5 一致性核验（blackbox 全部 test() 用例紧邻注释含「场景」与「单号」）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const here = path.dirname(fileURLToPath(import.meta.url));
const testsRoot = path.resolve(here, '..');
const blackboxRoot = path.join(testsRoot, 'blackbox');
const manifest = JSON.parse(fs.readFileSync(path.join(testsRoot, 'lib/retired-top-tests-page-batch.json'), 'utf8'));
const names = manifest.files.map((file) => file.name);

// 从 test( 调用行向上收集紧邻注释（跳过空行，遇到代码即止，最多回看 15 行）。
function precedingComment(lines, index) {
  const collected = [];
  for (let j = index - 1; j >= 0 && j > index - 16; j -= 1) {
    const trimmed = lines[j].trim();
    if (trimmed === '' || trimmed.startsWith('*') || trimmed.startsWith('/*') || trimmed.startsWith('//')) {
      if (trimmed !== '') collected.unshift(trimmed);
    } else break;
  }
  return collected.join(' ');
}

// 递归收集目录内全部 .test.mjs 的 test() 用例：{ rel, id, comment }。
function blackboxCases(root) {
  const entries = fs.readdirSync(root, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  return entries.flatMap((entry) => {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) return blackboxCases(full);
    if (!entry.name.endsWith('.test.mjs')) return [];
    const lines = fs.readFileSync(full, 'utf8').split('\n');
    return lines.flatMap((line, index) => {
      const match = line.match(/^test\('([^']+)'/);
      return match ? [{ rel: path.relative(root, full).split(path.sep).join('/'), id: match[1].split(' ')[0], comment: precedingComment(lines, index) }] : [];
    });
  });
}

test('G1 台账完整性：15 条、name 唯一、单号/模块/SC 格式合法', () => {
  assert.equal(manifest.requirement, 'PENDING-REGISTRATION', 'requirement 待批次条目登记后与守卫同步回填');
  assert.equal(manifest.files.length, 15, '退役台账必须恰好 15 条');
  assert.equal(new Set(names).size, 15, '退役文件名不得重复');
  for (const file of manifest.files) {
    assert.match(file.name, /^[a-z0-9][a-z0-9-]*$/, `${file.name} 文件名格式`);
    assert.match(file.item, /^(REQ|BUG)-\d{8}-\d{3}$/, `${file.name} 单号格式`);
    assert.ok(['requirements', 'build', 'tasks', 'project', 'commands', 'setting', 'site', 'batch'].includes(file.module), `${file.name} 模块归属`);
    assert.ok(Array.isArray(file.scenarios), `${file.name} scenarios 必须为数组`);
    assert.ok(file.gist && file.gist.length > 0, `${file.name} 业务要点必填`);
    for (const sc of file.scenarios) assert.match(sc, /^SC-[A-Z]+(?:-[A-Z]+)*-\d+[a-z]?$/, `${file.name} SC 编号格式：${sc}`);
    if (file.scenarios.length === 0) assert.ok(file.replacementNote, `${file.name} 空 scenarios 必须注明无页面断言去向`);
  }
});

test('G2 退役核验：15 个顶层测试文件全部不存在（防回潮）', () => {
  const still = names.filter((name) => fs.existsSync(path.join(testsRoot, `${name}.test.mjs`)));
  assert.deepEqual(still, [], `仍存在的退役文件：${still.join('、')}`);
});

test('G2b 保留核验：B 组 8 个纯内部契约文件仍在顶层（防误删）', () => {
  const kept = ['req-20260916-001', 'req-20260919-001', 'req-20260921-006', 'req-20260929-001',
    'req-20260930-001', 'req-disc-serve', 'req-disc-store', 'req-doc-entry-20260916-003'];
  const missing = kept.filter((name) => !fs.existsSync(path.join(testsRoot, `${name}.test.mjs`)));
  assert.deepEqual(missing, [], `应保留顶层的文件缺失：${missing.join('、')}`);
});

test('G3 承接核验：台账全部 SC 目标在 blackbox 真实存在', () => {
  const cases = blackboxCases(blackboxRoot);
  const ids = new Set(cases.map((c) => c.id));
  const missing = manifest.files
    .flatMap((file) => file.scenarios.filter((sc) => !ids.has(sc)).map((sc) => `${file.name} → ${sc}`));
  assert.deepEqual(missing, [], `台账 SC 目标在 blackbox 不存在：${missing.join('、')}`);
});

test('G4 回填核验：单号与来源注释已回填到对应 SC 用例场景注释（skipAnnotation 豁免）', () => {
  const cases = blackboxCases(blackboxRoot);
  const byId = new Map(cases.map((c) => [c.id, c]));
  const gaps = [];
  for (const file of manifest.files) {
    if (file.skipAnnotation) continue;
    for (const sc of file.scenarios) {
      const target = byId.get(sc);
      const needle = `单号 ${file.item}（来源 ${file.name}.test.mjs）`;
      if (!target || !target.comment.includes(needle)) gaps.push(`${file.name} → ${sc} 缺回填：${needle}`);
    }
  }
  assert.deepEqual(gaps, [], `回填缺口：${gaps.join('；')}`);
});

test('G5 一致性核验：blackbox 全部用例紧邻注释含「场景」与「单号」', () => {
  const cases = blackboxCases(blackboxRoot);
  const gaps = cases
    .filter((c) => !c.comment.includes('场景：') || !c.comment.includes('单号'))
    .map((c) => `${c.rel}#${c.id}`);
  assert.deepEqual(gaps, [], `场景/单号注释缺口：${gaps.join('、')}`);
});
