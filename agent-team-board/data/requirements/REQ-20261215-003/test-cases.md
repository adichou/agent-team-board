# 测试用例 — REQ-20261215-003 「已合入」成为独立状态：状态机、看板分栏、发布自动完成、atb 命令与文档一起调整

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

本条目共登记 **23 例新行为红灯用例**（分析阶段登记、实现前有效断言红灯，非占位断言），分布在 7 个测试文件；另按规格修订 **3 个既有测试文件**（修订依据见下方影响清单）。全部用例经真实入口驱动（看板页面、atb CLI、守卫钩子、交付文档原文），断言独立事实（runtime 状态文件、合回账本、dev 提交、页面可见控件），无 `assert.ok(false)` 占位。

| 规格维度 | 用例 | 数量 | 测试文件与方法 |
| --- | --- | --- | --- |
| SPEC-01 进入已合入（两条落账点） | SC-01-01、SC-01-02 | 2 | `scripts/tests/bin/agent/merged-status-closeout-req-20261215-003.test.mjs` · testReportCloseoutMarksItemMerged / testDeferredMergebackRetryMarksItemMerged |
| SPEC-02 系统专属状态 | SC-02-01、SC-02-02、SC-02-03 | 3 | `scripts/tests/ui/board/merged-status-drawer-req-20261215-003.test.mjs` · testStatusApiRejectsSettingMergedStatus；`scripts/tests/bin/tasks/merged-status-cli-req-20261215-003.test.mjs` · testCliRejectsMergedAsSystemOnlyStatus；`scripts/tests/bin/agent/merged-state-guard-req-20261215-003.test.mjs` · testGuardBlocksAtbStatusMerged |
| SPEC-03 已合入之后（无退回边） | SC-03-01、SC-03-02 | 2 | `scripts/tests/bin/tasks/merged-status-cli-req-20261215-003.test.mjs` · testCliRejectsReturnForMergedStatusItem；`scripts/tests/ui/board/merged-status-drawer-req-20261215-003.test.mjs` · testMergedDrawerKeepsOnlyCancelMergeActions |
| SPEC-04 开发中条目规则不变 | 豁免专用用例（见该节） | 0 | 复用 `scripts/tests/ui/board/merged-status-drawer-req-20261215-003.test.mjs` · testStatusApiRejectsSettingMergedStatus（护栏断言） |
| SPEC-05 上报信息保留 | SC-05-01 | 1 | 复用 `scripts/tests/bin/agent/merged-status-closeout-req-20261215-003.test.mjs` · testReportCloseoutMarksItemMerged |
| SPEC-06 存量条目迁移 | SC-06-01、SC-06-02 | 2 | `scripts/tests/bin/tasks/merged-status-cli-req-20261215-003.test.mjs` · testStartupMigratesLegacyMergedItemIdempotently；`scripts/tests/ui/board/merged-status-board-req-20261215-003.test.mjs` · testLegacyMergedItemMigratesAndBadgeRemoved |
| SPEC-07 发布自动完成 | SC-07-01、SC-07-02 | 2 | `scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs` · testReleaseSuccessCompletesVersionItems / testReleaseAutoCompleteSkipsNonTestItems（受影响既有用例修订后重登记为红灯） |
| SPEC-08 版本计划候选 | SC-08-01 | 1 | 同上文件 · testCreatePanelListsOnlyMergedInTestItems（同款修订重登记） |
| SPEC-09 看板三栏 | SC-09-01 | 1 | `scripts/tests/ui/board/merged-status-board-req-20261215-003.test.mjs` · testBoardReplacesTestingLaneWithMergedLane |
| SPEC-10 已上报未合入显示为开发中 | SC-10-01 | 1 | 同上文件 · testReportedUnmergedItemStaysInDevelopingLane |
| SPEC-11 徽标取消 | SC-11-01 | 1 | 同上文件 · testLegacyMergedItemMigratesAndBadgeRemoved（与 SPEC-06 共用，统计只计一次） |
| SPEC-12 保留上报信息 | SC-12-01 | 1 | `scripts/tests/ui/board/merged-status-drawer-req-20261215-003.test.mjs` · testMergedDrawerKeepsReportInfo |
| SPEC-13 操作入口归位 | SC-13-01、SC-13-02 | 2 | 同上文件 · testMergedDrawerKeepsOnlyCancelMergeActions（与 SPEC-03 共用）；`scripts/tests/bin/tasks/merged-status-cli-req-20261215-003.test.mjs` · testCliRejectsClaimAndReportForMergedItem |
| SPEC-14 文案与中英文同步 | SC-14-01 | 1 | `scripts/tests/ui/board/merged-status-board-req-20261215-003.test.mjs` · testTestingWordLeavesBoardChrome |
| SPEC-15 atb 命令 | SC-15-01 | 1 | `scripts/tests/bin/tasks/merged-status-cli-req-20261215-003.test.mjs` · testListFiltersMergedStatus |
| SPEC-16 看板接口 | SC-16-01 | 1 | `scripts/tests/ui/board/merged-status-drawer-req-20261215-003.test.mjs` · testStatusApiRejectsSettingMergedStatus（与 SPEC-02 共用）；`scripts/tests/ui/board/merged-status-board-req-20261215-003.test.mjs` · testBoardReplacesTestingLaneWithMergedLane（与 SPEC-09 共用） |
| SPEC-17 守卫钩子 | SC-17-01、SC-17-02 | 2 | `scripts/tests/bin/agent/merged-state-guard-req-20261215-003.test.mjs` · testGuardBlocksAtbStatusMerged / testGuardBlocksHttpStatusApiMerged |
| SPEC-18 文档同步 | SC-18-01、SC-18-02、SC-18-03、SC-18-04 | 4 | `scripts/tests/bin/commands/merged-state-docs-req-20261215-003.test.mjs` · testSkillDocsDescribeMergedMainline / testCloseoutDocMatchesMergedWording / testAgentsDocsMatchMergedState / testCommandDocsHaveNoTestingWording |

**环境边界**：页面用例走 lite 链（真实页面 + 生产前后端，`i_openReqBoard` / `i_openBuild` 装配，内存卷 + 虚拟子进程 + 共享浏览器）；CLI 用例走 litenvi 内存世界的虚拟 atb 子进程（零真实 OS 进程、零真实磁盘写入）；上报收口用例经 mock-agent 宿主边界 + 内存 Git（支持 worktree）；守卫用例经 mock-agent 的钩子边界（真实 hooks.json 匹配 state-guard bash 模式）；文档用例经模拟 npm pack 读分发包交付原文（AGENTS.md 中英文不在发布清单内，按仓库原文直读）。已合入现场一律按合回账本真实形状播种（`runtime/commits/runs/<runId>/run.json`，`phase=committed`，只写初始条件），后续状态变化全部由生产代码产生。新增界面文案的中英文同步由既有护栏 `ui/i18n/i18n-wiring.test.mjs` 在开发阶段承接，本轮不重复登记英文断言。

**执行命令**（红转绿后全量以 `npm test` 为准）：

```bash
node --test scripts/tests/ui/board/merged-status-board-req-20261215-003.test.mjs
node --test scripts/tests/ui/board/merged-status-drawer-req-20261215-003.test.mjs
node --test scripts/tests/bin/tasks/merged-status-cli-req-20261215-003.test.mjs
node --test scripts/tests/bin/agent/merged-status-closeout-req-20261215-003.test.mjs
node --test scripts/tests/bin/agent/merged-state-guard-req-20261215-003.test.mjs
node --test scripts/tests/bin/commands/merged-state-docs-req-20261215-003.test.mjs
node --test scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs
npx eslint scripts/tests/ui/board/merged-status-board-req-20261215-003.test.mjs scripts/tests/ui/board/merged-status-drawer-req-20261215-003.test.mjs scripts/tests/bin/tasks/merged-status-cli-req-20261215-003.test.mjs scripts/tests/bin/agent/merged-status-closeout-req-20261215-003.test.mjs scripts/tests/bin/agent/merged-state-guard-req-20261215-003.test.mjs scripts/tests/bin/commands/merged-state-docs-req-20261215-003.test.mjs scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs --max-warnings 0
```

**红灯现状（2026-12-15 实测）**：上表 23 例全部红灯（退出码 1、失败类型均为 `ERR_ASSERTION` 断言红灯，无等待超时、无加载错误）；各文件单跑耗时 0.3～20 秒，均在核验时限内。lint：上列 7 个文件 0 错误 0 警告。护栏用例（保持绿灯，不登记）：合并流的「未合入条目退回保持」「待测试条目拒绝手工完成」等（修订后文件内的 `SC-4-01`、`SC-4-02`、`SC-4-03` 三例在两种口径下都应成立，见影响清单）。

### 受影响的既有用例与修订依据（分析轮直接修订）

本单把「已合入」从推算值变成状态值，直接改动了三类既有契约的判定入口：① 看板档位派生（`confirming` 档取消，`merged` 档上线）与徽标渲染；② 版本候选与发布自动完成的资格判定（改为按 merged 状态）；③ 已合入条目的拦截口径（退回 / 完成的报错文案按状态给出）。凡以「开发中 + 已上报 + 合回账本」推算形态构造「已合入」现场的既有用例都被波及。修订原则：**保留原用例验证的契约，只把种子构造与断言口径搬到新状态下**；被本单取消的行为（徽标）改测「不出现」，替代验证在新增红灯用例里登记。

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-1-01 徽标展示（原契约随 SPEC-11 取消） | `scripts/tests/ui/requirements/merge-state-req-20261210-002.test.mjs` · testMergedBadgesShownOnCardAndDrawer | SPEC-11：徽标取消，已合入由状态本身表达 | 原断言「卡片与详情显示 merged/unmerged 徽标」与新规格直接冲突 | 重写预期：种子改为存量形态（开发中 + 上报 + 账本），断言列表与两个详情抽屉都没有 `data-merge-state` 徽标；红灯与替代验证同属新增用例 SC-11-01 / SC-06-01 同款断言，本文件不再重复登记红灯 | `node --test scripts/tests/ui/requirements/merge-state-req-20261210-002.test.mjs`（修订后 7 红 1 绿，红灯均为 ERR_ASSERTION） |
| SC-2-01 / SC-2-02 / SC-3-01 ～ SC-3-03（取消合入与拦截契约保持） | 同上文件 · testMergedDrawerHidesReturnsShowsCancelMerge / testStatusApiRejectsReturnForMergedItem / testCancelMergeModalShowsThreeReasonOptions / testCancelMergeCreatesRevertAndCopyItems / testCancelMergeDismissCreatesNothing | SPEC-03：拦截口径从「开发中+已上报+账本」推算改为 merged 状态判定；取消合入行为不变 | 种子里「已合入」条目改为 merged 状态 + 账本；档位点击改为新分栏自适应（merged 档上线点 merged，上线前旧档 confirming）；等待上限 8 秒 → 3 秒（红灯提速，绿灯不受影响） | 修改（本轮红灯：merged 状态条目在现状下拿不到取消合入入口、拦截文案缺「已合入 / 取消合入」指引） | 同上 |
| SC-4-01 / SC-4-02（待测试条目无确认完成 + 接口拒绝） | 同上文件 · testTestingDrawerHasNoDoneButton / testStatusApiRejectsDoneForTestingItems | SPEC-04：开发中（含已上报未合入）路径不变 | 种子同款搬迁；已合入条目的完成拒绝文案改按状态给出（具体文案归 SPEC-03），该面断言放宽为「拒绝 + 状态零变化」；未合入条目的原文案断言保持 | 修改（`SC-4-01` 因前置不可达红灯、`SC-4-02` 修订后两态都成立 → 保持绿灯护栏，不登记红灯） | 同上 |
| SC-2-03 终端拒绝已合入条目退回 | `scripts/tests/bin/tasks/merge-state-cli-req-20261210-002.test.mjs` · testCliRejectsReturnForMergedItem | SPEC-03：同款判定入口搬迁 | `f_seedReported` 助手改为 `f_seedStatus(p, id, status)`，SC-2-03 种子改 merged 状态；SC-4-03 种子改 `in-progress`（契约不变） | 修改（本轮红灯：merged 形态的退回拒绝文案缺「已合入 / 取消合入」） | `node --test scripts/tests/bin/tasks/merge-state-cli-req-20261210-002.test.mjs`（修订后 1 红 1 绿） |
| SC-1-01 / SC-2-01 / SC-3-01 / SC-4-01 / SC-5-01 / SC-6-01（候选口径与自动完成） | `scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs` · testCreatePanelListsOnlyMergedInTestItems / testCandidateEmptyStatesExplainScope / testReleaseSuccessCompletesVersionItems / testReleaseAutoCompleteSkipsNonTestItems / testPushFailureKeepsItemsUntilRetrySucceeds / testNpmFailureKeepsReleasedAndCompleted | SPEC-07 / SPEC-08：候选与自动完成按 merged 状态判定；空态文案「待测试中已合入」→「已合入」 | 种子助手新增 `f_merged`（merged 状态），候选主形态、自动完成主形态全部换为已合入条目；开发中已上报未合入条目转为「非已合入跳过」的反例（SC-3-02 新增第 4 条对照）；空态文案断言改新口径；面板打开等待从「候选行可见」改为「面板可见」（候选为空时面板照常打开） | 修改（7 例本轮全部红灯：候选不认 merged 状态、发布后条目停在 merged、空态仍是旧文案；其中 3 例登记为本单红灯，其余 4 例由本单 SPEC-07/08 红灯用例覆盖同一契约、不重复登记） | `node --test scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs`（修订后 7 红，均为 ERR_ASSERTION） |

**开发轮随实现同步的夹具面（2026-12-16 分析续跑核阅完成）**：下列测试文件的被验证行为本身不变，但装配构造点原先搭在「待测试（confirming）档」——新分栏上线后旧档位键与「开发中 + 已上报 + 账本」的已合入现场构造随状态判定搬迁而失效，修订是等价构造搬迁。开发轮实际修订 **56 个既有测试文件**（另有 6 个本单新增红灯用例文件，见上文各规格用例；`release-scope-autodone-req-20261210-003` 既是既有修订又承载本单 SPEC-07/08 重登记用例）。续跑核阅结论：**全部为等价搬迁或按已确认口径的改写，无删改断言语义换取通过**——40 个文件的修订 diff 带 REQ-20261215-003 注释留痕（含全部语义改写点：report-closeout「重复 report 幂等补交」按 SPEC-13 改为已合入条目拒绝上报、ai-testing-offline OFFLINE-02 按「待测试整体退出」口径改写为开发中展示、worktree-cleanup-release SC-06 预期放宽与 SC-23 标题随 SPEC-13 改写等）；其余 22 个无注释文件经逐行 diff 核阅确认为纯机械搬迁（档位键 `confirming → developing/merged`、已合入种子改 `status:'merged'`、徽标观测改按状态断言），合计 454 行改动无搬迁以外性质。续跑验证（2026-12-16，开发停放现场复测）：`npm run lint` 0 错 0 警告；本单 7 个关联测试文件 27 例全绿；修订既有文件抽查 6 文件 25 例全绿（merge-state-req 8、merge-state-cli 2、ai-testing-offline 3、worktree-cleanup-release 8、report-closeout 1、report-summary-case-count 3）。

**同步合回带入的 dev 侧用例变化（2026-12-16 分析轮核阅入库，run-20261216-105456-fd7a）**：开发复工期间两轮 dev 同步合并把其他条目已核准的用例变化带入 `ui/requirements` 的 `item-report`、`per-commit-req-20261201-002`、`req-detail-testcase` 三个文件（REQ-20261215-005 第五分类、BUG-20261215-018）。这些变化不是本单改动：上轮上报时，用例保护检查按「工作区对 dev 逐用例」归因，把本单认领基线里已留存的夹具搬迁（confirming → developing）误记为本单新改动而拦下 8 例（证据：`runtime/dispatch/runs/run-20261216-1101/case-protection-block-evidence.md`）。本轮分析核阅合并结果：**dev 侧变化与本单搬迁共存有效，三文件 14 例全绿**（item-report 2、per-commit 2、req-detail-testcase 10），按现状保留、不恢复原文——恢复等于删除他单核准断言。本轮完善 done 后，条目完善状态更新即触发「期间有新一轮分析完成」口径：开发重新认领时按当前工作区重新留存认领基线（覆盖 dev 同批变化），重报无需再动既有用例正文；单纯重新认领不刷新这类文件（f_refreshSyncedFiles 只在工作区与 dev 逐字一致时更新基线），故必须走本轮分析。检查器在该场景的三向归因长期修复另见 BUG-20261216-005。

实际修订清单（56 个既有文件，`scripts/tests/` 下路径，不含 `.test.mjs` 后缀）：

- `bin/agent`：report-closeout、worktree-cleanup-release-bug-20261204-004、worktree-lifecycle-req-20261125-005、worktree-rename-closeout-bug-20261202-006
- `bin/tasks`：merge-state-cli-req-20261210-002
- `ui/build`：board-residue-release-autodone-bug-20261210-006、build-guide-doc-req-20261201-008、build-local-deps-req-20261116-003、build-service-contract、build-workflows、dep-baseline-req-20261213-004、main-test-bug-merged-bug-20261214-005、release-scope-autodone-req-20261210-003、scheduled-release-auto-create-req-20261210-013、scheduled-release-skip-req-20261210-013
- `ui/requirements`：card-commit-hash-bug-20261129-010、case-count-consistency-bug-20261126-001、commit-filter-direction-bug-20261202-032、commit-hash-facade-req-20261208-005、config-classify-req-20261213-005、coverage-report-date-req-20261110-001、dev-changes-copy-icon-bug-20261203-002、dev-changes-tips-bug-20261202-005、drawer-accepted-return-req-20261204-005、drawer-tabs-row、feature-flag-ledger-req-20261211-007、feature-flag-req-20261211-007、item-report、merge-state-req-20261210-002、parked-flag-layout-bug-20261126-008、parked-return-flag-bug-20261212-001、per-commit-req-20261201-002、rail-actions-paths-req-20261204-006、report-coverage-bug-20261129-006、report-summary-case-count-bug-20261203-009、report-summary-copy-bug-20261202-033、report-summary-ok-marks-req-20261211-008、req-detail-testcase、requirements-associations、requirements-list、requirements-transitions、retire-batch-settings-req-20261124-004、test-change-details-req-20261125-002、test-changes-bug-20261124-001、tests-row-timeline-bug-20261201-005、worktree-cleanup-release-bug-20261204-004、worktree-drawer-req-20261125-005、worktree-reverify-async-bug-20261202-007、worktree-reverify-bug-20261129-008
- `ui/site`：site-i18n-bug-20261205-004、site-layout
- `ui/tasks`：ai-testing-offline-req-20261210-011、cron-auto-bug-dedup-bug-20261214-005、cron-manual-dev-mergeback-req-20261201-011、cron-manual-dev-resolve-req-20261201-011、perf-cmd-log-bug-20261203-005

（旧清单已按开发轮实际修订结果收敛为上方「实际修订清单」；旧清单中 `commit-poll-by-lane-req-20261211-009`、`detail-commit-req-20261130-005` 与 `ui/build/build-merge-*` 前缀形态经续跑核阅确认不在本单改动面内——前两者只操作「已完成」档（断言行为不变，仅注释残留「待测试」措辞），`build-merge-*` 系列的条目种子均为已完成状态或版本记录直接落盘、不经「待测试已合入」候选现场，实际修订以逐文件 diff 核阅结果为准。）

**核查后确认不受影响（抽样依据）**：`drawer-accepted-return-req-20261204-005` 中未上报开发中条目的退回用例（无账本、无 merged 概念）；`bin/tasks/status-accepted-return-analysis-*`（未合入条目直退已接受，SPEC-04 保持）；`ui/i18n/*`（词条增删由 wiring 护栏在开发轮承接）；`ui/build/build-publish.test.mjs` 等直接落盘版本记录的发布流用例（版本条目在看板不存在，不经候选）。

### 未覆盖范围

- **批量开发（loop / cron）的合回落账点**（SPEC-01 的「批量开发的合回」）：登记的 SC-01-02 用重试合回通道覆盖同一条落账函数；批量批次的端到端合回夹具（cron + 定时测试运行中上报）重、且本轮红灯核验时限紧，未单独登记——该通道与单条上报共用 `f_writeAutoCommitLedger` 后的置状态动作，开发轮实现时按同一入口接线，由全量测试兜底；如实现分叉需补登记。
- **「认领式暂停等待人工决策」（hold declare）对已合入条目的拒绝**（SPEC-13 枚举的命令之一）：`atb hold declare` 的前置校验随认领 / 上报同层实现，本轮未单独登记红灯；SC-13-02 已覆盖同层的 claim / report 拒绝，开发轮实现时按同一校验层接线。
- **界面文案的英文词典逐条断言**（SPEC-14 的中英文同步）：由既有 `ui/i18n/i18n-wiring.test.mjs` 护栏在开发阶段承接（新增中文词条必须带英文词条，否则护栏红），本轮只登记中文界面的「待测试」退出断言。

## 具体用例

### SPEC-01 进入已合入

规格原文：进入已合入：条目的合回落账成功（合回账本里出现该条目 `phase=committed` 的记录，即代码真的进了 dev）的那一刻，系统自动把条目从「开发中」置为「已合入」，历史留痕「代码合回 dev，自动置为已合入」。现有两个合回落账点都要触发：单条上报后的自动收口提交，以及批量开发的合回。

两个落账点各登记一例，均以条目状态文件、合回账本与 dev 提交为独立观测面；历史留痕断言最后一条 history 为 `in-progress → merged` 且注明自动置为已合入。

#### 正常流程

##### SC-01-01 上报收口合回成功自动置为已合入

场景：认领后在独立工作区写实现并上报，合回成功。输入：真实 atb claim / report 命令。预期：dev 出现本单提交、账本落 `phase=committed`，条目状态变 merged 且历史留痕。红灯原因：上报收口后条目仍为 in-progress（自动置为已合入尚未实现）。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/merged-status-closeout-req-20261215-003.test.mjs",
  "method": "testReportCloseoutMarksItemMerged"
}
```

##### SC-01-02 重试合回成功同样自动置为已合入

场景：上报时合回被 Git 拒绝挂起，故障撤销后经 `atb run autocommit` 重试合回成功。预期：与 SC-01-01 同款置状态与留痕。红灯原因：同上（重试路径同样停在 in-progress）。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/merged-status-closeout-req-20261215-003.test.mjs",
  "method": "testDeferredMergebackRetryMarksItemMerged"
}
```

### SPEC-02 已合入是系统专属状态

规格原文：已合入是系统专属状态：只有系统能把条目置为已合入。`atb status <ID> merged`、看板状态接口把条目置为已合入一律拒绝，与 `accepted` / `planned` / `done` 仅限人工是同一类保护（这三个人工专属状态本身规则不变）。

三个入口各一例：人工终端命令、看板状态接口、Agent 守卫钩子（钩子面另见 SPEC-17）。断言点：拒绝 + 文案说明「已合入由系统自动处置」+ 条目状态零变化。当前实现对 merged 一律按「非法状态」拒绝，文案不含系统专属说明——红灯落在文案断言上。

#### 正常流程

##### SC-02-01 状态接口拒绝把条目置为已合入

场景：对已接受与开发中条目经 `/api/item/<ID>/status` 提交 `to:"merged"`。预期：非 200、文案含「已合入」与「系统 / 自动」、状态文件不变。

```code-ref-js
{
  "path": "scripts/tests/ui/board/merged-status-drawer-req-20261215-003.test.mjs",
  "method": "testStatusApiRejectsSettingMergedStatus"
}
```

#### 异常流程

##### SC-02-02 终端拒绝把条目置为已合入

场景：人工终端执行 `atb status <ID> merged`。预期：非 0 退出、文案含「已合入」与「系统 / 自动」、条目保持已计划。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/merged-status-cli-req-20261215-003.test.mjs",
  "method": "testCliRejectsMergedAsSystemOnlyStatus"
}
```

##### SC-02-03 Agent 命令被守卫拦截

场景：mock Agent 经 Bash 执行 `atb status <ID> merged`，宿主 PreToolUse 守卫先行拦截。预期：`blocked=true` 且原因说明已合入由系统自动处置（与 SPEC-17 同口径）。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/merged-state-guard-req-20261215-003.test.mjs",
  "method": "testGuardBlocksAtbStatusMerged"
}
```

### SPEC-03 已合入之后

规格原文：已合入之后：已合入 → 已完成只由发布流程在版本发布成功那一刻自动执行（见第二节）。已合入没有任何退回边：不能退回已计划、已接受、开发中；要放弃本次合入用看板「取消合入」，其行为（新建回退需求与复制需求）不变。

#### 正常流程

##### SC-03-01 终端拒绝已合入条目退回

场景：merged 状态条目执行 `atb status <ID> planned` 与 `accepted`。预期：两个命令都失败、文案说明已合入并指引「取消合入」、状态 / 上报标记 / 认领者 / 认领锁零变化（上报信息保留是 SPEC-05 口径）。红灯原因：当前按「非法流转」拒绝，文案无指引。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/merged-status-cli-req-20261215-003.test.mjs",
  "method": "testCliRejectsReturnForMergedStatusItem"
}
```

#### 异常流程

##### SC-03-02 已合入条目详情只留取消合入类操作

场景：已合入条目详情抽屉。预期：没有退回已计划 / 退回已接受 / 确认完成按钮，保留「取消合入」；已完成只能由发布流程达成（SC-07-01 反向保证 merged → done 无人工入口）。红灯原因：merged 形态暂无任何操作按钮，取消合入入口缺失。

```code-ref-js
{
  "path": "scripts/tests/ui/board/merged-status-drawer-req-20261215-003.test.mjs",
  "method": "testMergedDrawerKeepsOnlyCancelMergeActions"
}
```

### SPEC-04 开发中条目（含已上报但未合入）的规则不变

规格原文：开发中条目（含已上报但未合入）的规则不变：可人工退回已计划 / 退回已接受（交回分析），认领会话可交回分析；已上报的开发中条目仍不能人工置为已完成。

本规格是「保持现状」条款：退回与交回分析能力由 REQ-20261204-005 已交付的既有绿用例覆盖（`bin/tasks/status-accepted-return-analysis-req-20261204-005`、`ui/requirements/drawer-accepted-return-req-20261204-005`、修订后 `merge-state-*` 的 SC-4 组护栏），本单不改动这些规则、没有可登记的新行为红灯；引用块是本单新增拦截代码不得误伤开发中路径的护栏断言——置为已合入被拒后，开发中条目必须保持 in-progress 原状。

```code-ref-js
{
  "path": "scripts/tests/ui/board/merged-status-drawer-req-20261215-003.test.mjs",
  "method": "testStatusApiRejectsSettingMergedStatus"
}
```

豁免专用用例：开发中条目的退回 / 交回分析 / 完成拦截是现状能力（既有绿用例承接，见上文），无新行为可登记红灯；引用块内「被拒后开发中条目保持 in-progress」断言与新分栏用例（SC-10-01 的开发中档展示）共同保证新状态机不误伤开发中路径。

### SPEC-05 上报信息保留

规格原文：上报信息保留：进入已合入后，上报时间、上报摘要、测试报告等上报信息原样保留，不因状态变化清除；这些信息只在退回（开发中 → 已计划 / 已接受）时才清除，与现状一致。

#### 正常流程

##### SC-05-01 进入已合入后上报信息原样保留

场景：与 SC-01-01 同一现场（统计只计一次）：上报收口合回成功后核对状态文件。预期：`agentCompletedAt` 与 `lastReport` 原样保留；对照面是退回场景（既有用例覆盖退回时清除）。红灯原因：SC-01-01 同例——置状态尚未实现，本例的红由同例置状态断言产生。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/merged-status-closeout-req-20261215-003.test.mjs",
  "method": "testReportCloseoutMarksItemMerged"
}
```

### SPEC-06 已有的已合入条目自动迁移

规格原文：已有的已合入条目自动迁移：本需求上线时，已经处于「开发中 + 已上报 + 合回账本有已提交记录」的存量条目，由系统自动置为已合入，历史留痕「存量迁移：已合入」。迁移在看板服务与 `atb` 命令启动时执行，可重复执行不重复留痕；合回账本读不到的条目不动，保持开发中。

命令启动面与看板服务启动面各一例；幂等与隔离对照（无账本条目不动）在 SC-06-02 内断言。

#### 正常流程

##### SC-06-01 命令启动迁移存量已合入条目且幂等

场景：两条开发中已上报条目（甲带账本、乙无账本），连续执行两次 `atb list`。预期：甲迁为 merged 且恰留一条「存量迁移」痕迹、乙保持开发中、重复启动不重复留痕、上报信息保留。红灯原因：迁移尚未实现。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/merged-status-cli-req-20261215-003.test.mjs",
  "method": "testStartupMigratesLegacyMergedItemIdempotently"
}
```

##### SC-06-02 看板服务启动迁移且徽标下线

场景：存量形态条目打开看板。预期：条目出现在已合入档、详情状态显示「已合入」、迁移留痕进状态文件；列表与详情不再有徽标（SPEC-11 同款断言）。红灯原因：迁移与徽标取消均未实现（存量条目仍带徽标、停在旧形态）。

```code-ref-js
{
  "path": "scripts/tests/ui/board/merged-status-board-req-20261215-003.test.mjs",
  "method": "testLegacyMergedItemMigratesAndBadgeRemoved"
}
```

### SPEC-07 发布自动完成

规格原文：发布自动完成：版本发布成功后，发布流程把版本计划里状态为「已合入」的条目置为已完成，留痕「发布成功自动完成」。已是完成的幂等跳过；其他状态的条目跳过并在结果里写明「当前状态 X（非已合入），不流转」。

用例沿用 REQ-20261210-003 的发布流端到端夹具（真实发布确认 + 远端推送模拟），种子按新口径换为已合入状态条目；原用例验证的契约（发布落账、推送失败重试、npm 不回退）保持不变。

#### 正常流程

##### SC-07-01 发布成功后版本计划内已合入条目自动完成

场景：一条已合入条目随已合并版本发布成功。预期：条目状态文件变 done 且历史留痕「发布成功自动完成」。红灯原因：自动完成仍按旧口径判定，merged 条目被跳过停在 merged。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs",
  "method": "testReleaseSuccessCompletesVersionItems"
}
```

#### 异常流程

##### SC-07-02 非已合入条目跳过不流转

场景：已合入、已完成、已接受、开发中已上报未合入四条条目同版发布成功。预期：仅已合入条目变 done；开发中已上报未合入条目保持 in-progress（非已合入，不流转）、不阻塞发布。红灯原因：当前实现把开发中已上报条目置为 done（旧「待测试」口径），新口径要求跳过。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs",
  "method": "testReleaseAutoCompleteSkipsNonTestItems"
}
```

### SPEC-08 版本计划候选

规格原文：版本计划候选：能纳入版本计划、能加入某个版本的条目，口径改为「状态为已合入且未纳入任何版本」。相关的候选说明、两种空态提示、面板副标题里的「待测试中已合入」说法全部改为「已合入」。

#### 正常流程

##### SC-08-01 新建与添加面板只列已合入条目

场景：四条条目（已合入带 dev 提交、开发中已上报未合入带工作分支提交、已完成、开发中未上报）打开新建与添加面板。预期：候选只有已合入条目，其余三类不出现。红灯原因：候选仍按旧口径判定，merged 条目进不了候选。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs",
  "method": "testCreatePanelListsOnlyMergedInTestItems"
}
```

空态文案与接口兜底拒绝的配套断言随本文件 `SC-2-01`、`SC-4-01` 修订一并在开发轮转绿（同为 SPEC-08 口径，不重复登记红灯）。

### SPEC-09 三栏改为「开发中 | 已合入 | 已完成」

规格原文：三栏改为「开发中 | 已合入 | 已完成」：「待测试」栏取消。开发中栏放状态为开发中的全部条目；已合入栏放状态为已合入的条目；已完成栏范围、排序、操作入口、空态文字不变。

#### 正常流程

##### SC-09-01 看板分栏出现已合入档并取消待测试档

场景：已合入、已上报未合入、已完成三条条目打开看板。预期：筛选条出现 merged（已合入）档且计数为 1、无 confirming（待测试）档、筛选条无「待测试」字样。红灯原因：merged 档尚未实现，confirming 档仍在。

```code-ref-js
{
  "path": "scripts/tests/ui/board/merged-status-board-req-20261215-003.test.mjs",
  "method": "testBoardReplacesTestingLaneWithMergedLane"
}
```

### SPEC-10 已上报未合入的条目显示为开发中

规格原文：已上报未合入的条目显示为开发中：这类条目在开发中栏，状态文字显示「开发中」，按原有排序规则插入，栏内计数包含它们。条目合回 dev 后自动从开发中栏移到已合入栏，两栏计数同步变化。

#### 正常流程

##### SC-10-01 已上报未合入条目显示为开发中

场景：开发中已上报未合回条目（无合回账本）。预期：开发中档列表含它、已合入档不含它、详情状态文字为「开发中」。红灯原因：当前该条目在 confirming（待测试）档，开发中档没有它。

```code-ref-js
{
  "path": "scripts/tests/ui/board/merged-status-board-req-20261215-003.test.mjs",
  "method": "testReportedUnmergedItemStaysInDevelopingLane"
}
```

### SPEC-11 徽标调整

规格原文：徽标调整：卡片与详情里的「已合入 / 未合入」徽标取消（已合入由状态本身表达，未合入就是开发中）。

#### 正常流程

##### SC-11-01 列表与详情不再有已合入未合入徽标

场景：与 SC-06-02 同一现场（统计只计一次）：存量形态条目迁移后，所在档列表与两个详情抽屉断言无 `data-merge-state` 元素。红灯原因：徽标仍按旧口径渲染（存量条目当前带「已合入」徽标）。

```code-ref-js
{
  "path": "scripts/tests/ui/board/merged-status-board-req-20261215-003.test.mjs",
  "method": "testLegacyMergedItemMigratesAndBadgeRemoved"
}
```

### SPEC-12 已合入栏的卡片保留上报信息

规格原文：已合入栏的卡片保留上报信息：提交状态、测试报告入口、上报摘要等上报后才有 information 的展示，在已合入栏照常提供，不因为不再是「开发中」状态而消失。已合入且带工作区清理记录的条目，仍显示收口待处理提示与解除入口。

#### 正常流程

##### SC-12-01 已合入条目详情保留上报信息与清理解除入口

场景：已合入条目带上报时间 / 上次报告 / 工作区清理记录，打开已合入档详情。预期：有「代码检视」按钮（`data-report-gen`）、有「提交状态」入口（`data-commit-toggle`）、有「最近报告」字段、有「解除清理记录」入口（`data-wt-release`）。红灯原因：报告与提交状态入口当前只认「开发中 + 已上报」推算形态，merged 形态拿不到。

```code-ref-js
{
  "path": "scripts/tests/ui/board/merged-status-drawer-req-20261215-003.test.mjs",
  "method": "testMergedDrawerKeepsReportInfo"
}
```

### SPEC-13 操作入口随状态归位

规格原文：操作入口随状态归位：只对开发中条目有意义的操作（强制收尾、退回已计划 / 退回已接受、交回分析、重新认领）不再出现在已合入条目上；已合入条目保留「取消合入」与查看类入口。对已合入条目调用认领、上报、交回分析、认领式暂停等待人工决策等命令时拒绝，并说明「条目已合入」。

界面面与命令面各一例（界面面与 SPEC-03 的 SC-03-02 共用同一用例，统计只计一次）。

#### 正常流程

##### SC-13-01 已合入条目详情只留取消合入类操作

场景：与 SC-03-02 同例。预期：开发中专属操作按钮全部不渲染、保留取消合入。红灯原因：同 SC-03-02（merged 形态暂无按钮，取消合入入口缺失）。

```code-ref-js
{
  "path": "scripts/tests/ui/board/merged-status-drawer-req-20261215-003.test.mjs",
  "method": "testMergedDrawerKeepsOnlyCancelMergeActions"
}
```

#### 异常流程

##### SC-13-02 终端拒绝认领与上报已合入条目

场景：merged 状态条目执行 `atb claim` 与 `atb report`。预期：两个命令都失败且文案说明「条目已合入」，条目状态与上报信息零变化。红灯原因：当前认领拒绝文案只写「当前状态 merged 不能认领」，未说明条目已合入；上报同理。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/merged-status-cli-req-20261215-003.test.mjs",
  "method": "testCliRejectsClaimAndReportForMergedItem"
}
```

### SPEC-14 文案与中英文同步

规格原文：文案与中英文同步：界面里不再出现「待测试」作为状态或栏名；所有新增与修改的文案中英文同步（界面文案集中在 `scripts/web/i18n.js`），新状态的样式（状态标签、卡片）与现有状态同款。

#### 正常流程

##### SC-14-01 待测试字样退出看板界面

场景：已上报未合入条目 + 已合入条目打开看板。预期：筛选条无「待测试」、开发中档卡片无「待测试」标注（上报只是信息，不另加专门标记）、详情状态区无「待测试」。红灯原因：待测试档与「待测试」小旗仍在界面上。

```code-ref-js
{
  "path": "scripts/tests/ui/board/merged-status-board-req-20261215-003.test.mjs",
  "method": "testTestingWordLeavesBoardChrome"
}
```

### SPEC-15 atb 命令

规格原文：atb 命令：`atb list` 与 `--status` 筛选支持已合入；`atb show` 的状态与历史如实显示已合入。错误提示里描述合法路径的文字更新为新的主干（开发中 → 已合入 → 已完成）。

#### 正常流程

##### SC-15-01 list 筛选与计数支持已合入

场景：已合入条目 + 开发中条目执行 `atb list --status merged --json`、`atb list`、`atb show --json`。预期：筛选只命中已合入条目、计数行出现 merged 维度、show 如实返回 merged 状态。红灯原因：`--status merged` 当前直接报「非法」，状态词表没有 merged。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/merged-status-cli-req-20261215-003.test.mjs",
  "method": "testListFiltersMergedStatus"
}
```

### SPEC-16 看板接口

规格原文：看板接口：列表与详情接口返回的状态值为已合入，状态接口置为已合入被拒（同 SPEC-02）。依赖状态的统计数字（各栏计数、列表页统计）按新状态计算。

#### 正常流程

##### SC-16-01 接口状态值与统计按新状态计算

场景：与 SC-02-01 / SC-09-01 共用现场（统计只计一次）：状态接口拒绝置为已合入且条目保持原状态（状态值不被非法改写）；已合入条目计入 merged 档计数。红灯原因：同 SC-02-01 / SC-09-01（文案缺系统专属说明、merged 档不存在）。

```code-ref-js
{
  "path": "scripts/tests/ui/board/merged-status-drawer-req-20261215-003.test.mjs",
  "method": "testStatusApiRejectsSettingMergedStatus"
}
```

```code-ref-js
{
  "path": "scripts/tests/ui/board/merged-status-board-req-20261215-003.test.mjs",
  "method": "testBoardReplacesTestingLaneWithMergedLane"
}
```

### SPEC-17 守卫钩子

规格原文：守卫钩子：Agent 直接把条目写成已合入（改状态文件或调状态接口）被钩子拦截，口径与 `accepted` / `planned` / `done` 相同。

直写状态文件的拦截是既有能力（所有 `runtime/status` 写入已被拦，既有用例覆盖，不重复登记）；本单新增的是命令与 HTTP 调用目标值 merged 的拦截。

#### 正常流程

##### SC-17-01 Agent 执行 atb status merged 被守卫拦截

场景：mock Agent 经 Bash 执行 `atb status <ID> merged`，经真实 hooks.json 调起 state-guard bash 模式。预期：`blocked=true` 且原因说明已合入由系统自动处置。红灯原因：守卫拦截清单没有 merged，命令放行执行。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/merged-state-guard-req-20261215-003.test.mjs",
  "method": "testGuardBlocksAtbStatusMerged"
}
```

#### 异常流程

##### SC-17-02 Agent 调状态接口置已合入被守卫拦截

场景：mock Agent 经 Bash 用 curl POST `/api/item/<ID>/status`、body `{"to":"merged"}`。预期：命令被拦截且原因说明已合入。红灯原因：HTTP 拦截清单同样没有 merged。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/merged-state-guard-req-20261215-003.test.mjs",
  "method": "testGuardBlocksHttpStatusApiMerged"
}
```

### SPEC-18 随代码走的文档同步

规格原文：随代码走的文档同步：仓库里的协作规则与技能文档里凡是描述状态机、「待测试」「已合入 / 未合入」的地方一并更新——`AGENTS.md` 与英文版、atb-req 主技能与收尾 / 批量规范、atb-dev 技能、`commands/` 下的命令说明。根目录 README / GUIDE / FEATURES 属于发布文档，按发布文档流程在本版发布材料里更新，不在本单收口提交范围内，但本单需列出需要改的说法与位置。

文档内容属可测行为，按交付原文断言（skills / commands 经模拟 npm pack 读分发包，AGENTS.md 中英文不在发布清单、按仓库原文直读）。根目录 README / GUIDE / FEATURES 的发布材料更新不在本单范围，其需改的说法与位置已在本节末尾列出，供发布文档流程使用。

#### 正常流程

##### SC-18-01 技能文档状态机写明已合入主干

场景：读 atb-req 主技能与批量规范。预期：状态机主干写明 `in-progress → merged → done`，不再有「待测试中已合入」推算式说法。红灯原因：两处主干仍是旧写法。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/merged-state-docs-req-20261215-003.test.mjs",
  "method": "testSkillDocsDescribeMergedMainline"
}
```

#### 异常流程

##### SC-18-02 收尾规范同步已合入口径

场景：读 atb-req 收尾规范。预期：不再把「待测试」描述为看板形态、已合入按状态本身描述。红灯原因：收尾规范仍以「待测试」与「已合入 / 未合入」徽标口径描述。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/merged-state-docs-req-20261215-003.test.mjs",
  "method": "testCloseoutDocMatchesMergedWording"
}
```

##### SC-18-03 仓库协作规则与已合入状态一致

场景：读 AGENTS.md 中英文版。预期：中文版无「待测试」且写明 merged 标识；英文版不再用 Ready-for-Test 描述状态且写明 Merged 状态名。红灯原因：中文版 4 处「待测试」、无 merged；英文版多处 Ready-for-Test。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/merged-state-docs-req-20261215-003.test.mjs",
  "method": "testAgentsDocsMatchMergedState"
}
```

##### SC-18-04 命令说明无待测试残留

场景：读分发包 commands/ 全部 markdown。预期：无「待测试」残留。红灯原因：board.md / dev.md 仍有该说法。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/merged-state-docs-req-20261215-003.test.mjs",
  "method": "testCommandDocsHaveNoTestingWording"
}
```

**发布文档（本单范围外）需改的说法与位置**（供发布文档流程使用）：根 `README.md`「已完成（待测试随版本发布自动完成）」「发布候选是「待测试中已合入」的条目（REQ-20261210-003）」两节；`GUIDE.md` 状态说明里的「待测试」栏描述；`FEATURES.md` 发布与版本计划章节的候选口径；对应 `_en` 版本的 Ready-for-Test / tested-and-merged 说法——均随本版发布材料更新，不随本单收口提交。
