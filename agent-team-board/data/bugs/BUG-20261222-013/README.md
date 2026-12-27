# BUG-20261222-013 收口零匹配确认不认参数化用例输出：带 with N test cases passed 的用例被误判零匹配

- 状态：已接受（AI 分析完善中，完善后自动转入计划）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：BUG-20261222-005（加展示名判定时，只认「… passed」一种输出前缀，没覆盖参数化用例的输出形态）
- 创建：2026-12-22T12:01:53.026Z

## 问题现象

BUG-20261222-005 的展示名判定只认「✔ Test "展示名" passed」这一种前缀。参数化用例（@Test(arguments:)）通过时输出「✔ Test "展示名" with N test cases passed」，前缀对不上，输出里又没有方法名，实际执行通过也被判零匹配。litenvi-swift BUG-20261221-001 现场：testClickDeliversMockSelection、testLiteNavigationLinkPresentsAndDismissesDestination、testLiteNavigationLinkUsesNativeLinkOutsideLiteApp 共 3 例。

影响面：合回前验证与合回后复验（`scripts/lib/worktree-verification.mjs` 的零匹配确认）在展示名分支认不出该形态，退出码 0 也会补记「零匹配」失败结论，真实通过的条目合回被拒——Swift 条目只要登记了参数化用例就会在收口环节卡住，只能人工干预。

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

## 预期行为

- **EXPECT-01 参数化用例的通过输出算已执行**：`✔ Test "展示名" with N test cases passed` 确认该登记方法已执行，不补记零匹配失败。
  - 验收说明：合回前验证 / 合回后复验对登记的参数化用例发出 swift 范围命令，退出码 0 且输出含 `✔ Test "展示名" with N test cases passed`（N 为正整数）时，不补记零匹配失败结论、条目按登记用例通过合回；同一输入修复前会补记「零匹配：登记方法 … 未在输出中确认执行」并合回被拒。判定仍要求展示名与登记方法源码里的 `@Test("…")` 字面一致。
- **EXPECT-02 参数化用例的失败输出也算已执行**：`✘ Test "展示名" with N test cases failed` 同样确认已执行——「已执行」与「通过与否」分开，失败由命令退出码表达，不能因为认不出输出而报成零匹配。
  - 验收说明：展示名分支对 `✘ Test "展示名" with N test cases failed`（N 为正整数）返回「已确认执行」；零匹配失败结论只在「退出码 0 且没有该方法的已执行确认」时补记——已执行确认成立时不得因「失败」形态再报零匹配，真实的用例失败仍由非 0 退出码按失败留痕。
- **EXPECT-03 部分用例失败不误放行**：参数化用例里只有部分 case 失败时，Swift Testing 会先出 `✘ Test case … recorded an issue` 再出汇总行；确认执行以带 `Test "展示名"` 的汇总行为准，单条 `Test case` 行不算整例执行确认。
  - 验收说明：输出同时含 `✘ Test case … recorded an issue` 单条行与 `✘/✔ Test "展示名" with N test cases …` 汇总行时，确认依据是汇总行；只有 `Test case` 单条行、没有带 `Test "展示名"` 汇总行的输出仍判未确认（零匹配拦截不放松）。展示名仍须与登记方法源码字面一致，不做模糊匹配。
- **EXPECT-04 护栏不变**：无 `with N test cases` 的普通用例输出、只用方法名确认、零匹配拦截三条口径不变；展示名仍须与登记方法源码里的 `@Test("…")` 字面一致，不做模糊匹配。
  - 验收说明：既有护栏用例（`scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs` 的显示名放行 / 拒绝两例）与零匹配拦截既有用例在本单修复后行为不变；`✔/✘ Test "展示名" passed|failed`（无 with N test cases）与按方法名确认的路径不因本单改动而变化。

### 界面展示

不涉及界面改动：本单只调整 Swift 测试输出的执行确认判定（`i_swiftRangeExecuted` 展示名分支的输出形态识别），看板界面、命令输出样式均无任何变化。
