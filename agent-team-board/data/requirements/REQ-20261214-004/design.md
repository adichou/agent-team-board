# 设计 — REQ-20261214-004 设置模块中提供 ATB V1 和 V2 模式开关

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

ATB 的 AI 分析与 AI 开发有两种工作模式：V1（只补条目文档）与 V2（litenvi 测试驱动）。此前模式只能由项目清单自动推导，看板上看不到当前处于哪种模式；想切换只能手工改清单，也没有代办跟进安装与验证。本单在设置页恢复模式开关并升级为三态（跟随依赖 / 人工 V1 / 人工 V2），切换时自动创建补齐或移除依赖的代办需求。

## 方案

一句话：任务设置新增 litenvi 分区存「人工指定值」，生效模式 = 人工指定值优先、未指定回落清单推导；保存时按「生效模式对照清单实际」判定是否需要代办，由前端经既有公开通道创建。

**开源选型（REQ-20260909-015）**：本单为 ATB 本体功能，全部用项目既有依赖（无新增第三方库），未引入开源库，不创建 licenses.md。

### 存储与生效模式（SPEC-01 / SPEC-03）

- 任务设置（`runtime/tasks/settings.json`）新增 `litenvi: { enabled: true|false|null }` 分区：`true`=V2、`false`=V1、`null`=跟随项目依赖（从未人工指定也是 null）。只持久化 enabled；当前生效模式与来源由清单现算、不落盘。读取宽松（非布尔一律按 null），保存严格（enabled 非布尔且非 null 时整体拒绝、不产生半截配置，其他分区不受影响），分区缺省时保値——形态与既有 scheduledRelease 分区一致（`scripts/lib/task-settings.mjs`）。
- 生效模式判定收敛在 `scripts/lib/litenvi-policy.mjs`：`i_effectiveLitenviEnabled(projectRoot)` 先读任务设置的人工指定值，null 回落清单推导（原 `i_litenviEnabledFromManifest` 转私有，不再单独导出）。API 带出的展示分区 `i_litenviPartitionView` 返回 `{ enabled, mode, source }`（source：manifest=按项目依赖推导 / manual=人工指定）。

### 读取与保存 API（SPEC-01 / SPEC-03 / SPEC-04）

- GET `/api/tasks/settings`：设置数据带出 litenvi 展示分区（读取零创建）。
- POST `/api/tasks/settings`：沿用局部保存口径；本次请求携带 litenvi 分区时才做方向判定——保存响应带出 `litenviResult: { needsRequirement: 'add'|'remove'|null, requirementDraft: { title, description } }`（生效 V2 而清单未声明 = add；生效 V1 而清单仍声明 = remove；一致 = null）。其他分区的保存不附带代办判定。

### 代办需求创建（SPEC-04）

- 创建走既有公开通道 POST `/api/new`（与「新建需求」表单同接口），由设置页前端在保存成功后按响应草稿自动发起，用户无需另行操作；草稿按检测到的技术栈写明依赖：Node 栈为 litenvi-node 与 atb-eslint-plugin（npm 最新正式版本）、Swift 栈为 litenvi-swift（SwiftPM），混合栈两者都写明；未识别技术栈时写明按技能文件指引处理。
- 创建结果在分区内就近反馈：成功显示「已创建需求条目 <单号>」；失败显示「创建失败：<原因>」与「重试创建」按钮（按上次判定草稿再次发起）。创建失败不回滚已保存的模式。打开设置页或读取设置零创建。

### 设置页界面（SPEC-02）

- 「任务流程」面板在「测试运行器」之后新增「V1 / V2 模式」分区（`.cx-config.litenvi-mode-settings`）：三个单选（`input[name="litenviMode"]`：follow / v1 / v2，follow 默认选中）、「当前生效：」标注（`#lvEffective`）、「V1 / V2 模式说明」折叠（`details.settings-fold`，涵盖两模式原理、差异、依赖要求含 atb-eslint-plugin 与切换影响）、保存按钮 `#lvSave` 与状态文字 `#lvStatus`（已加载设置 / 有未保存的更改 / 已保存 / 保存失败：<原因>）、代办反馈区 `#lvCreate`。加载中 / 读取失败沿面板既有骨架与重试形态，文案已同步英文词典（`scripts/web/i18n.js`）。

### 生效模式驱动装配与门槛（SPEC-05）

统一改走生效模式判定，人工指定后无需等待清单变化：

- 提示词装配（`i_litenviInstructions` / `i_applyLitenviPrompt`）：生效 V2 给 v2 与 tech 文件路径并改写文档范围行，生效 V1 给 v1 路径、保留「需求只补 README」；refine / develop / codex 派发各装配入口共用同一判定，无遗漏入口。
- 分析领取（`refine-store`）：生效 V2 时领取即创建条目独立工作区，生效 V1 不创建（已有工作区记录的条目照旧复用，行为不变）。
- 领取指引（`atb.mjs` refine next 输出）：文档范围与目标行按生效模式分叉。
- 完善回执红灯核验（`i_verifyRefineTests`）：新增可选 `litenviEnabled` 参数——V1 跳过、V2 照常、null 回落清单推导（缺省行为不变）；开发侧用例登记检查（`i_checkCaseRegistration`）同参数同口径。

## 风险与边界

- **清单仍是缺省事实源**：未人工指定时行为与 REQ-20261031-001 口径完全一致；人工指定只是临时覆盖，不改清单。清单损坏（非法 JSON）按未声明处理——未指定时生效 V1，此后人工指定 V2 会判定需要引入代办。
- **重复保存不去重**：同方向重复保存按规格每次判定一条代办（用户可在看板删除多余条目）；创建失败不回滚模式。
- **代办创建不代安装**：看板只创建需求条目跟进，依赖的实际安装与验证由后续 AI 任务在目标项目执行；未识别技术栈的项目不在看板内自行安装依赖。
- **存量账本冻结提示词不受影响**：装配判定只在生成新任务时读取设置，已冻结的历史提示词原样展示。

## 实施记录（开发阶段补）

- 提交分组：业务组（scripts/lib/task-settings、litenvi-policy、refine-store、refine-verification、case-registration、scripts/server.mjs、scripts/atb.mjs、scripts/web/app.js、scripts/web/i18n.js）；测试组为分析阶段已入库的三个红灯用例文件（`scripts/tests/ui/setting/litenvi-mode-{settings,requirement,prompt}-req-20261214-004.test.mjs`，实现后全绿）；开发阶段未新增用例（按已确认 13 例实施），test-cases.md 无需补登记。
- 验证（v2 口径）：`npm run lint`（ESLint，0 错误 0 警告）+ 本单关联用例 `node --test scripts/tests/ui/setting/litenvi-mode-{settings,requirement,prompt}-req-20261214-004.test.mjs`（13/13 通过）；另回归了分析阶段核查过的既有用例范围（ui/setting 全部、ui/tasks/refine-agent、ui/tasks/tasks、i18n-wiring 等，全部通过），未跑全量（v2 无需全量；合回后由系统全量测试覆盖）。
