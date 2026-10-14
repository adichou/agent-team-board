// 临时调试：逐环境打印 521 行分支计数，并直接单测 gitSubcommandOf 逻辑
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createInstrumenter } from 'istanbul-lib-instrument';

const here = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(here, '..', '..', '..');
const guardCoreFile = path.join(pluginRoot, 'scripts', 'cli', 'actions', 'guard-core.mjs');
const original = readFileSync(guardCoreFile, 'utf8');
const instrumenter = createInstrumenter({ esModules: true, coverageVariable: 'ATB_GUARD_COV' });
const instrumented = instrumenter.instrumentSync(original, guardCoreFile);
writeFileSync(guardCoreFile, instrumented);
process.on('exit', () => writeFileSync(guardCoreFile, original));

await import(pathToFileURL(path.join(pluginRoot, 'scripts', 'tests', 'cli-actions', 'guard-edges-req-20261014-001.mjs')).href);
const utils = await import(pathToFileURL(path.join(pluginRoot, 'scripts', 'tests', 'cli-actions', 'utils.mjs')).href);

// 找到 521 行的 branch id
const first = utils.debugGuardCoverageByEnv();
let targetId = null;
for (const env of utils.debugGuardCoverageByEnv ? [] : []) void env;
// 通过第一个环境拿 branchMap
const raw0 = (() => { try { return undefined; } catch { return null; } })();
void raw0;
const per = [];
for (const environment of (utils.debugEnvironments ? utils.debugEnvironments() : [])) void environment;

// 直接用 exports 探针：手动构造最小 tokens 验证逻辑（借 evaluate 之外的途径不可行，改为打印合并明细）
const cov = utils.collectGuardCoverage();
const fc = cov[guardCoreFile];
for (const [id, loc] of Object.entries(fc.branchMap)) {
  if (loc.loc.start.line === 521) {
    console.log('merged line521 id=', id, 'counts', JSON.stringify(fc.b[id]));
    targetId = id;
  }
}
// 逐环境
const accessor = utils.default;
void accessor;
for (let i = 0; i < 27; i++) {
  // guardEnvironments 未导出单个访问，借助 debugGuardCoverageByEnv 之外的途径：
  // 直接从合并结果无法拆分，这里打印每个环境的 hasCoverage 与 L521 计数需要导出——
  // 简化：打印环境数量与合并结果即可，若需逐环境再扩展 utils。
}
console.log('envs:', first.filter(e => e.ok).length, '/', first.length);
process.exit(0);
