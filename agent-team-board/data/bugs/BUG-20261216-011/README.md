# BUG-20261216-011 移除 confirming 待测试泳道后引用它的既有用例在 dev 最新失败

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T05:14:54.347Z

## 现象

问题现象：dev 最新（46ac09064，REQ-20261215-003 终版「已合入成为独立状态」）把看板泳道从 ['submitted','accepted','planned','developing','confirming','done'] 改为无 confirming 的六档（已上报未合入条目归 developing），但未同步修订引用旧泳道的既有测试用例，dev 最新上这些用例全部红灯。复现：在 dev 最新（aea576947）跑 node --test scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs，SC-01～SC-04 共 4 例全部在 i_lane(f, 'confirming') 处超时（waiting for #filterBar [data-filter="confirming"]，chip 不存在）；BUG-20261215-020 的 swift-review-changes 两例同因失败（该单已按用例过时另行交回分析修订，不在本单范围）。REQ-20261215-003 自己的 merged-status 用例带 chip 存在性守卫不受影响。预期行为：引用已移除泳道的既有用例与新泳道模型一致——已上报未合入条目用 developing 档导航；修订应走各归属条目的分析轮（用例保护不允许开发轮代改他人已确认用例），修订后 dev 全量恢复绿。

## 复现步骤

1.

## 期望行为
