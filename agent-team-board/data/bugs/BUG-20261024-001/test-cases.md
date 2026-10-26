# 测试用例 — BUG-20261024-001

覆盖文件：`scripts/tests/bug-20261024-001.test.mjs`（run-all 自动发现）。
根因确定性复现：spawnSync 默认 maxBuffer（1MiB）下子进程 stdout 超限即
`result.error=ENOBUFS` + stdout 截断——NETWORK_MOCK_SUMMARY / CASES_SUMMARY 两行汇总
齐丢，聚合入口按「网络隔离失败：未执行网络审计 + 文件级失败：未产出用例汇总」判红。

## C1 机制复现（对照锚点，默认 maxBuffer 必现截断）

- C1 默认 spawnSync（maxBuffer 1MiB）执行输出 ~2.4MiB 的子进程 → error 置位（ENOBUFS）、
  CASES_SUMMARY 行丢失、NETWORK_MOCK_SUMMARY 行丢失（即 BUG 判红路径，确定性）

## U 统一 spawn 层（lib/test-case-spawn.mjs spawnTestCase）

- U1 spawnTestCase 执行同一 ~2.4MiB 输出子进程（真实 networkGuard 预载 + 真实参数）→
  error 缺省、status 0、stdout 完整超过 2MiB、CASES_SUMMARY 行唯一且可解析
  （total 3 / failed 0）、NETWORK_MOCK_SUMMARY 行唯一且 attempts=0
- U2 spawnTestCase 保留聚合入口既有口径：子进程 env TZ=Asia/Shanghai、
  execArgv 含 --experimental-vm-modules
- U3 TEST_CASE_MAX_BUFFER = 32MiB（默认 1MiB 的 32 倍，覆盖大迁移登记行）

## W 聚合入口接线（action.test.mjs 静态契约）

- W1 action.test.mjs 子用例统一经 spawnTestCase 执行（显式大 maxBuffer 生效），
  源码不再出现内联 `spawnSync(`（默认 maxBuffer 截断根因移除）
