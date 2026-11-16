// REQ-20261007-001 条目测试证据读取与展示模型（testing 域 AM-05～07 的服务端合同层）。
// 设计口径（design.md「数据、归档和报告服务」/ README TAB-02、CASE-01～05、COV 展示）：
//   - 证据目录：条目目录 tests/{manifest,analysis-red,develop-results,full-results}.json + coverage/summary.json
//   - 读取异常/部分缺失/损坏：保留可读部分并明确标记（partial/broken/stale），不显示为通过或默认 100%
//   - 展示模型纯计算：用例按稳定 ID 组合方法关联、红绿两阶段与全量计数；changed/all 独立；门禁状态机
//     off（未开启）/ unmeasured（缺证据）/ passed（complete===true 实际计数）/ failed / stale
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';

const KIND_OF = { REQ: 'requirements', BUG: 'bugs' };

// 条目目录归属：REQ- → data/requirements，BUG- → data/bugs；非法编号返回 null。
export function i_itemEvidenceDir(dataDir, itemId) {
  const m = /^(REQ|BUG)-\d{4}\d{2}\d{2}-\d{3}$/.exec(String(itemId || ''));
  if (!m) return null;
  return path.join(dataDir, 'data', KIND_OF[m[1]], itemId);
}

// 读单份 JSON：缺失返回 { missing:true }，损坏返回 { broken:true }，正常返回 { value }。
function f_readJson(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return { missing: true };
  }
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== 'object') return { broken: true };
    return { value };
  } catch {
    return { broken: true };
  }
}

// 读取条目测试证据（用例 / 红绿 / 全量）。状态：ok / partial（部分缺失或损坏）/ empty（无任何文件）。
export function i_loadItemTestEvidence(dataDir, itemId) {
  const dir = i_itemEvidenceDir(dataDir, itemId);
  if (!dir) return { status: 'invalid', problems: ['条目编号非法'], manifest: null, analysisRed: null, developResults: null, fullResults: null };
  const files = {
    manifest: path.join(dir, 'tests', 'manifest.json'),
    analysisRed: path.join(dir, 'tests', 'analysis-red.json'),
    developResults: path.join(dir, 'tests', 'develop-results.json'),
    fullResults: path.join(dir, 'tests', 'full-results.json'),
  };
  const problems = [];
  const out = { status: 'ok', problems, manifest: null, analysisRed: null, developResults: null, fullResults: null };
  let present = 0;
  for (const [key, file] of Object.entries(files)) {
    const r = f_readJson(file);
    if (r.missing) continue;
    present += 1;
    if (r.broken) {
      problems.push(`证据文件损坏：${path.relative(dir, file)}`);
      continue;
    }
    out[key] = r.value;
  }
  if (present === 0) {
    const anyDir = fs.existsSync(path.join(dir, 'tests')) || fs.existsSync(path.join(dir, 'coverage'));
    out.status = anyDir ? 'partial' : 'empty';
    if (anyDir) problems.push('证据目录存在但没有可读的测试证据文件');
    return out;
  }
  // 部分缺失：至少一份可读时，其余缺失文件逐一列明（不静默忽略）
  for (const [key, file] of Object.entries(files)) {
    if (out[key] === null) problems.push(`证据文件缺失：${path.relative(dir, file)}`);
  }
  if (problems.length) out.status = 'partial';
  return out;
}

// 用例展示模型：稳定 ID 行（方法关联 / 分析红灯 / 开发结果）+ 全量计数 + 状态标记。
export function i_testCasesPresentation(evidence) {
  const manifest = evidence && evidence.manifest;
  if (!manifest) {
    return { empty: !!evidence && evidence.status === 'empty', rows: [], totals: null, analysisRed: false, developVerified: false, problems: ['尚无测试证据'] };
  }
  const caseFileOf = manifest.cases && typeof manifest.cases === 'object' ? manifest.cases : {};
  const methods = Array.isArray(manifest.methods) ? manifest.methods : [];
  const methodIdsOf = {};
  for (const m of methods) {
    if (!m || typeof m !== 'object' || !Array.isArray(m.caseIds)) continue;
    for (const cid of m.caseIds) {
      (methodIdsOf[cid] ||= []).push(String(m.id ?? ''));
    }
  }
  const redOf = new Map();
  const redResults = evidence.analysisRed && Array.isArray(evidence.analysisRed.results) ? evidence.analysisRed.results : [];
  for (const r of redResults) {
    if (r && typeof r === 'object' && r.caseId != null) redOf.set(String(r.caseId), r);
  }
  const devOf = new Map();
  const devResults = evidence.developResults && Array.isArray(evidence.developResults.results) ? evidence.developResults.results : [];
  for (const r of devResults) {
    if (r && typeof r === 'object' && r.caseId != null) devOf.set(String(r.caseId), r);
  }
  const rows = Object.keys(caseFileOf).sort().map((id) => {
    const red = redOf.get(id);
    const dev = devOf.get(id);
    return {
      id,
      file: caseFileOf[id],
      methods: methodIdsOf[id] || [],
      analysis: red ? { status: red.status ?? 'unknown', reason: red.reason ?? '' } : { status: '未执行', reason: '' },
      develop: dev ? { status: dev.status ?? 'unknown', reason: dev.reason ?? '' } : { status: '未执行', reason: '' },
    };
  });
  const fr = evidence.fullResults && evidence.fullResults.totals && typeof evidence.fullResults.totals === 'object' ? evidence.fullResults.totals : null;
  let totals = null;
  if (fr) {
    const tests = Number(fr.tests ?? fr.total ?? 0);
    const pass = Number(fr.pass ?? fr.passed ?? 0);
    const fail = Number(fr.fail ?? fr.failed ?? 0);
    const skipped = Number(fr.skipped ?? 0);
    totals = {
      total: tests,
      passed: pass,
      failed: fail,
      skipped,
      todo: Number(fr.todo ?? 0),
      cancelled: Number(fr.cancelled ?? 0),
      unrun: Math.max(tests - pass - fail - skipped - Number(fr.todo ?? 0) - Number(fr.cancelled ?? 0), 0),
      durationMs: evidence.fullResults.durationMs ?? null,
      nodeVersion: evidence.fullResults.nodeVersion ?? null,
    };
  }
  const analysisRed = !!(evidence.analysisRed && evidence.analysisRed.phase === 'valid-red');
  const developVerified = !!(evidence.developResults && evidence.developResults.phase === 'verified'
    && devResults.length > 0 && devResults.every((r) => r && r.status === 'pass'));
  return { empty: false, rows, totals, analysisRed, developVerified, problems: evidence.problems || [] };
}

// 读取覆盖率证据。runId 提供且与证据不符 → stale（保留可读摘要）；损坏 → broken；无文件 → empty。
export function i_loadItemCoverageEvidence(dataDir, itemId, runId) {
  const dir = i_itemEvidenceDir(dataDir, itemId);
  if (!dir) return { status: 'invalid', problems: ['条目编号非法'], summary: null, htmlAvailable: false };
  const r = f_readJson(path.join(dir, 'coverage', 'summary.json'));
  if (r.missing) return { status: 'empty', problems: [], summary: null, htmlAvailable: false };
  if (r.broken) return { status: 'broken', problems: ['coverage/summary.json 损坏'], summary: null, htmlAvailable: false };
  const summary = r.value;
  const htmlAvailable = fs.existsSync(path.join(dir, 'coverage', 'html', 'index.html'));
  if (runId != null && summary.runId != null && String(summary.runId) !== String(runId)) {
    return { status: 'stale', problems: [`证据 runId（${summary.runId}）与请求（${runId}）不一致`], summary, htmlAvailable };
  }
  return { status: 'ok', problems: [], summary, htmlAvailable };
}

// 覆盖率展示模型：changed/all 计数独立；门禁 off / unmeasured / passed / failed（按 complete 实际计数）。
export function i_coveragePresentation(coverageEvidence, settings) {
  const enabled = !!(settings && settings.quality && settings.quality.enforceChangedBranch100 === true);
  const summary = coverageEvidence && coverageEvidence.summary;
  const base = {
    gate: { enabled, state: enabled ? 'unmeasured' : 'off' },
    changed: null,
    all: null,
    uncovered: [],
    htmlAvailable: !!(coverageEvidence && coverageEvidence.htmlAvailable),
    tool: null,
    generatedAt: null,
    problems: (coverageEvidence && coverageEvidence.problems) || [],
    evidenceStatus: coverageEvidence ? coverageEvidence.status : 'invalid',
  };
  if (!summary) return base;
  const changed = summary.changed && typeof summary.changed === 'object' ? summary.changed : null;
  const all = summary.all && typeof summary.all === 'object' ? summary.all : null;
  let state = base.gate.state;
  if (enabled && changed) state = changed.complete === true ? 'passed' : 'failed';
  return {
    ...base,
    gate: { enabled, state },
    changed: changed ? { covered: changed.covered ?? 0, total: changed.total ?? 0 } : null,
    all: all ? { covered: all.covered ?? 0, total: all.total ?? 0 } : null,
    uncovered: Array.isArray(changed && changed.uncovered) ? changed.uncovered : [],
    tool: summary.tool ?? null,
    generatedAt: summary.generatedAt ?? null,
  };
}
