# web-actions → blackbox 场景对应清单

## 用例统计

本文档回答的问题是：旧 web-actions 测试的每个场景，迁移后去了哪里、为什么这样处理。先给整体数字，再给逐项明细。

- **总规模**：迁移落地时黑盒全集 28 个测试文件、199 个注册场景，其中本条目新增 16 个文件、104 个页面场景（分布见下表），其余为复用的既有黑盒。原 web-actions 侧 87 个文件、377 个场景为静态登记数，不代表执行通过数。
- **按规格维度的用例归属**（规格编号见条目 [README.md](./README.md)）：
  - SPEC-01 可达场景页面黑盒化：242 个原场景建立页面对应，分布于 `scripts/tests/ui/` 下 requirements、build、commands、tasks、setting、project 六个业务目录的各模块测试文件（本页「原场景逐项结论」表逐项可查）。
  - SPEC-02 来源逐项登记：377 项登记于迁移账本（机器台账）与本文档逐项表，一一对应。
  - SPEC-03 旧文件替换与锁定：5 个旧文件（6 场景）替换后删除；82 个保留文件按 SHA-256 锁定原输入与断言。
  - SPEC-04 迁移完整性合同：`blackbox-migration-req-20261025-001.test.mjs` 校验账本 377 项唯一性、业务归属、目标存在、旧文件哈希与黑盒边界。
  - SPEC-05 验证：黑盒 199/199、全量与两例他单域既有红灯的执行结论见 [test-report.md](./test-report.md)，本文档不重复记录执行过程。
  - SPEC-06 不可达场景保留：135 个场景仅保留原测试，原因逐项登记在「原场景逐项结论」表。
  - SPEC-07 正确期望暴露缺陷：3 个黑盒红灯分别登记 BUG-20261025-003 / BUG-20261026-001 / BUG-20261026-002，期望不改。
- **本轮用例影响**：本单迁移行为已由现役页面测试承接，未收到新行为规格；本轮保留既有输入和断言，新增 0、修改 0、删除 0。旧映射涉及 25 个现役文件，当前共 339 个静态注册表达式（本轮实际展开执行 342 例），含后续需求扩展，不是本单新增数。不把历史 377 项来源登记或迁移落地时 199 个场景冒充当前执行结果。
- **登记边界**：本页下方为历史迁移来源索引，不登记为本轮待实现红灯，也不创建 code-ref-js 块把已有护栏用例作为新行为红灯。没有新红灯时按 refine 的无红灯声明交接；历史合同已退役，不重新生成源码扫描合同。
- **入口与依赖**：复用 package.json 已有 `litenvi-node: file:../litenvi-node`；UI 文件经 `i_openBoard` → `atb serve` → 真实浏览器动态端口首页 → 生产页面/HTTP 处理链驱动。只在 lite 环境边界隔离，不替换 action 或最终响应。SPEC-01 的现役测试文件集合列于下文当前清单；其中写操作包含页面反馈、独立文件/Git事实和重读校验。既有用例规格本轮未改变，无需借更新文档修改可执行断言。

## 具体用例

### SPEC-01 页面黑盒与业务模块归档（现役承接）

正常流程从页面搜索、编辑保存、刷新重读进入；异常流程覆盖失败保留、取消、迟到响应及超时。具体用例的输入、操作、断言与具名方法保留在现役文件中；本轮不登记这些既有护栏为新红灯。当前文件集合与注册数如下（当前集合静态注册表达式共 339 个，本轮实际展开执行 342 例，不等于本单原始新增 104 例）：

| 现役文件 | 静态注册表达式数 | 首例具名方法（定位示例） |
| --- | ---: | --- |
| `scripts/tests/ui/build/build-answer.test.mjs` | 11 | `test_SC_BUILD_ANSWER_01_提示词复制与解析预览` |
| `scripts/tests/ui/build/build-docs.test.mjs` | 21 | `test_实际中英文发布文档在审查页展示正确图片和链接` |
| `scripts/tests/ui/build/build-edit.test.mjs` | 12 | `test_SC_BUILD_EDIT_01_版本编辑回显与取消` |
| `scripts/tests/ui/build/build-log.test.mjs` | 5 | `test_SC_BUILD_LOG_01_分页失败保留与目标页重试` |
| `scripts/tests/ui/build/build-publish.test.mjs` | 9 | `test_SC_BUILD_PUBLISH_01_检查与明确确认分离` |
| `scripts/tests/ui/build/build-rich.test.mjs` | 2 | `test_SC_BUILD_RICH_01_相对图片与失败占位` |
| `scripts/tests/ui/build/build-workflows.test.mjs` | 21 | `test_SC_BUILD_FLOW_01_候选资格与全选全不选` |
| `scripts/tests/ui/commands/commands.test.mjs` | 14 | `test_SC_CMD_01_命令目录搜索与清除` |
| `scripts/tests/ui/project/project.test.mjs` | 22 | `test_SC_PROJECT_01_路径校验与初始化预检` |
| `scripts/tests/ui/requirements/requirements-batch.test.mjs` | 10 | `test_SC_REQ_BATCH_01_全选全不选和选择不打开详情` |
| `scripts/tests/ui/requirements/requirements-create.test.mjs` | 16 | `test_SC_REQ_CREATE_01_新建面板打开取消与重开` |
| `scripts/tests/ui/requirements/requirements-detail.test.mjs` | 18 | `test_SC_REQ_DETAIL_01_详情打开高亮与关闭` |
| `scripts/tests/ui/requirements/requirements-edit.test.mjs` | 10 | `test_SC_REQ_EDIT_01_编辑初始值与取消` |
| `scripts/tests/ui/requirements/requirements-holds.test.mjs` | 13 | `test_SC_REQ_HOLD_01_人工决策聚合卡与时间线` |
| `scripts/tests/ui/requirements/requirements-lifecycle.test.mjs` | 4 | `test_SC_REQ_LIFE_01_创建需求完整持久化与留痕` |
| `scripts/tests/ui/requirements/requirements-list.test.mjs` | 17 | `test_SC_REQ_LIST_01_已初始化的空列表` |
| `scripts/tests/ui/requirements/requirements-policy.test.mjs` | 6 | `test_SC_REQ_POLICY_01_依赖选择搜索保存与重读` |
| `scripts/tests/ui/requirements/requirements-races.test.mjs` | 4 | `test_SC_REQ_SEARCH_01_新搜索胜过迟到旧响应` |
| `scripts/tests/ui/requirements/requirements-rich.test.mjs` | 5 | `test_SC_REQ_RICH_02_Mermaid真实渲染与缓存重开` |
| `scripts/tests/ui/requirements/requirements-tasks.test.mjs` | 7 | `test_SC_REQ_TASK_01_AI_快捷入口资格和完善徽标跳转` |
| `scripts/tests/ui/requirements/requirements-transitions.test.mjs` | 17 | `test_SC_REQ_FLOW_01_卡片接受与撤销` |
| `scripts/tests/ui/setting/settings.test.mjs` | 20 | `test_SC_SETTING_01_批量任务设置保存与刷新` |
| `scripts/tests/ui/tasks/confirms.test.mjs` | 31 | `test_SC_CONFIRM_01_分析问题展示与重开` |
| `scripts/tests/ui/tasks/dispatch.test.mjs` | 19 | `test_SC_DISPATCH_01_存量快照恢复与配置默认值` |
| `scripts/tests/ui/tasks/tasks.test.mjs` | 25 | `test_SC_TASK_01_空任务与文档任务空态` |

### SPEC-02～04、06 历史来源登记与退役边界

下表记录原迁移时的来源与当时处理结论，不宣称已退役的旧测试与账本仍存在。当前文件引用用于追溯继承位置，后续用例已扩充；不能用链接存在代替当前行为通过。SPEC-05 的执行要求按当前 litenvi 策略执行 lint 与本单关联范围；SPEC-07 继续保留正确预期，不将既有失败改绿。

#### 历史范围与边界

- 原清单：87个文件、377个注册场景。此数为静态登记数，不冒充执行通过数。
- 242个场景已有真实页面黑盒对应；其中部分混合场景仍保留内部断言。135个场景仅保留原测试，原因在逐项表中。
- 用户已确认：隐藏模块、不可构造内部输入等保留原测试并登记原因；不恢复或修改生产入口。
- 5个文件完成替换并删除（6个原场景）；剩余82个文件的输入、断言保持原样，由SHA-256校验。
- 所有生产代码和定位符零修改。真实浏览器→生产前端→生产服务端；只在文件/Git/时钟/HTTP/进程边界隔离。
- 清单源文件为迁移账本 `scripts/tests/lib/blackbox-migration-ledger.json`（测试范围与来源合同，不是执行或覆盖率过程数据）。现状注记（2026-11-24）：该账本与下述合同用例已随 REQ-20261031-004 测试栈收口（提交 3cfc5f2e）退役，历史守护范围由该条目的后续合同承接；本条目实施期间的校验结论仍以下方登记为准。
- 合同用例 `scripts/tests/blackbox-migration-req-20261025-001.test.mjs` 校验377项唯一性、业务归属、目标用例存在、旧文件保留哈希、已替换文件实际删除及黑盒边界（含公共方法）；实施期间实测通过（见 [test-report.md](./test-report.md)），退役事实同上条注记。

#### 原迁移新增文件（历史）

路径以现役位置为准：`scripts/tests/<下表路径>`（迁移落地时位于 `scripts/tests/blackbox/`，2026-11-06 随 REQ-20261031-004 扁平化至现位置）。

| 业务目录/文件 | 新增场景数 |
| --- | ---: |
| `ui/build/build-answer.test.mjs` | 4 |
| `ui/build/build-docs.test.mjs` | 10 |
| `ui/build/build-edit.test.mjs` | 6 |
| `ui/build/build-log.test.mjs` | 3 |
| `ui/build/build-publish.test.mjs` | 4 |
| `ui/build/build-rich.test.mjs` | 1 |
| `ui/build/build-workflows.test.mjs` | 10 |
| `ui/commands/commands.test.mjs` | 10 |
| `ui/project/project.test.mjs` | 8 |
| `ui/requirements/requirements-lifecycle.test.mjs` | 4 |
| `ui/requirements/requirements-races.test.mjs` | 4 |
| `ui/requirements/requirements-rich.test.mjs` | 2 |
| `ui/setting/settings.test.mjs` | 11 |
| `ui/tasks/confirms.test.mjs` | 11 |
| `ui/tasks/dispatch.test.mjs` | 9 |
| `ui/tasks/tasks.test.mjs` | 7 |

共新增16个文件、104个页面场景；复用既有需求模块与官网设置黑盒。执行结论见 [test-report.md](./test-report.md)。

#### 原场景逐项结论（历史）

「保留内部断言」表示可见业务已对应右列黑盒，同时保留无法通过页面构造的额外内部输入或精确返回契约；不把这些内部测试当作黑盒计数。

| 原文件 | 原场景 | 业务归属 | 页面黑盒对应 | 原测试处理及原因 |
| --- | --- | --- | --- | --- |
| `app-boundary-completion.mjs` | refineStartUsesAllCandidatesDespiteSearch | requirements | [SC-REQ-TASK-02](../../../../scripts/tests/ui/requirements/requirements-tasks.test.mjs) | 保留内部断言：原例直接更换候选数组并读取canStart/query字段；页面全队列启动行为已覆盖。 |
| `app-boundary-completion.mjs` | timelineAndAttemptRulesPreserveInputs | shared | [SC-REQ-HOLD-01](../../../../scripts/tests/ui/requirements/requirements-holds.test.mjs)<br>[SC-DISPATCH-06](../../../../scripts/tests/ui/tasks/dispatch.test.mjs) | 保留内部断言：原例注入custom取消类型与未知事件，逐字段断言内部presentation且验证数组引用未变；页面无这些输入控件。 |
| `app-boundary-completion.mjs` | inheritResolutionAndCatalogRules | tasks | [SC-DISPATCH-01](../../../../scripts/tests/ui/tasks/dispatch.test.mjs)<br>[SC-DISPATCH-04](../../../../scripts/tests/ui/tasks/dispatch.test.mjs) | 保留内部断言：原例手写未解析模型来源与目录对象；真实模型探测依赖宿主Codex，缺失字段组合保留单元断言。 |
| `app-boundary-completion.mjs` | recoveryEligibilityRequiresFinishedPhaseAndThread | tasks | [SC-DISPATCH-06](../../../../scripts/tests/ui/tasks/dispatch.test.mjs)<br>[SC-DISPATCH-07](../../../../scripts/tests/ui/tasks/dispatch.test.mjs) | 保留内部断言：原例枚举阶段×缺线程的内部展示对象；页面已覆盖blocked原线程日志与恢复失败，阶段矩阵原断言保留。 |
| `app-boundary-completion.mjs` | verificationAndDraftBinding | tasks | [SC-DISPATCH-04](../../../../scripts/tests/ui/tasks/dispatch.test.mjs)<br>[SC-DISPATCH-08](../../../../scripts/tests/ui/tasks/dispatch.test.mjs) | 保留内部断言：原例直接注入lastVerification和modelDraft不一致对象，页面不能写入这类内部组合。 |
| `app-boundary-completion.mjs` | selectionPreviewAndAttributionRules | shared | [SC-REQ-TASK-03](../../../../scripts/tests/ui/requirements/requirements-tasks.test.mjs)<br>[SC-CONFIRM-07](../../../../scripts/tests/ui/tasks/confirms.test.mjs) | 保留内部断言：原例用A/B非法单号与人工Map构造归属查询，精确null/数组返回值不暴露于页面。 |
| `app-boundary-completion.mjs` | moduleDispatchPreservesRestoreAndReleaseOrder | build | [SC-BUILD-FLOW-06](../../../../scripts/tests/ui/build/build-workflows.test.mjs) | 保留内部断言：原例注入ATBBuild适配器并断言restore/open/refresh调用顺序，页面不能替换模块桥或调用未知模块。 |
| `app-boundary-completion.mjs` | retryEligibilityAndConfigDefaults | tasks | [SC-DISPATCH-01](../../../../scripts/tests/ui/tasks/dispatch.test.mjs)<br>[SC-DISPATCH-02](../../../../scripts/tests/ui/tasks/dispatch.test.mjs)<br>[SC-DISPATCH-10](../../../../scripts/tests/ui/tasks/dispatch.test.mjs) | 保留内部断言：原例直接枚举阶段读取canRetry及缺省配置对象，保留精确布尔返回值断言。 |
| `app-boundary-completion.mjs` | navigationAndVisibilityRules | shared | [SC-PROJECT-05](../../../../scripts/tests/ui/project/project.test.mjs)<br>[SC-DISPATCH-01](../../../../scripts/tests/ui/tasks/dispatch.test.mjs)<br>[SC-TASK-01](../../../../scripts/tests/ui/tasks/tasks.test.mjs) | 保留内部断言：原例人工制造当前项目不在注册表与关闭任务面板组合，并断言内部navigationQuery返回值和零回调。 |
| `app-boundary-completion.mjs` | documentContextAndFormLabelsPreserveTypes | requirements | [SC-REQ-DETAIL-09](../../../../scripts/tests/ui/requirements/requirements-detail.test.mjs)<br>[SC-REQ-CREATE-05](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs) | 保留内部断言：原例含隐藏ask类型、未就绪doc与tab失配等内部组合；可见需求和Bug入口已覆盖。 |
| `app-controls-completion.mjs` | searchSchedulingUsesDelayAndEnterCancelsIt | shared | [SC-REQ-LIST-05](../../../../scripts/tests/ui/requirements/requirements-list.test.mjs)<br>[SC-TASK-06](../../../../scripts/tests/ui/tasks/tasks.test.mjs) | 保留内部断言：原例注入250ms组件常量及回调数组，精确249/250边界与调用次数保留；页面输入、Enter和清除已覆盖。 |
| `app-controls-completion.mjs` | itemVisibilityRulesRetainStatusAndTypeMeaning | requirements | [SC-REQ-LIST-03](../../../../scripts/tests/ui/requirements/requirements-list.test.mjs) | 保留内部断言：原例逐字段读取五种itemPresentation布尔值，页面只呈现组合结果，内部字段断言保留。 |
| `app-controls-completion.mjs` | stopCancellationMakesNoRequest | shared | — | 保留原测试：停止按钮只在调度器持有活动Codex子进程时渲染；当前环境未声明真实Codex执行，原例无运行也直接调用stop并注入取消回调。 |
| `app-controls-completion.mjs` | currentRunIsRequiredAndBoundToResume | tasks | [SC-DISPATCH-07](../../../../scripts/tests/ui/tasks/dispatch.test.mjs) | 保留内部断言：原例无详情时直接调用resume，页面无详情不渲染恢复按钮；有运行失败保留目标已覆盖。 |
| `app-controls-completion.mjs` | probeSingleFlightAndProjectIsolation | tasks | [SC-DISPATCH-08](../../../../scripts/tests/ui/tasks/dispatch.test.mjs) | 保留内部断言：原例手动替换state.project/codex并记录旧paintProbeBusy回调次数；真实页面验证错误可达，内部对象替换原断言保留。 |
| `app-controls-completion.mjs` | settingsFailureRetainsDraftAndRestoresBusy | setting | [SC-SETTING-02](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：原例记录setBusy/status回调顺序并检查旧state对象；页面保存失败草稿与按钮恢复已覆盖。 |
| `app-controls-completion.mjs` | selectedVisibleItemsRespectBothSearchAndLane | requirements | [SC-REQ-BATCH-02](../../../../scripts/tests/ui/requirements/requirements-batch.test.mjs) | 保留内部断言：原例使用A/B/C非法单号手工拼接搜索结果与档位，页面行为已覆盖，visibleItems返回值原断言保留。 |
| `app-input-completion.mjs` | shotDraftBusyAndLimits | requirements | [SC-REQ-CREATE-08](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs)<br>[SC-REQ-CREATE-09](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs)<br>[SC-REQ-CREATE-10](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs) | 保留内部断言：原例直接输入伪dataUrl与手动setShotBusy，精确base64拆分和false返回值保留；真实文件上传行为已覆盖。 |
| `app-input-completion.mjs` | workspaceLinkAvailabilityRules | requirements | [SC-REQ-TASK-02](../../../../scripts/tests/ui/requirements/requirements-tasks.test.mjs) | 保留内部断言：原例手工指定宿主安装状态与空项目组合，当前Mock无宿主App；URL构造、noProject/ready内部返回值保留。 |
| `app-input-completion.mjs` | gitSwitchEligibility | setting | [SC-SETTING-09](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：原例手工切isRepo/branch/busy字段，真实Git切dev已覆盖，组件缺失组合保留。 |
| `app-orchestration-completion.mjs` | selectionRules | requirements | [SC-REQ-BATCH-01](../../../../scripts/tests/ui/requirements/requirements-batch.test.mjs)<br>[SC-REQ-BATCH-02](../../../../scripts/tests/ui/requirements/requirements-batch.test.mjs) | 保留内部断言：原例直接传非法选择档位并断言Set身份/回调计数；页面只提供合法档位。 |
| `app-orchestration-completion.mjs` | previewBeforeInit | project | [SC-PROJECT-01](../../../../scripts/tests/ui/project/project.test.mjs)<br>[SC-PROJECT-02](../../../../scripts/tests/ui/project/project.test.mjs) | 保留内部断言：原例直接调用预检编排并读取返回对象；页面两步预检与路径变化已覆盖。 |
| `app-orchestration-completion.mjs` | latePolicyDoesNotReplaceDrawer | requirements | [SC-REQ-POLICY-04](../../../../scripts/tests/ui/requirements/requirements-policy.test.mjs) | 保留内部断言：原例替换抽屉代号和policy对象制造迟到，内部对象不开放；可见模型策略表单另有黑盒。 |
| `app-presentation-completion.mjs` | confirmationProgressKeepsStageAndTimeoutRules | tasks | [SC-CONFIRM-07](../../../../scripts/tests/ui/tasks/confirms.test.mjs) | 保留内部断言：原例人工传非法/未来startedAt与运行stage对象；环境不能执行真实npm测试子进程的阶段轮转，内部展示矩阵保留。 |
| `app-presentation-completion.mjs` | confirmationReasonRetainsCompleteOutput | tasks | [SC-CONFIRM-01](../../../../scripts/tests/ui/tasks/confirms.test.mjs) | 保留内部断言：原例人工传emoji错误全文与重复reason，精确字符数n和去重返回值无页面输入。 |
| `app-presentation-completion.mjs` | resumeCardOnlyBelongsToOpenAnalysisItem | tasks | [SC-CONFIRM-05](../../../../scripts/tests/ui/tasks/confirms.test.mjs) | 保留内部断言：原例直接写resume Map为copy-failed且错配当前项，页面不能设置剪贴板回调返回值或内存Map。 |
| `app-presentation-completion.mjs` | imageClipboardFilteringRetainsTextPaste | requirements | [SC-REQ-CREATE-08](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs)<br>[SC-REQ-CREATE-09](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs) | 保留内部断言：原例直接构造含null的ClipboardItem数组，浏览器真实剪贴板不会生成该非法类型组合。 |
| `app-residual-completion.mjs` | filterChangeOwnsRenderAndSnapshot | requirements | [SC-REQ-DETAIL-07](../../../../scripts/tests/ui/requirements/requirements-detail.test.mjs) | 保留内部断言：原例直接传非法筛选键并记录同步render回调顺序，页面无非法选项。 |
| `app-residual-completion.mjs` | sortChangeNormalizesAndPolls | requirements | [SC-REQ-LIST-04](../../../../scripts/tests/ui/requirements/requirements-list.test.mjs) | 保留内部断言：原例直接传invalid排序并记录poll回调值，页面select仅有合法键。 |
| `app-residual-completion.mjs` | taskSettingsRetainStrictBooleanDefault | setting | [SC-SETTING-01](../../../../scripts/tests/ui/setting/settings.test.mjs)<br>[SC-SETTING-03](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：原例直接给模型传undefined/数字/字符串等非布尔配置；页面checkbox只产布尔，错误/加载行为已覆盖。 |
| `app-residual-completion.mjs` | panelDefaultsStayInActionAndPreserveDrafts | shared | — | 保留原测试：原例重复调用createAppActions并传空组件容器验证seq/Map默认值及身份；真实页面不会二次装配工厂。 |
| `app-residual-completion.mjs` | developmentStartUsesServerStatsAndWholeQueue | shared | [SC-REQ-TASK-03](../../../../scripts/tests/ui/requirements/requirements-tasks.test.mjs)<br>[SC-TASK-04](../../../../scripts/tests/ui/tasks/tasks.test.mjs) | 保留内部断言：原例人工制造stats与队列数量不一致、清空stats，并断言内部回退对象；页面真实建轮已覆盖。 |
| `app-residual-completion.mjs` | projectPreviewEligibilityAndLabels | project | [SC-PROJECT-01](../../../../scripts/tests/ui/project/project.test.mjs)<br>[SC-PROJECT-06](../../../../scripts/tests/ui/project/project.test.mjs)<br>[SC-PROJECT-07](../../../../scripts/tests/ui/project/project.test.mjs) | 保留内部断言：原例直接切projectsState与preview对象枚举标签，页面可达预检标签保持正确期望并暴露BUG-20261026-001。 |
| `app-residual-completion.mjs` | confirmationAndLayoutButtonRules | shared | [SC-CONFIRM-07](../../../../scripts/tests/ui/tasks/confirms.test.mjs)<br>[SC-SETTING-08](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：原例手动修改needsReverify和legacy/busy对象，布局迁移分支需旧布局种子且只读modern入口已覆盖；原内部按钮矩阵保留。 |
| `app-residual-completion.mjs` | searchDebounceDefaultIsOwnedByAction | requirements | [SC-REQ-LIST-05](../../../../scripts/tests/ui/requirements/requirements-list.test.mjs) | 保留内部断言：原例用runSearch计数桩验证默认249/250ms边界，保留无组件配置的单元契约。 |
| `app-residual-completion.mjs` | runPaginationAndRetryTargetRules | tasks | [SC-DISPATCH-06](../../../../scripts/tests/ui/tasks/dispatch.test.mjs)<br>[SC-DISPATCH-10](../../../../scripts/tests/ui/tasks/dispatch.test.mjs) | 保留内部断言：原例手写runsTotal大于已加载条数和非法空模型值，远端分页/目标返回字段原断言保留。 |
| `app-residual-completion.mjs` | beginNewFormKeepsOpenDraftAndClearsOnNewOpening | requirements | [SC-REQ-CREATE-01](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs)<br>[SC-REQ-CREATE-08](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs) | 保留内部断言：原例含已隐藏ask类型并直接调用已打开表单的beginNewForm；页面新一轮开关已覆盖。 |
| `app-residual-completion.mjs` | closeProjectPanelClearsConfirmationBeforeFocus | project | [SC-PROJECT-03](../../../../scripts/tests/ui/project/project.test.mjs)<br>[SC-PROJECT-04](../../../../scripts/tests/ui/project/project.test.mjs) | 保留内部断言：原例注入focus:false与隐藏回调，精确hide/remove/batch/focus顺序无用户入口。 |
| `app-rules-completion.mjs` | queueAndRecordSearchRetainTotals | tasks | [SC-DISPATCH-05](../../../../scripts/tests/ui/tasks/dispatch.test.mjs)<br>[SC-DISPATCH-06](../../../../scripts/tests/ui/tasks/dispatch.test.mjs) | 保留内部断言：原例手写队列A/B/C与runsTotal=7、但仅两条记录，精确recent/hidden/n返回字段保留。 |
| `app-rules-completion.mjs` | terminalRefineNeverShowsWaiting | tasks | [SC-TASK-03](../../../../scripts/tests/ui/tasks/tasks.test.mjs) | 保留内部断言：原例直接塞旧串行current对象与finished/aborted状态，现版本服务端不生成该旧协议组合。 |
| `app-rules-completion.mjs` | attributionExcludesCommittedPaths | tasks | [SC-CONFIRM-07](../../../../scripts/tests/ui/tasks/confirms.test.mjs) | 保留内部断言：原例用own/external/committed的人工文件矩阵和Map断言归属；真实差异成功被Mock未实现git ls-files限制，保留原覆盖。 |
| `application-composition.mjs` | assemblyIsLazyAndStatefulDomainsAreStable | shared | — | 保留原测试：工厂装配契约：直接检查延迟初始化、domain对象身份与依赖注入回调，真实页面无法选择装配形态；页面业务行为另在对应模块覆盖。 |
| `application-composition.mjs` | searchUsesRealDomainAndCurrentInput | shared | — | 保留原测试：工厂装配契约：直接检查延迟初始化、domain对象身份与依赖注入回调，真实页面无法选择装配形态；页面业务行为另在对应模块覆盖。 |
| `application-composition.mjs` | creationUsesOneFactoryAndFreezesRequestProject | shared | — | 保留原测试：工厂装配契约：直接检查延迟初始化、domain对象身份与依赖注入回调，真实页面无法选择装配形态；页面业务行为另在对应模块覆盖。 |
| `application-composition.mjs` | pollingUsesExplicitDependenciesWithoutViewGlobals | shared | — | 保留原测试：工厂装配契约：直接检查延迟初始化、domain对象身份与依赖注入回调，真实页面无法选择装配形态；页面业务行为另在对应模块覆盖。 |
| `application-testing-wiring.mjs` | testingDomainAdapterWiresEvidence | requirements | — | 保留原测试：testing适配器存在但app.js activateDrawerTab对cases/coverage只渲染「尚未创建」，没有接入结构化测试证据渲染入口。 |
| `banner-stack.mjs` | B1 层栈状态机：openLayer 追加/截断，truncateTo 回跳，均纯函数不改动原栈 | files | — | 保留原测试：文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| `banner-stack.mjs` | B2 面包屑派生：crumbOf 逐段产出，首段为根；DEFAULT_PATH 保持 agent-team-board/data | files | — | 保留原测试：文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| `batch-flow.mjs` | devBatchLifecycle | tasks | [SC-TASK-04](../../../../scripts/tests/ui/tasks/tasks.test.mjs)<br>[SC-TASK-07](../../../../scripts/tests/ui/tasks/tasks.test.mjs) | 保留内部断言：原例还直接断言batchSig归零、接口包装返回对象与状态容器收敛；真实开发任务生命周期已覆盖。 |
| `batch-flow.mjs` | refineBatchLifecycle | tasks | [SC-TASK-02](../../../../scripts/tests/ui/tasks/tasks.test.mjs)<br>[SC-TASK-03](../../../../scripts/tests/ui/tasks/tasks.test.mjs) | 保留内部断言：原例还直接断言refine.sig与refresh返回对象，页面生命周期/提示词已覆盖。 |
| `batch-flow.mjs` | docsConverge | tasks | [SC-TASK-01](../../../../scripts/tests/ui/tasks/tasks.test.mjs) | 保留内部断言：原例不建文档任务，只检查summary/translate读接口空载荷与内部加载态；页面双空态已覆盖。 |
| `batch-refine.mjs` | batchLifecycle | tasks | [SC-TASK-04](../../../../scripts/tests/ui/tasks/tasks.test.mjs)<br>[SC-TASK-07](../../../../scripts/tests/ui/tasks/tasks.test.mjs) | 保留内部断言：原例直接调用开发数据层，检查对象引用、sig和返回值；真实建轮及暂停恢复/终止已覆盖。 |
| `batch-refine.mjs` | refineLifecycle | tasks | [SC-TASK-02](../../../../scripts/tests/ui/tasks/tasks.test.mjs)<br>[SC-TASK-03](../../../../scripts/tests/ui/tasks/tasks.test.mjs)<br>[SC-TASK-05](../../../../scripts/tests/ui/tasks/tasks.test.mjs) | 保留内部断言：原例直接调用分析数据层及错误载荷包装；页面建轮、提示词与恢复行为已覆盖。 |
| `board-filter.mjs` | laneDeriveAndFilter | requirements | [SC-REQ-LIST-03](../../../../scripts/tests/ui/requirements/requirements-list.test.mjs) | 保留内部断言：原例人工拼装缺少持久化status的条目并直接读lane数组；六档真实页面另有黑盒。 |
| `board-filter.mjs` | laneCountsChips | requirements | [SC-REQ-LIST-03](../../../../scripts/tests/ui/requirements/requirements-list.test.mjs) | 保留内部断言：原例检查deriveLaneCounts/过滤器枚举返回结构；页面档位计数已覆盖。 |
| `board-filter.mjs` | setReqFilterValidation | requirements | [SC-REQ-BATCH-07](../../../../scripts/tests/ui/requirements/requirements-batch.test.mjs) | 保留内部断言：原例传不存在的all档位，真实页面未提供该按钮；合法切档另有黑盒。 |
| `board-filter.mjs` | reqSortKeys | requirements | [SC-REQ-LIST-04](../../../../scripts/tests/ui/requirements/requirements-list.test.mjs) | 保留内部断言：原例直接传bogus键与调用loadReqSort，非法select值不可由页面选择；合法记忆行为已覆盖。 |
| `board-snapshot.mjs` | snapshotSchemaAndRoundTrip | shared | [SC-REQ-DETAIL-07](../../../../scripts/tests/ui/requirements/requirements-detail.test.mjs)<br>[SC-DISPATCH-01](../../../../scripts/tests/ui/tasks/dispatch.test.mjs) | 保留内部断言：原例构造包含隐藏files/oncall/marketing/release桥的完整schema与无项目参数；可见浏览恢复已覆盖，隐藏schema字段保留。 |
| `board-snapshot.mjs` | snapshotVersionFallback | project | [SC-PROJECT-05](../../../../scripts/tests/ui/project/project.test.mjs) | 保留内部断言：原例直接给readViewSnapshot传空项目和写非法版本；页面旧深链回落另有黑盒。 |
| `board-sort.mjs` | sortKeysResolveOnServer | requirements | [SC-REQ-LIST-04](../../../../scripts/tests/ui/requirements/requirements-list.test.mjs) | 保留内部断言：原例直接调用五档排序数据层，并检查HTTP包装返回；页面排序记忆已覆盖。 |
| `board-sort.mjs` | bogusKeyKeepsLandedOrderAndSwitchTriggersRerender | requirements | [SC-REQ-LIST-04](../../../../scripts/tests/ui/requirements/requirements-list.test.mjs) | 保留内部断言：原例手工传bogus键与回调对象，页面select没有非法键；原非法回退契约保留。 |
| `board.mjs` | boardStartsEmptyViaAction | requirements | [SC-REQ-LIST-01](../../../../scripts/tests/ui/requirements/requirements-list.test.mjs) | 保留内部断言：原例还比较board对象身份、签名排除generatedAt、精确render/onNewItem次数和changed布尔；页面空列表/在线标记已覆盖，内部签名契约保留。 |
| `build-boundary-completion.mjs` | buildDialogOwnershipAndUnsavedGuard | build | [SC-BUILD-DOC-04](../../../../scripts/tests/ui/build/build-docs.test.mjs)<br>[SC-BUILD-DOC-05](../../../../scripts/tests/ui/build/build-docs.test.mjs) | 保留内部断言：原例直接构造pf/editWrap并断言忙态/null返回和适配回调顺序；页面未保存保护已覆盖。 |
| `build-boundary-completion.mjs` | buildVersionAndReviewModels | build | [SC-BUILD-EDIT-01](../../../../scripts/tests/ui/build/build-edit.test.mjs)<br>[SC-BUILD-DOC-01](../../../../scripts/tests/ui/build/build-docs.test.mjs) | 保留内部断言：原例手工构造review/editor模型与缺失字段，页面只读审查与版本表单已覆盖。 |
| `build-boundary-completion.mjs` | documentButtonsUseActionRules | build | [SC-BUILD-DOC-01](../../../../scripts/tests/ui/build/build-docs.test.mjs)<br>[SC-BUILD-DOC-04](../../../../scripts/tests/ui/build/build-docs.test.mjs) | 保留内部断言：原例直接枚举审查阶段并读button model布尔字段；页面可见入口已覆盖。 |
| `build-boundary-completion.mjs` | publishAndBetaRulesUseDomainModels | build | [SC-BUILD-PUBLISH-01](../../../../scripts/tests/ui/build/build-publish.test.mjs)<br>[SC-BUILD-PUBLISH-04](../../../../scripts/tests/ui/build/build-publish.test.mjs) | 保留内部断言：原例还枚举beta内部状态与发布模型字段；beta仅特定App Store配置可生成且无真实ASC环境，保留模型断言。 |
| `build-boundary-completion.mjs` | buildSessionCopySingleFlight | build | [SC-BUILD-ANSWER-01](../../../../scripts/tests/ui/build/build-answer.test.mjs) | 保留内部断言：原例注入copy回调延迟并检查内部singleFlight返回值，页面真实复制提示词已覆盖。 |
| `build-boundary-completion.mjs` | mergeScopeKeepsClassificationAndDeduplication | build | [SC-BUILD-FLOW-07](../../../../scripts/tests/ui/build/build-workflows.test.mjs)<br>[SC-BUILD-FLOW-08](../../../../scripts/tests/ui/build/build-workflows.test.mjs) | 保留内部断言：原例直接输入重复/未归属commit的人工scope对象；页面整组真实提交关联已覆盖。 |
| `build-boundary-completion.mjs` | releaseEntryWaitsForActualRead | build | [SC-BUILD-FLOW-06](../../../../scripts/tests/ui/build/build-workflows.test.mjs) | 保留内部断言：原例直接控制load Promise与读取次数，页面初次失败/重试已覆盖，内部精确返回时序保留。 |
| `build-doc-rules-migration.mjs` | req-20260922-003 L4-4 | build | [SC-BUILD-DOC-02](../../../../scripts/tests/ui/build/build-docs.test.mjs)<br>[SC-BUILD-DOC-03](../../../../scripts/tests/ui/build/build-docs.test.mjs) | 保留内部断言：原例还验证20份上限等纯解析器矩阵与key返回值；页面常规校验已覆盖，内部返回字段与极限矩阵保留。 |
| `build-doc-rules-migration.mjs` | bug-20260922-002 L4-1 | build | [SC-BUILD-DOC-03](../../../../scripts/tests/ui/build/build-docs.test.mjs) | 保留内部断言：原例调用docFilesOf/customDocKeyOfFile读取对象custom/lang/null，页面语言展开移除已覆盖。 |
| `build-doc-rules-migration.mjs` | req-20260924-004 L4-1 | build | [SC-BUILD-DOC-09](../../../../scripts/tests/ui/build/build-docs.test.mjs) | 保留内部断言：原例直接给splitProofreadIssues传null及多种分隔串；页面无null文本输入，保留纯解析矩阵。 |
| `build-doc-rules-migration.mjs` | req-20260924-004 L4-2 | build | [SC-BUILD-DOC-09](../../../../scripts/tests/ui/build/build-docs.test.mjs) | 保留内部断言：原例对parseIssueLineNo枚举第N行、L9、无行号等纯函数返回数值/null；页面没有直接调用此函数的控件。 |
| `build-doc-rules-migration.mjs` | req-20260924-006 L4-1 | build | [SC-BUILD-DOC-09](../../../../scripts/tests/ui/build/build-docs.test.mjs)<br>[SC-BUILD-DOC-10](../../../../scripts/tests/ui/build/build-docs.test.mjs) | 保留内部断言：原例直接解析删除型/无意义替换等字符串矩阵并读取applicable/before/after；保留纯解析契约。 |
| `build-doc-rules-migration.mjs` | req-20260924-006 L4-2 | build | [SC-BUILD-DOC-09](../../../../scripts/tests/ui/build/build-docs.test.mjs)<br>[SC-BUILD-DOC-10](../../../../scripts/tests/ui/build/build-docs.test.mjs) | 保留内部断言：原例对待确认/链接/错别字/语法/行文规范直接读分类返回字符串，页面无法单独调用分类函数，保留原矩阵。 |
| `build-doc-rules-migration.mjs` | req-20260924-006 L4-3 | build | [SC-BUILD-DOC-09](../../../../scripts/tests/ui/build/build-docs.test.mjs) | 保留内部断言：原例对源码行/无行号/找不到原文/空before直接调用applyChkSuggestion，保留stale/content/error和原串不变的纯函数矩阵。 |
| `build-doc-rules-migration.mjs` | req-20260924-006 L4-4 | build | [SC-BUILD-DOC-09](../../../../scripts/tests/ui/build/build-docs.test.mjs) | 保留内部断言：原例直接构造done/running/failed/空run与decisions Map读待处理总数，内部计数和null容错保留；页面真实决断已覆盖。 |
| `build-doc-rules-migration.mjs` | bug-20260925-002 L4-1 | build | [SC-BUILD-DOC-09](../../../../scripts/tests/ui/build/build-docs.test.mjs) | 保留内部断言：原例直接合并服务端与本地决断Map，含换run丢旧键与空run清空；页面不开放这些内存Map输入，保留纯函数断言。 |
| `build-doc-rules-migration.mjs` | bug-20260925-002 L4-2 | build | [SC-BUILD-DOC-10](../../../../scripts/tests/ui/build/build-docs.test.mjs) | 保留内部断言：原例直接枚举行号越界/无行号/删除型等输入读alreadyApplied布尔，页面过期建议不覆盖人工修订已覆盖。 |
| `build-edit-migration.mjs` | editorOpeningAndValidation | build | [SC-BUILD-EDIT-01](../../../../scripts/tests/ui/build/build-edit.test.mjs)<br>[SC-BUILD-EDIT-02](../../../../scripts/tests/ui/build/build-edit.test.mjs) | 保留内部断言：原例直接检查planEdit对象、toast与null输入；页面编辑/取消/校验已覆盖，BUG-20261025-003保持红。 |
| `build-edit-migration.mjs` | invalidEditorInputDoesNotSave | build | [SC-BUILD-EDIT-02](../../../../scripts/tests/ui/build/build-edit.test.mjs) | 保留内部断言：原例直接传undefined/null/对象等不经表单的submitPlanEdit参数；页面表单校验正确期望保持红。 |
| `build-edit-migration.mjs` | editorSavesBothFieldsAndRefreshes | build | [SC-BUILD-EDIT-03](../../../../scripts/tests/ui/build/build-edit.test.mjs) | 保留内部断言：原例直接读取planEdit释放与refresh回调次数；页面保存持久化正确期望保持红，BUG-20261025-003。 |
| `build-edit-migration.mjs` | editorConflictPreservesDraftAndRetry | build | [SC-BUILD-EDIT-04](../../../../scripts/tests/ui/build/build-edit.test.mjs) | 保留内部断言：原例断言内部edit.error与refresh调用计数；页面冲突重试正确期望保持红，BUG-20261025-003。 |
| `build-edit-migration.mjs` | editorInFlightBlocksSecondSave | build | [SC-BUILD-EDIT-03](../../../../scripts/tests/ui/build/build-edit.test.mjs) | 保留内部断言：当前保存按钮把MouseEvent当输入导致发送前失败，无法从页面到达在途保存；原singleFlight内部测试保留，BUG-20261025-003。 |
| `build-edit-migration.mjs` | cancelAndSelectionDiscardEditorWithoutSave | build | [SC-BUILD-EDIT-01](../../../../scripts/tests/ui/build/build-edit.test.mjs)<br>[SC-BUILD-EDIT-05](../../../../scripts/tests/ui/build/build-edit.test.mjs) | 保留内部断言：原例还断言planEdit=null/undefined等内部对象差异，页面取消与切版本行为已覆盖。 |
| `build-edit-migration.mjs` | mergingVersionCannotOpenEditor | build | [SC-BUILD-EDIT-06](../../../../scripts/tests/ui/build/build-edit.test.mjs) | 保留内部断言：原例直接调用被禁用编辑入口并断言toast；页面禁用按钮不能点击，合法观察已覆盖。 |
| `build-edit-migration.mjs` | backgroundRefreshKeepsUnsavedEditor | build | [SC-BUILD-EDIT-03](../../../../scripts/tests/ui/build/build-edit.test.mjs) | 保留内部断言：保存接线BUG-20261025-003阻止业务保存路径；原例还直接触发后台refresh与对象身份比较，保留覆盖。 |
| `build-edit-migration.mjs` | answerParsingProducesEditableDraft | build | [SC-BUILD-ANSWER-01](../../../../scripts/tests/ui/build/build-answer.test.mjs) | 保留内部断言：原例直接断言answer.parsed内部结构；页面解析预览已覆盖。 |
| `build-edit-migration.mjs` | answerAppliesEditedAndUneditedValues | build | [SC-BUILD-ANSWER-04](../../../../scripts/tests/ui/build/build-answer.test.mjs) | 保留内部断言：原例直接传入微调/未微调对象并断言refresh，页面应用正确期望保持红，BUG-20261025-003。 |
| `build-edit-migration.mjs` | emptyAnswerNameDoesNotSave | build | [SC-BUILD-ANSWER-03](../../../../scripts/tests/ui/build/build-answer.test.mjs) | 保留内部断言：原例直接更改answer对象空名并检查内部字段；页面空名拒绝已覆盖。 |
| `build-edit-migration.mjs` | reparseOverwritesDraftAndFailurePreservesRawAnswer | build | [SC-BUILD-ANSWER-02](../../../../scripts/tests/ui/build/build-answer.test.mjs) | 保留内部断言：原例直接调用parse并检查内部parsed.raw引用；页面重解析与非法回答保留已覆盖。 |
| `build-edit-migration.mjs` | answerFailurePreservesEditsAndRetries | build | [SC-BUILD-ANSWER-04](../../../../scripts/tests/ui/build/build-answer.test.mjs) | 保留内部断言：应用按钮接线BUG-20261025-003阻止到达后端失败与重试；原内部覆盖保留。 |
| `build-edit-migration.mjs` | answerApplyAndParseAreSingleFlight | build | [SC-BUILD-ANSWER-04](../../../../scripts/tests/ui/build/build-answer.test.mjs) | 保留内部断言：应用按钮接线BUG-20261025-003阻止在途应用路径；原例还直接反复调用内部解析/应用函数验证singleFlight。 |
| `build-edit-migration.mjs` | refreshDoesNotLoseEditedAnswer | build | [SC-BUILD-ANSWER-02](../../../../scripts/tests/ui/build/build-answer.test.mjs) | 保留内部断言：原例直接触发后台refresh并比较answer对象，页面无手动后台refresh控件；保留内部生命周期断言。 |
| `build-lifecycle-completion.mjs` | restoredLegacyStepAndMissingVersionConverge | build | [SC-BUILD-FLOW-06](../../../../scripts/tests/ui/build/build-workflows.test.mjs) | 保留内部断言：原例直接传已退役link步骤与不存在版本ID至reconcile，内部返回/适配调用顺序无页面入口。 |
| `build-lifecycle-completion.mjs` | repeatedLifecycleReconcileDoesNotDuplicateReadOrPoll | build | [SC-BUILD-FLOW-06](../../../../scripts/tests/ui/build/build-workflows.test.mjs) | 保留内部断言：原例重复调用生命周期协调器，断言轮询timer身份/精确读取次数；页面只能观察最终呈现。 |
| `build-publish-migration.mjs` | mergedVersionChecksThenWaitsForExplicitConfirmation | build | [SC-BUILD-PUBLISH-01](../../../../scripts/tests/ui/build/build-publish.test.mjs) | 保留内部断言：原例直接断言releaseFlow.phase/fingerprint/null与state.step，页面检查/计划token/确认/落盘已覆盖，私有状态断言保留。 |
| `build-publish-migration.mjs` | checkFailureNeverReadsPlanOrStartsAndRetryChecksAgain | build | [SC-BUILD-PUBLISH-02](../../../../scripts/tests/ui/build/build-publish.test.mjs) | 保留内部断言：原例在失败态直接调用doPublishConfirm（页面不渲染该按钮），失败守卫的额外内部路径保留。 |
| `build-publish-migration.mjs` | unmergedAndPublishedVersionsNeverCreatePublishRun | build | [SC-BUILD-PUBLISH-04](../../../../scripts/tests/ui/build/build-publish.test.mjs) | 保留内部断言：原例对已禁用入口直接调用action并检查toast，页面只能验证disabled，原守卫返回行为保留。 |
| `build-publish-migration.mjs` | busyCheckCannotCloseOrCreateDuplicateFlow | build | [SC-BUILD-PUBLISH-03](../../../../scripts/tests/ui/build/build-publish.test.mjs) | 保留内部断言：原例在busy时直接调用关闭/检查函数，页面按钮禁用无法发出同种调用；真实在途控件保护已覆盖。 |
| `build-workflows-migration.mjs` | candidateEligibilityAndAllSelection | build | [SC-BUILD-FLOW-01](../../../../scripts/tests/ui/build/build-workflows.test.mjs) | 保留内部断言：原例还直接断言picked Set与totalDone字段；页面候选资格/全选全不选已覆盖。 |
| `build-workflows-migration.mjs` | addCandidatesExcludeEveryVersionOccupancy | build | [SC-BUILD-FLOW-08](../../../../scripts/tests/ui/build/build-workflows.test.mjs) | 保留内部断言：原例直接断言addPanel.verId，页面跨版本排占与真实关联持久化已覆盖。 |
| `build-workflows-migration.mjs` | creationAssociatesWholeCommitGroup | build | [SC-BUILD-FLOW-03](../../../../scripts/tests/ui/build/build-workflows.test.mjs)<br>[SC-BUILD-FLOW-07](../../../../scripts/tests/ui/build/build-workflows.test.mjs) | 保留内部断言：原例直接断言createPanel=null和selVerId，页面创建与整组真实提交已覆盖。 |
| `build-workflows-migration.mjs` | emptySelectionDoesNotCreate | build | [SC-BUILD-FLOW-02](../../../../scripts/tests/ui/build/build-workflows.test.mjs) | 保留内部断言：原例直接传创建对象并检查createPanel.error；页面空选择拒绝已覆盖。 |
| `build-workflows-migration.mjs` | deleteVersionRefreshesSelectionAndEmptyState | build | [SC-BUILD-FLOW-04](../../../../scripts/tests/ui/build/build-workflows.test.mjs) | 保留内部断言：原例两次内部删除并检查selVerId/null与deleteBusy；页面取消/确认和文件删除已覆盖。 |
| `build-workflows-migration.mjs` | failedDeletionKeepsVersionAndAllowsRetry | build | [SC-BUILD-FLOW-05](../../../../scripts/tests/ui/build/build-workflows.test.mjs) | 保留内部断言：原例还断言toast适配参数与deleteBusy私有状态；页面失败重试已覆盖。 |
| `build-workflows-migration.mjs` | mergeFeedbackAndDuplicateGuard | build | [SC-BUILD-FLOW-10](../../../../scripts/tests/ui/build/build-workflows.test.mjs) | 保留内部断言：原例手动将mergeBusy设true再直接调用doMerge构造重复守卫；页面确认取消/错误重试已覆盖。 |
| `build-workflows-migration.mjs` | publishedVersionRejectsWrites | build | [SC-BUILD-PUBLISH-04](../../../../scripts/tests/ui/build/build-publish.test.mjs) | 保留内部断言：原例直接调用已锁定编辑/添加/AI入口且检查undefined，页面只读发布入口已覆盖。 |
| `build-workflows-migration.mjs` | logPagingFailureKeepsLoadedDataAndRetriesTarget | build | [SC-BUILD-LOG-01](../../../../scripts/tests/ui/build/build-log.test.mjs) | 保留内部断言：原例精确比较branchLog对象身份、logRetryTarget与logPhase，页面失败保留与重试offset已覆盖。 |
| `build-workflows-migration.mjs` | searchModesPreserveQueryAndPagination | build | [SC-BUILD-LOG-02](../../../../scripts/tests/ui/build/build-log.test.mjs) | 保留内部断言：原例直接调用数据层查询/翻页并检查内部query字段；页面模式与清除已覆盖。 |
| `build-workflows-migration.mjs` | branchChangeResetsSearchButPreservesMode | build | [SC-BUILD-LOG-03](../../../../scripts/tests/ui/build/build-log.test.mjs) | 保留内部断言：原例直接填logSelected/logPage=3并断言重置，页面切分支查询重置已覆盖。 |
| `build-workflows-migration.mjs` | creationIsSingleFlight | build | [SC-BUILD-FLOW-09](../../../../scripts/tests/ui/build/build-workflows.test.mjs) | 保留内部断言：原例在禁用期间直接再次调用submitCreate传不同对象，页面无法提交第二份表单；实际按钮防重已覆盖。 |
| `commands-boundary-completion.mjs` | commandSelectionAndInputOwnership | commands | [SC-CMD-01](../../../../scripts/tests/ui/commands/commands.test.mjs)<br>[SC-CMD-02](../../../../scripts/tests/ui/commands/commands.test.mjs) | 保留内部断言：原例直接操作参数模型并验证对象默认字段；页面目录选择、输入与预览已覆盖。 |
| `commands-boundary-completion.mjs` | commandListAndEligibilityModel | commands | [SC-CMD-01](../../../../scripts/tests/ui/commands/commands.test.mjs)<br>[SC-CMD-04](../../../../scripts/tests/ui/commands/commands.test.mjs)<br>[SC-CMD-09](../../../../scripts/tests/ui/commands/commands.test.mjs) | 保留内部断言：原例直接构造缺目录/CLI独占模型，页面目录错误/终端禁用已覆盖。 |
| `commands-boundary-completion.mjs` | initialStateDefaultsBelongToAction | commands | [SC-CMD-03](../../../../scripts/tests/ui/commands/commands.test.mjs) | 保留内部断言：原例直接调用命令工厂且断言初始内部对象，真实页面最近记录与输出已覆盖。 |
| `commands-migration.mjs` | reloadRestoresRecentAndItsArguments | commands | [SC-CMD-03](../../../../scripts/tests/ui/commands/commands.test.mjs) | 保留内部断言：原例替换factory后比较state.recent与state.draft对象，页面重载恢复参数已覆盖。 |
| `commands-migration.mjs` | recentStorageIsProjectScoped | commands | [SC-CMD-03](../../../../scripts/tests/ui/commands/commands.test.mjs)<br>[SC-CMD-10](../../../../scripts/tests/ui/commands/commands.test.mjs) | 保留内部断言：真实项目选择器切换与最近记录隔离已覆盖；原例另直接重建factory并检查存储键及内存recent对象，保留内部契约。 |
| `commands-migration.mjs` | unavailableStorageKeepsSessionButNotReload | commands | — | 保留原测试：原例注入localStorage.setItem/getItem抛错桩；正常真实浏览器存储不能从页面变成故障能力，继续保留会话降级测试。 |
| `commands-migration.mjs` | corruptStorageIsIgnored | commands | [SC-CMD-08](../../../../scripts/tests/ui/commands/commands.test.mjs) | 保留内部断言：原例还断言损坏存储恢复的内部recent数组为空，页面可见损坏容错已覆盖。 |
| `commands-migration.mjs` | sameCommandDeduplicatesAndFailuresDoNotEnterRecent | commands | [SC-CMD-07](../../../../scripts/tests/ui/commands/commands.test.mjs) | 保留内部断言：原例直接断言recent对象及顺序，页面同命令去重/失败不入最近已覆盖。 |
| `commands-migration.mjs` | requiredArgumentsDoNotRunAndPreviewMatchesPayload | commands | [SC-CMD-02](../../../../scripts/tests/ui/commands/commands.test.mjs) | 保留内部断言：原例直接submit带空参数对象，页面参数必填/预览载荷已覆盖。 |
| `commands-migration.mjs` | dangerousCommandRequiresExplicitConfirmation | commands | [SC-CMD-06](../../../../scripts/tests/ui/commands/commands.test.mjs) | 保留内部断言：原例注入确认回调的布尔结果并计数；页面取消/明确确认已覆盖。 |
| `commands-migration.mjs` | lostExecutionRecordIsUnknownRatherThanSuccess | commands | [SC-CMD-05](../../../../scripts/tests/ui/commands/commands.test.mjs) | 保留内部断言：原例手改jobId进入未登记执行，页面执行记录丢失使用真实失败边界已覆盖。 |
| `confirm-lifecycle-migration.mjs` | stopPredicateEndsObservationAfterExactlyOneRead | tasks | — | 保留原测试：原例注入watchConfirmTask stop谓词并断言只读一次，页面不提供可替换谓词。 |
| `confirm-lifecycle-migration.mjs` | defaultObserverReturnsTerminalTask | tasks | — | 保留原测试：原例省略observer回调直接调用watchConfirmTask并读取返回task，页面通过默认观察器呈现，精确Promise返回值保留。 |
| `confirm-lifecycle-migration.mjs` | closingDuringRealTaskReadDoesNotPublishLateSuccess | tasks | [SC-CONFIRM-10](../../../../scripts/tests/ui/tasks/confirms.test.mjs) | 保留内部断言：原例手动递增confirmSide.seq并记录全局refresh次数；真实关闭重开旧草稿隔离已覆盖，任务观察器内部回调仍保留。 |
| `confirm-lifecycle-migration.mjs` | actualSixtySecondTimeoutReleasesBusyAndMakesRetryPossible | tasks | [SC-CONFIRM-11](../../../../scripts/tests/ui/tasks/confirms.test.mjs) | 保留内部断言：原例推进VM伪时钟59999/1毫秒并断言Signal身份，浏览器真实60秒超时另有黑盒，内部精确时钟契约保留。 |
| `confirm-lifecycle-migration.mjs` | oldDraftCompletionDoesNotReleaseNewPanelBusy | tasks | [SC-CONFIRM-10](../../../../scripts/tests/ui/tasks/confirms.test.mjs) | 保留内部断言：原例直接替换面板seq/busy，真实关闭重开双请求闸门已覆盖；原内部消息回调计数保留。 |
| `confirm-lifecycle-migration.mjs` | fileAttributionRequiresEveryUndeterminedPathAndSendsOnlyIncludedOnes | tasks | [SC-CONFIRM-07](../../../../scripts/tests/ui/tasks/confirms.test.mjs) | 保留内部断言：原例注入人工path归属Map及needsReverify；真实差异路径受Mock git ls-files未声明限制，原归属守卫保留。 |
| `confirm-lifecycle-migration.mjs` | analysisSavesAnswersThenConfirmsAndCopiesResumeOnce | tasks | [SC-CONFIRM-05](../../../../scripts/tests/ui/tasks/confirms.test.mjs) | 保留内部断言：原例直接检查refine-store phase与copy回调次数，页面保存→确认→提示词复用已覆盖。 |
| `confirms-completion.mjs` | latePromptCannotCopyOrMutateNewProject | tasks | [SC-CONFIRM-05](../../../../scripts/tests/ui/tasks/confirms.test.mjs)<br>[SC-CONFIRM-10](../../../../scripts/tests/ui/tasks/confirms.test.mjs) | 保留内部断言：原例在fetch期间手动改project与resume Map，精确复制回调隔离不由页面开放。 |
| `confirms-completion.mjs` | keepRetainsQueueAndSendsOnlyNote | tasks | [SC-CONFIRM-03](../../../../scripts/tests/ui/tasks/confirms.test.mjs) | 保留内部断言：原例直接断言队列内部对象身份与note，页面暂存备注不保存答案已覆盖。 |
| `confirms-completion.mjs` | resumePromptCopiesSameFetchedTextAndRecopyDoesNotRequest | tasks | [SC-CONFIRM-05](../../../../scripts/tests/ui/tasks/confirms.test.mjs) | 保留内部断言：原例注入copy回调并比较原文/次数，页面真实剪贴板与无额外重读已覆盖。 |
| `confirms-completion.mjs` | resumeFetchSingleFlightAndEmptyPromptNeverCopies | tasks | [SC-CONFIRM-05](../../../../scripts/tests/ui/tasks/confirms.test.mjs) | 保留内部断言：原例注入空prompt成功数据或直接写resume Map构造busy，真实后端不产该合法任务的空prompt，保留内部退化断言。 |
| `confirms-flow.mjs` | listConvergeAndGuard | tasks | [SC-CONFIRM-01](../../../../scripts/tests/ui/tasks/confirms.test.mjs)<br>[SC-CONFIRM-09](../../../../scripts/tests/ui/tasks/confirms.test.mjs) | 保留内部断言：原例还直接测试无project/关闭任务面板时调用list与busy字段；页面清单/详情错误已覆盖。 |
| `confirms-flow.mjs` | detailAnswerKeep | tasks | [SC-CONFIRM-02](../../../../scripts/tests/ui/tasks/confirms.test.mjs)<br>[SC-CONFIRM-03](../../../../scripts/tests/ui/tasks/confirms.test.mjs) | 保留内部断言：原例直接断言data对象/回调，页面作答保存与暂存已覆盖。 |
| `confirms-flow.mjs` | classifyReason | tasks | [SC-CONFIRM-01](../../../../scripts/tests/ui/tasks/confirms.test.mjs) | 保留内部断言：原例对reason/error完整输出纯函数做人工字符串分类，精确返回结构保留。 |
| `confirms-verify.mjs` | verifyTaskRefreshesFingerprint | tasks | — | 保留原测试：开发确认核验会启动真实npm test/提交异步子任务，当前Mock进程边界不能执行该项目测试脚本及git ls-files -- <path>；保留原核验、指纹、成功提交与失败回归。 |
| `confirms-verify.mjs` | continueWithoutFingerprintRejected | tasks | — | 保留原测试：开发确认核验会启动真实npm test/提交异步子任务，当前Mock进程边界不能执行该项目测试脚本及git ls-files -- <path>；保留原核验、指纹、成功提交与失败回归。 |
| `confirms-verify.mjs` | continueCommitsAndResolves | tasks | — | 保留原测试：开发确认核验会启动真实npm test/提交异步子任务，当前Mock进程边界不能执行该项目测试脚本及git ls-files -- <path>；保留原核验、指纹、成功提交与失败回归。 |
| `confirms-verify.mjs` | continueFailsWhenNpmTestFails | tasks | — | 保留原测试：开发确认核验会启动真实npm test/提交异步子任务，当前Mock进程边界不能执行该项目测试脚本及git ls-files -- <path>；保留原核验、指纹、成功提交与失败回归。 |
| `create-accept.mjs` | createAndAccept | requirements | [SC-REQ-LIFE-02](../../../../scripts/tests/ui/requirements/requirements-lifecycle.test.mjs) | 已替换，旧文件删除 |
| `create-attachment.mjs` | createWithAttachment | requirements | [SC-REQ-CREATE-10](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs) | 保留内部断言：原例直接读取loadItemAttachment返回的二进制包装对象；页面上传、归档与预览已覆盖，精确返回契约保留。 |
| `create-bug.mjs` | createBugIndependent | requirements | [SC-REQ-LIFE-04](../../../../scripts/tests/ui/requirements/requirements-lifecycle.test.mjs)<br>[SC-REQ-CREATE-05](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs) | 保留内部断言：原例额外向create传已退役req/parent参数验证忽略；页面不再提供关联需求参数。 |
| `create-requirement.mjs` | boardStartsEmpty | requirements | [SC-REQ-LIST-01](../../../../scripts/tests/ui/requirements/requirements-list.test.mjs) | 已替换，旧文件删除 |
| `create-requirement.mjs` | createRequirementEndToEnd | requirements | [SC-REQ-LIFE-01](../../../../scripts/tests/ui/requirements/requirements-lifecycle.test.mjs) | 已替换，旧文件删除 |
| `create-validation.mjs` | createValidationMatrix | requirements | [SC-REQ-CREATE-02](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs)<br>[SC-REQ-CREATE-09](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs) | 保留内部断言：原例额外直接传非法type、非字符串title和非法base64等无法由真实表单/FileReader生成的参数矩阵。 |
| `delete-requirement.mjs` | deleteSubmittedRequirement | requirements | [SC-REQ-EDIT-08](../../../../scripts/tests/ui/requirements/requirements-edit.test.mjs)<br>[SC-REQ-LIFE-04](../../../../scripts/tests/ui/requirements/requirements-lifecycle.test.mjs) | 保留内部断言：原例直接断言delete返回包装对象和动作层loadBoard结果；页面删除持久化与编号不回退已覆盖。 |
| `delete-requirement.mjs` | deleteGuardRejectsNonSubmittedAndUnknown | requirements | [SC-REQ-EDIT-10](../../../../scripts/tests/ui/requirements/requirements-edit.test.mjs) | 保留内部断言：原例直接删除已接受和不存在单号，页面无相应删除按钮，原API/action守卫保留。 |
| `diff-view-rules.mjs` | T1 解析 unified diff：行分类与旧/新行号与 git 原文一致（含注记行不计行号） | tasks | — | 保留原测试：差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| `diff-view-rules.mjs` | T1b 计数缺省 hunk 头（@@ -1 +1 @@）按 1 行消费推进 | tasks | — | 保留原测试：差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| `diff-view-rules.mjs` | T2 长段上下文默认折叠（≥8 收中段、头尾各留 3）；短段不折叠；展开后就地展开且不影响其他段 | tasks | — | 保留原测试：差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| `diff-view-rules.mjs` | T3 未跟踪新文件：整文件按新增行呈现，头部标注「（新文件，未纳入版本控制）」 | tasks | — | 保留原测试：差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| `diff-view-rules.mjs` | T4 统一视图：四类行样式类可区分、行首标记保留、行号列呈现、内容置于 CODE 且转义 | tasks | — | 保留原测试：差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| `diff-view-rules.mjs` | T5 并排视图：成对删除/新增行左右对齐同一行，未配对行单侧呈现，两栏行号正确 | tasks | — | 保留原测试：差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| `diff-view-rules.mjs` | T6a 成对行字符级高亮：公共前后缀外的中段标注；纯增删/一致行不高亮 | tasks | — | 保留原测试：差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| `diff-view-rules.mjs` | T6b 渲染含 dv-ch 片段；上下文行无 dv-ch | tasks | — | 保留原测试：差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| `diff-view-rules.mjs` | T7a 挂载：空差异显示「（与 HEAD 一致：无差异——可能已补交入库）」；正常差异渲染标题与切换 | tasks | — | 保留原测试：差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| `diff-view-rules.mjs` | T7b 视图切换：保持展开状态与滚动位置不丢失 | tasks | — | 保留原测试：差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| `diff-view-rules.mjs` | T7c 切换文件：折叠状态按文件重置，视图偏好保留 | tasks | — | 保留原测试：差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| `diff-view-rules.mjs` | T8 i18n：新增文案中英文同步、无键值冲突；diff-view.js 中文片段全覆盖；现有键沿用 | tasks | — | 保留原测试：差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| `diff-view-rules.mjs` | T9 接线：index.html 先于 app.js 加载 diff-view.js；app.js 成功路径挂载 ATBDiffView（缺库回退）；服务端无行为变更 | tasks | — | 保留原测试：差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| `diff-view-rules.mjs` | T10 深浅色两套 dv-* 配色；长行横向滚动不换行 | tasks | — | 保留原测试：差异组件原例混合纯diff解析、人工DOM挂载、CSS/i18n/加载次序源码契约；真实确认差异入口已新增SC-CONFIRM-08，但成功读取被Mock未实现git ls-files -- <path>阻塞，原14个场景保留。 |
| `discussion-workflows-migration.mjs` | draftOverridesPreserveFieldsAndSkipUnselectedOrInvalid | discussion | — | 保留原测试：讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| `discussion-workflows-migration.mjs` | emptySelectionAndInvalidDraftNeverWrite | discussion | — | 保留原测试：讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| `discussion-workflows-migration.mjs` | partialCreateRetriesOnlyFailedDraftAndSingleFlight | discussion | — | 保留原测试：讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| `discussion-workflows-migration.mjs` | organizeOnlyOpensPromptAndDoesNotTerminateDiscussion | discussion | — | 保留原测试：讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| `discussion-workflows-migration.mjs` | archiveResumeFollowsFilterAndKeepsPublishedOutcomes | discussion | — | 保留原测试：讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| `discussion-workflows-migration.mjs` | rereadRefreshesDetailAndRequestFailureIsRetryable | discussion | — | 保留原测试：讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| `discussion-workflows-migration.mjs` | editingRefreshesOnlyListAndDefersDetail | discussion | — | 保留原测试：讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| `discussion-workflows-migration.mjs` | lateDetailCannotReplaceAnotherSelection | discussion | — | 保留原测试：讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| `discussion-workflows-migration.mjs` | searchReportsTotalAndCurrentFilterWithoutNetwork | discussion | — | 保留原测试：讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| `dispatch-flow.mjs` | dispatchDataConvergence | tasks | [SC-DISPATCH-01](../../../../scripts/tests/ui/tasks/dispatch.test.mjs)<br>[SC-DISPATCH-02](../../../../scripts/tests/ui/tasks/dispatch.test.mjs) | 保留内部断言：原例直接检查changed/sig与render回调次数，页面配置读写已覆盖。 |
| `dispatch-flow.mjs` | dispatchPendingConvergence | tasks | [SC-DISPATCH-05](../../../../scripts/tests/ui/tasks/dispatch.test.mjs) | 保留内部断言：原例直接检查pending.byItem/sig及重复读取changed，页面待处理徽标和原因已覆盖。 |
| `dispatch-flow.mjs` | appendRunLogConvergence | tasks | [SC-DISPATCH-06](../../../../scripts/tests/ui/tasks/dispatch.test.mjs) | 保留内部断言：原例在详情关闭/错runId/EOF直接调用append验证skipped返回值，页面日志通道切换已覆盖。 |
| `dispatch-flow.mjs` | commitStatusConvergence | requirements | [SC-REQ-LIST-03](../../../../scripts/tests/ui/requirements/requirements-list.test.mjs) | 保留内部断言：原例人工开关drawer对象检查commitStatus Map与render次数，内部签名去重断言保留。 |
| `dispatch-flow.mjs` | workspaceAppsConvergence | requirements | [SC-REQ-TASK-02](../../../../scripts/tests/ui/requirements/requirements-tasks.test.mjs) | 保留内部断言：原例直接设置probing/loaded与force选项并注入错误项目，页面没有改写宿主探测缓存的入口。 |
| `dispatch-flow.mjs` | domainVocabsAndRules | shared | [SC-REQ-LIST-03](../../../../scripts/tests/ui/requirements/requirements-list.test.mjs)<br>[SC-DISPATCH-05](../../../../scripts/tests/ui/tasks/dispatch.test.mjs) | 保留内部断言：原例直接检查词表常量键、非法输入与基线Set只增不删，页面文案/徽标已覆盖。 |
| `doc-link-completion.mjs` | demoClassificationAndFailureFallback | requirements | [SC-REQ-DETAIL-10](../../../../scripts/tests/ui/requirements/requirements-detail.test.mjs) | 保留内部断言：原例直接传URL类型和openDemo回调失败值，页面真实相对演示链接已覆盖，纯分类/回退内部断言保留。 |
| `doc-link-completion.mjs` | relativeLinkRulesRetainOriginalBoundary | requirements | [SC-REQ-DETAIL-10](../../../../scripts/tests/ui/requirements/requirements-detail.test.mjs) | 保留内部断言：原例直接传空链接、协议、锚点等解析函数矩阵，精确返回值无独立页面输入控件。 |
| `drafts-completion.mjs` | marketingInputsOnlyChangeDraftAndDirty | marketing | — | 保留原测试：营销marketing隐藏，草稿dirty/表单内容不可由当前页面操作。 |
| `drafts-completion.mjs` | aiTypeChangeInvalidatesPreviousTaskAndLoadsCorrectInputs | marketing | — | 保留原测试：营销marketing隐藏，AI类型切换与前任务失效不可由当前页面操作。 |
| `drafts-completion.mjs` | discussionDraftIsScopedAndBusySelectionIsProtected | discussion | — | 保留原测试：讨论oncall隐藏，讨论草稿项目隔离与busy选择保护不可由当前页面操作。 |
| `edit-content.mjs` | editSubmittedContent | requirements | [SC-REQ-EDIT-03](../../../../scripts/tests/ui/requirements/requirements-edit.test.mjs)<br>[SC-REQ-EDIT-10](../../../../scripts/tests/ui/requirements/requirements-edit.test.mjs) | 保留内部断言：原例额外直接提交空对象/非法类型与非submitted条目，真实表单不会生成这些载荷。 |
| `files-cache-legacy.mjs` | legacyCacheRefresh | files | — | 保留原测试：文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| `files-completion.mjs` | layerStackTruncatesAndReusesCache | files | — | 保留原测试：文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| `files-completion.mjs` | refreshSingleFlightKeepsFailedLayerCache | files | — | 保留原测试：文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| `files-completion.mjs` | lateFileCannotReplaceLatestSelection | files | — | 保留原测试：文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| `files-completion.mjs` | imageUsesRawUrlWithoutTextRead | files | — | 保留原测试：文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| `form-search-migration.mjs` | targetAndTitleRejectBeforeWrite | shared | [SC-REQ-CREATE-02](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs)<br>[SC-PROJECT-08](../../../../scripts/tests/ui/project/project.test.mjs) | 保留内部断言：原例人工改projectsState error与无目标对象，页面标题校验/项目导入错误已覆盖，内部目标守卫保留。 |
| `form-search-migration.mjs` | newItemPayloadAndAcceptedMarker | requirements | [SC-REQ-CREATE-03](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs)<br>[SC-REQ-CREATE-04](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs) | 保留内部断言：原例额外直接检查lastSubmitAccepted标记及freeze project参数，页面创建与接受已覆盖。 |
| `form-search-migration.mjs` | discussionCreationUsesBackgroundAndRevealsPrompt | shared | — | 保留原测试：讨论oncall被HIDDEN_VIEWS隐藏，新建表单不再提供ask类型；原讨论创建与背景/提示词测试保留。 |
| `form-search-migration.mjs` | attachmentProbeNetworkFailureDoesNotDiscardInput | requirements | [SC-REQ-CREATE-11](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs) | 保留内部断言：原例直接注入probe回调并检查输入对象身份，页面附件能力错误草稿已覆盖。 |
| `form-search-migration.mjs` | newFormIsSingleFlightAndProjectBound | requirements | [SC-REQ-CREATE-07](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs) | 保留内部断言：原例中途直接改project字符串并重复调用submit传第二份对象；页面在途禁用已覆盖，内部跨项目归属保留。 |
| `form-search-migration.mjs` | creationFailureKeepsFormAndCanRetry | requirements | [SC-REQ-CREATE-06](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs) | 保留内部断言：原例直接读取busy/error字段，页面失败保留草稿并重试已覆盖。 |
| `form-search-migration.mjs` | searchLoadingErrorsAndRetryPreserveOldResults | requirements | [SC-REQ-LIST-07](../../../../scripts/tests/ui/requirements/requirements-list.test.mjs) | 保留内部断言：原例还精确比较搜索res对象身份与loading标志，页面错误保留/重试另有黑盒。 |
| `form-search-migration.mjs` | newerSearchWinsAgainstLateResponse | requirements | [SC-REQ-SEARCH-01](../../../../scripts/tests/ui/requirements/requirements-races.test.mjs) | 保留内部断言：原例以内部请求代号和state.search.resQ断言迟到，页面双闸门竞态另有黑盒。 |
| `form-search-migration.mjs` | clearSearchInvalidatesPendingResult | requirements | [SC-REQ-SEARCH-02](../../../../scripts/tests/ui/requirements/requirements-races.test.mjs) | 保留内部断言：原例以内部请求代号和state.search.res字段断言清空失效，页面清空竞态另有黑盒。 |
| `form-search-migration.mjs` | taskSearchDoesNotIssueSearchApi | tasks | [SC-TASK-06](../../../../scripts/tests/ui/tasks/tasks.test.mjs) | 保留内部断言：原例手工设置view=runs并调用runSearch，精确render/HTTP计数；页面任务搜索另有黑盒。 |
| `git-workflow.mjs` | initDevWorkflowLifecycle | setting | [SC-SETTING-09](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：原例直接调用initWorkflow/switchDev并读取内部data对象，页面Git初始化/切dev另有黑盒。 |
| `git-workflow.mjs` | itemStatusFromGitLog | setting | [SC-SETTING-09](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：原例直接调用Git索引状态函数检查人工commit标记与返回对象，页面分支状态已覆盖，提交索引数据层断言保留。 |
| `holds-completion.mjs` | answersSavedAsDraftWithoutResuming | requirements | [SC-REQ-HOLD-02](../../../../scripts/tests/ui/requirements/requirements-holds.test.mjs) | 保留内部断言：原例直接断言holdSide对象字段与无resume请求，页面保存草稿/重开已覆盖。 |
| `holds-completion.mjs` | emptyAnswersRejectAndFailurePreservesInput | requirements | [SC-REQ-HOLD-04](../../../../scripts/tests/ui/requirements/requirements-holds.test.mjs)<br>[SC-REQ-HOLD-06](../../../../scripts/tests/ui/requirements/requirements-holds.test.mjs) | 保留内部断言：原例直接传空回答对象并读seq/busy等内部字段，页面空白拒绝和失败草稿已覆盖。 |
| `holds-completion.mjs` | lateSaveCannotReleaseNewPanelBusy | requirements | [SC-REQ-HOLD-06](../../../../scripts/tests/ui/requirements/requirements-holds.test.mjs) | 保留内部断言：原例手动递增holdSide.seq与busy制造迟到，精确busy对象隔离保留。 |
| `holds-confirms.mjs` | holdAnswerResumeLifecycle | requirements | [SC-REQ-HOLD-01](../../../../scripts/tests/ui/requirements/requirements-holds.test.mjs)<br>[SC-REQ-HOLD-02](../../../../scripts/tests/ui/requirements/requirements-holds.test.mjs)<br>[SC-REQ-HOLD-03](../../../../scripts/tests/ui/requirements/requirements-holds.test.mjs) | 保留内部断言：原例直接读取hold-stores返回对象与内部缓存，页面时间线/答复/复工已覆盖。 |
| `holds-confirms.mjs` | holdCancelKeepsItemStatus | requirements | [SC-REQ-HOLD-07](../../../../scripts/tests/ui/requirements/requirements-holds.test.mjs) | 保留内部断言：原例直接调用取消hold action与断言返回载荷，页面未答决策取消/强制留痕已覆盖。 |
| `holds-confirms.mjs` | confirmsEmptyGuards | requirements | [SC-REQ-HOLD-08](../../../../scripts/tests/ui/requirements/requirements-holds.test.mjs) | 保留内部断言：原例无project和空confirms调用守卫，页面无项目时不提供对应操作，原返回值断言保留。 |
| `holds-flow.mjs` | refreshHoldListConvergence | requirements | [SC-REQ-HOLD-01](../../../../scripts/tests/ui/requirements/requirements-holds.test.mjs)<br>[SC-REQ-HOLD-08](../../../../scripts/tests/ui/requirements/requirements-holds.test.mjs) | 保留内部断言：原例直接检查Map缓存和加载态，页面聚合读取/失败重试已覆盖。 |
| `holds-flow.mjs` | timelineAndDetailLoad | requirements | [SC-REQ-HOLD-01](../../../../scripts/tests/ui/requirements/requirements-holds.test.mjs) | 保留内部断言：原例直接读取events Map及详情返回对象，页面时间线/详情已覆盖。 |
| `holds-flow.mjs` | saveAnswersAndResume | requirements | [SC-REQ-HOLD-02](../../../../scripts/tests/ui/requirements/requirements-holds.test.mjs)<br>[SC-REQ-HOLD-03](../../../../scripts/tests/ui/requirements/requirements-holds.test.mjs) | 保留内部断言：原例直接传答案对象并检查缓存失效，页面保存/复工落盘已覆盖。 |
| `holds-flow.mjs` | holdUnansweredCount | requirements | [SC-REQ-HOLD-01](../../../../scripts/tests/ui/requirements/requirements-holds.test.mjs) | 保留内部断言：原例直接人工造空回答Map检查unansweredCount字段，页面未答数量已覆盖。 |
| `init-project.mjs` | initUninitializedProject | project | [SC-PROJECT-01](../../../../scripts/tests/ui/project/project.test.mjs)<br>[SC-PROJECT-06](../../../../scripts/tests/ui/project/project.test.mjs) | 保留内部断言：原例直接调用init绕过解析→确认按钮，页面预检与确认文案回归保持正确期望（BUG-20261026-001）。 |
| `init-project.mjs` | initPathGuards | project | [SC-PROJECT-01](../../../../scripts/tests/ui/project/project.test.mjs)<br>[SC-PROJECT-08](../../../../scripts/tests/ui/project/project.test.mjs) | 保留内部断言：原例额外向动作层传非字符串/空项目参数，页面只有字符串输入。 |
| `input-rule-completion.mjs` | analysisAnswerMergeAndEmptyFiltering | tasks | [SC-CONFIRM-02](../../../../scripts/tests/ui/tasks/confirms.test.mjs)<br>[SC-CONFIRM-04](../../../../scripts/tests/ui/tasks/confirms.test.mjs) | 保留内部断言：原例直接给normalize传null/数组/多值Map与空字符串，真实表单只提供受控输入；选项文本合并已覆盖。 |
| `input-rule-completion.mjs` | holdAnswerTrimDoesNotSaveBlankRows | requirements | [SC-REQ-HOLD-02](../../../../scripts/tests/ui/requirements/requirements-holds.test.mjs)<br>[SC-REQ-HOLD-04](../../../../scripts/tests/ui/requirements/requirements-holds.test.mjs) | 保留内部断言：原例直接传不存在问题键和非字符串答案矩阵，页面仅渲染已登记问题。 |
| `input-rule-completion.mjs` | newItemInputNormalizationLivesInAction | requirements | [SC-REQ-CREATE-02](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs)<br>[SC-REQ-CREATE-03](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs) | 保留内部断言：原例直接传非法type/title对象，页面正常化和空白校验已覆盖。 |
| `input-rule-completion.mjs` | appCreationOwnsTargetEligibility | project | [SC-PROJECT-01](../../../../scripts/tests/ui/project/project.test.mjs)<br>[SC-PROJECT-07](../../../../scripts/tests/ui/project/project.test.mjs) | 保留内部断言：原例人工改project注册表状态并直接调用eligibility，页面目标可用性已覆盖。 |
| `input-rule-completion.mjs` | searchQueryNormalizationIsShared | shared | [SC-REQ-LIST-05](../../../../scripts/tests/ui/requirements/requirements-list.test.mjs)<br>[SC-TASK-06](../../../../scripts/tests/ui/tasks/tasks.test.mjs) | 保留内部断言：原例直接传null/undefined/数字等非文本查询参数，页面input只产字符串。 |
| `input-rule-completion.mjs` | refinementBadgeStatesAndLegacyFallback | requirements | [SC-REQ-TASK-01](../../../../scripts/tests/ui/requirements/requirements-tasks.test.mjs)<br>[SC-REQ-TASK-05](../../../../scripts/tests/ui/requirements/requirements-tasks.test.mjs) | 保留内部断言：原例直接构造旧refine字段与无状态对象，页面徽标和快捷入口已覆盖，旧字段解析保留。 |
| `invalid-transition.mjs` | invalidTransitionsRejected | requirements | [SC-REQ-FLOW-11](../../../../scripts/tests/ui/requirements/requirements-transitions.test.mjs)<br>[SC-REQ-EDIT-10](../../../../scripts/tests/ui/requirements/requirements-edit.test.mjs) | 保留内部断言：原例直接调用非法状态跳转/未知ID，页面不显示这些操作入口，保留服务端与action守卫。 |
| `items-business.mjs` | submitNewItemFlows | requirements | [SC-REQ-CREATE-03](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs)<br>[SC-REQ-CREATE-04](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs) | 保留内部断言：原例还直接调用旧action包装且读取submit标记、参数对象；真实创建/接受已覆盖。 |
| `items-business.mjs` | transitionAndUndoMap | requirements | [SC-REQ-FLOW-01](../../../../scripts/tests/ui/requirements/requirements-transitions.test.mjs)<br>[SC-REQ-FLOW-03](../../../../scripts/tests/ui/requirements/requirements-transitions.test.mjs)<br>[SC-REQ-FLOW-04](../../../../scripts/tests/ui/requirements/requirements-transitions.test.mjs)<br>[SC-REQ-FLOW-05](../../../../scripts/tests/ui/requirements/requirements-transitions.test.mjs) | 保留内部断言：原例直接枚举undo映射与undefined返回，页面接受/规划/驳回/移出及撤销已覆盖。 |
| `items-business.mjs` | batchTransitions | requirements | [SC-REQ-BATCH-02](../../../../scripts/tests/ui/requirements/requirements-batch.test.mjs)<br>[SC-REQ-BATCH-03](../../../../scripts/tests/ui/requirements/requirements-batch.test.mjs)<br>[SC-REQ-BATCH-06](../../../../scripts/tests/ui/requirements/requirements-batch.test.mjs) | 保留内部断言：原例直接检查汇总返回对象结构，页面批量成功/部分失败已覆盖。 |
| `items-business.mjs` | drawerLoadAndDelete | requirements | [SC-REQ-DETAIL-01](../../../../scripts/tests/ui/requirements/requirements-detail.test.mjs)<br>[SC-REQ-EDIT-08](../../../../scripts/tests/ui/requirements/requirements-edit.test.mjs) | 保留内部断言：原例直接检查drawer缓存对象和delete返回值，页面详情与删除已覆盖。 |
| `items-business.mjs` | batchEdgePaths | requirements | [SC-REQ-BATCH-07](../../../../scripts/tests/ui/requirements/requirements-batch.test.mjs)<br>[SC-REQ-BATCH-08](../../../../scripts/tests/ui/requirements/requirements-batch.test.mjs) | 保留内部断言：原例人工Set含未知ID并注入busy，页面不生成未知勾选ID，原边界返回值保留。 |
| `items-doc-link.mjs` | demoLinkForms | requirements | [SC-REQ-DETAIL-10](../../../../scripts/tests/ui/requirements/requirements-detail.test.mjs) | 保留内部断言：原例直接给demoLink传null和协议矩阵，页面真实相对链接已覆盖，纯解析返回值保留。 |
| `items-doc-link.mjs` | docImageForms | requirements | [SC-REQ-CREATE-10](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs) | 保留内部断言：原例直接给图片链接构造函数传不合法路径矩阵，页面上传/预览归档已覆盖。 |
| `items-doc-rules.mjs` | parseAndMatch | requirements | — | 保留原测试：文档解析/选区纯函数契约：直接传人工Markdown行、空容器与DOM选区对象并读取解析结果；页面复制引用另由SC-REQ-DETAIL-09覆盖，内部解析矩阵保留。 |
| `items-doc-rules.mjs` | selectionLines | requirements | — | 保留原测试：文档解析/选区纯函数契约：直接传人工Markdown行、空容器与DOM选区对象并读取解析结果；页面复制引用另由SC-REQ-DETAIL-09覆盖，内部解析矩阵保留。 |
| `items-doc-rules.mjs` | docRefBuilding | requirements | — | 保留原测试：文档解析/选区纯函数契约：直接传人工Markdown行、空容器与DOM选区对象并读取解析结果；页面复制引用另由SC-REQ-DETAIL-09覆盖，内部解析矩阵保留。 |
| `items-read-completion.mjs` | missingDescriptionCannotBecomeEditableEmptyDraft | requirements | [SC-REQ-EDIT-05](../../../../scripts/tests/ui/requirements/requirements-edit.test.mjs) | 保留内部断言：原例还断言fillEditForm回调未调用，页面缺描述节拒绝空表单已覆盖。 |
| `items-read-completion.mjs` | lateEditReadCannotFillReopenedPanel | requirements | [SC-REQ-SEARCH-03](../../../../scripts/tests/ui/requirements/requirements-races.test.mjs) | 保留内部断言：原例直接改editSide.seq/origDesc且记录填表回调，页面旧编辑响应隔离另有黑盒。 |
| `items-read-completion.mjs` | staleDrawerCannotReplaceAnotherItem | requirements | [SC-REQ-SEARCH-04](../../../../scripts/tests/ui/requirements/requirements-races.test.mjs) | 保留内部断言：原例直接用不存在详情的另一item对象替换drawer；页面双详情响应隔离另有黑盒。 |
| `items-read-completion.mjs` | deletedActiveDocumentFallsBackToInfo | requirements | [SC-REQ-DETAIL-03](../../../../scripts/tests/ui/requirements/requirements-detail.test.mjs) | 保留内部断言：原例在详情读取中手动替换活动doc字段且删除磁盘README，页面无删除文档操作，保留刷新回落info守卫。 |
| `marketing-profile-migration.mjs` | initializeOnlyAfterExplicitIntent | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-profile-migration.mjs` | savePositioningClearsDirtyAndRecordsTime | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-profile-migration.mjs` | conflictAndReloadKeepLocalDraft | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-profile-migration.mjs` | negativeBudgetPreservesDraftWithoutRequest | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-profile-migration.mjs` | serverFieldErrorIsPreserved | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-profile-migration.mjs` | savingIsSingleFlightAndReleasesBusy | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-profile-migration.mjs` | versionSelectionDoesNotSetCurrentImplicitly | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-profile-migration.mjs` | savePricingCreatesCandidateWithoutChangingCurrent | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-profile-migration.mjs` | switchCancelKeepsDraft | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-profile-migration.mjs` | saveAndSwitchWaitsForAllSaves | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-profile-migration.mjs` | failedSaveDoesNotSwitchOrDiscard | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-profile-migration.mjs` | discardAndSwitchDoesNotSave | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-profile-migration.mjs` | snapshotContainsBrowsingOnlyAndRestoresVersion | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-rules.mjs` | validationRules | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-rules.mjs` | payloadAndUtils | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-rules.mjs` | dataQueries | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-workflows-migration.mjs` | activityTransitionValidatesAndDoesNotSendContent | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-workflows-migration.mjs` | activityConflictReloadsBaselineWithoutOverwritingDraft | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-workflows-migration.mjs` | observationValidationAndRevisionRetryKeepInputs | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-workflows-migration.mjs` | effectQueryPreservesEveryFilterAndProject | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `marketing-workflows-migration.mjs` | aiRegistrationCopiesPromptAndNeverExecutesIt | marketing | — | 保留原测试：营销marketing被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原草稿、版本、定价、活动与AI登记流程。 |
| `md-rich-rules.mjs` | L1-1 mermaid vendor 产物：官方 IIFE 构建（全局暴露 + 版本串），licenses.md 记录 11.17.2 / MIT | shared | — | 保留原测试：富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |
| `md-rich-rules.mjs` | L1-2 懒加载而非静态引入：index.html 引 /md-rich.js 且不新增 mermaid 静态 script；md-rich 动态注入 /mermaid.min.js | shared | — | 保留原测试：富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |
| `md-rich-rules.mjs` | L2-1 relFrom：空基归一 / 基目录拼接 / ../ 轻归一且越层原样交端点拒绝 | shared | — | 保留原测试：富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |
| `md-rich-rules.mjs` | L3-1 图片改写：相对 src 经 imgBase 改写（./ 归一 + lazy + 标记）；协议 / 根相对 / 锚点不动；无 imgBase 不改写 | shared | [SC-BUILD-RICH-01](../../../../scripts/tests/ui/build/build-rich.test.mjs) | 保留内部断言：页面可见富文本行为已迁移；原例另外注入mermaid/render桩、读取源码/CSS或枚举缺失容器与缓存字段，保留这些无法由页面输入的精确契约。 |
| `md-rich-rules.mjs` | L3-2 图片失败占位：error 后原地替换为可见占位（含原路径 / URL），文案经 i18n 现算（中英往返） | shared | [SC-BUILD-RICH-01](../../../../scripts/tests/ui/build/build-rich.test.mjs) | 保留内部断言：页面可见富文本行为已迁移；原例另外注入mermaid/render桩、读取源码/CSS或枚举缺失容器与缓存字段，保留这些无法由页面输入的精确契约。 |
| `md-rich-rules.mjs` | L3-3 mermaid 渲染：围栏（含大写）替换为 .md-mermaid 待渲染容器 → 桩渲染成功注入 SVG；strict + startOnLoad:false | shared | [SC-REQ-RICH-02](../../../../scripts/tests/ui/requirements/requirements-rich.test.mjs) | 保留内部断言：页面可见富文本行为已迁移；原例另外注入mermaid/render桩、读取源码/CSS或枚举缺失容器与缓存字段，保留这些无法由页面输入的精确契约。 |
| `md-rich-rules.mjs` | L3-4 mermaid 失败回退：异步拒绝 / 同步抛错 / 库加载失败 → 源码块 + 可见提示，不向调用方抛错 | shared | [SC-REQ-RICH-03](../../../../scripts/tests/ui/requirements/requirements-rich.test.mjs) | 保留内部断言：页面可见富文本行为已迁移；原例另外注入mermaid/render桩、读取源码/CSS或枚举缺失容器与缓存字段，保留这些无法由页面输入的精确契约。 |
| `md-rich-rules.mjs` | L3-5 plantuml 降级：提示条 + 源码（非裸源码），不注入 mermaid 库 | shared | [SC-BUILD-DOC-07](../../../../scripts/tests/ui/build/build-docs.test.mjs) | 保留内部断言：页面可见富文本行为已迁移；原例另外注入mermaid/render桩、读取源码/CSS或枚举缺失容器与缓存字段，保留这些无法由页面输入的精确契约。 |
| `md-rich-rules.mjs` | L3-6 幂等与缓存回填：已渲染不重跑；data-pending 重跑；data-md-keep 源码块不二次包裹 | shared | [SC-REQ-RICH-02](../../../../scripts/tests/ui/requirements/requirements-rich.test.mjs) | 保留内部断言：页面可见富文本行为已迁移；原例另外注入mermaid/render桩、读取源码/CSS或枚举缺失容器与缓存字段，保留这些无法由页面输入的精确契约。 |
| `md-rich-rules.mjs` | L3-7 健壮性：容器缺失 / 无 querySelectorAll / 普通代码块均不影响、不抛错 | shared | — | 保留原测试：富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |
| `md-rich-rules.mjs` | L4-1 build.js 审查对话框：同步滚动绑定后增强 .bld-review-preview，图片锚点 /api/fs/raw?path=…&project=当前项目 | shared | [SC-BUILD-RICH-01](../../../../scripts/tests/ui/build/build-rich.test.mjs) | 保留内部断言：页面可见富文本行为已迁移；原例另外注入mermaid/render桩、读取源码/CSS或枚举缺失容器与缓存字段，保留这些无法由页面输入的精确契约。 |
| `md-rich-rules.mjs` | L4-2 app.js File Board：md 渲染视图增强，图片按 md 文件所在目录解析（relFrom） | shared | — | 保留原测试：富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |
| `md-rich-rules.mjs` | L4-3 app.js 条目文档：loadDoc 与页签缓存回填两处增强；attachments 仍走 items action linkupDocImages（灯箱保留） | shared | [SC-REQ-RICH-02](../../../../scripts/tests/ui/requirements/requirements-rich.test.mjs)<br>[SC-REQ-RICH-03](../../../../scripts/tests/ui/requirements/requirements-rich.test.mjs) | 保留内部断言：页面可见富文本行为已迁移；原例另外注入mermaid/render桩、读取源码/CSS或枚举缺失容器与缓存字段，保留这些无法由页面输入的精确契约。 |
| `md-rich-rules.mjs` | L4-4 req-disc.js / oncall.js：渲染后增强（图表 + 失败占位，无图片锚点改写） | shared | — | 保留原测试：富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |
| `md-rich-rules.mjs` | L4-5 renderMd 零改动：四处逐字同口径（消毒 / 回退契约不变） | shared | — | 保留原测试：富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |
| `md-rich-rules.mjs` | L5-1 图片宽度约束：.md / .rd-rich / .bld-review-preview 的 img max-width:100% | shared | — | 保留原测试：富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |
| `md-rich-rules.mjs` | L5-2 图表容器样式：.md-mermaid（SVG 收敛 / 横向滚动）与回退块样式存在 | shared | — | 保留原测试：富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |
| `md-rich-rules.mjs` | L6-1 新增文案中英齐备：静态词条精确、◇ 动态插值命中并可回译 | shared | — | 保留原测试：富Markdown原例混合vendor/license、CSS/HTML接线源码契约，以及直接注入mermaid.render成功/同步抛错/异步拒绝和缺失容器；页面不允许替换库。可见预览/PlantUML降级由SC-BUILD-DOC-07覆盖，隐藏模块分支保留。 |
| `plan-failure.mjs` | writeFailureKeepsSubmitted | requirements | [SC-REQ-FLOW-10](../../../../scripts/tests/ui/requirements/requirements-transitions.test.mjs) | 保留内部断言：原例文件写入失败后直接检查动作返回包装和旧对象，页面状态变更故障重试另有黑盒。 |
| `plan-failure.mjs` | retryAfterFaultCleared | requirements | [SC-REQ-FLOW-10](../../../../scripts/tests/ui/requirements/requirements-transitions.test.mjs) | 保留内部断言：原例直接清除fs.failWrite再调用动作，页面使用HTTP故障边界验证恢复；底层文件错误原断言保留。 |
| `plan-failure.mjs` | partialFailureMixedResults | requirements | [SC-REQ-BATCH-06](../../../../scripts/tests/ui/requirements/requirements-batch.test.mjs) | 保留内部断言：原例fs精确路径失败与批量返回结构，页面部分失败只重试失败项已覆盖。 |
| `plan-refresh.mjs` | plannedRetainedAfterFreshRead | requirements | [SC-REQ-LIFE-02](../../../../scripts/tests/ui/requirements/requirements-lifecycle.test.mjs) | 已替换，旧文件删除 |
| `plan-requirement.mjs` | planAcceptedRequirement | requirements | [SC-REQ-FLOW-03](../../../../scripts/tests/ui/requirements/requirements-transitions.test.mjs)<br>[SC-REQ-LIFE-02](../../../../scripts/tests/ui/requirements/requirements-lifecycle.test.mjs) | 保留内部断言：原例直接断言规划动作返回值，页面详情与计划持久化已覆盖。 |
| `plan-requirement.mjs` | planGuardRejectsUnacceptedItem | requirements | [SC-REQ-FLOW-11](../../../../scripts/tests/ui/requirements/requirements-transitions.test.mjs) | 保留内部断言：原例直接规划未接受或不存在条目，页面无合法入口，原action/API守卫保留。 |
| `prel-release.mjs` | prelFromBuildFreezeChain | release | — | 保留原测试：旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| `prel-release.mjs` | prelRunGuards | release | — | 保留原测试：旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| `project-global.mjs` | healthAndScanBaseline | project | [SC-PROJECT-04](../../../../scripts/tests/ui/project/project.test.mjs) | 保留内部断言：原例还直接调health/scan读取完整响应包装；页面扫描缺失项已覆盖。 |
| `project-global.mjs` | fsEndpointsReadSeededFiles | project | — | 保留原测试：文件模块files隐藏；原例直接读取fs tree/raw端点与未注册路径守卫，当前页面无文件浏览入口。 |
| `project-global.mjs` | projectRegistryRoundtrip | project | [SC-PROJECT-03](../../../../scripts/tests/ui/project/project.test.mjs)<br>[SC-PROJECT-07](../../../../scripts/tests/ui/project/project.test.mjs) | 保留内部断言：原例直接调用注册/取消注册数据层并检查返回值，页面管理操作与真实注册表已覆盖。 |
| `project-manage.mjs` | switchProjectIsolationAndCallbacks | project | [SC-PROJECT-07](../../../../scripts/tests/ui/project/project.test.mjs) | 保留内部断言：原例注入remember/closeDrawer/poll等组件并断言调用次数及引用，页面导入落位已覆盖，内部回调顺序保留。 |
| `project-manage.mjs` | previewAndInitProjectFlow | project | [SC-PROJECT-01](../../../../scripts/tests/ui/project/project.test.mjs)<br>[SC-PROJECT-02](../../../../scripts/tests/ui/project/project.test.mjs)<br>[SC-PROJECT-06](../../../../scripts/tests/ui/project/project.test.mjs) | 保留内部断言：原例直接调用init绕过确认按钮并验证重复init拒绝，页面预检标签BUG-20261026-001保持红，内部init守卫保留。 |
| `project-manage.mjs` | importProjectFlow | project | [SC-PROJECT-07](../../../../scripts/tests/ui/project/project.test.mjs)<br>[SC-PROJECT-08](../../../../scripts/tests/ui/project/project.test.mjs) | 保留内部断言：原例直接重复调用import并检查existed/poll计数，页面导入落位与未初始化拒绝已覆盖。 |
| `project-manage.mjs` | removeProjectFlow | project | [SC-PROJECT-03](../../../../scripts/tests/ui/project/project.test.mjs) | 保留内部断言：原例直接传未注册ghost路径并枚举非当前/当前/清空分支回调，页面删除确认真实数据保留已覆盖，内部非法路径守卫保留。 |
| `project-manage.mjs` | scanAndRemoveMissingFlow | project | [SC-PROJECT-04](../../../../scripts/tests/ui/project/project.test.mjs) | 保留内部断言：原例还向removeMissing传相对路径及人工全失效当前项目列表，页面候选只来自扫描结果，原非法输入保留。 |
| `project-manage.mjs` | refreshProjectRegistryStateTransitions | project | [SC-PROJECT-03](../../../../scripts/tests/ui/project/project.test.mjs)<br>[SC-PROJECT-07](../../../../scripts/tests/ui/project/project.test.mjs) | 保留内部断言：原例用project.toString抛错对象制造通道故障，真实project selector只产字符串，内部loading/render次数保留。 |
| `project-manage.mjs` | applyProjectListConvergence | project | — | 保留原测试：原例直接调用applyProjectList(null/空数组/人工列表)并断言新建目标条回调次数；页面无该输入通道。 |
| `project-manage.mjs` | scanSilentPropagation | project | [SC-PROJECT-04](../../../../scripts/tests/ui/project/project.test.mjs) | 保留内部断言：原例直接指定silent选项并读onScanStart参数，页面常规扫描与复扫另有黑盒，精确回调参数保留。 |
| `read-docs.mjs` | readItemDocs | requirements | [SC-REQ-DETAIL-02](../../../../scripts/tests/ui/requirements/requirements-detail.test.mjs)<br>[SC-REQ-DETAIL-04](../../../../scripts/tests/ui/requirements/requirements-detail.test.mjs) | 保留内部断言：原例额外直接读不存在/非法文档名，页面只渲染已登记文档标签，内部读取守卫保留。 |
| `reject-requirement.mjs` | rejectAcceptedBackToSubmitted | requirements | [SC-REQ-LIFE-03](../../../../scripts/tests/ui/requirements/requirements-lifecycle.test.mjs) | 已替换，旧文件删除 |
| `release-boundary-completion.mjs` | releaseReadinessPreservesTargetStages | release | — | 保留原测试：旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| `release-boundary-completion.mjs` | releaseDraftNormalizationAndCancellation | release | — | 保留原测试：旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| `release-completion.mjs` | cancelAndRefreshConvergeThroughOwnedFlows | release | — | 保留原测试：旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| `release-completion.mjs` | planConfirmationBindsSelectedPlanAndDoesNotDoubleStart | release | — | 保留原测试：旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| `release-completion.mjs` | invalidRestoredRunFallsBackWithoutRequest | release | — | 保留原测试：旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| `release-plan.mjs` | releaseEnvSummary | release | — | 保留原测试：旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| `release-plan.mjs` | releaseRunLedger | release | — | 保留原测试：旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| `release-plan.mjs` | productReleaseStateAndConfig | release | — | 保留原测试：旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| `release-workflows-migration.mjs` | saveDraftPreservesExactConfiguration | release | — | 保留原测试：旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| `release-workflows-migration.mjs` | precheckWaitsForPlanAndNeverStartsAutomatically | release | — | 保留原测试：旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| `release-workflows-migration.mjs` | precheckFailureKeepsDraftAndAllowsRetry | release | — | 保留原测试：旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| `release-workflows-migration.mjs` | createSingleFlightReleasesBusyAfterCompletion | release | — | 保留原测试：旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| `release-workflows-migration.mjs` | productConfigTrimsInputAndPreservesDraftOnFailure | release | — | 保留原测试：旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| `release-workflows-migration.mjs` | productPlanIsReadOnlyUntilExplicitConfirmation | release | — | 保留原测试：旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| `release-workflows-migration.mjs` | refreshFailureRetainsLastReadableList | release | — | 保留原测试：旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| `release-workflows-migration.mjs` | projectResetCancelsOwnedPollAndDrafts | release | — | 保留原测试：旧发布release被HIDDEN_VIEWS隐藏；当前发布使用build新版直线流程，旧PREL、产品配置、轮询与计划字段不能通过当前页面输入，保留原测试。 |
| `rename-title.mjs` | renameSubmittedTitleSyncsDocs | requirements | [SC-REQ-EDIT-03](../../../../scripts/tests/ui/requirements/requirements-edit.test.mjs) | 保留内部断言：原例直接调用已退役的独立rename通道并验证各文档首行同步；当前页面统一content保存，保留旧通道兼容测试。 |
| `rename-title.mjs` | renameGuards | requirements | [SC-REQ-EDIT-02](../../../../scripts/tests/ui/requirements/requirements-edit.test.mjs)<br>[SC-REQ-EDIT-10](../../../../scripts/tests/ui/requirements/requirements-edit.test.mjs) | 保留内部断言：原例直接对非submitted/未知ID/非法title类型调用rename，当前页面不提供独立rename入口。 |
| `req-discussion-migration.mjs` | unchangedDraftPreservesUncheckedItemsAndNewDraftResetsSelection | discussion | — | 保留原测试：讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| `req-discussion-migration.mjs` | readerParsesRealSourceLinesAndRetainsBlocksOnFailure | discussion | — | 保留原测试：讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| `req-discussion-migration.mjs` | quoteSnapshotPrecedesClipboardAndFallbackContainsExactSource | discussion | — | 保留原测试：讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| `req-discussion-migration.mjs` | failedQuoteSnapshotDoesNotBlockCopyFallback | discussion | — | 保留原测试：讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| `req-discussion-migration.mjs` | archiveNeverAppliesREADMEChangesAndApplyIsExplicitAndIdempotent | discussion | — | 保留原测试：讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| `req-discussion-migration.mjs` | refreshFailureKeepsResultsAndOnlyRendersChangedError | discussion | — | 保留原测试：讨论oncall与需求讨论挂载入口被HIDDEN_VIEWS隐藏，旧深链回落需求；不恢复生产模块，保留原选择、归档、AI草稿与引用工作流。 |
| `restore-completion.mjs` | bootProjectPreferenceAndDeepLinkPrecedence | shared | [SC-REQ-DETAIL-07](../../../../scripts/tests/ui/requirements/requirements-detail.test.mjs)<br>[SC-PROJECT-05](../../../../scripts/tests/ui/project/project.test.mjs) | 保留内部断言：原例注入boot默认project、深链、存储快照并精确比较选择来源，页面恢复与隐藏深链另有黑盒。 |
| `restore-completion.mjs` | snapshotRejectsDeletedDrawerAndInvalidModes | shared | [SC-PROJECT-05](../../../../scripts/tests/ui/project/project.test.mjs)<br>[SC-DISPATCH-01](../../../../scripts/tests/ui/tasks/dispatch.test.mjs) | 保留内部断言：原例人工传已删除drawer与非法batchMode，页面不产生非法快照，内部协议容错保留。 |
| `restore-completion.mjs` | discussionRestoreLoadsAndCloseClearsOnlyDetail | shared | — | 保留原测试：讨论oncall隐藏，其restore/close详情入口不挂载当前页面。 |
| `restore-completion.mjs` | reqMountPreservesSameRequirementAndResetsChangedOne | shared | — | 保留原测试：需求讨论挂载入口隐藏，原例ATBReqDisc桥的同需求保留/跨需求reset计数无法从当前页面触发。 |
| `search-api.mjs` | searchCreatedItem | requirements | [SC-REQ-LIST-05](../../../../scripts/tests/ui/requirements/requirements-list.test.mjs)<br>[SC-REQ-LIST-06](../../../../scripts/tests/ui/requirements/requirements-list.test.mjs) | 保留内部断言：原例直接检查搜索响应包装、matched字段与动作返回结构，页面标题/编号/文档搜索已覆盖。 |
| `settings-api.mjs` | taskSettingsRoundtrip | setting | [SC-SETTING-01](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：原例额外直接传非法非布尔值到保存接口，页面checkbox只产布尔，保留API输入守卫。 |
| `settings-api.mjs` | dispatchSettingsRoundtrip | tasks | [SC-DISPATCH-02](../../../../scripts/tests/ui/tasks/dispatch.test.mjs)<br>[SC-DISPATCH-04](../../../../scripts/tests/ui/tasks/dispatch.test.mjs) | 保留内部断言：原例额外直接传任意JSON配置/不合法值，页面数字控件及配置持久化已覆盖。 |
| `settings-api.mjs` | cliCommandsStatic | commands | [SC-CMD-01](../../../../scripts/tests/ui/commands/commands.test.mjs)<br>[SC-CMD-09](../../../../scripts/tests/ui/commands/commands.test.mjs) | 保留内部断言：原例直接检查命令目录全JSON结构，页面搜索与终端独占禁用已覆盖。 |
| `settings-api.mjs` | layoutStateProbe | setting | [SC-SETTING-08](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：原例直接检查layout载荷与model字段，页面modern检测只读已覆盖。 |
| `settings-completion.mjs` | saveAfterProjectSwitchReleasesItsBusyWithoutReplacingNewDraft | setting | [SC-SETTING-02](../../../../scripts/tests/ui/setting/settings.test.mjs)<br>[SC-SETTING-10](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：真实切项目与旧保存隔离已建立正确期望黑盒，暴露BUG-20261026-002；原例另直接检查旧对象busy与适配回调，继续保留。 |
| `settings-completion.mjs` | homepageSaveFailureKeepsInputAndRetryConverges | setting | [SC-SETTING-06](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：原例直接比较homepageSettings对象，页面保存失败保留草稿并重试已覆盖。 |
| `settings-completion.mjs` | staleHomepageReadCannotOverwriteNewProject | setting | [SC-SETTING-07](../../../../scripts/tests/ui/setting/settings.test.mjs)<br>[SC-SETTING-11](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：真实切项目时新配置应恢复可编辑的正确期望暴露BUG-20261026-002；原例内存seq/代号隔离断言继续保留。 |
| `settings-completion.mjs` | targetSaveSingleFlightAndReleaseContextPreserved | setting | [SC-SETTING-04](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：原例保存期间直接改release上下文并重复调保存函数，页面项目配置隔离已覆盖，内部returnContext字段保留。 |
| `settings-factory-completion.mjs` | seqAndOwnershipBranches | setting | — | 保留原测试：原例以缺组件/空状态/seq不同的人工容器反复创建工厂，页面装配形态固定，不开放这些内部输入。 |
| `settings-factory-completion.mjs` | homepageAndReleaseLoadBranches | setting | [SC-SETTING-05](../../../../scripts/tests/ui/setting/settings.test.mjs)<br>[SC-SETTING-07](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：原例逐字段覆盖load adapter缺值/上下文返回分支，页面读取故障恢复已覆盖。 |
| `settings-factory-completion.mjs` | homepageAndReleaseSaveBranches | setting | [SC-SETTING-04](../../../../scripts/tests/ui/setting/settings.test.mjs)<br>[SC-SETTING-06](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：原例直接调用保存函数并检查no-project/seq分支，页面受控配置保存另有黑盒。 |
| `settings-factory-completion.mjs` | returnToReleaseAndDispatchSettings | setting | [SC-SETTING-04](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：旧release模块隐藏，returnToRelease与dispatch二次导航精确回调顺序保留。 |
| `settings-factory-completion.mjs` | renderSettingsViewFlowAndPresentationBranches | setting | [SC-SETTING-03](../../../../scripts/tests/ui/setting/settings.test.mjs)<br>[SC-SETTING-05](../../../../scripts/tests/ui/setting/settings.test.mjs)<br>[SC-SETTING-07](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：原例注入paintSettingsView和ensure返回形态矩阵，页面错误/重试已覆盖，组件默认返回分支保留。 |
| `settings-factory-completion.mjs` | newToggleLateAndPolicyDocStatusBranches | setting | — | 保留原测试：分支覆盖/MEIT策略未由当前paintSettingsView渲染控件，late/policyDoc/newToggle对象分支保留原测试。 |
| `settings-flow.mjs` | taskSettingsRoundtrip | setting | [SC-SETTING-01](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：原例直接向保存传字符串bogus与检查state.settings，页面checkbox不产非法类型，原守卫保留。 |
| `settings-flow.mjs` | gitBranchFlow | setting | [SC-SETTING-09](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：原例直接检查git.data/error/loading及数据层返回值，页面切dev另有黑盒。 |
| `settings-flow.mjs` | layoutDetect | setting | [SC-SETTING-08](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：原例对未注册project路径直接调用布局检测，页面只选已注册项目，保留路径守卫。 |
| `settings-quality-devtesting.mjs` | factoryToleratesMissingModels | setting | — | 保留原测试：当前paintSettingsView只渲染任务/官网/上架目标/Git/布局，未渲染分支覆盖与MEIT/皮下TDD控件；质量策略与库选择校验保留原测试，不改源码恢复入口。 |
| `settings-quality-devtesting.mjs` | branchCoverageRoundtrip | setting | — | 保留原测试：当前paintSettingsView只渲染任务/官网/上架目标/Git/布局，未渲染分支覆盖与MEIT/皮下TDD控件；质量策略与库选择校验保留原测试，不改源码恢复入口。 |
| `settings-quality-devtesting.mjs` | branchCoverageFailureKeepsInputAndSingleFlight | setting | — | 保留原测试：当前paintSettingsView只渲染任务/官网/上架目标/Git/布局，未渲染分支覆盖与MEIT/皮下TDD控件；质量策略与库选择校验保留原测试，不改源码恢复入口。 |
| `settings-quality-devtesting.mjs` | developmentTestingDraftSaveAndClose | setting | — | 保留原测试：当前paintSettingsView只渲染任务/官网/上架目标/Git/布局，未渲染分支覆盖与MEIT/皮下TDD控件；质量策略与库选择校验保留原测试，不改源码恢复入口。 |
| `settings-quality-devtesting.mjs` | meitInvalidSelectionRejectedKeepsDraft | setting | — | 保留原测试：当前paintSettingsView只渲染任务/官网/上架目标/Git/布局，未渲染分支覆盖与MEIT/皮下TDD控件；质量策略与库选择校验保留原测试，不改源码恢复入口。 |
| `settings-quality-devtesting.mjs` | lateResponseCannotOverwriteSwitchedProject | setting | — | 保留原测试：当前paintSettingsView只渲染任务/官网/上架目标/Git/布局，未渲染分支覆盖与MEIT/皮下TDD控件；质量策略与库选择校验保留原测试，不改源码恢复入口。 |
| `settings-quality-devtesting.mjs` | loadFailureAndGithubConfirmation | setting | — | 保留原测试：当前paintSettingsView只渲染任务/官网/上架目标/Git/布局，未渲染分支覆盖与MEIT/皮下TDD控件；质量策略与库选择校验保留原测试，不改源码恢复入口。 |
| `settings-residual-completion.mjs` | settingsDefaultsAndAvailability | setting | [SC-SETTING-01](../../../../scripts/tests/ui/setting/settings.test.mjs)<br>[SC-SETTING-08](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：原例缺失homepage/release/quality组件时读取默认模型，页面工厂组件齐全，内部缺组件容错保留。 |
| `settings-residual-completion.mjs` | publishContextIsStoredBeforeNavigation | setting | [SC-SETTING-04](../../../../scripts/tests/ui/setting/settings.test.mjs) | 保留内部断言：原例直接检查publishContext存储早于导航的回调顺序，旧release入口隐藏，当前目标配置另有黑盒。 |
| `splitter-rules.mjs` | S1 范围夹取：下限 180，超 50% 上限封顶，极窄窗口保 180 | files | — | 保留原测试：文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| `splitter-rules.mjs` | S2 双约束上限：正常宽度取 min(视口50%, 视口-保底预算) | files | — | 保留原测试：文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| `splitter-rules.mjs` | S3 记忆恢复：parseStoredWidth 合法值夹取，非法/缺失返回 null | files | — | 保留原测试：文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| `splitter-rules.mjs` | S4 拖拽交互：down 记起点，move 实时夹取，up 提交恰一次；未按下不触发；cancel 同 up；dblclick 重置 | files | — | 保留原测试：文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| `splitter-rules.mjs` | S5 退役守卫（REQ-20260906-007）：index.html 不再含树/分隔条结构，不再加载 splitter.js | files | — | 保留原测试：文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| `splitter-rules.mjs` | S6 退役守卫（REQ-20260906-007）：style.css 不再保留树/分隔条两栏样式 | files | — | 保留原测试：文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| `splitter-rules.mjs` | S7 退役守卫（REQ-20260906-007）：app.js 不再接线分隔条与树宽记忆 | files | — | 保留原测试：文件模块files被生产HIDDEN_VIEWS隐藏，旧深链回落需求；树/分隔条已退役，层栈、缓存、拖拽与源码退役守卫继续保留原测试。 |
| `task-entry-completion.mjs` | copyPrecedesSessionOpenAndFetchFailureStillOpens | tasks | [SC-TASK-02](../../../../scripts/tests/ui/tasks/tasks.test.mjs)<br>[SC-TASK-04](../../../../scripts/tests/ui/tasks/tasks.test.mjs) | 保留内部断言：原例注入copy/openSession失败回调检查先复制再打开，即使fetch失败仍调用宿主；真实宿主协议由Mock禁用，页面提示词已覆盖。 |
| `task-entry-completion.mjs` | laneQuickEntryDispatchesByLaneAndReleasesBusy | tasks | [SC-TASK-02](../../../../scripts/tests/ui/tasks/tasks.test.mjs)<br>[SC-TASK-04](../../../../scripts/tests/ui/tasks/tasks.test.mjs)<br>[SC-TASK-05](../../../../scripts/tests/ui/tasks/tasks.test.mjs) | 保留内部断言：原例直接传非法lane和busy，页面快捷入口只提供有效档位，精确回调释放保留。 |
| `tasks-completion.mjs` | terminalBlockedUsesContinuationAndDoesNotRecreate | tasks | [SC-DISPATCH-07](../../../../scripts/tests/ui/tasks/dispatch.test.mjs) | 保留内部断言：原例用R1及错误格式itemId组合、手写finished批次绕过真实列表装配；原终端续接载荷/身份断言保留。 |
| `tasks-completion.mjs` | blockedFallbackNoneDoesNotWriteOrCopyAgain | tasks | [SC-DISPATCH-07](../../../../scripts/tests/ui/tasks/dispatch.test.mjs) | 保留内部断言：原例人工同时放终端R1与活动active记录，直接调用续接，保留fallback none的内部回调与无复制断言。 |
| `tasks-completion.mjs` | activeRetryAndTerminalRefineHaveDifferentPayloads | tasks | [SC-TASK-02](../../../../scripts/tests/ui/tasks/tasks.test.mjs)<br>[SC-TASK-04](../../../../scripts/tests/ui/tasks/tasks.test.mjs) | 保留内部断言：原例在同一调用中直接替换refine.data并用未登记R2记录触发重建；页面不会生成该列表/批次失配组合。 |
| `tasks-completion.mjs` | abortRequiresExplicitConfirmation | tasks | [SC-TASK-07](../../../../scripts/tests/ui/tasks/tasks.test.mjs) | 保留内部断言：原例注入uiConfirm布尔并断言batchSig/refreshed次数，页面取消与确认终止已覆盖。 |
| `tasks-completion.mjs` | globalFailureKeepsPreviousDataAndRetryClearsError | tasks | [SC-TASK-06](../../../../scripts/tests/ui/tasks/tasks.test.mjs) | 保留内部断言：原例精确比较global.data对象身份和loading/error字段，页面可见搜索、失败保留与轮询恢复已覆盖。 |
| `testing-domain.mjs` | evidenceLoadAndPresentation | requirements | — | 保留原测试：testing action未接入当前抽屉cases/coverage渲染，点击页签仅显示「尚未创建」；原结构化证据/过期/迟到/刷新模型测试保留，现有SC-REQ-DETAIL-03验证实际空态。 |
| `testing-domain.mjs` | emptyAndStaleEvidence | requirements | — | 保留原测试：testing action未接入当前抽屉cases/coverage渲染，点击页签仅显示「尚未创建」；原结构化证据/过期/迟到/刷新模型测试保留，现有SC-REQ-DETAIL-03验证实际空态。 |
| `testing-domain.mjs` | failureKeepsOldDataAndLateDrop | requirements | — | 保留原测试：testing action未接入当前抽屉cases/coverage渲染，点击页签仅显示「尚未创建」；原结构化证据/过期/迟到/刷新模型测试保留，现有SC-REQ-DETAIL-03验证实际空态。 |
| `testing-domain.mjs` | refreshEntryPoints | requirements | — | 保留原测试：testing action未接入当前抽屉cases/coverage渲染，点击页签仅显示「尚未创建」；原结构化证据/过期/迟到/刷新模型测试保留，现有SC-REQ-DETAIL-03验证实际空态。 |
| `testing-domain.mjs` | drawerTabRules | requirements | — | 保留原测试：testing action未接入当前抽屉cases/coverage渲染，点击页签仅显示「尚未创建」；原结构化证据/过期/迟到/刷新模型测试保留，现有SC-REQ-DETAIL-03验证实际空态。 |
| `time-local-fmt.mjs` | 六模块 fmtTime：Asia/Shanghai / America/Los_Angeles / UTC 三时区本地化、跨年、显式偏移与空值 | shared | — | 保留原测试：原例在六模块函数上直接切process.env.TZ并检查跨年/显式偏移/空值字符串；浏览器页面不提供运行时切宿主时区入口，保留跨时区纯格式契约。 |
| `unplan-requirement.mjs` | unplanThenReplan | requirements | [SC-REQ-LIFE-03](../../../../scripts/tests/ui/requirements/requirements-lifecycle.test.mjs) | 已替换，旧文件删除 |
| `view-boundary-migration.mjs` | buildCheck | build | [SC-BUILD-PUBLISH-01](../../../../scripts/tests/ui/build/build-publish.test.mjs) | 保留内部断言：原例直接读取releaseFlow相位与token字段，页面检查等待确认已覆盖。 |
| `view-boundary-migration.mjs` | marketingConflict | shared | — | 保留原测试：营销marketing隐藏，冲突修订和草稿保留无法从当前页面输入。 |
| `view-boundary-migration.mjs` | releasePrecheck | shared | — | 保留原测试：旧发布release隐藏，旧发布预检/plan对象无法从当前页面输入。 |
| `view-boundary-migration.mjs` | commandExecution | commands | [SC-CMD-02](../../../../scripts/tests/ui/commands/commands.test.mjs)<br>[SC-CMD-03](../../../../scripts/tests/ui/commands/commands.test.mjs) | 保留内部断言：原例直接读取执行job内部对象，页面实际执行输出与预览已覆盖。 |
| `view-boundary-migration.mjs` | reqApplyConflict | shared | — | 保留原测试：需求讨论入口隐藏，README显式应用冲突分支无法从当前页面输入。 |
| `view-boundary-migration.mjs` | newFormProjectIsolation | requirements | [SC-REQ-CREATE-07](../../../../scripts/tests/ui/requirements/requirements-create.test.mjs) | 保留内部断言：原例直接改state.project后提交冻结目标，页面在途禁用已覆盖，内部project参数守卫保留。 |
| `view-boundary-migration.mjs` | boardPolling | requirements | [SC-REQ-LIST-01](../../../../scripts/tests/ui/requirements/requirements-list.test.mjs)<br>[SC-REQ-LIST-03](../../../../scripts/tests/ui/requirements/requirements-list.test.mjs) | 保留内部断言：原例直接比较board缓存对象与重复poll回调，页面真实列表加载已覆盖。 |
