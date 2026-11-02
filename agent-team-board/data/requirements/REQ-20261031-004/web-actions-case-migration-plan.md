# web-actions 剩余用例逐例迁移清单

2026-11-02，REQ-20261031-004。源码实际仍注册 **58 文件 / 242 条**：240 条在台账标为 contract，另有两条虽已标 blackbox 但旧注册仍在。本表全部覆盖，不存在“无方案保留”项。

公共架构、前置包定义和完成标准见 [全量迁移方案](./web-actions-full-migration-plan.md)。P=产品页面；H=隔离生产模块宿主；C=公开接口/组件宿主；A=真实HTTP协议宿主。H/C/A与P分别统计，不冒充产品导航已开放。

所有目标文件均相对 `scripts/tests/blackbox/`；表内是拟新增或扩展的目标，尚未实施。每行依赖均指全量方案中具体工作包，不是“待分析”占位。各例的精确返回、引用、端口顺序及非法输入，按公共承接规则由C补齐；不以页面大致相同替代原合同。原文件哈希前缀用于定位本轮阅读版本，不是执行通过证据。WA-241/242 是从源码注册补出的两条，按文件归组，因此出现在 confirms 分组内。


## contract-app-boundary-completion.mjs（1 条）

原文件：[contract-app-boundary-completion.mjs](../../../../scripts/tests/web-actions/contract-app-boundary-completion.mjs)，本轮版本 SHA-256 前缀 `906cbc4b09a5`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-001**<br>`timelineAndAttemptRulesPreserveInputs` | P+C<br>`tasks/tasks.test.mjs`<br>`components/application.test.mjs` | 活动批次含缺 attempt 的 cancelled.kind=custom 受阻记录；declared/custom 时间线 | 打开记录和时间线、重开两次；组件提交同一事件数组 | 显示第1次/已取消且不可重试；倒序标签稳定；原数组前后相同 | C1 |

## contract-app-controls-completion.mjs（1 条）

原文件：[contract-app-controls-completion.mjs](../../../../scripts/tests/web-actions/contract-app-controls-completion.mjs)，本轮版本 SHA-256 前缀 `024d5db7ee8e`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-002**<br>`stopCancellationMakesNoRequest` | P+C<br>`tasks/dispatch.test.mjs`<br>`components/application.test.mjs` | 命令 gate 维持真实运行；组件另装配 project 有值但 codex 为空 | 点击停止后取消真实确认框；组件同样取消 | 停止 API 与 kill 均为0；运行仍在；保留原空模型零请求合同 | Q1,C1 |

## contract-app-residual-completion.mjs（1 条）

原文件：[contract-app-residual-completion.mjs](../../../../scripts/tests/web-actions/contract-app-residual-completion.mjs)，本轮版本 SHA-256 前缀 `bde57968312d`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-003**<br>`panelDefaultsStayInActionAndPreserveDrafts` | C<br>`components/application.test.mjs` | 四个空外部面板容器 | 点装配、填编辑草稿“草稿”、再次装配 | mode=init、seq=0、attr为空、hold不忙；重复装配保原稿 | C1 |

## contract-app-rules-completion.mjs（2 条）

原文件：[contract-app-rules-completion.mjs](../../../../scripts/tests/web-actions/contract-app-rules-completion.mjs)，本轮版本 SHA-256 前缀 `8733ed6380b9`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-004**<br>`queueAndRecordSearchRetainTotals` | P+C<br>`tasks/tasks.test.mjs`<br>`components/application.test.mjs` | 4条队列3条匹配；组件记录已载2条/远端7条，P另种超过一页记录 | 搜索“匹配”和B，进入队列/记录页签并加载更多 | 总数4/7不收窄、shown3/hidden1、最近D/C及记录2；P分页总数稳定 | C1 |
| **WA-005**<br>`attributionExcludesCommittedPaths` | P+C<br>`tasks/confirms.test.mjs`<br>`components/application.test.mjs` | own未入库、external待定未入库、committed待定已入库的公开输入；P种正常待归属文件 | 批量计入再排除external | 仅external被批量选择、committed不进attr、unresolved0、摘要2变1；合成组合在C完整验证 | C1,G1 |

## contract-application-composition.mjs（2 条）

原文件：[contract-application-composition.mjs](../../../../scripts/tests/web-actions/contract-application-composition.mjs)，本轮版本 SHA-256 前缀 `6eb06a9f2efb`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-006**<br>`assemblyIsLazyAndStatefulDomainsAreStable` | C<br>`components/application.test.mjs` | 最小公开UI端口及空状态，环境timer端口计数 | 装配、重复获取board/items/confirms/newForm、两次开始再停止轮询 | 装配零请求、seq0、四域身份token稳定；只增1个timer后回到基线 | C1,T1,R1 |
| **WA-007**<br>`pollingUsesExplicitDependenciesWithoutViewGlobals` | C<br>`components/application.test.mjs` | 仅公开application端口、不加载app.js；真实空看板服务 | 点initialize、设置项目输入、点poll | 首请求board、initialized=true、四条读取及顺序与原例一致；无View全局也成功 | C1 |

## contract-application-testing-wiring.mjs（1 条）

原文件：[contract-application-testing-wiring.mjs](../../../../scripts/tests/web-actions/contract-application-testing-wiring.mjs)，本轮版本 SHA-256 前缀 `118a19edc64a`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-008**<br>`testingDomainAdapterWiresEvidence` | C<br>`components/testing.test.mjs` | 条目tests/manifest.json存在但证据不全；application公共工厂 | 装配application/testing适配器、重复取得域、刷新当前条目 | actions存在且身份稳定，真实证据partial，application入口可用 | C1 |

## contract-banner-stack.mjs（2 条）

原文件：[contract-banner-stack.mjs](../../../../scripts/tests/web-actions/contract-banner-stack.mjs)，本轮版本 SHA-256 前缀 `71175e06d835`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-009**<br>`B1 层栈状态机：openLayer 追加/截断，truncateTo 回跳，均纯函数不改动原栈` | H+C<br>`modules/files.test.mjs`<br>`components/files.test.mjs` | 根/docs/docs/agent-team-board 三层；组件输入原栈 | 逐级打开、回docs/根；组件另选未知路径 | 追加/截断准确，未知回跳不变，原输入栈未变；不依赖产品files入口 | H1,C1,R1 |
| **WA-010**<br>`B2 面包屑派生：crumbOf 逐段产出，首段为根；DEFAULT_PATH 保持 agent-team-board/data` | H+C<br>`modules/files.test.mjs`<br>`components/files.test.mjs` | 项目名“项目”，路径agent-team-board/data | 打开默认目录、逐级点击面包屑；组件读默认路径 | 默认路径准确，根段注入项目名，三段name/path逐项一致 | H1,C1,R1 |

## contract-build-boundary-completion.mjs（7 条）

原文件：[contract-build-boundary-completion.mjs](../../../../scripts/tests/web-actions/contract-build-boundary-completion.mjs)，本轮版本 SHA-256 前缀 `8ea90a66329f`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-011**<br>`buildDialogOwnershipAndUnsavedGuard` | P+C<br>`build/build-docs.test.mjs`<br>`components/build.test.mjs` | 版本文档编辑new/disk=old；保存请求gate形成busy | 请求关闭、忙态再关闭、解除后放弃 | 先提示未保存，忙态保留，放弃移除一次；C核对pending.kind与null结果 | C1 |
| **WA-012**<br>`buildVersionAndReviewModels` | P+C<br>`build/build-docs.test.mjs`<br>`components/build.test.mjs` | published/merging版本；cn/en、MIGRATION、缺流程文件的计划 | 查看删除按钮及自定义文档审查；组件重复求模型 | 删除禁用、unsummarized/untranslated准确，计划原输入不变 | C1 |
| **WA-013**<br>`documentButtonsUseActionRules` | P+C<br>`build/build-docs.test.mjs`<br>`components/build.test.mjs` | cn已审核/en已译、canTranslate=true/canCommit=false；运行翻译1/4 | 进入文档步骤、启动状态读取；组件提交相同模型 | 翻译资格正确、提交禁用、运行中禁用且“翻译中1/4”；原布尔字段对应输出 | C1 |
| **WA-014**<br>`publishAndBetaRulesUseDomainModels` | P+C<br>`build/build-publish.test.mjs`<br>`components/build.test.mjs` | merged版本，succeeded/running发布账本，processing内测账本 | 进入发布/内测；工具边界声明所需状态；组件枚举同模型 | 已发布/发布中文案，processing不能修复；无需真实ASC账号 | C1,Q1 |
| **WA-015**<br>`buildSessionCopySingleFlight` | P+C<br>`build/build-answer.test.mjs`<br>`components/build.test.mjs` | 有效版本提示词；剪贴板写入gate | 连续点击会话入口，复制完成前后分别观察 | 只复制一次；完成前无打开，后仅打开一次；C记录copy/open精确序列 | U1,C1 |
| **WA-016**<br>`mergeScopeKeepsClassificationAndDeduplication` | P+C<br>`build/build-merge.test.mjs`<br>`components/build.test.mjs` | 两条真实条目共享源码祖先ABC/abc和文档祖先DEF；组件保留原plan | 选条目打开合并范围，重复查询组件 | 源码1/文档1/受影响2，hash归一abc且去重；输入不变 | G1,C1 |
| **WA-017**<br>`releaseEntryWaitsForActualRead` | P+C<br>`build/build-publish.test.mjs`<br>`components/build.test.mjs` | 有效版本；build-publish/state响应gate | 打开发布页；组件调用公开openReleaseTab并显示Promise状态；放行 | gate前pending且loading，后ready/settled；目标读取恰1次 | C1 |

## contract-build-doc-rules-migration.mjs（10 条）

原文件：[contract-build-doc-rules-migration.mjs](../../../../scripts/tests/web-actions/contract-build-doc-rules-migration.mjs)，本轮版本 SHA-256 前缀 `126a9a8cf395`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-018**<br>`req-20260922-003 L4-4` | P+C<br>`build/build-docs.test.mjs`<br>`components/build-rules.test.mjs` | migration.md、My-Doc_2、空、41字符、1ABC、A/B、保留名/重复；20份已存在文档 | 从新增文档表单逐项提交；组件补完整规范化矩阵 | MIGRATION/MY-DOC_2；逐项错误及20份上限，拒绝零写入 | C1,R1 |
| **WA-019**<br>`bug-20260922-002 L4-1` | P+C<br>`build/build-docs.test.mjs`<br>`components/build-rules.test.mjs` | cn/en与MIGRATION；候选MIGRATION_EN、SECURITY | 展开文档列表、增删自定义文档；组件输入文件名反查 | 两语言custom/lang正确；标准README反查null；重名拒绝、SECURITY通过 | C1,R1 |
| **WA-020**<br>`req-20260924-004 L4-1` | P+C<br>`build/build-docs.test.mjs`<br>`components/build-rules.test.mjs` | 校对issues含LF/CRLF/空行/首尾空白/单段，另null与空串 | 查看建议卡片；组件选择输入类型并提交 | 三条按序去空白且原文保留、单段不拆、空/null均空数组 | C1,R1 |
| **WA-021**<br>`req-20260924-004 L4-2` | P+C<br>`build/build-docs.test.mjs`<br>`components/build-rules.test.mjs` | 第12行/第3行/第105行/带序号第3行、7、/12:/L9、无行号/空 | 点击建议定位；组件逐项解析 | 行号12/3/105/3/7/12/9，缺失null；真实文档锚定正确 | C1,R1 |
| **WA-022**<br>`req-20260924-006 L4-1` | P+C<br>`build/build-docs.test.mjs`<br>`components/build-rules.test.mjs` | 标准/省略原文/无行号/删除/无箭头/相同替换/空建议 | 查看应用按钮与预览；组件提交全矩阵 | line/before/after/applicable精确保留；删除可用、无意义/无替换不可用 | C1,R1 |
| **WA-023**<br>`req-20260924-006 L4-2` | P+C<br>`build/build-docs.test.mjs`<br>`components/build-rules.test.mjs` | 网络不可达/登录、404/内链缺失、形近/同音、语法、长句/标题层级 | 展示校对卡片；组件逐条分类 | 待确认/链接/错别字/语法/行文规范九个样本不漏 | C1,R1 |
| **WA-024**<br>`req-20260924-006 L4-3` | P+C<br>`build/build-docs.test.mjs`<br>`components/build-rules.test.mjs` | 三行文档；行号命中/不符/999、无行号存在/缺失、空before | 应用各建议；失败后重读文档，组件冻结输入 | 只改目标一次；stale/error不覆盖；返回content准确、原输入不变 | C1,R1 |
| **WA-025**<br>`req-20260924-006 L4-4` | P+C<br>`build/build-docs.test.mjs`<br>`components/build-rules.test.mjs` | done两建议；accepted/rejected/stale决断；running/failed/缺run/null/异run键 | 依次决断、切运行；组件枚举空输入 | 待处理2→1→0，stale已处理，其余阶段0，异run决断不扣本轮 | C1,R1 |
| **WA-026**<br>`bug-20260925-002 L4-1` | P+C<br>`build/build-docs.test.mjs`<br>`components/build-rules.test.mjs` | 服务端chk-a决断、本地同run stale/旧chk-z决断、无run | 读取并决断、切换校对轮次；组件输入原map | 键补run前缀、本地同run覆盖、旧run键丢弃、无run清空 | C1,R1 |
| **WA-027**<br>`bug-20260925-002 L4-2` | P+C<br>`build/build-docs.test.mjs`<br>`components/build-rules.test.mjs` | 已含after/不含after、行99、无行号、删除型after空 | 重开已应用建议与过期建议；组件逐项检测 | 逐项true/false与原例一致；删除型保守false，不重复覆盖 | C1,R1 |

## contract-build-edit-migration.mjs（1 条）

原文件：[contract-build-edit-migration.mjs](../../../../scripts/tests/web-actions/contract-build-edit-migration.mjs)，本轮版本 SHA-256 前缀 `de87165b3201`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-028**<br>`refreshDoesNotLoseEditedAnswer` | P+C<br>`build/build-answer.test.mjs`<br>`components/build.test.mjs` | 解析GOOD后人工改名“后台刷新仍保留”和说明；真实state读取 | 模态内保稿；组件宿主外部“刷新”控件调用公开refresh，随后应用 | 原回答text和人工name均保留，save载荷是人工名；精确refresh路径由C承接 | C1 |

## contract-build-lifecycle-completion.mjs（2 条）

原文件：[contract-build-lifecycle-completion.mjs](../../../../scripts/tests/web-actions/contract-build-lifecycle-completion.mjs)，本轮版本 SHA-256 前缀 `a1b702d6e461`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-029**<br>`restoredLegacyStepAndMissingVersionConverge` | P+C<br>`build/build-workflows.test.mjs`<br>`components/build.test.mjs` | 快照选择deleted版本/link旧步骤，查询old/第4页；仅BLD-1存在 | 播种快照后加载；组件提交同pendingRestore | 选择清空、plan步骤、查询空/页1、pf/rel空；不请求不存在版本 | S1,C1 |
| **WA-030**<br>`repeatedLifecycleReconcileDoesNotDuplicateReadOrPoll` | P+C<br>`build/build-workflows.test.mjs`<br>`components/build.test.mjs` | 真实版本文档步骤，受控timer端口 | 重复进入文档/重复reconcile，再离开到plan | 计划只读1次，timer身份稳定，离开null且计时器回基线；P检查离开后无读取 | C1,T1,R1 |

## contract-commands-boundary-completion.mjs（3 条）

原文件：[contract-commands-boundary-completion.mjs](../../../../scripts/tests/web-actions/contract-commands-boundary-completion.mjs)，本轮版本 SHA-256 前缀 `683c279eb4c9`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-031**<br>`commandSelectionAndInputOwnership` | P+C<br>`commands/commands.test.mjs`<br>`components/commands.test.mjs` | 命令a/b，a旧参数和一条stdout=one历史 | 切b、填“ 原文 ”、再选b、填“ --json ”、选历史 | 换命令清参/同命令保参，extra归一，显示one，全程不运行命令 | C1 |
| **WA-032**<br>`commandListAndEligibilityModel` | P+C<br>`commands/commands.test.mjs`<br>`components/commands.test.mjs` | 同组a描述匹配/b不匹配；未初始化→已初始化→running | 搜索“ 匹配 ”、填写必填单号、挂起运行；组件给原spec | 仅a；未初始化/缺必填/运行中禁用，填写后启用；模型结果精确 | C1 |
| **WA-033**<br>`initialStateDefaultsBelongToAction` | P+C<br>`commands/commands.test.mjs`<br>`components/commands.test.mjs` | 空命令组件状态与新浏览上下文 | 进入命令页；组件点createCommandsState | 默认recent、不运行，vals/history为空；装配无请求 | C1 |

## contract-confirm-lifecycle-migration.mjs（2 条）

原文件：[contract-confirm-lifecycle-migration.mjs](../../../../scripts/tests/web-actions/contract-confirm-lifecycle-migration.mjs)，本轮版本 SHA-256 前缀 `ee22492ee775`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-034**<br>`stopPredicateEndsObservationAfterExactlyOneRead` | C<br>`components/confirms.test.mjs` | 真实running确认任务；停止条件控件在第二次检查为true | 点观察，推进1秒并启用停止条件 | 仅1次任务GET，观察Promise返回null，后续推进不再读 | C1,T1 |
| **WA-035**<br>`defaultObserverReturnsTerminalTask` | C<br>`components/confirms.test.mjs` | 真实done且result.ok=true任务，无自定义停止条件 | 点默认观察器、推进1秒 | Promise终态返回done/ok=true；不误停或追加观察 | C1,T1 |

## contract-confirms-completion.mjs（4 条）

原文件：[contract-confirms-completion.mjs](../../../../scripts/tests/web-actions/contract-confirms-completion.mjs)，本轮版本 SHA-256 前缀 `dc49241f0068`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-036**<br>`latePromptCannotCopyOrMutateNewProject` | P+C<br>`tasks/confirms.test.mjs`<br>`components/confirms.test.mjs` | A续跑读取gate；B已有新提示词并处于新busy | A点击获取后切B、B开始获取，再放行A | 不写旧剪贴板、不改B提示/忙态，A自己的busy释放，请求project=A | C1,U1 |
| **WA-037**<br>`resumeFetchSingleFlightAndEmptyPromptNeverCopies` | C<br>`components/confirms.test.mjs` | 无活动完善批次，公开方法不传batchId，真实/api/refine/current返回batch:null；响应gate | 重复点获取再放行 | 只读1次、empty、零复制、busy复位；验证生产空批次分支，不伪造成功JSON | C1,U1 |
| **WA-241**<br>`keepRetainsQueueAndSendsOnlyNote` | P+C<br>`tasks/confirms.test.mjs`<br>`components/confirms.test.mjs` | waiting分析确认、说明“先保持挂起”；台账已标blackbox但旧注册仍在 | 点击保持挂起、重读清单；组件执行原公开动作 | 仅1请求且仅note、不恢复队列；提示已保持挂起、busy释放；核对现有承接后移除旧注册 | C1 |
| **WA-242**<br>`resumePromptCopiesSameFetchedTextAndRecopyDoesNotRequest` | P+C<br>`tasks/confirms.test.mjs`<br>`components/confirms.test.mjs` | 真实续跑批次、复制端口拒绝；台账已标blackbox但旧注册仍在 | 获取并复制提示词失败，再点击重新复制 | GET绑定batchId/project，提示词trim且含完善指令；copy-failed保词，第二次同文本复制且不再读取 | C1,U1 |

## contract-diff-view-rules.mjs（11 条）

原文件：[contract-diff-view-rules.mjs](../../../../scripts/tests/web-actions/contract-diff-view-rules.mjs)，本轮版本 SHA-256 前缀 `fc64dbf4d996`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-038**<br>`T1 解析 unified diff：行分类与旧/新行号与 git 原文一致（含注记行不计行号）` | P+C<br>`tasks/confirms.test.mjs`<br>`components/diff.test.mjs` | 原两hunk unified diff含meta/note、增删上下文与特殊字符 | 打开真实差异；组件宿主输入原diff并点解析/渲染 | 逐行类型/旧新行号/原文一致，note不消费行号；精确rows通过公开输出核验 | G1,C1 |
| **WA-039**<br>`T1b 计数缺省 hunk 头（@@ -1 +1 @@）按 1 行消费推进` | P+C<br>`tasks/confirms.test.mjs`<br>`components/diff.test.mjs` | hunk头@@ -1 +1 @@，一删一增 | 打开差异并在组件渲染同文本 | 旧/新行号均1；缺省count按1消费 | G1,C1 |
| **WA-040**<br>`T2 长段上下文默认折叠（≥8 收中段、头尾各留 3）；短段不折叠；展开后就地展开且不影响其他段` | P+C<br>`tasks/confirms.test.mjs`<br>`components/diff.test.mjs` | 20行长上下文和短3行段 | 打开、点击展开长段 | 仅长段折14行，头尾各3，短段不折，展开中段可见且无残留展开行 | G1,C1 |
| **WA-041**<br>`T3 未跟踪新文件：整文件按新增行呈现，头部标注「（新文件，未纳入版本控制）」` | P+C<br>`tasks/confirms.test.mjs`<br>`components/diff.test.mjs` | 未跟踪三行新文件含<b> | 打开差异 | 新文件提示、三行add、新行号1..3/旧行号空；标签转义 | G1,C1 |
| **WA-042**<br>`T4 统一视图：四类行样式类可区分、行首标记保留、行号列呈现、内容置于 CODE 且转义` | P+C<br>`tasks/confirms.test.mjs`<br>`components/diff.test.mjs` | 含四类行与const代码的差异 | 选择统一视图 | 四类样式、+/-、双行号列、CODE文本准确且不二次转义 | G1,C1 |
| **WA-043**<br>`T5 并排视图：成对删除/新增行左右对齐同一行，未配对行单侧呈现，两栏行号正确` | P+C<br>`tasks/confirms.test.mjs`<br>`components/diff.test.mjs` | 成对2→3及未配对新增c，含远端行23 | 切并排后比对两视图 | 左删右增同排、未配对空格占位、两栏行号、分隔；内容无丢失 | G1,C1 |
| **WA-044**<br>`T6a 成对行字符级高亮：公共前后缀外的中段标注；纯增删/一致行不高亮` | C<br>`components/diff.test.mjs` | const b=2/3、一致abc、空/新增、删除/空 | 组件输入双文本并点高亮，再真实渲染 | pre/oldMid/newMid/post准确；一致/纯增删返回null | C1 |
| **WA-045**<br>`T6b 渲染含 dv-ch 片段；上下文行无 dv-ch` | P+C<br>`tasks/confirms.test.mjs`<br>`components/diff.test.mjs` | 替换2→3与普通上下文 | 分别选择统一/并排 | 2/3有dv-ch片段，上下文无字符高亮；组件输出与真实DOM对应 | G1,C1 |
| **WA-046**<br>`T7a 挂载：空差异显示「（与 HEAD 一致：无差异——可能已补交入库）」；正常差异渲染标题与切换` | P+C<br>`tasks/confirms.test.mjs`<br>`components/diff.test.mjs` | 空diff与scripts/lib/impl.mjs非空diff | 依次打开两文件差异 | 空态“与HEAD一致”且无折叠；非空标题、主体及统一/并排切换完整 | G1,C1 |
| **WA-047**<br>`T7b 视图切换：保持展开状态与滚动位置不丢失` | P+C<br>`tasks/confirms.test.mjs`<br>`components/diff.test.mjs` | 可折叠长差异，容器足够滚动 | 展开、滚到42、切并排再切统一 | 中段仍展开、无旧展开按钮、滚动42保持、内容一致 | G1,C1 |
| **WA-048**<br>`T7c 切换文件：折叠状态按文件重置，视图偏好保留` | P+C<br>`tasks/confirms.test.mjs`<br>`components/diff.test.mjs` | a/b两份相同可折叠长差异 | a展开且切并排，打开b | b重新折叠、并排偏好保留、标题为b；不串展开状态 | G1,C1 |

## contract-discussion-workflows-migration.mjs（9 条）

原文件：[contract-discussion-workflows-migration.mjs](../../../../scripts/tests/web-actions/contract-discussion-workflows-migration.mjs)，本轮版本 SHA-256 前缀 `cd69be57c7ca`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-049**<br>`draftOverridesPreserveFieldsAndSkipUnselectedOrInvalid` | H+C<br>`modules/discussion.test.mjs`<br>`components/discussion.test.mjs` | ASK候选D1/D2/D3；D1全字段编辑，D2未选，D3空标题 | 勾选编辑后创建 | 仅D1以trim标题和全部字段提交，转actions、显示真实itemId，非法项提示；C核载荷字段 | H1,C1 |
| **WA-050**<br>`emptySelectionAndInvalidDraftNeverWrite` | H<br>`modules/discussion.test.mjs` | 一个有效候选，可编辑描述 | 先取消全选创建，再勾选但清空必填创建 | 两次均零写请求，分别提示先勾选/必填，草稿不丢 | H1 |
| **WA-051**<br>`partialCreateRetriesOnlyFailedDraftAndSingleFlight` | H+C<br>`modules/discussion.test.mjs`<br>`components/discussion.test.mjs` | D1/D2，D2状态文件写故障，create响应gate | 连续创建、放行、解除故障只重试D2 | 首轮仅1请求；成功1失败1，重试只送D2且不重复建D1 | H1,F1,C1 |
| **WA-052**<br>`organizeOnlyOpensPromptAndDoesNotTerminateDiscussion` | H+C<br>`modules/discussion.test.mjs`<br>`components/discussion.test.mjs` | discussing讨论及现有纪要 | 点整理 | 打开organize提示词，状态仍讨论中，无终止/写请求；C核prompt.kind | H1,C1 |
| **WA-053**<br>`archiveResumeFollowsFilterAndKeepsPublishedOutcomes` | H+C<br>`modules/discussion.test.mjs`<br>`components/discussion.test.mjs` | 讨论含已发布“保留纪要” | 归档、筛选归档、继续讨论 | 筛选随状态切换，纪要两次均保留；事件端口emitState被实际调用 | H1,C1 |
| **WA-054**<br>`rereadRefreshesDetailAndRequestFailureIsRetryable` | H+C<br>`modules/discussion.test.mjs`<br>`components/discussion.test.mjs` | 详情存在；reread首轮500 | 点重新读取、解除故障再点 | 失败保详情/可重试，成功刷新详情且reading恢复；C保原对象身份合同 | H1,C1 |
| **WA-055**<br>`editingRefreshesOnlyListAndDefersDetail` | H+C<br>`modules/discussion.test.mjs`<br>`components/discussion.test.mjs` | 打开讨论候选编辑，生产poll有列表变化 | 保持输入焦点触发poll，再结束编辑 | 先只刷新列表、不重绘详情并标待更新；C核pendingRefresh和端口次数 | H1,C1,T1 |
| **WA-056**<br>`lateDetailCannotReplaceAnotherSelection` | H<br>`modules/discussion.test.mjs` | ASK-A详情GET挂起，ASK-B真实记录 | 打开A再选B后放行A | 仍展示B标题/内容，A不覆盖B | H1 |
| **WA-057**<br>`searchReportsTotalAndCurrentFilterWithoutNetwork` | H+C<br>`modules/discussion.test.mjs`<br>`components/discussion.test.mjs` | 3讨论：匹配讨论中/匹配已归档/不匹配讨论中 | 输入“ 讨论 ”并切筛选 | matched2/visible1/total3、trim；查询无网络，C精确searchStats | H1,C1 |

## contract-dispatch-flow.mjs（6 条）

原文件：[contract-dispatch-flow.mjs](../../../../scripts/tests/web-actions/contract-dispatch-flow.mjs)，本轮版本 SHA-256 前缀 `a72a0efb34c6`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-058**<br>`dispatchDataConvergence` | P+C<br>`tasks/dispatch.test.mjs`<br>`components/dispatch.test.mjs` | 空运行账本、真实设置；外部render端口计数 | 首次刷新，再同数据刷新 | 首次changed/一次render/有settings/总0；次刷changed=false不重绘 | C1 |
| **WA-059**<br>`dispatchPendingConvergence` | P+C<br>`tasks/dispatch.test.mjs`<br>`components/dispatch.test.mjs` | pending一条REQ及requestId=pd-1 | 进入派发、刷新两次 | 徽标1且原因正确；C count/byItem/requestId/sig及第二次changed=false | C1 |
| **WA-060**<br>`appendRunLogConvergence` | P+C<br>`tasks/dispatch.test.mjs`<br>`components/dispatch.test.mjs` | 真实UTF-8事件日志；组件状态分别关闭/错run/EOF | 打开正确运行读取、自动轮询、手动刷新；组件提交原边界 | 完整日志、字节offset/eof准确；关/错run/EOF自动skipped，手动允许重读 | C1,T1 |
| **WA-061**<br>`commitStatusConvergence` | P+C<br>`requirements/requirements-detail.test.mjs`<br>`components/dispatch.test.mjs` | 初始空提交索引，后通过Git加入关联提交 | 关抽屉刷新两次、再开抽屉更新索引 | 首刷列表/同值不重绘，详情关闭不渲染、打开更新；Map/error与changed精确核验 | C1,G1 |
| **WA-062**<br>`workspaceAppsConvergence` | P+C<br>`tasks/tasks.test.mjs`<br>`components/dispatch.test.mjs` | Applications种子缺位/存在，探测首次未loaded | 首次探测、再次进入、点force重试 | loaded后不重复读、布尔宿主结果准确；C skipped/渲染次数与force输入 | C1 |
| **WA-063**<br>`domainVocabsAndRules` | P+C<br>`tasks/dispatch.test.mjs`<br>`components/dispatch.test.mjs` | 等待/暂停恶意HTML/依赖阻塞/取消记录及knownIds初始集 | 查看各任务提示；组件提交完整词表和两轮条目集合 | 标签/转义/重试资格/五筛选准确；knownIds只增不删及原词表键全部保留 | C1 |

## contract-drafts-completion.mjs（3 条）

原文件：[contract-drafts-completion.mjs](../../../../scripts/tests/web-actions/contract-drafts-completion.mjs)，本轮版本 SHA-256 前缀 `ec8bd819e411`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-064**<br>`marketingInputsOnlyChangeDraftAndDirty` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | 定位、证据、定价候选已有草稿 | 编辑简介/证据/套餐名，不保存 | 仅draft/priceDraft与dirty变化、零请求；C核各外部输入容器 | H1,C1 |
| **WA-065**<br>`aiTypeChangeInvalidatesPreviousTaskAndLoadsCorrectInputs` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | AI已有created任务，日期2026-09-01..07 | 类型切换review | 旧created清空，读取type/from/to/project准确，新资料展示 | H1,C1 |
| **WA-066**<br>`discussionDraftIsScopedAndBusySelectionIsProtected` | H+C<br>`modules/discussion.test.mjs`<br>`components/discussion.test.mjs` | ASK1/ASK2各有D1，创建中busy | 分别编辑/取消选择，busy时尝试选择 | 草稿按ASK/D1隔离，忙时选择不变，零提交；C保选择守卫矩阵 | H1,C1 |

## contract-files-cache-legacy.mjs（1 条）

原文件：[contract-files-cache-legacy.mjs](../../../../scripts/tests/web-actions/contract-files-cache-legacy.mjs)，本轮版本 SHA-256 前缀 `83b0d861c8e6`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-067**<br>`legacyCacheRefresh` | H+C<br>`modules/files.test.mjs`<br>`components/files.test.mjs` | 两层旧缓存、tiny.png/fresh.md；普通/延迟/单层故障三组 | 刷新、挂起时再刷新、故障时重试 | 各层1读/统一render1，新增可见，失败层旧缓存保留，busy总复位 | H1,C1,R1 |

## contract-files-completion.mjs（4 条）

原文件：[contract-files-completion.mjs](../../../../scripts/tests/web-actions/contract-files-completion.mjs)，本轮版本 SHA-256 前缀 `00ec2e1e5fb0`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-068**<br>`layerStackTruncatesAndReusesCache` | H+C<br>`modules/files.test.mjs`<br>`components/files.test.mjs` | docs/sub目录 | 下钻docs/sub再回docs/根 | 层栈准确截断、缓存复用仅2读；C输出原layers | H1,C1,R1 |
| **WA-069**<br>`refreshSingleFlightKeepsFailedLayerCache` | H+C<br>`modules/files.test.mjs`<br>`components/files.test.mjs` | 根响应gate、docs500且已有old缓存 | 连续刷新后放行 | 仅两层各1读，根更新/docs旧内容及引用不变，忙态释放 | H1,C1,R1 |
| **WA-070**<br>`lateFileCannotReplaceLatestSelection` | H+C<br>`modules/files.test.mjs`<br>`components/files.test.mjs` | a.md=A慢响应、b.txt=B快响应 | 先a后b再放行a | 活动文件b且只展示一次B就绪内容；C核showFile端口 | H1,C1,R1 |
| **WA-071**<br>`imageUsesRawUrlWithoutTextRead` | H+C<br>`modules/files.test.mjs`<br>`components/files.test.mjs` | a.png真实图片 | 点击图片 | 走raw URL带path/project，不发文本读取；C核kind=image且打开前零action请求 | H1,C1,R1 |

## contract-form-search-migration.mjs（12 条）

原文件：[contract-form-search-migration.mjs](../../../../scripts/tests/web-actions/contract-form-search-migration.mjs)，本轮版本 SHA-256 前缀 `ab69a6868e27`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-072**<br>`targetAndTitleRejectBeforeWrite` | P+C<br>`requirements/requirements-create.test.mjs`<br>`components/forms.test.mjs` | 项目未确认/标题空两组 | 尝试提交；组件给原资格输入 | 零请求、不进busy，按序提示目标未确认/标题不能为空 | C1 |
| **WA-073**<br>`newItemPayloadAndAcceptedMarker` | P+C<br>`requirements/requirements-create.test.mjs`<br>`components/forms.test.mjs` | Bug、标题/描述带空白、创建并接受、PNG/JPG两附件 | 填表上传两图后创建并接受 | 载荷type/title/description/accept/两份base64及project准确；busy序列true/false | C1 |
| **WA-074**<br>`discussionCreationUsesBackgroundAndRevealsPrompt` | H+C<br>`modules/discussion.test.mjs`<br>`components/forms.test.mjs` | ask标题“需求”、背景“说明”、附件输入 | 在讨论宿主新建，必要时公共表单组件选择ask | 请求只title/background，无附件；跳oncall并reveal真实新id | H1,C1 |
| **WA-075**<br>`attachmentProbeNetworkFailureDoesNotDiscardInput` | P+C<br>`requirements/requirements-create.test.mjs`<br>`components/forms.test.mjs` | 附件c.png；旧探测接口传输断开 | 填写附件提交 | 探测失败降级仍一次POST、附件base64不丢、成功才关表单；C保原回调合同 | C1 |
| **WA-076**<br>`newFormIsSingleFlightAndProjectBound` | P+C<br>`requirements/requirements-create.test.mjs`<br>`components/forms.test.mjs` | A创建响应gate、B新表单 | A重复提交后切B并放行A | 仅一次A请求、不关闭B表单，A操作busy完整释放 | C1 |
| **WA-077**<br>`creationFailureKeepsFormAndCanRetry` | P+C<br>`requirements/requirements-create.test.mjs`<br>`components/forms.test.mjs` | 创建POST首轮500写入失败 | 提交、改为正常后用原稿重试 | 首次不关闭且错误准确，第二次成功关闭，原稿/附件保留、总2请求 | C1 |
| **WA-078**<br>`searchLoadingErrorsAndRetryPreserveOldResults` | P+C<br>`requirements/requirements-resilience.test.mjs`<br>`components/search.test.mjs` | 旧结果“旧词”；新词请求gate后失败，再恢复 | 搜索“需求”、失败重试 | loading保旧结果，失败error/旧resQ准确，重试清错命中新词；C原res引用不变 | C1 |
| **WA-079**<br>`newerSearchWinsAgainstLateResponse` | P+C<br>`requirements/requirements-resilience.test.mjs`<br>`components/search.test.mjs` | 旧词与新词两真实命中，两响应闸门 | 先旧后新、先放新后旧 | 始终最新词与真实新结果；C resQ和返回数据对应且旧响应无回写 | C1 |
| **WA-080**<br>`clearSearchInvalidatesPendingResult` | P+C<br>`requirements/requirements-resilience.test.mjs`<br>`components/search.test.mjs` | 搜索读取挂起 | 清空输入后放行 | 查询/结果/结果词/错误清空，迟到不出现；C seq递增及res=null精确保留 | C1 |
| **WA-081**<br>`taskSearchDoesNotIssueSearchApi` | P+C<br>`tasks/tasks.test.mjs`<br>`components/search.test.mjs` | 任务视图已有批次，搜索非空 | 在任务页搜索；组件公开runSearch输入view=runs | 不发/api/search，记录过滤更新；C batchSig失效并render一次 | C1 |
| **WA-082**<br>`outdatedAttachmentRouteRejectsreq` | C<br>`components/forms.test.mjs` | req及旧base64附件字段，旧item attachment探测404未知接口 | 组件表单选择req、上传原格式附件并提交 | 仅1次GET/零POST、不关闭，错误含atb serve；完整保旧协议失败分支 | C1 |
| **WA-083**<br>`outdatedAttachmentRouteRejectsask` | C<br>`components/forms.test.mjs` | ask及旧base64附件字段，旧discussion attachment探测404 | 组件表单选择ask并提交 | 仅1次GET/零POST、不关闭，atb serve错误；不因ask隐藏跳过 | C1 |

## contract-git-workflow.mjs（2 条）

原文件：[contract-git-workflow.mjs](../../../../scripts/tests/web-actions/contract-git-workflow.mjs)，本轮版本 SHA-256 前缀 `ba72c3e5189d`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-084**<br>`initDevWorkflowLifecycle` | P+A<br>`setting/settings.test.mjs`<br>`protocols/git-workflow.test.mjs` | 未出生main/无dev仓库；初始无提交 | 设置初始化dev、页面创建一条、协议页再次init-dev、重读 | 首次建dev并切换；幂等不重复切，HEAD后补main，Git仍仅创建1提交 | G1,A1 |
| **WA-085**<br>`itemStatusFromGitLog` | P+A<br>`requirements/requirements-detail.test.mjs`<br>`protocols/git-workflow.test.mjs` | 空Git索引；页面新建带条目号的留痕 | 查空索引、创建后重读两次并打开详情 | 关联恰1hash/固定提交时间、无无关id；重复查询无新增commit | G1,A1,T1 |

## contract-holds-completion.mjs（3 条）

原文件：[contract-holds-completion.mjs](../../../../scripts/tests/web-actions/contract-holds-completion.mjs)，本轮版本 SHA-256 前缀 `11f160e9545f`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-086**<br>`answersSavedAsDraftWithoutResuming` | P+C<br>`requirements/requirements-holds.test.mjs`<br>`components/holds.test.mjs` | 两问题q1/q2，仅q1答“ 答复 ”/note“ 说明 ” | 保存草稿、重开查看 | 只发answer不resume，载荷去空白，提示尚缺q2，busy true/false、刷新1次 | C1 |
| **WA-087**<br>`emptyAnswersRejectAndFailurePreservesInput` | P+C<br>`requirements/requirements-holds.test.mjs`<br>`components/holds.test.mjs` | 空答案；另有效答案但保存500 | 先空保存，再有值保存失败 | 空零请求/至少填写提示；失败输入保留、按钮可重试；C busy释放 | C1 |
| **WA-088**<br>`lateSaveCannotReleaseNewPanelBusy` | P+C<br>`requirements/requirements-holds.test.mjs`<br>`components/holds.test.mjs` | 旧保存gate，新面板新保存gate | 保存、关闭重开再保存，放旧后放新 | 旧finally不释放新busy/不显示旧消息，必要全局刷新仍1次 | C1 |

## contract-holds-confirms.mjs（3 条）

原文件：[contract-holds-confirms.mjs](../../../../scripts/tests/web-actions/contract-holds-confirms.mjs)，本轮版本 SHA-256 前缀 `636c5709b9f9`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-089**<br>`holdAnswerResumeLifecycle` | P+A<br>`requirements/requirements-holds.test.mjs`<br>`protocols/holds.test.mjs` | in-progress条目、两待决问题、既有4条流转历史 | 答一题尝试复工、答齐复工；协议页补未知题/空答案 | 400准确，未答2→1→0，状态planned/owner空/历史+1；active清空/all含resumed、无Git提交 | A1 |
| **WA-090**<br>`holdCancelKeepsItemStatus` | P+A<br>`requirements/requirements-holds.test.mjs`<br>`protocols/holds.test.mjs` | 活动hold/in-progress条目 | 页面作废，再协议页重复作废并读all | 首次cancelled、条目仍in-progress、active空/all终态；重复400错误准确 | A1 |
| **WA-091**<br>`confirmsEmptyGuards` | P+A<br>`tasks/confirms.test.mjs`<br>`protocols/confirms.test.mjs` | 合法条目但无确认记录 | 页面查空清单；协议页查详情/diff/answer/keep/task | 清单空；前四接口400，task200回显itemId且task=null，零写入 | A1 |

## contract-holds-flow.mjs（4 条）

原文件：[contract-holds-flow.mjs](../../../../scripts/tests/web-actions/contract-holds-flow.mjs)，本轮版本 SHA-256 前缀 `9fa4b8684810`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-092**<br>`refreshHoldListConvergence` | P+C<br>`requirements/requirements-holds.test.mjs`<br>`components/holds.test.mjs` | A有一hold，A列表gate；B数据已就绪 | 首次读、跨项目放迟到、回A再读 | 首刷成功count1/无错，迟到不改数据不render，恢复后再render；C精确ok/stale计数 | C1 |
| **WA-093**<br>`timelineAndDetailLoad` | P+C<br>`requirements/requirements-holds.test.mjs`<br>`components/holds.test.mjs` | 声明人codex、原因依赖接口未定、q1/q2 | 展开时间线、打开详情 | 显示declared事件、两问题/未答2/声明人，展开集合与载荷精确，render1次 | C1 |
| **WA-094**<br>`saveAnswersAndResume` | P+A+C<br>`requirements/requirements-holds.test.mjs`<br>`protocols/holds.test.mjs`<br>`components/holds.test.mjs` | 两问题，初始1条历史 | 答q1、协议页提前复工、答q2后页面复工 | 提前拒绝/缺q2；最后planned/owner空/历史2条；C缓存结果ready及失效正确 | A1,C1 |
| **WA-095**<br>`holdUnansweredCount` | P+C<br>`requirements/requirements-holds.test.mjs`<br>`components/holds.test.mjs` | 一个未答2项hold及未知REQ | 查看徽标；组件分别查询两id | 已知2、未知0，不因未知id阻断确认；无副作用 | C1 |

## contract-init-project.mjs（2 条）

原文件：[contract-init-project.mjs](../../../../scripts/tests/web-actions/contract-init-project.mjs)，本轮版本 SHA-256 前缀 `0ac4bd57fc3c`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-096**<br>`initUninitializedProject` | P+A<br>`project/project.test.mjs`<br>`protocols/project.test.mjs` | 未初始化项目根/空计数器/未出生Git | 解析→确认初始化→新建需求；协议页重复init | 骨架/README/gitignore/注册表/dev/计数器准确，首id确定，重复400且无重复写 | A1,G1,T1 |
| **WA-097**<br>`initPathGuards` | P+A<br>`project/project.test.mjs`<br>`protocols/project.test.mjs` | 不存在目录与相对路径，初始无看板骨架 | 表单分别解析/提交；协议页直接非法init | 两类400和路径提示，磁盘不建data、Git0 | A1 |

## contract-input-rule-completion.mjs（6 条）

原文件：[contract-input-rule-completion.mjs](../../../../scripts/tests/web-actions/contract-input-rule-completion.mjs)，本轮版本 SHA-256 前缀 `fa5cdca1ca7d`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-098**<br>`analysisAnswerMergeAndEmptyFiltering` | P+C<br>`tasks/confirms.test.mjs`<br>`components/input-rules.test.mjs` | 五题：空/只选/选与文本同/选加补充/只文本 | 填写并保存；组件输入同五行 | 仅4答；trim、相同不重复、补充格式准确，原normalize完整数组输出一致 | C1 |
| **WA-099**<br>`holdAnswerTrimDoesNotSaveBlankRows` | P+C<br>`requirements/requirements-holds.test.mjs`<br>`components/input-rules.test.mjs` | A仅空答+note；B答/说明带空白 | 填表保存 | A不保存，B各自trim；C精确[{q:B,text:答复,note:说明}] | C1 |
| **WA-100**<br>`newItemInputNormalizationLivesInAction` | P+C<br>`requirements/requirements-create.test.mjs`<br>`components/forms.test.mjs` | 有效目标、标题“ 标题 ”、描述“ 描述\n ” | 新建需求 | 请求标题/描述trim且持久化一致；C保生产归一入口合同 | C1 |
| **WA-101**<br>`appCreationOwnsTargetEligibility` | P+C<br>`requirements/requirements-create.test.mjs`<br>`components/forms.test.mjs` | 注册表读取gate形成loading，再放行ok | 加载中提交/就绪后提交空白包围标题 | loading零请求，就绪绑定当前project且标题trim；C直接资格路径也验证 | C1 |
| **WA-102**<br>`searchQueryNormalizationIsShared` | P+C<br>`requirements/requirements-list.test.mjs`<br>`components/input-rules.test.mjs` | “ 关键字 ”、纯空白、undefined三组 | 页面搜索/清空；组件类型选择undefined | 归一关键字/空串/空串，空输入不发远程搜索 | C1 |
| **WA-103**<br>`refinementBadgeStatesAndLegacyFallback` | P+C<br>`requirements/requirements-list.test.mjs`<br>`components/input-rules.test.mjs` | accepted三种refineState及缺失/unknown；planned refining | 依次显示真实种子；组件相同矩阵 | 三态标签、缺失/未知未完善；planned无徽标且返回null | C1 |

## contract-items-business.mjs（5 条）

原文件：[contract-items-business.mjs](../../../../scripts/tests/web-actions/contract-items-business.mjs)，本轮版本 SHA-256 前缀 `fb6d0c6f33b7`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-104**<br>`submitNewItemFlows` | P+H+C<br>`requirements/requirements-create.test.mjs`<br>`modules/discussion.test.mjs`<br>`components/forms.test.mjs` | req普通、Bug并接受、PNG附件、ask四输入 | 各自从表单新建，重读文件/图片 | item/discussion种类、submitted/accepted、附件image/png、ASK号准确；C精确返回kind/accepted | H1,C1 |
| **WA-105**<br>`transitionAndUndoMap` | P+A+C<br>`requirements/requirements-list.test.mjs`<br>`protocols/items.test.mjs`<br>`components/items.test.mjs` | submitted条目及各撤销目标状态 | 页面接受→计划及撤销；协议页submitted直done；组件查询undo映射 | 流转生效、非法拒绝，done/in-progress/accepted/submitted/planned/ask映射完整含null | A1,C1 |
| **WA-106**<br>`batchTransitions` | P+C<br>`requirements/requirements-batch.test.mjs`<br>`components/items.test.mjs` | 3条需求、重复id输入；第二请求gate后项目/批量桶切换 | 批量接受/计划/移出/驳回，单项撤销；组件提交重复候选与竞态 | 去重请求/计数/撤销载荷正确、pending复位；中止不发第二请求、不报完成 | C1 |
| **WA-107**<br>`drawerLoadAndDelete` | P+A+C<br>`requirements/requirements-detail.test.mjs`<br>`protocols/items.test.mjs`<br>`components/items.test.mjs` | 待接受“详情样本”及创建留痕 | 打开详情删除、协议页重复删除 | 详情载荷/页面标题一致、同步删除commit有hash、列表和磁盘无条目、重复拒绝 | A1,C1,G1 |
| **WA-108**<br>`batchEdgePaths` | P+C<br>`requirements/requirements-batch.test.mjs`<br>`components/items.test.mjs` | 空候选；两单gate；一单已失资格 | 空提交、在途重复、提交过期单 | 空零请求/提示，重复不增请求但首轮完整，失败清单id/error/计数准确且保勾选；C返回undefined | C1 |

## contract-items-doc-link.mjs（2 条）

原文件：[contract-items-doc-link.mjs](../../../../scripts/tests/web-actions/contract-items-doc-link.mjs)，本轮版本 SHA-256 前缀 `e93bc4bbf700`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-109**<br>`demoLinkForms` | P+C<br>`requirements/requirements-docs.test.mjs`<br>`components/doc-links.test.mjs` | README含./、裸名、htm、外链/子目录/锚点等全部原链接 | 打开文档并点击每种链接 | 有效改写含project/_blank/noopener并预检；非接管原href/target不变且不预检 | C1 |
| **WA-110**<br>`docImageForms` | P+C<br>`requirements/requirements-docs.test.mjs`<br>`components/doc-links.test.mjs` | 附件含空格/./路径、子目录、http、data、根相对；坏图 | 打开文档、点有效图、使坏图加载失败 | URL编码/lazy/灯箱同图，非接管源不变，坏图替换中文占位；C精确边界输入 | C1 |

## contract-items-doc-rules.mjs（3 条）

原文件：[contract-items-doc-rules.mjs](../../../../scripts/tests/web-actions/contract-items-doc-rules.mjs)，本轮版本 SHA-256 前缀 `ebde7c5dae9a`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-111**<br>`parseAndMatch` | P+C<br>`requirements/requirements-docs.test.mjs`<br>`components/document-rules.test.mjs` | 原40行Markdown：标题/跨行段落/松散列表嵌围栏/表/分段引用/四反引号/异族列表/hr/懒续行 | 真实渲染并选中各块；组件解析原文本/匹配样本 | 每块kind/start/end/text全矩阵，12不独立、无关不匹配、hr空文本匹配 | C1,R1 |
| **WA-112**<br>`selectionLines` | P+C<br>`requirements/requirements-docs.test.mjs`<br>`components/document-rules.test.mjs` | 段落3..4、围栏24..26、列表6..10 | 用真实Selection选第二行/代码/列表；组件提交同选区 | 得到4..4、25..25、6..10准确范围 | C1,R1 |
| **WA-113**<br>`docRefBuilding` | P+C<br>`requirements/requirements-docs.test.mjs`<br>`components/document-rules.test.mjs` | 需求、独立Bug、存量归属Bug、无根路径；有/无选区 | 右键生成引用并复制；组件输入原路径矩阵 | 路径/单号/文档/行区间/原文/三条讨论要求准确，单行格式、末尾恰1换行；无根相对路径 | C1,R1,U1 |

## contract-items-read-completion.mjs（4 条）

原文件：[contract-items-read-completion.mjs](../../../../scripts/tests/web-actions/contract-items-read-completion.mjs)，本轮版本 SHA-256 前缀 `3efcb1c3afef`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-114**<br>`missingDescriptionCannotBecomeEditableEmptyDraft` | P+C<br>`requirements/requirements-edit.test.mjs`<br>`components/items.test.mjs` | README有标题/其他正文但无描述节 | 打开描述编辑 | 显示缺少描述节、不出现可编辑空描述；C fillEditForm不调用 | C1 |
| **WA-115**<br>`lateEditReadCannotFillReopenedPanel` | P+C<br>`requirements/requirements-edit.test.mjs`<br>`components/items.test.mjs` | 旧README读取gate；重开后新描述 | 开编辑、关闭重开写新稿、放旧响应 | 不回填旧表单，新稿不变、请求project仍原项目；C外部origDesc及fill端口核验 | C1 |
| **WA-116**<br>`staleDrawerCannotReplaceAnotherItem` | P+C<br>`requirements/requirements-resilience.test.mjs`<br>`components/items.test.mjs` | A详情慢、B详情快 | 点A再点B后放A | 抽屉仍B，C旧refresh不得替换当前item | C1 |
| **WA-117**<br>`deletedActiveDocumentFallsBackToInfo` | P+C<br>`requirements/requirements-docs.test.mjs`<br>`components/items.test.mjs` | README活动页，外部事件删除该文件 | 打开文档后触发生产刷新 | 回info且当前doc清空，不留旧文档；C activateDrawerTab(info)准确 | F1,C1 |

## contract-marketing-profile-migration.mjs（13 条）

原文件：[contract-marketing-profile-migration.mjs](../../../../scripts/tests/web-actions/contract-marketing-profile-migration.mjs)，本轮版本 SHA-256 前缀 `c52dac1f205c`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-118**<br>`initializeOnlyAfterExplicitIntent` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | 无profile，README简介“README草稿简介” | 先只读，再点建立档案 | 读取不init；点击恰1init，ready/简介草稿/来源README/revision1准确 | H1,C1,T1 |
| **WA-119**<br>`savePositioningClearsDirtyAndRecordsTime` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | revision2定位档案，固定时刻 | 修改简介保存 | 请求intro/基线2、dirty清除、hasUnsaved=false、保存时间精确 | H1,C1,T1 |
| **WA-120**<br>`conflictAndReloadKeepLocalDraft` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | 本地revision2编辑，外部真实更新到7 | 保存冲突、重新载入基线、重试保存 | 409保本地稿及引用/dirty；基线7、冲突清除，第二请求revision7 | H1,C1,F1 |
| **WA-121**<br>`negativeBudgetPreservesDraftWithoutRequest` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | 可编辑定位档案 | 预算填-1后保存 | 预算字段错误、原稿/身份/dirty保留，零保存请求 | H1,C1 |
| **WA-122**<br>`serverFieldErrorIsPreserved` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | 预算abc，服务端字段错误400 | 提交定位 | 显示“预算必须≥0”，abc和dirty/稿引用保留，非成功提示 | H1,C1 |
| **WA-123**<br>`savingIsSingleFlightAndReleasesBusy` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | 定位保存响应gate | 连续两次保存再放行 | 在途saving=true、只有1保存、第二返回false；完成恢复可编辑 | H1,C1 |
| **WA-124**<br>`versionSelectionDoesNotSetCurrentImplicitly` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | v1当前、v2候选 | 只选择v2，再点设为当前 | 选择零写入/current仍v1；显式POST version=v2后current=v2 | H1,C1 |
| **WA-125**<br>`savePricingCreatesCandidateWithoutChangingCurrent` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | current=v1与新定价草稿 | 保存定价候选 | POST不传version由服务端分配；当前仍v1，priceDirty清、保存时间存在 | H1,C1 |
| **WA-126**<br>`switchCancelKeepsDraft` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | 已改简介，待切/next | 切项目后选取消 | pending目标准确、取消回调1/应用0、稿/dirty保留、零请求 | H1,C1 |
| **WA-127**<br>`saveAndSwitchWaitsForAllSaves` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | 定位与定价均有未保存，保存响应gate | 选保存并切换、依次放行所有保存 | 完成前不切换、revision正确，全部成功才切/pending清/dirty清 | H1,C1 |
| **WA-128**<br>`failedSaveDoesNotSwitchOrDiscard` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | 未保存简介，保存500 | 选择保存并切换 | 不切、不丢稿/dirty/pending，显示保存失败并可再试 | H1,C1 |
| **WA-129**<br>`discardAndSwitchDoesNotSave` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | 定位原简介“一句话介绍”已修改 | 切项目选择放弃 | 切换一次/零保存，稿恢复基线，hasUnsaved=false | H1,C1 |
| **WA-130**<br>`snapshotContainsBrowsingOnlyAndRestoresVersion` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | v1/v2，未保存草稿及浏览快照 | 保存浏览态/恢复v2，再输入invalid/missing快照 | 快照仅tab/view无draft；恢复v2，非法输入保有效选择；C精确schema | H1,C1,S1 |

## contract-marketing-rules.mjs（3 条）

原文件：[contract-marketing-rules.mjs](../../../../scripts/tests/web-actions/contract-marketing-rules.mjs)，本轮版本 SHA-256 前缀 `8adc31a0f3fc`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-131**<br>`validationRules` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing-rules.test.mjs` | 负预算/工时；订阅缺币种/周期/负价；四种推进缺字段与各合法输入 | 逐表单提交；组件补原校验输入 | 字段错误键/文案全部一致，合法为空错误；每次非法零写入 | H1,C1 |
| **WA-132**<br>`payloadAndUtils` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing-rules.test.mjs` | 全量正文草稿、发布/复盘/停止字段；空套餐、1234567/null、2026-02-30、CSV列0/2/5 | 推进/建套餐/导入映射；组件逐项提交 | 载荷只带登记字段不带正文；空工厂形态、千分位/空值/日期/反转映射全部准确 | H1,C1 |
| **WA-133**<br>`dataQueries` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing-rules.test.mjs` | v2当前/v3末候选、ready/empty、effect/board/growth初始化与空值、损坏活动/逾期日期 | 切版、渠道/实验筛选、查看卡片；组件补原状态矩阵 | 版本优先/dirty资格/查询实体/未知键兜底/坏行剔除/保序/逾期全部对应原断言 | H1,C1,T1 |

## contract-marketing-workflows-migration.mjs（5 条）

原文件：[contract-marketing-workflows-migration.mjs](../../../../scripts/tests/web-actions/contract-marketing-workflows-migration.mjs)，本轮版本 SHA-256 前缀 `42060d376fc8`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-134**<br>`activityTransitionValidatesAndDoesNotSendContent` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | 草稿活动无内容，后补正文/发布时间/链接 | 依次推进pending/published | 缺字段零请求、逐项提示；成功载荷含登记字段且不含contentDraft | H1,C1 |
| **WA-135**<br>`activityConflictReloadsBaselineWithoutOverwritingDraft` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | 本地活动revision1、真实存储revision7、改标题 | 保存→冲突→重载 | 真实409，忙态释放，基线7但原稿/引用/dirty保留，冲突提示清除 | H1,C1 |
| **WA-136**<br>`observationValidationAndRevisionRetryKeepInputs` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | 已有subsNew观察2，同日期09-01..07 | 录入-1/非法09-32/3无理由，再5+“重新统计” | 前两零请求；数字3载荷准确、缺理由保表单；修订5后revision2并关闭 | H1,C1 |
| **WA-137**<br>`effectQueryPreservesEveryFilterAndProject` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | 日期09-01..07、渠道c1、实验e1 | 选完过滤点击刷新效果 | GET from/to/channel/experiment/project全部准确，真实结果ready | H1,C1 |
| **WA-138**<br>`aiRegistrationCopiesPromptAndNeverExecutesIt` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | 定位AI资料真实存在 | 打开positioning面板、复制、再复制 | 读取query正确，登记一次waiting、复制2次含project-growth/growth receipt，零CLI执行 | H1,C1,U1 |

## contract-md-rich-rules.mjs（8 条）

原文件：[contract-md-rich-rules.mjs](../../../../scripts/tests/web-actions/contract-md-rich-rules.mjs)，本轮版本 SHA-256 前缀 `d7485439c401`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-139**<br>`L2-1 relFrom：空基归一 / 基目录拼接 / ../ 轻归一且越层原样交端点拒绝` | P+H+C<br>`requirements/requirements-docs.test.mjs`<br>`modules/files.test.mjs`<br>`components/markdown.test.mjs` | 空根/docs/docs/sub/尾斜杠基路径与./、../、越根图片 | 显示Markdown图片；组件选择基路径解析 | 原七种路径准确，越根保留../交端点拒绝并占位；不在宿主重写归一算法 | H1,C1 |
| **WA-140**<br>`L3-1 图片改写：相对 src 经 imgBase 改写（./ 归一 + lazy + 标记）；协议 / 根相对 / 锚点不动；无 imgBase 不改写` | P+C<br>`requirements/requirements-docs.test.mjs`<br>`components/markdown.test.mjs` | 相对/协议/根相对/锚点图片、无imgBase宿主 | 打开文档、组件切换imgBase模式 | 相对URL归一改写/lazy/幂等标记；其余不改写但有失败处理；无base保原src | C1 |
| **WA-141**<br>`L3-2 图片失败占位：error 后原地替换为可见占位（含原路径 / URL），文案经 i18n 现算（中英往返）` | P+C<br>`requirements/requirements-docs.test.mjs`<br>`components/markdown.test.mjs` | 本地缺图/越根/超8MB、外链故障；中英文 | 打开、切语言、触发真实加载失败 | 原地占位、完整路径/URL及各类文案准确，英文failed to load | C1,F1 |
| **WA-142**<br>`L3-3 mermaid 渲染：围栏（含大写）替换为 .md-mermaid 待渲染容器 → 桩渲染成功注入 SVG；strict + startOnLoad:false` | P+C<br>`requirements/requirements-docs.test.mjs`<br>`components/markdown.test.mjs` | 小写/大写mermaid围栏，库加载gate | 打开等待占位再放行真实库；组件依赖端口记录配置 | pending/data-src/i18n豁免，最终SVG且清pending；每图1渲染，strict/startOnLoad=false及主题准确 | C1,L1 |
| **WA-143**<br>`L3-4 mermaid 失败回退：异步拒绝 / 同步抛错 / 库加载失败 → 源码块 + 可见提示，不向调用方抛错` | P+C<br>`requirements/requirements-docs.test.mjs`<br>`components/markdown.test.mjs` | mermaid语法错、同步throw、异步reject、库404四组 | 渲染并切换故障资源 | 错误含原因，完整源码+keep标记，无pageerror/白屏；懒加载URL准确 | C1,L1 |
| **WA-144**<br>`L3-5 plantuml 降级：提示条 + 源码（非裸源码），不注入 mermaid 库` | P+C<br>`requirements/requirements-docs.test.mjs`<br>`components/markdown.test.mjs` | 完整plantuml源码 | 打开文档并再次增强 | 提示暂不支持本地渲染+源码/keep，零mermaid加载，不在线发送 | C1 |
| **WA-145**<br>`L3-6 幂等与缓存回填：已渲染不重跑；data-pending 重跑；data-md-keep 源码块不二次包裹` | P+C<br>`requirements/requirements-docs.test.mjs`<br>`components/markdown.test.mjs` | 已SVG、data-pending缓存、keep失败源码三组 | 重复增强、重新挂载缓存 | 已渲染不重跑、pending重跑一次后清、fallback不重复包裹；计数由依赖边界记录 | C1,L1 |
| **WA-146**<br>`L3-7 健壮性：容器缺失 / 无 querySelectorAll / 普通代码块均不影响、不抛错` | C<br>`components/markdown.test.mjs` | null、无querySelectorAll公开输入对象、真实普通pre/code | 组件选输入类型点增强 | 前两不抛错，普通代码块节点身份/形态不变 | C1 |

## contract-plan-failure.mjs（3 条）

原文件：[contract-plan-failure.mjs](../../../../scripts/tests/web-actions/contract-plan-failure.mjs)，本轮版本 SHA-256 前缀 `2098109e54f7`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-147**<br>`writeFailureKeepsSubmitted` | P<br>`requirements/requirements-batch.test.mjs` | 页面创建1条仅1commit；status写入故障 | 点击接受后重读两次 | 错误含写入失败、仍submitted/历史1、需求仍1、无新增commit | F1 |
| **WA-148**<br>`retryAfterFaultCleared` | P+A<br>`requirements/requirements-batch.test.mjs`<br>`protocols/items.test.mjs` | 同条目写故障，固定时间 | 接受失败、撤销故障重试、协议读取 | accepted、更新时间准确、历史仅创建+成功两条；失败未留痕 | F1,T1,A1 |
| **WA-149**<br>`partialFailureMixedResults` | P<br>`requirements/requirements-batch.test.mjs` | 两accepted条目，仅第二计划写失败 | 批量计划、解除故障只重试失败项 | 第一planned/第二accepted，重试后均planned，第一updatedAt不变、两项请求2/3符合原准备流程 | F1,T1 |

## contract-plan-requirement.mjs（2 条）

原文件：[contract-plan-requirement.mjs](../../../../scripts/tests/web-actions/contract-plan-requirement.mjs)，本轮版本 SHA-256 前缀 `0556be372a24`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-150**<br>`planAcceptedRequirement` | P+A<br>`requirements/requirements-list.test.mjs`<br>`protocols/items.test.mjs` | 页面新建需求、固定时刻、1条创建commit | 页面接受→计划，重复读状态与看板 | owner空/updatedAt固定、三段history含by=board、列表一致，Git不新增提交 | T1,A1 |
| **WA-151**<br>`planGuardRejectsUnacceptedItem` | P+A<br>`requirements/requirements-list.test.mjs`<br>`protocols/items.test.mjs` | submitted需求与初始历史/commit | 页面检查计划入口缺位；协议页直接planned | 真实拒绝网页端不允许，状态/历史/commit不变；查询仍原单且只读 | A1 |

## contract-prel-release.mjs（2 条）

原文件：[contract-prel-release.mjs](../../../../scripts/tests/web-actions/contract-prel-release.mjs)，本轮版本 SHA-256 前缀 `5a5e5642219d`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-152**<br>`prelFromBuildFreezeChain` | H+A<br>`modules/release.test.mjs`<br>`protocols/product-release.test.mjs` | origin、main/dev、真实及格式合法但非祖先的hash两版本 | 产品发布宿主选择冻结，协议页补未知BLD与draft | 未知400、假祖先点名条目、真祖先过校验但draft被merged门槛拒绝；条目不改写 | H1,A1,G1 |
| **WA-153**<br>`prelRunGuards` | A<br>`protocols/product-release.test.mjs` | 空PREL账本与未知BLD | 协议宿主查未知PREL详情/计划、冻结未知版本 | 404/404/400错误准确、零Git提交 | A1 |

## contract-project-global.mjs（3 条）

原文件：[contract-project-global.mjs](../../../../scripts/tests/web-actions/contract-project-global.mjs)，本轮版本 SHA-256 前缀 `2182eddbd6c2`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-154**<br>`healthAndScanBaseline` | P+A<br>`project/project.test.mjs`<br>`protocols/project.test.mjs` | 单注册项目、固定进程pid/startedAt，卷无宿主app | 加载页面扫描；协议页读health/apps/scan | 项目/默认值/exists汇总准确，无宿主false；port取实际注入值、pid取受控值，无Git提交 | A1,Q1,T1 |
| **WA-155**<br>`fsEndpointsReadSeededFiles` | H+A<br>`modules/files.test.mjs`<br>`protocols/files.test.mjs` | 根含板目录/notes/隐藏文件；notes含txt和PNG | 浏览根/子目录/图片；协议页目录当文件/缺path/穿越/非图raw | 列表过滤/parent/文本元数据/MIME字节准确，各非法400原错误；Git0 | H1,A1 |
| **WA-156**<br>`projectRegistryRoundtrip` | P+A<br>`project/project.test.mjs`<br>`protocols/project.test.mjs` | 当前已初始化，第二目录已/未初始化两组 | 导入/预览/移出/重复移出；协议页空数组/相对/未注册批移出/迁移探测 | 注册表去重/路径准确、错误400；未注册跳过原因；现代迁移changed=false/Git0 | A1 |

## contract-project-manage.mjs（8 条）

原文件：[contract-project-manage.mjs](../../../../scripts/tests/web-actions/contract-project-manage.mjs)，本轮版本 SHA-256 前缀 `020bdc252ab9`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-157**<br>`switchProjectIsolationAndCallbacks` | P+C<br>`project/project.test.mjs`<br>`components/project.test.mjs` | A有抽屉/任务/搜索/缓存/快照；B已注册 | 切B、再同B、再组件空目标 | 全部旧域清理/新基线/URL/记忆/高亮/快照正确，首次poll1，同B/空skipped不追加；C核精确回调次数 | C1,S1 |
| **WA-158**<br>`previewAndInitProjectFlow` | P+A+C<br>`project/project.test.mjs`<br>`protocols/project.test.mjs`<br>`components/project.test.mjs` | 未初始化根与不存在路径 | 预览两组、确认初始化、复检、协议重复init | 预览零落盘；骨架/计数/gitignore/注册表准确且init1次，knownIds重置、poll1；重复拒绝 | A1,C1,G1 |
| **WA-159**<br>`importProjectFlow` | P+A+C<br>`project/project.test.mjs`<br>`protocols/project.test.mjs`<br>`components/project.test.mjs` | 未初始化目录与已初始化B | 导入无板失败、首次导入B、重复导入 | 首次existed=false/切B，重复true/注册仅1，两个成功各刷新；C精确poll次数 | A1,C1 |
| **WA-160**<br>`removeProjectFlow` | P+A+C<br>`project/project.test.mjs`<br>`protocols/project.test.mjs`<br>`components/project.test.mjs` | A/B注册、当前A及不同当前/最后项场景 | 移非当前、移当前、移最后、协议移未注册 | 分别不切/切首项/无项目空态/失败不改表；记忆/抽屉/poll与返回cleared/switchedTo精确 | A1,C1 |
| **WA-161**<br>`scanAndRemoveMissingFlow` | P+A+C<br>`project/project.test.mjs`<br>`protocols/project.test.mjs`<br>`components/project.test.mjs` | 存在A/缺失B，另全失效两项目 | 扫描、批移失效；协议页传相对候选 | exists/missing汇总准确，只移失效且保当前；全失效清空；相对拒绝；C scan回调/rows精确 | A1,C1 |
| **WA-162**<br>`refreshProjectRegistryStateTransitions` | P+A+C<br>`project/project.test.mjs`<br>`protocols/project.test.mjs`<br>`components/project.test.mjs` | 非空→仅1→空注册表，另health传输故障且保旧列表 | 刷新与移出，故障再刷新 | ok/empty/error互不混淆；loading/终态选择器与目标条更新；失败保原表，health默认项准确 | A1,C1 |
| **WA-163**<br>`applyProjectListConvergence` | C<br>`components/project.test.mjs` | 公开项目列表输入[/w/x]、null、[] | 逐项点应用列表 | 分别ok/empty/empty，列表正确，每次目标条端口1次共3次 | C1 |
| **WA-164**<br>`scanSilentPropagation` | P+C<br>`project/project.test.mjs`<br>`components/project.test.mjs` | 已注册存在项目，扫描结果可读 | 常规扫描后触发生产静默复扫入口 | 首次silent=false/显示检测中，复扫true且保结果，最终done；C端口参数精确 | C1 |

## contract-release-boundary-completion.mjs（2 条）

原文件：[contract-release-boundary-completion.mjs](../../../../scripts/tests/web-actions/contract-release-boundary-completion.mjs)，本轮版本 SHA-256 前缀 `524c4fe185af`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-165**<br>`releaseReadinessPreservesTargetStages` | H+C<br>`modules/release.test.mjs`<br>`components/release.test.mjs` | git所需stage done；apple空/locate失败；electron local-precheck done | 打开各目标计划；组件提交原stages | startReady/空appleReady真、locate失败假、electronReady真，按钮对应 | H1,C1 |
| **WA-166**<br>`releaseDraftNormalizationAndCancellation` | H+C<br>`modules/release.test.mjs`<br>`components/release.test.mjs` | version/outDir/appName带空白，macArch“ arm64 ”，产品/普通双overlay，busy新建 | 提交草稿，连续Esc/关闭；组件输入原下拉非标准值 | 文本trim而macArch原样；先关产品再普通，busy新建不关且返回false | H1,C1 |

## contract-release-completion.mjs（3 条）

原文件：[contract-release-completion.mjs](../../../../scripts/tests/web-actions/contract-release-completion.mjs)，本轮版本 SHA-256 前缀 `d2eff8b1b514`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-167**<br>`cancelAndRefreshConvergeThroughOwnedFlows` | H+A+C<br>`modules/release.test.mjs`<br>`protocols/release.test.mjs`<br>`components/release.test.mjs` | 真实REL运行账本 | 点取消，再点刷新 | cancel→state→detail；refresh→detail→state，全部真实200，界面收敛；C调用先后完整 | H1,A1,C1,Q1 |
| **WA-168**<br>`planConfirmationBindsSelectedPlanAndDoesNotDoubleStart` | H+C<br>`modules/release.test.mjs`<br>`components/release.test.mjs` | REL真实预检计划，start响应gate | 计划弹层连续确认再放行 | 仅1 start且body绑定当前id，成功清modal，不重复开任务 | H1,C1,Q1 |
| **WA-169**<br>`invalidRestoredRunFallsBackWithoutRequest` | H+C<br>`modules/release.test.mjs`<br>`components/release.test.mjs` | 快照runId不存在、tab=logs/filter=git | 载入宿主恢复快照；组件调用公开恢复 | runId清空但logs/git保留，零详情请求 | H1,C1,S1 |

## contract-release-plan.mjs（3 条）

原文件：[contract-release-plan.mjs](../../../../scripts/tests/web-actions/contract-release-plan.mjs)，本轮版本 SHA-256 前缀 `c8f5ad4ac664`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-170**<br>`releaseEnvSummary` | H+A<br>`modules/release.test.mjs`<br>`protocols/release.test.mjs` | 空发布账本、main未出生、origin，node/npm可用，ASC缺位，无Xcode | 进入模块、协议读state/targets | initialized/空runs、Git分支与远端、工具就绪、ASC false、平台mac/win，Git0 | H1,A1,Q1,G1 |
| **WA-171**<br>`releaseRunLedger` | H+A<br>`modules/release.test.mjs`<br>`protocols/release.test.mjs` | 空账本、有效git配置；缺字段/非法target/未知REL | 新建并修改草稿，协议补所有非法载荷/未知查存/SKU | 字段级400/未知404，201确定编号/draft/stages/config准确，改remote/tag持久化，Git0 | H1,A1,Q1,T1 |
| **WA-172**<br>`productReleaseStateAndConfig` | H+A<br>`modules/release.test.mjs`<br>`protocols/product-release.test.mjs` | 官网仓库无HEAD，后页面创建产生HEAD | 读产品状态、尝试配置、产生HEAD后配置重读 | 初始空配置/false，缺main拒绝，后配置持久化/main分支准确；仅创建commit1 | H1,A1,G1 |

## contract-release-workflows-migration.mjs（8 条）

原文件：[contract-release-workflows-migration.mjs](../../../../scripts/tests/web-actions/contract-release-workflows-migration.mjs)，本轮版本 SHA-256 前缀 `0cb0f44d2454`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-173**<br>`saveDraftPreservesExactConfiguration` | H+C<br>`modules/release.test.mjs`<br>`components/release.test.mjs` | 完整git草稿config | 只点保存草稿 | target/config原样、busy释放，无precheck/start；C返回与输入一致 | H1,C1 |
| **WA-174**<br>`precheckWaitsForPlanAndNeverStartsAutomatically` | H+C<br>`modules/release.test.mjs`<br>`components/release.test.mjs` | 真实可通过预检的git配置/运行 | 点预检、等计划弹层、确认前观察、再确认 | draft/detail ready、busy释放、计划id一致；确认前无start，确认后1次 | H1,C1,Q1,G1 |
| **WA-175**<br>`precheckFailureKeepsDraftAndAllowsRetry` | H+C<br>`modules/release.test.mjs`<br>`components/release.test.mjs` | 草稿config不变、远端命令失败 | 预检失败后修复边界并重试 | 错误含阶段/无远端、busy释放、values保留，无start；重试清错 | H1,C1,Q1,G1 |
| **WA-176**<br>`createSingleFlightReleasesBusyAfterCompletion` | H+C<br>`modules/release.test.mjs`<br>`components/release.test.mjs` | create响应gate | 重复点创建后放行 | /api/release/run仅1次，busy最终释放；C防重复返回也保留 | H1,C1 |
| **WA-177**<br>`productConfigTrimsInputAndPreservesDraftOnFailure` | H+C<br>`modules/release.test.mjs`<br>`components/release.test.mjs` | 官网路径“ /tmp/homepage ”；已有newPanel草稿；首次400 | 保存配置、失败后重试 | 载荷trim，失败配置面板保留/可重试，成功关配置且清错；原newPanel引用不变 | H1,C1 |
| **WA-178**<br>`productPlanIsReadOnlyUntilExplicitConfirmation` | H+C<br>`modules/release.test.mjs`<br>`components/release.test.mjs` | 真实PREL运行及计划 | 打开产品计划、取消，再开明确确认 | 读取只GET、无自动POST；取消清modal，确认才一次start | H1,C1,Q1 |
| **WA-179**<br>`refreshFailureRetainsLastReadableList` | H+C<br>`modules/release.test.mjs`<br>`components/release.test.mjs` | 已成功加载列表，state读取503 | 刷新失败再恢复重试 | 旧列表与原data引用保留、phase仍ready，错误可见再清除 | H1,C1 |
| **WA-180**<br>`projectResetCancelsOwnedPollAndDrafts` | H+C<br>`modules/release.test.mjs`<br>`components/release.test.mjs` | 运行轮询+新建稿+详情+产品面板，受控时钟 | 从A切B并继续推进 | A轮询全部取消，timer基线恢复，project=B，三个面板清空，无A后续读取 | H1,C1,T1,R1 |

## contract-req-discussion-migration.mjs（6 条）

原文件：[contract-req-discussion-migration.mjs](../../../../scripts/tests/web-actions/contract-req-discussion-migration.mjs)，本轮版本 SHA-256 前缀 `f2971fbed9ed`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-181**<br>`unchangedDraftPreservesUncheckedItemsAndNewDraftResetsSelection` | H+C<br>`modules/req-discussion.test.mjs`<br>`components/req-discussion.test.mjs` | c1/c2建议，用户取消c2；后端新草稿换c3 | 刷新同一草稿，再读取新草稿 | 同草稿保checked引用和未选项，新稿重置为c3，req/project query准确 | H1,C1,F1 |
| **WA-182**<br>`readerParsesRealSourceLinesAndRetainsBlocksOnFailure` | H+C<br>`modules/req-discussion.test.mjs`<br>`components/req-discussion.test.mjs` | 真实README三行，reader已成功，后读取断网 | 打开阅读器、刷新失败 | 初次blocks来自真实文本，后保原blocks引用、loading释放/error网络断开 | H1,C1 |
| **WA-183**<br>`quoteSnapshotPrecedesClipboardAndFallbackContainsExactSource` | H+C<br>`modules/req-discussion.test.mjs`<br>`components/req-discussion.test.mjs` | 第2轮/v2，选README3..5行原文两行，剪贴板拒绝 | 点击引用并观察快照完成后复制/回退 | POST doc/行/version/text准确；复制含REQ/DISC/轮次/源行/版本，结尾我的问题；prompt回退同文本 | H1,C1,U1 |
| **WA-184**<br>`failedQuoteSnapshotDoesNotBlockCopyFallback` | H+C<br>`modules/req-discussion.test.mjs`<br>`components/req-discussion.test.mjs` | 引用快照写入500，剪贴板可控 | 选原文引用 | 仍复制1次并开prompt，toast说明快照写失败；不伪造快照成功 | H1,C1,U1 |
| **WA-185**<br>`archiveNeverAppliesREADMEChangesAndApplyIsExplicitAndIdempotent` | H+C<br>`modules/req-discussion.test.mjs`<br>`components/req-discussion.test.mjs` | 真实讨论含待应用c1、README v2，固定时刻 | 先归档，再显式选c1应用，再重复应用 | 归档不调用apply；显式后v2→v3、转minutes、重复不写；busy释放/归档时间准确 | H1,C1,T1 |
| **WA-186**<br>`refreshFailureKeepsResultsAndOnlyRendersChangedError` | H+C<br>`modules/req-discussion.test.mjs`<br>`components/req-discussion.test.mjs` | 已加载讨论；相同读取错误连续出现再恢复 | 连续刷新 | 保data引用；相同error只render1次、恢复清错；页面内容不闪丢 | H1,C1 |

## contract-restore-completion.mjs（4 条）

原文件：[contract-restore-completion.mjs](../../../../scripts/tests/web-actions/contract-restore-completion.mjs)，本轮版本 SHA-256 前缀 `50893863ed6f`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-187**<br>`bootProjectPreferenceAndDeepLinkPrecedence` | P+C<br>`site/site-layout.test.mjs`<br>`components/restore.test.mjs` | URL项目/记忆项目/default项目分别组合；合法build及bogus view | 新上下文加载各优先级；组件传完整URLSearchParams | URL优先→记忆→默认；合法view优先、bogus回runs；C保resolver精确返回 | S1,C1 |
| **WA-188**<br>`snapshotRejectsDeletedDrawerAndInvalidModes` | P+C<br>`site/site-layout.test.mjs`<br>`components/restore.test.mjs` | 快照已删drawer、非法view/mode、搜索“恢复词” | 加载恢复；组件只执行恢复不启动poll | 回status/develop，搜索词恢复、search=true，删除抽屉不读；C零请求 | S1,C1 |
| **WA-189**<br>`discussionRestoreLoadsAndCloseClearsOnlyDetail` | H+C<br>`modules/discussion.test.mjs`<br>`components/restore.test.mjs` | ASK归档、minutes页签与未保存D1标题 | 恢复讨论快照再关闭详情 | 读取正确讨论/filter/tab；只清selectedId，保minutes和draftEdits | H1,C1,S1 |
| **WA-190**<br>`reqMountPreservesSameRequirementAndResetsChangedOne` | H+C<br>`modules/req-discussion.test.mjs`<br>`components/restore.test.mjs` | 需求A现有D1/checked；需求B有效 | 重复mount A后mount B | 同A保data/checked身份，换B清数据/勾选、tab=doc；C精确零请求的mount阶段 | H1,C1 |

## contract-settings-api.mjs（4 条）

原文件：[contract-settings-api.mjs](../../../../scripts/tests/web-actions/contract-settings-api.mjs)，本轮版本 SHA-256 前缀 `e871ac4627a3`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-191**<br>`taskSettingsRoundtrip` | P+A<br>`setting/settings.test.mjs`<br>`protocols/settings.test.mjs` | 空任务配置 | 页面保存autoPlan，协议提交含agents干扰字段并重读两次 | 默认version/agents/models完整；autoPlan持久化、干扰字段忽略、配置文件存在，Git0 | A1 |
| **WA-192**<br>`dispatchSettingsRoundtrip` | P+A<br>`tasks/dispatch.test.mjs`<br>`protocols/settings.test.mjs` | 无codex命令、默认派发配置 | 保存enabled/30分钟；协议补敏感字段及越界timeout | 默认false/60/2/cliPath null与atbCli准确；counter补齐；非法400不写secret/不改30 | A1,Q1 |
| **WA-193**<br>`cliCommandsStatic` | P+A<br>`commands/commands.test.mjs`<br>`protocols/settings.test.mjs` | 真实CLI命令目录 | 遍历分组；协议读取完整commands响应 | 组id/label及命令name/desc非空，excluded涵盖全部agentOnly前缀，Git0 | A1 |
| **WA-194**<br>`layoutStateProbe` | P+A<br>`setting/settings.test.mjs`<br>`protocols/settings.test.mjs` | modern布局、相对/不存在/空path | 打开布局区，协议页逐项探测 | modern true/legacy false/根/hint准确，三类400各自说明；Git0 | A1 |

## contract-settings-completion.mjs（4 条）

原文件：[contract-settings-completion.mjs](../../../../scripts/tests/web-actions/contract-settings-completion.mjs)，本轮版本 SHA-256 前缀 `2fe95c4f1035`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-195**<br>`saveAfterProjectSwitchReleasesItsBusyWithoutReplacingNewDraft` | P+C<br>`setting/settings.test.mjs`<br>`components/settings.test.mjs` | A保存gate，B官网/site加载并再保存 | A开始保存切B，放行A后B保存 | B值不被覆盖且可继续保存；旧busy释放，B请求project正确，总请求按原组件基线2 | C1 |
| **WA-196**<br>`homepageSaveFailureKeepsInputAndRetryConverges` | P+C<br>`setting/settings.test.mjs`<br>`components/settings.test.mjs` | 官网“ /site ”/product，首次400目录不可用 | 保存失败后重试 | 失败保原输入/忙态释放/错误准确；成功归一/site清错；C原载荷含空白及productId | C1 |
| **WA-197**<br>`staleHomepageReadCannotOverwriteNewProject` | P+C<br>`setting/settings.test.mjs`<br>`components/settings.test.mjs` | A官网GET gate，B已加载/other-site | 设置页切B后放A | B值仍/other-site，A请求project=/p；C外部模型不被旧读回写 | C1 |
| **WA-198**<br>`targetSaveSingleFlightAndReleaseContextPreserved` | P+C<br>`setting/settings.test.mjs`<br>`components/settings.test.mjs` | 目标app-store、来源BLD-1，保存gate | 重复保存/放行、检查返回发布 | 仅1保存，目标与来源versionId保留、busy释放；返回正确版本 | C1 |

## contract-settings-factory-completion.mjs（6 条）

原文件：[contract-settings-factory-completion.mjs](../../../../scripts/tests/web-actions/contract-settings-factory-completion.mjs)，本轮版本 SHA-256 前缀 `e988ccf8bd29`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-199**<br>`seqAndOwnershipBranches` | P+H+C<br>`setting/settings.test.mjs`<br>`modules/quality-settings.test.mjs`<br>`components/settings.test.mjs` | 官网/目标/覆盖率/开发规范四类读取或保存/校验错误gate；A/B两项目 | 逐子场景切项目或发新读，先后放成功/失败；组件补seq直接变化和无参保存 | 迟到不写错误/消息/validation，不释放新busy；无参按草稿，忙态零追加；全部原mine/非mine分支 | H1,H2,C1 |
| **WA-200**<br>`homepageAndReleaseLoadBranches` | P+C<br>`setting/settings.test.mjs`<br>`components/settings.test.mjs` | 官网/目标未加载→成功、ASC凭据有/无、响应迟到及500/503 | gate期间观察、放行、切项目并重复读取 | 加载禁用→可用、none/空product回退、凭据缺位、无来源不可返回、迟到丢弃/本次报错 | C1,Q1 |
| **WA-201**<br>`homepageAndReleaseSaveBranches` | P+C<br>`setting/settings.test.mjs`<br>`components/settings.test.mjs` | 官网表单输入、electron/none目标、busy/迟到成功/迟到错误/本次错误 | 保存中尝试重复/改目标，A/B切换，恢复后保存 | 资源不提前改写；busy守卫、成功收敛、非本次不提示、本次失败保electron及错误 | C1 |
| **WA-202**<br>`returnToReleaseAndDispatchSettings` | P+C<br>`setting/settings.test.mjs`<br>`components/settings.test.mjs` | 无来源/同项目BLD/跨项目BLD三组；派发读取成功缓存/失败 | 点返回发布，进入派发设置两次，再触发失败 | 无来源零动作，同项不切，跨项先切后开；缓存不重读，失败错误准确 | C1 |
| **WA-203**<br>`renderSettingsViewFlowAndPresentationBranches` | H+C<br>`modules/quality-settings.test.mjs`<br>`components/settings.test.mjs` | 覆盖率/开发规范默认关闭；两开关开、busy、validation失败/成功、null草稿 | 点加载、组合选择、保存中修改、空输入提交 | loaded/disabled/recommendedCombo/不可用原因完整矩阵；busy/null守卫不改稿 | H1,H2,C1 |
| **WA-204**<br>`newToggleLateAndPolicyDocStatusBranches` | H+C<br>`modules/quality-settings.test.mjs`<br>`components/settings.test.mjs` | 旧项目读取/校验gate与500；人工testing-policy文档/被文件占用docs两组 | 切项后放行；校验；保存覆盖率 | 迟到不写结果、失败返回null并提示；配置保存成功而规范同步冲突/失败如实显示 | H1,H2,C1,F1 |

## contract-settings-flow.mjs（3 条）

原文件：[contract-settings-flow.mjs](../../../../scripts/tests/web-actions/contract-settings-flow.mjs)，本轮版本 SHA-256 前缀 `3f0f8c18c9eb`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-205**<br>`taskSettingsRoundtrip` | P+A+C<br>`setting/settings.test.mjs`<br>`protocols/settings.test.mjs`<br>`components/settings.test.mjs` | 任务设置默认值，后设true；非法字符串bogus | 加载保存重读，协议非法保存 | loading/error复位、true持久化；非法整体拒绝且本地设置不改，C原返回值保持 | A1,C1 |
| **WA-206**<br>`gitBranchFlow` | P+C<br>`setting/settings.test.mjs`<br>`components/settings.test.mjs` | main仓库与dev分支 | 读分支、点切dev再读 | 前后状态可读、loading复位/error空，真实命令/状态一致 | C1,G1 |
| **WA-207**<br>`layoutDetect` | P+A+C<br>`setting/settings.test.mjs`<br>`protocols/settings.test.mjs`<br>`components/settings.test.mjs` | 现代布局及未注册路径 | 页面检测；协议/组件分别读取未注册路径 | 成功legacy=false/模型收敛同一payload，失败抛错并记error、loading释放 | A1,C1 |

## contract-settings-quality-devtesting.mjs（7 条）

原文件：[contract-settings-quality-devtesting.mjs](../../../../scripts/tests/web-actions/contract-settings-quality-devtesting.mjs)，本轮版本 SHA-256 前缀 `1829c4dfdce0`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-208**<br>`factoryToleratesMissingModels` | C<br>`components/settings.test.mjs` | 四个公开模型/paint回调缺省undefined | 最小装配后请求两presentation | 不抛错，覆盖率/开发测试均loading=true；完整公开缺参合同 | C1 |
| **WA-209**<br>`branchCoverageRoundtrip` | H+C<br>`modules/quality-settings.test.mjs`<br>`components/settings.test.mjs` | 默认覆盖率关闭、正常规范文档路径 | 读取→开启保存→重读→关闭保存 | 开关/loaded/busy准确、policyDoc=synced、重读持久化、可关闭 | H1,H2,C1 |
| **WA-210**<br>`branchCoverageFailureKeepsInputAndSingleFlight` | H+C<br>`modules/quality-settings.test.mjs`<br>`components/settings.test.mjs` | 覆盖率保存gate，另500磁盘失败 | 重复保存后放行；故障下选开并保存 | 单飞1请求、忙态复位，失败保enabled=true并就近显示磁盘错误 | H1,H2,C1 |
| **WA-211**<br>`developmentTestingDraftSaveAndClose` | H+C<br>`modules/quality-settings.test.mjs`<br>`components/settings.test.mjs` | Node标记及卷内litenvi-node1.4.2完整必要文件；无效路径 | 编辑TDD/MEIT草稿、校验坏路径→真库、保存开启→关闭 | 默认/禁用/草稿提示准确，版本来自真实包，开启同步成功，关闭保library.location | H1,H2,C1 |
| **WA-212**<br>`meitInvalidSelectionRejectedKeepsDraft` | H+C<br>`modules/quality-settings.test.mjs`<br>`components/settings.test.mjs` | MEIT勾选，库路径不存在/revision v9 | 点击保存 | 真实拒绝MEIT校验，草稿仍开/路径保留，显示原因且无已保存 | H1,H2,C1 |
| **WA-213**<br>`lateResponseCannotOverwriteSwitchedProject` | H+C<br>`modules/quality-settings.test.mjs`<br>`components/settings.test.mjs` | A规范保存gate、B新草稿false | A提交后切B，再放A | B草稿false不改，请求绑定A，旧busy释放；C精确模型字段 | H1,H2,C1 |
| **WA-214**<br>`loadFailureAndGithubConfirmation` | H+C<br>`modules/quality-settings.test.mjs`<br>`components/settings.test.mjs` | GET settings503；另GitHub库地址/tag且未确认 | 先读取故障；正常环境校验远端，勾明确认再校验 | 错误非加载且保存禁用；未确认requiresConfirmation，确认后ok但capabilitiesVerified=false，无下载 | H1,H2,C1 |

## contract-settings-residual-completion.mjs（2 条）

原文件：[contract-settings-residual-completion.mjs](../../../../scripts/tests/web-actions/contract-settings-residual-completion.mjs)，本轮版本 SHA-256 前缀 `5b0c9328ceba`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-215**<br>`settingsDefaultsAndAvailability` | P+C<br>`setting/settings.test.mjs`<br>`components/settings.test.mjs` | 空官网/目标容器，未加载→loaded→busy，ASC未配置 | 观察表单三态；组件最小装配 | seq0/none缺省，禁用真→假→真，credentialsMissing准确 | C1 |
| **WA-216**<br>`publishContextIsStoredBeforeNavigation` | P+C<br>`setting/settings.test.mjs`<br>`components/settings.test.mjs` | 来自build的真实project/versionId source | 从发布进入设置；组件端口记录setView | 先保存source再导航，returnAvailable=true；setView观察到完整source | C1 |

## contract-splitter-rules.mjs（4 条）

原文件：[contract-splitter-rules.mjs](../../../../scripts/tests/web-actions/contract-splitter-rules.mjs)，本轮版本 SHA-256 前缀 `295c65d3551d`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-217**<br>`S1 范围夹取：下限 180，超 50% 上限封顶，极窄窗口保 180` | C<br>`components/splitter.test.mjs` | 真实splitter组件，1400/400视口；宽100/179.4/300/620/900/500 | 组件数值控件逐项输入，拖至相同宽度 | TREE_MIN180及各clamp输出180/180/300/620/700/180，不接回产品页面 | C1 |
| **WA-218**<br>`S2 双约束上限：正常宽度取 min(视口50%, 视口-保底预算)` | C<br>`components/splitter.test.mjs` | 视口1400/2000/1024/300，真实双栏宿主 | 调整视口并尝试最大宽 | 上限700/1000/视口-各保底预算/180，VIEWER_MIN≥240 | C1 |
| **WA-219**<br>`S3 记忆恢复：parseStoredWidth 合法值夹取，非法/缺失返回 null` | C<br>`components/splitter.test.mjs` | storage键atb.fileTreeWidth；300/440/5000/abc/-5/0/null | 播种后加载；组件对原值解析 | 合法恢复且夹上限，非法/缺失返回null保持默认；键名准确 | C1,S1 |
| **WA-220**<br>`S4 拖拽交互：down 记起点，move 实时夹取，up 提交恰一次；未按下不触发；cancel 同 up；dblclick 重置` | C<br>`components/splitter.test.mjs` | 真实DOM分隔条与外部change/commit/reset端口 | 未按移动、down500→640→300→up；再拖cancel；dblclick | 无按下零变、440→180、capture/release、up与cancel各commit1、reset1且清dragging | C1 |

## contract-task-entry-completion.mjs（2 条）

原文件：[contract-task-entry-completion.mjs](../../../../scripts/tests/web-actions/contract-task-entry-completion.mjs)，本轮版本 SHA-256 前缀 `65fc1f929fef`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-221**<br>`copyPrecedesSessionOpenAndFetchFailureStillOpens` | P+C<br>`tasks/tasks.test.mjs`<br>`components/tasks.test.mjs` | 开发提示词真实存在；剪贴板gate；第二读取503 | 点Codex入口、放复制，再点失败入口 | 先复制原文后请求打开；失败仍请求打开并提示原因/重复制，精确copy/open事件序列 | U1,C1 |
| **WA-222**<br>`laneQuickEntryDispatchesByLaneAndReleasesBusy` | P+C<br>`requirements/requirements-tasks.test.mjs`<br>`components/tasks.test.mjs` | 已接受需求，clipboard拒绝 | 点击快捷完善入口 | POST refine/create真实成功且仅1，busy释放，提示已创建但复制失败 | U1,C1 |

## contract-tasks-completion.mjs（5 条）

原文件：[contract-tasks-completion.mjs](../../../../scripts/tests/web-actions/contract-tasks-completion.mjs)，本轮版本 SHA-256 前缀 `b766df42aba4`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-223**<br>`terminalBlockedUsesContinuationAndDoesNotRecreate` | P+C<br>`tasks/tasks.test.mjs`<br>`components/tasks.test.mjs` | 真实终态blocked运行含原owner；组件另保原R1输入合同 | 点继续原运行 | 仅continue携runId，无重建；提示词含原认领身份、复制一次/刷新一次；C返回prompt精确 | C1 |
| **WA-224**<br>`blockedFallbackNoneDoesNotWriteOrCopyAgain` | P+C<br>`tasks/tasks.test.mjs`<br>`components/tasks.test.mjs` | 终态条目已有可用active运行形成fallback none；组件补原组合 | 点击续跑 | 只1请求，不重复创建/复制，toast为真实返回message；C合成组合保零复制 | C1 |
| **WA-225**<br>`activeRetryAndTerminalRefineHaveDifferentPayloads` | P+C<br>`tasks/tasks.test.mjs`<br>`components/tasks.test.mjs` | 开发active可重试R1、完善终态R2和合法条目 | 分别点击重试与重建完善 | 开发payload runId，完善payload ids；仅完善复制真实prompt，不能混用两个路径 | C1 |
| **WA-226**<br>`abortRequiresExplicitConfirmation` | P+C<br>`tasks/tasks.test.mjs`<br>`components/tasks.test.mjs` | 运行批次，原batchSig非空 | 点终止先取消，再点终止确认 | 取消零请求/签名保留；确认1请求/签名清/刷新1次 | C1 |
| **WA-227**<br>`globalFailureKeepsPreviousDataAndRetryClearsError` | P+C<br>`tasks/tasks.test.mjs`<br>`components/tasks.test.mjs` | 全局任务旧数据，GET503后恢复 | 刷新失败再重试 | 旧数据及引用保留、错误离线可见；成功清错/loading=false | C1 |

## contract-testing-domain.mjs（5 条）

原文件：[contract-testing-domain.mjs](../../../../scripts/tests/web-actions/contract-testing-domain.mjs)，本轮版本 SHA-256 前缀 `f67e36d9a5e4`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-228**<br>`evidenceLoadAndPresentation` | H+C<br>`modules/testing-evidence.test.mjs`<br>`components/testing.test.mjs` | manifest两case但总数9，分析red/开发pass与fail；覆盖changed10/all16，HTML存在，gate关 | 点击读取证据并切cases/coverage | 行methods/两阶段结果/总数9/非verified，gate off、10/16独立、HTML可用，loading/error正确 | H1,H2,C1 |
| **WA-229**<br>`emptyAndStaleEvidence` | H+C<br>`modules/testing-evidence.test.mjs`<br>`components/testing.test.mjs` | 空证据；当前/旧runId覆盖摘要两组 | 读取空态，再切当前运行与旧运行 | empty、gate off不冒称未测；当前ok/旧stale且保旧summary.runId | H1,H2,C1 |
| **WA-230**<br>`failureKeepsOldDataAndLateDrop` | H+C<br>`modules/testing-evidence.test.mjs`<br>`components/testing.test.mjs` | 已读证据，失败响应；旧项目gate与新项目成功 | 故障刷新，再A→B双闸门 | 失败保旧presentation引用/显示错误；迟到返回null不写新错误/loading/cases | H1,H2,C1 |
| **WA-231**<br>`refreshEntryPoints` | H+C<br>`modules/testing-evidence.test.mjs`<br>`components/testing.test.mjs` | 抽屉有条目证据，后清空选择 | 点击当前项刷新，再关闭/取消选择刷新 | 真实evidence ok；无项返回null并清cases/coverageView，不能显示旧证据 | H1,H2,C1 |
| **WA-232**<br>`drawerTabRules` | P+H+C<br>`requirements/requirements-detail.test.mjs`<br>`modules/testing-evidence.test.mjs`<br>`components/testing.test.mjs` | 含report/licenses/无附加文档三组；旧test-cases.md、unknown、disc可见/隐藏 | 打开页签/深链；组件输入原tab矩阵 | 固定顺序/中文标签/别名归一，cases恒有效，unknown无效，info有效，disc随可见性；不以空态替代证据 | H1,H2,C1,S1 |

## contract-time-local-fmt.mjs（1 条）

原文件：[contract-time-local-fmt.mjs](../../../../scripts/tests/web-actions/contract-time-local-fmt.mjs)，本轮版本 SHA-256 前缀 `8d277c94eb3e`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-233**<br>`六模块 fmtTime：Asia/Shanghai / America/Los_Angeles / UTC 三时区本地化、跨年、显式偏移与空值` | P+H+C<br>`site/timezones.test.mjs`<br>`components/time-format.test.mjs` | 三时区，原3个UTC时间/显式+08、build/release空null/undefined/invalid；六完整View | 独立上下文装配六模块时间字段；组件补不可达空值 | 逐模块精度/跨日跨年/夏令时/偏移与固定原预期一致；空值—；无源码提取 | H1,C1,R1,Z1 |

## contract-view-boundary-migration.mjs（7 条）

原文件：[contract-view-boundary-migration.mjs](../../../../scripts/tests/web-actions/contract-view-boundary-migration.mjs)，本轮版本 SHA-256 前缀 `77134284279c`。

| 编号 / 原用例 | 入口与目标 | 数据准备 | 操作序列 | 验收点 | 前置改造 |
| --- | --- | --- | --- | --- | --- |
| **WA-234**<br>`buildCheck` | P+C<br>`build/build-publish.test.mjs`<br>`components/build.test.mjs` | done/submitted候选、真实可检查版本，固定project | 选候选、点检查停在二次确认 | 仅done入选；创建/预检/计划各1，无自动start；fingerprint绑定真实plan，全部请求带project | C1,G1,Q1 |
| **WA-235**<br>`marketingConflict` | H+C<br>`modules/marketing.test.mjs`<br>`components/marketing.test.mjs` | 本地revision7、服务端已真实更新12，本地未保存简介 | 保存冲突、显式重载 | false/409、dirty及稿身份保留；基线12且不覆盖本地，conflict清 | H1,C1,F1 |
| **WA-236**<br>`releasePrecheck` | H+C<br>`modules/release.test.mjs`<br>`components/release.test.mjs` | 真实git发布草稿及可通过预检边界 | 创建并预检 | 忙态释放、detail为真实新REL/draft、无start；不使用旧全局fetch假成功 | H1,C1,G1,Q1 |
| **WA-237**<br>`commandExecution` | P+C<br>`commands/commands.test.mjs`<br>`components/commands.test.mjs` | list参数类型req、extra=--json，命令成功输出ok | 运行并等终态 | args准确、result.ok、history1/recent list、running=false；成功由真实服务+命令边界 | C1,Q1 |
| **WA-238**<br>`reqApplyConflict` | H+C<br>`modules/req-discussion.test.mjs`<br>`components/req-discussion.test.mjs` | 勾c1，本地README基线落后于真实文件 | 点击应用 | 真实409说明已变化，checked身份/选择保留，busy释放，不写README | H1,C1,F1 |
| **WA-239**<br>`newFormProjectIsolation` | P+C<br>`requirements/requirements-create.test.mjs`<br>`components/forms.test.mjs` | A创建gate，B新表单 | A双击后切B，放A | 仅1创建，绑定A；不关闭B，原操作busy true/false；消除全局fetch替换 | C1 |
| **WA-240**<br>`boardPolling` | P+C<br>`site/site-layout.test.mjs`<br>`components/polling.test.mjs` | 空轮询组件/真实board接口，受控timer端口 | 开始两次、推进2秒、停止两次再推进 | 只1个2000ms interval、只取消该句柄一次，停止后无读；不改写全局计时器 | C1,T1,R1 |

## 清单核对结果

- 台账中contract的240条全部有方案，另补源码仍注册的两条：共242条，无重复、无缺失。
- 对58个源码文件解析 runCases / migratedCase / add / t 注册入口核对，循环注册的req/ask两条分别计入。
- 每条均填写入口、目标、数据、操作、验收、前置改造；共58个原文件。
- 本轮未把任何条目改成已迁移，未运行新增测试；上表是实施方案，不是通过报告。
