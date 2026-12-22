# BUG-20261222-013 收口零匹配确认不认参数化用例输出：带 with N test cases passed 的用例被误判零匹配

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：BUG-20261222-005（加展示名判定时，只认「… passed」一种输出前缀，没覆盖参数化用例的输出形态）
- 创建：2026-12-22T12:01:53.026Z

## 现象

BUG-20261222-005 的展示名判定只认「✔ Test \"展示名\" passed」这一种前缀。参数化用例（@Test(arguments:)）通过时输出「✔ Test \"展示名\" with N test cases passed」，前缀对不上，输出里又没有方法名，实际执行通过也被判零匹配。litenvi-swift BUG-20261221-001 现场：testClickDeliversMockSelection、testLiteNavigationLinkPresentsAndDismissesDestination、testLiteNavigationLinkUsesNativeLinkOutsideLiteApp 共 3 例。

## 复现步骤

现场：litenvi-swift 的 BUG-20261221-001 工作区。Swift 6.4.4，参数化用例形如 `@Test("文件导入按钮交付预设结果", arguments: […]) func testClickDeliversMockSelection(selection: FileImporterSelection)`，声明在 `extension LiteAppTests` 内。

1. 执行 `swift test --filter LiteUITests.LiteAppTests/testClickDeliversMockSelection`（合回前验证实际发出的命令）。
2. 输出：

   ```
   ✔ Test "文件导入按钮交付预设结果" with 3 test cases passed after 0.107 seconds.
   ✔ Test run with 1 test in 1 suite passed after 0.107 seconds.
   ```

   退出码 0，用例真实执行并通过。
3. 零匹配判定：输出里没有方法名；展示名能查到，但行是 `with 3 test cases passed`，不满足 `startsWith('✔ Test "…" passed')`。
4. 判「未在输出中确认执行」，补记零匹配失败，合回被拒。

同一现场受影响的 3 例：`testClickDeliversMockSelection`（LiteFileImporterTests.swift）、`testLiteNavigationLinkPresentsAndDismissesDestination`、`testLiteNavigationLinkUsesNativeLinkOutsideLiteApp`（LiteNavigationLinkTests.swift）。

## 期望行为

- **EXPECT-01 参数化用例的通过输出算已执行**：`✔ Test "展示名" with N test cases passed` 确认该登记方法已执行，不补记零匹配失败。
- **EXPECT-02 参数化用例的失败输出也算已执行**：`✘ Test "展示名" with N test cases failed` 同样确认已执行——「已执行」与「通过与否」分开，失败由命令退出码表达，不能因为认不出输出而报成零匹配。
- **EXPECT-03 部分用例失败不误放行**：参数化用例里只有部分 case 失败时，Swift Testing 会先出 `✘ Test case … recorded an issue` 再出汇总行；确认执行以带 `Test "展示名"` 的汇总行为准，单条 `Test case` 行不算整例执行确认。
- **EXPECT-04 护栏不变**：无 `with N test cases` 的普通用例输出、只用方法名确认、零匹配拦截三条口径不变；展示名仍须与登记方法源码里的 `@Test("…")` 字面一致，不做模糊匹配。
