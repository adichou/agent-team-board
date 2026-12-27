# BUG-20261222-012 收口零匹配确认按目标首个文件查展示名：同目标其他文件里带 @Test 标题的用例被误判零匹配

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：BUG-20261222-005（修「带 @Test 标题的用例被误判零匹配」时加了展示名判定，但查展示名只读测试目标分组里的第一个登记文件）
- 创建：2026-12-22T12:01:52.584Z

## 现象

BUG-20261222-005 修复合回前验证时，查 Swift Testing 展示名只用测试目标分组里第一个登记文件（worktree-verification.mjs 的 group.file），同一目标其他文件里带 @Test 标题的用例查不到展示名，输出里只有展示名、没有方法名，于是实际跑过且通过也被判零匹配。litenvi-swift BUG-20261221-001 现场：ViewEndpointHubTests 的 4 例（ViewEndpointHubTests.swift）用正确过滤实参执行通过，仍被拒。

（以上是登记时的现象描述。以下为分析阶段已核实的事实。）

**根因一句话**：登记用例按「测试目标」分组时，分组里只记了该目标下**第一条**登记的文件路径（`i_closeoutCases` 建组时 `file: ref.path` 只赋值一次），而「方法 → 包裹类型链」是逐方法记的（BUG-20261221-011）；零匹配判定查展示名时却拿整组共用的 `group.file` 去查——方法只要登记在目标的其他文件里，展示名就在错误的文件里找，查不到就回 null，输出里只剩展示名没有方法名，V1 模式又只认方法名或展示名，于是「已执行且通过」被零匹配拦截拒掉。BUG-20261222-005 验证时用的包恰好单文件登记，没有暴露这个缺口。

**最小对照**（本工作区探针实测，`i_swiftDisplayNameOf` 只读调用）：同一测试目标 `LiteUITests` 下两个文件——用分组首文件 `LiteAppTests.swift` 查 `testUpdateMountAcceptsOnlyCurrentSession` 的展示名返回 `null`（该方法在 `ViewEndpointHubTests.swift`）；用方法自己所在文件查则返回 `@Test` 标题「挂载更新仅接受当前会话」。

**受影响入口**（`f_swiftZeroMatch` 的两个调用点反查，均在 worktree-verification.mjs）：合回前验证（`i_runCloseoutChecks`，atb CLI 上报收口与 `atb loop mergeback` 走同步体）与合回后复验、看板「确认并继续」重试合回（`i_runCloseoutChecksAsync`，服务端后台执行）。分析红灯核验（refine-verification）与看板单跑（case-run）不走这条零匹配判定，不受影响。

## 复现步骤

现场：litenvi-swift 的 BUG-20261221-001 工作区（已同步 dev）。登记用例分属同一测试目标 `LiteUITests` 下的多个文件，登记顺序里 `Tests/Library/LiteUITests/LiteAppTests.swift` 排在最前，所以分组的 `group.file` 是它。

1. 执行 `swift test --filter LiteUITests.ViewEndpointHubTests/testUpdateMountAcceptsOnlyCurrentSession`（合回前验证实际发出的命令，suite 链正确）。
2. 输出含 `✔ Test "挂载更新仅接受当前会话" passed`，退出码 0——用例真实执行并通过。
3. 合回前验证做零匹配判定：输出里没有方法名 `testUpdateMountAcceptsOnlyCurrentSession`，转而查展示名，但查的是 `LiteAppTests.swift`（该方法在 `ViewEndpointHubTests.swift`），查不到，返回 null。
4. 判定「未在输出中确认执行」，补记失败结论：`… 零匹配：登记方法 testUpdateMountAcceptsOnlyCurrentSession 未在输出中确认执行（命令退出码 0）`，合回被拒。

同一现场受影响的 4 例（都在 `ViewEndpointHubTests.swift` 的 `struct ViewEndpointHubTests` 内）：`testUpdateMountAcceptsOnlyCurrentSession`、`testInspectReportsMissingAndUnresponsiveEndpoints`、`testVisitIgnoresReplyFromAnotherSession`、`testLaunchIsolatesMountedEndpointsBetweenSessions`。

## 期望行为

按验收口径拆成四条预期行为（EXPECT 编号供用例文档与场景登记引用）。核心口径一句话：**零匹配判定查展示名时，按该条登记引用自己的文件（`code-ref-swift` 的 `path`）查，不再用目标分组的第一条路径**；查到展示名后输出里出现 `✔ Test "<展示名>" passed`（或 `✘ … failed`）即认已执行，其余口径一律不变。

- **EXPECT-01 展示名按登记方法自己所在的文件查**：零匹配判定查展示名时，用该条 `code-ref-swift` 登记的 `path`，不用目标分组的第一条路径。【前置环境】同一测试目标 `LiteUITests`（Package.swift 声明 path）下登记两个文件：`Tests/Library/LiteUITests/LiteAppTests.swift` 排在前（分组首文件）、`Tests/Library/LiteUITests/ViewEndpointHubTests.swift` 内 `@Test("挂载更新仅接受当前会话") func testUpdateMountAcceptsOnlyCurrentSession()`。【系统触发】合回前验证 / 合回后复验（`swift test --filter LiteUITests.ViewEndpointHubTests/testUpdateMountAcceptsOnlyCurrentSession` 退出码 0，输出只有 `✔ Test "挂载更新仅接受当前会话" passed`，没有方法名）。【预期结果】展示名在自己文件里查到，输出确认该方法已执行，不补记零匹配失败，验证放行。【边界】展示名仍只认方法声明处紧邻 `@Test(...)` 的首个字符串参数（BUG-20261222-005 口径）；登记方法所在文件读不到时查不到展示名，照旧回退按方法名确认。
- **EXPECT-02 类型链与展示名用同一个文件**：过滤实参的类型链本来就按登记路径推导（BUG-20261221-011，`chains` 逐方法记录），展示名查找应与它取同一路径，同一目标多文件登记时每个方法各查各的文件。【前置环境】同 EXPECT-01 的双文件登记。【系统触发】同 EXPECT-01。【预期结果】第二方法的过滤实参仍为 `LiteUITests.ViewEndpointHubTests/testUpdateMountAcceptsOnlyCurrentSession`（带自己文件的类型链），展示名查自己文件后命中放行——类型链与展示名同源，不再一处对一处错。【边界】不同文件的类型链互不串用（既有行为），同目标单文件登记时行为与修复前完全一致。
- **EXPECT-03 护栏不变**：只用方法名就能确认执行的无标题用例、查不到展示名时回退按方法名确认、「退出码 0 但无执行记录判失败」的零匹配拦截，三者口径都不变；同目标单文件登记的既有行为不变。【边界】展示名对不上输出的用例仍判零匹配（BUG-20261222-005 既有测试 `testMergebackRejectsOtherSwiftDisplayName` 继续通过）；V1 / V2 范围入口路由、逐方法一条命令的既有口径不变。护栏不登记新用例，由既有测试保障。
- **EXPECT-04 同步体与异步体一致**：`i_runCloseoutChecks`（CLI 上报收口 / `atb loop mergeback`）与 `i_runCloseoutChecksAsync`（看板「确认并继续」重试合回的服务端后台执行）两条路径同一修法，不出现一处修一处漏。【前置环境】同 EXPECT-01 的双文件登记；首轮收口因装配的 lint 失败挂起「待人工确认提交」，人工放行后经确认接口重试合回。【系统触发】看板服务后台 `i_mergeBackAsync` → `i_runCloseoutChecksAsync` 的合回前验证。【预期结果】异步路径同样按登记文件查展示名并放行，合回成功、确认任务完成；异步合回成功后的复验（同为异步体）不回退。【边界】异步体的命令实参、记录与结论口径与同步体一致，本单不改其他判定。

## 界面展示

不涉及界面改动：本单只修正收口零匹配确认里展示名的查找文件（worktree-verification.mjs 内部分组数据的取用），看板页面、任务卡、回执与失败结论文案均无新增或调整——误判消除后，「零匹配」失败结论不再错误出现，属既有展示直接受益。

## 验收标准

- [ ] 新登记红灯用例由红转绿：`node --test scripts/tests/bin/tasks/swift-display-name-file-bug-20261222-012.test.mjs`（EXPECT-01 / 02 的 SC-01）与 `node --test scripts/tests/bin/tasks/swift-display-name-async-bug-20261222-012.test.mjs`（EXPECT-04 的 SC-02）；`npm run lint` 0 错误 0 警告。
- [ ] 受影响的既有用例随本单修订后核查保持通过（清单与核查依据见 test-cases.md「用例影响」）：`node --test scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs`（其中 BUG-20261222-005 的两条显示名护栏即 EXPECT-03 的保障）。
- [ ] 真实包复验（人工，合回前）：在 litenvi-swift 仓库 BUG-20261221-001 工作区重新上报 / 重试合回，`ViewEndpointHubTests` 的 4 例不再补记零匹配失败，合回前验证通过、不再 merge-failed。
- [ ] 回归保障：全量 `npm test` 通过——既有护栏（方法名确认、展示名回退、零匹配拦截、V1/V2 路由）不回退。
