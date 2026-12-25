# BUG-20261225-011 Swift 用例登记路径推导测试 target 时按 SwiftPM 目录约定取名，Xcode 工程的 iOS 测试被推成不存在的 target

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261215-002（引入了「SwiftPM 缺省约定 `Tests/<首段>` 即测试 target 名」的缺省推导口径，提交 a8ee73c02；当时只服务纯 SwiftPM 项目，Xcode 混合工程不在考虑范围）
- 创建：2026-12-25T09:51:17.671Z
- 方案修订：2026-12-25 人工决策收窄——看板不新增手动路径映射、不解析 Xcode 工程文件，只定稿「推导不出时如实退化」（详见 design.md「方案修订记录」）

## 问题现象

cam-media-man 是 Xcode 工程加 SwiftPM 的混合项目，iOS 测试用例登记在 `Tests/iOS/<文件>.swift` 下。看板做合回前验证时，按登记路径推导出测试 target 名是 `iOS`，于是用 `iOS.TransferExportTests/<方法>` 这样的筛选标识去调 atb-lintest。但这个工程的 Xcode 测试计划里并没有叫 `iOS` 的 target，真实 target 是另一个名字（`cam-media-man-mobileLogicTests` 等），筛选永远匹配不上。

结果是这类条目的合回前验证恒为失败：cam-media-man 的 BUG-20261222-002 连续四轮收口验证都是「4 条 Tests/iOS 登记用例零匹配」，BUG-20261222-001 的约 100 条 Xcode target 登记用例同样没有执行入口，两条都卡在合回前，只能等人工决策是否放行。

以上现象已对照真实代码与下游诊断记录核实：`scripts/lib/stack-support/swift/lintest-info.mjs` 的 `i_swiftTestTargetOf` 四档推导（Package.swift 声明 → 任务设置 `swiftTargets` → `testDirs` → 缺省 `Tests/<首段>`）中，`Tests/iOS/...` 在该工程前三档都不命中（Package.swift 只声明 `ConfigTests` path `Tests/Config`），落到最后一档得到 `iOS`（design.md「根因分析」有取证表）。

## 复现步骤

1. 准备环境：一个 Xcode 工程加 SwiftPM 的混合项目——根下有 `Package.swift`（只声明部分测试 target，如 `ConfigTests`）和 `.xcodeproj`；iOS 测试用例放在 `Tests/iOS/<文件>.swift`（由 Xcode 测试计划声明 target），任务设置不声明 `testing.swiftTargets` / `testing.testDirs`。
2. 在该项目登记一条 iOS 测试用例，code-ref-swift 引用路径形如 `Tests/iOS/<文件>.swift`。
3. 让看板跑该条目的合回前验证（或单跑该用例、做分析上报核验——所有走 `i_swiftTestTargetOf` 的通路同样表现）。
4. 看发往 atb-lintest 的筛选标识：target 头是目录名 `iOS`（如 `iOS.TransferTests/<方法>`），插件报零匹配——测试计划里没有叫 `iOS` 的 target。

现成现场（只读）：/Users/adichou/Documents/src/cam-media-man 的 BUG-20261222-002（run-20261225-098）、BUG-20261222-001（run-20261225-097）；诊断见 /Users/adichou/Documents/src/cam-media-man-worktrees/BUG-20261222-002/agent-team-board/data/bugs/BUG-20261222-002/ 的 design.md 与 test-report.md。

## 预期行为

看板的合同是「不编造 target」：推导不出真实测试 target 时，筛选标识按插件认的「省略 target 写法」如实退化，绝不拿登记路径的目录段（如 `Tests/iOS` 的 `iOS`）拼出看似存在的 target 名；Xcode 工程归属（测试计划、同步组）的解析由 atb-swift-lint 插件承接，看板不代做。

### EXPECT-01 推导不出 target 时，筛选标识退化为「类型/方法」（省略 target），不产出目录名

登记路径不被 Package.swift 声明、任务设置 `swiftTargets` / `testDirs` 任一声明覆盖，且项目根存在 Xcode 工程文件（`.xcodeproj` 或 `.xcworkspace`）时，不再按 `Tests/<首段>` 缺省约定产出目录名 target：筛选实参改为省略 target 的「类型/方法」形态——即 `i_swiftFilterArg` 的 target 为空、类型链仍在（`<套件类型>[/<内部包裹类型>]/<方法>`；方法直接在套件类型内时即 `套件/方法`）。合回前验证、合回后复验、分析上报核验、单条运行、确认复验、`testOne` 等所有 target 推导通路一致。

验收条件：混合工程上未声明覆盖的 `Tests/iOS/` 登记用例，swift 筛选实参恰为 `TransferTests/transferExports` 形态（有类型链、无 `iOS.` 目录名头）；同一形态的纯 SwiftPM 工程（无 `.xcodeproj`）缺省推导结果与修复前一致（见 EXPECT-02）。

### EXPECT-02 可推导时行为不变：声明档优先、纯 SwiftPM 缺省约定保留

推导档与优先级维持现状：Package.swift 声明的测试 target（声明 path 目录含全部子目录）优先（如 `Tests/Config` → `ConfigTests`，Xcode 工程存在也不改变）；任务设置 `swiftTargets`（第一个）与 `testDirs`（目录下第一段）两档语义不变；纯 SwiftPM 工程（根无 Xcode 工程文件）的缺省约定 `Tests/<首段>` 保持不变，既有项目无行为回归。

验收条件：混合工程上 `Tests/Config/` 登记用例筛选实参 target 头仍为 Package.swift 声明名 `ConfigTests`；纯 SwiftPM 工程 `Tests/AlphaTests/` 登记实参仍为 `AlphaTests.AlphaTests/<方法>`。

### EXPECT-03 零匹配等失败诊断如实说明「看板未推导出 target，已按省略 target 传给 atb-lintest」

退化形态（实参无 target 头）在合回验证等通路零匹配或失败时，诊断在既有零匹配结论之外如实说明：看板未从 Package.swift 声明或任务设置推导出该登记路径的测试 target（Xcode 混合工程不按缺省目录名产出），已按省略 target 的「类型/方法」形态传给 atb-lintest——让使用者知道筛选标识是如实退化，而不是面对一个不存在的 target 名排查。诊断不再出现「任务设置映射声明」类指引（该口径已随方案收窄撤掉）。

验收条件：混合工程上未声明覆盖的登记用例零匹配失败时，失败诊断含「未推导出」「省略 target」与「Xcode」说明，且不含「映射」指引。

### 界面设计

不涉及界面改动：本单不再新增任何设置页字段或文案（2026-12-25 方案收窄，见 design.md「方案修订记录」）。

#### 界面展示

不涉及界面改动（条目目录无 ui-demo.html；第一轮方案演示设置页映射字段的 ui-demo.html 已随方案收窄删除）。

## 与上游的关系

atb-swift-lint 的 BUG-20261225-001（缩小构建范围后 Xcode 工程测试 target 筛选 zero-match）已合回：插件对 Xcode 通道的筛选放行认领、运行后按结果取证，因此看板传入「省略 target」的标识可以被插件认领并按真实运行结果定性——这正是本单退化形态的衔接前提。跨仓衔接事项（见 design.md「跨仓衔接核对」）：插件对「省略 target 写法」的解析只支持单段头的「套件/方法」形态，多段类型链在插件侧会按 target=首段严格解析，与看板「类型链仍在」的退化形态存在口径差异，需在插件侧另立条目对齐；cam-media-man 现实场景（登记方法都在套件一层）不受该差异影响。相邻的 BUG-20261225-002（iOS SwiftPM 模拟器通道误报）同属插件侧，与本单无交集。
