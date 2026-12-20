# BUG-20261215-017 Package.swift 测试 target 名解析取到依赖的 product 名（Yams），Swift 关联用例仍零匹配

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：BUG-20261215-015（修复引入了从 Package.swift 解析测试 target 名的 `f_manifestTestTargets`，名字正则有漏洞）
- 创建：2026-12-15T09:26:59.628Z

## 问题现象

BUG-20261215-015 的修复新增 f_manifestTestTargets 读取 Package.swift 的测试 target。用真实 SwiftPM 包 atb-swift-lint 核对：目标名被解析成 Yams（它是依赖 .product(name: "Yams") 的名字），真实测试 target 是 ATBSwiftLintTests。合回前验证执行 swift test --filter Yams.方法，输出零匹配（退出码 0），被零匹配检测判为失败，合回仍被拒。

根因：提取名字的正则 /(?:^|[,(]\s*)name:\s*"…"/ 里 ^ 没有 m 标志，只匹配字符串开头；多行声明的 name 前面是换行加缩进，匹配不上，正则继续向后命中依赖里的 .product(name: "Yams")。

受影响通道（同一推导的两处消费点，已全仓检索确认无其他使用点）：分析核验（refine-verification.mjs f_groupSwiftByTarget）与合回前验证、合回后复验（worktree-verification.mjs i_closeoutCases）都经 i_swiftTestTargetOf 取目标名，两处都会取到依赖名并构造出零匹配的过滤实参。

BUG-20261215-015 的测试夹具把声明写成一行 .testTarget(name: "X", dependencies: [], path: "Tests")，没有多行声明，也没有嵌套的 .product(name:)，所以没有发现。

## 复现步骤

前置：atb-swift-lint（`/Users/adichou/Documents/src/atb-swift-lint`）的 REQ-20261215-002，用例文档以 `code-ref-swift` 登记 `Tests/Plugin/Rules/` 下三个测试方法；看板以 beta 模式运行在含 BUG-20261215-015 修复（`392e638d`）的源码上。

1. 在看板对 atb-swift-lint 的 REQ-20261215-002 点「重新核验」。实际：合回前验证失败，报 `swift test --filter Yams.tupleInjectionRequiresRevocation 零匹配：登记方法 … 未在输出中确认执行（命令退出码 0）`。
2. 在 atb 源码里调用 `i_swiftTestTargetOf('Tests/Plugin/Rules/ATBLintestNoLitenviCleanupInTestTests.swift', { root: <atb-swift-lint 工作区> })`。实际：返回 `Yams`。
3. `swift test list | grep tupleInjectionRequiresRevocation` 显示真实 ID 为 `ATBSwiftLintTests.tupleInjectionRequiresRevocation()`，真实测试 target 是 `ATBSwiftLintTests`。
4. 把提取名字的正则改为 `^\s*name:`，重跑第 2 步：返回 `ATBSwiftLintTests`。
5. 在该包执行 `swift test --filter ATBSwiftLintTests.tupleInjectionRequiresRevocation --filter ATBSwiftLintTests.liteAppRecognizesCompletedDrainBoundaries --filter ATBSwiftLintTests.mockStateFollowsReachableTestCalls`。实际：三个用例都执行并通过（输出三行 `✔ Test … passed`）。

## 预期行为

### EXPECT-01 目标名取 target 自己的 name: 实参（单行与多行声明一致）

`Package.swift` 里测试 target 的名字取 target 自己的 `name:` 实参；声明写成一行还是多行（`name:` 前有换行和缩进）都取到同一个名字。依赖里 `.product(name:)`、`.target(name:)` 等嵌套实参的名字不得当作 target 名。验收：分析核验构造的 swift test --filter 实参恰为「ATBSwiftLintTests.方法」字面量，不出现「Yams.方法」等依赖名。

### EXPECT-02 合回验证同一口径

合回前验证（report）与合回后复验（loop mergeback）经同一推导取目标名：同一测试 target 的多个登记方法各自一条实参，均恰为「声明目标名.方法」，不合并成一条实参、不携带依赖名。

### EXPECT-03 解析不出名字时不猜、按既有口径退化

`name:` 实参解析不出（例如声明省略首实参标签）时不猜名字：不把依赖里的嵌套 name 当作目标名，按「推导不出目标」既有口径处理——任务设置 testing.swiftTargets 声明 → testing.testDirs 声明 → SwiftPM 缺省约定 Tests/<Target>/ → 全部落空按文件分组，过滤实参退化为仅方法名。

### 验收说明

- 真实工具链核对：正则修复后用真实 atb-swift-lint 包执行 `swift test --filter ATBSwiftLintTests.<三个登记方法>`，三个用例全部实际执行并通过（复现步骤 5，分析阶段已人工验证）；atb-swift-lint 的 REQ-20261215-002 能通过合回验证。
- 既有行为护栏：Node 项目的合回验证行为不变；单行声明（BUG-20261215-015 夹具形态，含依赖嵌套 product 的变体）解析结果不变。护栏行为不登记红灯用例，由测试文件中的护栏用例与既有用例回归覆盖。

## 规格（预期行为编号清单）

- EXPECT-01 目标名取 target 自己的 name: 实参（单行与多行声明一致，不取嵌套实参名）： 前置环境为含 .testTarget 多行声明、依赖嵌套 .product(name: "Yams", package: "Yams") 的 SwiftPM 包，登记文件位于声明 path 目录；操作为分析核验（refine done）登记该文件的 Swift 用例引用并执行 swift test --filter；预期结果为过滤实参恰为「ATBSwiftLintTests.方法」字面量，不出现「Yams.方法」等依赖名。
- EXPECT-02 合回前验证与合回后复验同一目标名口径： 前置环境同 EXPECT-01，同一测试 target 下登记多个方法；操作为开发上报触发的合回前验证（report）与 loop mergeback 合回后复验；预期结果为每个登记方法的过滤实参均恰为「声明目标名.方法」，不合并成一条实参、不携带依赖名。
- EXPECT-03 解析不出 name: 实参时不猜、按既有口径退化： 前置环境为测试 target 声明省略 name: 标签等解析不出名字的形态、任务设置未声明 testing 分区；操作为登记该包 Swift 用例引用并执行分析核验；预期结果为不把依赖嵌套 name 当作目标名，沿「swiftTargets 声明 → testDirs 声明 → Tests/ 缺省约定 → 按文件分组」推导，推导不出时过滤实参退化为仅方法名。
