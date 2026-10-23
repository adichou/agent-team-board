# 浏览器 → JavaFX 逐单对齐分析 — REQ-20261023-003

> 按 README「已完成需求与 Bug 的逐条分析和落实」要求维护的逐单对照表。
> 本单经人工决策（2026-10-23 q2）允许按模块/批次分轮实施，本文按轮追加；
> 每轮记录该批次逐单结论与全量清单进度，未分析条目保持「待后续轮次」，
> 不得以本文摘要代替逐单分析。

## 取单基数与进度

- 核对时间：2026-10-24（run-20261024-450，zcode-batch-115-1）
- 单号来源：`agent-team-board/runtime/status/*.json` 全量状态文件（不受已完成列表最近 100 项/分页/筛选限制）
- 基数快照：状态文件共 **498** 个，其中 `status=done` **451** 个（含存量归属 Bug）
- 代码基线：README 记录基线 HEAD `cc0beaf` + 本轮实际工作区（desktop/ 未提交工程、scripts/web 当前文件）；
  以实际渲染/执行代码为入口依据
- 进度：本轮分析 **4** 单（命令模块批次）+ 关联待归位 2 单；已分析 **4** / 451；
  其余 **447** 单待后续轮次（发布 / 任务 / 设置 / 公共入口 / 需求模块差异补齐等批次）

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
| BUG-20260912-001（done，i18n 中英同步） | 命令模块分组名/说明/参数标签/状态反馈的中英文案在浏览器经 i18n.js 翻译（BUG-20260925-003 修复了 EN_CLI 运行时不可见问题）；桌面当前整体中文（REQ-20261023-001 基线），命令名与参数保持 CLI 原文已满足 | 公共入口「中文/English 切换」批次统一落地（影响五模块文案，不在本批单点实现） |
| BUG-20260925-003（done，EN_CLI 词条运行时并入） | 同上（命令注册表词条英文翻译的运行时口径）；桌面无 i18n 词典机制，随语言批次一并设计 | 同上 |

### 本批未纳入说明

- 浏览器 `HIDDEN_VIEWS`（讨论/文件/营销/旧 release）与本批无关，不恢复（README 边界）。
- 浏览器命令模块的「带 `--json` 输出格式化切换」为 REQ-20260920-004 可选增强，浏览器当前实现亦未提供（commands.js 无此逻辑），按「当前有效行为」对齐不纳入。

## 后续批次待办（按 README 功能对照表）

- 公共入口批次：项目管理/全局任务/新建/语言（含上表两 i18n 单）/快捷键/截图附件
- 需求模块差异补齐批次（六档/批量/AI 快捷启动等与浏览器 current 行为的差距核对 + 初始化卡接入命令模块引导）
- 发布模块批次（版本计划/文档翻译/合并发布分支/App Store 条件能力）
- 任务模块批次（四页签/运行态/确认与外部会话）
- 设置模块批次（各分区/数据布局迁移/Git 工作流）
- 其余 447 个 done 单按模块归属在对应批次逐单补录到上表（每单均留浏览器入口依据与 JavaFX 落实/差距记录）
