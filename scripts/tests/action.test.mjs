#!/usr/bin/env node
// 子目录用例集（web-actions）的统一聚合入口：自动发现子目录用例文件
// （utils.mjs 除外），逐个经 --experimental-vm-modules 子进程执行并锁定时区；
// run-all 只扫描 tests 根，本入口使 npm test 覆盖全部子用例，新增用例文件放进
// 子目录即可，无须再添加包装器。web-actions 为 View–Action 架构的 action 口径用例
// （从 action 层穿透到 API，DOM 不进测试范围）；后续可按同构在 dirs 增加 cli 等子目录。
// 结束时汇总所有文件的用例统计：子用例经 utils runCases 的 CASES_SUMMARY 行回报，
// 本入口解析累加；未回报（崩溃 / spawn 失败）或统计行损坏按文件失败计。
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dirs = ['web-actions'];
const migrationLedger = JSON.parse(readFileSync(new URL('./lib/action-migration-ledger.json', import.meta.url), 'utf8'));
const caseFiles = dirs.flatMap((dir) => {
  const dirUrl = new URL(`./${dir}/`, import.meta.url);
  return readdirSync(fileURLToPath(dirUrl))
    .filter((name) => name.endsWith('.mjs') && name !== 'utils.mjs')
    .sort()
    .map((name) => ({ dir, name }));
});

if (!caseFiles.length) {
  console.error('用例集：未发现任何子用例文件');
  process.exit(1);
}

function casesSummaryOf(stdout) {
  const line = String(stdout || '').split('\n').find((l) => l.startsWith('CASES_SUMMARY '));
  if (!line) return null;
  try {
    const { total, failed } = JSON.parse(line.slice('CASES_SUMMARY '.length));
    if (!Number.isInteger(total) || !Number.isInteger(failed)) return null;
    return { total, failed };
  } catch {
    return null;
  }
}

const stats = { files: caseFiles.length, failedFiles: 0, cases: 0, failedCases: 0 };
for (const { dir, name } of caseFiles) {
  const testFile = fileURLToPath(new URL(`${dir}/${name}`, import.meta.url));
  const result = spawnSync(process.execPath, ['--experimental-vm-modules', testFile], {
    stdio: ['inherit', 'pipe', 'pipe'], env: { ...process.env, TZ: 'Asia/Shanghai' },
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) console.error(result.error);

  const summary = casesSummaryOf(result.stdout);
  // 动态注册的场景也按执行结果核对来源，不能仅靠文件存在或静态注释冒充迁移。
  if (name.endsWith('-migration.mjs')) {
    const line = String(result.stdout || '').split('\n').find((value) => value.startsWith('MIGRATION_CASES '));
    const expected = migrationLedger.cases.filter((c) => c.destination === name).map(({ name, sources }) => ({ name, sources }));
    let actual;
    try { actual = JSON.parse(line?.slice('MIGRATION_CASES '.length)); } catch {}
    if (JSON.stringify(actual) !== JSON.stringify(expected) || summary?.total !== expected.length) {
      console.error(`迁移登记与实际执行场景不一致：${name}`);
      stats.failedFiles += 1;
    }
  }
  if (summary) {
    stats.cases += summary.total;
    stats.failedCases += summary.failed;
  }
  if (result.error || result.status !== 0 || !summary) stats.failedFiles += 1;
}

if (stats.failedFiles || stats.failedCases) {
  console.error(
    `用例集统计（${dirs.join('+')}）：共 ${stats.files} 个文件，失败 ${stats.failedFiles}`
    + `；共 ${stats.cases} 个用例，失败 ${stats.failedCases}`,
  );
  process.exit(1);
}
console.log(`用例集统计（${dirs.join('+')}）：共 ${stats.files} 个文件 ${stats.cases} 个用例，全部通过`);
