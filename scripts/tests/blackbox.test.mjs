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
  // 逐文件独立会话 + 有界多次重试（BUG-20261022-001）：吸收瞬时失败。requirements 12 文件
  // 已迁 process 后端（REQ-20261024-001），vm SIGSEGV 面缩小；并发 GC 降速旗标随迁移移除
  //（拖慢子进程），重试护栏按人工定界 q3 保留（仓库内仍有 vm 用例：顶层 blackbox-* 等）。原口径——含 Node 并发 GC ×
  // experimental-vm-modules 的原生 SIGSEGV（他杀时序，非用例回归；崩溃进程被 node:test 父进程
  // 转写为文件级 'test failed' + exit 1）——真实回归耗尽尝试仍失败照常报红；每次重试显式留痕，
  // 不吞观测。重试上限 4 次（共 5 次尝试）：实测单文件单次尝试崩溃率最高约 28%
  // （requirements-detail 7/25，2026-10-23），且 V8 层规避旗标无法消除触发（旗标下 7/25、
  // --predictable 下 5/25 仍崩）——首败重试一次挡不住同文件连续命中，5 次尝试把
  // p=28% 文件的整轮污染残差压到约 0.2%；run-all（BUG-20260922-005 D）外层再重试一次兜底。
  // GC 规避旗标保留作纵深防御（实测无副作用），node:test 会把 execArgv 透传给
  // 最内层测试进程（VM 模块图构建处，即崩溃点）。
  const MAX_ATTEMPTS = 5;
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
  // REQ-20261024-001：requirements 已迁 process 后端（无 vm SIGSEGV 顾虑），文件级限流
  // 并发（CONCURRENCY）执行；重试仍逐次串行。
  const CONCURRENCY = Number(process.env.ATB_BLACKBOX_CONCURRENCY || 3);
  const runWithRetry = file => {
    let result, attempts = 0;
    do {
      result = runFileOnce(file);
      attempts += 1;
      if (result.status !== 0 && attempts < MAX_ATTEMPTS)
        console.log(`⚠ ${file} 第 ${attempts}/${MAX_ATTEMPTS} 次尝试失败（exit=${result.status ?? 'null'}），重试`);
    } while (result.status !== 0 && attempts < MAX_ATTEMPTS);
    return { file, result, attempts };
  };
  const outcomes = [];
  for (let i = 0; i < files.length; i += CONCURRENCY)
    outcomes.push(...await Promise.all(files.slice(i, i + CONCURRENCY).map(runWithRetry)));
  for (const { file, result, attempts } of outcomes) {
    assert.ifError(result.error);
    const fileSummary = readSummary(result);
    if (!fileSummary) {
      // 所有尝试均未产出完整官方摘要：按不完整结果如实报告，不伪造计数。
      complete = false;
      failedFiles += 1;
      continue;
    }
    for (const key of Object.keys(counts)) counts[key] += fileSummary.counts[key] ?? 0;
    durationMs += fileSummary.duration_ms ?? 0;
    if (result.status !== 0)
      failedFiles += 1;
    else if (attempts > 1)
      retriedPassed.push(file);
  }
  if (retriedPassed.length)
    console.log(`Blackbox retried: ${retriedPassed.length} file(s) passed on retry (${retriedPassed.join(', ')})`);
  summary = complete ? { counts, duration_ms: durationMs } : null;
  if (!complete) console.error('Blackbox execution did not produce a complete summary');
  process.exitCode = Number(failedFiles > 0 || !complete);
}
