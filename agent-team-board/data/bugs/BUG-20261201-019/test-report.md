# 测试报告 — BUG-20261201-019 定时任务变异测试跑绿：SC-01 成功完成之后只留下旧格式失败记录时既有登记不再被要求红灯

- 时间：2026-12-02T20:08:01.422Z
- 执行者：zcode-batch-168-w1
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-019
- 上报时工作区 HEAD：d5f61a4d53b8c5cce0651d12a504867ba8d66e64

误报处置，无代码改动：被点名4条用例跑绿（4 pass/0 fail），实现（BUG-20261128-008 fix，2026-11-29合入）早于跑绿基线，窗口内唯一变更08e38f02为test:宿主迁移（REQ-20261130-002）；机制缺口已由BUG-20261201-011窗口实现核查覆盖。全量npm test 1269 pass/57 fail，与dev基线57条既有失败一致未扩大。引入来源：REQ-20261127-001

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T20:08:03.858Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-019 · d5f61a4d53b8c5cce0651d12a504867ba8d66e64 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261201-019/1796242083807-608a4e0d`。
