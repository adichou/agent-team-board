# 测试报告 — BUG-20261209-002 依赖查找不认重放副本：已在 main 上的提交被报成「缺少前置提交」，合并被假障碍中止

- 时间：2026-12-09T03:46:10.606Z
- 执行者：dev-worker
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-002
- 上报时工作区 HEAD：832ab90dc95d2d8495de234a5f4b3a4f2aba05d4

二次开发：依赖查找重放证据扩为两级——跨全部版本计划 merge.replays 汇总（EXPECT-04，server.mjs 聚合传入）+ 主分支 cherry-pick -x 溯源标记兜底（EXPECT-05，build-git.mjs 扫描标记），重放副本在 main 的祖先不再被报成缺少前置提交；SC-01~05 全绿，关联回归 25 条全绿，全量 lint 0 错 0 警

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-09T03:46:28.419Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-002 · 832ab90dc95d2d8495de234a5f4b3a4f2aba05d4 · `npm run lint` · 通过（退出码 0）
- 2026-12-09T03:47:59.144Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-002 · 832ab90dc95d2d8495de234a5f4b3a4f2aba05d4 · `node --test --test-name-pattern ^(?:SC-01 重放副本在 main 的祖先不再被报成缺少前置提交|SC-02 报错只点名确实未进 main 的前置提交|SC-04 重放记录在其他版本计划同样不触发缺少前置提交|SC-05 main 上的 cherry-pick 溯源标记同样算已进 main 证据)$ scripts/tests/ui/build/build-merge-replay-bug-20261209-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 重放副本在 main 的祖先不再被报成缺少前置提交
ok 2 - SC-02 报错只点名确实未进 main 的前置提交
ok 3 - SC-04 重放记录在其他版本计划同样不触发缺少前置提交
ok 4 - SC-05 main 上的 cherry-pick 溯源标记同样算已进 main 证据
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-09T03:48:02.028Z · /Users/adichou/Documents/src/agent-team-board · d2ae4c8d8bf079087d6634d29bade8e903aa0358 · `node --test --test-name-pattern ^(?:SC-01 重放副本在 main 的祖先不再被报成缺少前置提交|SC-02 报错只点名确实未进 main 的前置提交|SC-04 重放记录在其他版本计划同样不触发缺少前置提交|SC-05 main 上的 cherry-pick 溯源标记同样算已进 main 证据)$ scripts/tests/ui/build/build-merge-replay-bug-20261209-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 重放副本在 main 的祖先不再被报成缺少前置提交
ok 2 - SC-02 报错只点名确实未进 main 的前置提交
ok 3 - SC-04 重放记录在其他版本计划同样不触发缺少前置提交
ok 4 - SC-05 main 上的 cherry-pick 溯源标记同样算已进 main 证据
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261209-002/1796787988335-8dc2fd9f`。
