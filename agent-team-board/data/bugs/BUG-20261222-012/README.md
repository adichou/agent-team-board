# BUG-20261222-012 收口零匹配确认按目标首个文件查展示名：同目标其他文件里带 @Test 标题的用例被误判零匹配

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：BUG-20261222-005（修「带 @Test 标题的用例被误判零匹配」时加了展示名判定，但查展示名只读测试目标分组里的第一个登记文件）
- 创建：2026-12-22T12:01:52.584Z

## 现象

BUG-20261222-005 修复合回前验证时，查 Swift Testing 展示名只用测试目标分组里第一个登记文件（worktree-verification.mjs 的 group.file），同一目标其他文件里带 @Test 标题的用例查不到展示名，输出里只有展示名、没有方法名，于是实际跑过且通过也被判零匹配。litenvi-swift BUG-20261221-001 现场：ViewEndpointHubTests 的 4 例（ViewEndpointHubTests.swift）用正确过滤实参执行通过，仍被拒。

## 复现步骤

现场：litenvi-swift 的 BUG-20261221-001 工作区（已同步 dev）。登记用例分属同一测试目标 `LiteUITests` 下的多个文件，登记顺序里 `Tests/Library/LiteUITests/LiteAppTests.swift` 排在最前，所以分组的 `group.file` 是它。

1. 执行 `swift test --filter LiteUITests.ViewEndpointHubTests/testUpdateMountAcceptsOnlyCurrentSession`（合回前验证实际发出的命令，suite 链正确）。
2. 输出含 `✔ Test "挂载更新仅接受当前会话" passed`，退出码 0——用例真实执行并通过。
3. 合回前验证做零匹配判定：输出里没有方法名 `testUpdateMountAcceptsOnlyCurrentSession`，转而查展示名，但查的是 `LiteAppTests.swift`（该方法在 `ViewEndpointHubTests.swift`），查不到，返回 null。
4. 判定「未在输出中确认执行」，补记失败结论：`… 零匹配：登记方法 testUpdateMountAcceptsOnlyCurrentSession 未在输出中确认执行（命令退出码 0）`，合回被拒。

最小对照：用 atb 自己的 `i_swiftDisplayNameOf` 以正确文件 `ViewEndpointHubTests.swift` 查同一方法，返回展示名「挂载更新仅接受当前会话」；以 `LiteAppTests.swift` 查则返回 null。

同一现场受影响的 4 例（都在 `ViewEndpointHubTests.swift` 的 `@Suite struct ViewEndpointHubTests` 内）：`testUpdateMountAcceptsOnlyCurrentSession`、`testInspectReportsMissingAndUnresponsiveEndpoints`、`testVisitIgnoresReplyFromAnotherSession`、`testLaunchIsolatesMountedEndpointsBetweenSessions`。

## 期望行为

- **EXPECT-01 展示名按登记方法自己所在的文件查**：零匹配判定查展示名时，用该条 `code-ref-swift` 登记的 `path`，不用目标分组的第一条路径。上例输出应确认 `testUpdateMountAcceptsOnlyCurrentSession` 已执行，不补记零匹配失败。
- **EXPECT-02 类型链与展示名用同一个文件**：过滤实参的类型链本来就按登记路径推导（BUG-20261221-011），展示名查找应与它取同一路径，同一目标多文件登记时每个方法各查各的文件。
- **EXPECT-03 护栏不变**：只用方法名就能确认执行的无标题用例、查不到展示名时回退按方法名确认、「退出码 0 但无执行记录判失败」的零匹配拦截，三者口径都不变；同目标单文件登记的既有行为不变。
- **EXPECT-04 同步体与异步体一致**：`i_runCloseoutChecks` 与 `i_runCloseoutChecksAsync` 两条路径同一修法，不出现一处修一处漏。
