# BUG-20261215-017 Package.swift 测试 target 名解析取到依赖的 product 名（Yams），Swift 关联用例仍零匹配

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：BUG-20261215-015（修复引入了从 Package.swift 解析测试 target 名的 `f_manifestTestTargets`，名字正则有漏洞）
- 创建：2026-12-15T09:26:59.628Z

## 现象

BUG-20261215-015 的修复新增 f_manifestTestTargets 读取 Package.swift 的测试 target。用真实 SwiftPM 包 atb-swift-lint 核对：目标名被解析成 Yams（它是依赖 .product(name: "Yams") 的名字），真实测试 target 是 ATBSwiftLintTests。合回前验证执行 swift test --filter Yams.方法，输出零匹配（退出码 0），被零匹配检测判为失败，合回仍被拒。

根因：提取名字的正则 /(?:^|[,(]\s*)name:\s*"…"/ 里 ^ 没有 m 标志，只匹配字符串开头；多行声明的 name 前面是换行加缩进，匹配不上，正则继续向后命中依赖里的 .product(name: "Yams")。

实测：正则改为 ^\s*name: 后目标名解析为 ATBSwiftLintTests；用 swift test --filter ATBSwiftLintTests.<方法> 跑三个登记用例，全部执行并通过。

BUG-20261215-015 的测试夹具把声明写成一行 .testTarget(name: "X", dependencies: [], path: "Tests")，没有多行声明，也没有嵌套的 .product(name:)，所以没有发现。

## 复现步骤

前置：atb-swift-lint（`/Users/adichou/Documents/src/atb-swift-lint`）的 REQ-20261215-002，用例文档以 `code-ref-swift` 登记 `Tests/Plugin/Rules/` 下三个测试方法；看板以 beta 模式运行在含 BUG-20261215-015 修复（`392e638d`）的源码上。

1. 在看板对 atb-swift-lint 的 REQ-20261215-002 点「重新核验」。实际：合回前验证失败，报 `swift test --filter Yams.tupleInjectionRequiresRevocation 零匹配：登记方法 … 未在输出中确认执行（命令退出码 0）`。
2. 在 atb 源码里调用 `i_swiftTestTargetOf('Tests/Plugin/Rules/ATBLintestNoLitenviCleanupInTestTests.swift', { root: <atb-swift-lint 工作区> })`。实际：返回 `Yams`。
3. `swift test list | grep tupleInjectionRequiresRevocation` 显示真实 ID 为 `ATBSwiftLintTests.tupleInjectionRequiresRevocation()`，真实测试 target 是 `ATBSwiftLintTests`。
4. 把提取名字的正则改为 `^\s*name:`，重跑第 2 步：返回 `ATBSwiftLintTests`。
5. 在该包执行 `swift test --filter ATBSwiftLintTests.tupleInjectionRequiresRevocation --filter ATBSwiftLintTests.liteAppRecognizesCompletedDrainBoundaries --filter ATBSwiftLintTests.mockStateFollowsReachableTestCalls`。实际：三个用例都执行并通过（输出三行 `✔ Test … passed`）。

## 期望行为

- `Package.swift` 里测试 target 的名字取 target 自己的 `name:` 实参，不取依赖里 `.product(name:)`、`.target(name:)` 等嵌套实参的名字。
- 声明无论写成一行还是多行（`name:` 前有换行和缩进）都能正确解析。
- 解析不出名字时不猜：按「推导不出目标」的既有口径处理（退化为仅方法名），不返回依赖名。
- 用真实 atb-swift-lint 包核对：三个登记用例被 `swift test` 实际执行，atb-swift-lint 的 REQ-20261215-002 能通过合回验证。
- Node 项目的合回验证行为不变。
