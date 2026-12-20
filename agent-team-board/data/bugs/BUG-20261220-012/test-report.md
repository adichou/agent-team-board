# 测试报告 — BUG-20261220-012 发布模块中的清单对比的添加文件到清单功能，每次选择一个文件都自动滚动到第一个文件，请修复

- 时间：2026-12-20T18:22:47.245Z
- 执行者：sess_subagent_agent_47afe38b-5270-44fa-a8ef-e8b38e5fba10
- 测试框架：未填写

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-012
- 上报时工作区 HEAD：6f30f5acc8cf1c4e460c8bf0646aee4e8ef4a2de

（未填写）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-20T19:08:43.356Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-012 · 3adfddfcc224095d7c1583eec0e9ceb6144cf44b · `npm run lint` · 通过（退出码 0）
- 2026-12-20T19:10:44.768Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-012 · 3adfddfcc224095d7c1583eec0e9ceb6144cf44b · `node --test --test-name-pattern ^(?:SC-01 勾选候选后面板列表不跳顶)$ scripts/tests/ui/build/release-diff-add-scroll-bug-20261220-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 勾选候选后面板列表不跳顶
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-20T19:10:48.202Z · /Users/adichou/Documents/src/agent-team-board · 6ea2c66ce1922fd0ee6274f0b62fdea4d76ee70e · `node --test --test-name-pattern ^(?:SC-01 勾选候选后面板列表不跳顶)$ scripts/tests/ui/build/release-diff-add-scroll-bug-20261220-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 勾选候选后面板列表不跳顶
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261220-012/1797793723197-2f7f9e2e`。
