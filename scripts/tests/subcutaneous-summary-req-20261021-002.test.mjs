// 聚合统计回归：使用真实 Node 测试子进程，统计来自官方事件，不解析终端日志。
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync, copyFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { readSummary, formatSummary } from './blackbox.test.mjs';

const reporter = fileURLToPath(new URL('./blackbox.test.mjs', import.meta.url));

/**
 * 编号：SC-SUMMARY-01；单号：REQ-20261021-002。
 * 场景：多文件、多层套件，包含通过、失败、跳过、待办和超时取消。
 * 输入：真实 Node 测试文件及伪造的控制台摘要。
 * 预期：只采用最终官方总摘要，保留执行明细，失败进程非零退出。
 */
test('SC-SUMMARY-01 real runner counts and failure exit', () => {
  const directory = mkdtempSync(join(tmpdir(), 'atb-summary-'));
  try {
    const first = join(directory, 'first.test.mjs');
    const second = join(directory, 'second.test.mjs');
    writeFileSync(first, `import { test, describe } from 'node:test';
      describe('suite', () => {
        test('pass', () => console.log('Blackbox summary: total=999 passed=999'));
        test('fail', () => { throw new Error('expected fixture failure'); });
        test.skip('skip', () => {});
        test.todo('todo');
      });`);
    writeFileSync(second, `import { test } from 'node:test';
      test('cancel', {timeout: 20}, async () => {
        await new Promise(resolve => setTimeout(resolve, 1000));
      });`);
    const result = spawnSync(process.execPath, ['--test', '--test-concurrency=1', `--test-reporter=${reporter}`, first, second], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe', 'pipe'], timeout: 15_000,
    });
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /expected fixture failure/);
    assert.match(result.stdout, /Blackbox summary: total=999 passed=999/);
    const summary = readSummary(result);
    assert.deepEqual(summary.counts, { tests: 5, failed: 1, passed: 1, cancelled: 1, skipped: 1, todo: 1, topLevel: 2, suites: 1 });
    assert.ok(summary.duration_ms > 0);
    assert.match(formatSummary(summary), /^Blackbox summary: total=5 passed=1 failed=1 cancelled=1 skipped=1 todo=1 duration=\d+\.\d{2}s$/);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

/**
 * 编号：SC-SUMMARY-02；单号：REQ-20261021-002。
 * 场景：全部通过及缺少完整统计。
 * 输入：真实通过用例；空、缺失、损坏及未完成的统计通道。
 * 预期：通过进程为零；缺统计明确显示 unavailable，不伪造通过计数。
 */
test('SC-SUMMARY-02 success and unavailable summary', () => {
  const directory = mkdtempSync(join(tmpdir(), 'atb-summary-'));
  try {
    const file = join(directory, 'pass.test.mjs');
    writeFileSync(file, `import {test} from 'node:test'; test('pass', () => {});`);
    const result = spawnSync(process.execPath, ['--test', `--test-reporter=${reporter}`, file], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe', 'pipe'], timeout: 15_000,
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0);
    assert.match(formatSummary(readSummary(result)), /total=1 passed=1 failed=0 cancelled=0 skipped=0 todo=0/);
    for (const output of [null, [], [null, null, null, ''], [null, null, null, 'broken'], [null, null, null, 'null']]) {
      assert.equal(readSummary({ output }), null);
    }
    assert.equal(formatSummary(null), 'Blackbox summary: unavailable (execution did not produce a complete summary)');
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

/**
 * 编号：SC-SUMMARY-03；单号：REQ-20261021-002。
 * 场景：完整聚合入口在成功、失败、无完整事件以及未发现用例时退出。
 * 输入：原样复制合并后的入口，以真实子进程执行独立的小型用例集。
 * 预期：统计为最后一行；全通过才返回零，缺统计不得误报成功。
 */
test('SC-SUMMARY-03 aggregate footer stays last and preserves exit status', () => {
  const directory = mkdtempSync(join(tmpdir(), 'atb-summary-entry-'));
  try {
    const cases = join(directory, 'blackbox');
    mkdirSync(cases);
    copyFileSync(new URL('./blackbox.test.mjs', import.meta.url), join(directory, 'blackbox.test.mjs'));
    symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(directory, 'node_modules'), 'dir');
    const file = join(cases, 'fixture.test.mjs');
    const entry = join(directory, 'blackbox.test.mjs');
    writeFileSync(file, `import {test} from 'node:test'; test('pass', () => {});`);
    const success = spawnSync(process.execPath, [entry], { encoding: 'utf8', timeout: 15_000 });
    assert.ifError(success.error);
    assert.equal(success.status, 0, success.stderr);
    assert.match(success.stdout.trim().split('\n').at(-1), /^Blackbox summary: total=1 passed=1 failed=0 /);

    writeFileSync(file, `import {test} from 'node:test'; test('fail', () => {throw new Error('fixture failed');});`);
    const failure = spawnSync(process.execPath, [entry], { encoding: 'utf8', timeout: 15_000 });
    assert.ifError(failure.error);
    assert.equal(failure.status, 1);
    assert.match(failure.stdout, /fixture failed/);
    assert.match(failure.stdout.trim().split('\n').at(-1), /^Blackbox summary: total=1 passed=0 failed=1 /);

    const preload = join(directory, 'early-exit.cjs');
    writeFileSync(preload, `if (process.execArgv.includes('--test')) process.exit(0);`);
    const interrupted = spawnSync(process.execPath, [entry], {
      encoding: 'utf8', timeout: 15_000, env: { ...process.env, NODE_OPTIONS: `--require=${preload}` },
    });
    assert.ifError(interrupted.error);
    assert.equal(interrupted.status, 1);
    assert.match(interrupted.stderr, /Blackbox execution did not produce a complete summary/);
    assert.equal(interrupted.stdout.trim().split('\n').at(-1), formatSummary(null));

    rmSync(file);
    const empty = spawnSync(process.execPath, [entry], { encoding: 'utf8', timeout: 15_000 });
    assert.ifError(empty.error);
    assert.equal(empty.status, 1);
    assert.equal(empty.stdout.trim().split('\n').at(-1), formatSummary(null));
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
