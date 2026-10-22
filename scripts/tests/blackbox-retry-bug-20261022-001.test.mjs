// BUG-20261022-001 回归合同：聚合入口逐文件会话的「首败重试一次」语义——
// 瞬时失败被吸收且显式留痕，真实回归两次仍失败照常报红、计数不伪造。
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

function buildSuite(tag) {
  const directory = mkdtempSync(join(tmpdir(), `atb-blackbox-retry-${tag}-`));
  const cases = join(directory, 'blackbox');
  mkdirSync(cases, { recursive: true });
  copyFileSync(new URL('./blackbox.test.mjs', import.meta.url), join(directory, 'blackbox.test.mjs'));
  symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(directory, 'node_modules'), 'dir');
  return { directory, cases };
}

/**
 * 编号：BB-RETRY-01；单号：BUG-20261022-001。
 * 场景：文件首跑失败（瞬时崩溃代理：标记文件缺失即失败），重试通过。
 * 输入：一次性失败用例文件——首跑写标记并抛错，重试见标记即通过。
 * 预期：退出码 0；stdout 含首跑失败与 retried 留痕；末行 total=1 passed=1 failed=0。
 */
test('BB-RETRY-01 transient file failure is absorbed by one retry with observable trace', () => {
  const { directory, cases } = buildSuite('once');
  try {
    const marker = join(directory, 'attempted');
    writeFileSync(join(cases, 'flaky.test.mjs'),
      `import {test} from 'node:test';\n` +
      `import {existsSync, writeFileSync} from 'node:fs';\n` +
      `test('flaky once', () => { if (!existsSync(${JSON.stringify(marker)})) {` +
      ` writeFileSync(${JSON.stringify(marker)}, '1'); throw new Error('first attempt failure'); } });\n`);
    const result = spawnSync(process.execPath, [join(directory, 'blackbox.test.mjs')], { encoding: 'utf8', timeout: 30_000 });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stdout, /首跑失败（exit=1），重试一次/);
    assert.match(result.stdout, /Blackbox retried: 1 file\(s\) passed on retry \(flaky\.test\.mjs\)/);
    assert.match(result.stdout.trim().split('\n').at(-1), /^Blackbox summary: total=1 passed=1 failed=0 /);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

/**
 * 编号：BB-RETRY-02；单号：BUG-20261022-001。
 * 场景：文件持续失败（真实回归），两次尝试均失败。
 * 输入：恒失败用例文件。
 * 预期：退出码 1；两次失败详情均在输出中；末行 total=1 passed=0 failed=1，不伪造计数。
 */
test('BB-RETRY-02 persistent file failure fails both attempts and stays red', () => {
  const { directory, cases } = buildSuite('always');
  try {
    writeFileSync(join(cases, 'broken.test.mjs'),
      "import {test} from 'node:test';\n" +
      "test('always fails', () => { throw new Error('persistent regression'); });\n");
    const result = spawnSync(process.execPath, [join(directory, 'blackbox.test.mjs')], { encoding: 'utf8', timeout: 30_000 });
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /首跑失败（exit=1），重试一次/);
    // 语义要求：两次尝试的失败详情都可见（每尝试至少一处）。出现次数不钉死——
    // spec 报告器的重复打印次数随 Node 版本而异（v22 四处、v24 两处），不作为合同。
    const occurrences = result.stdout.match(/persistent regression/g)?.length ?? 0;
    assert.ok(occurrences >= 2, `两次尝试的失败详情都应可见（实际 ${occurrences} 处）`);
    assert.match(result.stdout.trim().split('\n').at(-1), /^Blackbox summary: total=1 passed=0 failed=1 /);
    assert.doesNotMatch(result.stdout, /Blackbox retried: /);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
