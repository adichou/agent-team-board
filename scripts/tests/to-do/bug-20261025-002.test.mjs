// 【已退役】原 scripts/tests/bug-20261025-002.test.mjs —— 测试基建自测（vm 子用例 SIGSEGV 整类跳过口径），无浏览器承载点，后续处理
#!/usr/bin/env node
// BUG-20261025-002 —— npm test 间歇红：web/cli-actions vm 子用例 litenvi + Node 22.12
// 随机 SIGSEGV（环境层），人工决策（hold 第 1 轮 q1/q2，2026-10-26）：短期口径维持
// action.test.mjs 整类跳过（不立迁 process 后端另单），根治（litenvi-node 稳定 / Node 24 /
// 迁 process 后端）时再显式解除。本守卫锁定该既定跳过契约，防止静默漂移：
//   · S1 跳过口径真实执行：exit 0 且响亮输出跳过行与统计行（不得静默真跳过）；
//   · S2 跳过计数与子目录实况一致（88 个 .mjs 用例文件，排除 utils.mjs）——
//     目录增删文件而计数失真即红；
//   · S3 静态契约：skipUnstableVm = true 在位——解除整类跳过属根治动作，须随根治单
//     同步更新本守卫与 action.test.mjs 注释，不得顺手改旗标绕过；
//   · S4 跳过行须写明移除条件（根治后移除），口径可追溯。
// 用法：node scripts/tests/bug-20261025-002.test.mjs

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDir = path.dirname(fileURLToPath(import.meta.url));
const actionTestFile = path.join(testsDir, 'action.test.mjs');

// 子目录用例文件实况计数（与 action.test.mjs 的 dirs 发现规则一致：.mjs 且非 utils.mjs）
function actualCaseFileCount() {
  let count = 0;
  for (const dir of ['web-actions', 'cli-actions']) {
    count += fs.readdirSync(path.join(testsDir, dir))
      .filter((name) => name.endsWith('.mjs') && name !== 'utils.mjs').length;
  }
  return count;
}

// 真实子进程执行聚合入口（跳过口径下不 spawn vm 子用例，秒级返回）；
// maxBuffer 显式给足（BUG-20261024-001 教训：默认 1MiB 截断风险）。
function runAggregator() {
  return spawnSync(process.execPath, [actionTestFile], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    timeout: 60_000,
  });
}

const cases = [];

cases.push(['S1 跳过口径真实执行：exit 0 且响亮输出跳过行与统计行（不得静默跳过）', () => {
  const r = runAggregator();
  assert.equal(r.status, 0, `聚合入口跳过口径应 exit 0，实得 status=${r.status}，stderr=${r.stderr}`);
  assert.match(r.stdout, /⚠ BUG-20261025-002：跳过全部 vm 子用例/, '须响亮输出 BUG-20261025-002 跳过警示行');
  assert.match(r.stdout, /用例集统计（web-actions\+cli-actions）：共 0 个文件（vm 子用例整体跳过），失败 0/,
    '统计行须明示 0 文件为整体跳过结果，不得伪装成正常空集');
}]);

cases.push(['S2 跳过计数与子目录实况一致（web-actions + cli-actions .mjs，排除 utils.mjs）', () => {
  const r = runAggregator();
  assert.equal(r.status, 0, `聚合入口应 exit 0，实得 status=${r.status}`);
  const match = String(r.stdout).match(/共 (\d+) 个文件）——litenvi vm 间歇 SIGSEGV/);
  assert.ok(match, '跳过行须携带跳过文件计数');
  const expected = actualCaseFileCount();
  assert.equal(Number(match[1]), expected,
    `跳过计数 ${match[1]} 与子目录实况 ${expected} 不一致——目录增删用例文件后须核对跳过口径`);
}]);

cases.push(['S3 静态契约：skipUnstableVm = true 在位（人工既定口径，解除须随根治单显式改动）', () => {
  const source = fs.readFileSync(actionTestFile, 'utf8');
  assert.match(source, /const skipUnstableVm = true;/,
    '整类跳过旗标须维持 true——改 false 即恢复 vm 子用例执行，属根治动作，须同步更新本守卫');
  assert.match(source, /BUG-20261025-002/, '跳过段须标注来源单号，口径可追溯');
}]);

cases.push(['S4 跳过行须写明移除条件（根治后移除本跳过恢复执行）', () => {
  const source = fs.readFileSync(actionTestFile, 'utf8');
  assert.match(source, /根治后移除本跳过恢复执行|根治（[^）]*）后移除本段恢复执行/,
    '跳过行/注释须写明解除条件，防止跳过被无限期遗忘');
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
console.log(failed ? `\n${failed} 个用例未通过` : '\n全部通过');
process.exit(failed ? 1 : 0);
