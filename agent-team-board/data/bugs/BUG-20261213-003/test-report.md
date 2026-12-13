# 测试报告 — BUG-20261213-003 ATB 帮助的全量复跑用法泄漏条目编号，帮助回归测试失败

- 时间：2026-12-13T05:55:14.261Z
- 执行者：BUG-20261213-003
- 测试框架：Node.js node:test / ESLint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261213-003
- 上报时工作区 HEAD：ab09290dffb5203227e3e778c46416154f72bd7f

引入来源 BUG-20261212-010（3dec04ae）。从总帮助和 loop/run 用法的复跑说明中移除内部编号。npm run lint 通过；node --test scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs 共 8 项通过，覆盖帮助别名、110 行格式和错误输出通道。未运行全量套件及实际 CLI 全量复跑。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-13T06:01:36.154Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261213-003 · 2ac6f2b68f62de3940674664cdcc1af386312700 · `npm run lint` · 通过（退出码 0）
- 2026-12-13T06:05:13.498Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261213-003 · 2ac6f2b68f62de3940674664cdcc1af386312700 · `node --test --test-name-pattern ^(?:SC-01 atb --help 正常输出且全文没有条目编号|SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号|SC-07 独立 loop 帮助保留复跑说明且没有条目编号|SC-08 loop/run 参数错误保留用法且没有条目编号)$ scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 atb --help 正常输出且全文没有条目编号
ok 2 - SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号
ok 3 - SC-07 独立 loop 帮助保留复跑说明且没有条目编号
ok 4 - SC-08 loop/run 参数错误保留用法且没有条目编号
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-13T06:05:14.761Z · /Users/adichou/Documents/src/agent-team-board · 94a63dd366066d3e80c2e74ff0f9e99fb889a169 · `node --test --test-name-pattern ^(?:SC-01 atb --help 正常输出且全文没有条目编号|SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号|SC-07 独立 loop 帮助保留复跑说明且没有条目编号|SC-08 loop/run 参数错误保留用法且没有条目编号)$ scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 atb --help 正常输出且全文没有条目编号
ok 2 - SC-05 atb help 与 atb -h 输出同一份用法且没有条目编号
ok 3 - SC-07 独立 loop 帮助保留复跑说明且没有条目编号
ok 4 - SC-08 loop/run 参数错误保留用法且没有条目编号
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261213-003/1797141695905-ab245214`。
