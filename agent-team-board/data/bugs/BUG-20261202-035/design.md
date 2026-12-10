# 设计 — BUG-20261202-035 变异测试窗口实现核查按单号比对导致漏报

## 引入来源（源单）

- 引入来源：BUG-20261201-011（窗口实现核查机制本身；其按「文件名单号 === 实现提交单号」比对的过滤条件造成本漏报）

## 根因分析

scripts/lib/cron-tasks.mjs 第 3.5 步用 `f_implItemIdOfCommit` 收集窗口实现提交单号集合，再用 `f_itemIdOfTestFile` 解析候选文件单号，二者必须相同才复验。两处缺口：

1. 跨单号修订：实现 REQ-A 时顺手修订 BUG-B 的用例文件（本仓常见），文件名单号 BUG-B 在实现单号集合里只有 REQ-A，对不上 → 整份跳过。
2. 路径限制：`f_implItemIdOfCommit` 要求触及 scripts/ 非测试源码才认实现提交，hooks/、package.json 等真实实现改动不算 → 同样跳过。

两者方向一致：核查把「宁误报不漏报」的初衷做反了——过滤条件过强，宁可漏报。

## 方案

收紧过滤条件为「触发证据」口径（只改 cron-tasks.mjs 窗口核查段）：

1. 记录每笔窗口提交触及的测试文件集合（feat/fix 与 test/doc 都记）；对候选文件，若窗口内任何一笔 feat:/fix: 提交触及它 → 直接进入复验（EXPECT-01）。
2. `f_implItemIdOfCommit` 的 touchesSource 判断放宽为「触及 scripts/tests/ 之外的任何路径」（含 hooks/、package.json、根配置），implItemIds 集合含义不变（EXPECT-02，同时保证按单号兜底核查的准确性）。
3. 无 feat/fix 触及时维持现行按单号兜底核查（EXPECT-03 护栏）；其余判定与提单机制不动（EXPECT-04）。

## 风险与边界

- 放宽后复验量略增（跨单号修订、hooks 实现两类文件重新进入复验），可接受——复验跑绿无副作用。
- doc-only 提交（纯文档）不触发复验，避免发布文档轮误触发。

**开源选型（REQ-20260909-015）**：本单不引入新开源库，无 licenses.md。
