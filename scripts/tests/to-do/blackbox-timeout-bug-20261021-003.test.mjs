// BUG-20261021-003：黑盒聚合入口整套超时改为规模感知的有界预算，替换固定 150000ms。
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { timeoutBudgetMs, BLACKBOX_TIMEOUT_LIMITS } from '../blackbox.test.mjs';

/**
 * 编号：BB-TIMEOUT-01；单号：BUG-20261021-003。
 * 场景：整套超时随测试文件数线性扩展（替换固定 150000ms）。
 * 输入：timeoutBudgetMs(13)（当前 blackbox/ 目录规模）。
 * 预期：base + perFile×13 = 450000ms，覆盖实测整套时长 134–146s 且余量充足。
 */
test('BB-TIMEOUT-01 scaled budget grows with file count', () => {
  const { base, perFile } = BLACKBOX_TIMEOUT_LIMITS;
  assert.equal(timeoutBudgetMs(13, {}), base + perFile * 13);
  assert.equal(timeoutBudgetMs(13, {}), 450_000, '13 文件预算应为 450s');
});

/**
 * 编号：BB-TIMEOUT-02；单号：BUG-20261021-003。
 * 场景：小规模套件预算不低于浏览器冷启动开销下限。
 * 输入：timeoutBudgetMs(1)。
 * 预期：clamp 到 min=150000ms，维持小套件原有可用下限。
 */
test('BB-TIMEOUT-02 small suites clamp to minimum', () => {
  assert.equal(timeoutBudgetMs(1, {}), BLACKBOX_TIMEOUT_LIMITS.min);
  assert.equal(BLACKBOX_TIMEOUT_LIMITS.min, 150_000);
});

/**
 * 编号：BB-TIMEOUT-03；单号：BUG-20261021-003。
 * 场景：大规模套件预算有界封顶，不允许随文件数无限增长。
 * 输入：timeoutBudgetMs(40)。
 * 预期：clamp 到 max=900000ms。
 */
test('BB-TIMEOUT-03 large suites clamp to bounded maximum', () => {
  assert.equal(timeoutBudgetMs(40, {}), BLACKBOX_TIMEOUT_LIMITS.max);
  assert.equal(BLACKBOX_TIMEOUT_LIMITS.max, 900_000);
});

/**
 * 编号：BB-TIMEOUT-04；单号：BUG-20261021-003。
 * 场景：慢环境/CI 通过环境变量收紧或放宽整套预算。
 * 输入：env ATB_BLACKBOX_TIMEOUT_MS=200000。
 * 预期：覆盖规模预算，返回 200000。
 */
test('BB-TIMEOUT-04 env override wins over scaled budget', () => {
  assert.equal(timeoutBudgetMs(13, { ATB_BLACKBOX_TIMEOUT_MS: '200000' }), 200_000);
});

/**
 * 编号：BB-TIMEOUT-05；单号：BUG-20261021-003。
 * 场景：环境变量被误配为非数字、零、负数或空串时不阻断执行。
 * 输入：ATB_BLACKBOX_TIMEOUT_MS = 'abc' / '0' / '-5' / ''。
 * 预期：静默回退规模预算（13 文件 → 450000），不抛错。
 */
test('BB-TIMEOUT-05 invalid env values fall back to scaled budget', () => {
  for (const raw of ['abc', '0', '-5', '']) {
    assert.equal(timeoutBudgetMs(13, { ATB_BLACKBOX_TIMEOUT_MS: raw }), 450_000, `raw=${raw}`);
  }
});

/**
 * 编号：BB-TIMEOUT-06；单号：BUG-20261021-003。
 * 场景：环境覆盖值同样受有界约束，防止误配超大或过小超时。
 * 输入：ATB_BLACKBOX_TIMEOUT_MS = '9999999' / '1000'。
 * 预期：分别 clamp 到 max=900000 与 min=150000。
 */
test('BB-TIMEOUT-06 env override is clamped to bounds', () => {
  assert.equal(timeoutBudgetMs(13, { ATB_BLACKBOX_TIMEOUT_MS: '9999999' }), 900_000);
  assert.equal(timeoutBudgetMs(13, { ATB_BLACKBOX_TIMEOUT_MS: '1000' }), 150_000);
});

/**
 * 编号：BB-TIMEOUT-07；单号：BUG-20261021-003。
 * 场景：聚合入口真实运行（临时副本 + 假 blackbox 目录）。
 * 输入：入口副本旁放置 2 个瞬时用例文件，子进程直跑入口（无覆盖）。
 * 预期：退出码 0；stdout 输出预算规模行（含 timeoutBudgetMs(2)=150000）与真实
 *       Blackbox summary 统计行（total=2 passed=2），统计未被伪造。
 */
test('BB-TIMEOUT-07 entry prints budget line and real summary', () => {
  // 临时副本放在 tests 目录内：入口聚合分支 import 'litenvi-node/...' 依赖项目根 node_modules 解析。
  const testsDir = dirname(fileURLToPath(import.meta.url));
  const directory = mkdtempSync(join(testsDir, '.tmp-blackbox-budget-'));
  try {
    const entry = join(directory, 'blackbox.test.mjs');
    copyFileSync(new URL('../blackbox.test.mjs', import.meta.url), entry);
    const suite = join(directory, 'blackbox');
    mkdirSync(suite);
    writeFileSync(join(suite, 'a.test.mjs'), "import { test } from 'node:test';\ntest('fast-a', () => {});\n");
    writeFileSync(join(suite, 'b.test.mjs'), "import { test } from 'node:test';\ntest('fast-b', () => {});\n");
    const result = spawnSync(process.execPath, ['--experimental-vm-modules', entry], {
      encoding: 'utf8', timeout: 60_000, env: { ...process.env, ATB_BLACKBOX_TIMEOUT_MS: '' },
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Blackbox budget: files=2 timeout=150000ms/);
    assert.match(result.stdout, /Blackbox summary: total=2 passed=2 failed=0/);
  } finally { rmSync(directory, { recursive: true, force: true }); }
}, 120_000);
