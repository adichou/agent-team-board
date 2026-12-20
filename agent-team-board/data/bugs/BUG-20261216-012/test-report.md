# 测试报告 — BUG-20261216-012 全量测试红灯：BUG-20261216-004 把自身单号写进 loop resume 用法行，帮助无单号回归 5 例命中且行数基准 110 未随新命令同步

- 时间：2026-12-16T11:53:34.730Z
- 执行者：dev-21
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-012
- 上报时工作区 HEAD：a1fcd4c57bc075563486a7f6d2e4b263cd687d4a

已删 scripts/atb.mjs USAGE（126行）与 BATCH_USAGE（1906行）loop resume 用法行尾「；BUG-20261216-004」括注（只删括注、整行与「幂等」保留，共2行改动）；npm run lint 通过，两个守护文件10例全绿（help-no-item-ids 8/8、cli-copy-no-item-ids 2/2）；总帮助111行、第29行无单号；无新增用例。引入来源：BUG-20261216-004

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T12:46:26.350Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-012 · 9a3c8ef49a84af83b567e5431b01291f9f128e0a · `npm run lint` · 通过（退出码 0）
- 2026-12-16T12:48:56.735Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-012 · 9a3c8ef49a84af83b567e5431b01291f9f128e0a · `node --test --test-name-pattern ^(?:SC-01 atb --help 正常输出且全文没有条目编号|SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号|SC-07 独立 loop 帮助保留复跑说明且没有条目编号|SC-08 loop/run 参数错误保留用法且没有条目编号)$ scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 atb --help 正常输出且全文没有条目编号
ok 2 - SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号
ok 3 - SC-07 独立 loop 帮助保留复跑说明且没有条目编号
ok 4 - SC-08 loop/run 参数错误保留用法且没有条目编号
````

- 2026-12-16T12:48:57.036Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-012 · 9a3c8ef49a84af83b567e5431b01291f9f128e0a · `node --test --test-name-pattern ^(?:SC-02 子命令迁移提示报错与初始化输出全文没有条目编号)$ scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 子命令迁移提示报错与初始化输出全文没有条目编号
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T12:48:57.821Z · /Users/adichou/Documents/src/agent-team-board · 44861c5cfdea608a548fd808961df47a9a83e8f6 · `node --test --test-name-pattern ^(?:SC-01 atb --help 正常输出且全文没有条目编号|SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号|SC-07 独立 loop 帮助保留复跑说明且没有条目编号|SC-08 loop/run 参数错误保留用法且没有条目编号)$ scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 atb --help 正常输出且全文没有条目编号
ok 2 - SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号
ok 3 - SC-07 独立 loop 帮助保留复跑说明且没有条目编号
ok 4 - SC-08 loop/run 参数错误保留用法且没有条目编号
````

- 2026-12-16T12:48:58.126Z · /Users/adichou/Documents/src/agent-team-board · 44861c5cfdea608a548fd808961df47a9a83e8f6 · `node --test --test-name-pattern ^(?:SC-02 子命令迁移提示报错与初始化输出全文没有条目编号)$ scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 子命令迁移提示报错与初始化输出全文没有条目编号
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261216-012/1797425186082-a77ec520`。
