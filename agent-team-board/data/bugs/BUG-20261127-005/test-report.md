# 测试报告 — BUG-20261127-005 refine hold 经人工确认续跑后未释放条目认领锁，续跑领取被自己上一轮的锁挡住最多 24 小时

- 时间：2026-11-28T08:41:37.837Z
- 执行者：zcode-batch-137-18
- 测试框架：node:test
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261127-005
- 上报时工作区 HEAD：64dfc15dd9d029d29ac290cb2aea76a2d315ada9

确认续跑漏放条目认领锁致续跑被挡24h：i_resumeAfterAnalysisConfirm 落账后新增 f_releaseRefineItemLockIf 按 owner 条件释放条目锁（锁缺失幂等、他人锁不删）；引入来源 REQ-20261125-005。新增 SC-REFINE-LOCK-01 先红后绿，关联 12/12 绿，lint exit 0

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T09:04:02.220Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261127-005 · b47e3f83d0a3915ab42968bde4bd6dc74f398f85 · `npm run lint` · 通过（退出码 0）
- 2026-11-28T09:04:08.836Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261127-005 · b47e3f83d0a3915ab42968bde4bd6dc74f398f85 · `node --test --test-name-pattern ^(?:SC-REFINE-LOCK-01 确认后接续带认领锁的分析条目)$ scripts/tests/ui/tasks/refine-hold-lock-bug-20261127-005.test.mjs` · 通过（退出码 0）

````text
(node:87780) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
````


## 合回后复验

依赖安装尚未运行。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261127-005/1795856642161-d93e07e8`。
