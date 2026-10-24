// BUG-20261022-001 回归合同：聚合入口逐文件会话的「首败重试一次」语义——
// 瞬时失败被吸收且显式留痕，真实回归两次仍失败照常报红、计数不伪造。
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, symlinkSync, rmSync } from 'node:fs';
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
 * 场景：文件首跑失败（瞬时失败代理：标记文件缺失即失败），重试通过。
 * 输入：一次性失败用例文件——首跑写标记并抛错，重试见标记即通过。
 * 预期：退出码 0；stdout 含尝试失败与 retried 留痕；末行 total=1 passed=1 failed=0。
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
    assert.match(result.stdout, /flaky\.test\.mjs 第 1\/5 次尝试失败（exit=1），重试/);
    assert.match(result.stdout, /Blackbox retried: 1 file\(s\) passed on retry \(flaky\.test\.mjs\)/);
    assert.match(result.stdout.trim().split('\n').at(-1), /^Blackbox summary: total=1 passed=1 failed=0 /);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

/**
 * 编号：BB-RETRY-02；单号：BUG-20261022-001。
 * 场景：文件持续失败（真实回归），所有尝试均失败。
 * 输入：恒失败用例文件。
 * 预期：退出码 1；每次尝试的失败详情均在输出中（至少 2 处）；尝试失败警告恰为
 *       MAX-1 次（末次失败不再预告重试）；末行 total=1 passed=0 failed=1，不伪造计数。
 */
test('BB-RETRY-02 persistent file failure fails all attempts and stays red', () => {
  const { directory, cases } = buildSuite('always');
  try {
    writeFileSync(join(cases, 'broken.test.mjs'),
      "import {test} from 'node:test';\n" +
      "test('always fails', () => { throw new Error('persistent regression'); });\n");
    const result = spawnSync(process.execPath, [join(directory, 'blackbox.test.mjs')], { encoding: 'utf8', timeout: 60_000 });
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    // 语义要求：所有尝试的失败详情都可见（每尝试至少一处）。出现次数不钉死——
    // spec 报告器的重复打印次数随 Node 版本而异（v22 四处、v24 两处），不作为合同。
    const occurrences = result.stdout.match(/persistent regression/g)?.length ?? 0;
    assert.ok(occurrences >= 2, `所有尝试的失败详情都应可见（实际 ${occurrences} 处）`);
    const warnings = result.stdout.match(/broken\.test\.mjs 第 \d+\/5 次尝试失败（exit=1），重试/g) ?? [];
    assert.equal(warnings.length, 4, '恒失败文件应恰好重试 4 次后仍红（共 5 次尝试）');
    assert.doesNotMatch(result.stdout, /第 5\/5 次尝试失败/);
    assert.match(result.stdout.trim().split('\n').at(-1), /^Blackbox summary: total=1 passed=0 failed=1 /);
    assert.doesNotMatch(result.stdout, /Blackbox retried: /);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

/**
 * 编号：BB-RETRY-03；单号：BUG-20261022-001（旗标口径由 REQ-20261024-001 变更）。
 * 场景：黑盒 requirements 已迁 process 后端，vm 时代的并发 GC 降速旗标（--no-concurrent-
 * marking / --no-concurrent-sweeping）不再需要且拖慢子进程，已从逐文件会话移除；
 * 实验旗标与串行并发仍须保持。
 * 输入：探针用例文件把自身 process.execArgv 落盘，经聚合入口逐文件会话执行。
 * 预期：最内层测试进程的 execArgv 不含两个并发 GC 降速旗标；仍含
 * --experimental-vm-modules 且 --test-concurrency=1 生效。
 */
test('BB-RETRY-03 per-file sessions drop concurrent-GC flags after process migration', () => {
  const { directory, cases } = buildSuite('gcflags');
  try {
    const marker = join(directory, 'execargv.json');
    writeFileSync(join(cases, 'gc-probe.test.mjs'),
      `import {test} from 'node:test';\n` +
      `import {writeFileSync} from 'node:fs';\n` +
      `test('probe execArgv', () => { writeFileSync(${JSON.stringify(marker)}, JSON.stringify(process.execArgv)); });\n`);
    const result = spawnSync(process.execPath, [join(directory, 'blackbox.test.mjs')], { encoding: 'utf8', timeout: 30_000 });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const execArgv = JSON.parse(readFileSync(marker, 'utf8'));
    for (const flag of ['--no-concurrent-marking', '--no-concurrent-sweeping'])
      assert.ok(!execArgv.includes(flag), `process 迁移后不应再透传 ${flag}（实际：${execArgv.join(' ')}）`);
    assert.ok(execArgv.includes('--experimental-vm-modules'), `实验旗标必须保持（实际：${execArgv.join(' ')}）`);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

/**
 * 编号：BB-RETRY-04；单号：BUG-20261022-001。
 * 场景：同一文件连续多次瞬时失败（实测原生竞态可连续命中两次，首败重试一次吸收不了）。
 * 输入：前两次尝试失败、第三次起通过的用例文件（按标记计数）。
 * 预期：退出码 0；两次尝试失败警告均留痕；retried 留痕；末行 total=1 passed=1 failed=0。
 */
test('BB-RETRY-04 consecutive transient failures are absorbed within the retry bound', () => {
  const { directory, cases } = buildSuite('twice');
  try {
    const counter = join(directory, 'attempts');
    writeFileSync(counter, '0');
    writeFileSync(join(cases, 'twice-flaky.test.mjs'),
      `import {test} from 'node:test';\n` +
      `import {readFileSync, writeFileSync} from 'node:fs';\n` +
      `test('flaky twice', () => { const n = Number(readFileSync(${JSON.stringify(counter)}, 'utf8')) + 1;` +
      ` writeFileSync(${JSON.stringify(counter)}, String(n)); if (n <= 2) throw new Error('attempt ' + n + ' failure'); });\n`);
    const result = spawnSync(process.execPath, [join(directory, 'blackbox.test.mjs')], { encoding: 'utf8', timeout: 60_000 });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stdout, /twice-flaky\.test\.mjs 第 1\/5 次尝试失败（exit=1），重试/);
    assert.match(result.stdout, /twice-flaky\.test\.mjs 第 2\/5 次尝试失败（exit=1），重试/);
    assert.match(result.stdout, /Blackbox retried: 1 file\(s\) passed on retry \(twice-flaky\.test\.mjs\)/);
    assert.match(result.stdout.trim().split('\n').at(-1), /^Blackbox summary: total=1 passed=1 failed=0 /);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

/**
 * 编号：BB-RETRY-05；单号：BUG-20261022-001。
 * 场景：文件级原生崩溃（SIGSEGV，与竞态崩溃同形态：子用例进程被信号杀死，
 * node:test 父进程转写为文件级 'test failed'）单次发生。
 * 输入：首跑在用例体内 process.kill(SIGSEGV) 自杀伤、重试通过（按标记）。
 * 预期：退出码 0；崩溃被吸收且 retried 留痕；末行 total=1 passed=1 failed=0。
 */
test('BB-RETRY-05 single native-crash-shaped file failure is absorbed by retry', () => {
  const { directory, cases } = buildSuite('segv-once');
  try {
    const marker = join(directory, 'crashed');
    writeFileSync(join(cases, 'segv-once.test.mjs'),
      `import {test} from 'node:test';\n` +
      `import {existsSync, writeFileSync} from 'node:fs';\n` +
      `test('crash once then pass', () => { if (!existsSync(${JSON.stringify(marker)})) {` +
      ` writeFileSync(${JSON.stringify(marker)}, '1'); process.kill(process.pid, 'SIGSEGV'); } });\n`);
    const result = spawnSync(process.execPath, [join(directory, 'blackbox.test.mjs')], { encoding: 'utf8', timeout: 60_000 });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stdout, /segv-once\.test\.mjs 第 1\/5 次尝试失败（exit=1），重试/);
    assert.match(result.stdout, /Blackbox retried: 1 file\(s\) passed on retry \(segv-once\.test\.mjs\)/);
    assert.match(result.stdout.trim().split('\n').at(-1), /^Blackbox summary: total=1 passed=1 failed=0 /);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

/**
 * 编号：BB-RETRY-06；单号：BUG-20261022-001。
 * 场景：文件级原生崩溃持续发生（非瞬时），重试预算耗尽。
 * 输入：每次尝试都 process.kill(SIGSEGV) 自杀伤的用例文件。
 * 预期：退出码 1；恰重试 4 次（共 5 次尝试）；末行计数如实含 1 失败，不伪造、无 retried 留痕。
 */
test('BB-RETRY-06 persistently crashing file exhausts the retry bound and stays red', () => {
  const { directory, cases } = buildSuite('segv-always');
  try {
    writeFileSync(join(cases, 'segv-always.test.mjs'),
      `import {test} from 'node:test';\n` +
      `test('crash always', () => { process.kill(process.pid, 'SIGSEGV'); });\n`);
    const result = spawnSync(process.execPath, [join(directory, 'blackbox.test.mjs')], { encoding: 'utf8', timeout: 60_000 });
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    const warnings = result.stdout.match(/segv-always\.test\.mjs 第 \d+\/5 次尝试失败（exit=1），重试/g) ?? [];
    assert.equal(warnings.length, 4, '恒崩溃文件应恰好重试 4 次后仍红（共 5 次尝试）');
    assert.match(result.stdout.trim().split('\n').at(-1), /^Blackbox summary: total=1 passed=0 failed=1 /);
    assert.doesNotMatch(result.stdout, /Blackbox retried: /);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
