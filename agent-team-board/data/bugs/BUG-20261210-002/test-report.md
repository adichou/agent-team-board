# 测试报告 — BUG-20261210-002 条目退回停放后重新认领沿用过期的起点提交，用例保护把随 dev 同步带入的删除误判为本单删除

- 时间：2026-12-11T00:32:07.411Z
- 执行者：dev-loop
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261210-002
- 上报时工作区 HEAD：081d70908e77ffb6a2f46fea8fb93664fbfd32c1

修复重新认领沿用过期起点提交：复用路径更新 baseCommit 为当次目标分支最新提交、重建路径不再沿用旧值；保护判定未动。引入来源 REQ-20261125-005、BUG-20261129-002（均经 atb list 核验）。关联用例 3 例红灯转绿，lint 0 错 0 警，相邻保护语义 87 例回归通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-11T00:33:42.166Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261210-002 · 081d70908e77ffb6a2f46fea8fb93664fbfd32c1 · `npm run lint` · 通过（退出码 0）
- 2026-12-11T00:35:16.199Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261210-002 · 081d70908e77ffb6a2f46fea8fb93664fbfd32c1 · `node --test --test-name-pattern ^(?:SC-01 重新认领复用工作区时起点提交更新为当次 dev 最新提交|SC-02 重新认领后随 dev 删除的迟生用例文件不拦下回执|SC-03 工作区目录重建时起点提交更新为当次 dev 最新提交)$ scripts/tests/bin/agent/worktree-basecommit-reclaim-bug-20261210-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 重新认领复用工作区时起点提交更新为当次 dev 最新提交
ok 2 - SC-02 重新认领后随 dev 删除的迟生用例文件不拦下回执
ok 3 - SC-03 工作区目录重建时起点提交更新为当次 dev 最新提交
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-11T00:35:17.342Z · /Users/adichou/Documents/src/agent-team-board · 15634c5f989a4107366bf809e7834b8c9cb5530f · `node --test --test-name-pattern ^(?:SC-01 重新认领复用工作区时起点提交更新为当次 dev 最新提交|SC-02 重新认领后随 dev 删除的迟生用例文件不拦下回执|SC-03 工作区目录重建时起点提交更新为当次 dev 最新提交)$ scripts/tests/bin/agent/worktree-basecommit-reclaim-bug-20261210-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 重新认领复用工作区时起点提交更新为当次 dev 最新提交
ok 2 - SC-02 重新认领后随 dev 删除的迟生用例文件不拦下回执
ok 3 - SC-03 工作区目录重建时起点提交更新为当次 dev 最新提交
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261210-002/1796949222103-86800ed7`。
