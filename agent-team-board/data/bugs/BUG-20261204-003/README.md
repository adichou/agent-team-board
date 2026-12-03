# BUG-20261204-003 分析 loop 人工终止后无法开新一轮：aborted 标记无清除路径，refine next 永久拒绝派发

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-03T18:27:51.155Z

## 现象

人工终止一轮 AI 分析后（看板「终止」或 atb refine abort），refine next 永远返回「未派发：任务已终止：不再派发后续项」，剩余已接受条目无法再进入分析，新开调度会话也不行。开发侧对称场景已处理：/api/batch/create 启动即调 i_loopReset 清除 dispatch/loop.json 的终止标记（SPEC-03-4 明确允许终止后再开新一轮）；分析侧 /api/refine/create 不重置 runtime/refine/loop.json，且 i_nextRefineItemLoop 在 aborted 时直接拒绝（refine-store.mjs），全仓不存在任何清除 refine loop 终止标记的代码路径。预期：与分析侧「领取即开新一轮」语义一致，终止后应能开新一轮（启动时清除终止标记或提供 atb refine reset）。

## 复现步骤

1.

## 期望行为
