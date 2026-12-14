# 测试报告 — BUG-20261214-005 定时任务自动提 Bug 去重范围过宽，且失败记录被追加到已合入的 Bug 单上

- 时间：2026-12-14T07:00:08.887Z
- 执行者：BUG-20261214-005
- 测试框架：node:test + Playwright（litenvi-node v2）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261214-005
- 上报时工作区 HEAD：1afb695a484cd7297f262cf7ccf47216abe9363b

已修复并全绿。改动：scripts/lib/cron-tasks.mjs 两条提单通路统一收口——① 已合入排除（EXPECT-01/02/05）：f_findOpenAutoBug 与 i_ensureMainTestBug 复用 commit-store i_committedItemIndex（core f_isItemMerged 同源）跳过有 phase=committed 留痕的旧单，找不到承接单自然走新建待接受分支，不写入、不尝试退回；追加/退回顺序（REQ-20261207-001 行为）未动；② 去重收窄（EXPECT-03）：失败用例只比对 README「- 失败用例：」登记行名字集合（精确匹配），摘要/耗时清单不再命中。引入来源：REQ-20261030-001（去重判据自 SPEC-09 起就是 README 全文 includes）+ REQ-20261207-001（先追加后退回、追加前无承接判断），均已 atb list 核验。验证：npm run lint 0 错 0 警；本单 3 条用例单跑×3 全绿；与同族 4 文件并行 12/12 全绿；SC-RET-01～09 回归 9/9 全绿。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-14T07:04:09.060Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261214-005 · de91a22e5c5ca5d5329a41d3693604e9d6c407a5 · `npm run lint` · 通过（退出码 0）
- 2026-12-14T07:06:17.042Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261214-005 · de91a22e5c5ca5d5329a41d3693604e9d6c407a5 · `node --test --test-name-pattern ^(?:SC-02 已合入旧单真复发不写入不退回并新建Bug|SC-01 摘要清单里的用例名不命中去重应新建Bug)$ scripts/tests/ui/tasks/cron-auto-bug-dedup-bug-20261214-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 摘要清单里的用例名不命中去重应新建Bug
ok 2 - SC-02 已合入旧单真复发不写入不退回并新建Bug
````

- 2026-12-14T07:06:18.479Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261214-005 · de91a22e5c5ca5d5329a41d3693604e9d6c407a5 · `node --test --test-name-pattern ^(?:SC-03 已合入同版本发布前main测试Bug不承接追加并新建)$ scripts/tests/ui/build/main-test-bug-merged-bug-20261214-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 已合入同版本发布前main测试Bug不承接追加并新建
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-14T07:06:20.437Z · /Users/adichou/Documents/src/agent-team-board · d3abba6804ae607002614d423fe014e121b93f25 · `node --test --test-name-pattern ^(?:SC-02 已合入旧单真复发不写入不退回并新建Bug|SC-01 摘要清单里的用例名不命中去重应新建Bug)$ scripts/tests/ui/tasks/cron-auto-bug-dedup-bug-20261214-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 摘要清单里的用例名不命中去重应新建Bug
ok 2 - SC-02 已合入旧单真复发不写入不退回并新建Bug
````

- 2026-12-14T07:06:21.838Z · /Users/adichou/Documents/src/agent-team-board · d3abba6804ae607002614d423fe014e121b93f25 · `node --test --test-name-pattern ^(?:SC-03 已合入同版本发布前main测试Bug不承接追加并新建)$ scripts/tests/ui/build/main-test-bug-merged-bug-20261214-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 已合入同版本发布前main测试Bug不承接追加并新建
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261214-005/1797231848942-5602406b`。
