# 测试报告 — BUG-20261216-014 全量测试红灯：性能门禁用例按路径引用已随 REQ-20261215-004 删除的测试文件

- 时间：2026-12-16T18:49:16.422Z
- 执行者：dev-conflict-1
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-014
- 上报时工作区 HEAD：3a625d036b8b4b1e251bcdd9ca36a58ff4a82530

合回冲突已解决：dev 已合入 BUG-20261216-015 G3，对同一门禁文件同样删除 SC-1，两侧改动逐字节等价（仅文件头注释措辞差异，SC-2 用例代码完全一致），按收口约定取 dev 已合入版本完成 merge 提交 747ea55f8。冲突解决后重跑验证通过：npm run lint 0 错 0 警；门禁文件整体通过（仅剩 SC-2）；存活目标 batch-commit-retire.test.mjs 4/4 通过；被删文件无残留引用。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T18:57:43.151Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-014 · 3a625d036b8b4b1e251bcdd9ca36a58ff4a82530 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261216-014/1797447463101-4defa60a`。
