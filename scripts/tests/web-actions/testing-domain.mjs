#!/usr/bin/env node
// REQ-20261007-001 action 业务用例（web-actions）：测试证据域（AM-05～08 的 action 层）。
// 覆盖（TAB-01～03、CASE-01～05、COV 展示与页签规则的 action 口径）：
//   - 证据读取：用例行 / 红绿两阶段 / 全量计数 / 覆盖率门禁展示模型
//   - 空态与过期（runId 不匹配）、读取失败保留旧数据并标记
//   - 切项目/条目丢弃旧结果；迟到响应不写入
//   - 详情页签规则（drawerDocTabs 结构化页签 + 旧 test-cases.md 深链归一）
// 运行：node --experimental-vm-modules scripts/tests/web-actions/testing-domain.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply, deferred } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';

const EVIDENCE_ITEM = 'REQ-20261013-001';

const seedEvidence = (fs, projectRoot) => {
  const dir = `${projectRoot}/agent-team-board/data/requirements/${EVIDENCE_ITEM}`;
  fs.mkdirSync(`${dir}/tests`, { recursive: true });
  fs.mkdirSync(`${dir}/coverage/html`, { recursive: true });
  fs.writeFileSync(`${dir}/tests/manifest.json`, JSON.stringify({
    schema: 1, itemId: EVIDENCE_ITEM,
    methods: [{ id: 'AM-02', path: 'scripts/web/actions/settings.mjs', changeType: '新增', caseIds: ['SET-02', 'SET-03'] }],
    files: {}, cases: { 'SET-02': 'scripts/tests/x.test.mjs', 'SET-03': 'scripts/tests/x.test.mjs' }, fingerprint: 'fp',
  }));
  fs.writeFileSync(`${dir}/tests/analysis-red.json`, JSON.stringify({ phase: 'valid-red', results: [{ caseId: 'SET-02', status: 'red', reason: 'ERR_ASSERTION' }, { caseId: 'SET-03', status: 'red', reason: 'ERR_ASSERTION' }], totals: { total: 2, red: 2 } }));
  fs.writeFileSync(`${dir}/tests/develop-results.json`, JSON.stringify({ phase: 'verified', results: [{ caseId: 'SET-02', status: 'pass' }, { caseId: 'SET-03', status: 'fail', reason: '回归失败' }], totals: { total: 2, pass: 1, fail: 1 } }));
  fs.writeFileSync(`${dir}/tests/full-results.json`, JSON.stringify({ totals: { tests: 9, pass: 8, fail: 1, skipped: 0, todo: 0, cancelled: 0 }, durationMs: 42, nodeVersion: 'v26.3.1' }));
  fs.writeFileSync(`${dir}/coverage/summary.json`, JSON.stringify({
    runId: 'run-20261013-430',
    changed: { covered: 10, total: 10, complete: true, uncovered: [], functions: [] },
    all: { covered: 10, total: 16, complete: false, uncovered: [], functions: [] },
    tool: 'istanbul-lib-instrument', generatedAt: '2026-10-13T00:00:00.000Z',
  }));
  fs.writeFileSync(`${dir}/coverage/html/index.html`, '<html>report</html>');
};

const fixture = (options = {}) => actionFixture({
  domain: 'testing',
  factory: 'createTestingActions',
  state: { project: '/p', drawer: { id: EVIDENCE_ITEM }, tasks: {}, codex: {}, git: {}, layout: {} },
  components: {},
  seed(fs, projectRoot) {
    seedEvidence(fs, projectRoot);
    options.seed?.(fs, projectRoot);
  },
  ...(options.fixture || {}),
});

/**
 * 场景：条目证据读取与展示模型（AM-05～07、CASE-01～03）。
 * 输入：完整证据条目 → loadItemTestEvidence → 展示模型。
 * 预期：用例行含方法关联与红绿两阶段；全量计数透出；覆盖率门禁（未开启为关闭态）。
 * 单号：REQ-20261007-001
 */
async function evidenceLoadAndPresentation() {
  const f = await fixture();
  try {
    await f.action.loadItemTestEvidence(EVIDENCE_ITEM);
    const cases = f.action.testCasesPresentation();
    assert.equal(cases.rows.length, 2, '用例行来自清单');
    const row = cases.rows.find((r) => r.id === 'SET-02');
    assert.deepEqual(row.methods, ['AM-02'], '方法关联');
    assert.equal(row.analysis.status, 'red', '分析红灯');
    assert.equal(row.develop.status, 'pass', '开发结果');
    assert.equal(cases.totals.total, 9, '全量总数');
    assert.equal(cases.developVerified, false, '存在开发失败不标记 verified');
    const cov = f.action.coveragePresentation();
    assert.equal(cov.gate.enabled, false, '覆盖率门槛未开启');
    assert.equal(cov.gate.state, 'off', '关闭态');
    assert.equal(cov.changed.total, 10, 'changed 总数');
    assert.equal(cov.all.total, 16, 'all 总数独立');
    assert.ok(cov.htmlAvailable, 'HTML 报告可用');
    const m = f.action.evidenceModel();
    assert.equal(m.loading, false, '完成非加载中');
    assert.equal(m.error, null, '无错误');
  } finally { await f.dispose(); }
}

/**
 * 场景：空态与过期（TAB-02、CASE-04）。
 * 输入：无证据条目读取；匹配/不匹配 runId 读取。
 * 预期：空态明确标记；runId 不匹配判过期但保留可读摘要。
 * 单号：REQ-20261007-001
 */
async function emptyAndStaleEvidence() {
  const f = await fixture();
  try {
    await f.action.loadItemTestEvidence('REQ-20261013-002');
    const cases = f.action.testCasesPresentation();
    assert.equal(cases.empty, true, '空态标记');
    assert.equal(f.action.coveragePresentation().gate.state, 'off', '门槛未开启为关闭态（不虚构未测量）');
    const ok = await f.action.loadItemCoverageEvidence(EVIDENCE_ITEM, 'run-20261013-430');
    assert.equal(ok.coverage.status, 'ok', '匹配 runId 正常');
    const stale = await f.action.loadItemCoverageEvidence(EVIDENCE_ITEM, 'run-19990101-001');
    assert.equal(stale.coverage.status, 'stale', '旧 runId 过期');
    assert.equal(stale.coverage.summary.runId, 'run-20261013-430', '保留可读摘要');
  } finally { await f.dispose(); }
}

/**
 * 场景：读取失败保留旧数据并标记；迟到响应丢弃（CASE-05）。
 * 输入：已读证据 → 注入 500 再读 → 挂起读取期间切项目。
 * 预期：失败后旧展示数据保留并显示错误；迟到响应不写入新项目。
 * 单号：REQ-20261007-001
 */
async function failureKeepsOldDataAndLateDrop() {
  const f = await fixture();
  try {
    await f.action.loadItemTestEvidence(EVIDENCE_ITEM);
    const before = f.action.testCasesPresentation();
    f.routes['GET /api/testing/evidence'] = reply({ error: '服务暂不可用' }, 503);
    await f.action.loadItemTestEvidence(EVIDENCE_ITEM);
    assert.equal(f.action.testCasesPresentation(), before, '失败保留旧展示数据');
    assert.match(f.action.evidenceModel().error, /读取失败/, '错误标记');
    delete f.routes['GET /api/testing/evidence'];
    // 迟到：读取挂起期间切项目
    const gate = deferred();
    f.routes['GET /api/testing/evidence'] = { phase: 'response', wait: gate.promise };
    const pending = f.action.loadItemTestEvidence(EVIDENCE_ITEM);
    f.state.project = '/other';
    gate.resolve();
    const r = await pending;
    assert.equal(r, null, '迟到响应返回 null');
    assert.equal(f.action.evidenceModel().error, null, '迟到响应不写入新项目状态');
    // 双读竞态：旧读取挂起期间新读取完成——旧读取的完成态不覆盖新读取
    const gateA = deferred();
    delete f.routes['GET /api/testing/evidence'];
    f.routes['GET /api/testing/evidence'] = { phase: 'response', wait: gateA.promise };
    const slow = f.action.loadItemTestEvidence(EVIDENCE_ITEM);
    delete f.routes['GET /api/testing/evidence']; // 新读取走真实服务端
    f.state.project = '/p';
    await f.action.loadItemTestEvidence(EVIDENCE_ITEM);
    gateA.resolve();
    await slow;
    const m = f.action.evidenceModel();
    assert.equal(m.loading, false, '旧读取完成不覆盖加载态');
    assert.ok(m.cases, '新读取结果保留');
  } finally { await f.dispose(); }
}

/**
 * 场景：详情刷新入口（AM-08 action 口径）。
 * 输入：drawer 有条目刷新；抽屉关闭（无条目）刷新。
 * 预期：有条目读取当前条目证据；无条目清空旧证据。
 * 单号：REQ-20261007-001
 */
async function refreshEntryPoints() {
  const f = await fixture();
  try {
    const r = await f.action.refreshItemEvidence();
    assert.equal(r.evidence.status, 'ok', '按抽屉条目刷新');
    f.state.drawer = {};
    const cleared = await f.action.refreshItemEvidence();
    assert.equal(cleared, null, '无条目返回 null');
    const m = f.action.evidenceModel();
    assert.equal(m.cases, null, '旧证据清空');
    assert.equal(m.coverageView, null, '覆盖率证据清空');
  } finally { await f.dispose(); }
}

/**
 * 场景：详情页签规则（TAB-01/03 的 action 口径）。
 * 输入：drawerDocTabs / drawerTabValid / normalizeDrawerTab 规则函数。
 * 预期：cases/coverage 固定页签；licenses 条件插入；旧 test-cases.md 深链归一为 cases 有效。
 * 单号：REQ-20261007-001
 */
async function drawerTabRules() {
  const f = await fixture();
  try {
    const items = f.exports.items;
    const withReport = items.drawerDocTabs({ docs: ['README.md', 'design.md', 'test-report.md'] });
    assert.deepEqual([...withReport], ['README.md', 'design.md', 'cases', 'coverage', 'test-report.md'], '固定页签 + 报告末位');
    const withLicenses = items.drawerDocTabs({ docs: ['README.md', 'design.md', 'licenses.md'] });
    assert.deepEqual([...withLicenses], ['README.md', 'design.md', 'licenses.md', 'cases', 'coverage'], 'licenses 插设计之后');
    const bare = items.drawerDocTabs({});
    assert.deepEqual([...bare], ['README.md', 'design.md', 'cases', 'coverage'], '无附加文档的基本序列');
    assert.equal(items.DOC_LABEL.cases, '测试用例', '结构化页签文案');
    assert.equal(items.DOC_LABEL.coverage, '测试覆盖率', '覆盖率页签文案');
    assert.equal(items.normalizeDrawerTab('test-cases.md'), 'cases', '旧页签归一');
    assert.equal(items.normalizeDrawerTab('README.md'), 'README.md', '非别名原样返回');
    assert.equal(items.drawerTabValid('cases', { docs: [] }), true, 'cases 页签恒有效（证据空态由展示层处理）');
    assert.equal(items.drawerTabValid('test-cases.md', { docs: [] }), true, '旧深链经归一有效');
    assert.equal(items.drawerTabValid('unknown.md', { docs: [] }), false, '未知文档页签无效');
    assert.equal(items.drawerTabValid('info', {}), true, 'info 恒有效');
    assert.equal(items.drawerTabValid('disc', {}, { oncallVisible: true }), true, 'disc 可见时有效');
    assert.equal(items.drawerTabValid('disc', {}, { oncallVisible: false }), false, 'disc 隐藏时无效');
  } finally { await f.dispose(); }
}

runCases([
  evidenceLoadAndPresentation,
  emptyAndStaleEvidence,
  failureKeepsOldDataAndLateDrop,
  refreshEntryPoints,
  drawerTabRules,
]).catch((e) => { console.error(e); process.exit(1); });
