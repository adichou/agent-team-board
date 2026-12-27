# 测试报告 — BUG-20261227-001 dev 根目录残留误提交的 Swift 探测夹具 tmp-probe-pkg/（无任何代码引用，将随 2.0.3 进入源码历史）

- 时间：2026-12-27T03:15:47.615Z
- 执行者：agent-team-board-BUG-20261227-001
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261227-001
- 上报时工作区 HEAD：a2e1c9a1c00775afbf28bde7f9c902d670dc6aca

删除 dev 根残留误提交的 Swift 探测夹具 tmp-probe-pkg/ 共 3 个文件（Package.swift、Tests/Library/LiteUITests/ 两个样例），引入来源 BUG-20261222-012 收口提交 d4fe8a391 误带入。SC-01 由红转绿（1 例通过），npm run lint 0 错 0 警。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-27T03:17:04.868Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261227-001 · a2e1c9a1c00775afbf28bde7f9c902d670dc6aca · `npm run lint` · 通过（退出码 0）
- 2026-12-27T03:19:22.559Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261227-001 · a2e1c9a1c00775afbf28bde7f9c902d670dc6aca · `node --test --test-name-pattern ^(?:SC-01 检出仓库根不再残留 Swift 探测夹具 tmp-probe-pkg/)$ scripts/tests/config/package-bug-20261227-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 检出仓库根不再残留 Swift 探测夹具 tmp-probe-pkg/
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-27T03:19:23.476Z · /Users/adichou/Documents/src/agent-team-board · 49073043c655c28a52e99e8d1850214daa31b2bd · `node --test --test-name-pattern ^(?:SC-01 检出仓库根不再残留 Swift 探测夹具 tmp-probe-pkg/)$ scripts/tests/config/package-bug-20261227-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 检出仓库根不再残留 Swift 探测夹具 tmp-probe-pkg/
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261227-001/1798341424763-9e75a803`。
