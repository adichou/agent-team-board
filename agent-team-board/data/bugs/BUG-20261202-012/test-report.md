# 测试报告 — BUG-20261202-012 定时任务变异测试跑绿：SC-01 退回已计划作废提交挂起并保留失败现场

- 时间：2026-12-02T22:41:49.236Z
- 执行者：zcode-batch-168-w2
- 测试框架：node:test + litenvi-node（lite-timer / lite-cmd-mgr / 内存 Git，经 POST /api/cron-tasks 完整 cron 链路）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-012
- 上报时工作区 HEAD：d140dfda02936e9f8269a646dc8f29be81fe0be3

用例级核验范围的比对粒度从整块用例体收窄为断言表达式签名（新增 f_caseAssertionSignature：抓取 assert.xxx(...) / expect(...) 一层括号配平表达式拼接；断言取不到时回退整块比对，宁误报不漏报）：窗口内仅装配迁移（helper 异步化、加 import、用例体 await）而断言逐字未动的存量用例不再被判「断言变更」，不进入核验对象、不判稳定跑绿、不以文件首条用例名冒名提单（走既有 migrated-green 留痕口径）；新增/断言真变更用例的核验与提单不变。TDD：本单 2 例（SC-01 存量用例不判跑绿 / SC-02 不冒名提单）先红后绿；关联回归 BUG-20261202-008/009/010/011 与 REQ-20261127-001 套件共 20 例全绿；eslint 两改动文件 0 错 0 警。litenvi 开启按例执行关联用例，未跑全量。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T22:41:51.337Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-012 · d140dfda02936e9f8269a646dc8f29be81fe0be3 · `npm run lint` · 通过（退出码 0）
- 2026-12-02T22:42:49.692Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-012 · d140dfda02936e9f8269a646dc8f29be81fe0be3 · `node --test --test-name-pattern ^(?:SC-01 装配迁移不改断言时存量用例不得判稳定跑绿|SC-02 装配迁移不改断言时不得为存量用例提单冒名)$ scripts/tests/ui/tasks/cron-mutation-assembly-only-bug-20261202-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 装配迁移不改断言时存量用例不得判稳定跑绿
ok 2 - SC-02 装配迁移不改断言时不得为存量用例提单冒名
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-02T22:42:51.431Z · /Users/adichou/Documents/src/agent-team-board · 84372575f17a7ceb2d7fc5ef0580910020f19239 · `node --test --test-name-pattern ^(?:SC-01 装配迁移不改断言时存量用例不得判稳定跑绿|SC-02 装配迁移不改断言时不得为存量用例提单冒名)$ scripts/tests/ui/tasks/cron-mutation-assembly-only-bug-20261202-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 装配迁移不改断言时存量用例不得判稳定跑绿
ok 2 - SC-02 装配迁移不改断言时不得为存量用例提单冒名
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-012/1796251311280-c6e591c3`。
