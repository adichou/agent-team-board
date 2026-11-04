#!/usr/bin/env node
// BUG-20261027-003 —— 网络合同与子用例启动方式脱节：聚合入口装配迁入统一 spawn 层
//（lib/test-case-spawn.mjs，BUG-20261024-001）后，原网络合同
//（action-network-req-20261007-001.test.mjs，REQ-20261031-004 迁移期退役）仍断言
// action.test.mjs 内联 `'--require', networkGuard`，全量确定性红。本文件重建与当前
// 启动方式一致的网络合同：合同指向统一 spawn 出处，并验证聚合入口经该路径实际加载
// 网络守卫、审计缺失与真实网络访问仍被识别。
// 用法：node scripts/tests/bug-20261027-003.test.mjs
// 覆盖（条目 test-cases.md）：
//   · C1 合同指向统一出处：守卫预载装配断言（红阶段按历史写法断言 action.test.mjs 内联
//     装配，复现本 Bug 确定性红；绿阶段改指 lib/test-case-spawn.mjs 真实出处）；
//   · C2 聚合入口接线：action.test.mjs 解析 litenvi-node/network-guard.cjs 并传入
//     spawnTestCase，逐子用例判读 NETWORK_MOCK_SUMMARY（审计缺失 / 非零均判隔离失败）；
//   · U1 正常隔离执行：经 spawnTestCase（真实守卫）spawn 的子用例零真实网络调用，
//     审计行齐全、退出 0；
//   · U2 真实网络访问被识别：子用例内被 try/catch 吞掉的 9 类网络入口尝试仍使退出为 1，
//     审计 attempts 与 channels 如实记录；
//   · U3 守卫缺失被识别（行为面 + 合同面）：绕过统一 spawn 层内联 spawnSync（不带守卫）
//     的子用例发起 loopback fetch——不被拦截且不产出审计行（聚合入口「未执行网络审计」
//     判失败的输入面）；合同断言应用到守卫预载被移除的变异源码（内存变异）必须不匹配。
// 引入来源：REQ-20261007-001（网络合同与聚合入口内联装配同批引入；装配后迁
// lib/test-case-spawn.mjs，合同未跟随；编号经 atb list 核验）。

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDir = path.dirname(fileURLToPath(import.meta.url));
// 统一 spawn 层（BUG-20261024-001）：合同断言的真实装配出处
import { spawnTestCase } from './lib/test-case-spawn.mjs';

const require = createRequire(import.meta.url);
const networkGuard = require.resolve('litenvi-node/network-guard.cjs');
const actionSource = fs.readFileSync(path.join(testsDir, 'action.test.mjs'), 'utf8');
const spawnSource = fs.readFileSync(path.join(testsDir, 'lib', 'test-case-spawn.mjs'), 'utf8');

// ---------- 夹具子用例（临时目录，收尾清理） ----------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-netguard-'));
// 干净子用例：零网络调用，产出审计行的正常形态
const cleanChild = path.join(tmp, 'clean-child.mjs');
fs.writeFileSync(cleanChild, `console.log('干净子用例');`);
// 违规子用例：9 类真实网络入口全部被 try/catch 吞掉——守卫必须仍计入并判失败
//（目标均为 loopback 已关闭端口，守卫桩在连接前抛出，不产生任何真实外联）
const violatingChild = path.join(tmp, 'violating-child.mjs');
fs.writeFileSync(violatingChild, [
  `import http from 'node:http';import https from 'node:https';import net from 'node:net';`,
  `try { await fetch('http://127.0.0.1:1'); } catch {}`,
  `for (const attempt of [`,
  `  () => http.request('http://127.0.0.1:1'),`,
  `  () => http.get('http://127.0.0.1:1'),`,
  `  () => https.request('https://127.0.0.1:1'),`,
  `  () => https.get('https://127.0.0.1:1'),`,
  `  () => net.connect(1),`,
  `  () => net.createConnection(1),`,
  `  () => new net.Socket().connect(1),`,
  `  () => new net.Server().listen(0),`,
  `]) { try { attempt(); } catch {} }`,
].join('\n'));
// 无守卫子用例：模拟回归类——内联 spawnSync 不带守卫时，真实网络尝试不被拦截、无审计行
//（loopback 已关闭端口，立即连接失败，无外联）
const unguardedChild = path.join(tmp, 'unguarded-child.mjs');
fs.writeFileSync(unguardedChild, [
  `try { await fetch('http://127.0.0.1:1'); } catch {}`,
  `console.log('无守卫子用例（违规不被拦截）');`,
].join('\n'));

const auditOf = (stdout) => String(stdout || '').split('\n').find((l) => l.startsWith('NETWORK_MOCK_SUMMARY '));

const cases = [];
// ---------- C 合同（静态） ----------
cases.push(['C1 合同指向统一 spawn 出处：守卫预载装配在 lib/test-case-spawn.mjs', () => {
  // 修复口径（对齐 BUG-20261024-001 后的启动方式）：守卫预载装配的唯一出处是统一 spawn 层，
  // 不再断言 action.test.mjs 内联写法（历史红路径——装配迁出后该断言确定性红）
  assert.match(spawnSource, /'--require',\s*networkGuard/, '统一 spawn 层必须预载网络守卫');
  assert.match(spawnSource, /spawnSync\(/, '统一 spawn 层以 spawnSync 落地子用例启动');
  assert.match(actionSource, /NETWORK_MOCK_SUMMARY/, '聚合入口仍须判读子用例网络审计行');
}]);
cases.push(['C2 聚合入口接线：解析守卫并传入 spawnTestCase，逐子用例判读 NETWORK_MOCK_SUMMARY', () => {
  assert.match(actionSource, /spawnTestCase\(\{\s*testFile,\s*networkGuard\s*\}\)/, '子用例必须经统一 spawn 层并传入守卫');
  assert.match(actionSource, /networkAudit\?\.attempts !== 0/, '审计缺失或 attempts 非零必须判网络隔离失败');
}]);
// ---------- U 行为（统一 spawn 层实际加载守卫） ----------
cases.push(['U1 正常隔离执行：spawnTestCase 子用例零真实网络调用，审计行齐全、退出 0', () => {
  const result = spawnTestCase({ testFile: cleanChild, networkGuard });
  assert.equal(result.error, undefined, `不应有 spawn/收集错误（实测 ${result.error}）`);
  assert.equal(result.status, 0);
  const audit = JSON.parse(auditOf(result.stdout).slice('NETWORK_MOCK_SUMMARY '.length));
  assert.equal(audit.attempts, 0);
  assert.deepEqual(audit.channels, []);
}]);
cases.push(['U2 真实网络访问被识别：try/catch 吞掉的 9 类尝试仍退出 1，attempts 与 channels 如实记录', () => {
  const result = spawnTestCase({ testFile: violatingChild, networkGuard });
  assert.equal(result.status, 1, '捕获错误不允许吞掉真实网络违规');
  const audit = JSON.parse(auditOf(result.stdout).slice('NETWORK_MOCK_SUMMARY '.length));
  assert.equal(audit.attempts, 9);
  assert.deepEqual(audit.channels, [
    'fetch', 'http.request', 'http.get', 'https.request', 'https.get',
    'net.connect', 'net.createConnection', 'Socket.connect', 'Server.listen',
  ]);
  assert.match(String(result.stderr || ''), /禁止真实网络调用/, '退出前必须留违规明细');
}]);
cases.push(['U3a 守卫缺失被识别（行为面）：内联 spawnSync 不带守卫时不拦截、不产出审计行', () => {
  const result = spawnSync(process.execPath, [unguardedChild], { encoding: 'utf8', timeout: 30_000 });
  assert.equal(result.status, 0, '无守卫时违规尝试不被拦截（接线合同存在的理由）');
  assert.ok(!auditOf(result.stdout), '无守卫时不产出 NETWORK_MOCK_SUMMARY 审计行——聚合入口按「未执行网络审计」判失败');
}]);
cases.push(['U3b 守卫缺失被识别（合同面）：守卫预载被移除的变异源码必须不匹配合同断言', () => {
  const mutated = spawnSource.replace(/'--require',\s*networkGuard,\s*/, '');
  assert.notEqual(mutated, spawnSource, '变异必须真实移除守卫预载参数');
  assert.doesNotMatch(mutated, /'--require',\s*networkGuard/, '合同必须能识别守卫缺失回归');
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
