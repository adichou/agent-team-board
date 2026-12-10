# 测试报告 — REQ-20261201-003 开发上报时也核对规格与用例的逐项对应，覆盖分析阶段没写用例的情况

- 时间：2026-12-01T11:50:40.037Z
- 执行者：zcode-batch-20261201-166-7
- 测试框架：node --test + eslint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-003
- 上报时工作区 HEAD：eabae4fcfbdbf80133d2b7f9ad7e7bc21d918f3f

实现已在条目分支：新增 report-spec-mapping.mjs，atb report（含 --dry-run）与批量 run receipt 在用例登记检查之后复用分析上报判定核对 README 规格与用例文档映射，不通过拦下并列出编号；合回保留纯文档提交；litenvi-dev 技能与 litenvi-policy 上报说明同步。本轮未改源码与用例断言（仅保留分析阶段修订的 SC-06 认领属主装配）。npm run lint 退出码 0；本单 9/9 通过；相邻 bin/agent、bin/batch、bin/tasks 283/283 通过。覆盖率未测量，按 0 占位。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-01T11:50:53.674Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-003 · eabae4fcfbdbf80133d2b7f9ad7e7bc21d918f3f · `npm run lint` · 通过（退出码 0）
- 2026-12-01T11:51:52.188Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-003 · eabae4fcfbdbf80133d2b7f9ad7e7bc21d918f3f · `node --test --test-name-pattern ^(?:SC-01 规格都有对应用例时上报通过并说明映射核对结果|SC-05 用例登记检查先不通过时不进入映射核对|SC-02 README 多项规格只映射一项时上报被拦下|SC-03 四种映射问题各自被拦下且原因准确|SC-06 批量开发的上报与回执都核对规格映射|SC-04 补齐用例文档后重新上报读取新提交并通过|SC-07 README 没有编号规格的条目上报不受影响并注明未核对|SC-08 试运行列出映射问题且不产生任何副作用|SC-09 开发指引说明上报会核对规格映射)$ scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 规格都有对应用例时上报通过并说明映射核对结果
ok 2 - SC-02 README 多项规格只映射一项时上报被拦下
ok 3 - SC-03 四种映射问题各自被拦下且原因准确
ok 4 - SC-04 补齐用例文档后重新上报读取新提交并通过
ok 5 - SC-05 用例登记检查先不通过时不进入映射核对
ok 6 - SC-06 批量开发的上报与回执都核对规格映射
ok 7 - SC-07 README 没有编号规格的条目上报不受影响并注明未核对
ok 8 - SC-08 试运行列出映射问题且不产生任何副作用
ok 9 - SC-09 开发指引说明上报会核对规格映射
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-01T11:51:53.237Z · /Users/adichou/Documents/src/agent-team-board · 811807b964c07783dfc6298c3cbf0aac72e3f92b · `node --test --test-name-pattern ^(?:SC-01 规格都有对应用例时上报通过并说明映射核对结果|SC-05 用例登记检查先不通过时不进入映射核对|SC-02 README 多项规格只映射一项时上报被拦下|SC-03 四种映射问题各自被拦下且原因准确|SC-06 批量开发的上报与回执都核对规格映射|SC-04 补齐用例文档后重新上报读取新提交并通过|SC-07 README 没有编号规格的条目上报不受影响并注明未核对|SC-08 试运行列出映射问题且不产生任何副作用|SC-09 开发指引说明上报会核对规格映射)$ scripts/tests/bin/tasks/dev-report-spec-mapping-req-20261201-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 规格都有对应用例时上报通过并说明映射核对结果
ok 2 - SC-02 README 多项规格只映射一项时上报被拦下
ok 3 - SC-03 四种映射问题各自被拦下且原因准确
ok 4 - SC-04 补齐用例文档后重新上报读取新提交并通过
ok 5 - SC-05 用例登记检查先不通过时不进入映射核对
ok 6 - SC-06 批量开发的上报与回执都核对规格映射
ok 7 - SC-07 README 没有编号规格的条目上报不受影响并注明未核对
ok 8 - SC-08 试运行列出映射问题且不产生任何副作用
ok 9 - SC-09 开发指引说明上报会核对规格映射
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261201-003/1796125853558-29b6db7f`。
