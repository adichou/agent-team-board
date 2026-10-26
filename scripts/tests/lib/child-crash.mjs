// 子进程崩溃分类与有界重试（BUG-20261023-002）：npm test 全量偶发失败的真实根因是
// action.test.mjs 的 vm 子进程随机 SIGSEGV（Node v22.12 vm modules 求值路径，环境层），
// 而其「无 NETWORK_MOCK_SUMMARY 审计行即报网络隔离失败」的判定把崩溃误报成网络隔离
// 缺失——审计行由 network-guard 的 process.on('exit') 钩子输出，信号死亡时不执行，
// 审计行缺失是崩溃的后果而非证据。本模块把「崩溃识别 + 单次有界重试」抽成可单测的
// 纯逻辑：崩溃文件改报「子进程崩溃：<信号>」，偶发崩溃被单次重试吸收。
// 供 scripts/tests/action.test.mjs 与 bug-20261023-002.test.mjs 共用。

// 退出码 128+N 的信号映射（shell 语义；Node 直启子进程信号死亡本应为 status=null+signal，
// 覆盖 128+N 形态以兼容经 shell 包装的执行环境）。兜底未知 N 以「信号N」如实上报。
const CRASH_EXIT_SIGNALS = {
  134: 'SIGABRT',
  136: 'SIGFPE',
  137: 'SIGKILL',
  138: 'SIGBUS',
  139: 'SIGSEGV',
  143: 'SIGTERM',
};

// spawnSync 结果 → 崩溃信号名；非崩溃返回 null。
// - result.signal 置位（status=null）：信号死亡，实测主形态（SIGSEGV / SIGABRT…）。
// - status=null 无 signal 无 error：无信号异常终止，按 UNKNOWN 如实上报，不得静默按
//   非崩溃处理（否则重新落入「网络隔离失败：未执行网络审计」误报）。
// - result.error 置位（spawn 失败如 ENOENT）：不是崩溃，返回 null，保持聚合入口既有
//   spawn 失败口径。
// - status 0/1 等正常退出（含用例失败退出 1）：不是崩溃。
export function childCrashSignal(result) {
  if (!result || typeof result !== 'object') return null;
  if (result.error) return null;
  if (result.signal) return String(result.signal);
  if (result.status === null) return 'UNKNOWN';
  const status = result.status;
  if (typeof status === 'number' && status >= 128 && status <= 192) {
    return CRASH_EXIT_SIGNALS[status] ?? `信号${status - 128}`;
  }
  return null;
}

// 崩溃有界重试包装：spawnOnce 返回 spawnSync 结果；崩溃（childCrashSignal 非空）即重试，
// 最多 maxRetries 次（默认 1 次——偶发崩溃 ~2-4%/spawn 被单次重试吸收为极小概率，
// 确定性崩溃最多多跑 1 次后如实上报）。onAttempt 每次尝试各回调一次，调用方逐次透传
// 子进程输出留证；log 用于重试提示（聚合入口会带文件名前缀输出到 stderr）。
export function runChildWithCrashRetry({ spawnOnce, maxRetries = 1, log = () => {}, onAttempt = () => {} }) {
  if (typeof spawnOnce !== 'function') throw new TypeError('runChildWithCrashRetry：spawnOnce 必须是函数');
  let attempts = 0;
  let result;
  for (;;) {
    result = spawnOnce();
    attempts += 1;
    onAttempt(result);
    const crash = childCrashSignal(result);
    if (!crash || attempts > maxRetries) return { result, attempts, crashSignal: crash };
    log(`子进程崩溃（${crash}，status=${result.status}），第 ${attempts}/${maxRetries} 次重试…`);
  }
}
