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

## 修复实现（开发阶段补充）

改动只有一处：`scripts/lib/swift-cases.mjs` 新增私有函数 `f_labeledArgValue(body, label)`，把
`f_manifestTestTargets` 里 name / path 的正则提取换成「只认实参位置」的扫描——`name:` 必须出现在
实参文本开头，或顶层逗号之后（嵌套括号内的逗号不算）；扫描跳过字符串字面量、按括号计深度。

- 多行声明（name: 前有换行和缩进）从实参文本开头就能匹配，取到 target 自己的名字（EXPECT-01 / EXPECT-02）。
- 依赖数组里嵌套调用的 `name:`（如 `.product(name: "Yams")`）不在实参位置，永远取不到——不仅修好
  多行形态，也杜绝了「解析不出时退而取嵌套名」的猜名路径（EXPECT-03）。
- 声明省略 `name:` 标签时返回 null，该 target 被跳过，目标推导按既有口径继续（任务设置声明 →
  Tests/ 缺省约定 → 全部落空按文件分组，过滤实参退化为仅方法名）。

未引入第三方库（无合适开源库解析 SwiftPM 清单且引入成本高于这段几十行扫描，选型自研）；行为护栏：
单行声明（BUG-20261215-015 夹具形态，含依赖嵌套 product 变体）解析结果不变，Node 项目合回验证
不经过此路径，行为不变。既有 015 / 002 用例夹具的新旧实现输出已逐项等价核对（10/10 一致）。
