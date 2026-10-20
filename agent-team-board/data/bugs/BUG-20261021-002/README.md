# BUG-20261021-002 需求详情刷新后筛选和搜索恢复但详情内容被空态覆盖

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-20T17:40:51.496Z

## 现象

Playwright + litenvi-node SC-REQ-DETAIL-07：已接受档搜索条目，打开详情说明后刷新；筛选和搜索已恢复，但 #drawer h2 不存在，详情丢失。初步定位 app.boot 在 applyViewSnapshot 恢复详情之后调用 renderDrawerEmpty，后续签名相同不重绘。保留正确回归预期。

## 复现步骤

1.

## 期望行为
