# 测试报告 — BUG-20261221-008 批量合回：前一条带回主仓的未提交根文档会挡住同批后续条目的合回

- 时间：2026-12-21T15:52:31.142Z
- 执行者：dev-23
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-008
- 上报时工作区 HEAD：600792fa5e10f0db6e8d2b8e0eabc66f9da6b14f

修复延迟合回回执 rootDocs 恒空的机制顺序缺陷：取数改为本单改动差集同一来源（自认领基点的分支最终差异 + 反向声明解析，去向判定与合回分组同规则：held 需未被普通提交撤回声明效力），batch.mjs 延迟合回分支补传 baseCommit。验证（工作区实测）：lint 0 错误 0 警告；9 例登记用例全绿（SC-01 含原红预期 6，两笔延迟合回回执 rootDocs 均记 dev-doc-group）；护栏全绿 worktree-lifecycle 69/69、worktree-cleanup-release 20/20。护栏外延核查发现既有测试装配缺口：mergeback-rerun-failed 与 doc-config-closeout SC-06 在条目工作区布局失败于 npm 依赖检查（先于断言与本单代码路径），主仓布局 5/5 绿，121/126 个 mock-agent 文件同影响，非本单行为回归，已登记 BUG-20261221-012 交人工排期。证据：runtime/dispatch/runs/run-20261221-1338/final-verify.log

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-21T16:25:53.288Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-008 · 52f95270dbdb6f915fde2ddb1d2d3d5ef68f6c4c · `npm run lint` · 通过（退出码 0）
- 2026-12-21T16:27:42.349Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-008 · 52f95270dbdb6f915fde2ddb1d2d3d5ef68f6c4c · `node --test --test-name-pattern ^(?:EXPECT-01 未声明根文档随收口进 dev 前一条合回不再挡后一条|EXPECT-02 声明暂不进 dev 的根文档带回主仓且回执点名|EXPECT-03 回执点名根文档改动的去向与承载提交)$ scripts/tests/bin/tasks/root-doc-default-closeout-bug-20261221-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - EXPECT-01 未声明根文档随收口进 dev 前一条合回不再挡后一条
ok 2 - EXPECT-02 声明暂不进 dev 的根文档带回主仓且回执点名
ok 3 - EXPECT-03 回执点名根文档改动的去向与承载提交
````

- 2026-12-21T16:27:43.139Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-008 · 52f95270dbdb6f915fde2ddb1d2d3d5ef68f6c4c · `node --test --test-name-pattern ^(?:SC-03 未声明根文档默认随收口进 dev，带目录分隔的登记项不生效)$ scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 未声明根文档默认随收口进 dev，带目录分隔的登记项不生效
````

- 2026-12-21T16:27:43.585Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-008 · 52f95270dbdb6f915fde2ddb1d2d3d5ef68f6c4c · `node --test --test-name-pattern ^(?:SC-07 已提交与未提交未声明的产品文档都随收口进 dev)$ scripts/tests/bin/agent/root-doc-closeout-req-20261216-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-07 已提交与未提交未声明的产品文档都随收口进 dev
````

- 2026-12-21T16:27:44.047Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-008 · 52f95270dbdb6f915fde2ddb1d2d3d5ef68f6c4c · `node --test --test-name-pattern ^(?:SC-08 根目录文档改动默认随收口进 dev)$ scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-08 根目录文档改动默认随收口进 dev
````

- 2026-12-21T16:27:44.466Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-008 · 52f95270dbdb6f915fde2ddb1d2d3d5ef68f6c4c · `node --test --test-name-pattern ^(?:EXPECT-04 执行规范写明根文档默认进 dev 与反向声明|EXPECT-04 收尾规则改写为带回仅限反向声明)$ scripts/tests/bin/commands/root-doc-default-docs-bug-20261221-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - EXPECT-04 执行规范写明根文档默认进 dev 与反向声明
ok 2 - EXPECT-04 收尾规则改写为带回仅限反向声明
````

- 2026-12-21T16:27:44.880Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-008 · 52f95270dbdb6f915fde2ddb1d2d3d5ef68f6c4c · `node --test --test-name-pattern ^(?:SC-02 写明根文档默认进 dev 与反向声明)$ scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 写明根文档默认进 dev 与反向声明
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-21T16:27:46.106Z · /Users/adichou/Documents/src/agent-team-board · 1579d56e799c1ac18f67fc2a6807ccc83767ea10 · `node --test --test-name-pattern ^(?:EXPECT-01 未声明根文档随收口进 dev 前一条合回不再挡后一条|EXPECT-02 声明暂不进 dev 的根文档带回主仓且回执点名|EXPECT-03 回执点名根文档改动的去向与承载提交)$ scripts/tests/bin/tasks/root-doc-default-closeout-bug-20261221-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - EXPECT-01 未声明根文档随收口进 dev 前一条合回不再挡后一条
ok 2 - EXPECT-02 声明暂不进 dev 的根文档带回主仓且回执点名
ok 3 - EXPECT-03 回执点名根文档改动的去向与承载提交
````

- 2026-12-21T16:27:47.383Z · /Users/adichou/Documents/src/agent-team-board · 1579d56e799c1ac18f67fc2a6807ccc83767ea10 · `node --test --test-name-pattern ^(?:SC-03 未声明根文档默认随收口进 dev，带目录分隔的登记项不生效)$ scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 未声明根文档默认随收口进 dev，带目录分隔的登记项不生效
````

- 2026-12-21T16:27:48.273Z · /Users/adichou/Documents/src/agent-team-board · 1579d56e799c1ac18f67fc2a6807ccc83767ea10 · `node --test --test-name-pattern ^(?:SC-07 已提交与未提交未声明的产品文档都随收口进 dev)$ scripts/tests/bin/agent/root-doc-closeout-req-20261216-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-07 已提交与未提交未声明的产品文档都随收口进 dev
````

- 2026-12-21T16:27:49.093Z · /Users/adichou/Documents/src/agent-team-board · 1579d56e799c1ac18f67fc2a6807ccc83767ea10 · `node --test --test-name-pattern ^(?:SC-08 根目录文档改动默认随收口进 dev)$ scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-08 根目录文档改动默认随收口进 dev
````

- 2026-12-21T16:27:49.917Z · /Users/adichou/Documents/src/agent-team-board · 1579d56e799c1ac18f67fc2a6807ccc83767ea10 · `node --test --test-name-pattern ^(?:EXPECT-04 执行规范写明根文档默认进 dev 与反向声明|EXPECT-04 收尾规则改写为带回仅限反向声明)$ scripts/tests/bin/commands/root-doc-default-docs-bug-20261221-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - EXPECT-04 执行规范写明根文档默认进 dev 与反向声明
ok 2 - EXPECT-04 收尾规则改写为带回仅限反向声明
````

- 2026-12-21T16:27:51.532Z · /Users/adichou/Documents/src/agent-team-board · 1579d56e799c1ac18f67fc2a6807ccc83767ea10 · `node --test --test-name-pattern ^(?:SC-02 写明根文档默认进 dev 与反向声明)$ scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 写明根文档默认进 dev 与反向声明
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261221-008/1797870353073-9bb924fc`。
