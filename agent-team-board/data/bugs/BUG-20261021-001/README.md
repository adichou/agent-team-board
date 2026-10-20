# BUG-20261021-001 需求列表刷新后排序选择器为空，未回显已记忆排序

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-20T17:30:45.208Z

## 现象

Playwright + litenvi-node 真实页面复现：选择单号排序 id-asc，列表排序和 localStorage 正常；刷新完整页面后 #reqSort.value 为空，未回显 id-asc。SC-REQ-LIST-04 保留正确预期。初步定位 scripts/web/app.js 的 reqSortSel.value 在 action bridge 初始化 state 之前赋值，boot 后未同步选择器。

## 复现步骤

1.

## 期望行为
