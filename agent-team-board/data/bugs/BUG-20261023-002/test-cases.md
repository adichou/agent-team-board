# 测试用例 — BUG-20261023-002

覆盖文件：`scripts/tests/bug-20261023-002.test.mjs`（run-all 自动发现）。
SIGSEGV 本体为 Node v22.12 vm modules 内部随机段错误，无法确定性复现；用例以
`process.abort()`（真实信号死亡：status=null、signal=SIGABRT）走与 SIGSEGV 完全相同的
分类路径（status null + signal），并覆盖 128+N 退出码形态。

## U 子进程崩溃分类（lib/child-crash.mjs childCrashSignal）

- U1 status=null、signal='SIGSEGV' → 'SIGSEGV'（README 实测崩溃形态，不再落入网络审计口径）
- U2 status=null、signal='SIGABRT' → 'SIGABRT'
- U3 status=null、signal=null、无 error → 'UNKNOWN'（无信号异常终止不得静默按非崩溃处理）
- U4 status=null、error=ENOENT 形态 → null（spawn 失败非崩溃，保持既有 spawn 失败口径）
- U5 status=0 → null；status=1（用例失败退出）→ null（正常失败不是崩溃）
- U6 退出码 128+N 形态：139→'SIGSEGV'、134→'SIGABRT'、143→'SIGTERM'、157→'信号29'、73（非 128 段）→ null
- U7 入参 null / 非对象 → null（不抛错）

## R 崩溃重试包装（runChildWithCrashRetry，真实 spawnSync 子进程）

- R1 干净子进程（exit 0）→ attempts=1、crashSignal=null、result.status=0（不引入多余重试）
- R2 子进程每次 process.abort() → 恰好重试 1 次（attempts=2）后仍崩溃返回：crashSignal='SIGABRT'、result.signal='SIGABRT'（重试有界，不无限重跑确定性崩溃）
- R3 子进程仅首跑 abort（标记文件），重跑 exit 0 → attempts=2、crashSignal=null、最终 status=0（偶发崩溃被单次重试吸收）
- R4 重试时经 log 输出重试提示，含信号名（SIGABRT）与重试序号（1/1）
- R5 maxRetries=0 → 崩溃子进程 attempts=1 即返回崩溃（重试上限可收紧）
- R6 onAttempt 每次尝试各回调一次（2 次尝试 → 2 次回调），聚合入口可逐次透传子进程输出留证

## W 聚合入口接线（action.test.mjs 静态契约）

- W1 action.test.mjs 使用 runChildWithCrashRetry 分类，网络隔离判定以「非崩溃」为前提
  （`networkFailure = !crashed && networkAudit?.attempts !== 0`）：崩溃文件不得再报
  「网络隔离失败：未执行网络审计」，改报「子进程崩溃：<信号>」文件级失败
