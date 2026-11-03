// 合并入口回归：作为模块导入时只提供报告器，不启动聚合测试或输出摘要。
import assert from 'node:assert/strict';
import { mkdtempSync, copyFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

/**
 * 编号：BB-REPORTER-01；单号：REQ-20261021-009。
 * 场景：Node 将同一文件作为报告器模块导入，不存在黑盒目录与独立报告器。
 * 输入：真实聚合文件的独立副本，通过内联 ES 模块导入。
 * 预期：只提供默认报告器与摘要方法，不启动测试或输出网络审计及统计末行。
 */
test('BB-REPORTER-01 unified entry can be imported without running the suite', () => {
  const directory = mkdtempSync(join(tmpdir(), 'atb-blackbox-reporter-'));
  try {
    const entry = join(directory, 'blackbox.test.mjs');
    copyFileSync(new URL('../blackbox.test.mjs', import.meta.url), entry);
    const result = spawnSync(process.execPath, ['--input-type=module', '--eval',
      `const module = await import(${JSON.stringify(pathToFileURL(entry).href)}); process.stdout.write(JSON.stringify(Object.keys(module).sort()));`,
    ], { encoding: 'utf8', timeout: 15_000 });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    // BUG-20261021-003：入口新增导出预算函数与常量，导出清单同步。
    assert.deepEqual(JSON.parse(result.stdout), ['BLACKBOX_TIMEOUT_LIMITS', 'default', 'formatSummary', 'readSummary', 'timeoutBudgetMs']);
    assert.equal(existsSync(new URL('../blackbox/reporter.mjs', import.meta.url)), false);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
