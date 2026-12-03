# BUG-20261204-002 AI 分析 loop 人工终止后无法再开新一轮：终止标记没有清除入口，已接受条目进不了分析

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-03T17:27:35.915Z

## 现象

现象

在任务面板对 AI 分析 loop 点「终止本轮」之后，再点「开始」不会恢复：子代理执行 atb refine next 一直返回 stop: aborted（提示「任务已终止：不再派发后续项」），atb refine check 显示 [aborted] 且 nextAction 为 stop。已接受的条目因此一直进不了分析。

复现步骤

1. 让 AI 分析 loop 处于运行中（有在途的分析运行）。
2. 在面板点「终止本轮」，或调用 POST /api/refine /abort。
3. 等在途运行交回执后，再点「开始 AI 分析 loop」。
4. 子代理执行 atb refine next --json，观察到 stop: aborted。

预期行为

与 AI 开发 loop 一致（REQ-20261201-012 的 SC-14 / SC-15）：终止后可以再点「开始」开新一轮，并清除终止标记；之后 refine next 能正常领取，refine check 回到 idle 或 running。

实测（2026-12-04 00:13 人工终止后，dev 3b5f0e85）

- runtime/refine/loop.json 的内容是 aborted: true，abortedAt 为 2026-12-03T16:13:04.249Z。
- scripts/server.mjs 里 POST /api/refine/create（面板「开始」调用的接口）只返回提示词，不写 loop 状态。
- scripts/lib/refine-store.mjs 没有任何地方把 aborted 置回 false；对照开发侧 scripts/lib/batch.mjs 第 867 行在开始新一轮时会写入 aborted: false。
- 终止不影响在途运行交回执（回执路径不看终止标记），所以只有「重新开始」这一步卡住。

影响

分析侧一旦终止，只能靠人工删改 runtime/refine/loop.json 才能恢复。登记时看板上有 4 条已接受条目（REQ-20260908-024、REQ-20260916-008、REQ-20261203-002、BUG-20261204-001）因此无法进入分析。

修复方向（供参考）

让面板「开始」（/api/refine/create）在队列非空时清除终止标记，并补一条用例：终止后再开始，refine next 可以领取。

## 复现步骤

1.

## 期望行为
