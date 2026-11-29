# 测试报告 — BUG-20261128-006 条目上报后退回已计划，「待人工确认提交」挂起记录关不掉，卡住后续所有批次派发

- 时间：2026-11-29T06:04:16.744Z
- 执行者：zcode-batch-144-2
- 测试框架：node:test
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-006
- 上报时工作区 HEAD：faee92c18671b8d1fd1bac82955dd1ee61c15a4c

修复：退回已计划/待人工决策复工时作废名下提交挂起并解除实施占用挂起标记，批次队列恢复派发；新增 POST /api/confirms/<ID>/cancel（任务运行中 409，列为人工专属接口）与确认面板「解除挂起」按钮，中英文同步。lint 全仓退出码 0；本单 7 例 pass 7 fail 0；受影响既有用例 30 例通过。引入来源：未定位（见 design.md）。未测覆盖率。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-29T06:04:18.968Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-006 · faee92c18671b8d1fd1bac82955dd1ee61c15a4c · `npm run lint` · 通过（退出码 0）
- 2026-11-29T06:04:29.802Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-006 · faee92c18671b8d1fd1bac82955dd1ee61c15a4c · `node --test --test-name-pattern ^(?:SC-01 退回已计划作废提交挂起并保留失败现场|SC-02 作废后批次恢复派发且其他条目可以认领|SC-03 其他条目的真实待确认提交仍然挂起队列)$ scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 退回已计划作废提交挂起并保留失败现场
ok 2 - SC-02 作废后批次恢复派发且其他条目可以认领
ok 3 - SC-03 其他条目的真实待确认提交仍然挂起队列
````

- 2026-11-29T06:04:35.171Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-006 · faee92c18671b8d1fd1bac82955dd1ee61c15a4c · `node --test --test-name-pattern ^(?:SC-04 解除挂起入口作废记录且不触发核验|SC-06 放弃解除挂起不改变记录|SC-05 解除挂起失败保留现场且可重试|SC-07 分析类挂起不提供解除入口且接口拒绝)$ scripts/tests/ui/tasks/confirm-cancel-entry-bug-20261128-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 解除挂起入口作废记录且不触发核验
ok 2 - SC-05 解除挂起失败保留现场且可重试
ok 3 - SC-06 放弃解除挂起不改变记录
ok 4 - SC-07 分析类挂起不提供解除入口且接口拒绝
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-29T06:04:37.690Z · /Users/adichou/Documents/src/agent-team-board · b9a283f476bdca6fef0b317d2d3d6ab4017b4a54 · `node --test --test-name-pattern ^(?:SC-01 退回已计划作废提交挂起并保留失败现场|SC-02 作废后批次恢复派发且其他条目可以认领|SC-03 其他条目的真实待确认提交仍然挂起队列)$ scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 退回已计划作废提交挂起并保留失败现场
ok 2 - SC-02 作废后批次恢复派发且其他条目可以认领
ok 3 - SC-03 其他条目的真实待确认提交仍然挂起队列
````

- 2026-11-29T06:04:44.634Z · /Users/adichou/Documents/src/agent-team-board · b9a283f476bdca6fef0b317d2d3d6ab4017b4a54 · `node --test --test-name-pattern ^(?:SC-04 解除挂起入口作废记录且不触发核验|SC-06 放弃解除挂起不改变记录|SC-05 解除挂起失败保留现场且可重试|SC-07 分析类挂起不提供解除入口且接口拒绝)$ scripts/tests/ui/tasks/confirm-cancel-entry-bug-20261128-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 解除挂起入口作废记录且不触发核验
ok 2 - SC-05 解除挂起失败保留现场且可重试
ok 3 - SC-06 放弃解除挂起不改变记录
ok 4 - SC-07 分析类挂起不提供解除入口且接口拒绝
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261128-006/1795932258860-68b470be`。
