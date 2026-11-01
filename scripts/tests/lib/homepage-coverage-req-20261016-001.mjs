// 官网首稿覆盖率：正常插桩完整 Controller、设置模块，结束时恢复源码；View 显示函数在用例内插桩。
// 运行：node --experimental-vm-modules scripts/tests/lib/homepage-coverage-req-20261016-001.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createInstrumenter } from 'istanbul-lib-instrument';
import coverageLibrary from 'istanbul-lib-coverage';

const file = relative => fileURLToPath(new URL(relative, import.meta.url));
const controllerFile = file('../../web/actions/homepageRepo.mjs');
const settingsFile = file('../../web/actions/settings.mjs');
const fixtureFile = file('./action-fixture.mjs');
const sources = new Map([controllerFile, settingsFile, fixtureFile].map(name => [name, readFileSync(name, 'utf8')]));
const restore = () => { for (const [name, source] of sources) writeFileSync(name, source); };
process.once('exit', restore);
process.once('SIGINT', () => { restore(); process.exit(130); });

const instrumenter = createInstrumenter({ esModules: true, coverageVariable: 'ATB_HOMEPAGE_COV' });
const merged = coverageLibrary.createCoverageMap({});
globalThis.ATB_HOMEPAGE_REPORTS = [];
let summary;
try {
  for (const name of [controllerFile, settingsFile]) writeFileSync(name, instrumenter.instrumentSync(sources.get(name), name));
  const hook = "dispose: async () => { globalThis.ATB_HOMEPAGE_REPORTS.push(environment.global('ATB_HOMEPAGE_COV') || {}); await environment.dispose(); },";
  const originalFixture = sources.get(fixtureFile);
  if (!originalFixture.includes('dispose: environment.dispose,')) throw new Error('覆盖率收集入口已变化，请更新装配');
  writeFileSync(fixtureFile, originalFixture.replace('dispose: environment.dispose,', hook));
  const own = await import(pathToFileURL(file('../homepage-controller-req-20261016-001.test.mjs')).href);
  merged.merge(own.measuredCoverage);
  for (const name of ['settings-completion', 'settings-factory-completion', 'settings-residual-completion', 'settings-quality-devtesting', 'settings-flow', 'settings-api']) {
    await import(pathToFileURL(file(`../web-actions/contract-${name}.mjs`)).href);
  }
  for (const coverage of globalThis.ATB_HOMEPAGE_REPORTS) merged.merge(coverage);
  const scopes = merged.files().map(name => {
    const data = merged.fileCoverageFor(name).toJSON();
    const scope = name === settingsFile
      ? Object.values(data.fnMap).find(fn => fn.name === 'createSettingsInteractionActions').loc
      : null;
    const included = location => !scope || location.start.line >= scope.start.line && location.end.line <= scope.end.line;
    const branches = Object.entries(data.b).flatMap(([id, counts]) => included(data.branchMap[id].loc)
      ? counts.map((count, index) => ({ count, line: data.branchMap[id].loc.start.line, type: data.branchMap[id].type, index })) : []);
    const functions = Object.entries(data.f).filter(([id]) => included(data.fnMap[id].loc));
    return {
      file: name,
      scope: scope ? 'createSettingsInteractionActions 完整函数（含嵌套函数）' : name === controllerFile ? '新增文件全部函数' : '修改的四个完整 View 函数（含事件处理）',
      branches: { total: branches.length, covered: branches.filter(branch => branch.count > 0).length },
      functions: { total: functions.length, covered: functions.filter(([, count]) => count > 0).length },
      uncoveredBranches: branches.filter(branch => branch.count === 0),
      uncoveredFunctions: functions.filter(([, count]) => count === 0).map(([id]) => ({ name: data.fnMap[id].name, line: data.fnMap[id].loc.start.line })),
    };
  });
  summary = { generatedAt: new Date().toISOString(), tool: 'istanbul-lib-instrument', scopes,
    pass: scopes.every(scope => scope.branches.total === scope.branches.covered && scope.functions.total === scope.functions.covered) };
} finally {
  restore();
  delete globalThis.ATB_HOMEPAGE_REPORTS;
}
const reportFile = file('../../../agent-team-board/data/requirements/REQ-20261016-001/coverage.json');
writeFileSync(reportFile, JSON.stringify(summary, null, 2) + '\n');
for (const scope of summary.scopes) console.log(`${scope.file}: 分支 ${scope.branches.covered}/${scope.branches.total}，函数 ${scope.functions.covered}/${scope.functions.total}`);
console.log(`报告：${reportFile}`);
if (!summary.pass) process.exitCode = 1;
