// 【已退役】原 scripts/tests/bug-20261024-001.test.mjs —— 测试基建自测（聚合入口 maxBuffer 截断），无浏览器承载点，后续处理
#!/usr/bin/env node
// BUG-20261024-001 —— npm test 偶发红：action.test.mjs 聚合器用 spawnSync 默认 maxBuffer
// （1MiB）收集子用例 stdout，MIGRATION_CASES / CASES_SUMMARY 等大 JSON 行使部分文件输出在
// 1MiB 边缘波动——超限即 result.error（ENOBUFS）+ stdout 截断，NETWORK_MOCK_SUMMARY 与
// CASES_SUMMARY 两行同时丢失，被按「网络隔离失败：未执行网络审计」误判文件级失败。修复回归。
// 用法：node scripts/tests/bug-20261024-001.test.mjs
// 覆盖（条目 test-cases.md）：
//   · C1 机制复现：默认 maxBuffer 下 >1MiB 子进程 stdout 必现 ENOBUFS 截断、两行汇总丢失
//     （确定性复现 BUG 判红路径，作为修复有效性的对照锚点）；
//   · U1-U2 spawnTestCase（lib/test-case-spawn.mjs 新增 spawn 层）：>1MiB 输出完整收集、
//     两行汇总齐全可解析，且保留聚合入口既有口径（vm modules 参数 + 锁定时区）；
//   · W1 action.test.mjs 接线静态契约：子用例统一经 spawnTestCase 执行，不再内联 spawnSync。
// 引入来源：REQ-20261007-001（聚合入口引入 spawnSync 未设 maxBuffer；编号经 atb list 核验）。

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDir = path.dirname(fileURLToPath(import.meta.url));
// lib/test-case-spawn.mjs（BUG-20261024-001 新增）：子用例统一 spawn 层（显式大 maxBuffer）
import { spawnTestCase, TEST_CASE_MAX_BUFFER } from './lib/test-case-spawn.mjs';

const actionTestFile = path.join(testsDir, 'action.test.mjs');
const require = createRequire(import.meta.url);
const networkGuard = require.resolve('litenvi-node/network-guard.cjs');

// ---------- 子进程夹具：stdout 超 spawnSync 默认 1MiB 上限（~2.4MiB） ----------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-maxbuf-'));
// 输出 30000 行 × 81B ≈ 2.4MiB 填充行后打 CASES_SUMMARY 汇总行；NETWORK_MOCK_SUMMARY 审计行
// 由 network-guard 的 exit 钩子补打——与聚合入口的真实形态一致（汇总行都在输出流末尾）。
const bigChild = path.join(tmp, 'big-child.mjs');
fs.writeFileSync(bigChild, [
  `for (let i = 0; i < 30000; i++) process.stdout.write('x'.repeat(80) + '\\n');`,
  `console.log('CASES_SUMMARY ' + JSON.stringify({ total: 3, failed: 0, failedNames: [] }));`,
].join('\n'));
// 小夹具：回显自身执行参数（时区 / vm modules），校验 spawn 层保留聚合入口既有口径
const echoChild = path.join(tmp, 'echo-child.mjs');
fs.writeFileSync(echoChild, [
  `console.log('ECHO ' + JSON.stringify({ tz: process.env.TZ, execArgv: process.execArgv }));`,
].join('\n'));

const cases = [];
const summaryOf = (stdout) => String(stdout || '').split('\n').find((l) => l.startsWith('CASES_SUMMARY '));
const auditOf = (stdout) => String(stdout || '').split('\n').find((l) => l.startsWith('NETWORK_MOCK_SUMMARY '));

// ---------- C1 机制复现（对照锚点：默认 maxBuffer 必现截断） ----------
cases.push(['C1 默认 spawnSync（maxBuffer 1MiB）下 >1MiB stdout 必现 error 截断、汇总行丢失', () => {
  const result = spawnSync(process.execPath, [bigChild], { stdio: ['ignore', 'pipe', 'pipe'] });
  assert.ok(result.error, `默认 maxBuffer 应置位 error（实测 ${result.error}）`);
  assert.ok(!summaryOf(result.stdout), '超限截断后 CASES_SUMMARY 行应丢失（BUG 判红路径）');
  assert.ok(!auditOf(result.stdout), '超限截断后 NETWORK_MOCK_SUMMARY 行应丢失（误报网络隔离失败）');
}]);

// ---------- U spawnTestCase 统一 spawn 层 ----------
cases.push(['U1 spawnTestCase 完整收集 >1MiB stdout：无 error、汇总行与网络审计行齐全可解析', () => {
  const result = spawnTestCase({ testFile: bigChild, networkGuard });
  assert.equal(result.error, undefined, `不应有 spawn/收集错误（实测 ${result.error}）`);
  assert.equal(result.status, 0);
  const stdout = String(result.stdout || '');
  assert.ok(Buffer.byteLength(stdout) > 2 * 1024 * 1024, 'stdout 应完整超过默认 1MiB 上限');
  const summary = JSON.parse(summaryOf(stdout).slice('CASES_SUMMARY '.length));
  assert.deepEqual(summary, { total: 3, failed: 0, failedNames: [] });
  const audit = JSON.parse(auditOf(stdout).slice('NETWORK_MOCK_SUMMARY '.length));
  assert.equal(audit.attempts, 0, '网络审计行应完整保留且无真实网络调用');
  assert.equal(stdout.split('\n').filter((l) => l.startsWith('CASES_SUMMARY ')).length, 1);
  assert.equal(stdout.split('\n').filter((l) => l.startsWith('NETWORK_MOCK_SUMMARY ')).length, 1);
}]);
cases.push(['U2 spawnTestCase 保留聚合入口既有口径：锁定 TZ=Asia/Shanghai + --experimental-vm-modules', () => {
  const result = spawnTestCase({ testFile: echoChild, networkGuard });
  assert.equal(result.status, 0);
  const echo = JSON.parse(String(result.stdout).split('\n').find((l) => l.startsWith('ECHO ')).slice('ECHO '.length));
  assert.equal(echo.tz, 'Asia/Shanghai');
  assert.ok(echo.execArgv.includes('--experimental-vm-modules'), 'vm modules 参数须保留');
}]);
cases.push(['U3 maxBuffer 显式放大且不小于 32MiB（默认 1MiB 的 32 倍，覆盖大迁移登记行）', () => {
  assert.equal(TEST_CASE_MAX_BUFFER, 32 * 1024 * 1024);
}]);

// ---------- W action.test.mjs 接线契约 ----------
cases.push(['W1 聚合入口子用例统一经 spawnTestCase 执行（显式大 maxBuffer），不再内联 spawnSync', () => {
  const source = fs.readFileSync(actionTestFile, 'utf8');
  assert.match(source, /spawnTestCase/, 'action.test.mjs 须经 spawnTestCase 统一 spawn 子用例');
  assert.doesNotMatch(source, /spawnSync\(/, '不得再内联 spawnSync（默认 maxBuffer 截断根因）');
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
