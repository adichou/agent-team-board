# 设计 — BUG-20261215-015 Swift 关联用例的 swift test --filter 在真实 SwiftPM 包上零匹配

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261215-002（ATB 支持 Swift 技术栈优化，提交 `a8ee73c0`，dev 分支，待人工确认）。

该单新增了 Swift 关联用例的运行装配 `scripts/lib/swift-cases.mjs`，并在 `worktree-verification.mjs`（合回前后验证）与 `refine-verification.mjs:182`（分析上报核验）里使用。装配的两处推导在真实 SwiftPM 包上不成立，见下方根因分析。

## 根因分析

1. **测试目标名靠目录名推导**。`i_swiftTestTargetOf`（`swift-cases.mjs:13`）取 `Tests/` 之后的第一段目录当测试目标。这只对 SwiftPM 缺省的 `Tests/<Target>/` 布局成立。atb-swift-lint 的 `Package.swift` 只声明一个测试 target `ATBSwiftLintTests`，`path` 为 `Tests`，文件按 `Tests/Plugin/Rules/` 分区存放，于是被推导成 `Plugin`。任务设置里已有的 `testing.swiftTargets` 字段没有被 `i_closeoutCases`（`worktree-verification.mjs:50`）读取，也没有解析 `Package.swift`。
2. **过滤表达式按正则构造，但工具链按字面量匹配**。`i_swiftFilterExpr`（`swift-cases.mjs:41`）生成 `^(?:目标/方法|…)$`。真实测试 ID 是 `ATBSwiftLintTests.方法()`，目标与方法之间是点号，末尾带括号。本机 Swift 6.4.2 上 `--filter` 对斜杠写法、`^…$` 锚点、`.*` 等正则都不命中（见 README 复现步骤第 5 步的实测表）。两个问题叠加，任何一个登记的 Swift 用例都跑不起来。
3. **为什么原单的测试没有发现**：原单报告 9 个关联用例 9/9 通过，但没有在真实 SwiftPM 包上执行过 `swift test`；验收标准第 3 条要求用真实 atb-swift-lint 核对，实测未达到。

项目侧无法绕过：把 `testing.testDirs` 配成让目标为空，表达式退化为 `^(?:方法A|方法B)$`，仍带锚点，照样不命中。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
