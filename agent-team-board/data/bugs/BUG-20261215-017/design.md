# 设计 — BUG-20261215-017 Package.swift 测试 target 名解析取到依赖的 product 名（Yams），Swift 关联用例仍零匹配

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：BUG-20261215-015（修复提交 `392e638d`，测试提交 `234f57a7`）。

该修复在 `scripts/lib/swift-cases.mjs` 新增 `f_manifestTestTargets`，从 `Package.swift` 逐个 `.testTarget(…)` 提取 `name` / `path`。`i_closeoutCases`（`worktree-verification.mjs`）与 `f_groupSwiftByTarget`（`refine-verification.mjs`）都依赖它推导测试目标名。

## 根因分析

`f_manifestTestTargets` 提取名字的正则是：

```js
/(?:^|[,(]\s*)name:\s*"((?:[^"\\]|\\.)*)"/
```

atb-swift-lint 的声明是多行的：

```swift
.testTarget(
    name: "ATBSwiftLintTests",
    dependencies: ["ATBCheckerCore", .product(name: "Yams", package: "Yams")],
    path: "Tests"
)
```

1. `^` 没有 `m` 标志，只匹配实参文本的开头；这里开头是换行，`name:` 前面是换行加缩进，也不是 `(` 或 `,`，所以 target 自己的名字匹配不上。
2. 正则继续向后扫描，命中依赖里的 `.product(name: "Yams"`（`(` 在前），返回 `Yams`。
3. `path: "Tests"` 能正常提取，于是登记文件被判为属于目标 `Yams`，过滤实参变成 `Yams.方法`，真实工具链上零匹配。

测试没发现的原因：BUG-20261215-015 新增的夹具 `scripts/tests/bin/tasks/swift-filter-bug-20261215-015.test.mjs:42` 把声明写成一行 `.testTarget(name: "${f_TARGET}", dependencies: [], path: "Tests")`，`name` 紧跟左括号，依赖里也没有嵌套的 `name:` 实参。

验证（atb-swift-lint 的 REQ-20261215-002 工作区，Swift 6.4.2）：正则改为 `^\s*name:` 后 `i_swiftTestTargetOf` 返回 `ATBSwiftLintTests`；`swift test --filter ATBSwiftLintTests.<方法>`（三个方法各一条实参）三个用例全部执行并通过。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
