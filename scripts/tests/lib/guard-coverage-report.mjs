// 守卫内核分支覆盖率报告（REQ-20261014-001）：插桩 cli/actions/guard-core.mjs（istanbul
// 实测，coverageVariable 桥），依次运行 cli-actions 全部决策用例（协议烟测文件除外——其覆盖
// 面为薄壳进程映射，内核计数经主 VM 的 collectGuardCoverage 合并），汇总分支总数 / 已覆盖数
// / 未覆盖分支与函数执行情况，报告 JSON 落条目目录。原文件在退出时确定性恢复。
// 用法：node --experimental-vm-modules scripts/tests/lib/guard-coverage-report.mjs
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createInstrumenter } from 'istanbul-lib-instrument';

const here = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(here, '..', '..', '..');
const guardCoreFile = path.join(pluginRoot, 'scripts', 'cli', 'actions', 'guard-core.mjs');
const utilsFile = path.join(pluginRoot, 'scripts', 'tests', 'cli-actions', 'utils.mjs');
const caseFiles = [
  'guard-core-req-20260901-003.mjs',
  'guard-commit-gate-req-20260917-002.mjs',
  'guard-branch-req-20261008-001.mjs',
  'guard-release-docs-req-20260918-002.mjs',
  'guard-edges-req-20261014-001.mjs',
].map((name) => path.join(pluginRoot, 'scripts', 'tests', 'cli-actions', name));
const reportFile = path.join(pluginRoot, 'agent-team-board', 'data', 'requirements', 'REQ-20261014-001', 'coverage-guard-core.json');

const original = readFileSync(guardCoreFile, 'utf8');
let restored = false;
const restore = () => {
  if (restored) return;
  restored = true;
  writeFileSync(guardCoreFile, original);
};
process.on('exit', restore);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { restore(); process.exit(130); });

const instrumenter = createInstrumenter({ esModules: true, coverageVariable: 'ATB_GUARD_COV' });
const instrumented = instrumenter.instrumentSync(original, guardCoreFile);
writeFileSync(guardCoreFile, instrumented);

let summary;
try {
  for (const caseFile of caseFiles) {
    await import(pathToFileURL(caseFile).href);
  }
  const { collectGuardCoverage } = await import(pathToFileURL(utilsFile).href);
  const cov = collectGuardCoverage();
  if (!cov || !cov[guardCoreFile]) throw new Error('插桩覆盖计数未收集到（ATB_GUARD_COV 桥失效）');
  const fc = cov[guardCoreFile];
  const bTotal = Object.values(fc.b).reduce((n, counts) => n + counts.length, 0);
  const bCovered = Object.values(fc.b).reduce((n, counts) => n + counts.filter((c) => c > 0).length, 0);
  const fnTotal = Object.keys(fc.f).length;
  const fnCovered = Object.values(fc.f).filter((c) => c > 0).length;
  const uncoveredBranches = Object.entries(fc.b)
    .flatMap(([id, counts]) => counts.map((count, i) => ({ count, line: fc.branchMap[id].loc.start.line, type: fc.branchMap[id].type, index: i })))
    .filter((b) => b.count === 0)
    .map(({ line, type, index }) => ({ line, type, index }));
  const uncoveredFunctions = Object.entries(fc.f)
    .filter(([, count]) => count === 0)
    .map(([id]) => ({ line: fc.fnMap[id].decl.start.line, name: fc.fnMap[id].name }));
  summary = {
    generatedAt: new Date().toISOString(),
    scope: 'scripts/cli/actions/guard-core.mjs 全部函数（新增文件核验全部函数）',
    tool: 'istanbul-lib-instrument（分支覆盖率实测，coverageVariable=ATB_GUARD_COV）',
    cases: caseFiles.map((f) => path.basename(f)),
    branches: { total: bTotal, covered: bCovered, uncovered: bTotal - bCovered, percentage: Number((bCovered * 100 / bTotal).toFixed(2)) },
    functions: { total: fnTotal, covered: fnCovered, uncoveredList: uncoveredFunctions },
    uncoveredBranches,
    pass: bCovered === bTotal && fnCovered === fnTotal,
  };
} finally {
  restore();
}

rmSync(reportFile, { force: true });
writeFileSync(reportFile, JSON.stringify(summary, null, 2));
console.log(`guard-core 分支覆盖率：${summary.branches.covered}/${summary.branches.total}（${summary.branches.percentage}%）；函数 ${summary.functions.covered}/${summary.functions.total}`);
if (summary.uncoveredBranches.length) console.log(`未覆盖分支：${JSON.stringify(summary.uncoveredBranches)}`);
if (summary.uncoveredFunctions.length) console.log(`未执行函数：${JSON.stringify(summary.uncoveredFunctions)}`);
console.log(`报告：${path.relative(pluginRoot, reportFile)}`);
process.exit(summary.pass ? 0 : 1);
