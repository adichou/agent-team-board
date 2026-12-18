# BUG-20261218-017 REQ-20261218-006 合回后主干全量测试新增 11 条稳定失败：测试替身与夹具未随栈目录改造适配

- 状态：submitted（待人工接受）
- 归属：REQ-20261218-006 的收口疏漏（该单已合入，补修另立本单）
- 创建：2026-12-18T08:46:33.757Z
- 来源：合回后全量测试失败，经只读诊断定因后登记

## 现象

REQ-20261218-006 合回 fix-timer 后，主干全量测试的失败数从 1 条变成 13 条。逐条单独重跑后，其中 11 条稳定失败，1 条是偶发，1 条是已知的老问题。

产品行为本身没有坏：006 的设计是让定时测试的 lint 与覆盖率步骤改走「栈目录」提供的命令，主干上的行为符合它的规格。问题出在测试一侧没有跟着改完——006 合回时适配了 48 个测试文件，漏掉了另一批。

## 复现步骤

1. 在 fix-timer 主干（006 合回之后）执行 `npm test`。
2. 对比上一轮全量测试：失败从 1 条增加到 13 条。

## 失败清单与根因

**第一类：测试替身还是旧接线（5 条，稳定失败）**

| 测试文件 | 失败用例 |
| ---- | ---- |
| scripts/tests/bin/tasks/cron-abort-group-kill-bug-20261204-006.test.mjs | SC-BUG6-01 |
| scripts/tests/bin/tasks/cron-shutdown-cleanup-bug-20261204-006.test.mjs | SC-BUG6-03 |
| scripts/tests/bin/tasks/cron-shutdown-paths-bug-20261204-006.test.mjs | SC-BUG6-QA05、QA06、QA07 |
| scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs | testDeferredMergeBackCaughtUpByServerTimerWithoutPageRequests |

这些测试仍然替换 `npm` 命令、等 `npm run lint` 和 `npm test` 进程出现。而 006 之后，lint 步骤直接执行 `eslint .`，不再经过 npm；覆盖率步骤直接调 `node --test --experimental-test-coverage`。替身永远等不到要拦截的进程，15 秒后超时。QA07 落成失败是连带结果：`eslint` 没有被替换，子进程启动失败。

006 适配的是 `scripts/tests/ui/tasks/` 下的 48 个文件，这 4 个在 `scripts/tests/bin/tasks/` 下，恰好漏掉。

**第二类：测试夹具缺 package.json（4 条，稳定失败）**

scripts/tests/ui/requirements/req-detail-testcase.test.mjs 的 SC-CASES-TAB-06、07、08、09。

006 新增了一道闸门：识别不出项目用什么技术栈时，判定为「不支持覆盖率」，不跑命令也不写报告。这 4 条用例的夹具项目里没有 package.json，所以识别不出栈，等命令的超时、拿到的结果为空、报告文件不存在。同目录的 case-count 测试在夹具里种了 package.json，是现成的参照写法。

**第三类：断言与有意的行为变更冲突（1 条，稳定失败，需要人工决定）**

scripts/tests/ui/requirements/case-count-consistency-bug-20261126-001.test.mjs 的 SC-01（覆盖率统计只计登记用例）。

006 的设计是「输出里有覆盖率表时，保留表格原文」。旧断言要求「全部覆盖时显示空态提示」，两者冲突：现在输出里有表时不再显示空态。这是有意的展示行为变更，但 006 的用例文档写的是「既有断言全部保持通过」，与事实不符。

**不在本单范围**

- scripts/tests/ui/tasks/cron-idle-catchup-stop-bug-20261212-008.test.mjs：已知老问题，已发布的 litenvi-node 1.2.0 缺 `liteTimer.t_pendingCount`，要等依赖发版后升级。
- scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs 的 SC-07：偶发，单独跑和重跑都通过，是对时序敏感的按钮断言，与 006 无关。偶发本身是否另行处理由人工决定。

## 期望行为

- 第一类：4 个测试文件的替身改成栈命令的接线方式，参照 `scripts/tests/ui/tasks/` 里已适配的写法。
- 第二类：给夹具项目补上 package.json。
- 第三类：见下方「需要人工决定」。
- 修完后主干全量测试只剩 litenvi 那一条已知失败。

## 已决定：第三类的修法

2026-12-18 用户决定 SC-01 **改测试断言**：承认 006 的新展示行为，全绿且有表时显示表格、不显示空态。产品代码不动，006 的规格不修订。

分析轮与开发轮按此执行，不要再就此发起人工确认：把这条用例的断言改成「全绿且有表时显示表格原文、不显示空态提示」；空态提示只在输出里没有覆盖率表时出现，这一分支若原用例有检查则保留。这条用例属于已确认用例，修订它的断言要走分析轮的用例修订流程并写明修订原因（用户裁定），开发轮不要直接改断言。

未采用的另一种修法是改产品（全绿且有表时表格与空态提示同时显示），不实施。
