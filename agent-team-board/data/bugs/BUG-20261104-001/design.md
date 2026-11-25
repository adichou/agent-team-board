# 设计 — BUG-20261104-001 checkRefineBatch 与 nextRefineItem 对「待人工确认分析」挂起的判定不一致

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20260914-001（经 `atb list` 核验真实存在）

归因依据：与 BUG-20261025-001 同源。REQ-20260914-001（提交 e3ed1c51）为 `nextRefineItem` 增加了以确认账本 `waitingAnalyzeConfirm` 记录为准的挂起守卫（stop=paused「分析队列挂起：…」，与标志无关），而同一提交里的 `checkRefineBatch` 只在 `batch.pauseRequested` 分支内引用账本记录拼提示文案、stop 判定本身仍以标志为准——两入口的判定口径自该版本起分叉。BUG-20261025-001 修复 batch 侧（提交 d0ff4346）时已在其 design.md「风险与边界」把 refine 侧同款分叉登记为范围外同构隐患并立本单。

## 根因分析

「待人工确认分析」挂起是否阻塞领取有两个可能的事实源：

1. 确认账本（`runtime/confirms/confirms.json`）中 kind=analyze、state=waiting 的记录（`waitingAnalyzeConfirm`）——权威事实源，`nextRefineItem` 以此为准（waiting 一律 stop=paused；confirmed 表示答案已回传、条目重排队首续跑，不阻塞）；
2. 批次账本上的 `batch.pauseRequested` 标志——hold 声明时的伴生状态（`declareRefineHold` 置 true），可被人工「暂停→恢复」（`pauseRefineBatch(id, false)`）单独清掉，也可在确认闭环（`resumeAfterAnalysisConfirm`）时解除。

`nextRefineItem` 先看账本记录再看标志（判定顺序：终止 → 挂起 → 暂停 → 满槽 → 取空收尾）；`checkRefineBatch` 只看标志（顺序：终止 → 暂停（分支内按有无 waiting 记录拼双文案）→ 取空 → 满槽）。当人工在确认未闭环时执行了「暂停→恢复」：

- `nextRefineItem` → stop=paused「分析队列挂起：<条目> 待人工确认分析…」（正确拦截）；
- `checkRefineBatch` → 标志已清 → 落到剩余盘点 → 还有可领候选时返回 `nextAction=continue`（误报，空派发根因）；候选取空时落入取空分支，就地置 finished 并提示「本轮完善队列已处理完毕」（误导收工/开新轮，而 next 对任何批次都被账本记录拦下）。

伴生表现：标志还在时两入口都停止派发，但文案首词不同（check「分析队列已暂停：…」vs next「分析队列挂起：…」）——check 的挂起文案藏在 pauseRequested 分支内拼装，天然无法与 next 的独立分支逐字一致。

## 方案

**开源选型（REQ-20260909-015）**：无合适开源库可复用——这是本产品内部两个入口对同一挂起的判定口径一致性问题，非通用能力，引入成本高于自研；故为库内一行级口径对齐修复（与 BUG-20261025-001 对 checkBatch 的修复同法）。

`checkRefineBatch`（scripts/lib/refine-store.mjs）与 `nextRefineItem` 的挂起守卫同口径：

- 函数内一次读取 `waitingAnalyzeConfirm(dataDir)`（置于现有分支判定前）；
- 新增独立挂起分支，位置与 next 的判定顺序对齐——`abortRequested` 之后、`pauseRequested` 之前、先于「队列取空」与满槽判定：`nextAction='stop'`，notice 与 `nextRefineItem` 挂起分支逐字一致（阻塞条目 + 原因 + Status Board 任务页「待人工确认」作答入口）；
- 挂起期间不落「队列取空」分支：不就地置 finished、不给「已处理完毕」提示；
- `pauseRequested` 分支退化为纯人工暂停提示（原分支内 `waitingAnalyze ? … : …` 双文案收敛为单一文案「已暂停后续领取（在途执行不受影响）」，与 next 的暂停分支文案口径一致）；
- 确认闭环（记录离开 waiting）后，check 按批次真实状态与剩余可领取条目重新计算动作，不残留挂起提示。

不修改 `nextRefineItem`、确认账本与状态机；check 仅变保守（continue → stop），不新放开任何派发路径。

## 风险与边界

- `refine check` / `refine summary` 的核对视图与看板任务模块的后端数据同源（`checkRefineBatch`）：行为只会从「误报 continue」收敛为「如实 stop」；在途满槽（needs_attention）、人工终止、纯人工暂停、队列取空各分支语义与提示不变。
- 看板任务页的挂起卡片与「已请求暂停」标识分别来自确认账本与 `b.pauseRequested`，不消费 check 的 notice，web 前端无回归；改动文案均为 CLI 与核对响应输出，不涉 scripts/web/i18n.js 界面文案。
- 满槽 + 挂起并存（标志已被清）时，check 从 needs_attention 收敛为 stop+挂起提示——与 next 的判定顺序（挂起先于满槽）一致，属对齐而非回归；调度员被引导先处理人工确认而不是等待回执补派。
- 核对响应体积上限（≤2 KiB）保留：挂起原因在声明时已按 REASON_MAX_CHARS 截断，常规路径不触顶；超限仍抛错（不静默截断）。
- 范围外（不在本单修）：`batch` 开发队列侧已由 BUG-20261025-001 修复，无对应遗留；core.mjs 的项目级 `waitingDevelopConfirm` 防呆只覆盖 develop 侧，analyze 侧的项目级防呆口径如有缺口另行评估。


## 本轮分析交接（2026-11-24）

本轮从 CLI 实测复现了核对与领取的分叉，未实现业务修复。README 已改为问题现象、复现步骤、预期行为三段，补上经实际条目和提交核验的引入来源。原测试 6 例输入及断言均保留；原 SC-01 会先在“暂停标志仍存在时的提示文案”处失败，因此增加独立 SC-07，直接复现清除标志后 check 误报 continue，不靠重排或弱化断言绕开前置红灯。

测试登记仅保留 SC-01、SC-07、SC-02、SC-03 四个新行为断言红灯，每项引用实际文件和具名方法；另三项既有恢复、纯暂停和终止护栏仍实际运行但不登记为本单新红灯。先在 test-cases.md 写了影响清单，再新增 SC-07。本 Bug 不修改前端页面；ui 分区是复用 i_openBoard 启动/导航及隔离世界，CLI 为本单行为入口，不要求新增产品界面或交互演示。

实测命令：`node --test scripts/tests/ui/tasks/refine-check-hold-bug-20261104-001.test.mjs`。首次 6 例 3 红 3 绿，末次 7 例 4 红 3 绿，均无取消、跳过或待办。四个失败均为 ERR_ASSERTION：SC-07 实际 continue；SC-01 实际文案以“分析队列已暂停”开头；SC-02 实际 needs_attention；SC-03 实际提示处理完毕。初始与末次 `npm run lint` 均退出 0，零错误、零警告。过程日志为本机 `/tmp/refine-3-bug1104-tests.log`、`/tmp/refine-3-bug1104-tests-final.log`、`/tmp/refine-3-bug1104-lint-final.log`，不作为交付文件。

依赖沿用已有 litenvi-node 0.1.0（file:../litenvi-node），本项目实际解析成功。通过 mock-agent 运行完整生产 CLI，文件/Git/HTTP 由既有 lite 门面控制；没有 Mock 业务函数、直写运行状态、引入库或修改测试环境 helper。取消、超时不属于同步 check 的新增合同；默认原因和响应体积上限尚无单独新用例，未宣称覆盖。

开发入口：对齐 scripts/lib/refine-store.mjs 中核对入口的挂起判定位置及提示，与领取入口一致；保持原确认状态机和 next 的拒绝行为。只运行 lint 与上述关联文件，修复后应由四处红灯转绿并保持三个护栏绿灯。本轮不生成 test-report.md、不 claim/report、不提交代码或变更条目状态。
