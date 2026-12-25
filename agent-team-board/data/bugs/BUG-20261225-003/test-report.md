# 测试报告 — BUG-20261225-003 Swift 编译失败的合回拒绝原因不再包含编译错误输出，SC-06 断言 ATB-SAMPLE-COMPILE-ERROR 失败

- 时间：2026-12-25T04:45:21.424Z
- 执行者：worker-k7d2
- 测试框架：node:test + eslint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-003
- 上报时工作区 HEAD：9a1b968846d9144cb215cd5f61aee858d692400f

根因两层：5e349a04c（BUG-20261224-007）聚合渲染不再附原始输出尾巴；分类层行首 error: 词形认不出真实 swiftc「文件路径:行:列: error:」中位词形与样例标记。修复：lintest-info 分类放宽诊断词形（零匹配输出无 error:/warning: 不受影响）；worktree-verification 聚合分组按既有口径附受限输出尾巴（筛选零匹配组除外，标识仍只列一次），渲染空间优先级全文→标识清单+裁剪尾巴→计数头。验证：本单 2 例转绿，回归 4 文件 26 例全绿（含 SC-06 两阶段），npm run lint 退出码 0。引入来源 BUG-20261224-007

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-25T04:51:28.830Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-003 · 7a7d6265f572bf30379d279dea3ba9133ec6e8ef · `npm run lint` · 通过（退出码 0）
- 2026-12-25T04:53:21.660Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-003 · 7a7d6265f572bf30379d279dea3ba9133ec6e8ef · `node --test --test-name-pattern ^(?:SC-01 编译失败被拒原因分类编译失败且含编译错误输出|SC-02 断言失败被拒原因保留用例名与断言错误详情)$ scripts/tests/bin/tasks/swift-closeout-bug-20261225-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 编译失败被拒原因分类编译失败且含编译错误输出
ok 2 - SC-02 断言失败被拒原因保留用例名与断言错误详情
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-25T04:53:23.107Z · /Users/adichou/Documents/src/agent-team-board · 77200b8b0aecc282fcf6470e3280df5cd0a9b515 · `node --test --test-name-pattern ^(?:SC-01 编译失败被拒原因分类编译失败且含编译错误输出|SC-02 断言失败被拒原因保留用例名与断言错误详情)$ scripts/tests/bin/tasks/swift-closeout-bug-20261225-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 编译失败被拒原因分类编译失败且含编译错误输出
ok 2 - SC-02 断言失败被拒原因保留用例名与断言错误详情
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261225-003/1798174288693-602d9b5c`。
