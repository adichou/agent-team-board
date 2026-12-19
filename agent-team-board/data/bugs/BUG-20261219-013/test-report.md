# 测试报告 — BUG-20261219-013 看板服务事件循环被同步 Git 查询与高频轮询长时间阻塞，机器高负载时条目详情「加载中…」卡住数秒到数十秒

- 时间：2026-12-19T16:30:06.857Z
- 执行者：sess_subagent_agent_a960fe29-f020-42ee-89fa-8f666c895af6
- 测试框架：node:test + playwright（litenvi-node）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-013
- 上报时工作区 HEAD：fe6ac465799a68b7a941d526949a1c3504756d0d

修复提交状态索引阻塞事件循环：/api/commit/item-status 换异步缓存版索引（i_itemCommitStatusIndexAsync，HEAD 变化失效 + 60 秒有效期兜底 + 在途去重，命中零 git log），git 扫描走异步子进程、失败降级仅账本聚合并在 perf.log 写 kind:degrade 留痕；删除原同步全量 git log 版。lint 通过；本单 2 条关联用例单跑 3 次全绿、与受影响既有用例 perf-cmd-log 并行 7 条全绿，既有用例无需修订。引入来源 REQ-20260911-009。run-20261220-1282

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-19T16:43:19.736Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-013 · fca2d45c82b275ba7c04d531fe72afbba6fad344 · `npm run lint` · 通过（退出码 0）
- 2026-12-19T16:44:51.194Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-013 · fca2d45c82b275ba7c04d531fe72afbba6fad344 · `node --test --test-name-pattern ^(?:testCommitStatusIndexNotRerunPerRequestWhilePolling|testCommitStatusGitQueryRunsOffEventLoopBehindAsyncGate)$ scripts/tests/ui/tasks/board-loop-block-bug-20261219-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - testCommitStatusIndexNotRerunPerRequestWhilePolling
ok 2 - testCommitStatusGitQueryRunsOffEventLoopBehindAsyncGate
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-19T16:44:58.012Z · /Users/adichou/Documents/src/agent-team-board · 3a018c92485d948df575c5755a1b8d5d65a71be6 · `node --test --test-name-pattern ^(?:testCommitStatusIndexNotRerunPerRequestWhilePolling|testCommitStatusGitQueryRunsOffEventLoopBehindAsyncGate)$ scripts/tests/ui/tasks/board-loop-block-bug-20261219-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - testCommitStatusIndexNotRerunPerRequestWhilePolling
ok 2 - testCommitStatusGitQueryRunsOffEventLoopBehindAsyncGate
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261219-013/1797698599609-fb363bef`。
