# BUG-20261214-005 用例

## 用例统计

- 总用例数：3，均为红灯用例，无占位用例。SC-01 / SC-02 是上一轮分析（承接状态集挂起前）登记的，本轮续跑按规则随新登记一起重新核验红灯；SC-03 是本轮（2026-12-14 续跑，承接状态集确认为口径 B 后）新登记的。另有豁免说明 2 处（EXPECT-01 的既有承接分支、EXPECT-04 整条，见下）。
- EXPECT-01（承接状态集，人工已确认口径 B）：SC-02 覆盖其中「待测试且已合入 dev 不承接、新建兜底」的新增分支，用例块见 EXPECT-02 条目（主分组，统计只计一次，本条目内重复列出编号以便对照）；「待接受 / 已接受承接不动」与「已计划 / 开发中承接后退回」是 REQ-20261207-001 已发布行为，由其 SC-RET-03 / SC-RET-04 与 SC-RET-01 / SC-RET-02 守护，护栏用例不登记。
- EXPECT-02（已合入的单不再被写入追加记录）：SC-02，1 条，红灯。
- EXPECT-03（去重只认真正的失败记录）：SC-01，1 条，红灯。
- EXPECT-04（真正的复发仍然追加）：豁免，不设编号规格项、不设专用用例——既有行为保持，REQ-20261207-001 的 SC-RET-03 / SC-RET-04 已守护「已接受 / 待接受的旧单命中登记用例即追加、状态不动」，其种子正文就是「- 失败用例：」行形态，去重收窄后这些用例仍应全绿；本单不重复登记护栏用例（README 期望行为一节有同样的豁免说明）。
- EXPECT-05（发布前 main 全量测试通路同口径）：SC-03，1 条，红灯（本轮新登记）；其中「未合入的已计划 / 开发中仍承接退回」分支是 REQ-20261207-001 SPEC-06 既有行为，由 SC-RET-07 守护，不另行登记。
- 涉及测试文件与方法：
  - `scripts/tests/ui/tasks/cron-auto-bug-dedup-bug-20261214-005.test.mjs`：`testSummarySlowListNameDoesNotDedupAppend`（SC-01）、`testMergedAutoBugNotAppendedAndNewBugFiled`（SC-02）。
  - `scripts/tests/ui/build/main-test-bug-merged-bug-20261214-005.test.mjs`：`testMergedMainTestBugNotAppendedAndNewBugFiled`（SC-03）。
- 用例影响：全部为**新增**，无既有用例修改或删除。口径 B 下 REQ-20261207-001 的规格与已登记用例（SC-RET-01～09）无需修订，且须作为本单的回归约束保持全绿：去重收窄（EXPECT-03）只把命中范围从「README 全文」缩到「- 失败用例：」登记行，SC-RET 系列种子本来就以该行形态登记失败用例（发布路径 SC-RET-07 种子为登记标记 + 版本行），收窄后仍命中；合入排除（EXPECT-01 / 02 / 05）只排除「已合入」现场，SC-RET 系列没有播种过合并账本留痕，不在排除范围。
- 通道覆盖说明（影响通道盘点）：失败记录经两条通道到达用户——定时任务全量测试（EXPECT-01～04）与发布前 main 全量测试（EXPECT-05），两通道各有着落。对象（失败用例名）出现在旧单 README 的非登记位置（结果摘要、耗时告警清单）是把旧名字带回误命中的唯一通道，由 EXPECT-03 堵住；正文其余叙述性提及随「只认登记行」口径一并排除，不另设场景。
- 当前执行结果（红灯证据）：
  - `node --test scripts/tests/ui/tasks/cron-auto-bug-dedup-bug-20261214-005.test.mjs` → 2 failed。SC-01 败在「应新建 Bug」（实际命中旧单、没有新单）；SC-02 败在「不得写受阻原因」（实际写入追加记录且 `bugReturnError` 落了「已合入 dev，不能退回」，正是事故现场签名；基线已核对播种的合并账本被列表接口判为 `mergeState: 'merged'`）。
  - `node --test scripts/tests/ui/build/main-test-bug-merged-bug-20261214-005.test.mjs` → 1 failed。SC-03 败在「不得写受阻原因」（实际把追加记录写进已合入旧单、`mainTest.bugReturnError` 落了「已合入 dev，不能退回」；基线同样核对过播种合并账本被判为已合入）。

## 具体用例

### EXPECT-01 定时任务提单时按旧单状态与合回留痕决定承接：待接受、已接受的单承接追加且状态保持不动；已计划、开发中且未合入 dev 的单承接追加并自动退回已接受；待测试且已合入 dev（合并账本有归属该单、phase=committed 留痕）的单不承接追加、不尝试退回，直接新建待接受 Bug 单；找不到可承接的单时同样新建。

本条三个分支的归宿：「待测试且已合入 dev 不承接、新建兜底」是本单新行为，由 SC-02 逐项断言（用例块见下与 EXPECT-02 条目，主分组在 EXPECT-02，统计只计一次）；「待接受 / 已接受承接不动」「已计划 / 开发中承接后退回」是 REQ-20261207-001 已发布行为，由其 SC-RET-03 / SC-RET-04、SC-RET-01 / SC-RET-02 守护，护栏用例不登记。

##### SC-02 已合入旧单真复发不写入不退回并新建Bug

- 对应预期：EXPECT-01 的「待测试且已合入 dev 不承接、新建兜底」分支（同一用例兼及 EXPECT-02，主分组见 EXPECT-02 条目）。
- 前置数据：播种开发中已上报待测试的自动 Bug（owner + agentCompletedAt + lastReport + 认领锁，README 含自动登记标记与「- 失败用例：」登记行）；合并账本播种 `runtime/commits/runs/run-seed-merge-902/run.json`（`phase=committed`、归属旧单），即 `core.mjs` `f_isItemMerged` 的判定事实。
- 真实入口操作：定时任务到期触发一轮全量测试（npm 命令替身返回失败 TAP），本轮失败的用例名就是旧单登记过的那条（真复发，排除「去重收窄」的干扰）；基线先经公开列表接口核对旧单被判为 `mergeState: 'merged'`。
- 明确预期：旧单 README 与运行前逐字一致、状态 / 上报标记 / 认领锁不变；新建一张**待接受** Bug 承接本次失败，正文按「- 失败用例：」口径登记；运行记录 `bugIds` 只关联新单、`bugReturnError` 为空（明细与复制文本不再出现「已合入 dev，不能退回」）。
- 独立观测：旧单 README 文件内容（逐字比对）、旧单状态文件与锁文件、新单状态文件与 README、`runtime/cron/runs.json` 账本字段。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-auto-bug-dedup-bug-20261214-005.test.mjs` · `testMergedAutoBugNotAppendedAndNewBugFiled`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-auto-bug-dedup-bug-20261214-005.test.mjs",
  "method": "testMergedAutoBugNotAppendedAndNewBugFiled"
}
```

### EXPECT-02 已合入的旧单不再被写入追加记录：README 与运行前逐字一致，状态、认领者、上报标记、认领锁不变，运行记录不再出现「已合入 dev，不能退回」的受阻提示；新建的待接受 Bug 单承接本次失败，运行记录 bugIds 只关联新单。

##### SC-02 已合入旧单真复发不写入不退回并新建Bug

- 对应预期：EXPECT-02（主分组；兼及 EXPECT-01 的合入分支）。
- 前置数据：播种开发中已上报待测试的自动 Bug（owner + agentCompletedAt + lastReport + 认领锁，README 含自动登记标记与「- 失败用例：SC-MRG-01 已修复又复发的失败用例」登记行）；合并账本播种 `runtime/commits/runs/run-seed-merge-902/run.json`（`phase=committed`、归属旧单），即 `core.mjs` `f_isItemMerged` 的判定事实。
- 真实入口操作：定时任务到期触发一轮全量测试（npm 命令替身返回失败 TAP），本轮失败的用例名就是旧单登记过的那条（真复发，排除「去重收窄」的干扰）；基线先经公开列表接口核对旧单被判为 `mergeState: 'merged'`。
- 明确预期：旧单 README 与运行前逐字一致、状态 / 上报标记 / 认领锁不变；新建一张**待接受** Bug 承接本次失败，正文按「- 失败用例：」口径登记；运行记录 `bugIds` 只关联新单、`bugReturnError` 为空（明细与复制文本不再出现「已合入 dev，不能退回」）。
- 独立观测：旧单 README 文件内容（逐字比对）、旧单状态文件与锁文件、新单状态文件与 README、`runtime/cron/runs.json` 账本字段。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-auto-bug-dedup-bug-20261214-005.test.mjs` · `testMergedAutoBugNotAppendedAndNewBugFiled`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-auto-bug-dedup-bug-20261214-005.test.mjs",
  "method": "testMergedAutoBugNotAppendedAndNewBugFiled"
}
```

### EXPECT-03 去重只认真正的失败记录：判定同一失败只比对旧单 README 里「- 失败用例：」行登记的用例名，结果摘要与耗时告警清单里的用例名不算命中；用例名仅在耗时清单出现过的，旧单不被写入并保持原状态，新建待接受 Bug 单承接本次失败。

##### SC-01 摘要清单里的用例名不命中去重应新建Bug

- 对应预期：EXPECT-03。
- 前置数据：播种**待接受**的自动 Bug（README 含自动登记标记、一条真正的「- 失败用例：SC-OLD-01 旧单登记过的失败用例」登记行，以及 671 条用例的耗时告警摘要清单——按真实形状造：噪声在前、目标用例名混在列表中后段，复刻事故现场「摘要清单里 671 条耗时用例名」）。
- 真实入口操作：定时任务到期触发一轮全量测试（npm 命令替身返回失败 TAP），本轮失败的用例名**只**出现在旧单摘要的耗时告警清单里，不在其失败用例登记行。
- 明确预期：旧单 README 与运行前逐字一致、保持待接受；新建一张**待接受** Bug 承接本次失败并在正文登记「- 失败用例：」；运行记录 `bugIds` 只关联新单。
- 独立观测：旧单 README 文件内容（逐字比对）与状态文件、新单状态文件与 README、运行账本 `bugIds`。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-auto-bug-dedup-bug-20261214-005.test.mjs` · `testSummarySlowListNameDoesNotDedupAppend`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-auto-bug-dedup-bug-20261214-005.test.mjs",
  "method": "testSummarySlowListNameDoesNotDedupAppend"
}
```

### EXPECT-05 发布前 main 全量测试通路同口径：同版本的自动 Bug 已合入 dev 时不再承接追加——不写入、不尝试退回（发布运行记录 mainTest.bugReturnError 不出现「已合入 dev，不能退回」），新建待接受 Bug 单承接本次失败，发布结论不变；未合入的已计划、开发中单仍照常承接追加并自动退回已接受。

##### SC-03 已合入同版本发布前main测试Bug不承接追加并新建

- 对应预期：EXPECT-05 的「已合入不承接」分支；「未合入仍承接退回」分支由 REQ-20261207-001 SC-RET-07 守护（既有行为，不登记护栏）。
- 前置数据：播种开发中已上报待测试的发布前 main 全量测试自动 Bug（README 含登记标记、`- 版本：v1.2.3` 版本行与「- 失败用例：」登记行；状态文件带 owner + agentCompletedAt + lastReport，认领锁在场）；合并账本播种 `runtime/commits/runs/run-seed-merge-903/run.json`（`phase=committed`、归属旧单）。
- 真实入口操作：在发布页对该版本点「发布」并通过二次确认（npm 命令替身：安装成功、全量测试返回失败 TAP，失败用例名就是旧单登记过的那条）；基线先经公开列表接口核对旧单被判为 `mergeState: 'merged'`。
- 明确预期：旧单 README 与运行前逐字一致、状态 / 上报标记 / 认领锁不变；新建一张**待接受** Bug 承接本次失败（正文带登记标记、版本行与「- 失败用例：」登记）；发布运行记录 `mainTest.bugIds` 只关联新单、`bugReturnError` 为空（不再出现「已合入 dev，不能退回」）；发布仍记失败、版本保持未发布。
- 独立观测：旧单 README 文件内容（逐字比对）、旧单状态文件与锁文件、新单状态文件与 README、发布运行账本 `runtime/builds/publish-runs/<id>/run.json` 的 `mainTest` 字段、版本记录的 release 状态。
- 实际文件/方法：`scripts/tests/ui/build/main-test-bug-merged-bug-20261214-005.test.mjs` · `testMergedMainTestBugNotAppendedAndNewBugFiled`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/main-test-bug-merged-bug-20261214-005.test.mjs",
  "method": "testMergedMainTestBugNotAppendedAndNewBugFiled"
}
```
