# 测试报告 — BUG-20261220-019 BUG-20261219-013 的用例跑在极小数据上，未覆盖大背景下的轮询开销与逐提交调用

- 时间：2026-12-21T14:55:43.737Z
- 执行者：dev-11
- 测试框架：Node.js（node:test + litenvi-node 内存世界 + Playwright 真实开板）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-019
- 上报时工作区 HEAD：bac5188173fa067a94f9bf399a96343405edc4f4

实现失效重建限频预算：主轮询取数带 poll=1 标记，服务端对后台请求在距上次重建 15 秒内的 HEAD 失效直接复用既有索引（连续失效从每拍全量重扫降为 15 秒至多一次），用户主动刷新（切档立即拉取/重试/详情展开）即时重建不变。红灯用例转绿（连续 3 拍失效全量 log 增量 0 ≤ 预算 1），BUG-20261219-013 两条既有用例同绿，npm run lint 0 错误 0 警告。敏感性验证：临时注入逐提交 merge-base 形态后护栏断言变红（10 提交窗口 13 次 vs 1000 提交窗口 1006 次）后还原复绿。稳定性复核：单跑 3 连绿（15.8s/16.9s/17.6s）+ 与同族文件并行绿。增量扫描方案不可行已记录 design.md（litenvi 假 git rev-list 无 --format/范围支持，且非 log 扫描无法被 013 异步闸门用例扣住）。引入来源：BUG-20261219-013（其配套用例跑在 1 条目约 2 提交的极小仓库上，未覆盖连续失效与大仓库开销）。同步更新该单 README 豁免说明（验收第 5 项）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-21T16:11:46.857Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-019 · ab060557e799be579bceb758adaf7b758cb30ca1 · `npm run lint` · 通过（退出码 0）
- 2026-12-21T16:13:37.497Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-019 · ab060557e799be579bceb758adaf7b758cb30ca1 · `node --test --test-name-pattern ^(?:testCommitScanBudgetUnderLargeBoard)$ scripts/tests/ui/tasks/board-commit-scan-budget-bug-20261220-019.test.mjs` · 通过（退出码 0）

````text
ok 1 - testCommitScanBudgetUnderLargeBoard
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-21T16:13:56.209Z · /Users/adichou/Documents/src/agent-team-board · ec8be8eb98f21b1c75ccede143622ac72b3eb0be · `node --test --test-name-pattern ^(?:testCommitScanBudgetUnderLargeBoard)$ scripts/tests/ui/tasks/board-commit-scan-budget-bug-20261220-019.test.mjs` · 通过（退出码 0）

````text
ok 1 - testCommitScanBudgetUnderLargeBoard
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261220-019/1797869362302-c6336eb0`。
