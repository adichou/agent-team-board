# 测试报告 — BUG-20261201-013 定时任务变异测试跑绿：ATB-AGENT-01 已安装的宿主可以加载 ATB Agent 测试装配

- 时间：2026-12-02T19:33:38.046Z
- 执行者：zcode-batch-168-01
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-013
- 上报时工作区 HEAD：5b5abf3647d37451a93f4157728763b9d9b67ad4

误报处置：被点名文件是REQ-20261130-002测试宿主迁移专属测试文件，窗口内只有test:提交无实现提交，基线全绿属预期，不修改用例；机制缺口已由BUG-20261201-011窗口实现核查修复。被点名用例实测1 pass/0 fail；npm test全量1269 pass/57 fail，失败集与dev基线一致未扩大。引入来源：REQ-20261127-001（经atb show核验done）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T19:33:40.589Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-013 · 5b5abf3647d37451a93f4157728763b9d9b67ad4 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261201-013/1796240020537-cdc7fe45`。
