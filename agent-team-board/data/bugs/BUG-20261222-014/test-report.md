# 测试报告 — BUG-20261222-014 已合回条目的清理重试：主仓同一文件被后续改动后，未提交根文档永久无法带回，自动重试全部失败

- 时间：2026-12-23T07:27:19.837Z
- 执行者：dev-atb-36
- 测试框架：node:test 原生测试（黑盒 CLI 用例）+ eslint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-014
- 上报时工作区 HEAD：0e9730ce0e24b3942fb6640d5a3e9808adf97678

按分析第三轮裁决（BUG-20261222-015 后 returned 组收窄）复核：第一轮实现（f_restoreCleanupFiles 三方合并带回解析 + node-diff3 4.0.0 + 孪生体同步）无需重做，分析侧重写的 returned 组夹具逐条核对为真实产物断言非空转。npm run lint 0 错 0 警；本单关联用例 cleanup-merge-retry-bug-20261222-014 4/4 绿（SC-01 续写受理放行、SC-02 合并写回未提交、SC-03 冲突指引与人工受理备份、SC-04 删除保留主仓点名）；影响表既有用例 126 例全绿（006 既有 4 红已随 BUG-20261222-004 修复在 dev 转绿，非本单回归）。引入来源 REQ-20261125-005。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-23T11:35:00.022Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-014 · 835b327909ec36c1ea7cfef4ca4cce88e1e7c4d9 · `npm run lint` · 通过（退出码 0）
- 2026-12-23T11:37:16.357Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-014 · 835b327909ec36c1ea7cfef4ca4cce88e1e7c4d9 · `node --test --test-name-pattern ^(?:SC-01 主仓续写后重试按合并受理放行并完成清理|SC-02 不相交改写后重试把干净合并结果写回主仓|SC-03 冲突失败给可操作指引且人工合并后重试收敛|SC-04 删除遇主仓被改时保留主仓内容并明确透出)$ scripts/tests/bin/agent/cleanup-merge-retry-bug-20261222-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 主仓续写后重试按合并受理放行并完成清理
ok 2 - SC-02 不相交改写后重试把干净合并结果写回主仓
ok 3 - SC-03 冲突失败给可操作指引且人工合并后重试收敛
ok 4 - SC-04 删除遇主仓被改时保留主仓内容并明确透出
````


## 合回后复验

- 2026-12-23T11:37:17.952Z · /Users/adichou/Documents/src/agent-team-board · fd4989b887dbba1aaa87db885cc1b59d4614d617 · `npm install` · 通过（退出码 0）

- 2026-12-23T11:37:18.983Z · /Users/adichou/Documents/src/agent-team-board · fd4989b887dbba1aaa87db885cc1b59d4614d617 · `node --test --test-name-pattern ^(?:SC-01 主仓续写后重试按合并受理放行并完成清理|SC-02 不相交改写后重试把干净合并结果写回主仓|SC-03 冲突失败给可操作指引且人工合并后重试收敛|SC-04 删除遇主仓被改时保留主仓内容并明确透出)$ scripts/tests/bin/agent/cleanup-merge-retry-bug-20261222-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 主仓续写后重试按合并受理放行并完成清理
ok 2 - SC-02 不相交改写后重试把干净合并结果写回主仓
ok 3 - SC-03 冲突失败给可操作指引且人工合并后重试收敛
ok 4 - SC-04 删除遇主仓被改时保留主仓内容并明确透出
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261222-014/1798025699726-ae1a8013`。
