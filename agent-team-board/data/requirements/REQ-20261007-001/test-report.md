# 测试报告 — REQ-20261007-001

- 日期：2026-10-13
- 工作区：codex/tdd-mock
- 范围：web 根业务迁入 action、TDD 补测与语义保留；完成全部高、中优先级清单及 app.js 业务规则与编排收敛
- 类型：特性分支验证记录，不替代 atb report 或人工验收

## 最终结果

- 最新 `npm test`：**406 个测试文件，失败 0，无重试**（成功与失败零真实请求约束补强后）。
- action 聚合：**83 个文件、360 个场景，全部通过**。其中 38 个 actionFixture 文件成功路径已全部改为真实 server/core 结果。
- litenvi-node：**四个测试文件全部通过**，服务器/HTTP/进程 12 个场景与网络封锁三例均通过。
- 累计新增/移植：26 个 action 文件、106 个场景；本次四模块补充四个文件、14 个场景。其中 app.js 两轮共新增九个文件、49 个场景，本次残留复核新增三个文件、19 个场景。
- 原断言保留：前轮 119 条完整迁移断言继续通过检查；本轮文件缓存刷新 S2 的九条业务断言逐条比对一致，合计 **128 条**。新增保留校验后，最新单号入口定向再次通过。
- `git diff --check`：通过。

运行时：Node.js 24.19.0。最新全量日志：`/tmp/atb-no-network-full.log`。最终 action 聚合日志：`/tmp/atb-action-network-green.log`；库测试日志：`/tmp/litenvi-no-network-full.log`。单号入口：`scripts/tests/action-completion-req-20261007-001.test.mjs` 与 `scripts/tests/app-business-boundary-req-20261007-001.test.mjs`，检查 View/action 边界及文件刷新原断言保留。全量后再定向核验最终职责边界、文件分类接线及停止按钮确认接线通过。

此前基础迁移阶段为 399 个根测试文件、57 个 action 文件/254 个场景；高、中事项完成阶段为 400 个根文件、69 个 action 文件/293 个场景。前次 app.js 收敛为 401 个根文件、75 个 action 文件/323 个场景。最新结果包含残留复核与 View 转发清理阶段。

## 修改与验证

完成任务重试/续接/重建、提示词和会话打开编排，挂起决策和确认保持/续跑，设置读取/保存及多数据源加载，发布按钮请求串联，文件层栈/缓存/读取/恢复，条目详情与文档读取，启动和模块快照恢复，业务草稿输入，以及构建 View.render 中的读取和计时器副作用。

新增 files 域接入生产桥，banner 保留浏览器兼容入口。View 继续负责 DOM、标注/渲染缓存、富文本、焦点、滚动、布局与事件；服务端、CLI、Electron 原分层保留。没有新增依赖或改动用户可见文案。

新增 app action 持有应用级项目/搜索/导航、侧拉生命周期、任务/执行/设置、模型验证、确认归属和截图草稿编排；View 读取展示模型组装 HTML，保留 DOM、事件和浏览器适配。未拆分新 View 文件，清理 View 中不再生效的重复业务常量与忙态。

实施清单、入口及细项测试见 [action-completion.md](./action-completion.md)。前轮迁移来源及原断言记录见 [action-test-migration.md](./action-test-migration.md)。

## TDD 与语义核对

- 单号边界入口先跑红，随后各域独立用例因对应工厂/方法缺失跑红，再迁移和实现至绿。原行为移植作为回归基线，不虚称每一项都是生产缺陷修复。
- 最后复核新增两个可复现失败：旧项目提示词在切换后仍复制，设置保存结果失效后忙态滞留。修复项目/模型身份判断和保存操作 token 后通过；旧操作不能覆盖新模型或释放新操作的忙态。
- 文件刷新旧 S2 不再截取 View 源码，改调用完整 files action；原缓存输入、成功/失败响应及九条业务断言保留。原始来源、表达式和基线哈希保存于 `scripts/tests/lib/action-completion-preservation.json`。
- 编辑成功后的详情刷新通过真实 GET 计数，移除 refreshDrawer 业务替身；会话入口沙箱补齐浏览器能力后调用实际 action，原导航、复制、空态、顺序和防重复断言保留。
- 旧静态用例调整到实际 action 与 View 回调的位置，仍检查文档标注/缓存/许可提示顺序、搜索焦点、进度、危险确认、文案与失效回落。工厂内外同名方法的检查明确限定工厂，避免误取 API 透传函数。

## app.js TDD 证据与语义保留

- 规则、输入、展示与边界先红：`/tmp/atb-app-business-red.log`、`/tmp/atb-app-rules-red.log`、`/tmp/atb-app-presentation-red.log`、`/tmp/atb-app-input-red.log`；对应 action 实现后转绿。
- 常量装配先红：`/tmp/atb-app-component-red.log`，纠正防抖常量被装配成函数的问题；假时钟验证 249ms 不执行、250ms 执行，Enter 清除旧定时器。
- 最终补测先红：`/tmp/atb-app-boundary-model-red.log`、`/tmp/atb-app-config-red.log`、`/tmp/atb-app-navigation-red.log`；将任务启动、执行资格、配置默认值、导航与模块恢复移入 action 后转绿。
- 职责审计先红：`/tmp/atb-app-boundary-final-red.log` 与 `/tmp/atb-app-unused-rules-red.log`，将 View 残留资格/默认值及重复业务定义清理后通过。
- 旧混合用例以真实看板队列代替 plannedQueue 业务替身；停止按钮接线与二次确认分别验证；文档搜索保持先等待打开抽屉，再定位对应文档；文档右键资格与菜单 DOM 检查分层；原候选统计、按钮启用/禁用、文案、日志与失败要求保持。
- 新增业务行为覆盖搜索∩状态档、项目切换后丢弃迟到结果、验证单飞和草稿绑定、零次重试、确认归属排除已入库文件、时间线倒序不改源、模型继承/目录未知、文档就绪门槛，以及模块恢复/发布读取顺序。

## 残留规则复核结果（2026-10-12 继续）

本轮复核发现上一轮边界仍有漏项；没有以「全量通过」代替职责检查。任务设置布尔/默认值、业务状态默认值、分析/决策答复规则、输入去空白、发布上下文、筛选/排序流程、业务按钮/分页资格、完善徽标回退、防抖默认值和新建/关闭生命周期已迁入对应 action。View 采集原始 DOM 输入并显示 action 的模型，焦点、HTML、组件开合和浏览器适配保持原职责。

新增 `app-residual-completion.mjs` 11 个场景、`input-rule-completion.mjs` 六个场景、`settings-residual-completion.mjs` 两个场景。完整生产 ESM 与真实领域 action 参与执行；只替换 HTTP、时钟、存储和 UI 能力边界。

先红证据：`/tmp/atb-app-residual-red.log`、`/tmp/atb-app-input-rule-red.log`、`/tmp/atb-app-settings-residual-red.log`、`/tmp/atb-app-residual-boundary-red.log`。补充默认防抖、创建编排、分页/重试目标、搜索去空白、完善徽标与面板生命周期的先红证据分别为 debounce-default、create-flow、pagination、query、refine-badge、panel-flow 日志；实现后全部转绿。

旧混合 UI 用例保留其按钮、顺序、请求、文案、空态、失败、焦点和幂等断言。业务输入以真实看板条目和完整生产桥执行；函数定位明确区分实际 View 与 action 工厂。原搜索序号检查进一步限定为 action 初始化、递增与迟到丢弃；完善三态及未知状态回退保留原 label/class/hint。前轮完整迁移的 119 条原断言及文件缓存九条原断言继续通过登记校验。

最终全量基于修正后的实现与夹具：`/tmp/atb-app-residual-final-frozen.log`，401 个根文件、失败 0、无重试；action 78 个文件/342 个场景全部通过。边界入口、语法检查与 `git diff --check` 均通过。没有新增依赖、拆分 View 或改变用户可见文案。

## 覆盖与收尾

独立 action 夹具加载完整生产 ESM，只替换 HTTP、时钟、存储和 View 输入/展示能力；未替换被测业务方法。已有真实服务端、内存服务穿透、CLI、守卫和 VM UI 用例继续执行。脚本化 HTTP 与模拟 DOM 场景不宣称真实浏览器端到端或视觉验收。

条目状态经只读核对仍为 submitted，owner=null。按特性分支源码免锁例外实施；未 claim、未 atb report、未手工提交、未推送，未变更人工专属状态。源码、测试及条目文档留在工作区供审查；原有无关图片、品牌素材和 .trae 文件保留。

## View 转发与统一装配清理最终验证（2026-10-12）

- `app.js`：5890 → 4404 行，减少 1486 行（约 25.2%）；移除 162 个转发/装配声明和 384 行失效注释。保留 HTML、DOM、事件及浏览器输入/显示适配，未拆分 View 文件。
- `actions/application.mjs` 统一装配实际业务域，带闭包状态的工厂保留稳定实例；轮询详情刷新显式连接 item action。新增单号边界检查和四个装配行为场景。
- TDD 先红：`/tmp/atb-view-glue-red.log`、`/tmp/atb-application-red.log`、`/tmp/atb-application-poll-red.log`；实现后通过。共享状态初始化为回归验证，不计为额外先红证据。
- 旧 UI 夹具改为实际 action 与 HTTP/DOM 环境边界，不重建业务逻辑或恢复生产 View 中转函数。原请求、反馈、取消、资格、失败、焦点、迟到隔离、缓存与状态断言保留；119 + 9 条登记断言校验通过。
- 首轮全量发现九个旧夹具/静态检查文件仍依赖 View 中原位置；修正真实所有者及 HTTP 读取后，九个文件定向全部通过，再执行最终全量。
- 最终 `npm test`：**402 个根测试文件，失败 0**。action 聚合：**79 个文件、346 个场景全部通过**。日志 `/tmp/atb-view-glue-full-frozen.log`。
- `bug-leak-residue-20260914-013.test.mjs` 的端口选择测试首跑失败、按项目既有重试机制通过，最终全量记一项瞬时重试；不宣称无重试。
- TypeScript 静态作用域检查：所有 action 模块未定义名称数为 0（仅名称解析检查，不宣称完整类型检查通过）。`git diff --check` 通过。

条目仍为 submitted、owner=null；特性分支工作区保留源码、测试和条目文档，未改变人工状态、未 report、未手工提交或推送。无关素材与已有工作区差异保留。

## action 用例注释规范修复（2026-10-12）

用户指出 `app-boundary-completion.mjs` 及同批用例缺少规范注释。本次为同批 22 个 action 测试文件、92 个场景补齐中文「场景 / 输入 / 预期 / 单号」说明，并在文件头注明隔离夹具边界及直接运行命令。每例说明根据实际输入和断言编写，不把未断言的行为计为覆盖。

本次仅增加测试注释，没有新增测试场景或修改生产代码、测试函数、输入数据和断言。修改前后以 TypeScript AST 检查：注释字段完整，忽略注释后的语法树及字面量完全一致。原 119 + 9 条语义保留断言仍通过。

- action 聚合：79 个文件、346 个场景，全部通过，日志 `/tmp/atb-comment-action.log`。
- 最新 `npm test`：402 个测试文件，失败 0，无重试，日志 `/tmp/atb-test-comments-full.log`。
- `git diff --check`：通过。

变更继续留在特性分支工作区，未改条目状态、未提交或推送。

## build / release / doc-view / commands 最终验证（2026-10-12）

本次按用户指定迁移四个 View 的业务初始状态、资格/展示模型和业务编排，保持 HTML、DOM、事件、焦点、滚动、Git 图渲染适配与浏览器手势行为。使用现有 build、release、items、commands action，不拆分 View、不新增依赖、不改后端和中英文文案。

- 构建：删除/锁定、翻译/提交门槛、审核回退和计数、合并祖先分类与去重、未保存编辑保护、协议/审查/编辑/发布生命周期、复制与会话打开编排。打开发布页的返回值等待真实读取完成。
- 发布：各目标预检就绪、输入归一、默认值和取消层级；空白输出目录仍为 dist，平台/架构选择保留原值。Apple 空阶段的 every 语义保持原口径，未借重构改业务规则。
- 文档：相对演示/附件资格、旧服务预检分类与网络异常回退；同步占位标签、导航和灯箱继续为浏览器适配。
- 命令：切换参数重置、搜索、输入、执行资格、历史输出及初始状态。

### TDD 与语义保留

根边界先红 `/tmp/atb-four-boundary-red.log`；模型/状态初始值先红 `/tmp/atb-four-model-red.log`、`/tmp/atb-four-default-red.log`；构建会话单飞和合并分类先红 `/tmp/atb-four-session-red.log`、`/tmp/atb-four-scope-red.log`，实现后转绿。用例语法错误不计为有效红灯证据。

两项迁移语义细节分别通过有效回归失败验证：

1. 程序化打开发布页在真实仓库/版本页上下文中，调用生命周期协调启动读取后会提前结束返回值，导致 await 后仍为 loading。`/tmp/atb-four-release-await-red.log` 重现；将该入口的首次显示与其等待的读取保持同一编排后，`/tmp/atb-four-release-await-green.log` 通过。
2. 表单去空白后输出目录仍需回落 dist；`/tmp/atb-four-form-normalization-red.log` 重现空串不等于 dist，修正后 green 日志通过，并断言架构下拉原值不被额外归一。

旧 UI 用例不恢复 View 业务实现；完整真实领域工厂处理业务，HTTP 与 UI 能力作为环境边界。原业务替身计数改为实际读取/写入、实际决断对象与 DOM 摘除结果；静态检查明确实际函数所有者，避免全文件第一个签名或同名函数误匹配。协议选择前仍零写入和零总结启动，同时验证一次真实目录预读。原轻量关闭、迟到丢弃、未保存保护、失败保留、默认/其他语言审查、祖先分类、危险确认和用户文案要求保留。

### 最终结果

- 新增四个 action 文件、14 个场景；每例均有中文场景、输入、预期和单号说明。新增一个根边界入口。
- 最终 `npm test`：**403 个根测试文件，失败 0，无重试**。日志 `/tmp/atb-four-full-final.log`。
- action 聚合：**83 个文件、360 个场景，全部通过**。其中 38 个 actionFixture 文件成功路径已全部改为真实 server/core 结果。
- litenvi-node：**四个测试文件全部通过**，服务器/HTTP/进程 12 个场景与网络封锁三例均通过。
- 原完整迁移 119 条断言 + 文件缓存九条断言继续通过保留校验。
- 全部 action 模块静态名称解析：未定义名称数为 0；这是作用域检查，不宣称完整类型检查。`git diff --check` 通过。

工作区仍为 codex/tdd-mock；条目只读核对为 submitted、owner=null，按特性分支源码免锁例外实施，未改人工状态、未 report、未手工提交或推送。无关品牌素材与既有差异保留。

## doc-link 演示分类失败修复（2026-10-12）

引入来源：REQ-20261007-001 的 action 夹具与演示链接迁移。之前仅在 Node 24 验证，未覆盖 Node 17 缺少原生 Headers 的分支。用户报告 demoClassificationAndFailureFallback 失败后，在本机 Node 17.8.0 重现 `true !== false`；Node 24.19.0 同例通过。

根因：HeadersShim 只有对象构造，没有 get()。演示预检读取 content-type 时抛 TypeError，生产 action 的网络异常回退捕获该错误并返回 navigate=true，导致未知接口 JSON 旧服务响应被误分类。

修复：测试夹具替身增加大小写不敏感 get()，缺失头返回 null，并保留对象展开能力。生产 action、原用例及其断言不变。新增 action-headers-req-20261007-001.test.mjs，在子进程主动删除原生 Headers，验证响应头契约与实际演示分类；较新 Node 的全量也会覆盖该兼容分支。

- 有效先红：原用例 Node 17 日志 `/tmp/atb-doc-link-node-red.log`；强制缺少 Headers 的回归日志 `/tmp/atb-doc-headers-red.log`，明确为 headers.get 不存在。
- 原 doc-link 两例及新增兼容回归在 Node 17.8.0、Node 24.19.0 均通过。
- 最终 Node 24 `npm test`：**404 个文件，失败 0，无重试**，日志 `/tmp/atb-doc-headers-full.log`。action 聚合仍为 83 个文件、360 个场景，全部通过。
- `git diff --check` 通过；既有用户对测试失败名称输出的修改保留。变更留在特性分支工作区，未变更人工状态、提交或推送。


## 服务器模式统一装配最终验证（2026-10-12）

通用 VM、fetch/HTTP、Headers、时钟、存储与故障能力统一在相邻 litenvi-node 仓库实现。主入口不监听即失败；不提供无服务器模式、固定成功回包或业务函数替换。ATB 夹具仅负责项目初始文件、完整模块与 View 回调装配。

38 个既有 actionFixture 文件保留原场景数量，改用真实版本/讨论/条目/批次/营销档案及实际 API。固定编号、成功结果、提示词和指纹改为合法实际输入与真实返回值精确比对；请求、项目归属、同一文本、单飞、取消、迟到隔离、保稿、部分成功和重试语义保留。原迁移 119 条断言与文件缓存九条断言逐条保留检查通过。

实际核心验证包括：真实创建在延迟交付前已经持久化；写入失败返回 500、保留表单、故障解除后再创建成功；讨论第二项写入失败不影响第一项，重试仅提交失败项；分析确认由真实领取/挂起进入原运行 interrupted 续跑队列；营销实际修订冲突返回 409，观察不同值无理由被真实规则拒绝，补理由后 revision 从 1 升为 2；CLI 在隔离子 VM 执行真实源码和参数，读取实际退出码与输出。

HTTP 故障覆盖请求前/响应后、方法/路径/查询参数、延迟、断连、传输错误、400–599、once、移除恢复、AbortSignal 与 dispose。账本同时保留 serverResponse 和交付 response。Headers 读取真实条目并保留既有 MIME 字段；缺宿主 Headers 和旧界面省略头的兼容回归通过。

TDD 证据：`/tmp/atb-server-http-red.log`（六项接口缺失先红）、`/tmp/litenvi-query-storage-red.log`（传输异常与响应头两项先红）、`/tmp/atb-headers-server-red.log`（真实 MIME 元数据先红）。原用例环境迁移作为回归验证，不计为额外生产缺陷红绿。新增单号入口 `server-action-fixture-req-20261007-001.test.mjs` 检查薄装配、真实创建、延迟和持久化故障重试。

最终全量：Node.js 24.19.0 执行 `npm test`，405 文件失败 0、无重试；全量后对真实账本加强断言完成定向复核，并重新运行全部 83 个 action 文件/360 个场景。litenvi-node 三个测试文件全部通过，包含 12 个新增环境回归。两仓库 `git diff --check` 通过。

内存 Git、工具链、HTTP 流和浏览器组件属于环境隔离，不宣称真实网络/浏览器/平台验收。ATB 工作区为 codex/tdd-mock，相邻 litenvi-node 为 main；两个仓库修改均留在工作区。REQ-20261007-001 只读核验仍 submitted、owner=null；未认领、未 report、未手工提交、未推送、未变更人工状态。


## 成功与失败全部通过 mock 控制（2026-10-13）

按照用户补充约束，action 测试不会产生真实网络请求，失败路径也不会借原生请求制造错误。完整 server/core 在 mock 世界执行，HTTP 交互使用内存流；listen 仅建立内存状态，不绑定实际端口。

通用禁止发网能力在 litenvi-node/network-guard.cjs。action 聚合为每个子进程强制预加载；两个共享装配助手导入同一模块，单独执行也受约束。原生 fetch、HTTP/HTTPS request/get、TCP 连接与监听在入口被 mock 拒绝；ESM 具名导出同步封锁。捕获错误也无法吞掉违规，退出仍失败；每个 action 文件必须提供零原生入口尝试的审计记录。普通 VM 环境装配保持宿主函数不变，封锁只在专用测试进程启用。

单号用例覆盖内存 mock 成功 201、文件写入故障 500、HTTP 故障 503、断连、虚拟超时及恢复。负向验证九类原生入口：全部 mock 拦截、不发网，调用方捕获全部错误后退出仍为 1。库补充三例验证正常/失败零网络、ESM 与捕获错误不可绕过、普通装配不污染宿主。

TDD：新增单号入口先红，证据 `/tmp/atb-network-mock-red.log`（网络 mock 模块未实现）；实现并接入入口后通过。全量结果：Node.js 24.19.0，406 文件失败 0、无重试；83 个 action 文件/360 场景全部通过，每个文件原生网络入口尝试为零。litenvi-node 四个测试文件全部通过。119 + 9 条历史断言保留校验与两仓库 diff 检查通过。

本轮没有修改 action 业务规则、没有使用无服务器模式、没有重新引入成功回包脚本。源码和测试改动留在两个工作区，未提交、未推送；未变更看板人工状态。
