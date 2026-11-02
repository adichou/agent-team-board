# BUG-20261102-007 旧测试页签快照恢复后无选中页签

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-11-02T08:54:42.103Z

## 现象

浏览快照drawer.tab为旧名test-cases.md，刷新后详情打开但测试用例按钮aria-selected=false，无页签active。items.normalizeDrawerTab本可映射cases，app.normalizeDrawerTab只用drawerTabValid校验后原样返回旧名，导致激活找不到对应按钮。期望旧快照恢复到cases页签。按用户2026-11-02统一决定：单独排期，保留testing-domain drawerTabRules旧例，本轮不改产品。

## 复现步骤

1.

## 期望行为
