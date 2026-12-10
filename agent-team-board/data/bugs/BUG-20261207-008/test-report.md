# 测试报告 — BUG-20261207-008 审查发布文档弹窗：「通过审核」等待期间按钮无处理中状态，失败原因不留在按钮旁，看起来像点不动

- 时间：2026-12-07T18:00:32.248Z
- 执行者：zcode-dev-w4
- 测试框架：Node.js (node:test + Playwright UI)

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-008
- 上报时工作区 HEAD：687d1cb560ab6568b86c084b7e78d36fc59dbd2a

审核互斥改按文件粒度（busyFiles），点击即「审核中…」禁用；失败原因留按钮旁 data-review-error，可直接重试。i18n 补「审核中…」词条 + 红色小字样式。引入来源：REQ-20260921-008（atb list 核验）。红灯 3 例转绿，build-docs 21 例回归通过，lint 0 警告。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-07T18:00:35.507Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-008 · 687d1cb560ab6568b86c084b7e78d36fc59dbd2a · `npm run lint` · 通过（退出码 0）
- 2026-12-07T18:01:57.684Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-008 · 687d1cb560ab6568b86c084b7e78d36fc59dbd2a · `node --test --test-name-pattern ^(?:testReviewApproveBusyStateWhileRequestInFlight|testOtherColumnNotBlockedWhileOneReviewInFlight|testReviewFailureReasonStaysBesideButtonAndRetry)$ scripts/tests/ui/build/build-review-approve-busy-bug-20261207-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - testReviewApproveBusyStateWhileRequestInFlight
ok 2 - testOtherColumnNotBlockedWhileOneReviewInFlight
ok 3 - testReviewFailureReasonStaysBesideButtonAndRetry
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-07T18:02:04.316Z · /Users/adichou/Documents/src/agent-team-board · f44ecdef0abfded57bde7881914b5abf8f8d2308 · `node --test --test-name-pattern ^(?:testReviewApproveBusyStateWhileRequestInFlight|testOtherColumnNotBlockedWhileOneReviewInFlight|testReviewFailureReasonStaysBesideButtonAndRetry)$ scripts/tests/ui/build/build-review-approve-busy-bug-20261207-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - testReviewApproveBusyStateWhileRequestInFlight
ok 2 - testOtherColumnNotBlockedWhileOneReviewInFlight
ok 3 - testReviewFailureReasonStaysBesideButtonAndRetry
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261207-008/1796666435452-36f79830`。
