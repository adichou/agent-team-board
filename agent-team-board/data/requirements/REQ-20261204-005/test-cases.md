# 测试用例 — REQ-20261204-005 待测试需求支持直接退回已接受

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

- **总数：23 个**：分析期登记 10 个红灯用例（2026-12-04 实测 7 红 3 红，见各例「当前红灯」），AI 测试补路径新增 13 个（2026-12-06，QA-dispatch-23：13 绿 0 红）；没有占位用例，没有未执行冒充通过。
- **AI 测试新增 13 个的分布**（编号接续原用例）：命令行分支 7 个（SC-11、SC-12、SC-13、SC-14、SC-15、SC-16、SC-17）、有工作区停放 2 个（SC-19、SC-20）、界面 4 个（SC-18、SC-21、SC-22、SC-23）。
- **规格维度与用例分布**：

| 规格 | 用例 | 数量 | 文件与方法 |
| ---- | ---- | ---- | ---------- |
| SPEC-01 终端直接退回已接受 | SC-01；补：SC-11、SC-13、SC-14、SC-15、SC-17 | 6 | bin · testReportedItemReturnsToAcceptedWithCleanup / testRepeatReturnIsIdempotent / testManualImplLockReleasedOnReturn / testReturnKeepsOtherItemsLocks / testBugItemReturnsToAccepted / testDoneItemCannotReturnToAccepted |
| SPEC-02 重新排进分析队列 | SC-02；补：SC-19（重新领取部分，复用） | 2 | bin · testReturnReschedulesRefineWithReaccepted / testReturnParksDirtyWorktreeAndRefineReclaims |
| SPEC-03 工作区停放 | SC-03；补：SC-19、SC-20 | 3 | bin · testReturnWithoutWorktreeSkipsParking / testReturnParksDirtyWorktreeAndRefineReclaims / testBookmarkCommitFailureKeepsWorktreeOnReturn |
| SPEC-04 看板界面入口与反馈 | SC-08、SC-09、SC-10；补：SC-18、SC-21、SC-22、SC-23 | 7 | ui · testReportedDrawerShowsReturnToAcceptedAndWorks / testHoldDisablesReturnButtons / testAnalysisConfirmShowsErrorToast / testStatusApiRejectsUnreportedInProgress / testDrawerSwitchesToAcceptedLayoutAfterReturn / testEnglishLocaleTranslatesReturnToAccepted / testFailedReturnKeepsButtonUsableForRetry |
| SPEC-05 待人工决策中不得退回 | SC-04（界面禁用态见 SC-09）；补：SC-12 | 2 | bin · testActiveHoldBlocksReturnToAccepted / testCancelledHoldDoesNotBlockReturn |
| SPEC-06 未作答的分析确认记录不得退回 | SC-05（界面失败 toast 见 SC-10）；补：SC-16 | 2 | bin · testWaitingAnalysisConfirmBlocksReturn / testConfirmedAnalysisConfirmDoesNotBlockReturn |
| SPEC-07 提交挂起随退回作废 | SC-06 | 1 | bin · testCommitConfirmCancelledOnReturn |
| SPEC-08 开发中未上报不提供直退 | SC-07（界面无按钮护栏随 SC-08 登记；接口侧见 SC-18） | 2 | bin · testDevelopingItemCannotReturnDirectly / ui · testStatusApiRejectsUnreportedInProgress |

跨组复用只计一次：SC-01 同时覆盖 SPEC-03 的无工作区分支；SC-08 内含 SPEC-08 界面侧的护栏断言；SC-09 / SC-10 在 SPEC-04 组登记，同时是 SPEC-05 / SPEC-06 的界面侧观测；SC-19 在 SPEC-03 组登记，同时覆盖 SPEC-02 的重新领取；SC-18 在 SPEC-04 组登记，同时是 SPEC-08 的接口侧观测（表内按规格重复列出的不计入总数：23 = 10 + 13 个不同用例）。

- **测试文件与入口分区**（3 个文件，均为新增）：
  - `scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs`（bin 分区）：litenvi 内存世界装配（lite-fs + lite-child_process 逐例 t_mock），经虚拟子进程调用 `atb`（package.json bin 声明的命令，经 `i_installedAtbEnv` 在内存卷安装）驱动 `new` / `status` 命令；helper 链：`f_atb` → `liteChildProcess.spawn('atb')` → `i_installedAtbEnv`。观测面为 runtime 账本直读（status / refine/states.json / holds.json / confirms.json / .locks）。
  - `scripts/tests/bin/tasks/status-accepted-return-worktree-req-20261204-005.test.mjs`（bin 分区，AI 测试新增）：内存卷 + 内存 Git（支持 worktree）装配，经 `i_createMockAgent` / `i_createHumanTerminal` 驱动真实 `atb` 入口（`claim` / `status` / `show` / `refine next`）；helper 链：`i_gitFace`（`atb-git-proxy`）与 `mock-agent` → 虚拟子进程 → `i_installedAtbEnv`。观测面为工作区记录（`atb show --json` 的 worktree 字段）、Git 分支内容与 runtime 状态文件。
  - `scripts/tests/ui/requirements/drawer-accepted-return-req-20261204-005.test.mjs`（ui 分区）：经 `i_openReqBoard`（`atb serve` 启动生产服务）导航到看板首页 `http://127.0.0.1:<port>/`；helper 链：`i_openReqBoard` → `i_boardData` / `i_item`（播种条目与 runtime 账本）→ `req-selectors` 的 `i_lane` / `i_openItem`（UI 首跳页面为看板需求首页，待测试条目在「确认档」，档位键 `confirming`）。
- **用例影响**：本单为全新行为（状态机新增「待测试 → 已接受」人工边与配套清理），没有受影响的既有用例，无需修订。核查范围：状态流转既有用例（bin/tasks 下 status / 退回已计划相关）断言的是既有合法边与新防呆，不涉及新边；`atb return-analysis`（REQ-20261125-005）与 AI 测试退回已计划的既有用例断言各自通路，不受本单影响——全部保留原预期。
- **未覆盖范围**（开发期需关注，不冒充已验证）：① 有工作区时的「停放书签分支」落盘细节（SC-03 只覆盖无工作区分支；停放通道与 `atb return-analysis` 共用 worktree 层既有实现，带工作区的现场需内存 git 世界装配，本单分析期未建该链路）；② SPEC-02 只断言到完善索引层面（unrefined + reaccepted），「下一轮 refine next 实际重新领取」属 refine-store 领取逻辑的既有用例域；③ 批量完善队列端到端回归由该域用例承接。
  - AI 测试补路径后的更新（2026-12-06）：①②已由 SC-19、SC-20 补上（有工作区的停放成功、书签提交失败、refine next 重新领取）；仍未覆盖的是 SPEC-07 的「作废失败时退回整体不生效」——atb 命令在虚拟子进程里执行，litenvi 的 lite-fs 故障注入只在注入它的进程内生效，测试进程里 `fs.t_inject` 触达不到子进程内的确认账本写入（能力缺口，已在测试回执如实报告）。
- **执行命令**（在看板工作区根执行；红→绿流转后同名命令复跑）：
  - `node --test scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs`
  - `node --test scripts/tests/ui/requirements/drawer-accepted-return-req-20261204-005.test.mjs`
  - `node --test scripts/tests/bin/tasks/status-accepted-return-worktree-req-20261204-005.test.mjs`（AI 测试新增）
  - lint：`npx eslint scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs scripts/tests/ui/requirements/drawer-accepted-return-req-20261204-005.test.mjs scripts/tests/bin/tasks/status-accepted-return-worktree-req-20261204-005.test.mjs`（2026-12-04 与 2026-12-06 实测均 0 错误 0 警告）

## 具体用例

### SPEC-01 终端直接退回已接受

规格原文：终端直接退回已接受：待测试条目执行 `atb status <编号> accepted` 应成功：状态改为「已接受」；认领者清空；上报标记（agentCompletedAt）与上次上报摘要（lastReport）清除；认领锁与手工实施占用释放；历史新增「开发中 → 已接受」记录，默认备注「人工退回已接受，交回分析」。【推导】清理口径与「人工退回已计划」（REQ-20260927-003）一致，另加清除 lastReport，与系统按测试结果退回的通路同口径。

#### 正常流程

##### SC-01 待测试条目一步退回已接受并完成清理

- 对应规格：SPEC-01（本例同时覆盖 SPEC-03 的无工作区分支）。
- 前置与输入：条目经 `atb new` / `status accepted` / `status planned` 建到已计划，再按运行时状态文件形状播种「待测试」现场（in-progress + agentCompletedAt + lastReport + 认领者 + 认领锁）。
- 真实入口操作：`atb status <编号> accepted`（人工专属状态，CLI 提示后照常执行）。
- 明确预期与独立观测：命令退出码 0；`runtime/status/<编号>.json` 里 status=accepted、owner/agentCompletedAt/lastReport 为空；`runtime/.locks/<编号>.lock` 删除；history 末段含 in-progress → accepted 记录且备注含「人工退回已接受」「交回分析」。
- 实际文件/方法：

```code-ref-js
{"path": "scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs", "method": "testReportedItemReturnsToAcceptedWithCleanup"}
```

- 当前红灯（2026-12-04 实测断言消息）：`atb status REQ-… accepted 应成功：… ✗ 非法流转：in-progress → accepted。…1 !== 0`——状态机流转表还没有这一条人工边（scripts/lib/core.mjs f_TRANSITIONS 的 in-progress 只允许 done / planned）。SPEC-01 落地后，本例转绿；若只加了边而漏了清理（如认领锁残留、lastReport 未清），会红在对应断言上。

#### AI 测试补路径（2026-12-06，QA-dispatch-23）

##### SC-11 重复退回已接受幂等

- 对应规格：SPEC-01、SPEC-02（重复操作分支）。
- 输入：待测试条目退回成功后再执行一次 `atb status <编号> accepted`。
- 预期：第二次命令成功并提示无变化；历史里「开发中 → 已接受」只有一条；完善索引记录不被改写。

```code-ref-js
{"path":"scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs","method":"testRepeatReturnIsIdempotent"}
```

##### SC-13 手工实施占用随退回释放

- 对应规格：SPEC-01「认领锁与手工实施占用释放」（既有用例只验了认领锁）。
- 输入：待测试条目名下有一枚手工实施占用（impl.lock，kind=manual）；执行退回已接受。
- 预期：退回成功；impl.lock 被删除。

```code-ref-js
{"path":"scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs","method":"testManualImplLockReleasedOnReturn"}
```

##### SC-14 退回不误删其他条目的占用

- 对应规格：SPEC-01 清理范围的隔离护栏。
- 输入：条目甲待测试，手工实施占用与认领锁都属于条目乙；退回甲。
- 预期：甲退回成功且甲的认领锁删除；乙的认领锁、手工实施占用、条目状态原样保留。

```code-ref-js
{"path":"scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs","method":"testReturnKeepsOtherItemsLocks"}
```

##### SC-15 Bug 待测试条目同样可退回已接受

- 对应规格：SPEC-01；README 背景写明上报机制与条目类型无关。
- 输入：一条 Bug 播种成待测试；执行退回已接受。
- 预期：清理（认领者、上报标记、认领锁）、历史留痕与需求条目一致；完善状态置未完善。

```code-ref-js
{"path":"scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs","method":"testBugItemReturnsToAccepted"}
```

##### SC-17 已完成条目不能退回已接受

- 对应规格：SPEC-01 入口限定为待测试条目（非法状态流转）。
- 输入：已确认完成（done）的条目执行 `atb status <编号> accepted`。
- 预期：命令失败并说明非法流转；条目保持已完成、历史不变。

```code-ref-js
{"path":"scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs","method":"testDoneItemCannotReturnToAccepted"}
```

### SPEC-02 重新排进分析队列

规格原文：重新排进分析队列：退回后条目的完善状态置「未完善」；此前已有完善记录的按现行「进入已接受」钩子口径（REQ-20260908-020）带 reaccepted（再接受）标记——条目可被下一轮批量完善（atb refine next）重新领取，重新分析在停放的工作区里进行。

#### 正常流程

##### SC-02 退回后重新排进分析队列

- 对应规格：SPEC-02。
- 前置与输入：同 SC-01 播种（条目创建与既经状态已产生完善索引记录——满足「此前已有完善记录」的再接受口径）。
- 真实入口操作：`atb status <编号> accepted`。
- 明确预期与独立观测：`runtime/refine/states.json` 里该条目记录 state=unrefined 且 reaccepted=true；条目状态为 accepted。
- 实际文件/方法：

```code-ref-js
{"path": "scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs", "method": "testReturnReschedulesRefineWithReaccepted"}
```

- 当前红灯（2026-12-04 实测断言消息）：与 SC-01 相同的 `非法流转：in-progress → accepted … 1 !== 0`——流转被拒绝，后面的完善索引断言没有机会执行。SPEC-01/SPEC-02 落地后，本例验证「进入已接受」钩子对新边同样生效；若漏带 reaccepted 标记，会红在 `应带再接受标记` 断言上。

#### AI 测试补路径（2026-12-06，QA-dispatch-23）

##### SC-19 有工作区的待测试条目退回已接受并停放

- 对应规格：SPEC-02 的「可被下一轮批量完善重新领取」部分（预期第 4 点；既有 SC-02 只断言到完善索引层面），以及 SPEC-03 有工作区分支。
- 实际文件/方法见 SPEC-03 组下的同一引用块（跨组复用只计一次）。

```code-ref-js
{"path":"scripts/tests/bin/tasks/status-accepted-return-worktree-req-20261204-005.test.mjs","method":"testReturnParksDirtyWorktreeAndRefineReclaims"}
```

### SPEC-03 工作区停放

规格原文：工作区停放：条目有工作区时，退回同时按「交回分析」原因停放工作区（改动提交到书签分支、记录状态「已停放」），与 `atb return-analysis` 的停放通道一致（REQ-20261125-005 SPEC-04）；条目没有工作区（非 Git 项目、或已合回清理）时跳过停放，退回不受影响。

#### 正常流程

##### SC-03 无工作区条目退回不受影响

- 对应规格：SPEC-03（无工作区分支；有工作区的停放分支见「用例统计 · 未覆盖范围」）。
- 前置与输入：播种「待测试」现场，且不写任何工作区记录（`runtime/workspaces/<编号>.json` 不存在，等价非 Git / 已清理场景）。
- 真实入口操作：`atb status <编号> accepted`。
- 明确预期与独立观测：命令退出码 0；条目状态 accepted；不新建工作区记录（停放通道整体跳过、无残留）。
- 实际文件/方法：

```code-ref-js
{"path": "scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs", "method": "testReturnWithoutWorktreeSkipsParking"}
```

- 当前红灯（2026-12-04 实测断言消息）：`非法流转：in-progress → accepted … 1 !== 0`——退回本身未放行。落地后本例守住「无工作区不停放、不报错」的分支。

#### AI 测试补路径（2026-12-06，QA-dispatch-23）

补上「未覆盖范围 ①」：有工作区时的停放落盘。文件 `scripts/tests/bin/tasks/status-accepted-return-worktree-req-20261204-005.test.mjs`（bin 分区，新增）用内存卷 + 内存 Git 装配：认领得到工作区后只播种上报标记与上次上报摘要两个初始条件，之后的停放全部由真实 `atb status` 命令产生；Git 故障经 lite-cmd-mgr 的 t_inject 可控注入。

##### SC-19 有工作区的待测试条目退回已接受并停放

- 对应规格：SPEC-03（有工作区分支）；同时覆盖 SPEC-02 的重新领取。
- 输入：认领后在留有未提交改动的工作区里，把条目置为待测试；人工执行 `atb status <编号> accepted`；再执行 `atb refine next`。
- 预期：退出 0 并提示工作区已停放；条目回已接受、认领锁释放；工作区位置不变、状态为已停放、停放原因写明交回分析；书签分支里有改动、工作区无未提交改动、dev 上没有这些改动；`refine next` 能领到该条目，条目目录在停放的工作区里。

```code-ref-js
{"path":"scripts/tests/bin/tasks/status-accepted-return-worktree-req-20261204-005.test.mjs","method":"testReturnParksDirtyWorktreeAndRefineReclaims"}
```

##### SC-20 书签提交失败时退回仍完成且现场保留

- 对应规格：SPEC-03 停放失败不阻断退回（失败与回滚、可重试分支）。
- 输入：工作区有未提交改动；注入停放提交（git commit）失败；人工执行退回已接受；排除故障后再执行一次。
- 预期：退回成功（条目已接受、认领锁释放），输出如实说明书签未建立；工作区目录保留、改动内容原样且仍是未提交文件；dev 不变；工作区不记为已停放；重试同一命令成功，条目保持已接受。

```code-ref-js
{"path":"scripts/tests/bin/tasks/status-accepted-return-worktree-req-20261204-005.test.mjs","method":"testBookmarkCommitFailureKeepsWorktreeOnReturn"}
```

### SPEC-04 看板界面入口与反馈

规格原文：看板界面入口与反馈：待测试条目的详情页操作区新增「↩ 退回已接受（交回分析）」按钮，与「✓ 确认完成」「↩ 退回已计划」并列；点击即流转（与「退回已计划」同形态，不弹二次确认），成功后提示「✓ <编号> 已退回已接受（交回分析）」并刷新详情（操作区换为已接受布局）；失败时把服务端错误原样提示。网页端状态接口放行「待测试 → 已接受」这一条边（其余开发中条目维持拒绝）。界面文案中英文同步（scripts/web/i18n.js，BUG-20260912-001 口径）。

#### 正常流程

##### SC-08 待测试详情显示退回已接受按钮且点击流转成功

- 对应规格：SPEC-04 正常流程；同例护栏断言 SPEC-08 的界面侧（未上报条目无新按钮）。
- 前置与输入：看板播种一条「待测试」条目（in-progress + agentCompletedAt，落「确认档」）与一条「开发中未上报」条目（落「开发档」），经 `atb serve` 真实页面打开待测试条目详情。
- 真实入口操作：点击「↩ 退回已接受（交回分析）」。
- 明确预期与独立观测：按钮存在且文案含「退回已接受」；点击后 toast 含「已退回已接受」；`runtime/status/<编号>.json` 状态回 accepted；切到开发档打开未上报条目，操作区只有「确认完成 / 退回已计划」两个按钮。
- 实际文件/方法：

```code-ref-js
{"path": "scripts/tests/ui/requirements/drawer-accepted-return-req-20261204-005.test.mjs", "method": "testReportedDrawerShowsReturnToAcceptedAndWorks"}
```

- 当前红灯（2026-12-04 实测断言消息）：`待测试详情应有退回已接受入口（REQ-20261204-005 SPEC-04）：expected true, actual false`——详情页操作区还没有这个按钮（scripts/web/app.js 的 f_drawerActionsButtonHtml 对开发中条目只渲染确认完成 / 退回已计划）。落地后本例转绿；若按钮误出现在未上报条目上，会红在同例末尾的护栏断言。

#### 异常流程

##### SC-09 待人工决策中退回按钮禁用

- 对应规格：SPEC-04 界面状态（待人工决策中），同时是 SPEC-05 的界面侧观测。
- 前置与输入：播种「待测试」条目并直接写运行时 holds 账本（holding + 一个未答问题），打开详情。
- 明确预期与独立观测：新按钮与「退回已计划」都禁用，新按钮 tooltip 含「待人工决策中」；条目状态保持 in-progress 且上报标记保留。
- 实际文件/方法：

```code-ref-js
{"path": "scripts/tests/ui/requirements/drawer-accepted-return-req-20261204-005.test.mjs", "method": "testHoldDisablesReturnButtons"}
```

- 当前红灯（2026-12-04 实测断言消息）：`待人工决策中新按钮应存在（REQ-20261204-005 SPEC-04）：expected true, actual false`。落地后若漏了禁用态，会红在「应禁用」/「tooltip 应指引补齐决策」断言上。

##### SC-10 未作答分析确认时点击提示错误

- 对应规格：SPEC-04 失败反馈，同时是 SPEC-06 的界面侧观测。
- 前置与输入：播种「待测试」条目并直接写运行时 confirms 账本（kind=analyze、state=waiting），打开详情并点击新按钮。
- 明确预期与独立观测：toast 原样提示含「未作答的分析确认记录」的错误；条目状态保持 in-progress 且上报标记保留。
- 实际文件/方法：

```code-ref-js
{"path": "scripts/tests/ui/requirements/drawer-accepted-return-req-20261204-005.test.mjs", "method": "testAnalysisConfirmShowsErrorToast"}
```

- 当前红灯（2026-12-04 实测断言消息）：`分析确认未答时按钮仍应显示（REQ-20261204-005 SPEC-04）：expected true, actual false`。落地后若服务端漏了该防呆，会红在 toast 文案断言上。

#### AI 测试补路径（2026-12-06，QA-dispatch-23）

##### SC-18 网页端状态接口拒绝未上报的开发中条目

- 对应规格：SPEC-04「网页端状态接口放行待测试 → 已接受这一条边（其余开发中条目维持拒绝）」，以及 SPEC-08 的接口侧（既有 SC-08 只覆盖了界面侧不显示按钮）。
- 输入：【接口】开发中未上报条目；直接 POST `/api/item/<编号>/status`，请求体 `{to:"accepted"}`。
- 预期：接口不成功（非 200），错误写明条目仍在开发中未上报；条目保持开发中、认领者原样。

```code-ref-js
{"path":"scripts/tests/ui/requirements/drawer-accepted-return-req-20261204-005.test.mjs","method":"testStatusApiRejectsUnreportedInProgress"}
```

##### SC-21 退回成功后详情换为已接受布局

- 对应规格：SPEC-04「成功后……刷新详情（操作区换为已接受布局）」。
- 输入：【界面】确认档打开待测试条目详情；点击「↩ 退回已接受（交回分析）」。
- 预期：操作区出现「➤ 移入计划」与「↩ 驳回接受」；不再有确认完成、退回已计划、退回已接受；条目状态回已接受。

```code-ref-js
{"path":"scripts/tests/ui/requirements/drawer-accepted-return-req-20261204-005.test.mjs","method":"testDrawerSwitchesToAcceptedLayoutAfterReturn"}
```

##### SC-22 英文界面下退回已接受文案同步

- 对应规格：SPEC-04「界面文案中英文同步」。
- 输入：【界面】切到英文后打开待测试条目详情；点击退回已接受按钮。
- 预期：按钮文案为 `Back to accepted (return for analysis)`；toast 为「<编号> returned to accepted (sent back for analysis)」；条目状态回已接受。

```code-ref-js
{"path":"scripts/tests/ui/requirements/drawer-accepted-return-req-20261204-005.test.mjs","method":"testEnglishLocaleTranslatesReturnToAccepted"}
```

##### SC-23 退回被拒后按钮恢复可用可重试

- 对应规格：SPEC-04 失败反馈（界面设计「条目保持待测试，按钮恢复可用」）。
- 输入：【界面】待测试条目带未作答分析确认；连续两次点击退回已接受。
- 预期：两次点击都发出状态请求，第一次被拒后提示未作答的分析确认记录且按钮不禁用；条目始终保持待测试原状。

```code-ref-js
{"path":"scripts/tests/ui/requirements/drawer-accepted-return-req-20261204-005.test.mjs","method":"testFailedReturnKeepsButtonUsableForRetry"}
```

### SPEC-05 待人工决策中不得退回

规格原文：待人工决策中不得退回：条目有活跃的「待人工决策」（hold 记录未答完）时，终端与网页都拒绝退回，提示先到「待人工确认」补齐决策并复工、或作废声明后再退回（与人工退回已计划同口径，防止借退回绕过决策闭环）；条目保持待测试原状，上报标记与认领残留不变。

#### 异常流程

##### SC-04 待人工决策中拒绝退回

- 对应规格：SPEC-05（命令行侧；界面侧见 SPEC-04 组的 SC-09）。
- 前置与输入：播种「待测试」现场 + holds 账本（holding、未答）。
- 真实入口操作：`atb status <编号> accepted`（预期失败）。
- 明确预期与独立观测：命令非 0 退出，错误含「待人工决策中」；状态文件里条目保持 in-progress、上报标记与认领者原样。
- 实际文件/方法：

```code-ref-js
{"path": "scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs", "method": "testActiveHoldBlocksReturnToAccepted"}
```

- 当前红灯（2026-12-04 实测断言消息）：`错误应写明待人工决策中：… ✗ 非法流转：in-progress → accepted。…`——现在拦的是通用流转白名单，还没有带决策指引的专属防呆文案。落地后本例验证防呆文案与条目原状保留。

#### AI 测试补路径（2026-12-06，QA-dispatch-23）

##### SC-12 已作废的待人工决策声明不阻断退回

- 对应规格：SPEC-05 的反向分支（「或作废声明后再退回」）。
- 输入：待测试条目的 hold 记录已被人工作废（state=cancelled）；执行 `atb status <编号> accepted`。
- 预期：退回成功；条目已接受、上报标记清除。

```code-ref-js
{"path":"scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs","method":"testCancelledHoldDoesNotBlockReturn"}
```

### SPEC-06 未作答的分析确认记录不得退回

规格原文：未作答的分析确认记录不得退回：条目有等待作答的分析确认记录（待人工确认分析）时拒绝退回，提示先作答确认或作废该记录（与退回已计划、移入计划同口径，BUG-20261128-004）；条目保持待测试原状。

#### 异常流程

##### SC-05 未作答分析确认记录拒绝退回

- 对应规格：SPEC-06（命令行侧；界面失败 toast 见 SPEC-04 组的 SC-10）。
- 前置与输入：播种「待测试」现场 + confirms 账本（kind=analyze、state=waiting）。
- 真实入口操作：`atb status <编号> accepted`（预期失败）。
- 明确预期与独立观测：命令非 0 退出，错误含「未作答的分析确认记录」；条目保持 in-progress 且上报标记原样。
- 实际文件/方法：

```code-ref-js
{"path": "scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs", "method": "testWaitingAnalysisConfirmBlocksReturn"}
```

- 当前红灯（2026-12-04 实测断言消息）：`错误应写明确认记录未作答：… ✗ 非法流转：in-progress → accepted。…`。落地后本例验证分析确认防呆对新边生效。

#### AI 测试补路径（2026-12-06，QA-dispatch-23）

##### SC-16 分析确认已作答时不阻断退回

- 对应规格：SPEC-06 的反向分支（规格只对 waiting 记录要求拒绝）。
- 输入：待测试条目带已作答并确认继续（confirmed）的分析确认记录；执行 `atb status <编号> accepted`。
- 预期：退回成功；条目已接受。

```code-ref-js
{"path":"scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs","method":"testConfirmedAnalysisConfirmDoesNotBlockReturn"}
```

### SPEC-07 提交挂起随退回作废

规格原文：提交挂起随退回作废：条目名下等待人工确认的提交挂起记录，随退回一并作废（状态转 cancelled、保留原挂起原因与 Git 失败原文、事件留痕），项目实施占用上的挂起标记解除——口径同人工退回已计划（BUG-20261128-006），避免条目离开开发后还挂着无人处理的确认；作废失败时退回整体不生效，条目保持待测试。

#### 异常流程

##### SC-06 提交挂起随退回作废且现场保留

- 对应规格：SPEC-07。
- 前置与输入：播种「待测试」现场 + confirms 账本（kind=develop、blockType=commit、waiting，含失败原因与 Git 失败原文）+ 实施占用挂起标记（impl.lock attention）。
- 真实入口操作：`atb status <编号> accepted`。
- 明确预期与独立观测：退回成功（状态 accepted）；挂起记录转 cancelled 且留 cancelled 事件，原挂起原因与 Git 失败原文逐字保留；impl.lock 不再带挂起标记。
- 实际文件/方法：

```code-ref-js
{"path": "scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs", "method": "testCommitConfirmCancelledOnReturn"}
```

- 当前红灯（2026-12-04 实测断言消息）：`非法流转：in-progress → accepted … 1 !== 0`——退回被拒，作废链路没有机会执行。落地后本例验证 BUG-20261128-006 口径随新边生效。

### SPEC-08 开发中未上报不提供直退

规格原文：开发中未上报不提供直退：没有上报标记的开发中条目执行 `atb status <编号> accepted` 或经网页端接口都拒绝，错误说明条目仍在开发中未上报、应走「退回已计划」或由认领会话交回分析（`atb return-analysis`）；网页详情页也不显示新按钮（维持现有两按钮）。

#### 异常流程

##### SC-07 开发中未上报条目拒绝直退

- 对应规格：SPEC-08（命令行侧；界面侧护栏随 SPEC-04 组的 SC-08 登记）。
- 前置与输入：播种「开发中未上报」现场（in-progress + 认领者，无上报标记）。
- 真实入口操作：`atb status <编号> accepted`（预期失败）。
- 明确预期与独立观测：命令非 0 退出，错误含「仍在开发中未上报」并指引既有路径；条目保持 in-progress、认领者原样。
- 实际文件/方法：

```code-ref-js
{"path": "scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs", "method": "testDevelopingItemCannotReturnDirectly"}
```

- 当前红灯（2026-12-04 实测断言消息）：`错误应写明仍在开发中未上报：… ✗ 非法流转：in-progress → accepted。…`——现在的拒绝是通用白名单文案，还没有区分「未上报」的专属指引。落地后本例验证范围限定与指引文案。
