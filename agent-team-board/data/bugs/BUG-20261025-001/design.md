# 设计 — BUG-20261025-001 batch check 与 batch next 对「待人工确认提交」挂起的判定不一致

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20260914-001（经 `atb list` 核验真实存在）

归因依据：REQ-20260914-001（提交 e3ed1c5）为 `nextItem` 增加了以确认账本 `waitingDevelopConfirm` 记录为准的挂起守卫（人工恢复领取也不放行），而 `checkBatch` 只在 `batch.pauseRequested` 分支内引用账本记录拼提示文案、stop 判定本身仍以 `pauseRequested` 标志为准——两入口的判定口径自该版本起分叉。

## 根因分析

挂起是否阻塞领取有两个可能的事实源：

1. 确认账本（`runtime/confirms/confirms.json`）中 kind=develop、state=waiting 的记录（`waitingDevelopConfirm`）——权威事实源，`nextItem` 以此为准；
2. 批次账本上的 `batch.pauseRequested` 标志——挂起声明时的伴生状态，可被人工「暂停→恢复」（`pauseBatch(id,false)`）单独清掉。

`nextItem` 先看账本记录再看标志（记录 waiting 一律 stop=paused，与标志无关）；`checkBatch` 只看标志。当人工在确认未闭环时点了「恢复后续领取」，标志被清、记录仍 waiting：

- `nextItem` → stop=paused「队列挂起：<条目> 待人工确认提交…」（正确）；
- `checkBatch` → 标志已清 → 落到剩余盘点 → 返回 `nextAction=continue`（误报）。

调度员依据 check 继续派发，子代理到 next 才被拒，产生空派发——即批次 batch-20261025-120 现场两个子代理报告的现象（现场挂起条目 REQ-20261024-001，自动提交不完整）。

同理，标志被清且剩余为 0 时，`checkBatch` 的「队列取空」分支还会把挂起中的批次就地置 finished 并提示「可启动新一轮」，进一步把调度员引向新建批次；新建批次的 `pauseRequested` 天然为 false，误报 continue 的面扩大到新批次（next 对任何批次都会被账本记录拦下）。

## 方案

**开源选型（REQ-20260909-015）**：无合适开源库可复用——这是本产品内部两个入口对同一挂起的判定口径一致性问题，非通用能力，引入成本高于自研；故为库内一行级口径对齐修复。

`checkBatch`（scripts/lib/batch.mjs）与 `nextItem` 的挂起守卫同口径：

- 函数顶部一次读取 `waitingDevelopConfirm(dataDir)`；
- 新增独立分支置于 `abortRequested` 之后、`pauseRequested` 之前（挂起是比普通暂停更具体的原因，提示须直达确认入口）：`nextAction='stop'`，notice 与 `nextItem` 挂起分支逐字一致（阻塞条目 + 原因 + Status Board「待人工确认」入口）；
- `pauseRequested` 分支退化为纯人工暂停提示（原分支内 `waitingConfirm ? … : …` 双文案收敛为单一文案）；
- 挂起分支先于「队列取空」判定（与 next 一致）：挂起期间不就地把批次置 finished，不给「可启动新一轮」误导；确认闭环（resolved）后记录不再 waiting，check 按批次真实状态与剩余可领取条目重新计算动作。

不修改 `nextItem`、确认账本与状态机；check 仅变保守（continue → stop），不新放开任何派发路径。

## 风险与边界

- `batch check` / `batch summary` / 面板 `/api/batch/current` 均经 `checkBatch` 取动作：行为只会从「误报 continue」收敛为「如实 stop」，原有在途（needs_attention）、人工终止、人工暂停、队列取空、依赖受阻各分支语义与提示不变。
- 任务面板的挂起横幅与「已请求暂停」旗标分别来自确认账本与 `b.pauseRequested`，不消费 check notice，界面无回归；改动文案均为 CLI 输出，不涉 i18n 界面文案。
- 载荷上限自检（≤2 KiB）保留：挂起原因声明时已按 REASON_MAX_CHARS 截断，常规路径不触顶；超限仍抛错（不静默截断）。
- 范围外已识别的同构隐患（不在本单修，另行登记）：完善（analyze）队列 `checkRefineBatch` 对「待人工确认分析」同样只看 `pauseRequested` 标志，与 `nextRefineItem` 的账本守卫存在同款分叉。
