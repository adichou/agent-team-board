# 测试报告 — BUG-20261203-006 合回整理提交时漏掉业务组：实现留在工作区没进 dev，合回前验证通过、合回后复验必败且无报错

- 时间：2026-12-04T12:42:59.053Z
- 执行者：BUG-20261203-006-r3
- 测试框架：node:test（Node 内置测试运行器）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-006
- 上报时工作区 HEAD：fe91a84c7cbe069af6b0e4965e39195a67149eae

新增 EXPECT-02 用例（整理后遗留根发布文档与退回文件不拦截合回）由红转绿，EXPECT-01（整理后仍有未提交业务文件时停止合回）与回归约束 REQ-20261125-005 SC-08 保持绿，lint 通过；整文件其余失败均为 batch create 夹具既有失败（REQ-20261201-012 批次机制移除所致，dev 上同码同败，非本单引入）。引入来源：仍未定位到单一引入单，整理提交逻辑随 REQ-20261125-005（提交 882e8bd6）引入独立工作区合回机制即有，原始漏提触发条件留档待确认，归因不编造。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-04T12:43:01.129Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-006 · fe91a84c7cbe069af6b0e4965e39195a67149eae · `npm run lint` · 通过（退出码 0）
- 2026-12-04T12:44:41.052Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-006 · fe91a84c7cbe069af6b0e4965e39195a67149eae · `node --test --test-name-pattern ^(?:BUG-20261203-006 整理后仍有未提交业务文件时停止合回|BUG-20261203-006 整理后遗留根发布文档与退回文件不拦截合回)$ scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - BUG-20261203-006 整理后仍有未提交业务文件时停止合回
ok 2 - BUG-20261203-006 整理后遗留根发布文档与退回文件不拦截合回
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-04T12:44:42.678Z · /Users/adichou/Documents/src/agent-team-board · 6cb80904e964822478ed2930090b2302c67a35a2 · `node --test --test-name-pattern ^(?:BUG-20261203-006 整理后仍有未提交业务文件时停止合回|BUG-20261203-006 整理后遗留根发布文档与退回文件不拦截合回)$ scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - BUG-20261203-006 整理后仍有未提交业务文件时停止合回
ok 2 - BUG-20261203-006 整理后遗留根发布文档与退回文件不拦截合回
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261203-006/1796388181014-0f10ea94`。
