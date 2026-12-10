# 测试报告 — BUG-20261126-001 test-cases.md 登记数、覆盖率报告用例数与代码检视用例总数三者不一致

- 时间：2026-11-28T13:34:18.644Z
- 执行者：zcode-batch-139-1
- 测试框架：node:test + @playwright/test
- 覆盖率：0%

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261126-001
- 上报时工作区 HEAD：fbbc262910c0267e31099809863ad331e20d5c37

三个用例数统一以 test-cases.md 登记引用为准：覆盖率统计与检视用例总数按登记口径（停放实现保留），本轮补页面「测试用例变更」一行的两处说明——无登记引用时显示「用例总数：无法统计（无登记引用）」、失效登记引用注明个数与方法名并在悬停里逐条给原因，中英文同步。lint 全仓通过；本单 6 例与受影响既有用例全部通过。引入来源 BUG-20261124-001。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T13:34:20.631Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261126-001 · fbbc262910c0267e31099809863ad331e20d5c37 · `npm run lint` · 通过（退出码 0）
- 2026-11-28T13:34:27.939Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261126-001 · fbbc262910c0267e31099809863ad331e20d5c37 · `node --test --test-name-pattern ^(?:SC-05 无登记引用时页面在原位置说明原因|SC-06 失效登记引用时页面注明个数与方法名)$ scripts/tests/ui/requirements/case-count-consistency-bug-20261126-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 无登记引用时页面在原位置说明原因
ok 2 - SC-06 失效登记引用时页面注明个数与方法名
````


## 合回后复验

依赖安装尚未运行。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261126-001/1795872860551-1e1c8c08`。
