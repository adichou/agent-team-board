# 设计 — BUG-20261102-009 AI分析任务搜索后未立即刷新队列与记录

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

引入来源：REQ-20260907-004（经 `atb list` 核验真实存在）。任务搜索上线的 `runSearch` / `clearSearch`
runs 分支重绘守卫只认 `state.batchData`（开发批次）；REQ-20260908-020 重构批量流程时并入的
AI 分析（refine）面板同样在渲染时消费 `state.search.q` 前端过滤，但该守卫未随其扩展，
仅有分析批次时搜索 / 清空不触发重绘。

## 根因分析

`scripts/web/actions/board.mjs` `createBoardInteractionActions` 内：

- `runSearch()`（view === 'runs' 分支）与 `clearSearch()` 均为
  `if (state.batchData) { state.batchSig = ''; renderBatchDrawer(); }`。
- 任务页两类面板都在渲染时消费搜索词做前端过滤（REQ-20260907-004）：
  开发面板 `renderZcodeBatchPanel` / AI 分析面板 `renderRefinePanel`（后者数据在
  `state.refine.data`，队列 `pendingQueueHtml(…, { q })`、记录 `runAttemptsHtml(…, q)`）。
- 仅有分析批次时 `state.batchData` 为 null，搜索 / 清空既不重绘抽屉也不清轮询签名，
  队列与记录滞留过滤前内容；要等下一次「数据本身变化」的轮询（签名变化）才可能恢复，
  数据静态时永不更新。

## 方案

在 `createBoardInteractionActions` 内新增共用重绘步骤 `repaintTaskPanelsForSearch()`：
`state.batchData` 在场清 `state.batchSig`、`state.refine.data` 在场清 `state.refine.sig`，
任一在场即 `renderBatchDrawer()` 整抽屉重绘；`runSearch` runs 分支与 `clearSearch` runs 分支
改为调用该步骤（runs 视图守卫上移到调用点）。签名清零沿用开发批次既有口径（下一次轮询
强制重绘一次），开发批次路径行为不变；AI 总结 / AI 翻译面板不消费搜索词，不纳入重绘。

**开源选型（REQ-20260909-015）**：本单为前端既有交互链路的条件修复，无新依赖引入；
无合适开源库（问题域是本项目自有的 state/渲染回调契约，非通用能力），不创建 licenses.md。

## 风险与边界

- 仅有开发批次 / 双批次并存：行为与修复前一致（batchSig 清零 + 重绘），伴生回归钉住。
- 两类批次数据都不在场：维持现状不重绘（`#batchDrawer` 此时无批次内容可过滤），
  由用例钉住「不误触重绘」。
- 轮询签名清零只影响下一次轮询多渲染一次（幂等重绘），不改变数据收敛语义
  （`refreshBatchData` / `refreshRefineData` 载荷照常覆盖 state）。
- 搜索竞态防护（s.seq）与快照落盘（saveViewSnapshot）链路不动。
