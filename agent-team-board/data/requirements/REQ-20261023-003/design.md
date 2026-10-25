# 设计 — REQ-20261023-003 对齐浏览器版的界面可见的功能，移植到 JavaFX 版。包括需求，发布，任务，命令和设置的所有界面可见的功能

> 由 Agent 在 /dev 开发前补充，人可随时批注。
> 按人工决策（2026-10-23）：q1=A 沿需求模块先例纯 Java 重写业务逻辑；q2 允许按模块/批次分轮实施；
> q3 真实验收环境可用。本文随批次追加：第 1 批「命令」模块、第 2 批「公共入口」、第 3 批「需求模块差异补齐」、第 4 批「设置模块」。

## 背景

REQ-20261023-001 已建立 desktop/ MVVM 工程基线（board.core 规则/数据层 + board.vm 视图模型 +
board.ui JavaFX 布线；TestNG + JaCoCo board.core/board.vm 分支 100% 门禁）。本单在其上分轮把浏览器版
（scripts/web/）界面可见功能迁移到 JavaFX；第 1 批 = 命令模块（对应 done 单 REQ-20260920-004、
BUG-20260921-009、BUG-20260921-010、REQ-20260922-001）；第 2 批 = 公共入口（REQ-20260910-005/010、
BUG-20260910-004/015、REQ-20260911-005、BUG-20260912-001、BUG-20260925-003、REQ-20260910-007、
REQ-20260909-009、REQ-20260910-017、REQ-20260910-028、REQ-20260930-006、BUG-20260921-011、
REQ-20260910-012/014/009/016、REQ-20260906-015/024、REQ-20260910-001、BUG-20260907-009、
REQ-20260910-019、REQ-20260908-002 排序部分，逐单对照见 alignment.md）。

## 方案

（技术选型、接口设计、影响面）

### 本轮批次：命令模块（q1=A 纯 Java 重写）

**数据与清单**
- 命令清单载体为结构化资源 `desktop/src/main/resources/board/cmd/cli-commands.json`
 （全量命令 + agentOnly/danger/serve/disabled/needsBoard/options/args 元数据，13 分组 64 命令），
  由 `board.core.CliRegistry` 装载（容错：损坏/非数组/坏记录跳过）。与 Node 唯一事实源
  `scripts/lib/cli-registry.mjs` 的同步性由 npm 门禁测试 `java-desktop-req-20261023-003.test.mjs`
  双向结构化比对兜底（G2，同 req-20260920-004「注册表↔CLI 双向同步」思路）——Java 侧不手抄漂移。
- 浏览器「经 /api/cli/commands 拉清单」的加载/失败态在桌面不适用（本地编译内数据，无网络读取）；
  白名单校验（`validateRunRequest`：精确命中、agentOnly/disabled 拒绝、args 逐项字符串、
  `--dir` 注入校验、必填位置参数/带值旗标）、可见清单过滤（`visibleGroups`）、参数装配纯函数
 （buildArgs/previewText/missingRequired）均 1:1 移植为 Java 语义。

**执行**
- `board.core.CliRunner`：`node <atb.mjs> <tokens> <args> --dir <项目根>`，cwd=项目根，参数数组不经
  shell 拼接；stdout/stderr 并发排空、单流 512KiB 截断（丢弃字节数统计，无分支实现）；per 项目内存
  互斥（冲突如实反馈不派生进程）；拉起失败/中断收尾不悬挂。桌面在后台线程等待子进程收敛（无 HTTP
  轮询，不存在「服务重启结果未知」态）；worker/apply 执行器注入（UI 用后台线程 + FX 线程，测试同步）。
- `board.core.AtbLocator`：沿项目根 → 进程工作目录向上定位 `scripts/atb.mjs`，未命中如实禁用执行
  并提示（不虚构执行能力）。

**最近执行持久化（BUG-20260921-010 桌面对应）**
- `board.core.CommandRecents`：按项目存 `agent-team-board/runtime/desktop/cmd-recents.json`
 （runtime 本地留存、不进 git，语义对齐浏览器 localStorage 客户端本地存储）；按命令去重前 10、
  仅成功计入、逐记录校验、损坏回退空、保存失败静默降级会话内行为；残留隐藏命令记录忽略不删除
 （REQ-20260922-001）。

**视图模型与界面**
- `board.vm.CommandsViewModel`：左缘页签（最近执行默认/全部命令）、搜索（命令名+说明包含匹配、
  分组内无匹配隐藏分组）、选择/回填（换命令重置参数、同命令保留）、执行前控制态（必填缺失/
  needsBoard 引导/在途禁用同一口径）、高危确认挂起（取消保留参数）、执行收敛（历史 20、成功记
  最近执行并持久化、conflict/spawnError/非零退出反馈）、迟到结果代际守卫（项目切换后只入会话内
  历史，不写新项目最近执行）。
- `board.ui.CommandsPane`：左（页签+搜索+平铺分组列表/最近执行列表）右（说明/参数表单/预览/告知/
  执行行/输出区/执行历史）布局对齐浏览器 commands 模块；高危确认用 JavaFX Alert（完整命令 + 取消
  参数保留）；仅布线不进门禁（沿用 REQ-20261023-001 design 口径）。
- `App.java`：顶栏新增模块页签（需求/命令，只列已实现模块，不新增空页签），主体按模块切换；
  命令模块经 BoardViewModel.projectRoot 监听共享项目上下文。

**测试与门禁**
- TestNG：C1-C10（core）/V1-V7（vm）见 test-cases.md；mvn verify 内 JaCoCo 断言
  board.core/board.vm 全类分支 100%（本轮新增 5 类自动入册）。
- npm 门禁 `scripts/tests/java-desktop-req-20261023-003.test.mjs`：G2 注册表双向同步 + G1 mvn verify
  与 jacoco.csv 自证（本轮新增类零漏分支断言）。

**风险与边界**：跨端并发（桌面与 serve 同时对同项目执行命令）无跨进程互斥——与浏览器多实例间口径
一致，数据完整性由既有原子写/锁机制保证；命令执行语义不绕过状态守卫（网页/桌面均为人工入口，
Agent 权限边界不变）。

### 第 2 批：公共入口（项目管理 / 全局任务 / 语言 / 快捷键 / 新建目标条 / 轮询）

**项目管理（REQ-20260910-005 / 010）**
- `board.core.ProjectOps`：preview（绝对路径校验 + 向上板根解析 + git 根 wouldWrite + realpath 回退）、
  init（initData 同构：目录树、runtime/config.json（version/date/counters）、runtime/README.md、
  .gitignore 唯一忽略规则幂等追加、显式登记注册表；git dev 工作流 ensureDevWorkflow 移植——
  git init -b main / switch -c dev / switch dev / main 出生保障（master 回退不补建），环境性失败
  降级放行并回传 gitError（BUG-20261014-002 口径），gitBinary 注入可测）、import（requireInitialized
  + 显式登记清 removed 闸门）、removeMissing（确认时逐项重核实：已恢复存在/已不在列表/状态无法
  确定一律跳过并说明，仅移出仍 missing）、scan（逐项 exists/missing/error + 汇总）、
  isLikelyAbsolutePath 宽松提交前门（BUG-20260914-001 口径：POSIX/盘符/UNC 三形态，不比服务端严）。
- `board.vm.ShellViewModel`：注册表四态（loading/ok/empty/error，选择器即重试入口）、初始化两步走
  状态机（解析路径 → 确认初始化；操作/路径变化重置确认步）、移出确认与移出当前项目落位
  （切剩余首项或无项目空态，经 BoardViewModel.openProject 隔离重置）、目录检测（打开自动 + 手动
  重检 + 失败不沿用旧结果）、批量移出确认。ProjectRegistry 既有 removed 闸门/默认播种复用。

**全局任务（BUG-20260910-004）**
- `board.core.GlobalTasks`：跨注册项目只读聚合——develop（runtime/dispatch/batches + runs，
  终态映射 reported/blocked/failed/skipped、interrupted 全量、retryItems 重排、blocked 已取消
  （cancelled 标记或条目 done 存量兜底）、实时候选=planned 无 owner）、refine（runtime/refine/
  batches + runs，done/failed/skipped/interrupted、reaccepted（states unrefined+runId+reaccepted
  且条目回 accepted）与 retryItems 不占终态计入 remaining、实时候选=accepted 未完善）、
  summary/translate/docscheck（runtime/docs-* runs phase=running，文件 map 计数）；逐项目容错
  （目录不存在/账本损坏 → error 行、未初始化 → 空 tasks）；纯规则 statusKeyOf（aborted 优先）、
  kindOf 前缀兜底（RFB-/batch-/sum-/tr-/chk-）、matches（项目名/路径/itemId/标题/owner 包含）。
  「进入项目任务」跳转归任务模块批次（无落地不新增按钮）。

**语言（REQ-20260911-005；BUG-20260912-001 / BUG-20260925-003）**
- `board.core.I18n`：实例化（词典 + 语言 StringProperty + prefs 注入）；词典资源
  `board/i18n/messages.json`（中文原文为键 → EN，含 EN_CLI 全量命令词条）；t() 未命中保持原文
  （优雅降级，用户数据不误译）；语言记忆 DesktopPrefs 优先、无记忆按 Locale 检测。
- `board.core.DesktopPrefs`：`~/.agent-team-board/desktop-prefs.json`（lang/reqSort；缺失/损坏回默认、
  保存失败静默）——浏览器 localStorage 启动偏好的机器级等价载体。
- UI 层 `board.ui.Tr`：静态文案经 `Bindings.createStringBinding(t(zh), language)` 创建，语言切换即时
  重绑；VM 动态消息（error/反馈/报告）保持中文键、展示侧翻译绑定（多行报告逐行 t）。
- npm 门禁 G3：desktop 词典与 scripts/web/i18n.js 共有键译文必须一致（双向防漂移）。

**快捷键（REQ-20260910-007）**
- App 场景级过滤器：`/`（非输入态且无面板 → 聚焦当前模块搜索；命令模块聚焦命令搜索）、`?`（帮助
  对话框，重复不叠加）、`←/→`（详情上一条/下一条，边界停止）、Esc（分层关闭：帮助 → 项目面板 →
  全局面板 → 新建抽屉，一次一层）；输入态守卫（TextInputControl/可编辑 ComboBox 焦点时不触发不吞
  字符）；Ctrl/⌘/Alt 组合保留默认。快捷键只触发现有界面入口。

**新建目标条与轮询**
- ShellViewModel bannerPhase 三相（loading/error/ok）驱动新建抽屉目标条与提交禁用
  （REQ-20260930-006：不静默创建到旧项目；切换 flash、内容保留）。
- `BoardViewModel.pollRefresh`：2s 静默刷新（不置 busy、保留选择/档位/搜索；失败 staleNotice +
  保留旧数据 + 指示 ○；代际守卫）——浏览器 markConnection/轮询的桌面等价（无服务连接概念，
  指示语义=数据新鲜度）。粘贴截图按钮（剪贴板图像 → PNG 附件）补 REQ-20260909-009 ⌘V 路径。

**测试与门禁**：TestNG P1-P7 / GT1-GT6 / I1-I3 / S1-S8 / B1（test-cases.md 第 2 批表）；
JaCoCo 新增 5 类自动入册（ProjectOps/GlobalTasks/I18n/DesktopPrefs/ShellViewModel）；
npm 门禁扩展 G3（i18n 同步）+ G1 required 类清单更新。

### 第 3 批：需求模块差异补齐（文档内容搜索 / 全选全不选与批量驳回 / 完善徽标 / 相邻导航 / 固定页签 / 去初始化接入）

**文档内容搜索（REQ-20260906-015 docs 部分）**
- `board.core.DocSearch`（新增）：条目文档正文搜索，1:1 移植 server.mjs `searchDocs` 口径——
  跳过每篇 `# ` 开头 H1 行、大小写不敏感包含、每篇文档只取首个匹配行、摘要 trim 超 160 字
  截断加「…」、上限 50 条超限置 truncated；条目目录损坏 / 文档不可读逐项跳过不抛。
- `SearchRules.itemHitCount`：跨档条目命中计数（50 封顶，对齐 /api/search items 截断）。
- `BoardViewModel.scheduleDocSearch`：worker 执行 + apply 代际/关键词双守卫（迟到与改词不落地）；
  同词不重复搜索；空关键词 / 未初始化项目只清空。`searchFeedback` 反馈条文案对齐浏览器
  boardCountHint（命中 N 项 / 当前档可见 M 项 / 切档提示）。`openDocHit` 命中定位（选中条目 +
  加载命中文档）。切项目重置搜索词与命中（浏览器 switchProject 按项目重置口径）。
- App 中列：反馈条 Label + 文档命中 ListView（点击定位）；搜索占位补「文档内容」。

**选择与批量（REQ-20260908-027 / BUG-20260909-002 / REQ-20260910-026）**
- `BatchOperations.operableIds`：当前档可操作全集（submitted/accepted 全量；planned 排除有
  owner——浏览器 implCandidates 口径；其余档空）。
- `BoardViewModel.selectAllChecks/deselectChecks`（busy 忽略）；批量栏按档收窄（App.renderBatchBar
  随 activeLane 重渲染），补「驳回待接受」按钮（REJECT_ACCEPT 既有 Op 的 UI 入口，完善中拦截
  由 ItemRepo 既有守卫承接计入失败清单）。

**完善徽标（REQ-20260908-020 徽标部分）**
- `RefineStates.badge(status, state)`：三态 label（未完善/完善中/已完善）+ hint；null 状态回退
  未完善；非 accepted 返回 null。ItemCell 行内徽标 + 悬停提示（Tr 双语）；点击跳转 AI 分析面板
  归任务模块批次（不新增无落地入口）。

**相邻导航（REQ-20260910-007 按钮 / BUG-20260903-001 冻结快照）**
- `BoardViewModel.select` 冻结同状态 id 快照；applyItems 按存活剔除；navPrev/navNext 边界停止；
  navPos「n / total」。DetailPane 头部导航行；App 的 ←/→ 快捷键改走同口径；selectedItem 变化
  同步列表选中（syncingSelection 防回触）。

**详情固定页签（REQ-20261007-001 / REQ-20260909-015 B 线）**
- DetailPane.rebuildDocs：固定序列 README.md（说明）/design.md（设计）/cases（测试用例）/
  coverage（测试覆盖率）+ licenses.md 插设计后（存在才显示）+ test-report.md 末位（存在才显示）；
  缺失 .md 文档页签保留、内容为缺失说明（TAB-02）；cases/coverage 为结构化页签（TestingEvidence
  同源文本摘要，选中不触发 loadDoc）。

**其余**
- CommandsPane 未初始化引导补「去初始化」按钮（回调注入）→ App.showModule("req") 需求模块
  初始化卡（第 1 批差距④接通）。
- 切项目重置搜索词（浏览器 switchProject 口径）。
- 词典新增 25 词条（共有键对齐浏览器 + 桌面自有键），G3 门禁同步校验。

**测试与门禁**：TestNG D1-D3/B2/S10/V8-V11（test-cases.md 第 3 批表）+ 既有用例回归；
JaCoCo 新增类 DocSearch 自动入册（board.core/board.vm 分支 100%）；npm 门禁 required 清单
追加 DocSearch（G1''）。

### 第 4 批：设置模块（批量任务 / 派发与待处理 / 官网与上架 / Git 工作流 / 数据布局）

> 本批前半由 zcode 中断会话实施（batch-118 被人工终止），2026-10-25 由 claude 会话修复中断
> 批次红灯并补齐分支覆盖后收拢：`PublishConfig.releaseTargetOf` 缺省改 `"none"` 兜底（原
> `asText(null)` 进 `List.contains` 抛 NPE，连带 presentation 整链失败）、migrateLayoutFlow
> 夹具补父目录创建、`removeEmptyDirsUp` 与 `pruneEmptyTree` 同构化（try-with-resources 内
> 不 return，消合成分支）。

**批量任务设置（REQ-20260909-010 / REQ-20260908-020 tasks 分区）**
- `board.core.TaskSettingsStore`（新增）：runtime/tasks/settings.json 宽松读（仅严格 true 视为
  开启，字符串/数字/损坏/缺失一律关闭）+ saveAutoPlan 只改 refine.autoPlanAfterDone，agents/
  models/quality/version 等分区原样保留（refine 非对象脏数据保存时重建），幂等。
- `SettingsViewModel` 批量任务分区：加载/保存/重试独立——成功「已保存，仅对后续启动的任务
  生效」；失败「保存失败：…（草稿已保留，可重试）」不丢勾选。

**派发设置与待处理 badge（REQ-20260906-024 部分 / BUG-20260920-001）**
- `board.core.DispatchSettings`（新增）：settings.json 容错读（缺失/损坏 → null 成功态默认，
  浏览器 readJson 同口径；无板根 AtbException → 错误卡 + 分区重试）；`pendingOpen` 模型待处理
  计数（仅 open，按 updatedAt 倒序，损坏/缺失/无板根容错空）。
- `SettingsViewModel.refreshPending`：顶栏「待处理 N」badge（0 隐藏）。模型配置表单浏览器已
  隐藏，不恢复（README 设置行口径）。

**官网与上架配置（REQ-20260916-004 / REQ-20260915-002 / REQ-20260929-004 进行中关联）**
- `board.core.PublishConfig`（新增）：~ 下 build-publish.json 同构——homepageRepoRoot 全局
  共享、根变更 revision+1（同根不变，旧预检失效口径）；validateRepo（绝对路径/目录可访问/
  git 仓库根 rev-parse --show-toplevel 一致/具有 main 分支，失败重包装「官网必须是…」）；
  productIds 按项目映射（默认项目目录名，空/同名清映射，非法字符整体拒绝）；releaseTargets
  仅 app-store/none（none 不落映射），缺省与持久化非法值一律回 none；ascConfigured 仅检测
  ~/.appstoreconnect/config.json 存在性不读内容。
- `SettingsViewModel` 官网/上架分区：官网保存成功回填 realpath 并提示旧预检失效，非法路径
  就地报错保留输入；上架保存成功「版本计划页签与发布检查按新目标即时生效」，草稿未保存
  提示；两分区全局共享（无项目仍可加载）。

**Git 工作流（REQ-20260920-002）**
- `ProjectOps.BranchState/SwitchOutcome` + `branchState/switchDev`：只读状态（非仓库 isRepo=
  false；devExists 在 dev 或 refs/heads/dev 存在；mainBranch main 优先 master 回退皆无 null）；
  人工切换 dev（dev 不存在创建并切换、已在 dev 无操作、非 git 拒绝、切换后 main 出生保障、
  master 命中不补建）；busy 防重入；失败「（可重试；不会丢弃工作区修改）」。

**数据布局迁移（REQ-20260916-007 / BUG-20260924-001 / BUG-20260920-001 迁移入口）**
- `board.core.LayoutMigration`（新增）：migrate-layout.mjs 同构——docs/agent-team-board/ →
  agent-team-board/{data,runtime}；条目文档 git mv（保留历史）/未跟踪 plain rename；status.json
  与应用数据 git rm --cached 后本地移动（untrack）；batch-execution.md 本仓库标记迁 skills/
  agent-team-board/，否则归 runtime；目标已存在目录递归合并、同名同内容判重保一份（源跟踪
  目标未跟踪让位 git mv，否则清源/git rm 计 dup）、异内容与类型冲突「迁移冲突」双方保留；
  幂等重入；索引残留兜底退出；迁移前后清单核验；.gitignore 幂等追加；三态探测与 hint 文案；
  父目录不可读等环境异常保守容错（迁移本体不受空壳清理失败影响）。
- `SettingsViewModel` 布局分区：探测/迁移/重试，成功消息带四路计数，冲突与普通失败文案区分。

**设置页骨架（SV1-SV8）**
- 六分区独立加载/重试（互不阻塞；项目相关分区随项目态错误/就绪；官网/上架全局共享）；
  enter/retrySection 重置消息；worker/apply 执行器注入（测试同步/UI 后台线程 + FX 线程）；
  代际守卫全分区——迟到的加载/保存/切换/迁移结果丢弃（busy 迟到仍释放），null-root 错误卡
  延迟 apply 同样丢弃；未知分区重试 no-op。

**测试与门禁**：TestNG TS1-TS2/DS1-DS2/PC1-PC6/GW1-GW2/L1-L10/SV1-SV8（test-cases.md 第 4 批
表，共 194 用例全绿）；JaCoCo 新增类 TaskSettingsStore/DispatchSettings/PublishConfig/
LayoutMigration/SettingsViewModel 分支 100%（G1'''）；本轮修复中断批次红灯后实跑 mvn verify +
npm 侧 java-desktop 门禁 + 全量 npm test（G1''''）。

### 开源选型（REQ-20260909-015）

本轮未引入新依赖：复用 REQ-20260923-001 既定 JavaFX 25（GPL-2.0 CPEx，人工批准例外，见该单
licenses.md）、Jackson 2.18（Apache-2.0）、TestNG（Apache-2.0）、JaCoCo（EPL-2.0 构建工具不入产物）。
自研理由：命令清单/白名单/执行编排为本仓库自有业务规则（cli-registry 同构移植），无合适第三方库；
清单同步测试为自有测试体系。未新增开源库，不新建 licenses.md。

## 风险与边界
