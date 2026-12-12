# 设计 — REQ-20261211-007 支持需求特性开关管理

> 由 Agent 在 /dev 开发前补充，人可随时批注。本节为分析阶段写入的设计输入（REQ-20261211-007 分析轮），开发阶段可按实现细节修订。

## 背景

部分需求合回 dev 后仍需打磨、暂不满足正式发布要求，需要以「特性开关」方式留在 dev：开关默认关闭、用户自行启用内测、启用时提示实验室特性免责声明。看板要提供三件事：一键创建「增加特性开关」需求单（SC-1/SC-2）、登记特性开关并在版本计划创建时提示与一键创建「去掉开关」需求单（SC-4/SC-5）、随合回自动登记 / 移除登记（SC-3/SC-6）。规格、界面与用例见 README 与 test-cases.md。

## 方案

（技术选型、接口设计、影响面——开发轮已按实际实现补全，见下方各小节；分析阶段给的建议挂载点与实际落点的差异一并说明。）

**登记文件（README 已定口径）**：`agent-team-board/data/requirements/feature-flags.json`（UTF-8 JSON）。每条记录四字段：`sourceReq`（原始需求编号）、`sourceTitle`（原始需求标题）、`flagReq`（对应需求条目编号，即特性开关需求单）、`addedAt`（加入时间 ISO 8601）。外壳结构（数组包裹、version 字段等）沿现有 JSON 存储惯例（参照 `runtime/…/run.json` 的 `{ version, … }` 形态）。`i_listItems`（core-base.mjs）按目录过滤，该文件不会被误读为条目。

**特性开关需求单的判定（SC-3 / SC-6 触发）**：合回流程（`scripts/lib/worktree.mjs` 的 `f_writeMergeLedger` / `scripts/lib/git-flow.mjs` 的 `f_writeAutoCommitLedger` 落账处）需要识别「本条目是特性开关需求单」。建议在按钮创建需求单时写入机器可读标记（候选：条目 README 描述内固定标记行，或状态文件附加字段），不依赖标题文本匹配；实现方式由开发定，登记断言（test-cases.md SC-3-01 / SC-6-01）从真实入口全链触发，不耦合标记形态。登记失败不阻断合回主流程（README 异常流程），错误在收口输出可见。登记文件的提交随收口提交通道入 dev（与条目文档 doc 组同批或单独 pathspec 提交均可，须满足提交主题带单号规范）。

**页面挂载点**：详情抽屉操作按钮行——`scripts/web/app.js` `f_reqActionsHtml` 的 `case 'in-progress'` + `im.testFlag` + `it.mergeState === 'merged'` 分支（现为「取消合入」单按钮），追加 `data-flag-add` 按钮与点击绑定（参照 `data-cancel-merge` 的绑定与 toast 形态）。版本计划创建面板提示区——`scripts/web/build.js` `renderPanel`（`state.createPanel` 渲染处）与 `scripts/web/actions/build.mjs` `openCreatePanel`：面板打开时读取登记清单（新服务端只读接口或复用现有装配响应附带），渲染 `data-flag-notice`（正常 / 加载 / 空不显示 / 失败态）与 `data-flag-remove`。清单读取失败不阻断面板（`#bldCreateBtn` 可用）。去掉单创建调用现有 `POST /api/new`（type=req）即可，无需新写接口；「增加特性开关」按钮创建同样走 `POST /api/new`。

**开源选型（REQ-20260909-015）**：本单为看板自身功能扩展，无新引入第三方库需求（沿用现有 Node + 原生前端栈），不创建 licenses.md。

### 开发轮实现说明（实际落点）

**共享库 `scripts/lib/feature-flags.mjs`（新增）**：登记文件读写的单一事实源。`i_readFeatureFlagRegistry`（三态返回 ok / missing / broken，不抛错——缺失按空清单、损坏交调用方展示失败态）、`i_writeFeatureFlagRegistry`（`{ version: 1, flags }` 原子写）、`i_appendFeatureFlag` / `i_removeFeatureFlags`（以 `flagReq` 为键的幂等并入 / 移除）、`i_featureFlagMarkOf`（机器标记行解析）。机器标记行的**构造侧在前端**（浏览器只能加载 scripts/web 下的模块，`actions/items.mjs` 与本库各持一份格式），一致性由 SC-3 / SC-6 全链用例（页面创建 → 真实 CLI 合回 → 登记）端到端保证。

**机器标记行（判定依据）**：增加开关单描述末尾 `<!-- atb:feature-flag source=REQ-xxx -->`；去掉开关单描述末尾 `<!-- atb:feature-flag-remove source=REQ-xxx flag=REQ-yyy; … -->`。采用 README 描述内标记行方案（不写状态文件附加字段，避免污染状态机数据）；标记残缺按未命中处理，人工删掉标记行即视为放弃自动登记，不影响其他能力。

**合回登记（SC-3 / SC-6）**：落在 `scripts/lib/worktree.mjs` 的 `f_mergeBack` 与 `f_mergeBackAsync`（同步 / 异步孪生，两体同步维护）——整理提交之后、兜底闸之前，私有函数 `f_syncFeatureFlagRegistry` 读工作区条目 README 解析标记，在工作分支上落一笔 `chore: 登记特性开关 <单号>` / `chore: 移除特性开关登记 <单号>` 提交（随快进进 dev，计入合回账本 landedCommits 如实记账）。放工作分支而非快进后的主仓，是快进后主仓再有提交会触发复验「主工作区提交已变化」护栏（`f_onMergedRevision` 只放行本单报告提交）；放兜底闸之前则保证重试场景（上一轮快进失败后软重置撤销了上一笔登记提交）按幂等口径重算重提，不产生重复记录或遗留未提交改动。`sourceTitle` 从主仓原需求条目 `status.json` 读取，原单不可读时留空（登记仍按编号成立）。登记失败 catch 住经 `console.error` 透出（收口输出可见），不阻断合回主流程。

**服务端只读接口**：`GET /api/build/feature-flags`（server.mjs `f_handleBuildApi`）——文件缺失回 `{ flags: [] }`（面板空态），损坏回 200 + `{ error }`（面板失败态，不当作接口故障）。

**页面挂载点（实际落点与分析建议的差异）**：详情抽屉按钮在 `scripts/web/app.js` `f_drawerActionsButtonHtml`（`case 'in-progress'` + `im.testFlag` + `it.mergeState === 'merged'` 分支，与设计建议的 `f_reqActionsHtml` 同分支——该分支实际位于 `f_drawerActionsButtonHtml`）；创建流程 `f_createFeatureFlagItem`（模块级 `f_flagAddPending` 忙态，抽屉随轮询重建保持禁用）。创建面板提示区在 `scripts/web/build.js` `f_flagNoticeHtml`（渲染进 `renderPanel` body 顶部、候选列表上方）+ `scripts/web/actions/build.mjs` `loadFeatureFlags` / `toggleFlagPick` / `createRemoveFlagItem`（勾选与创建状态经 `state.createPanel` 驱动，版本名称 / 版本号草稿经 `updateCreateDraft` 实时同步不因重绘丢失）；去掉单创建复用 items 域动作 `removeFeatureFlagItems` 走 `POST /api/new`（type=req）。提示区样式沿 `.bld-assoc` 的虚线区块形态（style.css `.bld-flag-notice`），失败态用既有 `.rel-form-err`，不引入新视觉体系。

## 风险与边界

- 「已合入」判定复用 REQ-20261210-002 口径（`mergeState === 'merged'`，数据源 `i_attachMergeStates` / 合回账本 `phase=committed` 索引），按钮随轮询刷新；已完成条目不提供按钮（已随版本发布，超出「继续在 dev 打磨」场景）。
- 重复点击防护：按钮忙态期间禁用（同「取消合入」提交中口径），防止重复创建需求单。
- 幂等：登记以 `flagReq` 为键去重——同一需求单不会重复合回（合回账本索引已含该条目），重复合回不产生重复记录；移除时记录不存在则跳过不报错（README 异常流程）。
- 文案全部经 `scripts/web/i18n.js` 中英文同步（BUG-20260912-001），新增中文键静态补 EN。
- 前端新增选择器约定（测试与实现共用）：按钮 `#drawer [data-flag-add]`；提示区 `#buildView [data-flag-notice]`；开关勾选框 `[data-flag-check]`；去掉按钮 `#buildView [data-flag-remove]`。
- 未覆盖范围：目标应用内开关实现（设置页面 / 命令行参数）由创建出的需求单驱动，不在本单验收；登记文件的手工编辑兼容性（人工直接改 JSON）不做专门用例，按读取失败态兜底。
