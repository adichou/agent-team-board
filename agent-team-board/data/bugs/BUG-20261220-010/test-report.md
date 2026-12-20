# 测试报告 — BUG-20261220-010 复制分析提示词移到添加文件按钮左边

- 时间：2026-12-20T18:19:43.661Z
- 执行者：sess_subagent_agent_c7e49666-f4fe-46e3-aa90-7008d1346939
- 测试框架：未填写

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-010
- 上报时工作区 HEAD：7067ef040fc68bc7afa9773b07bb3095e84fb804

（未填写）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-20T19:06:37.197Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-010 · d6af73d6ad2bc3cd97592220630518c3dd8bbbec · `npm run lint` · 通过（退出码 0）
- 2026-12-20T19:08:36.377Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-010 · d6af73d6ad2bc3cd97592220630518c3dd8bbbec · `node --test --test-name-pattern ^(?:SC-01 复制分析提示词按钮在添加文件按钮左边)$ scripts/tests/ui/build/release-diff-prompt-order-bug-20261220-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 复制分析提示词按钮在添加文件按钮左边
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-20T19:08:38.476Z · /Users/adichou/Documents/src/agent-team-board · e983bdeac07416efc69cd14a0f85267606761f8c · `node --test --test-name-pattern ^(?:SC-01 复制分析提示词按钮在添加文件按钮左边)$ scripts/tests/ui/build/release-diff-prompt-order-bug-20261220-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 复制分析提示词按钮在添加文件按钮左边
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261220-010/1797793597046-8a30b202`。
