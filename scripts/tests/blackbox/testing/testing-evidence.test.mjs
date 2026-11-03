// 条目测试证据读取与门禁展示黑盒用例：lite 黑盒世界（真实生产服务进程内 + 隔离内存卷），
// 经 GET /api/testing/evidence 与 GET /api/testing/report 生产 API 读取播种的条目证据。
// 覆盖面：CASE-01～03 完整证据组合展示、TAB-02 空态、CASE-04 部分缺失与损坏、旧 runId
// stale、COV 门禁 off/passed/unmeasured/failed、COV 损坏与 BUG 前缀、HTML 只读与 404、
// 非法条目编号拒绝、畸形证据的展示回退。
// 退役口径（REQ-20261031-004 同批）：loadItemTestEvidence / testCasesPresentation 直测与
// API 不可达的纯函数回退形态（presentation(null) 等）随纯 Core 合同退役。
// 用例注释格式：用例上方一行「场景」；断言按「预期 1/2/…」逐条注释。
// 单号：REQ-20261007-001；来源 scripts/tests/testing-evidence-req-20261007-001.test.mjs、
// testing-routes-req-20261007-001.test.mjs（R3 证据读取部分）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { openBoard, PROJECT_ROOT, BOARD_ROOT } from '../lite-board.mjs';

const ITEM = 'REQ-20261013-001';
const itemDir = (id = ITEM) => `${BOARD_ROOT}/data/requirements/${id}`;
const evidenceUrl = (item = ITEM, run = '') =>
  `/api/testing/evidence?project=${encodeURIComponent(PROJECT_ROOT)}&item=${item}${run ? `&run=${run}` : ''}`;
const reportUrl = (item = ITEM) =>
  `/api/testing/report?project=${encodeURIComponent(PROJECT_ROOT)}&item=${item}`;

// 播种完整证据：清单 + 红绿两阶段 + 全量计数 + 覆盖率摘要与 HTML 报告
function seedFullEvidence(filesystem, dir = itemDir()) {
  filesystem.writeFileSync(`${dir}/tests/manifest.json`, JSON.stringify({
    schema: 1, itemId: ITEM,
    methods: [
      { id: 'AM-02', path: 'scripts/web/actions/settings.mjs', changeType: '新增', caseIds: ['SET-02', 'SET-03'] },
      { id: 'AM-05', path: 'scripts/web/actions/testing.mjs', changeType: '新增', caseIds: ['CASE-01'] },
    ],
    files: { 'scripts/tests/x.test.mjs': 'h1' },
    cases: { 'SET-02': 'scripts/tests/x.test.mjs', 'SET-03': 'scripts/tests/x.test.mjs', 'CASE-01': 'scripts/tests/x.test.mjs' },
    fingerprint: 'fp1',
  }));
  filesystem.writeFileSync(`${dir}/tests/analysis-red.json`, JSON.stringify({
    phase: 'valid-red',
    results: [
      { caseId: 'SET-02', status: 'red', reason: 'ERR_ASSERTION' },
      { caseId: 'SET-03', status: 'red', reason: 'ERR_ASSERTION' },
      { caseId: 'CASE-01', status: 'red', reason: 'ERR_ASSERTION' },
    ],
    totals: { total: 3, red: 3 },
  }));
  filesystem.writeFileSync(`${dir}/tests/develop-results.json`, JSON.stringify({
    phase: 'verified',
    results: [
      { caseId: 'SET-02', status: 'pass' },
      { caseId: 'SET-03', status: 'fail', reason: '回归失败' },
      { caseId: 'CASE-01', status: 'pass' },
    ],
    totals: { total: 3, pass: 2, fail: 1 },
  }));
  filesystem.writeFileSync(`${dir}/tests/full-results.json`, JSON.stringify({
    totals: { tests: 431, pass: 430, fail: 1, skipped: 0, todo: 0, cancelled: 0 },
    durationMs: 123456, nodeVersion: 'v26.3.1',
  }));
  seedCoverageSummary(filesystem, dir);
}

// 播种覆盖率摘要（runId run-20261013-431；changed 默认全覆盖）
function seedCoverageSummary(filesystem, dir = itemDir(), changed = {
  covered: 20, total: 20, complete: true, uncovered: [],
  functions: [{ name: 'saveBranchCoveragePolicy', executed: true }],
}) {
  filesystem.writeFileSync(`${dir}/coverage/summary.json`, JSON.stringify({
    runId: 'run-20261013-431',
    changed,
    all: { covered: 900, total: 1000, complete: false, uncovered: [{ file: 'a.mjs' }], functions: [] },
    tool: 'istanbul-lib-instrument', generatedAt: '2026-10-13T00:00:00.000Z',
  }));
  filesystem.writeFileSync(`${dir}/coverage/html/index.html`, '<html>report</html>');
}

// 开启覆盖率门槛（门禁判定前提）
async function enableGate(http) {
  await http.request('POST', `/api/tasks/quality?project=${encodeURIComponent(PROJECT_ROOT)}`, { quality: { enforceChangedBranch100: true } });
}

/** 场景：CASE-01/02/03 完整证据——方法关联、红绿两阶段与全量计数组合为展示模型，失败用例如实展示。 */
test('CASE-01～03 完整证据组合展示', async t => {
  const f = await openBoard(t, { seed: seedFullEvidence });
  const http = f.environment.http;
  await enableGate(http);
  const r = await http.request('GET', evidenceUrl());
  // 预期 1：用例行来自清单且方法编号正确关联
  assert.equal(r.status, 200, '证据读取成功');
  assert.equal(r.json.cases.rows.length, 3, '用例行数来自清单');
  const row = r.json.cases.rows.find((x) => x.id === 'SET-02');
  assert.deepEqual(row.methods, ['AM-02'], '用例关联方法编号');
  assert.equal(row.analysis.status, 'red', '分析红灯阶段');
  assert.match(row.analysis.reason, /ERR_ASSERTION/, '红灯原因保留');
  assert.equal(row.develop.status, 'pass', '开发结果阶段');
  // 预期 2：失败用例如实展示，不虚构通过
  const failed = r.json.cases.rows.find((x) => x.id === 'SET-03');
  assert.equal(failed.develop.status, 'fail', '失败用例如实展示');
  // 预期 3：全量计数与两阶段标记如实（存在开发失败不得标记 verified）
  assert.equal(r.json.cases.totals.total, 431, '全量总数');
  assert.equal(r.json.cases.totals.failed, 1, '全量失败数');
  assert.equal(r.json.cases.totals.unrun, 0, '未运行数为 0');
  assert.equal(r.json.cases.totals.durationMs, 123456, '执行时长保留');
  assert.equal(r.json.cases.developVerified, false, '存在开发失败时不得标记 verified');
  assert.equal(r.json.cases.analysisRed, true, '有效红灯证据存在');
});

/** 场景：TAB-02 空态——无任何证据的条目返回空态而非失败，门禁为未测量。 */
test('TAB-02 空态明确', async t => {
  const f = await openBoard(t, { seed(fs) { fs.writeFileSync(`${itemDir('REQ-20261013-002')}/README.md`, '# 占位\n'); } });
  const http = f.environment.http;
  await enableGate(http);
  const r = await http.request('GET', evidenceUrl('REQ-20261013-002'));
  // 预期：空态标记 + 无行 + 无计数 + 门禁未测量（不显示 0% 或 100%）
  assert.equal(r.status, 200, '空态读取成功');
  assert.equal(r.json.cases.empty, true, '空态标记');
  assert.deepEqual(r.json.cases.rows, [], '无用例行');
  assert.equal(r.json.cases.totals, null, '无全量计数');
  assert.equal(r.json.coverageView.gate.state, 'unmeasured', '无证据未测量');
});

/** 场景：CASE-04 部分缺失与损坏——可读部分保留、问题列明，不能显示为通过。 */
test('CASE-04 部分缺失与损坏不显示为通过', async t => {
  const f = await openBoard(t, { seed: seedFullEvidence });
  const http = f.environment.http;
  await enableGate(http);
  liteFs.writeFileSync(`${itemDir()}/tests/analysis-red.json`, '{broken');
  liteFs.unlinkSync(`${itemDir()}/tests/develop-results.json`);
  const r = await http.request('GET', evidenceUrl());
  // 预期：红灯损坏与开发缺失分别判「未执行」（不虚构），两阶段标记如实回退
  assert.equal(r.status, 200, '部分损坏仍可读取');
  const row = r.json.cases.rows.find((x) => x.id === 'SET-02');
  assert.equal(row.analysis.status, '未执行', '红灯损坏时分析结果为未执行');
  assert.equal(row.develop.status, '未执行', '开发结果缺失为未执行');
  assert.equal(r.json.cases.analysisRed, false, '损坏红灯不算有效红灯');
  assert.equal(r.json.cases.developVerified, false, '缺失不算 verified');
  assert.ok((r.json.cases.problems || []).some((x) => /analysis-red\.json|损坏|没有可读/.test(JSON.stringify(x))), '问题清单列明损坏来源');
});

/** 场景：旧 runId 请求判过期并保留当前证据；匹配 runId 正常读取；空 runId 读最新。 */
test('CASE-05 runId 过期判定', async t => {
  const f = await openBoard(t, { seed: seedFullEvidence });
  const http = f.environment.http;
  const latest = await http.request('GET', evidenceUrl());
  // 预期 1：缺省读取最新证据
  assert.equal(latest.json.coverage.status, 'ok', '缺省读取最新');
  const stale = await http.request('GET', evidenceUrl(ITEM, 'run-19990101-001'));
  // 预期 2：旧 runId 判过期且保留可读的当前证据供展示
  assert.equal(stale.json.coverage.status, 'stale', '旧 runId 过期标记');
  assert.equal(stale.json.coverage.summary.runId, 'run-20261013-431', '保留当前证据');
  const matched = await http.request('GET', evidenceUrl(ITEM, 'run-20261013-431'));
  // 预期 3：匹配 runId 正常
  assert.equal(matched.json.coverage.status, 'ok', '匹配 runId 正常');
});

/** 场景：COV 门禁——未开启为关闭态；开启后 changed 全覆盖通过；缺证据未测量；未全覆盖失败并透出位置。 */
test('COV 门禁四态', async t => {
  const f = await openBoard(t, { seed: seedFullEvidence });
  const http = f.environment.http;
  // 预期 1：开关未开启为关闭态，计数照常展示
  const off = await http.request('GET', evidenceUrl());
  assert.equal(off.json.coverageView.gate.enabled, false, '门禁关闭态');
  assert.equal(off.json.coverageView.gate.state, 'off', '关闭态 state');
  assert.equal(off.json.coverageView.changed.total, 20, 'changed 计数展示');
  assert.equal(off.json.coverageView.all.covered, 900, 'all 计数展示');
  assert.equal(off.json.coverageView.htmlAvailable, true, 'HTML 报告可用标记');
  // 输入：开启门槛
  await enableGate(http);
  const on = await http.request('GET', evidenceUrl());
  // 预期 2：changed 全覆盖通过
  assert.equal(on.json.coverageView.gate.state, 'passed', '开启且全覆盖通过');
  // 输入：移除覆盖率摘要
  liteFs.unlinkSync(`${itemDir()}/coverage/summary.json`);
  const missing = await http.request('GET', evidenceUrl());
  // 预期 3：缺证据为未测量，不显示 0% 或 100%
  assert.equal(missing.json.coverageView.gate.state, 'unmeasured', '缺证据未测量');
  assert.equal(missing.json.coverageView.changed, null, '缺证据无计数');
  // 输入：恢复摘要但 changed 未全覆盖
  liteFs.writeFileSync(`${itemDir()}/coverage/summary.json`, JSON.stringify({
    runId: 'run-20261013-431',
    changed: { covered: 19, total: 20, complete: false, uncovered: [{ file: 'a.mjs', id: 3, index: 1, location: { start: { line: 9 } }, count: 0 }], functions: [] },
    all: { covered: 900, total: 1000, complete: false, uncovered: [], functions: [] },
    tool: 'istanbul-lib-instrument', generatedAt: '2026-10-13T00:00:00.000Z',
  }));
  const failedGate = await http.request('GET', evidenceUrl());
  // 预期 4：changed 未全覆盖未通过，未覆盖位置透出
  assert.equal(failedGate.json.coverageView.gate.state, 'failed', '未全覆盖未通过');
  assert.equal(failedGate.json.coverageView.uncovered.length, 1, '未覆盖位置透出');
});

/** 场景：COV 损坏与 BUG 前缀——损坏 summary 判损坏不虚构；BUG 条目读 bugs 目录；不存在条目空态。 */
test('COV 损坏判定与 BUG 条目目录', async t => {
  const f = await openBoard(t, { seed(fs) {
    fs.writeFileSync(`${BOARD_ROOT}/data/bugs/BUG-20261013-002/coverage/summary.json`, 'not-json');
  } });
  const http = f.environment.http;
  await enableGate(http);
  const broken = await http.request('GET', evidenceUrl('BUG-20261013-002'));
  // 预期 1：损坏 JSON 判损坏且不虚构摘要
  assert.equal(broken.json.coverage.status, 'broken', '损坏判损坏');
  assert.equal(broken.json.coverage.summary, null, '不虚构摘要');
  const empty = await http.request('GET', evidenceUrl('BUG-20261013-999'));
  // 预期 2：不存在条目为空态
  assert.equal(empty.json.cases.empty, true, '不存在条目空态');
});

/** 场景：归档 HTML 只读——绑定项目与条目返回 HTML，缺失 404，非法条目编号 400。 */
test('COV-REPORT HTML 只读与边界', async t => {
  const f = await openBoard(t, { seed: seedFullEvidence });
  const http = f.environment.http;
  const r = await http.request('GET', reportUrl());
  // 预期 1：HTML 内容与内容类型正确
  assert.equal(r.status, 200, 'HTML 读取成功');
  assert.match(r.text, /report/, '报告内容返回');
  assert.match(String(r.headers['content-type']), /text\/html/, 'HTML 内容类型');
  // 输入：移除报告文件
  liteFs.unlinkSync(`${itemDir()}/coverage/html/index.html`);
  const missing = await http.request('GET', reportUrl());
  assert.equal(missing.status, 404, '无报告 404');
  // 预期 2：非法条目编号 400
  const bad = await http.request('GET', reportUrl('NOT-ID'));
  assert.equal(bad.status, 400, '非法条目编号拒绝');
  const badEvidence = await http.request('GET', evidenceUrl('NOT-ID'));
  assert.equal(badEvidence.status, 400, 'evidence 非法条目编号拒绝');
});
