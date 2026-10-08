# 控件行为测试用例 — REQ-20261007-001

状态：已实现 47 个 requirement API 用例（条目核心 22 个：create-requirement.mjs 两个、delete-requirement.mjs 两个、plan-requirement.mjs 两个、unplan-requirement.mjs / reject-requirement.mjs / plan-refresh.mjs / invalid-transition.mjs 各一个、plan-failure.mjs 三个、rename-title.mjs 两个、edit-content.mjs / search-api.mjs / create-bug.mjs / create-attachment.mjs / create-accept.mjs / create-validation.mjs / read-docs.mjs 各一个；各模块扩展 25 个：settings-api.mjs 四个、project-global.mjs 三个、batch-refine.mjs 两个、holds-confirms.mjs 三个、release-plan.mjs 三个、git-workflow.mjs 两个、init-project.mjs 两个、confirms-verify.mjs 四个、prel-release.mjs 两个），经 scripts/tests/action.test.mjs 聚合执行。2026-10-08 按用户指示将剩余可 API 化用例以 action test 方式重写实施，并按「设置 → 项目/全局 → 批量/refine → 待人工确认/决策 → 发布」顺序完成各模块扩展，随后应用户要求扩展沙盒 git 支持状态变更与 log 解锁 git 工作流用例、以变体 fixture 解锁 /api/init 成功路径、再扩展沙盒整树 status 与假 npm test 解锁 confirms 的 verify/continue 异步任务用例、扩展假远端与祖先校验解锁 PREL from-build 冻结链路、最后实施条目核心候选 8 行（营销/值班/讨论按用户指示不做，见文末盘点表）；其余行为（在途进度、在途切换项目、轮询竞态、控件入口、确认完成链路、事件去重、注入缺失、生命周期收口、用例隔离、双语一致等依赖真实 DOM/控件、可控延迟传输层或 CLI 认领的行为）仍为后续 UI 阶段规格。数据播种和环境配置属于 fixture；API 用例从真实后端入口进入，后续 UI 用例再从控件进入。

| 文件#用例方法 | 场景 | 输入 | 预期 | 修改前是否通过 | 修改后是否通过 |
| --- | --- | --- | --- | --- | --- |
| `boardStartsEmpty#create-requirement.mjs` | 初始空看板基线查询 | 环境装配零业务写操作后 GET /api/board | 返回 200、initialized 为 true、items 为空数组；状态目录、需求/缺陷目录与 git 沙盒均为空基线，查询不产生写副作用 | 通过 | 通过 |
| `createRequirementEndToEnd#create-requirement.mjs` | 端到端创建需求并重查持久化 | POST /api/new { type: req, 标题, 描述, attachments: [] }，随后 GET /api/board ×2 | 返回 201 与确定性单号 REQ-20261008-001，状态 submitted，创建历史与三份文档落盘，恰一条创建留痕提交；重复查询无重复创建 | 通过 | 通过 |
| `deleteSubmittedRequirement#delete-requirement.mjs` | 删除待接受条目并复核落盘 | POST /api/new 创建 REQ-20261008-001（submitted）→ DELETE /api/item/REQ-20261008-001 → GET /api/board | 返回 200，回显单号/标题/类型与删除留痕提交；条目目录与状态文件物理清除，看板为空，单号计数器不回退 | 通过 | 通过 |
| `deleteGuardRejectsNonSubmittedAndUnknown#delete-requirement.mjs` | 删除守卫：非待接受与未知单号拒绝 | 创建后 POST /api/item/:id/status { to: accepted }；再分别 DELETE 已接受条目与 DELETE /api/item/REQ-20261008-999 | 均返回 400 并说明拒绝原因；文件系统、git 历史（恰一条创建留痕）与看板保持原状，无删除留痕提交 | 通过 | 通过 |
| `planAcceptedRequirement#plan-requirement.mjs` | 移入计划 | 从真实 /api/new 创建条目，经 POST /api/item/:id/status { to: accepted } 推进到已接受，再 POST /api/item/:id/status { to: planned }，两次 GET /api/board 重查后重复 POST planned | 返回 200，状态 planned，owner 为空；状态文件持久化 planned，流转历史恰三条且 accepted→planned 备注「人工置为已计划」；重查结果与文件系统一致、两次相同；已计划后网页通道重复移入计划被拒 403 且状态与历史不变；状态流转无新增留痕提交 | 通过 | 通过 |
| `planGuardRejectsUnacceptedItem#plan-requirement.mjs` | 移入计划守卫：未接受直接置计划 | 从真实 /api/new 创建 REQ-20261008-001（submitted）后直接 POST /api/item/:id/status { to: planned } | 返回 403，错误信息说明网页端不允许该流转；状态保持 submitted，流转历史仅创建一条，无新增留痕提交，重查看板仍为待接受 | 通过 | 通过 |
| `plannedRetainedAfterFreshRead#plan-refresh.mjs` | 刷新恢复（API 口径：移入计划后从全新读路径重读） | 创建 → accepted → planned 后，GET /api/item/:id 详情与 GET /api/board ×2 | 详情返回 planned、流转历史恰三条、docs 含三份需求文档；两次看板重查保留 planned 且结果一致；重读无写入副作用，git 仍只有创建一条 | 通过 | 通过 |
| 待实施 | 在途进度 | 底层写入可控延迟，点击移入计划 | 进度可见，相关操作控件禁用；延迟完成前无第二次业务写入 | 待实施 | 待实施 |
| `writeFailureKeepsSubmitted#plan-failure.mjs` | 写入失败反馈（API 口径：状态文件写入注入 EIO） | 创建后故障对准该条目状态文件，POST /api/item/:id/status { to: accepted } | 返回 500 且错误信息说明写入失败；持久化保持 submitted、历史仅创建一条、无新增留痕提交；故障解除后同请求恢复成功 | 通过 | 通过 |
| `retryAfterFaultCleared#plan-failure.mjs` | 失败重试（API 口径） | 创建后故障对准条目使 accepted 失败（500），解除故障后再次 POST accepted | 重试返回 200，状态 accepted，更新时间来自注入时钟；失败尝试不留痕，流转历史恰两条 | 通过 | 通过 |
| `partialFailureMixedResults#plan-failure.mjs` | 部分失败（API 口径：故障只对准其中一条） | 创建并接受两条需求；故障只对准 002 后分别 POST planned，再解除故障对 002 重试 | 001 移入计划 200、002 返回 500；看板与文件系统 001 为 planned、002 保持 accepted；002 重试成功且 001 不被触碰（更新时间与状态接口调用数不变） | 通过 | 通过 |
| 待实施 | 在途切换项目 | 移入计划在途期间通过项目选择控件切换项目 | 在途操作仍绑定原项目；后续未发送项停止；旧响应不覆盖新项目选择与进度 | 待实施 | 待实施 |
| 待实施 | 轮询竞态 | 操作进行期间推进页面轮询，控制读写响应顺序 | 旧读取结果不把完成后的状态覆盖为旧状态，无重复写入 | 待实施 | 待实施 |
| 待实施 | 接受入口 | 从待接受档和详情分别点击接受 | 实际状态变化和 UI 反馈一致，详情入口保留既有撤销行为 | 待实施 | 待实施 |
| `unplanThenReplan#unplan-requirement.mjs` | 移出计划（API 口径：planned → accepted 及重新移入） | 创建 → accepted → planned → POST status { to: accepted } → 再次 POST { to: planned } → GET /api/board | 移出计划返回 200 回已接受，历史恰四条备注「人工移出计划，退回已接受」；重新移入 200 回 planned，历史恰五条备注「人工置为已计划」；无新增留痕提交 | 通过 | 通过 |
| `rejectAcceptedBackToSubmitted#reject-requirement.mjs` | 驳回待接受（API 口径：普通条目；完善中条目拒绝待 refine 在途可造后补） | 创建 → accepted → POST status { to: submitted } → 再 POST { to: accepted } → GET /api/board | 驳回接受返回 200 回待接受，历史恰三条备注「人工驳回接受，退回待接受」；再接受可重入，历史恰四条；无新增留痕提交 | 通过 | 通过 |
| 待实施 | 详情撤销 | 详情操作成功后点击可用的撤销控件 | 执行合法回退，状态、列表、详情反馈一致 | 待实施 | 待实施 |
| 待实施 | 撤销竞态 | 撤销前外部场景已改变状态，再点击撤销 | 真实状态机拒绝非法回退，UI 提示失败，状态不被强行改写 | 待实施 | 待实施 |
| 待实施 | 确认完成取消 | 有未答决策的条目点击确认完成，再点击取消 | 确认 UI 正常展示；取消后没有完成写入，控件恢复可操作 | 待实施 | 待实施 |
| 待实施 | 确认完成越过 | 有未答决策的条目点击确认完成，再显式确认越过 | 真实服务端校验仍参与；force 仅由对应确认意图产生，结果按现有规则留痕 | 待实施 | 待实施 |
| 待实施 | 完成与驳回完成 | 点击正常条目的确认完成，再对已完成条目点击驳回完成 | 状态和展示符合既有规则，后台不会代替 UI 执行人工状态流转 | 待实施 | 待实施 |
| `invalidTransitionsRejected#invalid-transition.mjs` | 非法入口（API 口径：真实服务拒绝矩阵） | 已计划条目分别 POST status { to: in-progress } 与 POST {}（缺 to）；未知单号 POST { to: accepted } | planned → in-progress 被拒 403「网页端不允许」（状态机有边、网页白名单无）；缺 to 被拒 403 不默认成功；未知单号 400 且错误信息含单号；状态、历史与 git 均不变 | 通过 | 通过 |
| 待实施 | 事件去重 | 切换页签、重复打开详情、触发轮询后点击一次操作按钮 | 只产生一次用户意图和业务执行，无重复事件监听 | 待实施 | 待实施 |
| 待实施 | 注入缺失 | 外部调用/文件系统操作未配置，或启动时缺少必要注入 | 用例明确失败，不调用真实环境，不返回默认成功 | 待实施 | 待实施 |
| 待实施 | 生命周期收口 | 通过 UI 启动操作后关闭测试实例 | 在途任务按生命周期结束，服务、订阅、监听和可控进程无残留 | 待实施 | 待实施 |
| 待实施 | 用例隔离 | 用例 A 写入状态与存储；启动独立用例 B | B 只有自己的初始数据和配置；A 的数据、时钟和调用记录不泄漏 | 待实施 | 待实施 |
| 待实施 | 双语一致 | 中文与英文界面分别执行成功及失败操作 | 既有双语行为一致，新增文案集中映射并通过 i18n 回归 | 待实施 | 待实施 |
| `renameSubmittedTitleSyncsDocs / renameGuards#rename-title.mjs` | 改标题（API 口径：POST /api/item/:id/title，仅 submitted） | 创建后 POST title { title: 新标题 } 并反复修改；空标题 / 同标题 / 接受后再改作守卫 | 返回 200，status.title 更新且 README/design/test-cases 首行同步新标题（无旧标题残留），历史追加「标题修改」；空/同/非 submitted 均 400 且标题原样 | 通过 | 通过 |
| `editSubmittedContent#edit-content.mjs` | 改标题与描述（API 口径：POST /api/item/:id/content，原子校验） | 创建后分别 POST content { description }、{ title }、{ title, description }；空 body 与接受后再编辑作守卫 | 200：README 描述节整体替换、首行与 status.title 同步、双改备注为复合口径；空 body 400「至少传一项」；非 submitted 400 且文档不改写 | 通过 | 通过 |
| `searchCreatedItem#search-api.mjs` | 全局搜索（API 口径：GET /api/search?q=） | 创建条目后按标题子串、描述正文锚点、单号、文件名 readme、空串各查询一次；重复查询 | items 命中（id/type/title/status）、docs 命中含描述锚点的正文行（H1 跳过）、files 按文件名命中 README.md；空 q 三空数组；只读无写副作用 | 通过 | 通过 |
| `createBugIndependent#create-bug.mjs` | Bug 独立创建与删除（API 口径：type=bug） | POST /api/new { type: bug }；携带 parent 再创建一次；复核计数器后 DELETE 该 bug | 201：BUG-20261008-001 落 data/bugs、仅 README/design 两份文档；携带 parent 400「不再支持创建时归属」且不占号；删除物理清除目录、计数器不回退 | 通过 | 通过 |
| `createWithAttachment#create-attachment.mjs` | 创建带截图附件（API 口径：attachments=[{ name, dataBase64 }]） | 创建携带一张 PNG（确定性假字节）→ GET attachment 回读；再以非法扩展名、缺 dataBase64 各创建一次 | 201：附件落盘 attachments/、README 追加引用行；回读 200 且 Content-Type image/png、字节一致；非法附件 400 不占号、无目录残留 | 通过 | 通过 |
| `createAndAccept#create-accept.mjs` | 创建并接受（API 口径：accept=true 一步到已接受） | POST /api/new { type: req, accept: true } → GET /api/item/:id → POST status { to: planned } | 201 状态直接 accepted，历史恰两条且末条备注「创建并接受」；详情 refineState 为 unrefined；可直接移入计划；仅创建一条留痕提交 | 通过 | 通过 |
| `createValidationMatrix#create-validation.mjs` | 创建校验矩阵（API 口径：先全量校验再占号） | 分别以非法 type、空标题、超 120 字标题、缺数据附件、携带 parent 各创建一次，每次后核对计数器/提交/目录 | 均 400 且错误信息逐项定位；失败不占号、无留痕提交、无目录残留；后续正常创建单号从 001 连续 | 通过 | 通过 |
| `readItemDocs#read-docs.mjs` | 条目文档读取（API 口径：GET /api/item/:id/doc/:name） | 创建后读取 README.md、design.md、test-cases.md；再读未知文档名、非 .md 名与未知单号 | 三份文档 content 与文件系统一致（README 含单号与描述）；未知文档 400「文档不存在」、非 .md 400「只能读取」、未知单号 400 含单号；读取只读 | 通过 | 通过 |

## 全仓 API 面 action test 候选盘点（2026-10-08）

上表 8 行只覆盖「条目核心面」（本条目首批范围）。全仓 server.mjs 其余模块中，凡「只读查询、账本读写、文档编辑」类端点都可在当前 Mock 环境写成 action test；受阻的只有三类：spawn 子进程（codex/构建/AI 总结）、git 沙盒序列外的远端与合并操作、经 CLI 而非 HTTP 的入口。

| 模块 | 可 API 化候选（示例端点） | 受阻端点（原因） |
| --- | --- | --- |
| 设置 | GET/POST /api/tasks/settings、GET/POST /api/dispatch/settings（模型/强度持久化）、POST /api/layout/state、GET /api/cli/commands | — |
| 项目/全局 | GET /api/health、GET /api/fs、/api/fs/file、/api/fs/raw（含防穿越 400）、POST /api/register、/api/init、/api/project/preview|scan|remove|remove-missing、POST /api/migrate（fixture 铺旧布局）、GET /api/commit/item-status（git status 序列内）、GET /api/git/branch-state（需核对所需 git 序列） | POST /api/cli/run（spawn） |
| 任务/派发 | GET /api/dispatch/status（空态）、/api/dispatch/pending、/api/dispatch/runs（空账本）、GET /api/dispatch/codex/models（未配置空态）、GET /api/dispatch/preflight、POST /api/dispatch/codex/toggle（开关落盘，需核对不触发 spawn） | stop/resume-item/retry-item 与派发启动（spawn codex） |
| 批量 | GET /api/batch/global、/api/batch/prompt、/api/batch/current、/api/batch/records、POST /api/batch/create（登记）、/api/batch/abort|pause|delete（账本） | continue/retry 中拉起会话的部分 |
| 批量完善 | GET /api/refine/candidates、/api/refine/current、/api/refine/records、POST /api/refine/create（生成提示词）、/api/refine/pause|abort|retry | 回执（receipt）经 CLI 不走 HTTP |
| 待人工确认/决策 | GET /api/confirms、GET /api/holds；POST /api/confirms/:id/answer|verify|keep|continue、POST /api/hold/:id/answer|resume|cancel（fixture 经 initialData 铺设确认/hold 记录） | 声明入口经 CLI，不走 HTTP |
| 发布—版本计划 | GET /api/release/state、/api/release/targets、POST /api/release/run、/api/release/run/save、POST /api/release/sku、GET /api/product-release/state、POST /api/product-release/config | run/start、run/retry、run/refresh、run/precheck（构建/push 子进程或序列外 git） |
| 发布—文档编写 | GET /api/build/publish-plan、/api/build/docs、/api/build/doc-licenses、POST /api/build/docs/review、/api/build/docs/save、/api/build/docs/langs、/api/build/docs/custom（fs）；POST /api/build/docs/commit（沙盒 commit 序列内，需核对 pathspec 形态） | docs-summary/docs-translate/docs-proofread 的 start（spawn AI）；docs/merge、release/push、site-scan（git 序列外/远端） |
| 值班 oncall | GET /api/oncall/board、/api/oncall/tickets、/api/oncall/dispatch/records、POST /api/oncall/ticket（建单） | dispatch、redispatch（spawn） |
| 讨论单 | POST /api/discussion、GET /api/discussion/board、GET /api/req-disc、POST /api/req-disc/start，及 archive 等纯账本动作 | finish、quote 等 spawn AI 的动作 |
| 营销 marketing | 几乎全量：channel/experiment/activity 的 CRUD 与 status/correct、metric/observation、import/preview、import/commit、review、init/profile/pricing、growth/run 创建（提示词生成） | 会话拉起类动作 |

盘点说明：营销/批量等模块已有旧式测试（marketing-board-serve.test.mjs、batch-*.test.mjs 等）覆盖部分行为，迁移为 action test 时按「各模块后续阶段」推进，避免与首批验收混淆；对齐 design.md——首批完成不宣称全仓完成，其余模块需各自行为用例与明确交付范围（可继续本条目推广，或按模块另立条目）。

## 各模块 action test 实施记录（2026-10-08，25 文件 47 用例全部通过）

按用户指定顺序实施（营销/值班/讨论不做）。累计新增 14 个用例文件，全部经 scripts/tests/action.test.mjs 聚合执行通过：

- **settings-api.mjs（4 用例）**：任务设置读写（agents/models 键保留但忽略、refine 开关持久化 runtime/tasks/settings.json）；派发设置（默认值、detectedCli 空态、保存持久化、敏感字段与越界值 400）；终端命令清单（分组/排除前缀结构）；布局探测（新布局识别、相对路径/不存在目录/空 path 均 400）。
- **project-global.mjs（3 用例）**：健康检查与项目扫描（注册表空态基线、workspace/apps 双 false）；文件浏览三端点（列表隐藏文件过滤、文本回读、PNG 响应头、防穿越/非图片守卫）；项目注册表闭环（导入含 requireInitialized 校验、preview 数据目录回显、移出/重复移出、remove-missing 跳过语义、migrate 新布局 changed false）。
- **batch-refine.mjs（2 用例）**：批量任务生命周期（空态守卫、建轮/重复建轮 400、current/prompt/records、条目状态不被建轮改写、暂停恢复、retry/continue 缺 runId 400、终止后暂停被拒、删除回空态）；批量完善生命周期（候选含已接受条目与 ?ids= 过滤、建轮/重复建轮、records、暂停、终止、retry 守卫）。
- **holds-confirms.mjs（3 用例）**：待人工决策作答与复工（fixture 铺 in-progress 条目 + holding 记录；未知问题号/空作答/未答齐复工 400；答齐复工经真实 resumeItemToPlanned 回 planned、清 owner、追加流转历史、hold 转 resumed、终态过滤）；作废（条目状态不动、重复作废 400）；挂起确认空态与守卫（清单为空、无记录 detail/diff/answer/keep 400、task 空运行态）。
- **release-plan.mjs（3 用例）**：发布环境摘要（git repo true 无远端、当前分支 main、node/npm 探测 true、ASC 凭据 false）；发布运行账本（配置逐字段校验 400、确定性编号 REL-20261008-001、draft/stages、详情/save/404、SKU 档案保存）；产品发布（空态、官网仓库 main 分支校验无 HEAD 拒绝/有 HEAD 通过、配置持久化）。
- **git-workflow.mjs（2 用例，2026-10-08 应用户要求扩展沙盒 git 后解锁）**：dev 分支工作流（基线空仓库分支解析 → init-dev 创建并切换 dev → 有提交后幂等调用补建 main）；条目提交状态索引（git log 扫描按主题单号关联，提交哈希与 Mock 时钟时间可确定性断言，读无副作用）。
- **init-project.mjs（2 用例，变体 fixture 解锁 /api/init 成功路径）**：未初始化项目一键初始化（基线 initialized false → POST /api/init 成功：dataDir/注册表、data/runtime 骨架与计数器归零、runtime/README、根 .gitignore、工作区切 dev（未出生）→ 初始化后 /api/new 立即可用（单号确定性）→ 重复初始化 400「已初始化」）；路径守卫（不存在目录/相对路径 400 且无落盘）。变体开关：utils 的 bootAtbEnvironment 支持 uninitializedBoard（世界从空项目目录、未注册、未初始化开始）。
- **confirms-verify.mjs（4 用例，2026-10-08 应用户要求扩展沙盒后解锁，测试阶段真跑不跳过）**：重新核验（POST verify 异步任务落账：4 个候选路径未入库、remaining 与指纹刷新、重复核验幂等）；确认守卫（不携带指纹 → result.ok false「未携带内容指纹」，挂起与条目状态保持）；确认并继续全闭环（409 任务互斥 → 指纹一致 → 授权补交 doc/fix 两组提交落沙盒（主题含单号、路径精确）→ 假 npm test 退出 0 → resolved；resolved 后 verify 幂等）；测试失败分支（setCommandExitCode 注入退出码 1 → 补交已完成但保持挂起，原因含「npm test 退出码 1」）。fixture 铺设：in-progress 条目 + run.json（treeSnapshot 锚定 package.json/.gitignore 防误入候选）+ waiting 确认记录（runtime/confirms/confirms.json）+ 工作区脏文件。
- **prel-release.mjs（2 用例，扩展假远端与祖先校验后解锁）**：产品发布冻结链路（init-dev → 创建条目产生真实提交 → 幂等 init-dev 补建 main → HTTP 建版本计划 → from-build：假哈希 BLD 400「不在 main 历史内」证明 merge-base 祖先校验真实执行且远端探测在其前通过；真实 H BLD 400「仅已合并」证明远端解析与 main/dev 分支头解析全过、仅卡 merged 门槛——版本合并（隔离合并/worktree/cherry-pick）属 build 域深水区未解锁）；PREL 守卫（未知运行详情与 plan 404、未知 bldId 400）。
- **条目核心候选批次（8 文件 9 用例，候选表全部实施）**：rename-title.mjs（改标题三文档首行同步 + 空/同/非 submitted 守卫）；edit-content.mjs（描述节整体替换、原子校验、复合备注）；search-api.mjs（items/docs/files 三路命中与空态，只读）；create-bug.mjs（BUG 独立序列、两份文档、归属拒绝不占号、删除清除）；create-attachment.mjs（附件落盘 attachments/、README 引用行、回读字节与 MIME 一致、非法附件不占号）；create-accept.mjs（accept=true 一步 accepted、refineState=unrefined、直接移入计划）；create-validation.mjs（五类非法输入拒绝且不占号、正常创建单号连续）；read-docs.mjs（三份文档回读一致、未知文档/单号守卫）。断言口径备注：search files 命中按路径真实大小写返回（README.md），比对时做大小写不敏感处理；editItem 为原子编辑（标题校验失败时描述不先写）。

为支撑上述用例对 litenvi-node 通用层的扩展（全部为环境级能力，无业务语义）：假 child_process 补 `which` 未找到语义、node/npm `-v` 固定版本、spawn/spawnSync 的 `npm test` 假执行（退出码经返回面 setCommandExitCode 按完整 argv 精确切换）与 spawn 的 git 异步包装（cwd 绑定 projectRoot，消费 close/stdout/stderr 的 realExec 形态）；假 git 实现分支模型（默认分支 main、bornBranches 出生语义、switch -c 空仓库改名语义）并补序列 init / switch / branch（--show-current、--format 列表、按 sha 创建）/ rev-parse --verify（含 refs/heads/*^{commit}）/ rev-list --max-parents=0 / log（位置起点 + --not 区间排除与 %H %h %an %aI %cI %s 模板替换，提交时间与作者取 Mock 世界）/ merge-base --is-ancestor（线性祖先判定）/ 整树 status（无 pathspec，遍历项目根按根 .gitignore 前缀规则与已提交路径过滤）/ ls-files --error-unmatch / fake origin（remote 列表与 get-url，仅本地事实无网络交互），rev-parse --verify refs/heads/* 按分支出生语义解析，commit 记录提交时间与作者并使当前分支出生；假传输层响应增加 headers 透出与非 JSON 流式响应（text）支持；项目 utils 的 bootAtbEnvironment 支持 seed 补充播种与 uninitializedBoard 变体。

本轮明确受阻、未以 API 口径覆盖：PREL 的 precheck/refreeze/start/retry/cancel（真实构建、远端推送与工作区切换管线）与版本合并 build 域（version/merge 隔离合并 worktree/cherry-pick、publish-plan、docs 系列——from-build 的 merged 门槛依赖于此，当前以 draft 400 断言冻结链路）；/api/init 对 projectRoot 之外目录的成功初始化（沙盒 spawnSync 按 cwd 绑定唯一项目根，多目录 git 世界属新模型——本条目已用变体 fixture 覆盖 projectRoot 上的成功路径）。营销/值班/讨论按用户指示不做。本轮仅新增测试与条目文档，条目仍 submitted，不 report、不执行开发收口提交。

## 附录：server.mjs 全量 API 清单（2026-10-08 盘点）

按模块列出全部路由（方法 + 路径；`:id`/`:name` 等为路径参数；同一行内以「|」分隔的动作为同一路由的动作枚举）。

**项目 / 全局（21）**

- GET /api/health
- POST /api/register；POST /api/init；GET /api/board；GET /api/search?q=；GET /api/commit/item-status；POST /api/migrate
- POST /api/project/preview；POST /api/project/scan；POST /api/project/remove；POST /api/project/remove-missing
- GET /api/fs；GET /api/fs/file；GET /api/fs/raw
- POST /api/layout/state；GET /api/cli/commands；POST /api/cli/run；GET /api/cli/run-status；GET /api/workspace/apps
- GET /api/git/branch-state；POST /api/git/init-dev

**条目核心（9）**

- POST /api/new
- GET|DELETE /api/item/:id；POST /api/item/:id/title；POST /api/item/:id/content；POST /api/item/:id/status
- GET|POST /api/item/:id/policy；GET /api/item/:id/attachment/:name；GET /api/item/:id/doc/:name；GET /api/item/:id/demo/:name

**任务 / 派发 dispatch（14）**

- GET|POST /api/dispatch/settings；GET /api/dispatch/preflight；POST /api/dispatch/preflight/model
- GET /api/dispatch/codex/models；GET /api/dispatch/codex/model-inherit；GET /api/dispatch/pending；GET /api/dispatch/status
- POST /api/dispatch/codex/toggle；POST /api/dispatch/codex/stop；POST /api/dispatch/codex/resume-item；POST /api/dispatch/codex/retry-item
- GET /api/dispatch/runs；GET /api/dispatch/runs/:runId；GET /api/dispatch/runs/:runId/log

**批量 batch（10）**

- GET /api/batch/global；POST /api/batch/create；GET /api/batch/prompt；GET /api/batch/current；GET /api/batch/records
- POST /api/batch/retry；POST /api/batch/continue；POST /api/batch/pause；POST /api/batch/abort；POST /api/batch/delete

**批量完善 refine（7）**

- GET /api/refine/candidates；POST /api/refine/create；GET /api/refine/current；GET /api/refine/records
- POST /api/refine/pause；POST /api/refine/abort；POST /api/refine/retry

**待人工确认 confirms / 决策 hold（8）**

- GET /api/confirms；GET /api/confirms/:id；GET /api/confirms/:id/diff
- POST /api/confirms/:id/task；POST /api/confirms/:id/(answer|verify|keep|continue)
- GET /api/holds；GET /api/hold/:id；POST /api/hold/:id/(answer|resume|cancel)

**发布—版本计划 release / product-release（16）**

- GET /api/release/state；GET /api/release/targets；POST /api/release/run；POST /api/release/run/save；GET /api/release/run/:runId
- POST /api/release/run/precheck；POST /api/release/run/start；POST /api/release/run/retry；POST /api/release/run/cancel；POST /api/release/run/refresh
- POST /api/release/sku
- GET /api/product-release/state；POST /api/product-release/config；POST /api/product-release/from-build
- GET /api/product-release/run/:runId；GET /api/product-release/run/:runId/:action

**发布—构建 / 版本 / 文档 build（34）**

- GET /api/build/state；GET /api/build/candidates；GET /api/build/branches；GET /api/build/branch-log
- POST /api/build/version；POST /api/build/version/save；POST /api/build/version/items；POST /api/build/version/merge；POST /api/build/version/delete
- POST /api/build/version/beta/push；POST /api/build/version/beta/rebuild；POST /api/build/version/beta/info；POST /api/build/version/beta/complete；POST /api/build/version/beta/fix-capabilities
- POST /api/build/version/storefront/run；POST /api/build/sync；POST /api/build/push
- GET /api/build/publish-plan；GET /api/build/docs；GET /api/build/doc-licenses
- POST /api/build/docs/langs；POST /api/build/docs/custom；POST /api/build/docs/review；POST /api/build/docs/save；POST /api/build/docs/commit；POST /api/build/docs/merge；POST /api/build/docs/open-ide
- POST /api/build/docs-summary/start；GET /api/build/docs-summary/current；POST /api/build/docs-summary/abort
- POST /api/build/docs-translate/start；GET /api/build/docs-translate/current；POST /api/build/docs-translate/abort
- POST /api/build/docs-proofread/start；GET /api/build/docs-proofread/current；POST /api/build/docs-check/decision
- POST /api/build/release/push；POST /api/build/release/site-scan

**值班 oncall / 讨论单（18）**

- GET /api/oncall/board；GET /api/oncall/tickets；POST /api/oncall/ticket；GET /api/oncall/ticket/:ticketId；GET /api/oncall/ticket/:ticketId/round/:n
- POST /api/oncall/ticket/:ticketId/ask；GET /api/oncall/ticket/:ticketId/attachment/:name
- POST /api/oncall/dispatch；POST /api/oncall/redispatch；GET /api/oncall/dispatch/records
- GET /api/req-disc；POST /api/req-disc/start；POST /api/req-disc/:discId/(finish|continue|quote|archive|apply)
- POST /api/discussion；GET /api/discussion/board；GET /api/discussion/:askId；GET /api/discussion/:askId/attachment/:name
- POST /api/discussion/:askId/(finish|reread|archive|resume|create-items)

**营销 marketing（33）**

- GET /api/marketing/state；GET /api/marketing/board；GET /api/marketing/growth；GET /api/marketing/growth/inputs；GET /api/marketing/effect；GET /api/marketing/import/template
- POST /api/marketing/channel；POST /api/marketing/channel/save；POST /api/marketing/experiment；POST /api/marketing/experiment/save；POST /api/marketing/experiment/copy
- POST /api/marketing/activity；POST /api/marketing/activity/save；POST /api/marketing/activity/status；POST /api/marketing/activity/correct；POST /api/marketing/activity/req
- POST /api/marketing/metric；POST /api/marketing/observation；POST /api/marketing/import/preview；POST /api/marketing/import/commit；POST /api/marketing/review
- POST /api/marketing/init；POST /api/marketing/profile；POST /api/marketing/pricing；POST /api/marketing/pricing/current
- POST /api/marketing/growth/run；GET /api/marketing/growth/run/:runId；POST /api/marketing/growth/run/edit；POST /api/marketing/growth/run/adopt；POST /api/marketing/growth/run/keep

合计约 170 条路由。所有请求均携带 ?project= 项目绑定；本清单为测试盘点用事实源，与 server.mjs 实际路由一一对应。

## 首个可执行用例：创建需求（2026-10-08 用户指定）

用例文件：`scripts/tests/reqirement/create-requirement.mjs`。使用仓库现有 `scripts/tests` 目录，并保留用户指定的 `reqirement` 拼写。

用户最新指示为不依赖 Playwright，改从 `/api/new` 进入。本轮一个成功场景，后续再添加创建失败等独立用例。该用例不覆盖 UI 控件状态。

### 初始条件

- fixture 创建独立的已初始化空看板，Fake 项目为 `/mock/project`，不使用真实工作区或用户注册表。
- 显式注入 Fake 文件系统、进程、外部网络、配置、时钟和随机值；未知调用立即失败，不使用浏览器。
- 完整加载真实服务和业务模块，由本地 HTTP 请求进入真实 `/api/new` 路由、createItem 和数据层，不能以固定成功响应替代。
- 使用 Node HTTP 请求，模拟时钟日期为 2026-10-08，聚合入口固定 Asia/Shanghai 时区；本例模拟非 Git 项目。

### 操作和断言

1. GET /api/board，断言已初始化且 items 为空。
2. POST /api/new，携带 type=req、标题、描述、空 attachments，不携带 accept。
3. 断言返回 201，id 为 REQ-20261008-001，type=requirement、status=submitted、owner=null，创建时间来自 Mock 时钟。
4. 只读核验 memfs 中的一条状态、创建历史及 README/design/test-cases 文档，说明正文包含输入描述。
5. 再两次 GET /api/board，断言返回同一条需求且状态和标题一致；只有一次创建请求。
6. 核验无未声明的环境调用，finally 清理本地服务、时钟、监听和内存文件系统。

### 当前前置条件

条目仍为 submitted。本轮按 REQ-20261008-001 的特性分支源码免锁例外创建测试，不改状态、不 claim、不 report 或执行开发收口提交。

现有 run-all.mjs 只发现 scripts/tests 根下的 .test.mjs；已增加 scripts/tests/action.test.mjs 聚合入口：自动发现子目录用例文件（utils.mjs 除外），逐个经 --experimental-vm-modules 子进程并锁定 Asia/Shanghai 时区执行，结束时汇总跨文件用例统计。正常用例通过；故障注入核验成功断言会识别真实的 500 写入失败。全量回归结果在执行结束后补充。

## 红绿证据

- 已新增 scripts/tests/action.test.mjs 聚合入口。
- 正常 API 用例通过；额外写入故障注入核验得到 500 并触发 201 断言失败，撤除故障后正常用例通过。不将已有行为基线描述为生产缺陷修复的红绿记录。
- 本轮仅创建首个 API 用例，生产分层尚未实施；条目仍 submitted，不 report、不执行开发收口提交。全量 npm test 的实际结果执行后补充。
- 本文件为测试规格，不能替代真实可执行测试与 test-report。

## 本轮验证结果（2026-10-08）

- `node scripts/tests/action.test.mjs`：通过；真实 POST /api/new、内存状态与三份文档、两次 GET /api/board 及单次创建请求断言均通过。
- 两个 Mock 实例的隔离核验：A 创建需求后 B 仍为空，双方模块、数据、时钟和服务独立；清理断言通过。
- 状态写入故障注入：真实响应为 500，成功用例的 201 断言失败；证明不会用固定成功响应或静默异常掩盖写入错误。
- 新增文件语法与 git diff --check：通过；package.json、package-lock.json 和测试代码没有 Playwright 依赖。
- `npm test`：401 个文件，394 个通过，7 个既有源码守卫文件失败。新增创建需求聚合入口在全量运行中通过。
- 7 个失败文件均在当前特性分支仍要求无锁源码写入被拦截，与 REQ-20261008-001 的已同步规则冲突；源码守卫及这些既有测试本轮未修改。已登记 [BUG-20261008-001](../../bugs/BUG-20261008-001/README.md)。
- 全量日志：`/tmp/atb-req-20261007-001-full-test.log`。

本轮完成首个 API 测试文件，不代表整体 UI 分层或需求验收完成。源码与测试改动留在工作区，未执行 report、源码提交或 push。

## 本轮验证结果：移入计划用例（2026-10-08）

- 新增 `scripts/tests/reqirement/plan-requirement.mjs` 两个用例：`planAcceptedRequirement`（移入计划端到端 + 重复移入被拒）与 `planGuardRejectsUnacceptedItem`（未接受直接置计划被拒）。
- 用例按既定规格从真实 /api/new 创建条目，经状态接口推进 accepted → planned，断言持久化状态、三条流转历史（含「人工置为已计划」备注）、两次重查一致、状态流转不产生 git 留痕提交；已计划后网页通道重复 POST planned 与未接受直接置计划均被 403 拒绝且状态不变（网页通道 boardTransitionAllowed 无同状态边，同状态幂等分支不经 HTTP 暴露，用例按真实契约断言）。
- `node scripts/tests/action.test.mjs`：3 个文件 6 个用例全部通过。
- `npm test` 全量：401 个文件，仍只有既有 7 个源码守卫文件失败（BUG-20261008-001 已登记，与本轮无关）；新增用例经聚合入口在全量中通过。全量日志：`/tmp/atb-req-20261007-001-plan-test.log`。
- 本轮仅新增测试与条目文档，条目仍 submitted，不 report、不执行开发收口提交。

## 本轮验证结果：剩余可 API 化用例（2026-10-08）

- 新增 5 个用例文件共 7 个用例：unplan-requirement.mjs（移出计划 + 重新移入）、reject-requirement.mjs（驳回接受 + 再接受）、plan-refresh.mjs（刷新恢复 API 口径）、plan-failure.mjs（写入失败反馈 / 失败重试 / 部分失败）、invalid-transition.mjs（非法入口矩阵）。
- plan-failure 的故障注入已抽取为 litenvi-node 通用层 `setFileWriteError`（目标片段集合 + 子串匹配，片段可运行中增删，零业务路径语义）；项目侧用例只组合 `failOnStatusWrite` 基础谓词传给 `failWrite`，支持「故障解除后重试」与「只对指定条目故障」两类用例构造；失败尝试在状态文件与流转历史中均无痕迹。
- 非法入口矩阵发现并固化一条口径：planned → in-progress 是状态机合法边（Agent 认领进入），但网页白名单无此边，网页通道拒绝 403——与「网页端不承担认领」的人工专属规则一致。
- 下列行为留待 View–Action 分层后的 UI 阶段，不以 API 口径虚报覆盖：在途进度、在途切换项目、轮询竞态（需可控延迟/时序的传输层或真实页面轮询）；接受入口、详情撤销、撤销竞态、确认完成取消/越过、完成与驳回完成、事件去重、双语一致（需真实控件与 DOM）；注入缺失、生命周期收口、用例隔离（属 fixture/基础设施核验）；确认完成链路还需经 CLI 认领进入 in-progress，不在网页 API 用例覆盖面内。
- `node scripts/tests/action.test.mjs`：8 个文件 13 个用例全部通过（按用户指示本轮未跑 npm test 全量）。
- 本轮仅新增测试与条目文档，条目仍 submitted，不 report、不执行开发收口提交。
