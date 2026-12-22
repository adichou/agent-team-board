# BUG-20261222-013 收口零匹配确认不认参数化用例输出：带 with N test cases passed 的用例被误判零匹配

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-22T12:01:53.026Z

## 现象

BUG-20261222-005 的展示名判定只认「✔ Test \"展示名\" passed」这一种前缀。参数化用例（@Test(arguments:)）通过时输出「✔ Test \"展示名\" with N test cases passed」，前缀对不上，输出里又没有方法名，实际执行通过也被判零匹配。litenvi-swift BUG-20261221-001 现场：testClickDeliversMockSelection、testLiteNavigationLinkPresentsAndDismissesDestination、testLiteNavigationLinkUsesNativeLinkOutsideLiteApp 共 3 例。

## 复现步骤

1.

## 期望行为
