# 测试报告 — BUG-20261203-010 全量测试失败：发布、条目详情、设置和任务共 19 条用例

- 时间：2026-12-03T15:31:40.931Z
- 执行者：BUG-20261203-010-r2
- 测试框架：Node 内置 node --test + ESLint（litenvi）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-010
- 上报时工作区 HEAD：27c7f3a93c9fabdb6b0bf35300cc6d2c54500ad8

SC-42 转绿：确认并继续只改 worktree.state 而任务页渲染签名（f_refreshBatchData / f_refreshRefineData 记录行仅含 runId+result+attempt）不含工作区状态，抽屉不重绘、记录格停在「合回失败」永不刷新。修复：把 worktree.state 纳入两处记录行签名。引入来源 REQ-20261125-005（新增工作区格未同步签名，被批次状态重绘掩盖，REQ-20261201-012 移除批次后暴露）。lint 通过；SC-08 与 SC-40/41/42 共 4 条全部通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-03T15:31:41.203Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-010 · 27c7f3a93c9fabdb6b0bf35300cc6d2c54500ad8 · `npm run lint` · 通过（退出码 0）
- 2026-12-03T15:32:44.027Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-010 · 27c7f3a93c9fabdb6b0bf35300cc6d2c54500ad8 · `node --test --test-name-pattern ^(?:SC-08 main 全量测试失败后不推送)$ scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-08 main 全量测试失败后不推送
````

- 2026-12-03T15:32:45.559Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-010 · 27c7f3a93c9fabdb6b0bf35300cc6d2c54500ad8 · `node --test --test-name-pattern ^(?:SC-40 运行记录显示工作区路径与状态|SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回)$ scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-40 运行记录显示工作区路径与状态
ok 2 - SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-03T15:32:53.489Z · /Users/adichou/Documents/src/agent-team-board · 01d6ceedd1295c5a73302264d21e6226e16baacc · `node --test --test-name-pattern ^(?:SC-08 main 全量测试失败后不推送)$ scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-08 main 全量测试失败后不推送
````

- 2026-12-03T15:32:54.825Z · /Users/adichou/Documents/src/agent-team-board · 01d6ceedd1295c5a73302264d21e6226e16baacc · `node --test --test-name-pattern ^(?:SC-40 运行记录显示工作区路径与状态|SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回)$ scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-40 运行记录显示工作区路径与状态
ok 2 - SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261203-010/1796311901126-0d1353ba`。
