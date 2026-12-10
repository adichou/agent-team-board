# 测试报告 — BUG-20261203-005 看板偶发长时间停在加载中：先加慢请求与阻塞日志，同步 Git 命令按证据改异步

- 时间：2026-12-03T15:09:34.603Z
- 执行者：BUG-20261203-005-r2
- 测试框架：未填写

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-005
- 上报时工作区 HEAD：b0a88c840839b2a4e5eb9213f9a046c48a835ea3

复用停放工作区复工：按第 3 轮分析修订口径核验测试文件（SC-03 阻塞 2000ms、SC-04 requestMs>=450），lint 通过，本单 4 个关联用例全绿

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-03T15:09:38.369Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-005 · b0a88c840839b2a4e5eb9213f9a046c48a835ea3 · `npm run lint` · 通过（退出码 0）
- 2026-12-03T15:11:39.254Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-005 · b0a88c840839b2a4e5eb9213f9a046c48a835ea3 · `node --test --test-name-pattern ^(?:testRequestLoggedWithMethodPathStatusAndRequestIdAtZeroThreshold|testSyncCommandLoggedWithCommandDurationAndRequestId|testBrowserDetailTimingRecordCorrelatesWithServerLogByRequestId)$ scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - testSyncCommandLoggedWithCommandDurationAndRequestId
ok 2 - testRequestLoggedWithMethodPathStatusAndRequestIdAtZeroThreshold
ok 3 - testBrowserDetailTimingRecordCorrelatesWithServerLogByRequestId
````

- 2026-12-03T15:11:48.560Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-005 · b0a88c840839b2a4e5eb9213f9a046c48a835ea3 · `node --test --test-name-pattern ^(?:testServiceBlockageLoggedWhenEventLoopStalls)$ scripts/tests/ui/tasks/detail-perf-logging-bug-20261203-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - testServiceBlockageLoggedWhenEventLoopStalls
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-03T15:11:53.401Z · /Users/adichou/Documents/src/agent-team-board · 5fb91cab7cfb22e49bfc412a7663a85513121287 · `node --test --test-name-pattern ^(?:testRequestLoggedWithMethodPathStatusAndRequestIdAtZeroThreshold|testSyncCommandLoggedWithCommandDurationAndRequestId|testBrowserDetailTimingRecordCorrelatesWithServerLogByRequestId)$ scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - testSyncCommandLoggedWithCommandDurationAndRequestId
ok 2 - testRequestLoggedWithMethodPathStatusAndRequestIdAtZeroThreshold
ok 3 - testBrowserDetailTimingRecordCorrelatesWithServerLogByRequestId
````

- 2026-12-03T15:12:02.243Z · /Users/adichou/Documents/src/agent-team-board · 5fb91cab7cfb22e49bfc412a7663a85513121287 · `node --test --test-name-pattern ^(?:testServiceBlockageLoggedWhenEventLoopStalls)$ scripts/tests/ui/tasks/detail-perf-logging-bug-20261203-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - testServiceBlockageLoggedWhenEventLoopStalls
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261203-005/1796310578173-d54129eb`。
