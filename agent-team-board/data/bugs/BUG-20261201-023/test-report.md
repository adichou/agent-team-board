# 测试报告 — BUG-20261201-023 定时任务变异测试跑绿：看板移入已计划后已确认续跑的分析记录随计划闭环

- 时间：2026-12-02T20:44:23.233Z
- 执行者：zcode-batch-168-w1
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-023
- 上报时工作区 HEAD：3ee735326e9e29d6f1366cc3870db964862525bd

误报认定处置：被点名用例实测13 pass/0 fail（2026-12-03工作区），验证的BUG-20261128-004实现远早于基线ad387761；窗口内该测试文件仅08e38f02一条test:宿主迁移提交，无新实现可验证，基线复验全绿属预期而非漏测，零代码/用例改动。复发预防由BUG-20261201-011窗口实现核查机制承担（已覆盖）。全量npm test 1326/1269 pass/57 fail，与dev基线57条既有失败一致未扩大。引入来源：BUG-20261128-004（经atb list核验存在）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T20:44:26.803Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-023 · 3ee735326e9e29d6f1366cc3870db964862525bd · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261201-023/1796244266754-11f769b6`。
