# 测试报告 — REQ-20261208-004 开发代码变更报告去掉用例对照：测试用例变更只列本条目相关提交记录

- 时间：2026-12-08T23:37:16.081Z
- 执行者：zcode-dev-r004
- 测试框架：node --test + eslint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261208-004
- 上报时工作区 HEAD：b92ca534fa4925162367c2cbbf9b7fe55d2d515d

重开轮复跑通过：工作区沿用上一轮实现（case-dev-changes.mjs 去基线对照改逐笔提交、app.js 摘要行恒显文件计数、i18n.js 删基线词条），分析轮修正后的 item-report SC-ITEM-REPORT-01 预期 1/2/1 已在工作区。复跑 7 个关联测试文件 30 用例全绿（test-changes 6、report-summary-case-count 3、report-summary-copy 4、case-count-consistency 6、test-change-details 6、tests-row-timeline 3、item-report 2）；eslint 对 4 个变更文件 0 错 0 警。无新增用例，未改 lint 规则与依赖。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-08T23:37:20.528Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261208-004 · b92ca534fa4925162367c2cbbf9b7fe55d2d515d · `npm run lint` · 通过（退出码 0）
- 2026-12-08T23:38:47.838Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261208-004 · b92ca534fa4925162367c2cbbf9b7fe55d2d515d · `node --test --test-name-pattern ^(?:SC-04 历史条目缺失开发基线不得默认开发新增|SC-01 分析阶段测试文件开发后修改归修改)$ scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 分析阶段测试文件开发后修改归修改
ok 2 - SC-04 历史条目缺失开发基线不得默认开发新增
````

- 2026-12-08T23:38:51.544Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261208-004 · b92ca534fa4925162367c2cbbf9b7fe55d2d515d · `node --test --test-name-pattern ^(?:报告不再做基线用例对照并按提交列出测试文件)$ scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - 报告不再做基线用例对照并按提交列出测试文件
````

- 2026-12-08T23:38:55.069Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261208-004 · b92ca534fa4925162367c2cbbf9b7fe55d2d515d · `node --test --test-name-pattern ^(?:SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情)$ scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情
````

- 2026-12-08T23:38:58.818Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261208-004 · b92ca534fa4925162367c2cbbf9b7fe55d2d515d · `node --test --test-name-pattern ^(?:SC-02 缺开发基线时测试行不显示文件计数并保留用例总数)$ scripts/tests/ui/requirements/report-summary-case-count-bug-20261203-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 缺开发基线时测试行不显示文件计数并保留用例总数
````

- 2026-12-08T23:38:59.913Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261208-004 · b92ca534fa4925162367c2cbbf9b7fe55d2d515d · `node --test --test-name-pattern ^(?:SC-03 历史条目测试行不再出现无法准确区分说明)$ scripts/tests/ui/requirements/report-summary-copy-bug-20261202-033.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 历史条目测试行不再出现无法准确区分说明
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-08T23:39:01.390Z · /Users/adichou/Documents/src/agent-team-board · ba56b6a7826f7b09cb8f31b7791b6a2384e9aec1 · `node --test --test-name-pattern ^(?:SC-04 历史条目缺失开发基线不得默认开发新增|SC-01 分析阶段测试文件开发后修改归修改)$ scripts/tests/ui/requirements/test-changes-bug-20261124-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 分析阶段测试文件开发后修改归修改
ok 2 - SC-04 历史条目缺失开发基线不得默认开发新增
````

- 2026-12-08T23:39:05.056Z · /Users/adichou/Documents/src/agent-team-board · ba56b6a7826f7b09cb8f31b7791b6a2384e9aec1 · `node --test --test-name-pattern ^(?:报告不再做基线用例对照并按提交列出测试文件)$ scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - 报告不再做基线用例对照并按提交列出测试文件
````

- 2026-12-08T23:39:08.471Z · /Users/adichou/Documents/src/agent-team-board · ba56b6a7826f7b09cb8f31b7791b6a2384e9aec1 · `node --test --test-name-pattern ^(?:SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情)$ scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情
````

- 2026-12-08T23:39:12.244Z · /Users/adichou/Documents/src/agent-team-board · ba56b6a7826f7b09cb8f31b7791b6a2384e9aec1 · `node --test --test-name-pattern ^(?:SC-02 缺开发基线时测试行不显示文件计数并保留用例总数)$ scripts/tests/ui/requirements/report-summary-case-count-bug-20261203-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 缺开发基线时测试行不显示文件计数并保留用例总数
````

- 2026-12-08T23:39:13.316Z · /Users/adichou/Documents/src/agent-team-board · ba56b6a7826f7b09cb8f31b7791b6a2384e9aec1 · `node --test --test-name-pattern ^(?:SC-03 历史条目测试行不再出现无法准确区分说明)$ scripts/tests/ui/requirements/report-summary-copy-bug-20261202-033.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 历史条目测试行不再出现无法准确区分说明
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261208-004/1796773040442-7c719100`。
