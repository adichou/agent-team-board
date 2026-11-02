# web-actions 逐例 P 迁移清单

2026-11-02，REQ-20261031-004。**本次仅以 P（正式产品页面）整改。隐藏页面用例只改名标识，不参与本次整改；混合用例只改可见分支。** 旧方案的模块/组件/协议测试宿主已撤销。

方案基线仍列242个追踪编号，便于核销前文；其中90条隐藏排除、148条纯可见、4条混合。纯可见中WA-001/241/242已核实P承接并移除旧注册，因此当前源码57文件、239条：145条纯可见、4条混合、90条隐藏。不能把计划条目当成已迁移。

目标均相对 `scripts/tests/blackbox/`。种子写在隔离卷，故障只注入外部文件/Git/命令/HTTP/浏览器能力边界；动作从真实页面发起。内部对象身份、私有seq、Map、Promise返回等不再逐字段照搬，而改为其产品后果；表中明确写出新的页面验收，不声称P能证明原私有表达式。成功响应来自生产后端，不新增测试用产品入口。

详细规则及环境准备见[统一实施方案](./web-actions-full-migration-plan.md)。文件标识：`contract-hidden-*`整文件排除，`contract-mixed-hidden-*`仅隐藏分支排除，其余剩余业务均按P继续迁移。

## contract-app-boundary-completion.mjs（1个追踪项，已迁完删除）

原标识 `app-boundary-completion.mjs`，SHA-256前缀 `906cbc4b09a5`。原10个用例均已在机器台账登记为blackbox，最后剩余WA-001本轮迁完后删除分类文件；历史身份保留。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-001**<br>`timelineAndAttemptRulesPreserveInputs` | P | [SC-REQ-HOLD-09](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs)、[SC-TASK-15](../../../../scripts/tests/blackbox/tasks/tasks.test.mjs) | 正式时间线展开/重开；已结束开发批次含未知取消类型和同条目两次执行，切记录/概况再离开重进 | 时间线倒序、重开不翻转且事件账本不变；精确“已取消”/第1次且无重试，正常第2次可重试；运行账本不变、零写请求 | 已通过正式页面核验，旧文件已删除 |

## contract-app-controls-completion.mjs（1个追踪项）

原标识 `app-controls-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-app-controls-completion.mjs)，SHA-256前缀 `024d5db7ee8e`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-002**<br>`stopCancellationMakesNoRequest` | P | `tasks/dispatch.test.mjs` | 命令边界保持真实运行，点击停止并取消确认框 | 停止/kill均0，运行卡继续显示运行中 | 待逐条实施与核验 |

## contract-app-residual-completion.mjs（1个追踪项）

原标识 `app-residual-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-app-residual-completion.mjs)，SHA-256前缀 `bde57968312d`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-003**<br>`panelDefaultsStayInActionAndPreserveDrafts` | P | `project/project.test.mjs`<br>`requirements/requirements-edit.test.mjs`<br>`tasks/confirms.test.mjs` | 合法条目分别打开项目、新建、编辑、确认和挂起面板，输入草稿后关闭重开 | 默认模式/空归属/可操作按钮正确；原稿按产品约定保留，不查seq/Map字段 | 待逐条实施与核验 |

## contract-app-rules-completion.mjs（2个追踪项）

原标识 `app-rules-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-app-rules-completion.mjs)，SHA-256前缀 `8733ed6380b9`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-004**<br>`queueAndRecordSearchRetainTotals` | P | `tasks/tasks.test.mjs` | 种子4条队列及7条记录，进入队列/记录页搜索并加载更多 | 匹配与总数分列；最近项顺序正确，总数不随搜索缩小 | 待逐条实施与核验 |
| **WA-005**<br>`attributionExcludesCommittedPaths` | P | `tasks/confirms.test.mjs` | 真实Git产生已提交/未提交候选，批量计入再排除external | 已提交不进入可选归属，补交摘要随选择从2减1；重读磁盘核对范围 | 待逐条实施与核验 |

## contract-application-composition.mjs（2个追踪项）

原标识 `application-composition.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-application-composition.mjs)，SHA-256前缀 `6eb06a9f2efb`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-006**<br>`assemblyIsLazyAndStatefulDomainsAreStable` | P | `site/site-layout.test.mjs`<br>`requirements/requirements-create.test.mjs` | 重复进入任务/确认/新建页面，在响应挂起时重复点击并离开 | 请求不叠加、创建只一次、离开后停止相应轮询；不比较action实例身份 | 待逐条实施与核验 |
| **WA-007**<br>`pollingUsesExplicitDependenciesWithoutViewGlobals` | P | `site/site-layout.test.mjs`<br>`requirements/requirements-create.test.mjs` | 加载正式首页，进入任务并返回，观察请求流水和列表 | 初始加载完整、项目绑定正确、必要读取发生，无空白或重复轮询 | 待逐条实施与核验 |

## contract-hidden-application-testing-wiring.mjs（1个追踪项）

原标识 `application-testing-wiring.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-hidden-application-testing-wiring.mjs)，SHA-256前缀 `118a19edc64a`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-008**<br>`testingDomainAdapterWiresEvidence` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-hidden-banner-stack.mjs（2个追踪项）

原标识 `banner-stack.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-hidden-banner-stack.mjs)，SHA-256前缀 `71175e06d835`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-009**<br>`B1 层栈状态机：openLayer 追加/截断，truncateTo 回跳，均纯函数不改动原栈` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-010**<br>`B2 面包屑派生：crumbOf 逐段产出，首段为根；DEFAULT_PATH 保持 agent-team-board/data` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-build-boundary-completion.mjs（7个追踪项）

原标识 `build-boundary-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-build-boundary-completion.mjs)，SHA-256前缀 `8ea90a66329f`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-011**<br>`buildDialogOwnershipAndUnsavedGuard` | P | `build/build-docs.test.mjs` | 文档有未保存修改，点关闭；保存挂起期间再尝试关闭；最后放弃 | 先提示未保存、忙态行为一致、放弃后关闭且不误保存 | 待逐条实施与核验 |
| **WA-012**<br>`buildVersionAndReviewModels` | P | `build/build-docs.test.mjs` | 打开已发布/合并中版本；审查cn/en和MIGRATION自定义文档 | 删除禁用；缺流程文件显示未总结/未翻译，重开保持一致 | 待逐条实施与核验 |
| **WA-013**<br>`documentButtonsUseActionRules` | P | `build/build-docs.test.mjs` | 种子cn已审/en已译与运行翻译1/4，进入文档步骤 | 翻译和提交按钮资格正确，运行中禁用且显示1/4 | 待逐条实施与核验 |
| **WA-014**<br>`publishAndBetaRulesUseDomainModels` | P | `build/build-publish.test.mjs` | 种子merged版本的发布成功/运行记录及processing内测，查看正式构建页 | 已发布/发布中文案和修复资格正确，OS边界模拟工具而非真实账号 | 待逐条实施与核验 |
| **WA-015**<br>`buildSessionCopySingleFlight` | P | `build/build-answer.test.mjs` | 挂起浏览器剪贴板边界，重复点击正式会话入口再放行 | 复制完成前不开会话，放行后只复制/请求打开各一次 | 待逐条实施与核验 |
| **WA-016**<br>`mergeScopeKeepsClassificationAndDeduplication` | P | `build/build-merge.test.mjs` | 准备两条目共享源码祖先ABC/abc及文档DEF，打开合并范围 | 源码1/文档1/受影响2，重复hash归一，重开/刷新结果稳定 | 待逐条实施与核验 |
| **WA-017**<br>`releaseEntryWaitsForActualRead` | P | `build/build-publish.test.mjs` | 挂起真实发布状态响应，从构建页面打开发布页再放行 | 放行前显示读取中，完成后才展示结果，状态读取一次 | 待逐条实施与核验 |

## contract-build-doc-rules-migration.mjs（10个追踪项）

原标识 `build-doc-rules-migration.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-build-doc-rules-migration.mjs)，SHA-256前缀 `126a9a8cf395`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-018**<br>`req-20260922-003 L4-4` | P | `build/build-docs.test.mjs` | 新增自定义文档：合法名、空/41字符/非法字符/保留名/重复/已有20份 | 合法名规范化；逐项错误与20份上限可见，拒绝不写入 | 待逐条实施与核验 |
| **WA-019**<br>`bug-20260922-002 L4-1` | P | `build/build-docs.test.mjs` | 选cn/en后新增MIGRATION，尝试MIGRATION_EN冲突，再增SECURITY | 语言文件正确展开/移除，冲突不写，普通文档不被识别为自定义组 | 待逐条实施与核验 |
| **WA-020**<br>`req-20260924-004 L4-1` | P | `build/build-docs.test.mjs` | 种子多行LF/CRLF/空行/首尾空白校对结果，查看建议列表 | 建议按序去空白、不截内容，单段不拆、无建议时空态正确 | 待逐条实施与核验 |
| **WA-021**<br>`req-20260924-004 L4-2` | P | `build/build-docs.test.mjs` | 种子第N行/带序号第N行/N、/N:/LN/无行号建议，点击定位 | 跳转行号准确，无行号保留全文建议而不错误定位 | 待逐条实施与核验 |
| **WA-022**<br>`req-20260924-006 L4-1` | P | `build/build-docs.test.mjs` | 种子标准/无行号/删除/缺替换/相同替换建议，查看并应用 | 有意义替换含删除可应用；无替换/相同内容不可应用，预览准确 | 待逐条实施与核验 |
| **WA-023**<br>`req-20260924-006 L4-2` | P | `build/build-docs.test.mjs` | 种子不可达/需登录/404/错别字/语法/长句等建议，查看校对卡 | 待确认/链接/错别字/语法/行文规范分类逐项准确 | 待逐条实施与核验 |
| **WA-024**<br>`req-20260924-006 L4-3` | P | `build/build-docs.test.mjs` | 对三行文档应用行命中/失配/超界/无行号/缺原文建议 | 正确修改只发生一次，过期或无效建议不覆盖文档；文件重读一致 | 待逐条实施与核验 |
| **WA-025**<br>`req-20260924-006 L4-4` | P | `build/build-docs.test.mjs` | 对done两建议逐项接受/拒绝，切换running/failed/新轮次 | 待处理2→1→0；过期已处理；非完成轮次不沿用旧计数 | 待逐条实施与核验 |
| **WA-026**<br>`bug-20260925-002 L4-1` | P | `build/build-docs.test.mjs` | 已有服务端决断，页面再作本地选择，刷新同轮次及切新轮次 | 同轮次不丢本地选择，换轮不串旧决断，无校对时清空 | 待逐条实施与核验 |
| **WA-027**<br>`bug-20260925-002 L4-2` | P | `build/build-docs.test.mjs` | 将文档改为已含建议文本或不同文本，再打开/点击旧建议 | 已应用不重复写；不匹配提示过期；删除建议不误判为已应用 | 待逐条实施与核验 |

## contract-build-edit-migration.mjs（1个追踪项）

原标识 `build-edit-migration.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-build-edit-migration.mjs)，SHA-256前缀 `de87165b3201`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-028**<br>`refreshDoesNotLoseEditedAnswer` | P | `build/build-answer.test.mjs` | 版本AI回答已解析并人工改名，保留正式页面读取响应在途后再返回 | 人工名/说明/原回答保留，点击应用的真实载荷和落盘都是人工稿 | 待逐条实施与核验 |

## contract-build-lifecycle-completion.mjs（2个追踪项）

原标识 `build-lifecycle-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-build-lifecycle-completion.mjs)，SHA-256前缀 `a1b702d6e461`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-029**<br>`restoredLegacyStepAndMissingVersionConverge` | P | `build/build-workflows.test.mjs` | 播种已删除版本和旧link步骤浏览快照后打开构建页 | 回计划、清无效选择/旧查询页码，无不存在版本详情请求 | 待逐条实施与核验 |
| **WA-030**<br>`repeatedLifecycleReconcileDoesNotDuplicateReadOrPoll` | P | `build/build-workflows.test.mjs` | 反复进入文档步骤后离开，受控推进浏览器时钟 | 不叠加读取；离开后不再读，重进可恢复，输入与焦点不丢 | 待逐条实施与核验 |

## contract-commands-boundary-completion.mjs（3个追踪项）

原标识 `commands-boundary-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-commands-boundary-completion.mjs)，SHA-256前缀 `683c279eb4c9`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-031**<br>`commandSelectionAndInputOwnership` | P | `commands/commands.test.mjs` | 选a后换b、填写参数、再选b、填附加参数并选择历史 | 换命令清参，同命令保参，附加参数归一，历史输出正确，全程不运行 | 待逐条实施与核验 |
| **WA-032**<br>`commandListAndEligibilityModel` | P | `commands/commands.test.mjs` | 未初始化/缺必填/填齐/运行挂起四阶段搜索并观察执行按钮 | 目录命中正确，未就绪禁用，填齐启用，运行中再次禁用 | 待逐条实施与核验 |
| **WA-033**<br>`initialStateDefaultsBelongToAction` | P | `commands/commands.test.mjs` | 新上下文打开正式命令页 | 默认最近记录、参数/输出空，不自动执行 | 待逐条实施与核验 |

## contract-confirm-lifecycle-migration.mjs（2个追踪项）

原标识 `confirm-lifecycle-migration.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-confirm-lifecycle-migration.mjs)，SHA-256前缀 `ee22492ee775`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-034**<br>`stopPredicateEndsObservationAfterExactlyOneRead` | P | `tasks/confirms.test.mjs` | 真实确认任务运行时关闭面板，再推进时间并放行旧响应 | 关闭后不继续面板观察、不发布迟到成功，任务全局结果仍可见 | 待逐条实施与核验 |
| **WA-035**<br>`defaultObserverReturnsTerminalTask` | P | `tasks/confirms.test.mjs` | 从正式确认按钮启动真实任务，让命令边界进入成功终态 | 面板显示真实成功结果并释放按钮，终态后不继续空读 | 待逐条实施与核验 |

## contract-confirms-completion.mjs（4个追踪项）

原标识 `confirms-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-confirms-completion.mjs)，SHA-256前缀 `ce171aa12e96`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-036**<br>`latePromptCannotCopyOrMutateNewProject` | P | `tasks/confirms.test.mjs` | A获取续跑提示词挂起，切B并开始新操作，先后放行 | A不覆盖剪贴板/B卡/B忙态；请求绑定原项目，B完成才恢复 | 待逐条实施与核验 |
| **WA-037**<br>`resumeFetchSingleFlightAndEmptyPromptNeverCopies` | P | `tasks/confirms.test.mjs` | 无当前完善批次时打开任务/分析确认相关页面并尝试复制可用内容 | 空态不提供空文本复制；并发操作不追加读取，按钮最终可用 | 待逐条实施与核验 |
| **WA-241**<br>`keepRetainsQueueAndSendsOnlyNote` | P | `tasks/confirms.test.mjs` | 正式分析确认填说明后保持挂起 | 仅1个keep请求且只有note，未保存答案不落盘、仍waiting，按钮恢复 | 已核对P承接，旧注册已退役 |
| **WA-242**<br>`resumePromptCopiesSameFetchedTextAndRecopyDoesNotRequest` | P | `tasks/confirms.test.mjs` | 正式分析确认后让复制失败，点击重新复制恢复 | 同一提示词不重读批次、不重复确认，剪贴板内容一致，卡片保留可恢复 | 已核对P承接，旧注册已退役 |

## contract-diff-view-rules.mjs（11个追踪项）

原标识 `diff-view-rules.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-diff-view-rules.mjs)，SHA-256前缀 `fc64dbf4d996`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-038**<br>`T1 解析 unified diff：行分类与旧/新行号与 git 原文一致（含注记行不计行号）` | P | `tasks/confirms.test.mjs` | 从确认面板打开原两hunk真实Git差异，含note/增删上下文 | 各行类型/旧新行号/原文准确，note不消费行号 | 待逐条实施与核验 |
| **WA-039**<br>`T1b 计数缺省 hunk 头（@@ -1 +1 @@）按 1 行消费推进` | P | `tasks/confirms.test.mjs` | 从确认面板打开缺省count的@@ -1 +1 @@差异 | 删除/新增行号均从1开始，无跨hunk错位 | 待逐条实施与核验 |
| **WA-040**<br>`T2 长段上下文默认折叠（≥8 收中段、头尾各留 3）；短段不折叠；展开后就地展开且不影响其他段` | P | `tasks/confirms.test.mjs` | 打开20行长上下文与短3行段的差异，点击展开 | 只长段折14行，头尾3行保留，短段不折，展开无丢行 | 待逐条实施与核验 |
| **WA-041**<br>`T3 未跟踪新文件：整文件按新增行呈现，头部标注「（新文件，未纳入版本控制）」` | P | `tasks/confirms.test.mjs` | 查看含<b>的三行未跟踪新文件差异 | 新文件提示、全行新增/新行号1..3、旧行号空，文本转义 | 待逐条实施与核验 |
| **WA-042**<br>`T4 统一视图：四类行样式类可区分、行首标记保留、行号列呈现、内容置于 CODE 且转义` | P | `tasks/confirms.test.mjs` | 打开含四类行的差异并选统一视图 | 样式、+/-、双行号和CODE文本正确，不二次转义 | 待逐条实施与核验 |
| **WA-043**<br>`T5 并排视图：成对删除/新增行左右对齐同一行，未配对行单侧呈现，两栏行号正确` | P | `tasks/confirms.test.mjs` | 查看成对2→3及未配对新增行，切并排 | 左右同排、空侧占位、两栏行号/分隔准确，内容与统一视图一致 | 待逐条实施与核验 |
| **WA-044**<br>`T6a 成对行字符级高亮：公共前后缀外的中段标注；纯增删/一致行不高亮` | P | `tasks/confirms.test.mjs` | 准备替换/一致上下文/纯新增/纯删除四种真实文件差异，切换视图 | 只有替换中段高亮，一致/整行增删不出现错误字符片段 | 待逐条实施与核验 |
| **WA-045**<br>`T6b 渲染含 dv-ch 片段；上下文行无 dv-ch` | P | `tasks/confirms.test.mjs` | 在统一和并排视图查看2→3替换及普通上下文 | 替换2/3有字符高亮，上下文没有dv-ch | 待逐条实施与核验 |
| **WA-046**<br>`T7a 挂载：空差异显示「（与 HEAD 一致：无差异——可能已补交入库）」；正常差异渲染标题与切换` | P | `tasks/confirms.test.mjs` | 依次打开空差异和非空差异 | 空态文案/无展开控件；非空有标题、主体及统一/并排切换 | 待逐条实施与核验 |
| **WA-047**<br>`T7b 视图切换：保持展开状态与滚动位置不丢失` | P | `tasks/confirms.test.mjs` | 展开长差异、滚到42，再切并排/统一 | 展开状态与滚动位置保持，内容不丢 | 待逐条实施与核验 |
| **WA-048**<br>`T7c 切换文件：折叠状态按文件重置，视图偏好保留` | P | `tasks/confirms.test.mjs` | a文件展开且选并排，再打开b文件 | b恢复自身折叠状态、保并排偏好、标题正确 | 待逐条实施与核验 |

## contract-hidden-discussion-workflows-migration.mjs（9个追踪项）

原标识 `discussion-workflows-migration.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-hidden-discussion-workflows-migration.mjs)，SHA-256前缀 `cd69be57c7ca`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-049**<br>`draftOverridesPreserveFieldsAndSkipUnselectedOrInvalid` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-050**<br>`emptySelectionAndInvalidDraftNeverWrite` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-051**<br>`partialCreateRetriesOnlyFailedDraftAndSingleFlight` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-052**<br>`organizeOnlyOpensPromptAndDoesNotTerminateDiscussion` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-053**<br>`archiveResumeFollowsFilterAndKeepsPublishedOutcomes` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-054**<br>`rereadRefreshesDetailAndRequestFailureIsRetryable` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-055**<br>`editingRefreshesOnlyListAndDefersDetail` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-056**<br>`lateDetailCannotReplaceAnotherSelection` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-057**<br>`searchReportsTotalAndCurrentFilterWithoutNetwork` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-dispatch-flow.mjs（6个追踪项）

原标识 `dispatch-flow.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-dispatch-flow.mjs)，SHA-256前缀 `a72a0efb34c6`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-058**<br>`dispatchDataConvergence` | P | `tasks/dispatch.test.mjs` | 正式派发面板首次读取后刷新相同数据，编辑可保留输入 | 首刷正确显示设置/空记录，同数据刷新不重置输入焦点或叠加请求 | 待逐条实施与核验 |
| **WA-059**<br>`dispatchPendingConvergence` | P | `tasks/dispatch.test.mjs` | 种子一条真实pending，进入派发再重复读取 | 待处理数量/条目/原因正确且不重复显示 | 待逐条实施与核验 |
| **WA-060**<br>`appendRunLogConvergence` | P | `tasks/dispatch.test.mjs` | 关闭详情、切不同run、打开正确日志、读到EOF后再手动刷新 | 无串日志；UTF-8内容完整；自动不空读、手动可刷新且不重复追加 | 待逐条实施与核验 |
| **WA-061**<br>`commitStatusConvergence` | P | `requirements/requirements-detail.test.mjs` | 列表先无关联提交，再经Git边界形成关联，关/开抽屉观察 | 列表与详情及时收敛，重复读取不丢用户输入，不产生额外提交 | 待逐条实施与核验 |
| **WA-062**<br>`workspaceAppsConvergence` | P | `tasks/tasks.test.mjs` | 卷内Applications宿主有/无，进入任务页、重进及点击重探 | 成功探测缓存不重复读，强制重探有效；loading/失败/布尔结果准确 | 待逐条实施与核验 |
| **WA-063**<br>`domainVocabsAndRules` | P | `tasks/dispatch.test.mjs` | 种子各派发阶段/等待/阻塞/取消和含HTML标题记录，查看筛选与提示 | 词汇与转义准确、取消不可重试、筛选完整；新旧条目刷新不误报 | 待逐条实施与核验 |

## contract-hidden-drafts-completion.mjs（3个追踪项）

原标识 `drafts-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-hidden-drafts-completion.mjs)，SHA-256前缀 `ec8bd819e411`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-064**<br>`marketingInputsOnlyChangeDraftAndDirty` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-065**<br>`aiTypeChangeInvalidatesPreviousTaskAndLoadsCorrectInputs` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-066**<br>`discussionDraftIsScopedAndBusySelectionIsProtected` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-hidden-files-cache-legacy.mjs（1个追踪项）

原标识 `files-cache-legacy.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-hidden-files-cache-legacy.mjs)，SHA-256前缀 `83b0d861c8e6`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-067**<br>`legacyCacheRefresh` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-hidden-files-completion.mjs（4个追踪项）

原标识 `files-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-hidden-files-completion.mjs)，SHA-256前缀 `00ec2e1e5fb0`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-068**<br>`layerStackTruncatesAndReusesCache` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-069**<br>`refreshSingleFlightKeepsFailedLayerCache` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-070**<br>`lateFileCannotReplaceLatestSelection` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-071**<br>`imageUsesRawUrlWithoutTextRead` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-mixed-hidden-form-search-migration.mjs（12个追踪项）

原标识 `form-search-migration.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-mixed-hidden-form-search-migration.mjs)，SHA-256前缀 `ab69a6868e27`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-072**<br>`targetAndTitleRejectBeforeWrite` | P | `requirements/requirements-create.test.mjs` | 项目注册加载/失败时尝试新建，目标就绪后空标题提交 | 未确认无创建请求，空标题提示且不进入忙态 | 待逐条实施与核验 |
| **WA-073**<br>`newItemPayloadAndAcceptedMarker` | P | `requirements/requirements-create.test.mjs` | 新建Bug并接受，标题描述带空白且上传PNG/JPG | 真实载荷归一/含两附件和accept，项目正确，成功落盘且按钮恢复 | 待逐条实施与核验 |
| **WA-074**<br>`discussionCreationUsesBackgroundAndRevealsPrompt` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-075**<br>`attachmentProbeNetworkFailureDoesNotDiscardInput` | P | `requirements/requirements-create.test.mjs` | 附件兼容探测传输失败后从新建表单提交 | 保留附件和输入，允许正确降级，成功一次创建后关闭 | 待逐条实施与核验 |
| **WA-076**<br>`newFormIsSingleFlightAndProjectBound` | P | `requirements/requirements-create.test.mjs` | A新建请求挂起，重复点击后切B，再放A | 只一次A创建，不关闭B表单、不污染B输入，操作最终释放 | 待逐条实施与核验 |
| **WA-077**<br>`creationFailureKeepsFormAndCanRetry` | P | `requirements/requirements-create.test.mjs` | 创建首次500失败，保留输入后点击重试 | 错误准确、原稿/附件保留；重试成功只新增一条 | 待逐条实施与核验 |
| **WA-078**<br>`searchLoadingErrorsAndRetryPreserveOldResults` | P | `requirements/requirements-resilience.test.mjs` | 搜索旧词有结果，新词请求挂起后失败，再重试 | 加载/失败保旧内容与提示，重试显示真实新结果且清错 | 待逐条实施与核验 |
| **WA-079**<br>`newerSearchWinsAgainstLateResponse` | P | `requirements/requirements-resilience.test.mjs` | 旧/新关键词两请求闸门，先放新再放旧 | 始终显示最新搜索词和结果，不被旧响应覆盖 | 待逐条实施与核验 |
| **WA-080**<br>`clearSearchInvalidatesPendingResult` | P | `requirements/requirements-resilience.test.mjs` | 搜索读取在途时清空，再放行 | 搜索提示/结果清空，迟到内容不回流 | 待逐条实施与核验 |
| **WA-081**<br>`taskSearchDoesNotIssueSearchApi` | P | `tasks/tasks.test.mjs` | 进入任务模块并在记录/队列搜索 | 只做对应任务过滤，不调用全局/api/search，不重复启动任务 | 待逐条实施与核验 |
| **WA-082**<br>`outdatedAttachmentRouteRejectsreq` | P | `requirements/requirements-create.test.mjs` | 在正式新建表单上传附件，兼容探测返回旧服务404 | 显示升级/atb serve指引、保表单、零创建请求 | 待逐条实施与核验 |
| **WA-083**<br>`outdatedAttachmentRouteRejectsask` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-git-workflow.mjs（2个追踪项）

原标识 `git-workflow.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-git-workflow.mjs)，SHA-256前缀 `ba72c3e5189d`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-084**<br>`initDevWorkflowLifecycle` | P | `setting/settings.test.mjs` | 正式设置页初始化dev，创建条目后重复检查/初始化 | 分支就绪且操作幂等，主分支按实际提交出生，不新增无关Git提交 | 待逐条实施与核验 |
| **WA-085**<br>`itemStatusFromGitLog` | P | `requirements/requirements-detail.test.mjs` | 从页面创建条目并打开详情的提交记录，重复查询 | 真实hash/时间与Git账本一致，无无关id/重复关联，读取不新增提交 | 待逐条实施与核验 |

## contract-holds-completion.mjs（3个追踪项）

原标识 `holds-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-holds-completion.mjs)，SHA-256前缀 `11f160e9545f`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-086**<br>`answersSavedAsDraftWithoutResuming` | P | `requirements/requirements-holds.test.mjs` | 挂起两问题只填q1与说明，点保存草稿并重开 | 载荷trim且仅answer、未答提示q2、状态仍挂起，按钮恢复 | 待逐条实施与核验 |
| **WA-087**<br>`emptyAnswersRejectAndFailurePreservesInput` | P | `requirements/requirements-holds.test.mjs` | 空答保存，再有效输入但服务故障，恢复后重试 | 空答零写入；故障保输入/显示错误/可重试 | 待逐条实施与核验 |
| **WA-088**<br>`lateSaveCannotReleaseNewPanelBusy` | P | `requirements/requirements-holds.test.mjs` | 旧保存挂起，关闭重开后新保存，再放旧后新 | 旧响应不释放新按钮，不出现旧成功提示；新完成才恢复 | 待逐条实施与核验 |

## contract-holds-confirms.mjs（3个追踪项）

原标识 `holds-confirms.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-holds-confirms.mjs)，SHA-256前缀 `636c5709b9f9`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-089**<br>`holdAnswerResumeLifecycle` | P | `requirements/requirements-holds.test.mjs` | 正式挂起面板答一题尝试复工，再答齐复工 | 未答不能复工，答齐转planned/owner清空，历史仅成功追加、无Git提交 | 待逐条实施与核验 |
| **WA-090**<br>`holdCancelKeepsItemStatus` | P | `requirements/requirements-holds.test.mjs` | 正式挂起面板作废决策，再重开相关列表 | 作废终态可见、条目仍in-progress、不能重复作废，不改条目状态 | 待逐条实施与核验 |
| **WA-091**<br>`confirmsEmptyGuards` | P | `tasks/confirms.test.mjs` | 无确认记录时进入确认页，旧详情读取返回缺记录错误 | 清单空，不提供作答/继续入口；陈旧卡点击显示真实错误而非假表单 | 待逐条实施与核验 |

## contract-holds-flow.mjs（4个追踪项）

原标识 `holds-flow.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-holds-flow.mjs)，SHA-256前缀 `9fa4b8684810`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-092**<br>`refreshHoldListConvergence` | P | `requirements/requirements-holds.test.mjs` | A待决列表读取挂起，切B，再回A | 迟到不覆盖B列表/错误；回A可正常读取，加载态恢复 | 待逐条实施与核验 |
| **WA-093**<br>`timelineAndDetailLoad` | P | `requirements/requirements-holds.test.mjs` | 打开含原因/声明人/q1/q2的挂起卡和时间线 | 事件顺序/声明人/问题/未答2准确，重开一致 | 待逐条实施与核验 |
| **WA-094**<br>`saveAnswersAndResume` | P | `requirements/requirements-holds.test.mjs` | 答q1后尝试复工，再答q2后复工 | 未答提示不写状态；最终planned/owner空、历史只加1条 | 待逐条实施与核验 |
| **WA-095**<br>`holdUnansweredCount` | P | `requirements/requirements-holds.test.mjs` | 已知未答2与无活动决策条目，查看列表及详情徽标 | 数量2/0准确，不被旧缓存串项 | 待逐条实施与核验 |

## contract-init-project.mjs（2个追踪项）

原标识 `init-project.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-init-project.mjs)，SHA-256前缀 `0ac4bd57fc3c`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-096**<br>`initUninitializedProject` | P | `project/project.test.mjs` | 未初始化目录解析后确认初始化，再创建需求 | 目录骨架/计数器/gitignore/注册表/dev正确；首次编号确定，不重复初始化 | 待逐条实施与核验 |
| **WA-097**<br>`initPathGuards` | P | `project/project.test.mjs` | 正式项目表单输入不存在路径和相对路径 | 错误就近准确，零初始化写入/零提交 | 待逐条实施与核验 |

## contract-input-rule-completion.mjs（6个追踪项）

原标识 `input-rule-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-input-rule-completion.mjs)，SHA-256前缀 `fa5cdca1ca7d`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-098**<br>`analysisAnswerMergeAndEmptyFiltering` | P | `tasks/confirms.test.mjs` | 分析五题分别填空/只选/同文本/选加补充/只文本，保存并重开 | 只保存四答，trim且同文不重复，补充格式准确 | 待逐条实施与核验 |
| **WA-099**<br>`holdAnswerTrimDoesNotSaveBlankRows` | P | `requirements/requirements-holds.test.mjs` | 挂起一行只写说明/空答，另一行答与说明有空白，保存 | 空答行不保存，另一行各自trim，重开一致 | 待逐条实施与核验 |
| **WA-100**<br>`newItemInputNormalizationLivesInAction` | P | `requirements/requirements-create.test.mjs` | 新建需求标题/描述带空白，提交后读列表与文档 | 请求与持久化均归一，不丢正文换行 | 待逐条实施与核验 |
| **WA-101**<br>`appCreationOwnsTargetEligibility` | P | `requirements/requirements-create.test.mjs` | 目标项目读取gate时尝试新建，放行后正常提交 | 未确认零创建，就绪绑定当前项目并trim标题 | 待逐条实施与核验 |
| **WA-102**<br>`searchQueryNormalizationIsShared` | P | `requirements/requirements-list.test.mjs` | 输入“ 关键字 ”、纯空白，清空/刷新空搜索 | 查询归一，空输入清空结果且不发无意义远程搜索 | 待逐条实施与核验 |
| **WA-103**<br>`refinementBadgeStatesAndLegacyFallback` | P | `requirements/requirements-list.test.mjs` | 种子accepted三态及旧缺字段/unknown、planned记录 | 三徽标及旧数据回退准确，计划条目不显示完善徽标 | 待逐条实施与核验 |

## contract-mixed-hidden-items-business.mjs（5个追踪项）

原标识 `items-business.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-mixed-hidden-items-business.mjs)，SHA-256前缀 `fb6d0c6f33b7`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-104**<br>`submitNewItemFlows` | P（仅可见分支） | `requirements/requirements-create.test.mjs` | 需求普通创建/Bug创建并接受/带图创建三条正式流程 | 状态submitted/accepted及附件MIME、文档/请求准确；ask隐藏分支本次原样保留 | 待逐条实施与核验 |
| **WA-105**<br>`transitionAndUndoMap` | P | `requirements/requirements-list.test.mjs` | 页面接受、计划及各撤销/驳回操作，查看状态历史 | 合法流转和撤销准确；非法目标没有可执行入口，不直接构造API载荷 | 待逐条实施与核验 |
| **WA-106**<br>`batchTransitions` | P | `requirements/requirements-batch.test.mjs` | 三条目批量接受/计划/移出/驳回，期间重复点击和切项目 | 每单最多一次请求、计数/撤销正确；中断不继续发送或误报完成 | 待逐条实施与核验 |
| **WA-107**<br>`drawerLoadAndDelete` | P | `requirements/requirements-detail.test.mjs` | 打开待接受详情删除，再从列表/旧页面重读 | 标题正确、同步删除提交有hash、条目消失；旧卡错误不伪造详情 | 待逐条实施与核验 |
| **WA-108**<br>`batchEdgePaths` | P | `requirements/requirements-batch.test.mjs` | 空候选、两单在途、状态已变化三组从批量入口提交 | 空态提示、单飞、失资格项失败清单和保勾选均可见且可重试 | 待逐条实施与核验 |

## contract-items-doc-link.mjs（2个追踪项）

原标识 `items-doc-link.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-items-doc-link.mjs)，SHA-256前缀 `e93bc4bbf700`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-109**<br>`demoLinkForms` | P | `requirements/requirements-docs.test.mjs` | README中逐个点击./、裸名、htm及外链/子目录/锚点 | 演示链接改写带project/新页安全属性，非接管链接保持自然导航 | 待逐条实施与核验 |
| **WA-110**<br>`docImageForms` | P | `requirements/requirements-docs.test.mjs` | 打开附件空格/./、子目录/http/data/根相对图片，点击与加载失败 | URL/lazy/灯箱正确，不错误接管外链，坏图原地占位 | 待逐条实施与核验 |

## contract-items-doc-rules.mjs（3个追踪项）

原标识 `items-doc-rules.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-items-doc-rules.mjs)，SHA-256前缀 `ebde7c5dae9a`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-111**<br>`parseAndMatch` | P | `requirements/requirements-docs.test.mjs` | 正式文档渲染原40行复杂Markdown，右键选取各块引用 | 块对应源行/文本准确，松散列表/围栏/表格/引用/hr不串块 | 待逐条实施与核验 |
| **WA-112**<br>`selectionLines` | P | `requirements/requirements-docs.test.mjs` | 真实选中段落第2行、围栏代码和整列表，再生成引用 | 源行4..4、25..25、6..10正确 | 待逐条实施与核验 |
| **WA-113**<br>`docRefBuilding` | P | `requirements/requirements-docs.test.mjs` | 需求、独立Bug、存量归属Bug文档选区/无选区生成引用并复制 | 路径/行号/原文/讨论要求准确，单行不带区间，末尾恰1换行 | 待逐条实施与核验 |

## contract-items-read-completion.mjs（4个追踪项）

原标识 `items-read-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-items-read-completion.mjs)，SHA-256前缀 `3efcb1c3afef`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-114**<br>`missingDescriptionCannotBecomeEditableEmptyDraft` | P | `requirements/requirements-edit.test.mjs` | README缺描述节时打开描述编辑 | 显示缺节错误，不能把读取失败伪装成可保存空稿 | 待逐条实施与核验 |
| **WA-115**<br>`lateEditReadCannotFillReopenedPanel` | P | `requirements/requirements-edit.test.mjs` | 旧编辑读取挂起后关闭重开并填新稿，再放旧响应 | 新稿不被覆盖，请求仍绑定原项目 | 待逐条实施与核验 |
| **WA-116**<br>`staleDrawerCannotReplaceAnotherItem` | P | `requirements/requirements-resilience.test.mjs` | A详情慢、B快，先A后B再放A | 抽屉最终仍B且无旧内容闪回 | 待逐条实施与核验 |
| **WA-117**<br>`deletedActiveDocumentFallsBackToInfo` | P | `requirements/requirements-docs.test.mjs` | 文档活动时由外部文件事件删除，再等待正式轮询 | 回信息页、不留旧正文，不请求不存在文档 | 待逐条实施与核验 |

## contract-hidden-marketing-profile-migration.mjs（13个追踪项）

原标识 `marketing-profile-migration.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-hidden-marketing-profile-migration.mjs)，SHA-256前缀 `c52dac1f205c`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-118**<br>`initializeOnlyAfterExplicitIntent` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-119**<br>`savePositioningClearsDirtyAndRecordsTime` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-120**<br>`conflictAndReloadKeepLocalDraft` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-121**<br>`negativeBudgetPreservesDraftWithoutRequest` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-122**<br>`serverFieldErrorIsPreserved` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-123**<br>`savingIsSingleFlightAndReleasesBusy` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-124**<br>`versionSelectionDoesNotSetCurrentImplicitly` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-125**<br>`savePricingCreatesCandidateWithoutChangingCurrent` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-126**<br>`switchCancelKeepsDraft` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-127**<br>`saveAndSwitchWaitsForAllSaves` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-128**<br>`failedSaveDoesNotSwitchOrDiscard` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-129**<br>`discardAndSwitchDoesNotSave` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-130**<br>`snapshotContainsBrowsingOnlyAndRestoresVersion` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-hidden-marketing-rules.mjs（3个追踪项）

原标识 `marketing-rules.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-hidden-marketing-rules.mjs)，SHA-256前缀 `8adc31a0f3fc`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-131**<br>`validationRules` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-132**<br>`payloadAndUtils` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-133**<br>`dataQueries` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-hidden-marketing-workflows-migration.mjs（5个追踪项）

原标识 `marketing-workflows-migration.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-hidden-marketing-workflows-migration.mjs)，SHA-256前缀 `42060d376fc8`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-134**<br>`activityTransitionValidatesAndDoesNotSendContent` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-135**<br>`activityConflictReloadsBaselineWithoutOverwritingDraft` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-136**<br>`observationValidationAndRevisionRetryKeepInputs` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-137**<br>`effectQueryPreservesEveryFilterAndProject` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-138**<br>`aiRegistrationCopiesPromptAndNeverExecutesIt` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-mixed-hidden-md-rich-rules.mjs（8个追踪项）

原标识 `md-rich-rules.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-mixed-hidden-md-rich-rules.mjs)，SHA-256前缀 `d7485439c401`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-139**<br>`L2-1 relFrom：空基归一 / 基目录拼接 / ../ 轻归一且越层原样交端点拒绝` | P（仅可见分支） | `requirements/requirements-docs.test.mjs` | 正式文档/审查中加载./和相对图片，检查归一与失败占位 | 可见宿主路径与图片请求准确；File Board基目录/越层组合隐藏分支本次保留 | 待逐条实施与核验 |
| **WA-140**<br>`L3-1 图片改写：相对 src 经 imgBase 改写（./ 归一 + lazy + 标记）；协议 / 根相对 / 锚点不动；无 imgBase 不改写` | P | `requirements/requirements-docs.test.mjs` | 当前文档显示相对/协议/根相对/锚点图片，进入有/无base场景 | 相对URL改写/lazy，其他不误改写，缓存回填不重复处理 | 待逐条实施与核验 |
| **WA-141**<br>`L3-2 图片失败占位：error 后原地替换为可见占位（含原路径 / URL），文案经 i18n 现算（中英往返）` | P | `requirements/requirements-docs.test.mjs` | 缺图/越根/超限/外链故障，切中英文查看 | 完整路径/URL和对应占位文案正确，正文仍可读 | 待逐条实施与核验 |
| **WA-142**<br>`L3-3 mermaid 渲染：围栏（含大写）替换为 .md-mermaid 待渲染容器 → 桩渲染成功注入 SVG；strict + startOnLoad:false` | P | `requirements/requirements-docs.test.mjs` | 含大小写mermaid围栏的正式文档，延迟真实库加载 | 加载占位→真实SVG，图表文字不被界面翻译，重复读取不重复渲染 | 待逐条实施与核验 |
| **WA-143**<br>`L3-4 mermaid 失败回退：异步拒绝 / 同步抛错 / 库加载失败 → 源码块 + 可见提示，不向调用方抛错` | P | `requirements/requirements-docs.test.mjs` | 无效mermaid语法与第三方加载/同步/异步故障，从页面打开 | 原因提示+完整源码回退，无白屏/异常传播，重试可恢复 | 待逐条实施与核验 |
| **WA-144**<br>`L3-5 plantuml 降级：提示条 + 源码（非裸源码），不注入 mermaid 库` | P | `requirements/requirements-docs.test.mjs` | 正式文档含plantuml围栏 | 显示不支持本地渲染说明+完整源码，不加载mermaid或发送在线请求 | 待逐条实施与核验 |
| **WA-145**<br>`L3-6 幂等与缓存回填：已渲染不重跑；data-pending 重跑；data-md-keep 源码块不二次包裹` | P | `requirements/requirements-docs.test.mjs` | 切文档页签并回填图表缓存，重复打开成功/失败图表 | 成功不重复渲染、未完成可恢复、失败源码不层层包裹 | 待逐条实施与核验 |
| **WA-146**<br>`L3-7 健壮性：容器缺失 / 无 querySelectorAll / 普通代码块均不影响、不抛错` | P | `requirements/requirements-rich.test.mjs` | 打开普通代码文档，并在增强响应在途时关闭/切抽屉 | 普通pre/code内容不变；无容器时迟到不白屏/不报页面错误 | 待逐条实施与核验 |

## contract-plan-failure.mjs（3个追踪项）

原标识 `plan-failure.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-plan-failure.mjs)，SHA-256前缀 `2098109e54f7`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-147**<br>`writeFailureKeepsSubmitted` | P | `requirements/requirements-batch.test.mjs` | 页面创建一条后故障注入实际status写入，再点接受 | 仍submitted/历史1/提交1，错误真实可见 | 待逐条实施与核验 |
| **WA-148**<br>`retryAfterFaultCleared` | P | `requirements/requirements-batch.test.mjs` | 接受写失败后撤销故障从页面重试 | 只成功一次历史，updatedAt与受控时间一致，重读无副作用 | 待逐条实施与核验 |
| **WA-149**<br>`partialFailureMixedResults` | P | `requirements/requirements-batch.test.mjs` | 两accepted批量计划，第二写失败后只重试失败项 | 第一不再被触及，第二最终planned，计数/历史/请求次数正确 | 待逐条实施与核验 |

## contract-plan-requirement.mjs（2个追踪项）

原标识 `plan-requirement.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-plan-requirement.mjs)，SHA-256前缀 `0556be372a24`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-150**<br>`planAcceptedRequirement` | P | `requirements/requirements-list.test.mjs` | 从页面新建→接受→计划，重复读状态与列表 | owner空、更新时间/三段历史准确，不产生无关提交 | 待逐条实施与核验 |
| **WA-151**<br>`planGuardRejectsUnacceptedItem` | P | `requirements/requirements-list.test.mjs` | submitted条目尝试可见状态操作，接受后再移计划 | 未接受无计划入口/不发planned请求；接受后才能正常计划 | 待逐条实施与核验 |

## contract-hidden-prel-release.mjs（2个追踪项）

原标识 `prel-release.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-hidden-prel-release.mjs)，SHA-256前缀 `5a5e5642219d`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-152**<br>`prelFromBuildFreezeChain` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-153**<br>`prelRunGuards` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-mixed-hidden-project-global.mjs（3个追踪项）

原标识 `project-global.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-mixed-hidden-project-global.mjs)，SHA-256前缀 `2182eddbd6c2`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-154**<br>`healthAndScanBaseline` | P | `project/project.test.mjs` | 正式页面加载健康/项目探测并扫描，任务页探测宿主 | 列表/扫描汇总与真实请求/进程环境一致，读取不产生Git提交 | 待逐条实施与核验 |
| **WA-155**<br>`fsEndpointsReadSeededFiles` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-156**<br>`projectRegistryRoundtrip` | P | `project/project.test.mjs` | 正式项目面板导入、预览、移出及再次扫描 | 未初始化/不存在给准确错误，注册去重、移出不删磁盘、现代布局不误迁移 | 待逐条实施与核验 |

## contract-project-manage.mjs（8个追踪项）

原标识 `project-manage.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-project-manage.mjs)，SHA-256前缀 `020bdc252ab9`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-157**<br>`switchProjectIsolationAndCallbacks` | P | `project/project.test.mjs` | A有抽屉/任务/搜索时切B，再同项切换和返回A | 所有旧域画面/请求/快照正确隔离，同项不叠加轮询 | 待逐条实施与核验 |
| **WA-158**<br>`previewAndInitProjectFlow` | P | `project/project.test.mjs` | 正式项目面板预览/确认初始化/复检 | 预览零写，确认仅一次，目录/计数/Git/注册一致，重复入口不误写 | 待逐条实施与核验 |
| **WA-159**<br>`importProjectFlow` | P | `project/project.test.mjs` | 导入未初始化目录失败，再导入已初始化B并重复导入 | 正确提示/切B/注册去重，重复导入仍刷新当前列表 | 待逐条实施与核验 |
| **WA-160**<br>`removeProjectFlow` | P | `project/project.test.mjs` | 分别移非当前、当前、最后一个项目 | 保持当前/切剩余/无项目空态准确，记忆和抽屉正确收口 | 待逐条实施与核验 |
| **WA-161**<br>`scanAndRemoveMissingFlow` | P | `project/project.test.mjs` | 扫描存在/失效目录后批量移失效，再测试全部失效 | 只移失效且不删文件；全失效清空当前项目，汇总不误报 | 待逐条实施与核验 |
| **WA-162**<br>`refreshProjectRegistryStateTransitions` | P | `project/project.test.mjs` | 注册表非空→空，读取故障时保旧列表，恢复后重试 | loading/ok/empty/error明确区分，失败不清表 | 待逐条实施与核验 |
| **WA-163**<br>`applyProjectListConvergence` | P | `project/project.test.mjs` | 正式项目面板依次呈现单项目/空注册表/损坏注册表并重试 | 选择器/目标条同步，空态不伪装错误、损坏有错误提示且不白屏 | 待逐条实施与核验 |
| **WA-164**<br>`scanSilentPropagation` | P | `project/project.test.mjs` | 常规扫描后执行会触发生产静默复扫的项目操作 | 首次检测中提示、复扫不覆盖完成提示，行结果最终一致 | 待逐条实施与核验 |

## contract-hidden-release-boundary-completion.mjs（2个追踪项）

原标识 `release-boundary-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-hidden-release-boundary-completion.mjs)，SHA-256前缀 `524c4fe185af`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-165**<br>`releaseReadinessPreservesTargetStages` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-166**<br>`releaseDraftNormalizationAndCancellation` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-hidden-release-completion.mjs（3个追踪项）

原标识 `release-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-hidden-release-completion.mjs)，SHA-256前缀 `d2eff8b1b514`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-167**<br>`cancelAndRefreshConvergeThroughOwnedFlows` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-168**<br>`planConfirmationBindsSelectedPlanAndDoesNotDoubleStart` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-169**<br>`invalidRestoredRunFallsBackWithoutRequest` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-hidden-release-plan.mjs（3个追踪项）

原标识 `release-plan.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-hidden-release-plan.mjs)，SHA-256前缀 `c8f5ad4ac664`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-170**<br>`releaseEnvSummary` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-171**<br>`releaseRunLedger` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-172**<br>`productReleaseStateAndConfig` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-hidden-release-workflows-migration.mjs（8个追踪项）

原标识 `release-workflows-migration.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-hidden-release-workflows-migration.mjs)，SHA-256前缀 `0cb0f44d2454`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-173**<br>`saveDraftPreservesExactConfiguration` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-174**<br>`precheckWaitsForPlanAndNeverStartsAutomatically` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-175**<br>`precheckFailureKeepsDraftAndAllowsRetry` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-176**<br>`createSingleFlightReleasesBusyAfterCompletion` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-177**<br>`productConfigTrimsInputAndPreservesDraftOnFailure` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-178**<br>`productPlanIsReadOnlyUntilExplicitConfirmation` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-179**<br>`refreshFailureRetainsLastReadableList` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-180**<br>`projectResetCancelsOwnedPollAndDrafts` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-hidden-req-discussion-migration.mjs（6个追踪项）

原标识 `req-discussion-migration.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-hidden-req-discussion-migration.mjs)，SHA-256前缀 `f2971fbed9ed`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-181**<br>`unchangedDraftPreservesUncheckedItemsAndNewDraftResetsSelection` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-182**<br>`readerParsesRealSourceLinesAndRetainsBlocksOnFailure` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-183**<br>`quoteSnapshotPrecedesClipboardAndFallbackContainsExactSource` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-184**<br>`failedQuoteSnapshotDoesNotBlockCopyFallback` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-185**<br>`archiveNeverAppliesREADMEChangesAndApplyIsExplicitAndIdempotent` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-186**<br>`refreshFailureKeepsResultsAndOnlyRendersChangedError` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-mixed-hidden-restore-completion.mjs（4个追踪项）

原标识 `restore-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-mixed-hidden-restore-completion.mjs)，SHA-256前缀 `50893863ed6f`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-187**<br>`bootProjectPreferenceAndDeepLinkPrecedence` | P | `site/site-layout.test.mjs` | 准备URL/记忆/default组合及合法/非法view后导航 | 项目和视图优先级正确，非法值回安全页面，不直接调用resolver | 待逐条实施与核验 |
| **WA-188**<br>`snapshotRejectsDeletedDrawerAndInvalidModes` | P | `site/site-layout.test.mjs` | 浏览状态含已删条目/非法模式/旧搜索词后刷新 | 回status/develop、搜索词恢复、无失效抽屉读取 | 待逐条实施与核验 |
| **WA-189**<br>`discussionRestoreLoadsAndCloseClearsOnlyDetail` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-190**<br>`reqMountPreservesSameRequirementAndResetsChangedOne` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-settings-api.mjs（4个追踪项）

原标识 `settings-api.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-settings-api.mjs)，SHA-256前缀 `e871ac4627a3`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-191**<br>`taskSettingsRoundtrip` | P | `setting/settings.test.mjs` | 正式设置页读取/切换autoPlan并刷新两次 | 默认关闭、保存生效、文件持久化且Git不新增；不再发送干扰agents载荷 | 待逐条实施与核验 |
| **WA-192**<br>`dispatchSettingsRoundtrip` | P | `tasks/dispatch.test.mjs` | 正式派发设置页读取默认，保存启用/30分钟，再填超范围 | 默认/保存/校验就近正确，错误不改已保存配置；不手工送敏感字段 | 待逐条实施与核验 |
| **WA-193**<br>`cliCommandsStatic` | P | `commands/commands.test.mjs` | 正式命令目录遍历分组并搜索Agent专属前缀 | 公开命令名称/说明齐全，Agent命令无执行入口，零意外执行 | 待逐条实施与核验 |
| **WA-194**<br>`layoutStateProbe` | P | `setting/settings.test.mjs` | 正式设置查看现代/旧布局、项目面板输入非法路径 | 布局提示/迁移资格与磁盘一致，非法路径不启动探测写入 | 待逐条实施与核验 |

## contract-settings-completion.mjs（4个追踪项）

原标识 `settings-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-settings-completion.mjs)，SHA-256前缀 `2fe95c4f1035`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-195**<br>`saveAfterProjectSwitchReleasesItsBusyWithoutReplacingNewDraft` | P | `setting/settings.test.mjs` | A官网保存挂起后切B，在B再编辑保存，放行A | B草稿不受旧响应影响，旧操作不占住B保存按钮，请求绑定各自项目 | 待逐条实施与核验 |
| **WA-196**<br>`homepageSaveFailureKeepsInputAndRetryConverges` | P | `setting/settings.test.mjs` | 官网路径带空白保存失败后重试 | 失败保原输入/错误，成功以真实归一结果重读，无旧错误残留 | 待逐条实施与核验 |
| **WA-197**<br>`staleHomepageReadCannotOverwriteNewProject` | P | `setting/settings.test.mjs` | A官网读取慢，切B加载后放A | B表单仍是B配置，旧响应不回写 | 待逐条实施与核验 |
| **WA-198**<br>`targetSaveSingleFlightAndReleaseContextPreserved` | P | `setting/settings.test.mjs` | 从发布到设置保留来源，目标保存在途重复点击 | 一次保存、目标/来源保留、返回正式发布版本正确 | 待逐条实施与核验 |

## contract-mixed-hidden-settings-factory-completion.mjs（6个追踪项）

原标识 `settings-factory-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-mixed-hidden-settings-factory-completion.mjs)，SHA-256前缀 `e988ccf8bd29`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-199**<br>`seqAndOwnershipBranches` | P（仅可见分支） | `setting/settings.test.mjs` | 官网/发布目标的A/B读取或保存先后返回成功/失败 | 只当前操作更新表单/提示/忙态；覆盖率/开发规范隐藏分支本次保留 | 待逐条实施与核验 |
| **WA-200**<br>`homepageAndReleaseLoadBranches` | P | `setting/settings.test.mjs` | 官网/目标加载、迟到、故障重试与ASC凭据缺位/存在 | loading与禁用/none默认/错误/返回资格准确，不比较内部模型字段 | 待逐条实施与核验 |
| **WA-201**<br>`homepageAndReleaseSaveBranches` | P | `setting/settings.test.mjs` | 正式官网/目标表单保存中改值/重复点击，跨项目后放旧成功/失败 | 在途禁用、失败保稿、旧项目不串提示，重试真实持久化 | 待逐条实施与核验 |
| **WA-202**<br>`returnToReleaseAndDispatchSettings` | P | `setting/settings.test.mjs` | 从无来源/同项目/跨项目发布配置导航返回，并重入派发设置 | 无来源不显示返回；有来源回正确项目/版本，缓存与失败重试正确 | 待逐条实施与核验 |
| **WA-203**<br>`renderSettingsViewFlowAndPresentationBranches` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-204**<br>`newToggleLateAndPolicyDocStatusBranches` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-settings-flow.mjs（3个追踪项）

原标识 `settings-flow.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-settings-flow.mjs)，SHA-256前缀 `3f0f8c18c9eb`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-205**<br>`taskSettingsRoundtrip` | P | `setting/settings.test.mjs` | 正式任务设置开关保存重载，再注入保存故障 | 持久化正确、失败保勾选/可重试，不手工构造bogus布尔载荷 | 待逐条实施与核验 |
| **WA-206**<br>`gitBranchFlow` | P | `setting/settings.test.mjs` | 正式设置读取分支，点切dev后重读 | 分支状态与Git一致，读取完成/错误态恢复 | 待逐条实施与核验 |
| **WA-207**<br>`layoutDetect` | P | `setting/settings.test.mjs` | 正式设置检测布局，切到失效项目并重试 | 正常显示现代布局；失效显示真实错误而非旧数据/永久loading | 待逐条实施与核验 |

## contract-hidden-settings-quality-devtesting.mjs（7个追踪项）

原标识 `settings-quality-devtesting.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-hidden-settings-quality-devtesting.mjs)，SHA-256前缀 `1829c4dfdce0`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-208**<br>`factoryToleratesMissingModels` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-209**<br>`branchCoverageRoundtrip` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-210**<br>`branchCoverageFailureKeepsInputAndSingleFlight` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-211**<br>`developmentTestingDraftSaveAndClose` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-212**<br>`meitInvalidSelectionRejectedKeepsDraft` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-213**<br>`lateResponseCannotOverwriteSwitchedProject` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-214**<br>`loadFailureAndGithubConfirmation` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-settings-residual-completion.mjs（2个追踪项）

原标识 `settings-residual-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-settings-residual-completion.mjs)，SHA-256前缀 `5b0c9328ceba`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-215**<br>`settingsDefaultsAndAvailability` | P | `setting/settings.test.mjs` | 新上下文进入官网/目标设置，观察加载/就绪/保存忙态 | 默认目标none、按钮禁用→启用→禁用，凭据说明准确 | 待逐条实施与核验 |
| **WA-216**<br>`publishContextIsStoredBeforeNavigation` | P | `setting/settings.test.mjs` | 从正式构建发布进入设置再返回 | 设置来源保留，立即显示返回入口，回到原项目和版本 | 待逐条实施与核验 |

## contract-hidden-splitter-rules.mjs（4个追踪项）

原标识 `splitter-rules.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-hidden-splitter-rules.mjs)，SHA-256前缀 `295c65d3551d`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-217**<br>`S1 范围夹取：下限 180，超 50% 上限封顶，极窄窗口保 180` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-218**<br>`S2 双约束上限：正常宽度取 min(视口50%, 视口-保底预算)` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-219**<br>`S3 记忆恢复：parseStoredWidth 合法值夹取，非法/缺失返回 null` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-220**<br>`S4 拖拽交互：down 记起点，move 实时夹取，up 提交恰一次；未按下不触发；cancel 同 up；dblclick 重置` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |

## contract-task-entry-completion.mjs（2个追踪项）

原标识 `task-entry-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-task-entry-completion.mjs)，SHA-256前缀 `65fc1f929fef`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-221**<br>`copyPrecedesSessionOpenAndFetchFailureStillOpens` | P | `tasks/tasks.test.mjs` | 正式会话入口先复制提示词再请求打开，另读取503 | 内容/顺序正确，失败仍按产品约定反馈和请求打开，无真实外部应用启动 | 待逐条实施与核验 |
| **WA-222**<br>`laneQuickEntryDispatchesByLaneAndReleasesBusy` | P | `requirements/requirements-tasks.test.mjs` | 已接受条目点击快捷完善，剪贴板拒绝 | 任务创建一次、忙态释放、明确已创建但复制失败 | 待逐条实施与核验 |

## contract-tasks-completion.mjs（5个追踪项）

原标识 `tasks-completion.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-tasks-completion.mjs)，SHA-256前缀 `b766df42aba4`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-223**<br>`terminalBlockedUsesContinuationAndDoesNotRecreate` | P | `tasks/tasks.test.mjs` | 真实终态blocked运行点击继续原线程 | 载荷绑定原run/身份，复制真实提示词、不重建批次 | 待逐条实施与核验 |
| **WA-224**<br>`blockedFallbackNoneDoesNotWriteOrCopyAgain` | P | `tasks/tasks.test.mjs` | 已有可续接活动记录时点击受阻续跑 | 真实fallback提示准确，不重复创建或复制，不用手写矛盾运行模型 | 待逐条实施与核验 |
| **WA-225**<br>`activeRetryAndTerminalRefineHaveDifferentPayloads` | P | `tasks/tasks.test.mjs` | 分别从开发active重试和完善终态重建 | 两类真实请求runId/ids区分，复制相应提示词，不串业务 | 待逐条实施与核验 |
| **WA-226**<br>`abortRequiresExplicitConfirmation` | P | `tasks/tasks.test.mjs` | 正式任务终止先取消再确认 | 取消零请求，确认恰一次、列表真实终止且可继续操作 | 待逐条实施与核验 |
| **WA-227**<br>`globalFailureKeepsPreviousDataAndRetryClearsError` | P | `tasks/tasks.test.mjs` | 全局任务读取503后恢复重试 | 旧可读结果保留、错误明确，恢复清错/loading结束 | 待逐条实施与核验 |

## contract-mixed-hidden-testing-domain.mjs（5个追踪项）

原标识 `testing-domain.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-mixed-hidden-testing-domain.mjs)，SHA-256前缀 `f67e36d9a5e4`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-228**<br>`evidenceLoadAndPresentation` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-229**<br>`emptyAndStaleEvidence` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-230**<br>`failureKeepsOldDataAndLateDrop` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-231**<br>`refreshEntryPoints` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-232**<br>`drawerTabRules` | P | `requirements/requirements-detail.test.mjs` | 正式需求/Bug详情在report/licenses/旧页签快照各场景切换 | 实际页签顺序/中文标签/旧别名恢复正确；结构化证据及disc隐藏内容本次保留 | 待逐条实施与核验 |

## contract-mixed-hidden-time-local-fmt.mjs（1个追踪项）

原标识 `time-local-fmt.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-mixed-hidden-time-local-fmt.mjs)，SHA-256前缀 `8d277c94eb3e`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-233**<br>`六模块 fmtTime：Asia/Shanghai / America/Los_Angeles / UTC 三时区本地化、跨年、显式偏移与空值` | P（仅可见分支） | `site/timezones.test.mjs` | 三个独立浏览器时区中打开正式首页/构建时间字段，含跨年/偏移/空值 | 显示精度和固定预期一致；其余四隐藏模块本次不整改 | 待逐条实施与核验 |

## contract-mixed-hidden-view-boundary-migration.mjs（7个追踪项）

原标识 `view-boundary-migration.mjs`；[当前文件](../../../../scripts/tests/web-actions/contract-mixed-hidden-view-boundary-migration.mjs)，SHA-256前缀 `77134284279c`。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-234**<br>`buildCheck` | P | `build/build-publish.test.mjs` | 正式构建选已完成条目并执行发布检查，到二次确认止 | 仅done候选、真实三读取/写链、指纹绑定，不自动start | 待逐条实施与核验 |
| **WA-235**<br>`marketingConflict` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-236**<br>`releasePrecheck` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-237**<br>`commandExecution` | P | `commands/commands.test.mjs` | 正式命令页list填类型req和--json后执行 | 实际args/成功输出/最近与历史准确，按钮恢复，不替换fetch | 待逐条实施与核验 |
| **WA-238**<br>`reqApplyConflict` | 隐藏排除 | — | 不启动测试宿主，不恢复生产入口，不改原测试正文。 | 以文件名明确标识；混合文件中的本条隐藏项同样排除。 | 本次不整改 |
| **WA-239**<br>`newFormProjectIsolation` | P | `requirements/requirements-create.test.mjs` | A新建在途双击并切B，再放响应 | 只一次创建绑定A，不关闭B表单、不污染新草稿 | 待逐条实施与核验 |
| **WA-240**<br>`boardPolling` | P | `site/site-layout.test.mjs` | 反复进入正式页面与任务面板，受控推进2秒轮询，再离开 | 唯一轮询节拍、不叠加；离开相应面板后不继续读取；不检查timer句柄 | 待逐条实施与核验 |

## 本轮落实

- 26个文件仅改名分类：17个纯隐藏、9个混合；其余31个保留文件均为当前P整改范围。重命名不算迁移。
- 现有Blackbox中四处直接API检查已改为实际页面操作，保留观察真实请求与文件/Git结果。
- WA-241/242已由SC-CONFIRM-03/16承接，并补按钮恢复/重复制不重读断言后移除旧注册。
- WA-001由SC-REQ-HOLD-09/SC-TASK-15承接后，contract-app-boundary-completion.mjs整文件删除。
- 其余149条当前可见/混合旧例尚未全部迁移完成，不宣称全部Blackbox已完成整改。
