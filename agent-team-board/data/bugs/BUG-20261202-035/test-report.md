# 测试报告 — BUG-20261202-035 定时任务变异测试会漏报：别的单修订过的用例文件因单号对不上被整份跳过，不再复验

- 时间：2026-12-02T23:22:43.254Z
- 执行者：zcode-batch-168-w2
- 测试框架：node:test + litenvi-node（lite-board + 内存 Git + node --test TAP 桩，经 POST /api/cron-tasks 完整 cron 链路）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-035
- 上报时工作区 HEAD：f51baa2c3b523d44c5c9a9674fc812d595336455

修复窗口实现核查漏报（scripts/lib/cron-tasks.mjs）：①过滤口径从「文件名单号 === 实现提交单号」改为「窗口内存在任何实现提交（feat/fix，不限单号）即不复验跳过」——跨单号修订（实现 REQ-A 顺手改 BUG-B 用例文件）不再被整份跳过；②f_implItemIdOfCommit 的实现路径从「scripts/ 下非测试源码」放宽为「scripts/tests/ 之外的任何路径」（hooks/、package.json、根配置都算）；③窗口内只有 test:/doc: 提交时维持按单号整份跳过护栏（EXPECT-03），其余判定与提单机制不变（EXPECT-04）。TDD：本单 3 例先红后绿（SC-W01 跨单号复验 / SC-W02 hooks 实现计入 / SC-W03 test-only 护栏保持绿）；关联回归 REQ-20261127-001 全套（含 SC-FP-01/02、SC-TP-01、SC-SH-01）与 BUG-20261202-008/010/014 共 20 例全绿；eslint 0 错 0 警。litenvi 开启按例执行关联用例，未跑全量。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T23:22:46.260Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-035 · f51baa2c3b523d44c5c9a9674fc812d595336455 · `npm run lint` · 通过（退出码 0）
- 2026-12-02T23:23:47.340Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-035 · f51baa2c3b523d44c5c9a9674fc812d595336455 · `node --test --test-name-pattern ^(?:SC-W01 窗口内其它单的实现提交修订本单用例文件时仍复验|SC-W02 实现只改 scripts 之外时也计入窗口实现提交)$ scripts/tests/ui/tasks/cron-mutation-window-bug-20261202-035.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-W01 窗口内其它单的实现提交修订本单用例文件时仍复验
ok 2 - SC-W02 实现只改 scripts 之外时也计入窗口实现提交
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-02T23:23:49.307Z · /Users/adichou/Documents/src/agent-team-board · ed7f9163184f08efe1888c0f612e3822c46040fd · `node --test --test-name-pattern ^(?:SC-W01 窗口内其它单的实现提交修订本单用例文件时仍复验|SC-W02 实现只改 scripts 之外时也计入窗口实现提交)$ scripts/tests/ui/tasks/cron-mutation-window-bug-20261202-035.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-W01 窗口内其它单的实现提交修订本单用例文件时仍复验
ok 2 - SC-W02 实现只改 scripts 之外时也计入窗口实现提交
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-035/1796253766204-105cb2ef`。
