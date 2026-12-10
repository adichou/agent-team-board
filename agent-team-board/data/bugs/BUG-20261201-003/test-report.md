# 测试报告 — BUG-20261201-003 定时测试失败：35 条用例红灯，且结果被误报为「lint 失败、测试未运行」

- 时间：2026-12-01T04:39:42.783Z
- 执行者：zcode-cron-red-tests
- 测试框架：node --test + eslint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-003
- 上报时工作区 HEAD：4bd24994635feb3aadb16a5cbe79d57dc2854dc1

定时任务输出被截断时不再误报为 lint 失败：按完整输出是否超上限和保存范围内有无 TAP 用例行分四种情况处理，截断时摘要写明已截断、通过/失败总数记未知，无法判断时 lint.ok 记 null 并提截断类 Bug；界面卡片总数未知时不显示计数。命令页删除 atb pack 残留登记及两条词条。24 条样例注释与 SC-24 由分析阶段修订。引入来源：REQ-20261030-001（误报）、REQ-20261126-001（pack）、BUG-20261127-006（24 条）。新增 4 例由红转绿；cron 全部 + i18n 63 例、命令与三个修订文件 86 例通过；npm run lint 通过。REQ-20261001-002 的 9 条红灯留给该条目负责人。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-01T04:39:43.021Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-003 · 4bd24994635feb3aadb16a5cbe79d57dc2854dc1 · `npm run lint` · 通过（退出码 0）
- 2026-12-01T04:40:39.628Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-003 · 4bd24994635feb3aadb16a5cbe79d57dc2854dc1 · `node --test --test-name-pattern ^(?:SC-TR-01 输出截断且有失败用例时如实报告测试失败|SC-TR-02 输出截断但全部通过时仍说明已截断|SC-TR-03 输出截断且看不到用例结果时说明无法判断)$ scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-TR-01 输出截断且有失败用例时如实报告测试失败
ok 2 - SC-TR-02 输出截断但全部通过时仍说明已截断
ok 3 - SC-TR-03 输出截断且看不到用例结果时说明无法判断
````

- 2026-12-01T04:40:41.697Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-003 · 4bd24994635feb3aadb16a5cbe79d57dc2854dc1 · `node --test --test-name-pattern ^(?:SC-PK-01 命令目录不再列出已删除的pack)$ scripts/tests/ui/commands/command-pack-removed-bug-20261201-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PK-01 命令目录不再列出已删除的pack
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-01T04:40:43.954Z · /Users/adichou/Documents/src/agent-team-board · 5ca1eeb48494e100503bb2db7a7db8eca89da9af · `node --test --test-name-pattern ^(?:SC-TR-01 输出截断且有失败用例时如实报告测试失败|SC-TR-02 输出截断但全部通过时仍说明已截断|SC-TR-03 输出截断且看不到用例结果时说明无法判断)$ scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-TR-01 输出截断且有失败用例时如实报告测试失败
ok 2 - SC-TR-02 输出截断但全部通过时仍说明已截断
ok 3 - SC-TR-03 输出截断且看不到用例结果时说明无法判断
````

- 2026-12-01T04:40:46.327Z · /Users/adichou/Documents/src/agent-team-board · 5ca1eeb48494e100503bb2db7a7db8eca89da9af · `node --test --test-name-pattern ^(?:SC-PK-01 命令目录不再列出已删除的pack)$ scripts/tests/ui/commands/command-pack-removed-bug-20261201-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PK-01 命令目录不再列出已删除的pack
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261201-003/1796099982961-3f56dc24`。
