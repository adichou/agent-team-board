# 测试用例 — BUG-20261021-003 Subcutaneous 固定整套超时导致有效用例集被截断

测试文件：`scripts/tests/blackbox-timeout-bug-20261021-003.test.mjs`（node:test）

## 单元：timeoutBudgetMs 规模感知有界预算

| 编号 | 场景 | 输入 | 预期 |
| ---- | ---- | ---- | ---- |
| BB-TIMEOUT-01 | 规模预算随文件数线性扩展 | `timeoutBudgetMs(13, {})` | 450000（60s + 30s×13），大于实测整套时长 146s |
| BB-TIMEOUT-02 | 小规模套件保底下限 | `timeoutBudgetMs(1, {})` | 150000（clamp 到 min，维持小套件原行为） |
| BB-TIMEOUT-03 | 大规模套件有界封顶 | `timeoutBudgetMs(40, {})` | 900000（clamp 到 max，不允许无限增长） |
| BB-TIMEOUT-04 | 环境变量合法覆盖 | env `ATB_BLACKBOX_TIMEOUT_MS=200000`，fileCount=13 | 200000 |
| BB-TIMEOUT-05 | 环境变量非法值回退规模预算 | env 为 `abc` / `0` / `-5` / 空 | 回退 450000（13 文件），不抛错 |
| BB-TIMEOUT-06 | 覆盖值同样有界 | env `ATB_BLACKBOX_TIMEOUT_MS=9999999` | 900000（封顶）；`=1000` → 150000（保底） |

## 集成：聚合入口使用预算并保持诚实语义

| 编号 | 场景 | 输入 | 预期 |
| ---- | ---- | ---- | ---- |
| BB-TIMEOUT-07 | 入口正常运行完整执行并输出预算行 | 临时目录复制入口 + 假 blackbox 目录（2 个瞬时用例），子进程直跑入口 | 退出码 0；stdout 含预算规模行（含 timeoutBudgetMs(2) 的 ms 值）与真实 `Blackbox summary:` 统计行 |
| BB-TIMEOUT-08 | 合同导出清单同步 | 导入入口副本 | 导出含 `timeoutBudgetMs`、`BLACKBOX_TIMEOUT_LIMITS`（同步更新 BB-REPORTER-01 期望） |

超时路径（ETIMEDOUT → 非零退出 + `unavailable` 摘要、不伪造计数）单测内需 ≥150s 才能触发，不在单测重复覆盖；由 REQ-20261021-002 design.md 的真实复验记录与本单 node@24 全量真实验证（见 test-report）共同保证语义未变。
