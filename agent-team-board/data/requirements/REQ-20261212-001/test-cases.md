# 测试用例 — REQ-20261212-001 AI 开发支持三个并发子代理并发开发

> TDD 流程：分析阶段登记红灯用例（功能未实现时断言失败），开发实现后跑绿。全部用真实 CLI 入口驱动生产逻辑，只控制环境边界（内存 Git 世界、npm lint 边界），不做源码字符串检查、不用占位断言。

## 用例统计

- **总数**：SC-01～SC-06 共 6 条，全部是首轮分析登记的红灯用例（run-20261212-150755-f62b 登记，当时 6 条全部失败于目标断言）。本轮（第二轮分析，首轮开发交回后）没有新登记用例，原因见下方「未覆盖范围」。
- **规格覆盖**：SPEC-01、SPEC-02 → SC-01；SPEC-03 → 无专用用例（豁免，见该条目）；SPEC-04 → SC-02；SPEC-05 → SC-03、SC-04；SPEC-06 → SC-05；SPEC-07 → SC-05（待全量相位）、SC-06；SPEC-08 → 由 SC-01～SC-06 的 check 断言覆盖，其中 SC-02 断言待合回计数与合回清单。
- **涉及文件**：`scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs`（bin 分区，6 个具名方法）。
- **入口与装配**：被测入口为 package.json bin 声明的 atb 命令；沿用 bin 分区既有 CLI 黑盒装配——litenvi 内存世界（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git + lite-cmd-os），模拟 Agent 经宿主终端工具执行完整 atb（i_createMockAgent，执行前过守卫）；npm 边界只装配 `npm run lint` 成功（收口合回验证用），不触发全量测试边界；条目状态与文档为夹具播种（内存卷样例世界，不是看板应用数据）。样例项目用不含 litenvi-node 的最小清单（本单验证并发与合回编排，不把用例登记等门槛混进来）。每个用例独立项目根（`atb-dev-concurrency-*` 临时根，t.after 清理），互不串扰。
- **本轮对夹具的修订**：`f_reportCycle` 原先把手写的 `test-report.md` 写进 `loop next` 返回的 `itemDir`——那是看板目录里的条目目录；`atb report` 又在工作区条目目录生成报告，两份内容不同，合回时冲突。现在夹具不手写报告，改为认领后在工作区写一个实现文件 `src/feat-<会话>.js`（与 worktree-lifecycle 等既有收口用例同口径），报告由 `atb report` 生成。用例断言未改。
- **用例影响（既有用例排查）**：首轮分析漏查了一项影响——开发并发度缺省为 3 之后，没有任何派发设置的样例项目会自动进入并发模式，于是「上报即合回」「在途互斥」「在途未收尾时核对提示待关注」这些现行流程的断言会变红。这些既有用例验证的正是本单 SPEC-03 要求保持不变的行为（并发度 = 1 的现行流程），处理方式是**缺省值维持 3、把它们的样例项目显式固定在并发度 = 1**：装配时写入派发设置 `codex.devConcurrency: 1`，用例断言一字未改。排查方法是对同一批测试文件在未改动的 dev 与本条目工作区各跑一遍、对比失败集合；下表是对比出来受影响的文件与用例。

| 用例编号与名称 | 实际文件 / 方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| worktree-lifecycle SC-07 批量收口同口径，运行记录留痕 | scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs / testBatchCloseoutMergesAndRecordsWorktree | SPEC-03（并发度 = 1 上报即合回） | 缺省变 3 后回执 autoCommit 由 committed 变 deferred，后续「工作区删除、运行账本记为已合回」断言连带失败 | 修改装配：`f_world` 写入并发度 = 1；断言未改。原因：本用例验证的是现行上报即合回流程 | `node --test scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` |
| worktree-lifecycle SC-14 Git 写入失败后合回失败，用原运行重试成功 | 同文件 / testMergeRetryAfterGitFailure | SPEC-03 | 上报不再当场合回，注入的提交失败不再发生，重试断言失去前提 | 同上（同文件装配） | 同上 |
| worktree-lifecycle SC-16 下一单从 dev 最新创建，不带停放条目的改动 | 同文件 / testNextRunStartsFromDevWithoutParkedChanges | SPEC-03 | 前置的上报未合回，dev 未推进 | 同上 | 同上 |
| worktree-lifecycle SC-49 重试合回会同步已前进的来源分支 | 同文件 / testRetrySyncsAdvancedSourceBranch | SPEC-03 | 首次上报应「保留现场」的前提变了（实际 deferred） | 同上 | 同上 |
| worktree-lifecycle 本单收口 SC-08 复验重试不重复合回或检视 | 同文件 / testCloseoutRetriesWithoutAnotherMerge | SPEC-03 | 复验重试以「上报已合回」为前提 | 同上 | 同上 |
| worktree-lifecycle 本单收口 SC-09 依赖安装失败后重试 | 同文件 / testCloseoutRetriesDependencyInstall | SPEC-03 | 同上 | 同上 | 同上 |
| worktree-lifecycle 本单收口 SC-10 单独重试失败的检视 | 同文件 / testCloseoutRetriesReviewOnly | SPEC-03 | 同上 | 同上 | 同上 |
| BUG-20261203-006 停下后人工重试可完成合回且不重复提交 | 同文件 / testRetryAfterGateStopsCompletesMerge | SPEC-03 | 人工重试合回以「上报未完成合回」为前提，并发模式下上报被延迟 | 同上 | 同上 |
| loop-next SC-12 终止本轮不影响在途运行并保留实施锁 | scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs / test_SC_12_终止本轮不影响在途运行并保留实施锁 | SPEC-03（并发度 = 1 在途互斥） | 并发模式改用并发位，断言的 `impl.lock` 不再出现 | 修改装配：`f_world` 写入并发度 = 1；断言未改。原因：本用例验证的是现行单在途流程 | `node --test scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs` |
| loop-next SC-22 在途运行不被重复派发且不产生新运行记录 | 同文件 / test_SC_22_在途运行不被重复派发且不产生新运行记录 | SPEC-03 | 并发模式下别的会话在途时不再拒绝新领取，「不派第二条」不再成立 | 同上 | 同上 |
| loop-next SC-30 在途未收尾时核对返回待关注且领取返回等待回执 | 同文件 / test_SC_30_在途未收尾时核对返回待关注且领取返回等待回执 | SPEC-03 | 并发模式下正常在途不再触发 needs_attention，领取也不再返回等待回执 | 同上 | 同上 |
| REQ-20261125-001 SC-04 批量回执发现上报后才产生的改动，原运行能重试 | scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs / testBatchReceiptRejectsLateCaseChange | SPEC-03（并发度 = 1 上报即合回） | 缺省变 3 后回执不再当场合回，「原运行重试只能提交一次业务实现」的前提变了 | 修改装配：新增 `f_pinDevConcurrency` 并在 `f_world` 调用；断言未改。原因：本用例验证的是现行收口流程 | `node --test scripts/tests/bin/agent/report-confirmed-cases-req-20261125-001.test.mjs` |
| BUG-20261129-002 SC-01 / SC-02 / SC-03 回执对 dev 删除用例的处理 | scripts/tests/bin/agent/receipt-dev-deleted-baseline-bug-20261129-002.test.mjs / testReceiptPassesAfterDevDeletedFile、testReceiptBlocksOnlyOwnChange、testReceiptStillBlocksOwnDeletion | SPEC-03 | 回执通过后应产生本单收口提交，并发模式下不再当场合回 | 修改装配：新增 `f_pinDevConcurrency` 并在 `f_world` 调用；断言未改 | `node --test scripts/tests/bin/agent/receipt-dev-deleted-baseline-bug-20261129-002.test.mjs` |
| BUG-20261207-001 SC-02 上报同步 dev 后回执不被 dev 带入的用例改动拦下 | scripts/tests/bin/agent/report-dev-modified-cases-bug-20261207-001.test.mjs / testReceiptPassesWhenReportSyncedDevChange | SPEC-03 | 恢复后本单业务实现应合入 dev，并发模式下不合回 | 同上 | `node --test scripts/tests/bin/agent/report-dev-modified-cases-bug-20261207-001.test.mjs` |
| BUG-20261210-002 SC-02 重新认领后随 dev 删除的迟生用例文件不拦下回执 | scripts/tests/bin/agent/worktree-basecommit-reclaim-bug-20261210-002.test.mjs / testReceiptPassesForTargetBranchDeletion | SPEC-03 | 回执通过后业务实现应合入 dev | 同上 | `node --test scripts/tests/bin/agent/worktree-basecommit-reclaim-bug-20261210-002.test.mjs` |
| BUG-20261128-006 SC-02 退回已计划后本条挂起作废且队列照常派发与认领 | scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs / test_SC_02_退回已计划后本条挂起作废且队列照常派发与认领 | SPEC-03 | 用例末段的护栏「B 的执行未收尾时不再派下一条」只在并发度 = 1 下成立 | 修改装配：`f_mkProject` 写入并发度 = 1；断言未改 | `node --test scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs` |
| BUG-20261025-001 待确认提交与在途执行并存时优先提示核对在途 | scripts/tests/ui/batch/batch-autocommit.test.mjs / test_待确认提交与在途执行并存时优先提示核对在途 | SPEC-03（并发度 = 1 在途未收尾时核对提示待关注） | 并发模式下正常在途不再触发 needs_attention，「在途执行应要求核对」不再成立 | 修改装配：AI 开发面板脚手架 `i_openDevelop`（scripts/tests/lib/batch-util.mjs）打开面板时写入并发度 = 1；断言未改 | `node --test scripts/tests/ui/batch/batch-autocommit.test.mjs` |
| REQ-20261129-001 SC-D05 收尾提交不完整挂起后队列不终止且可领取下一条 | scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs / testRealSuspendKeepsQueueDispatchable | SPEC-03（并发度 = 1 上报即合回） | 回执的 autoCommit 由「合回失败挂起」变 deferred，「合回失败应挂起甲的收口」不再成立 | 同上（经 `i_openDevelop`） | `node --test scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs` |
| BUG-20261203-010 SC-44 运行记录页签已打开时合回失败状态随账本刷新 | scripts/tests/ui/tasks/worktree-records-refresh-bug-20261203-010.test.mjs / testOpenRecordsPaneRefreshesWorktreeState | SPEC-03 | 上报不再当场合回，「合回应失败」的注入前提变了 | 同上 | `node --test scripts/tests/ui/tasks/worktree-records-refresh-bug-20261203-010.test.mjs` |
| REQ-20261125-005 SC-40 / SC-41 / SC-43；BUG-20261203-010 SC-42（运行记录与合回失败挂起） | scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs / testRunRecordsShowWorktreePathAndState、testReturnedReceiptShowsReason、testMergeFailureConfirmAndContinueCompletesMerge、testMergeSuspensionShowsFailureNotMerged | SPEC-03 | 四条都断言「回执 autoCommit 为 failed 并进入待人工确认」，并发模式下回执为 deferred | 同上 | `node --test scripts/tests/ui/tasks/worktree-records-req-20261125-005.test.mjs` |
| BUG-20261210-001 SC-01 确认并继续立即返回且 lint 挂起期间看板照常响应，放行后合回完成；SC-02 合回失败时面板显示真实原因而非请求超时 | scripts/tests/ui/tasks/confirm-continue-async-bug-20261210-001.test.mjs / testContinueReturnsWhileLintHeldThenCompletesMerge、testFailedMergeShowsRealReasonNotTimeout | SPEC-03 | 前置「合回应失败」要求上报时当场合回 | 同上 | `node --test scripts/tests/ui/tasks/confirm-continue-async-bug-20261210-001.test.mjs` |
| REQ-20261031-004 其他条目历史留痕出库随 Agent 自动收口提交 | scripts/tests/ui/tasks/confirm-runtime-traces.test.mjs / test_其他条目历史留痕出库随_Agent_自动收口提交 | SPEC-03 | 断言回执 autoCommit 为 committed，并发模式下为 deferred | 同上 | `node --test scripts/tests/ui/tasks/confirm-runtime-traces.test.mjs` |
| REQ-20261206-001 SC-01～SC-05、SC-07（强制收尾的二次确认、释放预留、停放工作区、回已计划、失败可重试、英文界面） | scripts/tests/ui/tasks/force-closeout-req-20261206-001.test.mjs / testForceCloseoutNeedsConfirmAndCancelKeepsRun、testForceCloseoutReleasesReservationAndLock、testForceCloseoutParksWorktreeAndKeepsChanges、testForceCloseoutClearsReportAndRecordsManualTrace、testForceCloseoutFailureKeepsDialogAndAllowsRetry、testEnglishLocaleTranslatesForceCloseout | SPEC-03（并发度 = 1 的在途互斥：预留未认领时第二个领取应返回等待） | 并发模式下预留未认领时别的会话可以继续领取，用例里「核对为待关注、取单返回忙、实施锁在」的前置变了 | 同上 | `node --test scripts/tests/ui/tasks/force-closeout-req-20261206-001.test.mjs` |

- **修订后的执行结果（2026-12-12，条目工作区）**：
  - 命令行分区：上表涉及的 8 个命令行用例文件加本单用例文件共 187 条全部通过（修订前同一批在工作区失败 32 条、在未改动的 dev 上 0 条失败）。
  - 页面分区：`batch-autocommit`（8 条）与 `batch-commit-confirm-continue-req-20261129-001`（10 条）在脚手架固定后全部通过，其中「待确认提交与在途执行并存时优先提示核对在途」「SC-D05 收尾提交不完整挂起后队列不终止且可领取下一条」已由失败转为通过。其余 5 个页面文件（worktree-records-req、worktree-records-refresh、confirm-continue-async、confirm-runtime-traces、force-closeout）在本机当时的环境里没能验证通过：失败点都是页面轮询读不到运行或点不到页签的超时，把条目分支的源码和脚手架临时换回未改动的 dev 版本后同样失败，说明不是本单改动或并发度固定引起的。失败形态（面板轮询读不到运行、页签点不到）与 dev 上已修复的 BUG-20261212-006（分层加载合并后页面数据不刷新）一致，本条目工作区还没合入那次修复；开发轮同步 dev 后复跑这 5 个文件确认。`tasks.test.mjs` 的 SC-TASK-06 在工作区失败，它验证的是全局搜索的失败恢复，与开发 loop 无关，未归因到本单。

- **未覆盖范围**（都已有明确结论或说明，不是悬空项）：
  1. **并发度 = 2 的中间档**：机制与 3 同一条信号量路径，= 1 与 = 3 两端已有用例；本轮用临时探针核对过 = 2 的行为与规格一致（第三个领取返回「并发已满（在途 2/并发度 2）」），未单列用例。
  2. **已实现但还没有专用用例的规格分支**：并发度设置的取值校验（非法值被拒）、同一会话重复领取只占一个位、在途未清时 `atb loop mergeback` 不合回、留痕前不能开新一轮、`atb loop fulltest` 的参数校验。这些分支的行为实现已经在条目工作区里，现在写用例就是绿灯，而分析阶段只登记新行为的红灯用例，所以本轮不能登记；探针核对结果均与规格一致（见 design.md 第二轮分析记录）。建议开发轮把它们补成护栏用例。
  3. **任务面板对多在途 / 合回相位的展示**：本单明确不改界面，README「界面展示」已声明；面板目前是单运行视图（`current` 取在途首项）。
  4. **合回子代理的会话形态**：由主调度按执行规范启动，属于 Agent 行为，系统可断言面是 `atb loop mergeback` 命令契约，已覆盖。
  5. **全量测试的真实执行与红灯修复**：样例世界不装配 `npm test`，SPEC-07 的留痕入口与相位回收已覆盖（SC-06）；红灯时「直接修复或登记 Bug」是合回子代理的行为纪律，由调度提示词承载。
  6. **多项目并存时全局并发上限的分配**：并发是项目内语义，规格未约束全局分配。
- **执行命令（逐文件）**：`node --test scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs`；受影响的既有用例按上表「本轮执行命令」列逐文件执行。
- **执行结果（2026-12-12，第二轮分析）**：本单 6 条全部通过——首轮开发已把实现落到条目工作区，夹具修订后 SC-05、SC-06 不再因报告冲突失败。首轮登记时的红灯明细保留在各用例「首轮红灯」里，供追溯用例确实先红后绿。

## 具体用例

### SPEC-01 开发并发度设置

规格原文：开发并发度设置：【前置环境】任意已启用 AI 开发实时 loop 的项目。【操作或触发】在派发设置 runtime/dispatch/settings.json 的 codex.devConcurrency 写入整数 1～3，或不写。【预期结果】写入 1～3 的整数时按写入值生效；不写、超出 1～3 或读取失败时一律按缺省 3；写入非整数或超出范围的值被设置存储的范围校验拒绝、原设置保持不变。本单不新增界面控件，修改入口是设置存储。

##### SC-01 并发度缺省三时三个子代理同时在途且第四个被拒

- 对应规格：SPEC-01 的「不写设置时取缺省 3」与 SPEC-02（至多 N 个在途，第 N+1 个被拒并说明并发已满）。
- 前置数据：内存 Git 世界（dev 基线）+ 4 条已计划条目，不设置并发度（取缺省 3）。
- 真实入口操作：w1/w2/w3 依次 `loop next --by w*`（前一个保持在途不收尾），随后第 4 个领取；w1 完成上报周期（认领 → 在工作区写实现 → report → receipt）后第 4 条目再领取。
- 明确预期：三个领取全部认领到互不相同的条目；第 4 个领取返回 stop 载荷且 notice 含「并发已满」；w1 上报释放并发位后，第 4 条目可被领取。
- 独立观测：loop next 载荷（itemId / stop / notice）。
- 实际文件 / 方法：scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs / testThreeConcurrentClaimsDefault。
- 首轮红灯：w2 领取即被现行串行实施互斥拒绝（stop busy「当前执行未收尾」）。
- 说明：并发度取值的写入与非法值被拒这部分没有专用用例，原因与处理见统计部分「未覆盖范围」第 2 项。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs","method":"testThreeConcurrentClaimsDefault"}
```

### SPEC-02 并发领取（实施互斥改为计数信号量）

规格原文：并发领取（实施互斥改为计数信号量）：【前置环境】并发度 = N 且 N > 1，队列里有足够的已计划条目。【操作或触发】至多 N 个开发子代理各自执行 atb loop next 并认领。【预期结果】前 N 个领取全部成功，各自认领到互不相同的条目，各有独立运行账本与工作区；第 N+1 个领取按退出码 0 的 stop: busy 返回，提示含「并发已满（在途 N/并发度 N）」与持有者清单；任一在途子代理交回执或释放后空出名额，下一个领取可成功。同一会话已有在途运行时再次 loop next，原样返回它已有的预留，不重复占用名额；预留到本条目名下的属主可以认领，其他会话在此期间认领该条目照旧被实施互斥拒绝；任一在途运行触发待核对暂停（attention）或挂起确认的项目级暂停时，新的领取一律被拒。

##### SC-01 并发度缺省三时三个子代理同时在途且第四个被拒

- 跨组用例：主分组在 SPEC-01，这里列出它对 SPEC-02 的断言，统计只计一次。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs","method":"testThreeConcurrentClaimsDefault"}
```

### SPEC-03 并发度 = 1 保持现行流程

规格原文：并发度 = 1 保持现行流程：【前置环境】并发度 = 1。【操作或触发】与现行开发流程相同的领取、认领、上报、回执与核对。【预期结果】领取互斥（同一时间只有一个在途，第二个领取返回等待）、调度提示词写「同一时间只运行一个」、上报即合回（run receipt --result reported 自动收口提交到 dev）、loop check 的动作语义全部与改动前一致，本单不得改变并发度 = 1 下的任何可观测行为。


豁免专用用例：本条要求并发度 = 1 时一切与改动前一致，守护它的是既有开发流程用例而不是新行为——按「分析只登记新行为红灯用例、护栏用例不登记」的口径不新登记；这些既有用例已显式固定在并发度 = 1（清单见统计部分「用例影响」表），断言一字未改。

- 既有护栏用例（并发度 = 1）：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs` 的 SC-12、SC-22、SC-30（在途互斥与核对提示）；`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` 的 SC-07 等（上报即合回）。
- 下面的引用块按登记格式必须存在，沿用的是本单已登记的 SC-01；它不验证本条。
```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs","method":"testThreeConcurrentClaimsDefault"}
```

### SPEC-04 上报延迟合回（并发度 > 1）

规格原文：上报延迟合回（并发度 > 1）：【前置环境】并发度 > 1，开发子代理已认领条目并在工作区完成实现。【操作或触发】atb report 后执行 atb run receipt --result reported。【预期结果】回执前的核对一个不少（证据关联、已确认用例保护、用例登记、规格映射），核对不过照旧拦下；核对通过后不当场合回：运行账本记 merge.state = pending，回执的 autoCommit.status 为 deferred，条目进入待测试，dev 分支没有新提交，工作区现场原样保留等待串行合回。

##### SC-02 并发大于一时上报只标待合回不合回

- 对应规格：SPEC-04（receipt 只标待合回，不执行合回提交）。
- 前置数据：内存 Git 世界 + 1 条已计划条目；记录 dev 基线提交。
- 真实入口操作：w1 `loop next` → `claim` → 在工作区写实现文件 → `report` → `run receipt --result reported`。
- 明确预期：receipt 无自动合回提交（dev 无新提交）；check 的 `counts.pendingMerge` 为 1、`mergeQueue` 含该运行且 state=pending；条目处于待测试（in-progress + agentCompletedAt）。
- 独立观测：receipt 回执 JSON + git rev-parse HEAD + loop check JSON + 条目状态文件直读。
- 实际文件 / 方法：scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs / testReportDefersMergeWhenConcurrent。
- 首轮红灯：现状 receipt 内联自动合回，dev 出现新提交（「dev 分支不应有新提交」失败），无 pendingMerge 概念。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs","method":"testReportDefersMergeWhenConcurrent"}
```

### SPEC-05 串行合回的触发条件与编排

规格原文：串行合回的触发条件与编排：【前置环境】并发度 > 1，存在待合回运行。【操作或触发】执行 atb loop check --json。【预期结果】在途开发子代理数为 0、没有活跃 AI 分析运行、且存在待合回条目三个条件同时成立时，nextAction 为 mergeback 并附待合回清单 mergeQueue（runId、itemId、owner、state）；在途未清或分析活跃时 nextAction 保持 continue，notice 写明等待原因（在途未清或分析活跃），待合回清单保留不丢；合回相位期间实施信号量被合回占用，新的开发领取被拒。

##### SC-03 在途清零有待合回时编排给出 mergeback

- 对应规格：SPEC-05（在途 0 + 无活跃分析 + 有待合回 → check 给出 `nextAction: "mergeback"` 与 `mergeQueue`）。
- 前置数据：内存 Git 世界 + 1 条经完整上报成为待合回的运行；无在途、无活跃分析。
- 真实入口操作：完整上报周期后 `loop check --json`。
- 明确预期：nextAction 为 mergeback；`counts.pendingMerge` 为 1 且 `mergeQueue` 1 条 state=pending；notice 不误报分析等待。
- 独立观测：loop check JSON 直读。
- 实际文件 / 方法：同文件 / testCheckEmitsMergebackAction。
- 首轮红灯：check 无 mergeback 动作（实际 nextAction=stop，无 pendingMerge 字段）。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs","method":"testCheckEmitsMergebackAction"}
```
##### SC-04 活跃分析时合回等待并说明原因

- 对应规格：SPEC-05（分析活跃时不触发合回，notice 说明等待原因，清单保留）。
- 前置数据：1 条待合回运行 + `runtime/refine/runs/` 下 phase=running 的活跃分析运行（SPEC-08 的分析活跃判定面）。
- 真实入口操作：播种分析运行后 `loop check --json`。
- 明确预期：nextAction 不为 mergeback；notice 含「分析」等待说明；`counts.pendingMerge` 保持 1。
- 独立观测：loop check JSON 直读。
- 实际文件 / 方法：同文件 / testMergebackWaitsForActiveAnalysis。
- 首轮红灯：notice 为现状挂起确认文案（无分析等待说明；现状上报即合回使待合回清零，另行偏离）。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs","method":"testMergebackWaitsForActiveAnalysis"}
```

### SPEC-06 合回子代理与逐条串行执行

规格原文：合回子代理与逐条串行执行：【前置环境】loop check 已给出 mergeback。【操作或触发】合回子代理执行 atb loop mergeback --by <会话标识>。【预期结果】开始前把 loop 置为合回相位，然后按清单逐条串行执行与现行自动合回完全相同的核验与提交流程（合回前验证、用例保护、规格映射、分组提交、快进 dev、收尾复验）；一条失败不阻塞后续——失败原因写进运行账本 run.merge.reason 与合回清单，继续下一条；全部处理完后进入待全量测试相位。在途未清或分析活跃时执行该命令不合回任何条目，按 stop 返回并说明等待原因。

##### SC-05 串行合回失败不阻塞并进入待全量相位

- 对应规格：SPEC-06（`loop mergeback` 逐条串行合回、失败留痕不阻塞）与 SPEC-07（处理完进入待全量相位）。
- 前置数据：内存 Git 世界 + 2 条经完整上报的待合回运行；注入合回的第一次 git commit 失败（一次后恢复，只影响队首 A）。
- 真实入口操作：`atb loop mergeback --by merger`。
- 明确预期：mergeback 退出码 0（整体不因单条失败失败）；B 合回成功（dev 推进）、A 清单 state=failed 且留痕原因、`counts.mergeFailed` 为 1；check 进入 `status: "fulltest"` 与 `nextAction: "fulltest"`。
- 独立观测：mergeback 退出码 + loop check JSON + git rev-parse HEAD。
- 实际文件 / 方法：同文件 / testMergebackSerialSkipsFailure。
- 首轮红灯：`counts.pendingMerge` 不存在（现状上报即合回，无待合回清单可处理）。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs","method":"testMergebackSerialSkipsFailure"}
```

### SPEC-07 合回后全量测试与红灯处置

规格原文：合回后全量测试与红灯处置：【前置环境】待合回清单处理完毕，loop 处于待全量测试相位。【操作或触发】合回子代理在项目根运行一次全量测试（npm test）并处置红灯，再执行 atb loop fulltest --result pass|fail --summary <文本> 留痕。【预期结果】loop check 给出 nextAction: fulltest；留痕成功后结果与摘要落在 loop 账本、本轮合回清单归档计数清零、loop 回到空闲，可开新一轮；留痕前不能开新一轮（新的领取与任务面板「开始新一轮」都被拒并说明原因）；--result 不是 pass 或 fail、缺 --summary 时留痕被拒并说明原因。全量红灯的处置口径：能直接修复的由合回子代理修复并复跑确认，需要人工确认或重新分析的登记 Bug 并写明现象与定位，不把已合入 dev 的条目退回。

##### SC-05 串行合回失败不阻塞并进入待全量相位

- 跨组用例：主分组在 SPEC-06，这里列出它对 SPEC-07「处理完进入待全量测试相位」的断言，统计只计一次。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs","method":"testMergebackSerialSkipsFailure"}
```
##### SC-06 全量留痕后 loop 回 idle

- 对应规格：SPEC-07（`atb loop fulltest --result pass|fail --summary` 留痕，处置后回 idle 可开新一轮）。
- 前置数据：1 条待合回运行；`loop mergeback` 成功合回进入待全量相位。
- 真实入口操作：`atb loop mergeback --by merger` → `loop fulltest --result pass --summary "全量通过（样例）"` → `loop check --json`。
- 明确预期：留痕成功且 check 可见全量结果摘要；留痕后 nextAction 不再是 fulltest、notice 含「新一轮」；`counts.pendingMerge` 与 `counts.mergeFailed` 清零。
- 独立观测：CLI 退出码 + loop check JSON 直读。
- 实际文件 / 方法：同文件 / testFulltestRecordReturnsIdle。
- 首轮红灯：`loop mergeback` 子命令不存在（「装配：mergeback 应成功（子命令缺失）」）。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs","method":"testFulltestRecordReturnsIdle"}
```

### SPEC-08 loop check 观测面扩展

规格原文：loop check 观测面扩展：【前置环境】并发度 > 1。【操作或触发】执行 atb loop check --json。【预期结果】响应不超过 2KiB，新增字段与取值固定为：currents 在途运行列表（runId、itemId、owner、phase），current 保留且等于 currents 首项或 null；counts.pendingMerge 待合回数与 counts.mergeFailed 合回失败数；status 取 idle、running、mergeback、fulltest、aborted 之一，nextAction 取 continue、mergeback、fulltest、stop、needs_attention 之一；mergeQueue 合回清单（runId、itemId、owner、state 取 pending、merged、failed，失败带 reason），有待合回或处于合回、待全量测试相位时给出。needs_attention 只保留两处：未认领的预留运行（提示原文与两条命令行收尾写法不变）和运行账本异常相位或项目暂停；正常在途（running、已上报待合回）不再触发 needs_attention。AI 分析活跃的判定面是 runtime/refine/runs/ 下未到终态、且不是在等人工确认的分析运行。

##### SC-02 并发大于一时上报只标待合回不合回

- 跨组用例：主分组在 SPEC-04，这里列出它对 SPEC-08 观测面的断言（`counts.pendingMerge`、`mergeQueue` 的 runId 与 state），统计只计一次；`currents`、`status` 与 `nextAction` 的新取值由 SC-01（在途列表长度）、SC-05（fulltest 相位与动作）、SC-06（计数清零）一并断言。

```code-ref-js
{"path":"scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs","method":"testReportDefersMergeWhenConcurrent"}
```

