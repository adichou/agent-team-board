# 设计 — REQ-20261210-002 待测试条目区分已合入与未合入：已合入的条目不支持退回，并提供「取消合入」；未合入的条目支持退回重新分析和开发

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

条目上报（进入待测试）时系统会把工作分支合回 dev，但「已上报」不等于「代码已进 dev」（合回可能失败或延后）。此前所有待测试条目在看板上长得一样，都能退回、都能手工确认完成：对已合入条目，退回制造「看板说没做、dev 却有代码」的账实不符；手工点完成后条目进不了版本计划又退不回来。本单把「是否真的合回 dev」变成看板可见、入口可拦的事实（README 决定①~⑦）。

## 方案

**开源选型（REQ-20260909-015）**：本单为既有看板行为改造，全部复用仓库现有能力（合回账本索引、状态机防呆、页面弹窗骨架），未引入新的开源依赖，无需 licenses.md。

### 已合入 / 未合入判定（SC-1）

判定数据源直接复用提交账本的只读索引 `commit-store.i_committedItemIndex`（runtime/commits/runs/ 下 `phase=committed` 且归属该条目的运行记录，含真实进入 dev 的提交）——与「已提交」徽标同源，不新造账本口径。core.mjs 新增：

- `i_attachMergeStates(dataDir, items)`：就地为待测试条目（开发中且 `agentCompletedAt` 非空）附加 `mergeState: 'merged' | 'unmerged'`；没有待测试条目时不读账本（零额外开销）。
- 服务端在 `/api/board`（列表卡片）与 `GET /api/item/<ID>`（详情抽屉）各调一次，两处同一数据源，徽标随轮询刷新。

### 三层拦截（SC-2 / SC-4）

拦截统一收敛在 core.mjs `i_setStatus`（CLI `atb status` 与看板状态接口共用该函数），都在状态落盘之前抛 `i_AtbError`，被拒时条目零附带变化（与既有状态机防呆同口径）：

- 待测试（in-progress + `agentCompletedAt`）→ done：拒绝，错误写明不再人工确认完成、完成由发布流程在发布成功后自动处理；`--force` 也不放行（待测试条目没有可越过的人工完成路径，决定⑤⑦）。拦截在既有 hold 防呆之前，未上报的开发中条目不受影响（SC-REQ-FLOW-14 保持绿灯）。
- 已合入（`f_isItemMerged`：存在 phase=committed 留痕）→ planned / accepted：拒绝，错误写明已合入并指引「取消合入」。未合入条目的两条退回路径不走新拦截，REQ-20261204-005 现状保持（SC-5）。

看板接口 `/api/item/<ID>/status` 无需白名单改动：core 抛错经统一错误通道回 400 + `error` 文案，与终端同口径。

### 取消合入（SC-3）

- core.mjs 新增 `i_cancelMerge(dataDir, id, { reason, by })`：校验「待测试 + 已合入 + 原因 ∈ 固定三项（需求不合理 / 实现不合理 / 质量不过关）」，任一不满足整单拒绝、不创建条目；通过后用既有 `i_createItem` 创建两个待接受需求单——回退单（标题「回退 <原单号> 的开发改动：<原标题>」，描述写明原条目编号、所选原因与合回提交清单）与复制单（复制原标题与原 README「描述」节内容，写明回退原因）。复制单不写原单号，保证用例按内容检索两单时不歧义。原条目本身的后续处置按 README 待确认项，本函数不改动它。
- 服务端新增 `POST /api/item/<ID>/cancel-merge`（人工专属，body `{ reason }`），成功返回 `{ source, reason, revert, copy }`。
- 前端（app.js）沿用页内异步对话框骨架（`f_uiReleaseCleanupConfirm` 同款，REQ-20260907-009 起的 window.confirm 替代实现）：`[data-cancel-merge-modal]` 容器、三个 `input[name="cancel-merge-reason"]`（value = 原因文案，包在既有 `.confirm-option` 选项行里）、`[data-cancel-merge-confirm]`（默认禁用，选中即启用；提交中转「提交中…」禁用防重复）、`[data-cancel-merge-cancel]`；失败错误行内展示可重试，「关闭」/ Esc / 遮罩不发请求。成功 toast 写明两个新单号并走 `refreshAfterTransition()` 刷新看板。动作层 items.mjs 新增 `cancelMerge(id, reason)`。
- 已合入条目的详情操作区只渲染一枚「取消合入」按钮（danger 风格，`[data-cancel-merge]`）；未合入条目保持「↩ 退回已计划」+「↩ 退回已接受（交回分析）」；待测试（已合入与未合入）都不再渲染「✓ 确认完成」；未上报的开发中条目按钮组不变。

### 徽标与文案

- `f_mergeStateBadgeHtml`：已合入沿用 `.flag.ok-flag` 的完成绿配色，未合入中性灰（--muted），描边胶囊形态与 `.flag` 同款；类名用独立的 `merge-flag`（`merge-flag-ok` 修饰绿态），不占用 `.flag`——既有用例按 `.flag` 定位 AI 测试状态徽标（REQ-20261204-008），混入新徽标会改变其断言对象。卡片首行内徽标可收缩省略（`.req-row .merge-flag` 收缩权重远低于 `.wt-flag` 的 1000，让位优先由长原因标注承担，BUG-20261126-008 布局不变量保持）；详情「状态」行内联（`.meta-grid .merge-flag` 覆盖 margin-left:auto）。
- 新增文案全部集中登记在 scripts/web/i18n.js（中文原文为键，静态 EN + 动态 EN_DYNAMIC 两处），中英同步。

## 风险与边界

- 判定只认合回账本留痕：dev 历史被人工重写 / 回退后的账本复核是 README 待确认项，本轮不处理。
- 取消合入只创建条目，不回退 git、不改原条目——实际回退由人工在回退单流程执行（决定④的回退前评估同为待确认项，未进本轮验收）。
- 任务页「待人工确认」区的 hold「确认完成」按钮未改：待测试条目点它会经 core 拦截收到明确报错，不产生状态变化（拦截在数据层，入口面收敛不遗漏）。
- `/api/board` 每轮轮询会为待测试条目读一次合回账本目录（与既有空闲补做探测同量级）；无待测试条目时零开销。
- **开发期发现（交回分析）**：全量复测发现 5 个既有用例文件（28 例）的夹具依赖「report 自动合回成功后仍可用人工 `atb status` 退回 / 完成」的旧行为，与本单决定①⑤⑥直接冲突——baseline-rebuild-bug-20261205-001（3）、baseline-rebuild-paths-bug-20261205-001（5）、delete-worktree-req-20261126-005（SC-06）、worktree-cleanup-release-bug-20261204-004（17）、worktree-reverify-bug-20261129-008（2）。分析阶段的受影响用例清单漏列了这批文件；开发不代改已确认用例，按 REQ-20261125-005 交回分析修订夹具口径后即可转绿。系统专用通路（AI 测试红灯退回 i_returnReportedItemToPlanned、复工/交回分析）不经通用 setStatus，生产自动流转不受新拦截影响。
