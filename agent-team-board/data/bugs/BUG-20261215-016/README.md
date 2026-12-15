# BUG-20261215-016 Swift 技术栈指引引用未随插件分发的 ut-swift 技能

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-15T09:05:57.365Z

## 现象

atb-refine 与 atb-dev 的 tech/swift.md 都写了「若环境有 ut-swift skill，编写测试前先读」。ut-swift 是个人技能，不随本插件分发，其他使用者读不到；应去掉这两处软引用，只保留文件内联的 Swift 测试边界。

## 复现步骤

1.

## 期望行为
