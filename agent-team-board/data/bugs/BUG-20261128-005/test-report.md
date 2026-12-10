# 测试报告 — BUG-20261128-005 收口合回前验证失败时，原因显示无关的 Node 警告并被截断，看不到真正失败的用例

- 时间：2026-11-28T16:10:40.530Z
- 执行者：zcode-batch-142-7
- 测试框架：Node.js Test Runner
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-005
- 上报时工作区 HEAD：8c520632e20a69937bcbe62ee9956bc8932b9917

合回失败原因优先显示失败用例与期望/实际，完整原因保留警告，确认面板可正确归类。npm run lint 退出 0；本单关联 Node 黑盒 5/5、中英进度回归 3/3；受影响既有用例通过。扩展验证 81/83，W1c 与 SC-CONFIRM-11 在未修改主工作区同样复现。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T16:11:53.306Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-005 · 8c520632e20a69937bcbe62ee9956bc8932b9917 · `npm run lint` · 通过（退出码 0）
- 2026-11-28T16:12:00.957Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-005 · 8c520632e20a69937bcbe62ee9956bc8932b9917 · `node --test --test-name-pattern ^(?:SC-01 单条用例红灯时原因写明用例名、期望与实际|SC-02 多条用例红灯时原因按顺序列出全部失败用例|SC-03 用例名过长时原因保留条数、前几条与剩余条数|SC-05 合回后复验失败的原因同口径)$ scripts/tests/bin/agent/closeout-failure-reason-bug-20261128-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 单条用例红灯时原因写明用例名、期望与实际
ok 2 - SC-02 多条用例红灯时原因按顺序列出全部失败用例
ok 3 - SC-03 用例名过长时原因保留条数、前几条与剩余条数
ok 4 - SC-05 合回后复验失败的原因同口径
````

- 2026-11-28T16:12:01.239Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-005 · 8c520632e20a69937bcbe62ee9956bc8932b9917 · `node --test --test-name-pattern ^(?:SC-04 关联用例未通过时面板归类不再显示原因未知)$ scripts/tests/ui/tasks/confirm-closeout-reason-bug-20261128-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 关联用例未通过时面板归类不再显示原因未知
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-28T16:12:03.037Z · /Users/adichou/Documents/src/agent-team-board · 735d9a1ca7470266959d03a005f7bdf931f2a982 · `node --test --test-name-pattern ^(?:SC-01 单条用例红灯时原因写明用例名、期望与实际|SC-02 多条用例红灯时原因按顺序列出全部失败用例|SC-03 用例名过长时原因保留条数、前几条与剩余条数|SC-05 合回后复验失败的原因同口径)$ scripts/tests/bin/agent/closeout-failure-reason-bug-20261128-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 单条用例红灯时原因写明用例名、期望与实际
ok 2 - SC-02 多条用例红灯时原因按顺序列出全部失败用例
ok 3 - SC-03 用例名过长时原因保留条数、前几条与剩余条数
ok 4 - SC-05 合回后复验失败的原因同口径
````

- 2026-11-28T16:12:03.354Z · /Users/adichou/Documents/src/agent-team-board · 735d9a1ca7470266959d03a005f7bdf931f2a982 · `node --test --test-name-pattern ^(?:SC-04 关联用例未通过时面板归类不再显示原因未知)$ scripts/tests/ui/tasks/confirm-closeout-reason-bug-20261128-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 关联用例未通过时面板归类不再显示原因未知
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261128-005/1795882313217-e8f1f04c`。
