# BUG-20261215-017 Package.swift 测试 target 名解析取到依赖的 product 名（Yams），Swift 关联用例仍零匹配

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-15T09:26:59.628Z

## 现象

BUG-20261215-015 的修复新增 f_manifestTestTargets 读取 Package.swift 的测试 target。用真实 SwiftPM 包 atb-swift-lint 核对：目标名被解析成 Yams（它是依赖 .product(name: "Yams") 的名字），真实测试 target 是 ATBSwiftLintTests。合回前验证执行 swift test --filter Yams.方法，输出零匹配（退出码 0），被零匹配检测判为失败，合回仍被拒。

根因：提取名字的正则 /(?:^|[,(]\s*)name:\s*"…"/ 里 ^ 没有 m 标志，只匹配字符串开头；多行声明的 name 前面是换行加缩进，匹配不上，正则继续向后命中依赖里的 .product(name: "Yams")。

实测：正则改为 ^\s*name: 后目标名解析为 ATBSwiftLintTests；用 swift test --filter ATBSwiftLintTests.<方法> 跑三个登记用例，全部执行并通过。

BUG-20261215-015 的测试夹具把声明写成一行 .testTarget(name: "X", dependencies: [], path: "Tests")，没有多行声明，也没有嵌套的 .product(name:)，所以没有发现。

## 复现步骤

1.

## 期望行为
