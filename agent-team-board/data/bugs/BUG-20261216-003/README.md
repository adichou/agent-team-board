# BUG-20261216-003 构建发布页在途防重用例 SC-BUILD-PUBLISH-03 失败：检查中占位按钮不再渲染 #bldRelGo，既有用例等待逻辑未适配

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T00:39:41.077Z

## 现象

合回后全量测试（提交 6c4e4e67）重跑 2 轮仍失败 scripts/tests/ui/build/build-publish.test.mjs 的 SC-BUILD-PUBLISH-03「检查在途防重与关闭保护」：用例等待 #bldRelGo 出现并断言 disabled，但 BUG-20261215-009 的修复把「检查中」占位按钮改为主按钮终态才渲染（过渡态不再复用 bldRelGo id），用例在过渡态等待超时报 element(s) not found。需适配用例等待逻辑以匹配新行为（或评估实现侧兼容），改动属用例适配需走条目流程。

## 复现步骤

1.

## 期望行为
