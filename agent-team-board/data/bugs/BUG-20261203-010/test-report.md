# 测试报告 — BUG-20261203-010 全量测试失败：发布、条目详情、设置和任务共 19 条用例

- 时间：2026-12-06T06:58:41.608Z
- 执行者：zcode-loop-1206c
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-010
- 上报时工作区 HEAD：fa5ff65927ed0e57167a28f53f18c74b364a7171

复查轮（run-20261206-818）：QA 补充用例 SC-22 在 dev 基线红灯（失败清单只有空名用例时仍报臆造数量、无摘要）。修复 scripts/lib/build-publish.mjs f_mainTestStep：分支条件从「清单长度>0」改为「f_failureNames 结果非空」，空名场景回退 npm 错误摘要。修复前红灯、修复后 EXPECT-01 十条（SC-08/15/16/17/18/19/20/21/22/23）全绿，EXPECT-02 五条（SC-40/41/42/43/44）全绿，eslint 退出码 0。引入来源 REQ-20261125-005（经 atb list 核验）。另：dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs SC-10 在 dev 基线红灯（拉取失败清空新建表单草稿），属 BUG-20261205-002 用例文件、不在本单 19 条现象内，超出本单规格范围未处理，建议主会话判断是否另单登记。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-06T06:58:44.763Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-010 · eea98f7c9edd74a3623f2e6123be817b995405ad · `npm run lint` · 通过（退出码 0）
- 2026-12-06T07:00:00.455Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-010 · eea98f7c9edd74a3623f2e6123be817b995405ad · `node --test --test-name-pattern ^(?:SC-15 全量测试失败原因逐个列出多个失败用例名|SC-16 失败用例超过 5 个时列前 5 个并以等 N 个收尾|SC-17 无可解析失败清单时回退 npm 错误摘要|SC-08 main 全量测试失败后不推送)$ scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-08 main 全量测试失败后不推送
ok 2 - SC-15 全量测试失败原因逐个列出多个失败用例名
ok 3 - SC-16 失败用例超过 5 个时列前 5 个并以等 N 个收尾
ok 4 - SC-17 无可解析失败清单时回退 npm 错误摘要
````

- 2026-12-06T07:00:03.193Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-010 · eea98f7c9edd74a3623f2e6123be817b995405ad · `node --test --test-name-pattern ^(?:SC-18 失败用例恰好 5 个时逐个列全不加收尾|SC-19 失败用例名含标记文本时按纯文本显示|SC-20 失败用例名超长时截断并省略|SC-21 失败用例名在标准输出时也能列出|SC-22 失败清单有用例但名字为空时回退错误摘要|SC-23 测试失败后重试通过则发布完成)$ scripts/tests/ui/build/publish-failure-names-bug-20261203-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-18 失败用例恰好 5 个时逐个列全不加收尾
ok 2 - SC-19 失败用例名含标记文本时按纯文本显示
ok 3 - SC-20 失败用例名超长时截断并省略
ok 4 - SC-21 失败用例名在标准输出时也能列出
ok 5 - SC-22 失败清单有用例但名字为空时回退错误摘要
ok 6 - SC-23 测试失败后重试通过则发布完成
````

- 2026-12-06T07:00:06.684Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-010 · eea98f7c9edd74a3623f2e6123be817b995405ad · `node --test --test-name-pattern ^(?:SC-43 合回失败挂起时运行记录如实显示合回失败|SC-40 运行记录显示工作区路径与状态|SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回)$ scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-40 运行记录显示工作区路径与状态
ok 2 - SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回
ok 3 - SC-43 合回失败挂起时运行记录如实显示合回失败
````

- 2026-12-06T07:00:16.830Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-010 · eea98f7c9edd74a3623f2e6123be817b995405ad · `node --test --test-name-pattern ^(?:SC-44 运行记录页签已打开时合回失败状态随账本刷新)$ scripts/tests/ui/tasks/worktree-records-refresh-bug-20261203-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-44 运行记录页签已打开时合回失败状态随账本刷新
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-06T07:00:22.334Z · /Users/adichou/Documents/src/agent-team-board · 55d3ce80c73a47ec8ab07b3007844650acf11d98 · `node --test --test-name-pattern ^(?:SC-15 全量测试失败原因逐个列出多个失败用例名|SC-16 失败用例超过 5 个时列前 5 个并以等 N 个收尾|SC-17 无可解析失败清单时回退 npm 错误摘要|SC-08 main 全量测试失败后不推送)$ scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-08 main 全量测试失败后不推送
ok 2 - SC-15 全量测试失败原因逐个列出多个失败用例名
ok 3 - SC-16 失败用例超过 5 个时列前 5 个并以等 N 个收尾
ok 4 - SC-17 无可解析失败清单时回退 npm 错误摘要
````

- 2026-12-06T07:00:24.827Z · /Users/adichou/Documents/src/agent-team-board · 55d3ce80c73a47ec8ab07b3007844650acf11d98 · `node --test --test-name-pattern ^(?:SC-18 失败用例恰好 5 个时逐个列全不加收尾|SC-19 失败用例名含标记文本时按纯文本显示|SC-20 失败用例名超长时截断并省略|SC-21 失败用例名在标准输出时也能列出|SC-22 失败清单有用例但名字为空时回退错误摘要|SC-23 测试失败后重试通过则发布完成)$ scripts/tests/ui/build/publish-failure-names-bug-20261203-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-18 失败用例恰好 5 个时逐个列全不加收尾
ok 2 - SC-19 失败用例名含标记文本时按纯文本显示
ok 3 - SC-20 失败用例名超长时截断并省略
ok 4 - SC-21 失败用例名在标准输出时也能列出
ok 5 - SC-22 失败清单有用例但名字为空时回退错误摘要
ok 6 - SC-23 测试失败后重试通过则发布完成
````

- 2026-12-06T07:00:28.399Z · /Users/adichou/Documents/src/agent-team-board · 55d3ce80c73a47ec8ab07b3007844650acf11d98 · `node --test --test-name-pattern ^(?:SC-43 合回失败挂起时运行记录如实显示合回失败|SC-40 运行记录显示工作区路径与状态|SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回)$ scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-40 运行记录显示工作区路径与状态
ok 2 - SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回
ok 3 - SC-43 合回失败挂起时运行记录如实显示合回失败
````

- 2026-12-06T07:00:38.521Z · /Users/adichou/Documents/src/agent-team-board · 55d3ce80c73a47ec8ab07b3007844650acf11d98 · `node --test --test-name-pattern ^(?:SC-44 运行记录页签已打开时合回失败状态随账本刷新)$ scripts/tests/ui/tasks/worktree-records-refresh-bug-20261203-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-44 运行记录页签已打开时合回失败状态随账本刷新
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261203-010/1796540324638-71e0ab49`。
