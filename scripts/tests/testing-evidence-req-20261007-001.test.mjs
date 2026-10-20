#!/usr/bin/env node
// REQ-20261007-001 契约测试 —— 条目测试证据读取与展示模型（scripts/lib/testing-evidence.mjs）。
// 覆盖（TAB-02、CASE-01～05、COV 展示口径）：
//   - 完整证据：方法/用例/红绿两阶段/全量计数组合展示；覆盖率 changed/all 与门禁状态
//   - 空态 / 部分缺失 / 损坏 JSON / 旧 runId：明确未验证或过期，不显示为通过或默认 100%
//   - 门禁：未开启为关闭态；开启后 complete 才通过；缺证据为未测量
// 用法：node scripts/tests/testing-evidence-req-20261007-001.test.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  loadItemTestEvidence,
  testCasesPresentation,
  loadItemCoverageEvidence,
  coveragePresentation,
} from '../lib/testing-evidence.mjs';

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

const mkBoard = () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-evidence-')));
  return root;
};
const itemDir = (root, id = 'REQ-20261013-001') => path.join(root, 'data', 'requirements', id);

const writeJson = (p, obj) => {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(obj));
};

const seedFullEvidence = (root) => {
  const dir = itemDir(root);
  writeJson(path.join(dir, 'tests', 'manifest.json'), {
    schema: 1,
    itemId: 'REQ-20261013-001',
    methods: [
      { id: 'AM-02', path: 'scripts/web/actions/settings.mjs', changeType: '新增', caseIds: ['SET-02', 'SET-03'] },
      { id: 'AM-05', path: 'scripts/web/actions/testing.mjs', changeType: '新增', caseIds: ['CASE-01'] },
    ],
    files: { 'scripts/tests/x.test.mjs': 'h1' },
    cases: { 'SET-02': 'scripts/tests/x.test.mjs', 'SET-03': 'scripts/tests/x.test.mjs', 'CASE-01': 'scripts/tests/x.test.mjs' },
    fingerprint: 'fp1',
  });
  writeJson(path.join(dir, 'tests', 'analysis-red.json'), {
    phase: 'valid-red',
    results: [
      { caseId: 'SET-02', status: 'red', reason: 'ERR_ASSERTION' },
      { caseId: 'SET-03', status: 'red', reason: 'ERR_ASSERTION' },
      { caseId: 'CASE-01', status: 'red', reason: 'ERR_ASSERTION' },
    ],
    totals: { total: 3, red: 3 },
  });
  writeJson(path.join(dir, 'tests', 'develop-results.json'), {
    phase: 'verified',
    results: [
      { caseId: 'SET-02', status: 'pass' },
      { caseId: 'SET-03', status: 'fail', reason: '回归失败' },
      { caseId: 'CASE-01', status: 'pass' },
    ],
    totals: { total: 3, pass: 2, fail: 1 },
  });
  writeJson(path.join(dir, 'tests', 'full-results.json'), {
    totals: { tests: 431, pass: 430, fail: 1, skipped: 0, todo: 0, cancelled: 0 },
    durationMs: 123456,
    nodeVersion: 'v26.3.1',
  });
  writeJson(path.join(dir, 'coverage', 'summary.json'), {
    runId: 'run-20261013-431',
    changed: { covered: 20, total: 20, complete: true, uncovered: [], functions: [{ name: 'saveBranchCoveragePolicy', executed: true }] },
    all: { covered: 900, total: 1000, complete: false, uncovered: [{ file: 'a.mjs' }], functions: [] },
    tool: 'istanbul-lib-instrument',
    generatedAt: '2026-10-13T00:00:00.000Z',
  });
  fs.mkdirSync(path.join(dir, 'coverage', 'html'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'coverage', 'html', 'index.html'), '<html>report</html>');
  return dir;
};

t('CASE-01/02/03 完整证据：方法关联、红绿两阶段、全量计数组合为展示模型', () => {
  const root = mkBoard();
  try {
    seedFullEvidence(root);
    const evidence = loadItemTestEvidence(root, 'REQ-20261013-001');
    assert.equal(evidence.status, 'ok', '完整证据状态 ok');
    const p = testCasesPresentation(evidence);
    assert.equal(p.rows.length, 3, '用例行数来自清单');
    const row = p.rows.find((r) => r.id === 'SET-02');
    assert.deepEqual(row.methods, ['AM-02'], '用例关联方法编号');
    assert.equal(row.analysis.status, 'red', '分析红灯阶段');
    assert.match(row.analysis.reason, /ERR_ASSERTION/, '红灯原因保留');
    assert.equal(row.develop.status, 'pass', '开发结果阶段');
    const failed = p.rows.find((r) => r.id === 'SET-03');
    assert.equal(failed.develop.status, 'fail', '失败用例如实展示');
    assert.equal(p.totals.total, 431, '全量总数');
    assert.equal(p.totals.failed, 1, '全量失败数');
    assert.equal(p.totals.unrun, 0, '未运行数为 0');
    assert.equal(p.totals.durationMs, 123456, '执行时长保留');
    assert.equal(p.developVerified, false, '存在开发失败时不得标记 verified');
    assert.equal(p.analysisRed, true, '有效红灯证据存在');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

t('TAB-02 空态：无任何证据的条目返回 empty，展示模型明确空态而非失败', () => {
  const root = mkBoard();
  try {
    fs.mkdirSync(itemDir(root), { recursive: true });
    const evidence = loadItemTestEvidence(root, 'REQ-20261013-001');
    assert.equal(evidence.status, 'empty', '无证据状态 empty');
    const p = testCasesPresentation(evidence);
    assert.deepEqual(p.rows, [], '无用例行');
    assert.equal(p.totals, null, '无全量计数');
    assert.equal(p.empty, true, '展示模型带空态标记');
    const cov = loadItemCoverageEvidence(root, 'REQ-20261013-001');
    assert.equal(cov.status, 'empty', '覆盖率空态');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

t('CASE-04 部分缺失与损坏：可读部分保留、问题列明，不能显示为通过', () => {
  const root = mkBoard();
  try {
    const dir = seedFullEvidence(root);
    fs.rmSync(path.join(dir, 'tests', 'develop-results.json'));
    fs.writeFileSync(path.join(dir, 'tests', 'analysis-red.json'), '{broken');
    const evidence = loadItemTestEvidence(root, 'REQ-20261013-001');
    assert.equal(evidence.status, 'partial', '部分可读状态 partial');
    assert.ok(evidence.problems.some((x) => /analysis-red\.json/.test(x)), '损坏文件进问题清单');
    assert.ok(evidence.problems.some((x) => /develop-results\.json/.test(x)), '缺失文件进问题清单');
    const p = testCasesPresentation(evidence);
    const row = p.rows.find((r) => r.id === 'SET-02');
    assert.equal(row.analysis.status, '未执行', '红灯损坏时分析结果为未执行（不虚构）');
    assert.equal(row.develop.status, '未执行', '开发结果缺失为未执行');
    assert.equal(p.analysisRed, false, '损坏红灯不算有效红灯');
    assert.equal(p.developVerified, false, '缺失不算 verified');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

t('CASE-04 旧 runId：请求的 runId 与证据不符判 stale；缺 runId 请求读最新', () => {
  const root = mkBoard();
  try {
    seedFullEvidence(root);
    const latest = loadItemCoverageEvidence(root, 'REQ-20261013-001');
    assert.equal(latest.status, 'ok', '缺省读取最新证据');
    const stale = loadItemCoverageEvidence(root, 'REQ-20261013-001', 'run-19990101-001');
    assert.equal(stale.status, 'stale', '旧 runId 判过期');
    assert.equal(stale.summary.runId, 'run-20261013-431', '保留可读的当前证据供展示');
    const matched = loadItemCoverageEvidence(root, 'REQ-20261013-001', 'run-20261013-431');
    assert.equal(matched.status, 'ok', '匹配 runId 正常读取');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

t('COV 展示与门禁：changed/all 分开展示；未开启=关闭；开启后 complete 才通过；缺证据未测量', () => {
  const root = mkBoard();
  try {
    seedFullEvidence(root);
    const off = coveragePresentation(loadItemCoverageEvidence(root, 'REQ-20261013-001'), { quality: { enforceChangedBranch100: false } });
    assert.equal(off.gate.enabled, false, '开关未开启');
    assert.equal(off.gate.state, 'off', '门禁关闭态');
    assert.equal(off.changed.covered, 20, 'changed 计数展示');
    assert.equal(off.changed.total, 20, 'changed 总数展示');
    assert.equal(off.all.covered, 900, 'all 计数展示（不要求 100%）');
    assert.ok(off.htmlAvailable, 'HTML 报告可用标记');
    const on = coveragePresentation(loadItemCoverageEvidence(root, 'REQ-20261013-001'), { quality: { enforceChangedBranch100: true } });
    assert.equal(on.gate.state, 'passed', '开启且 changed 全覆盖 → 通过');
    fs.rmSync(path.join(itemDir(root), 'coverage', 'summary.json'));
    const missing = coveragePresentation(loadItemCoverageEvidence(root, 'REQ-20261013-001'), { quality: { enforceChangedBranch100: true } });
    assert.equal(missing.gate.state, 'unmeasured', '缺证据为未测量，不得显示 0% 或 100%');
    assert.equal(missing.changed, null, '缺证据无计数');
    // changed 未覆盖全：门禁失败
    seedFullEvidence(root);
    const summaryPath = path.join(itemDir(root), 'coverage', 'summary.json');
    const summary = JSON.parse(fs.readFileSync(summaryPath, 'utf8'));
    summary.changed = { covered: 19, total: 20, complete: false, uncovered: [{ file: 'a.mjs', id: 3, index: 1, location: { start: { line: 9 } }, count: 0 }], functions: [] };
    writeJson(summaryPath, summary);
    const failedGate = coveragePresentation(loadItemCoverageEvidence(root, 'REQ-20261013-001'), { quality: { enforceChangedBranch100: true } });
    assert.equal(failedGate.gate.state, 'failed', 'changed 未全覆盖 → 未通过');
    assert.equal(failedGate.uncovered.length, 1, '未覆盖位置透出');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

t('COV 损坏与 Bug 条目：损坏 summary 判损坏不虚构；BUG- 前缀条目读 bugs 目录', () => {
  const root = mkBoard();
  try {
    const dir = path.join(root, 'data', 'bugs', 'BUG-20261013-002');
    fs.mkdirSync(path.join(dir, 'coverage'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'coverage', 'summary.json'), 'not-json');
    const broken = loadItemCoverageEvidence(root, 'BUG-20261013-002');
    assert.equal(broken.status, 'broken', '损坏 JSON 判损坏');
    assert.equal(broken.summary, null, '不虚构摘要');
    const empty = loadItemCoverageEvidence(root, 'BUG-20261013-999');
    assert.equal(empty.status, 'empty', '不存在条目为空态');
    const badId = loadItemCoverageEvidence(root, 'NOTANID-1');
    assert.equal(badId.status, 'invalid', '非法条目编号拒绝');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

t('合同边界：非法编号 / 空证据目录 / null 值 JSON / 展示模型回退字段全部如实回退', () => {
  const root = mkBoard();
  try {
    // 非法编号（含 undefined）与 null 输入
    assert.equal(loadItemTestEvidence(root, 'BAD-1').status, 'invalid', '非法编号（用例证据）');
    assert.equal(loadItemTestEvidence(root, undefined).status, 'invalid', '缺省编号非法');
    assert.equal(loadItemCoverageEvidence(root).status, 'invalid', '非法编号（覆盖率）');
    const nullCov = coveragePresentation(null, {});
    assert.equal(nullCov.gate.state, 'off', '空证据门禁关闭态');
    assert.equal(nullCov.evidenceStatus, 'invalid', '空证据状态 invalid');
    assert.deepEqual(nullCov.problems, [], '空证据问题清单为空数组');
    assert.equal(testCasesPresentation(null).empty, false, '空输入展示模型安全返回');
    // 证据目录存在但无可读文件；JSON 值为 null 视为损坏
    const dir = itemDir(root);
    fs.mkdirSync(path.join(dir, 'tests'), { recursive: true });
    const onlyDir = loadItemTestEvidence(root, 'REQ-20261013-001');
    assert.equal(onlyDir.status, 'partial', '仅有目录判 partial');
    assert.ok(onlyDir.problems.some((x) => /没有可读/.test(x)), '目录空态有说明');
    fs.writeFileSync(path.join(dir, 'tests', 'manifest.json'), 'null');
    const nullJson = loadItemTestEvidence(root, 'REQ-20261013-001');
    assert.equal(nullJson.status, 'partial', 'null 值 JSON 判损坏');
    assert.ok(nullJson.problems.some((x) => /损坏/.test(x)), '损坏说明进清单');
    // 展示模型回退：无 cases/methods 的清单、非法方法条目、缺方法关联、缺红绿条目与回退字段
    const p1 = testCasesPresentation({ manifest: { itemId: 'X' } });
    assert.deepEqual(p1.rows, [], '无 cases 清单无行');
    assert.deepEqual(p1.problems, [], '缺问题清单回退空数组');
    const p2 = testCasesPresentation({
      manifest: {
        cases: { 'CASE-09': 'scripts/tests/y.test.mjs', 'CASE-10': 'scripts/tests/y.test.mjs' },
        methods: [null, {}, { id: 'AM-09', caseIds: ['CASE-09'] }, { caseIds: ['CASE-09'] }],
      },
      analysisRed: { phase: 'valid-red', results: [null, { caseId: 'CASE-09' }] },
      developResults: { phase: 'verified', results: [null, { caseId: 'CASE-09' }] },
      fullResults: { totals: { total: 5, passed: 2, failed: 1 } },
      problems: [],
    });
    const row9 = p2.rows[0];
    assert.deepEqual(p2.rows[1].methods, [], '无方法关联用例回退空数组');
    assert.equal(p2.rows[1].analysis.status, '未执行', '无红灯条目为未执行');
    assert.deepEqual(row9.methods, ['AM-09', ''], '非法方法条目跳过、缺编号方法以空串关联');
    assert.equal(row9.analysis.status, 'unknown', '红灯条目缺状态回退 unknown');
    assert.equal(row9.develop.status, 'unknown', '开发条目缺状态回退 unknown');
    assert.equal(p2.totals.total, 5, '全量计数回退 total 键');
    assert.equal(p2.totals.unrun, 2, '未运行计数按差值计算');
    assert.equal(p2.totals.durationMs, null, '缺时长回退 null');
    assert.equal(p2.totals.nodeVersion, null, '缺运行时版本回退 null');
    const zero = testCasesPresentation({ manifest: { cases: {} }, fullResults: { totals: {} } });
    assert.deepEqual(zero.totals, { total: 0, passed: 0, failed: 0, skipped: 0, todo: 0, cancelled: 0, unrun: 0, durationMs: null, nodeVersion: null }, '空计数全回退 0');
    // 覆盖率展示回退：summary 缺 changed/all 与字段
    const cov = coveragePresentation({ status: 'ok', problems: [], summary: {}, htmlAvailable: false }, { quality: { enforceChangedBranch100: true } });
    assert.equal(cov.gate.state, 'unmeasured', '缺 changed 时门禁未测量');
    assert.equal(cov.changed, null, '缺 changed 计数为 null');
    assert.equal(cov.all, null, '缺 all 计数为 null');
    const partial = coveragePresentation({ status: 'ok', problems: [], summary: { changed: {}, all: {} }, htmlAvailable: true }, { quality: { enforceChangedBranch100: true } });
    assert.deepEqual(partial.changed, { covered: 0, total: 0 }, '缺字段回退 0');
    assert.deepEqual(partial.uncovered, [], '缺未覆盖清单回退空');
    assert.equal(partial.tool, null, '缺工具信息回退 null');
    assert.equal(partial.generatedAt, null, '缺生成时间回退 null');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    failed++;
    console.error(`✗ ${name}\n    ${String(e.message).split('\n')[0]}`);
  }
}
console.log(failed ? `\n${failed} 个用例未通过` : '\n全部通过');
process.exit(failed ? 1 : 0);
