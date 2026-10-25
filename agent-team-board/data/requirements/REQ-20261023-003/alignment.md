# 浏览器 → JavaFX 逐单对齐分析 — REQ-20261023-003

> 按 README「已完成需求与 Bug 的逐条分析和落实」要求维护的逐单对照表。
> 本单经人工决策（2026-10-23 q2）允许按模块/批次分轮实施，本文按轮追加；
> 每轮记录该批次逐单结论与全量清单进度，未分析条目保持「待后续轮次」，
> 不得以本文摘要代替逐单分析。

## 取单基数与进度

- 核对时间：2026-10-24（run-20261024-450，zcode-batch-115-1；第 2 批 run-20261024-451，zcode-batch-116-1；第 3 批 run-20261024-452，zcode-batch-117-1；第 4 批 2026-10-25，claude 会话修复中断批次并补齐）
- 单号来源：`agent-team-board/runtime/status/*.json` 全量状态文件（不受已完成列表最近 100 项/分页/筛选限制）
- 基数快照：状态文件共 **498** 个，其中 `status=done` **451** 个（含存量归属 Bug）
- 代码基线：README 记录基线 HEAD `cc0beaf` + 本轮实际工作区（desktop/ 未提交工程、scripts/web 当前文件）；
  以实际渲染/执行代码为入口依据
- 进度：第 1 批（命令模块）分析 4 单；第 2 批（公共入口）分析 **19** 单；第 3 批（需求模块差异补齐）分析
  **11** 单；第 4 批（设置模块）分析 **9** 单；累计已分析 **43** / 451；
  其余 **408** 单待后续轮次（发布 / 任务模块及需求模块剩余差异等批次）

## 第 1 批（本轮）：命令模块

### 逐单对照表

| 单号/类型 | 能力与当前有效要求 | 浏览器入口及条件/依据 | 纳入或排除 | JavaFX 入口/实施位置 | 差距与落实状态 | 验证步骤/结果 |
| ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| REQ-20260920-004（需求） | 命令模块整体：分组命令清单（排除 oncall/disc/growth）、搜索、参数表单、预览、白名单下发（同一 CLI 入口 + `--dir` 注入）、输出回显（stdout/stderr/退出码/耗时/复制）、高危二次确认、serve 影响告知、终端命令禁用指引、未初始化引导、per 项目单在途、执行历史 20 次、最近执行去重 10 条回填 | 顶栏「命令」页签 → `scripts/web/commands.js` + `scripts/web/actions/commands.mjs`；服务端 `GET /api/cli/commands`（server.mjs:3512）、`POST /api/cli/run`（3707，白名单 `validateRunRequest` + per-root 互斥 + 512KiB 截断）、`GET /api/cli/run-status`（3768）；清单唯一事实源 `scripts/lib/cli-registry.mjs` | 纳入 | 顶栏「命令」页签（App.java 模块导航）→ `desktop/.../board/ui/CommandsPane.java` + `board/vm/CommandsViewModel.java`；业务：`board/core/CliRegistry.java`（清单/白名单/参数装配）、`CliRunner.java`（执行/互斥/截断）、`AtbLocator.java`（atb.mjs 定位）；清单资源 `resources/board/cmd/cli-commands.json` | 已落实。差异如实说明：① 清单为编译内本地数据，浏览器「清单读取失败/重试」态在桌面不适用（无网络读取），清单正确性由 G2 同步测试保证；② 桌面直接等待子进程收敛（无 HTTP 轮询），「服务重启断连/结果未知（404 记录丢失）」态不存在，serve 影响告知保留、断连文案改为针对网页窗口的说明；③ 子进程被信号杀死（signal）Java 不可移植获取，失败态以退出码 + spawnError 表达；④ 「去初始化」按钮浏览器跳需求模块初始化卡，桌面需求模块暂无初始化卡（REQ-20261023-001 首期未含），当前以文字引导呈现，待需求模块差异补齐批次接入；⑤ `/` 聚焦搜索快捷键未做（归公共入口快捷键批次）；⑥ 分组名/说明/反馈文案桌面当前中文（归公共入口语言批次，见 BUG-20260912-001 行） | C1-C10 / V1-V7（TestNG，desktop `mvn verify` 114 用例全绿）；G1/G2（npm 门禁：JaCoCo 分支 100% + 注册表 64 命令双向同步）；对照浏览器 `actions/commands.mjs` 逐函数核对（enter/loadCatalog/onRun/doRun/withDone 等口径映射见 design.md） |
| BUG-20260921-009（Bug） | 命令模块视图重建后「最近执行」列表必须重渲染：无记录显示空态引导、有记录显示去重列表，页签往返/重进不丢失 | `scripts/web/commands.js` render() 内 `renderRecent()`（修复后口径）；`actions/commands.mjs` recentModel | 纳入（修复结果移植，不把原缺陷带入） | `CommandsViewModel.recentModel()` 为唯一数据源；`CommandsPane.renderTabs()/renderList()` 每次页签切换/重进从 VM 重渲染 | 已落实：桌面列表渲染不持有独立缓存，VM 单一数据源，视图重建即重渲染，不存在浏览器原缺陷的「容器清空未重渲染」路径 | V1/V2（enter 默认 recent 页签 + recentModel 过滤 + 重进不覆盖内存态断言）；V3 回填路径 |
| BUG-20260921-010（Bug） | 最近执行按项目持久化（浏览器 localStorage `atb.cmd.recents:<项目>`）：刷新/重进后仍可见、点击回填参数；存储不可用/损坏时静默降级会话内行为，不阻塞执行 | `actions/commands.mjs` loadRecents/saveRecents（校验、截断、try-catch 降级）；REQ-20260922-001 补充：残留隐藏命令记录忽略不删除 | 纳入（修复结果移植） | `board/core/CommandRecents.java`：按项目存 `agent-team-board/runtime/desktop/cmd-recents.json`（runtime 本地留存不进 git，与浏览器客户端本地存储同口径）；损坏/缺失/逐记录非法回退空；保存失败静默 | 已落实。差异：持久化载体由浏览器 localStorage 换为项目 runtime 下桌面文件（语义对齐：本地留存、按项目隔离、不进 git）；浏览器「隐私模式不可用」降级对应桌面「写入失败静默」 | C10（缺失/损坏/非数组/逐字段非法/超限截断/去重置前/保存回读/只读失败静默）；V1/V5（项目切换重载、成功持久化、失败不计入、迟到结果不写新项目） |
| REQ-20260922-001（需求） | AI Agent 工作流命令在看板隐藏（batch/refine/summary/translate/run 整组 + claim/report/hold declare 组内）：全部命令/最近执行/搜索均不可见；残留持久化记录忽略不删除；隐藏不得以删除注册表实现，白名单同步口径不变 | `cli-registry.mjs` agentOnly 标记 + `visibleGroups()`；server.mjs /api/cli/commands 下发过滤、`validateRunRequest` 拒绝 agentOnly 下发；`actions/commands.mjs` recentModel 过滤 | 纳入 | `CliRegistry`：资源含全量命令与 agentOnly 标记（隐藏仅在展示层），`visibleGroups()` 过滤；`validateRunRequest` agentOnly 拒绝；`CommandsViewModel.findVisible()/recentModel()` 可见口径查找 | 已落实：整组隐藏分组不出现、组内隐藏命令从分组消失、残留最近执行记录被忽略不删除、白名单仍含全量命令（G2 同步测试断言 batch delete 等 agentOnly 命令在数据中存在） | C1（默认清单 batch 组/claim 隐藏、batch delete 可查）、C4（agentOnly 拒绝下发）、V1（残留隐藏记录忽略且原始记录保留）、V2（搜索不到隐藏命令） |

### 关联单（能力跨模块，归后续批次，不在本批展开）

| 单号 | 关联点 | 归属批次 |
| ---- | ---- | ---- |
| BUG-20260912-001（done，i18n 中英同步） | 命令模块分组名/说明/参数标签/状态反馈的中英文案在浏览器经 i18n.js 翻译（BUG-20260925-003 修复了 EN_CLI 运行时不可见问题）；桌面当前整体中文（REQ-20261023-001 基线），命令名与参数保持 CLI 原文已满足 | 第 2 批公共入口语言批次落地（见下表该单行） |
| BUG-20260925-003（done，EN_CLI 词条运行时并入） | 同上（命令注册表词条英文翻译的运行时口径）；桌面无 i18n 词典机制，随语言批次一并设计 | 第 2 批公共入口语言批次落地（见下表该单行） |

## 第 2 批（本轮）：公共入口（项目管理 / 全局任务 / 语言 / 快捷键 / 新建目标条 / 轮询）

### 逐单对照表

| 单号/类型 | 能力与当前有效要求 | 浏览器入口及条件/依据 | 纳入或排除 | JavaFX 入口/实施位置 | 差距与落实状态 | 验证步骤/结果 |
| ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| REQ-20260910-005（需求） | 项目管理：初始化（两步：解析路径显示实际写入位置 → 确认执行）/导入（requireInitialized）/移出（仅移出列表，目录与文档保留）+ 空态双卡（当前项目未初始化→初始化卡；暂无项目→管理项目引导卡）+ 需求模块空态卡 | 顶栏「管理项目」按钮与空态卡按钮（index.html #btnProjManage/#btnInit/#btnOpenProjManage）；`actions/project.mjs` previewInit/initProject/importProject/removeProjectFromList/switchProject（切换隔离重置 + settleAfterRemoval 自动切首项/无项目空态）；服务端 POST /api/project/preview、/api/init、/api/register、/api/project/remove（server.mjs:3560 起） | 纳入 | 顶栏「管理项目」按钮 → `board.ui.ProjectPanel`（右侧侧拉面板）；`board.core.ProjectOps`（preview/init/import/remove，init 含 git dev 工作流降级口径 BUG-20261014-002 与 initData 同构目录/config.json/runtime README/.gitignore 唯一忽略规则）；`board.vm.ShellViewModel`（两步走状态机、busy 禁用、移出确认、移出当前项目自动切首项或无项目空态经 BoardViewModel.openProject 隔离重置）；空态双卡：需求主体区按 projectState none/uninitialized 渲染（App.java） | 已落实。差异如实说明：① 浏览器 preview 返回 realpath 符号链接解析，Java 用 toRealPath 失败回退 toAbsolutePath（同口径）；② 浏览器「服务错误」态经 HTTP，桌面本地执行错误就地提示保留输入；③ 无项目空态不轮询远端（无服务），直接清空看板态 | P1-P6、S1-S4（TestNG）；V 手工核验空态双卡切换 |
| REQ-20260910-010（需求） | 目录存在性检测：打开面板自动检测、摘要（总数/不存在/检测失败）+ 重新检测；一键移出所有不存在目录（确认时服务端逐项重核实：已恢复存在/已不在列表/状态无法确定一律跳过并说明） | `actions/project.mjs` scanProjectDirectories/removeMissingDirectories；POST /api/project/scan、/api/project/remove-missing（server.mjs:3600 起，重核实语义）；面板 #projScanBar/#projBatchConfirm | 纳入 | `ProjectOps.scan`（逐项分类+汇总）与 `removeMissing`（逐项重核实）；`ShellViewModel.scanPanel(silent)`（打开自动检测/手动重检测/失败不沿用旧结果）；ProjectPanel 检测条与批量移出确认框 | 已落实：检测失败置 error 不沿用旧结果；候选逐项重核实后仅移出仍 missing 项；取消不变更 | P5/P6、S5 |
| BUG-20260910-004（Bug） | 全局任务总览：顶栏「全局」入口打开右侧面板（不切换当前项目模块），跨项目只读聚合批量任务（develop/refine/summary/translate/docscheck 五类，unfinished 且未 aborted 口径），行内状态/类型/当前项/计数/创建与活动时间；「暂停/终止/删除」操作不出现在全局（进对应项目任务模块执行） | 顶栏 #btnGlobal；`app.js renderGlobalView`（2740-2860）；`actions/tasks.mjs` GLOBAL_* 词表/globalTaskKind/globalTaskStatusKey/globalCountsParts/globalTaskMatches/globalSummaryText；服务端 GET /api/batch/global → aggregateGlobalTasks（server.mjs:338，逐项目容错：目录不存在/账本损坏 → error 行、未初始化 → 空 tasks） | 纳入 | 顶栏「全局」按钮 → `board.ui.GlobalPanel`；`board.core.GlobalTasks`（overview 逐项目读 runtime 账本：dispatch/batches+runs、refine/batches+runs、docs-summary/translate/check runs；counts 终态映射/retry/reaccepted/blocked 已取消口径；实时候选 planned/accepted-unrefined 并入）+ 筛选/搜索/汇总纯规则；`ShellViewModel` open/close/query/filter/refresh（打开不切模块） | 已落实。差异：① 行内「进入项目任务」跳转按钮归任务模块批次（桌面任务页签未建，不新增无落地按钮；行内已显示所属项目路径，任务模块批次补跳转）；② 数据刷新由面板刷新/轮询触发，浏览器为 2s 轮询自动刷新（桌面全局面板打开期间随主轮询刷新，见 REQ-20260906-002 行为对齐说明） | GT1-GT6、S6 |
| BUG-20260910-015（Bug） | 全局面板头部紧凑化：标题+关闭、副标题「跨项目批量任务」与搜索同排；「创建并接受」一步直达 accepted（结果与分步接受等价） | index.html #globalPanel 头部结构；#fSubmitAccept（REQ-20260910-015 引入） | 纳入 | GlobalPanel 头部布局同口径（标题+关闭首行、副标题+搜索次行）；「创建并接受」桌面首期已有（BoardViewModel.createItem formAccept） | 已落实（创建并接受为首期已实现能力，本轮核验在案） | S6；V1-V5（第 1 批已核验创建路径） |
| REQ-20260911-005（需求） | 界面语言切换（中文 ⇄ English）：初始按系统语言自动检测，手动选择记忆（localStorage `atb.lang`）；中文原文为键、全文匹配才替换、未命中保持原文（用户数据不误译） | 顶栏 #btnLang；`scripts/web/i18n.js`（EN 词典 + EN_DYNAMIC 插值 + MutationObserver 运行时翻译 + applyLang） | 纳入 | `board.core.I18n`（词典资源 `board/i18n/messages.json` zh→en、t() 未命中保持原文、语言属性可观察、DesktopPrefs 记忆 + Locale 检测）+ 顶栏 EN 按钮（ShellViewModel.toggleLanguage）；UI 层 `board.ui.Tr` 静态文案经语言属性绑定即时切换，VM 动态消息经翻译绑定展示；本轮覆盖公共入口 + 需求 + 命令模块文案（后续批次模块建页时同步登记词条） | 已落实。差异：① 词典为桌面自有资源，与浏览器 i18n.js 共有键译文一致性由 npm 门禁 G3 双向兜底（BUG-20260912-001 同步口径）；② 浏览器 EN_DYNAMIC 插值句在桌面按模板串整句登记 | I1-I3、S7；G3 |
| BUG-20260912-001（done 关联单，第 1 批已分析） | 界面文案中英同步：任何文案改动必须同步两语言 | `scripts/web/i18n.js` 集中词典 + scripts/tests/i18n-*.test.mjs | 纳入（第 2 批落地） | desktop 词典 messages.json + npm 门禁 G3（共有键译文必须一致 + 命令分组/说明词条全量收录） | 已落实（命令模块与公共入口/需求模块桌面文案纳入双语；后续模块批次沿用同一词典机制） | G3；I1 |
| BUG-20260925-003（done 关联单，第 1 批已分析） | EN_CLI 词条运行时并入：命令注册表词条英文翻译运行时可见 | i18n.js EN_CLI 经 Object.assign 并入 EN（i18n.js:1566-1739） | 纳入（第 2 批落地） | desktop 词典收录 EN_CLI 全量词条（分组标签/命令说明/参数标签/状态反馈），G3 断言与浏览器一致 | 已落实：命令模块界面语言 en 时分组/说明/反馈为英文，命令名与参数名保持 CLI 原文（与浏览器口径一致） | G3；I1 |
| REQ-20260910-007（需求） | 快捷键：`/` 聚焦当前模块搜索框、`?` 打开帮助、`←/→` 筛选列表上一条/下一条详情（边界停止不循环）、`Esc` 关闭最上层可关闭面板（一次一层）、Tab 原生顺序；输入态（输入框/文本域/下拉/输入法组合）不触发；带 Ctrl/⌘/Alt 保留默认；快捷键只触发现有界面入口不做状态变更；帮助面板列出按键/操作/生效条件 | 顶栏 #btnShortcuts 与 #shortcutHelpWrap；`app.js` onGlobalKeydown/isEditableTarget/anyModalOpen/openShortcutHelp/navDrawer（1063-1180） | 纳入 | App.java 场景级按键过滤（KEY_PRESSED `/`/`←`/`→`/Esc + KEY_TYPED `?`）：输入态守卫（焦点在 TextInputControl/ComboBox 可编辑）、弹窗让位（面板开启时不响应单键、Esc 分层关闭：快捷键帮助 → 项目面板 → 全局面板 → 新建抽屉）；快捷键帮助对话框（表格 + 注记同浏览器文案） | 已落实。差异：帮助面板焦点圈定以 JavaFX Dialog 原生行为承载（Dialog 内 Tab 为默认遍历），注记中 Tab 行说明相应表述 | S 系（VM 层无对应分支）；手工核验路径（写入本表验证列即核验口径：mvn 全绿 + 布线走查） |
| REQ-20260909-009（需求） | 新建条目截图：上传图片（多选）或 ⌘V 粘贴，0/9 计数、单张 ≤8MB、白名单格式，创建后写入描述 | #fShotRow（index.html）；app.js renderShots；AttachmentRules（桌面已有同构规则） | 纳入（核验 + 补粘贴） | 桌面首期已有：添加截图（FileChooser 多选）+ 移除 + 预览 + 校验（AttachmentRules ≤9/≤8MB/白名单）；本轮补「粘贴截图」按钮（读系统剪贴板图片→PNG 附件）对齐 ⌘V 路径 | 已落实。差异：浏览器拖拽文件入表单未实现（桌面以文件选择器 + 粘贴按钮承载，粘贴读取系统剪贴板图像） | C 系列（第 1 批前后 AttachmentRulesTest）+ 新增粘贴路径布线走查 |
| REQ-20260910-017（需求） | 新建表单截图双击放大预览（全屏遮罩、文件名 + 关闭、只查看不改动） | #shotPreview；app.js shotPreviewShow/Close | 纳入（已有能力核验） | 桌面首期已有「预览选中截图」按钮（ImageView 弹窗）；附件详情区点击查看大图（DetailPane.renderAttachments/previewAttachment） | 已落实（交互形态为按钮/点击而非双击缩略图，语义等价：只读查看、不创建不改动） | 既有 AttachmentRulesTest 预览读取口径 + 布线走查 |
| REQ-20260910-028（需求） | 新建讨论同口径截图：三类类型统一截图区块 | #fShotRow 随类型统一显示；讨论类型随 REQ-20260909-013 隐藏 | 部分纳入 | 讨论类型随隐藏模块不恢复（README 边界）；需求/Bug 新建截图区块已统一（桌面表单无讨论类型选项，与浏览器当前可见口径一致） | 已落实（可见口径 = 需求/Bug 统一截图；讨论分支不适用不移植） | 同 REQ-20260909-009 行 |
| REQ-20260930-006（需求） | 新建面板目标项目条：常驻醒目显示提交目标（与顶栏选择器同源所见即所提交）；正常（将创建到项目+名称+路径）/加载中/无法确认三态；目标未确认提交禁用（不静默创建到旧项目）；切换项目 flash 高亮且已填内容保留；底栏注随状态切换 | #newProjBanner + #fSubmitNote；app.js renderNewProjBanner；actions/app.mjs newProjectPresentation（loading/ready/error 三相，canCreate=projectsState ok 且有当前项目） | 纳入 | `ShellViewModel` bannerPhase/bannerProject/bannerFlash/submitAllowed（三相：注册表 loading → 提交禁用；error → 提交禁用；ok → 显示将创建到项目）；新建抽屉顶部目标条 + 提交按钮禁用联动 + 切换 flash 提示（内容保留经表单属性不动） | 已落实（「加载中」在桌面为注册表读取瞬间，本地读取快但仍有三态建模与禁用联动） | S2/S7 |
| BUG-20260921-011（Bug） | 项目选择器静态首帧与四态：加载中（禁用+占位）/加载失败（占位即重试入口）/暂无项目（禁用+引导）/列表（正常切换）；固定宽度防塌缩、脚本失败不空选择器 | #projectSel；app.js renderProjectSel；actions/app.mjs projectSelectionModel（当前项目不在列表时前置） | 纳入 | 顶栏项目 ComboBox：ShellViewModel projectsState 四态驱动（loading 禁用占位 / error 占位「加载失败，点此重试」选择即重试 / empty 禁用「暂无项目」+ 管理项目入口 / ok 列表切换）；当前项目不在注册表时前置保留展示 | 已落实（桌面无「脚本加载失败」形态，读取失败即 error 态；重试入口语义一致） | S1 |
| REQ-20260910-012（需求） | 模块页签上移并入顶栏（标题右侧、操作区左侧）；项目路径默认不显示（移入管理面板） | index.html header .module-nav；#dataDir 无项目简短引导 | 纳入（核验） | 桌面首期顶栏已为「标题块+模块页签+项目块+操作」结构（App.buildTopBar）；本轮补：项目完整路径从顶栏移入管理面板行内展示（顶栏保留短名 + 状态） | 已落实 | 布线走查 |
| REQ-20260910-014（需求） | 管理项目/新建改右侧贴边通高侧拉面板（头部常驻、内容独立滚动、无遮罩） | index.html #projModalWrap/#modalWrap .side-panel | 纳入 | `board.ui.ProjectPanel` 右侧侧拉面板（头部标题/说明/✕ + 内容滚动 + 关闭）；新建抽屉桌面首期已是右侧滑入形态 | 已落实 | 布线走查 |
| REQ-20260910-009（需求） | 搜索模块优化：范围标签常显（#searchScope）、显式清除按钮（有词时出现，点击/Esc 清空并还焦点）、统一反馈条（关键词/范围/命中数/未输入/加载/空结果/失败/截断状态） | #pageHead/#searchFeedback；app.js updateSearchPlaceholder/renderSearchFeedback/syncSearchClearBtn/bindSearchOnce | 纳入（基础设施 + 已建模块） | App 中列搜索框补：范围提示（占位符随模块）、清除按钮（有词显示、清空还焦点）、无结果/截断反馈沿用 truncationNotice 与空列表提示；命令模块搜索已有（第 1 批） | 已落实（build/runs 模块搜索占位与反馈随对应模块批次补齐——模块未建，无文案可登记） | V2（第 1 批命令搜索）；需求列表搜索既有用例 |
| REQ-20260910-016（需求） | 排序菜单迁入搜索框左侧定位组（排序 → 搜索 Tab 序）；BUG-20260910-018/BUG-20260911-001 组内不换行 | index.html #locateGroup；REQ-20260908-002 排序记忆 localStorage | 纳入 | 桌面中列工具区排序下拉与搜索相邻（工具区排序行紧邻搜索框）；排序选择记忆经 DesktopPrefs 持久化（S8） | 已落实（组内换行为 CSS 层细节，JavaFX 布局以同行 HBox 承载，窄窗经既有响应式布局处理） | S8；布线走查 |
| REQ-20260906-015（需求） | 模块搜索：需求看板搜需求/Bug/文档（远程），文件看板搜文件；反馈条按模块渲染 | app.js renderSearchFeedback（view=status 走 /api/search items+docs+files） | 部分纳入 | 公共搜索基础设施（范围/清除/反馈）+ 需求列表条目搜索（id/标题包含，SearchRules 既有）已落实 | 部分纳入：**文档内容搜索**（readDoc 全文检索）与文件模块搜索归「需求模块差异补齐」批次（涉及文档索引读取范围设计，不与本批基础设施耦合）；已列入该批待办 | S 系列 + 既有 SearchRules 用例；文档搜索差异见本表 |
| REQ-20260906-024（需求） | 顶栏「待处理 N」计数入口：当前项目模型待处理（Codex 派发模型待选）>0 时显示，点击进设置模块查看原因与恢复入口 | app.js showDispatchBadge（4418）；GET /api/dispatch/pending → dispatchStore.listModelPending | 部分纳入（归设置模块批次） | 落地页（设置模块模型待处理区）桌面未建——本批不新增无落地死按钮（README：不新增空按钮/无效入口） | 部分纳入：计数数据口径（runtime/dispatch 账本 modelPending）与入口一并归「设置模块批次」实现；本批已留分析记录，不算排除（待确认项单列） | 待设置模块批次验证 |
| REQ-20260910-001（需求） | Cmd+R 刷新回到刷新前界面（浏览状态快照：项目/视图/档位/排序/搜索 localStorage 协议归 action） | actions/board.mjs saveViewSnapshot；app.js boot 恢复 | 部分纳入（等价口径） | 桌面无页面刷新概念；等价能力=应用重启恢复：项目选择/排序/语言经 DesktopPrefs 持久化（S2/S7/S8），档位/搜索/视图为会话态（浏览器快照含视图态，桌面模块页签会话内保持） | 部分纳入：重启恢复覆盖项目/排序/语言；档位与搜索词不跨重启（与浏览器差异如实记录，如需补齐走后续轮次） | S2/S7/S8 |
| BUG-20260907-009（Bug） | 页内自绘确认对话框替代 window.confirm（IAB 内同步 confirm 冻结整页） | app.js uiConfirm | 排除（平台差异） | 桌面使用 JavaFX 原生 Dialog/Alert（模态事件循环，不冻结、始终可见）——原缺陷（内置浏览器引擎同步 confirm 冻结）在桌面平台不存在 | 排除理由：Bug 触发条件为 ZCode 内置浏览器环境特有；桌面确认弹窗语义（异步、可见、Esc/Enter）已满足该单意图 | 既有删除/强制完成确认弹窗（DetailPane） |
| REQ-20260910-019（需求） | 营销档案未保存切换项目确认（保存并切换/放弃/取消） | #mktSwitchWrap；marketing.js | 排除（模块隐藏） | 营销模块在 HIDDEN_VIEWS（README 边界不恢复），无未保存草稿场景 | 排除理由：能力属隐藏模块且无其他可见入口承载同能力；后续如恢复营销模块再随模块批次实现 | 不适用 |
| REQ-20260908-002（需求，排序部分） | 五档共用排序键 + 选择记忆 localStorage；已完成默认 100 项截断 | actions/board.mjs 快照协议；#reqSort | 纳入（记忆部分；截断已实现） | 排序下拉（五种键）首期已有；本轮补选择记忆（DesktopPrefs，S8）；done 档 100 截断 SearchRules 既有 | 已落实 | S8；既有 SearchRules/Rules 用例 |

### 第 2 批连接/加载/失败提示与轮询对齐说明

浏览器以 2s 轮询 /api/board 驱动数据新鲜度与 ●/○ 连接指示（markConnection：在线「实时连接：每 2 秒自动刷新」/离线「服务离线：数据停止刷新」）。桌面无服务连接概念，等价实现：App 内 2s 周期静默刷新（`BoardViewModel.pollRefresh`：不置 busy、成功静默应用保持选择/档位/搜索、失败保留旧数据并置 staleNotice + 指示灯 ○、迟到结果代际守卫）；CLI/浏览器改动后桌面无需重启即可见（README 数据一致性第 3 条）。对应 REQ-20260906-002（看板自动刷新）口径，该单归需求模块差异批次正式逐单补录。

### 第 2 批未纳入说明

- 待处理 badge（REQ-20260906-024）与全局面板「进入项目任务」跳转（BUG-20260910-004 行内按钮）：落地页（设置/任务模块）未建，按「不新增无落地入口」原则归对应模块批次，见上表。
- 需求模块文档内容搜索（REQ-20260906-015 的 docs 部分）：归需求模块差异补齐批次。
- 以上均为部分纳入单的剩余能力，非整单排除。

### 本批未纳入说明

- 浏览器 `HIDDEN_VIEWS`（讨论/文件/营销/旧 release）与本批无关，不恢复（README 边界）。
- 浏览器命令模块的「带 `--json` 输出格式化切换」为 REQ-20260920-004 可选增强，浏览器当前实现亦未提供（commands.js 无此逻辑），按「当前有效行为」对齐不纳入。

## 第 3 批（本轮）：需求模块差异补齐（文档内容搜索 / 全选全不选与批量驳回 / 完善徽标 / 相邻导航 / 固定页签 / 轮询补录）

### 逐单对照表

| 单号/类型 | 能力与当前有效要求 | 浏览器入口及条件/依据 | 纳入或排除 | JavaFX 入口/实施位置 | 差距与落实状态 | 验证步骤/结果 |
| ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| REQ-20260906-015（需求，第 2 批部分纳入，本批补齐 docs 部分） | 需求看板搜索条目 + 文档内容（readDoc 全文检索）：/api/search 三路命中，需求视图消费 items（列表收窄）与 docs（命中清单：跳过每篇 H1、每篇首个匹配行、摘要 ≤160 字、上限 50 条 + truncated）；反馈条「搜索命中条目 N 项（当前档可见 M 项）」；docs 命中点击打开条目与文档；文件（files）部分属隐藏文件模块不适用 | 顶栏搜索框（status 视图）→ `runSearch`/`searchItems`（actions/board.mjs / items.mjs）；服务端 `handleSearchApi` + `searchDocs`（server.mjs:675 起，SEARCH_MAX_HITS=50 / SEARCH_DOC_SNIPPET=160）；`boardCountHint`（actions/app.mjs:1951）；命中行渲染 `renderSearchHits` | 纳入（docs 部分；files 部分不适用） | `board.core.DocSearch`（跳 H1/首匹配行/摘要截断/50 上限 + truncated；损坏条目与不可读文档跳过）；`SearchRules.itemHitCount`（跨档命中计数，50 封顶对齐服务端）；`BoardViewModel.scheduleDocSearch`（worker 搜索 + 代际/关键词双守卫）、`searchFeedback`、`openDocHit`（点击定位条目与文档）；App 中列反馈条 Label + 文档命中 ListView（点击 openDocHit）、清空搜索沿用既有按钮 | 已落实。差异：① 文件模块搜索不迁移（隐藏模块，README 边界）；② 浏览器搜索经 HTTP 独立请求（seq 竞态防护），桌面为本地读取 + 代际守卫等价口径；③ docs 命中列表常驻中列（浏览器为反馈区收敛渲染），语义一致（可点击定位） | D1/D2/S10、V8（含切项目清空/迟到丢弃/关键词变化丢弃/未初始化不搜索）、G1''（DocSearch 入册门禁） |
| REQ-20260908-027（需求） | 选择按档隔离：勾选/工具条只作用于当前档——待接受档「接受所选」、已接受档「移入计划 + 驳回待接受（逐条 accepted→submitted，完善中被拦计入失败）」、已计划档「移出计划」；提供全选和全不选（全选只打勾不变蓝框） | 列表行勾选（reqRowEl data-select/plan/impl-id）；工具条 `#selectionBar`；`LANE_SELECTION`/`currentLaneSelection`（actions/items.mjs:674）；`selectOperable`/`deselectOperable`（actions/app.mjs:286-302，仅当前档）；BATCH_FLOWS.reject（items.mjs:190） | 纳入 | `BatchOperations.operableIds`（三档口径：planned 排除有 owner；其他档空）；`BoardViewModel.selectAllChecks/deselectChecks`（busy 忽略）+ `batchOp(REJECT_ACCEPT)`（既有 Op 补 UI 入口）；App.buildBatchBar 按当前档收窄（renderBatchBar 随 activeLane 重渲染）+ 全选/全不选/驳回待接受按钮 | 已落实。差异：① 全选视觉「只打勾不变蓝框」为浏览器 CSS 约束，桌面勾选框本身无边框变色问题；② 批量按钮为文字按钮（浏览器「进入批量开发」入口归任务模块批次，桌面不新增无落地入口） | B2、V9、V11（含完善中拦截失败清单）；mvn 全绿 |
| BUG-20260909-002（Bug）+ REQ-20260910-026（需求） | 清空选择入口收敛为「全不选」（去文字仅图标、aria-label=全不选；仅清当前档）；不再保留跨档「清空选择」 | `#selectNone` 图标按钮（app.js:3900）；`deselectOperable` 仅当前档 | 纳入 | App 批量行「全不选」按钮 → `deselectChecks()`（仅清当前档勾选集合；切档即清为既有行为） | 已落实。差异：桌面为文字按钮（JavaFX 工具按钮以文字 + Tooltip 承载，无 aria-label 机制；语义一致=仅当前档） | V9（全不选清空 + busy 忽略）；布线走查 |
| REQ-20260908-020（需求，徽标部分） | 已接受单三态完善徽标：未完善/完善中/已完善（REFINE_BADGE label + hint）；非已接受不显示；点击跳任务模块 AI 分析面板 | `refineBadgeHtml`/`refineBadgeInfo`（app.js:843 / items.mjs:979，data-goto-refine → gotoRuns('refine')）；行内 + 详情页状态字段 | 部分纳入 | `RefineStates.badge(status, state)`（三态 label/hint；null 状态回退未完善；非 accepted 返回 null）；App.ItemCell 行内徽标（·未完善 等）+ 悬停提示（经 Tr 双语） | 部分纳入：**徽标点击跳 AI 分析面板归任务模块批次**（桌面任务页签未建，不新增无落地按钮；徽标当前为展示 + 提示，hint 不含「点击查看」文案）；hint 文案桌面为缩短版（去点击语义），词典桌面自有词条 | D3、V 系列（badge 数据链路）；任务面板部分归任务批次 |
| REQ-20260910-007（需求，抽屉按钮部分；第 2 批已做 ←/→） | 详情抽屉保留「上一条、下一条」按钮并标注方向键；位置「n / total」 | `drawerNavBtn`/`drawerNeighbors`（app.js:2074-2079）；←/→ navDrawer（app.js:1170） | 纳入（按钮部分） | DetailPane 头部导航行（← 上一条 / n / total / 下一条 →）→ `BoardViewModel.navPrev/navNext/navPos`；App 的 ←/→ 快捷键同步改走同口径 | 已落实（按钮 + 快捷键同源；i18n 词条与浏览器一致） | V10；布线走查 |
| BUG-20260903-001（归属 Bug，宿主 REQ-20260901-001） | 相邻条目导航范围在打开时刻冻结（同状态），状态流转后导航不漂移；快照内单号被删按存活剔除；快照缺失回退实时同状态 | `scopeIdsFor`/`drawerNeighbors`（actions/items.mjs:681-706，navIds 快照 + alive 过滤） | 纳入 | `BoardViewModel.select` 冻结同状态 id 快照；`applyItems` 按存活剔除；`navMove` 边界停止；测试钩子 `setNavScopeForTest` 覆盖快照失配分支 | 已落实。差异：浏览器快照存 drawer.navIds 且条目删除后抽屉关闭路径不同（桌面删除后 selectedItem 置空），导航语义一致 | V10（冻结/边界/删除剔除/失配） |
| REQ-20261007-001（需求，详情页签部分） | 详情固定结构化页签：README/design/cases/coverage 必显（证据缺失渲染空态提示不隐藏——TAB-02）；旧页签名 test-cases.md → cases 归一（LEGACY_TAB_ALIASES） | `DRAWER_FIXED_DOC_TABS`/`DRAWER_STRUCTURED_TABS`/`normalizeDrawerTab`（actions/items.mjs:722-727）；页签数据经 testing 域（tests/*.json + coverage/summary.json） | 纳入（页签部分；TDD 流程域能力不属本批） | DetailPane.rebuildDocs 固定页签序列（README.md/design.md/cases/coverage）；cases 页签 = TestingEvidence 用例行文本（缺失→「暂无结构化测试用例证据」）；coverage 页签 = coverage 摘要（缺失→空态提示）；页签选中不触发 loadDoc（userData null） | 已落实。差异：桌面「测试证据…」弹窗保留（第 1 批前已有，与页签同源数据）；浏览器结构化页签有交互表格/运行切换，桌面首期为文本摘要（证据事实一致，交互增强留后续轮次） | 布线走查（TestingEvidence 既有 CoverageGapsTest 全绿）；固定页签缺失态文案入词典 |
| REQ-20260909-015（需求，B 线页签部分） | licenses.md 页签插「设计」之后（存在才显示）；test-report.md 存在才显示排末位 | `drawerDocTabs`（actions/items.mjs:731-738：licenses 插 design 后、test-report 末位）；DOC_LABEL | 纳入（B 线展示部分；A 线选型牵引为开发流程不属界面迁移） | DetailPane.rebuildDocs：docs 含 licenses.md 时插「设计」后、test-report.md 末位追加；页签文案词典对齐（开源许可 Open-source licenses 等） | 已落实 | 布线走查 + G3（词典共有键译文一致） |
| REQ-20260906-002（需求，看板自动刷新部分） | 主页面 2s 轮询自动刷新（签名比对 + 连接指示；失败保留数据） | `startPolling`/`poll`（actions/board.mjs:263-389）；markConnection ●/○ | 纳入（第 2 批已实现，本批正式补录） | `BoardViewModel.pollRefresh` + App 2s Timeline + pollDot ●/○（第 2 批交付物，本轮核对在案） | 已落实（无服务连接概念，指示语义=数据新鲜度；失败 staleNotice 保留旧数据） | B1（第 2 批用例）；本批回归 mvn 全绿 |
| REQ-20260920-004（需求，第 1 批差距④补齐） | 命令模块未初始化引导「去初始化」按钮跳需求模块初始化卡 | commands.js 未初始化引导按钮 → 切需求视图初始化卡 | 纳入（第 1 批遗留差距，本批接入） | CommandsPane needsBoot 引导区新增「去初始化」按钮（回调注入）→ App.showModule("req")：需求模块主体按 projectState=uninitialized 显示初始化卡（第 2 批空态双卡） | 已落实（需求模块初始化卡为第 2 批交付物，本批接通命令模块入口） | 布线走查；C1/V1（第 1 批）回归 |
| （未定位引入单）需求行内下属 Bug 概要「🛠 N（未完成 M）」 | 需求列表行显示下属 Bug 计数与未完成数 | `reqRowEl` 行内 `🛠 ${it.bugCount}`（app.js:884，数据源 /api/board bugCount/openBugCount） | 纳入（引入单号未定位：以当前浏览器行为为准对齐，不虚构归属） | App.ItemCell bugs Label（需求行显示 🛠 N（未完成 M），Bug 行不显示）；数据源 BoardItem.bugCount/openBugCount（首期已有） | 已落实（引入单号待确认：未在条目文档中定位到引入该行内概要的单号，按当前有效行为对齐并如实记录） | 布线走查（BoardService.decorate 既有 CoverageGapsTest 断言 bugCount 口径） |

### 第 3 批差异与待后续批次说明

- 完善徽标点击跳转（REQ-20260908-020）：任务模块页签未建，归任务模块批次（徽标已展示三态与提示，不新增无落地跳转）。
- 结构化页签交互增强（运行切换/红绿明细表格）：桌面首期为同源文本摘要，证据读取口径一致，交互形态差异如实记录。
- 「进入批量开发」（已计划档工具条，浏览器跳任务模块）归任务模块批次。
- 需求行内「待确认提交/待确认分析」flag（confirmWaiting，数据源任务确认账本）与「模型配置待处理」flag（REQ-20260906-024）归任务/设置模块批次（数据链路未建，不虚构）。
- 待人工决策聚合区（REQ-20260911-007，列表下方 hold 卡片区：补决策/复工/进展记录/草稿）：桌面已有单条待决作答与复工（详情面板）+ ⚠待决徽标；聚合卡片区归需求模块剩余差异或任务确认批次复核（本轮未实施，如实记录为差距）。
- 文档 Markdown 渲染（浏览器 marked 渲染 + 源码切换）：桌面以纯文本展示 + 附件图片预览承载（README 界面布局节「适宜渲染方式留开发阶段设计」）；差异如实记录，如需补齐走后续轮次。
- 档位（activeLane）跨项目保留 vs 浏览器切换项目重置视图态：本批补齐了搜索词随项目切换重置；档位重置未改（差异记录，待后续轮次复核）。

## 第 4 批（本轮）：设置模块（批量任务 / 派发与待处理 / 官网与上架 / Git 工作流 / 数据布局）

> 本批前半由 zcode 中断会话实施（batch-118 被人工终止），2026-10-25 由 claude 会话修复
> 中断批次红灯（PublishConfig.releaseTargetOf NPE / migrateLayoutFlow 夹具 / removeEmptyDirsUp
> 同构化）并补齐分支覆盖后收拢；逐单对照如下。
> 溯源：本批 5 个 java 实现/测试文件经 REQ-20261024-001 确认补交通道先行入库（提交 6a710b8，
> 单号归属以本条目为准）；vm 用例临时跳过（scripts/tests/action.test.mjs）同经 352b0df 入库，
> 跟踪于 BUG-20261025-002。

### 逐单对照表

| 单号/类型 | 能力与当前有效要求 | 浏览器入口及条件/依据 | 纳入或排除 | JavaFX 入口/实施位置 | 差距与落实状态 | 验证步骤/结果 |
| ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| REQ-20260909-010（需求） | 完善完成后自动转入计划开关（默认手动）：runtime/tasks/settings.json `refine.autoPlanAfterDone`，宽松读仅严格 true 视为开启；保存仅对后续启动的任务生效 | 设置页「批量任务」分区开关 + 保存反馈；`actions/settings.mjs` 读写 `/api/tasks/settings`；TaskSettingsStore.mjs 宽松读口径 | 纳入 | `board.core.TaskSettingsStore`（autoPlanOn/saveAutoPlan，其他分区原样保留）+ `board.vm.SettingsViewModel` 批量任务分区（加载/保存/重试） | 已落实：保存成功「已保存，仅对后续启动的任务生效」；失败「保存失败：…（草稿已保留，可重试）」不丢勾选；TS 分区错误卡独立重试 | TS1/TS2、SV1/SV2（TestNG） |
| REQ-20260908-020（需求，tasks 设置部分） | 批量流程重构后的 tasks 设置分区结构：agents/models/refine/quality 等分区共存，改一处不破坏其余 | `actions/settings.mjs` 保存路径 + TaskSettingsStore.mjs 分区保留语义 | 纳入（徽标部分已第 3 批落实） | `TaskSettingsStore.saveAutoPlan` 分区保留（含历史脏数据 refine 非对象时保存重建） | 已落实 | TS1（脏分区重建）/TS2（分区保留 + 幂等） |
| REQ-20260906-024（需求，badge 与派发设置读） | 模型待处理机制的用户可见面：待处理记录计数 badge（kind=model-missing/model-denied/config-unresolved，仅 open）；派发设置容错读 | 顶栏「待处理 N」badge + 设置页派发分区；`actions/settings.mjs` 读 `/api/dispatch/settings`（缺失/损坏静默默认）；pending.json 计数 | 部分纳入：badge 计数与派发设置容错读纳入；**排除**模型配置表单（浏览器已隐藏，README 设置行明确不恢复） | `board.core.DispatchSettings`（load 容错 + pendingOpen 计数）+ `SettingsViewModel.refreshPending`（0 隐藏）；GitWorkflowStateTest/SettingsStoresTest DS1/DS2 | 已落实：无板根 AtbException → 错误卡 + 重试（BUG-20260920-001 口径）；损坏 → null 成功态默认 | DS1/DS2、SV7（TestNG） |
| BUG-20260920-001（Bug） | 旧目录架构项目设置页必须可进且能迁移：布局三态探测（legacy/modern/none）+ hint 文案 + 迁移入口；派发设置加载失败不整页崩溃、分区重试 | 设置页布局分区（migrate-layout 接入）；修复后 `actions/settings.mjs` 容错口径 | 纳入（修复结果移植） | `LayoutMigration.state/hint` 三态 + `SettingsViewModel.reloadLayout`（无项目/未初始化错误卡 + retrySection("layout")） | 已落实 | SV1/SV6、L1（TestNG） |
| REQ-20260916-007（需求） | 用户/应用数据分离：docs/agent-team-board/ 旧布局一键迁移到 agent-team-board/{data,runtime}；条目文档保留历史（git mv）、status.json 与应用数据退出版本控制本地保留；runtime 进 .gitignore | 设置页「数据布局」分区 → `migrate-layout.mjs`（server 端执行）；四路计数反馈 | 纳入 | `board.core.LayoutMigration.migrate`（git mv/untrack/plain/duplicate 四路、索引残留兜底、清单核验、.gitignore 幂等）+ SettingsViewModel 布局分区（成功消息带计数、幂等重入） | 已落实 | L2/L3/L4/L6、SV6（TestNG） |
| BUG-20260924-001（Bug） | 一键迁移失败修复：目标已存在不再一律报错——目录对目录递归合并、同名同内容判重保一份、同名异内容/类型冲突报「迁移冲突」双方保留；幂等可重试 | `migrate-layout.mjs` 修复后合并/判重/冲突口径（本仓库同名脚本） | 纳入（修复结果移植） | `LayoutMigration.movePath`（合并/判重/冲突三态，源跟踪目标未跟踪让位 git mv；否则清源/git rm 计 dup） | 已落实：冲突消息「真实冲突：需人工核对处理」，普通失败「可重试；迁移幂等，不会产生重复数据」 | L5/L8/L9/L10、SV6（TestNG） |
| REQ-20260920-002（需求） | 设置界面「初始化 dev 分支」改为「切换至 dev」：只读工作流状态（当前分支/dev 就绪/主分支 main 优先 master 回退）+ 人工切换（dev 不存在创建并切换、已在 dev 无操作、工作区修改不受影响） | 设置页 Git 工作流分区；`git-flow.mjs` 设置页可见口径（branchState/switchDev） | 纳入 | `ProjectOps.BranchState/SwitchOutcome` + `branchState/switchDev` + SettingsViewModel Git 分区（busy 防重入、失败可重试不丢修改） | 已落实：非 git 项目如实报错（UI 不出现必然失败入口） | GW1/GW2、SV5（TestNG） |
| REQ-20260916-004（需求） | 官网仓库目标适配 app-homepage-repo 站点架构：仓库须为可访问 git 仓库根且具有 main 分支；产品注册/内容目录架构说明口径 | 设置页「官网仓库」分区（validateRepo：绝对路径/可访问/仓库根/main 分支）+ 架构描述文案；`actions/homepageRepo.mjs` + build.js 校验 | 纳入 | `board.core.PublishConfig.validateRepo/saveHomepageRoot`（realpath 回填、失败就地提示保留输入） | 已落实：git 超时/失败容错口径一并覆盖（PC6） | PC2/PC6、SV3（TestNG） |
| REQ-20260915-002（需求，官网配置部分） | 跨仓库产品发布的配置基线：官网仓库根全局共享（所有项目）、根变更 revision+1 使旧预检失效、产品 id 按项目映射（默认项目目录名） | 设置页官网/产品 id 表单；`actions/homepageRepo.mjs` 保存 + build-publish.json 语义 | 纳入（发布跟踪部分归发布模块批次） | `PublishConfig`（homepageRepoRoot 全局共享、revision 根变更递增同根不变、productIds 映射默认/清空/非法拒绝） | 已落实：保存成功提示「已保存。旧预检已失效：下次发布将重新拉取官网仓库。」 | PC1/PC3/PC5、SV3/SV4（TestNG） |

### 关联单（进行中，收口前按 README 第 6 条复核）

| 单号 | 关联点 | 处理 |
| ---- | ---- | ---- |
| REQ-20260929-004（in-progress，App 内测与上架流程） | 上架目标仅 app-store/none、ASC 凭据存在性（~/.appstoreconnect/config.json 仅检测不读内容）、保存后版本计划页签与发布检查即时生效 | `PublishConfig.releaseTargets/ascConfigured` + SettingsViewModel 上架分区已按当前浏览器行为（build.js/REQ-20260929-004 注释口径）对齐；该单完成后按当前有效行为复核，必要时补差异 |
| REQ-20261022-001（in-progress，官网设置黑盒迁移试点） | npm 侧官网设置黑盒用例（scripts/tests/blackbox/setting/homepage-repository.test.mjs）迁移在途 | 桌面行为以当前 `actions/homepageRepo.mjs`/`build.js` 实际代码为准（本轮已核对）；其黑盒用例落地后作为浏览器侧行为回归基线 |

## 后续批次待办（按 README 功能对照表）

- 需求模块剩余差异批次（待人工确认聚合区 REQ-20260911-007、Markdown 渲染形态、档位跨项目重置复核、完善徽标跳转接任务面板等第 3 批记录的遗留差距）
- 发布模块批次（版本计划/文档翻译/合并发布分支/App Store 条件能力）
- 任务模块批次（四页签/运行态/确认与外部会话 + 全局行「进入项目任务」跳转接入 + 完善徽标跳转）
- 其余 408 个 done 单按模块归属在对应批次逐单补录到上表（每单均留浏览器入口依据与 JavaFX 落实/差距记录）
