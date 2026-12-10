# 测试报告 — BUG-20261201-001 删除 hooks 目录下的 claud.josn

- 时间：2026-12-01T09:46:41.461Z
- 执行者：zcode-batch-20261201-165-7
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-001
- 上报时工作区 HEAD：452f7fe2d3b2cb578cbc83e8230c25303461a3eb

复核：hooks/claude.json 与 Claude 清单 hooks 字段已在条目分支删除（104b4ff7）；npm run lint 退出码 0；关联用例 27 过 0 败；未测覆盖率

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-01T10:02:54.332Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-001 · 051463737e4324570795218410c84058b7de1f03 · `npm run lint` · 通过（退出码 0）
- 2026-12-01T10:03:47.433Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-001 · 051463737e4324570795218410c84058b7de1f03 · `node --test --test-name-pattern ^(?:SC-CLAUDE-01 发行包移除 Claude 专用写入守卫)$ scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-CLAUDE-01 发行包移除 Claude 专用写入守卫
(node:13863) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-01T10:03:48.069Z · /Users/adichou/Documents/src/agent-team-board · 8beac9a9d5d7d0e034a822e2b814c5d268dd6c82 · `node --test --test-name-pattern ^(?:SC-CLAUDE-01 发行包移除 Claude 专用写入守卫)$ scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-CLAUDE-01 发行包移除 Claude 专用写入守卫
(node:13916) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261201-001/1796119374266-cb114c95`。
