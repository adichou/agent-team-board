# 测试用例 — REQ-20261023-001 使用 Java+JavaFx 重写，先实现需求管理模块

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。
> Java 用例位于 desktop/src/test/java/board/**（TestNG）；`mvn -f desktop/pom.xml verify` 执行并
> 以 JaCoCo 断言 board.core / board.vm 分支覆盖 100%（本表结果列在收口时统一回填）。
> 仓库级门禁：scripts/tests/java-desktop-req-20261023-001.test.mjs（npm test 内跑 mvn verify + 解析 CSV 断言零漏分支）。

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
| L1 | 六档派生：in-progress 无 agentCompletedAt → developing；有 → confirming；其余状态原样；六档键与标签齐全 | P0 | 通过 |
| L2 | 档位合法性：六档 key 合法，其余拒绝 | P2 | 通过 |
| S1 | 五种排序：updated/created 升降序正确，同值回退单号；id-asc 按单号；非法键原顺序 | P0 | 通过 |
| S2 | 搜索：关键词去空白；命中 id 或标题（大小写不敏感）；空关键词恢复全量；搜索叠加当前档 | P0 | 通过 |
| S3 | 已完成档截断：默认最近 100 项 + truncated 提示；有关键词时不截断，可搜到更早条目 | P0 | 通过 |
| V1 | 标题校验：去空白后空 → 拒绝；>120 码位 → 拒绝；120 恰好通过 | P0 | 通过 |
| A1 | 附件校验：>9 张拒绝；非图片后缀拒绝；>8MB 拒绝；路径形态名拒绝；合法落盘同名加序号不覆盖 | P0 | 通过 |
| A2 | 附件引用行：有描述时追加在描述后、无描述时单独成体；文件名 URL 编码 | P1 | 通过 |
| A3 | 附件读取：白名单 + 防穿越（../ 拒绝）；缺失明确报错；超 8MB 不展示 | P1 | 通过 |
| ID1 | 编号：REQ/BUG 前缀 + 当日 + 3 位递增；跨日重置；非法类型拒绝；并发经 config.lock 互斥 | P0 | 通过 |
| ID2 | 编号格式校验：合法 REQ/BUG-YYYYMMDD-NNN 通过；畸形拒绝 | P1 | 通过 |
| C1 | 创建：需求生成 README/design/test-cases 模板；Bug 生成 README/design（含引入来源节）；状态 submitted；历史首条 | P0 | 通过 |
| C2 | 创建并接受：一步 accepted 且历史含「创建并接受」；接受写失败回滚删除目录 | P0 | 通过 |
| C3 | 任何附件非法 → 整单拒绝不占号、不留半写目录 | P0 | 通过 |
| C4 | parent 传值 → 拒绝（Bug 一律独立；需求不能归属） | P1 | 通过 |
| E1 | 编辑（仅 submitted）：标题/描述一次改完；同值无变化拒绝；至少传一项；非 submitted 拒绝 | P0 | 通过 |
| E2 | 描述节：读取需求「## 描述」/Bug「## 现象」；缺节拒绝写入；整节替换保留其余章节；空描述落「（待补充）」 | P0 | 通过 |
| E3 | 标题同步：文档首行 `# … ID 旧标题` 更新；首行不含 ID 或已被改写则跳过 | P1 | 通过 |
| D1 | 删除（仅 submitted）：目录与状态文件移除；非 submitted 拒绝；需求有下属 Bug 拒绝并列出编号 | P0 | 通过 |
| T1 | 状态机：合法主干与人工回退边放行；非法流转拒绝且报错含合法路径说明 | P0 | 通过 |
| T2 | 网页人工操作白名单：accepted→in-progress（Agent 认领）不属于人工界面操作，拒绝并提示走认领 | P0 | 通过 |
| T3 | 确认完成防呆：待决未答 → 拦截；force=true → 放行并随完成闭环 hold（closed-done）；答完自动闭环 | P0 | 通过 |
| T4 | 退回已计划防呆：活跃 hold 拦截（无 force 通路）；完成后驳回 done→in-progress 清 owner/agentCompletedAt/锁 | P0 | 通过 |
| T5 | 完善中（refining）的 accepted 单不可驳回回 submitted | P0 | 通过 |
| T6 | 进入 accepted 置未完善索引；再接受带 reattended 标记语义（有记录再置） | P1 | 通过 |
| T7 | 默认 note：置计划/移出计划/驳回接受/确认完成/退回已计划/驳回完成各自默认文案；自定义 note 优先 | P1 | 通过 |
| T8 | 同状态目标（changed=false）幂等返回 | P2 | 通过 |
| R1 | refine 三态索引：读缺失容错；置位落盘；非法状态拒绝 | P1 | 通过 |
| H1 | hold：活动记录/未答计数/未答 id 清单；作答填 answer + 事件；齐备后复工 in-progress→planned 清锁清 owner | P0 | 通过 |
| H2 | hold 作废：note 留痕 state=cancelled；非 holding 复工拒绝 | P1 | 通过 |
| H3 | 决策留痕文档随闭环渲染（decisions.md 落 runtime 域） | P2 | 通过 |
| B1 | 看板聚合：需求内嵌 Bug 与独立 Bug 都入列表；createdAt 排序；损坏状态目录跳过不炸 | P0 | 通过 |
| B2 | 徽标：accepted 附加 refineState（无记录按未完善）；holding 附加未答/总数概要 | P0 | 通过 |
| B3 | 项目三态：无项目（空载荷）/未初始化/已接入；板根向上定位（含 ATB_DIR 等价优先级不引入——Java 端仅磁盘口径） | P0 | 通过 |
| P1 | 项目注册表：注册幂等、移出记 removed、removed 阻止隐式回播、显式导入清除 removed、默认播种、路径分类 exists/missing/error | P1 | 通过 |
| G1 | Git 留痕：创建提交主题 `doc: 创建条目 <单号>`、删除 `doc: 删除待接受条目 <单号>`；只 commit 不 push；非 git 跳过；无差异跳过；目录不在仓库内跳过 | P0 | 通过 |
| G2 | 提交面板索引：主题含单号即关联该条目；返回提交哈希/主题/时间；条目无提交为空 | P0 | 通过 |
| G3 | 留痕失败区分：数据已成功但 git 失败时 status=failed + 原因，不提示重复创建 | P1 | 通过 |
| M1 | 批量操作：仅当前档内勾选项逐项执行；逐项成功/失败；部分失败不谎报全成功 | P0 | 通过 |
| M2 | 批量操作边界：非本档条目跳过并说明；空选择拒绝 | P1 | 通过 |
| D4 | 文档读取：四件套 + 附加 .md；留痕文档不进页签；非 .md / 穿越 / 缺失拒绝；内容原样（含相对附件链接） | P0 | 通过 |
| AI1 | AI 开发调度提示词：静态段 + 尾部运行参数（项目根/规范路径/核对入口），与 Node generatePrompt 同文 | P1 | 通过 |
| AI2 | AI 分析调度提示词：与 Node buildRefinePrompt 同文（含 autoPlan 分态约束段与模型跟随行） | P1 | 通过 |
| DI1 | 文档讨论：清单（可按需求过滤）/详情/轮次纪要读取；无发布标记 outcome=waiting；启动与收尾提示词生成；发起收尾落 requestFinish；归档确认只记 archivedAt | P1 | 通过 |
| TE1 | 测试证据：四文件齐全 ok；部分缺失/损坏 partial + 问题清单；全缺 empty/invalid；coverage summary 读取 | P1 | 通过 |
| VM1 | 项目切换：旧项目详情与勾选清理；迟到读取结果（旧代际令牌）不覆盖新项目 | P0 | 通过 |
| VM2 | 忙碌与重复提交：操作进行中忙碌态阻断再次提交；失败保留已填内容可重试；成功后清空 | P0 | 通过 |
| VM3 | 表单校验联动：标题空白/超长即时错误；未确认目标项目时写操作禁用 | P0 | 通过 |
| VM4 | 详情文档切换：缺失文档给出明确缺失说明，不生成虚假内容 | P0 | 通过 |
| VM5 | 状态冲突：操作时条目已被外部改变 → 刷新并解释不能继续的原因 | P1 | 通过 |
| N1 | 仓库门禁：npm test 内 Java 门禁用例断言 mvn verify 通过且 core/vm 各类分支零遗漏 | P0 | 通过 |
