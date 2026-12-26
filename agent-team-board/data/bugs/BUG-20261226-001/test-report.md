# 测试报告 — BUG-20261226-001 已发布版本中自动完成被跳过的条目仍是已合入，被新版本计划的自动范围再次捞入，创建新版本报「已纳入版本 …，不可重复纳入」

- 时间：2026-12-26T01:22:40.358Z
- 执行者：dev-worker-1
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261226-001
- 上报时工作区 HEAD：dedddea93f419be00251b3964b829b71fa23e61f

修复 i_mergedScope（scripts/lib/release-stability.mjs）：装配「当前已合入条目」时排除已随已发布版本发出的条目——按 i_isReleased 判定已发布，取固化清单 items.json，缺失/损坏回退版本记录清单；未发布计划不排除，占用校验与文案不变。创建版本计划、读取未发布计划范围、发布检查需求依据清单三处同步。引入来源：REQ-20261215-004（atb list 核验存在）。验证：npm run lint 0 错误 0 警告；本单用例 release-scope-released-bug-20261226-001 5/5 通过（原 4 红 1 绿转全绿，连跑 5 遍稳定）；受影响既有用例 release-plan-create-req-20261215-004、release-stability-req-20261215-004、release-autodone-scope-bug-20261218-020 复跑全绿（四文件合计 18/18）。未跑全量 npm test（v2 口径）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-26T01:23:08.798Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261226-001 · dedddea93f419be00251b3964b829b71fa23e61f · `npm run lint` · 通过（退出码 0）
- 2026-12-26T01:25:10.967Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261226-001 · dedddea93f419be00251b3964b829b71fa23e61f · `node --test --test-name-pattern ^(?:SC-01 已发布固化清单里的已合入条目不进新版本范围且创建成功|SC-02 固化清单里已合入与已完成的条目都不进新版本范围|SC-03 未发布计划的范围装配同样排除已发布固化条目|SC-04 固化清单缺失时按版本记录自带清单排除)$ scripts/tests/ui/build/release-scope-released-bug-20261226-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已发布固化清单里的已合入条目不进新版本范围且创建成功
ok 2 - SC-02 固化清单里已合入与已完成的条目都不进新版本范围
ok 3 - SC-03 未发布计划的范围装配同样排除已发布固化条目
ok 4 - SC-04 固化清单缺失时按版本记录自带清单排除
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-26T01:46:55.691Z · /Users/adichou/Documents/src/agent-team-board · 931b94389d243f728c23f22a210e29e061c001b8 · `npm run lint` · 通过（退出码 0）
- 2026-12-26T01:48:53.310Z · /Users/adichou/Documents/src/agent-team-board · 931b94389d243f728c23f22a210e29e061c001b8 · `node --test --test-name-pattern ^(?:SC-01 已发布固化清单里的已合入条目不进新版本范围且创建成功|SC-02 固化清单里已合入与已完成的条目都不进新版本范围|SC-03 未发布计划的范围装配同样排除已发布固化条目|SC-04 固化清单缺失时按版本记录自带清单排除)$ scripts/tests/ui/build/release-scope-released-bug-20261226-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已发布固化清单里的已合入条目不进新版本范围且创建成功
ok 2 - SC-02 固化清单里已合入与已完成的条目都不进新版本范围
ok 3 - SC-03 未发布计划的范围装配同样排除已发布固化条目
ok 4 - SC-04 固化清单缺失时按版本记录自带清单排除
````


已合回，代码检视失败：复验期间 dev 已前进（本次选定 931b94389d243f728c23f22a210e29e061c001b8，现为 ea8972a8b61691387dee633153173f148a1dc360），本次结果作废，请重新选定版本后再复验

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261226-001/1798248188708-7ca0d1f9`。
