# BUG-20261204-002 AI 分析 loop 人工终止后无法再开新一轮：终止标记没有清除入口，已接受条目进不了分析

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-03T17:27:35.915Z
- 分析：2026-12-04 手工补齐分析文档（本阶段只写条目文档，未使用 atb refine 命令）

## 问题现象

（用户报告）在任务面板对 AI 分析 loop 点「终止本轮」之后，再点「开始」不会恢复：子代理执行 atb refine next 一直返回 stop: aborted（提示「任务已终止：不再派发后续项」），atb refine check 显示 [aborted] 且 nextAction 为 stop。已接受的条目因此一直进不了分析。

（影响范围）分析 loop 一旦终止就永久卡死——终止标记只写不清，唯一的恢复办法是人工删改 runtime/refine/loop.json。登记时看板上有 4 条已接受条目（REQ-20260908-024、REQ-20260916-008、REQ-20261203-002、BUG-20261204-001）因此无法进入分析。

### 实测证据（2026-12-04 00:13 人工终止后，dev 分支 3b5f0e85）

- runtime/refine/loop.json 的内容是 aborted: true，abortedAt 为 2026-12-03T16:13:04.249Z。
- scripts/server.mjs 里 POST /api/refine/create（面板「开始」调用的接口）只返回提示词，不写 loop 状态。
- scripts/lib/refine-store.mjs 没有任何地方把 aborted 置回 false；对照开发侧 scripts/lib/batch.mjs 的 i_loopReset（约 864 行）在开始新一轮时会写入 aborted: false。
- 终止不影响在途运行交回执（回执路径不看终止标记），所以只有「重新开始」这一步卡住。

## 复现步骤

环境与前置数据：本仓库 dev 分支（实测 3b5f0e85 可复现）；看板已初始化；存在至少 1 条「已接受、未完善」的条目（可完善候选非空）；AI 分析 loop 正在运行（有在途的分析子代理）。

1. 在任务面板「AI 分析 loop」分区点「终止本轮」并二次确认（或直接调用 POST /api/refine/abort）。
2. 等在途子代理交回执（不等也可以复现，现象相同）。
3. 再点「开始 AI 分析 loop」（POST /api/refine/create）：接口返回 200 并带调度提示词，看起来新一轮已经开出。
4. 把调度提示词交给子代理执行 atb refine next --json。

出现问题的位置与结果：第 4 步返回 stop: aborted（「任务已终止：不再派发后续项」），atb refine check 显示 [aborted]、nextAction 为 stop——新一轮永远派发不出第一个条目，已接受条目进不了分析。

## 期望行为

对齐开发侧实时 loop 的既有口径（REQ-20261201-012 的 SPEC-03-4，面板用例 SC-14 / SC-15）：终止后可以再点「开始」开新一轮，并清除终止标记；之后 refine next 正常领取，refine check 回到 idle 或 running。

### EXPECT-01 终止后可以再点「开始」开新一轮，并清除终止标记

存在可完善候选时，面板「开始」（POST /api/refine/create）照常开新一轮：返回 200 与调度提示词，同时把 runtime/refine/loop.json 的终止标记清掉（aborted 变回 false，abortedAt 一并移除），面板不再显示「已终止」。

### EXPECT-02 清除终止标记后，派发与核对恢复正常

新一轮开始后：子代理执行 atb refine next 能正常领取已接受条目，不再返回 stop: aborted；atb refine check 的状态回到 running（有在途运行）或 idle（无在途运行），nextAction 不再因终止而是 stop。

### EXPECT-03 没有可完善候选或未点「开始」时，保持终止语义

- 没有可完善候选时点「开始」仍报「当前没有可完善候选…」错误、不开新一轮；此时终止标记保留不清除（设计决定：终止标记只在真正开出新一轮时清除，报错说明没有开出新一轮，不因一次无效点击悄悄解除人工终止；与开发侧「先拦截后重置」的顺序一致）。
- 终止后未点「开始」期间，atb refine next 仍返回 stop: aborted——后台残留的子代理调度不得自行恢复派发，终止必须由人工显式动作解除。

### EXPECT-04 终止后与再开新一轮后，在途运行回执不受影响（回归）

终止不改写、不清除在途运行记录；在途子代理照常交回执成功（回执路径不看终止标记），条目按既有口径流转；再开新一轮后，原运行记录保持原样，已完善的条目不会被新一轮重跑（除非走既有的重新接受口径）。

## 验收标准

以下逐条可核验，编号与 test-cases.md 的用例一一对应：

- AC-01（对应 EXPECT-01，用例 C01）：构造 aborted: true 且有可完善候选，点「开始」后 POST /api/refine/create 返回 200，runtime/refine/loop.json 的 aborted 为 false 且无 abortedAt，面板不再显示「已终止」。
- AC-02（对应 EXPECT-02，用例 C02）：AC-01 之后立即以子代理身份执行 atb refine next --json，不再返回 stop: aborted，能领到一条已接受条目并产生对应运行记录。
- AC-03（对应 EXPECT-02，用例 C03）：AC-01 之后执行 atb refine check，status 为 running（有在途）或 idle（无在途），不再是 aborted；nextAction 不再是 stop 加「任务已人工终止」提示。
- AC-04（对应 EXPECT-03，用例 C04）：aborted: true 且无可完善候选时点「开始」，返回「当前没有可完善候选…」错误、无调度提示词，loop.json 的 aborted 保持 true。
- AC-05（对应 EXPECT-03，用例 C05）：aborted: true 且未点「开始」时，atb refine next 仍返回 stop: aborted，不领取任何条目；atb refine check 仍报 aborted。
- AC-06（对应 EXPECT-04，用例 C06）：终止后未点「开始」期间，在途子代理交回执照常成功；再开新一轮后，原在途（已收尾）运行的记录不被改写或清除。

## 修复方向

见 design.md「修复方案」：让面板「开始」（/api/refine/create）在存在可完善候选、确定开出新一轮时清除终止标记，与开发侧 batch create 的 i_loopReset 对称；清除点不放在 refine next（否则后台残留调度会自动恢复派发）。并按本 README 的 EXPECT / 验收标准补用例守住「终止后再开始，refine next 可以领取」。
