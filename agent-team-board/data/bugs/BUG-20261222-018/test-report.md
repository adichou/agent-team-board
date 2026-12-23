# 测试报告 — BUG-20261222-018 既有依赖库调试用例在条目工作区布局下无法装配测试环境（fs 排除缺 i_dependencyExcludeRoots）

- 时间：2026-12-23T10:55:36.011Z
- 执行者：bug-20261222-018
- 测试框架：node-test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-018
- 上报时工作区 HEAD：f8b20be21c67274546c62b8cd25070a91543e54f

修复：本单样本与受影响 5 个依赖库调试用例文件的 fs.t_mock 自建排除清单各接线共享助手 i_dependencyExcludeRoots()（样本按分析修订把世界装配移出用例体改为文件内 f_world helper，断言与预期不变），条目工作区布局下存放根依赖链接不再被内存卷遮住。引入来源：BUG-20261221-012（确立工作区依赖布局语义并引入该助手，但未点名这批自建清单文件）。验证：工作区 npm run lint 0 错误 0 警告；条目工作区布局 6 文件 20/20 全绿；主仓布局对照 19/19 全绿；护栏 mock-agent-worktree-bug-20261221-012 1/1 通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-23T11:02:54.010Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-018 · 3105aa530f9b496fa033f55ec771f35a95451c8e · `npm run lint` · 通过（退出码 0）
- 2026-12-23T11:05:50.921Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-018 · 3105aa530f9b496fa033f55ec771f35a95451c8e · `node --test --test-name-pattern ^(?:SC-01 条目工作区布局下依赖调试世界可装配并执行命令)$ scripts/tests/bin/tasks/dep-debug-world-worktree-bug-20261222-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 条目工作区布局下依赖调试世界可装配并执行命令
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-23T11:05:52.091Z · /Users/adichou/Documents/src/agent-team-board · 75c2da303be1bca11f16fed98e67b088246cc4aa · `node --test --test-name-pattern ^(?:SC-01 条目工作区布局下依赖调试世界可装配并执行命令)$ scripts/tests/bin/tasks/dep-debug-world-worktree-bug-20261222-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 条目工作区布局下依赖调试世界可装配并执行命令
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261222-018/1798023773600-745614a3`。
