# web-actions 迁移复核清单（2026-11-01）

> 最新范围：[全量迁移方案](./web-actions-full-migration-plan.md) 已为当前源码仍注册的 242 条用例逐条提供方案；本文保留历史执行基线，不再作为剩余用例永久保留的依据。

> 2026-11-02 复核修正：本文保留上轮执行与处置记录，但将剩余 328 条统称「非页面契约」过于保守。
> 原例直接调用 action、手写状态或读取模型，不构成整例不可迁的理由。后续范围以
> [contract 迁移再分析](./contract-blackbox-reassessment.md) 为准；其中页面候选仍须逐断言补齐并验证，尚未实施的新迁移不能计为通过。

本次范围：继续按 REQ-20261031-004 处理 web-actions 到真实页面黑盒的迁移。此清单记录改前基线，不以存在目标场景编号证明原断言已经完整迁移。

## 改前基线

- 当前目录 82 个用例文件，另有 utils.mjs。旧台账记载 371 条保留用例；独立执行发现 form-search 的循环另注册 req/ask 两条，实际注册总数为 373。
- 旧台账 236 条有黑盒目标，135 条没有；补入遗漏的两个循环注册项后无目标为 137 条。映射仅证明同主题存在，不代表内部矩阵、错误分支和副作用断言等价。
- Node v22.12.0、TZ=Asia/Shanghai，逐文件独立执行，单文件预算 25 秒：62 文件通过、19 文件失败、1 文件超时。产出完整汇总的 366 条中 326 通过、40 失败；超时文件另有 7 条注册用例，未取得完整执行汇总。
- action.test.mjs 的 skipUnstableVm=true，且 run-all 排除该包装器；因此这些通过数来自本轮独立核验，不能描述为已经纳入 npm test。
- action-fixture.mjs / web-actions/utils.mjs 实际使用 lite 门面与真实 loopback 服务；残留的 diff/md-rich/time 用例另用 vm 普通上下文，有些还抽取源码片段。未发现用例直接依赖 openBrowserEnvironment。
- 既有根目录 web-actions-用例盘点.md 的 292 计数和按文件判断“已覆盖”不足以作为删除依据，本轮不覆盖该文件。

## 分类边界

- 可见功能：需求、任务/确认/派发、build、commands、project、setting。用户动作必须来自真实页面，成功回包必须来自生产后端。
- 静态约束：md-rich 的脚本/接线/样式/词典，diff-view 的接线/样式/词典，splitter 的退役守卫。按此前口径集中标记，不用目录搬移伪装成页面测试。
- 无页面入口：工厂身份、内部返回值/非法输入矩阵；隐藏的 files/marketing/release/oncall 及结构化测试证据面板，用户已确认分类保留，不恢复隐藏入口。
- 通用库：本目录未发现独立 litenvi-node 通用能力用例。时区/Markdown/diff 等测试针对 ATB 前端模块，不能因底层用了 VM 就归入库测试。

## 逐文件执行基线

| 文件 | 注册数 | 已有黑盒映射数 | 本轮独立执行 | 备注 |
| --- | ---: | ---: | --- | --- |
| app-boundary-completion.mjs | 10 | 10 | 通过 | — |
| app-controls-completion.mjs | 7 | 6 | 通过 | — |
| app-input-completion.mjs | 3 | 3 | 通过 | — |
| app-orchestration-completion.mjs | 3 | 3 | 通过 | — |
| app-presentation-completion.mjs | 4 | 4 | 通过 | — |
| app-residual-completion.mjs | 11 | 10 | 通过 | — |
| app-rules-completion.mjs | 3 | 3 | 通过 | — |
| application-composition.mjs | 4 | 0 | 通过 | — |
| application-testing-wiring.mjs | 1 | 0 | 通过 | — |
| banner-stack.mjs | 2 | 0 | 通过 | — |
| batch-flow.mjs | 3 | 3 | 通过 | — |
| batch-refine.mjs | 2 | 2 | 通过 | — |
| board-filter.mjs | 4 | 4 | 通过 | — |
| board-snapshot.mjs | 2 | 2 | 通过 | — |
| board-sort.mjs | 2 | 2 | 通过 | — |
| board.mjs | 1 | 1 | 通过 | — |
| build-boundary-completion.mjs | 7 | 7 | 通过 | — |
| build-doc-rules-migration.mjs | 10 | 10 | 通过 | — |
| build-edit-migration.mjs | 15 | 15 | 通过 | — |
| build-lifecycle-completion.mjs | 2 | 2 | 失败 | repeatedLifecycleReconcileDoesNotDuplicateReadOrPoll |
| build-publish-migration.mjs | 4 | 4 | 失败 | mergedVersionChecksThenWaitsForExplicitConfirmation；checkFailureNeverReadsPlanOrStartsAndRetryChecksAgain；busyCheckCannotCloseOrCreateDuplicateFlow |
| build-workflows-migration.mjs | 12 | 12 | 失败 | addCandidatesExcludeEveryVersionOccupancy；creationAssociatesWholeCommitGroup；mergeFeedbackAndDuplicateGuard；logPagingFailureKeepsLoadedDataAndRetriesTarget；searchModesPreserveQueryAndPagination |
| commands-boundary-completion.mjs | 3 | 3 | 通过 | — |
| commands-migration.mjs | 8 | 7 | 失败 | reloadRestoresRecentAndItsArguments；recentStorageIsProjectScoped；unavailableStorageKeepsSessionButNotReload；sameCommandDeduplicatesAndFailuresDoNotEnterRecent；dangerousCommandRequiresExplicitConfirmation；lostExecutionRecordIsUnknownRatherThanSuccess |
| confirm-lifecycle-migration.mjs | 7 | 5 | 超时 | — |
| confirms-completion.mjs | 4 | 4 | 通过 | — |
| confirms-flow.mjs | 3 | 3 | 通过 | — |
| confirms-verify.mjs | 4 | 0 | 失败 | verifyTaskRefreshesFingerprint；continueCommitsAndResolves；continueFailsWhenNpmTestFails |
| create-attachment.mjs | 1 | 1 | 通过 | — |
| create-bug.mjs | 1 | 1 | 通过 | — |
| create-validation.mjs | 1 | 1 | 通过 | — |
| delete-requirement.mjs | 2 | 2 | 失败 | deleteSubmittedRequirement |
| diff-view-rules.mjs | 14 | 0 | 通过 | — |
| discussion-workflows-migration.mjs | 9 | 0 | 失败 | draftOverridesPreserveFieldsAndSkipUnselectedOrInvalid；partialCreateRetriesOnlyFailedDraftAndSingleFlight；archiveResumeFollowsFilterAndKeepsPublishedOutcomes；rereadRefreshesDetailAndRequestFailureIsRetryable；editingRefreshesOnlyListAndDefersDetail |
| dispatch-flow.mjs | 6 | 6 | 通过 | — |
| doc-link-completion.mjs | 2 | 2 | 通过 | — |
| drafts-completion.mjs | 3 | 0 | 失败 | aiTypeChangeInvalidatesPreviousTaskAndLoadsCorrectInputs |
| edit-content.mjs | 1 | 1 | 通过 | — |
| files-cache-legacy.mjs | 1 | 0 | 失败 | legacyCacheRefresh |
| files-completion.mjs | 4 | 0 | 失败 | layerStackTruncatesAndReusesCache；refreshSingleFlightKeepsFailedLayerCache |
| form-search-migration.mjs | 12 | 9 | 通过 | 台账漏记 2 条循环注册用例； |
| git-workflow.mjs | 2 | 2 | 通过 | — |
| holds-completion.mjs | 3 | 3 | 通过 | — |
| holds-confirms.mjs | 3 | 3 | 通过 | — |
| holds-flow.mjs | 4 | 4 | 通过 | — |
| init-project.mjs | 2 | 2 | 通过 | — |
| input-rule-completion.mjs | 6 | 6 | 通过 | — |
| invalid-transition.mjs | 1 | 1 | 通过 | — |
| items-business.mjs | 5 | 5 | 通过 | — |
| items-doc-link.mjs | 2 | 2 | 通过 | — |
| items-doc-rules.mjs | 3 | 0 | 通过 | — |
| items-read-completion.mjs | 4 | 4 | 通过 | — |
| marketing-profile-migration.mjs | 13 | 0 | 通过 | — |
| marketing-rules.mjs | 3 | 0 | 通过 | — |
| marketing-workflows-migration.mjs | 5 | 0 | 失败 | aiRegistrationCopiesPromptAndNeverExecutesIt |
| md-rich-rules.mjs | 18 | 8 | 通过 | — |
| plan-failure.mjs | 3 | 3 | 通过 | — |
| plan-requirement.mjs | 2 | 2 | 通过 | — |
| prel-release.mjs | 2 | 0 | 失败 | prelFromBuildFreezeChain |
| project-global.mjs | 3 | 2 | 失败 | healthAndScanBaseline；fsEndpointsReadSeededFiles |
| project-manage.mjs | 8 | 7 | 通过 | — |
| read-docs.mjs | 1 | 1 | 通过 | — |
| release-boundary-completion.mjs | 2 | 0 | 通过 | — |
| release-completion.mjs | 3 | 0 | 通过 | — |
| release-plan.mjs | 3 | 0 | 失败 | releaseEnvSummary；productReleaseStateAndConfig |
| release-workflows-migration.mjs | 8 | 0 | 失败 | precheckWaitsForPlanAndNeverStartsAutomatically；precheckFailureKeepsDraftAndAllowsRetry |
| rename-title.mjs | 2 | 2 | 通过 | — |
| req-discussion-migration.mjs | 6 | 0 | 失败 | archiveNeverAppliesREADMEChangesAndApplyIsExplicitAndIdempotent |
| restore-completion.mjs | 4 | 2 | 通过 | — |
| search-api.mjs | 1 | 1 | 失败 | searchCreatedItem |
| settings-api.mjs | 4 | 4 | 通过 | — |
| settings-completion.mjs | 4 | 4 | 失败 | homepageSaveFailureKeepsInputAndRetryConverges |
| settings-factory-completion.mjs | 6 | 4 | 失败 | homepageAndReleaseSaveBranches |
| settings-flow.mjs | 3 | 3 | 通过 | — |
| settings-quality-devtesting.mjs | 7 | 0 | 通过 | — |
| settings-residual-completion.mjs | 2 | 2 | 通过 | — |
| splitter-rules.mjs | 7 | 0 | 通过 | — |
| task-entry-completion.mjs | 2 | 2 | 通过 | — |
| tasks-completion.mjs | 5 | 5 | 通过 | — |
| testing-domain.mjs | 5 | 0 | 通过 | — |
| time-local-fmt.mjs | 1 | 0 | 通过 | — |
| view-boundary-migration.mjs | 7 | 4 | 通过 | — |

## 本轮实施结果

- 当前 373 项明确分流：29 项页面工作流由 Blackbox 完整替换、16 项静态检查原样集中、328 项内部/隐藏契约分类保留。之前已经替换的 6 项不重复计入本轮。
- build-edit 原 15 项中 13 项转页面，两个内部 refresh 契约保留到 contract-build-edit-migration.mjs；build-publish 4 项、build-workflows 12 项的旧集成入口退役。
- 新增 SC-BUILD-EDIT-07/08、SC-BUILD-ANSWER-05/06/07/08 共 6 条真实页面用例，补合法长度边界、未微调应用、失败重试、在途防重复与重渲染保留输入。
- 其余保留文件均按 contract- 命名；其中有页面映射的混合用例，额外内部矩阵继续保留，不能把它们说成已整体删除。
- 16 条静态 callback 的 SHA-256 由迁移守卫直接核验；76 份契约文件逐字保留，另外 4 份拆分文件的剩余 callback 正文完整保留。
- 无页面契约仍沿用旧整体排除，本轮不修复其历史失败；后续需单独整改执行基建，不能把分类保留计为 npm test 持续通过。

## 逐条去向（本轮分类）

页面目标是主题投影；只有标明“页面替换”的条目退役原 action 场景。标明“契约保留”的条目保留全部额外断言。

保留理由沿用历史台账说明额外输入和内部断言；其中历史 Bug 编号不代表当前缺陷仍存在，执行结果以本轮改前独立核验和改后实际执行为准。

### app-boundary-completion.mjs

保留位置：`scripts/tests/web-actions/contract-app-boundary-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| refineStartUsesAllCandidatesDespiteSearch | 契约保留 | requirements/requirements-tasks.test.mjs#SC-REQ-TASK-02 | 原例直接更换候选数组并读取canStart/query字段；页面全队列启动行为已覆盖。 |
| timelineAndAttemptRulesPreserveInputs | 契约保留 | requirements/requirements-holds.test.mjs#SC-REQ-HOLD-01<br>tasks/dispatch.test.mjs#SC-DISPATCH-06 | 原例注入custom取消类型与未知事件，逐字段断言内部presentation且验证数组引用未变；页面无这些输入控件。 |
| inheritResolutionAndCatalogRules | 契约保留 | tasks/dispatch.test.mjs#SC-DISPATCH-01<br>tasks/dispatch.test.mjs#SC-DISPATCH-04 | 原例手写未解析模型来源与目录对象；真实模型探测依赖宿主Codex，缺失字段组合保留单元断言。 |
| recoveryEligibilityRequiresFinishedPhaseAndThread | 契约保留 | tasks/dispatch.test.mjs#SC-DISPATCH-06<br>tasks/dispatch.test.mjs#SC-DISPATCH-07 | 原例枚举阶段×缺线程的内部展示对象；页面已覆盖blocked原线程日志与恢复失败，阶段矩阵原断言保留。 |
| verificationAndDraftBinding | 契约保留 | tasks/dispatch.test.mjs#SC-DISPATCH-04<br>tasks/dispatch.test.mjs#SC-DISPATCH-08 | 原例直接注入lastVerification和modelDraft不一致对象，页面不能写入这类内部组合。 |
| selectionPreviewAndAttributionRules | 契约保留 | requirements/requirements-tasks.test.mjs#SC-REQ-TASK-03<br>tasks/confirms.test.mjs#SC-CONFIRM-07 | 原例用A/B非法单号与人工Map构造归属查询，精确null/数组返回值不暴露于页面。 |
| moduleDispatchPreservesRestoreAndReleaseOrder | 契约保留 | build/build-workflows.test.mjs#SC-BUILD-FLOW-06 | 原例注入ATBBuild适配器并断言restore/open/refresh调用顺序，页面不能替换模块桥或调用未知模块。 |
| retryEligibilityAndConfigDefaults | 契约保留 | tasks/dispatch.test.mjs#SC-DISPATCH-01<br>tasks/dispatch.test.mjs#SC-DISPATCH-02<br>tasks/dispatch.test.mjs#SC-DISPATCH-10 | 原例直接枚举阶段读取canRetry及缺省配置对象，保留精确布尔返回值断言。 |
| navigationAndVisibilityRules | 契约保留 | project/project.test.mjs#SC-PROJECT-05<br>tasks/dispatch.test.mjs#SC-DISPATCH-01<br>tasks/tasks.test.mjs#SC-TASK-01 | 原例人工制造当前项目不在注册表与关闭任务面板组合，并断言内部navigationQuery返回值和零回调。 |
| documentContextAndFormLabelsPreserveTypes | 契约保留 | requirements/requirements-detail.test.mjs#SC-REQ-DETAIL-09<br>requirements/requirements-create.test.mjs#SC-REQ-CREATE-05 | 原例含隐藏ask类型、未就绪doc与tab失配等内部组合；可见需求和Bug入口已覆盖。 |

### app-controls-completion.mjs

保留位置：`scripts/tests/web-actions/contract-app-controls-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| searchSchedulingUsesDelayAndEnterCancelsIt | 契约保留 | requirements/requirements-list.test.mjs#SC-REQ-LIST-05<br>tasks/tasks.test.mjs#SC-TASK-06 | 原例注入250ms组件常量及回调数组，精确249/250边界与调用次数保留；页面输入、Enter和清除已覆盖。 |
| itemVisibilityRulesRetainStatusAndTypeMeaning | 契约保留 | requirements/requirements-list.test.mjs#SC-REQ-LIST-03 | 原例逐字段读取五种itemPresentation布尔值，页面只呈现组合结果，内部字段断言保留。 |
| stopCancellationMakesNoRequest | 契约保留 | 无页面入口 | 停止按钮只在调度器持有活动Codex子进程时渲染；当前环境未声明真实Codex执行，原例无运行也直接调用stop并注入取消回调。 |
| currentRunIsRequiredAndBoundToResume | 契约保留 | tasks/dispatch.test.mjs#SC-DISPATCH-07 | 原例无详情时直接调用resume，页面无详情不渲染恢复按钮；有运行失败保留目标已覆盖。 |
| probeSingleFlightAndProjectIsolation | 契约保留 | tasks/dispatch.test.mjs#SC-DISPATCH-08 | 原例手动替换state.project/codex并记录旧paintProbeBusy回调次数；真实页面验证错误可达，内部对象替换原断言保留。 |
| settingsFailureRetainsDraftAndRestoresBusy | 契约保留 | setting/settings.test.mjs#SC-SETTING-02 | 原例记录setBusy/status回调顺序并检查旧state对象；页面保存失败草稿与按钮恢复已覆盖。 |
| selectedVisibleItemsRespectBothSearchAndLane | 契约保留 | requirements/requirements-batch.test.mjs#SC-REQ-BATCH-02 | 原例使用A/B/C非法单号手工拼接搜索结果与档位，页面行为已覆盖，visibleItems返回值原断言保留。 |

### app-input-completion.mjs

保留位置：`scripts/tests/web-actions/contract-app-input-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| shotDraftBusyAndLimits | 契约保留 | requirements/requirements-create.test.mjs#SC-REQ-CREATE-08<br>requirements/requirements-create.test.mjs#SC-REQ-CREATE-09<br>requirements/requirements-create.test.mjs#SC-REQ-CREATE-10 | 原例直接输入伪dataUrl与手动setShotBusy，精确base64拆分和false返回值保留；真实文件上传行为已覆盖。 |
| workspaceLinkAvailabilityRules | 契约保留 | requirements/requirements-tasks.test.mjs#SC-REQ-TASK-02 | 原例手工指定宿主安装状态与空项目组合，当前Mock无宿主App；URL构造、noProject/ready内部返回值保留。 |
| gitSwitchEligibility | 契约保留 | setting/settings.test.mjs#SC-SETTING-09 | 原例手工切isRepo/branch/busy字段，真实Git切dev已覆盖，组件缺失组合保留。 |

### app-orchestration-completion.mjs

保留位置：`scripts/tests/web-actions/contract-app-orchestration-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| selectionRules | 契约保留 | requirements/requirements-batch.test.mjs#SC-REQ-BATCH-01<br>requirements/requirements-batch.test.mjs#SC-REQ-BATCH-02 | 原例直接传非法选择档位并断言Set身份/回调计数；页面只提供合法档位。 |
| previewBeforeInit | 契约保留 | project/project.test.mjs#SC-PROJECT-01<br>project/project.test.mjs#SC-PROJECT-02 | 原例直接调用预检编排并读取返回对象；页面两步预检与路径变化已覆盖。 |
| latePolicyDoesNotReplaceDrawer | 契约保留 | requirements/requirements-policy.test.mjs#SC-REQ-POLICY-04 | 原例替换抽屉代号和policy对象制造迟到，内部对象不开放；可见模型策略表单另有黑盒。 |

### app-presentation-completion.mjs

保留位置：`scripts/tests/web-actions/contract-app-presentation-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| confirmationProgressKeepsStageAndTimeoutRules | 契约保留 | tasks/confirms.test.mjs#SC-CONFIRM-07 | 原例人工传非法/未来startedAt与运行stage对象；环境不能执行真实npm测试子进程的阶段轮转，内部展示矩阵保留。 |
| confirmationReasonRetainsCompleteOutput | 契约保留 | tasks/confirms.test.mjs#SC-CONFIRM-01 | 原例人工传emoji错误全文与重复reason，精确字符数n和去重返回值无页面输入。 |
| resumeCardOnlyBelongsToOpenAnalysisItem | 契约保留 | tasks/confirms.test.mjs#SC-CONFIRM-05 | 原例直接写resume Map为copy-failed且错配当前项，页面不能设置剪贴板回调返回值或内存Map。 |
| imageClipboardFilteringRetainsTextPaste | 契约保留 | requirements/requirements-create.test.mjs#SC-REQ-CREATE-08<br>requirements/requirements-create.test.mjs#SC-REQ-CREATE-09 | 原例直接构造含null的ClipboardItem数组，浏览器真实剪贴板不会生成该非法类型组合。 |

### app-residual-completion.mjs

保留位置：`scripts/tests/web-actions/contract-app-residual-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| filterChangeOwnsRenderAndSnapshot | 契约保留 | requirements/requirements-detail.test.mjs#SC-REQ-DETAIL-07 | 原例直接传非法筛选键并记录同步render回调顺序，页面无非法选项。 |
| sortChangeNormalizesAndPolls | 契约保留 | requirements/requirements-list.test.mjs#SC-REQ-LIST-04 | 原例直接传invalid排序并记录poll回调值，页面select仅有合法键。 |
| taskSettingsRetainStrictBooleanDefault | 契约保留 | setting/settings.test.mjs#SC-SETTING-01<br>setting/settings.test.mjs#SC-SETTING-03 | 原例直接给模型传undefined/数字/字符串等非布尔配置；页面checkbox只产布尔，错误/加载行为已覆盖。 |
| panelDefaultsStayInActionAndPreserveDrafts | 契约保留 | 无页面入口 | 原例重复调用createAppActions并传空组件容器验证seq/Map默认值及身份；真实页面不会二次装配工厂。 |
| developmentStartUsesServerStatsAndWholeQueue | 契约保留 | requirements/requirements-tasks.test.mjs#SC-REQ-TASK-03<br>tasks/tasks.test.mjs#SC-TASK-04 | 原例人工制造stats与队列数量不一致、清空stats，并断言内部回退对象；页面真实建轮已覆盖。 |
| projectPreviewEligibilityAndLabels | 契约保留 | project/project.test.mjs#SC-PROJECT-01<br>project/project.test.mjs#SC-PROJECT-06<br>project/project.test.mjs#SC-PROJECT-07 | 原例直接切projectsState与preview对象枚举标签，页面可达预检标签保持正确期望并暴露BUG-20261026-001。 |
| confirmationAndLayoutButtonRules | 契约保留 | tasks/confirms.test.mjs#SC-CONFIRM-07<br>setting/settings.test.mjs#SC-SETTING-08 | 原例手动修改needsReverify和legacy/busy对象，布局迁移分支需旧布局种子且只读modern入口已覆盖；原内部按钮矩阵保留。 |
| searchDebounceDefaultIsOwnedByAction | 契约保留 | requirements/requirements-list.test.mjs#SC-REQ-LIST-05 | 原例用runSearch计数桩验证默认249/250ms边界，保留无组件配置的单元契约。 |
| runPaginationAndRetryTargetRules | 契约保留 | tasks/dispatch.test.mjs#SC-DISPATCH-06<br>tasks/dispatch.test.mjs#SC-DISPATCH-10 | 原例手写runsTotal大于已加载条数和非法空模型值，远端分页/目标返回字段原断言保留。 |
| beginNewFormKeepsOpenDraftAndClearsOnNewOpening | 契约保留 | requirements/requirements-create.test.mjs#SC-REQ-CREATE-01<br>requirements/requirements-create.test.mjs#SC-REQ-CREATE-08 | 原例含已隐藏ask类型并直接调用已打开表单的beginNewForm；页面新一轮开关已覆盖。 |
| closeProjectPanelClearsConfirmationBeforeFocus | 契约保留 | project/project.test.mjs#SC-PROJECT-03<br>project/project.test.mjs#SC-PROJECT-04 | 原例注入focus:false与隐藏回调，精确hide/remove/batch/focus顺序无用户入口。 |

### app-rules-completion.mjs

保留位置：`scripts/tests/web-actions/contract-app-rules-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| queueAndRecordSearchRetainTotals | 契约保留 | tasks/dispatch.test.mjs#SC-DISPATCH-05<br>tasks/dispatch.test.mjs#SC-DISPATCH-06 | 原例手写队列A/B/C与runsTotal=7、但仅两条记录，精确recent/hidden/n返回字段保留。 |
| terminalRefineNeverShowsWaiting | 契约保留 | tasks/tasks.test.mjs#SC-TASK-03 | 原例直接塞旧串行current对象与finished/aborted状态，现版本服务端不生成该旧协议组合。 |
| attributionExcludesCommittedPaths | 契约保留 | tasks/confirms.test.mjs#SC-CONFIRM-07 | 原例用own/external/committed的人工文件矩阵和Map断言归属；真实差异成功被Mock未实现git ls-files限制，保留原覆盖。 |

### application-composition.mjs

保留位置：`scripts/tests/web-actions/contract-application-composition.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| assemblyIsLazyAndStatefulDomainsAreStable | 契约保留 | 无页面入口 | 工厂装配契约：直接检查延迟初始化、domain对象身份与依赖注入回调，真实页面无法选择装配形态；页面业务行为另在对应模块覆盖。 |
| searchUsesRealDomainAndCurrentInput | 契约保留 | 无页面入口 | 工厂装配契约：直接检查延迟初始化、domain对象身份与依赖注入回调，真实页面无法选择装配形态；页面业务行为另在对应模块覆盖。 |
| creationUsesOneFactoryAndFreezesRequestProject | 契约保留 | 无页面入口 | 工厂装配契约：直接检查延迟初始化、domain对象身份与依赖注入回调，真实页面无法选择装配形态；页面业务行为另在对应模块覆盖。 |
| pollingUsesExplicitDependenciesWithoutViewGlobals | 契约保留 | 无页面入口 | 工厂装配契约：直接检查延迟初始化、domain对象身份与依赖注入回调，真实页面无法选择装配形态；页面业务行为另在对应模块覆盖。 |

### application-testing-wiring.mjs

保留位置：`scripts/tests/web-actions/contract-application-testing-wiring.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| testingDomainAdapterWiresEvidence | 契约保留 | 无页面入口 | testing适配器存在但app.js activateDrawerTab对cases/coverage只渲染「尚未创建」，没有接入结构化测试证据渲染入口。 |

### banner-stack.mjs

保留位置：`scripts/tests/web-actions/contract-banner-stack.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| B1 层栈状态机：openLayer 追加/截断，truncateTo 回跳，均纯函数不改动原栈 | 契约保留 | 无页面入口 | 文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| B2 面包屑派生：crumbOf 逐段产出，首段为根；DEFAULT_PATH 保持 agent-team-board/data | 契约保留 | 无页面入口 | 文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |

### batch-flow.mjs

保留位置：`scripts/tests/web-actions/contract-batch-flow.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| devBatchLifecycle | 契约保留 | tasks/tasks.test.mjs#SC-TASK-04<br>tasks/tasks.test.mjs#SC-TASK-07 | 原例还直接断言batchSig归零、接口包装返回对象与状态容器收敛；真实开发任务生命周期已覆盖。 |
| refineBatchLifecycle | 契约保留 | tasks/tasks.test.mjs#SC-TASK-02<br>tasks/tasks.test.mjs#SC-TASK-03 | 原例还直接断言refine.sig与refresh返回对象，页面生命周期/提示词已覆盖。 |
| docsConverge | 契约保留 | tasks/tasks.test.mjs#SC-TASK-01 | 原例不建文档任务，只检查summary/translate读接口空载荷与内部加载态；页面双空态已覆盖。 |

### batch-refine.mjs

保留位置：`scripts/tests/web-actions/contract-batch-refine.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| batchLifecycle | 契约保留 | tasks/tasks.test.mjs#SC-TASK-04<br>tasks/tasks.test.mjs#SC-TASK-07 | 原例直接调用开发数据层，检查对象引用、sig和返回值；真实建轮及暂停恢复/终止已覆盖。 |
| refineLifecycle | 契约保留 | tasks/tasks.test.mjs#SC-TASK-02<br>tasks/tasks.test.mjs#SC-TASK-03<br>tasks/tasks.test.mjs#SC-TASK-05 | 原例直接调用分析数据层及错误载荷包装；页面建轮、提示词与恢复行为已覆盖。 |

### board-filter.mjs

保留位置：`scripts/tests/web-actions/contract-board-filter.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| laneDeriveAndFilter | 契约保留 | requirements/requirements-list.test.mjs#SC-REQ-LIST-03 | 原例人工拼装缺少持久化status的条目并直接读lane数组；六档真实页面另有黑盒。 |
| laneCountsChips | 契约保留 | requirements/requirements-list.test.mjs#SC-REQ-LIST-03 | 原例检查deriveLaneCounts/过滤器枚举返回结构；页面档位计数已覆盖。 |
| setReqFilterValidation | 契约保留 | requirements/requirements-batch.test.mjs#SC-REQ-BATCH-07 | 原例传不存在的all档位，真实页面未提供该按钮；合法切档另有黑盒。 |
| reqSortKeys | 契约保留 | requirements/requirements-list.test.mjs#SC-REQ-LIST-04 | 原例直接传bogus键与调用loadReqSort，非法select值不可由页面选择；合法记忆行为已覆盖。 |

### board-snapshot.mjs

保留位置：`scripts/tests/web-actions/contract-board-snapshot.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| snapshotSchemaAndRoundTrip | 契约保留 | requirements/requirements-detail.test.mjs#SC-REQ-DETAIL-07<br>tasks/dispatch.test.mjs#SC-DISPATCH-01 | 原例构造包含隐藏files/oncall/marketing/release桥的完整schema与无项目参数；可见浏览恢复已覆盖，隐藏schema字段保留。 |
| snapshotVersionFallback | 契约保留 | project/project.test.mjs#SC-PROJECT-05 | 原例直接给readViewSnapshot传空项目和写非法版本；页面旧深链回落另有黑盒。 |

### board-sort.mjs

保留位置：`scripts/tests/web-actions/contract-board-sort.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| sortKeysResolveOnServer | 契约保留 | requirements/requirements-list.test.mjs#SC-REQ-LIST-04 | 原例直接调用五档排序数据层，并检查HTTP包装返回；页面排序记忆已覆盖。 |
| bogusKeyKeepsLandedOrderAndSwitchTriggersRerender | 契约保留 | requirements/requirements-list.test.mjs#SC-REQ-LIST-04 | 原例手工传bogus键与回调对象，页面select没有非法键；原非法回退契约保留。 |

### board.mjs

保留位置：`scripts/tests/web-actions/contract-board.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| boardStartsEmptyViaAction | 契约保留 | requirements/requirements-list.test.mjs#SC-REQ-LIST-01 | 原例还比较board对象身份、签名排除generatedAt、精确render/onNewItem次数和changed布尔；页面空列表/在线标记已覆盖，内部签名契约保留。 |

### build-boundary-completion.mjs

保留位置：`scripts/tests/web-actions/contract-build-boundary-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| buildDialogOwnershipAndUnsavedGuard | 契约保留 | build/build-docs.test.mjs#SC-BUILD-DOC-04<br>build/build-docs.test.mjs#SC-BUILD-DOC-05 | 原例直接构造pf/editWrap并断言忙态/null返回和适配回调顺序；页面未保存保护已覆盖。 |
| buildVersionAndReviewModels | 契约保留 | build/build-edit.test.mjs#SC-BUILD-EDIT-01<br>build/build-docs.test.mjs#SC-BUILD-DOC-01 | 原例手工构造review/editor模型与缺失字段，页面只读审查与版本表单已覆盖。 |
| documentButtonsUseActionRules | 契约保留 | build/build-docs.test.mjs#SC-BUILD-DOC-01<br>build/build-docs.test.mjs#SC-BUILD-DOC-04 | 原例直接枚举审查阶段并读button model布尔字段；页面可见入口已覆盖。 |
| publishAndBetaRulesUseDomainModels | 契约保留 | build/build-publish.test.mjs#SC-BUILD-PUBLISH-01<br>build/build-publish.test.mjs#SC-BUILD-PUBLISH-04 | 原例还枚举beta内部状态与发布模型字段；beta仅特定App Store配置可生成且无真实ASC环境，保留模型断言。 |
| buildSessionCopySingleFlight | 契约保留 | build/build-answer.test.mjs#SC-BUILD-ANSWER-01 | 原例注入copy回调延迟并检查内部singleFlight返回值，页面真实复制提示词已覆盖。 |
| mergeScopeKeepsClassificationAndDeduplication | 契约保留 | build/build-workflows.test.mjs#SC-BUILD-FLOW-07<br>build/build-workflows.test.mjs#SC-BUILD-FLOW-08 | 原例直接输入重复/未归属commit的人工scope对象；页面整组真实提交关联已覆盖。 |
| releaseEntryWaitsForActualRead | 契约保留 | build/build-workflows.test.mjs#SC-BUILD-FLOW-06 | 原例直接控制load Promise与读取次数，页面初次失败/重试已覆盖，内部精确返回时序保留。 |

### build-doc-rules-migration.mjs

保留位置：`scripts/tests/web-actions/contract-build-doc-rules-migration.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| req-20260922-003 L4-4 | 契约保留 | build/build-docs.test.mjs#SC-BUILD-DOC-02<br>build/build-docs.test.mjs#SC-BUILD-DOC-03 | 原例还验证20份上限等纯解析器矩阵与key返回值；页面常规校验已覆盖，内部返回字段与极限矩阵保留。 |
| bug-20260922-002 L4-1 | 契约保留 | build/build-docs.test.mjs#SC-BUILD-DOC-03 | 原例调用docFilesOf/customDocKeyOfFile读取对象custom/lang/null，页面语言展开移除已覆盖。 |
| req-20260924-004 L4-1 | 契约保留 | build/build-docs.test.mjs#SC-BUILD-DOC-09 | 原例直接给splitProofreadIssues传null及多种分隔串；页面无null文本输入，保留纯解析矩阵。 |
| req-20260924-004 L4-2 | 契约保留 | build/build-docs.test.mjs#SC-BUILD-DOC-09 | 原例对parseIssueLineNo枚举第N行、L9、无行号等纯函数返回数值/null；页面没有直接调用此函数的控件。 |
| req-20260924-006 L4-1 | 契约保留 | build/build-docs.test.mjs#SC-BUILD-DOC-09<br>build/build-docs.test.mjs#SC-BUILD-DOC-10 | 原例直接解析删除型/无意义替换等字符串矩阵并读取applicable/before/after；保留纯解析契约。 |
| req-20260924-006 L4-2 | 契约保留 | build/build-docs.test.mjs#SC-BUILD-DOC-09<br>build/build-docs.test.mjs#SC-BUILD-DOC-10 | 原例对待确认/链接/错别字/语法/行文规范直接读分类返回字符串，页面无法单独调用分类函数，保留原矩阵。 |
| req-20260924-006 L4-3 | 契约保留 | build/build-docs.test.mjs#SC-BUILD-DOC-09 | 原例对源码行/无行号/找不到原文/空before直接调用applyChkSuggestion，保留stale/content/error和原串不变的纯函数矩阵。 |
| req-20260924-006 L4-4 | 契约保留 | build/build-docs.test.mjs#SC-BUILD-DOC-09 | 原例直接构造done/running/failed/空run与decisions Map读待处理总数，内部计数和null容错保留；页面真实决断已覆盖。 |
| bug-20260925-002 L4-1 | 契约保留 | build/build-docs.test.mjs#SC-BUILD-DOC-09 | 原例直接合并服务端与本地决断Map，含换run丢旧键与空run清空；页面不开放这些内存Map输入，保留纯函数断言。 |
| bug-20260925-002 L4-2 | 契约保留 | build/build-docs.test.mjs#SC-BUILD-DOC-10 | 原例直接枚举行号越界/无行号/删除型等输入读alreadyApplied布尔，页面过期建议不覆盖人工修订已覆盖。 |

### build-edit-migration.mjs

保留位置：`scripts/tests/web-actions/contract-build-edit-migration.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| editorOpeningAndValidation | 页面替换 | build/build-edit.test.mjs#SC-BUILD-EDIT-01<br>build/build-edit.test.mjs#SC-BUILD-EDIT-02<br>build/build-edit.test.mjs#SC-BUILD-EDIT-07 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| invalidEditorInputDoesNotSave | 页面替换 | build/build-edit.test.mjs#SC-BUILD-EDIT-02 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| editorSavesBothFieldsAndRefreshes | 页面替换 | build/build-edit.test.mjs#SC-BUILD-EDIT-03 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| editorConflictPreservesDraftAndRetry | 页面替换 | build/build-edit.test.mjs#SC-BUILD-EDIT-04 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| editorInFlightBlocksSecondSave | 页面替换 | build/build-edit.test.mjs#SC-BUILD-EDIT-03<br>build/build-edit.test.mjs#SC-BUILD-EDIT-08 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| cancelAndSelectionDiscardEditorWithoutSave | 页面替换 | build/build-edit.test.mjs#SC-BUILD-EDIT-01<br>build/build-edit.test.mjs#SC-BUILD-EDIT-05 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| mergingVersionCannotOpenEditor | 页面替换 | build/build-edit.test.mjs#SC-BUILD-EDIT-06 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| backgroundRefreshKeepsUnsavedEditor | 契约保留 | build/build-edit.test.mjs#SC-BUILD-EDIT-03 | 原例还直接触发后台refresh与对象身份比较，保留覆盖。 |
| answerParsingProducesEditableDraft | 页面替换 | build/build-answer.test.mjs#SC-BUILD-ANSWER-01 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| answerAppliesEditedAndUneditedValues | 页面替换 | build/build-answer.test.mjs#SC-BUILD-ANSWER-04<br>build/build-answer.test.mjs#SC-BUILD-ANSWER-05 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| emptyAnswerNameDoesNotSave | 页面替换 | build/build-answer.test.mjs#SC-BUILD-ANSWER-03 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| reparseOverwritesDraftAndFailurePreservesRawAnswer | 页面替换 | build/build-answer.test.mjs#SC-BUILD-ANSWER-02 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| answerFailurePreservesEditsAndRetries | 页面替换 | build/build-answer.test.mjs#SC-BUILD-ANSWER-04<br>build/build-answer.test.mjs#SC-BUILD-ANSWER-06 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| answerApplyAndParseAreSingleFlight | 页面替换 | build/build-answer.test.mjs#SC-BUILD-ANSWER-04<br>build/build-answer.test.mjs#SC-BUILD-ANSWER-07 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| refreshDoesNotLoseEditedAnswer | 契约保留 | build/build-answer.test.mjs#SC-BUILD-ANSWER-02<br>build/build-answer.test.mjs#SC-BUILD-ANSWER-08 | 原例直接触发后台refresh并比较answer对象，页面无手动后台refresh控件；保留内部生命周期断言。 |

### build-lifecycle-completion.mjs

保留位置：`scripts/tests/web-actions/contract-build-lifecycle-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| restoredLegacyStepAndMissingVersionConverge | 契约保留 | build/build-workflows.test.mjs#SC-BUILD-FLOW-06 | 原例直接传已退役link步骤与不存在版本ID至reconcile，内部返回/适配调用顺序无页面入口。 |
| repeatedLifecycleReconcileDoesNotDuplicateReadOrPoll | 契约保留 | build/build-workflows.test.mjs#SC-BUILD-FLOW-06 | 原例重复调用生命周期协调器，断言轮询timer身份/精确读取次数；页面只能观察最终呈现。 |

### build-publish-migration.mjs

原集成入口已退役。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| mergedVersionChecksThenWaitsForExplicitConfirmation | 页面替换 | build/build-publish.test.mjs#SC-BUILD-PUBLISH-01 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| checkFailureNeverReadsPlanOrStartsAndRetryChecksAgain | 页面替换 | build/build-publish.test.mjs#SC-BUILD-PUBLISH-02 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| unmergedAndPublishedVersionsNeverCreatePublishRun | 页面替换 | build/build-publish.test.mjs#SC-BUILD-PUBLISH-04 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| busyCheckCannotCloseOrCreateDuplicateFlow | 页面替换 | build/build-publish.test.mjs#SC-BUILD-PUBLISH-03 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |

### build-workflows-migration.mjs

原集成入口已退役。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| candidateEligibilityAndAllSelection | 页面替换 | build/build-workflows.test.mjs#SC-BUILD-FLOW-01 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| addCandidatesExcludeEveryVersionOccupancy | 页面替换 | build/build-workflows.test.mjs#SC-BUILD-FLOW-08 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| creationAssociatesWholeCommitGroup | 页面替换 | build/build-workflows.test.mjs#SC-BUILD-FLOW-03<br>build/build-workflows.test.mjs#SC-BUILD-FLOW-07 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| emptySelectionDoesNotCreate | 页面替换 | build/build-workflows.test.mjs#SC-BUILD-FLOW-02 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| deleteVersionRefreshesSelectionAndEmptyState | 页面替换 | build/build-workflows.test.mjs#SC-BUILD-FLOW-04 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| failedDeletionKeepsVersionAndAllowsRetry | 页面替换 | build/build-workflows.test.mjs#SC-BUILD-FLOW-05 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| mergeFeedbackAndDuplicateGuard | 页面替换 | build/build-workflows.test.mjs#SC-BUILD-FLOW-10 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| publishedVersionRejectsWrites | 页面替换 | build/build-publish.test.mjs#SC-BUILD-PUBLISH-04 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| logPagingFailureKeepsLoadedDataAndRetriesTarget | 页面替换 | build/build-log.test.mjs#SC-BUILD-LOG-01 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| searchModesPreserveQueryAndPagination | 页面替换 | build/build-log.test.mjs#SC-BUILD-LOG-02 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| branchChangeResetsSearchButPreservesMode | 页面替换 | build/build-log.test.mjs#SC-BUILD-LOG-03 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |
| creationIsSingleFlight | 页面替换 | build/build-workflows.test.mjs#SC-BUILD-FLOW-09 | 页面输入、可见反馈、请求与持久化由真实黑盒承接；私有对象身份与绕过禁用入口的调用不再作为页面验收。 |

### commands-boundary-completion.mjs

保留位置：`scripts/tests/web-actions/contract-commands-boundary-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| commandSelectionAndInputOwnership | 契约保留 | commands/commands.test.mjs#SC-CMD-01<br>commands/commands.test.mjs#SC-CMD-02 | 原例直接操作参数模型并验证对象默认字段；页面目录选择、输入与预览已覆盖。 |
| commandListAndEligibilityModel | 契约保留 | commands/commands.test.mjs#SC-CMD-01<br>commands/commands.test.mjs#SC-CMD-04<br>commands/commands.test.mjs#SC-CMD-09 | 原例直接构造缺目录/CLI独占模型，页面目录错误/终端禁用已覆盖。 |
| initialStateDefaultsBelongToAction | 契约保留 | commands/commands.test.mjs#SC-CMD-03 | 原例直接调用命令工厂且断言初始内部对象，真实页面最近记录与输出已覆盖。 |

### commands-migration.mjs

保留位置：`scripts/tests/web-actions/contract-commands-migration.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| reloadRestoresRecentAndItsArguments | 契约保留 | commands/commands.test.mjs#SC-CMD-03 | 原例替换factory后比较state.recent与state.draft对象，页面重载恢复参数已覆盖。 |
| recentStorageIsProjectScoped | 契约保留 | commands/commands.test.mjs#SC-CMD-03<br>commands/commands.test.mjs#SC-CMD-10 | 真实项目选择器切换与最近记录隔离已覆盖；原例另直接重建factory并检查存储键及内存recent对象，保留内部契约。 |
| unavailableStorageKeepsSessionButNotReload | 契约保留 | 无页面入口 | 原例注入localStorage.setItem/getItem抛错桩；正常真实浏览器存储不能从页面变成故障能力，继续保留会话降级测试。 |
| corruptStorageIsIgnored | 契约保留 | commands/commands.test.mjs#SC-CMD-08 | 原例还断言损坏存储恢复的内部recent数组为空，页面可见损坏容错已覆盖。 |
| sameCommandDeduplicatesAndFailuresDoNotEnterRecent | 契约保留 | commands/commands.test.mjs#SC-CMD-07 | 原例直接断言recent对象及顺序，页面同命令去重/失败不入最近已覆盖。 |
| requiredArgumentsDoNotRunAndPreviewMatchesPayload | 契约保留 | commands/commands.test.mjs#SC-CMD-02 | 原例直接submit带空参数对象，页面参数必填/预览载荷已覆盖。 |
| dangerousCommandRequiresExplicitConfirmation | 契约保留 | commands/commands.test.mjs#SC-CMD-06 | 原例注入确认回调的布尔结果并计数；页面取消/明确确认已覆盖。 |
| lostExecutionRecordIsUnknownRatherThanSuccess | 契约保留 | commands/commands.test.mjs#SC-CMD-05 | 原例手改jobId进入未登记执行，页面执行记录丢失使用真实失败边界已覆盖。 |

### confirm-lifecycle-migration.mjs

保留位置：`scripts/tests/web-actions/contract-confirm-lifecycle-migration.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| stopPredicateEndsObservationAfterExactlyOneRead | 契约保留 | 无页面入口 | 原例注入watchConfirmTask stop谓词并断言只读一次，页面不提供可替换谓词。 |
| defaultObserverReturnsTerminalTask | 契约保留 | 无页面入口 | 原例省略observer回调直接调用watchConfirmTask并读取返回task，页面通过默认观察器呈现，精确Promise返回值保留。 |
| closingDuringRealTaskReadDoesNotPublishLateSuccess | 契约保留 | tasks/confirms.test.mjs#SC-CONFIRM-10 | 原例手动递增confirmSide.seq并记录全局refresh次数；真实关闭重开旧草稿隔离已覆盖，任务观察器内部回调仍保留。 |
| actualSixtySecondTimeoutReleasesBusyAndMakesRetryPossible | 契约保留 | tasks/confirms.test.mjs#SC-CONFIRM-11 | 原例推进VM伪时钟59999/1毫秒并断言Signal身份，浏览器真实60秒超时另有黑盒，内部精确时钟契约保留。 |
| oldDraftCompletionDoesNotReleaseNewPanelBusy | 契约保留 | tasks/confirms.test.mjs#SC-CONFIRM-10 | 原例直接替换面板seq/busy，真实关闭重开双请求闸门已覆盖；原内部消息回调计数保留。 |
| fileAttributionRequiresEveryUndeterminedPathAndSendsOnlyIncludedOnes | 契约保留 | tasks/confirms.test.mjs#SC-CONFIRM-07 | 原例注入人工path归属Map及needsReverify；真实差异路径受Mock git ls-files未声明限制，原归属守卫保留。 |
| analysisSavesAnswersThenConfirmsAndCopiesResumeOnce | 契约保留 | tasks/confirms.test.mjs#SC-CONFIRM-05 | 原例直接检查refine-store phase与copy回调次数，页面保存→确认→提示词复用已覆盖。 |

### confirms-completion.mjs

原保留位置：`scripts/tests/web-actions/contract-confirms-completion.mjs`；现移至 [BUG-20261102-008 待处理文件](../../../../scripts/tests/to-do/contract-confirms-completion-bug-20261102-008.mjs)。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| latePromptCannotCopyOrMutateNewProject | 契约保留 | tasks/confirms.test.mjs#SC-CONFIRM-05<br>tasks/confirms.test.mjs#SC-CONFIRM-10 | 原例在fetch期间手动改project与resume Map，精确复制回调隔离不由页面开放。 |
| keepRetainsQueueAndSendsOnlyNote | 契约保留 | tasks/confirms.test.mjs#SC-CONFIRM-03 | 原例直接断言队列内部对象身份与note，页面暂存备注不保存答案已覆盖。 |
| resumePromptCopiesSameFetchedTextAndRecopyDoesNotRequest | 契约保留 | tasks/confirms.test.mjs#SC-CONFIRM-05 | 原例注入copy回调并比较原文/次数，页面真实剪贴板与无额外重读已覆盖。 |
| resumeFetchSingleFlightAndEmptyPromptNeverCopies | 契约保留 | tasks/confirms.test.mjs#SC-CONFIRM-05 | 原例注入空prompt成功数据或直接写resume Map构造busy，真实后端不产该合法任务的空prompt，保留内部退化断言。 |

### confirms-flow.mjs

保留位置：`scripts/tests/web-actions/contract-confirms-flow.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| listConvergeAndGuard | 契约保留 | tasks/confirms.test.mjs#SC-CONFIRM-01<br>tasks/confirms.test.mjs#SC-CONFIRM-09 | 原例还直接测试无project/关闭任务面板时调用list与busy字段；页面清单/详情错误已覆盖。 |
| detailAnswerKeep | 契约保留 | tasks/confirms.test.mjs#SC-CONFIRM-02<br>tasks/confirms.test.mjs#SC-CONFIRM-03 | 原例直接断言data对象/回调，页面作答保存与暂存已覆盖。 |
| classifyReason | 契约保留 | tasks/confirms.test.mjs#SC-CONFIRM-01 | 原例对reason/error完整输出纯函数做人工字符串分类，精确返回结构保留。 |

### confirms-verify.mjs

保留位置：`scripts/tests/web-actions/contract-confirms-verify.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| verifyTaskRefreshesFingerprint | 契约保留 | 无页面入口 | 开发确认核验会启动真实npm test/提交异步子任务，当前Mock进程边界不能执行该项目测试脚本及git ls-files -- <path>；保留原核验、指纹、成功提交与失败回归。 |
| continueWithoutFingerprintRejected | 契约保留 | 无页面入口 | 开发确认核验会启动真实npm test/提交异步子任务，当前Mock进程边界不能执行该项目测试脚本及git ls-files -- <path>；保留原核验、指纹、成功提交与失败回归。 |
| continueCommitsAndResolves | 契约保留 | 无页面入口 | 开发确认核验会启动真实npm test/提交异步子任务，当前Mock进程边界不能执行该项目测试脚本及git ls-files -- <path>；保留原核验、指纹、成功提交与失败回归。 |
| continueFailsWhenNpmTestFails | 契约保留 | 无页面入口 | 开发确认核验会启动真实npm test/提交异步子任务，当前Mock进程边界不能执行该项目测试脚本及git ls-files -- <path>；保留原核验、指纹、成功提交与失败回归。 |

### create-attachment.mjs

保留位置：`scripts/tests/web-actions/contract-create-attachment.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| createWithAttachment | 契约保留 | requirements/requirements-create.test.mjs#SC-REQ-CREATE-10 | 原例直接读取loadItemAttachment返回的二进制包装对象；页面上传、归档与预览已覆盖，精确返回契约保留。 |

### create-bug.mjs

保留位置：`scripts/tests/web-actions/contract-create-bug.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| createBugIndependent | 契约保留 | requirements/requirements-lifecycle.test.mjs#SC-REQ-LIFE-04<br>requirements/requirements-create.test.mjs#SC-REQ-CREATE-05 | 原例额外向create传已退役req/parent参数验证忽略；页面不再提供关联需求参数。 |

### create-validation.mjs

保留位置：`scripts/tests/web-actions/contract-create-validation.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| createValidationMatrix | 契约保留 | requirements/requirements-create.test.mjs#SC-REQ-CREATE-02<br>requirements/requirements-create.test.mjs#SC-REQ-CREATE-09 | 原例额外直接传非法type、非字符串title和非法base64等无法由真实表单/FileReader生成的参数矩阵。 |

### delete-requirement.mjs

保留位置：`scripts/tests/web-actions/contract-delete-requirement.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| deleteSubmittedRequirement | 契约保留 | requirements/requirements-edit.test.mjs#SC-REQ-EDIT-08<br>requirements/requirements-lifecycle.test.mjs#SC-REQ-LIFE-04 | 原例直接断言delete返回包装对象和动作层loadBoard结果；页面删除持久化与编号不回退已覆盖。 |
| deleteGuardRejectsNonSubmittedAndUnknown | 契约保留 | requirements/requirements-edit.test.mjs#SC-REQ-EDIT-10 | 原例直接删除已接受和不存在单号，页面无相应删除按钮，原API/action守卫保留。 |

### diff-view-rules.mjs

保留位置：`scripts/tests/web-actions/contract-diff-view-rules.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| T1 解析 unified diff：行分类与旧/新行号与 git 原文一致（含注记行不计行号） | 契约保留 | 无页面入口 | 差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| T1b 计数缺省 hunk 头（@@ -1 +1 @@）按 1 行消费推进 | 契约保留 | 无页面入口 | 差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| T2 长段上下文默认折叠（≥8 收中段、头尾各留 3）；短段不折叠；展开后就地展开且不影响其他段 | 契约保留 | 无页面入口 | 差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| T3 未跟踪新文件：整文件按新增行呈现，头部标注「（新文件，未纳入版本控制）」 | 契约保留 | 无页面入口 | 差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| T4 统一视图：四类行样式类可区分、行首标记保留、行号列呈现、内容置于 CODE 且转义 | 契约保留 | 无页面入口 | 差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| T5 并排视图：成对删除/新增行左右对齐同一行，未配对行单侧呈现，两栏行号正确 | 契约保留 | 无页面入口 | 差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| T6a 成对行字符级高亮：公共前后缀外的中段标注；纯增删/一致行不高亮 | 契约保留 | 无页面入口 | 差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| T6b 渲染含 dv-ch 片段；上下文行无 dv-ch | 契约保留 | 无页面入口 | 差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| T7a 挂载：空差异显示「（与 HEAD 一致：无差异——可能已补交入库）」；正常差异渲染标题与切换 | 契约保留 | 无页面入口 | 差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| T7b 视图切换：保持展开状态与滚动位置不丢失 | 契约保留 | 无页面入口 | 差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| T7c 切换文件：折叠状态按文件重置，视图偏好保留 | 契约保留 | 无页面入口 | 差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| T8 i18n：新增文案中英文同步、无键值冲突；diff-view.js 中文片段全覆盖；现有键沿用 | 静态集中 | static-constraints-req-20261031-004.test.mjs#WA-STATIC diff-view-rules.mjs T8 i18n：新增文案中英文同步、无键值冲突；diff-view.js 中文片段全覆盖；现有键沿用 | 差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| T9 接线：index.html 先于 app.js 加载 diff-view.js；app.js 成功路径挂载 ATBDiffView（缺库回退）；服务端无行为变更 | 静态集中 | static-constraints-req-20261031-004.test.mjs#WA-STATIC diff-view-rules.mjs T9 接线：index.html 先于 app.js 加载 diff-view.js；app.js 成功路径挂载 ATBDiffView（缺库回退）；服务端无行为变更 | 差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| T10 深浅色两套 dv-* 配色；长行横向滚动不换行 | 静态集中 | static-constraints-req-20261031-004.test.mjs#WA-STATIC diff-view-rules.mjs T10 深浅色两套 dv-* 配色；长行横向滚动不换行 | 差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |

### discussion-workflows-migration.mjs

保留位置：`scripts/tests/web-actions/contract-discussion-workflows-migration.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| draftOverridesPreserveFieldsAndSkipUnselectedOrInvalid | 契约保留 | 无页面入口 | 讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| emptySelectionAndInvalidDraftNeverWrite | 契约保留 | 无页面入口 | 讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| partialCreateRetriesOnlyFailedDraftAndSingleFlight | 契约保留 | 无页面入口 | 讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| organizeOnlyOpensPromptAndDoesNotTerminateDiscussion | 契约保留 | 无页面入口 | 讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| archiveResumeFollowsFilterAndKeepsPublishedOutcomes | 契约保留 | 无页面入口 | 讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| rereadRefreshesDetailAndRequestFailureIsRetryable | 契约保留 | 无页面入口 | 讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| editingRefreshesOnlyListAndDefersDetail | 契约保留 | 无页面入口 | 讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| lateDetailCannotReplaceAnotherSelection | 契约保留 | 无页面入口 | 讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| searchReportsTotalAndCurrentFilterWithoutNetwork | 契约保留 | 无页面入口 | 讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |

### dispatch-flow.mjs

保留位置：`scripts/tests/web-actions/contract-dispatch-flow.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| dispatchDataConvergence | 契约保留 | tasks/dispatch.test.mjs#SC-DISPATCH-01<br>tasks/dispatch.test.mjs#SC-DISPATCH-02 | 原例直接检查changed/sig与render回调次数，页面配置读写已覆盖。 |
| dispatchPendingConvergence | 契约保留 | tasks/dispatch.test.mjs#SC-DISPATCH-05 | 原例直接检查pending.byItem/sig及重复读取changed，页面待处理徽标和原因已覆盖。 |
| appendRunLogConvergence | 契约保留 | tasks/dispatch.test.mjs#SC-DISPATCH-06 | 原例在详情关闭/错runId/EOF直接调用append验证skipped返回值，页面日志通道切换已覆盖。 |
| commitStatusConvergence | 契约保留 | requirements/requirements-list.test.mjs#SC-REQ-LIST-03 | 原例人工开关drawer对象检查commitStatus Map与render次数，内部签名去重断言保留。 |
| workspaceAppsConvergence | 契约保留 | requirements/requirements-tasks.test.mjs#SC-REQ-TASK-02 | 原例直接设置probing/loaded与force选项并注入错误项目，页面没有改写宿主探测缓存的入口。 |
| domainVocabsAndRules | 契约保留 | requirements/requirements-list.test.mjs#SC-REQ-LIST-03<br>tasks/dispatch.test.mjs#SC-DISPATCH-05 | 原例直接检查词表常量键、非法输入与基线Set只增不删，页面文案/徽标已覆盖。 |

### doc-link-completion.mjs

保留位置：`scripts/tests/web-actions/contract-doc-link-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| demoClassificationAndFailureFallback | 契约保留 | requirements/requirements-detail.test.mjs#SC-REQ-DETAIL-10 | 原例直接传URL类型和openDemo回调失败值，页面真实相对演示链接已覆盖，纯分类/回退内部断言保留。 |
| relativeLinkRulesRetainOriginalBoundary | 契约保留 | requirements/requirements-detail.test.mjs#SC-REQ-DETAIL-10 | 原例直接传空链接、协议、锚点等解析函数矩阵，精确返回值无独立页面输入控件。 |

### drafts-completion.mjs

保留位置：`scripts/tests/web-actions/contract-drafts-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| marketingInputsOnlyChangeDraftAndDirty | 契约保留 | 无页面入口 | 营销marketing隐藏，草稿dirty/表单内容不可由当前页面操作。 |
| aiTypeChangeInvalidatesPreviousTaskAndLoadsCorrectInputs | 契约保留 | 无页面入口 | 营销marketing隐藏，AI类型切换与前任务失效不可由当前页面操作。 |
| discussionDraftIsScopedAndBusySelectionIsProtected | 契约保留 | 无页面入口 | 讨论oncall隐藏，讨论草稿项目隔离与busy选择保护不可由当前页面操作。 |

### edit-content.mjs

保留位置：`scripts/tests/web-actions/contract-edit-content.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| editSubmittedContent | 契约保留 | requirements/requirements-edit.test.mjs#SC-REQ-EDIT-03<br>requirements/requirements-edit.test.mjs#SC-REQ-EDIT-10 | 原例额外直接提交空对象/非法类型与非submitted条目，真实表单不会生成这些载荷。 |

### files-cache-legacy.mjs

保留位置：`scripts/tests/web-actions/contract-files-cache-legacy.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| legacyCacheRefresh | 契约保留 | 无页面入口 | 文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |

### files-completion.mjs

保留位置：`scripts/tests/web-actions/contract-files-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| layerStackTruncatesAndReusesCache | 契约保留 | 无页面入口 | 文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| refreshSingleFlightKeepsFailedLayerCache | 契约保留 | 无页面入口 | 文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| lateFileCannotReplaceLatestSelection | 契约保留 | 无页面入口 | 文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| imageUsesRawUrlWithoutTextRead | 契约保留 | 无页面入口 | 文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |

### form-search-migration.mjs

保留位置：`scripts/tests/web-actions/contract-form-search-migration.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| targetAndTitleRejectBeforeWrite | 契约保留 | requirements/requirements-create.test.mjs#SC-REQ-CREATE-02<br>project/project.test.mjs#SC-PROJECT-08 | 原例人工改projectsState error与无目标对象，页面标题校验/项目导入错误已覆盖，内部目标守卫保留。 |
| newItemPayloadAndAcceptedMarker | 契约保留 | requirements/requirements-create.test.mjs#SC-REQ-CREATE-03<br>requirements/requirements-create.test.mjs#SC-REQ-CREATE-04 | 原例额外直接检查lastSubmitAccepted标记及freeze project参数，页面创建与接受已覆盖。 |
| discussionCreationUsesBackgroundAndRevealsPrompt | 契约保留 | 无页面入口 | 讨论oncall被HIDDEN_VIEWS隐藏，新建表单不再提供ask类型；原讨论创建与背景/提示词测试保留。 |
| attachmentProbeNetworkFailureDoesNotDiscardInput | 契约保留 | requirements/requirements-create.test.mjs#SC-REQ-CREATE-11 | 原例直接注入probe回调并检查输入对象身份，页面附件能力错误草稿已覆盖。 |
| newFormIsSingleFlightAndProjectBound | 契约保留 | requirements/requirements-create.test.mjs#SC-REQ-CREATE-07 | 原例中途直接改project字符串并重复调用submit传第二份对象；页面在途禁用已覆盖，内部跨项目归属保留。 |
| creationFailureKeepsFormAndCanRetry | 契约保留 | requirements/requirements-create.test.mjs#SC-REQ-CREATE-06 | 原例直接读取busy/error字段，页面失败保留草稿并重试已覆盖。 |
| searchLoadingErrorsAndRetryPreserveOldResults | 契约保留 | requirements/requirements-list.test.mjs#SC-REQ-LIST-07 | 原例还精确比较搜索res对象身份与loading标志，页面错误保留/重试另有黑盒。 |
| newerSearchWinsAgainstLateResponse | 契约保留 | requirements/requirements-races.test.mjs#SC-REQ-SEARCH-01 | 原例以内部请求代号和state.search.resQ断言迟到，页面双闸门竞态另有黑盒。 |
| clearSearchInvalidatesPendingResult | 契约保留 | requirements/requirements-races.test.mjs#SC-REQ-SEARCH-02 | 原例以内部请求代号和state.search.res字段断言清空失效，页面清空竞态另有黑盒。 |
| taskSearchDoesNotIssueSearchApi | 契约保留 | tasks/tasks.test.mjs#SC-TASK-06 | 原例手工设置view=runs并调用runSearch，精确render/HTTP计数；页面任务搜索另有黑盒。 |
| outdatedAttachmentRouteRejectsreq | 契约保留 | 无页面入口 | 循环注册漏项补登记：已退役附件探测协议拒绝矩阵，无可见页面输入通道，保留原契约。 |
| outdatedAttachmentRouteRejectsask | 契约保留 | 无页面入口 | 循环注册漏项补登记：已退役附件探测协议拒绝矩阵，无可见页面输入通道，保留原契约。 |

### git-workflow.mjs

保留位置：`scripts/tests/web-actions/contract-git-workflow.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| initDevWorkflowLifecycle | 契约保留 | setting/settings.test.mjs#SC-SETTING-09 | 原例直接调用initWorkflow/switchDev并读取内部data对象，页面Git初始化/切dev另有黑盒。 |
| itemStatusFromGitLog | 契约保留 | setting/settings.test.mjs#SC-SETTING-09 | 原例直接调用Git索引状态函数检查人工commit标记与返回对象，页面分支状态已覆盖，提交索引数据层断言保留。 |

### holds-completion.mjs

原保留位置：`scripts/tests/web-actions/contract-holds-completion.mjs`；现移至 [BUG-20261102-004 待处理文件](../../../../scripts/tests/to-do/contract-holds-completion-bug-20261102-004.mjs)。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| answersSavedAsDraftWithoutResuming | 契约保留 | requirements/requirements-holds.test.mjs#SC-REQ-HOLD-02 | 原例直接断言holdSide对象字段与无resume请求，页面保存草稿/重开已覆盖。 |
| emptyAnswersRejectAndFailurePreservesInput | 契约保留 | requirements/requirements-holds.test.mjs#SC-REQ-HOLD-04<br>requirements/requirements-holds.test.mjs#SC-REQ-HOLD-06 | 原例直接传空回答对象并读seq/busy等内部字段，页面空白拒绝和失败草稿已覆盖。 |
| lateSaveCannotReleaseNewPanelBusy | 契约保留 | requirements/requirements-holds.test.mjs#SC-REQ-HOLD-06 | 原例手动递增holdSide.seq与busy制造迟到，精确busy对象隔离保留。 |

### holds-confirms.mjs

保留位置：`scripts/tests/web-actions/contract-holds-confirms.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| holdAnswerResumeLifecycle | 契约保留 | requirements/requirements-holds.test.mjs#SC-REQ-HOLD-01<br>requirements/requirements-holds.test.mjs#SC-REQ-HOLD-02<br>requirements/requirements-holds.test.mjs#SC-REQ-HOLD-03 | 原例直接读取hold-stores返回对象与内部缓存，页面时间线/答复/复工已覆盖。 |
| holdCancelKeepsItemStatus | 契约保留 | requirements/requirements-holds.test.mjs#SC-REQ-HOLD-07 | 原例直接调用取消hold action与断言返回载荷，页面未答决策取消/强制留痕已覆盖。 |
| confirmsEmptyGuards | 契约保留 | requirements/requirements-holds.test.mjs#SC-REQ-HOLD-08 | 原例无project和空confirms调用守卫，页面无项目时不提供对应操作，原返回值断言保留。 |

### holds-flow.mjs

保留位置：`scripts/tests/web-actions/contract-holds-flow.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| refreshHoldListConvergence | 契约保留 | requirements/requirements-holds.test.mjs#SC-REQ-HOLD-01<br>requirements/requirements-holds.test.mjs#SC-REQ-HOLD-08 | 原例直接检查Map缓存和加载态，页面聚合读取/失败重试已覆盖。 |
| timelineAndDetailLoad | 契约保留 | requirements/requirements-holds.test.mjs#SC-REQ-HOLD-01 | 原例直接读取events Map及详情返回对象，页面时间线/详情已覆盖。 |
| saveAnswersAndResume | 契约保留 | requirements/requirements-holds.test.mjs#SC-REQ-HOLD-02<br>requirements/requirements-holds.test.mjs#SC-REQ-HOLD-03 | 原例直接传答案对象并检查缓存失效，页面保存/复工落盘已覆盖。 |
| holdUnansweredCount | 契约保留 | requirements/requirements-holds.test.mjs#SC-REQ-HOLD-01 | 原例直接人工造空回答Map检查unansweredCount字段，页面未答数量已覆盖。 |

### init-project.mjs

保留位置：`scripts/tests/web-actions/contract-init-project.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| initUninitializedProject | 契约保留 | project/project.test.mjs#SC-PROJECT-01<br>project/project.test.mjs#SC-PROJECT-06 | 原例直接调用init绕过解析→确认按钮，页面预检与确认文案回归保持正确期望（BUG-20261026-001）。 |
| initPathGuards | 契约保留 | project/project.test.mjs#SC-PROJECT-01<br>project/project.test.mjs#SC-PROJECT-08 | 原例额外向动作层传非字符串/空项目参数，页面只有字符串输入。 |

### input-rule-completion.mjs

保留位置：`scripts/tests/web-actions/contract-input-rule-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| analysisAnswerMergeAndEmptyFiltering | 契约保留 | tasks/confirms.test.mjs#SC-CONFIRM-02<br>tasks/confirms.test.mjs#SC-CONFIRM-04 | 原例直接给normalize传null/数组/多值Map与空字符串，真实表单只提供受控输入；选项文本合并已覆盖。 |
| holdAnswerTrimDoesNotSaveBlankRows | 契约保留 | requirements/requirements-holds.test.mjs#SC-REQ-HOLD-02<br>requirements/requirements-holds.test.mjs#SC-REQ-HOLD-04 | 原例直接传不存在问题键和非字符串答案矩阵，页面仅渲染已登记问题。 |
| newItemInputNormalizationLivesInAction | 契约保留 | requirements/requirements-create.test.mjs#SC-REQ-CREATE-02<br>requirements/requirements-create.test.mjs#SC-REQ-CREATE-03 | 原例直接传非法type/title对象，页面正常化和空白校验已覆盖。 |
| appCreationOwnsTargetEligibility | 契约保留 | project/project.test.mjs#SC-PROJECT-01<br>project/project.test.mjs#SC-PROJECT-07 | 原例人工改project注册表状态并直接调用eligibility，页面目标可用性已覆盖。 |
| searchQueryNormalizationIsShared | 契约保留 | requirements/requirements-list.test.mjs#SC-REQ-LIST-05<br>tasks/tasks.test.mjs#SC-TASK-06 | 原例直接传null/undefined/数字等非文本查询参数，页面input只产字符串。 |
| refinementBadgeStatesAndLegacyFallback | 契约保留 | requirements/requirements-tasks.test.mjs#SC-REQ-TASK-01<br>requirements/requirements-tasks.test.mjs#SC-REQ-TASK-05 | 原例直接构造旧refine字段与无状态对象，页面徽标和快捷入口已覆盖，旧字段解析保留。 |

### invalid-transition.mjs

保留位置：`scripts/tests/web-actions/contract-invalid-transition.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| invalidTransitionsRejected | 契约保留 | requirements/requirements-transitions.test.mjs#SC-REQ-FLOW-11<br>requirements/requirements-edit.test.mjs#SC-REQ-EDIT-10 | 原例直接调用非法状态跳转/未知ID，页面不显示这些操作入口，保留服务端与action守卫。 |

### items-business.mjs

保留位置：`scripts/tests/web-actions/contract-items-business.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| submitNewItemFlows | 契约保留 | requirements/requirements-create.test.mjs#SC-REQ-CREATE-03<br>requirements/requirements-create.test.mjs#SC-REQ-CREATE-04 | 原例还直接调用旧action包装且读取submit标记、参数对象；真实创建/接受已覆盖。 |
| transitionAndUndoMap | 契约保留 | requirements/requirements-transitions.test.mjs#SC-REQ-FLOW-01<br>requirements/requirements-transitions.test.mjs#SC-REQ-FLOW-03<br>requirements/requirements-transitions.test.mjs#SC-REQ-FLOW-04<br>requirements/requirements-transitions.test.mjs#SC-REQ-FLOW-05 | 原例直接枚举undo映射与undefined返回，页面接受/规划/驳回/移出及撤销已覆盖。 |
| batchTransitions | 契约保留 | requirements/requirements-batch.test.mjs#SC-REQ-BATCH-02<br>requirements/requirements-batch.test.mjs#SC-REQ-BATCH-03<br>requirements/requirements-batch.test.mjs#SC-REQ-BATCH-06 | 原例直接检查汇总返回对象结构，页面批量成功/部分失败已覆盖。 |
| drawerLoadAndDelete | 契约保留 | requirements/requirements-detail.test.mjs#SC-REQ-DETAIL-01<br>requirements/requirements-edit.test.mjs#SC-REQ-EDIT-08 | 原例直接检查drawer缓存对象和delete返回值，页面详情与删除已覆盖。 |
| batchEdgePaths | 契约保留 | requirements/requirements-batch.test.mjs#SC-REQ-BATCH-07<br>requirements/requirements-batch.test.mjs#SC-REQ-BATCH-08 | 原例人工Set含未知ID并注入busy，页面不生成未知勾选ID，原边界返回值保留。 |

### items-doc-link.mjs

保留位置：`scripts/tests/web-actions/contract-items-doc-link.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| demoLinkForms | 契约保留 | requirements/requirements-detail.test.mjs#SC-REQ-DETAIL-10 | 原例直接给demoLink传null和协议矩阵，页面真实相对链接已覆盖，纯解析返回值保留。 |
| docImageForms | 契约保留 | requirements/requirements-create.test.mjs#SC-REQ-CREATE-10 | 原例直接给图片链接构造函数传不合法路径矩阵，页面上传/预览归档已覆盖。 |

### items-doc-rules.mjs

保留位置：`scripts/tests/web-actions/contract-items-doc-rules.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| parseAndMatch | 契约保留 | 无页面入口 | 文档解析/选区纯函数契约：直接传人工Markdown行、空容器与DOM选区对象并读取解析结果；页面复制引用另由SC-REQ-DETAIL-09覆盖，内部解析矩阵保留。 |
| selectionLines | 契约保留 | 无页面入口 | 文档解析/选区纯函数契约：直接传人工Markdown行、空容器与DOM选区对象并读取解析结果；页面复制引用另由SC-REQ-DETAIL-09覆盖，内部解析矩阵保留。 |
| docRefBuilding | 契约保留 | 无页面入口 | 文档解析/选区纯函数契约：直接传人工Markdown行、空容器与DOM选区对象并读取解析结果；页面复制引用另由SC-REQ-DETAIL-09覆盖，内部解析矩阵保留。 |

### items-read-completion.mjs

保留位置：`scripts/tests/web-actions/contract-items-read-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| missingDescriptionCannotBecomeEditableEmptyDraft | 契约保留 | requirements/requirements-edit.test.mjs#SC-REQ-EDIT-05 | 原例还断言fillEditForm回调未调用，页面缺描述节拒绝空表单已覆盖。 |
| lateEditReadCannotFillReopenedPanel | 契约保留 | requirements/requirements-races.test.mjs#SC-REQ-SEARCH-03 | 原例直接改editSide.seq/origDesc且记录填表回调，页面旧编辑响应隔离另有黑盒。 |
| staleDrawerCannotReplaceAnotherItem | 契约保留 | requirements/requirements-races.test.mjs#SC-REQ-SEARCH-04 | 原例直接用不存在详情的另一item对象替换drawer；页面双详情响应隔离另有黑盒。 |
| deletedActiveDocumentFallsBackToInfo | 契约保留 | requirements/requirements-detail.test.mjs#SC-REQ-DETAIL-03 | 原例在详情读取中手动替换活动doc字段且删除磁盘README，页面无删除文档操作，保留刷新回落info守卫。 |

### marketing-profile-migration.mjs

保留位置：`scripts/tests/web-actions/contract-marketing-profile-migration.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| initializeOnlyAfterExplicitIntent | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| savePositioningClearsDirtyAndRecordsTime | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| conflictAndReloadKeepLocalDraft | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| negativeBudgetPreservesDraftWithoutRequest | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| serverFieldErrorIsPreserved | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| savingIsSingleFlightAndReleasesBusy | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| versionSelectionDoesNotSetCurrentImplicitly | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| savePricingCreatesCandidateWithoutChangingCurrent | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| switchCancelKeepsDraft | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| saveAndSwitchWaitsForAllSaves | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| failedSaveDoesNotSwitchOrDiscard | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| discardAndSwitchDoesNotSave | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| snapshotContainsBrowsingOnlyAndRestoresVersion | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |

### marketing-rules.mjs

保留位置：`scripts/tests/web-actions/contract-marketing-rules.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| validationRules | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| payloadAndUtils | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| dataQueries | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |

### marketing-workflows-migration.mjs

保留位置：`scripts/tests/web-actions/contract-marketing-workflows-migration.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| activityTransitionValidatesAndDoesNotSendContent | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| activityConflictReloadsBaselineWithoutOverwritingDraft | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| observationValidationAndRevisionRetryKeepInputs | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| effectQueryPreservesEveryFilterAndProject | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| aiRegistrationCopiesPromptAndNeverExecutesIt | 契约保留 | 无页面入口 | 营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |

### md-rich-rules.mjs

保留位置：`scripts/tests/web-actions/contract-md-rich-rules.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| L1-1 mermaid vendor 产物：官方 IIFE 构建（全局暴露 + 版本串），licenses.md 记录 11.17.2 / MIT | 静态集中 | static-constraints-req-20261031-004.test.mjs#WA-STATIC md-rich-rules.mjs L1-1 mermaid vendor 产物：官方 IIFE 构建（全局暴露 + 版本串），licenses.md 记录 11.17.2 / MIT | 富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |
| L1-2 懒加载而非静态引入：index.html 引 /md-rich.js 且不新增 mermaid 静态 script；md-rich 动态注入 /mermaid.min.js | 静态集中 | static-constraints-req-20261031-004.test.mjs#WA-STATIC md-rich-rules.mjs L1-2 懒加载而非静态引入：index.html 引 /md-rich.js 且不新增 mermaid 静态 script；md-rich 动态注入 /mermaid.min.js | 富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |
| L2-1 relFrom：空基归一 / 基目录拼接 / ../ 轻归一且越层原样交端点拒绝 | 契约保留 | 无页面入口 | 富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |
| L3-1 图片改写：相对 src 经 imgBase 改写（./ 归一 + lazy + 标记）；协议 / 根相对 / 锚点不动；无 imgBase 不改写 | 契约保留 | build/build-rich.test.mjs#SC-BUILD-RICH-01 | 页面可见富文本行为已迁移；原例另外注入mermaid/render桩、读取源码/CSS或枚举缺失容器与缓存字段，保留这些无法由页面输入的精确契约。 |
| L3-2 图片失败占位：error 后原地替换为可见占位（含原路径 / URL），文案经 i18n 现算（中英往返） | 契约保留 | build/build-rich.test.mjs#SC-BUILD-RICH-01 | 页面可见富文本行为已迁移；原例另外注入mermaid/render桩、读取源码/CSS或枚举缺失容器与缓存字段，保留这些无法由页面输入的精确契约。 |
| L3-3 mermaid 渲染：围栏（含大写）替换为 .md-mermaid 待渲染容器 → 桩渲染成功注入 SVG；strict + startOnLoad:false | 契约保留 | requirements/requirements-rich.test.mjs#SC-REQ-RICH-02 | 页面可见富文本行为已迁移；原例另外注入mermaid/render桩、读取源码/CSS或枚举缺失容器与缓存字段，保留这些无法由页面输入的精确契约。 |
| L3-4 mermaid 失败回退：异步拒绝 / 同步抛错 / 库加载失败 → 源码块 + 可见提示，不向调用方抛错 | 契约保留 | requirements/requirements-rich.test.mjs#SC-REQ-RICH-03 | 页面可见富文本行为已迁移；原例另外注入mermaid/render桩、读取源码/CSS或枚举缺失容器与缓存字段，保留这些无法由页面输入的精确契约。 |
| L3-5 plantuml 降级：提示条 + 源码（非裸源码），不注入 mermaid 库 | 契约保留 | build/build-docs.test.mjs#SC-BUILD-DOC-07 | 页面可见富文本行为已迁移；原例另外注入mermaid/render桩、读取源码/CSS或枚举缺失容器与缓存字段，保留这些无法由页面输入的精确契约。 |
| L3-6 幂等与缓存回填：已渲染不重跑；data-pending 重跑；data-md-keep 源码块不二次包裹 | 契约保留 | requirements/requirements-rich.test.mjs#SC-REQ-RICH-02 | 页面可见富文本行为已迁移；原例另外注入mermaid/render桩、读取源码/CSS或枚举缺失容器与缓存字段，保留这些无法由页面输入的精确契约。 |
| L3-7 健壮性：容器缺失 / 无 querySelectorAll / 普通代码块均不影响、不抛错 | 契约保留 | 无页面入口 | 富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |
| L4-1 build.js 审查对话框：同步滚动绑定后增强 .bld-review-preview，图片锚点 /api/fs/raw?path=…&project=当前项目 | 静态集中 | static-constraints-req-20261031-004.test.mjs#WA-STATIC md-rich-rules.mjs L4-1 build.js 审查对话框：同步滚动绑定后增强 .bld-review-preview，图片锚点 /api/fs/raw?path=…&project=当前项目 | 页面可见富文本行为已迁移；原例另外注入mermaid/render桩、读取源码/CSS或枚举缺失容器与缓存字段，保留这些无法由页面输入的精确契约。 |
| L4-2 app.js File Board：md 渲染视图增强，图片按 md 文件所在目录解析（relFrom） | 静态集中 | static-constraints-req-20261031-004.test.mjs#WA-STATIC md-rich-rules.mjs L4-2 app.js File Board：md 渲染视图增强，图片按 md 文件所在目录解析（relFrom） | 富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |
| L4-3 app.js 条目文档：loadDoc 与页签缓存回填两处增强；attachments 仍走 items action linkupDocImages（灯箱保留） | 静态集中 | static-constraints-req-20261031-004.test.mjs#WA-STATIC md-rich-rules.mjs L4-3 app.js 条目文档：loadDoc 与页签缓存回填两处增强；attachments 仍走 items action linkupDocImages（灯箱保留） | 页面可见富文本行为已迁移；原例另外注入mermaid/render桩、读取源码/CSS或枚举缺失容器与缓存字段，保留这些无法由页面输入的精确契约。 |
| L4-4 req-disc.js / oncall.js：渲染后增强（图表 + 失败占位，无图片锚点改写） | 静态集中 | static-constraints-req-20261031-004.test.mjs#WA-STATIC md-rich-rules.mjs L4-4 req-disc.js / oncall.js：渲染后增强（图表 + 失败占位，无图片锚点改写） | 富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |
| L4-5 renderMd 零改动：四处逐字同口径（消毒 / 回退契约不变） | 静态集中 | static-constraints-req-20261031-004.test.mjs#WA-STATIC md-rich-rules.mjs L4-5 renderMd 零改动：四处逐字同口径（消毒 / 回退契约不变） | 富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |
| L5-1 图片宽度约束：.md / .rd-rich / .bld-review-preview 的 img max-width:100% | 静态集中 | static-constraints-req-20261031-004.test.mjs#WA-STATIC md-rich-rules.mjs L5-1 图片宽度约束：.md / .rd-rich / .bld-review-preview 的 img max-width:100% | 富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |
| L5-2 图表容器样式：.md-mermaid（SVG 收敛 / 横向滚动）与回退块样式存在 | 静态集中 | static-constraints-req-20261031-004.test.mjs#WA-STATIC md-rich-rules.mjs L5-2 图表容器样式：.md-mermaid（SVG 收敛 / 横向滚动）与回退块样式存在 | 富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |
| L6-1 新增文案中英齐备：静态词条精确、◇ 动态插值命中并可回译 | 静态集中 | static-constraints-req-20261031-004.test.mjs#WA-STATIC md-rich-rules.mjs L6-1 新增文案中英齐备：静态词条精确、◇ 动态插值命中并可回译 | 富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |

### plan-failure.mjs

保留位置：`scripts/tests/web-actions/contract-plan-failure.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| writeFailureKeepsSubmitted | 契约保留 | requirements/requirements-transitions.test.mjs#SC-REQ-FLOW-10 | 原例文件写入失败后直接检查动作返回包装和旧对象，页面状态变更故障重试另有黑盒。 |
| retryAfterFaultCleared | 契约保留 | requirements/requirements-transitions.test.mjs#SC-REQ-FLOW-10 | 原例直接清除fs.failWrite再调用动作，页面使用HTTP故障边界验证恢复；底层文件错误原断言保留。 |
| partialFailureMixedResults | 契约保留 | requirements/requirements-batch.test.mjs#SC-REQ-BATCH-06 | 原例fs精确路径失败与批量返回结构，页面部分失败只重试失败项已覆盖。 |

### plan-requirement.mjs

保留位置：`scripts/tests/web-actions/contract-plan-requirement.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| planAcceptedRequirement | 契约保留 | requirements/requirements-transitions.test.mjs#SC-REQ-FLOW-03<br>requirements/requirements-lifecycle.test.mjs#SC-REQ-LIFE-02 | 原例直接断言规划动作返回值，页面详情与计划持久化已覆盖。 |
| planGuardRejectsUnacceptedItem | 契约保留 | requirements/requirements-transitions.test.mjs#SC-REQ-FLOW-11 | 原例直接规划未接受或不存在条目，页面无合法入口，原action/API守卫保留。 |

### prel-release.mjs

保留位置：`scripts/tests/web-actions/contract-prel-release.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| prelFromBuildFreezeChain | 契约保留 | 无页面入口 | 旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| prelRunGuards | 契约保留 | 无页面入口 | 旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |

### project-global.mjs

保留位置：`scripts/tests/web-actions/contract-project-global.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| healthAndScanBaseline | 契约保留 | project/project.test.mjs#SC-PROJECT-04 | 原例还直接调health/scan读取完整响应包装；页面扫描缺失项已覆盖。 |
| fsEndpointsReadSeededFiles | 契约保留 | 无页面入口 | 文件模块files隐藏；原例直接读取fs tree/raw端点与未注册路径守卫，当前页面无文件浏览入口。 |
| projectRegistryRoundtrip | 契约保留 | project/project.test.mjs#SC-PROJECT-03<br>project/project.test.mjs#SC-PROJECT-07 | 原例直接调用注册/取消注册数据层并检查返回值，页面管理操作与真实注册表已覆盖。 |

### project-manage.mjs

保留位置：`scripts/tests/web-actions/contract-project-manage.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| switchProjectIsolationAndCallbacks | 契约保留 | project/project.test.mjs#SC-PROJECT-07 | 原例注入remember/closeDrawer/poll等组件并断言调用次数及引用，页面导入落位已覆盖，内部回调顺序保留。 |
| previewAndInitProjectFlow | 契约保留 | project/project.test.mjs#SC-PROJECT-01<br>project/project.test.mjs#SC-PROJECT-02<br>project/project.test.mjs#SC-PROJECT-06 | 原例直接调用init绕过确认按钮并验证重复init拒绝，页面预检标签BUG-20261026-001保持红，内部init守卫保留。 |
| importProjectFlow | 契约保留 | project/project.test.mjs#SC-PROJECT-07<br>project/project.test.mjs#SC-PROJECT-08 | 原例直接重复调用import并检查existed/poll计数，页面导入落位与未初始化拒绝已覆盖。 |
| removeProjectFlow | 契约保留 | project/project.test.mjs#SC-PROJECT-03 | 原例直接传未注册ghost路径并枚举非当前/当前/清空分支回调，页面删除确认真实数据保留已覆盖，内部非法路径守卫保留。 |
| scanAndRemoveMissingFlow | 契约保留 | project/project.test.mjs#SC-PROJECT-04 | 原例还向removeMissing传相对路径及人工全失效当前项目列表，页面候选只来自扫描结果，原非法输入保留。 |
| refreshProjectRegistryStateTransitions | 契约保留 | project/project.test.mjs#SC-PROJECT-03<br>project/project.test.mjs#SC-PROJECT-07 | 原例用project.toString抛错对象制造通道故障，真实project selector只产字符串，内部loading/render次数保留。 |
| applyProjectListConvergence | 契约保留 | 无页面入口 | 原例直接调用applyProjectList(null/空数组/人工列表)并断言新建目标条回调次数；页面无该输入通道。 |
| scanSilentPropagation | 契约保留 | project/project.test.mjs#SC-PROJECT-04 | 原例直接指定silent选项并读onScanStart参数，页面常规扫描与复扫另有黑盒，精确回调参数保留。 |

### read-docs.mjs

保留位置：`scripts/tests/web-actions/contract-read-docs.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| readItemDocs | 契约保留 | requirements/requirements-detail.test.mjs#SC-REQ-DETAIL-02<br>requirements/requirements-detail.test.mjs#SC-REQ-DETAIL-04 | 原例额外直接读不存在/非法文档名，页面只渲染已登记文档标签，内部读取守卫保留。 |

### release-boundary-completion.mjs

保留位置：`scripts/tests/web-actions/contract-release-boundary-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| releaseReadinessPreservesTargetStages | 契约保留 | 无页面入口 | 旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| releaseDraftNormalizationAndCancellation | 契约保留 | 无页面入口 | 旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |

### release-completion.mjs

保留位置：`scripts/tests/web-actions/contract-release-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| cancelAndRefreshConvergeThroughOwnedFlows | 契约保留 | 无页面入口 | 旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| planConfirmationBindsSelectedPlanAndDoesNotDoubleStart | 契约保留 | 无页面入口 | 旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| invalidRestoredRunFallsBackWithoutRequest | 契约保留 | 无页面入口 | 旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |

### release-plan.mjs

保留位置：`scripts/tests/web-actions/contract-release-plan.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| releaseEnvSummary | 契约保留 | 无页面入口 | 旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| releaseRunLedger | 契约保留 | 无页面入口 | 旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| productReleaseStateAndConfig | 契约保留 | 无页面入口 | 旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |

### release-workflows-migration.mjs

保留位置：`scripts/tests/web-actions/contract-release-workflows-migration.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| saveDraftPreservesExactConfiguration | 契约保留 | 无页面入口 | 旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| precheckWaitsForPlanAndNeverStartsAutomatically | 契约保留 | 无页面入口 | 旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| precheckFailureKeepsDraftAndAllowsRetry | 契约保留 | 无页面入口 | 旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| createSingleFlightReleasesBusyAfterCompletion | 契约保留 | 无页面入口 | 旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| productConfigTrimsInputAndPreservesDraftOnFailure | 契约保留 | 无页面入口 | 旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| productPlanIsReadOnlyUntilExplicitConfirmation | 契约保留 | 无页面入口 | 旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| refreshFailureRetainsLastReadableList | 契约保留 | 无页面入口 | 旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| projectResetCancelsOwnedPollAndDrafts | 契约保留 | 无页面入口 | 旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |

### rename-title.mjs

保留位置：`scripts/tests/web-actions/contract-rename-title.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| renameSubmittedTitleSyncsDocs | 契约保留 | requirements/requirements-edit.test.mjs#SC-REQ-EDIT-03 | 原例直接调用已退役的独立rename通道并验证各文档首行同步；当前页面统一content保存，保留旧通道兼容测试。 |
| renameGuards | 契约保留 | requirements/requirements-edit.test.mjs#SC-REQ-EDIT-02<br>requirements/requirements-edit.test.mjs#SC-REQ-EDIT-10 | 原例直接对非submitted/未知ID/非法title类型调用rename，当前页面不提供独立rename入口。 |

### req-discussion-migration.mjs

保留位置：`scripts/tests/web-actions/contract-req-discussion-migration.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| unchangedDraftPreservesUncheckedItemsAndNewDraftResetsSelection | 契约保留 | 无页面入口 | 讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| readerParsesRealSourceLinesAndRetainsBlocksOnFailure | 契约保留 | 无页面入口 | 讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| quoteSnapshotPrecedesClipboardAndFallbackContainsExactSource | 契约保留 | 无页面入口 | 讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| failedQuoteSnapshotDoesNotBlockCopyFallback | 契约保留 | 无页面入口 | 讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| archiveNeverAppliesREADMEChangesAndApplyIsExplicitAndIdempotent | 契约保留 | 无页面入口 | 讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| refreshFailureKeepsResultsAndOnlyRendersChangedError | 契约保留 | 无页面入口 | 讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |

### restore-completion.mjs

保留位置：`scripts/tests/web-actions/contract-restore-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| bootProjectPreferenceAndDeepLinkPrecedence | 契约保留 | requirements/requirements-detail.test.mjs#SC-REQ-DETAIL-07<br>project/project.test.mjs#SC-PROJECT-05 | 原例注入boot默认project、深链、存储快照并精确比较选择来源，页面恢复与隐藏深链另有黑盒。 |
| snapshotRejectsDeletedDrawerAndInvalidModes | 契约保留 | project/project.test.mjs#SC-PROJECT-05<br>tasks/dispatch.test.mjs#SC-DISPATCH-01 | 原例人工传已删除drawer与非法batchMode，页面不产生非法快照，内部协议容错保留。 |
| discussionRestoreLoadsAndCloseClearsOnlyDetail | 契约保留 | 无页面入口 | 讨论oncall隐藏，其restore/close详情入口不挂载当前页面。 |
| reqMountPreservesSameRequirementAndResetsChangedOne | 契约保留 | 无页面入口 | 需求讨论挂载入口隐藏，原例ATBReqDisc桥的同需求保留/跨需求reset计数无法从当前页面触发。 |

### search-api.mjs

保留位置：`scripts/tests/web-actions/contract-search-api.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| searchCreatedItem | 契约保留 | requirements/requirements-list.test.mjs#SC-REQ-LIST-05<br>requirements/requirements-list.test.mjs#SC-REQ-LIST-06 | 原例直接检查搜索响应包装、matched字段与动作返回结构，页面标题/编号/文档搜索已覆盖。 |

### settings-api.mjs

保留位置：`scripts/tests/web-actions/contract-settings-api.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| taskSettingsRoundtrip | 契约保留 | setting/settings.test.mjs#SC-SETTING-01 | 原例额外直接传非法非布尔值到保存接口，页面checkbox只产布尔，保留API输入守卫。 |
| dispatchSettingsRoundtrip | 契约保留 | tasks/dispatch.test.mjs#SC-DISPATCH-02<br>tasks/dispatch.test.mjs#SC-DISPATCH-04 | 原例额外直接传任意JSON配置/不合法值，页面数字控件及配置持久化已覆盖。 |
| cliCommandsStatic | 契约保留 | commands/commands.test.mjs#SC-CMD-01<br>commands/commands.test.mjs#SC-CMD-09 | 原例直接检查命令目录全JSON结构，页面搜索与终端独占禁用已覆盖。 |
| layoutStateProbe | 契约保留 | setting/settings.test.mjs#SC-SETTING-08 | 原例直接检查layout载荷与model字段，页面modern检测只读已覆盖。 |

### settings-completion.mjs

保留位置：`scripts/tests/web-actions/contract-settings-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| saveAfterProjectSwitchReleasesItsBusyWithoutReplacingNewDraft | 契约保留 | setting/settings.test.mjs#SC-SETTING-02<br>setting/settings.test.mjs#SC-SETTING-10 | 真实切项目与旧保存隔离已建立正确期望黑盒，暴露BUG-20261026-002；原例另直接检查旧对象busy与适配回调，继续保留。 |
| homepageSaveFailureKeepsInputAndRetryConverges | 契约保留 | setting/settings.test.mjs#SC-SETTING-06 | 原例直接比较homepageSettings对象，页面保存失败保留草稿并重试已覆盖。 |
| staleHomepageReadCannotOverwriteNewProject | 契约保留 | setting/settings.test.mjs#SC-SETTING-07<br>setting/settings.test.mjs#SC-SETTING-11 | 真实切项目时新配置应恢复可编辑的正确期望暴露BUG-20261026-002；原例内存seq/代号隔离断言继续保留。 |
| targetSaveSingleFlightAndReleaseContextPreserved | 契约保留 | setting/settings.test.mjs#SC-SETTING-04 | 原例保存期间直接改release上下文并重复调保存函数，页面项目配置隔离已覆盖，内部returnContext字段保留。 |

### settings-factory-completion.mjs

保留位置：`scripts/tests/web-actions/contract-settings-factory-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| seqAndOwnershipBranches | 契约保留 | 无页面入口 | 原例以缺组件/空状态/seq不同的人工容器反复创建工厂，页面装配形态固定，不开放这些内部输入。 |
| homepageAndReleaseLoadBranches | 契约保留 | setting/settings.test.mjs#SC-SETTING-05<br>setting/settings.test.mjs#SC-SETTING-07 | 原例逐字段覆盖load adapter缺值/上下文返回分支，页面读取故障恢复已覆盖。 |
| homepageAndReleaseSaveBranches | 契约保留 | setting/settings.test.mjs#SC-SETTING-04<br>setting/settings.test.mjs#SC-SETTING-06 | 原例直接调用保存函数并检查no-project/seq分支，页面受控配置保存另有黑盒。 |
| returnToReleaseAndDispatchSettings | 契约保留 | setting/settings.test.mjs#SC-SETTING-04 | 旧release模块隐藏，returnToRelease与dispatch二次导航精确回调顺序保留。 |
| renderSettingsViewFlowAndPresentationBranches | 契约保留 | setting/settings.test.mjs#SC-SETTING-03<br>setting/settings.test.mjs#SC-SETTING-05<br>setting/settings.test.mjs#SC-SETTING-07 | 原例注入paintSettingsView和ensure返回形态矩阵，页面错误/重试已覆盖，组件默认返回分支保留。 |
| newToggleLateAndPolicyDocStatusBranches | 契约保留 | 无页面入口 | 分支覆盖/MEIT策略未由当前paintSettingsView渲染控件，late/policyDoc/newToggle对象分支保留原测试。 |

### settings-flow.mjs

保留位置：`scripts/tests/to-do/contract-settings-flow-bug-20261102-005.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| taskSettingsRoundtrip | 契约保留 | setting/settings.test.mjs#SC-SETTING-01 | 原例直接向保存传字符串bogus与检查state.settings，页面checkbox不产非法类型，原守卫保留。 |
| gitBranchFlow | 契约保留 | setting/settings.test.mjs#SC-SETTING-09 | 原例直接检查git.data/error/loading及数据层返回值，页面切dev另有黑盒。 |
| layoutDetect | 契约保留 | setting/settings.test.mjs#SC-SETTING-08 | 原例对未注册project路径直接调用布局检测，页面只选已注册项目，保留路径守卫。 |

### settings-quality-devtesting.mjs

保留位置：`scripts/tests/web-actions/contract-settings-quality-devtesting.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| factoryToleratesMissingModels | 契约保留 | 无页面入口 | 当前paintSettingsView只渲染任务/官网/上架目标/Git/布局，未渲染分支覆盖与MEIT/皮下TDD控件；质量策略与库选择校验保留原测试，不改源码恢复入口。 |
| branchCoverageRoundtrip | 契约保留 | 无页面入口 | 当前paintSettingsView只渲染任务/官网/上架目标/Git/布局，未渲染分支覆盖与MEIT/皮下TDD控件；质量策略与库选择校验保留原测试，不改源码恢复入口。 |
| branchCoverageFailureKeepsInputAndSingleFlight | 契约保留 | 无页面入口 | 当前paintSettingsView只渲染任务/官网/上架目标/Git/布局，未渲染分支覆盖与MEIT/皮下TDD控件；质量策略与库选择校验保留原测试，不改源码恢复入口。 |
| developmentTestingDraftSaveAndClose | 契约保留 | 无页面入口 | 当前paintSettingsView只渲染任务/官网/上架目标/Git/布局，未渲染分支覆盖与MEIT/皮下TDD控件；质量策略与库选择校验保留原测试，不改源码恢复入口。 |
| meitInvalidSelectionRejectedKeepsDraft | 契约保留 | 无页面入口 | 当前paintSettingsView只渲染任务/官网/上架目标/Git/布局，未渲染分支覆盖与MEIT/皮下TDD控件；质量策略与库选择校验保留原测试，不改源码恢复入口。 |
| lateResponseCannotOverwriteSwitchedProject | 契约保留 | 无页面入口 | 当前paintSettingsView只渲染任务/官网/上架目标/Git/布局，未渲染分支覆盖与MEIT/皮下TDD控件；质量策略与库选择校验保留原测试，不改源码恢复入口。 |
| loadFailureAndGithubConfirmation | 契约保留 | 无页面入口 | 当前paintSettingsView只渲染任务/官网/上架目标/Git/布局，未渲染分支覆盖与MEIT/皮下TDD控件；质量策略与库选择校验保留原测试，不改源码恢复入口。 |

### settings-residual-completion.mjs

保留位置：`scripts/tests/web-actions/contract-settings-residual-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| settingsDefaultsAndAvailability | 契约保留 | setting/settings.test.mjs#SC-SETTING-01<br>setting/settings.test.mjs#SC-SETTING-08 | 原例缺失homepage/release/quality组件时读取默认模型，页面工厂组件齐全，内部缺组件容错保留。 |
| publishContextIsStoredBeforeNavigation | 契约保留 | setting/settings.test.mjs#SC-SETTING-04 | 原例直接检查publishContext存储早于导航的回调顺序，旧release入口隐藏，当前目标配置另有黑盒。 |

### splitter-rules.mjs

保留位置：`scripts/tests/web-actions/contract-splitter-rules.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| S1 范围夹取：下限 180，超 50% 上限封顶，极窄窗口保 180 | 契约保留 | 无页面入口 | 文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| S2 双约束上限：正常宽度取 min(视口50%, 视口-保底预算) | 契约保留 | 无页面入口 | 文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| S3 记忆恢复：parseStoredWidth 合法值夹取，非法/缺失返回 null | 契约保留 | 无页面入口 | 文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| S4 拖拽交互：down 记起点，move 实时夹取，up 提交恰一次；未按下不触发；cancel 同 up；dblclick 重置 | 契约保留 | 无页面入口 | 文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| S5 退役守卫（REQ-20260906-007）：index.html 不再含树/分隔条结构，不再加载 splitter.js | 静态集中 | static-constraints-req-20261031-004.test.mjs#WA-STATIC splitter-rules.mjs S5 退役守卫（REQ-20260906-007）：index.html 不再含树/分隔条结构，不再加载 splitter.js | 文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| S6 退役守卫（REQ-20260906-007）：style.css 不再保留树/分隔条两栏样式 | 静态集中 | static-constraints-req-20261031-004.test.mjs#WA-STATIC splitter-rules.mjs S6 退役守卫（REQ-20260906-007）：style.css 不再保留树/分隔条两栏样式 | 文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| S7 退役守卫（REQ-20260906-007）：app.js 不再接线分隔条与树宽记忆 | 静态集中 | static-constraints-req-20261031-004.test.mjs#WA-STATIC splitter-rules.mjs S7 退役守卫（REQ-20260906-007）：app.js 不再接线分隔条与树宽记忆 | 文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |

### task-entry-completion.mjs

保留位置：`scripts/tests/web-actions/contract-task-entry-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| copyPrecedesSessionOpenAndFetchFailureStillOpens | 契约保留 | tasks/tasks.test.mjs#SC-TASK-02<br>tasks/tasks.test.mjs#SC-TASK-04 | 原例注入copy/openSession失败回调检查先复制再打开，即使fetch失败仍调用宿主；真实宿主协议由Mock禁用，页面提示词已覆盖。 |
| laneQuickEntryDispatchesByLaneAndReleasesBusy | 契约保留 | tasks/tasks.test.mjs#SC-TASK-02<br>tasks/tasks.test.mjs#SC-TASK-04<br>tasks/tasks.test.mjs#SC-TASK-05 | 原例直接传非法lane和busy，页面快捷入口只提供有效档位，精确回调释放保留。 |

### tasks-completion.mjs

保留位置：`scripts/tests/web-actions/contract-tasks-completion.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| terminalBlockedUsesContinuationAndDoesNotRecreate | 契约保留 | tasks/dispatch.test.mjs#SC-DISPATCH-07 | 原例用R1及错误格式itemId组合、手写finished批次绕过真实列表装配；原终端续接载荷/身份断言保留。 |
| blockedFallbackNoneDoesNotWriteOrCopyAgain | 契约保留 | tasks/dispatch.test.mjs#SC-DISPATCH-07 | 原例人工同时放终端R1与活动active记录，直接调用续接，保留fallback none的内部回调与无复制断言。 |
| activeRetryAndTerminalRefineHaveDifferentPayloads | 契约保留 | tasks/tasks.test.mjs#SC-TASK-02<br>tasks/tasks.test.mjs#SC-TASK-04 | 原例在同一调用中直接替换refine.data并用未登记R2记录触发重建；页面不会生成该列表/批次失配组合。 |
| abortRequiresExplicitConfirmation | 契约保留 | tasks/tasks.test.mjs#SC-TASK-07 | 原例注入uiConfirm布尔并断言batchSig/refreshed次数，页面取消与确认终止已覆盖。 |
| globalFailureKeepsPreviousDataAndRetryClearsError | 契约保留 | tasks/tasks.test.mjs#SC-TASK-06 | 原例精确比较global.data对象身份和loading/error字段，页面可见搜索、失败保留与轮询恢复已覆盖。 |

### testing-domain.mjs

保留位置：`scripts/tests/web-actions/contract-testing-domain.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| evidenceLoadAndPresentation | 契约保留 | 无页面入口 | testing action未接入当前抽屉cases/coverage渲染，点击页签仅显示「尚未创建」；原结构化证据/过期/迟到/刷新模型测试保留，现有SC-REQ-DETAIL-03验证实际空态。 |
| emptyAndStaleEvidence | 契约保留 | 无页面入口 | testing action未接入当前抽屉cases/coverage渲染，点击页签仅显示「尚未创建」；原结构化证据/过期/迟到/刷新模型测试保留，现有SC-REQ-DETAIL-03验证实际空态。 |
| failureKeepsOldDataAndLateDrop | 契约保留 | 无页面入口 | testing action未接入当前抽屉cases/coverage渲染，点击页签仅显示「尚未创建」；原结构化证据/过期/迟到/刷新模型测试保留，现有SC-REQ-DETAIL-03验证实际空态。 |
| refreshEntryPoints | 契约保留 | 无页面入口 | testing action未接入当前抽屉cases/coverage渲染，点击页签仅显示「尚未创建」；原结构化证据/过期/迟到/刷新模型测试保留，现有SC-REQ-DETAIL-03验证实际空态。 |
| drawerTabRules | 契约保留 | 无页面入口 | testing action未接入当前抽屉cases/coverage渲染，点击页签仅显示「尚未创建」；原结构化证据/过期/迟到/刷新模型测试保留，现有SC-REQ-DETAIL-03验证实际空态。 |

### time-local-fmt.mjs

保留位置：`scripts/tests/web-actions/contract-time-local-fmt.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| 六模块 fmtTime：Asia/Shanghai / America/Los_Angeles / UTC 三时区本地化、跨年、显式偏移与空值 | 契约保留 | 无页面入口 | 原例在六模块函数上直接切process.env.TZ并检查跨年/显式偏移/空值字符串；浏览器页面不提供运行时切宿主时区入口，保留跨时区纯格式契约。 |

### view-boundary-migration.mjs

保留位置：`scripts/tests/web-actions/contract-view-boundary-migration.mjs`。

| 原用例 | 本轮处理 | 黑盒目标 / 静态目标 | 保留理由或替换边界 |
| --- | --- | --- | --- |
| buildCheck | 契约保留 | build/build-publish.test.mjs#SC-BUILD-PUBLISH-01 | 原例直接读取releaseFlow相位与token字段，页面检查等待确认已覆盖。 |
| marketingConflict | 契约保留 | 无页面入口 | 营销marketing隐藏，冲突修订和草稿保留无法从当前页面输入。 |
| releasePrecheck | 契约保留 | 无页面入口 | 旧发布release隐藏，旧发布预检/plan对象无法从当前页面输入。 |
| commandExecution | 契约保留 | commands/commands.test.mjs#SC-CMD-02<br>commands/commands.test.mjs#SC-CMD-03 | 原例直接读取执行job内部对象，页面实际执行输出与预览已覆盖。 |
| reqApplyConflict | 契约保留 | 无页面入口 | 需求讨论入口隐藏，README显式应用冲突分支无法从当前页面输入。 |
| newFormProjectIsolation | 契约保留 | requirements/requirements-create.test.mjs#SC-REQ-CREATE-07 | 原例直接改state.project后提交冻结目标，页面在途禁用已覆盖，内部project参数守卫保留。 |
| boardPolling | 契约保留 | requirements/requirements-list.test.mjs#SC-REQ-LIST-01<br>requirements/requirements-list.test.mjs#SC-REQ-LIST-03 | 原例直接比较board缓存对象与重复poll回调，页面真实列表加载已覆盖。 |

## 最终验证

`npm test`：193 文件失败 0；黑盒 230/230，静态集合 23/23。另 18 个执行排除项明确保留，不能视作通过。
分类后的非页面契约并未整套重新纳入 npm test；定向检查拆分的 25 个用例通过，其余沿用改前独立核验结果。
