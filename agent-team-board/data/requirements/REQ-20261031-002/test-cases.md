# 测试用例 — REQ-20261031-002 blackbox收编：已覆盖顶层用例退役并回填单号注释

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。
> 守卫套件：`scripts/tests/blackbox-retire-req-20261031-002.test.mjs`（G=守卫 / U=辅助模块单元 / EV=覆盖率自证）。

## 用例

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
| G1 | 退役台账完整性：73 条、name 唯一、item 为 REQ-/BUG- 单号、module 合法、legacy-recovery 注明无页面断言 | 高 | PASS |
| G2 | 退役核验：73 个 `scripts/tests/<name>.test.mjs` 全部不存在（先跑红：文件均在） | 高 | PASS |
| G3 | 承接核验：台账全部 SC 目标在 blackbox 真实存在为 test() 用例 | 高 | PASS |
| G4 | 回填核验：每个 (item, 来源) 注释出现在对应 SC 用例紧邻「场景」注释（先跑红：注释未回填） | 高 | PASS |
| G5 | 一致性核验：blackbox 全部 test() 用例紧邻注释含「场景」与「单号」 | 高 | PASS |
| U1 | 辅助模块单元矩阵：annotationFor / precedingComment（注释块与紧贴代码两路）/ blackboxCases（test 行与非 test 行）/ missingAnnotations（命中与未命中两路）合成夹具双路断言 | 高 | PASS |
| EV1 | 覆盖率自证：子进程 selfverify-hook 插桩辅助模块——全函数执行、分支 100%、执行源码 SHA-256 与磁盘一致（父进程断言插桩不泄漏） | 高 | PASS |

## 退役核验台账（73 条逐项：文件 → 单号 → 承接 SC 用例）

> 核验口径：逐文件比对其页面断言与 blackbox SC 场景（README/design 断言与 SC 注释逐条比对）；
> 文件中的服务端 / CLI / 数据层断言无页面对应物，按收编口径随文件退役。
> SC 目标的真实存在性由守卫 G3 持续把关，回填注释由 G4 把关。

### requirements（34）

| 退役文件 | 单号 | 承接 SC | 核验要点 |
| ---- | ---- | ---- | ---- |
| accept-ui | REQ-20260906-017 | SC-REQ-BATCH-02、SC-REQ-BATCH-06、SC-REQ-FLOW-01、SC-REQ-FLOW-02 | 卡片/详情/批量接受、免确认、部分失败重试；A9/A10 项目切换竞态由 SC-REQ-ROBUST-08 域既有口径覆盖 |
| accepted-batch-entry | BUG-20260908-020 | SC-REQ-LIST-03、SC-REQ-DETAIL-01 | 六档展示与详情状态；批次 chip 移除为移除契约，无正向页面断言可承接 |
| bug-20260918-002 | BUG-20260918-002 | SC-REQ-FLOW-08 | 确认完成=状态流转；数据层「无 mgtCommit」由保留的提交/账本测试承接 |
| bug-commit-hash-display-20260912-003 | BUG-20260912-003 | SC-REQ-ASSOC-02 | 短号直显、双击复制完整 hash、不误开详情 |
| commit-ui-20260910-014 | BUG-20260910-014 | SC-REQ-ASSOC-02、SC-REQ-ASSOC-03 | 提交状态展示与查询失败就地重试 |
| confirm-lane | REQ-20260906-013 | SC-REQ-LIST-03、SC-REQ-FLOW-07 | 六档含待测试、Bug 统一展示与待测试流转 |
| copy-id | REQ-20260906-006 | SC-REQ-DETAIL-06 | 卡片/详情复制单号、不冒泡；C5/C6 降级细节由 SC-REQ-DETAIL-06 同路径覆盖 |
| create-accept-ui-20260910-015 | REQ-20260910-015 | SC-REQ-CREATE-04、SC-REQ-CREATE-07 | 创建并接受一次落盘、在途防重复 |
| drawer-nav | REQ-20260901-001 | SC-REQ-DETAIL-05 | 上/下一条按钮与方向键、边界不越界 |
| drawer-tabs-20260909-006 | REQ-20260909-006 | SC-REQ-DETAIL-02、SC-REQ-DETAIL-03、SC-REQ-DETAIL-07 | 页签选中态与正文、缺失文档空态、刷新恢复 |
| drawer-undo | REQ-20260906-014 | SC-REQ-FLOW-01、SC-REQ-FLOW-08、SC-REQ-FLOW-09 | 免确认流转 + toast 撤销 |
| edit-content | REQ-20260908-011 | SC-REQ-EDIT-01、SC-REQ-EDIT-03、SC-REQ-EDIT-10 | 编辑回显/保存/非待接受无入口；服务端 4xx 与 CLI 同口径由保留测试承接 |
| hold-20260911-007 | REQ-20260911-007 | SC-REQ-HOLD-01、SC-REQ-HOLD-03、SC-REQ-HOLD-07 | 聚合卡、复工、force 防呆页面链路；CLI/守卫层由保留测试承接 |
| item-attachment-serve | REQ-20260909-009 | SC-REQ-CREATE-09、SC-REQ-CREATE-10 | 截图类型/大小校验与带截图创建归档（真实端点） |
| item-attachment-store | REQ-20260909-009 | SC-REQ-CREATE-10 | 附件按字节归档、README 引用、文档页渲染 |
| item-delete | REQ-20260908-003 | SC-REQ-EDIT-08、SC-REQ-EDIT-09、SC-REQ-LIFE-04 | 删除确认/取消、失败重试、独立 Bug 删除 |
| item-shot-ui | REQ-20260909-009 | SC-REQ-CREATE-08、SC-REQ-CREATE-11、SC-REQ-ASSOC-06 | 截图上传/预检失败保留草稿、抽屉图片灯箱与失效占位 |
| lane-quick-entry-20260909-007 | REQ-20260909-007 | SC-REQ-TASK-01、SC-REQ-TASK-02、SC-REQ-TASK-03 | 快捷入口显隐/就地创建/复制提示词 |
| legacy-recovery-20260914-022 | BUG-20260914-022 | （无） | 纯数据层防呆回归：无页面断言、无对应 SC 用例；读路径由 confirm-block-20260914-001 承接，写路径防呆为明示退役取舍（见 design.md 边界） |
| list-sort | REQ-20260908-002 | SC-REQ-LIST-04、SC-REQ-LIST-08 | 服务端排序与刷新记忆、已完成档截断 |
| new-item-nav | REQ-20260908-017 | SC-REQ-ROBUST-05、SC-REQ-CREATE-03 | 创建后停留列表不导航、不抢占详情 |
| no-confirm-undo-20260910-011 | REQ-20260910-011 | SC-REQ-FLOW-01、SC-REQ-FLOW-03、SC-REQ-FLOW-05 | 免确认+撤销范式；删除保留 danger 确认由 SC-REQ-EDIT-08 承接 |
| plan-batch-move | REQ-20260908-018 | SC-REQ-BATCH-03 | 批量移入计划 |
| planned-state | REQ-20260908-010 | SC-REQ-BATCH-05、SC-REQ-FLOW-03、SC-REQ-FLOW-05 | 已计划档展示与移入/移出撤销；状态机/守卫由保留测试承接 |
| quick-entry-revert-20260914-005 | REQ-20260914-005 | SC-REQ-TASK-01 | 快捷入口回退文案与禁用口径 |
| rename-reject | REQ-20260907-011 | SC-REQ-EDIT-03、SC-REQ-FLOW-04 | 改标题与驳回接受 |
| req-20260917-001 | REQ-20260917-001 | SC-REQ-TASK-02、SC-REQ-TASK-03 | 就地创建任务并复制主调度提示词 |
| req-20260923-004 | REQ-20260923-004 | SC-REQ-EDIT-08 | 删除同步 git 含单号留痕提交；G1–G8 数据层由保留测试承接 |
| req-20260927-003 | REQ-20260927-003 | SC-REQ-FLOW-06、SC-REQ-FLOW-07 | 开发中/待测试退回已计划 |
| req-filter-removed | BUG-20260907-016 | SC-REQ-LIST-03 | 五档筛选无「全部」档 |
| selection-bar-merge | REQ-20260909-002 | SC-REQ-BATCH-01、SC-REQ-BATCH-03、SC-REQ-BATCH-07 | 合并列表头右组与按档动作 |
| selection-lane-scope | REQ-20260908-027 | SC-REQ-BATCH-02、SC-REQ-BATCH-07、SC-REQ-BATCH-08 | 按档选择/隔离/在途防重 |
| shortcuts-20260910-007 | REQ-20260910-007 | SC-REQ-DETAIL-11、SC-REQ-DETAIL-05 | 「/」聚焦、「?」帮助圈闭、Esc 分层、方向键导航 |
| sort-locate-group-20260910-016 | REQ-20260910-016 | SC-REQ-LIST-04 | 定位组内排序行为；纯 CSS 布局契约无页面行为断言可承接 |

### build（18）

| 退役文件 | 单号 | 承接 SC | 核验要点 |
| ---- | ---- | ---- | ---- |
| bug-20260921-015 | BUG-20260921-015 | SC-BUILD-FLOW-07、SC-BUILD-FLOW-08 | 整组关联全部提交与跨版本占用排除；合并重放数据层由保留测试承接 |
| bug-20260922-002 | BUG-20260922-002 | SC-BUILD-DOC-03、SC-BUILD-DOC-08 | 自定义文档随语言集展开/移除与语言集校验持久化 |
| bug-20260928-002 | BUG-20260928-002 | SC-BUILD-PUBLISH-01、SC-BUILD-PUBLISH-03 | 直线发布：检查→确认与防重 |
| bug-20260928-004 | BUG-20260928-004 | SC-BUILD-PUBLISH-01 | 两动作区移除为移除契约，直线发布流程即其承接面 |
| bug-20260928-005 | BUG-20260928-005 | SC-BUILD-PUBLISH-04 | 发布确认锁定、已发布只读；D1–D4 数据层由保留测试承接 |
| bug-20260928-012 | BUG-20260928-012 | SC-BUILD-PUBLISH-01、SC-BUILD-PUBLISH-02 | 直线发布、检查失败重试、运行记录模块移除契约 |
| bug-build-candidate-occupied-20260914-004 | BUG-20260914-004 | SC-BUILD-FLOW-01、SC-BUILD-FLOW-08 | 候选/添加排除跨版本占用 |
| bug-build-candidates-done-only-20260913-001 | BUG-20260913-001 | SC-BUILD-FLOW-01 | 候选仅已完成条目 |
| bug-build-pick-all-render-20260914-002 | BUG-20260914-002 | SC-BUILD-FLOW-01 | 全选/全不选即时生效 |
| build-answer-edit-20260913-006 | REQ-20260913-006 | SC-BUILD-ANSWER-01～04 | AI 完善解析/编辑/应用全链路 |
| build-plan-edit-req-20260921-014 | REQ-20260921-014 | SC-BUILD-EDIT-01～04、SC-BUILD-EDIT-06 | 版本编辑回显/校验/保存/冲突/merging 锁 |
| build-publish-20260929-002 | REQ-20260929-002 | SC-BUILD-PUBLISH-01、SC-BUILD-PUBLISH-04 | 删除构建目标后直线发布与已发布锁定 |
| build-ui | REQ-20260913-001 | SC-BUILD-FLOW-01、SC-BUILD-FLOW-04、SC-BUILD-LOG-01～03 | 构建页核心行为（候选/删除/提交历史分页与搜索）；模块导航契约由各 blackbox 夹具进入对应模块的公共路径覆盖 |
| req-20260921-010 | REQ-20260921-010 | SC-BUILD-DOC-01、SC-BUILD-DOC-08 | 语言集分组与校验持久化；发布提示词/账本数据层由保留测试承接 |
| req-20260921-011 | REQ-20260921-011 | SC-BUILD-DOC-07、SC-BUILD-RICH-01 | Markdown 预览与富文本降级 |
| req-20260922-003 | REQ-20260922-003 | SC-BUILD-DOC-02、SC-BUILD-DOC-03 | 自定义文档命名校验与展开/移除 |
| req-20260924-001 | REQ-20260924-001 | SC-BUILD-DOC-09、SC-BUILD-DOC-10 | AI 校对建议接受/拒绝/过期 |
| req-20260926-002 | REQ-20260926-002 | SC-BUILD-FLOW-10、SC-BUILD-PUBLISH-01 | 挑选合并与发布直线；五步数据层由保留测试承接 |

### tasks（5）

| 退役文件 | 单号 | 承接 SC | 核验要点 |
| ---- | ---- | ---- | ---- |
| impl-entry-ui | REQ-20260906-018 | SC-TASK-01、SC-TASK-04 | 任务入口空态防误启动与开发创建；范围推送移除为移除契约 |
| impl-scope | BUG-20260909-006 | SC-TASK-04 | 范围推送移除后的开发创建链路；数据层 S1–S5 由保留测试承接 |
| refine-ui | REQ-20260907-003 | SC-TASK-02、SC-TASK-03、SC-TASK-05 | 完善面板创建/暂停恢复/终止确认/失败重试 |
| global-search-ui | REQ-20260906-015 | SC-TASK-06 | 全局搜索过滤与读取失败恢复 |
| req-20260924-002 | REQ-20260924-002 | SC-TASK-03、SC-TASK-07 | 终止任务显式确认（总结/翻译与开发/分析共用 batch 抽屉终止机制，SC 以开发/分析两代表模式承接） |

### project（7）

| 退役文件 | 单号 | 承接 SC | 核验要点 |
| ---- | ---- | ---- | ---- |
| hide-marketing-release-20260911-002 | REQ-20260911-002 | SC-PROJECT-05 | 隐藏模块旧深链回落需求 |
| hide-modules-20260909-013 | REQ-20260909-013 | SC-PROJECT-05 | 隐藏模块旧深链回落需求 |
| missing-dir-detect-20260910-010 | REQ-20260910-010 | SC-PROJECT-04 | 失效目录检测与批量移出 |
| multi-project | REQ-20260830-001 | SC-PROJECT-07、SC-PROJECT-08 | 多项目导入与项目隔离（SC-REQ-ROBUST-08 同域承接切换隔离） |
| project-manage-20260910-005 | REQ-20260910-005 | SC-PROJECT-01、SC-PROJECT-03、SC-PROJECT-07 | 初始化预检/移出/导入 |
| project-preview-bug-20261026-001 | BUG-20261026-001 | SC-PROJECT-01、SC-PROJECT-06 | 预检反馈与按钮状态（已是黑盒形态） |
| side-entry-panel-20260910-014 | REQ-20260910-014 | SC-PROJECT-01、SC-PROJECT-03 | 侧拉面板开合与确认流；纯结构/样式契约无行为断言可承接 |

### commands（3）

| 退役文件 | 单号 | 承接 SC | 核验要点 |
| ---- | ---- | ---- | ---- |
| bug-20260921-009 | BUG-20260921-009 | SC-CMD-03、SC-CMD-07 | 最近执行渲染与去重 |
| bug-20260921-010 | BUG-20260921-010 | SC-CMD-03、SC-CMD-08、SC-CMD-10 | 刷新恢复最近执行、损坏容错、项目隔离 |
| req-20260920-004 | REQ-20260920-004 | SC-CMD-02、SC-CMD-06、SC-CMD-09 | 必填/预览、危险确认、终端禁用；C1 注册表一致性由保留测试承接 |

### setting（3）

| 退役文件 | 单号 | 承接 SC | 核验要点 |
| ---- | ---- | ---- | ---- |
| homepage-controller-req-20261016-001 | REQ-20261016-001 | SC-HOMEPAGE-01、SC-HOMEPAGE-02 | 官网仓库设置读取/保存（本就属 vm/process 排除类） |
| req-20260920-002 | REQ-20260920-002 | SC-SETTING-09 | 切换 dev 分支与重复读取 |
| task-settings-simplify-20260909-001 | REQ-20260909-001 | SC-SETTING-01、SC-SETTING-02、SC-SETTING-03 | 任务设置精简形态、保存失败/读取失败反馈 |

### confirms（2）

| 退役文件 | 单号 | 承接 SC | 核验要点 |
| ---- | ---- | ---- | ---- |
| bug-20260920-003 | BUG-20260920-003 | SC-CONFIRM-05 | 确认成功自动复制续跑提示词与重新复制复用 |
| bug-confirm-panel-open-20260915-001 | BUG-20260915-001 | SC-CONFIRM-01、SC-CONFIRM-09、SC-CONFIRM-10 | 首次打开加载、详情失败重试、迟到响应不覆盖 |

### dispatch（1）

| 退役文件 | 单号 | 承接 SC | 核验要点 |
| ---- | ---- | ---- | ---- |
| codex-ui | REQ-20260906-003 | SC-DISPATCH-02、SC-DISPATCH-06、SC-DISPATCH-07、SC-DISPATCH-10 | 派发配置持久化、执行日志、恢复绑定、新模型重试 |
