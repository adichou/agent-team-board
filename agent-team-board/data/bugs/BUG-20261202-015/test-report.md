# 测试报告 — BUG-20261202-015 定时任务变异测试跑绿：SC-11 打包的开发技能要求新增用例登记

- 时间：2026-12-02T22:52:09.442Z
- 执行者：zcode-batch-168-w2
- 测试框架：node:test + litenvi-node（lite-timer / lite-cmd-mgr / 内存 Git，经 POST /api/cron-tasks 完整 cron 链路）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-015
- 上报时工作区 HEAD：a82934a6892485eba19568670aae9d8602f75691

跑绿提单归属补第三路：f_buildTestMethodIndex 除方法名索引外新增「登记路径 → 条目」索引（code-ref-js 引用块的 path 字段），f_attributeFailure 在文件名单号、方法名两路落空后按失败文件相对路径命中登记所属条目——文件名无单号、用例名≠方法名时引入来源写登记所属条目编号，不再写「未定位」。EXPECT-01（搬移不判跑绿）已由 BUG-20261202-014 合入 dev 的纯搬迁识别覆盖，本单复核保持绿。TDD：本单 2 例先红后绿；关联回归 REQ-20261127-001 六例、BUG-20261202-014 两例、REQ-20261030-001 归属排除 SC-CR-04~15 共 24 例全绿；eslint 0 错 0 警。litenvi 开启按例执行关联用例，未跑全量。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T22:52:11.965Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-015 · a82934a6892485eba19568670aae9d8602f75691 · `npm run lint` · 通过（退出码 0）
- 2026-12-02T22:53:11.024Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-015 · a82934a6892485eba19568670aae9d8602f75691 · `node --test --test-name-pattern ^(?:EXPECT-01 断言原样搬移的存量用例不提跑绿 Bug|EXPECT-02 跑绿提单的引入来源应归到条目编号)$ scripts/tests/ui/tasks/cron-mutation-move-bug-20261202-015.test.mjs` · 通过（退出码 0）

````text
ok 1 - EXPECT-01 断言原样搬移的存量用例不提跑绿 Bug
ok 2 - EXPECT-02 跑绿提单的引入来源应归到条目编号
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-02T22:53:12.655Z · /Users/adichou/Documents/src/agent-team-board · 980acc96231d21c5e5169e926b9b0cc8ac656d66 · `node --test --test-name-pattern ^(?:EXPECT-01 断言原样搬移的存量用例不提跑绿 Bug|EXPECT-02 跑绿提单的引入来源应归到条目编号)$ scripts/tests/ui/tasks/cron-mutation-move-bug-20261202-015.test.mjs` · 通过（退出码 0）

````text
ok 1 - EXPECT-01 断言原样搬移的存量用例不提跑绿 Bug
ok 2 - EXPECT-02 跑绿提单的引入来源应归到条目编号
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-015/1796251931907-c3fcb57a`。
