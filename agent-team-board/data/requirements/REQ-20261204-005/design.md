# 设计 — REQ-20261204-005 待测试需求支持直接退回已接受

> 由 Agent 在 /dev 开发前补充，人可随时批注。本版为分析阶段（run-20261204-182944-4558）按代码现状整理的实现映射，供开发接手；未定实现细节以 README 规格为准。

## 背景

「待测试」条目（开发中 + 上报标记）现在只能「确认完成」或「退回已计划」，人工发现分析本身有误时没有直达「已接受」的入口，只能绕「退回已计划 → 移出计划」两步，中间还可能被开发队列抢走重新开发。规格与用例映射见 README 与 test-cases.md（10 个红灯用例已登记）。

## 方案

**核心：给状态机加一条「待测试 → 已接受」的人工专用边，清理口径复用既有两通路。**

1. **状态机与流转（scripts/lib/core.mjs）**
   - `i_setStatus` 增加 `in-progress → accepted` 分支：先校验上报标记（`agentCompletedAt` 非空，否则抛「仍在开发中未上报…」指引，对应 SPEC-08）；再沿用退回已计划的防呆顺序——活跃 hold 未答拒绝（同 L820 口径）、waiting 分析确认记录拒绝（同 L856 口径）、随后 `f_cancelCommitConfirmOnReturn` 作废提交挂起（BUG-20261128-006 通道，作废失败整体不生效）。
   - 清理分支：`owner = null`、`agentCompletedAt = null`、`lastReport = null`、释放认领锁与手工实施占用，默认备注「人工退回已接受，交回分析」。「进入已接受」钩子（L949，REQ-20260908-020）已存在，会自动置完善状态 unrefined / reaccepted，无需新代码（SPEC-02）。
   - `f_TRANSITIONS` 白名单与错误提示文案同步补这一条人工回退边。
2. **工作区停放（SPEC-03）**：CLI `status` 命令与看板服务端在流转成功后，对存在工作区记录的条目调用 `i_parkWorktree`（reason「交回分析：人工退回已接受」）——与 `atb return-analysis`（scripts/atb.mjs L410）同一停放通道；无工作区时跳过。建议封装成一个小函数供两侧共用，避免 CLI / server 两处漂移。
3. **网页端（scripts/server.mjs + scripts/web/）**
   - `f_boardTransitionAllowed` 放行 `in-progress → accepted`（上报标记校验在 core，白名单只看 from/to）。
   - `app.js` `f_drawerActionsButtonHtml` 的 `in-progress` 分支：`testFlag`（已上报）时追加「↩ 退回已接受（交回分析）」按钮（`data-act="accepted" data-label="退回已接受（交回分析）"`，warn 样式，holding 时 disabled + tooltip）。
   - `items.mjs` `drawerAction`：`to === 'accepted'` 现在按来源状态分流——已计划走 removeFromPlan、待接受走 f_acceptItems、**开发中（本单新增）直接 `f_postTransition(id, to)`**（免确认，成功 toast `✓ <编号> 已退回已接受（交回分析）`，首版不附撤销，口径同退回已计划）。
   - i18n：`scripts/web/i18n.js` 同步登记按钮、data-label、tooltip 与 `✓ ◇ 已退回已接受（交回分析）` 动态 toast 的英文（BUG-20260912-001，跑 i18n 相关测试）。

## 风险与边界

- **防呆顺序**：先「未上报」拒绝、再 hold / 分析确认拒绝，保证错误文案可区分（SC-04 / SC-05 / SC-07 断言了三类文案片段）。
- **不可半截作废**：提交挂起作废失败必须在状态落盘前抛错（复用 BUG-20261128-006 的既有顺序：先作废落账、再解除实施占用标记、最后写状态）。
- **不开放给开发中未上报条目**：新边带上报标记校验，网页按钮也只在待测试条目渲染（SC-08 护栏）——范围收紧按 README「待确认」第 3 项，未经人工确认不扩大。
- **撤销不首版提供**：撤销需恢复上报标记与实施占用，语义复杂；与退回已计划同口径（代码注释 REQ-20260927-003 已说明），如需另开单。
- **开源选型（REQ-20260909-015）**：本单为既有系统行为扩展，无新引入库，不创建 licenses.md。

## 实施记录（开发，run-20261205-795）

按设计落地，改动 7 个生产文件 + 2 个分析期已登记的测试文件（本单用例 bin 7 红→绿、UI 3 红→绿）：

1. **状态机（scripts/lib/core.mjs）**：`f_TRANSITIONS` 给 in-progress 增加 accepted 人工边并在「非法流转」提示里列出；`i_setStatus` 按防呆顺序实现——先 SPEC-08 上报标记校验（未上报抛「仍在开发中未上报」并指引退回已计划 / return-analysis），再活跃 hold 拒绝（与退回已计划共用守卫，SPEC-05，文案「待人工决策中」，accepted 目标附带「复工即回已计划，再退回已接受」提示）、waiting 分析确认拒绝（SPEC-06，文案「未作答的分析确认记录」）、`f_cancelCommitConfirmOnReturn` 作废提交挂起（SPEC-07，条件从仅 planned 扩为 planned ∨ accepted，作废失败整体不生效）；清理分支清 owner / agentCompletedAt / lastReport、删认领锁、释放手工实施占用，默认备注「人工退回已接受，交回分析」；SPEC-02 由既有「进入已接受」钩子自动生效（unrefined + reaccepted），未加新代码。
2. **工作区停放共用函数（scripts/lib/worktree.mjs）**：新增 `i_parkWorktreeForReturnToAccepted`——有工作区记录时按「交回分析：人工退回已接受」走既有 `i_parkWorktree` 通道，无记录返回 skipped 不新建记录；永不抛错，失败返回 ok:false 由调用方如实提示。
3. **CLI（scripts/atb.mjs）**：`status` 命令在流转成功且来源为 in-progress 时调用共用停放函数并回显停放结果（成功「书签 …」/ 失败「⚠ 书签未建立 …」），无工作区静默跳过；停放失败不阻断已完成的退回。
4. **服务端（scripts/server.mjs）**：`f_boardTransitionAllowed` 放行 `in-progress → accepted`（未上报拦截在 core）；status 端点流转成功后对开发中来源调用共用停放函数（失败落服务端日志，不阻断流转）。
5. **界面按钮（scripts/web/app.js）**：`f_drawerActionsButtonHtml` 的 in-progress 分支在 testFlag（已上报）时追加「↩ 退回已接受（交回分析）」按钮（warn 样式、`data-act="accepted"`、`data-return-accepted` 标记、holding 时 disabled + 既有 tooltip）；未上报条目维持两按钮。
6. **抽屉动作（scripts/web/actions/items.mjs）**：`drawerAction` 的 accepted 目标按来源三路分流——已计划走 removeFromPlan、开发中（新增）走 `f_postTransition` 免确认流转 + toast「✓ <编号> 已退回已接受（交回分析）」不附撤销、其余走 f_acceptItems；失败 toast 原样透出服务端错误。
7. **i18n（scripts/web/i18n.js）**：登记按钮与 data-label 的静态词条（`↩ 退回已接受（交回分析）` / `退回已接受（交回分析）`）与成功 toast 动态词条（`✓ ◇ 已退回已接受（交回分析）`）；禁用 tooltip 沿用退回已计划既有词条。
8. **开发期修复的界面回归（SC-09 红灯定位）**：`f_syncAcceptance` 的批量接受 pending 同步循环会按 `[data-act="accepted"]` 把抽屉按钮 disabled 强制覆写为 pending，清掉渲染时的 hold 禁用态——同步循环对新按钮（`data-return-accepted` 标记）改为「批量 pending ∨ 决策禁用」，批量 pending 防重复语义保留，决策禁用不再被覆写。
9. **验证记录**：本单用例 `node --test scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs`（7/7 绿）、`node --test scripts/tests/ui/requirements/drawer-accepted-return-req-20261204-005.test.mjs`（3/3 绿，先红后绿）；受影响既有用例同绿：requirements-transitions 17/17、i18n-wiring 4/4、bin confirm-cancel-return-planned 3/3、UI confirm-close-on-plan + confirm-cancel-entry 17/17、test-done 18/18；ESLint 对 9 个改动/新增文件 0 错误 0 警告。SC-03 只覆盖无工作区分支，有工作区停放与 return-analysis 共用既有通道（test-cases.md「未覆盖范围」如实保留）。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。
