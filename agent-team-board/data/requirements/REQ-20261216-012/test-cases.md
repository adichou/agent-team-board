# 测试用例 — REQ-20261216-012

共 11 个计划用例。引用采用 `code-ref-swift`，以下路径与方法为拟实现位置，状态为待实现、未运行。完善阶段须将引用与隔离 SwiftPM 夹具中的实际测试文件和方法核对后再执行。

## SPEC-01 识别 Swift V1 和 V2

### SC-01 按受检清单识别两种模式

用实际 SwiftPM 清单装配普通包、仅有一种依赖的包，以及同时有两种依赖的包。分别覆盖本地路径、远端包及仅在注释出现名称的对照。

只有实际依赖同时提供两个能力的包进入 V2。记录当前受检目录，无法解析清单时显示具体原因。

```code-ref-swift
{"path": "scripts/tests/fixtures/swift-testing-routing/Tests/SwiftTestingRoutingTests/SwiftTestingRoutingTests.swift", "method": "modeSelectionUsesResolvedSwiftDependencies"}
```

## SPEC-02 按场景执行测试

### SC-02 需求完善核验红灯

在 V1 和 V2 各登记一个新 Swift 红灯用例，并放入已有用例与拼错方法名的对照。

按模式执行新用例，让预期红灯和零匹配得到不同结论。已有用例不进入本轮执行。

```code-ref-swift
{"path": "scripts/tests/fixtures/swift-testing-routing/Tests/SwiftTestingRoutingTests/SwiftTestingRoutingTests.swift", "method": "refineRunsOnlyNewSwiftCases"}
```

### SC-03 手动运行单条用例和整个文件

在两种模式的条目页分别运行一个方法和包含多个方法的测试文件，旁边放入另一测试文件。

单跑只覆盖选中的方法，整文件覆盖该文件登记范围内的方法。命令和用例结果对应实际选择。

```code-ref-swift
{"path": "scripts/tests/fixtures/swift-testing-routing/Tests/SwiftTestingRoutingTests/SwiftTestingRoutingTests.swift", "method": "manualRunRespectsSwiftCaseScope"}
```

### SC-04 待人工确认重新核验与继续

在两种项目中挂起有 Swift 关联用例的条目，分别点击重新核验和确认继续。

执行器按受检项目的模式和本单范围运行并把真实结论写回确认记录。用例失败时保留明确的诊断。

```code-ref-swift
{"path": "scripts/tests/fixtures/swift-testing-routing/Tests/SwiftTestingRoutingTests/SwiftTestingRoutingTests.swift", "method": "confirmationUsesSwiftProjectMode"}
```

### SC-05 合回前、合回后与清理复验

构造包含 Swift 登记用例的条目，在工作区验证后合回，再对合回提交或指定的清理复验提交运行。

每次使用实际受检目录的模式，记录受检版本及运行的关联用例。真实失败或零匹配会阻断对应步骤。

```code-ref-swift
{"path": "scripts/tests/fixtures/swift-testing-routing/Tests/SwiftTestingRoutingTests/SwiftTestingRoutingTests.swift", "method": "mergeVerificationUsesSwiftForEachCheckout"}
```

### SC-06 批次全量测试与显式重跑

为 V1 和 V2 项目完成一轮批次合回，在首轮全量测试失败后触发重跑。

首轮全量与重跑按相同的模式和全量范围运行。日志保留两次命令、真实结果和失败诊断。

```code-ref-swift
{"path": "scripts/tests/fixtures/swift-testing-routing/Tests/SwiftTestingRoutingTests/SwiftTestingRoutingTests.swift", "method": "batchRunsAndRerunsSwiftFullSuite"}
```

### SC-07 定时测试和发布前验证

分别触发两种模式项目的定时任务和发布前验证，发布前使用 main 隔离工作树，并设置失败用例。

定时任务和发布前验证均发起适用的 Swift 命令。发布前按隔离工作树的清单判定，失败用例及复跑结果可追溯。

```code-ref-swift
{"path": "scripts/tests/fixtures/swift-testing-routing/Tests/SwiftTestingRoutingTests/SwiftTestingRoutingTests.swift", "method": "scheduledAndReleaseRunsSelectSwiftCommands"}
```

### SC-08 不可用命令和零匹配明确失败

让 V2 插件缺少范围执行能力，另设方法零匹配或 Swift 编译失败的独立对照。

分别指出能力缺失、实际零匹配或编译失败。失败记录关联到对应运行入口和受检路径。

```code-ref-swift
{"path": "scripts/tests/fixtures/swift-testing-routing/Tests/SwiftTestingRoutingTests/SwiftTestingRoutingTests.swift", "method": "swiftRunnerRejectsUnavailableOrEmptyExecution"}
```

## SPEC-03 生成 Swift 覆盖率

### SC-09 条目覆盖率与一键测试报告

在 V1 和 V2 项目中登记 Swift 用例，从条目界面生成覆盖率和一键测试报告。

V1 使用 SwiftPM 覆盖率，V2 使用插件覆盖率。报告记录条目范围、真实命令及同一轮覆盖率产物。

```code-ref-swift
{"path": "scripts/tests/fixtures/swift-testing-routing/Tests/SwiftTestingRoutingTests/SwiftTestingRoutingTests.swift", "method": "itemReportsUseSwiftCoverageForRegisteredCases"}
```

### SC-10 定时覆盖率及无效产物

运行两种模式的定时覆盖率，再分别提供缺失产物、上轮遗留产物和不可解析数据。

正常任务展示本轮统计，三个反例都报告具体问题并保留运行证据。

```code-ref-swift
{"path": "scripts/tests/fixtures/swift-testing-routing/Tests/SwiftTestingRoutingTests/SwiftTestingRoutingTests.swift", "method": "scheduledCoverageRejectsMissingOrStaleArtifacts"}
```

## SPEC-04 实际用例登记与兼容性

### SC-11 Swift 引用可解析并保留现有语言路径

核对本单正式登记的 Swift 文件和方法，再通过真实 Swift 测试工具链执行。用已有 JS、Python 路径做回归对照。

实际 Swift 用例与登记一一对应。既有语言的运行器仍按各自路径执行。

```code-ref-swift
{"path": "scripts/tests/fixtures/swift-testing-routing/Tests/SwiftTestingRoutingTests/SwiftTestingRoutingTests.swift", "method": "swiftCaseReferencesResolveAndPreserveOtherRunners"}
```
