# BUG-20261027-003 action 聚合入口改经 test-case-spawn 后网络合同测试断言旧内联装配，全量确定性红

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-26T18:01:16.270Z

## 现象

全量 npm test 稳定红：scripts/tests/action-network-req-20261007-001.test.mjs 第69行断言 action.test.mjs 源码含 /'--require',\s*networkGuard/，但该装配已迁至 scripts/tests/lib/test-case-spawn.mjs（spawnTestCase），断言目标源文件中不再存在，首跑与重试均失败。干净 HEAD worktree（eefab17）单独执行同样红，确认为提交期内既有确定性回归，非工作区未提交改动所致。发现于 REQ-20261025-001 全量验证（run-20261027-460）。合同断言应指向 spawn 统一出处的真实装配。

## 复现步骤

1.

## 期望行为
