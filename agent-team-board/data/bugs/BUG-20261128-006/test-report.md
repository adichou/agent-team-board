# 测试报告 — BUG-20261128-006 条目上报后退回已计划，「待人工确认提交」挂起记录关不掉，卡住后续所有批次派发

- 时间：2026-11-29T13:13:04.794Z
- 执行者：zcode-batch-150-1
- 测试框架：node:test
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-006
- 上报时工作区 HEAD：52d4b8bef2a9ad90656f3cb4b96a7c7249d023cd

本轮无业务代码改动：实现已在 dev（提交 b9a283f4）；阻塞上轮的依赖 REQ-20261129-001 已合入 dev，认领后同步进独立工作区（合并提交 69d376ad，无冲突），第三次修订的 SC-02/SC-03 现已转绿。验证：npm run lint 全仓退出码 0；本单 7 例 pass 7 fail 0；受影响既有用例（requirements-transitions、requirements-holds、confirm-multi-instance、i18n-wiring、i18n-toast）43 例通过；任务页 ui/tasks 214 例中 208 通过、6 例失败，与 design.md 记录的既有失败清单逐条相同（超时时钟、轮询计数、工作区状态文案），均不涉及本单改动。未处理：README 待人工确认建议 4（界面文案「队列恢复派发」是否随 REQ-20261129-001 调整）仍待人工决定，本轮未改。引入来源：未定位（见 design.md）。未测覆盖率。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-29T13:15:42.042Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-006 · 455b266ceaf50e073f1db342dae75a7962f752a4 · `npm run lint` · 通过（退出码 0）
- 2026-11-29T13:15:50.575Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-006 · 455b266ceaf50e073f1db342dae75a7962f752a4 · `node --test --test-name-pattern ^(?:SC-01 退回已计划作废提交挂起并保留失败现场|SC-02 退回已计划后本条挂起作废且队列照常派发与认领|SC-03 作废只作用于被退回条目其他挂起不阻塞队列)$ scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 退回已计划作废提交挂起并保留失败现场
ok 2 - SC-02 退回已计划后本条挂起作废且队列照常派发与认领
ok 3 - SC-03 作废只作用于被退回条目其他挂起不阻塞队列
````

- 2026-11-29T13:15:57.655Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-006 · 455b266ceaf50e073f1db342dae75a7962f752a4 · `node --test --test-name-pattern ^(?:SC-04 解除挂起入口作废记录且不触发核验|SC-06 放弃解除挂起不改变记录|SC-05 解除挂起失败保留现场且可重试|SC-07 分析类挂起不提供解除入口且接口拒绝)$ scripts/tests/ui/tasks/confirm-cancel-entry-bug-20261128-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 解除挂起入口作废记录且不触发核验
ok 2 - SC-05 解除挂起失败保留现场且可重试
ok 3 - SC-06 放弃解除挂起不改变记录
ok 4 - SC-07 分析类挂起不提供解除入口且接口拒绝
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-29T13:16:00.578Z · /Users/adichou/Documents/src/agent-team-board · d4ecb1414aad3a54e4a74d76ceea7999bfd30339 · `node --test --test-name-pattern ^(?:SC-01 退回已计划作废提交挂起并保留失败现场|SC-02 退回已计划后本条挂起作废且队列照常派发与认领|SC-03 作废只作用于被退回条目其他挂起不阻塞队列)$ scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 退回已计划作废提交挂起并保留失败现场
ok 2 - SC-02 退回已计划后本条挂起作废且队列照常派发与认领
ok 3 - SC-03 作废只作用于被退回条目其他挂起不阻塞队列
````

- 2026-11-29T13:16:06.331Z · /Users/adichou/Documents/src/agent-team-board · d4ecb1414aad3a54e4a74d76ceea7999bfd30339 · `node --test --test-name-pattern ^(?:SC-04 解除挂起入口作废记录且不触发核验|SC-06 放弃解除挂起不改变记录|SC-05 解除挂起失败保留现场且可重试|SC-07 分析类挂起不提供解除入口且接口拒绝)$ scripts/tests/ui/tasks/confirm-cancel-entry-bug-20261128-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 解除挂起入口作废记录且不触发核验
ok 2 - SC-05 解除挂起失败保留现场且可重试
ok 3 - SC-06 放弃解除挂起不改变记录
ok 4 - SC-07 分析类挂起不提供解除入口且接口拒绝
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261128-006/1795958141964-278a0c79`。
