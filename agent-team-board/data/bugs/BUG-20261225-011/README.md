# BUG-20261225-011 Swift 用例登记路径推导测试 target 时按 SwiftPM 目录约定取名，Xcode 工程的 iOS 测试被推成不存在的 target

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-25T09:51:17.671Z

## 现象

## 问题现象

cam-media-man 是 Xcode 工程加 SwiftPM 的混合项目，iOS 测试用例登记在 `Tests/iOS/<文件>.swift` 下。看板做合回前验证时，按登记路径推导出测试 target 名是 `iOS`，于是用 `iOS.TransferExportTests/<方法>` 这样的筛选标识去调 atb-lintest。但这个工程的 Xcode 测试计划里并没有叫 `iOS` 的 target，真实 target 是另一个名字，筛选永远匹配不上。

结果是这类条目的合回前验证恒为失败：cam-media-man 的 BUG-20261222-002 连续四轮收口验证都是「4 条 Tests/iOS 登记用例零匹配」，BUG-20261222-001 的约 100 条 Xcode target 登记用例同样没有执行入口，两条都卡在合回前，只能等人工决策是否放行。

## 复现步骤

1. 在一个 Xcode 工程（测试用例放在 `Tests/iOS/` 等按平台分的目录下，测试 target 在 Xcode 测试计划里声明）的项目里登记一条 iOS 测试用例，路径形如 `Tests/iOS/<文件>.swift`。
2. 让看板跑该条目的合回前验证（或单跑该用例）。
3. 看 atb-lintest 的筛选标识与输出：标识的 target 头是目录名 `iOS`，插件报零匹配。

现成现场（只读）：/Users/adichou/Documents/src/cam-media-man 的 BUG-20261222-002（run-20261225-098）、BUG-20261222-001（run-20261225-097）；诊断见 /Users/adichou/Documents/src/cam-media-man-worktrees/BUG-20261222-002/agent-team-board/data/bugs/BUG-20261222-002/ 的 design.md 与 test-report.md。

## 预期行为

Xcode 工程里，登记路径推导出的测试 target 应是测试计划里真实启用的 target 名（或能通过任务图配置把「路径段 → 测试计划 target」对应起来），筛选标识能被 atb-lintest 认领并真正执行用例；推导不出时如实说明，而不是稳定产出一个不存在的 target 名。

## 线索（未验证）

`scripts/lib/stack-support/swift/lintest-info.mjs` 的 `i_swiftTestTargetOf`：先看 Package.swift 声明的测试 target，再看任务设置 `testing.swiftTargets`、`testing.testDirs`，最后按 SwiftPM 缺省目录约定取 `Tests/<第一段>/` 作为 target 名。`Tests/iOS/...` 落到最后一档，得到 `iOS`。这是读代码得出的，没有在该工程上实跑确认。

## 与上游的关系

atb-swift-lint 的 BUG-20261225-001（缩小构建范围后 Xcode 工程测试 target 筛选 zero-match）修的是插件侧的误拦。那一条修好后，本问题会让验证从「被误拦」变成「如实的零匹配」，所以两条都要解决，cam-media-man 的合回前验证才能真正跑通。

## 复现步骤

1.

## 期望行为
