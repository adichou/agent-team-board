# REQ-20261007-001 View–Action 薄 UI 分层重构与控件入口 Mock TDD

- 状态：submitted（待人工接受；本次文档汇总不改变状态）
- 创建：2026-10-07T09:58:43.680Z
- 最新汇总：2026-10-13
- 当前测试入口：完整生产 View–Action 的公开方法

## 2026-10-13 准备阶段实施边界

本轮尚未新增或调整 Action 方法；先实现覆盖率与冻结的共享 Core/工具入口。AM-01～11 及对应设置、页签、分析/报告流程仍待受保护开发，不能据准备阶段用例通过将其标记完成。

| 方法编号 | 实际文件与公开入口 | 输入 / 输出 / 副作用 | 用例关联 |
| --- | --- | --- | --- |
| PREP-COV-01 | scripts/lib/testing-coverage.mjs / analyzeChangedCoverage | 源码内容基线和官方映射 → changed/all 计数、完整函数、未覆盖位置；纯计算 | COV-01～09、COV-09C |
| PREP-COV-02 | scripts/lib/testing-coverage.mjs / mergeInstrumentedCoverage | VM/子进程探针及源码 → 合并映射；拒绝未知范围/错绑映射，未加载文件保留分母 | COV-08、COV-08P |
| PREP-LOCK-01 | scripts/lib/testing-freeze.mjs / createFrozenBaseline | 项目、条目、测试/配置清单 → 内容哈希与项目绑定；只读源码 | LOCK-01～04 |
| PREP-LOCK-02 | scripts/lib/testing-freeze.mjs / assertFrozenBaseline | 项目和冻结记录 → 核验或抛错；只读冻结文件 | LOCK-09 |
| PREP-LOCK-03 | scripts/lib/testing-freeze.mjs / frozenWriteReason | 冻结记录及归一写目标 → 拒绝原因或 null；含 symlink/父目录、账本与证据保护 | LOCK-01～04、LOCK-SCOPE |
| PREP-HOOK-01 | scripts/lib/testing-hook.mjs / hookTestingWriteReason | 宿主载荷和模式 → 共享冻结判断；不把直接脚本测试冒充宿主生效 | LOCK-01～03、07～09 |

旧安装缓存与新仓库守卫的可复现比较见本 run 的 installed-freeze-probe.json；旧守卫没有冻结能力，新守卫已具备准备阶段的写目标判断。下一阶段需实际安装/信任与宿主自检，之后再登记分析基线并开发产品流程。原人工复工答复已遵循，未降低冻结或覆盖率要求。

## 描述

统一整理 2026-10-07 至 2026-10-13 已确定的 View–Action 架构、Action tests、TDD、零真实请求、测试冻结和覆盖率要求。前端 View 负责 HTML、DOM、事件与输入/展示适配；Action 负责前端业务规则、业务状态、校验、资格、默认值和异步编排，通过 API 通道调用 Server/Core。Server/Core 保留权威校验、持久化、状态机与锁。

测试使用完整生产 View–Action 方法：业务用例直接调用 Action 公开方法，展示与接线用例调用 View 方法并使用 Mock 组件。保留生产业务实现，不截取业务函数、不替换业务方法、不手改结果让测试通过。HTTP 成功、错误、断连、延迟、超时和重试均通过 mock 控制，不产生真实网络请求。

在已完成的架构与测试迁移基础上，新增项目级皮下测试驱动开发、模拟环境测试和覆盖率三个独立开关、独立测试用例/覆盖率页签，以及“AI 分析产出可执行测试和方法计划 → 系统核验红灯并冻结 → AI 开发实现与补充用例 → 全量测试和覆盖率核验 → 报告归档与系统提交”的产品流程。新增能力仍待实现，不能用历史全量通过记录证明已经完成。

## 项目架构与测试环境开关（待实现）

在设置模块的当前项目“开发与测试规范”分区增加以下两个开关，均默认关闭。它们与“项目分支覆盖率 100%”独立保存，不互相自动开启或关闭。界面建议联合使用，但允许用户选择任何组合。

| 配置项 | 开启后的要求 | 默认值 |
| --- | --- | --- |
| Subcutaneous Test Driven Development 架构（皮下测试驱动开发） | 项目新编写代码采用 View–Action 分层；业务测试从生产 Action 公开方法进入，采用先红、后绿、重构的 TDD 流程 | 关闭 |
| Mock Environment In Test（模拟环境，MEIT） | 项目新编写的所有测试用例在所选库提供的模拟环境中运行；环境副作用与故障均受控，不能调用真实环境来制造成功或失败 | 关闭 |

这里的 Subcutaneous Test Driven Development 是本产品对“皮下测试入口 + View–Action 分层 + TDD 流程”的组合名称。开关按被管理项目生效，不是看板全局开关。

### 皮下测试驱动开发规范

- View 只负责界面组装、HTML/DOM、事件、原始输入与显示/平台适配；业务规则、业务状态、校验、默认值、业务资格与请求编排收归 Action。服务端权威规则继续由 Server/Core 承担。
- 新增功能和在本次变更中新写入的业务逻辑遵守分层；修改存量 View 时，新加入的业务逻辑放入 Action。启用不自动重构全部历史文件，也不要求拆分 View 文件。
- 业务用例直接调用生产 Action 方法；View 的展示与接线可通过其方法和组件替身验证，无需只能通过 UI 控件进入。纯服务端/CLI 测试保留其职责，不冒充 Action 链路测试。
- AI 分析在需求/Bug README 中列出 Action 方法新增/调整、输入输出、副作用和用例关联，并生成可执行测试；未实现行为先取得有效红灯，已有行为回归与纯重构不强造红。AI 开发遵守测试冻结和全量通过门禁。
- 项目没有界面时，分析明确入口层与 Action 应用服务层的映射及原因，不虚构 DOM/View；已有项目更严格的规范继续有效。

### MEIT 的技术栈与 Mock 库

- 首期只支持 Node.js 应用。保存启用配置前核验实际应用技术栈；不支持或无法确认时展示原因并拒绝启用，不能静默退化为真实环境。混合技术栈明确选择 Node.js 应用范围，其他技术栈显示暂不支持。
- 用户须确认所使用的 Mock 库。默认推荐 litenvi-node，可选择本地项目路径或 GitHub 仓库地址；本地可用时可预填探测到的路径，GitHub 地址须确认实际仓库，不能编造地址或假定最新版可用。
- 配置包含技术栈、库名、来源类型、本地路径或仓库地址，以及可复现版本信息。不存在的路径、非库项目、无效仓库、缺少必要能力或无法解析版本时，保留草稿并显示错误，不能显示为启用成功。
- 通过依赖方式引入并记录许可；不得复制库源码到业务仓库。保存设置不自动下载安装或执行所选库；安装/解析在明确的准备步骤完成，测试执行不临时拉取远端代码。按项目规范维护许可证记录。
- 模拟覆盖应用实际涉及的文件系统、网络、进程、时间、存储等边界；正常业务由生产代码计算，不替换被测业务方法或用固定成功结果冒充执行。通过库注入延迟、断连、错误、取消、超时及竞态等适用场景。
- 所有新增测试用例（包括纯函数、Action、服务端、CLI 和 View 接线用例）在模拟环境中运行，成功与失败均不得逃逸到真实网络或其他被声明隔离的环境。环境未知调用、能力缺失和违规尝试必须可审计且判失败，捕获错误不能使违规变成通过。
- 使用 litenvi-node 时沿用服务器模式：应用服务入口建立内存服务、listen 不绑定实际端口，不引入无服务器替代模式；纯函数用例无需为了测试人为增加应用服务入口。
- 每例环境独立，结束释放服务、任务、计时器和监听器。Mock 库自身的环境契约测试与应用业务测试分开，不能在业务测试内为校验库而发出真实请求。
- 历史测试不自动批量迁移；启用后所有新增用例纳入模拟运行，存量用例分组保留并明确展示未迁移范围。开发阶段仍不能改冻结用例，迁移既有用例须走单独授权的分析与基线版本流程。后续技术栈通过适配器扩展。

### 独立组合与既有规则

| 皮下 TDD | MEIT | 后续代码与测试行为 |
| --- | --- | --- |
| 关闭 | 关闭 | 沿用项目原有架构与测试规范，不由这两个开关新增约束 |
| 开启 | 关闭 | 新代码按 View–Action 与皮下 TDD；测试环境沿用项目既有规则 |
| 关闭 | 开启 | 架构沿用项目原有规则；新增测试全部使用所选模拟环境 |
| 开启 | 开启 | 新代码按 View–Action 与皮下 TDD，新增测试在模拟环境中执行；推荐组合 |

这两个开关不解除原有测试冻结、全量通过和项目已有的更严格约束，也不自动开启覆盖率 100%。本需求中此前明确的 ATB Action 测试零真实网络要求保持；向其他项目生成通用规范时，“必须使用 MEIT”由该项目开关决定，不能在 MEIT 关闭时强行写入。下文已有分层与 litenvi-node 迁移记录描述本仓库实践，不能据此认定所有被管理项目已经开启这两个选项。

### 写入项目文档并供 AI 执行

- 规范必须落到被管理项目的版本管理文档，而非仅保存在设置或提示词中。拟生成 `docs/testing-policy.md`，并在项目 `AGENTS.md` 的受管理区块写入当前选项、生效范围、规范路径和分析/开发读取要求；没有 AGENTS.md 时创建入口，已有人工内容不覆盖。
- 文档包含 View–Action 职责、方法计划模板、TDD/测试冻结规则、环境边界、所选库与接入方式、单例/全量命令、清理和故障注入约定、技术栈限制、存量迁移边界及独立覆盖率策略。关闭的选项明确为关闭，不残留之前的强制规则。
- 库接入命令与能力以实际项目和所选库核验结果生成；不输出未经验证的通用 API 或虚构测试通过记录。共享配置写可迁移的依赖标识，本机绝对路径只作为本地解析信息，不把其他机器不可用的路径写成唯一执行入口。
- 设置保存要反馈配置及文档同步结果；文档无权写入、人工编辑冲突或同步失败时不得提示全部成功。保留原文与草稿，重试前显示受影响文件；AI 任务启动前检查规范版本一致，否则拒绝以过期规范启动。
- AI 分析、AI 开发、单项与批量入口均读取项目规范并记录策略版本、库版本/内容指纹与命令。开发沿用已分析冻结的策略；中途切换开关或 Mock 库只影响后续新分析，现有任务若需切换必须重新分析并形成新基线，不静默降低门槛。

## View–Action 架构要求

| 层 | 职责 | 禁止事项 |
| --- | --- | --- |
| View | HTML、DOM、控件事件、原始输入采集、焦点、滚动、显示缓存、浏览器能力适配 | 业务资格、默认业务值、状态规则、筛选排序规则、API 编排、业务重试/轮询 |
| Action | 输入归一与校验、业务状态与展示模型、资格筛选、请求编排、确认/取消、防重入、重试与异步生命周期 | 具体 DOM 操作、HTML 组装、使用真实环境绕开 Mock |
| Application Action | 统一连接各业务域与 View 适配；维护需要稳定闭包的实例 | 把业务编排留在 app.js 的转发函数中 |
| Server/Core | 权威状态与权限校验、数据持久化、执行账本、锁及 API | 依据前端资格判断跳过服务端守卫 |

不要求拆分 View 文件。app.js 的规模可以来自 HTML 和 DOM 代码，职责检查与行为测试共同决定是否分层合规。业务逻辑迁移不能改变原请求、状态、错误、反馈和中英文行为。

## Action tests 与 Mock 要求

- 普通模块工厂加载完整生产代码；测试业务行为通过公开 Action 方法进入，测试显示/接线通过 View 方法进入。
- 每例独立环境，时间可推进，存储隔离，异步响应可控制；测试结束释放任务、计时器、监听器和服务。
- litenvi-node 统一提供 VM、内存文件系统、进程、Git、时钟、存储、HTTP 和网络封锁；项目夹具只负责项目数据、模块与组件装配。
- 使用服务器模式：主入口必须建立内存服务，listen 不绑定实际端口；不提供无服务器模式。
- 正常回包由生产 server/core 在 mock 世界执行生成；不以固定成功 DTO 替换业务结果。故障通过 HTTP mock、时钟或文件写入注入控制。
- 聚合和单独运行均封锁原生 fetch、HTTP/HTTPS、TCP 连接与监听；违规即使被捕获仍判测试失败。
- 用例保持中文“场景 / 输入 / 预期 / 单号”说明，并提供稳定用例 ID、方法关联及可执行结果。
- 迁移保留原断言语义、UI/CLI/服务端/守卫覆盖及用例数量；合法编号、生成提示词和指纹与实际 mock 服务结果核对。

## AI 分析必须列出 Action 方法计划

需求和 Bug 的 AI 分析均须在各自 README.md 中列出本次涉及的 Action 方法新增或调整，不能只放在 design.md、提示词或聊天记录里。

| 必需字段 | 要求 |
| --- | --- |
| 方法编号 | 稳定编号，供测试、开发结果和覆盖率关联 |
| 文件、模块、工厂与方法 | 写明现有方法的位置，或新增方法的拟定位置；公开入口、业务辅助方法和编排入口均纳入 |
| 变更类型 | 新增 / 调整 / 不变复用；存在删除或迁移时明确说明 |
| 当前与目标行为 | 说明为何调整、业务规则和边界发生什么变化 |
| 输入、输出与副作用 | 明确参数、返回模型/状态变化、API、确认及错误约定 |
| 对应用例 | 关联场景、输入、预期与稳定用例 ID |

无 Action 方法变更时，必须明确写“无 Action 方法新增或调整”，说明仅涉及 View/其他层变化及复用哪些已有方法。不能遗漏或用空表代替说明。最终实际方法变更需与分析计划核对；漏项仍纳入实际覆盖范围，不能靠缩小计划取得 100%。

### 本单已验证的迁移范围

| 领域 | 已确认的 Action 归属与代表入口 |
| --- | --- |
| 应用装配与业务编排 | application.createApplicationActions；app.createAppActions、submitNew |
| 看板与搜索 | board.createBoardInteractionActions、runSearch |
| 条目与新建 | items.createNewFormActions、createItemInteractionActions、loadEditContent、refreshDrawer |
| 任务与确认 | tasks.retryRunFromRecord；holds.saveHoldAnswers；confirms.confirmContinueAction |
| 设置、文件与恢复 | settings.createSettingsInteractionActions；files 与 project/board 的读取、缓存、切换及恢复方法 |
| 构建与发布 | build.createBuildActions、submitPlanEdit；release.createReleaseActions、submitNew |
| 命令、营销与讨论 | commands.onRun；marketing.saveNow；discussion 业务工厂；reqDiscussion.onArchive/onApply |

上表是历史迁移归属概览，详细原入口、行为及断言见 action-completion.md、action-test-migration.md。

### 本单新增产品能力的 Action 方法计划（拟定，待实现）

下表是需求阶段的拟定合同，不表示接口已存在；进入 AI 分析时补齐参数、返回值、副作用和实际可执行用例 ID，再与分析测试一并版本化。

| 方法编号 | 代码路径 | 模块/方法 | 类型 | 行为与合同 | 验收规格关联 |
| --- | --- | --- | --- | --- | --- |
| AM-01 | scripts/web/actions/settings.mjs | settings.fetchTaskSettings(components) / saveTaskSettings(components, payload) | 调整 | 项目设置新增覆盖率策略；旧数据字段缺失回落 false | SET-01～04 |
| AM-02 | scripts/web/actions/settings.mjs | settings.createSettingsInteractionActions 内的 loadBranchCoveragePolicy() / saveBranchCoveragePolicy(enabled)（拟定） | 新增 | 读取、归一与保存当前项目开关；校验错误保稿、单飞、跨项目隔离 | SET-02～05 |
| AM-03 | scripts/web/actions/settings.mjs | settings.branchCoveragePolicyPresentation（拟定） | 新增 | 提供启用、忙态、自检状态和说明模型，由 View 展示 | SET-02、SET-05 |
| AM-04 | scripts/web/actions/items.mjs | items.drawerDocTabs 与详情恢复方法 | 调整 | 独立测试用例/覆盖率页签，保留测试报告；旧页签与深链映射 | TAB-01～03 |
| AM-05 | scripts/web/actions/testing.mjs（拟新增） | testing.createTestingActions(components) / loadItemTestEvidence(itemId)（拟定新域） | 新增 | 读取指定项目、条目的方法计划、用例清单及分析/开发结果 | CASE-01～05 |
| AM-06 | scripts/web/actions/testing.mjs（拟新增） | testing.testCasesPresentation（拟定） | 新增 | 按用例 ID 组合场景/输入/预期、红绿结果和全量统计 | CASE-01～05 |
| AM-07 | scripts/web/actions/testing.mjs（拟新增） | testing.loadItemCoverageEvidence(itemId, runId?) / coveragePresentation()（拟定） | 新增 | 读取变更与全量分支统计、未覆盖位置、有效性及报告 URL | COV-01～09、ART-01～04 |
| AM-08 | scripts/web/actions/application.mjs / app.mjs | application.createApplicationActions、app 的详情加载/恢复 | 调整 | 装配 testing 域并连接详情；迟到结果不能覆盖新项目/条目 | TAB-03、CASE-05 |
| AM-09 | scripts/web/actions/settings.mjs | settings.createSettingsInteractionActions 内 loadDevelopmentTestingPolicy() / updateDevelopmentTestingDraft(input) / saveDevelopmentTestingPolicy()（拟定） | 新增 | 输入为当前项目与两个开关/库草稿；输出保存结果与规范同步状态，错误保稿、单飞、迟到隔离；经服务端保存和同步文档 | OPT-01～08、DOC-01～04 |
| AM-10 | scripts/web/actions/settings.mjs | developmentTestingPresentation()（拟定） | 新增 | 输入策略与能力状态，输出独立开关、技术栈/来源输入资格、推荐组合、忙态与错误；不触碰 DOM | OPT-03～08、MEIT-01～04 |
| AM-11 | scripts/web/actions/settings.mjs | validateMockEnvironmentSelection(input)（拟定） | 新增 | 输入库选择与应用范围；调用服务端能力核验，输出技术栈、解析版本、能力及不可用原因，不在 View 执行 Git/安装/文件写入 | MEIT-01～05 |

系统测试执行、基线冻结、覆盖率计算和最终门禁由服务端/CLI 受控执行器承担；View 不直接执行 Shell，前端 Action 不替代服务端门禁。

## 项目设置：项目分支覆盖率 100%

- 默认关闭，按当前项目持久化；旧项目没有字段时等同关闭。
- 开关只控制本次变更的 100% 分支门槛；与皮下 TDD、MEIT 独立。测试冻结和全量测试通过始终执行；MEIT 开启的新增测试及本项目已有 Action 测试持续执行零真实网络要求。
- 开启后，新增及修改函数的所有分支须覆盖；新增文件核验全部函数，并计入模块顶层变更分支。
- 开发开始冻结策略；中途关闭开关、改变测试命令或排除配置不能降低当前任务门槛。
- 覆盖率工具/适配、源码映射或钩子能力不满足时，明确显示未配置/不可用；不能把未知结果显示为 0% 或 100%，不能在开启状态下绕过门禁。
- 新产品开关实施时，同步调整此前无条件 100% 的相关规范，避免默认关闭与文档规则矛盾。本次汇总未修改已生效的执行代码。

## 两阶段 TDD 与测试冻结

1. 系统核验测试入口、Mock、基线及工具能力。已有回归失败应独立记录，不能混为本次有效红灯。
2. AI 分析给出 README 中的方法计划，输出可执行 action tests；系统运行新增用例并记录逐例结果。
3. 尚未实现需求对应的新增用例必须全部获得有效红灯。语法、错误路径、框架/环境异常、跳过、未运行或故意造红均无效。已有行为回归与纯重构不强造红，按其行为合同核验。
4. 系统冻结分析结果、项目已有测试和分析新增测试；AI 开发不得修改、删除、覆盖或重命名已登记的测试文件及其用例代码，只能新增测试文件/用例。开发补充用例登记后也纳入冻结。
5. 限制由工具钩子执行，覆盖文件编辑、patch 与 Shell 写通道；特性分支免认领锁不豁免测试保护。不可安全判定的写命令拒绝；启动前核验宿主钩子是否生效。
6. 系统保存文件哈希、用例 ID、测试入口、命令与关键验证配置；执行前后及收口时复核。防止通过跳过用例、修改断言/Mock/执行入口或缩小覆盖范围绕过冻结。
7. AI 开发实现业务并可补用例。测试规格有误时进入挂起/重新分析流程，经明确授权形成新基线版本；开发无权自行修正冻结用例。
8. 系统全量验证，所有用例通过才允许上报完成；开启 100% 时同时要求有效覆盖率证据达标。仍进入待人工验收，done 保持人工专属。

## 独立测试用例与测试覆盖率页签

| 页签 | 内容 |
| --- | --- |
| 测试用例 | 本次新增 action tests 的方法关联、场景、输入、预期、分析红灯、开发结果和日志；全量用例的通过/失败/跳过/未运行与执行时间；保留 test-cases.md 说明 |
| 测试覆盖率 | 本次新增/修改函数覆盖分支数/总数、覆盖率、未覆盖位置、全量代码分支覆盖率、开关/门禁状态、源码/测试/配置版本和工具信息；嵌入工具生成的 HTML |

空态、进行中、失败、过期、工具未配置与已验证分别展示。读取异常保留上次可读数据并明确标记，不能显示为通过；换项目/条目时丢弃旧结果。

## 报告与证据归档

报告由受控工具生成，不能用 AI 手填百分比或自行编写 HTML 作为通过证据。变更范围基于开发认领时源码快照，包含当时已有未提交改动；按 AST/源码映射识别实际新增/修改函数，核验函数全部分支。全量范围固定并纳入未加载源码，不能只统计已执行文件。100% 门禁比较分支实际计数，不凭四舍五入显示值通过；无分支函数标注“无分支”并核对执行。

条目目录归档 tests/manifest.json、analysis-red.json、develop-results.json、full-results.json，以及 coverage/summary.json、coverage-final.json、html/index.html 与必要资源。临时数据和执行日志留 runtime。最终报告连同需求/Bug、测试和代码由系统收口提交 Git，不自动 push。

HTML 用隔离 iframe 展示，报告 URL 绑定项目、条目和运行，相关 CSS/JS 相对资源不能跨项目串读。源码、测试或验证配置变更后旧证据失效；系统生成的结果和报告受到保护，不能由 AI 篡改数字、覆盖或借历史报告完成新任务。

## 界面展示

以下仅为需求阶段布局示意，数字为示例，不是已经运行的结果。

```text
设置 → 开发与测试规范（当前项目）
[ ] Subcutaneous Test Driven Development 架构（皮下测试驱动开发）
[ ] Mock Environment In Test（模拟环境，MEIT）
    建议联合使用；两个开关均默认关闭，独立保存
    MEIT 开启后：应用技术栈 [Node.js]（其他暂不支持）
    Mock 库 [litenvi-node] 来源 [本地项目 / GitHub 仓库]
    [本地路径或仓库地址] [版本/提交] [校验]
    [保存]  配置：已保存/失败；项目规范：已同步/冲突/失败
    关闭时库配置保留，输入禁用；不支持的技术栈解释原因

设置 → 代码质量（当前项目）
[ ] 项目分支覆盖率 100%       默认关闭
    启用后：本次新增/修改函数全部分支须覆盖
    自检/保存状态；失败保留输入并显示原因

需求/Bug 详情
[说明] [设计] [测试用例] [测试覆盖率] [测试报告]

测试用例
方法：AM-02 settings.saveBranchCoveragePolicy
用例 | 场景 | 输入 | 预期 | 分析结果 | 开发结果 | 日志
...
全量结果：通过 / 失败 / 跳过 / 未运行、时间、源码版本

测试覆盖率
本次变更：已覆盖/总分支  100%（示例）
全量代码：已覆盖/总分支  实测百分比
门禁：启用/关闭；通过/未通过/未测量/过期
[工具生成 HTML 报告 iframe]
```

## 验收标准

- [ ] 皮下 TDD 与 MEIT 两个项目级开关默认关闭，四种组合独立工作；推荐联合使用不代替用户选择。
- [ ] 皮下 TDD 对新代码落实 View–Action 与公开方法测试入口；不自动拆分 View 或全面改造存量代码。
- [ ] MEIT 首期仅 Node.js，用户确认 Mock 库，默认推荐本地/GitHub litenvi-node；无效来源、未适配栈或能力缺失不能启用。
- [ ] MEIT 开启后新增所有类型用例运行在模拟环境，正常与失败均受控、零真实请求、环境隔离且清理完整；存量未迁移范围明确。
- [ ] 规范写入被管理项目 AGENTS.md 入口和规范文档，人工内容保留；配置与文档同步失败/冲突有反馈，AI 不使用过期规范。
- [ ] AI 分析与开发的单项/批量入口读取同一版本规范及库配置，记录冻结策略，切换设置不会静默改写当前任务基线。

- [ ] View 无业务规则，Action 无具体 DOM/HTML；Application Action 显式装配，Server/Core 保留权威守卫。
- [ ] 测试通过生产 View–Action 公开方法执行；无需从 UI 点击进入，也不以直接调用底层服务替代 Action 链路。
- [ ] 成功及失败均只走 Mock；单独和聚合运行原生网络入口尝试为零，违规被捕获仍失败。
- [ ] 既有业务断言和 UI/CLI/服务端/守卫覆盖语义等价，不以删除测试或排除代码降低要求。
- [ ] 每个需求/Bug 分析在 README 列明新增/调整 Action 方法及合同和用例关联；无变更有明确说明。
- [ ] 覆盖率开关默认关闭、项目隔离、兼容旧配置；当前任务策略冻结，界面文案中英文同步。
- [ ] 两个独立页签展示新增 action tests 和全量结果、变更/全量覆盖率及有效的嵌入 HTML。
- [ ] 分析新增用例有逐例有效红灯证据；环境错误、跳过和未执行不算通过分析验收。
- [ ] 钩子保护冻结测试，开发只能新增用例；篡改执行方式、保护文件或证据均拒绝完成。
- [ ] 所有完成通道均核验全量通过；启用 100% 时变更分支全部覆盖，报告缺失/过期/未知则拒绝。
- [ ] HTML/JSON 由工具生成、归档在条目目录并随收口提交 Git；与本次源码、测试及策略匹配。
- [ ] 人工接受、计划和确认完成的状态规则保持；不将文档完成、测试通过或代码实施等同于验收/发布。

## 当前事实与待实现范围

历史记录：本项目 406 个测试文件全绿、83 个 action 文件/360 场景通过、128 条登记断言保留、原生网络尝试为零；litenvi-node 四个测试文件通过。记录见 test-report.md，不表示本次新增产品功能已实现。

待实现：项目皮下 TDD/MEIT 开关、技术栈与 Mock 库校验、项目规范生成/同步与 AI 流程接入、项目覆盖率开关、方法计划与用例结构化证据、分析红灯门禁、测试冻结与阶段权限、变更函数覆盖率计算、独立页签和报告归档/收口校验。分支覆盖率尚未实测，不宣称已经达到 100%。

## 文档

- [当前设计与实施划分](./design.md)
- [当前验收用例](./test-cases.md)
- [已执行测试记录](./test-report.md)
- [历史设计与实施留痕](./design-history.md)
- [历史场景与验证记录](./test-cases-history.md)
- [Action 迁移清单](./action-completion.md)
- [测试语义迁移记录](./action-test-migration.md)

## 开发与收口边界

当前状态以看板为准。本次仅汇总条目文档，不认领、不执行 report、不提交或推送、不改变人工专属状态。后续源码与测试修改遵循仓库有效规则，包括明确特性分支的源码写入例外；该例外不放宽测试冻结、证据、提交和验收门禁。


## 2026-10-13 增量准备阶段（run-20261013-426）

上一轮新冻结钩子已经人工确认信任并完成真实写通道拒绝自检。本轮接受该结论，不重复要求证明普通冻结写拦截。进一步核验发现：安装中的版本在存在冻结账本时也拒绝所有测试/CLI 执行命令，因此正式登记基线后无法通过 Shell 执行合法验证和收口。

本轮先补齐独立结果合同和冻结执行授权合同，未开始 AM-01～11 产品 Action 开发，未登记正式分析冻结基线。

| 方法编号 | 实际文件与公开入口 | 输入 / 输出 / 副作用 | 用例关联 |
| --- | --- | --- | --- |
| PREP-RES-01 | scripts/lib/testing-results.mjs / validateCaseManifest | 方法与用例清单 → 合同或错误；纯核验，不执行测试 | PLAN-01、PLAN-03、STDD-03 |
| PREP-RES-02 | scripts/lib/testing-results.mjs / verifyAnalysisResults | 清单与执行器观察 → valid-red / regression 或拒绝；排除环境错、漏执行、跳过、提前通过和回归失败 | RED-01～05、RED-07 |
| PREP-RES-03 | scripts/lib/testing-results.mjs / verifyDevelopmentResults | 清单、逐例结果、全量计数 → verified 或拒绝；不生成系统证据 | CASE-03～04 |
| PREP-CMD-01 | scripts/lib/testing-command.mjs / isFrozenCommandAuthorized | 可信冻结记录、完整命令与 cwd → 是否授权或内容错误；只读脚本、工具和运行时 | LOCK-05-ENTRY / RUNTIME / SCOPE、LOCK-05～09 |
| PREP-HOOK-01 | scripts/lib/testing-hook.mjs / hookTestingWriteReason（调整） | 所有生效基线必须授权同一命令，核验 cwd；其他命令保持拒绝 | LOCK-05～09、LOCK-COMPAT |
| PREP-LOCK-03 | scripts/lib/testing-freeze.mjs / frozenWriteReason（调整） | 项目外工具及其父目录加入写保护；不解除测试/配置保护 | LOCK-05-RUNTIME |

结果合同、执行入口错绑和运行时漂移规格分别取得可加载的断言红灯后跑绿。首版命令清单草稿未先跑红，不冒充正式分析红灯；草稿调整仅发生在本轮新增、尚未系统登记冻结的测试文件中，原有用例和断言保持。测试源码检查、执行器观察采集、授权命令生成、注册与正式冻结仍待系统接入。

四模块全文件实测 187 / 187 分支，未覆盖 0；报告位于 agent-team-board/runtime/dispatch/runs/run-20261013-426/stage-coverage.json 与 stage-coverage-final.json。安装守卫和源码守卫对内容绑定命令分别退出 2 / 0，对参数变体和冻结写入均退出 2。installed-command-probe.json 是直接守卫比较，不是宿主实际自检。

下一步需将新增执行授权通道加载到真实宿主，再验证“登记命令可执行、参数变体/冻结写入仍拒绝”。新通道宿主接入前不进行受保护产品开发，不手改信任哈希、不将独立准备阶段作为整单完成。

本轮还在真实安装的只读白名单发现 Git --output / rg --pre 副作用旁路，已登记 BUG-20261013-002（submitted）；本单冻结合同内已收紧源码规则，未认领或代替人工接受该 Bug。readonly-red.log / readonly-green.log 记录先红后绿过程。Git 内容检查需显式 --no-ext-diff --no-textconv 且使用允许的展示选项；rg 外部预处理参数保持拒绝。

## 2026-10-13 执行器事件采集阶段（run-20261013-428）

上一轮（run-20261013-427）被人工终止，留下 testing-observer 的可加载红灯与未实现占位。本轮补齐执行器事件采集合同并跑绿；仍未开始 AM-01～11 产品 Action 开发，未登记正式分析冻结基线。

| 方法编号 | 实际文件与公开入口 | 输入 / 输出 / 副作用 | 用例关联 |
| --- | --- | --- | --- |
| PREP-OBS-01 | scripts/lib/testing-observer.mjs / observeNodeTests | 官方 Node 测试事件流 + 项目根 + 用例清单 → 逐例结果（解开 ERR_TEST_FAILURE 包装取 cause）、全量摘要计数、stdout/stderr 日志；纯计算 | CASE-03～04、RED-01～04、OBS-01～09 |

采集合同要点：只认官方事件类型（未知类型拒绝）；suite 是结构容器先于清单关联排除；跳过/todo 在事件层无标记，只能由摘要计数暴露，故摘要、逐例事件、计数三方不一致即拒绝；多份摘要保留最后一份总口径；输出可直接进入 verifyAnalysisResults / verifyDevelopmentResults 结果合同。事件形态经本机 Node 26.3.1 实测核对（testId、cause 包装、按文件摘要 + 总摘要、counts 不含 suite）。

红绿记录：run-20261013-427 的 observer-red.log（OBS-01）与本轮 observer-red.log（新增 OBS-02～09 合同文件对占位实现首跑断言失败）先红；实现后 observer-green.log 两文件通过。新增合同用例文件为 testing-observer-contract-req-20261007-001.test.mjs（仅新增，未改动既有用例断言）。testing-observer.mjs 全文件实测 89 / 89 分支、未覆盖 0，报告在 agent-team-board/runtime/dispatch/runs/run-20261013-428/observer-coverage.json 与 observer-coverage-final.json（registerHooks 插桩在 Node 26.3.1 运行；本机默认 node 为 17.8，测试两种运行时均通过）。

源码防伪检查、注册器、正式基线、证据归档与完成门禁仍待系统接入，采集合同不冒充正式执行证据。

全量验证：Node.js v26.3.1 下 npm test 424 个测试文件全部通过（full-tests-node26.log）。默认 PATH 的 node v17.8.0 下 4 个依赖 node:test 的既有探针/冻结用例文件无法加载（full-tests.log，运行时限制、与本轮改动无关，run-426 已记录同一差异）。

## 2026-10-13 用例注册器与源码防伪阶段（run-20261013-429）

上一轮补齐执行器事件采集后，本轮按待接入清单推进第一项：新增 testing-registrar.mjs 把用例清单绑定到实际测试源码内容哈希（正式分析基线的用例绑定层），支持开发补充用例的追加冻结登记，并在执行前后与收口时复核源码防伪。仍未开始 AM-01～11 产品 Action 开发，未登记正式分析冻结基线。

| 方法编号 | 实际文件与公开入口 | 输入 / 输出 / 副作用 | 用例关联 |
| --- | --- | --- | --- |
| PREP-REG-01 | scripts/lib/testing-registrar.mjs / registerCaseBaseline | 项目根、条目、用例清单、测试文件 → 内容哈希、用例绑定与指纹记录；只读源码，记录兼容冻结合同 assertFrozenBaseline | PLAN-01、SRC-01～02、LOCK-01 |
| PREP-REG-02 | scripts/lib/testing-registrar.mjs / appendRegisteredCases | 注册记录、全量清单、新文件 → 追加冻结后的新记录；不改原记录，追加前先复核既有内容未漂移 | LOCK-04、SRC-03～04 |
| PREP-REG-03 | scripts/lib/testing-registrar.mjs / verifyRegisteredSources | 项目根、注册记录、执行清单 → 计数或拒绝；项目归属、指纹自洽、清单一致、改绑、缺失、漂移与越界键全部核验 | LOCK-09、CASE-04、SRC-05 |

合同要点：注册记录 `{schema, projectRoot, itemId, files, cases, fingerprint}`，指纹只覆盖文件哈希，任何手改哈希即不可采信；清单内每个用例文件必须实际纳入注册（未注册文件上的用例不可采信）；追加只能登记新文件，已注册用例不能移除或改绑，向已注册文件加用例会先被内容漂移复核拒绝；记录落账仍由受控系统写入 runtime/testing/frozen，本模块只产出与核验合同。

红绿记录：占位可加载实现先取得 ERR_ASSERTION 断言红灯（registrar-red.log，node 17.8 与 26.3.1 双运行时），实现后双运行时跑绿（registrar-green.log）。两处测试规格修正（非法清单构造、删减用例清单构造）发生在本轮新增、尚未登记冻结的用例草稿内，未改动任何既有用例与断言。testing-registrar.mjs 全文件实测 57 / 57 分支、未覆盖 0（registrar-coverage.json / registrar-coverage-final.json，Node 26.3.1 registerHooks 插桩）。证据归档、完成门禁与正式基线系统落账仍待接入。


## 2026-10-13 详情与设置的 View–Action 接线阶段（run-20261013-430）

人工要求本轮在同一认领内完成条目内全部剩余阶段。实际完成七个可测阶段（每阶段先红后绿、变更函数分支覆盖率 100% 实测）；剩余阶段存在需人工决策的结构冲突与未定产品面，已按规范 hold declare 声明问题清单并交 blocked 回执，不代替人工作答。

### 已完成阶段与本单方法计划实际落点

| 阶段 | 实际文件与公开入口 | 用例关联 | 覆盖实测（分支） |
| --- | --- | --- | --- |
| 设置后端存储 | scripts/lib/task-settings.mjs（quality.enforceChangedBranch100 + developmentTesting 组；严格布尔、合并保値、MEIT 开启需库地址与版本） | SET-01～02、OPT-01～04 | 206/206（run 目录 task-settings-coverage.json） |
| MEIT 库校验 | scripts/lib/development-testing.mjs / validateDevelopmentTestingSelection（Node 栈核验、本地库 package.json/入口能力、GitHub URL+人工确认、无适配器拒绝；只读零网络） | MEIT-01～05 | 53/53（development-testing-coverage.json） |
| 项目规范文档 | scripts/lib/testing-policy.mjs（docs/testing-policy.md 生成 + AGENTS.md 托管区块：哈希防篡改、幂等、关闭同步、冲突不动原文、失败回滚） | DOC-01～03、DOC-05 | 111/111（testing-policy-coverage.json） |
| 证据读取与展示模型 | scripts/lib/testing-evidence.mjs（用例/红绿/全量计数组合、changed/all 与门禁状态机 off/unmeasured/passed/failed/stale、损坏缺失如实标记） | TAB-02、CASE-01～05、COV 展示 | 178/178（testing-evidence-coverage.json） |
| 服务端 API | scripts/lib/testing-routes.mjs（POST /api/tasks/quality、POST /api/development-testing/validate、GET /api/testing/evidence、GET /api/testing/report；server.mjs 仅 createServer 回调加两行分派，handleApi 未改） | SET-02/05、OPT-05/06、MEIT-02/03、TAB/CASE/COV 读取 | 61/61 后复核 69/69（testing-routes-coverage.json，含 server.mjs 回调与模块顶层缺省环境弧） |
| 设置 action（AM-01～03/09～11） | scripts/web/actions/settings.mjs createSettingsInteractionActions（loadBranchCoveragePolicy/saveBranchCoveragePolicy/branchCoveragePolicyPresentation；loadDevelopmentTestingPolicy/updateDevelopmentTestingDraft/saveDevelopmentTestingPolicy/developmentTestingPresentation/validateMockEnvironmentSelection；单飞、保稿、迟到隔离、规范同步状态文案） | SET-02/05、OPT-05～07、MEIT-02/03 | 127/127（settings-coverage.json；既有官网/上架/派发分支随改动纳入口径一并补齐，不可达防御（保存 token 复核、恒真回退）按重构口径移除） |
| 页签与 testing 域（AM-04～08 action 层） | items.mjs（drawerDocTabs 固定 README/design/cases/coverage + licenses 条件插入 + test-report 末位；test-cases.md 旧页签/深链经 normalizeDrawerTab 归一 cases）；scripts/web/actions/testing.mjs createTestingActions（loadItemTestEvidence/loadItemCoverageEvidence/testCasesPresentation/coveragePresentation/refreshItemEvidence，键控隔离、失败保留旧数据）；application.mjs 新增模块级 createTestingDomain 装配适配器 | TAB-01～03、CASE-01～05 | 24/24（web-actions-coverage.json；items/testing/application 变更与新增函数） |

新端点偏离说明：设计原文拟「保存沿现有任务设置 API」，因现有 POST /api/tasks/settings 位于单体 handleApi（实测全量插桩 730 分支中 129 未覆盖，任何改动即触发整函数 100% 门槛），改用独立路由模块与专用端点 POST /api/tasks/quality；GET /api/tasks/settings 未动（已自然透出新组）。createApplicationActions 未改（工厂内 148 个委托函数纳入重测口径不可行），装配经模块级 createTestingDomain 适配器。

### 剩余阶段（未实施，需人工决策）

1. View DOM 层：app.js 设置分区（开发与测试规范/代码质量）与抽屉结构化页签渲染、iframe 嵌入与 i18n 词条——现有插桩工具无法测量经典脚本（app 级测试经 vm.runInContext 加载），改 app.js 无法出具实测 100% 覆盖证据。
2. AI 全入口策略版本接入（分析/开发/批量/续跑启动前 readTestingPolicyState 核对版本）与 dispatch/refine 提示词接线。
3. 正式分析基线落账、红灯门禁执行、证据归档（tests/*.json、coverage/html 进条目目录）与完成门禁贯通（report/receipt 路径）——受控执行器的命令面/触发流程未定约。
4. MEIT 适配器运行时（新增用例在所选库模拟环境中执行的产品流程）与 DOC-04 版本漂移阻断的入口接线。

本轮无新增依赖（复用既有 istanbul/litenvi-node/Node 内置设施）。全量验证与各阶段红绿日志、覆盖报告位于 agent-team-board/runtime/dispatch/runs/run-20261013-430/。
