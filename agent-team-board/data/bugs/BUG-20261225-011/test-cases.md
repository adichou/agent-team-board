# 测试用例 — BUG-20261225-011 Swift 用例登记路径推导测试 target 时按 SwiftPM 目录约定取名，Xcode 工程的 iOS 测试被推成不存在的 target

## 用例统计

- 总数：登记红灯用例 3 条（SC-01 ～ SC-03），另有 1 条护栏用例不登记（见下）。
- 方案修订（2026-12-25 人工决策收窄）：本单不再做任务设置映射与 Xcode 工程解析，只定稿「推导不出时如实退化为省略 target 的『类型/方法』形态」；用例按收窄后的 README 预期行为（EXPECT-01/02/03）整组重写，第一轮方案的用例（含设置页 SC-04）全部下线。
- 按预期行为分布：
  - EXPECT-01（推导不出 target 时筛选标识退化为「类型/方法」，不产出目录名）：SC-01、SC-02，2 条（合回路径与分析核验路径各一）；
  - EXPECT-02（可推导时行为不变：声明档优先、纯 SwiftPM 缺省约定保留）：SC-01 预期 3 承载声明档优先；护栏用例承载纯 SwiftPM 保留（不登记）；
  - EXPECT-03（零匹配诊断如实说明未推导出、已按省略 target 传给插件）：SC-03，1 条。
- 涉及测试文件与方法：
  - `scripts/tests/bin/tasks/swift-omit-target-degrade-bug-20261225-011.test.mjs`：`testMergebackOmittedTargetKeepsTypeChain`（SC-01）、`testRefineOmittedTargetKeepsTypeChain`（SC-02）、`testZeroMatchDiagnosisNamesOmittedTarget`（SC-03）、`testPlainSwiftPMKeepsDefaultTarget`（护栏，不登记）；
  - 既有文件 `scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs`：SC-03 `testFilterDegradesToMethodNameOnly`（受影响修订，归属 BUG-20261215-017 条目，方法名不变）。
- 文件承接与去向（第一轮方案用例的下线记录）：
  - `scripts/tests/bin/tasks/swift-xcode-target-mapping-bug-20261225-011.test.mjs` **重命名**为 `swift-omit-target-degrade-bug-20261225-011.test.mjs` 并按新预期重写——旧 SC-01（映射声明 target 头）随映射口径撤掉删除；旧 SC-02（Xcode 工程退化）改造为 SC-01（合回路径）与新 SC-02（分析核验路径）两条，断言从「仅方法名」改为「类型/方法」形态；旧 SC-03（诊断点名映射缺失）改造为 SC-03（诊断如实说明未推导出、含「映射」的反向断言）；护栏（纯 SwiftPM 缺省口径）原样保留。第一轮登记的引用块随文件重命名一并失效，本文件引用块全部为本轮新登记（要求红灯与 lint）。
  - `scripts/tests/ui/setting/swift-path-targets-mapping-bug-20261225-011.test.mjs` **整文件删除**（旧 SC-04 设置页映射输入框用例）——设置页不再有任何本单相关改动，`app.js` / `i18n.js` / `task-settings.mjs` 的第一轮改动一并回退（design.md「保留与回退清单」）。
- 用例影响与变更说明（反查口径：按被改动入口 `i_swiftFilterArg`（null-target 分支）与零匹配诊断文案反查全部测试文件，除本单自身两个用例文件外共 17 个提及「仅方法名 / 零匹配 / i_swiftFilterArg / swiftPathTargets」的文件逐一核查）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 合回筛选实参退化 | `scripts/tests/bin/tasks/swift-omit-target-degrade-bug-20261225-011.test.mjs` / `testMergebackOmittedTargetKeepsTypeChain` | EXPECT-01（新） | 前置去掉 `testing.swiftPathTargets` 声明；预期 2 从「映射 target 头」改为「省略 target 的类型/方法形态」；预期 3（声明档优先）保留 | 重写（本轮新增红灯）：实参断言 `TransferTests/transferExports`，当前实现输出裸方法名 `transferExports` → 红灯落在预期 2 | `node --test scripts/tests/bin/tasks/swift-omit-target-degrade-bug-20261225-011.test.mjs` |
| SC-02 分析核验筛选实参退化 | 同上 / `testRefineOmittedTargetKeepsTypeChain` | EXPECT-01（新） | 同 SC-01，通路改为 refine done 分析核验 | 重写（本轮新增红灯）：当前实现输出裸方法名 → 红灯落在预期 2 | 同上 |
| SC-03 零匹配诊断如实说明 | 同上 / `testZeroMatchDiagnosisNamesOmittedTarget` | EXPECT-03（新） | 断言从「诊断点名映射缺失」改为「诊断含未推导出 / 省略 target / Xcode 且不含映射指引」 | 重写（本轮新增红灯）：当前实现诊断带映射指引文案 → 红灯落在预期 2 与预期 3 | 同上 |
| 护栏 纯 SwiftPM 缺省口径不变 | 同上 / `testPlainSwiftPMKeepsDefaultTarget` | EXPECT-02 行为保留半边 | 无变化 | 保留（不登记）：实参仍断言 `AlphaTests.AlphaTests/methodOne`，当前实现绿灯 | 同上 |
| BUG-20261215-017 SC-03 解析不出名字退化 | `scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs` / `testFilterDegradesToMethodNameOnly` | 该条目 EXPECT-03 退化形态随本单 `i_swiftFilterArg` null-target 分支变更：`Tests/SampleTests.swift`（Tests/ 根直下文件、缺省档推导不出）+ 方法在 struct 内（类型链 `SampleTests`）的实参从「仅方法名」变为「SampleTests/方法」 | 预期 2 的实参断言由 `arg === 方法名` 改为 `arg === 'SampleTests/方法名'`；「不携带 Yams」负向断言保留；方法名与登记引用不变 | **修订既有用例**（本单规格变更传导，唯一断言裸方法名形态的既有用例）：当前实现输出裸方法名 → 红灯落在修订后的预期 2，开发实现后转绿 | `node --test scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs` |

- 不受影响的既有用例核查（17 个反查文件中其余 15 个的核查依据）：
  - `swift-suite-filter-bug-20261221-011.test.mjs`（SC-01 ～ SC-05）、`swift-batch-closeout-bug-20261225-001.test.mjs`、`swift-filter-bug-20261215-015.test.mjs`、`swift-batch-closeout-req-20261224-005.test.mjs`、`lintest-range-req-20261222-003.test.mjs`、`swift-closeout-bug-20261225-003.test.mjs`、`swift-parameterized-output-bug-20261222-013.test.mjs`、`swift-display-name-*-bug-20261222-012.test.mjs`（两文件）、`ui/requirements/swift-suite-case-run-bug-20261221-011.test.mjs`、`ui/requirements/swift-digest-card-run-bug-20261225-010.test.mjs`、`ui/tasks/lintest-confirm-reverify-req-20261222-003.test.mjs`、`ui/tasks/swift-closeout-bug-20261224-007.test.mjs`：全部夹具都能推导出 target（Package.swift 声明档 / swiftTargets / testDirs / 纯 SwiftPM 缺省档），走的是 `i_swiftFilterArg` 的「有 target」分支，实参形态不变；其「零匹配」断言针对无 target 头无关的零匹配场景或文案关键词「零匹配 / 请核对测试目标与方法名登记」，本单只改退化指引文案、不改这些关键词——不受影响。
  - `ui/requirements/case-run-swift-bug-20261215-018.test.mjs`：单条运行通路夹具同样可推导 target（testDirs / 缺省档），不受影响。
  - `swift-stack-req-20261215-002.test.mjs`：零匹配失败原因断言的关键词（`/testExample|未执行|零匹配|未匹配/`）是既有零匹配结论词，本单只改退化指引文案、不删这些词，夹具 target 可推导——不受影响。
  - `bin/commands/stack-support-doc-req-20261216-002.test.mjs`：只抽核 `i_swiftFilterArg` 符号存在性（栈文档抽取一致性），行为变更不涉及——不受影响。
  - 第一轮实现曾按「保存过该键才收录」口径评估 `ui/requirements/ts-cases-req-20261216-009.test.mjs` SC-05 与 `ui/tasks/test-runner-selection-req-20261203-001.test.mjs` SC-TR-03（testing 分区整对象 deepEqual）：映射键整体撤掉后这两例完全不受本单影响，无需修订。
- 执行情况（2026-12-25 分析收窄轮，本机实跑，工作区代码为 ff243202d 已上报实现）：
  - 命令：`node --test scripts/tests/bin/tasks/swift-omit-target-degrade-bug-20261225-011.test.mjs` → 3 例失败（SC-01/SC-02/SC-03 有效断言红灯）、护栏 1 例通过；
  - 命令：`node --test scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs` → 1 例失败（SC-03 有效断言红灯：实际实参为裸方法名 `tupleInjectionRequiresRevocation`）、其余 3 例通过；
  - 红灯落点核对：SC-01 红在「实参应为 TransferTests/transferExports」（实际 `transferExports`，`ConfigTests.PackageConfigTests/configLoads` 正确）；SC-02 红在同形态断言；SC-03 红在「诊断应说明未推导出」（实际诊断仍是第一轮映射指引文案，含「映射」）；015-017 SC-03 红在「实参应为 SampleTests/方法」（实际裸方法名）。均为预期行为断言失败，不是装配问题。
  - 命令：`npm run lint` → 通过（0 错误 0 警告）。
- 开发轮跑绿（2026-12-25 开发轮，按收窄方案实现后，本机实跑）：
  - 命令：`npm run lint` → 通过（0 错误 0 警告）；
  - 命令：`node --test scripts/tests/bin/tasks/swift-omit-target-degrade-bug-20261225-011.test.mjs` → 4/4 通过（SC-01/SC-02/SC-03 由红转绿，护栏保持通过）；
  - 命令：`node --test scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs` → 4/4 通过（修订后 SC-03 转绿，实参 `SampleTests/tupleInjectionRequiresRevocation`）；
  - 配套核对：i18n 相关 6 个测试文件 24/24；test-runner-selection / ts-cases 两个「testing 分区整对象」既有用例共 8/8；test-runner-save 设置页用例 1/1；stack-support 文档抽取一致性用例 13/13——映射键整体撤掉与文案回退后均不受影响。
  - 一处文案偏差已记录（design.md「实施记录」）：指引文案以「包清单声明」表述 Package.swift 声明（栈清单文件名字面量在 stack-support 以外被 no-stack-detection lint 规则拦截），SC-03 要求的关键词全部满足。
- 未覆盖范围：
  - 真实 Xcode 工程端到端（省略 target 标识经 atb-lintest 插件真正执行 cam-media-man 的用例）不在本单验证——受「不调用 xcodebuild、不操作模拟器、不改 cam-media-man / atb-swift-lint 两仓」约束；解堵效果待人工在 cam-media-man 验证。
  - 「省略 target + 多段类型链」在插件两通道的解析口径差异（design.md「跨仓衔接核对」）：跨仓衔接事项，由 atb-swift-lint 侧另立条目承接，本单不在看板侧造用例代证插件行为。
  - `batch.mjs` 全量失败重跑通路 null-target 场景随 `i_swiftFilterArg` 统一收口自动获得新形态，无独立分支逻辑，不单独立用例（design.md「调用链上的其他使用点」有说明）。
  - 界面：本单不涉及界面改动（第一轮方案的设置页用例已删除），无 UI 用例。

## 具体用例

### EXPECT-01 推导不出 target 时，筛选标识退化为「类型/方法」，不产出目录名

#### 正常流程

##### SC-01 合回路径筛选实参退化为省略 target 的类型/方法形态

- 对应预期行为：EXPECT-01（合回前验证与合回后复验通路）。
- 前置数据（内存卷播种的 Xcode 混合工程）：`Package.swift` 仅声明 `ConfigTests` path `Tests/Config`（真实 cam-media-man 形态，含 litenvi-swift 依赖声明）；根下存在 `DemoApp.xcodeproj/project.pbxproj`；登记文件 `Tests/iOS/TransferTests.swift`（struct TransferTests 内 `@Test transferExports`）与 `Tests/Config/PackageConfigTests.swift`（struct PackageConfigTests 内 `@Test configLoads`）；任务设置无任何 target 声明（仅 version 分区）。
- 真实入口操作：模拟 Agent 经宿主终端工具完整执行 `atb.mjs`（loop next → claim → 写条目文档 → report → run receipt → loop mergeback），swift 命令在外部命令边界承接（✔ 记录 + 退出码 0），命令账本为观测面。
- 预期 1（基线）：合回前验证与合回后复验通过、条目正常合回（`merge.failed === 0 && merge.merged === 1`）——实参形态不影响看板侧按登记方法名核对执行记录。
- 预期 2：`Tests/iOS` 登记方法的 swift 筛选实参恰为 `TransferTests/transferExports`（省略 target、保留套件类型链），且任何实参不带 `iOS.` 目录名头。
- 预期 3：`Tests/Config` 登记方法实参恰为 `ConfigTests.PackageConfigTests/configLoads`——Package.swift 声明档优先，推导行为不受退化形态影响。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-omit-target-degrade-bug-20261225-011.test.mjs` / `testMergebackOmittedTargetKeepsTypeChain`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-omit-target-degrade-bug-20261225-011.test.mjs",
  "method": "testMergebackOmittedTargetKeepsTypeChain"
}
```

##### SC-02 分析核验通路筛选实参同样退化为省略 target 形态

- 对应预期行为：EXPECT-01（分析上报核验通路，验证所有 target 推导通路一致）。
- 前置数据：同 SC-01 的混合工程形态，只登记 `Tests/iOS/TransferTests.swift` 一个方法；任务设置无任何 target 声明。
- 真实入口操作：模拟 Agent 执行 refine next → 写条目文档 → refine done（分析上报核验，swift 装配为红灯响应 ✘ + 退出码 1）。
- 预期 1（基线）：refine done 核验成功且 swift 筛选命令真实发起。
- 预期 2：筛选实参恰为 `TransferTests/transferExports`（省略 target、保留类型链），不携带 `iOS.` 目录名头——不再按 SwiftPM 缺省约定产出目录名，也不发裸方法名。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-omit-target-degrade-bug-20261225-011.test.mjs` / `testRefineOmittedTargetKeepsTypeChain`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-omit-target-degrade-bug-20261225-011.test.mjs",
  "method": "testRefineOmittedTargetKeepsTypeChain"
}
```

护栏（不登记）：同文件 `testPlainSwiftPMKeepsDefaultTarget`——纯 SwiftPM 工程（无 Xcode 工程文件、无声明）`Tests/AlphaTests/` 登记仍按缺省约定推 `AlphaTests.AlphaTests/<方法>`，确认退化形态不改变纯 SwiftPM 行为（README EXPECT-02 的行为保留半边；声明档优先由 SC-01 预期 3 承载）。

### EXPECT-02 可推导时行为不变：声明档优先、纯 SwiftPM 缺省约定保留

豁免专用用例：EXPECT-02 是既有行为的保持性预期，无本单新行为——声明档优先由 SC-01 预期 3 在红灯用例内承载，纯 SwiftPM 缺省约定由上述护栏用例承载（护栏按口径不登记引用块），因此本预期不单独登记红灯引用。

### EXPECT-03 零匹配等失败诊断如实说明

#### 异常流程

##### SC-03 零匹配失败诊断如实说明未推导出、已按省略 target 传给插件

- 对应预期行为：EXPECT-03。
- 前置数据：同 SC-02 的混合工程（无任何 target 声明）；swift 装配为零匹配响应（退出码 0 但输出无用例执行记录）。
- 真实入口操作：模拟 Agent 执行 loop next → claim → report → run receipt → loop mergeback（并发模式收口延迟，合回前验证由 mergeback 串行执行）。
- 预期 1（基线）：合回前验证按零匹配判失败（`merge.merged === 0`），失败诊断保留既有零匹配结论。
- 预期 2：诊断文本含「未推导出」（看板未推导出该路径的测试 target）、「省略 target」（已按省略 target 的「类型/方法」形态传给 atb-lintest）与「Xcode」（点名混合工程）。
- 预期 3：诊断不含「映射」——任务设置映射类指引已随方案收窄撤掉，不得残留。
- 实际文件/方法：`scripts/tests/bin/tasks/swift-omit-target-degrade-bug-20261225-011.test.mjs` / `testZeroMatchDiagnosisNamesOmittedTarget`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/swift-omit-target-degrade-bug-20261225-011.test.mjs",
  "method": "testZeroMatchDiagnosisNamesOmittedTarget"
}
```
