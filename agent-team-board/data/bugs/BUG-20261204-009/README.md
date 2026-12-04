# BUG-20261204-009 文档右键的讨论菜单无法打开（右键报错，讨论引用复制不可用）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-04T14:16:39.503Z

## 现象

在需求或 Bug 详情的文档页签里右键，应弹出自定义菜单并提供「💬 讨论」复制引用入口；现在右键后菜单不出现，页面控制台报 TypeError：f_applicationActions().app.docContextAvailable is not a function。原因：REQ-20261201-005（提交 3d417870）删除讨论模块时把 actions/app.mjs 里的 docContextAvailable 一并删除，但 scripts/web/app.js 第 2970 行的右键处理仍在调用它。影响：文档内右键讨论引用功能完全不可用，scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs SC-48 与 requirements-detail.test.mjs SC-REQ-DETAIL-09、SC-REQ-DETAIL-15 三条已登记用例失败。修复建议：恢复 docContextAvailable 判定（或在 app.js 用等价本地判定替代），恢复右键菜单。

## 复现步骤

1.

## 期望行为
