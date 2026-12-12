# 测试报告 — BUG-20261212-003 界面用例 SC-MR-01 稳定失败：手动运行 triggerAt 比受理时刻晚 1 秒

- 时间：2026-12-12T18:28:54.212Z
- 执行者：zcode-dev-1213-03
- 测试框架：node --test（关联文件复跑×5）+ npm run lint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-003
- 上报时工作区 HEAD：f36f5b7dce22e496f621c23e86be1532a19aed87

与BUG-20261211-010重复登记：SC-MR-01断言修订已随该单合入dev（11508425，口径经人工确认）。认领同步合并冲突取dev版收口（不用停放版覆盖已确认用例），源码净差异为零。引入来源BUG-20261211-008。核验：关联文件5次复跑均10/10退出码0（不随装配拍数漂移），npm run lint 0错0警。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-12T18:34:35.636Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-003 · a0f1ba71ec2a66495576a85b454ab05894e038bb · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261212-003/1797100475592-48f8d9f3`。
