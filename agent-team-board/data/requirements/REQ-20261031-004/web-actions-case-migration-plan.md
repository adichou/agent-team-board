# web-actions 逐例 P 迁移清单

2026-11-02，REQ-20261031-004。**本次仅以 P（正式产品页面）整改。隐藏页面用例只改名标识，不参与本次整改；混合用例只改可见分支。** 旧方案的模块/组件/协议测试宿主已撤销。

方案基线保留 242 个追踪编号：140 条已有正式页面黑盒承接；96 条单独登记的隐藏断言按用户决定退役；6 条因已登记缺陷保留旧例。部分受阻旧例自身包含隐藏断言，暂随原例保留。完整机器台账共保留 379 个历史身份。

目标均相对 `scripts/tests/blackbox/`。种子写在隔离卷，故障只注入外部文件/Git/命令/HTTP/浏览器能力边界；动作从真实页面发起。内部对象身份、私有seq、Map、Promise返回等不再逐字段照搬，而改为其产品后果；表中明确写出新的页面验收，不声称P能证明原私有表达式。成功响应来自生产后端，不新增测试用产品入口。

详细规则及环境准备见[统一实施方案](./web-actions-full-migration-plan.md)。纯隐藏文件已退役；混合文件及缺陷受阻旧例保留。

## app-boundary-completion.mjs（原文件已退役）

原标识 `app-boundary-completion.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-001**<br>`timelineAndAttemptRulesPreserveInputs` | P | [SC-REQ-HOLD-09](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs)<br>[SC-TASK-15](../../../../scripts/tests/blackbox/tasks/tasks.test.mjs) | 正式时间线展开/重开；已结束开发批次含未知取消类型和同条目两次执行，切记录/概况再离开重进 | SC-REQ-HOLD-09通过正式挂起时间线核验倒序、重开稳定及原始事件账本不变；SC-TASK-15通过正式AI开发记录页核验未知取消类型精确显示已取消、首次/第二次执行次数、取消无重试而未取消可重试，切页与重开后账本不变且零写请求。 | 已迁移，目标用例已核验 |

## app-controls-completion.mjs（原文件已退役）

原标识 `app-controls-completion.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-002**<br>`stopCancellationMakesNoRequest` | P | [SC-DISPATCH-16](../../../../scripts/tests/blackbox/tasks/dispatch-running.test.mjs) | 命令边界保持真实运行，点击停止并取消确认框 | 通过正式派发页面启动真实调度和受控外部子进程，当前运行出现后点停止并取消，stop请求0且运行仍running；生产模块全文，仅重绑子进程/信号IO。 | 已迁移，目标用例已核验 |

## app-residual-completion.mjs（原文件已退役）

原标识 `app-residual-completion.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-003**<br>`panelDefaultsStayInActionAndPreserveDrafts` | P | [SC-PROJECT-17](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-CONFIRM-13](../../../../scripts/tests/blackbox/tasks/confirms.test.mjs)<br>[SC-REQ-EDIT-06](../../../../scripts/tests/blackbox/requirements/requirements-edit.test.mjs)<br>[SC-REQ-HOLD-02](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs) | 合法条目分别打开项目、新建、编辑、确认和挂起面板，输入草稿后关闭重开 | 默认初始化模式、确认归属未选不提交、编辑失败保留草稿、挂起保存入口可用经正式面板观察；不再断言不可见seq数字与容器Map类型。 | 已迁移，目标用例已核验 |

## app-rules-completion.mjs（原文件已退役）

原标识 `app-rules-completion.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-004**<br>`queueAndRecordSearchRetainTotals` | P | [SC-TASK-19](../../../../scripts/tests/blackbox/tasks/tasks.test.mjs) | 种子4条队列及7条记录，进入队列/记录页搜索并加载更多 | 正式开发页面四项待处理筛词后保留三项、最近两项逆序；服务器七条记录首屏五条，筛词后显示一条但远端总数仍七；不请求搜索API、不写任务。 | 已迁移，目标用例已核验 |
| **WA-005**<br>`attributionExcludesCommittedPaths` | P | [SC-CONFIRM-23](../../../../scripts/tests/blackbox/tasks/confirms.test.mjs) | 真实Git产生已提交/未提交候选，批量计入再排除external | 正式确认面板实际Git已入库路径不进入候选，批量计入仅待定共享路径，范围2→1随逐项排除减少；无隐式确认或文件写入。 | 已迁移，目标用例已核验 |

## application-composition.mjs（原文件已退役）

原标识 `application-composition.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-006**<br>`assemblyIsLazyAndStatefulDomainsAreStable` | P | [SC-SITE-03](../../../../scripts/tests/blackbox/site/site-layout.test.mjs)<br>[SC-REQ-CREATE-07](../../../../scripts/tests/blackbox/requirements/requirements-create.test.mjs)<br>[SC-CONFIRM-10](../../../../scripts/tests/blackbox/tasks/confirms.test.mjs) | 重复进入任务/确认/新建页面，在响应挂起时重复点击并离开 | 真实应用重复进入命令/需求模块，每2秒board/holds/commit索引/待派发各读一次，离开页面停读且零写；新建防重与确认忙态分别由页面竞态用例承接。不再断言闭包对象身份、seq或测试宿主装配零读取。 | 已迁移，目标用例已核验 |
| **WA-007**<br>`pollingUsesExplicitDependenciesWithoutViewGlobals` | P | [SC-SITE-03](../../../../scripts/tests/blackbox/site/site-layout.test.mjs) | 加载正式首页，进入任务并返回，观察请求流水和列表 | 真实应用重复进入命令/需求模块，每2秒board/holds/commit索引/待派发各读一次，离开页面停读且零写；新建防重与确认忙态分别由页面竞态用例承接。不再断言闭包对象身份、seq或测试宿主装配零读取。 | 已迁移，目标用例已核验 |

## contract-hidden-application-testing-wiring.mjs（隐藏用例已退役）

原标识 `application-testing-wiring.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-008**<br>`testingDomainAdapterWiresEvidence` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## contract-hidden-banner-stack.mjs（隐藏用例已退役）

原标识 `banner-stack.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-009**<br>`B1 层栈状态机：openLayer 追加/截断，truncateTo 回跳，均纯函数不改动原栈` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-010**<br>`B2 面包屑派生：crumbOf 逐段产出，首段为根；DEFAULT_PATH 保持 agent-team-board/data` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## build-boundary-completion.mjs（原文件已退役）

原标识 `build-boundary-completion.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-011**<br>`buildDialogOwnershipAndUnsavedGuard` | P | [SC-BUILD-DOC-04](../../../../scripts/tests/blackbox/build/build-docs.test.mjs)<br>[SC-BUILD-DOC-05](../../../../scripts/tests/blackbox/build/build-docs.test.mjs)<br>[SC-BUILD-DOC-17](../../../../scripts/tests/blackbox/build/build-docs.test.mjs) | 文档有未保存修改，点关闭；保存挂起期间再尝试关闭；最后放弃 | 本条逐项承接至列出的正式构建页面矩阵：文档关闭/保存中保护，真实版本删除及缺失文档状态，审核与翻译进度门禁，发布状态和真实内测重试处理中资格，会话复制闸门，完整内存Git共享源码/文档祖先去重，发布在途加载。全部业务从页面进入，输入仅在外部边界准备。 | 已迁移，目标用例已核验 |
| **WA-012**<br>`buildVersionAndReviewModels` | P | [SC-BUILD-FLOW-14](../../../../scripts/tests/blackbox/build/build-workflows.test.mjs)<br>[SC-BUILD-DOC-15](../../../../scripts/tests/blackbox/build/build-docs.test.mjs) | 打开已发布/合并中版本；审查cn/en和MIGRATION自定义文档 | 本条逐项承接至列出的正式构建页面矩阵：文档关闭/保存中保护，真实版本删除及缺失文档状态，审核与翻译进度门禁，发布状态和真实内测重试处理中资格，会话复制闸门，完整内存Git共享源码/文档祖先去重，发布在途加载。全部业务从页面进入，输入仅在外部边界准备。 | 已迁移，目标用例已核验 |
| **WA-013**<br>`documentButtonsUseActionRules` | P | [SC-BUILD-DOC-11](../../../../scripts/tests/blackbox/build/build-docs.test.mjs)<br>[SC-BUILD-DOC-15](../../../../scripts/tests/blackbox/build/build-docs.test.mjs) | 种子cn已审/en已译与运行翻译1/4，进入文档步骤 | 本条逐项承接至列出的正式构建页面矩阵：文档关闭/保存中保护，真实版本删除及缺失文档状态，审核与翻译进度门禁，发布状态和真实内测重试处理中资格，会话复制闸门，完整内存Git共享源码/文档祖先去重，发布在途加载。全部业务从页面进入，输入仅在外部边界准备。 | 已迁移，目标用例已核验 |
| **WA-014**<br>`publishAndBetaRulesUseDomainModels` | P | [SC-BUILD-PUBLISH-01](../../../../scripts/tests/blackbox/build/build-publish.test.mjs)<br>[SC-BUILD-PUBLISH-03](../../../../scripts/tests/blackbox/build/build-publish.test.mjs)<br>[SC-BUILD-BETA-03](../../../../scripts/tests/blackbox/build/build-beta-boundary.test.mjs) | 种子merged版本的发布成功/运行记录及processing内测，查看正式构建页 | 本条逐项承接至列出的正式构建页面矩阵：文档关闭/保存中保护，真实版本删除及缺失文档状态，审核与翻译进度门禁，发布状态和真实内测重试处理中资格，会话复制闸门，完整内存Git共享源码/文档祖先去重，发布在途加载。全部业务从页面进入，输入仅在外部边界准备。 | 已迁移，目标用例已核验 |
| **WA-015**<br>`buildSessionCopySingleFlight` | P | [SC-BUILD-ANSWER-10](../../../../scripts/tests/blackbox/build/build-answer.test.mjs) | 挂起浏览器剪贴板边界，重复点击正式会话入口再放行 | 本条逐项承接至列出的正式构建页面矩阵：文档关闭/保存中保护，真实版本删除及缺失文档状态，审核与翻译进度门禁，发布状态和真实内测重试处理中资格，会话复制闸门，完整内存Git共享源码/文档祖先去重，发布在途加载。全部业务从页面进入，输入仅在外部边界准备。 | 已迁移，目标用例已核验 |
| **WA-016**<br>`mergeScopeKeepsClassificationAndDeduplication` | P | [SC-BUILD-FLOW-16](../../../../scripts/tests/blackbox/build/build-workflows.test.mjs) | 准备两条目共享源码祖先ABC/abc及文档DEF，打开合并范围 | 本条逐项承接至列出的正式构建页面矩阵：文档关闭/保存中保护，真实版本删除及缺失文档状态，审核与翻译进度门禁，发布状态和真实内测重试处理中资格，会话复制闸门，完整内存Git共享源码/文档祖先去重，发布在途加载。全部业务从页面进入，输入仅在外部边界准备。 | 已迁移，目标用例已核验 |
| **WA-017**<br>`releaseEntryWaitsForActualRead` | P | [SC-BUILD-FLOW-15](../../../../scripts/tests/blackbox/build/build-workflows.test.mjs) | 挂起真实发布状态响应，从构建页面打开发布页再放行 | 本条逐项承接至列出的正式构建页面矩阵：文档关闭/保存中保护，真实版本删除及缺失文档状态，审核与翻译进度门禁，发布状态和真实内测重试处理中资格，会话复制闸门，完整内存Git共享源码/文档祖先去重，发布在途加载。全部业务从页面进入，输入仅在外部边界准备。 | 已迁移，目标用例已核验 |

## build-doc-rules-migration.mjs（原文件已退役）

原标识 `build-doc-rules-migration.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-018**<br>`req-20260922-003 L4-4` | P | [SC-BUILD-DOC-02](../../../../scripts/tests/blackbox/build/build-docs.test.mjs)<br>[SC-BUILD-DOC-03](../../../../scripts/tests/blackbox/build/build-docs.test.mjs)<br>[SC-BUILD-DOC-12](../../../../scripts/tests/blackbox/build/build-docs.test.mjs) | 新增自定义文档：合法名、空/41字符/非法字符/保留名/重复/已有20份 | 正式文档页对应矩阵承接：自定义命名/上限/展开冲突，校对卡片拆分/行号/分类/资格、行或全文首处替换/删除/过期/已应用、运行隔离/非终态计数与重读持久化；目标列按本条原断言逐项选择，不保留私有返回对象验收。 | 已迁移，目标用例已核验 |
| **WA-019**<br>`bug-20260922-002 L4-1` | P | [SC-BUILD-DOC-03](../../../../scripts/tests/blackbox/build/build-docs.test.mjs)<br>[SC-BUILD-DOC-12](../../../../scripts/tests/blackbox/build/build-docs.test.mjs) | 选cn/en后新增MIGRATION，尝试MIGRATION_EN冲突，再增SECURITY | 正式文档页对应矩阵承接：自定义命名/上限/展开冲突，校对卡片拆分/行号/分类/资格、行或全文首处替换/删除/过期/已应用、运行隔离/非终态计数与重读持久化；目标列按本条原断言逐项选择，不保留私有返回对象验收。 | 已迁移，目标用例已核验 |
| **WA-020**<br>`req-20260924-004 L4-1` | P | [SC-BUILD-DOC-13](../../../../scripts/tests/blackbox/build/build-docs.test.mjs)<br>[SC-BUILD-DOC-16](../../../../scripts/tests/blackbox/build/build-docs.test.mjs) | 种子多行LF/CRLF/空行/首尾空白校对结果，查看建议列表 | 正式文档页对应矩阵承接：自定义命名/上限/展开冲突，校对卡片拆分/行号/分类/资格、行或全文首处替换/删除/过期/已应用、运行隔离/非终态计数与重读持久化；目标列按本条原断言逐项选择，不保留私有返回对象验收。 | 已迁移，目标用例已核验 |
| **WA-021**<br>`req-20260924-004 L4-2` | P | [SC-BUILD-DOC-13](../../../../scripts/tests/blackbox/build/build-docs.test.mjs) | 种子第N行/带序号第N行/N、/N:/LN/无行号建议，点击定位 | 正式文档页对应矩阵承接：自定义命名/上限/展开冲突，校对卡片拆分/行号/分类/资格、行或全文首处替换/删除/过期/已应用、运行隔离/非终态计数与重读持久化；目标列按本条原断言逐项选择，不保留私有返回对象验收。 | 已迁移，目标用例已核验 |
| **WA-022**<br>`req-20260924-006 L4-1` | P | [SC-BUILD-DOC-13](../../../../scripts/tests/blackbox/build/build-docs.test.mjs)<br>[SC-BUILD-DOC-14](../../../../scripts/tests/blackbox/build/build-docs.test.mjs) | 种子标准/无行号/删除/缺替换/相同替换建议，查看并应用 | 正式文档页对应矩阵承接：自定义命名/上限/展开冲突，校对卡片拆分/行号/分类/资格、行或全文首处替换/删除/过期/已应用、运行隔离/非终态计数与重读持久化；目标列按本条原断言逐项选择，不保留私有返回对象验收。 | 已迁移，目标用例已核验 |
| **WA-023**<br>`req-20260924-006 L4-2` | P | [SC-BUILD-DOC-13](../../../../scripts/tests/blackbox/build/build-docs.test.mjs) | 种子不可达/需登录/404/错别字/语法/长句等建议，查看校对卡 | 正式文档页对应矩阵承接：自定义命名/上限/展开冲突，校对卡片拆分/行号/分类/资格、行或全文首处替换/删除/过期/已应用、运行隔离/非终态计数与重读持久化；目标列按本条原断言逐项选择，不保留私有返回对象验收。 | 已迁移，目标用例已核验 |
| **WA-024**<br>`req-20260924-006 L4-3` | P | [SC-BUILD-DOC-14](../../../../scripts/tests/blackbox/build/build-docs.test.mjs) | 对三行文档应用行命中/失配/超界/无行号/缺原文建议 | 正式文档页对应矩阵承接：自定义命名/上限/展开冲突，校对卡片拆分/行号/分类/资格、行或全文首处替换/删除/过期/已应用、运行隔离/非终态计数与重读持久化；目标列按本条原断言逐项选择，不保留私有返回对象验收。 | 已迁移，目标用例已核验 |
| **WA-025**<br>`req-20260924-006 L4-4` | P | [SC-BUILD-DOC-14](../../../../scripts/tests/blackbox/build/build-docs.test.mjs)<br>[SC-BUILD-DOC-16](../../../../scripts/tests/blackbox/build/build-docs.test.mjs) | 对done两建议逐项接受/拒绝，切换running/failed/新轮次 | 正式文档页对应矩阵承接：自定义命名/上限/展开冲突，校对卡片拆分/行号/分类/资格、行或全文首处替换/删除/过期/已应用、运行隔离/非终态计数与重读持久化；目标列按本条原断言逐项选择，不保留私有返回对象验收。 | 已迁移，目标用例已核验 |
| **WA-026**<br>`bug-20260925-002 L4-1` | P | [SC-BUILD-DOC-16](../../../../scripts/tests/blackbox/build/build-docs.test.mjs)<br>[SC-BUILD-DOC-09](../../../../scripts/tests/blackbox/build/build-docs.test.mjs) | 已有服务端决断，页面再作本地选择，刷新同轮次及切新轮次 | 正式文档页对应矩阵承接：自定义命名/上限/展开冲突，校对卡片拆分/行号/分类/资格、行或全文首处替换/删除/过期/已应用、运行隔离/非终态计数与重读持久化；目标列按本条原断言逐项选择，不保留私有返回对象验收。 | 已迁移，目标用例已核验 |
| **WA-027**<br>`bug-20260925-002 L4-2` | P | [SC-BUILD-DOC-14](../../../../scripts/tests/blackbox/build/build-docs.test.mjs) | 将文档改为已含建议文本或不同文本，再打开/点击旧建议 | 正式文档页对应矩阵承接：自定义命名/上限/展开冲突，校对卡片拆分/行号/分类/资格、行或全文首处替换/删除/过期/已应用、运行隔离/非终态计数与重读持久化；目标列按本条原断言逐项选择，不保留私有返回对象验收。 | 已迁移，目标用例已核验 |

## build-edit-migration.mjs（原文件已退役）

原标识 `build-edit-migration.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-028**<br>`refreshDoesNotLoseEditedAnswer` | P | [SC-BUILD-ANSWER-08](../../../../scripts/tests/blackbox/build/build-answer.test.mjs)<br>[SC-BUILD-ANSWER-09](../../../../scripts/tests/blackbox/build/build-answer.test.mjs) | 版本AI回答已解析并人工改名，保留正式页面读取响应在途后再返回 | 正式回答弹窗复制重渲染保留原回答与微调，并真实应用保存微调名称和说明；零隐式保存，显式应用恰一次。 | 已迁移，目标用例已核验 |

## build-lifecycle-completion.mjs（原文件已退役）

原标识 `build-lifecycle-completion.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-029**<br>`restoredLegacyStepAndMissingVersionConverge` | P | [SC-BUILD-FLOW-14](../../../../scripts/tests/blackbox/build/build-workflows.test.mjs) | 播种已删除版本和旧link步骤浏览快照后打开构建页 | 正式构建页恢复失效版本/旧步骤回落，无旧版请求；真实文档步骤重复进入只读一次、每15秒一次同步且离开停读，发布记录在途维持加载而非提前就绪。 | 已迁移，目标用例已核验 |
| **WA-030**<br>`repeatedLifecycleReconcileDoesNotDuplicateReadOrPoll` | P | [SC-BUILD-FLOW-15](../../../../scripts/tests/blackbox/build/build-workflows.test.mjs) | 反复进入文档步骤后离开，受控推进浏览器时钟 | 正式构建页恢复失效版本/旧步骤回落，无旧版请求；真实文档步骤重复进入只读一次、每15秒一次同步且离开停读，发布记录在途维持加载而非提前就绪。 | 已迁移，目标用例已核验 |

## commands-boundary-completion.mjs（原文件已退役）

原标识 `commands-boundary-completion.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-031**<br>`commandSelectionAndInputOwnership` | P | [SC-CMD-12](../../../../scripts/tests/blackbox/commands/commands.test.mjs) | 选a后换b、填写参数、再选b、填附加参数并选择历史 | 正式命令页面核验：SC-CMD-12默认空态、同命令保留有效参数/换命令清空/附加参数归一/历史重复回看零执行；SC-CMD-13未初始化、必填、就绪、执行中资格及带空白搜索。私有对象字段改为页面行为。 | 已迁移，目标用例已核验 |
| **WA-032**<br>`commandListAndEligibilityModel` | P | [SC-CMD-13](../../../../scripts/tests/blackbox/commands/commands.test.mjs) | 未初始化/缺必填/填齐/运行挂起四阶段搜索并观察执行按钮 | 正式命令页面核验：SC-CMD-12默认空态、同命令保留有效参数/换命令清空/附加参数归一/历史重复回看零执行；SC-CMD-13未初始化、必填、就绪、执行中资格及带空白搜索。私有对象字段改为页面行为。 | 已迁移，目标用例已核验 |
| **WA-033**<br>`initialStateDefaultsBelongToAction` | P | [SC-CMD-12](../../../../scripts/tests/blackbox/commands/commands.test.mjs) | 新上下文打开正式命令页 | 正式命令页面核验：SC-CMD-12默认空态、同命令保留有效参数/换命令清空/附加参数归一/历史重复回看零执行；SC-CMD-13未初始化、必填、就绪、执行中资格及带空白搜索。私有对象字段改为页面行为。 | 已迁移，目标用例已核验 |

## confirm-lifecycle-migration.mjs（原文件已退役）

原标识 `confirm-lifecycle-migration.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-034**<br>`stopPredicateEndsObservationAfterExactlyOneRead` | P | [SC-CONFIRM-21](../../../../scripts/tests/blackbox/tasks/confirms.test.mjs) | 真实确认任务运行时关闭面板，再推进时间并放行旧响应 | 通过正式开发确认和真实npm边界闸门触发异步任务：首次task响应在途时Esc关闭，释放后仅一次观察、无迟到成功反馈；正常重新核验首次读到done/ok即结束并显示核验通过。旧stop谓词及默认观察器均改为完整页面入口。 | 已迁移，目标用例已核验 |
| **WA-035**<br>`defaultObserverReturnsTerminalTask` | P | [SC-CONFIRM-21](../../../../scripts/tests/blackbox/tasks/confirms.test.mjs) | 从正式确认按钮启动真实任务，让命令边界进入成功终态 | 通过正式开发确认和真实npm边界闸门触发异步任务：首次task响应在途时Esc关闭，释放后仅一次观察、无迟到成功反馈；正常重新核验首次读到done/ok即结束并显示核验通过。旧stop谓词及默认观察器均改为完整页面入口。 | 已迁移，目标用例已核验 |

## contract-confirms-completion-bug-20261102-008.mjs（待处理）

原标识 `confirms-completion.mjs`；[当前待处理文件](../../../../scripts/tests/to-do/contract-confirms-completion-bug-20261102-008.mjs)。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-036**<br>`latePromptCannotCopyOrMutateNewProject` | 缺陷受阻 | [SC-CONFIRM-31](../../../../scripts/tests/blackbox/tasks/confirm-project-isolation.test.mjs) | A获取续跑提示词挂起，切B并开始新操作，先后放行 | 页面用例已复现 BUG-20261102-008：切换后新项目复制入口缺失；修复前标记 todo，不计通过。 | 已登记 Bug，保留旧例 |
| **WA-037**<br>`resumeFetchSingleFlightAndEmptyPromptNeverCopies` | P | [SC-CONFIRM-22](../../../../scripts/tests/blackbox/tasks/confirms.test.mjs) | 无当前完善批次时打开任务/分析确认相关页面并尝试复制可用内容 | 正式已确认分析项、真实空白批次提示词；显式读取在途原坐标重复点击只一次获取，放行后明确为空、不改剪贴板，重新获取恢复可用，零确认/创建请求。 | 已迁移，目标用例已核验 |
| **WA-241**<br>`keepRetainsQueueAndSendsOnlyNote` | P | [SC-CONFIRM-03](../../../../scripts/tests/blackbox/tasks/confirms.test.mjs) | 正式分析确认填说明后保持挂起 | 保持挂起只送说明、未保存答案不落盘、队列保持 waiting 由真实页面承接；内部对象身份不再验收。 | 已迁移，目标用例已核验 |
| **WA-242**<br>`resumePromptCopiesSameFetchedTextAndRecopyDoesNotRequest` | P | [SC-CONFIRM-05](../../../../scripts/tests/blackbox/tasks/confirms.test.mjs)<br>[SC-CONFIRM-16](../../../../scripts/tests/blackbox/tasks/confirms.test.mjs) | 正式分析确认后让复制失败，点击重新复制恢复 | 续跑提示词复制/复用（不重复确认）与复制失败保留原文由真实页面承接（SC-CONFIRM-16 含剪贴板失败注入）。 | 已迁移，目标用例已核验 |

## diff-view-rules.mjs（原文件已退役）

原标识 `diff-view-rules.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-038**<br>`T1 解析 unified diff：行分类与旧/新行号与 git 原文一致（含注记行不计行号）` | P | [SC-CONFIRM-DIFF-01](../../../../scripts/tests/blackbox/tasks/confirm-diff.test.mjs) | 从确认面板打开原两hunk真实Git差异，含note/增删上下文 | 通过真实确认面板查看Git从基线/工作区文件计算的差异，逐项核验本条T1 解析 unified diff：行分类与旧/新行号与 git 原文一致（含注记行不计行号）；无业务JSON回包替换或渲染器直调。Git元数据由真实Git临时文件比对生成，其他Git状态继续使用内存模型。 | 已迁移，目标用例已核验 |
| **WA-039**<br>`T1b 计数缺省 hunk 头（@@ -1 +1 @@）按 1 行消费推进` | P | [SC-CONFIRM-DIFF-01](../../../../scripts/tests/blackbox/tasks/confirm-diff.test.mjs) | 从确认面板打开缺省count的@@ -1 +1 @@差异 | 通过真实确认面板查看Git从基线/工作区文件计算的差异，逐项核验本条T1b 计数缺省 hunk 头（@@ -1 +1 @@）按 1 行消费推进；无业务JSON回包替换或渲染器直调。Git元数据由真实Git临时文件比对生成，其他Git状态继续使用内存模型。 | 已迁移，目标用例已核验 |
| **WA-040**<br>`T2 长段上下文默认折叠（≥8 收中段、头尾各留 3）；短段不折叠；展开后就地展开且不影响其他段` | P | [SC-CONFIRM-DIFF-01](../../../../scripts/tests/blackbox/tasks/confirm-diff.test.mjs) | 打开20行长上下文与短3行段的差异，点击展开 | 通过真实确认面板查看Git从基线/工作区文件计算的差异，逐项核验本条T2 长段上下文默认折叠（≥8 收中段、头尾各留 3）；短段不折叠；展开后就地展开且不影响其他段；无业务JSON回包替换或渲染器直调。Git元数据由真实Git临时文件比对生成，其他Git状态继续使用内存模型。 | 已迁移，目标用例已核验 |
| **WA-041**<br>`T3 未跟踪新文件：整文件按新增行呈现，头部标注「（新文件，未纳入版本控制）」` | P | [SC-CONFIRM-DIFF-01](../../../../scripts/tests/blackbox/tasks/confirm-diff.test.mjs) | 查看含<b>的三行未跟踪新文件差异 | 通过真实确认面板查看Git从基线/工作区文件计算的差异，逐项核验本条T3 未跟踪新文件：整文件按新增行呈现，头部标注「（新文件，未纳入版本控制）」；无业务JSON回包替换或渲染器直调。Git元数据由真实Git临时文件比对生成，其他Git状态继续使用内存模型。 | 已迁移，目标用例已核验 |
| **WA-042**<br>`T4 统一视图：四类行样式类可区分、行首标记保留、行号列呈现、内容置于 CODE 且转义` | P | [SC-CONFIRM-DIFF-01](../../../../scripts/tests/blackbox/tasks/confirm-diff.test.mjs) | 打开含四类行的差异并选统一视图 | 通过真实确认面板查看Git从基线/工作区文件计算的差异，逐项核验本条T4 统一视图：四类行样式类可区分、行首标记保留、行号列呈现、内容置于 CODE 且转义；无业务JSON回包替换或渲染器直调。Git元数据由真实Git临时文件比对生成，其他Git状态继续使用内存模型。 | 已迁移，目标用例已核验 |
| **WA-043**<br>`T5 并排视图：成对删除/新增行左右对齐同一行，未配对行单侧呈现，两栏行号正确` | P | [SC-CONFIRM-DIFF-01](../../../../scripts/tests/blackbox/tasks/confirm-diff.test.mjs) | 查看成对2→3及未配对新增行，切并排 | 通过真实确认面板查看Git从基线/工作区文件计算的差异，逐项核验本条T5 并排视图：成对删除/新增行左右对齐同一行，未配对行单侧呈现，两栏行号正确；无业务JSON回包替换或渲染器直调。Git元数据由真实Git临时文件比对生成，其他Git状态继续使用内存模型。 | 已迁移，目标用例已核验 |
| **WA-044**<br>`T6a 成对行字符级高亮：公共前后缀外的中段标注；纯增删/一致行不高亮` | P | [SC-CONFIRM-DIFF-01](../../../../scripts/tests/blackbox/tasks/confirm-diff.test.mjs) | 准备替换/一致上下文/纯新增/纯删除四种真实文件差异，切换视图 | 通过真实确认面板查看Git从基线/工作区文件计算的差异，逐项核验本条T6a 成对行字符级高亮：公共前后缀外的中段标注；纯增删/一致行不高亮；无业务JSON回包替换或渲染器直调。Git元数据由真实Git临时文件比对生成，其他Git状态继续使用内存模型。 | 已迁移，目标用例已核验 |
| **WA-045**<br>`T6b 渲染含 dv-ch 片段；上下文行无 dv-ch` | P | [SC-CONFIRM-DIFF-01](../../../../scripts/tests/blackbox/tasks/confirm-diff.test.mjs) | 在统一和并排视图查看2→3替换及普通上下文 | 通过真实确认面板查看Git从基线/工作区文件计算的差异，逐项核验本条T6b 渲染含 dv-ch 片段；上下文行无 dv-ch；无业务JSON回包替换或渲染器直调。Git元数据由真实Git临时文件比对生成，其他Git状态继续使用内存模型。 | 已迁移，目标用例已核验 |
| **WA-046**<br>`T7a 挂载：空差异显示「（与 HEAD 一致：无差异——可能已补交入库）」；正常差异渲染标题与切换` | P | [SC-CONFIRM-DIFF-01](../../../../scripts/tests/blackbox/tasks/confirm-diff.test.mjs) | 依次打开空差异和非空差异 | 通过真实确认面板查看Git从基线/工作区文件计算的差异，逐项核验本条T7a 挂载：空差异显示「（与 HEAD 一致：无差异——可能已补交入库）」；正常差异渲染标题与切换；无业务JSON回包替换或渲染器直调。Git元数据由真实Git临时文件比对生成，其他Git状态继续使用内存模型。 | 已迁移，目标用例已核验 |
| **WA-047**<br>`T7b 视图切换：保持展开状态与滚动位置不丢失` | P | [SC-CONFIRM-DIFF-01](../../../../scripts/tests/blackbox/tasks/confirm-diff.test.mjs) | 展开长差异、滚到42，再切并排/统一 | 通过真实确认面板查看Git从基线/工作区文件计算的差异，逐项核验本条T7b 视图切换：保持展开状态与滚动位置不丢失；无业务JSON回包替换或渲染器直调。Git元数据由真实Git临时文件比对生成，其他Git状态继续使用内存模型。 | 已迁移，目标用例已核验 |
| **WA-048**<br>`T7c 切换文件：折叠状态按文件重置，视图偏好保留` | P | [SC-CONFIRM-DIFF-01](../../../../scripts/tests/blackbox/tasks/confirm-diff.test.mjs) | a文件展开且选并排，再打开b文件 | 通过真实确认面板查看Git从基线/工作区文件计算的差异，逐项核验本条T7c 切换文件：折叠状态按文件重置，视图偏好保留；无业务JSON回包替换或渲染器直调。Git元数据由真实Git临时文件比对生成，其他Git状态继续使用内存模型。 | 已迁移，目标用例已核验 |

## contract-hidden-discussion-workflows-migration.mjs（隐藏用例已退役）

原标识 `discussion-workflows-migration.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-049**<br>`draftOverridesPreserveFieldsAndSkipUnselectedOrInvalid` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-050**<br>`emptySelectionAndInvalidDraftNeverWrite` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-051**<br>`partialCreateRetriesOnlyFailedDraftAndSingleFlight` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-052**<br>`organizeOnlyOpensPromptAndDoesNotTerminateDiscussion` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-053**<br>`archiveResumeFollowsFilterAndKeepsPublishedOutcomes` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-054**<br>`rereadRefreshesDetailAndRequestFailureIsRetryable` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-055**<br>`editingRefreshesOnlyListAndDefersDetail` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-056**<br>`lateDetailCannotReplaceAnotherSelection` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-057**<br>`searchReportsTotalAndCurrentFilterWithoutNetwork` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## dispatch-flow.mjs（原文件已退役）

原标识 `dispatch-flow.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-058**<br>`dispatchDataConvergence` | P | [SC-DISPATCH-01](../../../../scripts/tests/blackbox/tasks/dispatch.test.mjs)<br>[SC-DISPATCH-17](../../../../scripts/tests/blackbox/tasks/dispatch.test.mjs) | 正式派发面板首次读取后刷新相同数据，编辑可保留输入 | 正式派发页面首刷真实状态/设置/运行，后续相同签名轮询保留输入及焦点，设置/宿主惰性缓存不重复读，零写。 | 已迁移，目标用例已核验 |
| **WA-059**<br>`dispatchPendingConvergence` | P | [SC-DISPATCH-05](../../../../scripts/tests/blackbox/tasks/dispatch.test.mjs)<br>[SC-DISPATCH-17](../../../../scripts/tests/blackbox/tasks/dispatch.test.mjs) | 种子一条真实pending，进入派发再重复读取 | 真实pending账本关联条目、徽标与待处理区可见；重复轮询内容一致不重建面板或覆盖草稿。 | 已迁移，目标用例已核验 |
| **WA-060**<br>`appendRunLogConvergence` | P | [SC-DISPATCH-06](../../../../scripts/tests/blackbox/tasks/dispatch.test.mjs)<br>[SC-DISPATCH-18](../../../../scripts/tests/blackbox/tasks/dispatch.test.mjs) | 关闭详情、切不同run、打开正确日志、读到EOF后再手动刷新 | 正式执行详情增量两段读取含中文日志；首段65536字节与字符数不同，下一段承接真实offset、最终字节数等于原文，页面文本完整；未选日志/eof/关闭均不空转，切通道内容隔离。 | 已迁移，目标用例已核验 |
| **WA-061**<br>`commitStatusConvergence` | P | [SC-PROJECT-16](../../../../scripts/tests/blackbox/project/project-init.test.mjs)<br>[SC-PROJECT-24](../../../../scripts/tests/blackbox/project/project-init.test.mjs) | 列表先无关联提交，再经Git边界形成关联，关/开抽屉观察 | 真实Git索引与列表/详情一致；外部新增关联提交后轮询联动更新，后两轮相同签名保留同一个详情标题节点，读不提交。 | 已迁移，目标用例已核验 |
| **WA-062**<br>`workspaceAppsConvergence` | P | [SC-TASK-10](../../../../scripts/tests/blackbox/tasks/tasks.test.mjs)<br>[SC-DISPATCH-17](../../../../scripts/tests/blackbox/tasks/dispatch.test.mjs) | 卷内Applications宿主有/无，进入任务页、重进及点击重探 | 正式宿主检测在途、缺失、失败、重试及安装后链接完整矩阵，已加载后轮询不重复探测。 | 已迁移，目标用例已核验 |
| **WA-063**<br>`domainVocabsAndRules` | P | [SC-DISPATCH-16](../../../../scripts/tests/blackbox/tasks/dispatch-running.test.mjs)<br>[SC-DISPATCH-19](../../../../scripts/tests/blackbox/tasks/dispatch-running.test.mjs)<br>[SC-DISPATCH-05](../../../../scripts/tests/blackbox/tasks/dispatch.test.mjs)<br>[SC-DISPATCH-18](../../../../scripts/tests/blackbox/tasks/dispatch.test.mjs)<br>[SC-TASK-06](../../../../scripts/tests/blackbox/tasks/tasks.test.mjs)<br>[SC-TASK-15](../../../../scripts/tests/blackbox/tasks/tasks.test.mjs)<br>[SC-TASK-20](../../../../scripts/tests/blackbox/tasks/tasks.test.mjs)<br>[SC-REQ-ROBUST-05](../../../../scripts/tests/blackbox/requirements/requirements-resilience.test.mjs)<br>[SC-REQ-ROBUST-06](../../../../scripts/tests/blackbox/requirements/requirements-resilience.test.mjs)<br>[SC-REQ-FLOW-08](../../../../scripts/tests/blackbox/requirements/requirements-transitions.test.mjs) | 种子各派发阶段/等待/阻塞/取消和含HTML标题记录，查看筛选与提示 | 正式调度当前执行无等待、空队列与依赖阻塞两项/前置编号/HTML标题转义；待处理模型标签、继承来源，已处理/取消标签和重试资格、全局五档，条目到达及不抢详情、确认完成文案均按实际页面验证。私有空参数/Set类型改为用户可达后果。 | 已迁移，目标用例已核验 |

## contract-hidden-drafts-completion.mjs（隐藏用例已退役）

原标识 `drafts-completion.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-064**<br>`marketingInputsOnlyChangeDraftAndDirty` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-065**<br>`aiTypeChangeInvalidatesPreviousTaskAndLoadsCorrectInputs` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-066**<br>`discussionDraftIsScopedAndBusySelectionIsProtected` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## contract-hidden-files-cache-legacy.mjs（隐藏用例已退役）

原标识 `files-cache-legacy.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-067**<br>`legacyCacheRefresh` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## contract-hidden-files-completion.mjs（隐藏用例已退役）

原标识 `files-completion.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-068**<br>`layerStackTruncatesAndReusesCache` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-069**<br>`refreshSingleFlightKeepsFailedLayerCache` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-070**<br>`lateFileCannotReplaceLatestSelection` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-071**<br>`imageUsesRawUrlWithoutTextRead` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## contract-hidden-form-search-migration.mjs（隐藏用例已退役）

原标识 `form-search-migration.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-072**<br>`targetAndTitleRejectBeforeWrite` | P | [SC-REQ-CREATE-02](../../../../scripts/tests/blackbox/requirements/requirements-create.test.mjs)<br>[SC-PROJECT-10](../../../../scripts/tests/blackbox/project/project.test.mjs) | 项目注册加载/失败时尝试新建，目标就绪后空标题提交 | 空标题前端零创建；注册表失败目标未确认时两种创建按钮禁用，不构造内部targetConfirmed假状态。 | 已迁移，目标用例已核验 |
| **WA-073**<br>`newItemPayloadAndAcceptedMarker` | P | [SC-REQ-CREATE-14](../../../../scripts/tests/blackbox/requirements/requirements-create.test.mjs) | 新建Bug并接受，标题描述带空白且上传PNG/JPG | 真实表单创建并接受Bug，双附件dataBase64映射、accept、project精确核验，真实状态与字节归档交叉证明。 | 已迁移，目标用例已核验 |
| **WA-074**<br>`discussionCreationUsesBackgroundAndRevealsPrompt` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-075**<br>`attachmentProbeNetworkFailureDoesNotDiscardInput` | P | [SC-REQ-CREATE-14](../../../../scripts/tests/blackbox/requirements/requirements-create.test.mjs) | 附件兼容探测传输失败后从新建表单提交 | 浏览器CDP只屏蔽探针网络URL，真实loadingFailed后仍创建一次，两个图片按原字节保存，无成功业务JSON替换。 | 已迁移，目标用例已核验 |
| **WA-076**<br>`newFormIsSingleFlightAndProjectBound` | P | [SC-REQ-CREATE-07](../../../../scripts/tests/blackbox/requirements/requirements-create.test.mjs)<br>[SC-REQ-CREATE-15](../../../../scripts/tests/blackbox/requirements/requirements-create.test.mjs) | A新建请求挂起，重复点击后切B，再放A | 真实表单在途双按钮禁用且重复submit零追加请求；旧创建响应迟到不关新项目表单，新草稿继续提交并绑定新项目。 | 已迁移，目标用例已核验 |
| **WA-077**<br>`creationFailureKeepsFormAndCanRetry` | P | [SC-REQ-CREATE-06](../../../../scripts/tests/blackbox/requirements/requirements-create.test.mjs) | 创建首次500失败，保留输入后点击重试 | 真实页面创建503反馈并保留标题描述，重试成功仅一条落盘、两次请求。 | 已迁移，目标用例已核验 |
| **WA-078**<br>`searchLoadingErrorsAndRetryPreserveOldResults` | P | [SC-REQ-LIST-13](../../../../scripts/tests/blackbox/requirements/requirements-list.test.mjs) | 搜索旧词有结果，新词请求挂起后失败，再重试 | 先取得真实搜索结果，重查响应在途及503保留既有行，重试清错并保持关键词，全程零写。 | 已迁移，目标用例已核验 |
| **WA-079**<br>`newerSearchWinsAgainstLateResponse` | P | [SC-REQ-SEARCH-01](../../../../scripts/tests/blackbox/requirements/requirements-races.test.mjs) | 旧/新关键词两请求闸门，先放新再放旧 | 真实搜索旧响应闸门，后发新词先显示，放行旧响应仍只显示新词结果。 | 已迁移，目标用例已核验 |
| **WA-080**<br>`clearSearchInvalidatesPendingResult` | P | [SC-REQ-SEARCH-02](../../../../scripts/tests/blackbox/requirements/requirements-races.test.mjs) | 搜索读取在途时清空，再放行 | 搜索响应在途时清空，立即恢复完整列表；放行旧结果后仍为空词与完整列表。 | 已迁移，目标用例已核验 |
| **WA-081**<br>`taskSearchDoesNotIssueSearchApi` | P | [SC-TASK-06](../../../../scripts/tests/blackbox/tasks/tasks.test.mjs)<br>[SC-TASK-13](../../../../scripts/tests/blackbox/tasks/tasks.test.mjs) | 进入任务模块并在记录/队列搜索 | 正式任务及全局面板搜索仅过滤已读数据、不缩启动候选，零search API。 | 已迁移，目标用例已核验 |
| **WA-082**<br>`outdatedAttachmentRouteRejectsreq` | P | [SC-REQ-CREATE-11](../../../../scripts/tests/blackbox/requirements/requirements-create.test.mjs) | 在正式新建表单上传附件，兼容探测返回旧服务404 | 附件探针真实404未知接口，页面明确指引重启、零创建、保留草稿及图片；恢复后可再次创建。 | 已迁移，目标用例已核验 |
| **WA-083**<br>`outdatedAttachmentRouteRejectsask` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## git-workflow.mjs（原文件已退役）

原标识 `git-workflow.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-084**<br>`initDevWorkflowLifecycle` | P | [SC-PROJECT-16](../../../../scripts/tests/blackbox/project/project-init.test.mjs) | 正式设置页初始化dev，创建条目后重复检查/初始化 | 正式页面逐项验证真实Git初始化前后分支、HEAD和条目提交索引；文档链接11种形态、附件6种形态、真实新标签/noopener、灯箱和404占位。目标按本例对应场景列出。 | 已迁移，目标用例已核验 |
| **WA-085**<br>`itemStatusFromGitLog` | P | [SC-PROJECT-16](../../../../scripts/tests/blackbox/project/project-init.test.mjs) | 从页面创建条目并打开详情的提交记录，重复查询 | 正式页面逐项验证真实Git初始化前后分支、HEAD和条目提交索引；文档链接11种形态、附件6种形态、真实新标签/noopener、灯箱和404占位。目标按本例对应场景列出。 | 已迁移，目标用例已核验 |

## contract-holds-completion-bug-20261102-004.mjs（待处理）

原标识 `holds-completion.mjs`；[当前待处理文件](../../../../scripts/tests/to-do/contract-holds-completion-bug-20261102-004.mjs)。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-086**<br>`answersSavedAsDraftWithoutResuming` | P | [SC-REQ-HOLD-02](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs) | 挂起两问题只填q1与说明，点保存草稿并重开 | 正式挂起作答表单核验部分草稿、去空格载荷、空行过滤、未答复工禁用、失败保留及重试；保存不隐式复工。 | 已迁移，目标用例已核验 |
| **WA-087**<br>`emptyAnswersRejectAndFailurePreservesInput` | P | [SC-REQ-HOLD-04](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs)<br>[SC-REQ-HOLD-06](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs) | 空答保存，再有效输入但服务故障，恢复后重试 | 正式挂起作答表单核验部分草稿、去空格载荷、空行过滤、未答复工禁用、失败保留及重试；保存不隐式复工。 | 已迁移，目标用例已核验 |
| **WA-088**<br>`lateSaveCannotReleaseNewPanelBusy` | 缺陷受阻 | [SC-REQ-HOLD-10](../../../../scripts/tests/blackbox/requirements/hold-panel-isolation.test.mjs) | 旧保存响应在途，点击受阻卡再次打开作答面板并发起新保存 | 正式页面复现 BUG-20261102-004：再次打开后保存按钮仍忙；待修复并启用 todo。 | 已登记 Bug，保留旧例 |

## holds-confirms.mjs（原文件已退役）

原标识 `holds-confirms.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-089**<br>`holdAnswerResumeLifecycle` | P | [SC-REQ-HOLD-01](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs)<br>[SC-REQ-HOLD-02](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs)<br>[SC-REQ-HOLD-03](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs)<br>[SC-REQ-HOLD-04](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs) | 正式挂起面板答一题尝试复工，再答齐复工 | 逐条由正式页面资格、执行及持久化承接；状态写失败为真实文件边界EIO（非HTTP伪错），成功/失败及解除重试核对状态、历史、请求和Git；挂起采用真实作答/复工及命令页作废，重读和项目迟到均有页面断言。旧非法API输入改写为页面无入口和缺失查询，不声称验证原HTTP错误码。 | 已迁移，目标用例已核验 |
| **WA-090**<br>`holdCancelKeepsItemStatus` | P | [SC-REQ-HOLD-12](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs) | 正式挂起面板作废决策，再重开相关列表 | 逐条由正式页面资格、执行及持久化承接；状态写失败为真实文件边界EIO（非HTTP伪错），成功/失败及解除重试核对状态、历史、请求和Git；挂起采用真实作答/复工及命令页作废，重读和项目迟到均有页面断言。旧非法API输入改写为页面无入口和缺失查询，不声称验证原HTTP错误码。 | 已迁移，目标用例已核验 |
| **WA-091**<br>`confirmsEmptyGuards` | P | [SC-REQ-HOLD-13](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs) | 无确认记录时进入确认页，旧详情读取返回缺记录错误 | 逐条由正式页面资格、执行及持久化承接；状态写失败为真实文件边界EIO（非HTTP伪错），成功/失败及解除重试核对状态、历史、请求和Git；挂起采用真实作答/复工及命令页作废，重读和项目迟到均有页面断言。旧非法API输入改写为页面无入口和缺失查询，不声称验证原HTTP错误码。 | 已迁移，目标用例已核验 |

## holds-flow.mjs（原文件已退役）

原标识 `holds-flow.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-092**<br>`refreshHoldListConvergence` | P | [SC-REQ-HOLD-01](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs)<br>[SC-REQ-HOLD-08](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs)<br>[SC-REQ-HOLD-11](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs) | A待决列表读取挂起，切B，再回A | 逐条由正式页面资格、执行及持久化承接；状态写失败为真实文件边界EIO（非HTTP伪错），成功/失败及解除重试核对状态、历史、请求和Git；挂起采用真实作答/复工及命令页作废，重读和项目迟到均有页面断言。旧非法API输入改写为页面无入口和缺失查询，不声称验证原HTTP错误码。 | 已迁移，目标用例已核验 |
| **WA-093**<br>`timelineAndDetailLoad` | P | [SC-REQ-HOLD-01](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs)<br>[SC-REQ-HOLD-09](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs) | 打开含原因/声明人/q1/q2的挂起卡和时间线 | 逐条由正式页面资格、执行及持久化承接；状态写失败为真实文件边界EIO（非HTTP伪错），成功/失败及解除重试核对状态、历史、请求和Git；挂起采用真实作答/复工及命令页作废，重读和项目迟到均有页面断言。旧非法API输入改写为页面无入口和缺失查询，不声称验证原HTTP错误码。 | 已迁移，目标用例已核验 |
| **WA-094**<br>`saveAnswersAndResume` | P | [SC-REQ-HOLD-02](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs)<br>[SC-REQ-HOLD-03](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs) | 答q1后尝试复工，再答q2后复工 | 逐条由正式页面资格、执行及持久化承接；状态写失败为真实文件边界EIO（非HTTP伪错），成功/失败及解除重试核对状态、历史、请求和Git；挂起采用真实作答/复工及命令页作废，重读和项目迟到均有页面断言。旧非法API输入改写为页面无入口和缺失查询，不声称验证原HTTP错误码。 | 已迁移，目标用例已核验 |
| **WA-095**<br>`holdUnansweredCount` | P | [SC-REQ-HOLD-01](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs)<br>[SC-REQ-HOLD-13](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs) | 已知未答2与无活动决策条目，查看列表及详情徽标 | 逐条由正式页面资格、执行及持久化承接；状态写失败为真实文件边界EIO（非HTTP伪错），成功/失败及解除重试核对状态、历史、请求和Git；挂起采用真实作答/复工及命令页作废，重读和项目迟到均有页面断言。旧非法API输入改写为页面无入口和缺失查询，不声称验证原HTTP错误码。 | 已迁移，目标用例已核验 |

## init-project.mjs（原文件已退役）

原标识 `init-project.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-096**<br>`initUninitializedProject` | P | [SC-PROJECT-15](../../../../scripts/tests/blackbox/project/project-init.test.mjs) | 未初始化目录解析后确认初始化，再创建需求 | 逐条由正式页面资格、执行及持久化承接；状态写失败为真实文件边界EIO（非HTTP伪错），成功/失败及解除重试核对状态、历史、请求和Git；挂起采用真实作答/复工及命令页作废，重读和项目迟到均有页面断言。旧非法API输入改写为页面无入口和缺失查询，不声称验证原HTTP错误码。 | 已迁移，目标用例已核验 |
| **WA-097**<br>`initPathGuards` | P | [SC-PROJECT-01](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-08](../../../../scripts/tests/blackbox/project/project.test.mjs) | 正式项目表单输入不存在路径和相对路径 | 逐条由正式页面资格、执行及持久化承接；状态写失败为真实文件边界EIO（非HTTP伪错），成功/失败及解除重试核对状态、历史、请求和Git；挂起采用真实作答/复工及命令页作废，重读和项目迟到均有页面断言。旧非法API输入改写为页面无入口和缺失查询，不声称验证原HTTP错误码。 | 已迁移，目标用例已核验 |

## input-rule-completion.mjs（原文件已退役）

原标识 `input-rule-completion.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-098**<br>`analysisAnswerMergeAndEmptyFiltering` | P | [SC-CONFIRM-20](../../../../scripts/tests/blackbox/tasks/confirms.test.mjs) | 分析五题分别填空/只选/同文本/选加补充/只文本，保存并重开 | 正式页面逐项核验：文档全块源行/原生选区/需求与两类Bug真实路径；读取失败不生成伪草稿、迟到不串面板；分析答复五态、挂起空白及仅说明过滤、创建归一、项目资格和完善徽标存量回退。目标按本条实际场景列出，私有默认表达式改为页面可达后果。 | 已迁移，目标用例已核验 |
| **WA-099**<br>`holdAnswerTrimDoesNotSaveBlankRows` | P | [SC-REQ-HOLD-02](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs)<br>[SC-REQ-HOLD-04](../../../../scripts/tests/blackbox/requirements/requirements-holds.test.mjs) | 挂起一行只写说明/空答，另一行答与说明有空白，保存 | 正式页面逐项核验：文档全块源行/原生选区/需求与两类Bug真实路径；读取失败不生成伪草稿、迟到不串面板；分析答复五态、挂起空白及仅说明过滤、创建归一、项目资格和完善徽标存量回退。目标按本条实际场景列出，私有默认表达式改为页面可达后果。 | 已迁移，目标用例已核验 |
| **WA-100**<br>`newItemInputNormalizationLivesInAction` | P | [SC-REQ-CREATE-03](../../../../scripts/tests/blackbox/requirements/requirements-create.test.mjs) | 新建需求标题/描述带空白，提交后读列表与文档 | 正式页面逐项核验：文档全块源行/原生选区/需求与两类Bug真实路径；读取失败不生成伪草稿、迟到不串面板；分析答复五态、挂起空白及仅说明过滤、创建归一、项目资格和完善徽标存量回退。目标按本条实际场景列出，私有默认表达式改为页面可达后果。 | 已迁移，目标用例已核验 |
| **WA-101**<br>`appCreationOwnsTargetEligibility` | P | [SC-PROJECT-10](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-REQ-CREATE-03](../../../../scripts/tests/blackbox/requirements/requirements-create.test.mjs) | 目标项目读取gate时尝试新建，放行后正常提交 | 正式页面逐项核验：文档全块源行/原生选区/需求与两类Bug真实路径；读取失败不生成伪草稿、迟到不串面板；分析答复五态、挂起空白及仅说明过滤、创建归一、项目资格和完善徽标存量回退。目标按本条实际场景列出，私有默认表达式改为页面可达后果。 | 已迁移，目标用例已核验 |
| **WA-102**<br>`searchQueryNormalizationIsShared` | P | [SC-REQ-LIST-05](../../../../scripts/tests/blackbox/requirements/requirements-list.test.mjs)<br>[SC-TASK-06](../../../../scripts/tests/blackbox/tasks/tasks.test.mjs) | 输入“ 关键字 ”、纯空白，清空/刷新空搜索 | 正式页面逐项核验：文档全块源行/原生选区/需求与两类Bug真实路径；读取失败不生成伪草稿、迟到不串面板；分析答复五态、挂起空白及仅说明过滤、创建归一、项目资格和完善徽标存量回退。目标按本条实际场景列出，私有默认表达式改为页面可达后果。 | 已迁移，目标用例已核验 |
| **WA-103**<br>`refinementBadgeStatesAndLegacyFallback` | P | [SC-REQ-TASK-06](../../../../scripts/tests/blackbox/requirements/requirements-tasks.test.mjs) | 种子accepted三态及旧缺字段/unknown、planned记录 | 正式页面逐项核验：文档全块源行/原生选区/需求与两类Bug真实路径；读取失败不生成伪草稿、迟到不串面板；分析答复五态、挂起空白及仅说明过滤、创建归一、项目资格和完善徽标存量回退。目标按本条实际场景列出，私有默认表达式改为页面可达后果。 | 已迁移，目标用例已核验 |

## contract-hidden-items-business.mjs（隐藏用例已退役）

原标识 `items-business.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-104**<br>`submitNewItemFlows` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-105**<br>`transitionAndUndoMap` | P | [SC-REQ-FLOW-01](../../../../scripts/tests/blackbox/requirements/requirements-transitions.test.mjs)<br>[SC-REQ-FLOW-03](../../../../scripts/tests/blackbox/requirements/requirements-transitions.test.mjs)<br>[SC-REQ-FLOW-04](../../../../scripts/tests/blackbox/requirements/requirements-transitions.test.mjs)<br>[SC-REQ-FLOW-05](../../../../scripts/tests/blackbox/requirements/requirements-transitions.test.mjs)<br>[SC-REQ-FLOW-08](../../../../scripts/tests/blackbox/requirements/requirements-transitions.test.mjs)<br>[SC-REQ-FLOW-13](../../../../scripts/tests/blackbox/requirements/requirements-transitions.test.mjs) | 页面接受、计划及各撤销/驳回操作，查看状态历史 | 正式卡片和详情的五种撤销边、合法流转逐项落盘；无资格入口不出现/禁用，阻止非法页面提交。 | 已迁移，目标用例已核验 |
| **WA-106**<br>`batchTransitions` | P | [SC-REQ-BATCH-02](../../../../scripts/tests/blackbox/requirements/requirements-batch.test.mjs)<br>[SC-REQ-BATCH-03](../../../../scripts/tests/blackbox/requirements/requirements-batch.test.mjs)<br>[SC-REQ-BATCH-04](../../../../scripts/tests/blackbox/requirements/requirements-batch.test.mjs)<br>[SC-REQ-BATCH-05](../../../../scripts/tests/blackbox/requirements/requirements-batch.test.mjs)<br>[SC-REQ-BATCH-10](../../../../scripts/tests/blackbox/requirements/requirements-batch.test.mjs)<br>[SC-REQ-FLOW-01](../../../../scripts/tests/blackbox/requirements/requirements-transitions.test.mjs) | 三条目批量接受/计划/移出/驳回，期间重复点击和切项目 | 真实页面批量四域状态及完成数，单项撤销；全选控件每单只请求一次；首条响应在途切项目后停止另外两条，旧结果不写新项目。 | 已迁移，目标用例已核验 |
| **WA-107**<br>`drawerLoadAndDelete` | P | [SC-REQ-EDIT-08](../../../../scripts/tests/blackbox/requirements/requirements-edit.test.mjs)<br>[SC-REQ-LIFE-04](../../../../scripts/tests/blackbox/requirements/requirements-lifecycle.test.mjs) | 打开待接受详情删除，再从列表/旧页面重读 | 正式详情显示真实标题/单号，删除取消零写，明确确认后文档/状态消失且Git留痕；入口随删除消失，不能重复提交已删除条目。 | 已迁移，目标用例已核验 |
| **WA-108**<br>`batchEdgePaths` | P | [SC-REQ-BATCH-07](../../../../scripts/tests/blackbox/requirements/requirements-batch.test.mjs)<br>[SC-REQ-BATCH-08](../../../../scripts/tests/blackbox/requirements/requirements-batch.test.mjs)<br>[SC-REQ-BATCH-09](../../../../scripts/tests/blackbox/requirements/requirements-batch.test.mjs) | 空候选、两单在途、状态已变化三组从批量入口提交 | 无资格控件隐藏或禁用；在途真实点击不重复请求；单项文件EIO导致部分失败、失败保留勾选，解除故障只重试失败项。 | 已迁移，目标用例已核验 |

## items-doc-link.mjs（原文件已退役）

原标识 `items-doc-link.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-109**<br>`demoLinkForms` | P | [SC-REQ-DOC-04](../../../../scripts/tests/blackbox/requirements/requirements-document-rules.test.mjs) | README中逐个点击./、裸名、htm及外链/子目录/锚点 | 正式页面逐项验证真实Git初始化前后分支、HEAD和条目提交索引；文档链接11种形态、附件6种形态、真实新标签/noopener、灯箱和404占位。目标按本例对应场景列出。 | 已迁移，目标用例已核验 |
| **WA-110**<br>`docImageForms` | P | [SC-REQ-DOC-05](../../../../scripts/tests/blackbox/requirements/requirements-document-rules.test.mjs) | 打开附件空格/./、子目录/http/data/根相对图片，点击与加载失败 | 正式页面逐项验证真实Git初始化前后分支、HEAD和条目提交索引；文档链接11种形态、附件6种形态、真实新标签/noopener、灯箱和404占位。目标按本例对应场景列出。 | 已迁移，目标用例已核验 |

## items-doc-rules.mjs（原文件已退役）

原标识 `items-doc-rules.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-111**<br>`parseAndMatch` | P | [SC-REQ-DOC-01](../../../../scripts/tests/blackbox/requirements/requirements-document-rules.test.mjs) | 正式文档渲染原40行复杂Markdown，右键选取各块引用 | 正式页面逐项核验：文档全块源行/原生选区/需求与两类Bug真实路径；读取失败不生成伪草稿、迟到不串面板；分析答复五态、挂起空白及仅说明过滤、创建归一、项目资格和完善徽标存量回退。目标按本条实际场景列出，私有默认表达式改为页面可达后果。 | 已迁移，目标用例已核验 |
| **WA-112**<br>`selectionLines` | P | [SC-REQ-DOC-02](../../../../scripts/tests/blackbox/requirements/requirements-document-rules.test.mjs) | 真实选中段落第2行、围栏代码和整列表，再生成引用 | 正式页面逐项核验：文档全块源行/原生选区/需求与两类Bug真实路径；读取失败不生成伪草稿、迟到不串面板；分析答复五态、挂起空白及仅说明过滤、创建归一、项目资格和完善徽标存量回退。目标按本条实际场景列出，私有默认表达式改为页面可达后果。 | 已迁移，目标用例已核验 |
| **WA-113**<br>`docRefBuilding` | P | [SC-REQ-DOC-01](../../../../scripts/tests/blackbox/requirements/requirements-document-rules.test.mjs)<br>[SC-REQ-DOC-03](../../../../scripts/tests/blackbox/requirements/requirements-document-rules.test.mjs) | 需求、独立Bug、存量归属Bug文档选区/无选区生成引用并复制 | 正式页面逐项核验：文档全块源行/原生选区/需求与两类Bug真实路径；读取失败不生成伪草稿、迟到不串面板；分析答复五态、挂起空白及仅说明过滤、创建归一、项目资格和完善徽标存量回退。目标按本条实际场景列出，私有默认表达式改为页面可达后果。 | 已迁移，目标用例已核验 |

## items-read-completion.mjs（原文件已退役）

原标识 `items-read-completion.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-114**<br>`missingDescriptionCannotBecomeEditableEmptyDraft` | P | [SC-REQ-EDIT-05](../../../../scripts/tests/blackbox/requirements/requirements-edit.test.mjs) | README缺描述节时打开描述编辑 | 正式页面逐项核验：文档全块源行/原生选区/需求与两类Bug真实路径；读取失败不生成伪草稿、迟到不串面板；分析答复五态、挂起空白及仅说明过滤、创建归一、项目资格和完善徽标存量回退。目标按本条实际场景列出，私有默认表达式改为页面可达后果。 | 已迁移，目标用例已核验 |
| **WA-115**<br>`lateEditReadCannotFillReopenedPanel` | P | [SC-REQ-SEARCH-03](../../../../scripts/tests/blackbox/requirements/requirements-races.test.mjs) | 旧编辑读取挂起后关闭重开并填新稿，再放旧响应 | 正式页面逐项核验：文档全块源行/原生选区/需求与两类Bug真实路径；读取失败不生成伪草稿、迟到不串面板；分析答复五态、挂起空白及仅说明过滤、创建归一、项目资格和完善徽标存量回退。目标按本条实际场景列出，私有默认表达式改为页面可达后果。 | 已迁移，目标用例已核验 |
| **WA-116**<br>`staleDrawerCannotReplaceAnotherItem` | P | [SC-REQ-SEARCH-04](../../../../scripts/tests/blackbox/requirements/requirements-races.test.mjs) | A详情慢、B快，先A后B再放A | 正式页面逐项核验：文档全块源行/原生选区/需求与两类Bug真实路径；读取失败不生成伪草稿、迟到不串面板；分析答复五态、挂起空白及仅说明过滤、创建归一、项目资格和完善徽标存量回退。目标按本条实际场景列出，私有默认表达式改为页面可达后果。 | 已迁移，目标用例已核验 |
| **WA-117**<br>`deletedActiveDocumentFallsBackToInfo` | P | [SC-REQ-DETAIL-03](../../../../scripts/tests/blackbox/requirements/requirements-detail.test.mjs) | 文档活动时由外部文件事件删除，再等待正式轮询 | 正式页面逐项核验：文档全块源行/原生选区/需求与两类Bug真实路径；读取失败不生成伪草稿、迟到不串面板；分析答复五态、挂起空白及仅说明过滤、创建归一、项目资格和完善徽标存量回退。目标按本条实际场景列出，私有默认表达式改为页面可达后果。 | 已迁移，目标用例已核验 |

## contract-hidden-marketing-profile-migration.mjs（隐藏用例已退役）

原标识 `marketing-profile-migration.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-118**<br>`initializeOnlyAfterExplicitIntent` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-119**<br>`savePositioningClearsDirtyAndRecordsTime` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-120**<br>`conflictAndReloadKeepLocalDraft` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-121**<br>`negativeBudgetPreservesDraftWithoutRequest` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-122**<br>`serverFieldErrorIsPreserved` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-123**<br>`savingIsSingleFlightAndReleasesBusy` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-124**<br>`versionSelectionDoesNotSetCurrentImplicitly` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-125**<br>`savePricingCreatesCandidateWithoutChangingCurrent` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-126**<br>`switchCancelKeepsDraft` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-127**<br>`saveAndSwitchWaitsForAllSaves` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-128**<br>`failedSaveDoesNotSwitchOrDiscard` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-129**<br>`discardAndSwitchDoesNotSave` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-130**<br>`snapshotContainsBrowsingOnlyAndRestoresVersion` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## contract-hidden-marketing-rules.mjs（隐藏用例已退役）

原标识 `marketing-rules.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-131**<br>`validationRules` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-132**<br>`payloadAndUtils` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-133**<br>`dataQueries` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## contract-hidden-marketing-workflows-migration.mjs（隐藏用例已退役）

原标识 `marketing-workflows-migration.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-134**<br>`activityTransitionValidatesAndDoesNotSendContent` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-135**<br>`activityConflictReloadsBaselineWithoutOverwritingDraft` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-136**<br>`observationValidationAndRevisionRetryKeepInputs` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-137**<br>`effectQueryPreservesEveryFilterAndProject` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-138**<br>`aiRegistrationCopiesPromptAndNeverExecutesIt` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## contract-hidden-md-rich-rules.mjs（隐藏用例已退役）

原标识 `md-rich-rules.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-139**<br>`L2-1 relFrom：空基归一 / 基目录拼接 / ../ 轻归一且越层原样交端点拒绝` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-140**<br>`L3-1 图片改写：相对 src 经 imgBase 改写（./ 归一 + lazy + 标记）；协议 / 根相对 / 锚点不动；无 imgBase 不改写` | P | [SC-BUILD-RICH-02](../../../../scripts/tests/blackbox/build/build-rich.test.mjs)<br>[SC-REQ-DOC-05](../../../../scripts/tests/blackbox/requirements/requirements-document-rules.test.mjs) | 当前文档显示相对/协议/根相对/锚点图片，进入有/无base场景 | 正式发布审查按相对路径归一、项目端点、lazy和标记；正式需求文档无imgBase时协议/data/根相对/锚点不改写，真实失败占位。 | 已迁移，目标用例已核验 |
| **WA-141**<br>`L3-2 图片失败占位：error 后原地替换为可见占位（含原路径 / URL），文案经 i18n 现算（中英往返）` | P | [SC-BUILD-RICH-02](../../../../scripts/tests/blackbox/build/build-rich.test.mjs)<br>[SC-REQ-DOC-05](../../../../scripts/tests/blackbox/requirements/requirements-document-rules.test.mjs) | 缺图/越根/超限/外链故障，切中英文查看 | 正式图片端点越界拒绝与外链实际失败均保留原地址占位；关闭后切语言重开，失败插入时按当前中英文显示。 | 已迁移，目标用例已核验 |
| **WA-142**<br>`L3-3 mermaid 渲染：围栏（含大写）替换为 .md-mermaid 待渲染容器 → 桩渲染成功注入 SVG；strict + startOnLoad:false` | P | [SC-REQ-RICH-02](../../../../scripts/tests/blackbox/requirements/requirements-rich.test.mjs)<br>[SC-REQ-RICH-04](../../../../scripts/tests/blackbox/requirements/requirements-rich.test.mjs) | 含大小写mermaid围栏的正式文档，延迟真实库加载 | 正式文档使用完整本地官方Mermaid，普通和大写围栏生成真实SVG；私有initialize参数断言改为真实懒加载、渲染与可见安全文本结果，不桩渲染器。 | 已迁移，目标用例已核验 |
| **WA-143**<br>`L3-4 mermaid 失败回退：异步拒绝 / 同步抛错 / 库加载失败 → 源码块 + 可见提示，不向调用方抛错` | P | [SC-REQ-RICH-03](../../../../scripts/tests/blackbox/requirements/requirements-rich.test.mjs)<br>[SC-REQ-RICH-05](../../../../scripts/tests/blackbox/requirements/requirements-rich.test.mjs) | 无效mermaid语法与第三方加载/同步/异步故障，从页面打开 | 真实库遇非法图表失败后原源码和可读错误保留，真实脚本503时明确加载失败；同步/异步人工桩异常改为实际库失败后果，不替换渲染业务。 | 已迁移，目标用例已核验 |
| **WA-144**<br>`L3-5 plantuml 降级：提示条 + 源码（非裸源码），不注入 mermaid 库` | P | [SC-REQ-RICH-04](../../../../scripts/tests/blackbox/requirements/requirements-rich.test.mjs) | 正式文档含plantuml围栏 | 正式PlantUML提示及原源码单份保留，与普通代码及真实Mermaid共存。 | 已迁移，目标用例已核验 |
| **WA-145**<br>`L3-6 幂等与缓存回填：已渲染不重跑；data-pending 重跑；data-md-keep 源码块不二次包裹` | P | [SC-REQ-RICH-02](../../../../scripts/tests/blackbox/requirements/requirements-rich.test.mjs)<br>[SC-REQ-RICH-04](../../../../scripts/tests/blackbox/requirements/requirements-rich.test.mjs)<br>[SC-REQ-RICH-05](../../../../scripts/tests/blackbox/requirements/requirements-rich.test.mjs)<br>[SC-REQ-RICH-06](../../../../scripts/tests/blackbox/requirements/requirements-rich.test.mjs) | 切文档页签并回填图表缓存，重复打开成功/失败图表 | 真实文档缓存重开正常SVG/失败源码均不重复包裹；库响应在途时切走返回真实data-pending缓存，放行后仅一张SVG、库/文档各读一次。 | 已迁移，目标用例已核验 |
| **WA-146**<br>`L3-7 健壮性：容器缺失 / 无 querySelectorAll / 普通代码块均不影响、不抛错` | P | [SC-REQ-RICH-04](../../../../scripts/tests/blackbox/requirements/requirements-rich.test.mjs) | 打开普通代码文档，并在增强响应在途时关闭/切抽屉 | 正式文档普通代码原样，重开/关闭生命周期中无文档容器时页面不抛错；不把人工非法DOM对象当产品入口。 | 已迁移，目标用例已核验 |

## plan-failure.mjs（原文件已退役）

原标识 `plan-failure.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-147**<br>`writeFailureKeepsSubmitted` | P | [SC-REQ-FLOW-12](../../../../scripts/tests/blackbox/requirements/requirements-transitions.test.mjs) | 页面创建一条后故障注入实际status写入，再点接受 | 逐条由正式页面资格、执行及持久化承接；状态写失败为真实文件边界EIO（非HTTP伪错），成功/失败及解除重试核对状态、历史、请求和Git；挂起采用真实作答/复工及命令页作废，重读和项目迟到均有页面断言。旧非法API输入改写为页面无入口和缺失查询，不声称验证原HTTP错误码。 | 已迁移，目标用例已核验 |
| **WA-148**<br>`retryAfterFaultCleared` | P | [SC-REQ-FLOW-12](../../../../scripts/tests/blackbox/requirements/requirements-transitions.test.mjs) | 接受写失败后撤销故障从页面重试 | 逐条由正式页面资格、执行及持久化承接；状态写失败为真实文件边界EIO（非HTTP伪错），成功/失败及解除重试核对状态、历史、请求和Git；挂起采用真实作答/复工及命令页作废，重读和项目迟到均有页面断言。旧非法API输入改写为页面无入口和缺失查询，不声称验证原HTTP错误码。 | 已迁移，目标用例已核验 |
| **WA-149**<br>`partialFailureMixedResults` | P | [SC-REQ-BATCH-09](../../../../scripts/tests/blackbox/requirements/requirements-batch.test.mjs) | 两accepted批量计划，第二写失败后只重试失败项 | 逐条由正式页面资格、执行及持久化承接；状态写失败为真实文件边界EIO（非HTTP伪错），成功/失败及解除重试核对状态、历史、请求和Git；挂起采用真实作答/复工及命令页作废，重读和项目迟到均有页面断言。旧非法API输入改写为页面无入口和缺失查询，不声称验证原HTTP错误码。 | 已迁移，目标用例已核验 |

## plan-requirement.mjs（原文件已退役）

原标识 `plan-requirement.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-150**<br>`planAcceptedRequirement` | P | [SC-REQ-LIFE-02](../../../../scripts/tests/blackbox/requirements/requirements-lifecycle.test.mjs)<br>[SC-REQ-FLOW-13](../../../../scripts/tests/blackbox/requirements/requirements-transitions.test.mjs) | 从页面新建→接受→计划，重复读状态与列表 | 逐条由正式页面资格、执行及持久化承接；状态写失败为真实文件边界EIO（非HTTP伪错），成功/失败及解除重试核对状态、历史、请求和Git；挂起采用真实作答/复工及命令页作废，重读和项目迟到均有页面断言。旧非法API输入改写为页面无入口和缺失查询，不声称验证原HTTP错误码。 | 已迁移，目标用例已核验 |
| **WA-151**<br>`planGuardRejectsUnacceptedItem` | P | [SC-REQ-FLOW-13](../../../../scripts/tests/blackbox/requirements/requirements-transitions.test.mjs) | submitted条目尝试可见状态操作，接受后再移计划 | 逐条由正式页面资格、执行及持久化承接；状态写失败为真实文件边界EIO（非HTTP伪错），成功/失败及解除重试核对状态、历史、请求和Git；挂起采用真实作答/复工及命令页作废，重读和项目迟到均有页面断言。旧非法API输入改写为页面无入口和缺失查询，不声称验证原HTTP错误码。 | 已迁移，目标用例已核验 |

## contract-hidden-prel-release.mjs（隐藏用例已退役）

原标识 `prel-release.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-152**<br>`prelFromBuildFreezeChain` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-153**<br>`prelRunGuards` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## contract-mixed-hidden-project-global.mjs（剩余隐藏用例已退役）

原标识 `project-global.mjs`；剩余隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-154**<br>`healthAndScanBaseline` | P | [SC-PROJECT-04](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-21](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-TASK-10](../../../../scripts/tests/blackbox/tasks/tasks.test.mjs) | 正式页面加载健康/项目探测并扫描，任务页探测宿主 | 真实健康注册表与选择器、扫描存在/缺失计数、全失效移出空态；宿主探测loading/未安装/失败/重试/检测到完整页面状态，无隐式写。 | 已迁移，目标用例已核验 |
| **WA-155**<br>`fsEndpointsReadSeededFiles` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-156**<br>`projectRegistryRoundtrip` | P | [SC-PROJECT-01](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-07](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-08](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-17](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-18](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-23](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-SETTING-08](../../../../scripts/tests/blackbox/setting/settings.test.mjs) | 正式项目面板导入、预览、移出及再次扫描 | 正式导入/预检/移出/重复导入/未初始化拒绝；扫描后目录恢复、另一页面已移出均真实重核跳过；非法路径在输入表单拒绝，新布局迁移禁用，无Git提交。 | 已迁移，目标用例已核验 |

## project-manage.mjs（原文件已退役）

原标识 `project-manage.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-157**<br>`switchProjectIsolationAndCallbacks` | P | [SC-PROJECT-20](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-14](../../../../scripts/tests/blackbox/project/project.test.mjs) | A有抽屉/任务/搜索时切B，再同项切换和返回A | 通过真实选择器切换同单号的两个项目，已勾选及打开详情被清理；新项目搜索重新发起且URL同步、同名选择零额外轮询；浏览快照隔离由14验证。内部缓存/回调改为实际页面后果。 | 已迁移，目标用例已核验 |
| **WA-158**<br>`previewAndInitProjectFlow` | P | [SC-PROJECT-01](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-02](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-15](../../../../scripts/tests/blackbox/project/project-init.test.mjs) | 正式项目面板预览/确认初始化/复检 | 初始化前路径校验与预检零落盘；真实初始化建立数据/状态/运行说明/计数器/忽略规则，首单001；完成后入口消失而非通过内部函数强发重复初始化。 | 已迁移，目标用例已核验 |
| **WA-159**<br>`importProjectFlow` | P | [SC-PROJECT-07](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-08](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-18](../../../../scripts/tests/blackbox/project/project.test.mjs) | 导入未初始化目录失败，再导入已初始化B并重复导入 | 正式表单导入未初始化目录被拒；已初始化目录导入并落位，重复导入注册表仅一条，不重建数据。 | 已迁移，目标用例已核验 |
| **WA-160**<br>`removeProjectFlow` | P | [SC-PROJECT-03](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-17](../../../../scripts/tests/blackbox/project/project.test.mjs) | 分别移非当前、当前、最后一个项目 | 取消/确认、非当前/当前/最后项目移出完整矩阵；详情保留或清理、自动落位、最后空态、磁盘数据保留。 | 已迁移，目标用例已核验 |
| **WA-161**<br>`scanAndRemoveMissingFlow` | P | [SC-PROJECT-04](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-19](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-21](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-01](../../../../scripts/tests/blackbox/project/project.test.mjs) | 扫描存在/失效目录后批量移失效，再测试全部失效 | 正式检测区分存在/不存在目录，取消批量零写，确认移出后复扫保留成功反馈；当前全部失效移出后空表不回播；相对路径在正式项目表单拒绝，不构造不可见候选。 | 已迁移，目标用例已核验 |
| **WA-162**<br>`refreshProjectRegistryStateTransitions` | P | [SC-PROJECT-17](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-18](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-10](../../../../scripts/tests/blackbox/project/project.test.mjs) | 注册表非空→空，读取故障时保旧列表，恢复后重试 | 成功非空/最终空表/读取503与重试均经页面执行，失败不清磁盘注册表；目标条失败禁用并在重试后恢复。 | 已迁移，目标用例已核验 |
| **WA-163**<br>`applyProjectListConvergence` | P | [SC-PROJECT-17](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-10](../../../../scripts/tests/blackbox/project/project.test.mjs) | 正式项目面板依次呈现单项目/空注册表/损坏注册表并重试 | 对外结果以非空选择器、移出最后项目的空态与新建目标条禁用/恢复承接，不伪造health成功JSON注入null私有参数。 | 已迁移，目标用例已核验 |
| **WA-164**<br>`scanSilentPropagation` | P | [SC-PROJECT-19](../../../../scripts/tests/blackbox/project/project.test.mjs) | 常规扫描后执行会触发生产静默复扫的项目操作 | 正常扫描显示检测中并禁用批量移出；确认移出后的自动静默复扫得到零缺失，成功1项操作反馈保留。 | 已迁移，目标用例已核验 |

## contract-hidden-release-boundary-completion.mjs（隐藏用例已退役）

原标识 `release-boundary-completion.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-165**<br>`releaseReadinessPreservesTargetStages` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-166**<br>`releaseDraftNormalizationAndCancellation` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## contract-hidden-release-completion.mjs（隐藏用例已退役）

原标识 `release-completion.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-167**<br>`cancelAndRefreshConvergeThroughOwnedFlows` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-168**<br>`planConfirmationBindsSelectedPlanAndDoesNotDoubleStart` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-169**<br>`invalidRestoredRunFallsBackWithoutRequest` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## contract-hidden-release-plan.mjs（隐藏用例已退役）

原标识 `release-plan.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-170**<br>`releaseEnvSummary` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-171**<br>`releaseRunLedger` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-172**<br>`productReleaseStateAndConfig` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## contract-hidden-release-workflows-migration.mjs（隐藏用例已退役）

原标识 `release-workflows-migration.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-173**<br>`saveDraftPreservesExactConfiguration` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-174**<br>`precheckWaitsForPlanAndNeverStartsAutomatically` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-175**<br>`precheckFailureKeepsDraftAndAllowsRetry` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-176**<br>`createSingleFlightReleasesBusyAfterCompletion` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-177**<br>`productConfigTrimsInputAndPreservesDraftOnFailure` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-178**<br>`productPlanIsReadOnlyUntilExplicitConfirmation` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-179**<br>`refreshFailureRetainsLastReadableList` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-180**<br>`projectResetCancelsOwnedPollAndDrafts` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## contract-hidden-req-discussion-migration.mjs（隐藏用例已退役）

原标识 `req-discussion-migration.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-181**<br>`unchangedDraftPreservesUncheckedItemsAndNewDraftResetsSelection` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-182**<br>`readerParsesRealSourceLinesAndRetainsBlocksOnFailure` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-183**<br>`quoteSnapshotPrecedesClipboardAndFallbackContainsExactSource` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-184**<br>`failedQuoteSnapshotDoesNotBlockCopyFallback` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-185**<br>`archiveNeverAppliesREADMEChangesAndApplyIsExplicitAndIdempotent` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-186**<br>`refreshFailureKeepsResultsAndOnlyRendersChangedError` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## contract-mixed-hidden-restore-completion.mjs（剩余隐藏用例已退役）

原标识 `restore-completion.mjs`；剩余隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-187**<br>`bootProjectPreferenceAndDeepLinkPrecedence` | P | [SC-PROJECT-22](../../../../scripts/tests/blackbox/project/project.test.mjs)<br>[SC-PROJECT-12](../../../../scripts/tests/blackbox/project/project.test.mjs) | 准备URL/记忆/default组合及合法/非法view后导航 | 正式浏览器URL项目优先于保存选择，移除URL后使用保存选择、再移除保存选择使用服务默认；有效模块深链优先、未知模块沿用快照。 | 已迁移，目标用例已核验 |
| **WA-188**<br>`snapshotRejectsDeletedDrawerAndInvalidModes` | P | [SC-PROJECT-22](../../../../scripts/tests/blackbox/project/project.test.mjs) | 浏览状态含已删条目/非法模式/旧搜索词后刷新 | 正式冷启动恢复非法view/batchMode和deleted详情，回需求和应用真实默认分析模式、搜索词恢复、不读已删除详情；无效文档页签回基本信息。内部夹具人工预置develop的保持语义改为真实默认模式。 | 已迁移，目标用例已核验 |
| **WA-189**<br>`discussionRestoreLoadsAndCloseClearsOnlyDetail` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-190**<br>`reqMountPreservesSameRequirementAndResetsChangedOne` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## settings-api.mjs（原文件已退役）

原标识 `settings-api.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-191**<br>`taskSettingsRoundtrip` | P | [SC-SETTING-01](../../../../scripts/tests/blackbox/setting/settings.test.mjs) | 正式设置页读取/切换autoPlan并刷新两次 | 真实设置默认关闭、编辑不提前保存、明确保存持久化；两次刷新不重复写入，其他质量字段保留且零Git提交。 | 已迁移，目标用例已核验 |
| **WA-192**<br>`dispatchSettingsRoundtrip` | P | [SC-DISPATCH-15](../../../../scripts/tests/blackbox/tasks/dispatch.test.mjs)<br>[SC-DISPATCH-16](../../../../scripts/tests/blackbox/tasks/dispatch-running.test.mjs) | 正式派发设置页读取默认，保存启用/30分钟，再填超范围 | 默认60/2及无CLI；保存30保留重试与计数器；越界真实400原文件不变、页面无密钥字段且无密钥落盘；缺CLI拒绝开启，受控可执行CLI真实开关enabled=true/false持久化。 | 已迁移，目标用例已核验 |
| **WA-193**<br>`cliCommandsStatic` | P | [SC-CMD-01](../../../../scripts/tests/blackbox/commands/commands.test.mjs) | 正式命令目录遍历分组并搜索Agent专属前缀 | 正式命令目录真实加载、搜索与清除，agentOnly各前缀不出现且零执行。目录元数据通过真实DOM及真实读取载荷联合核验。 | 已迁移，目标用例已核验 |
| **WA-194**<br>`layoutStateProbe` | P | [SC-SETTING-08](../../../../scripts/tests/blackbox/setting/settings.test.mjs)<br>[SC-PROJECT-01](../../../../scripts/tests/blackbox/project/project.test.mjs) | 正式设置查看现代/旧布局、项目面板输入非法路径 | 设置页真实POST布局探测显示现代布局且零迁移/提交；目录输入通过正式项目表单覆盖空、相对、不存在路径的明确拒绝及零非法初始化，不伪造内部path载荷。 | 已迁移，目标用例已核验 |

## contract-hidden-settings-completion.mjs（隐藏用例已退役）

原标识 `settings-completion.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-195**<br>`saveAfterProjectSwitchReleasesItsBusyWithoutReplacingNewDraft` | P | [SC-SETTING-16](../../../../scripts/tests/blackbox/setting/settings.test.mjs) | A官网保存挂起后切B，在B再编辑保存，放行A | 主项目真实保存响应迟到后新项目草稿保持、保存入口可用；再次保存绑定第二项目，刷新两次确认持久化与零额外写。 | 已迁移，目标用例已核验 |
| **WA-196**<br>`homepageSaveFailureKeepsInputAndRetryConverges` | P | [SC-SETTING-06](../../../../scripts/tests/blackbox/setting/settings.test.mjs) | 官网路径带空白保存失败后重试 | 保存失败保留原始目录和产品id；重试提交真实服务器并采用归一返回值，文件与请求次数独立核验。 | 已迁移，目标用例已核验 |
| **WA-197**<br>`staleHomepageReadCannotOverwriteNewProject` | P | [SC-SETTING-11](../../../../scripts/tests/blackbox/setting/settings.test.mjs) | A官网读取慢，切B加载后放A | 挂起官网真实读取响应，切项目并输入新草稿，放行后新草稿不被旧值覆盖且零保存。 | 已迁移，目标用例已核验 |
| **WA-198**<br>`targetSaveSingleFlightAndReleaseContextPreserved` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## contract-mixed-hidden-settings-factory-completion-bug-20261102-006.mjs（待处理）

原标识 `settings-factory-completion.mjs`；[当前待处理文件](../../../../scripts/tests/to-do/contract-mixed-hidden-settings-factory-completion-bug-20261102-006.mjs)。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-199**<br>`seqAndOwnershipBranches` | 缺陷受阻 | [SC-SETTING-TARGET-01](../../../../scripts/tests/blackbox/setting/settings-target-project-isolation.test.mjs) | 官网/发布目标的A/B读取或保存先后返回成功/失败 | BUG-20261102-006 已在真实页面复现，页面用例暂标 todo，不计通过；旧例挂起 to-do/（文件名关联该 bug），待修复后回收或退役。 | 已登记 Bug，保留旧例 |
| **WA-200**<br>`homepageAndReleaseLoadBranches` | P | [SC-SETTING-05](../../../../scripts/tests/blackbox/setting/settings.test.mjs)<br>[SC-SETTING-07](../../../../scripts/tests/blackbox/setting/settings.test.mjs)<br>[SC-SETTING-17](../../../../scripts/tests/blackbox/setting/settings.test.mjs)<br>[SC-SETTING-18](../../../../scripts/tests/blackbox/setting/settings.test.mjs) | 官网/目标加载、迟到、故障重试与ASC凭据缺位/存在 | 真实页面加载资格、默认none、错误与重读恢复；旧读取成功/503在途切项目后新草稿和目标不变；ASC存在与缺失均通过真实凭据文件存在性展示。 | 已迁移，目标用例已核验 |
| **WA-201**<br>`homepageAndReleaseSaveBranches` | 缺陷受阻 | [SC-SETTING-TARGET-01](../../../../scripts/tests/blackbox/setting/settings-target-project-isolation.test.mjs) | 正式官网/目标表单保存中改值/重复点击，跨项目后放旧成功/失败 | BUG-20261102-006 已在真实页面复现，页面用例暂标 todo，不计通过；旧例挂起 to-do/（文件名关联该 bug），待修复后回收或退役。 | 已登记 Bug，保留旧例 |
| **WA-202**<br>`returnToReleaseAndDispatchSettings` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-203**<br>`renderSettingsViewFlowAndPresentationBranches` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-204**<br>`newToggleLateAndPolicyDocStatusBranches` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## contract-settings-flow.mjs（保留）

原标识 `settings-flow.mjs`；[当前保留文件](../../../../scripts/tests/to-do/contract-settings-flow-bug-20261102-005.mjs)。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-205**<br>`taskSettingsRoundtrip` | P | [SC-SETTING-01](../../../../scripts/tests/blackbox/setting/settings.test.mjs)<br>[SC-SETTING-02](../../../../scripts/tests/blackbox/setting/settings.test.mjs)<br>[SC-SETTING-15](../../../../scripts/tests/blackbox/setting/settings.test.mjs) | 正式任务设置开关保存重载，再注入保存故障 | 真实开关保存/重读与失败保留和重试；历史非布尔值默认关闭，页面载荷仅布尔输入，不通过内部函数构造非法调用。 | 已迁移，目标用例已核验 |
| **WA-206**<br>`gitBranchFlow` | P | [SC-PROJECT-16](../../../../scripts/tests/blackbox/project/project-init.test.mjs) | 正式设置读取分支，点切dev后重读 | 正式设置切dev后重复进入，真实Git分支及引用不变，单号提交索引正确，不追加写请求或Git提交。 | 已迁移，目标用例已核验 |
| **WA-207**<br>`layoutDetect` | 缺陷受阻 | [SC-SETTING-LAYOUT-01](../../../../scripts/tests/blackbox/setting/settings-layout-retry.test.mjs) | 设置页首次检测失败后点击重试 | 真实重试成功但旧错误仍显示，复现 BUG-20261102-005；用例暂标 todo。 | 已登记 Bug，保留旧例 |

## contract-hidden-settings-quality-devtesting.mjs（隐藏用例已退役）

原标识 `settings-quality-devtesting.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-208**<br>`factoryToleratesMissingModels` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-209**<br>`branchCoverageRoundtrip` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-210**<br>`branchCoverageFailureKeepsInputAndSingleFlight` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-211**<br>`developmentTestingDraftSaveAndClose` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-212**<br>`meitInvalidSelectionRejectedKeepsDraft` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-213**<br>`lateResponseCannotOverwriteSwitchedProject` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-214**<br>`loadFailureAndGithubConfirmation` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## contract-hidden-settings-residual-completion.mjs（隐藏用例已退役）

原标识 `settings-residual-completion.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-215**<br>`settingsDefaultsAndAvailability` | P | [SC-SETTING-17](../../../../scripts/tests/blackbox/setting/settings.test.mjs)<br>[SC-SETTING-07](../../../../scripts/tests/blackbox/setting/settings.test.mjs) | 新上下文进入官网/目标设置，观察加载/就绪/保存忙态 | 配置真实加载期间禁用，默认目标none；加载后可用、保存忙态禁用；缺ASC凭据明确提示；读取失败恢复可用。 | 已迁移，目标用例已核验 |
| **WA-216**<br>`publishContextIsStoredBeforeNavigation` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## contract-hidden-splitter-rules.mjs（隐藏用例已退役）

原标识 `splitter-rules.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-217**<br>`S1 范围夹取：下限 180，超 50% 上限封顶，极窄窗口保 180` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-218**<br>`S2 双约束上限：正常宽度取 min(视口50%, 视口-保底预算)` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-219**<br>`S3 记忆恢复：parseStoredWidth 合法值夹取，非法/缺失返回 null` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-220**<br>`S4 拖拽交互：down 记起点，move 实时夹取，up 提交恰一次；未按下不触发；cancel 同 up；dblclick 重置` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## task-entry-completion.mjs（原文件已退役）

原标识 `task-entry-completion.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-221**<br>`copyPrecedesSessionOpenAndFetchFailureStillOpens` | P | [SC-TASK-18](../../../../scripts/tests/blackbox/tasks/tasks.test.mjs) | 正式会话入口先复制提示词再请求打开，另读取503 | 浏览器剪贴板边界闸门+CDP只读导航观察证明复制完成前零会话导航；503取材失败仍导航、显式反馈且不改剪贴板。 | 已迁移，目标用例已核验 |
| **WA-222**<br>`laneQuickEntryDispatchesByLaneAndReleasesBusy` | P | [SC-REQ-TASK-07](../../../../scripts/tests/blackbox/requirements/requirements-tasks.test.mjs) | 已接受条目点击快捷完善，剪贴板拒绝 | 正式已接受档快捷创建真实分析任务，剪贴板失败时不跳走、按钮恢复、失败说明可见；去任务页读取同一提示词，不重复创建。 | 已迁移，目标用例已核验 |

## tasks-completion.mjs（原文件已退役）

原标识 `tasks-completion.mjs`；原文件已删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-223**<br>`terminalBlockedUsesContinuationAndDoesNotRecreate` | P | [SC-TASK-16](../../../../scripts/tests/blackbox/tasks/tasks.test.mjs) | 真实终态blocked运行点击继续原线程 | 真实结束批次记录重新执行只发送原runId的continue，复制原身份提示词并展示；不新建批次。 | 已迁移，目标用例已核验 |
| **WA-224**<br>`blockedFallbackNoneDoesNotWriteOrCopyAgain` | P | [SC-TASK-16](../../../../scripts/tests/blackbox/tasks/tasks.test.mjs) | 已有可续接活动记录时点击受阻续跑 | 真实服务器发现同条目已有running执行返回fallback none，页面反馈原message，不复制、不追加写请求。 | 已迁移，目标用例已核验 |
| **WA-225**<br>`activeRetryAndTerminalRefineHaveDifferentPayloads` | P | [SC-TASK-17](../../../../scripts/tests/blackbox/tasks/tasks.test.mjs) | 分别从开发active重试和完善终态重建 | 真实未结束开发批次通过另一待处理项保持活跃，重试仅runId；结束分析批次重建仅ids，复制真实分析提示词、旧记录保留。 | 已迁移，目标用例已核验 |
| **WA-226**<br>`abortRequiresExplicitConfirmation` | P | [SC-TASK-07](../../../../scripts/tests/blackbox/tasks/tasks.test.mjs) | 正式任务终止先取消再确认 | 正式危险确认取消零终止请求，再确认一次真实终止并展示终止态。 | 已迁移，目标用例已核验 |
| **WA-227**<br>`globalFailureKeepsPreviousDataAndRetryClearsError` | P | [SC-TASK-06](../../../../scripts/tests/blackbox/tasks/tasks.test.mjs) | 全局任务读取503后恢复重试 | 全局真实任务已加载后503保留原行，下一轮成功恢复；全局搜索不请求搜索API且总数保留。 | 已迁移，目标用例已核验 |

## contract-mixed-hidden-testing-domain-bug-20261102-007.mjs（待处理）

原标识 `testing-domain.mjs`；[当前待处理文件](../../../../scripts/tests/to-do/contract-mixed-hidden-testing-domain-bug-20261102-007.mjs)。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-228**<br>`evidenceLoadAndPresentation` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-229**<br>`emptyAndStaleEvidence` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-230**<br>`failureKeepsOldDataAndLateDrop` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-231**<br>`refreshEntryPoints` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-232**<br>`drawerTabRules` | 缺陷受阻 | [SC-REQ-TAB-01](../../../../scripts/tests/blackbox/requirements/requirements-tab-restore.test.mjs) | 正式需求/Bug详情在report/licenses/旧页签快照各场景切换 | BUG-20261102-007 已在真实页面复现，页面用例暂标 todo，不计通过；旧例挂起 to-do/（文件名关联该 bug），待修复后回收或退役。 | 已登记 Bug，保留旧例 |

## contract-hidden-time-local-fmt.mjs（隐藏用例已退役）

原标识 `time-local-fmt.mjs`；纯隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-233**<br>`六模块 fmtTime：Asia/Shanghai / America/Los_Angeles / UTC 三时区本地化、跨年、显式偏移与空值` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |

## contract-mixed-hidden-view-boundary-migration.mjs（剩余隐藏用例已退役）

原标识 `view-boundary-migration.mjs`；剩余隐藏用例已按用户决定删除，历史身份保留在机器台账。

| 编号 / 原用例 | 本次范围 | 正式页面目标 | 页面场景与操作 | P验收点 / 隐藏项处理 | 状态 |
| --- | --- | --- | --- | --- | --- |
| **WA-234**<br>`buildCheck` | P | [SC-BUILD-PUBLISH-01](../../../../scripts/tests/blackbox/build/build-publish.test.mjs)<br>[SC-BUILD-PUBLISH-03](../../../../scripts/tests/blackbox/build/build-publish.test.mjs) | 正式构建选已完成条目并执行发布检查，到二次确认止 | 真实页面创建/预检/计划读取后等待二次确认，检查中禁用关闭和重复创建；明确确认才发布并持久化真实版本状态。 | 已迁移，目标用例已核验 |
| **WA-235**<br>`marketingConflict` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-236**<br>`releasePrecheck` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-237**<br>`commandExecution` | P | [SC-CMD-12](../../../../scripts/tests/blackbox/commands/commands.test.mjs)<br>[SC-CMD-13](../../../../scripts/tests/blackbox/commands/commands.test.mjs) | 正式命令页list填类型req和--json后执行 | 正式命令页填参数执行，真实结果、最近和历史回看同文，必填/初始化/运行中资格禁用和单次请求。 | 已迁移，目标用例已核验 |
| **WA-238**<br>`reqApplyConflict` | 隐藏退役 | — | 原隐藏业务断言不再执行 | 用户决定退役该隐藏断言；不声称该断言已有页面覆盖。 | 已退役 |
| **WA-239**<br>`newFormProjectIsolation` | P | [SC-REQ-CREATE-07](../../../../scripts/tests/blackbox/requirements/requirements-create.test.mjs)<br>[SC-REQ-CREATE-15](../../../../scripts/tests/blackbox/requirements/requirements-create.test.mjs) | A新建在途双击并切B，再放响应 | 正式表单在途禁用防重复，切项目的新草稿不被旧创建响应关闭或覆盖，两次创建各绑定自己的项目。 | 已迁移，目标用例已核验 |
| **WA-240**<br>`boardPolling` | P | [SC-SITE-03](../../../../scripts/tests/blackbox/site/site-layout.test.mjs)<br>[SC-REQ-ROBUST-01](../../../../scripts/tests/blackbox/requirements/requirements-resilience.test.mjs) | 反复进入正式页面与任务面板，受控推进2秒轮询，再离开 | 完整应用反复导航后每两秒各读一次，离开页面后停止；首次真实读取失败显示错误，重新加载恢复，无隐式写入。 | 已迁移，目标用例已核验 |

## 本轮落实

- 26个文件仅改名分类：17个纯隐藏、9个混合；其余31个保留文件均为当前P整改范围。重命名不算迁移。
- 现有Blackbox中四处直接API检查已改为实际页面操作，保留观察真实请求与文件/Git结果。
- WA-241/242已由SC-CONFIRM-03/16承接，并补按钮恢复/重复制不重读断言后移除旧注册。
- WA-001由SC-REQ-HOLD-09/SC-TASK-15承接后，contract-app-boundary-completion.mjs整文件删除。
- 其余149条当前可见/混合旧例尚未全部迁移完成，不宣称全部Blackbox已完成整改。
