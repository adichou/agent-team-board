// 【已退役】原 scripts/tests/bug-20261023-002.test.mjs —— 测试基建自测（子进程崩溃误报网络隔离），无浏览器承载点，后续处理
#!/usr/bin/env node
// BUG-20261023-002 —— npm test 全量偶发失败：web/cli-actions 子进程随机 SIGSEGV，
// action.test.mjs 把崩溃误报为「网络隔离失败：未执行网络审计」——修复回归。
// 用法：node scripts/tests/bug-20261023-002.test.mjs
// 覆盖（条目 test-cases.md）：
//   · U1-U7 childCrashSignal 崩溃分类（signal 主形态 / 128+N 退出码 / spawn 失败与正常退出排除）；
//   · R1-R6 runChildWithCrashRetry 真实 spawnSync 子进程：干净直通、确定性崩溃有界重试、
//     偶发崩溃单次重试吸收、重试提示、maxRetries=0、onAttempt 逐次留证；
//   · W1 action.test.mjs 接线静态契约：网络隔离判定以非崩溃为前提，崩溃改报崩溃口径。
// SIGSEGV 无法确定性复现，统一以 process.abort()（status=null + signal=SIGABRT 的真实
// 信号死亡）走同一分类路径。

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDir = path.dirname(fileURLToPath(import.meta.url));
// lib/child-crash.mjs（BUG-20261023-002 新增）：崩溃分类 + 有界重试包装
import { childCrashSignal, runChildWithCrashRetry } from './lib/child-crash.mjs';

const pluginRoot = path.resolve(testsDir, '..', '..');
const actionTestFile = path.join(testsDir, 'action.test.mjs');

// ---------- 真实子进程夹具（临时目录，信号死亡与退出形态可复现） ----------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-crash-'));
const fixture = (name, code) => {
  const file = path.join(tmp, name);
  fs.writeFileSync(file, code);
  return file;
};
const cleanChild = fixture('clean.mjs', 'process.exit(0);');
const abortChild = fixture('abort.mjs', 'process.abort();');
// 仅首跑 abort：标记文件存在则 exit 0，否则创建标记后 abort（偶发崩溃被单次重试吸收的形态）
const abortOnceChild = fixture('abort-once.mjs', [
  "import { existsSync, writeFileSync } from 'node:fs';",
  `const marker = ${JSON.stringify(path.join(tmp, 'abort-once.marker'))};`,
  'if (existsSync(marker)) process.exit(0);',
  "writeFileSync(marker, '1');",
  'process.abort();',
].join('\n'));

const cases = [];

// ---------- U childCrashSignal 崩溃分类 ----------
cases.push(['U1 SIGSEGV 信号死亡形态识别为崩溃（不再落入网络审计口径）', () => {
  assert.equal(childCrashSignal({ status: null, signal: 'SIGSEGV', stdout: '', stderr: '' }), 'SIGSEGV');
}]);
cases.push(['U2 SIGABRT 信号死亡形态识别为崩溃', () => {
  assert.equal(childCrashSignal({ status: null, signal: 'SIGABRT' }), 'SIGABRT');
}]);
cases.push(['U3 status=null 无 signal 无 error → UNKNOWN（异常终止不得静默按非崩溃处理）', () => {
  assert.equal(childCrashSignal({ status: null, signal: null }), 'UNKNOWN');
}]);
cases.push(['U4 spawn 失败（error 置位）非崩溃，保持既有 spawn 失败口径', () => {
  assert.equal(childCrashSignal({ status: null, signal: null, error: Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' }) }), null);
}]);
cases.push(['U5 正常退出（0）与用例失败退出（1）不是崩溃', () => {
  assert.equal(childCrashSignal({ status: 0, signal: null }), null);
  assert.equal(childCrashSignal({ status: 1, signal: null }), null);
}]);
cases.push(['U6 退出码 128+N 按信号识别：139=SIGSEGV、134=SIGABRT、143=SIGTERM、157=信号29；73 非 128 段为 null', () => {
  assert.equal(childCrashSignal({ status: 139, signal: null }), 'SIGSEGV');
  assert.equal(childCrashSignal({ status: 134, signal: null }), 'SIGABRT');
  assert.equal(childCrashSignal({ status: 143, signal: null }), 'SIGTERM');
  assert.equal(childCrashSignal({ status: 157, signal: null }), '信号29');
  assert.equal(childCrashSignal({ status: 73, signal: null }), null);
}]);
cases.push(['U7 入参 null / 非对象返回 null 不抛错', () => {
  assert.equal(childCrashSignal(null), null);
  assert.equal(childCrashSignal('crash'), null);
}]);

// ---------- R runChildWithCrashRetry（真实 spawnSync 子进程） ----------
cases.push(['R1 干净子进程 attempts=1、无崩溃、不引入多余重试', () => {
  const { result, attempts, crashSignal } = runChildWithCrashRetry({
    spawnOnce: () => spawnSync(process.execPath, [cleanChild], { stdio: 'ignore' }),
  });
  assert.equal(attempts, 1);
  assert.equal(crashSignal, null);
  assert.equal(result.status, 0);
}]);
cases.push(['R2 确定性崩溃恰好重试 1 次后如实上报（有界，不无限重跑）', () => {
  const { result, attempts, crashSignal } = runChildWithCrashRetry({
    spawnOnce: () => spawnSync(process.execPath, [abortChild], { stdio: 'ignore' }),
  });
  assert.equal(attempts, 2);
  assert.equal(crashSignal, 'SIGABRT');
  assert.equal(result.status, null);
  assert.equal(result.signal, 'SIGABRT');
}]);
cases.push(['R3 偶发崩溃被单次重试吸收（首跑 abort、重跑 exit 0）', () => {
  const { result, attempts, crashSignal } = runChildWithCrashRetry({
    spawnOnce: () => spawnSync(process.execPath, [abortOnceChild], { stdio: 'ignore' }),
  });
  assert.equal(attempts, 2);
  assert.equal(crashSignal, null);
  assert.equal(result.status, 0);
}]);
cases.push(['R4 重试提示含信号名与重试序号', () => {
  const logs = [];
  runChildWithCrashRetry({
    spawnOnce: () => spawnSync(process.execPath, [abortChild], { stdio: 'ignore' }),
    log: (message) => logs.push(message),
  });
  assert.equal(logs.length, 1);
  assert.match(logs[0], /SIGABRT/);
  assert.match(logs[0], /1\/1/);
}]);
cases.push(['R5 maxRetries=0 收紧重试上限：崩溃 attempts=1 即返回', () => {
  const { attempts, crashSignal } = runChildWithCrashRetry({
    spawnOnce: () => spawnSync(process.execPath, [abortChild], { stdio: 'ignore' }),
    maxRetries: 0,
  });
  assert.equal(attempts, 1);
  assert.equal(crashSignal, 'SIGABRT');
}]);
cases.push(['R6 onAttempt 每次尝试各回调一次（崩溃重试 2 次 → 2 次留证）', () => {
  const seen = [];
  runChildWithCrashRetry({
    spawnOnce: () => spawnSync(process.execPath, [abortChild], { stdio: 'ignore' }),
    onAttempt: (result) => seen.push(result.signal),
  });
  assert.deepEqual(seen, ['SIGABRT', 'SIGABRT']);
}]);

// ---------- W action.test.mjs 接线契约 ----------
cases.push(['W1 聚合入口使用崩溃分类，网络隔离判定以非崩溃为前提（崩溃不再误报网络审计缺失）', () => {
  const source = fs.readFileSync(actionTestFile, 'utf8');
  assert.match(source, /runChildWithCrashRetry/, 'action.test.mjs 须经崩溃重试包装执行子进程');
  assert.match(source, /childCrashSignal|crashSignal/, 'action.test.mjs 须消费崩溃分类结果');
  assert.match(
    source,
    /!crashed && networkAudit\?\.attempts !== 0/,
    '网络隔离判定须以「非崩溃」为前提——崩溃文件改报子进程崩溃，不报网络隔离失败',
  );
  assert.match(source, /子进程崩溃/, '崩溃文件须以崩溃口径上报');
}]);

// ---------- 收尾与结果 ----------

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    failed++;
    console.error(`✗ ${name}\n    ${String(e.message).split('\n')[0]}`);
  }
}
try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* 收尾尽力 */ }
console.log(failed ? `\n${failed} 个用例未通过` : '\n全部通过');
process.exit(failed ? 1 : 0);
