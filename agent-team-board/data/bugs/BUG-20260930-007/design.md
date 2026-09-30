# 设计 — BUG-20260930-007 queryProcessing 判定已废弃的 processed 字段，VALID 构建永远判为处理中

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20260929-004（`atb show` 核验存在，in-progress）——`queryProcessing`（scripts/lib/release-apple.mjs:1000-1011）由该需求引入，完成判定写为 `attrs.processed === true`。排查过程：2026-09-30 用 raw JWT 直查 ASC `/v1/builds`，真实响应 attributes 只含 `processingState` 枚举（实测 `VALID`）、无 `processed` 字段——Apple 已将该布尔迁移为枚举，旧字段引用从未在真实响应上验证过。

## 根因分析

ASC builds 资源的 `processed` 布尔字段已废弃，现行字段为 `processingState` 枚举（PROCESSING / VALID / INVALID）。`queryProcessing` 以 `attrs.processed === true` 判定完成——真实响应中该值恒为 `undefined`，VALID 构建永远落入"继续等待"分支，轮询至 10 分钟超时；INVALID 分支顺带依赖的 `processingState === 'INVALID'` 倒是现行字段（该分支行为正确），仅完成判定坏。

## 方案

判定改为以 `processingState` 为准（一行级）：

```js
const st = attrs.processingState;
return st === 'VALID'
  ? { state: 'VALID' }
  : { state: st === 'INVALID' ? 'INVALID' : 'PROCESSING', reason: st === 'INVALID' ? (attrs.processingError || 'Apple 处理失败') : null };
```

测试（TDD，先红后绿）：真实形态响应桩（`processingState` 各枚举值、缺字段、空列表 / 非 200）断言返回 state；既有用例不回归。

**开源选型（REQ-20260909-015）**：自研（理由：字段判定一行级改动，无引入库必要，引入成本高于自研）。

## 风险与边界

- `processingState` 为现行 ASC 字段（2026-09-30 实测）；若 Apple 再度调整，如实报错即可（现有"尚不可见"语义兜底）；
- 未知枚举值（未来新增状态）按 PROCESSING 处理，维持等待语义。

