'use strict';
// REQ-20260911-005 支持英文国际化资源 —— 集中词典 + 运行时 DOM 翻译层。
// 设计：以中文原文为键（静态精确 EN / 动态 EN_DYNAMIC，◇ 为插值占位），
// 全文匹配才替换：未命中保持原文（优雅降级），用户数据（标题/描述/文档）不会被误翻。
// app.js 零改动：本文件在 app.js 之前加载，静态 HTML 先译，动态渲染由 MutationObserver 接住。
// 语言：navigator.languages 含 en-* → en，否则 zh（默认）；手动切换记忆 localStorage('atb.lang')，
// 手动选择优先于自动检测。同时作为 ESM 被 scripts/tests/i18n-*.test.mjs 引入（Node 下只暴露
// globalThis.ATBI18N，不触碰 DOM）。

// ---------- 英文词典（静态精确：键 = 中文原文全文） ----------
const EN = {
  "（来自 package.json 显式声明）": "(declared in package.json)",
    // REQ-20261201-012：批次退役、面板改 loop 视图——新标题 / 按钮与新句子（旧「创建任务」句不再透出）
  "AI 开发 loop": "AI development loop",
  "AI 分析 loop": "AI analysis loop",
  "复制调度提示词": "Copy dispatch prompt",
  "终止本轮": "End this round",
  // REQ-20261201-012（README 界面展示 · 加载中 / 读取失败）：AI 开发 / AI 分析分区首帧与读取失败态的
  // 悬停说明（「读取中…」「读取失败：◇」「重试」「已复制」沿用既有词条；带原因的拼接句见 EN_DYNAMIC）
  "面板状态读取中，等读取完成后再开始": "Panel status is loading; wait for it to finish before starting",
  "面板状态读取失败，点「重试」恢复后再开始": "Panel status failed to load; click \"Retry\" to recover before starting",
  // REQ-20261206-001 在途运行人工强制收尾：面板入口按钮、确认框（标题 / 后果说明 / 原因标签 / 按钮）、
  // 入口悬停说明（带条目 / 运行 / 占用者、字数、成功提示的拼接句见 EN_DYNAMIC）
  "强制收尾": "Force close out",
  "强制收尾这条执行？": "Force close out this run?",
  "收尾后会释放实施锁，条目回到已计划队列，可以被重新领取。": "After close-out the implementation lock is released and the item returns to the planned queue, ready to be claimed again.",
  "仅在确认执行子代理的会话已经结束（会话被关掉、不再响应）时使用；子代理还在运行时收尾，两个执行会撞在一起。": "Use this only after confirming the subagent session has ended (closed or no longer responding); closing out while it still runs makes two runs collide.",
  "该条目的工作区会停放，已写入的改动保留。": "The item's worktree will be parked; changes already written are kept.",
  "原因（必填）": "Reason (required)",
  "确认强制收尾": "Force close out",
  "收尾中…": "Closing out…",
  "子代理会话已意外中断、不再交回执时使用：释放实施锁，条目回到已计划，可重新领取": "Use when the subagent session has unexpectedly ended and will never submit a receipt: releases the implementation lock and returns the item to planned so it can be claimed again",
  "开始": "Start",
  "复制调度提示词并开始一轮（子代理模型跟随主调度会话）": "Copy the dispatch prompt and start a round (subagent model follows the dispatcher session)",
  "停止派发后续项；本轮记录保留；在途子代理需在对应会话人工停止": "Stop dispatching further items; this round's records are kept; stop in-flight subagents in their own sessions",
  "✓ 已复制调度提示词；请在当前项目的 Agent 会话粘贴发送": "✓ Dispatch prompt copied; paste it into an Agent session of this project",
  '已计划队列（最旧优先）：◇——运行中新置计划的条目自动进入队列。开始即开一轮：复制调度提示词并粘贴进 Agent 会话，子代理会一直领取到队列取空（复制成功 ≠ 执行中，登记运行后才算执行中）；提示词通用，可在任意一种 Agent 会话粘贴执行。': 'Planned queue (oldest first): $1 — items planned while running join automatically. Starting a round = copy the dispatch prompt and paste it into an Agent session; subagents keep claiming until the queue is empty (copied ≠ running; it counts as running only after the run is registered). The prompt is agent-agnostic and can run in any Agent session.',
  "复制调度提示词，粘贴到任意 Agent 会话即可开始领取": "Copy the dispatch prompt and paste it into any Agent session to start claiming",
  "合回": "Merge",
  "流转": "Transition",
  "已合回": "Merged back",
  // BUG-20261206-002：AI 开发被拒的裸原因（不带括号说明）；追加的拷贝结果句见 EN_DYNAMIC
  "已有进行中的任务：同一时间只有一轮执行": "Already running: only one round runs at a time",
  // REQ-20261125-005 独立工作区：切换按钮 / 提示条 / 卡片标注 / 基本信息格 / 运行记录一格
  "复制给 Agent": "Copy for Agent",
  "同步目标分支时遇到 Git 内容冲突": "Git reported a content conflict while merging the target branch",
  "切换到工作区": "Switch to workspace",
  "切回看板目录": "Back to board folder",
  "当前显示工作区里的在途内容，尚未合回 dev": "Showing in-progress content from the workspace; not merged into dev yet",
  "工作区已合回并删除，已切回看板目录": "Workspace merged and removed; switched back to the board folder",
  "工作区中未找到": "Not found in workspace",
  "读取失败": "Failed to load",
  "工作区目录无效": "Invalid workspace folder",
  "独立工作区": "Separate workspace",
  // REQ-20261218-012：基本信息「工作区状态」整行的标签；状态词复用下方既有词条
  //（已停放 / 合回失败 / 已合回，清理待处理），原因与路径是用户数据不走翻译
  "工作区状态": "Workspace status",
  "已停放": "Parked",
  // BUG-20261212-001：详情抽屉停放提示条的纯标题句（原因读不到时只显示它）；带原因的整句
  // 是数据插值，见 EN_DYNAMIC
  "工作区已停放": "Workspace parked",
  "已合回，清理待处理": "Merged; cleanup pending",
  "重试清理": "Retry cleanup",
  "已合回，收口待处理": "Merged; verification pending",
  "重试收口": "Retry verification",
  // BUG-20261129-008：在当前 dev 上重新复验（提示条按钮 / 确认框标题与按钮 / 置灰原因 / 成功提示与固定说明句）
  "在当前 dev 上重新复验": "Re-verify on current dev",
  "开始复验": "Start verification",
  "dev 未检出，无法确定要验证的提交": "dev is not checked out, so the commit to verify is unknown",
  // BUG-20261204-004：解除清理记录（提示条按钮 / 确认框标题与按钮 / 原因输入框占位 / 两行影响说明 /
  // 成功提示；卡片标注等处的动态拼接句见 EN_DYNAMIC）
  "解除清理记录": "Release pending cleanup",
  "确认解除": "Confirm release",
  "解除原因（必填）": "Reason (required)",
  "这次合回的提交保留在 dev 上，不再复验。": "The commits merged by this close-out stay on dev and will not be re-verified.",
  "工作区和工作分支保留；解除后可以重新认领，继续开发。": "The workspace and its branches are kept; after release the item can be claimed again to continue development.",
  "已解除清理记录，可重新认领后继续开发": "Pending cleanup released; the item can be claimed again to continue development",
  // BUG-20261130-003：复验信息异步核对的进行中提示与失败降级提示
  "正在核对 dev 提交…": "Checking the dev commit…",
  "Git 查询失败，复验信息暂不可用": "Git query failed; verification info is temporarily unavailable",
  // BUG-20261202-007：收口复验异步任务——进行中阶段提示（提示条）、互斥冲突提示与中断警示
  "重新复验中…": "Re-verifying…",
  "收口处理中…": "Closing out…",
  "该条目的收口复验已在进行中，请等待完成后再发起": "A close-out verification is already running for this item; wait for it to finish before starting another",
  "⚠ 上次复验被打断，未得出结论（不计通过）": "⚠ The last verification was interrupted; no conclusion was recorded (not counted as passed)",
  "已在当前 dev 上重新复验通过": "Re-verified on current dev",
  "将在该版本上重新运行 lint 和本单登记用例。复验期间 dev 再次前进时，本次结果作废。": "Lint and the registered cases of this item will run again on this commit. If dev moves forward again during the run, the result is void.",
  "工作区和临时分支已清理": "Workspace and temporary branches removed",
  "合回失败": "Merge failed",
  "工作区": "Workspace",
  "在途": "In progress",
  "已合回并删除": "Merged and removed",
  "交回分析": "Return to analysis",
  "复制": "Copy",
  "已复制": "Copied",
  // BUG-20261126-004：复制入口改纯图标后，写入失败的反馈「复制失败」补英文（同文案的其它复制场景一并生效）
  "复制失败": "Copy failed",
  "重试": "Retry",
  "查看该条目独立工作区里的在途内容，尚未合回 dev": "View the in-progress content of this item's separate workspace; not merged into dev yet",
  "复制完整路径": "Copy the full path",
  "重新读取工作区里的这份文档": "Re-read this document from the workspace",
  // REQ-20261031-001 测试报告（覆盖率页签升级）：两块结构 + 基本信息生成按钮
  "代码检视": "Code review",
  // REQ-20261124-004 基本信息检视报告摘要区（标题 / 未生成说明）
  "代码检视报告摘要": "Code review summary",
  "尚未生成代码检视报告": "No code review report yet",
  "自测报告": "Self-test report",
  "尚无自测报告": "No self-test report yet",
  "检视中…": "Reviewing…",
  "测试用例覆盖率": "Test case coverage",
  "复制全部未覆盖文件及行号": "Copy all uncovered files and line numbers",
  // REQ-20261124-006 检视报告未覆盖源码查看：入口按钮 / 弹层标题与来源标注 / 加载反馈
  //（重试与关闭沿用既有词条；带数字 / 服务端消息的拼接句见 EN_DYNAMIC）
  "查看代码": "View code",
  "查看未覆盖行的当前工作区源码": "View the current-workspace source of the uncovered lines",
  "查看未覆盖源码": "View uncovered source",
  "当前工作区源码，可能与报告生成时不同": "Source from the current workspace; may differ from when the report was generated",
  "读取中…": "Reading…",
  "关键代码变更": "Key code changes",
  "正在加载开发代码变更…": "Loading development code changes…",
  "尚未生成开发代码变更，点击基本信息「代码检视」按钮生成。": "No development code changes yet — click Code review in Basic info to generate.",
  // 测试报告第二块：聚合摘要行 + 「详情」弹提示框
  "配置变更": "Config changes",
  "测试用例变更": "Test case changes",
  "公开接口变更": "Public interface changes",
  // REQ-20261201-002 代码检视按提交逐笔：第四分类需求说明文档变更（条目 README 等规格文档）
  "需求说明文档变更": "Requirement doc changes",
  // REQ-20261215-005 代码检视第五分类产品文档变更（仓库根第一层 .md 与 skills/ 下 .md）
  "产品文档变更": "Product doc changes",
  "详情": "Details",
  "变更明细": "Change details",
  "个文件": " file(s)",
  "新增": "added",
  "移除": "removed",
  "条": " item(s)",
  // BUG-20261124-001 代码检视：详情弹层的用例级标注（静态短语；带数字 / 路径 / 标题的拼接句见
  // EN_DYNAMIC）。BUG-20261202-033：测试行不再追加用例总数与 AI 开发后变更口径段，相关词条已清理。
  // REQ-20261208-004：测试行不再做开发基线对照，「缺少开发基线，无法统计」词条随之清理。
  '无法按用例区分': 'Cannot be broken down by case',
  '· 行': '· lines',
  '用例正文未变，用例外代码有变更': 'Case bodies unchanged; code outside the cases changed',
  '（无用例增删改）': 'No case additions, modifications or removals',
  '无法按用例区分：文件解析失败，未计入用例计数': 'Cannot be broken down by case: the file failed to parse and is not counted in case totals',
  '用例正文未变，用例外代码（导入 / 辅助函数 / 装配）有变更': 'Case bodies unchanged; code outside the cases (imports / helper functions / setup) changed',
  '代码变更（相对 AI 开发开始）': 'Code changes (relative to the start of AI development)',
  // BUG-20261201-005 代码检视详情弹层按提交时间线组织：测试行右栏第二个分框改按所选提交计算、
  // 空分类与无文件提交的唯一空态文字、根目录文件的目录名
  '代码变更（相对上一笔）': 'Code changes (relative to the previous commit)',
  '无变更': 'No changes',
  // REQ-20261216-019 代码检视摘要「变更行数」汇总段：无可统计变更的空态整句
  //（带数字的三段计数为动态拼接句，见 EN_DYNAMIC）
  '变更行数：无变更': 'Lines changed: no changes',
  // REQ-20261211-008 代码检视摘要逐项 OK：分类免检 / 无记录时行内计数段换成「OK」（英文与中文
  // 同形，登记用例段等带数字的拼接句见 EN_DYNAMIC）
  '· OK': '· OK',
  // BUG-20261202-005 EXPECT-09/10：变更明细弹层按分类列出有文件的提交；分类下没有提交的空态与英文译文
  '本分类无变更': 'No changes in this category',
  // BUG-20261202-032 EXPECT-03：变更明细弹层多笔提交时的排序方向标注
  '按提交时间从旧到新排列': 'Sorted by commit time, oldest first',
  '左侧暂无变更项': 'No changes on the left',
  '根目录': 'Root',
  // REQ-20261125-002 测试用例变更详情分框：用例明细区域标题、用例外代码短提示（用例同改时）
  '用例明细': 'Case details',
  '用例外代码有变更': 'Code outside the cases changed',
  // REQ-20261124-007 基本信息「AI 开发前的用例执行情况」：标签 / 声明无红灯结论 / 空态
  //（执行计数的拼接句见 EN_DYNAMIC；完成时间与声明原因为数据不翻译）
  "AI 开发前的用例执行情况": "Test case results before AI development",
  "未执行 · 已声明无红灯用例": "Not executed · no-red-tests declared",
  "暂无分析用例执行记录": "No analysis test execution records yet",
  '撤单重排或待人工决策复工后，被退回轮次的改动已混入工作区，无法再区分它们与开发前已有内容。': 'After a send-back-and-requeue or a pending-decision resume, changes from the interrupted round are already mixed into the working tree and can no longer be told apart from content that existed before development.',
  '基线清单内容无法读取。': 'The baseline manifest content cannot be read.',
  '基线清单记录的状态无法识别。': 'The state recorded in the baseline manifest is not recognized.',
  // REQ-20261031-001 设置页：左栏分类 + 单屏面板（代码规范去配置化，规则以项目 eslint.config.mjs 为准）
  "设置分区": "Settings sections",
  "任务流程": "Task workflow",
  // REQ-20261224-003 设置页「项目目录」面板：左栏入口与面板标题同键；面板说明句随本单新增
  //（「受保护路径」分区文案沿用既有词条）
  "项目目录": "Project directories",
  "项目目录与路径类配置统一在此管理；先迁入「受保护路径」分类，其余分类后续扩展。": "Project and path settings are managed here together; the protected-paths category moves in first, and more categories follow later.",
  "上架目标": "Release target",
  "Git 工作流": "Git workflow",
  "数据布局": "Data layout",
  // BUG-20261220-016 上架目标说明文案随当前发布流程更新：选项描述与折叠区说明改为十三步
  // 动作清单口径（旧「六步 / 五步」句词条随界面原文移除），键与新中文原文逐字一致
  "记录 App Store 上架目标；第⑬步按本地版本包口径完成": "Record the App Store release target; step 13 completes with the local version package",
  "默认目标；第⑬步跳过发布": "Default target; step 13 skips publishing",
  "各目标的具体影响": "Impact of each target",
  "App Store：发布对所有上架目标统一执行十三步动作清单，选 App Store 不改变清单结构；差异在第⑬步「发布到上架目标（App Store）」——按本地版本包口径完成，App Store 上传随对应 Apple 项目另行验证；ASC 凭据缺失时需先完成配置。": 'App Store: publishing runs the same 13-step action checklist for every release target — choosing App Store does not change the checklist; the difference is at step 13, "Release to release targets (App Store)", which completes with the local version package while the App Store upload is verified separately in the matching Apple project; configure ASC credentials first when they are missing.',
  "不涉及：发布统一执行十三步动作清单，第⑬步跳过发布，其余步骤照常执行。": "Not involved: publishing runs the same 13-step action checklist; step 13 skips publishing and all other steps run as usual.",
  // REQ-20261210-006：设置页「官网配置」分区下线，「官网配置」「官网仓库同步机制说明」词条随界面移除清理
  'README 背景待补充': 'README background needs more detail',
  'README 痛点待补充': 'README pain points need more detail',
  'README 规格待补充': 'README specifications need more detail',
  'README 问题现象待补充': 'README problem description needs more detail',
  'README 复现步骤待补充': 'README reproduction steps need more detail',
  'README 预期行为待补充': 'README expected behavior needs more detail',
  '请至少勾选一个条目': 'Select at least one item',
  '暂无关联提交': 'No linked commits',
  '已发布，版本计划仅可查看；如需调整请新建版本': 'Published. This version plan is read-only; create a new version to make changes.',
  '智能体团队看板': 'Agent Team Board',
  // REQ-20260913-001 构建模块（顶栏页签 + 模块副标题 + 搜索 + 高频标签）
  '构建': 'Build',
  '搜版本 / 单号 / 分支…': 'Search versions / items / branches…',
  '版本计划': 'Version plans',
  // REQ-20261207-004 布局迁移：版本页签行（aria-label /「更多」按钮及悬停提示、零版本详情
  // 引导文案改「上方页签」）；「显示其余 ◇ 个版本计划」插值句见 EN_DYNAMIC。
  // BUG-20261221-010：左缘竖向导航随单页签导航退役，其 aria-label 键「发布模块导航」中英同步删除
  '版本计划页签': 'Version plan tabs',
  '更多': 'More',
  '点击上方版本页签查看详情': 'Click a version tab above to see details',
  // BUG-20261208-001 发布模块 i18n 缺口批量补词条（英文模式残留中文）：带「＋」前缀按钮、
  // 列表空态、阶段值、侧拉面板（标签 / 占位 / 空态 / 关闭 aria）、删除与合并确认弹窗、
  // 五步门禁 reason（含 App Store 六步形态的内测两条同族）、API 检测行前缀变体；
  // 带变量的整句（页签悬停提示 / 详情头 / 徽标 / 门禁缺口清单 / 按钮缺口悬停说明 /
  // 服务端拼句）见下方 EN_DYNAMIC 的 BUG-20261208-001 区块
  '＋ 新建版本': '+ New version',
  '＋ 添加条目': '+ Add items',
  '暂无版本计划：点右上「＋ 新建版本」从需求单 / Bug 单创建': 'No version plans yet: click "+ New version" at the top right to create one from a requirement or bug item',
  '失败（可重试）': 'Failed (retryable)',
  '关闭面板': 'Close panel',
  '版本名称（留空自动命名「版本 YYYYMMDD-HHMM」）': 'Version name (leave empty to auto-name "Version YYYYMMDD-HHMM")',
  'v1.0 / 2026-09 冲刺': 'v1.0 / 2026-09 sprint',
  '正在读取条目…': 'Loading items…',
  // REQ-20261215-003 候选口径改「已合入」：两种空态与两个面板副标题同步更新
  //（旧「待测试中已合入」四条词条随口径移除——「待测试」整体退出界面，SPEC-14）
  '暂无已合入的条目：条目合回 dev（自动置为已合入）后进入候选': 'No merged items yet: items enter the candidate list once merged back to dev (status switches to Merged automatically)',
  '已合入的条目均已纳入版本计划：可从「计划中 / 失败」版本移出条目，或删除版本后重新纳入': 'All merged items are already in version plans: move items out of a "Planning / Failed" version, or delete a version plan and include them again',
  '仅已合入且未纳入任何版本的需求单 / Bug 单可纳入版本；勾选条目即整组自动关联其全部提交': 'Only merged requirements / bugs not yet in any version can be included; checking an item auto-links all its commits as a group',
  '仅已合入且未纳入任何版本的需求单 / Bug 单可加入本版本（已纳入版本的条目不再出现）；勾选条目即整组自动关联其全部提交': 'Only merged requirements / bugs not yet in any version can join this plan (items already in a version no longer appear); checking an item auto-links all its commits as a group',
  '正在加载文档状态…': 'Loading document status…',
  '删除版本确认': 'Delete version confirmation',
  '版本「': 'Version "',
  '」当前状态：': '" — current status: ',
  '发布成功：': 'Released: ',
  '把语言集内文档与 LICENSE 提交到本地 dev 分支（pathspec 限定，不夹带业务源码）': 'Commit the docs in the language set and LICENSE to the local dev branch (pathspec-limited; no business source code included)',
  '合并入 main 确认': 'Merge into main confirmation',
  '将把以下提交逐条合并入 ': 'The following commits will be merged into ',
  '（--no-ff，在临时工作树执行，不影响当前分支与未提交改动）：': ' (--no-ff, executed in a temporary worktree; the current branch and uncommitted changes are not affected): ',
  '确认即授权本合并计划；合并中不可重复触发或增删条目。': 'Confirming authorizes this merge plan; repeated triggers and item changes are disabled while merging.',
  '确认合并': 'Confirm merge',
  '把所选提交按 hash 去重、按拓扑顺序 cherry-pick 进 main；冲突会展示具体提交、文件和原因，已合入提交不重复执行。': 'Selected commits are deduplicated by hash and cherry-picked into main in topological order; conflicts show the commit, files and cause, and already-merged commits are not replayed.',
  '已合入的文档提交重试不重复执行；失败保留已完成结果，可重试。': 'Doc commits already merged are not replayed on retry; a failure keeps the completed results and can be retried.',
  '文档尚未编写提交（文档合并前置：所需文档已审核并最新提交）': 'Docs not written or committed yet (docs-merge prerequisite: required docs reviewed and committed up to date)',
  '文档尚未编写提交': 'Docs not written or committed yet',
  '挑选合并完成后，依据本版实际合入内容编写文档': 'Write the docs from what this version actually merged once the cherry-pick merge is done',
  '挑选合并完成后才能发布': 'Release is available after the cherry-pick merge',
  '发布文档合并入 main 完成后才能发布（先完成「文档合并」）': 'Release is available after the release docs are merged into main (finish "Docs merge" first)',
  '发布文档合并入 main 完成后才能内测（先完成「文档合并」）': 'TestFlight is available after the release docs are merged into main (finish "Docs merge" first)',
  '先完成「内测」步（内测完成后才能发布）': 'Finish the "TestFlight" step first (release is available after TestFlight completes)',
  '暂无关联条目：请先在「选择条目与提交」步骤关联': 'No linked items yet: link items in the "Select items & commits" step first',
  '合并执行中': 'Merge in progress',
  // API 检测行：节点文本 trim 后以「·」开头（外层空格由翻译层按前后空白保留），键不带前导空格
  '· 非 Node 项目，不做接口文档检测': '· Not a Node project: API doc detection skipped',
  '· 检测到接口文档': '· API docs detected',
  '· 未检测到接口文档': '· No API docs detected',
  // 多行 title 的收尾括号行（「AI 翻译未解锁…」缺口清单末行）；单字符反向字面量不足锚点，
  // 不参与反向模板（zh 还原走翻译记录的原文，见 f_translateTree）
  '）': ')',
  '新建版本': 'New version',
  '创建版本计划': 'Create version plan',
  '添加条目': 'Add items',
  '添加所选条目': 'Add selected items',
  '合并入 main': 'Merge into main',
  '重试合并入 main': 'Retry merge into main',
  // REQ-20260926-002 五步重定义（选择条目与提交 → 挑选合并 → 文档与翻译 → 文档合并 → 发布）
  // 与文档合并 / 发布两动作词条；「一键加入所有未选祖先提交」随一键纳入引导移除清理，
  // 隔离分析只读措辞（未选祖先明细）保留；插值句见 EN_DYNAMIC。
  '选择条目与提交': 'Select items & commits',
  '挑选合并': 'Cherry-pick merge',
  '文档与翻译': 'Docs & translation',
  '文档合并': 'Docs merge',
  '发布': 'Release',
  '挑选合并到 main': 'Cherry-pick merge into main',
  '重试挑选合并': 'Retry cherry-pick merge',
  '文档合并入 main': 'Merge docs into main',
  '重新执行文档合并（幂等）': 'Re-run docs merge (idempotent)',
  '合并中…': 'Merging…',
  '查看未选祖先明细': 'View unselected ancestor details',
  '正在加载合并分析…': 'Loading merge analysis…',
  '所选提交无未选祖先：变更可独立进入主分支。': 'Selected commits have no unselected ancestors: the changes can enter the main branch independently.',
  // REQ-20260927-004 发布文档提交折叠行（徽标 + 逐条去向说明）；旧「明细尾部去向说明」词条
  // 随文案并入汇总句移除（插值句见 EN_DYNAMIC）
  '发布文档提交': 'Release-docs commit',
  // REQ-20261208-003 依赖纳入折叠区块：无单号提交徽标（静态词条；已删除条目徽标带编号、
  // 汇总行 / 被依赖说明为插值句，见 EN_DYNAMIC）
  '无单号提交': 'No-ticket commit',
  '仅根第一层发布文档 · 不随挑选合并进入 main，随『文档合并』步处理': 'Root first-level release docs only · not merged into main via cherry-pick; handled by the "Docs merge" step',
  '无单号提交': 'No-ticket commit',
  '仅根第一层发布文档 · 不随挑选合并进入 main，随『文档合并』步处理': 'Root first-level release docs only · not merged into main via cherry-pick; handled by the "Docs merge" step',
  '文档提交 ': 'Docs commit ',
  '（已提交且基于当前范围）': ' (committed and based on the current scope)',
  '（有未提交修改或发布范围已变化，请回「文档与翻译」重新提交后再合并）': ' (uncommitted changes or the release scope changed — go back to "Docs & translation", commit again, then merge)',
  '尚未提交发布文档：请先在「文档与翻译」步完成编写、翻译、审核并提交。': 'Release docs not committed yet: finish writing, translation and review in "Docs & translation", then commit.',
  '已合并入 main：重放提交 ': 'Merged into main: replayed commit ',
  ' · main 头 ': ' · main head ',
  // BUG-20260921-015 条目多提交：关联列表展示全部提交（chips）与移出提示
  '该条目关联的全部提交': 'All commits linked to this item',
  '移出该条目（连同全部 commit 关联）': 'Remove this item (with all its commit associations)',
  // BUG-20261208-003 隔离合并「已包含」：条目行徽标文字与无依据时的判定事实句（静态词条；
  // 带依据提交短号的悬停提示为插值句，见 EN_DYNAMIC）
  '已包含': 'Included',
  '冲突文件按 main 现状保留后无剩余差异': 'Conflict files kept as on main; no remaining diff',
  // BUG-20261209-007 文档合并托管：条目行徽标文字与无依据时的说明句（静态词条；带依据提交
  // 短号的悬停提示为插值句，见 EN_DYNAMIC）
  '文档随文档合并': 'Docs via docs merge',
  '文档部分以文档合并为准': 'Doc part kept as merged by docs merge',
  // BUG-20260913-004：「提示词与回答回填」更名「AI 完善」（按钮迁入版本卡片，弹窗标题同步）
  'AI 完善': 'AI refine',
  '复制提示词': 'Copy prompt',
  // REQ-20260921-013：「AI 完善」入口迁入详情概况页签（卡片不再保留）；按钮 title 两条
  // 文案补登记（此前缺词条，英文界面悬停仍中文）
  '合并中，请稍候……': 'Merging in progress — please wait…',
  '复制提示词给 Agent，回答直接粘贴回本弹窗自动解析': 'Copy the prompt for the Agent, then paste the answer back into this dialog for automatic parsing',
  // REQ-20260913-004 支持版本删除（卡片删除键 + 确认弹窗 + 反馈）
  '确认删除': 'Confirm delete',
  '合并中，不可删除': 'Merging in progress — deletion disabled',
  '删除中…': 'Deleting…',
  '删除该版本计划（需确认，删除后不可恢复）': 'Delete this version plan (confirmation required; cannot be undone)',
  '删除后不可恢复，关联条目与 commit 关联一并移除；条目本身可重新纳入其他版本。': 'This cannot be undone: linked items and their commit associations are removed; the items themselves can be added to another version later.',
  '仅删除看板版本记录，不影响已合并入 main 的提交与代码。': 'Only the board record is removed; commits and code already merged into main are untouched.',
  // BUG-20260920-005：锁定基准后移到推送完成（正式发布）——merged 未推送三类操作（关联
  // 条目与提交 / 合并入 main / AI 完善）放开，推送完成后禁用并说明已正式发布；旧键
  //「已合并入 main，不允许再 AI 完善」（BUG-20260914-020 merged 禁用口径）随口径迁移清理。
  '已正式发布，不允许再 AI 完善': 'Officially released — AI refine disabled',
  '已正式发布': 'Officially released',
  '已正式发布，条目已锁定': 'Officially released — items locked',
  '已正式发布，范围锁定（如需调整请新建版本）': 'Officially released — scope locked (create a new version for further changes)',
  '已正式发布，不可再合并（如需调整请新建版本）': 'Officially released — no further merges (create a new version for further changes)',
  '合并中，条目不可增删': 'Merging in progress — item changes disabled',
  '此操作不可撤销，请确认后再继续。': 'This action is irreversible — please confirm to continue.',
  // BUG-20260920-006：「合并入 main」入口点击必反馈——aria-disabled 禁用态 title 与点击
  // toast 的真实原因词条（mergeBlockReason 统一求值：合并执行中 / 五步门禁 / 兜底），
  // 分支句见 EN_DYNAMIC。
  '合并中，请勿重复触发': 'Merging in progress — do not trigger again',
  '暂无关联条目：请先在「关联条目与提交」步骤关联': 'No linked items yet: link items in the "Link items & commits" step first',
  '文档尚未编写提交（合并前置：所需文档已完成且最新变化已提交）': 'Docs not written or committed yet (merge prerequisite: required docs complete and latest changes committed)',
  '文档有未提交修改，不得合并（请先提交文档）': 'Docs have uncommitted changes — merge blocked (commit the docs first)',
  '发布范围已变化，文档需重新核对 / 编写并重新提交': 'Publish scope has changed: review / rewrite the docs and commit them again',
  '前置条件未满足': 'Prerequisites not met',
  '未找到该版本（可能已被删除）：请刷新页面后重试': 'Version not found (it may have been deleted): refresh the page and retry',
  '当前处于 detached HEAD，不在 dev：请自行切换回 dev 后重试（不自动切分支）': 'Currently on a detached HEAD, not dev: switch back to dev yourself and retry (no automatic branch switch)',
  // BUG-20260913-005：版本回填弹窗「去新建 XX 会话」入口——既有复制 toast 一并补齐词条
  '✓ 提示词已复制，去 Agent 粘贴执行后把回答粘贴到下方': '✓ Prompt copied — paste it into the Agent, run it, then paste the answer back below',
  '剪贴板不可用：请在提示词文本框中全选（⌘A）并手动复制': 'Clipboard unavailable: select all (⌘A) in the prompt box and copy manually',
  '解析并预览': 'Parse & preview',
  // BUG-20260914-005：分支浏览同步按钮更名「和远端同步」。⟳ 前缀与文案同处一个文本节点，
  // 全文命中需键含前缀；旧键「同步远端」（原值 Sync remote）随更名清理。
  // BUG-20260914-006：分支浏览远端空态区分；BUG-20260914-011 同步改 fetch+push 后，
  // 未同步空态说明随之更新（同步后仍空 = 推送未成功或远端为空），并新增按推送结果细分的
  // 两条空态解释（推送失败 / 无可推分支——main 由发布模块管理不在此推送）。
  // BUG-20260914-017：同步范围（排除 main）常驻说明 + 悬停提示补译（title 原为
  // 词典缺口，英文界面悬停仍为中文）；toast 拼接句见 EN_DYNAMIC。
  // BUG-20260914-018：main 行「通过发布流程推送」徽标与 title 详释两条词条随界面删除一并清理。
  // REQ-20260927-002 选择条目和提交面板整组自动关联：来源徽标（颜色+文字双重区分的文案
  // 部分）与缺省主题占位（静态词条）；区块头 / 折叠行 / 计数等插值句见 EN_DYNAMIC。
  '自动·账本': 'Auto · ledger',
  '自动·归属': 'Auto · attribution',
  '回退·宽口径': 'Fallback · broad-match',
  '（无主题）': '(no subject)',
  // REQ-20261215-003：两个面板副标题词条随候选口径改「已合入」整体更新，
  // 新词条见上方「暂无已合入的条目…」区块（旧待测试口径词条移除）
  // REQ-20261220-001：合回后全量测试运行中的条目标注（列表卡片与详情抽屉状态行同款）
  // 及其悬停提示——标注文案与 title 都是静态整词，中英各一条；结果留痕后标注消失，词条保留
  '全量测试中': 'Full test running',
  '合回后的全量测试正在运行：结果留痕后本标注消失': 'Full test after merge-back is running; this badge disappears once the result is recorded',
  // REQ-20260923-004：删除同步提交反馈的兜底短句（server reason 缺省时前端兜底文案）
  '同步提交失败：请在终端人工补提交该删除差异': 'Sync commit failed: please commit the deletion manually in the terminal',
  '已跳过同步提交': 'sync commit skipped',
  // REQ-20261126-005：删除与关联工作区——确认框说明行（路径单独节点不翻译）、「删除中」
  // 忙态标注、「无法删除」对话框的四种阻止原因 / 处理指引 / 复制按钮（关闭沿用既有词条）
  '该条目有关联的独立工作区，删除时将一并清理：': 'This item has an associated separate workspace; deleting the item also removes it: ',
  '删除中': 'Deleting',
  '工作区里有未提交改动（含未跟踪文件），暂时无法删除': 'The workspace has uncommitted changes (including untracked files)',
  '工作区里有尚未合入目标分支的独有提交（书签分支可能存有尚未采纳的分析产出）': 'The workspace has commits not yet merged into the target branch (the bookmark branch may hold analysis output that was not adopted)',
  'Git 清理工作区失败': 'Git failed to clean up the workspace',
  '工作区目录无效（不是有效的 git 工作区）': 'The workspace folder is not a valid git workspace',
  '工作区未能清理，暂时无法删除': 'The workspace could not be cleaned up; deletion is blocked for now',
  '条目与工作区均已保留，处理后可回到原入口重新删除。': 'The item and the separate workspace are all kept; after handling it, delete again from the original entry.',
  '复制工作区路径': 'Copy workspace path',
  // REQ-20261216-013：强制删除——被拦对话框的危险按钮与危险二次确认框的后果说明（标题带
  // 编号为插值，见 EN_DYNAMIC 的「强制删除 ◇？」；取消按钮与成功提示沿用既有词条）
  '强制删除': 'Force delete',
  '将丢弃工作区里的全部未提交改动，以及工作分支、书签分支上尚未合入目标分支的提交；整个工作区目录连同条目一并删除，不可恢复。': 'This discards all uncommitted changes in the workspace and the commits on the work and bookmark branches that are not merged into the target branch; the entire workspace folder is deleted together with the item. This cannot be undone.',
  '计划中': 'Planning',
  '合并中': 'Merging',
  '已合并': 'Merged',
  // BUG-20260928-001：「已合并」标签口径后移到文档与翻译合入 main（docsMerge 落账）后；
  // 仅挑选合并完成的中间态标签（版本计划三处状态标签与卡片阶段共用文案）
  '代码已并入 · 文档与翻译未合并': 'Code merged · docs & translation not merged',
  '关键词在版本列表内前端过滤（版本名 / 单号），不发请求': 'Keywords filter the version list client-side (name / item id); no request is made',
  // REQ-20260914-002 分支浏览提交记录搜索（搜索行静态文案；计数 / 空态 / 末页动态拼接见 EN_DYNAMIC）
  // REQ-20260921-002：搜索范围扩展 message / 分支名 / tag（忽略大小写）+ 双模式 radio；
  // 旧键「搜提交说明 / 作者 / hash…」随 placeholder 更新清理
      // REQ-20260921-002 分支浏览提交树双模式搜索（模式 radio 静态文案；计数动态拼接见 EN_DYNAMIC）
  // REQ-20260920-001 分支浏览历史拓扑图（详情区「父提交：」为独立文本节点后接父 hash code 列表，
  // 故为静态键；REQ-20260921-002 树化后详情口径保留，旧键「搜索已隐藏中间提交…」随虚线语义清理）
  // BUG-20260920-002 分支浏览双支并集（merge-base 悬停提示与详情区标注；并集提示行见 EN_DYNAMIC）
  // REQ-20260915-003 构建模块：产品发布入口迁入版本卡片 + 关联条目联合列表搜索分页 +
  // 新建版本上移页签工具行（计数 / 页码 / 无匹配空态动态拼接见 EN_DYNAMIC；
  // 「清空」值不用 Clear/Clear search——与「清除」「清除搜索」的受检唯一值口径错开）
  '清空': 'Reset',
      '关联条目与 commit': 'Linked items & commits',
  '搜索关联条目与 commit': 'Search linked items & commits',
  '搜单号 / 标题 / commit…': 'Search item id / title / commit…',
  '关联条目分页': 'Linked items pagination',
  '创建发布': 'Create release',
  '查看发布记录': 'View release records',
  // BUG-20260928-002 发布区收敛为唯一「发布」入口：发布条禁用原因 / 前往设置 / 守卫 toast
  '前往设置': 'Go to settings',
  '发布中…': 'Publishing…',
  // REQ-20261201-009 发布前 main 全量测试：结果行标签 / 各状态固定文案 / 失败详情开关与说明 / 弹窗进度说明
  'main 全量测试': 'Main full test',
  'main 在测试期间有新提交，本次发布作废': 'main received new commits during the test — this release is void',
  '服务重启，main 全量测试中断，请重新发布': 'Service restarted — the main full test was interrupted; please release again',
  '已跳过 · 项目未配置 test 脚本，未做全量测试': 'Skipped · no test script configured, full test not run',
  '查看失败详情': 'Show failure details',
  '收起失败详情': 'Hide failure details',
  '这不是测试失败，不提 Bug；请重新点击「发布」重新发布。': 'This is not a test failure, so no bug is filed. Click "Release" again to restart.',
  '全量测试超过时限被终止，没有拿到用例结果；处理后重新点击「发布」。': 'The full test was stopped after exceeding the time limit, so no case results are available. Fix the cause and click "Release" again.',
  '未提 Bug': 'No bug filed',
  '仅已合并（merged）的版本计划可发布：请先完成「合并入 main」': 'Only merged version plans can be released: merge into main first',
  '暂无条目：点「＋ 添加条目」纳入需求单 / Bug 单': 'No linked items yet: click "＋ Add items" to include requirement or bug items',
  // REQ-20260921-014 概况页签（详情第 1 步「版本计划」）显式编辑版本名称与描述：
  // 表单标签 / 校验 / 锁定 / 反馈文案；一并补齐所涉行内编辑欠账（悬停提示、空描述占位、
  // 保存成功 toast；失败 toast 拼接句见 EN_DYNAMIC）
  '版本名称': 'Version name',
  '版本描述': 'Version description',
  '版本名称不能为空': 'Version name cannot be empty',
  '版本名称不超过 80 字': 'Version name must be 80 characters or fewer',
  '版本描述不超过 4000 字': 'Version description must be 4000 characters or fewer',
  '版本合并中，暂不可修改': 'Version merge in progress — editing unavailable',
  // REQ-20260921-016：概况描述块头部显式「编辑」按钮 title（REQ-20260921-014 引入时漏登记，
  // 入口迁至描述头后补齐，英文界面悬停不再残留中文）
  '编辑版本名称与描述': 'Edit version name and description',
  '✓ 已保存版本信息': '✓ Version info saved',
  '（无描述）': '(No description)',
  '编辑版本信息': 'Edit version info',
  '点击编辑名称': 'Click to edit the name',
  '点击编辑描述': 'Click to edit the description',
  // BUG-20260915-014 构建模块版本详情「概况 / 发布」页签（发布记录按当前版本就地展示；
  // 读取失败 / 详情失败 / 计划确认等动态拼接见 EN_DYNAMIC）
  '在当前版本详情的「发布」页签查看本版本的发布记录': 'View this version\'s release records in the "Release" tab of its detail pane',
  '正在加载发布记录…': 'Loading release records…',
  '请先完成合并入 main': 'Merge into main first',
  '重试只重新读取记录，不执行任何发布操作。': 'Retry only re-reads the records; it never executes a release.',
  '版本详情页签': 'Version detail tabs',
  '发布记录': 'Release records',
  '运行详情': 'Run details',
  '点击左侧运行查看详情': 'Select a run on the left to view its details',
  '加载运行详情…': 'Loading run details…',
  '运行 ID': 'Run ID',
  '发行版本号': 'Release version number',
  // REQ-20260922-006 版本号 x.y.z + 发布时间：创建表单 / 列表卡片 / 详情头部新文案
  //（「发布于」为复合 meta 行内的片段键，随行内其余片段一起替换）
  '发布于': 'Released at',
  '版本号（x.y.z 语义化格式，留空自动分配）': 'Version number (x.y.z semver format; auto-assigned if empty)',
  '0.1.0（自动递增，可修改）': '0.1.0 (auto-incremented, editable)',
  '官网与文档': 'Website & docs',
  '未提供': 'Not provided',
  '草稿': 'Draft',
  '预检': 'Precheck',
  '等待人工': 'Waiting for manual step',
  '已发布': 'Published',
  '已取消': 'Canceled',
  '预览发布计划': 'Preview release plan',
  '重新冻结': 'Refreeze',
  'main 已前进时按当前 main 重新冻结（旧预检失效后须重新预检）': 'Refreeze from the current main when it has moved (a stale precheck must be re-run)',
  '请先预检（预检不推送 / 不部署）': 'Run the precheck first (it pushes / deploys nothing)',
  '重试失败阶段': 'Retry failed stage',
  '取消后续阶段': 'Cancel remaining stages',
  '刷新状态': 'Refresh status',
  '确认启动发布': 'Confirm & start release',
  '发布计划确认（产品发布）': 'Release plan confirmation (product release)',
  '用户启动即授权以上明确操作；预检不推送、不上传、不部署。取消不会发出任何执行请求。': 'Starting authorizes exactly the operations above; precheck pushes nothing, uploads nothing, deploys nothing. Cancel sends no execution request.',
  // BUG-20260928-002 唯一「发布」入口保留词条（弹窗标题 / 确认按钮 / 版本号补填）；
  // BUG-20260928-012 发布直线流程（运行记录展示模块删除）：检查弹窗 / 结果面板 / 重试 /
  // 本地时间标注（插值句见 EN_DYNAMIC）。旧「启动中… / 空态一键口径 / 预检未通过重试」
  // 词条随模块删除与文案收敛清理。
  '发布二次确认': 'Publish confirmation',
  '确认发布': 'Confirm release',
  '请填写发行版本号（如 1.2.0）': 'Enter a release version number (e.g. 1.2.0)',
  '发行版本号（与版本显示名分开）': 'Release version number (separate from the display name)',
  '1.2.0（实际对外发行号）': '1.2.0 (the actual public version number)',
  '发布前检查': 'Pre-release checks',
  '正在按检查规则检查…': 'Running release checks…',
  '发布检查中…': 'Release checks running…',
  '检查未通过': 'Checks failed',
  '存在不通过项，本次不进入发布；请处理后重新点击「发布」。': 'Some checks failed — publishing will not proceed; resolve them and click "Release" again.',
  '检查已全部通过。': 'All checks passed.',
  '开始检查': 'Start checks',
  '返回': 'Back',
  '✓ 发布成功': '✓ Released',
  '✕ 发布失败': '✕ Release failed',
  '（本地时间）': ' (local time)',
  '尚未发布。': 'Not released yet.',
  // REQ-20261201-010 发布动作清单（结果面板）：步骤状态词、npm 专用重试 / 查询说明、空闲说明
  '等待前一步完成': 'Waiting for the previous step',
  '进行中…': 'In progress…',
  '版本保持未发布。解决后点「重试」（重新检查 → 确认，不跳过确认），从失败的一步继续，已成功的动作不重做。': 'The version stays unpublished. After fixing the cause, click "Retry" (checks → confirm; confirmation is never skipped) to resume from the failed step — steps that already succeeded are not redone.',
  '版本已是「已发布」（main、dev 已推送）。点「重试」只重新上传 npm（先重新检查、再次确认）。': 'The version is already "Published" (main and dev pushed). Click "Retry" to upload to npm only (checks and confirmation run again first).',
  '版本已是「已发布」（main、dev 已推送）。查询确认版本已在仓库即完成；确认前不会重复上传。': 'The version is already "Published" (main and dev pushed). The step completes once the registry confirms the version exists; nothing is re-uploaded before that.',
  '✓ 发布成功，版本计划已更新为「已发布」': '✓ Released — the version plan is now "Published"',
  'npm 发布结果待核对：请在发布页签点「查询版本」': 'npm release result pending verification — click "Query version" in the release tab',
  '正在执行发布动作…': 'Running release actions…',
  // BUG-20261208-002：说明句删除「不构建产品源码、不构建官网仓库」，键随新文案同步；页面侧把
  // 「尚未发布。」拆为独立节点后，长句文本节点与本键精确匹配，英文界面才真正翻译（此前永不命中）。
  '点击「发布」：先按检查规则检查，有不通过项会明确提示且不进入发布；全部通过并二次确认后，依次执行 main 全量测试、写回版本号并提交、打包、推送 main 与 dev 到 origin、把版本计划状态更新为「已发布」、发布到 npm（未配置 npm 时跳过），前一步成功才做下一步；发布时间取置为已发布那一步的时点。': 'Click "Release": checks run first — any failure is reported clearly and publishing stops. After all checks pass and you confirm, the actions run in order: full test suite on main, write the version back and commit, pack, push main and dev to origin, mark the version plan "Published", then publish to npm (skipped when npm is not configured). Each step starts only after the previous one succeeds. The release time is taken when the plan is marked "Published".',
  '✕ 检查未通过，未进入发布': '✕ Checks failed — publishing not started',
  '✓ 检查已全部通过，请二次确认': '✓ All checks passed — confirm to publish',
  '✓ 发布已开始，执行结束后在本页显示结果': '✓ Release started — the result will appear here when it finishes',
  // REQ-20261127-003 npm 发布（已配置 publishConfig.registry 的 Node 项目）：「发布到 npm」
  // 入口 / 确认窗包信息四项 / 发布与查询进度 / 待核对与失败出口（拼接句见 EN_DYNAMIC）。
  '发布到 npm': 'Release to npm',
  'npm 发布': 'npm release',
  '包名': 'Package name',
  '版本': 'Version',
  '仓库': 'Registry',
  '产物': 'Artifact',
  '正在发布到 npm 仓库…': 'Publishing to the npm registry…',
  '正在查询仓库版本…': 'Querying the registry for this version…',
  '查询版本': 'Query version',
  // BUG-20261221-003 发布第⑬步不再由看板自动上传 npm：等待人工上传徽标（运行与步骤同词）、
  // 上传命令指引与查询收口面板、未命中如实提示（命令本身语言无关，不走词条）。旧「补传 npm 包」
  // 入口与两段说明词条随入口下线一并清理。
  '等待人工上传': 'Waiting for manual upload',
  '在终端执行上传后点「查询版本」收口': 'Run the upload in your terminal, then click "Query version" to finish',
  '等待人工上传：复制上方命令在终端执行上传，完成后点「查询版本」收口。': 'Waiting for manual upload: copy the command above, run the upload in your terminal, then click "Query version" to finish.',
  '仓库里还没有这个版本': 'The registry does not have this version yet',
  'npm 上传已跳过：可查询仓库是否已有该版本（只查询不上传）。': 'npm upload was skipped: you can query whether the registry already has this version (query only, no upload).',
  // BUG-20261221-005 发布自动完成跳过条目面板与「补做完成」入口（跳过原因行是服务端数据，
  // 原样透传不翻译；补做结果计数提示带数字插值，见 EN_DYNAMIC）
  '发布自动完成跳过的条目': 'Items the release auto-complete skipped',
  '以下条目发布成功时未能自动完成，原因见各条说明；文档收口提交后可点「补做完成」。': 'These items could not be auto-completed when the release succeeded; commit or clean up their pending docs, then click "Redo auto-complete".',
  '补做完成': 'Redo auto-complete',
  'npm 发布结果待核对': 'npm release result pending verification',
  'npm 发布结果未确认': 'npm release result unconfirmed',
  'npm 发布失败': 'npm release failed',
  '上传结果不明，仓库查询未确认该版本；确认前不会重复提交，可稍后再次查询。': 'Upload result unknown — the registry has not confirmed this version. Nothing is re-submitted before confirmation; you can query again later.',
  '本次未发布到 npm；请处理上方原因后重新点击「发布」。': 'Nothing was published to npm this time; resolve the reason above and click "Release" again.',
  '结果待核对，请先查询仓库': 'Result pending verification — query the registry first',
  '查询确认版本已在仓库才标记已发布；确认前不会重复提交。': 'It is marked published only after the registry confirms the version exists; nothing is re-submitted before confirmation.',
  '✓ npm 包已发布，版本计划已更新为「已发布」': '✓ npm package published — the version plan is now "Published"',
  '✓ 已确认版本在仓库，版本计划已更新为「已发布」': '✓ Version confirmed in the registry — the version plan is now "Published"',
  // REQ-20261210-005 npm 两步验证（EOTP 后的验证面板 / 网页验证等待态 / 验证码入口与提示；
  // 带插值的拼接句见 EN_DYNAMIC）
  'npm 需要两步验证': 'npm requires two-factor authentication',
  '你的 npm 账号开启了两步验证，完成一次验证后上传会自动继续': 'Your npm account has two-factor authentication enabled; complete one verification and the upload continues automatically.',
  '用安全密钥完成验证（浏览器验证）': 'Verify with security key (browser verification)',
  '或输入验证器验证码': 'Or enter an authenticator code',
  '6 位验证码或恢复码': '6-digit code or recovery code',
  '验证并继续上传': 'Verify and continue upload',
  '等待你在浏览器完成验证…': 'Waiting for you to finish verification in the browser…',
  '验证网址：': 'Verification URL: ',
  '请输入验证码后再提交': 'Enter the verification code before submitting',
  '发布已取消：网页验证等待中被取消，已完成的步骤与「已发布」状态保持不变。': 'Release canceled: canceled while waiting for web verification. Completed steps and the "Published" status stay unchanged.',
  // BUG-20261215-011 两步验证面板下方兜底操作区的灰字引语（「重试」「查询版本」按钮与两条
  // 说明文字沿用普通失败形态既有文案，不另立词条）
  '验证无法完成时的兜底：可在终端手动发布同一版本后点「查询版本」收口': 'Fallback when verification cannot be completed: publish the same version from a terminal, then click "Query version" to reconcile',
  // BUG-20261215-009 npm 登录态检查与看板内登录（检查行名称与三态明细静态词 / 失败区「登录 npm」
  // 入口与灰字说明 / 登录面板说明与状态词 / 复制与终端登录指引的静态段；带账号、仓库地址、
  // npm 报错原文的拼接句见 EN_DYNAMIC 同编号区块。「复制」「取消」「关闭」沿用既有词条）
  'npm 登录态': 'npm login state',
  '未能确认，登录态未知': 'Could not confirm — login state unknown',
  '去登录': 'Log in',
  '登录 npm': 'Log in to npm',
  '登录只在本机完成 npm 登录，不会上传；重试只补做 npm 一步。': 'The login only performs the npm login on this machine — nothing is uploaded; "Retry" runs the npm step only.',
  '请在浏览器打开下面的网址完成 npm 登录': 'Open the URL below in your browser to finish the npm login',
  '正在等待 npm 给出登录网址…': 'Waiting for npm to provide the login URL…',
  '等待登录中…': 'Waiting for login…',
  '登录成功': 'Logged in',
  '没有给出登录网址？请改在终端执行': 'No login URL was provided? Run the following in a terminal instead:',
  ' 后回来点「重试」。': ' then come back and click "Retry".',
  '✓ 登录网址已复制': '✓ Login URL copied',
  '剪贴板不可用：请手动选中网址复制': 'Clipboard unavailable: select the URL manually and copy it',
  // REQ-20261213-004 发布检查新检查项「依赖版本是否存在」：检查行名称与无插值明细；带计数 /
  // 依赖清单 / npm 报错摘要的拼接句见 EN_DYNAMIC 同编号区块
  '依赖版本是否存在': 'Dependency versions on npm',
  '无 package.json（非 Node 项目），未检测依赖': 'No package.json (not a Node project); dependencies not checked',
  '依赖声明无变化，未查询仓库': 'No dependency changes; registry not queried',
  '未找到合并前基线，已检查全部依赖': 'No pre-merge baseline found; checked all dependencies',
  // REQ-20260929-002 二次确认弹窗发布计划区（步骤文案为服务端动态拼接，见 EN_DYNAMIC）
  '发布计划': 'Release plan',
  '当前版本未合并，请先完成合并入 main。': 'This version is not merged yet — merge into main first.',
  '发布成功：版本计划标签已更新为「已发布」，发布计划已锁定、不允许再修改（关联条目与提交 / 合并入 main / AI 完善 / 文档合并等不可再调整，如需调整请新建版本）。': 'Release succeeded: the version plan chip now reads "Published" and the plan is locked — no further edits (linked items & commits, merge into main, AI refine, docs merge, etc.). Create a new version plan for any changes.',
  // REQ-20260911-009 设置页「Git 工作流」分区（主操作后经 REQ-20260920-002 改为切换导向；分区键现位于文件头 REQ-20261031-001 设置区块）
  '正在获取 Git 状态…': 'Loading Git status…',
  '当前分支：—（不是 git 仓库）': 'Current branch: — (not a git repository)',
  '已存在': 'exists',
  '未创建': 'not created',
  // BUG-20260912-001：状态行拆段（分支名/状态词各成独立文本节点）后按段翻译，
  // 整句动态键「当前分支：◇ · dev 分支：◇」因捕获组不翻译而移除（英文残留中文）。
  '当前分支：': 'Current branch: ',
  '· dev 分支：': '· dev branch: ',
  '已在 dev 分支': 'On the dev branch',
  // REQ-20260920-002 主操作由「初始化 dev 分支」改为切换导向「切换至 dev 分支」，
  // 旧键「初始化 dev 分支」随实现移除
  '切换至 dev 分支': 'Switch to dev branch',
  '项目不是 git 仓库：请先在终端完成 git 初始化（新项目可经 atb init 自动初始化）。': 'The project is not a git repository: initialize git in the terminal first (new projects are initialized automatically via atb init).',
  // REQ-20260916-007 设置页「数据布局迁移」分区（旧布局一键迁移到 data/ + runtime/）
  // BUG-20260920-001：派发设置失败改局部显示——新增「派发设置」分区标题（错误区卡片）
  '派发设置': 'Dispatch settings',
  '将在项目根 agent-team-board/ 创建数据目录：条目文档在 data/ 随代码进 git，运行数据在 runtime/ 本地留存不提交。': 'Creates the data directory at agent-team-board/ in the project root: item documents in data/ are committed with git; runtime data in runtime/ is kept locally and never committed.',
  '数据布局迁移': 'Data layout migration',
  '正在检测数据布局…': 'Detecting data layout…',
  '用户数据（条目文档）在 agent-team-board/data/ 随 git 提交；应用数据（状态、账本）在 agent-team-board/runtime/ 本地留存、不进 git。': 'User data (item documents) lives in agent-team-board/data/ and is committed with git; application data (statuses, ledgers) lives in agent-team-board/runtime/, kept locally and never committed.',
  '一键迁移到新布局': 'Migrate to the new layout',
  '已是新布局': 'Already on the new layout',
  '无可迁移数据': 'Nothing to migrate',
  '迁移到新布局？': 'Migrate to the new layout?',
  '条目文档将移动到 agent-team-board/data/（git mv 保留历史并继续提交）；运行数据（状态、账本、设置）移到 agent-team-board/runtime/ 并停止提交（本地保留）。迁移不自动提交，变更随下一次提交入库。操作幂等，失败不会损坏数据。': 'Item documents move to agent-team-board/data/ (git mv keeps history and stays committed); runtime data (statuses, ledgers, settings) moves to agent-team-board/runtime/ and stops being committed (kept locally). Migration does not auto-commit; changes land with the next commit. The operation is idempotent and failures never corrupt data.',
  '开始迁移': 'Start migration',
  '正在迁移…': 'Migrating…',
  '✓ 已迁移到新布局（条目文档进 data/，应用数据本地留存）': '✓ Migrated to the new layout (item documents in data/, application data kept locally)',
  '无需迁移': 'nothing to migrate',
  // （REQ-20260912-001 / REQ-20260916-005 的 Git 工作流职责描述句随 REQ-20261031-001 单屏面板化下线：
  //   面板只保留状态与操作，分支协作说明由仓库文档承载，词典键同步删除。）
  // REQ-20260920-002 确认 / 执行 / 结果反馈同步改为切换导向（dev 不存在先创建再切换在正文言明）；
  // 旧初始化导向词条（正在创建并切换到… / 初始化 dev 分支？ / 初始化并切换 / 已就绪 toast）随实现移除。
  '正在切换至 dev 分支…': 'Switching to the dev branch…',
  '切换至 dev 分支？': 'Switch to the dev branch?',
  '将把整个项目工作区切换至 dev 分支。若 dev 不存在，将先创建再切换。仅本地操作，不 push。': 'Switches the whole project workspace to the dev branch. If dev does not exist yet, it is created first and then switched to. Local operations only, no push.',
  '切换至 dev': 'Switch to dev',
  '✓ 已切换至 dev 分支': '✓ Switched to the dev branch',
  // REQ-20261210-010 Git 工作流面板「独立工作区（worktree）说明」折叠区：摘要行 + 四段正文
  // （说明讲机制本身，正常仓库与非 git 仓库共用同一份；段落里的尖括号为正文事实词原文）
  '独立工作区（worktree）说明': 'Separate workspace (worktree) notes',
  '每张开发中的条目有独立工作区：认领时以 dev 最新提交为起点，在 <项目目录>-worktrees/<条目编号>/ 检出，工作分支为 atb/<条目编号>；开发改动只落工作区，看板主目录保持干净。': 'Each item in development has its own separate workspace: when claimed it is checked out at <project dir>-worktrees/<item id>/ from the latest commit on dev, with the working branch atb/<item id>; development changes stay in the workspace only and the board folder remains clean.',
  '上报完成时改动整理成提交并快进合回 dev，合回后删除工作区。': 'When development is reported, the changes are gathered into commits and fast-forward merged back into dev; the workspace is removed after the merge.',
  '无法正常收口或交回分析时，现场提交到书签分支 atb/parked/<条目编号>，工作区保留，复工后继续使用。': 'If close-out fails or the item is returned to analysis, the changes are committed as-is to the bookmark branch atb/parked/<item id> and the workspace is kept for resuming.',
  '工作区登记在 runtime/workspaces/，仅本机留存，不推送远端；删除条目时会一并清理关联工作区。': 'Workspaces are registered in runtime/workspaces/, kept on this machine only and never pushed to a remote; deleting an item also cleans up its workspace.',
  '待接受': 'Pending',
  '已接受': 'Accepted',
  '已计划': 'Planned',
  '开发中': 'Developing',
  '已合入': 'Merged',
  '已完成': 'Done',
  '全选': 'Select all',
  '关闭': 'Close',
  '搜需求 / Bug / 文档…': 'Search reqs / bugs / docs…',
  '⚑ Agent 已上报完成，请人工测试。': '⚑ Agent reported completion; please test manually.', // BUG-20261129-006：通知不再带自报覆盖率；REQ-20261215-003 起仅开发中条目显示
  'Agent 开发中（含已上报未合回）': 'Agent in progress (reported items included)',
  '代码已合回 dev，等待随版本发布；只能随发布自动完成或取消合入': 'Merged into dev, waiting for a release; completes automatically with a release or via Cancel merge',
  'CLI 入口': 'CLI entry',
  'CLI 路径': 'CLI path',
  'Codex 后台自动派发：每项直接启动独立 codex exec 会话，事件与错误日志落盘、进程受管回收，结果在看板查看。': 'Codex background auto-dispatch: each item starts an isolated codex exec session; events and error logs are persisted, processes are reaped, and results are viewed on the board.',
    'Electron 壳': 'Electron shell',
  'Profile 文件': 'Profile file',
  'package.json 等根级文件': 'Root-level files such as package.json',
      '· 已暂停': '· paused',
  '· 已请求暂停': '· pause requested',
  '· 待启动': '· prepared',
  '· 待核对': '· needs review',
  '· 按记录配置请求，实际模型未返回': '· requested per record; actual model not returned',
  '· 排队中': '· queued',
  '· 模型': '· model',
  '· 运行时确认': '· runtime confirmed',
  '← 上一条': '← Previous',
  '↩ 移出计划': '↩ Remove from plan',
  '↩ 驳回完成': '↩ Reject completion',
  '↩ 驳回接受': '↩ Reject acceptance',
  '▶ AI 分析': '▶ AI analysis',
  '▶ AI 开发': '▶ AI development',
  '⚠ 文件视图组件（banner.js / highlight.js）未加载': '⚠ File view components (banner.js / highlight.js) not loaded',
  '✎ 修改': '✎ Edit',
  '✓ 接受': '✓ Accept',
  '✓ 确认完成': '✓ Confirm done',
  // REQ-20260927-003 退回已计划（详情页开发中条目回退按钮 + data-label + 禁用 tooltip）
  '↩ 退回已计划': '↩ Back to planned',
  '退回已计划': 'Back to planned',
  // REQ-20261204-005 已上报条目直退已接受（详情页已上报开发中条目按钮 + data-label；禁用 tooltip 沿用上行既有词条）
  '↩ 退回已接受（交回分析）': '↩ Back to accepted (return for analysis)',
  '退回已接受（交回分析）': 'Back to accepted (return for analysis)',
  '待人工决策中，请在『待人工确认』补齐决策后复工': 'Awaiting human decisions: answer them under "Pending human decisions" and resume',
  '✕ 关闭': '✕ Close',
  '➤ 移入计划': '➤ Add to plan',
  '「暂停后续领取」只阻止领取下一项（当前项继续）；立即停止正在运行的工具请到 Zcode 原生任务界面操作。': '"Pause next pickup" only stops claiming the next item (the current one continues); to stop running tools immediately, use the Zcode native task view.',
  '一次只关一层；关闭后恢复至打开入口': 'Closes one layer at a time; focus returns to the opener',
  '上传图片': 'Upload images',
  '下一条 →': 'Next →',
  '不在此收集任何密钥；沿用本机 codex 登录与模型配置。': 'No secrets are collected here; local codex login and model config are reused.',
  '不在目录中也可输入（标注尚未验证）': 'You can also type a value not in the catalog (marked unverified)',
  '不存在': 'Missing',
  '不换行': 'No wrap',
  '不随顶栏项目选择变化': 'Does not follow the top-bar project selection',
  '业务源码': 'Business source',
  '✓ 已保存批量任务设置（流转开关仅对后续完善回执生效）': '✓ Batch task settings saved (flow toggle affects only future refine receipts)',
  '✓ 已保存运行配置（模型设置将用于后续新执行；进行中的执行与续跑保持原设置）': '✓ Run config saved (model settings apply to future runs; running runs and resumes keep the original)',
  '✓ 已初始化 agent-team-board/': '✓ Initialized agent-team-board/',
  '✓ 自动派发已开启：将串行处理已计划条目（最旧优先）': '✓ Auto dispatch enabled: planned items will be processed serially (oldest first)',
  '个在工作的批量任务': 'active batch tasks',
  '主调度提示词（在本项目的 Agent 会话粘贴发送，提示词通用）：': 'Dispatch prompt (paste into an Agent session of this project; the prompt is agent-agnostic):',
  '仅待接受条目可改': 'Only pending items can be edited',
  '仅显示最近 2 条；其余条目仍在本轮处理范围内，实际领取顺序不变。': 'Only the latest 2 shown; the rest remain in this round and their pickup order is unchanged.',
  '仅显示部分结果（每类前 50 条），请缩小关键词': 'Partial results only (top 50 per category); narrow the keywords',
  // 「从想法到验收，跟进每一项工作」（需求模块副标题）随 REQ-20261124-001 布局调整删除
  '以已计划队列（最旧优先）重建任务并复制提示词': 'Rebuild the task from the planned queue (oldest first) and copy the prompt',
  '以当前已完成候选创建新任务并复制提示词': 'Create a new task from current done candidates and copy the prompt',
  '以当前已接受未完善候选创建新任务': 'Create a new task from current accepted-but-unrefined candidates',
  '以新配置重试本项': 'Retry this item with the new config',
  '任务': 'Tasks',
  '任务已人工终止：本轮全部处理记录已保留；在途子代理请在对应子代理会话人工停止。': 'Task aborted manually: all processing records of this round are kept; stop in-flight subagents manually in their own sessions.',
  '任务已人工终止：本轮全部处理记录已保留；在途子代理请在对应子代理会话人工停止；终止后可立即「启动新一轮」。': 'Task aborted manually: all processing records of this round are kept; stop in-flight subagents manually in their own sessions. You can "Start a new round" right away.',
  '任务已创建，但复制失败：请在下方选中提示词手动复制，或点「重新复制」（不会产生新任务）': 'Task created, but copying failed: select the prompt below and copy manually, or click "Recopy" (no new task is created)',
  '任务已创建，但复制失败：请在提示词分区手动复制，或点「重新复制」（不会创建新任务）': 'Task created, but copying failed: copy the prompt manually from the prompt pane, or click "Recopy" (no new task is created)',
  '任务已创建，但复制失败：请展开提示词手动复制': 'Task created, but copying failed: expand the prompt and copy it manually',
  '任务已创建，但复制失败：请展开提示词手动复制，或点「重新复制」（不会创建新任务）': 'Task created, but copying failed: expand the prompt and copy it manually, or click "Recopy" (no new task is created)',
  '任务已收尾：待完善队列已清空（条目保持已接受）。': 'Task wrapped up: the refine queue is empty (items stay accepted).',
  '任务已收尾：本轮待处理队列已清空。': 'Task wrapped up: this round\'s pending queue is empty.',
  '任务已终止': 'Task aborted',
  // REQ-20261212-002 布局迁移：任务模块左缘竖向导航（aria-label），口径对齐 REQ-20261207-004
  // 的发布模块左缘导航（该导航已随 BUG-20261221-010 退役，对应键已删）
  '任务模块导航': 'Task module navigation',
  '任务面板': 'Task panel',
  '会话 ID': 'Session ID',
  '会话数据': 'Session data',
  '保存': 'Save',
  '保存中…': 'Saving…',
    '保存并切换': 'Save and switch',
    '保存配置': 'Save config',
  '候选：已完成': 'Candidates: done',
  '候选：已接受未完善': 'Candidates: accepted, not refined',
  '停止': 'Stop',
  '停止中…': 'Stopping…',
  '停止当前执行': 'Stop the current run',
  '停止请求已发出：显示「停止中」，确认回收后转为已中断': 'Stop request sent: shows "Stopping"; turns interrupted once the process is reaped',
  '允许非 Git 项目执行': 'Allow non-Git projects',
  '先请求中断，确认回收后显示「已中断」；收尾未确认不放锁、不派下一项。': 'It first requests an interrupt and shows "Interrupted" once reaped; until cleanup is confirmed, no lock is released and no next item is dispatched.',
  '全不选': 'Select none',
  '全不选：仅取消当前筛选档的勾选': 'Select none: clears checkboxes in the current lane only',
  '全局': 'Global',
  '全局任务': 'Global tasks',
  '全局任务列表': 'Global task list',
  '全局任务（跨项目）': 'Global tasks (cross-project)',
  '全局总览聚合所有已注册项目的批量任务。请先在顶栏「＋ 新建」旁的项目选择器打开 / 注册项目，或运行': 'The global overview aggregates batch tasks across registered projects. Open/register a project via the project selector next to "+ New" in the top bar, or run',
  '全部': 'All',
  '全部类型': 'All types',
  '全部项目的批量任务（跨项目总览）': 'Batch tasks of all projects (cross-project overview)',
  '关键词在下方面板内前端过滤（编号 / 标题 / 执行器），不发请求': 'Keywords filter the panel below on the client (ID / title / executor); no request is sent',
  '关键词已保留：点击「重试」用当前词重新搜索，或修改关键词后再试。': 'Keywords kept: click "Retry" to search again with the current terms, or edit them first.',
  '关闭全局任务面板': 'Close the global tasks panel',
  '关闭全局任务（Esc）': 'Close global tasks (Esc)',
  '关闭大图预览': 'Close the image preview',
  '关闭快捷键帮助': 'Close the shortcut help',
  '关闭新建面板': 'Close the new-item panel',
  '关闭最上层可关闭面板': 'Close the topmost closable panel',
  '关闭确认弹窗': 'Close the confirmation dialog',
  '关闭编辑面板': 'Close the edit panel',
  '关闭项目管理面板': 'Close the project management panel',
  '关闭（Esc）': 'Close (Esc)',
  '关闭（等于取消）': 'Close (same as cancel)',
  '其他目录': 'Other directories',
  '其他项目': 'Other projects',
  '准备中': 'Preparing',
  '切换': 'Switch',
  '切换中…': 'Switching…',
  '切换项目看板': 'Switch project board',
  '列表排序': 'Sort list',
  '列表排序（更新 / 创建 / 单号）': 'Sort list (updated / created / ID)',
  '创建': 'Create',
  '创建中…': 'Creating…',
  '创建失败：看板服务版本过旧，提交会丢弃截图。请在终端运行 atb serve 自动重启过旧服务，然后重试': 'Create failed: the board service is outdated and submitting would drop screenshots. Run "atb serve" in a terminal to restart it, then retry',
  // REQ-20261210-008 反馈面板带截图提交的旧服务拦截文案（面板错误行就地展示；中文含「版本过旧」
  // 与「atb serve」指引，与新建表单同思路、反馈场景专属措辞）
  '反馈未提交：看板服务版本过旧，提交会丢弃截图。请在终端运行 atb serve 自动重启过旧服务，然后重试': 'Feedback not submitted: the board service is outdated and submitting would drop screenshots. Run "atb serve" in a terminal to restart it, then retry',
  '创建并接受': 'Create & accept',
  '创建数据目录，需求与 Bug 随代码进 git。': 'Creates the data directory; requirements and bugs go into git with the code.',
  '初始化': 'Initialize',
  '初始化 = 在新目录创建看板数据；导入 = 加入已有看板数据的项目；移出仅移出列表，目录与文档保留。': 'Initialize = create board data in a new directory; Import = add a project that already has board data; Remove only drops it from the list — the directory and documents are kept.',
  '初始化、导入或移出项目': 'Initialize, import, or remove projects',
  '初始化、导入或移出项目；移出仅移出列表，目录与文档保留': 'Initialize, import, or remove projects; removing only drops the list entry — directory and documents are kept',
  '初始化一个项目目录，或导入已有看板数据的项目；移出过的项目可随时重新导入。': 'Initialize a project directory, or import a project that already has board data; removed projects can be re-imported anytime.',
  '初始化中…': 'Initializing…',
  '初始化项目（在新目录创建看板数据）': 'Initialize project (create board data in a new directory)',
  '删除': 'Delete',
  '刷新配置': 'Refresh config',
    '加载中…': 'Loading…',
  '加载更多日志': 'Load more logs',
  '单号': 'ID',
  '单项时限（分钟）': 'Per-item time limit (minutes)',
  '历史记录未记录': 'Not recorded in history',
  '历史记录未记录（创建于模型配置记录之前）': 'Not recorded in history (created before model-config logging)',
  '原文：': 'Source: ',
  '去新建 Codex 会话': 'New Codex session',
  '去新建 Zcode 会话': 'New Zcode session',
  'Zcode 工作区': 'the Zcode workspace',
  'Codex 新会话': 'a new Codex session',
  '双击查看大图': 'Double-click to enlarge',
  '发布': 'Release',
  '取消': 'Cancel',
  '受阻': 'Blocked',
  '可留空，后续补充': 'Optional; can be filled in later',
  '启动': 'Start',
  '启动 = 创建任务并复制主调度提示词（复制成功 ≠ 执行中，登记运行后才算执行中）；提示词通用，可在任意一种 Agent 会话粘贴执行；条目保持 accepted，不占实施互斥。': 'Start = create the task and copy the dispatch prompt (copied ≠ running; it counts as running only after the run is registered). The prompt is agent-agnostic — paste it into any Agent session. Items stay accepted and do not take the implementation mutex.',
  '启动中': 'Starting',
  '启动新一轮': 'Start a new round',
  '图片加载中…': 'Loading image…',
  '在新标签页打开交互演示': 'Open the interactive demo in a new tab',
  '在项目内初始化看板。': 'Initialize the board inside the project.',
  '基本信息': 'Info',
  '处理中': 'Processing',
  '处理中…': 'Processing…',
  '复制': 'Copy',
  '复制失败，请手动复制': 'Copy failed; please copy manually',
  '复制失败，请手动复制提示词': 'Copy failed; please copy the prompt manually',
  '复制问题与背景': 'Copy questions and background',
  '复制标题、背景、问题和当前答复，贴到 Agent 中分析': 'Copy the title, background, questions, and current answers to share with an agent',
  '已复制问题和背景': 'Questions and background copied',
  // REQ-20261203-004 加载答案按钮与反馈文案（成功带数字的拼接句见 EN_DYNAMIC）
  '加载答案': 'Load answers',
  '加载答案：读取问题文件 confirm-answers.md，把各题答复回填到输入框（只改显示不落盘，保存草稿或确认并继续后才生效）': 'Load answers: read confirm-answers.md and fill each answer back into the form (display only — save draft or confirm & continue to apply)',
  '问题文件不存在：请先让 Agent 按复制提示词把答复写入问题文件 confirm-answers.md 后重试': 'Answer file not found — ask the Agent to write the answers into confirm-answers.md as instructed by the copied prompt, then retry',
  '问题文件格式不合法：未解析出任何问题答复（每题一节：## 问题ID，其下「答复：」一行，必要时「补充说明：」一行）': 'Invalid answer file: no answers parsed (one section per question — "## QuestionID" heading, with a "答复：" line, and optionally "补充说明：")',
  '问题文件里没有与当前问题对应的答复': 'The answer file has no answers matching the current questions',
  // REQ-20261207-003 人工决策面板加载答案（hold-answers.md 独立问题文件，文案与分析面板分开）
  '加载答案：读取条目问题文件 hold-answers.md，把各题答复与补充说明回填到输入框（只改显示不落盘，保存决策后才生效）': 'Load answers: read hold-answers.md and fill each answer and note back into the form (display only — takes effect after saving the decision)',
  '问题文件不存在：请先让 Agent 按复制提示词把答复写入问题文件 hold-answers.md 后重试': 'Answer file not found — ask the Agent to write the answers into hold-answers.md as instructed by the copied prompt, then retry',
  '复制失败，请手动框选': 'Copy failed. Please select the text manually.',
  '复制失败，请手动框选单号': 'Copy failed; please select the ID manually',
  '复制失败，请手动框选完整提交号': 'Copy failed; please select the full commit hash manually',
  '复制失败：请手动选中提示词文本复制': 'Copy failed: please select the prompt text and copy it manually',
  '复制续接提示词': 'Copy continuation prompt',
  '复制路径': 'Copy path',
  '失败': 'Failed',
  '失败的项目已保留在列表中，可重新检测后重试。': 'Failed projects are kept in the list; re-check and retry.',
  '子代理会话': 'Subagent session',
  '子代理模式（提示词通用，任意 Agent 会话可执行）': 'Subagent mode (agent-agnostic prompt; any Agent session can run it)',
  '子代理正在完善本文档；点击查看 AI 分析面板': 'A subagent is refining this document; click to view the AI analysis panel',
  '存在': 'Present',
  '完善中': 'Refining',
  '完善完成后自动转入计划': 'Auto-move to plan after refining',
  '实时连接：每 2 秒自动刷新': 'Live connection: auto-refreshes every 2s',
  '客户端检测失败：无法确认本机 Zcode / Codex 是否可用': 'Client detection failed: cannot confirm whether Zcode / Codex is available on this machine',
  '导入中…': 'Importing…',
  '导入项目': 'Import project',
  '导入项目（加入已有看板数据的项目）': 'Import project (add a project that already has board data)',
  '将先请求中断，确认回收后才释放占用。': 'It first requests an interrupt; the slot is released only after the process is confirmed reaped.',
  '将在': 'Will create',
  '尚无最终回复': 'No final reply yet',
  '尚无注册项目': 'No registered projects',
  '尚无测试报告（条目未上报）': 'No test report yet (item not reported)',
  '尚未创建，开发阶段补充。': 'Not created yet; to be added during development.',
  '尚未检测目录存在性。': 'Directory existence not checked yet.',
  '尚未进行真实验证（验证会产生一次模型请求，仅按钮触发）。': 'Not verified for real yet (verification issues one model request and is button-triggered only).',
  '尚未验证（目录未收录或未加载；验证按钮可真实触发一次）': 'Unverified (not in the catalog or not loaded; the verify button can trigger one real check)',
  '尝试次数': 'Attempts',
  '已上报': 'Reported',
  '已中断': 'Interrupted',
  '已人工确认完成': 'Manually confirmed done',
  '已保存，仅对后续启动的任务生效': 'Saved; affects only tasks started afterwards',
  '已关闭自动派发：当前执行完成后停止派发': 'Auto dispatch off: dispatching stops after the current run finishes',
  '已出局': 'Dropped out',
  '已到末尾': 'End of list',
  '已加入本轮重试队列': 'Added to this round\'s retry queue',
  '已加载设置': 'Settings loaded',
  '已加载设置（未配置，按默认生效）': 'Settings loaded (unset; defaults apply)',
  // REQ-20261203-001 任务设置「测试运行器」分区与用例卡「运行整个文件」操作
  '测试运行器': 'Test runners',
  '自动推断不出测试位置时，按此处声明执行。': 'When test locations cannot be inferred automatically, the declarations below apply.',
  '测试目录（每行一个仓库根相对路径）': 'Test directories (one repo-relative path per line)',
  'Swift target（可选，逗号分隔）': 'Swift targets (optional, comma-separated)',
  // REQ-20261218-001：Python 命令配置随 Python 运行器下线移除，scheme / destination（无读取
  // 方）不再显示——三者文案词条一并清理；技术栈提示行按识别结果二选一（带栈名的列举为
  // 技术栈标识，不翻译）
  '未识别到技术栈，其他配置项不适用': 'No tech stack detected; other options do not apply',
  // REQ-20261216-009 测试运行器分区新增 TypeScript 测试命令字段与推断说明
  'TypeScript 测试命令（可选）': 'TypeScript test command (optional)',
  '留空按项目清单推断（声明 tsx 时为 node --import tsx --test）；缺 tsx 时用例按无法运行处理并提示排查': 'Leave empty to infer from the project manifest (node --import tsx --test when tsx is declared); without tsx, TypeScript cases are reported as not runnable with troubleshooting hints',
  '已保存测试运行器设置': 'Test runner settings saved',
  '运行整个文件': 'Run whole file',
  '已取消，项目列表未变更。': 'Cancelled; the project list is unchanged.',
  // BUG-20260916-003 任务面板处理记录：已取消的受阻回执标注（'已取消' 通用词条另有收录）
  '已取消（随条目完成关闭）': 'Canceled (closed with item completion)',
  '已取消（条目已完成）': 'Canceled (item completed)',
  '已处理': 'Processed',
  '已复制 ✓': 'Copied ✓',
  '已复制提示词；请在当前项目的 Agent 会话粘贴发送': 'Prompt copied; paste and send it in an Agent session of this project',
  '已复制续接提示词；新主会话粘贴发送后先核对再继续': 'Continuation prompt copied; in the new dispatch session, verify before continuing',
  '已完善': 'Refined',
  '已归档': 'Archived',
  '已恢复默认清单（源代码目录与条目文档）——仍需保存后生效': 'Default scope restored (source directories and item documents) — still needs saving to take effect',
  '已排入开发计划，开发启动后最旧优先处理': 'Planned; development processes the oldest first',
  '已接受未完善：可由 AI 分析任务补全文档；点击查看 AI 分析面板': 'Accepted but unrefined: an AI analysis task can complete the documents; click to view the AI analysis panel',
  '已接受，可在详情页「移入计划」排入开发计划': 'Accepted; use "Add to plan" in the detail view to schedule it',
  '已是最后一条': 'This is the last item',
  '已是第一条': 'This is the first item',
  '已暂停': 'Paused',
  '已暂停本项目 Codex 自动派发（不自动换模型/降级强度）。修复后在下方「检查设置」「重新验证」，或到执行详情「按原配置恢复本项 / 以新配置重试本项」。': 'Codex auto dispatch is paused for this project (no automatic model fallback or effort downgrade). After fixing, use "Check settings" / "Re-verify" below, or "Resume with original config / Retry with new config" in the run detail.',
  '已暂停，等待恢复': 'Paused, awaiting resume',
  '已注册项目': 'Registered projects',
  '已终止': 'Aborted',
  '已结束': 'Finished',
  '已自动转入计划（planned）': 'Automatically moved to plan (planned)',
  '已计划候选': 'Planned candidates',
  '已请求暂停': 'Pause requested',
  '已释放': 'Released',
  '开启后完善完成即自动移入计划；默认关闭＝人工移入计划。': 'When on, refined items move to the plan automatically; default off = manual planning.',
  '开始时间': 'Started at',
  '开源许可': 'Open-source licenses',
  '异常': 'Abnormal',
  '归属': 'Parent',
  '当前': 'Current',
  '当前执行': 'Current run',
  '当前条目': 'Current item',
  '当前目录路径': 'Current directory path',
  '当前筛选与搜索下没有匹配的任务。': 'No tasks match the current filter and search.',
  '当前筛选与搜索下没有条目。': 'No items match the current filter and search.',
  '当前筛选列表中上一条 / 下一条详情': 'Previous / next detail within the filtered list',
  '当前项目尚未初始化看板': 'This project has no board yet',
  '当前：': 'Current: ',
  '待人工核对': 'Awaiting manual review',
  '待启动': 'Prepared',
  '待启动：请在 Agent 会话粘贴调度提示词': 'Prepared: paste the dispatch prompt into an Agent session',
  '待启动：请在对应项目的 Agent 会话粘贴调度提示词后登记运行': 'Prepared: paste the dispatch prompt into an Agent session of the corresponding project, then register the run',
  '待处理': 'Pending items',
  '待处理 0': 'Pending 0',
  '待完善': 'To refine',
  '待开发': 'To develop',
  '待核对': 'Needs review',
  '待检测': 'To check',
  // 「待确认」唯一定义在下方 EN_CLI（'To verify'——校对建议状态 chip 语义，REQ-20260924-006；
  // BUG-20260925-003 收口：此处旧值 'To confirm' 无独立渲染点，删除消除双定义歧义）
  '快捷键': 'Shortcuts',
  '快捷键 ?': 'Shortcuts ?',
  '快捷键 ←': 'shortcut ←',
  '快捷键 →': 'shortcut →',
  '快捷键说明（按 ? 打开）': 'Shortcut help (press ?)',
  '恢复后续领取': 'Resume pickup',
  '恢复默认（源代码目录与条目文档）': 'Restore defaults (source directories and item documents)',
  '或直接 ⌘V 粘贴': 'or paste with ⌘V',
  '或直接打开您使用的 Agent 客户端手动新建会话并粘贴提示词': 'or open your agent client directly, start a session manually and paste the prompt',
  '截图大图预览': 'Screenshot preview',
  '截图（可选）': 'Screenshots (optional)',
  // REQ-20261210-008 反馈面板截图区：标题标签与反馈场景专属空态提示（上传 / 查看大图 / 双击
  // 查看大图 / 格式与大小与张数校验文案沿用既有词条，不重复登记）
  '截图': 'Screenshots',
  '粘贴或选择图片，随反馈一并提交（png / jpg / webp 等，单张 ≤ 8MB）': 'Paste or choose images; they are submitted with the feedback (png / jpg / webp etc., ≤ 8MB each)',
  '所有项目的批量任务均已收尾': 'All batch tasks across projects have wrapped up',
  '到各项目的任务模块（「任务」页签）可启动新的 AI 开发 / AI 分析任务（AI 总结到发布模块「文档编写」页启动）；新任务登记运行后会自动出现在这里。': 'Open the Tasks module of each project (the "Tasks" tab) to start new AI development / AI analysis tasks (start AI summary from the "Docs writing" step in the release module); newly registered runs appear here automatically.',
  '打开文件': 'Open file',
  '打开本快捷键帮助': 'Open this shortcut help',
  '打开目录': 'Open directory',
  '终止 AI 分析任务？': 'Abort AI analysis task?',
  '终止 AI 开发任务？': 'Abort AI development task?',
  // REQ-20260924-002：AI 总结 / AI 翻译面板终止任务（确认标题 / 正文 / 按钮 title）
  '终止 AI 总结任务？': 'Abort AI summary task?',
  '终止 AI 翻译任务？': 'Abort AI translation task?',
  '确认后本轮任务中断收尾：残留「正在总结」回退待处理、已总结文件保留，独立锁释放，可立即重新启动续跑。在途执行子代理需在对应 Agent 会话人工停止。': 'After confirming, this round is wound up as interrupted: files stuck on "summarizing" revert to pending, summarized files are kept, the independent lock is released, and you can restart and resume right away. Stop in-flight subagents manually in their own Agent sessions.',
  '确认后本轮任务中断收尾：残留「正在翻译」回退待处理、已翻译文件保留，独立锁释放，可立即重新启动续跑。在途执行子代理需在对应 Agent 会话人工停止。': 'After confirming, this round is wound up as interrupted: files stuck on "translating" revert to pending, translated files are kept, the independent lock is released, and you can restart and resume right away. Stop in-flight subagents manually in their own Agent sessions.',
  '中断收尾：残留「正在总结」回退、已完成文件保留、释放独立锁 summary；在途子代理需在对应会话人工停止': 'Winds up as interrupted: files stuck on "summarizing" revert, completed files are kept, the independent lock summary is released; stop in-flight subagents manually in their own sessions',
  '中断收尾：残留「正在翻译」回退、已完成文件保留、释放独立锁 translate；在途子代理需在对应会话人工停止': 'Winds up as interrupted: files stuck on "translating" revert, completed files are kept, the independent lock translate is released; stop in-flight subagents manually in their own sessions',
  '执行中': 'Running',
  '执行器已暂停': 'Executor paused',
  '执行日志': 'Run log',
  '执行状态': 'Run status',
  '执行状态待核对': 'Run status needs review',
  '批量任务': 'Batch tasks',
  'AI 分析': 'AI analysis',
  // REQ-20260914-001 挂起确认（自动提交不完整 / AI 分析问题）：任务页卡片 + 统一侧拉面板
  '待人工确认提交': 'Pending commit confirmation',
  '待人工确认分析': 'Pending analysis confirmation',
  '部分提交，开发未完成': 'Partially committed — development not complete',
  '部分提交，开发未完成——文档或部分文件提交不构成完成': 'Partially committed — development not complete; docs or partial files do not count as done',
  '查看并确认': 'Review & confirm',
  '重新核验': 'Re-verify',
  '正在核验提交与测试…': 'Verifying commits & tests…',
  '保持挂起': 'Keep suspended',
  '确认并继续': 'Confirm & continue',
  '保存草稿': 'Save draft',
  '已确认恢复': 'Confirmed & resumed',
  '已确认续跑': 'Confirmed & continuing',
  '确认中…': 'Confirming…',
  '已入库': 'Committed',
  '未提交': 'Uncommitted',
  '查看差异': 'View diff',
  // REQ-20260916-006 差异语义渲染（视图切换 / 新文件标注）
  '统一': 'Unified',
  '并排': 'Side-by-side',
  '视图切换': 'View switcher',
  '（新文件，未纳入版本控制）': '(new file, not tracked in Git)',
  '差异': 'Diff',
  '文件': 'File',
  '状态': 'Status',
  '挂起确认': 'Suspension confirmation',
  '核对后确认：核验通过才恢复队列': 'Review then confirm: the queue resumes only after verification passes',
  '核对文件与差异后确认：服务端将重新核验、补交并验证测试，通过后恢复队列': 'Review files & diffs, then confirm: the server re-verifies, supplements commits and runs tests before resuming the queue',
  '逐项作答后确认：答案回传当前条目继续分析，未决问题清零才处理下一条': 'Answer each question, then confirm: answers return to the current analysis; the next item starts only after all questions are settled',
  '逐项作答后确认：答案回传当前条目继续分析，未决问题清零才处理下一条': 'Answer each question, then confirm: answers return to the current analysis; the next item starts only after all questions are settled',
  '正在读取挂起详情…': 'Loading suspension details…',
  '已保持挂起：现场与队列暂停保留（取消队列须显式终止任务或恢复领取）': 'Kept suspended: the scene and queue pause remain (cancelling the queue requires an explicit action)',
  '处理说明（保持挂起时记录；确认时可留空）': 'Handling note (recorded when kept suspended; optional on confirm)',
  '处理说明（保持挂起时记录）': 'Handling note (recorded when kept suspended)',
  '如：已核对归属，整文件归本单': 'e.g. ownership reviewed; the whole file belongs to this item',
  '请至少填写或选择一项再保存草稿': 'Fill in or select at least one answer before saving the draft',
  '草稿已保存：必答已齐，可「确认并继续」': 'Draft saved: all required answers in place — you can "Confirm & continue"',
  '请完成作答后再确认': 'Complete the answers before confirming',
  '推荐': 'recommended',
  '（推荐）': '(recommended)',
  '（选答）': '(optional)',
  '选择方案，可在此补充意见': 'Pick an option; add remarks here if any',
  '人工答复（必答）': 'Human answer (required)',
  '问题': 'Questions',
  '（与 HEAD 一致：无差异——可能已补交入库）': '(identical to HEAD: no diff — likely already supplemented)',
  // REQ-20260914-001 补充：卡片 / 面板 / 反馈片段（coverage 拆分片段逐一登记）
  '待确认提交': 'pending commit confirmation',
  '待确认分析': 'pending analysis confirmation',
  '分析问题待人工确认，队列已挂起': 'analysis question awaiting confirmation; queue suspended',
  '自动提交不完整，队列已挂起': 'auto-commit incomplete; queue suspended',
  '关闭挂起确认面板': 'Close suspension confirmation panel',
  '可留空': 'optional',
  '无需补交（已完整入库）': 'nothing to supplement (already fully committed)',
  '尚未核验：确认时将自动重新核验并运行测试': 'Not verified yet: confirmation re-verifies and runs tests automatically',
  '正在读取差异…': 'Loading diff…',
  '未通过': 'failed',
  '见卡片与面板明细': 'see the card and panel details',
  '见面板明细': 'see the panel details',
  '· 历史账本恢复': '· recovered from the historical ledger',
  '· 已确认，答案续跑中': '· confirmed; answers resuming',
  '· 已确认，续跑中': '· confirmed; resuming',
  '（历史账本恢复）': '(recovered from the historical ledger)',
  '，测试通过': ', tests passed',
  // BUG-20260920-003 分析确认续跑提示词（旧口径「已确认，正在继续当前条目分析…」随文案
  // 更新移除——确认只是排队回传，不宣称自动继续；新口径见下方词条与 EN_DYNAMIC 拼接）
  '已确认并加入续跑队列：正在自动复制续跑提示词，请按下方引导到 AI Agent 会话粘贴发送': 'Confirmed and queued for continuation: copying the continuation prompt automatically — follow the guide below to paste and send it in an AI Agent session',
  '✓ 已确认并加入续跑队列。续跑提示词已复制，请到当前项目的 AI Agent 调度会话粘贴并发送，继续当前条目分析。': '✓ Confirmed and queued for continuation. The continuation prompt is copied — paste and send it in this project\'s AI Agent dispatch session to continue the current item\'s analysis.',
  '已确认并加入续跑队列，但续跑提示词复制失败：请手动选中下方提示词复制，或点「重新复制」（不会重复确认、不回滚答案、不新建任务）': 'Confirmed and queued for continuation, but copying the continuation prompt failed: select the prompt below and copy it manually, or click "Recopy" (no duplicate confirmation, no answer rollback, no new task)',
  '已确认并加入续跑队列，正在获取并自动复制续跑提示词…（仅本次确认自动复制一次；轮询 / 刷新不会覆盖剪贴板）': 'Confirmed and queued for continuation; fetching and copying the continuation prompt… (auto-copied only once per confirmation; polling / refresh never overwrites the clipboard)',
  '已确认并加入续跑队列。续跑提示词需人工复制：重开面板不会自动复制。': 'Confirmed and queued for continuation. The continuation prompt must be copied manually: reopening this panel never auto-copies it.',
  '「已进入续跑队列」不等于 Agent 已开始执行：提示词需人工到 AI Agent 会话粘贴发送后，续跑才继续。': '"Queued for continuation" does not mean the agent has started: the continuation proceeds only after you paste and send the prompt in an AI Agent session.',
  '续跑提示词（当前分析任务，完整文本可选中手动复制）：': 'Continuation prompt (current analysis task; full text selectable for manual copy):',
  '当前分析任务的提示词为空：不复制空文本、不显示复制成功。已确认与排队结果保留，可点「重新获取」。': 'The current analysis task has an empty prompt: no empty text is copied and no success is shown. The confirmation and queue placement are kept; click "Fetch again" to retry.',
  '重新获取': 'Fetch again',
  '复制续跑提示词': 'Copy the continuation prompt',
  '复制当前分析任务的续跑提示词（不新建任务、不重复确认）：需人工到 AI Agent 会话粘贴发送': 'Copy the continuation prompt of the current analysis task (no new task, no duplicate confirmation): it must be pasted and sent in an AI Agent session manually',
  '重试复制同一份续跑提示词：不会重复确认、不创建新任务、不丢失答案': 'Retry copying the same continuation prompt: no duplicate confirmation, no new task, no lost answers',
  '重新获取当前分析任务提示词并尝试复制：不会重复确认、不新建任务': 'Fetch the current analysis task prompt again and try to copy it: no duplicate confirmation, no new task',
  '确认未通过，保持挂起': 'Confirmation rejected; still suspended',
  // BUG-20260915-003 挂起确认面板：统一口径计数 / 归属分组 / Git 错误块 / 确认范围
  '修改': 'Modified',
  '变更': 'Change',
  '新增': 'Added',
  '归属处理': 'Ownership',
  '归属选择': 'Ownership choice',
  '待选择（归属待确认）': 'Unresolved (ownership to confirm)',
  '计入本次补交': 'Include in this supplement',
  '排除（保持工作区）': 'Exclude (keep in worktree)',
  // BUG-20260917-003 归属待确认批量条：全部计入 / 全部排除（显式选择的效率工具，
  // 服务端 include 口径不变）；按钮 title 与组内提示一并同步双语。
  '全部计入': 'Include all',
  '全部排除': 'Exclude all',
  '批量选择：': 'Batch choice:',
  '归属待确认批量选择': 'Ownership-to-confirm batch choice',
  '批量计入：把归属待确认的全部未入库路径显式选为「计入本次补交」，仍可逐项覆盖': 'Batch include: explicitly mark every uncommitted ownership-uncertain path as "include in this supplement"; per-row choices can still override',
  '批量排除：把归属待确认的全部未入库路径显式选为「排除（保持工作区）」，仍可逐项覆盖': 'Batch exclude: explicitly mark every uncommitted ownership-uncertain path as "exclude (keep in worktree)"; per-row choices can still override',
  '作用于归属待确认的未入库路径；批量后仍可逐项覆盖': 'Applies to uncommitted paths under ownership-to-confirm; per-row choices can still override after a batch action',
  '复制完整错误': 'Copy full error',
  '摘要可折叠，全文可展开 / 复制': 'Summary collapsible; full text expandable / copyable',
  '完整错误（点击展开 · 原始输出保留用于诊断）': 'Full error (click to expand · raw output kept for diagnosis)',
  '已复制完整 Git 错误（原始输出保留用于诊断）': 'Full Git error copied (raw output kept for diagnosis)',
  '复制失败：浏览器未授予剪贴板权限（可手动选中展开区复制）': 'Copy failed: no clipboard permission (select the expanded text and copy manually)',
  '此记录只有上面的摘要，没有附加 Git 输出。': 'This record contains the summary above and no additional Git output.',
  '执行目录': 'Execution directory',
  '（无摘要）': '(no summary)',
  '无待提交文件：全部路径已入库。核验口径与计数一致。': 'No files to commit: all paths are in the repository. Verification and counts share the same basis.',
  '待提交：待核对（无法扫描工作区，不显示误导性 0）': 'To commit: to be determined (worktree not scannable; no misleading 0 shown)',
  '待核对：无法扫描工作区确定候选范围（非 git 仓库 / 缺少预留快照 / 运行记录缺失）——请人工核对后确认，不显示误导性 0。': 'To be determined: candidate scope cannot be scanned (not a git repo / no reservation snapshot / run record missing) — review manually before confirming; no misleading 0 is shown.',
  // BUG-20260915-005：挂起确认面板三按钮使用场景说明（title 悬停 + aria-label 读屏 +
  // 按钮区上方对照行），develop / 分析侧同口径；旧 title 三条随措辞扩展一并更新。
  '保持挂起：暂不处理，处理说明留档，现场与队列暂停保留，稍后再来': 'Keep suspended: not handling it now — the handling note is archived, the scene and the queue pause remain; come back later',
  '重新核验：只检查不改现场（重算候选路径并运行测试）；终端已自行补交后或怀疑状态已变化时，用它刷新「最近核验」结论': 'Re-verify: check only, no side effects (recompute candidate paths and run tests); use it to refresh the "latest verification" after committing manually in the terminal, or when the state may have changed',
  '确认并继续：授权补交选中文件、复验测试，通过后恢复队列，一步闭环': 'Confirm & continue: authorize supplementing the selected files and re-running the tests; once they pass the queue resumes — a closed loop in one step',
  '内容或候选范围已变化：先「重新核验」核对最新差异': 'Content or candidate scope changed: "Re-verify" the latest diffs first',
  '保持挂起＝暂不处理，说明留档，现场与队列暂停保留 · 重新核验＝只检查不改现场，重核提交状态并跑测试，刷新「最近核验」结论 · 确认并继续＝授权补交剩余路径＋复验测试＋恢复队列': 'Keep suspended = not now; note archived, scene and queue pause remain · Re-verify = check only, re-check commit state and run tests, refresh the conclusion · Confirm & continue = authorize supplementing remaining paths + re-verify + resume the queue',
  '保存草稿：暂存当前作答，不确认不续跑，稍后可继续作答': 'Save draft: store the current answers without confirming or resuming; continue later',
  '确认并继续：答案回传当前条目继续分析；必答项全部作答才能确认': 'Confirm & continue: answers are sent back to the item to continue analysis; all required questions must be answered before confirming',
  '保持挂起＝暂不处理，说明留档，队列保持暂停 · 保存草稿＝暂存作答，不确认不续跑 · 确认并继续＝答案回传当前条目继续分析，未决问题清零才处理下一条': 'Keep suspended = not now; note archived, queue stays paused · Save draft = store answers without confirming or resuming · Confirm & continue = answers return to the item to continue analysis; open questions must reach zero before the next item',
  '打开侧拉面板：核对文件、差异与核验结论后处理': 'Open the side panel: review files, diffs and the verification conclusion, then act',
  // BUG-20261128-006 待人工确认提交面板「解除挂起」：按钮文字、在途态、悬停与读屏说明、确认对话框标题与按钮
  '解除挂起': 'Lift suspension',
  '正在解除…': 'Lifting…',
  '解除挂起：作废这条待人工确认提交记录，队列恢复派发；不核验、不补交、不运行测试，条目状态不变（不可撤销）': 'Lift suspension: void this pending commit confirmation record and resume queue dispatch; no verification, no supplement commit, no test run; the item status stays unchanged (cannot be undone)',
  '打开侧拉面板：查看问题并逐项作答后确认': 'Open the side panel: review the questions, answer them one by one, then confirm',
  '确认范围：待核对（无法扫描工作区确定候选范围，确认前请人工核对）': 'Confirm scope: to be determined (worktree not scannable; review manually before confirming)',
  '｜口径：与文件表 / 最近核验同源': ' | basis: same source as the file table / latest verification',
  // BUG-20260915-004 挂起原因归类：琥珀结论条（默认人话结论 + 处理指引；未知错误如实兜底）
  'git 索引被并发进程占用（瞬时冲突，可重试）': 'Git index is held by another git process (transient conflict, retryable)',
  '「重新核验」或「确认并继续」即可重试补交': '"Re-verify" or "Confirm & continue" retries the supplement commit',
  '关联用例未通过': 'Related tests failed',
  '查看失败用例和完整输出，修复后重新核验。': 'Review the failed tests and full output, then recheck after fixing the failures.',
  // BUG-20261224-007 挂起原因归类新增 Swift 收口聚合类：各类计数（动态插值）见 EN_DYNAMIC；
  // 结论与指引整句在此精确命中
  '登记的 Swift 用例筛选没有匹配到执行记录：核对测试目标与方法名登记后重新上报，或交回分析修订用例。': 'The registered Swift test case filter matched no execution record: check the test target and method name registration and report again, or return the item to analysis for case revision.',
  '按各失败类别处理后重新上报；完整标识清单在详情原因区逐行列出。': 'Handle each failure class and report again; the full identifier list is shown line by line in the detail reason area.',
  '原因未知（未匹配已知失败归类）': 'Cause unknown (no known failure class matched)',
  '展开完整原始输出结合现场判断，再选择重新核验 / 确认并继续 / 保持挂起': 'Expand the full raw output and judge by the scene, then Re-verify / Confirm & continue / Keep suspended',
  // BUG-20261013-001 挂起原因归类按失败形态细分：权限/身份类与残留锁（重试无效，红色警示，
  // 与瞬时可重试的琥珀条在颜色上区分）
  'git 身份无写入权限（权限/身份类，重试无效）': 'Git identity has no write permission (permission/identity class; retrying will not help)',
  '换有权限身份执行：人工在终端补交本单文件后回看板「重新核验」识别人工补交闭环，或修正 .git 权限（ACL）后再操作，不要反复重试': 'Run as an identity with write access: have a human commit the files of this item in a terminal, then use "Re-verify" on the board to close the loop as a manual commit, or fix the .git permissions (ACL) first — do not retry repeatedly',
  'git 残留锁（上次 git 进程异常退出遗留，重试无效）': 'Stale git lock left behind by a git process that exited abnormally (retrying will not help)',
  '「确认并继续」会在核实无活动 git 进程后自动清理残留锁并重试补交（处置留痕），也可人工删除 .git/index.lock 后再确认': '"Confirm & continue" clears the stale lock automatically after verifying no active git process holds it and retries the supplement commit (with an audit trail); you can also delete .git/index.lock manually before confirming',
  // BUG-20261212-011 挂起原因归类新增非常规文件类：误提交的依赖软链接挡住合回（重试无效，需先处置）
  '工作分支混入了非常规文件（ATB 依赖软链接 node_modules），挡住合回': 'A non-regular file (the ATB node_modules symlink) ended up in the work branch and blocks merge-back',
  '直接重试无效：在条目工作区执行 git rm node_modules 移除误提交的软链接并提交，然后回看板点「重新核验」或「确认并继续」重试合回；依赖由工作区上级目录的链接解析': 'Retrying as-is will not help: run git rm node_modules in the item worktree to remove the mistakenly committed symlink and commit, then use "Re-verify" or "Confirm & continue" on the board to retry merge-back; dependencies resolve through the link one level above the worktree',
  'AI 分析：对已接受条目批量补全文档——需求补 README（描述 + 验收标准；涉及 UI 需含界面展示），Bug 补现象/复现步骤/期望行为/验收说明（涉及 UI 的 Bug 同样须提供可交互 ui-demo.html 演示）。派子代理只补文档：条目保持已接受、不写业务源码、未知事实标「待确认」。': 'AI analysis: completes documents of accepted items in bulk — READMEs for requirements (description + acceptance criteria; UI items need an interface demo) and symptoms/repro/expected behavior/acceptance for bugs (UI bugs also need an interactive ui-demo.html). Subagents only touch documents: items stay accepted, business source is untouched, unknown facts are marked "to confirm".',
  // REQ-20260922-004：AI 分析并行子代理——概况区在途卡片文案；
  // REQ-20261216-003：上限改按任务设置生效值展示（静态「上限 3」词条退役，插值句见 EN_DYNAMIC）
  '在途子代理': 'Active subagents',
  // REQ-20261216-003：设置页「并发度」配置块（批量任务设置区，AI 分析 / 开发两路 1～10 默认 3）
  '并发度': 'Concurrency',
  'AI 分析并发度': 'AI analysis concurrency',
  'AI 开发并发度': 'AI development concurrency',
  '同时在途的分析子代理上限（1～10，默认 3）。': 'Max analysis subagents running at once (1–10, default 3).',
  '同时在途的开发子代理上限（1～10，默认 3）。': 'Max development subagents running at once (1–10, default 3).',
  '点击跳转条目详情': 'Click to open the item details',
  'AI 开发': 'AI development',
  '批量操作': 'Batch actions',
  '批量移出确认': 'Batch removal confirmation',
  '指定模型': 'Specified model',
  '按会话 ID 续跑中': 'Resuming by session ID',
  '按原配置恢复本项': 'Resume this item with the original config',
  '按实际 CLI、CODEX_HOME、Profile 与项目 .codex 配置层解析；模型列表存在不等于账户可用。': 'Resolved against the actual CLI, CODEX_HOME, profiles and project .codex config layers; being listed does not mean your account can use it.',
  '按状态筛选需求': 'Filter requirements by status',
  '按键': 'Key',
  '接受': 'Accept',
  '接受中…': 'Accepting…',
  '接受所选': 'Accept selected',
  '推理强度': 'Reasoning effort',
  '推理强度不支持': 'Reasoning effort unsupported',
  '描述': 'Description',
  '描述（多行，保存时整体替换对应章节）': 'Description (multi-line; replaces the whole section on save)',
  '提交号': 'Commit hash',
  '提交状态': 'Commit status',
  '提交状态加载失败': 'Failed to load commit status',
  // REQ-20261130-005：详情提交状态默认收起——开关 title 两条（按钮文本「提交状态」与
  // 展开区「读取中…」沿用既有词条）
  '展开读取本条目的提交状态': 'Expand to load this item\'s commit status',
  '收起本条目的提交状态': 'Collapse this item\'s commit status',
  '提供方身份变化': 'Provider identity changed',
  '提示词': 'Prompt',
  '插件元数据': 'Plugin metadata',
  '搜任务、编号或执行器…': 'Search tasks, IDs or executors…',
  '搜索全局任务（跨项目）': 'Search global tasks (cross-project)',
  '搜索当前模块': 'Search this module',
  '搜项目 / 条目编号…': 'Search projects / item IDs…',
  '摘要': 'Summary',
  '撤销': 'Revoke', // REQ-20261211-004：唯一消费方是用例耗时例外清单的撤销按钮（原 Undo 词条无在用节点，随本单改准）
  '操作': 'Actions',
  '收尾待核对': 'Cleanup pending review',
  '放大查看': 'View enlarged',
  '放弃': 'Discard',
  '数据随看板轮询自动刷新（2 秒）；「暂停 / 终止 / 删除」等操作请点击任务进入对应项目的任务模块执行。': 'Data refreshes automatically with the board poll (2s); for pause / abort / delete, click a task to open that project\'s Tasks module.',
  '文件': 'Files',
  '斜杠命令': 'Slash commands',
  '新建条目': 'New item',
  '新条目，等待人工接受': 'New item, awaiting acceptance',
  '无': 'None',
  '无会话 ID': 'No session ID',
  '无会话 ID ·': 'No session ID ·',
  '无命中': 'No hits',
  '无命中文件': 'No matching files',
  '无弹窗且焦点不在可编辑区域': 'No dialog open and focus is not in an editable area',
  '无法停止': 'Cannot stop',
  '无法恢复': 'Cannot resume',
  '无法重试': 'Cannot retry',
  '暂停后续领取': 'Pause next pickup',
  '暂无可完善候选：已接受条目均已完善（或尚无已接受条目）': 'No refine candidates: accepted items are all refined (or there are none)',
  '暂无可完善候选：已接受条目均已完善（或尚无已接受条目）。': 'No refine candidates: accepted items are all refined (or there are none).',
  '暂无已计划候选：请先在看板接受条目并「移入计划」': 'No planned candidates: accept items on the board and "Add to plan" first',
  '暂无已计划候选：请先在看板接受条目，并在详情页「移入计划」（仅已计划且未被认领的条目进入实时队列）。': 'No planned candidates: accept items on the board and "Add to plan" in the detail view (only planned and unclaimed items enter the live queue).',
  '暂无待处理条目。': 'No pending items.',
  '暂无执行记录': 'No run records',
  '暂无调度提示词。': 'No dispatch prompt.',
  '暂无需求或 Bug：点击右上「＋ 新建」创建第一条。': 'No requirements or bugs yet: click "+ New" at the top right to create the first one.',
  '暂无项目': 'No projects',
  '暂无项目。使用上方表单初始化或导入项目。': 'No projects. Use the form above to initialize or import one.',
  '暂无项目：打开「管理项目」初始化或导入': 'No projects: open "Manage projects" to initialize or import',
  // BUG-20261211-003 已移出项目提示卡：标题 / 说明 / 刷新重试按钮（「管理项目」沿用既有词条）
  '该项目已被移出项目列表': 'This project has been removed from the project list',
  '当前链接指向的项目已被移出项目列表，条目数据仍保留在磁盘；到「管理项目」重新导入即可恢复，条目与状态和移出前一致。': 'The project this link points to has been removed from the project list; item data is still kept on disk. Re-import it under "Manage projects" to restore — items and statuses come back exactly as before the removal.',
  '刷新重试': 'Refresh and retry',
  // BUG-20260921-011 项目选择器四态占位（加载中 / 失败重试入口 / 加载提示）
  '加载项目中…': 'Loading projects…',
  '正在加载项目列表…': 'Loading project list…',
  '加载失败，点此重试': 'Failed to load — click to retry',
  '项目列表加载失败，点击本选择器重试': 'Failed to load the project list — click this selector to retry',
  '更新': 'Updated',
  '最后事件': 'Last event',
  '最后活动': 'Last activity',
  '最新创建': 'Newest created',
  '最新更新': 'Recently updated',
  '最早创建': 'Oldest created',
  '最早更新': 'Oldest updated',
  '最终回复': 'Final reply',
  '最近回执': 'Latest receipt',
  '最近报告': 'Latest report',
  '有未保存的更改': 'Unsaved changes',
  '服务离线：数据停止刷新': 'Service offline: data is no longer refreshing',
  '未发现不存在的目录。': 'No missing directories found.',
  '未启动执行': 'Not started',
  '未完善': 'Unrefined',
  '未找到匹配结果：换个关键词试试，或清除搜索恢复模块内容。': 'No matches: try different keywords, or clear the search to restore the module.',
  // REQ-20261207-002 搜索结果面板：头部标题与关闭按钮、面板容器 aria（关键词回显行与命中计数为插值句，见 EN_DYNAMIC）
  '搜索结果': 'Search results',
  '关闭搜索结果面板': 'Close search results panel',
  '关闭搜索结果（清空搜索）': 'Close search results (clears the search)',
  '搜索命中列表': 'Search hit list',
  '未找到该执行记录，请刷新后重试': 'Run record not found; refresh and retry',
  '未提交': 'Not committed',
  '尚无关联提交（自动提交完成后更新标记）': 'No associated commits yet (the badge updates after the auto-commit completes)',
  '已有经核验/自动提交的关联提交记录': 'Has associated commits (verified / auto-committed)',
  '未检测到 ChatGPT.app（codex:// 深链宿主）：可能未安装或装在非默认路径；可直接打开 ChatGPT 手动新建会话并粘贴提示词': 'ChatGPT.app not detected (host of codex:// deep links): it may be uninstalled or in a non-default location; open ChatGPT directly, start a session manually and paste the prompt',
  '未检测到 ChatGPT.app：可能未安装或装在非默认路径，可直接打开 ChatGPT 手动新建会话并粘贴提示词': 'ChatGPT.app not detected: it may be uninstalled or in a non-default location; open ChatGPT directly, start a session manually and paste the prompt',
  '未检测到 ZCode.app（zcode:// 深链宿主）：可能未安装或装在非默认路径；可直接打开 Zcode 手动新建会话并粘贴提示词': 'ZCode.app not detected (host of zcode:// deep links): it may be uninstalled or in a non-default location; open Zcode directly, start a session manually and paste the prompt',
  '未检测到 ZCode.app：可能未安装或装在非默认路径，可直接打开 Zcode 手动新建会话并粘贴提示词': 'ZCode.app not detected: it may be uninstalled or in a non-default location; open Zcode directly, start a session manually and paste the prompt',
  '未知': 'Unknown',
  '未知原因': 'Unknown reason',
  '未知执行': 'Unknown run',
  '未知接口：': 'Unknown API: ',
  '未知类型': 'Unknown type',
  '未能识别类型，按「未知类型」兜底展示（仅在「全部类型」筛选下可见）': 'Type unrecognized; shown as "Unknown type" fallback (visible only under the "All types" filter)',
  '未自动转入计划（条目当前为 planned）：无需自动转入': 'Not auto-planned (item is already planned): no action needed',
  '未记录': 'Not recorded',
  '未设置': 'Unset',
  '未选择项目：请先在顶栏选择项目后再新建会话': 'No project selected: pick one in the top bar before starting a session',
  '未配置 codex CLI：请先完成运行环境检查': 'codex CLI not configured: run the environment check first',
  '未配置 · 默认生效（源代码相关目录与条目文档）——保存后按自定义范围生效。': 'Unset · defaults apply (source-related directories and item documents) — a custom scope takes effect after saving.',
  '本批范围已处理完毕': 'This batch scope is fully processed',
  '本轮已结束': 'This round has ended',
  '本项指定': 'Per-item override',
    '条目': 'Items',
  '条目文档与看板数据': 'Item documents and board data',
  '条目状态读取失败': 'Failed to read item status',
  '条目详情': 'Item detail',
  '来源': 'Source',
  '查看大图': 'View image',
  '查看执行记录': 'View run records',
  '标题': 'Title',
  '标题不能为空': 'Title cannot be empty',
  '标题与描述均无变化': 'Neither title nor description changed',
  '桌面入口未接通，请查看看板日志': 'Desktop entry unreachable; check the board log',
  '检查运行环境（静态）': 'Check environment (static)',
  '检测中': 'Checking',
  '检测中…': 'Checking…',
  '检测失败': 'Check failed',
  '概况': 'Overview',
  '模块导航': 'Module navigation',
  '模型': 'Model',
  '模型不存在': 'Model not found',
  '模型与推理强度': 'Model & reasoning effort',
  '模型配置待处理': 'Model config pending',
  '模型配置待处理：点击查看原因与恢复入口': 'Model config pending: click to see why and how to recover',
  '模型配置待处理：解析继承值失败，已暂停派发。请刷新配置或显式选择模型后重新开启。': 'Model config pending: inherited values failed to resolve and dispatching is paused. Refresh the config or pick a model explicitly, then re-enable.',
  '模型（可搜索，或手动输入 ID）': 'Model (searchable, or type an ID)',
  '次数': 'Count',
  '正在保存上一条编辑，请稍候': 'Saving the previous edit; hang on',
  '正在加载任务设置…': 'Loading task settings…',
  '正在搜索……': 'Searching…',
  '正在检测本机 Agent 客户端…': 'Detecting local Agent clients…',
  '正在读取描述…': 'Reading description…',
  '没有匹配的执行记录，清空搜索恢复。': 'No matching run records; clear the search to restore.',
    '没有可移入计划的已接受条目': 'No accepted items to plan',
  '没有可移出计划的已计划条目（已进入开发中的单不能移出计划）': 'No planned items to unplan (items already in development cannot be unplanned)',
  '没有可驳回待接受的已接受条目': 'No accepted items to reject to pending',
  '沿用原生顺序；本帮助开启时焦点留在帮助内': 'Native order; while this help is open, focus stays inside it',
  '沿用本机配置': 'Reuse local config',
  '流转执行失败': 'Transition failed',
  '测试报告': 'Test report',
  '测试用例': 'Test cases',
  '清空搜索并恢复模块内容': 'Clear the search and restore module content',
  '清除搜索': 'Clear search',
  '渲染': 'Rendered',
  '源代码相关目录（默认勾选）': 'Source-related directories (checked by default)',
  '源码': 'Source code',
  '点击任意处关闭放大图': 'Click anywhere to close the enlarged image',
  '焦点不在可编辑区域且无其他弹窗；重复按键不叠加面板': 'Focus not in an editable area and no other dialog; repeated presses do not stack panels',
  '状态': 'Status',
  '环境错误': 'Environment error',
  '生效条件': 'Applies when',
  '用户配置': 'User config',
  '目录存在性检测': 'Directory existence check',
  '确定': 'OK',
  '确定停止当前执行？': 'Stop the current run?',
  '确认初始化': 'Confirm initialize',
  '确认后停止派发后续项：账本剩余未领取项标记出局，在途项标记人工终止并释放占用；本轮全部处理记录保留。在途子代理需在对应 Agent 会话人工停止。终止后可立即「启动新一轮」。': 'After confirming, no further items are dispatched: unclaimed ledger items are dropped, in-flight ones are marked manually aborted and their slots released; all records of this round are kept. Stop in-flight subagents manually in their own Agent sessions. You can "Start a new round" right away.',
  '确认后停止派发后续项：账本剩余未领取项标记出局，在途项标记人工终止并释放项目占用（已认领条目的业务状态不动，由人工后续处理）；本轮全部处理记录保留。在途子代理需在对应 Agent 会话人工停止。终止后可立即「启动新一轮」。': 'After confirming, no further items are dispatched: unclaimed ledger items are dropped, in-flight ones are marked manually aborted and the project slot is released (business statuses of claimed items are untouched and handled by you later); all records of this round are kept. Stop in-flight subagents manually in their own Agent sessions. You can "Start a new round" right away.',
  '确认完成': 'Confirm done',
  '确认移出': 'Confirm removal',
  '移入中…': 'Planning…',
  '移入计划': 'Add to plan',
  '移出': 'Remove',
  '移出中…': 'Removing…',
  '移出所有不存在目录': 'Remove all missing directories',
  '移出确认': 'Removal confirmation',
  '移出计划': 'Remove from plan',
  '移出计划（退回已接受）：仅已计划且未进入开发中的条目可移出': 'Remove from plan (back to accepted): only planned items not yet in development can be unplanned',
  '等待会话创建': 'Waiting for session creation',
  '等待领取下一项': 'Waiting to claim the next item',
  '管理项目': 'Manage projects',
  '类型': 'Type',
  '类型推断': 'Type inference',
  '类型未知': 'Type unknown',
  '粘贴或选择图片，创建后写入描述（png / jpg / webp 等，单张 ≤ 8MB）': 'Paste or choose images; they are written into the description on create (png / jpg / webp etc., ≤ 8MB each)',
  '素材·生成物': 'Assets & artifacts',
  '终止任务': 'Abort task',
  '继承值未加载：点击「刷新配置」解析本机有效配置。': 'Inherited values not loaded: click "Refresh config" to resolve the effective local config.',
  '继承本机配置': 'Inherit local config',
  '继承项目设置': 'Inherit project settings',
  '继承项目设置 / 本机配置': 'Inherit project / local config',
  '编辑条目': 'Edit item',
  '缺失': 'Unresolved',
  '缺少当前查看的执行详情，无法恢复': 'No run detail is open; cannot resume',
  '网络重试次数': 'Network retry count',
  '网络错误退避重试中': 'Backing off after network errors',
  '耗时': 'Elapsed',
  '聚焦当前模块搜索框': 'Focus this module\'s search box',
  '背景（可选）': 'Background (optional)',
  '自动复制失败，请在弹出的文本框中手动复制': 'Auto-copy failed; copy manually from the text box that opened',
  '自动换行': 'Wrap lines',
  '自动派发': 'Auto dispatch',
  '自动派发未开启': 'Auto dispatch off',
  '自定义': 'Custom',
  '解析中…': 'Resolving…',
  '解析时间': 'Resolved at',
  '解析路径': 'Resolve path',
  '认领者': 'Owner',
  '让 Agent 直接认领。': 'and let the Agent claim it directly.',
  '记录': 'Records',
  '设置': 'Settings',
  '设置读取失败': 'Failed to load settings',
  '设计': 'Design',
  '该执行缺少模型快照（历史记录未记录）；恢复前需以新配置重试建立一次明确选择，不伪造旧模型。': 'This run lacks a model snapshot (not recorded in history); before resuming, retry once with a new config to establish an explicit choice — the old model is never faked.',
  '该模型能力未知：强度不做兼容性冒认': 'Model capabilities unknown: effort compatibility is not assumed',
  '该目录已初始化：请改用「导入项目」。': 'This directory already has a board: use "Import project" instead.',
  '详情已打开、非输入态；边界停止，不循环': 'Detail open, not typing; stops at the ends, no wrap-around',
  '说明': 'README',
  '请先初始化看板': 'Initialize the board first',
  '请求与运行时模型不一致': 'Requested model differs from runtime model',
  '请求模型': 'Requested model',
  '请确认实际写入位置后，再次点击「确认初始化」。': 'Verify where data will be written, then click "Confirm initialize" again.',
  '请输入项目根目录的绝对路径': 'Enter the absolute path of the project root',
  '账户无权使用该模型': 'Account not entitled to this model',
  '跨项目批量任务': 'Cross-project batch tasks',
  '路径必须是绝对路径': 'The path must be an absolute path',
  '输入框、文本域、下拉选择、contenteditable 及中文输入法组合输入期间不触发以上快捷键；带 Ctrl / ⌘ / Alt 的组合键与未列出的按键保留浏览器默认行为。快捷键只触发现有界面入口，不直接接受、计划、删除条目或启动批量任务。': 'These shortcuts do not fire while typing in inputs, textareas, selects, contenteditable, or during IME composition; combos with Ctrl / ⌘ / Alt and unlisted keys keep browser defaults. Shortcuts only trigger existing UI actions — they never accept, plan, delete items, or start batch tasks.',
  '运行环境': 'Environment',
  '运行配置': 'Run config',
  // REQ-20260917-001：需求页快捷入口从「导航到任务页」改为「就地创建任务并复制主调度提示词」——
  // 两条旧导航 title 词条随之替换为新语义（有候选 / 无候选 4 条 + 复制失败指引 2 条）
  '点击即创建 AI 分析任务并复制主调度提示词（不跳转任务页）：范围为全部已接受未完善条目，与勾选无关': 'Click to create an AI analysis task and copy the master dispatch prompt (no navigation to the Tasks page): scoped to all accepted unrefined items, independent of checkboxes',
  '点击即创建 AI 开发任务并复制主调度提示词（不跳转任务页）：范围为已计划队列（最旧优先），与勾选无关': 'Click to create an AI development task and copy the master dispatch prompt (no navigation to the Tasks page): scoped to the planned queue (oldest first), independent of checkboxes',
  '任务已创建，但复制失败：请到「任务」页 AI 分析面板「提示词」页签手动复制（不会产生新任务）': 'Task created, but copying failed: copy the prompt manually from the "Prompt" tab of the AI analysis panel on the Tasks page (no new task is created)',
  '任务已创建，但复制失败：请到「任务」页 AI 开发面板「提示词」页签手动复制（不会产生新任务）': 'Task created, but copying failed: copy the prompt manually from the "Prompt" tab of the AI development panel on the Tasks page (no new task is created)',
  '进入项目任务': 'Open project tasks',
  // 「进度、队列与结果集中在这里」（任务模块副标题）随 REQ-20261124-001 布局调整删除
  '进行中': 'In progress',
  '连接中…': 'Connecting…',
  '选择上方文档查看': 'Pick a document above to view',
  '选择左侧列表中的条目查看详情': 'Select an item on the left to see details',
  '通过': 'Passed',
  '配置方式': 'Config source',
  '配置无法解析': 'Config cannot be resolved',
  '重启后自动继续': 'Continues automatically after restart',
  '重新复制': 'Recopy',
  '重新执行': 'Run again',
  '重新检测': 'Re-check',
  '重试': 'Retry',
  '重试读取': 'Retry loading',
  '钩子配置': 'Hooks config',
  '错误输出': 'Error output',
  '队列': 'Queue',
  '队列已空：等待已计划条目（新置计划的条目可继续派发）': 'Queue empty: waiting for planned items (newly planned items can still be dispatched)',
  '阶段': 'Stage',
  '需人工处理': 'Needs manual action',
  '需求': 'Requirements',
  '需求 / Bug': 'Requirements / Bugs',
  '需求 / Bug 同一表单，按类型切换字段': 'One form for requirements and bugs; fields switch by type',
  '需求列表': 'Requirements list',
  // REQ-20261211-009 SPEC-03：顶栏连接圆点悬停提示（非需求模块，主刷新停拍后的如实提示；
  // 与上方「实时连接：每 2 秒自动刷新」同属 #pollState title 词条）
  '需求列表刷新已暂停，回到需求模块后恢复': 'Requirements list refresh is paused; it resumes when you return to Requirements',
  '需求（REQ）': 'Requirement (REQ)',
  '需要改模型？以新配置重试本项': 'Need a different model? Retry this item with a new config',
  '需要重新验证（配置已变化，旧结果不适用）': 'Re-verification needed (config changed; old result no longer applies)',
  '项目': 'Projects',
  '项目并发 1 · 全服务并发 1': 'Per-project concurrency 1 · service-wide concurrency 1',
  '项目指定': 'Project default',
  '项目根': 'Project root',
  '项目根目录绝对路径': 'Absolute path of the project root',
  '项目管理': 'Project management',
  '项目设置': 'Project settings',
  '项目配置': 'Project config',
  '项（每轮实时读取，含本轮新接受的单）': 'items (re-read live each round, including newly accepted ones)',
  '顺序移动焦点': 'Move focus in order',
  '驳回中…': 'Rejecting…',
  '驳回待接受': 'Reject to pending',
  '驳回待接受（退回待接受）：勾选的已接受条目逐条退回待接受；完善中的单待本轮 AI 分析结束后再驳回': 'Reject to pending: selected accepted items return to pending one by one; refining items wait until this AI analysis round ends',
  '驳回接受（退回待接受）': 'Reject acceptance (back to pending)',
  '验收标准、现象与复现步骤等（可留空，后续补充）': 'Acceptance criteria, symptoms and repro steps (optional; can be added later)',
  '验证中…（真实最小执行）': 'Verifying… (real minimal run)',
  '验证模型可达': 'Verify model reachability',
  '🗑 删除': '🗑 Delete',
  '（暂无内容）': '(empty)',
  '（暂无执行记录）': '(no run records)',
  '（未填）': '(not filled)',
  '（未检测到）': '(not detected)',
  '（根文件）': '(root files)',
  '（目录未收录）': '(directory not in catalog)',
  '（空目录）': '(empty directory)',
  '（空，等待已计划条目）': '(empty, waiting for planned items)',
  '（缺）': '(missing)',
  '＋ 新建': '+ New',
  'thread.started 提供的确切 ID；未获得不显示假 ID': 'Exact ID from thread.started; no fake ID is shown when missing',
  '下属 Bug': 'Child bugs',
  '主会话退出/压缩后，新会话用同一提示词续接': 'After the dispatch session exits or compacts, a new session continues with the same prompt',
  '任务分区': 'Task sections',
  '会真实发起一次最小 codex exec（消耗一次模型请求），需明确点击触发': 'Actually starts a minimal codex exec (one model request); must be triggered by an explicit click',
  '使用已记录的确切会话 ID 与原配置快照续跑本项（不新开上下文）': 'Resume this item with the recorded session ID and original config snapshot (no fresh context)',
  '停止派发后续项；剩余项出局；本轮记录保留；在途子代理需在对应会话人工停止': 'Stop dispatching further items; remaining items drop out; this round\'s records are kept; stop in-flight subagents manually in their own sessions',
  '允许 Codex 在此项目没有 Git 仓库时执行，沙箱和审批沿用本机设置': 'Allow Codex to run when this project has no Git repo; sandbox and approval follow local settings',
  '全局任务筛选': 'Filter global tasks',
  '切换 Markdown 的渲染 / 源码视图': 'Toggle Markdown rendered / source view',
  '切换自动换行（设置在切换文件后保持）': 'Toggle line wrap (persists across files)',
  '创建任务并复制通用主调度提示词（子代理模型跟随主调度会话）': 'Create the task and copy the generic dispatch prompt (subagent model follows the dispatch session)',
  '删除（仅待接受，移除整个条目目录且不可恢复）': 'Delete (pending only; removes the whole item directory and cannot be undone)',
  // BUG-20261124-002 删除结果提示：需人工检查清单头、固定提醒与停放工作区提示头（路径与
  // 分支名逐行列出，不翻译；带数字 / 路径 / 分支名的拼接句见 EN_DYNAMIC）
  '未自动删除，请人工检查：': 'Not removed automatically; please check manually:',
  '（不带单号也未登记为独占的夹具，系统无法识别，请人工检查）': '(Fixtures without the item ID in the name and without an exclusive-list entry cannot be identified by the system; please check manually)',
  '复制失败可重试；重试复制不会创建新任务': 'If copying fails you can retry; recopying does not create a new task',
  '如 gpt-6-astra': 'e.g. gpt-6-astra',
  '如 high': 'e.g. high',
  '已请求暂停后续领取：当前项继续，完成后暂停': 'Pause of next pickup requested: the current item finishes, then pickup pauses',
  '开启后看板服务串行取单：每项后台启动独立 codex exec 会话；关闭只停止领取新项，当前项继续': 'When on, the board service claims items serially: each starts an independent codex exec session in the background; turning it off only stops claiming new items — the current one continues',
  '普通 codex exec 会话默认不进入桌面侧栏；可见性未验证前不提供跳转，请在看板查看日志': 'Plain codex exec sessions do not appear in the desktop sidebar by default; until visibility is verified there is no jump link — check logs on the board',
  '服务重启后核对通过时自动恢复取单（默认关闭）': 'Automatically resume claiming after the service restarts and verification passes (off by default)',
  '本次执行创建时的配置快照；续跑/重试保持不变': 'Config snapshot taken when this run was created; resumes/retries keep it unchanged',
  '查看执行详情与日志': 'View run detail and logs',
  '查看执行详情（摘要/日志/最终回复/测试报告）': 'View run detail (summary/logs/final reply/test report)',
  '模型配置待处理：点击行查看，或到设置模块的「模型与推理强度」处理': 'Model config pending: click the row to view, or handle it in Settings → Model & reasoning effort',
  '缺失原因': 'Missing reason',
  '自动探测（PATH / ChatGPT.app 内置）': 'Auto-detect (PATH / built into ChatGPT.app)',
  '详情分页': 'Detail paging',
  '重新检测本机 Zcode / Codex 客户端（只读存在性检查）': 'Re-detect local Zcode / Codex clients (read-only existence check)',
  '重新解析本机有效配置（只读，不发模型请求）': 'Re-resolve the effective local config (read-only; no model request)',
  '重新读取提交状态': 'Reload commit status',
  '重试复制不会创建新任务': 'Recopying does not create a new task',
  '文档': 'Docs',
  '接受（仅待接受）': 'Accept (pending only)',
  '编辑标题与描述（仅待接受）': 'Edit title & description (pending only)',
    '收起详情': 'Collapse detail',
  '本轮处理记录': 'Records of this round',
  '本轮已处理完毕': 'This round is fully processed',
  '排队中': 'Queued',
  '已排入开发计划，开发启动后最旧优先自动处理；未进入开发中前可「移出计划」退回已接受。': 'Planned; development processes the oldest first automatically. Before it starts, "Remove from plan" reverts it to accepted.',
  '本轮完善队列已处理完毕（条目均保持已接受，后续流转由人工判断）': 'This refine round is fully processed (items all stay accepted; next steps are up to you).',
  '保留原记录并增加一次执行尝试；不可重试时会给出原因与后续操作': 'Keeps the original record and adds one more attempt; when retry is impossible, the reason and next steps are shown',
  '全选：仅勾选当前筛选档内可见的可操作条目（待接受 / 已接受 / 已计划；叠搜索范围）': 'Select all: checks only operable items visible in the current lane (pending / accepted / planned; scoped by search)',
  '复制文件相对路径': 'Copy the file\'s relative path',
  '已选 0 项': '0 selected',
  '查看条目': 'View item',
  '标题（不超过 120 字）': 'Title (max 120 chars)',
  '模型 ID': 'Model ID',
  '禁止引入，请替换': 'Banned; please replace',
  '移入计划（排入开发计划）：勾选的已接受条目逐条置为已计划，开发启动后最旧优先处理': 'Add to plan: selected accepted items become planned one by one; development processes the oldest first',
  '移出计划（退回已接受）': 'Remove from plan (back to accepted)',
  '（仅记录了会话 ID 且已收尾的执行可恢复）': '(only runs with a recorded session ID that already finished can be resumed)',
  '完善中，待本轮 AI 分析结束后再驳回': 'Refining; reject after this AI analysis round ends',
  '，已复制其提示词': ', its prompt copied',
  '；复制失败请在下方手动复制': '; if copying failed, copy manually below',
  '；复制请在提示词分区手动操作': '; to copy, use the prompt pane manually',
  '；队列位次已前移': '; queue positions shifted up',
  '；面板已切换到当前队首': '; the panel switched to the current queue head',
  '已请求暂停后续领取：当前项继续执行，完成后暂停，不再领取下一项。': 'Pause of next pickup requested: the current item finishes, then pickup pauses — no further items are claimed.',
  '文档已由 AI 分析补全；点击查看 AI 分析面板': 'Documents completed by AI analysis; click to view the AI analysis panel',
  // BUG-20260922-001：/dev 双宿主通用，文案与英文值去 ZCode 专属表述
  '未入计划。可点「移入计划」排入开发计划（开发启动后最旧优先处理），或在您使用的 Agent 会话运行': 'Not planned. Use "Add to plan" to schedule it (development processes the oldest first), or run it in your agent session',
  '模型目录默认档位': 'Catalog default tier',
  '（最旧优先，实时读取；运行中新置计划的条目自动进入队列）': '(oldest first, read live; items planned while running join the queue automatically)',
  // REQ-20260911-007 待人工决策承接（hold）：聚合区 / 决策面板 / 复工 / 确认完成防呆
  '待人工确认': 'Pending human decisions',
  // REQ-20260919-002 决策界面布局优化：区头强调文本独立成键（计数徽标为纯数字节点不翻译）
  '⚠ 待人工确认': '⚠ Pending human decisions',
  '展开 / 收起已答问题': 'Expand / collapse answered questions',
  '⚠ 等人工决策': '⚠ awaiting decisions',
  'worker 已声明待人工决策': 'worker declared this item blocked on human decisions',
  'worker 声明受阻待人工决策的条目在此承接：补决策 → 复工回已计划队列；清单不随本轮任务结束消失': 'Items blocked on human decisions are handled here: answer decisions → resume back to the planned queue; the list persists after task rounds end',
  '查看进展记录': 'Progress log',
  '收起记录': 'Hide log',
  '补决策': 'Decide',
  '复工': 'Resume',
  '复工中…': 'Resuming…',
  '仍要确认完成': 'Confirm done anyway',
  '常规路径是补齐决策并复工；确认后将越过未答决策完成条目（留痕写入 agent-team-board/runtime/holds/decisions/）。': 'The normal path is to answer the decisions and resume; confirming will complete the item while skipping unanswered decisions (recorded under agent-team-board/runtime/holds/decisions/).',
  '未答': 'Unanswered',
  '人工决策': 'Human decisions',
  '逐项作答后复工；支持保存未答完的草稿': 'Answer each item, then resume; partial drafts can be saved',
  '正在读取决策项…': 'Loading decisions…',
  '关闭人工决策面板': 'Close the decisions panel',
  '保存决策': 'Save decisions',
  '人工答复（必填才计入已答）': 'Human answer (required to count as answered)',
  '补充说明（可选）': 'Note (optional)',
  '请至少填写一项答复再保存': 'Fill in at least one answer before saving',
  '决策已齐备，可复工': 'All decisions answered — ready to resume',
  '决策已齐备，可复工（回到已计划队列）': 'All decisions answered — ready to resume (back to the planned queue)',
  '决策已齐备：条目回已计划队列，可被 AI 开发重新取单': 'All decisions answered: the item returns to the planned queue and can be picked up by AI development again',
  '决策留痕见 agent-team-board/runtime/holds/decisions/': 'Decision trail is kept under agent-team-board/runtime/holds/decisions/',
  '声明': 'Declared',
  '已作答': 'Answered',
  '已复工': 'Resumed',
  '已作废': 'Cancelled',
  '随完成闭环': 'Closed with done',
  '刚刚': 'just now',
  '（暂无事件）': '(no events yet)',
  '（条目已删除）': '(item deleted)',
  // BUG-20260918-002：mgt 提交反馈块文案随 REQ-20260914-007 闭环下线双语同步移除
  // BUG-20260915-008 核验/确认异步任务进度（卡片与侧拉面板：阶段进度条 + 运行时长/超时上限）
  '核验': 'verify',
  '补交': 'supplement',
  '测试': 'test',
  '恢复队列': 'resume queue',
  '正在核验': 'Verifying',
  '正在补交': 'Committing supplement',
  '测试运行中': 'tests running',
  '正在恢复队列': 'resuming queue',
  // REQ-20261101-001 测试用例进度 / 用例汇总：计数行的标签（卡片与侧拉面板；计数段见 EN_DYNAMIC）
  '测试用例：': 'Test cases:',
  '用例汇总：': 'Case summary:',
  '服务重启': 'server restart',
  '未知错误': 'unknown error',
  '任务完成但未返回结论': 'Task finished without a conclusion',
  '确认任务仍在运行：进度见任务页卡片，完成后结论自动回填（本面板稍后自动刷新）': 'The confirmation task is still running: see the progress on the tasks-page card; the conclusion is filled in automatically when it finishes (this panel refreshes shortly)',
  // REQ-20261210-006：设置页官网面板词条（「官网仓库」「官网仓库根目录」「官网产品 id 映射（当前项目）」
  // 「正在读取官网配置…」「返回发布」及同步机制/保存提示句）随面板下线移除清理；「重新读取」保留
  //（上架目标分区「重新读取」按钮共用）。
  '重新读取': 'Reload',
  // BUG-20260916-002 任务记录「重新执行」blocked 续接：复制失败兜底与面板重试复制（静态文案）
  '已生成续接提示词，但复制失败：请在「记录」分区的续接提示词面板手动复制': 'Continue prompt generated, but copying failed: copy it manually from the continue-prompt panel in the "Records" pane',
  '已复制续接提示词；请在原项目会话粘贴发送': 'Continue prompt copied; paste and send it in an Agent session of the original project',
  // REQ-20260920-003 构建和发布流程整改：模块入口「构建」→「发布」、五步流程、文档编写与官网检测
  // REQ-20260921-008 文档编写页重构（总结 → 审查 → 提交）：「AI 写作」更名「AI 总结」，四态 /
  // 四按钮 / 门禁 / 审查对话框 / 任务面板新词条；旧键「AI 写作」「TRAE CN 打开」「TRAE 打开」
  //「提交文档到 Git」随界面移除清理（官网侧旧键当时保留、不在 008 范围；REQ-20260921-007
  // 起随统一更名「官网 AI 总结」一并清理，全库无「AI 写作 / AI writing」残留）。
  // 「发布计划与流程，集中在这里」（发布模块副标题）随 REQ-20261124-001 布局调整删除
  '关联条目与提交': 'Linked items and commits',
  '文档编写': 'Write docs',
  '正式发布': 'Official release',
  '官网 AI 总结': 'Website AI summary',
  '检测中…': 'Checking…',
  '编辑': 'Edit',
  '预览': 'Preview',
  '中文': 'Chinese',
  '英文': 'English',
  '已提交': 'Docs committed',
  '需重新编写': 'Needs rewrite',
  '未编写': 'Not written',
  '读取失败': 'Read failed',
  '隔离分析': 'Isolation analysis',
  // BUG-20261215-006 版本详情合并警告区块标题（警告正文为服务端动态文本，原样展示不翻译）
  '合并警告': 'Merge warnings',
  '（空文档）': '(empty document)',
  // BUG-20260923-002 预览富媒体增强层（md-rich.js 插入时经 t() 自译——容器整体 data-i18n-skip，
  // MutationObserver 接不住，动态插值句见 EN_DYNAMIC）
  '正在渲染 Mermaid 图表…': 'Rendering Mermaid diagram…',
  '⚠ Mermaid 渲染库加载失败（/mermaid.min.js）：已回退为源码展示': '⚠ Failed to load the Mermaid renderer (/mermaid.min.js): fallen back to source below',
  'PlantUML 图表暂不支持本地渲染：为保持「本地优先 · 无外部依赖」未接入在线渲染服务，以下为源码': 'PlantUML diagrams cannot be rendered locally yet: no online rendering service is used to stay local-first with zero external dependencies; source below',
  '未配置（设置中配置官网仓库根目录）': 'Not configured (set the website repository root in Settings)',
  '合并入 main，请勿重复触发': 'Merge into main — please do not trigger again',
  // ---------- REQ-20260921-008 文档编写页（总结 → 审查 → 提交流水线） ----------
  // REQ-20260921-010：文档清单按语言集动态展开——固定「八个 / 中英」词条随界面更新为
  // 语言集口径（计数词条迁 EN_DYNAMIC，见下方动态词典）。
  'AI 总结': 'AI summary',
  '刷新': 'Refresh',
  '正在读取…': 'Reading…',
  '正在读取最新内容…': 'Reading the latest content…',
  '审查': 'Review',
  '提交': 'Commit',
  '已提交 ✓': 'Committed ✓',
  '未总结': 'Not summarized',
  '正在总结': 'Summarizing',
  '已总结待审核': 'Summarized, awaiting review',
  '已审核': 'Reviewed',
  '（未总结）': '(not summarized)',
  '（正在总结）': '(summarizing)',
  '（已总结待审核）': '(summarized, awaiting review)',
  '（已审核）': '(reviewed)',
  // REQ-20260922-002 单文件类（LICENSE，A1 不随语言集、不进 AI）三态 + 「不分语言」标签
  '未编写': 'Not written',
  '待审核': 'Awaiting review',
  '（未编写）': '(not written)',
  '（待审核）': '(awaiting review)',
  '不分语言': 'Not language-specific',
  // REQ-20260922-003 自定义发布文档：添加入口 / 内联添加行 / 标识与移除 / 校验与反馈
  //（插值句见 EN_DYNAMIC；文件名与 KEY 是标识，随 data-i18n-skip 豁免）
  '＋ 添加文档': '+ Add document',
  // BUG-20260922-002：添加一次随语言集自动展开——入口 / 输入框 title 更新（旧词条随文案变更清理）
  '添加一份自定义发布文档（可添加多份；添加一次即随语言集自动展开全部语言文件；命名字母开头，字母 / 数字 / 连字符 / 下划线，.md 后缀可省略）': 'Add a custom release document (multiple allowed; adding once auto-expands it to all languages in the language set; the name starts with a letter, then letters / digits / hyphens / underscores; the .md suffix is optional)',
  '文件名，如 MIGRATION.md': 'File name, e.g. MIGRATION.md',
  '自定义发布文档文件名：字母开头，字母 / 数字 / 连字符 / 下划线，.md 后缀可省略（自动补全）；添加一次即随语言集自动展开全部语言文件（其余语言由「AI 翻译」产出，无需逐语种添加）；回车或点击「添加」应用': 'Custom release document file name: starts with a letter, then letters / digits / hyphens / underscores; the .md suffix is optional (auto-completed); adding once auto-expands it to all languages in the language set (the other languages come from "AI translation" — no need to add per language); press Enter or click "Add" to apply',
  '添加': 'Add',
  '添加中…': 'Adding…',
  '移除': 'Remove file',
  // BUG-20260922-002：移除整份（全部语言文件行与磁盘文件一并删除）；旧「移除该自定义文档」随文案变更清理
  '移除整份自定义文档（全部语言文件行与磁盘文件一并删除）': 'Remove the whole custom document (all language rows and their disk files are deleted together)',
  'AI 总结运行中，暂不可移除': 'Cannot remove while an AI summary is running',
  '✕ AI 总结运行中，暂不可移除自定义文档': '✕ Cannot remove a custom document while an AI summary is running',
  '文件名不能为空（如 MIGRATION.md）': 'The file name cannot be empty (e.g. MIGRATION.md)',
  '文件名过长（上限 40 字符）': 'The file name is too long (max 40 characters)',
  '存在非法字符：仅允许字母开头，字母 / 数字 / 连字符 / 下划线（.md 后缀可省略，自动补全；不支持子目录）': 'Invalid characters: must start with a letter, then letters / digits / hyphens / underscores (the .md suffix is optional and auto-completed; subdirectories are not supported)',
  '超出自定义文档数量上限（20 份）': 'Too many custom documents (max 20)',
  '发布流程数据未就绪：请先刷新或重试后再添加自定义文档': 'Release-flow data not ready: refresh or retry before adding a custom document',
  '（等待下一文件回执）': '(waiting for the next file receipt)',
  '重新从磁盘读取全部文件内容与状态（外部 IDE 修改后取回最新内容，并做基准变更检测）': 'Re-read all files and their states from disk (pick up external IDE edits and re-run the baseline-change check)',
  '复制 AI 总结提示词到剪贴板，交给 AI Agent 逐文件总结默认语言文档（标准 4 类 + 自定义文档；已审核文件跳过；也可不经 AI 总结直接审查）': 'Copy the AI summary prompt to the clipboard and hand it to an AI Agent to summarize the default-language files (4 standard types + custom documents; reviewed files are skipped; you can also review directly without AI summarization)',
  // BUG-20260925-006：审查对话框去编辑化——title 收敛为只读核对 + 通过审核（编辑走②二次编辑）
  '打开审查对话框：按文档类型页签（四类 + LICENSE + 自定义）、全语言栏同步滚动对比，逐文件通过审核（只读核对，编辑走「② 二次编辑」）': 'Open the review dialog: doc-type tabs (four types + LICENSE + custom), one pane per language with synced scrolling, per-file approve (read-only checking; edit in "2) Secondary edit")',
  '把语言集内文档、LICENSE 与自定义文档提交到本地 dev 分支（pathspec 限定，不夹带业务源码）': 'Commit the docs in the language set plus LICENSE and custom documents to the local dev branch (pathspec-limited, no business source code included)',
  // REQ-20260924-003 弹窗清单精简：「LICENSE 文件与项目实际开源口径一致（许可证类型由人工确认，
  // 本单不做自动校验）」随静态占位行移除，词条已清理
  // REQ-20260922-005 选择开源协议弹框（「AI 总结」时 LICENSE 未编写触发；表格罗列主流协议
  // 的定义 / 官网 / 优劣）。协议名 / SPDX 标识 / 官网 URL 是标识，随 data-i18n-skip 豁免；
  // 目录 11 项 definition / pros / cons 逐句登记（键 = license-catalog.mjs 中文原文全文）。
  // REQ-20261220-007：许可证文件名统一为无扩展名的 LICENSE。
  '选择开源协议（LICENSE 尚未编写）': 'Choose an open-source license (LICENSE not written yet)',
  '选择开源协议': 'Choose an open-source license',
  'AI 总结不覆盖 LICENSE：请选择开源协议，确认后写入该协议的标准文本（含占位符如 <year> <copyright holders>，审查时人工确认填写）；写入后 LICENSE 转为「待审核」，由人工在「审查」中通过审核。协议口径以官网为准。': 'AI summary does not cover LICENSE: choose an open-source license and confirm to write its standard text (placeholders such as <year> <copyright holders> are kept for you to fill in during review); after writing, LICENSE becomes "awaiting review" and is approved manually in "Review". The license terms are defined by the official site.',
  '选择协议即写入标准文本；也可暂不选择，稍后在「审查」中人工编写。': 'Picking a license writes its standard text; you can also skip for now and write it manually later in "Review".',
  '协议': 'License',
  '定义': 'Definition',
  '官网': 'Official site',
  '优势': 'Pros',
  '劣势': 'Cons',
  '宽松': 'Permissive',
  '弱著佐权': 'Weak copyleft',
  '强著佐权': 'Strong copyleft',
  '写入 LICENSE 并继续总结': 'Write LICENSE and continue summarizing',
  '暂不选择，继续 AI 总结': 'Skip for now, continue AI summary',
  '写入中…': 'Writing…',
  '正在加载协议目录…': 'Loading the license catalog…',
  // 目录文案（license-catalog.mjs，11 项 definition / pros / cons）
  '最常用的宽松许可：几乎允许任何使用、修改与再分发（含商用与闭源），只需保留版权与许可声明。': 'The most widely used permissive license: permits almost any use, modification and redistribution (including commercial and closed-source) as long as the copyright and license notice are retained.',
  '极简，条款易读易遵守': 'Minimal and easy to read and comply with',
  '兼容绝大多数其他协议，商用闭源友好': 'Compatible with most other licenses; friendly to commercial closed-source use',
  '生态采用面最广，开源项目默认首选之一': 'The broadest ecosystem adoption — a default first choice for open-source projects',
  '不含专利授权条款（对比 Apache-2.0）': 'No explicit patent grant (unlike Apache-2.0)',
  '不要求修改后开源，衍生品可完全闭源': 'Derivatives are not required to be open source and may be fully closed-source',
  '宽松许可并含明确专利授权与商标条款：允许商用、修改与再分发，需保留声明并标注修改。': 'A permissive license with an explicit patent grant and trademark terms: commercial use, modification and redistribution are allowed; notices must be kept and modifications marked.',
  '含专利授权，降低专利诉讼风险': 'Includes a patent grant, reducing patent-litigation risk',
  '要求标注修改，工程协作口径清晰': 'Requires modified files to be marked, keeping collaboration clear',
  '可与 GPL-3.0 单向兼容组合': 'One-way compatible with GPL-3.0 combinations',
  '条款较长，合规成本高于 MIT / BSD': 'Longer terms; compliance costs more than MIT / BSD',
  '分发时需附上完整许可文本': 'The full license text must accompany distributions',
  '经典宽松许可（BSD 三条款）：保留声明即可任意使用与再分发，附加禁止以作者名义背书宣传。': 'The classic permissive BSD 3-clause license: any use and redistribution with notices retained, plus a clause banning use of the authors\u2019 names for promotion.',
  '条款简短、约束少，商用友好': 'Short terms with few restrictions; commercial-friendly',
  '「非背书」条款保护作者名义': 'The non-endorsement clause protects the authors\u2019 names',
  '不含专利授权条款': 'No patent-grant clause',
  '不要求衍生品开源': 'Derivatives are not required to be open source',
  'BSD 两条款（简化版）：保留版权与声明即可任意使用与再分发，无背书限制条款。': 'The BSD 2-clause (simplified) license: any use and redistribution with the copyright notice retained; no endorsement clause.',
  '极简宽松，合规负担最小': 'Extremely simple and permissive with the least compliance burden',
  '无专利授权、无背书保护': 'No patent grant and no non-endorsement protection',
  '生态使用面窄于 MIT': 'Less widely adopted than MIT',
  'MIT 的功能等价简化版（OpenBSD / FreeBSD 系常用），法律措辞更现代简练。': 'A functionally equivalent, simplified MIT (common in the OpenBSD / FreeBSD family) with more modern, concise legal wording.',
  '文本最简练之一，语义与 MIT 等价': 'Among the shortest license texts; equivalent in meaning to MIT',
  '认知度低于 MIT，部分法务不熟悉': 'Less well known than MIT; some legal teams are unfamiliar with it',
  '文件级弱著佐权：修改 MPL 文件本身须以 MPL 开源，可与专有代码以文件为界组合分发。': 'File-level weak copyleft: modified MPL files must stay MPL-licensed, while proprietary code can be combined and distributed with files as the boundary.',
  '文件级隔离：专有代码可并存同仓库': 'File-level isolation: proprietary code can coexist in the same repository',
  '含专利授权与专利报复防御条款': 'Includes a patent grant and patent-retaliation defense clauses',
  '文件内修改须开源，混合工程需厘清边界': 'In-file modifications must be open sourced; mixed projects must keep boundaries clear',
  '合规复杂度高于宽松协议': 'Higher compliance complexity than permissive licenses',
  '库级弱著佐权（基于 GPL-3.0）：以库形式被链接的应用可闭源，修改库本身须以 LGPL 开源。': 'Library-level weak copyleft (based on GPL-3.0): applications linking the library may stay closed-source, while modifications to the library itself must be LGPL.',
  '允许闭源应用链接使用': 'Allows closed-source applications to link and use it',
  '库本身的改进强制回馈社区': 'Improvements to the library itself must be given back to the community',
  '动态 / 静态链接与衍生判定复杂': 'Dynamic / static linking and derivative-work rules are complex',
  '标准文本含 GPL 全文，篇幅长': 'The standard text includes the full GPL and is long',
  '强著佐权：分发基于 GPL 的软件必须以 GPL 向接收者提供完整对应源码。': 'Strong copyleft: distributing GPL-based software requires providing the complete corresponding source code under the GPL.',
  '强制开源衍生作品，防止闭源分叉': 'Forces derivatives to be open source, preventing closed-source forks',
  '含专利授权与反硬件锁定（tivoization）条款': 'Includes a patent grant and anti-tivoization clauses',
  '传染性强，与商业闭源模式冲突': 'Highly viral; conflicts with commercial closed-source models',
  '源码提供义务使合规要求高': 'The source-provision duty raises compliance requirements',
  '最强著佐权：即使仅以网络服务（SaaS）形式提供、不分发二进制，也须向用户提供修改后的完整源码。': 'The strongest copyleft: even when offered only as a network service (SaaS) with no binary distribution, the complete modified source must be offered to users.',
  '堵住「服务化规避开源」的漏洞': 'Closes the "SaaS loophole" around open-source obligations',
  '云服务场景保障源码开放': 'Keeps the source open in cloud-service scenarios',
  'SaaS 场景合规成本最高': 'The highest compliance cost in SaaS scenarios',
  '多数商业产品政策明确禁用 AGPL 依赖': 'Most commercial product policies explicitly ban AGPL dependencies',
  '公共域奉献：放弃全部版权，允许任何用途，不附加任何条件。': 'A public-domain dedication: all copyrights waived, any use allowed, no conditions attached.',
  '零条件，自由度最高': 'Zero conditions; maximum freedom',
  '可被 GPL 项目吸收使用': 'Can be absorbed into GPL projects',
  '部分司法辖区「公共域奉献」效力存疑': 'The public-domain dedication is of uncertain effect in some jurisdictions',
  '无专利条款，企业采用谨慎': 'No patent clause; enterprises adopt it cautiously',
  '零条款 BSD：仅保留「允许任何用途」一句的公共域风格许可。': 'Zero-clause BSD: a public-domain-style license kept to a single "permission to use" sentence.',
  '义务只有一句「允许一切」，最简': 'A single "everything allowed" sentence — the simplest duty possible',
  '比 Unlicense 措辞更保守稳妥': 'More conservative and safer wording than the Unlicense',
  '不含专利授权': 'No patent grant',
  '生态采用尚新，认知度低': 'Newer adoption and low awareness',
  // REQ-20260921-010 语言集输入框（文档编写页副标题区；默认 cn,en，逗号分隔缩写）
  '语言集': 'Language set',
  '逗号分隔的语言缩写（2–3 个字母，国际规范）；第一个语言为默认语言（文件不带后缀），其余语言文件为 KEY_lang.md；回车或失焦应用': 'Comma-separated language codes (2–3 letters, per international standard); the first language is the default (its file has no suffix), the others are KEY_lang.md; press Enter or blur to apply',
  '保存中…': 'Saving…',
  '语言集不能为空（至少一个语言缩写，如 cn,en）': 'The language set cannot be empty (at least one language code, e.g. cn,en)',
  '提交中…': 'Committing…',
  'AI 总结提示词（已复制到剪贴板，交给 AI Agent 执行；进度经 atb summary 逐文件回执，本页自动刷新）': 'AI summary prompt (copied to the clipboard — hand it to an AI Agent; progress is reported per file via atb summary and this page refreshes automatically)',
  'AI 总结已完成：待总结文件均进入「已总结待审核」，等待人工审查。': 'AI summary finished: summarized files are now "summarized, awaiting review".',
  '正在读取文档内容…': 'Reading document content…',
  '通过审核': 'Approve',
  // BUG-20261207-008：审查对话框「通过审核」在途处理中态（失败说明为服务端错误原文，属数据不进词典）
  '审核中…': 'Approving…',
  '✔ 已审核': '✔ Reviewed',
  // BUG-20260925-006：审查对话框已无编辑入口，禁用提示改为内容变化口径（服务端读盘比对回退）
  '已审核：内容再变化会自动回退待审核': 'Reviewed: any further content change reverts it to awaiting review automatically',
  '文档类型页签': 'Doc type tabs',
  '关闭对话框': 'Close dialog',
  '✕ 关闭': '✕ Close',
  '要点：': 'Key points: ',
  '版本：': 'Version: ',
  '暂无进行中的 AI 总结任务（空态）——到发布模块「文档编写」页点击「AI 总结」启动。': 'No AI summary task in progress (empty state) — start one from the "Docs writing" step in the release module.',
  // BUG-20261208-001：门禁行缺口清单拆项后「发布范围已变化」后缀成独立节点（含句尾句号）
  '；发布范围已变化，审核已失效需重新审查。': '; the release scope has changed, approvals are voided and need review again.',
  // BUG-20260926-004 审查对话框范围变化失效横幅：scopeStale 期间逐文件「通过审核」可恢复
  //（审核时点晚于范围变化时点即生效），横幅提示重新逐文件核对后再提交（静态文案）
  '发布范围已变化：请重新逐文件核对并「通过审核」后再提交': 'The release scope has changed: re-check each file and approve it again before committing',
  '（正在总结） · 独立锁 summary（与 AI 翻译 / AI 分析 / AI 开发互不占用）': '(summarizing) · independent lock summary (never conflicts with AI translation / analysis / development)',
  '· 独立锁 summary（与 AI 翻译 / AI 分析 / AI 开发互不占用）': 'independent lock summary (never conflicts with AI translation / analysis / development)',
  '✓ AI 总结提示词已复制：交给 AI Agent 逐文件执行，进度在本页与任务模块自动刷新': '✓ AI summary prompt copied: hand it to an AI Agent to run file by file; progress refreshes here and in the task module',
  '✓ AI 翻译提示词已复制：交给 AI Agent 以已审核默认语言文档为基准逐文件翻译，进度在本页与任务模块自动刷新': '✓ AI translation prompt copied: hand it to an AI Agent to translate file by file against the approved default-language docs; progress refreshes here and in the task module',
  '提示词已生成但复制失败：请在下方提示词文本框中全选（⌘A）并手动复制': 'Prompt generated but copying failed: select all (⌘A) in the prompt box below and copy manually',
  '已总结': 'Summarized',
  'AI 总结：发布文档流水线「总结 → 审查 → 提交」的第一段——对当前版本发布文档（README / CHANGELOG / FEATURES / AGENTS × 语言集，默认中英）逐文件总结，完成后进入人工审查。使用独立锁（summary.lock），与 AI 分析、AI 开发互不占用，三者可同时进行。': 'AI summary — the first stage of the release-docs pipeline (summarize → review → commit): summarize the release docs of the current version (README / CHANGELOG / FEATURES / AGENTS × language set, zh & en by default) file by file, then hand over to manual review. Uses an independent lock (summary.lock) that never conflicts with AI analysis or AI development — all three can run at the same time.',
  '进度由执行子代理经 atb summary file 逐文件回执，本面板随轮询自动刷新；完成后到发布模块「文档编写」页人工审查并提交。': 'The executing subagent reports per-file progress via atb summary file; this panel refreshes automatically with polling. When it finishes, review and commit in the "Docs writing" step of the release module.',
  // ---------- REQ-20260921-012 文档编写两阶段（默认语言先行 → AI 翻译与审查；
  // BUG-20260926-002：整体审查完结阶段与对核对话框词条已随界面移除） ----------
  // 七态文案 / 阶段条 / AI 翻译按钮与提示词 / 基准变更提示 / 门禁条口径
  //（计数词条见 EN_DYNAMIC）。文件名与语言代码是标识，沿用 data-i18n-skip 豁免。
  'AI 翻译': 'AI translation',
  '未翻译': 'Not translated',
  '正在翻译': 'Translating',
  '已翻译待审核': 'Translated, awaiting review',
  '已翻译': 'Translated',
  '（未翻译）': '(not translated)',
  '（正在翻译）': '(translating)',
  '（已翻译待审核）': '(translated, awaiting review)',
  '阶段：': 'Stages: ',
  '① 默认语言先行': '① default language first',
  '② AI 翻译与审查': '② AI translation & review',
  // BUG-20260921-013 文件区域语言页签：默认语言标记 / 页签行 aria-label / 运行角标 title
  //（组头词条「默认语言（◇，文件不带后缀）」「剩余语言（◇ · AI 翻译）」随分组标题行
  // 删除，已在 EN_DYNAMIC 清理）
  '（默认）': ' (default)',
  '文档语言页签': 'Document language tabs',
  'AI 总结进行中：当前文件在该语言页签': 'AI summary in progress: the current file is in this language tab',
  'AI 翻译进行中：当前文件在该语言页签': 'AI translation in progress: the current file is in this language tab',
  '进行中': 'In progress',
  '未解锁': 'Locked',
  '文档编写阶段推进': 'Docs-writing stage progress',
  'AI 翻译提示词（已复制到剪贴板，交给 AI Agent 执行；进度经 atb translate 逐文件回执，本页自动刷新）': 'AI translation prompt (copied to the clipboard — hand it to an AI Agent; progress is reported per file via atb translate and this page refreshes automatically)',
  'AI 翻译已完成：待翻译文件均进入「已翻译待审核」，等待人工审查。': 'AI translation finished: translated files are now "translated, awaiting review".',
  '复制 AI 翻译提示词到剪贴板：以已审核的默认语言文档为唯一基准，交给 AI Agent 逐文件翻译剩余语言文档（默认语言全部审核后解锁）': 'Copy the AI translation prompt: the approved default-language docs are the sole baseline — hand it to an AI Agent to translate the remaining-language docs file by file (unlocked once the default language is fully approved)',
  'AI 翻译进行中：提示词已交给 AI Agent，进度经 atb translate 逐文件回执，本页与任务模块自动刷新': 'AI translation in progress: the prompt has been handed to an AI Agent; progress is reported per file via atb translate and refreshes here and in the task module',
  '（正在翻译） · 独立锁 translate（与 AI 总结 / AI 分析 / AI 开发互不占用）': '(translating) · independent lock translate (never conflicts with AI summary / analysis / development)',
  '· 独立锁 translate（与 AI 总结 / AI 分析 / AI 开发互不占用）': 'independent lock translate (never conflicts with AI summary / analysis / development)',
  '锁：translate（独立锁，与 AI 总结 / AI 分析 / AI 开发隔离，互不占用）': 'Lock: translate (independent lock, isolated from AI summary / analysis / development)',
  '锁已释放（translate）。': 'Lock released (translate).',
  '进度由执行子代理经 atb translate file 逐文件回执，本面板随轮询自动刷新；完成后到发布模块「文档编写」页人工审查。': 'The executing subagent reports per-file progress via atb translate file; this panel refreshes automatically with polling. When it finishes, review manually in the "Docs writing" step of the release module.',
  'AI 翻译：文档编写三阶段的第二段——默认语言四文件全部人工审核后，以已审核的默认语言文档为唯一翻译基准，逐文件产出剩余语言文档，完成后进入人工审查。使用独立锁（translate.lock），与 AI 总结、AI 分析、AI 开发互不占用，可同时进行。': 'AI translation — the second stage of docs writing: after the four default-language files are all manually approved, produce the remaining-language docs file by file with the approved default-language docs as the sole translation baseline, then hand over to manual review. Uses an independent lock (translate.lock) that never conflicts with AI summary, analysis or development — all can run at the same time.',
  '暂无进行中的 AI 翻译任务（空态）——到发布模块「文档编写」页默认语言审核完毕后点击「AI 翻译」启动。': 'No AI translation task in progress (empty state) — start one from the "Docs writing" step in the release module after the default language is fully approved.',
  // ---------- REQ-20260924-001 AI 校对提示词派发核查（BUG-20260926-002：完结对核对话框
  // 与「运行自动检查」词条已随宿主移除，仅保留五步 ③ 校对入口相关词条）----------
  'AI 校对': 'AI proofread',
  '✓ AI 校对提示词已复制：交给 AI Agent 逐文件核查默认语言文档（错别字与行文规范），结果自动回执': '✓ AI proofread prompt copied: hand it to the AI Agent to check the default-language docs file by file (typos & writing conformity); results are reported back automatically',
  '已核查': 'Checked',
  // REQ-20260924-001 命令模块注册表（cli-registry docscheck 组：分组名 / 说明 / 参数标签 /
  // 占位提示，命令名与 CLI 原文不译）
  '发布文档 AI 校对': 'Release-docs AI proofread',
  '启动一轮 AI 校对（默认语言文件错别字与行文规范核查；返回 runId + 提示词；独立锁 docscheck）': 'Start a round of AI proofreading (checks default-language files for typos and writing conformity; returns runId + prompt; independent lock docscheck)',
  '逐文件结果回执（核查中 / 通过 / 发现问题，fail 必带 --issues）': 'Per-file result receipt (checking / pass / issues found; fail requires --issues)',
  '--issues 问题清单': '--issues issue list',
  '完成回执（核查结果自动上报看板展示）': 'Completion receipt (check results are reported to the board automatically)',
  '校对要点': 'Proofread points',
  '中断回执（不悬挂「核查中」，可重启续跑）': 'Interruption receipt (never left hanging on "checking"; restartable)',
  '结果视图（pass/fail/pending、问题清单）': 'Result view (pass/fail/pending, issue list)',
  // REQ-20260920-004 命令模块（界面框架 / 详情与执行 / 确认弹窗 / 输出与历史 / serve 状态；
  // 命令名与参数保持 CLI 原文不译，注册表 scripts/lib/cli-registry.mjs 的分组名 / 说明 /
  // 参数标签 / 占位提示一并收录——动态拼接句见 EN_DYNAMIC）
  '命令': 'Commands',
  'atb 命令统一入口：选择命令，按提示填参执行': 'Unified entry for atb commands: pick a command, fill in parameters, run',
  '最近执行': 'Recent',
  '全部命令': 'All commands',
  '搜索命令或说明（按 / 聚焦）…': 'Search commands or descriptions (press / to focus)…',
  '正在读取命令清单…': 'Loading command catalog…',
  '无匹配命令。': 'No matching commands.',
  '命令列表': 'Command list',
  '命令列表区': 'Command list area',
  '左缘视图页签': 'Left vertical view tabs',
  '搜索命令': 'Search commands',
  '最近执行列表（按命令去重前 10）': 'Recent runs (deduplicated by command, top 10)',
  '需确认': 'Confirm required',
  '影响提示': 'Impact notice',
  '终端执行': 'Terminal only',
  '暂无最近执行：命令成功执行后，这里按命令去重展示最近 10 条，点击在右侧回填该次参数快速再执行；也可切换「全部命令」页签选择命令。': 'No recent runs yet: after a command succeeds, its latest 10 commands are listed here deduplicated; click one to refill its parameters on the right for a quick rerun, or switch to the "All commands" tab to pick a command.',
  '在左侧点击命令，右侧显示说明、参数表单与执行入口；输出与执行历史在下方回显。': 'Click a command on the left to see its description, parameter form and run entry on the right; output and run history appear below.',
  '该命令无位置参数。': 'This command takes no positional arguments.',
  '常用选项：': 'Common options: ',
  '附加参数（可选，空白分隔）': 'Extra arguments (optional, space-separated)',
  '（必填）': '(required)',
  '（可选）': '(may be omitted)',
  '执行': 'Run',
  '执行中…': 'Running…',
  '确认执行': 'Confirm run',
  '长耗时命令：异步执行，不阻塞看板轮询。': 'Long-running command: runs asynchronously without blocking board polling.',
  '执行影响：版本一致时为「复用现有实例」的空操作，正常回显输出；磁盘代码较新时服务自动重启——本次响应会丢失、界面短暂断连，属预期而非执行失败，重启完成后界面自动恢复。': 'Execution impact: if the version matches, it is a no-op reusing the running instance and echoes the output normally; if the on-disk code is newer, the service restarts automatically — the response of this request is lost and the UI disconnects briefly, which is expected rather than a failure; the UI recovers automatically via polling after the restart.',
  '该命令面向本机终端环境（PATH / 常驻服务），不适合经网页下发；请在终端执行：': 'This command targets the local terminal environment (PATH / resident services) and is not dispatched from the web UI; run it in a terminal: ',
  '界面已禁用执行入口': 'The run entry is disabled in the UI',
  '当前项目尚未初始化看板：该命令依赖看板数据，请先初始化。': 'This project has no board data yet: the command depends on it — initialize first.',
  '去初始化': 'Go initialize',
  '已回填该命令最近一次执行参数，核对后可直接执行。': 'Parameters from the last successful run of this command are refilled — review and run again.',
  '确认执行该命令？': 'Run this command?',
  '高危命令可能不可恢复或影响全局，请核对完整命令与参数：': 'High-impact commands may be irreversible or affect everything; verify the full command and arguments:',
  '取消（返回表单，参数保留）': 'Cancel (back to the form, parameters kept)',
  '已取消：高危命令未执行，参数保留。': 'Canceled: the high-impact command was not run; parameters are kept.',
  '✓ 成功 · 退出码 0': '✓ Success · exit code 0',
  '✗ 失败': '✗ Failed',
  '✗ 结果未知': '✗ Result unknown',
  '（无输出）': '(no output)',
  '输出': 'Output',
  '复制输出': 'Copy output',
  '已复制输出': 'Output copied',
  '剪贴板不可用：请手动选择输出文本复制': 'Clipboard unavailable: select the output text manually and copy',
  '执行历史（本次会话 · 最近 20 次）': 'Run history (this session · last 20)',
  '暂无执行记录': 'No runs yet',
  '成功': 'Success',
  '回看输出': 'View output',
  '服务重启中，稍后自动恢复（serve 自动重启，界面短暂断连属预期）': 'Service restarting — it will recover shortly (serve auto-restart; a brief UI disconnect is expected)',
  '服务已恢复（serve 重启完成；本次输出经重启丢失属预期）。': "Service recovered (serve restart finished; this request's output was lost as expected).",
  '服务不可达或已重启，执行结果未知，可重试。': 'Service unreachable or restarted; the result is unknown — you can retry.',
  '服务已重启，执行结果未知（记录丢失），可重试或到终端核实。': 'Service restarted and the run record was lost; the result is unknown — retry or verify in a terminal.',
  '不允许在参数中携带 --dir：项目根由服务端统一注入': '--dir is not allowed in arguments: the project root is injected by the server',
  '该项目没有命令执行记录（服务可能已重启；此前在途执行的结果未知）': 'No command run record for this project (the service may have restarted; the outcome of the previous in-flight run is unknown)',
  // BUG-20260925-002 已应用建议再次接受：非失败口径（区别于过期误报）
  '✓ 该建议此前已应用：当前内容已是建议后的文本，无需重复操作': '✓ This suggestion was already applied: the current text already matches the suggestion — no action needed',
  // REQ-20260929-004 Apple 系应用内测（TestFlight）与上架（ASC）：设置「上架目标」分区。
  // 旧六步流程、内测页签、发布页上架区域与「ASC 上架状态」检测项已随 REQ-20261215-004 删除；
  // 分区说明词条现取 BUG-20261220-016 的十三步动作清单口径（键见文件头 REQ-20261031-001 设置区块），
  // 保存成功提示按 BUG-20261220-017 整键替换（见下「已保存。发布上传环节按新目标处理。」），
  // 死词条（「当前项目的上架目标位置…」无界面引用）一并清理。动态拼接句见 EN_DYNAMIC。
  '正在读取上架目标…': 'Loading release target…',
  '不涉及': 'Not involved',
  '⚠ 未检测到 ASC 凭据（~/.appstoreconnect/config.json）：目标为 App Store 时，内测与上架前需先完成配置（凭据内容不会进入看板数据或日志）。': '⚠ No ASC credentials detected (~/.appstoreconnect/config.json): with the App Store target, configure them before beta and store release (credential contents never enter board data or logs).',
  '已保存。发布上传环节按新目标处理。': 'Saved. The publish upload step follows the new target.',
  // REQ-20261210-009 上架目标增加 NPM：锁定信息条、NPM 选项描述、代创建需求条目提示与入口
  //（创建 / 暂不 / 创建中）、折叠区 NPM 说明（带单号与原因的拼接句见 EN_DYNAMIC）
  '已检测到 package.json 配置了 npm 发布：上架目标锁定为 NPM（移除该配置后可改选）。': 'npm publishing detected in package.json: the release target is locked to NPM (remove that configuration to choose again).',
  '发布到 npm 仓库（按 package.json 的 npm 发布配置）': 'Publish to the npm registry (per the npm publish configuration in package.json)',
  '当前项目 package.json 未配置 npm 发布，可以让看板代你创建一条需求条目来补齐配置。': "npm publishing is not configured in this project's package.json; the board can create a requirement item for you to complete the configuration.",
  '创建需求条目': 'Create requirement item',
  '暂不': 'Not now',
  '创建中…': 'Creating…',
  'NPM：上架目标记录为 npm；发布统一执行十三步动作清单，第⑬步按 package.json 的 npm 发布配置上传 npm 仓库，未配置仓库时按本地版本包完成、不上传。': 'NPM: the release target is recorded as npm; publishing runs the same 13-step action checklist, and step 13 uploads to the npm registry per the npm publish configuration in package.json — without a configured registry it completes with the local version package and skips the upload.',
  '内测': 'Beta',
  '发布流程步骤': 'Release flow steps',
  '正在读取内测记录…': 'Loading beta record…',
  '重试只重新读取记录，不执行任何内测操作。': 'Retry only reloads the record; no beta action is executed.',
  '当前上架目标为「不涉及」：无内测任务（可在「设置 → 上架目标」切换为 App Store）。': 'Release target is "Not involved": no beta task (switch to App Store in Settings → Release target).',
  '内测任务': 'Beta task',
  '内测阶段进度': 'Beta stage progress',
  '构建': 'Build',
  '上传': 'Upload',
  'ASC 处理': 'ASC processing',
  '推送到 TestFlight': 'Push to TestFlight',
  '重试推送': 'Retry push',
  '推送中…': 'Pushing…',
  '等待 ASC 处理…': 'Waiting for ASC processing…',
  '内测完成': 'Beta complete',
  '确认完成': 'Confirm finish',
  '本版构建已处理为 VALID（内测中）。确认完成后内测任务结束并记录完成时点，「发布」步将解锁；完成后不可重复提交。': 'The build for this version has been processed as VALID (in beta). Confirming ends the beta task and records the completion time, unlocking the "Release" step; it cannot be submitted again afterwards.',
  '内测任务已结束（完成时点已记录）；「发布」步已随内测完成解锁。': 'The beta task has ended (completion time recorded); the "Release" step is unlocked accordingly.',
  '版本信息（App Store Connect）': 'Version info (App Store Connect)',
  '同步中…': 'Syncing…',
  '✓ 已同步': '✓ Synced',
  '相关链接': 'Related links',
  'App Store Connect 版本页 ↗': 'App Store Connect version page ↗',
  '上架（App Store Connect）': 'Store release (App Store Connect)',
  '自动配置上架': 'Automate store setup',
  '配置中…': 'Configuring…',
  '重试失败项': 'Retry failed items',
  'ASC 版本页 ↗': 'ASC version page ↗',
  '自动执行 ASC 可自动化配置项（逐项反馈结果；重试只执行未完成项，不重复已成功操作）。最终「Submit for Review」提审由你在 ASC 手动操作，本看板不调用提审接口；上架成功（已上线）才能通过发布检查。': 'Runs the ASC-automatable setup items one by one (per-item results; retry executes only unfinished items and never repeats succeeded ones). The final "Submit for Review" is done manually in ASC — this board never calls the submission API; publishing checks pass only when the app is live on the store.',
  '✓ 内测推送已开始：阶段进度在本页轮询展示': '✓ Beta push started: stage progress is polled on this page',
  '✕ 上架目标为「不涉及」，无需内测': '✕ Release target is "Not involved"; no beta needed',
  '✕ 上架目标为「不涉及」，无需自动配置上架': '✕ Release target is "Not involved"; no store automation needed',
  '✓ 内测任务已完成：完成时点已记录，「发布」步已解锁': '✓ Beta task finished: completion time recorded; "Release" step unlocked',
  '✓ 上架自动化配置完成': '✓ Store setup automation completed',
  'ASC 上架状态': 'ASC release status',
  // REQ-20260930-002 beta 推送签名能力预检与签名错误指引：预检失败修复区（缺失清单 /
  // 一键修复入口与说明）、修复确认弹窗、指引首屏与原始错误展开（动态句见 EN_DYNAMIC）
  '签名能力预检未通过：App ID 缺失下列能力': 'Signing capability precheck failed: the App ID lacks the following capabilities',
  '可经 ASC API 自动启用': 'Can be enabled automatically via the ASC API',
  '需人工处理': 'Requires manual action',
  '一键修复（确认后经 ASC API 启用）': 'One-click fix (enable via the ASC API after confirmation)',
  '一键修复仅启用 ASC API 支持的能力且需确认执行；iCloud 容器注册与关联、App Groups 等无 API 项须人工处理（Xcode Signing & Capabilities 或网页 Identifiers 勾选）。': 'The one-click fix only enables capabilities the ASC API supports and requires explicit confirmation; items with no API (iCloud container registration & association, App Groups, etc.) must be handled manually (Xcode Signing & Capabilities or the Identifiers page on the web).',
  '一键修复确认': 'One-click fix confirmation',
  '即将修改开发者账号：为该 App ID 启用上列 ASC API 可修复能力（仅白名单内）。iCloud 容器注册与关联、App Groups 等无 API 项仍需人工处理；不会静默执行任何其他账号变更。': 'This will modify your developer account: the API-fixable capabilities listed above will be enabled for the App ID (whitelist only). Items with no API (iCloud container registration & association, App Groups, etc.) still need manual action; no other account changes are made silently.',
  '确认修复': 'Confirm fix',
  '修复中…': 'Fixing…',
  '查看原始错误详情': 'View raw error details',
  '已执行': 'Executed',
  // REQ-20260930-003 内测任务流程收敛：上传后下一步指引（动态句见 EN_DYNAMIC）、版本号
  // 锁定版本计划（只读展示）。BUG-20260930-008：What's New 展示区与手动同步按钮删除，
  // 相关词条（标题行 / 按钮与提示 / 同步结果 toast）随界面清理。
  '版本号': 'Version',
  '构建号': 'Build number',
  '（取自版本计划，只读）': '(from the version plan, read-only)',
  '（推送时自动生成）': '(auto-generated on push)',
  '（自动生成，只读）': '(auto-generated, read-only)',
  '打开 TestFlight ↗': 'Open TestFlight ↗',
  '打开 App Store Connect ↗': 'Open App Store Connect ↗',
  // BUG-20260930-009 内测 What's New 同步失败恢复可见：「重试同步」按钮复用既有词条；
  // 手动重试成功 toast（常态 synced / missing 仍不上界面，沿用 BUG-20260930-008 口径）。
  "✓ What's New 已重新写入 ASC（内容取自 CHANGELOG 当前版本小节）": "✓ What's New has been rewritten to the ASC (content taken from the current version section of CHANGELOG)",
  // REQ-20260930-004 内测任务重新上传（新构建号）：testing / failed 双入口按钮、构建历史
  // 展示、结果 toast 与失败态双入口区分说明（插值句见 EN_DYNAMIC）。
  '重新上传新构建': 'Re-upload a new build',
  '重新构建上传': 'Rebuild & upload',
  '确认重新上传': 'Confirm re-upload',
  '构建历史': 'Build history',
  '（已轮替）': ' (retired)',
  '（当前）': ' (current)',
  '✓ 重新上传已开始：将生成新构建号，阶段进度在本页轮询展示': '✓ Re-upload started: a new build number will be generated; stage progress is polled on this page',
  '重试推送＝查询既有上传（不重复上传，适用等待超时 / 服务中断恢复）；重新构建上传＝生成新构建号（适用 ASC 处理失败 INVALID 等旧构建已失效场景）。': 'Retry = queries the existing upload (no re-upload; for wait-timeout / service-interruption recovery); rebuild & upload = generates a new build number (for cases where the old build is no longer usable, e.g. ASC processing failed with INVALID).',
  // REQ-20260930-006 新建面板常驻「目标项目」条：正常 / 加载中 / 无法确认三态文案、
  // 切换提示、底栏注与提交拒绝 toast（短名 / 路径为数据不译，悬浮 title 不进词典）
  '将创建到项目': 'Will be created in project',
  '正在确认目标项目…': 'Confirming target project…',
  '项目列表加载中，暂不显示猜测性项目名': 'Project list is loading; no guessed project name is shown',
  '无法确认目标项目（项目列表加载失败）': 'Cannot confirm the target project (project list failed to load)',
  '请在顶栏项目选择器重试后继续；提交已暂停，不会静默创建到旧项目': 'Retry from the project selector in the top bar to continue; submitting is paused and nothing will be silently created in a stale project',
  '目标已切换（已填内容保留）': 'Target switched (entered content kept)',
  '提交目标以上方项目条为准': 'Submissions go to the project shown in the banner above',
  '目标项目未确认，提交已禁用': 'Target project unconfirmed — submitting is disabled',
  '目标项目未确认，无法创建': 'Target project unconfirmed; cannot create',
  // REQ-20261030-001 定时任务（任务模块页签 + 全局「定时测试结果」区）：固定按钮 / 徽标 / 空态文案
  //（带数字 / 名称 / 路径的拼接句见 EN_DYNAMIC）
  '定时任务': 'Scheduled tests',
  '新建定时任务': 'New scheduled task',
  '保存': 'Save',
  '取消': 'Cancel',
  '编辑': 'Edit',
  '删除': 'Delete',
  '终止': 'Abort',
  '终止测试': 'Abort test run',
  '复制': 'Copy',
  '复制结果与输出': 'Copy result & output',
  '已复制': 'Copied',
  '查看输出': 'View output',
  '关闭': 'Close',
  '运行中': 'Running',
  '立即运行': 'Run now',
  '手动触发': 'Manual run',
  '运行中（手动触发）': 'Running (manual run)',
  '已延后': 'Deferred',
  '已停用': 'Disabled',
  '通过': 'Passed',
  '失败': 'Failed',
  '已人工终止': 'Manually aborted',
  '暂无运行记录': 'No run records yet',
  // REQ-20261204-001 定时测试运行进度：阶段名与阶段结论（「进行中」「通过」「失败」「已终止」
  // 「未记录」已有词条，直接复用；开始行与已用 / 耗时 / 轮次进度的拼接句见 EN_DYNAMIC）
  '静态检查（lint）': 'Lint',
  '全量测试': 'Full test run',
  '失败重跑': 'Failure rerun',
  '本轮结论': 'Final result',
  '等待中': 'Pending',
  '有失败': 'Had failures',
  '无需重跑': 'Not needed',
  '重跑后通过': 'Passed after rerun',
  '仍有失败': 'Failures remain',
  '未执行': 'Not run',
  '无法判断': 'Unknown',
  '不足 1 秒': 'Under 1s',
  '定时测试进度': 'Scheduled test progress',
  '定时测试结果': 'Scheduled test results',
  '定时测试结果加载中…': 'Loading scheduled test results…',
  '没有项目配置定时任务（到各项目任务模块「定时任务」页签创建）。': 'No project has scheduled tasks configured (create one in a project\'s Tasks tab, Scheduled tests).',
  '没有更早的运行记录': 'No earlier run records',
  '还没有定时任务': 'No scheduled tasks yet',
  '保留失败：': 'Kept failures: ',
  // REQ-20261214-003 创建定时任务的「脚本设置」提示区：标题 / 按钮 / 尾注 / package.json 不可读
  // 提示（缺失行与成功提醒等带脚本名、命令、原因的拼接句见下方 EN_DYNAMIC 的同名区块；
  // 「提交中…」沿用既有词条）
  '项目缺少定时测试需要的 npm 脚本': 'Project is missing npm scripts needed by scheduled tests',
  '添加脚本并创建任务': 'Add scripts and create task',
  '暂不设置': 'Not now',
  '确认后将修改项目根 package.json（只添加缺失脚本，不动其他配置）；该文件请自行检查并提交。': 'Confirming will modify the project root package.json (only adding the missing scripts, touching nothing else); please review and commit that file yourself.',
  '无法读取项目 package.json（文件缺失或损坏），无法自动添加脚本。请先在项目根准备好 package.json 再试。': 'Cannot read the project package.json (file missing or corrupted), so the scripts cannot be added automatically. Prepare a package.json at the project root first and try again.',
  // REQ-20261204-002 任务模块运行结果区：新增按钮词条（展开后「查看输出」变为「收起输出」；
  // 带数字 / 名称的句子与读屏名称见 EN_DYNAMIC）
  '收起输出': 'Hide output',
  '复制失败，请手动复制（已全选）': 'Copy failed — please copy manually (text pre-selected)',
  '确认终止本次定时测试？': 'Abort this scheduled test run?',
  // REQ-20261203-003 SPEC-07 页脚五改：去变异测试两步，改讲覆盖率与耗时统计，历史变异记录只读保留
  // REQ-20261209-001：任务类型描述改为两段编排（先 lint 后带覆盖率的全量测试）
  '任务类型固定为「先静态检查（npm run lint），再跑带覆盖率的全量测试（npm run test:coverage）」，不接受自定义命令。': 'The task type is fixed to "lint first (npm run lint), then run the coverage-enabled full test suite (npm run test:coverage)"; custom commands are not accepted.',
  '全量测试先 lint 再跑全部测试文件；有失败用例时自动重跑，最多两次，重跑后通过的算通过，lint 失败不重跑；尚未开始开发的条目（待接受 / 已接受 / 已计划）的用例失败属预期红灯，不算问题。': 'The full run lints first, then runs all test files; failed cases are rerun automatically up to twice, rerun passes count as passed, lint failures are not rerun; failures of not-yet-developed items (submitted / accepted / planned) are expected red lights and are not treated as problems.',
  // REQ-20261211-004 SPEC-09：页脚功能说明第三条改写为反映例外机制的准确说法（判定规则变化）
  // REQ-20261213-006 SPEC-05：第三条补行覆盖率口径（两指标各自比较、任一下降告警；词条键随中文原文变化）
  '全量测试同时统计分支覆盖率、行覆盖率与用例执行耗时：分支覆盖率与行覆盖率各自和本项目最近一次成功且采集到该指标的全量测试比较，比它低就告警；有用例执行超过上限也告警——未登记例外的用例上限为 2 秒，已登记例外（耗时告警块上可登记）的用例按登记的上限判定；没有可比基准或本次未采集到覆盖率时如实说明，不算问题。': 'The full run also tracks branch coverage, line coverage and per-case durations: branch coverage and line coverage are each compared with the most recent successful full run of the same project that collected that metric, and an alert is raised when either drops; a case that takes longer than its limit also raises an alert — the limit is 2 seconds for cases without a registered exception, and cases with a registered exception (register on the slow-case alert block) are judged by the registered limit; when there is no comparable baseline or this run collected no coverage, the panel says so plainly and it is not treated as a problem.',
  '什么情况会自动提 Bug：lint 失败，或有失败用例重跑后仍失败。同一用例不会重复提，会追加到之前未完成的 Bug 上。': 'When a Bug is filed automatically: when lint fails, or when a case still fails after the reruns. The same case is not filed twice; new records are appended to the earlier Bug that is still open.',
  '运行结果怎么算：lint 失败或有保留失败，这次运行记为失败；之前运行的变异测试记录仍只读保留，可随时查看。': 'How the run result is decided: the run counts as failed when lint fails or there are retained failures; mutation test records from earlier runs stay available read-only.',
  // REQ-20261211-004 SPEC-09 用例耗时例外：登记入口与按钮、登记 / 修改弹窗、清单管理弹窗、撤销
  // 确认框与校验提示（带数字 / 耗时 / 清单条数 / 服务端原因的拼接句见下方 EN_DYNAMIC 的同名区块）
  '登记为例外': 'Register exception',
  '登记耗时例外': 'Register slow-case exception',
  '修改耗时例外': 'Edit slow-case exception',
  '该用例已登记例外，可在例外清单中修改': 'Already registered; edit it in the exceptions list',
  '展开': 'Expand',
  '收起': 'Collapse',
  '用例': 'Case',
  '上限': 'Limit',
  '秒': 's',
  '理由': 'Reason',
  '例如：流程需要 49 次点击，单独运行 3.8 秒': 'e.g. the flow needs 49 clicks and takes 3.8s on its own',
  '上限必须大于 2 秒': 'The limit must be greater than 2 seconds',
  '理由不能为空': 'The reason cannot be empty',
  '还没有登记任何用例耗时例外': 'No slow-case exceptions registered yet',
  '撤销耗时例外': 'Revoke slow-case exception',
  '撤销后该用例将回到 2 秒判定上限，确认撤销？': 'After revoking, this case goes back to the 2-second limit. Revoke?',
  '确认撤销': 'Revoke',
  '已登记并留痕提交': 'Registered with a trace commit',
  '已修改并留痕提交': 'Saved with a trace commit',
  '已撤销并留痕提交': 'Revoked with a trace commit',
  '清单加载中…': 'Loading exceptions…',
  // BUG-20261130-001 定时任务空状态提示：行内代码 npm test 把段落切成前后两截文本，分别登记
  // REQ-20261203-003 SPEC-07：后半截改讲覆盖率与耗时统计
  // REQ-20261213-006 SPEC-05：后半截补行覆盖率口径（词条键随中文原文变化）
  '定时任务按 cron 表达式（分 时 日 月 周）到点自动在服务端跑一遍': 'Scheduled tasks run',
  '（先 lint 再全部测试文件），同时统计分支覆盖率、行覆盖率与用例执行耗时，任一覆盖率下降或有用例超过 2 秒就告警。结果在顶栏「全局」面板的「定时测试结果」区查看。点「新建定时任务」创建第一条。': ' (lint first, then all test files) automatically on the server at the cron schedule (minute hour day month weekday), and also track branch coverage, line coverage and per-case durations, alerting when either coverage drops or a case takes over 2 seconds. Results appear under "Scheduled test results" in the Global panel. Click "New scheduled task" to create the first one.',
  'cron 表达式为五段式「分 时 日 月 周」，按看板服务所在机器的本地时区解释；如': 'A cron expression has five fields "minute hour day month weekday", interpreted in the board server\'s local timezone; e.g.',
  '表示每天 02:30。': 'means 02:30 every day.',
  // REQ-20261127-001 变异测试：固定小节标题（带数字的拼接句见 EN_DYNAMIC）
  '变异测试断言成功的用例：': 'Mutation checks — cases that passed (suspects):',
  '未真正执行的用例：': 'Cases not actually run:',
  // BUG-20261202-036 变异测试逐用例结论段：小节标题与四种结论用词（沿用摘要既有说法）
  '变异测试逐用例结论：': 'Mutation checks — verdict per case:',
  '断言成功（有问题）': 'passed (suspect)',
  '断言失败（没问题）': 'failed (verified)',
  '不稳定（先通过后失败）': 'unstable (passed then failed)',
  '未真正执行（复跑轮次缺结果）': 'not actually run (missing from a rerun)',
  // REQ-20261210-002 取消合入：按钮与弹窗（REQ-20261215-003 起徽标取消，已合入由状态本身表达）
  //（标题 / 说明 / 原因选项 / 按钮；带条目编号与两个新单号的拼接句见 EN_DYNAMIC）
  '未合入': 'Not merged',
  '开发改动已合回 dev；如需放弃本次合入请用『取消合入』': 'Merged into dev; to abandon this merge use "Cancel merge"',
  '代码尚未合回 dev，可退回重新分析和开发': 'Not merged into dev yet; you can return it for re-analysis and re-development',
  '取消合入': 'Cancel merge',
  '放弃本次合入：新提一个回退该条目全部提交的需求单，并新建一个复制原条目内容的需求单': 'Abandon this merge: file a new requirement to revert all of this item\'s commits, and create another requirement copying the original item\'s content',
  '需求不合理': 'Unreasonable requirement',
  '实现不合理': 'Unreasonable implementation',
  '质量不过关': 'Quality below bar',
  '确认取消合入': 'Confirm cancel merge',
  '回退前请先评估是否涉及其他条目的代码调整；回退不能在 AI 分析或开发任务实施中进行。': 'Before reverting, assess whether other items\' code needs adjusting; a revert must not run while an AI analysis or development task is in progress.',
  // REQ-20261210-012 已完成条目「取消发布」：按钮（弹窗标题 / 说明 / 成功 toast 的带编号拼接句见 EN_DYNAMIC；
  // 原因选项与回退评估说明沿用上方取消合入词条）
  '取消发布': 'Cancel publish',
  '取消发布：新提一个回退该条目已发布提交的需求单，并新建一个复制原条目内容的需求单': 'Cancel publish: file a new requirement to revert all of this item\'s published commits, and create another requirement copying the original item\'s content',
  '确认取消发布': 'Confirm cancel publish',
  '原条目保持已完成不变。': 'The original item stays completed.',
  // REQ-20261211-007 需求特性开关：详情抽屉「增加特性开关」按钮（悬停说明）、创建版本计划面板
  //「特性开关」提示区（标题 / 提示语 / 加载态 / 去掉按钮；带编号的 toast 与失败前缀、提示行
  // 的对应需求条目拼接句见 EN_DYNAMIC；提示行内原始需求编号与标题是用户数据不翻译）
  '增加特性开关': 'Add feature flag',
  '为该需求创建一个「增加特性开关」需求单：开关默认关闭，用户在应用内自行启用进行内测，启用时提示实验室特性（不承诺长期演进）': 'Create a "feature flag" requirement for this item: the flag defaults to off, users enable it themselves in the app for beta testing, and enabling it shows a lab-feature notice (no long-term evolution promised)',
  '特性开关': 'Feature flags',
  '以下需求的特性开关已加入 dev：确认哪些开关可以去掉，勾选后创建去掉开关的需求；不需要时可直接忽略，正常创建版本计划。': 'The following items have feature flags merged into dev: pick which flags can be removed and create a removal request; you can safely ignore this and create the version plan as usual.',
  '特性开关加载中…': 'Loading feature flags…',
  '创建去掉开关需求': 'Create removal request',
  // BUG-20261212-012 确认面板挂起原因归类「非常规文件」类：处理指引（静态整句）；带路径插值的
  // 归类结论整句见 EN_DYNAMIC（路径是 Git 原因数据，不翻译）
  '请人工移除该软链接/目录，或改为普通文件并提交后重新核验；直接重试无效。': 'Have a human remove the symlink/directory, or commit it as a regular file, then re-verify; retrying as-is will not help.',
  // REQ-20261221-004 设置「项目目录」分区：分区名、说明句、eslint 识别提示两句、加载与
  // 保存栏静态词（状态三句「已加载设置 / 有未保存的更改 / 已保存」沿用既有词条）、
  // 测试运行器迁移指引与清单对比四组分组名（页签与提示词同组名）
  '项目目录': 'Project directories',
  '看板靠这张表决定去哪里找源码、测试、界面和文档，以及哪些文件归哪一类；清单对比与代码检视也按它归类。': 'The board uses this table to decide where to find source, tests, UI and docs, and which files count as which kind; the manifest diff and code review classify by it too.',
  '正在加载项目目录…': 'Loading project directories…',
  '已读取 eslint.config.mjs：其中已声明的目录项（测试代码、构建代码、界面代码、SKILLS 文件）以该文件为准，这里只读；要改这些项，请编辑该文件；其余各行可以在下面修改或补充。': 'Loaded eslint.config.mjs: the directory rows declared there (tests, build, UI, SKILLS files) follow that file and are read-only here; edit that file to change them; the other rows can be edited or extended below.',
  '未检测到 eslint.config.mjs：七行都可以在下面修改或补充。': 'No eslint.config.mjs detected: all seven rows can be edited or extended below.',
  '（只读，取值来自 eslint.config.mjs）': '(read-only, values come from eslint.config.mjs)',
  // REQ-20261225-005：对外接口文件行未识别出入口的说明句（服务端下发中文原文，词典按原文
  // 词条译英文）；旧说明句「默认规则按代码符号自动判定，没有固定清单」随文案下线一并移除
  '未从 package.json 识别出对外接口入口，可手动添加': 'No public interface entries identified from package.json; add entries manually',
  '+ 添加': '+ Add',
  '删除该条目（未保存的更改，点「保存」后生效）': 'Remove this entry (an unsaved change; takes effect when you click Save)',
  '添加方式': 'How to add',
  '按目录（加一条「目录/*」，整个目录连子目录都算）': 'By directory (adds one "dir/*" entry; the whole directory including subdirectories counts)',
  '按文件（填一个或多个具体文件，一行一个）': 'By file (enter one or more specific files, one per line)',
  '目录路径（仓库根相对目录）': 'Directory path (repo-root relative)',
  '文件路径（仓库根相对路径，一行一个）': 'File paths (repo-root relative, one per line)',
  '如 docs/guide': 'e.g. docs/guide',
  '如 docs/guide/setup.md': 'e.g. docs/guide/setup.md',
  '添加': 'Add',
  '取消': 'Cancel',
  '请先填写至少一个路径（仓库根相对路径）': 'Enter at least one path (repo-root relative) first',
  '路径不能为空：请填写仓库根相对路径': 'Path cannot be empty: enter a repo-root relative path',
  '测试目录已移到项目目录的测试代码。': 'Test directories have moved to "Project directories" (tests row).',
  'SKILLS 文件': 'SKILLS files',
  '配置文件': 'Config files',
  '产品使用文档': 'Product docs',
  '对外接口文件': 'Public interface files',
  '测试代码': 'Tests',
  '构建代码': 'Build code',
  '界面代码': 'UI code',
  '移出该手动条目（项目目录存储同步删除，回到默认规则归类）': 'Remove this manual entry (deleted from the project-directories store; back to default classification)',
  '✓ 已移出，该文件回到默认规则归类': '✓ Removed; the file is back to default classification',
  '以 main 为基准，列出 dev 相对 main 新增 / 修改 / 删除里要随本次构建发布的文件；内部实现与开发用测试不列入。点左侧文件在右侧看具体内容差异。四组按设置 → 项目目录的分类条目（默认规则与手动条目）归类。': 'Compared against main: lists added / modified / deleted files from dev that ship with this build; internal implementation and dev-only tests are not listed. Click a file on the left to see its diff on the right. The four groups are classified by the category entries in Settings → Project directories (defaults and manual entries).',
};

// 命令注册表词条（REQ-20260920-004，scripts/lib/cli-registry.mjs 数据：分组名 / 说明 / 参数
// 标签 / 占位提示 / 常用选项）。CLI help 原文语义客观含 atb batch 命令组的组名词汇，
// 与「UI 无排队概念」断言（realtime-round RT-09）隔离成独立块；分组名沿用既有 'AI 开发' /
// 'AI 分析' 词条不重复定义（「人工决策」「挂起确认」「重试读取」同口径沿用主 EN 既有
// 词条，BUG-20260925-003 删除本块内的重复定义）。组装：紧随本块的 Object.assign 把
// 词条并入 EN——t() / ZH_EXACT 与 _dict.EN 同一查表口径（BUG-20260925-003：此前仅并入
// _dict.EN 测试口径，运行时 t() 查不到，英文界面漏译）。
const EN_CLI = {

  '数据与分发': 'Data & distribution',
  '条目生命周期': 'Item lifecycle',
  '执行回执': 'Run receipts',
  '发布文档 AI 总结': 'Release-docs AI summary',
  '发布文档 AI 翻译': 'Release-docs AI translation',
  '启动一轮 AI 翻译（默认语言 4/4 已审核才可启动；独立锁 translate，与总结 / 分析 / 开发互不占用）': 'Start a round of AI translating (requires the default language to be 4/4 approved; independent lock translate, never conflicting with summary / analysis / development)',
  '逐文件进度回执（正在翻译 / 已翻译待审核）': 'Per-file progress receipt (translating / translated, awaiting review)',
  '翻译要点': 'Translation points',
  '中断回执（不悬挂「正在翻译」，可重启续跑）': 'Interruption receipt (never left hanging on "translating"; restartable)',
  '进度视图（x/N、当前文件、锁占用）': 'Progress view (x/N, current file, lock occupancy)',
  '查询': 'Query',
  '服务': 'Service',
  // 命令说明（取自 CLI help 语义）
  '初始化 agent-team-board/（data 用户数据 + runtime 应用数据）': 'Initialize agent-team-board/ (data/ user data + runtime/ app data)',
  '旧布局（docs/agent-team-board/）一键迁移到新布局（幂等，不自动提交）': 'One-click migration from the legacy layout (docs/agent-team-board/) to the new one (idempotent, no automatic commit)',
  '从 git 历史重建条目状态（clone 后恢复看板；仅 runtime 条目状态为空时允许，对 git 只读）': 'Rebuild item statuses from git history (board recovery after clone; allowed only when runtime item statuses are empty; read-only for git)',
  '创建需求（缺省状态 submitted）': 'Create a requirement (default status submitted)',
  '创建 Bug（一律独立 Bug，引入来源写 design.md）': 'Create a bug (always standalone; the introducing source goes in design.md)',
  '认领条目（accepted/planned → in-progress，原子锁）': 'Claim an item (accepted/planned → in-progress, atomic lock)',
  '更改待接受条目标题与描述（仅待接受；--desc - 从 stdin 读多行）': 'Rename a pending item and update its description (pending only; --desc - reads multiple lines from stdin)',
  // BUG-20261124-002：命令说明补测试文件清理与工作区提示（终端 --help 与看板「命令」页签共用）
  '删除待接受条目（目录整体移除，不可恢复；一并清理关联工作区及专属且已提交的测试文件）': 'Delete a pending item (irreversible; also removes its separate workspace and owned committed test files)',
  '变更状态；accepted/planned/done 仅限人工在终端（或本界面）执行': 'Change status; accepted/planned/done are manual-only (terminal or this UI)',
  '写 test-report.md 并标记待人工确认完成（开发收口，提交由系统自动完成）': 'Write test-report.md and mark the item as awaiting manual completion confirmation (dev closeout; commits are automated by the system)',
  '移动 Bug 归属（改挂需求或改独立）': "Move a bug's parent (attach to a requirement or make it standalone)",
  '清理失效认领锁（条目不在办 / 不存在 / 已过期）': 'Prune stale claim locks (item not in progress / missing / expired)',
  '创建 AI 开发批次（有未结束批次时排队接续）': 'Create an AI development batch (queued when an unfinished batch exists)',
  'worker 领取本批一项（原子预留 + 项目实施互斥）': 'Worker picks one item from this batch (atomic reservation + per-project implementation mutex)',
  '主调度最小核对（当前项 / 计数 / nextAction）': 'Minimal check for the main dispatcher (current item / counts / nextAction)',
  '批次摘要（续接 / 看板用：当前执行、计数、提示词）': 'Batch summary (for resuming / the board: current run, counts, prompt)',
  '暂停 / 恢复后续领取（不停止在途执行）': 'Pause / resume further pickups (does not stop in-flight runs)',
  '暂停 / 恢复后续领取': 'Pause / resume further pickups',
  '执行记录分页': 'Paginated run records',
  '删除未在执行的批次（在途 / 待核对会被拒绝）': 'Delete a batch that is not running (in-flight / awaiting-check batches are rejected)',
  '上报回执（reported 必带 --report-ref；阻塞 / 失败必带 --reason）': 'Report a receipt (reported requires --report-ref; blocked / failed require --reason)',
  '释放未认领的预留（认领冲突换单等）': 'Release an unclaimed reservation (e.g. switching items on a claim conflict)',
  '重试收口自动提交（幂等；仅 reported 运行可重试）': 'Retry the close-out auto commit (idempotent; only reported runs can retry)',
  'worker 声明条目待人工决策（附问题清单，随后仍交 blocked 回执）': 'Worker declares an item as awaiting a manual decision (with questions; still followed by a blocked receipt)',
  '待人工确认清单（等待时长 / 未答计数 / 原因）': 'List of items awaiting manual confirmation (wait time / unanswered count / reason)',
  '单条详情（问题清单 / 作答进度 / 事件留痕）': 'Single item detail (questions / answer progress / event trail)',
  '人工补决策（仅人工；支持草稿，缺项时复工禁用）': 'Answer a manual decision (manual only; drafts supported, resuming is disabled while fields are missing)',
  '人工复工（决策齐备 → 条目回已计划队列重新取单）': 'Manual resume (once decisions are complete → the item returns to the planned queue)',
  '人工作废声明（条目状态不变）': 'Manually void a declaration (item status unchanged)',
  '挂起确认清单（自动提交不完整 / AI 分析问题）': 'List of pending confirmations (incomplete auto commits / AI analysis questions)',
  '单条详情（文件状态 / 问题与作答 / 核验结果 / 事件留痕）': 'Single item detail (file state / questions & answers / verification results / event trail)',
  '创建完善任务（候选 = 已接受未完善；冻结候选与文档基线）': 'Create a refinement task (candidates = accepted & unrefined; freezes candidates and doc baselines)',
  '子 Agent 领取一项（refine 互斥；实时吸收新接受的单）': 'A subagent picks one item (refine mutex; newly accepted items are absorbed in real time)',
  '完成回执（须真实改过条目文档）': 'Completion receipt (item docs must actually have been changed)',
  '失败回执': 'Failure receipt',
  '释放未回执的预留': 'Release an unreceipted reservation',
  '主调度最小核对（≤2KiB）': 'Minimal check for the main dispatcher (≤2KiB)',
  '批次摘要（当前 / 计数 / 最近记录 / 提示词）': 'Batch summary (current / counts / recent records / prompt)',
  '终止任务（剩余项出局；在途需人工停止子代理会话）': 'Abort the task (remaining items are out; in-flight subagent sessions must be stopped manually)',
  '启动一轮 AI 总结（返回 runId + 提示词；独立锁 summary，与实施 / 完善互不占用）': 'Start a round of AI summarizing (returns runId + prompt; independent lock summary, never conflicting with implementation / refinement)',
  '逐文件进度回执（正在总结 / 已总结待审核）': 'Per-file progress receipt (summarizing / summarized and awaiting review)',
  '完成回执': 'Completion receipt',
  '中断回执（不悬挂「正在总结」，可重启续跑）': 'Interruption receipt (never left hanging on "summarizing"; restartable)',
  '进度视图（x/4、当前文件、锁占用）': 'Progress view (x/4, current file, lock occupancy)',
  '列出条目（含各状态计数）': 'List items (with per-status counts)',
  '查看条目详情（文档清单 / 历史 / 最近报告）': 'View item details (doc list / history / latest report)',
  '查该单全部提交（账本与 git 历史合并，只读）': 'List all commits of an item (ledger merged with git history, read-only)',
  '从提交反查条目（消息含单号 REQ-/BUG-）': 'Find the item from a commit (message contains the REQ-/BUG- id)',
  '后台启动看板服务（已运行且版本一致时复用现有实例；磁盘代码较新时自动重启）': 'Start the board service in the background (reuses the running instance when the version matches; auto-restarts when the on-disk code is newer)',
  // 参数标签与占位提示（CLI 原文风格项如 ID / RUN-ID 为 ASCII 不需词条）
  '新标题': 'New title',
  '问题号': 'Question #',
  '答复': 'Answer',
  '输出目录': 'Output directory',
  'HASH 或消息': 'Hash or message',
  '文件名': 'File name',
  '要点': 'Key points',
  '短句': 'Short reason',
  '结果': 'Result',
  '一句话标题': 'One-line title',
  '新标题（可省略仅改描述）': 'New title (omit to change the description only)',
  '答复文本': 'Answer text',
  '总结要点': 'Summary points',
  '中断原因短句': 'Short reason for the interruption',
  '补全要点': 'Refinement summary',
  '失败原因短句': 'Short failure reason',
  // 常用选项说明（分隔点 · 与 CLI help 一致）
  '--desc 描述 · --accept 一步创建并接受': '--desc description · --accept create and accept in one step',
  '--by 会话标识': '--by session id',
  '--by 会话': '--by session',
  '--desc 描述': '--desc description',
  '--framework 名称 · --summary 摘要 · --by 会话 · --run RUN-ID': '--framework name · --summary summary · --by session · --run RUN-ID',
  '--force 越过未答项的确认完成拦截': '--force bypasses the completion guard for unanswered items',
  '--dry-run 预览不删除': '--dry-run preview without deleting',
  '--batch ID · --by 会话': '--batch ID · --by session',
  '--off 恢复 · --batch ID': '--off resume · --batch ID',
  '--question 问题（可多次） · --reason 短句 · --run RUN-ID · --by 会话': '--question question (repeatable) · --reason short reason · --run RUN-ID · --by session',
  '--reason 短句': '--reason short reason',
  '--report-ref 文件（reported 必带） · --reason 短句': '--report-ref file (required for reported) · --reason short reason',
  '--all 全部': '--all show all',
  '--note 补充 · --by 人工': '--note note · --by manual operator',
  '--by 人工': '--by manual operator',
  '--note 说明': '--note note',
  '--type req|bug · --status 状态 · --json': '--type req|bug · --status status · --json',
  '--to 目录': '--to directory',
  // ---------- REQ-20260924-006 文档编写五步流程（① 总结 ② 二次编辑 ③ AI 校对 ④ 翻译 ⑤ 提交）----------
  '五步：': 'Five steps:',
  '① AI 总结': '① AI summary',
  '② 二次编辑': '② Second edit',
  '③ AI 校对': '③ AI proofread',
  '④ AI 翻译': '④ AI translation',
  '⑤ 提交': '⑤ Commit',
  '⑤ 提交中…': '⑤ Committing…',
  '⑤ 已提交 ✓': '⑤ Committed ✓',
  '① 复制 AI 总结提示词：依据本版关联需求与实际变更编写默认语言初稿（任务完成后逐文件回显；复制提示词本身不代表编写完成）': '① Copy the AI summary prompt: draft the default-language docs from this version\u2019s linked requirements and actual code changes (results echo back per file once the task finishes; copying the prompt itself does not mean the docs are done)',
  '② 打开默认语言文档编辑弹窗：文件切换 / 刷新 / 编辑 / 预览 / 保存（只显示默认语言，不含其他语种对照列；其余语言由 ④ AI 翻译产出）': '② Open the default-language doc editor: switch files, refresh, edit, preview, save (default language only — no side-by-side columns of other languages; those come from ④ AI translation)',
  '③ 复制 AI 校对提示词：核查默认语言文档的超链接有效性、错别字、语法与行文规范；无法验证的链接标待确认；结果逐文件显示在右侧建议栏，逐条接受或拒绝': '③ Copy the AI proofread prompt: check the default-language docs for link validity, typos, grammar and writing conformity; links that cannot be verified are marked "to verify"; results appear per file in the suggestions panel on the right, to accept or reject one by one',
  '校对建议': 'Proofread suggestions',
  '未处理的建议数量：全部接受或拒绝后「④ AI 翻译」解锁': 'Unresolved suggestions: accept or reject them all to unlock "④ AI translation"',
  '选择要查看校对建议的文件': 'Select a file to view its proofread suggestions',
  '尚未校对：点击「③ AI 校对」复制提示词并交给 AI Agent 核查，结果自动回显到本栏（链接 / 错别字 / 语法 / 行文规范）。': 'Not proofread yet: click "③ AI proofread" to copy the prompt and hand it to the AI agent; results appear in this panel automatically (links / typos / grammar / style).',
  '当前版本没有默认语言文档可校对。': 'No default-language documents to proofread for this version.',
  '该文件未发现问题 ✓（校对基准为回执时点磁盘内容）': 'No issues found in this file ✓ (checked against the on-disk content at receipt time)',
  '重试 AI 校对': 'Retry AI proofread',
  // REQ-20261201-007 技能及配套文档块：标题 / 空态 / 按钮与状态文案（文件路径、技能名不翻译）
  '技能及配套文档': 'Skills & companion docs',
  '未检测到技能文档': 'No skill documents detected',
  'AI 技能核对': 'AI skill check',
  '核对中': 'Checking',
  '未核对': 'Not checked',
  '无问题': 'No issues',
  '过时': 'Outdated',
  '拒绝': 'Reject',
  '全部采纳建议': 'Accept all suggestions',
  '重试 AI 技能核对': 'Retry AI skill check',
  'AI 技能核对已完成': 'AI skill check completed',
  '尚未进行 AI 技能核对：请先在「文档与翻译」页启动核对并处理全部建议': 'AI skill check not started yet: start it on the "Docs & translation" step and resolve every suggestion first',
  'AI 技能核对进行中：等 Agent 收尾并处理全部建议后再合并': 'AI skill check in progress: wait for the agent to finish and resolve all suggestions before merging',
  '尚未核对：点击「AI 技能核对」复制提示词并交给 AI Agent，结果自动回显到本区': 'Not checked yet: click "AI skill check" to copy the prompt and hand it to the AI agent; results appear here automatically',
  '修改前（原文片段）': 'Before (original snippet)',
  '修改后（替换文字）': 'After (replacement text)',
  // REQ-20261208-002 SPEC-06/07：应用时机从「文档合并」改到「点「提交」」——技能块说明行、按钮
  // 悬浮提示、状态章「已应用」与过期说明同步改口径并登记中英词条（文件路径、技能名、提交主题、短号不翻译）
  '已接受的建议将在点「提交」时写入文件并提交': 'Accepted suggestions are written to the files and committed when you click "Commit"',
  '记录为接受：点「提交」时校验原文片段恰好出现一次后写入并提交（现在不改文件）': 'Record as accepted: when you click "Commit", the original snippet is verified to appear exactly once, then written and committed (files are not changed now)',
  '把剩余未决断的建议全部记为接受（不改变磁盘文件，应用发生在点「提交」时）': 'Mark all unresolved suggestions as accepted (disk files unchanged; they are applied when you click "Commit")',
  '复制 AI 技能核对提示词：以已审核的发布文档为口径，只读核对技能及配套文档；建议回执到本区，逐条接受或拒绝后在点「提交」时应用': 'Copy the AI skill check prompt: proofread the skills and companion docs read-only against the approved release docs; findings report back here — accept or reject each, and they are applied when you click "Commit"',
  '已应用': 'Applied',
  '原文片段在核对后已变化：提交已暂停，请重新核对。': 'The original snippet changed after the check: committing is paused, please re-run the check.',
  // REQ-20261201-006 API 接口文档块：标题 / 检测摘要 / 空态 / 按钮与状态文案（scripts/tests 路径、atb apidocs 命令为标识不翻译）
  'API 接口文档': 'API reference docs',
  '检测到接口文档': 'API docs detected',
  '未检测到接口文档': 'No API docs detected',
  '检测到 JS 接口与命令行接口': 'JS API and CLI detected',
  '仅检测到 JS 接口（scripts/tests/export）': 'Only the JS API detected (scripts/tests/export)',
  '仅检测到命令行接口（scripts/tests/bin）': 'Only the CLI detected (scripts/tests/bin)',
  '未检测到 scripts/tests/export 与 scripts/tests/bin，不生成接口文档': 'Neither scripts/tests/export nor scripts/tests/bin detected; no API docs will be generated',
  '非 Node 项目，不做接口文档检测': 'Not a Node project: API doc detection skipped',
  'AI 查漏补缺': 'AI gap check',
  '重试 AI 查漏补缺': 'Retry AI gap check',
  '对比中': 'Comparing',
  '初稿未生成': 'Draft not generated',
  '无差异': 'No differences',
  '已加入发布文档': 'Added to release docs',
  '定稿并加入发布文档': 'Finalize & add to release docs',
  '生成改稿提示词': 'Generate revision prompt',
  '方案：': 'Plan: ',
  '初稿未生成：点击「AI 查漏补缺」生成初稿并复制提示词，差异自动回执到本区': 'Draft not generated: click "AI gap check" to generate the draft and copy the prompt; findings are reported back here automatically',
  'API 文档查漏补缺已完成': 'AI API doc gap check completed',
  'API 文档查漏补缺已完成：差异已全部决断': 'AI API doc gap check completed: every finding is resolved',
  '还没接受或拒绝的差异数：全部决断后可定稿': 'Count of findings not yet accepted or rejected: finalize once all are resolved',
  '记录为接受：改稿提示词按这条方案给出（现在不改初稿）': 'Record as accepted: the revision prompt follows this plan (the draft is not changed now)',
  '记录为拒绝：初稿保持原样': 'Record as rejected: the draft stays unchanged',
  '重新生成初稿并复制查漏补缺提示词（新一轮覆盖旧结论，上一轮的接受 / 拒绝不带入）': 'Regenerate the draft and copy the gap-check prompt (a new round overrides previous conclusions; prior accept/reject decisions are not carried over)',
  '把改好的初稿写入项目根并登记为发布文档（语言变体随既有翻译与审核流程）': 'Write the revised draft to the project root and register it as a release doc (language variants follow the existing translation and review flow)',
  '按已接受的差异方案生成改稿提示词，交给 AI 只改运行目录里的初稿': 'Generate the revision prompt from accepted plans; the AI only revises the draft in the run directory',
  '把剩余未决断的差异全部记为接受（不改变初稿与源码）': 'Mark all unresolved findings as accepted (draft and sources unchanged)',
  'API 查漏补缺提示词（已复制到剪贴板，交给 AI Agent 执行；差异经 atb apidocs 逐条回执，本页自动刷新）': 'API gap-check prompt (copied to the clipboard, hand it to the AI agent; findings are reported back via atb apidocs and this page refreshes automatically)',
  '复制 AI 查漏补缺提示词：先生成初稿再由 AI 只读对比，差异回执到本区，逐条接受或拒绝后定稿': 'Copy the AI gap-check prompt: the draft is generated first, then the AI compares read-only; findings are reported back here — accept or reject each before finalizing',
  'API 文档查漏补缺进行中：提示词已交给 AI Agent，差异经 atb apidocs 逐条回执，本页自动刷新': 'API doc gap check in progress: the prompt is with the AI agent, findings come back via atb apidocs, and this page refreshes automatically',
  '✓ API 查漏补缺提示词已复制：初稿已生成，交给 AI Agent 只读对比，差异自动回执到本页': '✓ API gap-check prompt copied: the draft is generated — hand it to the AI agent for a read-only comparison; findings are reported back to this page automatically',
  '✓ 改稿提示词已复制：交给 AI Agent 按已确认方案只改运行目录里的初稿，改完点「定稿并加入发布文档」': '✓ Revision prompt copied: hand it to the AI agent to revise only the draft in the run directory per the accepted plans, then click "Finalize & add to release docs"',
  '✓ 已加入发布文档：接口文档随发布文档流程参与 AI 总结、AI 翻译与人工审核': '✓ Added to release docs: the API docs now join AI summary, AI translation and human review with the other release documents',
  // BUG-20260925-004 文档编写窗格后台静默同步失败轻量横幅（重试按钮；横幅句见 EN_DYNAMIC）
  '重试同步': 'Retry sync',
  '重新复制 AI 校对提示词并派发核查（新一轮 run 覆盖旧结论）': 'Copy the AI proofread prompt again and dispatch the check (a new run overrides previous conclusions)',
  '过期': 'Stale',
  '待确认': 'To verify',
  '已拒绝': 'Rejected',
  '无行号': 'No line number',
  '查看修改前后差异': 'View before/after diff',
  '修改前（删除）': 'Before (deletion)',
  '修改后（新增）': 'After (insertion)',
  '建议基于的文本已变化：未覆盖当前内容，请重新校对或点「✎ 修改」手动处理。': 'The text this suggestion was based on has changed: the current content was not overwritten; re-run proofreading or edit manually via "✎ Edit".',
  '按差异应用这一条建议并保存（应用前先核对磁盘原文一致，不一致标记过期不覆盖）': 'Apply just this suggestion per the diff and save (disk content is re-checked first; a mismatch marks it stale and nothing is overwritten)',
  '不采纳该条建议：原文保持不变（不计入待处理）': 'Dismiss this suggestion: the original text stays unchanged (no longer counts as pending)',
  '无法自动应用（未解析出修改前后文本）：请点「✎ 修改」手动处理': 'Cannot auto-apply (before/after text not parsed): edit manually via "✎ Edit"',
  '默认语言文档已修改：接受前会逐条核对磁盘原文，不一致将标记过期，不覆盖人工修改。': 'Default-language docs changed after proofreading: each accept re-checks the on-disk text; a mismatch is marked stale and manual edits are never overwritten.',
  '已拒绝该条建议：原文保持不变': 'Suggestion rejected: the original text is unchanged',
  // 建议卡片问题类型标签（classifyChkIssue 启发式分类的展示值）
  '错别字': 'Typo',
  '链接': 'Link',
  '语法': 'Grammar',
  '行文规范': 'Writing style',
  '✕ 建议已过期：建议基于的文本已变化，未覆盖当前内容（请重新校对或点「✎ 修改」手动处理）': '✕ Suggestion stale: the text it was based on has changed; the current content was not overwritten (re-run proofreading or edit manually via "✎ Edit")',
  '有未保存的修改：切换文件 / 刷新 / 关闭前会先询问保存或放弃。': 'Unsaved changes: switching files, refreshing or closing will ask whether to save or discard first.',
  '有未保存的修改：': 'Unsaved changes:',
  '保存并继续': 'Save & continue',
  '放弃修改并继续': 'Discard & continue',
  '留在本文件': 'Stay on this file',
  '读取失败：内容尚未加载（可重试读取）': 'Read failed: content not loaded yet (retry available)',
  '已保存 ✓（未提交：需审核通过并「提交」后进入本地 dev；默认语言变化会使翻译基准失效）': 'Saved ✓ (not committed: approve in review, then "Commit" to land on local dev; default-language changes invalidate the translation baseline)',
  '默认语言初稿编辑（其余语言由「④ AI 翻译」产出）': 'Edit the default-language draft (other languages come from "④ AI translation")',
  '重新从磁盘读取该文件（外部修改后取回最新内容；有未保存修改时会先询问保存或放弃）': 'Re-read this file from disk (pick up external edits; unsaved changes are confirmed first)',
  '二次编辑（默认语言）': 'Second edit (default language)',
  '处理未保存修改': 'Handle unsaved changes',
  '默认语言文档内容（编辑）': 'Default-language document content (editing)',
  '语言集只有一个语言：无翻译目标，可跳过翻译（直接进行提交）': 'The language set has a single language: no translation targets — translation can be skipped (proceed straight to commit)',
  '发布流程数据未就绪：请先刷新或重试后再编辑': 'Publish flow data not ready: refresh or retry before editing',
  '当前版本没有默认语言文档可编辑': 'No default-language documents to edit for this version',
  // BUG-20260928-011 预检口径重构：必选 2 项（发布文档 / 挑选条目）+ 提醒 1 项（advisory）；
  // 阻塞详情与提醒句为服务端动态拼接，见 EN_DYNAMIC。
  '发布文档': 'Release docs',
  '挑选条目': 'Picked items',
  '已完成未挑选条目': 'Done items not in any version plan',
  // REQ-20261107-001 测试用例页签：code-ref 引用卡片与 JS 单用例运行反馈
  '方法': 'Method',
  '文件路径': 'File path',
  '运行': 'Run test',
  '运行中…': 'Running test…',
  '错误详情': 'Error details',
  '实际用例名': 'Actual case name',
  '运行命令': 'Run command',
  '退出结果': 'Exit result',
  '当前用例运行错误': 'Current case run error',
  '（未知用例）': '(unknown case)',
  '断言失败说明': 'Assertion failure',
  '错误堆栈': 'Error stack',
  '标准输出 / 错误输出': 'stdout / stderr',
  '（无）': '(none)',
  '暂无测试用例文档': 'No test-cases document',
  // REQ-20261107-003 条目详情「界面演示」内嵌页签（页签 / 加载中 / 失败 / 重试 / 网络异常）
  '界面演示': 'UI demo',
  '正在加载界面演示…': 'Loading UI demo…',
  '界面演示加载失败': 'UI demo failed to load',
  '网络异常或看板服务不可用': 'Network error or board service unavailable',
  '引用块': 'Code ref',
  '引用块错误：围栏内需为 JSON，path 与 method 必填且为非空字符串。': 'Code-ref error: the fence must contain JSON with non-empty "path" and "method" strings.',
  '当前用例已实际执行且通过': 'Current case was actually executed and passed',
  // BUG-20261215-018 Swift 用例运行入口接线：整文件运行枚举不到测试方法时的服务端静态提示
  '文件中未发现测试方法': 'No test methods found in this file',
  // REQ-20261107-001 运行全部工具栏与失败导航（按钮 / 悬停提示）
  '运行全部': 'Run all',
  '上一个失败用例': 'Previous failed case',
  '下一个失败用例': 'Next failed case',
  // REQ-20261107-001 页签空态；REQ-20261031-001 生成统一由基本信息「代码检视」按钮触发，
  // 移除覆盖率页签生成按钮相关文案（回执/悬停提示），「生成中…」由测试按钮沿用
  '生成中…': 'Generating…',
  '尚未生成覆盖率报告': 'No coverage report yet',
  '点击基本信息「代码检视」按钮生成：运行测试用例页签引用的测试文件并生成覆盖率报告': 'Click Code review in Basic info to run the test files referenced by the test-cases tab and generate the coverage report',
  // REQ-20261218-006 栈不支持覆盖率：条目覆盖率报告区域的明确提示（原因句由服务端回包带出，
  // 与定时任务运行摘要同为账本文字不翻译；本词条只译固定标题行）
  '本栈不支持覆盖率': 'Coverage is not supported for this stack',
  // REQ-20261206-002 beta 徽标悬停提示（title 属性；徽标文本 beta 为产品标识不翻译，
  // 仅提示文案双语）。app.js 以中文原文写入 title，运行时翻译层按本词条精确替换。
  // BUG-20261211-002：beta 项目范围放开为「可查看和使用所有项目」，中英文同步更新。
  'beta 模式：源码启动的 ATB 开发看板，可查看和使用所有项目': 'Beta mode: ATB development board launched from source; view and use all projects',
  // REQ-20261126-002 默认模式反馈渠道：顶栏入口（含悬停说明）、右侧反馈面板（标题 / 副标题 /
  // 关闭按钮 / 目标项目条三态 / 字段 / Bug 日志说明行 / 底栏注 / 提交与必填提示），以及服务端
  // 反馈拒绝文案（错误行走面板内 role=alert 展示）。带路径 / 单号 / 原因的拼接句见 EN_DYNAMIC。
  '反馈': 'Feedback',
  '向 agent-team-board 项目反馈需求 / Bug': 'Report a requirement / bug to the agent-team-board project',
  '反馈到 agent-team-board': 'Feedback to agent-team-board',
  '条目将创建到 agent-team-board 项目，不影响当前项目看板': 'Items are created in the agent-team-board project; the current project board is unaffected',
  '关闭反馈面板': 'Close the feedback panel',
  '确认反馈目标中…': 'Confirming the feedback target…',
  '未找到 agent-team-board 项目：提交会被拒绝，请先在「管理项目」导入或初始化': 'No agent-team-board project found: submissions will be rejected; import or initialize the agent-team-board project under "Manage projects" first',
  '提交到：agent-team-board': 'Submit to: agent-team-board',
  '提交反馈': 'Submit feedback',
  '希望的效果、场景（可留空）': 'Desired outcome and scenario (optional)',
  '现象与复现步骤（提交时自动附带看板日志）': 'Symptoms and reproduction steps (board logs are attached automatically on submit)',
  '提交时自动附带看板服务日志与当前项目 perf 日志（末尾内容），无需手动粘贴': 'The board service log and the current project\'s perf log (tail content) are attached automatically on submit; no need to paste them manually',
  '未找到 agent-team-board 项目：请在「管理项目」导入或初始化 agent-team-board 项目后再提交反馈': 'No agent-team-board project found: import or initialize the agent-team-board project under "Manage projects" before submitting feedback',
  // 反馈面板与新建表单共用但此前缺词条的两条（类型选项、标题占位）——本单补齐，新建表单同步受益
  'Bug（BUG）': 'Bug (BUG)',
  '一句话说清这条需求 / Bug': 'Summarize the requirement / bug in one sentence',
  // SC-09 / SC-10 复制反馈信息：目标未识别态按钮与复制成功 toast（失败 toast「复制失败」沿用
  // 既有词条 BUG-20261126-004；复制文本本体是剪贴板内容，不属界面文案，不进词典）
  '复制反馈信息': 'Copy feedback info',
  '已复制，请粘贴发给 agent-team-board 开发者': 'Copied. Paste it and send it to the agent-team-board developers.',
  // REQ-20261210-013 定时发布：设置页「定时发布」分区（左栏入口 / 面板标题 / 启用开关 / 周期
  // 下拉 / 触发时刻固定说明 / 保存反馈）与「定时发布提醒」提示框（标题 / 建议 / 按钮）。
  // 保存反馈句「保存失败：◇」与「重试」「保存中…」「有未保存的更改」「已加载设置」沿用既有词条。
  '定时发布': 'Scheduled release',
  '启用定时发布': 'Enable scheduled release',
  '发布周期': 'Release interval',
  '每 1 周': 'Every week',
  '每 2 周': 'Every 2 weeks',
  '每 3 周': 'Every 3 weeks',
  '每 4 周': 'Every 4 weeks',
  '每周六 09:00（看板所在机器当地时间）自动创建发布计划': 'A release plan is created automatically every Saturday 09:00 (local time of the machine running the board)',
  '到点自动创建发布计划；存在未发布的定时发布计划时，AI 分析或 AI 开发执行前看板会提醒先完成发布。': 'A release plan is created automatically when due; while an unreleased scheduled release plan exists, the board reminds you to finish its release before AI analysis or AI development starts.',
  '开启后到点（每周六 09:00）自动创建发布计划；关闭后不再自动创建，已有计划照常走发布流程。': 'When on, a release plan is created automatically when due (Saturdays 09:00); when off, nothing is created automatically and existing plans keep their normal release flow.',
  '正在加载定时发布设置…': 'Loading scheduled release settings…',
  '已保存': 'Saved',
  '定时发布提醒': 'Scheduled release reminder',
  '检测到定时发布计划尚未发布，建议先完成发布再继续。本次启动不受影响。': 'A scheduled release plan has not been released yet; consider finishing its release before continuing. This launch is not affected.',
  '去发布': 'Go release',
  '知道了': 'Got it',
  // REQ-20261219-004 发布模块特性开关：设置页分区（左栏入口 / 面板标题 / 开关项
  // 名称与说明）。顶栏「发布」页签文本沿用既有词条；保存失败提示「保存失败：◇」沿用既有词条。
  // BUG-20261225-004：分区名「模块开关」改为「特性开关」（REQ-20261219-004 交付时名「模块开关」），
  // 英文直接复用 REQ-20261211-007 既有词条 '特性开关': 'Feature flags'，不再单列 Module flags 词条。
  '发布模块': 'Build module',
  '发布模块特性开关。标准模式默认关，调试模式默认开；关闭后顶栏不显示发布页签。': 'Feature flag for the build module. Off by default in standard mode, on in beta mode; when off, the release tab does not appear in the top navigation.',
  // REQ-20261214-004 设置页「任务流程」面板「V1 / V2 模式」分区（三个单选 / 生效标注 /
  // 模式说明折叠 / 保存与状态反馈 / 代办创建反馈）。保存反馈「保存失败：◇」与「保存」「保存中…」
  // 「已加载设置」「有未保存的更改」「已保存」「创建中…」「重试」「创建失败：◇」
  // 「已创建需求条目 ◇」沿用既有词条。
  'V1 / V2 模式': 'V1 / V2 modes',
  'AI 分析与 AI 开发按所选模式工作。': 'AI analysis and AI development work in the selected mode.',
  '跟随项目依赖（默认）': 'Follow project dependencies (default)',
  '项目清单声明 litenvi 依赖时自动用 V2，未声明时自动用 V1。': 'Uses V2 automatically when the project manifest declares litenvi dependencies, V1 otherwise.',
  'V1（仅文档完善）': 'V1 (docs only)',
  'AI 分析只补条目文档；开发先补用例跑红再实现；不要求 litenvi 依赖。': 'AI analysis only fills in item docs; development writes failing tests first and then implements; no litenvi dependencies required.',
  'V2（litenvi 测试驱动）': 'V2 (litenvi test-driven)',
  'AI 分析产出可执行红灯用例，开发按已确认用例实现；要求项目已引入 litenvi 家族依赖。': 'AI analysis produces executable failing tests and development implements against the confirmed cases; requires the project to declare litenvi family dependencies.',
  '当前生效：V1（按项目依赖推导）': 'Effective now: V1 (derived from project dependencies)',
  '当前生效：V2（按项目依赖推导）': 'Effective now: V2 (derived from project dependencies)',
  '当前生效：V1（人工指定）': 'Effective now: V1 (manually set)',
  '当前生效：V2（人工指定）': 'Effective now: V2 (manually set)',
  '当前生效：—': 'Effective now: —',
  'V1 / V2 模式说明': 'V1 / V2 mode details',
  'V1（仅文档完善）的原理：AI 分析只补条目文档，不写可执行用例；AI 开发先补用例跑红再实现。不要求项目引入任何 litenvi 依赖。': 'How V1 (docs only) works: AI analysis only fills in item docs without executable tests; AI development writes failing tests first and then implements. No litenvi dependencies are required.',
  'V2（litenvi 测试驱动）的原理：AI 分析直接产出可执行红灯用例，AI 开发按已确认用例实现，验证以 lint 静态扫描加本单关联用例为准；要求项目已引入对应技术栈的 litenvi 家族依赖与 lint 规则库（Node 为 litenvi-node 与 atb-eslint-plugin，经 npm 安装；Swift 为 litenvi-swift 与 atb-swift-lint，经 SwiftPM 引入）。未识别到 Node / Swift 技术栈的项目不在看板内自行安装依赖，按技能文件指引处理并明确报告。': 'How V2 (litenvi test-driven) works: AI analysis directly produces executable failing tests and AI development implements against the confirmed cases, verified by lint static scanning plus the item-related tests; requires the project to declare the litenvi family dependency and lint rule library for its stack (Node: litenvi-node and atb-eslint-plugin via npm; Swift: litenvi-swift and atb-swift-lint via SwiftPM). Projects without a recognized Node / Swift stack do not install dependencies inside the board; follow the skill-file guidance and report explicitly.',
  '切换影响：保存所选模式后，若生效模式与项目清单不一致，ATB 会自动创建一条需求条目，跟进补齐或移除对应的依赖；一致时不创建。代办的自动创建若没有成功，不影响已保存的模式，可在分区内重试。': 'Switching impact: after saving the selected mode, if the effective mode differs from the project manifest, the board automatically creates a requirement item to add or remove the corresponding dependencies; no item is created when they already agree. If the automatic creation does not succeed, the saved mode is kept; retry within the section.',
  '重试创建': 'Retry creation',
  // REQ-20261216-004 设置页「依赖库调试」分区（左栏入口 / 面板标题 / 机制说明 / 父目录配置行 /
  // 依赖清单区 / 逐库行与开关 / 各状态提示）。保存与开关反馈「已保存」「保存中…」「保存」
  // 「保存失败：◇」「有未保存的更改」「重试」沿用既有词条；开关动作与清单读取失败的
  // 带库名 / 带原因拼接句见 EN_DYNAMIC。
  // BUG-20261217-027：机制说明补开关显示口径——Node 栈按 node_modules 实际链接状态检测、
  // SwiftPM 库仍按保存的意图显示（整句同一键更新，中英同步）。
  '依赖库调试': 'Dependency debug',
  'js/ts 项目用 npm install --no-save 本地联调依赖；SwiftPM 项目用 swift package edit 临时联调；xcode 项目暂不支持依赖库本地调试。开关勾选状态按 node_modules 里的实际链接状态检测（Node 栈），显示的是磁盘实际状态；SwiftPM 库不产生链接，开关仍按任务设置里保存的意图显示。': 'For js/ts projects, link dependencies locally with npm install --no-save; SwiftPM projects use swift package edit for temporary editing; xcode projects do not support dependency debug yet. The checkboxes show the actual state on disk: for the Node stack the checked state is detected from the real link state under node_modules; SwiftPM dependencies produce no links, so their switches still reflect the intent saved in task settings.',
  '三方库父目录': 'Dependency parent folder',
  '三方库所在父目录（绝对路径或项目根相对路径，如 ../）': 'Parent folder that contains the dependency checkouts (absolute path or project-root-relative, e.g. ../)',
  '识别依赖库开发目录的父目录；保存后按它实时识别下方清单。': 'The parent folder used to identify dependency dev folders; the list below is re-identified from it after saving.',
  '依赖清单': 'Dependency list',
  '正在加载依赖清单…': 'Loading dependency list…',
  '未识别到开发目录': 'No dev folder identified',
  'xcode 项目暂不支持依赖库本地调试：项目仅检出 .xcodeproj / .xcworkspace 工程，没有可调试的三方库清单。': 'xcode projects do not support dependency debug: only an .xcodeproj / .xcworkspace project was found, with no debuggable dependency manifest.',
  '未识别到 js/ts/swift 技术栈：项目根没有 package.json 或 Package.swift，没有可调试的三方库。': 'No js/ts/swift stack detected: the project root has no package.json or Package.swift, so there are no debuggable third-party dependencies.',
  '清单里没有三方库依赖。': 'No third-party dependencies are declared in the manifest.',
  // REQ-20261215-004 发布模块整体流程改造：版本计划按版本号组织后的四页签与稳定性 /
  // 变更记录 / 清单对比 / 一键发布文案（中英同步；带编号等插值的拼接句不在静态词典）
  '清单对比': 'Manifest diff',
  '需求和 Bug': 'Items',
  '创建时间': 'Created at',
  // REQ-20261218-016 SPEC-02：版本计划基本信息新增「更新时间 / 关联单数量」字段（原标题栏元信息行撤除）
  '更新时间': 'Updated at',
  '关联单数量': 'Linked items',
  '版本计划状态': 'Plan status',
  '版本稳定性': 'Release stability',
  '版本稳定': 'Version is stable',
  '版本稳定，可以准备发布': 'Version is stable — ready to prepare the release',
  '版本未稳定，不建议发布': 'Version is unstable — publishing is not recommended',
  '变更记录尚未生成': 'Changelog entry not generated yet',
  '正在读取变更记录…': 'Loading changelog…',
  '产品文档变更': 'Product doc changes',
  '待执行': 'Pending',
  '已跳过': 'Skipped',
  '从失败步骤重试': 'Retry from failed step',
  '新建版本计划': 'New release plan',
  '只填版本号；版本范围自动为当前所有已合入的条目，不需要手选': 'Fill in the version number only; the scope is automatically all currently merged items — no manual picking',
  '版本号就是之后写进项目、填充各处版本字段的文本；发布检查需求会把它写入 dev 并核对。': 'The version number is the exact text later written into the project version fields; the release-check requirement writes it into dev and verifies it.',
  '正在加载清单对比…': 'Loading manifest diff…',
  // REQ-20261216-016 清单对比左列表右详情布局：空态提示、文件行悬停说明、分组头折叠说明、
  // 无内容差异注记与顶部说明句（带错误信息插值的拼接句见 EN_DYNAMIC）
  '以 main 为基准，列出 dev 相对 main 新增 / 修改 / 删除里要随本次构建发布的文件；内部实现与开发用测试不列入。点左侧文件在右侧看具体内容差异。': 'Baseline is main: lists files that dev adds / modifies / deletes relative to main and that ship with this build; internal implementation and dev-only tests are excluded. Click a file on the left to see its diff on the right.',
  '选择左侧文件查看差异': 'Select a file on the left to view its diff',
  '点一个文件，这里显示它相对 main 的具体改动': 'Click a file to see its changes relative to main here',
  '折叠 / 展开该分组': 'Collapse / expand this group',
  '（无内容差异）': '(no content diff)',
  '发布文件清单': 'Release file list',
  '正在加载发布数据…': 'Loading release data…',
  '启动中…': 'Starting…',
  '点「发布」直接开始执行十三步动作清单；不该发布的版本由前四步检查拦住（失败即停）': 'Click Publish to run the 13-step checklist right away; unsuitable versions are stopped by the first four checks (fail fast)',
  '还没有发布记录。点「发布」开始执行十三步动作清单（前四步是检查：版本号已写入 dev、依赖库版本已发布、版本号与远端无冲突、dev 是干净的；检查不通过会停在对应步骤并给出原因）。': 'No release runs yet. Click Publish to run the 13-step checklist (the first four steps are checks: version written into dev, dependency versions published, version free of remote conflicts, dev clean). A failed check stops at that step with the reason.',
  '暂无版本计划：点右上「＋ 新建版本」创建（只填版本号，范围自动为当前已合入条目）': 'No release plans yet: click “＋ New plan” at the top right (version number only; scope is all currently merged items)',
  '稳定性随条目状态变化由服务端重新判定并落盘（已接受 / 已计划 / 开发中的条目会使版本未稳定，发布检查需求不计入）；发布检查需求在版本从不稳定变为稳定时自动创建并直接置为已接受。': 'Stability is re-evaluated and persisted by the server as item statuses change (accepted / planned / in-progress items make the version unstable, while release-check requirements are not counted); release-check requirements are created automatically and accepted in place whenever the version becomes stable again.',
  '本页签只做引用展示，不提供编辑；变更记录由发布检查需求在 CHANGELOG.md 中按版本号生成。': 'This tab is a read-only quote; the changelog entry is generated in CHANGELOG.md by the release-check requirement.',
  // BUG-20261221-003：npm 面板只剩查询收口——两步验证等待面板（验证网址 / 取消等待 / 手动打开
  // 提示）与验证码 / 网页验证 / 提交验证码入口词条随入口下线清理；「npm 上传未完成」说明句
  // 改为只保留查询指引，键随新文案同步。
  'npm 上传未完成：可向仓库查询该版本是否已存在（只查询不重复提交）。': 'npm upload is incomplete: you can query whether the registry already has this version (query only, never re-submit).',
  // REQ-20261216-018 清单对比识别规则改为「技术栈默认规则读项目配置 + 手动补充」：添加文件
  // 面板、补充标记与移出、识别不到技术栈 / 清单解析失败的如实提示（带插值的整句见 EN_DYNAMIC）
  '以 main 为基准，列出 dev 相对 main 新增 / 修改 / 删除里要随本次构建发布的文件；内部实现与开发用测试不列入。点开一行在面板内看具体内容差异。三类按项目配置（package.json / Package.swift）识别，也可以手动补充。': 'Based on main, lists files to ship with this build among added / modified / deleted between dev and main; internal implementation and dev-only tests are excluded. Click a row to see its content diff. The three categories are recognized from project config (package.json / Package.swift); you can also add files manually.',
  '把默认规则没认出来的文件手动归到某一类；补充跨版本沿用': 'Manually categorize files the default rules miss; manual entries are kept across versions',
  '添加文件': 'Add files',
  '添加文件到清单': 'Add files to the manifest',
  '归入分类': 'Category',
  '本次有变更但未归类的文件': 'Changed files not yet categorized',
  '本次变更的文件都已归类': 'All changed files are already categorized',
  '没有列出的文件可以手填路径（仓库根相对路径，多个用逗号或换行分隔）': 'Files not listed can be typed in (repo-root relative paths; separate multiple entries with commas or line breaks)',
  // REQ-20261218-017 清单对比按目录批量添加：目录输入、预览与确认按钮、预览区标题、空输入
  // 与空结果的提示（目录输入框的可见标签以「目录路径」开头，作可访问名；预览行内路径与
  // 状态是对比数据不翻译；带插值的整句见 EN_DYNAMIC）
  '目录路径（仓库根相对目录，含子目录里的变更文件）': 'Folder path (repo-root relative; includes changed files in subfolders)',
  '预览目录': 'Preview folder',
  '预览中…': 'Previewing…',
  '确认添加': 'Confirm add',
  '目录预览': 'Folder preview',
  '请先填写要预览的目录路径（仓库根相对目录，如 docs/guide）': 'Type a folder path to preview first (repo-root relative, e.g. docs/guide)',
  '没有符合条件的变更文件，请选择其他目录。': 'No matching changed files; try another folder.',
  '已添加（跨版本沿用）：': 'Added (kept across versions):',
  '仓库中暂无此路径': 'Not in the repository yet',
  '添加过的文件在之后的版本里都会带上；在清单里点「移出」才删除。同一文件默认规则和手动补充都命中时，按补充时指定的分类展示。': 'Files added here are carried into later versions too; only clicking Remove in the list deletes an entry. When a file matches both the default rules and a manual entry, the category chosen at add time wins.',
  '添加中…': 'Adding…',
  '把文件补充到这一类': 'Add a file to this category',
  '补充': 'Manual',
  '移出': 'Remove',
  '从补充清单移出，回到默认规则归类（通常不再列出）': 'Remove from the manual list; falls back to default rules (usually disappears from the list)',
  '未识别到项目清单文件；配置文件按共享扩展名清单自动归类，其余文件只列出你手动添加的。': 'No project manifest file recognized; config files are classified automatically by the shared extension list, and only files you added manually are listed among the rest.',
  '读取 Package.swift 失败，默认规则未应用。': 'Failed to read Package.swift; default rules are not applied.',
  '读取 package.json 失败，默认规则未应用。': 'Failed to read package.json; default rules are not applied.',
  // BUG-20261218-021 清单对比发布锚点：已发布版本的近似标注、无法还原提示与说明行静态句
  //（带版本号 / 提交号插值的整句见 EN_DYNAMIC；近似与无法还原标注经 stack.notices 通道渲染）
  '缺发布前 main 锚点，以上一版本标签为基线的近似对比，可能含 main 独有提交': 'Missing the pre-release main anchor: approximate diff against the previous version tag as baseline; it may include main-only commits.',
  '无法还原发布对比：缺发布前 main 锚点，本地也没有上一版本的版本标签（首个版本无法近似）。': 'Cannot restore the release diff: the pre-release main anchor is missing and no previous version tag exists locally (a first version cannot be approximated).',
  '无法还原发布对比：版本计划未填写版本号，取不到版本标签。': 'Cannot restore the release diff: the version plan has no version number, so its version tag cannot be determined.',
  '已发布版本：无法还原发布对比——本地缺少还原该版本发布差异所需的锚点，原因见下方提示；三组清单不再展示实时对比。': 'Released version: the release diff cannot be restored — the anchors needed to reconstruct it are missing locally; see the note below. The three lists no longer show a live comparison.',
  '请先勾选文件或手填至少一个路径': 'Pick a file or type at least one path first',
  // REQ-20261220-009：清单对比添加入口迁到设置「任务流程」的「清单对比补充文件」分区（页签
  // 撤除添加入口，说明文字改指向设置分区；分区控件与反馈词条，带插值的整句见 EN_DYNAMIC）
  '以 main 为基准，列出 dev 相对 main 新增 / 修改 / 删除里要随本次构建发布的文件；内部实现与开发用测试不列入。点左侧文件在右侧看具体内容差异。三类按项目配置（package.json / Package.swift）识别，也可以在设置 → 任务流程的「清单对比补充文件」里手动补充。': 'Based on main, lists files to ship with this build among added / modified / deleted between dev and main; internal implementation and dev-only tests are excluded. Click a file on the left to see its diff on the right. The three categories are recognized from project config (package.json / Package.swift); you can also add files manually under Settings → Workflow → “Release diff extra files”.',
  '清单对比补充文件': 'Release diff extra files',
  '补充清单按项目跨版本沿用，供清单对比与代码检视「配置变更」检查项使用。': 'The manual list is kept across versions for this project; it feeds the manifest diff and the config-change check of the code review.',
  '正在加载补充清单…': 'Loading the manual list…',
  '本次没有待归类的变更文件': 'No changed files awaiting categorization this time',
  '仓库根相对路径，如 docs/guide': 'Repo-root relative path, e.g. docs/guide',
  '改分类': 'Change category',
  '还没有补充的文件': 'No manually added files yet',
  '已添加（跨版本沿用）：在行上改分类或「移出」，清单对比与代码检视随后即按新声明读取。': 'Added (kept across versions): change the category or click Remove on a row, and the manifest diff and code review pick up the new declaration from then on.',
  '路径不能为空': 'Path is empty',
  '至少勾选一个文件或手填一个路径': 'Pick a file or type at least one path',
  '✓ 已添加到清单对比，添加的文件在之后的版本里也会带上': '✓ Added to the manifest diff; these files will be carried into later versions too',
  '✓ 已移出补充清单，该文件回到默认规则归类': '✓ Removed from the manual list; the file falls back to the default rules',
  // REQ-20261216-017 清单对比「复制分析提示词」：按钮 / 悬停说明 / 三种禁用态原因 /
  // 复制中与成功反馈（失败反馈带服务端或浏览器原因，插值句见下方 EN_DYNAMIC）
  '复制分析提示词': 'Copy analysis prompt',
  '生成并发送一段提示词给 AI Agent：分析本版变更详情、用户影响与来源需求': 'Generate and send a prompt to an AI Agent: analyze this version\'s change details, user impact, and source requirements',
  '复制中…': 'Copying…',
  '✓ 已复制分析提示词：粘贴到 AI Agent 会话即可开始分析': '✓ Analysis prompt copied; paste it into an AI Agent session to start the analysis',
  '无变更，无需分析': 'No changes; nothing to analyze',
  '清单对比加载中': 'Manifest diff is loading',
  '清单对比读取失败，重试后可用': 'Manifest diff failed to load; available again after retry',
  // REQ-20261220-004 受保护路径：条目卡片琥珀徽标 / 确认面板受保护块 / 确认合回与退回修改
  //（两个处置按钮、原因填写区、对照说明与成功态）；带插值的整句（提示条 / 卡片结论行 /
  // 确认对话框正文）见下方 EN_DYNAMIC。清单损坏提示句里的原因属服务端文案透传不走翻译。
  '等待确认受保护改动': 'Awaiting protected-change review',
  '确认合回': 'Merge with confirmation',
  '退回修改': 'Return for rework',
  '确认退回': 'Confirm return',
  '退回原因（必填，写明为什么退回）': 'Return reason (required — state why you are returning it)',
  '已确认合回': 'Merge confirmed',
  '受保护改动': 'Protected changes',
  '普通改动': 'Regular changes',
  '行数待核对': 'line count pending',
  '本次改动集整体转人工确认：受保护与普通改动一起等待确认，确认前不写入 dev': 'The whole change set is sent to a human: protected and regular changes wait together, and nothing lands on dev before confirmation',
  '确认合回：看过受保护差异后，整个改动集按原有流程合回（其余核验照常）': 'Merge with confirmation: after reviewing the protected diffs, the whole change set merges back through the standard flow (all other checks still run)',
  '退回修改：填写原因后退回开发，工作区现场保留，开发方可修改后重新上报': 'Return for rework: give a reason and send it back to development; the workspace scene is kept so the developer can revise and report again',
  '确认合回＝看过差异后整个改动集按原有流程合回（其余核验照常）· 退回修改＝填写原因后退回开发，工作区保留，可修改后重新上报 · 保持挂起＝暂不处理，说明留档': 'Merge with confirmation = after reviewing the diffs the whole change set merges back through the standard flow (other checks still run) · Return for rework = give a reason and send it back to development; the workspace is kept for revised re-reporting · Keep suspended = not now; note archived',
  '退回原因必填：请写明为什么退回（人工看过差异后的处置说明）': 'Return reason is required: state why you are returning it (the reviewer\'s disposition after reading the diff)',
  // BUG-20261224-001 确认面板提示条（ESLint 配置内置人工确认形态，无清单；清单命中形态带插值见 EN_DYNAMIC）
  '本次改动触及 ESLint 配置，需要人工确认后才能合回；确认后合回前验证按工作区版配置执行': 'This change touches the ESLint config; a human must review the diff before it can merge back. After confirmation, the pre-merge check runs with the workspace version of the config',
  // REQ-20261224-004 确认面板提示条（package.json 内置人工确认形态，无清单；两类内置确认同时
  // 命中时两句各自成行，分别命中下方两个整句词条）
  '本次改动触及 package.json，需要人工确认后才能合回；确认后合回前验证按工作区版清单执行': 'This change touches package.json; a human must review the diff before it can merge back. After confirmation, the pre-merge check runs with the workspace version of the manifest',
  // REQ-20261220-004 项目设置「受保护路径」只读分区（清单缺失 / 损坏形态的整句与带插值计数见 EN_DYNAMIC）
  '受保护路径': 'Protected paths',
  // REQ-20261221-011 SPEC-06：代码检视弹层与发布清单对比的「受保护」徽标、清单对比
  // 「只看受保护」筛选开关（静态精确词条；摘要行「受保护 N」计数段沿现有计数口径不翻译）
  '受保护': 'Protected',
  '只看受保护': 'Protected only',
  '清单里的文件被 AI 改动后不自动合回 dev，转人工确认差异；清单文件随仓库 git 管理。': 'Changes by AI to files on the list do not merge back to dev automatically; a human reviews the diff. The list file is managed in the repo git.',
  '正在读取受保护路径清单…': 'Loading the protected-paths list…',
  '未配置（仓库根没有 arch/protected-paths.json）：所有上报照常自动合回，不新增任何环节。': 'Not configured (no arch/protected-paths.json at the repo root): every report merges back automatically, with no extra step.',
  '清单文件：': 'List file: ',
  ' · paths 为空数组：当前不保护任何路径。': ' · paths is empty: no path is protected right now.',
};

// BUG-20260925-003：EN_CLI 组装并入 EN——运行时 t() 与反向词典 ZH_EXACT 同用并入后的
// 词典，_dict.EN 直接引用 EN（测试口径 = 运行时口径，不再分叉）。必须位于 ZH_EXACT
// 构建之前，否则反向词典缺 EN_CLI 词条（en→zh 切换留英文残段）。键唯一性由
// i18n-dict D1c/D1e 在并入后的词典上把关。
Object.assign(EN, EN_CLI);

// ---------- 英文词典（动态：键中 ◇ = 插值占位，编译为 ^…(.+?)…$ 锚定正则） ----------
const EN_DYNAMIC = {
  // REQ-20261220-004 受保护路径：带插值的整句——确认面板顶部提示条（清单位置）、受保护 /
  // 普通改动分组标题（计数）、挂起卡片结论行、退回确认对话框正文与成功反馈、设置分区模式计数
  //（损坏提示句里的原因属服务端文案透传不翻译；静态控件词条见上方 EN 词典）
  '本次改动触及受保护路径（清单 ◇），需要人工确认后才能合回': 'This change touches protected paths (list $1); a human must review the diff before it can merge back',
  '受保护改动（◇）——逐文件核对差异后确认': 'Protected changes ($1) — review each file\'s diff before confirming',
  '普通改动（◇）——整体一并确认，不拆分合回': 'Regular changes ($1) — confirmed together with the rest; no split merge-back',
  '受保护改动 ◇ 个 · 普通改动 ◇ 个——整体转人工确认，确认前不写入 dev': '$1 protected change(s) · $2 regular change(s) — the whole set goes to a human; nothing lands on dev before confirmation',
  '将退回 ◇ 的受保护改动：挂起作废，条目保持开发中，工作区现场保留，开发方可修改后重新上报。退回原因：◇': 'This returns the protected changes of $1: the suspension is voided, the item stays in development and the workspace scene is kept for the developer to revise and report again. Return reason: $2',
  '✓ ◇ 已退回修改': '✓ $1 returned for rework',
  '已退回修改：◇：挂起已作废，条目保持开发中，工作区现场保留；开发方可修改后重新上报': 'Returned for rework: $1 — the suspension is voided, the item stays in development and the workspace scene is kept; the developer can revise and report again',
  '退回失败：◇（可重试）': 'Return failed: $1 (retryable)',
  ' · 当前生效 ◇ 条模式：': ' · $1 pattern(s) in effect: ',
  // BUG-20261221-005 发布自动完成跳过条目的「补做完成」结果提示：完成 / 仍跳过计数为数据插值
  //（面板标题、说明句与按钮的静态词条见上方 EN 词典）
  '补做完成：完成 ◇ 个，仍跳过 ◇ 个': 'Redo complete: $1 completed, $2 still skipped',
  // REQ-20261220-009 设置「清单对比补充文件」分区：带插值的加载失败句与添加 / 移出反馈
  //（静态控件词条见上方 EN 词典；服务端校验错误文案原样透传不翻译）
  '补充清单加载失败：◇': 'Failed to load the manual list: $1',
  '已添加 ◇ 个文件': 'Added $1 file(s)',
  '移出失败：◇': 'Remove failed: $1',
  // REQ-20261216-017 清单对比「复制分析提示词」失败反馈：原因 = 服务端生成错误或浏览器
  // 剪贴板写入错误（原文透传不翻译，同「清理记录已解除：◇」口径）
  '✕ 复制失败：◇': '✕ Copy failed: $1',
  // REQ-20261216-004 设置页「依赖库调试」分区：清单读取失败的带原因拼接句、逐库勾选框的
  // aria-label（库名为清单数据，原样透传；静态分区文案见上方 EN 词典）
  '调试模式：◇': 'Debug mode: $1',
  '依赖清单读取失败：◇': 'Failed to load dependency list: $1',
  // BUG-20261217-022「依赖库调试」改为勾选后点「保存」统一应用：保存成功句带本次开启调试的库名
  // 清单，应用请求失败的兜底句带 HTTP 状态码（保存失败的原因句复用上方「保存失败：◇」）
  '已保存：◇ 调试模式已开启': 'Saved: debug mode enabled for $1',
  '应用调试模式请求失败（◇）': 'Failed to apply debug mode ($1)',
  // BUG-20261212-012 确认面板挂起原因归类「非常规文件」类：带路径插值的归类结论整句
  //（路径是 Git 原因数据，原样透传不翻译；处理指引的静态整句见上方 EN 词典）
  '工作区存在无法按内容回带的非常规文件（软链接/目录）：◇': 'Workspace contains a non-regular file (symlink/directory) that cannot be carried back by content: $1',
  // BUG-20261224-007 确认面板挂起原因归类「Swift 收口聚合」类：逐类「分类 N 条」计数插值
  //（界面按类别拆节点各自命中；五类名称沿用 Swift 验证记录既有口径，零匹配在收口摘要称筛选零匹配）
  '编译失败 ◇ 条': 'Build failure: $1',
  '断言失败 ◇ 条': 'Assertion failure: $1',
  '筛选零匹配 ◇ 条': 'Swift filter zero-match: $1',
  '部分未执行 ◇ 条': 'Partially executed: $1',
  '插件能力缺失 ◇ 条': 'Plugin capability missing: $1',
  // BUG-20261129-008：重新复验确认框里带提交号的两行
  // REQ-20261206-001 强制收尾：确认框的身份行、字数、成功提示，与运行记录的人工收尾标注
  '条目：◇ · 运行：◇ · 占用者：◇': 'Item: $1 · Run: $2 · Owner: $3',
  '已填 ◇/◇ 字': '$1/$2 characters',
  '已收尾 ◇，实施锁已释放': 'Closed out $1; the implementation lock has been released',
  '人工强制收尾 · ◇ · ◇': 'Manually closed out · $1 · $2',
  '原合回提交：◇': 'Merged commit: $1',
  '本次验证的提交：◇': 'Commit to verify: $1',
  // BUG-20261211-003 已移出项目统一拒绝：服务端错误插值（项目根路径），toast / 错误条直接展示
  '项目已被移出项目列表：◇，请到「管理项目」重新导入': 'This project has been removed from the project list: $1 — re-import it under "Manage projects"',
  // REQ-20261221-004 设置「项目目录」分区：带插值的加载失败句、添加弹窗标题（目标分类名
  // 为数据插值）、添加 / 删除反馈与路径校验错误（具体路径插值；服务端校验错误文案原样透传
  // 不翻译；静态控件词条见上方 EN 词典）
  '项目目录加载失败：◇': 'Failed to load project directories: $1',
  '往「◇」添加': 'Add to "$1"',
  '已添加 ◇ 项': 'Added $1 entr(y/ies)',
  '已删除 ◇': 'Removed $1',
  '只能填仓库根相对路径（不要用绝对路径或带 .. 的路径）：◇': 'Only repo-root relative paths are accepted (no absolute paths or ".." segments): $1',
  // BUG-20261204-004：解除清理记录后卡片标注 / 提示条原因里的动态拼接句（解除原因原样透传）
  '清理记录已解除：◇': 'Pending cleanup released: $1',
  // BUG-20261212-001：详情抽屉停放提示条带原因的整句（交回原因等用户数据原样透传不翻译）
  '工作区已停放：◇': 'Workspace parked: $1',
  '当前显示工作区里的在途内容，尚未合回 ◇': 'Showing in-progress content from the workspace; not merged into $1 yet',
  '查看该条目独立工作区里的在途内容，尚未合回 ◇': "View the in-progress content of this item's separate workspace; not merged into $1 yet",
  // REQ-20261107-001 测试用例引用块：服务端错误插值 / 运行退出结果插值
  '引用错误：无法解析方法源码（◇）。': 'Code-ref error: cannot resolve method source ($1).',
  '超时被强制结束（◇ms）。': 'Forcibly terminated after timeout ($1).',
  '命令启动失败：◇': 'Command failed to start: $1',
  '退出码 ◇': 'Exit code $1',
  // REQ-20261031-001 代码检视页签：顶部检视报告生成时间（本地时间插值）
  '检视报告生成时间：◇': 'Review report generated at: $1',
  // REQ-20261124-006 未覆盖源码查看弹层：读取失败前缀 / 行号越界说明
  //（日期与行号为数字插值；服务端错误文案随「无法读取源码：◇」前缀透传展示）
  '无法读取源码：◇': 'Unable to read source: $1',
  '行号 ◇ 超出当前文件范围（共 ◇ 行），无法定位': 'Line $1 is beyond the current file ($2 lines); cannot locate it',
  // BUG-20261124-001 代码检视：详情弹层的用例四项计数、修改 / 未改用例明细与分段说明（数字 /
  // 路径 / 标题为插值）。BUG-20261202-033：测试行的（按文件）、用例总数、AI 开发后变更等
  // 口径段拼接句已随界面收敛一并清理
  // REQ-20261201-002 代码检视按提交逐笔：需求说明文档变更分类的空态计数、无法读取提交的
  // 标注行（提交号与主题为插值）
  '· 无变更': '· no changes',
  // REQ-20261216-019 代码检视摘要「变更行数」汇总段：新增 / 修改 / 删除三段计数整句（数字插值）
  '变更行数：新增 ◇ 行 · 修改 ◇ 行 · 删除 ◇ 行': 'Lines changed: $1 added · $2 modified · $3 removed',
  '无法读取 ◇ ◇：这一笔的变更内容缺失，其余提交仍可检视。': "Unable to read $1 $2: this commit's changes are missing; other commits remain reviewable.",
  // REQ-20261125-002 用例明细分框：新增 / 删除 / 未改用例的状态标签行（用例名为插值）
  '新增：◇': 'Added: $1',
  '删除：◇': 'Removed: $1',
  '未改：◇': 'Unchanged: $1',
  '用例 新增 ◇ · 修改 ◇ · 删除 ◇ · 未改 ◇': 'Cases: $1 added · $2 modified · $3 removed · $4 unchanged',
  '修改：◇（标题未变）': 'Modified: $1 (title unchanged)',
  '未修改，只计入总数：◇': 'Unchanged (counted in the total only): $1',
  '另有 ◇ 个文件无法按用例区分（文件解析失败），未计入用例计数': '$1 more file(s) cannot be broken down by case (the file failed to parse) and are not counted in case totals',
  // BUG-20261203-009 代码检视摘要「测试用例变更」行：文件计数标明文件口径、追加本单登记用例
  // 总数（数字为插值，英文措辞为人工确认基准）。
  // 摘要行 muted 文本带前导「· 」，键随文本节点全文收录
  '· 文件新增 ◇ · 修改 ◇ · 删除 ◇ · 已登记用例共 ◇ 条': '· $1 file added · $2 modified · $3 removed · $4 registered test cases',
  '· 文件新增 ◇ · 修改 ◇ · 删除 ◇': '· $1 file added · $2 modified · $3 removed',
  // REQ-20261211-008 代码检视摘要逐项 OK：免检「测试用例变更」行保留登记用例段；「测试用例覆盖率」
  // 块顶部的用例执行情况状态行——全通过（可有跳过）显示 OK，有失败 / 取消 / 缺席时按段如实拼、
  // 以「通过 N」收尾（数字为插值；跳过仅在 OK 态附注）
  '· OK · 已登记用例共 ◇ 条': '· OK · $1 registered test cases',
  '用例执行情况：OK（通过 ◇）': 'Case execution: OK ($1 passed)',
  '用例执行情况：OK（通过 ◇ · 跳过 ◇）': 'Case execution: OK ($1 passed · $2 skipped)',
  '用例执行情况：失败 ◇ · 通过 ◇': 'Case execution: $1 failed · $2 passed',
  '用例执行情况：取消 ◇ · 通过 ◇': 'Case execution: $1 cancelled · $2 passed',
  '用例执行情况：缺席 ◇ 例 · 通过 ◇': 'Case execution: $1 absent · $2 passed',
  '用例执行情况：失败 ◇ · 取消 ◇ · 通过 ◇': 'Case execution: $1 failed · $2 cancelled · $3 passed',
  '用例执行情况：失败 ◇ · 缺席 ◇ 例 · 通过 ◇': 'Case execution: $1 failed · $2 absent · $3 passed',
  '用例执行情况：取消 ◇ · 缺席 ◇ 例 · 通过 ◇': 'Case execution: $1 cancelled · $2 absent · $3 passed',
  '用例执行情况：失败 ◇ · 取消 ◇ · 缺席 ◇ 例 · 通过 ◇': 'Case execution: $1 failed · $2 cancelled · $3 absent · $4 passed',
  // REQ-20261107-001 运行全部：批量进度 / 失败导航计数 / 全部通过汇总（动态拼接）
  '运行全部进行中：◇/◇': 'Running all: $1/$2',
  '失败 ◇': 'Failed $1',
  '失败 ◇ · ◇/◇': 'Failed $1 · $2/$3',
  '全部通过（◇ 个用例）': 'All passed ($1 case(s))',
  // REQ-20261107-001 生成覆盖率报告：完成回执 / 失败反馈（并入按钮文案，动态拼接）
  '已生成并提交◇': 'Generated and committed $1',
  '生成失败：◇': 'Generation failed: $1',
  '已生成；提交失败：◇': 'Generated; commit failed: $1',
  // BUG-20260921-011 项目选择器加载中已知项目占位（动态拼接：项目名（加载中…））
  '◇（加载中…）': '◇ (loading…)',
  // REQ-20260921-008 文档编写页（总结 → 审查 → 提交流水线）：进度 / 门禁 / 审查对话框 /
  // AI 总结任务面板与全局行（动态拼接）
  '总结中 ◇/◇': 'Summarizing $1/$2',
  // REQ-20260921-012 文档编写两阶段（AI 翻译进度 / 阶段计数 / 基准变更动态句；
  // BUG-20260926-002：完结与自动检查动态句已随界面移除）
  '翻译中 ◇/◇': 'Translating $1/$2',
  'AI 翻译进行中：◇/◇ · 当前：': 'AI translation in progress: $1/$2 · current: ',
  'AI 翻译进行中：◇/◇ · 独立锁 translate（与 AI 总结 / AI 分析 / AI 开发互不占用）': 'AI translation in progress: $1/$2 · independent lock translate (never conflicts with AI summary / analysis / development)',
  'AI 总结进行中：◇/◇ · 独立锁 summary（与 AI 翻译 / AI 分析 / AI 开发互不占用）': 'AI summary in progress: $1/$2 · independent lock summary (never conflicts with AI translation / analysis / development)',
  'AI 翻译中断：◇——文件状态不悬挂「正在翻译」，可再次点击「AI 翻译」续跑（已翻译完成的文件保留待审核状态）。': 'AI translation interrupted: $1 — file states are not stuck on "translating"; click "AI translation" again to resume (translated files keep their awaiting-review status).',
  'AI 翻译中断：◇——文件状态不悬挂在「正在翻译」，可到发布模块「文档编写」页再次点击「AI 翻译」续跑（已翻译完成的文件保留待审核状态）。': 'AI translation interrupted: $1 — file states are not stuck on "translating"; click "AI translation" again in the "Docs writing" step of the release module to resume (translated files keep their awaiting-review status).',
  'AI 翻译已完成：◇/◇ 个文件已翻译（未翻译的文件可在审查中直接处理），全部进入「已翻译待审核」，等待人工审查。': 'AI translation finished: $1/$2 files translated (untranslated ones can be handled directly in review), all now "translated, awaiting review".',
  '提交门禁：◇/◇ 已审核 —— 可提交到本地 dev 分支。': 'Commit gate: $1/$2 reviewed — ready to commit to the local dev branch.',
  // BUG-20261208-001：缺口清单改为「尚缺：」前缀节点 + 逐项独立节点（清单在插值槽内再拼接
  // 无法整词命中，状态词残留中文；见 build.js 门禁行拆项），原整行模板随句式拆分被本前缀键替换
  '提交门禁：默认语言 ◇/◇ · 剩余语言 ◇/◇ 已审核 —— 提交禁用，尚缺：': 'Commit gate: default language $1/$2 · remaining languages $3/$4 reviewed — commit disabled, still missing: ',
  '默认语言文档已更新：◇ 个翻译文档需重新 AI 翻译（基准变更，相关审核已回退）': 'Default-language docs updated: $1 translated doc(s) need re-translation via AI (baseline changed; related approvals reverted)',
  '尚不可提交：默认语言文档已更新（基准变更），◇ 个翻译文档需重新 AI 翻译并审核': 'Cannot commit yet: default-language docs updated (baseline changed); $1 translated doc(s) need re-translation and review',
  '文件（◇ · 默认语言 ◇/◇ 已审核 · 剩余语言 ◇/◇ 已审核）': 'Files ($1 · default language $2/$3 approved · remaining languages $4/$5 approved)',
  'AI 翻译未解锁：默认语言尚缺 ◇ 个文件审核（◇）': 'AI translation locked: $1 default-language file(s) still unapproved ($2)',
  // REQ-20260924-001 AI 校对动态结果句（BUG-20260926-002：自动检查对话框结果句已随宿主移除）
  '✕ AI 校对启动失败：◇': '✕ AI proofread failed to start: $1',
  '校对进行中：◇/◇': 'Proofreading $1/$2',
  'AI 校对中断：◇': 'AI proofread interrupted: $1',
  // REQ-20260924-004 AI 校对逐条「✎ 修改」按钮 title 摘要（◇ = 文件名 / 行号，均为数据）
  '◇ · 第 ◇ 行': '$1 · line $2',
  // REQ-20261201-007 技能及配套文档块（动态句：技能 / 文档计数、行状态、回执条数、合并门禁条数）
  '共 ◇ 个技能 · ◇ 份文档': '$1 skill(s) · $2 document(s)',
  '有 ◇ 处待确认': '$1 to confirm',
  '已处理 ◇ 处': '$1 handled',
  'AI 技能核对进行中 · 已回执 ◇ 条建议': 'AI skill check in progress · $1 suggestion(s) reported',
  '技能文档核对还有 ◇ 条建议待确认：逐条接受或拒绝后再合并': 'Skill doc check still has $1 suggestion(s) to confirm: accept or reject each before merging',
  'AI 技能核对未解锁：默认语言尚缺 ◇ 个文件审核（◇）；请先在「审查」中完成默认语言文档的人工审核': 'AI skill check locked: $1 default-language file(s) still need review ($2); finish the human review first',
  'AI 技能核对中断：◇；请重新核对并处理全部建议后再合并': 'AI skill check interrupted: $1; re-run the check and resolve every suggestion before merging',
  '✕ AI 技能核对启动失败：◇': '✕ AI skill check failed to start: $1',
  '✕ 建议处理失败：◇（技能文档未修改，可重试）': '✕ Failed to record the decision: $1 (skill docs unchanged, retry available)',
  // REQ-20261201-006 API 接口文档块（动态句：待确认计数、行状态、回执条数、中断与失败反馈）
  '待确认 ◇ 处': '$1 to confirm',
  '已确认 ◇ 处': '$1 confirmed',
  'API 文档查漏补缺进行中 · 已回执 ◇ 条差异': 'API doc gap check in progress · $1 finding(s) reported',
  'API 文档查漏补缺中断：◇——已回执的差异保留，可重试新一轮。': 'API doc gap check interrupted: $1 — reported findings are kept; a new round can be started.',
  '✕ API 查漏补缺启动失败：◇': '✕ API gap check failed to start: $1',
  '✕ 改稿提示词生成失败：◇': '✕ Failed to generate the revision prompt: $1',
  '✕ 定稿失败：◇': '✕ Finalization failed: $1',
  '✕ 差异处理失败：◇（初稿与源码未修改，可重试）': '✕ Failed to record the decision: $1 (draft and sources unchanged, retry available)',
  '启动失败（◇）': 'failed to start ($1)',
  '决断失败（◇）': 'failed to record ($1)',
  '生成失败（◇）': 'failed to generate ($1)',
  '定稿失败（◇）': 'failed to finalize ($1)',
  // REQ-20260924-006 文档编写五步流程（动态句：步骤进度 / 建议计数 / 弹窗标题 / 接受拒绝反馈）
  '① 总结中 ◇/◇': '① Summarizing $1/$2',
  '③ 校对中 ◇/◇': '③ Proofreading $1/$2',
  '④ 翻译中 ◇/◇': '④ Translating $1/$2',
  '待处理 ◇ 项': '$1 pending',
  '第 ◇ 行': 'Line $1',
  '二次编辑 · 默认语言（◇）': 'Second edit · default language ($1)',
  '读取失败：◇': 'Read failed: $1',
  // REQ-20261201-012（README 界面展示 · 读取失败）：AI 开发 / AI 分析分区已有结果后刷新失败的拼接句
  //（◇ = 服务端失败原因；比上一条更长的整句优先命中，键长降序排序保证）
  '读取失败：◇（显示的是上一次读取的结果）': 'Failed to load: $1 (showing the last successfully loaded result)',
  'AI 翻译未解锁：尚有 ◇ 条校对建议未处理（逐条接受或拒绝后解锁，见右侧校对建议栏）': 'AI translation locked: $1 proofread suggestion(s) unresolved (accept or reject each to unlock; see the suggestions panel on the right)',
  '✓ 已接受并保存 ◇ 的建议：文件回到待审核，翻译基准已更新': '✓ Suggestion accepted & saved for $1: the file returns to awaiting review and the translation baseline is refreshed',
  // BUG-20260925-002 新一轮校对后旧决断失效提示（◇ = 上一轮已决断条数）
  '上一轮校对已处理 ◇ 条：决断随新一轮校对失效，本轮结论需逐条重新接受或拒绝。': 'The previous proofread round resolved $1 suggestion(s): those decisions expired with the new round — resolve the current findings one by one.',
  '✕ 接受失败：◇（文档未修改，可重试）': '✕ Accept failed: $1 (document unchanged, retry available)',
  '✓ 已保存 ◇（未提交：需审核通过并「提交」后进入本地 dev）': '✓ Saved $1 (not committed: approve in review, then "Commit" to land on local dev)',
  '✕ 保存失败：◇（内容已保留在编辑框中，可重试）': '✕ Save failed: $1 (content kept in the editor, retry available)',
  // BUG-20260925-004 后台静默同步失败横幅（◇ = 错误信息，为数据不译）：保留现有内容的口径说明
  '后台同步失败：◇——当前内容保持不变，可重试或点「刷新」全量更新': 'Background sync failed: $1 — current content is unchanged; retry, or use "Refresh" for a full reload',
  '基准已更新：◇ 个翻译文档将按最新基准重新翻译': 'Baseline updated: $1 translated doc(s) will be re-translated against the latest baseline',
  'AI 翻译 · ◇ · 执行 ◇ · 创建 ◇': 'AI translation · $1 · run $2 · created $3',
  '中断时间 ◇ · 执行会话 ◇ · 锁已释放（translate）。': 'Interrupted at $1 · executing session $2 · lock released (translate).',
  '锁：translate（独立锁，与 AI 总结 / AI 分析 / AI 开发隔离，互不占用） · 执行会话 ◇': 'Lock: translate (independent lock, isolated from AI summary / analysis / development) · executing session $1',
  '· AI 总结 ◇/◇': '· AI summary $1/$2',
  '文件（◇）': 'Files ($1)',
  '已提交到本地 dev 分支（◇）：满足「合并入 main」前置': 'Committed to the local dev branch ($1): merge-into-main prerequisite met',
  '已提交到本地 dev 分支（◇；范围：◇）': 'Committed to the local dev branch ($1; scope: $2)',
  '已提交到本地 dev 分支（hash ◇，仅语言集内文档 pathspec）：满足「合并入 main」前置。': 'Committed to the local dev branch (hash $1, docs in the language set via pathspec only): merge-into-main prerequisite met.',
  // REQ-20261208-002 SPEC-01/07：提交成功提示带技能文档应用短号（◇ = 文档提交短号 / 技能文档提交短号）
  '✓ 文档已提交到本地 dev 分支（◇）；技能文档已应用（◇）': '✓ Docs committed to the local dev branch ($1); skill docs applied ($2)',
  '文档无变化，未空提交；技能文档已应用（◇）': 'No doc changes, no empty commit; skill docs applied ($1)',
  // REQ-20260921-010 语言集：副标题计数 / 刷新计数 / 校验错误 / 应用反馈（动态拼接）
  '已刷新：◇ 个文件已同步为磁盘最新内容': 'Refreshed: $1 files are synced with the latest disk content',
  '存在空的语言项（连续逗号）：第 ◇ 项为空': 'Empty language entry (consecutive commas): entry $1 is empty',
  '存在非法缩写「◇」：语言缩写以国际规范为准（2–3 个字母，如 cn / zh / en / fr / ja）': 'Invalid language code "$1": codes follow the international standard (2–3 letters, e.g. cn / zh / en / fr / ja)',
  '语言重复：「◇」出现多次': 'Duplicate language: "$1" appears more than once',
  '✕ 语言集未应用：◇': '✕ Language set not applied: $1',
  // REQ-20261201-008：语言集应用反馈按计划区分——存量计划沿用 4 类词条；带教程计划为
  // 五类标准文档（README / GUIDE / CHANGELOG / FEATURES / AGENTS），如实反映包含教程（SPEC-07）
  '✓ 语言集已应用：◇（文档清单 4 类 × ◇ 语言 + LICENSE 单文件）': '✓ Language set applied: $1 (doc list: 4 types × $2 languages + single LICENSE)',
  '✓ 语言集已应用：◇（文档清单 5 类 × ◇ 语言 + LICENSE 单文件）': '✓ Language set applied: $1 (doc list: 5 types × $2 languages + single LICENSE)',
  '✕ 语言集保存失败：◇': '✕ Failed to save the language set: $1',
  // REQ-20260921-014 概况页签编辑保存失败 toast（沿用 saveInfo 失败口径）
  '✕ 保存失败：◇': '✕ Save failed: $1',
  '还需 ◇ 个文件通过审查：◇': '$1 more files need review: $2',
  'AI 总结进行中：◇/◇ · 当前：': 'AI summary in progress: $1/$2 · current: ',
  'AI 总结中断：◇——文件状态不悬挂在「正在总结」，可到发布模块「文档编写」页再次点击「AI 总结」续跑（已总结完成的文件保留待审核状态）。': 'AI summary interrupted: $1 — file states are not stuck on "summarizing"; click "AI summary" again in the "Docs writing" step to resume (already summarized files keep their awaiting-review status).',
  'AI 总结 · ◇ · 执行 ◇ · 创建 ◇': 'AI summary · $1 · run $2 · created $3',
  '锁：summary（独立锁，与 AI 分析 / AI 开发隔离，互不占用） · 执行会话 ◇': 'Lock: summary (independent, isolated from AI analysis / AI development) · session $1',
  '中断时间 ◇ · 执行会话 ◇ · 锁已释放（summary）。': 'Interrupted $1 · session $2 · lock released (summary).',
  'AI 总结已完成：◇/◇ 个文件已总结（未总结的文件可在审查中直接处理），全部进入「已总结待审核」，等待人工审查。': 'AI summary finished: $1/$2 files summarized (unsummarized ones can be handled directly in review), all now "summarized, awaiting review".',
  '完成时间 ◇ · 下一步：发布模块「文档编写」页「审查」→「提交」。': 'Finished $1 · next: "Review" → "Commit" in the "Docs writing" step of the release module.',
  '审查发布文档（◇）': 'Review release docs ($1)',
  '全部 ◇/◇ 已审核 · 本页签 ◇/◇ · 各栏同步滚动：一侧滚动其余按比例跟随': '$1/$2 reviewed overall · $3/$4 in this tab · synced scrolling: panes follow each other proportionally',
  '✕ AI 总结启动失败：◇': '✕ Failed to start AI summary: $1',
  '✕ ◇ 读取失败：◇': '✕ Failed to read $1: $2',
  '✓ 已保存 ◇（未提交：需审查通过并「提交」后进入本地 dev）': '✓ Saved $1 (not committed: review, approve, then "Commit" to the local dev branch)',
  '◇ 内容已修改：回到「已总结待审核」，需重新审查': '$1 modified: back to "summarized, awaiting review" — needs review again',
  '◇ 内容已修改：回到「待审核」，需重新审查': '$1 modified: back to "awaiting review" — needs review again',
  // REQ-20260922-005 选择开源协议弹框：写入成功 / 写入失败 / 目录读取失败（◇ = 协议名 / 错误信息）
  '✓ LICENSE 已写入（◇ 标准文本）：转为「待审核」，请在「审查」中人工确认': '✓ LICENSE written ($1 standard text): now "awaiting review" — confirm it manually in "Review"',
  '✕ 写入 LICENSE 失败：◇（弹框保留，可重试或暂不选择）': '✕ Failed to write LICENSE: $1 (the dialog stays open — retry or skip for now)',
  '协议目录读取失败：◇（可重试，或「暂不选择」直接总结，LICENSE 稍后在「审查」中人工编写）': 'Failed to load the license catalog: $1 (retry, or "Skip for now" to continue summarizing and write LICENSE manually later in "Review")',
  // REQ-20260922-003 自定义文档：校验错误与添加 / 移除反馈（◇ = KEY / 文件名 / 错误信息）；
  // BUG-20260922-002 起随语言集展开——展开重名报错、整份移除反馈与添加成功反馈更新
  //（旧「✓ 已添加 ◇（初始状态：未总结）」「已移除自定义文档 ◇」随文案变更清理）；
  // REQ-20261201-008 保留名列表把 GUIDE 算进去（教程成为第五类标准发布文档，SPEC-07）
  '与标准发布文档重名：◇（README / CHANGELOG / FEATURES / AGENTS / GUIDE / LICENSE 及 _语言 后缀为保留名）': 'Conflicts with a standard release document: $1 (README / CHANGELOG / FEATURES / AGENTS / GUIDE / LICENSE and their _lang suffixes are reserved)',
  '自定义文档重复：◇ 已在清单中': 'Duplicate custom document: $1 is already in the list',
  '自定义文档重复：◇.md 展开后与自定义文档 ◇ 的 ◇ 重名（自定义文档添加一次即随语言集自动展开）': 'Duplicate custom document: $1.md expands into the file $3 of the existing custom document $2 (a custom document is added once and auto-expands with the language set)',
  '✕ 添加失败：◇': '✕ Add failed: $1',
  '✓ 已添加 ◇（随语言集自动展开 ◇ 个语言文件，其余语言由「AI 翻译」产出）': '✓ Added $1 (auto-expanded to $2 language files with the language set; the other languages come from "AI translation")',
  '已移除自定义文档 ◇（已删除 ◇ 个磁盘文件）': 'Removed custom document $1 ($2 disk files deleted)',
  '✕ 移除失败：◇': '✕ Remove failed: $1',
  '✕ 移除失败：◇ 不是自定义文档文件': '✕ Remove failed: $1 is not a custom document file',
  '✕ 保存失败：◇（内容已保留，可重试）': '✕ Save failed: $1 (content preserved, retryable)',
  '✓ ◇ 已通过审核（◇/◇）': '✓ $1 approved ($2/$3)',
  '✕ 审核失败：◇': '✕ Approval failed: $1',
  '尚不可提交：还需 ◇ 个文件通过审查（◇）': 'Not ready to commit: $1 more files need review ($2)',
  '提交失败：◇（内容已保留，可重试）': 'Commit failed: $1 (content preserved, retryable)',
  '✕ 文档提交失败：◇': '✕ Docs commit failed: $1',
  '· 进度 ◇/◇': '· progress $1/$2',
  '· 当前文件 ◇': '· current file $1',
  '· 执行会话 ◇': '· session $1',
  // REQ-20260916-007 数据布局迁移：检测失败 / 迁移失败（插值 e.message）
  '布局检测失败：◇': 'Layout detection failed: $1',
  '失败：◇（可重试；迁移幂等，已完成部分不会重复执行）': 'Failed: $1 (retryable; migration is idempotent — completed steps are not repeated)',
  // BUG-20260924-001 迁移真实冲突（同名异内容 / 类型不一致）失败：需人工核对，不诱导直接重试
  '失败：◇（真实冲突：需人工核对处理，直接重试不会自动解决）': 'Failed: $1 (real conflict: manual review required — retrying without resolving it will fail again)',
  // REQ-20260913-001 构建模块搜索反馈（命中数动态拼接）
  '命中 ◇ / 共 ◇ 个版本（按版本名 / 单号）': '$1 of $2 versions matched (by name / item id)',
  // REQ-20260913-004 支持版本删除：弹窗标题 / 成功失败反馈（动态拼接）
  '删除版本（◇）': 'Delete version ($1)',
  '✓ 已删除版本（◇）': '✓ Version deleted ($1)',
  '✕ 删除失败：◇': '✕ Delete failed: $1',
  // REQ-20261207-004 版本页签「更多」按钮悬停提示（未展示数量插值）
  '显示其余 ◇ 个版本计划': 'Show the other $1 version plans',
  // BUG-20260920-006：「合并入 main」入口不在 dev 的禁用 title / 点击 toast（真实分支名插值；
  // detached HEAD 回退句无插值，放静态 EN）
  '当前分支是 ◇，不在 dev：请自行切换回 dev 后重试（不自动切分支）': 'Current branch is $1, not dev: switch back to dev yourself and retry (no automatic branch switch)',
  // REQ-20260914-002 分支浏览提交记录搜索：无匹配空态 / 搜索态末页反馈（动态拼接）；
  // REQ-20260921-002：命中计数升级双模式（highlight 命中处数 / filter 匹配数 + 保留集与全量数），
  // 旧键「共 ◇ 条匹配（关键词：◇）」随计数行升级清理
  // REQ-20260920-001 分支浏览历史拓扑图：合并标签（动态拼接；REQ-20260921-002 树化后
  // 详情区沿用；旧键「◇ 个父提交未显示（虚线延续）」随虚线语义清理）
  // BUG-20260920-002 分支浏览双支并集：并集视图提示（真实分支名插值，master 回退仓库如实显示）
  // REQ-20260915-003 构建模块关联条目联合列表：搜索计数 / 页码 / 无匹配空态（动态拼接）
  '匹配 ◇ / 共 ◇ 条': '$1 of $2 matched',
  '第 ◇ / ◇ 页': 'Page $1 of $2',
  '没有匹配的关联条目（关键词：◇）': 'No matching linked items (keyword: $1)',
  // REQ-20260926-002 合并页简洁隔离分析（汇总行 / 明细归属 / 共享提交单行说明，动态拼接）；
  // 一键加入 toast 词条随「一键加入所有依赖提交」下线一并清理（端点 404、前端无入口）。
  // REQ-20260927-004：旧「发现 X 个未选祖先提交 · 影响 Y 个所选条目」词条随汇总行合并为
  // 一句完整文案移除（X 只统计源码祖先，Y 为受影响所选条目数）；新增发布文档提交折叠行
  // 汇总词条（M 单独计数与去向说明）。
  // REQ-20261208-003：汇总行后半句随依赖纳入口径更新（旧句「不随隔离合并进入 main…冲突阻止」
  // 移除）；新增依赖纳入折叠区块的汇总、徽标与被依赖说明词条
  '发现 ◇ 个所选条目的共 ◇ 个未选祖先提交。无条目归属且改过冲突文件的祖先将自动纳入并留痕，其余冲突仍会阻止并说明原因。': 'Found $2 unselected ancestor commit(s) across $1 selected item(s). Ancestors without an item ticket that touched the conflicted files are included automatically and recorded; other conflicts still stop the merge and explain the reason.',
  '自动纳入 ◇ 个被依赖提交（合并时按文件重叠判定）': '$1 dependent commit(s) included automatically (decided by file overlap at merge time)',
  '已删除条目 ◇': 'Deleted item $1',
  // BUG-20261209-006 已发布条目的漏选提交纳入：归属徽标（带条目号与原版本编号的插值句，
  // 与「已删除条目 ◇」并列）
  '已发布条目 ◇（原版本 ◇）': 'Released item $1 (originally in version $2)',
  '被 ◇（◇）依赖': 'depended on by $1 ($2)',
  '另有 ◇ 个发布文档提交 · 随『文档合并』步处理，不随挑选合并': 'Plus $1 release-docs commit(s) · handled by the "Docs merge" step, not part of the cherry-pick merge',
  '（其余 ◇ 个略）': '(another $1 omitted)',
  '为 ◇ 的未选祖先': 'unselected ancestor of $1',
  '共享提交 ◇ 处按提交 hash 去重，挑选合并只执行一次（各关联条目展示一致的合入结果）': '$1 shared commit(s) are deduplicated by commit hash and cherry-picked exactly once (all linked items show the same merge result)',
  '⚠ 暂不可合并：◇': '⚠ Cannot merge yet: $1',
  '⚠ 合并失败：◇（可重试，只补未合并条目）': '⚠ Merge failed: $1 (retryable; only unmerged items are retried)',
  // ---------- BUG-20261208-001 发布模块插值句（页签悬停提示 / 详情头 / 已发布徽标 /
  // 门禁缺口清单逐项 / AI 翻译与提交按钮缺口悬停说明 / 服务端拼句）。两个要点：
  // ① 含「·」的阶段值（代码已并入 · 文档与翻译未合并）在通用模板里会被懒惰分组提前截断，
  //    另登记阶段字面量模板（键更长，编译排序优先命中）精确承接该阶段；
  // ② 缺口清单逐项独立成节点 / 属性行（配合 build.js 门禁行拆项与 actions 按钮多行 reason），
  //    每项文本为「文件名（状态）[分隔符]」，模板「◇（状态）…」的槽位只有纯数据文件名，
  //    状态词落在模板字面量里随整词命中翻译。 ----------
  '◇ · 版本号 ◇ · 阶段 代码已并入 · 文档与翻译未合并 · ◇ 个关联单 · 更新 ◇ · 发布于 ◇': '$1 · Version $2 · Stage Code merged · docs & translation not merged · $3 linked item(s) · Updated $4 · Released at $5',
  '◇ · 版本号 ◇ · 阶段 代码已并入 · 文档与翻译未合并 · ◇ 个关联单 · 更新 ◇': '$1 · Version $2 · Stage Code merged · docs & translation not merged · $3 linked item(s) · Updated $4',
  '◇ · 版本号 ◇ · 阶段 ◇ · ◇ 个关联单 · 更新 ◇ · 发布于 ◇': '$1 · Version $2 · Stage $3 · $4 linked item(s) · Updated $5 · Released at $6',
  '◇ · 版本号 ◇ · 阶段 ◇ · ◇ 个关联单 · 更新 ◇': '$1 · Version $2 · Stage $3 · $4 linked item(s) · Updated $5',
  '◇ · 版本号 ◇ · 更新 ◇ · 发布于 ◇ · 阶段 代码已并入 · 文档与翻译未合并 · ◇ 个关联单': '$1 · Version $2 · Updated $3 · Released at $4 · Stage Code merged · docs & translation not merged · $5 linked item(s)',
  '◇ · 版本号 ◇ · 更新 ◇ · 发布于 ◇ · 阶段 ◇ · ◇ 个关联单': '$1 · Version $2 · Updated $3 · Released at $4 · Stage $5 · $6 linked item(s)',
  '◇ · 版本号 ◇ · 更新 ◇ · 阶段 代码已并入 · 文档与翻译未合并 · ◇ 个关联单': '$1 · Version $2 · Updated $3 · Stage Code merged · docs & translation not merged · $4 linked item(s)',
  '◇ · 版本号 ◇ · 更新 ◇ · 阶段 ◇ · ◇ 个关联单': '$1 · Version $2 · Updated $3 · Stage $4 · $5 linked item(s)',
  '发布成功：◇（v◇）': 'Released: $1 (v$2)',
  '发布成功：（v◇）': 'Released: (v$1)',
  'AI 完善 ◇': 'AI refine $1',
  '，共 ◇ 个关联单。': ', $1 linked item(s).',
  '合并入 main 确认（◇）': 'Merge into main confirmation ($1)',
  '当前分支 dev · 目标主分支 ◇（合并经临时工作树隔离执行，完成后工作目录仍在 dev）': 'Current branch dev · target main branch $1 (the merge runs isolated in a temporary worktree; the working directory stays on dev when done)',
  '◇（未总结）、': '$1 (not summarized), ',
  '◇（未总结）': '$1 (not summarized)',
  '◇（正在总结）、': '$1 (summarizing), ',
  '◇（正在总结）': '$1 (summarizing)',
  '◇（已总结待审核）、': '$1 (summarized, awaiting review), ',
  '◇（已总结待审核）': '$1 (summarized, awaiting review)',
  '◇（未翻译）、': '$1 (not translated), ',
  '◇（未翻译）': '$1 (not translated)',
  '◇（正在翻译）、': '$1 (translating), ',
  '◇（正在翻译）': '$1 (translating)',
  '◇（已翻译待审核）、': '$1 (translated, awaiting review), ',
  '◇（已翻译待审核）': '$1 (translated, awaiting review)',
  '◇（已审核）、': '$1 (reviewed), ',
  '◇（已审核）': '$1 (reviewed)',
  '◇（未编写）、': '$1 (not written), ',
  '◇（未编写）。': '$1 (not written).',
  '◇（未编写）': '$1 (not written)',
  '◇（待审核）、': '$1 (awaiting review), ',
  '◇（待审核）': '$1 (awaiting review)',
  'AI 翻译未解锁：默认语言尚缺 ◇ 个文件审核（': 'AI translation locked: default language still missing $1 file review(s) (',
  '还需 ◇ 个文件通过审查：': 'Still needs $1 file(s) to pass review: ',
  '已编写 ◇/◇ 个文档，尚未提交到 Git（提交后才能合并）': '$1/$2 documents written but not yet committed to Git (commit before merging)',
  '发布范围已变化（◇），文档需重新核对 / 编写后重新提交': 'Release scope changed ($1): review / rewrite the docs and commit them again',
  '◇ 有未提交修改（内部编辑或外部 IDE 修改后未提交）': '$1 has uncommitted changes (edited in the panel or an external IDE without committing)',
  '◇ 缺失（提交后被删除，需重新编写）': '$1 is missing (deleted after commit; write it again)',
  '尚未编写发布文档（◇ × 语言集 ◇ + LICENSE 共 ◇ 个文件）': 'No release docs written yet ($1 × language set $2 + LICENSE, $3 files in total)',
  '尚未编写发布文档（◇ × 语言集 ◇ + ◇ 个自定义文档 + LICENSE 共 ◇ 个文件）': 'No release docs written yet ($1 × language set $2 + $3 custom document(s) + LICENSE, $4 files in total)',
  '合并完成：主分支头 ': 'Merge done: main head ',
  '；重放证据 ◇ 条。': '; $1 replay record(s).',
  '（合并时间 ◇）；重放证据 ◇ 条。': '(merged at $1); $2 replay record(s).',
  '⚠ 暂不可合并文档：◇': '⚠ Docs merge blocked for now: $1',
  // 重放说明整句是一个文本节点（计划号插在句中，无元素边界），旧拆段键永不命中——
  // 改整句动态模板，槽位只有计划号（数据保持原文）
  '把审核通过的发布文档提交 cherry-pick 重放进 main：文档单独提交、直接关联版本计划 ◇，合入结果落账到本版本计划（重放证据可追溯）。': 'Cherry-pick the approved release-docs commit back into main: docs are committed separately, linked directly to version plan $1, and the merge result is recorded on this version plan (replay evidence is traceable).',
  // REQ-20260926-002 文档合并步（重放证据 / 幂等反馈，动态拼接）
  '（合并时间 ◇）': '(merged at $1)',
  '✓ 文档已合并入 main（◇）': '✓ Docs merged into main ($1)',
  '✓ 文档已合并入 main（重试幂等，不重复执行；◇）': '✓ Docs merged into main (idempotent retry — nothing re-executed; $1)',
  '✕ 文档合并失败：◇': '✕ Docs merge failed: $1',
  '合并分析读取失败：◇': 'Failed to load the merge analysis: $1',
  // BUG-20261208-003 隔离合并「已包含」徽标的判定依据悬停提示（依据提交短号为插值）
  '内容与 main 提交 ◇ 一致（冲突文件按 main 现状保留后无剩余差异）': 'Content matches main commit $1 (conflict files kept as on main; no remaining diff)',
  // BUG-20261209-007 文档合并托管徽标的判定依据悬停提示（依据提交短号为插值）
  '文档部分以文档合并为准（依据 main 提交 ◇）': 'Doc part kept as merged by docs merge (basis main commit $1)',
  // BUG-20260915-014 构建模块版本详情发布页签：读取失败 / 详情失败 / 创建与动作反馈（动态拼接）
  '发布记录读取失败：◇': 'Failed to load release records: $1',
  '详情读取失败：◇': 'Failed to load run details: $1',
  // BUG-20260928-002 发布区收敛为唯一「发布」入口：极简二次确认 + 发布链路反馈（动态拼接）；
  // BUG-20260928-012 直线流程（检查 → 确认 → 执行 → 结果）：检查反馈 / 结果面板 / 本地时间
  //（旧「发布已启动见运行详情 / 预检未通过」句随运行记录模块删除与检查前置清理）
  '发布二次确认（◇）': 'Publish confirmation ($1)',
  '即将发布版本 v◇。': 'About to release version v$1.',
  '发布（◇）': 'Release ($1)',
  '发布时间：◇（本地时间）': 'Released at: $1 (local time)',
  '✓ 发布成功（v◇）': '✓ Released (v$1)',
  '✕ 发布失败：◇': '✕ Release failed: $1',
  '✕ 发布检查失败：◇': '✕ Release check failed: $1',
  '发布中止：◇': 'Publish aborted: $1',
  '✕ 发布中止：◇': '✕ Publish aborted: $1',
  '创建失败（◇）': 'Create failed ($1)',
  '预检失败（◇）': 'Precheck failed ($1)',
  '发布启动失败（◇）': 'Failed to start the release ($1)',
  // REQ-20261127-003 npm 发布：弹窗标题带版本号 / 查询与发布的失败反馈（动态拼接）
  '发布到 npm（◇）': 'Release to npm ($1)',
  // REQ-20261201-004：本地版本包弹窗标题 / 回写计划动态句 / 失败提示
  '生成本地版本包（◇）': 'Build local package ($1)',
  '已是 ◇，不改动': 'Already $1 — no change',
  '◇（确认后生成）': '$1 (created after confirmation)',
  '本次未发布；版本号已回写为 v◇（保留）。请处理上方原因后重新点击「发布」。': 'Nothing was published; the version was written back as v$1 (kept). Resolve the reason above and click "Release" again.',
  '✕ 生成本地版本包失败：◇': '✕ Failed to build the local package: $1',
  '✕ npm 发布失败：◇': '✕ npm release failed: $1',
  // REQ-20261201-009 发布前 main 全量测试：进度 / 结果行 / 服务端失败原因（动态拼接）
  '正在测试 · 已用 ◇': 'Running · $1 elapsed',
  '通过 · ◇ 个用例 · 耗时 ◇': 'Passed · $1 cases · $2',
  '失败 ◇ 个用例 · 已提 ◇': 'Failed · $1 cases · bug $2 filed',
  '失败 ◇ 个用例 · 未提 Bug': 'Failed · $1 cases · no bug filed',
  '失败 ◇ 个用例 · 自动提 Bug 失败：◇': 'Failed · $1 cases · filing the bug failed: $2',
  '测试超时未完成 · 已提 ◇': 'Timed out · bug $1 filed',
  '已跳过 · ◇': 'Skipped · $1',
  'main 全量测试失败 ◇ 个用例': 'Main full test failed — $1 cases',
  'main 全量测试超时未完成': 'Main full test timed out',
  'main 全量测试未能执行：◇': 'Main full test could not run: $1',
  // 失败用例重跑：进行中进度 / 通过行追加重跑轮次 / 逐用例转通过留痕（用例名与首轮错误为数据插值）/
  // 失败行追加重跑轮次与仍失败数量 / 未取得结果注记（诊断文本为数据插值）
  '正在重跑 · 第 ◇ 轮 · 文件 ◇/◇': 'Rerunning · round $1 · file $2/$3',
  '通过 · ◇ 个用例 · 耗时 ◇；重跑 ◇ 轮后 ◇ 个用例转通过': 'Passed · $1 cases · $2; $4 case(s) turned green after $3 rerun round(s)',
  '◇ · 第 ◇ 轮转通过 · 首轮错误：◇': '$1 turned green on rerun round $2; first-run error: $3',
  '失败 ◇ 个用例 · 已提 ◇；重跑 ◇ 轮后仍失败 ◇ 个用例': 'Failed · $1 cases · bug $2 filed; $4 case(s) still failing after $3 rerun round(s)',
  '失败 ◇ 个用例 · 自动提 Bug 失败：◇；重跑 ◇ 轮后仍失败 ◇ 个用例': 'Failed · $1 cases · filing the bug failed: $2; $4 case(s) still failing after $3 rerun round(s)',
  '失败 ◇ 个用例 · 未提 Bug；重跑 ◇ 轮后仍失败 ◇ 个用例': 'Failed · $1 cases · no bug filed; $4 case(s) still failing after $3 rerun round(s)',
  '第 ◇ 轮重跑未取得结果：相关用例按仍失败处理（诊断：◇）': 'Rerun round $1 got no result: affected cases stay failed (diagnosis: $2)',
  // REQ-20261201-004 版本号回写与本地版本包：检查项 / 确认窗回写计划与产物 / 进度 / 失败出口 / 成功提示
  '本地版本包': 'Local package',
  '本地版本包：': 'Local package: ',
  '版本号回写': 'Version write-back',
  '同步更新': 'Updated together',
  '不涉及': 'Not applicable',
  '发布失败': 'Release failed',
  '正在回写版本号并生成本地版本包…': 'Writing the version back and building the local package…',
  '本次未打包、未发布；版本文件保持原样。请处理上方原因后重新点击「发布」。': 'Nothing was packed or published; the version files are untouched. Resolve the reason above and click "Release" again.',
  '生成本地版本包失败：请修正后重新发布': 'Failed to build the local package: fix the problem and release again',
  '✓ 本地版本包已生成，版本计划已更新为「已发布」': '✓ Local package built — the version plan is now "Published"',
  '查询失败：◇': 'Query failed: $1',
  '✕ 查询失败：◇': '✕ Query failed: $1',
  // BUG-20260928-011 预检新口径动态句：必选项①发布文档（审核缺口 / 未提交 / 未合并 main）、
  // 必选项②挑选条目（复用 assertItemsIncluded 报错句）、提醒项（已完成未挑选条目）。
  '发布文档未全部审核通过：缺 ◇ 个（◇）': 'Release docs not fully approved: $1 file(s) missing ($2)',
  '发布文档未提交或已变化：◇': 'Release docs not committed or changed since the commit: $1',
  '发布文档尚未合并到 main：请先完成「文档合并」步（文档提交 ◇ 不在 main 历史中）': 'Release docs not merged into main yet: finish the "Docs merge" step first (docs commit $1 is not in main history)',
  '条目 ◇ 的提交（◇）未包含在主分支（含重放证据核对）': 'Item $1 commit ($2) is not contained in the main branch (replay evidence checked)',
  '存在 ◇ 个已完成但未纳入任何版本计划的条目：◇（不阻塞本次发布，可考虑纳入后续版本）': '$1 done item(s) not included in any version plan: $2 (this does not block the release; consider a later version)',
  '找不到版本计划：◇': 'Version plan not found: $1',
  '✓ 已提交发布操作（◇）：状态刷新后查看结果': '✓ Release action submitted ($1): check the result after the status refresh',
  '✕ 发布操作失败：◇': '✕ Release action failed: $1',
  '✕ 发布计划读取失败：◇': '✕ Failed to load the release plan: $1',
  // REQ-20260929-002 发布计划步骤（服务端 plan() 动态拼接，仅 1 条：更新版本计划状态）
  '运行 main 全量测试（项目配置了 test 脚本时执行，通过后才继续）': 'Run the full test suite on main (only when the project has a test script; the next step runs only if it passes)',
  '推送本地 ◇ 到 origin（普通推送，不强制；远端有新提交时会被拒绝并停止）': 'Push local $1 to origin (a normal push, never forced; rejected and stopped when the remote has new commits)',
  '将版本计划 ◇ 状态更新为「已发布」（v◇；发布时间取这一步完成的时点，不构建官网仓库）': 'Mark version plan $1 as "Published" (v$2; release time taken when this step completes — the website is not built)',
  '生成本地版本包（未配置 npm 仓库，不上传）': 'Build the local package (no npm registry configured; nothing is uploaded)',
  // REQ-20261201-010 发布动作清单（服务端步骤标签 / 说明 / 失败原因）
  'main 全量测试': 'Full test suite on main',
  '推送 ◇ 到 origin': 'Push $1 to origin',
  '推送 dev 到 origin': 'Push dev to origin',
  '版本计划置为已发布': 'Mark version plan as published',
  // REQ-20261212-005 发布动作清单新增两步（写回版本号并提交、打包）：步骤标签 / 跳过说明 / 说明文案
  '写回版本号并提交': 'Write back the version and commit',
  '打包': 'Pack',
  '项目没有 package.json，不写回版本号': 'No package.json in the project — the version is not written back',
  '项目没有 package.json，不打包': 'No package.json in the project — nothing is packed',
  '◇ → ◇ · 已提交': '$1 → $2 · committed',
  '已是 ◇，不改动': 'Already $1 — no change',
  // REQ-20261212-005 确认窗发布计划：写回一行说明由看板提交，打包排在写回之后
  '回写版本号到 ◇（◇ → ◇，由看板提交）': 'Write the version back to $1 ($2 → $3; committed by the board)',
  '回写版本号到 ◇（已是 ◇，不改动）': 'Write the version back to $1 (already $2 — no change)',
  '执行 npm pack 生成 ◇': 'Run npm pack to build $1',
  '项目未配置 test 脚本': 'No test script configured in the project',
  '项目未配置 npm 仓库': 'No npm registry configured in the project',
  '本地版本包已生成，未配置 npm 仓库': 'Local package built; no npm registry configured',
  '通过 · ◇ 个用例 · ◇s': 'Passed · $1 tests · $2s',
  '通过 · ◇s': 'Passed · $1s',
  '仓库已有该版本': 'Version already in the registry',
  '◇（远端已确认）': '$1 (confirmed on the remote)',
  '✕ 发布未完成：◇': '✕ Release not completed: $1',
  '✕ npm 上传未完成：◇': '✕ npm upload not completed: $1',
  '推送 ◇ 到 origin 失败：◇': 'Push $1 to origin failed: $2',
  '推送 ◇ 到 origin 结果待核对：推送命令超时或被中断，且无法查询远端（◇）。请到远端确认后再重试': 'Push $1 to origin — result pending verification: the push timed out or was interrupted and the remote cannot be queried ($2). Confirm on the remote, then retry',
  '推送 ◇ 到 origin 结果待核对：重推后仍超时或被中断。请到远端确认后再重试': 'Push $1 to origin — result pending verification: the retried push timed out or was interrupted again. Confirm on the remote, then retry',
  'main 全量测试失败：◇': 'Full test suite on main failed: $1',
  // BUG-20261215-009 npm 登录态检查与看板内登录（账号名 / 仓库地址 / npm 报错原文为数据插值，
  // 原样透传不译；键长降序编译保证整句优先于 'npm 发布失败：◇' 等短模板命中）
  '已登录（账号：◇）': 'Logged in (account: $1)',
  'npm 未登录或登录凭证已失效（仓库：◇）': 'npm is not logged in or the login credentials have expired (registry: $1)',
  'npm 发布失败：未登录或登录凭证已失效（仓库：◇），请登录后重试': 'npm release failed: not logged in or login credentials have expired (registry: $1) — log in and retry',
  'npm 登录未完成：◇': 'npm login did not complete: $1',
  '（账号：◇）': ' (account: $1)',
  'npm 发布失败：◇': 'npm release failed: $1',
  // REQ-20261210-005 npm 两步验证：EOTP 面板错误原文前缀与网页验证失败 / 超时 / 取消反馈（动态拼接，
  // 插值槽内是 npm 原文，保持不译）
  'npm 发布需要两步验证：◇': 'npm release requires two-factor authentication: $1',
  // BUG-20261220-005 EXPECT-04：链接已交出但未在有效期内完成验证的失败兜底句（npm 原文降为尾部
  // 详情，插值槽内原样透传）；「网页验证未完成：◇」旧模板随旧文案退役删除
  '网页验证未完成：验证链接未在有效期内完成验证。可重试网页验证或改用验证码方式（npm 详情：◇）': 'Web verification did not complete: the verification link was not used to finish verification within its validity period. Retry web verification or use the code method instead (npm detail: $1)',
  '网页验证未完成：◇。该账号可能仅支持验证器验证码，请改用验证码方式': 'Web verification did not complete: $1. This account may only support authenticator codes — use the code method instead',
  // BUG-20261220-005 EXPECT-03：等待面板的已等待时长（◇ = 秒数，按服务端发起时间连续计算）
  '已等待 ◇ 秒': 'Waited $1 s',
  // BUG-20261215-010：script 自身启动失败（npm 未被启动）的明确提示——插值槽内是 script 的报错行，保持不译
  '无法启动终端包装命令 script：◇。请在终端执行 npm publish 完成验证，或在下方输入验证器验证码': 'Cannot start the terminal wrapper command script: $1. Run npm publish in a terminal to complete verification, or enter an authenticator code below',
  '验证等待超时：可重试网页验证或改用验证码方式': 'Verification wait timed out: retry web verification or use the code method instead',
  '网页验证已取消': 'Web verification canceled',
  'npm 发布结果待核对：仓库查询失败（◇）；请稍后再次查询，确认前不会重复提交': 'npm release result pending verification: registry query failed ($1); query again later — nothing is re-submitted before confirmation',
  // BUG-20261221-003 等待人工上传运行的查询失败如实提示（◇ = npm 报错摘要，保持不译）；
  // 旧补传进行中反馈拼接句随补传入口下线一并清理。
  '查询失败：仓库查询失败（◇）；请稍后再次查询': 'Query failed: the registry query failed ($1); try again later',
  '失败阶段：◇': 'Failed stage: $1',
  '失败阶段：◇：◇': 'Failed stage: $1: $2',
  // REQ-20261213-004 发布检查新检查项「依赖版本是否存在」的明细拼接句：确认计数 / 未校验清单 /
  // 找不到点名与处理指引 / 无法确认与报错摘要；无基线说明与其余段的全部组合形态逐条登记（明细
  // 是单个文本节点，全文匹配才替换；依赖清单与 npm 报错摘要为数据插值，原样透传不译）
  '◇ 个变更依赖均已在 npm 仓库确认': '$1 changed dependencies confirmed on the npm registry',
  '◇ 个依赖未校验（仅支持精确版本号与 ^、~ 范围）：◇': '$1 dependency specs not verified (only exact versions and ^/~ ranges are queryable): $2',
  '◇ 个变更依赖均已在 npm 仓库确认；◇ 个依赖未校验（仅支持精确版本号与 ^、~ 范围）：◇': '$1 changed dependencies confirmed on the npm registry; $2 dependency specs not verified (only exact versions and ^/~ ranges are queryable): $3',
  '未找到合并前基线，已检查全部依赖；◇ 个变更依赖均已在 npm 仓库确认': 'No pre-merge baseline found; checked all dependencies: $1 changed dependencies confirmed on the npm registry',
  '未找到合并前基线，已检查全部依赖；◇ 个依赖未校验（仅支持精确版本号与 ^、~ 范围）：◇': 'No pre-merge baseline found; checked all dependencies: $1 dependency specs not verified (only exact versions and ^/~ ranges are queryable): $2',
  '未找到合并前基线，已检查全部依赖；◇ 个变更依赖均已在 npm 仓库确认；◇ 个依赖未校验（仅支持精确版本号与 ^、~ 范围）：◇': 'No pre-merge baseline found; checked all dependencies: $1 changed dependencies confirmed on the npm registry; $2 dependency specs not verified (only exact versions and ^/~ ranges are queryable): $3',
  '◇ 个变更依赖在 npm 仓库找不到：◇。处理：① 在开发分支把版本改成 npm 上已发布的版本并提交（提交主题末尾带条目编号）；② 到版本计划「选择条目与提交」重新添加相关条目（已在版本里的先移出再加）；③ 重新合并后回到发布页重新检查。若该版本刚刚发布，可能是仓库镜像尚未同步，可稍后重新检查': '$1 changed dependencies not found on the npm registry: $2. To fix: (1) on the dev branch, change the version to one published on npm and commit (subject ending with the item ID); (2) re-add the related items in the version plan under "Select items & commits" (remove them from the version first, then add again); (3) merge again and re-run the check on the release page. If this version was just published, the registry mirror may not have synced yet — re-run the check later',
  '无法确认 ◇ 个变更依赖是否存在（◇）；请稍后重新检查': 'Unable to confirm whether $1 changed dependencies exist ($2); re-run the check later',
  // BUG-20260916-001 设置页读取/保存失败反馈（动态拼接）；官网配置读取失败句随
  // REQ-20261210-006 官网面板下线移除清理，「保存失败：◇」保留（上架目标保存共用）
  '保存失败：◇': 'Save failed: $1',
  // BUG-20260916-002 任务记录「重新执行」blocked 续接：成功 toast 与面板标题（动态拼接）
  '✓ 已复制续接提示词（条目 ◇，沿用原认领身份 ◇）：请先确认旧子代理已停止，再到原项目会话粘贴发送': '✓ Continue prompt copied (item $1, original owner $2): confirm the old subagent has stopped first, then paste and send it in an Agent session of the original project',
  '续接提示词（条目 ◇ · 沿用原认领身份 ◇）：在原项目会话粘贴发送，先确认旧子代理已停止': 'Continue prompt (item $1 · original owner $2): paste and send it in an Agent session of the original project; confirm the old subagent has stopped first',
  // BUG-20260914-017：分支同步 toast 拼接句（成功 / 部分失败 × 有无 main 跳过注记四种形态；
  // main 注记按服务端 skipped 数据拼接，本地无 main 时不带注记维持原口径）
  // REQ-20260911-009 Git 工作流：状态/失败就近反馈（动态拼接）
  'Git 状态加载失败：◇': 'Failed to load Git status: $1',
  // REQ-20260920-002 失败提示改切换导向口径：真实原因 + 可重试 + 不丢弃工作区修改
  '失败：◇（可重试；不会丢弃工作区修改）': 'Failed: $1 (retryable; workspace changes are never discarded)',
  // BUG-20260923-002 预览富媒体增强层（md-rich.js）：图片失败占位与 mermaid 渲染失败回退
  '图片 ◇ 无法加载（不存在、越出项目根或超过 8MB 上限）': 'Image $1 failed to load (missing, outside the project root, or over the 8MB limit)',
  '图片 ◇ 加载失败（外链不可达、路径不存在或格式不受支持）': 'Image $1 failed to load (unreachable link, missing path, or unsupported format)',
  '⚠ Mermaid 图表渲染失败（◇）：已回退为源码展示': '⚠ Mermaid diagram rendering failed ($1): fallen back to source below',
  // BUG-20260912-001：状态行改为按段翻译（见 EN 区注释），原整句动态键移除
  '已选 ◇ 项': '$1 selected',
  // REQ-20260927-002 选择条目和提交面板整组自动关联：只读区块头（关联提交 ◇ 个 · 旧→新 ·
  // 只读）、宽口径命中折叠行、操作条计数（M = 已选条目自动关联提交数之和）与全选跳过句。
  '关联提交（自动关联 ◇ 个 · 旧→新 · 只读）': 'Linked commits ($1 auto-linked · old → new · read-only)',
  '另有 ◇ 个宽口径命中未关联': 'Another $1 broad-match commit(s) not linked',
  '已选 ◇ 项 · ◇ 个提交': '$1 selected · $2 commits',
  '◇ 个条目暂无关联提交将被跳过': '$1 item(s) without linked commits will be skipped',
  '已全选有 commit 候选的条目；◇ 个条目暂无关联提交已跳过': 'Selected all items with commit candidates; $1 item(s) without linked commits skipped',
  '接受 ◇': 'Accept $1',
  '/ 强度 ◇ · 来源 ◇ · 快照时间 ◇◇': '/ effort $1 · source $2 · snapshot $3$4',
  // REQ-20260911-007 待人工决策承接（hold）：聚合区 / 决策面板 / 复工 / 确认完成防呆
  // REQ-20260919-002：区头改「强调文本 + 计数徽标」两节点后，整串动态键 '⚠ 待人工确认（◇）'
  // 随 UI 调整同步移除（死键清理）；挂起确认区同形长键（——阻塞队列…）不受影响。
  '已等待 ◇': 'waiting $1',
  '◇ 天': '$1 d',
  '◇ 小时': '$1 h',
  '◇ 分': '$1 min',
  '未答 ◇/◇': 'unanswered $1/$2',
  // REQ-20260919-002 决策界面布局优化：卡片已答折叠组 / 面板常驻进度提示
  '已答 ◇ 项': '$1 answered',
  '待答 ◇ 项，填写后保存草稿': '$1 still to answer — fill them in and save a draft',
  '已答：◇': 'answered: $1',
  '尚缺 ◇ 项决策，补齐后可复工': '$1 decision(s) still missing; answer them to enable resume',
  '待人工决策：◇ 项未答；到列表下方「待人工确认」区补决策并复工': 'Awaiting human decisions: $1 unanswered; answer and resume in the "Pending human decisions" area below the list',
  '受阻原因：◇': 'Blocked reason: $1',
  '运行：◇（详情见 agent-team-board/runtime/dispatch/runs/，决策留痕见 agent-team-board/runtime/holds/decisions/）': 'Run: $1 (see agent-team-board/runtime/dispatch/runs/; decision trail under agent-team-board/runtime/holds/decisions/)',
  '进展记录读取失败：◇': 'Failed to load the progress log: $1',
  '待确认清单加载失败：◇': 'Failed to load pending decisions: $1',
  // REQ-20260914-001 挂起确认（动态拼接）
  '挂起详情读取失败：◇': 'Failed to load suspension details: $1',
  '挂起确认清单加载失败：◇': 'Failed to load suspension confirmations: $1',
  '待人工确认提交 · ◇': 'Pending commit confirmation · $1',
  '待人工确认分析 · ◇': 'Pending analysis confirmation · $1',
  '背景：◇': 'Background: $1',
  '问题 ◇ 项 · 已答 ◇ · 必答未答 ◇◇': '$1 questions · answered $2 · required unanswered $3$4',
  '◇ 项问题（必答未答 ◇）◇': '$1 questions (required unanswered: $2)$3',
  '◇ 项必答问题': '$1 required questions',
  '最近核验（◇）：通过': 'Last verification ($1): passed',
  '最近核验（◇）：未通过': 'Last verification ($1): failed',
  '已提交：◇ 组 · 待人工：◇ 路径◇': 'Committed: $1 groups · pending manual: $2 paths$3',
  '已提交：◇ 组（补交 ◇ 组）· 待人工：◇ 路径': 'Committed: $1 groups ($2 supplemented) · pending manual: $3 paths',
  '已确认恢复：补交 ◇ 组提交，核验通过，队列已恢复；条目验收仍走「确认完成」': 'Confirmed & resumed: $1 supplemental commit(s), verification passed, queue resumed; item acceptance still goes through "Confirm done"',
  '必答项未完成（缺 ◇）：完成作答后才能确认并继续': 'Required questions incomplete (missing $1): finish answering before confirm & continue',
  // REQ-20261203-004 加载答案成功反馈（答复数动态拼接）
  '已从问题文件加载 ◇ 项答复，保存草稿或确认并继续后生效': 'Loaded $1 answer(s) from the answer file — save draft or confirm & continue to apply',
  // REQ-20261207-003 人工决策面板加载答案成功反馈（加载项数动态拼接；保存决策后才生效）
  '已从问题文件加载 ◇ 项答复，保存决策后生效': 'Loaded $1 answer(s) from the answer file — they take effect after saving the decision',
  // BUG-20261222-009 加载答案超长即时提示（题号 / 实际字数 / 上限为数据插值；多题在面板反馈区
  // 逐行呈现，i18n 层逐行整句命中）：决策面板带栏名（答复 / 补充说明两档），分析确认面板按
  // 最终值判定不带栏名（◇ ◇ 相邻两插值）
  '◇ 答复 ◇ 字，超过上限 ◇ 字': '$1 answer $2 characters, over the limit of $3',
  '◇ 补充说明 ◇ 字，超过上限 ◇ 字': '$1 note $2 characters, over the limit of $3',
  '◇ ◇ 字，超过上限 ◇ 字': '$1: $2 characters, over the limit of $3',
  // BUG-20260920-003 分析确认续跑提示词卡（元信息 / 获取失败动态拼接）
  '条目 ◇ · 项目 ◇': 'Item $1 · project $2',
  '续跑提示词获取失败：◇。已确认与排队结果保留（不会重复确认），可点「重新获取」。': 'Failed to fetch the continuation prompt: $1. The confirmation and queue placement are kept (no duplicate confirmation); click "Fetch again" to retry.',
  '测试输出（◇ 退出码 ◇）': 'Test output ($1, exit code $2)',
  // BUG-20260915-003 挂起确认面板：统一口径计数 / 归属分组 / 确认范围（动态拼接）
  '已提交：◇ 组（补交 ◇ 组）· ◇': 'Committed: $1 groups ($2 supplemented) · $3',
  '已提交：◇ 组（补交 ◇ 组）· ◇◇': 'Committed: $1 groups ($2 supplemented) · $3$4',
  '待提交：◇ 个路径': 'to commit: $1 paths',
  '◇（本单可归属 ◇ · 归属待确认 ◇）': '$1 (attributable to this item: $2 · ownership to confirm: $3)',
  '本单可归属（◇）': 'Attributable to this item ($1)',
  '归属待确认（◇）——全局 / 来源不明，不得静默归为本单': 'Ownership to confirm ($1) — global / unknown origin; never silently attributed to this item',
  '待核对：◇ 个归属待确认路径尚未选择计入 / 排除。': 'To determine: $1 ownership-uncertain path(s) still lack an include/exclude choice.',
  '确认范围（提交前展示实际将提交的文件）：本单可归属 ◇ 个 + 归属待确认已计入 ◇ 个 = 将补交 ◇ 个路径': 'Confirm scope (files actually to be committed, shown before committing): $1 attributable to this item + $2 ownership-confirmed included = $3 paths to supplement',
  '（排除 ◇ 个）': ' ($1 excluded)',
  '；◇ 个归属待确认未处理（须逐项选择计入 / 排除才能确认）': '; $1 ownership-uncertain path(s) unresolved (each must be set to include/exclude before confirming)',
  'Git 失败摘要：◇': 'Git failure summary: $1',
  '差异读取失败：◇（读取失败不冒充无差异）': 'Failed to load diff: $1 (a read failure is never presented as "no diff")',
  '◇（工作区 vs Git 基线）': '$1 (worktree vs Git baseline)',
  // REQ-20260916-006 差异语义渲染：折叠段就地展开操作行（动态拼接）
  '⋯ 展开 ◇ 行未变更上下文 ⋯': '⋯ Expand $1 unchanged lines ⋯',
  // BUG-20260915-004 挂起原因分层折叠入口（动态拼接）
  '完整原始输出（◇ 字符，不截断）': 'Full raw output ($1 chars, untruncated)',
  '确认被拦截：归属待确认项未处理（◇）——每个路径须显式选择「计入本次补交 / 排除」，全局文件不得静默整批归为本单': 'Confirmation blocked: unresolved ownership ($1) — each path needs an explicit "include/exclude" choice; global files are never silently batched into this item',
  // REQ-20260914-001 补充：卡片 / 面板 / 反馈动态片段
  // REQ-20261129-001：任务页队列横幅改为「单条挂起、其余继续」——旧键「◇队列：已暂停 · 阻塞于」
  // 随横幅改版移除；四个新键是横幅首段（数量 + 是否继续派发 + 分隔点），编号与原因为数据不翻译
  '开发队列：◇ 项待确认提交，后续条目继续派发 ·': 'Dev queue: $1 item(s) pending commit confirmation — later items keep dispatching ·',
  '开发队列：◇ 项待确认提交 ·': 'Dev queue: $1 item(s) pending commit confirmation ·',
  '◇ 项待人工确认，后续条目继续处理 ·': '$1 item(s) awaiting human confirmation — later items keep processing ·',
  '◇ 项待人工确认 ·': '$1 item(s) awaiting human confirmation ·',
  '◇阻塞': '$1 block',
  '◇（补充：◇）': '$1 (note: $2)',
  '◇：◇；到任务页「待人工确认」完成确认': '$1: $2; complete the confirmation in the "Pending confirmations" area of the tasks page',
  '⚠ 待人工确认（◇）——阻塞队列，确认后才继续': '⚠ Pending confirmations ($1) — queue blocked; resumes only after confirmation',
  '✓ ◇ 已确认恢复：队列继续': '✓ $1 confirmed & resumed: queue continues',
  '✓ ◇ 已确认：答案回传续跑': '✓ $1 confirmed: answers returned for continuation',
  '✓ ◇ 核验通过：提交完整◇': '✓ $1 verification passed: commits complete$2',
  '作答保存失败：◇': 'Failed to save answers: $1',
  '保持挂起失败：◇': 'Failed to keep suspended: $1',
  // BUG-20261128-006 解除挂起（作废待人工确认提交）：确认对话框正文、成功 / 失败反馈（◇ = 条目编号 / 服务端错误原因）
  '将作废 ◇ 的待人工确认提交记录：队列恢复派发，不会核验、不会补交、不运行测试，条目状态保持不变。此操作不可撤销。': 'This voids the pending commit confirmation record of $1: queue dispatch resumes; no verification, no supplement commit and no test run; the item status stays unchanged. This cannot be undone.',
  '已解除挂起：◇：记录已作废，队列已恢复派发；条目仍为开发中，可退回已计划或继续处理': 'Suspension lifted: $1: record voided, queue dispatch resumed; the item stays in development — return it to planned or continue',
  '✓ ◇ 已解除挂起：记录已作废': '✓ $1 suspension lifted: record voided',
  '解除挂起失败：◇（可重试）': 'Failed to lift suspension: $1 (retryable)',
  '保持挂起说明：◇': 'Keep-suspended note: $1',
  '差异读取失败：◇': 'Failed to load diff: $1',
  // REQ-20261216-016 清单对比整页读取失败与文件行悬停说明（◇ = 服务端错误原因 / 变更类型）
  '清单对比读取失败：◇': 'Manifest diff failed to load: $1',
  '点选在右侧查看该文件的差异（◇）': "Select to view this file's diff on the right ($1)",
  // REQ-20261218-015 发布模块变更记录区块标题（◇ = 实际来源 CHANGELOG 文件名 / 版本号）：
  // 来源文件名随实际展示的文件变化（对应语言命中或回退后的另一语言文件），插值句入动态词典
  '变更记录（来自 ◇ · ◇）': 'Changelog (from $1 · $2)',
  // BUG-20261218-021 清单对比发布锚点：无法还原提示（◇ = 版本标签名）与已发布版本说明行的
  // 锚点说明（◇ = 提交短号 / 版本标签名，均为 git 数据原样透传；静态句见上方 EN 词典）
  '无法还原发布对比：本地没有该版本的版本标签 ◇。': 'Cannot restore the release diff: version tag $1 is not available locally.',
  '已发布版本：以发布前 main 提交 ◇ 为基准、版本标签 ◇ 为目标，列出该版本发布时的新增 / 修改 / 删除里要随本次构建发布的文件；内部实现与开发用测试不列入。点左侧文件在右侧看具体内容差异。': 'Released version: baseline is the pre-release main commit $1 with target tag $2, listing what shipped with this release among added / modified / deleted files; internal implementation and dev-only tests are excluded. Click a file on the left to see its diff on the right.',
  '已发布版本：以上一版本标签 ◇ 为基准、版本标签 ◇ 为目标，近似列出该版本发布时的新增 / 修改 / 删除里要随本次构建发布的文件；内部实现与开发用测试不列入。点左侧文件在右侧看具体内容差异。': 'Released version: approximate baseline from the previous version tag $1 to this version tag $2, listing what shipped with this release among added / modified / deleted files; internal implementation and dev-only tests are excluded. Click a file on the left to see its diff on the right.',
  '已保持挂起 ◇': 'Kept suspended $1',
  '已确认恢复：◇，核验通过，队列已恢复；条目验收仍走「确认完成」': 'Confirmed & resumed: $1, verification passed, queue resumed; item acceptance still goes through "Confirm done"',
  '补交 ◇ 组提交': 'supplemented $1 commit(s)',
  '最近核验（◇）：◇': 'Last verification ($1): $2',
  '未通过——◇': 'failed — $1',
  '核验失败：◇': 'Verification failed: $1',
  '核验未通过：◇': 'Verification failed: $1',
  '确认失败：◇（可重试）': 'Confirmation failed: $1 (retryable)',
  // BUG-20260923-001 确认面板动作请求 60 秒客户端超时的归一错误
  '请求超时（◇ 秒无响应）': 'Request timed out (no response for $1 s)',
  '确认未通过，保持挂起：· ◇': 'Confirmation rejected; still suspended: · $1',
  '草稿保存失败：◇（输入已保留，可重试）': 'Failed to save draft: $1 (input kept; you can retry)',
  '草稿已保存（缺 ◇）：保存草稿不解除阻塞': 'Draft saved (missing $1): saving a draft does not lift the suspension',
  '人工决策 · ◇': 'Human decisions · $1',
  '声明：◇（◇）◇ · 未答 ◇/◇': 'Declared: $1 ($2)$3 · unanswered $4/$5',
  '保存失败：◇（输入已保留，可重试）': 'Save failed: $1 (input kept; you can retry)',
  '草稿已保存，尚缺 ◇ 项': 'Draft saved; $1 item(s) still missing',
  '草稿已保存，尚缺 ◇ 项（◇），复工保持禁用': 'Draft saved; $1 still missing ($2) — resume stays disabled',
  '决策项读取失败：◇': 'Failed to load decisions: $1',
  '复工失败：◇': 'Resume failed: $1',
  '已复工 ◇：回到已计划队列，可被 AI 开发重新取单': 'Resumed $1: back to the planned queue, ready for AI development to pick up again',
  '尚有 ◇ 项决策未答，仍要确认完成吗？': '$1 decision(s) unanswered — confirm done anyway?',
  '✓ ◇ 已确认完成': '✓ $1 confirmed done',
  'README 缺少「◇」节，无法编辑描述': 'README is missing the "$1" section; cannot edit the description',
  '· 出局 ◇': '· $1 out',
  '· 回复「◇」': '· replies "$1"',
  '↩ 已撤销 ◇，状态已回退': '↩ Undone: $1; status reverted',
  '◇ / ◇ 项，仅列最新 ◇，更早请搜索': '$1 / $2 items; only the latest $3 listed — search for older ones',
  '◇ / 强度 ◇': '$1 / effort $2',
  '◇ · ◇ 次尝试◇': '$1 · attempt $2$3',
  '◇ · 创建 ◇': '$1 · created $2',
  '子代理模式（提示词通用，任意 Agent 会话可执行） · 创建 ◇': 'Subagent mode (agent-agnostic prompt; any Agent session can run it) · created $1',
  '执行 Agent ◇（子代理模式） · 创建 ◇': 'Run Agent $1 (subagent mode) · created $2',
  '◇ ← 前置未完成：◇': '$1 ← prerequisite unfinished: $2',
  '◇ 个任务': '$1 tasks',
  '◇ 个项目 ·': '$1 projects ·',
  '◇ 已不在已接受状态，已从选择中移除': '$1 is no longer accepted; removed from selection',
  '◇ 已不在已计划状态，已从选择中移除': '$1 is no longer planned; removed from selection',
  '◇ 已有看板数据（◇），不会覆盖；如需加入列表请切换到「导入项目」。': '$1 already has board data ($2); nothing will be overwritten. To add it to the list, switch to "Import project".',
  '◇ 轮 · ◇': '$1 rounds · $2',
  '◇◇ 次尝试 · ◇◇': '$1$2 attempts · $3$4',
  '◇。看板服务版本过旧：请在终端运行 atb serve 自动重启过旧服务，然后刷新页面': '$1. The board service is outdated: run "atb serve" in a terminal to restart it, then reload this page',
  '◇。看板服务版本过旧：请在终端运行 atb serve 自动重启过旧服务，然后重试': '$1. The board service is outdated: run "atb serve" in a terminal to restart it, then retry',
  // BUG-20260915-008 核验/确认异步任务进度与终态反馈（动态拼接）。
  // BUG-20261124-003 状态行拆段：页面把阶段状态与计时拆成独立文本节点后，阶段状态单独命中静态
  // 词条（测试运行中 等），计时整段命中下面这条；原整句模板「⟳ ◇ · 已运行 ◇ 秒 / 超时上限 ◇ 秒」
  // 拆段后不再有整段文本节点能对上（⟳ 与 · 是界面符号不参与翻译），词条随之移除。
  '已运行 ◇ 秒 / 超时上限 ◇ 秒': 'running $1 s / timeout limit $2 s',
  '核验未启动：◇': 'Verification not started: $1',
  '核验已中断：◇，请重新核验': 'Verification interrupted: $1 — please verify again',
  '确认已中断：◇，请重新确认': 'Confirmation interrupted: $1 — please confirm again',
  // REQ-20261101-001 测试用例进度（运行中）与完成后的用例汇总：通过计数、用例总数、未列出的
  // 失败用例数（数字插值；失败计数复用上方「失败 ◇」）
  '通过 ◇': 'Passed $1',
  '共 ◇ 个': '$1 case(s)',
  '另有 ◇ 个失败用例未列出': '$1 more failed case(s) not listed',
  '◇已排入开发计划，开发启动后最旧优先自动处理；未进入开发中前可「移出计划」退回已接受。': '$1 is planned; development processes the oldest first automatically. Before it starts, "Remove from plan" reverts it to accepted.',
  '◇详情打开中（右侧抽屉正展示此条目）': '$1 detail open (this item is shown in the right drawer)',
  '◇（续跑/重试计入）': '$1 (resumes/retries included)',
  '⚠ 图片加载失败：◇（超过 8MB 或读取异常）': '⚠ Image failed to load: $1 (over 8MB or read error)',
  // BUG-20260912-004：泛化兜底词条 '✓ ◇ 已◇' 移除——其英文模板 '✓ $1 $2' 无 ASCII 锚点，
  // 反向模式会命中纯中文提示并自馈叠字（「已已已…确认完成」）；具体动作标签一律用精确
  // 双向词条（✓ ◇ 已确认完成 / 已接受 / 已移出计划 / 下方两条驳回提示等），
  // 未收录标签按「未命中保持原文」降级原则处理（该源码模板片段见 ALLOWLIST 豁免说明）。
  '✓ ◇ 已接受': '✓ $1 accepted',
  '✓ ◇ 已移出计划': '✓ $1 removed from plan',
  // REQ-20260927-003 退回已计划成功 toast（in-progress → planned，drawerAction 免确认流转）
  '✓ ◇ 已退回已计划': '✓ $1 reverted to planned',
  // REQ-20261204-005 已上报条目直退已接受成功 toast（in-progress → accepted，drawerAction 免确认流转）
  '✓ ◇ 已退回已接受（交回分析）': '✓ $1 returned to accepted (sent back for analysis)',
  '✓ ◇ 已驳回接受（退回待接受）': '✓ $1 rejected acceptance (back to pending)',
  '✓ ◇ 标题与描述已更新': '✓ $1 title & description updated',
  '✓ 任务已创建、提示词已复制，请在对应项目会话粘贴发送（候选 ◇，子代理模式；状态：待启动）': '✓ Task created and prompt copied; paste it into a session of the corresponding project ($1 candidates, subagent mode; status: prepared)',
  '✓ 任务已创建、提示词已复制，请在对应项目会话粘贴发送（候选 ◇；状态：待启动）': '✓ Task created and prompt copied; paste it into a session of the corresponding project ($1 candidates; status: prepared)',
    '✓ 已以新配置启动 ◇（关联原执行 ◇）': '✓ Started $1 with the new config (linked to original run $2)',
    '✓ 已保存 ◇ 的模型设置：将用于后续新执行；当前执行与续跑保持原设置': '✓ Saved model settings for $1: applied to future runs; the current run and its resumes keep the original settings',
  '✓ 已创建 ◇（已接受）': '✓ Created $1 (accepted)',
  '✓ 已创建 ◇（待接受）': '✓ Created $1 (pending)',
  '✓ 已初始化并切换到 ◇（◇）': '✓ Initialized and switched to $1 ($2)',
  // BUG-20261014-002：git 工作流未就绪警示（插值为恢复指引，指引文案随服务端/动作层中文呈现）
  '⚠ Git 工作流未就绪：◇': '⚠ Git workflow not ready: $1',
  '✓ 已删除 ◇': '✓ Deleted $1',
  // REQ-20260923-004：删除同步提交反馈（committed 短号 / skipped 原因 / failed 前缀拼接）
  '✓ 已删除 ◇（提交 ◇）': '✓ Deleted $1 (commit $2)',
  '✓ 已删除 ◇（◇）': '✓ Deleted $1 ($2)',
  '已删除 ◇，但◇': 'Deleted $1, but$2',
  '同步删除 ◇ 个测试文件：': 'Also removed $1 test file(s):',
  '未删除 ◇：◇': 'Not deleted $1: $2',
  // REQ-20261126-005：删除成功且已同步清理关联工作区（同上三种提交反馈 + 无反馈兜底；
  // 键按长度降序匹配，「✓ 已删除 ◇（提交 ◇）」等短键不会截走带清理说明的完整句）
  '✓ 已删除 ◇，已清理关联工作区（提交 ◇）': '✓ Deleted $1, separate workspace removed (commit $2)',
  '✓ 已删除 ◇，已清理关联工作区（◇）': '✓ Deleted $1, separate workspace removed ($2)',
  '已删除 ◇，已清理关联工作区，但◇': 'Deleted $1, separate workspace removed, but $2',
  '✓ 已删除 ◇，已清理关联工作区': '✓ Deleted $1, separate workspace removed',
  // REQ-20261126-005：「无法删除」对话框标题（编号为插值）
  '无法删除 ◇': 'Cannot delete $1',
  // REQ-20261216-013：强制删除危险二次确认框标题（编号为插值）
  '强制删除 ◇？': 'Force delete $1?',
  '✓ 已导入并切换到 ◇（条目与状态保持原样）': '✓ Imported and switched to $1 (items and statuses untouched)',
  '✓ 已按原配置恢复执行：◇': '✓ Resumed with the original config: $1',
  '✓ 已终止完善任务：◇': '✓ Refine task aborted: $1',
  '✓ 已终止开发任务：◇': '✓ Develop task aborted: $1',
  // REQ-20260924-002：AI 总结 / AI 翻译终止成功 toast（notice 为插值）
  '✓ 已终止 AI 总结任务：◇': '✓ AI summary task aborted: $1',
  '✓ 已终止 AI 翻译任务：◇': '✓ AI translation task aborted: $1',
  // REQ-20260923-004 / BUG-20261124-002：确认文案说明会一并删除专属且已提交的测试文件、
  // 有未提交改动时会阻止删除（删除即入库留痕）
  '「◇」仍在待接受阶段；删除将移除整个条目目录（含全部文档），并一并删除归属本条目、专属且已提交的测试文件；测试文件有未提交改动时会阻止删除；看板层面不可恢复，并将同步产生一条 git 提交留痕。': '"$1" is still pending; deleting removes the whole item directory (including all documents) and also removes this item\'s own committed test files; deletion is blocked when test files have uncommitted changes; cannot be undone on the board, and also creates a git commit to record the deletion.',
  '下属 Bug（◇，未完成 ◇）': 'Child bugs ($1, $2 unfinished)',
  '仅待接受条目可改；保存后标题与条目文档首行同步，描述整体替换 README「◇」节。': 'Only pending items can be edited; after saving, the title syncs with the first line of the item document and the description replaces the "$1" section of the README.',
  '仅支持 ◇：◇': 'Supports only $1: $2',
  '任务已创建、提示词已复制，请在对应项目会话粘贴发送（◇，条目 ◇；状态：待启动）': 'Task created and prompt copied; paste it into a session of the corresponding project ($1, item $2; status: prepared)',
  '会话 ◇': 'Session $1',
    '任务设置加载失败：◇': 'Failed to load task settings: $1',
  '保存失败：◇': 'Save failed: $1',
  '保存失败：◇（草稿已保留，可重试）': 'Save failed: $1 (draft kept; you can retry)',
  '全局任务加载失败：◇。正在随轮询自动重试；也可刷新页面重试。': 'Failed to load global tasks: $1. Retrying automatically on each poll; you can also reload the page.',
  '全局执行中（首期全服务并发 1）：等待 ◇': 'Global dispatch running (initial concurrency: 1 per service): waiting for $1',
  '共 ◇': 'Total $1',
  '共 ◇ 条': '$1 in total',
  '共 ◇ 项候选。': '$1 candidates in total.',
  '共 ◇ 项，不存在 ◇ 项，检测失败 ◇ 项。': '$1 in total, $2 missing, $3 failed to check.',
  '共 ◇ 项，不存在 ◇ 项，检测失败 ◇ 项。 未发现不存在的目录。': '$1 in total, $2 missing, $3 failed to check. No missing directories found.',
  '共 ◇◇': 'Total $1$2',
  '共 ◇ · 出局 ◇': 'Total $1 · $2 out',
  '出局 ◇': '$1 out',
  '切换失败：◇': 'Switch failed: $1',
  '创建 ◇': 'Create $1',
  '创建失败：◇': 'Create failed: $1',
  '初始化失败：◇': 'Initialize failed: $1',
  '删除 ◇？': 'Delete $1?',
  '刷新失败，正在重试：◇（已保留上一次数据）': 'Refresh failed, retrying: $1 (previous data kept)',
  '加载更多（◇/◇）': 'Load more ($1/$2)',
  '原始值 ◇': 'Original value $1',
  '原执行（◇，模型 ◇）与记录保留；本操作为本项建立关联的新执行，仍受互斥与会话恢复检查约束，重复点击只产生一次执行。': 'The original run ($1, model $2) and its records are kept; this action starts a new linked run for the item, still subject to the mutex and session-recovery checks. Repeated clicks start only one run.',
  '受阻待处理 ◇': 'Blocked, pending $1',
  '命中 ◇ / 共 ◇（当前筛选可见 ◇）': '$1 hit / $2 total ($3 visible under current filter)',
  '图片无法加载：◇': 'Image failed to load: $1',
  '在◇中搜索': 'Search in $1',
  '复制 ◇ 到剪贴板': 'Copy $1 to clipboard',
  '失败 ◇（◇）': 'Failed $1 ($2)',
  '子代理会话 ◇': 'Subagent session $1',
  // REQ-20260922-004：AI 分析并行在途卡片（概况区）
  '在途子代理 <b>◇</b>/◇': 'Active subagents <b>$1</b>/$2',
  // REQ-20261216-003：在途卡片悬停说明的上限随任务设置生效值插值（原静态「上限 3」词条退役）
  '并行槽位：同时在途上限 ◇，超出时 refine next 返回等待回执提示': 'Parallel slots: at most $1 concurrent subagents; when full, refine next returns a wait-for-receipt notice',
  '开始时间 ◇': 'Started at $1',
  '将写入：◇': 'Will write to: $1',
  '将移出 ◇ 个不存在的目录（仅从列表移出，不删除目录与文档，不停止任务；目录恢复后可重新导入）：◇': 'Will remove $1 missing directorie(s) from the list (directories and documents are not deleted; tasks are not stopped; they can be re-imported once restored): $2',
  '已切换模型：原强度 ◇ 不被 ◇ 支持，请重新选择（支持：◇）': 'Model switched: the previous effort $1 is not supported by $2; pick again (supported: $3)',
  '已切换：◇': 'Switched: $1',
  '已加载 ◇ 字符（增量读取，不整载全量）': '$1 characters loaded (incremental; full content is not loaded at once)',
  '已在列表中，已切换到 ◇': 'Already in the list; switched to $1',
  '已复制 ◇': 'Copied $1',
  '3. commit message 须包含：条目单号（如 ◇）、本轮用户问题摘要、本轮回答（改动）摘要。': '3. The commit message must include the item ID (e.g. $1), a summary of the user question in this turn, and a summary of the answer (changes) in this turn.',
  '✓ 已复制提示词并请求打开 ◇（◇）：请在新建会话中粘贴发送': '✓ Prompt copied and requested opening $1 ($2): paste and send it in the new session',
  '复制失败：已请求打开 ◇（◇），请回任务面板点「重新复制」后再粘贴': 'Copy failed: requested opening $1 ($2); use "Recopy" in the task panel, then paste',
  '提示词获取失败（◇）：已请求打开 ◇，请回任务面板点「重新复制」后再粘贴': 'Failed to fetch the prompt ($1): requested opening $2; use "Recopy" in the task panel, then paste',
  '当前面板暂无任务提示词，请先创建任务；已请求打开 ◇（◇），可稍后从提示词分区「重新复制」': 'No dispatch prompt in this panel yet — create a task first; requested opening $1 ($2). You can use "Recopy" in the prompt section later',
  '已用时 ◇': 'Elapsed $1',
  '已移出 ◇（目录与文档保留，可重新导入）': 'Removed $1 (directory and documents kept; can be re-imported)',
  '已移出 ◇：仅从列表移出，目录与文档保留': 'Removed $1: list entry only; directory and documents are kept',
  '已计划队列（最旧优先）：◇——运行中新置计划的条目自动进入队列。启动 = 创建任务并复制调度提示词（复制成功 ≠ 执行中，登记运行后才算执行中）；提示词通用，可在任意一种 Agent 会话粘贴执行。': 'Planned queue (oldest first): $1 — items planned while running join automatically. Start = create the task and copy the dispatch prompt (copied ≠ running; it counts as running only after the run is registered). The prompt is agent-agnostic and can run in any Agent session.',
  '自动复制当前面板最新主调度提示词后打开 Codex 新会话（◇）：深链不传提示词，不会自动发送，请粘贴发送': 'Copy this panel\'s latest dispatch prompt automatically, then open a new Codex session at $1: the deep link carries no prompt and never auto-sends — paste and send it yourself',
  '自动复制当前面板最新主调度提示词后打开 Zcode（◇）：深链只打开工作区，会话需手动新建并粘贴提示词': 'Copy this panel\'s latest dispatch prompt automatically, then open Zcode at $1: the deep link only opens the workspace; create the session manually and paste the prompt',
  // BUG-20260913-005：版本回填弹窗「去新建 XX 会话」（先复制本弹窗版本提示词后跳深链，口径同任务面板）
  '✓ 已复制提示词并请求打开 ◇（◇）：请在新建会话中粘贴发送；回答仍粘贴回本弹窗': '✓ Prompt copied and requested opening $1 ($2): paste and send it in the new session; paste the answer back into this modal',
  '复制失败：已请求打开 ◇（◇），请点弹窗内「复制提示词」手动复制后再粘贴；回答仍粘贴回本弹窗': 'Copy failed: requested opening $1 ($2); use "Copy prompt" in this modal to copy manually, then paste; the answer goes back into this modal',
  '自动复制本弹窗版本提示词后打开 Zcode（◇）：深链只打开工作区，会话需手动新建并粘贴提示词': 'Copy this modal\'s version prompt automatically, then open Zcode at $1: the deep link only opens the workspace; create the session manually and paste the prompt',
  '自动复制本弹窗版本提示词后打开 Codex 新会话（◇）：深链不传提示词，不会自动发送，请粘贴发送': 'Copy this modal\'s version prompt automatically, then open a new Codex session at $1: the deep link carries no prompt and never auto-sends — paste and send it yourself',
  '当前弹窗暂无版本提示词；已请求打开 ◇（◇）': 'No version prompt in this modal; requested opening $1 ($2)',
  '待处理 ◇': '$1 pending',
  '待处理队列◇': 'Pending queue$1',
  '成功 ◇ 项，跳过 ◇ 项，失败 ◇ 项。': '$1 succeeded, $2 skipped, $3 failed.',
  '截图 ◇ 无法加载（文件可能被移动、删除或超过 8MB 上限）': 'Screenshot $1 failed to load (file may have been moved or deleted, or exceeds the 8MB limit)',
  '截图 ◇MB 超过 8MB 上限（◇）': 'Screenshot is $1MB, over the 8MB limit ($2)',
  '截图最多 ◇ 张，已达上限': 'Up to $1 screenshots; limit reached',
  '执行 Agent ◇（子代理模式）': 'Run Agent $1 (subagent mode)',
  '执行器已暂停：◇': 'Executor paused: $1',
  '执行记录◇': 'Run records$1',
  '执行详情 · ◇': 'Run detail · $1',
    '批量移出失败：◇': 'Batch removal failed: $1',
  '批量移出完成：成功 ◇，跳过 ◇，失败 ◇': 'Batch removal done: $1 succeeded, $2 skipped, $3 failed',
  '接受完成：成功 ◇ 条，失败 ◇ 条': 'Acceptance done: $1 succeeded, $2 failed',
  '推断为◇': 'inferred as $1',
  '搜索失败：◇': 'Search failed: $1',
  '撤销失败：◇': 'Undo failed: $1',
  '放大查看 ◇': 'View $1 enlarged',
  '文件 ◇': 'File $1',
  '文档 ◇': 'Document $1',
  '文档：◇': 'Document: $1',
  '无法解析继承值（缺失：◇）。已阻止依赖该配置的新派发；可刷新配置或改为显式选择，不猜测默认模型。': 'Cannot resolve inherited values (missing: $1). New dispatches depending on this config are blocked; refresh the config or choose explicitly — the default model is never guessed.',
  '未完成 ◇': '$1 unfinished',
  '未新建完善任务：已有未结束的完善任务（幂等返回）◇': 'No new refine task: an unfinished one already exists (idempotent return)$1',
  '未新建任务：当前任务尚未结束◇': 'No new task: the current task has not finished$1',
  // BUG-20261206-002：一轮未结束被拒后追加的拷贝结果（◇ = 服务端被拒绝原因）。成功说已复制；
  // 失败如实区分「复制失败」/「提示词获取失败」并指引手动复制的位置。
  '◇，已复制本轮提示词：请在当前项目的 Agent 会话粘贴发送，继续本轮': '$1, and this round\'s prompt has been copied: paste it into an Agent session of this project to continue this round',
  '◇；复制失败，请到「任务」页 AI 开发面板点「复制调度提示词」手动复制': '$1; copy failed, please go to the AI development panel on the Tasks page and click "Copy dispatch prompt" to copy manually',
  '◇；提示词获取失败，请到「任务」页 AI 开发面板点「复制调度提示词」手动复制': '$1; failed to get the prompt, please go to the AI development panel on the Tasks page and click "Copy dispatch prompt" to copy manually',
  '◇；复制失败，请点「复制调度提示词」手动复制': '$1; copy failed, please click "Copy dispatch prompt" to copy manually',
  '◇；提示词获取失败，请点「复制调度提示词」手动复制': '$1; failed to get the prompt, please click "Copy dispatch prompt" to copy manually',
  '未自动转入计划（条目当前为 ◇）': 'Not auto-planned (item is currently $1)',
      '最近 ◇ 条 / 共 ◇ 条': 'Latest $1 / $2 in total',
  '本轮处理记录◇': 'Records of this round$1',
  '状态已变化（当前 ◇），不再需要本批完善': 'Status changed (now $1); no longer needs this refine round',
  '状态已变化（当前 ◇…': 'Status changed (now $1…',
  '条目 ◇': 'Item $1',
  '模型目录加载失败：◇。可手动输入模型 ID（标注尚未验证）。': 'Failed to load the model catalog: $1. You can still type a model ID (marked unverified).',
      '模型验证◇：◇◇◇': 'Model verification$1: $2$3$4',
  '正在接受 0 / ◇…': 'Accepting 0 / $1…',
  '正在接受 ◇ / ◇…': 'Accepting $1 / $2…',
  '正在移入计划 0 / ◇…': 'Planning 0 / $1…',
  '正在移入计划 ◇ / ◇…': 'Planning $1 / $2…',
  '正在移出计划 0 / ◇…': 'Unplanning 0 / $1…',
  '正在移出计划 ◇ / ◇…': 'Unplanning $1 / $2…',
  '正在驳回待接受 0 / ◇…': 'Rejecting 0 / $1…',
  '正在驳回待接受 ◇ / ◇…': 'Rejecting $1 / $2…',
  '检测失败◇': 'Check failed$1',
  '检测失败：◇——不使用旧结果，请重新检测。': 'Check failed: $1 — stale results are not used; check again.',
  '检测失败：◇（批量移出不可用，请重新检测）': 'Check failed: $1 (batch removal unavailable; check again)',
  '目录 ◇ 个模型（CLI 只读能力，◇）；账户可用性以真实验证与实际运行为准。': 'Catalog of $1 models (CLI read-only capability, $2); account availability is only proven by real verification and actual runs.',
  '目标：◇ 新执行 · 模型 ◇ / 强度 ◇': 'Target: $1 new run(s) · model $2 / effort $3',
    '确定「◇」 ◇？': 'Confirm "$1" $2?',
  '移入计划完成：成功 ◇ 条，失败 ◇ 条': 'Planning done: $1 succeeded, $2 failed',
  '移出 ◇？◇仅从列表移出，目录及需求、Bug 文档保留；之后可重新导入。': 'Remove $1? $2 Only the list entry is removed; the directory and requirement/bug documents are kept and can be re-imported.',
  '移出失败：◇': 'Remove failed: $1',
  '移出所有不存在目录（◇）': 'Remove all missing directories ($1)',
  '移出计划完成：成功 ◇ 条，失败 ◇ 条': 'Unplanning done: $1 succeeded, $2 failed',
  '第 ◇ 次': 'Attempt #$1',
  '第 ◇ 行': 'Line $1',
  '第 ◇–◇ 行': 'Lines $1–$2',
  '等 ◇ 项': 'and $1 more',
  '简报类型字段缺失或未知（◇），已按账本标识前缀◇。常驻看板服务的路由在启动时固化而静态前端实时读盘，服务进程可能旧于前端：请重启看板服务（atb serve / npm run app）后刷新；若重启后仍出现请在看板登记 Bug 反馈': 'The kind field is missing or unknown ($1); the ledger-ID prefix was used$2. The resident board service fixes its routes at startup while the static frontend reads from disk live, so the service process may be older than the frontend: restart the board service (atb serve / npm run app) and reload; if it persists, file a bug on the board',
  '编辑 ◇': 'Edit $1',
  '自动转入计划失败（◇◇）：请人工移入计划': 'Auto-planning failed ($1$2): plan the item manually',
  '读取 ◇ 失败，请重试': 'Failed to read $1; retry',
  '读取失败：◇（随下轮轮询自动重试）': 'Read failed: $1 (auto-retried on the next poll)',
  '读取描述失败：◇': 'Failed to read description: $1',
  '读取目录失败：◇': 'Failed to read directory: $1',
  '跳过 ◇（◇）': 'Skipped $1 ($2)',
  '配置层：◇ · 解析时间 ◇': 'Config layers: $1 · resolved at $2',
  '该模型支持：◇◇': 'This model supports: $1$2',
  '需求 / Bug / 文档命中 ◇ · 在需求查看': 'Requirements / bugs / docs hit $1 · view in Requirements',
  '解析失败：◇': 'Resolve failed: $1',
  // BUG-20260920-001：整页「设置加载失败」随整页替换逻辑移除，改局部「派发设置加载失败」
  '派发设置加载失败：◇': 'Failed to load dispatch settings: $1',
  '项目被占用：◇（核对后自动继续）': 'Project busy: $1 (continues automatically after review)',
  '驳回待接受完成：成功 ◇ 条，失败 ◇ 条': 'Reject-to-pending done: $1 succeeded, $2 failed',
  '验证失败 · ◇◇': 'Verification failed · $1$2',
  '验证通过 · ◇◇': 'Verification passed · $1$2',
  '（◇ 条被搜索过滤）': '($1 items hidden by search)',
  '（仅列前 ◇ 项，共 ◇ 项）': '(top $1 of $2 shown)',
  '（另 ◇ 条已进入开发中，不能移出计划）': '(another $1 item(s) already in development and cannot be unplanned)',
  '（目录位于 git 仓库内，数据写入仓库根；输入：◇）': '(directory is inside a git repo; data goes to the repo root; input: $1)',
  '（默认 ◇）': '(default $1)',
  '◇ · 双击查看大图': '$1 · double-click to enlarge',
  '◇下的条目': 'Items under $1',
  '删除 ◇': 'Delete $1',
  '复制单号 ◇': 'Copy ID $1',
  // BUG-20260912-003：提交号 5 位短号直显、双击复制完整值——新增悬停提示与成功 toast 词条；
  // 旧「已提交」徽标、「◇ 个提交号」折叠 summary、「复制提交号 ◇」按钮 aria 词条随 UI 移除清理
  '完整提交号：◇（双击复制完整值）': 'Full commit hash: $1 (double-click to copy)',
  '✓ 已复制完整提交号 ◇…': '✓ Copied full commit hash $1…',
  '提交状态查询失败：◇。点击重试；已加载的成功记录保留。': 'Commit status query failed: $1. Click to retry; loaded success records are kept.',
  '查看条目 ◇': 'View item $1',
  '点击进入该项目任务模块（◇）': 'Open this project\'s task module ($1)',
  '任务已创建、提示词已复制，请在对应项目会话粘贴发送（条目 ◇；状态：待启动）': 'Task created and prompt copied; paste it into a session of the corresponding project (item $1; status: prepared)',
  '移除 ◇': 'Remove $1',
  '编辑 ◇ 标题与描述': 'Edit $1 title & description',
  '选择 ◇': 'Select $1',
  '查看大图 ◇': 'View image $1',
  '导入失败：◇': 'Import failed: $1',
  '旧结果（「◇」）': 'Previous result ("$1")',
  // REQ-20261207-002 搜索结果面板：关键词回显行（关键词为数据不翻、模块范围走静态词条）、命中总数与版本 / 任务分组计数
  '「◇」 · ◇': '$1 · $2',
  '共 ◇ 条命中': '$1 hit(s) in total',
  '版本 ◇': 'Version hits $1',
  '队列 ◇': 'Queue hits $1',
  '记录 ◇': 'Record hits $1',
  '活动 ◇': 'Active $1',
  // REQ-20260920-004 命令模块（动态拼接：清单读取 / 下发 / 必填校验 / 输出状态行；
  // 服务端 /api/cli/* 的错误文案同口径收录，渲染进 DOM 时由翻译层接住）
  '命令清单读取失败：◇': 'Failed to load the command catalog: $1',
  '下发失败：◇': 'Dispatch failed: $1',
  '下发失败：HTTP ◇': 'Dispatch failed: HTTP $1',
  '已下发：◇': 'Dispatched: $1',
  '必填项缺失：◇': 'Missing required: $1',
  '· 耗时 ◇': '· in $1',
  '· 退出码 ◇': '· exit code $1',
  '· 信号 ◇': '· signal $1',
  '未注册命令：◇（白名单仅接受命令清单内命令）': 'Unregistered command: $1 (the whitelist accepts cataloged commands only)',
  '命令 ◇ 不提供界面下发（本机终端操作），请在终端执行': 'Command $1 is not dispatched from the web UI (local terminal operation) — run it in a terminal',
  '缺少必填位置参数：◇': 'Missing required positional arguments: $1',
  '缺少必填选项 ◇（◇）': 'Missing required option $1 ($2)',
  '该项目已有命令在执行中（◇），完成后才能再次下发': 'A command is already running for this project ($1); dispatch again after it finishes',
  // REQ-20260929-004 Apple 系应用内测（TestFlight）与上架（ASC）：内测页签 / 上架区域 /
  // 设置「上架目标」分区的动态拼接句（错误反馈、完成时点、状态徽标说明、检查项说明等）
  '上架目标读取失败：◇': 'Failed to load the release target: $1',
  // REQ-20261210-009 代创建需求条目：成功反馈（含单号）、失败反馈（含服务端原因）、
  // 状态区成功提示（含单号）
  '已创建需求条目 ◇，接受后进入看板流程。': 'Requirement item $1 created; it enters the board workflow once accepted.',
  '创建失败：◇': 'Creation failed: $1',
  '已创建需求条目 ◇': 'Requirement item $1 created',
  '内测记录读取失败：◇': 'Failed to load the beta record: $1',
  '内测完成确认（◇）': 'Beta completion confirmation ($1)',
  '完成于 ◇（本地时间）': 'Finished at $1 (local time)',
  '当前 ASC 状态：◇': 'Current ASC status: $1',
  '✕ 同步失败：◇（可重试）': '✕ Sync failed: $1 (retryable)',
  '✕ 内测推送启动失败：◇': '✕ Failed to start the beta push: $1',
  '✕ 内测完成失败：◇': '✕ Failed to finish the beta task: $1',
  '✕ 上架自动化执行失败：◇': '✕ Store setup automation failed: $1',
  '△ 上架自动化完成：◇ 项失败（可「重试失败项」）': '△ Store setup finished: $1 item(s) failed (use "Retry failed items")',
  '同步失败：◇': 'Sync failed: $1',
  // REQ-20260930-002 签名能力预检 / 一键修复动态拼接句（弹窗标题、修复结果反馈）
  '一键修复确认（◇）': 'One-click fix confirmation ($1)',
  '✓ 一键修复完成：◇': '✓ One-click fix finished: $1',
  '✕ 一键修复失败：◇': '✕ One-click fix failed: $1',
  '上次修复：◇': 'Last fix: $1',
  // REQ-20260930-003 内测任务流程收敛：下一步指引（◇ = 构建号）。BUG-20260930-008：
  // What's New 同步来源 / 失败反馈词条随界面展示区删除（自动同步不再上界面）。
  // BUG-20260930-009：同步异常态恢复可见（常态仍不上界面）——失败提示 + 自动重试进度 +
  // 手动重试反馈 toast（◇ = 错误 / 次数等数据，不译）。
  '▶ 下一步：到 TestFlight 把构建 ◇ 加入相应测试组': '▶ Next step: add build $1 to a test group in TestFlight',
  "✕ What's New 自动同步未完成：◇": "✕ What's New auto-sync did not finish: $1",
  "△ What's New 自动同步重试中（第 ◇/◇ 次）：上次失败：◇": "△ What's New auto-sync retrying (attempt $1/$2): last failure: $3",
  "△ What's New 未写入：◇": "△ What's New was not written: $1",
  "✕ What's New 重试未成功：◇（可稍后重试）": "✕ What's New retry did not succeed: $1 (retry later)",
  "✕ What's New 重试请求失败：◇": "✕ What's New retry request failed: $1",
  // REQ-20260930-004 内测任务重新上传：二次确认弹窗（标题 / 预览与影响说明 / 失败 toast）。
  '重新上传新构建确认（◇）': 'Re-upload confirmation ($1)',
  '将重新构建并生成新构建号（预览 ◇，以实际执行时自动生成为准，必不同于当前 ◇）；构建耗时数分钟，期间阶段进度将回退重走。': 'A fresh build will start and generate a new build number (preview $1; the actual number is auto-generated at run time and always differs from the current $2); building takes a few minutes and the stage progress will rewind and re-run.',
  '版本号保持版本计划值不变（◇）；旧构建在 ASC 后台保留，构建历史会留痕。': 'The version number stays at the version-plan value ($1); the old build is kept in ASC and remains in the build history.',
  '✕ 重新上传启动失败：◇': '✕ Failed to start the re-upload: $1',
  // REQ-20261030-001 定时任务：带数字 / 名称 / 路径 / 时间的拼接句（◇ = 插值占位，$1..$n 取值）
  // REQ-20261214-003 创建定时任务的「脚本设置」提示区：缺失行（脚本名（用途）：将写入 命令）、
  // 写入成功后的一次性提交提醒、确认失败的错误行（reason 为服务端可读文案，含系统错误码）
  '◇（◇）：将写入 ◇': '$1 ($2): will write $3',
  '已在 package.json 中添加 ◇ 脚本，请检查并提交该文件': 'Added $1 to package.json; please review and commit the file.',
  '脚本设置失败：◇': 'Script setup failed: $1',
  '项目 ◇': 'Project $1',
  '定时测试运行中：◇（◇ 开始）——领取暂缓，跑完后自动继续。状态：等待定时测试结束（跑完后自动继续领取）。': 'Scheduled test running: $1 (started $2) — claiming is paused and will resume automatically when it finishes. Status: waiting for the scheduled test to finish (claiming resumes automatically afterwards).',
  '定时任务加载中…': 'Loading scheduled tasks…',
  '运行中：◇（◇ 开始）。': 'Running: $1 (started $2).',
  '到点未启动◇ · 在途：◇ · 下次尝试 ◇（UTC ◇）': 'Missed its trigger$1 · in-flight: $2 · next attempt $3 (UTC $4)',
  '◇ 到点时被在途任务挡住，这次没有启动：◇；下次尝试 ◇（UTC ◇）': '$1 the trigger was blocked by in-flight work, so this run did not start: $2; next attempt $3 (UTC $4)',
  '最近一次 ◇：◇': 'Last run $1: $2',
  '◇ 通过 / ◇ 失败': '$1 passed / $2 failed',
  '已排除 ◇ 条': '$1 excluded',
  '已排除 ◇ 条未开发条目的预期红灯': '$1 expected red lights of not-yet-developed items excluded',
  '耗时 ◇': 'Duration $1',
  '关联 Bug ◇ 条：◇': '$1 related bug(s): $2',
  // REQ-20261207-001 追加失败记录后自动退回受阻 / 失败的原因行（查看输出明细与复制文本共用；
  // ◇ = 原因全文，含 Bug 单号，属账本数据不翻译）
  '自动退回未完成：◇': 'Auto-return incomplete: $1',
  'lint 失败：◇，测试未运行': 'lint failed: $1; tests were not run',
  '触发 ◇ · 耗时 ◇': 'Triggered $1 · duration $2',
  '读取失败：◇（随轮询自动重试）': 'Read failed: $1 (auto-retries with polling)',
  '启停：◇': 'Toggle: $1',
  '立即运行：◇': 'Run now: $1',
  '无法立即运行：◇。请稍后重试。': 'Could not run now: $1. Try again later.',
  '定时测试运行中：◇': 'Scheduled test running: $1',
  '定时任务不存在：◇': 'Scheduled task not found: $1',
  // BUG-20261212-006：页签读取失败提示（◇ = 服务端原因，属数据不翻译）
  '定时任务读取失败：◇（随自动刷新重试，也可重新进入页签后重试）': 'Failed to load scheduled tasks: $1 (retried on auto refresh; you can also re-enter the tab to retry)',
  '手动触发 · 最近一次 ◇：◇': 'Manual run · Last run $1: $2',
  '确认删除定时任务「◇」？': 'Delete scheduled task "$1"?',
  '删除后不再触发；已产生的运行记录保留在账本里。': 'It will never trigger again; existing run records stay in the ledger.',
  '终止后本次运行记为「已人工终止」（◇），等待中的新任务即可开始。': 'After aborting, this run is recorded as "manually aborted" ($1) and waiting tasks can start right away.',
  '复制 ◇ 这次运行的结果与输出': 'Copy result & output of the run at $1',
  // REQ-20261204-002 任务模块运行结果区：带数字 / 名称 / 服务端原因的句子（◇ = 插值占位）。
  // 「关联 Bug ◇ 条：」是编号链接行的计数短语，编号本身是账本数据不翻译；读屏名称、历史按钮
  // 可访问名固定带数字，展开与否用 aria-expanded 表示
  '运行结果：◇': 'Run results: $1',
  '历史运行（◇ 轮）': 'Run history ($1)',
  '输出加载中…': 'Loading output…',
  '运行明细读取失败：◇': 'Failed to load run details: $1',
  '保留失败用例 ◇ 条': 'Retained failures: $1 case(s)',
  '关联 Bug ◇ 条：': '$1 related bug(s): ',
  '触发 ◇': 'Triggered $1',
  // REQ-20261204-001 定时测试运行进度：开始行与阶段行的已用 / 耗时、失败重跑进度（◇ = 插值占位，
  // 时刻与数字；「不足 1 秒」「未记录」是静态词条、由占位翻译兜底）。词典按键长降序编译，
  // 长模板（分秒 / 时分 / 不足 1 秒）先于短模板（秒）匹配，避免「43 分 12 秒」被「◇ 秒」截半
  '开始 ◇ · 已用 ◇ 小时 ◇ 分': 'Started $1 · Elapsed $2h $3m',
  '开始 ◇ · 已用 ◇ 分 ◇ 秒': 'Started $1 · Elapsed $2m $3s',
  '开始 ◇ · 已用 ◇ 秒': 'Started $1 · Elapsed $2s',
  '开始 ◇ · 已用 不足 1 秒': 'Started $1 · Elapsed under 1s',
  '已用 ◇ 小时 ◇ 分': 'Elapsed $1h $2m',
  '已用 ◇ 分 ◇ 秒': 'Elapsed $1m $2s',
  '已用 ◇ 秒': 'Elapsed $1s',
  '已用 不足 1 秒': 'Elapsed under 1s',
  '◇ 小时 ◇ 分': '$1h $2m',
  '◇ 分 ◇ 秒': '$1m $2s',
  '◇ 秒': '$1s',
  '第 ◇ 轮 · 第 ◇ / ◇ 个文件': 'Round $1 · file $2 of $3',
  // REQ-20261203-003 分支覆盖率与用例耗时统计：带数字的拼接句（◇ = 插值占位，$1..$n 取值）
  '分支覆盖率 ◇%（暂无比较基准）': 'Branch coverage $1% (no comparable baseline yet)',
  '分支覆盖率 ◇%（基准 ◇%，未下降）': 'Branch coverage $1% (baseline $2%, not dropped)',
  '分支覆盖率 ◇%，较基准 ◇% 下降 ◇%，告警': 'Branch coverage $1%, down $3% from baseline $2%, alert',
  // REQ-20261213-006 SPEC-04 行覆盖率行：句式与分支覆盖率一致，界面词条中英文同步
  '行覆盖率 ◇%（暂无比较基准）': 'Line coverage $1% (no comparable baseline yet)',
  '行覆盖率 ◇%（基准 ◇%，未下降）': 'Line coverage $1% (baseline $2%, not dropped)',
  '行覆盖率 ◇%，较基准 ◇% 下降 ◇%，告警': 'Line coverage $1%, down $3% from baseline $2%, alert',
  // REQ-20261211-004 用例耗时例外：首行改「超过上限」口径（N 只计真正告警条数）、例外标注、
  // 合理例外说明 / 明细、清单入口与登记弹窗预填说明（带数字 / 耗时 / 原因的拼接句）
  '用例耗时告警：◇ 条用例超过上限': 'Slow-case alert: $1 case(s) over the limit',
  '◇ · ◇ms': '$1 · $2ms',
  '◇ · ◇ms（上限 ◇ 秒）': '$1 · $2ms (limit $3s)',
  '（已登记例外，上限 ◇ 秒）': ' (registered exception, limit $1s)',
  '另有 ◇ 条已登记例外在合理耗时内': '$1 registered exception(s) within their limits',
  '查看全部例外（◇ 条）': 'View all exceptions ($1)',
  '用例耗时例外（◇ 条）': 'Slow-case exceptions ($1)',
  '预填：本次耗时 ◇ 秒 + 3 秒，须大于 2 秒': 'Prefilled: this run $1s + 3s, must be greater than 2s',
  '清单已保存，Git 留痕未完成：◇': 'Saved, but Git tracing failed: $1',
  '上限 ◇ 秒 · 登记时间 ◇': 'Limit $1s · registered at $2',
  // REQ-20261127-001 变异测试：带数字 / 名称 / 路径的拼接句（◇ = 插值占位，$1..$n 取值）
  '变异测试：核验 ◇ 条 · 断言失败 ◇ 条（没问题）': 'Mutation checks: $1 verified · $2 assertion failed (no problem)',
  '断言成功 ◇ 条（有问题）': '$1 passed (suspect)',
  '不稳定 ◇ 条': '$1 unstable',
  '未真正执行 ◇ 条': '$1 not actually run',
  '变异测试未完成：◇': 'Mutation phase did not finish: $1',
  '基线：◇': 'Baseline: $1',
  '- 所属条目：◇ · 测试文件：◇ · 用例名：◇ · Bug：◇': '- item $1 · file $2 · case: $3 · bug: $4',
  '- 所属条目：◇ · 测试文件：◇ · 用例名：◇': '- item $1 · file $2 · case: $3',
  '- 所属条目：◇ · 测试文件：◇ · 原因：◇ · Bug：◇': '- item $1 · file $2 · reason: $3 · bug: $4',
  '- 所属条目：◇ · 测试文件：◇ · 原因：◇': '- item $1 · file $2 · reason: $3',
  // BUG-20261202-036 逐用例结论行（比用例名行多「识别键」「结论」两段，排在前面先匹配）
  '- 所属条目：◇ · 测试文件：◇ · 用例名：◇ · 识别键：◇ · 结论：◇ · Bug：◇': '- item $1 · file $2 · case: $3 · key: $4 · verdict: $5 · bug: $6',
  '- 所属条目：◇ · 测试文件：◇ · 用例名：◇ · 识别键：◇ · 结论：◇': '- item $1 · file $2 · case: $3 · key: $4 · verdict: $5',
  '复制失败，请手动复制（已全选）': 'Copy failed — please copy manually (text pre-selected)',
  '项目：◇': 'Project: $1',
  '任务：◇': 'Task: $1',
  '触发时间：◇': 'Triggered at: $1',
  '结果：◇': 'Result: $1',
  '用例计数：◇ 通过 / ◇ 失败': 'Cases: $1 passed / $2 failed',
  '失败用例：': 'Failed cases:',
  '输出：': 'Output:',
  '（无输出摘要）': '(no output summary)',
  // REQ-20261124-007 基本信息「AI 开发前的用例执行情况」：执行计数拼接句（◇ = 用例数，数字插值）
  '已执行 ◇ 条 · 预期红灯 ◇ 条': '$1 executed · $2 expected red',
  // REQ-20261124-001 筛选栏底部排序图标：读屏名称与悬浮提示（◇ = 五个排序选项名称之一，
  // 选项名已有精确词条；反向往返由下一次看板渲染重设中文键兜底）
  '排序：◇': 'Sort: $1',
  // REQ-20261126-002 反馈渠道的动态拼接句：目标项目条（◇ = 目标项目根路径）、成功 toast
  //（◇ = 新单号）、日志写入失败的整单拒绝文案（◇ = 底层失败原因，面板错误行展示）
  '提交目标：agent-team-board（◇）': 'Submit target: agent-team-board ($1)',
  '已反馈到 agent-team-board：◇': 'Feedback sent to agent-team-board: $1',
  '反馈提交失败：日志附件写入未完成（◇），本次反馈未创建条目，请重试': 'Feedback failed: the log attachment was not written ($1); no item was created, please retry',
  // REQ-20261210-002 取消合入：弹窗说明（◇ = 原条目编号）与成功 toast（◇ = 回退单 / 复制单编号）
  '确认后将创建两个待接受需求单：一个回退 ◇ 合回 dev 的全部提交，一个复制原条目内容用于重新登记。': 'Confirming will create two submitted requirements: one to revert all commits $1 merged into dev, and one copying the original item\'s content for re-registration.',
  '✓ 已创建回退单 ◇ 与复制单 ◇（均为待接受需求单）': '✓ Created revert item $1 and copy item $2 (both submitted requirements)',
  // REQ-20261210-012 取消发布：弹窗标题（◇ = 原条目编号）、弹窗说明（◇ = 原条目编号）与成功 toast
  //（◇ = 原条目编号 / 回退单 / 复制单编号）
  '取消发布 · ◇': 'Cancel publish · $1',
  '确认后将创建两个待接受需求单：一个回退 ◇ 已发布的全部提交，一个复制原条目内容用于重新登记。': 'Confirming will create two submitted requirements: one to revert all commits $1 published, and one copying the original item\'s content for re-registration.',
  '✓ ◇ 已发起取消发布：回退需求 ◇、复制需求 ◇': '✓ $1 publish cancelled: revert requirement $2, copy requirement $3',
  // REQ-20261211-007 需求特性开关：创建成功 toast（◇ = 新单编号）、提示区读取失败前缀
  //（◇ = 服务端 / 解析失败原因）与提示行的对应需求条目拼接句（◇ = 对应需求条目编号 / 加入日期；
  // 行内原始需求编号与标题是用户数据不翻译，单独成文本节点）
  '✓ 已创建特性开关需求单 ◇': '✓ Created feature flag requirement $1',
  '✓ 已创建去掉开关需求单 ◇': '✓ Created flag removal requirement $1',
  '特性开关清单读取失败：◇': 'Failed to load the feature flag list: $1',
  '（对应需求条目 ◇ · 加入 ◇）': '(flag item $1 · added $2)',
  // REQ-20261210-013 定时发布：提醒提示框的计划行（◇ = 计划编号 / 计划名称）与设置面板
  // 读取失败前缀（◇ = 服务端 / 网络失败原因，既有失败前缀词条口径）
  '计划 ◇ · ◇': 'Plan $1 · $2',
  '定时发布设置读取失败：◇': 'Failed to load scheduled release settings: $1',
  // REQ-20261216-018 清单对比手动补充：补充标记悬停文案（◇ = 所属分类，取既有分组标题词条）、
  // 服务端补充校验报错（◇ = 用户填写 / 指定的路径与分类原文）与移出失败 toast 前缀
  '手动添加 · ◇': 'Manually added · $1',
  '只能填仓库根相对路径：◇': 'Repo-root relative paths only: $1',
  '分类不合法：◇': 'Invalid category: $1',
  '✕ 移出失败：◇': '✕ Failed to remove: $1',
  // REQ-20261218-017 清单对比按目录批量添加：预览计数整句（◇ = 目录与文件个数）与目录
  // 校验 / 手填看板路径的报错（◇ = 用户填写的目录或路径原文；看板目录报错同时用于补充声明）
  '目录「◇」共 ◇ 个文件（确认后写入所选分类）：': 'Folder "$1": $2 files (written to the chosen category on confirm):',
  '看板条目目录（agent-team-board/data）不进入发布清单，请选择其他目录：◇': 'Board entry folders (agent-team-board/data) are excluded from the manifest; choose another folder: $1',
  '只能填仓库相对路径（不含 .. 或绝对路径）：◇': 'Repo-relative paths only (no ".." or absolute paths): $1',
  '目录不存在：◇（请核对仓库根下是否有该目录后重试）': 'Folder not found: $1 (check it exists under the repo root and retry)',
};

// ---------- 豁免清单（不翻译的源码中文片段：键 = 片段，值 = 豁免原因） ----------
const ALLOWLIST = {
  '## 描述': 'markdown 章节定位逻辑键（编辑面板提取/替换 README 节），非界面展示文案',
  '## 现象': 'markdown 章节定位逻辑键（Bug README 节），非界面展示文案',
  'Switch to English · 当前：中文': '语言按钮初始悬浮提示本身即双语；运行时由 applyLang 直接改写，无需词典',
  // BUG-20260912-004：app.js「✓ ${id} 已${label}」toast 模板的源码形态，键值随 label 动态实例化，
  // 不作为词典键直译。具体标签均有精确 EN_DYNAMIC 词条（已确认完成 / 已接受 / 已移出计划 /
  // 已驳回接受（退回待接受））；原泛化兜底键 '✓ ◇ 已◇' 因反向模式
  // 无英文锚点会自匹配中文提示叠字而移除，新增未收录标签按「未命中保持原文」降级。
  '✓ ◇ 已◇': 'toast 动态模板源码形态（label 动态），具体标签各有精确词条；泛化兜底键因反向自匹配叠字移除',
  // BUG-20260924-001：app.js 判定迁移失败是否为真实冲突的后端错误标记（lib/migrate-layout.mjs
  // 抛出 AtbError 的前缀），非界面展示文案；展示层词条见 EN_DYNAMIC「失败：◇（真实冲突：…）」
  '迁移冲突：': '后端迁移冲突错误标记（startsWith 判定用逻辑键），非界面展示文案',
};

// ---------- 运行时 ----------
const STORAGE_KEY = 'atb.lang';
const TRANSLATABLE_ATTRS = ['title', 'placeholder', 'aria-label', 'aria-placeholder'];
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE']);

let lang = 'zh';
let langFrom = 'auto';
// REQ-20261216-010：标签页标题项目名段（当前选中项目的短名，随当前项目同步，见 f_applyTitleProject）。
// BUG-20261217-016：标题只显示当前项目名——null = 尚未确定当前项目（启动首帧 / 暂无项目空态 /
// 项目读取失败），标题回退固定全名「Agent Team Board」；beta 字样随 REQ-20261210-007 机制整体
// 退出标题，不再有 beta 开关状态（健康结论只管页内徽标，不影响标题）。
let titleProject = null;

function f_storage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

function f_detect(nav) {
  const n = nav || (typeof navigator !== 'undefined' ? navigator : null);
  if (!n) return 'zh';
  const langs = (n.languages && n.languages.length ? n.languages : [n.language]).filter(Boolean);
  return langs.some((l) => /^en[-_]/i.test(l) || /^en$/i.test(l)) ? 'en' : 'zh';
}

function f_initLang(nav) {
  const saved = f_storage()?.getItem(STORAGE_KEY);
  if (saved === 'en' || saved === 'zh') {
    lang = saved;
    langFrom = 'manual';
  } else {
    lang = f_detect(nav);
    langFrom = 'auto';
  }
  return lang;
}

function f_getLang() { return lang; }
function f_langSource() { return langFrom; }

function f_setLang(next) {
  if (next !== 'en' && next !== 'zh') return lang;
  lang = next;
  langFrom = 'manual';
  f_storage()?.setItem(STORAGE_KEY, next);
  return lang;
}

// 动态词典编译：'已选 ◇ 项' → /^已选 (.+?) 项$/（◇ 贪婪度用懒惰组，全文锚定）。
// 键长降序编译：字面量更多的长模板优先，避免 '编辑 ◇' 抢先吞掉 '编辑 ◇ 标题与描述'。
const DYNAMIC_COMPILED = Object.entries(EN_DYNAMIC)
  .sort((a, b) => b[0].length - a[0].length)
  .map(([key, tpl]) => {
    const source = '^' + key.split('◇').map(f_escapeRe).join('(.+?)') + '$';
    return { re: new RegExp(source), tpl };
  });

// 反向词典（en → zh）：切换回中文时把已渲染的英文译回中文，保证双语往返。
// 精确表 = EN 的逆映射；动态表 = 英文模板（$N 占位）→ 锚定正则，替换回中文键
//（◇ 依次替换为 $1、$2…；英文模板不重排捕获组次序，往返拼接结果一致）。
const ZH_EXACT = {};
for (const [k, v] of Object.entries(EN)) ZH_EXACT[v] = k;
// BUG-20261204-005：反向模板必须有足够的字面量锚点——去掉 $N 占位符和空白后剩余字面量不足
// 3 个字符的词条不参与反向往返。否则锚定正则几乎匹配任意文本：'◇ 秒' 的英文模板 '$1s' 编译出
// ^(.+?)s$，中文模式下任何以 s 结尾的界面文本（如文件路径 src/x.test.mjs）被改写成「… 秒」；
// 「◇ 天 / ◇ 小时 / ◇ 小时 ◇ 分 / ◇ 分 ◇ 秒」同属「占位符 + 单字符字面量」退化类。正向
// （zh→en）词典不受影响；时长文案由渲染层按当前语言重新生成，往返缺这一环无实际感知面。
const ZH_PATTERNS = Object.entries(EN_DYNAMIC)
  .filter(([, enTpl]) =>
    enTpl.split(/\$(\d+)/).filter((_, i) => i % 2 === 0).join('').replace(/\s+/g, '').length >= 3)
  .sort((a, b) => b[1].length - a[1].length)
  .map(([zhKey, enTpl]) => {
  const parts = enTpl.split(/\$(\d+)/);
  let source = '^';
  for (let i = 0; i < parts.length; i += 2) {
    source += f_escapeRe(parts[i]);
    if (i + 1 < parts.length) source += '(.+?)';
  }
  source += '$';
  let n = 0;
  const back = zhKey.replace(/◇/g, () => '$' + ++n);
  return { re: new RegExp(source), tpl: back };
});

function f_escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 动态词条的占位符内容：只有整段恰好是静态词典里的一条界面文案时才跟着翻译（如「排序：◇」里的
// 选项名「最新更新」）。标题、路径、单号、服务端消息等数据不在静态词典里，保持原文；不再套用
// 动态词条，避免数据里的片段被当成模板（REQ-20261124-001）。
function f_tSlot(s) {
  const dict = lang === 'en' ? EN : ZH_EXACT;
  return typeof s === 'string' && Object.prototype.hasOwnProperty.call(dict, s) ? dict[s] : s;
}

// 私有：按模板填回占位符，$N 处放已翻译的第 N 个捕获组；模板引用了不存在的组号时保留原写法
function f_fill(tpl, groups) {
  return tpl.replace(/\$(\d+)/g, (m, n) => {
    const idx = Number(n) - 1;
    return idx >= 0 && idx < groups.length ? f_tSlot(groups[idx]) : m;
  });
}

// en 方向翻译（zh→en），不随当前语言切换：静态词典命中优先，其次动态模板。
// f_t 的 en 分支与 zh 还原时的原文对应校验（zhOriginals）共用这一份口径。
function f_tEn(s) {
  if (Object.prototype.hasOwnProperty.call(EN, s)) return EN[s];
  for (const { re, tpl } of DYNAMIC_COMPILED) {
    if (re.test(s)) return s.replace(re, (...args) => f_fill(tpl, args.slice(1, args.length - 2)));
  }
  return s;
}

function f_t(s) {
  if (typeof s !== 'string') return s;
  if (lang === 'en') return f_tEn(s);
  // zh：已是中文的文本不命中英文模式、原样返回；已译成英文的文本译回中文（往返）
  if (Object.prototype.hasOwnProperty.call(ZH_EXACT, s)) return ZH_EXACT[s];
  for (const { re, tpl } of ZH_PATTERNS) {
    if (re.test(s)) return s.replace(re, (...args) => f_fill(tpl, args.slice(1, args.length - 2)));
  }
  return s;
}

// BUG-20261208-001：属性值按行翻译。title 等属性是整值匹配，渲染层无法在属性里拆节点——
// 允许渲染层用换行组织「每行独立整词命中」的缺口清单（逐文件一行，见 actions/build.mjs
// 按钮多行 reason）；单行属性行为不变（不含换行时按行拆分是无操作），zh 还原同口径逐行走。
function f_tMultiLine(s) {
  return s.includes('\n') ? s.split('\n').map((line) => f_t(line)).join('\n') : f_t(s);
}

// BUG-20261205-004：zh→en 改写文本节点时记录的原文。EN 词典存在同值多键（如「待接受」
// 与「等待中」都译为 Pending，共 11 组），反向词典 ZH_EXACT 单值映射分不清语境——切回
// 中文按词典反查会把筛选档「待接受」还原成批量任务语境的「等待中」。原文记在 WeakMap
//（键为文本节点，不污染 DOM，节点随重渲染废弃自动回收），还原时优先取回原文，
// 词典反查只作无记录或记录过期时的兜底。
const zhOriginals = new WeakMap();

// 翻译一棵子树：文本节点全文命中才替换（保留前后空白）；四个属性同口径；
// 跳过 SCRIPT/STYLE/CODE/PRE 与 data-i18n-skip 子树。只用 childNodes 递归，
// 便于测试以假 DOM 驱动。
function f_translateTree(root, skip) {
  if (!root) return;
  if (root.nodeType === 1) {
    const i_el = root;
    if (i_el.getAttribute && i_el.getAttribute('data-i18n-skip') != null) return;
    if (SKIP_TAGS.has(i_el.tagName)) return;
    if (!skip) {
      for (const attr of TRANSLATABLE_ATTRS) {
        const v = i_el.getAttribute && i_el.getAttribute(attr);
        if (typeof v === 'string' && v.trim()) {
          const out = f_tMultiLine(v.trim());
          if (out !== v.trim()) i_el.setAttribute(attr, out);
        }
      }
    }
    for (const child of i_el.childNodes || []) f_translateTree(child, skip);
    return;
  }
  if (root.nodeType === 3) {
    const raw = root.nodeValue || '';
    if (!raw.trim()) return;
    const m = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!m) return;
    if (lang !== 'en') {
      // zh 还原优先走翻译时记录的原文：记录仍能译出当前文本（对应关系未变）才采信，
      // 记录过期（节点文本被动态改写）则落回词典反查（BUG-20261205-004）。
      const zh = zhOriginals.get(root);
      if (typeof zh === 'string' && zh !== m[2] && f_tEn(zh) === m[2]) {
        root.nodeValue = m[1] + zh + m[3];
        zhOriginals.delete(root);
        return;
      }
    }
    let out = f_t(m[2]);
    if (out === m[2] && m[3]) {
      // BUG-20260912-001：词典值尾随空白（如 'Current branch: '）会被此处剥离的
      // 外侧空白吞掉，反向（en→zh）查不中；把空白贴回键里重试一次（往返不留英文残段）。
      const out2 = f_t(m[2] + m[3]);
      if (out2 !== m[2] + m[3]) {
        if (lang === 'en') zhOriginals.set(root, m[2] + m[3]);
        root.nodeValue = m[1] + out2;
        return;
      }
    }
    if (out !== m[2]) {
      if (lang === 'en') zhOriginals.set(root, m[2]); // en 改写成功才记录原文，未命中的数据文本不留记录
      root.nodeValue = m[1] + out + m[3];
    }
  }
}

// ---------- 浏览器侧接线（Node 测试环境自动跳过） ----------
// BUG-20261217-016：标签页标题绘制唯一路径——标题只显示当前项目名（REQ-20261216-010 的
// 「ATB · 」前缀与 REQ-20261210-007 的「 beta」字样整体退出）；未选中项目（启动首帧 / 暂无项目
// 空态 / 项目读取失败）回退固定全名「Agent Team Board」（产品正式全名，不留空——空标题会让
// 浏览器页签显示页面地址，难以辨认页面归属）。项目名与固定全名都不随界面语言翻译、不进词典：
// 语言切换（paintLang）与项目段同步（applyTitleProject）都经它绘制，语言覆写不会洗掉项目名。
function f_paintTitle() {
  if (typeof document === 'undefined') return;
  document.title = titleProject || 'Agent Team Board';
}

// BUG-20261217-016：标签页标题项目名段同步（View 随当前项目派发 atb:title-project 事件的
// detail.project 携带，短名已由 View 按顶栏切换器同源口径取路径末段）。幂等：同值不重绘；
// null / 空值统一归 null（未选中项目标题回退固定全名「Agent Team Board」）。
function f_applyTitleProject(project) {
  const next = project ? String(project) : null;
  if (titleProject === next) return;
  titleProject = next;
  f_paintTitle();
}

// paintLang：只做界面应用（DOM/标题/lang 属性/按钮态），不写存储、不改来源标记；
// 初始自动检测（auto）与手动切换共用同一绘制路径
function f_paintLang() {
  if (typeof document === 'undefined' || !document.body) return;
  document.documentElement.setAttribute('lang', lang === 'en' ? 'en' : 'zh-CN');
  f_paintTitle();
  const btn = document.getElementById('btnLang');
  if (btn) {
    btn.textContent = lang === 'zh' ? 'EN' : '中';
    btn.title = lang === 'zh'
      ? 'Switch to English · 当前：中文'
      : '切换到中文 · current: English';
  }
  f_translateTree(document.body);
}

// applyLang：手动切换（写存储、标记 manual）并应用。
// REQ-20261218-015：切换后派发 atb:lang-change——语言随界面传递是各视图自己的数据读取 concern
//（如发布模块变更记录按界面语言重取，SPEC-04），翻译层不代劳，只负责把语言变化广播出去；
// 与 atb:overlay-open / atb:beta-mode 同为事件解耦先例，事件无监听者时静默（与现状无差别）。
function f_applyLang(next) {
  f_setLang(next);
  f_paintLang();
  if (typeof CustomEvent !== 'undefined' && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('atb:lang-change', { detail: { lang } }));
  }
}

let observer = null;
let scheduled = false;

function f_scheduleTranslate() {
  if (scheduled || !observer) return;
  scheduled = true;
  setTimeout(() => {
    scheduled = false;
    if (!observer) return;
    observer.disconnect(); // 自身改写不产生新记录
    try { f_translateTree(document.body); } finally { f_observeBody(); }
  }, 0);
}

function f_observeBody() {
  if (!observer) return;
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: TRANSLATABLE_ATTRS,
  });
}

function f_init() {
  f_initLang();
  if (typeof document === 'undefined' || !document.body) return;
  f_paintLang(); // 按当前语言（auto 检测或手动记忆）绘制静态界面；不写存储
  const btn = document.getElementById('btnLang');
  if (btn) {
    btn.addEventListener('click', () => {
      f_applyLang(lang === 'zh' ? 'en' : 'zh');
      btn.focus();
    });
  }
  if (typeof MutationObserver !== 'undefined') {
    observer = new MutationObserver(f_scheduleTranslate);
    f_observeBody();
  }
  // REQ-20261126-005：动态弹层打开即就地翻译——MutationObserver 的重翻经定时器异步执行，
  // 弹层（确认框 / 阻止对话框）在打开瞬间就可能被读到，异步间隙会露出原文。View 打开弹层时
  // 派发 atb:overlay-open（事件名与翻译机制解耦），本层对弹层子树同步翻译一次；词典未命中的
  // 文本保持原文，与 translateTree 同口径。
  if (typeof CustomEvent !== 'undefined' && typeof window !== 'undefined') {
    window.addEventListener('atb:overlay-open', (e) => {
      const target = e.detail;
      if (target && target.nodeType === 1) f_translateTree(target);
    });
    // BUG-20261217-016：View 随当前项目变化派发 atb:title-project（detail.project 携带当前项目
    // 短名，View 已按路径末段取好，缺省 / 空值归 null），标签页标题随之重绘——注册表重拉回调点
    // （boot / 切换 / 面板操作）与 boot 项目落定、移出进空态两条补绘链路都走本事件；健康结论
    // 不再进事件载荷（beta 字样退出标题，REQ-20261210-007 的失败回退 / 恢复还原机制取消，
    // 健康只管页内徽标 renderBetaBadge，不经本事件）。
    window.addEventListener('atb:title-project', (e) => {
      f_applyTitleProject(e.detail ? e.detail.project : undefined);
    });
  }
}

const ATBI18N = {
  detect: f_detect, initLang: f_initLang, getLang: f_getLang, langSource: f_langSource, setLang: f_setLang, t: f_t, translateTree: f_translateTree, applyLang: f_applyLang, init: f_init,
  // BUG-20260925-003：EN 已在上方 Object.assign 并入 EN_CLI——测试导出直接引用运行时
  // 同一对象，杜绝「测试查合并副本、运行时查主词典」的分叉再次漏检。
  _dict: { EN, EN_DYNAMIC, ALLOWLIST },
};

if (typeof window !== 'undefined') window.ATBI18N = ATBI18N;
globalThis.ATBI18N = ATBI18N;

// 浏览器：脚本位于 body 末尾，DOM 已就绪，立即初始化；Node（测试导入）：跳过 DOM 接线
if (typeof document !== 'undefined') f_init();
