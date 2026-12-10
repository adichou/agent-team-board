# 测试报告 — BUG-20261128-007 条目退回已计划后重新认领，用例对照基准不随 dev 更新，别的条目合入的用例改动被误判为本单改了用例

- 时间：2026-11-28T16:25:45.590Z
- 执行者：zcode-batch-142-9
- 测试框架：Node.js / litenvi-node
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-007
- 上报时工作区 HEAD：112dd1cd44cd6d535f6761bc27027ac8da3df223

重新认领时仅更新由目标分支同步带入的受保护测试文件版本，继续拦截本单改动。lint 通过，关联 15 项通过；扩大核查的 10 项既有失败已用修复前源码复现。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T16:25:57.359Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-007 · 112dd1cd44cd6d535f6761bc27027ac8da3df223 · `npm run lint` · 通过（退出码 0）
- 2026-11-28T16:26:05.374Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-007 · 112dd1cd44cd6d535f6761bc27027ac8da3df223 · `node --test --test-name-pattern ^(?:SC-01 退回后重新认领不把 dev 带入的用例改动算作本单改动|SC-03 重新认领后以 dev 版本作为受保护的对照版本|SC-02 dev 带入的改动与本单改动并存时只拦本单改动)$ scripts/tests/bin/agent/requeue-baseline-bug-20261128-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 退回后重新认领不把 dev 带入的用例改动算作本单改动
ok 2 - SC-02 dev 带入的改动与本单改动并存时只拦本单改动
ok 3 - SC-03 重新认领后以 dev 版本作为受保护的对照版本
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-28T16:26:06.069Z · /Users/adichou/Documents/src/agent-team-board · 052e211be1bcfd7e5fb7d86eb13955ccc5df3888 · `node --test --test-name-pattern ^(?:SC-01 退回后重新认领不把 dev 带入的用例改动算作本单改动|SC-03 重新认领后以 dev 版本作为受保护的对照版本|SC-02 dev 带入的改动与本单改动并存时只拦本单改动)$ scripts/tests/bin/agent/requeue-baseline-bug-20261128-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 退回后重新认领不把 dev 带入的用例改动算作本单改动
ok 2 - SC-02 dev 带入的改动与本单改动并存时只拦本单改动
ok 3 - SC-03 重新认领后以 dev 版本作为受保护的对照版本
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261128-007/1795883157290-bfa1ba34`。
