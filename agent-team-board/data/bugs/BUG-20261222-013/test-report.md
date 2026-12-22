# 测试报告 — BUG-20261222-013 收口零匹配确认不认参数化用例输出：带 with N test cases passed 的用例被误判零匹配

- 时间：2026-12-22T14:21:05.141Z
- 执行者：dev-atb-6
- 测试框架：node --test + eslint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-013
- 上报时工作区 HEAD：15503abbc0c47c49428663425ace7415907ced1c

修复 i_swiftRangeExecuted 展示名分支：确认形态从两种扩到四种，新增 ✔/✘ Test "展示名" with N test cases passed|failed（N 为正整数，展示名转义后字面比对，Test case 单条行不误放行）。SC-01/SC-02 修复前红灯（零匹配误报）、修复后转绿，单跑 3 轮稳定；与 swift-suite-filter、swift-stack 并行 18 例全过（含显示名放行/拒绝护栏与零匹配拦截既有用例，EXPECT-04 护栏行为不变）；npm run lint 退出码 0。另按 BUG-20261221-012 先例给两个既有护栏测试文件的 fs mock 排除清单补工作区依赖根透传（不改断言，使其可在条目工作区完成护栏回归）。引入来源：BUG-20261222-005（经 atb show 核验）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-22T23:00:02.246Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-013 · 368118cd343259bf4d5bc73d94875403c3946cac · `npm run lint` · 通过（退出码 0）
- 2026-12-22T23:08:10.715Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-013 · 368118cd343259bf4d5bc73d94875403c3946cac · `node --test --test-name-pattern ^(?:SC-01 合回验证确认参数化用例的通过输出|SC-02 合回验证以参数化汇总行为执行确认依据)$ scripts/tests/bin/tasks/swift-parameterized-output-bug-20261222-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 合回验证确认参数化用例的通过输出
ok 2 - SC-02 合回验证以参数化汇总行为执行确认依据
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-22T23:08:12.563Z · /Users/adichou/Documents/src/agent-team-board · 633f40c5ebd7501137164e0b742838e669449b44 · `node --test --test-name-pattern ^(?:SC-01 合回验证确认参数化用例的通过输出|SC-02 合回验证以参数化汇总行为执行确认依据)$ scripts/tests/bin/tasks/swift-parameterized-output-bug-20261222-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 合回验证确认参数化用例的通过输出
ok 2 - SC-02 合回验证以参数化汇总行为执行确认依据
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261222-013/1797980402062-0a730806`。
