# 测试报告 — REQ-20261211-009 看板列表数据分层加载：列表只取卡片字段，离开需求模块停止轮询

- 时间：2026-12-12T05:54:05.816Z
- 执行者：zcode-dev-batch1212b
- 测试框架：node --test（lite 链真实页面/真实 atb serve + 生产前后端，可控假时钟）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-009
- 上报时工作区 HEAD：f05dac9adf4594375324e9b2d04b77e6c39da705

看板数据分层加载完成：SPEC-01 /api/board 逐条目剥离 history 与 lastReport（795 条目载荷约 1.26MB→约 260KB），详情接口与空载荷不变；SPEC-02 提交状态只在已完成/待测试两档拉取，切档立即拉取一次，失败表现不变；SPEC-03 离开需求模块主刷新链完全停拍、切回立即拉一次列表，boot 落位与刷新落在非需求模块不启动；SPEC-03a 待处理徽标拆独立 2 秒节拍（自带在途保护，任何模块不停）；SPEC-03b 延后合回补做改由服务端兜底定时器触发（ATB_CRON_TICK_MS 同源节奏、keep-first 幂等、登记/启动/首请求三处接线），页面顺带触发保留。实现侧另修 boardRenderSignature 待测试档提交数据签名缺口（两档口径与 commitVisible 一致）。用例侧 3 处经交回分析修订后全绿：SC-16 装配改并行虚拟时钟驱动不再挂死、SC-SITE-03 豁免命令模块一次性探测并冻结页面时钟、detail-commit SC-01 先切两档再等首轮提交查询。关联 11 文件 29 例全绿（board-slim 1、commit-poll 2、view-poll 3、deferred-mergeback 1、detail-commit 2、card-commit-hash 5、site-layout 6、i18n 4、page-clock 1、inflight 2、cron-manual-dev-defer 2），npm run lint 0 错。需求类无引入来源。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-12T05:54:09.696Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-009 · f05dac9adf4594375324e9b2d04b77e6c39da705 · `npm run lint` · 通过（退出码 0）
- 2026-12-12T05:55:37.283Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-009 · f05dac9adf4594375324e9b2d04b77e6c39da705 · `node --test --test-name-pattern ^(?:testBoardListPayloadExcludesHistoryAndLastReport)$ scripts/tests/ui/requirements/board-slim-payload-req-20261211-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - testBoardListPayloadExcludesHistoryAndLastReport
````

- 2026-12-12T05:55:38.286Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-009 · f05dac9adf4594375324e9b2d04b77e6c39da705 · `node --test --test-name-pattern ^(?:testCommitStatusNotPolledOutsideDoneLanes|testSwitchingToDoneLaneFetchesCommitStatusImmediately)$ scripts/tests/ui/requirements/commit-poll-by-lane-req-20261211-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - testCommitStatusNotPolledOutsideDoneLanes
ok 2 - testSwitchingToDoneLaneFetchesCommitStatusImmediately
````

- 2026-12-12T05:55:39.799Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-009 · f05dac9adf4594375324e9b2d04b77e6c39da705 · `node --test --test-name-pattern ^(?:testLeavingRequirementsStopsMainRefreshChain|testReturningToRequirementsFetchesImmediately|testPendingBadgeKeepsItsOwnBeatWhileBoardHeld)$ scripts/tests/ui/board/view-poll-stop-req-20261211-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - testLeavingRequirementsStopsMainRefreshChain
ok 2 - testReturningToRequirementsFetchesImmediately
ok 3 - testPendingBadgeKeepsItsOwnBeatWhileBoardHeld
````

- 2026-12-12T05:55:41.465Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-009 · f05dac9adf4594375324e9b2d04b77e6c39da705 · `node --test --test-name-pattern ^(?:testDeferredMergeBackCaughtUpByServerTimerWithoutPageRequests)$ scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - testDeferredMergeBackCaughtUpByServerTimerWithoutPageRequests
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-12T05:55:42.172Z · /Users/adichou/Documents/src/agent-team-board · 4311520ab8295f3f0790a439870a70d626d8baa1 · `node --test --test-name-pattern ^(?:testBoardListPayloadExcludesHistoryAndLastReport)$ scripts/tests/ui/requirements/board-slim-payload-req-20261211-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - testBoardListPayloadExcludesHistoryAndLastReport
````

- 2026-12-12T05:55:42.976Z · /Users/adichou/Documents/src/agent-team-board · 4311520ab8295f3f0790a439870a70d626d8baa1 · `node --test --test-name-pattern ^(?:testCommitStatusNotPolledOutsideDoneLanes|testSwitchingToDoneLaneFetchesCommitStatusImmediately)$ scripts/tests/ui/requirements/commit-poll-by-lane-req-20261211-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - testCommitStatusNotPolledOutsideDoneLanes
ok 2 - testSwitchingToDoneLaneFetchesCommitStatusImmediately
````

- 2026-12-12T05:55:44.486Z · /Users/adichou/Documents/src/agent-team-board · 4311520ab8295f3f0790a439870a70d626d8baa1 · `node --test --test-name-pattern ^(?:testLeavingRequirementsStopsMainRefreshChain|testReturningToRequirementsFetchesImmediately|testPendingBadgeKeepsItsOwnBeatWhileBoardHeld)$ scripts/tests/ui/board/view-poll-stop-req-20261211-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - testLeavingRequirementsStopsMainRefreshChain
ok 2 - testReturningToRequirementsFetchesImmediately
ok 3 - testPendingBadgeKeepsItsOwnBeatWhileBoardHeld
````

- 2026-12-12T05:55:46.376Z · /Users/adichou/Documents/src/agent-team-board · 4311520ab8295f3f0790a439870a70d626d8baa1 · `node --test --test-name-pattern ^(?:testDeferredMergeBackCaughtUpByServerTimerWithoutPageRequests)$ scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - testDeferredMergeBackCaughtUpByServerTimerWithoutPageRequests
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261211-009/1797054849624-d404dc05`。
