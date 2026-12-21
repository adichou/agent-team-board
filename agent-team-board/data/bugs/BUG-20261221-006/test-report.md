# 测试报告 — BUG-20261221-006 未提交的根第一层文档删除要等复验通过才带回主仓，而复验正等这次删除，条目卡在已合回复验失败

- 时间：2026-12-21T14:02:59.292Z
- 执行者：dev-4
- 测试框架：Node.js（node:test + litenvi-node）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-006
- 上报时工作区 HEAD：8f2c8c32b96ae8b3ffe4832f897fb5ba80df75c6

按方案 A 修复：f_retryWorktreeCleanup 与 f_retryWorktreeCleanupAsync（两体同步维护）把 f_restoreCleanupFiles 从复验通过之后提前到合回后复验开始之前执行（复验块后原调用点删除），复验读到带回后的主仓状态；指纹核对幂等、复验失败不回滚，根文档删除仍不进 dev 提交。引入来源：REQ-20260923-002。验证：npm run lint 通过；本单用例 4/4 通过（实现前 0/4 红灯）；用例影响清单同入口既有用例 115/115 通过无回归。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-21T15:59:53.799Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-006 · 567a3f0da0f680a1298b416f2ce37d7fd8d3db97 · `npm run lint` · 通过（退出码 0）
- 2026-12-21T16:01:57.599Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-006 · 567a3f0da0f680a1298b416f2ce37d7fd8d3db97 · `node --test --test-name-pattern ^(?:SC-01 复验前带回删除，收口一次完成|SC-02 复验失败时带回的差异保留在主仓不回滚|SC-03 重试收口幂等带回后复验通过并完成清理|SC-04 dev 前进后在当前 dev 上重新复验通过并完成清理)$ scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 复验前带回删除，收口一次完成
ok 2 - SC-02 复验失败时带回的差异保留在主仓不回滚
ok 3 - SC-03 重试收口幂等带回后复验通过并完成清理
ok 4 - SC-04 dev 前进后在当前 dev 上重新复验通过并完成清理
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-21T16:01:58.903Z · /Users/adichou/Documents/src/agent-team-board · 4d3419ea68ef98e025f621e385f758c04641c914 · `node --test --test-name-pattern ^(?:SC-01 复验前带回删除，收口一次完成|SC-02 复验失败时带回的差异保留在主仓不回滚|SC-03 重试收口幂等带回后复验通过并完成清理|SC-04 dev 前进后在当前 dev 上重新复验通过并完成清理)$ scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 复验前带回删除，收口一次完成
ok 2 - SC-02 复验失败时带回的差异保留在主仓不回滚
ok 3 - SC-03 重试收口幂等带回后复验通过并完成清理
ok 4 - SC-04 dev 前进后在当前 dev 上重新复验通过并完成清理
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261221-006/1797868793662-ab7ea958`。
