# BUG-20261222-012 测试用例

## 用例统计

- 总数：2 条（均为登记红灯用例，修复前经真实运行确认红——见各用例的「本轮执行结果」）。
- 预期行为与用例对应：
  - EXPECT-01（展示名按登记方法自己所在的文件查）：SC-01（`swift-display-name-file-bug-20261222-012.test.mjs` / `testMergebackConfirmsDisplayNameViaRegisteredFile`）。
  - EXPECT-02（类型链与展示名用同一个文件）：SC-01 兼顾（同一修法的两个侧面，SC-01 的实参形态断言可观测）。
  - EXPECT-03（护栏不变）：不登记新用例（豁免说明见该条目）。
  - EXPECT-04（同步体与异步体一致）：SC-02（`swift-display-name-async-bug-20261222-012.test.mjs` / `testAsyncMergebackConfirmsDisplayNameViaRegisteredFile`）。
- 涉及文件与方法：上列两个测试文件各一个具名测试回调。
- 分区与入口：两文件均在 `scripts/tests/bin/tasks/`（bin 分区）——用例从真实 CLI 入口（mock agent 执行完整 `atb.mjs`）与服务 HTTP 入口（真实 `atb serve` + 确认接口）驱动，无 helper 链介入业务断言。
- 用例影响（对既有用例的反查结论，按 v2「改动接口反查全部调用方」口径）：
  - 本单改动点是 `i_closeoutCases` 返回的 swift 分组对象内部新增「方法 → 登记路径」字段与 `f_swiftZeroMatch` 的取参来源，不改变任何既有函数签名、命令实参形态与判定口径。
  - 反查 `f_swiftZeroMatch` / `i_closeoutCases` / `i_runCloseoutChecks(Async)` 的全部测试调用方：`scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs`（SC-01～SC-05 与 BUG-20261222-005 的两条显示名护栏）、`swift-filter-bug-20261215-015.test.mjs`、`swift-manifest-bug-20261215-017.test.mjs`、`swift-stack-req-20261215-002.test.mjs`、`mergeback-env-atbdir-async-bug-20261217-026.test.mjs`、`mergeback-env-atbdir-bug-20261217-026.test.mjs`、`js-loader-closeout-bug-20261218-011.test.mjs`——这些用例只经命令账本（argv / cwd / 输出装配）与合回结果观测，不读取 swift 分组对象的内部字段，输入与断言均不受影响，保持原样；其中 BUG-20261222-005 的两条护栏（`testMergebackRecognizesSwiftDisplayName` / `testMergebackRejectsOtherSwiftDisplayName`）正是 EXPECT-03 的保障，单文件登记行为由它们继续覆盖。

## 场景登记

- SCEN-01 同一测试目标下多文件登记、带 `@Test` 标题的用例输出只有展示名（无方法名）时，CLI 合回前验证 / 合回后复验按分组首文件查展示名查不到，误判零匹配、合回被拒；修复后按登记方法自己所在的文件查到展示名并确认执行（对应：EXPECT-01 SC-01；兼及 EXPECT-02 与 EXPECT-04 同步体）。
- SCEN-02 同一登记形态经看板「确认并继续」重试合回走服务端异步验证（`i_runCloseoutChecksAsync`），修复前同一误判让合回重试失败（确认闭环 `result.ok` 为 false、原因带零匹配）；修复后异步体同一修法放行、合回落地（对应：EXPECT-04 SC-02）。

## 具体用例

### EXPECT-01 展示名按登记方法自己所在的文件查

##### SC-01 同目标多文件时带显示名用例按登记文件确认执行

- 对应预期行为：EXPECT-01（兼及 EXPECT-02：实参断言验证类型链与展示名同源取登记文件；EXPECT-04 同步体）。
- 前置数据：内存世界 SwiftPM 包（`Package.swift` 声明测试目标 `LiteUITests`、path `Tests/Library/LiteUITests`），两个测试文件——`LiteAppTests.swift`（登记顺序在前，分组首文件，无标题用例）与 `ViewEndpointHubTests.swift`（带 `@Test("挂载更新仅接受当前会话")` 标题的用例），复刻 litenvi-swift BUG-20261221-001 现场；条目用例文档按序登记两条 `code-ref-swift`。
- 真实入口操作：mock agent 经宿主终端工具执行完整 `atb.mjs`——`loop next` → `claim` → 写工作区条目文档 → `report`（合回前验证，`i_runCloseoutChecks` 同步体）→ `run receipt` → `loop mergeback`（合回后复验，同步体）；swift 命令在外部命令边界按 `--filter` 实参查表装配（带标题方法只回 `✔ Test "<标题>" passed`，退出码 0——现场输出形态）。
- 独立观测：合回结果（`merged` / `failed` 与失败原因文本）+ swift 命令账本的 `--filter` 实参序列。
- 本轮执行结果（分析阶段红灯核验，2026-12-22）：`node --test scripts/tests/bin/tasks/swift-display-name-file-bug-20261222-012.test.mjs` 红——首个失败断言 `merge.failed 1 !== 0`，失败原因即 Bug 现场：「合回前验证失败：swift test --filter LiteUITests.ViewEndpointHubTests/testUpdateMountAcceptsOnlyCurrentSession 零匹配：登记方法 testUpdateMountAcceptsOnlyCurrentSession 未在输出中确认执行（命令退出码 0）」。
- 修复后预期转绿：两阶段验证放行带显示名用例（merged 1 / failed 0），两阶段实参恰为 `LiteUITests.LiteAppTests/testLaunchWithoutTasksAllowsOmittingAssertion`、`LiteUITests.ViewEndpointHubTests/testUpdateMountAcceptsOnlyCurrentSession` 各两条。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-display-name-file-bug-20261222-012.test.mjs",
  "method": "testMergebackConfirmsDisplayNameViaRegisteredFile"
}
```

### EXPECT-02 类型链与展示名用同一个文件

豁免专用用例：与 EXPECT-01 是同一修法的两个侧面（过滤实参的类型链已按登记文件逐方法推导——BUG-20261221-011 既有行为，展示名查找改为取同一路径），SC-01 的实参形态断言即该口径的可观测证据，不另立用例。

### EXPECT-03 护栏不变

豁免专用用例：护栏口径（只用方法名即可确认执行的无标题用例、查不到展示名时回退按方法名、「退出码 0 但无执行记录判失败」的零匹配拦截、单文件登记行为）本单不改动，由既有测试保障——BUG-20261222-005 的 `testMergebackRecognizesSwiftDisplayName` / `testMergebackRejectsOtherSwiftDisplayName`（在 `scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs`）与其余收口验证既有用例继续通过即护栏未回退；按规范护栏用例不登记进条目用例。

### EXPECT-04 同步体与异步体一致

##### SC-02 确认并继续重试合回时带显示名用例按登记文件确认执行

- 对应预期行为：EXPECT-04（服务端异步体 `i_runCloseoutChecksAsync` 同一修法）。
- 前置数据：与 SC-01 同形态的内存 Git 世界（真实 `atb serve` 起服务），SwiftPM 包双文件登记同 SC-01；首轮 `npm run lint` 装配失败让上报收口真实挂起「待人工确认提交」。
- 真实入口操作：mock agent 经 CLI `claim` → 写工作区条目文档 → `report`（首轮 lint 失败挂起）；人工经确认接口 `POST /api/confirms/<ID>/continue` 重试合回——服务端后台 `i_mergeBackAsync` → `i_runCloseoutChecksAsync` 执行合回前验证；swift 在命令边界按 `--filter` 实参查表（i_run spawn 形态）。
- 独立观测：确认任务终态（`status` 为执行完毕标记，合回成败看 `result.ok` 与 `reasons`）+ 工作区记录清理 + dev 前进 + swift 命令账本实参序列。
- 本轮执行结果（分析阶段红灯核验，2026-12-22）：`node --test scripts/tests/bin/tasks/swift-display-name-async-bug-20261222-012.test.mjs` 红——首个失败断言 `result.ok false !== true`，失败原因即 Bug 现场：「合回重试失败：合回前验证失败：swift test --filter LiteUITests.ViewEndpointHubTests/testUpdateMountAcceptsOnlyCurrentSession 零匹配：登记方法 testUpdateMountAcceptsOnlyCurrentSession 未在输出中确认执行（命令退出码 0）」。
- 修复后预期转绿：确认闭环 `result.ok` 为 true、工作区记录删除、dev 前进含本单用例文档，合回前验证与合回后复验（同为异步体）两阶段实参均为逐方法带链形态（A、B 各两条）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-display-name-async-bug-20261222-012.test.mjs",
  "method": "testAsyncMergebackConfirmsDisplayNameViaRegisteredFile"
}
```

## 未覆盖范围

- V2 模式（`swift package --disable-sandbox atb-lintest --filter`）下的同场景：零匹配判定的展示名取参与模式无关（`f_swiftZeroMatch` 两体共用同一入参），V1 用例已覆盖判定路径；V2 的轮次汇总证据口径（`i_swiftRangeExecuted`）为既有护栏，不重复登记。
- 真实 litenvi-swift 仓库的端到端复验（`ViewEndpointHubTests` 4 例）依赖真实 SwiftPM 与该仓库工作区，属人工合回前复验项（README 验收标准第 3 条），不在本仓自动化范围。
