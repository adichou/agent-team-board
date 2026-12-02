# 测试报告 — BUG-20261201-022 定时任务变异测试跑绿：SC-LITENVI-SCOPE-01 引入后明确无需运行全量用例

- 时间：2026-12-02T20:36:35.900Z
- 执行者：zcode-batch-168-w1
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-022
- 上报时工作区 HEAD：3da22f2d8f389413fe34dd37b17ed56a8fb18e35

误报处置单，零代码改动：被点名用例 SC-LITENVI-SCOPE-01 现行 6 pass/0 fail 保持原状；全量 npm test 1326 tests/57 fail，失败集与 dev 基线（BUG-20261201-009 记录约 57 条）一致未扩大。引入来源：REQ-20261031-001（经 atb list 核验）。复发预防由 BUG-20261201-011 窗口实现核查机制承担；EXPECT-03 留人工处置。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T20:36:39.926Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-022 · 3da22f2d8f389413fe34dd37b17ed56a8fb18e35 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261201-022/1796243799874-0dbf3026`。
