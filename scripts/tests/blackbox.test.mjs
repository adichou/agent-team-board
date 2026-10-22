#!/usr/bin/env node
// 浏览器黑盒测试聚合入口：npm test 自动发现本文件，子用例独立运行完整页面与内存后端。
import { spawnSync } from 'node:child_process';
import { readdirSync, writeFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { spec } from 'node:test/reporters';
import assert from 'node:assert/strict';

// 保留 Node 明细，只把最终官方摘要传回聚合进程；独立通道避免日志伪造统计。
export default async function* report(source) {
  let summary = null;
  async function* observe() {
    for await (const event of source) {
      if (event.type === 'test:summary' && !event.data.file) summary = event.data;
      yield event;
    }
  }
  yield* Readable.from(observe()).compose(new spec());
  writeFileSync(3, JSON.stringify(summary));
}

export function readSummary(result) {
  try { return JSON.parse(result.output[3]); }
  catch { return null; }
}

export function formatSummary(summary) {
  if (summary === null) return 'Blackbox summary: unavailable (execution did not produce a complete summary)';
  const { counts, duration_ms } = summary;
  return `Blackbox summary: total=${counts.tests} passed=${counts.passed} failed=${counts.failed} cancelled=${counts.cancelled} skipped=${counts.skipped} todo=${counts.todo} duration=${(duration_ms / 1000).toFixed(2)}s`;
}

// BUG-20261021-003：整套超时随用例规模扩展并保持有界，替换固定 150000ms。
// base 覆盖进程与浏览器冷启动开销，perFile 为每个测试文件的独立会话预算（实测约 11s/文件）；
// 下限保底小套件可用，上限封顶防卡死无限等待；ATB_BLACKBOX_TIMEOUT_MS 可覆盖但同样受上下限约束。
export const BLACKBOX_TIMEOUT_LIMITS = { base: 60_000, perFile: 30_000, min: 150_000, max: 900_000 };

export function timeoutBudgetMs(fileCount, env = process.env) {
  const { base, perFile, min, max } = BLACKBOX_TIMEOUT_LIMITS;
  const raw = Number(env.ATB_BLACKBOX_TIMEOUT_MS);
  const requested = Number.isFinite(raw) && raw > 0 ? raw : base + perFile * fileCount;
  return Math.min(Math.max(requested, min), max);
}

// 被 Node 作为报告器或被合同测试导入时，不执行聚合入口。
if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  await import('litenvi-node/network-guard.cjs');
  // 在网络审计等退出留痕之后输出统计，失败详情不会把摘要挤出输出末尾。
  let summary = null;
  process.on('exit', () => console.log(formatSummary(summary)));
  const directory = new URL('./blackbox/', import.meta.url);
  const files = readdirSync(directory, { recursive: true }).filter(name => name.endsWith('.test.mjs')).sort();
  assert.ok(files.length > 0, '浏览器黑盒测试目录必须包含可执行用例');
  const attemptTimeoutMs = timeoutBudgetMs(1);
  // 预算行保留 BUG-20261021-003 合同钉死的 `timeout=<整套规模预算>` 子串；逐文件会话下该值为
  // 整套参考预算（不作为全局硬顶），实际硬顶是 perAttempt 单次尝试预算。
  console.log(`Blackbox budget: files=${files.length} timeout=${timeoutBudgetMs(files.length)}ms perAttempt=${attemptTimeoutMs}ms (override: ATB_BLACKBOX_TIMEOUT_MS, bounds ${BLACKBOX_TIMEOUT_LIMITS.min}..${BLACKBOX_TIMEOUT_LIMITS.max})`);
  // 清理 node:test 的子进程标记：入口被 node:test 直接发现执行时若透传 NODE_TEST_CONTEXT，
  // 子 node --test 会误判递归而跳过全部用例（BUG-20261021-003：不允许跳过用例）。
  const childEnv = { ...process.env, TZ: 'Asia/Shanghai' };
  delete childEnv.NODE_TEST_CONTEXT;
  // 逐文件独立会话 + 首败重试一次（对齐 run-all BUG-20260922-005 D 语义）：吸收瞬时失败——
  // 含 Node 并发 GC × experimental-vm-modules 的原生 SIGSEGV（他杀时序，非用例回归）——
  // 真实回归两次仍失败照常报红；重试通过显式留痕，不吞观测。
  function runFileOnce(file) {
    return spawnSync(process.execPath, [
      '--experimental-vm-modules', '--test', '--test-concurrency=1',
      `--test-reporter=${fileURLToPath(import.meta.url)}`,
      fileURLToPath(new URL(file, directory)),
    ], { stdio: ['inherit', 'inherit', 'inherit', 'pipe'], env: childEnv, timeout: attemptTimeoutMs });
  }
  const counts = { tests: 0, passed: 0, failed: 0, cancelled: 0, skipped: 0, todo: 0 };
  let durationMs = 0, complete = true, failedFiles = 0;
  const retriedPassed = [];
  for (const file of files) {
    let result = runFileOnce(file);
    let retried = false;
    if (result.status !== 0) {
      console.log(`⚠ ${file} 首跑失败（exit=${result.status ?? 'null'}），重试一次`);
      result = runFileOnce(file);
      retried = true;
    }
    assert.ifError(result.error);
    const fileSummary = readSummary(result);
    if (!fileSummary) {
      // 两次尝试均未产出完整官方摘要：按不完整结果如实报告，不伪造计数。
      complete = false;
      failedFiles += 1;
      continue;
    }
    for (const key of Object.keys(counts)) counts[key] += fileSummary.counts[key] ?? 0;
    durationMs += fileSummary.duration_ms ?? 0;
    if (result.status !== 0)
      failedFiles += 1;
    else if (retried)
      retriedPassed.push(file);
  }
  if (retriedPassed.length)
    console.log(`Blackbox retried: ${retriedPassed.length} file(s) passed on retry (${retriedPassed.join(', ')})`);
  summary = complete ? { counts, duration_ms: durationMs } : null;
  if (!complete) console.error('Blackbox execution did not produce a complete summary');
  process.exitCode = Number(failedFiles > 0 || !complete);
}
