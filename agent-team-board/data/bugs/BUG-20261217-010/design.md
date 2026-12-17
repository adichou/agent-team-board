# 设计 — BUG-20261217-010 atb return-analysis 交回分析后旧的「待人工确认提交」记录不作废，条目无法重新认领

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261128-006（编号经 `atb show` 核验真实存在）

BUG-20261128-006 修复「条目上报后退回已计划，『待人工确认提交』挂起记录关不掉、卡住后续所有批次派发」，落地时统一了「条目离开开发（开发中 → 已计划 / 已接受）即作废名下提交挂起」的口径：在通用状态流转 `i_setStatus`（人工退回已计划、人工直退已接受）与决策复工通路 `i_resumeItemToPlanned` 里调用 `f_cancelCommitConfirmOnReturn`。但「交回分析」走的是 REQ-20261125-005 新增的专用通路 `i_returnItemToAnalysis`（不经通用 setStatus），该通路当时已存在、被这轮统一遗漏——挂起作废没有接上，形成本单缺陷。条目离开开发回到队列的通路共有四条（人工退回已计划、人工直退已接受、决策复工、交回分析），前三条在 BUG-20261128-006 补齐，唯独第四条漏掉。

## 根因分析

调用链与结论（分析阶段已逐段核对源码）：

1. 挂起怎么来的：上报收口（`atb run receipt` → 合回落账）自动提交不完整（如「同步 dev 冲突」）时，`i_declareCommitConfirm`（scripts/lib/confirm-store.mjs）为条目写一条 `kind: "develop"`、`state: "waiting"` 的确认记录，条目保持开发中等人工核对。
2. 拦截在哪发生（两处独立消费同一记录）：
   - 认领守卫：`i_claim`（scripts/lib/core.mjs）在状态检查之前读 `i_confirmOf`，发现 `kind: "develop"` 且 `state: "waiting"` 就抛「待人工确认提交……确认完成前不能再次认领」——不看条目当前状态，哪怕已回到已计划照样拦。
   - 派发守卫：`i_loopNext` / 批次取单（scripts/lib/batch.mjs）把 `i_waitingDevelopConfirms` 里的条目从候选中剔除，挂起条目不参与派发。
3. 根因：交回分析专用通路 `i_returnItemToAnalysis`（scripts/lib/core.mjs）只做了退回已接受、释放锁、置完善状态未完善，没有调用 `f_cancelCommitConfirmOnReturn` 作废名下的提交挂起；而其余三条「离开开发」通路（`i_setStatus` 的人工退回 / 直退已接受、`i_resumeItemToPlanned` 复工、`f_returnReportedItemToPlanned` 系统退回）都在状态落盘前作废、落盘后 `i_resumeAfterConfirmCancel` 恢复队列。结果：交回分析后旧挂起原样残留，重新排队即被认领守卫与派发守卫双重拦截，只能人工「解除挂起」。

影响范围核对（步骤一：影响通道全部列出）：条目带等待中的提交挂起时执行交回分析 → 该条目后续的认领（`atb claim`）、派发（`atb loop next` / 批次取单）、队列计数（`remaining`）都受残留记录影响；「确认并继续 / 核验补交」「解除挂起」等人工入口不受影响（它们是绕过残留的现有出路，本单不改其行为）；其他条目的记录、分析类挂起（`kind: "analyze"`）不经过本次修改的通路，不受影响。

## 方案

对齐既有口径的最小修复（不新增状态、不改确认记录结构）：

1. 在 `i_returnItemToAnalysis`（scripts/lib/core.mjs）状态落盘前调用既有私有函数 `f_cancelCommitConfirmOnReturn(dataDir, id, by)`：名下有等待中的提交挂起先作废（记录转 `cancelled`、事件留痕、原因与失败原文保留），作废落账失败则整体抛错、交回分析不生效——与人工退回已计划同一条 fail-fast 通路，天然复用它的隔离口径（只作废本条目的记录）。若复用时发现函数内「退回已计划被阻止」的固定文案在交回分析场景误述，允许把文案参数化（如传入动作名），语义不变。
2. 状态落盘成功后调用 `i_resumeAfterConfirmCancel(dataDir, cancelledConfirm)`（scripts/lib/batch.mjs）：挂起作废且项目内没有其他等待中的提交挂起时，解除该挂起给来源批次设下的暂停——队列恢复派发不再依赖人工点恢复。与 `i_setStatus`、`i_resumeItemToPlanned` 的调用位置同构。
3. 不改认领守卫与派发守卫：BUG-20261128-006 已定口径「离开开发即作废」，守卫只认 `waiting` 记录；作废时机补齐后守卫自然放行，不需要为「条目已重新排队」增加放行分支（备选方案二，不采用——两处守卫各加状态判断会让「过时记录」的定义分散到多个消费点，与既有统一作废口径冲突）。

用例（红灯，EXPECT → SC 映射见 test-cases.md）：CLI 黑盒经虚拟子进程驱动真实 `atb.mjs`（沿用 BUG-20261128-006 的 bin/tasks 装配），挂起现场按运行时账本形状播种，断言面为 runtime 数据文件直读。

**开源选型（REQ-20260909-015）**：本单是看板自身状态机内部一致性修复，修复方式为复用仓库既有自研通路（`f_cancelCommitConfirmOnReturn` / `i_resumeAfterConfirmCancel`），不引入新的外部能力，无可选开源库（未使用开源库，不创建 licenses.md）。

## 开发实施记录（2026-12-17，第一轮开发）

按上述方案完成两处修改（都在 scripts/lib/core.mjs，未新增用例、未改已确认用例）：

1. `f_cancelCommitConfirmOnReturn` 文案参数化：新增 `action`（缺省「退回已计划」）与 `note`（缺省原留痕文案）两个可选参数，报错与作废事件留痕按实际动作描述；既有三个调用点不传参，行为与文案不变（BUG-20261128-006 既有用例 3 例实测通过）。
2. `i_returnItemToAnalysis` 接入：状态落盘前按 `action: '交回分析'` 调用上述函数作废名下等待中的提交挂起（落账失败整体抛错、交回分析不生效），落盘后调用 `i_resumeAfterConfirmCancel` 恢复来源批次队列——与 `i_resumeItemToPlanned` 同构。

验证结果：`npm run lint` 0 错误 0 警告；本单关联用例 SC-01、SC-02 转绿。

**SC-03 交回分析（用例本身写错，已探针实证）**：该例的故障注入打不中——litenvi 的 `renameSync` 故障守卫只匹配源路径（原子落盘先写 `confirms.json.<pid>.<时间戳>.tmp` 再改名），而用例 `matches` 以 `confirms.json` 结尾，永不命中，注入形同虚设；因此「交回分析应非零退出」这条断言任何实现都无法满足（命令在注入未生效时必然成功）。分析阶段登记的红灯原因（「交回分析不感知作废失败」）与真实原因（注入无效）不符。已用临时探针（不在 scripts/tests/ 测试树内，用后即删）实证：把 `matches` 改为可命中 tmp 源路径（如 `includes('confirms.json')`）后，注入生效——命令非零退出、报错含「作废失败」、条目保持开发中带原认领者、挂起记录保持 waiting；解除注入后重试成功（记录转 cancelled、条目退回已接受），即本单实现对 SC-03 的意图行为全部正确。已按流程 `run receipt --result returned` 交回分析修订该用例的注入形状；实现保留在工作区现场。

## 风险与边界

- **边界（不在本单范围）**：分析类挂起（`kind: "analyze"`、`state: "waiting"`）的拦截与闭环由 BUG-20261128-004 既有守卫处理，交回分析通路本次不新增对它的检查或作废；已上报待测试条目的人工直退已接受（REQ-20261204-005）走通用 `i_setStatus`，已有作废逻辑，不改。
- **行为不变量**：没有提交挂起的条目交回分析，行为与原先完全一致（`f_cancelCommitConfirmOnReturn` 对无记录 / 分析挂起 / 已闭环记录返回 null，零附带变化）；已作废（`cancelled`）或已闭环（`confirmed` / `resolved`）的记录不会被交回分析重新打开。
- **并发与半截状态**：作废在状态落盘之前执行——作废失败则条目保持开发中、挂起原样，不出现「已退回但挂起还在」的中间态；作废成功后即使后续步骤失败，残留的也只是「挂起已作废、条目未退回」，人工重试交回分析即可（作废幂等：`i_cancelCommitConfirm` 对 `cancelled` 记录返回 already-cancelled 不重复写）。
- **回放兼容**：存量数据里「条目已重新排队、旧挂起仍 waiting」的记录（本单修复前产生，如 REQ-20261216-017、BUG-20261216-020 遇到的现场），修复后不会再新增；存量残留仍需人工解除一次（或随该条目下次交回分析 / 退回作废），本单不做数据迁移。
