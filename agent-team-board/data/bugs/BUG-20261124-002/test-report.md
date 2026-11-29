# 测试报告 — BUG-20261124-002 删除需求或 Bug 后，以该单号命名的测试文件没有被同步删除，留下孤儿用例

- 时间：2026-11-28T23:58:37.228Z
- 执行者：sess_subagent_agent_0d8ba1d5-5fe9-41df-bae6-782eca836edc
- 测试框架：node:test
- 覆盖率：0%

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261124-002
- 上报时工作区 HEAD：11a3e14c5b11b866773d3d27a7c3f330dd5c7489

删除条目时按命名约定同步清理归属测试文件：新增 scripts/lib/item-delete-cleanup.mjs，CLI 与看板两个删除入口接线，删除留痕含已提交测试文件，无法归属的产物提示人工处理；终端入口 12/12、看板入口 9/9 用例通过，npm run lint 0 错 0 警。归因引入来源 REQ-20260908-003。本轮复跑验证，无新增用例。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T23:58:37.468Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261124-002 · 11a3e14c5b11b866773d3d27a7c3f330dd5c7489 · `npm run lint` · 通过（退出码 0）
- 2026-11-28T23:58:45.687Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261124-002 · 11a3e14c5b11b866773d3d27a7c3f330dd5c7489 · `node --test --test-name-pattern ^(?:SC-01 删除条目时只同步删除专属测试文件和登记为独占的夹具|SC-07 非 git 仓库删除条目同样清理专属测试文件和独占夹具|SC-02 认不清归属的产物不删除并在结果里列为需人工检查|SC-03 未跟踪的专属测试文件阻止删除，处理后可重试|SC-04 专属测试文件有暂存或未暂存改动时阻止删除且现状不变|SC-05 测试文件删除失败时保留条目并恢复已删除的文件，处理后可重试|SC-06 已删除的测试文件恢复失败时明确列出未恢复的路径|SC-18 工作区有未合回的分析产出时阻止删除，只报工作区这一类且测试文件原样|SC-19 工作区干净时删除一并清理工作区并同步删除测试文件，结果同时说明两样|SC-20 工作区已清理后测试文件删除失败则恢复测试文件且工作区不恢复，重试按没有工作区的条目删除|SC-21 工作区清理被 Git 拒绝时整体未删除且测试文件原样，排除故障后重试成功)$ scripts/tests/bin/agent/item-delete-tests-bug-20261124-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 删除条目时只同步删除专属测试文件和登记为独占的夹具
ok 2 - SC-02 认不清归属的产物不删除并在结果里列为需人工检查
ok 3 - SC-03 未跟踪的专属测试文件阻止删除，处理后可重试
ok 4 - SC-04 专属测试文件有暂存或未暂存改动时阻止删除且现状不变
ok 5 - SC-05 测试文件删除失败时保留条目并恢复已删除的文件，处理后可重试
ok 6 - SC-06 已删除的测试文件恢复失败时明确列出未恢复的路径
ok 7 - SC-07 非 git 仓库删除条目同样清理专属测试文件和独占夹具
ok 8 - SC-18 工作区有未合回的分析产出时阻止删除，只报工作区这一类且测试文件原样
ok 9 - SC-19 工作区干净时删除一并清理工作区并同步删除测试文件，结果同时说明两样
ok 10 - SC-20 工作区已清理后测试文件删除失败则恢复测试文件且工作区不恢复，重试按没有工作区的条目删除
ok 11 - SC-21 工作区清理被 Git 拒绝时整体未删除且测试文件原样，排除故障后重试成功
````

- 2026-11-28T23:58:46.081Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261124-002 · 11a3e14c5b11b866773d3d27a7c3f330dd5c7489 · `node --test --test-name-pattern ^(?:SC-09 看板删除时共享文件与未登记的带单号夹具列为需人工检查|SC-10 看板删除时测试文件有未提交改动则阻止删除|SC-14 英文界面下删除被阻止的提示同步译出|SC-11 看板删除时测试文件删除失败则保留条目并恢复已删文件|SC-08 看板删除的确认说明与结果提示列出同步删除的文件|SC-12 看板删除后带清单的结果提示停留时间足够读完|SC-13 英文界面下删除确认说明与同步删除清单同步译出|SC-22 看板删除带干净工作区的条目时一并清理工作区和测试文件并同时说明两样|SC-23 英文界面下清理工作区与同步删除测试文件的说明同步译出)$ scripts/tests/ui/requirements/item-delete-tests-bug-20261124-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-08 看板删除的确认说明与结果提示列出同步删除的文件
ok 2 - SC-09 看板删除时共享文件与未登记的带单号夹具列为需人工检查
ok 3 - SC-10 看板删除时测试文件有未提交改动则阻止删除
ok 4 - SC-11 看板删除时测试文件删除失败则保留条目并恢复已删文件
ok 5 - SC-12 看板删除后带清单的结果提示停留时间足够读完
ok 6 - SC-13 英文界面下删除确认说明与同步删除清单同步译出
ok 7 - SC-14 英文界面下删除被阻止的提示同步译出
ok 8 - SC-22 看板删除带干净工作区的条目时一并清理工作区和测试文件并同时说明两样
ok 9 - SC-23 英文界面下清理工作区与同步删除测试文件的说明同步译出
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-29T03:36:55.739Z · /Users/adichou/Documents/src/agent-team-board · 680145ec94d360079aa8c54d700d07fe66ec65cf · `node --test --test-name-pattern ^(?:SC-01 删除条目时只同步删除专属测试文件和登记为独占的夹具|SC-07 非 git 仓库删除条目同样清理专属测试文件和独占夹具|SC-02 认不清归属的产物不删除并在结果里列为需人工检查|SC-03 未跟踪的专属测试文件阻止删除，处理后可重试|SC-04 专属测试文件有暂存或未暂存改动时阻止删除且现状不变|SC-05 测试文件删除失败时保留条目并恢复已删除的文件，处理后可重试|SC-06 已删除的测试文件恢复失败时明确列出未恢复的路径|SC-18 工作区有未合回的分析产出时阻止删除，只报工作区这一类且测试文件原样|SC-19 工作区干净时删除一并清理工作区并同步删除测试文件，结果同时说明两样|SC-20 工作区已清理后测试文件删除失败则恢复测试文件且工作区不恢复，重试按没有工作区的条目删除|SC-21 工作区清理被 Git 拒绝时整体未删除且测试文件原样，排除故障后重试成功)$ scripts/tests/bin/agent/item-delete-tests-bug-20261124-002.test.mjs` · 通过（退出码 0）

````text
(node:59851) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
````

- 2026-11-29T03:36:56.116Z · /Users/adichou/Documents/src/agent-team-board · 680145ec94d360079aa8c54d700d07fe66ec65cf · `node --test --test-name-pattern ^(?:SC-09 看板删除时共享文件与未登记的带单号夹具列为需人工检查|SC-10 看板删除时测试文件有未提交改动则阻止删除|SC-14 英文界面下删除被阻止的提示同步译出|SC-11 看板删除时测试文件删除失败则保留条目并恢复已删文件|SC-08 看板删除的确认说明与结果提示列出同步删除的文件|SC-12 看板删除后带清单的结果提示停留时间足够读完|SC-13 英文界面下删除确认说明与同步删除清单同步译出|SC-22 看板删除带干净工作区的条目时一并清理工作区和测试文件并同时说明两样|SC-23 英文界面下清理工作区与同步删除测试文件的说明同步译出)$ scripts/tests/ui/requirements/item-delete-tests-bug-20261124-002.test.mjs` · 通过（退出码 0）

````text
(node:59855) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261124-002/1795910317327-f40c0d12`。
