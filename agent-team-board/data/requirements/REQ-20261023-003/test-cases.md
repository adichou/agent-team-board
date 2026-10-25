# 测试用例 — REQ-20261023-003 对齐浏览器版的界面可见的功能，移植到 JavaFX 版。包括需求，发布，任务，命令和设置的所有界面可见的功能

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。
> 本单按人工决策 q2 按模块/批次分轮实施；第 1 批 =「命令」模块（REQ-20260920-004 /
> BUG-20260921-009 / BUG-20260921-010 / REQ-20260922-001）；第 2 批 =「公共入口」
>（项目管理 / 全局任务 / 语言 / 快捷键 / 新建目标条 / 轮询，逐单对照见 alignment.md）。
> Java 侧：TestNG 用例（desktop/）+ JaCoCo board.core/board.vm 分支 100% 门禁；
> npm 侧：java-desktop-req-20261023-003.test.mjs（mvn verify 门禁 + 注册表/i18n 同步比对）。
> board.ui 仅布线不进门禁（沿用 REQ-20261023-001 design 口径）。

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
| C1 | CliRegistry 默认资源装载成功；visibleGroups 过滤 agentOnly（batch/refine/summary/translate/run 整组隐藏、claim/report/hold declare 组内隐藏且分组保留）；allCommands 归一化 agentOnly 并含全部命令 | 高 | 通过 |
| C2 | CliRegistry 自定义 JSON 装载容错：文件缺失/损坏/非数组 → 空清单；分组缺 id、命令缺 name、参数缺 label 跳过该条 | 高 | 通过 |
| C3 | findCommand 精确匹配：'batch delete' 命中（含组信息）；前缀/未注册/null 返回 null | 高 | 通过 |
| C4 | validateRunRequest 拒绝分支全覆盖：command 空、未注册、agentOnly、disabled、args 为 null、args 含 null 元素、携带 `--dir`、携带 `--dir=` 前缀项、必填位置参数不足、必填旗标完全缺失、旗标居末尾无值；通过分支：合法请求与 `--flag=值` 形式 | 高 | 通过 |
| C5 | 参数装配纯函数：buildArgs（空值跳过、带值旗标成对、附加参数按空白切分透传）；previewText（必填占位 `<标签>`、实际值、附加 token、有项目追加 `--dir`、无项目省略）；missingRequired（必填空列出、可空不计） | 高 | 通过 |
| C6 | CliRunner 成功执行：真实 argv（node atb.mjs tokens args --dir root）、cwd=项目根、stdout/stderr/退出码/耗时/展示 argv；非 0 退出码判失败 | 高 | 通过 |
| C7 | CliRunner 拉起失败（node 不存在）→ spawnError 结果不悬挂；同项目并发第二下发 → conflict（含占用命令名、不派生进程）；完成后互斥释放可再执行；不同项目不互斥 | 高 | 通过 |
| C8 | CliRunner 输出上限 512KiB：超出截断并置 truncated；未超不置 | 中 | 通过 |
| C9 | CliRunner 等待中断（InterruptedException）→ 销毁进程并以错误结果收尾，互斥释放 | 中 | 通过 |
| C10 | CommandRecents：加载缺失/损坏/非数组 → 空；逐字段非法记录过滤（name 非串、vals 缺失/非对象/值非串、extra 非串、at 非串）；超 10 截断；record 去重置前并限 10；save 持久化可回读；save 失败静默不抛 | 高 | 通过 |
| V1 | CommandsViewModel.enter：每次进入默认「最近执行」页签；切换项目重载该项目持久化 recents；同项目重复进入不覆盖内存态；未初始化项目 needsBoard 命令 needInit | 高 | 通过 |
| V2 | 浏览与搜索：switchTab 同值无操作；setQuery 按命令名/说明过滤、分组内无匹配隐藏分组、无匹配空态文案；recentModel 过滤已隐藏命令（localStorage/持久化残留记录保留不删除） | 高 | 通过 |
| V3 | 选择与回填：selectCommand 换命令重置参数与附加参数、同命令保留；selectRecent 未知命令/无记录返回 false，正常回填参数+附加参数并提示；updateArgument 就地更新；updateExtra 去首尾空白 | 高 | 通过 |
| V4 | 执行前校验：必填缺失 → 反馈并禁用（missing 联动）；高危命令 → confirmPending 置位（含完整预览）；取消 → 未执行且参数保留提示；确认 → 继续执行 | 高 | 通过 |
| V5 | 执行收敛：成功 → 结果/历史 unshift、历史上限 20 淘汰最旧、recents 去重上限 10 并持久化；失败（非 0 退出）不计 recents；spawnError 失败态；同项目占用 conflict 反馈；running 期间禁用；项目切换后代际不符的迟到结果丢弃 | 高 | 通过 |
| V6 | retryRun：running 时忽略；完成后同命令同参数就地重试 | 中 | 通过 |
| V7 | selectHistory：回看历史条目载入输出区；越界/非法索引清空不抛 | 中 | 通过 |
| G1 | npm 门禁：desktop mvn verify 全绿（TestNG 全部用例 + JaCoCo board.core/board.vm 100% 分支），jacoco.csv 断言本轮新增类（CliRegistry/CliRunner/CommandRecents/CommandsViewModel）零漏分支 | 高 | 通过 |
| G2 | 注册表同步：desktop 资源 cli-commands.json 与 scripts/lib/cli-registry.mjs 双向一致（分组顺序/标签/agentOnly、命令清单与顺序、desc/danger/long/serve/disabled/needsBoard/options/args 元数据），防止 Java 清单漂移 | 高 | 通过 |

## 第 2 批：公共入口（项目管理 / 全局任务 / 语言 / 快捷键 / 新建目标条 / 轮询）

> 逐单对照与差异说明见 alignment.md 第 2 批；以下 P=ProjectOps、GT=GlobalTasks、
> I=I18n/DesktopPrefs（core），S=ShellViewModel、B=BoardViewModel 轮询（vm）。
> board.ui（App/ProjectPanel/GlobalPanel/Tr）仅布线不进门禁（沿用首期口径）。

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
| P1 | ProjectOps.preview：绝对路径解析（root 规范化、name=末段）；已初始化目录（含向上命中）initialized=true 且 dataDir 指向板根；未初始化 wouldWrite=git 根（无 git 用绝对路径）；非绝对路径 / 空串抛 AtbException | 高 | 通过 |
| P2 | ProjectOps.init：全新目录创建 data/requirements、data/bugs、runtime/status、runtime/.locks、runtime/config.json（version/date/counters）、runtime/README.md、根 .gitignore 幂等追加唯一忽略规则，并显式登记注册表；git 不可用（注入不存在的 gitBinary）→ 返回 gitError 非空且数据目录照常创建（BUG-20261014-002 降级口径）；已初始化目录再 init 抛「已初始化」 | 高 | 通过 |
| P3 | ProjectOps.init git 工作流（真实 git）：初始化后 .git 存在且当前分支为 dev；重复 init 目录幂等不重复追加 ignore 行 | 高 | 通过 |
| P4 | ProjectOps.importProject：未初始化目录抛错（requireInitialized 语义）；已初始化目录显式登记并清除 removed 闸门 | 高 | 通过 |
| P5 | ProjectOps.removeMissing：确认时逐项重核实——候选目录已恢复存在 → 跳过并说明；已不在注册表 → 跳过并说明；状态无法确定 → 跳过；仍判 missing → 移出；不在候选范围的注册项原样保留 | 高 | 通过 |
| P6 | ProjectOps.scan：逐项分类 exists/missing（含「路径不是目录」原因）+ 汇总（total/missing/error） | 高 | 通过 |
| P7 | isLikelyAbsolutePath：`/`、`C:\`、`C:/`、`\\server` 命中；相对路径 / 空串不命中（宽松提交前门，不比服务端严） | 中 | 通过 |
| GT1 | GlobalTasks develop 聚合：unfinished（status!=finished）且未 aborted 纳入，finished/aborted 排除；counts 按 runs 终态映射（reported/blocked/failed/skipped、interrupted 全量计数、remaining=候选无终态或 retry 重排）；blocked 已取消（run.cancelled 标记或条目已 done 存量兜底）不占终态计数 | 高 | 通过 |
| GT2 | GlobalTasks refine 聚合：done/failed/skipped/interrupted 终态计数；reaccepted（states unrefined+runId+reaccepted 且条目回 accepted）/retryItems 项不占终态、计入 remaining；currentRun 取 currentRunId 非终态、缺失回退最新在途 | 高 | 通过 |
| GT3 | 实时候选口径：develop 计入当前 planned 且无 owner 的条目（不在任何未结束批次候选）；refine 计入 accepted 且未 refined 的条目 | 高 | 通过 |
| GT4 | summary/translate/docscheck：phase=running 纳入、done/failed 收尾排除；计数（已总结=文件 map 值计数、已翻译同、校对 done=pass+fail 且异常=fail）；currentFile=正在处理文件 | 高 | 通过 |
| GT5 | 项目行容错：目录不存在 → error 行（含原因）；dispatch/refine 批次账本 JSON 损坏 → error 行（点名批次，≤3 个 + 等 N 个）；未初始化注册项目 → tasks 空不报错 | 高 | 通过 |
| GT6 | 纯规则：statusKeyOf（aborted 优先）；kindOf 前缀兜底（RFB-/batch-/sum-/tr-/chk-，未知→unknown）；matches 按项目名/根路径/itemId/标题/owner 包含且大小写不敏感、空关键词恒命中 | 高 | 通过 |
| I1 | I18n：语言 zh → 恒原文；en → 词典命中返回英文、未命中保持中文原文（优雅降级，用户数据不误译）、null/空 → 空串；tLines 逐行同口径 | 高 | 通过 |
| I2 | 语言初始与记忆：configure 有记忆 prefs → 恢复手动选择；无记忆按系统 Locale 检测（en 系 → en，其余 zh）；setLanguage 保存 prefs | 高 | 通过 |
| I3 | DesktopPrefs：缺失/损坏 → 默认值（lang 空、排序空）；save/load 往返；保存失败静默不抛 | 中 | 通过 |
| S1 | refreshRegistry：loading → ok（注册表非空）/empty（空表）/error（注册表文件不可读注入）；选择器模型当前项目不在列表时前置保留 | 高 | 通过 |
| S2 | switchProject：与当前相同 → 跳过；不同 → 看板切换（隔离重置经 BoardViewModel.openProject）+ 目标条 flash 提示（已填内容保留）+ 记忆 prefs | 高 | 通过 |
| S3 | 面板初始化两步走：解析路径 → 目标位置预览（root/dataDir/wouldWrite/已初始化提示）；再确认才执行；操作/路径变化重置确认步；导入模式一键提交：成功登记并切换落位；未初始化目录导入失败保留输入；init 已初始化报错保留输入 | 高 | 通过 |
| S4 | 移出：单项移出确认——确认后仅列表变更（目录保留）；移出当前项目自动切剩余首项，无剩余进入无项目空态（看板清空、目标条不可提交）；取消不变更 | 高 | 通过 |
| S5 | 目录检测：打开面板自动检测 + 手动重新检测；摘要文案（共 N/不存在 M/检测失败 K/未发现提示）；检测失败不沿用旧结果；批量移出确认框列出候选、确认时逐项重核实（P5 口径）、取消不变更 | 高 | 通过 |
| S6 | 全局面板：open/close 不切换当前模块；refreshGlobal loading → 数据行 / 失败 error（保留上次数据）；状态与类型筛选、关键词前端过滤（项目/路径/条目/owner）；汇总（项目数/在工作的任务数/按状态计数）；无注册项目空态、全部收尾空态、筛选无匹配提示 | 高 | 通过 |
| S7 | 语言切换：toggle zh⇄en 即时生效并持久化；新建目标条三态——注册表加载中（提交禁用）/ 无法确认（error，提交禁用不静默创建到旧项目）/ 就绪（显示将创建到项目 + 提交开放） | 高 | 通过 |
| S8 | 排序记忆：setSort 保存 prefs；boot 恢复记忆排序 | 中 | 通过 |
| B1 | BoardViewModel.pollRefresh：成功静默应用（busy 不置位、选择/档位/搜索保持）；失败置 staleNotice + pollOk=false 且保留旧数据；代际守卫（切换项目后迟到结果丢弃）；无项目时忽略 | 高 | 通过 |
| G1' | npm 门禁（更新）：mvn verify 全绿 + JaCoCo 断言新增类 ProjectOps/GlobalTasks/I18n/DesktopPrefs/ShellViewModel 零漏分支 | 高 | 通过 |
| G3 | i18n 同步：desktop 词典 board/i18n/messages.json 与 scripts/web/i18n.js 共有键译文必须一致（防两端漂移）；命令分组标签与命令说明词条（EN_CLI 语义）全部收录且与浏览器一致 | 高 | 通过 |

## 第 3 批：需求模块差异补齐（文档内容搜索 / 全选全不选与批量驳回 / 完善徽标 / 相邻导航 / 固定页签 / 去初始化接入）

> 逐单对照与差异说明见 alignment.md 第 3 批；D=DocSearch（core 新增）、
> B2/B3=BatchOperations/批量栏口径，V8-V11=BoardViewModel 本批新增能力。
> board.ui（App/DetailPane/CommandsPane 布线）不进门禁（沿用首期口径）。

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
| D1 | DocSearch 命中口径：跳过每篇 `# ` 开头的 H1 行；大小写不敏感；每篇文档只取首个匹配行；命中行 trim 超 160 字符截断加「…」；留痕文档（decisions.md/confirmations.md）不参与；条目目录损坏 / 文档不可读逐项跳过不抛 | 高 | 通过 |
| D2 | DocSearch 上限：最多 50 条命中，第 51 条出现即置 truncated 且只返回 50 条；空关键词返回空且不置截断 | 高 | 通过 |
| D3 | RefineStates 徽标：badge(accepted) 三态中文标签（未完善/完善中/已完善）与悬停提示；null 状态回退「未完善」；非 accepted 状态返回 null（不展示徽标） | 高 | 通过 |
| B2 | BatchOperations.operableIds：submitted 档 = 全部待接受；accepted 档 = 全部已接受；planned 档 = 已计划且无 owner（已认领不可移出计划，浏览器 implCandidates 口径）；developing/confirming/done 档 = 空集合 | 高 | 通过 |
| S10 | SearchRules.itemHitCount：全量条目按 id/title 包含计数（跨档命中总数；空关键词返回全量数） | 中 | 通过 |
| V8 | 文档搜索联动：setSearch 非空经 worker 搜索条目文档，docsHits/docsTruncated 填充，searchFeedback 显示「搜索命中条目 N 项（当前档可见 M 项）」（0 可见时切档提示）；clearSearch / 切项目清空命中；切项目后迟到搜索结果丢弃；空关键词不发起搜索 | 高 | 通过 |
| V9 | 全选/全不选：selectAllChecks 勾选当前档 operable 全集（planned 档排除已认领）；deselectChecks 清空勾选；busy 期间忽略 | 高 | 通过 |
| V10 | 相邻条目导航：select 时冻结同状态范围快照；navPrev/navNext 选中相邻条目、边界停止返回 false；applyItems 后快照剔除已删除单号；navPos 显示「n / total」 | 高 | 通过 |
| V11 | 批量驳回待接受：已接受档勾选 → batchOp(REJECT_ACCEPT) 逐项 accepted→submitted；batchOpsForLane 已接受档含「驳回待接受」文案；完善中单被拦计入失败清单（逐项反馈） | 高 | 通过 |
| G1'' | npm 门禁（更新）：mvn verify 全绿 + JaCoCo 断言本批新增类 DocSearch 零漏分支（required 清单追加） | 高 | 通过 |

## 第 4 批：设置模块（官网配置 / 上架目标 / 批量任务 / 派发设置错误卡 / Git 工作流 / 数据布局迁移 / 待处理 badge）

> 逐单对照与差异说明见 alignment.md 第 4 批；TS=TaskSettingsStore、DS=DispatchSettings、
> PC=PublishConfig（/api/build-publish/config 同构）、GW=ProjectOps 分支状态扩展（core），
> L=LayoutMigration（migrate-layout.mjs 同构）、SV=SettingsViewModel（vm）。
> board.ui（App/SettingsPane 布线）不进门禁（沿用首期口径）。

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
| TS1 | TaskSettingsStore 读取：文件缺失 → 默认（autoPlanAfterDone=false）；存量仅严格 true 视为开启（true/1/"true"/缺失 → 除 true 外均 false）；损坏 JSON → 默认 | 高 | 通过 |
| TS2 | TaskSettingsStore 保存：saveAutoPlan 写入 runtime/tasks/settings.json 并可回读；文件内其他分区（agents/models/quality 等未知/隐藏字段）原样保留不丢失；重复保存幂等 | 高 | 通过 |
| DS1 | DispatchSettings 读取：runtime/dispatch/settings.json 缺失或损坏 → null（成功态，无错误横幅，浏览器 readJson 容错同口径）；dataDir 为 null → AtbException（未初始化项目 → 错误卡 + 重试） | 高 | 通过 |
| DS2 | DispatchSettings 待处理计数：pending.json open 记录计数、resolved 不计；缺失/损坏/无 items → 0；按 updatedAt 倒序排列（首条最新） | 高 | 通过 |
| PC1 | PublishConfig 读取：配置文件缺失 → 默认（homepageRepoRoot 空、revision 0）；损坏 → AtbException「官网配置读取失败」；roundtrip 保留 productIds/releaseTargets | 高 | 通过 |
| PC2 | 官网仓库校验保存（validateRepo 同口径）：相对路径拒绝；不存在/非目录拒绝；非 git 仓库根（rev-parse --show-toplevel 不等）拒绝；无 main 分支拒绝；合法目录（git 仓库根 + main）保存为 realpath；根变更 revision+1、同根保存 revision 不变 | 高 | 通过 |
| PC3 | 官网产品 id 映射：空串或等于项目目录名 → 删除映射回默认；非法字符拒绝（仅字母数字开头 + . _ -）；合法保存并可按项目读回；releaseTarget 读取默认 none | 高 | 通过 |
| PC4 | 上架目标保存：非法值整体拒绝；app-store 落映射、none 清映射回默认；缺项目上下文拒绝；ascConfigured 按 home 下 .appstoreconnect/config.json 存在性（存在/缺失两态） | 高 | 通过 |
| PC5 | 入参健壮：releaseTarget 读取缺省 "none" 兜底（持久化非法值回默认，修复 asText(null) 进 List.contains 的 NPE）；空白项目名拒绝；null 产品 id 等同清空映射；分区脏数据（非对象）重建 | 高 | 通过 |
| PC6 | git 容错：官网校验 git 超时（GIT_TIMEOUT_SECONDS 归零口径）→ 「官网必须是…超时」；命令失败且 stderr 为空 → 错误消息取 stdout | 高 | 通过 |
| GW1 | branchState：非 git 目录 → isRepo=false 且 branch/devExists/mainBranch 均空/false/null；git 仓库 → 当前分支 + devExists（在 dev 或 refs/heads/dev 存在）+ mainBranch 优先 main、无 main 有 master 回退 master、两者皆无 null | 高 | 通过 |
| GW2 | switchDev：非 git 项目拒绝（不出现必然失败的入口）；main 分支仓库 → 创建 dev 并切换（devCreated/switched=true，after.branch=dev）；已在 dev → devCreated=false switched=false；切换后 main 出生保障（有提交无 main 时补建，master 存在时不补建） | 高 | 通过 |
| L1 | layoutState 探测：docs/agent-team-board 存在 → legacy（含向上查找命中）；agent-team-board/data 或 runtime 存在 → modern；两者皆无（到根）→ none；hint 三态文案与 server 一致 | 高 | 通过 |
| L2 | 迁移主干（未跟踪文件）：条目 markdown/attachments 目录 → data 同构路径；status.json → runtime/status/<ID>.json；其余目录/文件 → runtime/（含 config.json/README.md/.locks 等）；迁移后条目清单核验一致；返回 moved 计数 | 高 | 通过 |
| L3 | git 跟踪口径：被跟踪文档 git mv（保留历史）；被跟踪 status.json 与应用数据 git rm --cached 后本地移动（untracked 计数）；未跟踪直接 rename（plain 计数） | 高 | 通过 |
| L4 | 嵌套下属 Bug 目录（data/requirements/<REQ>/bugs/<BUG>）递归迁移；非条目杂项（requirements 下普通文件）归 runtime | 高 | 通过 |
| L5 | 冲突与幂等：同名异内容 → 「迁移冲突」双方保留；同名同内容 → 判重保一份（src 跟踪 dst 未跟踪让位 git mv；否则清源计 dup）；目录-目录递归合并；目录-文件类型冲突报错；已是新布局 → changed=false+reason；无数据 → 抛错 | 高 | 通过 |
| L6 | 特例与收尾：本仓库标记（skills/agent-team-board/SKILL.md 存在）时 batch-execution.md 迁 skills/agent-team-board/，无标记归 runtime 共享文档；空旧目录树清理（pruneEmptyTree/removeEmptyDirsUp）；.gitignore 幂等追加忽略规则；旧前缀残留跟踪兜底退出索引 | 高 | 通过 |
| L7 | verifyInventory 纯函数：清单键不一致 / 状态或标题不一致 → 抛「迁移核验失败」；一致 → 通过（直接构造 map 覆盖核验分支） | 高 | 通过 |
| L8 | 部分迁移续跑：已迁入 data 的条目（runtime/status/<ID>.json 新形态）并入迁移前清单基线；同内容判重的已跟踪组合（源跟踪×目标跟踪 → git rm 计 dup；源未跟踪×目标跟踪 → 清源计 dup）；入索引但工作区缺失的旧前缀文件兜底退出索引 | 高 | 通过 |
| L9 | git 容错口径：超时异常吞于 isGitRepo（按无仓库完成迁移）；命令失败且 stderr 为空 → 错误消息取 stdout；假 git mv 不动文件 → 源残留于旧目录保留、索引残留兜底退出；trackedFiles 空行跳过 | 高 | 通过 |
| L10 | 父目录无读权限（wx）：迁移本体成功、空壳上溯清理（removeEmptyDirsUp）遇 IOException 保守停止 | 高 | 通过 |
| SV1 | enter：各分区独立加载——派发设置（成功无卡 / 未初始化错误卡+重试清除）、官网配置（加载→就绪，字段回填 root/productId）、上架目标（value/ascConfigured）、批量任务（autoPlan 回填）、Git（branch/devExists/mainBranch）、布局（hint/legacy）；无项目时项目相关分区进入错误态 | 高 | 通过 |
| SV2 | 批量任务保存：autoPlan 切换 → 保存成功消息「已保存，仅对后续启动的任务生效」+ 持久化回读；失败 → 「保存失败：…（草稿已保留，可重试）」且勾选草稿保留；busy 禁用 | 高 | 通过 |
| SV3 | 官网配置保存：合法保存 → 「已保存。旧预检已失效…」+ 字段回填；非法根路径 → 「保存失败：官网仓库必须填写完整绝对路径」就地提示保留输入；busy 期间禁用 | 高 | 通过 |
| SV4 | 上架目标：切换草稿 → 「有未保存的更改」；保存 app-store/none → 持久化 + 「已保存。版本计划页签与发布检查按新目标即时生效。」；ascConfigured=false 时透出凭据缺失提示；失败保留草稿 | 高 | 通过 |
| SV5 | Git 工作流切换：switchDev 成功 → 状态刷新（当前分支 dev）+ 成功消息；失败 → 「失败：…（可重试；不会丢弃工作区修改）」；busy 防重入 | 高 | 通过 |
| SV6 | 布局迁移：legacy → migrate 成功后重探测（modern + 成功消息）；已是新布局 → 「= 无需迁移」类消息；冲突 → 「失败：迁移冲突…（真实冲突：需人工核对处理…）」；busy 防重入 | 高 | 通过 |
| SV7 | 待处理 badge：refreshPending 读取 open 计数（0 隐藏 / N 显示「待处理 N」）；未初始化/损坏 → 0；切换项目后 enter 重载全部分区、迟到结果（旧代际）不覆盖新项目状态 | 高 | 通过 |
| SV8 | 代际守卫全分区：排队后切换项目 → 六分区加载、保存（官网/上架）、switchDev、迁移的迟到 apply 结果全部丢弃（busy 迟到仍释放）；null-root 错误卡 apply 延迟执行同样丢弃；未知分区重试 no-op | 高 | 通过 |
| G1''' | npm 门禁（更新）：mvn verify 全绿 + JaCoCo 断言本批新增类 TaskSettingsStore/DispatchSettings/PublishConfig/LayoutMigration/SettingsViewModel 零漏分支（required 清单追加；按人工 2026-10-24 测试口径本轮免跑 npm 侧，清单更新在案） | 高 | 通过 |
| G1'''' | npm 门禁（本轮，修复中断批次红灯后）：PublishConfig.releaseTargetOf 缺省兜底修复 NPE + migrateLayoutFlow 夹具补目录创建 + removeEmptyDirsUp 与 pruneEmptyTree 同构化；TestNG 194 用例全绿、board.core/board.vm 119 类分支 100%、npm 侧 java-desktop 门禁与全量 npm test 实跑 | 高 | 通过 |
