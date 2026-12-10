# 测试用例 — REQ-20261207-001 定时测试向既有自动 Bug 追加失败记录后，自动把该 Bug 退回已接受

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。规格编号与 README「规格」节一一对应。

## 用例统计

- **总数**：登记红灯用例 7 条（本单新行为，均实测断言红灯）；另有护栏断言 2 条（已接受 / 待接受不动的既有行为回归，验证实现不得越界，按「护栏用例不登记」口径不登记红灯、不占登记数，随套件 `npm test` 常驻）。
- **分组与数量**：
  - SPEC-01（按状态处理：已计划退回 / 已接受与待接受不动）：SC-01（红灯）+ 护栏 SC-RET-03 / SC-RET-04（不登记）；
  - SPEC-02（开发中已上报退回）：SC-02（红灯）；
  - SPEC-03（防呆不越过、原因入运行记录）：SC-03、SC-06、SC-07（红灯，分别覆盖未上报 / hold / 分析确认三类）；
  - SPEC-04（退回成败不改运行结论）：SC-03、SC-05（红灯，随各自场景断言运行结论）；
  - SPEC-05（受阻原因供人查看）：SC-04（红灯；反向分支由护栏 SC-RET-04 断言）；
  - SPEC-06（发布前 main 全量测试同口径）：SC-05、SC-06、SC-07（红灯）。
- **涉及文件与方法**：
  - `scripts/tests/ui/tasks/cron-auto-bug-return-req-20261207-001.test.mjs`（ui 分区）：testPlannedAutoBugReturnsToAcceptedAfterAppend、testReportedAutoBugReturnsToAcceptedAfterAppend、testAcceptedAutoBugStaysAfterAppend（护栏）、testSubmittedAutoBugStaysAndNoBlockedLine（护栏）、testUnreportedAutoBugNotReturnedWithReasonInRun、testBlockedReasonVisibleInDetailAndCopy；
  - `scripts/tests/ui/build/main-test-bug-return-req-20261207-001.test.mjs`（ui 分区）：testMainTestBugReturnsToAcceptedAfterAppend、testHeldMainTestBugNotReturnedWithReasonRecorded、testWaitingConfirmMainTestBugNotReturnedWithReasonRecorded。
- **用例影响**：全部为**新增**。核查过两条既有追加通路的相关用例——REQ-20261030-001 的 SC-CR-06（同用例再次失败追加不重复提单）与 REQ-20261201-009 的 SC-03（同版本重跑追加）：本单不改「去重识别」与「追加正文」的输入与预期（只在追加成功之后新增状态动作与落账字段），上述用例输入、断言均不受影响，保留原样，不修改、不删除。
- **交回分析修订（2026-12-07，run-20261207-211046-0b0e）**：SC-RET-06（testBlockedReasonVisibleInDetailAndCopy）里「复制文本应就绪」的轮询断言误写成 `.truthy()`——这不是 Playwright expect 的 API，正确写法是 `.toBeTruthy()`，运行到该行必抛 TypeError。这是用例代码笔误，与实现无关：开发轮 run-20261207-844 查明后按流程交回分析。佐证有二：同文件 SC-RET-04 第 314 行同一场景用的就是 `.toBeTruthy()` 且实测通过；SC-RET-06 前面的两条明细断言（明细展示受阻行、含单号）也已实测通过，只有复制文本的正向断言从未真正执行到。修订动作：把该行改为 `.toBeTruthy()`，断言语义不变（轮询等待剪贴板内容就绪）；其余用例与规格一字未动。
- **入口与装配（ui 分区）**：`uiTest.startup` 为 `atb serve`（package.json bin.atb → bin/atb），首页 `http://127.0.0.1:{port}/`（动态端口，经 i_openBoard 装配后进入）。helper 链：`scripts/tests/lib/lite-board.mjs`（i_openBoard：lite 四门面内存卷 + spawn `atb serve` + 浏览器导航首页）→ `scripts/tests/lib/lite-build-util.mjs`（i_openBuild：版本种子 + 进入发布步）→ `scripts/tests/lib/publish-remote.mjs`（可推送测试远端）。环境边界经 litenvi-node：npm 用户命令替身交付受控 TAP（命令边界）；node 重跑进程经 `t_onRun` 截获；时钟经 node:module register hook 向 scripts/lib/cron-tasks.mjs 注入 lite-timer，`ATB_CRON_TICK_MS=100` 加速到期检查，无裸睡眠。既有自动 Bug 按运行时状态文件形状播种（只写初始条件）。
- **未覆盖范围**：SPEC-02 的「工作区按既有通道停放」不断言停放细节（该通道由 REQ-20261204-005 既有用例守护，本单只约定走同一通道）；定时任务路径的 hold / 等待确认受阻不可达——项目有这两类在途时整轮按既有口径延后（f_findCronBlocker），这两类改由发布路径覆盖（SC-06 / SC-07）；「运行中途并发出现 hold」的竞态现场未单独造例，判定走同一既有防呆。
- **本轮执行命令**（在条目工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-001` 下）：
  - 原分析轮：`node --test scripts/tests/ui/tasks/cron-auto-bug-return-req-20261207-001.test.mjs`（4 条红灯 + 2 条护栏绿，退出码 1）；
  - 原分析轮：`node --test scripts/tests/ui/build/main-test-bug-return-req-20261207-001.test.mjs`（3 条红灯，退出码 1）；
  - 原分析轮 lint：`npx eslint --max-warnings 0 scripts/tests/ui/tasks/cron-auto-bug-return-req-20261207-001.test.mjs scripts/tests/ui/build/main-test-bug-return-req-20261207-001.test.mjs`（0 错误 0 警告）；
  - 修订轮复验：`node --test --test-name-pattern "SC-RET-06" scripts/tests/ui/tasks/cron-auto-bug-return-req-20261207-001.test.mjs`（通过）与全文件 `node --test scripts/tests/ui/tasks/cron-auto-bug-return-req-20261207-001.test.mjs`（6 条全过）；修订轮 lint 同上命令只跑定时任务文件（0 错误 0 警告）。
- **当前红灯（2026-12-07 实测断言消息）**：SC-01 / SC-02 / SC-05 红在「追加后应自动退回已接受：planned / in-progress」（状态未退回）；SC-03 / SC-06 / SC-07 红在「运行记录应写明受阻单号：undefined」（账本无 bugReturnError / mainTest.bugReturnError 字段）；SC-04 红在「基线：本次运行应落受阻原因」。实现落地后各例转绿；若只做退回而漏清理（锁残留、lastReport 未清）、漏落账（原因缺失）或越过防呆，会红在对应断言上。
- **修订轮红绿现状（2026-12-07 实测）**：上面「当前红灯」是原分析轮（实现未做时）的事实记录，保留备查。笔误修订时开发轮实现已随停放提交（1257535b）在本工作区分支上，按当前工作区状态实测：SC-RET-06 单跑通过，定时任务文件 6 条用例全绿——即实现已把原 4 条红灯转为绿，SC-RET-06 修订后也真正执行到了复制文本断言并通过。发布路径文件（SC-05 / SC-06 / SC-07）本轮未动、未复跑，仍按原分析轮记录为准。

## 具体用例

### SPEC-01 追加成功后按 Bug 当前状态处理：已计划自动退回已接受；已接受与待接受保持原状、不替人接受。

既有自动 Bug（未 done、正文带自动登记标记与同一失败现场）被追加失败记录成功后，处于已计划时系统立即按既有「退回已接受」通路退回：状态回 accepted，owner / agentCompletedAt / lastReport 清空，认领锁删除、实施占用释放，历史新增系统触发的「→ 已接受」记录（备注含「追加失败记录」与本次运行编号），完善索引置未完善，追加记录原文保留。已接受的不产生重复退回历史；待接受的保持 submitted、不替人接受；两类现场的追加记录都照常写入。

##### SC-01 已计划自动 Bug 追加失败记录后自动退回已接受

- 对应规格：SPEC-01 已计划分支（正常流程）+ SPEC-04（运行结论不受退回影响）。
- 前置数据：内存看板播种已计划自动 Bug BUG-20261001-009（正文含「- 来源：定时任务自动登记（REQ-20261030-001）」标记与失败用例名「CR-RET-01 示例失败用例」）+ 认领锁。
- 真实入口操作：经页面装配创建定时任务（POST /api/cron-tasks），虚拟时钟推进跨触发分钟，npm 替身返回失败 TAP（重跑两轮仍失败）。
- 预期：运行 failed 且 bugIds 关联该 Bug；Bug 状态 accepted、owner / agentCompletedAt / lastReport 为 null、认领锁删除；历史含「已计划 → 已接受」且备注含「追加失败记录」与运行编号；完善索引 state=unrefined；正文含「## 追加失败记录」与新错误信息；运行摘要仍为「npm test 失败」且无 bugReturnError。
- 独立观测：runtime/status/BUG-20261001-009.json（状态、字段、history）、runtime/.locks 锁文件、runtime/refine/states.json、data/bugs/BUG-20261001-009/README.md、runtime/cron/runs.json。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-auto-bug-return-req-20261207-001.test.mjs` 的 testPlannedAutoBugReturnsToAcceptedAfterAppend（用例名 SC-RET-01）。

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-auto-bug-return-req-20261207-001.test.mjs", "method": "testPlannedAutoBugReturnsToAcceptedAfterAppend"}
```

护栏断言（既有行为回归，不登记红灯，随套件守护）：同文件 testAcceptedAutoBugStaysAfterAppend（SC-RET-03：已接受 Bug 追加后状态不动、无重复历史、追加照常）与 testSubmittedAutoBugStaysAndNoBlockedLine（SC-RET-04：待接受保持 submitted、不写 bugReturnError、明细与复制文本不出现「自动退回未完成」）。

### SPEC-02 开发中（已上报）的自动 Bug：追加后同口径退回已接受。

开发中且已上报待测试（agentCompletedAt 在场）的既有自动 Bug 被追加失败记录成功后，按 SPEC-01 同口径退回与清理；带独立工作区的按既有「退回已接受」通道停放保留现场（该通道已有独立用例守护，本单不重复断言停放细节）。

##### SC-02 开发中已上报自动 Bug 追加后退回已接受并完成清理

- 对应规格：SPEC-02（正常流程）。
- 前置数据：播种开发中已上报现场（status=in-progress + owner=worker-a + agentCompletedAt + lastReport + 认领锁）。
- 真实入口操作：同 SC-01（定时任务失败一轮命中追加）。
- 预期：状态 accepted；owner / agentCompletedAt / lastReport 清空；认领锁删除；历史含「开发中 → 已接受」且备注含「追加失败记录」与运行编号；正文追加记录保留；运行仍 failed。
- 独立观测：同 SC-01 的状态文件与账本。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-auto-bug-return-req-20261207-001.test.mjs` 的 testReportedAutoBugReturnsToAcceptedAfterAppend（用例名 SC-RET-02）。

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-auto-bug-return-req-20261207-001.test.mjs", "method": "testReportedAutoBugReturnsToAcceptedAfterAppend"}
```

### SPEC-03 既有防呆拦下时不强行越过，原因写进本次运行记录。

未上报开发中、活跃待人工决策（hold）、未作答分析确认（waiting）三类现场不退回：追加记录照常保留，Bug 状态与认领现场原样不动（无部分残留），本次运行记录落账受阻原因——定时任务路径 `bugReturnError`、发布路径 `mainTest.bugReturnError`，内容含 Bug 单号与既有拦截文案的原因。项目有活跃 hold / 等待确认时定时任务整轮按既有口径延后，故第 2、3 类由发布路径覆盖（发布是用户手动动作，不受整轮延后影响）。

##### SC-03 开发中未上报不退回且原因写进运行记录（定时任务路径）

- 对应规格：SPEC-03 第 1 类 + SPEC-04（运行结论不变）。
- 前置数据：播种开发中未上报现场（status=in-progress + owner=worker-a，无 agentCompletedAt）+ 认领锁。
- 真实入口操作：同 SC-01。
- 预期：状态保持 in-progress、认领者与认领锁原样保留；正文追加记录保留；run.bugReturnError 含 BUG 单号且匹配「仍在开发中未上报」；运行仍 failed、摘要仍为「npm test 失败」。
- 独立观测：runtime/cron/runs.json（bugReturnError、status、summary）、状态文件与锁文件。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-auto-bug-return-req-20261207-001.test.mjs` 的 testUnreportedAutoBugNotReturnedWithReasonInRun（用例名 SC-RET-05）。

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-auto-bug-return-req-20261207-001.test.mjs", "method": "testUnreportedAutoBugNotReturnedWithReasonInRun"}
```

##### SC-06 待人工决策中的发布前 main 测试 Bug 不退回且原因落账（发布路径）

- 对应规格：SPEC-03 第 2 类 + SPEC-06（发布结论不变）。
- 前置数据：播种开发中已上报自动 Bug（正文含「- 来源：发布前 main 全量测试自动登记（REQ-20261201-009）」与「- 版本：v1.2.3」）+ 活跃 hold；main 带全量测试脚本的已合并版本。
- 真实入口操作：页面点「发布」→ 二次确认「确认发布」，npm 替身返回失败 TAP。
- 预期：发布 run.json status=failed、mainTest.bugIds 关联该 Bug；mainTest.bugReturnError 含单号且匹配「待人工决策中」；版本 release.confirmedAt 不存在；Bug 状态保持 in-progress、认领者与上报标记原样；正文恰追加 1 条失败记录。
- 独立观测：runtime/builds/publish-runs/<id>/run.json、状态文件、README。
- 实际文件/方法：`scripts/tests/ui/build/main-test-bug-return-req-20261207-001.test.mjs` 的 testHeldMainTestBugNotReturnedWithReasonRecorded（用例名 SC-RET-08）。

```code-ref-js
{"path": "scripts/tests/ui/build/main-test-bug-return-req-20261207-001.test.mjs", "method": "testHeldMainTestBugNotReturnedWithReasonRecorded"}
```

##### SC-07 未作答分析确认不退回且原因落账（发布路径）

- 对应规格：SPEC-03 第 3 类 + SPEC-06。
- 前置数据：同 SC-06 现场，防呆记录换成 waiting 的分析确认（kind=analyze）。
- 真实入口操作：同 SC-06。
- 预期：mainTest.bugReturnError 含单号且匹配「未作答的分析确认记录」；状态、上报标记原样；发布结论不变；追加照常。
- 独立观测：同 SC-06。
- 实际文件/方法：`scripts/tests/ui/build/main-test-bug-return-req-20261207-001.test.mjs` 的 testWaitingConfirmMainTestBugNotReturnedWithReasonRecorded（用例名 SC-RET-09）。

```code-ref-js
{"path": "scripts/tests/ui/build/main-test-bug-return-req-20261207-001.test.mjs", "method": "testWaitingConfirmMainTestBugNotReturnedWithReasonRecorded"}
```

### SPEC-04 退回成败不影响本次运行结论。

运行的成败、摘要、用例计数仍按测试结果判定；退回成功、受阻或退回动作本身抛错都不改变运行 status / summary，也不阻断运行收尾落账。本规格的断言随 SC-03（定时任务路径：受阻时运行仍 failed、摘要仍为「npm test 失败」）、SC-05（发布路径：退回成功时发布仍 failed、版本保持未发布）与 SC-01 / SC-02（退回成功后运行结论与摘要结构不变）一并验证。

豁免专用用例：本规格是横切结论约束，由 SC-01、SC-02、SC-03、SC-05 各自场景里的运行结论断言（status / summary / 版本未发布）逐例覆盖，不另起独立用例；上方引用登记其中覆盖受阻场景的 SC-03 用例。

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-auto-bug-return-req-20261207-001.test.mjs", "method": "testUnreportedAutoBugNotReturnedWithReasonInRun"}
```

### SPEC-05 受阻原因在界面上供人查看。

运行记录存在 bugReturnError 时，该轮「查看输出」明细（任务页与全局面板共用渲染）展示「自动退回未完成：<原因>」一行（含 Bug 单号），全局面板「复制」「复制结果与输出」文本包含同一行；没有 bugReturnError 时不显示、不复制。界面演示见条目目录 ui-demo.html。受阻行的正向展示由 SC-04 用例验证（见下）；无受阻不显示的反向分支由护栏 testSubmittedAutoBugStaysAndNoBlockedLine（SC-RET-04）断言，不登记红灯。

##### SC-04 受阻原因在查看输出与复制文本可见

- 对应规格：SPEC-05（界面展示）+ SPEC-03（基线受阻现场）。
- 前置数据：同 SC-03 的开发中未上报受阻现场。
- 真实入口操作：运行落终态后，任务页 → 定时任务签 → 展开运行结果区「查看输出」；再打开全局面板「定时测试结果」区点「复制结果与输出」并读剪贴板。
- 预期：明细出现「自动退回未完成」且含 BUG 单号；复制文本包含同一行与单号。
- 独立观测：页面明细区文本、剪贴板内容（配套账本 bugReturnError 基线断言）。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-auto-bug-return-req-20261207-001.test.mjs` 的 testBlockedReasonVisibleInDetailAndCopy（用例名 SC-RET-06）。

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-auto-bug-return-req-20261207-001.test.mjs", "method": "testBlockedReasonVisibleInDetailAndCopy"}
```

### SPEC-06 发布前 main 全量测试同口径适用。

发布前 main 全量测试的自动 Bug 追加失败记录后按 SPEC-01～SPEC-03 同口径处理：退回时清理与留痕同 SPEC-01（备注含发布运行编号）；受阻时 mainTest.bugReturnError 写明单号与原因；发布结论不变。

##### SC-05 发布前 main 全量测试追加后自动退回已接受且发布结论不变

- 对应规格：SPEC-06（正常流程）+ SPEC-04。
- 前置数据：播种已计划的发布前 main 全量测试自动 Bug（正文含登记标记与「- 版本：v1.2.3」）；九份发布文档与 package.json 真实提交进内存 main，dev 检出，配置可推送测试远端。
- 真实入口操作：页面选版本 → 发布步 → 「发布」→ 「确认发布」，npm 替身 install 成功、test 失败。
- 预期：Bug 状态 accepted、owner 清空；历史含「已计划 → 已接受」且备注含「追加失败记录」与发布运行编号；正文恰 1 条「## 追加失败记录」；发布 run.json status=failed、mainTest.bugIds 关联、无 bugReturnError；版本 release.confirmedAt 不存在。
- 独立观测：runtime/builds/publish-runs/<id>/run.json、状态文件、README、版本文件。
- 实际文件/方法：`scripts/tests/ui/build/main-test-bug-return-req-20261207-001.test.mjs` 的 testMainTestBugReturnsToAcceptedAfterAppend（用例名 SC-RET-07）。

```code-ref-js
{"path": "scripts/tests/ui/build/main-test-bug-return-req-20261207-001.test.mjs", "method": "testMainTestBugReturnsToAcceptedAfterAppend"}
```
