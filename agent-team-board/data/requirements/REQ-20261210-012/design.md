# 设计 — REQ-20261210-012 已完成的条目不允许驳回完成，改为提供“取消发布”按钮，逻辑和待测试的「取消合入」功能一样

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

已完成条目原先保留 done → in-progress 人工回退边（驳回完成），入口有详情按钮、状态接口白名单、CLI 状态机三处，「确认完成」toast 的快捷撤销也走同一条边。关联条目 REQ-20261210-002（取消合入）与 REQ-20261210-003（发布成功自动完成）已合入 dev：本单的已完成条目主要由发布自动完成产生。本单按已确认规格 SC-1~SC-8 实施：移除驳回完成，新增「取消发布」（复用取消合入的弹窗、服务端与两单创建逻辑）。

## 方案

**开源选型（REQ-20260909-015）**：本单为既有产品内部行为调整，全部复用仓库既有实现（Node 内置模块 + 原生 ES Module），未引入任何新的第三方库，无需创建 licenses.md；不涉及复制开源库源码。

### 实施要点（三层一致）

1. **状态机（scripts/lib/core.mjs）**
   - `f_TRANSITIONS.done` 从 `['in-progress']` 改为 `[]`：done → in-progress 人工回退边移除，对 CLI、看板接口、Agent 会话所有调用方一致。
   - `i_setStatus` 在通用非法流转判定内加 done → in-progress 专属分支：错误文案含「已完成」并指引「取消发布」（拦截在落盘前，条目状态、历史、认领残留零附带变化）；通用非法流转文案的人工可回退清单同步删去该边。
   - 删除 `from === 'done' && to === 'in-progress'` 的驳回清理分支（清 owner / agentCompletedAt、释放锁）——边不存在后该分支不可达。
2. **取消发布服务端（scripts/lib/core.mjs + scripts/server.mjs）**
   - 把 `i_cancelMerge` 的「回退单 + 复制单」创建逻辑抽成私有 `f_createCancelPair`（kind 参数区分 merge / publish 的措辞），`i_cancelMerge` 原校验与行为不变（复用验证：merge-state-req-20261210-002 全绿）。
   - 新增 `i_cancelPublish`：校验「已完成 + 原因三项之一」（原因清单沿用取消合入的固定三项），复用 `f_createCancelPair` 创建两条 submitted 需求单；原条目保持已完成，不做发布账本校验（存量人工确认完成的已完成条目同样提供入口）。失败整单拒绝、不建任何条目。
   - `scripts/server.mjs` 新增 `POST /api/item/<ID>/cancel-publish`，与 cancel-merge 同构（i_AtbError → 统一 400，弹窗原样展示可重试）。
   - 状态接口白名单 `f_boardTransitionAllowed` 删去 done → in-progress 放行行；403 拒绝对该形态给专属指引（含「已完成」与「取消发布」）。
3. **网页（scripts/web/app.js、scripts/web/actions/items.mjs）**
   - 详情操作区 `case 'done'`：「↩ 驳回完成」替换为「取消发布」（`btn warn` 警示色 + `data-cancel-publish`，tooltip 写清两单产物，样式沿用看板统一按钮体系）。
   - 取消合入弹窗重构为共用构建器 `f_openCancelSourceModal`（原因三项、默认不选、未选禁用确认、失败保留现场可重试、取消 / Esc / 遮罩无副作用、`atb:overlay-open` 接入翻译层），取消合入与取消发布各自薄包装（DOM 属性命名空间 `data-cancel-merge-*` / `data-cancel-publish-*`，002 的测试锚点不变）。取消发布弹窗：标题「取消发布 · <编号>」、说明写明两单与「原条目保持已完成不变」、取消按钮文案「取消」、确认「确认取消发布」。
   - `items.mjs` 新增 `cancelPublish(id, reason)` 动作（POST cancel-publish）；撤销映射 `f_ACTION_UNDO` 删去 `done`（撤销确认完成 = 驳回完成）与 `in-progress`（撤销驳回完成）两条，`f_ACTION_LABEL` 删去「驳回完成（退回开发）」标签。
4. **文案（scripts/web/i18n.js，中文原文为键、中英同步）**
   - 静态词条：`取消发布` / 确认取消发布 / 按钮 tooltip / `原条目保持已完成不变。`；动态词条（EN_DYNAMIC）：弹窗标题 `取消发布 · ◇`、弹窗说明（◇ = 编号）、成功 toast `✓ ◇ 已发起取消发布：回退需求 ◇、复制需求 ◇`。
   - 三项原因英文词条由 002 的 「The requirement itself is unsound / The implementation is unsound / Quality is below the bar」 改为 SC-5 已确认用例锚定的 「Unreasonable requirement / Unreasonable implementation / Quality below bar」（同一中文键的全局唯一英文词条，取消合入弹窗英文随之统一；002 测试不锚定英文措辞，无冲突）。
   - 清理随边失效的死词条：`驳回完成（退回开发）` 与 toast 词条 `✓ ◇ 已驳回完成（退回开发）`（源码中已无该文案），BUG-20260912-004 豁免注释同步修订。

### 文案定稿口径（README「待确认」第 1 条）

按保守口径实现：按钮 / 弹窗标题 / 确认按钮 / 原因选项沿用 README SC-3、SC-5 建议词条；成功 toast 沿用 README 界面设计的推导措辞「✓ <编号> 已发起取消发布：回退需求 <回退单号>、复制需求 <复制单号>」（含「取消发布」字样，满足 SC-4 的 toast 断言）。原条目保持已完成不变（待确认第 2 条）按取消合入同口径实现，未做范围扩展。回退 / 复制单模板（待确认第 3 条）与取消合入共用同一创建逻辑，仅措辞按 kind 差异。

### 用例承接与同步对齐（与 dev 上 002/003 的合并核对）

- `requirements-transitions.test.mjs`：FLOW-09（驳回完成及撤销）、FLOW-15（驳回清理残留锁）按本单影响清单删除（替代验证：SC-1-01 / SC-6-01 / SC-7-01），文件头留承接说明；FLOW-08 以 dev 上 002 的修订版为准（待测试确认完成入口整体移除，本单分析轮对 FLOW-08 的改写已被覆盖，不再重复改动）。
- `delete-worktree-…-005.test.mjs` SC-06：以 dev 的夹具构造（`f_seedSubmitted()`）为准——它在本单新规则下依然成立（原退回链被 002 拦截、驳回完成又随本单取消），分析轮登记的「改从上报后的开发中直接退回」构造方案不再需要，未重复改动。
- `worktree-lifecycle-…-005.test.mjs` SC-24：dev 版构造（人工 done → 驳回完成）在本单移除该边后不可行，分析轮「改经退回已计划」的构造又会被 002 的已合入禁退回拦截——两 real 路径都不通，按 dev 已确立的装配口径先例（清除上报标记构造现场）改为夹具写回「已计划」现场（清 owner / agentCompletedAt，对齐 `i_setStatus` 退回已计划的清理口径），验证目标（重新认领从 dev 最新提交重建工作区）不变，方法名保留（既有 code-ref 引用块继续可解析）。

### 遗留问题（交回分析）

SC-4-01 的 4 条描述内容断言（`revert.description` / `copy.description`，经 `i_readItems` 读 `runtime/status/*.json`）在生产数据形状下不可满足：`i_createItem` 写入的状态记录不含 `description` 字段（描述在条目 README，实测 `atb new` 后 status.json 无该字段；列表 API 也不补充），只有测试夹具 `i_item` 的种子形状带 description。SC-4 其余断言（两条新单创建、submitted、编号 / 标题识别、原条目保持已完成、toast）全部满足。已确认用例的观察面需修订（建议按 002 merge-state 用例读新建条目 README 的既有模式），按交回分析规范处理，不由开发自行改用例。为让复制单可被「标题含原条目标题」确定性识别，取消发布的回退单标题定为「回退 <编号> 的发布改动」（不含原标题后缀；SC-4 最低要求只要求含编号；取消合入的已确认标题形态不动）。

## 风险与边界

- 拦截在状态落盘前：被拒时零附带变化（与 002 的拦截同层同口径）；`--force` 不能越过（移除的是状态机边本身）。
- 存量已完成条目（发布自动完成之前人工确认完成）没有发布账本时，回退单的提交清单回退为「按 dev 历史中的单号定位」指引行，不阻断取消发布。
- 取消发布不校验「已合入」账本：已完成即有入口（SC-4 用例的种子已完成条目无合回账本仍须可用），与取消合入「未合入拒绝」的口径差异已在实现注释说明。
