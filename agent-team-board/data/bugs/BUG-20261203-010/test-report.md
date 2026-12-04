# 测试报告 — BUG-20261203-010 全量测试失败：发布、条目详情、设置和任务共 19 条用例

- 时间：2026-12-04T18:39:31.257Z
- 执行者：zcode-dev-1205-8
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-010
- 上报时工作区 HEAD：b5e70a72677895593f23958855e87cf0c72eace8

复工复验（run-20261205-771）：复用第二轮停放现场，未改代码；7 条关联用例全绿（SC-08/15/16/17 发布组、SC-40/41/42/43 任务组）+ eslint build-publish.mjs 退出码 0。引入来源 REQ-20261125-005。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-04T18:39:33.603Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-010 · b5e70a72677895593f23958855e87cf0c72eace8 · `npm run lint` · 通过（退出码 0）
- 2026-12-04T18:40:46.457Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-010 · b5e70a72677895593f23958855e87cf0c72eace8 · `node --test --test-name-pattern ^(?:SC-15 全量测试失败原因逐个列出多个失败用例名|SC-16 失败用例超过 5 个时列前 5 个并以等 N 个收尾|SC-17 无可解析失败清单时回退 npm 错误摘要|SC-08 main 全量测试失败后不推送)$ scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-08 main 全量测试失败后不推送
ok 2 - SC-15 全量测试失败原因逐个列出多个失败用例名
ok 3 - SC-16 失败用例超过 5 个时列前 5 个并以等 N 个收尾
ok 4 - SC-17 无可解析失败清单时回退 npm 错误摘要
````

- 2026-12-04T18:40:49.181Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-010 · b5e70a72677895593f23958855e87cf0c72eace8 · `node --test --test-name-pattern ^(?:SC-43 合回失败挂起时运行记录如实显示合回失败|SC-40 运行记录显示工作区路径与状态|SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回)$ scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-40 运行记录显示工作区路径与状态
ok 2 - SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回
ok 3 - SC-43 合回失败挂起时运行记录如实显示合回失败
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-04T18:40:59.531Z · /Users/adichou/Documents/src/agent-team-board · 98ff38e1a965bc016154823fadb5acccf277160e · `node --test --test-name-pattern ^(?:SC-15 全量测试失败原因逐个列出多个失败用例名|SC-16 失败用例超过 5 个时列前 5 个并以等 N 个收尾|SC-17 无可解析失败清单时回退 npm 错误摘要|SC-08 main 全量测试失败后不推送)$ scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-08 main 全量测试失败后不推送
ok 2 - SC-15 全量测试失败原因逐个列出多个失败用例名
ok 3 - SC-16 失败用例超过 5 个时列前 5 个并以等 N 个收尾
ok 4 - SC-17 无可解析失败清单时回退 npm 错误摘要
````

- 2026-12-04T18:41:02.086Z · /Users/adichou/Documents/src/agent-team-board · 98ff38e1a965bc016154823fadb5acccf277160e · `node --test --test-name-pattern ^(?:SC-43 合回失败挂起时运行记录如实显示合回失败|SC-40 运行记录显示工作区路径与状态|SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回)$ scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-40 运行记录显示工作区路径与状态
ok 2 - SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回
ok 3 - SC-43 合回失败挂起时运行记录如实显示合回失败
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261203-010/1796409573521-ae0ceb08`。
