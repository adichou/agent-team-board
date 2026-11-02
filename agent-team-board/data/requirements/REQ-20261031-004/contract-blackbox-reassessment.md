# contract 用例的 Blackbox 迁移再分析

> 后续用户明确要求所有用例都提供迁移方案。本文的 80 文件/328 条及保留建议是历史分析，已被
> [全量迁移方案](./web-actions-full-migration-plan.md) 和 [242 条逐例清单](./web-actions-case-migration-plan.md) 取代，不再作为不迁移依据。

日期：2026-11-02。单号：REQ-20261031-004。本轮只分析并修正文档，不改测试与产品代码。

## 结论与复核范围

前次把 328 条剩余用例统称为「非页面契约」不准确。`contract-` 是前次整理后的文件标记，并不证明它们不能迁入 Blackbox。直接调用 action、手写 state、读取 model，以及目前使用假单号，都只是原测试的实现方式。

本轮核对台账中的 80 个保留文件、328 条注册用例，给出完整文件级复核方向；其中 `app-*` 七组 41 条与 `application-*` 两组 5 条逐条展开。另核对构建编辑、构建边界、命令边界、确认生命周期、输入规则、详情读取、设置工厂等关键源文件及页面接线。**文件级候选不等于全部原断言已逐条核验；本轮没有建立新的 328 条断言等价证明，也没有实施迁移。**

已有 Blackbox 场景编号只能作为落点线索，不能作为删除旧断言的证据。前次的 29 条页面替换、16 条静态集中是已实施记录；328 条则应改称「保留待继续复核/迁移」，不能推导为永久保留。

## 重新分类的标准

| 标记 | 判断与处理 |
| --- | --- |
| 页面候选 | 用户能通过当前页面触发，结果能通过 DOM、真实请求、隔离文件系统或 Git 结果观察。改写成页面用例后再逐断言核销原例。 |
| 拆分候选 | 同一原例混有页面行为与内部契约。只迁页面部分；内部部分单独说明价值与去向，不能为保留一条内部断言而留下整条业务流程。 |
| 需补边界 | 业务可页面化，但当前夹具的命令、时钟、剪贴板或数据播种能力还需验证/补齐。属于迁移准备工作，不能写成「没有页面入口」。 |
| 隐藏/未接线 | 当前产品不提供入口，沿用用户已确认的分类保留范围，不为迁移恢复产品功能。 |
| 内部/退役组件 | 工厂构造、实例身份、精确返回值/调用顺序等内部合同，或已经不被页面加载的组件。继续分类保留；是否退役另行判断，本轮不删除。 |

具体处理原则：

- 假 ID 换成合法条目；手改 state 换成真实数据文件、服务端准备操作或持久化浏览状态。
- `canRetry`、`disabled`、`loading`、`stale` 等模型值，优先改查对应按钮、加载提示、错误提示和请求次数。
- 旧操作迟到后不污染新项目/新面板，通过真实切换、关闭重开和响应闸门复现，不在页面脚本里写业务 state。
- 生产后端负责成功响应；故障与延迟在外部边界注入。不通过伪造成功 JSON 绕过业务流程。
- 精确 `null`、对象身份、计时器句柄、无入口的非法直接调用，与用户可观察行为分别处理。
- ATB 的 Markdown、diff、时间格式、分隔条测试针对 ATB 模块；不能因为使用 VM 就归到 litenvi-node 通用库测试。

## 已核实的接线与夹具证据

1. `scripts/tests/blackbox/lite-board.mjs` 已提供真实浏览器、生产服务、隔离文件系统、Git 和 HTTP 故障/响应闸门。许多失败、并发和跨项目场景无需先扩展夹具。
2. `blackbox/tasks/tasks.test.mjs#SC-TASK-10` 已用卷内 `/Applications` 种子与探测故障覆盖宿主应用缺位、失败重试及探测成功。前次「宿主依赖所以保留」的泛化理由不成立。
3. `blackbox/tasks/confirms.test.mjs#SC-CONFIRM-10` 已通过关闭重开、两次保存与两个闸门检查旧响应不能释放新按钮忙态；`SC-CONFIRM-11` 已通过 `environment.signals.triggerSignalTimeout()` 检查六十秒超时反馈及按钮恢复。对应旧生命周期例应逐断言比对后核销，而非继续以手改 `seq`、假时钟为整例保留理由。
4. `scripts/tests/blackbox/browser-signals.mjs` 和 `litenvi-node/lite-browser-timer.mjs` 当前控制的是 `AbortSignal.timeout`，不是普通 `setTimeout`。249/250ms 防抖、精确轮询与 elapsed 秒数仍需单独确定浏览器时钟控制方案；已有超时门面不能直接证明这些已可控。
5. `scripts/web/actions/app.mjs` 的重试、恢复、继承模型、目录、验证和队列模型，已被 `app.js` 的派发详情/配置/任务页面消费。返回 model 不等于无页面入口。模型与线程相关用例需要合法运行记录、配置文件及必要的命令边界，不要求真实账号或真实执行 Codex。
6. `scripts/web/app.js` 的 `HIDDEN_VIEWS` 包含 oncall/files/marketing/release。需求讨论挂载也受 oncall 隐藏条件限制。设置页面的实际渲染未接入覆盖率/MEIT 开关；testing 域的结构化证据合同也没有对应当前页面接线。这些保留理由与「模型内部字段」不同。
7. `scripts/web/splitter.js` 的 S1–S4 针对已退役且未被当前页面加载的组件。不能为迁移这四例重新接入分隔条。
8. `litenvi-node/lite-browser.mjs` 当前 `open` 只接收 locale/permissions/headless，未提供 timezoneId；多时区页面验证需要先扩展/确定浏览器环境配置。页面没有「切时区按钮」不是根本障碍。

## 第一批：逐项分析 app/application 的 46 条

以下使用去掉 `contract-` 的文件简称。目标目录均位于 `scripts/tests/blackbox/`。这里的「候选」是迁移方案，不是已经通过的页面测试。

### app-boundary-completion：10 条

| 原用例 | 判断 | 页面承接与需要留下的边界 |
| --- | --- | --- |
| refineStartUsesAllCandidatesDespiteSearch | 页面候选 | requirements/tasks：播种多条已接受需求，搜索仅命中一条后启动，检查全部候选；空候选时检查按钮禁用。 |
| timelineAndAttemptRulesPreserveInputs | 拆分候选 | holds/dispatch：种子事件及取消运行记录检查顺序、兜底标签、默认次数、不可重试；连续重开可检查顺序不翻转。输入数组原地不变的精确合同另留。 |
| inheritResolutionAndCatalogRules | 需补边界 | dispatch：从真实配置与模型目录命令边界形成未解析/解析成功，检查来源、缺项和选项；先验证后端可生成的组合。 |
| recoveryEligibilityRequiresFinishedPhaseAndThread | 页面候选 | dispatch：播种 blocked/interrupted/running × 有无 threadId，检查恢复按钮及其请求；现有 blocked 单场景不能代替矩阵。 |
| verificationAndDraftBinding | 需补边界 | dispatch：验证成功后修改模型/强度，检查验证过期和草稿选项；目录读取故障检查页面空态。精确 `info === null` 不照搬。 |
| selectionPreviewAndAttributionRules | 拆分候选 | requirements/tasks、confirms：合法状态种子检查队列排除及文件归属；Map 缺键精确返回 null 单独处理。 |
| moduleDispatchPreservesRestoreAndReleaseOrder | 拆分候选 | build：恢复快照后进入指定版本发布页，观察实际读取与加载结果；未知模块参数与适配器精确调用序列属内部。 |
| retryEligibilityAndConfigDefaults | 页面候选 | dispatch：阶段矩阵检查重试按钮；配置缺省检查 60 分钟/2 次，显式 5 分钟/0 次不能被默认值覆盖。 |
| navigationAndVisibilityRules | 拆分候选 | project/tasks：深链、选择器、任务类型、面板关闭不读确认列表可观察；精确 return undefined、原输入数组不变不作为页面目标。 |
| documentContextAndFormLabelsPreserveTypes | 拆分候选 | requirements：需求/Bug 文档右键菜单的可用条件与描述标签可迁；ask 隐藏分支保留。 |

### app-controls-completion：7 条

| 原用例 | 判断 | 页面承接与需要留下的边界 |
| --- | --- | --- |
| searchSchedulingUsesDelayAndEnterCancelsIt | 需补边界 | requirements/search：输入后 Enter 立即搜索且取消待发搜索；精确 249/250ms 需要浏览器普通时钟方案。 |
| itemVisibilityRulesRetainStatusAndTypeMeaning | 页面候选 | requirements：合法各状态需求/Bug 检查按钮、徽标和提交入口，不保留假模型作为业务测试前提。 |
| stopCancellationMakesNoRequest | 需补边界 | dispatch：建立页面可停止的运行，取消真实确认框后检查无停止请求；先验证进程/命令边界。 |
| currentRunIsRequiredAndBoundToResume | 拆分候选 | dispatch：恢复请求携带当前 runId，失败仍显示当前运行；无详情直接调用方法属防御合同，页面检查无入口即可。 |
| probeSingleFlightAndProjectIsolation | 页面候选 | dispatch：验证响应挂起、重复点击、切项目、放行，检查一次请求和新项目内容不变。替代 paint 回调计数。 |
| settingsFailureRetainsDraftAndRestoresBusy | 页面候选 | setting：保存故障保留复选框输入/错误，按钮恢复，再试成功；挂起阶段检查禁用。 |
| selectedVisibleItemsRespectBothSearchAndLane | 页面候选 | requirements/batch：跨档选择后搜索，检查当前操作只处理搜索与档位交集。 |

### app-input-completion：3 条

| 原用例 | 判断 | 页面承接与需要留下的边界 |
| --- | --- | --- |
| shotDraftBusyAndLimits | 拆分候选 | requirements/create：上传 PNG、非法类型、删除、关闭再开及最终附件内容可迁；文件读取忙窗口要验证 I/O 控制，精确 return false 不照搬。 |
| workspaceLinkAvailabilityRules | 页面候选 | tasks：扩展 SC-TASK-10 的路径编码与缺项目边界；宿主存在/缺位/故障主体已具备页面验证方式。 |
| gitSwitchEligibility | 需补边界 | setting：非仓库、dev、feature、切换中按钮状态；检查当前 Git 脚本能否逐例提供这些状态，不能伪造 HTTP 成功。 |

### app-orchestration-completion：3 条

| 原用例 | 判断 | 页面承接与需要留下的边界 |
| --- | --- | --- |
| selectionRules | 页面候选 | requirements/batch：档位间选择独立、全选仅当前档、忙态不能更改选择、清空仅当前档。 |
| previewBeforeInit | 页面候选 | project：非法相对路径零写入；解析绝对路径只预览，确认才初始化，检查请求和磁盘。 |
| latePolicyDoesNotReplaceDrawer | 页面候选 | requirements/detail：A 策略读取挂起后打开 B，再放行 A；检查 B 的依赖/模型信息仍绑定 B。现有模型编辑场景不足以证明此竞态已覆盖。 |

### app-presentation-completion：4 条

| 原用例 | 判断 | 页面承接与需要留下的边界 |
| --- | --- | --- |
| confirmationProgressKeepsStageAndTimeoutRules | 需补边界 | confirms：真实任务记录检查进度/阶段/默认超时/终态不显示进行中；精确 elapsed 及非法时间先核实后端保留与浏览器时钟能力。 |
| confirmationReasonRetainsCompleteOutput | 拆分候选 | confirms：展开原因检查完整 Unicode 原输出、拼接不重复；仅内部计数 n 若页面不显示则另留。 |
| resumeCardOnlyBelongsToOpenAnalysisItem | 需补边界 | confirms：切换条目/类型/确认状态，复制失败后提示词仍可见；需明确剪贴板失败边界，不能手写 resume Map 代替动作。 |
| imageClipboardFilteringRetainsTextPaste | 拆分候选 | requirements/create：真实粘贴文本和图片后检查正文与截图；无效/null ClipboardItem 防御分支另留。 |

### app-residual-completion：11 条

| 原用例 | 判断 | 页面承接与需要留下的边界 |
| --- | --- | --- |
| filterChangeOwnsRenderAndSnapshot | 拆分候选 | requirements/list：切档、刷新、恢复选中档及行内容；非法直接参数和 render 次数另留。 |
| sortChangeNormalizesAndPolls | 拆分候选 | requirements/list：合法排序切换、请求键及行顺序可迁；非法键要区分损坏快照能否进入真实读取路径与仅直接调用。 |
| taskSettingsRetainStrictBooleanDefault | 需补边界 | setting：先核实配置读取是否允许历史非布尔值到达前端，再用文件种子检查默认关闭；服务端已规整的输入不强行从页面制造。 |
| panelDefaultsStayInActionAndPreserveDrafts | 内部/退役组件 | 本例空容器构造、seq/Map 默认值与重复工厂创建保存字段属内部合同；正常面板初态可独立做页面测试，不能证明同一构造合同。 |
| developmentStartUsesServerStatsAndWholeQueue | 需补边界 | tasks：合法依赖阻塞与计划队列种子使候选数、阻塞数、可启动队列不同；搜索不缩小启动集合。后端不生成的 missing-stats 精确兜底另留。 |
| projectPreviewEligibilityAndLabels | 页面候选 | project：注册表读取闸门、路径解析、初始化/导入模式及失败，检查按钮文案和新建资格。 |
| confirmationAndLayoutButtonRules | 页面候选 | confirms/setting：真实文件变化使需重验、空/未定文件集、旧布局迁移及忙态，检查操作按钮。 |
| searchDebounceDefaultIsOwnedByAction | 需补边界 | 与 controls 的搜索防抖合并业务场景；默认值可保留内部合同，精确页面时间待普通时钟方案。 |
| runPaginationAndRetryTargetRules | 需补边界 | dispatch：播种超过一页的运行记录、搜索无命中时总数/更多按钮、继承/显式重试目标；先验证服务端分页种子规模与入口。 |
| beginNewFormKeepsOpenDraftAndClearsOnNewOpening | 拆分候选 | requirements/create：已开表单不清稿、关闭再开清截图、未初始化禁用；ask 隐藏分支保留。 |
| closeProjectPanelClearsConfirmationBeforeFocus | 拆分候选 | project：关闭重开取消移除确认、焦点回到真实触发按钮；精确 hide/remove/focus 回调顺序与无入口 focus=false 另留。 |

### app-rules-completion：3 条

| 原用例 | 判断 | 页面承接与需要留下的边界 |
| --- | --- | --- |
| queueAndRecordSearchRetainTotals | 需补边界 | tasks：真实队列与分页记录种子，检查搜索命中、总数、隐藏数和最近记录顺序；不能靠返回数组就认定不可迁。 |
| terminalRefineNeverShowsWaiting | 拆分候选 | tasks：完成/终止文案与下一条禁用可迁；legacy current 数据需追溯服务端是否仍支持，再决定种子或内部保留。 |
| attributionExcludesCommittedPaths | 需补边界 | confirms：真实已提交/未提交/待归属文件种子，检查批量勾选不含已提交项、汇总和 include 载荷；必要时补 Git 命令边界。 |

### application-composition / application-testing-wiring：5 条

| 原用例 | 判断 | 页面承接与需要留下的边界 |
| --- | --- | --- |
| assemblyIsLazyAndStatefulDomainsAreStable | 拆分候选 | 重复进入不叠加轮询可查实际请求；四个 action 的对象身份、构造不请求、共享容器初始化属内部装配合同。 |
| searchUsesRealDomainAndCurrentInput | 页面候选 | requirements/search：真实输入去空白、项目绑定、结果词和一次搜索请求。 |
| creationUsesOneFactoryAndFreezesRequestProject | 页面候选 | requirements/create：创建闸门、重复点击、项目切换后原项目持久化和新表单不受迟到影响；先以真实 UI 确认允许的切换路径。 |
| pollingUsesExplicitDependenciesWithoutViewGlobals | 拆分候选 | 页面真实加载后的列表与必要请求可迁；「未加载 View 仍能调用」是装配独立性的内部合同，页面测试不能替代。 |
| testingDomainAdapterWiresEvidence | 隐藏/未接线 | testing 装配稳定性与结构化证据读取保留；当前页面没有这个能力的完整入口，不以当前空态测试替代它。 |

## 其余文件的复核方向

下表覆盖全部 80 个保留文件，条数来自当前迁移台账。前九个已在上文逐条展开；其他行是文件级迁移方向，包含混合文件时明确要求拆分，实施前仍需逐断言比对。

| 当前文件（均在 scripts/tests/web-actions/） | 条数 | 复核方向 | 说明 |
| --- | ---: | --- | --- |
| `contract-app-boundary-completion.mjs` | 10 | 拆分/补边界 | 按上文十项处理，业务矩阵不能因 model 返回值而整例保留。 |
| `contract-app-controls-completion.mjs` | 7 | 页面/拆分/补边界 | 按上文七项处理，重点是防抖、验证迟到、失败保稿、当前运行绑定。 |
| `contract-app-input-completion.mjs` | 3 | 页面/拆分/补边界 | 截图生命周期、宿主链接、Git 资格；宿主探测已有页面样例。 |
| `contract-app-orchestration-completion.mjs` | 3 | 页面候选 | 三项均有可见业务结果；补 A/B 抽屉策略迟到竞态。 |
| `contract-app-presentation-completion.mjs` | 4 | 拆分/补边界 | 进度、完整错误、续跑卡片与粘贴；内部计数和无效 API 对象另留。 |
| `contract-app-residual-completion.mjs` | 11 | 混合拆分 | 工厂默认值保留，筛选/排序/项目/确认等页面部分拆出，时钟单列准备。 |
| `contract-app-rules-completion.mjs` | 3 | 拆分/补边界 | 队列总数、终态与文件归属有可见结果；兼容输入先追溯后端。 |
| `contract-application-composition.mjs` | 4 | 混合拆分 | 搜索/创建迁页面，工厂身份与无 View 装配独立性保留。 |
| `contract-application-testing-wiring.mjs` | 1 | 隐藏/未接线 | 结构化 testing 域接线及实例稳定性，按已确认范围保留。 |
| `contract-banner-stack.mjs` | 2 | 隐藏/内部 | 层栈由 files 面包屑消费；当前 files 隐藏，纯函数不变性另属内部。 |
| `contract-batch-flow.mjs` | 3 | 页面候选 | 开发/完善生命周期及文档任务收敛；用有效任务账本和页面操作核实原状态变化。 |
| `contract-batch-refine.mjs` | 2 | 页面候选 | 批次创建、暂停、继续、结束与列表更新；不能因 action 直调而整例保留。 |
| `contract-board-filter.mjs` | 4 | 拆分候选 | 六档过滤/计数/排序选项可页面化；非法直接参数和纯返回结构另留。 |
| `contract-board-snapshot.mjs` | 2 | 拆分候选 | 刷新恢复、版本损坏回退可由持久化浏览状态验证；快照内部 schema 精确结构另留。 |
| `contract-board-sort.mjs` | 2 | 拆分候选 | 五键排序及稳定次序迁页面；非法键透传属于服务端/内部兼容边界，不能硬塞进合法下拉选项。 |
| `contract-board.mjs` | 1 | 页面候选 | 空看板及初始化状态由真实首页承接，逐项核对后退役重复主体。 |
| `contract-build-boundary-completion.mjs` | 7 | 拆分/补边界 | 未保存关闭保护、版本资格、翻译进度、发布/内测、会话复制、合并范围和发布加载；纯模型不变性/Promise 交付时序另留。 |
| `contract-build-doc-rules-migration.mjs` | 10 | 拆分候选 | 自定义文档命名/上限、建议解析分类/应用/过期、决断重读与待处理计数均有页面方向；null 防御和键编码精确合同另留。 |
| `contract-build-edit-migration.mjs` | 2 | 页面候选 | 剩余两例都是刷新保留人工草稿并保存；需在页面打开编辑器后用真实刷新/轮询触发。 |
| `contract-build-lifecycle-completion.mjs` | 2 | 拆分/补边界 | 旧快照与已删版本回退可页面化；重复进入的读取次数/离开后停止请求可观察，精确 timer 身份另留。 |
| `contract-commands-boundary-completion.mjs` | 3 | 拆分候选 | 切命令保/清参数、历史选择、搜索和执行资格可迁；空工厂结构保留。 |
| `contract-commands-migration.mjs` | 8 | 页面/补边界 | 历史恢复、项目隔离、损坏存储、去重、参数校验、危险确认、执行记录丢失均有页面方向；存储不可用与失联需边界控制。 |
| `contract-confirm-lifecycle-migration.mjs` | 7 | 拆分/补边界 | 关闭迟到、六十秒超时、新旧保存忙态、文件归属及先答后确认可迁；停止谓词返回 null/默认观察器返回对象另留。 |
| `contract-confirms-completion.mjs` | 4 | 页面/补边界 | 保持挂起只送说明、续跑单飞/空词/重复制、跨项目迟到；剪贴板失败需控制边界。 |
| `contract-confirms-flow.mjs` | 3 | 拆分候选 | 确认列表、详情、答案、保持挂起与原因归类可迁；无效直接调用守卫另留。 |
| `contract-confirms-verify.mjs` | 4 | 页面/补边界 | 核验指纹、缺核验禁止继续、提交解挂及测试失败；需要可控 Git/测试命令边界，不能真实运行本仓库测试来代替。 |
| `contract-create-attachment.mjs` | 1 | 页面候选 | 真实文件选择、附件预览和创建后的磁盘内容。 |
| `contract-create-bug.mjs` | 1 | 页面候选 | Bug 独立新建及状态/文档持久化。 |
| `contract-create-validation.mjs` | 1 | 页面候选 | 按实际表单输入验证矩阵、错误和零写入；无法由控件产生的异常类型另拆。 |
| `contract-delete-requirement.mjs` | 2 | 拆分候选 | 待接受删除及磁盘/列表结果可迁；非待接受按钮缺位与后端未知 ID 防御分别处理。 |
| `contract-diff-view-rules.mjs` | 11 | 拆分/补边界 | 确认面板已挂载真实 diff；折叠/展开、单双栏、行号、高亮、转义、文件切换可页面化，解析内部对象和缺省容器合同另留，需真实 Git diff 种子。 |
| `contract-discussion-workflows-migration.mjs` | 9 | 隐藏/未接线 | oncall 讨论隐藏，按已确认范围保留，不恢复入口。 |
| `contract-dispatch-flow.mjs` | 6 | 拆分/补边界 | 状态/待处理/日志/提交/宿主探测有真实页面；词汇映射及缺省输入精确返回另留。 |
| `contract-doc-link-completion.mjs` | 2 | 拆分候选 | 真实文档点击演示预检、旧服务 404/断网回退与链接接管可迁；docDemoName/docImageName 的 null 返回另留。 |
| `contract-drafts-completion.mjs` | 3 | 混合复核 | 营销/讨论草稿保留；AI 类型切换需追踪实际归属与可见入口，不能整文件按隐藏处理。 |
| `contract-edit-content.mjs` | 1 | 页面候选 | 待接受条目编辑描述、保存及重新读取文档。 |
| `contract-files-cache-legacy.mjs` | 1 | 隐藏/未接线 | files 隐藏，缓存兼容合同保留。 |
| `contract-files-completion.mjs` | 4 | 隐藏/未接线 | files 层栈、缓存、迟到与图片读取保留。 |
| `contract-form-search-migration.mjs` | 12 | 混合拆分 | req 新建/附件失败/单飞/迟到/搜索三态与项目绑定迁页面；ask 创建与 ask 旧路由分支保留；已退役路由直接调用合同另行区分。 |
| `contract-git-workflow.mjs` | 2 | 页面/补边界 | 初始化开发分支、提交状态与设置提示有页面，核对 Git 边界即可，不能依赖真实仓库操作。 |
| `contract-holds-completion.mjs` | 3 | 页面候选 | 草稿保存不复工、空答拒绝、失败保输入、新旧面板忙态隔离。 |
| `contract-holds-confirms.mjs` | 3 | 拆分候选 | 挂起答复/复工/取消及状态不变可迁；空列表直接方法守卫另留。 |
| `contract-holds-flow.mjs` | 4 | 页面候选 | 列表、时间线、详情、作答/恢复与未答计数。 |
| `contract-init-project.mjs` | 2 | 拆分候选 | 空项目初始化、路径校验有页面；非字符串等控件不可能输入值另留。 |
| `contract-input-rule-completion.mjs` | 6 | 拆分候选 | 分析选择/补充归一、挂起空行、创建 trim/项目资格、搜索和徽标可迁；undefined/精确 null 及后端不可达兼容值另留。 |
| `contract-invalid-transition.mjs` | 1 | 拆分候选 | 页面各状态按钮资格与正常状态变更可迁；直接向后端送非法转换属于 API 合同，不能伪装成点击不存在按钮。 |
| `contract-items-business.mjs` | 5 | 混合拆分 | 需求/Bug 创建、转换/撤销、批量、抽屉与删除迁页面；隐藏 ask 及非法方法参数另留。 |
| `contract-items-doc-link.mjs` | 2 | 拆分候选 | 真实 Markdown 中的演示链接/附件图片可迁，字符串解析缺省返回另留。 |
| `contract-items-doc-rules.mjs` | 3 | 拆分/补边界 | 文档选区引用、行号、快照/提示词的可见链路可迁；parse/match 返回结构与仅隐藏讨论消费的部分另留。 |
| `contract-items-read-completion.mjs` | 4 | 页面候选 | 缺描述节报错、关闭重开迟到、A/B 抽屉隔离、活动文档删除回落均是可见行为；删除文件要受控触发。 |
| `contract-marketing-profile-migration.mjs` | 13 | 隐藏/未接线 | marketing 隐藏，定位/定价/切版/快照合同保留。 |
| `contract-marketing-rules.mjs` | 3 | 隐藏/未接线 | marketing 隐藏，规则与查询合同保留。 |
| `contract-marketing-workflows-migration.mjs` | 5 | 隐藏/未接线 | marketing 隐藏，活动/观察/效果/AI 登记合同保留。 |
| `contract-md-rich-rules.mjs` | 8 | 拆分/补边界 | 可见文档中的图片改写/失败、图表成功/降级可页面化；第三方库加载故障/重渲染需明确边界；无容器等内部防御另留。 |
| `contract-plan-failure.mjs` | 3 | 页面候选 | 计划写入失败保状态、故障解除重试、批量部分成功/失败，沿真实接口故障与磁盘结果验证。 |
| `contract-plan-requirement.mjs` | 2 | 拆分候选 | 已接受需求移入计划可迁；其他档位入口缺位与直接非法请求分别承接。 |
| `contract-prel-release.mjs` | 2 | 混合复核 | 需区分 build 中仍可见的内测链和旧 prel/run 直接 API 守卫；先追踪真实按钮及冻结证据，不因文件名含 release 一概隐藏。 |
| `contract-project-global.mjs` | 3 | 混合拆分 | 项目注册/健康/扫描及可见文件读取消费方可迁；无页面消费的端点合同、隐藏 files 内容留在原层。 |
| `contract-project-manage.mjs` | 8 | 拆分候选 | 切项目、预览/初始化、导入、移除、扫描清理、加载/错误态可迁；精确回调顺序与重复工厂直接调用另留。 |
| `contract-read-docs.mjs` | 1 | 页面候选 | 抽屉真实文档读取与渲染；比较文件内容及读取失败状态。 |
| `contract-release-boundary-completion.mjs` | 2 | 隐藏/未接线 | 旧 release 模块隐藏，资格与草稿合同保留；不与 build 发布混淆。 |
| `contract-release-completion.mjs` | 3 | 隐藏/未接线 | 旧 release 模块隐藏，取消/刷新/确认/恢复合同保留。 |
| `contract-release-plan.mjs` | 3 | 隐藏/未接线 | 旧 release 模块隐藏，环境摘要/账本/产品配置合同保留。 |
| `contract-release-workflows-migration.mjs` | 8 | 隐藏/未接线 | 旧 release 模块隐藏，草稿/预检/启动/项目复位合同保留。 |
| `contract-rename-title.mjs` | 2 | 拆分候选 | 待接受标题修改及 Markdown 同步可迁；非法直接请求和无入口状态守卫另留。 |
| `contract-req-discussion-migration.mjs` | 6 | 隐藏/未接线 | 需求讨论接线受 oncall 隐藏约束，引用/归档/显式应用合同保留。 |
| `contract-restore-completion.mjs` | 4 | 混合拆分 | 启动项目优先级、深链和无效抽屉快照迁页面；讨论恢复与 mount 两例隐藏部分保留。 |
| `contract-search-api.mjs` | 1 | 页面候选 | 创建后真实搜索命中及展示，不因为原例只看 API 数据而保留。 |
| `contract-settings-api.mjs` | 4 | 混合拆分 | 任务/派发设置读写、布局状态有页面；静态命令目录可从命令面板观察，端点精确 schema 与全部目录返回合同另留。 |
| `contract-settings-completion.mjs` | 4 | 页面候选 | 保存/读取跨项目迟到、官网失败保稿、目标保存单飞与返回发布上下文。 |
| `contract-settings-factory-completion.mjs` | 6 | 混合拆分 | 官网/上架目标/派发设置的错误、迟到、忙态和返回迁页面；覆盖率/MEIT 未接线分支保留，内部 seq/缺省模型另留。 |
| `contract-settings-flow.mjs` | 3 | 页面候选 | 任务设置持久化、Git 分支及布局探测从实际设置页验证。 |
| `contract-settings-quality-devtesting.mjs` | 7 | 隐藏/内部 | 六项业务针对未接线的覆盖率/MEIT 控件，另一个缺省模型工厂合同为内部；本轮均保留。 |
| `contract-settings-residual-completion.mjs` | 2 | 拆分候选 | 官网/发布目标按钮可用性、凭据提示与返回来源可迁；精确初值和事件回调先后另留。 |
| `contract-splitter-rules.mjs` | 4 | 内部/退役组件 | S1–S4 针对已退役未加载组件，不重新接入 UI；沿当前保留范围处理。 |
| `contract-task-entry-completion.mjs` | 2 | 页面/补边界 | 快捷建任务、提示词复制和请求打开会话已有 SC-TASK-11 等方向；精确外部协议调用先后需宿主导航观察边界。 |
| `contract-tasks-completion.mjs` | 5 | 拆分/补边界 | 终态原线程续跑/重试/确认终止/刷新失败保旧数据均有页面方向；旧例矛盾运行组合与对象身份另留。 |
| `contract-testing-domain.mjs` | 5 | 隐藏/未接线 | 结构化证据读取/呈现未接入当前页面，按范围保留，不能用空文档页签等价替代。 |
| `contract-time-local-fmt.mjs` | 1 | 拆分/补边界 | 可见模块时间应通过浏览器环境时区验证，当前夹具缺配置；六模块中隐藏模块与精确函数空值合同分别保留。 |
| `contract-view-boundary-migration.mjs` | 7 | 混合拆分 | build 检查、命令执行、新建项目隔离可迁；marketing/release/reqApply 三项隐藏；轮询业务观察与全局计时器精确幂等合同拆分。 |

## 建议的实施顺序与退出条件

1. 先做现成夹具可承接的高价值页面行为：需求列表/新建/编辑与迟到隔离、项目预览、构建编辑刷新保稿、确认草稿/超时、commands 的历史与校验。优先补现有 SC，避免按旧文件一例对一例机械增加页面测试。
2. 再做运行记录/模型配置/文件归属矩阵。先落实有效种子和 OS/命令边界，再做 UI 动作与结果观察。普通防抖时钟、时区、剪贴板失败等列为具体夹具缺口，不作为永久保留理由。
3. 隐藏/未接线及纯内部合同按用户已确认范围保留；静态约束仍在统一文件中，不借本轮引入 ESLint 或恢复功能。一个文件里的可见业务不能被隐藏分支一同扣留。
4. 每条原例先列出业务观察点和仅内部观察点，再对应新增/扩展 SC。新页面测试通过后才更新机器台账及删除/拆分原例；只写目标编号、改文件名前缀、断言总数一致均不满足退出条件。
5. 被保留的合同另列是否持续执行。当前 `action.test.mjs` 仍整体跳过 web-actions/cli-actions，不能将「文件保留」或本轮文档检查视为测试持续通过。迁移前已失败或超时的旧例需先确认真实预期，再编写页面断言。

## 本轮验证

只核对源文件、页面接线、现有 Blackbox 与台账，并更新本单文档。没有运行测试，也没有沿用前次测试结果宣称本轮新迁移通过。文件级表覆盖 80 文件/328 条；逐条分析表覆盖 app/application 的 46 条，其他文件的断言级等价核验尚待实施。
